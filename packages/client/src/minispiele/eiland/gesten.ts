/**
 * Die Gesten auf der Eiland-Karte — reine Rechnung, ohne DOM und ohne React.
 *
 * Hier steht, was der Bildschirm an Bedienung dazuerfindet: welches Feld ein
 * Tipp meint und wie ein Wischen ueber die Karte laeuft. Ausgelagert, weil
 * genau das die Stellen sind, die niemand abfaengt, wenn sie falsch sind: Ein
 * Tipp, der das Nachbarfeld trifft, kommt nie beim Server an — er kommt beim
 * Spieler an, als „das Spiel spinnt".
 *
 * Eine Regel steht hier seit dem 06.12.2026 NICHT mehr. Bis dahin rechnete
 * `waehlbarMit` den Rand der eigenen Auswahl dazu (ein Vorstoss ueber mehrere
 * Felder in einer Runde), und `haengtZusammen` liess beim Abwaehlen fallen,
 * was in der Luft hing. Im Gebote-Modell wird nur am Rand von RUNDENBEGINN
 * geboten; die Ziele kommen fertig aus der Sicht (`waehlbar`, `angreifbar`,
 * `verstaerkbar`, siehe zettel.ts) und wachsen mit dem Zettel nicht mit.
 *
 * Alle Lagen sind RASTERKOORDINATEN: 1 = eine Feldbreite, Ursprung oben
 * links der Karte. Zellen sind ANZEIGEINDIZES (Zeile mal Spalten plus Spalte,
 * so wie gezeichnet); ein `platzVon` uebersetzt sie in Plaetze des Moduls,
 * weil die Karte fuer Sitz 1 gedreht ist (siehe Karte in Eiland.tsx).
 */

/** Der Ausschnitt der Karte, den die Gesten brauchen. */
export interface Gestenkarte {
  readonly spalten: number;
  readonly zeilen: number;
}

/** Eine Lage auf dem Raster. */
export interface Punkt {
  readonly u: number;
  readonly v: number;
}

/**
 * Was ein Wischen tut. Steht beim ersten Feld fest und gilt bis zum
 * Loslassen: Wer mit einem Tipp beginnt, der eine Kachel legt, legt auf jedes
 * ueberstrichene freie Ziel eine; wer mit einem beginnt, der ein Feld
 * abraeumt, raeumt jedes ueberstrichene ab. So wechselt die Geste unterwegs
 * nicht die Richtung.
 */
export type Modus = 'nehmen' | 'lassen';

/**
 * Was ein Feld bei der Trefferentscheidung wiegt — die „virtuelle Tastatur".
 *
 * Ein Tipp trifft nicht das Feld, unter dem der Finger liegt, sondern das
 * Feld, das er am wahrscheinlichsten MEINT. Jeder Kandidat (das getippte Feld
 * und seine vier Nachbarn) bekommt seinen Abstand zum Finger durch sein
 * Gewicht geteilt, das kleinste Mass gewinnt. Ein Ziel, auf das man jetzt
 * etwas legen (oder, bei vollem Zettel, von dem man abraeumen) kann, wiegt 1;
 * ein totes Feld (Wasser, Berg, Stufe 2, weit weg) 0,4 — ein Ziel reicht
 * damit ein gutes Stueck in ein totes Feld hinein, und niemand trifft beim
 * Ausbreiten aus Versehen den See daneben.
 */
export const GEWICHT_ZIEL = 1;
export const GEWICHT_TOT = 0.4;

/** Anzeigeindex der Zelle unter dem Punkt, null ausserhalb der Karte. */
export function zelleVon(karte: Gestenkarte, p: Punkt): number | null {
  const x = Math.floor(p.u);
  const y = Math.floor(p.v);
  if (x < 0 || y < 0 || x >= karte.spalten || y >= karte.zeilen) return null;
  return y * karte.spalten + x;
}

/**
 * Welche Zelle ein Tipp meint (siehe GEWICHT_*). Liefert einen Anzeigeindex.
 *
 * `zelle` ist die Zelle unter dem Finger; `platzVon` uebersetzt Anzeigeindizes
 * in Plaetze, weil Ziele und Zettel in Plaetzen gefuehrt werden. `voll` heisst:
 * keine Kachel mehr in der Hand — dann ist nur noch ein belegtes Feld ein
 * sinnvolles Ziel (ein Tipp raeumt es ab, siehe `tippe` in zettel.ts).
 */
export function treffer(
  karte: Gestenkarte,
  ziele: ReadonlySet<number>,
  belegt: ReadonlySet<number>,
  voll: boolean,
  platzVon: (zelle: number) => number,
  p: Punkt,
  zelle: number,
): number {
  const x = zelle % karte.spalten;
  const y = Math.floor(zelle / karte.spalten);
  let bester = zelle;
  let bestesMass = Infinity;
  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const kx = x + dx;
    const ky = y + dy;
    if (kx < 0 || ky < 0 || kx >= karte.spalten || ky >= karte.zeilen) continue;
    const kandidat = ky * karte.spalten + kx;
    const platz = platzVon(kandidat);
    const lebt = voll ? belegt.has(platz) : ziele.has(platz);
    const mass = Math.hypot(kx + 0.5 - p.u, ky + 0.5 - p.v) / (lebt ? GEWICHT_ZIEL : GEWICHT_TOT);
    if (mass < bestesMass) {
      bestesMass = mass;
      bester = kandidat;
    }
  }
  return bester;
}

/**
 * Von Zelle zu Zelle in orthogonalen Schritten laufen und `schritt` fuer
 * jede betretene Zelle rufen (die Startzelle nicht, die Zielzelle ja).
 *
 * Ein Finger kommt selten schraeg ueber eine Ecke — die Ereignisse kommen
 * dicht genug, dass er erst die eine, dann die andere Kante ueberschreitet.
 * Aber bei einem schnellen Wisch kann ein Ereignis zwei Felder weiter liegen,
 * und dann darf kein Loch entstehen: Wer eine Reihe entlangwischt, will jedes
 * Feld darin. Genau ueber eine Ecke entscheidet `taugt`, welches der beiden
 * gleich langen Zwischenfelder die Geste brauchen kann — es wird je Schritt
 * gefragt, damit es die Auswahl sieht, die die vorigen Schritte gemacht haben.
 */
export function laufe(
  von: number,
  nach: number,
  spalten: number,
  taugt: (zelle: number) => boolean,
  schritt: (zelle: number) => void,
): void {
  let x = von % spalten;
  let y = Math.floor(von / spalten);
  const zx = nach % spalten;
  const zy = Math.floor(nach / spalten);
  // Mehr Schritte als der Manhattan-Abstand kann kein Weg haben — Schleifenschutz.
  const hoechstens = Math.abs(zx - x) + Math.abs(zy - y);
  for (let schritte = 0; (x !== zx || y !== zy) && schritte < hoechstens; schritte++) {
    const dx = Math.sign(zx - x);
    const dy = Math.sign(zy - y);
    let waagerecht: boolean;
    if (dx === 0) waagerecht = false;
    else if (dy === 0) waagerecht = true;
    else {
      const rx = Math.abs(zx - x);
      const ry = Math.abs(zy - y);
      if (rx !== ry) waagerecht = rx > ry;
      else waagerecht = taugt(y * spalten + x + dx) || !taugt((y + dy) * spalten + x);
    }
    if (waagerecht) x += dx;
    else y += dy;
    schritt(y * spalten + x);
  }
}
