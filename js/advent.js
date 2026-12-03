// Adventkalender: Für jede geschaffte Runden-Portion darf ein Türchen aufgemacht werden (vom 1. bis zum heutigen Tag,
// verpasste Tage lassen sich nachholen). Hinter jedem Türchen steckt ein Weihnachtssticker, der an den Christbaum kommt.
import { state, save, day, dateStr } from './store.js';

export const ADVENT = [
  ['🔔', 'Glocke'], ['⭐', 'Stern'], ['🍪', 'Keks'], ['🕯️', 'Kerze'], ['🎁', 'Geschenk'], ['🎅', 'Nikolaus'],
  ['❄️', 'Schneeflocke'], ['⛄', 'Schneemann'], ['🦌', 'Rentier'], ['🍬', 'Zuckerl'], ['🧦', 'Socke'], ['🎀', 'Masche'],
  ['🍭', 'Lutscher'], ['🧸', 'Teddy'], ['🛷', 'Schlitten'], ['🍎', 'Apfel'], ['🌰', 'Nuss'], ['🧤', 'Handschuh'],
  ['🎺', 'Trompete'], ['🍊', 'Orange'], ['🐻‍❄️', 'Eisbär'], ['🐧', 'Pinguin'], ['👼', 'Engel'], ['🌟', 'Christbaumspitze'],
];
/** Feste, durcheinander gewürfelte Reihenfolge der Türchen wie bei einem echten Kalender. */
export const DOOR_ORDER = [13, 5, 21, 1, 17, 9, 24, 3, 11, 19, 7, 15, 2, 22, 8, 16, 12, 4, 20, 6, 23, 10, 18, 14];

const perDoor = () => Math.max(1, state.settings.adventRounds || 3);

/** Heute im Advent (1. bis 24. Dezember)? Liefert den Tag oder 0. */
export function adventDay(now = new Date()) {
  return now.getMonth() === 11 && now.getDate() <= 24 ? now.getDate() : 0;
}
/** Kalender und Christbaum sind vom 1. Dezember bis 6. Jänner zu sehen. */
export function adventSeason(now = new Date()) {
  if (state.settings.adventOn === false) return false;
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
}

/** Stand für die laufende Saison (wird jedes Jahr neu angelegt). */
export function adv() {
  const now = new Date();
  const y = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  if (!state.advent || state.advent.y !== y) state.advent = { y, open: {}, tree: {} };
  return state.advent;
}

const openedToday = () => Object.values(adv().open).filter((d) => d === dateStr()).length;
/** Wie viele Türchen heute noch aufgemacht werden dürfen (durch geschaffte Runden). */
export const credits = () => (adventDay() ? Math.max(0, Math.floor(day().rounds / perDoor()) - openedToday()) : 0);
/** Türchen bis heute, die noch zu sind. */
export const closedDoors = () => {
  const t = adventDay();
  return Array.from({ length: t }, (_, i) => i + 1).filter((d) => !adv().open[d]);
};
/** Runden, die bis zum nächsten Türchen noch fehlen (0 = jetzt aufmachen). */
export const roundsToNext = () => Math.max(0, perDoor() * (openedToday() + 1) - day().rounds);
export const canOpen = (d) => !!adventDay() && d <= adventDay() && !adv().open[d] && credits() > 0;
export const readyDoor = () => credits() > 0 && closedDoors().length > 0;

export function openDoor(d) {
  adv().open[d] = dateStr();
  save();
}

/** Kurzer Text für Startseite und Kalender. */
export function adventStatus() {
  const t = adventDay();
  if (!t) return Object.keys(adv().open).length ? 'Dein Christbaum 🎄' : 'Frohe Weihnachten! 🎄';
  if (readyDoor()) return 'Ein Türchen wartet auf dich! 🚪';
  if (!closedDoors().length) return 'Heute ist alles offen. Bis morgen!';
  const n = roundsToNext();
  return n === 1 ? 'Noch 1 Runde bis zum Türchen' : `Noch ${n} Runden bis zum Türchen`;
}
