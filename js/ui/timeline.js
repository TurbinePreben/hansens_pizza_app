import { planlaeg, natBegivenheder, kanNaas, foreslaaKoeletid, lavICS, rundOp } from '../schedule.js';
import { klokken, dag, dagOgKlokken, timer } from '../format.js';
import { $, esc, ikon } from './dom.js';
import { pladsholdere, udfyld } from './tekst.js';

const tilInput = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${klokken(d).replace('.', ':')}`;

function fraInput(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}

const stort = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Faser → trin (til kalenderbeskrivelser)
const FASE_TIL_TRIN = { bag: 'top' };

let lydCtx = null;
function bip() {
  try {
    lydCtx = lydCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = lydCtx.currentTime;
    [0, 0.25].forEach((d) => {
      const o = lydCtx.createOscillator();
      const g = lydCtx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.2);
      o.connect(g).connect(lydCtx.destination);
      o.start(t + d);
      o.stop(t + d + 0.22);
    });
  } catch { /* ingen lyd */ }
}

export function lavTidsplan(el, { opskrift, state, gem, skiftKoeletid }) {
  const notifUnderstoettet = typeof window !== 'undefined' && 'Notification' in window;
  state.ui.plan = { mode: 'slut', slut: null, start: null, afkrydset: { key: null, ids: [] }, paamind: false, ...(state.ui.plan || {}) };
  const p = () => state.ui.plan;

  el.innerHTML = `
    <div class="plan-valg">
      <fieldset class="segment">
        <legend class="visually-hidden">Hvordan vil du planlægge?</legend>
        <label><input type="radio" name="planmode" value="slut" ${p().mode === 'slut' ? 'checked' : ''}><span>Færdig kl. …</span></label>
        <label><input type="radio" name="planmode" value="nu" ${p().mode === 'nu' ? 'checked' : ''}><span>Jeg starter nu</span></label>
      </fieldset>
      <div data-mode="slut">
        <label class="felt-navn" for="plan-slut">Pizzaen skal være færdig</label>
        <input type="datetime-local" class="dato-input" id="plan-slut" step="300" style="margin-top:6px">
      </div>
      <div data-mode="nu" class="kontakt">
        <span class="tekst">Startet <b id="plan-start-tekst"></b></span>
        <button type="button" class="knap" id="plan-genstart">Start nu</button>
      </div>
    </div>
    <div id="plan-advarsler" aria-live="polite" style="padding:0 18px"></div>
    <ol class="tidslinje" id="plan-liste" aria-label="Tidslinje"></ol>
    <div class="knapper">
      <button type="button" class="knap primaer" id="plan-ics">${ikon.kalender} Tilføj til kalender</button>
      ${notifUnderstoettet ? `<button type="button" class="knap" id="plan-notif" aria-pressed="false">${ikon.klokke} <span>Påmind mig i appen</span></button>` : ''}
    </div>
    <p class="hint" style="padding:0 18px 16px" id="plan-hint">Kalenderen er den sikreste påmindelse på iPhone – den virker også, når appen er lukket.</p>`;

  let senesteRes = null;
  let senestePlan = null;
  let timere = [];

  function standardSlut(res) {
    const nu = new Date();
    const kandidat = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate(), 18, 0);
    for (let i = 0; i < 4; i++) {
      const plan = planlaeg(res.faser, { slut: kandidat });
      if (plan.start >= nu) return kandidat;
      kandidat.setDate(kandidat.getDate() + 1);
    }
    return kandidat;
  }

  function planlaegPaamindelser() {
    timere.forEach(clearTimeout);
    timere = [];
    const knap = $('#plan-notif', el);
    if (knap) {
      const til = p().paamind && Notification.permission === 'granted';
      knap.setAttribute('aria-pressed', String(til));
      knap.classList.toggle('primaer', false);
      $('span', knap).textContent = til ? 'Påmindelser i appen: til' : 'Påmind mig i appen';
    }
    if (!senestePlan || !p().paamind || !notifUnderstoettet || Notification.permission !== 'granted') return;
    const nu = Date.now();
    for (const b of senestePlan.begivenheder) {
      if (!b.vigtig) continue;
      const ms = b.tid.getTime() - nu;
      if (ms <= 0 || ms > 2 ** 31 - 1) continue;
      timere.push(
        setTimeout(() => {
          bip();
          try {
            new Notification(b.id === 'faerdig' ? 'Pizzaen er færdig 🍕' : `Tid til: ${b.label}`, {
              body: `${opskrift.navn} · kl. ${klokken(b.tid)}`,
              icon: 'icons/icon-192.png',
              tag: `hpa-${b.id}`,
            });
          } catch { /* fx iOS uden installeret app */ }
        }, ms),
      );
    }
  }

  function render() {
    const res = senesteRes;
    if (!res) return;
    const nu = new Date();
    const plan = p();
    el.querySelectorAll('[data-mode]').forEach((d) => { d.hidden = d.dataset.mode !== plan.mode; });

    let anker;
    if (plan.mode === 'nu') {
      if (!plan.start) plan.start = rundOp(nu, 5).toISOString();
      const start = new Date(plan.start);
      anker = { start };
      $('#plan-start-tekst', el).textContent = dagOgKlokken(start, nu);
      $('#plan-genstart', el).textContent = 'Start forfra nu';
    } else {
      let slut = fraInput(plan.slut);
      if (!slut) {
        slut = standardSlut(res);
        plan.slut = tilInput(slut);
      }
      const input = $('#plan-slut', el);
      if (input.value !== plan.slut) input.value = plan.slut;
      anker = { slut };
    }

    const tp = planlaeg(res.faser, anker);
    senestePlan = tp;

    // Advarsler
    const adv = [];
    let kanNaasOk = true;
    if (plan.mode === 'slut') {
      const n = kanNaas(tp, nu);
      kanNaasOk = n.ok;
      if (!n.ok) {
        adv.push(`<div class="advarsel fejl">${ikon.advarsel}<span>Der er ikke tid nok til at nå ${esc(dagOgKlokken(tp.slut, nu))}. Du skulle have startet ${esc(dagOgKlokken(tp.start, nu))}.<br>
          Tidligst muligt: <b>${esc(dagOgKlokken(n.tidligsteSlut, nu))}</b>.<br>
          <button type="button" class="knap-link" data-brug-slut="${esc(tilInput(n.tidligsteSlut))}">Brug ${esc(dagOgKlokken(n.tidligsteSlut, nu))}</button></span></div>`);
      }
    }
    const nat = kanNaasOk ? natBegivenheder(tp) : [];
    if (nat.length) {
      const navne = nat.map((b) => `${esc(b.label)} kl. ${esc(klokken(b.tid))}`);
      const liste = navne.length > 3 ? `${navne.slice(0, 2).join(', ')} og ${navne.length - 2} trin mere` : navne.join(', ');
      let forslag = '';
      if (res.indstillinger.flow === 'koel') {
        const x = foreslaaKoeletid(opskrift, res.indstillinger, anker, plan.mode === 'slut' ? nu : null);
        if (x != null) forslag = `<br><button type="button" class="knap-link" data-koeletid="${x}">Brug ${esc(timer(x))} i køleskabet i stedet</button>`;
        else forslag = '<br>Prøv et andet sluttidspunkt.';
      } else {
        forslag = '<br>Prøv et andet sluttidspunkt.';
      }
      adv.push(`<div class="advarsel">${ikon.advarsel}<span>Det her falder om natten: ${liste}.${forslag}</span></div>`);
    }
    $('#plan-advarsler', el).innerHTML = adv.join('');

    // Afkrydsning gælder kun for den konkrete plan (samme starttid)
    const key = String(tp.start.getTime());
    const ids = plan.afkrydset?.key === key ? plan.afkrydset.ids : [];
    const naeste = tp.begivenheder.find((b) => !ids.includes(b.id));

    let forrigeDag = null;
    const html = [];
    for (const b of tp.begivenheder) {
      const d = dag(b.tid, nu);
      if (d !== forrigeDag) {
        html.push(`<li class="dag-skil" aria-hidden="true">${esc(stort(d))}</li>`);
        forrigeDag = d;
      }
      const klasser = ['tl', b.markant && 'markant', ids.includes(b.id) && 'udfoert', b === naeste && 'naeste', nat.includes(b) && 'nat']
        .filter(Boolean).join(' ');
      const efter = b.markant ? stort(dagOgKlokken(b.tid, nu)) : b.efter || '';
      const id = `tl-${b.id}`;
      html.push(`
        <li class="${klasser}">
          <input type="checkbox" id="${id}" data-id="${esc(b.id)}" ${ids.includes(b.id) ? 'checked' : ''}>
          <span class="kl">${esc(klokken(b.tid))}</span>
          <span class="hvad">${esc(b.label)}${efter ? `<small>${esc(efter)}</small>` : ''}</span>
          <label for="${id}"><span class="visually-hidden">Markér „${esc(b.label)}“ kl. ${esc(klokken(b.tid))} som gjort</span></label>
        </li>`);
    }
    $('#plan-liste', el).innerHTML = html.join('');
    planlaegPaamindelser();
  }

  // ───────── Hændelser ─────────
  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'planmode') {
      p().mode = t.value;
      if (t.value === 'nu' && !p().start) p().start = rundOp(new Date(), 5).toISOString();
      render(); gem();
    } else if (t.id === 'plan-slut') {
      if (fraInput(t.value)) { p().slut = t.value; render(); gem(); }
    } else if (t.dataset.id && senestePlan) {
      const key = String(senestePlan.start.getTime());
      if (p().afkrydset?.key !== key) p().afkrydset = { key, ids: [] };
      const ids = new Set(p().afkrydset.ids);
      t.checked ? ids.add(t.dataset.id) : ids.delete(t.dataset.id);
      p().afkrydset.ids = [...ids];
      render(); gem();
    }
  });

  el.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.id === 'plan-genstart') {
      p().start = rundOp(new Date(), 5).toISOString();
      render(); gem();
    } else if (t.dataset.brugSlut) {
      p().slut = t.dataset.brugSlut;
      render(); gem();
    } else if (t.dataset.koeletid) {
      skiftKoeletid(Number(t.dataset.koeletid));
    } else if (t.id === 'plan-ics') {
      hentKalender();
    } else if (t.id === 'plan-notif') {
      bip(); // låser lyd op på iOS/Safari ved brugerklik
      if (Notification.permission === 'default') {
        try { await Notification.requestPermission(); } catch { /* ignorer */ }
      }
      if (Notification.permission === 'granted') {
        p().paamind = !p().paamind;
      } else {
        $('#plan-hint', el).textContent = 'Notifikationer er ikke tilladt i browseren. Brug „Tilføj til kalender“ i stedet.';
        p().paamind = false;
      }
      planlaegPaamindelser(); gem();
    }
  });

  function hentKalender() {
    if (!senestePlan || !senesteRes) return;
    const ph = pladsholdere(senesteRes);
    const beskrivelser = {};
    for (const b of senestePlan.begivenheder) {
      const trin = opskrift.trin.find((x) => x.id === (FASE_TIL_TRIN[b.id] || b.id));
      if (trin) beskrivelser[b.id] = udfyld(trin.tekst, ph) + (trin.klarNaar ? `\n\nKlar når: ${trin.klarNaar}` : '');
    }
    const ics = lavICS(senestePlan, { navn: opskrift.navn, beskrivelser });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pizza-${klokken(senestePlan.slut).replace('.', '')}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  // Opdater "i dag"/"næste" hvert minut mens siden er åben
  const interval = setInterval(() => { if (!el.closest('[hidden]')) render(); }, 60000);

  return {
    opdater(res) {
      senesteRes = res;
      render();
    },
    stop() {
      clearInterval(interval);
      timere.forEach(clearTimeout);
    },
  };
}
