/**
 * Das Tanzlied des Churros: die Tonspur aus dem Video, nach dem auch sein Tanz Bild für Bild abgenommen ist (modelle/mensch/tanz.ts). Am Anfang des
 * Tanzes setzt es ein wie dort.
 *
 * ERZEUGT von scripts/fangjagd-tanzlied-bauen.py: Dort steht, wie aus dem Video eine Schleife ohne Naht wird.
 */
export const LIEDDATEI = {
  pfad: '/klang/fangjagd/tanzlied.mp3?v=8d018e69c3', bytes: 187610, rate: 44100,
  /** So viele Werte hat die Schleife. */
  werte: 566535,
  /** So viele springt sie zurück, wo das Video zu Ende ist. */
  sprung: 281321,
  /** So viele von ihr stehen in der Datei noch einmal davor und dahinter. */
  rand: 11025,
} as const;

/** Einmal herum (s): zwei Runden der Musik. Das Video ist etwas kürzer; was am Ende fehlt, steht darin `LIEDSPRUNG` früher schon einmal. */
export const LIED_S = LIEDDATEI.werte / LIEDDATEI.rate;
export const LIEDSPRUNG = LIEDDATEI.sprung / LIEDDATEI.rate;
