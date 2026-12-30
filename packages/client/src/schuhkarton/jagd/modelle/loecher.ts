/**
 * Die Einstiege zu den vier Gangsystemen unter dem Boden. Jedes sieht oben schon aus wie unten: ein Lüftungsschacht mit Gitter, ein
 * Holzstollen, ein einfaches Loch in den Dielen und ein gemauerter Kanal. So weiß man vor dem Hinuntersteigen, in welches man gerät.
 *
 * Flach auf dem Boden liegt nur, was an `boden` hängt; daneben liegt der Deckel, an dem sich etwas bewegt, wenn jemand hindurchgeht.
 */
import type { Bone } from 'three';

import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { HOLZ, kasten, kreis, NETZFARBEN, type Abteil, type Zufall } from './formen';

export type Gangart = 'schacht' | 'stollen' | 'loch' | 'kanal';
/** Je Tunnelnetz (TUNNELNETZE) eine Art. Sie passt zu seiner Farbe auf der Karte: blaues Blech, gelbes Holz, rote Ziegel. */
export const GANGARTEN: readonly Gangart[] = ['schacht', 'stollen', 'loch', 'kanal'];
export const BLECH: Anstrich = { farbe: '#b4c3ca', muster: 'papier', linie: 1.1 }, EISEN: Anstrich = { farbe: '#6d757b', muster: 'stift', linie: 1.1 };

/** Eine Spur höher als alles andere, was flach liegt: Ein Loch darf unter nichts verschwinden. */
const HOCH = 0.056;
/** Halbe Weite der Öffnung, und so weit reicht höchstens der Rand. */
const WEIT = 0.92, RAND = 1.28;
/** Der Rand leuchtet ein wenig, damit man ihn auch im Dunkeln und von der anderen Seite des Zimmers sieht. */
const SCHEIN = [0.3, 0.55] as const;
const DUNKEL = '#2a1f1d', TIEF = '#120c0b';

const schacht = (k: Bastler, boden: Bone, fest: Bone, deckel: Bone, { x, z }: Punkt, farbe: string): void => {
  k.an(boden, () => k.bei(amBoden(x, HOCH, z), () => {
    k.blatt(kasten(2 * RAND, 2 * RAND), { farbe, muster: 'papier', linie: 1.6, licht: SCHEIN });
    k.blatt(kasten(2 * WEIT + 0.24, 2 * WEIT + 0.24), { ...BLECH, linie: 1.2, licht: [0.1, 0.25] }, [], 0.003);
    k.blatt(kasten(2 * WEIT, 2 * WEIT), { farbe: '#1b2226', linie: 1.6 }, [], 0.006);
    // Die Blechwand gegenüber, mit zwei Falzen: So sieht man hinein.
    k.blatt([[-WEIT, WEIT], [-WEIT + 0.2, 0.42], [WEIT - 0.2, 0.42], [WEIT, WEIT]], { farbe: '#62747d', linie: 0.9 }, [], 0.009, true);
    for (const y of [0.62, 0.78]) k.zug([[-WEIT + (WEIT - y) * 0.4, y], [WEIT - (WEIT - y) * 0.4, y]], '#3c4a51', 1.2, 0.012);
  }));
  k.an(fest, () => {
    for (const [dx, dz, b, t] of [[0, -1, 2 * WEIT + 0.24, 0.12], [0, 1, 2 * WEIT + 0.24, 0.12], [-1, 0, 0.12, 2 * WEIT], [1, 0, 0.12, 2 * WEIT]] as const) k.bei(lage(x + dx * (WEIT + 0.06), 0, z + dz * (WEIT + 0.06)), () => k.quader(b, 0.13, t, BLECH));
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.bei(lage(x + a * 1.17, HOCH, z + b * 1.17), () => k.drehkoerper([[0.07, 0], [0.06, 0.035], [0, 0.045]], 6, { ...EISEN, linie: 0.8 }));
  });
  // Das Gitter: ein Rahmen mit schrägen Lamellen.
  k.an(deckel, () => {
    for (const s of [-1, 1]) { k.bei(lage(0, 0, s * 0.5), () => k.quader(1.9, 0.1, 0.1, BLECH)); k.bei(lage(s * 0.9, 0, 0), () => k.quader(0.1, 0.1, 0.9, BLECH)); }
    for (let i = 0; i < 6; i++) k.bei(lage(0, 0.02, -0.36 + i * 0.145, 0, -0.6), () => k.quader(1.7, 0.02, 0.12, { ...BLECH, farbe: '#d3dde1', linie: 0.8 }));
  });
};

const leiter = (k: Bastler, x: number, z: number, farbe: string): void => k.bei(lage(x, 0, z - 0.62, 0, 0.12), () => {
  const holm: Anstrich = { ...HOLZ, farbe, linie: 1.1 };
  for (const s of [-1, 1]) k.bei(lage(s * 0.3, 0, 0), () => k.quader(0.1, 0.72, 0.1, holm));
  k.bei(lage(0, 0.42, 0), () => k.quader(0.6, 0.08, 0.08, holm));
});

const stollen = (k: Bastler, boden: Bone, fest: Bone, deckel: Bone, { x, z }: Punkt, farbe: string): void => {
  k.an(boden, () => k.bei(amBoden(x, HOCH, z), () => {
    k.blatt(kasten(2 * RAND, 2 * RAND), { farbe, muster: 'stift', linie: 1.4, licht: SCHEIN });
    k.blatt(kasten(2 * WEIT, 2 * WEIT), { farbe: DUNKEL, linie: 1.6 }, [], 0.004);
    k.blatt([[-WEIT, WEIT], [-WEIT + 0.2, 0.4], [WEIT - 0.2, 0.4], [WEIT, WEIT]], { farbe: '#7a5a38', muster: 'dielen', quer: true, linie: 0.9 }, [], 0.007, true);
  }));
  k.an(fest, () => {
    // Vier Balken, an den Ecken übereinandergelegt wie bei einem Blockhaus.
    const balken: Anstrich = { ...HOLZ, farbe, linie: 1.3 };
    for (const s of [-1, 1]) {
      k.bei(lage(x, 0, z + s * (WEIT + 0.13)), () => k.quader(2 * WEIT + 0.94, 0.16, 0.24, balken));
      k.bei(lage(x + s * (WEIT + 0.13), 0.08, z), () => k.quader(0.24, 0.16, 2 * WEIT + 0.94, balken));
    }
    leiter(k, x, z, farbe);
  });
  k.an(deckel, () => { for (const s of [-1, 1]) k.bei(lage(0, 0, s * 0.24), () => k.quader(1.8, 0.07, 0.46, { ...HOLZ, farbe: '#e8c894' })); });
};

const loch = (k: Bastler, boden: Bone, fest: Bone, deckel: Bone, { x, z }: Punkt, w: Zufall): void => {
  // Ausgebrochen, nicht gesägt: Kein Zacken gleicht dem anderen, und innen ist der Rand ein Stück heller als der Boden.
  const zacken = (r: number, tief: number, n: number): P2[] => Array.from({ length: n }, (_, i): P2 => { const a = (i / n) * 2 * Math.PI, l = r - (i % 2 ? tief * (0.55 + w() * 0.45) : 0); return [Math.cos(a) * l, Math.sin(a) * l]; });
  k.an(boden, () => k.bei(amBoden(x, HOCH, z), () => {
    k.blatt(zacken(RAND, 0.2, 26), { farbe: '#e2c08c', muster: 'dielen', linie: 1.5, licht: SCHEIN });
    k.blatt(zacken(1.06, 0.24, 22), { farbe: DUNKEL, linie: 1.6 }, [], 0.004);
    k.blatt(kreis(0.62, 12).map(([a, b]): P2 => [a, b - 0.12]), { farbe: TIEF }, [], 0.008);
    for (const a of [0.5, 1.9, 2.8, 4.2, 5.5]) k.zug([[Math.cos(a) * 1.2, Math.sin(a) * 1.2], [Math.cos(a + 0.09) * 1.5, Math.sin(a + 0.09) * 1.5], [Math.cos(a - 0.03) * (1.75 + w() * 0.2), Math.sin(a - 0.03) * 1.8]], FARBE.tinte, 1.5, 0.002);
  }));
  const splitter = (l: number, b: number): void => k.platte([[-b / 2, 0], [b / 2, 0], [b / 2, l * 0.7], [b * 0.2, l], [0, l * 0.75], [-b * 0.25, l * 0.92], [-b / 2, l * 0.66]], 0.07, { ...HOLZ, farbe: '#e8c894', quer: true }, { farbe: FARBE.holzTief }, { farbe: '#c79a62', linie: 0.9 });
  k.an(fest, () => {
    // Abgebrochene Dielen ragen noch über die Kante und hängen nach innen.
    for (const [a, l, b, kipp] of [[0.3, 0.62, 0.34, 0.3], [1.35, 0.5, 0.3, 0.42], [2.5, 0.66, 0.36, 0.26], [3.7, 0.46, 0.3, 0.45], [5.1, 0.56, 0.34, 0.34]] as const) k.bei(lage(x + Math.sin(a) * 1.22, 0.1, z + Math.cos(a) * 1.22, a), () => k.bei(lage(0, 0, 0, 0, -Math.PI / 2 - kipp), () => splitter(l, b)));
    for (const [a, r, g] of [[0.9, 1.5, 0.1], [1.9, 1.42, 0.14], [3.1, 1.55, 0.08], [4.5, 1.45, 0.12], [5.7, 1.6, 0.09]] as const) k.bei(lage(x + Math.sin(a) * r, 0, z + Math.cos(a) * r, a), () => k.kugel(g, 6, { farbe: '#9a7350', muster: 'stift', linie: 0.8 }, g * 0.7));
  });
  k.an(deckel, () => { for (const [dx, dz, dreh, l, b] of [[-0.75, 0.15, -1.45, 1.35, 0.42], [0.55, 0.5, 1.8, 0.9, 0.36]] as const) k.bei(lage(dx, 0.05, dz, dreh, -Math.PI / 2), () => splitter(l, b)); });
};

const kanal = (k: Bastler, boden: Bone, fest: Bone, deckel: Bone, { x, z }: Punkt, farbe: string): void => {
  const steine = 16, teil = (2 * Math.PI) / steine;
  k.an(boden, () => k.bei(amBoden(x, HOCH, z), () => {
    k.blatt(kreis(RAND, 2 * steine), { farbe, muster: 'stift', linie: 1.6, licht: SCHEIN });
    // Ein Kranz aus Ziegeln, hell und dunkel im Wechsel.
    for (let i = 0; i < steine; i++) {
      const p = (r: number, t: number): P2 => [Math.cos((i + t) * teil) * r, Math.sin((i + t) * teil) * r];
      k.blatt([p(0.98, 0.06), p(1.24, 0.05), p(1.25, 0.5), p(1.24, 0.95), p(0.98, 0.94)], { farbe: ['#c9664c', '#e2917a', '#b9583f'][i % 3]!, muster: 'stift', linie: 0.9, licht: [0.2, 0.4] }, [], 0.003);
    }
    k.blatt(kreis(0.94, 20), { farbe: DUNKEL, linie: 1.6 }, [], 0.007);
    // Unten glänzt das Wasser.
    k.blatt(kreis(0.56, 12).map(([a, b]): P2 => [a, b * 0.8 - 0.2]), { farbe: '#1f5a60', licht: [0.2, 0.35] }, [], 0.01);
    for (const [a, b, l] of [[-0.2, -0.1, 0.4], [0.05, -0.32, 0.34], [-0.3, -0.45, 0.24]] as const) k.zug([[a, b], [a + l / 2, b + 0.03], [a + l, b]], '#8fd0cc', 1.4, 0.013);
  }));
  k.an(fest, () => {
    // Steigeisen: zwei Bügel an der Wand gegenüber.
    for (const [y, dz] of [[0.32, -0.8], [0.05, -0.7]] as const) {
      k.bei(lage(x, y, z + dz), () => k.schlauch([[-0.3, 0, -0.1], [-0.3, 0, 0.08], [0.3, 0, 0.08], [0.3, 0, -0.1]], 0.035, 5, { ...EISEN, linie: 0.9 }));
    }
    for (const s of [-1, 1]) k.bei(lage(x + s * 0.3, 0, z - 0.9), () => k.quader(0.07, 0.36, 0.07, { ...EISEN, linie: 0.9 }));
  });
  // Der gusseiserne Deckel.
  k.an(deckel, () => k.bei(lage(0, 0, 0.42), () => {
    k.drehkoerper([[0.84, 0], [0.86, 0.05], [0.82, 0.1], [0, 0.1]], 18, { ...EISEN, linie: 1.2 }, 0.3);
    k.bei(amBoden(0, 0.104, 0), () => {
      k.blatt(kreis(0.66, 16), { farbe: '#828b91', muster: 'stift', linie: 1 }, [kreis(0.5, 16)]);
      for (const [a, b] of [[-0.22, 0.2], [0.08, 0.2], [-0.32, -0.04], [-0.02, -0.04], [0.28, -0.04], [-0.18, -0.28], [0.12, -0.28]] as const) k.blatt([[a - 0.04, b - 0.05], [a + 0.12, b - 0.05], [a + 0.12, b + 0.05], [a - 0.04, b + 0.05]], { farbe: '#3d4347', linie: 0.7 }, [], 0.003);
    });
  }));
};

export function baueLoch({ k, boden, fest }: Abteil, deckel: Bone, netz: number, wo: Punkt, w: Zufall): void {
  const farbe = NETZFARBEN[netz]!;
  switch (GANGARTEN[netz]!) {
    case 'schacht': return schacht(k, boden, fest, deckel, wo, farbe);
    case 'stollen': return stollen(k, boden, fest, deckel, wo, farbe);
    case 'loch': return loch(k, boden, fest, deckel, wo, w);
    case 'kanal': return kanal(k, boden, fest, deckel, wo, farbe);
  }
}
