// Anzeige am Steuer (22.12.): Tempo in km/h und Boost-Vorrat als Bogen. Eigene kleine Fläche, damit index.html unberührt bleibt.
import { FZ } from '../../../../raid-kern/src/fahrzeuge.ts';

export interface Fahrt { tempo: number; boost: number; vorrat: number }
const R = 46, UMFANG = Math.PI * 1.5 * R;

export class Tacho {
  private el: HTMLElement; private bogen: SVGCircleElement; private zahl: HTMLElement; private hinweis: HTMLElement; private sicht = 0; private alt = '';
  constructor() {
    const s = document.createElement('style');
    s.textContent = `#tacho{position:fixed;left:50%;bottom:26px;width:112px;height:112px;margin-left:-56px;pointer-events:none;opacity:0;transition:opacity .25s;font-family:inherit;color:#fff;text-align:center;z-index:4;border-radius:50%;background:#120f19b8}
#tacho svg{position:absolute;inset:0;transform:rotate(135deg)}#tacho circle{fill:none;stroke-width:7;stroke-linecap:round}
#tacho b{position:absolute;left:0;right:0;top:34px;font-size:32px;line-height:1;font-weight:800;font-variant-numeric:tabular-nums;text-shadow:0 2px 6px #000a}
#tacho i{position:absolute;left:0;right:0;top:67px;font-size:12px;font-style:normal;color:#ece5d8;text-shadow:0 1px 3px #000}
#tacho.zuendet .v{stroke:#ff7a1c;filter:drop-shadow(0 0 6px #ff7a1c)}#tacho.leer .v{stroke:#c9483a}
/* Handy: unten in der Mitte – oben stehen Zonentafel und Ansagen, beim schmalen Handy etwas nach rechts neben die Quellenangabe */
body.touch #tacho{bottom:calc(env(safe-area-inset-bottom) + 3px);transform:scale(.8);transform-origin:50% 100%}@media (max-width:760px){body.touch #tacho{margin-left:-26px}}`;
    document.head.append(s);
    this.el = document.createElement('div'); this.el.id = 'tacho';
    this.el.innerHTML = `<svg viewBox="0 0 112 112"><circle cx="56" cy="56" r="${R}" stroke="#0008" stroke-dasharray="${UMFANG} 999"/><circle class="v" cx="56" cy="56" r="${R}" stroke="#4fc3ff" stroke-dasharray="0 999"/></svg><b>0</b><i>km/h</i>`;
    document.body.append(this.el);
    this.bogen = this.el.querySelector('.v')!; this.zahl = this.el.querySelector('b')!; this.hinweis = this.el.querySelector('i')!;
  }
  zeigen(f: Fahrt | null, _dt: number) {
    if (!f) { if (this.sicht) { this.sicht = 0; this.el.style.opacity = '0'; } return; }
    if (!this.sicht) { this.sicht = 1; this.el.style.opacity = '1'; }
    const kmh = Math.round(Math.abs(f.tempo) * 3.6), v = Math.max(0, Math.min(1, f.vorrat)), neu = `${kmh}/${Math.round(v * 60)}/${f.boost > 0}`;
    if (neu === this.alt) return;
    this.alt = neu; this.zahl.textContent = String(kmh);
    this.bogen.setAttribute('stroke-dasharray', `${(UMFANG * v).toFixed(1)} 999`);
    this.el.className = f.boost > 0 ? 'zuendet' : v < FZ.ZUENDEN ? 'leer' : '';
    this.hinweis.textContent = f.boost > 0 ? 'BOOST' : 'km/h';
  }
}
