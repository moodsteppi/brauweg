/**
 * Fehler einzelner Echtzeit-Verbindungen ins Protokoll: kurz, gedrosselt und ohne Inhalt.
 *
 * Gedrosselt, weil der Absender bestimmt, wie oft er einen Fehler ausloest: Ungebremst schriebe
 * eine einzige Gegenstelle das Protokoll voll. Ohne Inhalt, weil eine Fehlermeldung Teile der
 * Nachricht zitieren kann. Statt des Textes stehen deshalb nur die Art des Fehlers und die Stelle
 * im Code da. Vorlage: goettingen-raid, src/server/sicher.ts.
 */
export class Fehlerprotokoll {
  static readonly MAX = 5;
  static readonly FENSTER_MS = 10_000;
  private seit = -Infinity;
  private zeilen = 0;
  private verschluckt = 0;

  constructor(
    private readonly name: string,
    // eslint-disable-next-line no-console
    private readonly schreiben: (zeile: string) => void = (zeile) => console.warn(zeile),
    private readonly uhr: () => number = () => performance.now(),
  ) {}

  melden(wo: string, fehler: unknown): void {
    const jetzt = this.uhr();
    if (jetzt - this.seit >= Fehlerprotokoll.FENSTER_MS) {
      if (this.verschluckt) this.schreiben(`${this.name}: ${this.verschluckt} weitere Fehler nicht gezeigt`);
      this.seit = jetzt;
      this.zeilen = 0;
      this.verschluckt = 0;
    }
    if (this.zeilen >= Fehlerprotokoll.MAX) {
      this.verschluckt++;
      return;
    }
    this.zeilen++;
    this.schreiben(`${this.name} (${wo}): ${kurz(fehler)}`);
  }
}

/** Kennung (`WS_ERR_INVALID_OPCODE`) oder Fehlerart mit Datei und Zeile, nie der Meldungstext. */
function kurz(fehler: unknown): string {
  if (!(fehler instanceof Error)) return 'unbekannt';
  const { code } = fehler as { code?: unknown };
  if (typeof code === 'string') return code;
  const stelle = /^\s+at .*?([\w.-]+\.[jt]s:\d+):\d+\)?$/m.exec(fehler.stack ?? '')?.[1];
  return stelle ? `${fehler.name} in ${stelle}` : fehler.name;
}
