/**
 * Das Haus: alle Maße und die reine Geometrie darüber. Server, Vorhersage, Szene und Bots lesen dieselben Listen, damit
 * niemand gegen etwas läuft, das er nicht sieht.
 *
 *   x 0            14 Mauerloch  34            50 Klappe 62 Oberlicht 68
 * z 0  +------------^----------+---------------^--------^----+
 *      |  Schlafzimmer        ())               Flur         |
 *      |  (Bett, Schrank)   z 8 Tür         (Schuhcreme)     |
 * z 19 v Luke               z 16                             |
 * z 23 +-()----------- Tür ----+----------- Tür -------()----+
 * z 29 < Gitter (Sofa)  x 21-29|          x 46-54            > z 26 Fenster (über die Küchenzeile)
 *      |  (Couch-    +------+  |                             |
 *      |   tisch)    |Schuh-| z 31        Küche              |
 *      |             |karton|  Tür      (Schnee, Mehl)       |
 *      |             +------+ z 39                           |
 *      | (Fernseher)  (Sessel)())                            |
 *      |                       |                             > z 44,6 Abfluss
 * z 46 +----------- Wohnzimmer +--Loch-----------== Tor ==---+
 *                               |  Rutsche  Raumschiff  Bank |
 *                               |           Garage           |
 * z 64                          +----------------------------+
 *
 * Ein ganz normales Haus, nur gehört es dem Alien und ist für es gebaut: vier Zimmer im Ring, je zwei verbunden durch eine offene Tür. Auf dem
 * Teppich im Wohnzimmer steht ein Schuhkarton. Darin fängt jede Runde an, und dorthin zurück steckt das Alien, wen es fängt (karton.ts). () sind
 * Mauselöcher, dazu kommen Tunnel unter dem Boden (tunnel.ts): Wege, die nur nimmt, wer klein ist. Rund ums Haus liegt der Garten (grund.ts).
 * Hinter der Küche liegt die Garage. Das große Tor dorthin bekommt nur das Alien auf; Menschen kommen durch ein Rohr hinein und wieder heraus, durch ein
 * Loch hinter dem Vorratsschrank, sobald die Bretter davor weg sind, und über die Rutsche vom Schrank hinunter.
 * Alles steht auf einem Boden der Höhe 0. Was das Alien hochheben oder wegwehen kann, sind DINGE: Sie stehen am Anfang dort, wo die Liste sagt,
 * danach, wo das Alien sie hingestellt hat, und nach einem Faustschlag gar nicht mehr.
 */
import { FLIEGERTEILE, KANONENPLATZ, LOCH, STEIGROHR } from './fliegerplatz.js';
import { AUSSENWAENDE, AUSSENWAND, BAECHE, GANGSTURZ, GARAGE, GARAGENTOR, GARTENTORE, GARTENTUEREN, GRUND, HANDWAENDE, HINDERNISSE, INNEN, TREPPE, TUNNELLUKE, UMRISS, VERBINDUNG, aufsGelaende, bereichBei, drinnen, imSpinnentunnel, inVerbindung, tormitte, type Bereich, type Oeffnung } from './grund.js';
import { GARAGE_MASS, kreiswinkelIn, ortImPlan, ortIn, rechteckIn, winkelIn } from './garagenplan.js';
import { KONSOLE } from './technik.js';
import { BECKENTISCH, FUTTERTISCH, MOMOTISCH, PLANETARIUM, PLANETENSTUFE, SPACARIUM, WURMLOCHRING, TERRARIENRAUM, TERRARIENTUER, TISCHBEIN, TISCHBEINE, WELTBECKEN } from './terrarienraum.js';
import { BAD, BADLOCHHOEHE, BADLOECHER, BADTUER, HEIZRAUM, HEIZTUER, WANNE } from './badezimmer.js';
import { AUSLASS, AUSLASSROHR, BADTEILE, HAHN, KESSEL, KLO, KLOSTAND, SCHIFF, SCHUESSEL } from './badmoebel.js';
import { imSchaum } from './wanne.js';
import { GRABSTELLE, KARTONLOECHER, LOECHER, TIEFE, lochBei, untenDrin } from './tunnel.js';
import { ROHREBENE, ROHRLOECHER, rohrDavor, rohrDrin } from './rohre.js';
import { FENSTERBANK, FENSTERSACHEN, RANKE, rankeFlaeche } from './fensterplatz.js';
import { EIMERROHR, EIMERTEILE, eimerFlaeche } from './eimerplatz.js';
import { FAHRBREIT, SCHWELLE, imTuerloch, mitTuerloch, zurFahrlinie } from './autostrecke.js';
import { FUNDPLATZ, POSTPLAETZE } from './briefschlitz.js';
import { aufStadtgrund, imStadt, stadtDavor } from './stadt.js';
import type { AusgangArt, DingArt, DingStand, Durchgang, DurchgangArt, Flaeche, Gang, Hausstand, KartonwegArt, LeiterArt, MenschZustand, Pannenart, Punkt, Punkt3, Raum, Rechteck, SpielArt, WaffenArt, WerkzeugArt } from './typen.js';
import { BIOSPHAERE, GLASHAUS, KLAPPE, SCHLUPFLOCH, VERSATZ, imGlashaus, klappenFlaeche } from './biosphaere.js';
import { DURCHGANG, FARBEIMER, FLITZER, KANTE, KARTONWERTE, KLETTERN, MENSCH, TAUCHEN } from './werte.js';
import { BECKEN as AQUARIUM, FILTERKLAPPE, STEGBRETT, UNTERWASSERKISTEN } from './aquarium.js';
import { BECKENKOERPER, DECKELWEG, STEG as AQUARIUMSTEG } from './beckenkoerper.js';
import { BETT, BETTKASTEN, BETTSTUECKE, unterBett, type Bettart } from './bett.js';
import { gitter } from './irrgang.js';
import { BADECKE, EICHHORNAST, FLUSSBOGEN, KIPPFENSTER, MAEHER, RIESENBAUM, SCHNEISE, SPALIER, STEG, WILDABLAGEN, WILDFLUCHTEN, WILDGARTEN, WILDKAESTEN, imWildgartenMit } from './wildgarten.js';
import { WILDBOEDEN, WILDTEILE } from './wildflaechen.js';

export { AUSSENWAND, GARAGE, GRUND, INNEN, drinnen } from './grund.js';
export { BAD } from './badezimmer.js';
export { TIEFE, untenDrin } from './tunnel.js';
export { BETT, bettfach, unterBett } from './bett.js';

/** Der Schuhkarton im Wohnzimmer, innen gemessen. Hier fängt jede Runde an, und hier landet, wen das Alien fängt. */
export const KARTON = { x0: 20.5, x1: 29.5, z0: 30.9, z1: 38.2 } as const;
/** Seine Wände: zu glatt zum Klettern und auch von den Sachen darin (KARTONSACHEN) aus zu hoch zum Springen; oben findet niemand Halt. Die Hand kommt von oben hinein. */
export const PAPPE = { dicke: 0.3, hoehe: 4.1 } as const;
/** Die Mauern zwischen den Zimmern des Alien, in der Mitte über Kreuz. Darüber kommt kein Mensch; das Alien steigt darüber hinweg, gerade als wären sie nicht da. */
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

/** In welchem Zimmer; null außerhalb des Hauses. Die Mauer selbst gehört je zur Hälfte zu beiden Seiten, die zur Garage ganz zu ihr. */
export function raumBei(x: number, z: number): Raum | null {
  const bereich = bereichBei({ x, z });
  if (bereich === 'garage') return 'garage';
  if (bereich === 'bad') return 'badezimmer';
  if (bereich === 'heizraum' || bereich === 'terrarien') return bereich;
  if (bereich === 'wildgarten') return 'wildgarten';
  if (x < INNEN.x0 || x > INNEN.x1 || z < INNEN.z0 || z > INNEN.z1) return null;
  return z < MAUER.z ? (x < MAUER.x ? 'schlafzimmer' : 'flur') : x < MAUER.x ? 'wohnzimmer' : 'kueche';
}
/** Sitzt oder läuft im Schuhkarton. Unter seinem Boden ist man schon draußen. */
export const imKarton = ({ x, y, z }: Punkt3): boolean => !untenDrin(y) && x > KARTON.x0 && x < KARTON.x1 && z > KARTON.z0 && z < KARTON.z1;
/** So weit ist eine Stelle vom Karton weg, seine Wände mitgezählt; darüber 0. */
export const bisKarton = ({ x, z }: Punkt): number => Math.hypot(
  Math.max(0, KARTON.x0 - PAPPE.dicke - x, x - KARTON.x1 - PAPPE.dicke), Math.max(0, KARTON.z0 - PAPPE.dicke - z, z - KARTON.z1 - PAPPE.dicke));
/** Steckt in einem Mauseloch oder im Spinnentunnel. */
export const inMauer = (x: number, z: number): boolean => imSpinnentunnel({ x, z }) || MAUSELOECHER.some((l) => {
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
const vorbeiAnMauern = (a: Punkt, b: Punkt, rand: number): boolean => ((a.x < MAUER.x) === (b.x < MAUER.x) && (a.z < MAUER.z) === (b.z < MAUER.z)) || (['x', 'z'] as const).every((achse) => {
  const l = schnitt(a, b, achse);
  return l === null || l < 0 || l > (achse === 'x' ? INNEN.z1 : INNEN.x1) || durchTuer(l, achse, rand);
});
/** Führt die Strecke von drinnen nach draußen durch diese Gartentür, an beiden Seiten der Wand innerhalb des Rahmens? Genauso aus der Küche durch das Tor in die Garage und durch die Tür zu den Terrarien. */
const durchGartentuer = (t: Oeffnung & { seite: -1 | 1 }, drin: Punkt, aussen: Punkt, rand: number, dicke: number = AUSSENWAND): boolean => {
  const [qa, qb, la, lb] = t.achse === 'x' ? [drin.x, aussen.x, drin.z, aussen.z] : [drin.z, aussen.z, drin.x, aussen.x];
  return (qb - t.bei) * t.seite >= 0 && [t.bei, t.bei + t.seite * dicke].every((bei) => {
    if ((qb - bei) * t.seite <= 0 && bei !== t.bei) return true;
    const l = qa === qb ? la : la + ((lb - la) * (bei - qa)) / (qb - qa);
    return l > t.von + rand && l < t.bis - rand;
  });
};
/** Schneidet die Strecke dieses Rechteck? */
export function trifft(a: Punkt, b: Punkt, r: { x0: number; x1: number; z0: number; z1: number }): boolean {
  let ab = 0, bis = 1;
  for (const [p, d, u, o] of [[a.x, b.x - a.x, r.x0, r.x1], [a.z, b.z - a.z, r.z0, r.z1]] as const) {
    if (d === 0) { if (p <= u || p >= o) return false; continue; }
    const t0 = (u - p) / d, t1 = (o - p) / d;
    ab = Math.max(ab, Math.min(t0, t1));
    bis = Math.min(bis, Math.max(t0, t1));
  }
  return ab < bis - 1e-9;
}
/** Das Bad von außen, vom Wildgarten aus gesehen. Der Rest vom Haus gehört dazu: Dahinter ist niemand mehr, den er sähe. Ein Haar kleiner als die Wand, damit auch der sieht, der im Fenster hängt. */
const BADKLOTZ = { x0: BADECKE.x + 0.01, x1: INNEN.x1, z0: INNEN.z0, z1: KIPPFENSTER.innen } as const;
/** Von der Küche zur Garage: Dort ist die Wand so dick wie eine Mauer. Zum Bad und zu den Terrarien genauso. */
const TORDICKE = GARAGE.x0 - INNEN.x1;
/** In diesen Räumen steht nichts im Weg. Nur wer in der Mauer davor steckt, ist allein in der Tür zu sehen, nicht im Loch hinter dem Schrank und nicht im Mauseloch. */
function imRaumFrei(a: Punkt, b: Punkt, rand: number, tor: Oeffnung): boolean {
  // `tief`: so weit in den Raum hinein. `l` zählt längs der Wand.
  const ort = (p: Punkt): { tief: number; l: number } => (tor.achse === 'x' ? { tief: p.x - tor.bei, l: p.z } : { tief: p.z - tor.bei, l: p.x });
  const imTor = (l: number): boolean => l > tor.von + rand && l < tor.bis - rand, [vorn, hinten] = [ort(a), ort(b)].sort((p, q) => p.tief - q.tief) as [{ tief: number; l: number }, { tief: number; l: number }];
  if (vorn.tief >= TORDICKE) return true;
  return imTor(vorn.l) && imTor(hinten.tief < TORDICKE ? hinten.l : vorn.l + ((hinten.l - vorn.l) * (TORDICKE - vorn.tief)) / (hinten.tief - vorn.tief));
}
/** Die Ecke, die der Heizraum mit dem Tunnel dem Bad wegnimmt. Ein Haar kleiner, damit auch der sieht, der genau an der Wand steht. */
const HEIZKLOTZ = { x0: VERBINDUNG.x0 + 0.01, x1: TERRARIENRAUM.x0, z0: BAD.z0, z1: VERBINDUNG.z1 + AUSSENWAND - 0.01 } as const;
/** Die Tür, durch die das Alien aus dem Haus in diese Räume kommt. */
const ZUTUER = { garage: GARAGENTOR, bad: BADTUER, heizraum: HEIZTUER, terrarien: TERRARIENTUER } as const;
const hatZutuer = (b: Bereich): b is keyof typeof ZUTUER => b in ZUTUER;
/**
 * Steht keine Mauer dazwischen? Durch eine Tür hindurch sieht das Alien, durch ein Mauseloch nicht, in den Garten nur durch die drei
 * Gartentüren, in Garage, Bad, Heizraum und zu den Terrarien nur durch deren Tür und von einem davon in den anderen gar nicht: Der Spinnentunnel ist zu klein. In den Wildgarten sieht niemand von außen, und darin verstellt nur das Bad die Sicht. `rand`: so weit muss es vom Türrahmen wegbleiben.
 */
export function freieSicht(a: Punkt, b: Punkt, rand = 0): boolean {
  const ba = bereichBei(a), bb = bereichBei(b);
  if (ba === 'wildgarten' || bb === 'wildgarten') return ba === bb && !trifft(a, b, BADKLOTZ);
  const raum = hatZutuer(ba) ? ba : hatZutuer(bb) ? bb : null;
  if (raum !== null) {
    const tor = ZUTUER[raum];
    if (raum === 'bad' && trifft(a, b, HEIZKLOTZ)) return false;
    // Wer im Tunnel steckt, sieht nur den, der auch darin steckt.
    if (raum === 'heizraum' && imSpinnentunnel(a) !== imSpinnentunnel(b)) return false;
    if (ba === bb) return inVerbindung(a) || inVerbindung(b) || imRaumFrei(a, b, rand, tor);
    // Aus dem Garten sieht niemand hinein, und aus einem dieser Räume niemand in den anderen.
    const [vorn, hinten] = ba === 'haus' ? [a, b] : [b, a];
    return (ba === 'haus' || bb === 'haus') && durchGartentuer(tor, vorn, hinten, rand, TORDICKE) && vorbeiAnMauern(vorn, hinten, rand);
  }
  const da = ba === 'haus', db = bb === 'haus';
  if (da && db) return vorbeiAnMauern(a, b, rand);
  if (!da && !db) return !trifft(a, b, INNEN);
  const [drin, aussen] = da ? [a, b] : [b, a];
  return GARTENTUEREN.some((t) => durchGartentuer(t, drin, aussen, rand)) && vorbeiAnMauern(drin, aussen, rand);
}

// ---------------------------------------------------------------- Was fest steht

export const unterkante = (f: Flaeche): number => f.y - f.dicke;

/** Dielen und Wiese liegen gleich hoch. */
export const BODEN: Flaeche = { id: 'boden', y: 0, dicke: 0.1, ...von(GRUND.x0, GRUND.x1, GRUND.z0, GRUND.z1) };
/** Estrich, genauso hoch. */
export const GARAGENBODEN: Flaeche = { id: 'garagenboden', y: 0, dicke: 0.1, ...von(GARAGE.x0, GARAGE.x1, GARAGE.z0, GARAGE.z1) };
/** Und der bei den Terrarien, von der Türschwelle an. */
export const TERRARIENBODEN: Flaeche = { id: 'terrarienboden', y: 0, dicke: 0.1, ...von(TERRARIENRAUM.x0, TERRARIENRAUM.x1, GRUND.z1, TERRARIENRAUM.z1) };

/** Das Mosaik im Bad, auch genauso hoch. */
export const BADBODEN: Flaeche = { id: 'badboden', y: 0, dicke: 0.1, ...von(BAD.x0, BAD.x1, GRUND.z1, BAD.z1) };
/** Und der im Heizraum und im Spinnentunnel, soweit er über das Bad hinausreicht. Dass der Tunnel im Bild bergab führt, wissen die Regeln nicht. */
export const GANGBODEN: Flaeche = { id: 'gangboden', y: 0, dicke: 0.1, ...von(BAD.x1, VERBINDUNG.x1, GRUND.z1, VERBINDUNG.z1) };
/** Nichts davon ist im Weg: Darauf steht man. */
/** Das Stück Weltall auf dem Futtertisch: ein Glasklotz, in den niemand hineinkommt. Der Rand davor bleibt frei. */
const SPACARIUMGLAS: Flaeche = { id: 'spacarium', y: SPACARIUM.hoehe, dicke: SPACARIUM.hoehe - SPACARIUM.boden, ...von(SPACARIUM.x0, SPACARIUM.x1, SPACARIUM.z0, SPACARIUM.z1) };
export const BOEDEN: ReadonlySet<Flaeche> = new Set([BODEN, GARAGENBODEN, BADBODEN, ...WILDBOEDEN, GANGBODEN, TERRARIENBODEN]);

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

const mauernMit = (offen: readonly Durchbruch[]): readonly Flaeche[] => {
  const luecken = (achse: 'x' | 'z'): [number, number][] => offen.filter((t) => t.achse === achse).map((t) => [t.von, t.bis]);
  return [
    ...stuecke(INNEN.z0, INNEN.z1, luecken('x')).map((s) => laengs('x', MAUER.x, MAUER.dicke, s)),
    ...stuecke(INNEN.x0, INNEN.x1, luecken('z')).map((s) => laengs('z', MAUER.z, MAUER.dicke, s)),
  ].map((r, i) => ({ id: `mauer-${i}`, y: MAUER.hoehe, dicke: MAUER.hoehe, ...r }));
};
export const MAUERN = mauernMit([...TUEREN, ...MAUSELOECHER]);
/** Dieselben für das Alien: Ein Mauseloch ist für seine Hand keine Lücke. */
export const HANDMAUERN = mauernMit(TUEREN).map((m) => {
  // Bis in die Außenwand hinein: Endete die Mauer genau an ihr, schöbe in der Ecke jede der beiden die Hand in die andere.
  const ende = m.z + m.t / 2;
  return ende < INNEN.z1 ? m : { ...m, z: m.z + AUSSENWAND / 2, t: m.t + AUSSENWAND };
});

const P = PAPPE.dicke;
export const KARTONWAENDE: readonly Flaeche[] = [
  von(KARTON.x0 - P, KARTON.x0, KARTON.z0 - P, KARTON.z1 + P), von(KARTON.x1, KARTON.x1 + P, KARTON.z0 - P, KARTON.z1 + P),
  von(KARTON.x0, KARTON.x1, KARTON.z0 - P, KARTON.z0), von(KARTON.x0, KARTON.x1, KARTON.z1, KARTON.z1 + P),
].map((r, i) => ({ id: `karton-${i}`, y: PAPPE.hoehe, dicke: PAPPE.hoehe, spitz: true, ...r }));

/**
 * Massiv und schwer: Darauf klettert man, darunter kommt niemand, und das Alien lässt es stehen. An GRIFFIG klettert man hinauf wie an einer Wand; nur
 * Schrank, Kühlschrank, Bücherregal und Fernseher sind dafür zu glatt. Tisch und Stuhl stehen auf dicken Beinen (`saeule`, `stuhlbein`) an ihren
 * Ecken, so hoch wie die Platte: Hinauf geht es außen am Bein. `topf`, `kessel` und `schale` stehen oben auf einem Möbel; dahinter ist man
 * wenigstens von einer Seite nicht zu sehen.
 */
export type MoebelArt = 'schrankwand' | 'waesche' | 'schuhkartons' | 'pappwand' | 'buecher' | 'streichholz' | 'garnrolle' | 'radiergummi' | 'wuerfel' | 'schneekugel' | 'cremedose'
  | 'riesensofa' | 'armlehne' | 'sofalehne' | 'fernsehbank' | 'fernseher' | 'lampenfuss' | 'lampenstange'
  | 'riesenbett' | 'kopfende' | 'nachttisch' | 'leuchte' | 'riesenregal' | 'kommode' | 'vase' | 'briefe' | 'schuhregal'
  | 'kuehlschrank' | 'riesenzeile' | 'topf' | 'kessel' | 'schale' | 'saeule' | 'stuhlbein'
  | 'korken' | 'knopfturm' | 'schachtelstapel' | 'papprolle'
  | 'vorratsschrank' | 'waschmaschine' | 'glasregal' | 'werkzeugkiste' | 'roboter' | 'gewitterglas' | 'reifen' | 'werkbankbein' | 'schraubstock' | 'pilotensitz' | 'motor'
  | 'blumentopf' | 'giesskanne' | Bettart
  | 'terrarium' | 'becken' | 'sandsack' | 'futtersack' | 'planetenfuss' | 'planetenglas' | 'planetenstufe';
export interface Moebel extends Flaeche { art: MoebelArt }
/**
 * Eine Regel für jedes neue Möbel: entweder dicht an der Wand oder so weit davon weg, dass eine Figur dazwischenpasst, sonst fällt jemand in den Spalt.
 * Was hoch ist, steht mit Absicht ab: Dahinter ist man vor der Hand gedeckt (deckung.ts). An der Außenwand reichen dafür 1,2 m, an einer Mauer braucht
 * die Hand 1,5 m, sonst käme sie nicht in den Spalt und niemand mehr an den heran, der darin steht.
 */
const GRIFFIG: ReadonlySet<MoebelArt> = new Set([
  'riesensofa', 'armlehne', 'sofalehne', 'fernsehbank', 'riesenbett', 'kopfende', 'nachttisch', 'kommode', 'schuhregal', 'riesenzeile', 'saeule', 'stuhlbein', 'vorratsschrank', 'becken',
]);
/** `unten`: So hoch steht es, etwa auf dem Tisch. */
const moebel = (art: MoebelArt, x: number, z: number, b: number, t: number, h: number, rund = false, unten = 0): Moebel =>
  ({ id: '', art, x, z, b, t, y: unten + h, dicke: h, ...(rund ? { rund } : {}), ...(GRIFFIG.has(art) ? { griffig: KLETTERN.imHaus } : {}) });
/**
 * Der Kleiderschrank im Schlafzimmer ist hohl, und darin ist ein Labyrinth: `spalten` × `reihen` Fächer, dazwischen Wände aus Wäschestapeln, Schuhkartons
 * und Pappe. Hinein kommt man vorn, wo die Schiebetür einen Spalt offen steht, und hinten durch ein Loch in der Rückwand, aus dem Gang hinter dem Schrank.
 *
 *        x 15,8                                26,3
 *   1,2  +-----+ Loch+-----+-----+-----+-----+         hinten, zur Wand. Reihe 0
 *        |                         |         |
 *        |     +-----+             +-----+   |
 *        |     |Käst-|       |     |         |         Reihe 1
 *        |     |chen |       |     +-----+   |
 *        |                   |               |         Reihe 2
 *   6,6  +-----+-----+-----+-----+ Spalt+----+         vorn, zum Zimmer
 *
 * Links läuft man im Kreis um das Fach mit dem Kästchen; es ist die eine Sackgasse, die beiden anderen liegen rechts. An das Kästchen kommt man nur von
 * vorn, dort geht es aber nach zwei Seiten weiter: Wer Schritte hört, hat immer noch einen Weg hinaus.
 */
export const SCHRANK = { x0: 15.8, x1: 26.3, z0: 1.2, z1: 6.6, spalten: 6, reihen: 3, fach: 1.4, wand: 0.3, hoehe: 9, /** So hoch sind die Wände darin: Niemand kommt hinauf, und die Kamera sieht darüber hinweg. */ innen: 1.9 } as const;
export const imSchrank = ({ x, z }: Punkt): boolean => x > SCHRANK.x0 && x < SCHRANK.x1 && z > SCHRANK.z0 && z < SCHRANK.z1;
/** In einem der beiden Labyrinthe: im Kleiderschrank oder unter dem Bett (bett.ts). Dort ist es dunkel und eng, für die Hand, für die Kamera und für das Licht gilt in beiden dasselbe. */
export const imIrrgang = (p: Punkt & { y?: number }): boolean => imSchrank(p) || unterBett(p);
/** Hier beginnt die Wand Nummer `i` dieser Achse; dahinter liegt das Fach mit derselben Nummer. */
const { streifen: schrankwand, mitte: schrankfach } = gitter({ x0: SCHRANK.x0, z0: SCHRANK.z0, b: SCHRANK.fach, t: SCHRANK.fach, wand: SCHRANK.wand });
/** Die Mitte eines Fachs, gezählt von hinten links. */
export const fachMitte = schrankfach;
/** Wo es hineingeht: hinten durch das Loch, vorn durch den Spalt. `hoch`: so weit nach oben ist dort offen. */
export const SCHRANKTUEREN = { loch: { spalte: 1, reihe: 0, hoch: LOCHHOEHE }, spalt: { spalte: 4, reihe: 2, hoch: SCHRANK.hoehe } } as const;
const SCHRANKTEILE: readonly Moebel[] = (() => {
  const { wand: w, fach, x0, x1, z0, z1 } = SCHRANK, x = (i: number): number => schrankwand('x', i), z = (i: number): number => schrankwand('z', i), { loch, spalt } = SCHRANKTUEREN;
  const teil = (art: MoebelArt, a: number, b: number, c: number, d: number): Moebel => { const r = von(a, b, c, d); return { ...moebel(art, r.x, r.z, r.b, r.t, art === 'schrankwand' ? SCHRANK.hoehe : SCHRANK.innen), spitz: true }; };
  /** Neben den Fächern `ab` bis `bis` entlang: `quer` hinter Reihe `j`, `laengs` links von Spalte `i`. Ein `offen`es Ende reicht noch um die Ecke. */
  const quer = (art: MoebelArt, j: number, ab: number, bis: number): Moebel => teil(art, x(ab), x(bis + 1) + w, z(j), z(j) + w);
  const laengs = (art: MoebelArt, i: number, ab: number, bis: number, offen = false): Moebel => teil(art, x(i), x(i) + w, z(ab) + w, z(ab) + w + (bis - ab + 1) * (fach + w) - (offen ? 0 : w));
  return [
    teil('schrankwand', x0, x0 + w, z0, z1), teil('schrankwand', x1 - w, x1, z0, z1),
    teil('schrankwand', x0 + w, x(loch.spalte) + w, z0, z0 + w), teil('schrankwand', x(loch.spalte + 1), x1 - w, z0, z0 + w),
    teil('schrankwand', x0 + w, x(spalt.spalte) + w, z1 - w, z1), teil('schrankwand', x(spalt.spalte + 1), x1 - w, z1 - w, z1),
    quer('waesche', 1, 1, 1), laengs('waesche', 1, 1, 1, true), laengs('waesche', 2, 1, 1, true),
    laengs('schuhkartons', 3, 1, 2), laengs('pappwand', 4, 0, 0), quer('pappwand', 1, 4, 4), laengs('schuhkartons', 4, 1, 1), quer('schuhkartons', 2, 4, 4),
  ];
})();
export interface Hochplatte extends Flaeche { art: 'esstisch' | 'stuhl' | 'couchtisch' | 'tischtuch' | 'rueckenlehne' | 'werkbank' | 'regalbrett' | 'rutschbrett' | 'fensterbank' | 'fensterbrett' | 'futtertisch' | 'momotisch' | 'beckentisch' | 'schlupfbrett' | 'planettisch' }
const platte = (art: Hochplatte['art'], y: number, dicke: number, r: Rechteck): Hochplatte => ({ id: art, art, y, dicke, ...r, ...(art === 'tischtuch' ? { griffig: KLETTERN.imHaus } : {}) });
/**
 * Was hoch über dem Boden hängt und worunter man hindurchläuft: Platten von Esstisch, Stuhl und Couchtisch, die Lehne des Stuhls und das Tischtuch, das
 * über dem Stuhl herunterhängt. Vom Sitz kommt man daran auf den Tisch.
 */
/** Der Schrank in der Ecke der Küche, hinter dem das Loch zur Garage liegt und auf dem die Rutsche beginnt. Hinein in den Gang dahinter geht es nur neben der Küchenzeile, und er ist so breit, dass auch die Hand hineinkommt. */
export const VORRATSSCHRANK = { x0: 64.0, x1: 66.4, z0: 42.0, z1: 45.8, hoehe: 5.4 } as const;
/**
 * Die Rutsche in der Garage ist eine alte Antriebsspule des Alien, halb zerlegt: Von der Klappe führt ein Blech geradeaus (`x`, im Haus `z`, ist seine Mitte) auf die Spirale,
 * und auf der geht es um den Kern herum hinunter. `mitte` und `radius`: die Spirale von oben; `runden` viele Male herum, von `oben` bis `unten`. `fuss`: So weit
 * reicht das Gerät.
 */
export const RUTSCHE_MASS = { x: 39.4, b: 1.6, mitte: { x: 41.4, z: 51.9 }, radius: 2, runden: 1.25, oben: 5.9, unten: 0.75, fuss: 2.75 } as const;
export const RUTSCHE = { z: ortIn({ x: RUTSCHE_MASS.x, z: 0 }).z, b: RUTSCHE_MASS.b, mitte: ortIn<Punkt>(RUTSCHE_MASS.mitte), radius: RUTSCHE_MASS.radius, runden: RUTSCHE_MASS.runden, oben: RUTSCHE_MASS.oben, unten: RUTSCHE_MASS.unten, fuss: RUTSCHE_MASS.fuss } as const;
/** Das Fenster im Flur, hoch über der Kommode: Hier ist seine Mitte. */
const FENSTER = { z: 12.6 } as const;
/** Im Bauplan der Garage. Zwischen ihr und der Waschmaschine bleibt der Platz vor dem Abfluss frei. */
const WERKBANK = { z0: 52.2, z1: 59.0 } as const;
export const HOCHPLATTEN: readonly Hochplatte[] = [
  platte('esstisch', 6, 0.6, von(45.4, 59.4, 30.2, 41.9)), platte('tischtuch', 6, 3, von(49.4, 53, 41.9, 42.02)),
  platte('stuhl', 3.4, 0.5, von(49, 53.4, 42, 45)), platte('rueckenlehne', 8.8, 5.4, von(49, 53.4, 44.6, 45)),
  platte('couchtisch', 3, 0.5, von(8, 16, 30.8, 35.6)),
  // Vom Vorratsschrank hinüber zur Klappe in der Wand: Hier fängt die Rutsche an.
  platte('rutschbrett', VORRATSSCHRANK.hoehe, 0.25, von(VORRATSSCHRANK.x1, INNEN.x1, RUTSCHE.z - 0.9, RUTSCHE.z + 0.9)),
  // Über dem Gang hinter der Kommode im Flur: Von ihr tritt man darauf und steht vor dem Fenster.
  platte('fensterbrett', 5.5, 0.25, von(66.8, INNEN.x1, FENSTER.z - 1.2, FENSTER.z + 1.2)),
  // Garage (alles im Bauplan gemessen): die Werkbank, und an der Wand hinten eine Treppe aus Regalbrettern. Von der Werkzeugkiste darunter zieht man sich von einem zum nächsten hinauf, oben steht manchmal ein Kästchen.
  ...[
    platte('werkbank', 3.2, 0.4, von(61.2, GARAGE_MASS.x1, WERKBANK.z0, WERKBANK.z1)),
    ...[[39.9, 42.9, 2.9], [43.4, 46.4, 4.2], [46.9, 50.3, 5.4]].map(([a, b, y]) => platte('regalbrett', y!, 0.25, von(a!, b!, GARAGE_MASS.z1 - 1.3, GARAGE_MASS.z1))),
    platte('regalbrett', 4.7, 0.25, von(GARAGE_MASS.x1 - 1.3, GARAGE_MASS.x1, 54.8, 58.4)),
  ].map(rechteckIn),
  // Bei den Terrarien: Hier schneidet das Alien ihr Futter klein.
  platte('futtertisch', FUTTERTISCH.hoehe, 0.4, von(FUTTERTISCH.x0, FUTTERTISCH.x1, FUTTERTISCH.z0, FUTTERTISCH.z1)),
  // Auf dem einen steht das große Terrarium, auf dem anderen die drei kleinen Welten. Vor dem Schlupfloch ragt ein Brett über die Kante: Sonst stünde man dort mit den Fersen im Leeren.
  platte('momotisch', MOMOTISCH.hoehe, MOMOTISCH.platte, von(MOMOTISCH.x0, MOMOTISCH.x1, MOMOTISCH.z0, MOMOTISCH.z1)),
  platte('beckentisch', BECKENTISCH.hoehe, BECKENTISCH.platte, von(BECKENTISCH.x0, BECKENTISCH.x1, BECKENTISCH.z0, BECKENTISCH.z1)),
  platte('schlupfbrett', MOMOTISCH.hoehe, 0.25, von(SCHLUPFLOCH.x0 - 0.5, STEGBRETT.x0, MOMOTISCH.z1, STEGBRETT.z1)),
  // Der Tisch mit dem kleinen Planeten (modelle/planet/).
  platte('planettisch', PLANETARIUM.boden, PLANETARIUM.platte, von(PLANETARIUM.x - PLANETARIUM.tisch, PLANETARIUM.x + PLANETARIUM.tisch, PLANETARIUM.z - PLANETARIUM.tisch, PLANETARIUM.z + PLANETARIUM.tisch)),
  // Unter dem Blumenfenster im Wohnzimmer (fensterplatz.ts).
  platte('fensterbank', FENSTERBANK.y, FENSTERBANK.dicke, von(FENSTERBANK.x0, FENSTERBANK.x1, FENSTERBANK.z0, FENSTERBANK.z1)),
];
/** Die Beine stehen mit der Mitte genau unter den Ecken, zur Hälfte draußen: Sonst hinge beim Hinaufklettern die Platte im Weg. */
const beine = (art: MoebelArt, was: Hochplatte['art'], dick: number): Moebel[] => {
  const p = HOCHPLATTEN.find((h) => h.art === was)!;
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => moebel(art, p.x + (i! * p.b) / 2, p.z + (j! * p.t) / 2, dick, dick, p.y));
};
/**
 * Maße vom Raumschiff in der Garage. Es steht auf Landebeinen, und darunter läuft man hindurch (`unten`: so hoch ist dort Platz). `radius`: So weit reicht sein Boden samt
 * Rand, der Tellerrand hängt noch etwas weiter hinaus. `haube`: Von `von` an wölbt sich das Glas nach innen, bis `bis`; höher als ein Sprung vom obersten
 * Regalbrett. `luke`: Hier geht es von unten hinein, `daneben` steht man danach auf. Was es ist und wie es gebaut ist, steht bei RUMPF.
 */
export const RAUMSCHIFF_MASS = {
  x: 49.15, z: 57.4, radius: 4.65, unten: 1.6, boden: 2, rand: { dick: 1, hoehe: 3.4 }, haube: { von: 4.8, bis: 7 }, luke: { x: 47.3, z: 58.1 }, daneben: { x: 48.35, z: 57.7 },
  beine: { weit: 3.85, dick: 0.7, winkel: [Math.PI / 2, (7 / 6) * Math.PI, (11 / 6) * Math.PI] },
} as const;
export const RAUMSCHIFF = {
  ...RAUMSCHIFF_MASS, ...ortIn<Punkt>({ x: RAUMSCHIFF_MASS.x, z: RAUMSCHIFF_MASS.z }), luke: ortIn<Punkt>(RAUMSCHIFF_MASS.luke), daneben: ortIn<Punkt>(RAUMSCHIFF_MASS.daneben),
  beine: { ...RAUMSCHIFF_MASS.beine, winkel: RAUMSCHIFF_MASS.beine.winkel.map(kreiswinkelIn) },
} as const;
/** Der Glaskasten der Kreatur (terrarium.ts). Er steht im großen Terrarium, im Schacht des Felsens hinter der Höhle (biosphaere.ts). */
export const TERRARIUM = { x: VERSATZ.x + 7.6, y: VERSATZ.y, z: VERSATZ.z + 14.35, b: 4.4, t: 2.3, h: 2.5 } as const;
/** Hier steht, wer daran arbeitet: in der Höhle, mit dem Gesicht zur Scheibe. */
export const TERRARIUMPLATZ = { x: TERRARIUM.x, y: TERRARIUM.y, z: VERSATZ.z + 15.95, winkel: Math.PI } as const;
/** Und hier sitzt die Kreatur darin, auf ihrem Moos. */
export const KREATURPLATZ: Punkt3 = { x: TERRARIUM.x + 0.7, y: TERRARIUM.y + 0.3, z: TERRARIUM.z + 0.15 };
/** Was in der Garage steht, in ihrem Bauplan gemessen. */
export const GARAGENMOEBEL: readonly Moebel[] = [
  moebel('glasregal', 46.2, GARAGE_MASS.z0 + 0.8, 6.0, 1.6, 5.5),
  moebel('waschmaschine', 62.35, GARAGE_MASS.z0 + 1.4, 3.3, 2.8, 3.2),
  moebel('werkzeugkiste', 37.45, GARAGE_MASS.z1 - 0.7, 2.7, 1.4, 1.5),
  moebel('roboter', 59.8, GARAGE_MASS.z1 - 1.3, 3.0, 2.6, 3.4),
  moebel('gewitterglas', 57.4, 56.4, 2.2, 2.2, 3.4, true),
  moebel('reifen', 54.6, GARAGE_MASS.z1 - 1.35, 2.4, 2.4, 1.3, true),
  // Die Werkbank steht an der Wand: Nur vorn stehen ihre Beine an den Ecken, dort geht es hinauf. Hinten stützt sie eine Leiste, an der niemand Halt findet.
  ...[WERKBANK.z0, WERKBANK.z1].map((z) => moebel('saeule', 61.2, z, 1, 1, 3.2)), ...[WERKBANK.z0, WERKBANK.z1].map((z) => moebel('werkbankbein', 63.6, z, 0.8, 1, 3.2)),
  moebel('schraubstock', 62.4, 53.6, 0.9, 0.9, 0.9, false, 3.2),
  // Im Raumschiff.
  moebel('motor', 50.6, 55.3, 1.7, 1.7, 1.5, true, RAUMSCHIFF_MASS.boden),
  moebel('pilotensitz', 49.2, 59.9, 1.1, 1.1, 0.7, true, RAUMSCHIFF_MASS.boden),
];
export const MOEBEL: readonly Moebel[] = [
  // Wohnzimmer
  // Das Sofa: Sitz, zwei Armlehnen, Rückenlehne. Jedes reicht bis zum Boden, sonst hinge beim Hinaufklettern eines im Weg.
  moebel('riesensofa', 12.0, 26.2, 8.6, 2.8, 3.2),
  moebel('armlehne', 6.85, 25.6, 1.7, 4.0, 4.3), moebel('armlehne', 17.15, 25.6, 1.7, 4.0, 4.3),
  moebel('sofalehne', 12.0, 24.2, 8.6, 1.2, 5.6),
  ...beine('saeule', 'couchtisch', 1.1),
  moebel('buecher', 10.2, 34.05, 1.8, 1.3, 1.0, false, 3),
  // Gegenüber der Fernseher auf seiner Bank, daneben ein Sessel, gebaut wie das Sofa. Hinter der Bank ist Platz, und auch oben hinter dem Fernseher.
  moebel('fernsehbank', 11.0, 43.5, 12.0, 2.6, 2.6), moebel('fernseher', 11.8, 43.6, 8.4, 0.6, 5.2, false, 2.6),
  moebel('riesensofa', 25.4, 43.2, 3.6, 3.2, 3.0),
  moebel('armlehne', 23.0, 43.8, 1.2, 4.4, 4.0), moebel('armlehne', 27.8, 43.8, 1.2, 4.4, 4.0),
  moebel('sofalehne', 25.4, 45.4, 3.6, 1.2, 5.4),
  moebel('lampenfuss', 31.0, 26.0, 2.6, 2.6, 0.4, true),
  moebel('lampenstange', 31.0, 26.0, 0.5, 0.5, 10, true),
  moebel('wuerfel', 18.2, 38.6, 1, 1, 1.4),
  moebel('garnrolle', 2.6, 38.8, 0.9, 0.9, 1.2, true),
  moebel('buecher', 0.9, 33.0, 1.8, 1.3, 1.0),
  // Küche. Der Kühlschrank steht offen, davor liegt der Schnee.
  moebel('kuehlschrank', 39.4, 27.1, 4.8, 4.0, 9),
  // Links von der Zeile geht es zur Garage.
  moebel('riesenzeile', 65.8, 35.6, 4.4, 10.2, 5.5),
  moebel('topf', 65.7, 39.3, 2.6, 2.6, 1.56, true, 5.5),
  moebel('kessel', 65.8, 31.8, 2.3, 2.3, 1.7, true, 5.5),
  ...beine('saeule', 'esstisch', 1.3),
  moebel('schale', 50.4, 36.05, 4.4, 4.4, 2, true, 6),
  ...beine('stuhlbein', 'stuhl', 0.8),
  moebel('streichholz', 56.6, 26.4, 1.6, 0.9, 0.8),
  moebel('radiergummi', 62.2, 45.65, 1.5, 0.7, 0.6),
  moebel('vorratsschrank', (VORRATSSCHRANK.x0 + VORRATSSCHRANK.x1) / 2, (VORRATSSCHRANK.z0 + VORRATSSCHRANK.z1) / 2, VORRATSSCHRANK.x1 - VORRATSSCHRANK.x0, VORRATSSCHRANK.z1 - VORRATSSCHRANK.z0, VORRATSSCHRANK.hoehe),
  // Schlafzimmer
  // Das Bett ist nur oben fest: Darunter liegt ein Labyrinth (bett.ts), das hinten an dieser Liste hängt.
  moebel('riesenbett', 6.35, 5.5, 11.3, 11.0, BETT.oben - BETT.unten, false, BETT.unten), moebel('kopfende', 0.35, 5.5, 0.7, 11.0, 5.6),
  moebel('nachttisch', 1.8, 12.8, 3.6, 3.6, 3.4), moebel('leuchte', 1.2, 12.2, 1.1, 1.1, 2, true, 3.4),
  moebel('schneekugel', 28.6, 5.0, 1.7, 1.7, 1.2, true),
  moebel('wuerfel', 14.6, 10.4, 1, 1, 1.4),
  moebel('garnrolle', 31.2, 19.6, 0.9, 0.9, 1.2, true),
  // Die Spielecke, wo früher das Terrarium stand: zwei Bauklötze, der zweite nur über den ersten zu erreichen, und ein Stapel Bilderbücher.
  moebel('wuerfel', 11.2, 17.0, 1.7, 1.7, 1.5), moebel('wuerfel', 12.9, 17.0, 1.7, 1.7, 2.9), moebel('buecher', 8.2, 20.2, 1.8, 1.3, 1.0),
  // Der Glaskasten der Kreatur. Was um ihn herum wächst und steht, ist die BIOSPHAERE.
  moebel('terrarium', TERRARIUM.x, TERRARIUM.z, TERRARIUM.b, TERRARIUM.t, TERRARIUM.h, false, TERRARIUM.y),
  // Flur: Bücherregal, Kommode, Schuhregal; zwei Dosen Schuhcreme sind umgekippt.
  moebel('riesenregal', 40.4, 2.7, 7.6, 3.0, 9),
  // Oben bleibt die Tür zum Garten frei, unten ein Durchschlupf zur Mauer: Sonst wäre der Gang hinter ihr eine Sackgasse, in der das Alien jeden hätte.
  moebel('kommode', 65.2, 13.2, 3.2, 15.2, 5.5),
  moebel('vase', 65.2, 9.6, 1.5, 1.5, 2.4, true, 5.5), moebel('briefe', 65.3, 19.2, 1.9, 2.6, 0.3, false, 5.5),
  moebel('schuhregal', 57.6, 1.7, 5.6, 3.4, 3.4),
  moebel('cremedose', 54.0, 14.2, 1.3, 1.0, 0.8),
  moebel('cremedose', 43.6, 18.6, 1.3, 1.0, 0.8),
  moebel('streichholz', 57.0, 19.4, 1.6, 0.9, 0.8),
  // Garage: das Regal mit den Gläsern, aus denen etwas herausschaut, die Waschmaschine mit dem Strudel, der halbfertige Roboter, das Gewitter im Glas und die Schwebereifen.
  ...GARAGENMOEBEL.map(rechteckIn),
  // Terrarien: rechts drei Becken auf ihrem Tisch, und die Tischbeine.
  ...WELTBECKEN.map((w) => { const r = von(w.x0, w.x1, w.z0, w.z1); return moebel('becken', r.x, r.z, r.b, r.t, w.hoehe - w.boden, false, w.boden); }),
  ...TISCHBEINE.map(({ tisch, x, z }) => moebel('saeule', x, z, TISCHBEIN, TISCHBEIN, tisch === 'momotisch' ? MOMOTISCH.hoehe : BECKENTISCH.hoehe)),
  // Der bequeme Weg hinauf: über den Sandsack auf die Bücher und von dort auf den großen Tisch, und über das Futter auf den kleinen.
  moebel('sandsack', 56.45, 55.4, 1.5, 1.5, 0.8), moebel('buecher', 54.8, 55.15, 1.8, 1.6, 1.6), moebel('futtersack', 60.6, 54.9, 1.4, 1.5, 1.25),
  ...beine('saeule', 'futtertisch', 1),
  // Der dicke Fuß unter dem Tisch des Planeten, die Bücher als Stufe davor, und darauf das Glas: oben spitz, daran findet niemand Halt.
  moebel('planetenfuss', KONSOLE.x, KONSOLE.z, 2 * KONSOLE.halb, 2 * KONSOLE.halb, KONSOLE.hoehe),
  moebel('planetenstufe', PLANETENSTUFE.x, PLANETENSTUFE.z, PLANETENSTUFE.b, PLANETENSTUFE.t, PLANETENSTUFE.hoehe),
  { ...moebel('planetenglas', PLANETARIUM.x, PLANETARIUM.z, 2 * PLANETARIUM.glas, 2 * PLANETARIUM.glas, PLANETARIUM.hoehe - PLANETARIUM.boden, false, PLANETARIUM.boden), spitz: true },
  /*
   * Im Schuhkarton: der Parcours, über den man hinauskommt. Acht Sachen stehen ringsum an der Pappe, jede mit der nächsten in einer Flucht, wie eine
   * Wendeltreppe im Uhrzeigersinn. Dazwischen sind knapp zwei Meter Luft: So weit trägt ein Sprung aus vollem Lauf, ohne dass man drüben wieder
   * hinunterläuft. Vom Boden kommt man nur auf den Würfel (niedriger als KANTE.hoehe), und die letzte gleich daneben ist auch von ihm aus zu hoch, sonst
   * liefe jeder andersherum. Die Wege hinaus liegen vier bis sieben Sprünge weit. Wer danebentritt, fällt auf den Boden und fängt wieder am Würfel an. Eine Uhr
   * braucht es darum nicht: Wer gut springt und die Ecken schneidet, ist schneller draußen.
   */
  moebel('wuerfel', 21.05, 34.55, 1.1, 1.1, 1.0),
  moebel('knopfturm', 21.05, 31.45, 1.1, 1.1, 1.7, true),
  moebel('streichholz', 25.0, 31.45, 2.8, 1.1, 1.9),
  moebel('korken', 28.95, 31.45, 1.1, 1.1, 2.1, true),
  moebel('garnrolle', 28.95, 34.55, 1.1, 1.1, 2.3, true),
  moebel('papprolle', 28.85, 37.55, 1.3, 1.3, 2.45, true),
  moebel('schachtelstapel', 25.0, 37.65, 2.8, 1.1, 2.6),
  moebel('papprolle', 21.15, 37.55, 1.3, 1.3, 2.7, true),
  // Der Kleiderschrank, Wand für Wand. Oben findet niemand Halt, auch nicht vom Kästchen darin aus.
  ...SCHRANKTEILE,
  // Töpfe und Gießkanne auf der Fensterbank, und der umgedrehte Topf, über den man hinaufkommt.
  ...FENSTERSACHEN.map((s) => moebel(s.art, s.x, s.z, s.b, s.t, s.h, s.rund, s.unten)),
  // Unter dem Bett. Auf die Wände kommt auch vom höchsten Stapel aus niemand: Darüber ist kein Platz mehr.
  ...BETTSTUECKE.map(({ griffig, ...s }): Moebel => ({ id: '', ...s, ...(griffig ? { griffig: KLETTERN.imHaus } : {}), ...(s.y === BETT.innen ? { spitz: true } : {}) })),
].map((m, i) => ({ ...m, id: `moebel-${i}` }));
/** Was davon im Schuhkarton steht. */
export const KARTONSACHEN: readonly Moebel[] = MOEBEL.filter((m) => imKarton({ x: m.x, y: 0, z: m.z }));
/** Dazwischen ist nichts: Hierher fallen alle, die das Alien hineinsteckt, damit jeder unten anfängt. */
export const KARTONMITTE = { x0: KARTON.x0 + 1.7, x1: KARTON.x1 - 1.7, z0: KARTON.z0 + 1.7, z1: KARTON.z1 - 1.7 } as const;
/** Bis hierher schwebt die Hand von allein über allem, was massiv ist: Küchenzeile und Kommode gehören dazu. */
export const HANDHOCH = 5.7;
/** Hängt etwas höher als das, läuft man darunter hindurch. Dort sucht auch die Hand, solange oben niemand steht, den sie meint. */
const DURCHGANGSHOCH = 1.5;
/** Über dem Loch in der Rückwand vom Kleiderschrank. */
const SCHRANKSTURZ: Flaeche = { id: 'sturz-schrank', ...von(schrankwand('x', SCHRANKTUEREN.loch.spalte) + SCHRANK.wand, schrankwand('x', SCHRANKTUEREN.loch.spalte + 1), SCHRANK.z0, SCHRANK.z0 + SCHRANK.wand), y: SCHRANK.hoehe, dicke: SCHRANK.hoehe - SCHRANKTUEREN.loch.hoch };
/** Hier hält die Hand nie an: Mauern, Kühlschrank, Bücherregal, die Wände vom Kleiderschrank und der Riesenbaum im Wildgarten. Hindurch geht sie, wie sie will, und in den Kleiderschrank langt sie hinein. */
export const HANDSPERREN: readonly Flaeche[] = [...HANDMAUERN, ...MOEBEL.filter((m) => m.art === 'kuehlschrank' || m.art === 'schrankwand' || m.art === 'riesenregal'), SCHRANKSTURZ, ...WILDTEILE.filter((w) => w.art === 'stamm')];
/** So viel Platz braucht sie daneben; an der Außenwand weniger, sonst käme sie an niemanden vor einem Ausgang heran. */
const HANDRADIUS = 0.7, WANDNAH = 0.3;
/**
 * Wo die Hand stehen bleibt, wenn der Finger auf `p` zeigt: diesseits des Zauns und neben der Mauer oder dem Schrank, nicht darin. Sonst
 * griffe sie dort nach etwas, was niemand sieht. Auch das Gerät führt die eigene Hand damit voraus.
 */
export function amHohenVorbei(p: Punkt): Punkt {
  let { x, z } = aufsGelaende(p);
  // Aus dem Schrank geschoben kann sie in der Mauer dahinter landen: Dann noch einmal.
  for (let mal = 0, gerueckt = true; gerueckt && mal < 4; mal++) {
    gerueckt = false;
    for (const f of HANDSPERREN) { const q = kreisGegen(x, z, HANDRADIUS, f); if (q) { x = q.x; z = q.z; gerueckt = true; } }
    for (const f of HANDWAENDE) { const q = kreisGegen(x, z, WANDNAH, { id: '', y: 0, dicke: 0, ...f }); if (q) { x = q.x; z = q.z; gerueckt = true; } }
  }
  return aufsGelaende({ x, z }, WANDNAH);
}

/** Der Riesenbaum zählt wie eine Mauer: Auch durch ihn geistert sie nur langsam. */
const INNENWAENDE: readonly Flaeche[] = [...HANDMAUERN, ...WILDTEILE.filter((w) => w.art === 'stamm')];
/** Steckt die Hand hier in einer Wand? Genau dort, wo sie an ihr nie anhält; so bremst niemanden, was nur daneben geschieht. Eine offene Tür ist keine Wand. */
export const inWand = ({ x, z }: Punkt): boolean => INNENWAENDE.some((f) => kreisGegen(x, z, HANDRADIUS - WANDRAND, f)) || HANDWAENDE.some((f) => kreisGegen(x, z, WANDNAH - WANDRAND, { id: '', y: 0, dicke: 0, ...f }));
/** Hier kommt die Hand nur langsam voran: in einer Wand, zwischen den Mänteln im Kleiderschrank und unter dem Bett. `sucht`: So hoch steht, wen sie meint; liegt der auf dem Bett, bleibt sie darüber. */
export const bremst = (p: Punkt, sucht = 0): boolean => inWand(p) || imIrrgang({ x: p.x, y: sucht, z: p.z });
/** Wer genau an der Wand anhält, steckt noch nicht darin, auch wenn die Rechnung um ein Haar danebenliegt. */
const WANDRAND = 0.01;

// ---------------------------------------------------------------- Das Raumschiff und die Rutsche

/**
 * Das Raumschiff in der Garage: eine fliegende Untertasse, an der das Alien gerade schraubt. Sie steht auf drei Beinen, die Glashaube ist zu. Hinein geht es nur durch
 * die Luke in der Unterseite (`schiffsluke` in DURCHGAENGE), und drinnen steht man hinter einem Rand, der einen Menschen verdeckt. Durch die Haube schaut und langt die Hand hindurch.
 */
export const RUMPF: readonly Flaeche[] = (() => {
  const { x, z, radius, unten, boden, rand, haube, beine } = RAUMSCHIFF, ring = radius - rand.dick / 2, n = Math.ceil((2 * Math.PI * ring) / 0.7);
  return [
    { id: 'raumschiff-boden', x, z, b: 2 * radius, t: 2 * radius, y: boden, dicke: boden - unten, rund: true },
    // Der Rand aus Pfosten, dicht an dicht: So stößt man an einer Rundung an. Hinauf zieht sich daran niemand.
    ...Array.from({ length: n }, (_, i): Flaeche => { const w = (2 * Math.PI * i) / n; return { id: `raumschiff-rand-${i}`, x: x + Math.cos(w) * ring, z: z + Math.sin(w) * ring, b: rand.dick, t: rand.dick, y: haube.von, dicke: haube.von - unten, rund: true, spitz: true }; }),
    { id: 'raumschiff-haube', x, z, b: 2 * radius, t: 2 * radius, y: haube.bis, dicke: haube.bis - haube.von, rund: true, spitz: true },
    ...beine.winkel.map((w, i): Flaeche => ({ id: `raumschiff-bein-${i}`, x: x + Math.cos(w) * beine.weit, z: z + Math.sin(w) * beine.weit, b: beine.dick, t: beine.dick, y: unten, dicke: unten, rund: true, spitz: true })),
  ];
})();
/** Steht hier jemand unter dem Raumschiff? Von oben deckt es ihn wie ein Dach. */
export const unterRaumschiff = (p: Punkt & { y?: number }): boolean => (p.y ?? 0) >= 0 && (p.y ?? 0) < RAUMSCHIFF.unten && Math.hypot(p.x - RAUMSCHIFF.x, p.z - RAUMSCHIFF.z) < RAUMSCHIFF.radius;
/**
 * Der Weg auf der Rutsche, von der Klappe in der Wand bis dahin, wo das Blech abgerissen ist. Auf ihm rutscht man, und danach zeichnet das Gerät die Spule. `winkel`:
 * dorthin schaut man dabei; er zählt über die volle Drehung hinaus weiter, damit er zwischen zwei Punkten nie zurückspringt.
 */
export const RUTSCHBAHN: readonly (Punkt3 & { winkel: number })[] = (() => {
  // Im Bauplan: Dort hat die Wand zur Küche ihre Vorderseite bei 46.
  const { x, mitte, radius, runden, oben, unten } = RUTSCHE_MASS, n = Math.round(runden * 24), sued = mitte.z + radius, wand = ortImPlan({ x: INNEN.x1, z: 0 }).z;
  return [
    // Durch die Mauer. Der Boden der Garage liegt im Bild tiefer als der in der Küche; hier zählt jede Höhe ab dem Boden, über dem sie liegt, darum springt sie dazwischen.
    { x, y: VORRATSSCHRANK.hoehe, z: wand - 0.2, winkel: 0 }, { x, y: 5.38, z: wand, winkel: 0 }, { x, y: 6.7, z: GARAGE_MASS.z0, winkel: 0 }, { x, y: 6.28, z: 49.6, winkel: 0 },
    // Sie fängt im Westen an und dreht sich über Süden nach Osten.
    ...Array.from({ length: n + 1 }, (_, i) => { const winkel = (i / n) * runden * 2 * Math.PI; return { x: mitte.x - Math.cos(winkel) * radius, y: oben + ((unten - oben) * i) / n, z: mitte.z + Math.sin(winkel) * radius, winkel }; }),
    { x: mitte.x + 1.4, y: 0.5, z: sued, winkel: runden * 2 * Math.PI }, { x: mitte.x + 2.5, y: 0.34, z: sued, winkel: runden * 2 * Math.PI },
  ].map((p) => ({ ...ortIn(p), winkel: winkelIn(p.winkel) }));
})();
/** Woran man an ihr stößt: Unter dem Blech von der Klappe läuft man hindurch, um die Spule herum. Zu glatt, um daran hinaufzukommen. */
const RUTSCHENTEILE: readonly Flaeche[] = [
  { id: 'rutsche-blech', ...von(RUTSCHE_MASS.x - RUTSCHE.b / 2, RUTSCHE_MASS.x + RUTSCHE.b / 2, GARAGE_MASS.z0, 50.2), y: 6.6, dicke: 0.9, spitz: true },
  { id: 'rutsche-spule', ...RUTSCHE_MASS.mitte, b: 2 * RUTSCHE.fuss, t: 2 * RUTSCHE.fuss, y: 6.6, dicke: 6.6, rund: true, spitz: true },
  { id: 'rutsche-ende', ...von(RUTSCHE_MASS.mitte.x + 1.7, RUTSCHE_MASS.mitte.x + 2.6, RUTSCHE_MASS.mitte.z + RUTSCHE.radius - RUTSCHE.b / 2, RUTSCHE_MASS.mitte.z + RUTSCHE.radius + RUTSCHE.b / 2), y: 1, dicke: 1, spitz: true },
].map((f: Flaeche) => rechteckIn(f));

export const STARTPLAETZE: readonly Punkt3[] = [{ x: 25, y: 0, z: 34.6 }, { x: 23.9, y: 0, z: 34.1 }, { x: 26.1, y: 0, z: 34.1 }, { x: 24.3, y: 0, z: 35.6 }, { x: 25.7, y: 0, z: 35.6 }, { x: 25, y: 0, z: 33.6 }];
/**
 * Wo das Alien repariert, was gerade kaputt ist: Dorthin muss es laufen (WEG.reichweite), dort steht es mit dem Rücken zum Zimmer, und dort ist seine Hand danach
 * wieder. In der Küche stehen Herd, Spüle und Mülltonnen, im Flur hängt der Sicherungskasten neben dem kippenden Bücherregal, und auf der
 * Kommode liegen die Ersatzsicherungen; im Schlafzimmer Lichtschalter und Wäschekorb, im Wohnzimmer die Lampe und die Teller, und gefüttert wird bei den Terrarien.
 */
export const STATIONEN: Readonly<Record<SpielArt, Punkt>> = {
  kabel: { x: 47.2, z: 5.0 }, kessel: { x: 61.0, z: 32.6 }, suppe: { x: 61.0, z: 39.4 }, socken: { x: 17.6, z: 8.6 }, fliege: { x: 28.4, z: 28.2 },
  rohr: { x: 61.0, z: 36.0 }, muell: { x: 46.2, z: 27.4 }, katze: { x: 41.9, z: 57.5 }, teller: { x: 22.4, z: 27.0 }, buecher: { x: 40.4, z: 6.4 }, lampe: { x: 61.0, z: 15.6 },
  schalter: { x: 31.0, z: 4.2 }, fernseher: { x: 12.4, z: 40.0 }, motor: ortIn({ x: 52.7, z: 51.1 }), wanne: { x: 9.4, z: 55.8 },
  // Vor der offenen Tür zum Heizraum: Es langt von dort hinein.
  heizung: { x: 30.9, z: 44.7 },
  // Vor dem Tisch des Planeten.
  planet: { x: PLANETARIUM.x, z: PLANETARIUM.z - PLANETARIUM.tisch - 2 },
  // Mit der Waffe steht es vor dem Ausgang, den sie zumacht (WAFFE_FUER). Den gegrabenen Gang sieht es nur draußen: Dort liegt das Loch im Gras.
  magnet: { x: 48.0, z: 3.5 }, frost: { x: 61.3, z: 11.8 }, nagler: { x: 4.2, z: 16.5 }, schweiss: { x: 5.2, z: 29.6 }, schaum: { x: 14.0, z: 5.0 }, netz: { x: 61.9, z: 5.2 }, pfropfen: ortIn({ x: 59.6, z: 52.9 }),
  schwerkraft: { x: 43.4, z: -5.6 }, harpune: { x: 27.6, z: 56.5 },
  // Vor dem Loch im Rolltor, nicht vor dem Käfig.
  kaugummi: ortIn({ x: 57.4, z: 51.4 }),
  // Unter dem Ast mit dem Astloch, zwischen Mäher und Hecke, und vor dem Damm neben dem Fluss.
  harz: { x: 10.4, z: 77.2 }, dornen: { x: 28, z: 81 }, biber: { x: 18.8, z: 82.4 },
  // Vor der Scheibe zwischen Planetentisch und Beckentisch: Hinein passt es nicht, es zielt durchs Wasser auf den Filter. Weiter weg reicht sein Arm nicht hin.
  algen: { x: 60.2, z: 55.95 },
  // Zwischen der Tür und dem Tisch mit dem kleinen Planeten.
  faden: { x: WURMLOCHRING.x, z: PLANETARIUM.z - PLANETARIUM.tisch - 2 },
};
/**
 * Womit die Menschen selbst etwas anstellen (streich.ts), in drei verschiedenen Zimmern. Vorn ist überall, wohin es losgeht.
 *   auto    Ein Aufziehauto fährt von `z` nach Norden über die Rampe (ein Lineal auf Radiergummis) und mitten in den Lichtschalter an der Wand; dort bleibt es liegen.
 *   domino  Fünf Dominosteine in einer Reihe gleich neben dem Schuhkarton, jeder größer als der davor. Der letzte kracht in das Tellerregal. `z` ist die Kante, über die ein Stein kippt.
 *   laser   Die Laserpistole des Alien steht auf ihrem Griff und zielt unter dem Esstisch hindurch auf das Rohr im Spülenschrank. `x` von hinten bis zur Mündung.
 *   motor   Der Motor vom Raumschiff in der Garage springt am Seilzug an, wie ein Rasenmäher. `seil`: Dort hängt der Griff.
 *   fernseher  Unten rechts am Gerät sitzt der Knopf. Wer ihn drücken will, muss erst auf die Bank klettern. `y` ist die Bank, `vorn` die Scheibe.
 */
export const MOTOR_MASS = { x: 50.6, z: 55.3, radius: 0.85, unten: 2, oben: 3.5, seil: { x: 50.6, y: 2.75, z: 56.15 } } as const;
export const MASCHINEN = {
  auto: { x: 31.9, z: 10.2, b: 1.05, t: 1.7, h: 1.0, rampe: { b: 0.9, von: 6.7, bis: 4.9, hoch: 0.72 }, schalter: { x: 31.4, y: 1.5, z: 0.32 }, wrack: { x: 31.55, z: 0.95 } },
  domino: {
    x: 19.45, steine: [
      { h: 1.5, b: 0.56, t: 0.23, z: 29.51 }, { h: 2.1, b: 0.78, t: 0.32, z: 28.79 }, { h: 2.8, b: 1.04, t: 0.42, z: 27.97 }, { h: 3.6, b: 1.33, t: 0.54, z: 27.03 }, { h: 4.6, b: 1.7, t: 0.69, z: 25.94 },
    ], brett: { y: 3.9, z: 24.1 },
  },
  fernseher: { x: 11.8, y: 2.6, b: 8.4, h: 5.2, vorn: 43.3, knopf: { x: 15.35, y: 3.55 } },
  motor: { ...MOTOR_MASS, ...ortIn<Punkt>({ x: MOTOR_MASS.x, z: MOTOR_MASS.z }), seil: ortIn<Punkt3>(MOTOR_MASS.seil) },
  laser: { z: 36, von: 39.9, bis: 44.7, unten: 1.9, oben: 2.95, dick: 0.9, griff: { x: 40.95, b: 0.9, t: 0.6 }, abzug: { x: 41.85, y: 0.8 }, stuetze: { x: 43.9, b: 0.35, t: 1.1 }, muendung: { x: 44.7, y: 2.45 }, ziel: { x: 63.44, y: 2.45 } },
} as const;
/**
 * Drei gehen mehrmals je Runde. Die Dominosteine machen nichts kaputt (`spiel` ist null), sie krachen nur und locken das Alien dorthin; danach stehen sie von selbst
 * wieder auf. Und Fernseher und Motor: Sind sie wieder aus, sieht alles aus wie vorher.
 */
export const DOMINO = 1, FERNSEHER = 3, MOTOR = 4, WASSERHAHN = 5, HEIZREGLER = 6, PLANET = 7;
/** Hier schlägt der große Dominostein auf: Von dort hört ihn das Alien. */
export const DOMINOKNALL: Punkt = { x: MASCHINEN.domino.x, z: 24.6 };
/** Wo man für jede steht und wohin man dabei schaut (Bogenmaß wie Lauffigur.winkel): hinter dem Schlüssel des Autos, hinter dem ersten Stein, neben dem Abzug, vor dem Knopf auf der Fernsehbank. */
export const STREICHE: readonly (Punkt3 & { nr: number; spiel: Pannenart | null; winkel: number })[] = [
  { nr: 0, spiel: 'schalter', x: MASCHINEN.auto.x, y: 0, z: 11.56, winkel: Math.PI }, { nr: DOMINO, spiel: null, x: MASCHINEN.domino.x, y: 0, z: 30.06, winkel: Math.PI },
  { nr: 2, spiel: 'rohr', x: 41.4, y: 0, z: 36.66, winkel: Math.PI / 2 },
  { nr: FERNSEHER, spiel: 'fernseher', x: MASCHINEN.fernseher.knopf.x, y: MASCHINEN.fernseher.y, z: 42.72, winkel: 0 },
  { nr: MOTOR, spiel: 'motor', ...ortIn({ x: MOTOR_MASS.x, y: RAUMSCHIFF.boden, z: 56.75 }), winkel: winkelIn(-Math.PI) },
  // Auf dem Sims am Kopf der Wanne, vor den Griffen; und im Heizraum vor dem Ventil am Kessel.
  { nr: WASSERHAHN, spiel: 'wanne', x: 7.15, y: WANNE.rand, z: HAHN.z, winkel: Math.PI / 2 }, { nr: HEIZREGLER, spiel: 'heizung', x: KESSEL.rad.x - 0.5, y: 0, z: KESSEL.rad.z, winkel: Math.PI / 2 },
  // Auf dem Rand vom Planetentisch, vor dem Messinghebel am Sockel, an dem man die zweite Erde herbeiholt.
  { nr: PLANET, spiel: 'planet', x: PLANETARIUM.hebel.x, y: PLANETARIUM.hebel.y, z: PLANETARIUM.hebel.z - 0.3, winkel: 0 },
];
/** Diese machen nichts kaputt, sie sind nur laut: Dort hört es das Alien. */
export const LAERMORT: Readonly<Record<number, Punkt>> = { [DOMINO]: DOMINOKNALL };
/** Alles davon, was stehen bleibt. Oben hält sich niemand: Von einem Dominostein fiele man in die Lücke dahinter. Auch umgekippt lehnen sie noch auf denselben Füßen. */
export const MASCHINENTEILE: readonly Flaeche[] = (() => {
  const { auto: { x, rampe }, domino, laser: l } = MASCHINEN, stufen = 4, tief = (rampe.von - rampe.bis) / stufen;
  return [
    ...domino.steine.map((s, i): Flaeche => ({ id: `domino-${i}`, x: domino.x, z: s.z + s.t / 2, b: s.b, t: s.t, y: s.h, dicke: s.h, spitz: true })),
    // Die Rampe sind vier niedrige Stufen: Man läuft einfach hinauf.
    ...Array.from({ length: stufen }, (_, i): Flaeche => { const hoch = (rampe.hoch * (i + 0.5)) / stufen; return { id: `rampe-${i}`, x, z: rampe.von - (i + 0.5) * tief, b: rampe.b, t: tief, y: hoch, dicke: hoch }; }),
    { id: 'laser-griff', x: l.griff.x, z: l.z, b: l.griff.b, t: l.griff.t, y: l.unten, dicke: l.unten, spitz: true },
    { id: 'laser-stuetze', x: l.stuetze.x, z: l.z, b: l.stuetze.b, t: l.stuetze.t, y: l.unten, dicke: l.unten, spitz: true },
    { id: 'laser-lauf', ...von(l.von, l.bis, l.z - l.dick / 2, l.z + l.dick / 2), y: l.oben, dicke: l.oben - l.unten, spitz: true },
  ];
})();
/** Das Auto steht erst da, ist unterwegs gar nicht im Weg und liegt danach unter dem Schalter an der Wand. */
export function autoFlaeche(streiche: Hausstand['streiche']): Flaeche[] {
  const stufe = streiche?.find((s) => STREICHE[s.nr]!.spiel === 'schalter')?.stufe, { x, z, b, t, h, wrack } = MASCHINEN.auto;
  if (stufe === 'laeuft') return [];
  return [stufe === 'vorbei' ? { id: 'auto', x: wrack.x, z: wrack.z, b: 1.3, t: 2 * wrack.z, y: h, dicke: h } : { id: 'auto', x, z, b, t, y: h, dicke: h }];
}

/** Das Pult an der hinteren Wand der Garage. Der dicke Knopf darauf klappt das Dach über dem Raumschiff auf und wieder zu (dach.ts); für einen Menschen ist er so groß wie ein Tisch. */
export const DACHPULT_MASS = { x: 51.9, z: 63.3, b: 0.9, t: 0.9, h: 0.9 } as const, DACHPULT = rechteckIn<Rechteck & { h: number }>(DACHPULT_MASS);
export const KASTENMASS = { b: 0.9, t: 0.7, h: 0.5 } as const;
/** Kästchen mit Schloss, übers ganze Haus verteilt. Welche diese Runde einen Schlüssel haben, würfelt kasten.ts; die anderen stehen offen da. */
export const KAESTEN: readonly (Punkt3 & { nr: number })[] = [
  // Fünf stehen oben: auf der Fernsehbank, dem Esstisch, der Küchenzeile, dem Bett und der Kommode. Dort sucht das Alien selten, aber zu verstecken gibt es sich da auch nicht.
  [6.4, 43.2, 2.6], [2.2, 31.2, 0], [32.2, 36.4, 0], [56.4, 33.4, 6], [66.4, 34.6, 5.5], [8.6, 4.2, 3.2], [30.6, 13.2, 0], [38.4, 13.6, 0], [65.6, 14.8, 5.5],
  // Und eines im Labyrinth im Kleiderschrank, so weit von der Wand dahinter, dass niemand hindurchgreift.
  [fachMitte(1, 1).x, 3.88, 0],
  // Zwei in der Garage: im Raumschiff und auf dem obersten Regalbrett.
  ...[[47.2, 55.0, RAUMSCHIFF.boden], [49.4, 63.4, 5.4]].map(([x, z, y]) => { const p = ortIn({ x: x!, z: z! }); return [p.x, p.z, y!]; }),
  // Zwei im Bad: mitten in der Badewanne auf dem Schiff und in der Ecke hinter dem Klo.
  [SCHIFF.x, SCHIFF.z, SCHIFF.deck], [31, 62.4, 0],
  // Eines ganz hinten unter dem Bett.
  [BETTKASTEN.x, BETTKASTEN.z, 0],
  // Drei im Wildgarten: So steht dort fast jede Runde wenigstens eines, das zu ist.
  ...WILDKAESTEN.map(({ x, y, z }) => [x, z, y]),
  // Bei den Terrarien: im Aquarium in der Höhle und unter dem Futtertisch, und noch zwei unter Wasser, am Wrack und oben auf dem Riff.
  ...UNTERWASSERKISTEN.slice(0, 1).map(({ x, y, z }) => [x, z, y]), [41.9, 61.0, 0], ...UNTERWASSERKISTEN.slice(1).map(({ x, y, z }) => [x, z, y]),
].map(([x, z, y], nr) => ({ nr, x: x!, y: y!, z: z! }));

/** Zwischen Waschmaschine und Garagentreppe ist ein Spalt, schmaler als jede Figur: Wer von der Treppe hineintrat, klemmte zwischen beiden fest. Hier ist deshalb zu. */
const GARAGENSPALT: Flaeche = ((m): Flaeche => ({ id: 'garagentreppe-spalt', x: m.x, z: (m.z + m.t / 2 + GARAGENTOR.von) / 2, b: m.b, t: GARAGENTOR.von - m.z - m.t / 2, y: m.y, dicke: m.y, spitz: true }))(MOEBEL.find((m) => m.art === 'waschmaschine')!);
/** Alles, was die ganze Runde bleibt, wo es ist. Was beweglich ist, legt festmacher() dazu. */
export const FEST: readonly Flaeche[] = [
  BODEN, GARAGENBODEN, ...MAUERN, ...KARTONWAENDE, ...MOEBEL, ...BIOSPHAERE, ...HOCHPLATTEN, ...MASCHINENTEILE, ...RUMPF, ...RUTSCHENTEILE, ...TREPPE, GARAGENSPALT, ...AUSSENWAENDE, ...HINDERNISSE, ...FLIEGERTEILE, ...EIMERTEILE,
  { id: 'dachpult', x: DACHPULT.x, z: DACHPULT.z, b: DACHPULT.b, t: DACHPULT.t, y: DACHPULT.h, dicke: DACHPULT.h, spitz: true },
  // Über einem Mauseloch geht die Mauer weiter: Wer darin springt, stößt sich den Kopf.
  ...MAUSELOECHER.map((l, i): Flaeche => ({ id: `sturz-${i}`, ...laengs(l.achse, MAUER[l.achse], MAUER.dicke, [l.von, l.bis]), y: MAUER.hoehe, dicke: MAUER.hoehe - LOCHHOEHE })),
  SCHRANKSTURZ,
  ...WILDBOEDEN, ...WILDTEILE,
  BADBODEN, ...BADLOECHER.map((l, i): Flaeche => ({ id: `sturz-bad-${i}`, ...von(l.von, l.bis, BADTUER.bei, BAD.z0), y: MAUER.hoehe, dicke: MAUER.hoehe - BADLOCHHOEHE })), ...BADTEILE, AUSLASSROHR,
  GANGBODEN, ...GANGSTURZ, TERRARIENBODEN, SPACARIUMGLAS, ...BECKENKOERPER, AQUARIUMSTEG, ...DECKELWEG,
  ...KAESTEN.map((k): Flaeche => ({ id: `kasten-${k.nr}`, x: k.x, z: k.z, b: KASTENMASS.b, t: KASTENMASS.t, y: k.y + KASTENMASS.h, dicke: KASTENMASS.h })),
];
// ---------------------------------------------------------------- Dinge: verstecken, heben, wegwehen

/** `heben`: Die Hand nimmt es und muss es wieder abstellen. `wehen`: Es fliegt weg, danach hat sie kurz Pause. */
export interface Dingmass { weise: 'heben' | 'wehen'; b: number; t: number; h: number; rund: boolean; /** Steht auf Beinen: Man läuft darunter und kann darauf klettern. Alles andere schluckt einen einfach. */ beine: boolean }
export const DINGMASS: Record<DingArt, Dingmass> = {
  hocker: { weise: 'heben', b: 2.2, t: 2.2, h: 1.5, rund: false, beine: true },
  bank: { weise: 'heben', b: 3.0, t: 1.4, h: 1.4, rund: false, beine: true },
  /** Eines fürs Frühstück im Bett, mit Füßen. */
  tablett: { weise: 'heben', b: 3.6, t: 2.2, h: 1.5, rund: false, beine: true },
  karton: { weise: 'heben', b: 1.9, t: 1.9, h: 1.5, rund: false, beine: false },
  // Was in jedem Haus herumliegt: Ein Schuh ist für einen Menschen eine Höhle, eine umgedrehte Tasse eine Kuppel.
  schuh: { weise: 'heben', b: 3.6, t: 1.6, h: 1.6, rund: false, beine: false },
  stiefel: { weise: 'heben', b: 4.2, t: 1.9, h: 1.7, rund: false, beine: false },
  pantoffel: { weise: 'heben', b: 3.2, t: 1.6, h: 1.4, rund: false, beine: false },
  tasse: { weise: 'heben', b: 2.0, t: 2.0, h: 1.6, rund: true, beine: false },
  topf: { weise: 'heben', b: 2.8, t: 2.8, h: 1.7, rund: true, beine: false },
  kissen: { weise: 'heben', b: 3.0, t: 2.2, h: 1.4, rund: false, beine: false },
  tasche: { weise: 'heben', b: 3.4, t: 2.0, h: 2.0, rund: false, beine: false },
  korb: { weise: 'heben', b: 3.8, t: 2.8, h: 2.0, rund: false, beine: false },
  buch: { weise: 'heben', b: 2.8, t: 2.0, h: 1.5, rund: false, beine: false },
  busch: { weise: 'wehen', b: 2.1, t: 2.1, h: 1.6, rund: true, beine: false },
  papier: { weise: 'wehen', b: 2.0, t: 2.0, h: 1.4, rund: true, beine: false },
  zeitung: { weise: 'wehen', b: 2.3, t: 1.7, h: 1.4, rund: false, beine: false },
  socke: { weise: 'wehen', b: 3.2, t: 1.6, h: 1.4, rund: false, beine: false },
  muetze: { weise: 'wehen', b: 2.4, t: 2.4, h: 1.5, rund: true, beine: false },
  schachtel: { weise: 'wehen', b: 3.0, t: 2.0, h: 1.6, rund: false, beine: false },
  klorolle: { weise: 'wehen', b: 2.0, t: 1.9, h: 1.9, rund: false, beine: false },
  /** Das einzige Versteck im Garten. */
  strauch: { weise: 'wehen', b: 2.6, t: 2.6, h: 1.8, rund: true, beine: false },
  /** Briefe, gegeneinandergelehnt. Liegt erst da, wenn die Post kam (post.ts). */
  poststapel: { weise: 'wehen', b: 2.6, t: 1.9, h: 1.4, rund: false, beine: false },
};
/** So dick ist eine Platte auf Beinen. Darunter bleibt Platz für eine stehende Figur. */
export const PLATTE = 0.2;
export const BEIN = { radius: 0.12, einzug: 0.26 } as const;

export interface Ding extends Punkt { nr: number; art: DingArt }
const ding = (art: DingArt, x: number, z: number): Omit<Ding, 'nr'> => ({ art, x, z });
/** Wo die Dinge am Anfang stehen. Von jeder freien Stelle im Haus aus ist eines höchstens VERSTECKWEITE entfernt; das prüft jagd-arena.test.ts. */
export const DINGE: readonly Ding[] = [
  // Wohnzimmer
  ding('kissen', 10.3, 29.9), ding('pantoffel', 2.4, 26.8), ding('zeitung', 2.4, 36.2), ding('socke', 5.6, 41.0), ding('tasse', 17.3, 29.1), ding('tablett', 12.0, 38.6),
  ding('buch', 5.6, 33.0), ding('klorolle', 16.2, 33.0), ding('tasse', 14.8, 41.0), ding('papier', 20.6, 40.0), ding('hocker', 15.8, 38.4), ding('busch', 22.6, 28.4),
  ding('tasse', 32.0, 30.6), ding('zeitung', 28.4, 25.6), ding('pantoffel', 31.0, 40.4), ding('schuh', 14.0, 28.9), ding('muetze', 30.7, 43.4), ding('karton', 2.6, 44.5),
  // Küche
  ding('tasse', 37.6, 30.6), ding('zeitung', 40.2, 39.4), ding('schachtel', 43.6, 26.0), ding('topf', 37.6, 35.0), ding('karton', 49.3, 43.45), ding('busch', 46.6, 35.4),
  ding('kissen', 49.6, 30.4), ding('bank', 55.6, 33.5), ding('papier', 55.2, 39.0), ding('schachtel', 51.0, 26.4), ding('hocker', 61.4, 32.9), ding('topf', 61.7, 43.4), ding('tasse', 60.9, 37.0),
  ding('klorolle', 56.6, 43.6), ding('tasche', 61.8, 27.3), ding('papier', 42.6, 32.6),
  // Schlafzimmer
  ding('schuh', 20.4, 9.6), ding('pantoffel', 13.9, 5.6), ding('pantoffel', 4.2, 15.6), ding('buch', 22.8, 12.55), ding('socke', 16.75, 11), ding('korb', 20.8, 17.1),
  ding('socke', 24.8, 15.7), ding('tasse', 25.6, 8.6), ding('hocker', 28.6, 9.6), ding('pantoffel', 28.7, 2.0), ding('kissen', 27.6, 20.2), ding('zeitung', 31.0, 16.4), ding('papier', 18.25, 20.6),
  // Flur: Hier ziehen sie die Schuhe aus.
  ding('stiefel', 37.2, 6.4), ding('schuh', 42.6, 6.8), ding('bank', 43.0, 12.8), ding('busch', 37.0, 17.6), ding('zeitung', 41.0, 20.8), ding('schuh', 48.6, 15.6),
  ding('pantoffel', 53.6, 9.6), ding('stiefel', 54.4, 5.6), ding('karton', 53.2, 18.4), ding('schuh', 61.6, 4.4), ding('tasche', 60.0, 8.4), ding('muetze', 58.4, 11.4), ding('pantoffel', 59.6, 20.4),
  ding('socke', 65.4, 2.7), ding('schuh', 46.6, 20.4),
  // Garten: neben den Wegen von den Ausgängen zu den Toren, so dass von jedem aus einer in der Nähe ist. Zwei stehen zwischen den Bahnen der Autostrecke.
  ding('strauch', -10.4, 18.2), ding('strauch', -7.4, 12.8), ding('strauch', -12.9, 12.4), ding('strauch', -13.4, 41), ding('strauch', -2.6, 45.0),
  ding('strauch', 4.8, -11.2), ding('strauch', 11.2, -4.8), ding('strauch', 47.2, -2.3), ding('strauch', 11.1, -12.2), ding('strauch', -8.6, -6.4), ding('strauch', 54, -10.1), ding('strauch', 57.2, -10.1), ding('strauch', 72.2, -6.8),
  ding('strauch', 77.7, 2.2), ding('strauch', 73.9, 3.6), ding('strauch', 77.4, -12.2), ding('strauch', 81.3, -12.3), ding('strauch', 81.4, -2.7),
  // Garage, in ihrem Bauplan gemessen.
  ...([['karton', 37.4, 50.2], ['tasche', 42.2, 61.2], ['stiefel', 59.6, 59.2], ['korb', 49.2, 50.8], ['schachtel', 42, 56.4], ['papier', 58.0, 53.5]] as const).map(([art, x, z]) => { const p = ortIn({ x, z }); return ding(art, p.x, p.z); }),
  // Bad: der Wäschekorb, eine Rolle Papier neben dem Klo, und was einer liegen lässt, der gleich in die Wanne steigt.
  ding('korb', 11.2, 50.4), ding('klorolle', 30.6, 60.1), ding('tasche', 30.1, 56.1), ding('pantoffel', 24.4, 56.2), ding('socke', 22.8, 50.2), ding('tasse', 9.6, 54.3),
  // Auf der Fußmatte vor der Haustür: Beide fehlen noch, bis der Briefschlitz klappert.
  ...POSTPLAETZE.map(({ x, z }) => ding('poststapel', x, z)),
  // Terrarien. Neues kommt ans Ende: An den Nummern hängt anderes.
  // Das meiste ist unter den großen Tisch geraten.
  ding('karton', 61.8, 50.4), ding('korb', 43, 53.4), ding('tasche', 49.6, 49.8), ding('muetze', 43, 62.6), ding('tasse', 37.6, 57.6), ding('klorolle', 52.8, 54.9), ding('tasse', 37.8, 49.2), ding('busch', 42, 49.6),
  // Die Spielecke im Schlafzimmer, und die Ecke der Küche, in der früher der Vorratsschrank stand.
  ding('kissen', 8.2, 16.2), ding('schachtel', 12.4, 13.9), ding('tasse', 14.6, 19.8), ding('korb', 38.8, 43.8),
  // Und in der Garage neben dem Pult.
  ding('socke', 81.9, 31.8),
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

/** Der geparkte Flitzer: niedrig genug, um hinaufzuspringen. */
export const flitzerFlaeche = ({ x, y, z }: Punkt3): Flaeche => ({ id: 'flitzer', x, z, b: 2 * FLITZER.radius, t: 2 * FLITZER.radius, y: y + FLITZER.hoehe, dicke: FLITZER.hoehe, rund: true });
/** Das Terrarium von oben. */
const GLASGRUND: Rechteck = von(GLASHAUS.x0, GLASHAUS.x1, GLASHAUS.z0, GLASHAUS.z1), BECKENGRUND: Rechteck = von(AQUARIUM.x0, AQUARIUM.x1, AQUARIUM.z0, AQUARIUM.z1);
/** Da passt er nicht hinein, und da soll ihn auch niemand hineinwerfen: Mauselöcher, Kleiderschrank, Schuhkarton, Aquarium, oben ins Terrarium. So hoch, dass er nirgends darauf liegen bleibt; nur auf dem Bett, unter das er auch nicht passt, darf er landen. */
const FLITZERSPERREN: readonly Flaeche[] = [
  ...MAUSELOECHER.map((m) => laengs(m.achse, MAUER[m.achse], MAUER.dicke, [m.von, m.bis])),
  von(SCHRANK.x0, SCHRANK.x1, SCHRANK.z0, SCHRANK.z1), BECKENGRUND, von(KARTON.x0 - P, KARTON.x1 + P, KARTON.z0 - P, KARTON.z1 + P),
].map((r, i): Flaeche => ({ id: `flitzersperre-${i}`, y: 99, dicke: 99, ...r })).concat({ id: 'flitzersperre-glas', ...GLASGRUND, y: 99, dicke: 99 - MOMOTISCH.hoehe }, { id: 'flitzersperre-bett', y: BETT.oben, dicke: BETT.oben, ...von(BETT.x0, BETT.x1, BETT.z0, BETT.z1) });
/** Die Wand mit der Haustür, und dieselbe mit dem Loch unten darin, durch das er fährt, solange die Katzenklappe offen ist. */
const VORDERWAND = AUSSENWAENDE[0]!, VORDERWAND_OFFEN = mitTuerloch(VORDERWAND);
/**
 * Woran der Flitzer stößt: an allem, was `fest` ist, dazu an Schuhen und Kartons, in die ein Mensch einfach hineinschlüpft. Nur worin er bei `ort` schon steckt, weil es eben auf ihm landete, da
 * fährt er heraus; `null`: ohne Ausnahme. Genauso kommt er noch aus der Haustür, wenn das Alien die Klappe zumacht, während er darin steht.
 */
export const flitzerKoerper = (fest: readonly Flaeche[], dinge: readonly DingStand[], ort: Punkt | null): readonly Flaeche[] => [
  ...fest.filter((f) => f.id !== 'flitzer' && f !== VORDERWAND), ...FLITZERSPERREN, ...(fest.includes(SCHWELLE) || (ort && imTuerloch(ort)) ? VORDERWAND_OFFEN : [VORDERWAND]),
  ...dinge.filter((d) => d.lage === 'steht' && !DINGMASS[DINGE[d.nr]!.art].beine).map((d) => dingFlaeche(d.nr, d)).filter((f) => !ort || !liegtUeber(f, ort.x, ort.z)),
];

/**
 * Woran man gerade stößt: das Feste, das Aufziehauto, der geparkte Flitzer, die große Klappe vom Terrarium, solange sie zu ist, und die Dinge auf Beinen, die stehen. Dazu die Schwelle der offenen
 * Katzenklappe, an der niemand stößt, aber die der Flitzer kennen muss. Was in der Hand hängt, fliegt oder
 * in Trümmern liegt, stößt niemanden, und in Schuhe und Kartons schlüpft man hinein.
 *
 * Liefert dieselbe Liste, solange sich nichts bewegt hat: Sie wird in jedem Takt und vom Gerät je Bild gebraucht. Jede Runde und jedes
 * Gerät macht sich seinen eigenen Rechner, sonst rührten zwei Runden in derselben Liste.
 */
export function festmacher(): (stand: Hausstand) => readonly Flaeche[] {
  let da: string | null = null, liste: readonly Flaeche[] = FEST;
  return ({ dinge, streiche, flitzer, pflanze, terrarium, eimer, durchgaenge }) => {
    const stehend = dinge.filter((d) => d.lage === 'steht' && (DINGMASS[DINGE[d.nr]!.art].beine || istDeckel(d))), auto = [...autoFlaeche(streiche), ...(flitzer?.lage === 'steht' ? [flitzerFlaeche(flitzer)] : []), ...(pflanze?.stufe === 'gewachsen' ? [rankeFlaeche()] : []), ...klappenFlaeche(terrarium), ...eimerFlaeche(eimer),
      ...(durchgaenge?.[HAUSTUERKLAPPE]?.zustand === 'offen' ? [SCHWELLE] : [])];
    const jetzt = `${auto.map((f) => `${f.x}:${f.y}:${f.z}`).join()} ${stehend.map((d) => `${d.nr}:${d.x}:${d.z}`).join(' ')}`;
    if (jetzt === da) return liste;
    da = jetzt;
    return liste = [...FEST, ...auto, ...stehend.flatMap((d) => [dingFlaeche(d.nr, d), ...dingBeine(d.nr, d)])];
  };
}

/**
 * Groß und schwer genug, um ein Loch im Boden zu verschließen: alles, was die Hand heben muss, statt es wegzuwehen (Bücher, Kartons, Schuhe, Töpfe, Körbe). Was auf Beinen steht,
 * nicht, denn darunter kommt man ja hindurch.
 */
export const machtDicht = (nr: number): boolean => { const m = DINGMASS[DINGE[nr]!.art]; return m.weise === 'heben' && !m.beine; };
/** Liegt es genau auf einem Loch? Dann ist es sein Deckel und kein Versteck mehr: Es liegt flach auf und ist so fest wie ein Möbel. */
const istDeckel = (d: DingStand): boolean => d.lage === 'steht' && machtDicht(d.nr) && lochBei(d.x, d.z, 0.05) !== null;
/** Womit dieses Loch zu ist. `loch` zählt wie in LOECHER und damit auch wie die ersten Durchgänge. */
export const deckelAuf = (loch: number, dinge: readonly DingStand[]): DingStand | null => { const l = LOECHER[loch]!; return dinge.find((d) => istDeckel(d) && Math.abs(d.x - l.x) < 0.05 && Math.abs(d.z - l.z) < 0.05) ?? null; };

/** Das Ding, das jemanden verbirgt, der hier mit den Füßen auf y steht; null = ungeschützt. */
export const versteckBei = (x: number, y: number, z: number, dinge: readonly DingStand[]): DingStand | null =>
  (y > 0.5 ? null : dinge.find((d) => d.lage === 'steht' && liegtUeber(dingFlaeche(d.nr, d), x, z) && !istDeckel(d)) ?? null);
/** Unter einem Ding, in einem Mauseloch oder unter dem Boden: Die Hand greift dort nicht, und das Alien sieht ihn nicht. */
export const istVerdeckt = (x: number, y: number, z: number, dinge: readonly DingStand[]): boolean => untenDrin(y) || inMauer(x, z) || imSchaum({ x, y, z }) || versteckBei(x, y, z, dinge) !== null;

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

/** Hier fährt das Auto entlang: Darauf stellt das Alien nichts ab. */
const AUTOSTRECKE: Rechteck = von(MASCHINEN.auto.x - 0.7, MASCHINEN.auto.x + 0.7, 0, STREICHE[0]!.z + 0.4);
/** Berühren sich zwei Grundrisse, wenn dazwischen `luft` frei bleiben soll? Rundes zählt hier als sein Viereck, das ist nie zu knapp. */
const zuNah = (a: Rechteck, b: Rechteck, luft: number): boolean => Math.abs(a.x - b.x) < (a.b + b.b) / 2 + luft && Math.abs(a.z - b.z) < (a.t + b.t) / 2 + luft;
export const aufAutostrecke = ({ x, z }: Punkt, rand: number): boolean => zuNah({ x, z, b: 0, t: 0 }, AUTOSTRECKE, rand);
/** Was im Garten wächst, bleibt im Garten, alles andere im Haus. Im Bach und vor einem Tor steht nichts. */
const beete = (f: Rechteck, luft: number): boolean => f.x - f.b / 2 > GRUND.x0 + luft && f.x + f.b / 2 < GRUND.x1 - luft && f.z - f.t / 2 > GRUND.z0 + luft && f.z + f.t / 2 < GRUND.z1 - luft
  && !zuNah(f, von(UMRISS.x0, UMRISS.x1, UMRISS.z0, UMRISS.z1), luft) && !BAECHE.some((b) => zuNah(f, b, 0)) && !GARTENTORE.some((t) => zuNah(f, { ...tormitte(t), b: 0, t: 0 }, 1.4))
  // Auf der Autostrecke auch nicht: An einem Strauch bleibt der Flitzer hängen.
  && zurFahrlinie(f) > f.b / 2 + FAHRBREIT;
const imZimmer = (f: Rechteck, luft: number): boolean => [INNEN, GARAGE, BAD, TERRARIENRAUM].some((r) => f.x - f.b / 2 >= r.x0 + luft && f.x + f.b / 2 <= r.x1 - luft && f.z - f.t / 2 >= r.z0 + luft && f.z + f.t / 2 <= r.z1 - luft);
/** Eine Figur passt gerade noch vorbei. */
const GASSE = 2 * MENSCH.radius + 0.1;
/** So weit bleibt jedes Ende eines Durchgangs frei. */
const VORPLATZ = 0.9;
/** Und so weit der Platz einer Waffe: Sie soll nur nicht unter etwas verschwinden. */
const WAFFENRAND = 0.5;

/**
 * Passt dieses Ding hierher? Nicht auf Festes, nicht in den Schuhkarton, nicht auf ein anderes Ding, nicht vor einen Durchgang, und nicht so dicht an eine Wand, dass
 * jemand in den Spalt fällt. Neben Büschen und Kartons braucht es keinen: An ihnen stößt niemand, und sonst landete ein Tisch viele Meter
 * von der Hand entfernt. `leute`: Über ihnen darf es nicht stehen; warum, steht bei stelleAb. `aufLoch`: Es soll genau dieses Loch im Boden verschließen; dann stört nur, was sonst noch im Weg ist.
 */
export function dingPasst(nr: number, ort: Punkt, dinge: readonly DingStand[], leute: readonly Punkt[] = [], aufLoch = false): boolean {
  const m = DINGMASS[DINGE[nr]!.art], f = dingFlaeche(nr, ort), luft = m.beine ? GASSE : 0.05;
  if (!(drinnen(DINGE[nr]!) ? imZimmer : beete)(f, luft)) return false;
  if (zuNah(f, von(KARTON.x0, KARTON.x1, KARTON.z0, KARTON.z1), luft) || zuNah(f, BECKENGRUND, luft)) return false;
  if (FEST.some((k) => !BOEDEN.has(k) && unterkante(k) < m.h && zuNah(f, k, luft)) || zuNah(f, AUTOSTRECKE, 0)) return false;
  if (dinge.some((d) => d.nr !== nr && (d.lage === 'steht' || d.lage === 'fliegt' || d.lage === 'fehlt') && zuNah(f, dingFlaeche(d.nr, d), m.beine && DINGMASS[DINGE[d.nr]!.art].beine ? GASSE : 0.1))) return false;
  if (WAFFENLAGEN.some((e) => zuNah(f, e, WAFFENRAND))) return false;
  if (FREIHALTEN.some((e) => !(aufLoch && Math.hypot(e.x - ort.x, e.z - ort.z) < EPS) && zuNah(f, { x: e.x, z: e.z, b: 0, t: 0 }, aufLoch ? 0 : VORPLATZ))) return false;
  return !leute.some((p) => zuNah(f, { x: p.x, z: p.z, b: 2 * MENSCH.radius, t: 2 * MENSCH.radius }, 0));
}
/** Die nächste Stelle um `ort`, an der es stehen kann, nie hinter einer Mauer; null, wenn im Umkreis von 32 m keine ist. */
export function platzFuerDing(nr: number, ort: Punkt, dinge: readonly DingStand[], leute: readonly Punkt[] = []): Punkt | null {
  for (let weit = 0; weit <= 32; weit += 0.5) {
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
export const SCHNEE: readonly Fleck[] = [{ x: 40.4, z: 30.9, rx: 5.4, rz: 3.4 }, { x: 30.0, z: 5.8, rx: 3.5, rz: 4.3 }];
/** Umgekippt: Wer hineintritt, hat danach bunte Schuhe. `farbe` ab 1, 0 heißt sauber. */
export interface Lache extends Fleck { farbe: number }
export const LACHEN: readonly Lache[] = [
  { x: 52.0, z: 13.2, rx: 1.9, rz: 1.4, farbe: 1 },
  { x: 42.0, z: 17.0, rx: 1.8, rz: 1.3, farbe: 2 },
  // Mehl aus einer umgekippten Tüte.
  { x: 57.6, z: 36.2, rx: 1.9, rz: 1.3, farbe: 3 },
];

// ---------------------------------------------------------------- Durchgänge

/** Liegt die Stelle im Grundriss? */
export const liegtUeber = (f: Flaeche, x: number, z: number): boolean => (f.rund
  ? Math.hypot(x - f.x, z - f.z) <= f.b / 2 + EPS
  : Math.abs(x - f.x) <= f.b / 2 + EPS && Math.abs(z - f.z) <= f.t / 2 + EPS);
const AUS_KARTON: ReadonlySet<DurchgangArt> = new Set<KartonwegArt | LeiterArt>(['bodenloch', 'wandloch', 'seil', 'startloch', 'leiter']);
/** Führen von einem Ort im Haus zum anderen. */
const NACH_INNEN: ReadonlySet<DurchgangArt> = new Set<DurchgangArt>(['brett', 'rohrloch', 'bretterloch', 'rutsche', 'schiffsluke', 'steigrohr', 'farbrohr', 'kippfenster']);
const durchgang = (art: DurchgangArt, a: Punkt3, b: Punkt3): Omit<Durchgang, 'nr'> => {
  const karton = AUS_KARTON.has(art);
  return { art, a, b, hinaus: !NACH_INNEN.has(art) && !karton, karton, unten: art === 'brett' || art === 'rohrloch' || art === 'luke' || art === 'bodenloch' || art === 'grabung' || art === 'toilette' };
};
/** Die Wege aus dem Schuhkarton beginnen oben auf dem, was davor steht. */
const obenAuf = (p: Punkt): Punkt3 => ({ ...p, y: KARTONSACHEN.find((m) => liegtUeber(m, p.x, p.z))!.y });
/** Durch die Pappe oder darüber: `quer` ist die Achse, auf der es hinausgeht, `seite` die Richtung. */
const ausKarton = (art: 'wandloch' | 'seil' | 'startloch', quer: 'x' | 'z', seite: -1 | 1, laengs: number): Omit<Durchgang, 'nr'> => {
  const wand = seite < 0 ? KARTON[`${quer}0`] : KARTON[`${quer}1`], ort = (q: number): Punkt => (quer === 'x' ? { x: q, z: laengs } : { x: laengs, z: q }), innen = ort(wand - seite * 0.55);
  return durchgang(art, art === 'startloch' ? { ...innen, y: 0 } : obenAuf(innen), { ...ort(wand + seite * (PAPPE.dicke + 0.6)), y: 0 });
};
/** Hier kommt man aus der Kellerluke wieder ans Licht. Daneben steht man dann. */
export const LUKENSCHACHT: Punkt = { x: INNEN.x0 - 2.6, z: 19.0 };
/** Und hier aus dem gegrabenen Gang, gleich hinter der Außenwand. */
export const GRABLOCH: Punkt = { x: GRABSTELLE.x, z: INNEN.z0 - AUSSENWAND - 0.75 };
/** Und hier das Loch hinter dem Vorratsschrank. */
const BRETTERLOCH = 43.9;
/** So weit rechts sitzt das Rohr in der Wand unter dem Rolltor. */
const ABFLUSS = ortIn({ x: 0, z: 50.85 }).x;
export const DURCHGAENGE: readonly Durchgang[] = [
  // Die Löcher zu den Tunneln: hinunter, und an einer anderen Stelle wieder hinauf.
  ...LOECHER.map(({ x, z }) => durchgang('brett', { x, y: 0, z }, { x, y: -TIEFE, z })),
  // Aus dem Haus: in jedem Zimmer mit einer Wand zum Garten einer oder zwei, so weit auseinander, dass das Alien nie zwei zugleich im Licht hat. Aus der Küche geht es nur durch die Garage hinaus. In der Haustür ist eine Katzenklappe.
  durchgang('klappe', { x: 50.0, y: 0, z: INNEN.z0 + 0.4 }, { x: 50.0, y: 0, z: INNEN.z0 - 2 }),
  // Über der Kommode im Flur: Dort muss man erst hinauf.
  durchgang('fenster', { x: INNEN.x1 - 0.5, y: 5.5, z: FENSTER.z }, { x: INNEN.x1 + 2.2, y: 0, z: FENSTER.z }),
  durchgang('luke', { x: 2.4, y: 0, z: 19.0 }, { x: LUKENSCHACHT.x - 1.3, y: 0, z: LUKENSCHACHT.z }),
  durchgang('gitter', { x: INNEN.x0 + 0.4, y: 0, z: 29.4 }, { x: INNEN.x0 - 2, y: 0, z: 29.4 }),
  // Zwischen Bett und Schrank ist die Wand schon einmal durchgebrochen; das Loch liegt voller Trümmer.
  durchgang('mauerloch', { x: 14, y: 0, z: INNEN.z0 + 0.4 }, { x: 14, y: 0, z: INNEN.z0 - 2 }),
  // Hoch über dem Flur. Hinauf geht es nur am Seil.
  durchgang('oberlicht', { x: 61.9, y: 0, z: INNEN.z0 + 0.4 }, { x: 61.9, y: 0, z: INNEN.z0 - 2 }),
  // In der Garage unter dem Rolltor, zwischen Waschmaschine und Werkbank: Das Rohr kommt am Bach heraus.
  durchgang('abfluss', { x: ABFLUSS, y: 0, z: GARAGE.z0 + 0.4 }, { x: ABFLUSS, y: 0, z: GARAGE.z0 - 1.5 }),
  // Unten im Tunnel, wo er aufhört. Heraus kommt man in einem Erdloch direkt an der Außenwand.
  durchgang('grabung', { ...GRABSTELLE, y: -TIEFE }, { x: GRABLOCH.x, y: 0, z: GRABLOCH.z - 1.2 }),
  // Aus dem Schuhkarton: Je Runde gilt einer davon, welcher, würfelt karton.ts.
  // Über jedem Loch im Boden steht eine Papprolle: Hinein geht es nur von oben.
  ...KARTONLOECHER.map(({ x, z }) => durchgang('bodenloch', obenAuf({ x, z }), { x, y: -TIEFE, z })),
  ausKarton('wandloch', 'x', 1, 34.55), ausKarton('wandloch', 'z', 1, 24.1), ausKarton('seil', 'z', 1, 25.9),
  // Die Leiter steht immer da, vom Boden aus, in der einen Lücke, über die beim Springen niemand muss.
  durchgang('leiter', { x: KARTON.x0 + 0.55, y: 0, z: 36.0 }, { x: KARTON.x0 - PAPPE.dicke - 0.6, y: 0, z: 36.0 }),
  // In die Rohre in den Wänden. Hinein und heraus läuft man, darum steht davon nichts in tun.ts.
  ...ROHRLOECHER.map((l) => durchgang('rohrloch', { ...rohrDavor(l), y: 0 }, { ...rohrDrin(l), y: ROHREBENE })),
  // In die Garage: unten in der Wand hinter dem Vorratsschrank durch ein Loch, das mit Brettern vernagelt ist, und oben vom Schrank über die Rutsche. Sie führt nur hinunter.
  durchgang('bretterloch', { x: INNEN.x1 - 0.4, y: 0, z: BRETTERLOCH }, { x: GARAGE.x0 + 0.6, y: 0, z: BRETTERLOCH }),
  durchgang('rutsche', { x: INNEN.x1 - 0.7, y: VORRATSSCHRANK.hoehe, z: RUTSCHE.z }, ortIn({ x: 45.3, y: 0, z: 53.7 })),
  // Von unten ins Raumschiff. Dass sie da ist, sagt niemand: Ein Spalt voller Licht verrät sie dem, der darunter hindurchläuft.
  durchgang('schiffsluke', { ...RAUMSCHIFF.luke, y: 0 }, { ...RAUMSCHIFF.daneben, y: RAUMSCHIFF.boden }),
  // Im Bad ins Klo, mit dem Strudel hinunter und im Garten aus einem Rohr wieder heraus.
  durchgang('toilette', KLOSTAND, AUSLASS.davor),
  // Der Käfig mit der Hakenkanone: Aufgeschlossen wird er wie ein Ausgang, aber dahinter geht es nach oben und nicht nach draußen (flieger.ts). Und das Rohr in der Ecke gegenüber.
  durchgang('flieger', KANONENPLATZ, KANONENPLATZ), durchgang('steigrohr', STEIGROHR.unten, STEIGROHR.oben),
  // Unten in der Pappe, in der Lücke zwischen Schachtelstapel und Papprolle: Da laufen beim Anpfiff alle hinaus.
  ausKarton('startloch', 'z', 1, 27.3),
  // In der Garage zweigt das Rohr in der Wand nach oben ab, auf das Brett mit dem Farbeimer.
  durchgang('farbrohr', EIMERROHR.innen, EIMERROHR.oben),
  // Durch das gekippte Fenster im Bad: innen auf dem Brett, außen oben auf dem Spalier.
  durchgang('kippfenster', { x: KIPPFENSTER.x, y: KIPPFENSTER.sims, z: KIPPFENSTER.innen - 0.4 }, { x: SPALIER.x, y: SPALIER.oben, z: SPALIER.z + SPALIER.tief / 2 }),
  // Aus dem Wildgarten gleich ganz hinaus: durch die Wipfel nach Westen, mit dem Mäher durch die Hecke und im Boot durch den Damm.
  durchgang('eichhorn', WILDFLUCHTEN.eichhorn.davor, { x: WILDGARTEN.x0 - 4, y: 9, z: 72 }), durchgang('maeher', WILDFLUCHTEN.maeher.davor, { x: SCHNEISE.x, y: MAEHER.h, z: WILDGARTEN.z1 + 9 }),
  durchgang('papierboot', WILDFLUCHTEN.papierboot.davor, { x: FLUSSBOGEN.x, y: 0.4, z: WILDGARTEN.z1 + 9 }),
  // Hoch oben im großen Aquarium durch den Filter, auch gleich ganz hinaus. Die Füße sind tiefer als die Klappe: Man schwimmt mit der Brust voran hinein.
  durchgang('filter', { x: FILTERKLAPPE.x, y: FILTERKLAPPE.y - TAUCHEN.mitte, z: FILTERKLAPPE.z - 0.4 }, { x: FILTERKLAPPE.x, y: FILTERKLAPPE.y - TAUCHEN.mitte, z: FILTERKLAPPE.z + 3 }),
  // Auf dem Tisch des kleinen Planeten durch die Scheibe, mitten in ihn hinein.
  // Er endet dicht vor dem Ring und nicht dahinter: Für jeden, der auch nur mit einer Schulter im Glas ist, macht die Kamera die Scheibe durchsichtig, und mit ihr verschwände das Wurmloch.
  // Der ganze Körper muss davor Platz haben, sonst schiebt ihn die Scheibe nach dem Sprung wieder zurück.
  durchgang('wurmloch', WURMLOCHRING.davor, { x: WURMLOCHRING.x, y: WURMLOCHRING.y - 0.5, z: WURMLOCHRING.z - 0.26 }),
].map((d, nr) => ({ ...d, nr }));
/** Die Wege, zu denen man hinaufspringen muss. Einer davon gilt. */
export const KARTONWEGE: readonly Durchgang[] = DURCHGAENGE.filter((d) => d.karton && d.art !== 'leiter' && d.art !== 'startloch');
/** Das Loch auf Bodenhöhe, durch das man beim Anpfiff einfach hinausläuft (karton.ts). */
export const STARTLOCH: Durchgang = DURCHGAENGE.find((d) => d.art === 'startloch')!;
/** Damit kommt jeder hinaus, nur langsam. */
export const LEITER: Durchgang = DURCHGAENGE.find((d) => d.art === 'leiter')!;
/** Der Durchgang zu einer Öffnung in ROHRLOECHER. */
export const ROHRGAENGE: readonly Durchgang[] = DURCHGAENGE.filter((d) => d.art === 'rohrloch');
/** Womit man ihn aufbekommt: Die Katzenklappe ist festgeschraubt, das Fenster klemmt, an der Luke hängt eine Kette, und das Rohr ist verstopft. */
export const WERKZEUG_FUER: Readonly<Record<AusgangArt, WerkzeugArt>> = {
  klappe: 'schraubenzieher', fenster: 'brechstange', luke: 'bolzenschneider', gitter: 'saege', mauerloch: 'spitzhacke', oberlicht: 'greifhaken', abfluss: 'poempel', grabung: 'schaufel', toilette: 'klobuerste',
  eichhorn: WILDFLUCHTEN.eichhorn.werkzeug, maeher: WILDFLUCHTEN.maeher.werkzeug, papierboot: WILDFLUCHTEN.papierboot.werkzeug, filter: 'kiesel', wurmloch: 'sternring',
};
/** Womit das Alien ihn wieder zumacht. Für einen Ausgang, der hier fehlt, gibt es nichts: Der bleibt offen. */
export const WAFFE_FUER: Readonly<Partial<Record<DurchgangArt, WaffenArt>>> = {
  klappe: 'magnet', fenster: 'frost', luke: 'nagler', gitter: 'schweiss', mauerloch: 'schaum', oberlicht: 'netz', abfluss: 'pfropfen', grabung: 'schwerkraft', toilette: 'harpune', flieger: 'kaugummi', eichhorn: 'harz', maeher: 'dornen', papierboot: 'biber', filter: 'algen', wurmloch: 'faden',
};
/**
 * Hier liegt sie, wenn ihr Ausgang aufgeht: am anderen Ende des Hauses, so weit weg, wie es darin geht, und nie zwei an derselben Stelle. Das Alien soll einmal quer
 * hindurchmüssen und noch einmal zurück. Dass es stimmt, rechnet jagd-waffen.test.ts nach.
 */
export const WAFFENPLAETZE: Readonly<Record<WaffenArt, Punkt>> = {
  magnet: { x: 17.0, z: 51.5 }, frost: { x: 6.0, z: 38.8 }, nagler: ortIn({ x: 57.0, z: 62.5 }), schweiss: { x: 83.5, z: 44.4 },
  schaum: { x: 78.1, z: 46.9 }, netz: { x: 2.0, z: 41.5 }, pfropfen: { x: 3.5, z: 28.5 }, schwerkraft: { x: 19.5, z: 55.5 },
  harpune: { x: 57.2, z: 7.4 }, kaugummi: { x: 3.5, z: 34.0 },
  // Die drei für den Wildgarten liegen oben im Flur.
  harz: { x: 52.0, z: 7.5 }, dornen: { x: 50.5, z: 3.0 }, biber: { x: 61.0, z: 11.5 }, algen: { x: 7.5, z: 13 }, faden: { x: 13.5, z: 3 },
};
/** Hier kann ein Werkzeug liegen: in Ecken, neben Möbeln und hinter dem Haus, in jedem Zimmer an vier Stellen, eine davon oben, und in Garage, Bad und bei den Terrarien an je zweien. Welches wo, würfelt erkunden.ts. */
export const ABLAGEN: readonly Punkt3[] = [
  // Wohnzimmer
  [32.9, 42.8], [1.2, 24.4], [16.2, 45.4], [9.4, 26.2, 3.2],
  // Küche
  [35.6, 45.0], [54.6, 44.4], [64.3, 33.7, 5.5], [35.8, 25.0],
  // Schlafzimmer
  [1.2, 21.6], [32.4, 21.6], [21.4, 0.6], [2.6, 13.6, 3.4],
  // Flur
  [35.6, 1.4], [35.8, 21.4], [56.6, 1.9, 3.4], [62.4, 21.4],
  // Garage: auf der Werkbank und in der Ecke hinter der Rutsche
  ...[[63.0, 57.6, 3.2], [36.8, 48.0, 0]].map(([x, z, y]) => { const p = ortIn({ x: x!, z: z! }); return [p.x, p.z, y!]; }),
  // Bad: vorn auf dem Waschtisch und zwischen der Wand vom Heizraum und dem Klo
  [7.05, 51.3, 4], [31.4, 58.2],
  ...WILDABLAGEN.map(({ x, y, z }) => [x, z, y]),
  // Terrarien: auf dem Futtertisch und in der Ecke daneben
  [43.9, 59.85, FUTTERTISCH.hoehe], [36.7, 63.3],
].map(([x, z, y]) => ({ x: x!, y: y ?? 0, z: z! }));
const WAFFENLAGEN: readonly Rechteck[] = Object.values(WAFFENPLAETZE).map((p) => ({ ...p, b: 0, t: 0 }));
/** Hier stellt das Alien nichts hin: vor jedem Durchgang, wo ein Werkzeug liegen kann, vor den Mauselöchern, vor beiden Enden und der Luke vom Spinnentunnel und dort, wo es auf die Tische der Terrarien hinaufgeht. Wo eine Waffe liegen kann, hält dingPasst selbst frei. */
const FREIHALTEN: readonly Punkt[] = [
  ...ABLAGEN,
  ortIn<Punkt>({ x: DACHPULT_MASS.x, z: DACHPULT_MASS.z - DACHPULT_MASS.t }),
  // Hier kommt die Ranke herunter, und hier landet der Umschlag mit dem Werkzeug.
  { x: RANKE.x + 0.5, z: RANKE.z }, FUNDPLATZ,
  ...DURCHGAENGE.flatMap((d) => [d.a, d.b]), stadtDavor,
  ...MAUSELOECHER.flatMap((l) => [-0.8, 0.8].map((quer) => (l.achse === 'x' ? { x: MAUER.x + quer, z: (l.von + l.bis) / 2 } : { x: (l.von + l.bis) / 2, z: MAUER.z + quer }))),
  ...BADLOECHER.flatMap((l) => [BADTUER.bei - 0.3, BAD.z0 + 0.3].map((z) => ({ x: (l.von + l.bis) / 2, z }))),
  ...[VERBINDUNG.x0 - 0.6, VERBINDUNG.x1 + 1].map((x) => ({ x, z: (VERBINDUNG.z0 + VERBINDUNG.z1) / 2 })), { x: (TUNNELLUKE.von + TUNNELLUKE.bis) / 2, z: HEIZRAUM.z1 - 0.8 },
  // Der Fuß von beiden Wegen auf die Tische.
  { x: 57.8, z: 55.4 }, { x: 60.6, z: 56.2 },
];
/** Durch diese geht man hinaus. Der Weg durch die Luft (FLIEGERWEG) gehört nicht dazu: Er braucht kein Werkzeug, und durch seinen Käfig kommt niemand in den Garten. */
export const AUSGAENGE: readonly Durchgang[] = DURCHGAENGE.filter((d) => d.hinaus && d.art !== 'flieger');
/** Die Katzenklappe in der Haustür: Durch sie passt auch der Flitzer (autostrecke.ts). */
export const HAUSTUERKLAPPE: number = AUSGAENGE.find((d) => d.art === 'klappe')!.nr;
/** Die drei aus dem Wildgarten und der Filter: Wer am anderen Ende ankommt, ist frei, ein Gartentor braucht er nicht. */
export const WILDWEGE: readonly Durchgang[] = AUSGAENGE.filter((d) => d.art in WILDFLUCHTEN || d.art === 'filter');
/** Auch hier ist man gleich frei. Gelost wird es nicht: Es geht immer und hat seine eigene Farbe (wurmloch.ts). */
export const WURMLOCH: Durchgang = AUSGAENGE.find((d) => d.art === 'wurmloch')!;
export const istWildweg = (nr: number): boolean => nr === WURMLOCH.nr || WILDWEGE.some((d) => d.nr === nr);
/** Vom Bad in den Wildgarten. */
export const FENSTERSPALT: Durchgang = DURCHGAENGE.find((d) => d.art === 'kippfenster')!;
export const FLIEGERWEG: Durchgang = DURCHGAENGE.find((d) => d.art === 'flieger')!;
export const STEIGWEG: Durchgang = DURCHGAENGE.find((d) => d.art === 'steigrohr')!;
export const FARBWEG: Durchgang = DURCHGAENGE.find((d) => d.art === 'farbrohr')!;
/** In diesen klettert man hinauf und rutscht hinunter, und wer springt, kehrt darin um. */
export const umkehrbar = (nr: number): boolean => nr === STEIGWEG.nr || nr === FARBWEG.nr;
/** Der eine Ausgang, der unter dem Boden liegt und immer geht. */
export const GRABUNG: Durchgang = AUSGAENGE.find((d) => d.art === 'grabung')!;
/** Um diese wird gelost. */
export const GELOSTE: readonly Durchgang[] = AUSGAENGE.filter((d) => d !== GRABUNG && d !== WURMLOCH);
/** Hier sieht das Alien einen Ausgang: innen davor, beim gegrabenen Gang das Loch im Garten, beim Weg durch die Luft das Rolltor mit dem Loch. */
export const ausgangOrt = (nr: number): Punkt3 => (nr === GRABUNG.nr ? { ...GRABLOCH, y: 0 } : nr === FLIEGERWEG.nr ? { x: LOCH.x, y: 0, z: LOCH.z + 0.8 } : DURCHGAENGE[nr]!.a);
/** `rueck` macht nur in den beiden Rohren nach oben einen Unterschied: Hinunter rutscht man. */
export const gangDauer = (d: Durchgang, rueck = false): number => (rueck && d.art === 'steigrohr' ? DURCHGANG.rutscht : rueck && d.art === 'farbrohr' ? FARBEIMER.rutscht : DURCHGANG.dauer[d.art]);
/**
 * Wo man danach steht. Aus einem Loch im Boden springt man heraus und kommt links daneben auf: hinten steht die Leiter, vorn liegen die Bretter. Mitten über dem
 * Loch stünde man in der Luft.
 */
export const ankunft = ({ nr, art, a, b }: Durchgang, rueck: boolean): Punkt3 => (!rueck ? b : art !== 'brett' ? a : { ...a, x: a.x + (NACH_RECHTS.has(nr) ? 1 : -1) * DURCHGANG.loch.daneben });
/** Ist er schon über dem Loch und kommt aus der Luft? Dann fällt er nur noch. Vom Rand aus ist es weiter weg. */
export const imFall = ({ art, a }: Durchgang, von: Punkt): boolean => art === 'brett' && Math.hypot(von.x - a.x, von.z - a.z) < DURCHGANG.loch.faellt;
/** Links neben diesen Löchern liegt etwas, das Krach macht. */
const NACH_RECHTS: ReadonlySet<number> = new Set([5]);
/** Bis zu diesem Anteil des Weges ist man auf den Sprossen, danach zieht man sich auf den Rand. */
export const SPROSSEN_BIS = 0.9;
/** Wie hoch auf der Leiter, wenn von der Zeit dafür der Anteil `weit` um ist: ein Zug, verschnaufen, der nächste. */
function sprosse(weit: number): number {
  const n = Math.min(weit * KARTONWERTE.sprossen, KARTONWERTE.sprossen - EPS), t = klemme((n % 1) / (1 - KARTONWERTE.verschnaufen), 0, 1);
  return (Math.floor(n) + t * t * (3 - 2 * t)) / KARTONWERTE.sprossen;
}

/** So hoch (m) liegt die Unterkante des Oberlichts: höher, als jemand springt oder sich zieht. */
export const OBERLICHT = 4.2;

/** Wie ein Stück des Wegs verläuft: Sprosse für Sprosse, erst hinauf und dann hinüber auf eine Kante, von ihr hinab im Bogen, fallend oder mit einem Satz nach oben. Sonst gleichmäßig. */
type Gangart = 'sprossen' | 'kante' | 'sprung' | 'faellt' | 'satz';
interface Gangpunkt extends Punkt3 { /** Wohin man dort schaut, wo der Weg eine Kurve macht. */ winkel?: number; /** Bei diesem Anteil der Zeit ist man dort. */ bei: number; /** So sieht man auf dem Stück bis hierher aus. */ tut: MenschZustand; art?: Gangart }
/** So tief unter der Kante hängt man, wenn die Hände oben sind. */
const ARMLANG = 1;
/**
 * Von einer Kante springt man hinunter, so hoch hinauf und so schnell hinab wie bei jedem Sprung. Der Weg bleibt trotzdem fest: Wer nach der ganzen Leiter
 * aus Versehen zurücklenkt, fiele sonst wieder in den Karton. Sekunden, bis man `tief` Meter weiter unten steht.
 */
const absprungdauer = (tief: number): number => { const { schwerkraft: g } = MENSCH, h = DURCHGANG.absprung; return Math.sqrt((2 * h) / g) + Math.sqrt((2 * (h + tief)) / g); };
/** Wie hoch über der Landung nach `s` Sekunden. */
const sprunghoehe = (tief: number, s: number): number => tief + Math.sqrt(2 * MENSCH.schwerkraft * DURCHGANG.absprung) * s - (MENSCH.schwerkraft * s * s) / 2;
/** Mit einem Satz über den Rand, und mitten im Loch hinunter. */
const hinein = (oben: Punkt3, unten: Punkt3, hoch: number, bei: number): Gangpunkt[] => [{ ...oben, y: oben.y + DURCHGANG.loch.satz, bei: hoch, tut: 'springt', art: 'satz' }, { ...unten, bei, tut: 'faellt', art: 'faellt' }];
/** Senkrecht hinauf bis über den Rand, und erst dort zur Seite: Sonst ginge es durch den Boden. */
const heraus = (unten: Punkt3, oben: Punkt3, daneben: Punkt3, hoch: number, bei: number): Gangpunkt[] => [{ ...unten, y: oben.y + DURCHGANG.loch.satz, bei: hoch, tut: 'springt', art: 'satz' }, { ...daneben, bei, tut: 'faellt', art: 'faellt' }];
/**
 * Durch das Klo: mit einem Satz über den Rand ins Wasser, dreimal im Kreis und dabei immer enger, durchs Loch hinunter und aus dem Rohr im Garten wieder heraus. Unter der Erde
 * geht es so schnell, dass die Kamera nicht mitfliegt, sondern am anderen Ende wartet.
 */
const STRUDEL = { hin: 0.05, hoch: 0.13, drin: 0.21, dreht: 0.6, weg: 0.7, rohr: 0.74, muendung: 0.9, runden: 3, stuecke: 8, tief: 0.8 } as const;
function strudel(start: Gangpunkt, a: Punkt3, b: Punkt3): Gangpunkt[] {
  const { hin, hoch, drin, dreht, weg, rohr, muendung, runden, stuecke, tief } = STRUDEL, { x, z, wasser, grund } = SCHUESSEL, n = runden * stuecke, fuesse = wasser - tief;
  const kreis = Array.from({ length: n }, (_, i): Gangpunkt => {
    const t = (i + 1) / n, w = Math.PI + t * runden * 2 * Math.PI, r = 0.55 * (1 - t) ** 0.7;
    return { x: x + Math.sin(w) * r, y: fuesse + (grund - 0.4 - fuesse) * t * t, z: z + Math.cos(w) * r, winkel: t * runden * 2 * Math.PI, bei: drin + (dreht - drin) * t, tut: 'schwimmt' };
  });
  const im = { x: AUSLASS.x, y: AUSLASS.innen }, um = runden * 2 * Math.PI, raus = um + Math.PI;
  return [
    { ...start, winkel: 0 }, { ...a, bei: hin, tut: 'laeuft', winkel: 0 }, { x, y: KLO.brille + 0.35, z: z - 0.95, bei: hoch, tut: 'springt', art: 'satz', winkel: 0 }, { x, y: fuesse, z: z - 0.55, bei: drin, tut: 'faellt', art: 'faellt', winkel: 0 }, ...kreis,
    { x, y: -TIEFE, z, bei: weg, tut: 'faellt', winkel: um }, { x: im.x, y: -TIEFE, z: AUSLASS.z1, bei: rohr, tut: 'rutscht', winkel: raus }, { ...im, z: AUSLASS.z1 - 0.2, bei: rohr + 0.06, tut: 'rutscht', winkel: raus },
    { ...im, z: AUSLASS.z0 - 0.1, bei: muendung, tut: 'rutscht', winkel: raus }, { ...b, bei: 1, tut: 'faellt', art: 'faellt', winkel: raus },
  ];
}
function gangpunkte({ nr, rueck, von, dauer }: Gang): Gangpunkt[] {
  const d = DURCHGAENGE[nr]!, [ein, aus] = rueck ? [d.b, d.a] : [d.a, d.b], mitte = (t: number): Punkt => ({ x: ein.x + (aus.x - ein.x) * t, z: ein.z + (aus.z - ein.z) * t });
  const start: Gangpunkt = { ...von, bei: 0, tut: 'laeuft' }, hin = (bei: number): Gangpunkt[] => [start, { ...ein, bei, tut: 'laeuft' }];
  /** Erst bis zur Kante (`davor` liegt anteilig in der Zeit bis dahin), dann von ihr hinunter. */
  const vonDerKante = (davor: readonly Gangpunkt[], kante: Omit<Gangpunkt, 'bei'>): Gangpunkt[] => {
    const ab = 1 - absprungdauer(kante.y - aus.y) / dauer;
    return [...davor, { ...kante, bei: ab }, { ...aus, bei: 1, tut: 'faellt', art: 'sprung' }];
  };
  /** Hinauf bis unter den Rand, sich hinaufziehen, und dann steht man mitten auf der Pappe. */
  const ueberDenRand = (los: number, oben: number, art?: Gangart): Gangpunkt[] =>
    vonDerKante([...hin(los), { ...ein, y: PAPPE.hoehe - ARMLANG, bei: oben, tut: 'klettert', ...(art ? { art } : {}) }], { ...mitte(0.48), y: PAPPE.hoehe, tut: 'zieht_hoch', art: 'kante' });
  switch (d.art) {
    case 'brett': return rueck ? [start, ...heraus(ein, d.a, ankunft(d, true), 0.62, 1)] : imFall(d, von) ? [start, { ...aus, bei: 1, tut: 'faellt' }] : [start, ...hinein(d.a, d.b, 0.36, 1)];
    case 'bodenloch': return [start, ...hinein(d.a, d.b, 0.28, 1)];
    case 'leiter': return ueberDenRand(0.03, SPROSSEN_BIS, 'sprossen');
    case 'seil': return ueberDenRand(0.08, 0.44);
    case 'wandloch': return vonDerKante(hin(0.12), { ...mitte(0.6), y: ein.y, tut: 'kriecht' });
    // Hoch genug, um darin zu laufen: Man wird nicht langsamer.
    case 'startloch': return [start, { ...aus, bei: 1, tut: 'laeuft' }];
    case 'fenster': return vonDerKante([...hin(0.1), { x: INNEN.x1 - 0.1, y: d.a.y + 0.25, z: ein.z, bei: 0.3, tut: 'kriecht' }], { x: INNEN.x1 + 0.6, y: d.a.y + 0.25, z: ein.z, tut: 'kriecht' });
    case 'oberlicht': return vonDerKante([...hin(0.08), { ...ein, y: OBERLICHT, bei: 0.45, tut: 'klettert' }], { x: ein.x, y: OBERLICHT, z: INNEN.z0 - 1, tut: 'kriecht' });
    // Hinunter, unter der Wand durch und drüben wieder herauf.
    case 'luke': { const unten: Punkt3 = { ...LUKENSCHACHT, y: -TIEFE }; return [start, ...hinein(d.a, { ...d.a, y: -TIEFE }, 0.14, 0.36), { ...unten, bei: 0.66, tut: 'laeuft' }, ...heraus(unten, { ...unten, y: 0 }, d.b, 0.88, 1)]; }
    // Durch die Erde, die er weggeschaufelt hat, unter der Wand durch und hinter ihr hinauf.
    case 'grabung': { const unten: Punkt3 = { ...GRABLOCH, y: -TIEFE }; return [...hin(0.1), { ...unten, bei: 0.62, tut: 'kriecht' }, ...heraus(unten, { ...unten, y: 0 }, d.b, 0.86, 1)]; }
    // In der Öffnung wechselt er auf die Ebene der Rohre.
    case 'rohrloch': { const { x, z } = ROHRLOECHER[nr - ROHRGAENGE[0]!.nr]!; return [start, ...[ein, aus].map(({ y }): Gangpunkt => ({ x, y, z, bei: 0.5, tut: 'kriecht' })), { ...aus, bei: 1, tut: 'kriecht' }]; }
    // Hinauf mit einem Satz, bis die Hände am Rand der Luke sind, und dann zieht man sich hinein. Hinunter lässt man sich fallen.
    case 'schiffsluke': {
      const y = RAUMSCHIFF.boden, im = { ...RAUMSCHIFF.luke, y };
      return rueck ? [start, { ...im, bei: 0.4, tut: 'laeuft' }, { ...aus, bei: 1, tut: 'faellt', art: 'faellt' }] : [...hin(0.15), { ...im, y: y - ARMLANG, bei: 0.4, tut: 'springt', art: 'satz' }, { ...aus, bei: 1, tut: 'zieht_hoch', art: 'kante' }];
    }
    // Unten hinein, in der Mitte senkrecht hinauf und oben wieder heraus. In beide Richtungen dieselben Punkte: Wer umkehrt, macht dort weiter, wo er ist.
    case 'steigrohr': {
      const hin = winkelIn(0), um = winkelIn(Math.PI), innen = (y: number): Punkt3 => ({ x: STEIGROHR.x, y, z: STEIGROHR.z }), los = 0.08;
      return [{ ...start, winkel: hin }, { ...innen(ein.y), bei: los, tut: 'kriecht', winkel: hin }, { ...innen(aus.y), bei: 1 - los, tut: rueck ? 'rutscht' : 'klettert', winkel: hin }, { ...aus, bei: 1, tut: 'kriecht', winkel: um }];
    }
    // Erst die Sprossen in der Leitung hinauf, dann über der Öffnung durch die Wand, im Glasrohr nach oben und unter der Haube auf das Brett. Auch hier in beide Richtungen dieselben Punkte.
    // Wo es von der Ebene der Rohre in die Garage wechselt, steht derselbe Ort zweimal. Die Blicke zählen im Bauplan der Garage und werden am Ende gedreht.
    case 'farbrohr': {
      const { x, z, innen, knick, oben, sprossen } = EIMERROHR, PI = Math.PI, tut = rueck ? 'rutscht' : 'klettert';
      const punkte: (Punkt3 & { winkel: number; bei: number; tut: MenschZustand })[] = [
        { ...innen, winkel: rueck ? 1.5 * PI : PI, bei: 0, tut: 'laeuft' }, { ...innen, winkel: PI, bei: 0.04, tut: 'laeuft' }, { ...innen, y: innen.y + sprossen, winkel: PI, bei: 0.17, tut }, { x: innen.x, y: knick, z: innen.z, winkel: rueck ? PI : 0, bei: 0.17, tut },
        { x, y: knick, z, winkel: rueck ? PI : 0, bei: 0.38, tut: 'kriecht' }, { x, y: oben.y, z, winkel: rueck ? 1.5 * PI : PI / 2, bei: 0.86, tut }, { ...oben, winkel: rueck ? 1.5 * PI : PI / 2, bei: 1, tut: 'kriecht' },
      ];
      const gedreht = (g: Gangpunkt[]): Gangpunkt[] => g.map((p) => ({ ...p, winkel: winkelIn(p.winkel!) }));
      if (!rueck) return gedreht([{ ...start, winkel: PI }, ...punkte.slice(1)]);
      // `tut` gehört zum Stück bis zu einem Punkt: Rückwärts ist es das vom Punkt danach.
      return gedreht([{ ...start, winkel: 1.5 * PI }, ...punkte.slice(0, -1).map((p, i) => ({ ...p, bei: 1 - p.bei, tut: punkte[i + 1]!.tut })).reverse()]);
    }
    // Durch die Klappe, und dann immer schneller hinunter.
    case 'rutsche': {
      const bahn: readonly (Punkt3 & { winkel?: number })[] = [...RUTSCHBAHN, aus], strecken = bahn.map((p, i) => (i === 0 ? 0 : Math.hypot(p.x - bahn[i - 1]!.x, p.y - bahn[i - 1]!.y, p.z - bahn[i - 1]!.z))), ganz = strecken.reduce((s, l) => s + l, 0), los = 0.1;
      let weit = 0;
      return [start, ...bahn.map((p, i): Gangpunkt => { weit += strecken[i]!; return { ...p, bei: i === bahn.length - 1 ? 1 : los + (1 - los) * (weit / ganz) ** 0.88, tut: p.x <= GARAGE.x0 ? 'kriecht' : 'rutscht' }; })];
    }
    case 'toilette': return strudel(start, d.a, d.b);
    // Geduckt durch den Spalt; oben ist auf beiden Seiten nur ein Brett.
    case 'kippfenster': return [...hin(0.15), { ...mitte(0.5), y: ein.y + 0.12, bei: 0.55, tut: 'kriecht' }, { ...aus, bei: 1, tut: 'kriecht' }];
    // Aufgesessen, hinauf in die Krone und mit weiten Sätzen davon.
    case 'eichhorn': {
      const { x, z, krone } = RIESENBAUM;
      return [start, { x: EICHHORNAST.bis.x - 0.4, y: ein.y + 0.5, z: EICHHORNAST.bis.z, bei: 0.25, tut: 'springt', art: 'satz' }, { x: x + 4, y: ein.y + 2.6, z: z + 4.4, bei: 0.36, tut: 'springt' }, { x: x - krone * 0.7, y: ein.y + 2.2, z: z + 1, bei: 0.62, tut: 'springt' }, { ...aus, bei: 1, tut: 'springt' }];
    }
    // Um den Mäher herum aufgestiegen, und dann mit Schwung durch die Schneise.
    case 'maeher': return [start, { x: MAEHER.x, y: MAEHER.h, z: MAEHER.z, bei: 0.3, tut: 'springt', art: 'satz' }, { x: SCHNEISE.x, y: MAEHER.h, z: SCHNEISE.z - 1, bei: 0.68, tut: 'faehrt' }, { ...aus, bei: 1, tut: 'faehrt' }];
    // Ins Boot gesprungen, und die Welle reißt es mit.
    case 'papierboot': return [start, { x: STEG.x - 1.9, y: 0.5, z: STEG.z, bei: 0.32, tut: 'springt', art: 'satz' }, { x: FLUSSBOGEN.x, y: 0.6, z: FLUSSBOGEN.z - 2.5, bei: 0.6, tut: 'rutscht' }, { ...aus, bei: 1, tut: 'rutscht' }];
    // Am stehenden Rad vorbei, und dann saugt ihn das Rohr durch die Wand.
    case 'filter': return [...hin(0.2), { ...mitte(0.3), y: ein.y, bei: 0.55, tut: 'taucht' }, { ...aus, bei: 1, tut: 'taucht' }];
    // Zwei Schritte, dann hebt es ihn von den Füßen, und der Strudel zieht ihn hinein.
    case 'wurmloch': return [start, { ...d.a, bei: 0.18, tut: 'laeuft' }, { ...aus, bei: 0.6, tut: 'faellt' }, { ...aus, bei: 1, tut: 'faellt' }];
    default: return [...hin(0.12), { ...aus, bei: 1, tut: d.art === 'gitter' ? 'quetscht' : 'kriecht' }];
  }
}
/** Auf welchem Stück des Wegs jemand ist, zwischen welchen Punkten und wie weit. */
function gangstueck(gang: Gang): { a: Gangpunkt; b: Gangpunkt; t: number } {
  const anteil = 1 - gang.rest / gang.dauer, punkte = gangpunkte(gang), i = Math.max(1, punkte.findIndex((p) => p.bei > anteil + EPS || p.bei === 1)), a = punkte[i - 1]!, b = punkte[i]!;
  return { a, b, t: klemme((anteil - a.bei) / (b.bei - a.bei), 0, 1) };
}
/** Wie jemand dabei aussieht: läuft heran, klettert, zieht sich hinauf, kriecht oder fällt. */
export function gangHaltung(gang: Gang): MenschZustand {
  const { a, b, t } = gangstueck(gang);
  return b.art === 'sprung' && t * absprungdauer(a.y - b.y) < Math.sqrt((2 * DURCHGANG.absprung) / MENSCH.schwerkraft) ? 'springt' : b.tut;
}
/** Springt er gerade von der Kante? Dann klingt es auch so, und unten staubt es. */
export const springtAb = (gang: Gang): boolean => gangstueck(gang).b.art === 'sprung';
/** Auf der Spirale dreht sich der Blick stetig mit, sonst ruckte er von Punkt zu Punkt. */
function aufKurve(a: Gangpunkt, b: Gangpunkt, t: number): number | null {
  if (a.winkel === undefined || b.winkel === undefined) return null;
  const w = a.winkel + (b.winkel - a.winkel) * t, voll = 2 * Math.PI;
  return w - voll * Math.round(w / voll);
}
/**
 * Wo jemand ist, der sich seit `gang.dauer - gang.rest` Sekunden durch diesen Durchgang bewegt. Zuerst an das Ende heran, an dem
 * er losging, dann hindurch: ins Loch oder heraus, unter der Wand durch, aufs Fensterbrett, am Seil zum Oberlicht oder auf den Rand vom Karton, auf der
 * Leiter Sprosse für Sprosse. Steht er danach oben an einer Kante, springt er hinunter. `winkel`: dorthin schaut er dabei; null = wie vorher, im Loch
 * geht es senkrecht hinab. In der Öffnung eines Rohrs wechselt er auf dessen Ebene; davor und dahinter geht es geradeaus.
 */
export function gangOrt(gang: Gang): Punkt3 & { winkel: number | null } {
  const d = DURCHGAENGE[gang.nr]!, [ein, aus] = gang.rueck ? [d.b, d.a] : [d.a, d.b], { a, b, t } = gangstueck(gang);
  const quer = b.art === 'kante' ? Math.max(0, (t - 0.5) / 0.5) : t, hoch = b.art === 'sprossen' ? sprosse(t) : b.art === 'kante' ? Math.min(1, t / 0.7) : b.art === 'faellt' ? t * t : b.art === 'satz' ? 1 - (1 - t) ** 2 : t;
  const tief = a.y - b.y, y = b.art === 'sprung' ? b.y + Math.max(0, sprunghoehe(tief, t * absprungdauer(tief))) : a.y + (b.y - a.y) * hoch;
  // In ein Loch schaut man beim Absprung, heraus dorthin, wo man landet; senkrecht bleibt der Blick, wie er war.
  const loch = d.art === 'brett' || d.art === 'bodenloch', stueck = loch || d.art === 'rutsche', dx = stueck ? b.x - a.x : aus.x - ein.x, dz = stueck ? b.z - a.z : aus.z - ein.z;
  return { x: a.x + (b.x - a.x) * quer, y, z: a.z + (b.z - a.z) * quer, winkel: loch && Math.hypot(dx, dz) < 0.05 ? null : aufKurve(a, b, t) ?? Math.atan2(dx, dz) };
}

/**
 * Wo die Kreatur entlangläuft (kreatur.ts): Stellen am Boden, überall mit gut einem halben Meter Luft zu allem, was fest steht, durch alle vier Zimmer und alle vier Türen. Die erste liegt vor
 * dem Tisch, auf dem das Terrarium steht: Dort hüpft sie herunter. `kanten`: Zwischen welchen beiden sie geradeaus läuft. Ob die Wege frei sind und alles zusammenhängt, prüft jagd-kreatur.test.ts.
 */
export const KREATURNETZ: { readonly punkte: readonly Punkt[]; readonly kanten: readonly (readonly [number, number])[] } = {
  punkte: ([
    [54.9, 51.9], [34, 12], [34, 35], [25, 23], [50, 23], [2.2, 21.7], [15.4, 32.4], [39.8, 37.4], [39, 32.4], [48.4, 36.6],
    [12, 36.2], [1.1, 30.3], [55.6, 5.8], [38.3, 17.3], [57.8, 29.4], [61.1, 7.5], [46.6, 13.7], [55.5, 17], [58.6, 12.5], [3.2, 25.5],
    [51, 8.6], [18.9, 11.6], [8.8, 28.7], [26.5, 9.7], [56.3, 37.7], [1.9, 35.5], [32.2, 30.1], [2.1, 15.4], [62.7, 35.3], [24.3, 16.4],
    [41.5, 6.5], [44.3, 33.7], [51.6, 30.4], [44.7, 27.4], [19.7, 21.9], [30.2, 18.6], [46.3, 19.5], [39, 12.2], [21.2, 7.3], [36, 6.1],
    [55.4, 24.5], [62.8, 29.7], [7.5, 33.8], [30.9, 7], [9, 41.1], [36.1, 40.8], [29, 14.2], [27.1, 30], [8, 21.8], [51.6, 13.9],
    [60.5, 24.8],
    // Von den Terrarien in die Küche, und die Spielecke im Schlafzimmer.
    [55.6, 48.7], [57.4, 45.2], [15.6, 16.6],
  ] as const).map(([x, z]) => ({ x, z })),
  kanten: [
    [0, 51], [51, 52], [52, 24], [53, 21], [53, 29], [53, 34], [1, 13], [1, 37], [1, 39], [1, 43], [2, 8], [2, 26], [2, 45], [3, 29], [3, 35], [3, 47], [4, 14], [4, 17], [4, 32],
    [4, 33], [4, 36], [5, 27], [5, 48], [6, 10], [6, 22], [7, 8], [7, 45], [8, 31], [8, 33], [9, 31], [9, 32], [10, 42], [10, 44], [11, 19],
    [11, 22], [12, 15], [12, 20], [13, 16], [14, 24], [14, 50], [15, 18], [16, 17], [16, 36], [16, 37], [16, 49], [17, 18], [19, 27], [19, 42],
    [20, 30], [20, 49], [21, 34], [21, 38], [23, 38], [23, 43], [23, 46], [24, 28], [24, 32], [25, 42], [25, 44], [26, 47], [28, 41],
    [29, 34], [29, 35], [29, 38], [29, 46], [30, 37], [30, 39], [32, 40], [34, 48], [35, 46], [40, 50], [41, 50],
  ],
};

// ---------------------------------------------------------------- Höhen

const GLASDECKEL: Flaeche = BIOSPHAERE.find((f) => f.id === 'bio-deckel')!, UNTERM_TISCH = MOMOTISCH.hoehe - MOMOTISCH.platte;
/** Die höchste Fläche an dieser Stelle, die nicht über y liegt. null nur jenseits des Zauns oder unter dem Boden. */
export function flaecheUnter(x: number, z: number, y: number, fest: readonly Flaeche[]): Flaeche | null {
  let beste: Flaeche | null = null;
  for (const f of fest) if (f.y <= y + EPS && (!beste || f.y > beste.y) && liegtUeber(f, x, z)) beste = f;
  return beste;
}
/**
 * Worüber die Hand schwebt; um alles Höhere greift sie herum. Unter Tischplatten greift sie hindurch, außer sie sucht oben: `hand` ist die Höhe, bis zu der
 * für sie alles zählt. Über das Terrarium gleitet sie auf dem Deckel, sobald sie jemanden auf dem Tisch sucht: Wer darin sitzt, zieht sie nicht hinein. Sonst sucht sie unter seinem Tisch wie unter jedem anderen.
 */
export function obersteFlaeche(x: number, z: number, fest: readonly Flaeche[], hand = 0): Flaeche | null {
  const glas = imGlashaus({ x, z });
  if (glas && hand > UNTERM_TISCH && fest.includes(GLASDECKEL)) return GLASDECKEL;
  let beste: Flaeche | null = null;
  for (const f of fest) if (!(glas && f.y > UNTERM_TISCH) && f.y <= (unterkante(f) > DURCHGANGSHOCH ? hand : Math.max(HANDHOCH, hand)) + EPS && (!beste || f.y > beste.y) && liegtUeber(f, x, z)) beste = f;
  return beste;
}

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

const aufGrund = (x: number, z: number, r: number): boolean => (z <= GRUND.z1 - r + EPS && x <= GRUND.x1 - r + EPS
  ? x >= GRUND.x0 + r - EPS && z >= GRUND.z0 + r - EPS
  // Im Heizraum und im Tunnel halten einen die Wände selbst, und an seinen Enden ist keine Grenze.
  : imWildgartenMit({ x, z }, r - EPS) || [{ ...GARAGE }, { ...BAD, z0: GRUND.z1 - 2 * r }, { ...TERRARIENRAUM, z0: GRUND.z1 - 2 * r }].some((f) => z <= f.z1 - r + EPS && z >= f.z0 + r - EPS && x >= f.x0 + r - EPS && x <= f.x1 - r + EPS) || (z > GRUND.z1 - r && z <= VERBINDUNG.z1 && x >= VERBINDUNG.x0 && x <= VERBINDUNG.x1 + r));

/** Passt eine Figur mit den Füßen auf y hierher, ohne in etwas zu stecken? */
export const istFrei = (x: number, y: number, z: number, fest: readonly Flaeche[], r: number = MENSCH.radius): boolean =>
  (imStadt(y) ? aufStadtgrund(x, z, r) : aufGrund(x, z, r))
  // Ein Tausendstel kleiner, sonst gilt eine gerade herausgeschobene Figur durch Rundung weiter als drin.
  && !fest.some((f) => stehtImWeg(f, y, 0) && kreisGegen(x, z, r - 1e-3, f) !== null);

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
