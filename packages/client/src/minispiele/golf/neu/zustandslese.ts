/**
 * DIE EINE STELLE, an der die 3D-Bühne den Spielzustand liest.
 *
 * Die Bühne rechnet keine Regel nach — aber sie muss wissen, wo der Ball
 * ist, was er hält, welche Kiste da ist und was an diesem Loch anders ist.
 * All das steht im `Partiezustand`, und der wächst gerade (Paket A,
 * docs/GOLF-NEU-UMSETZUNG.md, „Schnittstelle für Bühne und Oberfläche"): Der
 * Ball bekommt eine Höhe, es kommen Kisten und neue Fähigkeiten.
 *
 * Damit die Bühne mit dem HEUTIGEN Zustand läuft und die neuen Felder nutzt,
 * sobald sie da sind, liest sie nur über diese Funktionen. Ändert sich ein
 * Feldname, ändert sich genau hier etwas. Felder, die es im Typ noch nicht
 * gibt, werden als „vielleicht vorhanden" gelesen (`lose`), nie
 * vorausgesetzt.
 *
 * Reine Funktionen ohne three und ohne DOM; nichts hier legt je Bild etwas an.
 */

import { bodenhoehe } from '../hoehe';
import type { Karte, ZoneDrehkreuz } from '../karte';
import type { Rouletteart } from '../modifikator';
import { type Ball, type Partiezustand, ballRadius, physikwerte } from '../physik';
import { feldWeg, felderVon } from '../powerup';

/** Ein Objekt, dessen Felder man erst nachsehen muss. */
type Lose = Record<string, unknown>;

function lose(o: unknown): Lose {
  return (o ?? {}) as Lose;
}

function zahlAus(o: unknown, ...namen: string[]): number | undefined {
  const l = lose(o);
  for (const name of namen) {
    const wert = l[name];
    if (typeof wert === 'number' && Number.isFinite(wert)) return wert;
  }
  return undefined;
}

function textAus(o: unknown, ...namen: string[]): string | null {
  const l = lose(o);
  for (const name of namen) {
    const wert = l[name];
    if (typeof wert === 'string' && wert !== '') return wert;
  }
  return null;
}

/* --------------------------------------------------------------------------
 * Ball
 * ----------------------------------------------------------------------- */

/** Bodenhöhe der Bahn an einem Ort. */
export function bodenAn(karte: Pick<Karte, 'hoehen'>, x: number, y: number): number {
  return bodenhoehe(karte.hoehen, x, y);
}

/**
 * Höhe der Ballunterseite über Bahnnull: `ball.z`, sobald die Physik sie
 * führt, sonst die Bodenhöhe unter dem Ball.
 */
export function ballHoehe(b: Ball, karte: Pick<Karte, 'hoehen'>): number {
  return zahlAus(b, 'z') ?? bodenhoehe(karte.hoehen, b.x, b.y);
}

/** Ist der Ball in der Luft — über dem Boden oder im Sprung eines Sprungfelds? */
export function imFlug(b: Ball, karte: Pick<Karte, 'hoehen'>): boolean {
  if (b.flugTakte > 0) return true;
  const z = zahlAus(b, 'z');
  return z !== undefined && z - bodenhoehe(karte.hoehen, b.x, b.y) > 0.04;
}

/** Höchster Punkt des Bogens, den die Bühne über einem Sprungfeld zeigt. */
export const HUEPFER_HOCH = 1.7;

/**
 * Der Bogen über einem Sprungfeld, als Höhe über dem Boden.
 *
 * Das alte Sprungfeld zählt nur Takte (`flugTakte`) und kennt keine Höhe;
 * die Draufsicht malte den Ball in der Zeit größer. In der 3D-Bühne fliegt
 * er einen Bogen. Reines Bild — wo der Ball ist und wann er landet, sagt
 * weiter allein die Physik. 0, wenn der Ball nicht springt.
 */
export function huepfer(z: Partiezustand, b: Ball, karte: Karte, anteil: number): number {
  if (!(b.flugTakte > 0)) return 0;
  const ganz = physikwerte(z.aktuell.mod, karte).flugTakte;
  if (!(ganz > 0)) return 0;
  // `flugTakte` zählt herunter; `anteil` ist der Bruchteil des laufenden Takts.
  const f = Math.min(1, Math.max(0, 1 - (b.flugTakte - anteil) / ganz));
  return 4 * HUEPFER_HOCH * f * (1 - f);
}

/** Radius der Bälle an diesem Loch (Riesen- und Miniball). */
export function ballMass(z: Partiezustand, karte: Karte): number {
  return ballRadius(z, karte);
}

/** Was der Ball hält (Kennung der Fähigkeit), sonst `null`. */
export function haelt(b: Ball): string | null {
  return textAus(b, 'halt', 'faehigkeit');
}

/** Was im laufenden Schlag wirkt (`turbo`, `magnet`, `geist`), sonst `null`. */
export function wirkung(b: Ball): string | null {
  return textAus(b, 'wirkung');
}

/**
 * Was für den NÄCHSTEN Schlag scharf geschaltet ist, sonst `null`. Heute
 * gibt es das nicht als eigenes Feld (was der Ball hält, wirkt von selbst
 * mit dem nächsten Schlag); mit den neuen Fähigkeiten schaltet der Spieler
 * scharf.
 */
export function scharf(b: Ball): string | null {
  return textAus(b, 'scharf', 'bereit');
}

/** Sitzt der Ball in einem Eisblock (er setzt einmal aus)? */
export function eingefroren(b: Ball): boolean {
  const l = lose(b);
  for (const name of ['eingefroren', 'gefroren', 'eisblock', 'frost', 'frostTakte']) {
    const wert = l[name];
    if (wert === true) return true;
    if (typeof wert === 'number' && wert > 0) return true;
  }
  return false;
}

/* --------------------------------------------------------------------------
 * Kisten
 * ----------------------------------------------------------------------- */

/**
 * Wie viele Kisten die Bühne für dieses Loch zeigt: die festen Kisten der
 * Bahn, sonst die gewürfelten Felder des alten Fun-Modus (sie sind dasselbe
 * in Rund und werden gleich gezeigt).
 */
export function kistenzahl(z: Partiezustand, karte: Pick<Karte, 'kisten'>): number {
  if (karte.kisten !== undefined && karte.kisten.length > 0) return karte.kisten.length;
  return felderVon(z.aktuell.mod).length;
}

/** Ort der Kiste `i`. Schreibt in `ziel` und gibt es zurück. */
export function kistenort(z: Partiezustand, karte: Pick<Karte, 'kisten'>, i: number, ziel: [number, number]): [number, number] {
  if (karte.kisten !== undefined && karte.kisten.length > 0) {
    const k = karte.kisten[i];
    ziel[0] = k?.[0] ?? 0;
    ziel[1] = k?.[1] ?? 0;
    return ziel;
  }
  const feld = felderVon(z.aktuell.mod)[i];
  ziel[0] = feld?.x ?? 0;
  ziel[1] = feld?.y ?? 0;
  return ziel;
}

/**
 * Liegt Kiste `i` gerade da? Eingesammelt ist sie für alle weg und kommt
 * nach einer festen Zahl Takte wieder.
 *
 * Gelesen wird, was die Physik dafür führt: eine Bitmaske der fehlenden
 * Kisten (`kistenWeg`, wie `felderWeg`) oder je Kiste der Takt, ab dem sie
 * wieder da ist (`kistenBis`/`kistenDa`). Führt sie nichts davon, liegen
 * alle Kisten da.
 */
export function kisteDa(z: Partiezustand, karte: Pick<Karte, 'kisten'>, i: number): boolean {
  const eigene = karte.kisten !== undefined && karte.kisten.length > 0;
  if (!eigene) return !feldWeg(z.aktuell.felderWeg, i);
  for (const quelle of [z.aktuell, z]) {
    const l = lose(quelle);
    const maske = l.kistenWeg;
    if (typeof maske === 'number') return (maske & (1 << i)) === 0;
    for (const name of ['kistenBis', 'kistenDa', 'kistenZurueck', 'kisteWiederTakt']) {
      const liste = l[name];
      if (Array.isArray(liste)) {
        const ab = liste[i] as unknown;
        if (typeof ab === 'boolean') return ab;
        return typeof ab === 'number' ? z.takt >= ab : true;
      }
    }
    if (Array.isArray(maske)) return maske[i] !== true;
  }
  return true;
}

/* --------------------------------------------------------------------------
 * Loch-Effekte
 * ----------------------------------------------------------------------- */

/** Der Loch-Effekt des Fun-Modus, sonst `null`. */
export function lochEffekt(z: Partiezustand): Rouletteart | null {
  return z.aktuell.mod.roulette;
}

/** Wind an diesem Loch (Bahnwind oder Roulette). Schreibt Richtung und Stärke in `ziel`; Stärke 0 heißt kein Wind. */
export function windAn(z: Partiezustand, karte: Pick<Karte, 'wind'>, ziel: [number, number, number]): [number, number, number] {
  const p = physikwerte(z.aktuell.mod, karte);
  ziel[0] = p.windRx;
  ziel[1] = p.windRy;
  ziel[2] = p.windStaerke;
  return ziel;
}

/** Eine abgelegte Bombe, die gleich zündet. Schreibt den Ort in `ziel`; `false`, wenn keine liegt. */
export function bombeAn(z: Partiezustand, ziel: [number, number]): boolean {
  const bombe = lose(z.aktuell).bombe;
  const x = zahlAus(bombe, 'x');
  const y = zahlAus(bombe, 'y');
  if (x === undefined || y === undefined) return false;
  ziel[0] = x;
  ziel[1] = y;
  return true;
}

/* --------------------------------------------------------------------------
 * Drehkreuz
 * ----------------------------------------------------------------------- */

/**
 * Winkel eines Drehkreuzes in Grad — aus dem TAKT, wie in der Physik
 * (`drehkreuzTeile`: `phase + gradJeTakt · takt`) und in der Draufsicht
 * (`zeichneBewegteZonen`). Der Balken ist echte Physik, kein Zierrat: Ein
 * Bild, das ihn woanders zeigt, als er steht, lässt jeden Abpraller falsch
 * aussehen.
 *
 * `z.takt` ist der Takt, der als NÄCHSTES gerechnet wird; der zuletzt
 * gerechnete Takt hatte also `takt − 1`, und `anteil` (0 bis 1) führt das
 * Bild weich zum nächsten.
 */
export function drehkreuzGrad(z: Partiezustand, zone: ZoneDrehkreuz, anteil: number): number {
  return zone.phase + zone.gradJeTakt * (z.takt - 1 + anteil);
}
