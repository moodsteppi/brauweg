/**
 * Der kurze Gang zwischen Bad und Garage: Man läuft einfach hindurch. Die Garage liegt im Bild tiefer (ebene.ts), also ist er eine Rampe, und seine Decke fällt mit ihr. Vorn sind noch
 * die Fliesen vom Bad an der Wand und auf dem Boden, dann werden es weniger, und am Ende ist es Beton mit Rillen und Warnfarbe am Bogen.
 *
 * Die Öffnungen in den beiden Zimmerwänden macht zimmer.ts, die in den Fassaden badezimmer.ts und garage.ts. Alles hier gehört zum Bad, steht also in den Höhen der Welt.
 * Für das Alien ist der Gang oben offen wie jedes Zimmer: Seine Wände fallen vom Schnitt im Bad hinab zur Böschung der Garage, Decke und Dach sind für es nicht da.
 */
import { Matrix4, Vector3 } from 'three';

import { AUSSENWAND, GARAGE, GARAGENTIEFE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';

import { FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { alsUmriss, kasten, kreis, SCHNITT, SCHNITTKANTE, SOCKELFUELLUNG, type Haus, type Zufall } from './formen';
import { bogenlinie, gangboden, KAEMPFER } from './gangbogen';

const V = VERBINDUNG, D = AUSSENWAND, R = Math.PI / 2, LANG = V.x1 - V.x0, MITTE = (V.z0 + V.z1) / 2, BREIT = V.z1 - V.z0;
type P3 = readonly [number, number, number];
/** Längs durch den Gang gemessen: Höhe des Bodens, und wo die Wand für das Alien aufhört. In den Wänden der beiden Zimmer folgt sie deren Schnittkanten. */
const boden = (s: number): number => gangboden(V.x0 + s);
const WIESE = 0.02, SCHNITTLINIE: readonly P2[] = [[0, SCHNITT], [D, SCHNITT], [LANG - D, WIESE], [LANG, SCHNITT - GARAGENTIEFE]];
const schnittBei = (s: number): number => { const i = SCHNITTLINIE.findIndex(([x], j) => j > 0 && s <= x), [a, b] = [SCHNITTLINIE[i - 1]!, SCHNITTLINIE[i]!]; return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]); };
/** So weit reichen die Fliesen vom Bad an der Wand. Ihre Mitte liegt damit im Gang und nicht mehr bei der Wand vom Bad: Sonst verschwänden sie mit der (freiblick.ts). */
const GEFLIEST = 2.45;

const papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });
const PUTZ: Anstrich = { farbe: '#d6cbc4', muster: 'papier', gross: 2.6 }, FLIESE: Anstrich = { muster: 'bad' }, DECKE: Anstrich = { farbe: '#efe3cb', muster: 'dielen', linie: 0.7 }, BETON: Anstrich = { farbe: '#a7a2b0', muster: 'papier', gross: 2.4 };
const FUGE = '#38465e', STEINE = ['#2f6f86', '#4a9aa3', '#8ccbc4', '#f2ead0', '#e8894b', '#f0c04c'] as const, GELB = '#e9bb3c', DUNKEL = '#3b3444', KUPFER = papp('#c77b4e', 1.1), ZIEGEL = ['#cb7356', '#c2654a', '#d58462', '#b95a44', '#dc946c'] as const;

/** Eine Ebene durch drei Punkte: x vom ersten zum zweiten, und wo der dritte liegt, ist oben. */
function ebene(a: P3, b: P3, c: P3): { wo: Matrix4; hoch: number } {
  const o = new Vector3(...a), x = new Vector3(...b).sub(o).normalize(), zu = new Vector3(...c).sub(o), z = new Vector3().crossVectors(x, zu).normalize(), y = new Vector3().crossVectors(z, x);
  return { wo: new Matrix4().makeBasis(x, y, z).setPosition(o), hoch: zu.dot(y) };
}
/** Auf der Rampe: x hinab, y nach Norden, wie bei `amBoden`. Der Ursprung liegt am Bad, auf der Mitte des Gangs. */
const RAMPE = ebene([V.x0, 0, MITTE], [V.x1, -GARAGENTIEFE, MITTE], [V.x0, 0, MITTE - 1]).wo, WEG = Math.hypot(LANG, GARAGENTIEFE);

export function baueVerbindung(h: Haus, z: Zufall): void {
  rampe(h, z);
  for (const s of [-1, 1] as const) { wand(h, s); aussenwand(h, s); }
  decke(h);
  boegen(h);
  kram(h);
  dach(h, z);
}

// ---------------------------------------------------------------- Boden

function rampe(h: Haus, z: Zufall): void {
  const { k, boden: b } = h.badezimmer, halb = BREIT / 2;
  k.an(b, () => k.bei(RAMPE, () => {
    k.blatt([[0, -halb], [WEG, -halb], [WEG, halb], [0, halb]], { farbe: '#5f5a6c' }, [], -0.03);
    // Bis zur gezackten Kante liegt der Mörtel vom Bad.
    const kante: P2[] = [[1.5, -halb], [1.72, -1.0], [1.44, -0.55], [1.8, -0.1], [1.5, 0.4], [1.74, 0.9], [1.4, halb]];
    k.blatt([[0, -halb], ...kante, [0, halb]], { farbe: FUGE }, [], -0.022);
    k.blatt([...[...kante].reverse().map(([x, y]): P2 => [x + 0.02, y]), [WEG, -halb], [WEG, halb]].reverse() as P2[], BETON);
    k.zug(kante, '#6d6780', 2.4, 0.005);
    // Drei Reihen zu je sechs Steinen, so groß wie die halben im Bad.
    const e = (): number => (z() - 0.5) * 0.06, t = BREIT / 6;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) {
      const x = 0.04 + i * 0.47, y = -halb + j * t;
      k.blatt([[x + e(), y + 0.035 + e()], [x + 0.43 + e(), y + 0.035 + e()], [x + 0.43 + e(), y + t - 0.035 + e()], [x + e(), y + t - 0.035 + e()]], { farbe: STEINE[Math.floor(z() * STEINE.length)]!, muster: 'papier', gross: 2 });
    }
    // Und ein paar, die einer weiter unten in den nassen Beton gedrückt hat.
    for (const [x, y, g] of [[1.98, 0.95, 0.2], [2.15, -0.62, 0.17], [2.02, 0.12, 0.15], [2.62, -1.05, 0.14], [2.75, 0.6, 0.16], [3.3, -0.35, 0.12]] as const) k.bei(lage(x, y, 0.005, 0, 0, z() * 1.5), () => k.blatt(kasten(g * 2, g * 1.8), { farbe: STEINE[Math.floor(z() * STEINE.length)]!, muster: 'papier', gross: 2, linie: 0.8, linienfarbe: '#6d6780' }));
    // Rillen, damit niemand rutscht.
    for (let x = 2.35; x < WEG - 0.2; x += 0.34) k.zug([[x, -halb + 0.3], [x + 0.03, 0], [x, halb - 0.3]], '#77718a', 3.2, 0.005);
    for (const s of [-1, 1]) k.bei(lage(WEG / 2, s * (halb - 0.55), 0.014, 0, 0, s < 0 ? 0 : Math.PI), () => k.fleck(FLECK.kante, WEG / 2, 0.55, FARBE.loch, 0.3, 0.3));
  }));
}

// ---------------------------------------------------------------- Wände, Decke und Bögen

/** Vor der Wand stehend; `s`: −1 im Norden, 1 im Süden. Gezeichnet wird immer vom Bad zur Garage, im Süden also gespiegelt. */
const vorWand = (s: -1 | 1): Matrix4 => (s < 0 ? lage(V.x0, 0, V.z0) : lage(V.x0, 0, V.z1, Math.PI));
const seitig = (s: -1 | 1, p: readonly P2[]): P2[] => (s < 0 ? [...p] : p.map(([x, y]): P2 => [-x, y]).reverse());

function wand(h: Haus, s: -1 | 1): void {
  const { k, fest, wand: hohe } = h.badezimmer, oben = (x: number): number => KAEMPFER + boden(x);
  k.an(fest, () => k.bei(vorWand(s), () => {
    k.blatt(seitig(s, [[0, 0], [LANG, boden(LANG)], ...[...SCHNITTLINIE].reverse()]), PUTZ);
    k.blatt(seitig(s, [[0, 0], [GEFLIEST + 0.1, boden(GEFLIEST + 0.1)], [2.3, -0.6], [2.5, -0.25], [2.35, 0.05], [GEFLIEST, schnittBei(GEFLIEST)], [D, SCHNITT], [0, SCHNITT]]), FLIESE, [], 0.012);
  }));
  k.an(hohe, () => k.bei(vorWand(s), () => {
    k.blatt(seitig(s, [...SCHNITTLINIE, [LANG, oben(LANG)], [0, oben(0)]]), PUTZ);
    const rand: P2[] = [[GEFLIEST, schnittBei(GEFLIEST)], [2.6, 0.7], [2.3, 1.1], [2.55, 1.5], [2.28, 1.9], [2.5, 2.3], [2.32, oben(2.32)]];
    k.blatt(seitig(s, [[0, SCHNITT], [D, SCHNITT], ...rand, [0, oben(0)]]), FLIESE, [], 0.012);
    k.zug(seitig(s, rand), FUGE, 2.2, 0.018);
    // Ein Riss im Putz.
    k.zug(seitig(s, [[2.95, oben(2.95)], [3.05, 1.7], [2.85, 1.35], [3.1, 1.0]]), '#8d8478', 2.4, 0.006);
  }));
  // Was dazwischen liegt: für das Alien die Schnittfläche, und wenn die Wand der Kamera im Weg ist, eine Böschung von der Rampe zur Wiese. Sie ist in keinem der Kästen aus freiblick.ts.
  const innen = s < 0 ? V.z0 : V.z1, aussen = innen + s * D, flaeche = (y0: (x: number) => number, y1: (x: number) => number): void => {
    const [a, b] = [D, LANG - D], quer = s < 0 ? [aussen, innen] : [innen, aussen], hoehe = s < 0 ? [y1, y0] : [y0, y1];
    // Zwei Dreiecke, denn innen fällt sie, und außen vielleicht nicht.
    const ecke = (x: number, i: 0 | 1): P3 => [V.x0 + x, hoehe[i]!(x), quer[i]!];
    for (const [p, q, r] of [[ecke(a, 1), ecke(b, 1), ecke(b, 0)], [ecke(a, 1), ecke(b, 0), ecke(a, 0)]] as const) { const e = ebene(p, q, r), l = new Vector3(...q).distanceTo(new Vector3(...p)), v = new Vector3(...r).sub(new Vector3(...p)); k.bei(e.wo, () => k.blatt([[0, 0], [l, 0], [v.dot(new Vector3().setFromMatrixColumn(e.wo, 0)), e.hoch]], SCHNITTKANTE)); }
  };
  k.an(h.badezimmer.krone, () => flaeche(schnittBei, schnittBei));
  k.an(fest, () => flaeche((x) => boden(x) + SOCKELFUELLUNG, () => -0.05));
}

/** Von außen dieselbe Pappe wie die Häuser links und rechts, bis unter das kleine Dach. */
function aussenwand({ garten: { k, fest, wand: hohe } }: Haus, s: -1 | 1): void {
  const pappe: Anstrich = { farbe: '#e2c79a', muster: 'pappe', gross: 3 }, z = s < 0 ? V.z0 - D : V.z1 + D, hier = s < 0 ? lage(V.x0, 0, z, Math.PI) : lage(V.x0, 0, z);
  const p = (l: readonly P2[]): P2[] => (s < 0 ? l.map(([x, y]): P2 => [-x, y]).reverse() : [...l]);
  k.an(fest, () => k.bei(hier, () => k.blatt(p([[D, -0.05], [LANG - D, -0.05], [LANG - D, WIESE], [D, SCHNITT]]), pappe)));
  k.an(hohe, () => k.bei(hier, () => { k.blatt(p([[D, SCHNITT], [LANG - D, WIESE], [LANG - D, DACH.wand], [D, DACH.wand]]), pappe); k.zug(p([[D, 2.6], [LANG - D, 2.6]]), FARBE.tinte, 1, 0.01); }));
}

/** Die Bretter der Decke, eines neben dem anderen über den Bogen. `teil`: ein Stück davon, längs gemessen, ein wenig davor. */
function bogenbretter(k: Bastler, anstrich: (i: number) => Anstrich, teil?: readonly [number, number]): void {
  const linie = bogenlinie(V.z0, V.z1).reverse();
  for (let i = 0; i + 1 < linie.length; i++) {
    const [z0, y0] = linie[i]!, [z1, y1] = linie[i + 1]!, { wo, hoch } = ebene([V.x0, y0, z0], [V.x1, y0 - GARAGENTIEFE, z0], [V.x0, y1, z1]), schraeg = new Vector3(0, y1 - y0, z1 - z0).dot(new Vector3().setFromMatrixColumn(wo, 0));
    const [a, b] = teil ?? [0, LANG], je = WEG / LANG;
    k.bei(wo, () => k.blatt([[a * je, 0], [b * je, 0], [b * je + schraeg, hoch], [a * je + schraeg, hoch]], anstrich(i), [], teil ? 0.008 : 0));
  }
}
function decke({ badezimmer: { k, wand: hohe } }: Haus): void { k.an(hohe, () => bogenbretter(k, () => DECKE)); }

function boegen(h: Haus): void {
  const { k, fest, wand: hohe } = h.badezimmer;
  // Zur Garage hin gelb und schwarz, so weit innen, dass davor nichts im Weg steht.
  const [a, b] = [LANG - 0.38, LANG - 0.04], hoch = KAEMPFER / 12, warn = (i: number): Anstrich => ({ farbe: i % 2 ? DUNKEL : GELB, muster: 'stift' });
  k.an(hohe, () => bogenbretter(k, warn, [a, b]));
  for (const s of [-1, 1] as const) for (let i = 0; i < 12; i++) k.an(i < 3 ? fest : hohe, () => k.bei(vorWand(s), () => k.blatt(seitig(s, [[a, boden(a) + i * hoch], [b, boden(b) + i * hoch], [b, boden(b) + (i + 1) * hoch], [a, boden(a) + (i + 1) * hoch]]), warn(i + 1), [], 0.02)));
  // Zum Bad hin ein Kranz aus bunten Steinen, oben breiter als an den Seiten: Dort steht gleich daneben die Heizung.
  const stein = (umriss: readonly P2[], i: number): void => { const f = papp(['#e8894b', '#f2ead0', '#4a9aa3', '#f2ead0'][i % 4]!, 1.1); k.bei(lage(0, 0, 0.13), () => k.platte(umriss, 0.125, f, f, f)); }, dick = 0.2, luft = 0.012;
  k.bei(lage(V.x0, 0, 0, -R), () => {
    for (const s of [-1, 1] as const) {
      const an = s < 0 ? V.z0 : V.z1, [p, q] = s < 0 ? [an - dick, an] : [an, an + dick];
      for (const [i, [u, o]] of ([[0.002, 0.45], [0.45, SCHNITT], [SCHNITT, 1.6], [1.6, 2.3], [2.3, 3], [3, KAEMPFER]] as const).entries()) k.an(o > SCHNITT ? hohe : fest, () => stein([[p, u + luft / 2], [q, u + luft / 2], [q, o - luft / 2], [p, o - luft / 2]], i + (s < 0 ? 0 : 2)));
    }
    k.an(hohe, () => {
      const n = 11, innen = (w: number): P2 => [MITTE + (BREIT / 2) * Math.cos(w), KAEMPFER + (V.hoch - KAEMPFER) * Math.sin(w)];
      const aussen = (w: number): P2 => { const [x, y] = innen(w), d = dick + 0.24 * Math.sin(w), nx = Math.cos(w) * (V.hoch - KAEMPFER), ny = Math.sin(w) * (BREIT / 2), l = Math.hypot(nx, ny); return [x + (nx / l) * d, y + (ny / l) * d]; };
      for (let i = 0; i < n; i++) { const w0 = (i / n) * Math.PI + 0.008, w1 = ((i + 1) / n) * Math.PI - 0.008, m = (w0 + w1) / 2; stein([innen(w0), aussen(w0), aussen(m), aussen(w1), innen(w1), innen(m)], i + 1); }
    });
  });
}

// ---------------------------------------------------------------- Was darin hängt

function kram({ badezimmer: { k, wand: hohe } }: Haus): void {
  k.an(hohe, () => {
    // Eine Wäscheleine, dicht an der Wand und so hoch, dass niemand hineinläuft.
    k.stueck(() => k.bei(lage(V.x0, 0, V.z0 + 0.16), () => {
      const auf = (x: number): number => 3.5 + boden(x) * 0.7 - 0.16 * Math.sin(((x - 0.5) / 2.4) * Math.PI);
      for (const x of [0.5, 2.9]) k.bei(lage(x, auf(x), -0.08), () => k.quader(0.09, 0.09, 0.16, papp('#8b95a1', 1)));
      k.schlauch([0.5, 1.1, 1.7, 2.3, 2.9].map((x) => [x, auf(x) + 0.04, 0] as const), 0.018, 4, { farbe: '#f2ead0', linie: 0.9 });
      const socke: P2[] = [[-0.13, 0], [-0.13, -0.42], [-0.05, -0.56], [0.28, -0.56], [0.34, -0.44], [0.13, -0.34], [0.13, 0]];
      for (const [x, farbe, ring] of [[0.86, '#d9583f', '#fbf4e0'], [1.24, '#d9583f', '#fbf4e0'], [2.42, '#4f86c8', '#f0c04c']] as const) k.bei(lage(x, auf(x) + 0.03, 0.03, 0, 0, 0.05 * Math.sin(x * 9)), () => {
        k.blatt(socke, { farbe, muster: 'stoff', linie: 1.3 });
        for (const y of [-0.06, -0.2]) k.blatt([[-0.12, y - 0.07], [0.12, y - 0.07], [0.12, y], [-0.12, y]], { farbe: ring, muster: 'stoff' }, [], 0.004);
        k.bei(lage(0, -0.02, 0.02), () => k.quader(0.05, 0.12, 0.05, { farbe: '#cfa878', linie: 0.8 }));
      });
      k.bei(lage(1.82, auf(1.82) + 0.03, 0.03), () => { k.blatt([[-0.28, 0], [-0.29, -0.52], [0.27, -0.56], [0.28, 0]], { farbe: '#8fcdc8', muster: 'stoff', linie: 1.3 }); for (const y of [-0.4, -0.46]) k.zug([[-0.27, y], [0.27, y - 0.03]], '#fbf4e0', 3, 0.004); for (const x of [-0.2, 0.2]) k.bei(lage(x, -0.02, 0.02), () => k.quader(0.05, 0.12, 0.05, { farbe: '#cfa878', linie: 0.8 })); });
    }));
    // Gegenüber das Rohr, das die Heizung mit der Garage verbindet, mit einem Rad zum Zudrehen.
    k.stueck(() => {
      const auf = (x: number): number => 3.15 + boden(x), bei = V.z1 - 0.17;
      k.schlauch([[V.x0 + 0.24, auf(0.24), V.z1 - 0.01], [V.x0 + 0.26, auf(0.26), bei], [V.x0 + 2, auf(2), bei], [V.x0 + 3.52, auf(3.52), bei], [V.x0 + 3.54, auf(3.54), V.z1 - 0.01]], 0.085, 6, KUPFER);
      for (const x of [0.9, 3.0]) k.bei(lage(V.x0 + x, auf(x) - 0.12, V.z1 - 0.13), () => k.quader(0.1, 0.24, 0.24, papp('#8b95a1', 1)));
      k.bei(lage(V.x0 + 1.95, auf(1.95), bei - 0.2, Math.PI), () => { k.schlauch([[0, 0, -0.2], [0, 0, 0]], 0.05, 6, KUPFER); k.schlauch([...kreis(0.2, 10), [0.2, 0] as P2].map(([x, y]) => [x, y, 0] as const), 0.035, 4, papp('#d9583f', 1)); for (let i = 0; i < 3; i++) k.bei(lage(0, 0, 0, 0, 0, (i / 3) * Math.PI), () => k.quader(0.05, 0.36, 0.04, papp('#d9583f', 0.8))); });
    });
    // Und oben eine Lampe hinter Draht.
    k.stueck(() => k.bei(lage(V.x0 + 2.05, V.hoch + boden(2.05), MITTE, 0, 0, -Math.atan2(GARAGENTIEFE, LANG)), () => {
      k.bei(lage(0, -0.09, 0), () => k.quader(0.5, 0.08, 0.34, papp('#6d6780', 1.1)));
      k.bei(lage(0, -0.17, 0), () => k.kugel(0.17, 8, { farbe: '#ffe9ad', licht: [0.55, 0.95], linie: 0.9 }, 0.15));
      for (const dreh of [0, R]) k.bei(lage(0, -0.09, 0, dreh), () => k.schlauch([[-0.21, 0, 0], [-0.2, -0.16, 0], [0, -0.27, 0], [0.2, -0.16, 0], [0.21, 0, 0]], 0.018, 4, papp('#6d6780', 0.8)));
    }));
    // Über dem Bogen im Bad ein Schild: Dahinter steht ein Raumschiff.
    k.bei(lage(V.x0, 5.86, MITTE, -R), () => k.stueck(() => {
      k.bei(lage(0, 0, 0.1), () => { k.platte([[-1.02, -0.4], [0.72, -0.44], [1.12, 0], [0.74, 0.42], [-1, 0.38]], 0.08, { farbe: '#cfa878', muster: 'dielen', linie: 1.6 }, papp('#8d6a4b'), papp('#8d6a4b')); });
      k.bei(lage(-0.1, 0, 0.104, 0, 0, -0.5), () => {
        k.blatt([[-0.13, -0.24], [0.13, -0.24], [0.16, 0.05], [0, 0.34], [-0.16, 0.05]], { farbe: '#fbf4e0', linie: 1.3 }); k.blatt([[-0.16, 0.05], [0.16, 0.05], [0, 0.34]], { farbe: '#d9583f' }, [], 0.004); k.blatt(kreis(0.06, 10), { farbe: '#4f86c8', linie: 1 }, [], 0.006);
        for (const s of [-1, 1]) k.blatt([[s * 0.13, -0.06], [s * 0.26, -0.27], [s * 0.13, -0.22]], { farbe: '#d9583f', linie: 1.1 });
        k.blatt([[-0.08, -0.25], [0, -0.42], [0.08, -0.25]], { farbe: '#f0c04c', linie: 1 });
      });
    }));
  });
}

// ---------------------------------------------------------------- Das kleine Dach

/** Sein First läuft von Haus zu Haus, zu beiden Seiten fällt es ein Stück über die Wand hinaus. */
const DACH = { wand: 5.3, traufe: 5.16, first: 6.5, ueber: 0.42 } as const;
function dach({ garten: { k, wand: hohe } }: Haus, z: Zufall): void {
  const [x0, x1] = [V.x0 + D + 0.03, V.x1 - D - 0.03], weit = BREIT / 2 + D + DACH.ueber, hang = Math.hypot(weit, DACH.first - DACH.traufe), reihen = 4, je = 5, b = (x1 - x0) / je, l = hang / reihen;
  k.an(hohe, () => {
    for (const s of [-1, 1] as const) {
      const rand = MITTE + s * weit, { wo } = s > 0 ? ebene([x0, DACH.traufe, rand], [x1, DACH.traufe, rand], [x0, DACH.first, MITTE]) : ebene([x1, DACH.traufe, rand], [x0, DACH.traufe, rand], [x1, DACH.first, MITTE]);
      k.bei(wo, () => {
        k.blatt([[0, 0], [x1 - x0, 0], [x1 - x0, hang], [0, hang]], { farbe: '#cfa878', muster: 'dielen', linie: 1 }, [], 0, true);
        // Unten steht jeder Ziegel auf dem darunter, oben liegt er auf den Latten.
        for (let i = 0; i < reihen; i++) for (let j = 0; j < je; j++) k.bei(lage((j + 0.5) * b, i * l - 0.08, 0.1, 0, -0.07), () => { const g = b / 2; k.blatt([[-g, 0.1], [-g * 0.5, 0.02], [0, 0], [g * 0.5, 0.02], [g, 0.1], [g, l + 0.1], [-g, l + 0.1]], { farbe: ZIEGEL[Math.floor(z() * ZIEGEL.length)]!, muster: 'stift', linie: 1.1 }); });
      });
    }
    k.schlauch([[x0, DACH.first + 0.08, MITTE], [x1, DACH.first + 0.08, MITTE]], 0.13, 6, { farbe: '#b3523f', muster: 'stift', linie: 1.2 });
  });
}
