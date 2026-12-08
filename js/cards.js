// Sammelkarten: 15 gezeichnete Trick-Karten gehören zur App, weitere Karten kommen als Paket
// (eigene Fotos, im Eltern-Bereich geladen). Das Paket liegt nur auf diesem Gerät in der IndexedDB;
// im Profil stehen nur die Nummern der gesammelten Karten.
import { state, save } from './store.js';

export const CARD_COST = 8; // Sterne bis zur nächsten Karte
export const RARITY = ['', 'Normal', 'Selten', 'Episch', 'Legendär'];
const VALS = ['Mut', 'Technik', 'Tempo'];

// ---------------------------------------------------------------- Zeichnung: Rad und Fahrer

const f = (n) => Math.round(n * 10) / 10;
const P = (p) => `${f(p[0])} ${f(p[1])}`;

/** Gelenk zwischen a und b (Knie, Ellbogen) für zwei Glieder der Längen l1 und l2; s = Seite der Beuge. */
function joint(a, b, l1, l2, s) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const d = Math.max(1, Math.min(Math.hypot(dx, dy), l1 + l2 - 0.5));
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const ux = dx / Math.hypot(dx, dy), uy = dy / Math.hypot(dx, dy);
  return [a[0] + ux * x - uy * h * s, a[1] + uy * x + ux * h * s];
}

const R = 30; // Radius der Räder; Hinterrad bei (-48, 0), Vorderrad bei (48, 0)
const PIVOT = { rear: [-48, 0], front: [48, 0], mid: [0, -20] };

function bikeSVG(c) {
  const wheel = (x) => `<circle cx="${x}" cy="0" r="${R}" fill="none" stroke="#2b2f3a" stroke-width="7"/>
    <circle cx="${x}" cy="0" r="${R - 6}" fill="none" stroke="${c.rim}" stroke-width="2.5"/>
    <path d="M${x - R + 8} 0 H${x + R - 8} M${x} ${-R + 8} V${R - 8} M${x - 16} -16 L${x + 16} 16 M${x - 16} 16 L${x + 16} -16" stroke="#aab2c5" stroke-width="1.2"/>
    <circle cx="${x}" cy="0" r="4" fill="#2b2f3a"/>`;
  return `${wheel(-48)}${wheel(48)}
    <path d="M-48 0 L-8 2 L-20 -42 Z M-20 -40 L30 -44 L33 -34 L-8 2" fill="none" stroke="${c.frame}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M31 -46 L48 0" stroke="#2b2f3a" stroke-width="5" stroke-linecap="round"/>
    <path d="M30 -46 L37 -58 M33 -60 L42 -56" stroke="#2b2f3a" stroke-width="5" stroke-linecap="round"/>
    <path d="M-20 -42 L-21 -49 M-30 -50 L-12 -49" stroke="#2b2f3a" stroke-width="5" stroke-linecap="round"/>
    <circle cx="-8" cy="2" r="6" fill="#2b2f3a"/>`;
}

const POSE = { hip: [-16, -52], sh: [10, -82], head: [21, -98], hand: [38, -58], foot: [3, 7], foot2: [-18, 1] };

function riderSVG(pose, c) {
  const p = { ...POSE, ...pose };
  const limb = (pts, col, w) => `<path d="M${pts.map(P).join(' L')}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const leg = (foot) => limb([p.hip, joint(p.hip, foot, 31, 31, -1), foot], c.pants, 11)
    + `<ellipse cx="${f(foot[0] + 4)}" cy="${f(foot[1])}" rx="9" ry="5" fill="#fff" stroke="#2b2f3a" stroke-width="1.5"/>`;
  const arm = (hand) => limb([p.sh, joint(p.sh, hand, 22, 22, 1), hand], c.jersey, 9)
    + `<circle cx="${f(hand[0])}" cy="${f(hand[1])}" r="5" fill="#2b2f3a"/>`;
  const [hx, hy] = p.head;
  const tilt = (Math.atan2(p.head[1] - p.sh[1], p.head[0] - p.sh[0]) * 180) / Math.PI + 55;
  return leg(p.foot2) + arm(p.hand2 || p.hand)
    + limb([p.hip, p.sh], c.jersey, 17)
    + leg(p.foot)
    + `<g transform="translate(${f(hx)} ${f(hy)}) rotate(${f(tilt)})">
        <circle r="13" fill="${c.helmet}" stroke="#2b2f3a" stroke-width="2"/>
        <path d="M-12 -4 A13 13 0 0 1 9 -9" fill="none" stroke="${c.stripe}" stroke-width="5" stroke-linecap="round"/>
        <path d="M3 -1 H15 L13 7 H4 Z" fill="#2b2f3a"/>
        <path d="M5 1 H12" stroke="#9be7ff" stroke-width="3" stroke-linecap="round"/>
        <path d="M8 -9 L19 -6" stroke="#2b2f3a" stroke-width="4" stroke-linecap="round"/>
      </g>`
    + arm(p.hand);
}

// ---------------------------------------------------------------- Zeichnung: Hintergründe

const SCENES = {
  stadt: (g) => `<rect width="300" height="360" fill="url(#sky-a)"/>
    ${[[8, 120, 50], [64, 80, 44], [114, 150, 56], [176, 100, 48], [230, 60, 62]].map(([x, y, w], i) => `<rect x="${x}" y="${y}" width="${w}" height="${g - y}" fill="${i % 2 ? '#8ea0c9' : '#7b8dba'}"/>`
    + Array.from({ length: 10 }, (_, k) => `<rect x="${x + 8 + (k % 2) * (w - 26)}" y="${y + 12 + Math.floor(k / 2) * 26}" width="10" height="12" fill="#ffe9a8" opacity="${y + 24 + Math.floor(k / 2) * 26 < g ? 0.9 : 0}"/>`).join('')).join('')}
    <rect y="${g}" width="300" height="${360 - g}" fill="#59607a"/><rect y="${g}" width="300" height="5" fill="#3f455b"/>
    <path d="M10 ${g + 30} H60 M100 ${g + 30} H150 M190 ${g + 30} H240" stroke="#fff" stroke-width="4" opacity=".5"/>`,
  berg: (g) => `<rect width="300" height="360" fill="url(#sky-b)"/>
    <path d="M-20 ${g} L70 110 L140 ${g} Z" fill="#8494b8"/><path d="M70 110 L52 148 L66 140 L76 152 L88 142 Z" fill="#fff"/>
    <path d="M100 ${g} L210 70 L330 ${g} Z" fill="#6f80a8"/><path d="M210 70 L186 116 L202 106 L214 122 L228 108 L236 114 Z" fill="#fff"/>
    <rect y="${g}" width="300" height="${360 - g}" fill="#6bbf59"/><rect y="${g}" width="300" height="6" fill="#4f9e44"/>`,
  wald: (g) => `<rect width="300" height="360" fill="url(#sky-c)"/>
    ${[[20, 1], [70, 0.8], [130, 1.1], [200, 0.9], [262, 1.05]].map(([x, s]) => `<path d="M${x} ${g - 150 * s} L${x - 34 * s} ${g - 60 * s} H${x - 14 * s} L${x - 44 * s} ${g} H${x + 44 * s} L${x + 14 * s} ${g - 60 * s} H${x + 34 * s} Z" fill="#2f8f5b" opacity=".85"/>`).join('')}
    <rect y="${g}" width="300" height="${360 - g}" fill="#a9744f"/><rect y="${g}" width="300" height="6" fill="#8a5a3a"/>`,
  park: (g) => `<rect width="300" height="360" fill="url(#sky-b)"/>
    <ellipse cx="60" cy="${g}" rx="130" ry="60" fill="#9bd68a"/><ellipse cx="250" cy="${g}" rx="120" ry="44" fill="#86c977"/>
    <circle cx="246" cy="62" r="26" fill="#ffe066"/>
    <rect y="${g}" width="300" height="${360 - g}" fill="#d9a066"/><rect y="${g}" width="300" height="6" fill="#b9814b"/>`,
  himmel: () => `<rect width="300" height="360" fill="url(#sky-a)"/>
    <circle cx="52" cy="58" r="28" fill="#ffe066"/>
    ${[[190, 70, 1], [70, 250, 0.8], [240, 230, 0.7]].map(([x, y, s]) => `<g fill="#fff" opacity=".9"><ellipse cx="${x}" cy="${y}" rx="${46 * s}" ry="${16 * s}"/><ellipse cx="${x - 18 * s}" cy="${y - 12 * s}" rx="${22 * s}" ry="${16 * s}"/><ellipse cx="${x + 14 * s}" cy="${y - 15 * s}" rx="${26 * s}" ry="${19 * s}"/></g>`).join('')}
    <path d="M-10 360 L60 318 L120 344 L200 306 L310 360 Z" fill="#6f80a8"/>`,
};

const EXTRA = {
  log: (g) => `<rect x="118" y="${g - 24}" width="64" height="24" rx="12" fill="#8a5a3a"/><circle cx="182" cy="${g - 12}" r="12" fill="#c99a6b" stroke="#8a5a3a" stroke-width="3"/>`,
  ledge: (g) => `<path d="M0 190 H112 V${g} H0 Z" fill="#7d6b5d"/><path d="M0 190 H112 V200 H0 Z" fill="#5fae4e"/>`,
  stairs: () => `<path d="M0 150 H40 ${Array.from({ length: 6 }, (_, i) => `V${150 + (i + 1) * 25} H${40 + (i + 1) * 43.3}`).join(' ')} V360 H0 Z" fill="#aab2c5" stroke="#59607a" stroke-width="3" stroke-linejoin="round"/>`,
  kicker: (g) => `<path d="M0 ${g} H96 C96 ${g - 20} 80 ${g - 78} 46 ${g - 92} L0 ${g - 92} Z" fill="#b9814b" stroke="#8a5a3a" stroke-width="3"/>`,
  pole: (g) => `<rect x="134" y="206" width="32" height="${g - 206}" rx="6" fill="#c9cfdd" stroke="#59607a" stroke-width="3"/><rect x="128" y="200" width="44" height="14" rx="7" fill="#e1e5ef" stroke="#59607a" stroke-width="3"/>`,
  back: () => `<path d="M222 96 A84 84 0 1 0 236 180" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 15" opacity=".9"/><path d="M206 90 L226 92 L220 112" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
  front: () => `<path d="M78 96 A84 84 0 1 1 64 180" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 15" opacity=".9"/><path d="M94 90 L74 92 L80 112" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
  spin: () => `<path d="M60 236 C70 268 230 268 240 236" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 15" opacity=".9"/><path d="M226 222 L242 234 L224 246" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
  speed: () => `<path d="M14 170 H70 M6 200 H52 M20 230 H64" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".8"/>`,
  dust: (g) => `<g fill="#fff" opacity=".7"><circle cx="52" cy="${g - 8}" r="12"/><circle cx="34" cy="${g - 16}" r="9"/><circle cx="20" cy="${g - 6}" r="7"/></g>`,
};

const LOOKS = [
  { jersey: '#e63946', pants: '#2b3a67', helmet: '#ffd23f', stripe: '#3a86ff', frame: '#ff6b35', rim: '#e63946' },
  { jersey: '#ffd23f', pants: '#c1121f', helmet: '#3a86ff', stripe: '#fff', frame: '#ffb703', rim: '#c1121f' },
  { jersey: '#f1f3f8', pants: '#e9ecf5', helmet: '#3a86ff', stripe: '#ffd23f', frame: '#f1f3f8', rim: '#8338ec' },
  { jersey: '#2b2f3a', pants: '#2b2f3a', helmet: '#ffd23f', stripe: '#e63946', frame: '#e63946', rim: '#ffd23f' },
  { jersey: '#2a9d8f', pants: '#264653', helmet: '#fff', stripe: '#e63946', frame: '#06d6a0', rim: '#118ab2' },
];

/** Ein Trick als Bild (Bildfeld der Karte, 300 x 360). */
function trickSVG(t, n) {
  const g = t.ground === undefined ? 300 : t.ground;
  const c = LOOKS[(t.look === undefined ? n : t.look) % LOOKS.length];
  const [px, py] = PIVOT[t.pivot || 'mid'];
  const tf = `translate(${t.at[0]} ${t.at[1]}) rotate(${t.rot || 0}) ${t.sx ? `scale(${t.sx} 1) ` : ''}translate(${-px} ${-py})`;
  return `<svg viewBox="0 0 300 360" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="sky-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4dabf7"/><stop offset="1" stop-color="#d0ebff"/></linearGradient>
      <linearGradient id="sky-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#74c0fc"/><stop offset="1" stop-color="#fff3bf"/></linearGradient>
      <linearGradient id="sky-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#96f2d7"/><stop offset="1" stop-color="#e6fcf5"/></linearGradient>
    </defs>
    ${SCENES[t.scene](g)}
    ${(t.extra || []).map((e) => EXTRA[e](g)).join('')}
    <g transform="${tf}">
      <g ${t.bikeT ? `transform="${t.bikeT}"` : ''}>${bikeSVG(c)}</g>
      ${riderSVG(t.pose || {}, c)}
    </g>
  </svg>`;
}

// Rad am Boden: Achse liegt 30 über dem Boden (y = 270).
const TRICKS = [
  { titel: 'Wheelie', ort: 'Vorderrad in die Luft', stufe: 1, werte: [40, 55, 50], scene: 'stadt', pivot: 'rear', at: [112, 270], rot: -38, pose: { hip: [-24, -50], sh: [-2, -82], head: [6, -99] } },
  { titel: 'Manual', ort: 'Rollen ohne Treten', stufe: 1, werte: [45, 65, 55], scene: 'park', pivot: 'rear', at: [118, 270], rot: -24, extra: ['speed'], pose: { hip: [-34, -44], sh: [-4, -66], head: [8, -80], foot: [2, 4], foot2: [-18, 3] } },
  { titel: 'Bunny Hop', ort: 'Hüpfer über den Stamm', stufe: 1, werte: [50, 60, 45], scene: 'wald', at: [150, 196], rot: -14, extra: ['log'], pose: { hip: [-14, -58], sh: [12, -82], head: [23, -97] } },
  { titel: 'Stoppie', ort: 'Auf dem Vorderrad bremsen', stufe: 2, werte: [60, 75, 20], scene: 'stadt', pivot: 'front', at: [190, 270], rot: 36, pose: { hip: [-22, -56], sh: [6, -80], head: [18, -95] } },
  { titel: 'Drop', ort: 'Sprung von der Kante', stufe: 2, werte: [75, 60, 60], scene: 'berg', at: [190, 176], rot: 10, extra: ['ledge'], pose: { hip: [-26, -54], sh: [2, -76], head: [14, -90], foot: [2, 4], foot2: [-18, 3] } },
  { titel: 'Treppen-Ride', ort: 'Die Stiege hinunter', stufe: 2, werte: [70, 70, 75], scene: 'stadt', ground: 340, at: [166, 196], rot: 30, extra: ['stairs'], pose: { hip: [-30, -52], sh: [-2, -74], head: [10, -89], foot: [2, 4], foot2: [-18, 3] } },
  { titel: 'Tabletop', ort: 'Das Rad flach legen', stufe: 2, werte: [70, 80, 60], scene: 'park', at: [160, 170], rot: -10, extra: ['kicker'], bikeT: 'scale(1 0.5)', pose: { hip: [-14, -40], sh: [10, -66], head: [21, -82], hand: [38, -29], foot: [2, 3], foot2: [-16, 0] } },
  { titel: 'Whip', ort: 'Das Heck zur Seite', stufe: 2, werte: [75, 85, 65], scene: 'wald', at: [156, 168], rot: -26, sx: 0.68, pose: { hip: [-16, -56], sh: [12, -82], head: [24, -96] } },
  { titel: 'No-Hander', ort: 'Beide Hände weg', stufe: 3, werte: [85, 80, 55], scene: 'berg', at: [150, 176], rot: -8, pose: { hip: [-16, -52], sh: [0, -84], head: [8, -101], hand: [30, -114], hand2: [-26, -112] } },
  { titel: 'Barspin', ort: 'Den Lenker drehen', stufe: 3, werte: [80, 90, 50], scene: 'park', at: [160, 168], rot: -12, extra: ['kicker'], pose: { hip: [-16, -54], sh: [6, -84], head: [16, -100], hand: [34, -84], hand2: [18, -70] } },
  { titel: 'Superman', ort: 'Fliegen wie ein Held', stufe: 3, werte: [95, 85, 60], scene: 'himmel', ground: 400, at: [176, 196], rot: -6, pose: { hip: [-50, -76], sh: [-4, -70], head: [11, -80], foot: [-110, -82], foot2: [-106, -70] } },
  { titel: 'Tailwhip', ort: 'Das Rad wirbelt herum', stufe: 3, werte: [88, 95, 55], scene: 'park', at: [150, 150], rot: -4, extra: ['kicker'], bikeT: 'translate(38 -58) rotate(58) translate(-38 58)', pose: { hip: [-12, -86], sh: [12, -106], head: [24, -121], foot: [4, -52], foot2: [-16, -50] } },
  { titel: 'Balance', ort: 'Ganz oben am Pfosten', stufe: 2, werte: [70, 95, 5], scene: 'stadt', pivot: 'rear', at: [150, 170], rot: -46, extra: ['pole'], pose: { hip: [-22, -54], sh: [-2, -84], head: [4, -101], foot: [2, 4], foot2: [-18, 3] } },
  { titel: '360', ort: 'Einmal rundherum', stufe: 3, werte: [85, 90, 60], scene: 'himmel', ground: 400, at: [150, 160], rot: -12, sx: 0.78, extra: ['spin'], pose: { hip: [-16, -56], sh: [10, -82], head: [22, -96] } },
  { titel: 'Backflip', ort: 'Salto rückwärts', look: 0, stufe: 4, werte: [99, 95, 70], scene: 'park', at: [156, 136], rot: -150, extra: ['kicker', 'back'], pose: { hip: [-20, -50], sh: [8, -78], head: [22, -92] } },
].map((t, i) => ({ id: 't' + String(i + 1).padStart(2, '0'), titel: t.titel, ort: t.ort, stufe: t.stufe, werte: t.werte, svg: trickSVG(t, i) }));

// ---------------------------------------------------------------- Paket mit eigenen Fotos

let packName = '';
let packCards = [];
const listeners = [];
export const onCards = (fn) => listeners.push(fn);

function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('lernwelt-karten', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('p');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function dbDo(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction('p', mode);
    const rq = fn(tx.objectStore('p'));
    tx.oncomplete = () => res(rq && rq.result);
    tx.onerror = () => rej(tx.error);
  });
}

function usePack(p) {
  packCards.forEach((c) => URL.revokeObjectURL(c.url));
  packName = p ? p.name : '';
  packCards = p ? p.karten.map((k) => ({ ...k, url: URL.createObjectURL(k.blob) })) : [];
  listeners.forEach((fn) => fn());
}

export async function initCards() {
  try { usePack(await dbDo('readonly', (s) => s.get('pack'))); } catch { /* ohne Speicher gibt es nur die gezeichneten Karten */ }
}

/** Paket-Datei (.dinokarten) einlesen und auf dem Gerät ablegen. -> Anzahl der Karten */
export async function importCardPack(buf) {
  const u8 = new Uint8Array(buf);
  const nl1 = u8.indexOf(10);
  const nl2 = u8.indexOf(10, nl1 + 1);
  if (nl1 < 0 || nl2 < 0 || new TextDecoder().decode(u8.subarray(0, nl1)) !== 'DINOKARTEN1') throw new Error('Das ist kein Karten-Paket.');
  const head = JSON.parse(new TextDecoder().decode(u8.subarray(nl1 + 1, nl2)));
  let pos = nl2 + 1;
  const karten = head.karten.map((k) => {
    const blob = new Blob([u8.slice(pos, pos + k.bytes)], { type: 'image/jpeg' });
    pos += k.bytes;
    return { id: String(k.id), titel: String(k.titel), ort: String(k.ort || ''), stufe: Math.min(4, Math.max(1, Number(k.stufe) || 1)), werte: (k.werte || []).slice(0, 3).map(Number), blob };
  });
  if (pos !== u8.length) throw new Error('Das Karten-Paket ist unvollständig.');
  const p = { name: String(head.name || 'Karten'), karten };
  await dbDo('readwrite', (s) => s.put(p, 'pack'));
  usePack(p);
  return karten.length;
}

export async function removeCardPack() {
  await dbDo('readwrite', (s) => s.delete('pack'));
  usePack(null);
}

export const packInfo = () => (packCards.length ? { name: packName, count: packCards.length } : null);

// ---------------------------------------------------------------- Sammeln

/** Alle Karten in Album-Reihenfolge, mit laufender Nummer. */
export const allCards = () => [...packCards, ...TRICKS].map((c, i) => ({ ...c, no: i + 1 }));
export const ownedCards = () => allCards().filter((c) => (state.cards || []).includes(c.id));

/** Nach einer Runde: Sind genug Sterne beisammen, gibt es eine neue Karte (seltene seltener). */
export function takeCard() {
  const missing = allCards().filter((c) => !(state.cards || []).includes(c.id));
  if (!missing.length) { state.cardPts = 0; return null; }
  if ((state.cardPts || 0) < CARD_COST) return null;
  const weight = (c) => [0, 8, 5, 3, 1][c.stufe];
  let r = Math.random() * missing.reduce((a, c) => a + weight(c), 0);
  const card = missing.find((c) => (r -= weight(c)) < 0) || missing[0];
  state.cardPts -= CARD_COST;
  state.cards = [...(state.cards || []), card.id];
  save('round');
  return card;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

/** Eine Karte als HTML; ohne "owned" die Rückseite mit der Nummer. */
export function cardHTML(card, owned = true, cls = '') {
  const no = String(card.no).padStart(2, '0');
  if (!owned) return `<div class="tc back ${cls}" data-id="${card.id}"><div class="tc-in"><div class="tc-body"><span class="tc-q">?</span><span class="tc-bno">${no}</span></div></div></div>`;
  const w = VALS.map((_, i) => card.werte[i] || 0);
  const total = Math.round((w[0] + w[1] + w[2]) / 3);
  const len = card.titel.length;
  return `<div class="tc r${card.stufe} ${cls}" data-id="${card.id}"><div class="tc-in"><div class="tc-body">
    <div class="tc-art">${card.svg || `<img src="${card.url}" alt="" draggable="false">`}</div>
    <i class="tc-edge"></i>
    <div class="tc-badge"><b>${total}</b><small>${card.svg ? 'TRICK' : 'FOTO'}</small></div>
    <span class="tc-no">#${no}</span><span class="tc-stars">${'★'.repeat(card.stufe)}</span>
    <div class="tc-foot">
      <div class="tc-name ${len > 17 ? 'xl' : len > 13 ? 'l' : len > 10 ? 'm' : ''}">${esc(card.titel)}</div>
      <div class="tc-sub">${esc(card.ort || RARITY[card.stufe])}</div>
      <div class="tc-vals">${VALS.map((v, i) => `<span><b>${w[i]}</b><small>${v}</small></span>`).join('')}</div>
    </div>
    <i class="tc-holo"></i><i class="tc-glit"></i>
  </div></div></div>`;
}
