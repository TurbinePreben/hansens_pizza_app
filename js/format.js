/* Danske formater. Ingen DOM. */

const UGEDAGE = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const MAANEDER = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];

/** 6.5 → "6,5", 228 → "228". Antal decimaler bestemmes af afrundingstrinnet. */
export function tal(x, trin = 1) {
  const dec = trin >= 1 ? 0 : Math.max(0, -Math.floor(Math.log10(trin) + 1e-9));
  const fixed = Number(x).toFixed(dec);
  // Fjern ",0" for pæne heltal (7,0 → 7), men behold 6,5
  const n = Number(fixed);
  const s = Number.isInteger(n) ? String(n) : fixed;
  return s.replace('.', ',').replace('-', '−');
}

/** Gram: "6,5 g" */
export function gram(x, trin = 1) {
  return `${tal(x, trin)} g`;
}

/** Procent med passende præcision: 100 %, 70 %, 2,5 %, 2,15 % */
export function procent(p) {
  let s;
  if (p >= 10) s = tal(Math.round(p), 1);
  else if (p >= 1) s = tal(Math.round(p * 100) / 100, 0.01);
  else s = tal(Math.round(p * 100) / 100, 0.01);
  return `${s} %`;
}

/** 13.30 */
export function klokken(d) {
  return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
}

function dagStart(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "i dag", "i morgen", "i overmorgen", "lørdag 13. december" */
export function dag(d, nu = new Date()) {
  const diff = Math.round((dagStart(d) - dagStart(nu)) / 86400000);
  if (diff === 0) return 'i dag';
  if (diff === 1) return 'i morgen';
  if (diff === 2) return 'i overmorgen';
  if (diff === -1) return 'i går';
  return `${UGEDAGE[d.getDay()]} ${d.getDate()}. ${MAANEDER[d.getMonth()]}`;
}

/** "i morgen kl. 12.30" */
export function dagOgKlokken(d, nu = new Date()) {
  return `${dag(d, nu)} kl. ${klokken(d)}`;
}

export function ugedag(d) {
  return UGEDAGE[d.getDay()];
}

/** Varighed: 100 → "1 t 40 min", 60 → "1 time", 1440 → "24 timer", 45 → "45 min" */
export function varighed(minutter) {
  const m = Math.round(minutter);
  const t = Math.floor(m / 60);
  const r = m % 60;
  if (t === 0) return `${r} min`;
  if (r === 0) return t === 1 ? '1 time' : `${t} timer`;
  return `${t} t ${r} min`;
}

/** Timer fra slider: 3 → "3 timer", 2.25 → "2 t 15 min" */
export function timer(h) {
  return varighed(h * 60);
}
