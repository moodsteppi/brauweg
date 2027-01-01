/**
 * Was eine Kamera überhaupt sehen kann. Vier volle Zimmer sind für ein Handy zu viel; meist steht man in einem und schaut durch eine Tür in
 * ein Stück des nächsten. Im Zweifel gilt etwas als sichtbar: Zu viel gezeichnet kostet Zeit, zu wenig ist ein Loch in der Wand.
 */
import { Box3, Frustum, Group, LOD, Matrix4, Sphere, Vector3, type Camera } from 'three';

import { DURCHGAENGE, INNEN, KARTONWAENDE, KARTONWEGE, klemme, LOCHHOEHE, MAUER, MAUSELOECHER, PAPPE, raumBei, STARTLOCH, TUEREN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, BADTUER, HEIZRAUM, HEIZTUER } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { BLUMENFENSTER } from '@brauweg/schuhkarton-kern/jagd/fensterplatz';
import { LOCH } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { AUSSENWAND, GARAGE, GARAGENTIEFE, GARAGENTOR, GARTENTUEREN, UMRISS, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { STADTEINGANG } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { imWildgarten, WILDGARTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import type { Raum } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Blick, Saeule } from '../../modelle/stil-haus';
import { FENSTERLOCH } from './formen';

/** So weit vor der Kamera eines Menschen steht die Figur höchstens. Eine Mauer dazwischen nimmt `freiblick.ts` weg, dann schaut man auch ohne Tür hinüber. */
const FIGURWEIT = 6;
/** So nah an der Kamera löst `freiblick.ts` jede Wand auf, gemessen bis zu deren Mitte: Dann ist zu sehen, was dahinter liegt. */
const AUFGELOEST = 3.2;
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
const SUEDLOECHER = [{ von: GARAGENTOR.von, bis: GARAGENTOR.bis, unten: 0, oben: MAUER.hoehe }, ...DURCHGAENGE.filter((d) => d.art === 'bretterloch' || d.art === 'rutsche').map(({ a }) => ({ von: a.x - 1.1, bis: a.x + 1.1, unten: a.y - 0.6 - GARAGENTIEFE, oben: a.y + 2.2 })),
  { von: BADTUER.von, bis: BADTUER.bis, unten: 0, oben: MAUER.hoehe }, { von: HEIZTUER.von, bis: HEIZTUER.bis, unten: 0, oben: MAUER.hoehe }]
  .map(({ von, bis, unten, oben }) => ({ von, bis, kasten: new Box3(new Vector3(von, unten, SUEDWAND - 0.8), new Vector3(bis, oben, SUEDWAND + 0.8)) }));
/** Wo der Spinnentunnel ins Bad und in die Garage mündet: in welcher Wand, und die Öffnung darin. Er selbst gehört zum Heizraum. */
const mund = (x: number, tief: number): { wand: number; kasten: Box3 } => ({ wand: x, kasten: kasten(x - 0.6, x + 0.6, VERBINDUNG.hoch + 0.2 - tief, VERBINDUNG.z0 - 0.3, VERBINDUNG.z1 + 0.3, -tief - 0.1) });
const MUND = { badezimmer: mund(VERBINDUNG.x0 + AUSSENWAND / 2, 0), garage: mund(VERBINDUNG.x1 - AUSSENWAND / 2, GARAGENTIEFE) } as const;
export const ALLE_RAEUME = Object.keys(RAEUME) as Raum[];
const AUSGAENGE = DURCHGAENGE.filter((d) => d.hinaus && d.art !== 'luke' && d.art !== 'grabung' && d.art !== 'toilette' && d.art !== 'flieger' && !imWildgarten(d.a)).map(({ a, art }) => kasten(a.x - 2, a.x + 2, art === 'oberlicht' ? 7 : 5, a.z - 2, a.z + 2)).concat(GARTENTUEREN.map((t) => (t.achse === 'x' ? kasten(t.bei - 1, t.bei + 1, 10, t.von, t.bis) : kasten(t.von, t.bis, 10, t.bei - 1, t.bei + 1))))
  // Durch das Fenster über der Bank sieht man auch hinaus.
  .concat(kasten(INNEN.x0 - 1, INNEN.x0 + 1, BLUMENFENSTER.oben, BLUMENFENSTER.z - BLUMENFENSTER.breite / 2, BLUMENFENSTER.z + BLUMENFENSTER.breite / 2, BLUMENFENSTER.unten));
/** Durch das gekippte Fenster im Bad sieht man in den Wildgarten, von dort und durch die offene Tür auch aus dem Wohnzimmer. */
const BADFENSTER = kasten(FENSTERLOCH.x0, FENSTERLOCH.x1, FENSTERLOCH.oben, BAD.z1, BAD.z1 + 1, FENSTERLOCH.unten);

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
export interface Auskunft { /** Die Wände sind für das Alien abgeschnitten. */ tief: boolean; /** Die Figur kriecht unter den Dielen; dann fallen ringsum ganze Wände weg. */ kriecht: boolean; /** Im Rolltor der Garage ist ein Loch: Dahinter sieht man den Garten. */ loch?: boolean; /** Die Kamera ist in Tropfstadt unter der Wanne: Vom Haus sieht sie nur durch das Loch in der Front etwas. */ stadt: boolean; /** Die Figur, der die Kamera folgt, ist im Haus oder unter der Erde, auch wenn die Kamera selbst schon vor der Wand steht. */ drin?: boolean }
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
    const { tief, kriecht, loch = false, stadt } = auskunft(kamera);
    this.torloch = loch;
    this.stadt = stadt; this.loch = stadt && this.blick.intersectsBox(STADTLOCH);
    this.pappe = tief || kriecht || y > PAPPE.hoehe - 0.1 ? [] : PAPPWAENDE;
    // Wer mit dem Rücken zur Außenwand steht, dessen Kamera schwebt vor dem Haus.
    const ix = klemme(x, INNEN.x0 + 0.1, INNEN.x1 - 0.1), iz = klemme(z, INNEN.z0 + 0.1, INNEN.z1 - 0.1);
    const l = Math.hypot(this.nach.x, this.nach.z) || 1, hinten = z > SUEDWAND;
    // Vorn neben der Garage lässt sich nicht sagen, ob die Figur im Haus steht oder in ihr. Dann zählt keine Mauer.
    this.hier = tief || y > MAUER.hoehe ? null : !hinten ? raumBei(ix, iz) : x > MUND.badezimmer.wand && x < MUND.garage.wand && z < VERBINDUNG.z1 + AUSSENWAND / 2 ? 'heizraum' : x > GARAGE.x0 - 0.6 && x < GARAGE.x1 + 0.6 ? 'garage' : x > BAD.x0 - 0.6 && x < BAD.x1 + 0.6 ? 'badezimmer' : null;
    const hin = z + (this.nach.z / l) * FIGURWEIT;
    this.suedWeg = Math.abs(z - SUEDWAND) < AUFGELOEST || (hinten ? hin < SUEDWAND + 1 : hin > SUEDWAND - 1);
    for (const a of ['x', 'z'] as const) {
      const hin = this.ort[a] + (this.nach[a] / l) * FIGURWEIT, rand = this.ort[a] < MAUER[a] ? -1.6 : 1.6;
      this.mauerWeg[a] = Math.abs(this.ort[a] - MAUER[a]) < AUFGELOEST || (hin - MAUER[a] - rand) * rand < 0;
    }
    // Der Heizraum hat ringsum Nachbarn, keine seiner Wände führt ins Freie.
    const amRand = (x: number, z: number): number => (this.hier === 'heizraum' ? Infinity : this.hier === 'garage' || this.hier === 'badezimmer' ? (z < SUEDWAND ? Infinity : ((r) => Math.min(x - r.x0, r.x1 - x, r.z1 - z))(this.hier === 'garage' ? GARAGE : BAD)) : Math.min(x - INNEN.x0, INNEN.x1 - x, z - INNEN.z0, INNEN.z1 - z));
    this.wandWeg = amRand(x, z) < AUFGELOEST || amRand(x + (this.nach.x / l) * FIGURWEIT, z + (this.nach.z / l) * FIGURWEIT) < 0;
    for (const r of ['badezimmer', 'garage'] as const) { const { wand } = MUND[r], hin = x + (this.nach.x / l) * FIGURWEIT; this.mundWeg[r] = Math.abs(x - wand) < AUFGELOEST || (x - wand) * (hin - wand) < 0; }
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
    if (von && nach) return (['badezimmer', 'garage'] as const).every((e) => (von !== e && nach !== e) || this.mundWeg[e] || mund(e));
    const anbau = von ?? nach;
    if (anbau && anbau !== 'heizraum' && mund(anbau === 'garage' ? 'garage' : 'badezimmer') && SUEDLOECHER.some((d) => d.von > GARAGE.x0 === (anbau === 'badezimmer') && this.blick.intersectsBox(d.kasten))) return true;
    if ((ANBAU[this.hier] || ANBAU[r]) && !this.suedWeg && !SUEDLOECHER.some((d) => this.blick.intersectsBox(d.kasten))) return false;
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
  /** Verdeckt es keine Wand? Ob es im Bild ist, sagt `blick`. */
  readonly frei = (s: Saeule): boolean => this.hier === null || (this.ohneMauer(s) && !this.pappe.some((w) => this.hinter(w, s)));
  private ohneMauer(s: Saeule): boolean {
    const c = this.ort.z - SUEDWAND, p = s.z - SUEDWAND;
    if (!this.suedWeg && c * p < 0 && Math.abs(p) > s.weit) {
      const a = c / (c - p), l = this.ort.x + (s.x - this.ort.x) * a, rand = s.weit * a + 0.8;
      // Neben der Garage gibt es diese Mauer nicht: Dort geht der Blick durch den Garten. Was dort steht, zählt erst als verdeckt, wenn nichts mehr davon seitlich hervorschaut.
      const luft = s.z > GARAGE.z1 || s.x < GARAGE.x0 || s.x > GARAGE.x1 ? rand : -rand;
      if (l > GARAGE.x0 + luft && l < GARAGE.x1 - luft && !SUEDLOECHER.some((d) => l > d.von - rand && l < d.bis + rand)) return false;
    }
    return (['x', 'z'] as const).every((achse) => {
      const c = this.ort[achse] - MAUER[achse], p = s[achse] - MAUER[achse];
      if (this.mauerWeg[achse] || c * p >= 0 || Math.abs(p) < s.weit) return true;
      const q = achse === 'x' ? 'z' : 'x', a = c / (c - p), l = this.ort[q] + (s[q] - this.ort[q]) * a, rand = s.weit * a + 0.8;
      if (achse === 'x' && l > VERBINDUNG.z0 - rand && l < VERBINDUNG.z1 + rand) return true;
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
  garten(): boolean { return !this.stadt && (this.hier === null || this.wandWeg || (this.torloch && this.blick.intersectsBox(TORLOCH)) || ((this.hier === 'badezimmer' || this.hier === 'wohnzimmer') && this.blick.intersectsBox(BADFENSTER)) || AUSGAENGE.some((k) => this.blick.intersectsBox(k))); }
  /** Den Wildgarten sieht, wer darin ist, darüber schwebt oder durch das Fenster im Bad schaut; durch die Ausgänge auf den anderen Seiten des Hauses nicht. */
  wildgarten(): boolean { return !this.stadt && this.blick.intersectsBox(RAEUME.wildgarten.kasten) && (this.hier === null || this.hier === 'badezimmer' || this.wandWeg || (this.hier === 'wohnzimmer' && this.blick.intersectsBox(BADFENSTER))); }
}

/** Merkt sich, wohin zuletzt geschaut wurde: Neu sortiert wird erst, wenn sich das Bild spürbar bewegt hat. */
export class Blickwechsel extends Blickfeld {
  private linse = 0;
  private stand = -1;
  private readonly v = new Vector3();
  /** Liefert, ob seit dem letzten Ja genug anders ist. */
  neu(kamera: Camera): boolean {
    const linse = kamera.projectionMatrix.elements[0]! + kamera.projectionMatrix.elements[5]! * 7, a = auskunft(kamera), stand = (a.loch ? 4 : 0) + (a.stadt ? 4 : 0) + (a.tief ? 2 : 0) + (a.kriecht ? 1 : 0);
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
