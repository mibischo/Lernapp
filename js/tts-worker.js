// Natürliche Stimme (Piper, läuft komplett im Browser). Eigener Worker, damit die App beim Rechnen nicht ruckelt.
// Nachrichten:
//   {type:'init', voice:{id, url}}       -> {type:'progress', loaded, total} ... {type:'ready', sampleRate} | {type:'error', msg}
//   {type:'speak', id, text|ipa, speed}  -> {type:'audio', id, pcm} | {type:'audio', id, error}
// text wird mit eSpeak in Lautschrift übersetzt, ipa ist schon Lautschrift (für Silben und Selbstlaute).

const BASE = new URL('../vendor/', import.meta.url).href;
const MODEL_CACHE = 'lernwelt-stimme';

let ort = null;
let session = null;
let config = null;
let phon = null; // {wasm: WebAssembly.Module, data: ArrayBuffer, mod}

const post = (m, t) => self.postMessage(m, t || []);

/** Datei holen; Modelldateien (fremder Server) landen im eigenen Cache, damit sie offline bleiben. */
async function getFile(url, onProgress) {
  const cache = await caches.open(MODEL_CACHE);
  const hit = await cache.match(url);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download fehlgeschlagen (${res.status})`);
  const total = +(res.headers.get('Content-Length') || 0);
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    if (onProgress) onProgress(loaded, total);
  }
  const buf = await new Blob(chunks).arrayBuffer();
  // eigene Dateien legt schon der Service Worker ab, fremde (das Stimm-Modell) hier
  if (!url.startsWith(self.location.origin)) await cache.put(url, new Response(buf, { headers: { 'Content-Type': 'application/octet-stream' } }));
  return buf;
}

async function init(voice) {
  // Engine (gleiche Herkunft, kommt über den Service Worker in den Cache)
  const files = [BASE + 'ort/ort-wasm-simd-threaded.wasm', BASE + 'piper/piper_phonemize.wasm', BASE + 'piper/piper_phonemize.data'];
  const sizes = { model: 0, engine: 34e6 };
  let engineLoaded = 0;
  let modelLoaded = 0;
  const report = () => post({ type: 'progress', loaded: engineLoaded + modelLoaded, total: sizes.engine + (sizes.model || 6.3e7) });

  const engine = Promise.all(files.map(async (u) => {
    let last = 0;
    const buf = await getFile(u, (l) => { engineLoaded += l - last; last = l; report(); });
    return buf;
  }));
  const cfgBuf = getFile(voice.url + '.json');
  const model = getFile(voice.url, (l, t) => { sizes.model = t; modelLoaded = l; report(); });

  const [[ortWasm, phWasm, phData], cfg, modelBuf] = await Promise.all([engine, cfgBuf, model]);
  config = JSON.parse(new TextDecoder().decode(cfg));

  ort = await import(BASE + 'ort/ort.wasm.min.mjs');
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = ortWasm;
  ort.env.wasm.wasmPaths = BASE + 'ort/';
  session = await ort.InferenceSession.create(new Uint8Array(modelBuf), { executionProviders: ['wasm'] });

  const { createPiperPhonemize } = await import(BASE + 'piper/piper_phonemize.mjs');
  phon = { create: createPiperPhonemize, wasm: await WebAssembly.compile(phWasm), data: phData, mod: null, out: null };
  post({ type: 'ready', sampleRate: config.audio.sample_rate });
}

async function phonModule() {
  if (phon.mod) return phon.mod;
  phon.mod = await phon.create({
    print: (d) => { phon.out = d; },
    printErr: () => {},
    locateFile: (u) => u,
    getPreloadedPackage: () => phon.data,
    instantiateWasm: (imports, receive) => {
      WebAssembly.instantiate(phon.wasm, imports).then((inst) => receive(inst, phon.wasm));
      return {};
    },
  });
  return phon.mod;
}

/** Text -> Lautschrift-IDs mit eSpeak (wie beim Training der Stimme). */
async function textIds(text) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const m = await phonModule();
      phon.out = null;
      m.callMain(['-l', config.espeak.voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
      if (phon.out) return JSON.parse(phon.out).phoneme_ids;
    } catch { /* Modul neu anlegen */ }
    phon.mod = null;
  }
  throw new Error('Lautschrift fehlgeschlagen');
}

/** Fertige Lautschrift -> IDs (Anfang, nach jedem Laut eine Pause-ID, Ende). */
function ipaIds(ipa) {
  const map = config.phoneme_id_map;
  const ids = [...map['^'], ...map._];
  for (const ch of ipa.normalize('NFD')) {
    if (!map[ch]) continue; // unbekannte Zeichen weglassen
    ids.push(...map[ch], ...map._);
  }
  ids.push(...map.$);
  return ids;
}

async function speak({ id, text, ipa, speed = 1 }) {
  try {
    const ids = ipa ? ipaIds(ipa) : await textIds(text);
    const inf = config.inference || {};
    const feeds = {
      input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor('float32', Float32Array.from([inf.noise_scale ?? 0.667, (inf.length_scale ?? 1) / speed, inf.noise_w ?? 0.8]), [3]),
    };
    if (config.num_speakers > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
    const out = await session.run(feeds);
    const pcm = new Float32Array(out.output.data);
    post({ type: 'audio', id, pcm }, [pcm.buffer]);
  } catch (e) {
    post({ type: 'audio', id, error: String(e && e.message || e) });
  }
}

// Aufträge nacheinander abarbeiten
let chain = Promise.resolve();
self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') {
    chain = chain.then(() => init(m.voice)).catch((err) => post({ type: 'error', msg: String(err && err.message || err) }));
  } else if (m.type === 'speak') {
    chain = chain.then(() => speak(m));
  }
};
