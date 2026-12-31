/**
 * Wann das Haus noch gezeichnet wird, solange das Alien etwas repariert. Auf dem Flug zu dem, was kaputt ist, und zurück (anflug.ts) ist es
 * hell zu sehen, dazwischen steht es etwas dunkler hinter dem, woran man arbeitet (werkfeld/): Man ist ja noch da und hockt davor. Wo die Menschen sind, schickt der
 * Server vom ersten Augenblick bis nach dem Umdrehen nicht mit, auch keine Spuren, keine offenen Kästchen und keinen bereiten Streich; weder der
 * Flug noch das stehende Bild kann also etwas verraten.
 *
 * Ist die Kamera da, bewegt sich dort nichts mehr. Dann hält werkfeld/werkbild.ts sein letztes Bild fest, und das Gerät hat alle
 * Kraft für das Minispiel. Erst beim Umdrehen geht es weiter.
 */
import type { PflichtStufe } from '@brauweg/schuhkarton-kern/jagd/typen';

/** So lange wird nach der Ankunft noch gezeichnet (Sekunden): bis auch das Licht dort ist. */
const NOCH = 0.4;

export class Pflichtblende {
  private rest = NOCH;

  /** Die Fläche hat eine neue Größe und ist deshalb leer. Ein Bild muss noch sein. */
  nochmal(): void { this.rest = Math.max(this.rest, 1e-3); }

  /** Je Bild. Gibt zurück, ob das Haus gezeichnet werden muss. `fliegt`: Die Kamera ist noch nicht dort oder noch nicht zurück. */
  bild(dt: number, fort: boolean, stufe: PflichtStufe | null, fliegt = false): boolean {
    if (!fort || fliegt || stufe === 'kommt') { this.rest = NOCH; return true; }
    const da = this.rest > 0;
    this.rest -= dt;
    return da;
  }
}
