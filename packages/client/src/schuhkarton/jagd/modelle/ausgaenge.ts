/**
 * Alles, wodurch man geht und das auf- und zugeht: die Löcher zu den Tunneln, die Wege aus dem Schuhkarton (`karton.ts`) und die sieben in den
 * Garten samt ihren Schlössern. Vom achten ist hier nur das Loch draußen, gegraben wird unten im Tunnel (`grabung.ts`).
 *
 * Über einem Weg hinaus hängt das Schild mit der Tafel, auf der das Werkzeug dafür ist, oder rotes Klebeband über Kreuz, und solange das Werkzeug
 * noch nicht gefunden ist, gar nichts. Schild, Tafelrand und der Ring am Boden haben die Farbe des Ausgangs. Welche das ist,
 * wird in jeder Runde neu verteilt; darum hängt an jedem alles dreimal, und zu sehen ist eines.
 */
import { Matrix4, type Bone } from 'three';

import { DURCHGAENGE, INNEN, KARTONWEGE, LUKENSCHACHT, PAPPE, STARTLOCH, OBERLICHT as OBERLICHT_UNTEN, WAFFE_FUER, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { TUERLOCH } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { KLO } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { GARAGE_MASS, ortImPlan } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { GARTENTUEREN, inGarage } from '@brauweg/schuhkarton-kern/jagd/grund';
import { LOECHER } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { AusgangArt, Ausgangfarbe, DurchgangSicht, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, Bastler, FARBE, FLECK, klemme, lage, schnitt, wuerfel, type Anstrich, type P2, type Saeule } from '../../modelle/stil-haus';
import { abteilBei, AUSSENWAND, HAUSFARBEN, HOLZ, kasten, kreis, LEISTE, SCHNITT, type Abteil, type Haus, type Zufall } from './formen';
import { imPlan } from './garagenlage';
import { baueErdloch, ERDLOCH } from './grabung';
import { baueKartonweg } from './karton';
import { baueKloausgang, deckellage, RIEGELORT } from './kloausgang';
import { nachfedern, NACHFEDERN } from './klappern';
import { baueLoch } from './loecher';
import { fluchtmann, tafelrahmen, werkzeugtafel } from './schilder';
import { istWeg, Schlossreihe } from './schloesser';
import { spurVon } from './waffenspur';

type D = (typeof DURCHGAENGE)[number];
export const BRETTER = DURCHGAENGE.filter((d) => d.art === 'brett');
const einzig = (art: D['art']): D => DURCHGAENGE.find((d) => d.art === art)!;
export const KLAPPE = einzig('klappe'), FENSTER = einzig('fenster'), LUKE = einzig('luke'), GITTER = einzig('gitter'), MAUERLOCH = einzig('mauerloch'), OBERLICHT = einzig('oberlicht'), ABFLUSS = einzig('abfluss'), GRABUNG = einzig('grabung'), TOILETTE = einzig('toilette');
const HAUSTUER = GARTENTUEREN.find((t) => t.achse === 'z')!;
/** Der Abfluss sitzt in der Garage und wird in deren Plan gebaut (garagenlage.ts); draußen kommt er vor dem Rolltor aus dem Pflaster. */
const ABLAUF = { x: GARAGE_MASS.x1, z: ortImPlan(ABFLUSS.a).z } as const;
/** So hoch steht man vor dem Fenster: auf dem Fensterbrett hinter der Kommode. */
const PLATTE = FENSTER.a.y;
/** Breite der Öffnungen und beim Fenster die Höhe von Brett und Oberkante. Durch die Katzenklappe passt der Flitzer samt Fahrer, darum kommt ihr Maß aus dem Kern. */
export const KLAPPENBREITE = TUERLOCH.b, GITTERBREITE = 1.2, ROHRBREITE = 1.24;
export const SCHEIBE = { breite: 2.1, unten: PLATTE + 0.25, oben: PLATTE + 1.65 } as const;
export const TRUEMMERLOCH = { breite: 1.8, hoch: 1.7 } as const;
/** Das Oberlicht; seine Unterkante kommt aus dem Kern. */
export const LUKENMASS = { breite: 2, unten: OBERLICHT_UNTEN, oben: OBERLICHT_UNTEN + 1.7 } as const;
/** So breit ist jeder der beiden Flügel in der Katzenklappe. */
const KLAPPENFLUEGEL = KLAPPENBREITE / 2 - 0.05;
/** Mehr Riegel hat kein Ausgang (JE_ZAHL). */
const RIEGEL = 4;
const R = Math.PI / 2, HALB = AUSSENWAND / 2;

/** Klebezettel auf dem Boden, der Pfeil zeigt zum Durchgang: grün vor den Mauselöchern, hell vor einem Ausgang, der ja schon seine eigene Farbe hat. Bei `dreh` = 0 zeigt er nach −z. */
export function zettel(k: Bastler, x: number, z: number, dreh: number, zufall: Zufall, y = 0, farbe: string = FARBE.blattgruen): void {
  // Er liegt auf dem Farbring des Ausgangs, nicht halb darunter.
  // Vor manchem Ausgang liegt auch der eines Mauselochs: Der grüne bleibt unten.
  k.bei(amBoden(x, y + (farbe === FARBE.blattgruen ? 0.05 : 0.062), z, dreh + (zufall() - 0.5) * 0.14), () => {
    k.blatt(schnitt(-0.4, -0.4, 0.4, 0.4, zufall, 0.02), { farbe, muster: 'papier', linie: 1 });
    k.zug([[0, -0.25], [0, 0.25]], FARBE.tinte, 4.4, 0.008);
    k.zug([[-0.2, 0.05], [0, 0.27], [0.2, 0.05]], FARBE.tinte, 4.4, 0.008);
  });
}
/** Vor einem Ausgang liegt ein breiter Ring in seiner Farbe; an der Wand ist er gerade abgeschnitten. */
function farbring(k: Bastler, wo: Punkt3, farbe: string): void {
  const { x, y, z } = imPlan(wo), I = inGarage(wo) ? GARAGE_MASS : INNEN, rand = (r: number, ab: number): P2[] => kreis(r, 24).map(([a, b]) => [klemme(x + a, I.x0 + ab, I.x1 - ab) - x, -(klemme(z - b, I.z0 + ab, I.z1 - ab) - z)]);
  k.bei(amBoden(x, y + 0.036, z), () => k.blatt(rand(1.5, 0.04), { farbe, muster: 'stift', linie: 1.6, licht: [0.3, 0.5] }, [rand(1.14, 0.4)]));
}
/** Rotes Klebeband über Kreuz: Hier geht es diese Runde nicht. Zeichenebene, Mitte im Ursprung. */
function kreuz(k: Bastler, b: number, h: number): void {
  const l = Math.hypot(b, h), w = Math.atan2(h, b);
  for (const s of [1, -1]) k.streifen(0, 0, l, 0.2, s * w, 0.02 + s * 0.004, FARBE.terrakotta);
}
/** Eine Klappe im Boden. Das Loch ist nur gemalt: Wer hindurchkriecht, für den löst sich der Boden ohnehin auf. */
const grube = (k: Bastler, x: number, zz: number, b: number, t: number): void => k.bei(amBoden(x, 0.026, zz), () => {
  k.blatt(kasten(b, t), { farbe: '#2a1f1d', linie: 1.6 });
  k.blatt([[-b / 2, t / 2 - 0.2], [b / 2, t / 2 - 0.2], [b / 2, t / 2], [-b / 2, t / 2]], { farbe: FARBE.holzTief, muster: 'dielen', linie: 0.8 }, [], 0.004);
});

/** Sekunden, bis eine Klappe ganz offen steht, und wie lange der Balken fällt. */
const OEFFNEN = 0.35, BALKENFALL = 0.5;
/** So weit (m) um das Ende eines Weges reicht alles, was dazugehört: die Tür, die aufschwingt, der Zettel am Boden, das Fluchtschild. */
const WEGBEREICH = 3.6;
/** So lange schwingt es hinter dem her, der hindurchgegangen ist, in Sekunden. */
export const SCHWINGT = 1.6;
const schwingen = (t: number): number => (t > 0 && t < SCHWINGT ? Math.exp(-2 * t) * Math.sin(8.5 * t) * (1 - (t / SCHWINGT) ** 2) * 1.3 : 0);
/** Ein Seil hängt an der Kante, über die es geht, und schwingt an ihr entlang. */
function pendeln({ a, b, karton }: D, w: number): Matrix4 {
  const y = karton ? PAPPE.hoehe : LUKENMASS.unten, quer = Math.abs(a.x - b.x) > Math.abs(a.z - b.z);
  return lage(a.x, y, a.z, 0, quer ? w : 0, quer ? 0 : w).multiply(lage(-a.x, -y, -a.z));
}
/** Knochen eines Durchgangs. `teile` bewegen sich, `frei` ist zu sehen, wenn hier etwas geht, `sperre`, wenn nicht. */
interface Weg { teile: Bone[]; frei: Bone[]; /** Alles, was die Farbe des Ausgangs hat, einmal je Farbe. */ farben: Bone[]; farbe: Ausgangfarbe | null; sperre: Bone[]; /** Am Oberlicht und am Rand des Schuhkartons: Es hängt erst, wenn es auf ist. */ seil: Bone | null; /** Was die Waffe des Alien daran zurückließ. */ spur: Bone | null; geflickt: boolean; balken: Bone | null; reihe: Schlossreihe | null; offen: number; ziel: number; /** Sekunden, seit es angeschlagen ist, und seit sich jemand hindurchgezwängt hat. */ steht: number; durch: number; gefallen: number; zustand: DurchgangSicht['zustand'] | null }

export class Ausgaenge {
  private readonly wege: Weg[];
  private geaendert = true;

  constructor(h: Haus, z: Zufall, private readonly sanft = false) {
    this.wege = DURCHGAENGE.map((d) => {
      // Die Öffnungen der Rohre stehen immer offen, an ihnen bewegt sich nichts (rohrloecher.ts). Der Weg nach oben in der Garage baut sich selbst (fliegerecke.ts), die drei aus dem Wildgarten auch (wildgarten/fluchtorte.ts) und der Filter im Aquarium (aquarium/filter.ts).
      if (d.art === 'rohrloch' || d.art === 'bretterloch' || d.art === 'rutsche' || d.art === 'schiffsluke' || d.art === 'flieger' || d.art === 'steigrohr' || d.art === 'farbrohr' || d.art === 'wurmloch' || d.art === 'eichhorn' || d.art === 'maeher' || d.art === 'papierboot' || d.art === 'filter') return { teile: [], frei: [], farben: [], farbe: null, sperre: [], seil: null, spur: null, geflickt: false, balken: null, reihe: null, offen: 0, ziel: 0, steht: Infinity, durch: Infinity, gefallen: 0, zustand: null };
      if (d === GRABUNG) return { teile: ['zu', 'auf'].map((was) => h.garten.k.gelenk(`erdloch-${was}`)), frei: [], farben: [], farbe: null, sperre: [], seil: null, spur: null, geflickt: false, balken: null, reihe: null, offen: 0, ziel: 0, steht: Infinity, durch: Infinity, gefallen: 0, zustand: null };
      // Jedes Ende gehört dem Zimmer, in dem es liegt, das äußere dem Garten.
      const enden = (d.hinaus ? [d.a, d.b] : [d.a]).map((p) => abteilBei(h, p.x, p.z)), innen = enden[0]!.k;
      const je = (was: string): Bone[] => enden.map(({ k }, i) => k.gelenk(`${was}-${d.nr}-${i}`));
      return {
        teile: d === LUKE ? je('teil') : d === KLAPPE ? [0, 1].map((i) => innen.gelenk(`teil-${d.nr}-${i}`)) : d.karton ? [] : [innen.gelenk(`teil-${d.nr}-0`)], frei: je('frei'), farben: d.hinaus ? HAUSFARBEN.map((_, i) => innen.gelenk(`farbe-${d.nr}-${i}`)) : [], farbe: null, sperre: je('sperre'), seil: d === OBERLICHT || d.art === 'seil' ? innen.gelenk(`seil-${d.nr}`) : null, spur: d.hinaus && spurVon(WAFFE_FUER[d.art as AusgangArt]) ? innen.gelenk(`spur-${d.nr}`) : null, geflickt: false, balken: d.hinaus ? innen.gelenk(`balken-${d.nr}`) : null, reihe: null,
        offen: 0, ziel: 0, steht: Infinity, durch: Infinity, gefallen: 0, zustand: null,
      };
    });
    for (const d of BRETTER) this.loch(h, d, z);
    this.haustuerklappe(h, z);
    this.fenster(h, z);
    this.luke(h, z);
    this.gitter(h, z);
    // Eigene Würfel: Sonst läge im ganzen übrigen Haus jeder Zettel und jede Diele ein wenig anders.
    this.mauerloch(h, wuerfel(41));
    this.oberlicht(h, wuerfel(43));
    this.abfluss(h, wuerfel(47));
    this.toilette(h);
    { const [zu, auf] = this.wege[GRABUNG.nr]!.teile; baueErdloch(h.garten.k, zu!, auf!, wuerfel(53)); }
    // Die Leiter steht immer da und gehört zur Pappe selbst (karton.ts).
    for (const d of [...KARTONWEGE, STARTLOCH]) { const { frei, sperre, seil } = this.wege[d.nr]!; baueKartonweg(abteilBei(h, d.a.x, d.a.z), d, { frei: frei[0]!, flicken: sperre[0]!, seil }); }
    this.wege.forEach((_, nr) => this.stelle(nr));
  }
  /** Was sich bewegt oder kommt und geht, bleibt an seinem Ende des Weges; Balken und Schlösser hängen innen. */
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    for (const [nr, w] of this.wege.entries()) for (const [i, { x, y, z }] of (nr === GRABUNG.nr ? [GRABUNG.b, GRABUNG.b] : [DURCHGAENGE[nr]!.a, DURCHGAENGE[nr]!.b].map(imPlan)).entries()) {
      for (const b of [w.teile[i], w.frei[i], w.sperre[i], ...(i ? [] : [...w.farben, w.balken, w.seil, w.spur, ...(w.reihe?.gelenke ?? [])])]) if (b) yield [b, { x, z, weit: WEGBEREICH + (y > 1 ? 2.2 : 0), oben: Math.max(6, y + 4.5) }];
    }
  }
  /** Kreuze, Zettel, Balken und Schlösser, die es gerade nicht gibt. `tief`: Die Pappe des Schuhkartons ist für das Alien abgeschnitten, und was oben an ihr hing, schwebte sonst in der Luft. */
  *verborgen(tief: number): Generator<Bone> {
    if (tief > 0) for (const d of KARTONWEGE) if (d.art !== 'bodenloch') { const { frei, sperre, seil } = this.wege[d.nr]!; yield* [...frei, ...sperre, ...(seil ? [seil] : [])]; }
    for (const w of this.wege) for (const b of [...w.frei, ...w.farben, ...w.sperre, ...(w.balken ? [w.balken] : []), ...(w.seil ? [w.seil] : []), ...(w.spur ? [w.spur] : []), ...(w.reihe?.gelenke ?? [])]) if (istWeg(b)) yield b;
  }

  /** Ein Loch im Boden, je Tunnelnetz ein anderes (loecher.ts). */
  private loch(h: Haus, d: D, z: Zufall): void {
    const w = this.wege[d.nr]!, { x, z: zz } = d.a, abteil = abteilBei(h, x, zz), { k } = abteil;
    baueLoch(abteil, w.teile[0]!, LOECHER[d.nr]!.netz, { x, z: zz }, z);
    k.an(w.sperre[0]!, () => k.bei(amBoden(x, 0.1, zz), () => kreuz(k, 1.9, 0.9)));
  }

  /** Das Schild über einem Weg hinaus und der Zettel davor. (x, y, z) ist die Unterkante, daneben hängt das Werkzeug; `drueber`: Neben dem Schild steht hier ein Schrank im Weg. */
  private beschildere({ k }: Abteil, d: D, x: number, y: number, z: number, dreh: number, drueber = false): void {
    const w = this.wege[d.nr]!, weit = drueber ? 0 : 1.7;
    const tafel = [x + Math.cos(dreh) * weit, y + (drueber ? 1.56 : 0.46), z - Math.sin(dreh) * weit, dreh] as const;
    k.an(w.frei[0]!, () => werkzeugtafel(k, WERKZEUG_FUER[d.art as AusgangArt], ...tafel));
    for (const [i, farbe] of HAUSFARBEN.entries()) k.an(w.farben[i]!, () => { fluchtmann(k, x, y, z, dreh, 1.5, farbe); tafelrahmen(k, ...tafel, farbe); farbring(k, d.a, farbe); });
  }
  /** Balken quer davor, daran die Schlösser. `wo`: x am Balken entlang, z zum Betrachter. */
  private verriegle({ k }: Abteil, d: D, wo: Matrix4, breite: number): void {
    const w = this.wege[d.nr]!;
    k.an(w.balken!, () => k.bei(wo, () => {
      k.bei(lage(0, -0.08, -0.07), () => k.quader(breite, 0.16, 0.08, { ...HOLZ, farbe: '#a86f43', linie: 1.2 }));
      for (const s of [-1, 1]) k.bei(lage(s * (breite / 2 - 0.12), 0, -0.02), () => k.blatt(kreis(0.05, 7), { farbe: '#6b6f73', linie: 0.8 }));
    }));
    w.reihe = new Schlossreihe(k, `ausgang-${d.nr}`, wo.clone().multiply(lage(0, 0.02, 0.05)), RIEGEL, 0.44, 1.15);
  }

  /** Was die Waffe des Alien an diesem Ausgang zurücklässt. `wo`: seine Mitte, z zum Betrachter. */
  private beklebe(k: Bastler, d: D, wo: Matrix4): void {
    const { spur } = this.wege[d.nr]!;
    if (spur) k.an(spur, () => k.bei(wo, () => spurVon(WAFFE_FUER[d.art as AusgangArt])!(k)));
  }

  /** Die untere Hälfte der Haustür mit der Katzenklappe darin. Die Flügel darüber gehören dem Alien (`gartentueren.ts`). */
  private haustuerklappe(h: Haus, z: Zufall): void {
    const w = this.wege[KLAPPE.nr]!, { x } = KLAPPE.a, { k, fest } = h.flur, halb = KLAPPENBREITE / 2 + 0.03, breit = (HAUSTUER.bis - HAUSTUER.von) / 2, tuer: Anstrich = { farbe: '#4f8a97', muster: 'tischholz', gross: 0.6, linie: 1.4 };
    k.bei(lage(x, 0, INNEN.z0 + 0.03), () => k.an(fest, () => {
      for (const [a, b] of [[-breit, -halb], [halb, breit]] as const) k.blatt([[a, 0], [b, 0], [b, SCHNITT], [a, SCHNITT]], tuer);
      // Der Rahmen steht über die untere Hälfte der Tür hinaus: Wer im Flitzer sitzt, muss samt Wimpel hindurch.
      const weiss: Anstrich = { farbe: FARBE.creme, muster: 'stift', linie: 1.2 };
      for (const s of [-1, 1]) k.bei(lage(s * (halb + 0.03), 0, 0.03), () => k.brett(0.12, TUERLOCH.hoch + 0.02, 0.1, weiss));
      k.bei(lage(0, TUERLOCH.hoch + 0.02, 0.03), () => k.brett(2 * halb + 0.18, 0.12, 0.1, weiss));
    }));
    // Zwei Flügel, jeder an seiner Seite angeschlagen: Eine Klappe von oben hinge dem im Weg, der im Flitzer hindurchfährt.
    for (const [i, s] of [-1, 1].entries()) k.an(w.teile[i]!, () => k.bei(lage(-s * KLAPPENFLUEGEL / 2, 0.03, 0), () => {
      k.quader(KLAPPENFLUEGEL, TUERLOCH.hoch - 0.06, 0.07, { farbe: FARBE.senf, muster: 'stift', linie: 1.3 });
      for (const v of [1, -1]) k.bei(lage(0, 0.74, v * 0.042, v > 0 ? 0 : Math.PI), () => {
        // Pfote.
        k.blatt(kreis(0.17, 9), { farbe: FARBE.tinte });
        for (const u of [-0.75, -0.25, 0.25, 0.75]) k.bei(lage(Math.sin(u) * 0.32, 0.03 + Math.cos(u) * 0.27, 0), () => k.blatt(kreis(0.072, 7), { farbe: FARBE.tinte }));
      });
    }));
    this.verriegle(h.flur, KLAPPE, lage(x, 0.72, INNEN.z0 + 0.24), KLAPPENBREITE + 0.5);
    this.beschildere(h.flur, KLAPPE, x, TUERLOCH.hoch + 0.2, INNEN.z0 + 0.3, 0);
    k.an(w.frei[0]!, () => zettel(k, x, KLAPPE.a.z + 0.95, 0, z, 0, FARBE.creme));
    this.beklebe(k, KLAPPE, lage(x, TUERLOCH.hoch / 2, INNEN.z0 + 0.09));
    k.an(w.sperre[0]!, () => k.bei(lage(x, TUERLOCH.hoch / 2, INNEN.z0 + 0.14), () => kreuz(k, 2.1, 1.1)));
    const { k: g } = h.garten;
    g.an(w.sperre[1]!, () => g.bei(lage(x, TUERLOCH.hoch / 2, INNEN.z0 - AUSSENWAND - 0.04, Math.PI), () => kreuz(g, 2.1, 1.1)));
  }

  /** Die untere Scheibe des großen Fensters im Flur, hinter der Kommode: Hinauf muss man klettern. Der Rahmen bleibt auch für das Alien stehen, sonst sähe es den Ausgang nicht. */
  private fenster(h: Haus, z: Zufall): void {
    const w = this.wege[FENSTER.nr]!, { breite, unten, oben } = SCHEIBE, fx = INNEN.x1 + HALB, fz = FENSTER.a.z, { k, fest, oben: hoch } = h.flur;
    k.an(fest, () => {
      for (const s of [-1, 1]) k.bei(lage(fx, PLATTE, fz + s * (breite / 2)), () => k.quader(AUSSENWAND + 0.1, oben - PLATTE + 0.06, 0.12, { ...LEISTE, linie: 1.1 }));
      for (const y of [unten - 0.08, oben]) k.bei(lage(fx, y, fz), () => k.quader(AUSSENWAND + 0.16, 0.1, breite + 0.1, { ...LEISTE, linie: 1.1 }));
    });
    // Darüber der Rest des Fensters, zum Himmel hin.
    k.an(hoch, () => k.bei(lage(INNEN.x1 - 0.03, 9.4, fz, -R), () => {
      k.blatt(kasten(4.6, 3.6), { farbe: '#bfe0ea', licht: [0.35, 0.1], linie: 1.3 });
      for (const [x, y, g] of [[-1, 0.7, 1], [0.9, -0.5, 0.8]] as const) for (const [dx, r] of [[-0.5, 0.34], [0, 0.5], [0.5, 0.32]] as const) k.bei(lage(x + dx * g, y, 0.012 + dx * 0.01), () => k.blatt(kreis(r * g, 10), { farbe: FARBE.creme, licht: [0.3, 0.05] }));
      for (const x of [-2.4, 0, 2.4]) k.bei(lage(x, -1.9, 0.08), () => k.brett(x ? 0.4 : 0.24, 3.8, 0.2, { ...LEISTE, linie: 1.3 }));
      for (const y of [-2, 1.7]) k.bei(lage(0, y, 0.08), () => k.brett(5.24, 0.4, 0.22, { ...LEISTE, linie: 1.3 }));
    }));
    k.an(w.teile[0]!, () => {
      // Von der Angel nach rechts; die Scheibe ist ein Glanz, echte Durchsicht kostete einen vierten Zeichenaufruf.
      const b = breite - 0.14, hh = oben - unten - 0.04, holz: Anstrich = { ...LEISTE, farbe: '#f3e3bf', linie: 1.1 };
      for (const y of [0, hh - 0.1]) k.bei(lage(b / 2, y, 0), () => k.quader(b, 0.1, 0.09, holz));
      for (const x of [0.05, b / 2, b - 0.05]) k.bei(lage(x, 0, 0), () => k.quader(0.09, hh, 0.09, holz));
      k.bei(lage(b / 2, hh / 2, 0), () => { for (const [x, br] of [[-0.6, 0.16], [0.2, 0.09], [0.75, 0.2]] as const) k.bei(lage(x, 0, 0), () => k.fleck(FLECK.schein, br, hh * 0.45, '#ffffff', 0.4, 0.3, 0.25)); });
    });
    this.verriegle(h.flur, FENSTER, lage(INNEN.x1 - 0.12, unten + 0.62, fz, -R), 2.3);
    this.beschildere(h.flur, FENSTER, INNEN.x1 - 0.3, oben + 0.5, fz, -R);
    // Einer auf der Kommode und einer unten davor: Von dort sieht man das Fenster kaum.
    k.an(w.frei[0]!, () => { zettel(k, INNEN.x1 - 1.7, fz, -R, z, PLATTE, FARBE.creme); zettel(k, INNEN.x1 - 5.6, fz, -R, z, 0, FARBE.creme); });
    this.beklebe(k, FENSTER, lage(INNEN.x1 + 0.02, (unten + oben) / 2, fz, -R));
    k.an(w.sperre[0]!, () => k.bei(lage(INNEN.x1 - 0.02, (unten + oben) / 2, fz, -R), () => kreuz(k, 2.2, 1.4)));
    const { k: g } = h.garten;
    g.an(w.sperre[1]!, () => g.bei(lage(INNEN.x1 + AUSSENWAND + 0.02, (unten + oben) / 2, fz, R), () => kreuz(g, 2.2, 1.4)));
  }

  /** Kellerluke im Schlafzimmer und die Klappe draußen, zu der sie führt. */
  private luke(h: Haus, z: Zufall): void {
    const w = this.wege[LUKE.nr]!;
    for (const [i, p] of [LUKE.a, LUKENSCHACHT].entries()) {
      const { k, fest } = abteilBei(h, p.x, p.z);
      k.an(fest, () => grube(k, p.x, p.z, 1.6, 1.6));
      k.an(w.teile[i]!, () => k.bei(lage(0.86, 0, 0), () => {
        k.quader(1.72, 0.1, 1.72, { farbe: i ? FARBE.laub : FARBE.terrakotta, muster: 'dielen', linie: 1.3 });
        for (const zz of [-0.6, 0.6]) k.bei(lage(0, 0.1, zz), () => k.quader(1.6, 0.05, 0.2, { ...HOLZ, linie: 0.9 }));
      }));
      k.an(w.sperre[i]!, () => k.bei(amBoden(p.x, 0.17, p.z), () => kreuz(k, 1.8, 1.8)));
    }
    this.beklebe(h.schlafzimmer.k, LUKE, amBoden(LUKE.a.x, 0.17, LUKE.a.z));
    // Hier liegt der Balken auf der Klappe, und die Schlösser zeigen nach oben.
    this.verriegle(h.schlafzimmer, LUKE, lage(LUKE.a.x, 0.22, LUKE.a.z - 0.12, 0, -R), 2.2);
    const { k } = h.schlafzimmer;
    this.beschildere(h.schlafzimmer, LUKE, INNEN.x0 + 0.12, 2.1, LUKE.a.z, R);
    k.an(w.frei[0]!, () => zettel(k, LUKE.a.x, LUKE.a.z + 1.45, 0, z, 0, FARBE.creme));
  }

  /** Lüftungsgitter im Wohnzimmer, gleich beim Sofa. */
  private gitter(h: Haus, z: Zufall): void {
    const w = this.wege[GITTER.nr]!, gz = GITTER.a.z, b = GITTERBREITE, { k, fest } = h.wohnzimmer;
    k.an(fest, () => k.bei(lage(INNEN.x0 + 0.03, 0, gz, R), () => { for (const s of [-1, 1]) k.bei(lage(s * (b / 2 + 0.12), 0, 0.03), () => k.brett(0.24, SCHNITT, 0.12, { farbe: '#8d9da1', muster: 'stift', linie: 1.1 })); }));
    k.an(w.teile[0]!, () => {
      const stahl: Anstrich = { farbe: '#aebcbf', muster: 'stift', linie: 1.1 };
      for (const y of [0.03, SCHNITT - 0.13]) k.bei(lage(b / 2, y, 0), () => k.quader(b - 0.04, 0.1, 0.08, stahl));
      for (const x of [0.07, b - 0.07]) k.bei(lage(x, 0.03, 0), () => k.quader(0.1, SCHNITT - 0.08, 0.08, stahl));
      for (let i = 1; i < 5; i++) k.bei(lage(b / 2, 0.03 + i * 0.145, 0, 0, 0.5), () => k.quader(b - 0.2, 0.05, 0.1, stahl));
    });
    this.verriegle(h.wohnzimmer, GITTER, lage(INNEN.x0 + 0.18, 0.72, gz, R), 2.1);
    this.beschildere(h.wohnzimmer, GITTER, INNEN.x0 + 0.12, 1.7, gz, R);
    k.an(w.frei[0]!, () => zettel(k, GITTER.a.x + 0.95, gz, R, z, 0, FARBE.creme));
    this.beklebe(k, GITTER, lage(INNEN.x0 + 0.17, SCHNITT / 2, gz, R));
    k.an(w.sperre[0]!, () => k.bei(lage(INNEN.x0 + 0.14, SCHNITT / 2, gz, R), () => kreuz(k, 1.4, 0.8)));
    const { k: g } = h.garten;
    g.an(w.sperre[1]!, () => g.bei(lage(INNEN.x0 - AUSSENWAND - 0.04, SCHNITT / 2, gz, -R), () => kreuz(g, 1.4, 0.8)));
  }

  /** Hier ist die Wand schon einmal eingebrochen. Das Loch steckt voller Trümmer; geht es auf, liegen sie links und rechts davor. */
  private mauerloch(h: Haus, z: Zufall): void {
    const w = this.wege[MAUERLOCH.nr]!, { x } = MAUERLOCH.a, { breite: b, hoch } = TRUEMMERLOCH, { k, fest, wand, boden } = h.schlafzimmer, { k: g, fest: aussen, wand: hoehe } = h.garten;
    const stein = (l: Bastler, gross: number, n: number): void => l.quader(gross * (0.9 + z() * 0.5), gross * (0.6 + z() * 0.3), gross * (0.7 + z() * 0.4), { farbe: ['#c98d6c', '#d9a184', '#b9775a', '#cdbfa6'][n % 4]!, muster: 'stift', linie: 1.2 }, 0.06, z);
    // Ausgebrochene Ziegel am Rand, innen und außen: Sonst wäre es ein Fenster ohne Scheibe. Jeder zweite steht einen Fingerbreit vor, denn sie überdecken einander.
    for (const [l, unten, oben, m] of [[k, fest, wand, lage(x, 0, INNEN.z0)], [g, aussen, hoehe, lage(x, 0, INNEN.z0 - AUSSENWAND, Math.PI)]] as const) l.bei(m, () => {
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const y = i * 0.3, tief = 0.06 + z() * 0.2; l.an(y < SCHNITT - 0.2 ? unten : oben, () => l.bei(lage(s * (b / 2 + 0.16 - tief), y, 0.03 + (i % 2) * 0.02, 0, 0, (z() - 0.5) * 0.16), () => l.quader(0.42, 0.27, 0.12, { farbe: i % 2 ? '#c98d6c' : '#d9a184', muster: 'stift', linie: 1.1 }))); }
      for (let i = 0; i < 5; i++) l.an(oben, () => l.bei(lage(-b / 2 + 0.18 + i * 0.36, hoch - 0.1 - z() * 0.16, 0.06 + (i % 2) * 0.02, 0, 0, (z() - 0.5) * 0.3), () => l.quader(0.4, 0.27, 0.12, { farbe: i % 2 ? '#b9775a' : '#d9a184', muster: 'stift', linie: 1.1 })));
      // Sprünge in der Tapete.
      l.an(oben, () => { for (const [a, ho, p, q] of [[-0.9, 1.6, -1.5, 2.5], [-1.5, 2.5, -1.3, 3.1], [-1.5, 2.5, -2, 2.8], [0.8, 1.7, 1.2, 2.4], [1.2, 2.4, 1.8, 2.6], [0.1, 1.7, 0.2, 2.6]] as const) l.linie([a, ho, 0.02], [p, q, 0.02], 2.6); });
    });
    k.an(w.teile[0]!, () => {
      for (const [i, [dx, y, dz, gross]] of ([[-0.6, 0, 0, 0.62], [0.05, 0, 0.1, 0.72], [0.62, 0, -0.05, 0.6], [-0.35, 0.42, -0.1, 0.6], [0.34, 0.44, 0, 0.62], [-0.02, 0.8, -0.1, 0.5]] as const).entries()) k.bei(lage(dx, y, dz - 0.25, z() * 0.8), () => stein(k, gross, i));
      k.bei(lage(-0.5, 0.2, 0.3, 0.2, 0, 0.9), () => k.quader(0.14, 1.5, 0.1, { ...HOLZ, farbe: '#a86f43', linie: 1.1 }));
    });
    k.an(boden, () => { for (let i = 0; i < 9; i++) k.bei(amBoden(x + (z() - 0.5) * 3, 0.03, INNEN.z0 + 0.35 + z() * 1.1, z() * 6), () => k.blatt(kreis(0.06 + z() * 0.1, 5), { farbe: i % 2 ? '#c98d6c' : '#cdbfa6', linie: 0.8 })); });
    k.an(fest, () => { for (const [i, s] of [-1, 1].entries()) k.bei(lage(x + s * 1.35, 0, INNEN.z0 + 0.42, s), () => stein(k, 0.5, i)); });
    this.verriegle(h.schlafzimmer, MAUERLOCH, lage(x, 0.72, INNEN.z0 + 0.42), 2.3);
    this.beschildere(h.schlafzimmer, MAUERLOCH, x, hoch + 0.35, INNEN.z0 + 0.14, 0, true);
    k.an(w.frei[0]!, () => zettel(k, x, MAUERLOCH.a.z + 1.2, 0, z, 0, FARBE.creme));
    this.beklebe(k, MAUERLOCH, lage(x, 0.8, INNEN.z0 + 0.16));
    k.an(w.sperre[0]!, () => k.bei(lage(x, 0.8, INNEN.z0 + 0.4), () => kreuz(k, 1.9, 1.3)));
    g.an(w.sperre[1]!, () => g.bei(lage(x, 0.8, INNEN.z0 - AUSSENWAND - 0.14, Math.PI), () => kreuz(g, 1.9, 1.3)));
  }

  /** Ein Fenster hoch unter der Decke des Flurs. Ist es auf, hängt das Seil vom Greifhaken herunter; die Schlösser sitzen unten an der Kurbel. */
  private oberlicht(h: Haus, z: Zufall): void {
    const w = this.wege[OBERLICHT.nr]!, { x } = OBERLICHT.a, { breite: b, unten, oben } = LUKENMASS, { k, fest, oben: hoch } = h.flur, wand = INNEN.z0;
    k.an(hoch, () => {
      for (const s of [-1, 1]) k.bei(lage(x + s * (b / 2 + 0.1), unten - 0.1, wand - HALB), () => k.quader(0.22, oben - unten + 0.2, AUSSENWAND + 0.24, { ...LEISTE, linie: 1.2 }));
      for (const y of [unten - 0.12, oben]) k.bei(lage(x, y, wand - HALB), () => k.quader(b + 0.46, 0.16, AUSSENWAND + 0.34, { ...LEISTE, linie: 1.2 }));
      // Das Gestänge der Kurbel.
      k.bei(lage(x + b / 2 + 0.55, 1, wand + 0.1), () => k.quader(0.08, unten + 0.6, 0.08, { farbe: '#8d999c', linie: 0.9 }));
    });
    k.an(fest, () => k.bei(lage(x, 0, wand + 0.06), () => { k.brett(2.2, SCHNITT, 0.12, { farbe: '#4f8a97', muster: 'tischholz', linie: 1.3 }); k.bei(lage(0.92, 0.45, 0.2), () => { k.quader(0.1, 0.1, 0.3, { farbe: '#8d999c', linie: 0.9 }); k.bei(lage(0, -0.01, 0.18), () => k.quader(0.12, 0.43, 0.08, { farbe: FARBE.terrakotta, linie: 1 })); }); }));
    k.an(w.teile[0]!, () => {
      const holz: Anstrich = { ...LEISTE, farbe: '#f3e3bf', linie: 1.1 }, hh = oben - unten - 0.06;
      for (const y of [0, -hh + 0.12]) k.bei(lage(0, y - 0.12, 0), () => k.quader(b - 0.06, 0.12, 0.1, holz));
      for (const s of [-1, 0, 1]) k.bei(lage(s * (b / 2 - 0.1), -hh, 0), () => k.quader(0.1, hh, 0.1, holz));
      k.bei(lage(0, -hh / 2, 0.02), () => k.blatt(kasten(b - 0.2, hh - 0.1), { farbe: '#bfe0ea', licht: [0.35, 0.1], linie: 0.8 }));
      k.bei(lage(0, -hh / 2, -0.02, Math.PI), () => k.blatt(kasten(b - 0.2, hh - 0.1), { farbe: '#bfe0ea', licht: [0.35, 0.1], linie: 0.8 }));
    });
    k.an(w.seil!, () => {
      const seil: Anstrich = { farbe: '#e8c98a', muster: 'stift', linie: 1 };
      k.schlauch([[x, unten + 0.12, wand - 0.5], [x, unten + 0.16, wand + 0.12], [x, unten - 0.4, wand + 0.3], [x + 0.05, 1.6, wand + 0.38], [x, 0.1, wand + 0.44], [x + 0.4, 0.06, wand + 0.8]], 0.055, 5, seil);
      for (let y = 0.6; y < unten - 0.3; y += 0.7) k.bei(lage(x + 0.03, y, wand + 0.38), () => k.kugel(0.12, 6, seil, 0.1));
      for (const s of [-1, 1]) k.schlauch([[x, unten + 0.12, wand - 0.4], [x + s * 0.2, unten + 0.2, wand - 0.66], [x + s * 0.24, unten - 0.06, wand - 0.72]], 0.05, 5, { farbe: '#b9c6ca', linie: 1 });
    });
    this.verriegle(h.flur, OBERLICHT, lage(x, 0.72, wand + 0.3), 1.9);
    this.beschildere(h.flur, OBERLICHT, x, 1.7, wand + 0.14, 0, true);
    // Der Pfeil sagt, dass es hinaufgeht.
    k.an(w.frei[0]!, () => { zettel(k, x, OBERLICHT.a.z + 1.1, 0, z, 0, FARBE.creme); k.bei(lage(x + 1.05, 2.75, wand + 0.05), () => { k.zug([[0, 0], [0, 1]], FARBE.laub, 14); k.zug([[-0.34, 0.6], [0, 1.02], [0.34, 0.6]], FARBE.laub, 14); }); });
    this.beklebe(k, OBERLICHT, lage(x, (unten + oben) / 2, wand + 0.12));
    k.an(w.sperre[0]!, () => { k.bei(lage(x, (unten + oben) / 2, wand + 0.16), () => kreuz(k, 2.2, 1.7)); k.bei(lage(x, SCHNITT / 2, wand + 0.32), () => kreuz(k, 1.9, 0.8)); });
    const { k: g } = h.garten;
    g.an(w.sperre[1]!, () => g.bei(lage(x, (unten + oben) / 2, wand - AUSSENWAND - 0.16, Math.PI), () => kreuz(g, 2.2, 1.7)));
  }

  /**
   * Das dicke Abflussrohr in der Garage, unten in der Mauer unter dem Rolltor. Ein Pfropfen steckt darin, bis ihn jemand mit dem Pömpel herauszieht. Die Garage liegt tiefer als die
   * Einfahrt: In der Mauer macht es einen Knick nach oben und endet draußen als Stutzen im Pflaster.
   */
  private abfluss(h: Haus, z: Zufall): void {
    const w = this.wege[ABFLUSS.nr]!, { x: ax, z: az } = ABLAUF, { k, fest, boden } = h.garage, { k: g, fest: aussen, boden: rasen } = h.garten, r = SCHNITT / 2, blech: Anstrich = { farbe: '#8fa5ab', muster: 'stift', linie: 1.3 };
    const { x: gx, z: gz } = ABFLUSS.b, pfuetze = (l: Bastler, gross: number): void => l.blatt(kreis(1, 14).map(([p, q]): P2 => [p * gross * (0.86 + z() * 0.2), q * 0.62 * (0.86 + z() * 0.2)]), { farbe: '#8fb98a', muster: 'papier', linie: 1.2, licht: [0.2, 0.1] });
    // Ein Rohr mit Kragen vor der Wand, x zeigt aus ihr heraus. Hinten ist es dunkel: Dort geht es um die Ecke.
    k.an(fest, () => k.bei(lage(ax, 0, az, Math.PI), () => {
      k.bei(lage(0, r, 0, 0, 0, -R), () => k.drehkoerper([[r - 0.09, 0], [r - 0.09, 0.34], [r - 0.01, 0.34], [r - 0.01, 0.18], [r - 0.05, 0.18], [r - 0.05, 0]], 14, blech));
      k.bei(lage(0.012, r, 0, R), () => { k.blatt(kasten(ROHRBREITE, SCHNITT), { farbe: '#7b6a5c', muster: 'stift', linie: 1 }); k.bei(lage(0, 0, 0.01), () => k.blatt(kreis(r - 0.07, 14), { farbe: '#1f1613' })); });
    }));
    // Draußen steht der Stutzen eine Handbreit aus dem Boden, daneben lehnt sein Gitter.
    g.an(aussen, () => g.bei(lage(gx, 0, gz), () => {
      g.drehkoerper([[r - 0.09, 0.02], [r - 0.09, 0.26], [r + 0.03, 0.26], [r + 0.03, 0.14], [r - 0.02, 0.14], [r - 0.02, 0]], 16, blech);
      g.bei(lage(-0.62, 0.3, 0.1, 0.3, 0, 0.5), () => { for (let i = -2; i <= 2; i++) g.bei(lage(0, i * 0.13, 0), () => g.quader(0.05, 0.05, 0.62, blech)); for (const s of [-1, 1]) g.bei(lage(0, -0.3, s * 0.3), () => g.quader(0.07, 0.62, 0.06, blech)); });
    }));
    g.an(rasen, () => { g.bei(amBoden(gx, 0.026, gz), () => pfuetze(g, 0.95)); g.bei(amBoden(gx, 0.05, gz), () => g.blatt(kreis(r - 0.07, 14), { farbe: '#1f1613' })); });
    k.an(boden, () => k.bei(amBoden(ax - 0.95, 0.03, az), () => pfuetze(k, 0.7)));
    k.an(w.teile[0]!, () => {
      k.bei(lage(0, 0, 0, 0, 0, R), () => k.drehkoerper([[0, -0.1], [r - 0.12, -0.04], [r - 0.1, 0.1], [r * 0.5, 0.24], [0, 0.28]], 11, { farbe: '#6f8f52', muster: 'stift', linie: 1.3 }));
      // Haare, ein Knopf und eine Gräte.
      for (const [y, zz, l] of [[0.1, 0.1, 0.3], [-0.12, -0.1, 0.36], [0.02, -0.2, 0.26]] as const) k.schlauch([[-0.2, y, zz], [-0.34, y - 0.12, zz + 0.05], [-0.32, y - l, zz + 0.1]], 0.025, 4, { farbe: FARBE.tinte, linie: 0 });
      k.bei(lage(-0.26, 0.12, -0.08, -R), () => k.blatt(kreis(0.09, 9), { farbe: FARBE.terrakotta, linie: 1 }));
    });
    this.verriegle(h.garage, ABFLUSS, lage(ax - 0.48, 0.72, az, -R), 1.9);
    this.beschildere(h.garage, ABFLUSS, ax - 0.2, 1.4, az, -R, true);
    k.an(w.frei[0]!, () => zettel(k, ax - 1.9, az, -R, z, 0, FARBE.creme));
    this.beklebe(k, ABFLUSS, lage(ax - 0.3, r, az, -R));
    k.an(w.sperre[0]!, () => k.bei(lage(ax - 0.42, r, az, -R), () => kreuz(k, 1.4, 0.8)));
    g.an(w.sperre[1]!, () => g.bei(amBoden(gx, 0.3, gz), () => kreuz(g, 1.3, 0.9)));
  }

  /** Der Klodeckel im Bad und das Rohr im Garten (kloausgang.ts). */
  private toilette(h: Haus): void {
    const { teile, frei, farben, sperre } = this.wege[TOILETTE.nr]!;
    baueKloausgang(h, { deckel: teile[0]!, frei, farben, sperre });
    this.verriegle(h.badezimmer, TOILETTE, RIEGELORT, 2.4);
    this.beklebe(h.badezimmer.k, TOILETTE, amBoden((KLO.x0 + KLO.x1) / 2, KLO.brille + 0.05, (KLO.z0 + KLO.z1) / 2));
  }

  // -------------------------------------------------------------- Bewegung

  neu(): void { for (const w of this.wege) { w.zustand = null; w.steht = w.durch = Infinity; w.reihe?.neu(); } }
  /** Eben ist jemand hindurch: Was er angestoßen hat, schwingt hinter ihm aus. */
  schwinge(nr: number): void { const w = this.wege[nr]; if (w && !this.sanft) w.durch = 0; }
  /** `frei`: ob die Menschen den Ausgang freigeschaltet haben (tun.ts). Erst dann hängen dort Fluchtschild und Farbe; das Alien kennt seine Ausgänge und sieht sie immer. */
  setze(alle: readonly DurchgangSicht[], frei: (d: DurchgangSicht) => boolean = () => true): void {
    for (const d of alle) {
      const w = this.wege[d.nr];
      if (!w) continue;
      w.reihe?.setze(d.zustand === 'zu' || d.zustand === 'unbekannt' ? 0 : d.riegel, d.zustand === 'offen' ? d.riegel : d.auf, d.fortschritt);
      const farbe = frei(d) ? d.farbe : null, geflickt = d.geflickt === true;
      if (d.zustand === w.zustand && farbe === w.farbe && geflickt === w.geflickt) continue;
      w.farbe = farbe;
      w.geflickt = geflickt;
      w.ziel = d.zustand === 'offen' ? 1 : 0;
      if (w.zustand === null) { w.offen = w.ziel; w.gefallen = d.zustand === 'verriegelt' ? 0 : 1; }
      w.zustand = d.zustand;
      this.geaendert = true;
      this.stelle(d.nr);
    }
  }
  /** Liefert, ob etwas dazukam oder wegfiel. */
  aktualisieren(dt: number): boolean {
    let neu = this.geaendert;
    this.geaendert = false;
    this.wege.forEach((w, nr) => {
      if (w.reihe?.aktualisieren(dt)) neu = true;
      const liegt = w.zustand === 'verriegelt' ? 0 : 1;
      if (w.offen === w.ziel && w.gefallen === liegt) {
        if (w.steht >= NACHFEDERN && w.durch >= SCHWINGT) return;
        w.steht += dt; w.durch += dt;
        this.stelle(nr);
        return;
      }
      neu = true;
      w.steht = 0; w.durch = Infinity;
      w.gefallen = liegt ? Math.min(1, w.gefallen + dt / BALKENFALL) : 0;
      // Erst fällt der Balken, dann geht es auf.
      if (w.balken === null || w.gefallen > 0.5 || w.ziel === 0) w.offen += klemme(w.ziel - w.offen, -dt / OEFFNEN, dt / OEFFNEN);
      this.stelle(nr);
    });
    return neu;
  }
  private stelle(nr: number): void {
    const w = this.wege[nr]!, ganz = w.offen * w.offen * (3 - 2 * w.offen), nach = this.sanft ? 0 : nachfedern(w.steht), pendelt = schwingen(w.durch), da = (b: Bone, an: boolean): void => { if (an) b.matrix.identity(); else b.matrix.makeScale(0, 0, 0); };
    for (const b of w.frei) da(b, w.zustand !== 'zu' && w.zustand !== 'unbekannt');
    for (const [i, b] of w.farben.entries()) da(b, i === w.farbe && w.zustand !== 'zu' && w.zustand !== 'unbekannt');
    const d = DURCHGAENGE[nr]!;
    // Vom Rand des Schuhkartons rollt es sich nach unten ab.
    if (w.seil) { if (ganz > 0) w.seil.matrix.copy(pendeln(d, 0.1 * nach + 0.14 * pendelt)).multiply(new Matrix4().makeScale(1, ganz, 1).setPosition(0, d.karton ? PAPPE.hoehe * (1 - ganz) : 0, 0)); else w.seil.matrix.makeScale(0, 0, 0); }
    for (const b of w.sperre) da(b, w.zustand === 'zu');
    if (w.spur) da(w.spur, w.geflickt && w.zustand === 'verriegelt');
    if (w.balken) { if (w.gefallen >= 1) w.balken.matrix.makeScale(0, 0, 0); else w.balken.matrix.makeTranslation(0, -1.2 * w.gefallen * w.gefallen, 0); }
    const setze = (i: number, m: Matrix4): void => { w.teile[i]!.matrix.copy(m); };
    // Offen schlägt es an und federt, wer sich hindurchzwängt, nimmt es ein Stück mit; und zu prallt es höchstens zurück.
    const o = ganz + (w.offen < 1 ? 0.06 * Math.abs(nach) : 0.13 * nach - 0.3 * pendelt), klappert = Math.abs(nach) * 0.16 + Math.abs(pendelt) * 0.22;
    switch (d.art) {
      case 'brett': setze(0, lage(d.a.x + ganz * 0.35, 0.03 + ganz * 0.05 + klappert * 0.7, d.a.z + ganz * 1.35, ganz * 0.34, ganz * 0.04 + klappert * 0.4, (nach + pendelt) * 0.12)); break;
      // Nach draußen, bis sie links und rechts neben dem Weg stehen.
      case 'klappe': [-1, 1].forEach((s, i) => setze(i, lage(KLAPPE.a.x + s * (KLAPPENBREITE / 2 - 0.04), 0, INNEN.z0 - HALB, -s * o * 1.5))); break;
      case 'fenster': setze(0, lage(INNEN.x1 + HALB, SCHEIBE.unten + 0.02, FENSTER.a.z - SCHEIBE.breite / 2 + 0.07, -R + o * 1.35)); break;
      case 'luke':
        setze(0, lage(LUKE.a.x - 0.86, 0.03, LUKE.a.z, 0, 0, o * 1.9));
        setze(1, lage(LUKENSCHACHT.x + 0.86, 0, LUKENSCHACHT.z, Math.PI, 0, o * 1.9));
        break;
      // Es schwingt nach draußen auf wie eine kleine Tür.
      case 'gitter': setze(0, lage(INNEN.x0 - HALB, 0, GITTER.a.z + GITTERBREITE / 2, R + o * 1.5)); break;
      // Der Haufen sackt zusammen, bis man darüber hinwegkommt.
      case 'mauerloch': setze(0, lage(MAUERLOCH.a.x, 0, INNEN.z0 - 0.05).multiply(new Matrix4().makeScale(1 + o * 0.35, 1 - o * 0.82, 1 + o * 0.5))); break;
      case 'oberlicht': setze(0, lage(OBERLICHT.a.x, LUKENMASS.oben - 0.02, INNEN.z0 - HALB, 0, o * 1.3)); break;
      // Die Erde bricht auf, und das Loch ist da.
      case 'grabung': for (const [i, g] of [1 - ganz, ganz].entries()) setze(i, lage(ERDLOCH.x, 0, ERDLOCH.z).multiply(new Matrix4().makeScale(g, i ? g * (1 + 0.2 * Math.abs(nach)) : g, g))); break;
      // Der Pfropfen fliegt heraus und liegt dann daneben.
      case 'abfluss': setze(0, lage(ABLAUF.x - 0.2 - o * 1.1, SCHNITT / 2 - o * 0.12, ABLAUF.z - o * 0.9, o * 2.2)); break;
      case 'toilette': setze(0, deckellage(o)); break;
    }
  }
}
