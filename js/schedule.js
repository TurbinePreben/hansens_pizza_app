/*
 * schedule.js – tidsplan: regn baglæns fra sluttid (eller frem fra "nu"),
 * natte-advarsler, forslag til køletid og .ics-kalenderfil.
 * Rent modul: ingen DOM.
 */
import { faser as lavFaser } from './calc.js';
import { klokken, dag } from './format.js';

const MIN = 60000;

export const NAT = { fra: 23, til: 7 };

/** Rund et tidspunkt op til nærmeste `trin` minutter. */
export function rundOp(d, trin = 5) {
  const t = new Date(d);
  t.setSeconds(0, 0);
  const m = t.getMinutes();
  const op = Math.ceil(m / trin) * trin;
  t.setMinutes(op);
  if (d.getSeconds() > 0 && op === m) t.setMinutes(op + trin);
  return t;
}

/** Samlet varighed i minutter for alle faser (inkl. bagning). */
export function samletMinutter(faseListe) {
  return faseListe.reduce((s, f) => s + f.minutter, 0);
}

/**
 * Lav tidsplan.
 *  { slut: Date }  – pizzaen skal være færdig på dette tidspunkt (baglæns)
 *  { start: Date } – der røres sammen på dette tidspunkt (fremad)
 * Returnerer { start, slut, begivenheder: [{ id, label, efter, tid, vigtig, markant }] }
 */
export function planlaeg(faseListe, { slut, start }) {
  const total = samletMinutter(faseListe);
  const s = start ? new Date(start) : new Date(new Date(slut).getTime() - total * MIN);
  const begivenheder = [];
  let t = s.getTime();
  for (const f of faseListe) {
    begivenheder.push({
      id: f.id,
      label: f.tidslinje,
      efter: f.efter || null,
      tid: new Date(t),
      vigtig: !!f.vigtig,
      markant: !!f.markant,
      minutter: f.minutter,
    });
    t += f.minutter * MIN;
  }
  begivenheder.push({ id: 'faerdig', label: 'Færdig', efter: null, tid: new Date(t), vigtig: true, markant: false, minutter: 0 });
  return { start: s, slut: new Date(t), begivenheder };
}

export function erNat(d, nat = NAT) {
  const h = d.getHours();
  return nat.fra > nat.til ? h >= nat.fra || h < nat.til : h >= nat.fra && h < nat.til;
}

/** Begivenheder (handlinger) der falder om natten. "Færdig" tæller ikke. */
export function natBegivenheder(plan, nat = NAT) {
  return plan.begivenheder.filter((b) => b.id !== 'faerdig' && erNat(b.tid, nat));
}

/** Kan planen nås? Hvis ikke, foreslå nærmeste mulige sluttid. */
export function kanNaas(plan, nu = new Date()) {
  if (plan.start.getTime() >= nu.getTime() - MIN) return { ok: true };
  const start = rundOp(nu, 5);
  const total = plan.slut.getTime() - plan.start.getTime();
  return { ok: false, tidligsteSlut: new Date(start.getTime() + total) };
}

/**
 * Foreslå en køletid (hele timer) så ingen handlinger falder om natten.
 * `anker` er { slut } (samme sluttid) eller { start } (samme starttid).
 * Returnerer nærmeste køletid eller null.
 */
export function foreslaaKoeletid(opskrift, ind, anker, nu = null, nat = NAT) {
  const s = opskrift.indstillinger.koeleTimer;
  const nuv = Math.round(ind.koeleTimer);
  const kandidater = [];
  for (let x = s.min; x <= s.max; x += 1) kandidater.push(x);
  kandidater.sort((a, b) => Math.abs(a - nuv) - Math.abs(b - nuv) || a - b);
  for (const x of kandidater) {
    if (x === ind.koeleTimer) continue;
    const plan = planlaeg(lavFaser(opskrift, { ...ind, koeleTimer: x }), anker);
    if (natBegivenheder(plan, nat).length) continue;
    if (nu && anker.slut && plan.start < nu) continue;
    return x;
  }
  return null;
}

/** Relativ dagtekst + klokkeslæt, fx "i morgen kl. 12.30" */
export function tidTekst(d, nu = new Date()) {
  return `${dag(d, nu)} kl. ${klokken(d)}`;
}

// ───────────────────────────── .ics ─────────────────────────────

function icsDato(d) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function icsTekst(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** Fold lange linjer (RFC 5545: max 75 oktetter). */
function fold(line) {
  const out = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > 73) {
      out.push(cur);
      cur = ' ';
      bytes = 1;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join('\r\n');
}

/**
 * .ics med én begivenhed og én alarm pr. vigtigt trin.
 * `beskrivelser` kan give en kort tekst pr. begivenheds-id.
 */
export function lavICS(plan, { navn = 'Pizza', beskrivelser = {}, nu = new Date() } = {}) {
  const linjer = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hansens Pizza App//DA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  const stamp = icsDato(nu);
  const vigtige = plan.begivenheder.filter((b) => b.vigtig);
  vigtige.forEach((b, i) => {
    const varighed = Math.max(5, Math.min(b.minutter || 5, 15));
    const slutTid = new Date(b.tid.getTime() + varighed * MIN);
    const titel = b.id === 'faerdig' ? `${navn} er færdig` : `${navn}: ${b.label}`;
    linjer.push(
      'BEGIN:VEVENT',
      `UID:${plan.start.getTime()}-${i}-${b.id}@hansens-pizza`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDato(b.tid)}`,
      `DTEND:${icsDato(slutTid)}`,
      fold(`SUMMARY:${icsTekst(titel)}`),
      ...(beskrivelser[b.id] ? [fold(`DESCRIPTION:${icsTekst(beskrivelser[b.id])}`)] : []),
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      fold(`DESCRIPTION:${icsTekst(titel)}`),
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    );
  });
  linjer.push('END:VCALENDAR');
  return linjer.join('\r\n') + '\r\n';
}
