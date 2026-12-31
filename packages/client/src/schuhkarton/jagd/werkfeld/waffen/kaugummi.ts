/**
 * Kaugummikanone am Rolltor: Das Blech ist an drei Stellen aufgerissen, jede anders groß, und dahinter ist Himmel. Solange man hält, wächst am Fadenkreuz eine Blase. So groß wie das
 * Loch bleibt sie darin kleben; eine zu kleine trudelt hindurch, und eine zu große platzt einem ins Gesicht.
 */
import { blase } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/kaugummi';
import type { KaugummiAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Modell, Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { plopp } from '../regung';
import { aufFeld, FAELLT, QUADRAT, strahle, type Waffenbau } from './gemeinsam';

const { beginnt, waechst, orte } = SPIEL.kaugummi, NR = orte.map((_, i) => i);
const ROSA = '#ff8fbe', HELL = '#ffc4dd', DUNKEL = '#e0609a', BLECH = '#86a4d4', TIEF = '#5f7fb5';
/** So groß sind Loch und Blase gebaut (Halbmesser); gestellt werden sie im Maß der Regel. */
const BAU = 60;
/** So tief sitzt das Blech, so weit davor hängt die Blase, und so lange klebt ein Klecks auf der Scheibe (s). */
const VORN = 8, DAVOR = 30, KLECKS = 0.7;
interface Teile { loecher: Teil[]; stopfen: Teil[]; blase: Teil; faden: Teil; klein: Teil; klecks: Teil; demo: { ab: number | null } }

/** Rund, aber ausgefranst: `zacken` weit nach außen, nie nach innen. */
const riss = (r: number, zacken: number, nr: number): string => `M${Array.from({ length: 26 }, (_, i) => { const w = (i / 26) * 2 * Math.PI, d = r * (1 + (i % 2 ? zacken * (0.55 + 0.45 * Math.sin(nr * 2.3 + i * 1.9)) : 0)); return `${(Math.cos(w) * d).toFixed(1)} ${(Math.sin(w) * d).toFixed(1)}`; }).join('L')}Z`;
/** Eine Blase: prall, mit zwei Lichtern darauf. `flach`: wie weit sie vorsteht. */
function ballon(m: Modell, r: number, flach: number): void {
  m.kugel(0, 0, 0, r, { farbe: ROSA, linie: 2.2, licht: [0.18, 0.25] }, { ecken: 22, rz: r * flach });
  m.bei(-r * 0.36, -r * 0.42, {}, () => { m.blatt(oval(0, 0, r * 0.26, r * 0.15), { farbe: '#ffffff', licht: [0.5, 0.6] }, r * flach * 0.86); m.blatt(oval(r * 0.36, -r * 0.1, r * 0.08), { farbe: '#ffffff', licht: [0.5, 0.6] }, r * flach * 0.9); });
}

export const kaugummibau: Waffenbau<KaugummiAufgabe, Teile> = {
  weise: 'griff', flug: 0, fenster: QUADRAT,
  richtig(a) { const nr = a.voll.indexOf(false); return nr < 0 ? null : a.loecher[nr]!; },
  baue(m, f) {
    const { x, y, b, h } = f, rand = b * 0.12, lamelle = (h + 2 * rand) / 5;
    m.stueck(() => {
      // Fünf Lamellen vom Rolltor, jede mit einem Knick aus Licht und einem aus Schatten.
      m.pappe(eckig(x - rand, y - rand, b + 2 * rand, h + 2 * rand, 12), { farbe: BLECH, muster: 'stift' }, { z: VORN, dick: 6, rand: TIEF });
      for (let i = 0; i < 5; i++) {
        const oben = y - rand + i * lamelle;
        m.blatt(eckig(x - rand + 3, oben + lamelle * 0.12, b + 2 * rand - 6, lamelle * 0.2, 4), '#a5bfe6', VORN + 0.6, 0);
        if (i) m.blatt(eckig(x - rand + 2, oben - lamelle * 0.05, b + 2 * rand - 4, lamelle * 0.1, 3), TIEF, VORN + 0.6, 0);
      }
      for (const [u, v] of [[-0.06, -0.06], [1.06, -0.06], [-0.06, 1.06], [1.06, 1.06]] as const) m.blatt(oval(x + u * b, y + v * h, b * 0.018), '#c3cfd2', VORN + 1.4, 1.2);
    });
    return {
      loecher: m.teile('loch', NR, (nr) => {
        // Außen das umgebogene Blech, dann die dunkle Kante, und innen der Himmel mit einer Wolke. Der Himmel ist genau so groß wie das Loch der Regel.
        m.blatt(riss(BAU * 1.12, 0.3, nr), '#c9d9f2', 1.2, 2); m.blatt(riss(BAU * 1.05, 0.1, nr + 4), '#2d2a32', 2.2, 0); m.blatt(oval(0, 0, BAU), { farbe: '#bfe3f2', licht: [0.35, 0.3] }, 3.2, 1.6);
        for (const [u, v, g] of [[-0.3, 0.26, 0.24], [0.02, 0.18, 0.32], [0.36, 0.28, 0.22]] as const) m.blatt(oval(u * BAU, v * BAU, g * BAU, g * BAU * 0.8), { farbe: '#ffffff', licht: [0.3, 0.3] }, 4, 0);
      }),
      stopfen: m.teile('stopfen', NR, () => { m.blatt(riss(BAU * 1.16, 0.14, 7), DUNKEL, 4.6, 0); ballon(m, BAU * 1.1, 0.34); }),
      blase: m.teil('blase', () => ballon(m, BAU, 0.42)), klein: m.teil('klein', () => ballon(m, BAU, 0.6)),
      faden: m.teil('faden', () => m.schlauch('M0 0V-10', 4.5, HELL, { ecken: 7 })),
      klecks: m.teil('klecks', () => {
        m.blatt(`M${Array.from({ length: 30 }, (_, i) => { const w = (i / 30) * 2 * Math.PI, d = BAU * (i % 3 === 0 ? 1.5 + 0.3 * Math.sin(i * 2.7) : 0.92); return `${(Math.cos(w) * d).toFixed(1)} ${(Math.sin(w) * d).toFixed(1)}`; }).join('L')}Z`, { farbe: ROSA, licht: [0.2, 0.3] }, 0, 2.6);
        m.blatt(oval(-BAU * 0.3, -BAU * 0.34, BAU * 0.24, BAU * 0.13), { farbe: '#ffffff', licht: [0.5, 0.6] }, 1.2);
        for (const [u, v, g] of [[-1.75, 0.5, 0.17], [1.72, -0.62, 0.2], [0.9, 1.6, 0.15], [-0.8, -1.7, 0.18]] as const) m.blatt(oval(u * BAU, v * BAU, g * BAU), { farbe: ROSA, licht: [0.2, 0.3] }, 0.6, 1.8);
      }),
      demo: { ab: null },
    };
  },
  male({ loecher, stopfen, blase: ballonteil, faden, klein, klecks, demo }, { a, zeit, t, ziel, haelt, muendung, fertig, sanft }, f) {
    if (!a) { for (const e of [...loecher, ...stopfen, ballonteil, faden, klein, klecks]) e.weg(); return; }
    const { letzte } = a, seit = letzte ? zeit - letzte.um : Infinity, mass = (r: number): number => (r * f.b) / BAU;
    for (const nr of NR) {
      const l = a.loecher[nr]!, o = aufFeld(f, l), eben = letzte?.wie === 'sitzt' && Math.hypot(letzte.x - l.x, letzte.y - l.y) < 1e-3;
      loecher[nr]!.setze(o.x, o.y, { z: VORN, s: mass(l.r) });
      if (a.voll[nr]) stopfen[nr]!.setze(o.x, o.y, { z: VORN, s: mass(l.r) * (eben && !sanft && !fertig ? plopp(seit + 0.05, 0.3) : 1) }); else stopfen[nr]!.weg();
    }
    // Solange noch niemand etwas tat, wächst beim Vormachen auch eine, und sie passt.
    const vor = haelt && a.seit === null && letzte === null && !a.voll.some(Boolean), nr = a.voll.indexOf(false);
    if (!vor) demo.ab = null; else demo.ab ??= t;
    const r = a.seit !== null ? blase(a, zeit) : vor ? Math.min(a.loecher[nr]?.r ?? 0, beginnt + waechst * (t - demo.ab!)) : 0, da = aufFeld(f, ziel);
    if (r > 0 && !fertig) {
      const w = sanft ? 0 : 0.03 * Math.sin(t * 17);
      ballonteil.setze(da.x, da.y, { z: DAVOR, s: mass(r), sx: 1 + w, sy: 1 - w });
      strahle(faden, muendung, { ...da, z: DAVOR }, 1);
    } else { ballonteil.weg(); faden.weg(); }

    klein.weg(); klecks.weg();
    if (letzte && seit >= 0) {
      const o = aufFeld(f, letzte), k = seit / FAELLT;
      // Durch das Loch hindurch: Sie wird rasch kleiner und trudelt davon.
      if (letzte.wie === 'durch' && k < 1) klein.setze(o.x + (sanft ? 0 : 10 * Math.sin(seit * 14) * k), o.y + 16 * k * k, { z: VORN + 8, s: mass(letzte.r) * (1 - 0.88 * k), dreh: sanft ? 0 : 260 * seit });
      // Neben dem Loch prallt sie ab und fällt hinunter.
      if (letzte.wie === 'daneben' && k < 1) klein.setze(o.x + 46 * seit, o.y - 60 * seit + 560 * seit * seit, { z: DAVOR + 40 * seit, dreh: sanft ? 0 : 520 * seit, s: mass(letzte.r) * (1 - 0.5 * k) });
      if (letzte.wie === 'platzt' && seit < KLECKS) { const u = seit / KLECKS; klecks.setze(f.x + f.b / 2, f.y + f.h * (0.5 + 0.12 * u * u), { z: 96, s: (sanft ? 0.9 : 1.5) * (f.b / 262) * plopp(seit + 0.03, 0.16) * (u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1), dreh: 12 }); }
    }
  },
};
