/**
 * Haptik von Farbduell an EINER Stelle (Punkt 17 der Ueberarbeitung vom
 * 06.12.2026): ein Anlass, ein Muster — statt Millisekunden quer durch den
 * Bildschirm.
 *
 * `navigator.vibrate` wird in der iOS-App auf die Taptic Engine gebrueckt
 * (apps/ios/Brauweg/Haptik.swift): bis 20 ms ein Tick, unter 60 ms ein
 * leichter, darueber ein starker Schlag, hoechstens zehn Pulse in fuenf
 * Sekunden. Die Zahlen hier sind auf diese Stufen geschnitten, nicht auf
 * Android — dort vibriert es einfach so lange.
 *
 * Einen globalen Haptik-Schalter gibt es in der App nicht (Stand
 * 06.12.2026); die Schalter in BroRemote gelten nur dort.
 */
export type FuehlAnlass = 'einrasten' | 'gesetzt' | 'gesperrt' | 'stern' | 'dran' | 'gewonnen';

const MUSTER: Record<FuehlAnlass, number | number[]> = {
  // Kaum spuerbar: Beim Ziehen rastet die Mauer oft hintereinander ein.
  einrasten: 4,
  gesetzt: 30,
  // Kurzer Doppel-Tick: „geht nicht", ohne nach Fehler zu klingen.
  gesperrt: [12, 50, 12],
  stern: [30, 60, 30],
  dran: 30,
  gewonnen: [120, 80, 120, 80, 200],
};

export function vibriere(muster: number | number[]): void {
  try {
    navigator.vibrate?.(muster);
  } catch {
    /* Manche Browser werfen ohne Nutzergeste. Haptik ist Beiwerk. */
  }
}

export function fuehlen(anlass: FuehlAnlass): void {
  // „Du bist dran" nur im Vordergrund: Ein Summen aus der Tasche fuer einen
  // Bildschirm, den niemand ansieht, waere bloss laestig.
  if (anlass === 'dran' && typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
  vibriere(MUSTER[anlass]);
}

/** Die native Bruecke der iOS-App, soweit sie hier gebraucht wird. */
interface NativBruecke {
  rumpeln?: (auftrag: { dauerMs?: number; staerke?: number }) => void;
}

/**
 * Das Sieg-Beben (Punkt 23): ein anschwellendes Rumpeln ueber `dauerMs`.
 *
 * In der iOS-App mit `BrauwegNativ.rumpeln` (Paket D, CHHapticEngine). Kennt
 * die Bruecke den Befehl nicht — Android, Browser, eine App von vorher —,
 * gibt es gebuendelte Ticks ueber `navigator.vibrate`: hoechstens zehn, weil
 * die iOS-Bruecke mehr in fuenf Sekunden ohnehin verwirft, zum Ende dichter
 * und mit einem kraeftigen Schlag als Abschluss.
 */
export function rumpeln(dauerMs: number, staerke: number): void {
  const nativ = (globalThis as { BrauwegNativ?: NativBruecke }).BrauwegNativ;
  if (typeof nativ?.rumpeln === 'function') {
    try {
      nativ.rumpeln({ dauerMs, staerke });
      return;
    } catch {
      /* Dann eben die Ticks. */
    }
  }
  vibriere(rumpelMuster(dauerMs));
}

/**
 * Ein Vibrationsmuster fuer `dauerMs`: Pausen werden zum Ende kuerzer, die
 * Pulse laenger, zehn Pulse insgesamt, der letzte ein kraeftiger Schlag.
 */
export function rumpelMuster(dauerMs: number): number[] {
  const pulse = 10;
  const muster: number[] = [];
  // Gewichte der Pausen fallen linear: 9, 8, …, 1.
  const gewichte = Array.from({ length: pulse - 1 }, (_, i) => pulse - 1 - i);
  const summe = gewichte.reduce((a, b) => a + b, 0);
  const pulsZeit = 12 * (pulse - 1) + 90;
  const pausenZeit = Math.max(0, dauerMs - pulsZeit);
  for (let i = 0; i < pulse - 1; i++) {
    muster.push(i < pulse / 2 ? 8 : 16);
    muster.push(Math.round((pausenZeit * gewichte[i]!) / summe));
  }
  muster.push(90);
  return muster;
}
