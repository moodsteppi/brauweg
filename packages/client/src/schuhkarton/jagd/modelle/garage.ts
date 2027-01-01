/**
 * Die Garage rechts neben der Küche, gebaut in ihrem Bauplan (garagenlage.ts): Norden heißt hier überall die Seite der Küche, Osten die mit dem Rolltor. Betonboden, Fassade und Wandschmuck, und was sich darin rührt. Das Raumschiff in der Mitte steht in raumschiff.ts, das Gerät, an dem man
 * hinunterrutscht, in antriebsspule.ts, die Möbel in garagenmoebel.ts, Tor, Klappe, Bretterloch und Geheimluke in garagenwege.ts, der Motor in sabotage/motor.ts.
 */
import { Matrix4, type Bone } from 'three';

import { GARAGENMOEBEL as MOEBEL, INNEN, RAUMSCHIFF_MASS as RAUMSCHIFF } from '@brauweg/schuhkarton-kern/jagd/arena';
import { ROLLTOR_MASS as ROLLTOR } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { GARAGE_MASS as GARAGE, GARAGENLAGE } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { AUSSENWAND, GARAGENTIEFE } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, FLECK, klemme, lage, mische, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { baueSpule, Spulenleben } from './antriebsspule';
import { Eckspinnen } from './eckspinnen';
import { Gummimaennchen } from './gummimaennchen';
import { alsUmriss, HOLZ, kasten, kreis, SCHNITT, SCHNITTKANTE, SOCKELFUELLUNG, type Haus, type Zufall } from './formen';
import { AUS_DEM_PLAN, gaesteImPlan, HAUSKANTE, KUECHENWAND as INNENKANTE } from './garagenlage';
import { BLITZ, GLASREGAL, GEWITTER, ROBOTER, STRUDEL, WESEN } from './garagenmoebel';
import { BRETTERLOCH, RUTSCHKLAPPE } from './garagenwege';
import { baueRaumschiff } from './raumschiff';
import { Wandgruen } from './steingruen';
import { spruehdose, spruehe } from './steinspinne';
import { baueSteine } from './steinwand';
import { garagenspuren } from './wandspuren';
import { fassade, feld, GARAGENOEFFNUNGEN, vonDrueben } from './zimmer';

const R = Math.PI / 2, G = GARAGE, D = AUSSENWAND, S = RAUMSCHIFF, SUED = G.z1 + D;
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const BETON = ['#a7a2b0', '#9f9aa9', '#aeaab6'] as const, GELB = '#e9bb3c', STAHL = papp('#a9b3bd'), TIEF = papp('#6d6780');
const NEON = '#7df0d2';

export function baueGarage(h: Haus, z: Zufall, ecken: number): void {
  huelle(h, ecken > 10);
  boden(h, z);
  baueRaumschiff(h, ecken);
  baueSpule(h);
  schmuck(h, ecken);
  garagenspuren(h);
  // Unter der gesprühten Spinne, zwischen Pult und Regal.
  h.garage.k.an(h.garage.fest, () => h.garage.k.bei(lage(50.55, 0, 63.45, 0.5), () => h.garage.k.stueck(() => spruehdose(h.garage.k))));
}

// ---------------------------------------------------------------- Hülle und Boden

function huelle(h: Haus, fein: boolean): void {
  // Für das Alien ist die Garage eine Grube: Außen hören ihre Mauern auf Höhe der Wiese auf, sonst verdeckten sie ihm den tiefen Boden dahinter.
  const a = { ...h.garten, fest: h.garten.oben };
  h.garten.k.bei(AUS_DEM_PLAN, () => {
    fassade(a, lage(G.x0 - D, 0, HAUSKANTE, -R), SUED - HAUSKANTE);
    fassade(a, lage(G.x0 - D, 0, SUED), G.x1 - G.x0 + 2 * D);
    // Im Osten ist das große Rolltor (rolltor.ts). Draußen zählt die Höhe von der Wiese an.
    fassade(a, lage(G.x1 + D, 0, SUED, R), SUED - HAUSKANTE, [{ a: SUED - ROLLTOR.z1, b: SUED - ROLLTOR.z0, unten: 0, oben: ROLLTOR.oben - GARAGENTIEFE, art: 'rolltor' }]);
    // Ein Stück ragt sie über die Ecke der Küche hinaus: Dort hat auch ihre Seite zum Haus hin eine Außenwand.
    const ecke = GARAGENLAGE.z - INNEN.z1 - D;
    fassade(a, lage(ecke, 0, HAUSKANTE, Math.PI), ecke - G.x0 + D);
    fassadenschmuck(h);
    kueche(h);
  });
  raender(h, fein);
  oeffnungen(h);
}
/** Hier langt das Alien hinüber: auf der Schnittkante der Mauer zur Küche ein farbiger Streifen, Pfeile in beide Richtungen. */
function kueche(h: Haus): void {
  const { k, krone } = h.garten, tor = GARAGENOEFFNUNGEN[0]!, breit = tor.bis - tor.von, m = (G.z0 + INNENKANTE) / 2;
  k.an(krone, () => {
    k.bei(amBoden(0, SCHNITT, 0), () => k.blatt(alsUmriss({ x0: G.x0 - D, x1: G.x1 + D, z0: HAUSKANTE, z1: G.z0 }), SCHNITTKANTE));
    k.bei(amBoden((tor.von + tor.bis) / 2, SCHNITT + 0.02, m), () => {
      k.blatt(kasten(breit, G.z0 - INNENKANTE), { farbe: FARBE.laub, muster: 'stift', linie: 1.4 });
      for (let i = 0; i < 4; i++) { const w = (i - 1.5) * 1.4, s = i % 2 ? 1 : -1; k.zug([[w - 0.34, -s * 0.18], [w, s * 0.22], [w + 0.34, -s * 0.18]], FARBE.creme, 6, 0.008); }
    });
    // Von oben sähe man das Loch in der Mauer sonst nicht. Gestrichelt wie die Mauselöcher.
    k.bei(amBoden(BRETTERLOCH.x, SCHNITT + 0.02, m), () => { for (const s of [-1, 1]) for (const y of [-0.42, 0, 0.42]) k.zug([[s * 0.55, y - 0.13], [s * 0.55, y + 0.13]], FARBE.tinte, 3.4, 0); });
  });
}

/**
 * Was zwischen Wand und Fassade liegt, dort, wo die Wand abgeschnitten oder der Kamera aus dem Weg ist. Drinnen ist der Boden tiefer als draußen, also ist es rundum eine
 * Böschung: für das Alien vom Schnitt hinauf zur Wiese, und unter der weggeblendeten Wand (siehe SOCKELFUELLUNG) von der Fußleiste hinauf zum Boden daneben.
 */
function raender(h: Haus, fein: boolean): void {
  const { k, fest, krone } = h.garage, b = G.x1 - G.x0, t = G.z1 - G.z0;
  /** Innen vor der Wand stehend: von `x0` bis `x1`, unten auf Höhe `u`, hinten auf Höhe `o`; `l` und `r`: So viel länger ist die hintere Kante links und rechts. */
  const schraege = (x0: number, x1: number, u: number, o: number, l = 0, r = 0): void => {
    const hoch = Math.hypot(o - u, D);
    k.bei(lage(0, u, 0, 0, -Math.atan2(D, o - u)), () => k.blatt([[x0, 0], [x1, 0], [x1 + r, hoch], [x0 - l, hoch]], SCHNITTKANTE));
  };
  for (const [m, von, bis, l, r] of [[lage(G.x0, 0, G.z1, R), 0, t, D, 0], [lage(G.x1, 0, G.z1, Math.PI), 0, b, D, D], [lage(G.x1, 0, G.z0, -R), 0, t, 0, D]] as const) k.bei(m, () => {
    k.an(krone, () => schraege(von, bis, SCHNITT, GARAGENTIEFE + 0.02, l, r));
    k.an(fest, () => schraege(von, bis, SOCKELFUELLUNG, GARAGENTIEFE - 0.02, l, r));
  });
  const loch = BRETTERLOCH.breite / 2 + 0.02, stein: Anstrich = { muster: 'garage', farbe: '#a59eb6' }, oben = GARAGENTIEFE + SCHNITT, tor = GARAGENOEFFNUNGEN[0]!;
  k.bei(lage(G.x0, 0, G.z0), () => {
    // Zur Küche hin reicht die Mauer für das Alien bis an deren Schnitt: Von vorn sieht es dort ein Stück mehr Wand.
    const x = BRETTERLOCH.x - G.x0;
    baueSteine(h.garage, 'nord', 'krone', b, oben, [{ a: x - loch, b: x + loch, unten: 0, oben: BRETTERLOCH.hoch + 0.02 }], fein, (plan) => spruehe(k, 'nord', plan, fein));
    // Neben den Ecken liegt statt der anderen Wände nur die Böschung: Dort macht ein glattes Stück die Seite zu.
    k.an(krone, () => { for (const [x0, x1] of [[-D, -0.2], [b + 0.2, b + D]] as const) k.blatt([[x0, SCHNITT], [x1, SCHNITT], [x1, oben], [x0, oben]], stein); });
    k.an(fest, () => {
      const boden = GARAGENTIEFE + SOCKELFUELLUNG;
      schraege(0, x - loch, SOCKELFUELLUNG, boden); schraege(x + loch, tor.von - G.x0, SOCKELFUELLUNG, boden); schraege(tor.bis - G.x0, b, SOCKELFUELLUNG, boden);
      // Hinter der Tür liegt das Podest gleich hoch.
      k.bei(amBoden((tor.von + tor.bis) / 2 - G.x0, boden, -D / 2), () => k.blatt(kasten(tor.bis - tor.von, D), SCHNITTKANTE));
    });
  });
}

/** Die Laibungen gehen durch beide Mauern, gebaut in den Maßen der Garage. Tür und Klappe liegen auf Höhe der Küche; das Bretterloch fällt in der Mauer hinunter bis auf den Boden der Garage. */
function oeffnungen(h: Haus): void {
  const { k, fest, wand, oben } = h.garage, dick = G.z0 - INNENKANTE, m = (G.z0 + INNENKANTE) / 2;
  for (const o of GARAGENOEFFNUNGEN.filter((e) => e.unten > 0).map(vonDrueben)) {
    const farbe: Anstrich = { farbe: '#8d86a0', muster: 'pappe', linie: 1.1 }, b = o.bis - o.von, x = (o.von + o.bis) / 2;
    for (const [an, zz, dreh] of [[o.von, G.z0, R], [o.bis, INNENKANTE, -R]] as const) k.bei(lage(an, 0, zz, dreh), () => feld(h.garage, 0, dick, o.unten, o.oben, farbe));
    k.an(wand, () => {
      k.bei(lage(x, o.oben, m, 0, R), () => k.blatt(kasten(b, dick), farbe));
      if (o.unten < SCHNITT + GARAGENTIEFE + 0.01) k.bei(amBoden(x, o.unten - 0.004, m), () => k.blatt(kasten(b, dick), farbe));
    });
  }
  // Unter der Klappe geht es gleich abwärts: innen eine schiefe Blende, zur Küche hin ein Brett davor.
  k.an(oben, () => {
    const { x, breite: b } = RUTSCHKLAPPE, unten = RUTSCHKLAPPE.unten + GARAGENTIEFE, rinne = RUTSCHKLAPPE.rinne + GARAGENTIEFE, fall = 0.24, lang = Math.hypot(fall, dick);
    k.bei(lage(x, unten, INNENKANTE, 0, -R + Math.atan2(fall, dick)), () => k.blatt([[-b / 2, -lang], [b / 2, -lang], [b / 2, 0], [-b / 2, 0]], papp(FARBE.terrakotta, 1)));
    // Einen Hauch hinter der Tapete der Küche: In derselben Ebene flackerten die beiden.
    k.bei(lage(x, rinne, INNENKANTE + 0.01, Math.PI), () => k.blatt([[-b / 2, 0], [b / 2, 0], [b / 2, unten - rinne], [-b / 2, unten - rinne]], { ...HOLZ, linie: 1 }));
  });
  // Um das ausgebrochene Loch verriete ein Strich, dass dahinter ein Kasten steckt.
  const { x, breite: b, hoch } = BRETTERLOCH, erde: Anstrich = { farbe: '#8d86a0', muster: 'pappe', linie: 0 }, T = GARAGENTIEFE, lang = Math.hypot(T, dick), deckel = T + SCHNITT, bis = ((deckel - hoch) / T) * dick;
  // Höher als die Mauer des Alien darf davon für es nichts stehen: Der Rest hängt an der hohen Wand. Von der Garage aus gemessen, die andere Seite gespiegelt.
  const unten: readonly P2[] = [[0, 0], [dick, T], [dick, deckel], [bis, deckel], [0, hoch]], rest: readonly P2[] = [[bis, deckel], [dick, deckel], [dick, T + hoch]];
  for (const [an, zz, dreh, s] of [[x - b / 2, G.z0, R, 1], [x + b / 2, G.z0, -R, -1]] as const) k.bei(lage(an, 0, zz, dreh), () => {
    const l = (p: readonly P2[]): P2[] => { const q = p.map(([u, v]): P2 => [u * s, v]); return s > 0 ? q : q.reverse(); };
    k.an(fest, () => k.blatt(l(unten), erde)); k.an(wand, () => k.blatt(l(rest), erde));
  });
  k.an(wand, () => k.bei(lage(x, hoch + T / 2, m, 0, R + Math.atan2(T, dick)), () => k.blatt(kasten(b, lang), erde)));
  // Getretene Erde, in die jemand Stufen gescharrt hat.
  k.an(fest, () => k.bei(lage(x, T / 2, m, 0, -Math.atan2(dick, T)), () => {
    k.blatt(kasten(b, lang), { farbe: '#a58a72', muster: 'pappe', linie: 0 });
    for (let i = 1; i < 5; i++) k.zug([[-0.6, -lang / 2 + (i * lang) / 5 + 0.05 * (i % 2)], [-0.1, -lang / 2 + (i * lang) / 5 - 0.04], [0.62, -lang / 2 + (i * lang) / 5 + 0.03]], '#7d6452', 4, 0.008);
  }));
}

/** Von außen, für alle, die beim Zuschauen ums Haus fliegen: zwei Bullaugen, eine Untertasse aus der Sprühdose, ein Lüfter und eine Schüssel, die nach oben horcht. */
function fassadenschmuck(h: Haus): void {
  const { k, wand } = h.garten, sued = (x: number, y: number, bau: () => void): void => k.an(wand, () => k.bei(lage(x, y, SUED + 0.02), () => k.stueck(bau)));
  for (const x of [39.6, 60.4]) sued(x, 6.6, () => {
    k.blatt(kreis(1.05, 22), { farbe: '#3b3a52', linie: 1.3, licht: [0.1, 0.2] });
    k.bei(lage(0, 0, 0.006), () => { k.blatt(kreis(0.98, 20).map(([a, b]): P2 => [a, Math.min(b, a * 0.35 - 0.1)]), { farbe: '#a9cf8f', licht: [0.3, 0.8] }); k.zug([[-0.6, 0.36], [-0.3, 0.66]], FARBE.creme, 6, 0.006); });
    k.bei(lage(0, 0, 0.12), () => k.platte(kreis(1.32, 22), 0.12, STAHL, STAHL, STAHL, [kreis(1.0, 22)]));
    for (let i = 0; i < 6; i++) k.bei(lage(Math.cos(i * 1.047) * 1.16, Math.sin(i * 1.047) * 1.16, 0.128), () => k.blatt(kreis(0.07, 6), { farbe: '#6d6780' }));
  });
  sued(50, 6.7, () => {
    const spray: Anstrich = { farbe: '#6fae6c', muster: 'stift', linie: 0 }, hell: Anstrich = { farbe: '#cfe7a0', muster: 'stift', linie: 0 };
    k.blatt(kreis(1, 20).map(([a, b]): P2 => [a * 1.75, 0.35 + Math.max(0, b) * 1.7]), hell);
    k.blatt(kreis(1, 30).map(([a, b]): P2 => [a * 3.5, b * 0.82]), spray, [], 0.004);
    for (const x of [-2.1, 0, 2.1]) k.blatt(kreis(0.26, 12).map(([a, b]): P2 => [a + x, b - 0.05]), hell, [], 0.008);
    // Die Farbe ist verlaufen.
    for (const [x, l] of [[-2.4, 0.9], [-0.7, 0.6], [1.4, 1.3], [2.7, 0.6]] as const) k.blatt([[x - 0.09, -0.4], [x - 0.09, -0.62 - l], [x, -0.72 - l], [x + 0.09, -0.62 - l], [x + 0.09, -0.4]], spray, [], 0.002);
  });
  sued(45.6, 3.3, () => { k.brett(2.2, 1.2, 0.1, papp('#a9b3bd', 1.3)); for (let i = 0; i < 4; i++) k.bei(lage(0, 0.24 + i * 0.24, 0.08), () => k.blatt(kasten(1.8, 0.1), { farbe: '#4b4458' })); });
  k.an(wand, () => k.bei(lage(G.x0 - D, 8.8, 60.6, -R), () => k.stueck(() => {
    k.schlauch([[0, -0.6, 0], [0, -0.2, 0.5], [0, 0.5, 0.7]], 0.12, 6, TIEF);
    k.bei(lage(0, 0.6, 0.7, 0.35, 0.9), () => { k.drehkoerper([[0.2, 0], [0.9, 0.16], [1.45, 0.5], [1.4, 0.54], [0.86, 0.24], [0, 0.1]], 18, papp('#d8d3e2', 1.4)); k.schlauch([[0, 0.1, 0], [0, 1.1, 0]], 0.05, 5, STAHL); k.bei(lage(0, 1.1, 0), () => k.kugel(0.14, 7, papp('#d9583f', 1.1))); });
  })));
}

const ringstueck = (r0: number, r1: number, von: number, bis: number, n: number): P2[] => [...Array.from({ length: n + 1 }, (_, i): P2 => { const w = mische(von, bis, i / n); return [Math.cos(w) * r1, Math.sin(w) * r1]; }), ...Array.from({ length: n + 1 }, (_, i): P2 => { const w = mische(bis, von, i / n); return [Math.cos(w) * r0, Math.sin(w) * r0]; })];

function boden(h: Haus, z: Zufall): void {
  const { k, boden: b } = h.garage, n = 7, m = 6, bb = (G.x1 - G.x0) / n, t = (G.z1 - G.z0) / m, fuge = 0.045;
  k.an(b, () => {
    k.bei(amBoden(0, 0, 0), () => {
      k.blatt(alsUmriss(G), { farbe: '#5f5a6c' }, [], -0.03);
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.blatt(alsUmriss({ x0: G.x0 + i * bb + fuge, x1: G.x0 + (i + 1) * bb - fuge, z0: G.z0 + j * t + fuge, z1: G.z0 + (j + 1) * t - fuge }), { farbe: BETON[Math.floor(z() * 3)]!, muster: 'papier', gross: 2.4, linie: 0.9, linienfarbe: '#77718a' });
      // Risse, die niemand flickt.
      for (const [x, zz, w] of [[44.6, 49.6, 0.4], [60.6, 60.2, 2.2], [40.2, 62.6, -0.5], [58.6, 50.0, 1.2]] as const) k.bei(lage(x, -zz, 0, 0, 0, w), () => { k.zug([[-1.1, 0.1], [-0.6, -0.08], [-0.2, 0.12], [0.3, -0.04], [0.9, 0.14]], '#6d6780', 2.6); k.zug([[-0.2, 0.12], [0.05, 0.5], [0, 0.8]], '#6d6780', 2); });
    });
    // Ölflecken: dunkel, mit einem bunten Rand.
    for (const [x, zz, g] of [[58.9, 54.2, 1.1], [44.4, 61.9, 0.8], [53.9, 50.2, 0.65]] as const) k.bei(amBoden(x, 0.012, zz, z() * 6), () => {
      const p = Array.from({ length: 16 }, (_, i): P2 => { const w = (i / 16) * 2 * Math.PI, r = g * (0.86 + 0.14 * Math.sin(w * 3 + g * 9)); return [Math.cos(w) * r, Math.sin(w) * r * 0.74]; });
      k.blatt(p, { farbe: '#4d4759' }); k.zug(p.map(([u, v]): P2 => [u * 0.82, v * 0.82]), '#7a6fae', 3, 0.006, true); k.bogen(0, 0, g * 0.45, '#5fb3a4', 3, 0.6, 2.7, 8);
    });
    // Der Landeplatz.
    k.bei(amBoden(S.x, 0.016, S.z), () => {
      for (let i = 0; i < 20; i++) k.blatt(ringstueck(6.02, 6.36, (i / 20) * 2 * Math.PI, ((i + 0.6) / 20) * 2 * Math.PI, 3), { farbe: GELB, muster: 'stift' });
      k.bei(lage(0, 0, 0.006), () => { k.fleck(FLECK.rund, 6.4, 6.4, '#2a2438', 0.34, 0.34); k.fleck(FLECK.schein, 7.4, 7.4, '#8f7bff', 0.05, 0.3); });
    });
  });
}

// ---------------------------------------------------------------- Wandschmuck

function schmuck(h: Haus, ecken: number): void {
  const { k, oben } = h.garage, an = (x: number, y: number, z: number, dreh: number, bau: () => void): void => k.an(oben, () => k.bei(lage(x, y, z, dreh), () => k.stueck(bau)));
  // Nordwand: der Bauplan. Zwei Ecken lösen sich. Er hängt höher als das Brett mit dem Farbeimer (farbeimer.ts) und neben dessen Winde.
  an(50.3, 8.75, G.z0 + 0.03, 0, () => {
    k.blatt([[-2.3, -1.7], [2.2, -1.78], [2.34, 1.5], [2.0, 1.8], [-2.36, 1.74]], { farbe: '#3f6f9c', muster: 'papier', linie: 1.4 });
    k.zug(kreis(1, 26).map(([x, y]): P2 => [x * 1.7, y * 0.36 - 0.1]), '#dfeefa', 4, 0.01, true); k.zug(kreis(1, 20).filter(([, y]) => y >= -0.01).map(([x, y]): P2 => [x * 0.8, y * 0.9 + 0.2]), '#dfeefa', 4, 0.01);
    for (const [a, b, c, d] of [[-1.7, -0.9, 1.7, -0.9], [-1.7, -1.02, -1.7, -0.78], [1.7, -1.02, 1.7, -0.78], [0, -0.5, 0.9, -1.3], [0.9, -1.3, 1.9, -1.3], [-1.9, 1.3, -0.9, 1.3], [-1.9, 1.05, -1.2, 1.05]] as const) k.zug([[a, b], [c, d]], '#dfeefa', 2.6, 0.01);
    k.zug([[-2.0, -1.4], [-1.5, -1.16], [-1.8, -1.12]], '#ffd98a', 4, 0.012);
    k.streifen(-2.2, 1.6, 1, 0.34, 0.7); k.streifen(2.1, -1.6, 1, 0.34, 0.8);
  });
  // Über dem Regal leuchtet ein Planet aus Neonröhren.
  an(45.4, 8.4, G.z0 + 0.12, 0, () => {
    k.fleck(FLECK.schein, 2.8, 2.1, '#ff9ed2', 0.1, 0.4);
    k.zug(kreis(0.85, 22), '#ff9ed2', 13, 0.02, true); k.zug(kreis(1, 28).map(([x, y]): P2 => [x * 1.7, y * 0.38 + x * 0.5]).filter(([x, y]) => y < x * 0.294 + 0.05 || Math.abs(x) > 0.9), NEON, 11, 0.03);
    for (const [x, y] of [[-1.7, 0.9], [1.6, -1.1], [-1.2, -1.2]] as const) { k.zug([[x - 0.16, y], [x + 0.16, y]], '#ffe9a8', 8, 0.02); k.zug([[x, y - 0.16], [x, y + 0.16]], '#ffe9a8', 8, 0.02); }
  });
  // Ostwand über der Werkbank, neben dem Rolltor: die Lochwand mit Werkzeug, daneben die Umrisse von allem, was fehlt.
  an(G.x1 - 0.02, 7.2, 58.5, -R, () => {
    k.bei(lage(0, -1.7, 0.08), () => k.brett(7, 3.4, 0.16, { ...HOLZ, farbe: '#c9a878', linie: 1.5 }));
    k.bei(lage(0, 0, 0.165), () => {
      for (let i = 0; i < 11; i++) for (let j = 0; j < 5; j++) k.blatt(kasten(0.07, 0.07).map(([x, y]): P2 => [x + (i - 5) * 0.62, y + (j - 2) * 0.62]), { farbe: '#7a5f3e' });
      const stiel = (x: number, y: number, w: number, kopf: () => void, farbe: string): void => k.bei(lage(x, y, 0.02, 0, 0, w), () => { k.bei(lage(0, 0, 0.08), () => k.platte(kasten(0.24, 1.9), 0.14, papp(farbe, 1.3), papp(farbe), papp(farbe))); k.bei(lage(0, 0.95, 0.09), kopf); });
      stiel(-2.7, 0, 0.12, () => k.platte([[-0.62, -0.2], [0.5, -0.2], [0.62, 0.1], [0.5, 0.28], [-0.62, 0.28]], 0.2, STAHL, STAHL, STAHL), FARBE.holz);
      stiel(-1.3, -0.1, -0.08, () => k.platte([[-0.3, -0.1], [-0.12, -0.1], [-0.12, 0.2], [0.12, 0.2], [0.12, -0.1], [0.3, -0.1], [0.42, 0.3], [0.2, 0.62], [-0.2, 0.62], [-0.42, 0.3]], 0.16, STAHL, STAHL, STAHL), '#a9b3bd');
      stiel(0.2, 0, 0.05, () => k.platte(kasten(0.14, 1.0), 0.1, STAHL, STAHL, STAHL), '#d9583f');
      // Ein Strahler mit drei Ringen; den gibt es in keinem Baumarkt.
      k.bei(lage(1.9, 0.3, 0.1), () => { k.platte([[-0.7, -0.24], [0.7, -0.24], [0.7, 0.24], [-0.7, 0.24]], 0.2, papp('#77708d', 1.4), STAHL, STAHL); k.platte([[-0.62, -1.0], [-0.24, -1.0], [-0.16, -0.24], [-0.6, -0.24]], 0.2, papp('#4b4458', 1.3), STAHL, STAHL); for (let i = 0; i < 3; i++) k.bei(lage(0.86 + i * 0.22, 0, 0.02), () => k.blatt(kasten(0.1, 0.66 - i * 0.14), { farbe: NEON, linie: 1, licht: [0.4, 0.95] })); });
      k.zug([[1.2, -1.3], [2.6, -1.3], [2.6, -1.05], [1.2, -1.05]], FARBE.creme, 3, 0.02, true); k.zug([[2.9, 0.9], [3.1, 1.2], [3.2, 0.7]], FARBE.creme, 3, 0.02);
    });
  });
  // Südwand: das Schwebebrett und ein Wimpel.
  an(55.6, 7.2, G.z1 - 0.14, Math.PI, () => {
    k.platte(Array.from({ length: 24 }, (_, i): P2 => { const w = (i / 24) * 2 * Math.PI, c = Math.cos(w), s = Math.sin(w); return [Math.sign(c) * Math.abs(c) ** 0.6 * 2.7, Math.sign(s) * Math.abs(s) ** 0.8 * 0.72]; }), 0.16, papp('#ff9ed2', 1.6), papp('#a5447a'), papp('#a5447a'));
    k.bei(lage(0, 0, 0.01), () => { for (const x of [-1.5, -0.5, 0.5]) k.blatt([[x, -0.5], [x + 0.4, -0.5], [x + 0.9, 0.5], [x + 0.5, 0.5]], { farbe: NEON, muster: 'stift', linie: 1 }); });
    for (const x of [-1.6, 1.6]) k.bei(lage(x, -0.9, 0.05), () => k.quader(0.3, 0.3, 0.4, TIEF));
  });
  an(45.4, 8.8, G.z1 - 0.04, Math.PI, () => { k.blatt([[-2.6, 0.9], [-2.6, -0.9], [2.6, 0]], { farbe: '#5f9460', muster: 'stoff', gross: 2, linie: 1.5 }); k.bei(lage(-1.5, 0, 0.01), () => { k.blatt(kreis(0.44, 14), { farbe: '#cfe7a0', linie: 1.3 }); for (const s of [-1, 1]) k.blatt(kreis(1, 9).map(([x, y]): P2 => [s * 0.17 + x * 0.09, 0.04 + y * 0.15]), { farbe: FARBE.tinte }, [], 0.006); }); });
  // Westwand: ein Straßenschild aus einer anderen Galaxie und darunter Schläuche auf einer Rolle.
  an(G.x0 + 0.06, 7.4, 59.4, R, () => {
    k.platte([[-2.3, -0.62], [1.8, -0.62], [2.5, 0], [1.8, 0.62], [-2.3, 0.62]], 0.12, papp('#2f7f6b', 1.6), TIEF, TIEF);
    k.bei(lage(0, 0, 0.008), () => { k.zug([[-2.12, -0.46], [1.72, -0.46], [2.26, 0], [1.72, 0.46], [-2.12, 0.46]], FARBE.creme, 4, 0, true); for (const [i, p] of ([[[0, -0.2], [0.2, 0.22], [0.4, -0.2]], [[0, 0.2], [0.36, 0.2], [0, -0.2], [0.36, -0.2]], [[0.2, -0.22], [0.2, 0.22]], [[0, 0.2], [0.18, -0.2], [0.36, 0.2]], [[0.36, 0.2], [0, 0], [0.36, -0.2]]] as readonly (readonly P2[])[]).entries()) k.bei(lage(-1.7 + i * 0.62, 0, 0), () => k.zug(p, FARBE.creme, 8, 0.004)); });
  });
  an(G.x0 + 0.06, 4.7, 60.4, R, () => { for (const r of [0.95, 0.78, 0.6]) k.bei(lage(0, 0, 0.16 + (0.95 - r) * 0.3), () => k.schlauch([...kreis(r, ecken > 12 ? 18 : 12), [r, 0] as P2].map(([x, y]) => [x, y, 0] as const), 0.1, 5, papp('#d98f3f', 1))); k.bei(lage(0, 0, 0.1), () => k.blatt(kreis(0.3, 12), STAHL)); });
}

// ---------------------------------------------------------------- Was sich rührt

const moebel = (art: (typeof MOEBEL)[number]['art']): (typeof MOEBEL)[number] => MOEBEL.find((m) => m.art === art)!;
/** Alle so viele Sekunden springt der Toast heraus, und so lange bleibt er oben. */
const TOAST = { alle: 9, oben: 1.6 } as const;
/** Blitz und Lidschlag: von außen gleichmäßig unregelmäßig, ohne einen Zufall, der an der Bildrate hinge. */
const flackert = (t: number): boolean => { const u = t % 3.7; return u < 0.09 || (u > 0.16 && u < 0.3) || (t % 5.3 > 4.1 && t % 5.3 < 4.2); };

export class Garagenleben {
  private readonly pupillen: { bone: Bone; x: number; y: number; z: number }[] = [];
  private readonly strudel: Bone[] = [];
  private readonly blitz: Bone;
  private readonly spule: Spulenleben;
  private readonly spinnen: Eckspinnen;
  private readonly gummi: Gummimaennchen;
  private readonly gruen: Wandgruen;
  private readonly toast: Bone;
  private readonly lampe: Bone;
  private uhr = 0;
  private fuesse: readonly Punkt3[] = [];
  private gaeste: readonly Punkt3[] = [];

  constructor(h: Haus, private readonly sanft = false, fein = true) {
    const { k } = h.garage, regal = moebel('glasregal'), ecken = 12;
    // In den Gläsern: Die Augen folgen dem, der am nächsten ist.
    for (const [i, w] of WESEN.entries()) {
      const bone = k.gelenk(`glasblick-${i}`), x = regal.x + w.x, y = w.y + 0.04, z = regal.z + 0.06 + GLASREGAL.vorn - 0.07 + 0.024;
      k.an(bone, () => { for (const [ax, ay, r] of w.augen) k.bei(lage(ax, ay, 0), () => { k.blatt(kreis(r * 0.52, 10), { farbe: FARBE.tinte }); k.blatt(kreis(r * 0.16, 6).map(([p, q]): P2 => [p - r * 0.16, q + r * 0.18]), { farbe: '#ffffff', licht: [0.4, 0.8] }, [], 0.004); }); });
      this.pupillen.push({ bone, x, y, z });
    }
    const w = moebel('waschmaschine');
    for (const nr of [0, 1] as const) {
      const bone = k.gelenk(`strudel-${nr}`), r = STRUDEL.r;
      k.an(bone, () => {
        if (nr === 0) k.blatt(kreis(r, 26), { farbe: '#3b2f6b', licht: [0.2, 0.5] });
        // Arme einer Galaxie: außen dünn, innen zusammengelaufen.
        for (let a = 0; a < (nr ? 3 : 4); a++) { const p = Array.from({ length: 12 }, (_, i): P2 => { const t = i / 11, v = a * ((2 * Math.PI) / (nr ? 3 : 4)) + t * 2.6; return [Math.cos(v) * r * (1 - t * 0.92), Math.sin(v) * r * (1 - t * 0.92)]; }); k.zug(p, nr ? '#ffe9a8' : ['#7df0d2', '#ff9ed2', '#8f7bff', '#6fd6d0'][a]!, nr ? 4 : 13, nr ? 0.02 : 0.008); }
        if (nr) { k.blatt(kreis(0.17, 10), { farbe: '#ffffff', licht: [0.8, 1] }, [], 0.02); k.fleck(FLECK.schein, r, r, '#8f7bff', 0.3, 0.6); }
      });
      this.strudel.push(bone);
    }
    const g = moebel('gewitterglas');
    this.blitz = k.gelenk('gewitter');
    k.an(this.blitz, () => k.bei(lage(g.x, 0, g.z), () => { for (const d of GEWITTER.blitze) k.bei(lage(0, 0, 0, d), () => k.bei(lage(0, 0, GEWITTER.r + 0.1), () => { k.blatt(BLITZ, { farbe: '#fffbe0', linie: 1.4, licht: [1, 1] }); k.bei(lage(0, 1.5, 0.01), () => k.fleck(FLECK.schein, 1.7, 1.7, '#ffe9a8', 0.55, 0.9)); })); }));
    this.spule = new Spulenleben(h, sanft);
    this.spinnen = new Eckspinnen(h, sanft);
    this.gummi = new Gummimaennchen(h, sanft);
    this.gruen = new Wandgruen(h, sanft, fein);
    const t = moebel('roboter');
    this.toast = k.gelenk('toast');
    k.an(this.toast, () => k.bei(lage(t.x, 0, t.z), () => { for (const s of [-1, 1]) k.bei(lage(s * 0.06, 0, s * 0.42 - 0.07), () => k.bei(lage(0, 0, 0.14), () => { const p: P2[] = [[-0.72, -1], [0.72, -1], [0.72, 0.02], [0.86, 0.2], [0.7, 0.44], [-0.7, 0.44], [-0.86, 0.2], [-0.72, 0.02]]; k.platte(p, 0.2, papp('#e3b36a', 1.3), papp('#e3b36a', 1.3), papp('#a8713a', 1.1)); if (s > 0) { k.zug([[-0.3, 0.12], [-0.22, 0.2], [-0.14, 0.12]], '#8a5a2c', 6, 0.01); k.zug([[0.14, 0.12], [0.22, 0.2], [0.3, 0.12]], '#8a5a2c', 6, 0.01); k.bogen(0, 0, 0.2, '#8a5a2c', 6, 3.5, 5.9, 6); } })); }));
    this.lampe = k.gelenk('roboterauge');
    const { x: ax, y: ay, r } = ROBOTER.auge;
    k.an(this.lampe, () => { k.blatt(kreis(r - 0.03, ecken), { farbe: '#fff2a8', licht: [0.7, 1] }); k.fleck(FLECK.schein, 1, 1, '#ffe9a8', 0.25, 0.5); });
    this.lampe.matrix.copy(lage(t.x + ax, ROBOTER.unten + ay, t.z - ROBOTER.t / 2 - 0.16, Math.PI));
    this.roboterort = { x: t.x, z: t.z, auge: this.lampe.matrix.clone() };
    this.strudelort = lage(w.x, STRUDEL.y, w.z + STRUDEL.vorn + 0.012);
    this.stelle(1);
  }
  private readonly roboterort: { x: number; z: number; auge: Matrix4 };
  private readonly strudelort: Matrix4;

  *bereiche(): Generator<readonly [Bone, Saeule]> {
    for (const { bone, x, z } of this.pupillen) yield [bone, { x, z, weit: 0.7, oben: 5.5 }];
    const w = moebel('waschmaschine'), g = moebel('gewitterglas');
    for (const b of this.strudel) yield [b, { x: w.x, z: w.z + STRUDEL.vorn, weit: 1.2, oben: 3 }];
    yield [this.blitz, { x: g.x, z: g.z, weit: 2, oben: 4 }];
    yield* this.spule.bereiche();
    yield* this.spinnen.bereiche();
    yield* this.gummi.bereiche();
    yield* this.gruen.bereiche();
    yield [this.toast, { x: this.roboterort.x, z: this.roboterort.z, weit: 1.6, oben: 4.6 }];
    yield [this.lampe, { x: this.roboterort.x, z: this.roboterort.z, weit: 2.4, oben: 4 }];
  }
  *verborgen(tief: number): Generator<Bone> { yield* this.spinnen.verborgen(tief); yield* this.gummi.verborgen(tief); yield* this.gruen.verborgen(tief); }
  /** Wo jemand steht; die Augen in den Gläsern und die Spinnen in den Ecken schauen hin. */
  schaue(fuesse: readonly Punkt3[]): void { this.fuesse = fuesse; this.gaeste = gaesteImPlan(fuesse); }
  /** `hoch`: wie weit das, was nur Menschen sehen, aufgeklappt ist. Liefert, ob die Liste des Verborgenen neu muss. */
  aktualisieren(dt: number, hoch: number): boolean {
    this.uhr += dt;
    const war = this.hoch > 0;
    this.stelle(hoch);
    this.spinnen.stelle(this.uhr, dt, hoch, this.fuesse);
    this.gummi.stelle(this.uhr, hoch);
    this.gruen.stelle(this.uhr, hoch);
    return war !== hoch > 0;
  }
  private hoch = 1;
  private stelle(hoch: number): void {
    this.hoch = hoch;
    const t = this.uhr, ruhig = this.sanft ? 0 : 1;
    for (const { bone, x, y, z } of this.pupillen) {
      let nah: Punkt3 | null = null, weit = 14;
      for (const f of this.gaeste) { const d = Math.hypot(f.x - x, f.z - z); if (d < weit) { weit = d; nah = f; } }
      // Ohne Besuch schweifen sie umher.
      const dx = nah ? klemme((nah.x - x) / 4, -1, 1) : Math.sin(t * 0.5 + x) * 0.6 * ruhig, dy = nah ? klemme((nah.y + 0.8 - y) / 3, -1, 1) : Math.sin(t * 0.37 + y * 3) * 0.4 * ruhig;
      bone.matrix.copy(lage(x + dx * 0.055, y + dy * 0.055, z));
    }
    for (const [i, b] of this.strudel.entries()) b.matrix.copy(this.strudelort).multiply(lage(0, 0, i * 0.01, 0, 0, (i ? 1.5 : 0.9) * t * (this.sanft ? 0.15 : 1)));
    // Bei wenig Bewegung bleibt der Blitz stehen, statt zu flackern.
    this.blitz.matrix.makeScale(1, 1, 1);
    if (!this.sanft && !flackert(t)) this.blitz.matrix.makeScale(0, 0, 0);
    this.spule.stelle(t, hoch);
    const u = t % TOAST.alle, spring = u < TOAST.oben ? Math.min(1, u / 0.12) * (1 + 0.18 * Math.exp(-u * 5) * Math.sin(u * 22)) : Math.max(0, 1 - (u - TOAST.oben) / 0.5);
    this.toast.matrix.copy(lage(0, ROBOTER.oben + (this.sanft ? 0.1 : mische(-0.38, 0.5, spring)), 0));
    this.lampe.matrix.copy(this.roboterort.auge);
    if (!this.sanft && (t % 4.7 < 0.12 || (t % 4.7 > 0.24 && t % 4.7 < 0.32))) this.lampe.matrix.multiply(new Matrix4().makeScale(1, 0.05, 1));
  }
}
