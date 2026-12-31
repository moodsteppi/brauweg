/**
 * Kleinkram rund um den Spind, ohne React — damit Profil und Spind ihn
 * teilen, ohne sich gegenseitig zu importieren.
 */

/**
 * Seit dem 05.12.2026 nur noch Skins und Emotes (Robin) — Hüte und Brillen sind raus.
 * `zurufe` (die Gesichter am Tisch) gibt es nur mit den neuen Kisten: Sie sind
 * seitdem Sammelstücke mit Teilen und brauchen einen Ort, an dem man den Stand sieht.
 */
export type Reiter = 'skins' | 'emotes' | 'zurufe';

const GESEHEN = 'brauweg.spind.gesehen';

/**
 * Ob der Spind schon einmal offen war. Treibt das Fähnchen „Neu“ am
 * Skin-Platz des Profils — Robins dezenter Ersatz für einen Shop-Knopf.
 * Ohne Speicher (privates Fenster) gilt „gesehen“: Ein Fähnchen, das nie
 * weggeht, wäre genau die Aufdringlichkeit, die es vermeiden soll.
 */
export function spindGesehen(): boolean {
  try {
    return window.localStorage.getItem(GESEHEN) === '1';
  } catch {
    return true;
  }
}

export function merkeSpindGesehen(): void {
  try {
    window.localStorage.setItem(GESEHEN, '1');
  } catch {
    // Ohne Speicher bleibt es beim Hinweis; mehr ist hier nicht zu tun.
  }
  window.dispatchEvent(new Event('brauweg:spind-gesehen'));
}
