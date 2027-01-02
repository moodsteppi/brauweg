/**
 * Wo in der Welt repariert wird, und wo die Menschen das Terrarium öffnen. Jede Station hat ein Werkfeld: eine Ebene am kaputten Ding, zur Kamera am Ende des Flugs gewandt. Auf ihr liegen
 * die Teile des Minispiels als echte Modelle (werkfeld.ts), und auf ihr landet der Finger: Sein Strahl von der Kamera trifft die Ebene, und die
 * Stelle dort ist dieselbe Koordinate, mit der die Spiele schon immer rechnen (720 × 360 quer, hochkant ein schmales hohes Feld).
 *
 * Nur Rechnen: kein three.js, kein Browser. Die Kamera steht beim Spielen still und genau in `endlage`; deshalb braucht das Treffen keine Szene
 * und lässt sich für jedes Bildmaß hin und zurück prüfen.
 */
import { FILTERKLAPPE } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { WURMLOCHRING } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt3, SpielArt, TerrariumArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DAMM, SCHNEISE, WILDGARTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import { TERRARIUMFELD } from '@brauweg/schuhkarton-kern/jagd/werte';
import { ortIn, winkelIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';

import { insBild } from '../ebene';
import { richtungAus, type Kameralage } from '../kamera';
import { DECKEL_Y, LOCH, SCHALE, SCHEIBE_Z } from '../modelle/terrariummass';
import { KOBELTOR } from '../modelle/wildgarten/kobelmass';

/** Eine Stelle auf dem Feld, nach rechts und nach UNTEN gezählt. */
export interface Ort { x: number; y: number }
export interface Feld extends Ort { b: number; h: number }
export const QUERFELD: Feld = { x: 0, y: 0, b: 720, h: 360 };
/** Die Mitte ist in beiden Feldern dieselbe Stelle, x = 360. Nur der Kessel steht etwas links davon. */
const HOCHFELD: Feld = { x: 160, y: -130, b: 400, h: 580 };
/** Am Terrarium ist es hochkant dasselbe Feld wie quer. */
const GLASFELD: Feld = { x: 0, y: 0, ...TERRARIUMFELD };
/** Wofür es ein Werkfeld gibt: jede Reparatur und die drei Aufgaben am Terrarium. */
export type Werkart = SpielArt | TerrariumArt;
export const istAmTerrarium = (w: string): w is TerrariumArt => w === 'schnitt' || w === 'haken' || w === 'gloeckchen';
export const feldFuer = (spiel: Werkart, hoch: boolean): Feld => (istAmTerrarium(spiel) ? GLASFELD : !hoch ? QUERFELD : spiel === 'kessel' ? { ...HOCHFELD, x: 104, b: 424 } : HOCHFELD);
/** Ab so viel Breite je Höhe gilt das Bild als quer; genau so fragt es auch `useHochkant`. */
export const istHoch = (seiten: number): boolean => seiten <= 1;

/** Ein Platz für das Feld: seine Mitte in der Welt und wie viele Meter eine Einheit dort misst. */
interface Platz { mitte: Punkt3; mass: number }
interface Station {
  quer: Platz;
  hoch: Platz;
  /** Wohin die Kamera schaut. */
  gier: number;
  neigung: number;
  /** 0: Das Feld steht wie eine Wand. Eine Vierteldrehung: Es liegt am Boden oder auf dem Topf. */
  kipp?: number;
  /** So weit kann die Kamera davor zurück, bevor etwas im Weg steht (Meter). Reicht das nicht, macht sie weiter auf. */
  platz: number;
  /** Was davon ganz im Bild sein muss, wenn es weniger ist als das Feld. */
  sicht?: { quer: Feld; hoch: Feld };
  /** Was im Anflug hierher anders ist als sonst. */
  bogen?: Partial<Bogen>;
}
/** Wie die Kamera herfliegt; was die Zahlen bedeuten, steht in anflug.ts. */
export interface Bogen { hin: number; heran: number; dreht: number; spaet: number; steil: number; buckel: number; /** So schnell wandert der Gegenstand in die Bildmitte. */ mitte: number }
const NORD = Math.PI, OST = Math.PI / 2, SUED = 0, WEST = -Math.PI / 2, LIEGT = Math.PI / 2;
/** Vor einem Ausgang muss nur zu sehen sein, worauf geschossen wird, und davor die Waffe: So passt das Feld auch in enge Ecken. */
const SCHUSSFELD = { quer: { x: 164, y: 0, b: 392, h: 340 }, hoch: { x: 164, y: -124, b: 392, h: 540 } } as const;
const p = (x: number, y: number, z: number, mass: number): Platz => ({ mitte: { x, y, z }, mass });
/** In der Garage zählt ihr Bauplan (garagenplan.ts): So wandern die Felder mit, wenn sie im Haus woanders liegt. */
const inDerGarage = (x: number, y: number, z: number, mass: number): Platz => ({ mitte: ortIn({ x, y, z }), mass });
/** Die Dinge selbst stehen in modelle/zimmer.ts, riesenmoebel.ts, garage.ts und sabotage/. */
const amGlas = (x: number, y: number, z: number): Pick<Station, 'quer' | 'hoch'> => ({ quer: p(x, y, z, LOCH.mass), hoch: p(x, y, z, LOCH.mass) });
const STATION: Readonly<Record<Werkart, Station>> = {
  // Der Sicherungskasten im Flur. Links davon ragt das Bücherregal vor, quer rückt das Feld deshalb nach rechts.
  kabel: { quer: p(47.6, 2.8, 0.6, 0.0083), hoch: p(45.75, 3.1, 0.6, 0.0072), gier: NORD, neigung: 0.1, platz: 8 },
  // Auf der Arbeitsplatte (5,5 m hoch). Der Kessel des Spiels steht genau dort, wo sonst der blaue steht.
  kessel: { quer: p(65.4, 6.74, 32.35, 0.0093), hoch: p(65.4, 6.8, 31.85, 0.0085), gier: OST, neigung: 0.2, platz: 7 },
  // Von oben in den roten Topf: Das Feld ist sein Rand.
  suppe: { quer: p(65.94, 7.08, 39.4, 0.0094), hoch: p(66.13, 7.08, 39.4, 0.0094), gier: OST, neigung: 1.08, kipp: LIEGT, platz: 5.5, sicht: { quer: { x: 184, y: 50, b: 352, h: 310 }, hoch: { x: 194, y: 110, b: 332, h: 200 } } },
  // Der offene Schrank unter der Spüle. Gegenüber steht der Esstisch: Weiter weg wäre sie unter seiner Platte.
  rohr: { quer: p(63.24, 2.85, 36, 0.0058), hoch: p(63.24, 2.75, 36, 0.0044), gier: OST, neigung: 0.16, platz: 2.88, bogen: { hin: 2.46, heran: 1.4, dreht: 0.86, spaet: 4.39, steil: 1.29, buckel: 0.93 } },
  // Auf dem Teppich im Schlafzimmer, wo die Wäsche liegt.
  socken: { quer: p(17.4, 0.14, 9.3, 0.009), hoch: p(17.2, 0.14, 9.5, 0.0082), gier: NORD, neigung: 1.2, kipp: LIEGT, platz: 8 },
  // Vor dem Schirm der Stehlampe.
  fliege: { quer: p(28.5, 8.9, 28.1, 0.0112), hoch: p(28.5, 8.9, 28.1, 0.0092), gier: 2.27, neigung: 0.04, platz: 8 },
  muell: { quer: p(44.9, 1.28, 25.2, 0.008), hoch: p(44.2, 1.45, 25.2, 0.0061), gier: NORD, neigung: 0.17, platz: 4, bogen: { hin: 2.001, heran: 2.009, dreht: 0.172, spaet: 4.991, steil: 1.4, buckel: 0.476 } },
  // Bei den Terrarien am Boden neben der Station, in der Gasse zwischen den Tischen. Dahinter steht das Spacarium: Die Kamera schaut deshalb fast senkrecht hinunter.
  katze: { quer: p(43, 0.12, 57.5, 0.0072), hoch: p(43, 0.12, 57.9, 0.0051), gier: NORD, neigung: 1.4, kipp: LIEGT, platz: 8, bogen: { hin: 2.999, heran: 1.18, dreht: 1.452, spaet: 4.628, steil: 1.43, buckel: 1.014 } },
  // Statt des kleinen Regals eines, auf dem sich vier Teller drehen.
  teller: { quer: p(19.6, 5.9, 24.7, 0.0085), hoch: p(19.75, 6.3, 24.7, 0.0076), gier: NORD, neigung: 0.16, platz: 8 },
  // Vor dem Bücherregal: Das obere Brett ist das oberste vom Regal (9 m).
  buecher: { quer: p(40.4, 8.2, 4.9, 0.0095), hoch: p(40.4, 7.45, 4.9, 0.0085), gier: NORD, neigung: 0.08, platz: 9 },
  // Die Lochwand mit dem Werkzeug auf der Kommode.
  lampe: { quer: p(64.2, 7.4, 14.5, 0.0105), hoch: p(64.2, 7.9, 13.8, 0.0082), gier: OST, neigung: 0.05, platz: 8 },
  schalter: { quer: p(30.1, 2.65, 0.9, 0.0085), hoch: p(31.3, 2.9, 0.9, 0.0076), gier: NORD, neigung: 0.1, platz: 8 },
  // In der Küche liegen die Felder der Garage hinter deren Mauer: Die Bögen dorthin sind für alle Bildmaße durchgerechnet (anflug.test.ts).
  // Vor der offenen Motorplatte am Raumschiff (modelle/raumschiff.ts). Sie lehnt sich zurück wie eine Motorhaube, das Feld davor auch, und die Kamera schaut schräg hinein.
  // Aus der Übersicht ist es ein weiter Flug bis ganz nah heran: Sie schaut früh hin, kommt gleichmäßig näher und senkt sich erst, wenn sie über der Mauer zur Küche hinweg ist.
  motor: { quer: inDerGarage(52.5, 2.98, 52.55, 0.0056), hoch: inDerGarage(52.5, 3.02, 52.55, 0.0052), gier: winkelIn(-0.604), neigung: 0.5, kipp: 0.42, platz: 6, bogen: { hin: 2.99, heran: 1.04, dreht: 3.78, spaet: 3.64, steil: 1.51, buckel: 1.06 } },
  // Unten links am Fernseher, von vorn gesehen. Die Mitte liegt so, dass der große Knopf des Spiels genau auf dem vom Gerät sitzt (werkfeld/fernseher.ts).
  // Als Einziger schaut er nach Norden: Die Kamera muss sich ganz umdrehen. Das tut sie, während sie steil von oben schaut und noch weit weg ist, sonst risse sie das Bild herum.
  // Die drei am Glaskasten. Rechts und unten bleibt Luft: Dort schaut sie einem zu, und dort liegt die Leiste. Bei den ersten beiden steht die Kamera in der Höhle, hochkant im Mund davor.
  schnitt: { ...amGlas(LOCH.x, LOCH.y, SCHEIBE_Z + 0.02), gier: NORD, neigung: 0.06, platz: 3.9, sicht: { quer: { x: 0, y: -46, b: 440, h: 356 }, hoch: { x: -6, y: -60, b: 412, h: 400 } } },
  // Das Schloss ist eine Platte mit einer Rinne. Sie sitzt über dem Loch, durch das man eben hineingelangt hat.
  haken: { quer: p(LOCH.x, LOCH.y + 0.12, SCHEIBE_Z + 0.06, 0.0058), hoch: p(LOCH.x, LOCH.y + 0.12, SCHEIBE_Z + 0.06, 0.0058), gier: NORD, neigung: 0.06, platz: 3.9, sicht: { quer: { x: -10, y: -50, b: 420, h: 360 }, hoch: { x: -8, y: -60, b: 416, h: 400 } } },
  // Auf dem Deckel, schräg von oben durch den Schacht: Durch das Gitter sieht man sie hüpfen.
  gloeckchen: { ...amGlas(SCHALE.x, DECKEL_Y + 0.02, SCHALE.z), gier: NORD, neigung: 1.02, kipp: LIEGT, platz: 4, sicht: { quer: { x: 40, y: -20, b: 360, h: 330 }, hoch: { x: 34, y: -40, b: 340, h: 370 } } },
  fernseher: { quer: p(14.313, 4.23, 43.3, 0.0085), hoch: p(15.116, 4.33, 43.3, 0.0078), gier: SUED, neigung: 0.08, platz: 7, bogen: { hin: 2.35, heran: 1.06, dreht: 2, spaet: 1.29, steil: 1.2, buckel: 1.4 } },
  // Über dem linken Ende der Badewanne, wo der Hahn sitzt, von vorn gesehen. Auch sie schaut nach Norden hinaus und muss sich drehen, solange sie noch hoch ist.
  wanne: { quer: p(10.6, 6.75, 60.1, 0.0084), hoch: p(10.6, 7.45, 60.1, 0.0077), gier: SUED, neigung: 0.1, platz: 7.4, bogen: { hin: 5.19, heran: 1.28, dreht: 2.14, spaet: 1.28, steil: 1.44, buckel: 1.1 } },

  // Mitten in der offenen Tür zum Heizraum, so breit wie sie: Dahinter steht der Kessel. Auch hier schaut sie nach Süden und muss sich drehen, solange sie noch hoch ist.
  heizung: { quer: p(30.9, 4.5, 45.55, 0.0062), hoch: p(30.9, 4.9, 45.55, 0.0068), gier: SUED, neigung: 0.08, platz: 6, bogen: { hin: 3.216, heran: 0.899, dreht: 1.846, spaet: 2.11, steil: 1.286, buckel: 1.023 } },
  // Der Glaskasten mit den beiden Erden, von der Tür her: Der Ring liegt knapp vor der vorderen Scheibe, ihre Mitte ist seine.
  planet: { quer: p(57.6, 4.05, 50.8, 0.0094), hoch: p(57.6, 4.05, 50.8, 0.0082), gier: SUED, neigung: 0.14, platz: 5.4, bogen: { hin: 10.848, heran: 1.037, dreht: 2.07, spaet: 3.585, steil: 1.23, buckel: 0.917, mitte: 3.762 } },

  // Die Ausgänge, wenn das Alien sie wieder zumacht. Die Teile stehen genau davor und sind so groß, dass man darauf zielen kann.
  magnet: { quer: p(50, 1.9, 0.62, 0.0088), hoch: p(50, 2.5, 0.62, 0.0076), gier: NORD, neigung: 0.12, platz: 8, sicht: SCHUSSFELD },
  frost: { quer: p(67.0, 7.2, 12.6, 0.0086), hoch: p(67.0, 7.85, 12.6, 0.0076), gier: OST, neigung: 0.1, platz: 8, sicht: SCHUSSFELD },
  // Die Luke liegt gleich hinter der Mauer zum Wohnzimmer: Sie bleibt länger oben, sonst flöge sie hindurch.
  nagler: { quer: p(2.7, 0.14, 19, 0.0086), hoch: p(2.8, 0.14, 19, 0.0078), gier: WEST, neigung: 1.18, kipp: LIEGT, platz: 8, sicht: SCHUSSFELD, bogen: { hin: 2.54, heran: 1.03, dreht: 2.77, spaet: 1.79 } },
  // Etwas neben der Mitte vom Gitter: Links beginnt die Fensterbank.
  schweiss: { quer: p(0.62, 1.9, 28.95, 0.0088), hoch: p(0.62, 2.5, 29.1, 0.0076), gier: WEST, neigung: 0.12, platz: 8, sicht: SCHUSSFELD },
  schaum: { quer: p(14, 1.9, 0.78, 0.0084), hoch: p(14, 2.4, 0.78, 0.0074), gier: NORD, neigung: 0.12, platz: 8, sicht: SCHUSSFELD },
  netz: { quer: p(61.9, 5.4, 0.72, 0.0086), hoch: p(61.9, 5.9, 0.72, 0.0074), gier: NORD, neigung: -0.08, platz: 8, sicht: SCHUSSFELD },
  // In der Garage, am Boden unter dem Rolltor. Zwischen Waschmaschine und Werkbankbein ist wenig Platz, das Feld ist deshalb klein.
  pfropfen: { quer: inDerGarage(63.0, 1.7, 50.88, 0.0043), hoch: inDerGarage(63.0, 2.2, 50.88, 0.0043), gier: winkelIn(OST), neigung: 0.1, platz: 8, sicht: SCHUSSFELD, bogen: { hin: 6, heran: 0.89, dreht: 1.66, spaet: 1.76, steil: 1.02, buckel: 0.74 } },
  // Draußen im Gras: Das Loch liegt dicht an der Hauswand, das Feld davor.
  schwerkraft: { quer: p(42.6, 0.14, -1.4, 0.0086), hoch: p(42.6, 0.14, -1.62, 0.0067), gier: SUED, neigung: 1.18, kipp: LIEGT, platz: 8, sicht: SCHUSSFELD, bogen: { hin: 3.98, heran: 0.89, dreht: 1.41, spaet: 2.77, steil: 1.38, buckel: 0.29 } },
  // Von oben auf die Brille, so wie man davor steht; der Deckel dieses Spiels liegt auf dem echten Klo.
  harpune: { quer: p(27.6, 3.44, 60.93, 0.0086), hoch: p(27.6, 3.44, 60.26, 0.0078), gier: SUED, neigung: 1.12, kipp: LIEGT, platz: 8, sicht: SCHUSSFELD, bogen: { hin: 4.37, heran: 1.65, dreht: 1 } },
  // Hoch oben vor dem Loch im Rolltor.
  kaugummi: { quer: inDerGarage(63.2, 8.2, 51.2, 0.0086), hoch: inDerGarage(63.2, 8.7, 51.2, 0.0076), gier: winkelIn(OST), neigung: 0.06, platz: 8, sicht: SCHUSSFELD, bogen: { hin: 3.2, heran: 1.36, dreht: 3.51, spaet: 2.24, steil: 1.32, buckel: 0.93 } },
  // Zu Damm und Schneise muss sie sich ganz umdrehen, und aus der Übersicht kommt sie von weit her: Die Bögen sind für alle Bildmaße durchgerechnet (anflug.test.ts).
  // Im Wildgarten: vor dem Törchen vom Kobel, vor der Schneise und vor dem Damm, auf der Seite, auf der das Wasser steht.
  harz: { quer: p(KOBELTOR.x, KOBELTOR.y + 0.35, KOBELTOR.z, 0.0084), hoch: p(KOBELTOR.x, KOBELTOR.y + 0.85, KOBELTOR.z, 0.0076), gier: KOBELTOR.gier, neigung: 0.05, platz: 8, sicht: SCHUSSFELD, bogen: { hin: 5.84, heran: 1.23, dreht: 0.992, spaet: 3.447, steil: 1.231, buckel: 0.468 } },
  dornen: { quer: p(SCHNEISE.x, 1.75, WILDGARTEN.z1 - 0.3, 0.0092), hoch: p(SCHNEISE.x, 2.3, WILDGARTEN.z1 - 0.3, 0.0084), gier: SUED, neigung: 0.1, platz: 7.4, sicht: SCHUSSFELD, bogen: { hin: 12.617, heran: 1.119, dreht: 0.949, spaet: 4.435, steil: 1.128, buckel: 1.58 } },
  // Vor dem Sternring an der Scheibe des kleinen Planeten; die Kamera kommt aus der offenen Tür zur Küche.
  faden: { quer: p(WURMLOCHRING.x, WURMLOCHRING.y, WURMLOCHRING.z - 0.5, 0.0078), hoch: p(WURMLOCHRING.x, WURMLOCHRING.y - 0.15, WURMLOCHRING.z - 0.5, 0.0072), gier: SUED, neigung: 0.12, platz: 5.4, sicht: SCHUSSFELD, bogen: { hin: 10.848, heran: 1.037, dreht: 2.07, spaet: 3.585, steil: 1.23, buckel: 0.917, mitte: 3.762 } },
  // Der Filter hängt hoch an der Südwand vom Terrarienraum. Die Kamera bleibt vor dem Aquarium und schaut durch die Scheibe: Quer ist das Feld deshalb größer, sonst endete sie mitten im Glas.
  algen: { quer: p(FILTERKLAPPE.x, 7.6, FILTERKLAPPE.z - 1.1, 0.013), hoch: p(FILTERKLAPPE.x, 7.6, FILTERKLAPPE.z - 1.1, 0.0084), gier: SUED, neigung: 0.1, platz: 8, sicht: SCHUSSFELD, bogen: { hin: 9.822, heran: 0.873, dreht: 1.517, spaet: 2.871, steil: 1.225, buckel: 0.865, mitte: 6 } },
  biber: { quer: p(DAMM.x, 1.9, DAMM.z - 1.1, 0.0092), hoch: p(DAMM.x, 2.5, DAMM.z - 1.1, 0.0084), gier: SUED, neigung: 0.14, platz: 8, sicht: SCHUSSFELD, bogen: { hin: 9.171, heran: 1.257, dreht: 1.01, spaet: 3.243, steil: 1.295, buckel: 1.067, mitte: 5 } },
};

/** Das Feld einer Station, wie es für dieses Bildmaß in der Welt liegt. */
export interface Werklage extends Platz { feld: Feld; /** Muss ganz im Bild sein. */ sicht: Feld; /** Stelle des Felds, die in `mitte` liegt. */ um: Ort; rechts: Punkt3; oben: Punkt3; vorn: Punkt3 }
export function werklage(spiel: Werkart, hoch: boolean): Werklage {
  const s = STATION[spiel], { gier: g, kipp: k = 0 } = s, feld = feldFuer(spiel, hoch), platz = hoch ? s.hoch : s.quer;
  return {
    // Die Plätze stehen in den Höhen der Regeln. In der Garage liegt das Bild tiefer, und die Kamera schaut auf das Bild.
    mitte: insBild(platz.mitte), mass: platz.mass, feld, sicht: s.sicht?.[hoch ? 'hoch' : 'quer'] ?? feld, um: { x: feld.x + feld.b / 2, y: feld.y + feld.h / 2 },
    rechts: { x: -Math.cos(g), y: 0, z: Math.sin(g) }, oben: { x: Math.sin(g) * Math.sin(k), y: Math.cos(k), z: Math.cos(g) * Math.sin(k) }, vorn: { x: -Math.sin(g) * Math.cos(k), y: Math.sin(k), z: -Math.cos(g) * Math.cos(k) },
  };
}
export const bogenZu = (spiel: Werkart): Partial<Bogen> | undefined => STATION[spiel].bogen;

const mal = (a: Punkt3, f: number, b: Punkt3 = { x: 0, y: 0, z: 0 }): Punkt3 => ({ x: b.x + a.x * f, y: b.y + a.y * f, z: b.z + a.z * f }), skalar = (a: Punkt3, b: Punkt3): number => a.x * b.x + a.y * b.y + a.z * b.z;
/** Eine Stelle des Felds in der Welt, `tief` Einheiten davor. */
export function zurWelt(l: Werklage, o: Ort, tief = 0): Punkt3 {
  return mal(l.vorn, tief * l.mass, mal(l.oben, (l.um.y - o.y) * l.mass, mal(l.rechts, (o.x - l.um.x) * l.mass, l.mitte)));
}

const GRAD = Math.PI / 180;
/** So weit offen ist die Kamera vor dem Feld, wenn der Platz reicht, und wo er hochkant nicht reicht, höchstens. */
const OEFFNUNG = 46, WEIT_OFFEN = 72;
/** So viel vom Bild bleibt neben dem Feld frei. */
const RAND = 0.98;
interface Achsen { hin: Punkt3; rechts: Punkt3; oben: Punkt3 }
const achsen = (gier: number, neigung: number): Achsen => ({ hin: richtungAus(gier, neigung), rechts: { x: -Math.cos(gier), y: 0, z: Math.sin(gier) }, oben: { x: Math.sin(gier) * Math.sin(neigung), y: Math.cos(neigung), z: Math.cos(gier) * Math.sin(neigung) } });

/** Wo die Kamera beim Reparieren steht: so nah, dass alle vier Ecken von dem, was man sehen muss, gerade noch im Bild sind. `seiten` ist Breite durch Höhe des Bildes. */
export function endlage(spiel: Werkart, seiten: number): Kameralage {
  const { gier, neigung, platz } = STATION[spiel], l = werklage(spiel, istHoch(seiten)), a = achsen(gier, neigung), { sicht: f } = l;
  const ecken = [[f.x, f.y], [f.x + f.b, f.y], [f.x, f.y + f.h], [f.x + f.b, f.y + f.h]].map(([x, y]) => { const e = zurWelt(l, { x: x!, y: y! }), v = { x: e.x - l.mitte.x, y: e.y - l.mitte.y, z: e.z - l.mitte.z }; return { raus: Math.max(Math.abs(skalar(v, a.rechts)) / seiten, Math.abs(skalar(v, a.oben))) / RAND, vor: skalar(v, a.hin) }; });
  const auf = Math.tan((OEFFNUNG / 2) * GRAD), weit = Math.min(platz, Math.max(...ecken.map((e) => e.raus / auf - e.vor)));
  const offen = Math.max(...ecken.map((e) => e.raus / (weit + e.vor)));
  return { ort: mal(a.hin, -weit, l.mitte), gier, neigung, oeffnung: Math.min(WEIT_OFFEN, Math.max(OEFFNUNG, (2 * Math.atan(offen)) / GRAD)) };
}

/** Wie weit vor dem Feld das liegt, was man anfasst (Einheiten): die Oberseite der Teile. Ohne das träfe man am Rand des Bildes daneben. */
export const GRIFF = 16;
/** Ein Blick durch das fertige Bild auf das Feld einer Station. Einmal je Bildmaß rechnen, dann für jeden Finger fragen. */
export interface Durchblick { lage: Werklage; /** Abstand der Kamera von der Feldmitte in Einheiten. */ weit: number; aufFeld(u: number, v: number, tief?: number): Ort; zumSchirm(o: Ort, tief?: number): Ort }
export function durchblick(spiel: Werkart, seiten: number): Durchblick {
  const l = werklage(spiel, istHoch(seiten)), k = endlage(spiel, seiten), a = achsen(k.gier, k.neigung), auf = Math.tan((k.oeffnung / 2) * GRAD), zurMitte = { x: l.mitte.x - k.ort.x, y: l.mitte.y - k.ort.y, z: l.mitte.z - k.ort.z };
  return {
    lage: l, weit: Math.hypot(zurMitte.x, zurMitte.y, zurMitte.z) / l.mass,
    /** `u` und `v`: Anteil der Bildbreite von links und der Bildhöhe von oben. */
    aufFeld(u, v, tief = GRIFF) {
      const r = mal(a.rechts, (u * 2 - 1) * auf * seiten, mal(a.oben, (1 - v * 2) * auf, a.hin)), t = (skalar(zurMitte, l.vorn) + tief * l.mass) / skalar(r, l.vorn), da = { x: r.x * t - zurMitte.x, y: r.y * t - zurMitte.y, z: r.z * t - zurMitte.z };
      return { x: l.um.x + skalar(da, l.rechts) / l.mass, y: l.um.y - skalar(da, l.oben) / l.mass };
    },
    zumSchirm(o, tief = GRIFF) {
      const w = zurWelt(l, o, tief), v = { x: w.x - k.ort.x, y: w.y - k.ort.y, z: w.z - k.ort.z }, t = skalar(v, a.hin);
      return { x: (skalar(v, a.rechts) / (t * auf * seiten) + 1) / 2, y: (1 - skalar(v, a.oben) / (t * auf)) / 2 };
    },
  };
}
