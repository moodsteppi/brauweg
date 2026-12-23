/**
 * Zeitabgleich und Zwischenbilder. Reine Rechnung: Die Uhr des Geräts kommt immer als Zahl (Sekunden)
 * herein, damit die Tests sie stellen können.
 */
import type { Sicht } from '@brauweg/schuhkarton-kern/typen';

/** So weit hinter dem Server zeigt das Gerät alles Fremde. Zwei Takte: Ein verspätetes Paket fällt nicht auf. */
export const VERSATZ = 0.1;

/**
 * Schätzt, welche Rundenzeit der Server gerade hat. Maß ist das am wenigsten verspätete Paket der letzten
 * zwei Sekunden: Pakete kommen nie zu früh, nur zu spät, ein Mittelwert würde jedem Ruckeln folgen.
 */
export class Zeitabgleich {
  private static readonly PROBEN = 40;
  /** So schnell darf die gezeigte Zeit nachgeben (Sekunden je Sekunde), sonst sieht man den Ausgleich. */
  private static readonly NACHGEBEN = 0.08;
  private static readonly SPRUNG = 0.4;
  private proben: number[] = [];
  private versatz: number | null = null;
  private zuletzt = 0;

  melde(serverzeit: number, jetzt: number): void {
    this.proben.push(jetzt - serverzeit);
    if (this.proben.length > Zeitabgleich.PROBEN) this.proben.shift();
    this.versatz ??= jetzt - serverzeit;
  }

  serverzeit(jetzt: number): number {
    if (this.versatz === null) return 0;
    const dt = Math.max(0, jetzt - this.zuletzt);
    this.zuletzt = jetzt;
    const weg = Math.min(...this.proben) - this.versatz;
    const grenze = Zeitabgleich.NACHGEBEN * dt;
    this.versatz += Math.abs(weg) > Zeitabgleich.SPRUNG ? weg : Math.max(-grenze, Math.min(grenze, weg));
    return jetzt - this.versatz;
  }

  neu(): void { this.proben = []; this.versatz = null; }
}

export interface Zwischenbild { von: Sicht; bis: Sicht; t: number }

/** Die letzten Sichten, nach Rundenzeit geordnet. */
export class Verlauf {
  private static readonly LAENGE = 40;
  private reihe: Sicht[] = [];

  get letzte(): Sicht | null { return this.reihe.at(-1) ?? null; }

  lege(s: Sicht): void {
    this.reihe.push(s);
    if (this.reihe.length > Verlauf.LAENGE) this.reihe.shift();
  }

  /** Die beiden Sichten um `zeit`. Davor oder danach steht das Bild still, geraten wird nicht. */
  bild(zeit: number): Zwischenbild | null {
    const { reihe } = this;
    if (reihe.length === 0) return null;
    for (let i = reihe.length - 1; i >= 0; i--) {
      const von = reihe[i]!;
      if (von.zeit > zeit) continue;
      const bis = reihe[i + 1] ?? von;
      const spanne = bis.zeit - von.zeit;
      return { von, bis, t: spanne > 0 ? Math.min(1, (zeit - von.zeit) / spanne) : 1 };
    }
    return { von: reihe[0]!, bis: reihe[0]!, t: 1 };
  }

  leeren(): void { this.reihe = []; }
}

export const mische = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Kürzester Weg zwischen zwei Winkeln, sonst dreht sich eine Figur an der Naht einmal ganz herum. */
export function mischeWinkel(a: number, b: number, t: number): number {
  const d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return a + d * t;
}
