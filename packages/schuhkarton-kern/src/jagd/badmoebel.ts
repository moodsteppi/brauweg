/**
 * Was im Bad fest steht: jede Platte, jede Rippe und jeder Halt, an dem man stößt, steht oder klettert. Das Modell im Client (badezimmer.ts dort) zeichnet
 * nach genau diesen Zahlen. Wo es liegt, zeigt der Plan in badezimmer.ts hier.
 *
 * So kommt man hinauf:
 *   Wannenrand     Die Ranke aus dem großen Topf wächst links über die Kacheln. Dazwischen hängen das Badetuch und der Vorhang. Rechts an der Seite steht eine Liane mit federnden
 *                  Blättern: Daran klettert niemand, man springt von Blatt zu Blatt (blattsprung.ts).
 *   Kippfenster    Vom hinteren Wannenrand aus: rechts über zwei Ablagen, von einer zur nächsten gesprungen, links am Handtuch hinauf. Draußen liegt der Wildgarten.
 *   Waschtisch     Zwei Schubladen stehen offen, daneben hängt ein Faden Zahnseide.
 *   Klo            Der Tritthocker, zwei Stufen.
 *   Heizung        Am Handtuch.
 * Aus dem Wasser heraus: Beide Ranken und das Badetuch hängen auch innen hinunter, und in der Ecke lehnt eine Leiter aus Wattestäbchen. Oder über ein Boot.
 */
import { BAD, HEIZRAUM, WANNE } from './badezimmer.js';
import type { Flaeche, Punkt, Punkt3, Rechteck } from './typen.js';
import { KLETTERN, MENSCH } from './werte.js';
import { FENSTERWEG } from './wildgarten.js';

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });

export type BadteilArt = 'sims' | 'wanne' | 'wannengrund' | 'ranke' | 'badetuch' | 'vorhang' | 'staebchen' | 'schiff' | 'hahn' | 'flasche'
  | 'blumentopf' | 'stamm' | 'waschtisch' | 'becken' | 'lade' | 'zahnseide' | 'zahnbuerste' | 'zahnglas' | 'zahnpasta' | 'heizrippe' | 'heizrohr' | 'heiztuch'
  | 'klo' | 'spuelkasten' | 'tritt' | 'fenstersims' | 'ablage' | 'fensterhandtuch' | 'kessel';
export interface Badteil extends Flaeche { art: BadteilArt }
/** `y`: Oberkante, `dicke`: so weit reicht es hinunter, ohne Angabe bis zum Boden. */
const teil = (art: BadteilArt, y: number, r: Rechteck, mehr: { dicke?: number; rund?: boolean; spitz?: boolean; griffig?: boolean } = {}): Omit<Badteil, 'id'> => ({
  art, y, dicke: mehr.dicke ?? y, ...r, ...(mehr.rund ? { rund: true } : {}), ...(mehr.spitz ? { spitz: true } : {}), ...(mehr.griffig ? { griffig: KLETTERN.imHaus } : {}),
});
const rund = (x: number, z: number, b: number): Rechteck => ({ x, z, b, t: b });

// ---------------------------------------------------------------- Die Wanne

/** Innen: So weit reicht das Wasser. */
export const BECKEN = { x0: 9, x1: 21, z0: 58.5, z1: 63.1, grund: 2 } as const;
export const imBecken = (x: number, z: number, rand = 0): boolean => x > BECKEN.x0 - rand && x < BECKEN.x1 + rand && z > BECKEN.z0 - rand && z < BECKEN.z1 + rand;
/**
 * So hoch steht das Wasser, wenn alles in Ordnung ist, und so hoch, wenn die Wanne überläuft. `tief`: So weit unter dem Spiegel sind die Füße eines Schwimmers,
 * der Kopf bleibt draußen. Bis zum Rand ist es für ihn zu weit, um sich hochzuziehen; auf ein Boot kommt er.
 */
export const PEGEL = { ruhe: 3.55, voll: WANNE.rand + 0.04, tief: 0.8 } as const;
/** Das große Schiff liegt an der Stöpselkette fest: Es dümpelt, treibt aber nicht ab und steigt auch nicht mit dem Wasser. Auf ihm steht das Kästchen. */
export const SCHIFF = { x: 15, z: 60.8, b: 3.1, t: 2, deck: 4.35 } as const;
/** Der Wasserhahn am linken Ende. `griff`: Daran dreht man, vom Sims aus; `strahl`: Dort trifft das Wasser auf. */
export const HAHN = { x: 8.1, z: 60.8, b: 0.9, t: 1.1, hoch: 1.7, griff: { x: 7.6, y: 5.0, z: 60.8 }, strahl: { x: 9.9, z: 60.8 } } as const;

const RAND = WANNE.rand, W = WANNE, B = BECKEN;
/** So weit steht vor, woran man klettert. */
const HALT = 0.3;
/** Ranken: außen vom Boden bis auf den Rand und innen vom Rand bis unter Wasser. `topf`: Aus diesem Topf wächst sie. Die zweite ist außen eine Liane, nur ihr Stamm steht fest. */
export const RANKEN = [
  { nr: 0, topf: 0, aussen: von(8.2, 9.4, W.z0 - HALT, W.z0), innen: von(9.3, 10.3, B.z0, B.z0 + HALT) },
  { nr: 1, topf: 1, aussen: von(W.x1, W.x1 + HALT, 60.8, 61.3), innen: von(B.x1 - HALT, B.x1, 59.8, 60.8) },
] as const;
export const BADETUCH = { aussen: von(15.8, 17.6, W.z0 - HALT, W.z0), innen: von(16, 17.4, B.z0, B.z0 + 0.22) } as const;
/** Der Vorhang ist zur Seite geschoben. `falten`: Dort hängt er in dicken Falten bis fast auf den Boden; `stange`: So hoch hängt sie, vom linken Wandende über die Wanne. */
export const VORHANG = { halt: von(19.9, 22.1, W.z0 - HALT, W.z0), falten: von(19.7, 22.3, 56.2, W.z0 - HALT), stange: { y: 10.4, z: 57.1, x0: BAD.x0, x1: 22.6 } } as const;
export const STAEBCHEN = von(18.6, 19.6, B.z0, B.z0 + 0.22);

// ---------------------------------------------------------------- Der Rest

/** Groß, mittel und klein. In der Erde des großen steht man zwischen den Blättern: Dort sieht einen das Alien erst von nahem. `rand`: so hoch ist der Topf, `krone`: So hoch reicht das Grün, vom Boden aus. */
export const TOEPFE = [
  { x: 5.7, z: 55.55, b: 2.8, y: 0, rand: 1.5, krone: 7.6 }, { x: 24, z: 58.9, b: 1.8, y: 0, rand: 1.3, krone: 4.4 }, { x: 4.75, z: 52.7, b: 0.8, y: 4, rand: 0.75, krone: 1.9 },
] as const;
/** Der Waschtisch steht an der linken Wand. `platte`: Oberkante. */
export const WASCHTISCH = { x0: BAD.x0, x1: 7.4, z0: 48, z1: 53.3, platte: 4 } as const;
/** Die Schale oben darauf, und der Spiegel darüber an der Wand. */
export const WASCHBECKEN = { x: 5.5, z: 50.4, b: 2.5, hoch: 0.8 } as const;
export const SPIEGEL = { x: BAD.x0 + 0.12, z0: 48.4, z1: 52.9, y0: 5.4, y1: 9.8 } as const;
/** Offen stehen gelassen, die obere etwas weniger. */
export const LADEN = [{ ...von(7.4, 8.9, 48.2, 50.2), y: 1.35, hoch: 1.05 }, { ...von(7.4, 8.4, 50.5, 52.5), y: 2.7, hoch: 1.05 }] as const;
export const ZAHNSEIDE = { faden: von(7.4, 7.62, 52.78, 53.22), dose: { x: 6.85, z: 52.95, b: 0.75, t: 0.45, h: 0.55 } } as const;
export const ZAHNBUERSTE = { x: 4.6, z: 48.65, b: 0.7, h: 2.7 } as const;
export const ZAHNGLAS = { x: 6.55, z: 48.65, b: 1.0, h: 1.4 } as const;
export const ZAHNPASTA = { x: 5.9, z: 52.25, b: 0.8, t: 1.0, h: 0.5 } as const;
/**
 * Vor der rechten Wand: vier dicke Rippen mit drei Spalten dazwischen, in die genau einer passt. Hinter ihnen bleibt so viel Platz, dass auch die Kreatur und der Flitzer
 * hindurchkommen: Dort, von vorn nicht zu sehen, fängt der Spinnentunnel an (VERBINDUNG in grund.ts).
 */
export const HEIZUNG = { x0: 25.05, x1: 26.45, z0: 50.2, rippe: 0.5, spalt: 0.75, rippen: 4, hoch: 5 } as const;
/** Der Kessel im Heizraum liegt längs an der Wand zur Garage. `rad`: das Ventil, an dem man zu weit dreht, damit das ganze Haus überheizt. */
export const KESSEL = { x0: 33.35, x1: HEIZRAUM.x1, z0: 47.8, z1: 51.2, hoch: 1.85, rad: { x: 33.3, y: 0.95, z: 49.9 } } as const;
const rippe = (i: number): number => HEIZUNG.z0 + i * (HEIZUNG.rippe + HEIZUNG.spalt);
const HEIZENDE = rippe(HEIZUNG.rippen - 1) + HEIZUNG.rippe;
/** Das Handtuch hängt über den beiden letzten Rippen und verschließt den Spalt dazwischen. */
export const HEIZTUCH = von(HEIZUNG.x0 - HALT, HEIZUNG.x0, rippe(HEIZUNG.rippen - 2) + 0.05, HEIZENDE - 0.05);
/** Das Klo an der hinteren Wand. `brille`: Oberkante, dort liegt der Deckel. */
export const KLO = { x0: 26.1, x1: 29.1, z0: 59.9, z1: 62.5, brille: 3.4, kasten: { ...von(25.7, 29.5, 62.5, BAD.z1), y: 5.6 } } as const;
export const TRITTE = [{ ...von(26.7, 28.5, 57.5, 58.45), y: 1.25 }, { ...von(26.7, 28.5, 58.45, 59.4), y: 2.4 }] as const;

/** Hier steht, wer den Deckel aufhebelt: auf der oberen Stufe davor. */
export const KLOSTAND: Punkt3 = { x: 27.6, y: 2.4, z: 58.95 };
/** Die Mitte der Schüssel. `rand`: So weit ist sie offen, `wasser`: so hoch steht es, `grund`: Dort ist das Loch, durch das es einen hinunterreißt. */
export const SCHUESSEL = { x: 27.6, z: 61.1, rand: 0.98, wasser: 2.5, grund: 1.6 } as const;
/**
 * Und hier kommt man wieder heraus: aus einem dicken Rohr im Garten links vom Haus, das vor dem Zaun aus der Erde ragt. `z0`: seine Mündung, sie zeigt nach Norden;
 * `davor`: Dort landet man im Gras.
 */
export const AUSLASS = { x: -7.2, z0: 30.2, z1: 31.75, b: 1.8, hoch: 1.75, innen: 0.2, davor: { x: -7.2, y: 0, z: 28.9 } } as const;
export const AUSLASSROHR: Flaeche = { id: 'auslass', ...von(AUSLASS.x - AUSLASS.b / 2, AUSLASS.x + AUSLASS.b / 2, AUSLASS.z0, AUSLASS.z1), y: AUSLASS.hoch, dicke: AUSLASS.hoch, spitz: true };

/** Reihenfolge und Nummern bleiben: Neues kommt ans Ende. */
export const BADTEILE: readonly Badteil[] = [
  teil('sims', RAND, von(BAD.x0, W.x0, W.z0, W.z1)),
  teil('wanne', RAND, von(W.x0, W.x1, W.z0, B.z0)), teil('wanne', RAND, von(W.x0, B.x0, B.z0, B.z1)), teil('wanne', RAND, von(B.x1, W.x1, B.z0, B.z1)), teil('wanne', RAND, von(W.x0, W.x1, B.z1, W.z1)),
  // Den Grund berührt niemand: Hier hält das Wasser jeden, der hineinfällt.
  teil('wannengrund', PEGEL.ruhe - PEGEL.tief, von(B.x0, B.x1, B.z0, B.z1)),
  ...RANKEN.flatMap((r) => [teil('ranke', RAND, r.aussen, { griffig: r.nr === 0 }), teil('ranke', RAND, r.innen, { griffig: true, dicke: RAND - PEGEL.ruhe + PEGEL.tief })]),
  teil('badetuch', RAND, BADETUCH.aussen, { griffig: true }), teil('badetuch', RAND, BADETUCH.innen, { griffig: true, dicke: RAND - PEGEL.ruhe + PEGEL.tief }),
  teil('vorhang', RAND, VORHANG.halt, { griffig: true }),
  teil('staebchen', RAND, STAEBCHEN, { griffig: true, dicke: RAND - PEGEL.ruhe + PEGEL.tief }),
  teil('schiff', SCHIFF.deck, von(SCHIFF.x - SCHIFF.b / 2, SCHIFF.x + SCHIFF.b / 2, SCHIFF.z - SCHIFF.t / 2, SCHIFF.z + SCHIFF.t / 2), { dicke: 1.3 }),
  teil('hahn', RAND + HAHN.hoch, { x: HAHN.x, z: HAHN.z, b: HAHN.b, t: HAHN.t }, { dicke: HAHN.hoch, spitz: true }),
  teil('flasche', RAND + 2.6, rund(5, 63.1, 1.3), { dicke: 2.6, rund: true, spitz: true }), teil('flasche', RAND + 1.9, rund(5, 58.6, 1.1), { dicke: 1.9, rund: true, spitz: true }),
  ...TOEPFE.map((t) => teil('blumentopf', t.y + t.rand, rund(t.x, t.z, t.b), { dicke: t.rand, rund: true, ...(t.y ? { spitz: true } : {}) })),
  // Durch den Stamm der großen Pflanze geht niemand.
  teil('stamm', 6, rund(TOEPFE[0].x - 0.55, TOEPFE[0].z, 0.5), { dicke: 6 - TOEPFE[0].rand, rund: true, spitz: true }),
  teil('stamm', TOEPFE[1].krone, rund(TOEPFE[1].x, TOEPFE[1].z, 0.8), { dicke: TOEPFE[1].krone - TOEPFE[1].rand, rund: true, spitz: true }),
  teil('waschtisch', WASCHTISCH.platte, von(WASCHTISCH.x0, WASCHTISCH.x1, WASCHTISCH.z0, WASCHTISCH.z1)),
  teil('becken', WASCHTISCH.platte + WASCHBECKEN.hoch, rund(WASCHBECKEN.x, WASCHBECKEN.z, WASCHBECKEN.b), { dicke: WASCHBECKEN.hoch, rund: true, spitz: true }),
  ...LADEN.map((l) => teil('lade', l.y, { x: l.x, z: l.z, b: l.b, t: l.t }, { dicke: l.hoch })),
  teil('zahnseide', WASCHTISCH.platte, ZAHNSEIDE.faden, { griffig: true }),
  teil('zahnseide', WASCHTISCH.platte + ZAHNSEIDE.dose.h, { x: ZAHNSEIDE.dose.x, z: ZAHNSEIDE.dose.z, b: ZAHNSEIDE.dose.b, t: ZAHNSEIDE.dose.t }, { dicke: ZAHNSEIDE.dose.h, spitz: true }),
  teil('zahnbuerste', WASCHTISCH.platte + ZAHNBUERSTE.h, rund(ZAHNBUERSTE.x, ZAHNBUERSTE.z, ZAHNBUERSTE.b), { dicke: ZAHNBUERSTE.h, rund: true, spitz: true }),
  teil('zahnglas', WASCHTISCH.platte + ZAHNGLAS.h, rund(ZAHNGLAS.x, ZAHNGLAS.z, ZAHNGLAS.b), { dicke: ZAHNGLAS.h, rund: true, spitz: true }),
  teil('zahnpasta', WASCHTISCH.platte + ZAHNPASTA.h, { x: ZAHNPASTA.x, z: ZAHNPASTA.z, b: ZAHNPASTA.b, t: ZAHNPASTA.t }, { dicke: ZAHNPASTA.h }),
  ...Array.from({ length: HEIZUNG.rippen }, (_, i) => teil('heizrippe', HEIZUNG.hoch, von(HEIZUNG.x0, HEIZUNG.x1, rippe(i), rippe(i) + HEIZUNG.rippe))),
  // Der letzte Spalt steckt hinter dem Handtuch: Da kommt niemand hinein.
  teil('heizrippe', HEIZUNG.hoch, von(HEIZUNG.x0, HEIZUNG.x1, rippe(HEIZUNG.rippen - 2) + HEIZUNG.rippe, rippe(HEIZUNG.rippen - 1))),
  // Oben verbindet sie ein dickes Rohr: Darauf läuft man, darunter verschwindet man zwischen den Rippen.
  teil('heizrohr', HEIZUNG.hoch, von(HEIZUNG.x0, HEIZUNG.x1, HEIZUNG.z0, HEIZENDE), { dicke: 0.8 }),
  teil('heiztuch', HEIZUNG.hoch, HEIZTUCH, { griffig: true }),
  teil('klo', KLO.brille, von(KLO.x0, KLO.x1, KLO.z0, KLO.z1)), teil('spuelkasten', KLO.kasten.y, { x: KLO.kasten.x, z: KLO.kasten.z, b: KLO.kasten.b, t: KLO.kasten.t }),
  ...TRITTE.map((t) => teil('tritt', t.y, { x: t.x, z: t.z, b: t.b, t: t.t })),
  // Hinauf zum gekippten Fenster.
  ...([['fenstersims', FENSTERWEG.sims], ...FENSTERWEG.ablagen.map((a) => ['ablage', a] as const), ['fensterhandtuch', FENSTERWEG.handtuch]] as const).map(([art, { x, z, b, t, y, dicke }]) => teil(art, y, { x, z, b, t }, { dicke, griffig: art === 'fensterhandtuch' })),
  // Zu heiß, um sich darauf zu stellen.
  teil('kessel', KESSEL.hoch, von(KESSEL.x0, KESSEL.x1, KESSEL.z0, KESSEL.z1), { spitz: true }),
].map((t, i) => ({ id: `bad-${i}`, ...t }));

// ---------------------------------------------------------------- Verstecke, die niemand wegträgt

/** Der Teppich vor der Wanne: Darauf trocknen nasse Füße. `falte`: Am linken Ende wellt sich sein Rand hoch, darunter kriecht man. */
export const TEPPICH = { ...von(11.8, 18.8, 52.4, 56), falte: von(11.8, 13.6, 52.8, 55.6) } as const;
export const aufTeppich = ({ x, y = 0, z }: Punkt & { y?: number }): boolean => y < 0.3 && y > -0.3 && Math.abs(x - TEPPICH.x) <= TEPPICH.b / 2 && Math.abs(z - TEPPICH.z) <= TEPPICH.t / 2;

const darin = (r: Rechteck, p: Punkt): boolean => Math.abs(p.x - r.x) <= r.b / 2 && Math.abs(p.z - r.z) <= r.t / 2;
/**
 * Steckt er zwischen den Rippen, in den Falten vom Vorhang, unter dem Rand vom Teppich oder im Grün des großen Topfs? Das alles kann das Alien nicht
 * wegheben, darum deckt es nur halb: Aus der Nähe sieht die Hand ihn doch (deckung.ts).
 */
export function imBadversteck({ x, y = 0, z }: Punkt & { y?: number }): boolean {
  if (x < BAD.x0 || x > BAD.x1 || z < BAD.z0) return false;
  const p = { x, z }, topf = TOEPFE[0];
  if (y > -0.1 && y < 0.5) return darin(VORHANG.falten, p) || darin(TEPPICH.falte, p) || (x > HEIZUNG.x0 + MENSCH.radius && x < HEIZUNG.x1 - MENSCH.radius && z > HEIZUNG.z0 && z < rippe(HEIZUNG.rippen - 2));
  return Math.abs(y - topf.rand) < 0.4 && Math.hypot(x - topf.x, z - topf.z) < topf.b / 2;
}
/** Die Orte dazu, etwa für Bots: Hier steht man mitten im Versteck. */
export const BADVERSTECKE: readonly Punkt3[] = [
  { x: VORHANG.falten.x, y: 0, z: VORHANG.falten.z }, { x: TEPPICH.falte.x, y: 0, z: TEPPICH.falte.z },
  ...Array.from({ length: HEIZUNG.rippen - 2 }, (_, i): Punkt3 => ({ x: (HEIZUNG.x0 + HEIZUNG.x1) / 2, y: 0, z: rippe(i) + HEIZUNG.rippe + HEIZUNG.spalt / 2 })),
  { x: TOEPFE[0].x + 0.65, y: TOEPFE[0].rand, z: TOEPFE[0].z },
];
