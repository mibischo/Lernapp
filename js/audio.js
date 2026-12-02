// Töne (ohne Dateien, direkt erzeugt) und Sprachausgabe.
import { state } from './store.js';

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

export const canSpeak = () => 'speechSynthesis' in window && state.settings.voice;

/** Text vorlesen. Bricht laufende Ansagen ab. */
export function say(text, { rate = 0.9 } = {}) {
  if (!canSpeak() || !text) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice?.lang || 'de-DE';
    if (voice) u.voice = voice;
    u.rate = rate;
    u.pitch = 1;
    speechSynthesis.speak(u);
  } catch { /* Sprachausgabe nicht verfügbar */ }
}

export function hush() {
  try { speechSynthesis?.cancel(); } catch { /* egal */ }
}
