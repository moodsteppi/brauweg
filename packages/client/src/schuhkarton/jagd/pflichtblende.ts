/**
 * Wann das Haus noch gezeichnet wird, solange das Alien etwas repariert. Es steht dann dunkel hinter der Karte (minispiele/): Man ist ja
 * noch da und hockt vor dem, was kaputt ist. Wo die Menschen sind, schickt der Server so lange nicht mit; das Bild kann also nichts verraten.
 *
 * Nach einem Augenblick bewegt sich dort nichts mehr. Dann bleibt das letzte Bild einfach stehen, und das Gerät hat alle Kraft für das
 * Minispiel. Erst beim Umdrehen geht es weiter.
 */
import type { PflichtStufe } from '@brauweg/schuhkarton-kern/jagd/typen';

/** So lange wird nach dem Hingehen noch gezeichnet (Sekunden): bis die Kamera steht und das Licht dort ist. */
const NOCH = 0.8;

export class Pflichtblende {
  private rest = NOCH;

  /** Die Fläche hat eine neue Größe und ist deshalb leer. Ein Bild muss noch sein. */
  nochmal(): void { this.rest = Math.max(this.rest, 1e-3); }

  /** Je Bild. Gibt zurück, ob das Haus gezeichnet werden muss. */
  bild(dt: number, fort: boolean, stufe: PflichtStufe | null): boolean {
    if (!fort || stufe === 'kommt') { this.rest = NOCH; return true; }
    const da = this.rest > 0;
    this.rest -= dt;
    return da;
  }
}
