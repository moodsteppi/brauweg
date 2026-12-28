/**
 * Das Haus: alle Maße und die reine Geometrie darüber. Server, Vorhersage, Szene und Bots lesen dieselben Listen, damit
 * niemand gegen etwas läuft, das er nicht sieht.
 *
 *   x 0                       34              50 Klappe      68
 * z 0  +-----------------------+---------------^-------------+
 *      |  Schlafzimmer        ())             Werkstatt      |
 *      |  (Bett, Schnee)    z 8 Tür            (Farbe)       |
 * z 19 v Luke               z 16                             |
 * z 23 +-()----------- Tür ----+----------- Tür -------()----+
 * z 29 < Gitter (Sofa)  x 21-29|          x 46-54            > z 26 Fenster (über die Kommode)
 *      |   +--------+          |                             |
 *      |   | Haus   |        z 31        Küche               |
 *      |   | der    =          Tür       (Schnee, Mehl)      |
 *      |   | Leute  |        z 39                            |
 *      |   +--------+         ())                            |
 * z 46 +----------- Wohnzimmer +-----------------------------+
 *
 * Alles gehört dem Alien und ist für es gebaut: vier riesige Zimmer im Ring, je zwei verbunden durch eine offene Tür. Im Wohnzimmer
 * steht das kleine Haus der Menschen; von dort brechen sie aus. () sind Mauselöcher, dazu kommen Tunnel unter dem Boden (tunnel.ts): Wege,
 * die nur nimmt, wer klein ist. Rund ums Haus liegt der Garten (grund.ts). Alles steht auf einem Boden der Höhe 0. Was das Alien hochheben oder wegwehen kann, sind DINGE: Sie
 * stehen am Anfang dort, wo die Liste sagt, danach, wo das Alien sie hingestellt hat, und nach einem Faustschlag gar nicht mehr. Auch
 * die Wände des kleinen Hauses gehen so kaputt, Stück für Stück.
 */
import { AUSSENWAENDE, AUSSENWAND, GARTENTUEREN, GRUND, HANDWAENDE, HINDERNISSE, INNEN, UMRISS, drinnen } from './grund.js';
import { LOECHER, TIEFE, untenDrin } from './tunnel.js';
import type { DingArt, DingStand, Durchgang, DurchgangArt, Flaeche, Gang, GlasNr, Hausstand, Punkt, Punkt3, Raum, Rechteck, SpielArt } from './typen.js';
import { DURCHGANG, KANTE, MENSCH } from './werte.js';

export { AUSSENWAND, GRUND, INNEN, drinnen } from './grund.js';
export { TIEFE, untenDrin } from './tunnel.js';

/** Das kleine Haus der Menschen im Wohnzimmer. Hier fängt jede Runde an. */
export const KLEINHAUS = { x0: 5, x1: 21, z0: 31, z1: 43 } as const;
/** Die Wände des kleinen Hauses: höher, als sich jemand vom höchsten Möbel darin hinaufziehen kann. Die Hand kommt darüber. */
export const WAND = { dicke: 0.4, hoehe: 3.2 } as const;
/** Die Mauern zwischen den Zimmern des Alien, in der Mitte über Kreuz. Darüber kommt niemand, auch die Hand nicht. */
export const MAUER = { x: 34, z: 23, dicke: 1.2, hoehe: 12 } as const;

/** So viel Spiel hat jeder Höhenvergleich, sonst entscheidet die Rundung. */
const EPS = 1e-6;

export const klemme = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });

// ---------------------------------------------------------------- Die vier Zimmer des Alien

/** Ein Durchbruch in einer der beiden Mauern: `achse` x heißt, die Mauer steht bei x und der Durchbruch reicht in z von `von` bis `bis`. */
export interface Durchbruch { achse: 'x' | 'z'; von: number; bis: number }
/** Hier geht das Alien durch: So breit, dass Hand und Körper nicht zielen müssen. */
export const TUEREN: readonly Durchbruch[] = [
  { achse: 'x', von: 8, bis: 16 }, { achse: 'x', von: 31, bis: 39 }, { achse: 'z', von: 21, bis: 29 }, { achse: 'z', von: 46, bis: 54 },
];
/** Hier nur, wer klein ist. In der Mauer selbst sieht und greift einen niemand. */
export const MAUSELOECHER: readonly Durchbruch[] = [
  { achse: 'x', von: 3, bis: 4.3 }, { achse: 'x', von: 42.4, bis: 43.7 }, { achse: 'z', von: 2.2, bis: 3.5 }, { achse: 'z', von: 60, bis: 61.3 },
];
export const LOCHHOEHE = 1.6;

/** In welchem Zimmer; null außerhalb des Hauses. Die Mauer selbst gehört je zur Hälfte zu beiden Seiten. */
export function raumBei(x: number, z: number): Raum | null {
  if (x < INNEN.x0 || x > INNEN.x1 || z < INNEN.z0 || z > INNEN.z1) return null;
  return z < MAUER.z ? (x < MAUER.x ? 'schlafzimmer' : 'werkstatt') : x < MAUER.x ? 'wohnzimmer' : 'kueche';
}
export const imKleinhaus = (x: number, z: number): boolean => x > KLEINHAUS.x0 && x < KLEINHAUS.x1 && z > KLEINHAUS.z0 && z < KLEINHAUS.z1;
/** Steckt in einem Mauseloch. */
export const inMauer = (x: number, z: number): boolean => MAUSELOECHER.some((l) => {
  const [quer, laengs] = l.achse === 'x' ? [x - MAUER.x, z] : [z - MAUER.z, x];
  return Math.abs(quer) <= MAUER.dicke / 2 && laengs > l.von && laengs < l.bis;
});

/** Wo die Strecke von a nach b die Mauer dieser Achse schneidet, längs gemessen; null = gar nicht. */
function schnitt(a: Punkt, b: Punkt, achse: 'x' | 'z'): number | null {
  const [qa, qb, la, lb, bei] = achse === 'x' ? [a.x, b.x, a.z, b.z, MAUER.x] : [a.z, b.z, a.x, b.x, MAUER.z];
  return (qa < bei) === (qb < bei) ? null : la + ((lb - la) * (bei - qa)) / (qb - qa);
}
const durchTuer = (l: number, achse: 'x' | 'z', rand: number): boolean => TUEREN.some((t) => t.achse === achse && l > t.von + rand && l < t.bis - rand);
/** Die Mauern enden an der Außenwand: Was die Strecke draußen schneidet, zählt nicht. */
const vorbeiAnMauern = (a: Punkt, b: Punkt, rand: number): boolean => (['x', 'z'] as const).every((achse) => {
  const l = schnitt(a, b, achse);
  return l === null || l < 0 || l > (achse === 'x' ? INNEN.z1 : INNEN.x1) || durchTuer(l, achse, rand);
});
/** Führt die Strecke von drinnen nach draußen durch diese Gartentür, an beiden Seiten der Wand innerhalb des Rahmens? */
const durchGartentuer = (t: (typeof GARTENTUEREN)[number], drin: Punkt, aussen: Punkt, rand: number): boolean => {
  const [qa, qb, la, lb] = t.achse === 'x' ? [drin.x, aussen.x, drin.z, aussen.z] : [drin.z, aussen.z, drin.x, aussen.x];
  return (qb - t.bei) * t.seite >= 0 && [t.bei, t.bei + t.seite * AUSSENWAND].every((bei) => {
    if ((qb - bei) * t.seite <= 0 && bei !== t.bei) return true;
    const l = qa === qb ? la : la + ((lb - la) * (bei - qa)) / (qb - qa);
    return l > t.von + rand && l < t.bis - rand;
  });
};
/** Schneidet die Strecke dieses Rechteck? */
function trifft(a: Punkt, b: Punkt, r: { x0: number; x1: number; z0: number; z1: number }): boolean {
  let ab = 0, bis = 1;
  for (const [p, d, u, o] of [[a.x, b.x - a.x, r.x0, r.x1], [a.z, b.z - a.z, r.z0, r.z1]] as const) {
    if (d === 0) { if (p <= u || p >= o) return false; continue; }
    const t0 = (u - p) / d, t1 = (o - p) / d;
    ab = Math.max(ab, Math.min(t0, t1));
    bis = Math.min(bis, Math.max(t0, t1));
  }
  return ab < bis - 1e-9;
}
/**
 * Steht keine Mauer dazwischen? Durch eine Tür hindurch sieht das Alien, durch ein Mauseloch nicht, und in den Garten nur durch die drei
 * Gartentüren. `rand`: so weit muss es vom Türrahmen wegbleiben.
 */
export function freieSicht(a: Punkt, b: Punkt, rand = 0): boolean {
  const da = drinnen(a), db = drinnen(b);
  if (da && db) return vorbeiAnMauern(a, b, rand);
  if (!da && !db) return !trifft(a, b, INNEN);
  const [drin, aussen] = da ? [a, b] : [b, a];
  return GARTENTUEREN.some((t) => durchGartentuer(t, drin, aussen, rand)) && vorbeiAnMauern(drin, aussen, rand);
}

/** So weit bleibt die Hand vom Türrahmen weg. */
const TUERRAND = 1.2;
/** Der kürzeste Weg der Hand und wohin sie darauf als Erstes muss. Gegenüber liegt hinter zwei Türen, mehr braucht es nie. */
function kuerzester(ort: Punkt, ziel: Punkt, tueren: number): { weit: number; erst: Punkt } {
  if (freieSicht(ort, ziel, TUERRAND)) return { weit: Math.hypot(ziel.x - ort.x, ziel.z - ort.z), erst: ziel };
  let bester = { weit: Infinity, erst: ziel };
  if (tueren === 0) return bester;
  for (const t of TUEREN) {
    const x = t.achse === 'x', hier = (x ? ort.x - MAUER.x : ort.z - MAUER.z) < 0 ? -1 : 1;
    const punkt = (weit: number, l: number): Punkt => (x ? { x: MAUER.x + weit, z: l } : { x: l, z: MAUER.z + weit });
    // Die Tür muss an das Zimmer grenzen, in dem die Hand gerade ist.
    if (schnitt(ort, punkt(hier, (t.von + t.bis) / 2), x ? 'z' : 'x') !== null) continue;
    const l = klemme(schnitt(ort, ziel, t.achse) ?? (x ? ziel.z : ziel.x), t.von + TUERRAND, t.bis - TUERRAND), mitte = punkt(0, l);
    const weit = Math.hypot(mitte.x - ort.x, mitte.z - ort.z) + kuerzester(punkt(-hier * 1e-3, l), ziel, tueren - 1).weit;
    // Hinter die Tür gezielt, damit sie nicht in jeder abbremst. Neben dem Rahmen erst davor, sonst schrammte sie an der Mauer entlang.
    if (weit < bester.weit) bester = { weit, erst: freieSicht(ort, punkt(-hier * 3, l), TUERRAND / 2) ? punkt(-hier * 3, l) : punkt(hier * 1.6, l) };
  }
  return bester;
}
/** Um diese Ecken geht es draußen; unten schließt der Zaun mit dem Haus ab. */
const HAUSECKEN: readonly Punkt[] = [{ x: UMRISS.x0 - 1.2, z: UMRISS.z0 - 1.2 }, { x: UMRISS.x1 + 1.2, z: UMRISS.z0 - 1.2 }];
type Handpfad = { weit: number; erst: Punkt };
const entfernung = (a: Punkt, b: Punkt): number => Math.hypot(b.x - a.x, b.z - a.z);
/** Von einer Stelle im Garten zu einer anderen, notfalls um die Ecken des Hauses. */
function aussenherum(ort: Punkt, ziel: Punkt, ecken = 2): Handpfad {
  if (!trifft(ort, ziel, UMRISS)) return { weit: entfernung(ort, ziel), erst: ziel };
  let bester: Handpfad = { weit: Infinity, erst: ziel };
  if (ecken === 0) return bester;
  for (const e of HAUSECKEN) {
    if (entfernung(ort, e) < 0.6 || trifft(ort, e, UMRISS)) continue;
    const weit = entfernung(ort, e) + aussenherum(e, ziel, ecken - 1).weit;
    if (weit < bester.weit) bester = { weit, erst: e };
  }
  return bester;
}
/**
 * Noch in einer Gartentür oder dicht daneben, und geradeaus stieße sie an den Rahmen: Dann geht es erst ein Stück weiter, hinaus oder
 * hinein. Ohne das schöbe die Mauer sie in die Tür zurück, und sie pendelte dort.
 */
function ausDerTuer(ort: Punkt, ziel: Punkt, hinein: boolean): Punkt | null {
  const rand = WANDNAH + 0.05;
  for (const t of GARTENTUEREN) {
    const x = t.achse === 'x', teile = (p: Punkt): [number, number] => (x ? [(p.x - t.bei) * t.seite, p.z] : [(p.z - t.bei) * t.seite, p.x]), [q0, l0] = teile(ort), [q1, l1] = teile(ziel);
    if (q0 <= -rand || q0 >= AUSSENWAND + rand || l0 < t.von || l0 > t.bis) continue;
    const grenze = hinein ? -rand : AUSSENWAND + rand, dort = (hinein ? q1 >= grenze : q1 <= grenze) ? l1 : l0 + ((l1 - l0) * (grenze - q0)) / (q1 - q0);
    if (dort > t.von + rand && dort < t.bis - rand) return null;
    const weiter = t.bei + t.seite * (hinein ? -1.6 : AUSSENWAND + 1.6), l = klemme(l0, t.von + 1, t.bis - 1);
    return x ? { x: weiter, z: l } : { x: l, z: weiter };
  }
  return null;
}
function handpfad(ort: Punkt, ziel: Punkt): Handpfad {
  const da = drinnen(ort), dort = drinnen(ziel);
  if (da === dort) {
    const weiter = (von: Punkt): Handpfad => (da ? kuerzester(von, ziel, 2) : aussenherum(von, ziel)), vor = ausDerTuer(ort, ziel, da);
    return vor ? { weit: entfernung(ort, vor) + weiter(vor).weit, erst: vor } : weiter(ort);
  }
  if (freieSicht(ort, ziel, TUERRAND)) return { weit: entfernung(ort, ziel), erst: ziel };
  let bester: Handpfad = { weit: Infinity, erst: ziel };
  for (const t of GARTENTUEREN) {
    const x = t.achse === 'x', l = klemme(x ? (da ? ziel.z : ort.z) : (da ? ziel.x : ort.x), t.von + TUERRAND, t.bis - TUERRAND);
    const bei = (hinaus: number): Punkt => (x ? { x: t.bei + t.seite * hinaus, z: l } : { x: l, z: t.bei + t.seite * hinaus }), drin = bei(-1.6), vor = bei(AUSSENWAND + 1.6);
    const [hin, danach] = da ? [kuerzester(ort, drin, 2), aussenherum(vor, ziel)] : [aussenherum(ort, vor), kuerzester(drin, ziel, 2)];
    // Mitten in dieser Tür ist sie schon so gut wie drinnen.
    const quer = (x ? ort.x - t.bei : ort.z - t.bei) * t.seite, laengs = x ? ort.z : ort.x;
    if (!da && quer >= 0 && quer < AUSSENWAND + 1e-6 && laengs > t.von && laengs < t.bis) return { weit: entfernung(ort, drin) + danach.weit, erst: drin };
    const weit = hin.weit + entfernung(drin, vor) + danach.weit, dahinter = da ? vor : drin;
    if (weit < bester.weit) bester = { weit, erst: freieSicht(ort, dahinter, TUERRAND / 2) ? dahinter : hin.erst };
  }
  return bester;
}
/** Um einen breiten Schrank herum, wenn er auf der geraden Strecke steht: an seiner nächsten Ecke vorbei. Sonst bliebe sie an der langen Seite hängen. */
function umSchraenke(ort: Punkt, ziel: Punkt): Punkt {
  for (const f of HOHE) {
    const kanten = (rand: number): { x0: number; x1: number; z0: number; z1: number } => ({ x0: f.x - f.b / 2 - rand, x1: f.x + f.b / 2 + rand, z0: f.z - f.t / 2 - rand, z1: f.z + f.t / 2 + rand }), eng = kanten(HANDRADIUS - 0.02), weit = kanten(HANDRADIUS + 0.15);
    if (!trifft(ort, ziel, eng)) continue;
    const ecken = [weit.x0, weit.x1].flatMap((x) => [weit.z0, weit.z1].map((z) => ({ x, z }))).filter((e) => raumBei(e.x, e.z) === raumBei(f.x, f.z));
    /** Von hier bis zum Ziel, notfalls über noch eine Ecke. */
    const rest = (e: Punkt): number => (!trifft(e, ziel, eng) ? entfernung(e, ziel) : Math.min(...ecken.map((c) => (c === e || trifft(e, c, eng) || trifft(c, ziel, eng) ? Infinity : entfernung(e, c) + entfernung(c, ziel)))));
    let beste: Punkt | null = null, wert = Infinity;
    for (const e of ecken) {
      const w = trifft(ort, e, eng) || entfernung(ort, e) < 0.2 ? Infinity : entfernung(ort, e) + rest(e);
      if (w < wert) { wert = w; beste = e; }
    }
    if (beste) return beste;
  }
  return ziel;
}
/**
 * Wohin die Hand jetzt muss, um nach `ziel` zu kommen: geradeaus, sonst durch die nächste Tür, auch in den Garten und wieder herein. Der
 * Finger zeigt einfach ins andere Zimmer, und das Alien geht außen herum; ohne das klebte die Hand an der Mauer.
 */
export const handweg = (ort: Punkt, ziel: Punkt): Punkt => umSchraenke(ort, handpfad(ort, ziel).erst);
/** So weit ist es für die Hand bis dorthin. */
export const handweite = (ort: Punkt, ziel: Punkt): number => handpfad(ort, ziel).weit;

// ---------------------------------------------------------------- Was fest steht

export const unterkante = (f: Flaeche): number => f.y - f.dicke;

/** Dielen und Wiese liegen gleich hoch. */
export const BODEN: Flaeche = { id: 'boden', y: 0, dicke: 0.1, ...von(GRUND.x0, GRUND.x1, GRUND.z0, GRUND.z1) };

/** Die Stücke einer Wand zwischen ihren Öffnungen, längs gemessen. */
function stuecke(a: number, b: number, offen: readonly (readonly [number, number])[], laenge = Infinity): [number, number][] {
  const aus: [number, number][] = [];
  let ab = a;
  for (const [o0, o1] of [...[...offen].sort((p, q) => p[0] - q[0]), [b, b] as const]) {
    const n = Math.max(1, Math.round((o0 - ab) / laenge));
    for (let i = 0; i < n; i++) aus.push([ab + ((o0 - ab) * i) / n, ab + ((o0 - ab) * (i + 1)) / n]);
    ab = o1;
  }
  return aus;
}
const laengs = (achse: 'x' | 'z', bei: number, dicke: number, [a, b]: readonly [number, number]): Rechteck =>
  (achse === 'x' ? von(bei - dicke / 2, bei + dicke / 2, a, b) : von(a, b, bei - dicke / 2, bei + dicke / 2));

const durchbrueche = (achse: 'x' | 'z'): [number, number][] => [...TUEREN, ...MAUSELOECHER].filter((t) => t.achse === achse).map((t) => [t.von, t.bis]);
export const MAUERN: readonly Flaeche[] = [
  ...stuecke(INNEN.z0, INNEN.z1, durchbrueche('x')).map((s) => laengs('x', MAUER.x, MAUER.dicke, s)),
  ...stuecke(INNEN.x0, INNEN.x1, durchbrueche('z')).map((s) => laengs('z', MAUER.z, MAUER.dicke, s)),
].map((r, i) => ({ id: `mauer-${i}`, y: MAUER.hoehe, dicke: MAUER.hoehe, ...r }));

/** Ausgeschnitten in den Wänden des kleinen Hauses, man läuft einfach hindurch: drei Wege hinaus, drei von Zimmer zu Zimmer. */
export const OEFFNUNG = {
  haustuer: { achse: 'x', bei: KLEINHAUS.x1, von: 39, bis: 41 }, hintertuer: { achse: 'z', bei: KLEINHAUS.z0, von: 13, bis: 14.7 }, loch: { achse: 'x', bei: KLEINHAUS.x0, von: 40, bis: 41.3 },
  kammer: { achse: 'z', bei: 37, von: 7.6, bis: 9.3 }, stuebchen: { achse: 'z', bei: 37, von: 16, bis: 17.7 }, dazwischen: { achse: 'x', bei: 12, von: 33.2, bis: 34.9 },
} as const satisfies Record<string, Durchbruch & { bei: number }>;
/** So lang ist ein Stück Wand: Es geht als Ganzes kaputt. */
const WANDSTUECK = 2.6;
const wandzug = (achse: 'x' | 'z', bei: number, a: number, b: number): Rechteck[] =>
  stuecke(a, b, Object.values(OEFFNUNG).filter((o) => o.achse === achse && o.bei === bei && o.von >= a && o.bis <= b).map((o) => [o.von, o.bis]), WANDSTUECK).map((s) => laengs(achse, bei, WAND.dicke, s));
const W = WAND.dicke / 2;
/** Die Wände des kleinen Hauses in Stücken. Die Nummer ist die Stelle in `Hausstand.waende`; steht dort eine Zeit, ist das Stück seitdem kaputt. */
export const WAENDE: readonly Flaeche[] = [
  ...wandzug('x', KLEINHAUS.x0, KLEINHAUS.z0 - W, KLEINHAUS.z1 + W), ...wandzug('x', KLEINHAUS.x1, KLEINHAUS.z0 - W, KLEINHAUS.z1 + W),
  ...wandzug('z', KLEINHAUS.z0, KLEINHAUS.x0 + W, KLEINHAUS.x1 - W), ...wandzug('z', KLEINHAUS.z1, KLEINHAUS.x0 + W, KLEINHAUS.x1 - W),
  ...wandzug('z', 37, KLEINHAUS.x0 + W, KLEINHAUS.x1 - W), ...wandzug('x', 12, KLEINHAUS.z0 + W, 37 - W),
].map((r, i) => ({ id: `wand-${i}`, y: WAND.hoehe, dicke: WAND.hoehe, ...r }));

/**
 * Massiv und schwer: Darauf klettert man, darunter kommt niemand, und das Alien lässt es stehen. Die mit `riesen` und die letzten fünf sind
 * seine eigenen Möbel. Von Tisch und Stuhl stehen nur die Beine (`saeule`, `stuhlbein`) in den Regeln; Platte und Sitz hängen hoch
 * über allen, und nur die Menschen bekommen sie zu sehen.
 */
export type MoebelArt = 'truhe' | 'sofa' | 'lehne' | 'kommode' | 'buecher' | 'streichholz' | 'garnrolle' | 'radiergummi' | 'wuerfel' | 'schneekugel' | 'eimer'
  | 'riesensofa' | 'riesenbett' | 'riesenschrank' | 'riesenzeile' | 'riesenregal' | 'kuehlschrank' | 'nachttisch' | 'werkbank' | 'werkzeugkiste' | 'lampenfuss' | 'lampenstange' | 'saeule' | 'stuhlbein';
export interface Moebel extends Flaeche { art: MoebelArt }
/**
 * Zwei Regeln für jedes neue Möbel: Im kleinen Haus höchstens WAND.hoehe - KANTE.hoehe hoch, sonst zieht sich jemand auf eine Wand; und entweder
 * dicht an der Wand oder so weit davon weg, dass eine Figur dazwischenpasst, sonst fällt jemand in den Spalt.
 */
const moebel = (art: MoebelArt, x: number, z: number, b: number, t: number, h: number, rund = false): Moebel =>
  ({ id: '', art, x, z, b, t, y: h, dicke: h, ...(rund ? { rund } : {}) });
const beine = (art: MoebelArt, x0: number, x1: number, z0: number, z1: number, dick: number, h: number): Moebel[] =>
  [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => moebel(art, x!, z!, dick, dick, h, true));
/** Platten hoch über dem Boden: der Esstisch in der Küche, sein Stuhl und der Couchtisch. `y` ist die Oberseite. */
export const HOCHPLATTEN: readonly (Rechteck & { y: number; dicke: number; art: 'esstisch' | 'stuhl' | 'couchtisch' })[] = [
  { art: 'esstisch', y: 8, dicke: 0.7, ...von(44.6, 59.4, 29.6, 41.9) }, { art: 'stuhl', y: 4.8, dicke: 0.5, ...von(48.9, 53.6, 42, 45.8) }, { art: 'couchtisch', y: 5, dicke: 0.6, ...von(23, 32, 39, 45.6) },
];
export const MOEBEL: readonly Moebel[] = [
  // Das kleine Haus
  moebel('truhe', 13.8, 35.99, 3.0, 1.6, 1.4),
  moebel('sofa', 16.0, 41.6, 4.2, 1.2, 0.8),
  moebel('lehne', 16.0, 42.5, 4.2, 0.6, 1.4),
  moebel('buecher', 6.11, 41.95, 1.8, 1.3, 1.0),
  // Wohnzimmer
  moebel('riesensofa', 12.0, 25.6, 12.0, 4.0, 3.2),
  ...beine('saeule', 24, 31, 40, 44.6, 1, 4.4),
  moebel('lampenfuss', 31.0, 26.0, 2.6, 2.6, 0.4, true),
  moebel('lampenstange', 31.0, 26.0, 0.5, 0.5, 10, true),
  moebel('wuerfel', 23.4, 32.6, 1, 1, 1.4),
  moebel('garnrolle', 2.6, 38.8, 0.9, 0.9, 1.2, true),
  moebel('buecher', 0.9, 33.0, 1.8, 1.3, 1.0),
  // Küche. Der Kühlschrank steht offen, davor liegt der Schnee.
  moebel('kuehlschrank', 39.4, 25.6, 4.8, 4.0, 9),
  moebel('riesenzeile', 65.8, 36.0, 4.4, 14.0, 5.5),
  ...beine('saeule', 46, 58, 31, 40.5, 1.2, 7.3),
  ...beine('stuhlbein', 49.5, 53, 42.7, 45.1, 0.6, 4.3),
  moebel('kommode', 67.2, 26.0, 1.6, 2.8, 1.2),
  moebel('streichholz', 56.6, 26.4, 1.6, 0.9, 0.8),
  moebel('radiergummi', 37.4, 45.65, 1.5, 0.7, 0.6),
  // Schlafzimmer
  moebel('riesenbett', 6.0, 5.5, 12.0, 11.0, 3.2),
  moebel('nachttisch', 1.8, 12.8, 3.6, 3.6, 3.4),
  moebel('riesenschrank', 20.5, 1.7, 9.0, 3.4, 9),
  moebel('schneekugel', 28.6, 5.0, 1.7, 1.7, 1.2, true),
  moebel('wuerfel', 14.6, 10.4, 1, 1, 1.4),
  moebel('garnrolle', 31.2, 19.6, 0.9, 0.9, 1.2, true),
  // Werkstatt
  moebel('riesenregal', 40.4, 1.5, 7.6, 3.0, 9),
  moebel('werkbank', 65.8, 11.5, 4.4, 13.0, 5.5),
  moebel('werkzeugkiste', 57.6, 1.7, 5.6, 3.4, 3.4),
  moebel('eimer', 54.0, 14.2, 1.3, 1.0, 0.8),
  moebel('eimer', 43.6, 18.6, 1.3, 1.0, 0.8),
  moebel('streichholz', 57.0, 19.4, 1.6, 0.9, 0.8),
].map((m, i) => ({ ...m, id: `moebel-${i}` }));
/** Höher schwebt die Hand über nichts; was höher ist, um das greift sie herum. */
const HANDHOCH = 4.4;
/** Woran die Hand entlanggleitet, statt darüberzugehen. */
export const HANDSPERREN: readonly Flaeche[] = [...MAUERN, ...MOEBEL.filter((m) => m.y > HANDHOCH && !m.rund)];
const HOHE = HANDSPERREN.filter((f) => !MAUERN.includes(f));
/** So viel Platz braucht sie daneben; an der Außenwand weniger, sonst käme sie an niemanden vor einem Ausgang heran. */
const HANDRADIUS = 0.7, WANDNAH = 0.3;
/** Bleibt diesseits des Zauns, gleitet an Mauern entlang und um Schränke herum. Auch das Gerät führt die eigene Hand damit voraus. */
export function amHohenVorbei(p: Punkt): Punkt {
  let { x, z } = p;
  for (const f of HANDSPERREN) { const q = kreisGegen(x, z, HANDRADIUS, f); if (q) { x = q.x; z = q.z; } }
  for (const f of HANDWAENDE) { const q = kreisGegen(x, z, WANDNAH, { id: '', y: 0, dicke: 0, ...f }); if (q) { x = q.x; z = q.z; } }
  return { x: klemme(x, GRUND.x0 + WANDNAH, GRUND.x1 - WANDNAH), z: klemme(z, GRUND.z0 + WANDNAH, GRUND.z1 - WANDNAH) };
}

export const GLASMASS = { radius: 0.9, hoehe: 1.8 } as const;
/** In jedem Zimmer eines, mitten im Offenen: Das Alien hat es nie weit, und wer befreien will, muss sich zeigen. */
export const GLAESER: readonly (Punkt & { nr: GlasNr })[] = [{ nr: 0, x: 27.4, z: 34.6 }, { nr: 1, x: 52, z: 35.6 }, { nr: 2, x: 19.4, z: 12.6 }, { nr: 3, x: 49.4, z: 10.6 }];

export const STARTPLAETZE: readonly Punkt3[] = [{ x: 8.4, y: 0, z: 34.4 }, { x: 7.2, y: 0, z: 34.0 }, { x: 9.6, y: 0, z: 34.6 }];
/**
 * Wo das Alien repariert, was gerade kaputt ist: Dorthin muss es laufen (WEG.reichweite), dort steht es mit dem Rücken zum Zimmer, und dort ist seine Hand danach
 * wieder. In der Küche stehen Herd, Spüle und Mülltonnen, in der Werkstatt hängt der Sicherungskasten neben dem kippenden Regal, und an der
 * Werkbank liegen die Ersatzsicherungen; im Schlafzimmer Lichtschalter, Wäschekorb und Futternapf, im Wohnzimmer die Lampe und die Teller.
 */
export const STATIONEN: Readonly<Record<SpielArt, Punkt>> = {
  kabel: { x: 47.2, z: 5.0 }, kessel: { x: 61.0, z: 32.6 }, suppe: { x: 61.0, z: 39.4 }, socken: { x: 16.6, z: 6.8 }, fliege: { x: 28.4, z: 28.2 },
  rohr: { x: 61.0, z: 36.0 }, muell: { x: 46.2, z: 27.4 }, katze: { x: 30.0, z: 16.4 }, teller: { x: 22.4, z: 27.0 }, buecher: { x: 40.4, z: 5.2 }, lampe: { x: 61.0, z: 11.4 },
  schalter: { x: 31.0, z: 4.2 },
};
/** Hier können die Menschen selbst etwas anstellen (streich.ts), in drei verschiedenen Zimmern: Schnur am Lichtschalter, Schnur am Tellerregal, Hahn unter der Spüle. */
export const STREICHE: readonly (Punkt & { nr: number; spiel: SpielArt })[] = [
  { nr: 0, spiel: 'schalter', x: 31.4, z: 0.9 }, { nr: 1, spiel: 'teller', x: 19.8, z: 24.7 }, { nr: 2, spiel: 'rohr', x: 62.9, z: 34.6 },
];

export const KASTENMASS = { b: 0.9, t: 0.7, h: 0.5 } as const;
/** Kästchen mit Schloss, übers ganze Haus verteilt. Welche diese Runde einen Schlüssel haben, würfelt kasten.ts; die anderen stehen offen da. */
export const KAESTEN: readonly (Punkt & { nr: number })[] = [
  [19.6, 35.8], [2.2, 44.6], [32.2, 36.6], [42.4, 36.2], [61.6, 27.4], [15.2, 4.6], [30.6, 13.2], [38.4, 13.6], [60.6, 13.4],
].map(([x, z], nr) => ({ nr, x: x!, z: z! }));

/** Alles, was die ganze Runde bleibt, wo es ist. Was beweglich ist oder kaputtgeht, legt festmacher() dazu. */
export const FEST: readonly Flaeche[] = [
  BODEN, ...MAUERN, ...MOEBEL, ...AUSSENWAENDE, ...HINDERNISSE,
  // Über einem Mauseloch geht die Mauer weiter: Wer darin springt, stößt sich den Kopf.
  ...MAUSELOECHER.map((l, i): Flaeche => ({ id: `sturz-${i}`, ...laengs(l.achse, MAUER[l.achse], MAUER.dicke, [l.von, l.bis]), y: MAUER.hoehe, dicke: MAUER.hoehe - LOCHHOEHE })),
  ...KAESTEN.map((k): Flaeche => ({ id: `kasten-${k.nr}`, x: k.x, z: k.z, b: KASTENMASS.b, t: KASTENMASS.t, y: KASTENMASS.h, dicke: KASTENMASS.h })),
  ...GLAESER.map((g): Flaeche => ({ id: `glas-${g.nr}`, x: g.x, z: g.z, b: 2 * GLASMASS.radius, t: 2 * GLASMASS.radius, y: GLASMASS.hoehe, dicke: GLASMASS.hoehe, rund: true })),
];
/** Dazu das kleine Haus, solange noch alles steht. */
export const FEST_GANZ: readonly Flaeche[] = [...FEST, ...WAENDE];

// ---------------------------------------------------------------- Dinge: verstecken, heben, wegwehen

/** `heben`: Die Hand nimmt es und muss es wieder abstellen. `wehen`: Es fliegt weg, danach hat sie kurz Pause. */
export interface Dingmass { weise: 'heben' | 'wehen'; b: number; t: number; h: number; rund: boolean; /** Steht auf Beinen: Man läuft darunter und kann darauf klettern. Alles andere schluckt einen einfach. */ beine: boolean }
export const DINGMASS: Record<DingArt, Dingmass> = {
  tisch: { weise: 'heben', b: 3.4, t: 2.2, h: 1.5, rund: false, beine: true },
  bett: { weise: 'heben', b: 4.2, t: 2.4, h: 1.5, rund: false, beine: true },
  bank: { weise: 'heben', b: 3.0, t: 1.4, h: 1.4, rund: false, beine: true },
  hocker: { weise: 'heben', b: 1.7, t: 1.7, h: 1.4, rund: false, beine: true },
  karton: { weise: 'heben', b: 1.8, t: 1.8, h: 1.5, rund: false, beine: false },
  // Was das Alien herumliegen lässt: Ein Schuh ist für einen Menschen eine Höhle, eine umgedrehte Tasse eine Kuppel.
  schuh: { weise: 'heben', b: 3.6, t: 1.6, h: 1.6, rund: false, beine: false },
  tasse: { weise: 'heben', b: 2.0, t: 2.0, h: 1.6, rund: true, beine: false },
  kissen: { weise: 'heben', b: 3.0, t: 2.2, h: 1.4, rund: false, beine: false },
  busch: { weise: 'wehen', b: 2.1, t: 2.1, h: 1.6, rund: true, beine: false },
  papier: { weise: 'wehen', b: 2.0, t: 2.0, h: 1.4, rund: true, beine: false },
  zeitung: { weise: 'wehen', b: 2.3, t: 1.7, h: 1.4, rund: false, beine: false },
};
/** So dick ist eine Platte auf Beinen. Darunter bleibt Platz für eine stehende Figur. */
export const PLATTE = 0.2;
export const BEIN = { radius: 0.12, einzug: 0.26 } as const;

export interface Ding extends Punkt { nr: number; art: DingArt }
const ding = (art: DingArt, x: number, z: number): Omit<Ding, 'nr'> => ({ art, x, z });
/** Wo die Dinge am Anfang stehen. Von jeder freien Stelle aus ist eines höchstens VERSTECKWEITE entfernt; das prüft jagd-arena.test.ts. */
export const DINGE: readonly Ding[] = [
  // Das kleine Haus: Möbel in der Größe der Leute
  ding('karton', 10.0, 32.4), ding('zeitung', 6.8, 32.2), ding('bett', 18.0, 33.1), ding('tisch', 10.6, 40.2), ding('hocker', 18.4, 38.9),
  // Wohnzimmer
  ding('kissen', 9.0, 29.2), ding('busch', 2.0, 26.6), ding('zeitung', 2.4, 36.2), ding('papier', 2.6, 41.6), ding('schuh', 8.6, 44.6), ding('tasse', 15.4, 44.6),
  ding('schuh', 19.0, 28.6), ding('karton', 23.4, 36.6), ding('busch', 24.4, 28.6), ding('papier', 20.2, 44.6), ding('hocker', 27.6, 41.6), ding('tasse', 31.0, 31.6),
  ding('zeitung', 28.4, 25.6), ding('bank', 28.0, 38.4),
  // Küche
  ding('tasse', 37.6, 30.6), ding('zeitung', 40.0, 41.4), ding('papier', 43.6, 26.0), ding('schuh', 37.6, 34.6), ding('karton', 47.0, 44.0), ding('busch', 46.6, 35.4),
  ding('kissen', 49.6, 30.4), ding('tisch', 55.6, 33.5), ding('papier', 55.2, 39.0), ding('zeitung', 51.0, 26.4), ding('hocker', 60.4, 31.0), ding('busch', 61.4, 43.6), ding('tasse', 61.0, 37.0),
  ding('karton', 56.6, 43.6), ding('kissen', 64.2, 25.4),
  // Schlafzimmer
  ding('schuh', 14.0, 2.0), ding('schuh', 15.0, 13.6), ding('kissen', 8.4, 15.4), ding('zeitung', 5.4, 20.2), ding('busch', 11.6, 20.6), ding('karton', 18.4, 17.6),
  ding('papier', 24.2, 15.4), ding('tasse', 23.6, 8.2), ding('bank', 28.6, 9.6), ding('busch', 27.4, 2.0), ding('kissen', 27.6, 20.2), ding('zeitung', 31.0, 16.4),
  // Werkstatt
  ding('karton', 37.0, 6.4), ding('papier', 42.6, 6.8), ding('tisch', 43.0, 12.8), ding('busch', 37.0, 17.6), ding('zeitung', 41.0, 20.8), ding('schuh', 48.6, 15.6),
  ding('tasse', 53.6, 9.6), ding('kissen', 54.0, 5.2), ding('karton', 53.2, 18.4), ding('schuh', 64.6, 2.4), ding('bank', 60.0, 7.4), ding('papier', 58.4, 11.0), ding('busch', 59.4, 16.4), ding('zeitung', 65.0, 20.6), ding('hocker', 46.6, 20.4),
].map((d, nr) => ({ ...d, nr }));
export const VERSTECKWEITE = 7.5;

/** Grundriss und Höhe eines Dings, das an dieser Stelle steht. */
export function dingFlaeche(nr: number, ort: Punkt): Flaeche {
  const m = DINGMASS[DINGE[nr]!.art];
  return { id: `ding-${nr}`, x: ort.x, z: ort.z, b: m.b, t: m.t, y: m.h, dicke: m.beine ? PLATTE : m.h, ...(m.rund ? { rund: true } : {}) };
}
/** Die Beine. Das Modell im Client zeichnet sie nach denselben Zahlen: Woran man sichtbar stößt, daran stößt man auch. */
export function dingBeine(nr: number, ort: Punkt): Flaeche[] {
  const m = DINGMASS[DINGE[nr]!.art];
  if (!m.beine) return [];
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j], ecke): Flaeche => ({
    id: `bein-${nr}-${ecke}`, x: ort.x + i! * (m.b / 2 - BEIN.einzug), z: ort.z + j! * (m.t / 2 - BEIN.einzug), b: 2 * BEIN.radius, t: 2 * BEIN.radius,
    y: m.h - PLATTE, dicke: m.h - PLATTE, rund: true,
  }));
}

/**
 * Woran man gerade stößt: das Feste, die Wände, die noch heil sind, und die Dinge auf Beinen, die stehen. Was in der Hand hängt, fliegt oder
 * in Trümmern liegt, stößt niemanden, und in Büsche und Kartons schlüpft man hinein.
 *
 * Liefert dieselbe Liste, solange sich nichts bewegt hat: Sie wird in jedem Takt und vom Gerät je Bild gebraucht. Jede Runde und jedes
 * Gerät macht sich seinen eigenen Rechner, sonst rührten zwei Runden in derselben Liste.
 */
export function festmacher(): (stand: Hausstand) => readonly Flaeche[] {
  let da: string | null = null, liste: readonly Flaeche[] = FEST_GANZ;
  return ({ dinge, waende }) => {
    const stehend = dinge.filter((d) => d.lage === 'steht' && DINGMASS[DINGE[d.nr]!.art].beine);
    const jetzt = `${waende.map((w) => (w ? 1 : 0)).join('')} ${stehend.map((d) => `${d.nr}:${d.x}:${d.z}`).join(' ')}`;
    if (jetzt === da) return liste;
    da = jetzt;
    return liste = [...FEST, ...WAENDE.filter((_, i) => !waende[i]), ...stehend.flatMap((d) => [dingFlaeche(d.nr, d), ...dingBeine(d.nr, d)])];
  };
}

/** Das Ding, das jemanden verbirgt, der hier mit den Füßen auf y steht; null = ungeschützt. */
export const versteckBei = (x: number, y: number, z: number, dinge: readonly DingStand[]): DingStand | null =>
  (y > 0.5 ? null : dinge.find((d) => d.lage === 'steht' && liegtUeber(dingFlaeche(d.nr, d), x, z)) ?? null);
/** Unter einem Ding, in einem Mauseloch oder unter dem Boden: Die Hand greift dort nicht, und das Alien sieht ihn nicht. */
export const istVerdeckt = (x: number, y: number, z: number, dinge: readonly DingStand[]): boolean => untenDrin(y) || inMauer(x, z) || versteckBei(x, y, z, dinge) !== null;

/** Das Ding unter dem Finger. Etwas daneben zählt auch, am Handy ist ein Hocker klein. */
export function dingUnter(x: number, z: number, dinge: readonly DingStand[], daneben = 0): DingStand | null {
  let bestes: DingStand | null = null, wert = Infinity;
  for (const d of dinge) {
    if (d.lage !== 'steht') continue;
    const f = dingFlaeche(d.nr, d);
    if (!liegtUeber({ ...f, b: f.b + 2 * daneben, t: f.t + 2 * daneben }, x, z)) continue;
    const w = Math.hypot(x - d.x, z - d.z);
    if (w < wert) { wert = w; bestes = d; }
  }
  return bestes;
}

/** Berühren sich zwei Grundrisse, wenn dazwischen `luft` frei bleiben soll? Rundes zählt hier als sein Viereck, das ist nie zu knapp. */
const zuNah = (a: Rechteck, b: Rechteck, luft: number): boolean => Math.abs(a.x - b.x) < (a.b + b.b) / 2 + luft && Math.abs(a.z - b.z) < (a.t + b.t) / 2 + luft;
/** Eine Figur passt gerade noch vorbei. */
const GASSE = 2 * MENSCH.radius + 0.1;
/** So weit bleibt jedes Ende eines Durchgangs frei. */
const VORPLATZ = 0.9;

/**
 * Passt dieses Ding hierher? Nicht auf Festes, nicht auf ein anderes Ding, nicht vor einen Durchgang, und nicht so dicht an eine Wand, dass
 * jemand in den Spalt fällt. Neben Büschen und Kartons braucht es keinen: An ihnen stößt niemand, und sonst landete ein Tisch viele Meter
 * von der Hand entfernt. `leute`: Über ihnen darf es nicht stehen; warum, steht bei stelleAb.
 */
export function dingPasst(nr: number, ort: Punkt, dinge: readonly DingStand[], leute: readonly Punkt[] = []): boolean {
  const m = DINGMASS[DINGE[nr]!.art], f = dingFlaeche(nr, ort), luft = m.beine ? GASSE : 0.05;
  if (f.x - f.b / 2 < INNEN.x0 + luft || f.x + f.b / 2 > INNEN.x1 - luft || f.z - f.t / 2 < INNEN.z0 + luft || f.z + f.t / 2 > INNEN.z1 - luft) return false;
  if (FEST_GANZ.some((k) => k !== BODEN && zuNah(f, k, luft))) return false;
  if (dinge.some((d) => d.nr !== nr && (d.lage === 'steht' || d.lage === 'fliegt') && zuNah(f, dingFlaeche(d.nr, d), m.beine && DINGMASS[DINGE[d.nr]!.art].beine ? GASSE : 0.1))) return false;
  if (FREIHALTEN.some((e) => zuNah(f, { x: e.x, z: e.z, b: 0, t: 0 }, VORPLATZ))) return false;
  return !leute.some((p) => zuNah(f, { x: p.x, z: p.z, b: 2 * MENSCH.radius, t: 2 * MENSCH.radius }, 0));
}
/** Die nächste Stelle um `ort`, an der es stehen kann, nie hinter einer Mauer; null, wenn im Umkreis von 16 m keine ist. */
export function platzFuerDing(nr: number, ort: Punkt, dinge: readonly DingStand[], leute: readonly Punkt[] = []): Punkt | null {
  for (let weit = 0; weit <= 16; weit += 0.5) {
    const teile = Math.max(1, Math.round(weit * 8));
    for (let i = 0; i < teile; i++) {
      const w = (i / teile) * 2 * Math.PI, p = { x: ort.x + Math.sin(w) * weit, z: ort.z + Math.cos(w) * weit };
      if (freieSicht(ort, p) && dingPasst(nr, p, dinge, leute)) return p;
    }
  }
  return null;
}

// ---------------------------------------------------------------- Was Spuren macht

/** Ein Fleck am Boden, eine Ellipse. */
export interface Fleck extends Punkt { rx: number; rz: number }
export const aufFleck = (f: Fleck, x: number, z: number): boolean => ((x - f.x) / f.rx) ** 2 + ((z - f.z) / f.rz) ** 2 <= 1;
/** Aus dem offenen Kühlschrank in der Küche und aus der zerbrochenen Schneekugel im Schlafzimmer, gleich bei Tür und Mauseloch. */
export const SCHNEE: readonly Fleck[] = [{ x: 40.4, z: 30.2, rx: 5.4, rz: 3.4 }, { x: 29.0, z: 5.6, rx: 4.6, rz: 4.0 }];
/** Umgekippt: Wer hineintritt, hat danach bunte Schuhe. `farbe` ab 1, 0 heißt sauber. */
export interface Lache extends Fleck { farbe: number }
export const LACHEN: readonly Lache[] = [
  { x: 52.0, z: 13.2, rx: 1.9, rz: 1.4, farbe: 1 },
  { x: 42.0, z: 17.0, rx: 1.8, rz: 1.3, farbe: 2 },
  // Mehl aus einer umgekippten Tüte.
  { x: 57.6, z: 36.2, rx: 1.9, rz: 1.3, farbe: 3 },
];

// ---------------------------------------------------------------- Durchgänge

const durchgang = (art: DurchgangArt, a: Punkt3, b: Punkt3): Omit<Durchgang, 'nr'> => ({ art, a, b, hinaus: art !== 'brett', unten: art === 'brett' || art === 'luke' });
export const DURCHGAENGE: readonly Durchgang[] = [
  // Die Löcher zu den Tunneln: hinunter, und an einer anderen Stelle wieder hinauf.
  ...LOECHER.map(({ x, z }) => durchgang('brett', { x, y: 0, z }, { x, y: -TIEFE, z })),
  // Aus dem Haus: in jedem Zimmer einer, damit das Alien nie zwei zugleich im Licht hat. In der Haustür ist eine Katzenklappe.
  durchgang('klappe', { x: 50.0, y: 0, z: INNEN.z0 + 0.4 }, { x: 50.0, y: 0, z: INNEN.z0 - 2 }),
  // Von der Kommode aus: Dafür ist der Sprung da.
  durchgang('fenster', { x: INNEN.x1 - 0.5, y: 1.2, z: 26 }, { x: INNEN.x1 + 2.2, y: 0, z: 26 }),
  durchgang('luke', { x: 2.4, y: 0, z: 19.0 }, { x: INNEN.x0 - 2.6, y: 0, z: 19.0 }),
  durchgang('gitter', { x: INNEN.x0 + 0.4, y: 0, z: 29.4 }, { x: INNEN.x0 - 2, y: 0, z: 29.4 }),
].map((d, nr) => ({ ...d, nr }));
/** Hier stellt das Alien nichts hin: vor jedem Durchgang, in den Öffnungen des kleinen Hauses und vor den Mauselöchern. */
const FREIHALTEN: readonly Punkt[] = [
  ...DURCHGAENGE.flatMap((d) => [d.a, d.b]),
  ...Object.values(OEFFNUNG).map((o) => (o.achse === 'x' ? { x: o.bei, z: (o.von + o.bis) / 2 } : { x: (o.von + o.bis) / 2, z: o.bei })),
  ...MAUSELOECHER.flatMap((l) => [-0.8, 0.8].map((quer) => (l.achse === 'x' ? { x: MAUER.x + quer, z: (l.von + l.bis) / 2 } : { x: (l.von + l.bis) / 2, z: MAUER.z + quer }))),
];
export const AUSGAENGE: readonly Durchgang[] = DURCHGAENGE.filter((d) => d.hinaus);
export const gangDauer = (d: Durchgang): number => DURCHGANG.dauer[d.art];

/**
 * Wo jemand ist, der sich seit `gang.dauer - gang.rest` Sekunden durch diesen Durchgang bewegt. Zuerst an das Ende heran, an dem
 * er losging, dann hindurch: ins Loch oder heraus, unter der Wand durch oder, am Fenster, über das Fensterbrett. `winkel`: dorthin schaut
 * er dabei; null = wie vorher, im Loch geht es nur auf und ab.
 */
export function gangOrt(gang: Gang): Punkt3 & { winkel: number | null } {
  const d = DURCHGAENGE[gang.nr]!, [ein, aus] = gang.rueck ? [d.b, d.a] : [d.a, d.b], anteil = 1 - gang.rest / gang.dauer;
  const sims = d.art === 'fenster' ? 1.45 : null;
  const wege: (Punkt3 & { bei: number })[] = [
    { ...gang.von, bei: 0 }, { ...ein, bei: d.art === 'brett' ? 0.25 : 0.12 },
    ...(d.art === 'luke' ? [{ ...ein, y: -TIEFE, bei: 0.24 }, { ...aus, y: -TIEFE, bei: 0.86 }] : []),
    ...(sims !== null ? [{ x: INNEN.x1 - 0.1, y: sims, z: ein.z, bei: 0.4 }, { x: INNEN.x1 + 0.6, y: sims, z: ein.z, bei: 0.62 }] : []),
    { ...aus, bei: 1 },
  ];
  const i = Math.max(1, wege.findIndex((w) => w.bei >= anteil)), a = wege[i - 1]!, b = wege[i]!, t = klemme((anteil - a.bei) / (b.bei - a.bei), 0, 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, winkel: d.art === 'brett' ? null : Math.atan2(aus.x - ein.x, aus.z - ein.z) };
}

// ---------------------------------------------------------------- Höhen

/** Liegt die Stelle im Grundriss? */
export const liegtUeber = (f: Flaeche, x: number, z: number): boolean => (f.rund
  ? Math.hypot(x - f.x, z - f.z) <= f.b / 2 + EPS
  : Math.abs(x - f.x) <= f.b / 2 + EPS && Math.abs(z - f.z) <= f.t / 2 + EPS);

/** Die höchste Fläche an dieser Stelle, die nicht über y liegt. null nur jenseits des Zauns oder unter dem Boden. */
export function flaecheUnter(x: number, z: number, y: number, fest: readonly Flaeche[]): Flaeche | null {
  let beste: Flaeche | null = null;
  for (const f of fest) if (f.y <= y + EPS && (!beste || f.y > beste.y) && liegtUeber(f, x, z)) beste = f;
  return beste;
}
/** Worüber die Hand schwebt; um alles Höhere greift sie herum. */
export const obersteFlaeche = (x: number, z: number, fest: readonly Flaeche[]): Flaeche | null => flaecheUnter(x, z, HANDHOCH, fest);

// ---------------------------------------------------------------- Kreis gegen Körper

/** Schiebt einen Kreis seitlich aus einem Körper heraus; null = berührt ihn nicht. */
export function kreisGegen(x: number, z: number, r: number, f: Flaeche): Punkt | null {
  // Fast alles ist weit weg, und gefragt wird nach jedem Bein jedes Tischs.
  if (Math.abs(x - f.x) >= f.b / 2 + r || Math.abs(z - f.z) >= f.t / 2 + r) return null;
  if (f.rund) {
    const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz), weit = f.b / 2 + r;
    if (d >= weit) return null;
    return d < EPS ? { x: f.x, z: f.z + weit } : { x: f.x + (dx / d) * weit, z: f.z + (dz / d) * weit };
  }
  const x0 = f.x - f.b / 2, x1 = f.x + f.b / 2, z0 = f.z - f.t / 2, z1 = f.z + f.t / 2;
  if (x >= x0 && x <= x1 && z >= z0 && z <= z1) {
    // Die Kante gehört zum Innen: Von dort hat der Weg hinaus keine Länge, und durch null geteilt käme NaN heraus.
    const wege = [x - x0, x1 - x, z - z0, z1 - z], i = wege.indexOf(Math.min(...wege));
    return i === 0 ? { x: x0 - r, z } : i === 1 ? { x: x1 + r, z } : i === 2 ? { x, z: z0 - r } : { x, z: z1 + r };
  }
  const nx = klemme(x, x0, x1), nz = klemme(z, z0, z1), dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
  return d >= r ? null : { x: nx + (dx / d) * r, z: nz + (dz / d) * r };
}

/** Steht dieser Körper einer Figur mit den Füßen auf y im Weg? Was höchstens `stufe` höher ist, tritt sie hinauf. */
export const stehtImWeg = (f: Flaeche, y: number, stufe: number): boolean => f.y > y + stufe + EPS && unterkante(f) < y + MENSCH.hoehe - EPS;

const aufGrund = (x: number, z: number, r: number): boolean => x >= GRUND.x0 + r - EPS && x <= GRUND.x1 - r + EPS && z >= GRUND.z0 + r - EPS && z <= GRUND.z1 - r + EPS;

/** Passt eine Figur mit den Füßen auf y hierher, ohne in etwas zu stecken? */
export const istFrei = (x: number, y: number, z: number, fest: readonly Flaeche[]): boolean =>
  aufGrund(x, z, MENSCH.radius)
  // Ein Tausendstel kleiner, sonst gilt eine gerade herausgeschobene Figur durch Rundung weiter als drin.
  && !fest.some((f) => stehtImWeg(f, y, 0) && kreisGegen(x, z, MENSCH.radius - 1e-3, f) !== null);

// ---------------------------------------------------------------- Kanten

export interface Kante { y: number; /** Hier steht, wer sich hochgezogen hat. */ nach: Punkt3 }

/**
 * Die höchste Kante in Reichweite, die zwischen den Höhen `ab` (ausschließlich) und `bis` liegt und in Richtung `richtung`
 * (Länge 1) vor der Figur, und auf der auch Platz für sie ist.
 */
export function kanteBei(ort: Punkt, richtung: Punkt, ab: number, bis: number, fest: readonly Flaeche[]): Kante | null {
  let beste: Kante | null = null;
  const r = MENSCH.radius + KANTE.naehe;
  for (const f of fest) {
    if (f.spitz || f.y <= ab + EPS || f.y > bis + EPS || (beste && f.y <= beste.y)) continue;
    // Nächster Punkt am Grundriss und die Richtung dorthin.
    let nx: number, nz: number;
    if (f.rund) {
      const d = Math.hypot(ort.x - f.x, ort.z - f.z) || 1;
      nx = f.x + ((ort.x - f.x) / d) * (f.b / 2);
      nz = f.z + ((ort.z - f.z) / d) * (f.b / 2);
    } else {
      nx = klemme(ort.x, f.x - f.b / 2, f.x + f.b / 2);
      nz = klemme(ort.z, f.z - f.t / 2, f.z + f.t / 2);
    }
    const dx = nx - ort.x, dz = nz - ort.z, d = Math.hypot(dx, dz);
    if (d > r || d < EPS || liegtUeber(f, ort.x, ort.z)) continue;
    if ((dx * richtung.x + dz * richtung.z) / d < 0.3) continue;
    const nach = { x: nx + (dx / d) * KANTE.dahinter, y: f.y, z: nz + (dz / d) * KANTE.dahinter };
    if (flaecheUnter(nach.x, nach.z, f.y, fest)?.y !== f.y || !istFrei(nach.x, nach.y, nach.z, fest)) continue;
    beste = { y: f.y, nach };
  }
  return beste;
}
