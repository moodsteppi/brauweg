/**
 * Wie die fünf Sabotagen ablaufen: Aus den Sekunden seit dem Druck folgt, wo jedes Teil gerade ist. Nur Rechnen, ohne three.js: Darum lässt sich jeder Augenblick
 * prüfen, alle sehen dasselbe, und wer mitten hinein zuschaltet, sieht es genauso weit. Wann es losgeht und wann es kracht, sagt der Kern (STREICH.ablauf), wo die
 * Maschinen stehen, auch (MASCHINEN in arena.ts).
 */
import { DOMINO, FERNSEHER, HEIZREGLER, MASCHINEN, MOTOR, MOTOR_MASS as M, PLANET, RAUMSCHIFF_MASS as S, STREICHE, WASSERHAHN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { ortIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { STREICH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { klemme, mische } from '../../../modelle/stil-haus';
import { MOTORPLATTE } from '../raumschiff';
import { BADMARKEN } from './badablauf';

const { auto: A, domino: D, laser: L, fernseher: F } = MASCHINEN;
/** Nummern in STREICHE. */
export const AUTO = STREICHE.find((s) => s.spiel === 'schalter')!.nr, LASER = STREICHE.find((s) => s.spiel === 'rohr')!.nr;
export { DOMINO, FERNSEHER, HEIZREGLER, MOTOR, PLANET, WASSERHAHN };
export const zeiten = (nr: number): { los: number; trifft: number; ende: number } => STREICH.ablauf[nr]!;

const stufe = (a: number, b: number, t: number): number => { const u = klemme((t - a) / (b - a)); return u * u * (3 - 2 * u); };
/** Schwingt aus: 1 beim Stoß, danach mit `tempo` Schwingungen je Sekunde gegen 0. */
const nachbeben = (t: number, tempo: number, fall: number): number => (t < 0 ? 0 : Math.cos(t * tempo * 2 * Math.PI) * Math.exp(-t * fall));
const FALLEN = 15;

// ---------------------------------------------------------------- Aufziehauto

/** Dreimal ein halber Dreh am Schlüssel; dazwischen fasst er nach. */
export const KURBELN = { ab: 0.24, takt: 0.34, mal: 3 } as const;
const AZ = zeiten(AUTO), ABFLUG = AZ.trifft - 0.5, ANLAUF = ABFLUG - AZ.los, SCHUB = (2 * (A.z - A.rampe.bis)) / ANLAUF ** 2;
/** Mit der Nase am Schalter; `y` ist die Höhe der Räder. */
const AUFPRALL: Punkt3 = { x: A.schalter.x + 0.05, y: A.schalter.y, z: A.schalter.z + A.t / 2 };
export interface Autolage extends Punkt3 { gier: number; neigung: number; rolle: number; schluessel: number; rad: number; /** Wie sehr es gestaucht ist, 0 bis 1. */ stauch: number }

export function schluesselwinkel(t: number): number {
  let w = 0;
  for (let i = 0; i < KURBELN.mal; i++) w += Math.PI * stufe(KURBELN.ab + i * KURBELN.takt, KURBELN.ab + (i + 0.72) * KURBELN.takt, t);
  // Losgelassen schnurrt er rückwärts wieder ab, und noch am Wrack läuft er aus.
  const ab = Math.max(0, t - AZ.los);
  return w - 16 * Math.min(ab, AZ.ende - AZ.los) - 6 * Math.max(0, 1 - Math.exp(-Math.max(0, t - AZ.ende)));
}
export function autoLage(t: number): Autolage {
  const spannung = stufe(KURBELN.ab, AZ.los, t), schluessel = schluesselwinkel(t);
  if (t < AZ.los) {
    // Je weiter aufgezogen, desto mehr zittert es auf der Stelle.
    const zittert = spannung * 0.014 * Math.sin(t * 90);
    return { x: A.x + zittert, y: Math.abs(zittert), z: A.z + spannung * 0.09, gier: 0, neigung: 0.02 * spannung, rolle: zittert * 1.2, schluessel, rad: 0, stauch: 0 };
  }
  const steil = Math.atan(A.rampe.hoch / (A.rampe.von - A.rampe.bis));
  if (t < ABFLUG) {
    const u = t - AZ.los, z = A.z + 0.09 * Math.exp(-u * 8) - (SCHUB * u * u) / 2, auf = klemme((A.rampe.von - z) / (A.rampe.von - A.rampe.bis));
    // Beim Start steigt die Nase hoch.
    return { x: A.x, y: auf * A.rampe.hoch, z, gier: 0.03 * Math.sin(u * 14) * (1 - auf), neigung: Math.max(steil * klemme(auf * 5), 0.16 * Math.exp(-u * 5)), rolle: 0.03 * Math.sin(u * 23) * (1 - auf), schluessel, rad: (A.z - z) / 0.22, stauch: 0 };
  }
  const rad = (A.z - A.rampe.bis) / 0.22 + (t - ABFLUG) * 34;
  if (t < AZ.trifft) {
    const u = t - ABFLUG, ganz = AZ.trifft - ABFLUG, s = u / ganz, hoch = (AUFPRALL.y - A.rampe.hoch + (FALLEN * ganz * ganz) / 2) / ganz;
    return { x: mische(A.x, AUFPRALL.x, s), y: A.rampe.hoch + hoch * u - (FALLEN * u * u) / 2, z: mische(A.rampe.bis, AUFPRALL.z, s), gier: 0, neigung: mische(steil, 0.02, s), rolle: 0.35 * s, schluessel, rad, stauch: 0 };
  }
  // Prallt ab, dreht sich und bleibt auf dem Dach liegen; die Räder laufen noch ein wenig weiter.
  const u = t - AZ.trifft, klebt = 0.16, f = klemme((u - klebt) / 0.46), wippt = nachbeben(u - klebt - 0.46, 3.2, 5) * 0.12;
  return {
    x: mische(AUFPRALL.x, A.wrack.x, f), y: f < 1 ? AUFPRALL.y * (1 - f * f) + 0.5 * Math.sin(Math.PI * f) * (1 - f) : 0, z: mische(AUFPRALL.z, A.wrack.z, f) + 0.45 * Math.sin(Math.PI * f),
    gier: 0.5 * f, neigung: 0.02 + 0.3 * Math.sin(Math.PI * f), rolle: mische(0.35, Math.PI - 0.08, f) + wippt, schluessel, rad: rad - 14 * Math.max(0, u - 1), stauch: Math.exp(-u * 9) * Math.cos(u * 26),
  };
}
/** Wie dunkel es im Film danach ist, 0 bis 1: Die Lampe flackert noch dreimal, dann ist sie aus. Zum Ende hin wird es wieder hell, denn im Dunkeln steht nur das Alien. */
export function lichtAus(t: number): number {
  const u = t - AZ.trifft;
  if (u < 0) return 0;
  const flackert = u < 0.62 && Math.sin(u * 38 + 1.2) > 0.1 ? 0.25 : 1;
  return flackert * (1 - stufe(AZ.ende - 0.45, AZ.ende, t));
}
/** Der Kippschalter an der Wand: 0 oben und an, 1 nach unten geschlagen; danach baumelt er. */
export const schalterlage = (t: number): number => { const u = t - AZ.trifft; return u < 0 ? 0 : 1 + 0.35 * nachbeben(u, 4, 3); };

// ---------------------------------------------------------------- Dominosteine

const DZ = zeiten(DOMINO), STEINE = D.steine, LETZTER = STEINE.length - 1;
/** Sobald er kippt, dann je Stein, wenn der davor ihn trifft, zuletzt der Schlag ins Regal: Je größer, desto träger. */
export const STEINZEITEN: readonly number[] = [DZ.los - 0.16, DZ.los + 0.24, DZ.los + 1.3, DZ.los + 2.5, DZ.los + 4.05, DZ.trifft];
/**
 * Außer dem ersten fällt keiner gleich: Angestoßen kippelt er erst so oft auf seiner Kante und fast wieder zurück, der größte am längsten. Das ist die Zeit zum Weglaufen,
 * und wer hinsieht, hält den Atem an. `FAELLT`: So lange dauert es, wenn er dann doch fällt.
 */
const KIPPELT = [0, 1, 1, 2, 3] as const, FAELLT = [0.4, 0.42, 0.48, 0.56, 0.78] as const, AUSSCHLAG = 0.6;
/** Dann steht er noch einmal ganz auf dem Boden, beim letzten Mal kippt er von dort. */
const setztAuf = (i: number): number[] => { const ab = STEINZEITEN[i]!, dauer = STEINZEITEN[i + 1]! - FAELLT[i]! - ab; return Array.from({ length: KIPPELT[i]! }, (_, j) => ab + (dauer * (j + 1)) / KIPPELT[i]!); };
/** Danach liegen sie eine Weile, und dann richten sie sich von selbst wieder auf, der größte zuerst, denn die anderen lehnen an ihm. */
export const AUFSTEHEN = DZ.trifft + STREICH.domino.liegt;
const NACHEINANDER = 0.3, HEBT = STREICH.domino.stehtAuf - LETZTER * NACHEINANDER - 0.05;
export const stehtWieder = (i: number): number => AUFSTEHEN + (LETZTER - i) * NACHEINANDER + HEBT;
/** So weit kippt ein Stein, bis er den nächsten berührt, der letzte, bis er am Regalbrett liegt. */
const anstoss = (i: number): number => {
  const s = STEINE[i]!, n = STEINE[i + 1];
  if (n) return Math.asin((s.z - n.z - n.t) / s.h);
  return Math.atan((s.z - D.brett.z) / D.brett.y);
};
/** Wie weit darf Stein `i` kippen, ohne in den nächsten einzudringen, der schon `w` gekippt ist? */
function lehnt(i: number, w: number): number {
  const s = STEINE[i]!, n = STEINE[i + 1]!, c = Math.cos(w), d = Math.sin(w);
  // Seine obere Kante gegen die Rückseite des nächsten, in dessen eigenen Achsen gemessen.
  const luft = (v: number): number => (s.z - s.h * Math.sin(v) - n.z) * c + s.h * Math.cos(v) * d - n.t;
  let a = anstoss(i), b = 1.5;
  for (let j = 0; j < 22; j++) { const m = (a + b) / 2; if (luft(m) > 0) a = m; else b = m; }
  return a;
}
/** So weit gekippt liegt am Ende jeder. */
const LIEGT: readonly number[] = STEINE.reduceRight<number[]>((w, _, i) => [i === LETZTER ? anstoss(i) : lehnt(i, w[0]!), ...w], []);
/** Wie weit jeder Stein gekippt ist (Bogenmaß): Vorn kippelt oder fällt einer frei, alle dahinter liegen schon auf ihrem Nachbarn. */
export function steinwinkel(t: number): number[] {
  const w = STEINE.map(() => 0);
  if (t <= 0) return w;
  // Zweimal schiebt er an, erst beim dritten Mal kommt der Stein über die Kante.
  if (t < STEINZEITEN[0]!) { w[0] = 0.05 * Math.max(0, Math.sin(klemme((t - 0.26) / 0.24) * Math.PI)) + 0.09 * Math.max(0, Math.sin(klemme((t - 0.48) / 0.24) * Math.PI)); return w; }
  if (t > AUFSTEHEN) {
    for (let i = LETZTER; i >= 0; i--) { const eigen = LIEGT[i]! * (1 - stufe(stehtWieder(i) - HEBT, stehtWieder(i), t)); w[i] = i === LETZTER ? eigen : Math.min(eigen, lehnt(i, w[i + 1]!)); }
    return w;
  }
  let vorn = 0;
  while (vorn < LETZTER && t >= STEINZEITEN[vorn + 1]!) vorn++;
  const ab = STEINZEITEN[vorn]!, kippt = STEINZEITEN[vorn + 1]! - FAELLT[vorn]!, k = klemme((t - ab) / (kippt - ab));
  const u = klemme((t - kippt) / FAELLT[vorn]!), ruck = vorn === LETZTER && u >= 1 ? 0.05 * Math.abs(nachbeben(t - DZ.trifft - 0.06, 2.4, 6)) * (t > DZ.trifft + 0.06 ? 1 : 0) : 0;
  w[vorn] = t < kippt ? AUSSCHLAG * anstoss(vorn) * (0.55 + 0.45 * k) * Math.sin(KIPPELT[vorn]! * k * Math.PI) ** 2 : anstoss(vorn) * u ** (vorn === LETZTER ? 2.3 : 1.7) - ruck;
  for (let i = vorn - 1; i >= 0; i--) w[i] = lehnt(i, w[i + 1]!);
  return w;
}
/** Wo der oberste Punkt eines Steins gerade ist. */
export const steinspitze = (i: number, w: number): Punkt3 => { const s = STEINE[i]!; return { x: D.x, y: s.h * Math.cos(w), z: s.z - s.h * Math.sin(w) }; };
/** So sehr hüpft das Regal vom Schlag. */
export const regalruck = (t: number): number => 0.13 * Math.max(0, nachbeben(t - DZ.trifft, 5, 6));

/** Vier Teller, zwei auf jedem Brett. */
/** Zwischen Sofa und Türrahmen passen gut zwei Meter: so breit ist das Brett, und so groß sind die Teller. */
export const REGAL = { x: 19.02, b: 2.02, r: 0.5 } as const;
export const TELLER = [{ s: -1, y: 4.66 }, { s: 1, y: 4.66 }, { s: -1, y: 6.76 }, { s: 1, y: 6.76 }] as const;
/** Das Brett kippt zur Tür hin: Alle vier rollen dorthin und fallen am Ende hinunter, die linken den rechten hinterher. Links stünde das Sofa im Weg. */
const TELLER_AB = [0.08, 0, 0.12, 0.06] as const, RUTSCHT = [0.36, 0.2, 0.36, 0.2] as const, STREUT = [[0.35, 0.85], [0.95, 0.35], [0.1, 0.3], [1.3, 0.95]] as const;
export const tellerfall = (i: number): number => Math.sqrt((2 * (TELLER[i]!.y - 0.1)) / FALLEN);
/** Wann er am Boden zerspringt. */
export const tellerUnten = (i: number): number => DZ.trifft + TELLER_AB[i]! + RUTSCHT[i]! + tellerfall(i);
/** Und dann steht wieder ein heiler auf dem Brett. */
const HEIL = AUFSTEHEN + 1.1;
export interface Tellerlage extends Punkt3 { rolle: number; neigung: number; da: boolean; /** Wächst beim Wiederkommen aus nichts, sonst 1. */ gross: number }
export function tellerlage(i: number, t: number): Tellerlage {
  if (t > AUFSTEHEN) { const w = klemme((t - HEIL - 0.12 * i) / 0.4); return { ...tellerlage(i, 0), da: w > 0, gross: w * (1 + 0.9 * (1 - w)) }; }
  const { s, y } = TELLER[i]!, u = t - DZ.trifft - TELLER_AB[i]!, rutscht = klemme(u / RUTSCHT[i]!), f = Math.max(0, u - RUTSCHT[i]!), fall = Math.min(1, f / tellerfall(i)), [sx, sz] = STREUT[i]!, ab = REGAL.x + s * REGAL.r, weg = (REGAL.x + REGAL.b / 2 + REGAL.r + 0.05 - ab) * rutscht ** 2;
  return {
    // Am Türrahmen kommt er nur weiter vorn vorbei.
    x: ab + weg + sx * fall, y: y + (u < 0 ? regalruck(t) : 0) - (FALLEN * f * f) / 2, z: D.brett.z - 0.32 + 0.38 * rutscht + sz * fall,
    rolle: -weg / REGAL.r - 5 * f, neigung: -0.1 + 1.1 * f, da: t < tellerUnten(i), gross: 1,
  };
}

// ---------------------------------------------------------------- Laser

const LZ = zeiten(LASER);
/** `schuss`: Er feuert. `da`: Der Strahl ist am Rohr. Bis `trifft` brennt er sich hindurch, danach fällt er in sich zusammen. */
export const LASERZEITEN = { zieht: 0.34, drin: LZ.los - 0.08, schuss: LZ.los + 0.85, da: LZ.los + 1.06, aus: LZ.trifft + 0.16 } as const;
export interface Laserlage {
  /** Wie weit der Abzug durchgezogen ist, 0 bis 1. */
  abzug: number;
  /** Wie weit er geladen ist, 0 bis 1; mit dem letzten Rest Strahl ist auch das weg. */
  ladung: number;
  /** Rückstoß: so weit (m) nach hinten und so weit (Bogenmaß) mit der Mündung hoch. */
  zurueck: number; hoch: number;
  /** Die Spitze des Strahls, 0 an der Mündung bis 1 am Rohr; `null`: keiner. */
  strahl: number | null; dick: number;
  /** Wie heiß das Rohr glüht, 0 bis 1. */
  glut: number;
}
export function laserlage(t: number): Laserlage {
  const { zieht, drin, schuss, da, aus } = LASERZEITEN, u = t - schuss, stoss = u < 0 ? 0 : Math.exp(-u * 5) * (1 - Math.exp(-u * 40));
  // Erst knarzt er nur, dann gibt er nach.
  const abzug = t < LZ.los ? 0.16 * stufe(0.2, zieht, t) + 0.84 * stufe(zieht + 0.16, drin, t) : 1 - stufe(LZ.los, LZ.los + 0.22, t) * (1 + 0.25 * nachbeben(t - LZ.los - 0.22, 5, 7));
  const laedt = t < LZ.los ? 0 : klemme((t - LZ.los) / (schuss - LZ.los)) ** 1.6, bebt = laedt * (t < schuss ? 1 : 0);
  return {
    abzug, ladung: t < schuss ? laedt : 1 - stufe(schuss, aus, t),
    zurueck: 0.42 * stoss + 0.012 * bebt * Math.sin(t * 110), hoch: 0.13 * stoss + 0.006 * bebt * Math.sin(t * 83),
    strahl: t < schuss || t >= aus ? null : klemme(u / (da - schuss)), dick: (0.8 + 0.2 * Math.sin(t * 70)) * (1 - stufe(LZ.trifft - 0.04, aus, t)) * (0.45 + 0.55 * stufe(schuss, da, t)),
    glut: t < da ? 0 : t < LZ.trifft ? 0.35 + 0.65 * stufe(da, LZ.trifft, t) : Math.exp(-(t - LZ.trifft) * 1.6),
  };
}
/** Das Stück Rohr, das herausbricht: fliegt einen Bogen ins Zimmer und bleibt liegen. */
export function rohrstueck(t: number): Punkt3 & { dreh: number } {
  // Es landet neben der Tasse, die dort steht, und nicht darin.
  const u = Math.max(0, t - LZ.trifft), dauer = 0.72, s = Math.min(1, u / dauer), hoch = 4.2;
  const wackelt = t < LZ.trifft ? 0.05 * laserlage(t).glut * Math.sin(t * 95) : 0, y = 2.6 + hoch * Math.min(u, dauer) - (20.77 * Math.min(u, dauer) ** 2) / 2;
  return { x: L.ziel.x - 0.12 - 2.1 * s + wackelt, y: Math.max(0.24, y), z: L.z - 1.3 * s + wackelt, dreh: 7.6 * s };
}

// ---------------------------------------------------------------- Fernseher

const FZ = zeiten(FERNSEHER);
/** Zweimal rutscht er ab, dann rastet der Knopf ein. `strich`: So lange ist das Bild beim Angehen nur ein Strich, `auf`: bis es ganz da ist; aus geht es genauso, nur schneller. */
export const FERNSEHZEITEN = { drueckt: 0.3, drin: 0.55, raus: 0.85, strich: 0.12, auf: 0.4, aus: 0.3 } as const;
export interface Fernsehlage { /** Wie tief der Knopf sitzt, 0 bis 1. */ knopf: number; breit: number; hoch: number }
/** `aus`: Sekunden, seit er zuletzt lief. Wer erst dazukommt, wenn er schon läuft, sieht das ganze Bild. */
export function fernsehlage(t: number, laeuft: boolean, aus: number): Fernsehlage {
  const { drueckt, drin, raus, strich, auf } = FERNSEHZEITEN, knopf = 0.22 * Math.max(0, Math.sin(klemme((t - 0.08) / 0.2) * Math.PI)) + stufe(drueckt, drin, t) * (1 - 0.7 * stufe(drin + 0.1, raus, t));
  const u = laeuft ? (t >= FZ.trifft ? t - FZ.trifft : 9) : Math.max(0, (1 - aus / FERNSEHZEITEN.aus) * auf);
  return { knopf: t > 0 ? knopf : laeuft ? 0.3 : 0, breit: stufe(0, strich, u), hoch: 0.012 + 0.988 * stufe(strich, auf, u) };
}

// ---------------------------------------------------------------- Motor

const MZ = zeiten(MOTOR);
/** Dreimal am Seil wie bei einem Rasenmäher: Zweimal hustet er nur, beim dritten Mal springt er an. `ab`: Da reißt der Arm nach hinten, `reisst` lang; danach zieht die Feder den Griff zurück. */
export const SEILZUG = { ab: [0.2, 0.68, 1.14], reisst: 0.24, zurueck: 0.18, weit: 0.56 } as const;
/** Bogenmaß je Sekunde, wenn er läuft. */
const DREHT = 23;
export interface Motorlage { /** Wie weit der Griff herausgezogen ist, 0 bis 1. */ seil: number; dreh: number; /** Wie sehr es ihn schüttelt, 0 bis 1. */ bebt: number; /** Wie viel Rauch kommt, 0 bis 1. */ rauch: number }
export const seilzug = (t: number): number => SEILZUG.ab.reduce((w, ab) => Math.max(w, stufe(ab, ab + SEILZUG.reisst, t) * (1 - stufe(ab + SEILZUG.reisst + 0.03, ab + SEILZUG.reisst + 0.03 + SEILZUG.zurueck, t))), 0);
/** `aus`: Sekunden, seit er zuletzt lief. Dann trudelt er aus. */
export function motorlage(t: number, laeuft: boolean, uhr: number, aus: number): Motorlage {
  // Jeder Zug dreht ihn ein Stück, und dabei hustet er.
  const ruck = SEILZUG.ab.map((ab) => Math.max(0, t - ab - 0.1)), husten = t > 0 && t < MZ.trifft ? Math.max(...ruck.map((u) => (u > 0 ? Math.exp(-u * 6) * (1 - Math.exp(-u * 30)) : 0))) : 0;
  if (laeuft || (t >= MZ.los && t < MZ.trifft)) {
    const an = laeuft && t < MZ.trifft ? 1 : stufe(MZ.los, MZ.trifft + 0.35, t);
    return { seil: seilzug(t), dreh: uhr * DREHT, bebt: Math.max(husten, an), rauch: an };
  }
  const rest = Math.exp(-aus * 2.6);
  return { seil: seilzug(t), dreh: ruck.reduce((w, u) => w + 5 * (1 - Math.exp(-u * 5)), 0) + (uhr - aus) * DREHT + (DREHT / 2.6) * (1 - rest), bebt: Math.max(husten * 0.7, rest * 0.8), rauch: Math.max(husten * 0.6, rest) };
}
/** Woran gezogen wird, im Plan der Garage. */
export const seilgriff = (seil: number): Punkt3 => ({ x: M.seil.x, y: M.seil.y + 0.12 * seil, z: M.seil.z + SEILZUG.weit * seil });

// ---------------------------------------------------------------- Was dabei zu hören und zu spüren ist

export type Filmklang =
  | 'abzug_knarzt' | 'laser_laedt' | 'laser_schuss' | 'laser_treffer' | 'rohr_platzt' | 'stein_schabt' | 'domino_kippt' | 'regal_rumst' | 'teller_scherben'
  | 'schluessel_ratscht' | 'auto_faehrt' | 'auto_springt' | 'auto_kracht' | 'strom_knistert'
  // Was dabei noch zu Boden fällt: das Blechauto und das Stück Rohr.
  | 'dose_scheppert' | 'blech_beult'
  | 'knopf_klackt' | 'fernseher_an'
  | 'seil_ratscht' | 'motor_hustet' | 'motor_an'
  // Die beiden im Bad (badablauf.ts).
  | 'hahn_quietscht' | 'wasser_schiesst' | 'heizung_gluckert' | 'heizung_klopft';
/** Ein Augenblick im Ablauf. `staub` und `beben` von 0 bis 1; `hoehe`: so viel höher als sonst klingt es. `teile`: So viele Fetzen in diesen Farben fliegen. Wer mitten hinein zuschaltet, holt nichts nach. */
export interface Marke { um: number; ort: Punkt3; klang?: Filmklang; staerke?: number; hoehe?: number; staub?: number; beben?: number; blitz?: number; teile?: { zahl: number; farben: readonly string[]; wucht: number; gross: number } }

const FUNKEN = ['#fff6c9', '#ffd23f', '#ff8a3c'] as const, WASSER = ['#6fb1d0', '#a9d6ea', '#ffffff'] as const, SCHERBEN = ['#f6ecd6', '#ffffff', '#4f86a8', '#8a5a9c'] as const, GLUT = ['#ff7ad9', '#ffd1f3', '#ffffff'] as const, RUSS = ['#7df0d2', '#ffd23f', '#8d86a3', '#c9c2d4'] as const;
const schalter: Punkt3 = { x: A.schalter.x, y: A.schalter.y + 0.6, z: A.schalter.z }, rohr: Punkt3 = { x: L.ziel.x, y: L.ziel.y, z: L.z }, ausknopf: Punkt3 = { x: F.knopf.x, y: F.knopf.y, z: F.vorn }, muendung: Punkt3 = { x: L.muendung.x, y: L.muendung.y, z: L.z }, motor: Punkt3 = ortIn({ x: M.x, y: M.unten + 0.9, z: M.z });
const motorluke: Punkt3 = ortIn({ x: S.x + Math.cos(MOTORPLATTE.winkel) * (MOTORPLATTE.weit + 0.2), y: MOTORPLATTE.y + 0.2, z: S.z + Math.sin(MOTORPLATTE.winkel) * (MOTORPLATTE.weit + 0.2) });
const jeZeit = (marken: readonly Marke[]): readonly Marke[] => [...marken].sort((a, b) => a.um - b.um);
export const MARKEN: Readonly<Record<number, readonly Marke[]>> = {
  [AUTO]: jeZeit([
    ...Array.from({ length: KURBELN.mal }, (_, i): Marke => ({ um: KURBELN.ab + i * KURBELN.takt, ort: { x: A.x, y: 0.6, z: A.z + 0.9 }, klang: 'schluessel_ratscht', staerke: 0.75 + 0.12 * i })),
    { um: AZ.los, ort: { x: A.x, y: 0.2, z: A.z + 0.6 }, klang: 'auto_faehrt', staub: 0.35 },
    { um: AZ.los + 0.3, ort: { x: A.x, y: 0.1, z: A.z }, staub: 0.2 },
    { um: ABFLUG, ort: { x: A.x, y: A.rampe.hoch, z: A.rampe.bis }, klang: 'auto_springt', staub: 0.2 },
    { um: AZ.trifft, ort: schalter, klang: 'auto_kracht', beben: 0.75, blitz: 0.9, staub: 0.5, teile: { zahl: 16, farben: FUNKEN, wucht: 0.75, gross: 0.16 } },
    { um: AZ.trifft + 0.05, ort: schalter, klang: 'strom_knistert' },
    { um: AZ.trifft + 0.32, ort: schalter, blitz: 0.35, teile: { zahl: 7, farben: FUNKEN, wucht: 0.45, gross: 0.12 } },
    { um: AZ.trifft + 0.62, ort: { x: A.wrack.x, y: 0, z: A.wrack.z }, klang: 'dose_scheppert', staerke: 0.8, hoehe: 0.8, staub: 0.7, beben: 0.3 },
    { um: AZ.trifft + 0.74, ort: schalter, blitz: 0.25, teile: { zahl: 6, farben: FUNKEN, wucht: 0.4, gross: 0.12 } },
  ]),
  [DOMINO]: jeZeit([
    { um: 0.26, ort: { x: D.x, y: 0.4, z: STEINE[0]!.z }, klang: 'stein_schabt', staerke: 0.6 },
    { um: 0.5, ort: { x: D.x, y: 0.4, z: STEINE[0]!.z }, klang: 'stein_schabt', staerke: 0.85 },
    ...STEINE.slice(1).map((s, i): Marke => ({ um: STEINZEITEN[i + 1]!, ort: { x: D.x, y: s.h * 0.6, z: s.z + s.t }, klang: 'domino_kippt', staerke: 0.55 + 0.2 * i, hoehe: 1.2 - 0.17 * i, staub: 0.15 + 0.12 * i, beben: 0.08 + 0.09 * i })),
    { um: DZ.trifft, ort: { x: D.x, y: D.brett.y, z: D.brett.z }, klang: 'regal_rumst', beben: 0.8, blitz: 0.35, staub: 0.8, teile: { zahl: 12, farben: ['#b98b52', '#8a6136', '#f6ecd6'], wucht: 0.6, gross: 0.3 } },
    // Dazwischen kippeln sie: Jedes Mal, wenn einer zurückfällt, setzt er schwer auf.
    ...STEINE.flatMap((s, i) => setztAuf(i).map((um, j): Marke => ({ um, ort: { x: D.x, y: 0.2, z: s.z + s.t }, klang: 'stein_schabt', staerke: 0.4 + 0.12 * i + 0.08 * j, hoehe: 1 - 0.13 * i }))),
    { um: AUFSTEHEN + 0.05, ort: { x: REGAL.x + 0.5, y: 0.2, z: D.brett.z + 0.5 }, klang: 'stein_schabt', staerke: 0.4, hoehe: 0.6, staub: 0.6 },
    ...STEINE.map((s, i): Marke => ({ um: stehtWieder(i), ort: { x: D.x, y: 0.2, z: s.z + s.t }, klang: 'domino_kippt', staerke: 0.2 + 0.06 * i, hoehe: 1.25 - 0.12 * i, staub: 0.1 + 0.05 * i })),
    ...TELLER.map((_, i): Marke => { const l = tellerlage(i, tellerUnten(i)); return { um: tellerUnten(i), ort: { x: l.x, y: 0.05, z: l.z }, klang: 'teller_scherben', staerke: 0.7 + 0.1 * i, staub: 0.25, beben: 0.16, teile: { zahl: 9, farben: SCHERBEN, wucht: 0.5, gross: 0.3 } }; }),
  ]),
  [LASER]: jeZeit([
    { um: 0.2, ort: { x: L.abzug.x, y: L.abzug.y, z: L.z }, klang: 'abzug_knarzt' },
    { um: LZ.los + 0.03, ort: muendung, klang: 'laser_laedt' },
    { um: LASERZEITEN.schuss, ort: muendung, klang: 'laser_schuss', beben: 0.6, blitz: 0.8, staub: 0.3, teile: { zahl: 8, farben: GLUT, wucht: 0.5, gross: 0.14 } },
    { um: LASERZEITEN.da, ort: rohr, klang: 'laser_treffer', beben: 0.3, teile: { zahl: 10, farben: FUNKEN, wucht: 0.6, gross: 0.14 } },
    { um: LASERZEITEN.da + 0.22, ort: rohr, teile: { zahl: 10, farben: FUNKEN, wucht: 0.75, gross: 0.16 } },
    { um: LASERZEITEN.da + 0.42, ort: rohr, beben: 0.3, teile: { zahl: 10, farben: FUNKEN, wucht: 0.9, gross: 0.16 } },
    { um: LZ.trifft, ort: rohr, klang: 'rohr_platzt', beben: 0.9, blitz: 0.7, staub: 0.9, teile: { zahl: 20, farben: WASSER, wucht: 1, gross: 0.26 } },
    ...[0.14, 0.3, 0.48, 0.7].map((ab): Marke => ({ um: LZ.trifft + ab, ort: rohr, teile: { zahl: 9, farben: WASSER, wucht: 0.75 - ab * 0.4, gross: 0.2 } })),
    { um: LZ.trifft + 0.72, ort: { x: L.ziel.x - 2.2, y: 0, z: L.z - 1.3 }, klang: 'blech_beult', staerke: 0.7, staub: 0.4, beben: 0.25 },
  ]),
  [FERNSEHER]: jeZeit([
    { um: 0.16, ort: ausknopf, klang: 'knopf_klackt', staerke: 0.4, hoehe: 1.2 },
    { um: FERNSEHZEITEN.drin, ort: ausknopf, klang: 'knopf_klackt' },
    { um: FZ.trifft, ort: { x: F.x, y: F.y + 2.6, z: F.vorn }, klang: 'fernseher_an', blitz: 0.35 },
  ]),
  [MOTOR]: jeZeit([
    ...SEILZUG.ab.map((um, i): Marke => ({ um, ort: MASCHINEN.motor.seil, klang: 'seil_ratscht', staerke: 0.7 + 0.15 * i, hoehe: 0.94 + 0.08 * i })),
    ...SEILZUG.ab.slice(0, 2).map((um, i): Marke => ({ um: um + 0.2, ort: motor, klang: 'motor_hustet', staerke: 0.7 + 0.2 * i, hoehe: 0.92 + 0.1 * i, staub: 0.25 + 0.1 * i, beben: 0.12 })),
    { um: MZ.los + 0.06, ort: motor, klang: 'motor_an', staub: 0.4, beben: 0.35 },
    { um: MZ.trifft, ort: motor, beben: 0.85, blitz: 0.45, staub: 0.8, teile: { zahl: 14, farben: RUSS, wucht: 0.7, gross: 0.15 } },
    // Außen fliegt die Motorplatte auf, dann wackelt das ganze Raumschiff, und es spritzt noch dreimal aus der Öffnung.
    { um: MZ.trifft + 0.12, ort: motorluke, klang: 'blech_beult', staerke: 0.6, staub: 0.7, teile: { zahl: 10, farben: FUNKEN, wucht: 0.6, gross: 0.14 } },
    ...[0.55, 1.05, 1.6].map((ab): Marke => ({ um: MZ.trifft + ab, ort: motorluke, beben: 0.4 - ab * 0.12, staub: 0.3, teile: { zahl: 5, farben: RUSS, wucht: 0.3, gross: 0.12 } })),
  ]),
  ...BADMARKEN,
  // Was man hört, hängt an der Zahl u (klang/inkursionsklang.ts); hier nur der Hebel, das Licht vom Riss und das Beben: sachte bei der Berührung, richtig erst beim weißen Kern.
  [PLANET]: jeZeit([
    { um: STREICH.ablauf[PLANET]!.los - 0.35, ort: PLANETARIUM.hebel, klang: 'knopf_klackt', staerke: 0.9 },
    { um: STREICH.ablauf[PLANET]!.los + 0.1, ort: PLANETARIUM.hebel, blitz: 0.5, beben: 0.2 },
    { um: STREICH.ablauf[PLANET]!.trifft, ort: { x: PLANETARIUM.x, y: PLANETARIUM.boden + 1.5, z: PLANETARIUM.z }, beben: 0.3 },
    { um: STREICH.ablauf[PLANET]!.los + 8.9, ort: { x: PLANETARIUM.x, y: PLANETARIUM.boden + 1.5, z: PLANETARIUM.z }, beben: 0.9, blitz: 0.85, staub: 0.5 },
  ]),
};
/** Was zwischen zwei Bildern dran war. Springt die Zeit weiter als eine halbe Sekunde, kam jemand gerade erst dazu. */
export const marken = (nr: number, vorher: number, jetzt: number): readonly Marke[] => (jetzt <= vorher || jetzt - vorher > 0.5 ? [] : MARKEN[nr]!.filter((m) => m.um > vorher && m.um <= jetzt));
