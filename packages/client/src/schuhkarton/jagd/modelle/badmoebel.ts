/**
 * Was im Bad außer der Wanne steht: Waschtisch mit allem fürs Zähneputzen, Heizung, Klo mit Tritthocker, Teppich und drei Topfpflanzen. Jede Platte und jede Rippe
 * steht genau da, wo man im Kern dagegenläuft (badmoebel.ts dort). Was sich rührt, steht in badleben.ts, das Spiegelbild in spiegel.ts.
 */
import type { Bone } from 'three';

import { BAD } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { HEIZTUCH, HEIZUNG, KLO, LADEN, SPIEGEL, TEPPICH, TOEPFE, TRITTE, WASCHBECKEN, WASCHTISCH, ZAHNBUERSTE, ZAHNGLAS, ZAHNPASTA, ZAHNSEIDE } from '@brauweg/schuhkarton-kern/jagd/badmoebel';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { HOLZ, kasten, kreis, rundeck, SCHNITT, type Abteil, type Haus, type Zufall } from './formen';
import { BLATTGRUEN, stoffbahn } from './wannenbau';

type P3 = readonly [number, number, number];
const R = Math.PI / 2, NEON = '#7df0d2';
const papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });
const EMAIL: Anstrich = { farbe: '#fdf8ec', muster: 'papier', linie: 1.3 }, CHROM = papp('#bccbd0'), LACK: Anstrich = { farbe: '#f2b85c', muster: 'dielen', linie: 1.3 }, TIEF = papp('#5b4638');

export function baueBadmoebel(h: Haus, z: Zufall, ecken: number): void {
  const a = h.badezimmer;
  waschtisch(a, ecken);
  putzzeug(a, ecken);
  heizung(a);
  klo(a, ecken);
  teppich(a, z);
  pflanzen(a, z, ecken);
  wandzeug(a);
}

// ---------------------------------------------------------------- Waschtisch

function waschtisch({ k, fest, boden }: Abteil, ecken: number): void {
  const { x0, x1, z0, z1, platte } = WASCHTISCH, b = z1 - z0, m = (z0 + z1) / 2, t = x1 - x0;
  k.an(fest, () => {
    k.stueck(() => {
      k.bei(lage((x0 + x1) / 2, 0, m), () => { k.quader(t, 0.24, b - 0.02, TIEF); k.bei(lage(0, 0.24, 0), () => k.quader(t, platte - 0.44, b, LACK)); k.bei(lage(0, platte - 0.2, 0), () => k.quader(t, 0.2, b, { farbe: '#f4ead2', muster: 'stift', linie: 1.4 })); });
      // Vor ihm stehend: x nach rechts ist nach hinten im Zimmer. Je Schublade ein Feld mit Griff, nur die beiden offenen fehlen.
      k.bei(lage(x1, 0, 0, R), () => {
        for (const l of LADEN) for (const [u, hh] of [[0.3, 1.05], [1.65, 1.05], [2.98, 0.72]] as const) {
          const offen = Math.abs(l.y - l.hoch - u) < 0.05;
          if (offen) { k.bei(lage(-l.z, u + hh / 2, 0.01), () => k.blatt(kasten(l.t, hh), { farbe: '#4a372c', linie: 1.2 })); continue; }
          k.bei(lage(-l.z, u, 0.04), () => k.brett(l.t, hh, 0.08, { ...LACK, farbe: '#f7c777' }));
          k.bei(lage(-l.z, u + hh / 2, 0.16), () => k.kugel(0.15, 8, papp('#e8743b')));
        }
      });
    });
    // Die offenen Schubladen sind bis oben voll mit Waschlappen: Darauf steht man.
    for (const [i, l] of LADEN.entries()) k.stueck(() => {
      const u = l.y - l.hoch, laenge = l.b;
      k.bei(lage(l.x, u, l.z), () => {
        k.quader(laenge, l.hoch - 0.16, l.t, { ...LACK, farbe: '#f7c777' });
        for (const [j, farbe] of ([['#8fcdc8', '#f4ead2', '#e58f9f'], ['#e8743b', '#f4ead2', '#7d6bb0']] as const)[i]!.entries()) k.bei(lage(0, l.hoch - 0.2, (j - 1) * (l.t / 3)), () => k.polster(rundeck(laenge - 0.16, l.t / 3 - 0.04, 0.1), [[1, 0], [1.01, 0.12], [0.97, 0.2], [0, 0.2]], { farbe, muster: 'stoff', gross: 2, linie: 1 }));
        k.bei(lage(laenge / 2 + 0.02, 0, 0, R), () => { k.bei(lage(0, 0, 0.02), () => k.brett(l.t, l.hoch - 0.08, 0.08, { ...LACK, farbe: '#f7c777' })); k.bei(lage(0, 0.42, 0.16), () => k.kugel(0.15, 8, papp('#e8743b'))); });
      });
    });
    // Die Schale. Unten im Becken steht noch Wasser.
    k.stueck(() => k.bei(lage(WASCHBECKEN.x, platte, WASCHBECKEN.z), () => {
      const r = WASCHBECKEN.b / 2, hh = WASCHBECKEN.hoch;
      k.drehkoerper([[0, 0], [r * 0.72, 0], [r * 0.9, hh * 0.45], [r, hh - 0.06], [r * 0.97, hh], [r * 0.88, hh - 0.04], [r * 0.7, hh * 0.42], [0, hh * 0.32]], ecken + 4, EMAIL);
      k.bei(amBoden(0, hh * 0.5, 0), () => k.blatt(kreis(r * 0.74, 16), { farbe: '#8fd3dc', muster: 'papier', licht: [0.05, 0.15] }));
      k.schlauch([[-1.02, 0, 0], [-1.02, 0.95, 0], [-0.85, 1.22, 0], [-0.5, 1.2, 0], [-0.42, 0.98, 0]], 0.1, 7, CHROM);
      for (const s of [-1, 1]) k.bei(lage(-1.0, 0.45, s * 0.42), () => { k.drehkoerper([[0.1, -0.45], [0.1, 0.05], [0.17, 0.08], [0.17, 0.2], [0, 0.22]], 8, papp(s < 0 ? '#4f86c8' : '#d9583f')); });
    }));
  });
  k.an(boden, () => k.bei(amBoden(x1 + 0.8, 0.02, m, -R), () => k.fleck(FLECK.kante, b / 2, 0.8, FARBE.loch, 0.28, 0.28)));
}

function putzzeug({ k, fest }: Abteil, ecken: number): void {
  const Y = WASCHTISCH.platte;
  k.an(fest, () => {
    // Die Zahnbürste steht in ihrer Ladestation: Ringe um den Griff, vorn eine Anzeige, und die Borsten leuchten.
    k.stueck(() => k.bei(lage(ZAHNBUERSTE.x, Y, ZAHNBUERSTE.z), () => {
      const stahl = papp('#e4ecf0', 1.2), n = Math.max(8, ecken - 2);
      k.drehkoerper([[0.35, 0], [0.35, 0.14], [0.27, 0.24], [0, 0.24]], n, papp('#3d3b55'));
      k.bei(lage(0, 0.17, 0), () => k.drehkoerper([[0.32, 0], [0.33, 0.03], [0.31, 0.06]], n, { farbe: NEON, licht: [0.6, 1] }));
      k.drehkoerper([[0.16, 0.24], [0.2, 0.5], [0.2, 1.35], [0.13, 1.6], [0.07, 1.75], [0.07, 2.1], [0, 2.1]], n, stahl);
      for (const y of [0.42, 1.42]) k.bei(lage(0, y, 0), () => k.drehkoerper([[0.205, 0], [0.225, 0.03], [0.205, 0.07]], n, { farbe: '#ff8fc7', licht: [0.5, 0.95] }));
      k.bei(lage(0.205, 0.95, 0, R), () => { k.blatt(rundeck(0.16, 0.52, 0.07), { farbe: '#2f2c45', linie: 1 }); for (const [i, y] of [-0.17, -0.06, 0.05, 0.16].entries()) k.bei(lage(0, y, 0.006), () => k.blatt(kasten(0.09, 0.06), { farbe: i < 3 ? NEON : '#57546e', licht: i < 3 ? [0.7, 1] : [0, 0] })); });
      k.bei(lage(0, 2.32, 0), () => {
        k.quader(0.16, 0.38, 0.34, stahl, 0.02);
        for (const y of [0.06, 0.18, 0.3]) for (const s of [-0.1, 0.02, 0.14]) k.bei(lage(0.16, y, s - 0.02, 0, 0, -R), () => k.drehkoerper([[0.045, -0.08], [0.04, 0.16], [0, 0.17]], 5, { farbe: y > 0.1 && y < 0.2 ? '#ff8fc7' : NEON, licht: [0.6, 1] }));
      });
    }));
    // Das Gebiss im Wasserglas. Es grinst durch das Glas und schaut oben ein Stück heraus.
    k.stueck(() => k.bei(lage(ZAHNGLAS.x, Y, ZAHNGLAS.z), () => {
      const r = ZAHNGLAS.b / 2, hh = ZAHNGLAS.h;
      k.drehkoerper([[0, 0], [r * 0.86, 0], [r * 0.88, 0.08], [r * 0.95, hh * 0.72], [0, hh * 0.72]], ecken, { farbe: '#a9dbe6', muster: 'papier', linie: 0, licht: [0.08, 0.25] });
      k.bei(lage(0, hh * 0.72, 0), () => { k.bei(amBoden(0, 0.004, 0), () => k.bogen(0, 0, r * 0.8, '#ffffff', 2, 0.4, 2.4, 8)); });
      for (let i = 0; i < 8; i++) { const w = (i / 8) * 2 * Math.PI, u: P3 = [Math.cos(w) * r * 0.9, 0.04, Math.sin(w) * r * 0.9], o: P3 = [Math.cos(w) * r, hh, Math.sin(w) * r]; if (i % 2) k.linie(u, o, 1, '#ffffff'); }
      k.bei(amBoden(0, hh, 0), () => k.bogen(0, 0, r, FARBE.tinte, 1.4, 0, 6.283, 18));
      for (const dreh of [R, 0, Math.PI, -R]) k.bei(lage(0, 0.44, 0, dreh), () => k.bei(lage(0, 0, r * 0.93 + 0.01), () => gebiss(k, 0.72)));
      k.bei(lage(0.02, hh * 0.72, 0, 0.5, -0.1), () => { k.schlauch(Array.from({ length: 8 }, (_, i): P3 => { const w = -0.2 + (i / 7) * 3.5; return [Math.cos(w) * 0.25, 0.06, Math.sin(w) * 0.25]; }), 0.1, 6, papp('#ef9aa8', 1.1)); for (let i = 0; i < 6; i++) { const w = 0.1 + (i / 5) * 2.9; k.bei(lage(Math.cos(w) * 0.25, 0.1, Math.sin(w) * 0.25, -w), () => k.quader(0.09, 0.17, 0.12, { farbe: '#fffdf2', linie: 0.9 })); } });
    }));
    // Die Tube, von der Mitte her ausgedrückt, mit einem Klecks davor.
    k.stueck(() => k.bei(lage(ZAHNPASTA.x, Y, ZAHNPASTA.z), () => {
      const ring = (z: number, b: number, hh: number): P3[] => Array.from({ length: 10 }, (_, i): P3 => { const w = -(i / 10) * 2 * Math.PI; return [Math.cos(w) * b, hh + Math.sin(w) * hh, z]; });
      k.haut([ring(-0.5, 0.4, 0.05), ring(-0.36, 0.4, 0.09), ring(-0.05, 0.32, 0.24), ring(0.24, 0.27, 0.25), ring(0.32, 0.14, 0.25)].reverse(), papp('#5fb3bb', 1.3));
      k.bei(lage(0, 0.25, 0.32, 0, R), () => k.drehkoerper([[0.15, 0], [0.15, 0.17], [0, 0.17]], 8, papp('#f4ead2')));
      k.bei(amBoden(0, 0.42, -0.08), () => { k.bei(lage(0, 0, 0.06), () => { k.blatt(kreis(0.13, 10), { farbe: '#fbf7ec', linie: 1 }); k.zug([[-0.06, -0.01], [0, 0.05], [0.07, -0.04]], '#e8743b', 3, 0.005); }); });
    }));
    // Die Zahnseide: Dose auf der Platte, der Faden hängt mit Knoten bis auf den Boden.
    k.stueck(() => {
      const { dose, faden } = ZAHNSEIDE;
      k.bei(lage(dose.x, Y, dose.z), () => { k.quader(dose.b, dose.h, dose.t, { farbe: '#e8f4ee', muster: 'stift', linie: 1.3 }, 0.01); k.bei(lage(0, dose.h, 0), () => k.quader(dose.b * 0.5, 0.05, dose.t * 0.8, papp('#7d6bb0'))); k.bei(lage(0, dose.h * 0.5, -dose.t / 2 - 0.006, Math.PI), () => { k.blatt(kreis(0.17, 12), { farbe: '#7d6bb0', linie: 1 }); k.zug([[-0.08, 0.02], [0, 0.09], [0.08, 0.02], [0.05, -0.1], [0, -0.03], [-0.05, -0.1]], '#ffffff', 2.4, 0.006, true); }); });
      const x = faden.x + 0.02, z = faden.z, mint: Anstrich = { farbe: '#d5f3e6', muster: 'stoff', linie: 1.1 };
      k.schlauch([[dose.x + 0.1, Y + dose.h + 0.03, dose.z], [dose.x + 0.38, Y + dose.h + 0.02, z], [x - 0.02, Y + 0.12, z], ...Array.from({ length: 9 }, (_, i): P3 => [x + 0.03 * Math.sin(i * 1.7), Y - 0.2 - i * 0.44, z + 0.04 * Math.cos(i * 1.3)])], 0.06, 5, mint);
      for (let i = 0; i < 8; i++) k.bei(lage(x + 0.03 * Math.sin(i * 1.7), Y - 0.24 - i * 0.44, z), () => k.kugel(0.12, 7, { ...mint, farbe: '#b4e6d2' }));
      k.bei(amBoden(x + 0.35, 0.05, z), () => { for (const r of [0.16, 0.26, 0.36]) k.bogen(0, 0, r, '#d5f3e6', 9, r * 3, r * 3 + 5.6, 12); });
    });
  });
}
/** Zahnfleisch oben und unten, dazwischen zwei Reihen Zähne, einer davon golden. */
function gebiss(k: Bastler, b: number): void {
  k.blatt(rundeck(b, 0.52, 0.2, 3), { farbe: '#ef9aa8', linie: 1.2 });
  for (const [y, o] of [[0.015, 1], [-0.015, -1]] as const) for (let i = 0; i < 5; i++) { const x = (i - 2) * b * 0.165, hh = 0.17 - Math.abs(i - 2) * 0.022; k.bei(lage(x, y + (o * hh) / 2, 0.006), () => k.blatt(rundeck(b * 0.15, hh, 0.03, 1), { farbe: i === 3 && o > 0 ? '#f0c04c' : '#fffdf2', linie: 0.9 })); }
}

// ---------------------------------------------------------------- Spiegelrahmen und was an den Wänden hängt

function wandzeug({ k, oben }: Abteil): void {
  const { z0, z1, y0, y1 } = SPIEGEL, b = z1 - z0, hh = y1 - y0, messing = papp('#e9bb3c', 1.4);
  k.an(oben, () => {
    // Der Rahmen mit sechs Lampen. Das Glas darin ist ein eigenes Bild (spiegel.ts).
    k.bei(lage(BAD.x0, (y0 + y1) / 2, (z0 + z1) / 2, R), () => k.stueck(() => {
      k.bei(lage(0, 0, 0.2), () => k.platte(rundeck(b + 0.7, hh + 0.7, 0.5, 3), 0.2, messing, messing, messing, [rundeck(b, hh, 0.3, 3)]));
      for (const s of [-1, 1]) for (const y of [-1.35, 0, 1.35]) k.bei(lage(s * (b / 2 + 0.18), y, 0.26), () => { k.kugel(0.17, 8, { farbe: '#fff3c9', linie: 1.1, licht: [0.7, 1] }); k.fleck(FLECK.schein, 0.75, 0.75, '#ffe2a0', 0.12, 0.4); });
    }));
    // Haken mit Waschlappen neben der Tür, und ein Bild von einer Ente in schwerer See.
    k.bei(lage(12.6, 0, BAD.z0), () => k.stueck(() => {
      k.bei(lage(0, 6.2, 0.1), () => k.brett(3.4, 0.34, 0.2, HOLZ));
      for (const [i, farbe] of ['#e58f9f', '#8fcdc8', '#f3cf5c'].entries()) { const x = (i - 1) * 1.1; k.schlauch([[x, 6.4, 0.2], [x, 6.36, 0.42], [x, 6.5, 0.5]], 0.05, 5, CHROM); k.bei(lage(x, 6.42, 0.4), () => k.platte([[0, 0], [0.42, -0.5], [0.4, -1.5], [-0.38, -1.6], [-0.42, -0.5]], 0.12, { farbe, muster: 'stoff', gross: 2, linie: 1.3 }, { farbe }, { farbe })); }
    }));
    k.bei(lage(25, 7.6, BAD.z0), () => k.stueck(() => {
      const rahmen: Anstrich = { farbe: '#c2604f', muster: 'tischholz', linie: 1.3 };
      k.bei(lage(0, 0, 0.24), () => k.platte(rundeck(4.2, 3.2, 0.2), 0.24, rahmen, rahmen, rahmen, [kasten(3.4, 2.4)]));
      k.bei(lage(0, 0, 0.06), () => {
        k.blatt(kasten(3.4, 2.4), { farbe: '#d6ecf2', muster: 'papier' });
        for (const [y, farbe] of [[-0.1, '#8ccbc4'], [-0.42, '#4a9aa3'], [-0.74, '#2f6f86']] as const) k.blatt([[-1.7, -1.2], [1.7, -1.2], ...Array.from({ length: 18 }, (_, i): P2 => [1.7 - (i / 17) * 3.4, y + 0.16 * Math.sin(i * 1.15 + y * 9)])], { farbe, muster: 'stift' }, [], 0.004 - y * 0.02);
        k.bei(lage(0.1, 0.05, 0.026, 0, 0, 0.16), () => { k.blatt([[-0.7, 0.12], [-0.5, -0.34], [0.4, -0.34], [0.7, 0.02], [0.46, 0.22], [0.48, 0.7], [0.22, 0.98], [-0.1, 0.9], [-0.2, 0.56], [-0.14, 0.22]], { farbe: '#f7cf4a', linie: 1.3 }); k.blatt([[0.48, 0.42], [0.86, 0.5], [0.48, 0.66]], { farbe: '#e8743b', linie: 1 }, [], 0.004); k.blatt(kreis(0.07, 7).map(([p, q]): P2 => [p + 0.2, q + 0.66]), { farbe: FARBE.tinte }, [], 0.006); });
      });
    }));
  });
}

// ---------------------------------------------------------------- Heizung

/** Klopft es in den Rohren, ruckt der ganze Heizkörper samt Handtuch zur Seite (sabotage/badmaschinen.ts). */
export const heizkoerpergelenk = (k: Bastler): Bone => k.gelenke.find((b) => b.name === 'heizkoerper') ?? k.gelenk('heizkoerper');
function heizung({ k, boden }: Abteil): void {
  const { x0, x1, z0, rippe, spalt, rippen, hoch } = HEIZUNG, tief = x1 - x0, m = (x0 + x1) / 2, lack: Anstrich = { farbe: '#f6e3c8', muster: 'stift', linie: 1.4 }, ende = z0 + (rippen - 1) * (rippe + spalt) + rippe;
  k.an(heizkoerpergelenk(k), () => {
    k.stueck(() => {
      // Jede Rippe ist unten wie oben rund und in der Mitte ausgespart: So sieht man auch, dass dahinter noch eine kommt.
      const form = rundeck(tief, hoch - 0.02, 0.45, 4).map(([x, y]): P2 => [x, y + hoch / 2]), rille = rundeck(0.34, hoch - 1.7, 0.16, 3).map(([x, y]): P2 => [x - 0.28, y + hoch / 2]);
      for (let i = 0; i < rippen; i++) k.bei(lage(m, 0, z0 + i * (rippe + spalt) + rippe), () => { k.platte(form, rippe, lack, lack, { ...lack, linie: 0 }); for (const [z, d] of [[0.004, 0], [-rippe - 0.004, Math.PI]] as const) k.bei(lage(0, 0, z, d), () => k.blatt(d ? rille.map(([x, y]): P2 => [-x, y]).reverse() : rille, { farbe: '#dfc6a2', muster: 'stift', linie: 1 })); });
      for (const y of [hoch - 0.42, 0.42]) k.schlauch([[m + (y > 1 ? 0 : 0.34), y, z0 + 0.1], [m + (y > 1 ? 0 : 0.34), y, ende - 0.1]], y > 1 ? 0.38 : 0.2, 9, lack);
      // Zu- und Ablauf in die Wand.
      k.schlauch([[m + 0.34, 0.95, z0 + 0.1], [m + 0.34, 0.95, z0 - 0.4], [m + 0.5, 0.95, z0 - 0.62], [x1 + 0.05, 0.95, z0 - 0.66]], 0.14, 7, papp('#c9a37a'));
    });
    // Das Handtuch über den beiden letzten Rippen, bis fast auf den Boden: Daran geht es hinauf.
    k.stueck(() => k.bei(lage(x0, 0, HEIZTUCH.z, -R), () => {
      const b = HEIZTUCH.t / 2;
      stoffbahn(k, -b, b, [[0.14, 0.1], [0.16, 1.4], [0.14, 3], [0.16, 4.5], [0.06, hoch + 0.07], [-0.5, hoch + 0.07], [-tief + 0.1, hoch + 0.07]], { farbe: '#7d6bb0', muster: 'stoff', gross: 2, linie: 1.3 }, { falten: 3, wurf: 0.05 });
      for (const y of [0.5, 1.2, 1.9, 2.6, 3.3, 4]) k.bei(lage(0, y, 0.262), () => k.blatt(kasten(HEIZTUCH.t - 0.04, y < 1 ? 0.26 : 0.13), { farbe: y < 1 ? '#f0c04c' : '#cfc4e6', muster: 'stoff', gross: 2, linie: 1 }));
      for (let j = 0; j < 12; j++) k.linie([-b + 0.08 + j * 0.13, 0.14, 0.15], [-b + 0.06 + j * 0.13, 0.02, 0.17], 4, '#f0c04c');
    }));
  });
  // Beides so tief, dass die Pfütze der übergelaufenen Wanne deutlich darüber liegt (badwasser.ts).
  k.an(boden, () => { k.bei(amBoden(x0 - 0.6, 0.02, (z0 + ende) / 2, R), () => k.fleck(FLECK.kante, (ende - z0) / 2 + 0.2, 0.6, FARBE.loch, 0.26, 0.26)); k.bei(amBoden(x0 - 0.7, 0.02, (z0 + ende) / 2), () => k.fleck(FLECK.schein, 1.4, 3, '#ff9b5a', 0.03, 0.2)); });
}

// ---------------------------------------------------------------- Klo

function klo({ k, fest, boden }: Abteil, ecken: number): void {
  const { x0, x1, z0, z1, brille, kasten: c } = KLO, m = (x0 + x1) / 2, n = (z0 + z1) / 2, t = ecken > 10 ? 4 : 2;
  k.an(fest, () => {
    k.stueck(() => {
      k.bei(lage(m, 0, n), () => {
        const form = rundeck(x1 - x0, z1 - z0, 1.0, t);
        k.polster(form, [[0.9, 0], [0.89, 0.3], [0.86, 0.7], [0.9, 1.7], [0.98, 2.7], [1, brille - 0.42], [0.99, brille - 0.3], [0.78, brille - 0.3], [0.72, brille - 0.8], [0.4, brille - 1.7], [0, brille - 1.8]], EMAIL);
        // Das Wasser darin dreht sich, wenn einer hineinspringt (kloausgang.ts).
        // Die Brille, ein Ring aus Holz.
        k.bei(amBoden(0, brille - 0.14, 0), () => k.platte(rundeck(x1 - x0, z1 - z0, 1.0, t), 0.14, { ...HOLZ, farbe: '#d99a5b' }, HOLZ, { ...HOLZ, farbe: '#b9793f' }, [rundeck(1.9, 1.55, 0.7, t)]));
      });
      // Der Spülkasten mit seinem Rohr. Der Drücker sitzt an der Seite: Vorn lehnt der offene Deckel.
      k.bei(lage(c.x, 0, c.z), () => {
        k.quader(1.6, 2.4, c.t, EMAIL);
        k.bei(lage(0, 2.4, 0), () => k.quader(c.b - 0.1, c.y - 2.4 - 0.26, c.t, EMAIL));
        k.bei(lage(0, c.y - 0.26, 0), () => k.quader(c.b, 0.26, c.t, { farbe: '#f0e4cc', muster: 'papier', linie: 1.4 }));
        k.bei(lage(-c.b / 2 + 0.04, 4.7, 0.1, -R), () => { k.blatt(kreis(0.34, 14), CHROM); k.bei(lage(0.1, 0, 0.1), () => k.brett(0.72, 0.18, 0.12, papp('#e9bb3c'))); });
        // Ein Aufkleber: Hier geht es hinab.
        k.bei(lage(0.55, 4.1, -c.t / 2 - 0.012, Math.PI), () => { k.blatt(kreis(0.62, 18), { farbe: '#f3cf5c', linie: 1.3 }); k.zug(Array.from({ length: 26 }, (_, i): P2 => { const w = i * 0.5, r = 0.5 - i * 0.018; return [Math.cos(w) * r, Math.sin(w) * r]; }), '#2f6f86', 4, 0.008); });
      });
    });
    // Der Tritthocker, zwei Stufen, für jemanden, der noch wächst. Von der Seite sieht man, dass er aus Brettern ist.
    k.stueck(() => {
      const holz: Anstrich = { ...HOLZ, farbe: '#e7a35d' }, [u, o] = TRITTE as readonly [(typeof TRITTE)[0], (typeof TRITTE)[1]];
      for (const [i, s] of [u, o].entries()) { k.bei(lage(s.x, 0, s.z), () => { k.quader(s.b - 0.1, s.y - 0.16, s.t, { ...holz, farbe: '#d28b48' }); k.bei(lage(0, s.y - 0.16, 0), () => k.quader(s.b, 0.16, s.t, holz)); k.bei(amBoden(0, s.y + 0.006, 0), () => { for (const d of [-1, 1]) k.bei(lage(d * 0.4, 0, 0), () => { k.blatt(rundeck(0.4, 0.5, 0.18), { farbe: '#8fcdc8', muster: 'stift' }); for (const q of [-1, 0, 1]) k.blatt(kreis(0.09, 7).map(([a, b]): P2 => [a + q * 0.15, b + 0.36]), { farbe: '#8fcdc8' }); }); }); });
        for (const d of [-1, 1]) k.bei(lage(s.x + d * (s.b / 2 - 0.045), s.y * 0.42, s.z, d * R), () => k.blatt(kreis(0.24 + i * 0.05, 12), { farbe: '#7a4c28', linie: 1.1 })); }
    });
  });
  k.an(boden, () => k.bei(amBoden(m, 0.02, n - 0.3), () => k.fleck(FLECK.rund, 2.3, 2.1, FARBE.loch, 0.3, 0.3)));
}

// ---------------------------------------------------------------- Teppich

/** Dick und flauschig, mit einem großen Fußabdruck darauf. Am linken Ende hat sich der Rand aufgeworfen wie eine Welle, darunter ist Platz. */
function teppich({ k, boden, fest }: Abteil, z: Zufall): void {
  const { b, t, falte } = TEPPICH, rosa: Anstrich = { farbe: '#f3b9c6', muster: 'flausch', linie: 1.2 }, creme: Anstrich = { farbe: '#fdf1e0', muster: 'flausch', linie: 0.9 }, x0 = falte.x + falte.b / 2, x1 = TEPPICH.x + b / 2, breit = x1 - x0;
  // Er ist dick genug, dass die Pfütze unter ihm hindurchläuft (badwasser.ts).
  k.an(boden, () => k.bei(amBoden((x0 + x1) / 2, 0.038, TEPPICH.z), () => {
    k.blatt(zottel(kasten(breit, t), z, 0.16), rosa);
    k.blatt(rundeck(breit - 0.7, t - 0.8, 0.8, 4), creme, [], 0.008);
    k.bei(lage(0.1, 0, 0.015, 0, 0, R), () => { k.blatt(kreis(0.78, 18).map(([p, q]): P2 => [p, q * 1.1 + 0.42]), { farbe: '#e58f9f', muster: 'flausch', linie: 0.9 }); for (const s of [-1, 0, 1]) k.blatt(kreis(0.34, 12).map(([p, q]): P2 => [p + s * 0.66, q - 0.86 + Math.abs(s) * 0.2]), { farbe: '#e58f9f', muster: 'flausch', linie: 0.9 }); });
  }));
  // Die Welle: Von rechts steigt sie an, oben schlägt sie über, links ist sie offen.
  k.an(fest, () => k.stueck(() => {
    const l = falte.x - falte.b / 2, weg: P2[] = [[x0 + 0.1, 0.03], [x0 - 0.12, 0.4], [x0 - 0.26, 0.95], [x0 - 0.62, 1.34], [x0 - 1.1, 1.42], [l + 0.22, 1.24], [l - 0.06, 0.9], [l + 0.02, 0.7]], n = 14, wurf = (j: number, i: number): number => (i > 0 ? 0.05 * Math.sin(j * 1.9 + i) : 0);
    const reihe = (s: number): P3[][] => weg.map(([x, y], i) => Array.from({ length: n + 1 }, (_, j): P3 => { const [ax, ay] = weg[Math.max(0, i - 1)]!, [bx, by] = weg[Math.min(weg.length - 1, i + 1)]!, d = Math.hypot(bx - ax, by - ay), nx = (by - ay) / d, ny = -(bx - ax) / d; return [x + nx * s * 0.07 + wurf(j, i), y + ny * s * 0.07 + wurf(j + 2, i), falte.z - falte.t / 2 - 0.35 + (j / n) * (falte.t + 0.7)]; }));
    const [o, u] = [reihe(1), reihe(-1)];
    k.haut(weg.map((_, i) => [...o[i]!, ...[...u[i]!].reverse()]), rosa);
    // Zotteln an der offenen Kante.
    for (let j = 0; j < 22; j++) { const zz = falte.z - falte.t / 2 - 0.3 + j * 0.165; k.linie([l, 0.74, zz], [l - 0.04 + z() * 0.08, 0.52 + z() * 0.08, zz + 0.03], 6, '#f3b9c6'); }
  }));
}
/** Ein Rand mit vielen kleinen Zacken. */
const zottel = (p: readonly P2[], z: Zufall, g: number): P2[] => p.flatMap(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]!, l = Math.hypot(bx - ax, by - ay), n = Math.round(l / 0.22), nx = (by - ay) / l, ny = -(bx - ax) / l; return Array.from({ length: n }, (_, j): P2 => { const t = j / n, w = j % 2 ? g * (0.6 + z() * 0.5) : 0; return [ax + (bx - ax) * t + nx * w, ay + (by - ay) * t + ny * w]; }); });

// ---------------------------------------------------------------- Pflanzen

function topf(k: Bastler, b: number, rand: number, a: Anstrich, band: string, ecken: number): void {
  const r = b / 2;
  k.drehkoerper([[0, 0], [r * 0.74, 0], [r * 0.8, 0.05], [r * 0.95, rand * 0.74], [r * 1.0, rand * 0.74], [r * 1.0, rand], [r * 0.9, rand], [r * 0.88, rand - 0.12], [0, rand - 0.02]], ecken + 2, a);
  k.bei(amBoden(0, rand - 0.015, 0), () => k.blatt(kreis(r * 0.89, 16), { farbe: '#6b4a34', muster: 'pappe' }));
  const n = 9;
  for (let i = 0; i < n; i++) { const w = (i / n) * 2 * Math.PI; k.bei(lage(Math.cos(w) * r * 0.9, rand * 0.4, Math.sin(w) * r * 0.9, R - w, -0.2), () => k.blatt([[0, 0.17 * rand], [0.12 * b, 0], [0, -0.17 * rand], [-0.12 * b, 0]], { farbe: band, linie: 1 }, [], 0.012)); }
}
/** Ein großes gelapptes Blatt an langem Stiel, vom Ursprung nach +z geneigt. */
function fensterblatt(k: Bastler, lang: number, g: number, farbe: string, neig: number): void {
  const spitze: P3 = [0, lang * Math.cos(neig), lang * Math.sin(neig)];
  k.schlauch([[0, 0, 0], [0, lang * 0.55 * Math.cos(neig * 0.4), lang * 0.55 * Math.sin(neig * 0.4)], spitze], 0.06, 5, { farbe: '#3f7a40', muster: 'stift', linie: 1 });
  k.bei(lage(...spitze, 0, R * 0.55 + neig * 0.5), () => {
    const a: Anstrich = { farbe, muster: 'stift', linie: 1.3 }, halb: P2[] = [[0.1, -0.1], [0.5, -0.14], [0.78, 0.12], [0.86, 0.4], [0.42, 0.46], [0.88, 0.66], [0.82, 0.94], [0.38, 0.86], [0.68, 1.16], [0.5, 1.42], [0.2, 1.24], [0.22, 1.66]];
    const um: P2[] = [[0, 0], ...halb, [0, 1.9], ...halb.map(([x, y]): P2 => [-x, y]).reverse()].map(([x, y]): P2 => [x! * g, y! * g]);
    k.platte(um, 0.05, a, a, a);
    for (const s of [0.006, -0.056]) { k.zug([[0, 0], [0, 1.8 * g]], '#cfe6a8', 2, s); for (const d of [-1, 1]) for (const y of [0.25, 0.7, 1.1]) k.zug([[0, (y - 0.1) * g], [d * 0.55 * g, (y + 0.1) * g]], '#cfe6a8', 1.2, s); }
  });
}
function pflanzen({ k, fest, oben }: Abteil, z: Zufall, ecken: number): void {
  const [gross, mittel, klein] = TOEPFE;
  k.an(fest, () => k.bei(lage(gross.x, 0, gross.z), () => {
    k.stueck(() => topf(k, gross.b, gross.rand, papp('#d9733f', 1.5), '#f4ead2', ecken));
    // Unten breite Blätter rings um den Rand: Dahinter duckt man sich.
    for (const [i, w] of [0.15, 1.2, 2.2, 3.3, 4.3, 5.35].entries()) k.stueck(() => k.bei(lage(Math.cos(w) * 1.0, gross.rand, Math.sin(w) * 1.0, R - w), () => fensterblatt(k, 0.8 + (i % 2) * 0.35, 0.66, BLATTGRUEN[i % 3]!, 0.5)));
  }));
  k.an(oben, () => k.bei(lage(gross.x - 0.55, gross.rand, gross.z), () => {
    k.stueck(() => k.schlauch([[0, 0, 0], [0.06, 1.6, 0.05], [-0.04, 3.2, 0], [0.05, 4.4, 0]], (t) => 0.25 - 0.09 * t, 8, { ...HOLZ, farbe: '#a87a4a', linie: 1.3 }));
    for (const [i, [y, w, lang, g]] of ([[2.2, 0.4, 1.5, 0.95], [2.5, 4.9, 1.6, 0.95], [3.0, 1.5, 1.5, 0.9], [3.5, 5.7, 1.5, 0.88], [3.9, 0.8, 1.4, 0.85], [4.2, 4.2, 1.2, 0.75], [4.4, 1.9, 1.2, 0.72], [4.4, 0.1, 1.3, 0.8]] as const).entries()) k.stueck(() => k.bei(lage(0, y, 0, R - w), () => fensterblatt(k, lang, g, BLATTGRUEN[i % 3]!, 0.75)));
  }));
  // Die mittlere: viele schmale Blätter, die im Bogen überhängen.
  k.an(fest, () => k.bei(lage(mittel.x, 0, mittel.z), () => k.stueck(() => topf(k, mittel.b, mittel.rand, papp('#4f86a8', 1.4), '#f3cf5c', ecken))));
  const halm = (w: number, lang: number, weit: number, farbe: string): void => k.bei(lage(0, mittel.rand - 0.05, 0, R - w), () => {
    const p = Array.from({ length: 6 }, (_, i): readonly [number, number] => { const t = i / 5; return [weit * t * (0.4 + 0.6 * t), lang * (1.5 * t - 0.75 * t * t) * 1.33]; });
    k.haut(p.map(([d, y], i) => { const b = 0.17 * Math.sin(Math.PI * (0.18 + 0.8 * (i / 5))) + 0.01; return [[-b, y, d], [0, y + 0.05, d], [b, y, d], [0, y - 0.03, d]] as P3[]; }), { farbe, muster: 'stift', linie: 1 });
  });
  // Nach hinten bleibt Platz: Dort springt jemand in die Blätter der Liane.
  const frei = (w: number): number => { const d = Math.atan2(Math.sin(w - R), Math.cos(w - R)); return R + Math.sign(d || 1) * Math.max(1.15 + 0.2 * Math.abs(d), Math.abs(d)); };
  k.an(fest, () => k.bei(lage(mittel.x, 0, mittel.z), () => k.stueck(() => { for (let i = 0; i < 6; i++) halm(frei((i / 6) * 6.283 + 0.3), 0.9 + z() * 0.3, 1.0 + z() * 0.2, BLATTGRUEN[(i + 1) % 3]!); })));
  k.an(oben, () => k.bei(lage(mittel.x, 0, mittel.z), () => k.stueck(() => { for (let i = 0; i < 13; i++) halm(frei(i * 2.4), 1.9 + z() * 1.2, 0.5 + (i % 3) * 0.32, i % 4 ? BLATTGRUEN[i % 3]! : '#cfe08a'); })));
  // Die kleine auf dem Waschtisch: ein Kaktus mit Blüte und zwei Armen.
  k.an(fest, () => k.bei(lage(klein.x, klein.y, klein.z), () => k.stueck(() => {
    topf(k, klein.b, klein.rand, papp('#e58f9f', 1.2), '#fbf7ec', Math.min(ecken, 10));
    const g = papp('#5fa56a', 1.2);
    k.bei(lage(0, klein.rand - 0.05, 0), () => {
      k.drehkoerper([[0.2, 0], [0.26, 0.3], [0.24, 0.8], [0.12, 1.02], [0, 1.06]], 9, g);
      for (const s of [-1, 1]) k.schlauch([[0, 0.36 + (s > 0 ? 0.16 : 0), s * 0.18], [0, 0.4 + (s > 0 ? 0.16 : 0), s * 0.4], [0, 0.72 + (s > 0 ? 0.16 : 0), s * 0.42]], 0.09, 6, g);
      for (const y of [0.25, 0.5, 0.75]) for (const w of [0, 1.26, 2.5, 3.77, 5.03]) k.linie([Math.cos(w) * 0.25, y, Math.sin(w) * 0.25], [Math.cos(w) * 0.34, y + 0.05, Math.sin(w) * 0.34], 1.4, '#fbf7ec');
      k.bei(lage(0, 1.06, 0), () => { for (let i = 0; i < 6; i++) k.bei(lage(0, 0, 0, i * 1.05, 0.75), () => k.blatt([[-0.05, 0], [0.05, 0], [0.08, 0.15], [0, 0.24], [-0.08, 0.15]], { farbe: '#f29ac0', linie: 0.9 })); k.kugel(0.06, 6, papp('#f3cf5c')); });
    });
  })));
  void SCHNITT;
}
