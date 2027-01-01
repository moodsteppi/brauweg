/**
 * Was eine Kamera überhaupt sehen kann. Vier volle Zimmer sind für ein Handy zu viel; meist steht man in einem und schaut durch eine Tür in
 * ein Stück des nächsten. Im Zweifel gilt etwas als sichtbar: Zu viel gezeichnet kostet Zeit, zu wenig ist ein Loch in der Wand.
 */
import { Box3, Frustum, Group, LOD, Matrix4, Sphere, Vector3, type Camera } from 'three';

import { DURCHGAENGE, INNEN, KARTONWAENDE, KARTONWEGE, klemme, LOCHHOEHE, MAUER, MAUSELOECHER, PAPPE, raumBei, STARTLOCH, TUEREN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, BADLOCHHOEHE, BADLOECHER, BADTUER, HEIZRAUM, HEIZTUER } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { BLUMENFENSTER } from '@brauweg/schuhkarton-kern/jagd/fensterplatz';
import { LOCH } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { AUSSENWAND, GARAGE, GARAGENTIEFE, GARAGENTOR, GARTENTUEREN, TUNNELLUKE, UMRISS, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { STADTEINGANG } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { imWildgarten, WILDGARTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import type { Raum } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Blick, Saeule } from '../../modelle/stil-haus';
import { FENSTERLOCH } from './formen';

/** So weit vor der Kamera eines Menschen steht die Figur höchstens. Eine Mauer dazwischen nimmt `freiblick.ts` weg, dann schaut man auch ohne Tür hinüber. */
const FIGURWEIT = 6;
/** So nah an der Kamera gilt eine Wand als womöglich aufgelöst, gemessen bis zu ihrer Mitte, solange niemand genau sagt, welche es gerade ist (`Auskunft.weg`). */
const AUFGELOEST = 3.2;
/** Wer es genau weiß, lässt nur noch so viel Luft: Die Kamera steht dann in der Wand selbst, etwa in einer Tür. */
const IN_DER_WAND = 0.3;
/** So weit weg zählen Schatten und kurze Striche noch, für den Menschen im Zimmer und für das Alien von oben. In der Übersicht über das ganze Haus wären es einzelne Bildpunkte. */
const NAH = { drin: 18, oben: 50 } as const;
/** Höher ragt nichts auf, so weit steht die Fassade über das Zimmer hinaus und so weit ein Türrahmen über die Mitte der Mauer. */
const DECKE = MAUER.hoehe + 1, UEBERSTAND = 1.5, HERUEBER = 0.9;
const kasten = (x0: number, x1: number, y1: number, z0: number, z1: number, y0 = 0): Box3 => new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));
/** `aussen`: Wer vor dem Haus steht oder durch die aufgelöste Außenwand hinausschaut, sieht auch am Ende einer Mauer vorbei. */
const DURCHBLICKE = [
  ...TUEREN.map((t) => ({ ...t, oben: MAUER.hoehe, aussen: false })), ...MAUSELOECHER.map((t) => ({ ...t, oben: LOCHHOEHE, aussen: false })),
  ...(['x', 'z'] as const).flatMap((achse) => (achse === 'x' ? [[-60, INNEN.z0], [INNEN.z1, INNEN.z1 + 60]] : [[-60, INNEN.x0], [INNEN.x1, INNEN.x1 + 60]]).map(([von, bis]) => ({ achse, von: von!, bis: bis!, oben: MAUER.hoehe, aussen: true }))),
].map(({ achse, von, bis, oben, aussen }) => ({
  // Draußen hört der Blick nirgends auf: Der Wald steht bis 150 m weit weg. Der Kasten dagegen ist nur für die Zimmer.
  achse, von: aussen && von < 0 ? -Infinity : von, bis: aussen && von > 0 ? Infinity : bis, aussen, kasten: achse === 'x' ? kasten(MAUER.x - 0.6, MAUER.x + 0.6, oben, von, bis) : kasten(von, bis, oben, MAUER.z - 0.6, MAUER.z + 0.6),
}));
const raumkasten = (west: boolean, nord: boolean): { west: boolean; nord: boolean; kasten: Box3 } => ({ west, nord, kasten: kasten(west ? INNEN.x0 - UEBERSTAND : MAUER.x - HERUEBER, west ? MAUER.x + HERUEBER : INNEN.x1 + UEBERSTAND, DECKE, nord ? INNEN.z0 - UEBERSTAND : MAUER.z - HERUEBER, nord ? MAUER.z + HERUEBER : INNEN.z1 + UEBERSTAND) });
const RAEUME: Record<Raum, ReturnType<typeof raumkasten>> = { schlafzimmer: raumkasten(true, true), flur: raumkasten(false, true), wohnzimmer: raumkasten(true, false), kueche: raumkasten(false, false),
  // Sie hängt vorn an der Küche: Was für die gilt, gilt auch für sie, nur liegt noch eine Mauer dazwischen (`suedDurch`).
  garage: { west: false, nord: false, kasten: kasten(GARAGE.x0 - UEBERSTAND, GARAGE.x1 + UEBERSTAND, DECKE, GARAGE.z0 - UEBERSTAND, GARAGE.z1 + UEBERSTAND, -GARAGENTIEFE) },
  // Dasselbe am Wohnzimmer.
  badezimmer: { west: true, nord: false, kasten: kasten(BAD.x0 - UEBERSTAND, BAD.x1 + UEBERSTAND, DECKE, BAD.z0 - UEBERSTAND, BAD.z1 + UEBERSTAND) },
  // Und daneben, samt dem Spinnentunnel, der daran vorbeiführt und zur Garage hin abfällt.
  heizraum: { west: true, nord: false, kasten: kasten(VERBINDUNG.x0 - 0.5, GARAGE.x0 + 0.5, DECKE, HEIZRAUM.z0 - UEBERSTAND, VERBINDUNG.z1 + AUSSENWAND, -GARAGENTIEFE) },
  // Unter freiem Himmel. Wann man ihn aus dem Haus sieht, steht in `raum`.
  wildgarten: { west: true, nord: false, kasten: kasten(WILDGARTEN.x0 - 2, WILDGARTEN.x1 + 2, 30, WILDGARTEN.z0 - 2, WILDGARTEN.z1 + 2, -5) } };
/** Woran ein Anbau hängt. */
const ANBAU: Partial<Record<Raum, Raum>> = { garage: 'kueche', badezimmer: 'wohnzimmer', heizraum: 'wohnzimmer' };
/** Die Mauer zwischen Küche und Garage, und was durch sie hindurchführt: das Tor, das Loch unten und die Klappe oben. */
const SUEDWAND = (INNEN.z1 + GARAGE.z0) / 2;
/** Die drei Türen des Alien in der Südwand, als Bits in `Auskunft.tueren`. */
export const TUERBIT = { garage: 1, bad: 2, heiz: 4 } as const;
/** `zu`: was von einer Tür offen bleibt, wenn sie zu ist. Unten ist in zweien ein Loch für alle, die klein sind, und im Garagentor sitzen zwei Bullaugen. */
interface Rest { von: number; bis: number; unten?: number; oben?: number }
const suedloch = (von: number, bis: number, unten: number, oben: number, bit = 0, zu: Rest | null = null): { von: number; bis: number; kasten: Box3; bit: number; zu: { von: number; bis: number; kasten: Box3 } | null } =>
  ({ von, bis, bit, kasten: new Box3(new Vector3(von, unten, SUEDWAND - 0.8), new Vector3(bis, oben, SUEDWAND + 0.8)), zu: zu && { von: zu.von, bis: zu.bis, kasten: new Box3(new Vector3(zu.von, zu.unten ?? 0, SUEDWAND - 0.8), new Vector3(zu.bis, zu.oben ?? BADLOCHHOEHE + 0.3, SUEDWAND + 0.8)) } });
/** Die beiden Bullaugen im Tor, als ein Streifen quer über die Tür (garagentuer.ts). */
export const BULLAUGEN = { von: GARAGENTOR.von + 0.5, bis: GARAGENTOR.bis - 0.5, unten: 5, oben: 7.4 } as const;
const SUEDLOECHER = [suedloch(GARAGENTOR.von, GARAGENTOR.bis, 0, MAUER.hoehe, TUERBIT.garage, BULLAUGEN), ...DURCHGAENGE.filter((d) => d.art === 'bretterloch' || d.art === 'rutsche').map(({ a }) => suedloch(a.x - 1.1, a.x + 1.1, a.y - 0.6 - GARAGENTIEFE, a.y + 2.2)),
  suedloch(BADTUER.von, BADTUER.bis, 0, MAUER.hoehe, TUERBIT.bad, BADLOECHER[0]), suedloch(HEIZTUER.von, HEIZTUER.bis, 0, MAUER.hoehe, TUERBIT.heiz, BADLOECHER[1])];
/** Dieselben drei Türen mit ihrem Rahmen, so hoch wie sie sind. */
const SUEDTUEREN: Partial<Record<Raum, { von: number; bis: number; kasten: Box3 }>> = Object.fromEntries(([['garage', GARAGENTOR], ['badezimmer', BADTUER], ['heizraum', HEIZTUER]] as const)
  .map(([r, { von, bis }]) => [r, { von: von - 0.4, bis: bis + 0.4, kasten: new Box3(new Vector3(von - 0.4, 0, SUEDWAND - 0.8), new Vector3(bis + 0.4, MAUER.hoehe, SUEDWAND + 0.8)) }]));
/** Wo der Spinnentunnel ins Bad und in die Garage mündet: in welcher Wand, und die Öffnung darin. Er selbst gehört zum Heizraum. */
const mund = (x: number, tief: number): { wand: number; kasten: Box3 } => ({ wand: x, kasten: kasten(x - 0.6, x + 0.6, VERBINDUNG.hoch + 0.2 - tief, VERBINDUNG.z0 - 0.3, VERBINDUNG.z1 + 0.3, -tief - 0.1) });
const MUND = { badezimmer: mund(VERBINDUNG.x0 + AUSSENWAND / 2, 0), garage: mund(VERBINDUNG.x1 - AUSSENWAND / 2, GARAGENTIEFE) } as const;
/** Welche Wände sich auflösen können, als Bits in `Auskunft.weg`. `aussen`: eine, hinter der es ins Freie geht. */
export const WANDBIT = { x: 1, z: 2, sued: 4, aussen: 8, mundBad: 16, mundGarage: 32, kerbe: 64, luke: 128 } as const;
/** Die Wände um den Spinnentunnel: zum Bad, zur Garage, die hintere ohne jede Öffnung und die zum Heizraum mit der Luke. */
const TUNNELWAENDE = ([
  ['x', MUND.badezimmer.wand, BAD.z0 - 1, VERBINDUNG.z1 + AUSSENWAND, VERBINDUNG.z0, VERBINDUNG.z1, WANDBIT.mundBad],
  ['x', MUND.garage.wand, GARAGE.z0 - 1, GARAGE.z1, VERBINDUNG.z0, VERBINDUNG.z1, WANDBIT.mundGarage],
  ['z', VERBINDUNG.z1 + AUSSENWAND / 2, VERBINDUNG.x0, GARAGE.x0, Infinity, -Infinity, WANDBIT.kerbe],
  ['z', (HEIZRAUM.z1 + VERBINDUNG.z0) / 2, VERBINDUNG.x0, GARAGE.x0, TUNNELLUKE.von, TUNNELLUKE.bis, WANDBIT.luke],
] as const).map(([achse, bei, von, bis, auf, zu, bit]) => ({ achse, quer: achse === 'x' ? 'z' : 'x', bei, von, bis, auf, zu, bit }) as const);
export const ALLE_RAEUME = Object.keys(RAEUME) as Raum[];
const AUSGAENGE = DURCHGAENGE.filter((d) => d.hinaus && d.art !== 'luke' && d.art !== 'grabung' && d.art !== 'toilette' && d.art !== 'flieger' && !imWildgarten(d.a)).map(({ a, art }) => kasten(a.x - 2, a.x + 2, art === 'oberlicht' ? 7 : 5, a.z - 2, a.z + 2)).concat(GARTENTUEREN.map((t) => (t.achse === 'x' ? kasten(t.bei - 1, t.bei + 1, 10, t.von, t.bis) : kasten(t.von, t.bis, 10, t.bei - 1, t.bei + 1))))
  // Durch das Fenster über der Bank sieht man auch hinaus.
  .concat(kasten(INNEN.x0 - 1, INNEN.x0 + 1, BLUMENFENSTER.oben, BLUMENFENSTER.z - BLUMENFENSTER.breite / 2, BLUMENFENSTER.z + BLUMENFENSTER.breite / 2, BLUMENFENSTER.unten));
/** Ein Kasten als Säule: Verdeckt ihn eine Wand, sieht man auch nicht durch ihn hinaus. */
const alsSaeule = ({ min, max }: Box3): Saeule => ({ x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, weit: Math.hypot(max.x - min.x, max.z - min.z) / 2, oben: max.y });
const AUSBLICKE = AUSGAENGE.map((k) => ({ kasten: k, saeule: alsSaeule(k) }));
/** Durch das gekippte Fenster im Bad sieht man in den Wildgarten, von dort und durch die offene Tür auch aus dem Wohnzimmer. */
const BADFENSTER = kasten(FENSTERLOCH.x0, FENSTERLOCH.x1, FENSTERLOCH.oben, BAD.z1, BAD.z1 + 1, FENSTERLOCH.unten), BADFENSTERSAEULE = alsSaeule(BADFENSTER);

/** Das Loch im Rolltor, im Bild. */
const TORLOCH = kasten(LOCH.x - 1, LOCH.x + 1, LOCH.y + LOCH.hoch + 0.6 - GARAGENTIEFE, LOCH.z - LOCH.breit - 0.6, LOCH.z + LOCH.breit + 0.6, LOCH.y - LOCH.hoch - 0.6 - GARAGENTIEFE);

/**
 * Ist dort Haus oder Erde? Das Haus reicht bis an die Außenseite seiner Wände, Bad, Garage und was dazwischen liegt gehören dazu, und wie hoch es ist, zählt nicht: Von oben schaut man hinein.
 * Für alle, bei denen es so ist, gibt es kein Dach (ziegeldach.ts).
 */
export const imHaus = ({ x, y, z }: { x: number; y: number; z: number }): boolean => y < UNTER_DEN_DIELEN || (x > UMRISS.x0 && x < UMRISS.x1 && z > UMRISS.z0 && z < UMRISS.z1)
  || (x > BAD.x0 - AUSSENWAND && x < GARAGE.x1 + AUSSENWAND && z >= UMRISS.z1 && z < GARAGE.z1 + AUSSENWAND);
const UNTER_DEN_DIELEN = -0.3;

/**
 * Was man zum Aussortieren über das Spiel wissen muss. Es hängt an der Kamera: Nur sie haben Haus und Dinge beim Zeichnen gemeinsam.
 */
export interface Auskunft { /** Die Wände sind für das Alien abgeschnitten. */ tief: boolean; /** Die Figur kriecht unter den Dielen; dann fallen ringsum ganze Wände weg. */ kriecht: boolean; /** Im Rolltor der Garage ist ein Loch: Dahinter sieht man den Garten. */ loch?: boolean; /** Die Kamera ist in Tropfstadt unter der Wanne: Vom Haus sieht sie nur durch das Loch in der Front etwas. */ stadt: boolean; /** Die Figur, der die Kamera folgt, ist im Haus oder unter der Erde, auch wenn die Kamera selbst schon vor der Wand steht. */ drin?: boolean; /** Welche Wände `freiblick.ts` gerade ganz oder halb auflöst (`WANDBIT`). Fehlt es, wird geschätzt, und zwar reichlich. */ weg?: number | undefined; /** Welche der drei Türen in der Südwand nicht ganz zu sind (`TUERBIT`). Fehlt es, gelten alle als offen. */ tueren?: number }
const AUSKUNFT = new WeakMap<Camera, Auskunft>();
export function auskunft(kamera: Camera): Auskunft {
  let a = AUSKUNFT.get(kamera);
  if (!a) AUSKUNFT.set(kamera, (a = { tief: false, kriecht: false, stadt: false }));
  return a;
}
/** Die Wände des Schuhkartons. Wo ein Loch in der Pappe ist, sieht man hindurch: Dort zählt sie nicht. */
interface Pappwand { achse: 'x' | 'z'; bei: number; von: number; bis: number }
const PAPPWAENDE: readonly Pappwand[] = KARTONWAENDE.flatMap((w): Pappwand[] => {
  const achse = w.b < w.t ? 'x' : 'z', quer = achse === 'x' ? 'z' : 'x', halb = Math.max(w.b, w.t) / 2, bei = w[achse];
  const loecher = [...KARTONWEGE, STARTLOCH].filter((d) => (d.art === 'wandloch' || d === STARTLOCH) && Math.abs(d.a[achse] - bei) < 1).map((d) => d.a[quer]).sort((a, b) => a - b);
  return [...loecher, Infinity].map((l, i) => ({ achse, bei, von: i ? loecher[i - 1]! + 0.9 : w[quer] - halb, bis: Math.min(l - 0.9, w[quer] + halb) }));
});

/** Das Loch in der Wannenfront. */
const STADTLOCH = kasten(STADTEINGANG.x - STADTEINGANG.b / 2, STADTEINGANG.x + STADTEINGANG.b / 2, STADTEINGANG.h, STADTEINGANG.z - 0.3, STADTEINGANG.z + 0.3);

const m = new Matrix4();
export class Blickfeld implements Blick {
  readonly blick = new Frustum();
  protected readonly ort = new Vector3(NaN);
  protected readonly nach = new Vector3();
  /** Das Zimmer der Kamera, draußen das nächste; `null`, wenn sie über den Mauern schwebt. Dann verdeckt keine etwas. */
  private hier: Raum | null = null;
  private durchblicke: readonly (typeof DURCHBLICKE)[number][] = [];
  private readonly mauerWeg = { x: false, z: false };
  /** Sieht man durch die Mauer zwischen Küche und Garage, weil sie sich auflöst? */
  private suedWeg = false;
  /** Und durch die Wand vom Heizraum zum Bad oder zur Garage? */
  private readonly mundWeg = { badezimmer: false, garage: false };
  /** Welche Wände des Tunnels nichts verdecken (`WANDBIT`). */
  private tunnelWeg = 0;
  private suedloecher: readonly { von: number; bis: number; kasten: Box3 }[] = SUEDLOECHER;
  /** Die Außenwand löst sich womöglich auf: weil die Kamera an ihr steht oder schon davor, oder weil die Figur dahinter ist. */
  private wandWeg = false;
  private pappe: readonly Pappwand[] = [];
  private torloch = false;
  /** Die Kamera ist unter der Wanne; und ob von dort das Loch hinaus im Bild ist. */
  private stadt = false;
  private loch = false;

  setze(kamera: Camera): void {
    const { x, y, z } = this.ort.copy(kamera.position);
    kamera.getWorldDirection(this.nach);
    this.blick.setFromProjectionMatrix(m.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
    const { tief, kriecht, loch = false, stadt, tueren = 7, weg: genau } = auskunft(kamera), weg = tief || kriecht ? undefined : genau, rand = weg === undefined ? AUFGELOEST : IN_DER_WAND;
    this.suedloecher = SUEDLOECHER.flatMap((d) => (!d.bit || d.bit & tueren ? [d] : d.zu ? [d.zu] : []));
    this.torloch = loch;
    this.stadt = stadt; this.loch = stadt && this.blick.intersectsBox(STADTLOCH);
    this.pappe = tief || kriecht || y > PAPPE.hoehe - 0.1 ? [] : PAPPWAENDE;
    // Wer mit dem Rücken zur Außenwand steht, dessen Kamera schwebt vor dem Haus.
    const ix = klemme(x, INNEN.x0 + 0.1, INNEN.x1 - 0.1), iz = klemme(z, INNEN.z0 + 0.1, INNEN.z1 - 0.1);
    const l = Math.hypot(this.nach.x, this.nach.z) || 1, hinten = z > SUEDWAND;
    // Vorn neben der Garage lässt sich nicht sagen, ob die Figur im Haus steht oder in ihr. Dann zählt keine Mauer.
    this.hier = tief || y > MAUER.hoehe ? null : !hinten ? raumBei(ix, iz) : x > MUND.badezimmer.wand && x < MUND.garage.wand && z < VERBINDUNG.z1 + AUSSENWAND ? 'heizraum' : x > GARAGE.x0 - 0.6 && x < GARAGE.x1 + 0.6 ? 'garage' : x > BAD.x0 - 0.6 && x < BAD.x1 + 0.6 ? 'badezimmer' : null;
    const hin = z + (this.nach.z / l) * FIGURWEIT;
    this.suedWeg = Math.abs(z - SUEDWAND) < rand + 0.3 || (weg === undefined ? (hinten ? hin < SUEDWAND + 1 : hin > SUEDWAND - 1) : (weg & WANDBIT.sued) > 0);
    for (const a of ['x', 'z'] as const) {
      const hin = this.ort[a] + (this.nach[a] / l) * FIGURWEIT, vor = this.ort[a] < MAUER[a] ? -1.6 : 1.6;
      this.mauerWeg[a] = Math.abs(this.ort[a] - MAUER[a]) < rand + 0.3 || (weg === undefined ? (hin - MAUER[a] - vor) * vor < 0 : (weg & WANDBIT[a]) > 0);
    }
    // Der Heizraum hat ringsum Nachbarn, keine seiner Wände führt ins Freie.
    const amRand = (x: number, z: number): number => (this.hier === 'heizraum' ? Infinity : this.hier === 'garage' || this.hier === 'badezimmer' ? (z < SUEDWAND ? Infinity : ((r) => Math.min(x - r.x0, r.x1 - x, r.z1 - z))(this.hier === 'garage' ? GARAGE : BAD)) : Math.min(x - INNEN.x0, INNEN.x1 - x, z - INNEN.z0, INNEN.z1 - z));
    this.wandWeg = amRand(x, z) < rand || (weg === undefined ? amRand(x + (this.nach.x / l) * FIGURWEIT, z + (this.nach.z / l) * FIGURWEIT) < 0 : (weg & WANDBIT.aussen) > 0);
    this.tunnelWeg = 0;
    for (const { achse, bei, bit } of TUNNELWAENDE) {
      const d = this.ort[achse] - bei, hin = d + (this.nach[achse] / l) * FIGURWEIT;
      if (Math.abs(d) < rand || (weg === undefined ? d * hin < 0 : (weg & bit) > 0)) this.tunnelWeg |= bit;
    }
    this.mundWeg.badezimmer = (this.tunnelWeg & WANDBIT.mundBad) > 0; this.mundWeg.garage = (this.tunnelWeg & WANDBIT.mundGarage) > 0;
    this.durchblicke = this.wandWeg ? DURCHBLICKE : DURCHBLICKE.filter((d) => !d.aussen);
  }
  raum(r: Raum): boolean {
    if (this.stadt) return this.loch && r === 'badezimmer';
    if (r === 'wildgarten') return this.wildgarten();
    const dort = RAEUME[r];
    if (this.hier === r) return true;
    if (!this.blick.intersectsBox(dort.kasten)) return false;
    if (this.hier === null) return true;
    // Zwischen Bad, Heizraum und Garage sieht man durch den Spinnentunnel, und wenn auch eine Tür zum Haus im Bild ist, bis dort hinein.
    const mund = (e: keyof typeof MUND): boolean => this.blick.intersectsBox(MUND[e].kasten), von = ANBAU[this.hier] ? this.hier : null, nach = ANBAU[r] ? r : null;
    // Hinter der Rückwand des Tunnels liegt gleich das Bad. Ist sie weg, sieht man von einem ins andere.
    if (von && nach && von !== 'garage' && nach !== 'garage' && this.tunnelWeg & WANDBIT.kerbe) return true;
    if (von && nach) return (['badezimmer', 'garage'] as const).every((e) => (von !== e && nach !== e) || this.mundWeg[e] || mund(e));
    const anbau = von ?? nach;
    if (anbau && anbau !== 'heizraum' && mund(anbau === 'garage' ? 'garage' : 'badezimmer') && this.suedloecher.some((d) => d.von > GARAGE.x0 === (anbau === 'badezimmer') && this.blick.intersectsBox(d.kasten))) return true;
    if ((ANBAU[this.hier] || ANBAU[r]) && !this.suedWeg && !this.suedloecher.some((d) => this.blick.intersectsBox(d.kasten))) return false;
    const hier = ANBAU[this.hier] ?? this.hier;
    const { west, nord } = RAEUME[hier], quer = west !== dort.west, laengs = nord !== dort.nord;
    // Zwischen Küche und Garage steht nur die Mauer von eben.
    if (!quer && !laengs) return true;
    /** Sieht man durch die Mauer dieser Achse, und zwar durch deren Stück auf dieser Seite der anderen? */
    const durch = (achse: 'x' | 'z', davor: boolean): boolean => this.mauerWeg[achse]
      || this.durchblicke.some((d) => d.achse === achse && (d.von < (achse === 'x' ? MAUER.z : MAUER.x)) === davor && this.blick.intersectsBox(d.kasten));
    if (quer && laengs) return (durch('x', nord) && durch('z', !west)) || (durch('z', west) && durch('x', !nord));
    return quer ? durch('x', nord) : durch('z', west);
  }
  /**
   * Die Flügel der Türen in der Südwand gehören zu den Zimmern dahinter. Sieht man von denen nichts, weil ihre Tür zu ist, sieht man doch die Tür: Dann liefert das einen
   * Blick, der aus dem Zimmer nur sie und ihre Laibung übrig lässt. Ohne ihn stand das geschlossene Tor zur Garage offen, und dahinter lag Wiese.
   */
  nurTuer(r: Raum, tiefer = 0): Blick | null {
    const t = SUEDTUEREN[r], davor = ANBAU[r];
    if (!t || !davor || this.stadt || this.hier === r || !this.blick.intersectsBox(t.kasten) || !this.raum(davor)) return null;
    const { blick, nah } = this.tiefer(tiefer);
    return { blick, nah, frei: (s) => Math.abs(s.z - SUEDWAND) < 3 && s.x - s.weit < t.bis && s.x + s.weit > t.von };
  }
  /** Verdeckt es keine Wand? Ob es im Bild ist, sagt `blick`. */
  readonly frei = (s: Saeule): boolean => this.hier === null || (this.ohneMauer(s) && !this.pappe.some((w) => this.hinter(w, s)));
  /**
   * Ist von etwas Beweglichem um `ort` herum etwas zu sehen? Anders als ein Stück Haus ragt es auch einmal über eine Mauer: Der Kopf des Alien
   * schaut aus dem Nebenzimmer herüber. Was so hoch ist, verdeckt die Mauer nicht.
   */
  sieht(ort: Vector3, weit: number): boolean {
    return this.blick.intersectsSphere(this.kugel.set(ort, weit)) && (this.hier === null || (this.ohneMauer({ x: ort.x, z: ort.z, weit, oben: ort.y + weit }, true) && !this.pappe.some((w) => this.hinter(w, { x: ort.x, z: ort.z, weit, oben: ort.y + weit }))));
  }
  private readonly kugel = new Sphere();
  /** `hoch`: Was die Mauer überragt, von der Kamera aus gesehen, verdeckt sie nicht. */
  private ohneMauer(s: Saeule, hoch = false): boolean {
    const ueber = (c: number, p: number): boolean => hoch && this.ort.y + (s.oben - this.ort.y) * (Math.abs(c) / (Math.abs(c) + Math.abs(p) - s.weit)) > MAUER.hoehe - 0.2;
    for (const { achse, quer, bei, von, bis, auf, zu, bit } of TUNNELWAENDE) {
      const c = this.ort[achse] - bei, p = s[achse] - bei;
      if (this.tunnelWeg & bit || c * p >= 0 || Math.abs(p) < s.weit) continue;
      const a = c / (c - p), l = this.ort[quer] + (s[quer] - this.ort[quer]) * a, rand = s.weit * a + 0.5;
      if (l > von + rand && l < bis - rand && !(l > auf - rand && l < zu + rand) && !ueber(c, p)) return false;
    }
    const c = this.ort.z - SUEDWAND, p = s.z - SUEDWAND;
    if (!this.suedWeg && c * p < 0 && Math.abs(p) > s.weit && !ueber(c, p)) {
      const a = c / (c - p), l = this.ort.x + (s.x - this.ort.x) * a, rand = s.weit * a + 0.8;
      // Neben der Garage gibt es diese Mauer nicht: Dort geht der Blick durch den Garten. Was dort steht, zählt erst als verdeckt, wenn nichts mehr davon seitlich hervorschaut.
      const luft = s.z > GARAGE.z1 || s.x < GARAGE.x0 || s.x > GARAGE.x1 ? rand : -rand;
      if (l > GARAGE.x0 + luft && l < GARAGE.x1 - luft && !this.suedloecher.some((d) => l > d.von - rand && l < d.bis + rand)) return false;
    }
    return (['x', 'z'] as const).every((achse) => {
      const c = this.ort[achse] - MAUER[achse], p = s[achse] - MAUER[achse];
      if (this.mauerWeg[achse] || c * p >= 0 || Math.abs(p) < s.weit || ueber(c, p)) return true;
      const q = achse === 'x' ? 'z' : 'x', a = c / (c - p), l = this.ort[q] + (s[q] - this.ort[q]) * a, rand = s.weit * a + 0.8;
      // Südlich vom Haus gibt es diese Mauer nicht mehr: Dort stehen die Wände um den Spinnentunnel, und die sind oben schon gefragt.
      if (achse === 'x' && l > SUEDWAND - rand) return true;
      return this.durchblicke.some((d) => d.achse === achse && l > d.von - rand && l < d.bis + rand);
    });
  }
  /** Liegt es ganz hinter diesem Stück Pappwand? Was näher ist als die Figur, zählt nicht: Das löst `freiblick.ts` womöglich gerade auf. */
  private hinter({ achse, bei, von, bis }: Pappwand, s: Saeule): boolean {
    const quer = achse === 'x' ? 'z' : 'x', hin = bei - this.ort[achse], dahinter = s[achse] - bei, dx = s.x - this.ort.x, dz = s.z - this.ort.z, d = Math.hypot(dx, dz);
    if (hin * dahinter <= 0 || Math.abs(dahinter) < s.weit) return false;
    // Die Wand ist niedriger als eine Mauer: Von der Oberkante der Sache aus fällt der Blick schräg zur Kamera.
    if (this.ort.y + Math.max(0, s.oben - this.ort.y) * (Math.abs(hin) / (Math.abs(hin + dahinter) - s.weit)) > PAPPE.hoehe - 0.1) return false;
    const w = Math.atan2(dz, dx), auf = Math.asin(s.weit / d);
    let u = Infinity, o = -Infinity, nah = Infinity;
    for (const e of [w - auf, w + auf]) {
      const t = hin / (achse === 'x' ? Math.cos(e) : Math.sin(e)), l = this.ort[quer] + t * (achse === 'x' ? Math.sin(e) : Math.cos(e));
      u = Math.min(u, l); o = Math.max(o, l); nah = Math.min(nah, t);
    }
    if (u < this.ort[quer] && o > this.ort[quer]) nah = Math.abs(hin);
    return nah > FIGURWEIT + 0.5 && u > von + 0.05 && o < bis - 0.05;
  }
  readonly nah = ({ center, radius }: Sphere): boolean => center.distanceTo(this.ort) - radius < (this.hier === null ? NAH.oben : NAH.drin);
  private readonly tief = { blick: new Frustum(), ort: new Vector3() };
  /** Derselbe Blick für ein Stück Haus, das als Ganzes um `t` hinuntergerückt ist: in dessen eigenen Maßen. */
  tiefer(t: number): Blick {
    const { blick, ort } = this.tief;
    blick.copy(this.blick);
    for (const e of blick.planes) e.constant -= e.normal.y * t;
    ort.copy(this.ort).setY(this.ort.y + t);
    return { blick, frei: this.frei, nah: ({ center, radius }) => center.distanceTo(ort) - radius < (this.hier === null ? NAH.oben : NAH.drin) };
  }
  /** Vom Garten sieht man drinnen nur etwas durch einen Ausgang oder eine offene Gartentür, oder wenn die Außenwand weg ist. */
  garten(): boolean { return !this.stadt && (this.hier === null || this.wandWeg || (this.torloch && this.blick.intersectsBox(TORLOCH)) || this.badfenster() || (this.hier !== 'garage' && this.hier !== 'wohnzimmer' && this.tunnelWeg !== 0) || AUSBLICKE.some(({ kasten: k, saeule }) => this.blick.intersectsBox(k) && this.ohneMauer(saeule))); }
  private badfenster(): boolean { return (this.hier === 'badezimmer' || this.hier === 'wohnzimmer') && this.blick.intersectsBox(BADFENSTER) && this.ohneMauer(BADFENSTERSAEULE); }
  /** Den Wildgarten sieht, wer darin ist, darüber schwebt oder durch das Fenster im Bad schaut; durch die Ausgänge auf den anderen Seiten des Hauses nicht. Im Spinnentunnel löst sich die Wand zu ihm hin auf. */
  wildgarten(): boolean { return !this.stadt && this.blick.intersectsBox(RAEUME.wildgarten.kasten) && (this.hier === null || this.wandWeg || this.badfenster() || (this.hier === 'heizraum' && (this.tunnelWeg & WANDBIT.kerbe) !== 0)); }
}

/** Merkt sich, wohin zuletzt geschaut wurde: Neu sortiert wird erst, wenn sich das Bild spürbar bewegt hat. */
export class Blickwechsel extends Blickfeld {
  private linse = 0;
  private stand = -1;
  private readonly v = new Vector3();
  /** Liefert, ob seit dem letzten Ja genug anders ist. */
  neu(kamera: Camera): boolean {
    const linse = kamera.projectionMatrix.elements[0]! + kamera.projectionMatrix.elements[5]! * 7, a = auskunft(kamera), stand = (a.loch ? 0.5 : 0) + (a.stadt ? 4 : 0) + (a.tief ? 2 : 0) + (a.kriecht ? 1 : 0) + 8 * ((a.weg ?? 256) + 512 * (a.tueren ?? 7));
    if (this.ort.distanceTo(kamera.position) < 0.25 && kamera.getWorldDirection(this.v).dot(this.nach) > 0.9998 && linse === this.linse && stand === this.stand) return false;
    this.linse = linse; this.stand = stand;
    this.setze(kamera);
    return true;
  }
}

/** Was darin liegt, wird nur gezeichnet, wenn `da` es für diese Kamera bejaht. three fragt vor jedem Bild (`LOD.update`). */
export class Sichtgruppe extends LOD {
  readonly inhalt = new Group();
  constructor(private readonly da: (kamera: Camera) => boolean) { super(); this.add(this.inhalt); }
  override update(kamera: Camera): void { this.inhalt.visible = this.da(kamera); }
}
