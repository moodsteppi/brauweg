/**
 * Der Kleiderschrank mit dem Labyrinth. Grundriss und Wände stehen im Kern (SCHRANK in arena.ts), jede Wand ist dort ein eigenes Möbel; hier bekommt sie ihr
 * Gesicht: außen Holz und Schiebetüren, innen Tapete, und dazwischen gefaltete Wäsche, Schuhkartons und Pappe.
 *
 * Hinein geht es durch zwei Öffnungen, und beide leuchten: vorn, wo die Tür einen Spalt offen steht, und hinten durch ein Loch in der Rückwand. Das Alien
 * sieht den Schrank aufgeschnitten wie seine Mauern (sichthoehe in formen.ts): alle Gänge, aber keinen Mantel. Wer darin ist, zeigt ihm der Server
 * erst, wenn die Hand dicht über ihm ist (deckung.ts), und so weit ist es dort auch nur hell (freiblick.ts).
 */
import { fachMitte, SCHRANK, SCHRANKTUEREN, type MoebelArt } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { alsUmriss, HOLZ, kasten, type Haus } from './formen';
import { front, vor, type Bau } from './riesenmoebel';

const R = Math.PI / 2, { x0, x1, z0, z1, wand: DICK, hoehe: H, fach: FACH } = SCHRANK, { loch: LOCH, spalt: SPALT } = SCHRANKTUEREN;
const LACK: Anstrich = { farbe: '#d98f6a', muster: 'tischholz', linie: 1.4 }, TUER: Anstrich = { ...LACK, farbe: '#e4a57f', linie: 1.2 }, KRANZ: Anstrich = { ...LACK, farbe: '#b9704d' };
/** Innen hell und ruhig, sonst sähe man zwischen den Stapeln nichts. */
const TAPETE: Anstrich = { farbe: '#f3e2c2', muster: 'papier', gross: 2, linie: 0 }, RUECKWAND: Anstrich = { ...HOLZ, farbe: '#c9a06f', gross: 2, linie: 1.2 };
export const BUNT = ['#c2604f', '#f3ead6', '#7fa7b4', '#dba63c', '#a9557a', '#8fb58a', '#e9c4a2', '#5f97a8'] as const;

/** Von vorn an eine Wand gestellt, egal, wie herum sie im Schrank steht: Sie läuft längs x, ist `l` lang und `t` dick. */
export const laengs = (k: Bastler, b: number, t: number, bau: (l: number, t: number) => void): void => (b >= t ? bau(b, t) : k.bei(lage(0, 0, 0, R), () => bau(t, b)));
export const beideSeiten = (k: Bastler, t: number, bau: (seite: number) => void): void => { for (const s of [0, 1]) vor(k, t / 2, s * Math.PI, () => bau(s)); };

export const SCHRANKBAU: Partial<Record<MoebelArt, Bau>> = {
  /** Eine Seite vom Schrank. Welche, sagt ihr Ort: vorn hängen die Schiebetüren, hinten ist rohes Holz. */
  schrankwand(k, { x, z, b, t, y: h }) {
    const vorne = z > z1 - 1 && b > t, hinten = z < z0 + 1 && b > t, aussen = vorne ? 0 : hinten ? Math.PI : x < (x0 + x1) / 2 ? -R : R, weit = Math.min(b, t) / 2, l = Math.max(b, t);
    k.quader(b, h, t, hinten ? RUECKWAND : LACK);
    // Innen Tapete und eine Leiste, an der man sieht, wo der Boden anfängt.
    vor(k, weit + 0.006, aussen + Math.PI, () => { k.blatt([[-l / 2, 0], [l / 2, 0], [l / 2, h], [-l / 2, h]], TAPETE); k.bei(lage(0, 0, 0.004), () => k.blatt([[-l / 2, 0], [l / 2, 0], [l / 2, 0.16], [-l / 2, 0.16]], { ...HOLZ, linie: 1 })); });
    if (vorne) vor(k, weit - 0.1, 0, () => {
      const n = l > 4 ? 2 : 1;
      for (let i = 0; i < n; i++) { const mitte = ((i + 0.5) / n - 0.5) * l; front(k, mitte, 0.2, l / n - 0.16, h - 0.9, TUER, 'hoch', (l / n / 2 - 0.4) * (x < fachMitte(SPALT.spalte, 0).x ? 1 : -1)); }
    });
    if (hinten) vor(k, weit + 0.01, Math.PI, () => { for (let y = 1.4; y < h - 0.4; y += 1.5) k.linie([-l / 2, y, 0], [l / 2, y, 0], 1.4, FARBE.holzTief); });
  },
  /** Gefaltete Pullover, Stapel neben Stapel. */
  waesche(k, { x, z, b, t, y: h }) {
    laengs(k, b, t, (l, dick) => {
      const n = Math.max(2, Math.round(l / 0.95)), breit = l / n, lagen = 4, je = h / lagen;
      for (let i = 0; i < n; i++) for (let j = 0; j < lagen; j++) {
        const nr = Math.round(x * 3 + z * 7) + i * 3 + j * 5, schmal = ((i + j) % 3) * 0.02, stoff: Anstrich = { farbe: BUNT[nr % BUNT.length]!, muster: nr % 4 === 1 ? 'karo' : nr % 3 ? 'stoff' : 'flausch', gross: 1, linie: 1 };
        k.bei(lage(((i + 0.5) / n - 0.5) * l, j * je, 0), () => {
          k.quader(breit - 0.02 - schmal, je - 0.03, dick - schmal, stoff);
          // Vorn sieht man den Falz.
          beideSeiten(k, dick - schmal + 0.004, () => k.linie([-breit * 0.42, je * 0.44, 0], [breit * 0.42, je * 0.47, 0], 0.9));
        });
      }
    });
  },
  schuhkartons(k, { x, z, b, t, y: h }) {
    laengs(k, b, t, (l, dick) => {
      const reihen = 3, je = h / reihen, breit = 1.05;
      for (let j = 0; j < reihen; j++) {
        // Wie Ziegel versetzt, damit es nach einem Stapel aussieht.
        const kanten = [-l / 2, ...Array.from({ length: Math.ceil(l / breit) + 1 }, (_, i) => -l / 2 + (i + (j % 2 ? 0.55 : 1)) * breit).filter((p) => p < l / 2 - 0.25), l / 2];
        for (let i = 1; i < kanten.length; i++) {
          const w = kanten[i]! - kanten[i - 1]! - 0.02, nr = Math.round(x * 5 + z * 3) + i * 3 + j * 4, farbe = [FARBE.pappe, BUNT[0], FARBE.pappeHell, BUNT[2], BUNT[3], FARBE.creme][nr % 6]!;
          k.bei(lage((kanten[i]! + kanten[i - 1]!) / 2, j * je, 0), () => {
            k.quader(w - 0.03, je - 0.14, dick - 0.04, { farbe, muster: 'pappe', gross: 1, linie: 0 });
            k.bei(lage(0, je - 0.15, 0), () => k.quader(w, 0.13, dick, { farbe, muster: 'pappe', gross: 1, linie: 1 }));
            if (w > 0.5) beideSeiten(k, dick - 0.03, () => k.bei(lage(0, je * 0.38, 0), () => k.blatt(kasten(0.34, 0.18), { farbe: FARBE.creme })));
          });
        }
      }
    });
  },
  /** Ein Umzugskarton, auseinandergeklappt und hochkant dazwischengeschoben. */
  pappwand(k, { b, t, y: h }) {
    laengs(k, b, t, (l, dick) => {
      const oben: P2[] = [[l / 2, h - 0.05], [l * 0.3, h], [l * 0.1, h - 0.07], [-l * 0.2, h - 0.01], [-l / 2, h - 0.06]];
      k.bei(lage(0, 0, dick / 2), () => k.platte([[-l / 2, 0], [l / 2, 0], ...oben], dick, { farbe: '#d2a873', muster: 'pappe', gross: 2, linie: 1.3 }, { farbe: '#c99c66', muster: 'pappe', gross: 2, linie: 1.3 }, { muster: 'welle' }));
      beideSeiten(k, dick + 0.012, () => {
        k.blatt([[-l / 2, h * 0.62], [l / 2, h * 0.66], [l / 2, h * 0.78], [-l / 2, h * 0.74]], { farbe: '#e3c078', muster: 'band', linie: 0.8 });
        // Ein Pfeil nach oben, wie auf jedem Umzugskarton.
        for (const s of [-0.2, 0.2]) k.zug([[s, 0.3], [s, 0.9]], '#7a4a34', 4), k.zug([[s - 0.13, 0.74], [s, 0.92], [s + 0.13, 0.74]], '#7a4a34', 4);
      });
    });
  },
};

/** Ein Mantel auf dem Bügel, von der Seite: Er hängt quer zur Stange, der Saum ist bei y = 0. */
function mantel(k: Bastler, farbe: string, lang: number, breit: number): void {
  const stoff: Anstrich = { farbe, muster: 'stoff', gross: 3, linie: 1.3 };
  k.bei(lage(0, 0, 0, R), () => {
    k.bei(lage(0, 0, 0.09), () => k.platte([[-breit * 0.55, 0], [breit * 0.55, 0.06], [breit * 0.46, lang * 0.8], [breit * 0.12, lang], [-breit * 0.12, lang], [-breit * 0.46, lang * 0.8]], 0.18, stoff, stoff, stoff));
    for (const [seite, dreh] of [[0.1, 0], [-0.1, Math.PI]] as const) k.bei(lage(0, 0, seite, dreh), () => { k.zug([[0, 0.05], [0, lang * 0.9]], FARBE.tinte, 1.4); for (const y of [0.3, 0.5, 0.7]) k.bei(lage(0.12, lang * y, 0.02), () => k.blatt(kasten(0.1, 0.1), { farbe: FARBE.senf })); });
    k.zug([[0, lang], [0, lang + 0.34], [0.12, lang + 0.42]], FARBE.tinte, 2.4);
  });
}

/** Was zu keiner einzelnen Wand gehört: der Boden, das Loch hinten, der Kranz oben, die Stange mit den Mänteln und das Licht an den beiden Eingängen. */
export function schrankinneres(h: Haus): void {
  const { k, boden, wand, oben } = h.schlafzimmer, mitte = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, b = x1 - x0, t = z1 - z0, loch = fachMitte(LOCH.spalte, LOCH.reihe).x, spalt = fachMitte(SPALT.spalte, SPALT.reihe).x;
  k.an(boden, () => {
    k.bei(amBoden(0, 0.018, 0), () => k.blatt(alsUmriss({ x0: x0 + DICK / 2, x1: x1 - DICK / 2, z0: z0 + DICK / 2, z1: z1 - DICK / 2 }), { farbe: '#c08f68', muster: 'dielen', gross: 1.4, linie: 0 }));
    // Licht fällt heraus: So findet man beide Eingänge auch im Dunkeln.
    for (const [x, z, s] of [[spalt, z1, 1], [loch, z0, -1]] as const) {
      k.bei(amBoden(x, 0.03, z + s * 0.2), () => k.fleck(FLECK.schein, FACH * 0.95, 1.5, '#ffd27a', 0.55, 0.75));
      k.bei(amBoden(x, 0.026, z - s * DICK / 2), () => k.blatt(kasten(FACH, DICK), { farbe: '#ffe2a0', licht: [0.3, 0.6], linie: 1.2 }));
    }
    for (const [s, r] of [[1, 2], [2, 0], [5, 1]] as const) { const p = fachMitte(s, r); k.bei(amBoden(p.x, 0.032, p.z), () => k.fleck(FLECK.schein, 2.1, 1.8, '#ffdf9c', 0.26, 0.42)); }
  });
  k.an(wand, () => {
    // Über dem Loch geht die Rückwand weiter; ausgesägt hat es jemand mit wenig Geduld.
    k.bei(lage(loch, LOCH.hoch, z0 + DICK / 2), () => {
      k.quader(FACH, H - LOCH.hoch, DICK, RUECKWAND);
      vor(k, DICK / 2 + 0.006, 0, () => k.blatt([[-FACH / 2, 0], [FACH / 2, 0], [FACH / 2, H - LOCH.hoch], [-FACH / 2, H - LOCH.hoch]], TAPETE));
      for (const dreh of [0, Math.PI]) vor(k, DICK / 2 + 0.02, dreh, () => { const n = 7; k.blatt([[-FACH / 2, 0.16], ...Array.from({ length: n + 1 }, (_, i): P2 => [-FACH / 2 + (i * FACH) / n, i % 2 ? -0.02 : 0.09]), [FACH / 2, 0.16]], { farbe: '#f0d3a0', linie: 1.2 }); });
    });
    k.bei(lage(mitte.x, H - 0.5, mitte.z), () => k.quader(b + 0.16, 0.56, t + 0.16, KRANZ));
  });
  // Am Spalt steht der Rand der Tür, damit man von Weitem sieht, dass sie offen ist, und ein Ärmel hängt heraus.
  k.an(oben, () => {
    k.bei(lage(mitte.x, 8.1, mitte.z, 0, 0, R), () => k.bei(lage(0, -(b - 0.6) / 2, 0), () => k.drehkoerper([[0.09, 0], [0.09, b - 0.6]], 7, { farbe: '#aebcbf', muster: 'stift', linie: 1.1 })));
    for (const [i, [x, lang, breit, farbe]] of ([[16.9, 2.0, 1.9, '#8fb4c0'], [17.7, 2.4, 2.1, '#7a3358'], [18.9, 1.7, 1.8, '#dba63c'], [20.0, 2.3, 2.2, '#4f8377'], [20.8, 2.1, 1.9, '#c2604f'], [22.0, 2.5, 2.1, '#5f7f92'], [25.0, 1.8, 1.9, '#a9557a'], [25.6, 2.2, 2.0, '#e9c4a2']] as const).entries())
      k.bei(lage(x, 7.7 - lang, mitte.z, (i % 3 - 1) * 0.09), () => mantel(k, farbe, lang, breit));
    k.bei(lage(spalt - FACH / 2 + 0.02, 0, z1 + 0.05), () => k.blatt([[-0.5, 2.7], [0.02, 2.6], [0.1, 4.7], [-0.3, 5], [-0.42, 4.7]], { farbe: '#8fb4c0', muster: 'stoff', gross: 3, linie: 1.3 }));
  });
}
