/**
 * Brosiedler-Kern: Wald als echte Ressource.
 *
 * Bis zum 29.11.2026 brauchte ein Holzfäller Wald nur beim Bauen und
 * arbeitete danach ewig weiter. Jetzt fällt er für jedes Holz einen Baum in
 * seiner Reichweite, wird bei lichtem Wald langsamer und steht ohne Wald
 * still. Bäume wachsen von selbst nach, aber langsam; schneller geht es mit
 * einem Förster, der in seinem Umkreis pflanzt, oder mit dem Befehl
 * `aufforsten` (Felder in Reichweite eines eigenen Försters, gegen Taler).
 *
 * Jede Änderung geht über `feldGeaendert`, damit die Bühne wachsende und
 * gefällte Bäume über `kartenAenderungen` mitbekommt.
 */

import type { Grund } from './katalog';
import { GEBAEUDE, HUEGEL, WERTE, WIESE } from './katalog';
import { feldGeaendert, imEinfluss, mitte, sicher } from './abgeleitet';
import { imFeld } from './raster';
import { zufall } from './raster';
import type { Gebaeude, Spielstand } from './typen';

/** Darf auf dem Feld ein Baum wachsen? Wiese oder Hügel, frei, keine Straße, noch kein Baum. */
export function baumfaehig(stand: Spielstand, i: number): boolean {
  const k = stand.karte;
  const b = k.boden[i];
  return (b === WIESE || b === HUEGEL) && !k.baum[i] && !k.belegt[i] && !k.strasse[i] && k.insel[i] >= 0;
}

export function pflanze(stand: Spielstand, i: number): void {
  stand.karte.baum[i] = 1;
  feldGeaendert(stand, i);
}

/** Bäume im Kreis um die Mitte eines Gebäudes. */
export function baeumeBei(stand: Spielstand, g: Gebaeude, r: number): number {
  const k = stand.karte;
  const [cx, cy] = mitte(g);
  let zahl = 0;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (!imFeld(k, x, y)) continue;
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > r * r) continue;
      if (k.baum[y * k.breite + x]) zahl += 1;
    }
  }
  return zahl;
}

/** Arbeitstempo eines Holzfällers nach Waldbestand (0–1). */
export function waldfaktor(baeume: number): number {
  return Math.min(1, baeume / WERTE.wald.voll);
}

/** Der Holzfäller fällt den nächsten Baum (bei Gleichstand das kleinere Feld — sonst hinge es an der Suchreihenfolge). */
export function faelle(stand: Spielstand, g: Gebaeude): boolean {
  const k = stand.karte;
  const r = WERTE.waldReichweite;
  const [cx, cy] = mitte(g);
  let best = -1;
  let bestD = Infinity;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (!imFeld(k, x, y)) continue;
      const d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2;
      if (d > r * r) continue;
      const i = y * k.breite + x;
      if (k.baum[i] && d < bestD) {
        best = i;
        bestD = d;
      }
    }
  }
  if (best < 0) return false;
  k.baum[best] = 0;
  feldGeaendert(stand, best);
  return true;
}

/** Ein Takt Wald: Förster pflanzen, und alle paar Sekunden wächst Wald am Waldrand nach. */
export function waldTakt(stand: Spielstand): void {
  const k = stand.karte;
  const a = stand.abgeleitet;
  for (const g of stand.gebaeude) {
    const def = GEBAEUDE[g.art].foerster;
    if (!def || g.stillgelegt || stand.inseln[g.insel].besitzer !== g.besitzer) continue;
    if ((a.anschluss.get(g.id) ?? -1) < 0) continue;
    g.fortschritt += 1;
    if (g.fortschritt < def.takte) continue;
    g.fortschritt = 0;
    // Ein paar Würfe im Umkreis; trifft keiner ein freies Feld, wartet er bis zum nächsten Mal.
    const [cx, cy] = mitte(g);
    for (let versuch = 0; versuch < 12; versuch++) {
      const x = Math.floor(cx + (zufall(stand) * 2 - 1) * def.reichweite);
      const y = Math.floor(cy + (zufall(stand) * 2 - 1) * def.reichweite);
      if (!imFeld(k, x, y) || (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > def.reichweite ** 2) continue;
      const i = y * k.breite + x;
      if (k.insel[i] !== g.insel || !baumfaehig(stand, i)) continue;
      pflanze(stand, i);
      break;
    }
  }
  if (stand.takt % WERTE.wald.nachwuchsAlle !== 0) return;
  const n = k.breite * k.hoehe;
  for (let p = 0; p < WERTE.wald.nachwuchsProben; p++) {
    const i = Math.floor(zufall(stand) * n);
    if (!baumfaehig(stand, i)) continue;
    const x = i % k.breite;
    const y = (i - x) / k.breite;
    let nachbarn = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx || dy) && imFeld(k, x + dx, y + dy) && k.baum[(y + dy) * k.breite + x + dx]) nachbarn += 1;
      }
    }
    if (nachbarn >= WERTE.wald.nachbarn) pflanze(stand, i);
  }
}

/** Befehl `aufforsten`: Bäume auf eigene Felder in Reichweite eines eigenen, angeschlossenen Försters. */
/**
 * Dieselbe Prüfung wie `aufforsten`, ohne Wirkung: welche Felder bepflanzt
 * würden und was es kostet. Für die Vorschau beim Ziehen.
 */
export function pruefeAufforsten(
  stand: Spielstand,
  spieler: number,
  felder: [number, number][],
): { neu: number[]; preis: number; grund: Grund | null } {
  if (!stand.spieler[spieler] || !Array.isArray(felder) || felder.length === 0 || felder.length > 500) return { neu: [], preis: 0, grund: 'ungueltig' };
  // Wie `befehl`: erst die abgeleiteten Netze nachziehen, sonst zählt ein eben gebauter Förster nicht.
  sicher(stand);
  const neu = pflanzfelder(stand, spieler, felder);
  const preis = neu.length * WERTE.wald.pflanzKosten;
  return { neu, preis, grund: !neu.length ? 'kein_foerster' : stand.spieler[spieler].taler < preis ? 'taler' : null };
}

export function aufforsten(
  stand: Spielstand,
  spieler: number,
  felder: [number, number][],
): { ok: true; id: number } | { ok: false; grund: Grund } {
  if (!Array.isArray(felder) || felder.length === 0 || felder.length > 500) return { ok: false, grund: 'ungueltig' };
  const neu = pflanzfelder(stand, spieler, felder);
  if (!neu.length) return { ok: false, grund: 'kein_foerster' };
  const preis = neu.length * WERTE.wald.pflanzKosten;
  if (stand.spieler[spieler].taler < preis) return { ok: false, grund: 'taler' };
  stand.spieler[spieler].taler -= preis;
  for (const i of neu) pflanze(stand, i);
  return { ok: true, id: neu.length };
}

/** Die Felder der Liste, auf die ein eigener, angeschlossener Förster einen Baum setzen darf. */
function pflanzfelder(stand: Spielstand, spieler: number, felder: [number, number][]): number[] {
  const k = stand.karte;
  const foerster = stand.gebaeude.filter(
    (g) => g.art === 'foerster' && g.besitzer === spieler && !g.stillgelegt && (stand.abgeleitet.anschluss.get(g.id) ?? -1) >= 0,
  );
  const neu: number[] = [];
  for (const f of felder) {
    if (!Array.isArray(f) || !Number.isInteger(f[0]) || !Number.isInteger(f[1]) || !imFeld(k, f[0], f[1])) continue;
    const i = f[1] * k.breite + f[0];
    if (neu.includes(i) || !baumfaehig(stand, i) || !imEinfluss(stand, spieler, i)) continue;
    const r = GEBAEUDE.foerster.foerster!.reichweite;
    const nah = foerster.some((g) => {
      const [cx, cy] = mitte(g);
      return g.insel === k.insel[i] && (f[0] + 0.5 - cx) ** 2 + (f[1] + 0.5 - cy) ** 2 <= r * r;
    });
    if (nah) neu.push(i);
  }
  return neu;
}
