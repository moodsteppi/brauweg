/**
 * Die Kamera für alle, die nicht mehr mitspielen: entkommen oder für immer behalten. Nur Rechnen, kein three.js und kein Browser.
 *
 * `haus`   Das ganze Haus auf einmal, dieselbe Übersicht wie beim Alien. Damit beginnt es, nach einem Flug von der eigenen Figur hinauf.
 * `frei`   Man fliegt. Vor geht es dorthin, wohin man schaut, auch hinauf und hinab.
 * `folgen` Sie hängt hinter jemandem wie die Kamera, mit der man eben noch selbst gespielt hat, und man sieht sich dabei frei um.
 *
 * Wer den Stick bewegt, fliegt, egal, was vorher war: Dafür gibt es keinen Knopf, den man erst finden müsste. Geschnitten wird nie, außer am Gerät
 * ist weniger Bewegung eingestellt; dann blendet die Szene über (`blendet`).
 */
import { FEST, GRUND, INNEN, klemme } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARAGE } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { MenschId, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { weich } from './anflug';
import { bodenhoehe, tiefe as abgesenkt } from './ebene';
import { Alienkamera, kurz, Menschkamera, menschOeffnung, richtungAus, type Figurenlage, type Kameralage } from './kamera';

export type Zuschauart = 'haus' | 'frei' | 'folgen';
export type Folgeziel = MenschId | 'alien' | 'alien1';
/** Ab sechs Plätzen gibt es zwei Aliens. */
export const ALIENZIELE = ['alien', 'alien1'] as const satisfies readonly Folgeziel[];
/** Welches Alien das ist; null bei einem Menschen. */
export const alienNr = (z: Folgeziel): number | null => (z === 'alien' ? 0 : z === 'alien1' ? 1 : null);
/** Was Finger, Tasten und Controller gerade wollen, je −1 bis 1. */
export interface Lenkung { rechts: number; vor: number; hoch: number }
const RUHT: Lenkung = { rechts: 0, vor: 0, hoch: 0 };

const GRAD = Math.PI / 180;
/** Meter je Sekunde: dicht über dem Boden, ganz oben, und auf welchen Höhen das gilt. */
export const FLIEGT = { langsam: 8, schnell: 30, unten: 2, oben: 32 } as const;
/** So schnell kommt sie auf Tempo und wieder zum Stehen. */
const TRAEGE = 6;
/** Dorthin darf sie: über Haus und Garten und ein Stück darum herum. Vorn mehr, denn von dort schaut man ins Haus hinein. `unten`: über dem Boden, auch über dem der Garage. */
export const RAUM = { x0: GRUND.x0 - 8, x1: GARAGE.x1 + 8, z0: GRUND.z0 - 8, z1: TERRARIENRAUM.z1 + 26, unten: 0.5, oben: 46 } as const;
/** Fast senkrecht hinab und hinauf; ganz senkrecht wüsste niemand mehr, wo vorn ist. */
const NEIGUNG = 1.45;
/** Wie die Kamera des Menschen: So fühlt sich der Finger in beiden gleich an. */
const JE_PX = 0.0058;
/** Unter `nah` sieht man das ganze Alien und volle Wände, über `fern` wieder nur die Hand und abgeschnittene. Dazwischen bleibt es, wie es war. */
export const UMSCHALTEN = { nah: 8.5, fern: 10.5 } as const;
/** Ein Rastschritt am Mausrad, und wie weit zwei Finger von ganz zusammen bis ganz auseinander tragen, beides in Sekunden vollen Flugs. */
export const ZOOM = { rad: 0.28, finger: 1.1 } as const;
/** So viele Meter lässt sie zu allem, was fest ist, und so schnell gleitet sie hinaus, wenn sie darin stehen bleibt. */
const LUFT = 0.35, HINAUS = 7;
/** Je Sekunde: so rasch folgt sie dem Boden, wo er tiefer oder höher wird. */
const SINKT = 10;
/** Sekunden für jeden Wechsel. Der erste ist der lange Flug hinauf. */
const DAUER = { hinauf: 2.6, haus: 1.5, frei: 0.7, folgen: 1.1 } as const;
/** Das Alien ist so viel größer als ein Mensch, dass sie mit demselben Abstand nur seine Socken sähe. */
const ALIEN_MASS = 3.3;
/** Fliegt man über den Knopf los, geht es gleich ein Stück hinein: Sonst sähe man nicht, dass etwas anders ist. */
const HINEIN = { weit: 24, neigung: 0.72 } as const;
/** Weiter weg hört man auch aus der Übersicht nicht zu, sonst wäre es dort oben fast still. */
const OHR = 26;

/** Alles, worin man stecken bleiben könnte. Dünne Platten zählen nicht, durch die ist man gleich hindurch. */
const DICK = FEST.filter((f) => f.dicke > 0.5 && f.y > 0.3).map((f) => ({ x0: f.x - f.b / 2, x1: f.x + f.b / 2, z0: f.z - f.t / 2, z1: f.z + f.t / 2, y0: f.y - f.dicke - abgesenkt(f), y1: f.y - abgesenkt(f) }));

const steckt = (o: Punkt3): (typeof DICK)[number] | undefined =>
  DICK.find((k) => o.x > k.x0 - LUFT && o.x < k.x1 + LUFT && o.z > k.z0 - LUFT && o.z < k.z1 + LUFT && o.y < k.y1 + LUFT && o.y > k.y0 - LUFT);
/** Ein Haar mehr als nötig, sonst hielte die Rundung sie an der Kante fest. */
const HAAR = 0.01;
const RICHTUNGEN = [['x', -1], ['x', 1], ['z', -1], ['z', 1], ['y', 1]] as const;
/** Der kürzeste Weg aus einem Möbel hinaus, wenn sie in einem steckt. Steht gleich das nächste daneben, zählt der Weg auch durch das hindurch. */
export function hinaus(o: Punkt3): Punkt3 | null {
  if (!steckt(o)) return null;
  let best: Punkt3 | null = null, kurzer = Infinity;
  for (const [achse, wohin] of RICHTUNGEN) {
    const p = { ...o };
    for (let i = 0, k = steckt(p); k && i < 12; i++, k = steckt(p)) p[achse] = wohin > 0 ? k[`${achse}1`] + LUFT + HAAR : k[`${achse as 'x' | 'z'}0`] - LUFT - HAAR;
    const weg = Math.abs(p[achse] - o[achse]);
    if (weg < kurzer) { kurzer = weg; best = { x: p.x - o.x, y: p.y - o.y, z: p.z - o.z }; }
  }
  return best;
}

export const flugtempo = (hoehe: number): number => FLIEGT.langsam + (FLIEGT.schnell - FLIEGT.langsam) * klemme((hoehe - FLIEGT.unten) / (FLIEGT.oben - FLIEGT.unten), 0, 1);

/** Dasselbe wie eine Kameralage, nur von dem aus gesagt, worauf sie schaut. So wird aus dem Weg zwischen zweien ein Zoom und kein Sturz. */
interface Blick { ziel: Punkt3; gier: number; neigung: number; /** Halbe Höhe des Bilds am Ziel, in Metern. */ weite: number; /** Tangens des halben Bildwinkels. */ enge: number }
const engeVon = (oeffnung: number): number => Math.tan((oeffnung / 2) * GRAD);
/** So weit ist es bis zu dem, was in der Bildmitte liegt: bis zum Boden, oder ein Stück ins Bild, wenn sie flach schaut. */
const tiefe = (l: Kameralage): number => klemme((l.ort.y - 0.8) / Math.max(0.12, Math.sin(l.neigung)), 3, 130);
function blickAus(l: Kameralage): Blick {
  const t = tiefe(l), r = richtungAus(l.gier, l.neigung), enge = engeVon(l.oeffnung);
  return { ziel: { x: l.ort.x + r.x * t, y: l.ort.y + r.y * t, z: l.ort.z + r.z * t }, gier: l.gier, neigung: l.neigung, weite: t * enge, enge };
}
function lageAus({ ziel, gier, neigung, weite, enge }: Blick): Kameralage {
  const t = weite / enge, r = richtungAus(gier, neigung);
  return { ort: { x: ziel.x - r.x * t, y: ziel.y - r.y * t, z: ziel.z - r.z * t }, gier, neigung, oeffnung: (2 * Math.atan(enge)) / GRAD };
}
const je = (a: number, b: number, t: number): number => a + (b - a) * t;
function dazwischen(a: Blick, b: Blick, t: number): Kameralage {
  return lageAus({
    ziel: { x: je(a.ziel.x, b.ziel.x, t), y: je(a.ziel.y, b.ziel.y, t), z: je(a.ziel.z, b.ziel.z, t) },
    gier: a.gier + kurz(b.gier - a.gier) * t, neigung: je(a.neigung, b.neigung, t), weite: a.weite * (b.weite / a.weite) ** t, enge: je(a.enge, b.enge, t),
  });
}

/** `unten`: im Tunnel oder im Rohr. `irrt`: im Kleiderschrank, unter dem Bett oder in der Höhle. Dort steht sie wie die Kamera dessen, der selbst spielt. */
export interface Folgelage extends Figurenlage { unten?: boolean; irrt?: boolean }
/** Ab hier ist der Flug zu jemandem so gut wie zu Ende: Ist er unter den Dielen, blendet das Haus jetzt aus. */
const FAST_DA = 0.72;

export interface Zuschauerbild {
  /** Wo die Kamera im letzten Bild stand; beim ersten Mal die der eigenen Figur. */
  zuletzt: Kameralage | null;
  seiten: number;
  /** Wo der ist, dem sie folgt; null, wenn er nicht mehr da ist. */
  wo: (z: Folgeziel) => Folgelage | null;
}

export class Zuschauerkamera {
  /** Was Finger, Tasten und Controller gerade wollen. Gefragt wird einmal je Bild. */
  lenkung: () => Lenkung = () => RUHT;
  art: Zuschauart = 'haus';
  /** Wem sie folgt, oder zuletzt gefolgt ist. */
  ziel: Folgeziel | null = null;
  /** Dicht unten: Dann gibt es das ganze Alien zu sehen und volle Wände. Vor dem ersten Bild auch, denn dort kommt sie her. */
  nah = true;

  private readonly oben = new Alienkamera();
  private readonly hinten = new Menschkamera();
  private ort: Punkt3 = { x: 0, y: 0, z: 0 };
  private gier = Math.PI;
  private neigung = 0;
  /** So hoch ist der Boden unter ihr. Er geht weich mit, sonst spränge sie, wenn sie durch die Garagenwand hinausfliegt. */
  private grund = 0;
  private v: Punkt3 = { x: 0, y: 0, z: 0 };
  /** So viele Sekunden vollen Flugs stehen vom Zoomen noch aus. */
  private schub = 0;
  private weg: { von: Blick; t: number; dauer: number } | null = null;
  /** Läuft das Zuschauen schon, und fängt gleich eine andere Art an? */
  private dabei = false;
  private wechselt = false;

  constructor(/** Am Gerät ist weniger Bewegung eingestellt: Sie steht sofort dort, die Szene blendet über. */ private readonly ruhig = false) {
    this.oben.uebersicht = true;
  }

  /** Man spielt (wieder) selbst. Das nächste Zuschauen beginnt von vorn. */
  neu(): void {
    if (!this.dabei && this.art === 'haus') return;
    Object.assign(this, { art: 'haus', ziel: null, nah: true, schub: 0, weg: null, dabei: false, wechselt: false, v: { x: 0, y: 0, z: 0 } });
  }

  /** Springt das nächste Bild an eine andere Stelle? Dann braucht es vorher ein Bild von der alten. */
  get blendet(): boolean { return this.ruhig && (!this.dabei || this.wechselt); }

  /** Hinter wem sie gerade hängt: Mit dem geht sie auch unter die Dielen. Solange sie erst hinfliegt, ist es noch niemand. */
  get dahinter(): MenschId | null { return this.art === 'folgen' && this.ziel !== null && alienNr(this.ziel) === null && !this.wechselt && (!this.weg || this.weg.t > FAST_DA) ? this.ziel as MenschId : null; }
  /** So sehr ist sie gerade in Tropfstadt, 0 bis 1. */
  get stadtnaehe(): number { return this.dahinter === null ? 0 : this.hinten.stadtnaehe; }

  ganzesHaus(): void { if (this.art !== 'haus') { this.art = 'haus'; this.wechselt = true; } }
  /** Über den Knopf: gleich ein Stück hinein. */
  fliege(): void {
    if (this.art === 'frei') return;
    const vorher = this.art;
    this.fliegtLos();
    if (vorher !== 'haus') return;
    this.neigung = HINEIN.neigung;
    this.stelleVor({ x: (INNEN.x0 + INNEN.x1) / 2, y: 0.8, z: (INNEN.z0 + INNEN.z1) / 2 }, HINEIN.weit);
  }
  folge(z: Folgeziel): void {
    if (this.art === 'folgen' && this.ziel === z) return;
    Object.assign(this, { art: 'folgen', ziel: z, wechselt: true });
    this.frisch = true;
  }
  private frisch = false;
  /** Der Knopf geht reihum: erst die Aliens, dann jeder, der noch da ist. */
  folgeNaechstem(da: readonly MenschId[], aliens = 1): void {
    const alle: Folgeziel[] = [...ALIENZIELE.slice(0, aliens), ...da], i = this.ziel === null ? -1 : alle.indexOf(this.ziel);
    // Wer sich gerade losgerissen hat, will erst einmal zu dem zurück, dem er folgte.
    this.folge(this.art === 'folgen' || i < 0 ? alle[(i + 1) % alle.length]! : alle[i]!);
  }

  /** Umsehen, in Bildpunkten des Fingers. Aus der Übersicht heraus heißt ziehen losfliegen. */
  drehe(dx: number, dy: number): void {
    if (!this.dabei || (dx === 0 && dy === 0)) return;
    if (this.art === 'folgen') { this.hinten.drehe(dx, dy); return; }
    this.fliegtLos();
    this.gier = kurz(this.gier - dx * JE_PX);
    this.neigung = klemme(this.neigung + dy * JE_PX, -NEIGUNG, NEIGUNG);
  }
  halte(an: boolean): void { this.hinten.halte(an); }
  /** Vor (positiv) und zurück, in Sekunden vollen Flugs. Aus der Übersicht geht es nur hinein, zurück ist man dort schon. */
  zoome(s: number): void {
    if (!this.dabei || s === 0 || (this.art === 'haus' && s < 0)) return;
    // Wer schon ganz oben ist und noch weiter zurückwill, meint das ganze Haus.
    if (s < 0 && this.art === 'frei' && this.ort.y > RAUM.oben - 6) { this.ganzesHaus(); return; }
    this.fliegtLos();
    this.schub = klemme(this.schub + s, -1.5, 1.5);
  }

  private stand: Kameralage | null = null;
  private seiten = 2;
  /** Von genau dort, wo das Bild gerade ist. Weit oben schaut sie dafür nicht mehr aus so großer Ferne wie durch ein Fernrohr, zeigt aber dasselbe. */
  private fliegtLos(): void {
    if (this.art === 'frei' || !this.stand) return;
    const war = this.art, b = blickAus(this.stand), t = Math.min(b.weite / engeVon(menschOeffnung(this.seiten)), (RAUM.oben - 0.8) / Math.max(0.12, Math.sin(b.neigung)));
    Object.assign(this, { art: 'frei', gier: b.gier, neigung: b.neigung, v: { x: 0, y: 0, z: 0 }, schub: 0 });
    // Hinter jemandem steht sie schon, wie sie soll.
    // Unter den Dielen geht das nicht: Dort fliegt niemand, also steigt sie erst hinauf.
    if (war === 'folgen' && !this.weg && this.stand.ort.y > bodenhoehe(this.stand.ort) + RAUM.unten - 0.3) { this.ort = { ...this.stand.ort }; this.grund = bodenhoehe(this.ort); return; }
    this.stelleVor(b.ziel, t);
    this.wechselt = true;
  }
  private stelleVor(ziel: Punkt3, weit: number): void {
    const r = richtungAus(this.gier, this.neigung);
    const x = ziel.x - r.x * weit, z = ziel.z - r.z * weit;
    this.grund = bodenhoehe({ x, z });
    this.ort = { x, y: Math.max(this.grund + RAUM.unten, ziel.y - r.y * weit), z };
  }

  bild(dt: number, { zuletzt, seiten, wo }: Zuschauerbild): Kameralage {
    this.seiten = seiten;
    const erst = !this.dabei;
    if (erst) { this.dabei = true; this.stand = zuletzt; this.wechselt = zuletzt !== null; }
    const l = this.lenkung(), lenkt = Math.hypot(l.rechts, l.vor, l.hoch) > 0.05;
    // Während sie noch von der eigenen Figur wegfliegt, hält mancher den Stick noch vom Laufen.
    const hinauf = (erst && zuletzt !== null) || (this.weg?.dauer === DAUER.hinauf && this.weg.t < 0.5);
    if (lenkt && this.art !== 'frei' && !hinauf) this.fliegtLos();
    let hin = this.soll(dt, lenkt ? l : RUHT, wo);
    if (!hin) { this.ganzesHaus(); hin = this.soll(dt, RUHT, wo)!; }
    if (this.wechselt) {
      this.wechselt = false;
      this.weg = this.ruhig || !this.stand ? null : { von: blickAus(this.stand), t: 0, dauer: erst ? DAUER.hinauf : DAUER[this.art] };
    }
    if (this.weg) {
      this.weg.t += dt / this.weg.dauer;
      if (this.weg.t >= 1) this.weg = null; else hin = dazwischen(this.weg.von, blickAus(hin), weich(this.weg.t));
    }
    this.nah = this.art === 'folgen' && !this.weg ? true : this.art === 'haus' && !this.weg ? false : hin.ort.y < (this.nah ? UMSCHALTEN.fern : UMSCHALTEN.nah);
    this.stand = hin;
    return hin;
  }

  /** Wo sie ohne den Übergang stünde. */
  private soll(dt: number, l: Lenkung, wo: Zuschauerbild['wo']): Kameralage | null {
    if (this.art === 'haus') return this.oben.bild(1e3, { x: 0, z: 0 }, this.seiten);
    if (this.art === 'folgen') {
      const f = this.ziel === null ? null : wo(this.ziel), m = this.ziel !== null && alienNr(this.ziel) !== null ? ALIEN_MASS : 1;
      if (!f) return null;
      if (this.frisch) { this.hinten.neu(f.winkel); this.frisch = false; }
      // Fürs Alien ist einfach alles kleiner gerechnet und danach wieder groß. Klein gerechnet stünde es aber in einem anderen Zimmer, also rechnet sie ab dem Boden unter ihm.
      const ab = m === 1 ? 0 : f.y, hoch = m !== 1 ? 0 : f.unten || f.stadt ? f.y : Math.max(bodenhoehe(f), f.y);
      const { ort, gier, neigung, oeffnung } = this.hinten.bild(dt, { x: f.x / m, y: hoch, z: f.z / m, winkel: f.winkel, tempo: f.tempo / m, faehrt: f.faehrt === true, stadt: f.stadt === true }, this.seiten, f.unten, null, null, f.irrt);
      return { ort: { x: ort.x * m, y: ort.y * m + ab, z: ort.z * m }, gier, neigung, oeffnung };
    }
    this.fliegt(dt, l);
    return { ort: { ...this.ort }, gier: this.gier, neigung: this.neigung, oeffnung: menschOeffnung(this.seiten) };
  }

  private fliegt(dt: number, { rechts, vor, hoch }: Lenkung): void {
    const { ort, v } = this, r = richtungAus(this.gier, this.neigung), tempo = flugtempo(ort.y), lang = Math.max(1, Math.hypot(rechts, vor, hoch)), nach = 1 - Math.exp(-TRAEGE * dt);
    const zoomt = this.schub * (1 - Math.exp(-9 * dt));
    this.schub = Math.abs(this.schub) < 0.002 ? 0 : this.schub - zoomt;
    const soll = { x: r.x * vor - Math.cos(this.gier) * rechts, y: r.y * vor + hoch, z: r.z * vor + Math.sin(this.gier) * rechts };
    for (const k of ['x', 'y', 'z'] as const) {
      v[k] += ((soll[k] * tempo) / lang - v[k]) * nach;
      ort[k] += v[k] * dt + r[k] * zoomt * tempo;
    }
    // Wer still steht, soll nicht im Schrank stehen. Im Flug geht es hindurch, sonst bliebe man an jedem Regal hängen.
    if (Math.hypot(v.x, v.y, v.z) < 1.5) {
      const raus = hinaus(ort), l = raus && Math.hypot(raus.x, raus.y, raus.z);
      if (raus && l) { const s = Math.min(1, (HINAUS * dt) / l); ort.x += raus.x * s; ort.y += raus.y * s; ort.z += raus.z * s; }
    }
    ort.x = klemme(ort.x, RAUM.x0, RAUM.x1);
    ort.z = klemme(ort.z, RAUM.z0, RAUM.z1);
    this.grund += (bodenhoehe(ort) - this.grund) * (1 - Math.exp(-SINKT * dt));
    ort.y = klemme(ort.y, this.grund + RAUM.unten, RAUM.oben);
  }

  /** Von wo man zuhört: aus der Kamera, aber nie von weiter weg, als man etwas hört. */
  ohr(): Punkt3 | null {
    const l = this.stand;
    if (!l || !this.dabei) return null;
    const zuViel = Math.max(0, tiefe(l) - OHR), r = richtungAus(l.gier, l.neigung);
    return { x: l.ort.x + r.x * zuViel, y: l.ort.y + r.y * zuViel, z: l.ort.z + r.z * zuViel };
  }
}
