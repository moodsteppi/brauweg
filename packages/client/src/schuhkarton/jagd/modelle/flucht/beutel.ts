/**
 * Der Film zum Weg durch den Filter im Aquarium: Ein kleiner Kugelfisch und dann er selbst rutschen durch den durchsichtigen Filterschlauch hinter dem Haus in einen prall gefüllten Wasserbeutel. Der reißt ab, und
 * weil er darin rennt wie im Hamsterrad, rollt und hüpft der Beutel über die Wiese, zwischen zwei Autos hindurch über die Straße und in den Bach dahinter. Heraus kommen sie trotzdem nicht, bis der
 * Fisch tief Luft holt: Er wird zur Stachelkugel, und der Beutel ist keiner mehr.
 *
 * Nur Rechnen, ohne three.js; gebaut wird in beutelbau.ts. Wer auf der Kreatur kam, hat sie dabei: Sie läuft oben auf dem Beutel wie im Zirkus auf dem Ball.
 */
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { klemme, mische } from '../../../modelle/stil-haus';
import { aufWeg, tempo, type Stelle, type Wegpunkt } from '../../filmweg';
import type { Pose } from '../kreatur';
import { STRASSE } from '../umgebung';
import { amBoden, film, mitfahrt, R, satz, stelle, stufe, type Flucht, type Fluchtbild, type Fluchtmarke, type Teil } from './drehbuch';

/** So groß ist der Beutel (Halbmesser), und so dick sind Schlauch und Hals. */
export const BEUTEL = { r: 1.3, schlauch: 0.62, hals: 0.34 } as const;
const WAND = TERRARIENRAUM.z1 + 0.6, VORN = WAND + 1.6;
/** Der Filterschlauch, von der Wand bis zur Mündung; die schaut nach unten. Er beginnt an der Klappe (FILTERKLAPPE in aquarium.ts) und führt ein Stück an der Hauswand entlang. */
export const SCHLAUCH: readonly Stelle[] = [[61, 7.6, WAND - 0.3], [61, 7.62, WAND + 0.9], [61.35, 7.55, VORN - 0.15], [62.3, 7.35, VORN], [63.2, 7.15, VORN], [63.75, 6.9, VORN], [63.95, 6.35, VORN]];
const MUENDUNG: Punkt3 = { x: 63.95, y: 6.35, z: VORN };
/** Wo der Bach hinter der Straße liegt: Mitte, halbe Breite und wie weit er nach links und rechts zu sehen ist. Nur hier ist die Wiese dort drüben breit genug eben; anderswo verschwände er im Hang. */
export const QUERBACH = { x: 7, z: -47.6, halb: 1.9, lang: 15 } as const;

/** Wann was geschieht. `platzt`: Da ist der Fisch am dicksten. */
const Z = { fisch: 0.5, drin: 1.15, reisst: 1.9, wiese: 2.5, strasse: 4.05, bach: 6.35, platsch: 6.72, holtLuft: 7.0, platzt: 7.5, dauer: 8.85 } as const;
export const BEUTELZEITEN = Z;

/** Was von diesem Film im Bild steht. */
export interface Beutelbild {
  /** `null`: Er ist geplatzt. `wasser`: So hoch über seiner Mitte steht es darin, mal Halbmesser. `rollt` um die Querachse, `gier` wohin er rollt. */
  beutel: (Punkt3 & { rollt: number; gier: number; platt: number; gross: number }) | null;
  /** Der Gummiring mit dem Zipfel, der vom Beutel übrig bleibt: Er sitzt ihm als Haube auf dem Kopf. */
  haube: Teil | null;
  fisch: Teil & { dick: number; flosse: number };
  /** Schlauch und Hausseite gehören nur in die erste Einstellung. */
  amHaus: boolean;
  laster: Teil | null;
  /** Der Bach hinter der Straße. */
  bach: boolean;
}

// ---------------------------------------------------------------- Wo der Beutel ist

/** Über die Wiese geht es links am Garten vorbei, über die Straße vor dem Haus. Dazwischen wird geschnitten. */
const X = QUERBACH.x, WIESE = -24;
/** Die Mitte des Beutels über dem Boden, ohne die Hüpfer. Vor der ersten Fahrbahn bremst der Bordstein ihn, auf der Mitte der Wind vom Laster. */
const AUF_DER_WIESE: readonly Wegpunkt[] = [[2.3, WIESE + 1.2, 0, 4], [3.1, WIESE + 0.4, 0, -7], [4.2, WIESE - 0.2, 0, -21]];
const ZUM_BACH: readonly Wegpunkt[] = [
  [3.9, X + 0.2, 0, -18.2], [4.55, X, 0, -26.6], [4.86, X + 0.1, 0, -27.9], [5.1, X + 0.1, 0, -28.5],
  [5.32, X, 0, -31.2], [5.55, X + 0.15, 0, -34], [5.84, X + 0.55, 0, -34.7], [6.02, X + 0.5, 0, -36.6], [6.34, X + 0.2, 0, -41.8], [Z.platsch, X, 0, QUERBACH.z + 0.3], [7.1, X + 0.25, 0, QUERBACH.z], [Z.dauer, X + 1, 0, QUERBACH.z],
];
const rollt = (t: number): readonly Wegpunkt[] => (t < Z.strasse ? AUF_DER_WIESE : ZUM_BACH);
/** Von wann bis wann er in der Luft ist und wie hoch. */
const HUEPFT = [[2.62, 3.02, 1.1], [3.08, 3.44, 0.8], [3.52, 3.98, 1.5], [4.2, 4.5, 0.7], [4.62, 4.84, 0.35], [5.12, 5.5, 0.9], [5.56, 5.8, 0.3], [6.0, 6.28, 0.55], [6.3, Z.platsch, 1.9]] as const;
const huepfer = (t: number): number => { const h = HUEPFT.find(([a, b]) => t > a && t < b); if (!h) return 0; const u = (t - h[0]) / (h[1] - h[0]); return h[2] * 4 * u * (1 - u); };
/** Wie platt er gerade ist: nach jeder Landung kurz, und er schwabbelt nach. */
const platt = (t: number): number => HUEPFT.reduce((p, [, b, hoch]) => { const s = t - b; return s < 0 || s > 0.8 ? p : p - (0.1 + 0.13 * hoch) * Math.exp(-s * 7) * Math.cos(s * 24); }, 1);
/** Am Schlauch: Er füllt sich, fängt erst den Fisch und dann ihn auf und wippt dabei. */
const wippt = (t: number): number => [[Z.fisch + 0.12, 0.1], [Z.drin, 0.34]].reduce((y, [um, tief]) => (t < um! ? y : y - tief! * Math.exp(-(t - um!) * 2.6) * Math.sin((t - um!) * 11)), 0);
const HAENGT = MUENDUNG.y - BEUTEL.r - 0.3;
const FAELLT = Z.reisst + 0.5;
function beutelort(t: number): Punkt3 {
  if (t < Z.reisst) return { x: MUENDUNG.x + 0.14 * Math.sin(t * 3.4) * stufe(Z.fisch, Z.drin, t), y: HAENGT + wippt(t), z: MUENDUNG.z };
  if (t < Z.wiese) { const u = klemme((t - Z.reisst) / (FAELLT - Z.reisst)), nach = Math.max(0, t - FAELLT); return { x: MUENDUNG.x + 0.5 * u + nach * 3, y: mische(HAENGT, BEUTEL.r, u * u) + nach * 4, z: MUENDUNG.z + 0.5 * u }; }
  const p = aufWeg(rollt(t), t), nass = stufe(Z.platsch - 0.05, Z.platsch + 0.25, t), treibt = Math.sin((t - Z.platsch) * 5) * 0.1 * nass * Math.exp(-(t - Z.platsch) * 0.8);
  // Im Bach taucht er zur Hälfte ein. Was unter dem Wasser ist, liegt auch unter der Wiese und ist darum nicht zu sehen.
  return amBoden({ ...p, y: BEUTEL.r * platt(t) * (1 - 0.3 * nass) + huepfer(t) + treibt });
}
/** So weit hat er sich gedreht: Auf dem Boden rollt er, ohne zu rutschen, und in der Luft dreht er sich weiter. */
const rollwinkel = (t: number): number => (4 - aufWeg(rollt(t), t).z) / BEUTEL.r;
/** Im Bach pendelt er sich ein, der Zipfel nach oben und ein wenig nach hinten: Sonst hinge der vor den beiden. */
const EINGEPENDELT = Math.round(rollwinkel(Z.platsch) / (2 * Math.PI)) * 2 * Math.PI - 0.5;
const gedreht = (t: number): number => (t < Z.wiese ? -0.5 * stufe(Z.reisst, Z.wiese, t) : mische(rollwinkel(t), EINGEPENDELT + 0.12 * Math.sin(t * 5), stufe(6.2, Z.holtLuft, t)));
const beutelbild = (t: number): Beutelbild['beutel'] => {
  if (t >= Z.platzt) return null;
  const haengt = t < Z.reisst;
  return { ...beutelort(t), rollt: gedreht(t), gier: t < Z.wiese ? 0 : Math.PI, platt: haengt ? 1.04 - wippt(t) * 0.25 : t < Z.wiese ? 1 + 0.12 * stufe(Z.reisst, FAELLT - 0.05, t) - 0.34 * stufe(FAELLT - 0.02, FAELLT + 0.06, t) : platt(t), gross: 0.86 + 0.14 * stufe(0.1, Z.drin, t) + 0.05 * stufe(Z.platzt - 0.2, Z.platzt, t) };
};

// ---------------------------------------------------------------- Er, der Fisch und die Kreatur

const IM_SCHLAUCH = (u: number): Punkt3 => { const n = SCHLAUCH.length - 1, zeit = SCHLAUCH.map((_, i) => i / n), w = SCHLAUCH.map(([x, y, z], i): Wegpunkt => [zeit[i]!, x, y, z]); return aufWeg(w, klemme(u)); };
/** So hoch steht er im Beutel über dessen tiefster Stelle: Dort schaut der Kopf aus dem Wasser. */
const SOHLE = 0.24;
const DANACH: Punkt3 = { x: X + 0.5, y: 0, z: QUERBACH.z };
function figur(t: number): NonNullable<Fluchtbild['figur']> {
  const b = beutelort(t), r = BEUTEL.r * (beutelbild(t)?.platt ?? 1), neben = 0.34 * stufe(Z.platsch, Z.holtLuft, t), boden = amBoden({ ...b, y: 0 }).y,
    // Im Bach sinkt der Beutel ein, er selbst steht dabei auf dem Grund.
    drin: Punkt3 = { x: b.x + neben, y: Math.max(boden, b.y - r + SOHLE), z: b.z + 0.1 * neben };
  if (t < Z.drin) {
    // Auf dem Bauch durch den Schlauch, die Arme voran, und kopfüber hinein.
    const u = 0.12 + 0.88 * klemme((t - 0.1) / 0.82), im = IM_SCHLAUCH(u), fuss: Punkt3 = { x: im.x, y: im.y - 0.55, z: im.z };
    if (u < 1) { const vor = IM_SCHLAUCH(u + 0.06), gier = Math.atan2(vor.x - im.x, vor.z - im.z); return { ...fuss, gier, neigt: mische(1.45, 2.6, stufe(0.82, 1, u)), haltung: 'faellt', tempo: 1 }; }
    const v = stufe(0.92, Z.drin, t); return { x: mische(fuss.x, drin.x, v), y: mische(fuss.y, drin.y, v), z: mische(fuss.z, drin.z, v), gier: R * (1 - v), neigt: mische(2.6, 2 * Math.PI, v), haltung: 'faellt', tempo: 1 };
  }
  if (t < Z.reisst) return { ...drin, gier: 0.35, haltung: 'spaeht', tempo: Math.sin(t * 5) };
  if (t < Z.wiese) return { ...drin, y: drin.y + 0.3 * stufe(Z.reisst, Z.reisst + 0.2, t), gier: 0.35, haltung: 'zappelt', tempo: 1 };
  if (t < Z.platsch) {
    // Auf der Straße sieht er, was da kommt, und rennt noch schneller.
    const wartet = stufe(4.82, 4.9, t) * (1 - stufe(5.06, 5.14, t)) + stufe(5.56, 5.64, t) * (1 - stufe(5.82, 5.9, t));
    return { ...drin, gier: Math.PI + (wartet > 0.5 ? (t < 5.3 ? 0.9 : -0.9) : 0), haltung: wartet > 0.5 ? 'zappelt' : 'laeuft', tempo: 6.5 };
  }
  if (t < Z.platzt) return { ...drin, gier: mische(Math.PI, 2.5, stufe(Z.platsch, Z.platsch + 0.3, t)), haltung: 'spaeht', tempo: t < Z.holtLuft + 0.2 ? Math.sin(t * 6) : -1 };
  const faellt = klemme((t - Z.platzt) / 0.24), steht = amBoden(DANACH), jubelt = t > 8.05;
  return { x: mische(drin.x, steht.x, faellt), y: Math.max(steht.y, mische(drin.y, steht.y, faellt * faellt)), z: steht.z, gier: 2.6, haltung: jubelt ? 'jubelt' : 'spaeht', tempo: jubelt ? 0 : 1 };
}
/** Dort schwebt er zuletzt, von der Mitte aus: auf der anderen Seite, zur Kamera hin. */
const GEGENUEBER = 8 * Math.PI + 3.95;
/** Am Schluss springt er ihm zweimal über den Kopf. */
function fisch(t: number): Beutelbild['fisch'] {
  const b = beutelort(t), dick = stufe(Z.holtLuft, Z.platzt - 0.12, t) * (1 - stufe(Z.platzt + 0.25, Z.platzt + 0.5, t)), flosse = Math.sin(t * 19);
  if (t < Z.fisch + 0.12) { const u = klemme((t + 0.22) / 0.8), p = IM_SCHLAUCH(u), vor = IM_SCHLAUCH(u + 0.05); return { ...p, gier: Math.atan2(vor.x - p.x, vor.z - p.z), neigt: 1.2 * stufe(0.85, 1, u), rollt: t * 7, dick: 0, flosse }; }
  if (t < Z.platzt) {
    // Er schwimmt seine Kringel um ihn herum; im Rollen wird ihm schwindlig, und vor dem Luftholen schaut er ihn an.
    const ruhig = stufe(Z.platsch + 0.05, Z.holtLuft - 0.02, t), w = mische(t * 4.2, GEGENUEBER, ruhig), weit = mische(0.78, 0.72, ruhig), rund = t > Z.wiese && t < Z.platsch ? 0.5 : 0;
    const frei: Punkt3 = { x: b.x + Math.sin(w) * weit, y: b.y - 0.28 + 0.12 * Math.sin(t * 3.1) + 0.12 * ruhig, z: b.z + Math.cos(w) * weit }, rein = stufe(Z.fisch + 0.12, Z.fisch + 0.5, t), p = IM_SCHLAUCH(1);
    return { x: mische(p.x, frei.x, rein), y: mische(p.y, frei.y, rein), z: mische(p.z, frei.z, rein), gier: mische(w + R, 8 * Math.PI + 2.75, ruhig), neigt: 0, rollt: rund * Math.sin(t * 9), gross: 1 + 0.06 * dick * Math.sin(t * 60), dick, flosse };
  }
  const SPRUNG = [[Z.platzt, 8.12, 0.9, 1.5], [8.2, 8.8, -1.25, 1.9]] as const, s = SPRUNG.find(([a, e]) => t >= a && t < e) ?? SPRUNG[1], u = klemme((t - s[0]) / (s[1] - s[0])), von = s === SPRUNG[0] ? 0.55 : 1.35, nach = s === SPRUNG[0] ? 1.35 : -1.1;
  const taucht = t >= 8.12 && t < 8.2 ? -0.7 : 0, q = satz({ x: DANACH.x + von, y: 0.2, z: QUERBACH.z + 0.25 }, { x: DANACH.x + nach, y: -0.35, z: QUERBACH.z - 0.3 }, s[3], u);
  return { ...amBoden({ ...q, y: q.y + taucht }), gier: nach > von ? R : -R, neigt: mische(-1, 1.1, u), rollt: s === SPRUNG[0] ? 0 : u * 2 * Math.PI, dick, flosse, ...(taucht && { gross: 0 }) };
}
/** Oben auf dem Ball; am Anfang sitzt sie noch auf dem Schlauch und springt auf, wenn er reißt. */
function kreatur(t: number): Pose {
  const b = beutelort(t), r = BEUTEL.r * (beutelbild(t)?.platt ?? 1), oben: Punkt3 = { x: b.x, y: b.y + r - 0.05, z: b.z }, los = klemme((t - Z.reisst) / 0.4);
  const wartet: Punkt3 = { x: 62.6, y: 7.9, z: VORN }, ufer = amBoden({ x: X + 2.4, y: 0, z: QUERBACH.z + 3.1 }), runter = klemme((t - Z.platzt) / 0.55);
  const p = t < Z.platzt ? satz(wartet, oben, 0.5, los) : satz(oben, ufer, 0.9, runter), rennt = t > Z.wiese && t < Z.platsch, luft = (los > 0 && los < 1) || (runter > 0 && runter < 1);
  const winkel = t < Z.reisst ? 0.6 : t < Z.wiese ? 0.4 : t < Z.platzt ? Math.PI : 3.9;
  return {
    ...p, winkel, haltung: luft ? 'schwebt' : 'steht', tempo: rennt ? 5 : 0, schreck: (t > 4.8 && t < 5.1) || (t > 5.55 && t < 5.85) || (t > Z.platzt - 0.1 && t < 8), boden: luft ? null : p.y - 0.02, schaut: t > Z.platzt ? { ...DANACH, y: 1 } : rennt ? { x: p.x, y: p.y + 0.4, z: p.z - 5 } : null,
    // Mit halb offenen Flügeln hält sie sich im Gleichgewicht.
    film: { neigt: rennt ? 0.12 : 0, rollt: rennt ? 0.14 * Math.sin(t * 7) : 0, auf: luft ? 1 : rennt ? 0.55 : 0, schlag: luft ? 0.5 * Math.sin(t * 24) : 0.25 * Math.sin(t * 13), ohren: 0 },
  };
}

// ---------------------------------------------------------------- Die Autos

const HIN = STRASSE.z + 2.6, HER = STRASSE.z - 2.6;
/** Der Nachbar kommt auf der nahen Seite, der Eiswagen ihm entgegen. Beide fahren genau dann vorbei, wenn der Beutel davor stehen bleibt. */
const NACHBAR: readonly Wegpunkt[] = [[3, X - 36, 0, HIN], [4.9, X - 1.2, 0, HIN], [7, X + 38, 0, HIN]], EISWAGEN: readonly Wegpunkt[] = [[3.8, X + 36, 0, HER], [5.68, X + 0.4, 0, HER], [8.6, X - 54, 0, HER]];

const WASSER = ['#6fb1d0', '#a9d6ea', '#ffffff'] as const;
const nass = (um: number, zahl: number, wucht: number): Fluchtmarke => ({ um, ort: { ...beutelort(um), y: 0.3 }, klang: 'bekleckst', staerke: 0.7, teile: { zahl, farben: WASSER, wucht, gross: 0.13 } });
const plumps = (um: number, hoehe: number): Fluchtmarke => ({ um, ort: beutelort(um), klang: 'beutel_huepft', hoehe, staub: 0.25, beben: 0.06 });
const kopf = (t: number, hoch = 0.7): Stelle => { const f = figur(t); return stelle(f, hoch); };
/** Der Blick geht die Hüpfer nur halb mit, sonst hüpfte die Wiese. */
const ruhigerBlick = (t: number): Stelle => { const b = beutelort(t); return [b.x, 1.3 + 0.45 * (b.y - BEUTEL.r), b.z]; };

function beutelfilm(mitMomo: boolean): Flucht {
  // Steht sie obenauf, ist das Ganze fast doppelt so hoch.
  const mehr = mitMomo ? 8 : 0, hoeher = mitMomo ? 0.5 : 0, blick = (t: number): Stelle => { const [x, y, z] = ruhigerBlick(t); return [x, y + hoeher, z]; };
  return film(Z.dauer, [
    // Hinter dem Haus: durch den Schlauch, in den Beutel, und ab.
    { steht: 1.5, stuetzen: [
      { t: 0, ort: [64.6, 6.5, VORN + 6.4], ziel: (t) => [mische(61.9, 63.7, stufe(0, 1, t)), mische(7.1, 5.4, stufe(0.3, 1.1, t)), VORN], offen: 44 },
      { t: 1.1, ort: [65.2, 5.7, VORN + 5.6], ziel: (t) => [mische(61.9, 63.7, stufe(0, 1, t)), mische(7.1, 5.4, stufe(0.3, 1.1, t)), VORN], offen: 42 },
      { t: Z.reisst, ort: [65.4, 4.9, VORN + 5.9], ziel: (t) => kopf(t, 0.9 + hoeher), offen: 42 + mehr },
      { t: Z.wiese - 0.01, ort: [65.8, 2.2, VORN + 6.8], ziel: (t) => kopf(t, 0.9), offen: 48 },
    ] },
    // Neben ihm her über die Wiese.
    { steht: 3.3, stuetzen: mitfahrt(Z.wiese, Z.strasse, [46 + mehr, 50 + mehr], (t, u) => { const b = aufWeg(AUF_DER_WIESE, t); return [b.x - 6 + 1.6 * u, 1.5 + 0.3 * u, b.z - 3.4 + 1.2 * u]; }, blick) },
    // Von der anderen Straßenseite: erst weit weg und eng herangeholt, dann reißt es die Kamera auf.
    { steht: 5.25, stuetzen: [
      { t: Z.strasse, ort: [X - 3.6, 1.35, -43.6], ziel: blick, offen: 15 + mehr / 2 },
      { t: 4.8, ort: [X - 3.5, 1.3, -43.5], ziel: blick, offen: 21 + mehr / 2 },
      { t: 5.12, ort: [X - 3.4, 1.3, -43.4], ziel: blick, offen: 42 + mehr },
      { t: 5.9, ort: [X - 3.8, 1.4, -43.7], ziel: blick, offen: 40 + mehr },
      { t: Z.bach - 0.01, ort: [X - 5, 1.7, -44.3], ziel: blick, offen: 58 + mehr },
    ] },
    { steht: 8.45, stuetzen: [
      { t: Z.bach, ort: [X + 3.6, 1.7, QUERBACH.z - 6.4], ziel: blick, offen: 46 + mehr },
      { t: Z.holtLuft, ort: [X + 2.6, 1.35, QUERBACH.z - 5], ziel: (t) => kopf(t, 0.75 + hoeher), offen: 36 + mehr },
      { t: Z.platzt, ort: [X + 2.5, 1.3, QUERBACH.z - 4.9], ziel: (t) => kopf(t, 0.75 + hoeher), offen: 34 + mehr },
      { t: 8, ort: [X + 2.5, 1.3, QUERBACH.z - 5.2], ziel: (t) => kopf(t, 0.95), offen: 44 },
      { t: Z.dauer, ort: [X + 2.3, 1.3, QUERBACH.z - 5.4], ziel: (t) => kopf(t, 0.95), offen: 42 },
    ] },
  ], (t) => {
    const f = figur(t), geplatzt = t >= Z.platzt, auto = t >= Z.strasse && t < Z.dauer;
    const beutel: Beutelbild = {
      beutel: beutelbild(t), fisch: fisch(t), amHaus: t < Z.wiese, laster: auto ? { ...aufWeg(EISWAGEN, t), gier: -R } : null, bach: t >= Z.strasse,
      // Sie fällt ihm von oben auf den Kopf und wippt dort nach.
      haube: geplatzt ? { x: f.x, y: f.y + mische(2.1, 1.02, stufe(Z.platzt, 7.82, t)) + (t > 8.05 ? 0.05 * Math.abs(Math.sin(t * 9)) : 0), z: f.z, gier: f.gier, rollt: 0.12 + 0.1 * Math.sin(t * 8) * Math.exp(-(t - 7.8) * 2), gross: 1 } : null,
    };
    return { figur: f, wagen: aufWeg(NACHBAR, t), teile: {}, beutel, ...(mitMomo && { momo: kreatur(t) }) };
  }, [
    { um: 0.08, ort: MUENDUNG, klang: 'rohr_rutscht', staerke: 0.8, hoehe: 1.1 }, nass(Z.fisch + 0.12, 5, 0.3), { ...nass(Z.drin, 12, 0.5), beben: 0.1 }, { um: 1.55, ort: MUENDUNG, klang: 'seil', hoehe: 1.3 }, { um: Z.reisst, ort: MUENDUNG, klang: 'seil_ratscht', hoehe: 1.4, teile: { zahl: 10, farben: WASSER, wucht: 0.5, gross: 0.12 } },
    { ...plumps(FAELLT, 0.8), beben: 0.25 }, ...[3.02, 3.44, 3.98, 4.5].map((um, i) => plumps(um, 1 + i * 0.07)), { um: 4.6, ort: { x: X - 7, y: 1, z: HIN }, klang: 'stein_schabt', hoehe: 1.6 }, { um: 4.92, ort: { x: X, y: 1, z: HIN }, klang: 'weggeweht', staerke: 1 }, plumps(5.5, 1.2),
    { um: 5.62, ort: { x: X, y: 1, z: HER }, klang: 'weggeweht', staerke: 1, hoehe: 0.8, beben: 0.2 }, { um: 5.7, ort: { x: X, y: 0, z: HER }, staub: 0.5 }, plumps(6.28, 1.1), { ...nass(Z.platsch, 30, 1.3), staerke: 1, beben: 0.2 },
    { um: Z.holtLuft + 0.05, ort: { ...DANACH, y: 1 }, klang: 'weggeweht', staerke: 0.4, hoehe: 1.9 }, { ...nass(Z.platzt, 34, 1.4), klang: 'beutel_platzt', staerke: 1, beben: 0.18 }, nass(8.12, 10, 0.6), { um: 8.06, ort: { ...DANACH, y: 1 }, klang: 'entkommen' }, nass(8.8, 10, 0.6),
  ]);
}
export const BEUTELFILM = beutelfilm(false), BEUTELMOMOFILM = beutelfilm(true);
/** So schnell rollt er gerade (m/s): Danach schwappt das Wasser darin. */
export const rolltempo = (t: number): number => (t < Z.wiese ? 0 : tempo(rollt(t), t));
