// Alles, was die App vorlesen kann, als Liste von Sprech-Aufträgen. Daraus entsteht das mitgelieferte
// Stimm-Paket (tools/voice-build.mjs). Ohne Browser-Abhängigkeiten.
// Wichtig: Die Texte müssen buchstabengenau zu denen in games.js, pads.js und app.js passen.
// Was nicht im Paket ist, liest die Stimme vom Tablet.
import { ANLAUT, STICKERS, PRAISE, ALPHABET, GRAPHEMES, syllables, syllableSound, syllablesSound, wordBank } from './content.js';
import { syllableIPA, syllablesIPA, vowelIPA, sylPairs, sylIPA } from './laut.js';
import { toJob, jobKey } from './eleven.js';

// Sprech-Teile (games.js ergänzt bei Wort und Silbe noch die eigene Aufnahme)
export const pW = (word) => ({ text: word + '.' });
export const pS = (syl) => ({ text: syllableSound(syl), ipa: syllableIPA(syl), sy: [[syl, sylIPA(syl)]] });
// Wort Silbe für Silbe ("Ba – na – ne"), langsamer und jede Silbe betont
export const pSY = (syls) => ({ text: syllablesSound(syls) + '.', ipa: syllablesIPA(syls), sy: sylPairs(syls), speed: 0.8 });
// Selbstlaut als Laut ("ä"), nicht als Buchstabenname
export const pVW = (ch) => ({ text: ch, ipa: vowelIPA(ch), sy: [[ch, vowelIPA(ch)]], speed: 0.8 });

export const ADVENT_NAMES = ['Glocke', 'Stern', 'Keks', 'Kerze', 'Geschenk', 'Nikolaus', 'Schneeflocke', 'Schneemann', 'Rentier', 'Zuckerl',
  'Socke', 'Masche', 'Lutscher', 'Teddy', 'Schlitten', 'Apfel', 'Nuss', 'Handschuh', 'Trompete', 'Orange', 'Eisbär', 'Pinguin', 'Engel', 'Christbaumspitze'];

export const PHRASES = [
  // Buchstaben und Ziffern
  'Schau zu und fahr nach!', 'Und noch einmal in Blau!', 'Jetzt klein.', 'Noch einmal!', 'Jetzt beide zusammen.', 'Und in Grün!',
  'Schreib es ab. Dann tippe auf das Hakerl.', 'Und noch einmal!',
  'Womit fängt das Wort an? Schreib den großen und den kleinen Buchstaben!', 'Noch einmal in Blau!', 'Super! Dein neuer Buchstabe.',
  // Lernwörter
  'Fahr das Wort nach!', 'Schreib das Wort ab!', 'Ansage:',
  // Silben, Detektiv, Lesen, Piloten
  'Hör gut zu und tippe die Silbe an!', 'Tippe alle Piloten an:', 'Sie werden gelb!', 'Tippe die Piloten an!',
  'Jetzt mach unter jede Silbe einen Bogen. Sprich das Wort dabei:', 'Mach die Silbenbögen:', 'Mach für jede Silbe einen eigenen Bogen:',
  'Lies das Wort und tippe das richtige Bild an!', 'Welche Piloten fehlen? Schreib sie in die leeren Kästchen.',
  // Mathe
  'Schau nochmal genau!', 'Wie viele sind das? Schreib die Zahl und tippe auf das Hakerl!', 'Wie viele sind das?',
  'Ist das gleich oder ungleich?', 'Kleiner, gleich oder größer?', 'plus', 'minus',
  // Hinweise beim Schreiben
  'Bleib schön auf dem Buchstaben!', 'Nicht kritzeln. Fahr den Buchstaben schön nach!', 'Fahr das Wort jetzt nach.',
  'Schau genau, so schreibt man das Wort. Probier es nochmal!',
  // Startseite, Ergebnis, Stimm-Test
  'Hallo! Üben wir heute?', "Weiter geht's!", 'Tagesziel geschafft! Du bist spitze!', 'Hallo! Schön, dass du da bist!',
  'Heute ist Ansage! Üben wir die Wörter?', 'Morgen ist Ansage! Üben wir die Wörter?',
  'In 2 Tagen ist Ansage! Üben wir die Wörter?', 'In 3 Tagen ist Ansage! Üben wir die Wörter?', 'In 4 Tagen ist Ansage! Üben wir die Wörter?',
  'Ein neuer Sticker:', 'Eine neue Sammelkarte:', 'Eine neue Sammelkarte!', 'Tagesziel geschafft!', 'Hallo! Ich bin der Lern-Dino.', 'Und jetzt Silben:',
  // Adventkalender
  'Du darfst ein Türchen im Adventkalender aufmachen!', 'Dieses Türchen ist erst später dran.',
  'Mach noch eine Runde, dann darfst du ein Türchen aufmachen!', 'Für heute sind alle Türchen offen. Morgen geht es weiter!',
  'Wow! Dein Christbaum ist fertig. Frohe Weihnachten!',
];

/** Namen der gezeichneten Sammelkarten (müssen zu den Titeln in cards.js passen). */
export const TRICK_NAMES = ['Wheelie', 'Manual', 'Bunny Hop', 'Stoppie', 'Drop', 'Treppen-Ride', 'Tabletop', 'Whip',
  'No-Hander', 'Barspin', 'Superman', 'Tailwhip', 'Balance', '360', 'Backflip'];

/** Alle Aufträge des Stimm-Pakets, das Wichtigste zuerst (falls das Guthaben nicht für alles reicht). */
export function allJobs() {
  const out = new Map();
  const add = (part, speed = 0.9) => { const j = toJob(part, speed); if (j && !out.has(jobKey(j))) out.set(jobKey(j), j); };
  const say = (text) => add({ text });

  PHRASES.forEach(say);
  PRAISE.forEach(say);
  for (let n = 0; n <= 20; n++) say(String(n));
  [...'aeiouäöü'].forEach((ch) => add(pVW(ch)));

  // Wörter: Wortschatz, Anlautbilder, Sticker
  const bank = wordBank([...ALPHABET, ...GRAPHEMES]);
  bank.forEach((w) => add(pW(w.word)));
  Object.values(ANLAUT).flat().forEach(([w]) => add(pW(w)));
  STICKERS.forEach(([, name]) => say(name));
  TRICK_NAMES.forEach(say);

  // Silbentafel (in der Silben-Übung langsamer gesprochen)
  syllables(ALPHABET).forEach((s) => add(pS(s), 0.75));

  // Sätze mit Zahlen
  for (let n = 0; n <= 20; n++) {
    say(`Die Lösung ist ${n}.`);
    if (n >= 1) say(`Welche Zahl kommt vor ${n}?`);
    if (n <= 19) say(`Welche Zahl kommt nach ${n}?`);
  }
  for (let d = 0; d <= 9; d++) {
    say(`Das ist die Zahl ${d}. Fahr sie nach!`);
    say(`Schreib die Zahl ${d} ab!`);
    say(`Schreib die Zahl ${d}!`);
  }
  for (let n = 1; n <= 10; n++) {
    say(`Im Zahlenhaus wohnt die ${n}.`);
    for (let a = 0; a <= n; a++) say(`${a} und wie viel sind ${n}?`);
  }

  // Wörter Silbe für Silbe
  bank.forEach((w) => add(pSY(w.syl)));

  // Adventkalender
  ADVENT_NAMES.forEach(say);
  for (let n = 2; n <= 6; n++) say(`Mach noch ${n} Runden, dann darfst du ein Türchen aufmachen!`);

  return [...out.values()];
}
