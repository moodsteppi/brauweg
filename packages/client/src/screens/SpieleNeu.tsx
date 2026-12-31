import { zeichnung } from '../illustrationen';
import { useEffect, useRef, useState } from 'react';
import { api, type GameSummary, type Me, type RankingEntry } from '../api';
import { deckForGame, rueckenBild, RUECKEN } from '../decks';
import { CardFront, CardBack } from '../CardFace';
import { t, zahl } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { inApp } from '../laufzeit';
import { inAppSichtbar } from '../app-sichtbar';
import { imKalender, imUmfang, kalenderAktiv } from '../umfang';
import { EINZELSPIELE, einzelKennung, einzelName } from '../minispiele/partykiste/einzelspiele';
import { sitzSpanne } from '../sitzspanne';
import { SZENEN, szeneBild } from '../szenen';
import './spielraster.css';
import './kategorie-register.css';
import { broSpieleFrei } from '../broremote/spiele';
import { bannerFuer } from './StartNeu';
import { SammelIcon, SammlungVorschau, type SammelBereich } from './SammlungVorschau';
import { HubBildIcon } from './HubBildIcon';
import { Herz } from './EinstiegEcke';
import { type LernSpiel, hatLernpfad } from '../lernen/spiele';

/**
 * Der Reiter „Spiele" im neuen Hub und die Übersichtsseite eines Spiels
 * (Entwurf „Nachtblau & Gold", Fassung 4 vom 26.09.2026).
 *
 * Spiele stehen nach Kategorien. Die Kategorien kennt nur der Client: Im
 * Server gibt es keine (FAKTENBLATT.md, Abschnitt 7), sie sind eine reine
 * Ordnung für die Anzeige. Ein Spiel, das in keiner steht, landet unter
 * „Weitere" und fällt so nie still heraus.
 *
 * Ein Tipp auf ein Spiel führt seit dem 28.11.2026 abends direkt in seinen
 * Spieleinstieg (Spielarten und Quick-Play). Die Übersicht mit Ausstattung,
 * Trophäen und Rangliste (`SpielSeite`) öffnet dort der runde Eckknopf
 * (EinstiegEcke.tsx) — vorher stand sie davor, und jedes Spiel kostete einen
 * Tipp mehr (Robin: „möglichst wenig Klicks ins Spiel"). Über `offen` lässt
 * sie sich im Reiter weiter zeigen (Probe `?dev=hub&tab=spiele&spiel=…`).
 */

/*
 * Titel stehen hier als Schlüssel, nicht als Text: t() muss beim Zeichnen
 * laufen, sonst bliebe die Sprache vom Laden des Moduls stehen.
 */
interface Kategorie {
  readonly id: string;
  readonly titel: string;
  /** Für die Unterzeile der Spielseite („4–5 Spieler · Kartenspiel"). */
  readonly einzahl: string;
  readonly spiele: readonly string[];
  readonly icon: React.JSX.Element;
}

const KATEGORIEN: readonly Kategorie[] = [
  { id: 'wuerfel', titel: 'spielwahl.kategorie.wuerfel', einzahl: 'spielwahl.einzahl.wuerfel', spiele: ['wuerfelglanz'], icon: <><rect x="4" y="4" width="16" height="16" rx="4" /><circle cx="8" cy="8" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="16" cy="16" r="1" /></> },
  {
    id: 'karten',
    titel: 'spielwahl.kategorie.karten',
    einzahl: 'spielwahl.einzahl.karten',
    spiele: ['doppelkopf', 'skat', 'bauernskat', 'maumau', 'schwimmen', 'dreckbro', 'brobluff', 'wizard', 'cambio', 'easypoker'],
    icon: <path d="M4 7.5 13 5l3 13-9 2.5z M11 4.5l7-1.5 3 13-3 .7" />,
  },
  {
    id: 'trink',
    titel: 'spielwahl.kategorie.trink',
    einzahl: 'spielwahl.einzahl.trink',
    spiele: ['partykiste'],
    icon: <path d="M4 20l5-13 8 8z M14 4l1 2M19 5l-2 1.5M20 10h-2.5M11 3.5l.5 2" />,
  },
  {
    // Eigene Kategorie neben „trink": Die heißt in der Leiste wie ihr einziges Spiel, die Partykiste. Der Text ist derselbe.
    id: 'party',
    titel: 'spielwahl.kategorie.trink',
    einzahl: 'spielwahl.einzahl.trink',
    spiele: ['tabro'],
    icon: <path d="M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M8 10h.01M12 10h.01M16 10h.01" />,
  },
  {
    id: 'echtzeit',
    titel: 'spielwahl.kategorie.echtzeit',
    einzahl: 'spielwahl.einzahl.echtzeit',
    spiele: ['brolegends', 'kart', 'golf', 'kegeln', 'brocooked', 'feldherr'],
    icon: <path d="M13 3L5 13h6l-1 8 8-10h-6z" />,
  },
  {
    id: 'denken',
    titel: 'spielwahl.kategorie.denken',
    einzahl: 'spielwahl.einzahl.denken',
    spiele: ['tafelrunde', 'brochess', 'eiland', 'filler', 'mememory'],
    icon: <path d="M9 4h6v3a2 2 0 1 0 0 4v3h-3a2 2 0 1 1-4 0H5v-3a2 2 0 1 0 0-4V4z" />,
  },
];

/**
 * Was der Server nicht weiß, aber aufs Banner gehört (aus der alten Spielwahl
 * übernommen): die Spiele, für die `spielwahl.zusatz.<id>` existiert.
 */
const ZUSATZ: ReadonlySet<string> = new Set([
  'feldherr', 'mememory', 'easypoker', 'filler', 'eiland', 'golf', 'brocooked', 'tafelrunde', 'partykiste', 'brochess', 'dreckbro', 'brobluff', 'kegeln', 'kart', 'brolegends', 'bauernskat', 'maumau', 'tabro',
]);

/** Spiele mit Kartenblatt und Tisch aus der Sammlung. */
const BALD_BILDER = new Set(['schafkopf', 'romme', 'backgammon', 'phase10']);
const BESTEHENDE_BANNER = new Set(KATEGORIEN.flatMap(k => k.spiele));

const MIT_THEMEN = new Set(['doppelkopf', 'skat', 'bauernskat', 'maumau', 'wizard', 'cambio', 'easypoker']);

/** Funkeln für den Abschnitt „Neu“. */
const NEU_ZEICHEN = <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" />;

function Symbol({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="hb-ic" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

/** Die Kategorien behalten ihre Motive aus den Abschnittsüberschriften. */
function KategorieZeichen({ id }: { id: string }): React.JSX.Element {
  if (id === 'alle' || id === 'denken') return <Symbol><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></Symbol>;
  if (id === 'broremote') return <Symbol><path d="M3 4h14v11H3z M6 20h8 M10 15v5"/><rect x="18" y="11" width="4" height="11" rx="1"/></Symbol>;
  if (id === 'solo') return <Symbol><circle cx="12" cy="7" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></Symbol>;
  if (id === 'bald') return <Symbol><path d="M6 3h12 M6 21h12 M7 3v4l5 5-5 5v4 M17 3v4l-5 5 5 5v4"/></Symbol>;
  if (id === 'favoriten') return <Symbol>{FAVORIT_ZEICHEN}</Symbol>;
  if (id === 'zuletzt') return <Symbol>{ZULETZT_ZEICHEN}</Symbol>;
  return <Symbol>{KATEGORIEN.find(k => k.id === id)?.icon ?? <path d="M4 7h16v14H4z M8 7V3h8v4"/>}</Symbol>;
}

/**
 * Die Chips über der Spielliste (ohne „Alle", das immer davor steht).
 *
 * Ein Chip, hinter dem nichts Spielbares steht, wäre ein leerer Bildschirm.
 * In der App ist nur ein Teil der Spiele freigegeben (FREIGABE im Server):
 * Dort zählen deshalb nur Kategorien mit spielbaren Spielen, und alles
 * Übrige sammelt der Chip „Kommt bald" (Emile, 13.10.2026). Auf der Webseite
 * passiert dasselbe, seit `UMFANG` dort ganze Kategorien leeren kann
 * (Abnahme-Probe 3d2e54c6, 24.10.2026: „Trinkspiele" und „Echtzeit" führten
 * ins Leere) — aber ohne „Kommt bald": Das Bald steht dort unter „Modi".
 * Ohne `UMFANG` ist auf der Webseite jede Kategorie spielbar, die Leiste
 * also dieselbe wie vorher.
 *
 * „Kommt bald" braucht selbst auch Inhalt: Mit `UMFANG` liefert der Server
 * nur, was im Umfang steht — stehen dort keine Ankündigungen, führte der Chip
 * in der App auf „Kommt bald 0" (Release-Prüfung 27.10.2026). Deshalb die
 * Anzahl als Pflichtangabe: Wer sie vergisst, merkt es beim Übersetzen.
 *
 * Herausgezogen, damit die Proben sie ohne Bildschirm und ohne `inApp`-Mock
 * für beide Plattformen fragen können.
 */
export function chipsFuer(spielbar: readonly string[], app: boolean, baldAnzahl: number): readonly { id: string; titel: string }[] {
  // Mit Kalender (App) fehlen Arenen, BroRemote und „Kommt bald“, bis ihr Tuerchen aufgeht.
  const belegt = KATEGORIEN.filter((k) => (k.id === 'denken' && imKalender('ice-clash')) || spielbar.some((id) => k.spiele.includes(id)));
  const chips = [...(broSpieleFrei().length > 0 ? [{ id: 'broremote', titel: 'BroRemote' }] : []), ...belegt.map((k) => ({ id: k.id, titel: k.id === 'trink' ? t('game.partykiste') : t(k.titel) }))];
  return app && !kalenderAktiv() && baldAnzahl > 0 ? [...chips, { id: 'bald', titel: t('spielwahl.kategorie.bald') }] : chips;
}

/** Arenen außerhalb der Tischschicht — Ziel und Bild wie in ihren Registern. */
const ARENEN: Readonly<Record<string, { name: string; bild: string }>> = {
  'tanks-online': { name: 'BroTanks Online', bild: '/broremote/ausbau/tanks.webp' },
  'ice-clash': { name: 'Bro Ice Clash', bild: '/ice-clash/titel.webp' },
};

/** Solo-Spiele mit Bild wie im Register „Allein". Namen als Funktion: t() muss beim Zeichnen laufen. */
const SOLO: Readonly<Record<string, { name: () => string; bild: string; stil?: React.CSSProperties }>> = {
  prosubway: { name: () => t('modus.prosubway'), bild: '/hub/banner-prosubway.webp' },
  kartenmanufaktur: { name: () => 'Kartenmanufaktur', bild: '/manufaktur/werkstatt-hero.webp' },
  flyingbro: { name: () => 'Flying Bro', bild: '/flyingbro/bro-pelle-flug.webp', stil: { backgroundSize: 'contain', backgroundRepeat: 'no-repeat' } },
  browort: { name: () => 'Browort', bild: '/hub/browort-icon.webp' },
  brosiedler: { name: () => 'Brosiedler', bild: '/brosiedler/titel.webp' },
};

/** Das kleine Herz an einer Favoriten-Kachel; der Name steht für das Vorlesen dabei. */
function FavoritMarke(): React.JSX.Element {
  return (
    <span className="hb-sk-herz">
      <Herz voll />
      <span className="hb-sk-herz-text">{t('spielwahl.favorit.marke')}</span>
    </span>
  );
}

/**
 * Die Kacheln von Favoriten und „Zuletzt gespielt" (Robin, B4): Favoriten in
 * der gespeicherten Reihenfolge, zuletzt gespielt ohne die Favoriten — ein
 * Spiel steht so nie zweimal übereinander. Eine leere Liste heißt: kein Chip
 * und keine Reihe (kein leerer Kasten bei einem neuen Konto).
 */
function deineKacheln(
  favoriten: readonly string[],
  zuletzt: readonly string[],
  kachelFuer: (id: string, favorit: boolean) => React.JSX.Element | null,
): { favoriten: React.JSX.Element[]; zuletzt: React.JSX.Element[] } {
  const fav = favoriten.map((id) => kachelFuer(id, true)).filter((k): k is React.JSX.Element => k !== null);
  const schonDa = new Set(favoriten);
  const zul = [...new Set(zuletzt)]
    .filter((id) => !schonDa.has(id))
    .map((id) => kachelFuer(id, false))
    .filter((k): k is React.JSX.Element => k !== null);
  return { favoriten: fav, zuletzt: zul };
}

/** Uhr mit Pfeil zurück — „Zuletzt gespielt" im Chip und über der Reihe. */
const ZULETZT_ZEICHEN = <path d="M4 12a8 8 0 1 0 2.4-5.7 M4 4v4h4 M12 8v4l3 2" />;
/** Dasselbe Herz wie auf der Kachel, als Umriss für Chip und Überschrift. */
const FAVORIT_ZEICHEN = <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" />;

function kategorieVon(gameId: string): Kategorie | null {
  return KATEGORIEN.find((k) => k.spiele.includes(gameId)) ?? null;
}

export function SpieleNeu({
  nurBroRemote = false,
  me,
  offen,
  onOeffne,
  onPick,
  onSolo,
  onBald,
  onBock,
  onSammlung,
  onLernen,
  onKontoNeu,
}: {
  nurBroRemote?: boolean;
  me: Me;
  /** Das Spiel, dessen Spielseite offen ist, oder null für die Übersicht. */
  offen: string | null;
  onOeffne: (gameId: string | null) => void;
  onPick: (gameId: string) => void;
  onSolo: (modusId: string) => void;
  onBald: (name: string) => void;
  /**
   * BroweG-Bock öffnen (seit dem 28.11.2026 spielbar, `src/bock/`). Fehlt er
   * (Umfang ohne `mehrkampf`), bleibt die ehrliche „Bald"-Karte der Webseite.
   */
  onBock?: () => void;
  onSammlung: (art?: SammelBereich) => void;
  /**
   * „<Spiel> lernen" auf der Seite jedes Spiels mit Lernpfad (lernen/spiele.ts)
   * — nur gesetzt, wenn der Lernpfad im Umfang steht.
   */
  onLernen?: (spiel: LernSpiel) => void;
  /** `/api/me` neu laden, nachdem sich ein Favorit geändert hat. */
  onKontoNeu?: () => void;
}): React.JSX.Element {
  /*
   * Favoriten, wie der Server sie zuletzt bestätigt hat. Bis die Wurzel `me`
   * neu geladen hat, gilt die Antwort von `favoritSetzen` — sonst spränge das
   * Herz nach dem Tippen kurz zurück.
   */
  const [favoritenStand, setFavoritenStand] = useState<string[] | null>(null);
  const favoriten = favoritenStand ?? me.vorlieben?.favoriten ?? [];
  const [favoritFehler, setFavoritFehler] = useState<string | null>(null);
  const favoritSetzen = (spiel: string, an: boolean): void => {
    const vorher = favoriten;
    setFavoritFehler(null);
    // Sofort umschalten; schlägt das Speichern fehl, gilt wieder der alte Stand.
    setFavoritenStand(an ? [...vorher.filter((id) => id !== spiel), spiel] : vorher.filter((id) => id !== spiel));
    api
      .favoritSetzen(spiel, an)
      .then((antwort) => {
        setFavoritenStand(antwort.favoriten);
        onKontoNeu?.();
      })
      .catch(() => {
        setFavoritenStand(vorher);
        setFavoritFehler(t('spielwahl.favorit.fehler'));
      });
  };
  const [games, setGames] = useState<GameSummary[] | null>(null);
  const [voted, setVoted] = useState<Set<string>>(new Set());
  const [abstimmFehler, setAbstimmFehler] = useState<string | null>(null);
  const unterwegs = useRef(new Set<string>());
  const [sendet, setSendet] = useState<Set<string>>(new Set());
  const [filterWahl, setFilter] = useState<string>('alle');
  /** „Kommt bald" in der App: zu, bis jemand hineinsieht. */
  const [baldOffen, setBaldOffen] = useState(false);

  useEffect(() => {
    let lebt = true;
    void api
      .games()
      .then((liste) => {
        if (!lebt) return;
        setGames(liste.filter(g => g.id !== 'schwimmen')); // Dieser Tisch läuft vollständig auf dem Gerät.
        setVoted(new Set(liste.filter(g => g.meineStimme).map(g => g.id)));
      })
      .catch(() => lebt && setGames([]));
    return () => {
      lebt = false;
    };
  }, []);

  const abstimmen = async (gameId: string): Promise<void> => {
    if (unterwegs.current.has(gameId) || voted.has(gameId)) return;
    unterwegs.current.add(gameId);
    setSendet(new Set(unterwegs.current));
    setAbstimmFehler(null);
    try {
      await api.vote(gameId);
      setVoted((alt) => new Set(alt).add(gameId));
      setGames(alt => alt?.map(g => g.id === gameId ? { ...g, meineStimme: true, votes: g.votes + 1 } : g) ?? null);
    } catch {
      setAbstimmFehler(t('spielwahl.abstimmFehler'));
    } finally {
      unterwegs.current.delete(gameId);
      setSendet(new Set(unterwegs.current));
    }
  };

  // Vor dem frühen Rückgabewert unten: Hooks immer in derselben Reihenfolge.
  const offenBald = offen ? games?.find((g) => g.id === offen && g.availability === 'preview') : undefined;
  useEffect(() => {
    if (!offenBald) return;
    onOeffne(null);
    onBald(t(offenBald.nameKey));
    // An der Kennung hängen, nicht am Objekt (CLAUDE.md).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offenBald?.id]);

  if (!games && !nurBroRemote) return <p className="hb-laden">{t('spielwahl.laden')}</p>;

  const spielbar = (games ?? []).filter((g) => g.availability === 'playable');
  // Die Partykiste steht in der App nicht einmal unter „Kommt bald“ (app-sichtbar.ts).
  const bald = (games ?? []).filter((g) => g.availability === 'preview' && inAppSichtbar(g.id)).sort((a, b) => b.votes - a.votes);
  // Nur Spielbares hat eine Spielseite. Ein „Bald"-Spiel kann trotzdem
  // ankommen — vom Start aus „Deine Spiele", wenn man es früher gespielt hat
  // (Partykiste in der App, seit 21.10.2026 „Kommt bald").
  const offenesSpiel = offen ? spielbar.find((g) => g.id === offen) : undefined;
  if (offenesSpiel && !nurBroRemote) {
    return (
      <SpielSeite
        game={offenesSpiel}
        me={me}
        onZurueck={() => onOeffne(null)}
        onZumSpiel={() => onPick(offenesSpiel.id)}
        onSammlung={onSammlung}
        onLernen={onLernen && hatLernpfad(offenesSpiel.id) ? () => onLernen(offenesSpiel.id as LernSpiel) : undefined}
        favorit={favoriten.includes(offenesSpiel.id)}
        onFavorit={(an) => favoritSetzen(offenesSpiel.id, an)}
        favoritFehler={favoritFehler}
      />
    );
  }

  const trophaeen = (id: string): number => me.stats.find((s) => s.gameId === id)?.trophies ?? 0;
  const bekannt = new Set(KATEGORIEN.flatMap((k) => k.spiele));
  const weitere = spielbar.filter((g) => !bekannt.has(g.id));
  // Eine Funktion statt eines Werts: `filter` steht erst unten fest, wenn die Register-Chips bekannt sind.
  const zeige = (id: string): boolean => filter === 'alle' || filter === id;

  // Spiele, ueber die erst abgestimmt wird, gibt es noch nicht — also auch
  // kein Banner. `bannerFuer` zeigte auf eine fehlende Datei, und statt des
  // Bildes stand ein leeres Feld (CLAUDE.md: kein <img> auf eine Datei, die es
  // nicht gibt). Sie bekommen das gemeinsame Bald-Bild.
  const baldBild = (g: GameSummary): string =>
    g.id === 'prosubway' || g.id === 'mehrkampf' ? `/hub/banner-${g.id}.webp` : BALD_BILDER.has(g.id) ? `/hub/bald-${g.id}.webp` : g.abstimmbar !== false && !BESTEHENDE_BANNER.has(g.id) ? '/hub/spielwahl-bald.webp' : bannerFuer(g.id);

  // Was der Umfang der Ausgabe nicht enthält, verschwindet ganz — auch aus
  // „Kommt bald": Es kommt in diesem Release ja nicht (umfang.ts).
  const mitManufaktur = imUmfang('kartenmanufaktur');
  const mitBrowort = imUmfang('browort');
  // Flying Bro wird quer gespielt; die iOS-Hülle erlaubt heute nur Hochformat
  // (docs/SPEZIFIKATION-FLYINGBRO.md, Bildschirm und Format). In der App
  // stünde deshalb für immer „Bitte Handy drehen" da — der Einstieg kommt
  // dort erst mit der Hüllen-Aufgabe.
  const mitFlyingbro = imUmfang('flyingbro') && !inApp;
  const mitProSubway = imUmfang('prosubway');
  // Brosiedler hat keine Route im Server, also auch keinen Eintrag in dessen
  // FUNKTIONEN: Ohne `UMFANG` (staging) ist es da, mit der Release-Liste der
  // Produktion fehlt es, bis es dort ausdrücklich freigegeben wird.
  const mitBrosiedler = imUmfang('brosiedler');
  // Pinguin-Kegeln ist ein Tischspiel, aber auch BroRemote-Spiel: dort steht es nur im Umfang (staging).
  const broSpiele = broSpieleFrei();
  const soloDa = mitManufaktur || mitFlyingbro || mitBrowort || mitBrosiedler || (!inApp && mitProSubway);
  const chips = [...chipsFuer([...spielbar.map(g => g.id), ...(imUmfang('schwimmen') ? ['schwimmen'] : [])], inApp, bald.length), ...(soloDa ? [{id:'solo',titel:t('spielwahl.allein')}] : [])];
  // Schuhkarton: eigene Seite mit eigenem Warteraum (docs/SCHUHKARTON.md), ohne Tisch, deshalb nicht in der Liste des Servers.
  const schuhkartonKachel = <a className="hb-sk" data-schuhkarton href="/schuhkarton" style={{textDecoration:'none',color:'inherit'}}><span className="hb-sk-bild" style={{backgroundImage:'url(/schuhkarton/titel.svg)'}}/><strong>{t('schuhkarton.titel')}</strong><small>1–8 · {t('spielwahl.zusatz.schuhkarton')}</small></a>;
  // Auf beiden Plattformen abstimmen, soweit der Releaseumfang es erlaubt.
  const mitAbstimmung = imUmfang('abstimmung');

  /*
   * Eine Kachel für „Deine Spiele" — nur für Spiele, die es hier gibt: Ein
   * Favorit oder ein zuletzt gespieltes Spiel, das auf dieser Plattform fehlt
   * (App-Freigabe, Umfang), führte sonst ins Leere. Arenen und Solo-Spiele
   * haben dasselbe Ziel wie in ihren Registern.
   */
  const deineKachel = (id: string, favorit: boolean): React.JSX.Element | null => {
    const herz = favorit ? <FavoritMarke /> : null;
    const spiel = spielbar.find((g) => g.id === id);
    if (spiel && inAppSichtbar(id)) {
      return (
        <button type="button" className="hb-sk" key={id} onClick={() => onPick(id)}>
          <span className="hb-sk-bild" style={{ backgroundImage: `url(${bannerFuer(id)})` }} />
          <strong>{t(spiel.nameKey)}</strong>
          {trophaeen(id) > 0 ? (
            <span className="hb-pk">
              <img src="/hub/symbol-pokal.webp" alt="" />
              {zahl(trophaeen(id))}
            </span>
          ) : (
            <small>{tf('spielwahl.spieler', { spanne: sitzSpanne(spiel.seatCounts) })}</small>
          )}
          {herz}
        </button>
      );
    }
    const arena = ARENEN[id];
    if (arena && imKalender(id)) {
      return (
        <a className="hb-sk" key={id} href={`/${id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
          <span className="hb-sk-bild" style={{ backgroundImage: `url(${arena.bild})` }} />
          <strong>{arena.name}</strong>
          <small>{t('spielwahl.deine.arena')}</small>
          {herz}
        </a>
      );
    }
    const solo = SOLO[id];
    const soloHier =
      (id === 'prosubway' && !inApp && mitProSubway) ||
      (id === 'kartenmanufaktur' && mitManufaktur) ||
      (id === 'flyingbro' && mitFlyingbro) ||
      (id === 'browort' && mitBrowort) ||
      (id === 'brosiedler' && mitBrosiedler);
    if (solo && soloHier) {
      return (
        <button type="button" className="hb-sk" key={id} onClick={() => onSolo(id)}>
          <span className="hb-sk-bild" style={{ backgroundImage: `url(${solo.bild})`, ...solo.stil }} />
          <strong>{solo.name()}</strong>
          <small>{t('spielwahl.deine.solo')}</small>
          {herz}
        </button>
      );
    }
    return null;
  };

  const baldUnter = (g: GameSummary): string =>
    g.id === 'prosubway' ? t('spielwahl.prosubway.bald') : g.id === 'mehrkampf' ? t('spielwahl.mehrkampf.unter') : tf('spielwahl.spieler', { spanne: sitzSpanne(g.seatCounts) });

  const baldZeile = (g: GameSummary): React.JSX.Element => (
    <div className="hb-bald" key={g.id} role="group" aria-label={t(g.nameKey)}>
      <button type="button" className="hb-bald-flaeche" onClick={() => onBald(t(g.nameKey))}>
        <span className="hb-bald-bild" style={{ backgroundImage: `url(${(nurBroRemote && zeichnung(g.id)) || baldBild(g)})` }} />
        <span className="hb-bald-text">
          <strong>{t(g.nameKey)}</strong>
          <small>
            {g.abstimmbar !== false && mitAbstimmung
              ? tn('spielwahl.mitStimmen', g.votes, { zeile: baldUnter(g), n: zahl(g.votes) })
              : baldUnter(g)}
          </small>
        </span>
      </button>
      {/* Eine Stimme je Konto und angekuendigtem Spiel, vom Server bestaetigt. */}
      {g.abstimmbar !== false && mitAbstimmung ? (
        <button
          type="button"
          className="hb-kn is-stimme"
          disabled={voted.has(g.id) || sendet.has(g.id)}
          onClick={() => void abstimmen(g.id)}
        >
          {voted.has(g.id) ? t('spielwahl.abgestimmt') : sendet.has(g.id) ? t('spielwahl.speichert') : t('spielwahl.dafuer')}
        </button>
      ) : (
        <span className="hb-bald-marke">{t('spielwahl.bald')}</span>
      )}
    </div>
  );

  const karte = (g: GameSummary): React.JSX.Element => (
    <button type="button" className="hb-sk" key={g.id} onClick={() => onPick(g.id)}>
      <span className="hb-sk-bild" style={{ backgroundImage: `url(${bannerFuer(g.id)})` }} />
      <strong>{t(g.nameKey)}</strong>
      {trophaeen(g.id) > 0 ? (
        <span className="hb-pk">
          <img src="/hub/symbol-pokal.webp" alt="" />
          {zahl(trophaeen(g.id))}
        </span>
      ) : (
        <small>{tf('spielwahl.spieler', { spanne: sitzSpanne(g.seatCounts) })}</small>
      )}
    </button>
  );

  const remoteRegal = (
    <section className="hb-blk" aria-label="BroRemote">
      {!nurBroRemote && <h2 className="hb-ab">BroRemote</h2>}
      <div className="hb-reihe">{broSpiele.map(g => (
        <a className="hb-sk" key={g.id} href={`/broremote?spiel=${g.id}`} style={{textDecoration:'none',color:'inherit'}}>
          <span className="hb-sk-bild" style={{backgroundImage:g.id === 'building' && !zeichnung(g.id) ? `url(${g.bild}), url(/broremote/bauwelt.webp)` : `url(${g.bild})`,backgroundSize:g.id === 'building' && !zeichnung(g.id) ? 'auto 95%, cover' : 'cover',backgroundRepeat:'no-repeat',backgroundPosition:'center'}}/>
          <strong>{g.name}</strong><small>{g.spieler}</small>
        </a>
      ))}</div>
    </section>
  );
  if (nurBroRemote) {
    const kandidaten = bald.filter(g => g.abstimmbar !== false && !['brocooked','prosubway','flyingbro'].includes(g.id));
    return <div className="hb-spiele hb-einheitlich">
      <header className="hb-kopfzeile"><h1 className="hb-titel">BroRemote</h1></header>
      <div className="hb-spiele-rolle">
        {broSpiele.length > 0 && remoteRegal}
        {mitAbstimmung && kandidaten.length > 0 && <section className="hb-blk hb-kommt-bald">
          <button type="button" className="hb-ab hb-ab-knopf" aria-expanded={baldOffen} onClick={() => setBaldOffen(!baldOffen)}>
            {t('spielwahl.kategorie.bald')} <span className="hb-ab-zusatz">{t('spielwahl.stimmAb')} · {kandidaten.length}</span>
          </button>
          {abstimmFehler && <p role="alert">{abstimmFehler}</p>}
          {baldOffen && <div className="hb-liste">{kandidaten.map(baldZeile)}</div>}
        </section>}
      </div>
    </div>;
  }
  const deine = deineKacheln(favoriten, (me.zuletzt ?? []).map((z) => z.spiel), deineKachel);
  /* Favoriten und „Zuletzt gespielt" als die ersten Register nach „Alle" —
     nur, wenn dahinter etwas steht (ein Chip vor einer leeren Liste wäre ein
     leerer Bildschirm, siehe chipsFuer). */
  const registerChips = [
    { id: 'alle', titel: t('spielwahl.alle') },
    ...(deine.favoriten.length > 0 ? [{ id: 'favoriten', titel: t('spielwahl.deine.favoriten') }] : []),
    // Im Register kurz („Zuletzt"), die Überschrift darunter bleibt lang (Robin, 28.11.2026).
    ...(deine.zuletzt.length > 0 ? [{ id: 'zuletzt', titel: t('spielwahl.chip.zuletzt') }] : []),
    ...chips,
  ];
  // Verschwindet das gewählte Register (letzter Favorit entfernt), gilt wieder „Alle".
  const filter = registerChips.some((k) => k.id === filterWahl) ? filterWahl : 'alle';

  return (
    <div className="hb-spiele hb-einheitlich">
      <header className="hb-kopfzeile">
        <h1 className="hb-titel">{t('spielwahl.titel')}</h1>
      </header>

      {abstimmFehler && <p role="alert" className="hb-text">{abstimmFehler}</p>}
      {/* Die Register stehen seit dem 28.11.2026 wie in der Sammlung VOR der
          Rolle: fest oben, ohne eigenen dunklen Grund (Robin: „da ist ja ein
          Hintergrund"). Vorher klebten sie in der Rolle und brauchten den
          Balken, damit die Kacheln nicht durchschienen. */}
      <div className="hb-chips kategorie-register" role="tablist" aria-label={t('spielwahl.kategorien')}>
        {registerChips.map((k) => (
          <button
            type="button"
            role="tab"
            aria-selected={filter === k.id}
            key={k.id}
            className={`hb-chip${filter === k.id ? ' is-an' : ''}`}
            onClick={() => {
              setFilter(k.id);
              if (k.id === 'bald') setBaldOffen(true);
            }}
          >
            <KategorieZeichen id={k.id} />
            {k.id === 'denken' ? t('spielwahl.chip.denken') : k.titel}
          </button>
        ))}
      </div>

      <div className="hb-spiele-rolle">
        {/* „Neu“ steht über allem, auch über den Favoriten (Niklas, 31.12.2026): Ein neues Spiel soll man
            sehen, ohne zu suchen. Ohne Freigabe fehlt der ganze Abschnitt. */}
        {filter === 'alle' && imUmfang('schuhkarton') && (
          <section className="hb-blk" aria-label={t('spielwahl.neu')}>
            <h2 className="hb-ab">
              <Symbol>{NEU_ZEICHEN}</Symbol>
              {t('spielwahl.neu')}
              <span className="hb-ab-zusatz">1</span>
            </h2>
            <div className="hb-reihe">{schuhkartonKachel}</div>
          </section>
        )}
        {/* Favoriten und „Zuletzt gespielt" stehen seit dem 28.11.2026 abends
            UNTER den Registern, als erste Reihen von „Alle" und im selben
            Kachelstil wie die Kategorien (Robin: vorher ein eigener Kasten
            darüber, der die Register nach unten schob). */}
        {deine.favoriten.length > 0 && zeige('favoriten') && (
          <section className="hb-blk" aria-label={t('spielwahl.deine.favoriten')}>
            <h2 className="hb-ab">
              <Symbol>{FAVORIT_ZEICHEN}</Symbol>
              {t('spielwahl.deine.favoriten')}
              <span className="hb-ab-zusatz">{deine.favoriten.length}</span>
            </h2>
            <div className="hb-reihe">{deine.favoriten}</div>
          </section>
        )}
        {deine.zuletzt.length > 0 && zeige('zuletzt') && (
          <section className="hb-blk" aria-label={t('spielwahl.deine.zuletzt')}>
            <h2 className="hb-ab">
              <Symbol>{ZULETZT_ZEICHEN}</Symbol>
              {t('spielwahl.deine.zuletzt')}
              <span className="hb-ab-zusatz">{deine.zuletzt.length}</span>
            </h2>
            <div className="hb-reihe">{deine.zuletzt}</div>
          </section>
        )}

        {zeige('broremote') && broSpiele.length > 0 && remoteRegal}
        {KATEGORIEN.map((k) => {
          // Reihenfolge der Kategorie, nicht die des Servers
          const liste = spielbar
            .filter((g) => k.spiele.includes(g.id))
            .sort((a, b) => k.spiele.indexOf(a.id) - k.spiele.indexOf(b.id));
          // Mit Kalender (App) gibt es die Arenen erst mit ihrem Tuerchen — dann ist „Denken“ ohne Spiel leer.
          const arenen = k.id === 'denken' && imKalender('ice-clash');
          // Göttingen Raid: eigene Seite /raid/ (packages/client/raid), nur im Browser und PC-Client — die
          // App-Bündel lassen die ~78 MB Weltdaten weg. Ohne UMFANG (staging) da, in der Produktion erst mit `raid`.
          const mitRaid = k.id === 'echtzeit' && imUmfang('raid') && !inApp;
          // Göttingen Battle Royale (19.12.2026): dieselbe Seite und Welt wie der Raid (/raid/br.html), eigene Kennung `royale`,
          // damit die Produktion es getrennt freischalten kann; ohne UMFANG (staging) da.
          const mitRoyale = k.id === 'echtzeit' && imUmfang('royale') && !inApp;
          // Unter „Alle“ steht der Schuhkarton schon oben in „Neu“; hier noch einmal wäre er doppelt.
          const mitSchuhkarton = k.id === 'echtzeit' && filter !== 'alle' && imUmfang('schuhkarton');
          const mitSchwimmen = k.id === 'karten' && imUmfang('schwimmen');
          if ((liste.length === 0 && !arenen && !mitSchwimmen && !mitRaid && !mitRoyale && !mitSchuhkarton) || !zeige(k.id)) return null;
          if (k.id === 'trink') {
            const party = liste[0]!;
            return <section className="hb-blk" key={k.id}><h2 className="hb-ab"><Symbol>{k.icon}</Symbol>{t('game.partykiste')}</h2>
              {filter === 'trink' && <button className="hb-chip" onClick={() => setFilter('alle')}>{t('spielwahl.alleSpiele')}</button>}
              <div className="hb-reihe"><button className="hb-sk" onClick={() => filter === 'trink' ? onPick(party.id) : setFilter('trink')}><span className="hb-sk-bild" style={{backgroundImage:`url(${bannerFuer(party.id)})`}}/><strong>{t(party.nameKey)}</strong><small>{filter === 'trink' ? t('spielwahl.gemischteRunde') : tf('spielwahl.minispiele', { n: EINZELSPIELE.length })}</small></button>
              {filter === 'trink' && EINZELSPIELE.map(m => <button className="hb-sk" key={m} data-pk-einzel={m} onClick={() => onPick(einzelKennung(m))}><span className="hb-sk-bild" style={{backgroundImage:`url(${bannerFuer(einzelKennung(m))})`}}/><strong>{einzelName(m)}</strong><small>{tf('spielwahl.spieler',{spanne:sitzSpanne(party.seatCounts)})}</small></button>)}
              </div></section>;
          }
          return (
            <section className="hb-blk" key={k.id}>
              <h2 className="hb-ab">
                <Symbol>{k.icon}</Symbol>
                {t(k.titel)}
                <span className="hb-ab-zusatz">{liste.length + Number(mitSchwimmen) + Number(mitRaid) + Number(mitRoyale) + Number(mitSchuhkarton) + (arenen ? 2 : 0)}</span>
              </h2>
              <div className="hb-reihe">{mitRaid && <a className="hb-sk" data-raid href="/raid/" style={{textDecoration:'none',color:'inherit'}}><span className="hb-sk-bild" style={{backgroundImage:'url(/raid/titel.webp)'}}/><strong>Göttingen Raid</strong><small>{tf('spielwahl.prototyp', { spanne: '1–24' })}</small></a>}{mitRoyale && <a className="hb-sk" data-royale href="/raid/br.html" style={{textDecoration:'none',color:'inherit'}}><span className="hb-sk-bild" style={{backgroundImage:'url(/raid/br-titel.webp)'}}/><strong>Göttingen Battle Royale</strong><small>{tf('spielwahl.prototyp', { spanne: '1–10' })}</small></a>}{mitSchuhkarton && schuhkartonKachel}{arenen && <a className="hb-sk" href="/ice-clash" style={{textDecoration:'none',color:'inherit'}}><span className="hb-sk-bild" style={{backgroundImage:'url(/ice-clash/titel.webp)'}}/><strong>Bro Ice Clash</strong><small>{tf('spielwahl.geheimeZuege', { spanne: '2–4' })}</small></a>}{arenen && <a className="hb-sk" href="/tanks-online" style={{textDecoration:'none',color:'inherit'}}><span className="hb-sk-bild" style={{backgroundImage:'url(/broremote/ausbau/tanks.webp)'}}/><strong>BroTanks Online</strong><small>{tf('spielwahl.spieler', { spanne: '2–4' })}</small></a>}{liste.map(karte)}{mitSchwimmen && (
                <button className="hb-sk" onClick={() => onSolo('schwimmen')}>
                  <span className="hb-sk-bild" style={{ backgroundImage: 'url(/kartentisch/schwimmen/abend-am-see.webp)', backgroundSize: 'cover', backgroundPosition: '78% center' }}/>
                  <strong>{t('game.schwimmen')}</strong><small>{tf('spielwahl.spieler', { spanne: '2–9' })}</small>
                </button>
              )}</div>
            </section>
          );
        })}

        {weitere.length > 0 && filter === 'alle' && (
          <section className="hb-blk">
            <h2 className="hb-ab">
              {t('spielwahl.weitere')}<span className="hb-ab-zusatz">{weitere.length}</span>
            </h2>
            <div className="hb-reihe">{weitere.map(karte)}</div>
          </section>
        )}

        {zeige('echtzeit') && imKalender('ice-clash') && <section className="hb-blk"><h2 className="hb-ab">{t('spielwahl.deine.arena')}</h2><div className="hb-reihe"><a className="hb-sk" href="/ice-clash"><span className="hb-sk-bild" style={{backgroundImage:'url(/ice-clash/titel.webp)'}}/><strong>Bro Ice Clash</strong><small>{tf('spielwahl.spieler', { spanne: '2–4' })}</small></a><a className="hb-sk" href="/tanks-online" style={{textDecoration:'none',color:'inherit'}}><span className="hb-sk-bild" style={{backgroundImage:'url(/broremote/ausbau/tanks.webp)'}}/><strong>BroTanks Online</strong><small>{tf('spielwahl.spieler', { spanne: '2–4' })}</small></a></div></section>}
        {zeige('solo') && soloDa && <section className="hb-blk"><h2 className="hb-ab">{t('spielwahl.allein')}</h2><div className="hb-reihe">
          {!inApp && mitProSubway && <button className="hb-sk" onClick={() => onSolo('prosubway')}><span className="hb-sk-bild" style={{backgroundImage:'url(/hub/banner-prosubway.webp)'}}/><strong>{t('modus.prosubway')}</strong><small>{t('spielwahl.deine.solo')}</small></button>}
          {mitManufaktur && <button className="hb-sk" onClick={() => onSolo('kartenmanufaktur')}><span className="hb-sk-bild" style={{backgroundImage:'url(/manufaktur/werkstatt-hero.webp)'}}/><strong>Kartenmanufaktur</strong><small>{t('spielwahl.deine.solo')}</small></button>}
          {mitFlyingbro && <button className="hb-sk" onClick={() => onSolo('flyingbro')}><span className="hb-sk-bild" style={{backgroundImage:'url(/flyingbro/bro-pelle-flug.webp)',backgroundSize:'contain',backgroundRepeat:'no-repeat'}}/><strong>Flying Bro</strong><small>{t('spielwahl.deine.solo')}</small></button>}
          {mitBrowort && <button className="hb-sk" onClick={() => onSolo('browort')}><span className="hb-sk-bild" style={{backgroundImage:'url(/hub/browort-icon.webp)'}}/><strong>Browort</strong><small>{t('spielwahl.deine.solo')}</small></button>}
          {mitBrosiedler && <button className="hb-sk" data-solo="brosiedler" onClick={() => onSolo('brosiedler')}><span className="hb-sk-bild" style={{backgroundImage:'url(/brosiedler/titel.webp)'}}/><strong>Brosiedler</strong><small>{t('spielwahl.deine.solo')}</small></button>}
        </div></section>}

        {/* Der Bock ist seit dem 28.11.2026 spielbar — dann auf Webseite UND in
            der App eine echte Karte unter „Modi" statt der Bald-Marke. */}
        {filter === 'alle' && onBock && imUmfang('mehrkampf') && (
          <section className="hb-blk">
            <h2 className="hb-ab">
              <Symbol>
                <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" />
              </Symbol>
              {t('spielwahl.modi')}
            </h2>
            <div className="hb-reihe">
              <button type="button" className="hb-sk" onClick={onBock}>
                <span className="hb-sk-bild" style={{ backgroundImage: 'url(/hub/banner-mehrkampf.webp)' }} />
                <strong>{t('modus.mehrkampf')}</strong>
                <small>{t('spielwahl.mehrkampf.unter')}</small>
              </button>
            </div>
          </section>
        )}

        {filter === 'alle' && !inApp && (
          <>
            {/* Der Mehrkampf ist noch nicht gebaut: ehrliche „Bald"-Marke (DESIGN.md).
                Kündigt der Server ihn an (seit 26.10.2026 auch auf der Webseite,
                abstimmModiFuer in registry.ts), steht er wie in der App unter
                „Kommt bald" mit Stimme — die feste Marke bleibt nur, wenn die
                Abstimmung nicht im Umfang ist, sonst stünde er doppelt da.
                Ohne `mehrkampf` im Umfang fehlt auch die Marke: Was dort nicht
                steht, ist auf der Webseite weg (server/src/umfang.ts). */}
            {!onBock && imUmfang('mehrkampf') && !bald.some((g) => g.id === 'mehrkampf') && (
            <section className="hb-blk">
              <h2 className="hb-ab">
                <Symbol>
                  <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" />
                </Symbol>
                {t('spielwahl.modi')}
              </h2>
              <button
                type="button"
                className="hb-sk"
                onClick={() => onBald(t('modus.mehrkampf'))}
              >
                <span className="hb-sk-bild" style={{backgroundImage:'url(/hub/banner-mehrkampf.webp)'}}/><strong>{t('modus.mehrkampf')}</strong>
                <span className="hb-bald-marke">{t('spielwahl.bald')}</span>
              </button>
            </section>
            )}

            {bald.length > 0 && (
              <section className="hb-blk">
                <h2 className="hb-ab">
                  <Symbol>
                    <circle cx="12" cy="12" r="8" />
                    <path d="M12 8v4l3 2" />
                  </Symbol>
                  {t('spielwahl.kategorie.bald')}
                  <span className="hb-ab-zusatz">{t('spielwahl.stimmAb')}</span>
                </h2>
                <div className="hb-liste">{bald.map(baldZeile)}</div>
              </section>
            )}
          </>
        )}

        {/*
         * Die App zeigt in ihrer ersten Fassung nur einen Teil der Spiele
         * (Emile, 13.10.2026). Der Rest steht zugeklappt in einer eigenen
         * Kategorie: sichtbar, dass mehr kommt, ohne die Auswahl zu fluten.
         */}
        {/* Mit Dezember-Kalender ist alles Kommende eine Überraschung — kein leeres „Kommt bald 0“.
            Dasselbe gilt für einen Umfang ohne Ankündigungen (siehe chipsFuer). */}
        {inApp && !kalenderAktiv() && bald.length > 0 && (filter === 'alle' || filter === 'bald') && (
          <section className="hb-blk hb-kommt-bald">
            <button
              type="button"
              className="hb-ab hb-ab-knopf"
              aria-expanded={baldOffen}
              onClick={() => setBaldOffen((alt) => !alt)}
            >
              <Symbol>
                <circle cx="12" cy="12" r="8" />
                <path d="M12 8v4l3 2" />
              </Symbol>
              {t('spielwahl.kategorie.bald')}
              <span className="hb-ab-zusatz">{bald.length}</span>
              <Symbol>
                <path d="m6 9 6 6 6-6" />
              </Symbol>
            </button>
            {baldOffen && (
              <div className="hb-liste">
                {bald.map(baldZeile)}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

/**
 * Die Übersichtsseite eines Spiels: großes Banner, die eigenen Trophäen in
 * diesem Spiel, der Beitrag zum gemeinsamen Trophäenweg, Blatt und Tisch aus
 * der Sammlung und die Rangliste.
 *
 * Seit dem 28.11.2026 abends öffnet sie der Eckknopf im Spieleinstieg als
 * Blatt darüber (EinstiegEcke.tsx). Dort fehlen „Zum Spiel" und das Herz:
 * Man steht ja schon im Spiel, und das Herz sitzt neben dem Eckknopf. Im
 * Reiter (`offen`) bleibt die alte Fassung mit beidem.
 */
export function SpielSeite({
  game,
  me,
  onZurueck,
  zurueckText = t('spielwahl.seite.zurueck'),
  onZumSpiel,
  onSammlung,
  onLernen,
  favorit,
  onFavorit,
  favoritFehler = null,
}: {
  /** Mehr als Kennung, Name und Sitze braucht die Seite nicht — der Einstieg hat keine ganze Spielliste. */
  game: Pick<GameSummary, 'id' | 'nameKey' | 'seatCounts'>;
  me: Me;
  onZurueck: () => void;
  zurueckText?: string;
  onZumSpiel?: () => void;
  onSammlung: (art?: SammelBereich) => void;
  onLernen?: () => void;
  favorit?: boolean;
  onFavorit?: (an: boolean) => void;
  favoritFehler?: string | null;
}): React.JSX.Element {
  const [rangliste, setRangliste] = useState<RankingEntry[] | null>(null);
  useEffect(() => {
    let lebt = true;
    void api
      .ranking(game.id)
      .then((liste) => lebt && setRangliste(liste))
      .catch(() => lebt && setRangliste([]));
    return () => {
      lebt = false;
    };
  }, [game.id]);

  const stat = me.stats.find((s) => s.gameId === game.id);
  const gesamt = me.stats.reduce((summe, s) => summe + s.trophies, 0);
  const eigene = stat?.trophies ?? 0;
  const ich = rangliste?.find((e) => e.accountId === me.id) ?? null;
  const erster = rangliste?.[0] ?? null;
  const kat = kategorieVon(game.id);
  const einzahl = kat ? t(kat.einzahl) : null;
  // Verglichen wird der Text: Feldherr ist „Echtzeit" in „Echtzeit" — doppelt stünde es sonst da.
  const zusatz = ZUSATZ.has(game.id) ? t(`spielwahl.zusatz.${game.id}`) : null;
  const unterzeile = [
    game.seatCounts.length > 0 ? tf('spielwahl.spieler', { spanne: sitzSpanne(game.seatCounts) }) : null,
    einzahl,
    zusatz && zusatz !== einzahl ? zusatz : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const quote = stat && stat.parties > 0 ? Math.round((stat.wins / stat.parties) * 100) : null;
  const thema = me.themes[game.id];
  const deck = deckForGame(game.id, thema?.cardDeck);
  const vorschaukarten = game.id === 'wizard'
    ? [{ id: 1, suit: 'Z', rank: '1' }, { id: 2, suit: 'H', rank: '13' }, { id: 3, suit: 'C', rank: '7' }]
    : game.id === 'cambio' ? [{ id: 1, suit: 'H', rank: '13' }, { id: 2, suit: 'C', rank: '7' }, { id: 3, suit: 'D', rank: '1' }]
    : [{ id: 1, suit: 'C', rank: 'Q' }, { id: 2, suit: 'H', rank: 'T' }, { id: 3, suit: 'D', rank: 'A' }];
  // Dieselbe persönliche Rückseite wie am Spieltisch, statt immer der Standardrückseite.
  const rueckenDeck = { ...deck, ...(thema?.cardBack && thema.cardBack !== 'standard' ? { backSrc: rueckenBild(thema.cardBack) ?? undefined } : {}) };
  const szene = SZENEN.find((s) => s.id === thema?.tableScene) ?? SZENEN[0]!;

  return (
    <div className="hb-spielseite">
      <div className="hb-sp-kopf" style={{ backgroundImage: `url(${bannerFuer(game.id)})` }}>
        <button type="button" className="hb-rund" onClick={onZurueck} aria-label={zurueckText}>
          <Symbol>
            <path d="M15 5l-7 7 7 7" />
          </Symbol>
        </button>
        {/* Gegenüber dem Zurück-Knopf, im selben runden Holzknöpfchen
            (Plan, Abschnitt 5). aria-pressed sagt den Zustand, der Name
            bleibt gleich — „Favorit entfernen" und „merken" im Wechsel
            verwirren beim Vorlesen mehr, als sie helfen. */}
        {onFavorit && (
          <button
            type="button"
            className={`hb-rund hb-sp-herz${favorit ? ' is-an' : ''}`}
            aria-pressed={favorit === true}
            aria-label={tf('spielwahl.favorit.knopf', { spiel: t(game.nameKey) })}
            onClick={() => onFavorit(!favorit)}
          >
            <Herz voll={favorit === true} />
          </button>
        )}
        <div className="hb-sp-titel">
          <h1>{t(game.nameKey)}</h1>
          <span>{unterzeile}</span>
        </div>
      </div>
      <div className="hb-sp-inhalt">
        {favoritFehler && <p role="alert" className="hb-text">{favoritFehler}</p>}
        {onZumSpiel && (
          <button type="button" className="hb-kn is-gold is-haupt is-breit hb-sp-start" onClick={onZumSpiel}>
            <img src="/hub/start-einstiege/play.webp" alt="" draggable={false} />
            {t('spielwahl.seite.zumSpiel')}
          </button>
        )}

        {MIT_THEMEN.has(game.id) && (
          <section className="hb-blk hb-sp-ausstattung">
            <h2 className="hb-ab">
              {tf('spielwahl.seite.deinSpiel', { spiel: t(game.nameKey) })}
              <button type="button" className="hb-ab-mehr hb-sp-sammlung" onClick={() => onSammlung()}>
                <HubBildIcon motiv="collection" />{t('spielwahl.seite.sammlung')}
              </button>
            </h2>
            <div className="hb-sp-kartenvorschau" role="group" aria-label={t('spielwahl.seite.vorschau')} style={{ backgroundImage: `linear-gradient(#08162f33,#08162f44),url(${szeneBild(szene.id)})` }}>
              <span className="hb-sp-probekarten">{vorschaukarten.map(karte => <span className="pc" key={karte.id}><CardFront card={karte} deck={deck} /></span>)}<span className="pc ist-ruecken" aria-label={t('spielwahl.seite.ruecken')}><CardBack deck={rueckenDeck} /></span></span>
              <span className="hb-sp-probetext">{t(deck.nameKey)} · {szene.name}</span>
            </div>
            <div className="hb-sp-designwahl">
              {([
                ['blatt', t('spielwahl.seite.blatt'), t(deck.nameKey)],
                ['szene', t('spielwahl.seite.tisch'), szene.name],
                ['ruecken', t('sammlung.ruecken'), RUECKEN.find(r => r.id === thema?.cardBack)?.name ?? RUECKEN[0]!.name],
              ] as const).map(([art, name, wert]) => (
                <button key={art} type="button" aria-label={`${name}: ${wert}`} onClick={() => onSammlung(art)}>
                  <SammelIcon art={art} /><span><small>{name}</small><strong>{wert}</strong></span>
                </button>
              ))}
            </div>
          </section>
        )}

        {game.id === 'brochess' && (
          <button type="button" className="hb-sp-figurenauswahl" onClick={() => onSammlung('blatt')}>
            <SammlungVorschau art="blatt" spiel="brochess" wert={thema?.cardDeck ?? 'text'} />
            <span><SammelIcon art="figuren" /><strong>{t('sammlung.figuren')}</strong><small>{t('spielwahl.seite.sammlung')}</small></span>
          </button>
        )}
        {onLernen && (
          <button type="button" className="hb-kn is-stimme is-haupt is-breit" onClick={onLernen}>
            {/* Doppelkopf behaelt seinen Schluessel; jedes weitere Spiel `….lernen.<spiel>` (beide Sprachen). */}
            {t(game.id === 'doppelkopf' ? 'spielwahl.seite.lernen' : `spielwahl.seite.lernen.${game.id}`)}
          </button>
        )}


        <div className="hb-sp-status">
          <div className="hb-sp-zahl">
            <span className="hb-sp-pokal">
              <img src="/hub/symbol-pokal.webp" alt="" />
              {zahl(eigene)}
            </span>
            <span className="hb-klein">
              {ich ? (
                <>
                  {tf('spielwahl.seite.platz', { rang: zahl(ich.rank) })}
                  <br />
                  {t('spielwahl.seite.inDeutschland')}
                </>
              ) : (
                t('spielwahl.seite.nichtInRangliste')
              )}
            </span>
          </div>
          <div className="hb-sp-anteil">
            <span className="hb-klein">
              {/* „0 von 0" sah nach einem Rechenfehler aus; ohne eine einzige
                  Trophäe gibt es noch keinen Anteil, nur eine Einladung. */}
              {gesamt > 0 ? (
                <>
                  {t('spielwahl.seite.beitrag')} <b>{tf('spielwahl.seite.beitragZahl', { eigene: zahl(eigene), gesamt: zahl(gesamt) })}</b>
                </>
              ) : (
                t('spielwahl.seite.einladung')
              )}
            </span>
            <span className="hb-balken" aria-hidden="true">
              <span style={{ width: `${gesamt > 0 ? Math.round((eigene / gesamt) * 100) : 0}%` }} />
            </span>
          </div>
          <div className="hb-sp-werte">
            <span>
              <b>{zahl(stat?.parties ?? 0)}</b>{t('spielwahl.seite.partien')}
            </span>
            <span>
              <b>{zahl(stat?.wins ?? 0)}</b>{t('spielwahl.seite.siege')}
            </span>
            <span>
              <b>{quote === null ? '-' : `${quote} %`}</b>{t('spielwahl.seite.quote')}
            </span>
          </div>
        </div>

        <section className="hb-blk">
          <h2 className="hb-ab">
            {tf('spielwahl.seite.rangliste', { spiel: t(game.nameKey) })}
            <span className="hb-ab-zusatz">{t('spielwahl.seite.deutschland')}</span>
          </h2>
          <div className="hb-liste">
            {rangliste === null ? (
              <p className="hb-klein hb-liste-leer">{t('spielwahl.seite.ranglisteLaedt')}</p>
            ) : !erster ? (
              <p className="hb-klein hb-liste-leer">{t('spielwahl.seite.ranglisteLeer')}</p>
            ) : (
              [erster, ...(ich && ich.accountId !== erster.accountId ? [ich] : [])].map((e) => (
                <div className={`hb-rl${e.accountId === me.id ? ' is-du' : ''}`} key={e.accountId}>
                  <span className="hb-rl-rang">{e.rank}</span>
                  <strong>{e.accountId === me.id ? t('spielwahl.seite.du') : e.displayName}</strong>
                  <span className="hb-pk">
                    <img src="/hub/symbol-pokal.webp" alt="" />
                    {zahl(e.trophies)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
