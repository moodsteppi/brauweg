/**
 * Brosiedler-Kern: Hilfen für die Tests (kein Teil der Schnittstelle).
 *
 * Gebaut wird über dieselben Befehle wie im Spiel; nur die Platzsuche leiht
 * sich die des Bots, damit die Tests nicht an handgezählten Koordinaten
 * einer bestimmten Saat hängen.
 */

import type { GebaeudeId } from './katalog';
import { WASSER } from './katalog';
import { befehl } from './befehle';
import { findeBauplatz } from './bots';
import { mitte } from './abgeleitet';
import { pruefeBauen } from './bauen';
import type { Spielstand } from './typen';

/** Baut `art` samt Zufahrt nahe am Kontor; gibt die Gebäude-Id zurück oder wirft. */
export function baueMitStrasse(stand: Spielstand, sp: number, art: GebaeudeId, insel = stand.spieler[sp].heimat): number {
  const kontor = stand.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === sp && g.insel === insel)!;
  const [kx, ky] = mitte(kontor);
  const platz = findeBauplatz(stand, sp, art, insel, (x, y, n, neu) => neu * 2 + Math.hypot(x + n / 2 - kx, y + n / 2 - ky));
  if (!platz) throw new Error(`kein Platz für ${art}`);
  if (platz.pfad.length) {
    const r = befehl(stand, sp, { art: 'strasse', felder: platz.pfad });
    if (!r.ok) throw new Error(`Straße für ${art}: ${r.grund}`);
  }
  const r = befehl(stand, sp, { art: 'bauen', gebaeude: art, x: platz.x, y: platz.y });
  if (!r.ok) throw new Error(`Bau ${art}: ${r.grund}`);
  return r.id!;
}

/** Erster Platz auf einer Insel, an dem `art` die Lageprüfung (ohne Kosten) besteht. */
export function erstbesterPlatz(stand: Spielstand, sp: number, art: GebaeudeId, insel: number): [number, number] | null {
  const i = stand.inseln[insel];
  for (let y = i.y0; y <= i.y1; y++) for (let x = i.x0; x <= i.x1; x++) if (pruefeBauen(stand, sp, art, x, y, false).ok) return [x, y];
  return null;
}

/** Die nächste freie Insel zur Heimat und ein Kontorplatz darauf. */
export function kontorplatzAufFreierInsel(stand: Spielstand, sp: number): { insel: number; x: number; y: number } {
  const heimat = stand.inseln[stand.spieler[sp].heimat];
  const frei = stand.inseln
    .filter((i) => i.besitzer < 0)
    .sort((a, b) => Math.hypot(a.mitteX - heimat.mitteX, a.mitteY - heimat.mitteY) - Math.hypot(b.mitteX - heimat.mitteX, b.mitteY - heimat.mitteY));
  for (const insel of frei) {
    const p = erstbesterPlatz(stand, sp, 'kontor', insel.id);
    if (p) return { insel: insel.id, x: p[0], y: p[1] };
  }
  throw new Error('keine freie Insel mit Kontorplatz');
}

/** Ein Feld mit `boden` auf einer Insel, das sonst frei ist. */
export function feldMitBoden(stand: Spielstand, insel: number, boden: number): [number, number] | null {
  const k = stand.karte;
  const i = stand.inseln[insel];
  for (let y = i.y0; y <= i.y1; y++) {
    for (let x = i.x0; x <= i.x1; x++) {
      const f = y * k.breite + x;
      if (k.insel[f] === insel && k.boden[f] === boden && !k.belegt[f]) return [x, y];
    }
  }
  return null;
}

export function istWasser(stand: Spielstand, x: number, y: number): boolean {
  return stand.karte.boden[y * stand.karte.breite + x] === WASSER;
}
