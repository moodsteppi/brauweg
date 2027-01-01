/**
 * Der Spinnentunnel zwischen Bad und Garage: ein enges, rundes Gewölbe aus krummen Ziegeln, das hinter der Heizung im Bad anfängt. Hier wohnt, wenn sie gerade niemand eingesperrt hat, die
 * Spledermaus. Hinter der Luke hat sie ihr Lasernetz gesponnen (lasernetz.ts); hier kleben nur die losen Fäden an den Wänden davor und dahinter. Auf der Leine hängen ihre Socken, acht Stück vom selben Paar, für jeden Fuß eine. Auf halbem Weg geht links eine Luke in den Heizraum (heizraum.ts) ab. Bis dahin ist er
 * eben, dahinter fällt er zur Garage hinab, die im Bild tiefer liegt (ebene.ts).
 *
 * Die Öffnungen in den Wänden der drei Räume macht zimmer.ts. Alles hier gehört zum Heizraum, steht also in den Höhen der Welt. Für das Alien ist der Tunnel kein Zimmer, sondern eine
 * Mauer, in die es nicht hineingreift: Es sieht oben einen Deckel und nur die Mundlöcher.
 */
import { Matrix4, Vector3 } from 'three';

import { HEIZRAUM } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { ebeneX } from '@brauweg/schuhkarton-kern/jagd/lasernetz';
import { NETZ } from '@brauweg/schuhkarton-kern/jagd/werte';
import { AUSSENWAND, GARAGE, GARAGENTIEFE, TUNNELLUKE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { TUNNELKNICK } from '../ebene';
import { kasten, kreis, ROHRGASSE, SCHNITT, SCHNITTKANTE, type Haus, type Zufall } from './formen';
import { bogenlinie, gangboden, KAEMPFER, zwickel } from './gangbogen';

const V = VERBINDUNG, D = AUSSENWAND, R = Math.PI / 2, MITTE = (V.z0 + V.z1) / 2, HALB = (V.z1 - V.z0) / 2;
const LUKE = { ...TUNNELLUKE, x: (TUNNELLUKE.von + TUNNELLUKE.bis) / 2, halb: (TUNNELLUKE.bis - TUNNELLUKE.von) / 2, z0: HEIZRAUM.z1, z1: V.z0 } as const;
type P3 = readonly [number, number, number];

const papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });
const PUTZ: Anstrich = { farbe: '#c9a98f', muster: 'papier', gross: 2.2 }, LEHM: Anstrich = { farbe: '#8d6a63', muster: 'papier', gross: 2.4 }, FUGE = '#6b4a4c', ZIEGEL = ['#cb7356', '#c2654a', '#d58462', '#b95a44', '#dc946c'] as const;
const FELL = '#3b2f55', SEIDE = '#f6f1ff', GLUT = '#ffb25a', LASER = { saum: '#8a2be8', kern: '#ff8df0', tropfen: '#ffe6ff' } as const, TAU = '#bfeaff', KLAMMER: Anstrich = { farbe: '#cfa878', linie: 0.8 };
const einer = <T>(z: Zufall, aus: readonly T[]): T => aus[Math.floor(z() * aus.length)]!;

/** Ein ebenes Vieleck im Raum. Von dort gesehen, wohin es zeigen soll, laufen die Ecken links herum. */
function flaeche(k: Bastler, p: readonly P3[], a: Anstrich, davor = 0): void {
  const o = new Vector3(...p[0]!), x = new Vector3(...p[1]!).sub(o).normalize(), zu = new Vector3(...p[p.length - 1]!).sub(o), z = new Vector3().crossVectors(x, zu).normalize(), y = new Vector3().crossVectors(z, x);
  k.bei(new Matrix4().makeBasis(x, y, z).setPosition(o), () => k.blatt(p.map((e): P2 => { const v = new Vector3(...e).sub(o); return [v.dot(x), v.dot(y)]; }), a, [], davor));
}

export function baueVerbindung(h: Haus, z: Zufall): void {
  boden(h, z);
  waende(h, z);
  gewoelbe(h, z);
  mund(h);
  deckel(h);
  waescheleine(h);
  netze(h, z);
  laserreste(h);
  lichter(h);
  schild(h);
}

// ---------------------------------------------------------------- Boden

/** Getretener Lehm, darauf ein Läufer aus gewebter Seide. Er ist zweimal gelegt, eben und schräg, mit dem Falz im Knick. */
function boden({ heizraum: { k, boden: b } }: Haus, z: Zufall): void {
  const schraeg = Math.atan2(GARAGENTIEFE, V.x1 - TUNNELKNICK), weg = Math.hypot(GARAGENTIEFE, V.x1 - TUNNELKNICK), halb = 0.42;
  const laeufer = (a: number, e: number): void => {
    k.blatt([[a, -halb], [e, -halb], [e, halb], [a, halb]], { farbe: '#5d4f86', muster: 'stoff', gross: 1.4, linie: 1 }, [], 0.012);
    for (const s of [-1, 1]) k.zug([[a, s * (halb - 0.07)], [e, s * (halb - 0.07)]], '#f0c04c', 2.6, 0.016);
    for (let x = a + 0.22; x < e - 0.1; x += 0.44) k.blatt([[x, -0.13], [x + 0.13, 0], [x, 0.13], [x - 0.13, 0]], { farbe: Math.round((x - a) / 0.44) % 2 ? '#e8894b' : SEIDE, muster: 'stoff' }, [], 0.016);
  };
  k.an(b, () => {
    k.bei(amBoden(0, 0, MITTE), () => {
      k.blatt([[V.x0, -HALB], [TUNNELKNICK, -HALB], [TUNNELKNICK, HALB], [V.x0, HALB]], LEHM);
      laeufer(V.x0 + 0.35, TUNNELKNICK);
      // Ein paar Steine vom Bad sind mit hineingerutscht.
      for (const [x, y, g, farbe] of [[27.95, 0.62, 0.15, '#4a9aa3'], [28.3, -0.64, 0.13, '#f2ead0'], [28.62, 0.66, 0.11, '#8ccbc4'], [28.95, -0.68, 0.1, '#e8894b']] as const) k.bei(lage(x, y, 0.006, 0, 0, z() * 1.5), () => k.blatt(kasten(g * 2, g * 1.8), { farbe, muster: 'papier', linie: 0.8, linienfarbe: FUGE }));
      for (const s of [-1, 1]) k.bei(lage((V.x0 + TUNNELKNICK) / 2, s * (HALB - 0.3), 0.018, 0, 0, s < 0 ? 0 : Math.PI), () => k.fleck(FLECK.kante, (TUNNELKNICK - V.x0) / 2, 0.3, FARBE.loch, 0.34, 0.34));
    });
    k.bei(amBoden(LUKE.x, 0, (LUKE.z0 + LUKE.z1) / 2), () => {
      k.blatt(kasten(2 * LUKE.halb, LUKE.z1 - LUKE.z0), LEHM);
      for (const [x, w] of [[-0.56, 0.05], [0.02, -0.04], [0.57, 0.06]] as const) k.bei(lage(x, 0, 0.006, 0, 0, w), () => k.blatt(kasten(0.5, 0.5), { farbe: '#a7a2b0', muster: 'papier', linie: 0.8 }));
    });
    // Hinter der Luke geht es hinab, mit Leisten, damit niemand rutscht.
    k.bei(lage(TUNNELKNICK, 0, MITTE, 0, 0, -schraeg).multiply(lage(0, 0, 0, 0, -R)), () => {
      k.blatt([[0, -HALB], [weg, -HALB], [weg, HALB], [0, HALB]], LEHM);
      laeufer(0, weg - 0.75);
      for (let x = 0.3; x < weg - 0.8; x += 0.52) for (const s of [-1, 1]) k.blatt([[x, s * 0.5 - 0.1], [x + 0.09, s * 0.5 - 0.1], [x + 0.09, s * 0.5 + 0.22 * s + 0.1], [x, s * 0.5 + 0.22 * s + 0.1]], { farbe: '#8d6a4b', muster: 'dielen', linie: 0.8 }, [], 0.01);
      for (const s of [-1, 1]) k.bei(lage(weg / 2, s * (HALB - 0.3), 0.018, 0, 0, s < 0 ? 0 : Math.PI), () => k.fleck(FLECK.kante, weg / 2, 0.3, FARBE.loch, 0.34, 0.34));
    });
  });
}

// ---------------------------------------------------------------- Wände und Gewölbe

/** Längs in Stücke geteilt, damit jedes eben ist und keines über den Knick reicht. */
const STUECKE: readonly (readonly [number, number])[] = [[V.x0, LUKE.von], [LUKE.von, LUKE.bis], [LUKE.bis, TUNNELKNICK], [TUNNELKNICK, V.x1]];

function waende({ heizraum: { k, fest } }: Haus, z: Zufall): void {
  k.an(fest, () => {
    for (const s of [-1, 1] as const) for (const [a, b] of STUECKE) {
      if (s < 0 && a === LUKE.von) continue;
      const bei = s < 0 ? V.z0 : V.z1, unten: P3[] = [[a, gangboden(a), bei], [b, gangboden(b), bei]], oben: P3[] = [[b, KAEMPFER + gangboden(b), bei], [a, KAEMPFER + gangboden(a), bei]];
      flaeche(k, s < 0 ? [...unten, ...oben] : [...unten, ...oben].reverse(), PUTZ);
    }
    // Die Wangen der Luke.
    for (const [x, s] of [[LUKE.von, 1], [LUKE.bis, -1]] as const) { const p: P3[] = [[x, 0, LUKE.z1], [x, 0, LUKE.z0], [x, KAEMPFER, LUKE.z0], [x, KAEMPFER, LUKE.z1]]; flaeche(k, s > 0 ? p : p.reverse(), PUTZ); }
    // Wo der Putz ab ist, schauen die Ziegel heraus.
    for (const [s, x, y, zahl] of [[-1, 28.15, 0.1, 3], [-1, 31.5, 0.42, 2], [-1, 33.4, 0.12, 3], [1, 29.1, 0.08, 2], [1, 30.9, 0.5, 2], [1, 32.7, 0.14, 3], [1, 34.4, 0.45, 2]] as const) for (let i = 0; i < zahl; i++) for (let j = 0; j < 2; j++) {
      const a = x + i * 0.34 + j * 0.15, b = a + 0.3, u = y + j * 0.17, bei = (s < 0 ? V.z0 : V.z1) - s * 0.008, p: P3[] = [[a, u + gangboden(a), bei], [b, u + gangboden(b), bei], [b, u + 0.14 + gangboden(b), bei], [a, u + 0.14 + gangboden(a), bei]];
      flaeche(k, s < 0 ? p : p.reverse(), { farbe: einer(z, ZIEGEL), muster: 'papier', linie: 0.9, linienfarbe: FUGE });
    }
  });
}

/**
 * Oben ein halber Kreis aus Ziegeln, Reihe für Reihe. An der Luke schneiden sich zwei solche Gewölbe: Von jedem steht dort nur, was über dem anderen liegt, also läuft die Kante
 * schräg von den Ecken zur Mitte.
 */
function gewoelbe({ heizraum: { k, wand } }: Haus, z: Zufall): void {
  const quer = bogenlinie(-HALB, HALB, 10), je = 0.62;
  // Gezeigt wird die Seite nach unten.
  const stein = (p: readonly P3[]): void => flaeche(k, [...p].reverse(), { farbe: einer(z, ZIEGEL), muster: 'papier', linie: 0.9, linienfarbe: FUGE });
  k.an(wand, () => {
    for (let i = 0; i + 1 < quer.length; i++) {
      // Von Süden (+) über den Scheitel nach Norden (−), je zwei Linien, zwischen denen ein Streifen liegt.
      const [v0, y0] = quer[i]!, [v1, y1] = quer[i + 1]!, p = (x: number, v: number, y: number): P3 => [x, y + gangboden(x), MITTE + v];
      const streifen = (a0: number, a1: number, b0: number, b1: number): void => {
        const n = Math.max(1, Math.round((b0 - a0) / je)), versatz = i % 2 ? 0.5 : 0, teile = [0, ...Array.from({ length: n }, (_, j) => (j + versatz) / n).filter((t) => t > 0.05 && t < 0.95), 1];
        for (let j = 0; j + 1 < teile.length; j++) { const [s, t] = [teile[j]!, teile[j + 1]!]; stein([p(a0 + (b0 - a0) * s, v0, y0), p(a0 + (b0 - a0) * t, v0, y0), p(a1 + (b1 - a1) * t, v1, y1), p(a1 + (b1 - a1) * s, v1, y1)]); }
      };
      const nord = Math.max(v0, v1) < 1e-6;
      if (nord) { streifen(V.x0, V.x0, LUKE.x + v0, LUKE.x + v1); streifen(LUKE.x - v0, LUKE.x - v1, TUNNELKNICK, TUNNELKNICK); } else streifen(V.x0, V.x0, TUNNELKNICK, TUNNELKNICK);
      streifen(TUNNELKNICK, TUNNELKNICK, V.x1, V.x1);
    }
    // Das Gewölbe der Luke, vom Heizraum bis an die schräge Kante.
    const luke = bogenlinie(-LUKE.halb, LUKE.halb, 10);
    for (let i = 0; i + 1 < luke.length; i++) {
      const [u0, y0] = luke[i]!, [u1, y1] = luke[i + 1]!, bis = (u: number): number => MITTE - Math.abs(u);
      const p: P3[] = [[LUKE.x + u0, y0, bis(u0)], [LUKE.x + u0, y0, LUKE.z0], [LUKE.x + u1, y1, LUKE.z0], [LUKE.x + u1, y1, bis(u1)]];
      stein(p);
    }
  });
}

/** Ein Kranz aus Ziegeln um jede der drei Öffnungen, vorn vor der Wand des Raums. */
function mund(h: Haus): void {
  const dick = 0.17, luft = 0.012;
  const kranz = (k: Bastler, fest: Parameters<Bastler['an']>[0], hohe: Parameters<Bastler['an']>[0], halb: number, farben: readonly string[]): void => {
    const stein = (umriss: readonly P2[], i: number): void => { const f = papp(farben[i % farben.length]!, 1); k.bei(lage(0, 0, 0.13), () => k.platte(umriss, 0.125, f, f, f)); };
    for (const s of [-1, 1] as const) for (const [i, [u, o]] of ([[0.002, 0.3], [0.3, 0.6], [0.6, KAEMPFER]] as const).entries()) k.an(fest, () => stein(s < 0 ? [[-halb - dick, u + luft], [-halb, u + luft], [-halb, o - luft], [-halb - dick, o - luft]] : [[halb, u + luft], [halb + dick, u + luft], [halb + dick, o - luft], [halb, o - luft]], i + (s < 0 ? 0 : 2)));
    k.an(hohe, () => {
      const n = 9, r = (w: number, g: number): P2 => [(halb + g) * Math.cos(w), KAEMPFER + (V.hoch - KAEMPFER + g) * Math.sin(w)];
      for (let i = 0; i < n; i++) { const w0 = (i / n) * Math.PI + 0.01, w1 = ((i + 1) / n) * Math.PI - 0.01, m = (w0 + w1) / 2, aussen = i === 4 ? dick + 0.09 : dick; stein([r(w0, 0), r(w0, aussen), r(m, aussen), r(w1, aussen), r(w1, 0), r(m, 0)], i + 1); }
    });
  };
  // Im Bad noch aus dessen bunten Steinen, im Heizraum aus Ziegeln.
  h.badezimmer.k.bei(lage(V.x0, 0, MITTE, -R), () => kranz(h.badezimmer.k, h.badezimmer.fest, h.badezimmer.wand, HALB, ['#e8894b', '#f2ead0', '#4a9aa3', '#f2ead0']));
  // In der Garage aus Feldsteinen wie ihre Wand. Deren Loch ist eckig, dahinter macht ein Stück Mörtel es rund. Ihr `fest` reicht auch für das Alien weiter hinauf, als der Bogen hoch ist.
  const { k: g, fest } = h.garage, mitte = lage(V.x1, 0, MITTE, R);
  g.bei(mitte, () => { kranz(g, fest, fest, HALB, ['#a59eb6', '#8d86a2', '#b8b1c8']); g.an(fest, () => g.bei(lage(0, 0, 0.004), () => zwickel(g, -HALB, HALB, { farbe: '#6d6780', muster: 'papier' }))); });
  h.heizraum.k.bei(lage(LUKE.x, 0, LUKE.z0, Math.PI), () => kranz(h.heizraum.k, h.heizraum.fest, h.heizraum.wand, LUKE.halb, ZIEGEL));
}

/** Was das Alien davon sieht: den Deckel auf dem Gewölbe, bis zur Garage hinab, mit dem Weg darunter in Strichen und obenauf eine kleine Spinne, damit es weiß, wem er gehört. */
function deckel({ heizraum: { k, fest, krone } }: Haus): void {
  const z0 = LUKE.z0, z1 = V.z1 + D, x0 = V.x0, x1 = GARAGE.x0 - D, unten = SCHNITT - GARAGENTIEFE;
  k.an(krone, () => {
    k.bei(amBoden(0, SCHNITT, 0), () => k.blatt([[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]], { ...SCHNITTKANTE, linie: 1.3 }));
    flaeche(k, [[x1, SCHNITT, z1], [GARAGE.x0, unten, z1], [GARAGE.x0, unten, z0], [x1, SCHNITT, z0]], SCHNITTKANTE);
    k.bei(amBoden(0, SCHNITT + 0.012, MITTE), () => {
      const striche = (von: P2, bis: P2): void => { const l = Math.hypot(bis[0] - von[0], bis[1] - von[1]), n = Math.round(l / 0.42); for (let i = 0; i < n; i++) k.zug([0.1, 0.62].map((t): P2 => [von[0] + ((bis[0] - von[0]) * (i + t)) / n, von[1] + ((bis[1] - von[1]) * (i + t)) / n]), '#7a5a8a', 3); };
      striche([x0 + 0.1, -HALB], [x1, -HALB]); striche([x0 + 0.1, HALB], [LUKE.von, HALB]); striche([LUKE.bis, HALB], [x1, HALB]); striche([LUKE.von, HALB], [LUKE.von, HALB + D]); striche([LUKE.bis, HALB], [LUKE.bis, HALB + D]);
      k.bei(lage(LUKE.x, 0, 0.004), () => spinnchen(k, 0.42));
      // Hier hängt ihr Netz: je Ebene ein Strich quer, dazwischen Fangfäden, von Wand zu Wand.
      for (let nr = 0; nr < NETZ.ebenen; nr++) {
        const x = ebeneX(nr), b = HALB - 0.06;
        for (const [farbe, dick, hoch] of [[LASER.saum, 9, 0.004], [LASER.kern, 3.6, 0.008]] as const) {
          k.zug([[x, -b], [x + 0.05, 0], [x, b]], farbe, dick, hoch);
          if (nr + 1 < NETZ.ebenen) for (const s of [-0.62, -0.22, 0.22, 0.62]) k.zug([[x + (Math.abs(s) < 0.4 ? 0.04 : 0.02), s * b], [x + NETZ.abstand / 2, s * b * 0.82], [ebeneX(nr + 1) + (Math.abs(s) < 0.4 ? 0.04 : 0.02), s * b]], farbe, dick * 0.62, hoch);
        }
      }
    });
  });
  // Nach Süden, zur Rohrgasse hin, hört er auf: Dort sieht man die Mauer von außen. Weiter vorn gehört sie dem Bad.
  k.an(fest, () => k.bei(lage(ROHRGASSE.x0, 0, z1), () => k.blatt([[0, -0.05], [x1 - ROHRGASSE.x0, -0.05], [x1 - ROHRGASSE.x0, SCHNITT], [0, SCHNITT]], { farbe: '#e2c79a', muster: 'pappe', gross: 3 })));
}

// ---------------------------------------------------------------- Was der Spinne gehört

/** Ihr Zeichen, von oben gesehen: der runde Kopf mit den Ohren, acht Beine und zwei sehr große Augen. */
function spinnchen(k: Bastler, g: number): void {
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const w = 0.75 - i * 0.5; k.zug([[s * 0.5 * g, w * 0.5 * g], [s * 1.15 * g, (w * 1.1 + 0.3) * g], [s * 1.45 * g, (w * 1.25 - 0.15) * g]], FELL, 4.5, 0.002); }
  for (const s of [-1, 1]) k.blatt([[s * 0.2 * g, 0.62 * g], [s * 0.72 * g, 0.4 * g], [s * 0.68 * g, 1.15 * g]], { farbe: FELL, linie: 1 }, [], 0.004);
  k.blatt(kreis(0.8 * g, 16), { farbe: FELL, linie: 1.2 }, [], 0.006);
  for (const s of [-1, 1]) { k.blatt(kreis(0.33 * g, 12).map(([x, y]): P2 => [x + s * 0.34 * g, y + 0.08 * g]), { farbe: '#ffffff', licht: [0.25, 0.7] }, [], 0.01); k.blatt(kreis(0.19 * g, 10).map(([x, y]): P2 => [x + s * 0.31 * g, y + 0.05 * g]), { farbe: FARBE.tinte }, [], 0.014); }
  k.bogen(0, -0.2 * g, 0.2 * g, SEIDE, 2.4, Math.PI * 1.15, Math.PI * 1.85, 6);
}

const SOCKE: readonly P2[] = [[-0.13, 0], [-0.13, -0.3], [-0.12, -0.44], [-0.04, -0.54], [0.24, -0.56], [0.33, -0.5], [0.34, -0.42], [0.27, -0.36], [0.14, -0.33], [0.13, -0.26], [0.13, 0]];
/** Eine Socke, oben am Bund aufgehängt. Alle acht sind gleich: Ringel, Ferse und Spitze in Lila. */
function socke(k: Bastler, g: number): void {
  const p = (l: readonly P2[]): P2[] => l.map(([x, y]): P2 => [x * g, y * g]);
  k.blatt(p(SOCKE), { farbe: '#ef8a45', muster: 'stoff', linie: 1.2 });
  for (const y of [-0.15, -0.27]) k.blatt(p([[-0.125, y - 0.035], [0.125, y - 0.035], [0.125, y + 0.025], [-0.125, y + 0.025]]), { farbe: SEIDE, muster: 'stoff' }, [], 0.004);
  for (const teil of [[[-0.125, -0.07], [0.125, -0.07], [0.125, -0.005], [-0.125, -0.005]], [[-0.125, -0.38], [-0.035, -0.53], [0.03, -0.535], [-0.03, -0.38]], [[0.2, -0.55], [0.235, -0.55], [0.325, -0.5], [0.33, -0.43], [0.27, -0.37], [0.2, -0.36]]] as const) k.blatt(p(teil), { farbe: '#6d5aa8', muster: 'stoff' }, [], 0.006);
}

/** Die Leine hängt an der Südwand gegenüber der Luke, so dicht unter dem Gewölbe, dass niemand hineinläuft. */
function waescheleine({ heizraum: { k, oben } }: Haus): void {
  const z = V.z1 - 0.15, auf = (x: number): number => 1.33 + gangboden(x), [a, b] = [28.0, 31.1], nagel = papp('#8b95a1', 1);
  const durch = (x: number): number => auf(x) - 0.035 * Math.sin(((x - a) / (b - a)) * 4 * Math.PI) ** 2;
  k.an(oben, () => k.stueck(() => {
    for (const x of [a, (a + b) / 2, b]) k.bei(lage(x, auf(x), z + 0.06), () => k.quader(0.05, 0.05, 0.14, nagel));
    k.schlauch(Array.from({ length: 13 }, (_, i) => a + ((b - a) * i) / 12).map((x) => [x, durch(x), z] as const), 0.013, 4, { farbe: SEIDE, linie: 0.8 });
    for (let i = 0; i < 8; i++) {
      const x = a + 0.2 + i * 0.385;
      // Zur Mitte des Tunnels hin: Von hinten sähe man nur die Wand.
      k.bei(lage(x, durch(x) + 0.01, z - 0.025, Math.PI, 0, 0.06 * Math.sin(i * 2.3)), () => { socke(k, 0.72); k.bei(lage(0, -0.015, 0.014), () => k.quader(0.035, 0.085, 0.035, KLAMMER)); });
    }
  }));
}

/** Spinnweben in den Ecken, und an den Fäden hängt Tau, der ein wenig leuchtet. */
function netze({ heizraum: { k, oben } }: Haus, z: Zufall): void {
  // Ein Netz hängt wie eine Girlande in der Rundung: Fäden vom Gewölbe zur Mitte hin, und quer dazu drei, die von einem zum nächsten durchhängen. In der Mitte, wo der Kopf ist, hängt nichts.
  const netz = (von: number, bis: number, tief: number): void => {
    const n = 6, p = (i: number, r: number): P2 => { const w = (von + ((bis - von) * i) / n) * Math.PI, e = HALB - 0.015 - tief * r * Math.sin((i / n) * Math.PI); return [Math.cos(w) * e, KAEMPFER + Math.sin(w) * e]; };
    for (let i = 1; i < n; i++) k.zug([p(i, 0), p(i, 1)], SEIDE, 1.2);
    for (const r of [0.38, 0.7, 1]) k.zug(Array.from({ length: 2 * n + 1 }, (_, j) => p(j / 2, j % 2 ? r * 0.86 : r)), SEIDE, r === 1 ? 1.5 : 1.1);
    for (const [i, r] of [[1, 1], [2, 0.7], [3, 1], [4, 0.38], [5, 1]] as const) { const [x, y] = p(i, r), g = 0.014 + 0.008 * z(); k.blatt(kreis(g, 6).map(([u, v]): P2 => [x + u, y + v]), { farbe: TAU, licht: [0.6, 1] }, [], 0.004); }
  };
  k.an(oben, () => {
    for (const [x, von, bis, tief] of [[28.05, 0.5, 0.94, 0.34], [30.4, 0.08, 0.46, 0.3], [35.75, 0.06, 0.5, 0.34]] as const) k.bei(lage(x, gangboden(x), MITTE, -R), () => netz(von, bis, tief));
    // Zwei Fäden laufen durchs Gewölbe der Luke.
    for (const [u, t] of [[-0.5, 0.35], [0.4, 0.2]] as const) k.schlauch([[LUKE.x + u, 1.5, LUKE.z0 + 0.1], [LUKE.x + u * 0.4, 1.56, LUKE.z0 + 0.5 + t], [LUKE.x - u * 0.3, 1.68, MITTE]], 0.007, 3, { farbe: SEIDE });
  });
}

/** Lose Enden vom Lasernetz, an den Wänden entlang und um die Ecke gespannt: Sie tun niemandem etwas und verraten schon im Bad, was hier wohnt. Je einer breit und dunkel, darauf der helle. */
function laserreste({ heizraum: { k, oben } }: Haus): void {
  const faden = (p: readonly P3[]): void => {
    k.schlauch(p, 0.013, 4, { farbe: LASER.saum, licht: [0.6, 0.9] });
    k.schlauch(p.map(([x, y, z]): P3 => [x, y + 0.004, z + (z < MITTE ? 0.01 : -0.01)]), 0.007, 3, { farbe: LASER.kern, licht: [1, 1] });
    for (const [x, y, z] of [p[0]!, p[p.length - 1]!]) k.bei(lage(x, y, z), () => k.kugel(0.03, 6, { farbe: LASER.tropfen, licht: [1, 1] }));
  };
  const an = (x: number, y: number, s: -1 | 1): P3 => [x, y + gangboden(x), MITTE + s * (y <= KAEMPFER ? HALB - 0.02 : Math.cos(Math.asin(Math.min(1, (y - KAEMPFER) / (V.hoch - KAEMPFER)))) * HALB - 0.02)];
  k.an(oben, () => {
    faden([an(27.95, 1.5, -1), an(28.5, 1.28, -1), an(29.05, 1.38, -1)]);
    faden([an(28.1, 0.55, 1), an(28.9, 0.86, 1), an(29.8, 0.98, 1)]);
    faden([an(28.9, 0.86, 1), an(29.15, 0.4, 1)]);
    faden([an(31.0, 0.3, -1), an(31.35, 0.85, -1), an(31.6, 1.35, -1)]);
    faden([an(30.3, 1.2, 1), an(31.1, 0.9, 1), an(31.7, 1.25, 1)]);
    faden([an(35.3, 0.35, 1), an(35.6, 0.9, 1), an(35.85, 1.3, 1)]);
    faden([an(35.25, 1.3, -1), an(35.8, 0.7, -1)]);
  });
}

/** Vor dem Lasernetz und dahinter: Darin stieße jeder mit dem Kopf daran, der oben hindurchspringt. */
const LATERNEN = [28.6, 35.8] as const;
/** Laternen aus Nussschalen, und durch die Luke fällt die Glut aus dem Heizraum. */
function lichter({ heizraum: { k, oben, boden: b } }: Haus): void {
  k.an(b, () => k.bei(amBoden(LUKE.x, 0.022, MITTE - 0.35), () => k.fleck(FLECK.schein, 1.1, 0.95, GLUT, 0.3, 0.5)));
  k.an(oben, () => { for (const x of LATERNEN) k.stueck(() => k.bei(lage(x, V.hoch + gangboden(x), MITTE), () => {
    k.schlauch([[0, 0.02, 0], [0.01, -0.14, 0]], 0.01, 3, { farbe: SEIDE });
    k.bei(lage(0, -0.2, 0), () => { k.kugel(0.075, 8, { farbe: '#ffe2a0', licht: [0.9, 1], linie: 0.8 }, 0.07); k.bei(lage(0, 0.03, 0), () => k.drehkoerper([[0.09, -0.02], [0.08, 0.05], [0, 0.08]], 8, papp('#8d6a4b', 0.9))); });
  })); });
  k.an(oben, () => { for (const x of LATERNEN) for (const s of [-1, 1]) k.bei(lage(x, 1.0 + gangboden(x), MITTE + s * (HALB - 0.012), s < 0 ? 0 : Math.PI), () => k.fleck(FLECK.schein, 0.9, 0.6, '#ffd08a', 0.16, 0.4)); });
}

/** Über dem Bogen im Bad, neben der Heizung, ein Brettchen mit ihrem Bild. */
function schild({ badezimmer: { k, wand } }: Haus): void {
  k.an(wand, () => k.bei(lage(V.x0, 2.42, MITTE, -R), () => k.stueck(() => {
    for (const s of [-1, 1]) k.schlauch([[s * 0.34, 0.3, 0.05], [0, 0.56, 0.03]], 0.012, 3, { farbe: SEIDE, linie: 0.7 });
    k.bei(lage(0, 0, 0.07, 0, 0, 0.05), () => { const holz = papp('#8d6a4b', 1); k.platte([[-0.55, -0.3], [0.52, -0.33], [0.56, 0.3], [-0.52, 0.33]], 0.06, { farbe: '#e2c79a', muster: 'dielen', linie: 1.4 }, holz, holz); k.bei(lage(0, -0.02, 0.008), () => spinnchen(k, 0.21)); });
  })));
}
