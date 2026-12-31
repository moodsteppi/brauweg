/** Schweißstrahler am Lüftungsgitter: zwei Bleche mit einer krummen Fuge. Hinter dem Brenner bleibt eine Naht aus Perlen, die erst glüht und dann abkühlt. */
import { nahthoehe } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/schweiss';
import type { SchweissAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Feld } from '../lage';
import type { Teil } from '../modell';
import { eckig } from '../pfad';
import { aufFeld, type Waffenbau } from './gemeinsam';

const PERLEN = 26, STUFEN = 40;
interface Teile { fuge: Teil[]; perlen: Teil[]; glut: Teil[]; pfeil: Teil }

export const schweissbau: Waffenbau<SchweissAufgabe, Teile> = {
  weise: 'strahl', flug: 0,
  // Hochkant bleibt am Rand etwas frei: Die Fuge beginnt links, und wer am Bildrand ansetzt, wischt am Handy leicht zurück.
  fenster: { quer: { x: 170, y: 40, b: 380, h: 250 }, hoch: { x: 204, y: -66, b: 312, h: 324 } },
  // Er fährt von allein; führen lässt er sich nur auf und ab.
  kreuz: (a, { y }) => ({ x: a.weit, y }),
  richtig: (a) => ({ x: a.weit, y: nahthoehe(a, a.weit) }),
  baue(m, f) {
    const { x, y, b, h } = f;
    m.stueck(() => {
      // Der Schacht in der Wand mit seinem Rahmen, dahinter ist es dunkel.
      m.pappe(eckig(x - 42, y - 32, b + 84, h + 66, 10), { farbe: '#c9dcb4', muster: 'wohnen' }, { z: 1, dick: 3 });
      m.pappe(eckig(x - 28, y - 20, b + 56, h + 42, 8), { farbe: '#8d9da1', muster: 'stift' }, { z: 6, dick: 6 });
      for (const [sx, sy] of [[-18, -10], [b + 18, -10], [-18, h + 12], [b + 18, h + 12]] as const) { m.rund(x + sx, y + sy, 6, [[0, 0], [6.5, 0], [5, 3], [0, 3.4]], '#5f6d71', { ecken: 10 }); }
      m.pappe(eckig(x - 10, y - 4, b + 20, h + 10, 4), { farbe: '#a9b8bc', muster: 'stift' }, { z: 9, dick: 4 });
      for (let i = 0; i < 5; i++) for (const u of [0.1, 0.9]) m.strich(`M${x + b * (0.14 + i * 0.18)} ${y + h * u}h34`, '#7f8f94', 6, 9.6);
    });
    const kugel = (r: number, farbe: string, licht = 0) => (): void => m.kugel(0, 0, 0, r, { farbe, linie: 0.9, licht: [licht, licht] }, { ecken: 9, rz: r * 0.7 });
    return {
      // Die Fuge ist aus Stücken, weil sie in jeder Runde anders läuft.
      fuge: m.teile('fuge', Array.from({ length: STUFEN }), () => { m.strich('M-6 0H6', '#241d20', 17, 0, true); m.strich('M-6 -9H6M-6 9H6', '#6b7a7f', 3, 0.3, true); }),
      perlen: m.teile('perle', Array.from({ length: PERLEN }), kugel(10.5, '#9aa9ae')), glut: m.teile('glut', Array.from({ length: PERLEN }), kugel(11.5, '#ff9a3a', 0.8)),
      pfeil: m.teil('pfeil', () => m.pappe('M-15 -7H2V-17L20 0L2 17V7H-15Z', { farbe: '#ffe08a', licht: [0.3, 0.3] }, { z: 4, dick: 5 })),
    };
  },
  male({ fuge, perlen, glut, pfeil }, { a, zeit, t, haelt, fertig, sanft }, f) {
    if (!a) { for (const e of [...fuge, ...perlen, ...glut, pfeil]) e.weg(); return; }
    legeFuge(fuge, a, f);
    perlen.forEach((p, i) => {
      const u = (i + 0.5) / PERLEN, o = aufFeld(f, { x: u, y: nahthoehe(a, u) }), da = u <= a.weit, warm = da && !fertig && a.weit - u < 0.16;
      if (da && !warm) p.setze(o.x, o.y, { z: 13, s: 0.94 + 0.1 * Math.sin(i * 2.3) }); else p.weg();
      if (warm) glut[i]!.setze(o.x, o.y, { z: 13.5, s: 1 + (sanft ? 0 : 0.08 * Math.sin(t * 20 + i)) }); else glut[i]!.weg();
    });
    // Steht er, zeigt ein Pfeil, wohin es weitergeht.
    if (haelt || fertig || a.weit > 0.94) { pfeil.weg(); return; }
    const u = Math.min(0.98, a.weit + 0.1), p = aufFeld(f, { x: u, y: nahthoehe(a, u) }), v = aufFeld(f, { x: u + 0.02, y: nahthoehe(a, u + 0.02) });
    pfeil.setze(p.x + (sanft ? 0 : 6 * Math.sin(zeit * 6)), p.y, { z: 22, dreh: (Math.atan2(v.y - p.y, v.x - p.x) * 180) / Math.PI });
  },
};
function legeFuge(fuge: readonly Teil[], a: SchweissAufgabe, f: Feld): void {
  fuge.forEach((g, i) => {
    const p = aufFeld(f, { x: i / STUFEN, y: nahthoehe(a, i / STUFEN) }), q = aufFeld(f, { x: (i + 1) / STUFEN, y: nahthoehe(a, (i + 1) / STUFEN) });
    g.setze((p.x + q.x) / 2, (p.y + q.y) / 2, { z: 10.5 + (i % 2) * 0.1, dreh: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI, sx: (Math.hypot(q.x - p.x, q.y - p.y) + 4) / 12 });
  });
}
