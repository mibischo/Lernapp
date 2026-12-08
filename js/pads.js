// Schreibflächen:
//  createWritePad   – Haus-Lineatur zum Nachspuren ("trace") oder frei Schreiben in Kästchen ("box")
//  createNumberInput – Zahl mit dem Stift schreiben (oder Tasten)
import { glyph, layout, textSVG } from './glyphs.js';
import { InkPad } from './ink.js';
import { traceScore, checkChar, checkWord, sample, strokeLen, readNumber, setUserDigits, packInk } from './recog.js';
import { state, save } from './store.js';
import { sfx, say } from './audio.js';

const TOP = 48; // Platz über dem Dach (Umlaut-Punkte)
const BOT = 22;
const HOUSE = 150;
const BOX = 210;
const GREEN = '#2ec27e';

// Toleranzen beim Nachspuren: locker, normal, genau
const TRACE = [
  { tol: 32, out: 48, cov: 0.8, prec: 0.55 },
  { tol: 25, out: 40, cov: 0.87, prec: 0.66 },
  { tol: 19, out: 32, cov: 0.92, prec: 0.76 },
];

function lineature(total, house) {
  const x0 = -house;
  let s = `<rect x="0" y="0" width="${total}" height="100" class="row-dach"/>`
    + `<rect x="0" y="100" width="${total}" height="100" class="row-wohn"/>`
    + `<rect x="0" y="200" width="${total}" height="100" class="row-keller"/>`;
  for (const y of [0, 100, 200, 300]) {
    s += `<line x1="${x0 + (house ? 18 : 0)}" y1="${y}" x2="${total}" y2="${y}" class="lin${y === 200 ? ' base' : ''}"/>`;
  }
  if (house) {
    s += `<g class="house">`
      + `<polygon points="-142,100 -75,4 -8,100" class="roof"/>`
      + `<rect x="-132" y="100" width="114" height="100" class="wall"/>`
      + `<rect x="-120" y="140" width="30" height="60" class="door"/>`
      + `<rect x="-72" y="124" width="36" height="36" class="win"/><path d="M-54 124 V160 M-72 142 H-36" class="winx"/>`
      + `<rect x="-132" y="200" width="114" height="100" class="cellar"/>`
      + `<polyline points="-124,286 -102,286 -102,264 -80,264 -80,242 -58,242 -58,220 -36,220" class="stairs"/>`
      + `</g>`;
  }
  return s;
}

function templateSVG(cell, cls = 'tpl') {
  let s = `<g class="${cls}" transform="translate(${cell.gx} 0)">`;
  for (const st of cell.g.strokes) s += `<path d="${st.d}"/>`;
  let n = 0;
  const used = [];
  for (const st of cell.g.strokes) {
    if (strokeLen(st.pts) < 8) continue;
    n++;
    // Startpunkte, die aufeinander liegen, nebeneinander zeigen
    let [x, y] = st.pts[0];
    while (used.some((u) => Math.hypot(u[0] - x, u[1] - y) < 20)) x += 24;
    used.push([x, y]);
    s += `<circle cx="${x}" cy="${y}" r="11" class="start"/><text x="${x}" y="${y + 5}" class="startn">${n}</text>`;
  }
  return s + '</g>';
}

/**
 * Schreibfläche in der Haus-Lineatur.
 * mode 'trace': graue Vorlage nachfahren.  mode 'box': je Buchstabe ein Kästchen, frei schreiben.
 * mode 'free': leere Zeile wie im Heft, das ganze Wort frei schreiben (echte Ansage).
 * Liefert {done: Promise<Fehleranzahl>, demo()}.
 */
export function createWritePad(host, { text, mode = 'trace', color = '#e63946', cands = [], given = null, onWrong = null }) {
  const strict = state.settings.strict;
  const box = mode === 'box';
  const free = mode === 'free';
  const chars = [...text];
  const W = host.clientWidth - 12;
  const H = host.clientHeight - 84;
  const full = 300 + TOP + BOT;
  let cells;
  let total;
  if (free) {
    // leere Zeile über die ganze Breite; die (unsichtbare) Vorlage liegt in der Mitte
    const lay = layout(text, 46);
    total = Math.max(lay.width + 160, W / Math.min(H / full, 1.25) - HOUSE);
    const pad = (total - lay.width) / 2;
    cells = lay.items.map((it) => ({ ch: it.ch, g: it.g, x0: it.x + pad - 23, x1: it.x + it.w + pad + 23, gx: it.x + pad, ok: false }));
  } else if (box) {
    cells = chars.map((ch, i) => {
      const g = glyph(ch);
      const fixed = !!(given && given[i]); // vorgegebener Buchstabe (Lückenwort)
      return { ch, g, x0: i * BOX, x1: (i + 1) * BOX, gx: i * BOX + (BOX - g.w) / 2, ok: fixed, given: fixed, assist: false };
    });
    total = chars.length * BOX;
  } else {
    const lay = layout(text, 46);
    const pad = 55;
    cells = lay.items.map((it) => ({ ch: it.ch, g: it.g, x0: it.x + pad - 23, x1: it.x + it.w + pad + 23, gx: it.x + pad, ok: false }));
    total = lay.width + 2 * pad;
  }

  let house = HOUSE;
  let U = Math.min(H / full, W / (total + house), 1.25);
  if (U < 0.62) {
    house = 0;
    U = Math.min(H / full, W / total, 1.25);
  }
  U = Math.max(U, 0.25);

  const el = document.createElement('div');
  el.className = 'wp';
  el.innerHTML = `
    <div class="wp-stage" style="width:${(total + house) * U}px;height:${full * U}px">
      <svg viewBox="${-house} ${-TOP} ${total + house} ${full}" preserveAspectRatio="none">
        ${lineature(total, house)}
        <g class="cells"></g><g class="tpls"></g><g class="hints"></g><g class="demo"></g>
      </svg>
      <canvas></canvas>
    </div>
    <div class="wp-tools">
      <button class="btn ghost erase" aria-label="Radieren">🧽</button>
      ${box || free ? '' : '<button class="btn ghost show" aria-label="Vormachen">👀</button>'}
      ${box || free ? '<button class="btn go check" disabled>✔</button>' : ''}
    </div>`;
  host.appendChild(el);

  const stage = el.querySelector('.wp-stage');
  stage.dataset.mode = mode;
  stage.dataset.text = text;
  const svg = el.querySelector('svg');
  const gCells = svg.querySelector('.cells');
  const gTpl = svg.querySelector('.tpls');
  const gHint = svg.querySelector('.hints');
  const gDemo = svg.querySelector('.demo');
  const checkBtn = el.querySelector('.check');

  if (box) {
    gCells.innerHTML = cells
      .map((c, i) => `<rect x="${c.x0 + 6}" y="${-TOP + 6}" width="${BOX - 12}" height="${full - 12}" rx="18" class="cell${c.given ? ' fixed' : ''}" data-i="${i}"/>`
        + (c.given ? `<g class="given" transform="translate(${c.gx} 0)">${c.g.strokes.map((st) => `<path d="${st.d}"/>`).join('')}</g>` : ''))
      .join('');
  }
  let assistAll = false; // freies Schreiben: nach zwei Fehlversuchen Vorlage zum Nachfahren zeigen
  let freeFails = 0;
  const renderTpl = () => {
    gTpl.innerHTML = cells.filter((c) => (free ? assistAll : !box || (c.assist && !c.ok))).map((c) => templateSVG(c)).join('');
  };
  renderTpl();

  let mistakes = 0;
  let finished = false;
  let hintTimer = 0;
  let resolve;
  const done = new Promise((r) => { resolve = r; });

  const ink = new InkPad(el.querySelector('canvas'), {
    color,
    width: Math.max(4, 13 * U),
    onStroke: () => (box ? onBoxStroke() : free && !assistAll ? onFreeStroke() : onTraceStroke()),
  });

  const toUnits = (s) => s.pts.map(([x, y]) => [x / U - house, y / U - TOP]);
  const tplPts = (c) => c.g.strokes.flatMap((s) => sample(s.pts, 8).map(([x, y]) => [x + c.gx, y]));
  const allTpl = cells.flatMap(tplPts);
  const tplLen = cells.reduce((a, c) => a + c.g.strokes.reduce((b, s) => b + strokeLen(s.pts), 0), 0);

  function success() {
    if (finished) return;
    finished = true;
    clearTimeout(hintTimer);
    ink.enabled = false;
    gHint.innerHTML = '';
    stage.classList.add('ok');
    sfx.ok();
    setTimeout(() => resolve(mistakes), 750);
  }

  function fail(msg, clear = true) {
    mistakes++;
    sfx.no();
    stage.classList.remove('shake');
    void stage.offsetWidth;
    stage.classList.add('shake');
    if (msg) say(msg);
    if (clear) setTimeout(() => { ink.clear(); gHint.innerHTML = ''; }, 450);
  }

  // ---------------- Nachspuren
  function onTraceStroke() {
    if (finished) return;
    clearTimeout(hintTimer);
    const us = ink.strokes.map(toUnits);
    const pts = us.flatMap((s) => sample(s, 6));
    const P = TRACE[strict];
    const sc = traceScore(pts, allTpl, P.tol, P.out);
    if (sc.coverage >= P.cov) {
      if (sc.precision >= P.prec) return success();
      return fail('Bleib schön auf dem Buchstaben!');
    }
    const len = us.reduce((a, s) => a + strokeLen(s), 0);
    if (len > tplLen * 3.5 + 250) return fail('Nicht kritzeln. Fahr den Buchstaben schön nach!');
    // Nach kurzer Pause zeigen, was noch fehlt
    hintTimer = setTimeout(() => {
      gHint.innerHTML = allTpl
        .filter((_, i) => !sc.covered[i] && i % 2 === 0)
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" class="miss"/>`)
        .join('');
    }, 3500);
  }

  // ---------------- Freies Schreiben auf der leeren Zeile
  function onFreeStroke() {
    if (!finished) checkBtn.disabled = false;
  }

  function checkFree() {
    if (finished || !ink.strokes.length) return;
    const r = checkWord(ink.strokes.map(toUnits), text, cands, strict);
    if (r.ok) {
      ink.strokes.forEach((st) => { st.color = GREEN; });
      ink.redraw();
      return success();
    }
    freeFails++;
    checkBtn.disabled = true;
    if (onWrong) onWrong(freeFails);
    if (freeFails >= 2) {
      fail('Fahr das Wort jetzt nach.');
      assistAll = true;
      checkBtn.style.visibility = 'hidden';
      setTimeout(renderTpl, 450);
    } else {
      fail('Schau genau, so schreibt man das Wort. Probier es nochmal!');
    }
  }

  // ---------------- Kästchen
  const cellOf = (us) => {
    let x0 = Infinity, x1 = -Infinity;
    for (const [x] of us) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
    const i = Math.floor((x0 + x1) / 2 / BOX);
    return i >= 0 && i < cells.length ? i : -1;
  };

  function onBoxStroke() {
    if (finished) return;
    // Striche in fertigen Kästchen oder außerhalb wieder entfernen
    const last = ink.strokes[ink.strokes.length - 1];
    const ci = cellOf(toUnits(last));
    if (ci < 0 || cells[ci].ok) {
      ink.strokes.pop();
      ink.redraw();
    }
    updateCheck();
  }

  function byCell() {
    const map = cells.map(() => []);
    ink.strokes.forEach((s) => {
      const ci = cellOf(toUnits(s));
      if (ci >= 0) map[ci].push(s);
    });
    return map;
  }

  function updateCheck() {
    const map = byCell();
    checkBtn.disabled = !cells.every((c, i) => c.ok || map[i].length);
  }

  function check() {
    if (finished) return;
    const map = byCell();
    const wrong = [];
    cells.forEach((c, i) => {
      if (c.ok) return;
      const us = map[i].map(toUnits);
      let r = checkChar(us, c.ch, cands, strict);
      if (!r.ok && c.assist) {
        const sc = traceScore(us.flatMap((s) => sample(s, 6)), tplPts(c), 36, 52);
        if (sc.coverage >= 0.75 && sc.precision >= 0.5) r = { ok: true };
      }
      if (r.ok) {
        c.ok = true;
        map[i].forEach((s) => { s.color = GREEN; });
        gCells.querySelector(`[data-i="${i}"]`).classList.add('good');
      } else wrong.push({ c, i, r });
    });
    ink.redraw();
    if (!wrong.length) return success();
    const sizeHint = wrong.find((w) => w.r.reason === 'big' || w.r.reason === 'small');
    fail(sizeHint
      ? (sizeHint.r.reason === 'big' ? 'Das ist ein großer Buchstabe. Er reicht bis ins Dach!' : 'Das ist ein kleiner Buchstabe. Er wohnt nur in der Wohnung!')
      : 'Schau genau und fahr den Buchstaben nach!', false);
    setTimeout(() => {
      const bad = new Set(wrong.map((w) => w.i));
      ink.remove((s) => bad.has(cellOf(toUnits(s))));
      wrong.forEach((w) => {
        w.c.assist = true;
        const rect = gCells.querySelector(`[data-i="${w.i}"]`);
        rect.classList.add('bad');
      });
      renderTpl();
      renderTpl.fresh = true;
      updateCheck();
    }, 450);
  }

  // ---------------- Vormachen
  let demoRunning = false;
  async function demo() {
    if (demoRunning || finished) return;
    demoRunning = true;
    ink.enabled = false;
    gDemo.innerHTML = cells
      .map((c) => `<g transform="translate(${c.gx} 0)">${c.g.strokes.map((s) => `<path d="${s.d}" class="demo-stroke" style="stroke:${color}"/>`).join('')}</g>`)
      .join('');
    for (const p of gDemo.querySelectorAll('path')) {
      const len = Math.max(p.getTotalLength(), 6);
      p.style.strokeDasharray = `${len} ${len}`;
      p.style.strokeDashoffset = len;
      p.style.opacity = 1;
      const a = p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: Math.max(250, len * 5.5), fill: 'forwards', easing: 'ease-in-out' });
      try { await a.finished; } catch { break; }
    }
    await new Promise((r) => setTimeout(r, 500));
    gDemo.innerHTML = '';
    ink.enabled = !finished;
    demoRunning = false;
  }

  el.querySelector('.erase').onclick = () => {
    if (finished) return;
    sfx.tap();
    clearTimeout(hintTimer);
    gHint.innerHTML = '';
    if (box) {
      ink.remove((s) => { const ci = cellOf(toUnits(s)); return ci < 0 || !cells[ci].ok; });
      updateCheck();
    } else {
      ink.clear();
      if (free) checkBtn.disabled = true;
    }
  };
  if (box) checkBtn.onclick = check;
  else if (free) checkBtn.onclick = checkFree;
  else el.querySelector('.show').onclick = demo;

  return { el, done, demo };
}

// ---------------------------------------------------------------- Zahl eingeben

/** Antwortfeld für Mathe: mit dem Stift schreiben oder Tasten. onSubmit(wert als String). */
/** Alle Schriftproben des Kindes je Ziffer (eingelernte und gemerkte). */
export function digitSamples() {
  const ink = state.digitInk || {};
  const out = {};
  for (const src of [ink.own || {}, ink.auto || {}]) for (const [d, list] of Object.entries(src)) out[d] = [...(out[d] || []), ...list];
  return out;
}

export function createNumberInput(host, { onSubmit }) {
  const el = document.createElement('div');
  el.className = 'num';
  host.appendChild(el);
  let value = '';
  let ink = null;
  let timer = 0;

  function render() {
    const pen = state.settings.mathInput === 'pen';
    value = '';
    el.innerHTML = pen
      ? `<div class="num-pen${state.settings.hand === 'left' ? '' : ' rh'}">
           <div class="num-box"><canvas></canvas></div>
           <div class="num-side">
             <div class="num-read"><small>Ich lese:</small><div class="num-val">?</div></div>
             <div class="num-btns">
               <button class="btn ghost erase" aria-label="Radieren">🧽</button>
               <button class="btn ghost mode" aria-label="Tasten">🔢</button>
               <button class="btn go ok" disabled>✔</button>
             </div>
           </div>
         </div>`
      : `<div class="num-keys">
           <div class="num-read"><div class="num-val">?</div></div>
           <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => `<button class="key" data-k="${n}">${n}</button>`).join('')}
             <button class="key" data-k="x">⌫</button></div>
           <div class="num-btns">
             <button class="btn ghost mode" aria-label="Stift">✏️</button>
             <button class="btn go ok" disabled>✔</button>
           </div>
         </div>`;
    const val = el.querySelector('.num-val');
    const ok = el.querySelector('.ok');
    const show = () => {
      val.innerHTML = value ? textSVG(value, { em: 1 }) : '?';
      ok.disabled = !value;
    };
    el.querySelector('.mode').onclick = () => {
      state.settings.mathInput = pen ? 'keys' : 'pen';
      save();
      render();
    };
    ok.onclick = () => value && onSubmit(value);
    if (pen) {
      ink = new InkPad(el.querySelector('canvas'), {
        color: '#2b3a67',
        width: 7,
        onStroke: () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            setUserDigits(digitSamples());
            value = readNumber(ink.strokes.map((s) => s.pts)) || '';
            show();
            if (!value) val.textContent = '?';
          }, 600); // nicht schon mitten in einer zweistrichigen Ziffer (4, 5, 7) lesen
        },
      });
      el.querySelector('.erase').onclick = () => { sfx.tap(); ink.clear(); value = ''; show(); };
    } else {
      ink = null;
      el.querySelectorAll('.key').forEach((b) => {
        b.onclick = () => {
          sfx.tap();
          const k = b.dataset.k;
          value = k === 'x' ? value.slice(0, -1) : (value + k).slice(-2);
          show();
        };
      });
    }
  }
  render();

  return {
    el,
    reset() {
      clearTimeout(timer);
      render();
    },
    /** Die Antwort war richtig: die Schrift dieser Ziffer merken (die letzten 4 je Ziffer). */
    learn(v) {
      if (!ink || String(v).length !== 1 || !ink.strokes.length) return;
      const p = packInk(ink.strokes.map((s) => s.pts));
      if (!p) return;
      const all = state.digitInk = { own: {}, auto: {}, ...(state.digitInk || {}) };
      all.auto[v] = [...(all.auto[v] || []), p].slice(-4);
      save();
    },
  };
}
