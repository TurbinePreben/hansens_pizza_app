import { esc, ikon } from './dom.js';

export function visForside(main, data) {
  document.title = 'Hansens Pizza App';
  const kort = data.opskrifter
    .map(
      (o) => `
      <a class="opskrift-kort" href="#/opskrift/${encodeURIComponent(o.id)}">
        <span class="ikon">${ikon.pizza}</span>
        <div>
          <span class="under">${esc(o.undertitel || '')}</span>
          <h2>${esc(o.navn)}</h2>
          <p>${esc(o.kortBeskrivelse)}</p>
        </div>
        <span class="pil">${ikon.pil}</span>
      </a>`,
    )
    .join('');

  main.innerHTML = `
    <div class="fade-in">
      <section class="hero">
        <span class="hero-ikon">${ikon.pizza}</span>
        <h1>Hansens <em>Pizza</em> App</h1>
        <p>Mængder og tider, regnet ud til din form og dit køkken.</p>
      </section>
      <section aria-label="Opskrifter" class="kort-liste">${kort}</section>
      <p class="snart">Flere opskrifter på vej – napolitansk, focaccia, sauce og toppings.</p>
    </div>`;
}
