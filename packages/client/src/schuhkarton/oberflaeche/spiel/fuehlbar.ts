/** Vibration im Spiel: kurze Muster je Anlass und ein Schalter, der auf diesem Gerät gemerkt wird. */
import { vibriere } from '../../../fuehlen';

const ABLAGE = 'schuhkarton-vibration';
const MUSTER = {
  /** Finger auf einem Knopf. */
  druck: 8,
  /** Aus dem Tippen wurde ein Halten, oder die Hand greift. */
  halten: 18,
  /** Hier geht gerade nichts. */
  gesperrt: [12, 50, 12],
  erfuellt: [30, 60, 30],
  wach: [40, 70, 40],
  /** Die Hand holt aus oder das Haus kippt gleich. */
  warnung: [25, 40, 25],
  gehoben: [90, 50, 60],
} as const;
export type Anlass = keyof typeof MUSTER;

export const kannVibrieren = (): boolean => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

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
  if (!neu && kannVibrieren()) navigator.vibrate(0);
}
export function fuehle(anlass: Anlass): void { if (vibrationAn()) vibriere(MUSTER[anlass]); }
/** Nur für Tests: vergisst die gemerkte Einstellung. */
export const vergissVibration = (): void => { an = null; };
