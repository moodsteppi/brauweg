/**
 * Das Ergebnis der Partie melden — und nachmelden, bis es angekommen ist.
 *
 * Bis zum 01.01.2027 ging die Meldung genau einmal hinaus. War die Leitung in
 * dem Moment weg, hob `useTable` sie nur sechs Sekunden auf, während der
 * Abstand zweier Verbindungsversuche bis auf fünfzehn wächst; auf einer toten
 * Leitung, die noch als offen gilt, verschwand sie ganz ohne Fehler. Meldete
 * so kein einziges Gerät (ein Mensch gegen Bots genügt), schloss der Server
 * die Partie nach sechs Minuten ohne Ergebnis, und niemand gewann.
 *
 * Ob die Meldung angekommen ist, sagt allein die Sicht (`meldungen`). Doppelt
 * senden schadet nicht: Das Modul nimmt je Sitz die erste.
 *
 * Nachgemeldet wird nur, was nicht schaden kann: Zwei Meldungen mit
 * verschiedener Prüfsumme machen die Partie strittig, und dann zählt auch die
 * richtige des anderen nicht mehr (`widerspruchMoeglich`).
 *
 * Wer die Endtafel verlässt, bevor die Meldung bestätigt ist, wartet kurz
 * (`verlasseNachMeldung`): Das Verlassen läuft über HTTP und kommt auch an,
 * wenn die Tischleitung tot ist. Gegen Bots verwarf der Server dann die
 * fertige Partie (`verlasseKiTisch`), und sie zählte nicht.
 *
 * Eine Stelle für beide Bildschirme (screens/Golf.tsx, screens/GolfNeu.tsx).
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { TableConnection } from '../../useTable';
import { type Abschlussdaten, abschlussdaten } from './abschluss';
import type { Golfnetz } from './netz';
import { type Partiezustand, pruefsumme } from './physik';
import type { GolfSicht } from './sicht';

/** Mindestabstand zwischen zwei Meldungen desselben Ergebnisses. */
export const NACHMELDE_MS = 3_000;

/**
 * So lange kann eine Sendung noch in der Warteschlange von `useTable` liegen:
 * deren sechs Sekunden und etwas Luft, weil React den Wechsel auf `open` erst
 * kurz nach dem Leeren der Schlange sieht.
 */
const SCHLANGE_MS = 6_500;

/**
 * Nach genau dieser Zeit verwirft `useTable` eine Sendung (die 6000 in dessen
 * `send`). Sie gilt statt `SCHLANGE_MS`, solange ein Tipp wartet: Eine
 * verfallene Meldung für gesendet zu halten, kostete dann die Partie. Eine
 * doppelte kostet nichts, denn die erste ist da schon angekommen.
 */
const VERFALL_MS = 6_000;

/** So lange hält eine unbestätigte Meldung das Verlassen höchstens auf. */
export const ABGANG_MS = 5_000;

/**
 * So alt darf eine unbestätigte Meldung sein, bevor das Warten die Leitung für
 * tot hält und neu verbindet. Auf einer gesunden ist die Antwort längst da.
 */
const ANTWORT_MS = 1_000;

/**
 * So lange bekommt ohne offene Leitung der Aufbau Zeit, der schon läuft.
 * `reconnect` bräche ihn ab und finge von vorn an, und am Status sieht man ihn
 * nicht: `reconnecting` heißt Warten wie Aufbauen.
 */
const AUFBAU_MS = 2_000;

type Tisch = Pick<TableConnection<GolfSicht>, 'view' | 'table' | 'status' | 'send' | 'reconnect'>;

/** Ein Tipp, der auf die Bestätigung wartet. */
interface Abgang {
  tisch: string;
  /** Welcher Knopf: Derselbe noch einmal geht sofort, ein anderer ändert nur das Ziel. */
  knopf: string;
  gehe: () => void;
  uhren: number[];
}

export interface Ergebnismeldung {
  /** Das Ergebnis melden; liefert die Zahlen für die Endtafel. */
  melde: (zustand: Partiezustand) => Abschlussdaten;
  /**
   * `gehe` ausführen, sobald die eigene Meldung bestätigt ist oder niemand sie
   * mehr annimmt — spätestens nach `ABGANG_MS`, beim zweiten Tipp auf denselben
   * Knopf sofort. Ohne offene Meldung gleich. Je Tisch genau einmal.
   */
  verlasseNachMeldung: (knopf: string, gehe: () => void) => void;
}

/** Steht für diesen Sitz die Meldung noch aus — und nähme das Modul sie an? */
function meldungFehlt(sicht: GolfSicht, sitz: number | null): boolean {
  if (sitz === null || sitz < 0 || sicht.ausgang !== null) return false;
  if (sicht.meldungen[sitz] !== undefined) return false;
  // Wer als ausgestiegen gilt, dessen Meldung weist das Modul ab; jede
  // Abweisung baut die Verbindung neu auf (`Golfnetz.abgewiesen`) und brächte
  // die nächste Sicht — das liefe im Kreis.
  return !sicht.ausstiege.some((a) => a.sitz === sitz);
}

/**
 * Nimmt der Tisch vom eigenen Sitz noch ein Ergebnis an?
 *
 * Der Server kann eine Partie auch OHNE Ausgang schließen (alle fünf Minuten
 * weg): Dann trägt die Sicht `finished`. Ist die Partie schon aus seinem
 * Speicher, kommt gar keine Sicht mehr, nur der Tischstatus. Ohne beide
 * Prüfungen liefe derselbe Kreis aus Abweisung und Neuverbinden endlos.
 */
function nimmtMeldungAn({ view, table }: Pick<Tisch, 'view' | 'table'>): boolean {
  if (view === null || view.finished) return false;
  if (table?.status === 'finished' || table?.status === 'abandoned') return false;
  return meldungFehlt(view.view, view.seat);
}

/**
 * Ist das letzte Loch abgeschlossen? Tafel und `eingelocht` schreibt der Kern
 * schon zu Beginn der Schaupause (`lochwechsel`), `fertig` folgt erst danach.
 */
export function letztesLochZuEnde(z: Partiezustand): boolean {
  return z.aktuell.loch + 1 >= z.loecher && z.aktuell.endeTakt !== -1;
}

interface Meldung {
  /** Der Tisch, zu dem sie gehört. */
  tisch: string;
  /**
   * Aufgehoben statt neu gerechnet: Der Kern lebt weiter und wird nach einer
   * Abweisung neu gebaut. Aus demselben Grund steht `basis` hier.
   */
  aktion: unknown;
  pruef: string;
  /** Züge und Ausstiege, aus denen das Ergebnis gerechnet ist (`Golfnetz.rechenbasis`). */
  basis: string;
}

/**
 * Könnte diese Meldung einer anderen widersprechen?
 *
 * Wer am letzten Loch das Netz verliert, rechnet ohne die Schläge der anderen
 * zu Ende. Meldet noch ein Mensch, zählt sie deshalb nur, wenn der Server
 * dieselben Züge und Ausstiege kennt. Gegen Bots allein gibt es niemanden,
 * dem sie widersprechen könnte — auch dann nicht, wenn eigene Schläge fehlen.
 */
function widerspruchMoeglich(m: Meldung, sicht: GolfSicht, sitz: number | null, netz: Golfnetz | null): boolean {
  let nochEiner = false;
  for (let s = 0; s < sicht.sitze; s += 1) {
    if (s === sitz || sicht.botSitze.includes(s)) continue;
    if (!sicht.ausstiege.some((a) => a.sitz === s)) nochEiner = true;
    // Gegangen, aber vorher gemeldet: Seine Meldung zählt weiter mit.
    else if (sicht.meldungen[s] !== undefined && sicht.meldungen[s].pruef !== m.pruef) return true;
  }
  return nochEiner && netz?.serverbasis(sicht.ausstiege) !== m.basis;
}

/** Sind alle anderen Sitze Bots? Ein ausgestiegener Mensch zählt als Mensch: Er kann gemeldet haben. */
function nurBots(sicht: GolfSicht, sitz: number | null): boolean {
  for (let s = 0; s < sicht.sitze; s += 1) {
    if (s !== sitz && !sicht.botSitze.includes(s)) return false;
  }
  return true;
}

export function useErgebnismeldung({
  tischId,
  tisch,
  netz,
  verlasseTisch,
}: {
  tischId: string | null;
  tisch: Tisch;
  netz: () => Golfnetz | null;
  /** Nur den Platz räumen, ohne Bildschirmwechsel: für den Abbau mitten im Warten. */
  verlasseTisch: (tischId: string) => void;
}): Ergebnismeldung {
  const [gemerkt, setGemerkt] = useState<Meldung | null>(null);
  const zuletztRef = useRef(-Infinity);
  const gesehenRef = useRef<unknown>(null);
  const sendRef = useRef(tisch.send);
  sendRef.current = tisch.send;
  const statusRef = useRef(tisch.status);
  statusRef.current = tisch.status;
  /**
   * Ging die letzte Meldung auf offener Leitung hinaus? Sonst liegt sie noch in
   * der Warteschlange von `useTable`, und die reicht sie selbst nach.
   */
  const offenGesendetRef = useRef(false);
  /** Der Tipp, der gerade auf die Bestätigung wartet (`verlasseNachMeldung`). */
  const abgangRef = useRef<Abgang | null>(null);
  const netzRef = useRef(netz);
  netzRef.current = netz;
  const sichtRef = useRef(tisch.view);
  sichtRef.current = tisch.view;

  const sende = useCallback((aktion: unknown): void => {
    zuletztRef.current = Date.now();
    offenGesendetRef.current = statusRef.current === 'open';
    sendRef.current(aktion);
  }, []);

  const { view, status } = tisch;
  /*
   * Die Sicht von VOR dieser Verbindung. Beim Wechsel auf `open` steht noch
   * sie da; ob die Meldung angekommen ist, weiß erst die Antwort auf `join`.
   * Verglichen wird die Nachricht, nicht die Revision — die kann gleich sein.
   */
  const alteSichtRef = useRef<unknown>(null);
  if (status !== 'open') alteSichtRef.current = view;

  const meldung = gemerkt !== null && gemerkt.tisch === tischId ? gemerkt : null;
  /*
   * Nur auf offener Leitung: Ohne Verbindung riefe jedes `send` sofort einen
   * neuen Verbindungsversuch hervor und hebelte dessen wachsende Wartezeit
   * aus. Steht sie wieder, schickt der Server ohnehin eine frische Sicht.
   */
  const aktiv =
    meldung !== null && status === 'open' && view !== alteSichtRef.current && nimmtMeldungAn(tisch);

  /*
   * Was beim Wiederverbinden noch in der Warteschlange lag, geht genau jetzt
   * hinaus — der Abstand zählt also ab hier, sonst ginge es doppelt hinaus.
   * Steht VOR dem Sendeeffekt: Status und Sicht können zusammen eintreffen.
   *
   * Reißt die Leitung ab, während ein Tipp wartet, ging die Meldung womöglich
   * mit ihr verloren, und die Schlange ist schon leer: Dann soll sie mit der
   * nächsten frischen Sicht sofort noch einmal hinaus, sonst käme der Versuch
   * erst nach der Frist. Nur bei `reconnecting`, dem Abriss von selbst: Nach
   * einer Abweisung verbindet `Golfnetz.abgewiesen` neu, das heißt
   * `connecting`, und ohne Abstand liefe das bis zur Frist im Kreis.
   */
  useEffect(() => {
    const wartet = abgangRef.current !== null;
    if (status !== 'open') {
      if (status === 'reconnecting' && wartet && offenGesendetRef.current) zuletztRef.current = -Infinity;
      return;
    }
    const jetzt = Date.now();
    if (jetzt - zuletztRef.current < (wartet ? VERFALL_MS : SCHLANGE_MS)) zuletztRef.current = jetzt;
    // Die Schlange ist geleert: Stirbt auch diese Leitung, reicht niemand mehr nach.
    offenGesendetRef.current = true;
  }, [status]);

  /*
   * Hängt mit Absicht an der Sicht-NACHRICHT: Nach dem Wiederverbinden kann
   * sie dieselbe Revision tragen wie die letzte. Dass jede Nachricht den
   * Timer neu stellt, schadet nicht — ist der Abstand um, sendet sie selbst.
   */
  useEffect(() => {
    if (!aktiv || meldung === null || view === null) return;
    const nachmelden = (): void => {
      if (!widerspruchMoeglich(meldung, view.view, view.seat, netzRef.current())) sende(meldung.aktion);
    };
    if (gesehenRef.current !== view) {
      gesehenRef.current = view;
      if (Date.now() - zuletztRef.current >= NACHMELDE_MS) nachmelden();
    }
    const uhr = window.setInterval(nachmelden, NACHMELDE_MS);
    return () => window.clearInterval(uhr);
  }, [aktiv, meldung, view, sende]);

  /* ---- Verlassen, solange die Meldung noch unterwegs ist ---- */

  /** Der Tisch, den ein Tipp schon verlassen hat: Ein Tipp vor dem nächsten Zeichnen eröffnete sonst einen zweiten neuen. */
  const gegangenRef = useRef<string | null>(null);
  const verlasseTischRef = useRef(verlasseTisch);
  verlasseTischRef.current = verlasseTisch;
  const reconnectRef = useRef(tisch.reconnect);
  reconnectRef.current = tisch.reconnect;

  const gehJetzt = useCallback((abgang: Abgang): void => {
    abgang.uhren.forEach((uhr) => window.clearTimeout(uhr));
    abgangRef.current = null;
    gegangenRef.current = abgang.tisch;
    abgang.gehe();
  }, []);

  const offen = meldung !== null && nimmtMeldungAn(tisch);
  useEffect(() => {
    if (!offen && abgangRef.current !== null) gehJetzt(abgangRef.current);
  }, [offen, gehJetzt]);

  /*
   * Tischwechsel oder Abbau, während noch gewartet wird: Der Tipp galt, also
   * den Platz räumen — aber nichts mehr umschalten, der Spieler ist schon
   * woanders. Auf dem gewöhnlichen Weg ist `abgangRef` hier längst leer.
   */
  useEffect(() => {
    gegangenRef.current = null;
    return () => {
      const abgang = abgangRef.current;
      if (abgang === null) return;
      abgang.uhren.forEach((uhr) => window.clearTimeout(uhr));
      abgangRef.current = null;
      verlasseTischRef.current(abgang.tisch);
    };
  }, [tischId]);

  const verlasseNachMeldung = (knopf: string, gehe: () => void): void => {
    if (tischId === null) {
      gehe();
      return;
    }
    if (gegangenRef.current === tischId) return;
    const wartend = abgangRef.current;
    if (wartend !== null && wartend.knopf !== knopf) {
      // Umentschieden: neues Ziel, aber die Frist läuft weiter.
      wartend.knopf = knopf;
      wartend.gehe = gehe;
      return;
    }
    const abgang: Abgang = wartend ?? { tisch: tischId, knopf, gehe, uhren: [] };
    if (wartend !== null || !offen) {
      gehJetzt(abgang);
      return;
    }
    abgangRef.current = abgang;
    /*
     * Ging die Meldung auf einer Leitung hinaus, die inzwischen tot ist, soll
     * sie mit der nächsten frischen Sicht sofort noch einmal hinaus — die sagt,
     * ob sie ankam. Liegt sie dagegen noch in der Warteschlange, bleibt der
     * Abstand stehen: `useTable` schickt sie beim Öffnen selbst, und eine
     * zweite gleich dahinter wiese der Server gegen Bots ab, was die
     * Verbindung noch einmal neu aufbaute (`Golfnetz.abgewiesen`).
     */
    const sofortNachmelden = (): void => {
      if (offenGesendetRef.current) zuletztRef.current = -Infinity;
    };
    const neuVerbinden = (): void => {
      sofortNachmelden();
      reconnectRef.current();
    };
    /*
     * Ohne offene Leitung läuft meist schon ein Aufbau (`send` stößt ihn an).
     * Erst wenn er nach `AUFBAU_MS` nicht steht, hart neu verbinden, denn der
     * nächste Versuch von selbst käme womöglich erst nach der Frist. Es zählt
     * der Status beim Ablauf der Uhr, nicht der beim Tipp.
     */
    const aufbauAbwarten = (): void => {
      sofortNachmelden();
      abgang.uhren.push(
        window.setTimeout(() => {
          if (statusRef.current !== 'open') neuVerbinden();
        }, AUFBAU_MS),
      );
    };
    abgang.uhren.push(window.setTimeout(() => gehJetzt(abgang), ABGANG_MS));
    if (status !== 'open') {
      aufbauAbwarten();
      return;
    }
    /*
     * Eine tote Leitung, die noch als offen gilt, verrät sich durch nichts;
     * auch das Nachmelden ginge nur wieder hinein. Bleibt die Antwort aus,
     * deshalb neu verbinden. Ist sie bis dahin erkennbar abgerissen, baut
     * `useTable` schon selbst neu auf.
     */
    const alter = Date.now() - zuletztRef.current;
    abgang.uhren.push(
      window.setTimeout(
        () => (statusRef.current === 'open' ? neuVerbinden() : aufbauAbwarten()),
        Math.max(0, ANTWORT_MS - alter),
      ),
    );
  };

  const melde = useCallback(
    (zustand: Partiezustand): Abschlussdaten => {
      const bruecke = netzRef.current();
      // Par gegen die Bahnen DER PARTIE, nicht gegen den Katalog (abschluss.ts).
      const daten = abschlussdaten(zustand, bruecke?.karten ?? []);
      const pruef = pruefsumme(zustand.ergebnis);
      const aktion = {
        art: 'ergebnis',
        schlaege: daten.gesamt,
        pruef,
        // Die Tafel selbst, für die Bestleistung je Bahn. Das Modul nimmt sie
        // nur, wenn sie zu `pruef` und zum Ausgang passt
        // (packages/game-golf/src/bestleistung.ts).
        jeLoch: daten.ergebnis,
        // Ob der Ball gefallen ist: Ein nicht eingelochtes Loch steht in der
        // Tafel als Schlaglimit + 1 und darf nie Bestleistung werden.
        eingelocht: (zustand.eingelochtJeLoch ?? []).map((reihe) => [...(reihe ?? [])]),
      };
      /*
       * Gleich hinaus geht sie nur allein gegen Bots. Der Server nimmt je Sitz
       * die ERSTE Meldung, und ohne Leitung reichte `useTable` sie noch vor der
       * frischen Sicht nach — auch wenn sie ohne die letzten Schläge eines
       * anderen gerechnet ist. Sitzt oder saß noch ein Mensch am Tisch, wird
       * sie deshalb nur gemerkt; der Sendeeffekt oben schickt sie nach
       * demselben Zeichnen, sobald Leitung, Sicht und Zugliste stimmen.
       * `zuletztRef` bleibt dabei stehen, sonst wartete er erst den Abstand ab.
       */
      const nachricht = sichtRef.current;
      if (nachricht !== null && nurBots(nachricht.view, nachricht.seat)) sende(aktion);
      if (tischId !== null) setGemerkt({ tisch: tischId, aktion, pruef, basis: bruecke?.rechenbasis() ?? '' });
      return daten;
    },
    [tischId, sende],
  );

  return { melde, verlasseNachMeldung };
}
