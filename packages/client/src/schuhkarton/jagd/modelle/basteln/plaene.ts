/**
 * Die sieben Bauwerke. Gemeinsame Regel für alles, was an einer Kante lehnt (Leiter, Hakenseil, Rampe): Der
 * Ursprung liegt am Boden genau unter der Kante, das Bauwerk steht davor bei +z, die Ebene beginnt bei −z. Die
 * freistehenden haben ihren Ursprung in der Mitte.
 */
import { BAUMASS } from '@brauweg/schuhkarton-kern/jagd/arena';

import { SPROSSE } from '../../../modelle/mensch/klettern';
import { FARBE as F } from '../../../modelle/werkbank/farben';
import { dreh, kugel, platte, quader, rundeck, schlauch, walze, type Punkt } from '../../../modelle/werkbank/netz';
import { federnd, weich, type Bauplan } from './bauplatz';
import { ballonform, gestellt, hakenform, klammer, plus, reif, rundbatterie, spirale, stiel, stielton, TEILFARBE } from './formen';

const HOLZ = [TEILFARBE.brett, '#ead2a0', '#f5e4bd'] as const;
/** Zwei Rottöne im Wechsel lesen sich auch in drei Pixeln Breite noch als gedrehte Schnur. */
const SCHNUR = [TEILFARBE.schnur, F.terrakottaHell] as const;

// ------------------------------------------------------------------ an der Kante

export const leiter: Bauplan = (b, { hoehe }) => {
  // Fast senkrecht und alle `SPROSSE` Meter eine Sprosse: Auf dieser Ebene und in diesem Abstand greifen die Hände.
  const fuss = 0.075, kopf = 0.045, a = Math.atan((fuss - kopf) / hoehe), ueber = 0.42;
  const laenge = Math.hypot(hoehe, fuss - kopf) + ueber, halb = 0.34;
  /** Punkt auf der Leiter, `s` Meter vom Fuß. */
  const auf = (s: number, x = 0, vor = 0): Punkt => [x, s * Math.cos(a) + vor * Math.sin(a), fuss - s * Math.sin(a) + vor * Math.cos(a)];
  for (const s of [0, 1] as const) {
    const x = s ? halb : -halb, mitte = auf(laenge / 2, x);
    const lege = b.stueck('holm', s, mitte, { haupt: true, lose: [[x * 0.5, 0, 0.12], [0.05, 0, -(x / halb) * 0.075]], legtSich: [Math.PI / 2 + a, 0, (s ? -1 : 1) * 0.5] });
    // Aufrecht: Der Stiel liegt entlang z, das rote Ende bei −z kommt nach oben.
    lege(stiel(0.15, laenge, 0.075), stielton(laenge, HOLZ[s]), mitte, { dreh: [Math.PI / 2 - a, 0, 0] });
  }
  const zahl = Math.floor(hoehe / SPROSSE + 1e-6);
  for (let k = 0; k < zahl; k++) {
    const ort = auf(((k + 1) * SPROSSE) / Math.cos(a));
    b.stueck('sprosse', k % 2, ort)(walze(0.046, halb * 2 + 0.2, b.n(6)), F.holzHell, [ort[0] + halb + 0.1, ort[1], ort[2]], { dreh: [0, 0, Math.PI / 2] });
    // Die Schnur ist beim Einlegen schon an drei Stellen zu sehen, der Rest wird beim Bauen gewickelt.
    const knoten = b.stueck('knoten', 2, ort, { haupt: k === 0 || k === zahl - 1 || k === Math.floor(zahl / 2) });
    for (const x of [-halb, halb]) knoten(kugel(0.085, 0.075, 0.095, b.n(7), b.w.fein ? 4 : 3), SCHNUR[k % 2]!, [x, ort[1], ort[2]], { linie: 0.7 });
  }
  const tiefe = BAUMASS.leiter.laengs;
  b.grundriss(1.15, tiefe, tiefe / 2);
  return { teile: ['brett', 'brett', 'schnur'], masse: { b: 0.88, t: tiefe, h: hoehe + ueber } };
};

export const rampe: Bauplan = (b, { hoehe, lauf }) => {
  const a = Math.atan(hoehe / lauf), laenge = Math.hypot(hoehe, lauf), mitte: Punkt = [0, hoehe / 2, lauf / 2], breite = 0.365;
  for (const k of [0, 1, 2] as const) {
    const x = (k - 1) * (breite + 0.015);
    const lege = gestellt(b.stueck('planke', k, [x, mitte[1], mitte[2]], { haupt: true, lose: [[(k - 1) * 0.09, 0.02 + k * 0.03, k === 1 ? 0.12 : 0], [0, (k - 1) * -0.035, 0]], legtSich: [-a, (k - 1) * 0.3, 0] }), mitte, [a, 0, 0]);
    const l = laenge - (k === 1 ? 0 : 0.04);
    lege(stiel(breite, l, 0.075), stielton(l, HOLZ[k]), [x, -0.075, 0]);
  }
  const leisten = Math.round(laenge / 0.52);
  for (let k = 0; k < leisten; k++) {
    const z = laenge / 2 - ((k + 0.7) / leisten) * laenge, y = mitte[1] - z * Math.sin(a), zz = mitte[2] + z * Math.cos(a);
    gestellt(b.stueck('leiste', k % 3, [0, y, zz]), mitte, [a, 0, 0])(quader(breite * 3 - 0.04, 0.036, 0.085, 0.012), F.holz, [0, 0, z], { linie: 0.7 });
  }
  for (const s of [-1, 1]) {
    // Die Klammern beißen von der Seite in die Bretter: So liegen sie niemandem im Weg und sind von oben zu sehen.
    const z = -laenge * 0.29, x = s * (breite * 1.5 + 0.19);
    const ort: Punkt = [x, mitte[1] - z * Math.sin(a), mitte[2] + z * Math.cos(a)];
    const lege = gestellt(b.stueck('klammer', s < 0 ? 3 : 4, ort, { haupt: true, lose: [[s * 0.2, 0.05, 0], [0, s * 0.35, 0]] }), mitte, [a, 0, 0]);
    klammer(gestellt(lege, [x, -0.02, z], [0, (s * Math.PI) / 2, 0], 0.74), b.n);
  }
  b.grundriss(1.5, lauf, lauf / 2);
  return { teile: ['brett', 'brett', 'brett', 'klammer', 'klammer'], masse: { b: breite * 3 + 0.03, t: lauf, h: hoehe } };
};

export const hakenseil: Bauplan = (b, { hoehe }) => {
  // Das Seil hängt so dicht wie möglich an der Kante, denn dort greifen die Hände; auf jedem Griff sitzt ein Knoten.
  const z = 0.05, oben = hoehe - 0.54, unten = SPROSSE, zahl = Math.floor(oben / SPROSSE + 1e-6);
  const haken = b.stueck('haken', 0, [0, hoehe + 0.1, z + 0.03], { haupt: true, lose: [[0, 0, 0.05], [0, 0.35, 0.12]] });
  // Schräg über die Kante gedreht: Genau von vorn, also vom Alien aus, wäre der Bogen nur ein dunkler Balken.
  hakenform(gestellt(gestellt(haken, [0, hoehe + 0.44, z + 0.03], [0, -Math.PI / 2 + 0.8, 0], 1.15), [0, 0, 0], [0, 0, Math.PI]), b.n, 0.085);
  for (let k = 0; k < zahl; k++) {
    // Von oben nach unten: erst hängt die eine Schnur, dann wird die zweite angeknotet.
    const knoten = (zahl - k) * SPROSSE, bis = k ? knoten + SPROSSE : oben, y = (knoten + bis) / 2, teil = k < zahl / 2 ? 1 : 2, erstes = k === 0 || k === Math.ceil(zahl / 2);
    const lege = b.stueck('seil', teil, [0, y, z], { haupt: erstes });
    lege(walze(0.05, bis - knoten + 0.01, b.n(8), 0.05, 0.004), SCHNUR[k % 2]!, [0, knoten, z], { linie: 0.8 });
    // Knoten zum Festhalten; dick ist der, unter dem die zweite Schnur beginnt.
    const dick = k === Math.ceil(zahl / 2) - 1 ? 1.35 : 1;
    lege(kugel(0.105 * dick, 0.085 * dick, 0.105 * dick, b.n(9), 4), F.terrakottaTief, [0, knoten, z]);
  }
  const ende = b.stueck('seil', 2, [0, unten, z]);
  ende(dreh([[0.11, 0], [0.09, 0.08], [0.045, 0.15]], b.n(9)), F.creme, [0, unten - 0.19, z]);
  b.grundriss(0.7, 0.6, 0.3);
  return {
    teile: ['haken', 'schnur', 'schnur'],
    masse: { b: 0.24, t: 0.5, h: hoehe + 0.4 },
    regung(s, p, l) {
      if (s.name !== 'seil') return;
      const tief = Math.max(0, oben - s.ort[1]) / oben, aus = tief ** 1.35;
      const kraft = 0.09 + 0.3 * Math.exp(-l.seit * 0.9);
      p.x += Math.sin(l.zeit * 1.7 - tief * 1.4) * kraft * aus;
      p.z += Math.cos(l.zeit * 1.3 - tief) * kraft * 0.35 * aus;
      p.rz += Math.sin(l.zeit * 1.7 - tief * 1.4) * kraft * 0.3 * (0.3 + tief);
    },
  };
};

// ------------------------------------------------------------------ freistehend

export const sprungfeder: Bauplan = (b) => {
  const hoch = 0.56, y0 = 0.03;
  const fuss = b.stueck('fuss', 1, [0, 0.02, 0], { haupt: true, lose: [[0, 0, 0], [0, 0.3, 0]] });
  for (const s of [-1, 1]) fuss(quader(1.16, 0.022, 0.19, 0.006), TEILFARBE.klebeband, [0, s < 0 ? 0 : 0.018, 0], { dreh: [0, (s * Math.PI) / 4, 0] });
  b.stueck('spirale', 0, [0, y0, 0], { haupt: true, lose: [[0.05, 0, 0], [0.08, 0, 0.12]] })(spirale(0.33, hoch, 0.05, 3.5, b.n(8), b.n(18)), TEILFARBE.feder, [0, y0, 0]);
  const teller = b.stueck('teller', 1, [0, hoch + y0, 0]);
  teller(reif(0.3, 0.44, 0.12, b.n(24), 0.02), TEILFARBE.klebeband, [0, hoch + y0 - 0.02, 0]);
  teller(walze(0.33, 0.05, b.n(20)), F.creme, [0, hoch + y0 + 0.065, 0], { linie: 0 });
  // Zielscheibe: Hier springt man drauf.
  teller(walze(0.17, 0.012, b.n(14)), F.terrakotta, [0, hoch + y0 + 0.112, 0], { linie: 0 });
  for (const w of [0.4, 2.5, 4.6]) b.stueck('streifen', 1, [Math.sin(w) * 0.34, 0.06, Math.cos(w) * 0.34])(quader(0.17, 0.1, 0.2, 0.02), '#f3cc62', [Math.sin(w) * 0.34, 0.01, Math.cos(w) * 0.34], { dreh: [0, w, 0] });
  b.grundriss(1.1, 1.1);
  return {
    teile: ['feder', 'klebeband'],
    masse: { b: 0.88, t: 0.88, h: 0.7 },
    regung(s, p, l) {
      const t = l.seit;
      // Schnellt hoch, schwingt aus, hängt dann schlaff und richtet sich bis zum Ende der Pause wieder auf:
      // Steht sie gerade, kann der Nächste springen.
      const schwung = t < 0.06 ? t / 0.06 : Math.exp(-6 * (t - 0.06)) * Math.cos(24 * (t - 0.06));
      const schlaff = weich(0.35, 0.6, t) * (1 - weich(1.15, 1.45, t));
      const zug = t < 1.6 ? 1 + 0.95 * schwung - 0.45 * schlaff : 1 + 0.018 * Math.sin(l.zeit * 3);
      if (s.name === 'spirale') p.h *= zug;
      if (s.name === 'teller') { p.y += hoch * (zug - 1); p.rz += 0.16 * schlaff; }
    },
  };
};

/** Knoten über dem Korb. Alles hängt daran, deshalb schwingt auch alles darum. */
const KNOTEN: Punkt = [0, 1.95, 0];
export const ballonkorb: Bauplan = (b) => {
  const e = b.n(20);
  const korb = b.stueck('korb', 2, KNOTEN, { haupt: true, lose: [[0, 0, 0], [0, 0.2, 0]] });
  // Aus Schnur gewickelt: drei Wülste übereinander, innen hohl.
  korb(dreh([[0.44, 0.05], [0.56, 0.08], [0.6, 0.15], [0.57, 0.2], [0.63, 0.27], [0.6, 0.33], [0.67, 0.41], [0.66, 0.48], [0.6, 0.5], [0.55, 0.45], [0.5, 0.12]], e),
    (m) => (m.y < 0.2 || (m.y > 0.33 && Math.hypot(m.x, m.z) > 0.56) ? SCHNUR[0] : m.y < 0.34 && Math.hypot(m.x, m.z) > 0.54 ? F.creme : F.terrakottaTief), [0, 0, 0]);
  // Ein eigenes Stück: Am Korb festgewachsen läge er beim Zerfall zwei Meter daneben in der Luft.
  b.stueck('leine', 2, KNOTEN, { haupt: true })(kugel(0.1, 0.09, 0.1, b.n(10), 5), F.terrakottaTief, KNOTEN);
  for (const [k, w] of [0.25, 0.75, 1.25, 1.75].entries()) {
    const x = Math.sin(w * Math.PI) * 0.63, z = Math.cos(w * Math.PI) * 0.63;
    b.stueck('leine', 2, KNOTEN, { haupt: k % 2 === 0 })(schlauch([[x, 0.46, z], [x * 0.5, 1.2, z * 0.5], KNOTEN], 0.024, 5, 3), SCHNUR[0], [0, 0, 0], { linie: 0.6 });
  }
  for (const s of [-1, 1] as const) {
    const lege = b.stueck(s < 0 ? 'links' : 'rechts', s < 0 ? 0 : 1, KNOTEN, { haupt: true, lose: [[0, -0.35, 0], [0.12, 0, -s * 0.28]], platzt: true });
    const x = s * 0.5, y = KNOTEN[1] + 0.62;
    lege(schlauch([KNOTEN, [x * 0.7, KNOTEN[1] + 0.32, 0], [x, y, 0]], 0.02, 5, 4), F.creme, [0, 0, 0], { linie: 0.6 });
    ballonform(gestellt(lege, [x, y, 0], [0, s < 0 ? 0 : 0.5, -s * 0.2]), b.n, 0.62, s < 0 ? TEILFARBE.ballon : '#f3a5b8');
  }
  // Haltetau: Es fehlt, sobald der Korb unterwegs ist.
  b.stueck('tau', 2, [0.72, 0.1, 0.3])(schlauch([[0.6, 0.36, 0.22], [0.74, 0.2, 0.3], [0.86, 0.05, 0.36]], 0.024, 5, 4), F.creme, [0, 0, 0], { linie: 0.6 });
  b.stueck('tau', 2, [0.88, 0.05, 0.37])(kugel(0.11, 0.08, 0.11, b.n(9), 5), F.metallTief, [0.88, 0.06, 0.37]);
  b.grundriss(1.5, 1.5);
  return {
    teile: ['ballon', 'ballon', 'schnur'],
    masse: { b: 1.34, t: 1.34, h: 4.05 },
    regung(s, p, l) {
      const faehrt = l.seit < Infinity, los = faehrt ? weich(0, 0.7, l.seit) : 0;
      const kraft = 0.035 + 0.085 * los, wx = Math.sin(l.zeit * 1.5) * kraft, wz = Math.cos(l.zeit * 1.15) * kraft;
      if (s.name === 'tau') { p.b = p.h = 1 - weich(0, 0.12, faehrt ? l.seit : 0); return; }
      if (s.name === 'grundriss') return;
      // Der Korb pendelt nach, die Ballons ziehen vor.
      const ballon = s.name === 'links' ? -1 : s.name === 'rechts' ? 1 : 0;
      p.rx += ballon ? -wx * 0.7 : wx;
      p.rz += ballon ? -wz * 0.7 + ballon * 0.03 * Math.sin(l.zeit * 2.3 + ballon) : wz;
      const ruck = faehrt ? Math.exp(-l.seit * 3) * Math.sin(l.seit * 14) * 0.12 : 0;
      p.y += Math.sin(l.zeit * 1.9) * 0.025 + ruck + (los * 0.04 + 0.02);
    },
  };
};

export const blinklampe: Bauplan = (b) => {
  const hoch = 0.62, birne: Punkt = [0, 1.43, 0];
  const batterie = b.stueck('batterie', 0, [0, hoch / 2, 0], { haupt: true, lose: [[0.05, 0, 0], [0.1, 0.4, 0.16]] });
  rundbatterie(batterie, b.n, 0.21, hoch);
  plus(batterie, 0.21, hoch);
  // Mit dem Maul nach unten auf dem Pluspol, zwischen den Griffen klemmt die Birne.
  const k = b.stueck('klammer', 1, [0, 1, 0], { haupt: true, lose: [[0.12, 0, 0.05], [0, 0.3, -0.35]] });
  klammer(gestellt(gestellt(k, [0, 0.99, 0], [0, Math.PI / 2, 0]), [0, 0, 0], [-Math.PI / 2, 0, 0], 0.7), b.n);
  b.stueck('draht', 1, [0.2, 0.8, 0])(schlauch([[0.2, 0.42, 0.06], [0.33, 0.7, 0.05], [0.26, 1.05, 0.03], [0.1, 1.27, 0]], 0.022, 5, b.n(9)), F.metallTief, [0, 0, 0], { linie: 0.6 });
  const an = b.stueck('birne', 1, birne);
  an(walze(0.09, 0.14, b.n(10)), F.metall, [0, 1.17, 0]);
  an(kugel(0.2, 0.22, 0.2, b.n(16), 8), '#ffe07a', birne, { licht: 0.55 });
  const aus = b.stueck('birne-aus', 1, birne, { nur: 'wirkung' });
  aus(walze(0.09, 0.14, b.n(10)), F.metallTief, [0, 1.17, 0]);
  aus(kugel(0.2, 0.22, 0.2, b.n(16), 8), '#6d6870', birne);
  const strahlen = b.stueck('strahlen', 1, birne);
  for (let j = 0; j < 6; j++) {
    const w = (j / 6) * Math.PI * 2;
    strahlen(quader(0.05, 0.13, 0.05, 0.012), '#ffe9a6', [Math.sin(w) * 0.31, birne[1] - 0.03, Math.cos(w) * 0.31], { dreh: [Math.PI / 2, 0, -w], licht: 0.6, linie: 0.5 });
  }
  // Der Blitz ist ein Papierstern aus zwanzig Zacken nach allen Seiten.
  const blitz = b.stueck('blitz', -1, birne, { nur: 'wirkung' });
  blitz(kugel(0.42, 0.42, 0.42, b.n(14), 7), '#fffdf0', birne, { licht: 1, linie: 0 });
  for (let j = 0; j < 20; j++) {
    const y = 1 - (2 * (j + 0.5)) / 20, w = j * 2.39996, r = Math.sqrt(1 - y * y), lang = j % 2 ? 1.55 : 1.1;
    blitz(dreh([[0.17, 0.2], [0.012, lang]], 4), j % 2 ? '#ffe07a' : '#fff6cf', birne, { dreh: richtung(Math.cos(w) * r, y, Math.sin(w) * r), licht: 1, linie: 0 });
  }
  b.grundriss(0.8, 0.8);
  return {
    teile: ['batterie', 'klammer'],
    masse: { b: 0.42, t: 0.42, h: 1.65 },
    regung(s, p, l) {
      const t = l.seit, benutzt = t < Infinity;
      if (s.name === 'blitz') {
        // Zwei Schläge, nicht mehr: Schnelleres Flackern verträgt nicht jeder.
        const schlag = (von: number): number => weich(von, von + 0.05, t) * (1 - weich(von + 0.12, von + 0.32, t));
        p.b = p.h = benutzt ? Math.max(schlag(0), schlag(0.42) * 0.8) : 0;
        p.ry += l.zeit * 0.6;
      }
      if (s.name === 'birne') p.b = p.h = benutzt && t > 0.6 ? 0 : 1;
      if (s.name === 'birne-aus') p.b = p.h = benutzt && t > 0.6 ? 1 : 0;
      if (s.name === 'strahlen') { p.b *= benutzt ? 0 : 0.86 + 0.28 * weich(0.1, 1, Math.sin(l.zeit * 4)); p.h = p.b; }
    },
  };
};
/** Euler-Winkel, die +y in diese Richtung drehen. */
function richtung(x: number, y: number, z: number): Punkt { return [Math.atan2(z, Math.hypot(x, y)), 0, -Math.atan2(x, y)]; }

export const pappdach: Bauplan = (b) => {
  const first = 1.76, neigung = 0.2, b2 = 1.24, tief = 2.4, traufe = first - b2 * Math.sin(neigung);
  for (const s of [-1, 1] as const) {
    const lege = gestellt(b.stueck(s < 0 ? 'links' : 'rechts', 0, [0, first, 0], { haupt: true, lose: [[s * 0.1, -0.12, 0], [0, s * 0.05, s * 0.1]], legtSich: [0, 0, s * neigung] }), [0, first, 0], [0, 0, -s * neigung]);
    lege(platte(rundeck(b2, tief, 0.05, 2), 0.06, 0.01), (m) => (m.y > 0.045 ? F.pappeHell : F.pappe), [(s * b2) / 2, 0, 0]);
    // Offene Wellen an der Schnittkante: Das ist Pappe und kein Holz.
    for (const z of [-1, 1]) for (let k = 0; k < (b.w.fein ? 9 : 5); k++) lege(quader(0.05, 0.03, 0.01, 0.002), F.pappeTief, [s * (0.1 + (k * (b2 - 0.2)) / (b.w.fein ? 8 : 4)), 0.015, z * (tief / 2 + 0.002)], { linie: 0 });
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const ort: Punkt = [x * 1.1, traufe / 2, z * 1.06];
    b.stueck('stuetze', 0, ort, { haupt: x * z > 0, lose: [[0, 0, 0], [z * 0.06, 0, -x * 0.09]], legtSich: [z * 1.5, 0, 0] })(walze(0.07, traufe - 0.01, b.n(9)), F.holzHell, [ort[0], 0, ort[2]]);
  }
  b.stueck('naht', 1, [0, first, 0], { haupt: true, lose: [[0, 0, 0], [0, 0.12, 0]] })(quader(0.24, 0.03, tief + 0.06, 0.008), TEILFARBE.klebeband, [0, first + 0.045, 0]);
  for (const x of [-1, 1] as const) for (const z of [-1, 1]) {
    // Ein großes gelbes Kreuz auf dem Dach unterscheidet es von oben von den Ebenen des Kartons.
    const lege = gestellt(b.stueck(x < 0 ? 'streifen-links' : 'streifen-rechts', 1, [0, first, 0]), [0, first, 0], [0, 0, -x * neigung]);
    lege(quader(0.17, 0.018, 1.28, 0.005), TEILFARBE.klebeband, [x * 0.62, 0.058, z * 0.55], { dreh: [0, x * z * 0.72, 0], linie: 0.7 });
  }
  b.grundriss(2.4, 2.4);
  return {
    teile: ['brett', 'klebeband'],
    masse: { b: 2.4, t: 2.4, h: first + 0.08 },
    regung(s, p, l) {
      if (l.seit === Infinity) return;
      // Der First bricht nach innen, die Traufen bleiben auf den Stützen liegen.
      const k = federnd(l.seit / 0.5), senkt = 0.62, winkel = Math.asin((traufe - (first - senkt)) / b2) + neigung;
      if (s.name === 'stuetze') { p.rz += Math.sign(s.ort[0]) * -0.1 * k; p.rx += Math.sign(s.ort[2]) * 0.05 * k; return; }
      if (s.name === 'grundriss') return;
      p.y -= senkt * k;
      if (s.name.endsWith('links')) p.rz -= winkel * k;
      if (s.name.endsWith('rechts')) p.rz += winkel * k;
    },
  };
};
