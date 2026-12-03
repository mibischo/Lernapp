// Lautschrift (IPA, wie sie eSpeak für Deutsch erzeugt) für einzelne Silben und Selbstlaute.
// Damit spricht die natürliche Stimme Silben genau so, wie sie im Wort klingen ("mu" statt "em-u"),
// und Umlaute als Laut ("ä") statt als Buchstabennamen ("a Umlaut").
// Ganze Wörter und Sätze liest die Stimme selbst; das hier ist nur für das silbenweise Sprechen.

const V = 'aeiouäöüy';
const LONG = { a: 'ɑː', e: 'eː', i: 'iː', o: 'oː', u: 'uː', ä: 'ɛː', ö: 'øː', ü: 'yː', y: 'yː' };
const SHORT = { a: 'a', e: 'ɛ', i: 'ɪ', o: 'ɔ', u: 'ʊ', ä: 'ɛ', ö: 'œ', ü: 'ʏ', y: 'ʏ' };
const DIPH = { ie: 'iː', ei: 'aɪ', ai: 'aɪ', ey: 'aɪ', au: 'aʊ', eu: 'ɔø', äu: 'ɔø', aa: 'ɑː', ee: 'eː', oo: 'oː' };
// Mehrbuchstabige Mitlaute, längste zuerst
const CONS = [
  ['tsch', 'tʃ'], ['sch', 'ʃ'], ['chs', 'ks'], ['ch', 'CH'], ['ck', 'k'], ['ph', 'f'], ['pf', 'pf'], ['qu', 'kv'],
  ['ng', 'ŋ'], ['nk', 'ŋk'], ['tz', 'ts'], ['th', 't'], ['dt', 't'], ['ss', 's'], ['ß', 's'],
];
const SINGLE = { b: 'b', c: 'k', d: 'd', f: 'f', g: 'ɡ', h: 'h', j: 'j', k: 'k', l: 'l', m: 'm', n: 'n', p: 'p', r: 'R', s: 'S', t: 't', v: 'f', w: 'v', x: 'ks', z: 'ts' };
const DEVOICE = { b: 'p', d: 't', ɡ: 'k', v: 'f', z: 's' };
const BACK = /(a|o|u|au|ɑː|oː|uː|aʊ)$/;

/** Wörter, deren letzte Silbe betont ist (dort kein „e“ als Murmellaut). */
const STRESS_LAST = new Set(['kamel', 'paket', 'hotel', 'kakao', 'papier', 'klavier', 'pilot', 'planet', 'kotelett', 'idee', 'allee', 'kaffee']);
/** Einsilbige Wörter mit kurzem Selbstlaut trotz nur eines Mitlauts dahinter. */
const SHORT_WORDS = new Set(['bus', 'das', 'was', 'es', 'mit', 'hat', 'ob', 'ab', 'an', 'am', 'im', 'in', 'um', 'um', 'von', 'ist', 'bin', 'hin', 'weg']);
/** Einsilbige Wörter mit langem Selbstlaut trotz zwei Mitlauten. */
const LONG_WORDS = new Set(['mond', 'pferd', 'obst', 'erde', 'trost', 'öl', 'ur', 'uhr', 'ohr', 'ei', 'eis']);
/** Nach diesen Mitlauten ist der Selbstlaut immer kurz (Fisch, Topf, Katze, Hexe). */
const SHORT_BEFORE = new Set(['sch', 'tsch', 'pf', 'tz', 'ck', 'x', 'ng', 'nk', 'chs', 'ss']);

/** Zerlegt eine Silbe in [Anfangsmitlaute, Kern, Endmitlaute] (jeweils als Liste von Teilen). */
function split(s) {
  const parts = [];
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    const two = rest.slice(0, 2);
    if (V.includes(rest[0])) {
      if (DIPH[two]) { parts.push({ v: two }); i += 2; continue; }
      parts.push({ v: rest[0] });
      i += 1;
      continue;
    }
    const m = CONS.find(([g]) => rest.startsWith(g));
    if (m) { parts.push({ c: m[0], p: m[1] }); i += m[0].length; continue; }
    // Doppelte Mitlaute (ll, mm, nn, tt ...) sind ein Laut
    if (rest[0] === rest[1] && SINGLE[rest[0]]) { parts.push({ c: two, p: SINGLE[rest[0]], dbl: true }); i += 2; continue; }
    if (SINGLE[rest[0]]) { parts.push({ c: rest[0], p: SINGLE[rest[0]] }); i += 1; continue; }
    i += 1; // unbekanntes Zeichen überspringen
  }
  const vi = parts.findIndex((p) => p.v);
  if (vi < 0) return { on: parts, nuc: null, co: [] };
  // Dehnungs-h direkt nach dem Selbstlaut
  let lj = vi + 1;
  let hLong = false;
  if (parts[lj] && parts[lj].c === 'h' && !(parts[lj + 1] && parts[lj + 1].v)) { hLong = true; lj++; }
  return { on: parts.slice(0, vi), nuc: parts[vi], hLong, co: parts.slice(lj).filter((p) => p.c) };
}

/**
 * Lautschrift einer Silbe.
 * ctx: {i: Index im Wort, n: Anzahl Silben, prev: vorige Silbe, word: ganzes Wort klein}
 * Eine einzelne Silbe (Silben-Übung) ist {i: 0, n: 1}.
 */
export function sylIPA(syl, ctx = {}) {
  const s = syl.toLowerCase();
  const { i = 0, n = 1, prev = '', next = '', word = s } = ctx;
  const last = i === n - 1;
  const { on, nuc, hLong, co } = split(s);
  if (!nuc) return s;
  let out = '';

  // Anfang
  on.forEach((p, k) => {
    let ph = p.p;
    if (k === 0 && (p.c === 's') && on[1] && /^[tp]$/.test(on[1].c)) ph = 'ʃ'; // st, sp am Silbenanfang
    else if (ph === 'S') ph = k === on.length - 1 && !/s$/.test(prev) ? 'z' : 's'; // Ro-se, aber Was-ser
    else if (ph === 'R') ph = k === 0 ? 'r' : 'ɾ';
    else if (ph === 'CH') ph = BACK.test(prev) ? 'x' : 'ç';
    else if (p.c === 'v' && /^(vase|vulkan|vanille|video|villa)/.test(word)) ph = 'v';
    out += ph;
  });

  // Kern
  const v = nuc.v;
  const coLen = co.length;
  const dblAfter = co[0] && co[0].dbl;
  let vph;
  if (DIPH[v]) vph = DIPH[v];
  else if (v === 'y' && last && !coLen && n > 1) vph = 'iː';
  else if (v === 'e' && i > 0 && !STRESS_LAST.has(word.replace(/-/g, ''))) {
    // Murmel-e in unbetonten Silben: Ro-se, Ga-bel, Re-gen; "er" am Ende: Ti-ger
    if (coLen === 1 && co[0].c === 'r') return out + 'ɜ';
    vph = 'ə';
  } else if (hLong) vph = LONG[v];
  else if (!coLen) vph = /^x/.test(next) ? SHORT[v] : LONG[v]; // offene Silbe: lang (ma, Ro-se), aber He-xe
  else if (n === 1 && LONG_WORDS.has(s)) vph = LONG[v];
  else if (SHORT_BEFORE.has(co[0].c)) vph = SHORT[v];
  else if (dblAfter || coLen >= 2) vph = SHORT[v];
  else if (on.length === 0) vph = SHORT[v]; // am, im, ol
  else if (n === 1) vph = SHORT_WORDS.has(s) ? SHORT[v] : LONG[v]; // Hut, Rad, Zug
  else vph = last ? LONG[v] : SHORT[v]; // Sa-lat, aber Son-ne / Ap-fel
  out += vph;
  const backV = BACK.test(vph);

  // Ende
  co.forEach((p, k) => {
    let ph = p.p;
    const end = k === co.length - 1;
    if (ph === 'S') ph = 's';
    else if (ph === 'R') ph = 'ɾ';
    else if (ph === 'CH') ph = backV || BACK.test(out) ? 'x' : 'ç';
    if (end && DEVOICE[ph]) ph = DEVOICE[ph];
    if (end && p.c === 'g' && last && /i$/.test(vph.replace('ː', ''))) ph = 'ç'; // Kö-nig
    out += ph;
  });
  return out;
}

/** Silben mit ihrer Lautschrift: ["Ba","na","ne"] -> [["Ba","bɑː"], ["na","nɑː"], ["ne","nə"]] */
export function sylPairs(syls) {
  const word = syls.join('').toLowerCase();
  return syls.map((s, i) => [s, sylIPA(s, { i, n: syls.length, prev: i ? syls[i - 1].toLowerCase() : '', next: (syls[i + 1] || '').toLowerCase(), word })]);
}

/** Lautschrift für ein Wort, Silbe für Silbe mit kurzen Pausen: ["Ba","na","ne"] -> "ˈbɑː, ˈnɑː, ˈnə." */
export const syllablesIPA = (syls) => sylPairs(syls).map(([, p]) => 'ˈ' + p).join(', ') + '.';

/** Lautschrift einer einzelnen Silbe zum Vorsprechen: "mu" -> "ˈmuː." */
export const syllableIPA = (syl) => 'ˈ' + sylIPA(syl) + '.';

/** Ein Selbstlaut (auch Umlaut oder Zwielaut) als Laut, nicht als Buchstabenname: "ä" -> "ˈɛː." */
export function vowelIPA(ch) {
  const c = ch.toLowerCase();
  return 'ˈ' + (DIPH[c] || LONG[c] || c) + '.';
}
