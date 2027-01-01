/**
 * Der große Farbeimer in der Garage: wo das Rohr nach oben, das Wandbrett, der Eimer und seine Seilwinde sind, wie er fällt und wo die Farbe danach liegt.
 *
 * Das Rohr neben der Alientreppe kommt aus der Wand (ROHRLOECHER in rohre.ts). Dahinter zweigt ein zweites ab: Wer im Rohr an der Abzweigung zur Küche hin weiterläuft, steigt
 * Sprossen hinauf, kommt über der Öffnung durch die Wand und klettert in einem Glasrohr auf ein Brett in halber Höhe. Darauf steht der Eimer.
 *
 * Gerechnet wird im Bauplan der Garage (garagenplan.ts): Was auf „_MASS“ endet, zählt dort, und danach baut das Bild. Alles andere gilt im Haus.
 * Nur Maße und Bahnen, damit Regeln, Bots und Bild dieselben nehmen. Höhen zählen vom Boden der Garage. Was hier im Weg steht, stellt arena.ts zu FEST; der Eimer selbst kommt
 * über festmacher() dazu, denn er steht nicht immer da. Zeiten und Reichweiten: FARBEIMER in werte.ts.
 */
import { GARAGE_MASS, ortIn, ortImPlan, rechteckIn, winkelIn } from './garagenplan.js';
import { GARAGE } from './grund.js';
import { ROHREBENE, ROHRLOECHER } from './rohre.js';
import type { EimerStand, Flaeche, Punkt, Punkt3, Rechteck } from './typen.js';
import { FARBEIMER } from './werte.js';

const klemme = (v: number, von: number, bis: number): number => Math.max(von, Math.min(bis, v));

/** Die Öffnung, hinter der es abzweigt: die in der Garage. */
const LOCHNR = ROHRLOECHER.findIndex((l) => l.x === GARAGE.x0), MUND = ortImPlan(ROHRLOECHER[LOCHNR]!), WAND = GARAGE_MASS.z0;

/** Das Brett in halber Höhe, an der Wand zwischen Rohr und Alientür. `vorn`: so weit ragt es vor. Hinunterspringen tut von hier niemandem weh (STURZ.ab), und hinauf reicht auch die Hand. */
export const EIMERBRETT_MASS = { x: 52.35, z: (WAND + 50) / 2, b: 3.3, t: 50 - WAND, y: 4.6, dicke: 0.25, vorn: 50 } as const;
export const EIMERBRETT = { ...rechteckIn<Rechteck>(EIMERBRETT_MASS), y: EIMERBRETT_MASS.y, dicke: EIMERBRETT_MASS.dicke } as const;

/**
 * Das Rohr nach oben. `x`, `z`: Mitte des Glasrohrs vor der Wand, genau über der Öffnung am Boden und so hoch, dass man darunter hinein- und herausläuft. `knick`: So hoch stehen die Füße, wo es
 * durch die Wand kommt. `hoehe`: Oberkante der Haube auf dem Brett. `innen`: hier zweigt es in der Leitung ab. `sprossen`: So weit steigt man im Rohr, bevor das Bild nach draußen wechselt.
 */
export const EIMERROHR_MASS = {
  x: MUND.x, z: WAND + 0.8, radius: 0.62, unten: 1.62, knick: 1.75, hoehe: EIMERBRETT_MASS.y + 1.72, sprossen: 0.9,
  innen: { x: MUND.x, y: ROHREBENE, z: MUND.z - MUND.tief } as Punkt3,
  /** Vor der Haube, auf dem Brett. Sie öffnet sich zum Eimer hin: Wer wieder hineinläuft, läuft unten einfach in diese Richtung weiter und nicht gleich noch einmal hinauf. */
  oben: { x: MUND.x + 0.98, y: EIMERBRETT_MASS.y, z: WAND + 0.8 } as Punkt3,
} as const;
export const EIMERROHR = { ...EIMERROHR_MASS, ...ortIn<Punkt>({ x: EIMERROHR_MASS.x, z: EIMERROHR_MASS.z }), innen: ortIn(EIMERROHR_MASS.innen), oben: ortIn(EIMERROHR_MASS.oben) } as const;

/** Der Eimer, größer als ein Mensch. `radius` am Boden, `rand` oben. */
export const EIMER_MASS = { x: 53.2, z: 49.2, radius: 0.55, rand: 0.66, h: 1.5 } as const;
export const EIMER = { ...EIMER_MASS, ...ortIn<Punkt>({ x: EIMER_MASS.x, z: EIMER_MASS.z }) } as const;
/** Hier steht, wer ihn kippt: dahinter, das Gesicht nach vorn. */
export const KIPPPLATZ_MASS: Punkt3 & { winkel: number } = { x: EIMER_MASS.x, y: EIMERBRETT.y, z: 48.1, winkel: 0 }, KIPPPLATZ = { ...ortIn(KIPPPLATZ_MASS), winkel: winkelIn(KIPPPLATZ_MASS.winkel) };
/** Hier schlägt er auf, in der Lücke zwischen Wäschekorb und Treppe, und hier liegt danach die Farbe. */
export const EIMERKNALL_MASS: Punkt = { x: EIMER_MASS.x, z: 51.75 }, EIMERKNALL = ortIn(EIMERKNALL_MASS);
export const KLECKS_MASS = { x: 53.1, z: 52.1, rx: 2.5, rz: 2.35 } as const, KLECKS = { ...ortIn<Punkt>({ x: KLECKS_MASS.x, z: KLECKS_MASS.z }), rx: KLECKS_MASS.rz, rz: KLECKS_MASS.rx } as const;
/** So viele Farben gibt es. Eine nach der anderen kommt dran, `farbe` zählt ab 1. */
export const EIMERFARBEN = 4;
export const eimerfarbe = (mal: number): number => (((mal % EIMERFARBEN) + EIMERFARBEN) % EIMERFARBEN) + 1;

/** Die Schiene der Seilwinde, waagrecht aus der Wand über dem Brett hinaus. `y`: ihre Unterkante, daran läuft die Katze mit dem Haken. */
export const WINDE_MASS = { x: EIMER_MASS.x, y: 7.75, z0: WAND, z1: EIMERKNALL_MASS.z + 0.45, b: 0.22, h: 0.26 } as const;

// ---------------------------------------------------------------- Zeiten

const { hin, kippt, faellt, staunt, pause, winde } = FARBEIMER;
/** So lange nach dem Druck kippt er über die Kante, und so lange danach knallt er unten auf. */
export const LOSUM = hin + kippt, KNALLUM = hin + kippt + faellt;
/** So lange steht der dabei, der ihn kippte. */
export const SCHAUTUM = KNALLUM + staunt;
/** So lange dauert es, bis der neue oben steht. */
const WINDENZEIT = winde.haken + winde.richtet + winde.hebt + winde.rollt + winde.setzt;
/** Ab hier (Sekunden nach dem Druck) senkt sich der Haken, und ab da hebt er ihn vom Boden. */
export const HAKENUM = pause - WINDENZEIT, HEBTUM = HAKENUM + winde.haken;

/** Um diese Zeit steht der nächste oben; null: Es steht einer da. */
export const eimerWieder = ({ seit, lage }: EimerStand): number | null => (lage === 'steht' || seit === null ? null : Math.round((seit + pause) * 1000) / 1000);
/** So weit ist die Farbe auf dem Boden noch frisch, 1 bis 0; null: Da liegt keine. */
export function klecksBei({ seit, mal }: Pick<EimerStand, 'seit' | 'mal'>, zeit: number): { farbe: number; frisch: number; seit: number } | null {
  if (seit === null) return null;
  const um = seit + KNALLUM, lang = zeit - um;
  return lang < 0 || lang > FARBEIMER.klecks ? null : { farbe: eimerfarbe(mal - 1), frisch: 1 - lang / FARBEIMER.klecks, seit: um };
}
/** Steht jemand mit den Füßen in der Farbe? Wie eine Ellipse, dieselbe, die das Bild zeigt. */
export const inFarbe = (p: Punkt3, stand: Pick<EimerStand, 'seit' | 'mal'>, zeit: number): number | null =>
  (Math.abs(p.y) < 0.05 && ((p.x - KLECKS.x) / KLECKS.rx) ** 2 + ((p.z - KLECKS.z) / KLECKS.rz) ** 2 <= 1 ? klecksBei(stand, zeit)?.farbe ?? null : null);

// ---------------------------------------------------------------- Wie er sich bewegt

export type Eimerphase = 'steht' | 'kippt' | 'faellt' | 'liegt' | 'winde';
/** `mitte`: Mitte des Eimers, `neigung`: so weit nach vorn gekippt (0 aufrecht, PI/2 liegt er mit der Öffnung nach vorn). `haken`: So hoch und so weit vorn hängt der Haken. `voll`: wie weit die nächste Farbe schon darin steht. */
export interface Eimerlage { phase: Eimerphase; mitte: Punkt3; neigung: number; haken: { y: number; z: number }; voll: number; farbe: number }

/** So hoch ist seine Mitte, wenn er in dieser Neigung den Boden berührt. */
const steht = (w: number): number => (EIMER_MASS.h / 2) * Math.abs(Math.cos(w)) + EIMER_MASS.rand * Math.sin(w);
const PI = Math.PI, H = EIMER_MASS.h / 2, sanft = (t: number): number => t * t * (3 - 2 * t);
const STEHT: Punkt3 = { x: EIMER_MASS.x, y: EIMERBRETT_MASS.y + H, z: EIMER_MASS.z }, LIEGT: Punkt3 = { x: EIMER_MASS.x, y: EIMER_MASS.rand, z: EIMERKNALL_MASS.z + 0.1 };
/** Über dem Henkel, solange er steht. */
const HAKENRUHE = EIMERBRETT_MASS.y + EIMER_MASS.h + 0.75;
/** So weit ist er über die Kante gedreht, wenn er fällt, und so steht er im Augenblick des Aufpralls. */
const AB = 1.75, AUF = 2.7;
/** Wie weit er geschoben und dann um die Vorderkante des Bretts gedreht ist. */
function gekippt(t: number): { mitte: Punkt3; neigung: number } {
  const schub = sanft(klemme(t / 0.35, 0, 1)) * (EIMERBRETT_MASS.vorn - EIMER_MASS.radius - EIMER_MASS.z), w = AB * klemme((t - 0.3) / 0.7, 0, 1) ** 2;
  // Die untere Vorderkante bleibt auf der Brettkante liegen, der Rest dreht sich darum.
  const vorn = EIMER_MASS.z + schub + EIMER_MASS.radius, dz = -EIMER_MASS.radius * Math.cos(w) + H * Math.sin(w), dy = H * Math.cos(w) + EIMER_MASS.radius * Math.sin(w);
  return { mitte: { x: EIMER_MASS.x, y: EIMERBRETT_MASS.y + dy, z: vorn + dz }, neigung: w };
}
/** Der Eimer zu dieser Zeit, im Bauplan. Rechnet nur aus dem Augenblick des Drucks, darum zeigen ihn alle Geräte gleich. */
export function eimerlageMass({ seit, mal, lage }: EimerStand, zeit: number): Eimerlage {
  const t = seit === null || lage === 'steht' ? Infinity : zeit - seit, ruhe = { y: HAKENRUHE, z: EIMER_MASS.z };
  if (t >= pause || t < hin) return { phase: 'steht', mitte: { ...STEHT }, neigung: 0, haken: ruhe, voll: 1, farbe: eimerfarbe(t < hin ? mal - 1 : mal) };
  const alte = eimerfarbe(mal - 1);
  // Der Haken löst sich und schwebt über dem Brett, bis er wieder gebraucht wird.
  if (t < LOSUM) return { phase: 'kippt', ...gekippt((t - hin) / kippt), haken: ruhe, voll: 1, farbe: alte };
  if (t < KNALLUM) {
    const a = gekippt(1), n = (t - LOSUM) / faellt, y = steht(AUF);
    return { phase: 'faellt', mitte: { x: EIMER_MASS.x, y: a.mitte.y + (y - a.mitte.y) * (0.12 * n + 0.88 * n * n), z: a.mitte.z + (EIMERKNALL_MASS.z - a.mitte.z) * n }, neigung: AB + (AUF - AB) * n, haken: ruhe, voll: 1 - 0.6 * n, farbe: alte };
  }
  if (t < HEBTUM) {
    // Er prallt auf den Rand, macht einen kleinen Satz und kippt auf die Seite.
    const n = klemme((t - KNALLUM) / 0.5, 0, 1), w = AUF + (PI / 2 - AUF) * sanft(n), satz = 0.35 * Math.sin(PI * n);
    const senkt = sanft(klemme((t - HAKENUM) / winde.haken, 0, 1)), haken = { y: HAKENRUHE + 0.6 * sanft(klemme((t - HAKENUM) / 0.5, 0, 1)) * (1 - senkt) + (EIMER_MASS.rand * 2 + 0.25 - HAKENRUHE) * klemme((senkt - 0.3) / 0.7, 0, 1), z: EIMER_MASS.z + (LIEGT.z - EIMER_MASS.z) * klemme(senkt / 0.45, 0, 1) };
    return { phase: 'liegt', mitte: { x: EIMER_MASS.x, y: steht(w) + satz, z: EIMERKNALL_MASS.z + (LIEGT.z - EIMERKNALL_MASS.z) * n }, neigung: w, haken, voll: 0, farbe: alte };
  }
  const neue = eimerfarbe(mal), w = t - HEBTUM;
  if (w < winde.richtet) {
    // Am Haken richtet er sich auf.
    const n = sanft(w / winde.richtet), neigung = (PI / 2) * (1 - n), y = steht(neigung) + 0.15 * n;
    return { phase: 'winde', mitte: { x: EIMER_MASS.x, y, z: LIEGT.z }, neigung, haken: { y: EIMER_MASS.rand * 2 + 0.25 + (EIMER_MASS.h + 0.9 - EIMER_MASS.rand * 2 - 0.25) * n, z: LIEGT.z }, voll: 0, farbe: neue };
  }
  // Ruck für Ruck hinauf, über das Brett und absetzen.
  const zuege = 6, r = klemme((w - winde.richtet) / winde.hebt, 0, 1) * zuege, hoch = r >= zuege ? 1 : (Math.floor(r) + sanft(klemme((r % 1) / 0.75, 0, 1))) / zuege;
  const rollt = sanft(klemme((w - winde.richtet - winde.hebt) / winde.rollt, 0, 1)), ab = sanft(klemme((w - winde.richtet - winde.hebt - winde.rollt) / winde.setzt, 0, 1));
  const fuss = 0.15 + (EIMERBRETT_MASS.y + 0.35 - 0.15) * hoch - 0.35 * ab;
  return { phase: 'winde', mitte: { x: EIMER_MASS.x, y: fuss + H, z: LIEGT.z + (EIMER_MASS.z - LIEGT.z) * rollt }, neigung: 0, haken: { y: fuss + EIMER_MASS.h + 0.75, z: LIEGT.z + (EIMER_MASS.z - LIEGT.z) * rollt }, voll: hoch, farbe: neue };
}
/** Dasselbe im Haus; der Haken hängt so weit vorn wie seine Mitte. */
export function eimerlage(stand: EimerStand, zeit: number): Omit<Eimerlage, 'haken'> {
  const { phase, mitte, neigung, voll, farbe } = eimerlageMass(stand, zeit);
  return { phase, mitte: ortIn(mitte), neigung, voll, farbe };
}

// ---------------------------------------------------------------- Woran man stößt

/** Das Brett, die Haube darauf und darunter das Glasrohr. Unter dem Rohr läuft man hindurch. */
export const EIMERTEILE: readonly Flaeche[] = [
  { id: 'eimerbrett', x: EIMERBRETT.x, z: EIMERBRETT.z, b: EIMERBRETT.b, t: EIMERBRETT.t, y: EIMERBRETT.y, dicke: EIMERBRETT.dicke },
  { id: 'eimerrohr', x: EIMERROHR.x, z: EIMERROHR.z, b: 2 * EIMERROHR.radius, t: 2 * EIMERROHR.radius, y: EIMERROHR.hoehe, dicke: EIMERROHR.hoehe - EIMERROHR.unten, rund: true, spitz: true },
];
const STEHEND: Flaeche = { id: 'eimer', x: EIMER.x, z: EIMER.z, b: 2 * EIMER.rand, t: 2 * EIMER.rand, y: EIMERBRETT.y + EIMER.h, dicke: EIMER.h, rund: true, spitz: true };
const LIEGEND: Flaeche = rechteckIn({ id: 'eimer', x: LIEGT.x, z: LIEGT.z, b: 2 * EIMER.rand, t: EIMER.h, y: 2 * EIMER.rand, dicke: 2 * EIMER.rand, spitz: true });
/** Solange er oben steht, steht er dort im Weg, und solange er unten liegt, unten. */
export const eimerFlaeche = (stand: Pick<EimerStand, 'lage'> | undefined): Flaeche[] => (stand?.lage === 'steht' ? [STEHEND] : stand?.lage === 'liegt' ? [LIEGEND] : []);
/** Auf dem Brett? */
export const aufEimerbrett = ({ x, y, z }: Punkt3): boolean => Math.abs(y - EIMERBRETT.y) < 0.3 && Math.abs(x - EIMERBRETT.x) <= EIMERBRETT.b / 2 && Math.abs(z - EIMERBRETT.z) <= EIMERBRETT.t / 2;
