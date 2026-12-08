// Prüft die Ziffern-Erkennung mit vielen künstlich verwackelten Schreibweisen (läuft am PC).
//   node tools/digit-test.mjs            Trefferquote je Ziffer und die häufigsten Verwechslungen
//   node tools/digit-test.mjs --detail   zusätzlich je Schreibweise
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (f) => import(pathToFileURL(path.join(root, 'js', f)));
const { flatten, DIGIT_FORMS } = await imp('glyphs.js');
const { readNumber } = await imp('recog.js');

// kleiner, fester Zufall, damit die Zahlen vergleichbar bleiben
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Eine Schreibweise verwackeln: Breite, Schräglage, Drehung, Zittern, verrutschte und verkürzte Striche. */
export function wobble(paths, rnd, amount = 1) {
  const u = (lo, hi) => lo + (hi - lo) * rnd();
  const sx = 1 + u(-0.35, 0.3) * amount;
  const sh = u(-0.28, 0.28) * amount;
  const rot = (u(-11, 11) * amount * Math.PI) / 180;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  return paths.map((d) => {
    let pts = flatten(d).flat();
    // feiner unterteilen, damit das Zittern auch gerade Striche trifft
    const fine = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8));
      for (let k = 1; k <= n; k++) fine.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    pts = fine;
    const cutA = Math.floor(pts.length * u(0, 0.07) * amount);
    const cutB = Math.floor(pts.length * u(0, 0.07) * amount);
    if (pts.length - cutA - cutB >= 4) pts = pts.slice(cutA, pts.length - cutB);
    const ox = u(-7, 7) * amount, oy = u(-7, 7) * amount;
    const f1 = u(0.6, 2.2), f2 = u(0.6, 2.2), p1 = u(0, 6.28), p2 = u(0, 6.28);
    const amp = u(1, 6) * amount;
    return pts.map(([x, y], i) => {
      const t = i / pts.length;
      let X = (x - 55) * sx + (y - 100) * sh + ox + amp * Math.sin(f1 * 6.28 * t + p1);
      let Y = y - 100 + oy + amp * Math.sin(f2 * 6.28 * t + p2);
      return [55 + X * cos - Y * sin, 100 + X * sin + Y * cos];
    });
  });
}

export function run(read, { samples = 150, amount = 1, detail = false } = {}) {
  const rows = [];
  let all = 0, allOk = 0;
  for (const [digit, ways] of Object.entries(DIGIT_FORMS)) {
    let n = 0, ok = 0;
    const wrong = {};
    for (const [name, paths] of Object.entries(ways)) {
      const rnd = rng(digit * 1000 + name.length * 7 + 1);
      let wn = 0, wok = 0;
      const ww = {};
      for (let i = 0; i < samples; i++) {
        const got = read(wobble(paths, rnd, i === 0 ? 0 : amount));
        wn++;
        if (got === digit) wok++;
        else { const k = got == null ? '?' : got; ww[k] = (ww[k] || 0) + 1; wrong[k] = (wrong[k] || 0) + 1; }
      }
      n += wn;
      ok += wok;
      if (detail) rows.push(`   ${digit} ${name.padEnd(26)} ${String(Math.round((100 * wok) / wn)).padStart(3)} %  ${fmt(ww, wn)}`);
    }
    all += n;
    allOk += ok;
    rows.push(`${digit}: ${String(Math.round((100 * ok) / n)).padStart(3)} %  ${fmt(wrong, n)}`);
  }
  rows.push(`gesamt: ${((100 * allOk) / all).toFixed(1)} %`);
  return { text: rows.join('\n'), rate: allOk / all };
}

function fmt(wrong, n) {
  return Object.entries(wrong).sort((a, b) => b[1] - a[1]).slice(0, 4)
    .map(([k, v]) => `${k}: ${Math.round((100 * v) / n)} %`).join(', ');
}

/** Zweistellige Zahlen 10 bis 20: zwei verwackelte Ziffern nebeneinander, mal eng, mal weit. */
export function runPairs(read, { samples = 40, amount = 1 } = {}) {
  const rnd = rng(4711);
  const wrong = {};
  let n = 0, ok = 0;
  for (let num = 10; num <= 20; num++) {
    for (let i = 0; i < samples; i++) {
      const strokes = [];
      let x = 0;
      for (const ch of String(num)) {
        const ways = Object.values(DIGIT_FORMS[ch]);
        const ws = wobble(ways[Math.floor(rnd() * ways.length)], rnd, amount);
        let x0 = Infinity, x1 = -Infinity;
        for (const s of ws) for (const p of s) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
        for (const s of ws) strokes.push(s.map((p) => [p[0] - x0 + x, p[1]]));
        x += x1 - x0 + 6 + rnd() * 50;
      }
      const got = read(strokes);
      n++;
      if (got === String(num)) ok++;
      else { const k = `${num}→${got == null ? '?' : got}`; wrong[k] = (wrong[k] || 0) + 1; }
    }
  }
  return `10 bis 20: ${((100 * ok) / n).toFixed(1)} %  ${fmt(wrong, n)}`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name, def) => { const i = process.argv.indexOf(name); return i >= 0 ? Number(process.argv[i + 1]) : def; };
  const opt = { samples: arg('--n', 40), amount: arg('--stark', 1), detail: process.argv.includes('--detail') };
  const t0 = Date.now();
  const res = run(readNumber, opt);
  const per = (Date.now() - t0) / (opt.samples * Object.values(DIGIT_FORMS).reduce((a, w) => a + Object.keys(w).length, 0));
  console.log(res.text);
  console.log(runPairs(readNumber, { samples: Math.ceil(opt.samples / 2), amount: opt.amount }));
  console.log(`Rechenzeit je Zahl: ${per.toFixed(1)} ms`);
}
