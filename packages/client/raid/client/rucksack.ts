// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/rucksack.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Rucksack-Ansicht (Robin 12.12.: „wie öffnet man Rucksack“): Tab oder I schaltet um, am Handy Tippen auf die Taschenzeile.
// Nur Anzeige – die Runde läuft weiter, Bewegen geht weiter.
import { DINGE, type Art, type InventarSicht } from '../../../raid-kern/src/kampf.ts';

export function rucksackBauen(taschen: HTMLElement) {
  const css = document.createElement('style');
  css.textContent = `
  #rucksack { position: fixed; right: 18px; bottom: 120px; width: 260px; max-height: 55vh; overflow: auto; display: none; z-index: 20;
    background: #12161ce6; border: 1px solid #ffffff22; border-radius: 12px; padding: 12px 14px; color: #fff; font-size: 13px; box-shadow: 0 6px 24px #0008; }
  #rucksack.offen { display: block; }
  #rucksack h3 { margin: 0 0 8px; font-size: 15px; display: flex; justify-content: space-between; }
  #rucksack h3 small { font-weight: 400; opacity: .7; }
  #rucksack .zeile { display: flex; justify-content: space-between; padding: 4px 0; border-top: 1px solid #ffffff12; }
  #rucksack .zeile span:last-child { opacity: .75; }
  #rucksack .leer { opacity: .6; padding: 6px 0; }
  #rucksack .fuss { margin-top: 8px; font-size: 11px; opacity: .55; }
  body.touch #rucksack { right: 10px; bottom: 150px; width: 220px; font-size: 12px; }
  #taschen { cursor: pointer; pointer-events: auto; }`;
  document.head.appendChild(css);
  const r = document.createElement('div');
  r.id = 'rucksack';
  document.body.appendChild(r);
  let offen = false, letzte: InventarSicht | null = null;

  function zeichnen() {
    const i = letzte;
    if (!offen || !i) return;
    const zahl = new Map<Art, number>();
    for (const a of i.rucksack) zahl.set(a, (zahl.get(a) ?? 0) + 1);
    const zeilen = [...zahl].sort((x, y) => DINGE[y[0]].wert * y[1] - DINGE[x[0]].wert * x[1])
      .map(([a, n]) => `<div class="zeile"><span>${n > 1 ? n + '× ' : ''}${DINGE[a].name}</span><span>${DINGE[a].wert * n} P</span></div>`).join('');
    const waffen = [DINGE[i.nah].name, i.fern ? DINGE[i.fern].name : null, i.zweit ? DINGE[i.zweit].name : null].filter(Boolean).join(' · ');
    r.innerHTML = `<h3>🎒 Rucksack <small>${i.rucksack.length}/${i.platz} · ${i.wert} Punkte</small></h3>
      ${zeilen || '<div class="leer">Noch leer – Beute mit E aufheben.</div>'}
      <div class="zeile"><span>Waffen</span><span>${waffen}</span></div>
      <div class="zeile"><span>Heilung</span><span>🩹 ${i.verband} · ✚ ${i.medkit}</span></div>
      ${i.bretter ? `<div class="zeile"><span>Bretter</span><span>🪵 ${i.bretter}</span></div>` : ''}
      <div class="fuss">Beute zählt erst, wenn du rauskommst oder sie im Versteck einlagerst (G). Tab/I schließt.</div>`;
  }
  function umschalten(an = !offen) { offen = an; r.classList.toggle('offen', offen); zeichnen(); }
  addEventListener('keydown', (e) => {
    if (e.code === 'Tab' || e.code === 'KeyI') { e.preventDefault(); if (!e.repeat) umschalten(); }
  });
  taschen.addEventListener('click', () => umschalten());
  taschen.addEventListener('touchstart', (e) => { e.stopPropagation(); umschalten(); }, { passive: true });
  return { neu(i: InventarSicht) { letzte = i; zeichnen(); }, umschalten };
}
