/**
 * Unter dem Riesenbett im Schlafzimmer: Dort hat das Alien vergessen, was es einmal lesen, reparieren und wegräumen wollte. Bücherstapel, altes Gerät und
 * Umzugskisten stehen so dicht, dass daraus ein Labyrinth geworden ist, doppelt so groß wie das im Kleiderschrank. Ringsum hängt die Bettdecke bis auf den
 * Boden, hinten und links sind Zimmerwand und Kopfende.
 *
 * Hinein läuft man an drei Stellen, ohne Knopf: vorn an der Bettkante, wo der Saum hochgerutscht ist, vorn rechts, wo die Decke ganz hochgeschlagen liegt, und
 * am Fußende. Zu Fuß führt von jeder ein Weg zu jeder anderen. Wer klettert, hat es kürzer: Vorn an der Bettkante geht es über eine Stufe auf einen
 * Bücherstapel, von dort über ein quer liegendes Buch über den Gang hinweg und drüben wieder hinunter, fast bis zum Kästchen; und rechts sperrt ein niedriger
 * Stapel den Gang nur dem, der nicht springt. Das Kästchen steht ganz hinten in der Ecke, davor geht es nach zwei Seiten weiter, zu Fuß und über die Brücke.
 *
 * Hier stehen nur die Zahlen. Was für die Regeln daraus wird, macht arena.ts.
 */
import { ausPlan, gitter } from './irrgang.js';
import type { Punkt, Rechteck } from './typen.js';

const FACH = { b: 1.5, t: 1.45, wand: 0.4 };
/** Das Bett von oben, ohne das Kopfende. `oben`: Darauf liegt man. `unten`: So hoch ist es darunter; auch auf der Brücke steht man noch aufrecht. */
export const BETT = {
  x0: 0.7, x1: 12, z0: 0, z1: 11, oben: 3.2, unten: 2.7, spalten: 6, reihen: 6, /** So dick hängt die Decke herunter. */ saum: 0.3,
  /** So hoch sind die Wände darin, wie im Kleiderschrank: Niemand kommt hinauf, und die Kamera sieht darüber hinweg. */ innen: 1.9,
  /** Darauf klettert man: die Pfeiler der Brücke und das Buch darauf, die Stufen davor (so flach, dass man einfach hinaufläuft), der Stapel im Gang. Die Brücke ist nicht höher als ALIEN.griffHoehe, sonst griffe die Hand auf ihr ins Leere, während jemand darunter steht. */ bruecke: 1.3, stufe: 0.28, huerde: 0.8,
  /** So dick ist das Buch, das die Brücke ist. Darunter läuft man gerade so hindurch. */ brett: 0.16,
} as const;
/** Der erste Streifen steckt in der Zimmerwand und im Kopfende: Dort braucht es keine Wand mehr. */
const GITTER = { x0: BETT.x0 - FACH.wand, z0: BETT.z0 - FACH.wand, ...FACH };
const { streifen, mitte } = gitter(GITTER);
/** Die Mitte eines Fachs unter dem Bett, gezählt von hinten links. */
export const bettfach = mitte;
/** Steht hier jemand unter dem Bett? `y`: so hoch stehen die Füße, ohne Angabe auf dem Boden. Wer darauf liegt oder tief darunter im Tunnel läuft, ist es nicht. */
export const unterBett = ({ x, z, y = 0 }: Punkt & { y?: number }): boolean => y > -0.5 && y < BETT.unten && x > BETT.x0 && x < BETT.x1 && z > BETT.z0 && z < BETT.z1;

/**
 * Wo es hineingeht. `spalte` und `reihe`: das Fach dahinter. `hoch`: So weit nach oben ist dort offen; darüber hängt der Saum.
 *   kante   vorn in der Mitte, der Saum ist ein Stück hochgerutscht
 *   decke   vorn rechts, die Decke ist bis auf das Bett zurückgeschlagen
 *   fuss    am Fußende, ganz hinten
 */
export const BETTTUEREN = {
  kante: { spalte: 2, reihe: 5, hoch: 1.8 }, decke: { spalte: 4, reihe: 5, hoch: BETT.unten }, fuss: { spalte: 5, reihe: 1, hoch: 1.8 },
} as const;

/** Was dort steht. Die ersten drei sind Wände: Bücher, altes Gerät und Kisten. Auf den `buecherstapel` und das `brueckenbuch` klettert man; `bettsaum` ist die Decke ringsum. */
export type Bettart = 'buecherwand' | 'geraetewand' | 'kistenwand' | 'buecherstapel' | 'brueckenbuch' | 'bettsaum';
/* Fach 0 1 2 3 4 5: die ungeraden Zeichen, die geraden sind die Streifen dazwischen. Hinten ist oben, wie auf der Karte. */
const PLAN = [
  '.............',
  '..a.....b....', // Reihe 0: hinten links in der Ecke das Kästchen, rechts eine Sackgasse
  '....KKK.bcc..',
  '....KKK......', // Reihe 1: rechts geht es zum Fußende hinaus
  '..eeKKK.fff..',
  '.....Pg...h..', // Reihe 2
  '.iiGGPgjj....',
  '.............', // Reihe 3: Links ist es zu Ende. In der Mitte liegt das Buch über dem Gang, von einem Stapel zum anderen
  '.kk.lQm.TTTn.',
  '....lQm.TTT..', // Reihe 4: Rechts liegt der Stapel zum Hinüberklettern
  '..ool.M.TTT..',
  '......M......', // Reihe 5: vorn, zum Zimmer
  '.............',
];
const BUECHER = 'aehimo', KISTEN = 'bKgjkM', GERAETE = 'cfGlT', PFEILER = 'PQ', HUERDE = 'n';
const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });

export interface Bettstueck extends Rechteck { art: Bettart; /** Oberkante, und so weit reicht es darunter. */ y: number; dicke: number; /** Außen an der Decke geht es hinauf auf das Bett. */ griffig: boolean }
export const BETTSTUECKE: readonly Bettstueck[] = (() => {
  const stueck = (art: Bettart, y: number, r: Rechteck, dicke = y, griffig = false): Bettstueck => ({ art, ...r, y, dicke, griffig });
  const plan = ausPlan(PLAN, GITTER), alle = (zeichen: string, art: Bettart, y: number): Bettstueck[] => [...zeichen].map((c) => stueck(art, y, plan.get(c)!));
  const { x0, x1, z0, z1, oben, saum, bruecke, brett, stufe, innen } = BETT, { kante, decke, fuss } = BETTTUEREN;
  const [hinten, vorn] = [plan.get('P')!, plan.get('Q')!], suedlich = (r: Rechteck): number => r.z + r.t / 2, links = (s: number): number => streifen('x', s) + FACH.wand, rechts = (s: number): number => streifen('x', s + 1);
  const [vor0, vor1] = [streifen('z', fuss.reihe) + FACH.wand, streifen('z', fuss.reihe + 1)], front = z1 - saum, seite = x1 - saum;
  /** Der Nachttisch steht vor diesem Stück: Dort kommt niemand vom Boden aus hinauf. */
  const nachttisch = 3.6;
  return [
    ...alle(BUECHER, 'buecherwand', innen), ...alle(KISTEN, 'kistenwand', innen), ...alle(GERAETE, 'geraetewand', innen),
    ...alle(PFEILER, 'buecherstapel', bruecke), ...alle(HUERDE, 'buecherstapel', BETT.huerde),
    // Die Stufen zu den Pfeilern: vorn gleich hinter der Bettkante, hinten zum Kästchen hin.
    stueck('buecherstapel', stufe, von(vorn.x - vorn.b / 2, vorn.x + vorn.b / 2, suedlich(vorn), suedlich(vorn) + 0.5)),
    stueck('buecherstapel', stufe, von(hinten.x - hinten.b / 2 - 0.5, hinten.x - hinten.b / 2, hinten.z - hinten.t / 2, hinten.z - hinten.t / 2 + FACH.t)),
    stueck('brueckenbuch', bruecke, von(hinten.x - 0.55, hinten.x + 0.55, suedlich(hinten), vorn.z - vorn.t / 2), brett),
    // Die Decke ringsum. Sie schließt außen bündig mit dem Bett ab, sonst hinge beim Hinaufklettern die Matratze im Weg.
    stueck('bettsaum', oben, von(x0, nachttisch, front, z1)), stueck('bettsaum', oben, von(nachttisch, links(kante.spalte), front, z1), oben, true),
    stueck('bettsaum', oben, von(rechts(kante.spalte), links(decke.spalte), front, z1), oben, true), stueck('bettsaum', oben, von(rechts(decke.spalte), x1, front, z1), oben, true),
    stueck('bettsaum', oben, von(seite, x1, z0, vor0), oben, true), stueck('bettsaum', oben, von(seite, x1, vor1, front), oben, true),
    // Und über den beiden kleineren Eingängen.
    stueck('bettsaum', oben, von(links(kante.spalte), rechts(kante.spalte), front, z1), oben - kante.hoch), stueck('bettsaum', oben, von(seite, x1, vor0, vor1), oben - fuss.hoch),
  ];
})();
/** Hier steht das Kästchen: so weit von der Zimmerwand, dass niemand dahinterfällt, und mit Platz davor. */
export const BETTKASTEN: Punkt = { x: mitte(0, 0).x, z: BETT.z0 + 0.6 };
/** Woran man sie unter allen Möbeln erkennt: Für die Kamera, den Blick des Alien und die Karte gelten sie wie die Wände vom Kleiderschrank. */
export const BETTARTEN: ReadonlySet<string> = new Set(BETTSTUECKE.map((s) => s.art));
