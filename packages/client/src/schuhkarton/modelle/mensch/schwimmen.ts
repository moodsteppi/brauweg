/**
 * Wie jemand in der Badewanne schwimmt. Wer nur lenkt, paddelt aufrecht wie ein Hund; wer im Takt durchzieht, legt sich hin und krault. Der Kopf bleibt immer oben,
 * bei der langen wie bei der runden Figur: Gezählt wird von der Wasserfläche herunter, nicht von den Füßen herauf.
 */
import { PEGEL } from '@brauweg/schuhkarton-kern/jagd/badmoebel';

import { anstrengung, type Lauf } from './grundhaltung';
import { fuss, hand, lege, type Pose } from './pose';
import { mische, stufe } from './rechnen';

/** So oft in der Sekunde kreist jeder Arm. Zwei gute Züge im Takt des Rings (KLETTERN.zug.takt) sind ein Kreis: So gehört zu jedem Druck ein Arm. */
export const ARMKREIS = 1;
/** Ab diesem Tempo legt er sich hin, und ab diesem krault er ganz (m/s). */
const LEGT = { ab: 1.7, ganz: 2.7 } as const;
/** So hoch über dem Wasser sind die Schultern beim Paddeln, und so tief darunter ist die Hüfte beim Kraulen (Meter). */
const SCHULTER = 0.05, HUEFTE = 0.1;

export function schwimmt(p: Pose, l: Lauf): void {
  const { bau } = l, flach = stufe(LEGT.ab, LEGT.ganz, l.tempo), w = l.t * ARMKREIS * 2 * Math.PI, wippt = 0.035 * Math.sin(l.zeit * 2.3 + l.nummer);
  // Die Figur steht PEGEL.tief unter der Wasserfläche; gehoben wird sie nur im Bild.
  const huefte = mische(PEGEL.tief + SCHULTER - bau.rumpf, PEGEL.tief - HUEFTE, flach) + wippt;
  lege(p, { wurzelY: huefte / bau.bein - 1, beckenY: 1, kipp: mische(0.16, 1.22, flach), roll: Math.sin(w) * mische(0.05, 0.3, flach) });
  p.beuge += mische(0.1, -0.12, flach);
  p.brustGier += Math.sin(w) * mische(0.12, 0.2, flach);
  // Im Liegen schaut er nach vorn und nicht auf den Grund.
  p.kopfNick -= mische(0.12, 0.95, flach);
  p.kopfRoll -= Math.sin(w) * 0.14 * flach;
  for (const [s, ab] of [['L', 0], ['R', Math.PI]] as const) {
    const a = w + ab, vorn = Math.cos(a), oben = Math.sin(a);
    // Paddeln: kleine Kreise vor der Brust. Kraulen: über dem Kopf nach vorn und unter dem Bauch hindurch zurück.
    hand(p, s, {
      x: mische(0.34, 0.3, flach), y: mische(-0.42 + 0.26 * oben, 0.12 + 0.82 * vorn, flach), z: mische(0.62 + 0.3 * vorn, oben < 0 ? -0.62 * oben : -0.5 * oben, flach),
      ell: mische(0.35, 0.6 * Math.max(0, oben), flach), auf: mische(0.1, 0.3, flach),
    });
    const tritt = Math.sin(w * 2 + ab);
    fuss(p, s, { x: 1.15, y: mische(0.14 + 0.13 * tritt, 0.06, flach), z: mische(0.12 + 0.34 * Math.cos(w * 2 + ab), 0.24 * tritt, flach), kipp: mische(0.6, 1.25, flach), dreh: 0.15, knie: 0.2 });
  }
  if (flach > 0.4) anstrengung(p, l, 0.45);
  lege(p, { auge: mische(1.12, 0.9, flach), blickY: mische(0.2, 0.35, flach), braue: 0.4, mundBreit: 0.7, mundBogen: 0.1, mundAuf: 0.28 + 0.14 * Math.sin(l.zeit * 5) });
}
