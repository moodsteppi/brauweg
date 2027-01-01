/** Pfropfenschießer am Abflussrohr: Man schaut in das Rohr hinein, und das Wasser kommt einem entgegen, mal nach hier, mal nach dort. Dagegen hält man vor. */
import { strom } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/pfropfen';
import type { PfropfenAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../../farben';
import type { Modell, Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { plopp } from '../regung';
import { aufFeld, prallt, QUADRAT, unterwegs, type Waffenbau } from './gemeinsam';

const { anzahl, trifft } = SPIEL.pfropfen;
/** Halbmesser des Rohrs, und wo darin die drei Korken stecken. */
const ROHR = 0.27, STECKT = [{ x: -0.09, y: 0.075 }, { x: 0.095, y: 0.06 }, { x: 0, y: -0.095 }] as const;
const SCHWALL = Array.from({ length: 9 }, (_, i) => i), SPRITZER = Array.from({ length: 8 }, (_, i) => i);
interface Teile { schwall: Teil[]; spritzer: Teil[]; korken: Teil[]; fliegt: Teil; faellt: Teil; ziel: Teil }

const korken = (m: Modell, r: number): void => { m.schatten(5, 7, 0, r * 1.2, r * 1.2, 0.35); m.rund(0, 0, 0, [[0, 0], [r * 0.86, 0], [r, 16], [r * 0.94, 20], [0, 20]], { farbe: FARBE.senf, muster: 'pappe' }, { ecken: 18 }); m.strich(oval(0, 0, r * 0.55), '#a8762e', 3, 20.6); for (const [x, y] of [[-0.3, 0.2], [0.25, -0.35], [0.4, 0.3]] as const) m.blatt(oval(x * r, y * r, 2.6), '#8d5f22', 20.8); };

export const pfropfenbau: Waffenbau<PfropfenAufgabe, Teile> = {
  weise: 'schuss', flug: 0.22, fenster: QUADRAT,
  richtig(a, zeit) { const { x, y } = strom(a, zeit + 0.05); return { x: 0.5 - x, y: 0.5 - y }; },
  baue(m, f) {
    const cx = f.x + f.b / 2, cy = f.y + f.h / 2, r = ROHR * f.b;
    m.stueck(() => {
      m.pappe(eckig(f.x - 40, f.y - 16, f.b + 80, f.h + 40, 10), { farbe: '#9db7a0', muster: 'kueche' }, { z: 1, dick: 3 });
      // Der Flansch mit seinen Schrauben, darin das Rohr und ganz hinten das Licht von draußen.
      m.rund(cx, cy, 3, [[0, 0], [r * 1.42, 0], [r * 1.42, 9], [r * 1.3, 12], [r * 1.06, 12], [0, 12]], { farbe: '#8d9da1', muster: 'stift' }, { ecken: 30 });
      m.rund(cx, cy, 14, [[r * 1.02, 0], [r * 1.14, 0], [r * 1.14, 12], [r * 1.02, 12]], '#c3cfd2', { ecken: 30 });
      for (let i = 0; i < 8; i++) { const w = (i / 8) * 2 * Math.PI + 0.2; m.rund(cx + Math.cos(w) * r * 1.28, cy + Math.sin(w) * r * 1.28, 15, [[0, 0], [7, 0], [6, 5], [0, 6]], '#5f6d71', { ecken: 6 }); }
      for (const [k, farbe] of [[1.02, '#3f5a66'], [0.82, '#2f4650'], [0.62, '#22343c'], [0.42, '#172429']] as const) m.rund(cx, cy, 15.2 + (1.02 - k) * 2, [[0, 0], [r * k, 0], [r * k, 0.2], [0, 0.2]], { farbe, linie: k > 1 ? 1.4 : 0 }, { ecken: 28 });
    });
    return {
      schwall: m.teile('schwall', SCHWALL, (i) => { const g = r * (0.32 + 0.045 * i); m.rund(0, 0, 0, [[0, 0], [g, 0], [g * 0.9, 5], [g * 0.4, 8], [0, 8]], { farbe: i % 2 ? '#7cc4e2' : '#5fb0d6', linie: 0.9, licht: [0.1, 0.15] }, { ecken: 16 }); m.strich(`M${-g * 0.5} ${-g * 0.3}Q0 ${-g * 0.75} ${g * 0.5} ${-g * 0.3}`, '#e3f5fc', 4, 8.5); }),
      spritzer: m.teile('spritzer', SPRITZER, () => m.kugel(0, 0, 0, 7, { farbe: '#a9dcf0', linie: 0.9, licht: [0.2, 0.2] }, { ecken: 8 })),
      korken: m.teile('korken', STECKT, () => korken(m, r * 0.42)), fliegt: m.teil('fliegt', () => korken(m, r * 0.42)), faellt: m.teil('faellt', () => korken(m, r * 0.42)),
      // Hier muss er hin: ein heller Ring mitten im Rohr.
      ziel: m.teil('ziel', () => { m.strich(oval(0, 0, trifft * f.b), FARBE.tinte, 8, 0); m.strich(oval(0, 0, trifft * f.b), { farbe: '#fff6cf', licht: [0.5, 0.5] }, 4.4, 1); }),
    };
  },
  male({ schwall, spritzer, korken: drin, fliegt, faellt, ziel: ring }, { a, zeit, t, schuss, muendung, fertig, sanft }, f) {
    const mitte = aufFeld(f, { x: 0.5, y: 0.5 });
    if (!a) { for (const e of [...schwall, ...spritzer, ...drin, fliegt, faellt, ring]) e.weg(); return; }
    const inDerLuft = schuss !== null && schuss.k < 1, steckt = a.drin - (inDerLuft && schuss.trifft ? 1 : 0), weg = strom({ ...a, drin: steckt }, zeit), dicht = fertig && !inDerLuft, kraft = 1 - steckt / anzahl;
    // Der Schwall ist eine Kette von Scheiben, die einem entgegenkommt und sich dabei zur Seite legt.
    schwall.forEach((g, i) => {
      if (dicht) { g.weg(); return; }
      const k = (i + (sanft ? 0.5 : (t * 5) % 1)) / SCHWALL.length, s = (0.62 + 0.38 * kraft) * (k > 0.86 ? (1 - k) / 0.14 : 1);
      g.setze(mitte.x + weg.x * f.b * 1.15 * k * k ** 0.4, mitte.y + weg.y * f.h * 1.15 * k * k ** 0.4, { z: 18 + 62 * k, s });
    });
    spritzer.forEach((g, i) => {
      if (dicht || sanft) { g.weg(); return; }
      const k = (t * 1.9 + i / SPRITZER.length) % 1, w = i * 2.4 + Math.floor(t * 1.9 + i / SPRITZER.length) * 1.3, r = 20 + 34 * k;
      g.setze(mitte.x + weg.x * f.b * (0.9 + 0.7 * k) + Math.cos(w) * r, mitte.y + weg.y * f.h * (0.9 + 0.7 * k) + Math.sin(w) * r + 40 * k * k, { z: 74 + 16 * k, s: (1 - k) * (0.5 + 0.6 * kraft) });
    });
    drin.forEach((g, nr) => {
      if (nr >= steckt) { g.weg(); return; }
      const p = STECKT[nr]!, neu = schuss?.trifft && nr === schuss.nr ? plopp(schuss.seit - pfropfenbau.flug + 0.05, 0.2) : 1;
      g.setze(mitte.x + p.x * f.b, mitte.y + p.y * f.h, { z: 20 + nr * 3 + 20 * (1 - neu), dreh: nr * 70 });
    });
    if (dicht) ring.weg(); else ring.setze(mitte.x, mitte.y, { z: 84 });
    if (inDerLuft) {
      // Erst fliegt er, wohin gezielt war, dann nimmt ihn das Wasser mit.
      const drift = strom({ ...a, drin: schuss.nr }, schuss.um), k = schuss.k, p = unterwegs(muendung, { ...aufFeld(f, schuss.ziel), z: 40 }, k);
      fliegt.setze(p.x + drift.x * f.b * k * k, p.y + drift.y * f.h * k * k, { z: p.z, dreh: sanft ? 0 : 400 * k });
    } else fliegt.weg();
    if (schuss && !schuss.trifft) { const drift = strom({ ...a, drin: schuss.nr }, schuss.um); prallt(faellt, aufFeld(f, { x: schuss.ziel.x + drift.x, y: schuss.ziel.y + drift.y }), schuss.seit - pfropfenbau.flug, sanft, 44); } else faellt.weg();
  },
};
