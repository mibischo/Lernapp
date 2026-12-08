// Sicherung: Jedes Profil liegt verschlüsselt (AES-GCM) als eigene Datei in einem geheimen GitHub-Gist.
// Der Schlüssel entsteht aus dem Eltern-Passwort (PBKDF2); bei GitHub liegt nur unlesbarer Text.
// Dasselbe Gist auf mehreren Geräten hält die Profile auf demselben Stand.
import { profiles, readProfile, importProfile, deleteProfile, onSave } from './store.js';

const CFG = 'lernwelt.sync';
const API = 'https://api.github.com';
const META_FILE = 'lernwelt-meta.json';
const pfile = (id) => `profil-${id}.json`;
const ITER = 200000;

// cfg: { token, gistId, key (AES-Schlüssel, base64), base: {id: mod beim letzten Abgleich}, dead: [hier gelöschte Profile], last, error }
let cfg = null;
try { cfg = JSON.parse(localStorage.getItem(CFG) || 'null'); } catch { cfg = null; }
const saveCfg = () => { try { if (cfg) localStorage.setItem(CFG, JSON.stringify(cfg)); else localStorage.removeItem(CFG); } catch { /* egal */ } };

const listeners = new Set();
/** fn({changed}) nach jedem Abgleich; changed = Profile auf diesem Gerät wurden aktualisiert */
export const onSync = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const notify = (info = {}) => listeners.forEach((fn) => fn(info));

export const syncStatus = () => ({ on: !!cfg, last: cfg ? cfg.last || 0 : 0, error: cfg ? cfg.error || '' : '' });

// ---------------------------------------------------------------- Verschlüsselung

const b64 = (buf) => {
  const a = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));

async function deriveKey(pass, salt) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, raw, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  return b64(await crypto.subtle.exportKey('raw', key));
}
const importKey = (k) => crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);

async function encrypt(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
  return { iv: b64(iv), data: b64(data) };
}
async function decrypt(key, env) {
  const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.data));
  return JSON.parse(new TextDecoder().decode(buf));
}

// ---------------------------------------------------------------- GitHub

function fail(code, msg) { const e = new Error(msg || code); e.code = code; return e; }

async function api(token, path, opts = {}) {
  let res;
  try {
    res = await fetch(API + path, {
      ...opts,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
    });
  } catch { throw fail('offline'); }
  if (res.status === 401) throw fail('auth');
  if (res.status === 404) throw fail('gone');
  if (res.status === 403 || res.status === 429) throw fail('denied');
  if (!res.ok) throw fail('server', 'HTTP ' + res.status);
  return res.json();
}

async function content(file) {
  if (!file.truncated) return file.content;
  try { return await (await fetch(file.raw_url, { cache: 'no-store' })).text(); } catch { throw fail('offline'); }
}

// ---------------------------------------------------------------- Zusammenführen

/** Beide Geräte haben seit dem letzten Abgleich geübt: nichts Erreichtes geht verloren, Einstellungen kommen vom neueren Stand. */
export function merge(a, b) {
  const [neu, alt] = a.mod >= b.mod ? [a, b] : [b, a];
  const items = { ...alt.items };
  for (const [k, v] of Object.entries(neu.items || {})) {
    const o = items[k];
    items[k] = !o ? v : { lvl: Math.max(o.lvl, v.lvl), n: Math.max(o.n, v.n), last: Math.max(o.last, v.last) };
  }
  const days = { ...alt.days };
  for (const [k, v] of Object.entries(neu.days || {})) {
    const o = days[k];
    days[k] = !o ? v : { rounds: Math.max(o.rounds, v.rounds), stars: Math.max(o.stars, v.stars) };
  }
  const played = { ...alt.played };
  for (const [k, v] of Object.entries(neu.played || {})) played[k] = Math.max(played[k] || 0, v);
  const more = neu.stickers.length >= alt.stickers.length ? neu : alt;
  const placed = {};
  for (const [k, v] of Object.entries({ ...alt.placed, ...neu.placed })) if (Number(k) < more.stickers.length) placed[k] = v;
  // Adventkalender: offene Türchen von beiden Geräten behalten
  let advent = neu.advent || alt.advent || null;
  if (neu.advent && alt.advent && neu.advent.y === alt.advent.y) {
    advent = { y: neu.advent.y, open: { ...alt.advent.open, ...neu.advent.open }, tree: { ...alt.advent.tree, ...neu.advent.tree } };
  }
  const unlocks = [...(alt.unlocks || [])];
  for (const u of neu.unlocks || []) if (!unlocks.some((x) => x.id === u.id)) unlocks.push(u);
  const cards = [...new Set([...(alt.cards || []), ...(neu.cards || [])])];
  return {
    ...neu, items, days, played, placed, advent, unlocks, cards,
    cardPts: Math.max(neu.cardPts || 0, alt.cardPts || 0),
    stars: Math.max(neu.stars, alt.stars),
    stickers: more.stickers,
    egg: neu.stickers.length === alt.stickers.length ? Math.max(neu.egg, alt.egg) : more.egg,
  };
}

// ---------------------------------------------------------------- Abgleich

async function pack(key, prof) {
  const copy = { ...prof, settings: { ...prof.settings } };
  delete copy.settings.voiceName; // die gewählte Stimme gehört zum Gerät
  return { content: JSON.stringify({ v: 1, mod: prof.mod, ...(await encrypt(key, copy)) }) };
}

async function doSync() {
  let changed = false;
  try {
    const key = await importKey(cfg.key);
    const gist = await api(cfg.token, '/gists/' + cfg.gistId);
    const files = gist.files || {};
    if (!files[META_FILE]) throw fail('gone');
    const metaRemote = JSON.parse(await content(files[META_FILE]));
    const deleted = new Set(metaRemote.deleted || []);
    const patch = {};
    let metaChanged = false;
    const dead = cfg.dead || [];
    for (const id of dead) {
      if (!deleted.has(id)) { deleted.add(id); metaChanged = true; }
      if (files[pfile(id)]) patch[pfile(id)] = null;
    }
    const remote = {};
    for (const [name, f] of Object.entries(files)) {
      const m = /^profil-(.+)\.json$/.exec(name);
      if (m && !deleted.has(m[1])) remote[m[1]] = f;
    }
    // auf einem anderen Gerät gelöscht
    for (const p of profiles()) if (deleted.has(p.id)) { deleteProfile(p.id); changed = true; }

    const base = {};
    for (const p of profiles()) {
      const mine = readProfile(p.id);
      if (!mine) continue;
      const rf = remote[p.id];
      delete remote[p.id];
      if (!rf) { patch[pfile(p.id)] = await pack(key, mine); base[p.id] = mine.mod; continue; }
      const env = JSON.parse(await content(rf));
      const b = (cfg.base || {})[p.id] || 0;
      if (env.mod === mine.mod) { base[p.id] = mine.mod; continue; }
      if (mine.mod === b) { // nur am anderen Gerät geändert
        importProfile(await decrypt(key, env));
        base[p.id] = env.mod;
        changed = true;
      } else if (env.mod === b) { // nur hier geändert
        patch[pfile(p.id)] = await pack(key, mine);
        base[p.id] = mine.mod;
      } else { // an beiden Geräten geändert
        const both = merge(mine, await decrypt(key, env));
        both.mod = Date.now();
        importProfile(both);
        patch[pfile(p.id)] = await pack(key, both);
        base[p.id] = both.mod;
        changed = true;
      }
    }
    // Profile, die es nur in der Sicherung gibt
    for (const [id, rf] of Object.entries(remote)) {
      const env = JSON.parse(await content(rf));
      const prof = await decrypt(key, env);
      if (prof.id !== id) continue;
      importProfile(prof);
      base[id] = env.mod;
      changed = true;
    }
    if (metaChanged) patch[META_FILE] = { content: JSON.stringify({ ...metaRemote, deleted: [...deleted] }) };
    if (Object.keys(patch).length) await api(cfg.token, '/gists/' + cfg.gistId, { method: 'PATCH', body: JSON.stringify({ files: patch }) });
    if (!cfg) return { ok: false, error: 'off' };
    cfg.base = base;
    cfg.dead = (cfg.dead || []).filter((id) => !dead.includes(id));
    cfg.last = Date.now();
    cfg.error = '';
    saveCfg();
    notify({ changed });
    return { ok: true, changed };
  } catch (e) {
    const code = e.code || (e.name === 'OperationError' ? 'pass' : 'server');
    if (cfg) { cfg.error = code; saveCfg(); }
    notify({ changed });
    return { ok: false, error: code };
  }
}

let running = null;
let again = false;
/** Jetzt abgleichen. -> {ok, changed} oder {ok: false, error: 'offline' | 'auth' | 'gone' | 'denied' | 'pass' | 'server' | 'off'} */
export function syncNow() {
  if (!cfg) return Promise.resolve({ ok: false, error: 'off' });
  clearTimeout(timer);
  timer = 0;
  if (running) { again = true; return running; }
  running = doSync().finally(() => {
    running = null;
    if (again) { again = false; syncSoon(1000); }
  });
  return running;
}

let timer = 0;
let due = 0;
function syncSoon(ms) {
  if (!cfg) return;
  const at = Date.now() + ms;
  if (timer && due <= at) return;
  clearTimeout(timer);
  due = at;
  timer = setTimeout(() => { timer = 0; syncNow(); }, ms);
}

/** Ein Profil wurde hier gelöscht: auch aus der Sicherung entfernen. */
export function forgetProfile(id) {
  if (!cfg) return;
  cfg.dead = [...(cfg.dead || []), id];
  saveCfg();
  syncSoon(500);
}

/**
 * Sicherung einrichten: sucht im GitHub-Konto nach einer bestehenden Sicherung, sonst wird eine neue angelegt.
 * -> {found} ; wirft Fehler mit code 'auth' | 'offline' | 'pass' | 'denied' | 'server'
 */
export async function connect(token, pass) {
  token = token.trim();
  let found = null;
  for (let page = 1; page <= 5 && !found; page++) {
    const list = await api(token, `/gists?per_page=100&page=${page}`);
    found = list.find((g) => g.files && g.files[META_FILE]) || null;
    if (list.length < 100) break;
  }
  let key;
  let gistId;
  if (found) {
    const gist = await api(token, '/gists/' + found.id);
    const meta = JSON.parse(await content(gist.files[META_FILE]));
    key = await deriveKey(pass, unb64(meta.salt));
    try { await decrypt(await importKey(key), meta.check); } catch { throw fail('pass'); }
    gistId = found.id;
  } else {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    key = await deriveKey(pass, salt);
    const meta = { app: 'dino-lernwelt', v: 1, salt: b64(salt), check: await encrypt(await importKey(key), 'ok'), deleted: [] };
    const gist = await api(token, '/gists', {
      method: 'POST',
      body: JSON.stringify({ description: 'Dino-Lernwelt Sicherung (verschlüsselt)', public: false, files: { [META_FILE]: { content: JSON.stringify(meta) } } }),
    });
    gistId = gist.id;
  }
  cfg = { token, gistId, key, base: {}, dead: [], last: 0, error: '' };
  saveCfg();
  const r = await syncNow();
  return { found: !!found, ...r };
}

/** Sicherung auf diesem Gerät abschalten (die Daten im Gist bleiben erhalten). */
export function disconnect() {
  clearTimeout(timer);
  timer = 0;
  cfg = null;
  saveCfg();
  notify({});
}

export function initSync() {
  // nach jeder Runde bald sichern, nach anderen Änderungen (Einstellungen, einzelne Wörter) gesammelt
  onSave((id, reason) => syncSoon(reason === 'round' || reason === 'new' ? 1500 : 20000));
  let seen = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (!cfg) return;
    if (document.visibilityState === 'hidden') { if (timer) syncNow(); return; }
    if (Date.now() - seen > 5 * 60 * 1000) syncNow(); // nach einer Pause: Stand vom anderen Gerät holen
    seen = Date.now();
  });
  if (cfg) syncNow();
}
