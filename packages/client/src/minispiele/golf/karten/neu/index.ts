/**
 * Die 30 Bahnen der neuen Kurse von „Golf neu" (docs/GOLF-NEU-PLAN.md,
 * Abschnitt 3): Burghof, Piratenbucht, Eisberg — je sechs, von leicht bis
 * knifflig — und seit dem 06.12.2026 die beiden Expertenkurse Wolkeninseln
 * und Vulkangipfel (Inseln über einer Kluft, Schanzen, schmale Stege).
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
import { bahn as vulkangipfel1 } from './neu-vulkangipfel-1-basaltsaeulen';
import { bahn as vulkangipfel2 } from './neu-vulkangipfel-2-drehkreuze';
import { bahn as vulkangipfel3 } from './neu-vulkangipfel-3-obsidian';
import { bahn as vulkangipfel4 } from './neu-vulkangipfel-4-glutportal';
import { bahn as vulkangipfel5 } from './neu-vulkangipfel-5-glutschanze';
import { bahn as vulkangipfel6 } from './neu-vulkangipfel-6-krater';
import { bahn as wolkeninseln1 } from './neu-wolkeninseln-1-absprung';
import { bahn as wolkeninseln2 } from './neu-wolkeninseln-2-haengebruecke';
import { bahn as wolkeninseln3 } from './neu-wolkeninseln-3-windrad';
import { bahn as wolkeninseln4 } from './neu-wolkeninseln-4-wolkentreppe';
import { bahn as wolkeninseln5 } from './neu-wolkeninseln-5-gegenwind';
import { bahn as wolkeninseln6 } from './neu-wolkeninseln-6-himmelsgipfel';

/**
 * Die neuen Kurse in der Folge, in der sie im Einstieg stehen: leicht zuerst.
 * Die beiden Expertenkurse (seit dem 06.12.2026) stehen hinten — der Test
 * verlangt, dass die mittlere Schwierigkeit von Kurs zu Kurs steigt.
 */
export const NEUE_KURSFOLGE = ['burghof', 'piratenbucht', 'eisberg', 'wolkeninseln', 'vulkangipfel'] as const;
export type NeuerKursKennung = (typeof NEUE_KURSFOLGE)[number];

/** Die Bahnen je Kurs, in Spielfolge (Bahn 1 bis 6). */
export const NEUE_KARTEN_JE_KURS: Readonly<Record<NeuerKursKennung, readonly Karte[]>> = {
  burghof: [burghof1, burghof2, burghof3, burghof4, burghof5, burghof6],
  piratenbucht: [piratenbucht1, piratenbucht2, piratenbucht3, piratenbucht4, piratenbucht5, piratenbucht6],
  eisberg: [eisberg1, eisberg2, eisberg3, eisberg4, eisberg5, eisberg6],
  wolkeninseln: [wolkeninseln1, wolkeninseln2, wolkeninseln3, wolkeninseln4, wolkeninseln5, wolkeninseln6],
  vulkangipfel: [vulkangipfel1, vulkangipfel2, vulkangipfel3, vulkangipfel4, vulkangipfel5, vulkangipfel6],
};

/** Alle 30 neuen Bahnen in Kursfolge: Burghof, Piratenbucht, Eisberg, Wolkeninseln, Vulkangipfel, je 1 bis 6. */
export const NEUE_KARTEN: readonly Karte[] = NEUE_KURSFOLGE.flatMap((kurs) => NEUE_KARTEN_JE_KURS[kurs]);

const nachId = new Map<string, Karte>(NEUE_KARTEN.map((karte) => [karte.id, karte]));

/** Neue Bahn zu einer Kennung; `undefined` heißt: Dieser Stand kennt sie nicht. */
export function neueKarteMitId(id: string): Karte | undefined {
  return nachId.get(id);
}
