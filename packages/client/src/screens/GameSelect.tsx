import type { StartWahl } from '../startseite/StartGruppe';
import { schwimmStart, type SchwimmStart } from '../minispiele/schwimmen/startwahl';
import { createPortal } from 'react-dom';
import { SozialeKanaele } from './SozialeKanaele';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { Ladekreis } from '../Ladekreis';
import { meldeSpiel } from '../statistik-ereignis';

import {
  ApiError,
  SLOTS,
  api,
  type FriendLists,
  type GameSummary,
  type Kauffund,
  type Kauftruhe,
  type Me,
  type Paket,
  type PlayerRef,
  type RankingEntry,
  type RegalWare,
  type Waehrung,
  type Shop as ShopDaten,
} from '../api';
import { inApp, serverAdresse } from '../laufzeit';
import { inAppSichtbar } from '../app-sichtbar';
import { imUmfang } from '../umfang';
import { bereiteTruhen } from '../kisten/kisten';
import { schonGefeiert } from '../lernen/gefeiert';
import type { LernSpiel } from '../lernen/spiele';
import {
  RUECKEN,
  cardImage,
  deckBack,
  deckById,
  deckForGame,
  deckMitRuecken,
  decksFor,
  rueckenBild,
  type Deck,
} from '../decks';
import { SZENEN, szeneBild } from '../szenen';
import { emoteBild, emoteMit } from '../emotes';
import {
  MUSIK_NAMEN,
  PAKET_NAMEN,
  abonniere,
  laufendeProbe,
  probeMusik,
  probePaket,
  spiele,
} from '../klang';
import { EinstellungenBlatt, MitteilungenBlatt } from './Einstellungen';
import {
  EdelsteinIcon,
  HubBanner,
  HubSzene,
  Tafel,
} from '../hub';
import { Pinguin } from '../pinguin';
import { Kreuz, Note, Wuerfel } from '../zeichen';
import { Clan } from './Clan';
import { FundBlatt } from './Aufgaben';
import { Kleiderschrank } from './Kleiderschrank';
import { KontoSichern } from './KontoSichern';
import { BrowortImProfil } from '../browort/BrowortImProfil';
import { Klanghalle } from './Klanghalle';
/** „Doppelkopf lernen" — nur in der App und erst beim Oeffnen nachgeladen. */
const Lernclub = lazy(() => import('../lernen/Lernclub').then(m => ({ default: m.Lernclub })));
const Lernpfad = lazy(() => import('../lernen/Lernpfad').then((m) => ({ default: m.Lernpfad })));
const Tutorial = lazy(() => import('../lernen/Tutorial').then((m) => ({ default: m.Tutorial })));
const Schwimmen = lazy(() => import('../minispiele/schwimmen/Schwimmen'));
const Browort = lazy(() => import('../browort/Browort').then((m) => ({ default: m.Browort })));
const Clanwort = lazy(() => import('../browort/Clanwort').then((m) => ({ default: m.Clanwort })));
const Kartenmanufaktur = lazy(() =>
  import('../manufaktur/Kartenmanufaktur').then((m) => ({ default: m.Kartenmanufaktur })),
);
/** Flying Bro: eigenes Bündel, rapier (WebAssembly) lädt erst darin nach. */
const FlyingBro = lazy(() => import('../flyingbro/FlyingBro').then((m) => ({ default: m.FlyingBro })));
const StartGruppe = lazy(() => import('../startseite/StartGruppe').then((m) => ({ default: m.StartGruppe })));
// Profil mit Spind (29.11.2026): wie die Startseite hinter `startseiteNeu`.
const ProfilNeu = lazy(() => import('../spind/ProfilNeu').then((m) => ({ default: m.ProfilNeu })));
const Spind = lazy(() => import('../spind/Spind').then((m) => ({ default: m.Spind })));
const Brosiedler = lazy(() => import('../minispiele/brosiedler/Brosiedler').then((m) => ({ default: m.Brosiedler })));
const MeisterFeier = lazy(() => import('../lernen/Feier').then((m) => ({ default: m.MeisterFeier })));
import { Stufenbalken, Stufenleiter } from './Stufen';
import { Rechtliches } from './Auth';
import { cardLabel, cardName, isRed, t, zahl } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { SHOP_RUBRIK } from '../inhaltspakete';
import { StartNeu } from './StartNeu';
import { startseiteNeu } from '../startseite/schalter';
import type { Reiter } from '../spind/spind-merker';
import './spiele-regal.css';
import { useStartAblauf } from './StartAblauf';
import { NeuerRahmen } from './HubRahmen';
import { Cup } from './Cup';
import { cupReiterSichtbar } from '../cup/sicht';
import { SpieleNeu } from './SpieleNeu';
import { TrophaeenwegNeu } from './TrophaeenwegNeu';
import { HeuteNeu } from './HeuteNeu';
// Aufgabenseite der neuen Startseite (02.12.2026): hinter demselben Schalter wie Startseite und Profil.
import { AufgabenSeite } from '../aufgaben/AufgabenSeite';
import { SammlungNeu } from './SammlungNeu';
import type { SammelBereich } from './SammlungVorschau';
import { TagesShop } from './TagesShop';
import { ShopNeu, type ShopReiter, type ShopZiel } from './shop/ShopNeu';
/** `?shop=alt` holt den Tagesmarkt von vor dem 02.12.2026 zurück (Rückfall, wie `?kartentisch=alt`). */
const SHOP_ALT = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('shop') === 'alt';
import { HbBlatt, HbSymbol, ImHub, Schliessen, Zurueck, useEscape, useRueckfrage } from './HbBlatt';
import { bannerFuer } from './StartNeu';
import { truhenBild } from '../truhenbild';
import '@fontsource/lilita-one';
import '@fontsource-variable/nunito';
import './hub-neu.css';

/**
 * Startbildschirm im Stil eines Handyspiels: unten die Tab-Leiste mit
 * "Spielen" in der Mitte, oben die Ressourcen-Leiste mit Level, Muenzen und
 * VIP. Was es noch nicht gibt - Shop, Muenzen kaufen, Tagesbonus, Level -,
 * steht trotzdem schon da, mit ehrlichen Nullen und einem "Kommt bald" beim
 * Antippen: Die Oberflaeche zeigt, wohin die Reise geht. Handy ist der
 * Massstab - im breiten Browser bleibt die Flaeche auf Handybreite begrenzt.
 */

/** `spiele` gibt es nur im neuen Hub (dort ist die Spielauswahl ein Reiter). */
export type Tab = 'shop' | 'clan' | 'spielen' | 'blatt' | 'profil' | 'spiele' | 'cup';

/**
 * Im App-Store-Paket bleibt alles Kaufbare draussen.
 *
 * Nicht aus Vorsicht, sondern weil es ein sicherer Ablehnungsgrund ist:
 * Angebote mit Paketangabe ("Season Pass", "VIP-Pass, 7 Tage"), die nichts
 * verkaufen, gelten Apple als unfertige App — und sobald sie etwas
 * verkaufen, muessen sie ueber Apples Bezahlweg laufen. Beides ist heute
 * nicht der Fall, also zeigt die App den Bereich gar nicht erst.
 *
 * Im Browser bleibt er sichtbar. Dort gilt DESIGN.md: Was es noch nicht
 * gibt, steht trotzdem da, mit ehrlicher Null und "Bald"-Marke.
 * Siehe docs/APPSTORE.md.
 *
 * Auf der Webseite haengt er am Umfang (`shop`, umfang.ts). Eine Funktion,
 * weil der Umfang erst mit `/api/me` kommt — nach dem Laden dieser Datei.
 */
const zeigeKaufbares = (): boolean => !inApp && imUmfang('shop');

/** Aus welchem Blatt der Lernpfad seine Karten zeigt. */
function lernDeckSpiel(spiel: LernSpiel): 'doppelkopf' | 'skat' {
  // Mau-Mau und Schwimmen spielen mit dem 32er-Blatt, die Lernkarten sind Skatkarten.
  return ['skat', 'bauernskat', 'maumau', 'schwimmen'].includes(spiel) ? 'skat' : 'doppelkopf';
}

export function GameSelect({
  me,
  onPick,
  onSolo,
  onResume,
  onThemeChange,
  onAvatarChange,
  onShowProfile,
  onSignOut,
  onDeleted,
  anfangsTab,
  anfangsSpiel,
  anfangsWeg,
  anfangsHeute,
  anfangsSammlung,
  anfangsLernen,
  onBock,
  onBockDirekt,
}: {
  me: Me;
  onPick: (gameId: string) => void;
  /** Solo-Minispiele aus der Spielauswahl (z. B. Pro-Subway). */
  onSolo: (modusId: string) => void;
  onResume: (gameId: string, tableId: string) => void;
  onThemeChange: (
    gameId: string,
    teil: { cardDeck?: string; tableScene?: string; cardBack?: string },
  ) => void;
  onAvatarChange: () => void;
  onShowProfile: (accountId: string) => void;
  onSignOut: () => void;
  /** Nach der Kontoloeschung: zurueck zur Anmeldung. */
  onDeleted: () => void;
  /**
   * Mit welchem Reiter das Hub öffnet: in der Probe `?dev=hub`, und seit dem
   * 28.11.2026 abends auch aus App.tsx — wer einen Spieleinstieg verlässt,
   * landet wieder im Reiter „Spiele", aus dem er kam.
   */
  anfangsTab?: Tab;
  /**
   * Aus der Übersicht eines Spieleinstiegs (EinstiegEcke.tsx): die Sammlung
   * dieses Spiels, gegebenenfalls gleich mit Blatt, Tisch oder Rückseite.
   */
  anfangsSammlung?: { spiel: string; art: SammelBereich | null };
  /** Ebenso: der Lernpfad dieses Spiels gleich offen. */
  anfangsLernen?: LernSpiel;
  anfangsSpiel?: string;
  anfangsWeg?: boolean;
  anfangsHeute?: boolean;
  /**
   * Der BroweG-Bock (Kachel oben rechts auf dem Start). Verdrahtet wird er in
   * App.tsx; fehlt er, zeigt die Kachel ehrlich „Bald“ statt eines toten
   * Knopfs (DESIGN.md).
   */
  onBock?: () => void;
  onBockDirekt?: () => Promise<void>;
}): React.JSX.Element {
  const [tab, setTab] = useState<Tab>(anfangsTab ?? (anfangsSammlung ? 'blatt' : 'spielen'));
  const [sammlungSpiel, setSammlungSpiel] = useState(anfangsSammlung?.spiel ?? 'alle');
  const [sammlungEinstieg, setSammlungEinstieg] = useState<{ spiel: string; art: SammelBereich | null } | null>(anfangsSammlung ?? null);
  const [shopZiel, setShopZiel] = useState<ShopZiel>({ spiel: 'alle' });
  const zumTagesShop = (spiel: string, artikel?: string, reiter?: ShopReiter): void => { setShopZiel({ spiel: ['doppelkopf', 'skat', 'brochess', 'allgemein'].includes(spiel) ? spiel : 'alle', artikel, reiter }); setSchrankOffen(false); setTab('shop'); };
  /** Neues Hub: das Spiel, dessen Spielseite im Reiter „Spiele" offen ist. */
  const [spielseite, setSpielseite] = useState<string | null>(anfangsSpiel ?? null);
  /** Neues Hub: der Trophäenweg als Vollbild. */
  const [wegOffen, setWegOffen] = useState(anfangsWeg ?? false);
  /** Name des angetippten Noch-nicht-Bereichs, fuer das "Kommt bald"-Blatt. */
  const [bald, setBald] = useState<string | null>(null);
  const neueStartseite = startseiteNeu && imUmfang('startseite-gruppe');
  const [ranglisteOffen, setRanglisteOffen] = useState(false);
  const [stufenOffen, setStufenOffen] = useState(false);
  /**
   * Tagesaufgaben und Truhen.
   *
   * Als Vollbild und nicht als sechster Tab: Die Tab-Leiste hat laut DESIGN.md
   * fuenf Plaetze mit "Spielen" mittig und groesser — ein sechster nimmt die
   * Mitte weg, und damit die einzige Stelle, die man ohne Hinsehen trifft.
   */
  const [heuteBereich, setHeuteBereich] = useState<'aufgaben' | 'truhen'>('aufgaben');
  const [aufgabenOffen, setAufgabenOffen] = useState(anfangsHeute ?? false);
  const [schrankOffen, setSchrankOffen] = useState(false);
  /** Gast im Cup-Reiter: Konto anlegen (screens/Cup.tsx). */
  const [cupSichern, setCupSichern] = useState(false);
  /** Offener Spind und sein Reiter (neues Profil), sonst null. */
  const [spindOffen, setSpindOffen] = useState<Reiter | null>(null);
  /** Profil mit Spind gilt, wo die neue Startseite gilt — dieselbe Probe. */
  const profilNeu = startseiteNeu && imUmfang('startseite-gruppe');
  const [klanghalleOffen, setKlanghalleOffen] = useState(false);
  /** Lernpfad als Vollbild — welches Spiels, oder null (lernen/spiele.ts). */
  const [lernenOffen, setLernenOffen] = useState<LernSpiel | 'club' | null>(
    anfangsLernen && imUmfang('lernpfad') ? anfangsLernen : null,
  );
  // Allein der Umfang der Ausgabe entscheidet (umfang.ts): Fehlt der Teil
  // dort, fehlt sein Einstieg — die Route sperrt der Server ohnehin. Bis zum
  // 23.10.2026 stand davor `inApp`, und die Webseite hing der App hinterher
  // (docs/release/ios-web-abgleich.md); die Routen fragen keine Plattform,
  // gefehlt hat nur der Einstieg.
  const oeffneLernen = imUmfang('lernpfad') ? () => { setLernZumClub(true); setLernenOffen('club'); } : undefined;
  /** Von der Seite eines Spiels: dessen Lernpfad (SpieleNeu). */
  const oeffneLernpfad = imUmfang('lernpfad') ? (spiel: LernSpiel) => { setLernZumClub(true); setLernenOffen(spiel); } : undefined;
  /*
   * Aus dem Modus-Blatt der neuen Startseite (Knopf „Tutorial“): Wer dort ein
   * Spiel lernen wollte, landet beim Schließen wieder auf dem Start, nicht im
   * Lernclub, den er nie geöffnet hat.
   */
  const [lernZumClub, setLernZumClub] = useState(true);
  const oeffneTutorial = imUmfang('lernpfad') ? (spiel: LernSpiel) => { setLernZumClub(false); setLernenOffen(spiel); } : undefined;
  /** Browort und Clanwort: Vollbilder wie der Lernpfad. */
  const [bootStart, setBootStart] = useState<SchwimmStart>();
  const [wortStart, setWortStart] = useState<'klassisch' | 'quadorle'>('klassisch');
  const [schwimmenOffen, setSchwimmenOffen] = useState(false);
  const [browortOffen, setBrowortOffen] = useState(false);
  const [clanwortOffen, setClanwortOffen] = useState(false);
  const oeffneBrowort = imUmfang('browort') ? () => setBrowortOffen(true) : undefined;
  const oeffneClanwort = imUmfang('clanwort') ? () => setClanwortOffen(true) : undefined;
  /** Kartenmanufaktur: das Idle-Spiel als Vollbild. */
  const [manufakturOffen, setManufakturOffen] = useState(false);
  /** Flying Bro: Schleuderspiel als Vollbild, quer. */
  const [flyingbroOffen, setFlyingbroOffen] = useState(false);
  /** Brosiedler: das Aufbauspiel, Vollbild, Spielstände nur auf dem Gerät. */
  const [brosiedlerOffen, setBrosiedlerOffen] = useState(false);
  const soloStarten = (modusId: string, wahl?: StartWahl): void => {
    // Tagesstatistik: auch rein lokale Spiele (statistik-ereignis.ts).
    meldeSpiel(modusId);
    if (modusId === 'kartenmanufaktur') setManufakturOffen(true);
    // Wie in SpieleNeu.tsx (`mitFlyingbro`): Die iOS-Hülle läuft nur hochkant,
    // das Spiel quer — beide Einstiege sperren die App gleich. Die Sperre
    // steht IM Zweig, damit „flyingbro" nicht bis zu onSolo durchfällt.
    else if (modusId === 'flyingbro') {
      if (!inApp) setFlyingbroOffen(true);
    }
    else if (modusId === 'schwimmen' && imUmfang('schwimmen')) {
      setBootStart(wahl ? schwimmStart(wahl.config) : undefined);
      setSchwimmenOffen(true);
    }
    else if (modusId === 'browort') {
      setWortStart(wahl?.art === 'quadorle' ? 'quadorle' : 'klassisch');
      setBrowortOffen(true);
    }
    else if (modusId === 'clanwort') oeffneClanwort?.();
    // Die Sperre steht im Zweig wie bei Flying Bro: Ohne Umfang fällt die Kennung nicht bis zu onSolo durch.
    else if (modusId === 'brosiedler') {
      if (imUmfang('brosiedler')) setBrosiedlerOffen(true);
    }
    else onSolo(modusId);
  };
  /** Das Outfit kam ueber die Uebungsrunde: einmal feiern (lernen/Feier.tsx). */
  const [feierZu, setFeierZu] = useState(false);
  const zeigeFeier = Boolean(oeffneLernen) && me.lernen?.belohnt === true && !feierZu && !lernenOffen && !schonGefeiert();
  const trophies = me.stats.reduce((sum, stat) => sum + stat.trophies, 0);

  /*
   * Weiterspielen-Pop-ups, Quick-Play und die Sperre am laufenden Tisch
   * (StartAblauf.tsx). Die Online-Zahl samt ihrer 15-s-Abfrage ist seit dem
   * 28.11.2026 weg — sie stand nur im Kopf, und der zeigt sie nicht mehr.
   */
  const ablauf = useStartAblauf({
    me,
    aufStart: tab === 'spielen',
    onResume,
    onKontoNeu: onAvatarChange,
    onBock,
    onBald: setBald,
  });

  // Der Münz-Shop ist auf allen Plattformen ein eigener Reiter. Profil öffnet über den Startkopf.
  const kaufbar = true;
  /*
   * Der Cup-Reiter (Tom, 19.12.2026: „Neuer Tab Cup in der unteren Leiste",
   * sichtbar bis 04.01.2027). Bewusst ein sechster Platz gegen die Regel
   * „fünf Plätze" in DESIGN.md — befristet und von Tom so bestellt. Er steht
   * rechts neben Start, damit Start der dritte Platz bleibt.
   */
  const tabFolge: Tab[] = cupReiterSichtbar()
    ? ['shop', 'spiele', 'spielen', 'cup', 'blatt', 'clan']
    : ['shop', 'spiele', 'spielen', 'blatt', 'clan'];

  const renderTab = (tt: Tab): React.JSX.Element | null => {
    switch (tt) {
      case 'shop':
      {
        const zurSammlung = (spiel: string): void => { if (['alle', 'allgemein', 'pinguin'].includes(spiel)) { setTab('profil'); setSchrankOffen(true); } else { setSammlungSpiel(spiel); setTab('blatt'); } };
        return SHOP_ALT
          ? <TagesShop me={me} ziel={shopZiel} onGuthaben={onAvatarChange} onSammlung={zurSammlung} />
          : <ShopNeu me={me} ziel={shopZiel} onGuthaben={onAvatarChange} onSammlung={zurSammlung} />;
      }
      case 'clan':
        return (
          <Clan
            neu
            clanId={me.clubs[0]?.id ?? null}
            meId={me.id}
            onBald={setBald}
            onShowProfile={onShowProfile}
            onMeChange={onAvatarChange}
            onClanwort={oeffneClanwort}
          />
        );
      case 'spiele':
        return (
          <div data-spiele-regal={neueStartseite || undefined} style={{ display: 'contents' }}>
          <SpieleNeu
            me={me}
            nurBroRemote={neueStartseite}
            offen={neueStartseite ? null : spielseite}
            onOeffne={setSpielseite}
            onPick={onPick}
            onSolo={soloStarten}
            onBald={setBald}
            onBock={onBock}
            onSammlung={(art) => { const spiel = spielseite ?? 'doppelkopf'; setSammlungSpiel(spiel); setSammlungEinstieg({ spiel, art: art ?? null }); setTab('blatt'); }}
            onLernen={oeffneLernpfad}
            onKontoNeu={onAvatarChange}
          />
          </div>
        );
      case 'spielen':
        // Standard nur, wo der Umfang sie zulässt: ohne `UMFANG` (staging) an,
        // mit der Release-Liste der Produktion aus — solange Freunde und Gruppe
        // dort noch Beispiele sind, gehört die Probe nicht vor echte Spieler.
        if (startseiteNeu && imUmfang('startseite-gruppe')) {
          return (
            <Suspense fallback={<div className="hb-start" />}>
              <StartGruppe
                onBock={onBockDirekt ?? onBock}
                me={me}
                onPick={onPick}
                onHeute={() => { setHeuteBereich('aufgaben'); setAufgabenOffen(true); }}
                onBelohnungen={() => { setHeuteBereich('truhen'); setAufgabenOffen(true); }}
                onShop={() => zumTagesShop('allgemein')}
                onResume={onResume}
                onSolo={soloStarten}
                onLernen={oeffneTutorial}
                onGuthaben={onAvatarChange}
              />
            </Suspense>
          );
        }
        return (
          <StartNeu
            me={me}
            onAlleSpiele={() => {
              setSpielseite(null);
              setTab('spiele');
            }}
            onHeute={() => { setHeuteBereich('aufgaben'); setAufgabenOffen(true); }}
            onBelohnungen={() => { setHeuteBereich('truhen'); setAufgabenOffen(true); }}
            onQuickPlay={ablauf.quickPlay}
            onZahnrad={ablauf.zahnrad}
            onBock={ablauf.bock}
            bockBald={!onBock}
            onLernen={oeffneLernen}
            onBrowort={oeffneBrowort}
          />
        );
      case 'cup':
        return <Cup me={me} aktiv={tab === 'cup'} onPick={onPick} onSichern={() => setCupSichern(true)} />;
      case 'blatt':
        return (
          <SammlungNeu
            me={me}
            spiel={sammlungSpiel}
            einstieg={sammlungEinstieg}
            onSpiel={setSammlungSpiel}
            onShop={zumTagesShop}
            onThemeChange={onThemeChange}
            onGekauft={onAvatarChange}

          />
        );
      case 'profil':
        if (profilNeu) {
          return (
            <Suspense fallback={<div className="hb-profil" />}>
              <ProfilNeu
                me={me}
                onZurueck={() => setTab('spielen')}
                onSpind={setSpindOffen}
                onStufen={() => setStufenOffen(true)}
                onKlanghalle={() => {
                  spiele('blatt-auf');
                  setKlanghalleOffen(true);
                }}
                konto={<KontoBereich me={me} onMeChange={onAvatarChange} onSignOut={onSignOut} onDeleted={onDeleted} onBald={setBald} />}
              />
            </Suspense>
          );
        }
        return (
          <ProfilTab
            me={me}
            onZurueck={() => setTab('spielen')}
            onAvatarChange={onAvatarChange}
            onMeChange={onAvatarChange}
            onSignOut={onSignOut}
            onDeleted={onDeleted}
            onStufen={() => setStufenOffen(true)}
            onSchrank={() => setSchrankOffen(true)}
            onKlanghalle={() => {
              spiele('blatt-auf');
              setKlanghalleOffen(true);
            }}
            onAufgaben={() => { setHeuteBereich('aufgaben'); setAufgabenOffen(true); }}
            onBald={setBald}
            onShowProfile={onShowProfile}
          />
        );
    }
  };

  // Blätter und Vollbilder über dem Rahmen.
  const overlays = (
    <>
      {ablauf.ebenen}
      {cupSichern && (
        <KontoSichern
          neu
          onClose={() => setCupSichern(false)}
          onGesichert={() => {
            setCupSichern(false);
            onAvatarChange();
          }}
        />
      )}
      {wegOffen && (
        <TrophaeenwegNeu getragen={me.avatar} trophies={trophies} onClose={() => setWegOffen(false)} onGuthaben={onAvatarChange} />
      )}
        {stufenOffen && <Stufenleiter neu onClose={() => setStufenOffen(false)} />}
        {aufgabenOffen &&
          (neueStartseite ? (
            <AufgabenSeite
              bereich={heuteBereich}
              onClose={() => setAufgabenOffen(false)}
              onGuthaben={onAvatarChange}
              onRangliste={() => {
                setAufgabenOffen(false);
                setRanglisteOffen(true);
              }}
            />
          ) : (
            <HeuteNeu
              bereich={heuteBereich}
              onClose={() => setAufgabenOffen(false)}
              onGuthaben={onAvatarChange}
              onRangliste={() => {
                // Ein Blatt zugleich: Heute schließt, die Rangliste öffnet.
                setAufgabenOffen(false);
                setRanglisteOffen(true);
              }}
            />
          ))}
        {schrankOffen && (
          <Kleiderschrank
            neu
            getragen={me.avatar}
            onShop={artikel => zumTagesShop('allgemein', artikel)}
            onClose={() => setSchrankOffen(false)}
            onGetragen={onAvatarChange}
            onGuthaben={onAvatarChange}
          />
        )}
        {spindOffen && (
          <Suspense fallback={null}>
            <Spind
              me={me}
              start={spindOffen}
              onClose={() => setSpindOffen(null)}
              onGeaendert={onAvatarChange}
            />
          </Suspense>
        )}
        {klanghalleOffen && <Klanghalle neu onClose={() => setKlanghalleOffen(false)} />}
        {lernenOffen === 'club' && <Suspense fallback={<Ladekreis text={t('hubgeruest.lernpfadLaedt')} />}>
          <Lernclub waehlen={setLernenOffen} schliessen={() => setLernenOffen(null)} tage={me.lernen?.serie ?? 0}/>
        </Suspense>}
        {lernenOffen !== null && lernenOffen !== 'club' && !lernZumClub && (
          <Suspense fallback={<Ladekreis text={t('hubgeruest.lernpfadLaedt')} />}>
            {/* Tutorial-Knopf der Startseite: sofort die nächste Lektion, ohne
                Übersicht und Serie (Robin, 06.12.2026). */}
            <Tutorial
              key={lernenOffen}
              spiel={lernenOffen}
              bild={lernenOffen === 'golf' ? '/golf/neu/titel.webp' : bannerFuer(lernenOffen)}
              deck={deckMitRuecken(
                deckForGame(lernDeckSpiel(lernenOffen), me.themes[lernDeckSpiel(lernenOffen)]?.cardDeck),
                me.themes[lernDeckSpiel(lernenOffen)]?.cardBack,
              )}
              onClose={() => setLernenOffen(null)}
              onUebung={(tableId) => {
                const spiel = lernenOffen;
                setLernenOffen(null);
                onResume(spiel, tableId);
              }}
              onGeaendert={onAvatarChange}
            />
          </Suspense>
        )}
        {lernenOffen !== null && lernenOffen !== 'club' && lernZumClub && (
          <Suspense
            fallback={
              <div className="doko-sheet doko-sheet--mitte">
                <Ladekreis text={t('hubgeruest.lernpfadLaedt')} />
              </div>
            }
          >
            <Lernpfad
              key={lernenOffen}
              /* Keine Spielleiste mehr oben (Robin, 06.12.2026): Mit elf Pfaden fraß sie ein
                 Drittel des Bildschirms, und gewählt ist das Spiel schon — über den
                 Tutorial-Knopf, die Spielseite oder den Lernclub, in den „Schließen“ zurückführt. */
              spiel={lernenOffen}
              // Die Karten im eigenen Blatt des Spiels. Tafelrunde zeigt keine
              // Karten und bekommt das Doppelkopf-Blatt nur, weil der Typ eins will.
              deck={deckMitRuecken(
                deckForGame(lernDeckSpiel(lernenOffen), me.themes[lernDeckSpiel(lernenOffen)]?.cardDeck),
                me.themes[lernDeckSpiel(lernenOffen)]?.cardBack,
              )}
              onClose={() => setLernenOffen('club')}
              onUebung={(tableId) => {
                const spiel = lernenOffen;
                setLernenOffen(null);
                onResume(spiel, tableId);
              }}
              onGeaendert={onAvatarChange}
            />
          </Suspense>
        )}
        {schwimmenOffen && <Suspense fallback={<SoloLaedt name="Schwimmen" onClose={() => setSchwimmenOffen(false)} />}>
          {createPortal(<Schwimmen blatt={deckMitRuecken(deckForGame('schwimmen', me.themes.schwimmen?.cardDeck ?? 'pinguin'), me.themes.schwimmen?.cardBack)} direkt={bootStart} name={me.displayName} schliessen={() => setSchwimmenOffen(false)} />, document.body)}
        </Suspense>}
        {browortOffen && (
          <Suspense fallback={<SoloLaedt name="Browort" onClose={() => setBrowortOffen(false)} />}>
            <Browort startModus={wortStart} onClose={() => setBrowortOffen(false)} onGeaendert={onAvatarChange} />
          </Suspense>
        )}
        {clanwortOffen && (
          <Suspense fallback={<SoloLaedt name="Clanwort" onClose={() => setClanwortOffen(false)} />}>
            <Clanwort onClose={() => setClanwortOffen(false)} onGeaendert={onAvatarChange} />
          </Suspense>
        )}
        {manufakturOffen && (
          <Suspense fallback={<SoloLaedt name="Kartenmanufaktur" onClose={() => setManufakturOffen(false)} />}>
            <Kartenmanufaktur onClose={() => setManufakturOffen(false)} onGeaendert={onAvatarChange} getragen={me.avatar} />
          </Suspense>
        )}
        {flyingbroOffen && (
          <Suspense fallback={<SoloLaedt name="Flying Bro" onClose={() => setFlyingbroOffen(false)} />}>
            <FlyingBro onClose={() => setFlyingbroOffen(false)} onGeaendert={onAvatarChange} />
          </Suspense>
        )}
        {brosiedlerOffen && (
          <Suspense fallback={<SoloLaedt name="Brosiedler" onClose={() => setBrosiedlerOffen(false)} />}>
            {/* Per Portal an <body>: Im Hub gilt `:is(.hb, .spe) button { background: none }`, und das
                schlägt die Knopfklassen des Spiels — Fortsetzen und Neues Spiel standen ohne Platte da. */}
            {createPortal(<Brosiedler onSchliessen={() => setBrosiedlerOffen(false)} />, document.body)}
          </Suspense>
        )}
        {zeigeFeier && (
          <Suspense fallback={null}>
            <MeisterFeier
              outfit={['hut-doktorhut', 'oberteil-meisterrobe']}
              onClose={() => setFeierZu(true)}
              onAngezogen={onAvatarChange}
            />
          </Suspense>
        )}
        {bald && <BaldBlatt name={bald} onClose={() => setBald(null)} />}
        {ranglisteOffen && (
          <RanglisteBlatt neu meId={me.id} onClose={() => setRanglisteOffen(false)} onShowProfile={onShowProfile} />
        )}
      </>
  );

  return (
    <NeuerRahmen
      me={me}
      tab={tab}
      tabFolge={tabFolge}
      trophies={trophies}
      onWeg={() => setWegOffen(true)}
      kaufbar={kaufbar}
      // Edelstein-Knopf im Kopf: gleich in den Schatz (Edelsteine, Münzpakete, Truhen).
      onGuthaben={(art) => zumTagesShop('alle', undefined, art === 'edelsteine' ? 'schatz' : 'angebote')}
      onTab={setTab}
      renderTab={renderTab}
      // Eine offene Spielseite ist eine Unterseite des Spiele-Reiters: Wischen
      // führt zur Übersicht zurück, nicht in den Nachbarreiter.
      zurueck={tab === 'profil' ? () => setTab('spielen') : tab === 'spiele' && !neueStartseite && spielseite ? () => setSpielseite(null) : undefined}
    >
      {overlays}
    </NeuerRahmen>
  );
}

/** Sofortige Rückmeldung beim ersten Laden eines Spielpakets, auch bei langsamer Verbindung. */
function SoloLaedt({ name, onClose }: { name: string; onClose: () => void }): React.JSX.Element {
  useEscape(onClose);
  return <div className="hb-voll" role="dialog" aria-modal="true" aria-label={tf('hubgeruest.laedtLabel', { name })}>
    <header className="hb-voll-kopf"><Schliessen onClick={onClose} /></header>
    <Ladekreis text={tf('hubgeruest.laedt', { name })} />
  </div>;
}

/**
 * "Kommt bald"-Blatt: schlicht — Zeichen, Titel, ein Satz, CTA.
 * Kein Fortschritt, keine Feature-Liste. Tip auf Hintergrund schließt.
 */
function BaldBlatt({
  name,
  onClose,
}: {
  name: string;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <HbBlatt titel={t('hubgeruest.bald.titel')} label={tf('hubgeruest.bald.label', { name })} onClose={onClose} klasse="is-klein">
      <div className="hb-mitte">
        <span className="hb-bald-zeichen" aria-hidden="true">
          🔨
        </span>
        <p className="hb-text">{tf('hubgeruest.bald.text', { name })}</p>
      </div>
      <button type="button" className="hb-kn is-gold is-haupt is-breit" onClick={onClose}>
        {t('hubgeruest.bald.ok')}
      </button>
    </HbBlatt>
  );
}

/**
 * Profil-Tab: Kopf, Pokal-Hero, Raster und Je Spiel (Entwurf A).
 *
 * Die Zahlen kommen aus me.stats und sind ehrlich — auch wenn überall Null
 * steht. Geburtstag: Countdown und einmal im Jahr die Outfit-Belohnung.
 */
function ProfilTab({
  me,
  onAvatarChange,
  onMeChange,
  onSignOut,
  onDeleted,
  onStufen,
  onSchrank,
  onKlanghalle,
  onAufgaben,
  onBald,
  onShowProfile,
  onZurueck,
}: {
  me: Me;
  onZurueck: () => void;
  onAvatarChange: () => void;
  /** Nach Claim u. a. /api/me neu laden. */
  onMeChange: () => void;
  onSignOut: () => void;
  /** Nach der Loeschung: zurueck zur Anmeldung, ohne Abmelde-Aufruf. */
  onDeleted: () => void;
  /** Oeffnet die Stufenleiter. */
  onStufen: () => void;
  /** Oeffnet den Kleiderschrank. */
  onSchrank: () => void;
  /** Oeffnet die Klanghalle — Musik und Klangpakete auswaehlen. */
  onKlanghalle: () => void;
  /** Oeffnet Tagesaufgaben und Truhen. */
  onAufgaben: () => void;
  onBald: (name: string) => void;
  onShowProfile: (accountId: string) => void;
}): React.JSX.Element {
  const partien = me.stats.reduce((sum, s) => sum + s.parties, 0);
  const siege = me.stats.reduce((sum, s) => sum + s.wins, 0);
  const trophaeen = me.stats.reduce((sum, s) => sum + s.trophies, 0);
  const quote = partien > 0 ? `${Math.round((siege / partien) * 100)} %` : '-';
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  const kacheln = [
    { icon: '/hub/tab-spielen.webp', name: t('profil.kachel.partien'), wert: partien },
    { icon: '/hub/krone.png', name: t('profil.kachel.siege'), wert: siege },
    { icon: '/hub/muenze.png', name: t('profil.kachel.siegquote'), wert: quote },
    // Hier stand `DECKS.length` als „Blätter" — die Zahl aller Blätter im
    // Katalog, also bei jedem Spieler dieselbe 15. Die eigenen kennt erst die
    // Sammlung (sie braucht den Shop); hier steht, was das Profil weiß.
    { icon: '/hub/tab-blatt.webp', name: t('profil.kachel.spiele'), wert: me.stats.filter((s) => s.parties > 0).length },
  ];

  // Geburtstag und Geschenk: nicht in der App (Emile, 22.10.2026) und nur im Umfang.
  const mitGeburtstag = !inApp && imUmfang('geburtstag');
  const geburtstagText = (() => {
    if (me.daysUntilBirthday === null) return t('profil.geburtstag.offen');
    if (me.daysUntilBirthday === 0) return t('profil.geburtstag.heute');
    return tn('profil.geburtstag.noch', me.daysUntilBirthday);
  })();

  const claimReward = (): void => {
    if (claimBusy) return;
    setClaimBusy(true);
    setClaimError(null);
    void api
      .claimBirthdayReward()
      .then(() => onMeChange())
      .catch((err: unknown) => {
        setClaimError(
          err instanceof ApiError ? t(err.messageKey) : t('profil.geburtstag.fehler'),
        );
      })
      .finally(() => setClaimBusy(false));
  };

  const bereit = bereiteTruhen(me.bereit) + me.bereit.aufgaben;
  const geburtstag = (
    <section className="hb-blk">
      <h2 className="hb-ab">
        {t('profil.geburtstag.titel')}
        <span className="hb-ab-zusatz">{me.birthdayRewardClaimable ? t('profil.geburtstag.heuteMarke') : t('profil.geburtstag.jaehrlich')}</span>
      </h2>
      <div className={`hb-karte hb-geburtstag${me.birthdayRewardClaimable ? ' is-heute' : ''}`}>
        <img src="/hub/pinguin-geburtstag.png" alt={t('profil.geburtstag.pinguin')} draggable={false} />
        <span className="hb-geburtstag-text">
          <strong>{t('profil.geburtstag.pinguin')}</strong>
          <small>
            {me.birthdayRewardClaimable
              ? t('profil.geburtstag.abholen')
              : me.hasBirthdayOutfit
                ? t('profil.geburtstag.gesammelt')
                : t('profil.geburtstag.hinweis')}
          </small>
          {me.birthdayRewardClaimable && (
            <button type="button" className="hb-kn is-gold" disabled={claimBusy} onClick={claimReward}>
              {claimBusy ? t('profil.geburtstag.holt') : t('profil.geburtstag.holen')}
            </button>
          )}
          {claimError && <span className="hb-fehler">{claimError}</span>}
        </span>
      </div>
    </section>
  );
  const einstiege = [
    { icon: '/hub/icon-klanghalle.webp', name: t('profil.klanghalle'), punkt: null, onClick: onKlanghalle },
    { icon: '/hub/icon-aufgaben.webp', name: t('profil.aufgaben'), punkt: bereit > 0 ? tf('profil.bereit', { n: bereit }) : null, onClick: onAufgaben },
  ];
  return (
    <div className="hb-profil">
      <header className="hb-kopfzeile">
        <button type="button" className="hb-rund" onClick={onZurueck} aria-label={t('profil.zurueckZumStart')}>‹</button><h1 className="hb-titel">{t('profil.titel')}</h1>
      </header>
      <div className="hb-profil-inhalt">
        <div className="hb-karte hb-profilkopf">
          <ProfilBild me={me} onChanged={onAvatarChange} />
          <span className="hb-profilkopf-text">
            <strong>{me.displayName}</strong>
            {/* In der App ohne Geburtstag (Emile, 22.10.2026) — dort steht
                stattdessen die Stufe in Worten. Auf der Webseite ebenso, wenn
                der Geburtstag nicht im Umfang steht. */}
            <small>{mitGeburtstag ? geburtstagText : tf('profil.stufe', { stufe: me.level.stufe })}</small>
          </span>
          <span className="hb-stufe" aria-label={tf('profil.stufe', { stufe: me.level.stufe })}>
            {me.level.stufe}
          </span>
        </div>

        <Stufenbalken
          neu
          stufe={me.level.stufe}
          imLevel={me.level.imLevel}
          fuerLevel={me.level.fuerLevel}
          onClick={onStufen}
        />

        {mitGeburtstag && me.birthdayRewardClaimable && geburtstag}

        <section className="hb-blk">
          <h2 className="hb-ab">{t('sammlung.pinguin.titel')}</h2>
          <button type="button" className="hb-profil-schrank" onClick={onSchrank} aria-label={t('profil.kleiderschrank')}>
            <Pinguin getragen={me.avatar} groesse={8} titel={t('sammlung.pinguin.titel')} />
            <span><strong>{t('profil.kleiderschrank')}</strong><small>{t('sammlung.pinguin.text')}</small><span className="hb-kn is-gold">{t('sammlung.pinguin.schrank')} ›</span></span>
          </button>
        </section>

        <section className="hb-blk">
          <h2 className="hb-ab">
            {t('profil.sachen.titel')}
            <span className="hb-ab-zusatz">
              {/* Die Plätze der Figur, nicht die Kacheln darunter: „0 von 6
                  Plätzen" über drei Kacheln las sich wie fehlende Kacheln. */}
              {tf('profil.sachen.angezogen', { an: SLOTS.filter((s) => me.avatar[s] !== undefined).length, plaetze: SLOTS.length })}
            </span>
          </h2>
          <div className="hb-einstiege">
            {einstiege.map((e) => (
              <button
                type="button"
                key={e.name}
                className="hb-einstieg"
                aria-label={mitPunkt(e.name, e.punkt)}
                onClick={() => {
                  spiele('tipp');
                  e.onClick();
                }}
              >
                <img src={e.icon} alt="" draggable={false} />
                <span>{e.name}</span>
                {e.punkt !== null && <span className="hb-tab-punkt" aria-hidden="true" />}
              </button>
            ))}
          </div>
        </section>

        <section className="hb-blk">
          <h2 className="hb-ab">
            {t('profil.trophaeen.titel')}
            <span className="hb-ab-zusatz">{tn('profil.trophaeen.partien', partien)}</span>
          </h2>
          <div className="hb-karte hb-trophaeen">
            <span className="hb-trophaeen-zahl">
              <img src="/hub/symbol-pokal.webp" alt="" />
              {zahl(trophaeen)}
            </span>
            <span className="hb-klein">{t('profil.trophaeen.alle')}</span>
            <span className="hb-sp-werte is-vier">
              {kacheln.map((k) => (
                <span key={k.name}>
                  <b>{typeof k.wert === 'number' ? zahl(k.wert) : k.wert}</b>
                  {k.name}
                </span>
              ))}
            </span>
          </div>
          <div className="hb-liste">
            {me.stats.length === 0 ? (
              <p className="hb-klein hb-liste-leer">{t('profil.trophaeen.leer')}</p>
            ) : (
              me.stats.filter((row) => inAppSichtbar(row.gameId)).map((row) => (
                <div className="hb-mg" key={row.gameId}>
                  <img className="hb-mg-spiel" src={bannerFuer(row.gameId)} alt="" />
                  <span className="hb-mg-name">
                    <strong>{t(`game.${row.gameId}`)}</strong>
                    <small className="is-leise">
                      {tf('profil.trophaeen.zeile', { partien: row.parties, siege: row.wins })}
                    </small>
                  </span>
                  <span className="hb-pk">
                    <img src="/hub/symbol-pokal.webp" alt="" />
                    {zahl(row.trophies)}
                  </span>
                </div>
              ))
            )}
          </div>
          {/* Bis zum 13.10.2026 stand hier „nur an Tischen ohne Bots". Der
              Server zählt Bot-Tische aber seit dem 04.08.2026 mit
              (`countsForRanking` in tables/service.ts); ausgenommen sind nur
              Gäste am Tisch und Training. */}
          <p className="hb-klein hb-ohne-rand">
            {t(imUmfang('kisten') ? 'profil.trophaeen.hinweisKisten' : 'profil.trophaeen.hinweis')}
          </p>
        </section>

        {/* Browort wie der Lernpfad, Zahlen aus `/api/me`. */}
        {imUmfang('browort') && (
          <BrowortImProfil
            du
            serie={me.browort?.serie ?? 0}
            schnitt={me.browort?.schnitt ?? null}
            geloest={me.browort?.geloest ?? 0}
          />
        )}

        <Freunde neu onShowProfile={onShowProfile} />
        <SozialeKanaele profil />

        {mitGeburtstag && !me.birthdayRewardClaimable && geburtstag}

        <KontoBereich me={me} onMeChange={onMeChange} onSignOut={onSignOut} onDeleted={onDeleted} onBald={onBald} />
      </div>

    </div>
  );
}

/**
 * Konto: sichern, Einstellungen, Mitteilungen, Abmelden, Rechtliches und
 * Löschen — samt ihren Blättern. Herausgelöst (29.11.2026), damit das neue
 * Profil mit Spind (`spind/ProfilNeu.tsx`) denselben Bereich zeigt, statt
 * eine zweite Fassung der Kontolöschung zu pflegen.
 */
export function KontoBereich({
  me,
  onMeChange,
  onSignOut,
  onDeleted,
  onBald,
}: {
  me: Me;
  onMeChange: () => void;
  onSignOut: () => void;
  onDeleted: () => void;
  onBald: (name: string) => void;
}): React.JSX.Element {
  const [loeschenOffen, setLoeschenOffen] = useState(false);
  const [einstellungenOffen, setEinstellungenOffen] = useState(false);
  const [mitteilungenOffen, setMitteilungenOffen] = useState(false);
  const [sichernOffen, setSichernOffen] = useState(false);
  return (
    <>
      {/* Harmlos nach oben, endgültig nach unten — Löschen steht allein
          und rot am Schluss, nicht neben „Abmelden" (siehe oben). */}
      <section className="hb-blk">
        <h2 className="hb-ab">
          {t('profil.konto.titel')}
          <span className="hb-ab-zusatz">{me.displayName}</span>
        </h2>
        <div className="hb-liste">
          {me.gast && (
            <button type="button" className="hb-mg is-du" onClick={() => setSichernOffen(true)}>
              <span className="hb-mg-symbol hb-mg-symbol-ic" aria-hidden="true">
                <HbSymbol>
                  <rect x="5" y="11" width="14" height="9" rx="2" />
                  <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                </HbSymbol>
              </span>
              <span className="hb-mg-name">
                <strong>{t('profil.konto.sichern')}</strong>
                <small>{t('profil.konto.gast')}</small>
              </span>
              <span className="hb-pf" aria-hidden="true">
                ›
              </span>
            </button>
          )}
          <button
            type="button"
            className="hb-mg"
            onClick={() => {
              spiele('blatt-auf');
              setEinstellungenOffen(true);
            }}
          >
            <img className="hb-mg-symbol" src="/hub/icon-einstellungen.webp" alt="" />
            <span className="hb-mg-name">
              <strong>{t('profil.einstellungen')}</strong>
            </span>
            <span className="hb-pf" aria-hidden="true">
              ›
            </span>
          </button>
          {/* In der App gibt es Mitteilungen (docs/PUSH.md), auf der
              Webseite nicht — dort bleibt es „Bald". */}
          <button
            type="button"
            className="hb-mg"
            onClick={() => (inApp ? setMitteilungenOffen(true) : onBald(t('profil.benachrichtigungen')))}
          >
            <img className="hb-mg-symbol" src="/hub/icon-benachrichtigung.webp" alt="" />
            <span className="hb-mg-name">
              <strong>{t('profil.benachrichtigungen')}</strong>
            </span>
            {inApp ? (
              <span className="hb-pf" aria-hidden="true">
                ›
              </span>
            ) : (
              <span className="hb-bald-marke">{t('profil.bald')}</span>
            )}
          </button>
          <button type="button" className="hb-mg" onClick={onSignOut}>
            <img className="hb-mg-symbol" src="/hub/icon-abmelden.webp" alt="" />
            <span className="hb-mg-name">
              <strong>{t('profil.abmelden')}</strong>
            </span>
          </button>
        </div>
        <Rechtliches />
        <button type="button" className="hb-kn is-gefahr is-breit" onClick={() => setLoeschenOffen(true)}>
          {t('profil.loeschen.titel')}
        </button>
      </section>
      {einstellungenOffen && (
        <ImHub>
          <EinstellungenBlatt
            neu
            onGuthaben={onMeChange}
            onClose={() => {
              spiele('blatt-zu');
              setEinstellungenOffen(false);
            }}
          />
        </ImHub>
      )}
      {mitteilungenOffen && (
        <ImHub>
          <MitteilungenBlatt neu onClose={() => setMitteilungenOffen(false)} />
        </ImHub>
      )}
      {sichernOffen && (
        <KontoSichern
          neu
          onClose={() => setSichernOffen(false)}
          onGesichert={() => {
            setSichernOffen(false);
            onMeChange();
          }}
        />
      )}
      {loeschenOffen && (
        <ImHub>
          <KontoLoeschenBlatt
            name={me.displayName}
            weg={me.loeschenPer ?? 'passwort'}
            onClose={() => setLoeschenOffen(false)}
            onDeleted={onDeleted}
          />
        </ImHub>
      )}
    </>
  );
}

/**
 * Kontoloeschung — zweiter Schritt mit Passwort.
 *
 * Geloescht wird als Anonymisierung: Der Personenbezug verschwindet, die
 * Partien der Mitspieler bleiben nachvollziehbar. Das steht auch so im Blatt,
 * denn "alles weg" waere gelogen und "anonymisiert" ohne Erklaerung
 * beunruhigend.
 *
 * Das Passwort wird erneut verlangt, weil die Sitzung dreissig Tage haelt:
 * Sonst genuegte ein kurz aus der Hand gelegtes Handy.
 *
 * Konten ohne Passwort (seit dem 23.09.2026, Apple 5.1.1(v)): Wer nur ueber
 * Google oder Apple hereinkam, fordert einen Code an die eigene Adresse an;
 * ein Gast tippt LÖSCHEN. Welcher Weg gilt, sagt der Server (`loeschenPer`).
 */
export function KontoLoeschenBlatt({
  name,
  weg,
  onClose,
  onDeleted,
}: {
  name: string;
  weg: 'passwort' | 'code' | 'bestaetigung';
  onClose: () => void;
  onDeleted: () => void;
}): React.JSX.Element {
  /** Passwort, Code oder das Wort — je nach `weg` genau eins davon. */
  const [passwort, setPasswort] = useState('');
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  /** Nur beim Code: ob er angefordert ist, und was der Server dazu sagte. */
  const [codeHinweis, setCodeHinweis] = useState<string | null>(null);

  const codeAnfordern = (): void => {
    if (busy) return;
    setBusy(true);
    setFehler(null);
    void api
      .loeschcodeAnfordern()
      .then((antwort) =>
        setCodeHinweis(
          antwort.versandt
            ? t('profil.loeschen.codeUnterwegs')
            : t('profil.loeschen.codeSchonDa'),
        ),
      )
      .catch((err: unknown) =>
        setFehler(err instanceof ApiError ? t(err.messageKey) : t('profil.loeschen.verbindung')),
      )
      .finally(() => setBusy(false));
  };

  const loeschen = (event: React.FormEvent): void => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFehler(null);
    const nachweis =
      weg === 'code' ? { code: passwort } : weg === 'bestaetigung' ? { bestaetigung: passwort } : passwort;
    void api.deleteMe(nachweis).then(onDeleted, (err: unknown) => {
      // Der allgemeine Schluessel nennt E-Mail und Passwort. Hier wurde nur
      // ein Passwort eingegeben - also auch nur davon sprechen.
      setFehler(
        err instanceof ApiError
          ? err.code === 'credentialsInvalid'
            ? t('profil.loeschen.passwortFalsch')
            : t(err.messageKey)
          : t('profil.loeschen.verbindung'),
      );
      setBusy(false);
    });
    // Kein finally: Bei Erfolg ist dieses Blatt weg, bevor es etwas zu setzen
    // gaebe.
  };

  return (
    <div className="doko-sheet" onClick={onClose}>
      <form
        className="doko-sheet-card hub-loeschen"
        onClick={(event) => event.stopPropagation()}
        onSubmit={loeschen}
      >
        <h2>{t('profil.loeschen.titel')}</h2>
        <p className="muted">{t('profil.loeschen.text1')}</p>
        <p className="muted">{t('profil.loeschen.text2')}</p>

        {weg === 'passwort' ? (
          <label>
            {tf('profil.loeschen.passwortVon', { name })}
            <input
              type="password"
              value={passwort}
              onChange={(event) => setPasswort(event.target.value)}
              autoFocus
              required
            />
          </label>
        ) : weg === 'code' ? (
          <>
            <p className="muted">{t('profil.loeschen.ohnePasswort')}</p>
            <button type="button" className="hub-knopf hub-knopf--a" onClick={codeAnfordern} disabled={busy}>
              {codeHinweis ? t('profil.loeschen.neuerCode') : t('profil.loeschen.code')}
            </button>
            {codeHinweis && <p className="muted" role="status">{codeHinweis}</p>}
            <label>
              {t('profil.loeschen.codeFeld')}
              <input
                value={passwort}
                onChange={(event) => setPasswort(event.target.value)}
                autoComplete="one-time-code"
                autoCapitalize="characters"
                required
              />
            </label>
          </>
        ) : (
          <label>
            {t('profil.loeschen.wort')}
            <input
              value={passwort}
              onChange={(event) => setPasswort(event.target.value)}
              autoFocus
              autoCapitalize="characters"
              required
            />
          </label>
        )}

        {fehler && <p className="error">{fehler}</p>}

        <div className="hub-knopfreihe hub-knopfreihe--a">
          <button type="button" className="hub-knopf hub-knopf--a" onClick={onClose}>
            {t('profil.loeschen.behalten')}
          </button>
          <button
            type="submit"
            className="hub-knopf hub-knopf--a-raus"
            disabled={busy || passwort.length === 0}
          >
            {busy ? t('profil.loeschen.laeuft') : t('profil.loeschen.endgueltig')}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Euro-Preis aus ganzen Cent. Nie Gleitkomma, nie gerundet. */
function euro(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')} €`;
}

/**
 * BroJetons im Shop: ein gemalter Stapel statt eines Bildes, ein / zwei /
 * drei Jetons je nach Paketgroesse — wie die Muenzgrafik daneben ein Bild ist.
 */
function BroJetonStapel({ betrag }: { betrag: number }): React.JSX.Element {
  const hoehe = betrag >= 5_000 ? 3 : betrag >= 1_500 ? 2 : 1;
  return (
    <span className={`hub-angebot-art poker-jeton-stapel is-${hoehe}`} aria-hidden="true">
      {Array.from({ length: hoehe }, (_, i) => (
        <span key={i} className="poker-jeton-zeichen" />
      ))}
    </span>
  );
}

/**
 * Ein Paket im Regal.
 *
 * Zwei Sorten in einer Kachel, weil sie sich nur im Preisschild und im Tipp
 * unterscheiden:
 *
 *  - **Gegen Edelsteine und wirklich kaufbar** (die Muenzpakete): Der Tipp
 *    fuehrt in die Rueckfrage, nicht in die Abbuchung.
 *  - **Bald** (Edelsteinpakete und VIP gegen Geld, Season Pass gegen
 *    Edelsteine): Preis und Inhalt stehen dran, gekauft wird nichts. Das
 *    Antippen sagt das ehrlich, statt in einen toten Knopf zu laufen
 *    (DESIGN.md).
 */
function PaketKachel({
  paket,
  laeuft,
  onBald,
  onKaufen,
}: {
  paket: Paket;
  /** Ein Kauf laeuft — dann nimmt keine Kachel einen zweiten Tipp an. */
  laeuft: boolean;
  onBald: (name: string) => void;
  onKaufen: (paket: Paket) => void;
}): React.JSX.Element {
  return (
    <button
      className="hub-angebot shop-paket"
      disabled={laeuft}
      onClick={() => (paket.kaufbar ? onKaufen(paket) : onBald(t(paket.nameKey)))}
    >
      {paket.gibt ? (
        paket.gibt.waehrung === 'coins' ? (
          <img className="hub-angebot-art" src="/hub/muenze.png" alt="" draggable={false} />
        ) : paket.gibt.waehrung === 'broJetons' ? (
          <BroJetonStapel betrag={paket.gibt.betrag} />
        ) : (
          <EdelsteinIcon className="hub-angebot-art shop-paket-stein" />
        )
      ) : (
        <img
          className="hub-angebot-art"
          src={paket.id === 'vip-pass' ? '/hub/shop-vip.webp' : '/hub/season-pass.png'}
          alt=""
          draggable={false}
        />
      )}
      <strong>{t(paket.nameKey)}</strong>
      {paket.gibt && (
        <span className="shop-paket-inhalt">
          {paket.gibt.betrag} {t(`waehrung.${paket.gibt.waehrung}`)}
        </span>
      )}
      <span className="hub-preis">{preisSchild(paket)}</span>
      {paket.bonus !== null && <span className="shop-bonus">+{paket.bonus} %</span>}
      {!paket.kaufbar && <span className="front-bald-tag">{t('laden.bald')}</span>}
    </button>
  );
}

/**
 * Das Preisschild eines Pakets: Euro oder Edelsteine, nie beides.
 *
 * Beides waere ein Wechselkurs an der Kachel, und den fuehrt der Server. Faellt
 * ein Paket ohne jeden Preis herein, steht ein Strich da statt „0 €" — eine
 * Null waere ein Versprechen.
 */
function preisSchild(paket: Paket): React.JSX.Element | string {
  if (paket.cents !== null) return euro(paket.cents);
  if (paket.coins !== null) {
    return (
      <>
        {paket.coins}
        <img className="shop-preis-muenze" src="/hub/muenze.png" alt="" />
      </>
    );
  }
  if (paket.gems === null) return '-';
  return (
    <>
      {paket.gems}
      <EdelsteinIcon className="shop-preis-stein" />
    </>
  );
}

/**
 * Eine Truhe im Regal.
 *
 * **Die Spanne steht dran, nicht der Erwartungswert.** Wer 60 Edelsteine
 * ausgibt, soll vorher wissen, dass 650 herauskommen koennen und 1.150 auch —
 * eine mittlere Zahl waere die einzige, die nie herauskommt.
 */
function TruheKachel({
  truhe,
  laeuft,
  onKaufen,
}: {
  truhe: Kauftruhe;
  laeuft: boolean;
  onKaufen: (truhe: Kauftruhe) => void;
}): React.JSX.Element {
  return (
    <button className="hub-angebot shop-truhe" disabled={laeuft} onClick={() => onKaufen(truhe)}>
      {/* Dieselbe Truhe wie in „Heute" und am Trophäenweg — das gemalte Bild
          aus `truhenBild()`. Eine zweite waere eine, die sich ab der ersten
          Bildlieferung unterscheidet. */}
      <img className="hub-angebot-art" src={truhenBild(truhe.grad)} alt="" draggable={false} />
      <strong>{t(truhe.nameKey)}</strong>
      {/* Ohne Tausenderpunkt, wie die Truhenzeile im Aufgaben-Vollbild: zwei
          Schreibweisen fuer dieselbe Zahl waeren zwei Zahlen. */}
      <span className="shop-paket-inhalt">
        {tf('laden.truhe.spanne', { von: truhe.von, bis: truhe.bis })}
      </span>
      <span className="hub-preis">
        {truhe.gems}
        <EdelsteinIcon className="shop-preis-stein" />
      </span>
    </button>
  );
}

/** Was gekauft werden soll — Paket oder Truhe, beides gegen Edelsteine. */
type Kaufwunsch =
  | { art: 'paket'; paket: Paket }
  | { art: 'truhe'; truhe: Kauftruhe }
  /** Szenerie, Rueckseite, Zuruf oder Wappen — mit Wahl der Waehrung. */
  | { art: 'ware'; ware: RegalWare; name: string; bild: string | null };

/**
 * Rueckfrage vor dem Abbuchen.
 *
 * Ein Tipp auf die Kachel oeffnet diese Frage, erst ein Tipp hier kauft. Die
 * Begruendung steht im Kleiderschrank: Ein Fehlgriff darf nichts kosten — und
 * hier ist die Waehrung die, die am Ende Geld kostet.
 */
function KaufFrage({
  frage,
  laeuft,
  onAbbrechen,
  onPaket,
  onTruhe,
  onWare,
}: {
  frage: Kaufwunsch;
  laeuft: boolean;
  onAbbrechen: () => void;
  onPaket: (paket: Paket) => void;
  onTruhe: (truhe: Kauftruhe) => void;
  onWare: (ware: RegalWare, waehrung: Waehrung) => void;
}): React.JSX.Element {
  const gems =
    frage.art === 'truhe'
      ? frage.truhe.gems
      : frage.art === 'ware'
        ? frage.ware.preis.gems
        : (frage.paket.gems ?? 0);
  const muenzen = frage.art === 'paket' ? frage.paket.coins : null;

  const titel =
    frage.art === 'ware' ? frage.name : frage.art === 'truhe' ? t(frage.truhe.nameKey) : t(frage.paket.nameKey);
  // Das Paketbild zeigt, was man bekommt: Münzen, BroJetons oder Edelsteine.
  const paketBild =
    frage.art === 'paket'
      ? frage.paket.gibt?.waehrung === 'broJetons'
        ? '/hub/symbol-brojeton.webp'
        : frage.paket.gibt?.waehrung === 'gems'
          ? '/hub/symbol-edelstein.webp'
          : '/hub/symbol-muenze.webp'
      : null;
  const bild = frage.art === 'ware' ? frage.bild : frage.art === 'truhe' ? truhenBild(frage.truhe.grad) : paketBild;
  return (
    <HbBlatt titel={titel} label={t('laden.kauf.label')} onClose={onAbbrechen} klasse="is-klein">
      <div className="hb-mitte">
        {/* Ware ohne Grafik (Klang, Musik) zeigt hier nichts statt eines
            kaputten Bildes — der Name im Kopf trägt die Rückfrage. */}
        {bild && <img className={`hb-kauf-bild${frage.art === 'ware' ? ' is-ware' : ''}`} src={bild} alt="" draggable={false} />}
        {frage.art === 'truhe' && (
          <p className="hb-text">
            {tf('laden.kauf.truhe', { von: frage.truhe.von, bis: frage.truhe.bis })}
          </p>
        )}
        {frage.art === 'paket' && (
          <p className="hb-text">
            {frage.paket.gibt
              ? `${frage.paket.gibt.betrag} ${t(`waehrung.${frage.paket.gibt.waehrung}`)}`
              : t('laden.kauf.ohneGuthaben')}
          </p>
        )}
        {/* Erst hören, dann entscheiden — der Knopf steht vor der Frage. */}
        {frage.art === 'ware' && <Vorhoeren neu ware={frage.ware} />}
      </div>
      {frage.art === 'ware' ? (
        <>
          {/* Zwei Wege wie im Kleiderschrank. Gold ist der eine Hauptknopf
              (DESIGN.md) — also die Münzen: Sie kosten kein echtes Geld,
              ein versehentliches Ja tut dort am wenigsten weh. */}
          <p className="hb-klein hb-ohne-rand hb-mitte-text">{t('laden.kauf.womit')}</p>
          <div className="hb-knopfreihe">
            <button
              type="button"
              className="hb-kn is-gold is-haupt"
              disabled={laeuft}
              onClick={() => onWare(frage.ware, 'coins')}
              aria-label={tf('laden.kauf.muenzenZahlen', { n: frage.ware.preis.coins })}
            >
              <img className="hb-kn-bild" src="/hub/symbol-muenze.webp" alt="" />
              {zahl(frage.ware.preis.coins)}
            </button>
            <button
              type="button"
              className="hb-kn is-zweit is-haupt"
              disabled={laeuft}
              onClick={() => onWare(frage.ware, 'gems')}
              aria-label={tf('laden.kauf.edelsteineZahlen', { n: frage.ware.preis.gems })}
            >
              <img className="hb-kn-bild" src="/hub/symbol-edelstein.webp" alt="" />
              {zahl(frage.ware.preis.gems)}
            </button>
          </div>
          <button type="button" className="hb-leise-knopf" onClick={onAbbrechen}>
            {t('laden.spaeter')}
          </button>
        </>
      ) : (
        <>
          <p className="hb-kauf-preis">
            {muenzen !== null ? (
              <>
                <img src="/hub/symbol-muenze.webp" alt="" />
                {muenzen} {muenzen === 1 ? t('waehrung.coins.eins') : t('waehrung.coins')}
              </>
            ) : (
              <>
                <img src="/hub/symbol-edelstein.webp" alt="" />
                {gems} {gems === 1 ? t('waehrung.gems.eins') : t('waehrung.gems')}
              </>
            )}
          </p>
          <div className="hb-knopfreihe">
            <button type="button" className="hb-kn is-zweit is-haupt" onClick={onAbbrechen}>
              {t('laden.spaeter')}
            </button>
            <button
              type="button"
              className="hb-kn is-gold is-haupt"
              disabled={laeuft}
              onClick={() => (frage.art === 'truhe' ? onTruhe(frage.truhe) : onPaket(frage.paket))}
            >
              {laeuft ? t('laden.kauft') : frage.art === 'truhe' ? t('laden.oeffnen') : t('laden.kaufen')}
            </button>
          </div>
        </>
      )}
    </HbBlatt>
  );
}

/**
 * Shop.
 *
 * Zwei Sorten Regal, streng getrennt und in dieser Reihenfolge:
 *
 *  1. **Was Edelsteine kostet und wirklich laeuft:** Muenzpakete und Truhen.
 *  2. **Was hier gekauft und anderswo angelegt wird:** Zurufe, Rueckseiten,
 *     Wappen. Der Shop ist der Ort, an dem etwas dazukommt, nicht der, an dem
 *     man sich einrichtet.
 *  3. **Was noch nicht geht:** Edelsteinpakete und VIP gegen Geld, Season Pass
 *     gegen Edelsteine. Mit Preis und Inhalt, aber ohne Kauf.
 *
 * Ein Shop, dessen erste Reihe „Bald" sagt, ist kein Shop — deshalb steht das
 * Ungebaute zuletzt.
 *
 * **Der Pinguin steht hier nicht.** Er und sein Kleiderschrank gehoeren ins
 * Profil, wo man sich um sich selbst kuemmert; im Shop waeren sie ein zweiter
 * Weg zu derselben Tuer. Blaetter und Szenerien stehen aus demselben Grund
 * nur im Themen-Tab: Dort sieht man sie in Tischgroesse, und dort wird auch
 * gekauft.
 */
function Shop({
  coins,
  gems,
  onBald,
  onGuthaben,
}: {
  /**
   * Der Guthabenstand — nur als Ausloeser zum Neuladen, nicht zur Anzeige.
   * Bewusst die zwei Zahlen statt des ganzen Kontos: Der Shop liest sonst
   * nichts davon, und ein `me` im Prop-Typ verspraeche mehr als er braucht.
   */
  coins: number;
  gems: number;
  onBald: (name: string) => void;
  onGuthaben: () => void;
}): React.JSX.Element {
  const [shop, setShop] = useState<ShopDaten | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  /**
   * Was bestaetigt werden soll.
   *
   * Ein Tipp darf nichts abbuchen — dieselbe Regel wie im Kleiderschrank, und
   * hier waere ein Fehlgriff teurer: 250 Edelsteine sind das groesste Angebot
   * im Regal, und Edelsteine kosten am Ende Geld.
   */
  const [frage, setFrage] = useState<Kaufwunsch | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  /**
   * Was in der gekauften Truhe war.
   *
   * Das Ergebnis MUSS gezeigt werden: Eine Truhe, die man kauft und deren Wurf
   * nur im Muenzstand auftaucht, ist eine Zahl, die sich unerklaert aendert.
   */
  const [fund, setFund] = useState<Kauffund | null>(null);

  useEffect(() => {
    void api
      .shop()
      .then(setShop)
      .catch(() => setFehler(t('laden.ladeFehler')));
  }, [
    // Nach einem Kauf muss das Regal neu geladen werden, sonst steht dort
    // weiter ein Preis auf etwas, das schon gehoert.
    coins,
    gems,
  ]);

  const meldung = (err: unknown): void => {
    setFehler(err instanceof ApiError ? t(err.messageKey) : t('laden.kaufFehler'));
  };

  const kaufePaket = (paket: Paket): void => {
    if (laeuft) return;
    setLaeuft(true);
    setFehler(null);
    void api
      .buyPack(paket.id)
      .then(() => {
        setFrage(null);
        // Neu laden statt von Hand nachziehen: Der Server ist die Wahrheit, und
        // er weiss auch, was der Kauf sonst noch bewegt hat.
        onGuthaben();
      })
      .catch(meldung)
      .finally(() => setLaeuft(false));
  };

  const kaufeTruhe = (truhe: Kauftruhe): void => {
    if (laeuft) return;
    setLaeuft(true);
    setFehler(null);
    void api
      .buyChest(truhe.id)
      .then((ergebnis) => {
        setFrage(null);
        setFund(ergebnis);
        onGuthaben();
      })
      .catch(meldung)
      .finally(() => setLaeuft(false));
  };


  /** Ware einer Sorte, kostenlose zuletzt — Neues gehoert nach vorn. */
  const ware = (art: RegalWare['art']): RegalWare[] =>
    (shop?.tischware ?? [])
      .filter((w) => w.art === art)
      .sort((a, b) => Number(a.besessen) - Number(b.besessen));

  const [kauft, setKauft] = useState<string | null>(null);

  /**
   * Kaufen mit gewaehlter Waehrung.
   *
   * Ein Tipp auf die Kachel oeffnet nur die Rueckfrage; erst dort wird
   * abgebucht. Dieselbe Regel wie bei Paketen und Truhen — ein Fehlgriff
   * darf nichts kosten.
   */
  const kaufeWare = (w: RegalWare, waehrung: Waehrung): void => {
    if (kauft) return;
    setKauft(w.id);
    setFehler(null);
    void api
      .buyItem(w.id, waehrung)
      .then(() => {
        spiele('kauf');
        setFrage(null);
        onGuthaben();
      })
      .catch((e: unknown) => {
        const code = (e as { code?: string })?.code;
        setFrage(null);
        setFehler(
          code === 'coinsInsufficient'
            ? t('laden.fehltMuenzen')
            : code === 'gemsInsufficient'
              ? t('laden.fehltEdelsteine')
              : t('laden.kaufNichtGeklappt'),
        );
      })
      .finally(() => setKauft(null));
  };

  return (
    <ShopRahmen coins={coins} gems={gems}>
      {/* Oben ein Tisch, den man noch nicht hat — jeden Tag ein anderer.
          Gekauft wird über dieselbe Rückfrage wie jede Ware. */}
      {(() => {
          const angebote = ware('szene').filter((w) => !w.besessen && w.preis.coins > 0);
          if (angebote.length === 0) return null;
          const tag = Math.floor(Date.now() / 86_400_000);
          const w = angebote[tag % angebote.length]!;
          const name = SZENEN.find((sz) => sz.id === w.wert)?.name ?? w.wert;
          return (
            <button
              type="button"
              className="hb-held hb-empfohlen"
              style={{ backgroundImage: `url(${szeneBild(w.wert)})` }}
              disabled={kauft !== null}
              onClick={() => setFrage({ art: 'ware', ware: w, name, bild: szeneBild(w.wert) })}
            >
              <span className="hb-held-unten hb-held-zeile">
                <span>
                  <span className="hb-label">{t('laden.empfohlen')}</span>
                  <strong className="hb-held-titel">{name}</strong>
                  <span>{t('laden.fuerAlleKartenspiele')}</span>
                </span>
                <span className="hb-kn is-gold">
                  <img src="/hub/symbol-muenze.webp" alt="" />
                  {zahl(w.preis.coins)}
                </span>
              </span>
            </button>
          );
        })()}

      {fehler && <p className="error">{fehler}</p>}

      {/* Der eigene Pinguin steht im Shop, weil hier seine Sachen liegen. Ein
          Tipp fuehrt in den Kleiderschrank, wo gekauft und angezogen wird. */}
      <Tafel titel={t('laden.muenzen.titel')} zusatz={shop ? tf('laden.muenzen.kurs', { kurs: shop.kurs }) : '…'}>
        <div className="hub-reihe hub-reihe--drei">
          {(shop?.muenzpakete ?? []).map((paket) => (
            <PaketKachel
              key={paket.id}
              paket={paket}
              laeuft={laeuft}
              onBald={onBald}
              onKaufen={(p) => setFrage({ art: 'paket', paket: p })}
            />
          ))}
        </div>
        <p className="shop-hinweis muted">{t('laden.muenzen.hinweis')}</p>
      </Tafel>

      <Tafel titel={t('waehrung.broJetons')} zusatz={t('laden.jetons.zusatz')}>
        <div className="hub-reihe hub-reihe--drei">
          {(shop?.jetonpakete ?? []).map((paket) => (
            <PaketKachel
              key={paket.id}
              paket={paket}
              laeuft={laeuft}
              onBald={onBald}
              onKaufen={(p) => setFrage({ art: 'paket', paket: p })}
            />
          ))}
        </div>
        <p className="shop-hinweis muted">{t('laden.jetons.hinweis')}</p>
      </Tafel>

      <Tafel titel={t('laden.truhen.titel')} zusatz={t('laden.truhen.zusatz')}>
        <div className="hub-reihe hub-reihe--drei">
          {(shop?.truhen ?? []).map((truhe) => (
            <TruheKachel
              key={truhe.id}
              truhe={truhe}
              laeuft={laeuft}
              onKaufen={(t2) => setFrage({ art: 'truhe', truhe: t2 })}
            />
          ))}
        </div>
        <p className="shop-hinweis muted">{t('laden.truhen.hinweis')}</p>
      </Tafel>

      <Tafel titel={t('laden.edelsteine.titel')} zusatz={t('laden.kommtBald')}>
        <div className="hub-reihe hub-reihe--drei">
          {(shop?.edelsteinpakete ?? []).map((paket) => (
            <PaketKachel
              key={paket.id}
              paket={paket}
              laeuft={laeuft}
              onBald={onBald}
              onKaufen={(p) => setFrage({ art: 'paket', paket: p })}
            />
          ))}
        </div>
        <p className="shop-hinweis muted">{t('laden.edelsteine.hinweis')}</p>
      </Tafel>

      {/* Kartenblätter und Tische: seit dem 26.09.2026 auch hier (Robin), nicht
          mehr nur in der Sammlung. Dort bleibt die große Vorschau; gekauft wird
          über denselben Aufruf (buyItem), also läuft nichts auseinander. */}
      <WareRegal
        titel={t('laden.blaetter.titel')}
        zusatz={tf('laden.blaetter.zusatz', { doppelkopf: t('game.doppelkopf'), skat: t('game.skat'), zauberer: t('game.wizard') })}
        waren={ware('blatt').filter((w) => w.preis.coins > 0)}
        bild={(w) => {
          const deck = deckById(w.wert);
          return cardImage(deck, { suit: 'H', rank: 'Q' }) ?? deckBack(deck);
        }}
        name={(w) => t(`deck.${w.wert}`)}
        kauft={kauft}
        onKaufen={(w, name, bild) => setFrage({ art: 'ware', ware: w, name, bild })}
      />
      <WareRegal
        titel={t('laden.tische.titel')}
        zusatz={t('laden.tische.zusatz')}
        waren={ware('szene').filter((w) => w.preis.coins > 0)}
        bild={(w) => szeneBild(w.wert)}
        name={(w) => SZENEN.find((sz) => sz.id === w.wert)?.name ?? w.wert}
        kauft={kauft}
        onKaufen={(w, name, bild) => setFrage({ art: 'ware', ware: w, name, bild })}
      />

      {/* Die Emotes des eigenen Pinguins auf der Startseite — gekauft wird auch direkt im Emote-Rad. */}
      <WareRegal
        titel={t('laden.lobbyemotes.titel')}
        zusatz={t('laden.lobbyemotes.zusatz')}
        waren={ware('lobbyemote')}
        bild={(w) => `/start/gruppe/emotes/${w.wert}.webp`}
        name={(w) => t(w.nameKey)}
        kauft={kauft}
        onKaufen={(w, name, bild) => setFrage({ art: 'ware', ware: w, name, bild })}
      />

      <WareRegal
        titel={t('laden.zurufe.titel')}
        zusatz={t('laden.zurufe.zusatz')}
        waren={ware('emote')}
        bild={(w) => emoteBild(w.wert)}
        name={(w) => emoteMit(w.wert)?.name ?? w.wert}
        kauft={kauft}
        onKaufen={(w, name, bild) => setFrage({ art: 'ware', ware: w, name, bild })}
      />

      <WareRegal
        titel={t('laden.ruecken.titel')}
        zusatz={t('laden.ruecken.zusatz')}
        waren={ware('ruecken')}
        bild={(w) => rueckenBild(w.wert) ?? '/hub/tab-blatt.webp'}
        name={(w) => RUECKEN.find((r) => r.id === w.wert)?.name ?? w.wert}
        kauft={kauft}
        onKaufen={(w, name, bild) => setFrage({ art: 'ware', ware: w, name, bild })}
      />

      <WareRegal
        titel={t('laden.wappen.titel')}
        zusatz={t('laden.wappen.zusatz')}
        waren={ware('wappen')}
        bild={(w) => `/hub/${w.wert}.webp`}
        name={(w) => tf('laden.wappen.name', { n: w.wert.replace('wappen-', '') })}
        kauft={kauft}
        onKaufen={(w, name, bild) => setFrage({ art: 'ware', ware: w, name, bild })}
      />
      {/* Klang und Musik. Beides wird hier gekauft und in den Einstellungen
          gewaehlt — dieselbe Trennung wie ueberall: Der Shop legt zu, das
          Einrichten passiert dort, wo man es benutzt. */}
      <WareRegal
        titel={t('laden.klang.titel')}
        zusatz={t('laden.klang.zusatz')}
        waren={ware('klang')}
        bild={() => null}
        glyph="note"
        name={(w) => PAKET_NAMEN[w.wert] ?? w.wert}
        kauft={kauft}
        onKaufen={(w, name, bild) => setFrage({ art: 'ware', ware: w, name, bild })}
      />

      <WareRegal
        titel={t('laden.musik.titel')}
        zusatz={t('laden.musik.zusatz')}
        waren={ware('musik')}
        bild={() => null}
        glyph="noten"
        name={(w) => MUSIK_NAMEN[w.wert] ?? w.wert}
        kauft={kauft}
        onKaufen={(w, name, bild) => setFrage({ art: 'ware', ware: w, name, bild })}
      />

      {/* Spielpakete (22.09.2026, Robins Entscheidung S3): die erste Ware mit
          Spielinhalt — Golf-Kurse und Partykiste-Themen. Gebraucht werden sie
          nur von dem, der den Tisch aufmacht; wer mitspielt, braucht nichts.
          Der Titel ist derselbe, auf den die gesperrte Kachel in der Auswahl
          verweist (SHOP_RUBRIK in inhaltspakete.ts). */}
      <WareRegal
        titel={SHOP_RUBRIK}
        zusatz={t('laden.spielpakete.zusatz')}
        waren={ware('inhaltspaket')}
        bild={() => null}
        glyph="wuerfel"
        name={(w) => t(w.nameKey)}
        kauft={kauft}
        onKaufen={(w, name, bild) => setFrage({ art: 'ware', ware: w, name, bild })}
      />

      <Tafel titel={t('laden.paesse.titel')} zusatz={t('laden.kommtBald')}>
        <div className="hub-reihe hub-reihe--drei">
          {(shop?.paesse ?? []).map((paket) => (
            <PaketKachel
              key={paket.id}
              paket={paket}
              laeuft={laeuft}
              onBald={onBald}
              onKaufen={(p) => setFrage({ art: 'paket', paket: p })}
            />
          ))}
        </div>
      </Tafel>

      {frage && (
        <KaufFrage
          frage={frage}
          laeuft={laeuft}
          onAbbrechen={() => setFrage(null)}
          onPaket={kaufePaket}
          onTruhe={kaufeTruhe}
          onWare={kaufeWare}
        />
      )}

      {/* Derselbe Fund-Moment wie im Aufgaben-Vollbild. Eine gekaufte Truhe, die
          nur den Muenzstand aendert, ist eine Zahl ohne Erklaerung. An der
          Wurzel des Hubs, sonst deckte die Oeffnung nur die Seite ab
          (siehe `ImHub`). */}
      {fund && (
        <ImHub>
          <FundBlatt fund={fund} onClose={() => setFund(null)} />
        </ImHub>
      )}
    </ShopRahmen>
  );
}

/**
 * Ein Regal mit gleichartiger Ware.
 *
 * Gekauft wird hier und angelegt woanders — das ist Absicht: Eine Rueckseite
 * waehlt man beim Blatt, ein Wappen im Clan, einen Zuruf am Tisch. Der Shop
 * ist der Ort, an dem etwas dazukommt, nicht der, an dem man sich einrichtet.
 */
function WareRegal({
  titel,
  zusatz,
  waren,
  bild,
  glyph,
  name,
  kauft,
  onKaufen,
}: {
  titel: string;
  zusatz: string;
  waren: RegalWare[];
  /**
   * Bild der Kachel — oder null, wenn es fuer diese Sorte noch keins gibt.
   *
   * Dann steht `glyph` an seiner Stelle. Der Umweg ist Absicht: Ein `<img>`
   * auf eine Datei, die es nicht gibt, ist ein weisser Kasten, und genau das
   * ist beim Clan-Krieg schon einmal fast live gegangen. Ein Zeichen ist
   * ehrlicher als ein kaputtes Bild und laesst sich austauschen, sobald die
   * Grafik da ist.
   */
  bild: (w: RegalWare) => string | null;
  /**
   * Welches Ersatzzeichen: 'note' (Klangpaket) oder 'noten' (Musik).
   *
   * Bis zum 27. August standen hier die Schriftzeichen selbst. Sie sassen
   * gemessen 2,3 px zu tief in ihrem 30 px hohen Feld — eine Schrift
   * zentriert nach Vorschubbreite, nicht nach Tinte (siehe src/zeichen.tsx).
   * Jetzt ist es ein Name und dahinter eine Zeichnung, die mittig sitzt.
   */
  glyph?: 'note' | 'noten' | 'wuerfel';
  name: (w: RegalWare) => string;
  /** Kennung, die gerade gekauft wird — der Knopf sperrt sich so lange. */
  kauft: string | null;
  /** Oeffnet die Rueckfrage. Gekauft wird erst dort. */
  onKaufen: (w: RegalWare, name: string, bild: string | null) => void;
}): React.JSX.Element | null {
  // Ist alles kostenlos und gehoert ohnehin allen, waere das Regal ein
  // leeres Schaufenster. Dann lieber gar keins.
  if (waren.every((w) => w.preis.coins === 0 && w.preis.gems === 0)) return null;

  const offen = waren.filter((w) => !w.besessen).length;
  return (
    <Tafel titel={titel} zusatz={offen > 0 ? tf('laden.regal.noch', { n: offen }) : zusatz}>
      <div className="shop-ware">
        {waren.map((w) => (
          <button
            key={w.id}
            className={`shop-ware-stueck is-${w.seltenheit}${w.besessen ? ' is-mein' : ''}`}
            disabled={w.besessen || kauft !== null}
            onClick={() => onKaufen(w, name(w), bild(w))}
            title={name(w)}
          >
            {bild(w) ? (
              <img src={bild(w) ?? undefined} alt="" draggable={false} />
            ) : (
              <span className="shop-ware-glyph" aria-hidden="true">
                {glyph === 'note' || glyph === 'noten' ? (
                  <Note doppelt={glyph === 'noten'} />
                ) : glyph === 'wuerfel' ? (
                  <Wuerfel />
                ) : (
                  '?'
                )}
              </span>
            )}
            <span className="shop-ware-name">{name(w)}</span>
            {w.besessen ? (
              <span className="shop-ware-hab">✓</span>
            ) : (
              <span className="shop-ware-preis">
                <img src="/hub/muenze.png" alt="" aria-hidden="true" />
                {w.preis.coins}
              </span>
            )}
          </button>
        ))}
      </div>
    </Tafel>
  );
}

/**
 * Name eines Knopfes, an dem ein Bereitschaftspunkt haengen kann.
 *
 * Der Vorlesetext gehoert in den Namen des KNOPFES, nicht an den Punkt: Ein
 * aria-label am Punkt zaehlt nicht mit, sobald der Knopf selbst eins traegt
 * (so war die Truhe bis zum 23.09.2026 stumm), und ohne eins klebt der Name
 * aus dem Inhalt ohne Trennung zusammen (der Reiter hiess
 * "ProfilGeschenk liegt bereit"). Das Komma ist die Pause beim Vorlesen.
 */
function mitPunkt(name: string, punkt: string | null): string {
  return punkt === null ? name : `${name}, ${punkt}`;
}

/**
 * Anhören, bevor man kauft.
 *
 * Nur fuer Klang und Musik — bei einer Szenerie taete ein Knopf nichts. Bei
 * Musik laeuft das Stueck an und der Knopf wird zum Stopp; bei einem
 * Klangpaket ist es ein einzelner Kartenklick aus genau diesem Paket, und
 * dafuer braucht es keinen Stoppknopf.
 *
 * Der Aufraeumer haengt am Element: Wer die Rueckfrage schliesst, waehrend
 * die Probe laeuft, soll nicht mit der Musik im Ruecken weitergehen.
 */
function Vorhoeren({ ware, neu = false }: { ware: RegalWare; neu?: boolean }): React.JSX.Element | null {
  const laeuftProbe = useSyncExternalStore(abonniere, laufendeProbe, laufendeProbe);
  useEffect(() => () => probeMusik(null), []);

  if (ware.art !== 'klang' && ware.art !== 'musik') return null;
  const istMusik = ware.art === 'musik';
  const an = istMusik && laeuftProbe === ware.wert;

  return (
    <button
      type="button"
      className={neu ? 'hb-kn is-zweit' : 'hub-knopf hub-knopf--a ks-kauf-hoeren'}
      onClick={() => (istMusik ? probeMusik(ware.wert) : probePaket(ware.wert))}
    >
      {an ? t('laden.stopp') : t('laden.anhoeren')}
    </button>
  );
}

/**
 * Rangliste im Blatt, mit Spielwahl obenauf.
 *
 * „Gesamt" summiert die Trophäen über alle Spiele (der Kopf der Gesamtliste
 * aus dem Plan), die einzelnen Reiter zeigen je Spiel. Die Reiter kommen aus
 * den spielbaren Spielen, nicht aus fester Verdrahtung — ein drittes Spiel
 * steht damit von selbst hier. Bei nur einem Spiel bleiben die Reiter weg.
 */
type RangWahl = 'gesamt' | string;

function RanglisteBlatt({
  meId,
  onClose,
  onShowProfile,
  neu = false,
}: {
  meId: string;
  onClose: () => void;
  onShowProfile: (accountId: string) => void;
  /** Neues Hub: Blatt von unten mit Chips statt Reitern, dieselben Abrufe. */
  neu?: boolean;
}): React.JSX.Element {
  const [spiele, setSpiele] = useState<GameSummary[]>([]);
  const [wahl, setWahl] = useState<RangWahl>('gesamt');
  const [rows, setRows] = useState<RankingEntry[]>([]);
  const [laedt, setLaedt] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Spielbare Spiele einmal holen — sie bestimmen die Reiter.
  useEffect(() => {
    void api
      .games()
      .then((liste) => setSpiele(liste.filter((g) => g.availability === 'playable')))
      .catch(() => setSpiele([]));
  }, []);

  // Liste je Auswahl neu holen. Der Wächter verwirft eine überholte Antwort,
  // falls schnell umgeschaltet wird.
  useEffect(() => {
    let aktuell = true;
    setLaedt(true);
    setError(null);
    const holen = wahl === 'gesamt' ? api.overallRanking() : api.ranking(wahl);
    void holen
      .then((liste) => {
        if (!aktuell) return;
        setRows(liste);
        setLaedt(false);
      })
      .catch((err: unknown) => {
        if (!aktuell) return;
        setError(err instanceof ApiError ? t(err.messageKey) : t('rangliste.verbindung'));
        setRows([]);
        setLaedt(false);
      });
    return () => {
      aktuell = false;
    };
  }, [wahl]);

  const titel = wahl === 'gesamt' ? t('rangliste.gesamt') : t(`game.${wahl}`);

  if (neu) {
    return (
      <HbBlatt titel={t('rangliste.titel')} label={tf('rangliste.label', { titel })} onClose={onClose}>
        {spiele.length > 1 && (
          <div className="hb-chips hb-chips--blatt" role="tablist" aria-label={t('rangliste.wertungWaehlen')}>
            {[{ id: 'gesamt', name: t('rangliste.gesamt') }, ...spiele.map((g) => ({ id: g.id, name: t(g.nameKey) }))].map((r) => (
              <button
                type="button"
                key={r.id}
                role="tab"
                aria-selected={wahl === r.id}
                className={`hb-chip${wahl === r.id ? ' is-an' : ''}`}
                onClick={() => setWahl(r.id)}
              >
                {r.name}
              </button>
            ))}
          </div>
        )}
        {error && <p className="hb-fehler">{error}</p>}
        {!error && laedt && <p className="hb-laden">{t('rangliste.laedt')}</p>}
        {!error && !laedt && rows.length === 0 && <p className="hb-klein hb-ohne-rand">{t('rangliste.leer')}</p>}
        {!laedt && rows.length > 0 && (
          <ol className="hb-liste hb-rangliste">
            {rows.map((row) => (
              <li key={row.accountId} className={`hb-rl${row.accountId === meId ? ' is-du' : ''}`}>
                <span className="hb-rl-rang">{row.rank}</span>
                <button
                  type="button"
                  className="hb-rl-name"
                  onClick={() => {
                    onClose();
                    onShowProfile(row.accountId);
                  }}
                >
                  {row.accountId === meId ? tf('rangliste.du', { name: row.displayName }) : row.displayName}
                </button>
                <span className="hb-pk">
                  <img src="/hub/symbol-pokal.webp" alt="" />
                  {zahl(row.trophies)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </HbBlatt>
    );
  }

  return (
    <div className="doko-sheet" onClick={onClose} role="presentation">
      <div
        className="doko-sheet-card front-ranking"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={tf('rangliste.label', { titel })}
      >
        <header className="front-ranking-head">
          <strong>{tf('rangliste.kopf', { titel })}</strong>
          <button className="doko-icon" onClick={onClose} aria-label={t('rangliste.schliessen')}>
            <Kreuz />
          </button>
        </header>

        {spiele.length > 1 && (
          <div className="front-ranking-tabs" role="tablist" aria-label={t('rangliste.wertungWaehlen')}>
            <button
              role="tab"
              aria-selected={wahl === 'gesamt'}
              className={`front-ranking-tab${wahl === 'gesamt' ? ' is-active' : ''}`}
              onClick={() => setWahl('gesamt')}
            >
              {t('rangliste.gesamt')}
            </button>
            {spiele.map((g) => (
              <button
                key={g.id}
                role="tab"
                aria-selected={wahl === g.id}
                className={`front-ranking-tab${wahl === g.id ? ' is-active' : ''}`}
                onClick={() => setWahl(g.id)}
              >
                {t(g.nameKey)}
              </button>
            ))}
          </div>
        )}

        {error && <p className="error">{error}</p>}
        {!error && laedt && <Ladekreis />}
        {!error && !laedt && rows.length === 0 && (
          <p className="muted">{t('rangliste.leer')}</p>
        )}
        {!laedt && rows.length > 0 && (
          <ol className="front-ranking-list">
            {rows.map((row) => (
              <li key={row.accountId} className={row.accountId === meId ? 'is-du' : undefined}>
                <span className="front-ranking-rang">{row.rank}</span>
                <button
                  className="front-ranking-name"
                  onClick={() => {
                    onClose();
                    onShowProfile(row.accountId);
                  }}
                >
                  {row.accountId === meId ? tf('rangliste.du', { name: row.displayName }) : row.displayName}
                </button>
                <span className="front-ranking-cups">
                  <img src="/hub/pokal.png" alt="" aria-hidden="true" />
                  {row.trophies}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

/**
 * Freundesliste im Profil-Tab.
 *
 * Anfragen stehen zuoberst, weil sie eine Antwort verlangen. Die Suche
 * arbeitet erst ab zwei Zeichen und auf Knopfdruck - niemand soll beim
 * Tippen live durchsucht werden.
 */
function Freunde({
  onShowProfile,
  neu = false,
}: {
  onShowProfile: (accountId: string) => void;
  /** Neues Hub: Abschnitt mit Liste statt Holztafel, dieselben Aufrufe. */
  neu?: boolean;
}): React.JSX.Element {
  const [lists, setLists] = useState<FriendLists | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlayerRef[] | null>(null);
  /*
    Bis zum 22.10.2026 schluckte die Liste jeden Fehler: Ging `/friends`
    schief, stand für immer „Wird geladen…", und ein Tipp auf Annehmen,
    Suchen oder Anfragen tat ohne Netz einfach nichts. Jetzt steht da, was
    nicht ging (CLAUDE.md: „Am Tisch nichts stumm verwerfen").
  */
  const [fehler, setFehler] = useState<string | null>(null);
  const fang = (err: unknown): void =>
    setFehler(err instanceof ApiError ? t(err.messageKey) : t('freunde.fehler'));

  const reload = (): void => {
    void api
      .friends()
      .then((l) => {
        setLists(l);
        setFehler(null);
      })
      .catch(fang);
  };
  useEffect(reload, []);

  const search = (event: React.FormEvent): void => {
    event.preventDefault();
    if (query.trim().length < 2) return;
    setFehler(null);
    void api.searchPlayers(query).then(setResults).catch(fang);
  };

  const anzahl = lists ? lists.friends.length : 0;

  const anfragen = (player: PlayerRef): void =>
    void api
      .requestFriend(player.id)
      .then(() => {
        setResults((alt) => (alt ?? []).filter((entry) => entry.id !== player.id));
        reload();
      })
      .catch(fang);

  if (neu) {
    /* Die ganze Zeile ist der Weg zum Profil, nicht nur der Name: Vorher
       traf ein Tipp auf den Pfeil oder die freie Fläche daneben nichts. */
    const zeile = (player: PlayerRef, rechts?: React.ReactNode): React.JSX.Element =>
      rechts === undefined ? (
        <button type="button" className="hb-mg hb-mg-ganz" key={player.id} onClick={() => onShowProfile(player.id)}>
          <span className="hb-mg-name">
            <strong>{player.displayName}</strong>
          </span>
          <span className="hb-pf" aria-hidden="true">›</span>
        </button>
      ) : (
        <div className="hb-mg" key={player.id}>
          <button type="button" className="hb-mg-name hb-mg-knopf" onClick={() => onShowProfile(player.id)}>
            <strong>{player.displayName}</strong>
          </button>
          {rechts}
        </div>
      );
    return (
      <section className="hb-blk">
        <h2 className="hb-ab">
          {t('freunde.titel')}
          <span className="hb-ab-zusatz">{lists ? anzahl : '…'}</span>
        </h2>
        {/* Anfragen zuoberst: sie verlangen eine Antwort. */}
        {(lists === null || lists.incoming.length > 0 || lists.friends.length > 0) && (
          <div className="hb-liste">
            {lists === null && (
              <p className="hb-klein hb-liste-leer">{fehler ? t('freunde.ladeFehler') : t('freunde.laedt')}</p>
            )}
            {lists?.incoming.map((player) =>
              zeile(
                player,
                <span className="hb-mg-knoepfe">
                  <button type="button" className="hb-kn is-gold is-klein" onClick={() => void api.acceptFriend(player.id).then(reload).catch(fang)}>
                    {t('freunde.annehmen')}
                  </button>
                  <button type="button" className="hb-kn is-zweit is-klein" onClick={() => void api.removeFriend(player.id).then(reload).catch(fang)}>
                    {t('freunde.nein')}
                  </button>
                </span>,
              ),
            )}
            {lists?.friends.map((player) => zeile(player))}
          </div>
        )}
        {fehler && (
          <span className="hb-fehler">
            {fehler}{' '}
            {lists === null && (
              <button type="button" className="hb-link" onClick={reload}>
                {t('freunde.nochmal')}
              </button>
            )}
          </span>
        )}
        {lists !== null && lists.friends.length === 0 && lists.incoming.length === 0 && (
          <p className="hb-klein hb-ohne-rand">{t('freunde.leer')}</p>
        )}
        {lists !== null && lists.outgoing.length > 0 && (
          <p className="hb-klein hb-ohne-rand">
            {tf('freunde.angefragt', { namen: lists.outgoing.map((player) => player.displayName).join(', ') })}
          </p>
        )}
        <form className="hb-suchzeile" onSubmit={search}>
          <input
            className="hb-feld"
            placeholder={t('freunde.suchenFeld')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={t('freunde.suchenLabel')}
          />
          <button className="hb-kn is-zweit" type="submit" disabled={query.trim().length < 2}>
            {t('freunde.suchen')}
          </button>
        </form>
        {results !== null && results.length === 0 && (
          <p className="hb-klein hb-ohne-rand">{t('freunde.nichtGefunden')}</p>
        )}
        {results !== null && results.length > 0 && (
          <div className="hb-liste">
            {results.map((player) =>
              zeile(
                player,
                <button type="button" className="hb-kn is-zweit is-klein" onClick={() => anfragen(player)}>
                  {t('freunde.anfragen')}
                </button>,
              ),
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    /*
      Kein `weit`.

      `weit` heisst "fuell den Rest der Hoehe und roll innen" und stimmt nur,
      solange die Tafel den Bildschirm allein hat — so stand sie frueher im
      eigenen Freunde-Tab. Im Profil ist sie eine von sechs Tafeln in einer
      Spalte, die selbst schon rollt: Dort bedeutet `flex: 1 1 auto` mit
      `min-height: 0` das Gegenteil, naemlich "darfst auf null schrumpfen".
      Genau das tat sie — 36 px hoch, gerade die beiden Rahmenhaelften, Liste
      und Suchfeld unsichtbar, und weil der Tafelrahmen ueberstehen darf
      (`overflow: visible`), schob sich die Konto-Tafel sichtbar darueber.
    */
    <Tafel titel={t('freunde.titel')} zusatz={lists ? `${anzahl}` : '…'}>
      {/* Anfragen zuoberst: sie verlangen eine Antwort. */}
      {lists?.incoming.map((player) => (
        <div className="hub-freund is-anfrage" key={player.id}>
          <button className="hub-freund-name" onClick={() => onShowProfile(player.id)}>
            {player.displayName}
          </button>
          <button
            className="hub-mini hub-mini--ja"
            onClick={() => void api.acceptFriend(player.id).then(reload)}
          >
            {t('freunde.annehmen')}
          </button>
          <button
            className="hub-mini"
            onClick={() => void api.removeFriend(player.id).then(reload)}
          >
            {t('freunde.nein')}
          </button>
        </div>
      ))}

      {lists === null && <Ladekreis />}
      {lists !== null && lists.friends.length === 0 && lists.incoming.length === 0 && (
        <p className="muted">{t('freunde.leer')}</p>
      )}

      {lists?.friends.map((player) => (
        <div className="hub-freund" key={player.id}>
          <button className="hub-freund-name" onClick={() => onShowProfile(player.id)}>
            {player.displayName}
          </button>
        </div>
      ))}

      {lists !== null && lists.outgoing.length > 0 && (
        <p className="muted">
          {tf('freunde.angefragt', { namen: lists.outgoing.map((player) => player.displayName).join(', ') })}
        </p>
      )}

      <form className="hub-suche" onSubmit={search}>
        <input
          placeholder={t('freunde.suchenFeld')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={t('freunde.suchenLabel')}
        />
        <button className="hub-mini" type="submit" disabled={query.trim().length < 2}>
          {t('freunde.suchen')}
        </button>
      </form>

      {results !== null && results.length === 0 && (
        <p className="muted">{t('freunde.nichtGefunden')}</p>
      )}
      {results?.map((player) => (
        <div className="hub-freund" key={player.id}>
          <button className="hub-freund-name" onClick={() => onShowProfile(player.id)}>
            {player.displayName}
          </button>
          <button
            className="hub-mini hub-mini--ja"
            onClick={() =>
              void api
                .requestFriend(player.id)
                .then(() => {
                  setResults(results.filter((entry) => entry.id !== player.id));
                  reload();
                })
                .catch(() => undefined)
            }
          >
            {t('freunde.anfragen')}
          </button>
        </div>
      ))}
    </Tafel>
  );
}

/**
 * Die Karten, an denen sich die Blätter am deutlichsten unterscheiden — je
 * Spiel andere, weil jedes Spiel ein anderes Blatt hat. Ein Doppelkopfblatt
 * hat keine Sieben, ein Zauberblatt keine Dame.
 */
const PROBEN: Record<string, { id: number; suit: string; rank: string }[]> = {
  doppelkopf: [
    { id: 1, suit: 'C', rank: 'Q' },
    { id: 2, suit: 'H', rank: 'T' },
    { id: 3, suit: 'D', rank: 'A' },
  ],
  wizard: [
    { id: 1, suit: 'Z', rank: '1' },
    { id: 2, suit: 'H', rank: '13' },
    { id: 3, suit: 'N', rank: '2' },
  ],
};

const SAMPLE = PROBEN.doppelkopf!;

function probenFuer(gameId: string): { id: number; suit: string; rank: string }[] {
  return PROBEN[gameId] ?? SAMPLE;
}

/** Eine ganze Hand für die große Vorschau. */
const VORSCHAU_HAND: Record<string, { id: number; suit: string; rank: string }[]> = {
  doppelkopf: [
    { id: 11, suit: 'C', rank: 'Q' },
    { id: 12, suit: 'S', rank: 'Q' },
    { id: 13, suit: 'H', rank: 'T' },
    { id: 14, suit: 'D', rank: 'A' },
    { id: 15, suit: 'C', rank: 'J' },
    { id: 16, suit: 'S', rank: '9' },
  ],
  wizard: [
    { id: 11, suit: 'Z', rank: '1' },
    { id: 12, suit: 'H', rank: '13' },
    { id: 13, suit: 'H', rank: '7' },
    { id: 14, suit: 'C', rank: '11' },
    { id: 15, suit: 'D', rank: '3' },
    { id: 16, suit: 'N', rank: '2' },
  ],
};

function handFuer(gameId: string): { id: number; suit: string; rank: string }[] {
  return VORSCHAU_HAND[gameId] ?? VORSCHAU_HAND.doppelkopf!;
}

function DeckPicker({
  gameId,
  spielName,
  onSpielWechseln,
  current,
  onChange,
  szene,
  onSzeneChange,
  ruecken,
  onRueckenChange,
  onGekauft,
  neu = false,
}: {
  /** Neues Hub: dieselbe Auswahl mit denselben Käufen, in Nachtblau & Gold. */
  neu?: boolean;
  gameId: string;
  spielName: string;
  onSpielWechseln: () => void;
  current: string;
  onChange: (cardDeck: string) => void;
  szene: string;
  onSzeneChange: (tableScene: string) => void;
  ruecken: string;
  onRueckenChange: (cardBack: string) => void;
  onGekauft: () => void;
}): React.JSX.Element {
  const [frage, rueckfrage] = useRueckfrage();
  /**
   * Angetippt wird die Wahl sofort übernommen UND groß gezeigt: Ein Blatt in
   * Daumennagelgröße sagt nichts darüber, wie es am Tisch aussieht — und
   * genau dort wird es gebraucht. Schließen bestätigt nichts und macht nichts
   * rückgängig; gewählt ist, was man angetippt hat.
   */
  const [vorschau, setVorschau] = useState(false);
  const proben = probenFuer(gameId);

  /**
   * Was schon gehoert. Steht hier und nicht in `me`, weil es sich mit jedem
   * Kauf aendert und nur dieser Bildschirm es braucht.
   */
  const [ware, setWare] = useState<RegalWare[]>([]);
  const [kauft, setKauft] = useState<string | null>(null);
  const [kaufFehler, setKaufFehler] = useState<string | null>(null);

  const ladeWare = useCallback(() => {
    void api
      .shop()
      .then((s) => setWare(s.tischware))
      .catch(() => setWare([]));
  }, []);
  useEffect(ladeWare, [ladeWare]);

  const wareZu = (art: RegalWare['art'], wert: string): RegalWare | undefined =>
    ware.find((w) => w.art === art && w.wert === wert);

  /** Gehoert es mir? Unbekanntes gilt als frei — siehe tischware.ts. */
  const gehoert = (art: RegalWare['art'], wert: string): boolean =>
    wareZu(art, wert)?.besessen ?? true;

  const kaufen = (w: RegalWare, danach: () => void): void => {
    setKauft(w.id);
    setKaufFehler(null);
    void api
      // Hier wird in Muenzen gekauft. Wer mit Edelsteinen zahlen will,
      // findet dieselbe Ware im Shop-Regal mit beiden Knoepfen.
      .buyItem(w.id, 'coins')
      .then(() => {
        ladeWare();
        onGekauft();
        danach();
      })
      .catch((e: unknown) =>
        setKaufFehler(
          (e as { code?: string })?.code === 'coinsInsufficient'
            ? t('blattwahl.fehltMuenzen')
            : t('blattwahl.kaufNichtGeklappt'),
        ),
      )
      .finally(() => setKauft(null));
  };

  /**
   * Ein Tipp auf Blatt, Rückseite oder Tisch.
   *
   * Was mir gehört, wird sofort eingestellt. Was nicht, wird nach der
   * Rückfrage gekauft — und danach eingestellt, denn genau das war die Absicht
   * des Tipps. Eine Stelle für altes und neues Hub, damit die beiden nicht
   * unterschiedlich kaufen.
   */
  const waehle = (art: RegalWare['art'], id: string, name: string, setzen: () => void): void => {
    if (gehoert(art, id)) {
      setzen();
      return;
    }
    const w = wareZu(art, id);
    if (!w) return;
    // Erspielt, nicht gekauft (Kartenruecken der Manufaktur): kein Kaufangebot.
    if (w.nurErspielt) {
      setKaufFehler(t('error.itemNurErspielt'));
      return;
    }
    // Im neuen Hub die eigene Rückfrage statt des grauen iOS-Dialogs.
    if (neu) {
      frage(
        {
          titel: tf('blattwahl.frage.titel', { name }),
          text: tf('blattwahl.frage.text', { preis: zahl(w.preis.coins) }),
          ja: tf('blattwahl.frage.ja', { preis: zahl(w.preis.coins) }),
        },
        () => kaufen(w, setzen),
      );
      return;
    }
    if (!window.confirm(tf('blattwahl.frage.bestaetigen', { name, preis: w.preis.coins }))) return;
    kaufen(w, setzen);
  };
  const waehleBlatt = (deck: Deck): void =>
    waehle('blatt', deck.id, t(deck.nameKey), () => {
      onChange(deck.id);
      setVorschau(true);
    });
  const waehleRuecken = (r: (typeof RUECKEN)[number]): void =>
    waehle('ruecken', r.id, r.name, () => onRueckenChange(r.id));
  const waehleSzene = (s: (typeof SZENEN)[number]): void =>
    waehle('szene', s.id, s.name, () => {
      onSzeneChange(s.id);
      setVorschau(true);
    });

  if (neu) {
    /** Unterzeile einer Kachel: aktiv, gehört dir oder der Preis. */
    const stand = (art: RegalWare['art'], id: string, aktiv: boolean): string => {
      if (!gehoert(art, id)) {
        const w = wareZu(art, id);
        if (w?.nurErspielt) return t('blattwahl.manufaktur');
        return tf('blattwahl.preis', { preis: zahl(w?.preis.coins ?? 0) });
      }
      return aktiv ? t('blattwahl.aktiv') : t('blattwahl.gehoertDir');
    };
    const marke = (aktiv: boolean, mein: boolean): React.JSX.Element | null =>
      aktiv && mein ? (
        <span className="hb-ding-ok" aria-hidden="true">
          ✓
        </span>
      ) : !mein ? (
        <span className="hb-ding-schloss" aria-hidden="true">
          <HbSymbol>
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </HbSymbol>
        </span>
      ) : null;
    return (
      <div className="hb-spiele hb-details">
        <header className="hb-kopfzeile is-zurueck">
          <Zurueck onClick={onSpielWechseln} label={t('blattwahl.zurueck')} />
          {/* Welches Spiel gerade eingestellt wird, muss dabeistehen. */}
          <span className="hb-kopf-titel">
            <h1 className="hb-titel">{spielName}</h1>
            <small>{t('blattwahl.untertitel')}</small>
          </span>
        </header>
        <div className="hb-spiele-rolle">
          {kaufFehler && <p className="hb-fehler">{kaufFehler}</p>}

          <section className="hb-blk">
            <h2 className="hb-ab">
              {t('blattwahl.blatt')}
              <span className="hb-ab-zusatz">{t('blattwahl.blatt.zusatz')}</span>
            </h2>
            {/* Nur Blätter, die zu diesem Spiel passen: Ein Zauberblatt hat
                keine Dame, ein Doppelkopfblatt keine Sieben. */}
            <div className="hb-raster">
              {decksFor(gameId).map((deck) => {
                const mein = gehoert('blatt', deck.id);
                const aktiv = deck.id === current;
                return (
                  <button
                    type="button"
                    key={deck.id}
                    className={`hb-wahl${aktiv ? ' is-aktiv' : ''}${mein ? '' : ' is-zu'}`}
                    aria-pressed={aktiv}
                    disabled={kauft === wareZu('blatt', deck.id)?.id}
                    onClick={() => waehleBlatt(deck)}
                  >
                    <span className="hb-wahl-bild is-blatt">
                      <span className="hb-wahl-karten">
                        {proben.map((card) => (
                          <DeckSample card={card} deck={deck} key={card.id} />
                        ))}
                      </span>
                      {marke(aktiv, mein)}
                    </span>
                    <strong>{t(deck.nameKey)}</strong>
                    <small>{stand('blatt', deck.id, aktiv)}</small>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Die Rückseite ist das, was die anderen sehen — deshalb steht sie
              beim Blatt und nicht beim Tisch. */}
          <section className="hb-blk">
            <h2 className="hb-ab">
              {t('blattwahl.ruecken')}
              <span className="hb-ab-zusatz">{t('blattwahl.ruecken.zusatz')}</span>
            </h2>
            <div className="hb-reihe">
              {RUECKEN.map((r) => {
                const mein = gehoert('ruecken', r.id);
                const aktiv = r.id === ruecken;
                return (
                  <button
                    type="button"
                    key={r.id}
                    className={`hb-ding${aktiv ? ' is-aktiv' : ''}${mein ? '' : ' is-zu'}`}
                    aria-pressed={aktiv}
                    disabled={kauft === wareZu('ruecken', r.id)?.id}
                    onClick={() => waehleRuecken(r)}
                  >
                    <span
                      className="hb-ding-bild is-ruecken"
                      style={{
                        backgroundImage: `url(${rueckenBild(r.id) ?? deckBack(deckById(current)) ?? '/hub/tab-blatt.webp'})`,
                      }}
                    >
                      {marke(aktiv, mein)}
                    </span>
                    <strong>{r.name}</strong>
                    <small>{stand('ruecken', r.id, aktiv)}</small>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Der Tisch zeigt echte Karten: Auf einem zu dunklen Untergrund
              verschwinden Kreuz und Pik, das soll man vorher sehen. */}
          <section className="hb-blk">
            <h2 className="hb-ab">
              {t('blattwahl.tisch')}
              <span className="hb-ab-zusatz">{t('blattwahl.tisch.zusatz')}</span>
            </h2>
            <div className="hb-raster">
              {SZENEN.map((s) => {
                const mein = gehoert('szene', s.id);
                const aktiv = s.id === szene;
                return (
                  <button
                    type="button"
                    key={s.id}
                    className={`hb-wahl${aktiv ? ' is-aktiv' : ''}${mein ? '' : ' is-zu'}`}
                    aria-pressed={aktiv}
                    disabled={kauft === wareZu('szene', s.id)?.id}
                    onClick={() => waehleSzene(s)}
                  >
                    <span className="hb-wahl-bild" style={{ backgroundImage: `url(${szeneBild(s.id)})` }}>
                      <span className="hb-wahl-karten is-tisch">
                        {proben.slice(0, 2).map((card) => (
                          <DeckSample card={card} deck={deckById(current)} key={card.id} />
                        ))}
                      </span>
                      {marke(aktiv, mein)}
                    </span>
                    <strong>{s.name}</strong>
                    <small>{mein ? s.hinweis : stand('szene', s.id, aktiv)}</small>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {vorschau && (
          <TischVorschau
            neu
            gameId={gameId}
            spielName={spielName}
            deck={deckById(current)}
            szene={szene}
            onClose={() => setVorschau(false)}
          />
        )}
        {rueckfrage}
      </div>
    );
  }

  return (
    <HubSzene bg="/hub/bg-blatt.webp" className="front-blatt front-blatt--b">
      <HubBanner />

      {/* Welches Spiel gerade eingestellt wird, muss dabeistehen - sonst
          weiss man nach dem Blaettern nicht mehr, wofuer man waehlt. */}
      <button className="hub-themen-zurueck" onClick={onSpielWechseln} type="button">
        ← {spielName}
      </button>

      <Tafel
        titel={t('blattwahl.blatt')}
        zusatz={t('blattwahl.alleGeraete')}
        weit
        className="hub-tafel--blatt"
      >
        <div className="hub-blaetter">
          {/* Nur Blätter, die zu diesem Spiel passen: Ein Zauberblatt hat
              keine Dame, ein Doppelkopfblatt keine Sieben. */}
          {decksFor(gameId).map((deck) => {
            const w = wareZu('blatt', deck.id);
            const mein = gehoert('blatt', deck.id);
            return (
              <button
                className={`hub-blatt${deck.id === current ? ' is-an' : ''}${
                  mein ? '' : ' is-zu'
                }`}
                key={deck.id}
                aria-pressed={deck.id === current}
                disabled={kauft === w?.id}
                onClick={() => waehleBlatt(deck)}
              >
                <div className="hub-blatt-probe">
                  {proben.map((card) => (
                    <DeckSample card={card} deck={deck} key={card.id} />
                  ))}
                </div>
                <strong>{t(deck.nameKey)}</strong>
                {deck.id === current && mein && <span className="hub-blatt-haken">✓</span>}
                {!mein && w && (
                  <span className="hub-szene-preis">
                    <img src="/hub/muenze.png" alt="" aria-hidden="true" />
                    {w.preis.coins}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/*
          Die Szenerie steht beim Kartenblatt, weil beides dieselbe Frage
          beantwortet: Wie sieht mein Tisch aus? Sie ist persoenlich — jeder
          am Tisch sieht seine eigene, niemand entscheidet fuer alle.

          Die Vorschau zeigt echte Karten darauf, denn genau darauf kommt es
          an: Auf einem zu dunklen Untergrund verschwinden Kreuz und Pik.
          Das soll man vor dem Spiel sehen und nicht mittendrin.
        */}
        {/* Die Rueckseite ist das, was die anderen sehen — deshalb steht sie
            beim Blatt und nicht bei der Szenerie. */}
        <h3 className="hub-abschnitt">{t('blattwahl.ruecken')}</h3>
        <div className="hub-ruecken">
          {RUECKEN.map((r) => {
            const w = wareZu('ruecken', r.id);
            const mein = gehoert('ruecken', r.id);
            return (
              <button
                className={`hub-ruecken-knopf${r.id === ruecken ? ' is-an' : ''}${
                  mein ? '' : ' is-zu'
                }`}
                key={r.id}
                aria-pressed={r.id === ruecken}
                disabled={kauft === w?.id}
                onClick={() => waehleRuecken(r)}
              >
                <span className="pc pc--hand">
                  {/* „Zum Blatt passend" zeigt die Rueckseite des gewaehlten
                      Blattes — beim Textblatt das gezeichnete Muster. */}
                  <img
                    className="pc-img"
                    src={rueckenBild(r.id) ?? deckBack(deckById(current)) ?? '/hub/tab-blatt.webp'}
                    alt=""
                    draggable={false}
                  />
                </span>
                <strong>{r.name}</strong>
                {r.id === ruecken && mein && <span className="hub-blatt-haken">✓</span>}
                {!mein && w && (
                  <span className="hub-szene-preis">
                    <img src="/hub/muenze.png" alt="" aria-hidden="true" />
                    {w.preis.coins}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <h3 className="hub-abschnitt">{t('blattwahl.tisch')}</h3>
        {kaufFehler && <p className="clan-fehler">{kaufFehler}</p>}
        <div className="hub-szenen">
          {SZENEN.map((s) => {
            const w = wareZu('szene', s.id);
            const mein = gehoert('szene', s.id);
            return (
              <button
                className={`hub-szene${s.id === szene ? ' is-an' : ''}${
                  mein ? '' : ' is-zu'
                }`}
                key={s.id}
                aria-pressed={s.id === szene}
                disabled={kauft === w?.id}
                onClick={() => waehleSzene(s)}
              >
                <span className="hub-szene-probe">
                  <img src={szeneBild(s.id)} alt="" draggable={false} />
                  <span className="hub-szene-karten">
                    {proben.slice(0, 2).map((card) => (
                      <DeckSample card={card} deck={deckById(current)} key={card.id} />
                    ))}
                  </span>
                </span>
                <strong>{s.name}</strong>
                <span className="muted">{s.hinweis}</span>
                {s.id === szene && mein && <span className="hub-blatt-haken">✓</span>}
                {!mein && w && (
                  <span className="hub-szene-preis">
                    <img src="/hub/muenze.png" alt="" aria-hidden="true" />
                    {w.preis.coins}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Tafel>

      {vorschau && (
        <TischVorschau
          gameId={gameId}
          spielName={spielName}
          deck={deckById(current)}
          szene={szene}
          onClose={() => setVorschau(false)}
        />
      )}
    </HubSzene>
  );
}

/**
 * Große Vorschau: so sieht der Tisch mit dieser Wahl aus.
 *
 * Kein Bildschirmfoto und keine Nachbildung des ganzen Tisches — nur die drei
 * Dinge, an denen sich eine Wahl entscheidet: die gewählte Szenerie als
 * Untergrund, ein Stich in der Mitte und die eigene Hand am unteren Rand, in
 * denselben Größen wie am echten Tisch.
 *
 * Der Grund für diesen Bildschirm: Auf einem zu dunklen Untergrund
 * verschwinden Kreuz und Pik, und ein Blatt in Daumennagelgröße verrät das
 * nicht. Das soll man vor dem Spiel sehen, nicht mittendrin.
 */
function TischVorschau({
  gameId,
  spielName,
  deck,
  szene,
  onClose,
  neu = false,
}: {
  gameId: string;
  spielName: string;
  deck: Deck;
  szene: string;
  onClose: () => void;
  /** Neues Hub: über den ganzen Bildschirm, mit Schließen-Knopf und Escape. */
  neu?: boolean;
}): React.JSX.Element {
  const hand = handFuer(gameId);
  const stich = hand.slice(0, 3);
  const szeneName = SZENEN.find((s) => s.id === szene)?.name ?? szene;

  if (neu) return <TischVorschauNeu hand={hand} stich={stich} deck={deck} szene={szene} szeneName={szeneName} spielName={spielName} onClose={onClose} />;

  return (
    <div className="hub-vorschau" onClick={onClose}>
      <div className="hub-vorschau-tisch" onClick={(event) => event.stopPropagation()}>
        <img className="hub-vorschau-bg" src={szeneBild(szene)} alt="" draggable={false} />

        <div className="hub-vorschau-kopf">
          <strong>
            {t(deck.nameKey)} · {szeneName}
          </strong>
          <span className="muted">{tf('blattwahl.soSiehtEsAus', { spiel: spielName })}</span>
        </div>

        {/* Mitspieler oben: verdeckte Karten zeigen den Rücken des Blatts. */}
        <div className="hub-vorschau-gegner">
          {Array.from({ length: 5 }, (_, i) => (
            <span className="hub-vorschau-ruecken" key={i}>
              {deckRuecken(deck)}
            </span>
          ))}
        </div>

        <div className="hub-vorschau-stich">
          {stich.map((card, i) => (
            <span className={`hub-vorschau-karte at-${i}`} key={card.id}>
              <DeckSample card={card} deck={deck} />
            </span>
          ))}
        </div>

        <div className="hub-vorschau-hand">
          {hand.map((card) => (
            <span className="hub-vorschau-karte" key={card.id}>
              <DeckSample card={card} deck={deck} />
            </span>
          ))}
        </div>

        <button className="primary hub-vorschau-fertig" onClick={onClose}>
          {t('blattwahl.passt')}
        </button>
      </div>
    </div>
  );
}

/**
 * Die große Vorschau im neuen Hub: dieselben drei Dinge wie oben (Untergrund,
 * Stich, eigene Hand) in Tischgröße, aber über den ganzen Bildschirm — dort
 * sitzt man am Ende auch. Der Kopf liegt auf einer Abdeckung mit mindestens
 * 0,85 Deckkraft (DESIGN.md), weil unter ihm jeder Tisch liegen kann.
 */
function TischVorschauNeu({
  hand,
  stich,
  deck,
  szene,
  szeneName,
  spielName,
  onClose,
}: {
  hand: { id: number; suit: string; rank: string }[];
  stich: { id: number; suit: string; rank: string }[];
  deck: Deck;
  szene: string;
  szeneName: string;
  spielName: string;
  onClose: () => void;
}): React.JSX.Element {
  useEscape(onClose);
  return (
    <ImHub>
      <div className="hb-vorschau" role="dialog" aria-modal="true" aria-label={tf('blattwahl.vorschau', { blatt: t(deck.nameKey), szene: szeneName })}>
        <img className="hb-vorschau-bg" src={szeneBild(szene)} alt="" draggable={false} />
        <header className="hb-vorschau-kopf">
          <span className="hb-vorschau-titel">
            <span className="hb-label">{tf('blattwahl.soSiehtEsAus', { spiel: spielName })}</span>
            <strong>
              {t(deck.nameKey)} · {szeneName}
            </strong>
          </span>
          <Schliessen onClick={onClose} />
        </header>
        <div className="hb-vorschau-tisch">
          {/* Mitspieler oben: verdeckte Karten zeigen den Rücken des Blatts. */}
          <div className="hub-vorschau-gegner">
            {Array.from({ length: 5 }, (_, i) => (
              <span className="hub-vorschau-ruecken" key={i}>
                {deckRuecken(deck)}
              </span>
            ))}
          </div>
          <div className="hub-vorschau-stich">
            {stich.map((card, i) => (
              <span className={`hub-vorschau-karte at-${i}`} key={card.id}>
                <DeckSample card={card} deck={deck} />
              </span>
            ))}
          </div>
          <div className="hub-vorschau-hand">
            {hand.map((card) => (
              <span className="hub-vorschau-karte" key={card.id}>
                <DeckSample card={card} deck={deck} />
              </span>
            ))}
          </div>
        </div>
        {/* Die Wahl gilt schon; „Passt" bestätigt nichts, es schließt nur. */}
        <div className="hb-vorschau-fuss">
          <button type="button" className="hb-kn is-gold is-haupt is-breit" onClick={onClose}>
            {t('blattwahl.passt')}
          </button>
        </div>
      </div>
    </ImHub>
  );
}

/** Rückseite des Blattes, oder das gezeichnete Muster beim Textblatt. */
function deckRuecken(deck: Deck): React.JSX.Element {
  const src = deckBack(deck);
  if (src) return <img className="card-img" src={src} alt="" draggable={false} />;
  return <span className="card card--back" aria-hidden="true" />;
}

function DeckSample({
  card,
  deck,
}: {
  card: { suit: string; rank: string };
  deck: Deck;
}): React.JSX.Element {
  const src = cardImage(deck, card);
  if (src) return <img className="card-img" src={src} alt={cardName(card)} draggable={false} />;
  return (
    <span className={`card${isRed(card) ? ' red' : ''}`}>{cardLabel(card)}</span>
  );
}

// ---------------------------------------------------------------------------
// Profilbild
// ---------------------------------------------------------------------------

const AVATAR_PX = 128;

/**
 * Verkleinert das gewaehlte Bild im Browser auf ein kleines Quadrat und gibt
 * es als data-URL zurueck. So geht nie ein grosses Foto an den Server, und die
 * Groesse bleibt weit unter dem serverseitigen Riegel.
 */
async function downscale(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_PX;
  canvas.height = AVATAR_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('kein Canvas');
  const side = Math.min(bitmap.width, bitmap.height);
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_PX,
    AVATAR_PX,
  );
  bitmap.close?.();
  return canvas.toDataURL('image/jpeg', 0.82);
}

/**
 * Profilbild im Kopf des Profil-Tabs.
 *
 * Das Bild IST der Knopf: antippen oeffnet die Dateiwahl, ein kleines
 * Stiftzeichen sagt das an. Kein eigener Kasten mehr - im Hub zaehlt jede
 * Zeile Hoehe.
 */
function ProfilBild({
  me,
  onChanged,
}: {
  me: Me;
  onChanged: () => void;
}): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ver, setVer] = useState(0);

  const pick = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setErr(null);
    setBusy(true);
    try {
      await api.setAvatar(await downscale(file));
      setVer((v) => v + 1);
      onChanged();
    } catch {
      setErr(t('profil.bild.fehler'));
    } finally {
      setBusy(false);
    }
  };

  const src = me.avatarUrl ? `${serverAdresse(me.avatarUrl)}?v=${ver}` : null;

  /*
   * In der App nur anzeigen, nicht hochladen — bis es eine Moderation gibt.
   * Ein eigenes Foto ist Nutzerinhalt, den alle am Tisch sehen, und Apple
   * verlangt dafuer (1.2) eine Pruefung, die es noch nicht gibt. Wer auf der
   * Webseite ein Bild gesetzt hat, sieht es hier trotzdem. Dasselbe auf der
   * Webseite ohne `profilbild` im Umfang: Der Server nimmt dann keins an.
   */
  if (inApp || !imUmfang('profilbild')) {
    return (
      <span className="hub-profilbild">
        {src ? (
          <img src={src} alt={t('profil.bild')} draggable={false} />
        ) : (
          <Pinguin getragen={me.avatar} groesse={3.2} titel={t('profil.bild')} />
        )}
      </span>
    );
  }

  return (
    <label className={`hub-profilbild${busy ? ' is-busy' : ''}`} title={t('profil.bild.aendern')}>
      {src ? (
        <img src={src} alt={t('profil.bild')} draggable={false} />
      ) : (
        <Pinguin getragen={me.avatar} groesse={3.2} titel={t('profil.bild')} />
      )}
      <span className="hub-profilbild-stift" aria-hidden="true">
        ✎
      </span>
      <input
        type="file"
        accept="image/*"
        hidden
        disabled={busy}
        onChange={(e) => void pick(e.target.files?.[0])}
        aria-label={t('profil.bild.aendern')}
      />
      {err && <span className="error">{err}</span>}
    </label>
  );
}

/** Rahmen des Shops: Überschrift und Guthaben über dem Inhalt. */
function ShopRahmen({
  coins,
  gems,
  children,
}: {
  coins: number;
  gems: number;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="hb-shop">
      <header className="hb-kopfzeile">
        <h1 className="hb-titel">{t('laden.titel')}</h1>
        <span className="hb-geld">
          <span className="hb-pill" aria-label={tf('laden.guthaben.muenzen', { n: coins })}>
            <img src="/hub/symbol-muenze.webp" alt="" />
            {zahl(coins)}
          </span>
          <span className="hb-pill" aria-label={tf('laden.guthaben.edelsteine', { n: gems })}>
            <img src="/hub/symbol-edelstein.webp" alt="" />
            {zahl(gems)}
          </span>
        </span>
      </header>
      <div className="hb-shop-rolle">{children}</div>
    </div>
  );
}
