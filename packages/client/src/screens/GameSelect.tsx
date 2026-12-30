import type { StartWahl } from '../startseite/StartGruppe';
import { schwimmStart, type SchwimmStart } from '../minispiele/schwimmen/startwahl';
import { createPortal } from 'react-dom';
import { SozialeKanaele } from './SozialeKanaele';
import { Children, Suspense, lazy, useEffect, useRef, useState } from 'react';

import { Ladekreis } from '../Ladekreis';
import { meldeSpiel } from '../statistik-ereignis';

import {
  ApiError,
  SLOTS,
  api,
  type FriendLists,
  type GameSummary,
  type Me,
  type PlayerRef,
  type RankingEntry,
} from '../api';
import { inApp, serverAdresse } from '../laufzeit';
import { inAppSichtbar } from '../app-sichtbar';
import { imUmfang } from '../umfang';
import { bereiteTruhen } from '../kisten/kisten';
import { schonGefeiert } from '../lernen/gefeiert';
import type { LernSpiel } from '../lernen/spiele';
import { deckForGame, deckMitRuecken } from '../decks';
import { spiele } from '../klang';
import { EinstellungenBlatt, MitteilungenBlatt } from './Einstellungen';
import { Pinguin } from '../pinguin';
import { Clan } from './Clan';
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
import { t, zahl } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { StartNeu } from './StartNeu';
import { startseiteNeu } from '../startseite/schalter';
import type { Reiter } from '../spind/spind-merker';
import './spiele-regal.css';
import { NEWS_SOLO, NewsFenster } from '../news/NewsFenster';
import { useNews } from '../news/useNews';
import { useStartAblauf } from './StartAblauf';
import { NeuerRahmen } from './HubRahmen';
import { Cup } from './Cup';
import { cupReiterSichtbar, reiterFolge } from '../cup/sicht';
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
import { HbBlatt, HbSymbol, ImHub, Schliessen, useEscape } from './HbBlatt';
import { bannerFuer } from './StartNeu';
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
  /** Vom Cup-Reiter in die Lobby: das dort angetippte Spiel (StartGruppe, `vorwahl`). */
  const [vorwahl, setVorwahl] = useState<string | null>(null);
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
  /** In der neuen Startseite selbst liegt etwas obenauf (Blatt, Kalender, Tagestür, Kiste) — ihr Zustand steht dort. */
  const [startEbeneOffen, setStartEbeneOffen] = useState(false);
  /** Das Outfit kam ueber die Uebungsrunde: einmal feiern (lernen/Feier.tsx). */
  const [feierZu, setFeierZu] = useState(false);
  // Einmal auf dem Schirm, bleibt sie bis zum Schließen: Sie merkt sich beim Öffnen selbst als gesehen, und das nächste
  // Zeichnen des Starts (etwa wenn die Tagestür darüber zugeht) nähme sie sonst weg, bevor jemand sie gesehen hat.
  const feierLaeuft = useRef(false);
  const feierVerdient = Boolean(oeffneLernen) && me.lernen?.belohnt === true && !feierZu && !lernenOffen;
  feierLaeuft.current = feierVerdient && (feierLaeuft.current || !schonGefeiert());
  const zeigeFeier = feierLaeuft.current;
  const trophies = me.stats.reduce((sum, stat) => sum + stat.trophies, 0);

  // Der Münz-Shop ist auf allen Plattformen ein eigener Reiter. Profil öffnet über den Startkopf.
  const kaufbar = true;
  // Während des Cups steht er auf dem Platz von BroRemote (cup/sicht.ts, reiterFolge).
  // Nur wenn der Server ihn kennt: Die alte Produktion antwortet auf /api/cup mit 404.
  const tabFolge: Tab[] = reiterFolge(me.cup === true && cupReiterSichtbar(), neueStartseite);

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
                onEbene={setStartEbeneOffen}
                vorwahl={vorwahl}
                onVorwahlDa={() => setVorwahl(null)}
                weggeschoben={tab !== 'spielen'}
                verdeckt={ebeneOffen || news.offen !== null}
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
        return <Cup me={me} aktiv={tab === 'cup'} onPick={neueStartseite ? (spiel) => { setVorwahl(spiel); setTab('spielen'); } : onPick} onSichern={() => setCupSichern(true)} />;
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
          <Suspense fallback={<SoloLaedt name={t('clan.clanwort')} onClose={() => setClanwortOffen(false)} />}>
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
          <RanglisteBlatt meId={me.id} onClose={() => setRanglisteOffen(false)} onShowProfile={onShowProfile} />
        )}
      </>
  );

  /*
   * Liegt etwas über dem Start? Gezählt wird, was in `overlays` wirklich
   * gezeichnet wird, statt die Zustände hier noch einmal aufzuzählen: Bis zum
   * 27.12.2026 stand nur `aufgabenOffen` da, und die Frage „Zurück an den
   * Tisch?" sprang nach einem App-Wechsel mitten in Browort oder Schwimmen auf.
   * Eine neue Ebene gehört deshalb als `{offen && …}` in `overlays` — dann
   * zählt sie von selbst (`toArray` lässt `false` und `null` weg). Nicht dabei
   * ist das Feedback-Fenster der Testumgebung: Es liegt außerhalb der App (main.tsx).
   */
  const ebeneOffen = Children.toArray(overlays.props.children).length > 0;

  /*
   * Weiterspielen-Pop-ups, Quick-Play und die Sperre am laufenden Tisch
   * (StartAblauf.tsx). Die Online-Zahl samt ihrer 15-s-Abfrage ist seit dem
   * 28.11.2026 weg — sie stand nur im Kopf, und der zeigt sie nicht mehr.
   */
  const ablauf = useStartAblauf({
    me,
    aufStart: tab === 'spielen',
    verdeckt: ebeneOffen || startEbeneOffen,
    onResume,
    onKontoNeu: onAvatarChange,
    onBock,
    onBald: setBald,
  });

  /*
   * News aus dem brotool (news/useNews.ts). Bewusst NICHT in `overlays`: Als
   * gezählte Ebene hielte das Fenster die Frage „Zurück an den Tisch?“ auf,
   * und die geht vor. Es wartet deshalb selbst, bis nichts anderes offen ist.
   */
  const news = useNews({ aufStart: tab === 'spielen', belegt: ebeneOffen || startEbeneOffen || ablauf.fragt });
  const zumNewsZiel = (ziel: string): void => {
    const [art, name = ''] = ziel.split(':');
    if (art === 'reiter') setTab(name as Tab);
    else if (NEWS_SOLO.has(name)) soloStarten(name);
    else if (neueStartseite) setVorwahl(name);
    else onPick(name);
  };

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
      {ablauf.ebenen}
      {news.offen && (
        <NewsFenster
          key={news.offen.id}
          news={news.offen}
          reiter={tabFolge}
          onZiel={zumNewsZiel}
          onZu={news.schliessen}
        />
      )}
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

        <Freunde onShowProfile={onShowProfile} />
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
 *
 * Auf Englisch heißt das Wort DELETE. Ein älterer Server kennt nur LÖSCHEN, und
 * die App läuft bis zum Update-Tag gegen die alte Produktion (auch bei Apples
 * Prüfung). Deshalb geht DELETE als LÖSCHEN hinaus: Das nimmt jeder Server an.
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
    const wort = passwort.trim().toUpperCase() === 'DELETE' ? 'LÖSCHEN' : passwort;
    const nachweis =
      weg === 'code' ? { code: passwort } : weg === 'bestaetigung' ? { bestaetigung: wort } : passwort;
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
}: {
  meId: string;
  onClose: () => void;
  onShowProfile: (accountId: string) => void;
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

/**
 * Freundesliste im Profil-Tab.
 *
 * Anfragen stehen zuoberst, weil sie eine Antwort verlangen. Die Suche
 * arbeitet erst ab zwei Zeichen und auf Knopfdruck - niemand soll beim
 * Tippen live durchsucht werden.
 */
function Freunde({
  onShowProfile,
}: {
  onShowProfile: (accountId: string) => void;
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
