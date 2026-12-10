/*
 * calc.js – al beregning for Hansens Pizza App.
 * Rent modul: ingen DOM, ingen storage. Kan testes med `node --test`.
 *
 * ─────────────────────────────────────────────────────────────────────────
 *  GÆRMODELLEN – juster her, når der er bagt mere
 * ─────────────────────────────────────────────────────────────────────────
 *  Ankeret (fra data/recipes.json → reference):
 *      325 g mel + 3 timer ved 21 °C = præcis 7 g frisk gær.
 *
 *  effektiveTimer = Σ (timer i fasen × relativ gæringshastighed ved fasens temperatur)
 *  gær            = ankerGær × (mel / ankerMel) × (ankerEffektiveTimer / effektiveTimer)
 *
 *  ankerEffektiveTimer = 3 t × hastighed(21 °C) = 3,0
 *
 *  Fasetemperaturer (feltet "temperatur" på hver fase i recipes.json):
 *    "koekken"    – køkkentemperaturen
 *    "koeleskab"  – køleskabstemperaturen, men de første `nedkoelingTimer` timer
 *                   regnes ved middelværdien af køkken og køleskab, fordi dejen
 *                   ikke er kold med det samme
 *    "opvarmning" – dej, der lige er taget ud af køleskabet og varmes op:
 *                   regnes ved middelværdien af køkken og køleskab
 *    "ovn"        – tæller ikke med (bagning)
 */

/** Relativ gæringshastighed (21 °C = 1,0). Lineær interpolation imellem punkterne,
 *  og fastholdt på endepunkterne uden for tabellen. */
export const GAERINGSHASTIGHED = [
  [4, 0.10],
  [5, 0.12],
  [17, 0.65],
  [19, 0.82],
  [21, 1.0],
  [23, 1.2],
  [25, 1.45],
  [27, 1.75],
];

/** Grænser for gær i procent af melvægten (frisk gær). Under/over sættes til grænsen
 *  og der vises en advarsel. 0,25 % ≈ 0,8 g / 325 g mel, 4 % ≈ 13 g / 325 g mel. */
export const GAER_MIN_PROCENT = 0.25;
export const GAER_MAX_PROCENT = 4.0;

/** Tørgær = frisk gær ÷ TORGAER_FAKTOR (dansk tommelfingerregel: dobbelt så meget frisk som tør) */
export const TORGAER_FAKTOR = 2;

export const ADVARSEL_UDENFOR = 'Uden for det afprøvede område – hold ekstra øje med dejen.';

// ─────────────────────────────────────────────────────────────────────────

/** Relativ gæringshastighed ved en temperatur (°C). */
export function hastighed(temp) {
  const t = GAERINGSHASTIGHED;
  if (temp <= t[0][0]) return t[0][1];
  if (temp >= t[t.length - 1][0]) return t[t.length - 1][1];
  for (let i = 1; i < t.length; i++) {
    const [t1, r1] = t[i];
    if (temp <= t1) {
      const [t0, r0] = t[i - 1];
      return r0 + ((temp - t0) / (t1 - t0)) * (r1 - r0);
    }
  }
  return 1;
}

/** Afrund til nærmeste `trin` (1, 0,5, 0,1 …) uden floating point-fejl (227,4999… → 228). */
export function afrund(x, trin = 1) {
  const n = Math.round(Number((x / trin).toFixed(6)));
  const decimals = Math.max(0, -Math.floor(Math.log10(trin) + 1e-9));
  return Number((n * trin).toFixed(decimals));
}

/** Areal i cm² for en form. */
export function areal(form) {
  if (!form) return 0;
  if (form.type === 'rund') return Math.PI * (form.diameter / 2) ** 2;
  return form.bredde * form.laengde;
}

/** Find den konkrete form ud fra indstillingerne (preset eller egen størrelse). */
export function loesForm(opskrift, form) {
  if (!form || form.type === 'preset') {
    const id = form?.id;
    return (
      opskrift.formPresets.find((p) => p.id === id) ||
      opskrift.formPresets.find((p) => p.standard) ||
      opskrift.formPresets[0]
    );
  }
  return form;
}

/** Standardindstillinger for en opskrift. */
export function standardIndstillinger(opskrift) {
  const s = opskrift.indstillinger;
  const preset = opskrift.formPresets.find((p) => p.standard) || opskrift.formPresets[0];
  return {
    form: { type: 'preset', id: preset.id },
    flow: 'bord',
    bordTimer: s.bordTimer.standard,
    koeleTimer: s.koeleTimer.standard,
    koekkenTemp: s.koekkenTemp.standard,
    koeleskabTemp: s.koeleskabTemp.standard,
    gaerType: 'frisk',
    hydrering: s.hydrering.standard,
  };
}

/** Faserne for det valgte flow, med konkrete minutter. Rækkefølgen bevares. */
export function faser(opskrift, ind) {
  const flow = opskrift.flows[ind.flow];
  if (!flow) throw new Error(`Ukendt flow: ${ind.flow}`);
  const faste = flow.faser
    .filter((f) => !f.strakbar && f.temperatur !== 'ovn')
    .reduce((sum, f) => sum + f.minutter, 0);

  return flow.faser.map((f) => {
    let minutter = f.minutter;
    if (f.strakbar === 'rest') {
      // Samlet tid (fra sammenrøring til ovn) minus de faste faser
      minutter = Math.max(10, Math.round(ind[flow.tidIndstilling] * 60 - faste));
    } else if (f.strakbar === 'indstilling') {
      minutter = Math.round(ind[flow.tidIndstilling] * 60);
    }
    return { ...f, minutter };
  });
}

/** Effektive gæringstimer for en liste af faser. */
export function effektiveTimer(faseListe, ind) {
  const kT = ind.koekkenTemp;
  const fT = ind.koeleskabTemp;
  const midt = (kT + fT) / 2;
  let sum = 0;
  for (const f of faseListe) {
    const h = f.minutter / 60;
    switch (f.temperatur) {
      case 'koekken':
        sum += h * hastighed(kT);
        break;
      case 'koeleskab': {
        const ned = Math.min(h, f.nedkoelingTimer || 0);
        sum += ned * hastighed(midt) + (h - ned) * hastighed(fT);
        break;
      }
      case 'opvarmning':
        sum += h * hastighed(midt);
        break;
      default:
        break; // "ovn" og ukendt tæller ikke
    }
  }
  return sum;
}

/** Melmængde (g, uafrundet) og skaleringsfaktor for den valgte form. */
export function melOgFaktor(opskrift, ind) {
  const ref = opskrift.reference;
  const form = loesForm(opskrift, ind.form);
  const a = areal(form);
  const faktor = a / areal(ref.form);
  return { mel: ref.mel * faktor, faktor, areal: a, form };
}

/** Frisk gær (g, uafrundet) + om den er klemt til en grænse. */
export function gaerMaengde(opskrift, ind, mel, effTimer) {
  const ref = opskrift.reference;
  const ankerEff = ref.timer * hastighed(ref.temperatur);
  let gaer = ref.friskGaer * (mel / ref.mel) * (ankerEff / effTimer);
  const min = (mel * GAER_MIN_PROCENT) / 100;
  const max = (mel * GAER_MAX_PROCENT) / 100;
  let klemt = null;
  if (gaer < min) { gaer = min; klemt = 'min'; }
  if (gaer > max) { gaer = max; klemt = 'max'; }
  return { gaer, klemt };
}

function iInterval(v, [lo, hi]) {
  return v >= lo - 1e-9 && v <= hi + 1e-9;
}

/** Er indstillingerne inden for det afprøvede område? */
export function erAfproevet(opskrift, ind) {
  const a = opskrift.afproevet?.[ind.flow];
  if (!a) return true;
  const flow = opskrift.flows[ind.flow];
  if (a.timer && !iInterval(ind[flow.tidIndstilling], a.timer)) return false;
  if (a.koekkenTemp && !iInterval(ind.koekkenTemp, a.koekkenTemp)) return false;
  if (a.koeleskabTemp && !iInterval(ind.koeleskabTemp, a.koeleskabTemp)) return false;
  return true;
}

/**
 * Hovedfunktionen: beregn hele opskriften ud fra indstillingerne.
 * Returnerer mængder (afrundede), bagerprocenter, faser og advarsler.
 */
export function beregn(opskrift, indstillinger) {
  const ind = { ...standardIndstillinger(opskrift), ...indstillinger };
  const { mel, faktor, areal: a, form } = melOgFaktor(opskrift, ind);
  const faseListe = faser(opskrift, ind);
  const eff = effektiveTimer(faseListe, ind);
  const { gaer, klemt } = gaerMaengde(opskrift, ind, mel, eff);

  const melAfrundet = afrund(mel, opskrift.ingredienser.find((i) => i.rolle === 'mel')?.afrunding ?? 1);

  const ingredienser = opskrift.ingredienser.map((ing) => {
    let procent = ing.procent;
    if (ing.rolle === 'vand') procent = ind.hydrering ?? ing.procent;
    let gram;
    let torgaer = null;
    if (ing.rolle === 'gaer') {
      gram = afrund(gaer, ing.afrunding);
      torgaer = afrund(gaer / TORGAER_FAKTOR, ing.afrundingTorgaer ?? 0.1);
      procent = (gaer / mel) * 100;
    } else if (ing.rolle === 'mel') {
      gram = melAfrundet;
    } else {
      gram = afrund((mel * procent) / 100, ing.afrunding);
    }
    return { ...ing, procent, gram, torgaer };
  });

  const gaerIng = ingredienser.find((i) => i.rolle === 'gaer');
  const advarsler = [];
  if (!erAfproevet(opskrift, ind)) advarsler.push(ADVARSEL_UDENFOR);
  if (klemt === 'max') advarsler.push('Gærmængden er sat til den øvre grænse – dejen kan hæve langsommere end planlagt.');
  if (klemt === 'min') advarsler.push('Gærmængden er sat til den nedre grænse – dejen kan hæve hurtigere end planlagt.');

  return {
    indstillinger: ind,
    form,
    areal: a,
    faktor,
    mel: melAfrundet,
    ingredienser,
    gaer: { frisk: gaerIng?.gram ?? 0, torgaer: gaerIng?.torgaer ?? 0, raa: gaer },
    effektiveTimer: eff,
    faser: faseListe,
    advarsler,
  };
}

/** Samlet tid i minutter fra sammenrøring til pizzaen kommer i ovnen. */
export function minutterTilOvn(faseListe) {
  return faseListe.filter((f) => f.temperatur !== 'ovn').reduce((s, f) => s + f.minutter, 0);
}
