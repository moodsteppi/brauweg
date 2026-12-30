/**
 * Was in den Gängen unter dem Boden steht, je Art etwas anderes: im Lüftungsschacht Ventilatoren und Gitter, durch die es hell schimmert, im
 * Stollen Stützen und Grubenlampen, im Erdloch Pilze und Steine, im Kanal Rohre an der Wand und kleine Lampen. Alles steht an der Wand:
 * Im Weg darf nichts sein, wogegen man in den Regeln nicht läuft.
 */
import { Matrix4, type Bone } from 'three';

import { TIEFE, TUNNELNETZE, tunnelBei } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler } from '../../modelle/stil-haus';
import { kreis, NETZFARBEN, type Zufall } from './formen';
import { BLECH, EISEN, GANGARTEN, type Gangart } from './loecher';

/** Eine Nische in der Mauer des Kanals, nur zum Anschauen: Hinein kommt niemand, davor liegen Ziegel. */
export const NISCHE = { netz: GANGARTEN.indexOf('kanal'), x: 53, z: 24.6, r: 0.98 } as const;
const HOLZ: Anstrich = { farbe: '#a87b4e', muster: 'dielen', linie: 1.1 };
/** So viele Ventilatoren hat ein Schacht höchstens. */
const LUEFTER = 3;

function leiter(k: Bastler, { x, z }: Punkt, art: Gangart, farbe: string): void {
  // Sie steht an der Wand, die am weitesten von jedem Tunnel weg ist.
  const w = Array.from({ length: 16 }, (_, i) => (i / 16) * 2 * Math.PI).reduce((a, c) => { const weit = (e: number): number => tunnelBei(x + Math.sin(e) * 1.6, z + Math.cos(e) * 1.6).daneben + 0.05 * Math.cos(e + Math.PI); return weit(c) > weit(a) ? c : a; });
  k.bei(lage(x + Math.sin(w) * 0.8, -TIEFE, z + Math.cos(w) * 0.8, w, 0.06), () => {
    if (art === 'kanal') {
      // Steigeisen in der Mauer.
      for (let y = 0.3; y < TIEFE + 0.2; y += 0.36) k.bei(lage(0, y, 0), () => k.schlauch([[-0.3, 0, 0.12], [-0.3, 0, -0.08], [0.3, 0, -0.08], [0.3, 0, 0.12]], 0.035, 5, { ...EISEN, linie: 0.9 }));
      return;
    }
    if (art === 'loch') {
      // Ein Seil mit Knoten.
      k.schlauch([[0, 0.1, 0.02], [0.03, 0.8, -0.03], [-0.02, 1.6, 0.02], [0, TIEFE + 0.2, 0]], 0.05, 5, { farbe: '#d8bf8c', muster: 'stift', linie: 0.9 });
      for (let y = 0.12; y < TIEFE; y += 0.42) k.bei(lage(0, y, 0), () => k.kugel(0.11, 6, { farbe: '#c7aa72', muster: 'stift', linie: 0.9 }));
      return;
    }
    const holm: Anstrich = art === 'schacht' ? { ...BLECH, farbe } : { ...HOLZ, farbe }, sprosse = art === 'schacht' ? BLECH : HOLZ;
    for (const s of [-1, 1]) k.bei(lage(s * 0.34, 0, 0), () => k.quader(art === 'schacht' ? 0.07 : 0.1, TIEFE + 0.3, 0.1, holm));
    for (let y = 0.3; y < TIEFE; y += 0.42) k.bei(lage(0, y, 0), () => k.quader(0.68, art === 'schacht' ? 0.05 : 0.08, 0.07, sprosse));
  });
}

/** Hier sitzt schon sehr lange jemand, der den Ausgang nicht fand: an die Wand gelehnt, die Beine von sich gestreckt, überall Moos. Er schaut nach +x. */
function skelett(k: Bastler): void {
  const bein: Anstrich = { farbe: '#cfc6a4', muster: 'stift', linie: 1 }, moos: Anstrich = { farbe: '#6f9a4a', muster: 'flausch', linie: 0.8 }, dunkel = '#231d1c';
  const knochen = (a: readonly [number, number, number], b: readonly [number, number, number], r = 0.032): void => {
    k.schlauch([a, b], r, 5, bein);
    for (const p of [a, b]) k.bei(lage(...p), () => k.kugel(r * 1.7, 5, bein));
  };
  const polster = (x: number, y: number, z: number, g: number, dreh = 0): void => k.bei(lage(x, y, z, dreh), () => k.kugel(g, 6, moos, g * 0.5));
  k.stueck(() => {
    // Becken, Rücken, Rippen.
    k.bei(lage(-0.3, 0.09, 0), () => k.kugel(0.13, 7, bein, 0.08));
    k.schlauch([[-0.32, 0.1, 0], [-0.4, 0.32, 0], [-0.42, 0.56, 0.02]], 0.035, 5, bein);
    for (const [y, r] of [[0.28, 0.13], [0.37, 0.16], [0.46, 0.15], [0.54, 0.12]] as const) k.schlauch(Array.from({ length: 7 }, (_, i) => { const w = -2.5 + (i / 6) * 5; return [-0.39 + r * 0.75 + Math.cos(w) * r, y - 0.03 * Math.cos(w), Math.sin(w) * r] as const; }), 0.018, 4, { ...bein, linie: 0.8 });
    // Ein Bein liegt lang, das andere ist angewinkelt.
    knochen([-0.24, 0.08, 0.09], [0.08, 0.1, 0.18]); knochen([0.08, 0.1, 0.18], [0.42, 0.05, 0.2]); knochen([0.42, 0.05, 0.2], [0.46, 0.17, 0.2], 0.026);
    knochen([-0.24, 0.08, -0.09], [0.02, 0.33, -0.16]); knochen([0.02, 0.33, -0.16], [0.18, 0.04, -0.18]); knochen([0.18, 0.04, -0.18], [0.3, 0.05, -0.2], 0.026);
    // Ein Arm liegt auf dem Knie, der andere hängt herunter.
    knochen([-0.38, 0.52, -0.17], [-0.2, 0.34, -0.27], 0.026); knochen([-0.2, 0.34, -0.27], [0.02, 0.38, -0.17], 0.024);
    knochen([-0.38, 0.52, 0.18], [-0.34, 0.26, 0.3], 0.026); knochen([-0.34, 0.26, 0.3], [-0.16, 0.05, 0.36], 0.024);
    // Der Schädel ist ihm zur Seite gesunken.
    k.bei(lage(-0.33, 0.72, 0.03, 0.15, 0.22, 0.12), () => {
      k.kugel(0.17, 9, { ...bein, farbe: '#ddd5b6', linie: 1.2 }, 0.16);
      k.bei(lage(0.07, -0.13, 0), () => k.quader(0.15, 0.08, 0.17, { ...bein, linie: 0.9 }));
      for (const s of [-1, 1]) k.bei(lage(0.148, -0.01, s * 0.065, Math.PI / 2 - s * 0.35), () => k.blatt(kreis(0.045, 8), { farbe: dunkel, linie: 0.8 }));
      k.bei(lage(0.172, -0.065, 0, Math.PI / 2), () => k.blatt([[-0.018, -0.02], [0.018, -0.02], [0, 0.022]], { farbe: dunkel }));
      for (const s of [-0.05, -0.017, 0.017, 0.05]) k.bei(lage(0.149, -0.09, s, Math.PI / 2), () => k.zug([[0, -0.024], [0, 0.024]], dunkel, 1));
      // Obenauf wächst ein ganzes Mooskissen, daraus ein Pilz.
      for (const [x, y, z, g] of [[-0.03, 0.14, 0.02, 0.13], [-0.1, 0.09, -0.07, 0.1], [0.05, 0.13, -0.05, 0.08]] as const) polster(x, y, z, g);
      k.bei(lage(-0.04, 0.18, 0.03, 0, 0, 0.2), () => { k.drehkoerper([[0.018, 0], [0.015, 0.09]], 5, { farbe: FARBE.creme, linie: 0.7 }); k.bei(lage(0, 0.08, 0), () => k.drehkoerper([[0.07, 0], [0.05, 0.045], [0, 0.06]], 7, { farbe: '#8fd6c4', linie: 0.9, licht: [0.7, 0.8] })); });
    });
    for (const [x, y, z, g, dreh] of [[-0.4, 0.57, -0.15, 0.09, 0.4], [-0.4, 0.56, 0.17, 0.08, 1.2], [-0.24, 0.13, 0.02, 0.13, 0.7], [0.06, 0.15, 0.18, 0.08, 0], [0.03, 0.37, -0.16, 0.07, 2], [0.4, 0.09, 0.2, 0.07, 1]] as const) polster(x, y, z, g, dreh);
  });
}
function nische(k: Bastler): void {
  // Gebaut für einen Halbmesser von 0,8 m.
  k.bei(lage(NISCHE.x, -TIEFE, NISCHE.z).multiply(new Matrix4().makeScale(NISCHE.r / 0.8, NISCHE.r / 0.8, NISCHE.r / 0.8)), () => {
    k.bei(lage(-0.16, 0, 0), () => skelett(k));
    // Moos auf dem Boden, leuchtende Pilze und Ziegel, die einmal davor waren.
    for (const [x, z, g] of [[-0.45, 0.42, 0.26], [-0.2, -0.5, 0.22], [0.3, 0.42, 0.18], [0.42, -0.36, 0.16]] as const) k.bei(lage(x, 0, z, x * 7), () => k.kugel(g, 7, { farbe: '#5f8a42', muster: 'flausch', linie: 0.8 }, 0.06));
    for (const [x, z, g] of [[-0.5, 0.5, 1], [-0.38, 0.56, 0.7], [-0.36, -0.54, 0.85]] as const) k.bei(lage(x, 0.04, z), () => { k.drehkoerper([[0.04 * g, 0], [0.03 * g, 0.16 * g]], 5, { farbe: FARBE.creme, linie: 0.8 }); k.bei(lage(0, 0.14 * g, 0), () => k.drehkoerper([[0.13 * g, 0], [0.1 * g, 0.08 * g], [0, 0.12 * g]], 7, { farbe: '#8fd6c4', linie: 1, licht: [0.7, 0.8] })); });
    k.bei(lage(0.05, 0.45, 0), () => k.bei(lage(0, 0, 0, Math.PI / 2), () => k.fleck(FLECK.schein, 0.85, 0.6, '#a9e8c8', 0.22, 0.3)));
    for (const [x, z, dreh, y] of [[0.62, 0.5, 0.5, 0], [0.66, -0.52, -0.7, 0], [0.6, 0.44, 1.2, 0.11], [0.5, 0.62, 2.1, 0], [0.74, -0.34, 0.3, 0]] as const) k.bei(lage(x, y, z, dreh), () => k.quader(0.26, 0.11, 0.13, { farbe: '#a24a36', muster: 'stift', linie: 1 }));
    // Er hat mitgezählt: Kerben an der Wand, immer fünf.
    for (const [w, y] of [[2.62, 0.72], [2.98, 0.76], [3.36, 0.73]] as const) k.bei(lage(Math.cos(w) * 0.78, y, Math.sin(w) * 0.78, Math.PI / 2 - w + Math.PI), () => {
      for (let i = 0; i < 4; i++) k.zug([[-0.08 + i * 0.05, -0.07], [-0.07 + i * 0.05, 0.07]], '#e9dcc0', 1.5);
      k.zug([[-0.12, -0.05], [0.11, 0.05]], '#e9dcc0', 1.5);
    });
  });
}

/** Baut alles für das Netz `nr` und gibt zurück, was sich darin dreht. */
export function schmuecke(k: Bastler, fest: Bone, nr: number, alle: readonly Punkt[], weit: number, schnitt: number, fein: boolean, z: Zufall): ((zeit: number) => void)[] {
  const n = TUNNELNETZE[nr]!, art = GANGARTEN[nr]!, farbe = NETZFARBEN[nr]!, hoch = TIEFE + schnitt, dreht: ((zeit: number) => void)[] = [];
  const frei = (x: number, zz: number, r: number): boolean => tunnelBei(x, zz).daneben > r;
  /** Alle `je` Meter eine Stelle an der Wand, x an ihr entlang und z in den Gang hinein; an Kreuzungen ist keine. */
  const anWand = (ab: number, je: number, tief = 0, beidseits = false): Matrix4[] => {
    const wo: Matrix4[] = [];
    let i = 0;
    for (const [a, b] of n.strecken) {
      const p = alle[a]!, q = alle[b]!, l = Math.hypot(q.x - p.x, q.z - p.z), dx = (q.x - p.x) / l, dz = (q.z - p.z) / l;
      for (let t = ab; t < l - 1; t += je) for (const s of beidseits ? [-1, 1] : [i++ % 2 ? 1 : -1]) {
        const x = p.x + dx * t - dz * s * (weit - tief), zz = p.z + dz * t + dx * s * (weit - tief);
        if (frei(x, zz, weit - tief - 0.04) && (nr !== NISCHE.netz || Math.hypot(x - NISCHE.x, zz - NISCHE.z) > 2)) wo.push(lage(x, -TIEFE, zz, Math.atan2(dz * s, -dx * s)));
      }
    }
    return wo;
  };

  k.an(fest, () => {
    for (const l of n.loecher) leiter(k, l, art, farbe);
    // Unter dem Schuhkarton liegt Seidenpapier. Hinauf führt hier nichts, also steht auch keine Leiter da und es fällt kein Licht herein.
    for (const c of n.karton ?? []) for (const [dx, dz, g, dreh, ton] of [[-0.3, 0.2, 0.5, 0.4, '#f1e6cd'], [0.35, -0.1, 0.42, 1.9, '#f6eedb'], [0.05, 0.45, 0.34, 2.8, '#dcb684']] as const) k.bei(amBoden(c.x + dx, -TIEFE + 0.02 + dreh * 0.004, c.z + dz, dreh), () => k.blatt([[-g, -g * 0.7], [g * 0.4, -g], [g, g * 0.3], [-g * 0.2, g]], { farbe: ton, linie: 0.9 }));
    if (art === 'schacht') for (const m of anWand(1.2, 4.8)) k.bei(m, () => {
      // Ein Gitter in der Wand, dahinter ist es hell.
      k.bei(lage(0, 0.52, 0.015), () => k.blatt([[-0.48, -0.25], [0.48, -0.25], [0.48, 0.25], [-0.48, 0.25]], { farbe: '#ffdf9a', licht: [0.8, 0.9], linie: 1.1 }));
      for (let i = 0; i < 4; i++) k.bei(lage(0, 0.31 + i * 0.12, 0.04, 0, 0.5), () => k.quader(0.96, 0.02, 0.09, { ...BLECH, linie: 0.8 }));
      for (const s of [-1, 1]) k.bei(lage(s * 0.5, 0.25, 0.03), () => k.quader(0.06, 0.54, 0.06, BLECH));
      k.bei(lage(0, 0.5, 0.3), () => k.fleck(FLECK.schein, 0.9, 0.5, '#ffd58a', 0.25, 0.3));
    });
    if (nr === NISCHE.netz) nische(k);
    if (art === 'stollen') {
      for (const m of anWand(2.2, 3.4, 0.08, true)) k.bei(m, () => k.quader(0.2, hoch + 0.05, 0.2, HOLZ));
      for (const m of anWand(3.9, 6.8)) k.bei(m, () => {
        // Eine Grubenlampe am Haken.
        k.bei(lage(0, 0.86, 0.1), () => k.quader(0.06, 0.05, 0.24, HOLZ));
        k.bei(lage(0, 0.5, 0.18), () => {
          k.drehkoerper([[0.11, 0], [0.11, 0.05], [0.08, 0.06], [0.08, 0.24], [0.11, 0.25], [0.05, 0.34]], 8, { farbe: FARBE.lampe, licht: [0.9, 1], linie: 1 });
          k.fleck(FLECK.schein, 0.75, 0.75, '#ffc870', 0.4, 0.5);
        });
      });
    }
    if (art === 'loch') for (const [a, b] of n.strecken) {
      const p = alle[a]!, q = alle[b]!, l = Math.hypot(q.x - p.x, q.z - p.z), dx = (q.x - p.x) / l, dz = (q.z - p.z) / l;
      for (let t = 1; t < l; t += fein ? 1.1 : 2) {
        const s = z() < 0.5 ? -1 : 1, x = p.x + dx * t - dz * s * (weit - 0.2), zz = p.z + dz * t + dx * s * (weit - 0.2);
        if (!frei(x, zz, weit - 0.25)) continue;
        // Steine und Erdklumpen, und ab und zu leuchtet ein Pilz.
        if (z() < 0.3) k.bei(lage(x, -TIEFE, zz), () => { k.drehkoerper([[0.05, 0], [0.04, 0.2]], 5, { farbe: FARBE.creme, linie: 0.8 }); k.bei(lage(0, 0.18, 0), () => k.drehkoerper([[0.17, 0], [0.12, 0.1], [0, 0.15]], 7, { farbe: '#8fd6c4', linie: 1, licht: [0.7, 0.8] })); });
        else if (z() < 0.6) k.bei(lage(x, -TIEFE, zz, z() * 6), () => k.kugel(0.1 + z() * 0.12, 6, { farbe: '#8a6748', muster: 'stift', linie: 0.9 }, 0.09));
        else k.bei(amBoden(x, -TIEFE + 0.02, zz, z() * 6), () => k.blatt(kreis(0.1 + z() * 0.08, 6), { farbe: '#b59a80', linie: 0.8 }));
      }
    }
    if (art === 'kanal') {
      for (const m of anWand(1.6, 5.2)) k.bei(m, () => {
        // Eine Lampe im Drahtkorb.
        k.bei(lage(0, 0.66, 0.02), () => k.quader(0.26, 0.26, 0.06, EISEN));
        k.bei(lage(0, 0.79, 0.14), () => { k.kugel(0.1, 7, { farbe: FARBE.lampe, licht: [0.9, 1], linie: 1 }); k.fleck(FLECK.schein, 0.65, 0.65, '#ffd890', 0.35, 0.45); });
      });
      for (const m of anWand(4.2, 5.2)) k.bei(m, () => {
        // Hier mündet ein Rohr, ein Rinnsal läuft heraus.
        k.bei(lage(0, 0.5, 0.02, 0, Math.PI / 2), () => k.drehkoerper([[0.2, 0], [0.2, 0.12], [0.25, 0.12], [0.25, 0.2], [0.17, 0.2]], 10, { ...EISEN, linie: 1.1 }));
        k.bei(lage(0, 0.5, 0.215), () => k.blatt(kreis(0.17, 10), { farbe: '#14282b' }));
        k.bei(lage(0, 0.02, 0.24), () => k.blatt([[-0.06, 0], [0.07, 0], [0.05, 0.38], [-0.05, 0.38]], { farbe: '#5fb3b0', licht: [0.15, 0.25], linie: 0.8 }));
      });
    }
  });
  // Ventilatoren sitzen in der Wand und drehen sich langsam.
  if (art === 'schacht') {
    for (const [i, m] of anWand(3.6, 9.6).slice(0, LUEFTER).entries()) {
      const wo = m.clone().multiply(lage(0, 0.54, 0.02));
      k.an(fest, () => k.bei(wo, () => { k.blatt(kreis(0.46, 16), { farbe: '#20292e', linie: 1.2 }); k.blatt(kreis(0.52, 18), { ...BLECH, linie: 1.2 }, [kreis(0.43, 16)], 0.05); }));
      const fluegel = k.gelenk(`luefter-${i}`);
      k.an(fluegel, () => { for (let f = 0; f < 4; f++) k.bei(lage(0, 0, 0.025, 0, 0, (f / 4) * 2 * Math.PI), () => k.blatt([[0.04, -0.03], [0.38, -0.02], [0.36, 0.17], [0.08, 0.1]], { farbe: '#8fa3ad', linie: 1 })); k.blatt(kreis(0.08, 8), { ...EISEN, linie: 1 }, [], 0.03); });
      const stelle = (zeit: number): void => { fluegel.matrix.copy(wo).multiply(new Matrix4().makeRotationZ(zeit * (1.6 + i * 0.5))); };
      stelle(0);
      dreht.push(stelle);
    }
  }
  return dreht;
}
