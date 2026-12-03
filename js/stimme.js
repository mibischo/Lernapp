// Natürliche Stimme: steuert den Piper-Worker, merkt sich fertige Sätze (Speicher + IndexedDB)
// und bereitet Silben und Wörter im Hintergrund vor, damit sie später sofort kommen.
// Die Einstellung gehört zum Gerät (nicht zum Kind-Profil), weil das Stimm-Modell hier heruntergeladen wird.

const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/';
export const VOICES = [
  { id: 'thorsten', name: 'Thorsten (Mann, sehr klar)', path: 'thorsten/medium/de_DE-thorsten-medium.onnx', mb: 63 },
  { id: 'kerstin', name: 'Kerstin (Frau)', path: 'kerstin/low/de_DE-kerstin-low.onnx', mb: 63 },
  { id: 'ramona', name: 'Ramona (Frau)', path: 'ramona/low/de_DE-ramona-low.onnx', mb: 63 },
  { id: 'eva', name: 'Eva (Frau, kleiner Download)', path: 'eva_k/x_low/de_DE-eva_k-x_low.onnx', mb: 21 },
];
const ENGINE_MB = 34;
const KEY = 'lernwelt.stimme';

export const engineMB = ENGINE_MB;
export const chosenVoice = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };

let worker = null;
let status = 'off'; // off | loading | ready | error
let error = '';
let progress = 0;
let rate = 22050;
let voiceId = '';
const listeners = new Set();
const emit = () => listeners.forEach((f) => { try { f(); } catch { /* egal */ } });
export const onStimme = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const stimmeInfo = () => ({ status, error, progress, voice: voiceId, warm: warmInfo() });
export const stimmeReady = () => status === 'ready';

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
      t.oncomplete = () => res(rq.result);
      t.onerror = () => res(null);
      t.onabort = () => res(null);
    } catch { res(null); }
  });
}
const mem = new Map(); // Schlüssel -> Float32Array
let stored = new Set(); // Schlüssel, die in der IndexedDB liegen

const keyOf = (job) => `${voiceId}|${job.speed || 1}|${job.ipa ? 'p:' + job.ipa : 't:' + job.text}`;

function toInt16(pcm) {
  const o = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) o[i] = Math.max(-1, Math.min(1, pcm[i])) * 32767;
  return o;
}
const toFloat = (i16) => Float32Array.from(i16, (v) => v / 32767);

// ---------------------------------------------------------------- Worker

let seq = 0;
const waiting = new Map(); // id -> {resolve}
const queue = []; // {job, prio, resolve}
let busy = false;

function pump() {
  if (busy || !worker || status !== 'ready' || !queue.length) return;
  queue.sort((a, b) => a.prio - b.prio);
  const q = queue.shift();
  const id = ++seq;
  busy = true;
  waiting.set(id, q);
  worker.postMessage({ type: 'speak', id, ...q.job });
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

/** Stimme einschalten (lädt beim ersten Mal das Modell) oder mit '' ausschalten. */
export function useStimme(id) {
  try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* egal */ }
  if (worker) { worker.terminate(); worker = null; }
  waiting.forEach((q) => q.resolve(null));
  waiting.clear();
  queue.splice(0).forEach((q) => q.resolve(null));
  busy = false;
  mem.clear();
  voiceId = id;
  error = '';
  progress = 0;
  const v = VOICES.find((x) => x.id === id);
  if (!v || typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') {
    status = id ? 'error' : 'off';
    if (id) error = 'Dieses Gerät kann die natürliche Stimme nicht abspielen.';
    emit();
    return;
  }
  status = 'loading';
  emit();
  try { navigator.storage?.persist?.(); } catch { /* egal */ }
  idb('readonly', (s) => s.getAllKeys()).then((keys) => { stored = new Set((keys || []).filter((k) => k.startsWith(id + '|'))); });
  try {
    worker = new Worker(new URL('./tts-worker.js', import.meta.url), { type: 'module' });
  } catch {
    status = 'error';
    error = 'Dieses Gerät kann die natürliche Stimme nicht abspielen.';
    emit();
    return;
  }
  worker.onmessage = onMsg;
  worker.onerror = (e) => { status = 'error'; error = e.message || 'Fehler beim Laden'; emit(); };
  worker.postMessage({ type: 'init', voice: { id, url: HF + v.path } });
}

/**
 * Audio für einen Auftrag {text} oder {ipa} holen. prio: 0 = sofort gebraucht, 9 = Hintergrund.
 * Liefert {pcm: Float32Array, rate} oder null (dann bitte die Gerätestimme nehmen).
 */
export async function synth(job, prio = 0) {
  if (status !== 'ready') return null;
  const key = keyOf(job);
  if (mem.has(key)) return { pcm: mem.get(key), rate };
  if (stored.has(key)) {
    const i16 = await idb('readonly', (s) => s.get(key));
    if (i16) {
      const pcm = toFloat(i16);
      mem.set(key, pcm);
      return { pcm, rate };
    }
  }
  const pending = queue.find((q) => q.key === key);
  if (pending) {
    pending.prio = Math.min(pending.prio, prio);
    const pcm = await pending.promise;
    return pcm ? { pcm, rate } : null;
  }
  const q = { job, prio, key };
  q.promise = new Promise((resolve) => { q.resolve = resolve; });
  queue.push(q);
  pump();
  const pcm = await q.promise;
  if (!pcm) return null;
  mem.set(key, pcm);
  if (mem.size > 150) mem.delete(mem.keys().next().value);
  stored.add(key);
  idb('readwrite', (s) => s.put(toInt16(pcm), key));
  return { pcm, rate };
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
  warmDone = 0;
  for (const job of jobs) {
    if (my !== warmRun || status !== 'ready') return;
    if (!synthCached(job)) {
      // nur arbeiten, wenn gerade nichts anderes gesprochen wird
      while (busy || queue.length) await new Promise((r) => setTimeout(r, 300));
      if (my !== warmRun) return;
      await synth(job, 9);
    }
    warmDone++;
    if (warmDone % 10 === 0 || warmDone === warmTotal) emit();
  }
}

if (chosenVoice()) useStimme(chosenVoice());
