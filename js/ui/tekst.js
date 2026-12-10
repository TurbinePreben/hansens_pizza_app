import { gram, varighed } from '../format.js';

/** Værdier til {pladsholdere} i trin-teksterne i recipes.json. */
export function pladsholdere(res) {
  const ind = res.indstillinger;
  const ph = {
    mel: gram(res.mel),
    gaer: ind.gaerType === 'torgaer' ? `${gram(res.gaer.torgaer, 0.1)} tørgær` : `${gram(res.gaer.frisk, 0.5)} frisk gær`,
    haevetid: varighed(res.faser.find((f) => f.id === 'stram2')?.minutter ?? 0),
    koeletid: varighed(res.faser.find((f) => f.id === 'koel')?.minutter ?? 0),
  };
  for (const ing of res.ingredienser) if (!(ing.id in ph)) ph[ing.id] = gram(ing.gram, ing.afrunding);
  return ph;
}

export function udfyld(tekst, ph) {
  return String(tekst).replace(/\{(\w+)\}/g, (_, k) => ph[k] ?? '');
}
