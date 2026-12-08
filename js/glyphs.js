// Strich-Schrift (Druckschrift) für die Haus-Lineatur.
// Einheiten: 100 = eine Zeile.
//   y =   0  Oberkante Dachboden
//   y = 100  Mittellinie (Decke der Wohnung)
//   y = 200  Grundlinie (Boden der Wohnung)
//   y = 300  Unterkante Keller
// Jeder Buchstabe besteht aus Strichen in Schreibreihenfolge und -richtung.

const r = (n) => Math.round(n * 10) / 10;

/** Ellipsenbogen als Bezier-Pfad. Winkel in Grad, 0 = rechts, 90 = unten. */
export function arc(cx, cy, rx, ry, a0, a1, cont = false) {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90));
  const step = (a1 - a0) / n;
  const rad = (d) => (d * Math.PI) / 180;
  let d = (cont ? 'L' : 'M') + r(cx + rx * Math.cos(rad(a0))) + ' ' + r(cy + ry * Math.sin(rad(a0)));
  for (let i = 0; i < n; i++) {
    const s = rad(a0 + i * step);
    const e = rad(a0 + (i + 1) * step);
    const k = (4 / 3) * Math.tan((e - s) / 4);
    d += ` C${r(cx + rx * (Math.cos(s) - k * Math.sin(s)))} ${r(cy + ry * (Math.sin(s) + k * Math.cos(s)))}`
      + ` ${r(cx + rx * (Math.cos(e) + k * Math.sin(e)))} ${r(cy + ry * (Math.sin(e) - k * Math.cos(e)))}`
      + ` ${r(cx + rx * Math.cos(e))} ${r(cy + ry * Math.sin(e))}`;
  }
  return d;
}

const dot = (x, y) => `M${x} ${y} L${x + 0.5} ${y + 2}`;

const G = {};
const def = (ch, w, ...s) => { G[ch] = { w, s }; };

// ---------- Großbuchstaben ----------
def('A', 130, 'M8 200 L65 0', 'M65 0 L122 200', 'M28 130 L102 130');
def('B', 110, 'M15 0 L15 200', 'M15 0 L50 0 C96 0 96 100 50 100 L15 100', 'M15 100 L58 100 C108 100 108 200 58 200 L15 200');
def('C', 125, arc(68, 100, 58, 100, -42, -318));
def('D', 125, 'M15 0 L15 200', 'M15 0 L45 0 C135 0 135 200 45 200 L15 200');
def('E', 100, 'M15 0 L15 200', 'M15 0 L92 0', 'M15 100 L80 100', 'M15 200 L92 200');
def('F', 95, 'M15 0 L15 200', 'M15 0 L90 0', 'M15 100 L76 100');
def('G', 135, arc(70, 100, 60, 100, -42, -325), 'M80 104 L122 104 L122 158');
def('H', 120, 'M15 0 L15 200', 'M105 0 L105 200', 'M15 100 L105 100');
def('I', 30, 'M15 0 L15 200');
def('J', 90, 'M72 0 L72 140 C72 215 10 215 8 160');
def('K', 115, 'M15 0 L15 200', 'M102 0 L17 108 L106 200');
def('L', 95, 'M15 0 L15 200 L90 200');
def('M', 150, 'M15 0 L15 200', 'M15 0 L75 125 L135 0 L135 200');
def('N', 125, 'M15 0 L15 200', 'M15 0 L110 200 L110 0');
def('O', 140, arc(70, 100, 60, 100, -90, -450));
def('P', 105, 'M15 0 L15 200', 'M15 0 L50 0 C100 0 100 105 50 105 L15 105');
def('Q', 140, arc(70, 100, 60, 100, -90, -450), 'M85 150 L132 206');
def('R', 115, 'M15 0 L15 200', 'M15 0 L50 0 C100 0 100 105 50 105 L15 105 L106 200');
def('S', 110, arc(55, 50, 40, 50, -25, -270) + ' ' + arc(55, 150, 42, 50, -90, 155, true));
def('T', 120, 'M60 0 L60 200', 'M5 0 L115 0');
def('U', 120, 'M15 0 L15 135 C15 222 105 222 105 135 L105 0');
def('V', 120, 'M5 0 L60 200 L115 0');
def('W', 170, 'M5 0 L45 200 L85 0 L125 200 L165 0');
def('X', 110, 'M10 0 L100 200', 'M100 0 L10 200');
def('Y', 110, 'M5 0 L55 100', 'M105 0 L55 100', 'M55 100 L55 200');
def('Z', 110, 'M10 0 L100 0 L10 200 L100 200');

// ---------- Kleinbuchstaben ----------
def('a', 100, arc(48, 150, 40, 50, 0, -360), 'M88 100 L88 200');
def('b', 95, 'M15 0 L15 200', arc(53, 150, 38, 50, -180, 180));
def('c', 88, arc(48, 150, 40, 50, -45, -315));
def('d', 100, arc(48, 150, 40, 50, 0, -360), 'M88 0 L88 200');
def('e', 96, 'M9 150 L87 150 ' + arc(48, 150, 39, 50, 0, -315, true));
def('f', 72, 'M68 22 C62 -6 26 -8 26 32 L26 200', 'M5 100 L58 100');
def('g', 100, arc(48, 150, 40, 50, 0, -360), 'M88 100 L88 250 C88 305 22 305 12 266');
def('h', 98, 'M15 0 L15 200', 'M15 142 C20 90 84 85 84 142 L84 200');
def('i', 30, 'M15 100 L15 200', dot(15, 62));
def('j', 56, 'M42 100 L42 250 C42 300 8 300 4 268', dot(42, 62));
def('k', 92, 'M15 0 L15 200', 'M82 100 L17 156 L88 200');
def('l', 46, 'M15 0 L15 172 Q15 200 42 197');
def('m', 150, 'M15 100 L15 200', 'M15 142 C20 90 75 85 75 142 L75 200', 'M75 142 C80 90 135 85 135 142 L135 200');
def('n', 98, 'M15 100 L15 200', 'M15 142 C20 90 84 85 84 142 L84 200');
def('o', 96, arc(48, 150, 40, 50, -90, -450));
def('p', 96, 'M15 100 L15 300', arc(53, 150, 38, 50, -180, 180));
def('q', 100, arc(48, 150, 40, 50, 0, -360), 'M88 100 L88 300');
def('r', 72, 'M15 100 L15 200', 'M15 142 C20 104 50 92 68 110');
def('s', 80, arc(40, 125, 28, 25, -25, -270) + ' ' + arc(40, 175, 30, 25, -90, 155, true));
def('t', 72, 'M30 20 L30 172 Q30 200 60 196', 'M5 100 L58 100');
def('u', 98, 'M15 100 L15 155 C15 212 83 212 83 150 L83 100', 'M83 100 L83 200');
def('v', 90, 'M5 100 L45 200 L85 100');
def('w', 130, 'M5 100 L35 200 L65 100 L95 200 L125 100');
def('x', 85, 'M8 100 L77 200', 'M77 100 L8 200');
def('y', 92, 'M5 100 L46 200', 'M88 100 L28 292');
def('z', 85, 'M8 100 L77 100 L8 200 L77 200');
def('ß', 100, 'M15 200 L15 50 C15 -15 82 -15 82 45 C82 82 52 92 48 100 C104 102 104 200 46 200 L34 198');

// ---------- Umlaute ----------
def('Ä', G.A.w, ...G.A.s, dot(45, -28), dot(85, -28));
def('Ö', G.O.w, ...G.O.s, dot(50, -28), dot(90, -28));
def('Ü', G.U.w, ...G.U.s, dot(40, -28), dot(80, -28));
def('ä', G.a.w, ...G.a.s, dot(30, 62), dot(66, 62));
def('ö', G.o.w, ...G.o.s, dot(30, 62), dot(66, 62));
def('ü', G.u.w, ...G.u.s, dot(31, 62), dot(67, 62));

// ---------- Ziffern ----------
def('0', 110, arc(55, 100, 45, 100, -90, -450));
def('1', 80, 'M15 72 L60 0 L60 200');
def('2', 110, 'M15 52 C15 -16 96 -16 96 50 C96 100 40 150 12 200 L100 200');
def('3', 105, 'M15 30 C36 -10 90 -8 90 46 C90 86 60 98 42 100 C68 100 95 116 95 150 C95 210 30 212 10 170');
def('4', 115, 'M72 0 L10 138 L106 138', 'M80 62 L80 200');
def('5', 105, 'M24 0 L18 88 C42 68 96 76 96 136 C96 206 30 212 10 170', 'M24 0 L92 0');
def('6', 105, 'M86 14 C40 6 12 72 12 136 C12 216 96 216 96 142 C96 82 30 80 14 132');
def('7', 105, 'M10 0 L96 0 L42 200', 'M36 104 L88 104');
def('8', 105, 'M88 42 C88 -12 18 -12 18 46 C18 92 92 106 92 156 C92 214 14 214 14 156 C14 106 88 92 88 42');
def('9', 105, arc(52, 56, 40, 56, 0, -360) + ' L92 140 C92 212 28 212 12 172');

// ---------- Zeichen ----------
def('+', 100, 'M10 110 L90 110', 'M50 70 L50 150');
def('-', 100, 'M15 110 L85 110');
def('=', 100, 'M12 88 L88 88', 'M12 132 L88 132');
def(' ', 55);

/** Zusätzliche Schreibweisen, nur für die Erkennung (nicht zum Anzeigen). */
export const VARIANTS = {
  l: [['M15 0 L15 200']],
  t: [['M30 20 L30 200', 'M5 100 L58 100']],
  u: [['M15 100 L15 155 C15 212 83 212 83 150 L83 100']],
  a: [[arc(48, 150, 40, 50, 0, -360), 'M88 100 L88 172 Q88 200 104 196']],
  M: [['M15 200 L15 0 L75 125 L135 0 L135 200']],
  I: [['M30 0 L30 200', 'M5 0 L55 0', 'M5 200 L55 200']],
};

/** So schreiben Kinder die Ziffern (Feld 110 x 200, Striche in Schreibreihenfolge). Nur für die Erkennung. */
export const DIGIT_FORMS = {
  0: {
    'oval links herum': [arc(55, 100, 45, 100, -90, -450)],
    'oval rechts herum': [arc(55, 100, 45, 100, -90, 270)],
    'schmal, überlappt': [arc(55, 100, 34, 100, -60, -460)],
    'rund': [arc(55, 100, 62, 90, -100, -440)],
    'offen oben': [arc(55, 100, 45, 100, -75, -410)],
  },
  1: {
    'mit Fahne': ['M15 72 L60 0 L60 200'],
    'nur Strich': ['M50 0 L50 200'],
    'kurze Fahne': ['M32 42 L60 0 L60 200'],
    'lange Fahne': ['M5 100 L62 0 L62 200'],
  },
  2: {
    'Schulform': ['M15 52 C15 -16 96 -16 96 50 C96 100 40 150 12 200 L100 200'],
    'flacher Bogen': ['M15 40 C30 -10 95 -10 95 50 C95 90 50 140 10 200 L100 200'],
    'mit Schlaufe': ['M15 50 C15 -16 96 -16 96 50 C96 110 50 160 15 190 C5 200 20 172 40 182 C60 192 80 200 100 192'],
    'eckig': ['M15 30 L55 0 L95 40 L12 200 L100 200'],
    'Fuß schräg': ['M18 45 C25 -12 92 -10 92 48 C92 100 45 150 15 195 L102 180'],
  },
  3: {
    'Schulform': ['M15 30 C36 -10 90 -8 90 46 C90 86 60 98 42 100 C68 100 95 116 95 150 C95 210 30 212 10 170'],
    'flaches Dach': ['M15 0 L90 0 L45 90 C100 90 100 200 50 200 C30 200 15 190 10 170'],
    'zwei Bögen': [arc(50, 50, 40, 50, -150, 90) + ' ' + arc(50, 150, 45, 50, -90, 150, true)],
    'weit offen': ['M20 15 C80 -15 100 60 40 95 C110 100 100 215 12 185'],
  },
  4: {
    'Schulform': ['M72 0 L10 138 L106 138', 'M80 62 L80 200'],
    'ein Zug': ['M80 200 L80 0 L10 140 L108 140'],
    'Ecke, dann langer Strich': ['M30 0 L30 120 L100 120', 'M80 0 L80 200'],
    'schräg, kurzer Strich': ['M60 0 L10 130 L105 130', 'M85 90 L85 200'],
    'geschlossen': ['M75 0 L10 140 L105 140', 'M75 0 L75 200'],
    'Ecke niedrig': ['M30 0 L20 110 L95 110', 'M75 40 L75 200'],
    'Strich am Ende': ['M25 0 L15 110 L80 110', 'M80 0 L80 200'],
    'Strich rechts daneben': ['M25 0 L15 105 L72 105', 'M84 0 L84 200'],
    'drei Striche': ['M30 0 L18 115', 'M18 115 L100 115', 'M78 30 L78 200'],
    'Ecke rund': ['M35 0 C20 60 15 100 30 118 L100 118', 'M80 20 L80 200'],
  },
  5: {
    'Schulform': ['M24 0 L18 88 C42 68 96 76 96 136 C96 206 30 212 10 170', 'M24 0 L92 0'],
    'ein Zug': ['M92 0 L24 0 L18 88 C42 68 96 76 96 136 C96 206 30 212 10 170'],
    'Dach abgesetzt': ['M28 8 L20 90 C45 70 95 80 95 140 C95 205 30 210 10 175', 'M32 0 L96 -5'],
    'eckig': ['M90 0 L25 0 L20 90 L70 85 C110 100 100 200 20 195'],
    'Dach rechts daneben': ['M22 5 L16 92 C40 72 92 80 92 140 C92 205 28 210 8 175', 'M30 0 L104 0'],
  },
  6: {
    'Schulform': ['M86 14 C40 6 12 72 12 136 C12 216 96 216 96 142 C96 82 30 80 14 132'],
    'gerader Anstrich': ['M70 0 C30 50 12 100 12 140 C12 215 95 215 95 145 C95 90 30 90 14 140'],
    'großer Bauch': ['M80 5 C30 20 10 80 10 130 C10 215 100 215 100 130 C100 70 25 75 12 135'],
    'kleiner Bauch': ['M75 0 L25 110 C0 200 90 220 90 160 C90 110 35 115 22 150'],
    'eingerollt': ['M85 20 C35 0 10 80 12 140 C14 215 96 212 94 145 C92 95 40 92 30 140 C28 160 45 170 55 160'],
  },
  7: {
    'mit Querstrich': ['M10 0 L96 0 L42 200', 'M36 104 L88 104'],
    'ohne Querstrich': ['M10 0 L96 0 L42 200'],
    'mit Häkchen': ['M10 30 L15 0 L96 0 L42 200'],
    'gebogen': ['M10 0 L96 0 C70 60 50 120 45 200'],
    'Häkchen und Querstrich': ['M10 28 L14 0 L96 0 L45 200', 'M30 100 L92 100'],
  },
  8: {
    'Schulform': ['M88 42 C88 -12 18 -12 18 46 C18 92 92 106 92 156 C92 214 14 214 14 156 C14 106 88 92 88 42'],
    'von der Mitte oben': ['M60 0 C10 0 10 80 55 100 C100 120 100 200 55 200 C10 200 10 120 55 100 C100 80 100 0 60 0'],
    'zwei Kreise': [arc(55, 50, 36, 50, -90, -450), arc(55, 150, 43, 50, -90, -450)],
    'oben klein': ['M75 35 C75 -5 30 -5 30 40 C30 80 95 100 95 155 C95 215 12 215 12 155 C12 100 75 80 75 35'],
  },
  9: {
    'Schulform': [arc(52, 56, 40, 56, 0, -360) + ' L92 140 C92 212 28 212 12 172'],
    'gerader Strich': [arc(52, 56, 40, 56, 0, -360) + ' L92 200'],
    'Kreis rechts herum': ['M92 50 C92 -10 15 -10 15 55 C15 110 92 110 92 50 L92 200'],
    'zwei Striche': [arc(50, 55, 38, 55, -20, -380), 'M90 30 L90 200'],
    'mit Haken': ['M90 40 C70 -10 10 0 14 60 C18 110 80 100 90 40 L90 150 C90 210 30 210 15 180'],
  },
};

/** SVG-Pfad (nur M, L, Q, C, absolut) in Linienzüge umwandeln. */
export function flatten(d) {
  const tok = d.match(/[MLQC]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  const lines = [];
  let cur = null;
  let i = 0;
  let cmd = 'M';
  const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[MLQC]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'M') {
      cur = [[num(), num()]];
      lines.push(cur);
      cmd = 'L';
    } else if (cmd === 'L') {
      cur.push([num(), num()]);
    } else if (cmd === 'Q') {
      const [x0, y0] = cur[cur.length - 1];
      const x1 = num(), y1 = num(), x2 = num(), y2 = num();
      for (let k = 1; k <= 10; k++) {
        const t = k / 10, u = 1 - t;
        cur.push([u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2]);
      }
    } else {
      const [x0, y0] = cur[cur.length - 1];
      const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x3 = num(), y3 = num();
      for (let k = 1; k <= 14; k++) {
        const t = k / 14, u = 1 - t;
        cur.push([
          u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
          u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
        ]);
      }
    }
  }
  return lines;
}

const cache = new Map();

/** Buchstabe mit Breite und Strichen ({d, pts}). Unbekannte Zeichen sind leer. */
export function glyph(ch) {
  if (cache.has(ch)) return cache.get(ch);
  const g = G[ch] || { w: 60, s: [] };
  const out = {
    ch,
    w: g.w,
    known: !!G[ch],
    strokes: g.s.map((d) => ({ d, pts: flatten(d).flat() })),
  };
  cache.set(ch, out);
  return out;
}

export const hasGlyph = (ch) => !!G[ch];

/** Text setzen: liefert Positionen der einzelnen Zeichen. */
export function layout(text, gap = 30) {
  const items = [];
  let x = 0;
  for (const ch of text) {
    const g = glyph(ch);
    items.push({ ch, x, w: g.w, g });
    x += g.w + gap;
  }
  return { items, width: Math.max(0, x - gap) };
}

/** Text als Inline-SVG in Schulschrift (für Anzeige in Karten, Aufgaben usw.). */
export function textSVG(text, { em = 1, sw = 15, gap = 30, cls = '', color = 'currentColor' } = {}) {
  const lay = layout(text, gap);
  const desc = /[gjpqy]/.test(text);
  const y0 = -46;
  const y1 = desc ? 316 : 224;
  const paths = lay.items
    .map((it) => it.g.strokes.map((s) => `<path d="${s.d}" transform="translate(${it.x} 0)"/>`).join(''))
    .join('');
  return `<svg class="gt ${cls}" viewBox="-12 ${y0} ${lay.width + 24} ${y1 - y0}" style="height:${(((y1 - y0) / 200) * em).toFixed(2)}em"`
    + ` fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-label="${text}" role="img">${paths}</svg>`;
}
