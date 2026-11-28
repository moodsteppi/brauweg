/**
 * Die Spielarten von Golf sind die Kurse (Robin, 28.11.2026;
 * `GameMeta.spielarten` in game-api) — in der Reihenfolge von `KURSE`, also
 * leicht zuerst, die Anfaengerrunde als Vorgabe.
 *
 * `variante` ist hier die Kennung des Kurses und nicht sein Name, wie ihn die
 * Lobby bisher schrieb (`varianteFuer`): Die Suche topft nach `variante`, und
 * eine Kennung bleibt gleich, wenn jemand den Anzeigenamen aendert.
 *
 * `runden` ist die Bahnzahl des Kurses. Ohne sie naehme die Suche die erste
 * Zahl aus `suggestedRounds` — zwei Loecher, und von einem Kurs mit neun
 * Bahnen blieben Einstieg und Finale (`strecke` in bahnen.ts).
 *
 * Zwei Kurse sind Bezahlpakete (Server, inhaltspakete.ts). Das weiss das
 * Modul nicht und soll es nicht wissen; der Bildschirm sperrt die Karte,
 * wer das Paket nicht hat.
 */

import { type Spielart, spielartAus } from '@brauweg/game-api';

import { KURSE, NEUE_KURSE } from './kurse.js';
import { DEFAULT_REGELN, type GolfRegeln } from './regeln.js';

/*
 * Golf neu (seit dem 28.11.2026): Die drei neuen Kurse stehen HINTER den
 * alten — die erste Spielart bleibt die Anfaengerrunde und damit die Vorgabe
 * fuer Quick-Play ohne Wahl (`schnellspiel.ts` im Server nimmt die erste).
 *
 * Woran man sie erkennt: `neu: true` an der Spielart (game-api) und
 * `bahnsatz: 'neu'` in der `config`. Beides, weil die Route
 * `/api/games/golf/spielarten` nur Kennung, `config` und `runden` ausliefert
 * — der Client liest das Kennzeichen also aus der `config`. Der alte
 * Einstieg blendet diese Spielarten aus, der neue (`?golf=neu`) zeigt nur
 * sie. Mit eigener `variante` (der Kennung) haben sie einen eigenen Topf in
 * der Suche: Ohne Schalter landet niemand an einem neuen Tisch.
 *
 * Im Fun-Modus, weil die neuen Bahnen dafuer gebaut sind: Kisten und
 * Faehigkeiten gibt es nur dort (klassisch bleibt ohne).
 */
export const SPIELARTEN: readonly Spielart[] = [
  ...KURSE.map((kurs) =>
    spielartAus<GolfRegeln>(kurs.kennung, DEFAULT_REGELN, { kurs: kurs.kennung }, kurs.bahnen.length),
  ),
  ...NEUE_KURSE.map((kurs) => ({
    ...spielartAus<GolfRegeln>(
      kurs.kennung,
      DEFAULT_REGELN,
      { kurs: kurs.kennung, bahnsatz: 'neu', modus: 'fun' },
      kurs.bahnen.length,
    ),
    neu: true,
  })),
];
