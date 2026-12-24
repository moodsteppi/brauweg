/**
 * Muss das Alien weg, darf es von der Arena nichts sehen (Regelwerk 8a). Diese Fläche liegt dann über dem Bild: dunkel beim
 * Gehen, hell wie Papier beim Wiederkommen. Auf ihr läuft das Minispiel; bis es da ist, bleibt sie leer.
 *
 * Sie geht erst auf, wenn dahinter ein frisches Bild gezeichnet ist. Sonst blitzte für einen Augenblick auf, wo die
 * Menschen vor zehn Sekunden standen.
 */
import type { PflichtStufe } from '@brauweg/schuhkarton-kern/jagd/typen';

const ZU = 0.3, AUF = 0.4;

export class Pflichtblende {
  /** Hierhin gehört das Minispiel. Füllt die ganze Fläche. */
  readonly platz: HTMLDivElement;
  /** 0 = offen, 1 = ganz zu. */
  dichte = 0;
  private bilder = 0;
  private erstes = true;
  private gezeigt = '';

  constructor(halter: HTMLElement) {
    this.platz = document.createElement('div');
    this.platz.className = 'sk-pflicht';
    // touch-action, damit Wischen im Minispiel nicht die Seite zieht.
    Object.assign(this.platz.style, { position: 'absolute', inset: '0', zIndex: '4', touchAction: 'none', visibility: 'hidden', transition: 'background-color 1.2s' });
    halter.append(this.platz);
  }

  /** Je Bild. Gibt zurück, ob die Arena gerade gezeichnet werden muss. */
  bild(dt: number, fort: boolean, stufe: PflichtStufe | null): boolean {
    // Wer mitten im Minispiel verbindet, hat noch gar kein Bild, das weich verschwinden könnte.
    if (fort) { this.dichte = this.erstes ? 1 : Math.min(1, this.dichte + dt / ZU); this.bilder = 0; }
    else if (this.dichte > 0 && this.bilder++ > 0) this.dichte = Math.max(0, this.dichte - dt / AUF);
    this.erstes = false;
    const farbe = fort && stufe !== 'kommt' ? '#14121f' : '#efe6d2', offen = this.dichte === 0;
    // `offen` gehört dazu: 0.004 und 0 sind gerundet gleich, und die Blende bliebe durchsichtig über dem Spiel liegen
    // und schluckte jeden Finger.
    const neu = `${this.dichte.toFixed(2)}${farbe}${offen}`;
    if (neu !== this.gezeigt) {
      this.gezeigt = neu;
      Object.assign(this.platz.style, { opacity: this.dichte.toFixed(2), visibility: offen ? 'hidden' : 'visible', backgroundColor: farbe });
    }
    return !fort;
  }

  entsorgen(): void { this.platz.remove(); }
}
