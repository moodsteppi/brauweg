/**
 * Haptik fuer Spielereignisse — ein Anlass, ein Muster, fuer alle Spiele.
 *
 * Am 06.12.2026 entstand diese Hilfe dreimal parallel (Mememory, Farbduell,
 * Eiland), weil die drei Pakete gleichzeitig auf eigenen Zweigen lagen. Hier
 * stehen sie zusammen, damit sich ein Sieg in jedem Spiel gleich anfuehlt und
 * ein geaendertes Muster nicht in drei Dateien nachgezogen werden muss. Wer
 * ein Spiel dazunimmt, ergaenzt einen Anlass statt eine Zahl am Aufrufer zu
 * erfinden.
 *
 * `navigator.vibrate` wird in der iOS-App auf die Taptic Engine gebrueckt
 * (apps/ios/Brauweg/Haptik.swift): bis 20 ms ein Tick, unter 60 ms ein
 * leichter, darueber ein starker Schlag, hoechstens zehn Pulse in fuenf
 * Sekunden. Die Zahlen sind auf diese Stufen geschnitten, nicht auf Android —
 * dort vibriert es einfach so lange. Safari im Browser kennt `vibrate` nicht,
 * dort passiert schlicht nichts.
 *
 * Einen globalen Haptik-Schalter gibt es in der App nicht (Stand
 * 06.12.2026); die Schalter in BroRemote gelten nur dort.
 */

export type FuehlAnlass =
  // Gemeinsam
  | 'sieg'
  // Lobby: eigene Zusage
  | 'bereit'
  // Mememory
  | 'paar'
  // Farbduell
  | 'einrasten'
  | 'gesetzt'
  | 'gesperrt'
  | 'stern'
  | 'dran'
  // Eiland
  | 'tick'
  | 'kampf';

export const FUEHL_MUSTER: Readonly<Record<FuehlAnlass, number | readonly number[]>> = {
  sieg: [120, 80, 120, 80, 200],
  bereit: 30,
  paar: 30,
  // Kaum spuerbar: Beim Ziehen rastet die Mauer oft hintereinander ein.
  einrasten: 4,
  gesetzt: 30,
  // Kurzer Doppel-Tick: „geht nicht", ohne nach Fehler zu klingen.
  gesperrt: [12, 50, 12],
  stern: [30, 60, 30],
  dran: 30,
  // Die letzten Sekunden der Rundenfrist: kaum spuerbar, einmal je Sekunde.
  tick: 6,
  // Zusammenstoss auf den Streitfeldern: zwei harte Schlaege.
  kampf: [40, 70, 40],
};

export function vibriere(muster: number | readonly number[]): void {
  if (typeof navigator === 'undefined') return;
  try {
    navigator.vibrate?.(muster as number | number[]);
  } catch {
    /* Manche Browser werfen ohne Nutzergeste. Haptik ist Beiwerk. */
  }
}

export function fuehlen(anlass: FuehlAnlass): void {
  // Nichts aus der Tasche fuer einen Bildschirm, den niemand ansieht — ein
  // „Du bist dran" oder Frist-Ticken im Hintergrund waere bloss laestig.
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  vibriere(FUEHL_MUSTER[anlass]);
}

/** Die native Bruecke der iOS-App, soweit sie hier gebraucht wird. */
interface NativBruecke {
  rumpeln?: (auftrag: { dauerMs?: number; staerke?: number }) => void;
}

/**
 * Ein anschwellendes Rumpeln ueber `dauerMs` — Sieg-Beben und automatisches
 * Ende.
 *
 * In der iOS-App ueber `BrauwegNativ.rumpeln` (CHHapticEngine). Erkannt wird
 * die FUNKTION und nicht der Nachrichtenkanal `webkit.messageHandlers.brauweg`:
 * Den haben auch alte App-Staende, und die verwerfen `rumpeln` stumm. Sonst
 * (Android, Browser, alte App) gebuendelte Ticks ueber `navigator.vibrate`.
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
 * Zehn Pulse ueber `dauerMs`, die Pausen zum Ende kuerzer, die Pulse laenger,
 * der letzte ein kraeftiger Schlag. Zehn, weil die iOS-Bruecke mehr in fuenf
 * Sekunden ohnehin verwirft.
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
