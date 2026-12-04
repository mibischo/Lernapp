// Erzeugt das mitgelieferte Stimm-Paket der Dino-Lernwelt mit ElevenLabs (läuft am PC, nicht in der App).
//
//   node tools/voice-build.mjs list              Übersicht: wie viele Aufnahmen und Zeichen (ohne Schlüssel)
//   node tools/voice-build.mjs voices            Stimmen des ElevenLabs-Kontos mit ihrer ID anzeigen
//   node tools/voice-build.mjs sample            ein paar Hörproben erzeugen (.claude/hoerproben/eleven)
//   node tools/voice-build.mjs build [--limit N] fehlende Aufnahmen erzeugen und das Paket schreiben
//   node tools/voice-build.mjs redo "Lama." "muh" einzelne Aufnahmen neu erzeugen (wenn eine schlecht klingt)
//   node tools/voice-build.mjs pack              Paket nur aus dem Zwischenspeicher neu schreiben
//
// Schlüssel: Umgebungsvariable ELEVENLABS_API_KEY oder Datei .claude/elevenlabs.key (wird nicht ins Repo übernommen).
// Stimme und Modell: voice/config.json. Fertige Aufnahmen liegen in .claude/voice-cache und werden nie doppelt bezahlt.
// Das Paket (voice/stimme.dinostimme + voice/index.json) wird mit der App ausgeliefert; danach in sw.js CACHE erhöhen.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...p) => path.join(root, ...p);
const { allJobs } = await import(pathToFileURL(P('js', 'speech.js')));
const { jobKey, elevenUrl, elevenBody } = await import(pathToFileURL(P('js', 'eleven.js')));

const cfg = JSON.parse(fs.readFileSync(P('voice', 'config.json'), 'utf8').replace(/^﻿/, ''));
const cacheDir = P('.claude', 'voice-cache');
const PACK = 'stimme.dinostimme';
const [cmd = 'list', ...args] = process.argv.slice(2);

function apiKey() {
  let k = process.env.ELEVENLABS_API_KEY || '';
  if (!k && fs.existsSync(P('.claude', 'elevenlabs.key'))) k = fs.readFileSync(P('.claude', 'elevenlabs.key'), 'utf8');
  k = k.trim();
  if (!k) { console.error('Kein Schlüssel: ELEVENLABS_API_KEY setzen oder .claude/elevenlabs.key anlegen.'); process.exit(1); }
  return k;
}

const sha = (s) => crypto.createHash('sha1').update(s).digest('hex');
const label = (job) => job.text || job.alt;
const chars = (job) => elevenBody(cfg, job).text.length;
const cacheFile = (job) => path.join(cacheDir, sha([cfg.id, cfg.model, cfg.format, JSON.stringify(cfg.settings), jobKey(job)].join('|')) + '.mp3');

let plainOnly = false; // nach einer Ablehnung ohne Zusätze (Sprache, Kontext) weitermachen
async function tts(key, job) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(elevenUrl(cfg), {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify(elevenBody(cfg, job, plainOnly)),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const msg = await res.text();
    if (res.status === 429 || res.status >= 500) { await new Promise((r) => setTimeout(r, 2000 * (attempt + 1))); continue; }
    if ((res.status === 400 || res.status === 422) && !plainOnly) {
      plainOnly = true;
      console.log('  (Zusatz vom Modell abgelehnt, weiter ohne:', msg.slice(0, 160).replace(/\s+/g, ' '), ')');
      continue;
    }
    const e = new Error(`HTTP ${res.status}: ${msg.slice(0, 300)}`);
    e.stop = res.status === 401 || res.status === 402 || res.status === 403 || /quota/i.test(msg);
    throw e;
  }
  throw new Error('zu viele Fehlversuche');
}

function writePack(jobs) {
  const items = [];
  const bufs = [];
  let missing = 0;
  for (const job of jobs) {
    const f = cacheFile(job);
    if (!fs.existsSync(f)) { missing++; continue; }
    const b = fs.readFileSync(f);
    items.push([jobKey(job), b.length]);
    bufs.push(b);
  }
  const bin = Buffer.concat([Buffer.from('DINOSTIMME1\n' + JSON.stringify({ voice: 'el:' + cfg.id, items }) + '\n', 'utf8'), ...bufs]);
  fs.writeFileSync(P('voice', PACK), bin);
  fs.writeFileSync(P('voice', 'index.json'), JSON.stringify({ v: 1, file: PACK, hash: sha(bin).slice(0, 12), count: items.length, voice: cfg }) + '\n');
  console.log(`Paket: ${items.length} Aufnahmen, ${(bin.length / 1048576).toFixed(1)} MB${missing ? `, ${missing} fehlen noch` : ', vollständig'}`);
}

async function generate(jobs, key) {
  fs.mkdirSync(cacheDir, { recursive: true });
  let done = 0;
  let n = 0;
  for (const job of jobs) {
    try {
      fs.writeFileSync(cacheFile(job), await tts(key, job));
      done++;
      n += chars(job);
      if (done % 20 === 0 || done === jobs.length) console.log(`  ${done}/${jobs.length} (${n} Zeichen)`);
    } catch (e) {
      console.error(`Fehler bei "${label(job)}": ${e.message}`);
      if (e.stop) { console.error('Abbruch. Bereits erzeugte Aufnahmen bleiben erhalten; später einfach "build" erneut starten.'); break; }
    }
  }
  return done;
}

const needVoice = () => { if (!cfg.id) { console.error('In voice/config.json fehlt die id der Stimme (siehe "voices").'); process.exit(1); } };
const jobs = allJobs();
const todo = () => jobs.filter((j) => !fs.existsSync(cacheFile(j)));
const sum = (list) => list.reduce((a, j) => a + chars(j), 0);

if (cmd === 'list') {
  console.log(`gesamt: ${jobs.length} Aufnahmen, ${sum(jobs)} Zeichen`);
  if (cfg.id) { const t = todo(); console.log(`noch zu erzeugen: ${t.length} Aufnahmen, ${sum(t)} Zeichen`); }
  if (args.includes('--all')) jobs.forEach((j) => console.log(`${String(j.speed).padEnd(5)} ${label(j)}`));
} else if (cmd === 'voices') {
  const res = await fetch('https://api.elevenlabs.io/v2/voices?page_size=100', { headers: { 'xi-api-key': apiKey() } });
  if (!res.ok) { console.error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`); process.exit(1); }
  for (const v of (await res.json()).voices) console.log(`${v.voice_id}  ${v.name}  [${v.category || ''}${v.labels && v.labels.language ? ', ' + v.labels.language : ''}]`);
} else if (cmd === 'sample') {
  needVoice();
  const want = ['Hallo! Ich bin der Lern-Dino.', 'Schreib es ab. Dann tippe auf das Hakerl.', 'Ansage:', 'Lama.', 'lah, mah.', 'Limo.', 'Rose.', 'so.',
    'ruh', 'muh', 'lah', 'amm', 'ä', 'Welche Zahl kommt vor 7?', '3 und wie viel sind 7?', '7', 'plus', '5', 'Super!'];
  const pickd = want.map((k) => jobs.find((j) => label(j) === k)).filter(Boolean);
  await generate(pickd.filter((j) => !fs.existsSync(cacheFile(j))), apiKey());
  const out = P('.claude', 'hoerproben', 'eleven');
  fs.mkdirSync(out, { recursive: true });
  const have = pickd.filter((j) => fs.existsSync(cacheFile(j)));
  have.forEach((j, i) => fs.copyFileSync(cacheFile(j), path.join(out, `${String(i + 1).padStart(2, '0')}-${label(j).replace(/[^\wäöüÄÖÜß]+/g, '_').slice(0, 30)}.mp3`)));
  fs.writeFileSync(path.join(out, 'Hoerprobe-alles.mp3'), Buffer.concat(have.map((j) => fs.readFileSync(cacheFile(j)))));
  console.log(`${have.length} Hörproben in ${out}`);
} else if (cmd === 'build') {
  needVoice();
  let t = todo();
  const li = args.indexOf('--limit');
  if (li >= 0) t = t.slice(0, Number(args[li + 1]));
  console.log(`${t.length} Aufnahmen zu erzeugen (${sum(t)} Zeichen)`);
  if (t.length) await generate(t, apiKey());
  writePack(jobs);
} else if (cmd === 'redo') {
  needVoice();
  const t = jobs.filter((j) => args.includes(label(j)));
  if (!t.length) { console.error('Keiner der Texte ist im Paket. Genau so schreiben wie in "list --all".'); process.exit(1); }
  await generate(t, apiKey());
  writePack(jobs);
} else if (cmd === 'dump') {
  // für Tests: fehlende Aufnahmen als JSON (Zieldatei und Sprechtext)
  needVoice();
  fs.mkdirSync(cacheDir, { recursive: true });
  process.stdout.write(JSON.stringify(todo().map((j) => ({ file: cacheFile(j), text: elevenBody(cfg, j).text }))));
} else if (cmd === 'pack') {
  needVoice();
  writePack(jobs);
} else {
  console.error('Unbekannter Befehl. Siehe Kopf der Datei.');
  process.exit(1);
}
