/**
 * Was in den Kammern der Ameisenstadt steht: Zuckerreaktor, Pilzfarm, Brutkammer, Werkstatt, Thronsaal mit Antennen, Müll, Wiese und Tor, dazu Brücken, Laternen, Leitungen und
 * alles, was in der Erde steckt. Gebaut mit demselben Bastler wie das Haus. Was sich dreht oder pumpt, hängt an Gelenken, `Getriebe` bewegt sie.
 */
import { Matrix4, Quaternion, Vector3, type Bone } from 'three';

import { FLECK, lage, wuerfel, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis } from '../formen';
import { AUFZUG, boden, BRUECKEN, erde, hohl, imStrom, kammer, NESTER, ROEHREN, trittHoehe } from './ameisengrund';
import { LEUCHTEN, TON } from './ameisenlicht';

type P3 = readonly [number, number, number];
const R = Math.PI / 2;
/** Die Muster sind fürs Haus gemalt. Hier ist alles ein Fünftel so groß, also auch der Strich. */
const FEIN = 0.3;
const papp = (farbe: string, linie = 0.8): Anstrich => ({ farbe, muster: 'stift', linie, gross: FEIN }), glatt = (farbe: string, linie = 0.7): Anstrich => ({ farbe, muster: 'papier', linie }), glueht = (farbe: string, kraft = 0.85, linie = 0): Anstrich => ({ farbe, linie, licht: [kraft, 0] });
const GOLD = papp('#e8ab3e'), KUPFER = papp('#d58455'), STAHL = papp('#a7b4c8'), DUNKEL = papp('#5a4a7a'), HOLZ: Anstrich = { farbe: '#c98f58', muster: 'dielen', linie: 0.8, gross: FEIN };
const alsHex = (t: readonly [number, number, number]): string => `#${t.map((v) => Math.round(255 * Math.sqrt(v)).toString(16).padStart(2, '0')).join('')}`;
export const LICHTFARBE = Object.fromEntries(Object.entries(TON).map(([n, t]) => [n, alsHex(t)])) as Record<keyof typeof TON, string>;
const schein = (k: Bastler, x: number, y: number, z: number, r: number, farbe: string, kraft: number): void => { for (const d of [0.4, 0.4 + R]) k.bei(lage(x, y, z, d, -0.5), () => k.fleck(FLECK.schein, r, r, farbe, kraft, 0)); };
const lichtAmBoden = (k: Bastler, x: number, z: number, r: number, farbe: string, kraft: number): void => k.bei(lage(x, boden(x, z) + 0.02, z, 0, -R), () => k.fleck(FLECK.schein, r, r, farbe, kraft, 0));
const schatten = (k: Bastler, x: number, z: number, r: number, kraft = 0.5): void => k.bei(lage(x, boden(x, z) + 0.016, z, 0, -R), () => k.fleck(FLECK.rund, r, r, '#1a0a20', kraft, 0));

function laternen(k: Bastler): void {
  for (const l of LEUCHTEN) {
    if (!l.art) continue;
    const y = trittHoehe(l.x, l.z), farbe = LICHTFARBE[l.ton];
    k.bei(lage(l.x, y, l.z), () => {
      if (l.art === 'stiel') {
        // Ein gebogener Halm, daran ein leuchtender Tropfen unter einer Eichelkappe.
        const s = l.x > 0 ? -1 : 1;
        k.drehkoerper([[0.05, 0], [0.03, 0.03], [0.02, 0.05]], 7, KUPFER);
        k.schlauch([[0, 0.02, 0], [0, l.h * 0.8, 0], [s * 0.03, l.h + 0.08, 0], [s * 0.09, l.h + 0.09, 0], [s * 0.11, l.h + 0.045, 0]], (t) => 0.016 - t * 0.006, 5, papp('#7d5a8e', 0.6));
        k.bei(lage(s * 0.11, l.h - 0.015, 0), () => { k.kugel(0.042, 8, { ...glueht(farbe, 1.05, 0.5), linienfarbe: '#5a3a5a' }, 0.055); k.drehkoerper([[0.05, 0.025], [0.042, 0.05], [0, 0.068]], 8, papp('#8a5230', 0.6)); });
        schein(k, s * 0.11, l.h - 0.01, 0, 0.26, farbe, 0.5);
      } else if (l.art === 'waerme') {
        k.drehkoerper([[0.05, 0], [0.035, 0.025]], 7, STAHL); k.schlauch([[0, 0, 0], [0, l.h, 0], [0.05, l.h + 0.1, 0], [0.14, l.h + 0.08, 0]], 0.013, 5, STAHL);
        k.bei(lage(0.15, l.h - 0.02, 0), () => { k.drehkoerper([[0.13, 0], [0.12, 0.012], [0.055, 0.085], [0.03, 0.11], [0, 0.112]], 10, papp('#ff7a4c')); k.kugel(0.05, 8, glueht('#ffd9a0', 1.1)); k.bei(lage(0, 0.004, 0, 0, R), () => k.blatt(kreis(0.112, 10), glueht('#ff9a4c', 0.95))); });
        k.bei(lage(0.15, l.h * 0.48, 0), () => { for (const d of [0.3, 0.3 + R]) k.bei(lage(0, 0, 0, d), () => k.fleck(FLECK.schein, 0.24, l.h * 0.62, '#ff8a3c', 0.36, 0)); });
        lichtAmBoden(k, 0, 0, 0, farbe, 0);
      } else {
        // Wuchslampe: eine Leiste aus Leuchtröhren an einem Galgen.
        k.schlauch([[0, 0, 0], [0, l.h, 0]], 0.015, 5, STAHL); k.bei(lage(0, l.h, 0, 0.5), () => { k.quader(0.3, 0.03, 0.12, papp('#8f78b8')); for (const z of [-0.035, 0.035]) k.bei(lage(0, -0.022, z), () => k.quader(0.26, 0.022, 0.026, glueht(farbe, 1.1))); });
        for (const d of [0.5, 0.5 + R]) k.bei(lage(0, l.h * 0.5, 0, d), () => k.fleck(FLECK.schein, 0.26, l.h * 0.62, farbe, 0.34, 0));
      }
    });
    if (l.art !== 'stiel') lichtAmBoden(k, l.x + (l.art === 'waerme' ? 0.15 : 0), l.z, 0.4, farbe, 0.32);
  }
}

function reaktor(k: Bastler, z: () => number): void {
  const m = { x: 2.42, z: -0.85 }, y = boden(m.x, m.z);
  schatten(k, m.x, m.z, 0.56);
  k.bei(lage(m.x, y, m.z), () => {
    k.drehkoerper([[0.36, 0], [0.36, 0.05], [0.32, 0.07], [0.32, 0.13], [0.27, 0.15], [0, 0.15]], 14, papp('#7a5a9a')); k.drehkoerper([[0.33, 0.085], [0.335, 0.095], [0.335, 0.108], [0.33, 0.118]], 14, glueht('#ffc04a', 0.9));
    for (let i = 0; i < 6; i++) k.bei(lage(Math.sin(i * 1.047) * 0.262, 0.14, Math.cos(i * 1.047) * 0.262, i * 1.047), () => k.quader(0.035, 0.66, 0.03, GOLD));
    k.drehkoerper([[0.27, 0.78], [0.3, 0.8], [0.3, 0.86], [0.24, 0.9], [0.12, 0.93], [0.1, 1.02], [0, 1.03]], 14, papp('#7a5a9a')); k.drehkoerper([[0.302, 0.815], [0.31, 0.825], [0.31, 0.84], [0.302, 0.848]], 14, glueht('#ffc04a', 0.9));
    // Vier Rohre laufen hinaus in die Wabenspeicher.
    for (const [w, weit] of [[0.6, 0.62], [1.7, 0.6], [2.7, 0.62], [4.6, 0.52]] as const) { const s = Math.sin(w), c = Math.cos(w); k.schlauch([[s * 0.1, 0.96, c * 0.1], [s * 0.3, 1.04, c * 0.3], [s * weit * 0.86, 0.86, c * weit * 0.86], [s * weit, 0.5, c * weit], [s * weit, 0.1, c * weit]], 0.028, 6, KUPFER); k.bei(lage(s * weit, 0.42, c * weit), () => k.drehkoerper([[0.03, 0], [0.042, 0.01], [0.042, 0.035], [0.03, 0.045]], 7, GOLD)); }
    schein(k, 0, 0.5, 0, 0.75, '#ffb23e', 0.42);
  });
  // Waben an der Außenwand, jede verschieden voll.
  const { x, z: kz, r } = kammer('reaktor');
  for (let i = 0; i < 11; i++) {
    const w = 0.35 + i * 0.215, px = x + Math.sin(w) * r * 0.86, pz = kz + Math.cos(w) * r * 0.86, h = 0.12 + (i % 3) * 0.07; if (hohl(px, pz) > -0.03) continue;
    k.bei(lage(px, boden(px, pz), pz, w), () => { k.drehkoerper([[0.085, 0], [0.09, h], [0.07, h], [0.07, h - 0.03]], 6, papp('#f0b45a', 0.7)); k.bei(lage(0, h - 0.03, 0, 0, -R), () => k.blatt(kreis(0.07, 6), i % 4 === 3 ? papp('#7a4a2c', 0) : glueht('#ffb52e', 0.75))); });
  }
  // Ein Stapel Würfelzucker.
  for (const [a, b, h, d] of [[1.72, -1.22, 0, 0.3], [1.87, -1.28, 0, 0.1], [1.79, -1.25, 0.11, 0.7], [1.66, -1.08, 0, 0.9]] as const) k.bei(lage(a, boden(a, b) + h, b, d), () => k.quader(0.115, 0.11, 0.115, { ...glatt('#ffffff'), licht: [0.12, 0] }, 0.006, z));
  // Ein Pult mit Zeigern.
  k.bei(lage(2.02, boden(2.02, -0.2), -0.2, 0.5), () => { k.quader(0.2, 0.14, 0.08, DUNKEL); k.bei(lage(0, 0.14, 0.01, 0, -0.7), () => { k.brett(0.21, 0.1, 0.02, STAHL); k.bei(lage(-0.05, 0.05, 0.022), () => k.blatt(kreis(0.032, 8), glueht('#7ff3e0', 0.8))); k.bei(lage(0.05, 0.05, 0.022), () => k.blatt(kreis(0.032, 8), glueht('#ff7a6a', 0.8))); }); });
}

function pilze(k: Bastler, z: () => number, fein: boolean): void {
  const kappen = ['#1fc2e0', '#e8399f', '#7d4df0', '#f2b45a', '#1fc2e0'];
  for (const [bx, bz, br, n] of [[1.93, -3.45, 0.24, 9], [2.38, -3.05, 0.21, 7], [1.72, -2.85, 0.18, 6]] as const) {
    const y = boden(bx, bz); schatten(k, bx, bz, br * 1.5);
    k.bei(lage(bx, y, bz), () => {
      k.drehkoerper([[br * 1.08, 0], [br * 1.05, 0.05], [br * 0.8, 0.1], [br * 0.35, 0.125], [0, 0.13]], 10, papp('#6a4a3c'));
      for (let i = 0; i < 5; i++) { const w = i * 1.3 + bx; k.bei(lage(Math.sin(w) * br * 0.75, 0.085, Math.cos(w) * br * 0.75, w, -R + 0.4), () => k.blatt([[-0.03, -0.05], [0.03, -0.05], [0.045, 0.02], [0, 0.08], [-0.045, 0.02]], papp('#79b85a', 0.6))); }
      for (let i = 0; i < n; i++) {
        const w = i * 2.4 + bz, d = br * 0.86 * Math.sqrt((i + 0.4) / n), h = 0.12 + z() * 0.2, r = 0.045 + z() * 0.055, f = kappen[Math.floor(z() * 5)]!, px = Math.sin(w) * d, pz = Math.cos(w) * d;
        k.bei(lage(px, 0.09, pz, w, 0.12), () => {
          k.drehkoerper([[0.02, 0], [0.013, h * 0.6], [0.016, h]], 5, glatt('#f6e6d8', 0.5)); k.bei(lage(0, h - 0.01, 0), () => { k.drehkoerper([[r * 0.7, -0.006], [r, 0], [r * 0.94, r * 0.38], [r * 0.55, r * 0.72], [0, r * 0.84]], fein ? 9 : 7, { ...glueht(f, 0.3, 0.7), linienfarbe: '#3a2350' }, -1); if (i % 2) for (let q = 0; q < 4; q++) k.bei(lage(Math.sin(q * 1.6) * r * 0.62, r * 0.7, Math.cos(q * 1.6) * r * 0.62, q * 1.6, -R + 0.62), () => k.blatt(kreis(r * 0.17, 5), glueht('#ffffff', 0.7))); });
        });
      }
      schein(k, 0, 0.25, 0, br * 2, '#9a6bff', 0.3);
    });
  }
  // Zugeschnittene Blätter, bereit für die Beete, und ein Wassertank mit Brause.
  for (let i = 0; i < 5; i++) { const w = i * 0.9; k.bei(lage(2.52 + Math.sin(w) * 0.07, boden(2.52, -3.55) + 0.02 + i * 0.016, -3.6 + Math.cos(w) * 0.05, w, -R + 0.08), () => k.blatt([[-0.1, -0.13], [0.06, -0.15], [0.14, 0], [0.06, 0.16], [-0.09, 0.13], [-0.14, 0]], papp(i % 2 ? '#86cf5c' : '#6fb84c', 0.7))); }
  k.bei(lage(1.45, boden(1.45, -3.3), -3.3), () => { k.drehkoerper([[0.085, 0], [0.09, 0.02], [0.09, 0.2], [0.05, 0.25], [0, 0.26]], 9, papp('#7fb7d8')); k.schlauch([[0, 0.24, 0], [0.02, 0.36, 0], [0.16, 0.4, -0.04], [0.26, 0.34, -0.08]], 0.012, 5, STAHL); });
}

function brut(k: Bastler, fein: boolean): void {
  for (const n of NESTER) {
    const y = boden(n.x, n.z); schatten(k, n.x, n.z, n.r * 1.35, 0.4);
    // Ein Nest aus Watte, sechseckig gefasst.
    k.bei(lage(n.x, y, n.z), () => { k.drehkoerper([[n.r, 0], [n.r * 1.06, 0.03], [n.r, 0.07], [n.r * 0.82, 0.075], [n.r * 0.74, 0.03], [0, 0.022]], fein ? 12 : 9, { farbe: '#d08a80', muster: 'flausch', linie: 0.8, gross: FEIN }, -1); k.drehkoerper([[n.r * 1.1, 0], [n.r * 1.13, 0.012], [n.r * 1.1, 0.026]], 6, papp('#ff9a78', 0.7)); });
  }
  // Der Brutkasten mit Kurve und Zählwerk, und ein Mobile für die Kleinen.
  const x = -2.62, z = -2.78;
  k.bei(lage(x, boden(x, z), z, 0.95), () => {
    k.quader(0.26, 0.3, 0.12, papp('#f2e3d0')); k.bei(lage(0, 0.17, 0.062), () => { k.blatt(kasten(0.2, 0.13), { farbe: '#3a2140', linie: 0.7 }); k.zug([[-0.09, -0.01], [-0.045, -0.01], [-0.03, 0.035], [-0.01, -0.045], [0.01, 0.02], [0.025, -0.01], [0.09, -0.01]], '#7dffb8', 1.8); });
    for (const i of [-1, 0, 1]) k.bei(lage(i * 0.06, 0.06, 0.062), () => k.blatt(kreis(0.016, 6), glueht(['#ff7a6a', '#ffd35a', '#7dffb8'][i + 1]!, 0.9)));
    k.schlauch([[0.1, 0.3, 0], [0.12, 0.42, 0.02], [0.3, 0.44, 0.1]], 0.012, 5, STAHL);
  });
}

function werkstatt(k: Bastler): void {
  const m = { x: -2.58, z: -0.85 }, y = boden(m.x, m.z); schatten(k, m.x, m.z, 0.42);
  k.bei(lage(m.x, y, m.z, 0.5), () => {
    k.quader(0.42, 0.26, 0.3, papp('#5f7fb8')); k.bei(lage(0, 0.26, 0), () => k.quader(0.34, 0.12, 0.24, papp('#7c9ad0')));
    k.bei(lage(-0.13, 0.36, -0.05), () => { k.drehkoerper([[0.05, 0], [0.045, 0.22], [0.065, 0.24], [0.065, 0.27], [0.04, 0.27]], 9, KUPFER); });
    k.bei(lage(0.0, 0.05, 0.152), () => { k.brett(0.2, 0.13, 0.02, DUNKEL); k.bei(lage(0, 0.065, 0.022), () => k.blatt(kasten(0.15, 0.08), glueht('#4fc4ff', 0.9))); });
    schein(k, 0, 0.12, 0.2, 0.34, '#4fa8ff', 0.5);
  });
  // Die Werkbank mit einem halb fertigen Laufkäfer aus Blech.
  k.bei(lage(-2.12, boden(-2.12, -1.18), -1.18, 0.15), () => {
    for (const [a, b] of [[-0.17, -0.07], [0.17, -0.07], [0.17, 0.07], [-0.17, 0.07]] as const) k.bei(lage(a, 0, b), () => k.quader(0.022, 0.12, 0.022, HOLZ)); k.bei(lage(0, 0.12, 0), () => k.quader(0.42, 0.024, 0.2, HOLZ));
    k.bei(lage(0.02, 0.2, 0), () => { k.kugel(0.075, 8, papp('#ffb84a'), 0.055); k.bei(lage(0.09, 0.01, 0), () => k.kugel(0.042, 7, STAHL)); k.bei(lage(0.115, 0.022, 0.02, 1.2), () => k.blatt(kreis(0.013, 6), glueht('#7ff3e0', 1), [], 0.012)); for (const [i, s] of [[-0.05, 1], [0, 1], [0.05, 1], [-0.05, -1], [0.05, -1]] as const) { k.linie([i, -0.02, s * 0.05], [i * 1.3, 0.03, s * 0.11], 2, '#4a5570'); k.linie([i * 1.3, 0.03, s * 0.11], [i * 1.5, -0.065, s * 0.13], 2, '#4a5570'); } });
    k.linie([-0.15, 0.15, 0.03], [-0.07, 0.15, 0.06], 3.4, '#c9d2dd'); k.bei(lage(-0.15, 0.146, -0.03), () => k.quader(0.04, 0.03, 0.04, papp('#ff5a4a', 0.6)));
  });
  // Fässer.
  for (const [a, b, f] of [[-3.0, -0.4, '#4fb0ff'], [-2.9, -0.26, '#ffb52e'], [-3.05, -0.55, '#ff6a5a']] as const) if (hohl(a, b) < -0.05) k.bei(lage(a, boden(a, b), b), () => { k.drehkoerper([[0.06, 0], [0.068, 0.07], [0.06, 0.14], [0, 0.14]], 9, papp(f, 0.7)); k.drehkoerper([[0.0675, 0.045], [0.07, 0.055], [0.068, 0.065]], 9, glatt('#fff4da', 0)); });
}

/** Die Ameisenkönigin selbst: viel größer als alle anderen, auf einem Kissen. Hinterleib und Fühler bewegen sich. */
const HAUT = papp('#8a3a2c');
function thron(k: Bastler, fein: boolean): void {
  const m = { x: 0, z: -4.45 }, y = boden(m.x, m.z), haut = HAUT, e = fein ? 12 : 9; schatten(k, m.x, m.z, 0.62);
  k.bei(lage(m.x, y, m.z), () => {
    k.drehkoerper([[0.46, 0], [0.46, 0.05], [0.43, 0.065], [0.38, 0.068]], 18, GOLD); k.drehkoerper([[0.4, 0.06], [0.43, 0.1], [0.4, 0.15], [0.2, 0.17], [0, 0.165]], 16, { farbe: '#d9447c', muster: 'flausch', linie: 0.8, gross: FEIN }, -1);
    for (let i = 0; i < 8; i++) { const w = i * 0.785 + 0.39; k.bei(lage(Math.sin(w) * 0.42, 0.1, Math.cos(w) * 0.42), () => k.kugel(0.026, 6, GOLD)); }
    // Brust, Kopf, Beine; sie schaut nach vorn.
    k.bei(lage(0, 0.3, 0.02, 0, -0.35), () => k.kugel(0.105, e, haut, 0.14)); k.drehkoerper([[0.16, 0.25], [0.13, 0.31], [0.08, 0.36]], e, { farbe: '#fff0dd', muster: 'flausch', linie: 0.7, gross: FEIN }, -1);
    k.bei(lage(0, 0.45, 0.11, 0, 0.12), () => {
      k.kugel(0.125, e, haut, 0.11);
      for (const s of [-1, 1]) k.bei(lage(s * 0.062, 0.022, 0.108, s * 0.42, -0.08), () => { k.blatt(kreis(0.04, 9), { farbe: '#fff8ea', linie: 0.7, licht: [0.25, 0] }); k.blatt(kreis(0.026, 8).map(([a, b]): P2 => [a, b + 0.004]), { farbe: '#24121c' }, [], 0.005); k.blatt(kreis(0.009, 5).map(([a, b]): P2 => [a + 0.009, b + 0.014]), glueht('#ffffff', 0.8), [], 0.009); });
      k.bei(lage(0, -0.045, 0.115), () => k.bogen(0, 0.012, 0.028, '#3a1418', 1.4, -2.6, -0.54, 5));
      k.bei(lage(0, 0.1, -0.01, 0, -0.2), () => { k.drehkoerper([[0.062, 0], [0.068, 0.028], [0.058, 0.026]], 10, glueht('#ffc54a', 0.55, 0.7)); for (let i = 0; i < 5; i++) { const w = i * 1.257; k.bei(lage(Math.sin(w) * 0.062, 0.024, Math.cos(w) * 0.062, w), () => k.blatt([[-0.02, 0], [0.02, 0], [0, 0.05]], glueht('#ffd86a', 0.6, 0.6))); } });
    });
    for (const s of [-1, 1]) for (const [vz, weit] of [[0.12, 0.3], [0.02, 0.36], [-0.08, 0.33]] as const) k.schlauch([[s * 0.07, 0.3, vz * 0.6], [s * weit * 0.7, 0.4, vz * 1.3], [s * weit, 0.15, vz * 2]], (t) => 0.02 - t * 0.009, 5, haut);
  });
  // Die Antennenanlage hinter ihr.
  for (const [x, z, h] of [[-0.55, -4.72, 0.95], [0.55, -4.72, 0.95], [0, -4.96, 1.35]] as const) k.bei(lage(x, boden(x, z), z), () => {
    for (let i = 0; i < 3; i++) { const w = i * 2.094; k.linie([Math.sin(w) * 0.09, 0, Math.cos(w) * 0.09], [0, h, 0], 2.6, '#8f7ab8'); }
    for (let i = 1; i < 6; i++) { const q = 0.09 * (1 - i / 6), hh = (h * i) / 6, p = (w: number): P3 => [Math.sin(w) * q, hh, Math.cos(w) * q]; k.linie(p(0), p(2.094), 1.4, '#c7b8e4'); k.linie(p(2.094), p(4.188), 1.4, '#c7b8e4'); k.linie(p(4.188), p(0), 1.4, '#c7b8e4'); }
  });
}
function schuessel(k: Bastler, r: number): void {
  k.bei(lage(0, 0, 0, 0, 1.05), () => { k.drehkoerper([[0, 0], [r * 0.5, r * 0.1], [r, r * 0.42], [r * 0.96, r * 0.44], [r * 0.48, r * 0.14], [0, r * 0.05]], 12, glatt('#d9c8f0', 0.8)); k.linie([0, 0, 0], [0, r * 0.75, 0], 2, '#8f7ab8'); k.bei(lage(0, r * 0.78, 0), () => k.kugel(r * 0.13, 6, glueht('#ff6fd0', 1.1))); });
  schein(k, 0, r * 0.4, r * 0.65, r * 1.1, '#ff6fd0', 0.55);
}

function muell(k: Bastler, z: () => number): void {
  const x = -2.54, bz = 2.75, y = boden(x, bz); schatten(k, x, bz, 0.42);
  k.bei(lage(x, y, bz), () => {
    k.drehkoerper([[0.3, 0], [0.27, 0.08], [0.18, 0.18], [0.08, 0.25], [0, 0.26]], 9, papp('#7a7440'), -1);
    for (let i = 0; i < 12; i++) { const w = i * 2.4, d = 0.24 * Math.sqrt((i + 1) / 12), h = 0.25 - d * 0.75; k.bei(lage(Math.sin(w) * d, h, Math.cos(w) * d, w, z() - 0.5, z() - 0.5), () => k.quader(0.05 + z() * 0.04, 0.03 + z() * 0.03, 0.05, papp(['#c96f4a', '#8fa9c9', '#d8c06a', '#a0a86a', '#b48a9c'][i % 5]!, 0.6))); }
    // Ein Apfelbutzen, eine Gräte, eine alte Schraube: für sie sind das Baumstämme.
    k.bei(lage(0.1, 0.2, 0.12, 0.6, 0, 0.5), () => { k.drehkoerper([[0.05, 0], [0.028, 0.05], [0.028, 0.1], [0.055, 0.15], [0, 0.16]], 8, papp('#f2d9a0', 0.7), -1); k.linie([0, 0.15, 0], [0.02, 0.21, 0], 2, '#6a4a2c'); });
    k.bei(lage(-0.14, 0.17, 0.1, -0.5, 0.3, -0.7), () => { k.linie([0, 0, 0], [0, 0.26, 0], 2.6, '#f4ecd8'); for (let i = 0; i < 5; i++) k.linie([-0.05 + i * 0.006, 0.06 + i * 0.035, 0], [0.05 - i * 0.006, 0.06 + i * 0.035, 0], 2, '#f4ecd8'); });
    k.bei(lage(-0.05, 0.22, -0.1, 0.4, -0.5, 0.35), () => { k.drehkoerper([[0.022, 0], [0.022, 0.16], [0.05, 0.165], [0.05, 0.19], [0, 0.2]], 8, STAHL); });
  });
  // Der Schlammtümpel daneben leuchtet und blubbert (Getriebe).
  const px = -2.15, pz = 2.95; k.bei(lage(px, boden(px, pz) + 0.012, pz, 0, -R), () => k.blatt(kreis(0.17, 12).map(([a, b], i): P2 => [a * (1 + 0.12 * Math.sin(i * 2.3)), b * (0.85 + 0.1 * Math.cos(i * 1.7))]), { ...glueht('#8cff4a', 0.6, 1.4), linienfarbe: '#4a6a24' })); schein(k, px, boden(px, pz) + 0.1, pz, 0.36, '#8cff4a', 0.4);
}

function wiese(k: Bastler, z: () => number, fein: boolean): void {
  const { x, z: mz, r } = kammer('wiese');
  for (let i = 0; i < (fein ? 46 : 28); i++) {
    const w = z() * 6.283, d = r * (0.72 + z() * 0.26), px = x + Math.sin(w) * d, pz = mz + Math.cos(w) * d; if (hohl(px, pz) > -0.02 || hohl(px, pz) < -0.3 || pz < 1.9) continue;
    k.bei(lage(px, boden(px, pz), pz, z() * 6), () => {
      const h = 0.13 + z() * 0.16, f = ['#7fd06a', '#5fb860', '#a4e07a'][i % 3]!; for (const [a, n] of [[-0.03, -0.05], [0, 0.02], [0.03, 0.06]] as const) k.blatt([[a - 0.013, 0], [a + 0.013, 0], [a + n, h * (1 - Math.abs(n) * 2)]], papp(f, 0.5));
      if (i % 5 === 0) { k.linie([0, 0, 0], [0.01, h + 0.05, 0], 1.6, '#5fb860'); k.bei(lage(0.01, h + 0.06, 0, 0, -0.9), () => { for (let b = 0; b < 5; b++) k.bei(new Matrix4().makeRotationZ(b * 1.257), () => k.blatt([[0, 0.008], [0.022, 0.03], [0, 0.06], [-0.022, 0.03]], glatt(['#fff4da', '#ffb0d8', '#ffd86a'][(i / 5) % 3 | 0]!, 0.5))); k.blatt(kreis(0.014, 6), glueht('#ffd84a', 0.4), [], 0.006); }); }
    });
  }
}

function tor(k: Bastler): void {
  // Das Tor in der Außenwand: ein Ring aus Stahl, davor zwei Schilderhäuschen.
  const { x, z } = kammer('tor'), w = 1.15, gx = x + Math.sin(w) * 0.6, gz = z + Math.cos(w) * 0.6, y = boden(gx, gz);
  k.bei(lage(gx, y, gz, w + Math.PI), () => {
    const bogen = (r: number): P2[] => Array.from({ length: 13 }, (_, i): P2 => { const a = (i / 12) * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r * 1.15 + 0.1]; });
    k.platte([[0.33, 0], ...bogen(0.33), [-0.33, 0]], 0.09, papp('#8a5a6a'), papp('#8a5a6a', 0), papp('#6a4058', 0), [[...bogen(0.23)].reverse().concat([[-0.0, 0.03]]).map(([a, b]): P2 => [a, Math.max(0.03, b)])]);
    k.bei(lage(0, 0, -0.05), () => k.blatt([[0.24, 0], ...bogen(0.24), [-0.24, 0]], glueht('#ff5a3c', 0.42)));
    for (const a of [-0.14, -0.07, 0, 0.07, 0.14]) k.bei(lage(a, 0, -0.03), () => k.quader(0.018, 0.33 - Math.abs(a) * 0.6, 0.018, STAHL));
    for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI; k.bei(lage(Math.cos(a) * 0.28, Math.sin(a) * 0.32 + 0.1, 0.006), () => k.blatt(kreis(0.018, 6), glueht('#ffd35a', 0.9))); }
    schein(k, 0, 0.22, 0.05, 0.5, '#ff4a30', 0.42);
    for (const s of [-1, 1]) k.bei(lage(s * 0.44, 0, 0.12), () => { k.quader(0.13, 0.24, 0.12, papp(s < 0 ? '#ff6a5a' : '#ffe9c8')); k.bei(lage(0, 0.24, 0), () => k.drehkoerper([[0.105, 0], [0, 0.1]], 4, papp('#8a3a4a'), 2)); k.bei(lage(0, 0.03, 0.062), () => k.blatt([[-0.04, 0], [0.04, 0], [0.04, 0.12], [0, 0.16], [-0.04, 0.12]], { farbe: '#3a1a30', linie: 0.6 })); });
  });
  // Unten am Aufzug: eine Fassung aus Kupfer, und ganz oben, unter dem Rand, der Steg nach draußen.
  k.bei(lage(AUFZUG.x, boden(AUFZUG.x, AUFZUG.z), AUFZUG.z), () => { k.drehkoerper([[0.19, 0], [0.19, 0.04], [0.15, 0.06], [0.13, 0.03]], 12, KUPFER); k.drehkoerper([[0.192, 0.012], [0.197, 0.02], [0.192, 0.028]], 12, glueht('#7ff3e0', 0.9)); });
  k.bei(lage(AUFZUG.x + 0.12, AUFZUG.oben - 0.1, AUFZUG.z + 0.12, 0.8), () => k.quader(0.16, 0.03, 0.5, HOLZ));
  for (const s of [-1, 1]) k.linie([AUFZUG.x + s * 0.1, AUFZUG.unten, AUFZUG.z], [AUFZUG.x + s * 0.1, AUFZUG.oben + 0.3, AUFZUG.z], 1, '#bfeaf0');
}

function bruecken(k: Bastler): void {
  for (const b of BRUECKEN) {
    const n = 9; k.stueck(() => {
      for (let i = 0; i < n; i++) { const z0 = b.z - b.l / 2 + (i / n) * b.l, z1 = z0 + b.l / n, y0 = trittHoehe(b.x, z0 + 0.001), y1 = trittHoehe(b.x, z1 - 0.001); k.bei(lage(b.x, (y0 + y1) / 2 - 0.035, (z0 + z1) / 2, 0, -Math.atan2(y1 - y0, z1 - z0)), () => k.quader(b.b + 0.08, 0.03, (b.l / n) * 0.9, HOLZ)); }
      for (const s of [-1, 1]) {
        const p = Array.from({ length: 7 }, (_, i): P3 => { const z = b.z - b.l / 2 + (i / 6) * b.l; return [b.x + s * (b.b / 2 + 0.03), trittHoehe(b.x, Math.max(b.z - b.l / 2 + 0.001, Math.min(b.z + b.l / 2 - 0.001, z))) + 0.12, z]; });
        k.schlauch(p, 0.012, 5, GOLD); for (const [i, q] of p.entries()) if (i % 2 === 0) { k.linie([q[0], q[1] - 0.14, q[2]], q, 2.4, '#8a5230'); k.bei(lage(q[0], q[1] + 0.02, q[2]), () => k.kugel(0.022, 6, glueht('#7ff3e0', 1))); }
      }
    });
  }
}

/** Leitungen auf der Erde, von Kammer zu Kammer; Lichtperlen laufen darin entlang (Getriebe). */
export const LEITUNGEN: readonly (readonly (readonly [number, number])[])[] = [
  [[3.1, -1.4], [3.35, -2.9], [2.7, -4.05], [1.25, -4.75], [0.6, -5]], [[-3.1, -1.3], [-3.3, -3], [-2.65, -4.05], [-1.3, -4.75], [-0.6, -5]], [[1.55, -0.15], [1.1, -0.28], [0.62, -0.05]], [[-1.6, -0.1], [-1.1, -0.28], [-0.62, -0.05]],
  [[-1.62, 1.75], [-1.3, 1.45], [-0.7, 1.35]], [[1.75, 1.95], [1.3, 1.5], [0.7, 1.35]], [[1.6, -1.75], [1.52, -2.05]], [[-1.6, -1.75], [-1.52, -2.05]],
];
export const aufLeitung = (nr: number, t: number): P3 => { const l = LEITUNGEN[nr]!, f = Math.min(0.9999, Math.max(0, t)) * (l.length - 1), i = Math.floor(f), r = f - i, x = l[i]![0] + (l[i + 1]![0] - l[i]![0]) * r, z = l[i]![1] + (l[i + 1]![1] - l[i]![1]) * r; return [x, erde(x, z) + 0.045, z]; };

/** Was in der Erde steckt: Steine, Kristalle, Wurzeln, und ein paar Dinge, die Menschen verloren haben. */
function inDerErde(k: Bastler, z: () => number, fein: boolean): void {
  LEITUNGEN.forEach((_, nr) => { const n = 10; k.schlauch(Array.from({ length: n + 1 }, (__, i) => aufLeitung(nr, i / n)), 0.024, 5, papp('#8f6fc0', 0.6)); for (const t of [0.02, 0.5, 0.98]) { const p = aufLeitung(nr, t); k.bei(lage(...p), () => k.kugel(0.042, 6, GOLD)); } });
  let da = 0; const orte: [number, number][] = [];
  for (let mal = 0; mal < 900 && da < (fein ? 74 : 44); mal++) {
    const w = z() * 6.283, d = 0.7 + z() * 4.2, x = Math.sin(w) * d, pz = Math.cos(w) * d, h = hohl(x, pz); if (h < 0.17 || imStrom(x, pz) < 0.2 || orte.some(([a, b]) => Math.hypot(a - x, b - pz) < 0.26) || LEITUNGEN.some((_, nr) => [0, 0.25, 0.5, 0.75, 1].some((t) => { const p = aufLeitung(nr, t); return Math.hypot(p[0] - x, p[2] - pz) < 0.2; }))) continue;
    orte.push([x, pz]); const art = da++ % 6, y = erde(x, pz);
    k.bei(lage(x, y, pz, w * 3, (z() - 0.5) * 0.3), () => {
      if (art === 0 || art === 3) { const r = 0.05 + z() * 0.07; k.bei(lage(0, r * 0.25, 0), () => k.kugel(r, 6, papp(['#8b7aa6', '#a58aa0', '#74688f'][da % 3]!, 0.8), r * 0.7)); }
      else if (art === 1) { const f = ['#2fb4e8', '#e8479f', '#f0962a'][da % 3]!; for (let i = 0; i < 4; i++) k.bei(lage(Math.sin(i * 1.9) * 0.05, -0.02, Math.cos(i * 1.9) * 0.05, i * 1.9, 0.35 + z() * 0.3), () => { const g = 0.1 + z() * 0.13; k.drehkoerper([[0.026, 0], [0.03, g * 0.7], [0, g]], 5, { ...glueht(f, 0.16, 0.8), linienfarbe: '#3a2350' }, 2); }); schein(k, 0, 0.1, 0, 0.3, f, 0.36); }
      else if (art === 2) { for (let i = 0; i < 3; i++) { const g = 0.07 + z() * 0.1; k.bei(lage(Math.sin(i * 2.2) * 0.06, 0, Math.cos(i * 2.2) * 0.06), () => { k.drehkoerper([[0.013, 0], [0.01, g]], 4, glatt('#f6e6d8', 0.4)); k.bei(lage(0, g, 0), () => k.drehkoerper([[0.045, 0], [0.036, 0.022], [0, 0.036]], 7, { ...glueht('#2fc4b0', 0.3, 0.6), linienfarbe: '#2a4a58' }, -1)); }); } }
      else if (art === 4) { const l = 0.3 + z() * 0.25; k.schlauch([[-l / 2, -0.03, 0], [-l / 5, 0.05, 0.05], [l / 6, 0.03, -0.05], [l / 2, -0.03, 0.02]], (t) => 0.026 * (1 - Math.abs(t - 0.4)), 5, papp('#9a6a50', 0.7)); }
      else {
        // Ein Schneckenhaus aus Urzeiten, als Spirale in einer Scheibe.
        const r = 0.09 + z() * 0.05; k.bei(lage(0, 0.02, 0, 0, -R + 0.2), () => { k.platte(kreis(r, 12), 0.04, papp('#d8b08a', 0.8), papp('#d8b08a', 0), papp('#b98a68', 0)); k.zug(Array.from({ length: 22 }, (_, i): P2 => { const a = i * 0.62, q = r * 0.86 * (1 - i / 23); return [Math.cos(a) * q, Math.sin(a) * q]; }), '#7a4a3a', 1.5); });
      }
    });
  }
  // Verloren und nie wiedergefunden: ein Knopf, eine Münze, eine Murmel, eine Büroklammer.
  const stecke = (x: number, pz: number, dreh: number, kipp: number, bau: () => void, hoch = 0.05): void => k.bei(lage(x, erde(x, pz) + hoch, pz, dreh, kipp), () => k.stueck(bau));
  stecke(-1.15, 0.28, 0.4, -0.95, () => { k.platte(kreis(0.2, 16), 0.045, papp('#4f9fd0'), papp('#4f9fd0', 0), papp('#3a7aa8', 0), []); k.bogen(0, 0, 0.145, '#2a5a80', 1.2, 0, 6.283, 14); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) k.blatt(kreis(0.026, 7).map(([q, v]): P2 => [q + a * 0.045, v + b * 0.045]), { farbe: '#2b1d45', linie: 0.7 }, [], 0.004); }, 0.07);
  stecke(1.2, 0.22, -0.5, -1.0, () => { k.platte(kreis(0.19, 18), 0.03, GOLD, papp('#c98f30', 0), papp('#b97f28', 0)); k.bogen(0, 0, 0.16, '#8a5a1c', 1.1, 0, 6.283, 16); k.zug([[-0.02, 0.085], [0.02, 0.1], [0.02, -0.09]], '#8a5a1c', 2.6); k.zug([[-0.03, -0.09], [0.07, -0.09]], '#8a5a1c', 2.6); }, 0.06);
  stecke(-0.95, 1.5, 0, 0, () => { k.kugel(0.13, 12, { farbe: '#7fe0c8', linie: 0.9, licht: [0.25, 0] }); k.bei(lage(-0.04, 0.09, 0.085, -0.4, -0.7), () => k.blatt(kreis(0.03, 7), glueht('#ffffff', 0.8))); }, 0.07);
  stecke(1.15, 1.62, 0.9, -1.35, () => { const p: P2[] = [[-0.05, -0.12], [-0.05, 0.14], [-0.02, 0.18], [0.03, 0.18], [0.06, 0.14], [0.06, -0.14], [0.03, -0.18], [-0.02, -0.18], [-0.08, -0.12], [-0.08, 0.12]]; k.schlauch(p.map(([a, b]): P3 => [a, b, 0]), 0.011, 5, STAHL); }, 0.045);
  // Wurzeln des Baums, die ringsum von der Decke hängen.
  for (let i = 0; i < (fein ? 15 : 9); i++) {
    const w = i * ((2 * Math.PI) / (fein ? 15 : 9)) + 0.25; if (Math.cos(w) < -0.62) continue; const r0 = 3.1 + z() * 0.5, r1 = 4.5 + z() * 0.4, s = Math.sin(w), c = Math.cos(w), y1 = -1.5 - z() * 0.7;
    k.schlauch([[s * r0 * 0.86, -0.32, c * r0 * 0.86], [s * r0 * 1.12, -0.62, c * r0 * 1.12], [s * (r1 - 0.3) + c * 0.2, -1.0, c * (r1 - 0.3) - s * 0.2], [s * r1, y1, c * r1], [s * (r1 + 0.1) - c * 0.12, y1 - 0.7, c * (r1 + 0.1) + s * 0.12]], (t) => 0.1 * (1 - t) + 0.02, 6, papp('#8a5a52', 0.9));
  }
}

function roehrenhalter(k: Bastler): void {
  for (const { punkte } of ROEHREN) {
    const dreh = new Quaternion(), v = new Vector3(), hoch = new Vector3(0, 1, 0), m = new Matrix4();
    for (let i = 0; i + 1 < punkte.length; i++) for (const t of [0, 0.5]) { const a = punkte[i]!, b = punkte[i + 1]!; v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); dreh.setFromUnitVectors(hoch, v); m.makeRotationFromQuaternion(dreh).setPosition(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); k.bei(m, () => k.drehkoerper([[0.118, -0.018], [0.135, -0.012], [0.135, 0.012], [0.118, 0.018]], 9, i % 2 ? GOLD : KUPFER)); }
    const [a, b] = [punkte[0]!, punkte[punkte.length - 1]!];
    for (const [x, y, z] of [a, b]) k.bei(lage(x, y - 0.1, z), () => k.drehkoerper([[0.17, -0.06], [0.17, 0], [0.12, 0.06]], 10, KUPFER));
  }
}

const RAEDER = 2, BLASEN = 5;
export function zahnrad(k: Bastler, r: number, zaehne: number, farbe: string, dick = 0.04): void {
  const u: P2[] = []; for (let i = 0; i < zaehne * 4; i++) { const w = (i / (zaehne * 4)) * 2 * Math.PI, q = i % 4 < 2 ? r : r * 0.8; u.push([Math.cos(w) * q, Math.sin(w) * q]); }
  k.platte(u, dick, papp(farbe), papp(farbe, 0), papp(farbe, 0), [kreis(r * 0.24, 8)]); k.bogen(0, 0, r * 0.52, '#3a2a40', 1, 0, 6.283, 12);
}

/** Alles, was sich in den Kammern rührt. `stelle` rechnet die Lagen, geordnet wie die Gelenke gebaut sind. */
export class Getriebe {
  readonly gelenke: Bone[];
  private readonly kristall: Bone; private readonly leib: Bone; private readonly fuehler: Bone[]; private readonly raeder: Bone[]; private readonly kran: Bone; private readonly funken: Bone; private readonly schuesseln: Bone[]; private readonly wellen: Bone[]; private readonly blasen: Bone[]; private readonly perlen: Bone[]; private readonly mobile: Bone; private readonly alarm: Bone[]; readonly beeren: Bone[]; readonly brocken: Bone;
  private readonly m = new Matrix4();
  constructor(k: Bastler, fein: boolean) {
    const g = (n: string): Bone => k.gelenk(n), viele = (n: string, z: number): Bone[] => Array.from({ length: z }, () => g(n));
    this.kristall = g('kristall'); this.leib = g('leib'); this.fuehler = viele('fuehler', 2); this.raeder = viele('rad', RAEDER); this.kran = g('kran'); this.funken = g('funken'); this.schuesseln = viele('schuessel', 3); this.wellen = viele('welle', 3); this.blasen = viele('blase', BLASEN); this.perlen = viele('perle', LEITUNGEN.length * 2); this.mobile = g('mobile'); this.alarm = viele('alarm', 2); this.beeren = viele('beeren', 3); this.brocken = g('brocken');
    this.gelenke = [...k.gelenke];
    const e = fein ? 14 : 10;
    k.an(this.leib, () => { k.bei(lage(0, 0, 0, 0, 0.25), () => { k.kugel(0.24, e, HAUT, 0.23); for (const [h, r] of [[-0.12, 0.215], [-0.02, 0.243], [0.08, 0.235]] as const) k.drehkoerper([[r, h - 0.022], [r + 0.006, h], [r - 0.006, h + 0.022]], e, glueht('#ffb24a', 0.7)); }); });
    this.fuehler.forEach((b, i) => k.an(b, () => { const s = i ? 1 : -1; k.schlauch([[0, 0, 0], [s * 0.06, 0.12, 0.03], [s * 0.15, 0.17, 0.1], [s * 0.2, 0.13, 0.18]], (t) => 0.013 - t * 0.005, 5, HAUT); k.bei(lage(s * 0.2, 0.13, 0.18), () => k.kugel(0.02, 6, glueht('#ff9ad6', 0.9, 0.5))); }));
    k.an(this.kristall, () => { for (const [x, y, z, s, d] of [[0, 0, 0, 0.13, 0.4], [0.07, 0.11, 0.03, 0.09, 1.1], [-0.08, 0.08, -0.03, 0.08, 0.2], [0.01, -0.12, 0.05, 0.085, 0.9], [-0.03, 0.2, 0.0, 0.07, 1.6]] as const) k.bei(lage(x, y, z, d, 0.6, d), () => k.quader(s, s, s, { ...glueht('#ffd98a', 0.75, 0.8), linienfarbe: '#a85a1c' })); schein(k, 0, 0.05, 0, 0.4, '#ffc04a', 0.6); });
    this.raeder.forEach((b, i) => k.an(b, () => zahnrad(k, i ? 0.13 : 0.19, i ? 9 : 13, i ? '#ffb84a' : '#e0785a')));
    k.an(this.kran, () => { k.drehkoerper([[0.05, 0], [0.04, 0.04]], 8, STAHL); k.quader(0.04, 0.5, 0.04, papp('#ffcf4a')); k.bei(lage(0, 0.48, 0.14), () => k.quader(0.035, 0.035, 0.44, papp('#ffcf4a'))); k.linie([0, 0.62, 0], [0, 0.5, 0.34], 1.4, '#4a5570'); k.linie([0, 0.62, 0], [0, 0.48, 0], 2, '#4a5570'); k.linie([0, 0.48, 0.33], [0, 0.26, 0.33], 1.2, '#d8dfe8'); k.bei(lage(0, 0.2, 0.33), () => k.kugel(0.035, 6, papp('#ff6a5a', 0.7))); });
    k.an(this.funken, () => { schein(k, 0, 0, 0, 0.2, '#9fe4ff', 1); for (let i = 0; i < 6; i++) { const w = i * 1.047; k.linie([Math.sin(w) * 0.02, Math.cos(w) * 0.02, 0], [Math.sin(w) * 0.09, Math.cos(w) * 0.09, 0.03], 1.8, '#fff6c0'); } });
    this.schuesseln.forEach((b, i) => k.an(b, () => schuessel(k, i === 2 ? 0.2 : 0.15)));
    this.wellen.forEach((b) => k.an(b, () => k.bei(lage(0, 0, 0, 0, -R), () => k.bogen(0, 0, 0.3, '#ff8fdc', 2.2, 0, 6.283, 18))));
    this.blasen.forEach((b) => k.an(b, () => k.kugel(0.035, 7, { ...glueht('#c4ff8a', 0.6, 0.6), linienfarbe: '#4a6a24' })));
    this.perlen.forEach((b) => k.an(b, () => { k.kugel(0.034, 5, glueht('#c8fff4', 1)); schein(k, 0, 0, 0, 0.14, '#7ff3e0', 0.9); }));
    k.an(this.mobile, () => { for (let i = 0; i < 4; i++) { const w = i * R; k.linie([0, 0, 0], [Math.sin(w) * 0.14, 0, Math.cos(w) * 0.14], 1.6, '#c9a06a'); k.linie([Math.sin(w) * 0.14, 0, Math.cos(w) * 0.14], [Math.sin(w) * 0.14, -0.08 - (i % 2) * 0.03, Math.cos(w) * 0.14], 0.9, '#fff4da'); k.bei(lage(Math.sin(w) * 0.14, -0.11 - (i % 2) * 0.03, Math.cos(w) * 0.14, w), () => k.kugel(0.026, 6, glueht(['#ffd35a', '#7ff3e0', '#ff8fc4', '#fff4da'][i]!, 0.6, 0.6))); } });
    this.alarm.forEach((b) => k.an(b, () => { k.drehkoerper([[0.04, -0.02], [0.045, 0.0]], 8, STAHL); k.kugel(0.036, 7, glueht('#ff4a30', 0.9, 0.6)); }));
    // Futter: ein Häufchen Honigtau, das kleiner wird, und die große Beere, die sie zusammen schleppen.
    this.beeren.forEach((b) => k.an(b, () => { for (const [x, y, z, r] of [[0, 0.06, 0, 0.08], [0.1, 0.045, 0.04, 0.06], [-0.08, 0.05, 0.06, 0.065], [0.03, 0.045, -0.1, 0.06], [-0.06, 0.04, -0.07, 0.05], [0.01, 0.15, 0.01, 0.055]] as const) k.bei(lage(x, y, z), () => k.kugel(r, fein ? 9 : 7, { ...glueht('#ffbf3a', 0.55, 0.8), linienfarbe: '#a85a1c' })); schein(k, 0, 0.1, 0, 0.36, '#ffb52e', 0.5); }));
    k.an(this.brocken, () => { k.bei(lage(0, 0.17, 0), () => { k.kugel(0.13, 11, { ...papp('#e0385a', 1), licht: [0.14, 0] }, 0.12); for (let i = 0; i < 9; i++) { const w = i * 2.4, h = -0.05 + (i % 3) * 0.06, q = Math.sqrt(Math.max(0, 0.0169 - h * h)) * 1.01; k.bei(lage(Math.sin(w) * q, h, Math.cos(w) * q, w), () => k.blatt([[-0.008, -0.012], [0.008, -0.012], [0, 0.014]], { farbe: '#ffe08a' }, [], 0.003)); } for (let i = 0; i < 5; i++) k.bei(lage(0, 0.115, 0, i * 1.257, -0.5), () => k.blatt([[-0.022, 0], [0, 0.02], [0.022, 0], [0, 0.085]], papp('#6fc04a', 0.7))); }); });
  }
  private lege(b: Bone, m: Matrix4): void { b.matrix.copy(m); b.matrixWorldNeedsUpdate = true; }
  stelle(zeit: number, unruhe: number, quellen: readonly { x: number; z: number; menge: number; schwer: boolean }[], brocken: { x: number; z: number; w: number; getragen: boolean } | null): void {
    const { m } = this, // Was gerade nicht da ist, steckt winzig in der Erde.
      null0 = m.clone().makeScale(1e-4, 1e-4, 1e-4).setPosition(0, -3, 0);
    const yr = boden(2.42, -0.85); this.lege(this.kristall, lage(2.42, yr + 0.43 + 0.02 * Math.sin(zeit * 1.1), -0.85, zeit * 0.5));
    const yt = boden(0, -4.45), puls = 1 + 0.045 * Math.sin(zeit * 1.6); this.lege(this.leib, lage(0, yt + 0.31, -4.72).multiply(new Matrix4().makeScale(puls, 2 - puls, puls)));
    this.fuehler.forEach((b, i) => { const s = i ? 1 : -1; this.lege(b, lage(s * 0.05, yt + 0.54, -4.33, s * 0.12 * Math.sin(zeit * 1.9 + i), 0.12 * Math.sin(zeit * 2.3 + i * 2) + unruhe * 0.4, 0)); });
    const yw = boden(-2.58, -0.85); this.lege(this.raeder[0]!, lage(-2.58 + 0.24, yw + 0.52, -0.85 - 0.02, 0.5, 0, zeit * 0.9)); this.lege(this.raeder[1]!, lage(-2.58 - 0.03, yw + 0.5, -0.85 + 0.13, 0.5, 0, -zeit * 1.3 + 0.2));
    const kd = 0.7 * Math.sin(zeit * 0.35); this.lege(this.kran, lage(-2.72, boden(-2.72, -0.28), -0.28, 2.2 + kd));
    const blitz = Math.sin(zeit * 21) * Math.sin(zeit * 1.7) > 0.25 ? 0.6 + 0.4 * Math.sin(zeit * 47) : 0; this.lege(this.funken, blitz > 0 ? lage(-2.03, boden(-2.12, -1.18) + 0.2, -1.12, zeit * 9, 0, zeit * 31).multiply(new Matrix4().makeScale(blitz, blitz, blitz)) : null0);
    ([[-0.55, -4.72, 0.95], [0.55, -4.72, 0.95], [0, -4.96, 1.35]] as const).forEach(([x, z, h], i) => { const y = boden(x, z) + h; this.lege(this.schuesseln[i]!, lage(x, y, z, 0.6 * Math.sin(zeit * (0.3 + i * 0.11) + i * 2))); const t = (zeit * 0.45 + i / 3) % 1, s = (0.25 + t * 1.3) * (t < 0.08 ? t / 0.08 : 1) * (t > 0.85 ? (1 - t) / 0.15 : 1); this.lege(this.wellen[i]!, lage(0, boden(0, -4.96) + 1.42 + t * 0.35, -4.9).multiply(new Matrix4().makeScale(Math.max(s, 1e-4), 1, Math.max(s, 1e-4)))); });
    this.blasen.forEach((b, i) => { const t = (zeit * (0.35 + i * 0.07) + i * 0.37) % 1, x = -2.15 + Math.sin(i * 2.4 + Math.floor(zeit * (0.35 + i * 0.07) + i * 0.37)) * 0.09, z = 2.95 + Math.cos(i * 1.7) * 0.07, s = t < 0.8 ? t / 0.8 : 1e-4; this.lege(b, lage(x, boden(-2.15, 2.95) + 0.01 + t * 0.05, z).multiply(new Matrix4().makeScale(Math.max(s, 1e-4), Math.max(s, 1e-4), Math.max(s, 1e-4)))); });
    this.perlen.forEach((b, i) => { const nr = i >> 1, l = LEITUNGEN[nr]!, lang = l.length, t = (zeit * (0.3 / (lang - 0.6)) * (1 + unruhe) + (i % 2) * 0.5 + nr * 0.21) % 1; this.lege(b, lage(...aufLeitung(nr, t))); });
    this.lege(this.mobile, lage(-2.2, boden(-2.3, -2.8) + 0.62, -3.02, zeit * 0.4));
    const an = unruhe > 0.04 ? 0.7 + 0.5 * Math.abs(Math.sin(zeit * 6)) : 0.75; ([[1.95, 2.95], [-0.62, -3.55]] as const).forEach(([x, z], i) => this.lege(this.alarm[i]!, lage(x, erde(x, z) + 0.05, z).multiply(new Matrix4().makeScale(an, an, an))));
    let n = 0; for (const q of quellen) if (!q.schwer && n < 3) { const s = 0.35 + 0.75 * Math.min(1, q.menge / 150); this.lege(this.beeren[n++]!, lage(q.x, boden(q.x, q.z), q.z, q.x * 7).multiply(new Matrix4().makeScale(s, s, s))); }
    for (; n < 3; n++) this.lege(this.beeren[n]!, null0);
    this.lege(this.brocken, brocken ? lage(brocken.x, trittHoehe(brocken.x, brocken.z) + (brocken.getragen ? 0.05 + 0.012 * Math.sin(zeit * 9) : -0.04), brocken.z, brocken.w, 0, 0.06 * Math.sin(zeit * 5)) : null0);
  }
}

/** Je Kammer ein Gelenk, obwohl sich keines bewegt: So fällt weg, was nicht im Bild ist. */
export function baueKammern(k: Bastler, fein: boolean): Bone[] {
  const z = wuerfel(20261231);
  return [() => laternen(k), () => reaktor(k, z), () => pilze(k, z, fein), () => brut(k, fein), () => werkstatt(k), () => thron(k, fein), () => muell(k, z), () => wiese(k, z, fein), () => tor(k), () => bruecken(k), () => inDerErde(k, z, fein), () => roehrenhalter(k)]
    .map((bau, i) => { const g = k.gelenk(`kammer${i}`); k.an(g, bau); return g; });
}
