/**
 * Wo das Raumschiff beim Fehlstart in jedem Augenblick ist: Es stottert, hebt ab, holt aus, schießt ins Rolltor, steckt einen Wimpernschlag darin, fällt zurück auf seinen Platz
 * und bleibt schief liegen. Nur Rechnen, ohne three.js; aus denselben Zeiten, nach denen die Regeln jeden aus der Bahn fegen (FEHLSTART im Kern). Wer später dazukommt, sieht
 * darum genau denselben Augenblick wie alle anderen.
 *
 * Alles hier zählt im Plan der Garage (garagenplan.ts im Kern): Dort wird das Schiff gebaut und geflogen, und mit der Garage dreht es sich an seinen Platz.
 */
import { RAUMSCHIFF_MASS as S } from '@brauweg/schuhkarton-kern/jagd/arena';
import { FEHLSTART } from '@brauweg/schuhkarton-kern/jagd/werte';

const { zuendet, schiesst, kracht, liegt } = FEHLSTART;
/** Dann schlägt es wieder auf seinem Platz auf; bis `liegt` hüpft es noch einmal und kommt zur Ruhe. */
export const SCHLAEGT_AUF = kracht + (liegt - kracht) * 0.72;
/** So lange steckt es im Tor. */
const STECKT = 0.2;
/** Um diesen Punkt über dem Boden kippt es. */
export const KIPPT_UM = 2.3;
/** Seine Mitte, wenn es aufschlägt, gemessen von seinem Platz: So weit ragt die Kante durch das Tor, und die Wände links und rechts bleiben heil. */
export const AUFPRALL = { x: 60.4 - S.x, y: 5.3, z: 52.2 - S.z } as const;
const WEIT = Math.hypot(AUFPRALL.x, AUFPRALL.z), HIN = { x: AUFPRALL.x / WEIT, z: AUFPRALL.z / WEIT } as const;
/** So lehnt es sich im Flug zur Seite, sonst passte es zwischen den Wänden nicht hindurch, und so weit hebt es die Nase (Bogenmaß). */
const ROLLT = 0.46, NASE = 0.2;
/** Danach hängt es zu dem Bein hin, das eingeknickt ist. So bleibt die Motorplatte, wo sie war: Dort repariert das Alien. */
export const KNICKBEIN = 1;
export const WRACK = { x: Math.cos(S.beine.winkel[KNICKBEIN]!) * 0.1, z: Math.sin(S.beine.winkel[KNICKBEIN]!) * 0.1 } as const;

export interface Schiffslage {
  /** Von seinem Platz weg. */
  x: number; y: number; z: number;
  /** Zu welcher Seite es kippt, Länge im Bogenmaß; und um die Hochachse. */
  neigt: { x: number; z: number }; dreht: number;
  /** Der Boden darin liegt am Ende wieder gerade: Dort steht man. So weit kippt er noch mit, 0 bis 1. */
  boden: number;
  /** Wie kräftig die Flamme ist, 0 bis 1. */
  schub: number;
  /** Eingeknicktes Bein, Beulen, Risse im Glas. */
  hin: boolean;
}
export const HEIL: Schiffslage = { x: 0, y: 0, z: 0, neigt: { x: 0, z: 0 }, dreht: 0, boden: 0, schub: 0, hin: false };
const klemme = (w: number): number => Math.max(0, Math.min(1, w)), weich = (u: number): number => u * u * (3 - 2 * u), misch = (a: number, b: number, u: number): number => a + (b - a) * u;
/** Zittern aus der Zeit selbst: für alle gleich. */
const zittert = (t: number, wie: number): number => Math.sin(t * 61 + wie * 2.1) * 0.6 + Math.sin(t * 97 + wie) * 0.4;

/** So hängt es, kurz bevor es losschießt: hoch, und ein Stück zurückgewichen wie eine Schleuder. */
const HOLT_AUS = { x: -1.1 * HIN.x, y: 2.7, z: -1.1 * HIN.z, vor: -0.12, seit: 0.12 } as const;

/** `seit`: Sekunden seit dem Fehlstart; null: Es gab noch keinen. `ruhig`: ohne das Zittern. */
export function schiffslage(seit: number | null, ruhig = false): Schiffslage {
  if (seit === null || seit < 0) return HEIL;
  const t = seit, z = (stark: number, wie: number): number => (ruhig ? 0 : stark * zittert(t, wie));
  /** Nase hoch heißt nach hinten kippen, zur Seite heißt nach Süden: Nördlich steht dicht die Wand. */
  const kippe = (vor: number, seite: number): { x: number; z: number } => ({ x: -HIN.x * vor - HIN.z * seite, z: -HIN.z * vor + HIN.x * seite });
  if (t < zuendet) {
    const u = t / zuendet, puff = Math.max(0, Math.sin(u * 19)) ** 3;
    return { x: z(0.05 * u, 1), y: 0.16 * puff * u + Math.abs(z(0.04 * u, 2)), z: z(0.05 * u, 3), neigt: { x: z(0.03 * u, 4), z: z(0.03 * u, 5) }, dreht: 0, boden: 1, schub: 0.55 * puff * (0.4 + 0.6 * u), hin: false };
  }
  if (t < schiesst) {
    const u = (t - zuendet) / (schiesst - zuendet), w = weich(u), n = kippe(HOLT_AUS.vor * w + 0.12 * Math.sin(u * 9) * (1 - u), HOLT_AUS.seit * w + 0.1 * Math.sin(u * 7) * u);
    return { x: HOLT_AUS.x * w + z(0.06, 1), y: HOLT_AUS.y * w + z(0.05, 2), z: HOLT_AUS.z * w + z(0.06, 3), neigt: { x: n.x + z(0.02, 4), z: n.z + z(0.02, 5) }, dreht: 0.1 * w, boden: 1, schub: misch(0.5, 1, w), hin: false };
  }
  if (t < kracht) {
    const u = ((t - schiesst) / (kracht - schiesst)) ** 1.9, r = weich(Math.min(1, u * 1.6));
    return { x: misch(HOLT_AUS.x, AUFPRALL.x, u), y: misch(HOLT_AUS.y, AUFPRALL.y, weich(klemme((t - schiesst) / (kracht - schiesst)))), z: misch(HOLT_AUS.z, AUFPRALL.z, u), neigt: kippe(misch(HOLT_AUS.vor, NASE, r), misch(HOLT_AUS.seit, ROLLT, r)), dreht: 0.1, boden: 1, schub: 1, hin: false };
  }
  const ab = t - kracht;
  if (ab < STECKT) { const k = 1 - ab / STECKT, n = kippe(NASE, ROLLT); return { x: AUFPRALL.x + z(0.16 * k, 1), y: AUFPRALL.y + z(0.12 * k, 2), z: AUFPRALL.z + z(0.16 * k, 3), neigt: { x: n.x + z(0.04 * k, 4), z: n.z }, dreht: 0.1, boden: 1, schub: 0.5 * k, hin: true }; }
  if (t < SCHLAEGT_AUF) {
    // Es rutscht rückwärts heraus und fällt; die Seite, auf der es ankommt, kippt dabei durch.
    const u = (ab - STECKT) / (SCHLAEGT_AUF - kracht - STECKT), h = 1 - (1 - u) ** 1.6, n = kippe(misch(NASE, -0.1, u), misch(ROLLT, -0.16, u));
    return { x: AUFPRALL.x * (1 - h), y: AUFPRALL.y * (1 - u * u), z: AUFPRALL.z * (1 - h), neigt: { x: misch(n.x, WRACK.x * 2.2, u * u), z: misch(n.z, WRACK.z * 2.2, u * u) }, dreht: 0.1 - 0.35 * Math.sin(u * Math.PI) - 0.1 * u, boden: 1, schub: 0.2 * (1 - u) * (Math.sin(t * 40) > 0 ? 1 : 0.2), hin: true };
  }
  const n = t - SCHLAEGT_AUF, rest = Math.exp(-n * 7), hupf = ruhig ? 0 : 0.42 * rest * Math.abs(Math.sin(n * 11));
  if (t >= liegt + 0.6) return { ...HEIL, neigt: WRACK, hin: true };
  const wippt = 1 + 1.2 * rest * Math.cos(n * 13);
  return { x: 0, y: hupf, z: 0, neigt: { x: WRACK.x * wippt, z: WRACK.z * wippt }, dreht: 0, boden: rest, schub: 0, hin: true };
}
