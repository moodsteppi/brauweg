/**
 * GolfNeu — die Oberfläche von Golf, seit dem 29.11.2026 der Standard. Das
 * alte screens/Golf.tsx bleibt über `?golf=alt` erreichbar
 * (minispiele/golf/neu/schalter.ts, docs/GOLF-NEU-UMSETZUNG.md, Abschnitt 3).
 *
 * DIESE DATEI IST DIE HÜLLE: Tisch halten (`useTable`), die Brücke zum
 * Gleichschritt (`Golfnetz`), Suche, Tische aufmachen, Ergebnis melden,
 * zwischen den Seiten wechseln. Gezeichnet wird in den Bausteinen unter
 * minispiele/golf/neu/ — dort steht auch jeweils, warum.
 *
 * Der Ablauf ist der des alten Bildschirms: ohne Tisch der Einstieg, mit
 * Tisch aber ohne Sicht der Wartesaal (bzw. das Ladebild, wenn der Tisch von
 * selbst startet), mit Sicht die Partie, danach der Abschluss. Die
 * Serveranbindung ist dieselbe — Golf bleibt Echtzeit im Gleichschritt:
 * Über die Leitung gehen nur Schläge, die Physik läuft auf jedem Gerät.
 *
 * DER BILDSCHIRM BILDET KEINE REGEL NACH. Ob geschlagen werden darf, sagt
 * der Kern; die Rangliste kommt aus `platzierungen` (abschluss.ts); der
 * Regelsatz eines Tisches ist der der gewählten Spielart, wie das Modul ihn
 * liefert — eine eigene Kopie ginge am Modul vorbei (CLAUDE.md, Tafelrunde).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { api, type Me, type Spielart } from '../api';
import { t } from '../i18n';
import { tn } from '../i18n/einsetzen';
import { tischFehler, useInhaltsSperren } from '../inhaltspakete';
import type { Abschlussdaten } from '../minispiele/golf/abschluss';
import { letztesLochZuEnde, useErgebnismeldung } from '../minispiele/golf/ergebnismeldung';
import { farbeAus, farbtafel, naechsteFarbe } from '../minispiele/golf/farben';
import { loeseBahnen } from '../minispiele/golf/karte';
import { Golfnetz } from '../minispiele/golf/netz';
import { GolfReplay } from '../minispiele/golf/ReplayAnsicht';
import { eingabeAusKern, type ReplayEingabe } from '../minispiele/golf/replay';
import type { GolfSicht } from '../minispiele/golf/sicht';
import { Abschluss, mitServerPlaetzen } from '../minispiele/golf/neu/Abschluss';
import { GOLF_NEU_KARTEN, ersteBahn } from '../minispiele/golf/neu/bahnkatalog';
import { AKZENT, BOTS_MAX, BOT_STUFEN, BotsSeite, EinstiegSeite } from '../minispiele/golf/neu/Einstieg';
import { bahnsatzDesTisches, nurNeueSpielarten } from '../minispiele/golf/neu/filter';
import { gemerkteZahl, gemerkterText, merke, sitzNamen } from '../minispiele/golf/neu/helfer';
import { Ladebild } from '../minispiele/golf/neu/Ladebild';
import { Partie } from '../minispiele/golf/neu/Partie';
import { SucheSeite } from '../minispiele/golf/neu/Suche';
import { useTischRegeln } from '../minispiele/golf/neu/useTischRegeln';
import { WartesaalSeite } from '../minispiele/golf/neu/Wartesaal';
import type { BotLevel, PartyMessage, SeatInfo, TaktMessage, ViewMessage } from '../protocol';
import { spielartName } from '../spielarten/SpielartKarten';
import { useSchnellsuche } from '../spielarten/useSchnellsuche';
import { useSpielarten } from '../spielarten/useSpielarten';
import { useTable } from '../useTable';
import { SpielRahmen } from './SpielEinstieg';

/* Eigene Merkplätze: Was jemand im neuen Golf einstellt, soll das alte nicht umstellen. */
const SCHLUESSEL_BOTS = 'golf.neu.bots';
const SCHLUESSEL_STUFE = 'golf.neu.botstufe';

/** Über welchen Knopf der Tisch entstand — entscheidet, ob ein Wartesaal kommt und was „Noch einmal" tut. */
type Weg = 'quick' | 'bots' | 'freunde';

/**
 * Die Ballfarben dieser Runde, je Sitz eine.
 *
 * Der Server liefert nur den WUNSCH je Sitz und prüft ihn nicht gegen die
 * anderen. Doppelfrei wird es mit `farbtafel` — einer reinen Funktion, die
 * auf jedem Gerät dieselbe Antwort gibt (wie im alten Bildschirm).
 */
function farbenDerSitze(sitze: readonly SeatInfo[], plaetze: number): number[] {
  const anzahl = Math.max(plaetze, sitze.length, 1);
  const wuensche: (number | null)[] = new Array(anzahl).fill(null);
  for (const platz of sitze) {
    if (platz.seat >= 0 && platz.seat < anzahl) wuensche[platz.seat] = platz.farbe ?? null;
  }
  return farbtafel(wuensche);
}

export function GolfNeu({
  startTisch,
  onBack,
  onAnderesGolf,
}: {
  /** Tisch aus dem „Weiterspielen" des Hubs. Sonst fängt alles im Einstieg an. */
  startTisch?: string | null;
  onBack: () => void;
  /**
   * Der Tisch spielt einen ALTEN Kurs — App.tsx öffnet ihn dann im alten
   * Bildschirm (neu/filter.ts, `bahnsatzDesTisches`). Ohne diese Angabe
   * spielt dieser Bildschirm auch alte Tische, wie bisher.
   */
  onAnderesGolf?: (tischId: string) => void;
}): React.JSX.Element {
  const [tischId, setTischId] = useState<string | null>(startTisch ?? null);
  const [weg, setWeg] = useState<Weg | null>(null);
  const [botsOffen, setBotsOffen] = useState(false);
  const [bots, setBots] = useState(() => gemerkteZahl(SCHLUESSEL_BOTS, 3, 1, BOTS_MAX));
  const [stufe, setStufe] = useState<BotLevel>(() => gemerkterText(SCHLUESSEL_STUFE, BOT_STUFEN, 'standard'));
  const sperre = useInhaltsSperren('golf');
  const kursSperre = (kurs: string): string | null => sperre('kurs', kurs) ?? null;
  /* Nur die neuen Kurse — die alten zeigt das alte Golf (filter.ts). */
  const spielartwahl = nurNeueSpielarten(useSpielarten('golf'));
  const kursArt = spielartwahl.gewaehlt;
  const suche = useSchnellsuche('golf', (id) => {
    setWeg('quick');
    setTischId(id);
  });
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [ich, setIch] = useState<Me | null>(null);
  /**
   * Der Beitrittscode, zusammen mit dem Tisch, zu dem er gehört: Ein Code
   * ohne seinen Tisch überlebte den Tischwechsel und lüde an den alten ein.
   */
  const [codeStand, setCodeStand] = useState<{ tisch: string; code: string } | null>(null);
  const [abschluss, setAbschluss] = useState<Abschlussdaten | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  /** Offenes Replay: welches Loch, und die beim Knopfdruck eingefrorene Eingabe. */
  const [replay, setReplay] = useState<{ loch: number; eingabe: ReplayEingabe } | null>(null);

  /*
   * Die Brücke zum Gleichschritt lebt länger als jeder Render und darf
   * deshalb nicht in einem State liegen. Sie wird beim ersten Bedarf gebaut
   * und beim Tischwechsel weggeworfen.
   */
  const netzRef = useRef<Golfnetz | null>(null);
  const sendRef = useRef<(a: unknown) => void>(() => {});
  const sendTaktRef = useRef<(d: { takt: number; grenzTakt: number; pruef: string }) => void>(() => {});
  const neuVerbindenRef = useRef<() => void>(() => {});

  const holeNetz = useCallback((): Golfnetz => {
    let netz = netzRef.current;
    if (netz === null) {
      netz = new Golfnetz({
        sende: (a) => sendRef.current(a),
        sendeTakt: (d) => sendTaktRef.current(d),
        neuVerbinden: () => neuVerbindenRef.current(),
        jetzt: () => performance.now(),
        karten: GOLF_NEU_KARTEN,
        melde: (text) => setHinweis(text),
      });
      netzRef.current = netz;
    }
    return netz;
  }, []);

  /*
   * Herzschläge und Sichten gehen am React-Zustand VORBEI direkt in den Kern:
   * Eine Sicht, die erst über einen Effekt ankommt, kann sich um hunderte
   * Millisekunden verspäten — der Kern rechnete derweil über den Takt des
   * Schlags hinweg und führte ihn verschoben aus.
   */
  const beiTakt = useCallback((m: TaktMessage) => holeNetz().fremderTakt(m.takt), [holeNetz]);
  const beiSicht = useCallback((m: ViewMessage<GolfSicht>) => holeNetz().nimmSicht(m.view), [holeNetz]);
  const beiAbweisung = useCallback(() => holeNetz().abgewiesen(), [holeNetz]);

  const tisch = useTable<GolfSicht>(tischId, 'golf', beiTakt, beiSicht, beiAbweisung);
  sendRef.current = tisch.send;
  sendTaktRef.current = tisch.sendTakt;
  neuVerbindenRef.current = tisch.reconnect;
  const tischRegeln = useTischRegeln({
    tischId,
    regelstand: tisch.table?.regelstand,
    setRules: tisch.setRules,
  });

  const sicht = tisch.view?.view ?? null;
  const eigenerSitz = tisch.view?.seat ?? -1;
  const tischSitze = tisch.table?.seats ?? tisch.party?.seats ?? [];
  const farbnummern = farbenDerSitze(tischSitze, sicht?.sitze ?? tischSitze.length);
  /* Gemerkt an den Nummern, nicht neu je Zeichnen: Jede Sicht (jeder Schlag
     am Tisch) zeichnet diesen Bildschirm neu, und ein neues Feld liefe sonst
     bis in die 3D-Bühne durch (Partie.tsx, `memo` am Bühnenrahmen). */
  const farbSchluessel = farbnummern.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Der Schlüssel IST der Inhalt von farbnummern.
  const farben = useMemo(() => farbnummern.map(farbeAus), [farbSchluessel]);
  const gastAmTisch = tischSitze.some((s) => s.gast === true);

  /*
   * Ein ALTER Tisch gehört ins alte Golf (Spiegelbild der Regel in
   * screens/Golf.tsx): Der Wartesaal hier kennt nur die neuen Kurse — ein
   * Gastgeber könnte weder den alten Kurs noch Bahnwahl oder Modus
   * einstellen, und ein Tipp auf einen neuen Kurs machte den Tisch still zu
   * einem neuen. Laufend ginge es zwar (die alte Welt läuft in
   * faehigkeit-anbindung.ts mit), aber derselbe Tisch sähe dann vor und nach
   * dem Start verschieden aus. Ohne `onAnderesGolf` bleibt alles, wie es war.
   */
  const bahnsatz = tischId === null ? null : bahnsatzDesTisches(tischRegeln.regeln, sicht);
  const anderesGolf = onAnderesGolf !== undefined && bahnsatz === 'alt';
  /*
   * Kurswahl und Start erst, wenn feststeht, dass DIESER Tisch hierher gehört.
   * Der Wartesaal steht schon, während der Regelsatz noch lädt (der WebSocket
   * ist schneller als der HTTP-Ruf) — ein Tipp in diesem Fenster schickte
   * einem alten Tisch einen neuen Regelsatz oder startete ihn aus der
   * falschen Ansicht. Ohne `onAnderesGolf` genügt, dass er geholt ist.
   */
  const steuerbar = bahnsatz === 'neu' || (onAnderesGolf === undefined && bahnsatz !== null);
  const anderesGolfRef = useRef(onAnderesGolf);
  anderesGolfRef.current = onAnderesGolf;
  useEffect(() => {
    if (anderesGolf && tischId !== null) anderesGolfRef.current?.(tischId);
  }, [anderesGolf, tischId]);

  /*
   * Die Rangfolge des Servers zum Ausgang. Der Server schickt nach dem
   * letzten Zug erst die Sicht (mit `ausgang`), DANN die Partienachricht mit
   * den neuen Plätzen — für einen Augenblick stünden sonst die Plätze von
   * vor dem Ende (alle auf 1) neben einem bestätigten Ausgang, und jeder
   * sähe kurz „Gewonnen!". Gemerkt wird deshalb die letzte Partienachricht
   * VOR dem Ausgang; erst eine neuere zählt. Bei strittigem Ausgang sind die
   * alten Plätze schon die richtigen (alle auf 1), und der Server schickt
   * eine wortgleiche Nachricht gar nicht erst noch einmal. Wer erst nach dem
   * Ende dazukommt (Neuladen), hat nie eine Nachricht von davor gesehen.
   */
  const ausgang = sicht?.ausgang ?? null;
  const partieVorAusgang = useRef<PartyMessage | null | undefined>(undefined);
  if (ausgang === null && sicht !== null) partieVorAusgang.current = tisch.party;
  const serverPlaetze =
    ausgang !== null && tisch.party !== null && (ausgang.strittig || tisch.party !== partieVorAusgang.current)
      ? tisch.party.standings
      : null;

  /* Beim Tischwechsel fängt alles von vorn an — auch der Kern. */
  useEffect(() => {
    partieVorAusgang.current = undefined;
    netzRef.current = null;
    setAbschluss(null);
    setHinweis(null);
    setReplay(null);
  }, [tischId]);

  /*
   * Lebt dieser Besuch noch? Kommt die Antwort von `createTable` erst, wenn
   * der Bildschirm schon weg ist („Mit Freunden" und sofort zurück), säße man
   * an einem Tisch, den niemand mehr anzeigt — er bliebe als „Weiterspielen"
   * im Hub stehen. Dann wird er gleich wieder verlassen.
   */
  const lebtRef = useRef(true);
  useEffect(() => {
    lebtRef.current = true;
    return () => {
      lebtRef.current = false;
    };
  }, []);

  /* Wer ich bin, entscheidet im Wartesaal über den Startknopf. */
  useEffect(() => {
    let lebt = true;
    void Promise.resolve()
      .then(() => api.me())
      .then((m) => {
        if (lebt) setIch(m);
      })
      .catch(() => {
        /* Ohne Antwort gibt es keinen Startknopf; der Gastgeber lädt neu. */
      });
    return () => {
      lebt = false;
    };
  }, []);

  /** Den Herzschlag absetzen, solange eine Partie läuft. */
  const sichtDa = sicht !== null;
  useEffect(() => {
    if (!sichtDa) return;
    const takt = window.setInterval(() => netzRef.current?.herzschlag(), 250);
    return () => window.clearInterval(takt);
  }, [sichtDa]);

  /*
   * Der Beitrittscode für Link und Anzeige. Wer den Tisch aufgemacht hat,
   * kennt ihn schon aus der Antwort; wer dazukam oder neu lädt, holt ihn —
   * am Schlüssel aus Tisch und „wartet", nicht an der Tischnachricht.
   */
  const code = codeStand !== null && codeStand.tisch === tischId ? codeStand.code : null;
  const wartet = tischId !== null && !sichtDa && tisch.table?.status === 'waiting';
  useEffect(() => {
    if (!wartet || tischId === null || code !== null) return;
    let lebt = true;
    void Promise.resolve()
      .then(() => api.tischMitCode(tischId))
      .then(({ table }) => {
        if (lebt && table.status === 'waiting' && table.joinCode) setCodeStand({ tisch: tischId, code: table.joinCode });
      })
      .catch(() => {
        /* Ohne Code kein Link. Das Einladen-Blatt geht trotzdem. */
      });
    return () => {
      lebt = false;
    };
  }, [wartet, tischId, code]);

  /* ---------------------------------------------------------------- */

  /** Wie viele Löcher ein Kurs hat — die Bahnzahl seiner Spielart (`runden`). */
  const lochzahl = (kurs: string | null): number | null =>
    spielartwahl.spielarten?.find((art) => art.id === kurs)?.runden ?? null;

  /** `kurs` ist die Spielart des Tisches; ohne Angabe die im Einstieg gewählte. */
  const oeffneTisch = useCallback(
    async (art: Weg, mitBots: boolean, kurs: Spielart | null = kursArt): Promise<void> => {
      if (kurs === null) return;
      setFehler(null);
      setLaedt(true);
      try {
        const { id, joinCode } = await api.createTable({
          gameId: 'golf',
          seats: mitBots ? 1 + bots : 8,
          // Die Bahnzahl des Kurses kommt mit der Spielart; ohne sie die Vorgabe des alten Golf.
          rounds: kurs.runden ?? 9,
          visibility: 'on_request',
          ...(mitBots ? { fillWithBots: true, botLevel: stufe } : {}),
          // Der Regelsatz der Spielart, UNVERÄNDERT wie das Modul ihn liefert
          // (Kurs, Bahnsatz, Fun-Modus) — keine eigene Kopie, nichts umgestellt.
          config: kurs.config,
        });
        if (!lebtRef.current) {
          void api.leaveTable(id).catch(() => {});
          return;
        }
        setWeg(art);
        setBotsOffen(false);
        setTischId(id);
        if (joinCode) setCodeStand({ tisch: id, code: joinCode });
      } catch (e) {
        if (lebtRef.current) setFehler(tischFehler(e, t(mitBots ? 'golf.menue.fehlerBots' : 'golf.menue.fehlerOnline')));
      } finally {
        if (lebtRef.current) setLaedt(false);
      }
    },
    [kursArt, bots, stufe],
  );

  const starteSuche = useCallback(
    (kurs: Spielart | null = kursArt): void => {
      if (kurs === null) return;
      setFehler(null);
      void suche.starte(kurs.config);
    },
    [kursArt, suche],
  );

  /** Den Tisch verlassen und zurück in den Einstieg von Golf. */
  const verlasse = useCallback((): void => {
    const id = tischId;
    setTischId(null);
    setAbschluss(null);
    setWeg(null);
    if (id) void api.leaveTable(id).catch(() => {});
    if (startTisch) onBack();
  }, [tischId, startTisch, onBack]);

  /**
   * Das Ergebnis melden — und nachmelden, bis es in der Sicht steht
   * (ergebnismeldung.ts, für beide Golf-Bildschirme).
   */
  const { melde: meldeErgebnis, verlasseNachMeldung } = useErgebnismeldung({
    tischId,
    tisch,
    netz: () => netzRef.current,
    verlasseTisch: (id) => void api.leaveTable(id).catch(() => {}),
  });

  const verlasseUndZurueck = (): void => {
    const id = tischId;
    /*
     * Wer das letzte Loch hinter sich hat, hat zu Ende gespielt, auch wenn
     * die Schaupause noch läuft: melden und die Endtafel zeigen, aber NICHT
     * gehen. `leaveTable` liefe über HTTP, könnte die Meldung überholen und
     * verwürfe am Tisch mit einem Menschen und Bots die ganze Partie. Der
     * nächste Tipp auf Zurück geht hinaus, sobald die Meldung bestätigt ist.
     */
    const zustand = netzRef.current?.kern?.zustand();
    if (abschluss === null && zustand !== undefined && letztesLochZuEnde(zustand)) {
      setAbschluss(meldeErgebnis(zustand));
      return;
    }
    /*
     * Erst aufgeben, dann gehen: Die Plattform meldet einen Abwesenden erst
     * nach Minuten ab, und bis dahin warteten die anderen an jedem Loch auf
     * einen Ball, den niemand mehr schlägt. Nach dem Ende ist die Aufgabe
     * harmlos — das Modul weist sie ab, ohne etwas zu ändern.
     */
    if (id && tisch.view !== null && abschluss === null) tisch.send({ art: 'aufgabe' });
    const gehe = (): void => {
      if (id) void api.leaveTable(id).catch(() => {});
      onBack();
    };
    // Nur auf der Endtafel steht eine Meldung aus; wer vorher aussteigt, geht sofort.
    if (abschluss === null) gehe();
    else verlasseNachMeldung('zurueck', gehe);
  };

  /**
   * Die Spielart, die an diesem Tisch gespielt wurde — nicht die, die gerade
   * im Einstieg gewählt ist: Wer über Einladung, Code oder „Weiterspielen"
   * kam oder im Wartesaal umgestellt wurde, hat etwas anderes gespielt.
   * Gelesen aus dem Regelsatz des Tisches, sonst aus den Bahnen der Partie.
   */
  const gespielteArt = (): Spielart | null => {
    const kurs = tischRegeln.kurs ?? netzRef.current?.karten[0]?.kurs ?? null;
    if (kurs === null) return null;
    return spielartwahl.spielarten?.find((art) => art.config.kurs === kurs || art.id === kurs) ?? null;
  };

  /**
   * „Noch einmal": denselben Weg mit demselben Kurs noch einmal gehen. Der
   * Tisch ist zu dem Zeitpunkt beendet; das Verlassen räumt nur den eigenen
   * Platz, damit „Weiterspielen" im Hub ihn nicht mehr anbietet. Ein Tisch
   * mit Freunden (oder einer, an den man zurückkehrte) lässt sich nicht von
   * hier aus neu verabreden — dort steht der Einstieg mit dem gespielten Kurs.
   */
  const nochmal = (): void => {
    const wegVorher = weg;
    /*
     * Ein Tisch, der von außen kam (Gruppe auf dem Start, Weiterspielen,
     * Einladung), hat keinen eigenen Weg. „Noch einmal" führte dann in den
     * Golf-Einstieg — weg von der Gruppe, die auf dem Start lebt (Robin,
     * 29.11.2026: „nicht mehr in einer Lobby"). Zurück dorthin, wo man herkam;
     * die nächste Runde startet, wer in der Gruppe führt.
     */
    if (wegVorher === null && startTisch) {
      verlasseUndZurueck();
      return;
    }
    verlasseNachMeldung('nochmal', () => {
      const kurs = gespielteArt();
      verlasse();
      if (kurs === null) return;
      spielartwahl.waehle(kurs.id);
      if (wegVorher === 'bots') void oeffneTisch('bots', true, kurs);
      else if (wegVorher === 'quick') starteSuche(kurs);
    });
  };

  /** Replay eines Lochs öffnen — die Ereignisse werden JETZT aus dem Kern kopiert. */
  const oeffneReplay = (loch: number): void => {
    if (sicht === null) return;
    const eingabe = eingabeAusKern(sicht, netzRef.current?.kern ?? null);
    if (eingabe !== null) setReplay({ loch, eingabe });
  };
  /* Vorerst die 2D-Ansicht des alten Golf (docs/GOLF-NEU-PLAN.md, Abschnitt 4). */
  const replayAnsicht =
    replay === null ? null : (
      <GolfReplay
        eingabe={replay.eingabe}
        loch={replay.loch}
        eigenerSitz={eigenerSitz}
        farben={farben}
        laeuftWeiter={abschluss === null}
        onSchliessen={() => setReplay(null)}
        katalog={GOLF_NEU_KARTEN}
      />
    );

  /* Gleich übernimmt der alte Bildschirm — bis dahin kein neuer Wartesaal, der kurz aufblitzt. */
  if (anderesGolf) return <Ladebild onAbbrechen={verlasse} />;

  /* ---------------------------------------------------------------- */
  /* Vor dem Tisch                                                     */
  /* ---------------------------------------------------------------- */

  if (!tischId) {
    if (suche.suchstand) {
      return (
        <SucheSeite
          restMs={suche.suchstand.restMs}
          wartende={suche.suchstand.wartende ?? []}
          suchende={suche.suchstand.suchende}
          unter={kursArt ? `${t('game.golf')} · ${spielartName('golf', kursArt.id)}` : t('game.golf')}
          onAbbrechen={suche.brichAb}
        />
      );
    }
    if (botsOffen && kursArt !== null) {
      return (
        <BotsSeite
          kurs={kursArt.id}
          loecher={lochzahl(kursArt.id)}
          bots={bots}
          onBots={(n) => {
            setBots(n);
            merke(SCHLUESSEL_BOTS, n);
          }}
          stufe={stufe}
          onStufe={(s) => {
            setStufe(s);
            merke(SCHLUESSEL_STUFE, s);
          }}
          startet={laedt}
          fehler={fehler}
          onLos={() => void oeffneTisch('bots', true)}
          onZurueck={() => setBotsOffen(false)}
        />
      );
    }
    return (
      <EinstiegSeite
        spielarten={spielartwahl.spielarten}
        gewaehlt={kursArt}
        onWahl={spielartwahl.waehle}
        kursKarte={ersteBahn}
        gesperrt={kursSperre}
        startet={laedt || suche.startet}
        fehler={fehler ?? (suche.fehler ? t(suche.fehler) : null)}
        onBack={onBack}
        onQuickplay={() => starteSuche()}
        onBots={() => {
          setFehler(null);
          setBotsOffen(true);
        }}
        onFreunde={() => void oeffneTisch('freunde', false)}
      />
    );
  }

  /* ---------------------------------------------------------------- */
  /* Abschluss                                                         */
  /* ---------------------------------------------------------------- */

  if (abschluss !== null) {
    const namen = sitzNamen(tischSitze, Math.max(farben.length, abschluss.gesamt.length));
    const eigene = tisch.party?.trophies?.find((eintrag) => eintrag.seat === eigenerSitz);
    return (
      <>
        <Abschluss
          daten={mitServerPlaetzen(abschluss, ausgang, serverPlaetze)}
          bestaetigt={ausgang !== null}
          strittig={ausgang?.strittig === true}
          eigenerSitz={eigenerSitz}
          namen={namen}
          farben={farben}
          trophaeen={eigene ? eigene.delta : null}
          gastAmTisch={gastAmTisch}
          onNochmal={nochmal}
          onZurueck={verlasseUndZurueck}
          onReplay={sicht !== null && netzRef.current?.kern ? oeffneReplay : undefined}
        />
        {replayAnsicht}
      </>
    );
  }

  /* ---------------------------------------------------------------- */
  /* Wartesaal und Ladebild                                            */
  /* ---------------------------------------------------------------- */

  if (sicht === null) {
    /*
     * Ein Tisch aus der Suche oder gegen Bots startet von selbst — dort gibt
     * es nichts zu bedienen, nur zu warten. Der Wartesaal steht für den
     * verabredeten Tisch und für jeden, der an einen wartenden zurückkehrt.
     */
    const startetVonSelbst = weg === 'quick' || weg === 'bots';
    if (startetVonSelbst || tisch.table === null || tisch.table.status !== 'waiting') {
      return <Ladebild zeile={t('golf.neu.laden.tisch')} onAbbrechen={verlasse} />;
    }
    const kurse = (spielartwahl.spielarten ?? []).map((art) => art.id);
    return (
      <WartesaalSeite
        tischId={tischId}
        sitze={tisch.table.seats}
        plaetze={tisch.table.seats.length}
        farben={farben}
        meineKennung={ich?.id ?? null}
        verbunden={tisch.status === 'open'}
        code={code}
        kurse={kurse}
        kurs={tischRegeln.kurs}
        bereit={steuerbar}
        onKurs={(kurs) => {
          if (!steuerbar) return;
          const art = spielartwahl.spielarten?.find((a) => a.id === kurs);
          // Der fertige Regelsatz der gewählten Spielart, unverändert.
          if (art) tischRegeln.setze(art.config);
        }}
        loecher={lochzahl(tischRegeln.kurs)}
        onFarbe={(sitz) => tisch.setSeatColor(naechsteFarbe(farbnummern, sitz))}
        onStart={() => {
          if (steuerbar) tisch.startNow(lochzahl(tischRegeln.kurs) ?? tisch.table?.rounds);
        }}
        onVerlassen={verlasse}
      />
    );
  }

  /* ---------------------------------------------------------------- */
  /* Partie                                                            */
  /* ---------------------------------------------------------------- */

  /*
   * Der Server nennt die Bahnen per Kennung. Kennt dieser Stand eine davon
   * nicht, ist er älter als der Server — ein Neuladen holt die neue Fassung.
   * Hier und nicht erst im Kern, damit statt einer leeren Bühne ein Satz
   * dasteht, der sagt, was zu tun ist.
   */
  const fehlendeBahnen = loeseBahnen(sicht.bahnen ?? [], GOLF_NEU_KARTEN).unbekannt;
  if (fehlendeBahnen.length > 0) {
    return (
      <SpielRahmen gameId="golf" titel={t('golf.spiel.neueBahnen')} akzent={AKZENT} onBack={verlasseUndZurueck}>
        <p className="spe-text" data-golf-bahnen-fehlen="">
          {tn('golf.spiel.neueBahnenText', fehlendeBahnen.length, { n: fehlendeBahnen.length })}
        </p>
      </SpielRahmen>
    );
  }

  const netz = holeNetz();
  if (netz.kern === null) {
    return <Ladebild onAbbrechen={verlasseUndZurueck} />;
  }

  return (
    <>
      <Partie
        netz={netz}
        eigenerSitz={eigenerSitz}
        sitze={tischSitze}
        farben={farben}
        hinweis={hinweis}
        gastAmTisch={gastAmTisch}
        onFertig={(zustand) => setAbschluss(meldeErgebnis(zustand))}
        onVerlassen={verlasseUndZurueck}
        onReplay={oeffneReplay}
      />
      {replayAnsicht}
    </>
  );
}
