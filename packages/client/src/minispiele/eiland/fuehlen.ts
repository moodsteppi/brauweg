/**
 * Haptik von Eiland an EINER Stelle: ein Anlass, ein Muster — statt
 * Millisekunden quer durch den Bildschirm.
 *
 * Dieselbe Bauart wie `minispiele/filler/fuehlen.ts` aus der
 * Farbduell-Ueberarbeitung vom 06.12.2026. Zum Zeitpunkt dieses Pakets lag
 * jene Datei erst auf ihrem eigenen Zweig; sobald beide auf `staging` sind,
 * gehoert `vibriere`/`rumpeln` in ein gemeinsames Modul.
 *
 * `navigator.vibrate` wird in der iOS-App auf die Taptic Engine gebrueckt:
 * bis 20 ms ein Tick, unter 60 ms ein leichter, darueber ein starker Schlag,
 * hoechstens zehn Pulse in fuenf Sekunden. Die Zahlen hier sind auf diese
 * Stufen geschnitten.
 */
export type FuehlAnlass = 'tick' | 'abgegeben' | 'kampf' | 'gewonnen';

const MUSTER: Record<FuehlAnlass, number | number[]> = {
  // Die letzten Sekunden der Rundenfrist: kaum spuerbar, einmal je Sekunde.
  tick: 6,
  abgegeben: 30,
  // Zusammenstoss auf den Streitfeldern: zwei harte Schlaege.
  kampf: [40, 70, 40],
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
  // Nichts aus der Tasche fuer einen Bildschirm, den niemand ansieht.
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  vibriere(MUSTER[anlass]);
}

/** Die native Bruecke der iOS-App, soweit sie hier gebraucht wird. */
interface NativBruecke {
  rumpeln?: (auftrag: { dauerMs?: number; staerke?: number }) => void;
}

/**
 * Ein anschwellendes Rumpeln ueber `dauerMs` — fuer das automatische Ende
 * (E2) und den Sieg.
 *
 * In der iOS-App ueber `BrauwegNativ.rumpeln`. Erkannt wird die FUNKTION und
 * nicht der Nachrichtenkanal `webkit.messageHandlers.brauweg`: Den haben auch
 * alte App-Staende, und die verwerfen `rumpeln` stumm. Sonst (Android,
 * Browser, alte App) gebuendelte Ticks ueber `navigator.vibrate`.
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
 * Zehn Pulse ueber `dauerMs`, die Pausen zum Ende kuerzer, der letzte ein
 * kraeftiger Schlag. Zehn, weil die iOS-Bruecke mehr in fuenf Sekunden
 * ohnehin verwirft.
 */
export function rumpelMuster(dauerMs: number): number[] {
  const pulse = 10;
  const muster: number[] = [];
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
