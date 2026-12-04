// Natürliche Stimme. Drei Quellen:
//   - ElevenLabs: fertiges Stimm-Paket, das mit der App mitkommt (voice/), am PC erzeugt. Kein Schlüssel am Gerät nötig.
//   - Azure: KI-Stimme von Microsoft (online, mit eigenem Schlüssel). Alles Erzeugte wird gespeichert und lässt sich
//     als Stimm-Paket exportieren und auf einem anderen Gerät (z. B. dem Tablet) ohne Schlüssel importieren.
//   - Piper: läuft komplett im Browser (Worker), klingt einfacher.
// Fertige Sätze liegen im Speicher und in der IndexedDB, Silben und Wörter werden im Hintergrund vorbereitet.
// Die Einstellung gehört zum Gerät (nicht zum Kind-Profil).

import { toJob, jobKey, elevenUrl, elevenBody } from './eleven.js';

const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/';
export const VOICES = [
  { id: 'thorsten', name: 'Thorsten (Mann, sehr klar)', path: 'thorsten/medium/de_DE-thorsten-medium.onnx', mb: 63 },
  { id: 'kerstin', name: 'Kerstin (Frau)', path: 'kerstin/low/de_DE-kerstin-low.onnx', mb: 63 },
  { id: 'ramona', name: 'Ramona (Frau)', path: 'ramona/low/de_DE-ramona-low.onnx', mb: 63 },
  { id: 'eva', name: 'Eva (Frau, kleiner Download)', path: 'eva_k/x_low/de_DE-eva_k-x_low.onnx', mb: 21 },
];
export const AZURE_VOICES = [
  { id: 'de-AT-IngridNeural', name: 'Ingrid (Frau, österreichisch)' },
  { id: 'de-AT-JonasNeural', name: 'Jonas (Mann, österreichisch)' },
  { id: 'de-DE-KatjaNeural', name: 'Katja (Frau)' },
  { id: 'de-DE-ConradNeural', name: 'Conrad (Mann)' },
];
export const engineMB = 34;
const KEY = 'lernwelt.stimme';
const AZ_KEY = 'lernwelt.azure';

export const chosenVoice = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
/** Azure-Einstellungen dieses Geräts: {key, region, voice}. Der Schlüssel verlässt das Gerät nie (nicht im Paket, nicht in der Sicherung). */
export function azureConf() {
  const d = { key: '', region: 'westeurope', voice: AZURE_VOICES[0].id };
  try { return { ...d, ...JSON.parse(localStorage.getItem(AZ_KEY) || '{}') }; } catch { return d; }
}
export function setAzureConf(c) {
  try { localStorage.setItem(AZ_KEY, JSON.stringify({ ...azureConf(), ...c })); } catch { /* egal */ }
  if (chosenVoice() === 'azure') useStimme('azure');
}

let worker = null;
let status = 'off'; // off | loading | ready | error
let error = '';
let progress = 0;
let rate = 22050;
let voiceId = ''; // Präfix der gespeicherten Sätze, z. B. "thorsten" oder "az:de-AT-IngridNeural"
let provider = ''; // '' | 'piper' | 'azure'
const listeners = new Set();
const emit = () => listeners.forEach((f) => { try { f(); } catch { /* egal */ } });
export const onStimme = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const stimmeInfo = () => ({ status, error, progress, voice: voiceId, provider, stored: stored.size, warm: warmInfo() });
export const stimmeReady = () => status === 'ready';

export { toJob };

// ---------------------------------------------------------------- ElevenLabs (mitgeliefertes Stimm-Paket)
// Die Aufnahmen werden am PC erzeugt (tools/voice-build.mjs) und als voice/*.dinostimme mit der App ausgeliefert.
// Beim ersten Start liest die App das Paket ein; danach läuft alles ohne Schlüssel und ohne Internet.
// Nur für eigene Lernwörter (Ansagen) kann am Gerät ein Schlüssel eingetragen werden.

const EL_KEY = 'lernwelt.eleven'; // {key}
const PAKET = 'lernwelt.paket'; // Beschreibung des eingelesenen Pakets: {hash, count, voice: {id, name, model, ...}}
const readLS = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* egal */ } };
export const elevenConf = () => ({ key: '', ...(readLS(EL_KEY) || {}) });
export function setElevenConf(c) {
  writeLS(EL_KEY, { ...elevenConf(), ...c });
  if (provider === 'eleven') { error = ''; emit(); startWarm(); }
}
/** Das eingelesene mitgelieferte Paket oder null. */
export const paket = () => readLS(PAKET);
let elAllow = () => false;
/** fn(job) -> true, wenn dieser Auftrag am Gerät nacherzeugt werden darf (die App erlaubt nur die Lernwörter). */
export function setElevenAllow(fn) { elAllow = fn; }

// ---------------------------------------------------------------- Ablage fertiger Sätze

const DB = 'lernwelt-stimme';
let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('a');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }).catch(() => null);
  }
  return dbp;
}
async function idb(mode, fn) {
  const d = await db();
  if (!d) return null;
  return new Promise((res) => {
    try {
      const t = d.transaction('a', mode);
      const rq = fn(t.objectStore('a'));
      t.oncomplete = () => res(rq && rq.result);
      t.onerror = () => res(null);
      t.onabort = () => res(null);
    } catch { res(null); }
  });
}
const mem = new Map(); // Schlüssel -> {pcm, rate}
let stored = new Set(); // Schlüssel, die in der IndexedDB liegen

const keyOf = (job) => voiceId + jobKey(job);

function toInt16(pcm) {
  const o = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) o[i] = Math.max(-1, Math.min(1, pcm[i])) * 32767;
  return o;
}
const toFloat = (i16) => Float32Array.from(i16, (v) => v / 32767);

let dctx = null;
async function decodeMp3(buf) {
  if (!dctx) dctx = new (window.AudioContext || window.webkitAudioContext)();
  const ab = await dctx.decodeAudioData(buf.slice(0));
  return { pcm: ab.getChannelData(0).slice(), rate: ab.sampleRate };
}

/** Gespeicherten Eintrag lesen: Piper legt Int16-PCM ab, Azure das MP3. */
async function fromStore(key) {
  const v = await idb('readonly', (s) => s.get(key));
  if (!v) return null;
  if (v instanceof Int16Array) return { pcm: toFloat(v), rate };
  if (v.mp3) return decodeMp3(v.mp3);
  return null;
}

async function loadKeys() {
  const keys = await idb('readonly', (s) => s.getAllKeys());
  stored = new Set((keys || []).filter((k) => k.startsWith(voiceId + '|')));
  emit();
}

// ---------------------------------------------------------------- Piper (Worker)

let seq = 0;
const waiting = new Map();
const queue = [];
let busy = false;

function pump() {
  if (provider !== 'piper' || busy || !worker || status !== 'ready' || !queue.length) return;
  queue.sort((a, b) => a.prio - b.prio);
  const q = queue.shift();
  const id = ++seq;
  busy = true;
  waiting.set(id, q);
  const { text, ipa, speed } = q.job;
  worker.postMessage({ type: 'speak', id, text, ipa, speed });
}

function onMsg(e) {
  const m = e.data;
  if (m.type === 'progress') {
    progress = m.total ? Math.min(0.99, m.loaded / m.total) : 0;
    emit();
  } else if (m.type === 'ready') {
    status = 'ready';
    rate = m.sampleRate;
    progress = 1;
    emit();
    pump();
    startWarm();
  } else if (m.type === 'error') {
    status = 'error';
    error = m.msg;
    emit();
  } else if (m.type === 'audio') {
    const q = waiting.get(m.id);
    waiting.delete(m.id);
    busy = false;
    if (q) q.resolve(m.error ? null : m.pcm);
    pump();
  }
}

function piperSynth(job, prio) {
  const q = { job, prio };
  q.promise = new Promise((resolve) => { q.resolve = resolve; });
  queue.push(q);
  pump();
  return q.promise;
}

// ---------------------------------------------------------------- Azure

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** eSpeak-Lautschrift in die übliche deutsche IPA, die Azure versteht. */
const stdIPA = (p) => p.replace(/[ˈˌ.,]/g, '').replace(/ɑ/g, 'a').replace(/ɜ/g, 'ɐ').replace(/[ɾr]/g, 'ʁ').replace(/ɔø/g, 'ɔʏ');

function ssml(job, voice) {
  const lang = voice.slice(0, 5);
  const pct = Math.round((job.speed - 1) * 100);
  const body = job.sy
    ? job.sy.map(([t, p]) => `<phoneme alphabet="ipa" ph="${esc(stdIPA(p))}">${esc(t)}</phoneme>`).join('<break time="450ms"/>')
    : esc(job.text);
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}"><voice name="${esc(voice)}"><prosody rate="${pct}%">${body}</prosody></voice></speak>`;
}

let azChain = Promise.resolve(); // Anfragen nacheinander (das Gratis-Kontingent erlaubt nur wenige pro Minute)
let azWaitUntil = 0;
function azureFetch(job) {
  const c = azureConf();
  const run = async () => {
    for (let attempt = 0; attempt < 6; attempt++) {
      const w = azWaitUntil - Date.now();
      if (w > 0) await new Promise((r) => setTimeout(r, w));
      let res;
      try {
        res = await fetch(`https://${c.region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
          method: 'POST',
          headers: {
            'Ocp-Apim-Subscription-Key': c.key,
            'Content-Type': 'application/ssml+xml',
            'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          },
          body: ssml(job, c.voice),
        });
      } catch {
        error = 'Keine Verbindung zu Azure (Internet, Region?).';
        return null;
      }
      if (res.ok) { error = ''; return res.arrayBuffer(); }
      if (res.status === 429) {
        azWaitUntil = Date.now() + (Number(res.headers.get('Retry-After')) || 15) * 1000;
        continue;
      }
      error = res.status === 401 || res.status === 403 ? 'Schlüssel oder Region stimmt nicht.' : `Azure meldet Fehler ${res.status}.`;
      emit();
      return null;
    }
    return null;
  };
  const p = azChain.then(run);
  azChain = p.catch(() => {});
  return p;
}

function elevenFetch(job) {
  const voice = (paket() || {}).voice;
  const key = elevenConf().key;
  const run = async () => {
    if (!voice || !key) return null;
    let plainOnly = false;
    for (let attempt = 0; attempt < 4; attempt++) {
      let res;
      try {
        res = await fetch(elevenUrl(voice), {
          method: 'POST',
          headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
          body: JSON.stringify(elevenBody(voice, job, plainOnly)),
        });
      } catch {
        error = 'Keine Verbindung zu ElevenLabs.';
        return null;
      }
      if (res.ok) { error = ''; return res.arrayBuffer(); }
      if (res.status === 429) { await new Promise((r) => setTimeout(r, 3000 * (attempt + 1))); continue; }
      if ((res.status === 400 || res.status === 422) && !plainOnly) { plainOnly = true; continue; } // nochmal ohne Zusätze (Sprache, Kontext)
      const msg = await res.text().catch(() => '');
      error = /quota/i.test(msg) ? 'Das Zeichen-Guthaben bei ElevenLabs ist aufgebraucht.'
        : res.status === 401 || res.status === 403 ? 'Der ElevenLabs-Schlüssel stimmt nicht oder darf diese Stimme nicht verwenden.'
          : `ElevenLabs meldet Fehler ${res.status}.`;
      emit();
      return null;
    }
    return null;
  };
  const p = azChain.then(run);
  azChain = p.catch(() => {});
  return p;
}

// ---------------------------------------------------------------- Ein- und ausschalten

/** Stimme einschalten ('azure' oder eine Piper-Stimme) oder mit '' ausschalten. */
export function useStimme(id) {
  try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* egal */ }
  if (worker) { worker.terminate(); worker = null; }
  waiting.forEach((q) => q.resolve(null));
  waiting.clear();
  queue.splice(0).forEach((q) => q.resolve(null));
  busy = false;
  mem.clear();
  error = '';
  progress = 0;
  warmRun++;
  if (id === 'azure') {
    provider = 'azure';
    voiceId = 'az:' + azureConf().voice;
    status = 'ready';
    emit();
    loadKeys().then(() => startWarm());
    return;
  }
  if (id === 'eleven') {
    const p = paket();
    provider = 'eleven';
    voiceId = p ? 'el:' + p.voice.id : 'el:';
    status = p ? 'ready' : 'error';
    if (!p) error = 'Das Stimm-Paket ist noch nicht geladen (einmal mit Internet öffnen).';
    emit();
    if (p) loadKeys().then(() => startWarm());
    return;
  }
  const v = VOICES.find((x) => x.id === id);
  provider = v ? 'piper' : '';
  voiceId = id;
  if (!v || typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') {
    status = id ? 'error' : 'off';
    if (id) error = 'Dieses Gerät kann diese Stimme nicht abspielen.';
    emit();
    return;
  }
  status = 'loading';
  emit();
  try { navigator.storage?.persist?.(); } catch { /* egal */ }
  loadKeys();
  try {
    worker = new Worker(new URL('./tts-worker.js', import.meta.url), { type: 'module' });
  } catch {
    status = 'error';
    error = 'Dieses Gerät kann diese Stimme nicht abspielen.';
    emit();
    return;
  }
  worker.onmessage = onMsg;
  worker.onerror = (e) => { status = 'error'; error = e.message || 'Fehler beim Laden'; emit(); };
  worker.postMessage({ type: 'init', voice: { id, url: HF + v.path } });
}

const pendingAz = new Map(); // Schlüssel -> Promise

function remember(key, a) {
  mem.set(key, a);
  if (mem.size > 150) mem.delete(mem.keys().next().value);
}

/**
 * Audio für einen Auftrag holen. prio: 0 = sofort gebraucht, 9 = Hintergrund.
 * Liefert {pcm, rate} oder null (dann spricht die Stimme vom Tablet).
 */
export async function synth(job, prio = 0) {
  if (status !== 'ready' || !job) return null;
  const key = keyOf(job);
  if (mem.has(key)) return mem.get(key);
  if (stored.has(key)) {
    const a = await fromStore(key).catch(() => null);
    if (a) { remember(key, a); return a; }
  }
  if (provider === 'azure' || provider === 'eleven') {
    const el = provider === 'eleven';
    if (el ? !elevenConf().key || !elAllow(job) : !azureConf().key) return null;
    if (!pendingAz.has(key)) {
      pendingAz.set(key, (el ? elevenFetch(job) : azureFetch(job)).then(async (mp3) => {
        if (mp3) {
          await idb('readwrite', (s) => s.put({ mp3 }, key));
          stored.add(key);
        }
        pendingAz.delete(key);
        if (!mp3) return null;
        const a = await decodeMp3(mp3).catch(() => null);
        if (a) remember(key, a);
        return a;
      }));
    }
    // Wird es gerade gebraucht und dauert zu lange (Kontingent, langsames Netz), lieber die Tablet-Stimme nehmen
    const p = pendingAz.get(key);
    return prio === 0 ? Promise.race([p, new Promise((r) => setTimeout(() => r(null), 6000))]) : p;
  }
  const pcm = await piperSynth(job, prio);
  if (!pcm) return null;
  const a = { pcm, rate };
  remember(key, a);
  stored.add(key);
  idb('readwrite', (s) => s.put(toInt16(pcm), key));
  return a;
}

/** Ist dieser Auftrag schon fertig (kommt also sofort)? */
export const synthCached = (job) => status === 'ready' && (mem.has(keyOf(job)) || stored.has(keyOf(job)));

// ---------------------------------------------------------------- Vorbereiten im Hintergrund

let warmList = () => [];
let warmDone = 0;
let warmTotal = 0;
let warmRun = 0;
const warmInfo = () => ({ done: warmDone, total: warmTotal });

/** Liste der Aufträge, die vorbereitet werden sollen (wird von der App gesetzt). */
export function setWarmList(fn) { warmList = fn; startWarm(); }

export async function startWarm() {
  if (status !== 'ready') return;
  const my = ++warmRun;
  const jobs = warmList();
  warmTotal = jobs.length;
  warmDone = jobs.filter(synthCached).length;
  emit();
  if (provider === 'azure' && !azureConf().key) return; // nur abspielen, was im Paket ist
  if (provider === 'eleven' && !elevenConf().key) return;
  for (const job of jobs) {
    if (my !== warmRun || status !== 'ready') return;
    if (synthCached(job)) continue;
    if (provider === 'eleven' && !elAllow(job)) continue; // am Gerät werden nur die Lernwörter nacherzeugt
    // nur arbeiten, wenn gerade nichts anderes gesprochen wird
    while (busy || queue.length || pendingAz.size) await new Promise((r) => setTimeout(r, 300));
    if (my !== warmRun) return;
    const a = await synth(job, 9);
    if (!a && provider !== 'piper') { emit(); return; } // Fehler (Schlüssel, offline): später nochmal
    warmDone++;
    if (warmDone % 5 === 0 || warmDone === warmTotal) emit();
  }
  emit();
}

// ---------------------------------------------------------------- Stimm-Paket (nur Azure-Aufnahmen)
// Aufbau: "DINOSTIMME1\n" + JSON {voice, items:[[schlüssel ohne Stimme, bytes], ...]} + "\n" + alle MP3s hintereinander.

const MAGIC = 'DINOSTIMME1\n';

export async function exportPack() {
  if (provider !== 'azure' && provider !== 'eleven') return null;
  const items = [];
  const blobs = [];
  for (const k of [...stored]) {
    const v = await idb('readonly', (s) => s.get(k));
    if (!v || !v.mp3) continue;
    items.push([k.slice(voiceId.length), v.mp3.byteLength]);
    blobs.push(v.mp3);
  }
  if (!items.length) return null;
  const head = JSON.stringify({ voice: voiceId, items });
  return new Blob([MAGIC, head, '\n', ...blobs], { type: 'application/octet-stream' });
}

/** Paket einlesen und die Stimme darauf umschalten. Liefert die Anzahl der Sätze. */
export async function importPack(file) {
  const head = await storePack(await file.arrayBuffer());
  if (head.voice.startsWith('el:')) {
    writeLS(PAKET, { hash: 'import', count: head.items.length, voice: { ...((paket() || {}).voice || {}), id: head.voice.slice(3) } });
    useStimme('eleven');
    return head.items.length;
  }
  try { localStorage.setItem(AZ_KEY, JSON.stringify({ ...azureConf(), voice: head.voice.replace(/^az:/, '') })); } catch { /* egal */ }
  useStimme('azure');
  return head.items.length;
}

/** Mitgeliefertes Paket (voice/index.json) einlesen, wenn es neu ist. Beim allerersten Mal wird die Stimme gleich eingeschaltet. */
export async function initBundle() {
  let idx;
  try { idx = await (await fetch('voice/index.json')).json(); } catch { return; }
  if (!idx || !idx.file || !idx.hash) return;
  const cur = paket();
  if (cur && cur.hash === idx.hash) return;
  let buf;
  try {
    const res = await fetch(`voice/${idx.file}?h=${idx.hash}`);
    if (!res.ok) return;
    buf = await res.arrayBuffer();
  } catch { return; } // offline: beim nächsten Start
  let head;
  try { head = await storePack(buf); } catch { return; }
  // Aufnahmen einer früheren, anderen Paket-Stimme entfernen
  const old = ((await idb('readonly', (s) => s.getAllKeys())) || []).filter((k) => k.startsWith('el:') && !k.startsWith(head.voice + '|'));
  if (old.length) await idb('readwrite', (s) => { old.forEach((k) => s.delete(k)); return null; });
  writeLS(PAKET, { hash: idx.hash, count: head.items.length, voice: idx.voice });
  if ((!cur && !chosenVoice()) || chosenVoice() === 'eleven') useStimme('eleven');
  else emit();
}

async function storePack(buf) {
  const bytes = new Uint8Array(buf);
  const dec = new TextDecoder();
  if (dec.decode(bytes.slice(0, MAGIC.length)) !== MAGIC) throw new Error('Das ist kein Stimm-Paket der Dino-Lernwelt.');
  let nl = MAGIC.length;
  while (nl < bytes.length && bytes[nl] !== 10) nl++;
  const head = JSON.parse(dec.decode(bytes.slice(MAGIC.length, nl)));
  let off = nl + 1;
  if (!(await db())) throw new Error('Der Speicher am Gerät ist nicht verfügbar.');
  for (let i = 0; i < head.items.length; i += 50) {
    await idb('readwrite', (s) => {
      for (const [k, len] of head.items.slice(i, i + 50)) {
        s.put({ mp3: buf.slice(off, off + len) }, head.voice + k);
        off += len;
      }
      return null;
    });
  }
  return head;
}

if (chosenVoice()) useStimme(chosenVoice());
initBundle();
