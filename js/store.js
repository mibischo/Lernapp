// Gespeicherter Zustand (nur lokal am Gerät, localStorage).
import { STICKERS } from './content.js';

const KEY = 'lernwelt.v1';
export const EGG_COST = 8; // Sterne bis zum nächsten Sticker
export const GOAL_BONUS = 2; // Bonus-Sterne fürs Tagesziel

const defaults = () => ({
  v: 1,
  name: '',
  settings: {
    letters: ['M', 'L', 'A', 'O', 'I', 'S', 'E', 'U', 'W', 'R'],
    goal: 3,
    penOnly: true,
    strict: 1,
    mathMax: 10,
    minus: false,
    mathInput: 'pen',
    voice: true,
    sound: true,
  },
  lists: [
    { id: 'a1', title: '1. Ansage', date: '2026-11-26', words: ['Su-si', 'La-ma', 'Ma-ma', 'Ma-mi', 'O-ma', 'O-mi'] },
    { id: 'a2', title: '2. Ansage', date: '2026-12-04', words: ['Le-o', 'Wa-le', 'Li-sa', 'Li-mo', 'Lo-se', 'E-mu'] },
  ],
  items: {},
  stars: 0,
  egg: 0,
  stickers: [],
  placed: {}, // eingeklebte Sticker: {Nummer: {p: Seite, x, y}}
  days: {},
  played: {},
});

function load() {
  const d = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && raw.v === 1) return { ...d, ...raw, settings: { ...d.settings, ...raw.settings } };
  } catch { /* kaputte Daten -> neu anfangen */ }
  return d;
}

export const state = load();

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* Speicher voll/gesperrt */ }
}

export function resetProgress() {
  const d = defaults();
  Object.assign(state, { items: d.items, stars: 0, egg: 0, stickers: [], placed: {}, days: {}, played: {} });
  save();
}

export function dateStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function day(key = dateStr()) {
  return state.days[key] || { rounds: 0, stars: 0 };
}

/** Lernstand eines Elements (Buchstabe, Wort, Ziffer, Spiel): lvl 0..3 */
export function item(key) {
  return state.items[key] || { lvl: 0, n: 0, last: 0 };
}

export function bump(key, perfect) {
  const it = { ...item(key) };
  it.n++;
  it.last = Date.now();
  if (perfect && it.lvl < 3) it.lvl++;
  state.items[key] = it;
  save();
  return it;
}

/** Runde abschließen: Sterne gutschreiben, Tagesziel und Sticker prüfen. */
export function finishRound(gameId, stars) {
  const key = dateStr();
  const d = { ...day(key) };
  d.rounds++;
  d.stars += stars;
  let bonus = 0;
  const goalHit = d.rounds === state.settings.goal;
  if (goalHit) bonus = GOAL_BONUS;
  state.days[key] = d;
  state.stars += stars + bonus;
  state.egg += stars + bonus;
  state.played[gameId] = (state.played[gameId] || 0) + 1;
  let sticker = null;
  if (state.egg >= EGG_COST && state.stickers.length < STICKERS.length) {
    state.egg -= EGG_COST;
    sticker = state.stickers.length;
    state.stickers.push(sticker);
  }
  save();
  return { stars, bonus, goalHit, sticker };
}

export const goalDone = (key = dateStr()) => day(key).rounds >= state.settings.goal;

/** Tage in Folge mit geschafftem Tagesziel (heute zählt, bricht aber noch nicht ab). */
export function streak() {
  let n = 0;
  const d = new Date();
  if (goalDone(dateStr(d))) n++;
  for (;;) {
    d.setDate(d.getDate() - 1);
    if (!goalDone(dateStr(d))) break;
    n++;
  }
  return n;
}

/** Montag bis Sonntag der laufenden Woche. */
export function week() {
  const now = new Date();
  const mon = new Date(now);
  mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const names = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  return names.map((name, i) => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i);
    const key = dateStr(d);
    return { name, key, today: key === dateStr(now), future: d > now && key !== dateStr(now), done: goalDone(key), rounds: day(key).rounds };
  });
}

export const plain = (w) => w.replace(/-/g, '');
