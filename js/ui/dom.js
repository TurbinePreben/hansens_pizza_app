/* Små DOM-hjælpere + ikoner + tal-animation. */
import { tal } from '../format.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const reduceretBevaegelse = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Tæl et tal blødt op/ned. Teksten formateres med dansk decimalkomma. */
export function taelTil(el, til, trin = 1) {
  const fra = el._vaerdi ?? til;
  el._vaerdi = til;
  cancelAnimationFrame(el._raf);
  if (fra === til || reduceretBevaegelse()) {
    el.textContent = tal(til, trin);
    return;
  }
  const varighed = 420;
  const t0 = performance.now();
  const step = (nu) => {
    const p = Math.min(1, (nu - t0) / varighed);
    const e = 1 - Math.pow(1 - p, 3);
    const v = fra + (til - fra) * e;
    el.textContent = tal(p < 1 ? Math.round(v / trin) * trin : til, trin);
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

/** Opdater slider-fyld (--p) så sporet farves til venstre for knoppen. */
export function sliderFyld(input) {
  const min = Number(input.min), max = Number(input.max), v = Number(input.value);
  input.style.setProperty('--p', `${((v - min) / (max - min)) * 100}%`);
}

export const ikon = {
  pizza: `<svg viewBox="96 100 320 340" aria-hidden="true"><path d="M256 430 L105.8 147.5 A320 320 0 0 1 406.2 147.5 Z" fill="#E8B46A"/><path d="M256 430 L124.5 182.8 A280 280 0 0 1 387.5 182.8 Z" fill="#FBE3A1"/><circle cx="230" cy="230" r="30" fill="#C8412B"/><circle cx="300" cy="275" r="26" fill="#C8412B"/><circle cx="250" cy="335" r="22" fill="#C8412B"/><ellipse cx="320" cy="205" rx="20" ry="9" transform="rotate(-20.1 320 205)" fill="#4F7A4A"/><ellipse cx="223" cy="287" rx="19" ry="8" transform="rotate(25.8 223 287)" fill="#4F7A4A"/></svg>`,
  ur: `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  check: `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="currentColor" opacity=".15"/><path d="M6 10.5l2.5 2.5L14 7.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  advarsel: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5l8 14H2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="10" cy="14.6" r="1" fill="currentColor"/></svg>`,
  pil: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  kalender: `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="4" width="15" height="13.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M2.5 8h15M6.5 2.5v3M13.5 2.5v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  klokke: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 14V9a5 5 0 0110 0v5l1.5 1.5h-13z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8.5 17.5h3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
};
