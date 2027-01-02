/**
 * Der Grundriss von Haus und Garten: Außenwände, Gartentüren, Zaun, Tore und was zwischen Haus und Tor im Weg steht.
 *
 *          x -15   -0.6                                      68.6   83
 *   z -14   +-------------------[ Tor ]----------------------------------+
 *           |             Busch TUNNEL Zaun Gras Zaun TUNNEL Bach Gras   Busch TUNNEL | Zaun
 *   z -0.6  |        +-----------------------------[ Tür ]--+  EFEU       | Tor
 *           | Luke [Tür]                                  [Tür] Gras Zaun |
 *           | TUNNEL |                Haus                  | HOLZ TUNNEL |
 *           | Gitter |                                      | Fenster     |
 *           | Gras   |                                      | Bach Abfluss|
 *   z 19.7  | HECKE  |                                      +--=Rolltor=--+--+
 *           | Bach   |                                      |                |
 *           | Zaun-Busch                                  [Tür]    Garage    |
 *       Tor | TUNNEL |                                      |                |
 *   z 46.6  +--------+==============+----+============+-----+                |
 *             |     Bad      | Heizraum  | Terrarien  |     +----------------+ 48.9
 *             |              +---- ------+            |                     86.6
 *             |              Spinnentunnel            |
 *             |              +-----------+            |
 *   z 64.6    +--------------+-----------+------------+
 *
 * Rechts neben der Küche steht die Garage. Sie gehört zum Haus: Dort ist es dunkel, und in den Garten kommt man von ihr aus nur, wo ein Ausgang ist. Das Alien geht durch seine große
 * Tür in der Küche hinein und eine Treppe hinunter, Menschen kommen durch ein Rohr, durch das Loch hinter dem Vorratsschrank oder über die Rutsche (arena.ts). Wie sie liegt: garagenplan.ts.
 *
 * Hinten hängt am Wohnzimmer das Bad (badezimmer.ts), dorthin kommen Menschen unten durch die Tür, und an der Küche der Raum mit den Terrarien (terrarienraum.ts). Der steht offen: Da laufen alle hindurch.
 * Dazwischen liegt der Heizraum mit seiner eigenen Tür. Zwischen Bad und Terrarien führt der Spinnentunnel hin und her (VERBINDUNG), am Heizraum vorbei: Menschen laufen einfach
 * hindurch, auch auf der Kreatur, und die Hand passt nicht hinein.
 *
 * Links und unten um das Bad herum liegt der Wildgarten (wildgarten.ts). Er ist kein Stück von diesem Garten hier, sondern ein Zimmer unter freiem Himmel: Ringsum steht eine
 * Hecke, hinein kommen Menschen nur durch das gekippte Fenster im Bad, und wer dort ist, gilt nicht als ausgebrochen.
 *
 * Wer aus einem Ausgang kommt, ist erst im Garten und noch nicht frei: Das ist er hinter einem der drei Tore. Der Weg dorthin ist ein Wechsel: Etwa zwei
 * Drittel der Zeit rennt er offen über den Rasen, wo ihn das Alien von überall sieht, dazwischen verschluckt ihn zwei- bis viermal etwas Grünes (gruen.ts):
 * hohes Gras, ein Busch, der Gang durch eine dicke Hecke (GROSS: TUNNEL). Kletterstellen (GROSS geschrieben) hat ein Weg höchstens eine, denn wer hängt, kann kaum
 * ausweichen. Das Alien kommt durch die drei Gartentüren hinterher, die für Menschen zu schwer sind. Wie lang ein Weg sein muss, sagt seine Hand: Auch von der
 * anderen Seite des Hauses soll sie noch rechtzeitig da sein. Das prüft jagd-garten.test.ts.
 *
 * Der Garten rechts endet an der Garage: Ihr Rolltor schaut in ihn hinein, und dahinter ist nichts mehr.
 *
 * Rechts vor der Haustür liegt die Strecke für den Flitzer mit einer eigenen Schranke im Zaun (autostrecke.ts).
 */
import { AESTE, AUTOTOR, HUETCHEN, HUETCHENPLAETZE, KIESEL, KIESELREIHEN, SCHANZENSTUFEN, STRECKENTOEPFE } from './autostrecke.js';
import { BAD, BADLOECHER, BADTUER, HEIZRAUM, HEIZTUER } from './badezimmer.js';
import { GARAGE_MASS, feldIn } from './garagenplan.js';
import { TERRARIENRAUM, TERRARIENTUER } from './terrarienraum.js';
import type { Flaeche, Punkt, Rechteck } from './typen.js';
import { FLITZER, MENSCH } from './werte.js';
import { BADECKE, WILDGARTEN, flussBei, imFensterspalt, imWildgarten, imWildgartenMit, inDenWildgarten } from './wildgarten.js';

export const INNEN = { x0: 0, x1: 68, z0: 0, z1: 46 } as const;
export const AUSSENWAND = 0.6;
/** Das Haus samt Wänden. */
export const UMRISS = { x0: INNEN.x0 - AUSSENWAND, x1: INNEN.x1 + AUSSENWAND, z0: INNEN.z0 - AUSSENWAND, z1: INNEN.z1 + AUSSENWAND } as const;
/** Alles, wo jemand sein kann, bis zum Zaun. Im Süden schließt er mit dem Haus ab. */
export const GRUND = { x0: -15, x1: 83, z0: -14, z1: UMRISS.z1 } as const;

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });
const klotz = (id: string, y: number, r: Rechteck): Flaeche => ({ id, y, dicke: y, ...r });

/** Die Garage, innen gemessen: rechts neben der Küche, x 69,2 bis 86 und z 20,3 bis 48,3. Zwischen beiden steht eine Mauer, so dick wie die im Haus: Darin läuft ein Rohr. */
export const GARAGE = feldIn(GARAGE_MASS);
/**
 * So viel tiefer als das Haus liegt sie, eine kleine Treppe des Alien. Das ist nur im Bild so: Die Regeln rechnen auf einer Ebene, und ihr Boden ist dort wie überall 0.
 * Hinunter rückt sie ebene.ts im Client. Was hier darum auf dieser Höhe liegt, ist im Bild so hoch wie der Küchenboden.
 */
export const GARAGENTIEFE = 1.5;
/**
 * Der Spinnentunnel vom Bad zu den Terrarien, innen gemessen: gerade so groß, dass die Kreatur mit einem Reiter hindurchpasst. Er fängt im Bad hinter der Heizung an und endet in
 * der linken Wand vom Terrarienraum. `hoch`: So hoch ist er; darüber geht die Wand weiter.
 */
export const VERBINDUNG = { x0: HEIZRAUM.x0 - AUSSENWAND, x1: TERRARIENRAUM.x0, z0: HEIZRAUM.z1 + AUSSENWAND, z1: 54.25, hoch: 1.75 } as const;
/** Hier ist er zum Heizraum hin offen, in x gemessen und genauso hoch. */
export const TUNNELLUKE = { von: 29.2, bis: 30.9 } as const;
/** Im Tunnel selbst, die Wände an seinen Enden mitgezählt, aber nicht die Luke. */
export const inVerbindung = ({ x, z }: Punkt): boolean => x > VERBINDUNG.x0 && x < VERBINDUNG.x1 && z >= VERBINDUNG.z0 && z <= VERBINDUNG.z1;
/** Im Tunnel oder in seiner Luke: Dort sieht und greift einen niemand. */
export const imSpinnentunnel = (p: Punkt): boolean => inVerbindung(p) || (p.x > TUNNELLUKE.von && p.x < TUNNELLUKE.bis && p.z > HEIZRAUM.z1 && p.z < VERBINDUNG.z0);
/** Haus, Garten, Garage, Bad, Terrarien und Wildgarten zusammen, etwa für Karte und Wegenetz. In den Ecken daneben ist nichts. */
export const GELAENDE = { ...GRUND, x1: GARAGE.x1 + AUSSENWAND, z1: WILDGARTEN.z1 } as const;

/** Die Mauer zur Küche gehört zur Garage: Wer durch das Loch darin kriecht, ist nicht draußen. */
export const inGarage = (p: Punkt): boolean => p.x > INNEN.x1 && p.x <= GARAGE.x1 && p.z >= GARAGE.z0 && p.z <= GARAGE.z1;
/** Genauso der Raum mit den Terrarien. */
export const imTerrarienraum = (p: Punkt): boolean => p.z > INNEN.z1 && p.z <= TERRARIENRAUM.z1 && p.x <= TERRARIENRAUM.x1 && p.x >= TERRARIENRAUM.x0;
/** Und der Heizraum mit der Mauer zum Wohnzimmer und dem ganzen Tunnel. Zum Bad hin reicht er bis in die Mitte der Wand. */
export const imHeizraum = (p: Punkt): boolean => inVerbindung(p) || (p.z > INNEN.z1 && p.z <= VERBINDUNG.z0 && p.x > HEIZRAUM.x0 - AUSSENWAND / 2 && p.x <= HEIZRAUM.x1);
/** Und das Bad: alles, was davon neben dem Heizraum und dem Tunnel übrig ist. */
export const imBad = (p: Punkt): boolean => p.z > INNEN.z1 && p.z <= BAD.z1 && p.x >= BAD.x0 && p.x <= BAD.x1 && !inVerbindung(p) && !(p.x > HEIZRAUM.x0 - AUSSENWAND / 2 && p.z < VERBINDUNG.z1 + AUSSENWAND / 2);
/** Im Wildgarten oder im Spalt des Fensters, durch das man hineinkommt. */
export const imWilden = (p: Punkt): boolean => imWildgarten(p) || imFensterspalt(p);
/** Im Haus, in der Garage, im Heizraum, im Bad, bei den Terrarien oder im Wildgarten, die Außenwände nicht mitgezählt. */
export const drinnen = (p: Punkt): boolean => (p.x >= INNEN.x0 && p.x <= INNEN.x1 && p.z >= INNEN.z0 && p.z <= INNEN.z1) || inGarage(p) || imHeizraum(p) || imBad(p) || imTerrarienraum(p) || imWilden(p);
/** Im Viereck der Garage samt ihren Wänden. */
const anDerGarage = (p: Punkt): boolean => p.x > UMRISS.x1 && p.x < GARAGE.x1 + AUSSENWAND && p.z > GARAGE.z0 - AUSSENWAND && p.z < GARAGE.z1 + AUSSENWAND;
/** Hinter der Südwand vom Terrarienraum: Dort kommt an, wer durch den Filter schwimmt. Zu Fuß ist da nie jemand. */
const hinterDemAquarium = (p: Punkt): boolean => p.z > TERRARIENRAUM.z1 + AUSSENWAND && p.x > TERRARIENRAUM.x0 && p.x < TERRARIENRAUM.x1 + AUSSENWAND;
/** Hinter der Hauswand oder der Hecke vom Wildgarten, nicht mehr darin: Über diese Grenze geht, wer ausbricht. */
export const vorDerWand = (p: Punkt): boolean => !drinnen(p) && !anDerGarage(p) && (p.x < UMRISS.x0 || p.x > UMRISS.x1 || p.z < UMRISS.z0 || p.z > WILDGARTEN.z1 || hinterDemAquarium(p));
export type Bereich = 'haus' | 'garage' | 'heizraum' | 'bad' | 'terrarien' | 'wildgarten' | 'garten';
export const bereichBei = (p: Punkt): Bereich => (inGarage(p) ? 'garage' : imHeizraum(p) ? 'heizraum' : imBad(p) ? 'bad' : imTerrarienraum(p) ? 'terrarien' : imWilden(p) ? 'wildgarten' : drinnen(p) ? 'haus' : 'garten');

type Feld = { x0: number; x1: number; z0: number; z1: number };
const zwischen = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const inFeld = ({ x, z }: Punkt, f: Feld, rand: number): Punkt => ({ x: zwischen(x, f.x0 + rand, f.x1 - rand), z: zwischen(z, f.z0 + rand, f.z1 - rand) });
/** Zum Haus hin haben die Räume dahinter hier keinen Rand, sonst käme die Hand nicht durch ihre Türen. */
const ZUM_HAUS = 2;
const IN_DER_GARAGE: Feld = { ...GARAGE, x0: INNEN.x1 - ZUM_HAUS }, BEI_TERRARIEN: Feld = { ...TERRARIENRAUM, z0: INNEN.z1 - ZUM_HAUS }, IM_HEIZRAUM: Feld = { ...HEIZRAUM, z0: INNEN.z1 - ZUM_HAUS };
/** Das ganze Rechteck samt der Ecke, die der Heizraum ihm wegnimmt: Wo darin Wände stehen, halten die einen selbst auf, wie die Mauern im Haus. */
const IM_BAD: Feld = { ...BAD, z0: INNEN.z1 - ZUM_HAUS };
/** Der Tunnel reicht an beiden Enden in die Räume hinein, sonst hielte sein Ende jeden auf. */
const IM_TUNNEL: Feld = { ...VERBINDUNG, x0: VERBINDUNG.x0 - ZUM_HAUS, x1: VERBINDUNG.x1 + ZUM_HAUS };
const naeher = (p: Punkt, a: Punkt, b: Punkt): Punkt => (Math.hypot(a.x - p.x, a.z - p.z) <= Math.hypot(b.x - p.x, b.z - p.z) ? a : b);
/** In Bad, Heizraum, Garage oder bei den Terrarien, was am nächsten liegt, oder im Tunnel, wenn er mit so viel `rand` hineinpasst. */
const hinten = (p: Punkt, rand: number): Punkt =>
  [IM_HEIZRAUM, IN_DER_GARAGE, BEI_TERRARIEN, IM_TUNNEL].filter((f) => 2 * rand < f.z1 - f.z0).reduce((q, f) => naeher(p, q, inFeld(p, f, rand)), inFeld(p, IM_BAD, rand));
/** Die nächste Stelle, an der jemand sein kann: im Haus, im Garten bis zum Zaun, in der Garage, im Heizraum, im Bad, bei den Terrarien oder im Wildgarten. `rand`: so weit bleibt er von den Grenzen weg. */
export const aufsGelaende = (p: Punkt, rand = 0): Punkt => (p.z <= GRUND.z1 - rand && p.x <= GRUND.x1 - rand ? inFeld(p, GRUND, rand) : naeher(p, naeher(p, inFeld(p, GRUND, rand), hinten(p, rand)), inDenWildgarten(p, rand)));
/** Die nächste Stelle im Haus, in der Garage, im Heizraum, im Bad oder bei den Terrarien. In den Wildgarten kommt so nichts: Dinge und Flitzer bleiben im Haus. */
export const insHaus = (p: Punkt, rand = 0): Punkt => (p.z <= INNEN.z1 - rand && p.x <= INNEN.x1 - rand ? inFeld(p, INNEN, rand) : naeher(p, inFeld(p, INNEN, rand), hinten(p, rand)));
/** Und dasselbe mit dem Wildgarten: überall, wo jemand sein kann, der nicht ausgebrochen ist. */
export const insInnere = (p: Punkt, rand = 0): Punkt => naeher(p, insHaus(p, rand), inDenWildgarten(p, rand));

// ---------------------------------------------------------------- Außenwände und Gartentüren

const HOCH = 12;
/** Die Wand mit dem Rolltor ist höher: Gleich dahinter liegt der Garten, und vom kleinen Brett unter dem Dach (fliegerplatz.ts) spränge man sonst über sie hinweg. */
const TORWAND = 15;
export const AUSSENWAENDE: readonly Flaeche[] = [
  von(UMRISS.x0, UMRISS.x1, UMRISS.z0, INNEN.z0), von(UMRISS.x0, BADLOECHER[0].von, INNEN.z1, UMRISS.z1),
  von(UMRISS.x0, INNEN.x0, INNEN.z0, INNEN.z1), von(INNEN.x1, UMRISS.x1, INNEN.z0, INNEN.z1),
  // Die Terrarien: Zur Küche hin wird die Wand dicker, bis zur offenen Tür, dann links bis zum Spinnentunnel, rechts und hinten.
  von(TERRARIENRAUM.x0 - AUSSENWAND, TERRARIENTUER.von, UMRISS.z1, TERRARIENRAUM.z0), von(TERRARIENRAUM.x0 - AUSSENWAND, TERRARIENRAUM.x0, TERRARIENRAUM.z0, VERBINDUNG.z0),
  von(TERRARIENRAUM.x1, TERRARIENRAUM.x1 + AUSSENWAND, TERRARIENRAUM.z0, TERRARIENRAUM.z1), von(TERRARIENRAUM.x0 - AUSSENWAND, TERRARIENRAUM.x1 + AUSSENWAND, TERRARIENRAUM.z1, TERRARIENRAUM.z1 + AUSSENWAND),
  // Bad und Heizraum: Die Wand zum Wohnzimmer hat zwei Löcher für kleine Leute und wird dahinter genauso dicker. Dann die linke Wand vom Bad, die zwischen beiden und die hintere.
  von(BADLOECHER[0].bis, BADLOECHER[1].von, INNEN.z1, UMRISS.z1), von(BADLOECHER[1].bis, TERRARIENTUER.von, INNEN.z1, UMRISS.z1),
  von(BAD.x0 - AUSSENWAND, BADLOECHER[0].von, UMRISS.z1, BAD.z0), von(BADLOECHER[0].bis, BADLOECHER[1].von, UMRISS.z1, BAD.z0), von(BADLOECHER[1].bis, HEIZRAUM.x1, UMRISS.z1, BAD.z0),
  von(BAD.x0 - AUSSENWAND, BAD.x0, BAD.z0, BAD.z1), von(VERBINDUNG.x0, HEIZRAUM.x0, BAD.z0, VERBINDUNG.z0), von(BAD.x0 - AUSSENWAND, BAD.x1 + AUSSENWAND, BAD.z1, BAD.z1 + AUSSENWAND),
  // Hinter dem Tunnel gehen beide Wände weiter, und er hat selbst zwei, die zum Heizraum mit der Luke darin. Neues kommt ans Ende: An den Nummern hängt anderes (LOCH.wand in fliegerplatz.ts).
  von(TERRARIENRAUM.x0 - AUSSENWAND, TERRARIENRAUM.x0, VERBINDUNG.z1, TERRARIENRAUM.z1), von(BAD.x1, BAD.x1 + AUSSENWAND, VERBINDUNG.z1, BAD.z1),
  ...[[HEIZRAUM.x0, TUNNELLUKE.von], [TUNNELLUKE.bis, HEIZRAUM.x1]].map(([a, b]) => von(a!, b!, HEIZRAUM.z1, VERBINDUNG.z0)), von(VERBINDUNG.x0, HEIZRAUM.x1, VERBINDUNG.z1, VERBINDUNG.z1 + AUSSENWAND),
  // Und die Wand, die den Streifen zwischen Bad und Terrarien nach Süden schließt: Dahinter laufen nur Rohre, dort ist nie jemand.
  von(BAD.x1 + AUSSENWAND, TERRARIENRAUM.x0 - AUSSENWAND, BAD.z1, BAD.z1 + AUSSENWAND),
  // Rechts von der Tür zu den Terrarien geht beides weiter.
  von(TERRARIENTUER.bis, UMRISS.x1, INNEN.z1, UMRISS.z1), von(TERRARIENTUER.bis, TERRARIENRAUM.x1 + AUSSENWAND, UMRISS.z1, TERRARIENRAUM.z0),
  // Die Garage: Zur Küche hin wird die Hauswand dicker, dann zum Garten hin die Wand mit dem Rolltor, rechts und hinten.
  von(UMRISS.x1, GARAGE.x0, GARAGE.z0 - AUSSENWAND, GARAGE.z1 + AUSSENWAND), von(GARAGE.x0, GARAGE.x1 + AUSSENWAND, GARAGE.z0 - AUSSENWAND, GARAGE.z0),
  von(GARAGE.x1, GARAGE.x1 + AUSSENWAND, GARAGE.z0, GARAGE.z1), von(GARAGE.x0, GARAGE.x1 + AUSSENWAND, GARAGE.z1, GARAGE.z1 + AUSSENWAND),
].map((r, i) => klotz(`aussen-${i}`, r.x > UMRISS.x1 && r.z < GARAGE.z0 ? TORWAND : HOCH, r));

/** Was über dem Tunnel und über seiner Luke liegt: Dort ist alles zu. */
export const GANGSTURZ: readonly Flaeche[] = [von(VERBINDUNG.x0, VERBINDUNG.x1, VERBINDUNG.z0, VERBINDUNG.z1), von(TUNNELLUKE.von, TUNNELLUKE.bis, HEIZRAUM.z1, VERBINDUNG.z0)]
  .map((r, i) => ({ id: `sturz-tunnel-${i}`, ...r, y: HOCH, dicke: HOCH - VERBINDUNG.hoch }));

/** Eine Öffnung längs einer Linie: `achse` x heißt, sie steht bei x = `bei` und reicht in z von `von` bis `bis`. */
export interface Oeffnung { achse: 'x' | 'z'; bei: number; von: number; bis: number }
/** Nur für das Alien. `seite`: In diese Richtung geht es hinaus. */
export const GARTENTUEREN: readonly (Oeffnung & { seite: -1 | 1 })[] = [
  // Die Haustür, unten darin die Katzenklappe; die Balkontür im Schlafzimmer; die breite Seitentür im Flur.
  { achse: 'z', bei: INNEN.z0, seite: -1, von: 45, bis: 55 },
  { achse: 'x', bei: INNEN.x0, seite: -1, von: 14.8, bis: 22 },
  { achse: 'x', bei: INNEN.x1, seite: 1, von: 0.9, bis: 5.3 },
];
/** Die Tür von der Küche in die Garage, auch nur für das Alien: Für Menschen ist sie zu schwer. */
export const GARAGENTOR: Oeffnung & { seite: 1 } = { achse: 'x', bei: INNEN.x1, seite: 1, von: 23.9, bis: 29.9 };
/** Dahinter ein Podest auf Höhe der Küche, `podest` tief, und davor Stufen, so breit wie die Tür. Auf jeder ist Platz für einen Menschen, und jede kommt er hinauf (MENSCH.stufe). */
export const GARAGENTREPPE = { podest: 1.6, stufen: 4, tritt: 0.8 } as const;
/** Podest und Stufen, von oben nach unten. */
export const TREPPE: readonly Flaeche[] = Array.from({ length: GARAGENTREPPE.stufen + 1 }, (_, i): Flaeche => {
  const { podest, stufen, tritt } = GARAGENTREPPE, y = Math.round(GARAGENTIEFE * (1 - i / (stufen + 1)) * 100) / 100, x0 = GARAGE.x0 + (i ? podest + (i - 1) * tritt : 0);
  return klotz(`garagentreppe-${i}`, y, von(x0, x0 + (i ? tritt : podest), GARAGENTOR.von, GARAGENTOR.bis));
});
/** Wie hoch man dort auf der Treppe steht; daneben 0. */
export const treppenhoehe = ({ x, z }: Punkt): number => TREPPE.find((f) => Math.abs(z - f.z) < f.t / 2 && x >= f.x - f.b / 2 && x < f.x + f.b / 2)?.y ?? 0;
/** So weit reicht für die Hand, was hinter dem Haus und um die Garage herum liegt. Dort ist nichts mehr: Sie soll immer nach drinnen ausweichen. */
const NICHTS = 300;
/** Woran die Hand draußen und drinnen entlanggleitet: die Außenwände ohne ihre Türen. */
export const HANDWAENDE: readonly Rechteck[] = [
  // Um den Heizraum: zum Bad hin, zu den Terrarien hin und hinten der Tunnel, in den sie nicht hineinpasst. Weiter hinten reicht der Wildgarten ein Stück neben das Bad.
  von(VERBINDUNG.x0, HEIZRAUM.x0, INNEN.z1, HEIZRAUM.z1), von(HEIZRAUM.x1, TERRARIENRAUM.x0, INNEN.z1, HEIZRAUM.z1), von(VERBINDUNG.x0, TERRARIENRAUM.x0, HEIZRAUM.z1, VERBINDUNG.z1 + AUSSENWAND),
  von(BAD.x1, TERRARIENRAUM.x0, HEIZRAUM.z1, BADECKE.z), von(WILDGARTEN.x1, TERRARIENRAUM.x0, HEIZRAUM.z1, NICHTS),
  // Zwischen Bad und Wildgarten zwei Wände, und zum Garten hin die Hecke. Hinter seinen anderen Hecken ist nichts.
  von(BADECKE.x, BAD.x0, INNEN.z1, BADECKE.z), von(BADECKE.x, BAD.x1, BAD.z1, BADECKE.z), von(GRUND.x0 - NICHTS, BAD.x0, UMRISS.z1, WILDGARTEN.z0), von(GRUND.x0 - NICHTS, TERRARIENRAUM.x0, WILDGARTEN.z1, NICHTS),
  von(TERRARIENRAUM.x1, GARAGE.x0, INNEN.z1, NICHTS), von(TERRARIENRAUM.x0, TERRARIENRAUM.x1, TERRARIENRAUM.z1, NICHTS),
  // Um die Garage: zum Garten hin eine dünne Wand, rechts und hinten ist nichts.
  von(UMRISS.x1, NICHTS, GARAGE.z0 - AUSSENWAND, GARAGE.z0), von(GARAGE.x1, NICHTS, GARAGE.z0 - AUSSENWAND, NICHTS), von(UMRISS.x1, NICHTS, GARAGE.z1, NICHTS),
  // Über die Ecken hinweg: Endeten beide Wände genau dort, schöbe jede die Hand in die andere.
  von(UMRISS.x0, BADTUER.von, INNEN.z1, BAD.z0), von(BADTUER.bis, HEIZTUER.von, INNEN.z1, BAD.z0), von(HEIZTUER.bis, TERRARIENTUER.von, INNEN.z1, TERRARIENRAUM.z0), von(TERRARIENTUER.bis, GARAGE.x0, INNEN.z1, TERRARIENRAUM.z0),
  // In der rechten Hauswand sitzen zwei Türen, und an der Garage ist sie dicker.
  ...[GARTENTUEREN[2]!].flatMap((t) => [von(INNEN.x1, UMRISS.x1, UMRISS.z0, t.von), von(INNEN.x1, UMRISS.x1, t.bis, GARAGE.z0)]),
  von(INNEN.x1, GARAGE.x0, GARAGE.z0 - AUSSENWAND, GARAGENTOR.von), von(INNEN.x1, GARAGE.x0, GARAGENTOR.bis, GARAGE.z1 + AUSSENWAND),
  ...GARTENTUEREN.slice(0, 2).flatMap((t) => {
    const aussen = t.bei + t.seite * AUSSENWAND, a = Math.min(t.bei, aussen), b = Math.max(t.bei, aussen), [l0, l1] = t.achse === 'x' ? [UMRISS.z0, UMRISS.z1] : [UMRISS.x0, UMRISS.x1];
    return [[l0, t.von], [t.bis, l1]].map(([u, v]) => (t.achse === 'x' ? von(a, b, u!, v!) : von(u!, v!, a, b)));
  }),
];

// ---------------------------------------------------------------- Der Garten

/** Hier ist man frei. */
export const GARTENTORE: readonly (Oeffnung & { nr: number })[] = [
  { achse: 'x' as const, bei: GRUND.x0, von: 42.2, bis: 45.2 }, { achse: 'z' as const, bei: GRUND.z0, von: 24.5, bis: 27.5 }, { achse: 'x' as const, bei: GRUND.x1, von: 1.5, bis: 4.5 },
].map((t, nr) => ({ ...t, nr }));
export const tormitte = (t: Oeffnung): Punkt => (t.achse === 'x' ? { x: t.bei, z: (t.von + t.bis) / 2 } : { x: (t.von + t.bis) / 2, z: t.bei });
/** So nah am Zaun ist man hindurch, zu Fuß und mit den Rädern voran. */
const HINDURCH = MENSCH.radius + 0.35, GEFAHREN = FLITZER.radius + 0.12;
/** `faehrt`: Er sitzt im Flitzer, und die Schranke ist oben. */
export const torBei = ({ x, z }: Punkt, faehrt = false): number | null => (faehrt ? [...GARTENTORE, AUTOTOR] : GARTENTORE).find((t) => {
  const [quer, laengs] = t.achse === 'x' ? [x, z] : [z, x];
  return Math.abs(quer - t.bei) <= (faehrt ? GEFAHREN : HINDURCH) && laengs > t.von && laengs < t.bis;
})?.nr ?? null;

/**
 * Über die Hecke springt man, auf den Kasten zieht man sich hinauf, am Zaun kommt niemand vorbei. Der Stein ragt trocken aus dem Bach. An der
 * hohen Hecke, der Mauer mit Efeu und dem Holzstoß klettert man langsam hinauf (KLETTERN). Vom Baum zählt nur der Stamm: Man läuft unter der Krone
 * hindurch, und wer dicht dahinter steht, ist gedeckt. Die dicke Hecke ist so dicht, dass niemand hinüberkommt, nur hindurch: Unter `heckendach` führt ein Gang.
 * `kiesel`, `huetchen`, `ast` und `schanze` gehören zur Autostrecke (autostrecke.ts).
 */
export type HindernisArt = 'baum' | 'hecke' | 'kasten' | 'zaun' | 'stein' | 'topf' | 'rankhecke' | 'efeumauer' | 'holzstoss' | 'dickhecke' | 'heckendach' | 'kiesel' | 'huetchen' | 'ast' | 'schanze';
export interface Hindernis extends Flaeche { art: HindernisArt }
/** Der Zaun ist so hoch, dass man auch von der Hecke daneben nicht hinaufspringt: Sonst balancierte man oben an allem vorbei. */
const HOEHE: Record<HindernisArt, number> = { baum: 4.6, hecke: 0.9, kasten: 1.3, zaun: 4.2, stein: 0.42, topf: 0.8, rankhecke: 3, efeumauer: 3, holzstoss: 2.3, dickhecke: 3.4, heckendach: 3.4, kiesel: KIESEL.hoch, huetchen: HUETCHEN.hoch, ast: AESTE.hoch, schanze: 0 };
/** Die Krone über dem Stamm. Daran stößt niemand, aber wer sie zeichnet und wer die Kamera führt, muss dasselbe meinen. */
export const KRONE = { radius: 2.9, unten: HOEHE.baum - 0.3, oben: HOEHE.baum + 3.9 } as const;
export const GRIFFIG: ReadonlySet<HindernisArt> = new Set(['rankhecke', 'efeumauer', 'holzstoss']);

/** Wasser, quer durch einen Streifen Garten: Darin watet man langsam. */
export const BAECHE: readonly Rechteck[] = [von(GRUND.x0, UMRISS.x0, 33.6, 37.6), von(36.6, 40.6, GRUND.z0, UMRISS.z0), von(UMRISS.x1, GRUND.x1, 14, 18)];
/** In einem der Bäche oder im Fluss im Wildgarten. */
export const imWasser = (x: number, z: number): boolean => flussBei(x, z) !== null || BAECHE.some((b) => Math.abs(x - b.x) < b.b / 2 && Math.abs(z - b.z) < b.t / 2);

/** So breit und so hoch ist der Gang durch eine dicke Hecke: Einer passt aufrecht hindurch, und niemand kommt darin an ihm vorbei, ohne ihn zu streifen. */
export const HECKENGANG = { breit: 1.7, hoch: 1.75 } as const;
/**
 * Die dicken Hecken. Jede versperrt den Streifen zwischen Haus und Zaun, und durch jede führt längs `achse` ein Gang, seine Mitte bei `gang`: Er erspart den Umweg oder
 * das Klettern, und auf jeder Seite des Hauses gibt es mindestens einen. So lang, dass man darin wirklich verschwindet.
 */
export const DICKHECKEN: readonly (Rechteck & { achse: 'x' | 'z'; gang: number })[] = [
  // Links, unter der Luke, und vor dem Tor.
  { ...von(GRUND.x0, -4.4, 21.9, 27.6), achse: 'z', gang: -9.6 }, { ...von(-12, -6.6, 41.5, GRUND.z1), achse: 'x', gang: 45.2 },
  // Oben: links und rechts vom Tor, und an der Ecke zum rechten Garten.
  { ...von(17, 22.2, GRUND.z0, UMRISS.z0), achse: 'x', gang: -12.1 }, { ...von(31, 35.8, GRUND.z0, UMRISS.z0), achse: 'x', gang: -11.9 }, { ...von(63.6, UMRISS.x1, GRUND.z0, UMRISS.z0), achse: 'x', gang: -11.9 },
  // Rechts, hinter dem Bach. Am Haus bleibt ein Spalt: Da geht es schneller, aber offen.
  { ...von(70.2, GRUND.x1, 8.6, 11.4), achse: 'z', gang: 80.6 },
];
/** Links und rechts vom Gang volles Laub, darüber ein Dach: Niemand springt darin hinauf oder klettert hinüber. */
const gangstuecke = (h: (typeof DICKHECKEN)[number]): [HindernisArt, Rechteck][] => {
  const [x0, x1, z0, z1] = [h.x - h.b / 2, h.x + h.b / 2, h.z - h.t / 2, h.z + h.t / 2], a = h.gang - HECKENGANG.breit / 2, b = h.gang + HECKENGANG.breit / 2;
  return h.achse === 'z' ? [['dickhecke', von(x0, a, z0, z1)], ['heckendach', von(a, b, z0, z1)], ['dickhecke', von(b, x1, z0, z1)]] : [['dickhecke', von(x0, x1, z0, a)], ['heckendach', von(x0, x1, a, b)], ['dickhecke', von(x0, x1, b, z1)]];
};

/** So dick ist ein Stamm: Dahinter passt eine Figur, die stillsteht, zwei nicht. */
const STAMM = 1.3;
const STEIN = 1.3;
/** Zwei Reihen Trittsteine, versetzt, immer einen Sprung auseinander. */
const steine = (b: Rechteck): Rechteck[] => {
  const quer = b.b > b.t, breite = quer ? b.b : b.t, n = Math.floor((breite - STEIN - 1) / 2.3) + 1, ab = -((n - 1) * 2.3) / 2;
  return [0, 1].flatMap((reihe) => Array.from({ length: n - reihe }, (_, i): Rechteck => {
    const l = ab + (i + reihe / 2) * 2.3, q = reihe ? 1 : -1;
    return { x: b.x + (quer ? l : q), z: b.z + (quer ? q : l), b: STEIN, t: STEIN };
  }));
};
const RUND: ReadonlySet<HindernisArt> = new Set(['stein', 'topf', 'baum', 'huetchen']);
/** Darauf steht niemand, auch nicht mit einem Sprung von nebenan. */
const SPITZ: ReadonlySet<HindernisArt> = new Set(['zaun', 'baum', 'dickhecke', 'heckendach', 'huetchen']);
export const HINDERNISSE: readonly Hindernis[] = ([
  ...DICKHECKEN.flatMap(gangstuecke),
  // Links vom Haus. Wer den Gang nicht nimmt, muss zwischen Baum und Hauswand hindurch und danach durch das ganze Gras.
  ['dickhecke', von(-4.4, -2.3, 24.4, 27.6)], ['hecke', von(GRUND.x0, UMRISS.x0, 9.4, 10.3)],
  ['zaun', von(-10.6, UMRISS.x0, 31.9, 32.2)], ['rankhecke', von(GRUND.x0, -10.6, 31.4, 32.6)],
  // Hinter dem Bach nur ganz rechts weiter, mitten durch einen Busch. Neben der Hecke vor dem Tor kann man auch klettern.
  ['zaun', von(GRUND.x0, -4.4, 39, 39.3)], ['rankhecke', von(-9.9, -8.7, 39.3, 41.5)],
  // Oben um das Tor ein Hof aus zwei Zäunen: Hinein geht es nur unten am Haus.
  ['kasten', von(8.6, 9.6, GRUND.z0, UMRISS.z0)],
  ['zaun', von(24, 24.3, GRUND.z0, -4.2)], ['efeumauer', von(23.6, 24.7, -4.2, UMRISS.z0)], ['zaun', von(28.2, 28.5, GRUND.z0, -4.2)], ['holzstoss', von(27.8, 28.9, -4.2, UMRISS.z0)],
  // Rechts ein ebensolcher Hof um das Tor: Hinein geht es nur oben um den Zaun herum, außen über die Mauer und innen um den zweiten Zaun. Bis hierher hat es die Hand am weitesten, deshalb der Zickzack.
  // Die Mauer steht deshalb ganz außen am Zaun und der Durchlass danach ganz innen: Zwischen beiden liegt fast die ganze Breite vom Hof.
  ['zaun', von(75.6, 75.9, -11.2, 6.3)], ['zaun', von(75.9, 81.5, -5.2, -4.9)], ['efeumauer', von(81.5, GRUND.x1, -5.6, -4.5)], ['zaun', von(77.3, GRUND.x1, -0.9, -0.6)], ['zaun', von(75.9, GRUND.x1, 6, 6.3)],
  ...[[-11.6, 20.6], [-8, 6], [3, -8], [51.6, -9.6], [72, -9]].map(([x, z]): [HindernisArt, Rechteck] => ['topf', { x: x!, z: z!, b: 1.4, t: 1.4 }]),
  // Neben den Wegen, nie darauf: Ein Bogen zum Baum kostet Zeit, dafür schüttelt man dort die Hand ab.
  ...[[-11.8, 15.4], [-3.2, 23.2], [-12.4, 28.6], [-5, 42.4], [2.6, -4.2], [14.6, -10.4], [26.8, -8.4], [49.4, -11], [60.8, -10.8], [72.8, -11.4], [78.8, 4.4], [71.6, 6.3], [81.4, 18.7]].map(([x, z]): [HindernisArt, Rechteck] => ['baum', { x: x!, z: z!, b: STAMM, t: STAMM }]),
  ...BAECHE.flatMap(steine).map((r): [HindernisArt, Rechteck] => ['stein', r]),
  // Die Autostrecke.
  ...KIESELREIHEN.map((r) => ['kiesel', r]), ...STRECKENTOEPFE.map((p) => ['topf', { ...p, b: 1.4, t: 1.4 }]), ...HUETCHENPLAETZE.map((p) => ['huetchen', { ...p, b: 2 * HUETCHEN.radius, t: 2 * HUETCHEN.radius }]),
  ...AESTE.plaetze.map((x) => ['ast', von(x - AESTE.dick / 2, x + AESTE.dick / 2, AESTE.z0, AESTE.z1)]), ...SCHANZENSTUFEN.map(({ hoch, ...r }) => ['schanze', r, hoch]),
] as [HindernisArt, Rechteck, number?][]).map(([art, r, hoch], i) => ({
  ...klotz(`garten-${i}`, hoch ?? HOEHE[art], r), art, ...(art === 'heckendach' ? { dicke: HOEHE.heckendach - HECKENGANG.hoch } : {}), ...(RUND.has(art) ? { rund: true } : {}), ...(GRIFFIG.has(art) ? { griffig: 1 } : {}), ...(SPITZ.has(art) ? { spitz: true } : {}),
}));
