// Töne (ohne Dateien, direkt erzeugt) und Sprachausgabe.
import { state } from './store.js';
import { recKeys, getRec } from './rec.js';
import { synth, stimmeReady, toJob } from './stimme.js';

let ctx = null;
function ac() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (A) ctx = new A();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function seq(freqs, dur = 0.09, type = 'sine', vol = 0.16) {
  if (!state.settings.sound) return;
  const a = ac();
  if (!a) return;
  freqs.forEach((f, i) => {
    const t = a.currentTime + i * dur;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.6);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur * 1.7);
  });
}

export const sfx = {
  tap: () => seq([520], 0.04, 'sine', 0.08),
  ok: () => seq([660, 880], 0.09),
  no: () => seq([240, 190], 0.13, 'triangle', 0.14),
  star: () => seq([784, 988, 1175, 1568], 0.08),
  fanfare: () => seq([523, 659, 784, 1047, 784, 1047, 1319], 0.12, 'triangle', 0.18),
};

let voice = null;

/** Alle deutschen Stimmen des Geräts, die besten zuerst (Online-/Premium-Stimmen klingen natürlicher). */
export function germanVoices() {
  if (!('speechSynthesis' in window)) return [];
  const score = (v) => (v.localService ? 0 : 4) + (/natural|neural|premium|enhanced|wavenet|online/i.test(v.name) ? 2 : 0) + (/^de[-_]AT/i.test(v.lang) ? 1 : 0);
  return speechSynthesis.getVoices().filter((v) => /^de/i.test(v.lang)).sort((x, y) => score(y) - score(x));
}

function pickVoice() {
  const vs = germanVoices();
  voice = vs.find((v) => v.name === state.settings.voiceName) || vs[0] || null;
}
export const refreshVoice = pickVoice;
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

export const canSpeak = () => state.settings.voice && (stimmeReady() || 'speechSynthesis' in window);

let seqNo = 0;
let curAudio = null;
let curSrc = null;

function speakText(text, { rate = 0.9 } = {}) {
  return new Promise((res) => {
    if (!state.settings.voice || !('speechSynthesis' in window) || !text) return res();
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = voice?.lang || 'de-DE';
      if (voice) u.voice = voice;
      u.rate = rate;
      u.pitch = 1;
      const timer = setTimeout(res, 4000 + text.length * 130);
      const done = () => { clearTimeout(timer); res(); };
      u.onend = done;
      u.onerror = done;
      speechSynthesis.speak(u);
    } catch { res(); }
  });
}

/** Fertiges Audio der natürlichen Stimme abspielen. */
function playPcm({ pcm, rate }) {
  return new Promise((res) => {
    const a = ac();
    if (!a) return res();
    try {
      const buf = a.createBuffer(1, pcm.length, rate);
      buf.copyToChannel(pcm, 0);
      const src = a.createBufferSource();
      src.buffer = buf;
      src.connect(a.destination);
      curSrc = src;
      const timer = setTimeout(done, buf.duration * 1000 + 1500);
      function done() { clearTimeout(timer); if (curSrc === src) curSrc = null; res(); }
      src.onended = done;
      src.start();
    } catch { res(); }
  });
}

function playBlob(blob) {
  return new Promise((res) => {
    const url = URL.createObjectURL(blob);
    const a = new Audio(url);
    curAudio = a;
    const done = () => { URL.revokeObjectURL(url); if (curAudio === a) curAudio = null; res(); };
    a.onended = done;
    a.onerror = done;
    a.play().catch(done);
  });
}

/**
 * Vorlesen. input ist ein Text oder eine Liste aus Texten und Objekten:
 *   {rec, text}      eigene Aufnahme, falls vorhanden, sonst Stimme
 *   {ipa, text}      Lautschrift für die natürliche Stimme (Silben, Selbstlaute); text für die Gerätestimme
 * Bricht laufende Ansagen ab.
 */
export async function say(input, opts = {}) {
  let parts = (Array.isArray(input) ? input : [input]).filter(Boolean).map((p) => (typeof p === 'string' ? { text: p } : p));
  if (!stimmeReady()) {
    // Nur die Stimme vom Tablet: aufeinanderfolgende Textteile in einem Zug lesen ("3 plus 4")
    const merged = [];
    for (const p of parts) {
      const last = merged[merged.length - 1];
      const plainText = (x) => x && !x.rec && !x.ipa && !x.speed;
      if (plainText(p) && plainText(last)) last.text += ' ' + p.text; else merged.push({ ...p });
    }
    parts = merged;
  }
  hush();
  const my = seqNo;
  if (!state.settings.voice) return;
  const speed = opts.rate || 0.9;
  // Natürliche Stimme: alle Teile gleich in Auftrag geben, damit sie ohne Pause hintereinander kommen
  const own = (p) => p.rec && state.settings.ownVoice !== false && recKeys.has(p.rec);
  const job = (p) => toJob(p, speed);
  const audio = parts.map((p) => (stimmeReady() && !own(p) && job(p) ? synth(job(p)) : null));
  for (let i = 0; i < parts.length; i++) {
    if (my !== seqNo) return;
    const p = parts[i];
    if (own(p)) {
      const blob = await getRec(p.rec);
      if (my !== seqNo) return;
      if (blob) { await playBlob(blob); continue; }
    }
    const a = audio[i] && await audio[i];
    if (my !== seqNo) return;
    if (a) { await playPcm(a); continue; }
    await speakText(p.text, { rate: p.speed || speed });
  }
}

export function hush() {
  seqNo++;
  try { speechSynthesis?.cancel(); } catch { /* egal */ }
  if (curAudio) { curAudio.pause(); curAudio = null; }
  if (curSrc) { try { curSrc.stop(); } catch { /* schon fertig */ } curSrc = null; }
}
