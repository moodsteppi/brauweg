/**
 * DIE EINE STELLE, an der die 3D-Bühne den Spielzustand liest.
 *
 * Die Bühne rechnet keine Regel nach — aber sie muss wissen, wo der Ball
 * ist, was er hält, welche Kiste da ist und was an diesem Loch anders ist.
 * All das steht im `Partiezustand`, und der Kern gibt dafür Lesehilfen
 * (docs/GOLF-NEU-UMSETZUNG.md, Abschnitt 6: `ballHoehe` und `imFlug` in
 * physik.ts, `inDerHand`, `scharf`, `istEingefroren`, `kisteDa` in
 * faehigkeit.ts).
 *
 * Die Bühne benutzt diese Hilfen nur über die Funktionen hier. Zwei Gründe:
 *  - Sie zeigt ZWEI Welten mit denselben Bauteilen — die neuen Bahnen mit
 *    festen Kisten und einer Fähigkeit in der Hand, und die alten mit
 *    gewürfelten Feldern und `halt`. Wo das eine oder das andere gilt,
 *    entscheidet sich hier und nicht in jedem Bauteil.
 *  - Ändert sich im Kern ein Name, ändert sich genau hier etwas.
 *
 * Reine Funktionen ohne three und ohne DOM; nichts hier legt je Bild etwas an.
 */

import { hatKisten, inDerHand, istEingefroren, kisteDa as kisteLiegt, scharf as scharfGeschaltet } from '../faehigkeit';
import { bodenhoehe } from '../hoehe';
import type { Karte, ZoneDrehkreuz } from '../karte';
import type { Rouletteart } from '../modifikator';
import { type Ball, type Partiezustand, ballHoehe as hoeheVon, ballRadius, imFlug as fliegt, physikwerte } from '../physik';
import { feldWeg, felderVon } from '../powerup';
import { BOMBE_R, KLEBE_R, zielstelle } from '../stoerschlag';

/* --------------------------------------------------------------------------
 * Ball
 * ----------------------------------------------------------------------- */

/** Bodenhöhe der Bahn an einem Ort. */
export function bodenAn(karte: Pick<Karte, 'hoehen'>, x: number, y: number): number {
  return bodenhoehe(karte.hoehen, x, y);
}

/** Höhe der Ballunterseite über Bahnnull: `ball.z`, wo die Bahn Höhe führt, sonst die Bodenhöhe. */
export function ballHoehe(b: Ball, karte: Pick<Karte, 'hoehen'>): number {
  return hoeheVon(b, karte);
}

/** Ist der Ball in der Luft — nach einer Stufe, über einer Schanze oder im Sprung eines Sprungfelds? */
export function imFlug(b: Ball): boolean {
  return fliegt(b);
}

/** Höchster Punkt des Bogens, den die Bühne über einem Sprungfeld zeigt. */
export const HUEPFER_HOCH = 1.7;

/**
 * Der Bogen über einem Sprungfeld, als Höhe über dem Boden — NUR für flache
 * Bahnen.
 *
 * Das Sprungfeld zählt dort nur Takte (`flugTakte`) und kennt keine Höhe;
 * die Draufsicht malte den Ball in der Zeit größer. In der 3D-Bühne fliegt
 * er einen Bogen. An Bahnen mit Höhe zeigt `ball.z` den Bogen schon selbst,
 * und die Bühne legt nichts dazu (sie ruft das hier nur, wenn die Höhe der
 * Quelle am Boden klebt). Reines Bild — wo der Ball ist und wann er landet,
 * sagt allein die Physik. 0, wenn der Ball nicht springt.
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

/**
 * Was der Ball bei sich trägt (Kennung der Fähigkeit), sonst `null`: an
 * einer Bahn mit Kisten die Fähigkeit in der HAND, an den alten Bahnen das
 * Power-up in `halt`. Die Bühne zeigt daran den Schild als Blase.
 */
export function haelt(b: Ball): string | null {
  if (b.hand !== undefined) return inDerHand(b);
  return b.halt ?? null;
}

/** Was im laufenden Schlag wirkt (`turbo`, `magnet`, `geist`), sonst `null`. */
export function wirkung(b: Ball): string | null {
  return b.wirkung ?? null;
}

/**
 * Was für den NÄCHSTEN Schlag scharf geschaltet ist (Turbo, Magnet, Geist),
 * sonst `null`. Das gibt es nur an Bahnen mit Kisten; an den alten wirkt,
 * was der Ball hält, von selbst mit dem nächsten Schlag.
 */
export function scharf(b: Ball): string | null {
  return scharfGeschaltet(b);
}

/** Steckt der Ball im Eisblock (sein nächster Schlag zählt, bewegt ihn aber nicht)? */
export function eingefroren(b: Ball): boolean {
  return istEingefroren(b);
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
  if (hatKisten(karte)) return karte.kisten?.length ?? 0;
  return felderVon(z.aktuell.mod).length;
}

/** Ort der Kiste `i`. Schreibt in `ziel` und gibt es zurück. */
export function kistenort(z: Partiezustand, karte: Pick<Karte, 'kisten'>, i: number, ziel: [number, number]): [number, number] {
  if (hatKisten(karte)) {
    const k = karte.kisten?.[i];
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
 * nach einer festen Zahl Takte wieder (`kisteDa` in faehigkeit.ts). Im
 * klassischen Modus liegen an einer Bahn mit Kisten keine da.
 */
export function kisteDa(z: Partiezustand, karte: Pick<Karte, 'kisten'>, i: number): boolean {
  if (hatKisten(karte)) return kisteLiegt(z, i);
  return !feldWeg(z.aktuell.felderWeg, i);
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
  const bombe = z.aktuell.bombe;
  if (bombe === undefined || bombe === null) return false;
  ziel[0] = bombe.x;
  ziel[1] = bombe.y;
  return true;
}

/** Wohin eine gezielte Fähigkeit gerade zielt: Mitte, Umkreis und Art (für Farbe und Zeichen). */
export interface Zielkreis {
  x: number;
  y: number;
  r: number;
  art: 'bombe' | 'klebefeld';
}

/**
 * Der Kreis, den eine gezielte Fähigkeit beim Loslassen träfe — gezeigt
 * STATT der Schlagvorschau, solange man sie zielt (`Zielwissen.zieltFaehigkeit`).
 * Vorher stand dort die Bahn eines Schlags, den es gar nicht geben würde.
 *
 * Ort und Umkreis kommen aus dem Kern: `zielstelle` ist dieselbe Funktion,
 * mit der der Einsatz die Bombe ablegt (faehigkeit.ts und, an alten Bahnen,
 * stoerschlag.ts), `BOMBE_R`/`KLEBE_R` derselbe Umkreis, mit dem sie wirkt.
 * Nachgerechnet wird nichts. Gerechnet wird vom Ball im Kern, nicht vom
 * überblendeten Bild — der Einsatz tut es auch.
 *
 * Schreibt in `ziel`; `false` für eine Fähigkeit ohne Zielort (oder ohne
 * Ball), dann zeigt die Bühne nichts. `zielstelle` legt dabei ein kleines
 * Objekt an — nur solange gezielt wird, das ist hinnehmbar.
 */
export function zielkreis(
  z: Partiezustand,
  karte: Pick<Karte, 'breite' | 'hoehe'>,
  sitz: number,
  art: string | null | undefined,
  winkel: number,
  kraft: number,
  ziel: Zielkreis,
): boolean {
  if (art !== 'bombe' && art !== 'klebefeld') return false;
  const b = z.baelle[sitz];
  if (b === undefined) return false;
  const ort = zielstelle(b, karte, Math.cos(winkel), Math.sin(winkel), kraft);
  ziel.x = ort.x;
  ziel.y = ort.y;
  ziel.r = art === 'bombe' ? BOMBE_R : KLEBE_R;
  ziel.art = art;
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

/**
 * Wem man zuschaut (Robin, 29.11.2026: „nach dem Einlochen zusehen").
 *
 * Niemandem, solange der eigene Ball noch spielt. Ist er eingelocht (oder
 * nicht mehr dabei), folgt die Kamera einem Ball, der noch spielt: dem
 * gewünschten, wenn er das noch tut, sonst dem nächsten Sitz nach dem
 * eigenen. `null`, wenn alle fertig sind — dann bleibt der Blick am Loch.
 *
 * Eine Funktion für Bühne (je Bild, aus dem Kern) und Partie (Anzeige mit
 * Namen und Wechselknöpfen): Zwei Fassungen zeigten sonst verschiedene Bälle.
 */
export function zuschauSitz(
  dabei: readonly boolean[],
  eingelocht: readonly boolean[],
  sitz: number,
  wunsch: number | null | undefined,
): number | null {
  const eigenFertig = !(dabei[sitz] ?? false) || (eingelocht[sitz] ?? false);
  if (!eigenFertig) return null;
  const spielt = (s: number): boolean => s !== sitz && (dabei[s] ?? false) && !(eingelocht[s] ?? false);
  if (wunsch !== null && wunsch !== undefined && spielt(wunsch)) return wunsch;
  const n = dabei.length;
  for (let i = 1; i <= n; i += 1) {
    const s = (sitz + i) % n;
    if (spielt(s)) return s;
  }
  return null;
}

/** Der nächste (`schritt` 1) oder vorige (−1) Ball, dem man zuschauen kann; `null`, wenn keiner. */
export function naechsterZuschauSitz(
  dabei: readonly boolean[],
  eingelocht: readonly boolean[],
  sitz: number,
  jetzt: number,
  schritt: 1 | -1,
): number | null {
  const n = dabei.length;
  for (let i = 1; i <= n; i += 1) {
    const s = (((jetzt + i * schritt) % n) + n) % n;
    if (s !== sitz && (dabei[s] ?? false) && !(eingelocht[s] ?? false)) return s;
  }
  return null;
}

/** Wie viele Bälle außer dem eigenen noch spielen — ab zwei lohnt ein Wechselknopf. */
export function zuschaubare(dabei: readonly boolean[], eingelocht: readonly boolean[], sitz: number): number {
  let n = 0;
  for (let s = 0; s < dabei.length; s += 1) if (s !== sitz && dabei[s] && !eingelocht[s]) n += 1;
  return n;
}
