// Die Übungen. Jede Runde ist {id, title, icon, steps:[async (ctx) => {}], finish(fehler)}.
// ctx: {main, setPrompt(html), say(text), setRepeat(fn), mistakes}
import { glyph, layout, textSVG } from './glyphs.js';
import { createWritePad, createNumberInput } from './pads.js';
import { InkPad } from './ink.js';
import { bbox } from './recog.js';
import { state, item, bump, plain } from './store.js';
import { sfx, canSpeak } from './audio.js';
import { syllableSound, syllablesSound, forms, ANLAUT, RAINBOW, COUNT_THINGS, wordBank, syllables, syllabify, isVowel, cap, pick, shuffle } from './content.js';

import { recKeys, sylKey, wordKey } from './rec.js';
import { syllableIPA, syllablesIPA, vowelIPA, sylPairs, sylIPA } from './laut.js';
import { stimmeReady } from './stimme.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Wort bzw. Silbe ansagen: eigene Aufnahme, falls vorhanden, sonst Sprachausgabe
export const W = (word) => ({ rec: wordKey(word), text: word + '.' });
export const S = (syl) => ({ rec: sylKey(syl), text: syllableSound(syl), ipa: syllableIPA(syl), sy: [[syl, sylIPA(syl)]] });
// Wort Silbe für Silbe ("Ba – na – ne"), langsamer und jede Silbe betont
export const SY = (syls) => ({ text: syllablesSound(syls) + '.', ipa: syllablesIPA(syls), sy: sylPairs(syls), speed: 0.8 });
// Selbstlaut als Laut ("ä"), nicht als Buchstabenname
export const VW = (ch) => ({ text: ch, ipa: vowelIPA(ch), sy: [[ch, vowelIPA(ch)]], speed: 0.8 });
const letterCands = () => [...new Set(state.settings.letters.flatMap((id) => (id === 'ß' ? ['ß'] : [...id.toUpperCase(), ...id.toLowerCase()])))];
const DIGITS = [...'0123456789'];

function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

// ---------------------------------------------------------------- Bausteine

const traceStep = (text, { color, demo, prompt = '', speak = '' }) => async (ctx) => {
  ctx.setPrompt(prompt);
  const pad = createWritePad(ctx.main, { text, mode: 'trace', color });
  ctx.setRepeat(() => { ctx.say(speak); pad.demo(); });
  ctx.say(speak);
  if (demo) pad.demo();
  ctx.mistakes += await pad.done;
};

const boxStep = (text, { prompt = '', speak = '', cands, after }) => async (ctx) => {
  ctx.setPrompt(prompt);
  const pad = createWritePad(ctx.main, { text, mode: 'box', color: '#2b3a67', cands });
  ctx.setRepeat(() => ctx.say(speak));
  ctx.say(speak);
  const m = await pad.done;
  ctx.mistakes += m;
  if (after) after(m);
};

// Echte Ansage: leere Zeile, das Wort wird frei geschrieben. Nach einem Fehler erscheint das Wort als Vorbild.
const freeStep = (text, { prompt = '', speak = '', cands, after }) => async (ctx) => {
  ctx.setPrompt(prompt);
  const pad = createWritePad(ctx.main, {
    text, mode: 'free', color: '#2b3a67', cands, onWrong: () => ctx.setPrompt(prompt + model(text)),
  });
  ctx.setRepeat(() => ctx.say(speak));
  ctx.say(speak);
  const m = await pad.done;
  ctx.mistakes += m;
  if (after) after(m);
};

const big = (html) => `<div class="p-big">${html}</div>`;
const model = (text) => `<div class="p-model">${textSVG(text, { em: 1 })}</div>`;

// ---------------------------------------------------------------- Buchstaben

export function roundLetter(L) {
  const key = 'L:' + L;
  const lvl = item(key).lvl;
  const f = forms(L); // z. B. ['M','m'], ['Eu','eu'], ['ß']
  const up = f[0];
  const low = f[f.length - 1];
  const single = L.length === 1 && f.length === 2; // einfacher Buchstabe mit groß und klein
  const an = ANLAUT[L] || [];
  const pic = (i) => an.length ? an[i % an.length] : ['', ''];
  const head = (i) => `${big(pic(i)[1])}<div class="p-word">${pic(i)[0]}</div>`;
  const steps = [];
  if (lvl === 0) {
    steps.push(traceStep(up, { color: RAINBOW[0], demo: true, prompt: head(0), speak: `${pic(0)[0]}. Schau zu und fahr nach!` }));
    steps.push(traceStep(up, { color: RAINBOW[3], prompt: head(0), speak: 'Und noch einmal in Blau!' }));
    if (f.length > 1) {
      steps.push(traceStep(low, { color: RAINBOW[2], demo: true, prompt: head(1), speak: 'Jetzt klein.' }));
      steps.push(traceStep(low, { color: RAINBOW[4], prompt: head(1), speak: 'Noch einmal!' }));
      steps.push(traceStep(f.join(single ? '' : ' '), { color: RAINBOW[1], prompt: head(2), speak: 'Jetzt beide zusammen.' }));
    } else {
      steps.push(traceStep(up, { color: RAINBOW[2], prompt: head(1), speak: 'Und in Grün!' }));
    }
  } else if (lvl === 1 || !single) {
    // Abschreiben. Lautverbindungen (Eu, Ch, ie ...) und ß bleiben beim Abschreiben mit Vorlage.
    for (let i = 0; i < 3; i++) {
      const text = single ? up + low : f[i % f.length];
      steps.push(boxStep(text, {
        prompt: head(i) + model(text),
        speak: i === 0 ? 'Schreib es ab. Dann tippe auf das Hakerl.' : 'Und noch einmal!',
        cands: letterCands(),
      }));
    }
  } else {
    for (let i = 0; i < 3; i++) {
      steps.push(boxStep(up + low, {
        prompt: head(i),
        speak: `Womit fängt ${pic(i)[0]} an? Schreib den großen und den kleinen Buchstaben!`,
        cands: letterCands(),
      }));
    }
  }
  return { id: 'letters', title: f.join(' '), icon: '✏️', steps, finish: (m) => bump(key, m === 0) };
}

// ---------------------------------------------------------------- Ziffern

export function roundDigit(d) {
  const key = 'D:' + d;
  const lvl = item(key).lvl;
  const n = Number(d);
  const thing = pick(COUNT_THINGS);
  const things = `<div class="p-things">${n ? thing.repeat(n) : '<span class="p-none">nichts</span>'}</div>`;
  const steps = [];
  if (lvl === 0) {
    steps.push(traceStep(d, { color: RAINBOW[0], demo: true, prompt: things, speak: `Das ist die Zahl ${d}. Fahr sie nach!` }));
    steps.push(traceStep(d, { color: RAINBOW[3], prompt: things, speak: 'Noch einmal in Blau!' }));
    steps.push(traceStep(d, { color: RAINBOW[2], prompt: things, speak: 'Und in Grün!' }));
  } else if (lvl === 1) {
    for (let i = 0; i < 3; i++) {
      steps.push(boxStep(d, { prompt: things + model(d), speak: i ? 'Noch einmal!' : `Schreib die Zahl ${d} ab!`, cands: DIGITS }));
    }
  } else {
    for (let i = 0; i < 3; i++) {
      steps.push(boxStep(d, { prompt: things, speak: i ? 'Noch einmal!' : `Schreib die Zahl ${d}!`, cands: DIGITS }));
    }
  }
  return { id: 'digits', title: d, icon: '🔢', steps, finish: (m) => bump(key, m === 0) };
}

// ---------------------------------------------------------------- Lernwörter


/** ansage = true: Ansage-Probe, alle Wörter der Liste nach Gehör auf leeren Zeilen. */
export function roundWords(list, ansage = false) {
  const words = ansage ? shuffle(list.words)
    : shuffle(list.words).sort((a, b) => item('W:' + plain(a)).lvl - item('W:' + plain(b)).lvl).slice(0, 5);
  const steps = words.map((hyph, i) => {
    const w = plain(hyph);
    const key = 'W:' + w;
    const lvl = ansage ? 2 : item(key).lvl;
    const after = (m) => bump(key, m === 0);
    if (lvl === 0) {
      return async (ctx) => {
        const before = ctx.mistakes;
        await traceStep(w, { color: RAINBOW[i % 5], prompt: `<div class="p-hear">👂</div>`, speak: [W(w), 'Fahr das Wort nach!'] })(ctx);
        after(ctx.mistakes - before);
      };
    }
    if (lvl === 1) {
      return boxStep(w, { prompt: model(w), speak: [W(w), 'Schreib das Wort ab!'], cands: letterCands(), after });
    }
    return freeStep(w, {
      prompt: `<div class="p-hear">👂</div>`,
      speak: ['Ansage:', W(w), recKeys.has(wordKey(w)) ? '' : SY(hyph.split('-'))],
      cands: letterCands(),
      after,
    });
  });
  return { id: 'words:' + list.id, title: ansage ? list.title + ' – Probe' : list.title, icon: ansage ? '🎧' : '📝', steps, finish: () => {} };
}

// ---------------------------------------------------------------- Silben

export function roundSilben() {
  const key = 'G:silben';
  const lvl = item(key).lvl;
  const pool = shuffle(syllables(state.settings.letters));
  const caps = lvl % 2 === 1;
  const cellsTxt = pool.slice(0, 12).map((s) => (caps ? cap(s) : s));
  const targets = shuffle(cellsTxt).slice(0, 8);
  const audio = canSpeak();
  const step = async (ctx) => {
    ctx.main.innerHTML = `<div class="silben">${cellsTxt.map((s, i) => `<button class="sil" data-i="${i}">${textSVG(s, { em: 1 })}</button>`).join('')}</div>`;
    const btns = [...ctx.main.querySelectorAll('.sil')];
    for (let t = 0; t < targets.length; t++) {
      const target = targets[t];
      // Ohne Sprachausgabe: Silbe in anderer Schreibweise zeigen und die gleiche suchen
      const shown = caps ? target.toLowerCase() : cap(target);
      ctx.setPrompt(audio
        ? `<div class="p-hear">👂</div><div class="p-count">${t + 1} / ${targets.length}</div>`
        : `<div class="p-model">${textSVG(shown, { em: 1 })}</div><div class="p-count">Finde die gleiche Silbe!</div>`);
      const speak = () => ctx.say([S(target)], { rate: 0.75 });
      ctx.setRepeat(speak);
      if (t === 0) { ctx.say('Hör gut zu und tippe die Silbe an!'); await wait(audio ? 2300 : 0); }
      speak();
      let wrong = 0;
      await new Promise((res) => {
        btns.forEach((b) => {
          b.onclick = () => {
            if (b.classList.contains('hit')) return;
            if (cellsTxt[b.dataset.i] === target) {
              b.classList.add('hit');
              b.classList.remove('hint');
              sfx.ok();
              res();
            } else {
              ctx.mistakes++;
              wrong++;
              sfx.no();
              shake(b);
              if (wrong >= 2) btns[cellsTxt.indexOf(target)].classList.add('hint');
              setTimeout(speak, 500);
            }
          };
        });
      });
      await wait(450);
    }
  };
  return { id: 'silben', title: 'Silben', icon: '🎈', steps: [step], finish: (m) => bump(key, m <= 1) };
}

// ---------------------------------------------------------------- Wörter-Detektiv

function detectiveWords() {
  const letters = state.settings.letters;
  const own = state.lists.flatMap((l) => l.words).map((h) => ({ syl: h.split('-'), word: plain(h) }));
  const all = [...own, ...wordBank(letters).filter((w) => w.lvl === 1)];
  const seen = new Set();
  return all.filter((w) => !seen.has(w.word) && seen.add(w.word) && w.word.length <= 7);
}

const detectiveStep = (w, first) => async (ctx) => {
  const lay = layout(w.word, 40);
  const pad = 40;
  const total = lay.width + 2 * pad;
  const hgt = 440;
  const W = ctx.main.clientWidth - 12;
  const H = ctx.main.clientHeight - 70;
  const U = Math.min(H / hgt, W / total, 1.3);
  ctx.main.innerHTML = `
    <div class="wp"><div class="wp-stage det" style="width:${total * U}px;height:${hgt * U}px">
      <svg viewBox="0 -50 ${total} ${hgt}" preserveAspectRatio="none">
        <line x1="0" y1="200" x2="${total}" y2="200" class="lin base"/>
        <g class="arcs"></g>
        ${lay.items.map((it, i) => `<g class="dl" data-i="${i}" transform="translate(${it.x + pad} 0)">
            <rect x="-18" y="-40" width="${it.w + 36}" height="270" rx="20" class="dl-bg"/>
            ${it.g.strokes.map((s) => `<path d="${s.d}"/>`).join('')}</g>`).join('')}
      </svg><canvas style="pointer-events:none"></canvas></div>
      <div class="wp-tools"><button class="btn ghost erase" style="visibility:hidden">🧽</button></div></div>`;
  const stage = ctx.main.querySelector('.wp-stage');
  const letters = [...ctx.main.querySelectorAll('.dl')];

  // Teil 1: Selbstlaute gelb markieren
  ctx.setPrompt(`<div class="p-task">✈️ Tippe alle Piloten an!</div>`);
  const s1 = first ? ['Tippe alle Piloten an:', ...'aeiou'.split('').map(VW), 'Sie werden gelb!'] : 'Tippe die Piloten an!';
  ctx.setRepeat(() => ctx.say(s1));
  ctx.say(s1);
  const chars = [...w.word];
  let left = chars.filter(isVowel).length;
  if (left) {
    await new Promise((res) => {
      letters.forEach((g) => {
        g.onclick = () => {
          const ch = chars[g.dataset.i];
          if (g.classList.contains('vow')) return;
          if (isVowel(ch)) {
            g.classList.add('vow');
            sfx.ok();
            if (stimmeReady()) ctx.say([VW(ch)]); // Laut vorsprechen (nur mit der natürlichen Stimme, die kann Umlaute)
            if (--left === 0) res();
          } else {
            ctx.mistakes++;
            sfx.no();
            shake(stage);
          }
        };
      });
    });
    letters.forEach((g) => { g.onclick = null; });
    await wait(500);
  }

  // Teil 2: Silbenbögen ziehen
  ctx.setPrompt(`<div class="p-task">⌣ Mach die Silbenbögen!</div>`);
  const s2 = [first ? 'Jetzt mach unter jede Silbe einen Bogen. Sprich das Wort dabei:' : 'Mach die Silbenbögen:', SY(w.syl)];
  ctx.setRepeat(() => ctx.say(s2));
  ctx.say(s2);
  const ranges = [];
  let ci = 0;
  for (const s of w.syl) {
    const a = lay.items[ci];
    const b = lay.items[ci + [...s].length - 1];
    ranges.push([a.x + pad, b.x + b.w + pad]);
    ci += [...s].length;
  }
  const gArcs = ctx.main.querySelector('.arcs');
  const canvas = ctx.main.querySelector('canvas');
  canvas.style.pointerEvents = 'auto';
  const erase = ctx.main.querySelector('.erase');
  erase.style.visibility = 'visible';
  let fails = 0;
  let idle = 0;
  await new Promise((res) => {
    const wrong = () => {
      ctx.mistakes++;
      fails++;
      sfx.no();
      shake(stage);
      setTimeout(() => ink.clear(), 450);
      // Hilfe: gestrichelte Bögen zum Nachfahren
      gArcs.innerHTML = ranges.map(([a, b]) => `<path d="M${a} 245 Q${(a + b) / 2} ${245 + Math.min(110, (b - a) * 0.6)} ${b} 245" class="arc-hint"/>`).join('');
      if (fails === 1) ctx.say(['Mach für jede Silbe einen eigenen Bogen:', SY(w.syl)]);
    };
    canvas.addEventListener('pointerdown', () => clearTimeout(idle));
    const ink = new InkPad(canvas, {
      color: '#3a86ff',
      width: Math.max(4, 10 * U),
      onStroke: () => {
        clearTimeout(idle);
        // Mehrere Bögen in einem Zug (∪∪) in einzelne Bögen teilen
        const arcs = ink.strokes.flatMap((s) => splitArcs(s.pts.map(([x, y]) => [x / U, y / U - 50]))).map((pts) => bbox([pts]));
        if (arcs.some((a) => a.w < 25)) { ink.strokes = ink.strokes.filter((st) => bbox([st.pts.map(([x, y]) => [x / U, y / U])]).w >= 25); ink.redraw(); }
        const big = arcs.filter((a) => a.w >= 25);
        if (big.length < ranges.length) {
          // Kind hört auf, bevor alle Bögen da sind: nach einer Pause Rückmeldung geben, statt stumm zu warten
          if (big.length) idle = setTimeout(wrong, 2500);
          return;
        }
        const used = new Set();
        const ok = big.length === ranges.length && ranges.every(([a, b]) => {
          const k = big.findIndex((r, i) => {
            if (used.has(i)) return false;
            const over = Math.min(r.x1, b) - Math.max(r.x0, a);
            const outside = Math.max(0, a - 24 - r.x0) + Math.max(0, r.x1 - (b + 24));
            return over >= (b - a) * 0.5 && outside <= r.w * 0.3 + 8;
          });
          if (k < 0) return false;
          used.add(k);
          return true;
        });
        if (ok) {
          ink.enabled = false;
          stage.classList.add('ok');
          sfx.ok();
          res();
        } else wrong();
      },
    });
    erase.onclick = () => { sfx.tap(); clearTimeout(idle); ink.clear(); };
  });
  clearTimeout(idle);
  ctx.say([W(w.word)]);
  await wait(900);
};

/**
 * Ein Strich mit mehreren Bögen hintereinander (∪∪∪) wird an den Hochpunkten zwischen den Bögen geteilt.
 * pts: [[x, y], ...] (y wächst nach unten)
 */
function splitArcs(pts) {
  if (pts.length < 6) return [pts];
  const out = [];
  let start = 0;
  let low = 0; // tiefster Punkt (größtes y) seit start
  for (let i = 1; i < pts.length - 1; i++) {
    if (pts[i][1] > pts[low][1]) low = i;
    // Hochpunkt: deutlich über dem Tiefpunkt davor und danach geht es wieder deutlich hinunter
    if (low > start && pts[low][1] - pts[i][1] > 30) {
      let j = i;
      while (j < pts.length - 1 && pts[j + 1][1] <= pts[j][1]) j++; // bis ganz oben
      let k = j;
      while (k < pts.length - 1 && pts[k + 1][1] >= pts[k][1] - 1) k++;
      if (pts[k][1] - pts[j][1] > 30) {
        out.push(pts.slice(start, j + 1));
        start = j;
        low = j;
        i = j;
      }
    }
  }
  out.push(pts.slice(start));
  return out.filter((p) => p.length > 2);
}

export function roundDetektiv() {
  const words = shuffle(detectiveWords()).slice(0, 4);
  return {
    id: 'detektiv',
    title: 'Wörter-Detektiv',
    icon: '🔎',
    steps: words.map((w, i) => detectiveStep(w, i === 0)),
    finish: (m) => bump('G:detektiv', m === 0),
  };
}

// ---------------------------------------------------------------- Lesen: Wort -> Bild

export function lesenWords() {
  return wordBank(state.settings.letters).filter((w) => w.emoji);
}

export function roundLesen() {
  const bank = lesenWords();
  const easy = bank.filter((w) => w.lvl === 1);
  const pool = shuffle(item('G:lesen').lvl < 1 && easy.length >= 4 ? easy : bank).slice(0, 6);
  const steps = pool.map((w, i) => async (ctx) => {
    const others = shuffle(bank.filter((o) => o.emoji !== w.emoji)).slice(0, 2);
    const opts = shuffle([w, ...others]);
    ctx.setPrompt(`<div class="p-task">📖 Lies das Wort. Welches Bild passt?</div>`);
    if (i === 0) ctx.say('Lies das Wort und tippe das richtige Bild an!');
    ctx.setRepeat(() => ctx.say('Lies das Wort und tippe das richtige Bild an!'));
    ctx.main.innerHTML = `<div class="lesen"><div class="lesen-word">${textSVG(w.word, { em: 1 })}</div>
      <div class="lesen-opts">${opts.map((o, k) => `<button class="pic" data-k="${k}">${o.emoji}</button>`).join('')}</div></div>`;
    await new Promise((res) => {
      ctx.main.querySelectorAll('.pic').forEach((b) => {
        b.onclick = () => {
          if (opts[b.dataset.k] === w) {
            b.classList.add('hit');
            sfx.ok();
            ctx.say([W(w.word)]);
            res();
          } else {
            ctx.mistakes++;
            sfx.no();
            shake(b);
            b.classList.add('miss');
          }
        };
      });
    });
    await wait(1000);
  });
  return { id: 'lesen', title: 'Lesen', icon: '📖', steps, finish: (m) => bump('G:lesen', m === 0) };
}

// ---------------------------------------------------------------- Mathe

function dots(a, b, op) {
  // Zehnerfeld-artige Punkte: plus = zwei Farben, minus = durchgestrichen
  const n = op === '+' ? a + b : a;
  let s = '<div class="dots">';
  for (let i = 0; i < n; i++) {
    const cls = op === '+' ? (i < a ? 'a' : 'b') : (i < a - b ? 'a' : 'x');
    s += `<i class="${cls}"></i>${i % 5 === 4 && i < n - 1 ? '<b></b>' : ''}`;
  }
  return s + '</div>';
}

/** Eine Rechen- oder Zählaufgabe mit Antwortfeld. */
const answerStep = ({ prompt, speak, answer, help }) => async (ctx) => {
  ctx.setPrompt(prompt);
  ctx.setRepeat(() => ctx.say(speak));
  ctx.say(speak);
  ctx.main.innerHTML = `<div class="calc">${help ? `<div class="calc-help">${help}</div>` : ''}<div class="calc-in"></div></div>`;
  const host = ctx.main.querySelector('.calc-in');
  let tries = 0;
  await new Promise((res) => {
    const input = createNumberInput(host, {
      onSubmit: (v) => {
        if (Number(v) === answer) {
          sfx.ok();
          host.classList.add('ok');
          res();
          return;
        }
        ctx.mistakes++;
        tries++;
        sfx.no();
        shake(host);
        if (tries >= 2) {
          ctx.setPrompt(prompt + `<div class="p-solution">${textSVG(String(answer), { em: 1 })}</div>`);
          ctx.say(`Die Lösung ist ${answer}.`);
          setTimeout(res, 2200);
        } else {
          ctx.say('Schau nochmal genau!');
          setTimeout(() => input.reset(), 500);
        }
      },
    });
  });
  await wait(600);
};

// Würfelbild (1 bis 6) als kleines Punkteraster
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const die = (n) => `<span class="die">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[n].includes(i) ? 'on' : ''}"></i>`).join('')}</span>`;
const dice = (n) => (n <= 6 ? die(n) : die(6) + die(n - 6));

/** Eine Menge zeigen: als Dinge, Würfelbild oder Strichliste (wie im Übungsbuch). */
function amount(n, kind = pick(['things', 'things', 'dice', 'tally'])) {
  if (kind === 'dice' && n >= 1 && n <= 12) return `<div class="p-dice">${dice(n)}</div>`;
  if (kind === 'tally' && n >= 1) {
    let t = '<div class="tally">';
    for (let k = 0; k < n; k += 5) {
      const m = Math.min(5, n - k);
      t += `<span class="${m === 5 ? 'five' : ''}">${'<i></i>'.repeat(Math.min(4, m))}</span>`;
    }
    return t + '</div>';
  }
  const thing = pick(COUNT_THINGS);
  const rows = [];
  for (let k = 0; k < n; k += 5) rows.push(`<span>${thing.repeat(Math.min(5, n - k))}</span>`);
  return `<div class="p-things rows">${rows.join('')}</div>`;
}

export function roundCount() {
  const max = Math.min(state.settings.mathMax, 12);
  const lvl = item('G:count').lvl;
  const top = lvl === 0 ? Math.min(6, max) : max;
  const nums = shuffle(Array.from({ length: top }, (_, i) => i + 1)).slice(0, 6);
  const steps = nums.map((n, i) => answerStep({
    prompt: amount(n),
    speak: i === 0 ? 'Wie viele sind das? Schreib die Zahl und tippe auf das Hakerl!' : 'Wie viele sind das?',
    answer: n,
  }));
  return { id: 'count', title: 'Zählen', icon: '🍎', steps, finish: (m) => bump('G:count', m === 0) };
}

// Zahlenhaus: eine Zahl in zwei Teile zerlegen
export function roundHaus() {
  const lvl = item('G:haus').lvl;
  const max = Math.min(state.settings.mathMax, 10);
  const lo = Math.min([3, 5, 7, 9][Math.min(lvl, 3)], max);
  const hi = Math.min([6, 8, 10, 10][Math.min(lvl, 3)], max);
  const steps = [];
  const seen = new Set();
  let guard = 0;
  while (steps.length < 6 && guard++ < 200) {
    const n = lo + Math.floor(Math.random() * (hi - lo + 1));
    const a = Math.floor(Math.random() * (n + 1));
    if (seen.has(n + '|' + a) && guard < 100) continue;
    seen.add(n + '|' + a);
    const left = Math.random() < 0.5;
    const known = textSVG(String(a), { em: 1 });
    let strip = '<div class="dots">';
    for (let i = 0; i < n; i++) strip += `<i class="${i < a ? 'a' : 'o'}"></i>${i % 5 === 4 && i < n - 1 ? '<b></b>' : ''}`;
    strip += '</div>';
    steps.push(answerStep({
      prompt: `<div class="haus"><div class="haus-roof">${textSVG(String(n), { em: 1 })}</div>
        <div class="haus-row"><span>${left ? '?' : known}</span><span>${left ? known : '?'}</span></div></div>`,
      speak: steps.length === 0 ? `Im Zahlenhaus wohnt die ${n}. ${a} und wie viel sind ${n}?` : `${a} und wie viel sind ${n}?`,
      answer: n - a,
      help: strip,
    }));
  }
  return { id: 'haus', title: 'Zahlenhaus', icon: '🏠', steps, finish: (m) => bump('G:haus', m === 0) };
}

// Nachbarzahlen: Vorgänger und Nachfolger
export function roundNachbar() {
  const max = state.settings.mathMax;
  const steps = [];
  const seen = new Set();
  let guard = 0;
  while (steps.length < 6 && guard++ < 200) {
    const before = Math.random() < 0.5;
    const n = before ? 1 + Math.floor(Math.random() * max) : Math.floor(Math.random() * max);
    if (seen.has(n + '|' + before) && guard < 100) continue;
    seen.add(n + '|' + before);
    const num = `<span>${textSVG(String(n), { em: 1 })}</span>`;
    const hole = '<span class="q">?</span>';
    steps.push(answerStep({
      prompt: `<div class="nb">${before ? hole + num : num + hole}</div>`,
      speak: before ? `Welche Zahl kommt vor ${n}?` : `Welche Zahl kommt nach ${n}?`,
      answer: before ? n - 1 : n + 1,
    }));
  }
  return { id: 'nachbar', title: 'Nachbarzahlen', icon: '👫', steps, finish: (m) => bump('G:nachbar', m === 0) };
}

// Vergleichen: zuerst gleich / ungleich, später größer / kleiner / gleich
export function roundVergleich() {
  const lvl = item('G:vergleich').lvl;
  const ops = lvl < 2 ? ['=', '≠'] : ['<', '=', '>'];
  const max = Math.min(state.settings.mathMax, lvl < 1 ? 6 : 12);
  const side = (n) => (n >= 1 && n <= 12 && Math.random() < 0.6 ? dice(n) : textSVG(String(n), { em: 1 }));
  const speak = lvl < 2 ? 'Ist das gleich oder ungleich?' : 'Kleiner, gleich oder größer?';
  const steps = Array.from({ length: 6 }, (_, i) => async (ctx) => {
    const a = Math.floor(Math.random() * (max + 1));
    const b = Math.random() < 0.35 ? a : Math.floor(Math.random() * (max + 1));
    const right = a === b ? '=' : lvl < 2 ? '≠' : a < b ? '<' : '>';
    ctx.setPrompt(`<div class="p-task">⚖️ Was passt in die Mitte?</div>`);
    ctx.setRepeat(() => ctx.say(speak));
    if (i === 0) ctx.say(speak);
    ctx.main.innerHTML = `<div class="cmp"><div class="cmp-row"><div class="cmp-side">${side(a)}</div><div class="cmp-mid">?</div><div class="cmp-side">${side(b)}</div></div>
      <div class="cmp-ops">${ops.map((o) => `<button class="key" data-o="${o}">${o}</button>`).join('')}</div></div>`;
    await new Promise((res) => {
      ctx.main.querySelectorAll('.key').forEach((btn) => {
        btn.onclick = () => {
          if (btn.dataset.o === right) {
            ctx.main.querySelector('.cmp-mid').textContent = right;
            ctx.main.querySelector('.cmp-mid').classList.add('ok');
            sfx.ok();
            res();
          } else {
            ctx.mistakes++;
            sfx.no();
            shake(btn);
          }
        };
      });
    });
    await wait(800);
  });
  return { id: 'vergleich', title: 'Vergleichen', icon: '⚖️', steps, finish: (m) => bump('G:vergleich', m === 0) };
}

// Plus und Minus: zuerst +1/+2 bzw. -1/-2 (wie im Buch), dann frei bis zum Zahlenraum
export function roundCalc(op) {
  const key = 'G:' + op;
  const lvl = item(key).lvl;
  const max = lvl >= 3 ? state.settings.mathMax : Math.min(state.settings.mathMax, 10);
  const seen = new Set();
  const steps = [];
  let guard = 0;
  while (steps.length < 6 && guard++ < 300) {
    let a, b;
    if (op === 'plus') {
      if (lvl === 0) { b = 1 + Math.floor(Math.random() * 2); a = 1 + Math.floor(Math.random() * (max - b)); }
      else {
        a = 1 + Math.floor(Math.random() * (max - 1));
        b = 1 + Math.floor(Math.random() * (max - a));
        if (Math.random() < 0.08) b = 0;
      }
      if (lvl >= 1 && Math.random() < 0.5) [a, b] = [b, a];
    } else {
      a = 1 + Math.floor(Math.random() * max);
      b = lvl === 0 ? Math.min(a, 1 + Math.floor(Math.random() * 2)) : 1 + Math.floor(Math.random() * a);
      if (lvl >= 1 && Math.random() < 0.08) b = 0;
    }
    if (seen.has(a + '|' + b) && guard < 150) continue;
    seen.add(a + '|' + b);
    const sign = op === 'plus' ? '+' : '-';
    steps.push(answerStep({
      prompt: `<div class="p-model">${textSVG(`${a} ${sign} ${b} =`, { em: 1, gap: 26 })}</div>`,
      speak: `${a} ${op === 'plus' ? 'plus' : 'minus'} ${b}`,
      answer: op === 'plus' ? a + b : a - b,
      help: dots(a, b, sign),
    }));
  }
  return { id: op, title: op === 'plus' ? 'Plus' : 'Minus', icon: op === 'plus' ? '➕' : '➖', steps, finish: (m) => bump(key, m === 0) };
}

// ---------------------------------------------------------------- Piloten einsetzen (Lückenwörter)

export function pilotenWords() {
  return detectiveWords().filter((w) => w.word.length <= 6 && [...w.word].some(isVowel) && ![...w.word].every(isVowel));
}

export function roundPiloten() {
  const emo = Object.fromEntries(wordBank(state.settings.letters).map((w) => [w.word, w.emoji]));
  const words = shuffle(pilotenWords()).slice(0, 5);
  const vowels = letterCands().filter(isVowel);
  const steps = words.map((w, i) => async (ctx) => {
    ctx.setPrompt(`${emo[w.word] ? big(emo[w.word]) : ''}<div class="p-hear">👂</div>`);
    const pad = createWritePad(ctx.main, {
      text: w.word, mode: 'box', color: '#2b3a67', cands: vowels, given: [...w.word].map((c) => !isVowel(c)),
    });
    ctx.setRepeat(() => ctx.say([W(w.word), recKeys.has(wordKey(w.word)) ? '' : SY(w.syl)]));
    ctx.say([i === 0 ? 'Welche Piloten fehlen? Schreib sie in die leeren Kästchen.' : '', W(w.word)]);
    ctx.mistakes += await pad.done;
  });
  return { id: 'piloten', title: 'Piloten', icon: '✈️', steps, finish: (m) => bump('G:piloten', m === 0) };
}

export { syllabify };
