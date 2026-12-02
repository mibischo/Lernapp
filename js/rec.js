// Eigene Sprachaufnahmen (z. B. von Mama oder Papa) für Silben und Wörter.
// Sie liegen nur lokal am Gerät in der IndexedDB und werden nirgendwohin übertragen.

const DB = 'lernwelt-rec';
const STORE = 'rec';
let dbp = null;

function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}

function tx(mode, fn) {
  return db().then((d) => new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const rq = fn(t.objectStore(STORE));
    t.oncomplete = () => res(rq.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}

/** Schlüssel aller vorhandenen Aufnahmen (wird beim Start geladen). */
export const recKeys = new Set();
export const recReady = tx('readonly', (s) => s.getAllKeys())
  .then((keys) => keys.forEach((k) => recKeys.add(k)))
  .catch(() => {});

export const getRec = (key) => tx('readonly', (s) => s.get(key)).catch(() => null);
export const putRec = (key, blob) => tx('readwrite', (s) => s.put(blob, key)).then(() => { recKeys.add(key); });
export const delRec = (key) => tx('readwrite', (s) => s.delete(key)).then(() => { recKeys.delete(key); });

export const sylKey = (syl) => 's:' + syl.toLowerCase();
export const wordKey = (word) => 'w:' + word.toLowerCase();
