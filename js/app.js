// Dino-Lernwelt: Startseite, Navigation, Rundenablauf, Belohnungen, Eltern-Bereich.
import {
  state, save, day, item, finishRound, streak, week, plain, dateStr, resetProgress, EGG_COST, GOAL_BONUS,
  profiles, activeId, switchProfile, createProfile, deleteProfile, AVATARS,
} from './store.js';
import { InkPad } from './ink.js';
import { packInk } from './recog.js';
import { CARD_COST, RARITY, initCards, onCards, allCards, ownedCards, takeCard, cardHTML, packInfo, importCardPack, removeCardPack } from './cards.js';
import { initSync, syncNow, syncStatus, onSync, connect, disconnect, forgetProfile } from './sync.js';
import { say, hush, sfx, canSpeak, germanVoices, refreshVoice } from './audio.js';
import { VOICES, AZURE_VOICES, engineMB, chosenVoice, useStimme, stimmeInfo, onStimme, setWarmList, startWarm, toJob, azureConf, setAzureConf, exportPack, importPack, elevenConf, setElevenConf, paket, setElevenAllow } from './stimme.js';
import { textSVG, hasGlyph } from './glyphs.js';
import { ADVENT, DOOR_ORDER, adv, adventDay, adventSeason, adventStatus, canOpen, openDoor, credits, readyDoor, roundsToNext } from './advent.js';
import { unlockState, unlockNext, anlaut } from './unlock.js';
import { initUpdates, checkForUpdate, applyUpdate, updateReady, appVersion, onUpdateChange } from './update.js';
import { recKeys, recReady, putRec, delRec, sylKey, wordKey } from './rec.js';
import { STICKERS, PRAISE, ALPHABET, GRAPHEMES, BOOK_ORDER, forms, wordBank, syllables, syllabify, pick, shuffle } from './content.js';
import {
  roundLetter, roundDigit, roundWords, roundSilben, roundDetektiv, roundLesen, roundCount, roundCalc,
  roundHaus, roundNachbar, roundVergleich, roundPiloten, lesenWords, pilotenWords, W, S, SY,
} from './games.js';

const app = document.getElementById('app');
const fx = document.getElementById('fx');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stars3 = (n) => `<span class="st">${'★'.repeat(n)}<i>${'★'.repeat(3 - n)}</i></span>`;

let run = 0; // laufende Runde; wird erhöht, sobald man die Runde verlässt
let session = null; // "Heute üben": Liste der noch offenen Runden

// ---------------------------------------------------------------- Navigation

const views = {};
let leave = null; // Aufräumen beim Verlassen einer Seite (z. B. Mikrofon freigeben)
let current = 'home';
let stimmeOff = null;
function go(view, arg, push = true) {
  if (current === 'parents' && view !== 'parents') startWarm(); // neue Buchstaben oder Lernwörter vorbereiten
  current = view;
  run++;
  hush();
  if (leave) { leave(); leave = null; }
  if (push) history.pushState({ view }, '', '#' + view);
  window.scrollTo(0, 0);
  document.body.classList.toggle('in-game', view === 'play');
  (views[view] || views.home)(arg);
}
window.addEventListener('popstate', () => {
  const v = location.hash.slice(1);
  go(['letters', 'digits', 'lists', 'album', 'cards', 'inklearn', 'parents', 'who', 'advent', 'tree'].includes(v) && activeId() ? v : 'home', null, false);
});

function confetti(chars = ['⭐', '🎉', '✨', '🎈']) {
  for (let i = 0; i < 28; i++) {
    const s = document.createElement('span');
    s.className = 'confetti';
    s.textContent = pick(chars);
    s.style.left = Math.random() * 100 + 'vw';
    s.style.animationDelay = Math.random() * 0.6 + 's';
    s.style.fontSize = 22 + Math.random() * 26 + 'px';
    fx.appendChild(s);
    setTimeout(() => s.remove(), 3200);
  }
}

// ---------------------------------------------------------------- Auswahl der Übungen

const todayKey = () => dateStr();

function upcomingList() {
  const t = todayKey();
  return state.lists.filter((l) => l.words.length && l.date && l.date >= t).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
}

function listLevel(l) {
  return l.words.reduce((a, w) => a + item('W:' + plain(w)).lvl, 0) / Math.max(1, l.words.length);
}

function pickList() {
  const lists = state.lists.filter((l) => l.words.length);
  return upcomingList() || [...lists].sort((a, b) => listLevel(a) - listLevel(b))[0] || null;
}

const weakest = (keys, prefix) => [...keys].sort((a, b) => {
  const A = item(prefix + a), B = item(prefix + b);
  return A.lvl - B.lvl || A.last - B.last;
})[0];

function freeGames() {
  const g = [];
  if (syllables(state.settings.letters).length >= 8) g.push(['silben', roundSilben]);
  if (state.lists.some((l) => l.words.length)) g.push(['detektiv', roundDetektiv]);
  if (lesenWords().length >= 3) g.push(['lesen', roundLesen]);
  if (pilotenWords().length >= 4) g.push(['piloten', roundPiloten]);
  g.push(['count', roundCount], ['haus', roundHaus], ['nachbar', roundNachbar], ['vergleich', roundVergleich], ['plus', () => roundCalc('plus')]);
  if (state.settings.minus) g.push(['minus', () => roundCalc('minus')]);
  g.push(['digits', () => roundDigit(weakest([...'1234567890'], 'D:'))]);
  return g;
}

function dailyPlan() {
  const n = Math.max(1, state.settings.goal - day().rounds);
  const plan = [];
  const list = pickList();
  if (list) plan.push(() => roundWords(list));
  if (state.settings.letters.length) plan.push(() => roundLetter(weakest(state.settings.letters, 'L:')));
  const rest = shuffle(freeGames()).sort((a, b) => (state.played[a[0]] || 0) - (state.played[b[0]] || 0));
  let k = 0;
  while (plan.length < n) plan.push(rest[k++ % rest.length][1]);
  return plan.slice(0, n);
}

function start(makeRound, keepSession = false) {
  if (!keepSession) session = null;
  go('play', makeRound());
}

// ---------------------------------------------------------------- Natürliche Stimme: was vorbereitet wird

/** Silben und Wörter, die im Hintergrund vorgesprochen und gespeichert werden (zuerst die Lernwörter). */
function warmJobs() {
  const job = (p, speed = 0.9) => toJob(p, speed);
  const jobs = [];
  for (const l of state.lists) {
    for (const w of l.words) {
      jobs.push(job(W(plain(w))), job(SY(w.split('-'))));
    }
  }
  jobs.push(...['Ansage:', 'Fahr das Wort nach!', 'Schreib das Wort ab!', 'Hör gut zu und tippe die Silbe an!', 'Lies das Wort und tippe das richtige Bild an!', ...PRAISE].map((t) => job({ text: t })));
  jobs.push(...syllables(state.settings.letters).map((x) => job(S(x), 0.75)));
  for (const w of wordBank(state.settings.letters)) jobs.push(job(W(w.word)), job(SY(w.syl)));
  const seen = new Set();
  return jobs.filter((j) => { const k = j.ipa || j.text; return !seen.has(k) && seen.add(k); });
}
setWarmList(warmJobs);
// Mitgelieferte Stimme (ElevenLabs): Am Gerät dürfen nur die eigenen Lernwörter nacherzeugt werden
setElevenAllow((job) => {
  const k = job.ipa || job.text;
  return state.lists.some((l) => l.words.some((w) => plain(w) && (k === W(plain(w)).text || k === SY(w.split('-')).ipa)));
});

// ---------------------------------------------------------------- Eigene Stimme aufnehmen

/** Alles, was eingesprochen werden kann: zuerst die Lernwörter, dann Silben, dann der übrige Wortschatz. */
function recItems() {
  const listWords = state.lists.flatMap((l) => l.words.map(plain));
  const bank = wordBank(state.settings.letters).map((w) => w.word);
  const words = (arr, kind) => arr.map((w) => ({ key: wordKey(w), label: w, kind }));
  const all = [
    ...words(listWords, 'Lernwort'),
    ...syllables(state.settings.letters).map((x) => ({ key: sylKey(x), label: x, kind: 'Silbe' })),
    ...words(bank, 'Wort'),
  ];
  const seen = new Set();
  return all.filter((it) => !seen.has(it.key) && seen.add(it.key));
}

views.record = async () => {
  await recReady;
  const items = recItems();
  let cur = Math.max(0, items.findIndex((it) => !recKeys.has(it.key)));
  let stream = null;
  let rec = null;
  app.innerHTML = page('Eigene Stimme', `
  <div class="recv">
    <p class="hint">Auf „Aufnehmen“ tippen, das Wort oder die Silbe deutlich sprechen, auf „Stopp“ tippen. Die Aufnahme wird zur Kontrolle abgespielt. Silben am besten so sprechen, wie sie im Wort klingen („ma“, nicht „em-a“).</p>
    <div class="rec-card">
      <small id="r-kind"></small>
      <div class="rec-label" id="r-label"></div>
      <div class="rec-btns">
        <button class="btn rec" id="r-rec">● Aufnehmen</button>
        <button class="btn ghost" id="r-play" aria-label="Anhören">▶</button>
        <button class="btn ghost" id="r-del" aria-label="Aufnahme löschen">🗑️</button>
        <button class="btn go" id="r-next">Weiter ▶</button>
      </div>
      <p class="hint" id="r-info"></p>
    </div>
    <div class="rec-list" id="r-list"></div>
  </div>`);
  const $ = (q) => app.querySelector(q);
  $('#back').onclick = () => go('parents');
  leave = () => {
    try { if (rec && rec.state !== 'inactive') rec.stop(); } catch { /* egal */ }
    if (stream) stream.getTracks().forEach((t) => t.stop());
  };

  function render() {
    const it = items[cur];
    const done = recKeys.has(it.key);
    $('#r-kind').textContent = `${it.kind} · ${items.filter((x) => recKeys.has(x.key)).length} von ${items.length} aufgenommen`;
    $('#r-label').innerHTML = textSVG(it.label, { em: 1 });
    $('#r-play').disabled = !done;
    $('#r-del').disabled = !done;
    $('#r-list').innerHTML = items.map((x, i) => `<button class="rchip ${recKeys.has(x.key) ? 'done' : ''} ${i === cur ? 'cur' : ''}" data-i="${i}">${esc(x.label)}</button>`).join('');
    app.querySelectorAll('.rchip').forEach((b) => { b.onclick = () => { if (rec) return; cur = Number(b.dataset.i); render(); }; });
    const c = $('.rchip.cur');
    if (c && c.scrollIntoView) c.scrollIntoView({ block: 'nearest' });
  }
  const play = () => say([{ rec: items[cur].key, text: '' }]);

  $('#r-rec').onclick = async () => {
    const btn = $('#r-rec');
    if (rec) { rec.stop(); return; }
    hush();
    try {
      if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      $('#r-info').textContent = 'Kein Zugriff auf das Mikrofon. Bitte im Browser erlauben (Schloss-Symbol in der Adresszeile bzw. App-Berechtigungen).';
      return;
    }
    const it = items[cur];
    const chunks = [];
    const started = Date.now();
    rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      const type = rec.mimeType || 'audio/webm';
      rec = null;
      btn.textContent = '● Aufnehmen';
      btn.classList.remove('on');
      if (Date.now() - started < 250 || !chunks.length) { $('#r-info').textContent = 'Das war zu kurz. Bitte nochmal.'; return; }
      await putRec(it.key, new Blob(chunks, { type }));
      $('#r-info').textContent = 'Gespeichert. Passt es? Sonst einfach nochmal aufnehmen.';
      render();
      play();
    };
    rec.start();
    btn.textContent = '■ Stopp';
    btn.classList.add('on');
    $('#r-info').textContent = 'Aufnahme läuft …';
  };
  $('#r-play').onclick = play;
  $('#r-del').onclick = async () => { await delRec(items[cur].key); $('#r-info').textContent = 'Aufnahme gelöscht.'; render(); };
  $('#r-next').onclick = () => {
    if (rec) return;
    const n = items.findIndex((it, i) => i > cur && !recKeys.has(it.key));
    cur = n >= 0 ? n : (cur + 1) % items.length;
    $('#r-info').textContent = '';
    render();
  };
  render();
};

// ---------------------------------------------------------------- Startseite

/** Begrüßung. Zum Vorlesen ohne Namen (withName = false), damit der Satz im Stimm-Paket vorkommt. */
function greeting(withName = true) {
  const name = withName && state.name ? ` ${state.name}` : '';
  const d = day();
  const up = upcomingList();
  if (d.rounds >= state.settings.goal) return `Tagesziel geschafft${name ? ',' + name : ''}! Du bist spitze!`;
  if (up) {
    const days = Math.round((new Date(up.date) - new Date(todayKey())) / 86400000);
    const when = days === 0 ? 'Heute' : days === 1 ? 'Morgen' : `In ${days} Tagen`;
    if (days <= 4) return `${when} ist Ansage! Üben wir die Wörter?`;
  }
  return d.rounds ? `Weiter geht's${name}!` : `Hallo${name}! Üben wir heute?`;
}

views.home = () => {
  if (!activeId()) return profiles().length ? views.who() : views.setup();
  const s = state.settings;
  const many = profiles().length > 1;
  const cloudBad = ['auth', 'gone', 'denied', 'pass'].includes(syncStatus().error);
  const d = day();
  const left = Math.max(0, s.goal - d.rounds);
  const hello = greeting();
  const next = STICKERS[state.stickers.length];
  const lettersLvl = s.letters.reduce((a, l) => a + item('L:' + l).lvl, 0);
  const tile = (id, icon, label, sub, color) => `<button class="tile" data-go="${id}" style="--c:${color}"><span class="ti">${icon}</span><b>${label}</b><small>${sub}</small></button>`;
  const free = Object.fromEntries(freeGames());
  const unl = unlockState();
  const advOn = adventSeason();
  app.innerHTML = `
  <div class="home">
    <header class="top">
      <button class="dino" id="dino" aria-label="Dino">🦖</button>
      <div class="bubble" id="bubble">${esc(hello)}</div>
      <div class="chips">
        ${many ? `<button class="chip who-chip" id="who" aria-label="Wer übt? Wechseln">${esc(state.avatar || '🦖')}</button>` : ''}
        ${cloudBad ? '<span class="chip" title="Sicherung braucht Hilfe (Eltern-Bereich)">☁️⚠️</span>' : ''}
        <span class="chip" title="Tage in Folge">🔥 ${streak()}</span>
        <span class="chip" title="Sterne">⭐ ${state.stars}</span>
        <button class="chip gear" id="gear" aria-label="Eltern">⚙️</button>
      </div>
    </header>

    <section class="hero">
      <button class="today" id="today">
        <span class="play">▶</span>
        <span class="today-t"><b>${left ? 'Heute üben' : 'Noch eine Runde'}</b>
          <span class="goal">${Array.from({ length: s.goal }, (_, i) => `<i class="${i < d.rounds ? 'on' : ''}"></i>`).join('')}</span></span>
      </button>
      <div class="side">
        <div class="week">${week().map((w) => `<div class="wd ${w.today ? 'today' : ''} ${w.done ? 'done' : ''}"><span>${w.name}</span><em>${w.done ? '😊' : w.today ? '🙂' : w.future ? '' : '·'}</em></div>`).join('')}</div>
        <div class="eggrow">
        <button class="eggcard" id="album">
          <span class="egg">${next ? '🥚' : '🏆'}</span>
          <span class="eggt"><b>Stickerbuch</b>
            <span class="eggbar"><i style="width:${next ? Math.min(100, (state.egg / EGG_COST) * 100) : 100}%"></i></span>
            <small>${state.stickers.length} von ${STICKERS.length}</small></span>
        </button>
        <button class="eggcard" id="cards">
          <span class="egg cardi">🃏</span>
          <span class="eggt"><b>Sammelkarten</b>
            <span class="eggbar kbar"><i style="width:${ownedCards().length < allCards().length ? Math.min(100, ((state.cardPts || 0) / CARD_COST) * 100) : 100}%"></i></span>
            <small>${ownedCards().length} von ${allCards().length}</small></span>
        </button>
        </div>
      </div>
    </section>

    ${advOn ? `<button class="advbanner ${readyDoor() ? 'ready' : ''}" id="advent"><span class="adv-i">🎄</span>
      <span><b>Adventkalender</b><small>${esc(adventStatus())}</small></span><span class="adv-door">${readyDoor() ? '🚪' : adventDay() ? adventDay() : '⭐'}</span></button>` : ''}

    <h2>Deutsch</h2>
    <div class="tiles">
      ${tile('letters', '✏️', 'Buchstaben', unl.state === 'ready' ? '🎁 Neuer Buchstabe!' : `${lettersLvl} / ${s.letters.length * 3} ★`, '#ff6b6b')}
      ${tile('lists', '📝', 'Lernwörter', 'Ansage üben', '#f59f00')}
      ${free.silben ? tile('silben', '🎈', 'Silben', 'hören & finden', '#3a86ff') : ''}
      ${free.detektiv ? tile('detektiv', '🔎', 'Detektiv', 'Piloten & Bögen', '#8338ec') : ''}
      ${free.piloten ? tile('piloten', '✈️', 'Piloten', 'a e i o u einsetzen', '#00a6c0') : ''}
      ${free.lesen ? tile('lesen', '📖', 'Lesen', 'Wort & Bild', '#2a9d8f') : ''}
    </div>
    <h2>Mathe</h2>
    <div class="tiles">
      ${tile('digits', '🔢', 'Ziffern', 'schreiben', '#e76f51')}
      ${tile('count', '🍎', 'Zählen', 'wie viele?', '#43aa8b')}
      ${tile('plus', '➕', 'Plus', `bis ${s.mathMax}`, '#4d7cfe')}
      ${tile('haus', '🏠', 'Zahlenhaus', 'zerlegen', '#f08c00')}
      ${tile('nachbar', '👫', 'Nachbarn', 'davor & danach', '#7b61ff')}
      ${tile('vergleich', '⚖️', 'Vergleichen', 'gleich oder nicht?', '#0f9d8a')}
      ${free.minus ? tile('minus', '➖', 'Minus', `bis ${s.mathMax}`, '#b5179e') : ''}
    </div>
  </div>`;

  app.querySelector('#dino').onclick = () => { sfx.tap(); say(greeting(false)); };
  app.querySelector('#today').onclick = () => {
    sfx.tap();
    session = dailyPlan();
    start(session.shift(), true);
  };
  app.querySelector('#album').onclick = () => go('album');
  app.querySelector('#cards').onclick = () => { sfx.tap(); go('cards'); };
  if (advOn) app.querySelector('#advent').onclick = () => { sfx.tap(); go('advent'); };
  if (many) app.querySelector('#who').onclick = () => { sfx.tap(); go('who'); };
  app.querySelectorAll('.tile').forEach((b) => {
    b.onclick = () => {
      sfx.tap();
      const id = b.dataset.go;
      if (['letters', 'lists', 'digits'].includes(id)) return go(id);
      start(free[id]);
    };
  });

  // Eltern-Bereich: Zahnrad 1,5 Sekunden gedrückt halten
  const gear = app.querySelector('#gear');
  let t = 0;
  const cancel = () => { clearTimeout(t); gear.classList.remove('hold'); };
  gear.onpointerdown = () => {
    gear.classList.add('hold');
    t = setTimeout(() => { cancel(); go('parents'); }, 1500);
  };
  gear.onpointerup = gear.onpointerleave = gear.onpointercancel = () => {
    if (gear.classList.contains('hold')) {
      const b = app.querySelector('#bubble');
      if (b) b.textContent = 'Für Eltern: Zahnrad gedrückt halten.';
    }
    cancel();
  };
  gear.oncontextmenu = (e) => e.preventDefault();
};

/** Neues Profil anlegen. add = true: weiteres Kind aus dem Eltern-Bereich. */
views.setup = (add = false) => {
  let avatar = AVATARS.find((a) => !profiles().some((p) => p.avatar === a)) || AVATARS[0];
  app.innerHTML = `
  <div class="setup">
    <div class="setup-card">
      <div class="big-dino" id="s-big">${avatar}</div>
      <h1>${add ? 'Neues Kind' : 'Willkommen in der Dino-Lernwelt!'}</h1>
      <p>Wie heißt du?</p>
      <input id="name" type="text" maxlength="20" autocomplete="off" placeholder="Dein Name">
      <p>Such dir ein Tier aus:</p>
      <div class="avsel">${AVATARS.map((a) => `<button class="av ${a === avatar ? 'on' : ''}" data-a="${a}">${a}</button>`).join('')}</div>
      <button class="btn go wide" id="ok">Los geht's!</button>
      ${add ? '<button class="btn ghost" id="s-cancel">Abbrechen</button>'
    : `<p class="hint">Der Name bleibt auf diesem Gerät, außer die Eltern richten eine Sicherung ein.</p>
      <button class="btn ghost small" id="s-restore">☁️ Für Eltern: Sicherung wiederherstellen</button>`}
    </div>
  </div>`;
  app.querySelectorAll('.av').forEach((b) => {
    b.onclick = () => {
      avatar = b.dataset.a;
      app.querySelectorAll('.av').forEach((x) => x.classList.toggle('on', x === b));
      app.querySelector('#s-big').textContent = avatar;
    };
  });
  app.querySelector('#ok').onclick = () => {
    createProfile(app.querySelector('#name').value.trim(), avatar);
    say('Hallo! Schön, dass du da bist!');
    go('home', null, false);
  };
  if (add) app.querySelector('#s-cancel').onclick = () => go('parents', null, false);
  else app.querySelector('#s-restore').onclick = () => go('restore', null, false);
};

/** Mehrere Kinder: Wer übt gerade? */
views.who = () => {
  const list = profiles();
  if (!list.length) return views.setup();
  app.innerHTML = `
  <div class="setup">
    <div class="setup-card wide">
      <h1>Wer übt?</h1>
      <div class="wholist">${list.map((p) => `<button class="whocard ${p.id === activeId() ? 'cur' : ''}" data-id="${p.id}"><span>${esc(p.avatar || '🦖')}</span><b>${esc(p.name || 'Kind')}</b></button>`).join('')}</div>
    </div>
  </div>`;
  app.querySelectorAll('.whocard').forEach((b) => {
    b.onclick = () => {
      sfx.tap();
      switchProfile(b.dataset.id);
      session = null;
      go('home', null, false);
    };
  });
};

/** Neues Gerät: Profile aus der Sicherung holen, bevor ein Kind angelegt wird. */
views.restore = () => {
  app.innerHTML = page('Sicherung wiederherstellen', '<div class="parents"><section id="r-box"></section></div>');
  app.querySelector('#back').onclick = () => go('home', null, false);
  syncBox(app.querySelector('#r-box'), () => { if (profiles().length) go('home', null, false); });
};

// ---------------------------------------------------------------- Sicherung (Einrichtung und Status)

const SYNC_ERR = {
  offline: 'Keine Verbindung zum Internet. Die Sicherung wird beim nächsten Mal nachgeholt.',
  auth: 'Der GitHub-Schlüssel ist ungültig oder abgelaufen.',
  gone: 'Die Sicherung wurde bei GitHub nicht gefunden. Bitte trennen und neu verbinden.',
  denied: 'GitHub hat den Zugriff abgelehnt. Der Schlüssel braucht das Recht „gist“.',
  pass: 'Das Passwort passt nicht zur vorhandenen Sicherung.',
  server: 'GitHub ist gerade nicht erreichbar. Bitte später noch einmal versuchen.',
};
const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Dino-Lernwelt';

function syncBox(host, after) {
  const draw = (msg = '') => {
    if (!host.isConnected) return;
    const st = syncStatus();
    if (st.on) {
      const when = st.last ? new Date(st.last).toLocaleString('de-AT', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'noch nie';
      host.innerHTML = `<h2>Sicherung</h2>
        <p>${st.error ? '⚠️ ' + SYNC_ERR[st.error] : '✅ Die Sicherung ist aktiv.'}</p>
        <p class="hint">Zuletzt gesichert: ${when}. Alle Profile werden nach jeder Runde verschlüsselt in deinem GitHub-Konto gesichert. Mit demselben Schlüssel und Passwort erscheinen sie auch auf einem zweiten Gerät.</p>
        <div class="row"><button class="btn ghost" id="sy-now">☁️ Jetzt sichern</button><button class="btn ghost danger" id="sy-off">Trennen</button></div>
        <p class="hint" id="sy-msg">${esc(msg)}</p>`;
      host.querySelector('#sy-now').onclick = async (e) => {
        e.target.disabled = true;
        e.target.textContent = 'Sichere …';
        const r = await syncNow();
        draw(r.ok ? 'Gesichert.' : '');
        if (r.ok && after) after(r);
      };
      host.querySelector('#sy-off').onclick = () => {
        if (!confirm('Sicherung auf diesem Gerät abschalten? Die gesicherten Daten bei GitHub bleiben erhalten.')) return;
        disconnect();
        draw();
      };
      return;
    }
    host.innerHTML = `<h2>Sicherung</h2>
      <p class="hint">Sichert alle Profile automatisch und verschlüsselt in deinem GitHub-Konto (als geheimes Gist) und hält mehrere Geräte auf demselben Stand. Die eingesprochenen Aufnahmen bleiben am Gerät.</p>
      <p class="hint">1. <a href="${TOKEN_URL}" target="_blank" rel="noopener">GitHub-Schlüssel erzeugen</a> (nur das Recht „gist“) und hier einfügen. 2. Ein eigenes Passwort ausdenken: Damit werden die Daten verschlüsselt. Ohne dieses Passwort kann die Sicherung niemand lesen, auch du nicht.</p>
      <label>GitHub-Schlüssel <input id="sy-token" type="password" autocomplete="off" placeholder="ghp_…"></label>
      <label>Passwort (mind. 8 Zeichen) <input id="sy-pass" type="password" autocomplete="off"></label>
      <button class="btn go" id="sy-go">Verbinden</button>
      <p class="hint" id="sy-msg">${esc(msg)}</p>`;
    host.querySelector('#sy-go').onclick = async (e) => {
      const token = host.querySelector('#sy-token').value.trim();
      const pass = host.querySelector('#sy-pass').value;
      const out = host.querySelector('#sy-msg');
      if (!token) { out.textContent = 'Bitte den GitHub-Schlüssel einfügen.'; return; }
      if (pass.length < 8) { out.textContent = 'Das Passwort braucht mindestens 8 Zeichen.'; return; }
      e.target.disabled = true;
      e.target.textContent = 'Verbinde …';
      try {
        const r = await connect(token, pass);
        draw(r.found ? 'Vorhandene Sicherung gefunden und abgeglichen.' : 'Neue Sicherung angelegt.');
        if (after) after(r);
      } catch (err) {
        e.target.disabled = false;
        e.target.textContent = 'Verbinden';
        out.textContent = '⚠️ ' + (SYNC_ERR[err.code] || SYNC_ERR.server);
      }
    };
  };
  draw();
}

// ---------------------------------------------------------------- Auswahlseiten

function page(title, body) {
  return `<div class="page"><header class="bar"><button class="back" id="back" aria-label="Zurück">←</button><h1>${title}</h1></header>${body}</div>`;
}
const bindBack = () => { app.querySelector('#back').onclick = () => go('home'); };

views.letters = () => {
  const u = unlockState();
  const lock = u.state === 'ready' ? '<button class="card letter unlock ready" id="unlock"><span class="u-gift">🎁</span><b>Neuer Buchstabe!</b><small>Tippen zum Auspacken</small></button>'
    : u.state === 'practice' ? `<div class="card letter unlock"><span class="u-gift">🔒</span><b>Übe zuerst ${esc(forms(u.id)[0])}</b><small>ohne Fehler, dann gibt's einen neuen</small></div>`
      : u.state === 'wait' ? `<div class="card letter unlock"><span class="u-gift">🔒</span><b>Neuer Buchstabe</b><small>wieder ${esc(u.when)}</small></div>` : '';
  app.innerHTML = page('Buchstaben', `<div class="grid">${state.settings.letters.map((L) => `
    <button class="card letter" data-l="${L}">${textSVG(forms(L).join(L.length > 1 ? ' ' : ''), { em: L.length > 1 ? 0.62 : 1 })}${stars3(item('L:' + L).lvl)}</button>`).join('')}${lock}</div>
    <p class="legend">★ nachspuren · ★★ abschreiben · ★★★ auswendig</p>`);
  bindBack();
  app.querySelectorAll('.letter[data-l]').forEach((b) => { b.onclick = () => { sfx.tap(); start(() => roundLetter(b.dataset.l)); }; });
  const ub = app.querySelector('#unlock');
  if (ub) ub.onclick = () => {
    const id = unlockNext();
    if (!id) return views.letters();
    const [word, pic] = anlaut(id);
    sfx.fanfare();
    confetti(['🎁', '⭐', '✨', pic || '🎉']);
    app.innerHTML = `<div class="result"><div class="res-card">
      <div class="u-new">${textSVG(forms(id).join(id.length > 1 ? ' ' : ''), { em: id.length > 1 ? 0.62 : 1 })}</div>
      <h1>Dein neuer Buchstabe!</h1>
      ${word ? `<div class="u-word">${pic} ${esc(word)}</div>` : ''}
      <div class="res-btns"><button class="btn go wide" id="try">Gleich üben ✏️</button><button class="btn ghost" id="later">Später</button></div>
    </div></div>`;
    say(word ? ['Super! Dein neuer Buchstabe.', W(word)] : 'Super! Dein neuer Buchstabe.');
    app.querySelector('#try').onclick = () => { sfx.tap(); start(() => roundLetter(id)); };
    app.querySelector('#later').onclick = () => { sfx.tap(); go('letters'); };
  };
};

views.digits = () => {
  app.innerHTML = page('Ziffern', `<div class="grid">${[...'1234567890'].map((d) => `
    <button class="card letter" data-d="${d}">${textSVG(d, { em: 1 })}${stars3(item('D:' + d).lvl)}</button>`).join('')}</div>
    <p class="legend">★ nachspuren · ★★ abschreiben · ★★★ auswendig</p>`);
  bindBack();
  app.querySelectorAll('.letter').forEach((b) => { b.onclick = () => { sfx.tap(); start(() => roundDigit(b.dataset.d)); }; });
};

const niceDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  return `${['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.`;
};

views.lists = () => {
  const up = upcomingList();
  const lists = [...state.lists].filter((l) => l.words.length).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  app.innerHTML = page('Lernwörter', lists.length ? `<div class="lists">${lists.map((l) => `
    <div class="card list ${up && up.id === l.id ? 'next' : ''}">
      <div class="list-h"><b>${esc(l.title)}</b><span>${up && up.id === l.id ? '📅 ' : ''}${niceDate(l.date)}</span></div>
      <div class="list-w">${l.words.map((w) => `<span class="lw">${textSVG(plain(w), { em: 1, sw: 16 })}${stars3(item('W:' + plain(w)).lvl)}</span>`).join('')}</div>
      <div class="list-btns"><button class="btn ghost lgo" data-id="${l.id}">✏️ Üben</button><button class="btn go lgo" data-id="${l.id}" data-a="1">🎧 Ansage-Probe</button></div>
    </div>`).join('')}</div><p class="legend">★ nachspuren · ★★ abschreiben · ★★★ Ansage auf leerer Zeile. Bei der Ansage-Probe kommen alle Wörter nach Gehör.</p>`
    : '<p class="legend">Noch keine Lernwörter. Im Eltern-Bereich (Zahnrad) können Listen angelegt werden.</p>');
  bindBack();
  app.querySelectorAll('.lgo').forEach((b) => {
    b.onclick = () => { sfx.tap(); start(() => roundWords(state.lists.find((l) => l.id === b.dataset.id), !!b.dataset.a)); };
  });
};

// Ziffern einlernen: jede Ziffer dreimal schreiben; die Erkennung vergleicht dann zuerst mit diesen Proben.
views.inklearn = () => {
  const order = [...'1234567890', ...'1234567890', ...'1234567890'];
  const got = {};
  let i = 0;
  app.innerHTML = page('Ziffern einlernen', `
  <div class="inklearn">
    <p class="il-step"></p>
    <div class="il-ask">Schreib die <span class="il-d"></span></div>
    <div class="num-pen${state.settings.hand === 'left' ? '' : ' rh'}">
      <div class="num-box"><canvas></canvas></div>
      <div class="num-side"><div class="num-btns">
        <button class="btn ghost" id="il-erase" aria-label="Radieren">🧽</button>
        <button class="btn go" id="il-ok">✔</button>
      </div></div>
    </div>
    <p class="hint">Schreib so, wie du immer schreibst. Die Eltern können hier auch abbrechen: Dann bleibt alles wie vorher.</p>
  </div>`);
  app.querySelector('#back').onclick = () => go('parents');
  const ink = new InkPad(app.querySelector('.inklearn canvas'), { color: '#2b3a67', width: 7 });
  const show = () => {
    app.querySelector('.il-step').textContent = `${i + 1} von ${order.length}`;
    app.querySelector('.il-d').innerHTML = textSVG(order[i], { em: 1.1 });
    ink.clear();
  };
  app.querySelector('#il-erase').onclick = () => { sfx.tap(); ink.clear(); };
  app.querySelector('#il-ok').onclick = () => {
    const p = packInk(ink.strokes.map((s) => s.pts));
    if (!p) { sfx.no(); return; }
    sfx.ok();
    (got[order[i]] = got[order[i]] || []).push(p);
    i++;
    if (i < order.length) return show();
    state.digitInk = { auto: {}, ...(state.digitInk || {}), own: got };
    save();
    go('parents');
  };
  show();
};

// Sammelkarten: alle Karten als Raster; gesammelte zeigen ihr Bild, die anderen die Rückseite.
views.cards = () => {
  const all = allCards();
  const have = new Set(state.cards || []);
  const n = all.filter((c) => have.has(c.id)).length;
  app.innerHTML = (`
  <div class="cardsv">
    <header class="bar"><button class="back" id="back" aria-label="Zurück">←</button><h1>Sammelkarten</h1>
      <span class="chip">🃏 ${n} von ${all.length}</span>
      ${n < all.length ? `<span class="cards-next"><span class="eggbar kbar"><i style="width:${Math.min(100, ((state.cardPts || 0) / CARD_COST) * 100)}%"></i></span><small>noch ${Math.max(0, CARD_COST - (state.cardPts || 0))} ⭐ bis zur nächsten Karte</small></span>` : '<span class="chip">🏆 Alle gesammelt!</span>'}
    </header>
    <div class="cardgrid">${all.map((c) => cardHTML(c, have.has(c.id))).join('')}</div>
  </div>`);
  bindBack();
  app.querySelectorAll('.cardgrid .tc').forEach((el) => {
    el.onclick = () => {
      const c = all.find((x) => x.id === el.dataset.id);
      if (!have.has(c.id)) { sfx.no(); shake(el); return; }
      sfx.tap();
      if (c.svg) say(c.titel); // die gezeichneten Karten sind im Stimm-Paket
      const ov = document.createElement('div');
      ov.className = 'cardzoom';
      ov.innerHTML = cardHTML(c, true, 'big') + `<span class="cz-rar r${c.stufe}">${RARITY[c.stufe]}</span>`;
      ov.onclick = () => ov.remove();
      app.appendChild(ov);
    };
  });
};

// Stickerbuch: gesammelte Sticker aus der Ablage auf eine Bildseite ziehen und einkleben.
const PAGES = [['🌋', 'urzeit'], ['🌊', 'meer'], ['🌴', 'dschungel'], ['🚀', 'weltall']];
let albumPage = 0;

views.album = () => {
  state.placed = state.placed || {};
  const next = STICKERS[state.stickers.length];
  app.innerHTML = `
  <div class="albumv">
    <header class="bar"><button class="back" id="back" aria-label="Zurück">←</button><h1>Stickerbuch</h1>
      <div class="ptabs">${PAGES.map((p, i) => `<button class="ptab ${i === albumPage ? 'on' : ''}" data-p="${i}">${p[0]}</button>`).join('')}</div>
    </header>
    <div class="book ${PAGES[albumPage][1]}" id="book"></div>
    <div class="tray" id="tray"></div>
  </div>`;
  bindBack();
  const book = app.querySelector('#book');
  const tray = app.querySelector('#tray');
  app.querySelectorAll('.ptab').forEach((t) => { t.onclick = () => { sfx.tap(); albumPage = Number(t.dataset.p); views.album(); }; });

  function draw() {
    const here = Object.entries(state.placed).filter(([, v]) => v.p === albumPage);
    book.innerHTML = here.map(([i, v]) => `<span class="stick" data-i="${i}" style="left:${v.x * 100}%;top:${v.y * 100}%">${STICKERS[i][0]}</span>`).join('')
      + (here.length ? '' : '<p class="book-hint">Zieh deine Sticker hierher und kleb sie ein!</p>');
    const loose = state.stickers.filter((i) => !state.placed[i]);
    tray.innerHTML = loose.map((i) => `<span class="stick loose" data-i="${i}">${STICKERS[i][0]}</span>`).join('')
      + (next ? `<span class="tray-egg"><span>🥚</span><small>${state.egg} / ${EGG_COST} ⭐</small></span>` : '')
      + (!loose.length && !state.stickers.length ? '<small class="tray-hint">Für 8 Sterne schlüpft dein erster Sticker.</small>' : '');
    app.querySelectorAll('.stick').forEach((el) => { el.onpointerdown = (e) => drag(e, Number(el.dataset.i), el); });
  }

  function drag(e, i, el) {
    e.preventDefault();
    const ghost = document.createElement('span');
    ghost.className = 'stick ghost';
    ghost.textContent = STICKERS[i][0];
    document.body.appendChild(ghost);
    el.style.visibility = 'hidden';
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    const move = (ev) => {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) moved = true;
      ghost.style.left = ev.clientX + 'px';
      ghost.style.top = ev.clientY + 'px';
    };
    move(e);
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      ghost.remove();
      const r = book.getBoundingClientRect();
      const inside = ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom;
      if (!moved) say(STICKERS[i][1]); // nur angetippt: Namen sagen
      else if (ev.type === 'pointerup' && inside) {
        state.placed[i] = { p: albumPage, x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height };
        sfx.ok();
      } else if (ev.type === 'pointerup') {
        delete state.placed[i]; // aus dem Buch gezogen: zurück in die Ablage
        sfx.tap();
      }
      save();
      draw();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }
  draw();
};

// ---------------------------------------------------------------- Adventkalender und Christbaum

const MONTH_DAY = (d) => `${d}. Dezember`;

views.advent = () => {
  const a = adv();
  const t = adventDay();
  app.innerHTML = page('Adventkalender', `
    <p class="adv-status" id="advst">${esc(adventStatus())}</p>
    <div class="advcal">${DOOR_ORDER.map((d) => {
    const open = a.open[d];
    const cls = open ? 'open' : d <= t ? (canOpen(d) ? 'ready' : 'due') : 'later';
    return `<button class="door ${cls} ${d === 24 ? 'big' : ''}" data-d="${d}">${open ? `<span class="d-stk">${ADVENT[d - 1][0]}</span>` : `<span class="d-num">${d}</span>`}</button>`;
  }).join('')}</div>
    <div class="adv-btns"><button class="btn go wide" id="tree">🎄 Zum Christbaum</button></div>`);
  bindBack();
  app.querySelector('#tree').onclick = () => { sfx.tap(); go('tree'); };
  app.querySelectorAll('.door').forEach((b) => {
    b.onclick = () => {
      const d = Number(b.dataset.d);
      if (a.open[d]) { sfx.tap(); say(ADVENT[d - 1][1]); return; }
      if (d > t) { sfx.no(); say('Dieses Türchen ist erst später dran.'); shake(b); return; }
      if (!canOpen(d)) {
        sfx.no();
        shake(b);
        const n = roundsToNext();
        say(n ? `Mach noch ${n === 1 ? 'eine Runde' : n + ' Runden'}, dann darfst du ein Türchen aufmachen!` : 'Für heute sind alle Türchen offen. Morgen geht es weiter!');
        return;
      }
      openDoor(d);
      const [emo, name] = ADVENT[d - 1];
      b.classList.add('opening');
      sfx.fanfare();
      setTimeout(() => {
        confetti([emo, '⭐', '❄️']);
        app.querySelector('.page').insertAdjacentHTML('beforeend', `<div class="adv-pop"><div class="res-card">
          <div class="adv-big">${emo}</div><h1>${esc(name)}!</h1>
          <div class="res-btns"><button class="btn go wide" id="hang">An den Christbaum hängen 🎄</button><button class="btn ghost" id="stay">Später</button></div></div></div>`);
        say(name);
        app.querySelector('#hang').onclick = () => { sfx.tap(); go('tree'); };
        app.querySelector('#stay').onclick = () => { sfx.tap(); views.advent(); };
      }, 700);
    };
  });
};

function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

const TREE_SVG = `<svg class="tree-svg" viewBox="0 0 100 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <rect x="44" y="100" width="12" height="14" rx="2" fill="#8a5a2b"/>
  <polygon points="50,6 22,44 34,44 14,72 30,72 6,104 94,104 70,72 86,72 66,44 78,44" fill="#2f8f4e"/>
  <polygon points="50,6 22,44 34,44 14,72 30,72 6,104 50,104" fill="#287c43"/>
  <g class="lights">${[[40, 34], [58, 40], [30, 60], [50, 56], [68, 64], [22, 92], [42, 86], [62, 90], [80, 96]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="1.8" style="animation-delay:${(i % 4) * 0.35}s"/>`).join('')}</g>
</svg>`;

views.tree = () => {
  const a = adv();
  const opened = Object.keys(a.open).map(Number).sort((x, y) => x - y);
  app.innerHTML = `
  <div class="albumv">
    <header class="bar"><button class="back" id="back" aria-label="Zurück">←</button><h1>Christbaum</h1>
      <div class="ptabs">${adventDay() ? '<button class="ptab" id="cal" aria-label="Adventkalender">🚪</button>' : ''}</div></header>
    <div class="book xmas" id="book">${TREE_SVG}</div>
    <div class="tray" id="tray"></div>
  </div>`;
  bindBack();
  const cal = app.querySelector('#cal');
  if (cal) cal.onclick = () => { sfx.tap(); go('advent'); };
  const book = app.querySelector('#book');
  const tray = app.querySelector('#tray');

  function draw() {
    const on = opened.filter((d) => a.tree[d]);
    book.classList.toggle('lit', on.length === 24);
    book.querySelectorAll('.stick').forEach((el) => el.remove());
    book.insertAdjacentHTML('beforeend', on.map((d) => `<span class="stick" data-i="${d}" style="left:${a.tree[d].x * 100}%;top:${a.tree[d].y * 100}%">${ADVENT[d - 1][0]}</span>`).join(''));
    const hint = book.querySelector('.book-hint');
    if (hint) hint.remove();
    if (!on.length) book.insertAdjacentHTML('beforeend', `<p class="book-hint">${opened.length ? 'Häng deine Sticker an den Baum!' : 'Mach ein Türchen auf!'}</p>`);
    const loose = opened.filter((d) => !a.tree[d]);
    tray.innerHTML = loose.map((d) => `<span class="stick loose" data-i="${d}">${ADVENT[d - 1][0]}</span>`).join('')
      + (!loose.length ? `<small class="tray-hint">${on.length === 24 ? 'Frohe Weihnachten! 🎄' : `${on.length} von 24 Stickern hängen am Baum.`}</small>` : '');
    app.querySelectorAll('.stick').forEach((el) => { el.onpointerdown = (e) => drag(e, Number(el.dataset.i), el); });
  }

  function drag(e, d, el) {
    e.preventDefault();
    const ghost = document.createElement('span');
    ghost.className = 'stick ghost xs';
    ghost.textContent = ADVENT[d - 1][0];
    document.body.appendChild(ghost);
    el.style.visibility = 'hidden';
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    const move = (ev) => {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) moved = true;
      ghost.style.left = ev.clientX + 'px';
      ghost.style.top = ev.clientY + 'px';
    };
    move(e);
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      ghost.remove();
      const r = book.getBoundingClientRect();
      const inside = ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom;
      if (!moved) say(ADVENT[d - 1][1]);
      else if (ev.type === 'pointerup' && inside) {
        a.tree[d] = { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height };
        sfx.ok();
        if (Object.keys(a.tree).length === 24) { sfx.fanfare(); confetti(['🎄', '⭐', '🎁', '❄️']); say('Wow! Dein Christbaum ist fertig. Frohe Weihnachten!'); }
      } else if (ev.type === 'pointerup') {
        delete a.tree[d];
        sfx.tap();
      }
      save();
      draw();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }
  draw();
};

// ---------------------------------------------------------------- Runde spielen

views.play = async (round) => {
  const my = run;
  app.innerHTML = `
  <div class="game">
    <header class="gbar">
      <button class="back" id="quit" aria-label="Beenden">✕</button>
      <div class="gtitle">${round.icon} ${esc(round.title)}</div>
      <div class="prog">${round.steps.map(() => '<i></i>').join('')}</div>
      <button class="speak" id="speak" aria-label="Nochmal hören">🔊</button>
    </header>
    <div class="gprompt" id="prompt"></div>
    <main class="gmain" id="main"></main>
  </div>`;
  const main = app.querySelector('#main');
  const prompt = app.querySelector('#prompt');
  const dots = [...app.querySelectorAll('.prog i')];
  let repeat = () => {};
  app.querySelector('#quit').onclick = () => go('home');
  app.querySelector('#speak').onclick = () => repeat();
  const ctx = {
    main,
    mistakes: 0,
    setPrompt: (html) => { prompt.innerHTML = html; },
    setRepeat: (fn) => { repeat = fn; },
    say: (t, o) => { if (my === run) say(t, o); },
  };
  // Erst zeichnen lassen, damit die Schreibfläche ihre Größe kennt
  await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 120); });
  for (let i = 0; i < round.steps.length; i++) {
    if (my !== run) return;
    dots.forEach((d, k) => { d.className = k < i ? 'done' : k === i ? 'cur' : ''; });
    main.innerHTML = '';
    prompt.innerHTML = '';
    await round.steps[i](ctx);
    if (my !== run) return;
  }
  round.finish(ctx.mistakes);
  const stars = ctx.mistakes === 0 ? 3 : ctx.mistakes <= 2 ? 2 : 1;
  const before = adventSeason() ? credits() : 0;
  const res = finishRound(round.id.split(':')[0], stars);
  res.door = adventSeason() && credits() > before && readyDoor();
  res.card = takeCard();
  showResult(round, res);
};

function showResult(round, res) {
  run++;
  hush();
  const more = session && session.length;
  const stk = res.sticker !== null ? STICKERS[res.sticker] : null;
  const praise = pick(PRAISE);
  app.innerHTML = `
  <div class="result">
    <div class="res-card">
      <div class="res-dino">🦖</div>
      <h1>${praise}</h1>
      <div class="res-stars">${[0, 1, 2].map((i) => `<span class="${i < res.stars ? 'on' : ''}" style="animation-delay:${0.25 + i * 0.3}s">★</span>`).join('')}</div>
      ${res.goalHit ? `<div class="res-goal">😊 Tagesziel geschafft! +${GOAL_BONUS} ⭐</div>` : ''}
      ${res.door ? '<button class="res-door" id="door">🎄 Ein Türchen im Adventkalender ist frei! 🚪</button>' : ''}
      ${stk ? `<div class="res-stk"><div class="hatch"><span class="h-egg">🥚</span><span class="h-new">${stk[0]}</span></div><b>Neuer Sticker: ${esc(stk[1])}!</b></div>`
    : `<div class="res-egg"><span>🥚</span><span class="eggbar"><i style="width:${Math.min(100, (state.egg / EGG_COST) * 100)}%"></i></span><small>noch ${Math.max(0, EGG_COST - state.egg)} ⭐</small></div>`}
      ${res.card ? `<div class="res-newcard">${cardHTML(res.card, true, 'flip')}<b>Neue Karte: ${esc(res.card.titel)}!</b></div>`
    : ownedCards().length < allCards().length ? `<div class="res-egg small"><span>🃏</span><span class="eggbar kbar"><i style="width:${Math.min(100, ((state.cardPts || 0) / CARD_COST) * 100)}%"></i></span><small>noch ${Math.max(0, CARD_COST - (state.cardPts || 0))} ⭐</small></div>` : ''}
      <div class="res-btns">
        ${stk ? '<button class="btn go wide" id="stick">Einkleben 📒</button>' : ''}
        ${res.card ? '<button class="btn go wide" id="tocards">Ins Album 🃏</button>' : ''}
        ${more ? '<button class="btn go wide" id="next">Weiter ▶</button>' : '<button class="btn go wide" id="home">Fertig 🏠</button>'}
        ${more ? '<button class="btn ghost" id="home">🏠</button>' : '<button class="btn ghost" id="again">Noch eine Runde ↻</button>'}
      </div>
    </div>
  </div>`;
  sfx.star();
  setTimeout(() => {
    if (stk || res.goalHit || res.card) { sfx.fanfare(); confetti(stk ? [stk[0], '⭐', '🎉'] : res.card ? ['🃏', '⭐', '🚲'] : undefined); }
    say([praise, ...(stk ? ['Ein neuer Sticker:', stk[1]] : res.goalHit ? ['Tagesziel geschafft!'] : []),
      ...(res.card ? (res.card.svg ? ['Eine neue Sammelkarte:', res.card.titel] : ['Eine neue Sammelkarte!']) : []), res.door ? 'Du darfst ein Türchen im Adventkalender aufmachen!' : '']);
  }, 900);
  const on = (id, fn) => { const b = app.querySelector('#' + id); if (b) b.onclick = () => { sfx.tap(); fn(); }; };
  on('next', () => start(session.shift(), true));
  on('home', () => go('home'));
  on('stick', () => go('album'));
  on('tocards', () => go('cards'));
  on('door', () => go('advent'));
  on('again', () => { const g = freeGames(); start(pick(g)[1]); });
}

// ---------------------------------------------------------------- Eltern-Bereich

function parseWords(text) {
  return text.split(/[\s,;]+/).map((w) => w.trim()).filter((w) => /^[A-Za-zÄÖÜäöüß-]+$/.test(w) && [...w.replace(/-/g, '')].every(hasGlyph))
    .map((w) => (w.includes('-') ? w : syllabify(w).join('-')));
}

views.parents = () => {
  const s = state.settings;
  const opt = (v, cur, label) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${label}</option>`;
  const nextId = BOOK_ORDER.find((id) => !s.letters.includes(id));
  const days = Object.entries(state.days).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14);
  app.innerHTML = page('Eltern-Bereich', `
  <div class="parents">
    <section><h2>Kinder</h2>
      <p class="hint">Jedes Kind hat eigene Sterne, Sticker, Buchstaben, Lernwörter und Einstellungen. Alles weiter unten gilt für das ausgewählte Kind.</p>
      <div class="plist">${profiles().map((p) => `
        <div class="prow ${p.id === activeId() ? 'cur' : ''}">
          <button class="btn ghost psel" data-id="${p.id}">${esc(p.avatar || '🦖')} ${esc(p.name || 'Kind')}${p.id === activeId() ? ' ✓' : ''}</button>
          <button class="btn ghost pdel" data-id="${p.id}" aria-label="Kind löschen">🗑️</button>
        </div>`).join('')}</div>
      <button class="btn ghost" id="p-newkid">＋ Neues Kind</button>
    </section>

    <section><h2>${esc(state.avatar || '🦖')} ${esc(state.name || 'Kind')}</h2>
      <label>Name <input id="p-name" type="text" maxlength="20" value="${esc(state.name)}"></label>
      <div class="avsel small">${AVATARS.map((a) => `<button class="av ${a === state.avatar ? 'on' : ''}" data-a="${a}">${a}</button>`).join('')}</div>
      <label>Tagesziel (Runden pro Tag) <select id="p-goal">${[2, 3, 4, 5].map((n) => opt(n, s.goal, n)).join('')}</select></label>
    </section>

    <section id="p-sync"></section>

    <section><h2>Gelernte Buchstaben</h2>
      <p class="hint">Neue Buchstaben aus der Schule hier antippen. Silben, Lese- und Detektiv-Wörter passen sich automatisch an.</p>
      <div class="chipsel">${ALPHABET.map((L) => `<button class="lchip ${s.letters.includes(L) ? 'on' : ''}" data-l="${L}">${L}</button>`).join('')}</div>
      <p class="hint">Lautverbindungen: Wörter mit z. B. „eu“ oder „ch“ kommen erst vor, wenn sie hier freigeschaltet sind.</p>
      <div class="chipsel">${GRAPHEMES.map((L) => `<button class="lchip ${s.letters.includes(L) ? 'on' : ''}" data-l="${L}">${forms(L)[0]}</button>`).join('')}</div>
      ${nextId ? `<button class="btn ghost" id="p-next">Als Nächstes im Buch: <b>${forms(nextId).join(' ')}</b> – jetzt freischalten</button>` : ''}
      <p class="hint">Reihenfolge im Buchstabenbuch: ${BOOK_ORDER.map((id) => forms(id)[0]).join(', ')}</p>
    </section>

    <section><h2>Selbst freischalten</h2>
      <p class="hint">${esc(state.name || 'Das Kind')} darf neue Buchstaben selbst freischalten, immer der Reihe nach wie im Buchstabenbuch. Der zuletzt freigeschaltete muss zuerst einmal ohne Fehler geübt sein.</p>
      <label>Neue Buchstaben <select id="p-self">${[[0, 'aus'], [1, '1'], [2, '2'], [3, '3'], [5, '5']].map(([v, l]) => opt(v, s.selfUnlock || 0, l)).join('')}</select>
        pro <select id="p-selfper">${opt('day', s.selfPeriod, 'Tag')}${opt('week', s.selfPeriod, 'Woche')}${opt('month', s.selfPeriod, 'Monat')}</select></label>
      ${(state.unlocks || []).length ? `<p class="hint">Selbst freigeschaltet: ${state.unlocks.map((u) => `${esc(forms(u.id)[0])} (${niceDate(u.d)})`).join(', ')}</p>` : ''}
    </section>

    <section><h2>Adventkalender</h2>
      <label class="chk"><input id="p-adv" type="checkbox" ${s.adventOn !== false ? 'checked' : ''}> Adventkalender zeigen (1. Dezember bis 6. Jänner)</label>
      <label>Runden pro Türchen <select id="p-advn">${[1, 2, 3, 4, 5, 6].map((n) => opt(n, s.adventRounds || 3, n)).join('')}</select></label>
      <p class="hint">Verpasste Türchen lassen sich mit zusätzlichen Runden nachholen. Hinter jedem Türchen steckt ein Weihnachtssticker für den Christbaum.</p>
    </section>

    <section><h2>Lernwörter (Ansagen)</h2>
      <p class="hint">Wörter mit Leerzeichen trennen. Silben werden automatisch getrennt und können mit Bindestrich korrigiert werden (z. B. Wa-le).</p>
      <div id="p-lists">${state.lists.map((l) => `
        <div class="pl" data-id="${l.id}">
          <input class="pl-t" type="text" value="${esc(l.title)}" placeholder="Titel">
          <input class="pl-d" type="date" value="${esc(l.date || '')}">
          <button class="btn ghost pl-x" aria-label="Liste löschen">🗑️</button>
          <input class="pl-w" type="text" value="${esc(l.words.join(' '))}" placeholder="Wörter" autocapitalize="off" autocomplete="off" spellcheck="false">
        </div>`).join('')}</div>
      <button class="btn ghost" id="p-add">＋ Neue Liste</button>
    </section>

    <section><h2>Mathe</h2>
      <label>Zahlenraum bis <select id="p-max">${[5, 6, 8, 10, 20].map((n) => opt(n, s.mathMax, n)).join('')}</select></label>
      <label class="chk"><input id="p-minus" type="checkbox" ${s.minus ? 'checked' : ''}> Minus-Rechnungen üben (im Übungsbuch ab Seite 31)</label>
      <label>Antworten eingeben mit <select id="p-in">${opt('pen', s.mathInput, 'Stift (Handschrift)')}${opt('keys', s.mathInput, 'Tasten')}</select></label>
      <label>Schreibhand <select id="p-hand">${opt('right', s.hand || 'right', 'rechts (Knöpfe links)')}${opt('left', s.hand || 'right', 'links (Knöpfe rechts)')}</select></label>
    </section>

    <section><h2>Stift & Ton</h2>
      <label>Schrift-Prüfung <select id="p-strict">${opt(0, s.strict, 'locker')}${opt(1, s.strict, 'normal')}${opt(2, s.strict, 'genau')}</select></label>
      <label class="chk"><input id="p-pen" type="checkbox" ${s.penOnly ? 'checked' : ''}> Nur der Stift schreibt (Handballen wird ignoriert, sobald ein Stift erkannt wurde)</label>
      <label class="chk"><input id="p-voice" type="checkbox" ${s.voice ? 'checked' : ''}> Sprachausgabe (Anweisungen und Ansage vorlesen)</label>
      <label class="chk"><input id="p-sound" type="checkbox" ${s.sound ? 'checked' : ''}> Töne</label>
      <label>Stimme <select id="p-stimme"><option value="">Stimme vom Tablet</option>${paket() ? opt('eleven', chosenVoice(), `KI-Stimme ${paket().voice.name || ''} (in der App enthalten)`) : ''}${opt('azure', chosenVoice(), 'KI-Stimme von Microsoft (Azure) – empfohlen')}<optgroup label="Offline-Stimmen (einfacher)">${VOICES.map((v) => opt(v.id, chosenVoice(), `${v.name} – ca. ${v.mb} MB`)).join('')}</optgroup></select></label>
      <div id="p-az" class="azbox" ${chosenVoice() === 'azure' ? '' : 'hidden'}>
        <label>KI-Stimme <select id="p-azv">${AZURE_VOICES.map((v) => opt(v.id, azureConf().voice, v.name)).join('')}</select></label>
        <label>Schlüssel <input id="p-azk" type="password" autocomplete="off" placeholder="nur zum Erzeugen nötig" value="${esc(azureConf().key)}"></label>
        <label>Region <input id="p-azr" type="text" autocomplete="off" autocapitalize="off" value="${esc(azureConf().region)}"></label>
        <p class="hint">Mit Schlüssel erzeugt die App alle Silben, Wörter und Ansagen einmal (das Gratis-Kontingent erlaubt nur wenige pro Minute, beim ersten Mal also eine Weile offen lassen) und speichert sie. Neue Lernwörter kommen automatisch dazu, wenn das Gerät online ist. Als Stimm-Paket exportiert, läuft alles auf dem Tablet auch ohne Schlüssel und ohne Internet. Schlüssel: portal.azure.com → Ressource „Speech“ anlegen (Tarif F0 ist gratis) → „Schlüssel und Endpunkt“ → Schlüssel 1 und Region (z. B. westeurope). Der Schlüssel bleibt nur auf diesem Gerät.</p>
        <div class="azbtns"><button class="btn ghost" id="p-azexp">📦 Stimm-Paket exportieren</button><button class="btn ghost" id="p-azimp">📥 Stimm-Paket importieren</button><input id="p-azfile" type="file" accept=".dinostimme,application/octet-stream" hidden></div>
      </div>
      <div id="p-el" class="azbox" ${chosenVoice() === 'eleven' ? '' : 'hidden'}>
        <p class="hint">Diese Stimme kommt fertig mit der App mit (${paket() ? paket().count : 0} Aufnahmen) und braucht weder Schlüssel noch Internet. Nur eigene Lernwörter, die nicht im Paket sind, liest die Stimme vom Tablet. Mit einem ElevenLabs-Schlüssel erzeugt die App diese Wörter einmalig mit derselben Stimme und speichert sie. Der Schlüssel bleibt nur auf diesem Gerät.</p>
        <label>ElevenLabs-Schlüssel <input id="p-elk" type="password" autocomplete="off" placeholder="nur für eigene Lernwörter" value="${esc(elevenConf().key)}"></label>
      </div>
      <p class="hint" id="p-stimmeinfo"></p>
      <p class="hint" id="p-piperinfo" ${VOICES.some((v) => v.id === chosenVoice()) ? '' : 'hidden'}>Die Offline-Stimmen laufen direkt am Tablet. Beim ersten Einschalten werden einmalig ca. ${engineMB} MB plus die Stimme geladen (am besten im WLAN).</p>
      <label>Stimme vom Tablet <select id="p-voicesel"><option value="">automatisch (beste verfügbare)</option>${germanVoices().map((v) => `<option value="${esc(v.name)}" ${v.name === s.voiceName ? 'selected' : ''}>${esc(v.name)}${v.localService ? '' : ' (online)'}</option>`).join('')}</select></label>
      <button class="btn ghost" id="p-test">🔊 Sprachausgabe testen</button>
      <p class="hint">Die Stimme vom Tablet wird verwendet, solange die natürliche Stimme aus ist oder noch lädt. Natürlichere Tablet-Stimmen: Android-Einstellungen → Bedienungshilfen → Sprachausgabe → Zahnrad bei „Google Sprachdienste“ → Sprachdaten installieren → Deutsch, dort eine andere Stimme wählen und laden. Danach hier testen.</p>
      <p class="hint" id="p-voiceinfo">${'speechSynthesis' in window ? '' : 'Dieses Gerät bietet keine Sprachausgabe im Browser. Die Silben-Übung zeigt dann die Silbe an, statt sie vorzulesen.'}</p>
    </section>

    <section><h2>Eigene Stimme</h2>
      <p class="hint">Silben und Wörter selbst einsprechen: Die App spielt dann deine Aufnahme ab statt der Computerstimme. Die Aufnahmen bleiben nur auf diesem Gerät.</p>
      <p id="p-reccount"></p>
      <button class="btn ghost" id="p-rec">🎙️ Aufnehmen …</button>
      <label class="chk"><input id="p-own" type="checkbox" ${s.ownVoice !== false ? 'checked' : ''}> Eigene Aufnahmen verwenden</label>
    </section>

    <section><h2>Ziffern-Erkennung</h2>
      <p class="hint">Wenn die App geschriebene Ziffern falsch liest: Hier schreibt dein Kind jede Ziffer dreimal vor (ca. 2 Minuten). Danach vergleicht die App zuerst mit seiner eigenen Schrift. Zusätzlich merkt sie sich laufend die Schrift aus richtig gelösten Aufgaben.</p>
      <p>${(() => { const k = state.digitInk || {}; const n = (o) => Object.values(o || {}).reduce((a, l) => a + l.length, 0); return `Eingelernt: ${n(k.own)} Proben · aus Aufgaben gemerkt: ${n(k.auto)}`; })()}</p>
      <button class="btn ghost" id="p-inklearn">✍️ Ziffern einlernen</button>
      <button class="btn ghost danger" id="p-inkrm">Schriftproben löschen</button>
    </section>

    <section><h2>Sammelkarten</h2>
      <p class="hint">15 gezeichnete Trick-Karten gehören zur App. Zusätzlich kannst du ein Karten-Paket mit eigenen Fotos laden (Datei .dinokarten, am PC mit tools/cards-build.py erzeugt). Das Paket bleibt nur auf diesem Gerät und wird nicht mitgesichert; welche Karten schon gesammelt sind, steht im Profil.</p>
      <p id="p-cardinfo">${packInfo() ? `Geladen: „${esc(packInfo().name)}“ mit ${packInfo().count} Karten.` : 'Kein Foto-Paket geladen.'} Gesammelt: ${ownedCards().length} von ${allCards().length}.</p>
      <label class="btn ghost filebtn">🃏 Karten-Paket laden<input id="p-cardfile" type="file" accept=".dinokarten,application/octet-stream" hidden></label>
      ${packInfo() ? '<button class="btn ghost danger" id="p-cardrm">Foto-Paket entfernen</button>' : ''}
    </section>

    <section><h2>Fortschritt</h2>
      <p>⭐ ${state.stars} Sterne · 🔥 ${streak()} Tage in Folge · ${state.stickers.length} Sticker</p>
      <table class="days">${days.map(([k, d]) => `<tr><td>${niceDate(k)}</td><td>${d.rounds} Runden</td><td>${d.stars} ⭐</td><td>${d.rounds >= s.goal ? '😊' : ''}</td></tr>`).join('') || '<tr><td>Noch keine Übungen.</td></tr>'}</table>
      <button class="btn ghost danger" id="p-reset">Fortschritt zurücksetzen</button>
    </section>

    <section><h2>App-Version</h2>
      <p id="p-ver">Dino-Lernwelt</p>
      <button class="btn ghost" id="p-upd">🔄 Nach Updates suchen</button>
      <p class="hint" id="p-updinfo">Die App sucht beim Öffnen selbst nach einer neuen Version und zeigt dann auf der Startseite einen Hinweis.</p>
    </section>
  </div>`);
  bindBack();
  const $ = (q) => app.querySelector(q);
  const set = (q, ev, fn) => $(q).addEventListener(ev, (e) => { fn(e.target); save(); });
  set('#p-name', 'change', (t) => { state.name = t.value.trim(); });
  app.querySelectorAll('.parents .av').forEach((b) => { b.onclick = () => { state.avatar = b.dataset.a; save(); views.parents(); }; });
  app.querySelectorAll('.psel').forEach((b) => { b.onclick = () => { switchProfile(b.dataset.id); session = null; views.parents(); }; });
  app.querySelectorAll('.pdel').forEach((b) => {
    b.onclick = () => {
      const p = profiles().find((x) => x.id === b.dataset.id);
      if (!confirm(`„${p.name || 'Kind'}" wirklich löschen? Alle Sterne, Sticker und Lernstände dieses Kindes gehen verloren${syncStatus().on ? ', auch in der Sicherung' : ''}.`)) return;
      deleteProfile(p.id);
      forgetProfile(p.id);
      if (activeId()) views.parents(); else go('home', null, false);
    };
  });
  $('#p-newkid').onclick = () => go('setup', true, false);
  $('#p-inklearn').onclick = () => go('inklearn');
  $('#p-inkrm').onclick = () => { if (confirm('Alle Schriftproben der Ziffern löschen?')) { state.digitInk = { own: {}, auto: {} }; save(); views.parents(); } };
  $('#p-cardfile').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const n = await importCardPack(await file.arrayBuffer());
      alert(`${n} Karten geladen.`);
    } catch (err) { alert('Das hat nicht geklappt: ' + err.message); }
    if (current === 'parents') views.parents();
  };
  if ($('#p-cardrm')) $('#p-cardrm').onclick = async () => {
    if (!confirm('Foto-Paket von diesem Gerät entfernen? Die gesammelten Karten bleiben im Profil gemerkt.')) return;
    await removeCardPack();
    views.parents();
  };
  syncBox($('#p-sync'), (r) => { if (r.changed && current === 'parents') views.parents(); });
  set('#p-goal', 'change', (t) => { s.goal = Number(t.value); });
  set('#p-self', 'change', (t) => { s.selfUnlock = Number(t.value); });
  set('#p-selfper', 'change', (t) => { s.selfPeriod = t.value; });
  set('#p-adv', 'change', (t) => { s.adventOn = t.checked; });
  set('#p-advn', 'change', (t) => { s.adventRounds = Number(t.value); });
  set('#p-max', 'change', (t) => { s.mathMax = Number(t.value); });
  set('#p-in', 'change', (t) => { s.mathInput = t.value; });
  set('#p-hand', 'change', (t) => { s.hand = t.value; });
  set('#p-minus', 'change', (t) => { s.minus = t.checked; });
  if ($('#p-next')) $('#p-next').onclick = () => { s.letters = [...s.letters, nextId]; save(); views.parents(); };
  set('#p-strict', 'change', (t) => { s.strict = Number(t.value); });
  set('#p-pen', 'change', (t) => { s.penOnly = t.checked; });
  set('#p-voice', 'change', (t) => { s.voice = t.checked; });
  set('#p-sound', 'change', (t) => { s.sound = t.checked; });
  set('#p-voicesel', 'change', (t) => { s.voiceName = t.value; refreshVoice(); say('Hallo! So klinge ich. Ansage: Lama.'); });
  const stimmeTxt = () => {
    const el = $('#p-stimmeinfo');
    if (!el) return;
    const i = stimmeInfo();
    const az = i.provider === 'azure' || i.provider === 'eleven';
    const noKey = i.provider === 'eleven' ? !elevenConf().key : !azureConf().key;
    el.textContent = i.status === 'loading' ? `Wird geladen … ${Math.round(i.progress * 100)} %`
      : i.status === 'error' ? `Fehler: ${i.error} – bis dahin spricht die Stimme vom Tablet.`
        : i.status === 'ready' ? (az && i.error ? `⚠️ ${i.error} ` : '')
          + (i.warm.total && i.warm.done < i.warm.total
            ? `${az ? '' : 'Bereit ✓ · '}Silben, Wörter und Ansagen fertig: ${i.warm.done} von ${i.warm.total}${az && noKey ? (i.provider === 'eleven' ? ' – Fehlendes spricht die Tablet-Stimme' : ' – Fehlendes spricht die Tablet-Stimme (Schlüssel eintragen oder vollständiges Paket importieren)') : ''}`
            : 'Bereit ✓ – alles fertig')
          : '';
  };
  stimmeTxt();
  let wasReady = stimmeInfo().status === 'ready';
  if (stimmeOff) stimmeOff();
  stimmeOff = onStimme(() => {
    if (current !== 'parents') { stimmeOff(); stimmeOff = null; return; }
    stimmeTxt();
    const r = stimmeInfo().status === 'ready';
    if (r && !wasReady) testVoice();
    wasReady = r;
  });
  $('#p-stimme').onchange = (e) => {
    wasReady = false;
    $('#p-az').hidden = e.target.value !== 'azure';
    $('#p-el').hidden = e.target.value !== 'eleven';
    $('#p-piperinfo').hidden = !VOICES.some((v) => v.id === e.target.value);
    useStimme(e.target.value);
    stimmeTxt();
  };
  $('#p-azv').onchange = (e) => { wasReady = false; setAzureConf({ voice: e.target.value }); stimmeTxt(); };
  $('#p-azk').onchange = (e) => { wasReady = false; setAzureConf({ key: e.target.value.trim() }); stimmeTxt(); };
  $('#p-azr').onchange = (e) => { wasReady = false; setAzureConf({ region: e.target.value.trim().toLowerCase().replace(/\s+/g, '') }); stimmeTxt(); };
  $('#p-elk').onchange = (e) => { setElevenConf({ key: e.target.value.trim() }); stimmeTxt(); };
  $('#p-azexp').onclick = async () => {
    const blob = await exportPack();
    if (!blob) { $('#p-stimmeinfo').textContent = 'Noch nichts erzeugt – zuerst Schlüssel eintragen und warten, bis Silben und Wörter fertig sind.'; return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Dino-Stimme ${azureConf().voice.split('-')[2].replace('Neural', '')}.dinostimme`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  };
  $('#p-azimp').onclick = () => $('#p-azfile').click();
  $('#p-azfile').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    $('#p-stimmeinfo').textContent = 'Paket wird eingelesen …';
    try {
      const n = await importPack(f);
      views.parents();
      const el = $('#p-stimmeinfo');
      if (el) el.textContent = `Paket eingelesen: ${n} Silben, Wörter und Ansagen.`;
      testVoice();
    } catch (err) {
      $('#p-stimmeinfo').textContent = 'Fehler: ' + (err.message || err);
    }
  };
  const testVoice = () => say(['Hallo! Ich bin der Lern-Dino.', 'Ansage:', W('Lama'), SY(['La', 'ma']), 'Und jetzt Silben:', ...['ru', 'mu', 'la', 'so', 'wi', 'am'].map(S)]);
  $('#p-test').onclick = () => {
    testVoice();
    if (!canSpeak()) $('#p-voiceinfo').textContent = 'Sprachausgabe ist ausgeschaltet oder nicht verfügbar.';
  };
  app.querySelectorAll('.lchip').forEach((b) => {
    b.onclick = () => {
      const L = b.dataset.l;
      s.letters = s.letters.includes(L) ? s.letters.filter((x) => x !== L) : [...s.letters, L];
      b.classList.toggle('on');
      save();
    };
  });
  app.querySelectorAll('.pl').forEach((row) => {
    const l = state.lists.find((x) => x.id === row.dataset.id);
    row.querySelector('.pl-t').onchange = (e) => { l.title = e.target.value.trim() || 'Lernwörter'; save(); };
    row.querySelector('.pl-d').onchange = (e) => { l.date = e.target.value; save(); };
    row.querySelector('.pl-w').onchange = (e) => { l.words = parseWords(e.target.value); e.target.value = l.words.join(' '); save(); };
    row.querySelector('.pl-x').onclick = () => {
      if (!confirm(`Liste „${l.title}" löschen?`)) return;
      state.lists = state.lists.filter((x) => x !== l);
      save();
      views.parents();
    };
  });
  $('#p-add').onclick = () => {
    state.lists.push({ id: 'l' + Date.now().toString(36), title: `${state.lists.length + 1}. Ansage`, date: '', words: [] });
    save();
    views.parents();
  };
  $('#p-rec').onclick = () => go('record');
  set('#p-own', 'change', (t) => { s.ownVoice = t.checked; });
  recReady.then(() => {
    const el = $('#p-reccount');
    if (!el) return;
    const items = recItems();
    el.textContent = `${items.filter((it) => recKeys.has(it.key)).length} von ${items.length} aufgenommen`;
  });
  $('#p-reset').onclick = () => {
    if (!confirm('Wirklich alle Sterne, Sticker und Lernstände löschen?')) return;
    resetProgress();
    views.parents();
  };
  // App-Version und Update
  const updUI = (msg) => {
    const b = $('#p-upd');
    if (!b) return;
    const ready = updateReady();
    b.disabled = false;
    b.textContent = ready ? '🔄 Jetzt aktualisieren' : '🔄 Nach Updates suchen';
    b.classList.toggle('go', ready);
    b.classList.toggle('ghost', !ready);
    if (ready) $('#p-updinfo').textContent = 'Eine neue Version liegt bereit.';
    else if (msg) $('#p-updinfo').textContent = msg;
    appVersion().then((v) => { if ($('#p-ver')) $('#p-ver').textContent = v ? `Dino-Lernwelt, Version ${v}` : 'Dino-Lernwelt'; });
  };
  $('#p-upd').onclick = async () => {
    const b = $('#p-upd');
    if (updateReady()) { b.disabled = true; b.textContent = 'Lädt …'; return applyUpdate(); }
    b.disabled = true;
    b.textContent = 'Suche …';
    const r = await checkForUpdate();
    updUI({
      ready: '',
      loading: 'Eine neue Version wird gerade geladen. Der Knopf zum Aktualisieren erscheint gleich.',
      current: 'Die App ist auf dem neuesten Stand.',
      offline: 'Keine Verbindung zum Internet. Bitte später noch einmal versuchen.',
      off: 'Updates gibt es nur in der installierten App bzw. über die Internet-Adresse.',
    }[r]);
  };
  leave = onUpdateChange(() => updUI());
  updUI();
};

// ---------------------------------------------------------------- Start

document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input')) e.preventDefault(); });
// (lokal beim Entwickeln kein Service Worker, damit Änderungen sofort sichtbar sind)
// (zum Testen lokal: Seite mit ?sw aufrufen)
if (location.protocol === 'https:' || new URLSearchParams(location.search).has('sw')) initUpdates();
initSync();
onCards(() => { if (current === 'home' || current === 'cards') views[current](); });
initCards();
// Kommt ein neuerer Stand vom anderen Gerät, die Start- oder Auswahlseite neu zeichnen (nicht mitten in einer Runde)
onSync(({ changed }) => {
  if (changed && ['home', 'who'].includes(current)) go(activeId() && (current === 'home' || profiles().length > 1) ? current : 'home', null, false);
});
history.replaceState({ view: 'home' }, '', '#home');
go(profiles().length > 1 ? 'who' : 'home', null, false);
