// Lerninhalte: Anlautbilder, Wortschatz, Silben, Sticker, Lob.

export const RAINBOW = ['#e63946', '#f77f00', '#2a9d8f', '#3a86ff', '#8338ec'];

/** Anlautwörter mit Bild je Buchstabe. */
export const ANLAUT = {
  A: [['Affe', '🐵'], ['Apfel', '🍎'], ['Ameise', '🐜']],
  B: [['Ball', '⚽'], ['Banane', '🍌'], ['Biene', '🐝']],
  C: [['Clown', '🤡'], ['Computer', '💻']],
  D: [['Dino', '🦕'], ['Dose', '🥫'], ['Delfin', '🐬']],
  E: [['Ente', '🦆'], ['Elefant', '🐘'], ['Eule', '🦉']],
  F: [['Fisch', '🐟'], ['Frosch', '🐸'], ['Feuer', '🔥']],
  G: [['Gabel', '🍴'], ['Giraffe', '🦒'], ['Geschenk', '🎁']],
  H: [['Hund', '🐕'], ['Haus', '🏠'], ['Hase', '🐇']],
  I: [['Igel', '🦔'], ['Insel', '🏝️']],
  J: [['Jacke', '🧥'], ['Jojo', '🪀']],
  K: [['Katze', '🐈'], ['Krone', '👑'], ['Kuh', '🐄']],
  L: [['Lama', '🦙'], ['Lampe', '💡'], ['Löwe', '🦁']],
  M: [['Maus', '🐭'], ['Mond', '🌙'], ['Mais', '🌽']],
  N: [['Nase', '👃'], ['Nuss', '🌰'], ['Nashorn', '🦏']],
  O: [['Oktopus', '🐙'], ['Orange', '🍊'], ['Oma', '👵']],
  P: [['Pinguin', '🐧'], ['Pizza', '🍕'], ['Panda', '🐼']],
  Q: [['Quak', '🐸']],
  R: [['Rakete', '🚀'], ['Roboter', '🤖'], ['Regenbogen', '🌈']],
  S: [['Sonne', '☀️'], ['Salat', '🥗'], ['Sofa', '🛋️']],
  T: [['Tiger', '🐯'], ['Tomate', '🍅'], ['Torte', '🎂']],
  U: [['Ufo', '🛸'], ['Uhr', '⏰']],
  V: [['Vogel', '🐦'], ['Vulkan', '🌋']],
  W: [['Wolf', '🐺'], ['Wurm', '🪱'], ['Wolle', '🧶']],
  X: [['Xylofon', '🎹']],
  Y: [['Yak', '🐃']],
  Z: [['Zebra', '🦓'], ['Zitrone', '🍋'], ['Zug', '🚂']],
  Ä: [['Äpfel', '🍏']],
  Ö: [['Öl', '🛢️']],
  Ü: [['Überraschung', '🎁']],
};

export const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ'];

/** Wortschatz: [Wort mit Silbentrennung, Bild, Stufe]. Es werden nur Wörter aus gelernten Buchstaben verwendet. */
const BANK = [
  ['Ma-ma', '👩', 1], ['O-ma', '👵', 1], ['O-pa', '👴', 1], ['Pa-pa', '👨', 1], ['La-ma', '🦙', 1], ['Li-mo', '🥤', 1],
  ['Wa-le', '🐋', 1], ['Ro-se', '🌹', 1], ['Lo-se', '🎟️', 1], ['So-fa', '🛋️', 1], ['Na-se', '👃', 1], ['Ha-se', '🐇', 1],
  ['Ho-se', '👖', 1], ['Do-se', '🥫', 1], ['Di-no', '🦕', 1], ['Lu-pe', '🔍', 1], ['Au-to', '🚗', 1], ['U-fo', '🛸', 1],
  ['I-gel', '🦔', 1], ['Ti-ger', '🐯', 1], ['Ga-bel', '🍴', 1], ['To-ma-te', '🍅', 1], ['Ba-na-ne', '🍌', 1],
  ['Me-lo-ne', '🍉', 1], ['Ra-ke-te', '🚀', 1], ['Ro-bo-ter', '🤖', 1], ['Sa-lat', '🥗', 1], ['Re-gen', '🌧️', 1],
  ['Be-sen', '🧹', 1], ['Kä-se', '🧀', 1], ['Lö-we', '🦁', 1], ['Ka-mel', '🐫', 1], ['Fe-der', '🪶', 1],
  ['Su-si', '', 1], ['Ma-mi', '', 1], ['O-mi', '', 1], ['Le-o', '', 1], ['Li-sa', '', 1], ['E-mu', '', 1], ['Mi-a', '', 1],
  ['Lo-la', '', 1], ['Mi-mi', '', 1], ['Ro-sa', '', 1], ['U-we', '', 1], ['E-mil', '', 1], ['A-li', '', 1], ['E-sel', '', 1],
  ['Maus', '🐭', 2], ['Eis', '🍦', 2], ['Ei', '🥚', 2], ['Mais', '🌽', 2], ['A-mei-se', '🐜', 2], ['Wurm', '🪱', 2],
  ['Wol-le', '🧶', 2], ['Mau-er', '🧱', 2], ['Meer', '🌊', 2], ['Ei-mer', '🪣', 2], ['Eu-le', '🦉', 2], ['Rol-ler', '🛴', 2],
  ['Was-ser', '💧', 2], ['Reis', '🍚', 2], ['Sau', '🐖', 2], ['Rol-le', '🧻', 2], ['Son-ne', '☀️', 2], ['In-sel', '🏝️', 2],
  ['En-te', '🦆', 2], ['Af-fe', '🐵', 2], ['Ap-fel', '🍎', 2], ['Wolf', '🐺', 2], ['Lam-pe', '💡', 2], ['Hund', '🐕', 2],
  ['Haus', '🏠', 2], ['Baum', '🌳', 2], ['Ball', '⚽', 2], ['Fisch', '🐟', 2], ['Kat-ze', '🐈', 2], ['Mond', '🌙', 2],
  ['Buch', '📕', 2], ['Bett', '🛏️', 2], ['Brot', '🍞', 2], ['Milch', '🥛', 2], ['Uhr', '⏰', 2], ['Schu-le', '🏫', 2],
  ['Schiff', '🚢', 2], ['Zug', '🚂', 2], ['Bus', '🚌', 2], ['Hut', '🎩', 2], ['Hand', '✋', 2], ['Au-ge', '👁️', 2],
  ['Ohr', '👂', 2], ['Blu-me', '🌸', 2], ['Kro-ne', '👑', 2], ['Piz-za', '🍕', 2], ['Tor-te', '🎂', 2], ['Kuh', '🐄', 2],
  ['Frosch', '🐸', 2], ['Bie-ne', '🐝', 2], ['Kä-fer', '🐞', 2], ['Rad', '🚲', 2], ['Zahn', '🦷', 2], ['Herz', '❤️', 2],
  ['Feu-er', '🔥', 2], ['Dra-che', '🐉', 2], ['Ze-bra', '🦓', 2], ['Del-fin', '🐬', 2], ['Ok-to-pus', '🐙', 2],
  ['E-le-fant', '🐘', 2], ['Gi-raf-fe', '🦒', 2], ['Pin-gu-in', '🐧', 2], ['Kro-ko-dil', '🐊', 2],
];

const usable = (word, letters) => [...word.replace(/-/g, '').toUpperCase()].every((c) => letters.includes(c));

/** Wörter, die das Kind schon lesen kann: {syl:[...], word, emoji, lvl} */
export function wordBank(letters) {
  return BANK.filter(([w]) => usable(w, letters)).map(([w, emoji, lvl]) => ({ syl: w.split('-'), word: w.replace(/-/g, ''), emoji, lvl }));
}

const VOWELS = 'aeiouäöü';
export const isVowel = (c) => VOWELS.includes(c.toLowerCase());
const DIPH = ['au', 'ei', 'eu', 'äu', 'ie', 'ai', 'aa', 'ee', 'oo'];

/** Einfache Silbentrennung für selbst eingegebene Wörter. */
export function syllabify(w) {
  const lw = w.toLowerCase();
  const nuclei = [];
  let i = 0;
  while (i < lw.length) {
    if (VOWELS.includes(lw[i])) {
      let j = i + 1;
      if (j < lw.length && DIPH.includes(lw.slice(i, j + 1))) j++;
      nuclei.push([i, j]);
      i = j;
    } else i++;
  }
  if (nuclei.length <= 1) return [w];
  const cuts = [];
  for (let k = 0; k < nuclei.length - 1; k++) {
    const a = nuclei[k][1];
    const b = nuclei[k + 1][0];
    let cut = a;
    if (b - a > 1) {
      const m = lw.slice(a, b).match(/(sch|ch|ck|ph|qu)$/);
      cut = Math.max(a, b - (m ? m[0].length : 1));
    }
    cuts.push(cut);
  }
  const out = [];
  let p = 0;
  for (const c of cuts) { out.push(w.slice(p, c)); p = c; }
  out.push(w.slice(p));
  return out.filter(Boolean);
}

/** Silben wie auf den Leseblättern, aus den gelernten Buchstaben gebaut. */
export function syllables(letters) {
  const vow = letters.filter((l) => 'AEIOU'.includes(l)).map((l) => l.toLowerCase());
  const con = letters.filter((l) => 'BDFGHJKLMNPRSTWZ'.includes(l)).map((l) => l.toLowerCase());
  const out = [];
  for (const c of con) for (const v of vow) out.push(c + v);
  for (const v of vow) for (const c of con) if ('lmnsf'.includes(c)) out.push(v + c);
  return out;
}

export const cap = (s) => s[0].toUpperCase() + s.slice(1);

export const STICKERS = [
  ['🦕', 'Langhals'], ['🦖', 'T-Rex'], ['🐊', 'Krokodil'], ['🐢', 'Schildkröte'], ['🦎', 'Eidechse'], ['🐉', 'Drache'],
  ['🦁', 'Löwe'], ['🐯', 'Tiger'], ['🐘', 'Elefant'], ['🦒', 'Giraffe'], ['🦓', 'Zebra'], ['🦛', 'Nilpferd'],
  ['🦏', 'Nashorn'], ['🐒', 'Affe'], ['🦜', 'Papagei'], ['🦉', 'Eule'], ['🦅', 'Adler'], ['🐧', 'Pinguin'],
  ['🐬', 'Delfin'], ['🐳', 'Wal'], ['🦈', 'Hai'], ['🐙', 'Oktopus'], ['🦀', 'Krabbe'], ['🦋', 'Schmetterling'],
  ['🐝', 'Biene'], ['🐞', 'Marienkäfer'], ['🦊', 'Fuchs'], ['🐺', 'Wolf'], ['🐻', 'Bär'], ['🐼', 'Panda'],
  ['🐨', 'Koala'], ['🦄', 'Einhorn'], ['🚀', 'Rakete'], ['🛸', 'Ufo'], ['🤖', 'Roboter'], ['🏆', 'Pokal'],
];

export const PRAISE = ['Super!', 'Bravo!', 'Toll gemacht!', 'Spitze!', 'Genau so!', 'Weiter so!', 'Wow!', 'Sehr fleißig!', 'Klasse!'];
export const COUNT_THINGS = ['🍎', '⭐', '🎈', '🚗', '🐟', '🦕', '⚽', '🍓', '🐞', '🧁'];

export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
