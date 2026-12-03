// Update-Prüfung: meldet eine neue App-Version mit einem Hinweis und einem Knopf zum Aktualisieren.
// Die neue Version wird im Hintergrund fertig geladen und wartet, bis der Knopf gedrückt wird.

let reg = null;
let lastCheck = 0;
let bar = null;
let applying = false;
const listeners = new Set();

export const supported = 'serviceWorker' in navigator;
/** true, sobald eine neue Version fertig geladen ist und nur noch aktiviert werden muss */
export const updateReady = () => !!(reg && reg.waiting && navigator.serviceWorker.controller);
export const onUpdateChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

function showBar() {
  listeners.forEach((fn) => fn());
  if (bar) return;
  bar = document.createElement('div');
  bar.id = 'upd';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<span class="upd-t">🎁 Neue Version der Lernwelt ist da!</span>
    <button class="btn go upd-go">🔄 Aktualisieren</button>
    <button class="upd-x" aria-label="Später">✕</button>`;
  bar.querySelector('.upd-go').onclick = (e) => { e.target.disabled = true; e.target.textContent = 'Lädt …'; applyUpdate(); };
  bar.querySelector('.upd-x').onclick = () => { bar.remove(); bar = null; };
  document.body.appendChild(bar);
}

/** Neue Version aktivieren; die Seite lädt danach von selbst neu. */
export function applyUpdate() {
  applying = true;
  if (reg && reg.waiting) reg.waiting.postMessage('skip');
  else location.reload();
}

function watch(worker) {
  if (!worker) return;
  const look = () => { if (worker.state === 'installed' && navigator.serviceWorker.controller) showBar(); };
  worker.addEventListener('statechange', look);
  look();
}

/**
 * Jetzt nach einer neuen Version suchen.
 * -> 'ready' (liegt bereit), 'loading' (wird gerade geladen), 'current' (alles aktuell),
 *    'offline' (Server nicht erreichbar), 'off' (hier nicht verfügbar)
 */
export async function checkForUpdate() {
  if (!reg) return 'off';
  lastCheck = Date.now();
  try { await reg.update(); } catch (e) { return 'offline'; }
  if (updateReady()) return 'ready';
  if (reg.installing) return 'loading';
  return 'current';
}

/** Nummer der laufenden Version (aus dem Namen des Offline-Speichers), '' wenn unbekannt */
export async function appVersion() {
  if (!('caches' in window)) return '';
  const nums = (await caches.keys()).map((k) => /^lernwelt-v(\d+)$/.exec(k)).filter(Boolean).map((m) => Number(m[1])).sort((a, b) => a - b);
  if (!nums.length) return '';
  // wartet schon eine neue Version, gibt es zwei Speicher: der ältere gehört zur laufenden App
  return String(updateReady() ? nums[0] : nums[nums.length - 1]);
}

export async function initUpdates() {
  if (!supported) return;
  const sw = navigator.serviceWorker;
  const hadController = !!sw.controller; // beim allerersten Start nicht neu laden
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
    if ((!hadController && !applying) || reloading) return;
    reloading = true;
    location.reload();
  });
  try {
    reg = await sw.register('sw.js', { updateViaCache: 'none' });
  } catch (e) { return; }
  lastCheck = Date.now();
  if (updateReady()) showBar();
  watch(reg.installing);
  reg.addEventListener('updatefound', () => watch(reg.installing));
  // Die App bleibt am Tablet oft tagelang offen: beim Zurückkommen und stündlich nachsehen
  const again = () => { if (document.visibilityState === 'visible' && Date.now() - lastCheck > 10 * 60 * 1000) checkForUpdate(); };
  document.addEventListener('visibilitychange', again);
  setInterval(again, 60 * 60 * 1000);
}
