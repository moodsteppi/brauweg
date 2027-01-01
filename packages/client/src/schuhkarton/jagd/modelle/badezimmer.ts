/**
 * Das Bad südlich vom Wohnzimmer: Fassade, das Mosaik am Boden, und die Ränder für die Sicht des Alien. Die Wände baut zimmer.ts wie in jedem
 * Zimmer, die Tür badtuer.ts, das schiefe Fenster samt dem Weg hinauf kippfenster.ts, die Wanne wannenbau.ts und alles Übrige badmoebel.ts. Wo etwas steht, sagt der Kern (badezimmer.ts und badmoebel.ts dort).
 */
import { Vector3 } from 'three';

import { AUSSENWAND, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, BADTUER, HEIZRAUM, HEIZTUER, WANNE } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { alsUmriss, FENSTERLOCH, kasten, kreis, SCHNITT, SCHNITTKANTE, SOCKELFUELLUNG, type Haus, type Zufall } from './formen';
import { baueBadmoebel } from './badmoebel';
import { fensterrahmen } from './kippfenster';
import { baueWanne } from './wannenbau';
import { BADKERBE, fassade } from './zimmer';

const B = BAD, V = VERBINDUNG, D = AUSSENWAND, R = Math.PI / 2, SUED = B.z1 + D, HAUSKANTE = INNEN.z1 + D;

export function baueBad(h: Haus, z: Zufall, ecken: number): void {
  huelle(h);
  mosaik(h, z);
  fensterrahmen(h);
  baueWanne(h, z, ecken);
  baueBadmoebel(h, z, ecken);
}

// ---------------------------------------------------------------- Hülle

function huelle(h: Haus): void {
  const a = h.garten, { k, krone, fest } = a;
  fassade(a, lage(B.x0 - D, 0, HAUSKANTE, -R), SUED - HAUSKANTE);
  fassade(a, lage(B.x0 - D, 0, SUED), B.x1 - B.x0 + 2 * D, [{ a: FENSTERLOCH.x0 - B.x0 + D, b: FENSTERLOCH.x1 - B.x0 + D, unten: FENSTERLOCH.unten, oben: FENSTERLOCH.oben, art: 'garage' }]);
  // Davor liegt der Heizraum: Nur hinter ihm hat das Bad nach Osten eine eigene Außenseite, zur Rohrgasse hin.
  fassade(a, lage(B.x1 + D, 0, SUED, R), SUED - BADKERBE.z);
  // Was zwischen Wand und Fassade liegt: oben die Schnittkante für das Alien, tief unten die Füllung für den Sockel einer weggeblendeten Wand.
  const ringe = [{ x0: B.x0 - D, x1: B.x0, z0: HAUSKANTE, z1: SUED }, { x0: V.x0, x1: HEIZRAUM.x0, z0: B.z0, z1: HEIZRAUM.z1 }, { x0: B.x1, x1: B.x1 + D, z0: BADKERBE.z, z1: SUED }, { x0: B.x0, x1: B.x1, z0: B.z1, z1: SUED }], nord = { x0: B.x0, x1: TERRARIENRAUM.x0 - D, z0: HAUSKANTE, z1: B.z0 };
  k.an(krone, () => {
    for (const r of [...ringe, nord]) k.bei(amBoden(0, SCHNITT, 0), () => k.blatt(alsUmriss(r), SCHNITTKANTE));
    // Hier langt das Alien hinüber: auf der Schnittkante ein farbiger Streifen, Pfeile in beide Richtungen.
    const t = B.z0 - INNEN.z1;
    for (const { von, bis } of [BADTUER, HEIZTUER]) k.bei(amBoden((von + bis) / 2, SCHNITT + 0.02, (B.z0 + INNEN.z1) / 2), () => {
      const breit = bis - von;
      k.blatt(kasten(breit, t), { farbe: FARBE.laub, muster: 'stift', linie: 1.4 });
      for (let i = 0; i < 3; i++) { const w = (i - 1) * 1.4, s = i % 2 ? 1 : -1; k.zug([[w - 0.34, -s * 0.18], [w, s * 0.22], [w + 0.34, -s * 0.18]], FARBE.creme, 6, 0.008); }
    });
  });
  k.an(fest, () => { for (const r of ringe) k.bei(amBoden(0, SOCKELFUELLUNG, 0), () => k.blatt(alsUmriss({ x0: r.x0 + 0.05, x1: r.x1 - 0.05, z0: r.z0 + 0.05, z1: r.z1 - 0.05 }), SCHNITTKANTE)); });
}

// ---------------------------------------------------------------- Das Mosaik

const FUGE = '#38465e', WELLEN = ['#2f6f86', '#4a9aa3', '#8ccbc4', '#f2ead0', '#8ccbc4', '#4a9aa3'] as const, NACHT = ['#2c3667', '#36427a', '#27305c', '#414d8a'] as const, PFLAUME = ['#8a3d66', '#9b4c76', '#7a3358', '#a65c80'] as const, WASSER = ['#5fc0c4', '#86d6d2', '#49a9b4'] as const;
/** Das runde Bild liegt gleich hinter der Tür, zwischen Teppich und Heizung. Gezeichnet ist es mit dem Radius `roh`. */
const BILD = { x: 21.45, z: 50.45, r: 3.15, roh: 4.3 } as const;

/**
 * Viele kleine Steine: ringsum Wellen, die um den Rand herumlaufen, und rechts ein rundes Bild. Darauf badet das Alien, wie es sich selbst sieht: Fühler, große Augen,
 * vor ihm eine Ente, über ihm Monde und Sterne. Es schaut zu dem, der von oben hinabsieht.
 */
function mosaik(h: Haus, z: Zufall): void {
  const { k, boden } = h.badezimmer, stein = (p: readonly P2[], farbe: string, hoch = 0, licht?: Anstrich['licht']): void => k.blatt(p, { farbe, muster: 'papier', gross: 2, ...(licht ? { licht } : {}) }, [], hoch), farbe = (l: readonly string[]): string => l[Math.floor(z() * l.length)]!;
  k.an(boden, () => k.bei(amBoden(0, 0, 0), () => {
    // Unter der Wanne ist es hohl, dort liegt Tropfstadt.
    const K = BADKERBE;
    k.blatt(([[B.x0, B.z1], [B.x1, B.z1], [B.x1, K.z], [K.x, K.z], [K.x, B.z0], [B.x0, B.z0]] as const).map(([x, zz]): P2 => [x, -zz]), { farbe: FUGE }, [alsUmriss({ x0: WANNE.x0 + 0.02, x1: WANNE.x1 - 0.02, z0: WANNE.z0 + 0.02, z1: WANNE.z1 - 0.02 })], -0.03);
    const nx = 26, nz = 16, b = (B.x1 - B.x0) / nx, t = (B.z1 - B.z0) / nz, f = 0.045;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = B.x0 + (i + 0.5) * b, zz = B.z0 + (j + 0.5) * t;
      // Vorn rechts fehlt dem Bad eine Ecke; auch an ihr läuft die Borte entlang.
      const kerbe = x > K.x, davor = zz + t / 2 < K.z;
      if ((kerbe && davor) || (zz > WANNE.z0 + 0.4 && x < WANNE.x1 - 0.4) || Math.hypot(x - BILD.x, zz - BILD.z) < BILD.r - 0.75) continue;
      const rand = i === 0 || j === 0 || i === nx - 1 || j === nz - 1 || (davor && x + b > K.x) || (kerbe && zz - t < K.z), welle = Math.floor(zz * 0.62 + 1.25 * Math.sin(x * 0.47 + zz * 0.12) + 60) % WELLEN.length, bunt = z();
      const e = (): number => (z() - 0.5) * 0.07, neben = x > WANNE.x1 - 0.4, x0 = Math.max(x - b / 2 + f, zz > WANNE.z0 && neben ? WANNE.x1 + 0.04 : -Infinity), x1 = x + b / 2 - f, y0 = Math.max(-zz - t / 2 + f, neben ? -Infinity : 0.04 - WANNE.z0), y1 = Math.min(-zz + t / 2 - f, kerbe ? -K.z - 0.04 : Infinity);
      // Jeder Stein ist ein wenig schief geschnitten; hier und da ein goldener. An der Wanne sind sie abgeschnitten.
      if (y1 - y0 < 0.1 || x1 - x0 < 0.1) continue;
      stein([[x0 + e(), y0 + e()], [x1 + e(), y0 + e()], [x1 + e(), y1 + e()], [x0 + e(), y1 + e()]], rand ? ((i + j) % 2 ? '#2f4a6b' : '#e8894b') : bunt > 0.965 ? '#f0c04c' : bunt > 0.93 ? '#e58f9f' : WELLEN[welle]!);
    }
    k.bei(lage(BILD.x, -BILD.z, 0.003).scale(new Vector3(BILD.r / BILD.roh, BILD.r / BILD.roh, 1)), () => rundbild(k, stein, farbe, z));
  }));
}
/**
 * Alles zusammen ist keine drei Zentimeter dick, denn darüber kommen die Pfütze und die Schatten der Dinge. Was sich überdeckt, liegt mindestens anderthalb Millimeter
 * auseinander, sonst flackert es (flackern.test.ts).
 */
function rundbild(k: Bastler, stein: (p: readonly P2[], farbe: string, hoch?: number, licht?: Anstrich['licht']) => void, farbe: (l: readonly string[]) => string, z: Zufall): void {
  const ort = (r: number, w: number): P2 => [Math.cos(w) * r, Math.sin(w) * r];
  /** Ein Kranz aus `n` Steinen. */
  const kranz = (r0: number, r1: number, n: number, ton: (i: number) => string, schub = 0): void => {
    const luecke = 0.035;
    for (let i = 0; i < n; i++) { const a = ((i + schub) / n) * 2 * Math.PI, e = ((i + 1 + schub) / n) * 2 * Math.PI, da = luecke / r0, di = luecke / r1; stein([ort(r0, a + da), ort(r1, a + di), ort(r1, (a + e) / 2), ort(r1, e - di), ort(r0, e - da)], ton(i)); }
  };
  k.blatt(kreis(BILD.roh + 0.05, 44), { farbe: FUGE });
  k.bei(lage(0, 0, 0.002), () => {
    kranz(3.86, BILD.roh, 34, (i) => (i % 2 ? '#f0c04c' : '#e8743b'));
    kranz(3.5, 3.82, 40, (i) => ['#f2ead0', '#4a9aa3', '#f2ead0', '#e58f9f'][i % 4]!);
    for (const [r0, r1, n, s] of [[2.78, 3.45, 24, 0.3], [2.02, 2.73, 18, 0], [1.2, 1.97, 13, 0.5], [0.35, 1.15, 8, 0.2]] as const) kranz(r0, r1, n, () => farbe(NACHT), s);
  });
  k.bei(lage(0, 0, 0.0045), () => {
    // Monde und Sterne aus hellen Splittern.
    for (const [x, y, g, dreh] of [[-2.3, 1.9, 0.28, 0], [2.5, 1.55, 0.24, 0.5], [0.05, 3.0, 0.2, 0.2], [-2.95, 0.55, 0.18, 0.9], [2.95, 0.3, 0.17, 0.1]] as const) for (let i = 0; i < 4; i++) k.bei(lage(x, y, 0, 0, 0, dreh + i * R), () => stein([[0.02, 0.02], [g * 0.45, 0.03], [g * 1.5, 0], [0.03, g * 0.45]].map(([p, q]): P2 => [p!, q!]), '#f7e7a6', 0, [0.1, 0.35]));
    k.bei(lage(1.75, 2.45, 0), () => { for (let i = 0; i < 6; i++) { const a = R + 0.1 + (i / 6) * Math.PI, e = R + 0.02 + ((i + 1) / 6) * Math.PI - 0.06; stein([ort(0.5, a), ort(0.5, e), [Math.cos(e) * 0.22 - 0.06, Math.sin(e) * 0.4], [Math.cos(a) * 0.22 - 0.06, Math.sin(a) * 0.4]], '#f0c04c', 0, [0.08, 0.25]); } });
    // Fühler: je vier Steinchen und eine Kugel.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) k.bei(lage(s * (0.62 + i * 0.13 + i * i * 0.03), 1.62 + i * 0.3, 0, 0, 0, -s * (0.35 + i * 0.12)), () => stein(kasten(0.2, 0.25), PFLAUME[i % 4]!));
      k.bei(lage(s * 1.44, 2.86, 0.001), () => { for (let i = 0; i < 5; i++) stein([[0, 0], ort(0.27, (i / 5) * 6.28 + 0.1), ort(0.29, ((i + 0.5) / 5) * 6.28), ort(0.27, ((i + 1) / 5) * 6.28 - 0.1)], i % 2 ? '#f0c04c' : '#e8a93a'); });
    }
    // Der Kopf: ein Kranz großer Splitter um eine Mitte aus kleineren.
    const um = (w: number): P2 => [Math.cos(w) * 1.95 * (1 - 0.08 * Math.max(0, -Math.sin(w))), 0.35 + Math.sin(w) * 1.5], n = 15;
    k.blatt(Array.from({ length: 30 }, (_, i) => um((i / 30) * 6.283)).map(([x, y]): P2 => [x * 1.03, 0.35 + (y - 0.35) * 1.04]), { farbe: FUGE });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + 0.02, e = ((i + 1) / n) * 6.283 - 0.02, in_ = (w: number, t: number): P2 => { const [x, y] = um(w); return [x * t, 0.35 + (y - 0.35) * t]; };
      stein([in_(a, 0.62), in_(a, 1), in_((a + e) / 2, 1), in_(e, 1), in_(e, 0.62)], PFLAUME[(i * 3) % 4]!, 0.002);
      stein([in_(a + 0.03, 0.08), in_(a + 0.02, 0.58), in_(e - 0.02, 0.58)], PFLAUME[(i * 5 + 1) % 4]!, 0.002);
    }
    for (const s of [-1, 1]) k.bei(lage(s * 0.78, 0.62, 0.004), () => {
      k.blatt(kreis(0.6, 20), { farbe: FUGE });
      for (let i = 0; i < 8; i++) stein([ort(0.3, (i / 8) * 6.283 + 0.05), ort(0.56, (i / 8) * 6.283 + 0.03), ort(0.57, ((i + 0.5) / 8) * 6.283), ort(0.56, ((i + 1) / 8) * 6.283 - 0.03), ort(0.3, ((i + 1) / 8) * 6.283 - 0.05)], i % 2 ? '#fbf7ec' : '#efe6d2', 0.002);
      k.blatt(kreis(0.28, 14), { farbe: '#231d33' }, [], 0.002); k.blatt(kreis(0.09, 8).map(([x, y]): P2 => [x + 0.09, y + 0.1]), { farbe: '#ffffff' }, [], 0.004);
    });
    // Es freut sich.
    for (let i = 0; i < 7; i++) { const w = Math.PI + 0.35 + (i / 6) * (Math.PI - 0.7), [x, y] = ort(0.62, w); k.bei(lage(x, y * 0.6 - 0.12, 0.004, 0, 0, w + R), () => stein(kasten(0.2, 0.13), '#f7e7a6')); }
    for (const s of [-1, 1]) k.bei(lage(s * 1.42, -0.12, 0.004), () => stein(kreis(0.2, 6), '#e58f9f'));
    // Vorn das Wasser: Schuppen in drei Reihen, unten vom Rahmen begrenzt.
    for (let j = 0; j < 4; j++) for (let i = -5; i <= 5; i++) {
      const x = i * 0.62 + (j % 2) * 0.31, y = -1.02 - j * 0.52, g = 0.36;
      if (Math.hypot(Math.abs(x) + g * 0.75, y - 0.1) > 3.42) continue;
      // Links und rechts gerade abgeschnitten: So stoßen die Schuppen einer Reihe aneinander, statt übereinander zu liegen.
      const schuppe = (r: number, halb: number): P2[] => kreis(r, 16).map(([p, q]): P2 => [Math.max(-halb, Math.min(halb, p)), q]);
      k.bei(lage(x, y, 0.004 + j * 0.0035), () => { k.blatt(schuppe(g, 0.31), { farbe: FUGE }); stein(schuppe(g - 0.045, 0.288), WASSER[(i + j * 2 + 12) % 3]!, 0.0017); k.bogen(0, 0, g * 0.55, '#e9fbf7', 2.6, 0.5, 2.6, 5); });
    }
    // Die Ente.
    k.bei(lage(0.95, -1.05, 0.0182), () => {
      k.blatt([[-0.62, 0.12], [-0.45, -0.3], [0.35, -0.3], [0.62, 0.02], [0.4, 0.2], [0.42, 0.62], [0.2, 0.86], [-0.08, 0.8], [-0.18, 0.5], [-0.12, 0.2]].map(([x, y]): P2 => [x! * 1.08, y! * 1.08]), { farbe: FUGE });
      stein([[-0.6, 0.12], [-0.44, -0.28], [-0.05, -0.28], [-0.1, 0.18]], '#f7cf4a', 0.002); stein([[0, -0.28], [0.34, -0.28], [0.6, 0.02], [0.38, 0.18], [-0.05, 0.18]], '#f2bb35', 0.002);
      stein([[-0.1, 0.24], [0.38, 0.24], [0.4, 0.6], [0.2, 0.82], [-0.06, 0.77], [-0.16, 0.5]], '#f9da66', 0.002); stein([[0.42, 0.38], [0.74, 0.44], [0.43, 0.58]], '#e8743b', 0.002);
      k.blatt(kreis(0.06, 7).map(([x, y]): P2 => [x + 0.17, y + 0.58]), { farbe: '#231d33' }, [], 0.004);
    });
  });
  void z;
}
