/**
 * Magnetkanone vor der Katzenklappe. Quer über der Öffnung liegen drei Plätze für drei Platten; die nächste hängt am Strahl und schwingt neben der Stelle, auf die man zielt.
 * Höher und tiefer spielt keine Rolle, darum bleibt das Fadenkreuz auf der Höhe ihres Platzes.
 */
import { pendel } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/magnet';
import type { MagnetAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../../farben';
import type { Feld } from '../lage';
import type { Modell, Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { plopp } from '../regung';
import { aufFeld, prallt, QUADRAT, strahle, type Waffenbau } from './gemeinsam';

/** Mitte jedes Platzes, von unten nach oben. */
const PLATZ = [0.76, 0.52, 0.28] as const;
const HOCH = 0.225;
const { trifft, platten: ZAHL } = SPIEL.magnet;

interface Teile { platte: Teil; fest: Teil[]; faellt: Teil; seil: Teil; marke: Teil }
function platte(m: Modell, f: Feld): void {
  const b = f.b * 0.36, h = f.h * HOCH;
  m.pappe(eckig(-b / 2, -h / 2, b, h, 9), { farbe: '#b7c5ca', muster: 'stift' }, { z: 14, dick: 12 });
  m.pappe(eckig(-b / 2 + 9, -h / 2 + 9, b - 18, h - 18, 6), { farbe: '#d3dde0', muster: 'stift' }, { z: 16, dick: 3, linie: 1 });
  for (const x of [-1, 1]) for (const y of [-1, 1]) m.rund(x * (b / 2 - 16), y * (h / 2 - 15), 16, [[0, 0], [6, 0], [5, 3], [0, 4]], '#7e8f95', { ecken: 10 });
  // Der Ring, an dem sie hängt.
  m.strich(oval(0, 0, 17), '#d8402f', 7, 17.2);
}

export const magnetbau: Waffenbau<MagnetAufgabe, Teile> = {
  weise: 'schuss', flug: 0.14, fenster: QUADRAT,
  kreuz: (a, { x }) => ({ x, y: PLATZ[Math.min(a.treffer, ZAHL - 1)]! }),
  richtig: (a, zeit) => ({ x: 0.5 - pendel(a, zeit), y: PLATZ[Math.min(a.treffer, ZAHL - 1)]! }),
  baue(m, f) {
    const mitte = f.x + f.b / 2, b = f.b * 0.3, oben = f.y + f.h * 0.13, unten = f.y + f.h * 0.9;
    m.stueck(() => {
      // Die Haustür, darin die Öffnung mit ihrem hellen Rahmen und dahinter der Garten im Dunkeln.
      m.schatten(mitte + 8, f.y + f.h / 2 + 12, 0, f.b * 0.62, f.h * 0.62, 0.35, 'kasten');
      m.pappe(eckig(f.x - 26, f.y - 10, f.b + 52, f.h + 34, 10), { farbe: '#4f8a97', muster: 'tischholz' }, { z: 4, dick: 6 });
      const loch = `M${mitte - b / 2 - 12} ${unten + 8}V${oben + 40}Q${mitte - b / 2 - 12} ${oben - 12} ${mitte} ${oben - 12}Q${mitte + b / 2 + 12} ${oben - 12} ${mitte + b / 2 + 12} ${oben + 40}V${unten + 8}Z`;
      m.pappe(loch, { farbe: FARBE.creme, muster: 'stift' }, { z: 6, dick: 3 });
      m.blatt(`M${mitte - b / 2} ${unten}V${oben + 40}Q${mitte - b / 2} ${oben} ${mitte} ${oben}Q${mitte + b / 2} ${oben} ${mitte + b / 2} ${oben + 40}V${unten}Z`, { farbe: '#26424a' }, 6.6, 1.4);
      m.blatt(`M${mitte - b / 2} ${unten}V${unten - 46}Q${mitte - 12} ${unten - 74} ${mitte + b / 2} ${unten - 52}V${unten}Z`, { farbe: '#3d6b45' }, 6.9);
      m.rund(mitte + b * 0.2, oben + 52, 7, [[0, 0], [11, 0], [11, 0.4], [0, 0.4]], { farbe: '#ffe9a8', linie: 0, licht: [0.6, 0.6] });
    });
    m.stueck(() => {
      // Eine Pfote über der Klappe: hier geht sonst die Katze durch.
      m.blatt(oval(f.x + 26, f.y + 40, 11, 9), FARBE.creme, 4.6);
      for (const [x, y] of [[-12, -13], [-4, -18], [5, -18], [13, -12]] as const) m.blatt(oval(f.x + 26 + x, f.y + 40 + y, 4.4), FARBE.creme, 4.6);
    });
    return {
      platte: m.teil('platte', () => { m.schatten(9, 14, 0, f.b * 0.22, f.h * 0.14, 0.35, 'kasten'); platte(m, f); }), faellt: m.teil('faellt', () => platte(m, f)),
      fest: m.teile('fest', PLATZ, () => platte(m, f)),
      seil: m.teil('seil', () => m.schlauch('M-5 0H5', 3, { farbe: '#ff8f7a', licht: [0.8, 1], linie: 0 }, { ecken: 6 })),
      // Zwei Kerben, zwischen die sie muss.
      marke: m.teil('marke', () => { for (const s of [-1, 1]) m.pappe(`M${s * (f.b * (0.18 + trifft * 0.9) + 22)} -13L${s * (f.b * (0.18 + trifft * 0.9))} 0L${s * (f.b * (0.18 + trifft * 0.9) + 22)} 13Z`, { farbe: FARBE.senf, licht: [0.2, 0.3] }, { z: 9, dick: 4 }); }),
    };
  },
  male(teile, { a, zeit, ziel, schuss, muendung, fertig, t, sanft }, f) {
    const { platte: p, fest, faellt, seil, marke } = teile;
    if (!a) { for (const e of [p, faellt, seil, marke, ...fest]) e.weg(); return; }
    const sitzt = schuss?.trifft ? schuss.nr : -1;
    fest.forEach((e, nr) => {
      if (nr >= a.treffer) { e.weg(); return; }
      // Der letzte rutscht vom Schuss her auf seinen Platz und schlägt an.
      const k = nr === sitzt && schuss ? Math.min(1, schuss.k) : 1, hier = aufFeld(f, { x: 0.5, y: PLATZ[nr]! }), von = nr === sitzt && schuss ? aufFeld(f, { x: schuss.ziel.x + pendel({ ...a, treffer: nr }, schuss.um), y: PLATZ[nr]! }) : hier;
      e.setze(von.x + (hier.x - von.x) * k, hier.y, { z: 60 * (1 - k) + nr * 1.5, s: k < 1 ? 1.08 : 1 + (sanft ? 0 : 0.06 * (1 - plopp(schuss && nr === sitzt ? schuss.seit - magnetbau.flug : 1))) });
    });
    if (schuss && !schuss.trifft) prallt(faellt, aufFeld(f, { x: schuss.ziel.x + pendel(a, schuss.um), y: PLATZ[Math.min(a.treffer, ZAHL - 1)]! }), schuss.seit, sanft, 40); else faellt.weg();
    if (fertig || a.treffer >= ZAHL) { p.weg(); seil.weg(); marke.weg(); return; }
    const y = PLATZ[a.treffer]!, o = aufFeld(f, { x: ziel.x + pendel(a, zeit), y }), neu = schuss ? Math.min(1, Math.max(0, (schuss.seit - 0.18) / 0.2)) : 1;
    p.setze(o.x, o.y - 40 * (1 - neu), { z: 54, s: neu, dreh: sanft ? 0 : 7 * Math.cos(zeit * 3.2) });
    if (neu > 0.1) strahle(seil, muendung, { x: o.x, y: o.y, z: 72 }, 0.8 + (sanft ? 0 : 0.35 * Math.sin(t * 22))); else seil.weg();
    marke.setze(f.x + f.b / 2, f.y + y * f.h, { z: 8 });
  },
};
