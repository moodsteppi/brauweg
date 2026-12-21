/**
 * Probetag des Dezember-Kalenders (Tom, 10.12.2026): Fuer Aufnahmen stellt
 * man in den Einstellungen ein, welches Tuerchen „heute" ist — je Geraet, und
 * nur gegen Staging. Der Server liest dazu die Kopfzeile `x-kalender-probe`
 * (server/src/kalender.ts) und wertet sie in der Produktion nicht aus.
 *
 * Warum die Herkunft hier hart geprueft wird und nicht `me.stage`: Die
 * Kopfzeile geht an JEDE Anfrage, auch an die erste, bevor `me` da ist. Und
 * der Speicher der App ueberlebt ein Update — bliebe nach einem Staging-Build
 * ein Wert liegen und ginge er an die Produktion, scheiterte dort schon die
 * Vorabfrage (CORS kennt die Kopfzeile erst mit dem naechsten Release), und
 * die App kaeme gar nicht mehr ins Netz.
 */
import { apiBase } from '../laufzeit';
import { setzeKalenderGesehen } from './kalender-gesehen';

const SCHLUESSEL = 'brauweg.kalender.probe';

/** Erster und letzter Tag, den man einstellen kann (die Wand hat 24 Tuerchen). */
export const PROBE_TAGE = 24;

function wirt(): string {
  try {
    return apiBase ? new URL(apiBase).hostname : window.location.hostname;
  } catch {
    return '';
  }
}

/** Nur gegen Staging oder den eigenen Rechner — nie gegen die Produktion. */
export function probeErlaubt(): boolean {
  const name = wirt();
  return name === 'staging.brauweg-spielen.de' || name === 'localhost' || name === '127.0.0.1';
}

/** Der eingestellte Tag, sonst `null` (dann gilt das echte Datum). */
export function probeTag(): number | null {
  if (!probeErlaubt()) return null;
  try {
    const wert = Number(window.localStorage.getItem(SCHLUESSEL));
    return Number.isInteger(wert) && wert >= 1 && wert <= PROBE_TAGE ? wert : null;
  } catch {
    return null;
  }
}

/**
 * Tag setzen (`null`: echtes Datum). Das Tuerchen des Tages gilt danach wieder
 * als ungeoeffnet, damit man das Aufgehen jedes Mal aufnehmen kann.
 */
export function setzeProbeTag(tag: number | null): void {
  try {
    if (tag === null) window.localStorage.removeItem(SCHLUESSEL);
    else window.localStorage.setItem(SCHLUESSEL, String(tag));
  } catch {
    /* ohne Speicher: nichts zu merken */
  }
  if (tag !== null) setzeKalenderGesehen(tag - 1);
}

/** Die Kopfzeile fuer jede Anfrage — leer, wenn nichts eingestellt ist. */
export function probeKopf(): Record<string, string> {
  const tag = probeTag();
  return tag === null ? {} : { 'x-kalender-probe': String(tag) };
}
