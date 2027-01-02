import { TischVerbindet } from '../tisch/TischVerbindet';
import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError, type Spielart } from '../api';
import { cardName, isRed, rankLabel, suitSymbol, t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import type {
  Aktionsart,
  EasyPokerSicht,
  HandErgebnis,
  Karte,
  LetzteAktion,
} from '../minispiele/easypoker/sicht';
import { AbbruchEnde, partieEnde } from '../tisch';
import { useTable } from '../useTable';
import { GastHinweis } from '../tisch/GastHinweis';
import { HbBlatt } from './HbBlatt';
import { SpielAbschnitt, SpielRahmen, SpielWahl } from './SpielEinstieg';
import './poker-einstieg.css';
import { Einladung } from '../minispiele/partykiste/Einladung';
import { SpielartKarten, SuchWarten, quickplayUnter, spielartName } from '../spielarten/SpielartKarten';
import { useSchnellsuche } from '../spielarten/useSchnellsuche';
import { useSpielarten } from '../spielarten/useSpielarten';
import { KtEigenesBild, KtFigur, KtRaum, KtTisch, kartentischNeu } from '../kartentisch/Kartentisch';
import { haltungVon, useSitzHaltungen, type SitzSignal } from '../kartentisch/haltung';
import { figurenAmTisch } from '../kartentisch/pinguine';
import type { Slot } from '../tisch';

/** Farbe von Poker im Hub: der grüne Filz unter den Jetons im Banner. */
const AKZENT = '#34c38a';
const SITZ_WAHL = [2, 3, 4, 5, 6].map((n) => ({ wert: n, text: String(n) }));

/**
 * Easy Poker — Texas Hold'em zu zweit bis sechst, Hochkant-Handy.
 *
 * Ein Bildschirm mit zwei Gesichtern, wie bei Feldherr und Mememory: ohne
 * Tisch das Hauptmenue, mit Tisch der Filz. Der Tisch wird HIER gehalten und
 * nicht ueber App.tsx geroutet — Suche, Wartebereich und Filz gehen
 * ineinander ueber, und ein Wechsel ueber zwei Bildschirmzustaende hinweg
 * waere ein Flackern. (Bis zum 28.11.2026 musste die Suche ueber die
 * Tischliste den Tisch sogar wechseln koennen; seitdem sucht die Schlange.)
 *
 * Arbeitsteilung mit dem Spielmodul: Dieser Bildschirm bildet KEINE Pokerregel
 * nach (DESIGN-DOKO). Die vier Schaltflaechen entstehen aus `legalActions`,
 * und was ein Mitgehen oder Erhoehen kostet, steht als Betrag in der erlaubten
 * Aktion — gerechnet hat das der Server. Der Bildschirm weiss deshalb nicht
 * einmal, was ein grosser Blind ist; er zeigt Zahlen an, die er bekommt.
 *
 * Der ganze Aufbau ist fuer eine Hand im Hochformat entworfen: Kopfzeile,
 * Gegner um den Filz, Brett in der Mitte, eigene Karten und Aktionsleiste
 * unten am Daumen. Zu sechst sitzen fuenf Gegner auf dem Oval, man selbst
 * bleibt unten — dieselbe Orientierung wie am Doppelkopftisch.
 */

// ---------------------------------------------------------------------------
// Was vom Server kommt
// ---------------------------------------------------------------------------

/*
 * Die Sicht steht seit dem 06.09.2026 in minispiele/easypoker/sicht.ts.
 * Grund: Der Vertrag unter src/vertrag/ haelt sie gegen die echte Modulsicht
 * (packages/game-easypoker/src/sicht.ts), und ein Import aus DIESEM
 * Bildschirm zoege React samt aller Bauteile in einen Test, der nur Typen
 * vergleicht.
 */

type Aktion =
  | { typ: 'passen' }
  | { typ: 'schieben' }
  | { typ: 'mitgehen'; betrag: number }
  /** min/max kommen nur in `legalActions` mit — die Spanne fuer den Regler. */
  | { typ: 'setzen'; betrag: number; min?: number; max?: number }
  /** Five Card Draw: diese Karten (Kennungen) abwerfen. Leer = alle behalten. */
  | { typ: 'tauschen'; karten: number[] }
  /** Blackjack-Poker: verdeckt eine Karte ziehen bzw. stehen bleiben (alle gleichzeitig). */
  | { typ: 'ziehen' }
  | { typ: 'stehen' }
  /** Ghost Hold'em am Ende mit liegendem Pot: „Noch eine Runde?“ */
  | { typ: 'nochEine'; ja: boolean }
  /** Shuffle-Poker: Karten gesehen, bereit zum Mischen. */
  | { typ: 'weiter' }
  | { typ: 'name'; name: string };

// ---------------------------------------------------------------------------
// Feste Werte
// ---------------------------------------------------------------------------

const NAME_SCHLUESSEL = 'easypoker.name';
const NAME_MAX = 16;
/** Online immer 6-max: wer dazukommt, setzt sich dazu, der Rest kann mit Bots aufgefuellt werden. */
const ONLINE_SITZE = 6;

type PokerRegeln = { startJetons: number; kleinerBlind: number; grosserBlind: number };

/*
 * HIER STANDEN BIS ZUM 28.11.2026 DIE DREI EINSAETZE (Locker, Abend, Hoch)
 * als `EINSATZ_VORGABEN`. Sie sind jetzt die Spielarten des Moduls
 * (packages/game-easypoker/src/spielarten.ts) und kommen ueber
 * `useSpielarten` vom Server: Ein Einsatz ist ein Regelsatz, und der gehoert
 * dem Modul. Selbst zusammenstellen geht weiter im Einsatzblatt.
 */

/** Der Einsatz aus dem Regelsatz einer Spielart — die drei Zahlen, sonst nichts. */
function einsatzAus(art: Spielart | null): PokerRegeln | null {
  const c = art?.config;
  if (!c || typeof c.startJetons !== 'number' || typeof c.kleinerBlind !== 'number' || typeof c.grosserBlind !== 'number') {
    return null;
  }
  return { startJetons: c.startJetons, kleinerBlind: c.kleinerBlind, grosserBlind: c.grosserBlind };
}

const BUY_IN_STUFEN = [200, 500, 1_000, 2_000, 5_000] as const;
const SB_STUFEN = [1, 2, 5, 10, 25, 50, 100] as const;

function blindsZuBuyIn(buyIn: number): Pick<PokerRegeln, 'kleinerBlind' | 'grosserBlind'> {
  const kleinerBlind = Math.max(1, Math.round(buyIn / 100));
  return { kleinerBlind, grosserBlind: kleinerBlind * 2 };
}

function regelsatzOk(r: PokerRegeln): boolean {
  return r.kleinerBlind >= 1 && r.grosserBlind > r.kleinerBlind && r.startJetons >= r.grosserBlind * 10;
}

function blindsText(r: Pick<PokerRegeln, 'kleinerBlind' | 'grosserBlind'>): string {
  return `${r.kleinerBlind}/${r.grosserBlind}`;
}

function pokerFehler(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.code === 'broJetonsInsufficient') {
    return t('poker.fehler.jetons');
  }
  return fallback;
}

/**
 * Rund zwoelf Haende, auf ein Vielfaches der Sitzzahl gehoben — die Plattform
 * verlangt das, weil der Knopf jede Hand wandert.
 */
function haendeFuer(sitze: number): number {
  return Math.ceil(12 / sitze) * sitze;
}

/**
 * Die Namen der Kartenkombinationen.
 *
 * Die ZAHLEN sind Protokoll und stehen als `KATEGORIE` in
 * packages/game-easypoker/src/karten.ts. Wer sie dort verschiebt, muss sie
 * hier mitverschieben — deshalb steht die Herkunft in dieser Zeile und nicht
 * nur im Modul.
 */
function kombination(kategorie: number): string {
  return kategorie >= 1 && kategorie <= 9 ? t(`poker.kombi.${kategorie}`) : '';
}

/**
 * Beschriftung der Züge — für die Sprechblase des Gegners. Schlüssel statt
 * fertiger Texte, damit die Sprache beim Zeichnen gilt und nicht beim Laden.
 */
const AKTIONSWORT: Record<Aktionsart, string> = {
  passen: 'poker.zug.fold',
  schieben: 'poker.zug.check',
  mitgehen: 'poker.zug.call',
  setzen: 'poker.zug.bet',
  tauschen: 'poker.zug.tausch',
  ziehen: 'poker.zug.zieht',
  stehen: 'poker.zug.steht',
  nochEine: 'poker.zug.nochEine',
  weiter: 'poker.zug.weiter',
};

const STRASSENWORT: Record<EasyPokerSicht['strasse'], string> = {
  preflop: 'poker.strasse.preflop',
  flop: 'poker.strasse.flop',
  turn: 'poker.strasse.turn',
  river: 'poker.strasse.river',
  tausch: 'poker.strasse.tausch',
  nachTausch: 'poker.strasse.nachTausch',
  ziehen: 'poker.strasse.ziehen',
  nachfrage: 'poker.strasse.nachfrage',
  mischen: 'poker.strasse.mischen',
};

type GegnerOrt = 'oben' | 'links' | 'rechts' | 'oben-links' | 'oben-rechts';

/**
 * Neuer Kartentisch: Der Ort am Oval wird zum Platz an der fernen Tischkante,
 * dieselben Plaetze wie an den anderen Tischen (`tisch/LAYOUTS`) — so gilt
 * die Positionstabelle in `kartentisch.css` auch hier.
 */
function ktSlotVon(ort: GegnerOrt, sitze: number): Slot {
  if (sitze === 3) return ort === 'oben-links' ? 'left' : 'right';
  if (sitze === 5) return ort === 'links' ? 'left' : ort === 'oben-links' ? 'top-left' : ort === 'oben-rechts' ? 'top-right' : 'right';
  if (sitze >= 6) {
    return ort === 'links' ? 'left' : ort === 'oben-links' ? 'left-high' : ort === 'oben' ? 'top' : ort === 'oben-rechts' ? 'right-high' : 'right';
  }
  return ort === 'links' ? 'left' : ort === 'rechts' ? 'right' : 'top';
}

/**
 * Sitze um das Oval, immer so gedreht, dass man selbst unten sitzt.
 *
 * Die Reihenfolge ist linksherum vom eigenen Platz: wer am Tisch links sitzt,
 * steht auf dem Bildschirm links. Die fuenf Orte reichen fuer sechs Sitze;
 * weniger Gegner lassen die inneren Plaetze einfach weg.
 */
function gegnerOrte(sitze: readonly number[], ich: number): { sitz: number; ort: GegnerOrt }[] {
  const stelle = sitze.indexOf(ich);
  const andere: number[] = [];
  for (let k = 1; k < sitze.length; k++) {
    andere.push(sitze[(stelle + k + sitze.length) % sitze.length]!);
  }
  const layout: Record<number, GegnerOrt[]> = {
    1: ['oben'],
    // Zu dritt beide nach oben: zwei einsame Sitze an den Seitenkanten
    // liessen die Tischmitte oben leer aussehen.
    2: ['oben-links', 'oben-rechts'],
    3: ['links', 'oben', 'rechts'],
    4: ['links', 'oben-links', 'oben-rechts', 'rechts'],
    5: ['links', 'oben-links', 'oben', 'oben-rechts', 'rechts'],
  };
  const orte = layout[andere.length] ?? layout[5]!;
  return andere.map((sitz, index) => ({ sitz, ort: orte[index] ?? 'oben' }));
}

function wenigerBewegung(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function gelesenerName(): string {
  try {
    return window.localStorage.getItem(NAME_SCHLUESSEL) ?? '';
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------------------
// Karten
// ---------------------------------------------------------------------------

/**
 * Eine Spielkarte, gezeichnet und nicht geladen (DESIGN.md: "Alles gemalt,
 * nichts geladen").
 *
 * Als SVG mit fester `viewBox`, damit alles exakt mit der Kartengroesse
 * mitskaliert — von der 44 px breiten Brettkarte bis zur 100 px breiten
 * Handkarte muss keine Schriftgroesse je Platz gerechnet werden. Dasselbe
 * Verhaeltnis wie am Doppelkopftisch (`--pc-ratio` 1.452), damit Karten
 * ueberall in Brauweg gleich proportioniert sind.
 *
 * Wert und Farbe stehen oben links UND gross in der Mitte: Oben links liest
 * man sie im Fächer, in der Mitte auf einen Blick. Mehr Zeichen braucht die
 * Karte nicht — der Auftrag sagt ausdruecklich "sehr simpel".
 */
function Spielkarte({
  karte,
  hervor,
  gehoben,
  verzoegerung,
  onClick,
}: {
  karte: Karte;
  /** Teil der gewerteten Kombination — bekommt den goldenen Rand. */
  hervor?: boolean;
  gehoben?: boolean;
  verzoegerung?: number;
  onClick?: () => void;
}): React.JSX.Element {
  /*
   * Das Spielmodul nennt die Felder deutsch (`farbe`/`wert`), die
   * Kartenhelfer der Plattform erwarten die Namen des Kartenprotokolls
   * (`suit`/`rank`). Umbenannt wird an dieser einen Stelle — so bleiben
   * Farbzeichen, Wertkuerzel und Vorlese-Name im ganzen Produkt dieselben,
   * ohne dass das Modul die englische Schreibweise uebernehmen muss.
   */
  const alsBlatt = { suit: karte.farbe, rank: karte.wert };
  const rot = isRed(alsBlatt);
  const zeichen = suitSymbol(karte.farbe);
  const wert = rankLabel(karte.wert);
  const Element = onClick ? 'button' : 'span';

  return (
    <Element
      className={`poker-karte${rot ? ' is-rot' : ''}`}
      data-hervor={hervor || undefined}
      data-gehoben={gehoben || undefined}
      style={verzoegerung ? ({ '--poker-ab': `${verzoegerung}ms` } as React.CSSProperties) : undefined}
      onClick={onClick}
      {...(onClick ? { type: 'button' as const } : {})}
      aria-label={cardName(alsBlatt)}
    >
      <svg viewBox="0 0 100 145" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <rect className="poker-karte-grund" x="1.5" y="1.5" width="97" height="142" rx="11" />
        {/* Die Zehn ist zweistellig und braucht eine kleinere Schrift, sonst
            schneidet der Kartenrand ihre Eins ab — aus der Zehn wuerde eine
            Null. Dieselbe Falle wie in CardFace.tsx. */}
        <text
          className="poker-tinte"
          x="13"
          y="36"
          fontSize={wert.length > 1 ? 26 : 32}
          fontWeight="800"
        >
          {wert}
        </text>
        <text className="poker-tinte" x="13" y="60" fontSize="23">
          {zeichen}
        </text>
        <text className="poker-tinte" x="58" y="112" fontSize="60" textAnchor="middle">
          {zeichen}
        </text>
      </svg>
    </Element>
  );
}

/**
 * Die Rueckseite: fremde Handkarten. Dieselbe Groesse, dieselbe Form.
 *
 * Seit der Bildbestellung (docs/ASSETS-POKER-TISCH.md) ein gemaltes Bild
 * statt der SVG-Andeutung. Die Datei liegt im Repo — die Regel "kein <img>
 * auf eine Datei, die es noch nicht gibt" ist eingehalten.
 */
function Kartenruecken({ verzoegerung }: { verzoegerung?: number }): React.JSX.Element {
  return (
    <span
      className="poker-karte is-ruecken"
      style={verzoegerung ? ({ '--poker-ab': `${verzoegerung}ms` } as React.CSSProperties) : undefined}
      aria-hidden="true"
    >
      <img src="/poker/kartenruecken.webp" alt="" draggable={false} />
    </span>
  );
}

/**
 * Ein leerer Brettplatz.
 *
 * Er steht schon da, bevor die Karte kommt. Ohne ihn springt das ganze
 * Layout, sobald der Flop faellt — und auf einem kurzen Bildschirm ist ein
 * Sprung von drei Kartenbreiten der Unterschied zwischen "passt" und
 * "abgeschnitten".
 */
function LeererPlatz(): React.JSX.Element {
  return (
    <span className="poker-karte is-leer" aria-hidden="true">
      <svg viewBox="0 0 100 145" preserveAspectRatio="xMidYMid meet">
        <rect x="2" y="2" width="96" height="141" rx="11" />
      </svg>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Zahlen, die sich bewegen
// ---------------------------------------------------------------------------

/**
 * Eine Zahl, die zu ihrem neuen Wert laeuft, statt zu springen.
 *
 * Der Jetonstand ist die einzige Zahl auf dem Bildschirm, an der man den
 * Ausgang einer Hand abliest. Ein Sprung von 196 auf 172 ist eine Information,
 * die man verpassen kann; ein Lauf ueber eine halbe Sekunde nicht.
 *
 * Unter "weniger Bewegung" faellt der Lauf ersatzlos weg (DESIGN.md, keine
 * Ausnahme).
 */
function useLaufendeZahl(ziel: number): number {
  const [wert, setWert] = useState(ziel);
  const stand = useRef(ziel);

  useEffect(() => {
    const start = stand.current;
    if (start === ziel) return;

    /*
     * Kein Lauf, wo kein Bildtakt kommt.
     *
     * Ein verdeckter Tab bekommt keine `requestAnimationFrame` — und ein
     * Handybrowser drosselt sie, sobald man kurz woanders hinsieht. Die Zahl
     * ist aber keine Zierde, sondern die einzige Stelle, an der man den
     * Ausgang einer Hand abliest. Sie muss also auch dann stimmen, wenn nie
     * ein Bild gezeichnet wird.
     */
    if (wenigerBewegung() || document.visibilityState !== 'visible') {
      stand.current = ziel;
      setWert(ziel);
      return;
    }

    let laeuft = true;
    const beginn = performance.now();
    const dauer = 520;
    const schritt = (jetzt: number): void => {
      if (!laeuft) return;
      const anteil = Math.min(1, (jetzt - beginn) / dauer);
      // Weich auslaufen: schnell los, sanft ankommen.
      const weich = 1 - Math.pow(1 - anteil, 3);
      const aktuell = Math.round(start + (ziel - start) * weich);
      stand.current = aktuell;
      setWert(aktuell);
      if (anteil < 1) window.requestAnimationFrame(schritt);
    };
    window.requestAnimationFrame(schritt);

    /*
     * Sicherheitsnetz. Wird der Tab genau zwischen Effektstart und erstem Bild
     * verdeckt, laeuft `schritt` nie an, und die Zahl bliebe auf einem alten
     * Stand stehen — beim Prüfen im verdeckten Fenster ist genau das passiert:
     * Topf und Jetons klebten über vier Hände hinweg auf ihrem ersten Wert.
     * Eine Uhr wird zwar auch gedrosselt, aber sie kommt.
     */
    const netz = window.setTimeout(() => {
      if (!laeuft) return;
      stand.current = ziel;
      setWert(ziel);
    }, dauer + 140);

    return () => {
      laeuft = false;
      window.clearTimeout(netz);
      // Der naechste Lauf beginnt beim Ziel und nicht mittendrin, sonst
      // laufen zwei schnelle Aenderungen gegeneinander.
      stand.current = ziel;
    };
  }, [ziel]);

  return wert;
}

function Jetonzahl({ wert }: { wert: number }): React.JSX.Element {
  return <span className="poker-jetons">{useLaufendeZahl(wert)}</span>;
}

/**
 * Feineinstellung als Blatt von unten — nicht als Formular auf dem Menue.
 * Drei Vorgaben reichen zum Loslegen; Buy-in und Blinds gehoeren hinter
 * einen Tipp (DESIGN.md: Entscheidungen kommen als Blatt).
 */
function Einsatzblatt({
  regelsatz,
  spielarten,
  onChange,
  onClose,
}: {
  regelsatz: PokerRegeln;
  /** Die drei Einsaetze des Moduls als Ausgangspunkt. */
  spielarten: readonly Spielart[];
  onChange: (r: PokerRegeln) => void;
  onClose: () => void;
}): React.JSX.Element {
  const bbStufen = [...new Set(SB_STUFEN.map((n) => n * 2))];
  const gleich = (a: PokerRegeln | null): boolean =>
    !!a &&
    a.startJetons === regelsatz.startJetons &&
    a.kleinerBlind === regelsatz.kleinerBlind &&
    a.grosserBlind === regelsatz.grosserBlind;
  const vorgabe = spielarten.find((art) => gleich(einsatzAus(art)));

  const chipreihe = (name: string, stufen: readonly number[], an: (zahl: number) => boolean, waehle: (zahl: number) => void) => (
    <SpielAbschnitt titel={name}>
      <div className="hb-chips is-innen" role="group" aria-label={name}>
        {stufen.map((zahl) => (
          <button
            key={zahl}
            type="button"
            className={`hb-chip${an(zahl) ? ' is-an' : ''}`}
            aria-pressed={an(zahl)}
            onClick={() => waehle(zahl)}
          >
            {zahl}
          </button>
        ))}
      </div>
    </SpielAbschnitt>
  );
  return (
    <HbBlatt titel={t('poker.einsatz.titel')} onClose={onClose}>
      <p className="hb-klein">{t('poker.einsatz.erklaerung')}</p>
      <SpielAbschnitt titel={t('poker.einsatz.vorgabe')}>
        <SpielWahl
          name={t('poker.einsatz.vorgabeName')}
          werte={spielarten.map((art) => {
            const e = einsatzAus(art)!;
            return {
              wert: art.id,
              text: spielartName('easypoker', art.id),
              unter: tf('poker.einsatz.kurz', { einsatz: e.startJetons, blinds: blindsText(e) }),
            };
          })}
          wert={vorgabe?.id ?? ''}
          onWahl={(id) => {
            const e = einsatzAus(spielarten.find((x) => x.id === id) ?? null);
            if (e) onChange(e);
          }}
        />
      </SpielAbschnitt>
      {chipreihe(
        t('poker.einsatz.mindest'),
        BUY_IN_STUFEN,
        (zahl) => regelsatz.startJetons === zahl,
        (zahl) => onChange({ startJetons: zahl, ...blindsZuBuyIn(zahl) }),
      )}
      {chipreihe(
        t('poker.einsatz.kleinerBlind'),
        SB_STUFEN,
        (zahl) => regelsatz.kleinerBlind === zahl,
        (zahl) => onChange({ ...regelsatz, kleinerBlind: zahl, grosserBlind: zahl * 2 }),
      )}
      {chipreihe(
        t('poker.einsatz.grosserBlind'),
        bbStufen,
        (zahl) => regelsatz.grosserBlind === zahl,
        (zahl) => onChange({ ...regelsatz, grosserBlind: zahl }),
      )}
      {!regelsatzOk(regelsatz) && (
        <p className="hb-fehler">{t('poker.einsatz.ungueltig')}</p>
      )}
      <button
        className="hb-kn is-gold is-haupt is-breit spe-kn-unter"
        type="button"
        onClick={onClose}
        disabled={!regelsatzOk(regelsatz)}
      >
        {t('poker.einsatz.soSpielen')}
        <small>
          {tf('poker.einsatz.kurz', { einsatz: regelsatz.startJetons, blinds: blindsText(regelsatz) })}
        </small>
      </button>
    </HbBlatt>
  );
}

// ---------------------------------------------------------------------------
// Der Bildschirm
// ---------------------------------------------------------------------------

export function EasyPoker({
  startTisch,
  onBack,
}: {
  /** Tisch aus dem "Weiterspielen" des Hubs. Sonst faengt alles im Menue an. */
  startTisch?: string | null;
  onBack: () => void;
}): React.JSX.Element {
  const [tischId, setTischId] = useState<string | null>(startTisch ?? null);
  /**
   * Der Freundestisch, den ich aufgemacht habe — dort steht im Wartebereich
   * die Einladung (Code, Link, QR). Bis zum 28.11.2026 hiess das Feld
   * `eigenerTisch` und steuerte die Wettrennen-Regel der Tischlisten-Suche;
   * die Suche laeuft jetzt ueber die Schlange des Servers.
   */
  const [freundeTisch, setFreundeTisch] = useState<string | null>(null);
  const [sucht, setSucht] = useState(false);
  const [aktiv, setAktiv] = useState<number | null>(null);
  const [name, setName] = useState(gelesenerName);
  const [sitzeWahl, setSitzeWahl] = useState(2);
  const [fehler, setFehler] = useState<string | null>(null);
  const [regelnOffen, setRegelnOffen] = useState(false);
  /**
   * Die Spielarten des Moduls (Locker, Abend, Hoch) als Karten. Quick-Play
   * sucht in der gewaehlten; Bots und Freunde nehmen sie auch — oder den
   * eigenen Einsatz aus dem Blatt („Eigene Regeln"), solange einer gesetzt ist.
   */
  const spielartwahl = useSpielarten('easypoker');
  const art = spielartwahl.gewaehlt;
  const [eigenerEinsatz, setEigenerEinsatz] = useState<PokerRegeln | null>(null);
  const regelsatz: PokerRegeln | null = eigenerEinsatz ?? einsatzAus(art);
  const setRegelsatz = setEigenerEinsatz;
  const [broJetons, setBroJetons] = useState<number | null>(null);
  const [tischEinsatz, setTischEinsatz] = useState<PokerRegeln | null>(null);
  /** Das Einsatzblatt hängt am Menü. */
  const [einsatzOffen, setEinsatzOffen] = useState(false);
  /** Angetippte eigene Karte — sie hebt sich an, damit man sie besser sieht. */
  const [gehobeneKarte, setGehobeneKarte] = useState<number | null>(null);
  /**
   * Five Card Draw: zum Tauschen markierte Karten, mit dem Tausch, zu dem sie
   * gehoeren (Hand und Abschnitt). Kein Effekt zum Leeren: Der Hook stuende
   * hinter den fruehen Returns, und ein Schluessel tut es ohne.
   */
  const [tauschMarke, setTauschMarke] = useState<{ schluessel: string; karten: readonly number[] }>({ schluessel: '', karten: [] });
  /** Das Setzblatt (Regler fuer den Bet-Betrag) liegt offen. */
  const [setzenOffen, setSetzenOffen] = useState(false);
  /**
   * Revision, bei der ich zuletzt eine Aktion abgeschickt habe.
   *
   * Solange keine neuere Sicht da ist, sind die Knoepfe gesperrt — sonst
   * provoziert ein stummer Knopf das Doppeltippen (DESIGN-DOKO,
   * "Rueckmeldung"). An die Revision gehaengt und nicht an den Inhalt: Treffen
   * zwei Sichten im selben Takt ein, fasst React sie zusammen, und eine
   * Zwischenstufe wird nie gerendert.
   */
  const [gesendetBei, setGesendetBei] = useState<number | null>(null);

  const tisch = useTable<EasyPokerSicht>(tischId, 'easypoker');
  const sicht = tisch.view?.view ?? null;
  const eigenerSitz = tisch.view?.seat ?? 0;
  const sitzeAmTisch = sicht?.sitze ?? tisch.table?.seats.map((platz) => platz.seat) ?? [0, 1];
  const revision = tisch.view?.revision ?? -1;

  useEffect(() => {
    if (gesendetBei !== null && revision !== gesendetBei) setGesendetBei(null);
  }, [revision, gesendetBei]);

  // Das Setzblatt schliesst, sobald der Zug nicht mehr bei mir liegt — sonst
  // staende es nach einem Timeout-Fold offen und setzte in eine fremde Runde.
  const binDran = sicht?.dran === (tisch.view?.seat ?? 0) && !sicht?.fertig;
  useEffect(() => {
    if (!binDran) setSetzenOffen(false);
  }, [binDran]);

  // -------------------------------------------------------------------------
  // Aktive Spieler
  // -------------------------------------------------------------------------

  // Auch im Wartebereich weiterzaehlen: Dort steht die Zahl noch einmal, und
  // eine eingefrorene Null waehrend der Suche sieht aus, als suchte man allein.
  useEffect(() => {
    if (sicht) return;
    let lebt = true;
    const hole = (): void => {
      void api
        .aktiveSpieler('easypoker')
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

  useEffect(() => {
    if (sicht) return;
    let lebt = true;
    void api
      .me()
      .then((konto) => {
        if (lebt) setBroJetons(konto.broJetons);
      })
      .catch(() => {
        /* Der Stand ist Beiwerk. Ohne ihn bleibt der Knopf, der Server prueft. */
      });
    return () => {
      lebt = false;
    };
  }, [sicht !== null, tischId]);

  useEffect(() => {
    if (!tischId || sicht) return;
    let lebt = true;
    void api
      .tableRules(tischId)
      .then((antwort) => {
        const s = antwort.config;
        if (
          lebt &&
          typeof s.startJetons === 'number' &&
          typeof s.kleinerBlind === 'number' &&
          typeof s.grosserBlind === 'number'
        ) {
          setTischEinsatz({
            startJetons: s.startJetons,
            kleinerBlind: s.kleinerBlind,
            grosserBlind: s.grosserBlind,
          });
        }
      })
      .catch(() => {});
    return () => {
      lebt = false;
    };
  }, [tischId, sicht !== null]);

  // -------------------------------------------------------------------------
  // Einstieg
  // -------------------------------------------------------------------------

  /**
   * Sofort spielen: eigener Tisch, freier Platz mit einem Bot besetzt.
   *
   * `visibility: 'on_request'` ist hier kein Detail. Ein oeffentlicher Tisch
   * stuende in der Lobbyliste, und wer gerade nach einem Menschen sucht,
   * landete mitten in einer laufenden Botpartie.
   */
  const sofortSpielen = useCallback(async (): Promise<void> => {
    setFehler(null);
    setSucht(true);
    if (!regelsatz) return;
    try {
      const { id } = await api.createTable({
        gameId: 'easypoker',
        config: { ...art?.config, ...regelsatz },
        seats: sitzeWahl,
        rounds: haendeFuer(sitzeWahl),
        visibility: 'on_request',
        fillWithBots: true,
      });
      setFreundeTisch(null);
      setTischId(id);
    } catch (err) {
      setSucht(false);
      setFehler(pokerFehler(err, t('poker.fehler.aufmachen')));
    }
  }, [sitzeWahl, regelsatz, art]);

  /**
   * Quick-Play: Mitspieler suchen — seit dem 28.11.2026 ueber die Schlange des
   * Servers in der gewaehlten Spielart, wie bei Farbduell.
   *
   * Bis dahin stand hier eine Suche ueber die Tischliste (offenen Tisch mit
   * gleichem Einsatz nehmen, sonst selbst einen aufmachen) samt
   * Wettrennen-Regel fuer zwei gleichzeitig aufgemachte Tische. Die Schlange
   * topft nach `variante`, also nach Einsatz, und fuellt nach 30 Sekunden mit
   * Bots auf — wer allein sucht, wartet nicht mehr bis zum Verfall.
   */
  const suche = useSchnellsuche('easypoker', (id) => {
    setFreundeTisch(null);
    setTischId(id);
  });

  /**
   * Mit Freunden: ein privater Tisch fuer sechs, im Wartebereich die
   * Einladung. Privat (`on_request`) statt oeffentlich: Ohne Tischliste
   * faende einen oeffentlichen Tisch ohnehin nur, wer den Code hat.
   */
  const freundeAufmachen = useCallback(async (): Promise<void> => {
    if (!regelsatz) return;
    setFehler(null);
    setSucht(true);
    try {
      const { id } = await api.createTable({
        gameId: 'easypoker',
        config: { ...art?.config, ...regelsatz },
        seats: ONLINE_SITZE,
        rounds: haendeFuer(ONLINE_SITZE),
        visibility: 'on_request',
      });
      setFreundeTisch(id);
      setTischId(id);
    } catch (err) {
      setSucht(false);
      setFehler(pokerFehler(err, t('poker.fehler.aufmachen')));
    }
  }, [regelsatz, art]);

  const brichAb = useCallback((): void => {
    const id = tischId;
    setSucht(false);
    setTischId(null);
    setFreundeTisch(null);
    if (id) void api.leaveTable(id).catch(() => {});
    if (startTisch) onBack();
  }, [tischId, startTisch, onBack]);

  const nochEineRunde = useCallback((): void => {
    if (startTisch) { onBack(); return; }
    setGesendetBei(null);
    setGehobeneKarte(null);
    setTischId(null);
    setFreundeTisch(null);
    setSucht(false);
  }, [startTisch, onBack]);

  // -------------------------------------------------------------------------
  // Name
  // -------------------------------------------------------------------------

  /** Den eigenen Namen einmal an die Partie reichen, sobald sie steht. */
  const nameGesendet = useRef<string | null>(null);
  useEffect(() => {
    if (!sicht || !tischId) return;
    const gewuenscht = name.trim();
    if (!gewuenscht || nameGesendet.current === `${tischId}:${gewuenscht}`) return;
    nameGesendet.current = `${tischId}:${gewuenscht}`;
    tisch.send({ typ: 'name', name: gewuenscht } satisfies Aktion);
  }, [sicht !== null, tischId, name]);

  const merkeName = (roh: string): void => {
    const gekuerzt = [...roh].slice(0, NAME_MAX).join('');
    setName(gekuerzt);
    try {
      window.localStorage.setItem(NAME_SCHLUESSEL, gekuerzt);
    } catch {
      /* Privater Modus: der Name gilt dann nur fuer diese Sitzung. */
    }
  };

  // -------------------------------------------------------------------------
  // Der Gewinn einer Hand, kurz eingeblendet
  // -------------------------------------------------------------------------

  const [flug, setFlug] = useState<{ id: number; betrag: number } | null>(null);
  const flugNr = useRef(0);
  const letztesErgebnis = useRef<string | null>(null);
  useEffect(() => {
    const marke = sicht?.ergebnis ? `${sicht.handNr}` : null;
    if (marke === null || marke === letztesErgebnis.current) {
      if (marke === null) letztesErgebnis.current = null;
      return;
    }
    letztesErgebnis.current = marke;
    const betrag = sicht?.ergebnis?.gewinn[eigenerSitz] ?? 0;
    const id = (flugNr.current += 1);
    setFlug({ id, betrag });
    const uhr = window.setTimeout(() => {
      setFlug((alt) => (alt && alt.id === id ? null : alt));
    }, 1900);
    return () => window.clearTimeout(uhr);
  }, [sicht?.ergebnis, sicht?.handNr, eigenerSitz]);

  const infoKnopf = (
    <button
      className="poker-info is-tisch"
      type="button"
      onClick={() => setRegelnOffen(true)}
      aria-label={t('poker.regelnNachlesen')}
    >
      <b aria-hidden="true">i</b>
      <span>{t('poker.info')}</span>
    </button>
  );
  /** Derselbe Knopf im Kopf des Spieleinstiegs: rund, 44 pt, wie der Zurück-Knopf. */
  const infoKnopfNeu = (
    <button className="hb-rund pk-info" type="button" onClick={() => setRegelnOffen(true)} aria-label={t('poker.regelnNachlesen')}>
      <b aria-hidden="true">i</b>
    </button>
  );

  // -------------------------------------------------------------------------
  // Hauptmenue
  // -------------------------------------------------------------------------

  /* Neuer Kartentisch (kartentisch/Kartentisch.tsx). Vor den fruehen Returns:
     Hook-Regel. */
  const [ktNeu] = useState(kartentischNeu);
  const ktSitze = sicht?.sitze ?? [];
  const ktSignale = new Map<number, SitzSignal>();
  for (const seat of ktSitze) {
    ktSignale.set(seat, {
      // Daumen hoch, wenn Jetons in die Mitte gehen (Blind, Mitgehen, Setzen).
      ansagen: sicht?.einsatz[seat] ?? 0,
      stiche: 0,
      zuruf: null,
      sieger: !!sicht?.ergebnis && sicht.ergebnis.gewinner.includes(seat),
    });
  }
  const ktHaltungen = useSitzHaltungen(ktSignale);
  const ktFiguren = figurenAmTisch(
    ktSitze.map((seat) => {
      const x = tisch.table?.seats.find((y) => y.seat === seat);
      // Bot heisst: kein Konto (eine kurze Bot-Uebernahme aendert die Figur nicht).
      return { seat, isBot: !x?.accountId, skin: x?.skin };
    }),
  );

  if (!tischId && suche.suchstand) {
    return (
      <SuchWarten
        gameId="easypoker"
        stand={suche.suchstand}
        unter={art ? `${t('poker.titel')} · ${spielartName('easypoker', art.id)}` : t('poker.titel')}
        akzent={AKZENT}
        onAbbrechen={suche.brichAb}
      />
    );
  }

  if (!tischId) {
    const einsatzDerArt = einsatzAus(art);
    const reicht = broJetons === null || regelsatz === null || broJetons >= regelsatz.startJetons;
    const startbar = regelsatz !== null && reicht && regelsatzOk(regelsatz) && !sucht;
    // Quick-Play spielt immer den Einsatz der Karte, nicht den eigenen: Die
    // Schlange topft nach Spielart, ein eigener Einsatz faende niemanden.
    const quickBar =
      einsatzDerArt !== null && (broJetons === null || broJetons >= einsatzDerArt.startJetons) && !suche.startet;
    const unterQuick = quickplayUnter('easypoker', art);

    /*
     * Spieleinstieg wie bei Farbduell (28.11.2026): Einsatz-Karten, darunter
     * Quick-Play in Gold, Gegen Bots und Mit Freunden in Blau, klein „Eigene
     * Regeln" (das Einsatzblatt). Die Liste der offenen Tische ist weg —
     * Robin: Tischlisten verwirren. Der Filz bleibt, wie er ist.
     */
    return (
      <SpielRahmen
        gameId="easypoker"
        titel={t('poker.titel')}
        unter={t('poker.unter')}
        akzent={AKZENT}
        onBack={onBack}
        rechts={infoKnopfNeu}
        uebersicht="easypoker"
        fuss={
          <>
            <button
              className="hb-kn is-gold is-haupt is-breit spe-kn-unter"
              type="button"
              data-einstieg="quickplay"
              onClick={() => {
                setFehler(null);
                void suche.starte(art?.config);
              }}
              disabled={!quickBar}
            >
              {t('einstieg.quickplay')}
              {unterQuick && <small>{unterQuick}</small>}
            </button>
            {/* Nebeneinander wie im Spieleinstieg der Lobby-Spiele: Die Karten darueber sind der Inhalt. */}
            <div className="hb-knopfreihe">
              <button
                className="hb-kn is-blau"
                type="button"
                data-einstieg="bots"
                onClick={() => void sofortSpielen()}
                disabled={!startbar}
              >
                {t('einstieg.bots')}
              </button>
              <button
                className="hb-kn is-blau"
                type="button"
                data-einstieg="freunde"
                onClick={() => void freundeAufmachen()}
                disabled={!startbar}
              >
                {t('einstieg.freunde')}
              </button>
            </div>
            <button type="button" className="spa-eigene" data-einstieg="eigene" onClick={() => setEinsatzOffen(true)}>
              {t('einstieg.eigeneRegeln')}
            </button>
            <p className="hb-klein">{tf('poker.warten.aktiv', { n: aktiv ?? '…' })}</p>
          </>
        }
      >
        <p className="pk-guthaben" aria-label={`${broJetons ?? '…'} BroJetons`}>
          <span className="poker-jeton-zeichen" aria-hidden="true" />
          <strong>{broJetons ?? '…'}</strong>
          <em>BroJetons</em>
        </p>
        {!reicht && regelsatz && (
          <p className="hb-fehler">{tf('poker.menue.fehltJetons', { n: regelsatz.startJetons })}</p>
        )}
        {fehler && <p className="hb-fehler">{fehler}</p>}
        {suche.fehler && <p className="hb-fehler">{t(suche.fehler)}</p>}
        {spielartwahl.spielarten && spielartwahl.spielarten.length > 0 && (
          <SpielAbschnitt titel={t('poker.menue.einsatz')}>
            <SpielartKarten
              gameId="easypoker"
              // Unter den Karten stehen noch Name und Spielerzahl: eine Reihe,
              // die nicht in die freie Höhe wächst (sonst rollte der Einstieg).
              reihe
              spielarten={spielartwahl.spielarten}
              gewaehlt={eigenerEinsatz ? null : (art?.id ?? null)}
              onWahl={(id) => {
                setEigenerEinsatz(null);
                spielartwahl.waehle(id);
              }}
              // Poker zieht BroJetons ein — das gehoert auf die Karte.
              hinweis={(a) => {
                const e = einsatzAus(a);
                return e ? tf('einstieg.kostet', { n: e.startJetons }) : null;
              }}
            />
            {eigenerEinsatz && (
              <div className="hb-liste">
                <button type="button" className="spe-zeile" onClick={() => setEinsatzOffen(true)}>
                  <span>
                    <strong>{t('poker.menue.eigenerEinsatz')}</strong>
                    <small>
                      {tf('poker.einsatz.lang', { einsatz: eigenerEinsatz.startJetons, blinds: blindsText(eigenerEinsatz) })}
                    </small>
                  </span>
                  <span className="hb-pf" aria-hidden="true">
                    ›
                  </span>
                </button>
              </div>
            )}
          </SpielAbschnitt>
        )}
        <SpielAbschnitt titel={t('poker.menue.name')}>
          <input
            className="hb-feld"
            type="text"
            inputMode="text"
            enterKeyHint="done"
            maxLength={NAME_MAX}
            placeholder={t('poker.menue.namePlatzhalter')}
            aria-label={t('poker.menue.nameAmTisch')}
            value={name}
            onChange={(e) => merkeName(e.target.value)}
          />
        </SpielAbschnitt>
        <SpielAbschnitt
          titel={t('poker.menue.spieler')}
          zusatz={
            sitzeWahl === 2
              ? t('poker.menue.gegenComputer')
              : tf('poker.menue.mitComputern', { n: sitzeWahl - 1 })
          }
        >
          <SpielWahl name={t('poker.menue.spielerzahl')} werte={SITZ_WAHL} wert={sitzeWahl} onWahl={setSitzeWahl} />
        </SpielAbschnitt>
        {einsatzOffen && regelsatz && (
          <Einsatzblatt
            regelsatz={regelsatz}
            spielarten={spielartwahl.spielarten ?? []}
            onChange={setRegelsatz}
            onClose={() => setEinsatzOffen(false)}
          />
        )}
        {regelnOffen && <Regelblatt onClose={() => setRegelnOffen(false)} />}
      </SpielRahmen>
    );
  }

  // -------------------------------------------------------------------------
  // Wartebereich
  // -------------------------------------------------------------------------

  if (!sicht) {
    if (tisch.table?.status !== 'waiting') {
      return <TischVerbindet fehler={tisch.error} erneut={tisch.reconnect} zurueck={brichAb} />;
    }
    const plaetze = tisch.table?.seats ?? [];
    const besetzt = plaetze.filter((platz) => platz.accountId).length;
    const mitspieler = plaetze.filter((platz) => platz.accountId || platz.isBot).length;
    const frei = plaetze.filter((platz) => !platz.accountId && !platz.isBot);
    const gesamt = plaetze.length || ONLINE_SITZE;
    const startKnopf = tisch.status === 'open' && frei.length > 0 && mitspieler >= 2;
    const auffuellen = tisch.status === 'open' && frei.length > 0;
    return (
      <SpielRahmen
        gameId="easypoker"
        titel={t('poker.warten.titel')}
        unter={
          (tisch.status === 'open'
            ? tf('poker.warten.besetzt', { besetzt, gesamt })
            : t('poker.warten.verbindung')) +
          (tischEinsatz
            ? tf('poker.warten.einsatz', {
                einsatz: tischEinsatz.startJetons,
                blinds: blindsText(tischEinsatz),
              })
            : '')
        }
        akzent={AKZENT}
        onBack={brichAb}
        zurueckText={t('poker.warten.abbrechen')}
        rechts={infoKnopfNeu}
        fuss={
          startKnopf || auffuellen ? (
            <>
              {/* Ab zwei Menschen muss niemand auf sechs auffuellen: Der Tisch
                  schrumpft serverseitig auf die Besetzten und legt los. */}
              {startKnopf && (
                <button className="hb-kn is-gold is-haupt is-breit spe-kn-unter" type="button" onClick={() => tisch.startNow()}>
                  {t('poker.warten.starten')}
                  <small>{tf('poker.warten.startenUnter', { n: mitspieler })}</small>
                </button>
              )}
              {auffuellen && (
                <button
                  // Der eine goldene Knopf je Ansicht: Gibt es kein „Jetzt starten", ist es dieser.
                  className={`hb-kn ${startKnopf ? 'is-blau' : 'is-gold is-haupt'} is-breit spe-kn-unter`}
                  type="button"
                  onClick={() => frei.forEach((platz) => tisch.addBot(platz.seat))}
                >
                  {t('poker.warten.auffuellen')}
                  <small>{t('poker.warten.auffuellenUnter')}</small>
                </button>
              )}
            </>
          ) : undefined
        }
      >
        {plaetze.length > 0 && (
          <SpielAbschnitt titel={t('poker.warten.plaetze')}>
            <ul className="hb-liste">
              {plaetze.map((platz) => {
                const leer = !platz.accountId && !platz.isBot;
                return (
                  <li key={platz.seat} className={`spe-zeile${leer ? ' is-leer' : ''}`}>
                    <span>
                      <strong>{platz.displayName || t(platz.isBot ? 'poker.warten.computer' : 'poker.warten.frei')}</strong>
                    </span>
                  </li>
                );
              })}
            </ul>
          </SpielAbschnitt>
        )}
        {freundeTisch === tischId && <Einladung spiel="easypoker" tischId={tischId} neu />}
        <GastHinweis sitze={plaetze} className="hb-klein pk-mitte" />
        <div className="poker-punkte-lauf pk-lauf" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <p className="hb-klein pk-mitte">{tf('poker.warten.aktiv', { n: aktiv ?? '…' })}</p>
        {regelnOffen && <Regelblatt onClose={() => setRegelnOffen(false)} />}
      </SpielRahmen>
    );
  }

  // Die Plattform hat abgebrochen, das Modul weiss davon nichts: kein Sieger,
  // und jeder weitere Zug wuerde abgelehnt. Gezaehlt werden hier Haende, keine
  // Runden, deshalb steht keine Zahl da.
  const ende = partieEnde(tisch.view, sicht.fertig, tisch.table);
  if (ende.abgebrochen && tisch.view) {
    return (
      <AbbruchEnde
        view={tisch.view}
        party={tisch.party}
        table={tisch.table}
        grund={ende.grund}
        onLeave={onBack}
      />
    );
  }

  // -------------------------------------------------------------------------
  // Tisch
  // -------------------------------------------------------------------------

  const meinZug = sicht.dran === eigenerSitz && !sicht.fertig;
  const wartet = gesendetBei !== null;
  /*
   * Die erlaubten Zuege kommen aus der Nachrichtenhuelle und sind dort
   * bewusst untypisiert (jedes Spiel hat andere). Der Umweg ueber `unknown`
   * ist deshalb kein Trick, sondern die Stelle, an der aus einer
   * Plattformnachricht eine Poker-Aktion wird.
   */
  const erlaubt = (tisch.view?.legalActions ?? []) as unknown as Aktion[];
  const findeZug = (typ: Aktion['typ']): Aktion | undefined =>
    erlaubt.find((zug) => zug.typ === typ);

  const schicke = (zug: Aktion | undefined): void => {
    if (!zug || !meinZug || wartet) return;
    setGesendetBei(revision);
    tisch.send(zug);
  };

  /**
   * Bet oeffnet das Setzblatt, wenn es eine Spanne gibt — sonst (nur ein
   * moeglicher Betrag, etwa all-in) geht der Zug direkt raus wie bisher.
   */
  const setzZug = findeZug('setzen');
  const setzSpanne =
    setzZug && setzZug.typ === 'setzen' && setzZug.min !== undefined && setzZug.max !== undefined && setzZug.min < setzZug.max
      ? { min: setzZug.min, max: setzZug.max, vorschlag: setzZug.betrag }
      : null;
  const fuenf = sicht.modus === 'fuenf';
  const blackjack = sicht.modus === 'blackjack';
  /*
   * Ziehphase: Alle ziehen gleichzeitig, nicht nur wer `dran` ist. Ob ich
   * noch darf, sagt allein `legalActions` meines Sitzes (stehen ist dort
   * immer drin, solange ich nicht fertig bin).
   */
  const imZiehen = blackjack && sicht.strasse === 'ziehen' && erlaubt.some((zug) => zug.typ === 'stehen');
  const ziehZug = erlaubt.find((zug) => zug.typ === 'ziehen');
  const stehZug = erlaubt.find((zug) => zug.typ === 'stehen');
  const schickeImZiehen = (zug: Aktion | undefined): void => {
    if (!zug || !imZiehen || wartet) return;
    setGesendetBei(revision);
    tisch.send(zug);
  };
  const ichUeberkauft = blackjack && sicht.ueberkauft.includes(eigenerSitz);
  const ghost = sicht.modus === 'ghost';
  const shuffle = sicht.modus === 'shuffle';
  // Shuffle-Poker: „Weiter“ tippt jeder für sich; die Frist misst der Server (Schaupause).
  const weiterZug = erlaubt.find((zug) => zug.typ === 'weiter');
  const imMischen = shuffle && sicht.strasse === 'mischen';
  const geistDuell = sicht.ergebnis?.geist ?? null;
  // „Noch eine Runde?“ beantwortet jeder für sich, gleichzeitig — wie das Ziehen.
  const nachfrageJa = erlaubt.find((zug) => zug.typ === 'nochEine' && zug.ja);
  const nachfrageNein = erlaubt.find((zug) => zug.typ === 'nochEine' && !zug.ja);
  const antworte = (zug: Aktion | undefined): void => {
    if (!zug || wartet) return;
    setGesendetBei(revision);
    tisch.send(zug);
  };
  const imTausch = fuenf && sicht.strasse === 'tausch' && meinZug;
  /*
   * Die Auswahl gehoert zu genau einem Tausch: Sie gilt nur, solange Hand
   * und Abschnitt dieselben sind.
   */
  const tauschSchluessel = `${sicht.handNr}-${sicht.strasse}`;
  const tauschWahl = tauschMarke.schluessel === tauschSchluessel ? tauschMarke.karten : [];
  const tauscheKarte = (id: number): void =>
    setTauschMarke({
      schluessel: tauschSchluessel,
      karten: tauschWahl.includes(id)
        ? tauschWahl.filter((x) => x !== id)
        : tauschWahl.length < sicht.tauschMax ? [...tauschWahl, id] : tauschWahl,
    });
  /** Die Auswahl muss in `legalActions` stehen — der Server zaehlt jede erlaubte auf. */
  const tauschZug = erlaubt.find(
    (zug) =>
      zug.typ === 'tauschen' &&
      zug.karten.length === tauschWahl.length &&
      zug.karten.every((id) => tauschWahl.includes(id)),
  );

  const aufBet = (zug: Aktion | undefined): void => {
    if (!zug || !meinZug || wartet) return;
    if (setzSpanne) {
      setSetzenOffen(true);
      return;
    }
    schicke(zug);
  };

  const namenVon = (sitz: number): string =>
    sicht.namen[sitz] ||
    tisch.table?.seats.find((platz) => platz.seat === sitz)?.displayName ||
    (sitz === eigenerSitz ? t('poker.du') : tf('poker.platz', { nr: sitz + 1 }));

  const istBotVon = (sitz: number): boolean =>
    tisch.table?.seats.find((platz) => platz.seat === sitz)?.isBot ?? false;

  /** Karten, die zur gewerteten Kombination gehoeren — sie bekommen Gold. */
  const hervorgehoben = new Set<number>(
    (sicht.ergebnis && !sicht.ergebnis.durchAufgabe
      ? (sicht.ergebnis.gewinner.flatMap(
          (sitz) => sicht.ergebnis?.bewertung[sitz]?.karten ?? [],
        ) as Karte[])
      : []
    ).map((karte) => karte.id),
  );

  const ergebnis = sicht.ergebnis;
  const gegner = gegnerOrte(sitzeAmTisch, eigenerSitz);
  const dranName =
    sicht.dran === null
      ? ''
      : sicht.dran === eigenerSitz
        ? t('poker.duBistDran')
        : tf('poker.ueberlegt', { name: namenVon(sicht.dran) });

  return (
    <main
      className={`poker-buehne${ktNeu ? ' kt kt--poker' : ''}`}
      data-dran={meinZug ? 'ich' : 'gegner'}
      data-sitze={sitzeAmTisch.length}
    >
      {ktNeu && <KtRaum spiel="poker" />}
      {/* Der Filz ist gemalt und nicht geladen: zwei weiche Lichtkegel auf
          dunklem Gruen, dazu die Holzkante am Rand. Ein Bild waere hier
          hundert Kilobyte fuer eine Flaeche, die niemand ansieht. */}
      <div className="poker-filz" aria-hidden="true" />

      <header className="poker-kopf">
        <button
          className="poker-rund"
          type="button"
          onClick={onBack}
          aria-label={t('poker.verlassen')}
        >
          ←
        </button>
        <div className="poker-marke">
          <strong>
            <span>{t('poker.titel')}</span>
          </strong>
          <em>
            {fuenf && <>{t('poker.modus.fuenf')} · </>}
            {blackjack && <>{t('poker.modus.blackjack')} · </>}
            {ghost && <>{t('poker.modus.ghost')} · </>}
            {shuffle && <>{t('poker.modus.shuffle')} · </>}
            {tf('poker.kopf.hand', { nr: sicht.handNr, von: sicht.handMax })} · {t(fuenf && sicht.strasse === 'preflop' ? 'poker.strasse.vorTausch' : STRASSENWORT[sicht.strasse])} ·{' '}
            {sitzeAmTisch.length}
          </em>
        </div>
        <div className="poker-kopfstand" aria-label={t('poker.punktestand')}>
          <span className="poker-jeton-zeichen" aria-hidden="true" />
          <Jetonzahl wert={sicht.jetons[eigenerSitz] ?? 0} />
        </div>
        {infoKnopf}
      </header>

      {/*
       * Alles zwischen Kopfzeile und Aktionsleiste liegt auf EINER
       * Tischplatte: die Gegner um das Oval, das Brett in der Mitte, die
       * eigene Hand an der unteren Kante. Derselbe Aufbau wie am
       * Doppelkopftisch: dunkle Stube oben und unten, Filz dazwischen.
       */}
      <div
        className={`poker-tischflaeche${ktNeu ? ` doko-felt seats-${sitzeAmTisch.length}` : ''}`}
        data-sitze={sitzeAmTisch.length}
      >
      {ktNeu && <KtTisch spiel="poker" szene="stube" filz="/poker/filz.webp" />}
      {ktNeu &&
        gegner.map(({ sitz, ort }) => {
          const h = haltungVon(ktHaltungen, sitz);
          return (
            <KtFigur
              key={`fig-${sitz}`}
              slot={ktSlotVon(ort, sitzeAmTisch.length)}
              figur={ktFiguren.get(sitz) ?? 'basis'}
              haltung={h.haltung}
              anlass={h.anlass}
              zustand={{
                aktiv: sicht.dran === sitz,
                partei: null,
                weg: !sicht.imSpiel.includes(sitz),
                sieger: ktSignale.get(sitz)?.sieger ?? false,
              }}
            />
          );
        })}
      {gegner.map(({ sitz, ort }) => (
        <Fremdsitz
          key={sitz}
          ort={ort}
          ktSlot={ktNeu ? ktSlotVon(ort, sitzeAmTisch.length) : undefined}
          name={namenVon(sitz)}
          bot={istBotVon(sitz)}
          jetons={sicht.jetons[sitz] ?? 0}
          einsatz={sicht.einsatz[sitz] ?? 0}
          karten={sicht.fremdeKarten[sitz] ?? null}
          verdeckt={sicht.fremdeVerdeckt[sitz] ?? 0}
          gezogen={sicht.ergebnis?.blackjack?.gezogen[sitz]?.length ? 0 : (sicht.gezogenAnzahl[sitz] ?? 0)}
          gezogenOffen={sicht.ergebnis?.blackjack?.gezogen[sitz] ?? []}
          geber={sicht.geber === sitz}
          klein={sicht.kleinerSitz === sitz && sitzeAmTisch.length > 2}
          gross={sicht.grosserSitz === sitz}
          aktiv={sicht.dran === sitz}
          dabei={sicht.imSpiel.includes(sitz)}
          pleite={(sicht.jetons[sitz] ?? 0) <= 0 && !sicht.imSpiel.includes(sitz)}
          aktion={sicht.letzteAktion?.sitz === sitz ? sicht.letzteAktion : null}
          hervorgehoben={hervorgehoben}
          handNr={sicht.handNr}
          revision={revision}
        />
      ))}

      {/* --- Tischmitte --------------------------------------------------- */}
      <section className="poker-mitte">
        <div className="poker-topf" data-leer={sicht.topf === 0 || undefined}>
          <span>{t('poker.topf')}</span>
          <b>
            <Jetonzahl wert={sicht.topf} />
          </b>
          {ghost && sicht.uebertrag > 0 && !geistDuell && (
            <em className="poker-geisterpot">{tf('poker.geist.pot', { n: sicht.uebertrag })}</em>
          )}
        </div>

        {/* Shuffle-Poker: Alle Handkarten fliegen in die Mitte, werden gemischt und neu verteilt.
            Einmal je Hand — die Animation endet unsichtbar und hängt am Schlüssel der Hand. */}
        {shuffle && sicht.gemischt && sicht.strasse === 'preflop' && (
          <div className="poker-mischen" key={`misch-${sicht.handNr}`} aria-hidden="true">
            {Array.from({ length: sicht.imSpiel.length * 2 }, (_, i) => (
              <span className="poker-mischen-karte" key={i} style={{ '--i': i, '--n': sicht.imSpiel.length * 2 } as React.CSSProperties}>
                <Kartenruecken />
              </span>
            ))}
          </div>
        )}

        {/* Ghost Hold'em: der Geist sitzt mit am Tisch — zwei Rückseiten, beim Duell dreht er sie um. */}
        {ghost && (sicht.geistVerdeckt > 0 || geistDuell) && (
          <div className="poker-geist" data-ausgang={geistDuell?.ausgang}>
            <span className="poker-geist-name">👻 {t('poker.geist.name')}</span>
            <div className="poker-geist-karten">
              {geistDuell
                ? geistDuell.karten.map((karte, i) => (
                    <span className="poker-geist-dreh" key={`g-${sicht.handNr}-${karte.id}`} style={{ '--poker-dreh-ab': `${i * 260}ms` } as React.CSSProperties}>
                      <Spielkarte karte={karte} verzoegerung={0} />
                    </span>
                  ))
                : Array.from({ length: sicht.geistVerdeckt }, (_, i) => <Kartenruecken key={`gv-${i}`} />)}
            </div>
            {geistDuell && <b className="poker-geist-kombi">{kombination(geistDuell.bewertung.kategorie)}</b>}
          </div>
        )}

        {/* Five Card Draw hat kein Brett — dort stuende eine Reihe leerer Plaetze, die nie gefuellt wird. */}
        {!fuenf && <div className="poker-brett">
          {Array.from({ length: 5 }, (_, platz) => {
            const karte = sicht.brett[platz];
            if (!karte) return <LeererPlatz key={`leer-${platz}`} />;
            return (
              <Spielkarte
                key={karte.id}
                karte={karte}
                hervor={hervorgehoben.has(karte.id)}
                verzoegerung={platz < 3 ? platz * 110 : 0}
              />
            );
          })}
        </div>}

        {ergebnis ? (
          <Ergebnisband
            ergebnis={ergebnis}
            eigenerSitz={eigenerSitz}
            fertig={sicht.fertig}
            siegerName={ktNeu || blackjack ? namenVon : undefined}
          />
        ) : (
          /*
             Zwei Zeilen, weil es zwei Fragen sind: "Was habe ich?" und "Wer
             ist dran?". Der erste Anlauf zeigte nur eine — sobald der Flop
             lag, verdraengte die Handstaerke den Zughinweis, und wer nicht
             auf die Knopfleiste sah, wusste nicht mehr, ob er wartet.
          */
          <p className="poker-hinweis">
            {sicht.meineStaerke && (
              <b>{kombination(sicht.meineStaerke.kategorie)}</b>
            )}
            {sicht.meinBlackjack && (
              <b className="poker-bj-wert" data-bust={sicht.meinBlackjack.bust || undefined}>
                {sicht.meinBlackjack.natuerlich
                  ? t('poker.bj.natuerlich')
                  : tf('poker.bj.wert', { wert: sicht.meinBlackjack.wert })}
              </b>
            )}
            <span>
              {imMischen
                ? weiterZug ? t('poker.shuffle.hinweis') : t('poker.shuffle.wartet')
                : ichUeberkauft
                ? t('poker.bj.ueberkauft')
                : imZiehen
                  ? t('poker.bj.hinweis')
                  : sicht.strasse === 'ziehen'
                    ? t('poker.bj.andereZiehen')
                    : imTausch
                      ? tf('poker.tausch.hinweis', { max: sicht.tauschMax })
                      : meinZug ? t('poker.duBistDran') : dranName || t('poker.wirdGezeigt')}
            </span>
          </p>
        )}
      </section>

      {/* --- Eigener Sitz -------------------------------------------------- */}
      <section className="poker-sitz is-ich" data-aktiv={meinZug || undefined} data-fuenf={fuenf || undefined}>
        <Einsatzmarke betrag={sicht.einsatz[eigenerSitz] ?? 0} />
        <div className="poker-sitz-text">
          <span className="poker-sitz-name">
            {ktNeu && <KtEigenesBild figur={ktFiguren.get(eigenerSitz) ?? 'basis'} aktiv={meinZug} klein />}
            {namenVon(eigenerSitz)}
            {sicht.geber === eigenerSitz && <b className="poker-knopfmarke">{t('poker.marke.geber')}</b>}
            {sicht.kleinerSitz === eigenerSitz && sitzeAmTisch.length > 2 && (
              <b className="poker-knopfmarke">SB</b>
            )}
            {sicht.grosserSitz === eigenerSitz && <b className="poker-knopfmarke">BB</b>}
          </span>
        </div>
        <div className="poker-hand" data-tausch={imTausch || undefined}>
          {sicht.meineKarten.map((karte, i) => (
            <Spielkarte
              // Mit der Karte im Schluessel: Eine getauschte Karte wird neu gegeben und fliegt ein.
              key={fuenf ? `${sicht.handNr}-${i}-${karte.id}` : `${sicht.handNr}-${i}`}
              karte={karte}
              hervor={hervorgehoben.has(karte.id)}
              gehoben={imTausch ? tauschWahl.includes(karte.id) : gehobeneKarte === karte.id}
              verzoegerung={i * 110}
              onClick={() =>
                imTausch ? tauscheKarte(karte.id) : setGehobeneKarte((alt) => (alt === karte.id ? null : karte.id))
              }
            />
          ))}
          {/* Gezogene Karten zählen nur für Blackjack: abgesetzt neben der Hand. */}
          {sicht.meineGezogen.map((karte) => (
            <span className="poker-gezogen" key={`z-${sicht.handNr}-${karte.id}`}>
              <Spielkarte karte={karte} verzoegerung={0} />
            </span>
          ))}
        </div>
        {flug && (
          <span className="poker-flug" key={flug.id} data-plus={flug.betrag >= 0 || undefined}>
            {flug.betrag >= 0 ? '+' : '−'}
            {Math.abs(flug.betrag)}
          </span>
        )}
      </section>
      </div>

      {/* --- Aktionen ------------------------------------------------------ */}
      {imMischen && weiterZug ? (
        <footer className="poker-aktionen poker-tauschleiste" data-an={!wartet ? 'true' : undefined}>
          <button type="button" className="poker-tauschknopf" disabled={wartet} onClick={() => antworte(weiterZug)}>
            {t('poker.shuffle.weiter')}
          </button>
        </footer>
      ) : imZiehen ? (
        <footer className="poker-aktionen poker-ziehleiste" data-an={!wartet ? 'true' : undefined}>
          <button type="button" className="poker-tauschknopf" disabled={wartet || !ziehZug} onClick={() => schickeImZiehen(ziehZug)}>
            {t('poker.bj.ziehen')}
          </button>
          <button type="button" className="poker-tauschknopf poker-stehknopf" disabled={wartet || !stehZug} onClick={() => schickeImZiehen(stehZug)}>
            {t('poker.bj.stehen')}
          </button>
        </footer>
      ) : imTausch ? (
        <footer className="poker-aktionen poker-tauschleiste" data-an={!wartet ? 'true' : undefined}>
          <button
            type="button"
            className="poker-tauschknopf"
            disabled={wartet || !tauschZug}
            onClick={() => schicke(tauschZug)}
          >
            {tauschWahl.length === 0 ? t('poker.tausch.behalten') : tf('poker.tausch.knopf', { n: tauschWahl.length })}
          </button>
        </footer>
      ) : (
      <footer className="poker-aktionen" data-an={meinZug && !wartet ? 'true' : undefined}>
        <Aktionsknopf
          art="fold"
          wort={t('poker.zug.fold')}
          zug={findeZug('passen')}
          gesperrt={!meinZug || wartet}
          onClick={schicke}
        />
        <Aktionsknopf
          art="check"
          wort={t('poker.zug.check')}
          zug={findeZug('schieben')}
          gesperrt={!meinZug || wartet}
          onClick={schicke}
        />
        <Aktionsknopf
          art="call"
          wort={t('poker.zug.call')}
          zug={findeZug('mitgehen')}
          gesperrt={!meinZug || wartet}
          onClick={schicke}
        />
        <Aktionsknopf
          art="bet"
          wort={t(sicht.zuZahlen > 0 ? 'poker.zug.erhoehen' : 'poker.zug.bet')}
          zug={setzZug}
          gesperrt={!meinZug || wartet}
          onClick={aufBet}
        />
      </footer>
      )}

      {setzenOffen && setzSpanne && (
        <Setzblatt
          spanne={setzSpanne}
          topf={sicht.topf}
          zuZahlen={sicht.zuZahlen}
          onClose={() => setSetzenOffen(false)}
          onSetzen={(betrag) => {
            setSetzenOffen(false);
            schicke({ typ: 'setzen', betrag });
          }}
        />
      )}

      {tisch.error && <div className="poker-fehlerpille">{tisch.error}</div>}
      {tisch.status !== 'open' && <div className="poker-funk">{t('poker.verbindung')}</div>}

      {regelnOffen && <Regelblatt onClose={() => setRegelnOffen(false)} />}

      {/* Auswertung am Handende: alle offenen Blätter, Sieger, bei Blackjack und Geist mit eigenem Ablauf. */}
      {ergebnis && (!ergebnis.durchAufgabe || ergebnis.geist) && !sicht.fertig && (
        <Auswertung
          key={`auswertung-${sicht.handNr}`}
          ergebnis={ergebnis}
          brett={sicht.brett}
          eigenerSitz={eigenerSitz}
          namenVon={namenVon}
        />
      )}

      {ghost && sicht.strasse === 'nachfrage' && !sicht.fertig && (
        <div className="poker-ende">
          <div className="poker-ende-blatt">
            <h2>{t('poker.geist.nachfrageTitel')}</h2>
            <p className="poker-ende-text">{tf('poker.geist.nachfrageText', { n: sicht.uebertrag })}</p>
            {nachfrageJa ? (
              <>
                <button className="poker-hauptknopf" type="button" disabled={wartet} onClick={() => antworte(nachfrageJa)}>
                  <span>{t('poker.geist.ja')}</span>
                </button>
                <button className="poker-textknopf" type="button" disabled={wartet} onClick={() => antworte(nachfrageNein)}>
                  {t('poker.geist.nein')}
                </button>
              </>
            ) : (
              <p className="poker-ende-text">{t('poker.geist.wartet')}</p>
            )}
          </div>
        </div>
      )}

      {sicht.fertig && (
        <div className="poker-ende">
          <div className="poker-ende-blatt">
            <h2>
              {t(
                sicht.sieger === null
                  ? 'poker.ende.unentschieden'
                  : sicht.sieger === eigenerSitz
                    ? 'poker.ende.gewonnen'
                    : 'poker.ende.verloren',
              )}
            </h2>
            <ol className="poker-ende-liste">
              {sitzeAmTisch
                .slice()
                .sort((a, b) => (sicht.jetons[b] ?? 0) - (sicht.jetons[a] ?? 0))
                .map((sitz) => (
                  <li key={sitz} data-mein={sitz === eigenerSitz || undefined}>
                    <span>{namenVon(sitz)}</span>
                    <b>{sicht.jetons[sitz] ?? 0}</b>
                  </li>
                ))}
            </ol>
            {sicht.verfallen > 0 && <p className="poker-ende-text">{tf('poker.geist.verfallen', { n: sicht.verfallen })}</p>}
            <p className="poker-ende-text">
              {tf('poker.ende.text', { nr: sicht.handNr, von: sicht.handMax, jetons: sicht.startJetons })}
            </p>
            <button className="poker-hauptknopf" type="button" onClick={nochEineRunde}>
              <span>{t('poker.ende.nochmal')}</span>
            </button>
            <button className="poker-textknopf" type="button" onClick={onBack}>
              {t('poker.ende.zurueck')}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------

/** Der Einsatz eines Sitzes in dieser Strasse, als Jetonmarke am Tischrand. */
function Einsatzmarke({ betrag }: { betrag: number }): React.JSX.Element | null {
  if (betrag <= 0) return null;
  return (
    <span className="poker-einsatz">
      <span className="poker-jeton-zeichen" aria-hidden="true" />
      {betrag}
    </span>
  );
}

/**
 * Ein fremder Sitz auf dem Oval.
 *
 * Klein und absolut gesetzt, damit fuenf davon um die Brettkarten herum
 * passen. Der eigene Sitz bleibt unten gross — dort liest man die Hand.
 */
function Fremdsitz({
  ktSlot,
  ort,
  name,
  bot,
  jetons,
  einsatz,
  karten,
  verdeckt,
  gezogen,
  gezogenOffen,
  geber,
  klein,
  gross,
  aktiv,
  dabei,
  pleite,
  aktion,
  hervorgehoben,
  handNr,
  revision,
}: {
  /** Neuer Kartentisch: Platz an der fernen Kante (Pinguin dahinter als KtFigur). */
  ktSlot?: Slot;
  ort: GegnerOrt;
  name: string;
  bot: boolean;
  jetons: number;
  einsatz: number;
  karten: Karte[] | null;
  verdeckt: number;
  /** Blackjack-Poker: verdeckt gezogene Karten — nur die Anzahl, als Rückseiten. */
  gezogen: number;
  /** Beim Zeigen liegen sie offen. */
  gezogenOffen: Karte[];
  geber: boolean;
  klein: boolean;
  gross: boolean;
  aktiv: boolean;
  dabei: boolean;
  pleite: boolean;
  aktion: LetzteAktion | null;
  hervorgehoben: Set<number>;
  handNr: number;
  revision: number;
}): React.JSX.Element {
  return (
    <section
      className={`poker-sitz is-fremd${ktSlot ? ` kt-platz kt-poker-platz kt-at-${ktSlot}` : ''}`}
      data-ort={ort}
      data-aktiv={aktiv || undefined}
      data-raus={!dabei || undefined}
      data-pleite={pleite || undefined}
    >
      <div className="poker-sitz-karten">
        {karten
          ? karten.map((karte) => (
              <Spielkarte key={karte.id} karte={karte} hervor={hervorgehoben.has(karte.id)} />
            ))
          : Array.from({ length: verdeckt }, (_, i) => (
              <Kartenruecken key={`${handNr}-${i}`} verzoegerung={i * 70} />
            ))}
        {Array.from({ length: gezogen }, (_, i) => (
          <Kartenruecken key={`${handNr}-z${i}`} verzoegerung={0} />
        ))}
        {gezogenOffen.map((karte) => (
          <Spielkarte key={`z-${karte.id}`} karte={karte} />
        ))}
      </div>
      <div className="poker-sitz-text">
        <span className="poker-sitz-name">
          {name}
          {bot && <em> · CPU</em>}
          {geber && <b className="poker-knopfmarke">{t('poker.marke.geberKurz')}</b>}
          {klein && <b className="poker-knopfmarke">SB</b>}
          {gross && <b className="poker-knopfmarke">BB</b>}
        </span>
        <span className="poker-sitz-stand">
          <span className="poker-jeton-zeichen" aria-hidden="true" />
          <Jetonzahl wert={jetons} />
        </span>
      </div>
      {/* Neuer Tisch: „am Zug" ausgeschrieben unter dem Goldschild (codex-Pruefung). */}
      {ktSlot && aktiv && <em className="kt-amzug">{t('tisch.amZug')}</em>}
      <Einsatzmarke betrag={einsatz} />
      {aktion && (
        <span className="poker-sprechblase" key={`${handNr}-${aktion.art}-${revision}`}>
          {aktion.art === 'tauschen'
            ? aktion.anzahl ? tf('poker.zug.tauschtN', { n: aktion.anzahl }) : t('poker.zug.behaelt')
            : aktion.art === 'ziehen' && aktion.anzahl
              ? tf('poker.zug.ziehtN', { n: aktion.anzahl })
              : t(AKTIONSWORT[aktion.art])}
          {aktion.betrag ? ` ${aktion.betrag}` : ''}
        </span>
      )}
    </section>
  );
}

/**
 * Eine der vier Schaltflaechen.
 *
 * Sie steht IMMER da, auch wenn sie gerade nicht geht — das ist der ganze
 * Sinn einer festen Vierer-Leiste: Der Daumen lernt eine Stelle, nicht eine
 * wechselnde Reihenfolge. Was moeglich ist, leuchtet; der Rest liegt blass
 * daneben.
 *
 * Der Betrag kommt aus der erlaubten Aktion und wird hier nur angezeigt. Der
 * Bildschirm rechnet ihn nicht aus — er weiss nicht einmal, wie.
 */
function Aktionsknopf({
  art,
  wort,
  zug,
  gesperrt,
  onClick,
}: {
  art: 'fold' | 'check' | 'call' | 'bet';
  wort: string;
  zug: Aktion | undefined;
  gesperrt: boolean;
  onClick: (zug: Aktion | undefined) => void;
}): React.JSX.Element {
  const moeglich = zug !== undefined && !gesperrt;
  const betrag = zug && 'betrag' in zug ? zug.betrag : null;
  return (
    <button
      className="poker-aktion"
      data-art={art}
      data-moeglich={moeglich || undefined}
      type="button"
      /*
       * KEIN `disabled`.
       *
       * Safari zeichnet deaktivierte Knoepfe von sich aus blasser, und dann
       * haengt das Aussehen der Leiste am Browser statt am Blatt — dieselbe
       * Falle wie bei den Mememory-Karten. Ob ein Tipp zaehlt, entscheidet
       * `onClick`.
       */
      aria-disabled={!moeglich || undefined}
      onClick={() => moeglich && onClick(zug)}
    >
      <span className="poker-aktion-wort">{wort}</span>
      <span className="poker-aktion-zahl">{betrag !== null ? betrag : ''}</span>
    </button>
  );
}

/** Der Ausgang einer Hand, waehrend die Karten noch liegen. */
function Ergebnisband({
  ergebnis,
  eigenerSitz,
  fertig,
  siegerName,
}: {
  ergebnis: HandErgebnis;
  eigenerSitz: number;
  fertig: boolean;
  /** Neuer Kartentisch: wer mit was gewonnen hat, wenn man selbst verliert. */
  siegerName?: (sitz: number) => string;
}): React.JSX.Element {
  const gewonnen = ergebnis.gewinner.includes(eigenerSitz);
  const geteilt = ergebnis.gewinner.length > 1;
  const kategorie = ergebnis.bewertung[eigenerSitz]?.kategorie;
  // codex-Pruefung: Beim verlorenen Showdown stand nur die eigene Hand da —
  // nicht, wer warum gewonnen hat.
  const sieger = ergebnis.gewinner[0];
  const siegerKategorie = sieger !== undefined ? ergebnis.bewertung[sieger]?.kategorie : undefined;
  const siegerZeile =
    siegerName && !gewonnen && !geteilt && !ergebnis.durchAufgabe && sieger !== undefined && siegerKategorie !== undefined
      ? tf('poker.band.siegerMit', { name: siegerName(sieger), kombi: kombination(siegerKategorie) })
      : null;

  return (
    <p
      className="poker-band"
      data-ton={geteilt ? 'geteilt' : gewonnen ? 'gut' : 'schlecht'}
      // Ein neuer Schluessel je Hand laesst die Einblendung neu laufen.
      key={`${ergebnis.topf}-${ergebnis.gewinner.join('-')}-${fertig}`}
    >
      <b>
        {geteilt
          ? t('poker.band.geteilt')
          : gewonnen
            ? tf('poker.band.gewonnen', { n: ergebnis.topf })
            : t('poker.band.verloren')}
      </b>
      <span>
        {ergebnis.durchAufgabe
          ? gewonnen
            ? t('poker.band.ausgestiegen')
            : t('poker.band.gefoldet')
          : kategorie
            ? tf('poker.band.duHattest', { kombi: kombination(kategorie) })
            : ''}
      </span>
      {siegerZeile && <span className="poker-band-sieger">{siegerZeile}</span>}
      {ergebnis.geist && (
        <span className="poker-band-sieger poker-band-geist" data-ausgang={ergebnis.geist.ausgang}>
          {ergebnis.geist.ausgang === 'spieler'
            ? t('poker.geist.geschlagen')
            : ergebnis.geist.ausgang === 'geist'
              ? tf('poker.geist.gewinnt', { n: ergebnis.geist.uebertragNeu })
              : tf('poker.geist.gleich', { n: ergebnis.geist.uebertragNeu })}
        </span>
      )}
      {ergebnis.blackjack && siegerName && (
        <span className="poker-band-sieger">
          {tf('poker.bj.haelften', {
            poker: ergebnis.blackjack.pokerSieger.map(siegerName).join(', '),
            bj: ergebnis.blackjack.blackjackSieger
              .map((s) => `${siegerName(s)} (${ergebnis.blackjack!.werte[s]?.natuerlich ? 'BJ' : ergebnis.blackjack!.werte[s]?.wert})`)
              .join(', '),
          })}
        </span>
      )}
    </p>
  );
}

/** Zählt nach einer Pause von 0 auf `bis` hoch — für den Blackjack-Wert in der Auswertung. */
function Hochzaehlen({ bis, abMs, dauerMs = 700 }: { bis: number; abMs: number; dauerMs?: number }): React.JSX.Element {
  const [wert, setWert] = useState(0);
  useEffect(() => {
    let rahmen = 0;
    const start = window.setTimeout(() => {
      const anfang = performance.now();
      const schritt = (jetzt: number): void => {
        const anteil = Math.min(1, (jetzt - anfang) / dauerMs);
        setWert(Math.round(bis * anteil));
        if (anteil < 1) rahmen = requestAnimationFrame(schritt);
      };
      rahmen = requestAnimationFrame(schritt);
    }, abMs);
    return () => {
      window.clearTimeout(start);
      cancelAnimationFrame(rahmen);
    };
  }, [bis, abMs, dauerMs]);
  return <>{wert}</>;
}

/**
 * Die Auswertung am Ende einer Hand (Tom, 05.12.2026: „dass man am Ende
 * nochmal alle Karten sieht, von denen die noch im Spiel sind … und auch die
 * Auswertung beim Blackjack und Ghost soll extra Animationen bekommen").
 *
 * Eine Tafel über dem Tisch: das Brett, darunter je Spieler im Showdown seine
 * Karten und seine Kombination, der Sieger golden. Blackjack-Poker dreht
 * danach die gezogenen Karten um und zählt die Werte hoch, dann die Teilung.
 * Geisterbro: Der Geist dreht um, dann das Duell. Die Zeiten passen zu
 * `AUSWERTUNG_MS` im Modul — wie lange die Tafel steht, sagt der Server.
 * Gerechnet wird hier nichts: Wer was gewinnt, steht im Ergebnis.
 */
function Auswertung({
  ergebnis,
  brett,
  eigenerSitz,
  namenVon,
}: {
  ergebnis: HandErgebnis;
  brett: Karte[];
  eigenerSitz: number;
  namenVon: (sitz: number) => string;
}): React.JSX.Element {
  const sitze = Object.keys(ergebnis.gezeigt).map(Number).sort((a, b) => a - b);
  const bj = ergebnis.blackjack;
  const geist = ergebnis.geist;
  const gewertet = new Set(Object.values(ergebnis.bewertung).flatMap((b) => b.karten.map((k) => k.id)));
  const siegerKarten = new Set(
    (bj?.pokerSieger ?? geist?.gegen ?? ergebnis.gewinner).flatMap((s) => ergebnis.bewertung[s]?.karten.map((k) => k.id) ?? []),
  );
  // Zeitplan (ms): Zeilen ab 0, Blackjack-Umdrehen ab 1600, Hochzählen ab 2200, Teilung ab 3800;
  // Geist dreht ab 1800, Duell ab 3400; normal steht der Sieger ab 1400.
  const schlussAb = bj ? 3800 : geist ? 3400 : 1400;
  const pokerSieger = bj?.pokerSieger ?? ergebnis.gewinner;
  const nameListe = (liste: readonly number[]): string => liste.map(namenVon).join(', ');
  const kombiVon = (s: number | undefined): string =>
    s !== undefined && ergebnis.bewertung[s] ? kombination(ergebnis.bewertung[s]!.kategorie) : '';

  return (
    <div className="poker-auswertung" role="status" aria-live="polite">
      <h3>{t('poker.auswertung.titel')}</h3>
      {brett.length > 0 && (
        <div className="poker-auswertung-brett">
          {brett.map((karte) => (
            <span key={karte.id} data-gewertet={siegerKarten.has(karte.id) || undefined}>
              <Spielkarte karte={karte} verzoegerung={0} />
            </span>
          ))}
        </div>
      )}
      <ul>
        {sitze.map((sitz, i) => {
          const wert = bj?.werte[sitz];
          const gezogen = bj?.gezogen[sitz] ?? [];
          const sieger = (bj ? [...bj.pokerSieger, ...bj.blackjackSieger] : geist ? geist.gegen : ergebnis.gewinner).includes(sitz);
          return (
            <li
              key={sitz}
              data-sieger={sieger || undefined}
              data-ich={sitz === eigenerSitz || undefined}
              style={{ '--zeile-ab': `${i * 220}ms`, '--sieger-ab': `${schlussAb}ms` } as React.CSSProperties}
            >
              <span className="poker-auswertung-name" data-du={sitz === eigenerSitz ? t('poker.auswertung.du') : undefined}>{namenVon(sitz)}</span>
              <span className="poker-auswertung-karten">
                {(ergebnis.gezeigt[sitz] ?? []).map((karte) => (
                  <span key={karte.id} data-gewertet={gewertet.has(karte.id) && siegerKarten.has(karte.id) ? true : undefined}>
                    <Spielkarte karte={karte} verzoegerung={0} />
                  </span>
                ))}
                {gezogen.map((karte, j) => (
                  <span className="poker-geist-dreh poker-auswertung-gezogen" key={`z-${karte.id}`} style={{ '--poker-dreh-ab': `${1600 + j * 260}ms` } as React.CSSProperties}>
                    <Spielkarte karte={karte} verzoegerung={0} />
                  </span>
                ))}
              </span>
              <span className="poker-auswertung-kombi">{kombiVon(sitz)}</span>
              {wert && (
                <b className="poker-auswertung-bj" data-bust={wert.bust || undefined}>
                  {wert.natuerlich ? 'BJ ' : ''}
                  <Hochzaehlen bis={wert.wert} abMs={2200} />
                </b>
              )}
            </li>
          );
        })}
        {geist && (
          <li className="poker-auswertung-geist" data-sieger={geist.ausgang === 'geist' || undefined} style={{ '--zeile-ab': `${sitze.length * 220}ms`, '--sieger-ab': `${schlussAb}ms` } as React.CSSProperties}>
            <span className="poker-auswertung-name">👻 {t('poker.geist.name')}</span>
            <span className="poker-auswertung-karten">
              {geist.karten.map((karte, j) => (
                <span className="poker-geist-dreh" key={`g-${karte.id}`} style={{ '--poker-dreh-ab': `${1800 + j * 320}ms` } as React.CSSProperties}>
                  <Spielkarte karte={karte} verzoegerung={0} />
                </span>
              ))}
            </span>
            <span className="poker-auswertung-kombi poker-auswertung-spaet" style={{ '--sieger-ab': '2600ms' } as React.CSSProperties}>
              {kombination(geist.bewertung.kategorie)}
            </span>
          </li>
        )}
      </ul>
      <div className="poker-auswertung-schluss" style={{ '--sieger-ab': `${schlussAb}ms` } as React.CSSProperties}>
        {bj ? (
          <>
            <p>{tf('poker.auswertung.halbPoker', { name: nameListe(bj.pokerSieger), kombi: kombiVon(bj.pokerSieger[0]) })}</p>
            <p>
              {tf('poker.auswertung.halbBj', {
                name: nameListe(bj.blackjackSieger),
                wert: bj.blackjackSieger[0] !== undefined && bj.werte[bj.blackjackSieger[0]]?.natuerlich
                  ? 'Blackjack'
                  : String(bj.werte[bj.blackjackSieger[0] ?? -1]?.wert ?? ''),
              })}
            </p>
          </>
        ) : geist ? (
          <p data-ausgang={geist.ausgang}>
            {geist.ausgang === 'spieler'
              ? tf('poker.auswertung.geistGeschlagen', { name: nameListe(geist.gegen) })
              : geist.ausgang === 'geist'
                ? t('poker.auswertung.geistGewinnt')
                : t('poker.auswertung.geistSplit')}
          </p>
        ) : (
          <p>{tf('poker.auswertung.potAn', { name: nameListe(pokerSieger), kombi: kombiVon(pokerSieger[0]) })}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Das Setzblatt: Betrag fuer "Bet" waehlen.
 *
 * Ein Blatt von unten (wie das Regelblatt), kein Feld auf dem Tisch — "der
 * Tisch ist heilig" (DESIGN-DOKO). Der Regler laeuft in Schritten des kleinen
 * Werts der Spanne, dazu vier Schnellwahlen: Min, halber Topf, Topf, All-in.
 * Jeder Schritt gibt einen kurzen Vibrationstick (wo das Geraet es kann) —
 * so fuehlt sich der Regler wie ein Chip-Stapel an, nicht wie ein Formular.
 */
function Setzblatt({
  spanne,
  topf,
  zuZahlen,
  onClose,
  onSetzen,
}: {
  spanne: { min: number; max: number; vorschlag: number };
  topf: number;
  zuZahlen: number;
  onClose: () => void;
  onSetzen: (betrag: number) => void;
}): React.JSX.Element {
  const [betrag, setBetrag] = useState(
    Math.min(Math.max(spanne.vorschlag, spanne.min), spanne.max),
  );

  const klemme = (wert: number): number =>
    Math.min(spanne.max, Math.max(spanne.min, Math.round(wert)));

  const waehle = (wert: number): void => {
    const neu = klemme(wert);
    if (neu !== betrag && typeof navigator !== 'undefined') navigator.vibrate?.(4);
    setBetrag(neu);
  };

  /** Schnellwahlen. "Topf" heisst: den Topf nachbauen (mitgehen + Topfgroesse). */
  const schnell: { name: string; wert: number }[] = [
    { name: t('poker.setzen.min'), wert: spanne.min },
    { name: t('poker.setzen.halberTopf'), wert: zuZahlen + Math.round(topf / 2) },
    { name: t('poker.setzen.topf'), wert: zuZahlen + topf },
    { name: t('poker.setzen.allIn'), wert: spanne.max },
  ];

  return (
    <div className="poker-blatt" onClick={onClose} role="presentation">
      <div className="poker-blatt-karte is-setzen" onClick={(e) => e.stopPropagation()} role="presentation">
        <h2>{t('poker.setzen.titel')}</h2>
        <p className="poker-setzen-betrag" aria-live="polite">
          <span className="poker-jeton-zeichen" aria-hidden="true" />
          <b>{betrag}</b>
        </p>
        <input
          className="poker-regler"
          type="range"
          min={spanne.min}
          max={spanne.max}
          step={1}
          value={betrag}
          onChange={(e) => waehle(Number(e.target.value))}
          aria-label={tf('poker.setzen.regler', { min: spanne.min, max: spanne.max })}
        />
        <p className="poker-regler-enden" aria-hidden="true">
          <span>{spanne.min}</span>
          <span>{spanne.max}</span>
        </p>
        <div className="poker-schnellwahl" role="group" aria-label={t('poker.setzen.schnellwahl')}>
          {schnell.map(({ name, wert }) => {
            const ziel = klemme(wert);
            return (
              <button
                key={name}
                type="button"
                className="poker-schnellknopf"
                data-an={ziel === betrag || undefined}
                onClick={() => waehle(wert)}
              >
                {name}
              </button>
            );
          })}
        </div>
        <button className="poker-hauptknopf" type="button" onClick={() => onSetzen(betrag)}>
          <span>
            {tf(zuZahlen > 0 ? 'poker.setzen.knopfErhoehen' : 'poker.setzen.knopf', { n: betrag })}
          </span>
          {betrag === spanne.max && <em>{t('poker.setzen.allInKlein')}</em>}
        </button>
        <button className="poker-textknopf" type="button" onClick={onClose}>
          {t('poker.setzen.abbrechen')}
        </button>
      </div>
    </div>
  );
}

/**
 * Das Regelblatt.
 *
 * Alles, was eine Erklaerung braucht, kommt als Blatt von unten und nicht als
 * Text auf dem Tisch (DESIGN-DOKO: "Der Tisch ist heilig"). Tipp auf den
 * Hintergrund schliesst.
 */
function Regelblatt({ onClose }: { onClose: () => void }): React.JSX.Element {
  // Das fette „fünf" steht als Lücke im Satz, damit jede Sprache ihre eigene
  // Wortstellung behält und das Wort trotzdem hervorgehoben bleibt.
  const [zielVor, zielNach] = t('poker.regeln.ziel.text').split('{fuenf}');
  const zug = (wort: string, text: string): React.JSX.Element => (
    <li>
      <b>{t(wort)}</b> - {t(text)}
    </li>
  );
  const inhalt = (
    <>
        <h3>{t('poker.regeln.ziel')}</h3>
        <p>
          {zielVor}
          <b>{t('poker.regeln.ziel.fuenf')}</b>
          {zielNach}
        </p>

        <h3>{t('poker.regeln.blinds')}</h3>
        <p>{t('poker.regeln.blinds.text')}</p>

        <h3>{t('poker.regeln.knoepfe')}</h3>
        <ul className="poker-blatt-liste">
          {zug('poker.zug.fold', 'poker.regeln.fold')}
          {zug('poker.zug.check', 'poker.regeln.check')}
          {zug('poker.zug.call', 'poker.regeln.call')}
          {zug('poker.zug.bet', 'poker.regeln.bet')}
        </ul>

        <h3>{t('poker.regeln.ablauf')}</h3>
        <p>{t('poker.regeln.ablauf.text')}</p>

        <h3>{t('poker.regeln.rang')}</h3>
        <ol className="poker-blatt-rang">
          {[9, 8, 7, 6, 5, 4, 3, 2, 1].map((kategorie) => (
            <li key={kategorie}>
              {kombination(kategorie)}
              {kategorie >= 4 ? ` - ${t(`poker.regeln.rang.${kategorie}`)}` : ''}
            </li>
          ))}
        </ol>

        <p className="poker-blatt-fuss">{t('poker.regeln.fuss')}</p>
    </>
  );

  return (
    <HbBlatt titel={t('poker.regeln.titel')} onClose={onClose}>
      <div className="pk-regeln">{inhalt}</div>
      <button className="hb-kn is-gold is-haupt is-breit" type="button" onClick={onClose}>
        {t('poker.regeln.verstanden')}
      </button>
    </HbBlatt>
  );
}
