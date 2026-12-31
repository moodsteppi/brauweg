/** Die Hauswand vom Bad, von außen: das Spalier mit Efeu bis ans Fensterbrett, daneben die Regenrinne, Ranken in den Ecken und ein Nistkasten. Das Fenster selbst baut badezimmer.ts. */
import type { Bone } from 'three';

import { BADECKE, KIPPFENSTER, SPALIER, WILDGARTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { amBoden, FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis, type Zufall } from '../formen';
import { ART, FORM, type Laubnetz } from './laubwerk';

const LATTE: Anstrich = { farbe: '#e7c48c', muster: 'dielen', linie: 1.2 }, ROHR: Anstrich = { farbe: '#8fa9a6', muster: 'stift', linie: 1.4 };
const EFEU = ['#4f8f4c', '#63a556', '#3f7d47', '#79b75f'] as const;
/** So hoch ist die Wand; die Rinne läuft darunter entlang. */
const TRAUFE = 11.7;

export function baueHauswand(k: Bastler, wand: Bone, fest: Bone, laub: Laubnetz, z: Zufall, fein: boolean): void {
  const Z = BADECKE.z, S = SPALIER;
  k.an(wand, () => {
    k.bei(lage(S.x, 0, Z), () => {
      // Zwei Holme und Sprossen, so weit auseinander, wie man greift. Alles steht eine Handbreit vor der Wand.
      k.stueck(() => {
        for (const x of [-S.b / 2, -S.b / 6, S.b / 6, S.b / 2]) k.bei(lage(x, 0, 0.13), () => k.quader(0.12, S.oben - 0.15, 0.07, { ...LATTE, quer: true }));
        for (let i = 0; i < 13; i++) k.bei(lage((z() - 0.5) * 0.05, 0.42 + i * 0.6, 0.2, 0, 0, (z() - 0.5) * 0.03), () => k.quader(S.b + 0.26, 0.11, 0.07, { ...LATTE, farbe: i % 2 ? '#f0d29c' : '#e7c48c' }));
      });
      // Das Fensterbrett: breit genug, um darauf zu stehen, auf zwei Konsolen.
      k.stueck(() => {
        k.bei(lage(0, KIPPFENSTER.sims - 0.18, 0.42), () => k.quader(4.9, 0.18, 0.9, { farbe: '#f4ead2', muster: 'stift', linie: 1.6 }));
        for (const x of [-1.95, 1.95]) k.bei(lage(x, KIPPFENSTER.sims - 0.18, 0), () => k.schlauch([[0, -0.95, 0.04], [0, -0.55, 0.16], [0, -0.12, 0.62]], 0.09, 6, { farbe: '#c9905a', muster: 'dielen', linie: 1.2 }));
      });
      k.bei(lage(1.95, KIPPFENSTER.sims, 0.45), () => { k.drehkoerper([[0.2, 0], [0.28, 0.4], [0.31, 0.4], [0.31, 0.5], [0.24, 0.5], [0, 0.46]], 9, { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.2 }, 0.5); });
    });
    // Die Rinne unter der Traufe, das Fallrohr, unten ein Bogen, aus dem es tropft.
    k.bei(lage(BADECKE.x + 0.1, TRAUFE, Z + 0.26, 0, 0, -Math.PI / 2), () => k.drehkoerper([[0.2, 0], [0.22, 0.05], [0.2, 0.1], [0.2, 29]], 8, ROHR, 0.5));
    k.stueck(() => k.schlauch([[27.2, TRAUFE - 0.05, Z + 0.26], [27.2, TRAUFE - 0.6, Z + 0.2], [27.2, 5, Z + 0.2], [27.2, 0.7, Z + 0.2], [27.2, 0.32, Z + 0.34], [27.2, 0.22, Z + 0.72]], 0.17, 8, ROHR));
    for (const y of [2.2, 5.6, 9]) k.bei(lage(27.2, y, Z + 0.2), () => k.drehkoerper([[0.21, 0], [0.23, 0.08], [0.21, 0.16]], 8, { ...ROHR, farbe: '#6d8784' }));
    // Ein Nistkasten, aus dem jemand herausschaut.
    k.bei(lage(20.6, 6.3, Z + 0.32), () => k.stueck(() => {
      k.quader(0.95, 1.15, 0.6, { farbe: '#6fa9b0', muster: 'dielen', linie: 1.4 });
      for (const s of [-1, 1]) k.bei(lage(s * 0.29, 1.32, 0.06, 0, 0, -s * 0.62), () => k.quader(0.82, 0.09, 0.84, { farbe: '#c2604f', muster: 'dielen', linie: 1.3 }));
      k.bei(lage(0, 0.68, 0.306), () => { k.blatt(kreis(0.24, 14), { farbe: '#3a2c2a', linie: 1.4 }); k.bei(lage(0, -0.06, 0.012), () => { k.blatt(kreis(0.15, 12), { farbe: '#f0c45c', linie: 1 }); for (const s of [-1, 1]) k.blatt(kreis(0.026, 6).map(([a, b]): P2 => [a + s * 0.055, b + 0.045]), { farbe: '#231d2a' }, [], 0.01); k.blatt([[-0.04, 0.01], [0, -0.05], [0.04, 0.01]], { farbe: '#e8743b' }, [], 0.012); }); });
      k.bei(lage(0, 0.32, 0.3, 0, Math.PI / 2), () => k.drehkoerper([[0.035, 0], [0.035, 0.3], [0, 0.3]], 5, { farbe: '#c9905a', linie: 1 }));
    }));
  });
  k.an(fest, () => k.bei(amBoden(27.2, 0.004, Z + 1.05), () => { k.blatt(kreis(0.55, 12).map(([a, b]): P2 => [a * 1.2, b * 0.8]), { farbe: '#7fc3cf', muster: 'papier', linie: 1.2, linienfarbe: '#4f8fb0' }); k.bogen(0.1, 0.05, 0.22, '#e9f7f6', 1.5, 0.3, 4.6, 8); }));

  // Efeu: am Spalier an den Seiten dicht, in der Mitte bleiben die Sprossen zu sehen. In den Ecken klettert er frei.
  const ranke = (x: number, y: number, vor: number, dicht: number, hell = 1): void => {
    const g = (0.3 + z() * 0.2) * dicht, w = (z() - 0.5) * 1.8, zz = Z + vor + z() * 0.1;
    laub.blatt([x - Math.sin(w) * g * 0.5, y + g * 0.6, zz], [Math.sin(w) * g * 1.25, -Math.cos(w) * g * 1.25, 0.1 + z() * 0.16], [Math.cos(w) * g * 0.66, Math.sin(w) * g * 0.66, (z() - 0.5) * 0.2], EFEU[Math.floor(z() * 4)]!, FORM.efeu, 0.16, ART.hecke, [x, zz], hell);
  };
  for (let i = 0; i < (fein ? 230 : 130); i++) { const h = z() ** 0.9, rand = z() < 0.86, s = z() < 0.5 ? -1 : 1, x = rand ? s * (S.b / 2 + 0.05 - z() ** 1.5 * 0.42 * (1.3 - h * 0.6)) : (z() - 0.5) * S.b; ranke(S.x + x + (rand ? s * z() * 0.3 : 0), 0.1 + h * (S.oben - 0.5), rand ? 0.24 : 0.1, 1); }
  const ecke = (x0: number, seite: number, hoch: number, breit: number, zahl: number): void => {
    for (let i = 0; i < zahl; i++) { const h = z(), weit = breit * (1 - h ** 1.4) * z() ** 0.8 + 0.15; ranke(x0 + seite * weit, 0.1 + h * hoch, 0.05, 1.15, 0.95); }
    k.an(wand, () => { for (let i = 0; i < 4; i++) { const p: P2[] = Array.from({ length: 7 }, (_, j): P2 => [x0 + seite * breit * (0.15 + i * 0.2) * (1 - j / 8) + (z() - 0.5) * 0.3, (j / 6) * hoch * (1 - i * 0.12)]); k.bei(lage(0, 0, Z + 0.03), () => k.zug(p, '#6b5138', 3.2 - i * 0.4)); } });
  };
  ecke(BADECKE.x + 0.1, 1, 9.2, 5, fein ? 230 : 120);
  ecke(32.4, -1, 7.4, 3.6, fein ? 130 : 70);
  // Um die Ecke herum, an der Seitenwand vom Bad.
  for (let i = 0; i < (fein ? 170 : 90); i++) {
    const h = z(), zz = Z - (0.1 + (1 - h ** 1.4) * z() ** 0.8 * 6), g = 0.34 + z() * 0.22, w = (z() - 0.5) * 1.8, x = BADECKE.x - 0.06 - z() * 0.1;
    laub.blatt([x, 0.1 + h * 8.8 + g * 0.6, zz - Math.sin(w) * g * 0.5], [-0.1 - z() * 0.16, -Math.cos(w) * g * 1.25, Math.sin(w) * g * 1.25], [(z() - 0.5) * 0.2, Math.sin(w) * g * 0.66, Math.cos(w) * g * 0.66], EFEU[Math.floor(z() * 4)]!, FORM.efeu, 0.16, ART.hecke, [x, zz], 0.95);
  }
  // Blumenkästen am Fuß der Wand gäbe es nur im Weg; stattdessen Stockrosen dicht an der Mauer.
  for (let i = 0; i < (fein ? 16 : 9); i++) {
    const x = 17 + z() * 9.4, zz = Z + 0.3 + z() * 0.25, h = 1.6 + z() * 1.6, w = (z() - 0.5) * 0.8;
    laub.halm([x, 0, zz], w, { hoch: h, breit: 0.04, aus: 0.12, farbe: '#6a9a4c', teile: 3 });
    for (let j = 0; j < 6; j++) laub.bluete([x + Math.sin(w) * 0.1 + (z() - 0.5) * 0.16, h * (0.45 + j * 0.1), zz + 0.1 + z() * 0.06], [(z() - 0.5) * 0.8, 0.25, 1], 0.19 - j * 0.018, ['#e86f8d', '#f6b7c6', '#c2476f', '#ffd9a0'][i % 4]!, 0.5 + j * 0.08, ART.luft, FORM.bluete, [x, zz]);
    for (let j = 0; j < 3; j++) { const v = z() * 3.1 - 1.55; laub.halm([x, 0.05 + j * 0.2, zz], v, { hoch: 0.25, breit: 0.17, aus: 0.42, farbe: '#6faf5c', form: FORM.efeu, teile: 1 }); }
  }
  void WILDGARTEN;
}
