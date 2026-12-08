// Handschrift-Auswertung:
//  1. traceScore  – wurde eine Vorlage sauber nachgefahren?
//  2. classify / checkChar – welcher Buchstabe wurde frei geschrieben? ($P-Punktwolken-Vergleich)
//  3. readNumber  – geschriebene Zahl (ein- oder zweistellig) lesen
// Striche sind immer Arrays von [x, y] in Lineatur-Einheiten (100 = eine Zeile).

import { glyph, flatten, VARIANTS, DIGIT_FORMS } from './glyphs.js';

const N = 32;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function strokeLen(s) {
  let l = 0;
  for (let i = 1; i < s.length; i++) l += dist(s[i - 1], s[i]);
  return l;
}

export function bbox(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const [x, y] of s) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

/** Punkte in gleichmäßigem Abstand entlang eines Linienzugs. */
export function sample(pts, step) {
  if (!pts.length) return [];
  const out = [pts[0]];
  let need = step;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    let d = dist(a, b);
    while (d >= need && d > 0) {
      const t = need / d;
      a = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      out.push(a);
      d -= need;
      need = step;
    }
    need -= d;
  }
  return out;
}

// ---------------------------------------------------------------- Nachspuren

/**
 * ink: alle Stiftpunkte (dicht), tpl: Punkte der Vorlage.
 * coverage  = Anteil der Vorlage, der getroffen wurde
 * precision = Anteil der Tinte, der nahe an der Vorlage liegt
 */
export function traceScore(ink, tpl, tol, tolOut) {
  const t2 = tol * tol;
  const o2 = tolOut * tolOut;
  const covered = tpl.map((t) => {
    for (const p of ink) {
      const dx = p[0] - t[0], dy = p[1] - t[1];
      if (dx * dx + dy * dy <= t2) return true;
    }
    return false;
  });
  let inside = 0;
  for (const p of ink) {
    for (const t of tpl) {
      const dx = p[0] - t[0], dy = p[1] - t[1];
      if (dx * dx + dy * dy <= o2) { inside++; break; }
    }
  }
  return {
    coverage: tpl.length ? covered.filter(Boolean).length / tpl.length : 0,
    precision: ink.length ? inside / ink.length : 0,
    covered,
  };
}

// ---------------------------------------------------------------- $P-Erkennung

/** Winzige Striche (i-Punkt) zu kleinen Kreisen machen, damit sie Gewicht bekommen. */
function fatten(strokes) {
  const b = bbox(strokes);
  const size = Math.max(b.w, b.h, 1);
  return strokes.map((s) => {
    if (strokeLen(s) >= size * 0.09) return s;
    const cx = s.reduce((a, p) => a + p[0], 0) / s.length;
    const cy = s.reduce((a, p) => a + p[1], 0) / s.length;
    const rr = size * 0.045;
    const c = [];
    for (let i = 0; i <= 8; i++) c.push([cx + rr * Math.cos((i * Math.PI) / 4), cy + rr * Math.sin((i * Math.PI) / 4)]);
    return c;
  });
}

function resample(strokes, n) {
  const pts = [];
  strokes.forEach((s, id) => s.forEach((p) => pts.push([p[0], p[1], id])));
  let total = 0;
  for (let i = 1; i < pts.length; i++) if (pts[i][2] === pts[i - 1][2]) total += dist(pts[i - 1], pts[i]);
  const out = [[pts[0][0], pts[0][1]]];
  if (total < 1e-6) {
    while (out.length < n) out.push([pts[0][0], pts[0][1]]);
    return out;
  }
  const I = total / (n - 1);
  let D = 0;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][2] !== pts[i - 1][2]) continue;
    const d = dist(pts[i - 1], pts[i]);
    if (d > 0 && D + d >= I) {
      const t = (I - D) / d;
      const q = [pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1]), pts[i][2]];
      out.push([q[0], q[1]]);
      pts.splice(i, 0, q);
      D = 0;
    } else {
      D += d;
    }
  }
  const last = pts[pts.length - 1];
  while (out.length < n) out.push([last[0], last[1]]);
  return out.slice(0, n);
}

/** Punktwolke: n Punkte, auf Einheitsgröße skaliert, Schwerpunkt im Ursprung. */
export function cloud(strokes, n = N) {
  const clean = strokes.filter((s) => s.length).map((s) => (s.length === 1 ? [s[0], s[0]] : s));
  if (!clean.length) return null;
  const pts = resample(fatten(clean), n);
  const b = bbox([pts]);
  const size = Math.max(b.w, b.h, 1e-6);
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p[0]; cy += p[1]; }
  cx /= n;
  cy /= n;
  return pts.map((p) => [(p[0] - cx) / size, (p[1] - cy) / size]);
}

function cloudDist(a, b, start) {
  const N = a.length;
  const used = new Array(N).fill(false);
  let sum = 0;
  let i = start;
  do {
    let best = -1, min = Infinity;
    for (let j = 0; j < N; j++) {
      if (used[j]) continue;
      const d = dist(a[i], b[j]);
      if (d < min) { min = d; best = j; }
    }
    used[best] = true;
    sum += (1 - ((i - start + N) % N) / N) * min;
    i = (i + 1) % N;
  } while (i !== start);
  return sum;
}

/** Abstand zweier Punktwolken, grob "mittlerer Punktabstand" (0 = identisch). */
export function match(a, b) {
  const N = a.length;
  const step = Math.floor(Math.sqrt(N));
  let min = Infinity;
  for (let i = 0; i < N; i += step) {
    min = Math.min(min, cloudDist(a, b, i), cloudDist(b, a, i));
  }
  return min / (N / 2);
}

const tplCache = new Map();
function templates(ch) {
  if (tplCache.has(ch)) return tplCache.get(ch);
  const list = [];
  const g = glyph(ch);
  if (g.strokes.length) list.push(cloud(g.strokes.map((s) => s.pts)));
  for (const v of [...(VARIANTS[ch] || []), ...Object.values(DIGIT_FORMS[ch] || {})]) list.push(cloud(v.map((d) => flatten(d).flat())));
  tplCache.set(ch, list);
  return list;
}

/** Sortierte Kandidatenliste [{ch, d}], bestes zuerst. */
export function classify(strokes, candidates) {
  const c = cloud(strokes);
  if (!c) return [];
  return candidates
    .map((ch) => ({ ch, d: Math.min(...templates(ch).map((t) => match(c, t))) }))
    .sort((a, b) => a.d - b.d);
}

// Buchstaben, die gleich aussehen und sich nur in der Größe unterscheiden.
const TWINS = ['oO0', 'sS', 'wW', 'uU', 'cC', 'vV', 'xX', 'zZ', 'Il1', 'kK', 'pP'];
const shapeKey = (ch) => TWINS.find((t) => t.includes(ch)) || ch;

const TALL = /[A-ZÄÖÜbdfhklt]/;
const NO_SIZE = /[ijgpqyäöüß0-9+=-]/;

/** Gibt es einen kleinen, abgesetzten Strich ganz oben (i-Punkt)? */
function hasDot(strokes) {
  if (strokes.length < 2) return false;
  const all = bbox(strokes);
  return strokes.some((s) => {
    const b = bbox([s]);
    return Math.max(b.w, b.h) < all.h * 0.3 && b.y1 < all.y0 + all.h * 0.4;
  });
}

const LIMIT = [0.34, 0.29, 0.25]; // maximal erlaubter Abstand (locker, normal, genau)
const RATIO = [1.6, 1.35, 1.18]; // wie viel schlechter als der beste Kandidat erlaubt ist

/**
 * Prüft, ob in einem Kästchen das erwartete Zeichen steht.
 * -> {ok:true} oder {ok:false, reason:'shape'|'big'|'small', read}
 */
export function checkChar(strokes, expected, candidates, strict = 1) {
  const cands = [...new Set([...candidates, expected])];
  const res = classify(strokes, cands);
  if (!res.length) return { ok: false, reason: 'shape', read: null };
  const best = res[0];
  const exp = res.find((x) => x.ch === expected);
  const shapeOK = exp.d <= LIMIT[strict]
    && (exp.d <= best.d * RATIO[strict] + 0.01 || shapeKey(best.ch) === shapeKey(expected));
  if (!shapeOK) return { ok: false, reason: 'shape', read: best.d <= LIMIT[strict] ? best.ch : null, d: exp.d };
  // i und j brauchen einen Punkt, I und l dürfen keinen haben
  if (/[ij]/.test(expected) && !hasDot(strokes)) return { ok: false, reason: 'shape', read: 'l' };
  if (/[Il]/.test(expected) && hasDot(strokes)) return { ok: false, reason: 'shape', read: 'i' };
  if (!NO_SIZE.test(expected)) {
    const top = bbox(strokes).y0 / 100; // 0 = Dach oben, 1 = Mittellinie
    if (TALL.test(expected) && top > 0.74) return { ok: false, reason: 'big', read: expected };
    if (!TALL.test(expected) && top < 0.28) return { ok: false, reason: 'small', read: expected };
  }
  return { ok: true, d: exp.d };
}

/**
 * Prüft ein frei auf die Zeile geschriebenes Wort (ohne Kästchen).
 * Die Striche werden von links nach rechts so auf die erwarteten Buchstaben verteilt,
 * dass sie insgesamt am besten passen; danach wird jeder Buchstabe einzeln geprüft.
 * -> {ok, bad: [Positionen der Buchstaben, die nicht stimmen]}
 */
export function checkWord(strokes, word, candidates, strict = 1) {
  const chars = [...word];
  const n = chars.length;
  const ss = strokes.filter((st) => st.length)
    .map((st) => ({ st, b: bbox([st]) }))
    .sort((p, q) => (p.b.x0 + p.b.x1) - (q.b.x0 + q.b.x1))
    .map((o) => o.st);
  const m = ss.length;
  if (m < n || m > n * 4) return { ok: false, bad: chars.map((_, i) => i) };
  const MAXG = 4; // höchstens so viele Striche pro Buchstabe
  const memo = new Map();
  // Striche, zwischen denen eine deutliche Lücke liegt, gehören nicht zum selben Buchstaben
  const boxes = ss.map((st) => bbox([st]));
  const GAP = 20;
  const together = (i, j) => {
    let right = boxes[i].x1;
    for (let q = i + 1; q < j; q++) {
      if (boxes[q].x0 - right > GAP) return false;
      right = Math.max(right, boxes[q].x1);
    }
    return true;
  };
  const cost = (i, j, k) => {
    const key = i + ',' + j + ',' + k;
    if (!memo.has(key)) {
      if (!together(i, j)) { memo.set(key, Infinity); return Infinity; }
      const r = classify(ss.slice(i, j), [chars[k]]);
      memo.set(key, r.length ? r[0].d : Infinity);
    }
    return memo.get(key);
  };
  // best[k][j]: kleinste Summe, wenn die ersten j Striche die ersten k Buchstaben bilden
  const best = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(Infinity));
  const from = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(-1));
  best[0][0] = 0;
  for (let k = 1; k <= n; k++) {
    for (let j = k; j <= m - (n - k); j++) {
      for (let i = Math.max(k - 1, j - MAXG); i < j; i++) {
        if (best[k - 1][i] === Infinity) continue;
        const c = best[k - 1][i] + cost(i, j, k - 1);
        if (c !== Infinity && c < best[k][j]) { best[k][j] = c; from[k][j] = i; }
      }
    }
  }
  if (best[n][m] === Infinity) return { ok: false, bad: chars.map((_, i) => i) };
  const bad = [];
  let j = m;
  for (let k = n; k >= 1; k--) {
    const i = from[k][j];
    if (!checkChar(ss.slice(i, j), chars[k - 1], candidates, strict).ok) bad.unshift(k - 1);
    j = i;
  }
  return { ok: bad.length === 0, bad };
}

// ---------------------------------------------------------------- Zahlen

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const ND = 48; // Ziffern feiner abtasten als Buchstaben
const NUM_LIMIT = 0.36;

let digitTpl = null;
function digitTemplates() {
  if (!digitTpl) {
    digitTpl = DIGITS.map((ch) => ({
      ch,
      list: Object.values(DIGIT_FORMS[ch]).map((v) => cloud(v.map((d) => flatten(d).flat()), ND)),
    }));
  }
  return digitTpl;
}

// Eigene Schriftproben des Kindes (im Eltern-Bereich eingelernt oder aus richtigen Antworten gemerkt).
let userTpl = {};
let userSig = '';
/** map: {Ziffer: [Schriftprobe, ...]}, jede Probe ist eine Liste von Strichen. */
export function setUserDigits(map) {
  const sig = JSON.stringify(map || {});
  if (sig === userSig) return;
  userSig = sig;
  userTpl = {};
  for (const [ch, list] of Object.entries(map || {})) userTpl[ch] = list.map((st) => cloud(st, ND)).filter(Boolean);
}

/** Tupfer vom Handballen oder vom Absetzen des Stifts weglassen (Ziffern haben keine Punkte). */
export function cleanInk(strokes) {
  const ss = strokes.filter((s) => s.length);
  if (ss.length < 2) return ss;
  const all = bbox(ss);
  const size = Math.max(all.w, all.h, 1);
  const keep = ss.filter((s) => { const b = bbox([s]); return Math.max(b.w, b.h) >= size * 0.1; });
  return keep.length ? keep : ss;
}

/** Schriftprobe klein und einheitlich ablegen (größte Ausdehnung = 100, wenige Punkte). */
export function packInk(strokes) {
  const ss = cleanInk(strokes).filter((s) => s.length > 1);
  if (!ss.length) return null;
  const b = bbox(ss);
  const size = Math.max(b.w, b.h, 1);
  return ss.map((s) => sample(s, size / 24).map((p) => [Math.round(((p[0] - b.x0) / size) * 100), Math.round(((p[1] - b.y0) / size) * 100)]))
    .filter((s) => s.length > 1);
}

/**
 * 1 oder 7? Die Fahne der 1 steigt schräg an, das Dach der 7 liegt oben.
 * Gemessen wird, wie tief der Anfang des Strichs unter der Ecke rechts oben hängt (0 = gleich hoch).
 */
function flagRise(strokes) {
  const b = bbox(strokes);
  const s = strokes.reduce((a, c) => (strokeLen(c) > strokeLen(a) ? c : a));
  let corner = 0;
  s.forEach((p, i) => { if (p[0] - p[1] > s[corner][0] - s[corner][1]) corner = i; });
  const before = s.slice(0, corner);
  if (before.length < 2 || b.w < b.h * 0.22) return 1; // nur ein Strich: eine 1
  const top = s[corner][1];
  const xm = (Math.min(...before.map((p) => p[0])) + s[corner][0]) / 2;
  const left = before.filter((p) => p[0] <= xm);
  return left.reduce((a, p) => a + (p[1] - top), 0) / left.length / Math.max(b.h, 1);
}

/**
 * Wie breit und wie lückenlos ist die Tinte in einem waagrechten Streifen (from..to, 0 = oben, 1 = unten)?
 * -> {wide: Breite im Verhältnis zur Höhe, full: Anteil ohne Lücken}
 */
function band(strokes, from, to) {
  const b = bbox(strokes);
  const h = Math.max(b.h, 1);
  const pts = strokes.flatMap((s) => sample(s, h / 60)).filter((p) => p[1] >= b.y0 + h * from && p[1] <= b.y0 + h * to);
  if (pts.length < 2) return { wide: 0, full: 1 };
  const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0]));
  if (x1 - x0 < h * 0.06) return { wide: (x1 - x0) / h, full: 1 };
  const bins = new Array(8).fill(false);
  for (const p of pts) bins[Math.min(7, Math.floor(((p[0] - x0) / (x1 - x0)) * 8))] = true;
  return { wide: (x1 - x0) / h, full: bins.filter(Boolean).length / 8 };
}

/** Welche Ziffer ist das? -> [{ch, d}], beste zuerst. Kennt viele Kinder-Schreibweisen. */
export function classifyDigit(strokes) {
  const c = cloud(strokes, ND);
  if (!c) return [];
  const res = digitTemplates()
    .map(({ ch, list }) => {
      const d = Math.min(...list.map((t) => match(c, t)));
      const own = Math.min(Infinity, ...(userTpl[ch] || []).map((t) => match(c, t)));
      return { ch, d: Math.min(d, own), own: own < d };
    })
    .sort((a, b) => a.d - b.d);
  // Passt eine eigene Schriftprobe des Kindes am besten, gilt sie ohne weitere Regeln.
  if (res[0].own) return res;
  // Manche Paare sehen als Punktwolke fast gleich aus; dort entscheidet ein eigenes Merkmal.
  const best = res[0];
  const other = (x, y, ratio) => {
    if (best.ch !== x && best.ch !== y) return false;
    return res.find((r) => r.ch === (best.ch === x ? y : x)).d <= best.d * ratio + 0.02;
  };
  let want = null;
  // ein einzelner, schmaler Strich ist immer eine 1
  const whole = bbox(strokes);
  if (strokes.length === 1 && whole.w < whole.h * 0.2) want = '1';
  // 2 oder 7 (oder 1): die 2 steht auf einem breiten Fuß, die anderen auf einem Strichende
  if (!want && (other('2', '7', 1.6) || other('2', '1', 1.6))) {
    const foot = band(strokes, 0.8, 1).wide >= FOOT;
    const dOf = (ch) => res.find((r) => r.ch === ch).d;
    if (foot) want = '2';
    else if (best.ch === '2') want = dOf('7') <= dOf('1') ? '7' : '1';
  }
  // 1 oder 7: die Fahne der 1 steigt schräg an, das Dach der 7 liegt oben
  if (!want && other('1', '7', 1.6)) want = flagRise(strokes) > RISE ? '1' : '7';
  // 4 oder 9: die offene 4 hat oben eine Lücke, die 9 einen breiten geschlossenen Bogen
  if (!want && other('4', '9', 1.45)) {
    const t = band(strokes, 0, 0.22);
    if (t.full <= 0.5) want = '4';
    else if (t.full >= 0.85 && t.wide >= TOP_WIDE) want = '9';
  }
  if (want && want !== best.ch) {
    const i = res.findIndex((r) => r.ch === want);
    const w = res.splice(i, 1)[0];
    const d = w.d;
    w.d = best.d;
    best.d = d;
    res.unshift(w);
    res.sort((p, q) => p.d - q.d || (p === w ? -1 : 1));
  }
  return res;
}
const RISE = 0.1;
const TOP_WIDE = 0.28;
const FOOT = 0.18;

/**
 * Liest eine handgeschriebene Zahl (bis zwei Ziffern). null = nicht lesbar.
 * Probiert "alles ist eine Ziffer" und jede Teilung in linke und rechte Ziffer und nimmt, was am besten passt.
 * So bleibt eine 4 mit abgesetztem Strich eine 4 und wird nicht zu "61" oder "11".
 */
export function readNumber(strokes) {
  const ss = cleanInk(strokes).map((s) => ({ s, b: bbox([s]) })).sort((a, b) => a.b.x0 - b.b.x0);
  if (!ss.length) return null;
  const all = bbox(ss.map((o) => o.s));
  const H = Math.max(all.h, 1);
  let two = null;
  for (let k = 1; k < ss.length; k++) {
    const L = ss.slice(0, k).map((o) => o.s);
    const R = ss.slice(k).map((o) => o.s);
    const bl = bbox(L), br = bbox(R);
    const gap = (br.x0 - bl.x1) / H; // negativ = die beiden Teile überlappen
    // Zwei Ziffern sind beide annähernd gleich hoch (das Eck einer 4 oder das Dach einer 5 nicht)
    if (gap < -0.12 || bl.h < H * SPLIT_H || br.h < H * SPLIT_H) continue;
    const l = classifyDigit(L)[0], r = classifyDigit(R)[0];
    if (!l || !r) continue;
    const d = Math.max(l.d, r.d) + Math.min(0.1, Math.max(0, 0.05 - gap * 0.4));
    if (!two || d < two.d) two = { txt: l.ch + r.ch, d, gap };
  }
  const o = classifyDigit(ss.map((s) => s.s))[0];
  let one = o ? { txt: o.ch, d: o.d } : null;
  // Steht zwischen zwei hohen Teilen eine Lücke oder ist das Ganze breiter als hoch, ist es eher eine zweistellige Zahl
  if (one && two) one.d += (two.gap > 0.02 ? ONE_PEN : 0) + Math.max(0, all.w / H - 0.85) * 0.25;
  const best = !two || (one && one.d <= two.d) ? one : two;
  return best && best.d <= NUM_LIMIT ? best.txt : null;
}
const SPLIT_H = 0.62;
const ONE_PEN = 0.06;
