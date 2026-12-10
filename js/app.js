import { visForside } from './ui/home.js';
import { visOpskrift } from './ui/recipe.js';

const main = document.getElementById('main');
const tilbage = document.getElementById('back');
let data = null;
let ryd = null;

async function hentData() {
  const svar = await fetch('data/recipes.json', { cache: 'no-cache' });
  if (!svar.ok) throw new Error(`HTTP ${svar.status}`);
  return svar.json();
}

function rute() {
  if (ryd) { ryd(); ryd = null; }
  const m = /^#\/opskrift\/([^/?#]+)/.exec(location.hash);
  const opskrift = m && data.opskrifter.find((o) => o.id === decodeURIComponent(m[1]));
  tilbage.hidden = !opskrift;
  if (opskrift) {
    ryd = visOpskrift(main, opskrift);
  } else {
    // Kun én opskrift endnu? Forsiden vises stadig, så flere kan komme til.
    visForside(main, data);
  }
  window.scrollTo(0, 0);
  if (m) main.focus({ preventScroll: true });
}

async function start() {
  try {
    data = await hentData();
  } catch (e) {
    main.innerHTML = `<p class="loading">Kunne ikke hente opskrifterne. Tjek forbindelsen og prøv igen.</p>`;
    console.error(e);
    return;
  }
  window.addEventListener('hashchange', rute);
  rute();
}

start();

// Service worker. Lokalt (localhost) er den slået fra, så ændringer ses med det samme –
// tilføj ?sw=1 til adressen for at teste offline lokalt.
const lokal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const swTvunget = new URLSearchParams(location.search).has('sw');
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  if (lokal && !swTvunget) {
    navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker:', e));
    });
  }
}
