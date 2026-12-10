import { beregn, standardIndstillinger, areal, TORGAER_FAKTOR } from '../calc.js';
import { tal, gram, procent, timer } from '../format.js';
import { pladsholdere } from './tekst.js';
import { hent, gem } from '../storage.js';
import { understoettet as wakeLockUnderstoettet, saetHoldTaendt } from '../wakelock.js';
import { $, $$, esc, ikon, taelTil, sliderFyld } from './dom.js';
import { lavTidsplan } from './timeline.js';

const STANDARD_UI = {
  visProcent: false,
  holdTaendt: false,
  tidsplan: false,
  egen: { type: 'rektangel', bredde: 30, laengde: 23, diameter: 28 },
};

/** Valider og klem gemte indstillinger, så gamle/ødelagte værdier ikke vælter appen. */
function rens(opskrift, gemt) {
  const std = standardIndstillinger(opskrift);
  const ind = { ...std, ...(gemt || {}) };
  const s = opskrift.indstillinger;
  const klem = (v, { min, max }, d) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : d);
  ind.bordTimer = klem(ind.bordTimer, s.bordTimer, std.bordTimer);
  ind.koeleTimer = klem(ind.koeleTimer, s.koeleTimer, std.koeleTimer);
  ind.koekkenTemp = klem(ind.koekkenTemp, s.koekkenTemp, std.koekkenTemp);
  ind.koeleskabTemp = klem(ind.koeleskabTemp, s.koeleskabTemp, std.koeleskabTemp);
  ind.hydrering = klem(ind.hydrering, s.hydrering, std.hydrering);
  if (!opskrift.flows[ind.flow]) ind.flow = std.flow;
  if (!['frisk', 'torgaer'].includes(ind.gaerType)) ind.gaerType = 'frisk';
  const f = ind.form;
  const gyldig =
    (f?.type === 'preset' && opskrift.formPresets.some((p) => p.id === f.id)) ||
    (f?.type === 'rektangel' && f.bredde > 0 && f.laengde > 0) ||
    (f?.type === 'rund' && f.diameter > 0);
  if (!gyldig) ind.form = std.form;
  return ind;
}

function slider(id, navn, cfg, vaerdi, visning, skala) {
  return `
    <div class="felt-top">
      <label class="felt-navn" for="${id}">${navn}</label>
      <output class="felt-vaerdi" id="${id}-v" for="${id}">${visning(vaerdi)}</output>
    </div>
    <input type="range" id="${id}" min="${cfg.min}" max="${cfg.max}" step="${cfg.trin}" value="${vaerdi}">
    <div class="skala" aria-hidden="true"><span>${skala[0]}</span><span>${skala[1]}</span></div>`;
}

function radioer(navn, legend, valg, valgt) {
  return `
    <fieldset class="segment">
      <legend class="visually-hidden">${legend}</legend>
      ${valg
        .map(
          (v) => `
        <label>
          <input type="radio" name="${navn}" value="${esc(v.vaerdi)}" ${v.vaerdi === valgt ? 'checked' : ''}>
          <span>${esc(v.tekst)}${v.small ? `<small>${esc(v.small)}</small>` : ''}</span>
        </label>`,
        )
        .join('')}
    </fieldset>`;
}

const gradTekst = (v) => `${tal(v, 0.5)} °C`;

export function visOpskrift(main, opskrift) {
  document.title = `${opskrift.navn} · Hansens Pizza App`;
  const noegle = `opskrift:${opskrift.id}`;
  const gemt = hent(noegle, {}) || {};
  const state = {
    ind: rens(opskrift, gemt.ind),
    ui: { ...STANDARD_UI, ...(gemt.ui || {}), egen: { ...STANDARD_UI.egen, ...(gemt.ui?.egen || {}) } },
  };

  let gemTimer;
  const gemNu = () => {
    clearTimeout(gemTimer);
    gemTimer = setTimeout(() => gem(noegle, state), 200);
  };

  const s = opskrift.indstillinger;
  const { ind, ui } = state;
  const formValg = ind.form.type === 'preset' ? ind.form.id : 'egen';

  main.innerHTML = `
  <article class="fade-in">
    <header class="opskrift-head">
      <span class="under">${esc(opskrift.undertitel || '')}</span>
      <h1>${esc(opskrift.navn)}</h1>
    </header>

    <div class="opskrift-grid">
      <div class="venstre">
        <section class="sektion" aria-labelledby="h-ind">
          <h2 id="h-ind"><span class="nr">01</span> Indstillinger</h2>
          <div class="kort" id="indstillinger">

            <div class="felt">
              <div class="felt-top"><span class="felt-navn">Formstørrelse</span></div>
              ${radioer('form', 'Formstørrelse', [
                ...opskrift.formPresets.map((p) => ({ vaerdi: p.id, tekst: p.navn, small: p.beskrivelse })),
                { vaerdi: 'egen', tekst: 'Egen størrelse' },
              ], formValg)}
              <div class="egen-maal ${formValg === 'egen' ? 'vis' : ''}" id="egen-maal">
                ${radioer('formtype', 'Formtype', [
                  { vaerdi: 'rektangel', tekst: 'Firkantet' },
                  { vaerdi: 'rund', tekst: 'Rund' },
                ], ui.egen.type)}
                <label class="tal-input" data-vis="rektangel">Bredde
                  <span class="med-enhed"><input type="number" inputmode="decimal" min="5" max="100" step="0.5" id="egen-b" value="${ui.egen.bredde}"><span class="enhed">cm</span></span>
                </label>
                <span class="gange" data-vis="rektangel" aria-hidden="true">×</span>
                <label class="tal-input" data-vis="rektangel">Længde
                  <span class="med-enhed"><input type="number" inputmode="decimal" min="5" max="100" step="0.5" id="egen-l" value="${ui.egen.laengde}"><span class="enhed">cm</span></span>
                </label>
                <label class="tal-input" data-vis="rund">Diameter
                  <span class="med-enhed"><input type="number" inputmode="decimal" min="5" max="100" step="0.5" id="egen-d" value="${ui.egen.diameter}"><span class="enhed">cm</span></span>
                </label>
              </div>
              <div class="form-visning">
                <div class="form-ramme" aria-hidden="true"><div class="form-tegning" id="form-tegning"></div></div>
                <div class="form-info">
                  <div class="stor" id="form-navn"></div>
                  <div class="lille" id="form-areal"></div>
                </div>
              </div>
            </div>

            <div class="felt">
              <div class="felt-top"><span class="felt-navn">Hævning</span></div>
              ${radioer('flow', 'Hævning', Object.entries(opskrift.flows).map(([id, f]) => ({ vaerdi: id, tekst: f.navn })), ind.flow)}
              <div style="margin-top:14px" data-flow="bord">
                ${slider('bordTimer', opskrift.flows.bord.beskrivelse, s.bordTimer, ind.bordTimer, timer, [`${s.bordTimer.min} t`, `${s.bordTimer.max} t`])}
              </div>
              <div style="margin-top:14px" data-flow="koel">
                ${slider('koeleTimer', opskrift.flows.koel.beskrivelse, s.koeleTimer, ind.koeleTimer, timer, [`${s.koeleTimer.min} t`, `${s.koeleTimer.max} t`])}
              </div>
            </div>

            <div class="felt">
              ${slider('koekkenTemp', 'Køkkentemperatur', s.koekkenTemp, ind.koekkenTemp, gradTekst, [`${s.koekkenTemp.min} °C`, `${s.koekkenTemp.max} °C`])}
              <p class="hint">Et typisk dansk køkken er ca. 20–22 °C.</p>
            </div>

            <div class="felt" data-flow="koel">
              ${slider('koeleskabTemp', 'Køleskabstemperatur', s.koeleskabTemp, ind.koeleskabTemp, gradTekst, [`${s.koeleskabTemp.min} °C`, `${s.koeleskabTemp.max} °C`])}
              <p class="hint">De fleste køleskabe står på 4–6 °C.</p>
            </div>

            <div class="felt">
              <div class="felt-top"><span class="felt-navn">Gærtype</span></div>
              ${radioer('gaertype', 'Gærtype', [
                { vaerdi: 'frisk', tekst: 'Frisk gær' },
                { vaerdi: 'torgaer', tekst: 'Tørgær' },
              ], ind.gaerType)}
            </div>

            <div class="felt">
              <details class="fold" id="avanceret">
                <summary>Avanceret <small>hydrering</small></summary>
                <div style="padding-top:6px">
                  ${slider('hydrering', 'Hydrering', s.hydrering, ind.hydrering, (v) => `${tal(v)} %`, [`${s.hydrering.min} %`, `${s.hydrering.max} %`])}
                  <p class="hint">Mere vand giver en mere luftig bund, men en mere klistret dej. Hæv kun, hvis dejen føles stiv og tør.</p>
                </div>
              </details>
            </div>

            <div class="felt">
              <label class="kontakt">
                <span class="tekst">Vis bagerprocenter<small>% af melvægten ud for hver ingrediens</small></span>
                <input type="checkbox" id="visProcent" ${ui.visProcent ? 'checked' : ''}>
              </label>
              ${wakeLockUnderstoettet ? `
              <label class="kontakt">
                <span class="tekst">Hold skærmen tændt<small>Mens appen er åben</small></span>
                <input type="checkbox" id="holdTaendt" ${ui.holdTaendt ? 'checked' : ''}>
              </label>` : ''}
              <label class="kontakt">
                <span class="tekst">Lav en tidsplan<small>Klokkeslæt for hvert trin + kalender</small></span>
                <input type="checkbox" id="tidsplan" ${ui.tidsplan ? 'checked' : ''}>
              </label>
            </div>
          </div>
        </section>

        <section class="sektion" aria-labelledby="h-ingr">
          <h2 id="h-ingr"><span class="nr">02</span> Ingredienser</h2>
          <div class="kort" id="ingredienser-kort">
            <ul class="ingrediens-liste" id="ingredienser"></ul>
            <div class="ingrediens-fod">
              <span id="dejvaegt"></span>
            </div>
          </div>
          <div id="advarsler" aria-live="polite"></div>
        </section>
      </div>

      <div class="hoejre">
        <section class="sektion" aria-labelledby="h-plan" id="tidsplan-sektion" ${ui.tidsplan ? '' : 'hidden'}>
          <h2 id="h-plan"><span class="nr">03</span> Tidsplan</h2>
          <div class="kort" id="tidsplan-kort"></div>
        </section>

        <section class="sektion" aria-labelledby="h-trin">
          <h2 id="h-trin"><span class="nr" id="trin-nr">03</span> Fremgangsmåde</h2>
          <ol class="trin-liste" id="trin"></ol>
        </section>
      </div>
    </div>
    <p class="fod">Hansens Pizza App</p>
  </article>`;

  const tidsplan = lavTidsplan($('#tidsplan-kort', main), {
    opskrift,
    state,
    gem: gemNu,
    skiftKoeletid: (x) => {
      state.ind.koeleTimer = x;
      const el = $('#koeleTimer', main);
      el.value = x;
      sliderFyld(el);
      $('#koeleTimer-v', main).textContent = timer(x);
      opdater();
    },
  });

  // ───────── Ingrediens-rækker (bygges én gang, tal opdateres) ─────────
  $('#ingredienser', main).innerHTML = opskrift.ingredienser
    .map(
      (ing) => `
      <li class="ingrediens ${ing.rolle === 'gaer' ? 'gaer' : ''}" data-id="${esc(ing.id)}">
        <span><span class="navn"></span><span class="pct"></span></span>
        <span class="maengde"><span class="n"></span><span class="g">g</span></span>
        <span class="note">${esc(ing.note || '')}</span>
        ${ing.rolle === 'gaer' ? '<span class="alt"></span>' : ''}
      </li>`,
    )
    .join('');

  // ───────── Trin ─────────
  let trinFlow = null;
  function bygTrin() {
    const list = opskrift.trin.filter((t) => !t.flows || t.flows.includes(state.ind.flow));
    const pladsholder = (txt, tag = 'strong') => esc(txt).replace(/\{(\w+)\}/g, (_, k) => `<${tag} data-ph="${k}"></${tag}>`);
    $('#trin', main).innerHTML = list
      .map(
        (t) => `
        <li class="trin">
          <div class="trin-top">
            <h3>${esc(t.titel)}</h3>
            ${t.varighed ? `<span class="varighed">${ikon.ur}${pladsholder(t.varighed, 'span')}</span>` : ''}
          </div>
          <p class="tekst">${pladsholder(t.tekst)}</p>
          ${t.klarNaar ? `<div class="klar">${ikon.check}<span><b>Klar når:</b> ${esc(t.klarNaar)}</span></div>` : ''}
          ${t.hvorfor ? `
          <details class="fold">
            <summary><span class="i" aria-hidden="true">i</span> Hvorfor?</summary>
            <div class="hvorfor-tekst"><p>${esc(t.hvorfor)}</p></div>
          </details>` : ''}
        </li>`,
      )
      .join('');
    trinFlow = state.ind.flow;
  }

  // ───────── Opdatering ─────────
  function opdater() {
    const { ind, ui } = state;
    const res = beregn(opskrift, ind);

    // Vis/skjul flow-afhængige felter
    $$('[data-flow]', main).forEach((el) => { el.hidden = el.dataset.flow !== ind.flow; });

    // Formtegning
    const form = res.form;
    const MAX = 50; // cm, så størrelsesforskelle kan ses
    const skala = (cm) => Math.max(14, Math.min(1, cm / MAX) * 110);
    const tegn = $('#form-tegning', main);
    let b, l;
    if (form.type === 'rund') b = l = form.diameter;
    else { b = Math.max(form.bredde, form.laengde); l = Math.min(form.bredde, form.laengde); }
    tegn.style.width = `${skala(b)}px`;
    tegn.style.height = `${Math.min(88, skala(l))}px`;
    tegn.classList.toggle('rund', form.type === 'rund');
    $('#form-navn', main).textContent =
      form.type === 'rund' ? `Ø ${tal(form.diameter, 0.5)} cm` : `${tal(form.bredde, 0.5)} × ${tal(form.laengde, 0.5)} cm`;
    $('#form-areal', main).textContent = `${tal(Math.round(areal(form)))} cm²`;

    // Ingredienser
    $('#ingredienser-kort', main).classList.toggle('vis-procent', ui.visProcent);
    for (const ing of res.ingredienser) {
      const li = $(`.ingrediens[data-id="${CSS.escape(ing.id)}"]`, main);
      if (!li) continue;
      let maengde = ing.gram, trin = ing.afrunding, navn = ing.navn;
      if (ing.rolle === 'gaer') {
        const frisk = ind.gaerType === 'frisk';
        maengde = frisk ? ing.gram : ing.torgaer;
        trin = frisk ? ing.afrunding : ing.afrundingTorgaer;
        navn = frisk ? 'Frisk gær' : 'Tørgær';
        $('.alt', li).textContent = frisk
          ? `svarer til ${gram(ing.torgaer, ing.afrundingTorgaer)} tørgær`
          : `svarer til ${gram(ing.gram, ing.afrunding)} frisk gær`;
      }
      $('.navn', li).textContent = navn;
      $('.pct', li).textContent = procent(ing.rolle === 'gaer' && ind.gaerType === 'torgaer' ? ing.procent / TORGAER_FAKTOR : ing.procent);
      taelTil($('.n', li), maengde, trin);
    }
    const dej = res.ingredienser.reduce((sum, i) => sum + i.gram, 0);
    $('#dejvaegt', main).textContent = `Ca. ${tal(Math.round(dej))} g dej`;

    // Advarsler
    $('#advarsler', main).innerHTML = res.advarsler
      .map((a) => `<div class="advarsel">${ikon.advarsel}<span>${esc(a)}</span></div>`)
      .join('');

    // Trin
    if (trinFlow !== ind.flow) bygTrin();
    const ph = pladsholdere(res);
    $$('[data-ph]', main).forEach((el) => { el.textContent = ph[el.dataset.ph] ?? ''; });

    // Tidsplan
    $('#tidsplan-sektion', main).hidden = !ui.tidsplan;
    $('#trin-nr', main).textContent = ui.tidsplan ? '04' : '03';
    if (ui.tidsplan) tidsplan.opdater(res);

    gemNu();
  }

  // ───────── Hændelser ─────────
  const root = $('#indstillinger', main);

  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.type === 'range') {
      const v = Number(t.value);
      state.ind[t.id] = v;
      sliderFyld(t);
      const out = $(`#${t.id}-v`, main);
      out.textContent = t.id.endsWith('Temp') ? gradTekst(v) : t.id === 'hydrering' ? `${tal(v)} %` : timer(v);
      opdater();
    } else if (t.type === 'number') {
      const v = parseFloat(String(t.value).replace(',', '.'));
      if (!(v >= 5 && v <= 100)) return;
      const key = { 'egen-b': 'bredde', 'egen-l': 'laengde', 'egen-d': 'diameter' }[t.id];
      state.ui.egen[key] = v;
      saetEgenForm();
      opdater();
    }
  });

  function saetEgenForm() {
    const e = state.ui.egen;
    state.ind.form = e.type === 'rund' ? { type: 'rund', diameter: e.diameter } : { type: 'rektangel', bredde: e.bredde, laengde: e.laengde };
    $$('[data-vis]', main).forEach((el) => { el.hidden = el.dataset.vis !== e.type; });
  }

  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'form') {
      const egen = t.value === 'egen';
      $('#egen-maal', main).classList.toggle('vis', egen);
      if (egen) saetEgenForm();
      else state.ind.form = { type: 'preset', id: t.value };
      opdater();
    } else if (t.name === 'formtype') {
      state.ui.egen.type = t.value;
      saetEgenForm();
      opdater();
    } else if (t.name === 'flow') {
      state.ind.flow = t.value;
      opdater();
    } else if (t.name === 'gaertype') {
      state.ind.gaerType = t.value;
      opdater();
    } else if (t.id === 'visProcent') {
      state.ui.visProcent = t.checked;
      opdater();
    } else if (t.id === 'holdTaendt') {
      state.ui.holdTaendt = t.checked;
      saetHoldTaendt(t.checked);
      gemNu();
    } else if (t.id === 'tidsplan') {
      state.ui.tidsplan = t.checked;
      opdater();
      if (t.checked) $('#tidsplan-sektion', main).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
  });

  // Init
  $$('input[type="range"]', main).forEach(sliderFyld);
  if (formValg === 'egen') {
    const e = state.ind.form;
    state.ui.egen = { ...state.ui.egen, type: e.type, ...(e.type === 'rund' ? { diameter: e.diameter } : { bredde: e.bredde, laengde: e.laengde }) };
    $(`input[name="formtype"][value="${e.type}"]`, main).checked = true;
    $('#egen-b', main).value = state.ui.egen.bredde;
    $('#egen-l', main).value = state.ui.egen.laengde;
    $('#egen-d', main).value = state.ui.egen.diameter;
  }
  $$('[data-vis]', main).forEach((el) => { el.hidden = el.dataset.vis !== state.ui.egen.type; });
  if (state.ui.holdTaendt && wakeLockUnderstoettet) saetHoldTaendt(true);
  opdater();

  return () => {
    clearTimeout(gemTimer);
    gem(noegle, state);
    saetHoldTaendt(false);
    tidsplan.stop();
  };
}
