// Selbst freischalten: Das Kind darf in einem Zeitraum (Tag, Woche, Monat) eine von den Eltern eingestellte Anzahl
// neuer Buchstaben bzw. Lautverbindungen selbst freischalten, immer der Reihe nach wie im Buchstabenbuch.
// Damit nicht alles auf einmal aufgeht, muss der zuletzt selbst freigeschaltete Buchstabe zuerst einmal ohne Fehler geübt sein.
import { state, save, item, dateStr } from './store.js';
import { BOOK_ORDER, ANLAUT } from './content.js';

export const nextLetter = () => BOOK_ORDER.find((id) => !state.settings.letters.includes(id)) || null;

function periodStart(now = new Date()) {
  const p = state.settings.selfPeriod || 'week';
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (p === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (p === 'month') d.setDate(1);
  return d;
}
function nextPeriod() {
  const p = state.settings.selfPeriod || 'week';
  const d = periodStart();
  if (p === 'day') d.setDate(d.getDate() + 1);
  if (p === 'week') d.setDate(d.getDate() + 7);
  if (p === 'month') d.setMonth(d.getMonth() + 1);
  return d;
}

const mine = () => (state.unlocks || []).filter((u) => state.settings.letters.includes(u.id));
export const usedNow = () => {
  const from = dateStr(periodStart());
  return (state.unlocks || []).filter((u) => u.d >= from).length;
};

/**
 * Stand für die Anzeige:
 *   {state:'off'} | {state:'done'} (alle Buchstaben da) | {state:'ready', id}
 *   {state:'practice', id: zuerst üben} | {state:'wait', when: 'morgen' | 'ab Montag' | 'ab 1. Jänner'}
 */
export function unlockState() {
  const max = state.settings.selfUnlock || 0;
  if (!max) return { state: 'off' };
  const id = nextLetter();
  if (!id) return { state: 'done' };
  const last = mine().at(-1);
  if (last && item('L:' + last.id).lvl < 1) return { state: 'practice', id: last.id };
  if (usedNow() >= max) {
    const p = state.settings.selfPeriod || 'week';
    const n = nextPeriod();
    const MONTHS = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
    return { state: 'wait', when: p === 'day' ? 'morgen' : p === 'week' ? 'ab Montag' : `ab 1. ${MONTHS[n.getMonth()]}` };
  }
  return { state: 'ready', id, left: max - usedNow() };
}

export function unlockNext() {
  const u = unlockState();
  if (u.state !== 'ready') return null;
  state.settings.letters = [...state.settings.letters, u.id];
  state.unlocks = [...(state.unlocks || []), { id: u.id, d: dateStr() }];
  save();
  return u.id;
}

/** Anlautwort zum Buchstaben, z. B. ['Maus', '🐭'] */
export const anlaut = (id) => (ANLAUT[id] || [['', '']])[0];
