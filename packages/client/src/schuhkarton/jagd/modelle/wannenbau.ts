/**
 * Die eingemauerte Wanne und alles, woran man an ihr hinaufkommt: Ranken, Badetuch, Vorhang und innen die Leiter aus Wattestäbchen. Dazu der Sims mit den Flaschen
 * und der Wasserhahn. Wasser, Schaum und was darin schwimmt, bewegt sich und steht in wannenleben.ts.
 *
 * Überall gilt: Woran man klettert, steht genau so weit vor wie im Kern (badmoebel.ts), und was wie eine Sprosse aussieht, ist auch eine.
 */
import { KACHELLOCH, WANNE } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { BADETUCH, BECKEN, HAHN, RANKEN, STAEBCHEN, TOEPFE, VORHANG } from '@brauweg/schuhkarton-kern/jagd/badmoebel';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { alsUmriss, kasten, kreis, rundeck, SCHNITT, SCHNITTKANTE, SOCKELFUELLUNG, type Abteil, type Haus, type Zufall } from './formen';

type P3 = readonly [number, number, number];
const W = WANNE, B = BECKEN, RAND = W.rand, R = Math.PI / 2;
const papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });
const EMAIL: Anstrich = { farbe: '#fdf8ec', muster: 'papier', linie: 1.3 }, FLIESE: Anstrich = { farbe: '#86cdd0', muster: 'bad' }, CHROM = papp('#bccbd0');
export const BLATTGRUEN = ['#5fa552', '#4c9148', '#7bbd5e'] as const;
const STIEL: Anstrich = { farbe: '#3f7a40', muster: 'stift', linie: 1.2 };

export function baueWanne(h: Haus, z: Zufall, ecken: number): void {
  const a = h.badezimmer;
  mauerwerk(a);
  ranken(a, z);
  badetuch(a);
  vorhang(a);
  leiter(a);
  hahn(a, ecken);
  flaschen(a, ecken);
}

// ---------------------------------------------------------------- Mauerwerk und Becken

function mauerwerk({ k, fest, boden }: Abteil): void {
  const breit = W.x1 - 4, l = W.x1 - KACHELLOCH.x, b = KACHELLOCH.b / 2;
  k.an(fest, () => {
    // Die Front, gelesen von rechts nach links; unten fehlt eine Kachel.
    k.bei(lage(W.x1, 0, W.z0, Math.PI), () => {
      k.blatt([[0, 0], [l - b, 0], [l - b, KACHELLOCH.h], [l + b, KACHELLOCH.h], [l + b, 0], [breit, 0], [breit, RAND - 0.3], [0, RAND - 0.3]], FLIESE);
      borte(k, 0, breit);
      k.bei(lage(breit / 2, RAND - 0.34, 0.03), () => k.brett(breit, 0.34, 0.06, EMAIL));
    });
    k.bei(lage(W.x1, 0, W.z1, R), () => {
      const t = W.z1 - W.z0;
      k.blatt([[0, 0], [t, 0], [t, RAND - 0.3], [0, RAND - 0.3]], FLIESE);
      borte(k, 0, t);
      k.bei(lage(t / 2, RAND - 0.34, 0.03), () => k.brett(t, 0.34, 0.06, EMAIL));
    });
    k.linie([W.x1, 0, W.z0], [W.x1, RAND, W.z0], 1.6);
    // Der Sims links ist gekachelt, daneben liegt der helle Rand der Wanne.
    k.bei(amBoden(0, RAND, 0), () => {
      k.blatt(alsUmriss({ x0: 4, x1: W.x0, z0: W.z0, z1: W.z1 }), { ...FLIESE, linie: 1.2 });
      const m: P2 = [(B.x0 + B.x1) / 2, -(B.z0 + B.z1) / 2], loch = rundeck(B.x1 - B.x0, B.z1 - B.z0, 0.6, 4).map(([x, y]): P2 => [x + m[0], y + m[1]]);
      k.blatt(alsUmriss({ x0: W.x0, x1: W.x1, z0: W.z0, z1: W.z1 }), EMAIL, [loch]);
      k.bei(lage(m[0], m[1], 0.004), () => k.zug(rundeck(B.x1 - B.x0 + 0.5, B.z1 - B.z0 + 0.5, 0.8, 4), '#d9cfb8', 3, 0, true));
    });
    // Innen läuft sie nach unten etwas zu.
    k.bei(lage((B.x0 + B.x1) / 2, 0, (B.z0 + B.z1) / 2), () => {
      k.polster(rundeck(B.x1 - B.x0, B.z1 - B.z0, 0.6, 4), [[1, RAND], [0.995, RAND - 0.14], [0.97, B.grund + 0.5], [0.93, B.grund + 0.06], [0, B.grund]], { farbe: '#e6f1ec', muster: 'papier', linie: 0 });
      // Unten der Stöpsel mit der Kette, an der das große Schiff liegt.
      k.bei(lage(-0.6, B.grund + 0.02, 0), () => { k.drehkoerper([[0.42, 0], [0.42, 0.1], [0.3, 0.16], [0, 0.16]], 12, papp('#5b6166')); for (let i = 0; i < 5; i++) k.bei(lage(0.12 * i, 0.24 + i * 0.2, 0, i * R), () => k.schlauch(Array.from({ length: 7 }, (_, j): P3 => [Math.cos(j) * 0.07, Math.sin(j) * 0.12, 0]), 0.025, 4, papp('#c9b46a', 0.8))); });
    });
    // Steht die Front einer Kamera im Weg, bleibt von ihr ein Sockel. Dieses Blatt füllt ihn unter dem Sims; unter der Wanne selbst liegt Tropfstadt (stadt/wannenloch.ts).
    k.bei(amBoden(0, SOCKELFUELLUNG, 0), () => k.blatt(alsUmriss({ x0: 4.05, x1: W.x0 + 0.05, z0: W.z0 + 0.1, z1: W.z1 - 0.05 }), SCHNITTKANTE));
  });
  k.an(boden, () => {
    k.bei(amBoden((4 + W.x1) / 2, 0.02, W.z0 - 0.8), () => k.fleck(FLECK.kante, breit / 2, 0.8, FARBE.loch, 0.32, 0.32));
    k.bei(amBoden(W.x1 + 0.7, 0.02, (W.z0 + W.z1) / 2, -R), () => k.fleck(FLECK.kante, (W.z1 - W.z0) / 2, 0.7, FARBE.loch, 0.28, 0.28));
  });
}
/** Ein Streifen aus Wellen und Punkten unter dem Rand. */
function borte(k: Bastler, von: number, bis: number): void {
  k.blatt([[von, 3.02], [bis, 3.02], [bis, 3.62], [von, 3.62]], { farbe: '#2f5f79', muster: 'stift', linie: 1.1 }, [], 0.006);
  const n = Math.round((bis - von) / 0.24);
  k.zug(Array.from({ length: n + 1 }, (_, i): P2 => { const x = von + ((bis - von) * i) / n; return [x, 3.32 + 0.13 * Math.sin((x - von) * 4.2)]; }), '#f4ead2', 7, 0.012);
  for (let x = von + 0.37; x < bis - 0.1; x += (2 * Math.PI) / 4.2) { k.bei(lage(x, 3.19, 0.012), () => k.blatt(kreis(0.07, 7), { farbe: '#f0a04b' })); k.bei(lage(x + Math.PI / 4.2, 3.46, 0.012), () => k.blatt(kreis(0.05, 6), { farbe: '#f3cf5c' })); }
}

// ---------------------------------------------------------------- Ranken

/** Ein Blatt an kurzem Stiel, waagerecht wie eine Stufe: vorn spitz, in der Mitte geknickt. Zeigt nach +z. */
export function rankenblatt(k: Bastler, g: number, farbe: string): void {
  const a: Anstrich = { farbe, muster: 'stift', linie: 1.1 }, umriss: P2[] = [[-0.12, 0], [0.12, 0], [0.42, 0.16], [0.5, 0.44], [0.3, 0.78], [0, 1.02], [-0.3, 0.78], [-0.5, 0.44], [-0.42, 0.16]].map(([x, y]): P2 => [x! * g, y! * g]);
  // `amBoden` zählt nach hinten, das Blatt soll nach vorn.
  k.bei(lage(0, 0, 0, 0, R + 0.12), () => {
    k.platte(umriss.map(([x, y]): P2 => [x, y]), 0.05, a, a, a);
    k.zug([[0, 0.04 * g], [0, 0.94 * g]], '#cfe6a8', 1.6, 0.006);
    for (const s of [-1, 1]) for (const y of [0.3, 0.55]) k.zug([[0, y * g], [s * 0.32 * g, (y + 0.16) * g]], '#cfe6a8', 1, 0.006);
  });
}
/**
 * Zwei verdrehte Stiele an einer Fläche hinauf, `hoch` lang, in der Breite von `b`. Vorne ist +z, gebaut wird davor. Alle knapp einen halben Meter ragt links oder rechts
 * ein Blatt heraus, auf das ein Fuß passt.
 */
function strang(k: Bastler, b: number, hoch: number, z: Zufall, frei = 0): void {
  const n = Math.max(4, Math.round(hoch / 0.4));
  for (const s of [-1, 1]) k.schlauch(Array.from({ length: n + 1 }, (_, i): P3 => { const y = (i / n) * hoch; return [s * 0.13 * Math.cos(y * 2.4) + 0.05 * Math.sin(y * 1.1), y, 0.12 + 0.05 * s * Math.sin(y * 2.4)]; }), 0.085, 5, STIEL);
  for (let i = 0; i * 0.44 + 0.3 < hoch - frei; i++) {
    const s = i % 2 ? 1 : -1, y = 0.3 + i * 0.44, g = 0.58 + z() * 0.14;
    k.bei(lage(s * b * 0.2, y, 0.12, s * (0.95 + z() * 0.25)), () => rankenblatt(k, g, BLATTGRUEN[Math.floor(z() * 3)]!));
    if (i % 3 === 1) k.bei(lage(-s * b * 0.14, y + 0.12, 0.16, -s * 0.5), () => rankenblatt(k, g * 0.6, BLATTGRUEN[2]));
    // Hier und da eine kleine Blüte.
    if (i % 4 === 2) k.bei(lage(s * 0.1, y + 0.2, 0.26), () => { for (let j = 0; j < 5; j++) k.bei(lage(0, 0, 0, 0, 0, (j / 5) * 2 * Math.PI), () => k.blatt([[-0.05, 0.03], [0.05, 0.03], [0.07, 0.14], [0, 0.19], [-0.07, 0.14]], { farbe: '#f6d7ef', linie: 0.8 })); k.blatt(kreis(0.045, 6), { farbe: FARBE.senf }, [], 0.012); });
  }
}
function ranken({ k, fest }: Abteil, z: Zufall): void {
  for (const r of RANKEN) {
    const topf = TOEPFE[r.topf]!, quer = r.aussen.b > r.aussen.t, a = r.aussen, i = r.innen;
    k.an(fest, () => {
      // Außen hinauf: links an der Front, rechts an der Seite.
      const wand: P3 = quer ? [a.x, 0, W.z0] : [W.x1, 0, a.z], dreh = quer ? Math.PI : R, innenwand: P3 = quer ? [i.x, B.grund, B.z0] : [B.x1, B.grund, i.z], innen = quer ? 0 : -R;
      // An der Seite wächst die Liane mit den großen Blättern (lianenleben.ts).
      if (quer) k.stueck(() => k.bei(lage(...wand, dreh), () => strang(k, a.b, RAND, z)));
      k.stueck(() => k.bei(lage(...innenwand, innen), () => strang(k, quer ? i.b : i.t, RAND - B.grund, z, 0.1)));
      // Oben liegt sie quer über dem Rand, unten kommt sie aus dem Topf.
      k.stueck(() => {
        const oben: P3[] = quer ? [[a.x, RAND - 0.1, W.z0 - 0.14], [a.x + 0.1, RAND + 0.1, W.z0 + 0.1], [(a.x + i.x) / 2, RAND + 0.1, W.z0 + 0.5], [i.x - 0.05, RAND + 0.1, B.z0 - 0.1], [i.x, RAND - 0.1, B.z0 + 0.12]]
          : [[W.x1 + 0.14, RAND - 0.1, a.z], [W.x1 - 0.1, RAND + 0.1, a.z + 0.05], [W.x1 - 0.5, RAND + 0.1, (a.z + i.z) / 2 - 0.1], [B.x1 + 0.1, RAND + 0.1, i.z], [B.x1 - 0.12, RAND - 0.1, i.z]];
        k.schlauch(oben, 0.09, 5, STIEL);
        for (const [t, s] of [[1, -1], [2, 1], [3, -1]] as const) { const p = oben[t]!; k.bei(lage(p[0], p[1] + 0.02, p[2], (quer ? 0 : R) + s * R), () => rankenblatt(k, 0.6, BLATTGRUEN[t % 3]!)); }
      });
      k.stueck(() => {
        const vom: P3 = [topf.x, topf.rand - 0.05, topf.z], zu: P3 = quer ? [a.x, 0.1, W.z0 - 0.2] : [W.x1 + 0.2, 0.1, a.z], d = Math.hypot(zu[0] - vom[0], zu[2] - vom[2]), rx = (zu[0] - vom[0]) / d, rz = (zu[2] - vom[2]) / d, rr = topf.b / 2;
        const weg: P3[] = [[vom[0] + rx * rr * 0.6, vom[1], vom[2] + rz * rr * 0.6], [vom[0] + rx * rr, vom[1] + 0.22, vom[2] + rz * rr], [vom[0] + rx * (rr + 0.24), vom[1] - 0.3, vom[2] + rz * (rr + 0.24)], [vom[0] + rx * (rr + 0.34), 0.2, vom[2] + rz * (rr + 0.34)], [(vom[0] + rx * rr + zu[0]) / 2, 0.09, (vom[2] + rz * rr + zu[2]) / 2 + (quer ? 0.1 : 0)], zu, [zu[0], 0.5, zu[2]]];
        // Zur Liane kriecht er an der Wanne entlang: Darüber wippt ihr unterstes Blatt fast bis auf den Boden.
        if (!quer) weg.splice(1, weg.length - 1, [23.3, topf.rand + 0.12, 58.95], [22.86, topf.rand - 0.35, 59.02], [22.62, 0.25, 59.15], [22.36, 0.08, 59.5], [22.24, 0.08, 60.3], [22.2, 0.12, a.z], [22.18, 0.5, a.z]);
        k.schlauch(weg, quer ? 0.1 : 0.075, 5, STIEL);
        for (const [t, s, g] of quer ? ([[2, 1, 0.55], [3, -1, 0.6], [4, 1, 0.62]] as const) : ([[2, 1, 0.42], [3, 0.4, 0.4]] as const)) { const p = weg[t]!; k.bei(lage(p[0], p[1] + 0.06, p[2], Math.atan2(rx, rz) + s * 1.3), () => rankenblatt(k, g, BLATTGRUEN[t % 3]!)); }
      });
    });
  }
}

// ---------------------------------------------------------------- Stoff

/**
 * Eine Bahn Stoff: `pfad` sagt, wie sie fällt (z und y, von einem Ende zum anderen), `x0` bis `x1` ist ihre Breite. Quer schlägt sie `falten` Wellen von `wurf` Tiefe.
 */
export function stoffbahn(k: Bastler, x0: number, x1: number, pfad: readonly P2[], a: Anstrich, { dick = 0.1, falten = 3, wurf = 0.05 }: { dick?: number; falten?: number; wurf?: number } = {}): void {
  const n = Math.max(6, falten * 5);
  k.haut(pfad.map(([pz, py], i) => {
    const [az, ay] = pfad[Math.max(0, i - 1)]!, [bz, by] = pfad[Math.min(pfad.length - 1, i + 1)]!, l = Math.hypot(bz - az, by - ay) || 1, nz = (by - ay) / l, ny = -(bz - az) / l;
    const reihe = (seite: number): P3[] => Array.from({ length: n + 1 }, (_, j): P3 => { const t = j / n, w = wurf * Math.sin(t * falten * 2 * Math.PI + i * 0.3) + seite * dick * 0.5; return [x0 + (x1 - x0) * t, py + ny * w, pz + nz * w]; });
    return [...reihe(1), ...reihe(-1).reverse()];
  }), a);
}
function badetuch({ k, fest }: Abteil): void {
  const { aussen: a, innen: i } = BADETUCH, x0 = a.x - a.b / 2, x1 = a.x + a.b / 2, vorn = W.z0 - 0.15, streif: Anstrich = { farbe: '#f4ead2', muster: 'stoff', gross: 2, linie: 1 };
  k.an(fest, () => k.stueck(() => {
    stoffbahn(k, x0, x1, [[vorn - 0.03, 0.12], [vorn, 1.2], [vorn + 0.02, 2.6], [vorn + 0.02, 3.9], [vorn + 0.12, RAND + 0.08], [W.z0 + 0.4, RAND + 0.07], [B.z0 - 0.12, RAND + 0.08], [B.z0 + 0.08, 3.95], [B.z0 + 0.1, 3.2], [B.z0 + 0.12, 2.5]], { farbe: '#e8743b', muster: 'stoff', gross: 2, linie: 1.3 }, { falten: 4, wurf: 0.045 });
    // Drei Streifen, oben und unten: Daran zählt man die Griffe.
    for (const y of [0.45, 0.8, 1.55, 2.3, 3.05, 3.7]) k.bei(lage(a.x, y, vorn - 0.115, Math.PI), () => k.blatt(kasten(a.b - 0.04, y < 1 ? 0.2 : 0.14), streif));
    for (let j = 0; j < 14; j++) k.linie([x0 + 0.07 + j * 0.128, 0.14, vorn - 0.03], [x0 + 0.05 + j * 0.13, 0.02, vorn - 0.05], 4, '#f4ead2');
  }));
  void i;
}
/** Der Duschvorhang ist zur Seite geschoben und hängt in vier dicken Falten bis fast auf den Boden. Zwischen ihnen ist Platz für einen. */
function vorhang({ k, fest, oben }: Abteil): void {
  const { falten: f, stange, halt } = VORHANG, x0 = halt.x - halt.b / 2 - 0.1, x1 = halt.x + halt.b / 2 + 0.1, vorn = f.z - f.t / 2, hinten = W.z0 - 0.06, tief = hinten - vorn, stoff: Anstrich = { farbe: '#f3b0a0', muster: 'stoff', gross: 3, linie: 1.4 }, saum: Anstrich = { farbe: '#c2604f', muster: 'stoff', gross: 3, linie: 1.2 };
  const ring = (y: number, eng: number): P3[] => {
    const n = 32, reihe = (s: number): P3[] => Array.from({ length: n + 1 }, (_, i): P3 => { const t = i / n, w = t * 4 * 2 * Math.PI; return [x0 + (x1 - x0) * t + 0.12 * Math.cos(w) * eng, y, vorn + tief * (0.5 - 0.5 * eng * Math.cos(w)) + s * 0.05]; });
    return [...reihe(1), ...reihe(-1).reverse()];
  };
  // Unten sieht ihn auch das Alien, darüber nur die Menschen.
  k.an(fest, () => k.stueck(() => { k.haut([ring(0.16, 1), ring(0.62, 0.98)], saum); k.haut([ring(0.62, 0.98), ring(SCHNITT, 0.97)], stoff); }));
  k.an(oben, () => {
    k.stueck(() => {
      k.haut([ring(SCHNITT, 0.97), ring(2.4, 0.95), ring(4.6, 0.92), ring(7.2, 0.8), ring(stange.y - 0.45, 0.62)], stoff);
      for (let i = 0; i < 5; i++) { const x = x0 + 0.1 + (i / 4) * (x1 - x0 - 0.2); k.bei(lage(x, stange.y, stange.z, R), () => k.schlauch(Array.from({ length: 9 }, (_, j): P3 => [Math.cos((j / 8) * 6.283) * 0.24, Math.sin((j / 8) * 6.283) * 0.24 - 0.1, 0]), 0.045, 4, papp(FARBE.senf, 1))); }
      // Kleine Enten im Stoff, eine über der anderen: Hier hinauf.
      for (const [i, y] of [1.5, 2.35, 3.2, 4.05].entries()) k.bei(lage(f.x + (i % 2 ? 0.35 : -0.25), y, vorn - 0.07, Math.PI), () => k.blatt([[-0.26, 0.05], [-0.18, -0.13], [0.15, -0.13], [0.26, 0.02], [0.16, 0.09], [0.17, 0.24], [0.08, 0.34], [-0.04, 0.3], [-0.07, 0.16], [-0.05, 0.08]], { farbe: '#f7cf4a', linie: 1.1 }));
    });
    // Die Stange, an der Wand mit einer Rosette.
    k.stueck(() => {
      k.schlauch([[stange.x0, stange.y, stange.z], [(stange.x0 + stange.x1) / 2, stange.y - 0.06, stange.z], [stange.x1, stange.y, stange.z]], 0.13, 8, CHROM);
      k.bei(lage(stange.x0, stange.y, stange.z, 0, 0, -R), () => k.drehkoerper([[0.42, 0], [0.42, 0.1], [0.2, 0.2], [0, 0.2]], 12, CHROM));
      k.bei(lage(stange.x1, stange.y, stange.z), () => k.kugel(0.24, 9, papp('#f0a04b')));
      // Am freien Ende trägt sie ein Stab bis auf die Wanne.
      k.schlauch([[stange.x1 - 0.2, stange.y, stange.z], [stange.x1 - 0.3, stange.y - 0.1, W.z0 + 0.3], [stange.x1 - 0.8, RAND, W.z0 + 0.5]], 0.09, 6, CHROM);
    });
  });
}

// ---------------------------------------------------------------- Leiter, Hahn und Flaschen

/** Zwei Wattestäbchen als Holme, neun kurze quer dazwischen, mit Faden festgebunden. */
function leiter({ k, fest }: Abteil): void {
  const x0 = STAEBCHEN.x - STAEBCHEN.b / 2 + 0.12, x1 = STAEBCHEN.x + STAEBCHEN.b / 2 - 0.12, z = B.z0 + 0.11, holz = papp('#9fd4e6', 1), watte: Anstrich = { farbe: '#ffffff', muster: 'flausch', linie: 1 };
  k.an(fest, () => k.stueck(() => {
    for (const x of [x0, x1]) { k.schlauch([[x, B.grund + 0.1, z + 0.1], [x, RAND + 0.45, z - 0.02]], 0.06, 6, holz); for (const y of [B.grund + 0.2, RAND + 0.5]) k.bei(lage(x, y, z + (y > RAND ? -0.02 : 0.1)), () => k.kugel(0.13, 8, watte, 0.22)); }
    for (let i = 0; i < 6; i++) { const y = B.grund + 0.42 + i * 0.34; k.schlauch([[x0 - 0.12, y, z + 0.12], [x1 + 0.12, y, z + 0.12]], 0.045, 5, i % 2 ? papp('#f6b6c8', 1) : holz); for (const s of [x0 - 0.14, x1 + 0.14]) k.bei(lage(s, y, z + 0.12), () => k.kugel(0.08, 6, watte)); }
  }));
}
function hahn({ k, fest, boden }: Abteil, ecken: number): void {
  const { x, z, strahl } = HAHN;
  k.an(fest, () => k.stueck(() => {
    k.bei(lage(x, RAND, z), () => {
      k.drehkoerper([[0.5, 0], [0.5, 0.12], [0.4, 0.2], [0.36, 0.9], [0.42, 1.0], [0.34, 1.2], [0, 1.24]], ecken, CHROM);
      // Der Hals: im Bogen über das Wasser. Aus der Öffnung vorn kommt es heraus.
      const w = strahl.x - x;
      k.schlauch([[0, 1.1, 0], [0.04, 1.62, 0], [w * 0.4, 1.98, 0], [w * 0.8, 1.86, 0], [w, 1.45, 0], [w, 1.12, 0]], (t) => 0.27 - t * 0.05, ecken > 10 ? 9 : 7, CHROM);
      k.bei(lage(w, 1.02, 0), () => k.drehkoerper([[0.27, 0], [0.3, 0.05], [0.3, 0.2], [0.22, 0.26]], ecken, papp('#e9bb3c')));
      k.zug([[0.24, 1.6], [w * 0.4, 1.86]], '#ffffff', 4, 0.26);
    });
  }));
  // Von oben zeigt ein Pfeil im Kreis, wo man dreht.
  void boden;
}
/** Shampoo und Badezusatz, für den Menschen Türme mit einem Gesicht. */
function flaschen({ k, oben }: Abteil, ecken: number): void {
  k.an(oben, () => {
    k.bei(lage(5, RAND, 63.1), () => k.stueck(() => {
      k.drehkoerper([[0, 0], [0.6, 0], [0.65, 0.1], [0.65, 1.7], [0.5, 1.95], [0.24, 2.05], [0.24, 2.18]], ecken, papp('#7d6bb0', 1.4));
      k.bei(lage(0, 2.12, 0), () => k.drehkoerper([[0.32, 0], [0.32, 0.48], [0, 0.48]], ecken, papp('#f0c04c')));
      k.bei(lage(0.3, 0.95, -0.6, Math.PI - 0.45), () => { k.blatt(rundeck(0.8, 1.0, 0.2), { farbe: '#fbf7ec', linie: 1.2 }); k.blatt(kreis(0.26, 12), { farbe: '#a65c80', linie: 1.1 }, [], 0.006); for (const s of [-1, 1]) { k.blatt(kreis(0.08, 8).map(([p, q]): P2 => [p + s * 0.1, q + 0.05]), { farbe: '#ffffff' }, [], 0.01); k.blatt(kreis(0.035, 6).map(([p, q]): P2 => [p + s * 0.1, q + 0.05]), { farbe: FARBE.tinte }, [], 0.014); } });
    }));
    k.bei(lage(5, RAND, 58.6), () => k.stueck(() => {
      k.drehkoerper([[0, 0], [0.5, 0], [0.55, 0.3], [0.44, 0.85], [0.55, 1.3], [0.3, 1.5]], ecken, papp('#8fd0a8', 1.4));
      k.bei(lage(0, 1.48, 0), () => { k.kugel(0.28, 9, papp('#e58f9f')); k.bei(lage(0, 0.36, 0), () => k.kugel(0.1, 6, papp('#f0c04c'))); });
      for (const [p, q, g] of [[0.1, 0.4, 0.1], [-0.12, 0.62, 0.07], [0.16, 1.1, 0.08]] as const) k.bei(lage(p, q, -0.56, Math.PI), () => k.blatt(kreis(g, 9), { farbe: '#fbf7ec', linie: 1 }));
    }));
  });
}
