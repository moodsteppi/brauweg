/**
 * Welches Tuerchen auf diesem Geraet schon aufgemacht wurde. Nur Schmuck:
 * Freigeschaltet ist das Spiel vom Server, ob man die Tuer angetippt hat
 * oder nicht. Darum genuegt der Speicher des Browsers — fehlt er (privates
 * Fenster), geht die Tuer eben jedes Mal neu auf.
 */
const SCHLUESSEL = 'brauweg.kalender.gesehen';

export function kalenderGesehen(): number {
  try {
    const wert = Number(window.localStorage.getItem(SCHLUESSEL));
    return Number.isFinite(wert) ? wert : 0;
  } catch {
    return 0;
  }
}

export function merkeKalenderGesehen(tag: number): void {
  try {
    if (tag > kalenderGesehen()) window.localStorage.setItem(SCHLUESSEL, String(tag));
  } catch {
    /* ohne Speicher: nichts zu merken */
  }
}

/** Fuer den Probetag (kalender-probe.ts): fest setzen, auch zurueck. */
export function setzeKalenderGesehen(tag: number): void {
  try {
    window.localStorage.setItem(SCHLUESSEL, String(Math.max(0, tag)));
  } catch {
    /* ohne Speicher: nichts zu merken */
  }
}
