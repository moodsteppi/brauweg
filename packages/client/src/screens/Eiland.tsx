import { TischVerbindet } from '../tisch/TischVerbindet';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { api, type Suchstand } from '../api';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { auswahlton, gebietsfarbe, mischfarbe } from '../minispiele/eiland/farben';
import { fuehlen, rumpeln } from '../fuehlen';
import { Gelaende } from '../minispiele/eiland/Gelaende';
import { BERG, WASSER, dreheRichtungen, gelaendeArt, uferMaske } from '../minispiele/eiland/gelaendeart';
import { type Modus, type Punkt, laufe, treffer, zelleVon } from '../minispiele/eiland/gesten';
import { Ornamentbild } from '../minispiele/eiland/Ornament';
import type { EilandErgebnis, EilandSicht } from '../minispiele/eiland/sicht';
import { HakenZeichen, HausZeichen, RundenZeichen } from '../minispiele/eiland/Symbole';
import {
  type Zettel,
  LEER,
  alsListe,
  ausListe,
  bereinige,
  lege,
  raeume,
  summe,
  tippe,
  weniger,
  zieleAus,
} from '../minispiele/eiland/zettel';
import { figurenAmTisch } from '../kartentisch/pinguine';
import { portraitVon } from '../startseite/lobby';
import { useSpielVorgabe } from '../spiel-vorgabe';
import { AbbruchEnde, partieEnde } from '../tisch';
import { useTable } from '../useTable';
import { GastHinweis } from '../tisch/GastHinweis';
import { mitFett } from './ClanTeile';
import { HbBlatt } from './HbBlatt';
import { SpielAbschnitt, SpielRahmen } from './SpielEinstieg';
import { Einladung } from '../minispiele/partykiste/Einladung';
import { SpielartKarten, quickplayUnter } from '../spielarten/SpielartKarten';
import { useSpielarten } from '../spielarten/useSpielarten';
import { rechteckImLayout } from '../pc-gross';
import './spiel-einstieg-mini.css';

/**
 * Die Farbe von Eiland im Hub: das Gras der Karte (`.ei-feld[data-art='gras']`).
 * Sie toent Auswahl und Kopf; der Hauptknopf bleibt gold (DESIGN.md, „Spieleinstieg").
 */
const AKZENT = '#a9c46c';

/**
 * Eiland — Landnahme zu zweit, gleichzeitig gezogen.
 *
 * Ein Bildschirm mit zwei Gesichtern, wie bei Filler und Mememory: ohne Tisch
 * das Hauptmenue mit der Match-Suche, mit Tisch die Karte. Der Tisch wird HIER
 * gehalten und nicht ueber App.tsx geroutet — die Suche reicht ihre
 * Tischkennung mitten im Bildschirm nach, und ein Wechsel ueber zwei
 * Bildschirmzustaende hinweg waere ein Flackern.
 *
 * Arbeitsteilung mit dem Spielmodul: Der Bildschirm bildet KEINE Regel nach.
 * Welche Felder anwaehlbar sind, rechnet er nicht aus — sie stehen als
 * `sicht.waehlbar` in der Sicht. Den Nebel gibt es seit dem 06.12.2026 nicht
 * mehr (E1 der Ueberarbeitung): Die Karte liegt fuer beide offen.
 */

/*
 * Die Sicht des Moduls steht seit dem 06.09.2026 in
 * minispiele/eiland/sicht.ts. Grund: Der Vertrag unter src/vertrag/ haelt
 * sie gegen die echte Modulsicht, und ein Import aus DIESEM Bildschirm
 * zoege React samt aller Bauteile in einen Test, der nur Typen vergleicht.
 */

/**
 * Takt, in dem der Stand der Suche abgefragt wird.
 *
 * Eine Sekunde, weil daneben ein Countdown laeuft: Bei einem traegeren Takt
 * springt die Zahl. Der Abruf ist zugleich das Lebenszeichen an den Server —
 * hoert er auf, faellt man von selbst aus der Schlange (siehe
 * packages/server/src/suche/schlange.ts).
 */
const SUCH_TAKT_MS = 1000;

/*
 * HIER STAND BIS ZUM 07.09.2026 EIN REGELSATZ, wortgleich abgeschrieben von
 * DEFAULT_REGELN aus packages/game-eiland/src/regeln.ts. Er ging als `config`
 * an `createTable`, und weil der Server eine mitgeschickte `config`
 * unveraendert als Regelsatz des Tisches festschreibt, UEBERSTIMMTE die
 * Abschrift das Modul: Wer dort eine Zahl umstellt, aendert am KI-Tisch
 * nichts, und rot wird dabei auch nichts.
 *
 * Weglassen geht hier nicht — anders als bei Tafelrunde legt Eiland die
 * gewaehlte Spielart obendrauf und braucht deshalb den Rest des Regelsatzes.
 * Der kommt jetzt ueber `useSpielVorgabe('eiland')` vom Server, vorab geholt
 * beim Aufbau des Menues. Warum vorab und warum ohne Ersatzzahl: siehe
 * src/spiel-vorgabe.ts.
 */

/**
 * Wie lange die Auswahl gesperrt bleibt, wenn der Server auf einen
 * abgeschickten Zettel nicht antwortet.
 *
 * Ohne diese Grenze war die Sperre eine Falle: Sie loeste sich nur, wenn eine
 * NEUE Revision eintraf — und genau die bleibt aus, wenn der Server die
 * Aktion als wirkungslos verwirft oder die Nachricht unterwegs verlorengeht.
 * Wer dann nicht mehr tippen kann, gilt nach fuenf Minuten als ausgestiegen,
 * und der Tisch loest sich auf. Sechs Sekunden sind mehr als jede Antwortzeit
 * und weniger als jede Geduld.
 */
const SPERRE_MAX_MS = 6000;

/* Die Gelaendekennungen stehen in minispiele/eiland/gelaendeart.ts, die
   Bedienung des Zettels in minispiele/eiland/zettel.ts und gesten.ts. Was
   wohin darf, sagt allein die Sicht. */

/**
 * Ab hier ist die Rundenfrist knapp: Der Ring wird rot, und in den letzten
 * Sekunden tickt es leicht in der Hand (E9). Zehn Sekunden reichen, um noch
 * abzugeben; frueher rot waere Daueralarm bei kurzen Runden.
 */
const KNAPP_AB_S = 10;
const TICK_AB_S = 5;

/**
 * So lange liegt der Finger auf einem belegten Feld, bevor eine Kachel
 * zurueckgeht. Laenger als ein Tipp je dauert, kurz genug, dass niemand
 * glaubt, es passiere nichts.
 */
const HALTEN_MS = 450;

/**
 * Die Schau der Aufloesung (E7, „~1,5–2 s"): Die Kacheln fliegen von den
 * Zaehlern im Kopf aufs Feld (FLUG_MS, je Kachel KACHEL_TAKT_MS versetzt),
 * wo zwei Farben aufeinandertreffen, ringen sie (RINGEN_MS), dann schlaegt
 * das Feld um und zeigt sein Ergebnis (ERGEBNIS_MS). Schnell genug, dass man
 * es nach der fuenften Runde noch abwartet; je Feld hoechstens MAX_FLUEGE
 * Kacheln in der Luft, sonst zoege ein Feld mit sechs die ganze Schau.
 */
const FLUG_MS = 420;
const KACHEL_TAKT_MS = 70;
const MAX_FLUEGE = 4;
const RINGEN_MS = 650;
const ERGEBNIS_MS = 900;

/**
 * Funken beim Ringen: wenige, kleine, ueber die Ringzeit verteilt — zehn
 * Gefechte zugleich sollen nach Gerangel aussehen, nicht nach Feuerwerk.
 */
const FUNKEN_MS = 600;
const FUNKEN_JE_FARBE = 4;

/** Abstand der Wellen beim automatischen Ende (E2), wie im Farbduell. */
const WELLE_MS = 110;

/**
 * Felder, die am Ende niemandem gehoeren (`autoEndeNeutral`): ein warmes
 * Grau, kein Gelaende mehr — es wird dort nicht mehr gekaempft, und das soll
 * man sehen, ohne dass es nach Wasser oder Fels aussieht.
 */
const NEUTRAL = '#cfc9bd';

/** Ein Feld in der Schau: wer was hinschickt und wer dort ringt. */
interface Schaufeld {
  readonly platz: number;
  readonly fluege: readonly { sitz: number; ab: number }[];
  /** Die beiden Farben, die ringen (Bieter gegen Bieter oder Angreifer gegen Besitzer). */
  readonly ringen: readonly [number, number] | null;
  readonly ergebnis: EilandErgebnis;
  readonly vorher: { besitzer: number | null; stufe: number; umkaempft: boolean };
}

/**
 * Aus `letzte.felder` den Fahrplan der Schau. Nur Zeichnung: Wer gewonnen
 * hat, steht als `ergebnis` und `nachher` in der Meldung — hier wird nichts
 * entschieden, nur wer wann fliegt und wo zwei Farben gegeneinander stehen.
 */
function schauVon(letzte: EilandSicht['letzte']): {
  felder: Schaufeld[];
  landungMs: number;
  umschlagMs: number;
  ringen: boolean;
} {
  const felder: Schaufeld[] = [];
  let spaetestens = -1;
  let ringen = false;
  for (const f of letzte?.felder ?? []) {
    const bieter = Object.entries(f.gebote)
      .map(([sitz, n]) => ({ sitz: Number(sitz), n }))
      .filter((b) => b.n > 0)
      .sort((a, b) => a.sitz - b.sitz);
    const fluege: { sitz: number; ab: number }[] = [];
    bieter.forEach((b, i) => {
      for (let k = 0; k < Math.min(b.n, MAX_FLUEGE); k++) {
        // Der zweite Bieter einen Wimpernschlag spaeter: Zwei Kacheln, die
        // zugleich landen, saehen aus wie eine.
        const ab = i * 60 + k * KACHEL_TAKT_MS;
        fluege.push({ sitz: b.sitz, ab });
        spaetestens = Math.max(spaetestens, ab);
      }
    });
    const [erster, zweiter] = bieter;
    let paar: [number, number] | null = null;
    if (erster && zweiter) paar = [erster.sitz, zweiter.sitz];
    else if (erster && f.vorher.besitzer !== null && f.vorher.besitzer !== erster.sitz) {
      // Ein Angriff auf ein Feld, das der andere nicht verteidigt hat: Das
      // Feld wehrt sich trotzdem (Eigenwiderstand), also ringen auch hier zwei.
      paar = [erster.sitz, f.vorher.besitzer];
    }
    if (paar) ringen = true;
    felder.push({ platz: f.platz, fluege, ringen: paar, ergebnis: f.ergebnis, vorher: f.vorher });
  }
  const landungMs = spaetestens < 0 ? 0 : spaetestens + FLUG_MS * 0.82;
  return { felder, landungMs, umschlagMs: landungMs + (ringen ? RINGEN_MS : 160), ringen };
}

/**
 * Ein umkaempftes Feld: halb in der einen, halb in der anderen Farbe (E4).
 * Aufgehellt, damit es nicht wie ein Besitz aussieht — es gehoert ja keinem.
 * Die eigene Farbe liegt unten links, wie die eigene Ecke.
 */
function halbUndHalb(eigen: number, fremd: number): string {
  const hell = (sitz: number): string => mischfarbe(gebietsfarbe(sitz), '#e9e4cf');
  return `linear-gradient(135deg, ${hell(fremd)} 0 50%, ${hell(eigen)} 50% 100%)`;
}

/**
 * Was auf einem Feld liegt, als Punkte statt Zahl: gefuellt, was gelegt ist,
 * hohl, was zum Preis noch fehlt (Erobern und Fluss kosten 2). So sieht man
 * ohne Text, ob es reicht — eine Zahl muesste man erst mit dem Preis
 * vergleichen. Ab fuenf wird es eine Zahl, weil die Punkte sonst nicht mehr
 * ins Feld passen.
 */
function Gebot({ gelegt, preis, sitz }: { gelegt: number; preis: number; sitz: number }): React.JSX.Element {
  const stellen = Math.max(gelegt, preis);
  if (stellen > 4) {
    return (
      <span className="ei-gebot ei-gebot-zahl" style={{ background: gebietsfarbe(sitz) }} aria-hidden="true">
        {gelegt}
      </span>
    );
  }
  return (
    <span className="ei-gebot" aria-hidden="true">
      {Array.from({ length: stellen }, (_, k) => (
        <span
          key={k}
          className="ei-punkt"
          data-hohl={k >= gelegt ? '' : undefined}
          style={k < gelegt ? { background: gebietsfarbe(sitz) } : undefined}
        />
      ))}
    </span>
  );
}

export function Eiland({
  startTisch,
  onBack,
}: {
  /** Tisch aus dem "Weiterspielen" des Hubs. Sonst faengt alles im Menue an. */
  startTisch?: string | null;
  onBack: () => void;
}): React.JSX.Element {
  const [tischId, setTischId] = useState<string | null>(startTisch ?? null);
  /** Stand der Mitspielersuche. `null` heisst: es wird nicht gesucht. */
  const [suchstand, setSuchstand] = useState<Suchstand | null>(null);
  /** Ein Knopf ist gedrueckt, die Antwort steht noch aus. */
  const [sucht, setSucht] = useState(false);
  const [aktiv, setAktiv] = useState<number | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [regelnOffen, setRegelnOffen] = useState(false);
  /**
   * Die Spielart, wie das Modul sie meldet.
   *
   * Seit dem 06.12.2026 (E1) gibt es nur noch die offene Karte; der Nebel ist
   * weg. Gefragt wird trotzdem weiter beim Server: Quick-Play schickt die
   * Spielart mit, und die Schlange fuehrt je Spielart einen Topf. Eine
   * Auswahl zeigt das Menue erst wieder, wenn es mehr als eine gibt.
   */
  const spielartwahl = useSpielarten('eiland');
  const art = spielartwahl.gewaehlt;
  /** Der Freundestisch, den ich aufgemacht habe — dort steht die Einladung. */
  const [freundeTisch, setFreundeTisch] = useState<string | null>(null);

  /*
   * Der Regelsatz des Moduls, vorab beim Server geholt. Die gewaehlte
   * Spielart legt sich darauf; abgeschrieben wird nichts mehr.
   */
  const { holen: holeVorgabe } = useSpielVorgabe('eiland');

  const tisch = useTable<EilandSicht>(tischId, 'eiland');
  const sicht = tisch.view?.view ?? null;
  /**
   * Der eigene Sitz — als Zuschauer bewusst -1 und nicht 0.
   *
   * Ein Zuschauer sitzt nirgends. Mit 0 bekaeme er "Du bist dran" angezeigt
   * und saehe eine Auswahl, die der Server ihm ohnehin abwiese.
   */
  const eigenerSitz = sicht?.zuschauer ? -1 : (sicht?.ich ?? tisch.view?.seat ?? 0);

  // -------------------------------------------------------------------------
  // Match-Suche
  // -------------------------------------------------------------------------

  /**
   * Einen Gegner finden — seit dem 06.09.2026 ueber die Suchschlange des
   * Servers und nicht mehr ueber die Tischliste.
   *
   * Der alte Weg (offenen Tisch suchen, sonst selbst einen aufmachen, und ein
   * Wettrennen zweier gleichzeitig aufgemachter Tische per Kennungsvergleich
   * im 2,5-Sekunden-Takt aufloesen) ist damit weg. Er konnte zwei Menschen in
   * zwei getrennten Tischen festsetzen, und vor allem hatte er kein Ende: Wer
   * als Einziger suchte, wartete bis zum Verfall seines Tisches. Jetzt sammelt
   * der Server 30 Sekunden lang, setzt danach alle Gefundenen an EINEN Tisch
   * und fuellt den Rest mit Bots — bei zwei Sitzen also hoechstens einen.
   */
  const starteSuche = useCallback(async (): Promise<void> => {
    setFehler(null);
    setSucht(true);
    try {
      const stand = await api.sucheStarten('eiland', art?.config);
      if (stand.tischId) setTischId(stand.tischId);
      else setSuchstand(stand);
    } catch {
      setFehler(t('eiland.fehler.suche'));
    } finally {
      setSucht(false);
    }
  }, [art]);

  /**
   * Nachfragen, solange gesucht wird.
   *
   * Abhaengig ist der Effekt vom SCHLUESSEL `suchstand !== null` und nicht vom
   * Objekt: Er setzt bei jedem Takt einen neuen Stand, und mit dem Objekt in
   * der Liste raeumte er dabei jedes Mal seinen eigenen Zeitgeber ab (siehe
   * CLAUDE.md).
   */
  const suchtGerade = suchstand !== null;
  useEffect(() => {
    if (!suchtGerade) return;
    let lebt = true;
    const frage = (): void => {
      void api
        .sucheStand('eiland')
        .then((stand) => {
          if (!lebt) return;
          if (stand.tischId) {
            // Ohne Rueckfrage hinueber: Wer 30 Sekunden gewartet hat, will
            // spielen und keinen zweiten Knopf.
            setSuchstand(null);
            setTischId(stand.tischId);
            return;
          }
          if (!stand.sucht) {
            // Die Schlange kennt uns nicht mehr — etwa nach einem Neustart des
            // Servers. Lieber ehrlich melden als stumm weiterdrehen.
            setSuchstand(null);
            setFehler(t('eiland.fehler.sucheBeendet'));
            return;
          }
          setSuchstand(stand);
        })
        .catch(() => {
          /* Ein einzelner Fehlversuch ist kein Abbruch: Der Server wirft uns
             erst nach mehreren stillen Sekunden aus der Schlange. */
        });
    };
    const takt = window.setInterval(frage, SUCH_TAKT_MS);
    return () => {
      lebt = false;
      window.clearInterval(takt);
    };
  }, [suchtGerade]);

  /**
   * Den Bildschirm verlassen heisst die Suche verlassen.
   *
   * Ohne das stuende man nach dem Weggehen noch bis zu acht Sekunden in der
   * Schlange und wuerde womoeglich an einen Tisch gesetzt, den niemand mehr
   * ansieht.
   */
  const suchtRef = useRef(false);
  suchtRef.current = suchtGerade;
  useEffect(
    () => () => {
      if (suchtRef.current) void api.sucheAbbrechen('eiland').catch(() => {});
    },
    [],
  );

  const brichSucheAb = useCallback((): void => {
    setSuchstand(null);
    void api.sucheAbbrechen('eiland').catch(() => {});
  }, []);

  /**
   * Sofort gegen die KI. Ein eigener Tisch auf Anfrage, den der Server mit
   * einem Bot auffuellt — so kommt niemand hinein, der auf einen Menschen
   * hofft.
   */
  const tischAufmachen = useCallback(
    async (bots: boolean): Promise<void> => {
      setFehler(null);
      setSucht(true);
      try {
        const { id } = await api.createTable({
          gameId: 'eiland',
          // Die Spielart des Moduls; ohne Antwort vom Server seine Vorgabe.
          // Bis zum 06.12.2026 stand hier noch `variante` obendrauf — mit dem
          // Nebel ist das Feld im Modul weggefallen.
          config: art?.config ?? (await holeVorgabe()),
          seats: 2,
          rounds: 1,
          visibility: 'on_request',
          fillWithBots: bots,
        });
        setFreundeTisch(bots ? null : id);
        setTischId(id);
      } catch {
        setFehler(t('eiland.fehler.tisch'));
      } finally {
        setSucht(false);
      }
    },
    [holeVorgabe, art],
  );
  const gegenKi = useCallback((): Promise<void> => tischAufmachen(true), [tischAufmachen]);
  /** Mit Freunden: Tisch fuer zwei ohne Bot, im Wartebereich die Einladung. */
  const mitFreunden = useCallback((): Promise<void> => tischAufmachen(false), [tischAufmachen]);

  const brichAb = useCallback((): void => {
    const id = tischId;
    setSucht(false);
    setTischId(null);
    if (id) void api.leaveTable(id).catch(() => {});
    if (startTisch) onBack();
  }, [tischId, startTisch, onBack]);

  /**
   * Zurueck zur Spielauswahl — und dem Server sagen, dass man weg ist.
   *
   * Kein `await`: Zurueck geht es sofort. Ob der Tisch dabei geschlossen wird,
   * entscheidet der Server und nicht der Client.
   */
  const verlasseUndZurueck = useCallback((): void => {
    const id = tischId;
    if (id) void api.leaveTable(id).catch(() => {});
    onBack();
  }, [tischId, onBack]);

  // Auch im Wartebereich weiterzaehlen: Dort steht die Zahl noch einmal, und
  // eine eingefrorene Null waehrend der Suche sieht aus, als suchte man allein.
  useEffect(() => {
    if (sicht) return;
    let lebt = true;
    const hole = (): void => {
      void api
        .aktiveSpieler('eiland')
        .then((antwort) => {
          if (lebt) setAktiv(antwort.aktiv);
        })
        .catch(() => {
          /* Die Zahl ist Beiwerk. Ein Fehlversuch darf das Menue nicht stoeren. */
        });
    };
    hole();
    const takt = window.setInterval(hole, 5000);
    return () => {
      lebt = false;
      window.clearInterval(takt);
    };
  }, [sicht !== null]);

  // -------------------------------------------------------------------------
  // Ziehen
  // -------------------------------------------------------------------------

  /**
   * Der abgeschickte Zettel, auf dessen Antwort wir warten — samt der
   * Revision, die dabei galt.
   *
   * Er sperrt nur den ABSENDEKNOPF, nicht mehr die Karte: Gewaehlt wird
   * seitdem bei uns (siehe Karte), und erst der fertige Zettel geht ueber die
   * Leitung. Vorher war jedes einzelne Feld ein Gang zum Server, und wer sechs
   * Felder hatte, wartete sechsmal.
   */
  const [gesendet, setGesendet] = useState<{ revision: number } | null>(null);
  const revision = tisch.view?.revision ?? -1;
  useEffect(() => {
    setGesendet((alt) => (alt && revision > alt.revision ? null : alt));
  }, [revision]);

  /**
   * Die Notbremse zur Sperre.
   *
   * Die Sperre oben loest sich nur bei einer NEUEN Revision — und genau die
   * bleibt aus, wenn der Server die Aktion als wirkungslos verwirft (siehe
   * `act` in runtime/party.ts) oder die Nachricht unterwegs verlorengeht. Ohne
   * diesen Wecker bliebe der Knopf dann fuer immer tot; nach fuenf Minuten
   * ohne Zug gilt man als ausgestiegen, und der Tisch loest sich auf. Genau
   * das ist einmal passiert.
   */
  useEffect(() => {
    if (!gesendet) return;
    const wecker = window.setTimeout(() => setGesendet(null), SPERRE_MAX_MS);
    return () => window.clearTimeout(wecker);
  }, [gesendet]);

  const binDabei = sicht !== null && !sicht.fertig && eigenerSitz >= 0;
  const binBereit = sicht?.bereit[eigenerSitz] === true;
  const darfPlanen = binDabei && !binBereit;

  // Die Runde geht mit: Kommt der Zettel erst nach der Rundenfrist an, gilt er
  // nicht für die nächste.
  const runde = sicht?.runde;
  const gibAb = useCallback(
    (felder: readonly number[]): void => {
      if (!darfPlanen || gesendet !== null) return;
      setGesendet({ revision });
      tisch.send({ typ: 'plan', felder: [...felder], runde });
    },
    [darfPlanen, gesendet, revision, runde, tisch],
  );

  // -------------------------------------------------------------------------
  // Mitspieler suchen
  // -------------------------------------------------------------------------

  /** Unter jedem Knopf im Fuss: wie viele gerade Eiland spielen. */
  const spielerZeile = (
    <p className="hb-klein">
      {aktiv === null
        ? tf('eiland.spielerGerade.mehr', { n: '…' })
        : tn('eiland.spielerGerade', aktiv)}
    </p>
  );

  if (!tischId && suchstand) {
    return (
      <SpielRahmen
        gameId="eiland"
        titel={t('eiland.suche.titel')}
        unter={t('eiland.suche.unter')}
        akzent={AKZENT}
        onBack={brichSucheAb}
        zurueckText={t('eiland.suche.abbrechen')}
        fuss={
          <>
            <button type="button" className="hb-kn is-blau is-breit" onClick={brichSucheAb}>
              {t('eiland.abbrechen')}
            </button>
            {spielerZeile}
          </>
        }
      >
        <div className="spe-warten">
          {/* Geschätzt statt heruntergezählt (Robin, 06.12.2026): Die Suche endet nach 10–20 s, gezeigt werden „~30 s“ — eine Schätzung, kein Wecker. */}
          <p className="spe-countdown" aria-label={t('einstieg.suche.schaetzungLang')}>
            {t('einstieg.suche.schaetzung')}
          </p>
          <p className="spe-text">
            {/* Keine Zahl, keine KI (Robin, 06.12.2026) — siehe SuchWarten. */}
            {t('einstieg.suche.laeuft')}
          </p>
          <div className="spe-lauf" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      </SpielRahmen>
    );
  }

  // -------------------------------------------------------------------------
  // Menue
  // -------------------------------------------------------------------------

  if (!tischId) {
    /*
     * Der Spieleinstieg wie bei Farbduell (28.11.2026): Spielart-Karten,
     * darunter Quick-Play in Gold, Gegen Bots und Mit Freunden in Blau — alle
     * drei mit der gewaehlten Spielart. Die Karten nur, wenn es etwas zu
     * waehlen gibt: Eine einzelne Karte, die schon gewaehlt ist, ist keine
     * Auswahl, sondern ein Kasten, der fragt, ob man etwas uebersehen hat.
     */
    const unterQuick = quickplayUnter('eiland', art);
    return (
      <SpielRahmen
        gameId="eiland"
        titel="Eiland"
        unter={t('eiland.menue.unter')}
        akzent={AKZENT}
        onBack={onBack}
        zurueckText={t('eiland.zurueckZurSpielseite')}
        uebersicht="eiland"
        fuss={
          <>
            <button
              type="button"
              className="hb-kn is-gold is-haupt is-breit spe-kn-unter"
              data-einstieg="quickplay"
              onClick={() => void starteSuche()}
              disabled={sucht || spielartwahl.spielarten === null}
            >
              {t('einstieg.quickplay')}
              {unterQuick && <small>{unterQuick}</small>}
            </button>
            {/* Nebeneinander wie im Spieleinstieg der Lobby-Spiele: Die Karten darueber sind der Inhalt. */}
            <div className="hb-knopfreihe">
              <button
                type="button"
                className="hb-kn is-blau"
                data-einstieg="bots"
                onClick={() => void gegenKi()}
                disabled={sucht}
              >
                {t('einstieg.bots')}
              </button>
              <button
                type="button"
                className="hb-kn is-blau"
                data-einstieg="freunde"
                onClick={() => void mitFreunden()}
                disabled={sucht}
              >
                {t('einstieg.freunde')}
              </button>
            </div>
            {spielerZeile}
          </>
        }
      >
        <p className="spe-text">{t('eiland.menue.text')}</p>
        {fehler && <p className="hb-fehler">{fehler}</p>}
        {spielartwahl.spielarten && spielartwahl.spielarten.length > 1 && (
          <SpielAbschnitt titel={t('einstieg.spielart')}>
            <SpielartKarten
              gameId="eiland"
              spielarten={spielartwahl.spielarten}
              gewaehlt={art?.id ?? null}
              onWahl={spielartwahl.waehle}
            />
          </SpielAbschnitt>
        )}
        <SpielAbschnitt titel={t('eiland.anleitung')}>
          <div className="hb-liste">
            <button type="button" className="spe-zeile" onClick={() => setRegelnOffen(true)}>
              <span>
                <strong>{t('eiland.anleitung.titel')}</strong>
                <small>{t('eiland.anleitung.unter')}</small>
              </span>
              <span className="hb-pf" aria-hidden="true">
                ›
              </span>
            </button>
          </div>
        </SpielAbschnitt>
        {regelnOffen && (
          <HbBlatt titel={t('eiland.anleitung.titel')} onClose={() => setRegelnOffen(false)}>
            <div className="spe-regeltext">
              <Regeltext />
            </div>
          </HbBlatt>
        )}
      </SpielRahmen>
    );
  }

  // -------------------------------------------------------------------------
  // Tisch wird aufgebaut
  // -------------------------------------------------------------------------

  if (!sicht) {
    if (tisch.table?.status !== 'waiting') {
      return <TischVerbindet fehler={tisch.error} erneut={tisch.reconnect} zurueck={brichAb} />;
    }
    const besetzt = (tisch.table?.seats ?? []).filter((platz) => platz.accountId).length;
    return (
      <SpielRahmen
        gameId="eiland"
        titel={t('eiland.aufbau.titel')}
        unter="Eiland"
        akzent={AKZENT}
        onBack={brichAb}
        zurueckText={t('eiland.abbrechen')}
        fuss={
          <>
            <button type="button" className="hb-kn is-blau is-breit" onClick={brichAb}>
              {t('eiland.abbrechen')}
            </button>
            {spielerZeile}
          </>
        }
      >
        <div className="spe-warten">
          <p className="spe-text">
            {tisch.status === 'open'
              ? tf('eiland.aufbau.besetzt', { besetzt, plaetze: tisch.table?.seats.length ?? 2 })
              : t('eiland.aufbau.verbindung')}
          </p>
          <div className="spe-lauf" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <GastHinweis sitze={tisch.table?.seats ?? []} className="spe-text" />
        </div>
        {freundeTisch !== null && freundeTisch === tischId && <Einladung spiel="eiland" tischId={tischId} neu />}
      </SpielRahmen>
    );
  }

  // Die Plattform hat abgebrochen, das Modul weiss davon nichts: kein Sieger,
  // und jeder weitere Zettel wuerde abgelehnt.
  const ende = partieEnde(tisch.view, sicht.fertig, tisch.table);
  if (ende.abgebrochen && tisch.view) {
    return (
      <AbbruchEnde
        view={tisch.view}
        party={tisch.party}
        table={tisch.table}
        grund={ende.grund}
        runden={sicht.runde - 1}
        onLeave={verlasseUndZurueck}
      />
    );
  }

  // -------------------------------------------------------------------------
  // Karte
  // -------------------------------------------------------------------------

  return (
    <Karte
      sicht={sicht}
      eigenerSitz={eigenerSitz}
      sitze={tisch.table?.seats ?? tisch.party?.seats ?? []}
      // Die Rundenfrist (`phaseMs` des Moduls). `turnDeadline` nur als
      // Rueckfall: Es nennt den Sitz aus `currentActor` und faellt bei jeder
      // Abgabe zurueck — fuer einen gleichzeitigen Zug ist es die falsche Uhr.
      frist={tisch.view?.phaseDeadline ?? tisch.view?.turnDeadline ?? null}
      darfPlanen={darfPlanen}
      wartet={gesendet !== null}
      onAbgeben={gibAb}
      onVerlassen={verlasseUndZurueck}
    />
  );
}

// ---------------------------------------------------------------------------
// Die Karte
// ---------------------------------------------------------------------------

interface SitzZeile {
  seat: number;
  displayName: string | null;
  avatarUrl: string | null;
  isBot: boolean;
  /**
   * Getragener Skin (`skin-<figur>`) oder null fuer den Grundpinguin. Fehlt
   * das Feld ganz, ist es ein Server von vorher — dann der Buchstabe.
   */
  skin?: string | null;
}

/**
 * Was die Gesten sich merken, solange ein Finger auf der Karte liegt. Die
 * Rechnung dazu steht in minispiele/eiland/gesten.ts — hier nur, was an den
 * Zeiger gebunden ist.
 */
interface Geste {
  readonly pointerId: number;
  readonly modus: Modus;
  /** Zuletzt betretene Zelle (Anzeigeindex): Jede wirkt nur einmal je Betreten. */
  zelle: number;
  /** Das Feld (Platz), das der Tipp meint — fuer Tipp, Halten und den Wischbeginn. */
  readonly start: number;
  /** Gewischt oder gehalten: Dann ist das Loslassen kein Tipp mehr. */
  bewegt: boolean;
  /** Wecker fuers Gedrueckthalten, solange er laeuft. */
  halt: number | null;
}

export function Karte({
  sicht,
  eigenerSitz,
  sitze,
  frist,
  darfPlanen,
  wartet,
  onAbgeben,
  onVerlassen,
}: {
  sicht: EilandSicht;
  eigenerSitz: number;
  sitze: readonly SitzZeile[];
  /** Ende der Rundenfrist (Serverzeit in ms) oder null. */
  frist: number | null;
  darfPlanen: boolean;
  wartet: boolean;
  onAbgeben: (felder: readonly number[]) => void;
  onVerlassen: () => void;
}): React.JSX.Element {
  const plaetze = sicht.spalten * sicht.zeilen;
  /**
   * Wer spielt, sitzt unten links.
   *
   * Sitz 1 startet in der Ecke oben rechts (startEcke im Modul). Statt die
   * Karte fuer ihn anders zu bauen — was eine Regel im Client waere —, wird sie
   * nur GEDREHT: Platz n von hinten gezaehlt. Eine Drehung um 180 Grad bildet
   * die Ecke oben rechts auf unten links ab, und weil sie Zeilen wie Spalten
   * spiegelt, bleiben alle Nachbarschaften erhalten. Dass die Karte selbst
   * punktsymmetrisch ist, macht die Drehung sogar unsichtbar.
   */
  const gedreht = eigenerSitz === 1;
  const platzVon = (i: number): number => (gedreht ? plaetze - 1 - i : i);

  const gegner = Object.keys(sicht.punkte)
    .map(Number)
    .filter((s) => s !== eigenerSitz);
  const gegnerSitz = gegner[0] ?? (eigenerSitz === 0 ? 1 : 0);

  /**
   * Der Zettel, der noch bei uns liegt: wie viele Kacheln auf welchem Feld
   * (Gebote-Modell seit dem 06.12.2026, siehe minispiele/eiland/zettel.ts).
   *
   * Der ganze Zug wird hier zusammengestellt und erst am Ende abgeschickt —
   * ein Umlauf je Runde statt einem je Kachel. Wohin man legen darf, rechnet
   * der Bildschirm NICHT aus: Die Ziele stehen fertig in der Sicht
   * (`waehlbar`, `angreifbar`, `verstaerkbar`), und der Server prueft den
   * Zettel ohnehin noch einmal. Bis zum 06.12. stand hier eine eigene
   * Randrechnung (`waehlbarMit`) — mit dem Gebote-Modell haette sie Ketten
   * erlaubt, die der Server abweist.
   *
   * Er steht ZWEIMAL: als Zustand fuers Zeichnen und als Ref fuer die
   * Zeigergesten. Beim Wischen kommen mehrere Bewegungen an, bevor React
   * einmal gezeichnet hat — wer da aus dem Zustand liest, sieht den Zettel
   * von vor drei Feldern und legt dreimal auf dasselbe. Die Ref ist die
   * Wahrheit waehrend der Geste, der Zustand ihr Abbild.
   */
  const [zettel, setZettelZustand] = useState<Zettel>(LEER);
  const zettelRef = useRef<Zettel>(LEER);
  const setzeZettel = (neu: Zettel): void => {
    zettelRef.current = neu;
    setZettelZustand(neu);
  };
  const geste = useRef<Geste | null>(null);
  const karteRef = useRef<HTMLDivElement>(null);
  const flugRef = useRef<HTMLDivElement>(null);
  const beendeGeste = (): void => {
    const g = geste.current;
    if (g?.halt !== null && g?.halt !== undefined) window.clearTimeout(g.halt);
    geste.current = null;
  };
  /*
   * Neue Runde, leerer Zettel. Am RUNDENZAEHLER aufgehaengt und nicht am
   * Sichten-Objekt: Ein Effekt mit dem Objekt in der Abhaengigkeitsliste
   * liefe bei jedem Serverfunk neu und wuerde den halbfertigen Zettel
   * mitten im Ueberlegen wegwerfen.
   */
  useEffect(() => {
    zettelRef.current = LEER;
    setZettelZustand(LEER);
    beendeGeste();
  }, [sicht.runde]);
  // Wer mit dem Finger auf der Karte den Tisch verlaesst, laesst nie los: Das
  // Gedrueckthalten nahm sonst nach dem Schliessen noch eine Kachel zurueck.
  useEffect(() => beendeGeste, []);

  const kontingent = sicht.kontingent[eigenerSitz] ?? 1;
  const binBereit = sicht.bereit[eigenerSitz] === true;
  /**
   * Alle Felder, auf die man in dieser Runde legen darf — mit den
   * Kettenfeldern hinter dem, was schon auf dem Zettel steht (`sicht.kette`).
   * Zum Zeichnen aus dem Zustand; waehrend einer Geste zaehlt `zieleJetzt`.
   */
  const ziele = useMemo(() => zieleAus(sicht, zettel), [sicht, zettel]);
  const zieleJetzt = (): Set<number> => zieleAus(sicht, zettelRef.current);
  /**
   * Was ein Wischen belegt: nur EINNEHMEN (Spezifikation E4, „Bedienung").
   * Wer vom eigenen Land aus ueber den Rand wischt, will Land — nicht auf
   * jedes eigene Feld unterwegs eine Verteidigungskachel.
   */
  const einnehmbar = useMemo(() => new Set(sicht.waehlbar), [sicht.waehlbar]);
  /**
   * Einnehmbar MIT Kette: Wer ueber das Randfeld hinaus ins Freie wischt,
   * legt auch auf das Feld dahinter, sobald das vordere auf dem Zettel steht
   * (zweite Regelrunde, 06.12.2026). Nachgeschlagen in der Sicht, aus der
   * Ref — beim Wischen ist der Zustand noch nicht nachgezogen.
   */
  const nimmbar = (platz: number): boolean =>
    einnehmbar.has(platz) || (sicht.kette[platz]?.some((v) => zettelRef.current.has(v)) ?? false);
  /** Nach dem Abgeben zeigt die Karte, was auf dem Zettel steht. */
  const gezeigt = useMemo(() => (binBereit ? ausListe(sicht.wahl) : zettel), [binBereit, sicht.wahl, zettel]);
  const verteilt = summe(zettel);

  // -- Legen -----------------------------------------------------------------

  const aendere = (neu: Zettel | null): boolean => {
    if (neu === null || neu === zettelRef.current) return false;
    // Ein Kettenfeld ohne sein vorderes Feld wiese der Server ab.
    setzeZettel(bereinige(neu, sicht.kette));
    return true;
  };

  const wende = (platz: number, modus: Modus): boolean =>
    modus === 'nehmen'
      ? aendere(lege(zettelRef.current, platz, kontingent, zieleJetzt()))
      : aendere(raeume(zettelRef.current, platz));

  const tippeAuf = (platz: number): void => {
    aendere(tippe(zettelRef.current, platz, kontingent, zieleJetzt()));
  };

  const zuruecksetzen = (): void => {
    setzeZettel(LEER);
  };

  // -- Zeiger ----------------------------------------------------------------

  /**
   * Zeigerlage in Rasterkoordinaten.
   *
   * Aus der Geometrie der Karte gerechnet und nicht aus dem Ziel des
   * Ereignisses: Waehrend einer Geste ist der Zeiger an die Karte gebunden
   * (setPointerCapture), und das Ziel ist dann immer die Karte selbst. Rand
   * und Fuge sind je 1 px (siehe .ei-karte), ein Rasterschritt ist Feld plus
   * Fuge — bei einer 1-px-Fuge liegt die Fuge rechnerisch beim Feld davor,
   * was niemand merkt.
   */
  const rasterPunkt = (ev: { clientX: number; clientY: number }): Punkt | null => {
    const el = karteRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    const schrittX = (rect.width - 1) / sicht.spalten;
    const schrittY = (rect.height - 1) / sicht.zeilen;
    return { u: (ev.clientX - rect.left - 1) / schrittX, v: (ev.clientY - rect.top - 1) / schrittY };
  };

  /**
   * Die Geste auf jede betretene Zelle anwenden — die Rechnung des Weges
   * steht in gesten.ts, hier nur die Anbindung an Zettel und Drehung.
   */
  const wandere = (von: number, nach: number, modus: Modus): void => {
    const taugt = (zelle: number): boolean => {
      const platz = platzVon(zelle);
      return modus === 'nehmen'
        ? nimmbar(platz) && !zettelRef.current.has(platz)
        : zettelRef.current.has(platz);
    };
    laufe(von, nach, sicht.spalten, taugt, (zelle) => {
      if (taugt(zelle)) wende(platzVon(zelle), modus);
    });
  };

  const beiZeigerAb = (ev: React.PointerEvent<HTMLDivElement>): void => {
    if (!darfPlanen || wartet || geste.current) return;
    if (ev.button !== 0) return;
    const p = rasterPunkt(ev);
    if (!p) return;
    const unter = zelleVon(sicht, p);
    if (unter === null) return;
    // Kein Fokusrahmen, kein Textmarkieren — und keine Maus-Ersatzereignisse.
    ev.preventDefault();
    try {
      ev.currentTarget.setPointerCapture(ev.pointerId);
    } catch {
      /*
       * Kein aktiver Zeiger unter dieser Kennung (der Browser hat ihn schon
       * losgelassen, oder das Ereignis kam aus einer Pruefung). Ohne Bindung
       * endet ein Wischen am Rand der Karte — der Tipp selbst gilt trotzdem.
       */
    }
    const jetzt = zettelRef.current;
    const voll = summe(jetzt) >= kontingent;
    const zelle = treffer(sicht, ziele, new Set(jetzt.keys()), voll, platzVon, p, unter);
    const platz = platzVon(zelle);
    /*
     * Ein Wischen, das auf einem belegten Feld beginnt, waehrend alles
     * verteilt ist, raeumt ab — genau das, was ein Tipp dort taete. Sonst
     * legt es. So tut die Geste am Startfeld dasselbe wie ein Tipp.
     */
    const modus: Modus = voll && jetzt.has(platz) ? 'lassen' : 'nehmen';
    const g: Geste = { pointerId: ev.pointerId, modus, zelle, start: platz, bewegt: false, halt: null };
    /*
     * Gedrueckthalten nimmt eine Kachel zurueck (E4: „ein einfacher Weg zum
     * Verringern"). Ein kurzes Zucken in der Hand bestaetigt es, weil der
     * Finger genau das Feld verdeckt, auf dem es passiert.
     */
    if (jetzt.has(platz)) {
      g.halt = window.setTimeout(() => {
        if (geste.current !== g || g.bewegt) return;
        g.halt = null;
        g.bewegt = true;
        if (aendere(weniger(zettelRef.current, platz))) fuehlen('tick');
      }, HALTEN_MS);
    }
    geste.current = g;
  };

  const beiZeigerZug = (ev: React.PointerEvent<HTMLDivElement>): void => {
    const g = geste.current;
    if (!g || g.pointerId !== ev.pointerId) return;
    const p = rasterPunkt(ev);
    if (!p) return;
    const zelle = zelleVon(sicht, p);
    if (zelle === null || zelle === g.zelle) return;
    if (!g.bewegt) {
      // Aus dem Tipp wird ein Wischen: Das Startfeld zaehlt mit.
      g.bewegt = true;
      if (g.halt !== null) window.clearTimeout(g.halt);
      g.halt = null;
      const taugt =
        g.modus === 'nehmen'
          ? nimmbar(g.start) && !zettelRef.current.has(g.start)
          : zettelRef.current.has(g.start);
      if (taugt) wende(g.start, g.modus);
    }
    wandere(g.zelle, zelle, g.modus);
    g.zelle = zelle;
  };

  const beiZeigerAuf = (ev: React.PointerEvent<HTMLDivElement>): void => {
    const g = geste.current;
    if (!g || g.pointerId !== ev.pointerId) return;
    beendeGeste();
    // Ein Tipp wirkt beim Loslassen — erst dann steht fest, dass es kein
    // Wischen und kein Halten war.
    if (!g.bewegt) tippeAuf(g.start);
  };

  const beiZeigerAbbruch = (ev: React.PointerEvent<HTMLDivElement>): void => {
    const g = geste.current;
    if (!g || g.pointerId !== ev.pointerId) return;
    beendeGeste();
  };

  /**
   * Tastatur: Leertaste oder Eingabe auf einem Feld. Ein Klick, der von
   * einem Zeiger kommt, traegt `detail >= 1` und ist oben schon erledigt —
   * ihn hier noch einmal auszuwerten hiesse, jedes Feld zweimal zu schalten.
   */
  const beiKlick = (ev: React.MouseEvent<HTMLButtonElement>, platz: number): void => {
    if (ev.detail !== 0) return;
    if (!darfPlanen || wartet) return;
    tippeAuf(platz);
  };

  // -- Aufloesung (E7) ---------------------------------------------------------

  /**
   * Die Aufloesung der letzten Runde als kurze Schau (E7): Die gesetzten
   * Kacheln fliegen von den Zaehlern im Kopf auf ihre Felder, wo zwei
   * Farben aufeinandertreffen, ringen sie, dann schlaegt jedes Feld um.
   * Alle Felder ZUGLEICH — nacheinander dauerte es bei zehn Gefechten zu
   * lange, und gleichzeitig gezogen wurde ja auch.
   *
   * Waehrend Flug und Ringen zeigt die Karte den Stand VOR der Aufloesung
   * (`letzte.felder[].vorher`); die Sicht hat da schon den neuen. Ohne das
   * stuende das Ergebnis auf dem Feld, bevor die Kachel ankommt.
   *
   * Am RUNDENZAEHLER der Meldung aufgehaengt, nicht an der Sicht: Sie kommt
   * bei jedem Serverfunk neu, die Runde nur einmal je Aufloesung. Und die
   * Meldung, die beim Oeffnen schon da ist, wird nicht noch einmal
   * vorgespielt — wer zurueckkommt, will die Karte sehen.
   */
  const letzteRunde = sicht.letzte?.runde ?? -1;
  const ersteMeldung = useRef(letzteRunde);
  const [schau, setSchau] = useState<{ runde: number; phase: 'flug' | 'ergebnis' } | null>(null);
  const aufloesung = useMemo(() => schauVon(sicht.letzte), [sicht.letzte]);
  /*
   * Vor dem Zeichnen (useLayoutEffect): Sonst stuende fuer einen Bildwechsel
   * schon der neue Stand auf der Karte, und dann spraenge sie zurueck.
   */
  useLayoutEffect(() => {
    if (letzteRunde < 0 || letzteRunde === ersteMeldung.current || aufloesung.felder.length === 0) {
      setSchau(null);
      return;
    }
    const ruhig =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (ruhig) {
      setSchau({ runde: letzteRunde, phase: 'ergebnis' });
      const w = window.setTimeout(() => setSchau(null), ERGEBNIS_MS);
      return () => window.clearTimeout(w);
    }
    setSchau({ runde: letzteRunde, phase: 'flug' });
    const wecker = [
      window.setTimeout(() => setSchau({ runde: letzteRunde, phase: 'ergebnis' }), aufloesung.umschlagMs),
      window.setTimeout(() => setSchau(null), aufloesung.umschlagMs + ERGEBNIS_MS),
    ];
    if (aufloesung.ringen) wecker.push(window.setTimeout(() => fuehlen('kampf'), aufloesung.landungMs));
    return () => {
      for (const w of wecker) window.clearTimeout(w);
    };
  }, [letzteRunde]);
  const zeigtVorher = schau?.phase === 'flug' && schau.runde === letzteRunde;
  const zeigtErgebnis = schau?.phase === 'ergebnis' && schau.runde === letzteRunde;

  /**
   * Die fliegenden Kacheln und die Funken beim Ringen.
   *
   * Es sind Elemente auf der Flugbuehne, ueber die Web-Animations-
   * Schnittstelle bewegt und danach entfernt: kein Zustand, keine Uhr, und
   * ein neuer Rundruf mitten im Flug raeumt ueber den Aufraeumer alles ab.
   */
  useEffect(() => {
    const buehne = flugRef.current;
    const karte = karteRef.current;
    if (!buehne || !karte || !zeigtVorher) return;
    // Layout-Pixel: Die Flugkacheln stehen im (am PC gezoomten) Baum.
    const wurzel = rechteckImLayout(buehne);
    /*
     * Woher eine Kachel kommt: die EIGENEN von unten, aus dem Vorrat in der
     * Fussleiste — von dort hat man sie ja gelegt —, die des Gegners von oben,
     * von seinem Kopf. Bis zum 06.12.2026 kamen beide aus dem Kopf, und dort
     * stehen beide Spieler nebeneinander: Man sah nicht, welche Seite kommt.
     */
    const startVon = (sitz: number): DOMRect | undefined => {
      if (sitz === eigenerSitz) {
        const vorratEl = document.querySelector('.ei-fuss .ei-rest');
        const vorrat = vorratEl ? rechteckImLayout(vorratEl) : undefined;
        if (vorrat && vorrat.width > 0) return vorrat;
        // Am Ende steht kein Vorrat mehr da: dann von der unteren Kante.
        return new DOMRect(wurzel.left + wurzel.width / 2 - 20, wurzel.bottom - 40, 40, 40);
      }
      const kopf =
        document.querySelector('.ei-spieler:not([data-eigen]) .ei-portrait') ??
        document.querySelector('.ei-spieler:not([data-eigen]) .ei-punkte');
      return kopf ? rechteckImLayout(kopf) : undefined;
    };
    const gestartet: Animation[] = [];
    const wecker: number[] = [];
    /**
     * Ein Element auf die Buehne, das nach seiner Animation von selbst geht.
     *
     * Im Hintergrund-Tab laeuft die Animation nicht an und `onfinish` kommt
     * nie — das Element bliebe als Fleck liegen, bis die naechste Runde
     * aufraeumt. Deshalb ein Wecker als zweiter Weg hinaus.
     */
    const auftritt = (
      element: HTMLElement,
      bilder: Keyframe[],
      takt: { duration: number; delay: number; easing: string },
    ): void => {
      // Ohne Web-Animations (aeltere Browser, die Pruefumgebung) bleibt die
      // Buehne leer — das Ringen und Umschlagen der Felder laeuft trotzdem.
      if (typeof element.animate !== 'function') return;
      buehne.appendChild(element);
      const lauf = element.animate(bilder, { ...takt, fill: 'backwards' });
      lauf.onfinish = () => element.remove();
      wecker.push(window.setTimeout(() => element.remove(), takt.delay + takt.duration + 250));
      gestartet.push(lauf);
    };
    for (const feld of aufloesung.felder) {
      const knopf = karte.children[gedreht ? plaetze - 1 - feld.platz : feld.platz];
      if (!(knopf instanceof HTMLElement)) continue;
      const ziel = rechteckImLayout(knopf);
      const x1 = ziel.left - wurzel.left;
      const y1 = ziel.top - wurzel.top;
      const kante = ziel.width * 0.46;
      let j = 0;
      for (const flug of feld.fluege) {
        const von = startVon(flug.sitz);
        if (!von) continue;
        const kachel = document.createElement('span');
        kachel.className = 'ei-flug';
        kachel.style.width = `${kante}px`;
        kachel.style.height = `${kante}px`;
        kachel.style.background = gebietsfarbe(flug.sitz);
        const x0 = von.left + von.width / 2 - kante / 2 - wurzel.left;
        const y0 = von.top + von.height / 2 - kante / 2 - wurzel.top;
        // Mehrere Kacheln landen leicht versetzt: drei auf einem Feld sollen
        // als drei zu sehen sein, nicht als eine.
        const versatz = (j % 3) - 1;
        j++;
        const xz = x1 + ziel.width / 2 - kante / 2 + versatz * kante * 0.42;
        const yz = y1 + ziel.height / 2 - kante / 2 + (versatz === 0 ? 0 : kante * 0.18);
        kachel.style.transform = `translate(${x0}px, ${y0}px) scale(0.6)`;
        auftritt(
          kachel,
          [
            { transform: `translate(${x0}px, ${y0}px) scale(0.6)`, opacity: 0.95 },
            { transform: `translate(${xz}px, ${yz}px) scale(1)`, opacity: 1, offset: 0.82 },
            { transform: `translate(${xz}px, ${yz}px) scale(0.7)`, opacity: 0 },
          ],
          { duration: FLUG_MS, delay: flug.ab, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        );
      }
      if (!feld.ringen) continue;

      /*
       * Kleine Zusammenstoesse, solange die Farben ringen: wenige Funken in
       * beiden Farben, eher Splitter als Feuerwerk — zehn Gefechte zugleich
       * sollen nicht nach Silvester aussehen.
       */
      const mitteX = x1 + ziel.width / 2;
      const mitteY = y1 + ziel.height / 2;
      const farben = feld.ringen.map(gebietsfarbe);
      const anzahl = FUNKEN_JE_FARBE * farben.length;
      for (let f = 0; f < anzahl; f++) {
        const funke = document.createElement('span');
        funke.className = 'ei-funke';
        const groesse = ziel.width * (0.1 + Math.random() * 0.08);
        funke.style.width = `${groesse}px`;
        funke.style.height = `${groesse}px`;
        funke.style.background = farben[f % farben.length] ?? farben[0]!;
        const winkel = (f / anzahl) * Math.PI * 2 + Math.random() * 0.8;
        const weite = ziel.width * (0.45 + Math.random() * 0.4);
        const sx = mitteX - groesse / 2;
        const sy = mitteY - groesse / 2;
        const ex = sx + Math.cos(winkel) * weite;
        const ey = sy + Math.sin(winkel) * weite + ziel.height * 0.15;
        funke.style.transform = `translate(${sx}px, ${sy}px)`;
        auftritt(
          funke,
          [
            { transform: `translate(${sx}px, ${sy}px) scale(1)`, opacity: 0 },
            { transform: `translate(${sx}px, ${sy}px) scale(1.1)`, opacity: 1, offset: 0.08 },
            { transform: `translate(${ex}px, ${ey}px) scale(0.2)`, opacity: 0 },
          ],
          {
            duration: FUNKEN_MS + Math.random() * 200,
            // Ueber die ganze Ringzeit verteilt: Es kracht mehrmals, nicht einmal.
            delay: aufloesung.landungMs + Math.random() * RINGEN_MS * 0.7,
            easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
          },
        );
      }
    }
    return () => {
      for (const flug of gestartet) flug.cancel();
      for (const w of wecker) window.clearTimeout(w);
      buehne.replaceChildren();
    };
  }, [zeigtVorher, letzteRunde]);

  // -- Automatisches Ende (E2) -----------------------------------------------

  /**
   * Wenn niemand mehr etwas vom anderen erreicht, verteilt das Modul den
   * Rest (`autoEnde`, mit Welle je Feld). Hier laeuft die Welle sichtbar
   * ueber die Karte, wie im Farbduell: Wellen nacheinander, dazu ein
   * Rumpeln in der Hand und ein kurzes Beben der Karte. Bis die Welle ein
   * Feld erreicht, zeigt es seinen Stand von vorher (frei).
   */
  const autoEnde = sicht.fertig ? (sicht.autoEnde ?? []) : [];
  const letzteWelle = autoEnde.reduce((m, f) => Math.max(m, f.welle), 0);
  const [welleBis, setWelleBis] = useState(Number.POSITIVE_INFINITY);
  const welleVon = useMemo(() => new Map(autoEnde.map((f) => [f.platz, f.welle])), [sicht.autoEnde, sicht.fertig]);
  useLayoutEffect(() => {
    if (letzteWelle === 0) {
      setWelleBis(Number.POSITIVE_INFINITY);
      return;
    }
    const ruhig =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (ruhig) return;
    setWelleBis(0);
    rumpeln(letzteWelle * WELLE_MS + 300, 0.9);
    const wecker: number[] = [];
    for (let w = 1; w <= letzteWelle; w++) wecker.push(window.setTimeout(() => setWelleBis(w), w * WELLE_MS));
    wecker.push(window.setTimeout(() => setWelleBis(Number.POSITIVE_INFINITY), letzteWelle * WELLE_MS + 400));
    return () => {
      for (const w of wecker) window.clearTimeout(w);
    };
  }, [letzteWelle]);
  const bebt = letzteWelle > 0 && Number.isFinite(welleBis);

  /*
   * Fuer die Zeichnung des Gelaendes: was an einer ANGEZEIGTEN Stelle liegt
   * (die Drehung steckt darin) und wohin ein Fluss laeuft. Nur Zeichnung,
   * keine Regel — siehe minispiele/eiland/gelaendeart.ts.
   */
  const artAn = (zeile: number, spalte: number): number | null | undefined => {
    if (zeile < 0 || spalte < 0 || zeile >= sicht.zeilen || spalte >= sicht.spalten) return undefined;
    return sicht.gelaende[platzVon(zeile * sicht.spalten + spalte)];
  };
  const flussRichtung = (platz: number): number => {
    const roh = sicht.flussRichtungen[platz] ?? 0;
    return gedreht ? dreheRichtungen(roh) : roh;
  };

  const offen = Math.max(0, kontingent - verteilt);
  /** Leer, teils, voll — die Ampel des Abgabeknopfs. */
  const stand = verteilt === 0 ? 'leer' : offen === 0 ? 'voll' : 'teils';
  const vorherVon = zeigtVorher ? new Map(aufloesung.felder.map((f) => [f.platz, f])) : null;
  const ergebnisVon = zeigtErgebnis ? new Map(aufloesung.felder.map((f) => [f.platz, f.ergebnis])) : null;
  const schauVonPlatz = useMemo(
    () => new Map((sicht.letzte?.felder ?? []).map((f) => [f.platz, f])),
    [sicht.letzte],
  );
  const neutralAmEnde = useMemo(() => new Set(sicht.autoEndeNeutral ?? []), [sicht.autoEndeNeutral]);
  const zeile = (sitz: number): SitzZeile | undefined => sitze.find((s) => s.seat === sitz);
  /*
   * Pinguine wie an den Kartentischen und im Farbduell: Menschen tragen ihren
   * Skin, Bots eine Figur, die am Tisch noch niemand traegt — so sitzt einem
   * nie der eigene Pinguin gegenueber.
   */
  const figuren = useMemo(() => figurenAmTisch(sitze), [sitze]);
  const bildVon = (sitz: number): { portrait: string } | { buchstabe: string } => {
    const z = zeile(sitz);
    const figur = figuren.get(sitz);
    if (z && figur && (z.isBot || z.skin !== undefined)) return { portrait: portraitVon(figur) };
    // Ein Server von vorher schickt kein Skin-Feld: dann der Anfangsbuchstabe
    // des ECHTEN Namens — nicht „D" wie „Du".
    return { buchstabe: ((z?.displayName ?? '?')[0] ?? '?').toUpperCase() };
  };

  const rundenfrist = useRundenfrist(sicht.fertig ? null : frist);
  /*
   * Die letzten Sekunden ticken leicht in der Hand — nur bei dem, der noch
   * planen darf. Wer abgegeben hat, wartet nur noch, dem tickt nichts.
   */
  const restSekunden = rundenfrist === null ? null : Math.ceil(rundenfrist.restMs / 1000);
  useEffect(() => {
    if (!darfPlanen || restSekunden === null) return;
    if (restSekunden > 0 && restSekunden <= TICK_AB_S) fuehlen('tick');
  }, [restSekunden, darfPlanen]);
  const knapp = restSekunden !== null && restSekunden <= KNAPP_AB_S;

  return (
    <main className="ei-seite ei-tisch">
      <div className="ei-kopf">
        <button
          className="ei-zurueck ei-zurueck-tisch"
          type="button"
          onClick={onVerlassen}
          aria-label={t('eiland.zurueck')}
        >
          ←
        </button>
        <div className="ei-stand">
          <Spielerstand
            sitz={eigenerSitz}
            zeile={zeile(eigenerSitz)}
            bild={bildVon(eigenerSitz)}
            sicht={sicht}
            frist={rundenfrist}
            knapp={knapp}
            eigen
          />
          {/* Nur die Zahl (E11): Dass oben in der Mitte die Runde steht, liest
              man nach dem ersten Wechsel von selbst. */}
          <span className="ei-runde" aria-label={tf('eiland.runde.aria', { n: sicht.runde })}>
            {sicht.runde}
          </span>
          <Spielerstand
            sitz={gegnerSitz}
            zeile={zeile(gegnerSitz)}
            bild={bildVon(gegnerSitz)}
            sicht={sicht}
            frist={rundenfrist}
            knapp={knapp}
          />
        </div>
      </div>

      <div className="ei-karte-huelle">
        {/*
          Die Karte nimmt die Zeiger selbst entgegen, nicht die Felder: Nur so
          laeuft ein Wischen ueber Feldgrenzen hinweg, und nur so kann ein Tipp
          ein NACHBARFELD meinen (siehe treffer). Die Felder bleiben Knoepfe —
          fuer Tastatur und Vorlesegeraet.
        */}
        <div
          ref={karteRef}
          className="ei-karte"
          data-bebt={bebt ? '' : undefined}
          style={{ gridTemplateColumns: `repeat(${sicht.spalten}, 1fr)` }}
          onPointerDown={beiZeigerAb}
          onPointerMove={beiZeigerZug}
          onPointerUp={beiZeigerAuf}
          onPointerCancel={beiZeigerAbbruch}
          onLostPointerCapture={beiZeigerAbbruch}
        >
          {Array.from({ length: plaetze }, (_, i) => {
            const platz = platzVon(i);
            const art = sicht.gelaende[platz] ?? null;
            const gelaende = gelaendeArt(art);
            /*
             * Der Stand, den das Feld ZEIGT: waehrend der Schau der von vor
             * der Aufloesung, waehrend der Welle am Ende frei, bis sie das
             * Feld erreicht — sonst der aus der Sicht.
             */
            const frueher = vorherVon?.get(platz)?.vorher;
            const nochFrei = (welleVon.get(platz) ?? 0) > welleBis;
            const besitzer = nochFrei ? null : frueher ? frueher.besitzer : (sicht.besitzer[platz] ?? null);
            const stufe = nochFrei ? 0 : frueher ? frueher.stufe : (sicht.stufe[platz] ?? 0);
            const umkaempft = nochFrei ? false : frueher ? frueher.umkaempft : sicht.umkaempft[platz] === true;
            const neutral = sicht.fertig && !bebt && neutralAmEnde.has(platz);
            /*
             * Waehrend der Schau ist der Zettel schon geleert (neue Runde),
             * das Feld soll aber zeigen, was man gesetzt HATTE: Bis zum
             * 06.12.2026 stand es nach dem Abgeben leer da und wurde erst
             * nach der Schau gefaerbt — das sah kaputt aus. Die Toenung
             * bleibt im Flug; im Ergebnis nur dort, wo das Feld jetzt mir
             * gehoert, damit die Gebietsfarbe darunter einblenden kann
             * (verfestigen). Verloren oder umkaempft: das Ringen erzaehlt es.
             */
            const schaufeld = zeigtVorher || zeigtErgebnis ? schauVonPlatz.get(platz) : undefined;
            const hatteGesetzt = schaufeld ? (schaufeld.gebote[eigenerSitz] ?? 0) : 0;
            const verfestigt = zeigtErgebnis && hatteGesetzt > 0 && schaufeld?.nachher.besitzer === eigenerSitz;
            const gelegt = schaufeld ? 0 : (gezeigt.get(platz) ?? 0);
            const getoent = gelegt > 0 || (zeigtVorher && hatteGesetzt > 0) || verfestigt;
            const preis = sicht.preis[platz] ?? 0;
            const istZiel = darfPlanen && !wartet && ziele.has(platz);
            const kannLegen = istZiel && (verteilt < kontingent || gelegt > 0);
            /*
             * Hervorgehoben wird, was man NEU nehmen kann (frei oder fremd) —
             * nicht das eigene Land, auf das man auch legen darf: Sonst
             * leuchtete jede Runde das ganze Gebiet, und der Rand, um den es
             * geht, verschwaende darin.
             */
            const lockt = kannLegen && gelegt === 0 && verteilt < kontingent && besitzer !== eigenerSitz;
            const ringen = zeigtVorher ? vorherVon?.get(platz)?.ringen : undefined;
            const ergebnis = zeigtErgebnis ? ergebnisVon?.get(platz) : undefined;
            const ornament = sicht.ornament[platz] ?? null;
            const bauwerk = sicht.bauwerk[platz] ?? null;
            // Halbe Bruecke (Baufortschritt): wem sie gehoert, aus der Sicht.
            const bauherr = besitzer === null && !nochFrei ? (sicht.bau[platz] ?? null) : null;
            const stil: React.CSSProperties & Record<`--${string}`, string> = {
              /*
               * Farbe und Verlauf GETRENNT als Langform: Mischt man die
               * Kurzform `background` mit `backgroundImage`, setzt React die
               * Langform hinterher zurueck, und der Verlauf eines umkaempften
               * Feldes war weg (06.12.2026, im Schaukasten gesehen).
               */
              backgroundColor: besitzer !== null ? gebietsfarbe(besitzer) : neutral ? NEUTRAL : undefined,
              // Belegt heisst: in meiner Farbe getoent. Der gelbe Rand im
              // Stylesheet sagt „noch nicht abgeschickt", die Toenung sagt
              // „hier liegt etwas von mir".
              backgroundImage: verfestigt
                ? auswahlton(eigenerSitz)
                : getoent && besitzer !== eigenerSitz
                  ? umkaempft
                    ? `${auswahlton(eigenerSitz)}, ${halbUndHalb(eigenerSitz, gegnerSitz)}`
                    : auswahlton(eigenerSitz)
                  : umkaempft && besitzer === null
                    ? halbUndHalb(eigenerSitz, gegnerSitz)
                    : undefined,
            };
            if (ringen) {
              stil['--ei-a'] = gebietsfarbe(ringen[0]);
              stil['--ei-b'] = gebietsfarbe(ringen[1]);
              stil['--ei-ringen-ab'] = `${aufloesung.landungMs}ms`;
            }
            return (
              <button
                key={platz}
                type="button"
                className="ei-feld"
                /*
                 * Kein `disabled`: Ein abgeschalteter Knopf verschluckt in
                 * manchen Browsern die Zeigerereignisse, die die Karte
                 * darueber auswertet — dann risse jedes Wischen an Wasser
                 * oder Berg ab. Fuer die Tastatur ist ein Feld, auf das man
                 * nichts legen kann, trotzdem keine Schaltflaeche.
                 */
                tabIndex={kannLegen ? 0 : -1}
                aria-disabled={kannLegen ? undefined : true}
                data-art={gelaende}
                data-eigen={besitzer === eigenerSitz ? '' : undefined}
                data-fremd={besitzer !== null && besitzer !== eigenerSitz ? '' : undefined}
                data-stufe={stufe === 2 && besitzer !== null ? '2' : undefined}
                data-umkaempft={umkaempft && besitzer === null ? '' : undefined}
                data-bau={bauherr === null ? undefined : bauherr === eigenerSitz ? 'eigen' : 'fremd'}
                data-neutral={neutral ? '' : undefined}
                data-waehlbar={lockt ? '' : undefined}
                data-gewaehlt={gelegt > 0 && !binBereit ? '' : undefined}
                data-abgegeben={(gelegt > 0 && binBereit) || (zeigtVorher && hatteGesetzt > 0) ? '' : undefined}
                data-verfestigt={verfestigt ? '' : undefined}
                data-ringen={ringen ? '' : undefined}
                data-ergebnis={ergebnis}
                style={stil}
                onClick={(ev) => beiKlick(ev, platz)}
                aria-label={feldName(art, besitzer, eigenerSitz, ornament, bauwerk, {
                  stufe,
                  umkaempft: umkaempft && besitzer === null,
                  bruecke: sicht.bruecke[platz] === true,
                  halbeBruecke: bauherr !== null,
                  gelegt,
                })}
              >
                <Gelaende
                  art={gelaende}
                  platz={platz}
                  ufer={gelaende === 'wasser' ? uferMaske(Math.floor(i / sicht.spalten), i % sicht.spalten, artAn) : 0}
                  fluss={gelaende === 'fluss' ? flussRichtung(platz) : 0}
                  bruecke={sicht.bruecke[platz] === true && !nochFrei && !(frueher && frueher.besitzer === null)}
                />
                {ornament !== null && <Ornamentbild art={ornament} />}
                {bauwerk !== null && <Ornamentbild art={bauwerk} eingesammelt />}
                {stufe === 2 && besitzer !== null && <span className="ei-befestigung" aria-hidden="true" />}
                {bauherr !== null && (
                  <span
                    className="ei-halbbruecke"
                    aria-hidden="true"
                    style={{ '--ei-bau': gebietsfarbe(bauherr) } as React.CSSProperties}
                  />
                )}
                {gelegt > 0 && <Gebot gelegt={gelegt} preis={preis} sitz={eigenerSitz} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Hier landen die fliegenden Kacheln (siehe den Effekt oben). Ueber
          allem, ohne Zeiger — die Karte darunter bleibt bedienbar. */}
      <div ref={flugRef} className="ei-flugbuehne" aria-hidden="true" />

      <div className="ei-fuss">
        {sicht.fertig ? (
          <Abschluss
            sicht={sicht}
            eigenerSitz={eigenerSitz}
            gegnerSitz={gegnerSitz}
            onZurueck={onVerlassen}
          />
        ) : binBereit ? (
          <>
            {/*
              Dieselben drei Bausteine wie beim Planen, nur still: So bleibt
              die Fussleiste gleich hoch. Die Kachel zeigt, wie viel auf dem
              Zettel steht. Was nicht gesetzt wurde, verfaellt (Gebote-Modell
              seit dem 06.12.2026) — es gibt keinen Einsatz mehr, der hier
              liegen bliebe.
            */}
            <span
              className="ei-rest"
              data-leer={sicht.wahl.length === 0 ? '' : undefined}
              style={sicht.wahl.length > 0 ? { background: gebietsfarbe(eigenerSitz) } : undefined}
              role="status"
              aria-label={tn('eiland.gesetzt', sicht.wahl.length)}
            >
              {sicht.wahl.length}
            </span>
            <button type="button" className="ei-abgeben ei-wartet" data-stand="wartet" disabled>
              {t('eiland.wartetAufGegner')}
            </button>
            <p className="ei-knopf ei-zuruecksetzen ei-zugsteht">{t('eiland.zugSteht')}</p>
          </>
        ) : (
          <>
            {/*
              Was noch zu vergeben ist, steht als KACHEL da — in der eigenen
              Gebietsfarbe, mit der Zahl darin, grau sobald nichts mehr
              uebrig ist. Sie zaehlt MIT, waehrend man tippt: die einzige
              Rueckmeldung darauf, wie viel man noch vergeben darf.
            */}
            <span
              className="ei-rest"
              data-leer={offen === 0 ? '' : undefined}
              style={offen > 0 ? { background: gebietsfarbe(eigenerSitz) } : undefined}
              role="status"
              aria-label={tn('eiland.offen', offen)}
            >
              {offen}
            </span>
            {/*
              Die Ampel: grau ohne Auswahl (Passen), gelb mit einer
              angefangenen, gruen mit einer vollen. Der Knopf sagt damit auf
              einen Blick, ob der Zug fertig ist, ohne dass man die Kachel
              darueber lesen muss.
            */}
            <button
              type="button"
              className="ei-abgeben"
              data-stand={stand}
              disabled={wartet}
              onClick={() => onAbgeben(alsListe(zettel))}
            >
              {wartet ? t('eiland.wirdGesendet') : verteilt === 0 ? t('eiland.passen') : t('eiland.abgeben')}
            </button>
            <button
              type="button"
              className="ei-knopf ei-zuruecksetzen"
              disabled={verteilt === 0 || wartet}
              onClick={zuruecksetzen}
            >
              {t('eiland.zuruecksetzen')}
            </button>
          </>
        )}
      </div>
    </main>
  );
}

/** Beschreibung fuer Vorlesegeraete. Die Karte ist sonst eine Wand aus Knoepfen. */
function feldName(
  art: number | null,
  besitzer: number | null,
  eigenerSitz: number,
  ornament: number | null,
  bauwerk: number | null,
  zustand: { stufe: number; umkaempft: boolean; bruecke: boolean; halbeBruecke: boolean; gelegt: number },
): string {
  /*
   * Eine Aufzaehlung, kein Satz: Die Teile stehen mit Komma hintereinander,
   * und das traegt in jeder Sprache — anders als ein Satz aus Bruchstuecken.
   */
  const teile = [
    t(
      art === WASSER
        ? 'eiland.feld.wasser'
        : art === BERG
          ? 'eiland.feld.berg'
          : gelaendeArt(art) === 'fluss'
            ? 'eiland.feld.fluss'
            : 'eiland.feld.wiese',
    ),
    t(
      besitzer === null
        ? 'eiland.feld.frei'
        : besitzer === eigenerSitz
          ? 'eiland.feld.eigen'
          : 'eiland.feld.fremd',
    ),
  ];
  if (zustand.umkaempft) teile.push(t('eiland.feld.umkaempft'));
  if (zustand.stufe === 2 && besitzer !== null) teile.push(t('eiland.feld.befestigt'));
  if (zustand.bruecke) teile.push(t('eiland.feld.bruecke'));
  if (zustand.halbeBruecke) teile.push(t('eiland.feld.halbeBruecke'));
  if (ornament !== null) teile.push(t(ornament === 0 ? 'eiland.feld.stadt' : 'eiland.feld.brunnen'));
  if (bauwerk !== null) teile.push(t(bauwerk === 0 ? 'eiland.feld.bauStadt' : 'eiland.feld.bauBrunnen'));
  if (zustand.gelegt > 0) teile.push(tn('eiland.feld.kacheln', zustand.gelegt));
  return teile.join(', ');
}

/**
 * Die Rundenfrist, wie der Kopf sie braucht: Restzeit und Anteil fuer den
 * Ring (E9).
 *
 * Die Gesamtdauer steht nirgends in der Sicht. Sie wird beim ersten Blick auf
 * eine neue Frist gemessen — jede Runde bringt eine neue, und wer mitten in
 * der Runde neu laedt, sieht den Ring eben ab dort voll statt angebrochen.
 * Das ist ehrlicher als eine abgeschriebene Rundendauer aus dem Regelsatz,
 * die beim naechsten Umstellen im Modul still falsch wuerde.
 *
 * Getaktet mit 250 ms und nicht je Bild: Der Ring gleitet ueber eine
 * CSS-Uebergang zwischen den Schritten, und der ganze Tisch muss nicht 60-mal
 * je Sekunde neu rechnen.
 */
interface Rundenfrist {
  restMs: number;
  /** 1 = volle Zeit, 0 = abgelaufen. */
  anteil: number;
}

function useRundenfrist(frist: number | null): Rundenfrist | null {
  const gesamt = useRef<{ frist: number; ms: number } | null>(null);
  const [jetzt, setJetzt] = useState(() => Date.now());
  useEffect(() => {
    if (frist === null) return;
    setJetzt(Date.now());
    const takt = window.setInterval(() => setJetzt(Date.now()), 250);
    return () => window.clearInterval(takt);
  }, [frist]);
  if (frist === null) return null;
  if (gesamt.current?.frist !== frist) gesamt.current = { frist, ms: Math.max(1000, frist - Date.now()) };
  const restMs = Math.max(0, frist - jetzt);
  return { restMs, anteil: Math.min(1, restMs / gesamt.current.ms) };
}

/**
 * Der Name ueber dem Pinguin: der eigene Name statt „Du" (E8) — man spielt
 * als jemand, und so heisst man auch am Tisch des anderen. „Du" nur, wenn der
 * Server keinen Namen schickt.
 */
function spielerName(zeile: SitzZeile | undefined, eigen: boolean): string {
  if (zeile?.displayName) return zeile.displayName;
  if (eigen) return t('eiland.du');
  return zeile?.isBot ? t('eiland.ki') : t('eiland.gegner');
}

/** Umfang des Frist-Rings (r = 22 im 48er-Feld), fuer `stroke-dasharray`. */
const RING_UMFANG = 2 * Math.PI * 22;

/**
 * Punktestand eines Sitzes: Pinguin, Name darunter, daneben Felder und
 * Wachstum.
 *
 * Die Zahl steht in der GEBIETSFARBE des Spielers. Das ist keine Deko: Sie ist
 * die einzige Stelle, an der man seine Farbe sieht, wenn das eigene Gebiet
 * gerade vom Daumen verdeckt wird.
 *
 * Weil beide gleichzeitig ziehen, gibt es kein „ist dran". Markiert wird
 * stattdessen, wer SCHON ABGEGEBEN hat: ein Haken am Bild, der Pinguin ruht
 * (E8). Wer noch plant, traegt den Ring der Rundenfrist (E9), der sich leert
 * und zum Schluss rot wird.
 */
function Spielerstand({
  sitz,
  zeile,
  bild,
  sicht,
  frist,
  knapp,
  eigen,
}: {
  sitz: number;
  zeile: SitzZeile | undefined;
  bild: { portrait: string } | { buchstabe: string };
  sicht: EilandSicht;
  frist: Rundenfrist | null;
  knapp: boolean;
  eigen?: boolean;
}): React.JSX.Element {
  const name = spielerName(zeile, !!eigen);
  const bereit = sicht.bereit[sitz] === true && !sicht.fertig;
  const weg = sicht.leftSeats.includes(sitz);
  const mitRing = frist !== null && !bereit && !sicht.fertig;
  return (
    <div
      className="ei-spieler"
      data-eigen={eigen ? '' : undefined}
      data-bereit={bereit ? '' : undefined}
      data-weg={weg ? '' : undefined}
    >
      <span className="ei-person">
        <span className="ei-portrait">
          {mitRing && (
            <svg className="ei-ring" viewBox="0 0 48 48" data-knapp={knapp ? '' : undefined} aria-hidden="true">
              <circle cx="24" cy="24" r="22" className="ei-ring-spur" />
              <circle
                cx="24"
                cy="24"
                r="22"
                className="ei-ring-rest"
                strokeDasharray={RING_UMFANG}
                strokeDashoffset={RING_UMFANG * (1 - frist.anteil)}
              />
            </svg>
          )}
          <span className="ei-avatar">
            {/* Kein <img> auf eine Datei, die es nicht gibt: Ohne Skin-Feld
                steht der Anfangsbuchstabe da. Ein weisser Kasten saehe nach
                Fehler aus. */}
            {'portrait' in bild ? (
              <img src={bild.portrait} alt="" draggable={false} />
            ) : (
              <strong>{bild.buchstabe}</strong>
            )}
          </span>
          {bereit && (
            <span className="ei-haken" role="img" aria-label={t('eiland.hatAbgegeben')}>
              <HakenZeichen />
            </span>
          )}
        </span>
        <span className="ei-name">{name}</span>
      </span>
      <span className="ei-zahlen">
        <span className="ei-punkte" style={{ background: gebietsfarbe(sitz) }}>
          {sicht.punkte[sitz] ?? 0}
        </span>
        <span className="ei-tempo">
          {/* „+6" mit Kreispfeil statt „6/Runde", die Haeuser mit Haus (E10). */}
          <span aria-label={tf('eiland.jeRunde', { n: sicht.kontingent[sitz] ?? 1 })}>
            <RundenZeichen />+{sicht.kontingent[sitz] ?? 1}
          </span>
          <span aria-label={tn('eiland.haeuser', sicht.gesammelt[sitz] ?? 0)}>
            <HausZeichen />
            {sicht.gesammelt[sitz] ?? 0}
          </span>
        </span>
      </span>
    </div>
  );
}

function Abschluss({
  sicht,
  eigenerSitz,
  gegnerSitz,
  onZurueck,
}: {
  sicht: EilandSicht;
  eigenerSitz: number;
  gegnerSitz: number;
  onZurueck: () => void;
}): React.JSX.Element {
  const meine = sicht.punkte[eigenerSitz] ?? 0;
  const seine = sicht.punkte[gegnerSitz] ?? 0;
  const wort =
    sicht.sieger === null
      ? t('eiland.unentschieden')
      : sicht.sieger === eigenerSitz
        ? t('eiland.gewonnen')
        : t('eiland.verloren');
  return (
    <div className="ei-abschluss">
      <h2 data-sieg={sicht.sieger === eigenerSitz ? '' : undefined}>{wort}</h2>
      <p>{tf('eiland.ergebnis', { meine, seine })}</p>
      <button className="ei-suchen" type="button" onClick={onZurueck}>
        {t('eiland.zurueck')}
      </button>
    </div>
  );
}

/**
 * Der Wortlaut der Anleitung im Regelblatt.
 *
 * Fett gesetzte Woerter stehen als `<b>…</b>` im Wörterbuch (`mitFett`), damit
 * jeder Absatz EIN Schluessel bleibt.
 */
function Regeltext(): React.JSX.Element {
  return (
    <>
      <h3>{t('eiland.regel.titel')}</h3>
      <ol>
        <li>{t('eiland.regel.start')}</li>
        <li>{t('eiland.regel.runde')}</li>
        <li>{t('eiland.regel.grenze')}</li>
        <li>{t('eiland.regel.kette')}</li>
        <li>{mitFett(t('eiland.regel.gleichzeitig'), 'strong')}</li>
        <li>{mitFett(t('eiland.regel.erobern'), 'strong')}</li>
        <li>{mitFett(t('eiland.regel.verstaerken'), 'strong')}</li>
        <li>{t('eiland.regel.ende')}</li>
      </ol>
      <h3>{t('eiland.regel.ornamente.titel')}</h3>
      <p>{t('eiland.regel.ornamente')}</p>
      <h3>{t('eiland.regel.ziel.titel')}</h3>
      <p>{t('eiland.regel.ziel')}</p>
    </>
  );
}
