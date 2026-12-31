/** Schaumkanone am Mauseloch: Das Loch steckt voller Trümmer, und zwischen ihnen brechen Ritzen auf, durch die es hell hereinscheint. Eine große braucht zwei Kleckse. */
import { klafft } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/schaum';
import type { SchaumAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';

import { wuerfel } from '../../../modelle/stil-haus';
import type { Modell, Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { plopp, pocht } from '../regung';
import { aufFeld, FAELLT, QUADRAT, unterwegs, type Waffenbau } from './gemeinsam';

const RITZEN = [0, 1, 2, 3, 4] as const;
/** So groß ist sie gegen eine kleine. */
const GROSS = 1.3;
interface Teile { ritzen: Teil[]; ringe: Teil[]; halb: Teil[]; voll: Teil[]; fliegt: Teil; klatscht: Teil }

function flausch(m: Modell, r: number): void {
  m.schatten(6, 9, 0, r * 1.3, r * 1.2, 0.3);
  for (const [x, y, z, g] of [[0, 0, 12, 0.72], [-0.55, 0.12, 8, 0.52], [0.52, 0.2, 9, 0.54], [-0.2, -0.5, 9, 0.52], [0.32, -0.42, 7, 0.46], [0.02, 0.55, 8, 0.48]] as const) m.kugel(x * r, y * r, z, g * r, { farbe: z > 8.5 ? '#ffffff' : '#eaf3f8', linie: 1.2, licht: [0.15, 0.2] }, { ecken: 11, rz: g * r * 0.7 });
}
/** Ein gezackter Riss. */
const riss = (r: number, nr: number): string => `M${Array.from({ length: 11 }, (_, i) => { const w = (i / 11) * 2 * Math.PI, d = r * (i % 2 ? 0.62 : 1) * (0.9 + 0.16 * Math.sin(nr * 3.1 + i * 1.7)); return `${(Math.cos(w) * d).toFixed(1)} ${(Math.sin(w) * d).toFixed(1)}`; }).join('L')}Z`;

export const schaumbau: Waffenbau<SchaumAufgabe, Teile> = {
  weise: 'schuss', flug: 0.17, fenster: QUADRAT,
  richtig(a, zeit) { const nr = RITZEN.find((i) => klafft(a, i, zeit)); return nr === undefined ? null : a.loecher[nr]!; },
  baue(m, f) {
    const z = wuerfel(61), { x, y, b, h } = f, steine = ['#c98d6c', '#d9a184', '#b9775a', '#cdbfa6'];
    m.stueck(() => {
      m.pappe(eckig(x - 40, y - 18, b + 80, h + 44, 10), { farbe: '#7fabb9', muster: 'schlafen' }, { z: 1, dick: 3 });
      // Der Rand: ausgebrochene Ziegel ringsum.
      m.pappe(`M${x - 16} ${y + h + 14}L${x - 22} ${y + h * 0.5}L${x - 8} ${y + 12}L${x + b * 0.3} ${y - 12}L${x + b * 0.7} ${y - 8}L${x + b + 14} ${y + 16}L${x + b + 20} ${y + h * 0.6}L${x + b + 12} ${y + h + 14}Z`, { farbe: '#8d5b45', muster: 'ziegel' }, { z: 4, dick: 4 });
      m.blatt(`M${x} ${y + h}L${x - 6} ${y + h * 0.5}L${x + 8} ${y + 22}L${x + b * 0.3} ${y + 4}L${x + b * 0.7} ${y + 6}L${x + b - 4} ${y + 24}L${x + b + 4} ${y + h * 0.6}L${x + b} ${y + h}Z`, '#5a4036', 4.6, 1.4);
    });
    // Die Trümmer, dicht an dicht.
    for (let zeile = 0; zeile < 5; zeile++) m.stueck(() => {
      for (let s = 0; s < 5; s++) {
        const cx = x + b * (0.1 + s * 0.2 + (zeile % 2 ? 0.05 : -0.02) + (z() - 0.5) * 0.04), cy = y + h * (0.12 + zeile * 0.19 + (z() - 0.5) * 0.03), r = b * 0.118, ecken = 6 + Math.floor(z() * 2), dreh = z() * 6;
        if (cx < x + 6 || cx > x + b - 4) continue;
        m.pappe(`M${Array.from({ length: ecken }, (_, i) => { const w = dreh + (i / ecken) * 2 * Math.PI, d = r * (0.86 + z() * 0.26); return `${(cx + Math.cos(w) * d).toFixed(1)} ${(cy + Math.sin(w) * d * 0.86).toFixed(1)}`; }).join('L')}Z`, { farbe: steine[Math.floor(z() * 4)]!, muster: 'stift' }, { z: 11 + z() * 5, dick: 9 });
      }
    });
    const r = f.b * 0.088;
    return {
      ritzen: m.teile('ritze', RITZEN, (nr) => { m.blatt(riss(r * 1.24, nr), '#2d2a32', 0, 0); m.blatt(riss(r, nr), { farbe: '#ffe58f', licht: [0.8, 0.8] }, 0.6); m.schein(0, 0, 1.5, r * 1.7, r * 1.7, '#fff3c0', 0.6); }),
      ringe: m.teile('ring', RITZEN, () => { m.strich(oval(0, 0, r * 1.5), '#2d2a32', 9, 0); m.strich(oval(0, 0, r * 1.5), { farbe: '#fff6cf', licht: [0.4, 0.4] }, 5, 1); }),
      halb: m.teile('halb', RITZEN, () => m.bei(-r * 0.4, r * 0.34, {}, () => flausch(m, r * 1.02))), voll: m.teile('voll', RITZEN, () => flausch(m, r * 1.5)),
      fliegt: m.teil('fliegt', () => flausch(m, r * 0.8)), klatscht: m.teil('klatscht', () => flausch(m, r * 0.9)),
    };
  },
  male({ ritzen, ringe, halb, voll, fliegt, klatscht }, { a, zeit, t, schuss, muendung, sanft }, f) {
    if (!a) { for (const e of [...ritzen, ...ringe, ...halb, ...voll, fliegt, klatscht]) e.weg(); return; }
    const inDerLuft = schuss !== null && schuss.k < 1, getroffen = schuss?.trifft ? RITZEN.reduce<number>((best, i) => (Math.hypot(a.loecher[i]!.x - schuss.ziel.x, a.loecher[i]!.y - schuss.ziel.y) < Math.hypot(a.loecher[best]!.x - schuss.ziel.x, a.loecher[best]!.y - schuss.ziel.y) ? i : best), 0) : -1;
    for (const nr of RITZEN) {
      const l = a.loecher[nr]!, o = aufFeld(f, l), seit = zeit - a.ab - l.auf, drin = a.voll[nr]! - (inDerLuft && nr === getroffen ? 1 : 0), g = l.gross > 1 ? GROSS : 1, frisch = schuss && nr === getroffen && !inDerLuft ? plopp(schuss.seit - schaumbau.flug + 0.04, 0.22) : 1;
      if (seit < 0) { for (const e of [ritzen[nr]!, ringe[nr]!, halb[nr]!, voll[nr]!]) e.weg(); continue; }
      ritzen[nr]!.setze(o.x, o.y, { z: 18, s: g * (sanft ? 1 : plopp(seit, 0.3)), dreh: nr * 50 });
      if (drin < l.gross) ringe[nr]!.setze(o.x, o.y, { z: 24, s: g * (sanft ? 1 : pocht(t + nr, 0.08)) }); else ringe[nr]!.weg();
      if (drin > 0 && drin < l.gross) halb[nr]!.setze(o.x, o.y, { z: 22, s: g * frisch }); else halb[nr]!.weg();
      if (drin >= l.gross) voll[nr]!.setze(o.x, o.y, { z: 22, s: g * (0.6 + 0.4 * frisch) * (sanft ? 1 : 1 + 0.015 * Math.sin(t * 2 + nr)) }); else voll[nr]!.weg();
    }
    if (inDerLuft) { const p = unterwegs(muendung, { ...aufFeld(f, schuss.ziel), z: 30 }, schuss.k); fliegt.setze(p.x, p.y, { z: p.z + 24 * Math.sin(Math.PI * schuss.k), s: 0.7 + 0.3 * schuss.k }); } else fliegt.weg();
    // Auf blankem Stein hält er nicht: Er rutscht ab.
    const ab = schuss && !schuss.trifft ? schuss.seit - schaumbau.flug : -1;
    if (schuss && ab >= 0 && ab < FAELLT * 1.4) { const o = aufFeld(f, schuss.ziel); klatscht.setze(o.x, o.y + 120 * ab * ab, { z: 26, sx: 1.1, sy: 1 - 0.4 * ab, s: 1 - ab / (FAELLT * 1.4) }); } else klatscht.weg();
  },
};
