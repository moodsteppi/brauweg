/**
 * Der Fernseher im Wohnzimmer. Das Gehäuse mit der dunklen Scheibe steht bei den Möbeln (riesenmoebel.ts); hier hängt davor, was sich rührt: der große rote Knopf
 * unten am Gerät und, solange er läuft, das Bild. Es läuft der Film mit der fliegenden Untertasse, und sein Schein fällt aufs Zimmer.
 */
import { Matrix4 } from 'three';

import { MASCHINEN } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FLECK, lage, type Anstrich, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, type Abteil } from '../formen';
import { fernsehlage } from './ablauf';
import type { Maschine } from './maschinen';

const { fernseher: F } = MASCHINEN, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
/** Die Scheibe, ihre Mitte und ihr Maß, ein Stück vor der dunklen: Läuft der Film, spiegelt sich darin kein Fenster mehr. Rechts davon, von vorn gesehen links, sitzt das Bedienfeld. */
export const SCHEIBE = { x: F.x - 0.5, y: F.y + 2.7, z: F.vorn + 0.05, b: F.b - 1.5, h: F.h - 0.66 } as const;
/** Der rote Knopf: So groß ist er, und so weit geht er hinein. */
export const AUSKNOPF = { r: 0.3, tief: 0.11 } as const;

export function baueFernseher({ k }: Abteil): Maschine {
  const bild = k.gelenk('sabotage-fernseher-bild'), ufo = k.gelenk('sabotage-fernseher-ufo'), strahl = k.gelenk('sabotage-fernseher-strahl'), knopf = k.gelenk('sabotage-fernseher-knopf'), schein = k.gelenk('sabotage-fernseher-schein');
  const { b, h } = SCHEIBE, leuchtet = [0.35, 0.8] as const;
  k.an(bild, () => {
    k.blatt(kasten(b, h), { farbe: '#3f5f86', licht: leuchtet, linie: 1.2 });
    k.blatt([[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, -h * 0.24], [b * 0.2, -h * 0.1], [-b * 0.1, -h * 0.26], [-b / 2, -h * 0.14]], { farbe: '#4f7f5a', licht: leuchtet, linie: 1 }, [], 0.01);
    for (const [x, y] of [[-0.36, 0.3], [-0.12, 0.18], [0.1, 0.36], [0.4, 0.26], [0.3, 0.06], [-0.42, 0.02]] as const) k.blatt(kreis(0.05, 5).map(([p, q]): P2 => [p + x * b, q + y * h]), { farbe: '#fff3cf', licht: [0.8, 1] }, [], 0.012);
    k.bei(lage(0, 0, 0.1), () => k.fleck(FLECK.schein, b * 0.72, h * 0.9, '#9fc4e8', 0.16, 0.34));
  });
  k.an(strahl, () => k.blatt([[-0.5, 0], [0.5, 0], [1.05, -1.6], [-1.05, -1.6]], { farbe: '#dff0b0', licht: [0.5, 0.9] }, [], 0.014));
  k.an(ufo, () => {
    k.blatt(kreis(1, 14).map(([p, q]): P2 => [p * 1.05, q * 0.2]), { farbe: '#c9c2d4', licht: leuchtet, linie: 1.4 }, [], 0.018);
    k.blatt(kreis(1, 10).filter(([, q]) => q > -0.1).map(([p, q]): P2 => [p * 0.44, 0.1 + q * 0.34]), { farbe: '#a9cf8f', licht: leuchtet, linie: 1.2 }, [], 0.02);
  });
  k.an(knopf, () => k.bei(lage(0, 0, 0, 0, Math.PI / 2), () => k.drehkoerper([[AUSKNOPF.r, 0], [AUSKNOPF.r, 0.12], [AUSKNOPF.r * 0.82, 0.18], [0, 0.19]], 16, papp('#e2331c', 1.6))));
  // Vor dem Gerät wird es hell. Das sieht auch, wer nur von oben auf den Boden schaut.
  k.an(schein, () => k.bei(amBoden(0, 0, 0), () => k.fleck(FLECK.schein, 8.6, 5, '#9fc4e8', 0.55, 0.8)));

  const m = new Matrix4(), da = lage(SCHEIBE.x, SCHEIBE.y, SCHEIBE.z, Math.PI);
  /** Wann er zuletzt lief: Beim Ausschalten fällt das Bild zu einem Strich zusammen. */
  let lief = -9;
  return {
    bones: [bild, ufo, strahl, knopf, schein],
    saeulen: [
      [bild, { x: SCHEIBE.x, z: SCHEIBE.z, weit: b / 2 + 0.4, oben: F.y + F.h }], [ufo, { x: SCHEIBE.x, z: SCHEIBE.z, weit: b / 2, oben: F.y + F.h }], [strahl, { x: SCHEIBE.x, z: SCHEIBE.z, weit: b / 2, oben: F.y + F.h }],
      [knopf, { x: F.knopf.x, z: F.vorn, weit: 0.5, oben: F.knopf.y + 0.5 }], [schein, { x: SCHEIBE.x, z: F.vorn - 3.6, weit: 4.6, oben: 0.2 }],
    ],
    weg: (t, kaputt) => (kaputt || t > 0 ? [] : [schein]),
    stelle(t, uhr, kaputt) {
      if (kaputt) lief = uhr;
      const l = fernsehlage(t, kaputt, uhr - lief), zieht = 0.5 + 0.5 * Math.sin(uhr * 0.9), x = b * 0.3 * Math.sin(uhr * 0.55), y = 0.5 + 0.16 * Math.sin(uhr * 1.7);
      knopf.matrix.copy(lage(F.knopf.x, F.knopf.y, F.vorn + 0.08 + l.knopf * AUSKNOPF.tief, Math.PI));
      if (l.breit <= 0) { for (const g of [bild, ufo, strahl, schein]) g.matrix.makeScale(0, 0, 0); return; }
      bild.matrix.copy(da).multiply(m.makeScale(l.breit, l.hoch, 1));
      // Solange es nur ein Strich ist, flöge die Untertasse darüber hinaus.
      const voll = l.hoch > 0.98;
      if (voll) { ufo.matrix.copy(da).multiply(lage(x, y, 0, 0, 0, 0.09 * Math.sin(uhr * 1.3))); strahl.matrix.copy(da).multiply(lage(x, y - 0.1, 0)).multiply(m.makeScale(0.4 + 0.6 * zieht, 1, 1)); } else { ufo.matrix.makeScale(0, 0, 0); strahl.matrix.makeScale(0, 0, 0); }
      schein.matrix.copy(lage(SCHEIBE.x, 0.07, F.vorn - 3.6)).multiply(m.makeScale(l.hoch * (1 + 0.05 * Math.sin(uhr * 11)), 1, l.hoch));
    },
  };
}
