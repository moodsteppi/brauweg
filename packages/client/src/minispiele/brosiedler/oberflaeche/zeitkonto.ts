/**
 * Brosiedler-Oberfläche: bis wann die verstrichene Zeit im Spielstand steckt.
 *
 * Im Vordergrund läuft die Spielschleife und hält den Stand mit der Uhr
 * Schritt; angehalten (Pause, Pausenmenü) verfällt die Zeit mit Absicht. In
 * beiden Fällen ist der Stand „bis jetzt“ abgerechnet. Im Hintergrund steht
 * die Schleife: Lief das Spiel beim Verstecken, endet die Abrechnung dort —
 * die Zeit danach bekommt der Stand erst durch das Nachrechnen.
 *
 * Vorher schrieb jede Sicherung `Date.now()` in die Kopfzeile, auch die
 * Hintergrund-Sicherung alle 30 s und `pagehide`. Wurde die Seite danach
 * beendet, fehlte beim nächsten Laden die Zeit zwischen Verstecken und
 * dieser Sicherung. Und wer im Pausenmenü (oder bei Tempo 0) in den
 * Hintergrund ging, bekam bei der Rückkehr trotzdem Zeit nachgerechnet.
 */
export class Zeitkonto {
  private versteckt = false;
  /** Nur gesetzt, wenn das Spiel beim Verstecken lief: ab hier fehlt dem Stand Zeit. */
  private offenSeit: number | null = null;

  /** Der Zeitpunkt für die Kopfzeile einer Sicherung jetzt. */
  abgerechnetBis(jetzt: number): number {
    return this.offenSeit ?? jetzt;
  }

  /** Die Seite geht in den Hintergrund. `laeuft`: Die Spielzeit lief in diesem Moment (kein Halt, kein Menü). */
  verstecke(jetzt: number, laeuft: boolean): void {
    // `visibilitychange` und `pagehide` kommen oft beide: Das zweite verschiebt den Anfang nicht.
    if (this.versteckt) return;
    this.versteckt = true;
    this.offenSeit = laeuft ? jetzt : null;
  }

  /** Zurück im Vordergrund: Sekunden, die dem Stand fehlen (0, wenn das Spiel stand). Danach gilt alles bis jetzt als abgerechnet. */
  zeige(jetzt: number): number {
    if (!this.versteckt) return 0;
    this.versteckt = false;
    const seit = this.offenSeit;
    this.offenSeit = null;
    return seit === null ? 0 : Math.max(0, (jetzt - seit) / 1000);
  }
}
