/**
 * Die Zimmer des Alien: Böden, Mauern, Türen und Mauselöcher. Was nur die Garage hat, steht in garage.ts. Jedes hat seine Farbe an der Wand und am Boden; wer sich umschaut, weiß
 * ohne Karte, wo er ist. Alles ist für jemanden gebaut, der siebenmal so groß ist: Eine Diele ist breiter als ein Mensch hoch, und die
 * Scheuerleiste reicht ihm bis zum Bauch.
 *
 * Zwei Ansichten: Der Mensch steht zwischen zwölf Meter hohen Mauern. Für das Alien sind sie auf Kniehöhe abgeschnitten, sonst
 * verdeckte jede den Boden dahinter, und es griffe blind. Die Schnittfläche zeigt die Wellpappe: Hier geht es weiter hinauf.
 */
import { INNEN, KARTON, LACHEN, LOCHHOEHE, MAUER, MAUERN, MAUSELOECHER, SCHNEE, STATIONEN, TUEREN, type Durchbruch } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, BADLOECHER, BADTUER, HEIZRAUM, HEIZTUER } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { BLUMENFENSTER } from '@brauweg/schuhkarton-kern/jagd/fensterplatz';
import { ROLLTOR_MASS } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { GARAGE_MASS, GARAGENLAGE } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { GARAGE, GARAGENTIEFE, GARTENTUEREN, TUNNELLUKE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM, TERRARIENTUER } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { LOECHER } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { Raum } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type Muster, type P2 } from '../../modelle/stil-haus';
import type { Durchblick } from '../freihalten';
import { FENSTER, GITTER, GITTERBREITE, KLAPPE, KLAPPENBREITE, LUKENMASS, MAUERLOCH, OBERLICHT, SCHEIBE, TRUEMMERLOCH, zettel } from './ausgaenge';
import { zwickel } from './gangbogen';
import { MAUERMITTE, TOR_MASS } from './garagenlage';
import { BRETTERLOCH, RUTSCHKLAPPE } from './garagenwege';
import { alsUmriss, AUSSENWAND, FENSTERLOCH, HOLZ, kasten, klecks, kreis, LEISTE, SCHNITT, SCHNITTKANTE, SOCKELFUELLUNG, SPURFARBEN, TEPPICH, type Abteil, type Haus, type Kanten, type Zufall } from './formen';
import { TUEROBEN } from './gartentueren';
import { lose, type Los } from './klappern';
import { begruene } from './steingruen';
import { spruehe } from './steinspinne';
import { baueSteine, type Himmel } from './steinwand';
import { RAHMEN } from './tuerrahmen';

const HALBMAUER = MAUER.dicke / 2, R = Math.PI / 2;
/** Alles mit vier Wänden. Der Wildgarten hat keine und wird woanders gebaut. */
export type Zimmer = Exclude<Raum, 'wildgarten'>;
/** Der freie Raum zwischen den Mauern. Die Garage steht hier in ihrem Bauplan (garagenlage.ts), so wie sie gebaut wird. */
export const RAUM: Readonly<Record<Zimmer, Kanten>> = {
  schlafzimmer: { x0: INNEN.x0, x1: MAUER.x - HALBMAUER, z0: INNEN.z0, z1: MAUER.z - HALBMAUER },
  flur: { x0: MAUER.x + HALBMAUER, x1: INNEN.x1, z0: INNEN.z0, z1: MAUER.z - HALBMAUER },
  wohnzimmer: { x0: INNEN.x0, x1: MAUER.x - HALBMAUER, z0: MAUER.z + HALBMAUER, z1: INNEN.z1 },
  kueche: { x0: MAUER.x + HALBMAUER, x1: INNEN.x1, z0: MAUER.z + HALBMAUER, z1: INNEN.z1 },
  garage: GARAGE_MASS, badezimmer: BAD, heizraum: HEIZRAUM, terrarien: TERRARIENRAUM,
};
/** Ecke vom Bad, in der Heizraum und Spinnentunnel stehen: Bis hierher reicht es nach Osten, und erst hinter ihnen ist es so breit wie in `RAUM`. */
export const BADKERBE = { x: VERBINDUNG.x0, z: VERBINDUNG.z1 + AUSSENWAND } as const;
const RAEUME = Object.keys(RAUM) as Zimmer[];
const TAPETE: Readonly<Record<Zimmer, Muster>> = { schlafzimmer: 'schlafen', flur: 'flur', wohnzimmer: 'wohnen', kueche: 'kueche', garage: 'garage', badezimmer: 'bad', heizraum: 'garage', terrarien: 'garage' };
const FUGENFARBE: Readonly<Record<Zimmer, string>> = { schlafzimmer: '#f1ead9', flur: '#f1ead9', wohnzimmer: FARBE.creme, kueche: FARBE.creme, garage: '#6d6780', badezimmer: '#4f9ea3', heizraum: '#3f6f77', terrarien: '#2f3b4c' };
/** Der Heizraum ist verputzt und gestrichen, unten dunkel (heizraum.ts), oben hell. */
export const PUTZ: Anstrich = { muster: 'garage', farbe: '#d9dccb' };
/** Bei den Terrarien ist es dämmrig, damit die Becken leuchten: oben ruhiges Violettgrau, unten ein abwaschbarer Sockel. */
const DAEMMER: Anstrich = { muster: 'papier', farbe: '#4d4a72', gross: 2 }, ABWASCHBAR: Anstrich = { muster: 'dielen', farbe: '#37475a', gross: 2, linie: 1.4 }, SOCKELHOCH = 2;
/** Oberkante der Türen des Alien. */
export const TUERHOEHE = 10.2;
const LEISTENHOEHE = 0.55;
/** So viel Wand rings um ein Mauseloch gehört zum gefressenen Rand. */
const LOCHRAND = 0.5, LOCHOBEN = LOCHHOEHE + 0.3;
/** Das Mauseloch wird für das Alien so weit zusammengedrückt, dass es unter der abgeschnittenen Mauer endet: Man sieht, dass eines da ist, und auch, dass die Hand nicht hineinkommt. */
export const LOCHSTAUCHUNG = SCHNITT / LOCHOBEN;

// ---------------------------------------------------------------- Mauern

/** `garage`: durch die doppelte Mauer neben der Küche; ihre Laibungen baut garage.ts. `gang`: in den Spinnentunnel (verbindung.ts), oben rund. */
interface Oeffnung { von: number; bis: number; unten: number; oben: number; art: 'tuer' | 'maus' | 'ausgang' | 'garten' | 'garage' | 'rolltor' | 'gang' }
const tuer = (t: Durchbruch): Oeffnung => ({ von: t.von, bis: t.bis, unten: 0, oben: TUERHOEHE, art: 'tuer' });
const maus = (t: Durchbruch): Oeffnung => ({ von: t.von - LOCHRAND, bis: t.bis + LOCHRAND, unten: 0, oben: LOCHOBEN, art: 'maus' });
const um = (mitte: number, breite: number, unten: number, oben: number): Oeffnung => ({ von: mitte - breite / 2, bis: mitte + breite / 2, unten, oben, art: 'ausgang' });
/** Die Mitte der doppelten Mauer nach Süden: Von dort finden die Wände auf beiden Seiten ihre Öffnungen. */
const SUEDMAUER = INNEN.z1 + AUSSENWAND;
/** Was durch die Mauer zwischen Küche und Garage führt, im Plan der Garage. */
export const GARAGENOEFFNUNGEN: readonly Oeffnung[] = [
  { von: TOR_MASS.von, bis: TOR_MASS.bis, unten: SCHNITT, oben: TUEROBEN, art: 'garage' }, { ...um(BRETTERLOCH.x, BRETTERLOCH.breite, 0, BRETTERLOCH.hoch), art: 'garage' }, { ...um(RUTSCHKLAPPE.x, RUTSCHKLAPPE.breite, RUTSCHKLAPPE.rinne, RUTSCHKLAPPE.oben), art: 'garage' },
];
/** Dieselben von der Küche aus: in ihrer rechten Wand. */
const IN_DER_KUECHE = GARAGENOEFFNUNGEN.map((o): Oeffnung => ({ ...o, von: GARAGENLAGE.z - o.bis, bis: GARAGENLAGE.z - o.von }));
/** Und durch die zwischen Wohnzimmer und Bad oder Heizraum: je eine Tür des Alien (badtuer.ts), deren Schwelle an einer Stelle offen ist. */
const BADOEFFNUNGEN: readonly Oeffnung[] = [BADTUER, HEIZTUER].flatMap((t, i): Oeffnung[] => {
  const loch = BADLOECHER[i]!;
  return ([[t.von, loch.von, SCHNITT], [loch.von, loch.bis, 0], [loch.bis, t.bis, SCHNITT]] as const).map(([von, bis, unten]) => ({ von, bis, unten, oben: TUEROBEN, art: 'garage' }));
});
/** Dieselbe Öffnung in den Maßen der Garage: Ihr Boden liegt tiefer, also sitzt dort alles höher in der Wand. Nur das Loch am Boden fällt in der Mauer mit hinunter. */
export const vonDrueben = <O extends { unten: number; oben: number }>(o: O): O => (o.unten > 0 ? { ...o, unten: o.unten + GARAGENTIEFE, oben: o.oben + GARAGENTIEFE } : o);
interface Wandoeffnung extends Oeffnung { achse: 'x' | 'z'; bei: number }
/** Öffnungen in Weltmaßen längs ihrer Wandlinie. */
const OEFFNUNGEN: readonly Wandoeffnung[] = [
  ...TUEREN.map((t) => ({ ...tuer(t), achse: t.achse, bei: MAUER[t.achse] })), ...MAUSELOECHER.map((t) => ({ ...maus(t), achse: t.achse, bei: MAUER[t.achse] })),
  // Die Katzenklappe sitzt mitten in der Haustür: Dort ist die Wand vom Boden bis zum Sturz offen.
  ...GARTENTUEREN.flatMap((t) => {
    const stueck = (von: number, bis: number, unten: number): Oeffnung & { achse: 'x' | 'z'; bei: number } => ({ achse: t.achse, bei: t.bei, von, bis, unten, oben: TUEROBEN, art: 'garten' }), halb = KLAPPENBREITE / 2, x = KLAPPE.a.x;
    return t.achse === 'z' ? [stueck(t.von, x - halb, SCHNITT), stueck(x - halb, x + halb, 0), stueck(x + halb, t.bis, SCHNITT)] : [stueck(t.von, t.bis, SCHNITT)];
  }),
  { achse: 'x', bei: INNEN.x1, ...um(FENSTER.a.z, SCHEIBE.breite, SCHEIBE.unten, SCHEIBE.oben) },
  { achse: 'x', bei: INNEN.x0, ...um(GITTER.a.z, GITTERBREITE, 0, SCHNITT) },
  { achse: 'z', bei: INNEN.z0, ...um(MAUERLOCH.a.x, TRUEMMERLOCH.breite, 0, TRUEMMERLOCH.hoch) },
  { achse: 'z', bei: INNEN.z0, ...um(OBERLICHT.a.x, LUKENMASS.breite, LUKENMASS.unten, LUKENMASS.oben) },
  ...IN_DER_KUECHE.map((o) => ({ ...o, achse: 'x' as const, bei: INNEN.x1 + AUSSENWAND })),
  ...BADOEFFNUNGEN.map((o) => ({ ...o, achse: 'z' as const, bei: SUEDMAUER })),
  // Zu den Terrarien steht es offen wie zwischen den Zimmern.
  { ...tuer(TERRARIENTUER), achse: 'z', bei: SUEDMAUER },
  // An beiden Enden vom Spinnentunnel, und in der Mitte die Luke zum Heizraum.
  { achse: 'z', bei: HEIZRAUM.z1, ...TUNNELLUKE, unten: 0, oben: VERBINDUNG.hoch, art: 'gang' },
  ...[VERBINDUNG.x0, TERRARIENRAUM.x0].map((bei) => ({ achse: 'x' as const, bei, von: VERBINDUNG.z0, bis: VERBINDUNG.z1, unten: 0, oben: VERBINDUNG.hoch, art: 'gang' as const })),
  // Das Fenster über der Bank mit den Blumentöpfen (fensterplatz.ts). Hinaus geht es dort nicht.
  { achse: 'x', bei: INNEN.x0, ...um(BLUMENFENSTER.z, BLUMENFENSTER.breite, BLUMENFENSTER.unten, BLUMENFENSTER.oben) },
  // Das schiefe Fenster hinten im Bad (badezimmer.ts). Es zählt wie die Klappe in der Garage: Was darin steckt, baut jemand anders.
  { achse: 'z', bei: BAD.z1, von: FENSTERLOCH.x0, bis: FENSTERLOCH.x1, unten: FENSTERLOCH.unten, oben: FENSTERLOCH.oben, art: 'garage' },
];
/** Und die der Garage in ihrem Plan, dazu das Rolltor nach draußen (rolltor.ts). Auch die Höhen zählen von ihrem Boden an. */
const IM_PLAN: readonly Wandoeffnung[] = [
  ...GARAGENOEFFNUNGEN.map((o) => ({ ...vonDrueben(o), achse: 'z' as const, bei: MAUERMITTE })),
  { achse: 'x', bei: GARAGE_MASS.x1, von: ROLLTOR_MASS.z0, bis: ROLLTOR_MASS.z1, unten: ROLLTOR_MASS.unten, oben: ROLLTOR_MASS.oben, art: 'rolltor' },
];
/** Wo man durch die Außenwand hinein- und hinausschaut: die Glastüren und die beiden Fenster. Gitter, Mauerloch und Rohr sind verstellt. Dazu das gekippte Fenster im Bad. */
export const FENSTERGLAS: readonly Durchblick[] = OEFFNUNGEN.filter((o) => o.art === 'garten' || (o.art === 'ausgang' && o.unten > 0) || o.bei === BAD.z1);
/** Die Öffnungen einer Seite, längs gemessen von ihrer linken Ecke aus. */
interface Loch { a: number; b: number; unten: number; oben: number; art: Oeffnung['art'] }
const loecher = (achse: 'x' | 'z', bei: number, von: number, bis: number, links: (w: number) => number, aus: readonly Wandoeffnung[] = OEFFNUNGEN): Loch[] =>
  aus.filter((o) => o.achse === achse && Math.abs(o.bei - bei) < 1 && o.von >= von - 1e-6 && o.bis <= bis + 1e-6)
    .map((o) => { const p = links(o.von), q = links(o.bis); return { a: Math.min(p, q), b: Math.max(p, q), unten: o.unten, oben: o.oben, art: o.art }; }).sort((p, q) => p.a - q.a);

/** Ein Stück Wandfläche, am Schnitt geteilt: Darüber sieht es nur der Mensch. */
export function feld({ k, fest, wand }: Abteil, x0: number, x1: number, u: number, o: number, a: Anstrich, z = 0): void {
  if (x1 - x0 < 1e-6) return;
  for (const [bone, y0, y1] of [[fest, u, Math.min(o, SCHNITT)], [wand, Math.max(u, SCHNITT), o]] as const) if (y1 - y0 > 1e-6) k.an(bone, () => k.blatt([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], a, [], z));
}
const senkrecht = ({ k, fest, wand }: Abteil, x: number, u: number, o: number, z = 0.004): void => {
  if (u < SCHNITT) k.an(fest, () => k.linie([x, u, z], [x, Math.min(o, SCHNITT), z], 1.3));
  if (o > SCHNITT) k.an(wand, () => k.linie([x, Math.max(u, SCHNITT), z], [x, o, z], 1.3));
};
/** Ein Brett, das am Schnitt endet und darüber nur für den Menschen weitergeht. */
export function pfosten({ k, fest, wand }: Abteil, x: number, b: number, hoch: number, dick: number, a: Anstrich, z = 0): void {
  k.an(fest, () => k.bei(lage(x, 0, z + dick / 2), () => k.brett(b, SCHNITT, dick, a)));
  k.an(wand, () => k.bei(lage(x, SCHNITT, z + dick / 2), () => k.brett(b, hoch - SCHNITT, dick, a)));
}

/** Was von einem Stück Wand übrig bleibt, wenn man die Löcher herausnimmt, Spalte für Spalte. Zwei dürfen übereinanderliegen: Über dem Bretterloch in der Küche sitzt ein Stück weiter die Klappe zur Rutsche, und die Tapete über dem einen zöge sich sonst quer durch das andere. */
export function wandstuecke(l: number, hoch: number, auf: readonly { a: number; b: number; unten: number; oben: number }[]): { x0: number; x1: number; y0: number; y1: number }[] {
  const kanten = [...new Set([0, l, ...auf.flatMap((o) => [o.a, o.b])])].sort((p, q) => p - q), aus: { x0: number; x1: number; y0: number; y1: number }[] = [];
  for (let i = 1; i < kanten.length; i++) {
    const x0 = kanten[i - 1]!, x1 = kanten[i]!, hier = auf.filter((o) => o.a < x1 - 1e-6 && o.b > x0 + 1e-6).sort((p, q) => p.unten - q.unten);
    let y = 0;
    for (const o of hier) { if (o.unten > y + 1e-6) aus.push({ x0, x1, y0: y, y1: o.unten }); y = Math.max(y, o.oben); }
    if (y < hoch - 1e-6) aus.push({ x0, x1, y0: y, y1: hoch });
  }
  return aus.filter((f) => f.x1 - f.x0 > 1e-6);
}
/** Eine Zimmerseite, wie man vor ihr steht: x nach rechts, die Wand bei z = 0. In der Garage steht dort Mauerwerk (steinwand.ts); es lässt frei, was in `auf` steht, wie die Tapete der Zimmer. `vor`: Links stößt sie nicht in eine Ecke, sondern an eine Kante. */
function seite(a: Abteil, l: number, auf: readonly Loch[], r: Zimmer, z: Zufall, himmel: Himmel, fein: boolean, vor = false): void {
  const { k, fest, wand, loch } = a, tapete: Anstrich = r === 'heizraum' ? PUTZ : r === 'terrarien' ? DAEMMER : { muster: TAPETE[r] }, leiste: Anstrich = { farbe: FUGENFARBE[r], muster: 'stift', linie: 1 };
  const wandfeld = (x0: number, x1: number, y0: number, y1: number): void => {
    if (r !== 'terrarien' || y0 >= SOCKELHOCH) { feld(a, x0, x1, y0, y1, tapete); return; }
    feld(a, x0, x1, y0, Math.min(y1, SOCKELHOCH), ABWASCHBAR);
    if (y1 > SOCKELHOCH) feld(a, x0, x1, SOCKELHOCH, y1, tapete);
  };
  // Oben hören alle Zimmer gleich hoch auf; die Garage fängt tiefer an.
  const stein = r === 'garage', hoch = MAUER.hoehe + (stein ? GARAGENTIEFE : 0);
  if (!stein) for (const { x0, x1, y0, y1 } of wandstuecke(l, hoch, auf)) wandfeld(x0, x1, y0, y1);
  let leisteAb = 0;
  for (const o of [...auf, { a: l, b: l, unten: 0, oben: 0, art: 'ausgang' } as Loch]) {
    // Die Leiste reicht bis an den Türrahmen, nicht dahinter; unter der Klappe zur Garage läuft sie durch.
    // Vor den anderen Öffnungen hört sie einen Fingerbreit früher auf: Dort steht ein Rahmen davor, und zwei Enden in einer Ebene flimmerten.
    const luft = (art?: Loch['art']): number => (art === 'tuer' ? RAHMEN.breit : art && art !== 'maus' ? 0.02 : 0), vorn = luft(auf.find((e) => e.b === leisteAb)?.art), hinten = o.b > o.a ? luft(o.art) : 0, x0 = leisteAb + vorn, x1 = o.a - hinten, durch = o.art === 'rolltor' || (o.art === 'garage' && o.unten > SCHNITT);
    if (!durch) leisteAb = o.b;
    if (!durch && x1 - x0 > 0.05) k.an(fest, () => {
      k.bei(lage((x0 + x1) / 2, 0, 0.05), () => k.brett(x1 - x0, LEISTENHOEHE, 0.1, leiste));
      k.linie([x0, LEISTENHOEHE - 0.12, 0.104], [x1, LEISTENHOEHE - 0.12, 0.104], 0.7);
      // An den Wänden ist der Boden dunkler, sonst schwebten sie.
      k.bei(amBoden((x0 + x1) / 2, 0.036, 0.9, Math.PI), () => k.fleck(FLECK.kante, (x1 - x0) / 2, 0.9, FARBE.loch, 0.3, 0.3));
    });
    if (o.b > o.a) {
      if (o.art === 'gang') k.an(wand, () => zwickel(k, o.a, o.b, r === 'terrarien' ? ABWASCHBAR : tapete));
      if (o.art === 'tuer') rahmen(a, o.a, o.b);
      if (o.art === 'maus') k.an(loch, () => k.bei(lage((o.a + o.b) / 2, 0, 0), () => mauseloch(k, tapete, z, (o.a + o.b) / 2)));
    }
  }
  if (stein) { baueSteine(a, himmel, 'fuss', l, hoch, auf, fein); baueSteine(a, himmel, 'wand', l, hoch - 0.5, auf, fein, (plan) => { spruehe(k, himmel, plan, fein); begruene(k, himmel, plan, fein); }); }
  // In den Ecken der Garage greifen die Steine ineinander, da braucht es keinen Strich.
  else for (const x of [0, l]) senkrecht(a, x, 0, hoch, 0.02);
  // Die Deckenkante: Darüber ist nur noch Papierhimmel.
  // In jeder Ecke gehört das Stück nur einer der beiden Seiten, der linken: Übereinander flimmerten sie.
  // Im Terrarienraum steht man auf dem Aquarium mit dem Kopf daneben: Dort ist sie flach, sonst ginge sie ihm durch die Brust.
  const ecke = vor ? -1 : 1, tief = r === 'terrarien' ? 0.05 : 0.36, schmal = r === 'terrarien' ? 0.03 : 0.2;
  k.an(wand, () => k.bei(lage((l + tief * ecke) / 2, hoch - 0.7, tief / 2), () => k.brett(l - tief * ecke, 0.7, tief, leiste)));
  // In den Zimmern sitzt darunter noch eine schmale Leiste; in der Garage hat sich niemand diese Mühe gemacht.
  if (r !== 'garage') k.an(wand, () => k.bei(lage((l + schmal * ecke) / 2, hoch - 0.92, schmal / 2), () => k.brett(l - schmal * ecke, 0.14, schmal, { ...leiste, linie: 0.8 })));
}

function rahmen(a: Abteil, x0: number, x1: number): void {
  const lack: Anstrich = { ...LEISTE, linie: 1.3 }, { breit, vor } = RAHMEN;
  for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
    pfosten(a, x + (s * breit) / 2, breit, TUERHOEHE, 0.16, lack);
    pfosten(a, x + (s * breit) / 2, breit * 0.4, TUERHOEHE - 0.3, vor - 0.17, { ...lack, linie: 0.8 }, 0.16);
    // Klötzchen am Fuß.
    a.k.an(a.fest, () => a.k.bei(lage(x + s * ((breit + 0.1) / 2 + 0.01), 0, vor / 2), () => a.k.brett(breit + 0.08, 0.62, vor, lack)));
  }
  a.k.an(a.wand, () => a.k.bei(lage((x0 + x1) / 2, TUERHOEHE, 0.1), () => a.k.brett(x1 - x0 + 2 * breit + 0.3, 0.9, vor, lack)));
}

/** Gefressener Rand: Er bleibt überall ein wenig außerhalb der Öffnung im Kern. Wo man Wand sieht, ist auch welche. */
function mauseloch(k: Bastler, tapete: Anstrich, z: Zufall, mitte: number): void {
  const l = MAUSELOECHER[0]!, r = (l.bis - l.von) / 2, b = r + LOCHRAND, tief = HALBMAUER;
  const innen: P2[] = [[-r - 0.04, 0], [-r - 0.16, 0.28], [-r - 0.02, 0.5], [-r - 0.12, 0.84], [-r + 0.02, 1.1], [-0.42, 1.42], [-0.16, 1.5], [0.04, 1.66], [0.3, 1.52], [r - 0.12, 1.34], [r + 0.03, 1.04], [r + 0.15, 0.74], [r + 0.03, 0.46], [r + 0.12, 0.2], [r + 0.04, 0]];
  // Vom Anfang der Wand aus gemessen, damit das Muster der Tapete durchläuft.
  k.bei(lage(-mitte, 0, 0), () => k.blatt(([[-b, 0], ...innen, [b, 0], [b, LOCHOBEN], [-b, LOCHOBEN]] as P2[]).map(([x, y]): P2 => [x + mitte, y]), tapete));
  // Der Gang dahinter, bis zur Mitte der Mauer; die andere Hälfte baut das Nachbarzimmer.
  const dunkel: Anstrich = { farbe: '#4a3730', muster: 'pappe' };
  for (let i = 0; i + 1 < innen.length; i++) {
    const [ax, ay] = innen[i]!, [bx, by] = innen[i + 1]!, w = Math.atan2(by - ay, bx - ax), len = Math.hypot(bx - ax, by - ay);
    k.bei(lage(ax, ay, 0, 0, 0, w), () => k.bei(amBoden(0, 0, 0), () => k.blatt([[0, 0], [len, 0], [len, tief], [0, tief]], dunkel)));
  }
  k.zug(innen, FARBE.pappeTief, 5, 0.01);
  k.zug(innen, FARBE.tinte, 1.6, 0.016);
  k.bei(amBoden(0, 0.012, -tief / 2), () => k.blatt(kasten(2 * r + 0.2, tief), { farbe: '#8d6a4b', muster: 'dielen' }));
  // Krümel.
  for (let i = 0; i < 5; i++) k.bei(amBoden((z() - 0.5) * 1.5, 0.038, 0.25 + z() * 0.5, z() * 6), () => k.blatt(kreis(0.05 + z() * 0.05, 5), { farbe: FARBE.pappe, linie: 0.7 }));
  zettel(k, 0, 1.25, 0, z);
}

/** Schnittflächen der Mauern und die Laibungen der Türen; an den Kreuzungen gehört die Fläche einer Mauer allein, sonst flimmerte sie. */
/** Siehe SOCKELFUELLUNG: in jeder Mauer und in der Außenwand, nur nicht in Türen und Löchern. */
function fuellungen(h: Haus): void {
  const { x0, x1, z0, z1 } = INNEN, d = AUSSENWAND, e = 0.05, kreuz = { a: MAUER.x - HALBMAUER, b: MAUER.x + HALBMAUER, unten: 0 };
  for (const [achse, bei, seite, dick, von, bis] of [['z', z0, -d, d, x0 - d, x1 + d], ['z', z1, 0, d, x0 - d, x1 + d], ['x', x0, -d, d, z0, z1], ['x', x1, 0, d, z0, z1], ['x', MAUER.x, -HALBMAUER, MAUER.dicke, z0, z1], ['z', MAUER.z, -HALBMAUER, MAUER.dicke, x0, x1]] as const) {
    let ab: number = von;
    for (const o of [...loecher(achse, bei, von, bis, (w) => w), ...(achse === 'z' && bei === MAUER.z ? [kreuz] : [])].filter((l) => l.unten < SOCKELFUELLUNG).sort((p, q) => p.a - q.a).concat({ a: bis, b: bis, unten: 0 })) {
      const quer = [bei + seite + e, bei + seite + dick - e] as const, m = (ab + o.a) / 2, [x, z] = achse === 'x' ? [bei, m] : [m, bei];
      const a = dick === d ? h.garten : h[z < MAUER.z ? (x < MAUER.x ? 'schlafzimmer' : 'flur') : x < MAUER.x ? 'wohnzimmer' : 'kueche'];
      if (o.a - ab > 4 * e) a.k.an(a.fest, () => a.k.bei(amBoden(0, SOCKELFUELLUNG, 0), () => a.k.blatt(alsUmriss(achse === 'x' ? { x0: quer[0], x1: quer[1], z0: ab + e, z1: o.a - e } : { x0: ab + e, x1: o.a - e, z0: quer[0], z1: quer[1] }), SCHNITTKANTE)));
      ab = o.b;
    }
  }
}
function mauerkronen(h: Haus): void {
  const krone = (a: Abteil, x0: number, x1: number, z0: number, z1: number): void => { if (x1 - x0 > 0.01 && z1 - z0 > 0.01) a.k.an(a.krone, () => a.k.bei(amBoden(0, SCHNITT, 0), () => a.k.blatt(alsUmriss({ x0, x1, z0, z1 }), SCHNITTKANTE))); };
  const west = MAUER.x - HALBMAUER, ost = MAUER.x + HALBMAUER;
  for (const m of MAUERN) {
    const x0 = m.x - m.b / 2, x1 = m.x + m.b / 2, z0 = m.z - m.t / 2, z1 = m.z + m.t / 2;
    if (m.b < m.t || x1 <= west || x0 >= ost) krone(h[m.b < m.t ? (m.z < MAUER.z ? 'schlafzimmer' : 'wohnzimmer') : m.x < MAUER.x ? 'wohnzimmer' : 'kueche'], x0, x1, z0, z1);
    else { krone(h.wohnzimmer, x0, west, z0, z1); krone(h.kueche, ost, x1, z0, z1); }
  }
  for (const l of MAUSELOECHER) {
    const quer = l.achse === 'x', mitte = (l.von + l.bis) / 2, x = quer ? MAUER.x : mitte, z = quer ? mitte : MAUER.z, a = h[quer ? (z < MAUER.z ? 'schlafzimmer' : 'wohnzimmer') : x < MAUER.x ? 'wohnzimmer' : 'kueche'];
    const lang = l.bis - l.von + 2 * LOCHRAND, [b, t] = quer ? [MAUER.dicke, lang] : [lang, MAUER.dicke];
    krone(a, x - b / 2, x + b / 2, z - t / 2, z + t / 2);
    // Gestrichelt wie auf einem Bauplan: Hier läuft unter der Schnittfläche ein Gang hindurch.
    a.k.an(a.krone, () => a.k.bei(amBoden(x, SCHNITT + 0.02, z, quer ? R : 0), () => { for (const s of [-1, 1]) for (const y of [-0.42, 0, 0.42]) a.k.zug([[s * 0.55, y - 0.13], [s * 0.55, y + 0.13]], FARBE.tinte, 3.4, 0); }));
  }
  for (const t of TUEREN) for (const [bei, dreh] of [[t.von, 0], [t.bis, Math.PI]] as const) {
    const quer = t.achse === 'x', x = quer ? MAUER.x : bei, z = quer ? bei : MAUER.z;
    // Die Stirnseite schaut in die Türöffnung.
    const a = h[quer ? (z < MAUER.z ? 'schlafzimmer' : 'wohnzimmer') : x < MAUER.x ? 'wohnzimmer' : 'kueche'];
    a.k.bei(lage(x, 0, z, quer ? dreh : R + dreh), () => a.k.bei(lage(-HALBMAUER, 0, 0), () => feld(a, 0, MAUER.dicke, 0, TUERHOEHE, { ...LEISTE, linie: 1.2 })));
  }
}

/** Ein Stück Fassade, von außen gesehen: x nach rechts, `l` lang. */
export function fassade(a: Abteil, m: ReturnType<typeof lage>, l: number, auf: readonly Loch[] = []): void {
  const { k } = a, pappe: Anstrich = { farbe: '#e2c79a', muster: 'pappe', gross: 3 };
  k.bei(m, () => {
    let ab = 0;
    for (const o of [...auf, { a: l, b: l, unten: 0, oben: 0 }]) {
      feld(a, ab, o.a, -0.05, MAUER.hoehe, pappe);
      if (o.b > o.a) { feld(a, o.a, o.b, -0.05, o.unten, pappe); feld(a, o.a, o.b, o.oben, MAUER.hoehe, pappe); }
      ab = o.b;
    }
    for (const x of [0, l]) senkrecht(a, x, 0, MAUER.hoehe, 0.02);
    // Bretterfugen.
    k.an(a.wand, () => { for (const y of [2.6, 5.2, 7.8, 10.4]) {
      // Durch das Rolltor und den Tunnel schaut man hindurch, davor hinge die Fuge in der Luft.
      const tor = auf.find((o) => (o.art === 'rolltor' || o.art === 'gang') && y > o.unten && y < o.oben);
      for (const [von, bis] of tor ? [[0, tor.a], [tor.b, l]] as const : [[0, l]] as const) k.linie([von, y, 0.01], [bis, y, 0.01], 1);
    } });
  });
}
/** Fassade zum Garten, dazu die Schnittfläche der Außenwand. */
function aussen(h: Haus): void {
  const { x0, x1, z0, z1 } = INNEN, d = AUSSENWAND, a = h.garten, { k } = a;
  const stelle = (m: ReturnType<typeof lage>, l: number, auf: readonly Loch[]): void => fassade(a, m, l, auf);
  stelle(lage(x1 + d, 0, z0 - d, Math.PI), x1 - x0 + 2 * d, loecher('z', z0, x0, x1, (w) => x1 + d - w));
  // Dazwischen stehen Bad, Heizraum und Terrarienraum.
  stelle(lage(x0 - d, 0, z1 + d), BAD.x0 - x0, []);
  stelle(lage(TERRARIENRAUM.x1 + d, 0, z1 + d), x1 - TERRARIENRAUM.x1, []);
  stelle(lage(x0 - d, 0, z0 - d, -R), z1 - z0 + 2 * d, loecher('x', x0, z0, z1, (w) => w - z0 + d));
  // Rechts steht ab hier die Garage, bis über die Ecke hinaus.
  const ab = GARAGE.z0 - d;
  stelle(lage(x1 + d, 0, ab, R), ab - z0 + d, loecher('x', x1, z0, ab, (w) => ab - w));
  // Laibungen der Ausgänge und Gartentüren in der Wand und die Krone.
  const tief: Anstrich = { farbe: '#8d6a4b', muster: 'pappe' };
  for (const o of OEFFNUNGEN.filter((e) => e.art === 'ausgang' || e.art === 'garten')) {
    const nord = o.achse === 'z', m = nord ? lage(0, 0, z0) : o.bei === x0 ? lage(x0, 0, 0, R) : lage(x1, 0, 0, -R), s = nord ? 1 : o.bei === x0 ? -1 : 1;
    k.bei(m, () => { for (const [w, dreh] of [[o.von, R], [o.bis, -R]] as const) k.bei(lage(s * w, 0, 0, s * dreh), () => k.bei(lage(dreh * s > 0 ? 0 : -d, 0, 0), () => feld(a, 0, d, o.unten, o.oben, tief))); });
  }
  k.an(a.krone, () => {
    const kante = (r: Kanten): void => k.bei(amBoden(0, SCHNITT, 0), () => k.blatt(alsUmriss(r), SCHNITTKANTE));
    kante({ x0: x0 - d, x1: x1 + d, z0: z0 - d, z1: z0 }); kante({ x0: x0 - d, x1: TERRARIENTUER.von, z0: z1, z1: z1 + d }); kante({ x0: TERRARIENTUER.bis, x1: x1 + d, z0: z1, z1: z1 + d });
    kante({ x0: x0 - d, x1: x0, z0, z1 }); kante({ x0: x1, x1: x1 + d, z0, z1 });
    // Hier langt das Alien in den Garten: ein farbiger Streifen mit Pfeilen hinaus.
    for (const t of GARTENTUEREN) {
      const mitte = (t.von + t.bis) / 2, quer = t.bei + (t.seite * d) / 2, [x, zz, dreh] = t.achse === 'z' ? [mitte, quer, 0] : [quer, mitte, t.seite < 0 ? R : -R];
      k.bei(amBoden(x, SCHNITT + 0.02, zz, dreh), () => {
        k.blatt(kasten(t.bis - t.von, d), { farbe: FARBE.laub, muster: 'stift', linie: 1.4 });
        for (let w = -(t.bis - t.von) / 2 + 1; w < (t.bis - t.von) / 2; w += 1.4) k.zug([[w - 0.3, -0.12], [w, 0.16], [w + 0.3, -0.12]], FARBE.creme, 5, 0.008);
      });
    }
  });
}

// ---------------------------------------------------------------- Boden

/** `r` ohne `loch`, in höchstens vier Stücken. */
function ohne(r: Kanten, loch: Kanten): Kanten[] {
  if (loch.x0 >= r.x1 || loch.x1 <= r.x0 || loch.z0 >= r.z1 || loch.z1 <= r.z0) return [r];
  const z0 = Math.max(r.z0, loch.z0), z1 = Math.min(r.z1, loch.z1);
  return [{ ...r, z1: z0 }, { ...r, z0: z1 }, { x0: r.x0, x1: loch.x0, z0, z1 }, { x0: loch.x1, x1: r.x1, z0, z1 }].filter((e) => e.x1 - e.x0 > 0.01 && e.z1 - e.z0 > 0.01);
}
/** `frei`: Dort liegt etwas darauf, etwa ein Teppich. Fugen und Nägel zeichneten sich sonst hindurch, denn Striche liegen immer eine Spur vor ihrer Fläche. */
function dielen(k: Bastler, z: Zufall, f: Kanten, toene: readonly string[], breit: number, lang: number, frei: readonly Kanten[] = []): void {
  const reihen = Math.round((f.z1 - f.z0) / breit), b = (f.z1 - f.z0) / reihen, fuge = 0.03;
  k.bei(amBoden(0, 0, 0), () => {
    k.blatt(alsUmriss(f), { farbe: FARBE.loch }, [], -0.03);
    for (let r = 0; r < reihen; r++) for (let x = f.x0 - ((r * lang * 0.37) % lang); x < f.x1; x += lang) {
      const d: Kanten = { x0: Math.max(f.x0, x) + fuge, x1: Math.min(f.x1, x + lang) - fuge, z0: f.z0 + r * b + fuge, z1: f.z0 + (r + 1) * b - fuge }, farbe = toene[Math.floor(z() * toene.length)]!, dreh = z();
      if (d.x1 - d.x0 < 0.3) continue;
      for (const s of frei.reduce<Kanten[]>((l, loch) => l.flatMap((e) => ohne(e, loch)), [d])) {
        k.blatt(alsUmriss(s), { farbe, muster: 'dielen', gross: 3 });
        for (const e of ['z0', 'z1'] as const) if (s[e] === d[e]) k.zug([[s.x0, -s[e]], [s.x1, -s[e]]], FARBE.holzTief, 0.9, 0);
        for (const e of ['x0', 'x1'] as const) if (s[e] === d[e]) {
          k.zug([[s[e], -s.z0], [s[e], -s.z1]], FARBE.holzTief, 0.9, 0);
          // An jedem Ende ein Nagel, so groß wie eine Hand.
          if (s.z0 === d.z0 && s.z1 === d.z1) k.bei(lage(s[e] + (e === 'x0' ? 0.35 : -0.35), -(s.z0 + s.z1) / 2, 0.008, 0, 0, dreh), () => k.blatt(kasten(0.15, 0.15), { farbe: '#7d6a50' }));
        }
      }
    }
  });
}
function kacheln(k: Bastler, f: Kanten, seite: number, toene: readonly [string, string], fugen = '#8f9d97', strich = '#7f8d88'): void {
  const n = Math.round((f.x1 - f.x0) / seite), m = Math.round((f.z1 - f.z0) / seite), b = (f.x1 - f.x0) / n, t = (f.z1 - f.z0) / m, fuge = 0.035;
  k.bei(amBoden(0, 0, 0), () => {
    k.blatt(alsUmriss(f), { farbe: fugen }, [], -0.03);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      k.blatt(alsUmriss({ x0: f.x0 + i * b + fuge, x1: f.x0 + (i + 1) * b - fuge, z0: f.z0 + j * t + fuge, z1: f.z0 + (j + 1) * t - fuge }), { farbe: toene[(i + j) % 2]!, muster: 'papier', gross: 2, linie: 0.8, linienfarbe: strich });
    }
  });
}
/** Ein Teppich mit Rand und Fransen an den schmalen Seiten. */
function teppich(k: Bastler, f: Kanten, farbe: string, rand: string, streifen: string): void {
  const x = (f.x0 + f.x1) / 2, z = (f.z0 + f.z1) / 2, b = f.x1 - f.x0, t = f.z1 - f.z0;
  k.bei(amBoden(x, 0.012, z), () => {
    k.blatt(kasten(b, t), { farbe: rand, muster: 'stoff', gross: 2.4, linie: 1.1 });
    k.blatt(kasten(b - 1.1, t - 1.1), { farbe, muster: 'stoff', gross: 2.4, linie: 0.9 }, [], 0.006);
    k.zug(kasten(b - 1.9, t - 1.9), streifen, 8, 0.01, true);
    for (let i = 0; i <= Math.round(b / 0.6); i++) for (const s of [-1, 1]) k.zug([[-b / 2 + 0.15 + (i * (b - 0.3)) / Math.round(b / 0.6), (s * t) / 2], [-b / 2 + 0.15 + (i * (b - 0.3)) / Math.round(b / 0.6) + (i % 2 ? 0.05 : -0.05), s * (t / 2 + 0.4)]], rand, 6, 0);
  });
}

/** Schnee und Lachen: Hier hinterlässt man Spuren. Sie sind so groß wie im Kern, sonst klebte Farbe an jemandem, der daran vorbeilief. */
function flecken(h: Haus, z: Zufall, ecken: number): void {
  const n = ecken * 2;
  for (const [nr, s] of SCHNEE.entries()) {
    const { k, boden } = nr === 0 ? h.kueche : h.schlafzimmer;
    k.an(boden, () => {
      k.bei(amBoden(s.x, 0.02, s.z), () => {
        k.blatt(klecks(s, 1.01, n, z, 0.07), { farbe: '#c3d8e2', muster: 'papier', linie: 1, linienfarbe: '#8fb0c4' });
        k.blatt(klecks(s, 0.95, n, z, 0.08), { farbe: '#f4fafc', muster: 'papier', licht: [0.12, 0.2] }, [], 0.008);
        // Funkeln.
        for (let i = 0; i < 18; i++) { const w = z() * 6.28, r = Math.sqrt(z()) * 0.85, x = Math.cos(w) * s.rx * r, y = Math.sin(w) * s.rz * r; for (const d of [0, 1]) k.linie([x - 0.1 * (1 - d), y - 0.1 * d, 0.014], [x + 0.1 * (1 - d), y + 0.1 * d, 0.014], 1.8, '#a9c3cf'); }
      });
      for (let i = 0; i < 9; i++) {
        const w = (i / 9) * 6.28 + z() * 0.5, g = 0.18 + z() * 0.24, x = s.x + Math.cos(w) * s.rx * 0.98, zz = s.z + Math.sin(w) * s.rz * 0.98;
        // Vor einem Loch liegt kein Klumpen: Dort will man hineinspringen.
        if (LOECHER.every((l) => Math.hypot(l.x - x, l.z - zz) > 1.4 + g)) k.bei(lage(x, 0, zz), () => k.kugel(g, Math.min(8, ecken), { farbe: '#f7fbfd', muster: 'papier', linie: 0.8, linienfarbe: '#a9c3cf' }, g * 0.45));
      }
    });
  }
  for (const l of LACHEN) {
    const farbe = SPURFARBEN[l.farbe as 1 | 2 | 3], mehl = l.farbe === 3, { k, boden } = mehl ? h.kueche : h.flur;
    k.an(boden, () => k.bei(amBoden(l.x, 0.026, l.z), () => {
      k.blatt(klecks(l, 1.02, n, z, mehl ? 0.05 : 0.14), { farbe, muster: mehl ? 'papier' : 'stift', linie: 1, linienfarbe: mehl ? FARBE.pappe : FARBE.tinte });
      // Ein Glanz am Rand, sonst sieht Farbe aus wie ein Loch.
      if (!mehl) k.bogen(0, 0, Math.min(l.rx, l.rz) * 0.72, '#ffffff', 3, 1.7, 2.8, 8);
      for (let i = 0; i < 6; i++) { const w = z() * 6.28, r = 1.06 + z() * 0.14; k.blatt(kreis(0.06 + z() * 0.09, 7).map(([x, y]) => [x + Math.cos(w) * l.rx * r, y + Math.sin(w) * l.rz * r] as const), { farbe, linie: 0.7 }); }
    }));
  }
}

function boeden(h: Haus, z: Zufall): void {
  const auf = (r: Zimmer, bau: (k: Bastler, f: Kanten) => void): void => { const { k, boden } = h[r]; k.an(boden, () => bau(k, RAUM[r])); };
  auf('wohnzimmer', (k, f) => {
    dielen(k, z, f, ['#cf9f72', '#c79668', '#d6a97e', '#cb9a6c'], 1.32, 9.6, [TEPPICH, KARTON]);
    teppich(k, TEPPICH, '#5f8f9c', FARBE.creme, FARBE.senf);
  });
  auf('kueche', (k, f) => kacheln(k, f, 2.2, ['#eef1e6', '#a5c7c1']));
  auf('schlafzimmer', (k, f) => k.bei(amBoden(0, 0, 0), () => {
    // Auslegeware mit einem hellen Saum aus Garn.
    k.blatt(alsUmriss(f), { farbe: '#b3a0c4', muster: 'flausch' });
    k.blatt(kreis(1, 36).map(([x, y]): P2 => [x * 6.6 + 21, y * 5.4 - 12.6]), { farbe: FARBE.creme, muster: 'flausch', linie: 1.1 }, [], 0.01);
    k.blatt(kreis(1, 36).map(([x, y]): P2 => [x * 5.9 + 21, y * 4.7 - 12.6]), { farbe: '#d98f8a', muster: 'flausch', linie: 0.9 }, [], 0.016);
    k.blatt(kreis(1, 32).map(([x, y]): P2 => [x * 3.7 + 21, y * 2.8 - 12.6]), { farbe: '#efd9a4', muster: 'flausch', linie: 0.9 }, [], 0.022);
  }));
  // Im Flur helle Dielen, damit man die Farbe darauf sieht.
  auf('flur', (k, f) => dielen(k, z, f, ['#ded6c4', '#d5ccb8', '#e6dfce'], 1.5, 11.4));
  auf('terrarien', (k, f) => kacheln(k, f, 2.8, ['#57506f', '#625a7d'], '#3f3a55', '#453f5c'));
  // Schwellen in den Türen. An ihnen sieht das Alien auch von oben, wo es hindurchgeht.
  for (const t of TUEREN) {
    const quer = t.achse === 'x', mitte = (t.von + t.bis) / 2, x = quer ? MAUER.x : mitte, zz = quer ? mitte : MAUER.z, { k, boden } = h[quer ? (zz < MAUER.z ? 'schlafzimmer' : 'wohnzimmer') : x < MAUER.x ? 'wohnzimmer' : 'kueche'];
    k.an(boden, () => k.bei(amBoden(x, 0.013, zz, quer ? R : 0), () => {
      k.blatt(kasten(t.bis - t.von, MAUER.dicke + 0.1), { ...HOLZ, farbe: '#a86f43', gross: 3, linie: 1.3 });
      for (const s of [-1, 1]) k.zug([[(t.von - t.bis) / 2, s * (MAUER.dicke / 2 - 0.1)], [(t.bis - t.von) / 2, s * (MAUER.dicke / 2 - 0.1)]], FARBE.senf, 5, 0.006);
    }));
  }
}

// ---------------------------------------------------------------- Wandschmuck

/** Über dem Schuhregal hängt, was man draußen anzieht: Mantel, Schal, Mütze und Schirm. Es endet über den Köpfen derer, die auf dem Regal stehen. */
function garderobe({ k, oben }: Abteil): void {
  k.an(oben, () => k.bei(lage(57.6, 0, RAUM.flur.z0), () => {
    k.bei(lage(0, 9.6, 0.12), () => k.brett(6.4, 0.7, 0.24, { ...HOLZ, gross: 3, linie: 1.4 }));
    k.bei(lage(0, 10.3, 0.7), () => k.brett(6.4, 0.24, 1.4, { ...HOLZ, gross: 3, linie: 1.4 }));
    for (const x of [-2.5, -0.9, 0.8, 2.4]) k.schlauch([[x, 9.95, 0.24], [x, 9.9, 0.7], [x, 10.15, 0.8]], 0.08, 5, { farbe: FARBE.senf, linie: 1 });
    // Jedes pendelt für sich an seinem Haken.
    const amHaken = (x: number, y: number, tief: number, weit: number, hoch: number): Los => ({ art: 'haengt', ort: { x: 57.6 + x, y, z: RAUM.flur.z0 + tief }, weit, hoch });
    const stueck = (x: number, tief: number, umriss: readonly P2[], a: Anstrich, mehr: () => void = () => undefined): void => lose(k, oben, amHaken(x, 9.9, tief, 1.2, 4.2), () => k.bei(lage(x, 9.9, tief), () => { k.platte(umriss, 0.22, { ...a, linie: 1.4 }, a, a); mehr(); }));
    stueck(-2.3, 0.66, [[0, 0], [0.7, -0.5], [1.15, -2.4], [0.8, -2.5], [0.62, -1.5], [0.86, -4.2], [-0.86, -4.2], [-0.62, -1.5], [-0.8, -2.5], [-1.15, -2.4], [-0.7, -0.5]], { farbe: '#5f82a8', muster: 'stoff', gross: 4 }, () => { k.zug([[0, -0.3], [0, -4.1]], FARBE.tinte, 1.6, 0.01); for (const y of [-1, -1.8, -2.6, -3.4]) k.bei(lage(0.16, y, 0.012), () => k.blatt(kreis(0.1, 8), { farbe: FARBE.senf, linie: 0.8 })); });
    stueck(-0.1, 0.6, [[-0.3, 0], [0.3, 0], [0.42, -3.6], [0.1, -3.6], [0, -1.2], [-0.12, -2.9], [-0.44, -2.9]], { farbe: '#dba63c', muster: 'karo', gross: 1.4 });
    // Der Schirm ist zu, sein Griff hängt am Haken.
    lose(k, oben, amHaken(1.76, 10, 0.62, 0.5, 4.6), () => k.bei(lage(1.6, 0, 0.62), () => { k.drehkoerper([[0, 5.4], [0.06, 5.5], [0.34, 8.4], [0.1, 8.7]], 8, { farbe: '#c2604f', muster: 'stift', linie: 1.3 }); k.schlauch([[0, 8.6, 0], [0, 9.8, 0], [0.16, 10, 0], [0.34, 9.8, 0]], 0.07, 5, { farbe: FARBE.holzTief, linie: 1 }); }));
    lose(k, oben, amHaken(2.4, 9.9, 0.7, 0.8, 1.7), () => k.bei(lage(2.5, 9, 0.7), () => { k.kugel(0.7, 9, { farbe: '#a9557a', muster: 'stoff', gross: 3, linie: 1.3 }, 0.62); k.bei(lage(0, -0.68, 0), () => k.drehkoerper([[0.72, 0], [0.76, 0.34], [0.7, 0.4]], 9, { farbe: FARBE.creme, muster: 'stoff', gross: 3, linie: 1.2 })); }));
  }));
}

/** Bilder hängen für das Alien auf Augenhöhe, für den Menschen also hoch oben: Er sieht vor allem den Rahmen von unten. */
function schmuck(h: Haus): void {
  const an = (r: Zimmer, x: number, y: number, z: number, dreh: number, bau: (k: Bastler) => void): void => { const { k, oben } = h[r]; k.an(oben, () => k.bei(lage(x, y, z, dreh), () => bau(k))); };
  // Es hängt an einem Nagel in der Mitte der Oberkante: Bebt es, pendelt es.
  const bild = (r: Zimmer, x: number, z: number, dreh: number, b: number, hh: number, muster: Muster, farbe: string, y = 3.4): void => { const { k, oben } = h[r], d = 0.42; lose(k, oben, { art: 'haengt', ort: { x, y: y + hh + d, z }, dreh, weit: b / 2 + d, hoch: hh + 2 * d, klirrt: true }, () => k.bei(lage(x, y + hh / 2, z, dreh), () => {
    for (const s of [-1, 1]) { k.bei(lage((s * (b + d)) / 2, -hh / 2 - d, 0.13), () => k.brett(d, hh + 2 * d, 0.26, { farbe, muster: 'tischholz', linie: 1.3 })); k.bei(lage(0, (s * (hh + d)) / 2 - d / 2, 0.13), () => k.brett(b, d, 0.26, { farbe, muster: 'tischholz', linie: 1.3 })); }
    k.blatt(kasten(b, hh), { muster, linie: 1 }, [], 0.08);
  })); };
  const { wohnzimmer: w, kueche: q, schlafzimmer: s, flur: e } = RAUM;
  bild('wohnzimmer', w.x0, 43.3, R, 4.2, 4.2, 'wirDrei', FARBE.holzTief);
  bild('wohnzimmer', 11.8, w.z1, Math.PI, 5, 3.4, 'heftseite', FARBE.pflaume, 6.4);
  bild('wohnzimmer', 25.3, w.z1, Math.PI, 3.6, 3.6, 'herz', FARBE.senf, 6);
  // Rechts davon bleibt die Wand frei: Dort purzeln die Gummimännchen (gummimaennchen.ts).
  bild('wohnzimmer', 10.4, w.z0, 0, 4.4, 3.4, 'wirDrei', FARBE.terrakotta, 7);
  bild('kueche', 44, q.z1, Math.PI, 3.4, 3.4, 'herz', FARBE.blaugrau);
  bild('kueche', 64.4, q.z1, Math.PI, 4.6, 3.8, 'heftseite', FARBE.terrakotta, 6.3);
  bild('schlafzimmer', s.x0, 10.6, R, 3.2, 3.2, 'herz', FARBE.creme, 4);
  bild('schlafzimmer', 30.4, s.z0, 0, 3.6, 3.6, 'wirDrei', FARBE.senf);
  bild('schlafzimmer', 14, s.z1, Math.PI, 4.4, 3.6, 'wirDrei', FARBE.creme, 3.8);
  bild('flur', 58.5, e.z1, Math.PI, 5, 4, 'heftseite', FARBE.holzTief);
  bild('flur', 40, e.z1, Math.PI, 3.2, 3.2, 'herz', FARBE.holzTief, 4);
  // Steckdosen: so groß wie ein halber Mensch, ein Stück über der Leiste.
  const dose = (r: Zimmer, x: number, z: number, dreh: number): void => an(r, x, 1.75, z, dreh, (k) => {
    k.bei(lage(0, -0.55, 0.05), () => k.brett(1.1, 1.1, 0.1, { farbe: FARBE.creme, muster: 'papier', linie: 1.3 }));
    k.bei(lage(0, 0, 0.104), () => { k.blatt(kreis(0.42, 16), { farbe: '#e2d8c4', linie: 1.1 }); for (const d of [-0.16, 0.16]) k.bei(lage(d, 0, 0.006), () => k.blatt(kreis(0.075, 8), { farbe: FARBE.tinte })); });
  });
  dose('wohnzimmer', 30.8, w.z0, 0); dose('wohnzimmer', w.x0, 33.6, R); dose('kueche', 56.6, q.z0, 0); dose('kueche', q.x0, 29, R); dose('kueche', 63, q.z1, Math.PI);
  dose('schlafzimmer', s.x1, 18.6, -R); dose('schlafzimmer', s.x0, 17.4, R); dose('flur', e.x0, 18.4, R);
}

/**
 * Woran das Alien repariert, wenn etwas kaputtgeht (STATIONEN): Herd und Lampe sind Möbel, alles andere kommt hier dazu. Dagegen stößt
 * niemand, also hängt es flach an der Wand oder liegt flach am Boden. Was über dem Schnitt hängt, sieht nur der Mensch; für das Alien
 * liegt deshalb an jeder Station auch etwas am Boden, an dem man sie von oben erkennt.
 */
function stationen(h: Haus): void {
  const { k, fest, boden, oben } = h.flur, x = STATIONEN.kabel.x - 1.55, blech: Anstrich = { farbe: '#8fa3a8', muster: 'stift', linie: 1.4 }, kabel = [FARBE.terrakotta, FARBE.senf, FARBE.laub] as const;
  // Einen Zentimeter unter dem Schnitt geteilt: Genau darauf endet daneben der Rahmen der Haustür.
  k.an(fest, () => k.bei(lage(x, 0.5, 0.14), () => k.brett(2.3, SCHNITT - 0.51, 0.28, blech)));
  k.an(oben, () => k.bei(lage(x, SCHNITT - 0.01, 0.14), () => {
    k.brett(2.3, 3.3, 0.28, blech);
    k.bei(lage(0, 3.3, 0), () => k.brett(0.5, MAUER.hoehe - SCHNITT - 4, 0.2, { ...blech, farbe: FARBE.creme }));
    k.bei(lage(0, 0, 0.145), () => {
      k.bei(lage(0, 2.3, 0), () => { k.blatt(kreis(0.72, 3).map(([a, b]): P2 => [-b, a]), { farbe: FARBE.senf, linie: 1.5 }); k.blatt([[0.1, 0.42], [-0.2, -0.02], [-0.02, -0.02], [-0.1, -0.3], [0.2, 0.1], [0.02, 0.1]], { farbe: FARBE.tinte }, [], 0.008); });
      for (const [i, farbe] of kabel.entries()) k.bei(lage((i - 1) * 0.6, 0.35, 0), () => { k.blatt(kasten(0.42, 0.8).map(([a, b]): P2 => [a, b + 0.4]), { farbe: FARBE.creme, linie: 1.2 }); k.bei(lage(0, i === 1 ? 0.12 : 0.44, 0.06), () => k.brett(0.24, 0.26, 0.12, { farbe, linie: 1 })); });
    });
  }));
  k.an(boden, () => {
    // Die Kabel hängen heraus: Das ist es, was das Alien von oben sieht.
    for (const [i, farbe] of kabel.entries()) {
      const w = x + (i - 1) * 0.6, weit = 2.4 + i * 0.7;
      k.schlauch([[w, 0.62, 0.3], [w, 0.1, 0.42], [w + 0.3 * (i - 1), 0.06, 1.1], [w + 0.5, 0.06, weit * 0.7], [w + 0.2 + 0.3 * i, 0.06, weit]], 0.065, 5, { farbe, linie: 1 });
      k.bei(lage(w + 0.2 + 0.3 * i, 0, weit), () => k.quader(0.3, 0.14, 0.34, { farbe: FARBE.creme, linie: 1.1 }));
    }
  });
  // Frische Wäsche neben dem Bett: zwei Ringelsocken, jede so lang wie drei Menschen.
  const { k: s, boden: teppichboden } = h.schlafzimmer, { x: sx, z: sz } = STATIONEN.socken;
  s.an(teppichboden, () => { for (const [dx, dz, dreh, farbe, ringel] of [[0.5, 0.5, 0.5, '#7fa7b4', FARBE.creme], [-1.7, 0.2, -0.35, FARBE.terrakotta, FARBE.senf]] as const) s.bei(amBoden(sx + dx, 0.028, sz + dz, dreh), () => {
    s.blatt([[-0.5, 1.5], [0.5, 1.5], [0.48, -0.2], [0.62, -0.62], [1.3, -0.86], [1.56, -1.18], [1.36, -1.52], [0.5, -1.56], [-0.2, -1.4], [-0.54, -0.9]], { farbe, muster: 'stoff', gross: 2, linie: 1.3 });
    for (const y of [1.18, 0.7, 0.22]) s.blatt(kasten(0.97, 0.22).map(([a, b]): P2 => [a, b + y]), { farbe: ringel, muster: 'stoff', gross: 2 }, [], 0.008);
    s.blatt([[1.06, -0.8], [1.3, -0.86], [1.56, -1.18], [1.36, -1.52], [1.0, -1.53]], { farbe: ringel, muster: 'stoff', gross: 2, linie: 0.8 }, [], 0.008);
  }); });
  rohrUndTonnen(h);
  katze(h);
  tellerUndBuecher(h);
  taschenlampe(h);
}

/** Ausgeschnittene Pappe, die auf dem Boden liegt. */
const liegt = (k: Bastler, x: number, z: number, dreh: number, umriss: readonly P2[], a: Anstrich, mehr: () => void = () => undefined, dick = 0.12): void =>
  k.bei(amBoden(x, dick + 0.006, z, dreh), () => { k.platte(umriss, dick, a, a, { ...a, muster: 'pappe', linie: 0 }); mehr(); });
const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const FLASCHE: readonly P2[] = [[-0.34, -1], [0.34, -1], [0.34, 0.2], [0.14, 0.55], [0.14, 1.05], [-0.14, 1.05], [-0.14, 0.55], [-0.34, 0.2]];
const FISCH: readonly P2[] = [[-0.62, 0.3], [-0.4, 0], [-0.62, -0.3], [-0.2, -0.08], [0.2, -0.24], [0.56, 0], [0.2, 0.24], [-0.2, 0.08]];
const mal = (p: readonly P2[], f: number): P2[] => p.map(([a, b]): P2 => [a * f, b * f]);

function rohrUndTonnen(h: Haus): void {
  const { k, fest, boden, oben } = h.kueche, { x: rx, z: rz } = STATIONEN.rohr, metall = papp('#c3cfd2'), muffe = papp(FARBE.senf, 1.1), zeile = 63.44;
  k.an(boden, () => {
    // Ein Bogen und ein gerades Stück vom geplatzten Rohr, dazu die Zange.
    liegt(k, rx + 1.5, rz - 1.3, 0.3, [[-0.9, -0.35], [0.35, -0.35], [0.35, 0.9], [-0.35, 0.9], [-0.35, 0.35], [-0.9, 0.35]], metall, () => { for (const [x, y, b, t] of [[-0.86, 0, 0.26, 0.94], [0, 0.86, 0.94, 0.26]] as const) k.blatt(kasten(b, t).map(([c, d]): P2 => [c + x, d + y]), muffe, [], 0.008); });
    liegt(k, rx + 0.3, rz - 1.9, -0.5, kasten(0.7, 1.5), metall, () => k.blatt(kasten(0.94, 0.26), muffe, [], 0.008));
    liegt(k, rx + 1.7, rz + 1.2, 1.1, [[-0.16, -1.3], [0.16, -1.3], [0.16, 0.5], [0.5, 0.8], [0.42, 1.25], [0.16, 0.95], [-0.16, 0.95], [-0.42, 1.25], [-0.5, 0.8], [-0.16, 0.5]], papp(FARBE.terrakotta));
  });
  k.an(oben, () => {
    // Der Schrank unter der Spüle steht offen. Das mittlere Stück vom Rohr darin ist beweglich (sabotage/laser.ts): Es bricht heraus, wenn der Laser trifft.
    k.bei(lage(zeile, 0, rz, -R), () => {
      k.blatt([[-1.15, 0.6], [1.15, 0.6], [1.15, 4.5], [-1.15, 4.5]], { farbe: '#4a3a3c', linie: 1.6 });
      for (const [p, a] of [[[[-0.26, 3.1], [0.26, 3.1], [0.26, 4.4], [-0.26, 4.4]], metall], [[[-1.05, 0.9], [0.26, 0.9], [0.26, 2.1], [-0.26, 2.1], [-0.26, 1.42], [-1.05, 1.42]], metall]] as const) k.blatt(p, a, [], 0.02);
    });
    // Der Hahn über dem Becken.
    k.schlauch([[67.2, 5.5, rz], [67.2, 7, rz], [66.9, 7.4, rz], [66.4, 7.4, rz], [66.2, 6.9, rz]], 0.15, 6, metall);
  });

  // Zwei Tonnen zwischen Kühlschrank und Tür: rund für Glas, eckig für Papier, wie im Minispiel.
  const z0 = RAUM.kueche.z0, { x: mx, z: mz } = STATIONEN.muell;
  for (const [x, farbe, glas] of [[42.9, FARBE.blaugrau, true], [44.75, FARBE.senf, false]] as const) {
    // Einen Zentimeter über dem Schnitt geteilt: Darauf endet daneben der Türrahmen.
    k.an(fest, () => k.bei(lage(x, 0, z0 + 0.17), () => k.brett(1.5, SCHNITT + 0.01, 0.34, papp(farbe, 1.4))));
    k.an(oben, () => k.bei(lage(x, SCHNITT, z0 + 0.17), () => {
      k.bei(lage(0, 0.01, 0), () => k.brett(1.5, 1.59, 0.34, papp(farbe, 1.4)));
      // Der Deckel sitzt nur lose obenauf.
      lose(k, oben, { art: 'steht', ort: { x, y: SCHNITT + 1.6, z: z0 + 0.17 }, weit: 0.75, tief: 0.17, hoch: 0.8 }, () => { if (glas) k.bei(lage(0, 1.6, 0.17), () => { k.platte(kreis(0.75, 12).filter(([, b]) => b > -0.01), 0.34, papp(farbe, 1.4), papp(farbe), papp(farbe)); k.bei(lage(0, 0.3, 0), () => k.blatt(kreis(0.24, 10), { farbe: FARBE.tinte }, [], 0.01)); });
      else k.bei(lage(0, 1.6, 0.02), () => { k.brett(1.7, 0.3, 0.4, papp('#b98525', 1.4)); k.bei(lage(0, 0.15, 0.206), () => k.blatt(kasten(1.1, 0.12), { farbe: FARBE.tinte })); }); });
      k.bei(lage(0, 0.72, 0.176), () => { k.blatt(kreis(0.6, 14), { farbe: FARBE.creme, linie: 1.3 }); k.blatt(glas ? mal(FLASCHE, 0.42) : [[-0.27, -0.38], [0.27, -0.38], [0.27, 0.18], [0.07, 0.38], [-0.27, 0.38]], { farbe: glas ? '#9fd0c8' : '#ffffff', linie: 1.2 }, [], 0.01); });
    }));
  }
  k.an(boden, () => {
    liegt(k, mx - 1.5, mz - 1.4, 0.8, FLASCHE, papp('#9fd0c8'), () => k.blatt(kasten(0.66, 0.5).map(([a, b]): P2 => [a, b - 0.4]), { farbe: FARBE.creme, linie: 1 }, [], 0.008));
    liegt(k, mx + 0.6, mz - 1.8, -0.3, kasten(1.2, 1.5), { farbe: FARBE.creme, muster: 'papier', linie: 1.2 }, () => { k.blatt(kasten(0.9, 0.24).map(([a, b]): P2 => [a, b + 0.46]), { farbe: FARBE.tinte }, [], 0.008); for (const y of [0.1, -0.15, -0.4]) k.zug([[-0.45, y], [0.45, y]], FARBE.tinte, 1.4, 0.008); }, 0.05);
  });
}

function katze(h: Haus): void {
  // Gefüttert wird bei den Terrarien. Sie lehnt dort an der hinteren Wand, zwischen Futtertisch und Aquarium: Ungefähr dahin schaut das Alien von seiner Station aus.
  const { k, fest, boden, oben } = h.terrarien, { x, z } = STATIONEN.katze, ort = { x: 45.8, z: TERRARIENRAUM.z1 - 0.22 }, fell = papp('#e39a4a', 1.5), hell: Anstrich = { farbe: FARBE.creme }, wand = lage(ort.x, 0, ort.z, Math.PI);
  // Aus Pappe an die Wand gelehnt, der Napf davor.
  k.an(fest, () => k.bei(wand, () => { k.platte([[-1, 0], [1, 0], [0.92, SCHNITT], [-0.92, SCHNITT]], 0.2, fell, fell, fell); k.blatt([[-0.42, 0.02], [0.42, 0.02], [0.4, SCHNITT - 0.02], [-0.4, SCHNITT - 0.02]], hell, [], 0.008); }));
  k.an(oben, () => k.bei(wand, () => {
    k.platte([[-0.92, SCHNITT], [0.92, SCHNITT], [0.6, 2], [-0.6, 2]], 0.2, fell, fell, fell);
    k.blatt([[-0.4, SCHNITT], [0.4, SCHNITT], [0.2, 1.5], [-0.2, 1.5]], hell, [], 0.008);
    // Der Kopf sitzt lose auf dem Hals.
    lose(k, oben, { art: 'haengt', ort: { ...ort, y: 1.9 }, dreh: Math.PI, weit: 1.2, hoch: -1.8 }, () => { k.platte([[-0.7, 1.75], [0.7, 1.75], [1.02, 2.2], [1.02, 2.8], [0.94, 3.6], [0.42, 3.2], [-0.42, 3.2], [-0.94, 3.6], [-1.02, 2.8], [-1.02, 2.2]], 0.22, fell, fell, fell);
    for (const s of [-1, 1]) {
      k.bei(lage(s * 0.42, 2.62, 0.01), () => { k.blatt(kreis(0.22, 10), { farbe: '#ffffff', linie: 1.2 }); k.blatt(kreis(0.11, 8), { farbe: FARBE.tinte }, [], 0.008); });
      for (const y of [2.1, 2.3]) k.zug([[s * 0.55, y], [s * 1.15, y + (y - 2.2) * 0.8]], FARBE.tinte, 1.6, 0.012);
    }
    k.blatt([[0, 2.22], [0.12, 2.36], [-0.12, 2.36]], { farbe: FARBE.terrakotta }, [], 0.012);
    for (const a of [-0.2, 0, 0.2]) k.zug([[a, 3.16], [a, 2.94]], FARBE.tinte, 2, 0.012); });
  }));
  k.an(boden, () => liegt(k, x - 2.3, z + 0.2, 0, kreis(0.85, 16), papp(FARBE.terrakotta, 1.5), () => { k.blatt(kreis(0.62, 14), { farbe: '#7d3529', linie: 1.2 }, [], 0.008); k.blatt(mal(FISCH, 0.72), { farbe: '#9fc3cf', linie: 1.1 }, [], 0.016); }, 0.16));
}

function tellerUndBuecher(h: Haus): void {
  const { k, boden } = h.wohnzimmer, { x, z } = STATIONEN.teller, glasur = ['#4f86a8', FARBE.laub, FARBE.pflaume, FARBE.senf] as const;
  const bild = (farbe: string, r: number) => (): void => { k.blatt(kreis(r * 0.78, 14), { farbe, linie: 1.1 }, [], 0.008); k.blatt(kreis(r * 0.42, 12), { farbe: FARBE.creme, linie: 1 }, [], 0.016); };
  // Das Regal darüber mit den Tellern, die herunterfallen, bewegt sich: sabotage/domino.ts.
  k.an(boden, () => {
    liegt(k, x - 1.6, z - 1.6, 0, kreis(0.85, 16), papp(FARBE.creme), bild(glasur[0], 0.85));
    liegt(k, x + 1.0, z - 1.9, 0, kreis(0.7, 16), papp(FARBE.creme), bild(glasur[2], 0.7));
    // Einer ist schon hin.
    for (const [a, b, w] of [[-0.4, -2.3, 0.4], [-0.1, -1.7, 2.1], [0.05, -2.2, 3.9]] as const) liegt(k, x + a, z + b, w, [[-0.3, -0.2], [0.34, -0.12], [0.1, 0.3]], papp(FARBE.creme, 1.1), undefined, 0.08);
    k.schlauch([[x - 1.9, 0.09, z + 0.4], [x - 0.6, 0.09, z - 0.9]], 0.08, 5, { farbe: FARBE.holz, linie: 1 });
  });

  // Dem Bücherregal im Flur rutschen die Bücher vom obersten Brett, zwei liegen schon unten.
  const { k: w, boden: dielen, oben: hoch } = h.flur, { x: bx, z: bz } = STATIONEN.buecher, seiten: Anstrich = { farbe: FARBE.creme, muster: 'papier', linie: 1.2 };
  w.an(hoch, () => {
    for (const [i, farbe] of [FARBE.terrakotta, '#4f86a8', FARBE.senf, FARBE.pflaume].entries()) lose(w, hoch, { art: 'steht', ort: { x: bx - 2.6 + i * 0.62, y: 9, z: bz - 3.5 }, weit: 0.25, tief: 0.65, hoch: 1.8, ragt: 1 }, () => w.bei(lage(bx - 2.6 + i * 0.62, 9, bz - 3.5, 0, 0, -0.12 * i), () => w.quader(0.5, 1.5 + (i % 2) * 0.3, 1.3, papp(farbe))));
    lose(w, hoch, { art: 'schirm', ort: { x: bx + 1.6, y: 9.1, z: bz - 2.9 }, weit: 1.2, hoch: 0.6 }, () => w.bei(lage(bx + 1.6, 9.1, bz - 2.7, 0.2, 0.32), () => { w.quader(1.6, 0.4, 1.4, papp('#5f9460')); w.bei(lage(0, 0.05, 0.03), () => w.quader(1.5, 0.3, 1.4, { ...seiten, linie: 0.8 })); }));
  });
  w.an(dielen, () => {
    liegt(w, bx - 1.5, bz - 1.2, 0.4, kasten(1.3, 1.7), papp(FARBE.terrakotta), () => { w.blatt(kasten(0.8, 0.5).map(([a, b]): P2 => [a, b + 0.3]), { farbe: FARBE.creme, linie: 1.1 }, [], 0.008); w.zug([[-0.5, -0.85], [-0.5, 0.85]], FARBE.tinte, 1.6, 0.008); }, 0.17);
    // Aufgeschlagen, mit dem Gesicht nach oben.
    liegt(w, bx + 1.5, bz - 0.9, -0.3, kasten(2.3, 1.6), papp('#4f86a8'), () => { for (const s of [-1, 1]) { w.blatt(kasten(1.02, 1.4).map(([a, b]): P2 => [a + s * 0.52, b]), seiten, [], 0.02); for (const y of [0.4, 0.15, -0.1, -0.35]) w.zug([[s * 0.52 - 0.34, y], [s * 0.52 + 0.34, y]], '#8d8578', 1.2, 0.026); } }, 0.08);
  });
}

function taschenlampe(h: Haus): void {
  const { k, boden, oben } = h.flur, { x, z } = STATIONEN.lampe;
  k.an(boden, () => {
    // Sie liegt noch an: In ihrem Schein liegen die Ersatzsicherungen.
    k.bei(amBoden(x + 1.5, 0.012, z - 1.3, 0.15), () => k.blatt([[-0.3, -0.6], [0.3, -0.6], [1.15, 1.2], [-1.15, 1.2]], { farbe: '#ffe08a', licht: [0.4, 0.8] }));
    liegt(k, x + 1.6, z + 0.4, 0.15, [[-0.24, -1.1], [0.24, -1.1], [0.24, 0.4], [0.46, 0.8], [0.46, 1.1], [-0.46, 1.1], [-0.46, 0.8], [-0.24, 0.4]], papp(FARBE.blaugrau), () => { k.blatt(kasten(0.92, 0.2).map(([a, b]): P2 => [a, b + 0.98]), { farbe: FARBE.senf, linie: 1 }, [], 0.008); k.blatt(kreis(0.11, 8).map(([a, b]): P2 => [a, b - 0.2]), { farbe: FARBE.terrakotta, linie: 1 }, [], 0.008); }, 0.16);
    for (const [a, b, w] of [[0.95, -2, 0.3], [1.9, -1.6, -0.2], [1.25, -1.15, 0.7]] as const) liegt(k, x + a, z + b, w, kasten(0.62, 0.7), papp(FARBE.creme, 1.2), () => { k.blatt(kreis(0.22, 10), { farbe: FARBE.terrakotta, linie: 1.1 }, [], 0.008); }, 0.1);
  });
  // Und die Lampe auf der Kommode ist aus. Sie steht hinter den Briefen: Davor verdeckte sie das Fenster, durch das man hinauskann.
  k.an(oben, () => k.bei(lage(65.7, 5.5, z + 1.6), () => {
    k.drehkoerper([[0.6, 0], [0.6, 0.16], [0, 0.22]], 10, papp(FARBE.pflaume, 1.2));
    k.schlauch([[0, 0.1, 0], [0.5, 1.6, 0], [-0.5, 2.9, 0]], 0.09, 5, { farbe: '#c3cfd2', linie: 1 });
    k.bei(lage(-0.6, 2.9, 0, 0, 0, -0.5), () => k.drehkoerper([[0.8, -0.7], [0.3, 0.2], [0, 0.26]], 10, papp(FARBE.pflaume, 1.3)));
  }));
}

interface Seite { himmel: Himmel; m: ReturnType<typeof lage>; l: number; auf: Loch[]; vor?: boolean }
/** Die Wände eines Zimmers: vier, und im Bad zwei mehr, weil ihm vorn rechts eine Ecke fehlt (`BADKERBE`). */
function seiten(r: Zimmer): Seite[] {
  const f = RAUM[r], { x, z } = r === 'badezimmer' ? BADKERBE : { x: f.x1, z: f.z0 }, aus = r === 'garage' ? IM_PLAN : OEFFNUNGEN;
  const nord = (x0: number, x1: number, zz: number): Seite => ({ himmel: 'nord', m: lage(x0, 0, zz), l: x1 - x0, auf: loecher('z', zz, x0, x1, (w) => w - x0, aus) });
  const ost = (z0: number, z1: number, xx: number): Seite => ({ himmel: 'ost', m: lage(xx, 0, z0, -R), l: z1 - z0, auf: loecher('x', xx, z0, z1, (w) => w - z0, aus) });
  return [
    nord(f.x0, x, f.z0), { himmel: 'sued', m: lage(f.x1, 0, f.z1, Math.PI), l: f.x1 - f.x0, auf: loecher('z', f.z1, f.x0, f.x1, (w) => f.x1 - w, aus) },
    { himmel: 'west', m: lage(f.x0, 0, f.z1, R), l: f.z1 - f.z0, auf: loecher('x', f.x0, f.z0, f.z1, (w) => f.z1 - w, aus) }, ost(z, f.z1, f.x1),
    ...(r === 'badezimmer' ? [ost(f.z0, z, x), { ...nord(x, f.x1, z), vor: true }] : []),
  ];
}
export function baueZimmer(h: Haus, z: Zufall, ecken: number): void {
  boeden(h, z);
  flecken(h, z, ecken);
  for (const r of RAEUME) for (const { himmel, m, l, auf, vor } of seiten(r)) h[r].k.bei(m, () => seite(h[r], l, auf, r, z, himmel, ecken > 10, vor));
  mauerkronen(h);
  fuellungen(h);
  aussen(h);
  schmuck(h);
  garderobe(h.flur);
  stationen(h);
}
