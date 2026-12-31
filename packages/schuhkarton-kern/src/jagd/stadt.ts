/**
 * Tropfstadt: der Markt, den Käfer unter der Badewanne rund um den undichten Abfluss gebaut haben. Hier steht nur, wo etwas ist; was darin geschieht, steht in
 * stadtleben.ts, den Weg hinaus kennt stadtnetz.ts.
 *
 * Hinein geht es ohne Knopf durch die Stelle, an der unten in der gefliesten Wannenfront eine Fliese fehlt (STADTEINGANG). Für die Regeln liegt die Stadt wie die
 * Rohre auf einer Ebene für sich, aber viel tiefer: So steht nie jemand zugleich in der Wanne und darunter, und was unten gilt (untenDrin), gilt auch hier. Anders als in
 * Tunneln und Rohren läuft, springt und klettert man wie oben im Haus, nur gegen eigene Körper (STADTFEST) und in einem eigenen Rand (instadt).
 *
 * Alle Maße stehen örtlich: Null ist die Mitte der Öffnung, x nach rechts, z in die Stadt hinein, y ab dem Grund des Kanals. Wer den Eingang versetzt, versetzt
 * damit die ganze Stadt. Der Torplatz hinter der Öffnung liegt 4,8 m über dem Grund: Man kommt oben heraus und sieht über alles.
 *
 *    z -9 |  N1  N2  N3   N4  N5   N6   Pumpwerk    Rathaus          Drei Ebenen: der Kanal (0), das Pflaster (0,3), die Terrasse im Süden (2,4) und
 *         |  ~~~~~~~~ Kanal ~~~~~~~~~~~ Rad                E1        oben Torplatz und Galerie (4,8). Dazwischen Treppen, eine Nagelfeile als Brücke
 *       0 |  Galerie  [Pfeiler]                 Brunnen    STEIN     und ein Aufzug aus einem Flaschendeckel.
 *         |  darunter Tor---Treppe---\          Marktplatz
 *         |          Aufzug   Brücke
 *     8,5 |  H1   Terrasse mit Läden darauf und darunter   E2
 *          -8,5                                         19,5  x
 */
import { KACHELLOCH } from './badezimmer.js';
import type { Flaeche, Punkt, Punkt3, Welt } from './typen.js';
import { MENSCH } from './werte.js';
import { zufallAus } from '../zufall.js';

/** Hier fehlt die Fliese in der Wannenfront: Mitte der Öffnung am Boden, dorthin schaut sie, so breit und hoch ist sie. */
export const STADTEINGANG = { x: KACHELLOCH.x, z: KACHELLOCH.z, nx: 0, nz: -1, b: KACHELLOCH.b, h: KACHELLOCH.h } as const;

/** Hier liegt für die Regeln der Grund des Kanals. Bis zur Decke sind es elf Meter, das bleibt weit unter den Rohren. */
export const STADTEBENE = -40;
/** So hoch darüber kommt man herein. Im Bild ist das die Höhe des Badezimmerbodens (ebene.ts). */
export const TORHOEHE = 4.8;
/** In der Stadt? Dort ist man auch `untenDrin`; wer unterscheiden muss, fragt hier zuerst. */
export const imStadt = (y: number): boolean => y < STADTEBENE + 25;
/** Der Rand, örtlich. */
export const STADTRAND = { x0: -8.5, x1: 19.5, z0: -9.5, z1: 8.5, decke: 11 } as const;
/** Örtlich → Welt der Regeln und zurück. */
export const stadtOrt = (x: number, y: number, z: number): Punkt3 => ({ x: STADTEINGANG.x + x, y: STADTEBENE + y, z: STADTEINGANG.z + z });
export const oertlich = (p: Punkt3): Punkt3 => ({ x: p.x - STADTEINGANG.x, y: p.y - STADTEBENE, z: p.z - STADTEINGANG.z });

const klemme = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/** Hält jemanden in der Stadt; `rand` ist sein Halbmesser. */
export const inDerStadt = ({ x, z }: Punkt, rand = 0): Punkt => ({
  x: klemme(x, STADTEINGANG.x + STADTRAND.x0 + rand, STADTEINGANG.x + STADTRAND.x1 - rand), z: klemme(z, STADTEINGANG.z + STADTRAND.z0 + rand, STADTEINGANG.z + STADTRAND.z1 - rand),
});
export const aufStadtgrund = (x: number, z: number, r: number): boolean => { const p = inDerStadt({ x, z }, r); return Math.abs(p.x - x) < 1e-6 && Math.abs(p.z - z) < 1e-6; };

// ---------------------------------------------------------------- Was fest steht

export interface Kasten { x0: number; x1: number; z0: number; z1: number }
/** Örtlich. `y` ist die Oberkante, `dicke` reicht nach unten. */
const kiste = (id: string, r: Kasten, y: number, dicke: number, mehr: Partial<Flaeche> = {}): Flaeche =>
  ({ id, x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, b: r.x1 - r.x0, t: r.z1 - r.z0, y, dicke, ...mehr });
const saeule = (id: string, x: number, z: number, r: number, y: number, dicke: number, mehr: Partial<Flaeche> = {}): Flaeche => ({ id, x, z, b: 2 * r, t: 2 * r, y, dicke, rund: true, ...mehr });

/** So hoch liegt das Pflaster über dem Grund: eine Stufe, die man hinaufläuft. Durch den Kanal watet man. */
export const PFLASTER = 0.3;
export const KANAL: Kasten = { x0: -8.5, x1: 11.2, z0: -5.1, z1: -3.9 };
/** So hoch steht das Wasser darin. */
export const KANALWASSER = 0.17;
export const PFEILER: Kasten = { x0: -1.9, x1: 1.9, z0: -1.4, z1: 0 };
export const TORPLATZ: Kasten = { x0: -2.4, x1: 2.6, z0: 0, z1: 2.6 };
export const GALERIE: Kasten = { x0: -8.5, x1: -2.4, z0: -1.4, z1: 2.6 };
/** Der Block unter der Galerie, mit Läden auf beiden Seiten. */
export const UNTERBAU: Kasten = { x0: -8.5, x1: -3.9, z0: -0.9, z1: 2.1 };
export const TERRASSE: Kasten & { y: number } = { x0: -4.2, x1: 12.2, z0: 5.6, z1: 8.5, y: 2.4 };
export const ABSATZ: Kasten & { y: number } = { x0: 5.54, x1: 7.2, z0: 0.4, z1: 2.2, y: 2.4 };
/** Eine Nagelfeile führt vom Absatz der Treppe hinüber zur Terrasse. */
export const FEILE: Kasten & { y: number } = { x0: 5.8, x1: 7, z0: 2.2, z1: 5.6, y: 2.4 };
export const BRUNNEN = { x: 13.6, z: 0.4, r: 1.35, y: 0.8 } as const;
/** Das Rad steht im Kanal, seine Achse liegt längs z. */
export const WASSERRAD = { x: 9.4, y: 2.1, z: -4.5, r: 1.75, breit: 0.8 } as const;
/** Die Maschine um den leuchtenden Stein. */
export const STEINPLATZ = { x: 17.2, z: 0.4, stufen: [[2.1, 0.55], [1.6, 0.8]], r: 0.95, y: 4.9 } as const;
/** Über dem Marktplatz sitzt der Abfluss der Wanne: Das ist hier der Himmel. */
export const ABFLUSS = { x: BRUNNEN.x, z: BRUNNEN.z, r: 2.1, y: 10.2 } as const;
/** Vom undichten Rand fällt das Wasser in eine Rinne, einen halben Trinkhalm, und darin zum Rad. */
export const RINNE = { von: { x: 12.9, y: 5.3, z: -1.5 }, nach: { x: 9.8, y: 4.1, z: -4.5 } } as const;

const TRITT = 0.42;
/** Stufen, die von `x` aus hinabführen, je Stufe 0,3 tiefer, die erste schon eine unter `oben`. `massiv` steht auf dem Boden, sonst sieht man darunter hindurch. */
const stufen = (id: string, x: number, richtung: 1 | -1, z0: number, z1: number, oben: number, zahl: number, tritt: number, massiv: boolean): Flaeche[] =>
  Array.from({ length: zahl }, (_, i) => { const y = Math.round((oben - 0.3 * (i + 1)) * 100) / 100, a = x + richtung * tritt * i, b = a + richtung * tritt; return kiste(`${id}-${i}`, { x0: Math.min(a, b), x1: Math.max(a, b), z0, z1 }, y, massiv ? y : 0.34); });
export const TREPPEN: readonly Flaeche[] = [
  ...stufen('torstufe', TORPLATZ.x1, 1, ABSATZ.z0, ABSATZ.z1, TORHOEHE, 7, TRITT, false),
  ...stufen('marktstufe', ABSATZ.x1, 1, ABSATZ.z0, ABSATZ.z1, ABSATZ.y, 6, TRITT, true),
  ...stufen('oststufe', TERRASSE.x1, 1, 6.1, 7.5, TERRASSE.y, 6, 0.45, true),
  ...stufen('weststufe', 0.4, -1, 4.7, 5.6, TERRASSE.y, 6, 0.45, true),
];
/** Zahnbürstenstiele, die etwas tragen: Ort, wie hoch, wie dick. */
export const PFOSTEN: readonly { x: number; z: number; y: number; r: number }[] = [
  { x: -2.15, z: 2.35, y: 4.5, r: 0.13 }, { x: 2.35, z: 2.35, y: 4.5, r: 0.13 }, { x: 2.35, z: 0.3, y: 4.5, r: 0.13 }, { x: -3.2, z: -1.15, y: 4.5, r: 0.12 }, { x: 5.75, z: 0.6, y: 2.06, r: 0.11 }, { x: 5.75, z: 2, y: 2.06, r: 0.11 },
  { x: RINNE.von.x + 0.15, z: RINNE.von.z + 0.35, y: 5.15, r: 0.09 }, { x: 11.35, z: -3.45, y: 4.55, r: 0.09 },
];

// ---------------------------------------------------------------- Bauplätze

/** Dorthin schaut die Vorderseite. */
export type Front = readonly [nx: -1 | 0 | 1, nz: -1 | 0 | 1];
export interface Bauplatz {
  nr: number; id: string; form: 'kiste' | 'rund';
  /** Mitte, Maße und Höhe ab `y0`, örtlich. Bei `rund` sind b und t der Durchmesser. */
  x: number; z: number; b: number; t: number; y0: number; h: number; front: Front;
  /** Hier ist Platz für einen Laden; so steht die Theke davor. `tief`: Hinter ihr hat jemand Platz. */
  theke: { x: number; z: number; tief: boolean } | null;
  /** Oben spitz: Dort hinauf kommt niemand. */
  spitz: boolean;
  /** Steht immer hier und wird nicht ausgewürfelt. `block`: nur ein Laden in einer Wand, die schon da ist. `stand`: ein Marktstand. */
  immer: 'rathaus' | 'pumpwerk' | 'block' | 'stand' | null;
}
/** Maße der Theke: breit, tief, hoch. Ein Marktstand ist breiter und hat ein Tuch darüber, auf das man springen kann. */
export const THEKE = { b: 1.15, t: 0.4, h: 0.72 } as const;
export const STAND = { b: 1.5, t: 0.8, h: 0.8, tuchB: 2, tuchT: 1.5, tuch: 2.2 } as const;
/** So weit neben der Mitte der Vorderseite steht die Theke; auf der anderen Seite ist die Tür, und wo ein Gerüst steht, ganz außen das. */
const NEBEN = 0.42;
type Roh = Omit<Bauplatz, 'nr' | 'theke' | 'spitz' | 'immer'> & { laden?: 'tief' | 'flach'; spitz?: boolean; immer?: Bauplatz['immer']; neben?: number };
function platz({ laden, spitz = false, immer = null, neben = NEBEN, ...p }: Roh, nr: number): Bauplatz {
  const [nx, nz] = p.front, weg = (nx ? p.b : p.t) / 2 + (laden === 'tief' ? 0.75 : 0.2), breit = nx ? p.t : p.b, seite = immer === 'block' ? 0 : Math.min(neben, breit / 2 - THEKE.b / 2 + 0.1);
  return { ...p, nr, spitz, immer, theke: !laden ? null : { x: p.x + nx * weg - nz * seite, z: p.z + nz * weg + nx * seite, tief: laden === 'tief' } };
}
const P = PFLASTER, T = TERRASSE.y, G = TORHOEHE, S: Front = [0, 1], N: Front = [0, -1], W: Front = [-1, 0], O: Front = [1, 0];
const haus = (id: string, x: number, z: number, b: number, t: number, y0: number, h: number, front: Front, mehr: Partial<Roh> = {}): Roh => ({ id, form: 'kiste', x, z, b, t, y0, h, front, ...mehr });
const turm = (id: string, x: number, z: number, r: number, y0: number, h: number, front: Front, mehr: Partial<Roh> = {}): Roh => ({ id, form: 'rund', x, z, b: 2 * r, t: 2 * r, y0, h, front, ...mehr });
/** Ein Laden in einer Wand, die schon steht: `z` ist die Wand. */
const block = (id: string, x: number, z: number, front: Front): Roh => haus(id, x, z - front[1] * 0.05, 1.9, 0.1, P, 2, front, { laden: 'tief', immer: 'block' });
const stand = (id: string, x: number, z: number, front: Front): Roh => haus(id, x, z, STAND.b, STAND.t, P, STAND.h, front, { immer: 'stand' });
export const BAUPLAETZE: readonly Bauplatz[] = [
  // Die Ladenstraße am Kanal.
  haus('n1', -7.1, -8.25, 2.4, 2.3, P, 3.1, S, { laden: 'tief' }), turm('n2', -4.5, -8.3, 1, P, 5.2, S, { spitz: true }), haus('n3', -1.9, -8.25, 2.6, 2.3, P, 2.7, S, { laden: 'tief' }),
  turm('n4', 1, -8.25, 1.05, P, 3.9, S, { laden: 'tief' }), haus('n5', 3.5, -8.25, 2.6, 2.3, P, 3.3, S, { laden: 'tief' }), turm('n6', 6, -8.3, 1, P, 6.2, S, { spitz: true }),
  haus('pumpwerk', 9.4, -8.1, 2.6, 2.4, P, 2.8, S, { immer: 'pumpwerk' }), turm('rathaus', 14, -7.3, 2, P, 3, S, { immer: 'rathaus', spitz: true }),
  // Rund um den Marktplatz.
  haus('e1', 18.2, -5.2, 2.4, 2.8, P, 3.4, W, { laden: 'flach' }), haus('e2', 18.1, 5.4, 2.6, 3, P, 3.9, W, { laden: 'flach' }),
  // Auf der Terrasse.
  turm('s1', -3.2, 7.7, 0.75, T, 2.6, N, { laden: 'flach' }), haus('s2', -0.9, 7.75, 2.2, 1.5, T, 2.1, N, { laden: 'flach' }), turm('s3', 1.6, 7.7, 0.78, T, 3.4, N, { spitz: true }),
  haus('s4', 4, 7.75, 2.4, 1.5, T, 2.5, N, { laden: 'flach', neben: 0.72 }), haus('s5', 7.1, 7.75, 2.2, 1.5, T, 1.9, N, { laden: 'flach' }), turm('s6', 9.6, 7.7, 0.8, T, 4.2, N, { spitz: true }),
  // Auf der Galerie und in der Ecke im Südwesten.
  haus('g1', -7.4, 0.3, 2, 2.4, G, 2.3, O, { laden: 'flach' }), turm('g2', -4.7, -0.45, 0.85, G, 2.9, S, { laden: 'flach' }), haus('h1', -7.1, 6.9, 2.6, 2.8, P, 3, O, { laden: 'flach' }),
  // Unter der Galerie und unter der Terrasse.
  block('w1', -7.3, UNTERBAU.z0, N), block('w2', -5.2, UNTERBAU.z0, N), block('w3', -6.2, UNTERBAU.z1, S), block('u1', 2.4, TERRASSE.z0, N), block('u2', 4.7, TERRASSE.z0, N), block('u3', 8.3, TERRASSE.z0, N), block('u4', 10.7, TERRASSE.z0, N),
  // Marktstände.
  stand('m1', 11.3, 3.3, N), stand('m2', 14.6, 4.5, N), stand('m3', 11.9, -2.9, S), stand('m4', 15.4, -3.6, S),
].map(platz);

/** Gerüste aus Wattestäbchen: Daran klettert man auf das Dach daneben. */
export const GERUESTE: readonly { an: string; x: number; z: number; b: number; t: number; y0: number; y: number }[] = [
  { an: 'n3', x: -1, z: -6.98, b: 0.6, t: 0.24, y0: P, y: P + 2.7 }, { an: 'n5', x: 4.5, z: -6.98, b: 0.6, t: 0.24, y0: P, y: P + 3.3 }, { an: 'e2', x: 16.68, z: 6.6, b: 0.24, t: 0.6, y0: P, y: P + 3.9 },
  { an: 'h1', x: -7.1, z: 5.38, b: 0.6, t: 0.24, y0: P, y: P + 3 }, { an: 'g1', x: -7.4, z: 1.62, b: 0.6, t: 0.24, y0: G, y: G + 2.3 }, { an: 's4', x: 3.1, z: 6.88, b: 0.6, t: 0.24, y0: T, y: T + 2.5 },
];

/** Zwischen eng stehenden Häusern ist gestapelt, was gerade nicht gebraucht wird, bis zum niedrigeren Dach: Sonst fiele jemand in einen Spalt, aus dem er nicht mehr herauskommt. */
export const STAPEL: readonly (Kasten & { y0: number; y: number })[] = [
  ...[[-5.9, -5.1, 3.4], [-3.9, -3.2, 3], [-0.6, 0.25, 3], [1.7, 2.2, 3.6], [4.8, 5.35, 3.6]].map(([x0, x1, y]) => ({ x0: x0!, x1: x1!, z0: STADTRAND.z0, z1: -7.12, y0: P, y: y! })),
  ...[[-2.7, -2, 4.5], [0.2, 1.1, 4.5], [2.1, 2.8, 4.9], [8.2, 9.1, 4.3]].map(([x0, x1, y]) => ({ x0: x0!, x1: x1!, z0: 7.02, z1: STADTRAND.z1, y0: T, y: y! })),
];

/** Der Aufzug: ein Flaschendeckel am Seil, neben dem Torplatz. Man läuft darauf, und er fährt. */
export const AUFZUG = { x: 0, z: 3.15, r: 0.5, unten: { x: 0, y: P, z: 4.05 }, oben: { x: 0, y: G, z: 2.05 }, saeule: 0.72 } as const;

/** Alles, woran man stößt und worauf man steht, noch örtlich. Das Bild baut nach derselben Liste. */
export const STADTKOERPER: readonly Flaeche[] = [
  kiste('grund', STADTRAND, 0, 1),
  kiste('pflaster-nord', { x0: STADTRAND.x0, x1: KANAL.x1, z0: STADTRAND.z0, z1: KANAL.z0 }, P, P), kiste('pflaster-sued', { x0: STADTRAND.x0, x1: KANAL.x1, z0: KANAL.z1, z1: STADTRAND.z1 }, P, P), kiste('pflaster-ost', { x0: KANAL.x1, x1: STADTRAND.x1, z0: STADTRAND.z0, z1: STADTRAND.z1 }, P, P),
  // Zwei Stege über den Kanal.
  ...[-3.1, 4.6].map((x, i) => kiste(`steg-${i}`, { x0: x - 0.6, x1: x + 0.6, z0: KANAL.z0 - 0.15, z1: KANAL.z1 + 0.15 }, P, 0.12)),
  kiste('pfeiler', PFEILER, STADTRAND.decke, STADTRAND.decke, { spitz: true }), kiste('torplatz', TORPLATZ, G, 0.3), kiste('galerie', GALERIE, G, 0.3), kiste('unterbau', UNTERBAU, G - 0.3, G - 0.3),
  kiste('terrasse', TERRASSE, T, T), kiste('absatz', ABSATZ, ABSATZ.y, 0.34), kiste('feile', FEILE, FEILE.y, 0.14), ...TREPPEN,
  ...PFOSTEN.map((p, i) => saeule(`pfosten-${i}`, p.x, p.z, p.r, p.y, p.y, { spitz: true })), ...[-1, 1].map((s) => saeule(`aufzug-${s}`, AUFZUG.x + s * AUFZUG.saeule, AUFZUG.z, 0.07, G + 1.6, G + 1.6, { spitz: true })),
  saeule('brunnen', BRUNNEN.x, BRUNNEN.z, BRUNNEN.r, BRUNNEN.y, BRUNNEN.y), saeule('brunnensaeule', BRUNNEN.x, BRUNNEN.z, 0.3, 2.3, 2.3, { spitz: true }),
  kiste('rad', { x0: WASSERRAD.x - WASSERRAD.r, x1: WASSERRAD.x + WASSERRAD.r, z0: WASSERRAD.z - WASSERRAD.breit / 2, z1: WASSERRAD.z + WASSERRAD.breit / 2 }, WASSERRAD.y + WASSERRAD.r, WASSERRAD.y + WASSERRAD.r, { spitz: true }),
  ...STEINPLATZ.stufen.map(([r, y], i) => saeule(`steinstufe-${i}`, STEINPLATZ.x, STEINPLATZ.z, r, y, y)), saeule('steinmaschine', STEINPLATZ.x, STEINPLATZ.z, STEINPLATZ.r, STEINPLATZ.y, STEINPLATZ.y, { spitz: true }),
  ...BAUPLAETZE.flatMap((p): Flaeche[] => {
    const l: Flaeche[] = [];
    if (p.immer === 'stand') l.push({ id: p.id, x: p.x, z: p.z, b: p.b, t: p.t, y: p.y0 + p.h, dicke: p.h }, { id: `${p.id}-tuch`, x: p.x, z: p.z, b: STAND.tuchB, t: STAND.tuchT, y: p.y0 + STAND.tuch, dicke: 0.12 });
    else if (p.immer !== 'block') l.push({ id: p.id, x: p.x, z: p.z, b: p.b, t: p.t, y: p.y0 + p.h, dicke: p.h, ...(p.form === 'rund' ? { rund: true } : {}), ...(p.spitz ? { spitz: true } : {}) });
    if (p.theke) l.push({ id: `${p.id}-theke`, x: p.theke.x, z: p.theke.z, b: p.front[0] ? THEKE.t : THEKE.b, t: p.front[0] ? THEKE.b : THEKE.t, y: p.y0 + THEKE.h, dicke: THEKE.h });
    return l;
  }),
  ...STAPEL.map((s, i) => kiste(`stapel-${i}`, s, s.y, s.y - s.y0)),
  ...GERUESTE.map((g): Flaeche => ({ id: `geruest-${g.an}`, x: g.x, z: g.z, b: g.b, t: g.t, y: g.y, dicke: g.y - g.y0, griffig: 2 })),
];
/** Dasselbe in der Welt der Regeln. */
export const STADTFEST: readonly Flaeche[] = STADTKOERPER.map((f) => ({ ...f, x: STADTEINGANG.x + f.x, z: STADTEINGANG.z + f.z, y: STADTEBENE + f.y }));
/** Im Kanal watet man. */
export const imKanal = (p: Punkt3): boolean => { const o = oertlich(p); return o.y < 0.05 && o.x > KANAL.x0 && o.x < KANAL.x1 && o.z > KANAL.z0 && o.z < KANAL.z1; };

// ---------------------------------------------------------------- Hinein, heraus, hinauf

/** Hier steht, wer davor steht, und hier kommt an, wer hineinläuft. */
export const stadtDavor: Punkt3 = { x: STADTEINGANG.x, y: 0, z: STADTEINGANG.z - 0.8 };
export const stadtDrin: Punkt3 = stadtOrt(0, TORHOEHE, 1);
/** So muss man darauf zulaufen, damit es zählt: kräftig, gerade, und nah genug. */
const VORAUS = { will: 0.35, gerade: 0.75, heran: 0.45, daneben: 0.5 } as const;

/**
 * Läuft er gerade durch das Loch oder auf den Aufzug? Welcher von beiden, und in welche Richtung (`rueck`: hinaus oder hinunter). Wer nur vorbeiläuft, bleibt, wo er ist.
 */
export function stadtVoraus(p: Punkt3, lenkung: Punkt): { was: 'stadtloch' | 'stadtaufzug'; rueck: boolean } | null {
  const l = Math.hypot(lenkung.x, lenkung.z);
  if (l < VORAUS.will) return null;
  const nachSueden = lenkung.z / l >= VORAUS.gerade, nachNorden = lenkung.z / l <= -VORAUS.gerade, { x, z } = oertlich(p);
  if (!imStadt(p.y)) return Math.abs(p.y) <= MENSCH.stufe && nachSueden && Math.abs(x) <= VORAUS.daneben && z <= 0 && z >= -VORAUS.heran ? { was: 'stadtloch', rueck: false } : null;
  const y = p.y - STADTEBENE;
  if (Math.abs(y - TORHOEHE) < 0.05) {
    if (nachNorden && Math.abs(x) <= VORAUS.daneben && z >= 0 && z <= VORAUS.heran) return { was: 'stadtloch', rueck: true };
    return nachSueden && Math.abs(x) <= AUFZUG.r && z >= TORPLATZ.z1 - 0.4 && z < AUFZUG.z ? { was: 'stadtaufzug', rueck: true } : null;
  }
  return Math.abs(y - PFLASTER) < 0.05 && nachNorden && Math.abs(x) <= AUFZUG.r && z >= AUFZUG.z && z <= AUFZUG.z + 0.7 ? { was: 'stadtaufzug', rueck: false } : null;
}

// ---------------------------------------------------------------- Was der Zufall der Runde baut

/** Woraus ein Haus ist. Kisten und Türme haben je ihre eigenen. */
export type Kistenbau = 'seife' | 'schachtel' | 'platine' | 'fliesen' | 'schwamm' | 'handtuch' | 'batterien';
export type Turmbau = 'klorolle' | 'tube' | 'shampoo' | 'lockenwickler' | 'tiegel' | 'becher' | 'badekugel';
export const KISTENBAU: readonly Kistenbau[] = ['seife', 'schachtel', 'platine', 'fliesen', 'schwamm', 'handtuch', 'batterien'];
/** Die beiden letzten sind oben rund oder schmal und stehen nur, wo ohnehin niemand hinaufkommt. */
export const TURMBAU: readonly Turmbau[] = ['klorolle', 'tiegel', 'lockenwickler', 'becher', 'badekugel', 'shampoo', 'tube'];
export type Ladenart =
  | 'baecker' | 'knoepfe' | 'lampen' | 'schmiede' | 'stoffe' | 'teehaus' | 'schrott' | 'seife' | 'pilze' | 'zahnarzt' | 'karten' | 'gondeln' | 'honig' | 'buecher' | 'huete' | 'murmeln' | 'uhren' | 'fische';
export const LAEDEN: readonly Ladenart[] = ['baecker', 'knoepfe', 'lampen', 'schmiede', 'stoffe', 'teehaus', 'schrott', 'seife', 'pilze', 'zahnarzt', 'karten', 'gondeln', 'honig', 'buecher', 'huete', 'murmeln', 'uhren', 'fische'];
/** So viele Farbtöne hat jedes Haus, und so viele jede Rasse. */
export const FARBTOENE = 6, KAEFERFARBEN = 5;
export interface Hausplan { bau: Kistenbau | Turmbau | null; ton: number; laden: Ladenart | null; /** Dach, Fenster, Blumen: Das Bild würfelt damit weiter. */ samen: number }

/**
 * Welches Haus wo steht, in welcher Farbe und mit welchem Laden: aus einer Zahl, die runde.ts je Runde würfelt und allen schickt. Jedes Gerät baut daraus dieselbe
 * Stadt. Die Körper bleiben dabei, wie sie sind: Was sich ändert, sieht man nur.
 */
export function stadtplan(wurf: number): readonly Hausplan[] {
  const z = zufallAus(wurf), eins = (n: number): number => Math.floor(z() * n) % n;
  const mische = <X>(l: readonly X[]): X[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = eins(i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };
  /** Zieht reihum aus einem gemischten Stapel, dann aus dem nächsten: So kommt alles vor, und nichts steht gleich zweimal nebeneinander. */
  const stapel = <X>(l: readonly X[]): (() => X) => { let da: X[] = [], letzte: X | null = null; return () => { if (da.length === 0) { da = mische(l); if (da[0] === letzte && da.length > 1) da.push(da.shift()!); } return (letzte = da.shift()!); }; };
  const kiste = stapel(KISTENBAU), flach = stapel(TURMBAU.slice(0, 5)), hoch = stapel(TURMBAU.slice(5).concat('klorolle', 'lockenwickler')), laden = stapel(LAEDEN), ton = stapel(Array.from({ length: FARBTOENE }, (_, i) => i));
  return BAUPLAETZE.map((p) => ({
    bau: p.immer ? null : p.form === 'kiste' ? kiste() : p.spitz ? hoch() : flach(), ton: ton(), laden: p.theke || p.immer === 'stand' ? laden() : null, samen: eins(2 ** 31),
  }));
}

/** Hier kann das Glänzende liegen, das ein Händler sucht: auf Dächern, im Kanal und in Ecken. Örtlich. */
export const FUNDORTE: readonly Punkt3[] = [
  { x: -7.4, y: G + 2.3, z: 0.3 }, { x: -1.6, y: P + 2.7, z: -8.3 }, { x: 3.6, y: P + 3.3, z: -8.3 }, { x: -7.8, y: 0, z: -4.5 }, { x: 18.6, y: P, z: -8.3 }, { x: 18.6, y: P, z: 7.9 },
  { x: 11.3, y: P + STAND.tuch, z: 3.3 }, { x: 11.5, y: T, z: 7.8 }, { x: -1.2, y: P, z: 1.1 }, { x: 7, y: P, z: 5 },
];

/**
 * Wie viel Wasser aus der Wanne kommt, 0 bis 1: Aus dem undichten Abfluss tropft immer etwas, und je weiter die Wanne überläuft, desto mehr. Davon hängt ab, wie schnell das
 * Rad dreht und wie hell die Laternen sind.
 */
export const wasserdruck = ({ wanne }: Pick<Welt, 'wanne'>): number => 0.4 + 0.6 * klemme(wanne.ueber, 0, 1);
