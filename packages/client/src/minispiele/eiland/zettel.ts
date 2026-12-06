/**
 * Der Zettel einer Runde im Gebote-Modell (seit dem 06.12.2026): wie viele
 * Kacheln auf welchem Feld liegen. Ohne React, damit es sich ohne DOM
 * pruefen laesst (`zettel.test.ts`).
 *
 * Abgeschickt wird er als Multimenge — ein Platz je Kachel (`alsListe`), so
 * wie `fuehreAus` im Modul ihn erwartet.
 *
 * Was hier steht, ist KEINE Regel ueber Ziele oder Preise: Wohin man legen
 * darf, sagt die Sicht (`waehlbar`, `angreifbar`, `verstaerkbar`), und der
 * Server prueft den fertigen Zettel ohnehin. Hier geht es nur um die Bedienung
 * — was ein Tipp mit dem Zettel macht.
 */

export type Zettel = ReadonlyMap<number, number>;

export const LEER: Zettel = new Map();

/** Kettenfelder aus der Sicht: Feld -> vordere Felder, an denen es haengt. */
export type Kette = Readonly<Record<number, readonly number[]>>;

/**
 * Die Felder, auf die man in dieser Runde legen darf — fertig aus der Sicht.
 *
 * Mit `zettel` kommen die KETTENFELDER dazu, deren vorderes Feld schon auf
 * dem Zettel steht (seit dem 06.12.2026, zweite Regelrunde). Welche das
 * sind, sagt die Sicht (`kette`); hier wird nur nachgeschlagen, nicht
 * gezaehlt.
 */
export function zieleAus(
  sicht: {
    readonly waehlbar: readonly number[];
    readonly angreifbar?: readonly number[];
    readonly verstaerkbar?: readonly number[];
    readonly kette?: Kette;
  },
  zettel: Zettel = LEER,
): Set<number> {
  const raus = new Set([...sicht.waehlbar, ...(sicht.angreifbar ?? []), ...(sicht.verstaerkbar ?? [])]);
  for (const platz of kettenZiele(sicht.kette, zettel)) raus.add(platz);
  return raus;
}

/** Die Kettenfelder, die mit diesem Zettel gerade Ziel sind. */
export function kettenZiele(kette: Kette | undefined, zettel: Zettel): number[] {
  const raus: number[] = [];
  for (const [platz, vorne] of Object.entries(kette ?? {})) {
    if (vorne.some((v) => zettel.has(v))) raus.push(Number(platz));
  }
  return raus;
}

/**
 * Kettenfelder ohne vorderes Feld vom Zettel nehmen.
 *
 * Wer das vordere Feld abraeumt, dem haengt das hintere in der Luft — der
 * Server wiese den ganzen Zettel ab („Feld liegt nicht am eigenen Rand").
 * Lieber hier still mitnehmen, was ohnehin nicht gelten koennte.
 */
export function bereinige(zettel: Zettel, kette: Kette | undefined): Zettel {
  if (!kette) return zettel;
  let neu: Map<number, number> | null = null;
  for (const platz of zettel.keys()) {
    const vorne = kette[platz];
    if (!vorne || vorne.some((v) => zettel.has(v))) continue;
    neu ??= new Map(zettel);
    neu.delete(platz);
  }
  return neu ?? zettel;
}

export function summe(zettel: Zettel): number {
  let n = 0;
  for (const k of zettel.values()) n += k;
  return n;
}

/** Ein Platz je Kachel, aufsteigend — das Format der Aktion. */
export function alsListe(zettel: Zettel): number[] {
  const raus: number[] = [];
  for (const [platz, k] of zettel) for (let i = 0; i < k; i++) raus.push(platz);
  return raus.sort((a, b) => a - b);
}

/** Aus der Multimenge der Sicht (`wahl` nach dem Abgeben) zurueck in einen Zettel. */
export function ausListe(felder: readonly number[]): Zettel {
  const raus = new Map<number, number>();
  for (const platz of felder) raus.set(platz, (raus.get(platz) ?? 0) + 1);
  return raus;
}

/** Eine Kachel mehr auf `platz` — oder `null`, wenn das nicht geht. */
export function lege(zettel: Zettel, platz: number, kontingent: number, ziele: ReadonlySet<number>): Zettel | null {
  if (!ziele.has(platz) || summe(zettel) >= kontingent) return null;
  const neu = new Map(zettel);
  neu.set(platz, (neu.get(platz) ?? 0) + 1);
  return neu;
}

/** Alle Kacheln von `platz` zurueck in die Hand. */
export function raeume(zettel: Zettel, platz: number): Zettel {
  if (!zettel.has(platz)) return zettel;
  const neu = new Map(zettel);
  neu.delete(platz);
  return neu;
}

/**
 * Eine Kachel weniger auf `platz` — das Gedrueckthalten. Fein dosiert statt
 * ganz abraeumen, weil man sich beim Bieten meist um genau eine verzaehlt hat.
 */
export function weniger(zettel: Zettel, platz: number): Zettel {
  const k = zettel.get(platz);
  if (k === undefined) return zettel;
  const neu = new Map(zettel);
  if (k <= 1) neu.delete(platz);
  else neu.set(platz, k - 1);
  return neu;
}

/**
 * Was ein Tipp auf ein Feld bewirkt.
 *
 * Solange Kacheln uebrig sind, legt jeder Tipp eine nach — so bietet man
 * zwei oder drei auf ein umstrittenes Feld, ohne einen zweiten Bedienweg zu
 * lernen. Ist alles verteilt, raeumt der naechste Tipp auf ein belegtes Feld
 * es ganz ab: Der Zaehler laeuft im Kreis, wie bei einer Stellschraube. Wer
 * vorher eine zuruecknehmen will, haelt das Feld gedrueckt (`weniger`).
 */
export function tippe(zettel: Zettel, platz: number, kontingent: number, ziele: ReadonlySet<number>): Zettel {
  const gelegt = lege(zettel, platz, kontingent, ziele);
  if (gelegt) return gelegt;
  return raeume(zettel, platz);
}
