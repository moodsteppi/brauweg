import { TischVerbindet } from '../tisch/TischVerbindet';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { api, type Me } from '../api';
import { t } from '../i18n';
import { inApp } from '../laufzeit';
import { tischFehler, useInhaltsSperren } from '../inhaltspakete';
import { PartyAuswahl, usePartyAuswahl } from '../minispiele/partykiste/Auswahl';
import { Einstellungen, OffeneRunde, Regler, type Angebot } from '../minispiele/partykiste/Einstellungen';
import { AufstellungSeite } from '../minispiele/partykiste/Lager';
import { LetzterSchicht, useNeuerWurf } from '../minispiele/partykiste/LetzterWurf';
import { FragenHinweis, LobbyRegelzeile, RegelsatzKontext, Regelzeile } from '../minispiele/partykiste/Regelzeile';
import { Runde } from '../minispiele/partykiste/Runden';
import { Szene } from '../minispiele/partykiste/Szene';
import { AktiveRegel } from '../minispiele/partykiste/RundenOhneUhr';
import { PasstNicht } from '../minispiele/partykiste/PasstNicht';
import { Kopfband, RundenIntro, Siegertreppchen, useRundenIntro } from '../minispiele/partykiste/TischNeu';
import { tz } from '../minispiele/partykiste/text';
import {
  MINISPIEL_NAME,
  ansageFuer,
  haerteName,
  liesRegelsatz,
  type PartyAktion,
  type PartyLetzterWurf,
  type PartyMinispiel,
  type PartyRegelsatz,
  type PartykisteSicht,
} from '../minispiele/partykiste/sicht';
import { binReihumDran, useTischwache } from '../minispiele/partykiste/useTischwache';
import { Abrechnung, Tabelle } from '../minispiele/partykiste/Wertung';
import { CodeBeitritt } from '../minispiele/partykiste/Beitrittscode';
import { Einladung } from '../minispiele/partykiste/Einladung';
import { einzelKennung, einzelName, tischPasst } from '../minispiele/partykiste/einzelspiele';
import { MitspielerMelden } from '../melden/MeldenBlatt';
import type { BotLevel, SeatInfo } from '../protocol';
import { AbbruchEnde, partieEnde } from '../tisch';
import { GastHinweis } from '../tisch/GastHinweis';
import { useTable } from '../useTable';
import { SpielAbschnitt, SpielRahmen, SpielWahl } from './SpielEinstieg';

/** Das Lila der Partykiste bleibt im neuen Hub ihr Akzent (`--lila`). */
const PARTY_AKZENT = '#a678f2';

/**
 * Partykiste — ein Turnier aus Partyminispielen fuer 4 bis 12 Leute.
 *
 * Ein Bildschirm mit drei Gesichtern, wie bei Golf und Filler: ohne Tisch das
 * Menü, mit Tisch aber ohne Sicht die Runde (Lobby), mit Sicht das laufende
 * Minispiel.
 *
 * **Was diesen Bildschirm ausmacht, ist, was er NICHT tut.** Er zeigt je Runde
 * genau eine Sache — ein Wort, eine Frage, drei Karten — und darunter die
 * Schaltflächen. Kein Spielbrett, keine Animation, keine zweite Ebene: Geredet
 * wird am Tisch, der Bildschirm nimmt nur die Entscheidung entgegen. Beim
 * Imposter ist das buchstäblich ein einziges Wort, und mehr wäre dort
 * schlechter, nicht besser.
 *
 * Die Wertung läuft über das ganze Turnier (`sicht.tabelle`), die Schlücke
 * stehen daneben und zählen nicht mit — wer den Trinkmodus ausschaltet, spielt
 * sonst ein anderes Spiel. Ausgeschaltet heißen sie Strafpunkte; gezählt wird
 * genauso (seit dem 22.09.2026 auch sichtbar, vorher blendete der Schalter die
 * Zahl nur aus).
 */

const SCHLUESSEL_RUNDEN = 'partykiste.runden';
const SCHLUESSEL_BOTS = 'partykiste.bots';
const SCHLUESSEL_STUFE = 'partykiste.botstufe';
const SCHLUESSEL_HAERTE = 'partykiste.haerte';
const SCHLUESSEL_TRINKMODUS = 'partykiste.trinkmodus';

const STUFEN: readonly BotLevel[] = ['anfaenger', 'standard', 'experte', 'genie'];
/** Aus dem Browser lesen. Gesperrte Seitendaten sind kein Fehler, nur leer. */
function gemerkt(schluessel: string, vorgabe: number, min: number, max: number): number {
  try {
    const wert = Number(localStorage.getItem(schluessel));
    if (!Number.isFinite(wert) || wert < min || wert > max) return vorgabe;
    return Math.round(wert);
  } catch {
    return vorgabe;
  }
}

function merke(schluessel: string, wert: string | number): void {
  try {
    localStorage.setItem(schluessel, String(wert));
  } catch {
    /* Privates Fenster. Die Wahl gilt trotzdem — nur eben nicht morgen. */
  }
}

function gemerkteStufe(): BotLevel {
  try {
    const wert = localStorage.getItem(SCHLUESSEL_STUFE);
    return STUFEN.includes(wert as BotLevel) ? (wert as BotLevel) : 'standard';
  } catch {
    return 'standard';
  }
}

/**
 * Trinkmodus aus dem Browser. Ohne Eintrag AN — das ist die Vorgabe des
 * Moduls (`DEFAULT_REGELN`), und wer den Schalter nie angefasst hat, soll
 * dasselbe Spiel bekommen wie bisher.
 */
function gemerkterTrinkmodus(): boolean {
  try {
    return localStorage.getItem(SCHLUESSEL_TRINKMODUS) !== '0';
  } catch {
    return true;
  }
}

export function Partykiste({
  startTisch,
  einzel = null,
  onBack,
}: {
  startTisch: string | null;
  /**
   * Ein Minispiel als Einzelspiel (minispiele/partykiste/einzelspiele.ts):
   * dieselbe Kiste, aber der Regelsatz trägt nur dieses Spiel, und Modus und
   * Minispielwahl entfallen im Menü.
   */
  einzel?: PartyMinispiel | null;
  onBack: () => void;
}): React.JSX.Element {
  const [tischId, setTischId] = useState<string | null>(startTisch);
  const [ich, setIch] = useState<Me | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [botsOffen, setBotsOffen] = useState(false);
  const [tafel, setTafel] = useState(false);
  const [bots, setBots] = useState(() => gemerkt(SCHLUESSEL_BOTS, 3, 3, 11));
  const [runden, setRunden] = useState(() => gemerkt(SCHLUESSEL_RUNDEN, 6, 3, 15));
  const [haerte, setHaerte] = useState(() => gemerkt(SCHLUESSEL_HAERTE, 1, 1, 3));
  /* Die App ist jugendfrei (`APP_JUGENDFREI` im Server, der es auch erzwingt):
     kein Trinkmodus, kein Schalter dafür, nur harmlose Texte. */
  const [trinkWahl, setTrinkmodus] = useState(gemerkterTrinkmodus);
  const trinkmodus = trinkWahl && !inApp;
  const [stufe, setStufe] = useState<BotLevel>(gemerkteStufe);
  const [angebot, setAngebot] = useState<Angebot | null>(null);
  const [tischRegeln, setTischRegeln] = useState<PartyRegelsatz | null>(null);
  /* Minispiele, Inhalte, Themenpaket, Modus — minispiele/partykiste/Auswahl.tsx. */
  const auswahl = usePartyAuswahl(ich?.gast === true);
  /* Zusatzpakete (22.09.2026): Themenpakete, die dem Konto nicht gehoeren, sind gesperrt. */
  const sperre = useInhaltsSperren('partykiste');

  const tisch = useTable<PartykisteSicht>(tischId, 'partykiste');
  const sicht = tisch.view?.view ?? null;
  const sitze: SeatInfo[] = tisch.table?.seats ?? tisch.party?.seats ?? [];
  /* `rundeNr` zaehlt ab 0. Steht die Abrechnung, ist auch die laufende Runde gespielt. */
  const gespielt = !sicht || sicht.aufstellung ? 0 : sicht.rundeNr + (sicht.phase === 'ergebnis' ? 1 : 0);
  const ende = partieEnde(tisch.view, sicht?.fertig, tisch.table, sicht && { gespielt, geplant: sicht.runden });

  /*
   * Schirm an, solange das Turnier laeuft; summen, wenn man in einem
   * reihum-Spiel neu dran ist. Der Schluessel ist die Rundennummer: Reihum
   * kommt jeder Sitz je Runde genau einmal dran, beim Bus auch fuer drei
   * Tipps am Stueck — gesummt wird zum ersten, nicht zu jedem.
   */
  useTischwache({
    aktiv: sicht !== null && !ende.vorbei,
    dranSchluessel: !ende.vorbei && binReihumDran(sicht) && sicht ? `${sicht.rundeNr}` : null,
  });

  /*
   * Der Regelsatz, wie ihn dieses Menue einstellt — fuer beide Wege.
   *
   * Die Minispielliste hier ist nur noch Grundlage: Seit dem 22.09.2026
   * ersetzt `auswahl.regelsatz` sie durch die Wahl im Menue bzw. die
   * Vorgabe des Moduls (minispiele/partykiste/wahl.ts, `regelsatzAus`).
   */
  const regelsatz = useMemo<PartyRegelsatz>(
    () => ({
      minispiele: Object.keys(MINISPIEL_NAME) as PartyMinispiel[],
      trinkmodus,
      schluckFaktor: haerte,
    }),
    [trinkmodus, haerte],
  );

  /*
   * Der Regelsatz fürs Anlegen. Beim Einzelspiel liegt das Minispiel fest und
   * der Modus ist das Turnier — auch wenn im Browser von der gemischten Kiste
   * noch „Team" oder eine andere Minispielwahl gemerkt ist.
   */
  const { regelsatz: auswahlRegelsatz } = auswahl;
  const tischRegelsatz = useCallback(async (): Promise<Record<string, unknown>> => {
    const config = await auswahlRegelsatz(regelsatz);
    return einzel ? { ...config, minispiele: [einzel], modus: 'turnier' } : config;
  }, [auswahlRegelsatz, regelsatz, einzel]);

  /* Wer ich bin, entscheidet in der Lobby über den Startknopf. */
  useEffect(() => {
    let lebt = true;
    void api
      .me()
      .then((m) => {
        if (lebt) setIch(m);
      })
      .catch(() => {
        /* Ohne Antwort bleibt der Startknopf beim ersten Sitz — drücken darf
           ihn ohnehin jeder Sitzende, der Server prüft es. */
      });
    return () => {
      lebt = false;
    };
  }, []);

  /*
   * Im Wartesaal gibt es noch keine Sicht, also auch keinen Regelsatz aus der
   * Sicht — er kommt vom Server, festgeschrieben, wie ihn der Oeffner
   * eingestellt hat. NICHT das eigene Menue: Wer beigetreten ist, spielt mit
   * den Regeln des Tisches, nicht mit seinen Reglern von gestern.
   */
  useEffect(() => {
    if (!tischId || sicht) return;
    let lebt = true;
    void api
      .tableRules(tischId)
      .then((antwort) => {
        if (lebt) setTischRegeln(liesRegelsatz(antwort.config));
      })
      .catch(() => {
        /* Dann steht keine Regelzeile da — besser als eine geratene. */
      });
    return () => {
      lebt = false;
    };
  }, [tischId, sicht !== null]);

  /* Die Tabelle blendet sich beim Rundenwechsel von selbst wieder weg. */
  useEffect(() => {
    setTafel(false);
  }, [sicht?.rundeNr]);

  /**
   * Eine eigene Online-Runde aufmachen — MIT Regelsatz.
   *
   * Bis zum 22.09.2026 stand hier der Vorbehalt, ohne `config` zu schicken:
   * Eine mitgeschickte Kopie des Regelsatzes ueberstimmte das Modul, ohne dass
   * es irgendwo auffiele (CLAUDE.md, Tafelrunde). Der Vorbehalt galt einer
   * ABSCHRIFT — Zahlen, die niemand eingestellt hatte und die beim naechsten
   * Umbau des Moduls still veraltet waeren. `api.createTable` sagt selbst,
   * wann das Mitschicken richtig ist: "solange ein Bildschirm sie auch
   * wirklich einstellen laesst". Genau das tut das Menue jetzt fuer Haerte und
   * Trinkmodus, und Robins Entscheidung P6 vom selben Tag verlangt es: Der
   * Tischoeffner stellt ein, und es gilt auch online. Ohne `config` bekaeme
   * jeder Online-Tisch Trinkmodus an und Haerte 1, egal was eingestellt war.
   */
  const oeffneRunde = useCallback(async (): Promise<void> => {
    setFehler(null);
    setAngebot(null);
    setLaedt(true);
    try {
      /*
       * Zwoelf Plaetze, die Obergrenze des Moduls — nicht acht. Der Tisch
       * schrumpft beim Start ohnehin auf die Anwesenden (`startNow`), ein
       * grosser Tisch kostet also nichts; ein zu kleiner sperrt die Leute
       * neun bis zwoelf aus, obwohl das Spiel sie traegt. Die 8 stand hier,
       * weil sie von Golf abgeschrieben war, wo acht wirklich das Ende ist.
       */
      const { id } = await api.createTable({
        gameId: 'partykiste',
        seats: 12,
        rounds: runden,
        visibility: 'public',
        config: await tischRegelsatz(),
      });
      setTischId(id);
    } catch (e) {
      setFehler(tischFehler(e, tz('menue.fehler.runde')));
    } finally {
      setLaedt(false);
    }
  }, [runden, tischRegelsatz]);

  /**
   * Online spielen: eine offene Runde suchen — und ZEIGEN, bevor man sitzt.
   *
   * Bis zum 22.09.2026 trat der Knopf der ersten offenen Runde sofort bei.
   * Solange jeder Tisch dieselben Regeln hatte, war das egal; seit der
   * Oeffner einstellt, saesse man sonst stumm an einem Trinktisch, obwohl man
   * gerade "alkoholfrei" gewaehlt hat (P6: jeder sieht den Regelsatz vor dem
   * Beitritt). `/tables/:id/rules` darf jeder Angemeldete lesen.
   */
  const spieleOnline = useCallback(async (): Promise<void> => {
    setFehler(null);
    setLaedt(true);
    try {
      const liste = await api.tables('partykiste');
      const frei = liste.filter((zeile) => zeile.gameId === 'partykiste' && zeile.occupied < zeile.seats);
      /*
       * Seit dem 27.09.2026 gibt es Einzelspiele (einzelspiele.ts): Wer
       * Busfahrer sucht, soll an einem Busfahrer-Tisch landen, und wer die
       * gemischte Kiste sucht, an keinem (Robin: „nur Tische mit genau dem
       * Spiel"). Welches Spiel ein Tisch hat, steht nur in seinen Regeln —
       * also der Reihe nach nachsehen, höchstens acht Tische weit.
       */
      for (const offen of frei.slice(0, 8)) {
        const regeln = await api
          .tableRules(offen.id)
          .then((antwort) => liesRegelsatz(antwort.config))
          .catch(() => null);
        if (!tischPasst(regeln?.minispiele ?? null, einzel)) continue;
        setAngebot({ id: offen.id, host: offen.host, runden: offen.maxRounds, regeln });
        return;
      }
      setLaedt(false);
      await oeffneRunde();
    } catch {
      setFehler(tz('menue.fehler.runde'));
    } finally {
      setLaedt(false);
    }
  }, [oeffneRunde, einzel]);

  const trittBei = useCallback(async (id: string): Promise<void> => {
    setFehler(null);
    setLaedt(true);
    try {
      await api.joinTable(id);
      setAngebot(null);
      setTischId(id);
    } catch {
      setFehler(tz('menue.fehler.voll'));
      setAngebot(null);
    } finally {
      setLaedt(false);
    }
  }, []);

  /**
   * Gegen Bots: eigener Tisch, `on_request` und sofort mit Bots gefüllt.
   *
   * Ein Bot-Tisch in der öffentlichen Liste fängt genau die Leute ab, die
   * gerade Menschen suchen — dieselbe Begründung wie bei Filler und Golf.
   */
  const spieleGegenBots = useCallback(async (): Promise<void> => {
    setFehler(null);
    setLaedt(true);
    try {
      const { id } = await api.createTable({
        gameId: 'partykiste',
        seats: 1 + bots,
        rounds: runden,
        visibility: 'on_request',
        fillWithBots: true,
        botLevel: stufe,
        /* Derselbe Regelsatz wie online — bis zum 22.09.2026 stand hier fest
           `trinkmodus: true`, weil es keinen Schalter gab. */
        config: await tischRegelsatz(),
      });
      setTischId(id);
    } catch (e) {
      setFehler(tischFehler(e, tz('menue.fehler.tisch')));
    } finally {
      setLaedt(false);
    }
  }, [bots, runden, stufe, tischRegelsatz]);

  const verlasseUndZurueck = useCallback((): void => {
    const id = tischId;
    setTischId(null);
    if (id) void api.leaveTable(id).catch(() => {});
    onBack();
  }, [tischId, onBack]);

  const sende = useCallback((aktion: PartyAktion): void => tisch.send(aktion), [tisch]);
  /* Die Ansage fuer den Letzten beim „Weiter" — hier oben, weil der letzte
     Wurf des Abends mit dem Umschalten auf den Endstand zusammenfaellt. */
  const { angesagt, schliessen } = useNeuerWurf(tischId, sicht !== null, sicht?.letzterWurf ?? null);
  /* Rundenintro „Runde 5 · Imposter" — am Schlüssel Rundennummer, nicht an der Sicht (CLAUDE.md).
     Nicht während der Lager-Aufstellung und nicht im Endstand. */
  const intro = useRundenIntro(sicht && !ende.vorbei && !sicht.aufstellung ? sicht.rundeNr : null);

  /* ------------------------------------------------------------------ */
  /* Menü                                                                */
  /* ------------------------------------------------------------------ */

  if (!tischId) {
    return (
      <SpielRahmen
        gameId={einzel ? einzelKennung(einzel) : 'partykiste'}
        titel={einzel ? einzelName(einzel) : t('game.partykiste')}
        unter={einzel ? tz(trinkmodus ? 'menue.unter.einzel' : 'menue.unter.einzelOhne') : tz('menue.unter', { n: Object.keys(MINISPIEL_NAME).length })}
        akzent={PARTY_AKZENT}
        onBack={onBack}
        zurueckText={t('tisch.zurueck')}
        uebersicht="partykiste"
        fuss={
          angebot ? (
            <OffeneRunde
              neu
              angebot={angebot}
              laedt={laedt}
              onBeitreten={() => void trittBei(angebot.id)}
              onEigene={() => void oeffneRunde()}
              onAbbrechen={() => setAngebot(null)}
            />
          ) : (
            <>
              <button
                className="hb-kn is-gold is-haupt is-breit"
                type="button"
                data-pk-online=""
                onClick={() => void spieleOnline()}
                disabled={laedt}
              >
                {tz('menue.online')}
              </button>
              {/* „Gegen Bots" im Fuß wie in den anderen Einstiegen (28.11.2026
                  abends): Vorher stand er als Abschnitt unter den
                  Themenpaketen, also erst nach dem Rollen. */}
              <button
                className="hb-kn is-blau is-breit"
                type="button"
                data-pk-bots=""
                aria-expanded={botsOffen}
                onClick={() => setBotsOffen((an) => !an)}
              >
                {tz('menue.bots')}
              </button>
              <div className="spa-links">
                <CodeBeitritt spiel="partykiste" onBeigetreten={setTischId} />
              </div>
            </>
          )
        }
      >
        {einzel ? (
          <p className="spe-text">
            {tz('menue.text.einzel', { ansage: ansageFuer(einzel, trinkmodus) })}
          </p>
        ) : (
          <p className="spe-text">
            {tz(trinkmodus ? 'menue.text.trinken' : 'menue.text.strafpunkte', { n: Object.keys(MINISPIEL_NAME).length })}
          </p>
        )}
        <FragenHinweis minispiele={einzel ? [einzel] : null} />
        {fehler ? <p className="hb-fehler">{fehler}</p> : null}
        {/* Einstellungen und Themenpakete zugeklappt (28.11.2026 abends,
            Robin: „möglichst wenig Klicks ins Spiel", ohne Rollen). Die
            Kopfzeile sagt, was gerade gilt; wer etwas ändern will, klappt auf.
            Ein <details> und kein Blatt: Der Inhalt bleibt im Baum, und die
            Wahl gilt auch für „Online spielen", ohne dass jemand aufklappt. */}
        <details className="spe-klappe">
          <summary>
            <span>
              <strong>{tz('menue.einstellungen')}</strong>
              <small>
                {tz(trinkmodus ? 'menue.stand.trinken' : inApp ? 'menue.stand.app' : 'menue.stand.ohne', { n: runden, haerte: haerteName(haerte) ?? '' })}
              </small>
            </span>
            <span className="hb-pf" aria-hidden="true">
              ›
            </span>
          </summary>
        <Einstellungen
          neu
          jugendfrei={inApp}
          runden={runden}
          haerte={haerte}
          trinkmodus={trinkmodus}
          onRunden={(w) => {
            setRunden(w);
            merke(SCHLUESSEL_RUNDEN, w);
          }}
          onHaerte={(w) => {
            setHaerte(w);
            merke(SCHLUESSEL_HAERTE, w);
          }}
          onTrinkmodus={(an) => {
            setTrinkmodus(an);
            merke(SCHLUESSEL_TRINKMODUS, an ? '1' : '0');
          }}
        />
        <PartyAuswahl
          neu
          jugendfrei={inApp}
          einzel={einzel !== null}
          vorgabe={auswahl.vorgabe}
          wahl={auswahl.wahl}
          gast={auswahl.gast}
          trinkmodus={trinkmodus}
          onWahl={auswahl.setWahl}
          paketSperre={(paket) => sperre('paket', paket)}
        />
        </details>
        {botsOffen ? (
          <SpielAbschnitt titel={tz('menue.bots')}>
            <div className="spe-karte">
              <Regler
                neu
                titel={tz('menue.botzahl')}
                wert={bots}
                min={3}
                max={11}
                onWahl={(w) => {
                  setBots(w);
                  merke(SCHLUESSEL_BOTS, w);
                }}
              />
              <SpielWahl
                name={tz('menue.botstaerke')}
                werte={STUFEN.map((s) => ({ wert: s, text: tz(`menue.stufe.${s}`) }))}
                wert={stufe}
                onWahl={(s) => {
                  setStufe(s);
                  merke(SCHLUESSEL_STUFE, s);
                }}
              />
              <button
                className="hb-kn is-blau is-breit"
                type="button"
                data-pk-los=""
                onClick={() => void spieleGegenBots()}
                disabled={laedt}
              >
                {tz('menue.los')}
              </button>
            </div>
          </SpielAbschnitt>
        ) : null}
      </SpielRahmen>
    );
  }

  /* ------------------------------------------------------------------ */
  /* Lobby                                                               */
  /* ------------------------------------------------------------------ */

  if (!sicht) {
    if (tisch.table?.status !== 'waiting') {
      return <TischVerbindet fehler={tisch.error} erneut={tisch.reconnect} zurueck={verlasseUndZurueck} />;
    }
    const lobbyRunden = tisch.table?.rounds ?? runden;
    return (
      <RegelsatzKontext.Provider value={{ regeln: tischRegeln, runden: lobbyRunden }}>
        <Lobby
          sitze={sitze}
          meineKennung={ich?.id ?? null}
          verbunden={tisch.connected}
          runden={lobbyRunden}
          onStart={() => tisch.startNow()}
          onZurueck={verlasseUndZurueck}
        />
      </RegelsatzKontext.Provider>
    );
  }

  /* ------------------------------------------------------------------ */
  /* Turnier                                                             */
  /* ------------------------------------------------------------------ */

  /* Abgebrochen: nicht der eigene Endstand. Der kroent einen Sieger, und hier
     hat niemand gewonnen. */
  if (ende.abgebrochen && tisch.view) {
    return (
      <>
        <AbbruchEnde
          view={tisch.view}
          party={tisch.party}
          table={tisch.table}
          grund={ende.grund}
          runden={gespielt}
          onLeave={verlasseUndZurueck}
        />
        {/* Der letzte Wurf faellt genau beim Umschalten auf das Ende, auch hier. */}
        <LetzterSchicht wurf={angesagt} sitze={sitze} ich={sicht.sitz} trinkmodus={sicht.trinkmodus} onZu={schliessen} />
      </>
    );
  }

  if (sicht.fertig) {
    return (
      <Endstand sicht={sicht} sitze={sitze} wurf={angesagt} onZu={schliessen} onFertig={verlasseUndZurueck} />
    );
  }

  /* Team-Abend: Vor der ersten Runde stellt der Tischoeffner die Lager auf (Lager.tsx). */
  if (sicht.aufstellung) return <AufstellungSeite sicht={sicht} sitze={sitze} sende={sende} onVerlassen={verlasseUndZurueck} />;

  const binFertig = sicht.gehandelt.includes(sicht.sitz);

  return (
    <main className="pk-seite pk-tisch" data-szene={sicht.art}>
      {/* Kulisse je Minispiel (Szene.tsx) — hinter allem, nimmt keine Tipps an. */}
      <Szene art={sicht.art} />
      <TischKopf
        sicht={sicht}
        sitze={sitze}
        tafel={tafel}
        onTafel={() => setTafel((an) => !an)}
        onVerlassen={verlasseUndZurueck}
        frist={tisch.view?.phaseDeadline ?? null}
      />
      {intro !== null ? <RundenIntro sicht={sicht} /> : null}
      <LetzterSchicht wurf={angesagt} sitze={sitze} ich={sicht.sitz} trinkmodus={sicht.trinkmodus} onZu={schliessen} />
      {/* Die Sicht traegt den Regelsatz selbst — sie passt auf PartyRegelsatz. */}
      <Regelzeile regeln={sicht} />
      {sicht.rundeNr === 0 ? <FragenHinweis minispiele={sicht.minispiele} className="pk-ansage" /> : null}
      {/* Die geltende Regel-Karte steht ueber JEDER Runde — gebrochen wird sie in den anderen. */}
      <AktiveRegel sicht={sicht} sitze={sitze} sende={sende} />

      {!tisch.connected ? (
        <p className="pk-fehler">{tz('menue.keineVerbindung')}</p>
      ) : null}

      {tafel ? (
        <section className="pkn-stand" aria-label={tz('tisch.standTitel', { n: sicht.rundeNr + 1 })}>
          <h2 className="pkn-stand-titel">{tz('tisch.standTitel', { n: sicht.rundeNr + 1 })}</h2>
          <Tabelle sicht={sicht} sitze={sitze} />
        </section>
      ) : (
        <>
          <p className="pk-ansage">{ansageFuer(sicht.art, sicht.trinkmodus)}</p>
          <Runde
            sicht={sicht}
            sitze={sitze}
            sende={sende}
            frist={tisch.view?.phaseDeadline ?? null}
            meldeUnbekannt={ich?.stage === 'staging' ? (name) => meldeUnbekannt(sicht, name, tischId) : undefined}
          />
          {/*
           * „Passt nicht" (27.09.2026): nur auf staging, wie der Bug-Knopf
           * (`me.stage`); ob die Runde einen Eintrag zeigt, entscheidet der
           * Knopf selbst — sein offenes Blatt soll ein Weiterschalten der
           * Runde ueberleben.
           */}
          {ich?.stage === 'staging' ? (
            <PasstNicht
              gezeigt={sicht.gezeigt ?? []}
              tischId={tischId}
              stufe={sicht.eskalation?.inhaltsHaerte ?? sicht.inhaltsHaerte ?? null}
            />
          ) : null}
          {sicht.phase === 'ergebnis' ? (
            <Abrechnung sicht={sicht} sitze={sitze} binFertig={binFertig} sende={sende} />
          ) : null}
        </>
      )}
    </main>
  );
}

/**
 * „Kenn ich nicht" auf staging: den getauschten Namen still als „unbekannt"
 * melden (06.12.2026, Robins Entscheidung) — so sammelt sich, welche Namen am
 * Tisch keiner kennt, ohne dass jemand das Blatt von „Passt nicht" aufmacht.
 * Die Kennung kommt aus `gezeigt` (das Modul fuehrt fremde Namen dort mit),
 * nicht aus einer Abschrift des Katalogs. Ein Fehler beim Melden bleibt
 * still: Der Tausch selbst geht als Aktion ueber den Tisch und haengt nicht
 * daran.
 */
function meldeUnbekannt(sicht: PartykisteSicht, name: string, tischId: string | null): void {
  const eintrag = (sicht.gezeigt ?? []).find((g) => g.katalog === 'identitaeten' && g.text === name);
  if (!eintrag) return;
  const stufe = sicht.eskalation?.inhaltsHaerte ?? sicht.inhaltsHaerte ?? null;
  void api
    .partykisteMelden({
      katalog: eintrag.katalog,
      kennung: eintrag.kennung,
      grund: 'unbekannt',
      ...(tischId ? { tischId } : {}),
      ...(stufe === 1 || stufe === 2 || stufe === 3 ? { stufe } : {}),
    })
    .catch(() => undefined);
}

/* --------------------------------------------------------------------------
 * Kopf am Tisch und Endstand
 *
 * Eigene Bausteine statt Zeilen im Bildschirm, damit der Schaukasten
 * (proben/partykiste/Schaukasten.tsx) genau das zeichnet, was am Tisch steht,
 * statt einer Abschrift: Eine Abschrift bliebe beim Uebersetzen deutsch, und
 * das Vorher-Nachher-Bild zeigte den Fehler nicht.
 * ----------------------------------------------------------------------- */

export function TischKopf({
  sicht,
  sitze = [],
  tafel,
  onTafel,
  onVerlassen,
  frist = null,
}: {
  sicht: PartykisteSicht;
  sitze?: readonly SeatInfo[];
  tafel: boolean;
  onTafel: () => void;
  onVerlassen: () => void;
  frist?: number | null;
}): React.JSX.Element {
  /* Seit 06.12.2026 das Kopfband mit Messingteilen und Spielerschildern
     (minispiele/partykiste/TischNeu.tsx) — wie Kegeln, Golf und Tafelrunde. */
  return (
    <Kopfband sicht={sicht} sitze={sitze} tafel={tafel} onTafel={onTafel} onVerlassen={onVerlassen} frist={frist} />
  );
}

export function Endstand({
  sicht,
  sitze,
  wurf,
  onZu,
  onFertig,
  sofort,
}: {
  sicht: PartykisteSicht;
  sitze: SeatInfo[];
  wurf: PartyLetzterWurf | null;
  onZu: () => void;
  onFertig: () => void;
  /** Treppchen ohne Aufdecken — für den Schaukasten. */
  sofort?: boolean;
}): React.JSX.Element {
  /*
   * Im Team-Abend kommt der Platz aus dem Lager (Wertung.tsx): Das halbe
   * Siegerlager stünde auf Platz 1 — ein Treppchen mit drei Ersten erzählt
   * nichts. Dort bleibt es bei der Lager- und der Personentabelle.
   */
  const treppchen = !sicht.lager;
  return (
    <main className="pk-seite pk-tisch pkn-endstand" data-szene="endstand">
      <Kopfband
        sicht={sicht}
        sitze={sitze}
        titel={tz('tisch.endstand')}
        unter={tz('tisch.vorbei')}
        onVerlassen={onFertig}
      />
      <LetzterSchicht wurf={wurf} sitze={sitze} ich={sicht.sitz} trinkmodus={sicht.trinkmodus} onZu={onZu} />
      <h2 className="pk-endtitel">{tz('tisch.endstand')}</h2>
      {treppchen ? <Siegertreppchen sicht={sicht} sitze={sitze} sofort={sofort} /> : null}
      <Tabelle sicht={sicht} sitze={sitze} ab={treppchen ? 3 : 0} />
      <div className="pk-wahl pkn-fuss">
        <button className="pk-knopf is-haupt" type="button" onClick={onFertig}>
          {tz('tisch.fertigKnopf')}
        </button>
      </div>
    </main>
  );
}

/* --------------------------------------------------------------------------
 * Lobby
 *
 * Exportiert fuer den Schaukasten: Der Wartesaal braucht sonst einen
 * echten Tisch mit Leitung.
 * ----------------------------------------------------------------------- */

export function Lobby({
  sitze,
  meineKennung,
  verbunden,
  runden,
  onStart,
  onZurueck,
}: {
  sitze: readonly SeatInfo[];
  meineKennung: string | null;
  verbunden: boolean;
  runden: number;
  onStart: () => void;
  onZurueck: () => void;
}): React.JSX.Element {
  const anwesend = sitze.filter((s) => s.accountId !== null || s.isBot);
  const host = sitze[0] ?? null;
  /*
   * Host ist, wer auf Sitz 0 sitzt. Starten DARF laut Server jeder Sitzende —
   * der Knopf steht trotzdem nur bei einem, weil sonst zwei Leute gleichzeitig
   * starten und einer sich wundert.
   */
  const binHost = host !== null && meineKennung !== null && host.accountId === meineKennung;
  const genug = anwesend.length >= 4;

  return (
    <SpielRahmen
      gameId="partykiste"
      titel={tz('lobby.titel')}
      unter={tz('lobby.unter', { da: anwesend.length, alle: sitze.length, n: runden })}
      akzent={PARTY_AKZENT}
      onBack={onZurueck}
      zurueckText={t('tisch.zurueck')}
      fuss={
        binHost ? (
          <>
            <button
              className="hb-kn is-gold is-haupt is-breit"
              type="button"
              data-pk-start=""
              onClick={onStart}
              disabled={!verbunden || !genug}
            >
              {tz('lobby.starten')}
            </button>
            {!genug ? <p className="hb-klein">{tz('lobby.abVier')}</p> : null}
          </>
        ) : (
          <p className="hb-klein" aria-live="polite">
            {tz('lobby.warten', { name: host?.displayName ?? tz('lobby.derErste') })}
          </p>
        )
      }
    >
      <LobbyRegelzeile />
      {!verbunden ? <p className="hb-fehler">{tz('menue.keineVerbindung')}</p> : null}
      <Einladung neu spiel="partykiste" />
      <SpielAbschnitt titel={tz('tisch.spieler')} zusatz={`${anwesend.length}/${sitze.length}`}>
        <ul className="hb-liste spe-gruppe">
          {sitze.map((platz) => {
            const eigen = meineKennung !== null && platz.accountId === meineKennung;
            const leer = platz.accountId === null && !platz.isBot;
            return (
              <li
                key={platz.seat}
                className={`spe-zeile spe-sitz${leer ? '' : ' is-besetzt'}`}
                data-pk-sitz={platz.seat}
                data-leer={leer ? '' : undefined}
                data-eigen={eigen ? '' : undefined}
              >
                <span>
                  <strong>{leer ? t('tisch.frei') : (platz.displayName ?? (platz.isBot ? t('tisch.bot') : tz('lobby.spieler')))}</strong>
                </span>
                {eigen ? <span className="spe-marke">{tz('du')}</span> : null}
              </li>
            );
          })}
        </ul>
      </SpielAbschnitt>
      {/* Melden und Blockieren (Apple 1.2): Hier gibt es keine Profil-Links. */}
      <MitspielerMelden sitze={sitze} ich={meineKennung} />
      <GastHinweis sitze={sitze} className="spe-text" />
    </SpielRahmen>
  );
}
