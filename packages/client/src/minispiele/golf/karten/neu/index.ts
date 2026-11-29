/**
 * Die 18 Bahnen der drei neuen Kurse von „Golf neu" (docs/GOLF-NEU-PLAN.md,
 * Abschnitt 3): Burghof, Piratenbucht, Eisberg — je sechs, von leicht bis
 * knifflig.
 *
 * **Getrennt vom alten Katalog.** `karten/index.ts` sammelt nur `kNN-*.ts`
 * ein und kennt diesen Ordner nicht; der Vertrag
 * `vertrag/golf-neu.test.ts` hält fest, dass keine neue Kennung im alten
 * Katalog steht. Wer „Golf neu" rechnet, liest `NEUE_KARTEN` über
 * `neu/bahnkatalog.ts`.
 *
 * **Feste Importe statt `import.meta.glob`.** Anders als der alte Katalog
 * hat diese Liste eine Reihenfolge, die etwas bedeutet: die Kursfolge, in
 * der das Modul die Bahnen spielt (`NEUE_KURSE` in packages/game-golf). Nach
 * Dateiname sortiert stünde der Eisberg vor der Piratenbucht. Eine neue
 * Bahn kommt hier ohnehin nicht von selbst dazu — ihre Kennung muss zuerst
 * ins Modul.
 *
 * Eine Bahn ist eine Datei `<kennung>.ts` mit `export const bahn`, mit
 * `kurs` und derselben `schwierigkeit` wie in `NEUE_BAHNEN`. Was jede davon
 * erfüllen muss, prüft `neue-bahnen.test.ts`.
 */

import type { Karte } from '../../karte';
import { bahn as burghof1 } from './neu-burghof-1-burgtor';
import { bahn as burghof2 } from './neu-burghof-2-zugbruecke';
import { bahn as burghof3 } from './neu-burghof-3-wehrgang';
import { bahn as burghof4 } from './neu-burghof-4-burggraben';
import { bahn as burghof5 } from './neu-burghof-5-turmtreppe';
import { bahn as burghof6 } from './neu-burghof-6-thronsaal';
import { bahn as eisberg1 } from './neu-eisberg-1-eisscholle';
import { bahn as eisberg2 } from './neu-eisberg-2-iglu';
import { bahn as eisberg3 } from './neu-eisberg-3-gletscherspalte';
import { bahn as eisberg4 } from './neu-eisberg-4-schanze';
import { bahn as eisberg5 } from './neu-eisberg-5-kolonie';
import { bahn as eisberg6 } from './neu-eisberg-6-gipfel';
import { bahn as piratenbucht1 } from './neu-piratenbucht-1-strand';
import { bahn as piratenbucht2 } from './neu-piratenbucht-2-steg';
import { bahn as piratenbucht3 } from './neu-piratenbucht-3-fasslager';
import { bahn as piratenbucht4 } from './neu-piratenbucht-4-wrack';
import { bahn as piratenbucht5 } from './neu-piratenbucht-5-kanonendeck';
import { bahn as piratenbucht6 } from './neu-piratenbucht-6-schatzinsel';

/** Die drei neuen Kurse in der Folge, in der sie im Einstieg stehen: leicht zuerst. */
export const NEUE_KURSFOLGE = ['burghof', 'piratenbucht', 'eisberg'] as const;
export type NeuerKursKennung = (typeof NEUE_KURSFOLGE)[number];

/** Die Bahnen je Kurs, in Spielfolge (Bahn 1 bis 6). */
export const NEUE_KARTEN_JE_KURS: Readonly<Record<NeuerKursKennung, readonly Karte[]>> = {
  burghof: [burghof1, burghof2, burghof3, burghof4, burghof5, burghof6],
  piratenbucht: [piratenbucht1, piratenbucht2, piratenbucht3, piratenbucht4, piratenbucht5, piratenbucht6],
  eisberg: [eisberg1, eisberg2, eisberg3, eisberg4, eisberg5, eisberg6],
};

/** Alle 18 neuen Bahnen in Kursfolge: Burghof 1 bis 6, Piratenbucht 1 bis 6, Eisberg 1 bis 6. */
export const NEUE_KARTEN: readonly Karte[] = NEUE_KURSFOLGE.flatMap((kurs) => NEUE_KARTEN_JE_KURS[kurs]);

const nachId = new Map<string, Karte>(NEUE_KARTEN.map((karte) => [karte.id, karte]));

/** Neue Bahn zu einer Kennung; `undefined` heißt: Dieser Stand kennt sie nicht. */
export function neueKarteMitId(id: string): Karte | undefined {
  return nachId.get(id);
}
