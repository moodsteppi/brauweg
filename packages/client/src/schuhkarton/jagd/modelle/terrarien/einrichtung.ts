/**
 * Alles Übrige im Terrarienraum: das Gestell der Quallenkugel, der Futtertisch, was an den Wänden hängt und von der Decke. Auf dem Boden liegt nur Flaches: Durch den Raum laufen alle, auch
 * die Kreatur. Was höher hängt, hängt über Kopfhöhe; am Futtertisch liegt vorn nur Papier und Besteck, alles Hohe steht hinten an der Kante.
 */
import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { FUTTERTISCH, QUALLENKUGEL, TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, rundeck, type Haus, type Zufall } from '../formen';
import { bueschel, fladen, GLIMMT, LEUCHTET, nachNorden, nachWesten, papp, R, type P3 } from './bauteile';
import { KUGEL, LAMPEN, MOOSKUGELN } from './mass';

const T = TERRARIENRAUM, DUNKEL: Anstrich = { farbe: '#3a3550', muster: 'stift', linie: 1.3 }, HOLZ: Anstrich = { farbe: '#8a5f48', muster: 'tischholz', linie: 1.5, gross: 1.4 };
const messing = (): Anstrich => papp('#d9a548', 1.3);
/** An der Westwand mit dem Gesicht nach Osten, an der Nordwand nach Süden. */
const nachOsten = (x: number, y: number, z: number): ReturnType<typeof lage> => lage(x, y, z, R), nachSueden = (x: number, y: number, z: number): ReturnType<typeof lage> => lage(x, y, z);

export function baueEinrichtung(h: Haus, w: Zufall, fein: boolean): void {
  quallensockel(h, w, fein);
  futtertisch(h, w, fein);
  lampen(h, w, fein);
  mooskugeln(h, w, fein);
  ostwand(h, w, fein);
  suedwand(h, w, fein);
  westwand(h, w, fein);
  nordwand(h, w, fein);
  ranken(h, w, fein);
  boden(h, w, fein);
}

// ---------------------------------------------------------------- Kugel und Tisch

/** Ein Gestell wie um einen Globus. Sein Deckel ist so breit wie das Hindernis und liegt genau auf dessen Höhe. */
function quallensockel(h: Haus, _w: Zufall, fein: boolean): void {
  const { k, fest } = h.terrarien, { r, hoehe } = QUALLENKUGEL, n = fein ? 16 : 12, unten = KUGEL.y - KUGEL.r;
  k.an(fest, () => k.bei(lage(KUGEL.x, 0, KUGEL.z), () => k.stueck(() => {
    k.drehkoerper([[r - 0.06, 0], [r - 0.02, 0.1], [r - 0.16, 0.2], [0.74, 0.28], [0.6, 0.5], [0.72, 0.74], [0.95, unten + 0.1], [0.88, unten + 0.14], [0.55, unten + 0.04], [0, unten - 0.02]], n, papp('#5d4a86', 1.5), 0.8);
    k.drehkoerper([[0.615, 0.44], [0.67, 0.5], [0.625, 0.56]], n, messing(), -1);
    // Zwei Knöpfe und ein Lämpchen: Von unten wird das Wasser angestrahlt.
    for (const [w, f, l] of [[2.2, '#ff8fc8', true], [2.55, '#7df0e0', true], [5.3, '#ffd27a', true]] as const) k.bei(lage(Math.sin(w) * 0.99, 0.24, Math.cos(w) * 0.99, w, -0.9), () => { k.kugel(0.07, 7, papp(f, 1.2, l ? LEUCHTET : undefined), 0.05); });
    for (let i = 0; i < 4; i++) { const a = i * R + 0.5, bogen: P3[] = Array.from({ length: fein ? 8 : 5 }, (_, j, l = fein ? 7 : 4): P3 => { const t = -0.98 + (j / l) * 1.86, g = KUGEL.r + 0.055; return [Math.cos(a) * Math.cos(t) * g, KUGEL.y + Math.sin(t) * g, Math.sin(a) * Math.cos(t) * g]; }); k.schlauch(bogen, 0.045, 6, messing()); }
    k.bei(lage(0, hoehe - 0.15, 0), () => k.drehkoerper([[0, 0], [r - 0.06, 0], [r - 0.02, 0.05], [r - 0.02, 0.11], [r - 0.06, 0.15], [0, 0.15]], n, messing(), 0.8));
    k.bei(amBoden(0, hoehe + 0.01, 0), () => { k.blatt(kreis(r - 0.3, n), { farbe: '#5d4a86', muster: 'stift', linie: 1.2 }); });
  })));
}

function dose(k: Bastler, x: number, z: number, r: number, hoch: number, farbe: string, band: string, dreh: number, n: number, zeichen: 0 | 1 | 2): void {
  k.bei(lage(x, 0, z, dreh), () => {
    k.drehkoerper([[0, 0], [r, 0], [r, hoch], [r * 0.93, hoch + 0.03], [0, hoch + 0.03]], n, papp(farbe, 1.3), 0.8);
    k.drehkoerper([[r + 0.006, hoch * 0.22], [r + 0.006, hoch * 0.78]], n, papp(band, 0.9));
    // Das Etikett: ein Gesicht mit Fühlern, ein Fisch oder ein Wurm.
    k.bei(lage(0, hoch * 0.5, r + 0.016), () => {
      const g = Math.min(r * 0.52, hoch * 0.3);
      if (zeichen === 0) { k.blatt(kreis(g, 10), { farbe: '#8a3d66', linie: 0.9 }); for (const s of [-1, 1]) { k.blatt(kreis(g * 0.34, 7).map(([a, b]): P2 => [a + s * g * 0.42, b + g * 0.1]), { farbe: '#fffdf4', linie: 0.9 }, [], 0.004); k.zug([[s * g * 0.4, g * 0.85], [s * g * 0.75, g * 1.35]], '#8a3d66', 2.4, 0.004); } } else if (zeichen === 1) k.blatt([[-g, 0], [-g * 0.2, g * 0.55], [g * 0.5, g * 0.2], [g, g * 0.55], [g, -g * 0.55], [g * 0.5, -g * 0.2], [-g * 0.2, -g * 0.55]], { farbe: '#2f7d8f', linie: 0.9 });
      else k.zug([[-g, -g * 0.3], [-g * 0.5, g * 0.4], [0, -g * 0.3], [g * 0.5, g * 0.4], [g, -g * 0.2]], '#b0455f', 4.5, 0.002);
    });
  });
}
function futtertisch(h: Haus, _w: Zufall, fein: boolean): void {
  const { k, oben, fest } = h.terrarien, F = FUTTERTISCH, b = F.x1 - F.x0, t = F.z1 - F.z0, n = fein ? 12 : 8;
  k.an(oben, () => k.bei(lage((F.x0 + F.x1) / 2, F.hoehe - 0.4, (F.z0 + F.z1) / 2), () => {
    k.stueck(() => {
      k.quader(b, 0.4, t, HOLZ);
      for (const x of [-2.1, 0, 2.1]) k.bei(lage(x, 0.2, -t / 2 - 0.006, Math.PI), () => { k.blatt(kasten(1.7, 0.27), { farbe: '#a87657', muster: 'tischholz', linie: 1.2 }); k.blatt(kasten(0.3, 0.06), { farbe: '#d9a548', linie: 0.9 }, [], 0.008); });
    });
    k.bei(lage(0, 0.4, 0), () => {
      // Flach, hier läuft man: die Liste mit Häkchen, ein Schneidebrett mit Resten, die Pinzette, ein Klecks.
      k.bei(amBoden(-0.5, 0.014, 0.1, 0.12), () => { k.blatt(kasten(1.25, 1.6), { farbe: '#fff8e4', muster: 'papier', linie: 1.3 }); for (let i = 0; i < 5; i++) { const y = 0.5 - i * 0.26; k.zug([[-0.12, y], [0.3 + 0.18 * Math.sin(i * 3), y]], '#7a7488', 2.2, 0.005); k.blatt(kasten(0.17, 0.17).map(([u, v]): P2 => [u - 0.4, v + y]), { farbe: '#fffdf4', linie: 1.2 }, [], 0.004); if (i < 3) k.zug([[-0.47, y], [-0.4, y - 0.06], [-0.29, y + 0.12]], '#2f9a5f', 3, 0.01); } });
      k.bei(amBoden(-2.3, 0.02, -0.25, -0.15), () => { k.blatt(rundeck(1.5, 1.1, 0.16, 3), { farbe: '#e0b981', muster: 'tischholz', linie: 1.4 }); for (const [u, v, g] of [[-0.42, 0.12, 0.1], [0.04, 0.26, 0.07], [0.36, -0.1, 0.09], [-0.1, -0.24, 0.06]] as const) k.blatt(fladen(g * 2, g * 1.5, 6, 0.2, u * 9).map(([p, q]): P2 => [p + u, q + v]), { farbe: u > 0 ? '#d9566f' : '#7fb04f', linie: 0.9 }, [], 0.008); });
      k.bei(amBoden(0.75, 0.014, -0.55, 0.5), () => { for (const s of [-1, 1]) k.blatt([[-0.6, s * 0.02], [-0.5, s * 0.09], [0.1, s * 0.11], [0.6, s * 0.015], [0.1, s * 0.055], [-0.5, s * 0.035]].map(([u, v]): P2 => [u!, v!]), { farbe: '#b9c6d4', linie: 0.9 }, [], s > 0 ? 0.004 : 0); });
      k.bei(amBoden(0.55, 0.014, 0.75, 0.3), () => k.blatt(fladen(0.5, 0.34, 9, 0.22), { farbe: '#79b87c' }));
      // Hinten an der Kante: Dosen, Näpfe und eine Waage.
      dose(k, -3.05, 1.12, 0.3, 0.72, '#d9566f', '#ffe9c4', Math.PI - 0.2, n, 0); dose(k, -2.35, 1.2, 0.25, 0.52, '#4f9fae', '#fff3d6', Math.PI + 0.15, n, 1); dose(k, -1.72, 1.12, 0.3, 0.88, '#e8a53f', '#fff6dc', Math.PI, n, 2); dose(k, -1.24, 1.28, 0.18, 0.6, '#6f9a4c', '#f7edc8', Math.PI + 0.3, n, 0);
      for (const [x, f, i] of [[-0.78, '#8d6fc0', '#7fb04f'], [-0.2, '#4f9fae', '#d9566f']] as const) k.bei(lage(x, 0, 1.2), () => { k.drehkoerper([[0, 0], [0.16, 0], [0.26, 0.17], [0.22, 0.17], [0.15, 0.08], [0, 0.08]], n, papp(f, 1.3)); k.drehkoerper([[0.2, 0.13], [0.1, 0.19], [0, 0.2]], fein ? 7 : 5, papp(i, 0)); });
      k.bei(lage(0.55, 0, 1.1), () => { k.quader(0.62, 0.2, 0.5, papp('#efe3c8', 1.3)); k.bei(lage(0, 0.1, -0.256, Math.PI), () => { k.blatt(kreis(0.085, 9), { farbe: '#fffdf4', linie: 0.9 }); k.zug([[0, 0], [0.04, 0.05]], '#d9566f', 2.4, 0.004); }); k.bei(lage(0, 0.2, 0), () => { k.drehkoerper([[0.05, 0], [0.05, 0.1], [0.32, 0.14], [0.34, 0.19], [0.28, 0.17], [0, 0.17]], n, papp('#b9c6d4', 1.2)); k.bei(lage(0.04, 0.22, 0.02), () => k.kugel(0.1, 6, papp('#d9566f', 1), 0.07)); }); });
    });
  }));
  // Unter dem Tisch nur ein Schatten, hindurch läuft man.
  k.an(fest, () => k.bei(amBoden((F.x0 + F.x1) / 2, 0.03, (F.z0 + F.z1) / 2), () => k.fleck(FLECK.kasten, b / 2 + 0.3, t / 2 + 0.3, FARBE.tinte, 0.3, 0.3)));
}

// ---------------------------------------------------------------- Was von der Decke und von Haltern hängt

function lampen(h: Haus, _w: Zufall, fein: boolean): void {
  const { k, oben } = h.terrarien, n = fein ? 12 : 8;
  k.an(oben, () => {
    for (const { x, y, z } of LAMPEN) k.stueck(() => {
      k.bei(lage(T.x1 - 0.07, y + 0.9, z, -R), () => k.brett(0.34, 0.5, 0.07, DUNKEL));
      k.schlauch([[T.x1 - 0.05, y + 1.12, z], [x + 0.5, y + 1.35, z], [x, y + 1.15, z], [x, y + 0.55, z]], 0.05, 6, messing());
      k.bei(lage(x, y, z), () => {
        k.drehkoerper([[0.62, 0], [0.56, 0.16], [0.3, 0.42], [0.14, 0.52], [0.12, 0.66], [0, 0.68]], n, papp('#c8503f', 1.5), 0.6);
        k.drehkoerper([[0.1, 0.4], [0.54, 0.1]], n, papp('#ffe2a6', 0, LEUCHTET));
        k.bei(lage(0, 0.14, 0), () => k.kugel(0.2, fein ? 9 : 6, papp('#fff3cf', 1, [0.8, 1])));
      });
    });
    // Über dem Aquarium eine lange Leuchte an zwei Ketten. Sie hängt so hoch wie alles hier: über der Kamera von jemandem, der auf dem Deckel steht.
    k.stueck(() => k.bei(lage(56.5, 10.5, 62.35), () => {
      k.quader(7.6, 0.28, 0.74, papp('#4f6f9a', 1.5));
      k.bei(lage(0, -0.006, 0, 0, R), () => k.blatt(kasten(7.2, 0.5), { farbe: '#d8fbff', licht: [0.8, 1] }));
      for (const x of [-3, 3]) k.linie([x, 0.28, 0], [x, MAUER.hoehe - 10.55, 0], 1.6, '#2d2a32');
    }));
  });
}
function mooskugeln(h: Haus, w: Zufall, fein: boolean): void {
  const { k, oben } = h.terrarien;
  k.an(oben, () => MOOSKUGELN.forEach(({ x, y, z, r }, i) => k.stueck(() => k.bei(lage(x, y, z), () => {
    k.linie([0, r, 0], [0, MAUER.hoehe - y - 0.05, 0], 1.4, '#2d2a32');
    k.bei(lage(0, r - 0.03, 0), () => k.drehkoerper([[0.11, -0.03], [0.1, 0.09], [0, 0.12]], 7, messing()));
    k.bei(lage(0, -r * 0.62, 0), () => k.drehkoerper([[0, -r * 0.24], [r * 0.5, -r * 0.14], [r * 0.73, r * 0.06], [r * 0.5, r * 0.24], [0, r * 0.32]], fein ? 9 : 6, { farbe: i % 2 ? '#6f9a4c' : '#86ad52', muster: 'flausch', linie: fein ? 1.2 : 0 }, -1));
    bueschel(k, 0, -r * 0.36, 0, r * 0.95, r * 0.24, i % 2 ? ['#c2587a', '#e08aa6'] : ['#4f8a52', '#8dbb5c'], fein ? 5 : 4, w, 0.5);
    k.bei(lage(r * 0.28, -r * 0.3, r * 0.2), () => k.kugel(r * 0.12, 6, papp('#9bffe0', 0.9, LEUCHTET)));
  }))));
}

// ---------------------------------------------------------------- Wände

/** Ein Blatt Papier an der Wand, mit zwei Streifen Klebeband. */
function plakat(k: Bastler, b: number, hoch: number, farbe: string, male: () => void): void { k.blatt(kasten(b, hoch), { farbe, muster: 'papier', linie: 1.4 }, [], 0.03); k.bei(lage(0, 0, 0.034), male); for (const s of [-1, 1]) k.streifen((s * b) / 2 - s * 0.1, hoch / 2 - 0.05, 0.5, 0.18, -s * 0.7, 0.05); }

function ostwand(h: Haus, _w: Zufall, fein: boolean): void {
  const { k, wand } = h.terrarien, x = T.x1 - 0.005;
  k.an(wand, () => {
    // Das Thermometer, mannshoch, neben der Ecke. Rot bis weit über der Mitte: So mögen sie es hier.
    k.bei(nachWesten(x, 2.1, 48.35), () => {
      k.blatt(rundeck(0.95, 3.4, 0.4, 4).map(([a, b]): P2 => [a, b + 1.7]), { farbe: '#fff3d6', muster: 'papier', linie: 1.5 }, [], 0.03);
      k.blatt(kreis(0.24, 14).map(([a, b]): P2 => [a, b + 0.42]), { farbe: '#e0503f', linie: 1.3, licht: GLIMMT }, [], 0.04);
      k.blatt([[-0.1, 0.55], [0.1, 0.55], [0.1, 3.05], [0, 3.13], [-0.1, 3.05]], { farbe: '#e9f3f2', linie: 1.2 }, [], 0.036); k.blatt([[-0.06, 0.55], [0.06, 0.55], [0.06, 2.3], [-0.06, 2.3]], { farbe: '#e0503f', licht: GLIMMT }, [], 0.044);
      for (let i = 0; i < 9; i++) k.zug([[0.17, 0.9 + i * 0.25], [i % 2 ? 0.27 : 0.35, 0.9 + i * 0.25]], '#5d5668', 2.2, 0.036);
      k.blatt(kreis(0.11, 9).map(([a, b]): P2 => [a - 0.28, b + 2.75]), { farbe: '#f0a53f', linie: 0.9 }, [], 0.036);
    });
    // Wer hier gerade wohnt: das Bild einer Düne mit Wurm, und daneben der Querschnitt von einem Pilz.
    k.bei(nachWesten(x, 4.2, 55.7).multiply(lage(0, 0, 0, 0, 0, 0.03)), () => plakat(k, 1.9, 1.5, '#f7e7c2', () => { k.blatt([[-0.9, -0.7], [0.9, -0.7], [0.9, -0.2], [0.3, 0], [-0.3, -0.3], [-0.9, -0.1]], { farbe: '#e3a457' }); k.blatt([...Array.from({ length: 9 }, (_, i): P2 => { const a = Math.PI * (1 - i / 8); return [-0.35 + Math.cos(a) * 0.4, -0.25 + Math.sin(a) * 0.62]; }), ...Array.from({ length: 9 }, (_, i): P2 => { const a = (Math.PI * i) / 8; return [-0.35 + Math.cos(a) * 0.2, -0.25 + Math.sin(a) * 0.4]; })].reverse(), { farbe: '#c25f7c', linie: 1.3 }, [], 0.006); k.blatt(kreis(0.16, 9).map(([a, b]): P2 => [a - 0.05, b - 0.3]), { farbe: '#e08aa0', linie: 1.2 }, [], 0.01); k.blatt(kreis(0.08, 7).map(([a, b]): P2 => [a - 0.05, b - 0.3]), { farbe: '#5b2036' }, [], 0.014); k.zug([[0.3, 0.45], [0.75, 0.45]], '#7a7488', 2.4, 0.004); k.zug([[0.3, 0.3], [0.6, 0.3]], '#7a7488', 2.4, 0.004); }));
    // Ein Rohr für den Nebel, mit drei Düsen über dem Pilzwald, und die Schläuche hinunter.
    const rohr = papp('#6f8f9a', 1.3);
    k.schlauch([[x - 0.14, 6.1, 57.2], [x - 0.14, 6.1, 63.6]], 0.08, 7, rohr);
    for (const z of [58.9, 61.3, 63.2]) { k.schlauch([[x - 0.14, 6.1, z], [x - 0.3, 5.95, z], [x - 0.42, 5.7, z]], 0.055, 6, rohr); k.bei(lage(x - 0.46, 5.62, z, 0, 0, -0.45), () => k.drehkoerper([[0.12, 0], [0.06, 0.14], [0, 0.15]], fein ? 8 : 6, messing())); }
    k.schlauch([[x - 0.14, 6.1, 57.2], [x - 0.12, 5.6, 56.9], [x - 0.12, 4.9, 57.15], [x - 0.1, 3.1, 57.1]], 0.05, 6, papp('#4a9a7a', 1.1));
  });
}

/** Ein Glas im Regal. Darin schwimmt, wächst oder leuchtet etwas. */
function einmachglas(k: Bastler, x: number, hoch: number, r: number, farbe: string, was: 0 | 1 | 2, n: number): void {
  k.bei(lage(x, 0, 0), () => {
    k.drehkoerper([[0, 0], [r, 0], [r, hoch * 0.8], [r * 0.78, hoch], [0, hoch]], n, papp(farbe, 1.2, GLIMMT), 0.75);
    k.bei(lage(0, hoch, 0), () => k.drehkoerper([[r * 0.84, 0], [r * 0.84, 0.1], [0, 0.12]], n, papp('#c8894a', 0), 0.8));
    k.bei(lage(0, hoch * 0.42, r + 0.014), () => {
      if (was === 0) { k.blatt(kreis(r * 0.45, 9), { farbe: '#fffdf4', linie: 0.9, licht: GLIMMT }); k.blatt(kreis(r * 0.2, 7).map(([a, b]): P2 => [a + r * 0.08, b]), { farbe: '#2d2540' }, [], 0.004); } else if (was === 1) k.blatt([[0, -r * 0.6], [r * 0.3, -r * 0.1], [r * 0.16, r * 0.1], [r * 0.45, r * 0.5], [0, r * 0.3], [-r * 0.45, r * 0.5], [-r * 0.16, r * 0.1], [-r * 0.3, -r * 0.1]], { farbe: '#fff0b0', linie: 0.9, licht: LEUCHTET });
      else k.blatt(kasten(r * 1.1, hoch * 0.34), { farbe: '#fff6dc', linie: 0.9 });
    });
  });
}
function suedwand(h: Haus, _w: Zufall, fein: boolean): void {
  const { k, oben, wand } = h.terrarien, z = T.z1 - 0.005, n = fein ? 8 : 6;
  // Zwei Borde mit Gläsern über dem Futtertisch.
  k.an(oben, () => {
    for (const [y, x0, x1, glaeser] of [[5.0, 37.3, 45.9, [[0.55, 0.8, 0.28, '#6fc7b8', 0], [1.3, 0.6, 0.24, '#e7a04f', 2], [2.0, 0.95, 0.3, '#a77fd6', 1], [2.9, 0.66, 0.27, '#e07b93', 0], [4.0, 0.85, 0.26, '#7fb85c', 1], [5.9, 0.7, 0.3, '#5aa7d0', 2], [6.7, 0.95, 0.27, '#e7a04f', 0], [7.7, 0.62, 0.26, '#a77fd6', 1]]], [6.9, 38.4, 44.6, [[0.6, 0.72, 0.28, '#5aa7d0', 1], [1.5, 0.95, 0.27, '#e07b93', 2], [2.7, 0.66, 0.3, '#7fb85c', 0], [4.3, 0.85, 0.28, '#6fc7b8', 1], [5.3, 0.6, 0.26, '#e7a04f', 0]]]] as const) k.stueck(() => {
      k.bei(lage((x0 + x1) / 2, y - 0.14, z - 0.42), () => k.quader(x1 - x0, 0.14, 0.82, HOLZ));
      for (const x of [x0 + 0.7, x1 - 0.7]) k.schlauch([[x, y - 0.75, z - 0.04], [x, y - 0.5, z - 0.1], [x, y - 0.16, z - 0.62]], 0.045, 5, messing());
      k.bei(lage(x1, y, z - 0.44, Math.PI), () => glaeser.filter((_, i) => fein || i % 2 === 0).forEach(([x, hoch, r, farbe, was]) => einmachglas(k, x, hoch, r, farbe, was, n)));
    });
  });
  k.an(wand, () => {
    // Die Tafel mit der Qualle: Schirm, Fäden, Pfeile und Zahlen in einer Schrift, die keiner lesen kann.
    k.bei(nachNorden(48.5, 4.3, z), () => plakat(k, 2.6, 3.3, '#2f3560', () => {
      k.blatt([[-0.8, 0.25], [0.8, 0.25], [0.74, 0.7], [0.42, 1.12], [0, 1.28], [-0.42, 1.12], [-0.74, 0.7]], { farbe: '#f09ad0', linie: 1.4, licht: GLIMMT });
      for (let i = 0; i < 6; i++) k.zug(Array.from({ length: 5 }, (_, j): P2 => [-0.62 + i * 0.25 + 0.07 * Math.sin(j * 1.9 + i), 0.2 - j * (0.22 + 0.05 * (i % 3))]), i % 2 ? '#ffd0ee' : '#8ff2ea', 2.6, 0.006);
      for (const [u, v, l] of [[0.85, 0.9, 0.3], [0.8, -0.2, 0.34], [-1.1, -0.5, 0.3]] as const) { k.zug([[u, v], [u + l, v + 0.12]], '#e9e4ff', 2, 0.006); }
      for (let i = 0; i < 4; i++) k.zug([[-0.9, -1.1 - i * 0.12], [-0.2 + 0.3 * Math.sin(i * 2), -1.1 - i * 0.12]], '#9aa0d8', 2.2, 0.006);
    }));
    // Vom Filter steigen Schläuche hinauf zu einem Kasten an der Wand.
    k.bei(nachNorden(60.2, 6.3, z), () => { k.brett(1.1, 1.5, 0.3, papp('#4b5878', 1.4)); k.bei(lage(0, 0.95, 0.306), () => { k.blatt(kreis(0.3, 14), { farbe: '#f4ead2', linie: 1.3 }); k.zug([[0, 0], [0.16, 0.14]], '#e0503f', 3, 0.006); }); for (const [u, f] of [[-0.3, '#8dffb0'], [0, '#ffd27a'], [0.3, '#ff8fc8']] as const) k.bei(lage(u, 0.3, 0.306), () => k.blatt(kreis(0.07, 8), { farbe: f, linie: 0.9, licht: LEUCHTET })); });
    for (const [x, u, f] of [[60.5, 0.25, '#4a9a7a'], [59.9, -0.35, '#c8894a']] as const) k.schlauch([[x, 6.34, z - 0.14], [x + u, 5.95, z - 0.2], [x + u * 1.2, 5.55, z - 0.16], [x + u, 5.22, z - 0.14]], 0.06, 6, papp(f, 1.1));
    // Die Schlafliste der Fische: lauter Monde, immer dünner.
    k.bei(nachNorden(53.6, 7.0, z).multiply(lage(0, 0, 0, 0, 0, -0.04)), () => plakat(k, 2.3, 1.1, '#f1e9fa', () => { for (let i = 0; i < 5; i++) k.bei(lage(-0.85 + i * 0.42, 0.05, 0), () => { k.blatt(kreis(0.15, 12), { farbe: '#f2c24f', linie: 0.9 }); if (i) k.blatt(kreis(0.15, 12).map(([a, b]): P2 => [a + 0.3 - i * 0.065, b]).filter(([a]) => a < 0.16), { farbe: '#5b5480' }, [], 0.004); }); }));
  });
}
function westwand(h: Haus, _w: Zufall, fein: boolean): void {
  const { k, wand } = h.terrarien, x = T.x0 + 0.005;
  k.an(wand, () => {
    // Die Pinnwand: Zettel, ein Foto von Momo, ein roter Faden dazwischen.
    k.bei(nachOsten(x, 4.3, 59.6), () => {
      k.bei(lage(0, -1.5, 0), () => k.brett(4.2, 3, 0.1, { farbe: '#8a5f48', muster: 'stift', linie: 1.5 }));
      k.blatt(kasten(3.9, 2.7), { farbe: '#d6a56c', muster: 'pappe', linie: 1.2 }, [], 0.108);
      const zettel: readonly (readonly [number, number, number, number, number, string])[] = [[-1.25, 0.55, 0.9, 1.05, 0.08, '#fff8e4'], [0.05, 0.62, 1.05, 0.85, -0.06, '#dff2ee'], [1.3, 0.35, 0.85, 1.15, 0.05, '#fde2ea'], [-0.75, -0.75, 1.1, 0.75, -0.09, '#fff1b8'], [0.75, -0.72, 0.95, 0.85, 0.07, '#fff8e4']];
      for (const [i, [u, v, b, t, d, f]] of zettel.entries()) k.bei(lage(u, v, 0.118 + i * 0.002, 0, 0, d), () => {
        k.blatt(kasten(b, t), { farbe: f, muster: 'papier', linie: 1.2 });
        if (i === 2) { k.blatt(kasten(b - 0.16, t - 0.36).map(([p, q]): P2 => [p, q + 0.1]), { farbe: '#7ab59a' }, [], 0.004); k.blatt(fladen(0.46, 0.4, 10).map(([p, q]): P2 => [p, q + 0.02]), { farbe: '#8f6fc8', linie: 0.9 }, [], 0.008); for (const s of [-1, 1]) k.blatt(kreis(0.075, 7).map(([p, q]): P2 => [p + s * 0.1, q + 0.08]), { farbe: '#fffdf4', linie: 0.9 }, [], 0.012); } else if (i === 1) { for (let j = 0; j < 4; j++) k.blatt(kasten(0.13, 0.14 + j * 0.12).map(([p, q]): P2 => [p - 0.32 + j * 0.22, q - 0.25 + j * 0.06]), { farbe: ['#4f9fae', '#6fae4f', '#e8a53f', '#d9566f'][j]!, linie: 0.9 }, [], 0.004); } else for (let j = 0; j < 3; j++) k.zug([[-b * 0.35, t * 0.22 - j * 0.17], [b * (0.1 + 0.2 * ((i + j) % 2)), t * 0.22 - j * 0.17]], '#7a7488', 2.2, 0.004);
        k.bei(lage(0, t / 2 - 0.08, 0.02), () => k.kugel(0.05, 5, papp(i % 2 ? '#e0503f' : '#3f7fb5', 0.9)));
      });
      for (const [a, b] of [[0, 1], [1, 2], [0, 3], [3, 4]] as const) { const [u, v, , t] = zettel[a]!, [p, q, , s] = zettel[b]!; k.linie([u, v + t / 2 - 0.08, 0.16], [p, q + s / 2 - 0.08, 0.16], 2, '#d9403f'); }
    });
    // Ein aufgerollter Schlauch an seinem Haken.
    k.bei(nachOsten(x, 5.3, 56.0), () => { for (let i = 0; i < 3; i++) k.schlauch(Array.from({ length: fein ? 15 : 10 }, (_, j, l = fein ? 14 : 9): P3 => { const a = (j / l) * 2 * Math.PI; return [Math.cos(a) * (0.72 - i * 0.05), Math.sin(a) * (0.8 - i * 0.04) - i * 0.05, 0.11 + i * 0.07]; }), 0.065, 5, papp(i === 1 ? '#5fae86' : '#4a9a7a', 1.1)); k.bei(lage(0, 0.62, 0), () => k.brett(0.26, 0.26, 0.36, messing())); });
  });
}
function nordwand(h: Haus, _w: Zufall, fein: boolean): void {
  const { k, wand } = h.terrarien, z = T.z0 + 0.005;
  k.an(wand, () => {
    // Die Schalttafel für Tag und Nacht, gleich neben der Tür.
    k.bei(nachSueden(52.5, 3.3, z), () => {
      k.brett(2.3, 2.1, 0.12, papp('#4a5a78', 1.5));
      k.bei(lage(0, 1.2, 0.128), () => {
        k.blatt(Array.from({ length: 11 }, (_, i): P2 => [Math.cos((i / 10) * Math.PI) * 0.72, Math.sin((i / 10) * Math.PI) * 0.72]), { farbe: '#f4c76a', linie: 1.3, licht: GLIMMT }); k.blatt(Array.from({ length: 11 }, (_, i): P2 => [-Math.cos((i / 10) * Math.PI) * 0.72, -Math.sin((i / 10) * Math.PI) * 0.72]), { farbe: '#3a3a78', linie: 1.3, licht: GLIMMT });
        k.blatt(kreis(0.17, 10).map(([a, b]): P2 => [a, b + 0.42]), { farbe: '#fff0b8', linie: 0.9, licht: LEUCHTET }, [], 0.006); k.blatt([[-0.13, -0.3], [0.05, -0.27], [-0.03, -0.42], [0.06, -0.57], [-0.13, -0.54], [-0.2, -0.42]], { farbe: '#e8ecff', linie: 0.9, licht: LEUCHTET }, [], 0.006);
        k.bei(lage(0, 0, 0.012, 0, 0, -0.5), () => { k.blatt([[-0.06, -0.1], [0.06, -0.1], [0.03, 0.66], [-0.03, 0.66]], { farbe: '#e0503f', linie: 1.2 }); k.blatt(kreis(0.11, 10), { farbe: '#fffdf4', linie: 1.2 }, [], 0.004); });
      });
      for (const [i, f] of ['#8dffb0', '#7df0e0', '#ff8fc8', '#ffd27a'].entries()) k.bei(lage(-0.75 + i * 0.5, 0.26, 0.13), () => k.blatt(kreis(0.1, 8), { farbe: f, linie: 0.9, licht: LEUCHTET }));
    });
    // Über dem großen Terrarium leuchtet ein Zeichen: zwei Blätter und dazwischen ein Auge.
    k.bei(nachSueden(45.1, 8.6, z + 0.16), () => {
      const roehre = (p: readonly P2[], farbe: string): void => k.schlauch(p.map(([a, b]): P3 => [a, b, 0]), 0.06, fein ? 6 : 4, papp(farbe, 0, [0.9, 1])), n = fein ? 12 : 8;
      for (const s of [-1, 1]) { roehre(Array.from({ length: n + 1 }, (_, i): P2 => { const t = i / n; return [s * (1.15 + 2.5 * t), 0.75 * Math.sin(t * Math.PI) + 0.35 * t]; }), '#7dffa8'); roehre(Array.from({ length: n + 1 }, (_, i): P2 => { const t = i / n; return [s * (1.15 + 2.5 * t), -0.65 * Math.sin(t * Math.PI) + 0.35 * t]; }), '#7dffa8'); roehre([[s * 1.35, 0], [s * 2.3, 0.16], [s * 3.2, 0.3]], '#c8ffd8'); }
      roehre(Array.from({ length: n + 3 }, (_, i): P2 => { const a = (i / (n + 2)) * 2 * Math.PI; return [Math.cos(a) * 0.92, Math.sin(a) * 0.78]; }), '#ff8fe0'); roehre(Array.from({ length: 9 }, (_, i): P2 => { const a = (i / 8) * 2 * Math.PI; return [Math.cos(a) * 0.3 + 0.1, Math.sin(a) * 0.4]; }), '#fff0b8');
      k.bei(lage(0, 0, -0.1), () => { k.fleck(FLECK.schein, 5, 2.1, '#7dffa8', 0.3, 0.6); });
    });
  });
}
/** Grün, das oben an der Wand entlangwächst und herunterhängt. */
function ranken(h: Haus, w: Zufall, fein: boolean): void {
  const { k, oben } = h.terrarien, blatt = (x: number, y: number, z: number, dreh: number, g: number, i: number): void => k.bei(lage(x, y, z, dreh, 0.25, Math.PI + (w() - 0.5) * 1.3), () => k.blatt([[0, 0], [0.42 * g, 0.42 * g], [0, 1.1 * g], [-0.42 * g, 0.42 * g]], { farbe: ['#4f8a52', '#6fa858', '#3f7350', '#8dbb5c'][i % 4]!, muster: 'papier', linie: 0.9 }));
  k.an(oben, () => {
    for (const [x, z, dreh, lang, oberhalb] of [[46.9, T.z1 - 0.1, Math.PI, 2.6, 9.2], [51.1, T.z1 - 0.1, Math.PI, 3.6, 9.6], [61.9, T.z1 - 0.1, Math.PI, 2.2, 8.8], [T.x1 - 0.1, 50.3, -R, 3.2, 9.4], [T.x1 - 0.1, 54.3, -R, 2.0, 9.0], [T.x0 + 0.1, 57.3, R, 2.4, 9.2], [T.x0 + 0.1, 63.1, R, 3.4, 9.5], [51.2, T.z0 + 0.1, 0, 2.6, 9.3]] as const) k.stueck(() => {
      const quer: P3 = Math.abs(Math.sin(dreh)) > 0.5 ? [0, 0, 1] : [1, 0, 0], p = Array.from({ length: 6 }, (_, j): P3 => { const t = j / 5, s = 0.16 * Math.sin(t * 7 + x); return [x + quer[0] * s, oberhalb - t * lang, z + quer[2] * s]; });
      k.schlauch(p, (t) => 0.045 - 0.025 * t, 5, papp('#3f6b45', 1));
      const n = Math.round(lang * (fein ? 2.9 : 1.6)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, [a, b, c] = p[Math.min(5, Math.floor(t * 5.99))]!; blatt(a + quer[0] * (i % 2 ? 0.1 : -0.1) + Math.sin(dreh) * (0.04 + 0.01 * (i % 3)), b - (t * 5.99 % 1) * (lang / 5), c + quer[2] * (i % 2 ? 0.1 : -0.1) + Math.cos(dreh) * (0.04 + 0.01 * (i % 3)), dreh, 0.42 - 0.14 * t, i); }
    });
  });
}

// ---------------------------------------------------------------- Boden

/** Vor jedem Becken liegt sein Licht auf dem Boden. Das macht den Raum dunkel, ohne dass er es ist. */
function boden(h: Haus, _w: Zufall, fein: boolean): void {
  const { k, boden } = h.terrarien, schein = (x: number, z: number, b: number, t: number, farbe: string, hell: number): void => k.bei(amBoden(x, 0.045, z), () => k.fleck(FLECK.schein, b, t, farbe, hell, hell + 0.2));
  k.an(boden, () => {
    schein(56.5, 60.1, 5.4, 1.9, '#58d6e6', 0.42); schein(60.9, 52.4, 1.7, 2.3, '#ffb45e', 0.4); schein(60.9, 56.4, 1.6, 2.2, '#b98cff', 0.42); schein(60.6, 59.5, 1.8, 1.4, '#7fe0b0', 0.36); schein(KUGEL.x, KUGEL.z, 2.9, 2.9, '#ff9ad8', 0.4);
    // Ein Abfluss, zu dem hin es feucht ist.
    k.bei(amBoden(53.2, 0.022, 58.3), () => k.blatt(fladen(1.9, 1.4, fein ? 13 : 9, 0.14), { farbe: '#3d5a66' }));
    k.bei(amBoden(53.2, 0.034, 58.3), () => { k.blatt(kreis(0.36, 14), { farbe: '#8f99a5', linie: 1.3 }); for (let i = -2; i <= 2; i++) k.zug([[i * 0.13, -0.28 + Math.abs(i) * 0.07], [i * 0.13, 0.28 - Math.abs(i) * 0.07]], '#2d2a32', 3, 0.004); });
    // Die Kabel der Kugel laufen flach zur Wand.
    for (const [s, f] of [[0, '#4f9f9a'], [0.14, '#9a7a48']] as const) k.bei(amBoden(0, 0.03, 0), () => k.zug([[55.6 - s, -56.9], [54.6 - s, -57.5], [51.4 - s, -57.3], [50.9 - s, -58.9], [50.8 - s, -63.9]], f, 2.4, 0.004));
  });
}
