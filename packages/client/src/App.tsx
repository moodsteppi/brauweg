import { eigeneFigur } from './spind/skin';
import type { BockSuchstand } from './bock/api';
import { Suspense, lazy, useEffect, useState } from 'react';

import { ApiError, api, type Me } from './api';
import { t } from './i18n';
import { uebernimmKontoSprache } from './i18n/konto-sprache';
import { useSprache } from './i18n/useSprache';
import { Ladekreis } from './Ladekreis';
import { inApp } from './laufzeit';
import { gibtEsHier, imUmfang } from './umfang';
import { deckForGame, deckMitRuecken } from './decks';
import { Auth } from './screens/Auth';
import { GameSelect, type Tab } from './screens/GameSelect';
import { EinstiegKontext, type EinstiegUmfeld } from './screens/EinstiegEcke';
import type { SammelBereich } from './screens/SammlungVorschau';
import { Lobby } from './screens/Lobby';
import { AnfrageWarten } from './tisch/Anfragen';
import { horcheAufAntippen } from './mitteilung-antippen';
import { Startbildschirm } from './screens/Startbildschirm';
import { TISCH_PARAMETER } from './minispiele/tafelrunde/tischlink';
import { golfNeu } from './minispiele/golf/neu/schalter';
import { Ladebild } from './minispiele/tafelrunde/neu/Ladebild';
import {
  fehlschlagMerken,
  vorgemerkterCode,
  vormerkungLoeschen,
} from './minispiele/partykiste/einladungslink';
import { einzelVon } from './minispiele/partykiste/einzelspiele';
import type { PartyMinispiel } from './minispiele/partykiste/sicht';

import { leseKontoLink, type KontoLinkZiel } from './kontolink';
import { lesePcAnmeldung, type PcAnmeldungZiel } from './pc-anmeldung';
import { istSpielbar } from './spielfreigabe';
import { useZuruecktaste } from './zuruecktaste';
import { PadNavigation } from './eingabe/PadNavigation';
import { kartentischWunschMerken } from './kartentisch/wunsch';
import { meldeSchritt, meldeSpiel } from './statistik-ereignis';
import { analyseNotiere } from './analyse';
import type { LernSpiel } from './lernen/spiele';

/** Team-Auswertung `/?analyse` (nur Aufsicht, docs/TRACKING.md). */
const AnalyseUebersicht = lazy(() => import('./screens/AnalyseUebersicht').then((m) => ({ default: m.AnalyseUebersicht })));
const Runner = lazy(() => import('./screens/Runner').then((m) => ({ default: m.Runner })));
/** Landeseiten der Mail-Links und die Mail-Diagnose (seit dem 23.09.2026). */
const KontoLink = lazy(() =>
  import('./screens/KontoLink').then((m) => ({ default: m.KontoLink })),
);
/** Anmeldung des PC-Clients über den Browser (seit dem 09.12.2026, pc-anmeldung.ts). */
const PcAnmeldung = lazy(() =>
  import('./screens/PcAnmeldung').then((m) => ({ default: m.PcAnmeldung })),
);

/**
 * Die Spielschirme kommen einzeln nach.
 *
 * Statisch importiert lagen sie alle im Hauptpaket: Wer Tafelrunde antippte,
 * lud vorher elf andere Spiele — und Feldherr zog ueber `Buehne3D` auch noch
 * `three` mit hinein. Im Hauptpaket bleiben nur Auth, GameSelect und Lobby;
 * die braucht man sofort. Wer hier einen Bildschirm wieder statisch
 * importiert, hebt die Aufteilung fuer ihn auf — Vite meldet das beim Bau
 * ("dynamic import will not move module into another chunk").
 */
/*
 * Tafelrunde ist seit dem 28.11.2026 nur noch die neue Oberflaeche (Robin:
 * „altes Tafelrunde jetzt komplett entfernen"). Der Schalter `?tafelrunde=`
 * und das alte Tafelrunde sind weg; ein gespeicherter Wert des Schalters wird
 * unten einmal geraeumt.
 */
const Tafelrunde = lazy(() =>
  import('./screens/TafelrundeNeu').then((m) => ({ default: m.TafelrundeNeu })),
);
/*
 * Den Speicherplatz des alten Schalters (`brauweg.tafelrunde`) raeumen — er
 * wirkt nicht mehr, und ein Rest im Speicher waere nur Ballast. Ohne Speicher
 * (privates Fenster) gibt es nichts zu raeumen.
 */
try {
  if (typeof window !== 'undefined') window.localStorage.removeItem('brauweg.tafelrunde');
} catch {
  /* Gesperrter Speicher: nichts zu tun. */
}
const BroBluffTable = lazy(() => import('./screens/BroBluffTable').then(m => ({ default: m.BroBluffTable })));
const DreckBroTable = lazy(() =>
  import('./screens/DreckBroTable').then((m) => ({ default: m.DreckBroTable })),
);
const BroChessTable = lazy(() =>
  import('./screens/BroChessTable').then((m) => ({ default: m.BroChessTable })),
);
const CambioTable = lazy(() =>
  import('./screens/CambioTable').then((m) => ({ default: m.CambioTable })),
);
const BauernskatTable = lazy(() =>
  import('./screens/BauernskatTable').then((m) => ({ default: m.BauernskatTable })),
);
const MauMauTable = lazy(() =>
  import('./screens/MauMauTable').then((m) => ({ default: m.MauMauTable })),
);
const TabroTable = lazy(() => import('./screens/TabroTable').then((m) => ({ default: m.TabroTable })));
const SchwimmenTable = lazy(() =>
  import('./screens/SchwimmenTable').then((m) => ({ default: m.SchwimmenTable })),
);
const EasyPoker = lazy(() =>
  import('./screens/EasyPoker').then((m) => ({ default: m.EasyPoker })),
);
const Eiland = lazy(() => import('./screens/Eiland').then((m) => ({ default: m.Eiland })));
/* Feldherr zieht ueber `Buehne3D` `three` und `@react-three/fiber` nach —
   der schwerste der Schirme und der Grund, warum die 3D-Bibliothek bis heute
   im Hauptpaket lag, obwohl main.tsx seine Werkzeuge laengst nachlaedt. */
const FeldherrTisch = lazy(() =>
  import('./screens/FeldherrTisch').then((m) => ({ default: m.FeldherrTisch })),
);
const Wuerfelglanz = lazy(() => import('./screens/Wuerfelglanz').then(m => ({ default: m.Wuerfelglanz })));
const Kegeln = lazy(() => import('./screens/Kegeln').then(m => ({ default: m.Kegeln })));
const Kartrennen = lazy(() => import('./screens/Kartrennen').then(m => ({ default: m.Kartrennen })));
const BroLegends = lazy(() => import('./screens/BroLegends').then(m => ({ default: m.BroLegends })));
const Filler = lazy(() => import('./screens/Filler').then((m) => ({ default: m.Filler })));
/* Golf zieht seinen kompletten Spielkern nach (Physik, Bots, 40 Bahnen) —
   nichts davon braucht jemand, der Doppelkopf spielt. */
const GolfAlt = lazy(() => import('./screens/Golf').then((m) => ({ default: m.Golf })));
/*
 * „Golf neu" (3D-Bühne, drei neue Kurse), seit dem 29.11.2026 das normale
 * Golf; das alte bleibt über `?golf=alt` erreichbar
 * (minispiele/golf/neu/schalter.ts, gebaut wie einst der von Tafelrunde).
 * Ein eigenes Stück — wer das alte gewählt hat, lädt weder den neuen
 * Bildschirm noch `three`.
 */
const GolfNeu = lazy(() => import('./screens/GolfNeu').then((m) => ({ default: m.GolfNeu })));
const Golf = golfNeu ? GolfNeu : GolfAlt;
/* BroCooked zieht Küche, Zeichner und Hilfskoch nach — nichts davon braucht,
   wer Doppelkopf spielt. */
const BroCooked = lazy(() =>
  import('./screens/BroCooked').then((m) => ({ default: m.BroCooked })),
);
const Mememory = lazy(() => import('./screens/Mememory').then((m) => ({ default: m.Mememory })));
/* BroweG-Bock (src/bock/): der Bildschirm zwischen den Stationen und das
   Band über dem Stationstisch. */
const BockBildschirm = lazy(() => import('./bock/BockBildschirm').then((m) => ({ default: m.BockBildschirm })));
const BockBand = lazy(() => import('./bock/BockBand').then((m) => ({ default: m.BockBand })));
const Partykiste = lazy(() =>
  import('./screens/Partykiste').then((m) => ({ default: m.Partykiste })),
);
const Profile = lazy(() => import('./screens/Profile').then((m) => ({ default: m.Profile })));
import { SiegesKistenHinweis } from './kisten/SiegesKistenHinweis';
import { CupPokaleHinweis } from './cup/CupPokaleHinweis';
import { PartieVorbeiHinweis } from './tisch/PartieVorbeiHinweis';
/**
 * Push-Mitteilungen (docs/PUSH.md): meldet das Geraetetoken und fragt beim
 * ersten Tisch einmal nach. Nur in der App — auf der Webseite wird die Datei
 * nie geladen.
 */
const PushBegleiter = lazy(() =>
  import('./push/PushBegleiter').then((m) => ({ default: m.PushBegleiter })),
);
const SkatTable = lazy(() =>
  import('./screens/SkatTable').then((m) => ({ default: m.SkatTable })),
);
const Table = lazy(() => import('./screens/Table').then((m) => ({ default: m.Table })));
// `?kartentisch=alt|neu` gleich beim Start merken — die Tische laden erst
// spaeter nach (kartentisch/wunsch.ts).
kartentischWunschMerken();
const WizardTable = lazy(() =>
  import('./screens/WizardTable').then((m) => ({ default: m.WizardTable })),
);

type Screen =
  /**
   * Das Hub. `tab`, `sammlung` und `lernen` sagen, womit es öffnet — gesetzt
   * nur auf dem Rückweg aus einem Spieleinstieg (Reiter „Spiele") und aus
   * dessen Übersicht (Sammlung, Lernpfad). Ohne Angabe öffnet der Start.
   */
  | { name: 'games'; tab?: Tab; sammlung?: { spiel: string; art: SammelBereich | null }; lernen?: LernSpiel }
  /** Minispiel: laeuft im Browser, kein Tisch, kein Spielmodul. */
  | { name: 'feldherr' }
  /**
   * Mememory bringt sein eigenes Hauptmenue mit und haelt den Tisch selbst.
   * `tisch` ist nur der Einstieg aus dem "Weiterspielen" des Hubs — den
   * Wechsel waehrend der Match-Suche macht der Bildschirm intern, weil ein
   * Umweg ueber diesen Zustand jedes Mal die Verbindung neu aufbaute.
   */
  | { name: 'mememory'; tisch?: string | null }
  /**
   * Easy Poker bringt wie Mememory sein eigenes Hauptmenue mit: Sofort
   * gegen den Computer oder Match-Suche, beides ohne Kartenlobby.
   */
  | { name: 'easypoker'; tisch?: string | null }
  /**
   * Filler bringt wie Mememory sein eigenes Hauptmenue mit: Match-Suche und
   * Brett auf einem Bildschirm, ohne Kartenlobby.
   */
  | { name: 'filler'; tisch?: string | null }
  /**
   * Eiland macht es wie Filler: eigenes Hauptmenue, Match-Suche und Karte auf
   * einem Bildschirm, keine Kartenlobby.
   */
  | { name: 'eiland'; tisch?: string | null }
  /**
   * Golf ebenso: eigenes Hauptmenue mit "Online spielen" und "Gegen Bots",
   * die Gruppe und die Bahn auf einem Bildschirm. Es ist kein Kartenspiel
   * und braucht keine Kartenlobby — die Lochzahl waehlt der Erste in der
   * Gruppe, nicht ein Regelsatz-Editor.
   */
  | { name: 'golf'; tisch?: string | null }
  | { name: 'brocooked'; tisch?: string | null }
  /**
   * Partykiste ebenso: eigenes Hauptmenue, eigene Runde, die Minispiele auf
   * einem Bildschirm. Es ist kein Kartenspiel und braucht keine Kartenlobby —
   * gewaehlt wird die Rundenzahl, kein Regelsatz.
   */
  | { name: 'partykiste'; tisch?: string | null; einzel?: PartyMinispiel | null }
  /**
   * Tafelrunde ebenso: eigenes Hauptmenue, eigene Match-Suche, Ruestkammer
   * auf einem Bildschirm. Es ist kein Kartenspiel und braucht keine
   * Kartenlobby.
   */
  | { name: 'tafelrunde'; tisch?: string | null }
  | { name: 'lobby'; gameId: string }
  | { name: 'table'; gameId: string; tableId: string }
  /** Per Einladungslink an einen privaten Tisch: Warten auf die Zusage. */
  | { name: 'anfrage'; gameId: string; tableId: string; host: string | null }
  /** Solo-Endless-Runner aus der Spielauswahl. */
  | { name: 'prosubway' }
  /**
   * BroweG-Bock: Einstieg, Lobby, Zwischenstand, Siegerehrung. `vonTisch`
   * ist der Stationstisch, von dem man kommt — dorthin springt der
   * Bildschirm nicht von selbst zurueck (siehe `bekannterTisch`).
   */
  | { name: 'bock'; vonTisch?: string | null; suche?: BockSuchstand }
  /**
   * `vorher` merkt sich den Absprungpunkt: Wer vom Spieltisch aus ein Profil
   * oeffnet, muss an den Tisch zurueck - nicht auf die Startseite. Die
   * WebSocket-Verbindung des Tisches wird dabei getrennt und beim Zurueck neu
   * aufgebaut; der Server schickt ohnehin immer die volle Sicht.
   */
  | { name: 'profil'; accountId: string; vorher: Screen };

const START_REITER: Screen = { name: 'games', tab: 'spielen' };

/** Spiele, deren `lobby` die gewoehnliche Kartenlobby ist (siehe useZuruecktaste unten). */
const MIT_KARTENLOBBY: ReadonlySet<string> = new Set(['doppelkopf', 'skat', 'wizard', 'cambio', 'brochess', 'dreckbro', 'brobluff', 'bauernskat', 'maumau', 'schwimmen', 'tabro']);

/**
 * Der Lade-Zustand des Clients.
 *
 * Zwei Anlaesse, ein Bild: der erste Abruf von `me` beim Start und — seit die
 * Spielschirme einzeln nachkommen — die kurze Weile, in der ein Schirm noch
 * ueber die Leitung ist.
 */
function AppLaedt({ text = t('app.einenMoment') }: { text?: string }): React.JSX.Element {
  return (
    <main className="app-laden">
      <Ladekreis bild="/hub/lade-pinguin.webp" text={text} />
    </main>
  );
}

export function App(): React.JSX.Element {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  /** Der Startbildschirm (Logo, Ladebild) ist durch — gezeigt wird er einmal je Start. */
  const [startFertig, setStartFertig] = useState(false);
  /**
   * `/?tisch=KX7M9Q` fuehrt direkt zu Tafelrunde.
   *
   * Der Link, den ein Gastgeber weitergibt, landet sonst auf der Startseite,
   * und der Eingeladene muesste den Code aus der Adresszeile abschreiben.
   * Beigetreten wird nicht von selbst — der Bildschirm oeffnet nur die
   * Beitreten-Ansicht mit ausgefuelltem Code (siehe TISCH_PARAMETER).
   */
  const [screen, setScreen] = useState<Screen>(() =>
    new URLSearchParams(window.location.search).get(TISCH_PARAMETER)
      ? { name: 'tafelrunde' }
      : { name: 'games' },
  );
  /**
   * `/beitritt/K7X9MQ` setzt einen an den Tisch hinter dem Code (seit dem
   * 22.09.2026, Einladung am Partykiste-Tisch).
   *
   * Anders als `/?tisch=` bei Tafelrunde tritt dieser Link SELBST bei — so
   * hat Robin es entschieden: Er wird am selben Tisch vom Gastgeber
   * weitergegeben, meist als QR-Code ueber den Tisch, und wer ihn scannt,
   * will genau dorthin. Ein zweiter Tipp auf „Beitreten" waere dort nur eine
   * Huerde, und wer doch nicht will, steht im Wartesaal wieder auf.
   *
   * Wer noch nicht angemeldet ist, meldet sich erst an (oder spielt als Gast);
   * der Code wartet solange im Tab-Speicher (siehe einladungslink.ts).
   */
  const [einladung, setEinladung] = useState<string | null>(() => vorgemerkterCode());
  /**
   * `/verify`, `/reset` und `/aufsicht/mail` (siehe kontolink.ts) — gelesen
   * vor dem ersten Bild und unabhaengig von der Anmeldung: Der Gast, der
   * eben sein Konto gesichert hat, oeffnet den Bestaetigungslink angemeldet.
   */
  const [kontoLink, setKontoLink] = useState<KontoLinkZiel | null>(() => leseKontoLink());
  /**
   * `/pc-anmeldung` (pc-anmeldung.ts). Das Einlösen im PC-Client braucht
   * keine Anmeldung — es IST die Anmeldung. Das Freigeben im Browser schon:
   * Ohne Konto geht es erst durch den Anmeldeschirm, die Adresse wartet.
   */
  const [pcAnmeldung, setPcAnmeldung] = useState<PcAnmeldungZiel | null>(() => lesePcAnmeldung());
  /** Kam der Start ueber den Tafelrunde-Link `/?tisch=`? Nur dann wird nachgefragt. */
  const [tischLinkPruefen] = useState(() => screen.name === 'tafelrunde');

  // Trichter (docs/TRACKING.md): angemeldet und im Hub angekommen. Jeder
  // Schirmwechsel ist fuer Stufe 2 eine Ansicht (ohne Einwilligung: nichts).
  const angemeldet = me !== null;
  const [analyseOffen, setAnalyseOffen] = useState(() => new URLSearchParams(window.location.search).has('analyse'));
  useEffect(() => {
    if (angemeldet && screen.name === 'games') meldeSchritt('hub_erreicht');
  }, [angemeldet, screen.name]);
  useEffect(() => {
    if (angemeldet) analyseNotiere('ansicht', screen.name);
  }, [angemeldet, screen.name]);

  const reload = async (): Promise<void> => {
    setMe(await api.me().catch(() => null));
    setLoading(false);
  };

  useEffect(() => {
    void reload();
  }, []);

  /**
   * Die Einladung einloesen, sobald jemand angemeldet ist.
   *
   * Erst ansehen, dann beitreten: Die Vorschau nennt das Spiel, und nur damit
   * landet man im richtigen Schirm — der Beitritt selbst antwortet nur mit der
   * Tischkennung. Beide Routen gab es schon; neu ist nur, dass sie hier von
   * selbst laufen.
   *
   * Scheitert es (Partie laeuft schon, Tisch voll, Code vertippt), geht es in
   * die Partykiste mit dem Code in der Eingabe und dem Grund darunter — nicht
   * stumm auf die Startseite, wo niemand erfaehrt, warum der Link nichts tat.
   * Die Partykiste, weil nur sie solche Links verteilt.
   *
   * Am Konto als Kennung, nicht an `me`: `reload()` ersetzt das Objekt nach
   * jeder Partie, und der Effekt liefe dann erneut los. Unter `StrictMode`
   * laeuft er im Entwicklungsbetrieb trotzdem zweimal; das ist harmlos, weil
   * `joinTable` im Server einen schon Sitzenden unveraendert zurueckgibt.
   */
  const kontoId = me?.id ?? null;

  /**
   * Der BroweG-Bock, in dem dieses Konto steckt. Haelt App und nicht der
   * Bock-Bildschirm, weil das Band (BockBand) ueber den Stationstischen
   * liegt, also gerade dann, wenn der Bildschirm nicht zu sehen ist. Beim
   * Anmelden einmal nachgefragt, damit ein Neuladen mitten im Bock nicht aus
   * ihm herausfuehrt.
   */
  const [bockId, setBockId] = useState<string | null>(null);
  /**
   * Golf: Der TISCH bestimmt den Bildschirm, nicht nur der Schalter
   * `?golf=neu` (minispiele/golf/neu/filter.ts, `bahnsatzDesTisches`). Wer
   * ohne Schalter an einen Tisch von „Golf neu" eingeladen wird, bekommt den
   * neuen Bildschirm, wer mit Schalter an einen alten kommt, den alten.
   * `null` = der Schalter entscheidet.
   *
   * Nur für diesen Besuch in Golf und NICHT gemerkt: Golf neu ist noch nicht
   * freigegeben — eine Einladung soll niemanden dauerhaft hineinziehen (beim
   * nächsten Öffnen stünden sonst neue Kurse im Menü und Quick-Play suchte
   * dort), und ein alter Tisch soll keinem Tester den Schalter löschen. Nach
   * einem Neuladen wechselt der Bildschirm am selben Tisch einfach wieder.
   */
  const [golfAnsicht, setGolfAnsicht] = useState<'alt' | 'neu' | null>(null);
  useEffect(() => {
    if (!kontoId || !imUmfang('mehrkampf')) return;
    let lebt = true;
    void import('./bock/api')
      .then(({ bockApi }) => bockApi.aktiv())
      .then(({ bockId: aktiv }) => {
        if (lebt) setBockId(aktiv);
      })
      .catch(() => undefined);
    return () => {
      lebt = false;
    };
  }, [kontoId]);

  /*
   * Sprache. Die Wurzel haelt sie als Zustand, damit ein Umschalten den
   * ganzen Baum neu zeichnet — ohne Neuladen und ohne neu einzuhaengen (ein
   * `key` an der Wurzel wuerde offene Blaetter und die Tischverbindung
   * mitnehmen). Der Wert selbst wird hier nicht gebraucht: `t()` liest ihn.
   */
  useSprache();
  /*
   * Die Wahl am Konto gilt, sobald `/api/me` da ist — sie ist die, die auf
   * jedem Geraet gleich sein soll. Am Wert und nicht an `me`: `reload()`
   * ersetzt das Objekt nach jeder Partie. Ausnahme: eine Wahl, die am Konto
   * noch nicht angekommen ist (i18n/konto-sprache.ts).
   */
  const kontoSprache = me?.sprache;
  useEffect(() => {
    if (kontoId) uebernimmKontoSprache(kontoId, kontoSprache);
  }, [kontoId, kontoSprache]);

  /**
   * Der Tafelrunde-Link fuehrt am Server vorbei in den Schirm. Ist Tafelrunde
   * hier nicht freigegeben (App-Schalter, siehe spielfreigabe.ts), geht es
   * stattdessen auf die Startseite — sonst stuende man vor einem Beitritt,
   * den der Server ablehnt.
   */
  useEffect(() => {
    if (!kontoId || !tischLinkPruefen) return;
    let lebt = true;
    void istSpielbar('tafelrunde').then((ja) => {
      if (lebt && !ja) setScreen((jetzt) => (jetzt.name === 'tafelrunde' ? { name: 'games' } : jetzt));
    });
    return () => {
      lebt = false;
    };
  }, [kontoId, tischLinkPruefen]);

  useEffect(() => {
    if (!kontoId || !einladung) return;
    let lebt = true;
    void (async () => {
      try {
        const vorschau = await api.tischPerCode(einladung);
        // Vor dem Beitritt: Sonst belegt man einen Platz an einem Tisch, den es hier nicht gibt (Poker in der App).
        if (!gibtEsHier(vorschau.gameId)) throw new ApiError('gameNotPlayable', 'error.gameNotPlayable', 404);
        const { tableId, angefragt } = await api.beitretenPerCode(einladung);
        if (!lebt) return;
        // Privater Tisch: Der Gastgeber muss zusagen (tisch/Anfragen.tsx).
        setScreen(
          angefragt
            ? { name: 'anfrage', gameId: vorschau.gameId, tableId, host: vorschau.host }
            : { name: 'table', gameId: vorschau.gameId, tableId },
        );
      } catch (err) {
        if (!lebt) return;
        fehlschlagMerken(einladung, err instanceof ApiError ? err.messageKey : 'error.internal');
        // Die Code-Eingabe steht in der Partykiste. Ist die hier nicht
        // freigegeben (App-Schalter), bleibt nur die Startseite.
        const partykiste = await istSpielbar('partykiste');
        if (lebt) setScreen(partykiste ? { name: 'partykiste' } : { name: 'games' });
      } finally {
        if (lebt) {
          vormerkungLoeschen();
          setEinladung(null);
        }
      }
    })();
    return () => {
      lebt = false;
    };
  }, [kontoId, einladung]);

  /*
   * Angetippte Mitteilung → an den Tisch (mitteilung-antippen.ts). Erst mit Konto:
   * Vorher gibt es keinen Platz, an den man zurückkönnte. Am Schlüssel
   * `kontoId`, nicht am Objekt `me` — das kommt nach jedem Neuladen neu.
   */
  useEffect(() => {
    if (!kontoId || !inApp) return;
    return horcheAufAntippen(({ tableId, gameId }) => {
      // Dasselbe Konto spielt im Web vielleicht Poker. In der App gibt es das nicht. Dann bleibt offen, was offen ist,
      // auch ein laufender Tisch.
      if (!gibtEsHier(gameId)) return;
      /*
       * Erst einen Platz nehmen, dann an den Tisch: Eine Tisch-Einladung
       * (Server: tables/tischeinladung.ts) soll mit einem Tipp am Tisch
       * enden, nicht als Zuschauer. Wer schon sitzt (alle anderen Anlaesse),
       * bleibt unveraendert sitzen; laeuft die Partie schon oder ist der Tisch
       * voll, geht es trotzdem hin — dann eben zum Zusehen.
       */
      void api
        .joinTable(tableId)
        .catch(() => undefined)
        .finally(() => setScreen({ name: 'table', gameId, tableId }));
    });
  }, [kontoId]);

  /**
   * Die Zurueck-Taste der Android-App (zuruecktaste.ts). Nur die zwei
   * Schritte, deren Ziel hier feststeht: aus einem Profil dorthin, wo es
   * geoeffnet wurde, und aus der Kartenlobby in die Spielauswahl — genau
   * das, was die Zurueck-Knoepfe dieser Schirme tun. Am Tisch und in den
   * Spielen mit eigenem Menue blaettert die Taste nicht: Dort weiss nur der
   * Schirm selbst, was „zurueck" heisst (die Partykiste steht auch im
   * Wartesaal noch auf `lobby`), und die App geht in den Hintergrund, statt
   * die Partie zu verlassen. Darum eine Liste der Spiele MIT Kartenlobby
   * statt einer ohne: Ein neues Spiel faellt so auf „nicht blaettern"
   * zurueck, nicht auf „aus dem Spiel werfen".
   */
  useZuruecktaste(() => {
    if (!me) return false;
    if (screen.name === 'profil') {
      setScreen(screen.vorher);
      return true;
    }
    if (screen.name === 'lobby' && MIT_KARTENLOBBY.has(screen.gameId)) {
      // „Ein Handy für alle" läuft in der Lobby unter eigener Adresse (Lobby.tsx): Was Zurück dort heißt, entscheidet das Spiel selbst (Geraet.tsx); dieser Hörer läuft vor seinem.
      if (window.location.pathname === '/tabro') return false;
      setScreen(START_REITER);
      void reload();
      return true;
    }
    return false;
  });

  // Logo-Aufbau und Ladeanzeige, bis Konto und Startbilder da sind.
  if (!startFertig) return <Startbildschirm geladen={!loading} onFertig={() => setStartFertig(true)} />;
  if (loading) return <AppLaedt />;

  // Die Diagnose braucht ein angemeldetes Testkonto; ohne Anmeldung geht es
  // erst durch den Anmeldeschirm, und die Adresse wartet solange.
  if (kontoLink && (me || kontoLink.art !== 'mailprobe')) {
    return (
      <Suspense fallback={<AppLaedt />}>
        <KontoLink
          ziel={kontoLink}
          angemeldet={me !== null}
          onFertig={() => {
            setKontoLink(null);
            void reload();
          }}
        />
      </Suspense>
    );
  }

  if (pcAnmeldung && (me || pcAnmeldung.art === 'einloesen')) {
    return (
      <Suspense fallback={<AppLaedt />}>
        <PcAnmeldung
          ziel={pcAnmeldung}
          me={me}
          onFertig={() => {
            setPcAnmeldung(null);
            void reload();
          }}
        />
      </Suspense>
    );
  }

  if (!me) {
    return (
      <>
        {/* Die Anmeldung selbst bleibt unberuehrt (sie gehoert zum
            Sofort-Paket); der Hinweis liegt nur darueber, damit niemand
            glaubt, der Link habe ins Leere gefuehrt. */}
        {einladung ? (
          <p className="einladung-vorgemerkt" role="status">
            {t('einladung.vorgemerkt')} <strong>{einladung}</strong>
          </p>
        ) : null}
        <Auth onSignedIn={() => void reload()} />
      </>
    );
  }

  /* Zwischen Anmeldung und Tisch: kurz warten statt die Startseite zu zeigen,
     die gleich wieder verschwindet. */
  if (einladung) return <AppLaedt text={t('einladung.laeuft')} />;

  if (analyseOffen && me.entitlements.staff) {
    return (
      <Suspense fallback={<AppLaedt />}>
        <AnalyseUebersicht
          onClose={() => {
            setAnalyseOffen(false);
            window.history.replaceState(null, '', window.location.pathname);
          }}
        />
      </Suspense>
    );
  }

  /**
   * Aussehen eines Spiels. Der Server liefert alle bekannten Spiele mit;
   * die Rueckfallwerte greifen nur, falls ein Spiel dazukommt, das dieser
   * Client noch nicht kennt.
   */
  const themeFuer = (
    gameId: string,
  ): { cardDeck: string; tableScene: string; cardBack: string } =>
    // Das Blatt ohne Wahl wie im Server (`standardBlatt` in server/src/decks.ts): Zauberer hat den Zauberwald.
    me.themes[gameId] ?? { cardDeck: gameId === 'wizard' ? 'zauberwald' : 'text', tableScene: 'stube', cardBack: 'standard' };

  const zeigeProfil = (accountId: string): void =>
    setScreen({ name: 'profil', accountId, vorher: screen });

  /**
   * Zurück zur Startseite, mit frischem `me`.
   *
   * Als benannte Funktion, weil sie bei Tafelrunde an ZWEI Stellen haengt: am
   * Schirm und am Abbrechen-Knopf seines Ladebilds. Zwei Kopien derselben
   * Zeile gingen beim naechsten Zusatz (etwa einem Klang) auseinander, und
   * zwar so, dass nur der Weg ueber den Vorhang ihn nicht bekaeme.
   */
  const zurueckZumStart = (): void => {
    setScreen(START_REITER);
    void reload();
  };

  /**
   * Was die Ecke eines Spieleinstiegs braucht (EinstiegEcke.tsx): das Konto
   * für Herz und Übersicht und die Wege zurück ins Hub, wenn man in der
   * Übersicht auf die Sammlung oder „<Spiel> lernen" tippt.
   */
  const einstiegUmfeld: EinstiegUmfeld = {
    me,
    onKontoNeu: () => void reload(),
    onSammlung: (spiel, art) => setScreen({ name: 'games', sammlung: { spiel, art: art ?? null } }),
    onLernen: imUmfang('lernpfad') ? (spiel) => setScreen({ name: 'games', lernen: spiel }) : undefined,
  };

  /* Golf in diesem Besuch: der Schalter, außer ein Tisch hat anders entschieden (`golfAnsicht`). */
  const GolfBildschirm = golfAnsicht === 'neu' ? GolfNeu : golfAnsicht === 'alt' ? GolfAlt : Golf;
  /**
   * Ein Golf-Bildschirm meldet einen Tisch, der ins andere gehört. Der andere
   * übernimmt ihn als `startTisch` — beigetreten ist man schon, und der
   * abgelöste Bildschirm verlässt den Tisch beim Abbauen nicht.
   */
  const golfWechsel = (tischId: string): void => {
    setGolfAnsicht(GolfBildschirm === GolfNeu ? 'alt' : 'neu');
    setScreen({ name: 'golf', tisch: tischId });
  };

  /**
   * Welcher Bildschirm gezeigt wird.
   *
   * Als eigene Funktion und nicht als Kette von `return`s im Rumpf, weil die
   * Schirme nachgeladen werden: So genuegt EIN <Suspense> darum, statt eines
   * an jeder der gut zwanzig Rueckgabestellen.
   */
  const bildschirm = (): React.JSX.Element => {
    if (screen.name === 'profil') {
      return <Profile accountId={screen.accountId} onBack={() => setScreen(screen.vorher)} />;
    }

    if (screen.name === 'bock') {
      return (
        <BockBildschirm
          bockId={bockId}
          anfangsSuche={screen.suche}
          bekannterTisch={screen.vonTisch ?? null}
          onBock={setBockId}
          onTisch={(gameId, tableId) => setScreen({ name: 'table', gameId, tableId })}
          onZurueck={zurueckZumStart}
        />
      );
    }

    if (screen.name === 'prosubway') {
      return (
        <Suspense fallback={<AppLaedt text={`${t('modus.prosubway')}…`} />}>
          <Runner
            hubMode
            onBack={zurueckZumStart}
          />
        </Suspense>
      );
    }

    /**
     * Feldherr laeuft nicht am Kartentisch.
     *
     * Es ist ein Echtzeitspiel: Der Kern zeichnet selbst, und die Partie
     * rechnen beide Geraete im Gleichschritt. Ein Kartentisch mit Blatt,
     * Stichanzeige und Zugtimer waere hier nur im Weg.
     */
    if (screen.name === 'table' && screen.gameId === 'feldherr') {
      return (
        <FeldherrTisch
          tableId={screen.tableId}
          onBack={zurueckZumStart}
        />
      );
    }
    if (screen.name === 'lobby' && screen.gameId === 'feldherr') {
      return (
        <FeldherrTisch
          onBack={() => setScreen(START_REITER)}
          onEnter={(tableId) => setScreen({ name: 'table', gameId: 'feldherr', tableId })}
        />
      );
    }

    /**
     * Mememory laeuft ebenfalls nicht am Kartentisch: Es bringt sein eigenes
     * Hauptmenue samt Match-Suche mit und haelt den Tisch selbst. Deshalb
     * fuehren alle drei Wege — Spielauswahl, Lobby, Weiterspielen — auf
     * denselben Bildschirm.
     */
    if (screen.name === 'mememory') {
      return (
        <Mememory
          startTisch={screen.tisch ?? null}
          istAufsicht={me.entitlements.staff}
          onBack={zurueckZumStart}
        />
      );
    }
    if (
      (screen.name === 'table' || screen.name === 'lobby') &&
      screen.gameId === 'mememory'
    ) {
      return (
        <Mememory
          startTisch={screen.name === 'table' ? screen.tableId : null}
          istAufsicht={me.entitlements.staff}
          onBack={zurueckZumStart}
        />
      );
    }

    /**
     * Easy Poker laeuft ebenfalls nicht am Kartentisch: Vier Schaltflaechen,
     * zwei Sitze, ein eigener Filz. Alle drei Wege — Spielauswahl, Lobby,
     * Weiterspielen — fuehren auf denselben Bildschirm.
     */
    if (screen.name === 'easypoker') {
      return (
        <EasyPoker
          startTisch={screen.tisch ?? null}
          onBack={zurueckZumStart}
        />
      );
    }
    if (
      (screen.name === 'table' || screen.name === 'lobby') &&
      screen.gameId === 'easypoker'
    ) {
      return (
        <EasyPoker
          startTisch={screen.name === 'table' ? screen.tableId : null}
          onBack={zurueckZumStart}
        />
      );
    }

    /**
     * Filler laeuft ebenfalls nicht am Kartentisch: Ein Raster, sechs Farben,
     * zwei Sitze. Alle drei Wege — Spielauswahl, Lobby, Weiterspielen — fuehren
     * auf denselben Bildschirm.
     */
    if (screen.name === 'filler') {
      return (
        <Filler
          startTisch={screen.tisch ?? null}
          onBack={zurueckZumStart}
        />
      );
    }
    if (
      (screen.name === 'table' || screen.name === 'lobby') &&
      screen.gameId === 'filler'
    ) {
      return (
        <Filler
          startTisch={screen.name === 'table' ? screen.tableId : null}
          onBack={zurueckZumStart}
        />
      );
    }

    /**
     * Eiland: eine Karte, zwei Sitze, gleichzeitige Zuege. Wie bei Filler fuehren
     * alle drei Wege — Spielauswahl, Lobby, Weiterspielen — auf denselben
     * Bildschirm.
     */
    if (screen.name === 'eiland') {
      return (
        <Eiland
          startTisch={screen.tisch ?? null}
          onBack={zurueckZumStart}
        />
      );
    }
    if (
      (screen.name === 'table' || screen.name === 'lobby') &&
      screen.gameId === 'eiland'
    ) {
      return (
        <Eiland
          startTisch={screen.name === 'table' ? screen.tableId : null}
          onBack={zurueckZumStart}
        />
      );
    }

    /**
     * Golf: Minigolf von oben, bis zu acht Baelle gleichzeitig auf einer
     * Bahn. Wie bei Filler und Eiland fuehren alle drei Wege —
     * Spielauswahl, Lobby, Weiterspielen — auf denselben Bildschirm.
     */
    if (screen.name === 'golf') {
      return (
        <GolfBildschirm
          startTisch={screen.tisch ?? null}
          onAnderesGolf={golfWechsel}
          onBack={() => {
            setGolfAnsicht(null);
            setScreen(START_REITER);
            void reload();
          }}
        />
      );
    }
    /**
     * BroCooked: hektische Küche für 1 bis 4 Köche. Wie Golf führen alle drei
     * Wege — Spielauswahl, Lobby, Weiterspielen — auf denselben Bildschirm;
     * allein und zu zweit läuft er sogar ganz ohne Tisch.
     */
    if (screen.name === 'brocooked') {
      return (
        <BroCooked
          startTisch={screen.tisch ?? null}
          onBack={zurueckZumStart}
        />
      );
    }
    if ((screen.name === 'table' || screen.name === 'lobby') && screen.gameId === 'brocooked') {
      return (
        <BroCooked
          startTisch={screen.name === 'table' ? screen.tableId : null}
          onBack={zurueckZumStart}
        />
      );
    }
    if ((screen.name === 'table' || screen.name === 'lobby') && screen.gameId === 'golf') {
      return (
        <GolfBildschirm
          startTisch={screen.name === 'table' ? screen.tableId : null}
          onAnderesGolf={golfWechsel}
          onBack={() => {
            setGolfAnsicht(null);
            setScreen(START_REITER);
            void reload();
          }}
        />
      );
    }

    /**
     * Partykiste: neun Minispiele als Turnier, 4 bis 12 Leute im selben
     * Raum. Wie bei Golf fuehren alle drei Wege — Spielauswahl, Lobby,
     * Weiterspielen — auf denselben Bildschirm.
     */
    if (screen.name === 'partykiste') {
      return (
        <Partykiste
          startTisch={screen.tisch ?? null}
          einzel={screen.einzel ?? null}
          onBack={zurueckZumStart}
        />
      );
    }
    if ((screen.name === 'table' || screen.name === 'lobby') && screen.gameId === 'partykiste') {
      return (
        <Partykiste
          startTisch={screen.name === 'table' ? screen.tableId : null}
          onBack={zurueckZumStart}
        />
      );
    }

    /**
     * Tafelrunde: Auto-Battler mit Verschmelzen. Wie bei Filler und Eiland
     * fuehren alle drei Wege — Spielauswahl, Lobby, Weiterspielen — auf
     * denselben Bildschirm.
     *
     * Als einziger Schirm bekommt Tafelrunde ein eigenes <Suspense> mit
     * eigenem Rueckfall: seinem Ladebild statt des Lade-Pinguins (Robins
     * Beschwerde vom 5.9.2026: zwei verschiedene Vorhaenge hintereinander).
     * Das Ladebild (neu/Ladebild.tsx) steht im Hauptpaket und ist deshalb
     * schlank; den Fortschritt der Bilder zeigt danach derselbe Baustein.
     */
    if (screen.name === 'tafelrunde') {
      return (
        <Suspense fallback={<Ladebild onAbbrechen={zurueckZumStart} />}>
          <Tafelrunde startTisch={screen.tisch ?? null} onBack={zurueckZumStart} />
        </Suspense>
      );
    }
    if (
      (screen.name === 'table' || screen.name === 'lobby') &&
      screen.gameId === 'tafelrunde'
    ) {
      return (
        <Suspense fallback={<Ladebild onAbbrechen={zurueckZumStart} />}>
          <Tafelrunde
            startTisch={screen.name === 'table' ? screen.tableId : null}
            onBack={zurueckZumStart}
          />
        </Suspense>
      );
    }

    if ((screen.name === 'lobby' || screen.name === 'table') && screen.gameId === 'kegeln') {
      return <Kegeln kontoId={me.id} name={me.displayName || t('sg.du')} startTisch={screen.name === 'table' ? screen.tableId : null} onBack={zurueckZumStart} />;
    }

    if ((screen.name === 'lobby' || screen.name === 'table') && screen.gameId === 'kart') {
      return <Kartrennen kontoId={me.id} startTisch={screen.name === 'table' ? screen.tableId : null} onBack={zurueckZumStart} />;
    }

    if ((screen.name === 'lobby' || screen.name === 'table') && screen.gameId === 'brolegends') {
      return <BroLegends kontoId={me.id} name={me.displayName || t('sg.du')} figur={eigeneFigur(me)} startTisch={screen.name === 'table' ? screen.tableId : null} onBack={zurueckZumStart} />;
    }

    if ((screen.name === 'lobby' || screen.name === 'table') && screen.gameId === 'wuerfelglanz') {
      return <Wuerfelglanz kontoId={me.id} startTisch={screen.name === 'table' ? screen.tableId : null} onBack={zurueckZumStart} />;
    }

    if (screen.name === 'table') {
      /**
       * Jedes Spiel hat seinen eigenen Tisch: Der Doppelkopftisch kennt
       * Vorbehalte und Ansagen, der Zaubertisch Gebote und Trumpfwahl. Die
       * gemeinsamen Bausteine liegen in `src/tisch/` — verzweigt wird genau
       * hier, an einer einzigen Stelle.
       */
      const TISCHE: Record<string, typeof Table> = {
        wizard: WizardTable as unknown as typeof Table,
        cambio: CambioTable as unknown as typeof Table,
        skat: SkatTable as unknown as typeof Table,
        bauernskat: BauernskatTable as unknown as typeof Table,
        maumau: MauMauTable as unknown as typeof Table,
        schwimmen: SchwimmenTable as unknown as typeof Table,
      };
      // Schach braucht weder Blatt noch Szene, aber seinen Figurensatz — der
      // steht im selben Aussehen-Feld wie das Blatt (figurensatz.ts) und darf
      // nicht durch `deckForGame` laufen, das ihn als unbekanntes Blatt auf
      // „Text" zuruecksetzen wuerde.
      // DreckBro zeichnet Pinguine und Karten selbst (minispiele/dreckbro),
      // ein Kartenblatt aus der Sammlung gibt es dafuer nicht.
      if (screen.gameId === 'tabro') {
        return <TabroTable tableId={screen.tableId} onLeave={zurueckZumStart} />;
      }
      if (screen.gameId === 'brobluff') {
        return <BroBluffTable tableId={screen.tableId} onNeu={zurueckZumStart} onLeave={zurueckZumStart} />;
      }
      if (screen.gameId === 'dreckbro') {
        return (
          <DreckBroTable
            tableId={screen.tableId}
            szene={themeFuer('dreckbro').tableScene}
            onShowProfile={zeigeProfil}
            onLeave={zurueckZumStart}
          />
        );
      }
      if (screen.gameId === 'brochess') {
        return (
          <BroChessTable
            tableId={screen.tableId}
            figurensatz={themeFuer('brochess').cardDeck}
            szene={themeFuer('brochess').tableScene}
            onShowProfile={zeigeProfil}
            onLeave={zurueckZumStart}
          />
        );
      }
      const Spieltisch = TISCHE[screen.gameId] ?? Table;
      return (
        <Spieltisch
          tableId={screen.tableId}
          /* Blatt und Rueckseite sind zwei Einstellungen, aber ein Objekt:
             So bleiben alle Stellen, die eine Kartenrueckseite zeichnen,
             unveraendert. */
          deck={deckMitRuecken(
            deckForGame(screen.gameId, themeFuer(screen.gameId).cardDeck),
            themeFuer(screen.gameId).cardBack,
          )}
          szene={themeFuer(screen.gameId).tableScene}
          onShowProfile={zeigeProfil}
          adminVertretung={me?.adminVertretung === true}
          // Zurueck zum Start: me neu laden, damit „Weiterspielen" den
          // echten Stand zeigt (Wartetisch weg / Partie noch offen).
          onLeave={zurueckZumStart}
        />
      );
    }

    if (screen.name === 'anfrage') {
      return (
        <AnfrageWarten
          gameId={screen.gameId}
          tableId={screen.tableId}
          gastgeber={screen.host}
          onAngenommen={() => setScreen({ name: 'table', gameId: screen.gameId, tableId: screen.tableId })}
          onZurueck={() => setScreen({ name: 'games' })}
        />
      );
    }

    if (screen.name === 'feldherr') {
      return (
        <FeldherrTisch
          onBack={() => setScreen(START_REITER)}
          onEnter={(tableId) => setScreen({ name: 'table', gameId: 'feldherr', tableId })}
        />
      );
    }

    if (screen.name === 'lobby') {
      return (
        <Lobby
          gameId={screen.gameId}
          onBack={zurueckZumStart}
          onEnter={(tableId) => setScreen({ name: 'table', gameId: screen.gameId, tableId })}
        />
      );
    }

    return (
      <GameSelect
        me={me}
        anfangsTab={screen.name === 'games' ? screen.tab : undefined}
        anfangsSammlung={screen.name === 'games' ? screen.sammlung : undefined}
        anfangsLernen={screen.name === 'games' ? screen.lernen : undefined}
        // Feldherr und Mememory haben keine Kartenlobby: Tisch erstellen und
        // beitreten erledigt der jeweils eigene Bildschirm, fest mit zwei
        // Sitzen und einer Runde.
        onPick={(gameId) => {
          // Tagesstatistik: welches Spiel geoeffnet wird (statistik-ereignis.ts).
          meldeSpiel(gameId);
          if (gameId === 'feldherr') return setScreen({ name: 'feldherr' });
          if (gameId === 'mememory') return setScreen({ name: 'mememory' });
          if (gameId === 'easypoker') return setScreen({ name: 'easypoker' });
          if (gameId === 'filler') return setScreen({ name: 'filler' });
          if (gameId === 'eiland') return setScreen({ name: 'eiland' });
          if (gameId === 'golf') return setScreen({ name: 'golf' });
          // BroCooked läuft allein und zu zweit ohne Tisch, also ohne eine
          // Route, die der Server sperren könnte — der Umfang greift nur hier.
          if (gameId === 'brocooked') return imUmfang('brocooked') ? setScreen({ name: 'brocooked' }) : undefined;
          if (gameId === 'partykiste') return setScreen({ name: 'partykiste' });
          // Einzelspiele der Partykiste (`pk-busfahrer` …): dieselbe Kiste, ein Minispiel.
          const einzel = einzelVon(gameId);
          if (einzel) return setScreen({ name: 'partykiste', einzel });
          if (gameId === 'tafelrunde') return setScreen({ name: 'tafelrunde' });
          return setScreen({ name: 'lobby', gameId });
        }}
        onSolo={(modusId) => {
          // In der App kommt Pro-Subway erst spaeter (GameSelect zeigt "Bald").
          if (modusId === 'prosubway' && !inApp && imUmfang('prosubway')) setScreen({ name: 'prosubway' });
        }}
        onResume={(gameId, tableId) => setScreen({ name: 'table', gameId, tableId })}
        // Die Bock-Kachel der Startseite. Ohne `mehrkampf` im Umfang gibt es
        // den Bock nicht — dann bleibt die Kachel ohne Ziel.
        onBockDirekt={imUmfang('mehrkampf') ? async () => {
          const { bockApi } = await import('./bock/api');
          const { bockId: aktiv } = await bockApi.aktiv();
          const suche = aktiv ? undefined : await bockApi.sucheBetreten();
          setBockId(aktiv ?? suche?.bockId ?? null);
          setScreen({ name: 'bock', suche });
        } : undefined}
        onBock={imUmfang('mehrkampf') ? () => setScreen({ name: 'bock' }) : undefined}
        onShowProfile={zeigeProfil}
        // Erst umschalten, dann speichern: Das Blatt wechselt ohne Wartezeit,
        // und schlaegt das Speichern fehl, holt reload() den echten Stand zurueck.
        onThemeChange={(gameId, teil) => {
          setMe({ ...me, themes: { ...me.themes, [gameId]: { ...themeFuer(gameId), ...teil } } });
          void api.setTheme(gameId, teil).catch(() => void reload());
        }}
        onAvatarChange={() => void reload()}
        onSignOut={async () => {
          await api.logout();
          setMe(null);
        }}
        // Kein api.logout(): Die Loeschung hat die Sitzung schon widerrufen und
        // das Cookie geraeumt - ein Abmelden danach liefe in ein 401.
        onDeleted={() => setMe(null)}
      />
    );
  };

  return (
    <>
      <EinstiegKontext.Provider value={einstiegUmfeld}>
        <Suspense key={screen.name === 'table' ? screen.tableId : undefined} fallback={<AppLaedt />}>{bildschirm()}</Suspense>
      </EinstiegKontext.Provider>
      <PadNavigation />
      {/* Das Band des Bocks liegt ueber jedem anderen Bildschirm, vor allem
          ueber den Stationstischen — die muessen so nichts vom Bock wissen. */}
      {bockId && screen.name !== 'bock' && (
        <Suspense fallback={null}>
          <BockBand
            bockId={bockId}
            onOeffnen={(vonTisch) => setScreen({ name: 'bock', vonTisch })}
            onVorbei={() => setBockId(null)}
          />
        </Suspense>
      )}
      {/* Eigene Grenze: Waehrend der Begleiter nachlaedt, soll der Bildschirm
          nicht auf das Ladebild zurueckfallen. */}
      {inApp && (
        <Suspense fallback={null}>
          <PushBegleiter kontoId={me.id} />
        </Suspense>
      )}
      {/* Global statt je Spiel: „Kiste gewonnen" nach jedem Sieg an jedem Tisch. */}
      <SiegesKistenHinweis accountId={me.id} />
      <CupPokaleHinweis accountId={me.id} />
      <PartieVorbeiHinweis
        onZurueck={() => {
          setGolfAnsicht(null);
          zurueckZumStart();
        }}
      />
    </>
  );
}
