/**
 * Feste Beispieldaten für die Oberfläche von „Golf neu" — für die Probe
 * `/probe/golf-neu-ui` und die Rendertests der Bausteine.
 *
 * Ausgedacht, nicht gespielt: Diese Zahlen kommen aus keiner Partie und
 * beweisen nichts über die Regeln. Sie sind dazu da, dass Kopfband,
 * Scorekarte und Abschluss etwas zu zeigen haben — mit langen Namen, einem
 * ausgestiegenen Sitz, einem Gleichstand und acht Spielern, also den Fällen,
 * an denen ein Layout zuerst reißt.
 */

import type { Spielart } from '../../../api';
import type { Abschlussdaten } from '../abschluss';
import { farbeAus } from '../farben';
import { ANZEIGE_LEER, type Anzeige } from './anzeige';
import type { Sitzzeile } from './helfer';
import type { Wartender } from './Suche';

const NAMEN = ['Robin', 'Tom', 'Maximiliane', 'Lea', 'Emil', null, 'Annabelle', null] as const;

/** Bis zu acht Sitze: fünf Menschen mit Namen, zwei namenlose Bots, ein langer Name. */
export function beispielSitze(anzahl = 8): Sitzzeile[] {
  return Array.from({ length: Math.max(1, Math.min(8, anzahl)) }, (_, seat) => {
    const name = NAMEN[seat] ?? null;
    return {
      seat,
      displayName: name,
      accountId: name === null ? null : `konto-${seat}`,
      avatarUrl: null,
      isBot: name === null,
      farbe: seat,
    };
  });
}

export function beispielFarben(anzahl = 8): string[] {
  return Array.from({ length: anzahl }, (_, sitz) => farbeAus(sitz));
}

const SCHLAEGE = [2, 3, 1, 4, 2, 3, 5, 2];
const GESAMT = [11, 14, 9, 17, 12, 15, 21, 13];

/** Ein Stand mitten in Loch 3 von 6 — jeder Test ändert nur, was er braucht. */
export function beispielAnzeige(anzahl = 4, teile: Partial<Anzeige> = {}): Anzeige {
  const n = Math.max(1, Math.min(8, anzahl));
  return {
    ...ANZEIGE_LEER,
    loch: 2,
    loecher: 6,
    karte: 2,
    bahnId: 'neu-burghof-3-zugbruecke',
    bahn: 'Die Zugbrücke',
    kurs: 'burghof',
    par: 3,
    restS: 47,
    schlaege: SCHLAEGE.slice(0, n),
    gesamt: GESAMT.slice(0, n),
    fertig: SCHLAEGE.slice(0, n).map((_, s) => s === 2),
    dabei: SCHLAEGE.slice(0, n).map((_, s) => s !== 6),
    eingelocht: SCHLAEGE.slice(0, n).map((_, s) => s === 2),
    pause: false,
    pauseRest: 4,
    darf: true,
    ...teile,
  };
}

/** Derselbe Stand am Ende des Lochs: alle fertig, die Scorekarte steht. */
export function beispielPause(anzahl = 4, teile: Partial<Anzeige> = {}): Anzeige {
  const n = Math.max(1, Math.min(8, anzahl));
  return beispielAnzeige(n, {
    pause: true,
    darf: false,
    restS: 12,
    fertig: new Array<boolean>(n).fill(true),
    // Sitz 3 hat das Schlaglimit gerissen und nicht eingelocht.
    eingelocht: SCHLAEGE.slice(0, n).map((_, s) => s !== 3),
    naechsterEffekt: 'wind',
    ...teile,
  });
}

/**
 * Eine Endtafel über sechs Löcher. Die Reihenfolge in `platz` ist die, die
 * `platzierungen` liefern würde (Summe aufsteigend, Gleichstand teilt den
 * Platz) — hier von Hand hingeschrieben, weil die Probe keinen Kern hat.
 */
export function beispielAbschluss(anzahl = 4): Abschlussdaten {
  const n = Math.max(1, Math.min(8, anzahl));
  const jeLoch = [
    [2, 3, 2, 4, 3, 3, 5, 2],
    [3, 2, 3, 3, 4, 4, 4, 3],
    [2, 3, 1, 8, 2, 3, 5, 2],
    [4, 3, 3, 4, 3, 5, 6, 4],
    [3, 4, 3, 3, 3, 4, 4, 3],
    [2, 2, 4, 3, 3, 3, 5, 4],
  ];
  const ergebnis = jeLoch.map((reihe) => reihe.slice(0, n));
  const gesamt = Array.from({ length: n }, (_, sitz) => ergebnis.reduce((summe, reihe) => summe + (reihe[sitz] ?? 0), 0));
  const sortiert = gesamt.map((schlaege, sitz) => ({ sitz, schlaege })).sort((a, b) => a.schlaege - b.schlaege || a.sitz - b.sitz);
  // Gleiche Summe, gleicher Platz: der Platz des Ersten mit dieser Summe.
  const platz = sortiert.map((zeile) => ({
    ...zeile,
    platz: 1 + sortiert.findIndex((andere) => andere.schlaege === zeile.schlaege),
  }));
  return { ergebnis, gesamt, platz, par: [2, 3, 3, 4, 3, 3] };
}

/** Die drei neuen Kurse als Spielarten, wie das Modul sie liefern wird. */
export const BEISPIEL_SPIELARTEN: readonly Spielart[] = [
  { id: 'burghof', config: { kurs: 'burghof', variante: 'burghof', bahnsatz: 'neu' }, runden: 6 },
  { id: 'piratenbucht', config: { kurs: 'piratenbucht', variante: 'piratenbucht', bahnsatz: 'neu' }, runden: 6 },
  { id: 'eisberg', config: { kurs: 'eisberg', variante: 'eisberg', bahnsatz: 'neu' }, runden: 6 },
];

export const BEISPIEL_WARTENDE: readonly Wartender[] = [
  { id: 'w1', name: 'Robin', bildUrl: null },
  { id: 'w2', name: 'Tom', bildUrl: null },
  { id: 'w3', name: 'Maximiliane', bildUrl: null },
];
