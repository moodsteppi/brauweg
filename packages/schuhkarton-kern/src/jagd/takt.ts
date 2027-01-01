/**
 * Das klassische Spiel im Takt: Am Ende jedes Takts ist ein Augenblick, in dem ein Druck sitzt. Die Takte sind verschieden lang und manchmal viel kürzer angekündigt,
 * sonst drückte man blind mit.
 *
 * Wie lang sie sind, folgt allein aus dem Keim: Das Gerät rechnet dieselbe Folge wie der Server und fragt nicht nach. Die Zahlen haben überall dieselbe Form (SEIL in
 * werte.ts); beim Zappeln in der Hand (TRAGEN) sieht und fühlt es sich darum genauso an.
 */
import { startwertFuer, zufallAus } from '../zufall.js';

const EPS = 1e-6;

interface Spanne { von: number; bis: number }
export interface Taktwerte {
  takt: {
    sonst: Spanne;
    /** So oft (Anteil) kommt einer, der viel kürzer angekündigt ist; nie zwei davon hintereinander. */
    schnell: Spanne & { anteil: number };
    /** Mindestens so verschieden (s) sind zwei hintereinander: Sonst klänge es wie derselbe. */
    abstand: number;
  };
  /** Dieser Anteil am Ende sitzt, und so früh (Anteil von vorn) zählt ein Druck noch gar nicht: Er war für den letzten gemeint. */
  fenster: number;
  zuSpaet: number;
}

/** Auf Tausendstel, damit nichts aufläuft, was über die Leitung anders ankäme. */
const tausendstel = (lang: number): number => Math.round(lang * 1000) / 1000;
/** Liefert mit jedem Aufruf die Länge des nächsten Takts. Der erste ist nie ein schneller: Wer eben erst anfängt, muss begreifen, was los ist. */
export function taktlaengen(keim: number, name: string, { takt: { sonst, schnell, abstand } }: Taktwerte, rund = tausendstel): () => number {
  const zufall = zufallAus(startwertFuer(keim, name));
  let davor: number | null = null;
  return () => {
    const { von, bis } = davor !== null && davor > schnell.bis && zufall() < schnell.anteil ? schnell : sonst;
    let lang = 0;
    do lang = von + (bis - von) * zufall(); while (davor !== null && Math.abs(lang - davor) < abstand);
    return (davor = rund(lang));
  };
}
/** Der `nr`-te Takt, ab 0. */
export function taktlaenge(keim: number, name: string, werte: Taktwerte, nr: number): number {
  const naechste = taktlaengen(keim, name, werte);
  let lang = naechste();
  for (let i = 0; i < nr; i++) lang = naechste();
  return lang;
}

/** Was ein Druck täte, wenn vom Takt `lang` schon `im` Sekunden um sind. */
export const taktdruck = (im: number, lang: number, { fenster, zuSpaet }: Taktwerte): 'sitzt' | 'daneben' | 'nichts' =>
  im >= lang * (1 - fenster) - EPS ? 'sitzt' : im < lang * zuSpaet - EPS ? 'nichts' : 'daneben';
