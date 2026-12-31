/**
 * Vibration im Spiel: was die eigenen Knöpfe und Anzeigen auslösen, und der Schalter, der auf diesem Gerät gemerkt wird. Was in der Runde
 * geschieht, steht in jagd/gefuehl/zuordnung.ts. Beides geht durch denselben Motor, der auch dafür sorgt, dass es nie zu viel wird.
 */
import { gib, padRuettelt, ruhig, type Gefuehl } from '../jagd/gefuehl/motor';
import { mitMaus } from '../jagd/eingabe/steuerung';

const ABLAGE = 'schuhkarton-vibration';
/** `handy` ist je Muster auf die Stufen der iOS-App geschnitten (fuehlen.ts); `pulse` ist dasselbe für den Controller. */
const MUSTER = {
  /** Finger auf einem Knopf. */
  druck: { rang: 0, handy: 8, pulse: [{ ms: 8, kraft: 0.2, fein: true }] },
  /** Aus dem Tippen wurde ein Halten, oder die Hand greift. */
  halten: { rang: 1, handy: 18, pulse: [{ ms: 18, kraft: 0.45, fein: true }] },
  /** Ein Zug im Takt, der saß: beim Zappeln, an der Hecke, auf der Leiter. */
  sitzt: { rang: 2, handy: 32, pulse: [{ ms: 40, kraft: 0.75 }] },
  /** Hier geht gerade nichts, oder es ging daneben. */
  gesperrt: { rang: 2, handy: [12, 50, 12], pulse: [{ ms: 12, kraft: 0.5, fein: true, pause: 40 }, { ms: 12, kraft: 0.5, fein: true }] },
  erfuellt: { rang: 2, handy: [30, 60, 30], pulse: [{ ms: 30, kraft: 0.6, pause: 50 }, { ms: 40, kraft: 0.8 }] },
  wach: { rang: 2, handy: [40, 70, 40], pulse: [{ ms: 40, kraft: 0.6, pause: 60 }, { ms: 40, kraft: 0.6 }] },
  /** Die Hand holt aus oder das Haus kippt gleich. */
  warnung: { rang: 2, handy: [25, 40, 25], pulse: [{ ms: 30, kraft: 0.6, pause: 40 }, { ms: 30, kraft: 0.6 }] },
  gehoben: { rang: 3, handy: [90, 50, 60], pulse: [{ ms: 90, kraft: 0.9, pause: 50 }, { ms: 60, kraft: 0.7 }] },
} as const satisfies Record<string, Gefuehl>;
export type Anlass = keyof typeof MUSTER;

const handy = (): boolean => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
/** Am PC gibt es `vibrate` auch, nur rührt sich dort nichts: Dort zählt allein der Controller. */
export const kannVibrieren = (): boolean => padRuettelt() || (handy() && !mitMaus());

let an: boolean | null = null;
export function vibrationAn(): boolean {
  if (an === null) {
    an = true;
    try { an = localStorage.getItem(ABLAGE) !== 'aus'; } catch { /* Ohne Ablage gilt die Voreinstellung. */ }
  }
  return an;
}
export function setzeVibration(neu: boolean): void {
  an = neu;
  try { localStorage.setItem(ABLAGE, neu ? 'an' : 'aus'); } catch { /* Dann gilt es bis zum Neuladen. */ }
  if (neu) return;
  if (handy()) navigator.vibrate(0);
  ruhig();
}
export function fuehle(anlass: Anlass): void { spuere(MUSTER[anlass]); }
/** Alles andere, was spürbar sein soll: hinter demselben Schalter. Meldet zurück, ob es zu spüren war. */
export const spuere = (g: Gefuehl): boolean => vibrationAn() && gib(g);
/** Nur für Tests: vergisst die gemerkte Einstellung. */
export const vergissVibration = (): void => { an = null; ruhig(); };
