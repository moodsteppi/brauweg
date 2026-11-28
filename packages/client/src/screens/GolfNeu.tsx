/**
 * GolfNeu — die neue Oberfläche von Golf, hinter dem Schalter `?golf=neu`
 * (minispiele/golf/neu/schalter.ts). Ohne Schalter bleibt screens/Golf.tsx
 * der Standard, unverändert (docs/GOLF-NEU-UMSETZUNG.md, Abschnitt 3).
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

import { useCallback, useEffect, useRef, useState } from 'react';

import { api, type Me } from '../api';
import { t } from '../i18n';
import { tn } from '../i18n/einsetzen';
import { tischFehler, useInhaltsSperren } from '../inhaltspakete';
import { abschlussdaten, type Abschlussdaten } from '../minispiele/golf/abschluss';
import { festeLochzahl } from '../minispiele/golf/bahnwahl';
import { farbeAus, farbtafel, naechsteFarbe } from '../minispiele/golf/farben';
import { loeseBahnen } from '../minispiele/golf/karte';
import { type Golfmodus, modusAus } from '../minispiele/golf/modifikator';
import { Golfnetz } from '../minispiele/golf/netz';
import { type Partiezustand, pruefsumme } from '../minispiele/golf/physik';
import { GolfReplay } from '../minispiele/golf/ReplayAnsicht';
import { eingabeAusKern, type ReplayEingabe } from '../minispiele/golf/replay';
import type { GolfSicht } from '../minispiele/golf/sicht';
import { useGolfLobby } from '../minispiele/golf/useBahnwahl';
import { Abschluss } from '../minispiele/golf/neu/Abschluss';
import { GOLF_NEU_KARTEN } from '../minispiele/golf/neu/bahnkatalog';
import { AKZENT, BOTS_MAX, BOT_STUFEN, BotsSeite, EinstiegSeite } from '../minispiele/golf/neu/Einstieg';
import { nurNeueSpielarten } from '../minispiele/golf/neu/filter';
import { gemerkteZahl, gemerkterText, merke, sitzNamen } from '../minispiele/golf/neu/helfer';
import { Ladebild } from '../minispiele/golf/neu/Ladebild';
import { Partie } from '../minispiele/golf/neu/Partie';
import { SucheSeite } from '../minispiele/golf/neu/Suche';
import { regelnMitSpielart, useTischRegeln } from '../minispiele/golf/neu/useTischRegeln';
import { WartesaalSeite } from '../minispiele/golf/neu/Wartesaal';
import type { BotLevel, SeatInfo, TaktMessage, ViewMessage } from '../protocol';
import { spielartName } from '../spielarten/SpielartKarten';
import { useSchnellsuche } from '../spielarten/useSchnellsuche';
import { useSpielarten } from '../spielarten/useSpielarten';
import { useTable } from '../useTable';
import { SpielRahmen } from './SpielEinstieg';

/* Eigene Merkplätze: Was jemand im neuen Golf einstellt, soll das alte nicht umstellen. */
const SCHLUESSEL_BOTS = 'golf.neu.bots';
const SCHLUESSEL_STUFE = 'golf.neu.botstufe';
const SCHLUESSEL_MODUS = 'golf.neu.modus';

/** Über welchen Knopf der Tisch entstand — entscheidet, ob ein Wartesaal kommt und was „Noch einmal" tut. */
type Weg = 'quick' | 'bots' | 'freunde';

/** Die gemerkte Spielart; `null`, wenn hier noch nie gewählt wurde. */
function gemerkterModus(): Golfmodus | null {
  const roh = gemerkterText(SCHLUESSEL_MODUS, ['klassisch', 'fun', ''] as const, '');
  return roh === '' ? null : roh;
}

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
}: {
  /** Tisch aus dem „Weiterspielen" des Hubs. Sonst fängt alles im Einstieg an. */
  startTisch?: string | null;
  onBack: () => void;
}): React.JSX.Element {
  const [tischId, setTischId] = useState<string | null>(startTisch ?? null);
  const [weg, setWeg] = useState<Weg | null>(null);
  const [botsOffen, setBotsOffen] = useState(false);
  const [bots, setBots] = useState(() => gemerkteZahl(SCHLUESSEL_BOTS, 3, 1, BOTS_MAX));
  const [stufe, setStufe] = useState<BotLevel>(() => gemerkterText(SCHLUESSEL_STUFE, BOT_STUFEN, 'standard'));
  /** Klassisch oder Fun; `null`: noch nie gewählt — dann gilt, was die Spielart mitbringt. */
  const [modusWahl, setModusWahl] = useState<Golfmodus | null>(gemerkterModus);
  const lobby = useGolfLobby();
  const sperre = useInhaltsSperren('golf');
  const kursSperre = (kurs: string): string | null => sperre('kurs', kurs) ?? null;
  /* Nur die neuen Kurse — die alten zeigt das alte Golf (filter.ts). */
  const spielartwahl = nurNeueSpielarten(useSpielarten('golf'));
  const kursArt = spielartwahl.gewaehlt;
  const modus: Golfmodus = modusWahl ?? modusAus(kursArt?.config.modus);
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
  const farben = farbnummern.map(farbeAus);
  const gastAmTisch = tischSitze.some((s) => s.gast === true);

  /* Beim Tischwechsel fängt alles von vorn an — auch der Kern. */
  useEffect(() => {
    netzRef.current = null;
    setAbschluss(null);
    setHinweis(null);
    setReplay(null);
  }, [tischId]);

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

  /** Wie viele Löcher ein Kurs hat: aus der Spielart, sonst aus den Lobbydaten des Moduls. */
  const lochzahl = (kurs: string | null): number | null => {
    if (kurs === null) return null;
    const art = spielartwahl.spielarten?.find((a) => a.id === kurs);
    return art?.runden ?? festeLochzahl({ art: 'kurs', kurs }, lobby.daten);
  };

  /** Die erste Bahn eines Kurses, für die Miniatur auf der Kurskarte. */
  const kursKarte = (kurs: string) => {
    const erste = lobby.daten?.kurse.find((k) => k.kennung === kurs)?.bahnen[0];
    return (
      GOLF_NEU_KARTEN.find((k) => k.id === erste) ??
      GOLF_NEU_KARTEN.find((k) => k.kurs === kurs || k.id.startsWith(`neu-${kurs}-1-`)) ??
      null
    );
  };

  const oeffneTisch = useCallback(
    async (art: Weg, mitBots: boolean): Promise<void> => {
      if (kursArt === null) return;
      setFehler(null);
      setLaedt(true);
      try {
        const { id, joinCode } = await api.createTable({
          gameId: 'golf',
          seats: mitBots ? 1 + bots : 8,
          rounds: kursArt.runden ?? festeLochzahl({ art: 'kurs', kurs: kursArt.id }, lobby.daten) ?? 9,
          visibility: 'on_request',
          ...(mitBots ? { fillWithBots: true, botLevel: stufe } : {}),
          // Der Regelsatz der Spielart, wie das Modul ihn liefert — nur die
          // Spielart klassisch/Fun stellt der Bildschirm ein.
          config: regelnMitSpielart(kursArt.config, modus),
        });
        setWeg(art);
        setBotsOffen(false);
        setTischId(id);
        if (joinCode) setCodeStand({ tisch: id, code: joinCode });
      } catch (e) {
        setFehler(tischFehler(e, t(mitBots ? 'golf.menue.fehlerBots' : 'golf.menue.fehlerOnline')));
      } finally {
        setLaedt(false);
      }
    },
    [kursArt, bots, stufe, modus, lobby.daten],
  );

  const starteSuche = useCallback((): void => {
    if (kursArt === null) return;
    setFehler(null);
    void suche.starte(kursArt.config);
  }, [kursArt, suche]);

  /** Den Tisch verlassen und zurück in den Einstieg von Golf. */
  const verlasse = useCallback((): void => {
    const id = tischId;
    setTischId(null);
    setAbschluss(null);
    setWeg(null);
    if (id) void api.leaveTable(id).catch(() => {});
  }, [tischId]);

  const verlasseUndZurueck = useCallback((): void => {
    const id = tischId;
    /*
     * Erst aufgeben, dann gehen: Die Plattform meldet einen Abwesenden erst
     * nach Minuten ab, und bis dahin warteten die anderen an jedem Loch auf
     * einen Ball, den niemand mehr schlägt. Nach dem Ende ist die Aufgabe
     * harmlos — das Modul weist sie ab, ohne etwas zu ändern.
     */
    if (id && tisch.view !== null && abschluss === null) tisch.send({ art: 'aufgabe' });
    if (id) void api.leaveTable(id).catch(() => {});
    onBack();
  }, [tischId, onBack, tisch, abschluss]);

  /**
   * „Noch einmal": denselben Weg noch einmal gehen. Der Tisch ist zu dem
   * Zeitpunkt beendet; das Verlassen räumt nur den eigenen Platz, damit
   * „Weiterspielen" im Hub ihn nicht mehr anbietet.
   */
  const nochmal = useCallback((): void => {
    const wegVorher = weg;
    verlasse();
    if (wegVorher === 'bots') void oeffneTisch('bots', true);
    else if (wegVorher === 'quick') starteSuche();
  }, [weg, verlasse, oeffneTisch, starteSuche]);

  /**
   * Das Ergebnis EINMAL melden — und nach einem Neuladen noch einmal. Das
   * Modul nimmt je Sitz die erste Meldung; ein zweiter Versuch ist harmlos
   * und gewollt: Wer neu lädt, hat seine Meldung vielleicht nie abgesetzt.
   */
  const meldeErgebnis = useCallback((zustand: Partiezustand): Abschlussdaten => {
    // Par gegen die Bahnen DER PARTIE, nicht gegen den Katalog (abschluss.ts).
    const daten = abschlussdaten(zustand, netzRef.current?.karten ?? []);
    sendRef.current({
      art: 'ergebnis',
      schlaege: daten.gesamt,
      pruef: pruefsumme(zustand.ergebnis),
      // Die Tafel selbst, für die Bestleistung je Bahn; das Modul nimmt sie
      // nur, wenn sie zu `pruef` und zum Ausgang passt.
      jeLoch: daten.ergebnis,
      // Ein nicht eingelochtes Loch darf nie Bestleistung werden.
      eingelocht: (zustand.eingelochtJeLoch ?? []).map((reihe) => [...(reihe ?? [])]),
    });
    return daten;
  }, []);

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
      />
    );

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
          modus={modus}
          onModus={(m) => {
            setModusWahl(m);
            merke(SCHLUESSEL_MODUS, m);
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
        kursKarte={kursKarte}
        gesperrt={kursSperre}
        modus={modus}
        onModus={(m) => {
          setModusWahl(m);
          merke(SCHLUESSEL_MODUS, m);
        }}
        startet={laedt || suche.startet}
        fehler={fehler ?? (suche.fehler ? t(suche.fehler) : null)}
        onBack={onBack}
        onQuickplay={starteSuche}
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
          daten={abschluss}
          bestaetigt={(sicht?.ausgang ?? null) !== null}
          strittig={sicht?.ausgang?.strittig === true}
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
        onKurs={(kurs) => {
          const art = spielartwahl.spielarten?.find((a) => a.id === kurs);
          if (art) tischRegeln.setze(regelnMitSpielart(art.config, tischRegeln.modus));
        }}
        modus={tischRegeln.modus}
        onModus={tischRegeln.setzeModus}
        loecher={lochzahl(tischRegeln.kurs)}
        onFarbe={(sitz) => tisch.setSeatColor(naechsteFarbe(farbnummern, sitz))}
        onStart={() => tisch.startNow(lochzahl(tischRegeln.kurs) ?? tisch.table?.rounds)}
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
