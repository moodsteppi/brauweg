/** Schwerkraftkanone am gegrabenen Gang, von oben: Ringsum kreisen Erdbrocken. Einer hängt am Strahl, solange man hält, und fällt, wo man loslässt. */
import { brockenort } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/schwerkraft';
import type { SchwerkraftAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../../farben';
import type { Modell, Teil } from '../modell';
import { eckig, oval } from '../pfad';
import { pocht } from '../regung';
import { aufFeld, QUADRAT, strahle, type Waffenbau } from './gemeinsam';

const { brocken: ZAHL, loch } = SPIEL.schwerkraft, NUMMERN = Array.from({ length: ZAHL }, (_, i) => i);
/** Bis er unten liegt, und so weit gleitet ein losgelassener in der Zeit zurück auf seine Bahn (s). */
const FAELLT = 0.24, HEIM = 0.35;
/** Wo jeder einzelne gerade ist; hier merkt sich das Bild, was in der Aufgabe nicht steht. */
interface Weg { x: number; y: number; hing: number; fiel: number }
interface Teile { brocken: Teil[]; schatten: Teil[]; glut: Teil[]; haufen: Teil[]; ring: Teil; strahl: Teil; wege: Weg[] }

function klumpen(m: Modell, r: number, nr: number): void {
  m.kugel(0, 0, 0, r, { farbe: nr % 2 ? '#8a5f3f' : '#7a5236', muster: 'stift' }, { ecken: 7, ry: r * 0.86, rz: r * 0.8 });
  m.kugel(r * 0.5, r * 0.28, r * 0.2, r * 0.52, '#93694a', { ecken: 6 }); m.kugel(-r * 0.46, -r * 0.3, r * 0.24, r * 0.46, '#6b472e', { ecken: 6 });
  // Obenauf noch ein Büschel Gras.
  for (const x of [-0.3, 0, 0.3]) m.schlauch(`M${x * r} ${-r * 0.5}L${x * r * 1.6} ${-r * 1.12}`, (t) => 4.4 - 3 * t, '#7fae4f', { z: r * 0.5, ecken: 6 });
}

export const schwerkraftbau: Waffenbau<SchwerkraftAufgabe, Teile> = {
  weise: 'griff', flug: 0, fenster: QUADRAT,
  richtig(a, zeit) { const nr = a.weg.indexOf(false); return a.haelt ? { x: 0.5, y: 0.5 } : nr < 0 ? null : brockenort(a, nr, zeit); },
  baue(m, f) {
    const cx = f.x + f.b / 2, cy = f.y + f.h / 2, r = loch * f.b * 0.98, erde = (k: number, nr: number): string => `M${Array.from({ length: 13 }, (_, i) => { const w = (i / 13) * 2 * Math.PI, d = r * k * (1 + 0.07 * Math.sin(i * 2.3 + nr)); return `${(Math.cos(w) * d).toFixed(1)} ${(Math.sin(w) * d).toFixed(1)}`; }).join('L')}Z`;
    m.stueck(() => {
      m.pappe(eckig(f.x - 60, f.y - 22, f.b + 120, f.h + 62, 34), { farbe: '#8fc07c', muster: 'stift' }, { z: 1, dick: 3 });
      for (let i = 0; i < 26; i++) { const w = i * 2.4, d = f.b * (0.3 + 0.27 * ((i * 0.618) % 1)), x = cx + Math.cos(w) * d * 1.12, y = cy + Math.sin(w) * d; m.strich(`M${x - 6} ${y}L${x - 9} ${y - 12}M${x} ${y}V${y - 15}M${x + 6} ${y}L${x + 9} ${y - 12}`, i % 3 ? '#6f9f63' : '#5d8f52', 3.4, 1.6); }
      for (const [x, y] of [[-0.46, -0.32], [0.5, -0.2], [0.46, 0.4]] as const) { for (let i = 0; i < 5; i++) { const w = (i / 5) * 2 * Math.PI; m.blatt(oval(cx + x * f.b + Math.cos(w) * 7, cy + y * f.h + Math.sin(w) * 7, 5), FARBE.creme, 2.2, 0.8); } m.blatt(oval(cx + x * f.b, cy + y * f.h, 4.4), FARBE.senf, 2.8); }
      m.bei(cx, cy, {}, () => { m.pappe(erde(1.42, 1), { farbe: '#a87b4e', muster: 'stift' }, { z: 4, dick: 3 }); m.pappe(erde(1.18, 4), { farbe: '#7a5236', muster: 'stift' }, { z: 6, dick: 3 }); m.blatt(erde(1, 2), '#2a1f1d', 6.6, 1.6); });
      // Die Leiter, an der sie hinaufkommen.
      m.strich(`M${cx - 16} ${cy + r * 0.8}V${cy - r * 0.86}M${cx + 16} ${cy + r * 0.8}V${cy - r * 0.86}`, '#8d6a45', 6, 7); for (const y of [-0.55, -0.15, 0.25]) m.strich(`M${cx - 16} ${cy + y * r}H${cx + 16}`, '#a9835a', 5, 7.2);
    });
    const gross = f.b * 0.082;
    return {
      brocken: m.teile('brocken', NUMMERN, (nr) => klumpen(m, gross, nr)), schatten: m.teile('schatten', NUMMERN, () => m.schatten(0, 0, 0, gross * 1.2, gross, 0.4)),
      glut: m.teile('glut', NUMMERN, () => m.schein(0, 0, 0, gross * 2.1, gross * 2.1, '#b06bff', 0.75)),
      haufen: m.teile('haufen', NUMMERN, (nr) => { m.pappe(erde(0.52 + nr * 0.18, nr * 2), { farbe: ['#5b3d2a', '#6b472e', '#7a5236', '#8a5f3f'][nr]!, muster: 'stift' }, { z: 9 + nr * 5, dick: 7 }); if (nr === ZAHL - 1) for (const x of [-0.5, 0, 0.5]) m.schlauch(`M${x * r} ${r * 0.1}L${x * r * 1.3} ${-r * 0.36}`, (t) => 5 - 3.4 * t, '#7fae4f', { z: 28, ecken: 6 }); }),
      ring: m.teil('ring', () => { m.strich(oval(0, 0, r * 1.06), FARBE.tinte, 10, 0); m.strich(oval(0, 0, r * 1.06), { farbe: '#fff6cf', licht: [0.5, 0.5] }, 6, 1); }),
      strahl: m.teil('strahl-brocken', () => m.schlauch('M0 0V-10', 7, { farbe: '#c79bff', licht: [0.9, 1], linie: 0 }, { ecken: 8 })),
      wege: NUMMERN.map(() => ({ x: 0, y: 0, hing: -9, fiel: -9 })),
    };
  },
  male({ brocken, schatten, glut, haufen, ring, strahl, wege }, { a, zeit, t, ziel, muendung, fertig, sanft }, f) {
    const mitte = aufFeld(f, { x: 0.5, y: 0.5 });
    if (!a) { for (const e of [...brocken, ...schatten, ...glut, ...haufen, ring, strahl]) e.weg(); return; }
    let liegen = 0;
    for (const nr of NUMMERN) {
      const w = wege[nr]!, haengt = a.haelt?.nr === nr;
      if (a.weg[nr]) {
        if (w.fiel < 0) w.fiel = t;
        const k = Math.min(1, (t - w.fiel) / FAELLT);
        glut[nr]!.weg();
        if (k >= 1) { liegen++; brocken[nr]!.weg(); schatten[nr]!.weg(); continue; }
        brocken[nr]!.setze(w.x + (mitte.x - w.x) * k, w.y + (mitte.y - w.y) * k, { z: 60 * (1 - k * k) + 6, s: 1 - 0.25 * k });
        continue;
      }
      w.fiel = -9;
      const heim = aufFeld(f, brockenort(a, nr, zeit)), hin = haengt ? aufFeld(f, ziel) : heim;
      if (haengt) w.hing = t;
      // Am Strahl folgt er dem Finger, losgelassen gleitet er zurück, sonst ist er genau auf seiner Bahn.
      const k = haengt ? 0.4 : Math.min(1, Math.max(0.12, (t - w.hing) / HEIM));
      w.x += (hin.x - w.x) * k; w.y += (hin.y - w.y) * k;
      const z = (haengt ? 62 : 34) + (sanft ? 0 : 5 * Math.sin(t * 2.2 + nr * 1.6));
      brocken[nr]!.setze(w.x, w.y, { z, dreh: sanft ? nr * 80 : nr * 80 + t * 26 });
      schatten[nr]!.setze(w.x + z * 0.24, w.y + z * 0.34, { z: 8 });
      if (haengt || !a.haelt) glut[nr]!.setze(w.x, w.y, { z: z - 12, s: haengt ? 1.25 : 0.8 }); else glut[nr]!.weg();
      if (haengt) strahle(strahl, muendung, { x: w.x, y: w.y, z: z + 14 }, 0.9 + (sanft ? 0 : 0.25 * Math.sin(t * 24)));
    }
    if (!a.haelt) strahl.weg();
    haufen.forEach((h, nr) => { if (nr < liegen) h.setze(mitte.x, mitte.y); else h.weg(); });
    if (a.haelt && !fertig) ring.setze(mitte.x, mitte.y, { z: 34, s: sanft ? 1 : pocht(t, 0.08) }); else ring.weg();
  },
};
