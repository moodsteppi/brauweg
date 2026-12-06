import { TischVerbindet } from '../tisch/TischVerbindet';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { api, type Suchstand } from '../api';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { auswahlton, gebietsfarbe, kampffarbe } from '../minispiele/eiland/farben';
import { fuehlen } from '../minispiele/eiland/fuehlen';
import { Gelaende } from '../minispiele/eiland/Gelaende';
import { BERG, WASSER, dreheRichtungen, gelaendeArt, uferMaske } from '../minispiele/eiland/gelaendeart';
import {
  type Modus,
  type Punkt,
  haengtZusammen,
  laufe,
  selberFleck,
  treffer,
  waehlbarMit,
  zelleVon,
} from '../minispiele/eiland/gesten';
import { Ornamentbild } from '../minispiele/eiland/Ornament';
import { type EilandSicht, neueFelder } from '../minispiele/eiland/sicht';
import { HakenZeichen, HausZeichen, RundenZeichen } from '../minispiele/eiland/Symbole';
import { figurenAmTisch } from '../kartentisch/pinguine';
import { portraitVon } from '../startseite/lobby';
import { useSpielVorgabe } from '../spiel-vorgabe';
import { useTable } from '../useTable';
import { GastHinweis } from '../tisch/GastHinweis';
import { mitFett } from './ClanTeile';
import { HbBlatt } from './HbBlatt';
import { SpielAbschnitt, SpielRahmen } from './SpielEinstieg';
import { Einladung } from '../minispiele/partykiste/Einladung';
import { SpielartKarten, quickplayUnter } from '../spielarten/SpielartKarten';
import { useSpielarten } from '../spielarten/useSpielarten';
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

/* Die Gelaendekennungen stehen in minispiele/eiland/gelaendeart.ts, die Regel,
   was nehmbar ist, in minispiele/eiland/gesten.ts. */

/**
 * Ab hier ist die Rundenfrist knapp: Der Ring wird rot, und in den letzten
 * Sekunden tickt es leicht in der Hand (E9). Zehn Sekunden reichen, um noch
 * abzugeben; frueher rot waere Daueralarm bei kurzen Runden.
 */
const KNAPP_AB_S = 10;
const TICK_AB_S = 5;

/**
 * Der Flug eines Einsatzes aufs Streitfeld: so lange dauert einer, und so
 * dicht folgen sie aufeinander. Schnell, weil sie eine Auskunft sind und
 * kein Schauspiel — nach der dritten Runde will das niemand mehr abwarten.
 * Die Kampfmarke auf dem Feld wartet, bis der Einsatz gelandet ist
 * (`--ei-kampf-verzoegerung`), sonst staende das Ergebnis vor der Ursache.
 */
const FLUG_MS = 340;
const FLUG_TAKT_MS = 150;

/**
 * Der Einschlag, wenn der Einsatz landet (04.09.2026, Nutzerwunsch: laenger
 * und mit Funken): ein Schein und Funken in der Farbe dessen, der gezahlt
 * hat — zahlen beide, tragen die Funken beide Farben und der Schein die
 * Mischung. So liest man am Feld ab, WER hier ein Feld verwettet hat, ohne
 * die Fussleiste zu suchen. Deutlich laenger als der Flug, weil er das
 * Ergebnis ist und nicht der Weg dorthin; die Kampfmarke im Stylesheet
 * (`ei-kampf`) haelt genauso lange durch.
 */
const SCHEIN_MS = 900;
const FUNKEN_MS = 1100;
const FUNKEN_JE_FARBE = 9;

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

  const gibAb = useCallback(
    (felder: readonly number[]): void => {
      if (!darfPlanen || gesendet !== null) return;
      setGesendet({ revision });
      tisch.send({ typ: 'plan', felder: [...felder] });
    },
    [darfPlanen, gesendet, revision, tisch],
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
              Abbrechen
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
              Abbrechen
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
   * Die Auswahl, die noch bei uns liegt.
   *
   * Der ganze Zug wird hier zusammengestellt und erst am Ende abgeschickt —
   * ein Umlauf je Runde statt einem je Feld. Der Preis dafuer ist, dass dieser
   * Bildschirm EINE Regel kennen muss (siehe waehlbarMit). Das ist derselbe
   * Weg, den Skat und der Doppelkopf gehen (der Client baut die Aktion selbst
   * aus der Sicht, `legalActions` ist leer), und der Server prueft den
   * fertigen Zettel ohnehin noch einmal — weicht die Rechnung hier je ab,
   * weist er ihn ab, statt ihn falsch auszufuehren.
   *
   * Sie steht ZWEIMAL: als Zustand fuers Zeichnen und als Ref fuer die
   * Zeigergesten. Beim Wischen kommen mehrere Bewegungen an, bevor React
   * einmal gezeichnet hat — wer da aus dem Zustand liest, sieht die Auswahl
   * von vor drei Feldern und haengt dasselbe Feld dreimal an. Die Ref ist die
   * Wahrheit waehrend der Geste, der Zustand ihr Abbild.
   */
  const [wahl, setWahlZustand] = useState<number[]>([]);
  const wahlRef = useRef<number[]>([]);
  const setzeWahl = (neu: number[]): void => {
    wahlRef.current = neu;
    setWahlZustand(neu);
  };
  const geste = useRef<Geste | null>(null);
  const letzterTipp = useRef<{ punkt: Punkt; platz: number } | null>(null);
  const karteRef = useRef<HTMLDivElement>(null);
  const flugRef = useRef<HTMLDivElement>(null);
  /*
   * Neue Runde, leerer Zettel. Am RUNDENZAEHLER aufgehaengt und nicht am
   * Sichten-Objekt: Ein Effekt mit dem Objekt in der Abhaengigkeitsliste
   * liefe bei jedem Serverfunk neu und wuerde die halbfertige Auswahl
   * mitten im Ueberlegen wegwerfen.
   */
  useEffect(() => {
    wahlRef.current = [];
    setWahlZustand([]);
    geste.current = null;
    letzterTipp.current = null;
  }, [sicht.runde]);

  const kontingent = sicht.kontingent[eigenerSitz] ?? 1;
  const binBereit = sicht.bereit[eigenerSitz] === true;
  /** Nach dem Abgeben zeigt die Karte, was auf dem Zettel steht. */
  const gewaehlt = useMemo(
    () => new Set(binBereit ? sicht.wahl : wahl),
    [binBereit, sicht.wahl, wahl],
  );
  const waehlbar = useMemo(() => waehlbarMit(sicht, wahl), [sicht, wahl]);

  // -- Waehlen ---------------------------------------------------------------

  const nimm = (platz: number): boolean => {
    const auswahl = wahlRef.current;
    if (auswahl.length >= kontingent) return false;
    if (!waehlbarMit(sicht, auswahl).has(platz)) return false;
    setzeWahl([...auswahl, platz]);
    return true;
  };

  const lass = (platz: number): boolean => {
    const auswahl = wahlRef.current;
    if (!auswahl.includes(platz)) return false;
    setzeWahl(haengtZusammen(sicht, eigenerSitz, auswahl.filter((p) => p !== platz)));
    return true;
  };

  const wende = (platz: number, modus: Modus): boolean =>
    modus === 'nehmen' ? nimm(platz) : lass(platz);

  const zuruecksetzen = (): void => {
    setzeWahl([]);
    letzterTipp.current = null;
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
   * steht in gesten.ts, hier nur die Anbindung an Auswahl und Drehung.
   */
  const wandere = (von: number, nach: number, modus: Modus): void => {
    const taugt = (zelle: number): boolean => {
      const auswahl = wahlRef.current;
      return modus === 'nehmen'
        ? waehlbarMit(sicht, auswahl).has(platzVon(zelle))
        : auswahl.includes(platzVon(zelle));
    };
    laufe(von, nach, sicht.spalten, taugt, (zelle) => {
      wende(platzVon(zelle), modus);
    });
  };

  const beiZeigerAb = (ev: React.PointerEvent<HTMLDivElement>): void => {
    if (!darfPlanen || wartet || geste.current) return;
    if (ev.button !== 0) return;
    const p = rasterPunkt(ev);
    if (!p) return;
    const zelle = zelleVon(sicht, p);
    if (zelle === null) return;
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

    let modus: Modus;
    const vorher = letzterTipp.current;
    if (vorher && selberFleck(vorher.punkt, p) && wahlRef.current.includes(vorher.platz)) {
      // Derselbe Fleck noch einmal: zuruecknehmen, was der vorige Tipp nahm.
      lass(vorher.platz);
      letzterTipp.current = null;
      modus = 'lassen';
    } else {
      const platz = platzVon(treffer(sicht, wahlRef.current, kontingent, platzVon, p, zelle));
      if (wahlRef.current.includes(platz)) {
        lass(platz);
        letzterTipp.current = null;
        modus = 'lassen';
      } else {
        // Auch wenn hier nichts zu nehmen war (eigenes Land, Wasser): Die
        // Geste ist trotzdem ein Nehmen — wer auf seinem Gebiet ansetzt und
        // ueber den Rand hinauswischt, will Land.
        letzterTipp.current = nimm(platz) ? { punkt: p, platz } : null;
        modus = 'nehmen';
      }
    }
    geste.current = { pointerId: ev.pointerId, modus, zelle };
  };

  const beiZeigerZug = (ev: React.PointerEvent<HTMLDivElement>): void => {
    const g = geste.current;
    if (!g || g.pointerId !== ev.pointerId) return;
    const p = rasterPunkt(ev);
    if (!p) return;
    const zelle = zelleVon(sicht, p);
    if (zelle === null || zelle === g.zelle) return;
    // Wer weiterzieht, wischt — der „selbe Fleck" gilt danach nicht mehr.
    letzterTipp.current = null;
    wandere(g.zelle, zelle, g.modus);
    g.zelle = zelle;
  };

  const beiZeigerAuf = (ev: React.PointerEvent<HTMLDivElement>): void => {
    const g = geste.current;
    if (!g || g.pointerId !== ev.pointerId) return;
    geste.current = null;
  };

  /**
   * Tastatur: Leertaste oder Eingabe auf einem Feld. Ein Klick, der von
   * einem Zeiger kommt, traegt `detail >= 1` und ist oben schon erledigt —
   * ihn hier noch einmal auszuwerten hiesse, jedes Feld zweimal zu schalten.
   */
  const beiKlick = (ev: React.MouseEvent<HTMLButtonElement>, platz: number): void => {
    if (ev.detail !== 0) return;
    if (!darfPlanen || wartet) return;
    if (wahlRef.current.includes(platz)) lass(platz);
    else nimm(platz);
  };

  /**
   * Die Kaempfe der letzten Runde. Sie liegen kurz als Marke auf dem Feld —
   * eine Runde lang, nicht als Zustand mit eigener Uhr: Was in `sicht.letzte`
   * steht, wird mit der naechsten Aufloesung ohnehin ersetzt.
   */
  const kaempfe = useMemo(() => {
    const karte = new Map<number, { sieger: number; verzoegerung: number }>();
    (sicht.letzte?.kaempfe ?? []).forEach((kampf, i) => {
      // Die Marke erscheint, wenn der LETZTE Einsatz landet (der zweite
      // fliegt 60 ms nach dem ersten, siehe unten) — ohne Einsatz sofort im
      // Takt, damit die Reihenfolge der Entscheidung auch ohne Flug lesbar ist.
      const landung = kampf.einsatz.length > 0 ? (kampf.einsatz.length - 1) * 60 + FLUG_MS * 0.8 : 0;
      karte.set(kampf.platz, { sieger: kampf.sieger, verzoegerung: i * FLUG_TAKT_MS + landung });
    });
    return karte;
  }, [sicht.letzte]);

  /**
   * Die Einsaetze fliegen aufs Streitfeld.
   *
   * Der eigene aus der Restkachel unten (dort lag er, seit man ihn nicht
   * gesetzt hat), der des Gegners aus seinem Punktestand oben — in der
   * Reihenfolge, in der der Server die Streitfelder entschieden hat. Es sind
   * Kacheln in der Gebietsfarbe, ueber die Web-Animations-Schnittstelle
   * bewegt und danach entfernt: kein Zustand, keine Uhr, und ein neuer
   * Rundruf mitten im Flug raeumt ueber den Aufraeumer alles ab.
   *
   * Am RUNDENZAEHLER der Meldung aufgehaengt, nicht an der Sicht: Sie kommt
   * bei jedem Serverfunk neu, die Runde nur einmal je Aufloesung.
   */
  const letzteRunde = sicht.letzte?.runde ?? -1;
  useEffect(() => {
    const letzte = sicht.letzte;
    const buehne = flugRef.current;
    const karte = karteRef.current;
    if (!letzte || !buehne || !karte) return;
    if (!letzte.kaempfe.some((k) => k.einsatz.length > 0)) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const wurzel = buehne.getBoundingClientRect();
    const startVon = (sitz: number): DOMRect | undefined => {
      if (sitz === eigenerSitz) {
        return (document.querySelector('.ei-rest') ?? document.querySelector('.ei-fuss'))?.getBoundingClientRect();
      }
      return document.querySelector('.ei-spieler:not([data-eigen]) .ei-punkte')?.getBoundingClientRect();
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
      buehne.appendChild(element);
      const lauf = element.animate(bilder, { ...takt, fill: 'backwards' });
      lauf.onfinish = () => element.remove();
      wecker.push(window.setTimeout(() => element.remove(), takt.delay + takt.duration + 250));
      gestartet.push(lauf);
    };
    letzte.kaempfe.forEach((kampf, i) => {
      const feld = karte.children[gedreht ? plaetze - 1 - kampf.platz : kampf.platz];
      if (!(feld instanceof HTMLElement)) return;
      const ziel = feld.getBoundingClientRect();
      const x1 = ziel.left - wurzel.left;
      const y1 = ziel.top - wurzel.top;
      kampf.einsatz.forEach((sitz, k) => {
        const von = startVon(sitz);
        if (!von) return;
        const kachel = document.createElement('span');
        kachel.className = 'ei-flug';
        kachel.style.width = `${ziel.width}px`;
        kachel.style.height = `${ziel.height}px`;
        kachel.style.background = gebietsfarbe(sitz);
        const x0 = von.left + von.width / 2 - ziel.width / 2 - wurzel.left;
        const y0 = von.top + von.height / 2 - ziel.height / 2 - wurzel.top;
        kachel.style.transform = `translate(${x0}px, ${y0}px) scale(0.7)`;
        auftritt(
          kachel,
          [
            { transform: `translate(${x0}px, ${y0}px) scale(0.7)`, opacity: 0.95 },
            { transform: `translate(${x1}px, ${y1}px) scale(1)`, opacity: 1, offset: 0.8 },
            { transform: `translate(${x1}px, ${y1}px) scale(1.3)`, opacity: 0 },
          ],
          {
            duration: FLUG_MS,
            // Der Gegner-Einsatz einen Wimpernschlag nach dem eigenen: Zwei
            // Kacheln, die zugleich landen, saehen aus wie eine.
            delay: i * FLUG_TAKT_MS + k * 60,
            easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
          },
        );
      });
      if (kampf.einsatz.length === 0) return;

      /*
       * Der Einschlag, sobald der letzte Einsatz gelandet ist: erst der
       * Schein in der Kampffarbe (bei zwei Zahlern die Mischung — DAS ist der
       * Hinweis, dass beide gesetzt haben), darueber die Funken, abwechselnd
       * in den Farben der Zahler. Alles beginnt unsichtbar (`opacity: 0` im
       * ersten Bild): `fill: backwards` zeigt sonst das erste Bild schon
       * waehrend der Wartezeit, und dann laege der Einschlag auf dem Feld,
       * bevor die Kachel ankommt.
       */
      const landung = i * FLUG_TAKT_MS + (kampf.einsatz.length - 1) * 60 + FLUG_MS * 0.8;
      const farben = kampf.einsatz.map(gebietsfarbe);
      const mitteX = x1 + ziel.width / 2;
      const mitteY = y1 + ziel.height / 2;

      const schein = document.createElement('span');
      schein.className = 'ei-kampfschein';
      schein.style.width = `${ziel.width}px`;
      schein.style.height = `${ziel.height}px`;
      schein.style.background = `radial-gradient(closest-side, ${kampffarbe(kampf.einsatz)}, transparent)`;
      schein.style.transform = `translate(${x1}px, ${y1}px) scale(0.5)`;
      auftritt(
        schein,
        [
          { transform: `translate(${x1}px, ${y1}px) scale(0.5)`, opacity: 0 },
          { transform: `translate(${x1}px, ${y1}px) scale(1.1)`, opacity: 0.95, offset: 0.12 },
          { transform: `translate(${x1}px, ${y1}px) scale(2.8)`, opacity: 0 },
        ],
        { duration: SCHEIN_MS, delay: landung, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      );

      const anzahl = FUNKEN_JE_FARBE * farben.length;
      for (let f = 0; f < anzahl; f++) {
        const funke = document.createElement('span');
        funke.className = 'ei-funke';
        const groesse = ziel.width * (0.16 + Math.random() * 0.14);
        funke.style.width = `${groesse}px`;
        funke.style.height = `${groesse}px`;
        funke.style.background = farben[f % farben.length] ?? farben[0]!;
        // Gleichmaessig um den Kreis verteilt, mit etwas Streuung — sonst
        // saehe jeder Einschlag gleich aus. Am Ende sinken sie ein Stueck,
        // wie Splitter, die zu Boden gehen.
        const winkel = (f / anzahl) * Math.PI * 2 + Math.random() * 0.6;
        const weite = ziel.width * (0.8 + Math.random() * 1.1);
        const sx = mitteX - groesse / 2;
        const sy = mitteY - groesse / 2;
        const ex = sx + Math.cos(winkel) * weite;
        const ey = sy + Math.sin(winkel) * weite + ziel.height * 0.3;
        const drehung = Math.round((Math.random() - 0.5) * 540);
        funke.style.transform = `translate(${sx}px, ${sy}px)`;
        auftritt(
          funke,
          [
            { transform: `translate(${sx}px, ${sy}px) rotate(0deg) scale(1)`, opacity: 0 },
            { transform: `translate(${sx}px, ${sy}px) rotate(0deg) scale(1.15)`, opacity: 1, offset: 0.06 },
            {
              transform: `translate(${(sx + ex) / 2}px, ${(sy + ey) / 2 - ziel.height * 0.25}px) rotate(${drehung / 2}deg) scale(0.95)`,
              opacity: 1,
              offset: 0.45,
            },
            { transform: `translate(${ex}px, ${ey}px) rotate(${drehung}deg) scale(0.2)`, opacity: 0 },
          ],
          {
            duration: FUNKEN_MS + Math.random() * 300,
            delay: landung + Math.random() * 80,
            easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
          },
        );
      }
    });
    return () => {
      for (const flug of gestartet) flug.cancel();
      for (const w of wecker) window.clearTimeout(w);
      buehne.replaceChildren();
    };
  }, [letzteRunde]);

  /*
   * Fuer die Zeichnung des Gelaendes: was an einer ANGEZEIGTEN Stelle liegt
   * (die Drehung steckt darin) und wohin ein Fluss laeuft. Nur Zeichnung,
   * keine Regel — siehe minispiele/eiland/gelaendeart.ts.
   */
  const zusatz = neueFelder(sicht);
  const artAn = (zeile: number, spalte: number): number | null | undefined => {
    if (zeile < 0 || spalte < 0 || zeile >= sicht.zeilen || spalte >= sicht.spalten) return undefined;
    return sicht.gelaende[platzVon(zeile * sicht.spalten + spalte)];
  };
  const flussRichtung = (platz: number): number => {
    const roh = zusatz.flussRichtungen?.[platz] ?? 0;
    return gedreht ? dreheRichtungen(roh) : roh;
  };

  const offen = Math.max(0, kontingent - wahl.length);
  /** Nach dem Abgeben: Was nicht gesetzt wurde, ist der Einsatz bei Streitfeldern. */
  const einsatz = Math.max(0, kontingent - sicht.wahl.length);
  /** Leer, teils, voll — die Ampel des Abgabeknopfs. */
  const stand = wahl.length === 0 ? 'leer' : offen === 0 ? 'voll' : 'teils';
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
          style={{ gridTemplateColumns: `repeat(${sicht.spalten}, 1fr)` }}
          onPointerDown={beiZeigerAb}
          onPointerMove={beiZeigerZug}
          onPointerUp={beiZeigerAuf}
          onPointerCancel={beiZeigerAuf}
          onLostPointerCapture={beiZeigerAuf}
        >
          {Array.from({ length: plaetze }, (_, i) => {
            const platz = platzVon(i);
            const art = sicht.gelaende[platz] ?? null;
            const besitzer = sicht.besitzer[platz] ?? null;
            const gelaende = gelaendeArt(art);
            const mein = gewaehlt.has(platz);
            const kannWaehlen =
              darfPlanen && !wartet && (mein || (wahl.length < kontingent && waehlbar.has(platz)));
            const kampf = kaempfe.get(platz);
            const ornament = sicht.ornament[platz] ?? null;
            const bauwerk = sicht.bauwerk[platz] ?? null;
            const stil: React.CSSProperties & { '--ei-kampf-verzoegerung'?: string } = {
              background: besitzer !== null ? gebietsfarbe(besitzer) : undefined,
              // Gewählt heißt: in meiner Farbe getönt. Der gelbe Rahmen im
              // Stylesheet sagt „noch nicht abgeschickt", die Tönung sagt
              // „das soll meins werden".
              backgroundImage: mein ? auswahlton(eigenerSitz) : undefined,
            };
            if (kampf) stil['--ei-kampf-verzoegerung'] = `${kampf.verzoegerung}ms`;
            return (
              <button
                key={platz}
                type="button"
                className="ei-feld"
                /*
                 * Kein `disabled`: Ein abgeschalteter Knopf verschluckt in
                 * manchen Browsern die Zeigerereignisse, die die Karte
                 * darueber auswertet — dann risse jedes Wischen an Wasser
                 * oder Nebel ab. Fuer die Tastatur ist ein Feld, das man
                 * nicht waehlen kann, trotzdem keine Schaltflaeche.
                 */
                tabIndex={kannWaehlen ? 0 : -1}
                aria-disabled={kannWaehlen ? undefined : true}
                data-art={gelaende}
                data-eigen={besitzer === eigenerSitz ? '' : undefined}
                data-fremd={besitzer !== null && besitzer !== eigenerSitz ? '' : undefined}
                data-waehlbar={kannWaehlen && !mein ? '' : undefined}
                data-gewaehlt={mein ? '' : undefined}
                data-abgegeben={mein && binBereit ? '' : undefined}
                data-kampf={kampf === undefined ? undefined : kampf.sieger === eigenerSitz ? 'sieg' : 'verlust'}
                style={stil}
                onClick={(ev) => beiKlick(ev, platz)}
                aria-label={feldName(art, besitzer, eigenerSitz, ornament, bauwerk)}
              >
                <Gelaende
                  art={gelaende}
                  platz={platz}
                  ufer={gelaende === 'wasser' ? uferMaske(Math.floor(i / sicht.spalten), i % sicht.spalten, artAn) : 0}
                  fluss={gelaende === 'fluss' ? flussRichtung(platz) : 0}
                  bruecke={zusatz.bruecke?.[platz] === true}
                />
                {ornament !== null && <Ornamentbild art={ornament} />}
                {bauwerk !== null && <Ornamentbild art={bauwerk} eingesammelt />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Hier landen die fliegenden Einsaetze (siehe den Effekt oben). Ueber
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
              die Fussleiste gleich hoch, und die Kachel zeigt, was auf dem
              Spiel steht — die nicht gesetzten Felder sind der Einsatz bei
              Streitfeldern, und genau von hier fliegen sie gleich los.
            */}
            <span
              className="ei-rest"
              data-leer={einsatz === 0 ? '' : undefined}
              style={einsatz > 0 ? { background: gebietsfarbe(eigenerSitz) } : undefined}
              role="status"
              aria-label={tn('eiland.einsatz.aria', einsatz)}
            >
              {einsatz}
            </span>
            <button type="button" className="ei-abgeben ei-wartet" data-stand="wartet" disabled>
              {t('eiland.wartetAufGegner')}
            </button>
            <p className="ei-knopf ei-zuruecksetzen ei-zugsteht">
              {einsatz > 0 ? tn('eiland.einsatz.text', einsatz) : t('eiland.zugSteht')}
            </p>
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
              onClick={() => onAbgeben(wahl)}
            >
              {wartet ? t('eiland.wirdGesendet') : wahl.length === 0 ? t('eiland.passen') : t('eiland.abgeben')}
            </button>
            <button
              type="button"
              className="ei-knopf ei-zuruecksetzen"
              disabled={wahl.length === 0 || wartet}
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
  if (ornament !== null) teile.push(t(ornament === 0 ? 'eiland.feld.stadt' : 'eiland.feld.brunnen'));
  if (bauwerk !== null) teile.push(t(bauwerk === 0 ? 'eiland.feld.bauStadt' : 'eiland.feld.bauBrunnen'));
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
        <li>{mitFett(t('eiland.regel.gleichzeitig'), 'strong')}</li>
        <li>{mitFett(t('eiland.regel.einsatz'), 'strong')}</li>
        <li>{t('eiland.regel.ende')}</li>
      </ol>
      <h3>{t('eiland.regel.ornamente.titel')}</h3>
      <p>{t('eiland.regel.ornamente')}</p>
      <h3>{t('eiland.regel.ziel.titel')}</h3>
      <p>{t('eiland.regel.ziel')}</p>
    </>
  );
}
