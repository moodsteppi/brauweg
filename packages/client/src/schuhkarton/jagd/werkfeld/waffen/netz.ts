/**
 * Netzwerfer unter dem Oberlicht: vier Haken am Rahmen, zwei Leuchtfäden über Kreuz. Der Wimpel oben zeigt, woher es weht, und vom Bogen ist nur der Anfang zu sehen; den
 * Rest schätzt man. Ist ein Faden am ersten Haken fest, läuft er bis zur Waffe.
 */
import { fadenort, hakenort, vorhalt } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/netz';
import type { NetzAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../../farben';
import type { Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { kette, pocht } from '../regung';
import { aufFeld, prallt, QUADRAT, type Waffenbau } from './gemeinsam';

const HAKEN = [0, 1, 2, 3] as const, PUNKTE = [0.14, 0.23, 0.32, 0.41, 0.5, 0.59] as const, GLIEDER = 12;
interface Teile { haken: Teil[]; ring: Teil; punkte: Teil[]; faeden: Teil[][]; fliegt: Teil; faellt: Teil; wimpel: Teil[]; wind: Teil[] }

export const netzbau: Waffenbau<NetzAufgabe, Teile> = {
  weise: 'schuss', flug: 0.26, fenster: QUADRAT,
  richtig: (a) => (a.fest < a.reihe.length ? vorhalt(a, hakenort(a.reihe[a.fest]!)) : null),
  baue(m, f) {
    const { x, y, b, h } = f, rand = 24, oben = y + h * 0.1, hoch = h * 0.8;
    m.stueck(() => {
      m.pappe(eckig(x - 46, y - 14, b + 92, h + 38, 8), { farbe: '#e8c9a6', muster: 'flur' }, { z: 1, dick: 3 });
      m.blatt(eckig(x, oben, b, hoch), { farbe: '#a7d5ea', licht: [0.15, 0.1] }, 2);
      for (const [cx, cy, r] of [[0.2, 0.3, 22], [0.31, 0.26, 28], [0.43, 0.31, 20], [0.66, 0.6, 18], [0.76, 0.56, 25], [0.87, 0.61, 17]] as const) m.rund(x + b * cx, oben + hoch * cy, 2.4, [[0, 0], [r, 0], [r, 0.3], [0, 0.3]], { farbe: FARBE.creme, linie: 0 });
      m.strich(`M${x + b * 0.6} ${oben + hoch * 0.24}q8 -8 14 0q6 -8 14 0`, FARBE.tinte, 2.6, 3);
    });
    m.stueck(() => {
      m.pappe(`${eckig(x - rand, oben - rand, b + 2 * rand, hoch + 2 * rand, 7)}${eckig(x, oben, b, hoch)}`, { farbe: '#b98a55', muster: 'dielen' }, { z: 24, dick: 22 });
      // Der offene Flügel hängt links herunter.
      m.pappe(`M${x - rand - 4} ${oben - 10}L${x - rand - 30} ${oben + 8}V${oben + hoch - 6}L${x - rand - 4} ${oben + hoch + 10}Z`, { farbe: '#cfe6ee', muster: 'stift' }, { z: 26, dick: 6 });
    });
    const faden = { farbe: '#9dffb8', licht: [0.9, 1] as const, linie: 0.8 };
    return {
      haken: m.teile('haken', HAKEN, () => { m.rund(0, 0, 0, [[0, 0], [15, 0], [13, 5], [0, 6]], '#e0a93a', { ecken: 14 }); m.schlauch('M0 2V-9A9 9 0 1 1 9 0', 4.4, '#f3cf6d', { z: 11, ecken: 8 }); }),
      ring: m.teil('ring', () => { m.strich(oval(0, 0, 32), FARBE.tinte, 11, 0); m.strich(oval(0, 0, 32), { farbe: '#fff6cf', licht: [0.5, 0.5] }, 6.5, 1); }),
      punkte: m.teile('punkt', PUNKTE, (_, i) => m.kugel(0, 0, 0, 7.4 - i * 0.8, { farbe: '#dcffe6', licht: [0.6, 0.6], linie: 1.2 }, { ecken: 9 })),
      faeden: [0, 1].map((nr) => m.teile(`faden-${nr}`, Array.from({ length: GLIEDER }), () => m.schlauch('M-5 0H5', 4.2, faden, { ecken: 7 }))),
      fliegt: m.teil('fliegt', () => { m.kugel(0, 0, 0, 10, faden, { ecken: 10 }); m.schein(0, 0, 8, 26, 26, '#9dffb8', 0.8); }), faellt: m.teil('faellt', () => m.kugel(0, 0, 0, 10, faden, { ecken: 10 })),
      // Ein Windsack, drei Ringel lang; je stärker es weht, desto waagrechter steht er.
      wimpel: m.teile('wimpel', [0, 1, 2], (_, i) => m.schlauch('M0 0H20', (k) => 10 - i * 2.2 - 2 * k, i % 2 ? FARBE.creme : FARBE.terrakotta, { ecken: 10 })),
      wind: m.teile('wind', [0, 1], () => m.strich('M-22 0Q-11 -8 0 0T22 0', { farbe: '#ffffff', licht: [0.3, 0.3] }, 4, 0)),
    };
  },
  male({ haken, ring, punkte, faeden, fliegt, faellt, wimpel, wind }, { a, t, ziel, schuss, muendung, fertig, sanft }, f) {
    HAKEN.forEach((nr) => { const o = aufFeld(f, hakenort(nr)); haken[nr]!.setze(o.x, o.y, { z: 25 }); });
    if (!a) { for (const e of [ring, ...punkte, ...faeden.flat(), fliegt, faellt, ...wimpel, ...wind]) e.weg(); return; }
    const inDerLuft = schuss !== null && schuss.k < 1, fest = a.fest - (inDerLuft && schuss.trifft ? 1 : 0), dran = a.reihe[a.fest];
    if (dran === undefined || fertig) ring.weg(); else { const o = aufFeld(f, hakenort(dran)); ring.setze(o.x, o.y, { z: 34, s: sanft ? 1 : pocht(t, 0.1) }); }
    // Der Faden kommt aus der Waffe und nicht aus dem Rand des Fensters: Am Anfang wird seine Bahn dorthin gezogen.
    const bahn = (auf: { x: number; y: number }, k: number): { x: number; y: number; z: number } => { const o = aufFeld(f, fadenort(a, auf, k)), u = (1 - k) ** 3; return { x: o.x + (muendung.x - o.x) * u, y: o.y + (muendung.y - o.y) * u, z: 30 + (muendung.z - 30) * (1 - k) }; };
    if (!inDerLuft && !fertig && a.fest < a.reihe.length) PUNKTE.forEach((k, i) => { const p = bahn(ziel, k); punkte[i]!.setze(p.x, p.y, { z: p.z }); }); else for (const p of punkte) p.weg();
    faeden.forEach((glieder, nr) => {
      const erst = a.reihe[nr * 2]!, zweit = a.reihe[nr * 2 + 1]!, sitzt = fest - nr * 2, von = aufFeld(f, hakenort(erst));
      if (sitzt <= 0) { for (const g of glieder) g.weg(); return; }
      const auf = sitzt >= 2 ? { ...aufFeld(f, hakenort(zweit)), z: 36 } : inDerLuft ? bahn(schuss.ziel, Math.min(1, schuss.k)) : muendung, haengt = sitzt >= 2 ? 0 : 26;
      kette(glieder, (k) => [von.x + (auf.x - von.x) * k, von.y + (auf.y - von.y) * k + haengt * Math.sin(Math.PI * k)], (k) => 36 + nr * 5 + (auf.z - 36) * k, sanft ? 1 : 1 + 0.12 * Math.sin(t * 9 + nr));
    });
    if (inDerLuft) { const p = bahn(schuss.ziel, schuss.k); fliegt.setze(p.x, p.y, { z: p.z }); } else fliegt.weg();
    if (schuss && !schuss.trifft) prallt(faellt, aufFeld(f, fadenort(a, schuss.ziel, 1)), schuss.seit - netzbau.flug, sanft, 30); else faellt.weg();
    // Der Sack hängt an der Oberkante in der Mitte.
    const seite = Math.sign(a.wind), stark = Math.abs(a.wind) / 0.13, w = (90 - 74 * stark) * (sanft ? 1 : 1 + 0.08 * Math.sin(t * 5)), anker = { x: f.x + f.b / 2, y: f.y + f.h * 0.1 }, rad = (w * Math.PI) / 180;
    wimpel.forEach((g, i) => g.setze(anker.x + seite * Math.cos(rad) * 19 * i, anker.y + Math.sin(rad) * 19 * i, { z: 34, dreh: seite > 0 ? w : 180 - w }));
    wind.forEach((g, i) => { const k = sanft ? 0.5 : (t * (0.35 + stark * 0.3) + i * 0.5) % 1; g.setze(f.x + f.b * (0.5 + seite * (k - 0.5) * 0.8), f.y + f.h * (0.42 + i * 0.22), { z: 6, s: Math.sin(Math.PI * k), wende: seite > 0 ? 0 : 180 }); });
  },
};
