/* Screen Wake Lock: hold skærmen tændt, og genaktivér når fanen bliver synlig igen. */

let lock = null;
let oensket = false;

export const understoettet = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

async function anmod() {
  if (!understoettet || !oensket || document.visibilityState !== 'visible') return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
  } catch {
    lock = null; // fx lavt batteri – ignorer stille
  }
}

if (understoettet) {
  document.addEventListener('visibilitychange', () => {
    if (oensket && document.visibilityState === 'visible' && !lock) anmod();
  });
}

export async function saetHoldTaendt(til) {
  oensket = !!til;
  if (oensket) await anmod();
  else if (lock) {
    try { await lock.release(); } catch { /* ignorer */ }
    lock = null;
  }
}
