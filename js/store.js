// Gespeicherter Zustand (lokal am Gerät in localStorage; optional gesichert über sync.js).
import { STICKERS } from './content.js';

const KEY = 'lernwelt.v1'; // Speicherplatz aus der Zeit vor den Profilen
export const EGG_COST = 8; // Sterne bis zum nächsten Sticker
export const GOAL_BONUS = 2; // Bonus-Sterne fürs Tagesziel

const defaults = () => ({
  v: 1,
  id: '',
  name: '',
  avatar: '🦖',
  mod: 0, // Zeitpunkt der letzten Änderung (für die Sicherung)
  settings: {
    letters: ['M', 'L', 'A', 'O', 'I', 'S', 'E', 'U', 'W', 'R'],
    goal: 3,
    penOnly: true,
    strict: 1,
    mathMax: 10,
    minus: false,
    mathInput: 'pen',
    hand: 'right', // Schreibhand: die Knöpfe neben dem Zahlenfeld liegen auf der anderen Seite
    voice: true,
    sound: true,
    adventOn: true, // Adventkalender im Dezember zeigen
    adventRounds: 3, // Runden pro Türchen
    selfUnlock: 0, // so viele Buchstaben darf das Kind pro Zeitraum selbst freischalten (0 = aus)
    selfPeriod: 'week', // day | week | month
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
  advent: null, // Adventkalender: {y: Jahr, open: {Tür: Datum}, tree: {Tür: {x, y}}}
  digitInk: { own: {}, auto: {} }, // Schriftproben der Ziffern: eingelernt (own) und aus richtigen Antworten gemerkt (auto)
  cards: [], // gesammelte Sammelkarten (Nummern)
  cardPts: 0, // Sterne auf dem Weg zur nächsten Karte
  unlocks: [], // selbst freigeschaltete Buchstaben: [{id, d: Datum}]
  days: {},
  played: {},
});

// ---------------------------------------------------------------- Profile (mehrere Kinder)
// Jedes Kind hat einen eigenen Speicherplatz 'lernwelt.p.<id>'; META merkt sich die Liste und wer gerade übt.

const META = 'lernwelt.profiles';
const PKEY = (id) => 'lernwelt.p.' + id;
export const AVATARS = ['🦖', '🦊', '🐼', '🦁', '🐸', '🦄', '🐙', '🐶', '🐱', '🐰', '🐯', '🐵'];

const readJSON = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
const writeJSON = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* Speicher voll/gesperrt */ } };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fill = (raw) => { const d = defaults(); return { ...d, ...raw, settings: { ...d.settings, ...(raw.settings || {}) } }; };

let meta = readJSON(META);
if (!meta || !Array.isArray(meta.list)) {
  meta = { active: null, list: [] };
  // Stand aus der Zeit vor den Profilen übernehmen
  const old = readJSON(KEY);
  if (old && old.v === 1 && (old.name || old.setupDone || old.stars)) {
    const id = newId();
    writeJSON(PKEY(id), { ...old, id, avatar: AVATARS[0], mod: Date.now() });
    meta = { active: id, list: [{ id, name: old.name || '', avatar: AVATARS[0] }] };
    writeJSON(META, meta);
    try { localStorage.removeItem(KEY); } catch { /* egal */ }
  }
}

const listeners = new Set();
/** fn(id, grund) wird nach jedem Speichern eines Profils aufgerufen (für die Sicherung) */
export const onSave = (fn) => { listeners.add(fn); };

export const state = {};
function setState(data) {
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, data);
}
{
  const raw = meta.active && readJSON(PKEY(meta.active));
  if (!raw) meta.active = null;
  setState(raw ? fill(raw) : defaults());
}

export const profiles = () => meta.list.map((p) => ({ ...p }));
export const activeId = () => meta.active;
export const readProfile = (id) => { const raw = readJSON(PKEY(id)); return raw ? fill(raw) : null; };

export function save(reason = 'edit') {
  const id = meta.active;
  if (!id) return;
  state.mod = Date.now();
  writeJSON(PKEY(id), state);
  const m = meta.list.find((p) => p.id === id);
  if (m && (m.name !== state.name || m.avatar !== state.avatar)) { m.name = state.name; m.avatar = state.avatar; writeJSON(META, meta); }
  listeners.forEach((fn) => fn(id, reason));
}

export function switchProfile(id) {
  const raw = readJSON(PKEY(id));
  if (!raw) return false;
  meta.active = id;
  writeJSON(META, meta);
  setState(fill(raw));
  return true;
}

export function createProfile(name, avatar = AVATARS[0]) {
  const id = newId();
  meta.list.push({ id, name, avatar });
  meta.active = id;
  setState({ ...defaults(), id, name, avatar });
  writeJSON(META, meta);
  save('new');
  return id;
}

export function deleteProfile(id) {
  meta.list = meta.list.filter((p) => p.id !== id);
  try { localStorage.removeItem(PKEY(id)); } catch { /* egal */ }
  if (meta.active === id) {
    meta.active = null;
    setState(defaults());
    if (meta.list.length) switchProfile(meta.list[0].id);
  }
  writeJSON(META, meta);
}

/** Profil aus der Sicherung übernehmen (neu anlegen oder überschreiben), ohne es als geändert zu melden. */
export function importProfile(data) {
  const id = data.id;
  const before = readJSON(PKEY(id));
  const full = fill(data);
  // die gewählte Stimme gehört zum Gerät, nicht zum Profil
  if (before && before.settings && before.settings.voiceName) full.settings.voiceName = before.settings.voiceName;
  else delete full.settings.voiceName;
  writeJSON(PKEY(id), full);
  const m = meta.list.find((p) => p.id === id);
  if (m) { m.name = full.name; m.avatar = full.avatar; } else meta.list.push({ id, name: full.name, avatar: full.avatar });
  writeJSON(META, meta);
  if (meta.active === id) setState(full);
}

export function resetProgress() {
  const d = defaults();
  Object.assign(state, { items: d.items, stars: 0, egg: 0, stickers: [], placed: {}, cards: [], cardPts: 0, days: {}, played: {}, advent: null, unlocks: [] });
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
  state.cardPts = (state.cardPts || 0) + stars + bonus;
  state.played[gameId] = (state.played[gameId] || 0) + 1;
  let sticker = null;
  if (state.egg >= EGG_COST && state.stickers.length < STICKERS.length) {
    state.egg -= EGG_COST;
    sticker = state.stickers.length;
    state.stickers.push(sticker);
  }
  save('round');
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
