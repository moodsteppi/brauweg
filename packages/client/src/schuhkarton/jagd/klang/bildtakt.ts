/**
 * Wann ein Vorfall klingt: im selben Bild, in dem man ihn sieht.
 *
 * Der Server meldet ihn sofort, das Bild zeigt alles Fremde aber `VERSATZ` später, damit es gleiten kann. Klänge er mit der Meldung,
 * schlüge die Faust ein Zehntel früher zu hören als zu sehen ein. Darum wartet er hier, bis das Bild bei seiner Uhrzeit ist.
 *
 * Nicht warten darf, was schon zu sehen ist: der eigene Sprung (den zeigt die Vorhersage, ehe der Server antwortet) und beim Alien alles, was
 * seine eigene Hand tut (die steht auf der neuesten Zeit). Und was gar kein Bild hat, wartet erst recht nicht: Warnung, Signal, Musik.
 */
import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { RITTWAS } from '@brauweg/schuhkarton-kern/jagd/ritt';
import { OHNE_KNOPF } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { EreignisSicht, MenschId, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';
import type { Ereignisart } from './zuordnung';

/**
 * Wen man dabei sieht. `hand`: die Hand des Alien und was sie anfasst · `figur`: einen Menschen · `haus`: etwas, das die Szene nach der Sicht
 * stellt. Was fehlt, hat kein Bild oder zeigt es im selben Augenblick, in dem es gemeldet wird.
 *
 * `griffAnlauf` und `schlagAnlauf` fehlen mit Absicht: Sie warnen, und ein Zehntel Vorwarnung nimmt man niemandem weg.
 */
const WER: Partial<Record<Ereignisart, 'hand' | 'figur' | 'haus'>> = {
  fehlgriff: 'hand', gegriffen: 'hand', imKarton: 'hand', geschleudert: 'hand', schlag: 'hand',
  dingHoch: 'hand', dingHin: 'hand', dingWeg: 'hand', horchen: 'hand', flitzerHoch: 'hand', flitzerWurf: 'hand',
  // Ob gezappelt oder losgelassen: Zu sehen ist, wie jemand fällt. Den eigenen Fall kennt die Vorhersage nicht, solange die Hand führt.
  entwischt: 'haus', geworfen: 'haus', ausgangOffen: 'haus', flitzerKracht: 'haus',
  sprung: 'figur', landung: 'figur', schlupf: 'figur', durchgang: 'figur', einsteigen: 'figur', aussteigen: 'figur', rumms: 'figur', blatt: 'figur', ritt: 'figur',
};
/** Diese Durchgänge und alles, was aus dem Weg auf der Kreatur folgt, beginnt die Vorhersage selbst; den Rest führt der Server. */
const vorhergesagt = (e: EreignisSicht): boolean => (e.art === 'ritt' ? RITTWAS.has(e.was) : e.art !== 'durchgang' || OHNE_KNOPF.has(DURCHGAENGE[e.durchgang]!.art));

export function wartetAufsBild(e: EreignisSicht, { rolle, ich }: { rolle: Rolle; ich: MenschId | null }): boolean {
  const wer = WER[e.art];
  if (wer === undefined) return false;
  if (wer === 'hand') return rolle === 'mensch';
  return !(wer === 'figur' && 'mensch' in e && e.mensch === ich && vorhergesagt(e));
}

/** So weit (s) darf das Bild hinterherhinken. Danach klingt der Vorfall auch ohne: Das Fenster ist verdeckt, oder die Szene steht. */
export const SPAETESTENS = 0.5;

/** Hält Vorfälle zurück, bis das Bild so weit ist. Die Reihenfolge bleibt. */
export class Bildtakt<V> {
  private wartet: { um: number; was: V }[] = [];
  constructor(private readonly spiele: (was: V) => void) {}

  nimm(um: number, was: V): void { this.wartet.push({ um, was }); }
  /** Das Bild zeigt jetzt diese Uhrzeit. */
  bild(zeit: number): void {
    if (!this.wartet.some((w) => w.um <= zeit)) return;
    const jetzt = this.wartet.filter((w) => w.um <= zeit);
    this.wartet = this.wartet.filter((w) => w.um > zeit);
    for (const w of jetzt) this.spiele(w.was);
  }
  /** `zeit`: die neueste Uhrzeit vom Server. */
  spaetestens(zeit: number): void { this.bild(zeit - SPAETESTENS); }
  leeren(): void { this.wartet.length = 0; }
  get offen(): number { return this.wartet.length; }
}
