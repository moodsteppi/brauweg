/**
 * Tropfstadt: der Markt, den Käfer in den Hohlraum unter der Badewanne gequetscht haben, zwischen Wasserleitung und Abfluss. Hier steht nur, wo etwas ist; was darin
 * geschieht, steht in stadtleben.ts, den Weg hinaus kennt stadtnetz.ts.
 *
 * Hinein geht es durch die Stelle, an der unten in der gefliesten Wannenfront eine Fliese fehlt (STADTEINGANG): Man läuft hindurch wie durch eine offene Tür. Nichts
 * führt die Figur, nichts blendet. Für die Regeln liegt die Stadt trotzdem wie die Rohre auf einer Ebene für sich, aber viel tiefer: So steht nie jemand zugleich in der
 * Wanne und darunter, und was unten gilt (untenDrin), gilt auch hier. Gewechselt wird genau auf der Schwelle (`stadtwechsel`), und dort ist auf beiden Ebenen dasselbe
 * gebaut: Ort, Tempo und Blick bleiben, nur die Höhe zählt ab dann von woanders. Im Bild (ebene.ts) ist davon nichts übrig.
 *
 * Alle Maße stehen örtlich: Null ist die Mitte der Öffnung, x nach rechts, z in die Stadt hinein, y ab dem Grund des Kanals. Wer den Eingang versetzt, versetzt damit die
 * ganze Stadt. Sie ist genau so groß wie der Hohlraum in echt: unter dem Bauch des Beckens zweieinhalb Meter hoch, daneben, zwischen Becken und Wannenwand, geht es
 * bis unter den Rand. Danach teilt sich auch, wer wo wohnt:
 *
 *    z 0,1 | Tor | Türme und Pumpwerk am Rand, davor der Kai       |P|      Reich wohnt am Rand, wo es hoch und hell ist, und am Steigrohr zum Hahn.
 *          | S |   ~~~~~~~~~~ Wasserwerk, Kanal ~~~~~~~~~~~~~~~~~~ |r|      Arm wohnt unter dem Bauch: Hütten bis an die Emaille, dazwischen Gassen,
 *          | t | Hütten |G|Hütten| Abfluss Stein  | Hütten, Gasse, | o|     durch die gerade einer passt, und mittendrin der undichte Abfluss.
 *          | e |        |a|      |                | Hütten         | m|
 *          | i | Südgasse ------------------------------------------ .|
 *     6,35 | Türme und Rathaus am Rand                                |
 *          -2,4                                                     11,4  x
 *
 * Zwei Rohre laufen durch die Stadt, und beide gehören zum Bad darüber. Die Wasserleitung (LEITUNG) kommt aus dem Boden, wird zum Wasserwerk aus Glas, läuft unter dem Bauch nach
 * Westen und steigt neben dem Becken hinauf in den Fuß des Wasserhahns. Der Abfluss (ABFLUSS) kommt unten aus dem Becken und geht in den Boden; er ist undicht.
 */
import { KACHELLOCH } from './badezimmer.js';
import { HAHN } from './badmoebel.js';
import type { Flaeche, Punkt, Punkt3, Welt } from './typen.js';
import { MENSCH } from './werte.js';
import { zufallAus } from '../zufall.js';

/** Hier fehlt die Fliese in der Wannenfront: Mitte der Öffnung am Boden, dorthin schaut sie, so breit und hoch ist sie. */
export const STADTEINGANG = { x: KACHELLOCH.x, z: KACHELLOCH.z, nx: 0, nz: -1, b: KACHELLOCH.b, h: KACHELLOCH.h } as const;

/** Hier liegt für die Regeln der Grund des Kanals. Bis unter den Wannenrand sind es keine fünf Meter, das bleibt weit unter den Rohren. */
export const STADTEBENE = -40;
/** So hoch darüber kommt man herein. Im Bild ist das die Höhe des Badezimmerbodens (ebene.ts). */
export const TORHOEHE = 0.9;
/** In der Stadt? Dort ist man auch `untenDrin`; wer unterscheiden muss, fragt hier zuerst. */
export const imStadt = (y: number): boolean => y < STADTEBENE + 25;
/** Der Rand, örtlich: die Wände der Wanne von innen, unten der Grund, oben der Wannenrand. */
export const STADTRAND = { x0: -2.4, x1: 11.4, z0: 0.12, z1: 6.35, decke: 4.95 } as const;
/** Örtlich → Welt der Regeln und zurück. */
export const stadtOrt = (x: number, y: number, z: number): Punkt3 => ({ x: STADTEINGANG.x + x, y: STADTEBENE + y, z: STADTEINGANG.z + z });
export const oertlich = (p: Punkt3): Punkt3 => ({ x: p.x - STADTEINGANG.x, y: p.y - STADTEBENE, z: p.z - STADTEINGANG.z });

const klemme = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/** So weit vor der Öffnung gehört der Badezimmerboden noch zu dieser Ebene, damit sich auf der Schwelle nichts ändert. */
const VORPLATZ = { tief: 1.2, breit: 2 } as const;
/** Hält jemanden in der Stadt; `rand` ist sein Halbmesser. In der Öffnung selbst darf er bis hinaus auf die Fliesen. */
export const inDerStadt = ({ x, z }: Punkt, rand = 0): Punkt => {
  const vorn = Math.abs(x - STADTEINGANG.x) < STADTEINGANG.b / 2 || z < STADTEINGANG.z ? -VORPLATZ.tief : STADTRAND.z0;
  return { x: klemme(x, STADTEINGANG.x + STADTRAND.x0 + rand, STADTEINGANG.x + STADTRAND.x1 - rand), z: klemme(z, STADTEINGANG.z + vorn + rand, STADTEINGANG.z + STADTRAND.z1 - rand) };
};
export const aufStadtgrund = (x: number, z: number, r: number): boolean => { const p = inDerStadt({ x, z }, r); return Math.abs(p.x - x) < 1e-6 && Math.abs(p.z - z) < 1e-6; };

// ---------------------------------------------------------------- Was fest steht

export interface Kasten { x0: number; x1: number; z0: number; z1: number }
/** Örtlich. `y` ist die Oberkante, `dicke` reicht nach unten. */
const kiste = (id: string, r: Kasten, y: number, dicke: number, mehr: Partial<Flaeche> = {}): Flaeche =>
  ({ id, x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, b: r.x1 - r.x0, t: r.z1 - r.z0, y, dicke, ...mehr });
const saeule = (id: string, x: number, z: number, r: number, y: number, dicke: number, mehr: Partial<Flaeche> = {}): Flaeche => ({ id, x, z, b: 2 * r, t: 2 * r, y, dicke, rund: true, ...mehr });
const ecken = (x0: number, x1: number, z0: number, z1: number): Kasten => ({ x0, x1, z0, z1 });

/** So hoch liegt das Pflaster über dem Grund: eine Stufe, die man hinaufläuft. Durch den Kanal watet man. */
export const PFLASTER = 0.3;
export const KANAL: Kasten = ecken(2.6, STADTRAND.x1, 1.75, 2.35);
/** So hoch steht das Wasser darin. */
export const KANALWASSER = 0.17;
/** Hinter der Öffnung geht es auf Höhe der Fliesen weiter, dann eine Stufe hinab. */
export const TORPLATZ: Kasten = ecken(STADTRAND.x0, 0.95, STADTRAND.z0, 0.95);
export const TORSTUFE: Kasten & { y: number } = { ...ecken(-0.7, 0.7, 0.95, 1.25), y: 0.6 };
/** Der Bauch des Beckens über allem. Er hängt nicht tiefer als in echt (BECKEN in badmoebel.ts), nur sieht man ihn hier von unten. */
export const BAUCH: Kasten & { y: number } = { ...ecken(-1.4, 10.4, 1.05, 5.55), y: 2.82 };
/** Auf diesen Füßen steht das Becken. Sie sitzen an den Ecken der Häuserblöcke. */
export const FUESSE: readonly { x: number; z: number; r: number }[] = [{ x: 0.7, z: 1.75, r: 0.16 }, { x: -0.7, z: 4.5, r: 0.16 }, { x: 6.8, z: 4.5, r: 0.16 }, { x: 10.4, z: 2.35, r: 0.16 }];
/** Der Abfluss der Wanne: Er kommt mitten aus dem Bauch, geht hinab durch das Pflaster und ist undicht. Was danebengeht, fangen die Leute darunter auf. */
export const ABFLUSS = { x: 3.9, z: 3.3, r: 0.32, y: BAUCH.y } as const;
/** Tonnen aus Filmdosen, um den Abfluss gerückt. Eine höher als die andere: Das ist die Treppe auf die Dächer. */
export const TONNEN: readonly { x: number; z: number; r: number; y: number }[] =
  ([[80, 0.75], [135, 1.2], [190, 1.62]] as const).map(([grad, y]) => ({ x: ABFLUSS.x + 0.62 * Math.cos((grad * Math.PI) / 180), z: ABFLUSS.z + 0.62 * Math.sin((grad * Math.PI) / 180), r: 0.3, y }));
/**
 * Das Wasserwerk: Über dem Kanal ist die Wasserleitung ein Stück weit aus Glas und dicker, `halb` lang nach beiden Seiten, `hoch` und `tief` als halbe Maße. Darin dreht sich das Rad in dem
 * Wasser, das oben im Bad gebraucht wird. Seine Achse liegt längs z und kommt an der Nordseite heraus.
 */
export const WASSERWERK = { x: 4.9, y: 1.12, z: 2.05, halb: 0.7, hoch: 0.6, tief: 0.4 } as const;
export const WASSERRAD = { x: WASSERWERK.x, y: WASSERWERK.y, z: WASSERWERK.z, r: 0.5, breit: 0.3 } as const;
const HOCHROHR = { x: -2.2, z: HAHN.z - STADTEINGANG.z } as const, UNTERM_BAUCH = 2.68, KAILINIE = 1.25, GASSENLINIE = -0.35;
/** Die Wasserleitung von Knick zu Knick: `herein` aus dem Boden ins Glas, `hinauf` aus dem Glas unter dem Bauch entlang bis unter den Rand. Dort steht der Hahn. */
export const LEITUNG: { r: number; herein: readonly Punkt3[]; hinauf: readonly Punkt3[] } = {
  r: 0.12,
  herein: [{ x: 5.78, y: 0, z: WASSERWERK.z }, { x: 5.78, y: WASSERWERK.y, z: WASSERWERK.z }, { x: WASSERWERK.x + WASSERWERK.halb, y: WASSERWERK.y, z: WASSERWERK.z }],
  hinauf: [
    { x: WASSERWERK.x - WASSERWERK.halb, y: WASSERWERK.y, z: WASSERWERK.z }, { x: 4.02, y: WASSERWERK.y, z: WASSERWERK.z }, { x: 4.02, y: UNTERM_BAUCH, z: WASSERWERK.z }, { x: 4.02, y: UNTERM_BAUCH, z: KAILINIE },
    { x: GASSENLINIE, y: UNTERM_BAUCH, z: KAILINIE }, { x: GASSENLINIE, y: UNTERM_BAUCH, z: HOCHROHR.z }, { ...HOCHROHR, y: UNTERM_BAUCH }, { ...HOCHROHR, y: STADTRAND.decke },
  ],
};
/** Hier steht das Steigrohr. Der Hof darum liegt so hoch wie die Dächer der Hütten davor, und auf beiden steht man gerade noch unter der Leitung. */
export const ROHRHOF: Kasten & { y: number } = { ...ecken(STADTRAND.x0, -1.5, 2.15, 4.5), y: 1.45 };
/** Die beste Lage der Stadt: Wohnungen am Steigrohr, vom Hof bis unter den Wannenrand. Sie hängen alle zum Becken hin: Durch den Spalt am Rand schaut man längs, so sieht man daneben, wohin das Rohr führt. `y0`: Darunter ist Platz; was hängt, hängt höher, als dort jemand springt, und ist nur Bild. */
export const ROHRWOHNUNGEN: readonly { x: number; z: number; r: number; y0: number; y: number }[] = ([
  [0.03, 0.92, 0.22, 1.45, 2.5], [0.03, -0.92, 0.22, 1.45, 2.42], [0.42, -0.28, 0.25, 2.86, 3.34], [0.42, 0.28, 0.25, 3.2, 3.68], [0.42, -0.28, 0.25, 3.72, 4.2], [0.42, 0.28, 0.25, 4.06, 4.54],
] as const).map(([dx, dz, r, y0, y]) => ({ x: HOCHROHR.x + dx, z: HOCHROHR.z + dz, r, y0, y }));
/** Die Maschine um den leuchtenden Stein. */
export const STEINPLATZ = { x: 5.8, z: 3.4, stufe: { r: 0.76, y: 0.5 }, r: 0.42, y: 2.2 } as const;
/** Flach über den Kanal gelegt. */
export const STEGE: readonly { x: number; b: number }[] = [{ x: 3.05, b: 0.7 }, { x: 6.3, b: 0.7 }, { x: 10.95, b: 0.8 }];
/**
 * Bretter von Dach zu Dach: von den Tonnen zu den Hütten, über die Gasse, und eine Nagelfeile über den Kanal. Sie ist der einzige Weg oben vom einen Viertel ins andere.
 * Darunter geht man gerade noch aufrecht.
 */
export const DACHWEGE: readonly (Kasten & { id: string; y: number })[] = [
  { id: 'tonnenbrett', ...ecken(2.2, 3.2, 2.6, 3.02), y: 1.62 }, { id: 'gassenbrett', ...ecken(9.16, 9.56, 2.95, 3.9), y: 1.62 }, { id: 'feile', ...ecken(7.58, 7.98, 0.93, 2.45), y: 1.66 },
];
const BRETT = 0.09;

// ---------------------------------------------------------------- Bauplätze

/** Dorthin schaut die Vorderseite. */
export type Front = readonly [nx: -1 | 0 | 1, nz: -1 | 0 | 1];
/** Die beiden Viertel unterscheiden sich in Höhe, Licht und Baustoff. Wer dort wohnt, sieht man keinem Käfer an: Alle drei Völker leben in beiden. */
export type Viertel = 'reich' | 'arm';
export interface Bauplatz {
  nr: number; id: string; viertel: Viertel; form: 'kiste' | 'rund';
  /** Mitte, Maße und Höhe ab `y0`, örtlich. Der Körper ist immer der ganze Kasten, auch um etwas Rundes: Zwischen den Häusern bleibt kein Spalt, in den jemand fiele. */
  x: number; z: number; b: number; t: number; y0: number; h: number; front: Front;
  /** Hier verkauft jemand aus dem Fenster; dort ist die Klappe. */
  theke: { x: number; z: number } | null;
  /** Dort hinauf kommt niemand. */
  spitz: boolean;
  /** Steht immer hier und wird nicht ausgewürfelt. `stand`: ein Karren mit einem Tuch darüber, für die Füße ein Kasten bis dort hinauf. */
  immer: 'rathaus' | 'pumpwerk' | 'rohrhof' | 'stand' | null;
}
/** Die Klappe, auf der die Ware liegt: breit, tief, hoch. In den Gassen ist kein Platz für mehr, man stößt nicht daran. */
export const THEKE = { b: 0.86, t: 0.2, h: 0.62 } as const;
/** So tief, dass zwischen ihm und dem Bauch daneben noch jemand herunterfallen kann. */
export const STAND = { b: 1, t: 0.48, h: 0.7, tuchT: 0.86, tuch: 1.75 } as const;
type Roh = Omit<Bauplatz, 'nr' | 'theke' | 'immer'> & { laden: boolean; immer?: Bauplatz['immer'] };
const S: Front = [0, 1], N: Front = [0, -1], W: Front = [-1, 0], O: Front = [1, 0], P = PFLASTER;
const bau = (viertel: Viertel, form: Bauplatz['form'], id: string, r: Kasten, h: number, front: Front, mehr: Partial<Roh> = {}): Roh =>
  ({ id, viertel, form, x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, b: r.x1 - r.x0, t: r.z1 - r.z0, y0: P, h, front, spitz: h > 3, laden: false, ...mehr });
/** Am Nordrand mit dem Rücken zur Wannenfront, am Südrand mit dem Rücken zur Wand: Beides reicht genau bis unter das Becken. */
const nord = (id: string, form: Bauplatz['form'], x0: number, x1: number, h: number, mehr: Partial<Roh> = {}): Roh => bau('reich', form, id, ecken(x0, x1, STADTRAND.z0, 0.95), h, S, mehr);
const sued = (id: string, form: Bauplatz['form'], x0: number, x1: number, h: number, mehr: Partial<Roh> = {}): Roh => bau('reich', form, id, ecken(x0, x1, 5.5, STADTRAND.z1), h, N, mehr);
const huette = (id: string, form: Bauplatz['form'], x0: number, x1: number, z0: number, z1: number, h: number, front: Front, mehr: Partial<Roh> = {}): Roh => bau('arm', form, id, ecken(x0, x1, z0, z1), h, front, { laden: true, ...mehr });
const L = { laden: true } as const;
export const BAUPLAETZE: readonly Bauplatz[] = [
  // Am Nordrand entlang des Kais. Pumpwerk, n5 und n4 sind niedriger: Über sie kommt man bis unter den Wannenrand. Höher als 1,7 darf ein solches Dach nicht sein,
  // sonst stößt man beim Hinunterlaufen mit dem Kopf an den Bauch und käme nie wieder weg. Und auf die hohen passt entweder einer bequem (bis 3,8), oder keiner (ab 4,4).
  nord('n1', 'kiste', 0.95, 2.25, 3.5, L), nord('n2', 'rund', 2.25, 3.2, 4.2), nord('n3', 'kiste', 3.2, 4.2, 3.3, L), nord('pumpwerk', 'kiste', 4.2, 5.7, 1.4, { immer: 'pumpwerk' }),
  nord('n4', 'kiste', 5.7, 6.95, 2.9, L), nord('n5', 'kiste', 6.95, 8.15, 1.4, L), nord('n6', 'rund', 8.15, 9.3, 4.2),
  // Am Südrand.
  sued('s1', 'rund', STADTRAND.x0, -1.55, 3.3), sued('s2', 'kiste', -1.55, -0.65, 3.5), sued('s3', 'kiste', -0.65, 0.75, 4.15, L), sued('s4', 'rund', 0.75, 1.65, 4.3), sued('s5', 'kiste', 1.65, 3, 3.4, L),
  sued('rathaus', 'kiste', 3, 4.8, 2.4, { immer: 'rathaus', spitz: true }), sued('s6', 'rund', 4.8, 5.75, 4.2), sued('s7', 'kiste', 5.75, 7.05, 1.4, L), sued('s8', 'kiste', 7.05, 8.4, 2.95, L), sued('s9', 'rund', 8.4, 9.35, 4.2),
  sued('s10', 'kiste', 9.35, 10.55, 3.5, L), sued('s11', 'rund', 10.55, STADTRAND.x1, 4.2),
  // Am Westrand der Hof mit dem Steigrohr, davor ein Haus und neben dem Tor noch eines.
  bau('reich', 'kiste', 'tor', ecken(STADTRAND.x0, -0.95, STADTRAND.z0, 0.95), 2.9, O, { y0: TORHOEHE, spitz: true }),
  bau('reich', 'kiste', 'w1', ecken(STADTRAND.x0, -1.5, 0.95, 2.15), 3.45, O), bau('reich', 'kiste', 'rohrhof', ROHRHOF, ROHRHOF.y - P, O, { immer: 'rohrhof' }),
  // Unter dem Bauch, links und rechts der Torgasse …
  huette('p1', 'kiste', -1.5, -0.7, 0.95, 2.1, 1.25, O), huette('p2', 'rund', -1.5, -0.7, 2.1, 3.3, 1.15, O), huette('p3', 'kiste', -1.5, -0.7, 3.3, 4.5, 1.15, O),
  huette('q1', 'kiste', 0.7, 1.5, 1.75, 2.95, 1.25, W), huette('q2', 'kiste', 1.5, 2.3, 1.75, 2.95, 1.3, O), huette('q3', 'rund', 0.7, 1.5, 3.65, 4.5, 1.2, W), huette('q4', 'kiste', 1.5, 2.3, 3.65, 4.5, 1.1, S),
  // … und das Gedränge hinter dem Stein.
  huette('r1', 'kiste', 6.8, 8, 2.35, 3.05, 1.3, S), huette('r2', 'rund', 8, 9.2, 2.35, 3.05, 1.2, S), huette('r3', 'kiste', 9.2, 10.4, 2.35, 3.05, 1.25, S),
  huette('r4', 'kiste', 6.8, 7.9, 3.8, 4.5, 1.15, N), huette('r5', 'kiste', 8.6, 9.5, 3.8, 4.5, 1.25, N), huette('r6', 'rund', 9.5, 10.4, 3.8, 4.5, 1.3, N),
  // Zwei Karren, wo noch einer hinpasst.
  bau('reich', 'kiste', 'm1', ecken(9.3, 9.3 + STAND.b, STADTRAND.z0, STADTRAND.z0 + STAND.t), STAND.tuch, S, { immer: 'stand', spitz: true }), bau('arm', 'kiste', 'm2', ecken(STADTRAND.x0, STADTRAND.x0 + STAND.t, 4.5, 5.5), STAND.tuch, O, { immer: 'stand', spitz: true }),
].map(({ laden, immer = null, ...p }, nr) => ({ ...p, nr, immer, theke: laden ? { x: p.x + p.front[0] * (p.b / 2 + THEKE.t / 2), z: p.z + p.front[1] * (p.t / 2 + THEKE.t / 2) } : null }));

/** Unter dem Bauch wird auf die Hütten noch einmal gebaut, bis an die Emaille. Kein Laden, nur Schlafplätze. */
export const AUFBAUTEN: readonly (Kasten & { id: string; auf: string; y0: number; y: number })[] = ([
  ['q3', 0.7, 1.5, 3.65, 4.5], ['r1', 6.8, 7.45, 2.35, 3.05], ['r3', 9.65, 10.4, 2.35, 3.05], ['r5', 8.6, 9.1, 3.8, 4.5], ['q1', 0.7, 1.5, 2.2, 2.95],
] as const).map(([auf, x0, x1, z0, z1]) => { const p = BAUPLAETZE.find((b) => b.id === auf)!; return { id: `auf-${auf}`, auf, ...ecken(x0, x1, z0, z1), y0: p.y0 + p.h, y: BAUCH.y - 0.06 }; });

/** Hier ist es niedrig, dunkel und voll: die Hütten beiderseits der Torgasse, der tropfende Abfluss und das Gedränge hinter dem Stein. Alles andere gehört zum Rand. */
export const ARMENVIERTEL: readonly Kasten[] = [ecken(-1.5, 2.3, 1, 4.5), ecken(2.3, 4.7, 2.6, 4.4), ecken(6.8, 10.4, 2.35, 4.5)];
/** Wie eng es an dieser Stelle ist, 0 am Rand und am Steigrohr, 1 mitten unter dem Bauch. Danach richten sich Licht und Klang, darum ohne Sprung. */
export const enge = (x: number, z: number): number =>
  Math.max(...ARMENVIERTEL.map((k) => klemme(1 - Math.hypot(Math.max(0, k.x0 - x, x - k.x1), Math.max(0, k.z0 - z, z - k.z1)) / 0.8, 0, 1)));

const HALB = STADTEINGANG.b / 2, HOCH = STADTRAND.decke;
/** Alles, woran man stößt und worauf man steht, noch örtlich. Das Bild baut nach derselben Liste. */
export const STADTKOERPER: readonly Flaeche[] = [
  kiste('grund', STADTRAND, 0, 1),
  kiste('pflaster-nord', ecken(STADTRAND.x0, STADTRAND.x1, STADTRAND.z0, KANAL.z0), P, P), kiste('pflaster-west', ecken(STADTRAND.x0, KANAL.x0, KANAL.z0, KANAL.z1), P, P), kiste('pflaster-sued', ecken(STADTRAND.x0, STADTRAND.x1, KANAL.z1, STADTRAND.z1), P, P),
  ...STEGE.map(({ x, b }, i) => kiste(`steg-${i}`, ecken(x - b / 2, x + b / 2, KANAL.z0 - 0.1, KANAL.z1 + 0.1), P, 0.1)),
  // Die Schwelle: draußen die Fliesen, dann die Front mit der Öffnung darin, genau wie im Badezimmer.
  kiste('fliesen', ecken(-VORPLATZ.breit, VORPLATZ.breit, -VORPLATZ.tief, STADTRAND.z0), TORHOEHE, TORHOEHE), kiste('torplatz', TORPLATZ, TORHOEHE, TORHOEHE), kiste('torstufe', TORSTUFE, TORSTUFE.y, TORSTUFE.y),
  kiste('front-west', ecken(-VORPLATZ.breit - 0.4, -HALB, 0, STADTRAND.z0), HOCH, HOCH, { spitz: true }), kiste('front-ost', ecken(HALB, VORPLATZ.breit + 0.4, 0, STADTRAND.z0), HOCH, HOCH, { spitz: true }),
  kiste('sturz', ecken(-HALB, HALB, 0, STADTRAND.z0), HOCH, HOCH - TORHOEHE - STADTEINGANG.h, { spitz: true }),
  kiste('bauch', BAUCH, HOCH, HOCH - BAUCH.y, { spitz: true }), kiste('wannenrand', STADTRAND, HOCH + 0.3, 0.3, { spitz: true }), ...FUESSE.map((f, i) => saeule(`fuss-${i}`, f.x, f.z, f.r, BAUCH.y, BAUCH.y, { spitz: true })),
  saeule('abfluss', ABFLUSS.x, ABFLUSS.z, ABFLUSS.r, ABFLUSS.y, ABFLUSS.y, { spitz: true }), ...TONNEN.map((t, i) => saeule(`tonne-${i}`, t.x, t.z, t.r, t.y, t.y - P)),
  // Das Wasserwerk samt den beiden Knien, dahinter geht es senkrecht hinauf; im Westen steht das Steigrohr mit den Wohnungen auf dem Hof.
  kiste('wasserwerk', ecken(3.87, 5.93, WASSERWERK.z - WASSERWERK.tief, WASSERWERK.z + WASSERWERK.tief), WASSERWERK.y + WASSERWERK.hoch, WASSERWERK.y + WASSERWERK.hoch, { spitz: true }), saeule('zulauf', 4.02, WASSERWERK.z, LEITUNG.r, UNTERM_BAUCH, UNTERM_BAUCH, { spitz: true }),
  saeule('steigrohr', HOCHROHR.x, HOCHROHR.z, LEITUNG.r, STADTRAND.decke, STADTRAND.decke - ROHRHOF.y, { spitz: true }), ...ROHRWOHNUNGEN.filter((w) => w.y0 === ROHRHOF.y).map((w, i) => saeule(`wohnung-${i}`, w.x, w.z, w.r, w.y, w.y - w.y0, { spitz: true })),
  saeule('steinstufe', STEINPLATZ.x, STEINPLATZ.z, STEINPLATZ.stufe.r, STEINPLATZ.stufe.y, STEINPLATZ.stufe.y), saeule('steinmaschine', STEINPLATZ.x, STEINPLATZ.z, STEINPLATZ.r, STEINPLATZ.y, STEINPLATZ.y, { spitz: true }),
  ...BAUPLAETZE.map((p): Flaeche => ({ id: p.id, x: p.x, z: p.z, b: p.b, t: p.t, y: p.y0 + p.h, dicke: p.h, ...(p.spitz ? { spitz: true } : {}) })),
  ...AUFBAUTEN.map((a) => kiste(a.id, a, a.y, a.y - a.y0, { spitz: true })), ...DACHWEGE.map((w) => kiste(w.id, w, w.y, BRETT)),
];
/** Dasselbe in der Welt der Regeln. */
export const STADTFEST: readonly Flaeche[] = STADTKOERPER.map((f) => ({ ...f, x: STADTEINGANG.x + f.x, z: STADTEINGANG.z + f.z, y: STADTEBENE + f.y }));
/** Im Kanal watet man. */
export const imKanal = (p: Punkt3): boolean => { const o = oertlich(p); return o.y < 0.05 && o.x > KANAL.x0 && o.x < KANAL.x1 && o.z > KANAL.z0 && o.z < KANAL.z1; };

// ---------------------------------------------------------------- Hinein und heraus

/** Hier steht, wer davor steht, und hier, wer eben hindurch ist. */
export const stadtDavor: Punkt3 = { x: STADTEINGANG.x, y: 0, z: STADTEINGANG.z - 0.8 };
export const stadtDrin: Punkt3 = stadtOrt(0, TORHOEHE, 0.55);
/** Um so viel höher zählt dieselbe Stelle in der Stadt. */
export const STADTHUB = STADTEBENE + TORHOEHE;
/** Bis hierher kommt man im Haus an die Wannenfront heran. Erst ein Stück davor gehört man wieder zum Haus, sonst wechselte, wer darauf steht, in jedem Takt. */
const SCHWELLE = -MENSCH.radius, SPIEL = 0.02;

/**
 * Tritt er mit diesem Schritt über die Schwelle? Dann das, was zu seiner Höhe dazukommt, sonst 0. `weg`: so weit kommt er in diesem Schritt längs z. Gesprungen oder
 * gelaufen, schräg oder gerade: Wer durch die Öffnung passt, geht hindurch. Links, rechts und darüber stehen auf beiden Ebenen dieselben Wände.
 */
export function stadtwechsel(p: Punkt3, weg: number): number {
  const x = Math.abs(p.x - STADTEINGANG.x), z = p.z - STADTEINGANG.z;
  if (imStadt(p.y)) return (z < SCHWELLE - SPIEL && z + weg <= SCHWELLE) || (z < 0 && x > HALB + 0.1) ? -STADTHUB : 0;
  return x < HALB && z < 0 && z + weg > SCHWELLE && p.y > -1e-6 && p.y <= STADTEINGANG.h - MENSCH.hoehe ? STADTHUB : 0;
}

// ---------------------------------------------------------------- Was der Zufall der Runde baut

/** Woraus ein Haus ist. Kisten und Rundes haben je ihre eigenen Baustoffe, und jedes Viertel hat andere. */
export type Kistenbau = 'seife' | 'fliesen' | 'messing' | 'flakon' | 'schachtel' | 'handtuch' | 'schwamm' | 'platine' | 'batterien' | 'folie' | 'watte';
export type Rundbau = 'shampoo' | 'tiegel' | 'tube' | 'lockenwickler' | 'badekugel' | 'klorolle' | 'becher' | 'kronkorken';
export const BAUSTOFFE: Readonly<Record<Viertel, { kiste: readonly Kistenbau[]; rund: readonly Rundbau[] }>> = {
  reich: { kiste: ['seife', 'fliesen', 'messing', 'flakon'], rund: ['shampoo', 'tiegel', 'tube', 'lockenwickler', 'badekugel'] },
  arm: { kiste: ['schachtel', 'handtuch', 'schwamm', 'platine', 'batterien', 'folie', 'watte'], rund: ['klorolle', 'becher', 'kronkorken'] },
};
export type Ladenart =
  | 'baecker' | 'knoepfe' | 'lampen' | 'schmiede' | 'stoffe' | 'teehaus' | 'schrott' | 'seife' | 'pilze' | 'zahnarzt' | 'karten' | 'gondeln' | 'honig' | 'buecher' | 'huete' | 'murmeln' | 'uhren' | 'fische';
export const LAEDEN: readonly Ladenart[] = ['baecker', 'knoepfe', 'lampen', 'schmiede', 'stoffe', 'teehaus', 'schrott', 'seife', 'pilze', 'zahnarzt', 'karten', 'gondeln', 'honig', 'buecher', 'huete', 'murmeln', 'uhren', 'fische'];
/** So viele Farbtöne hat jedes Haus, und so viele jede Rasse. */
export const FARBTOENE = 6, KAEFERFARBEN = 5;
export interface Hausplan { bau: Kistenbau | Rundbau | null; ton: number; laden: Ladenart | null; /** Dach, Fenster, Blumen: Das Bild würfelt damit weiter. */ samen: number }

/**
 * Welches Haus wo steht, in welcher Farbe und mit welchem Laden: aus einer Zahl, die runde.ts je Runde würfelt und allen schickt. Jedes Gerät baut daraus dieselbe
 * Stadt. Die Körper bleiben dabei, wie sie sind: Was sich ändert, sieht man nur.
 */
export function stadtplan(wurf: number): readonly Hausplan[] {
  const z = zufallAus(wurf), eins = (n: number): number => Math.floor(z() * n) % n;
  const mische = <X>(l: readonly X[]): X[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = eins(i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };
  /** Zieht reihum aus einem gemischten Stapel, dann aus dem nächsten: So kommt alles vor, und nichts steht gleich zweimal nebeneinander. */
  const stapel = <X>(l: readonly X[]): (() => X) => { let da: X[] = [], letzte: X | null = null; return () => { if (da.length === 0) { da = mische(l); if (da[0] === letzte && da.length > 1) da.push(da.shift()!); } return (letzte = da.shift()!); }; };
  const je = (v: Viertel): Record<Bauplatz['form'], () => Kistenbau | Rundbau> => ({ kiste: stapel<Kistenbau | Rundbau>(BAUSTOFFE[v].kiste), rund: stapel<Kistenbau | Rundbau>(BAUSTOFFE[v].rund) });
  const stoff = { reich: je('reich'), arm: je('arm') }, laden = stapel(LAEDEN), ton = stapel(Array.from({ length: FARBTOENE }, (_, i) => i));
  return BAUPLAETZE.map((p) => ({ bau: p.immer ? null : stoff[p.viertel][p.form](), ton: ton(), laden: p.theke || p.immer === 'stand' ? laden() : null, samen: eins(2 ** 31) }));
}

/** Hier kann das Glänzende liegen, das ein Händler sucht: auf Dächern, im Kanal und in Ecken. Örtlich. */
export const FUNDORTE: readonly Punkt3[] = [
  { x: 4.9, y: P + 1.4, z: 0.5 }, { x: 6.3, y: P + 2.9, z: 0.55 }, { x: 7.8, y: P + 2.95, z: 5.95 }, { x: -1.1, y: P + 1.15, z: 2.7 }, { x: -1.75, y: ROHRHOF.y, z: 2.95 },
  { x: 7.35, y: P + 1.15, z: 4.15 }, { x: 10.1, y: 0, z: 2.02 }, { x: 8.2, y: 0, z: 2.05 }, { x: 11.1, y: P, z: 5.2 }, { x: 5.2, y: P, z: 4.3 },
];

/**
 * Wie viel Wasser durch die Leitung strömt, 0 bis 1. Ist der Hahn an der Wanne zu, bleibt ein Rest: Irgendwo im Haus läuft immer etwas. Dreht ihn jemand auf, rauscht es hindurch. Davon hängt
 * ab, wie schnell das Rad dreht und wie hell die Laternen sind; weich wird der Übergang erst im Bild (szene.ts).
 */
export const wasserdruck = ({ wanne }: Pick<Welt, 'wanne'>): number => (wanne.auf ? 1 : 0.4);
