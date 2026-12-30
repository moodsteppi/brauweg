/**
 * HTTP-Zugriff.
 *
 * Die Sitzung liegt in einem HttpOnly-Cookie; der Client sieht sie nie und
 * schickt sie nur mit. Fehler kommen als Schluessel zurueck und werden erst
 * beim Anzeigen uebersetzt.
 *
 * In der iOS-Huelle geht das nicht — dort ist der Server eine fremde
 * Herkunft und bekommt kein Cookie. Sie traegt ihr Token selbst; siehe
 * `laufzeit.ts`. Im Browser bleibt alles wie bisher.
 */

import type { Bemalung } from './bemalung';
import type { Sprache } from './i18n/sprachen';
import type { BotLevel } from './protocol';
import type { Lektion, LernpfadAnsicht, LernserieKurz, Spieltag } from './lernen/sicht';
import { type LernSpiel, lernWeg } from './lernen/spiele';
import type { Belohnung, BrowortAnsicht, BrowortKurz, BrowortProfil, QuadorleAnsicht, ClanwortAnsicht } from './browort/sicht';
import type { ManufakturAktion, ManufakturAntwort } from './manufaktur/sicht';
import type { Kopfzeile as BrosiedlerKopf } from './minispiele/brosiedler/oberflaeche/speicher';
import type { FlyingbroAnsicht, FlyingbroErgebnisAntwort, FlyingbroMeldung, FlyingbroStartAntwort } from './flyingbro/sicht';
import { apiBase, inApp, sessionToken, setSessionToken } from './laufzeit';
import { probeKopf } from './startseite/kalender-probe';
import { herkunft } from './herkunft';
import type { Quelle } from './herkunft-topf';
import type { CupStand, CupVerlauf } from './cup/sicht';

/** Die Trichterschritte (Server: TRICHTER_SCHRITTE in http/statistik-routen.ts). */
export type TrichterSchritt =
  | 'anmeldung_gezeigt'
  | 'gast_gewaehlt'
  | 'registrieren_gewaehlt'
  | 'anbieter_gewaehlt'
  | 'anbieter_nachfrage'
  | 'registriert'
  | 'hub_erreicht'
  | 'spiel_geoeffnet'
  | 'am_tisch';

export interface AnalyseSitzungKurz {
  sitzung: string;
  geraet: string;
  beginn: string;
  ende: string;
  ereignisse: number;
  klicks: number;
  plattform: string;
  quelle: string | null;
  angemeldet: boolean;
  klicksBisSpiel: number | null;
  sekundenBisSpiel: number | null;
  schritte: string[];
}

export interface AnalyseUebersichtAntwort {
  stufe1: { von: string; werte: Record<string, Record<string, number>> };
  stufe2: {
    tage: number;
    sitzungen: number;
    geraete: number;
    mitSpiel: number;
    klicksBisSpielMedian: number | null;
    sekundenBisSpielMedian: number | null;
    knoepfe: { name: string; anzahl: number }[];
    ansichten: { name: string; anzahl: number }[];
    letzte: AnalyseSitzungKurz[];
  };
}
import { gibtEsHier, setzeKalenderFrei, setzeNichtHier, setzeUmfang } from './umfang';
import { appZaehmt, jugendfrei, spielartErlaubt } from './app-inhalt';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly messageKey: string,
    readonly status: number,
    readonly problems?: readonly { messageKey: string }[],
  ) {
    super(code);
  }
}

export interface NewsText {
  titel: string;
  text: string;
  /** `null`: kein Knopf, oder sein Ziel gibt es hier nicht. */
  knopf: string | null;
}

/** Eine News aus dem brotool, wie `/api/news` sie liefert (server/src/news.ts, `NewsAnzeige`). */
export interface NewsAnzeige {
  id: string;
  de: NewsText;
  en: NewsText | null;
  /** `spiel:<kennung>`, `reiter:<name>` oder eine https-Adresse. */
  ziel: string | null;
  bild: string | null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = sessionToken();
  const response = await fetch(`${apiBase}/api${path}`, {
    ...init,
    // In der App gibt es keine Cookies ueber die Herkunftsgrenze. `omit`
    // sagt das ausdruecklich, statt es dem Browser zu ueberlassen.
    credentials: inApp ? 'omit' : 'same-origin',
    headers: {
      // NUR mit Rumpf. Ein leerer Rumpf mit dieser Kopfzeile ist fuer Fastify
      // ein Fehler ("Body cannot be empty when content-type is set to
      // application/json") - und traf damit jeden Aufruf ohne Daten:
      // beitreten, verlassen, abmelden, abstimmen.
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      // Probetag des Kalenders, nur gegen Staging (startseite/kalender-probe.ts).
      ...probeKopf(),
      ...init.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      code?: string;
      messageKey?: string;
      problems?: { messageKey: string }[];
    };
    throw new ApiError(
      body.code ?? 'internal',
      body.messageKey ?? 'error.internal',
      response.status,
      body.problems,
    );
  }
  return (await response.json()) as T;
}

const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined });

/**
 * Der Rumpf einer Anfrage, die ein Konto anlegt — samt Werbelink-Kennung,
 * falls dieser Seitenaufruf ueber eine kam (herkunft.ts). Ohne Kennung bleibt
 * das Feld ganz weg, wie vor dem Werbetest.
 */
function mitHerkunft<T extends object>(rumpf: T): T & { herkunft?: string } {
  const kennung = herkunft();
  return kennung ? { ...rumpf, herkunft: kennung } : rumpf;
}

/** Gibt nach 8 Sekunden ohne Antwort auf. Sonst bliebe der Knopf dahinter gesperrt, und es stünde kein Grund da. */
const mitFrist = async <T>(path: string, init: RequestInit): Promise<T> => {
  const abbruch = new AbortController(), timer = setTimeout(() => abbruch.abort(), 8000);
  try { return await request<T>(path, { ...init, signal: abbruch.signal }); }
  finally { clearTimeout(timer); }
};

const bauAnfrage = <T>(path: string, body?: unknown): Promise<T> =>
  mitFrist<T>(path, body ? { method: 'POST', body: JSON.stringify(body) } : {});

const patch = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });

const put = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'PUT', body: JSON.stringify(body) });

/**
 * Die Online-Arenen ausserhalb der Tischschicht, die Quick-Play ansteuern kann
 * (seit dem 28.11.2026). Kennungen wie die Pfade der Arenen.
 */
export const SCHNELLSPIEL_ARENEN = ['tanks-online', 'ice-clash'] as const;
export type SchnellspielArena = (typeof SCHNELLSPIEL_ARENEN)[number];

/** Ein Spiel, das Quick-Play auf dieser Plattform nehmen kann. */
export interface SchnellspielKandidat {
  /** Spielkennung (`GameSummary.id`) oder Arena (`SchnellspielArena`). */
  id: string;
  art: 'tisch' | 'arena';
  /** Wie viele Menschen gerade in Suche oder offenem Tisch darauf warten. */
  wartende: number;
}

/**
 * Was Quick-Play entschieden hat (`POST /api/schnellspiel`):
 * - `tisch`: an einen wartenden Tisch gesetzt — direkt dorthin.
 * - `suche`: in die Mitspielersuche dieses Spiels eingereiht — weiter wie bei
 *   jeder Suche mit `sucheStand`/`sucheAbbrechen`, bis `stand.tischId` steht.
 * - `arena`: die Arena oeffnen und dort online suchen (der Server kennt deren
 *   Raeume nur zum Zaehlen, beitreten tut die Arena selbst).
 */
export type Schnellspielstand =
  | { art: 'tisch'; gameId: string; tableId: string }
  | { art: 'suche'; gameId: string; stand: Suchstand }
  | { art: 'arena'; arena: SchnellspielArena };

export interface GameSummary {
  id: string;
  nameKey: string;
  availability: 'playable' | 'preview';
  seatCounts: number[];
  votes: number;
  /** Eigene gespeicherte Stimme; fehlt nur bei aelteren Servern. */
  meineStimme?: boolean;
  /**
   * Ob das Spiel auf dieser Plattform noch angekuendigt und abstimmbar ist.
   * Fehlt das Feld bei aelteren Servern, bleibt die Vorschau abstimmbar.
   */
  abstimmbar?: boolean;
}

/** Stand der Mitspielersuche. Spiegelt `Suchstand` aus dem Server. */
export interface Suchstand {
  sucht: boolean;
  /** Wie viele gerade in derselben Schlange stehen, man selbst mitgezaehlt. */
  suchende: number;
  /** Millisekunden bis zum Ablauf des Fensters. */
  restMs: number;
  /** Gesetzt heisst: Die Suche ist vorbei, dorthin geht es ohne Rueckfrage. */
  tischId: string | null;
  /**
   * Wer schon in derselben Schlange wartet, in der Reihenfolge des Eintreffens
   * und man selbst mitgezaehlt (seit dem 27.11.2026, `mitWartenden` in
   * server/src/http/app.ts). TafelrundeNeu zeigt sie, wie sie einlaufen.
   *
   * `bildUrl` ist null, wenn jemand kein Profilbild hat — der Bildschirm
   * zeichnet dann ein Zeichen statt eines `<img>` (CLAUDE.md). Wer die Antwort
   * liest, rechnet trotzdem mit einem fehlenden Feld (`?? []`): Ein Server aus
   * der Zeit davor schickt es nicht, und `suchende` zaehlt dann weiter allein.
   */
  wartende: { id: string; name: string; bildUrl: string | null }[];
  /**
   * Der Regelsatz des Fensters, in dem man steht (seit dem 08.12.2026) — bei
   * einem fremden Fenster dessen, nicht der eigene. Beim Kartrennen steht darin
   * schon die echte Strecke, auch bei „Zufall“ (server/src/suche/vorentscheid.ts),
   * und die Geräte laden sie vor. Fehlt bei älterem Server und im Tischbau.
   */
  config?: unknown;
}

export interface ActiveTable {
  tableId: string;
  gameId: string;
  status: 'waiting' | 'running';
  paused: boolean;
  visibility: string;
  maxRounds: number;
  seats: number;
  /** Zaehlt fuer die Rangliste; nur dann droht beim Verlassen −10. Fehlt bei aelteren Servern. */
  gewertet?: boolean;
}

/**
 * Die fuenf Plaetze der Pinguin-Ausstattung.
 *
 * Muss zu SLOTS in `packages/server/src/kosmetik.ts` passen. Der Server prueft
 * die Kennungen, das Aussehen kennt nur diese Seite — dieselbe Trennung wie bei
 * Kartenblatt und Szenerie.
 */
export const SLOTS = ['hut', 'brille', 'oberteil', 'schuhe', 'hand', 'aura'] as const;
export type Slot = (typeof SLOTS)[number];

/**
 * Der Skin: der ganze 3D-Pinguin der Lobby und des Profils (Robin,
 * 29.11.2026). Am Server ist er ein siebter Platz in `SLOTS`, hier steht er
 * bewusst daneben — `SLOTS` ist die Liste des Kleiderschranks, und der malt
 * Stuecke am 2D-Pinguin, keinen ganzen Pinguin. Kennungen `skin-<figur>`,
 * siehe `spind/skin.ts`.
 */
export const SKIN_PLATZ = 'skin' as const;
/** Jeder Platz, den der Server kennt: die des Kleiderschranks und der Skin. */
export type Platz = Slot | typeof SKIN_PLATZ;

/** Was der Pinguin traegt. Ein leerer Platz fehlt schlicht. */
export type Getragen = Partial<Record<Platz, string>>;

export interface Me {
  id: string;
  /**
   * Broweg-Admin, der sich am Tisch verdeckt vom Bot vertreten lassen darf
   * (Server: admin.ts). Fehlt bei aelteren Servern.
   */
  adminVertretung?: boolean;
  /**
   * Gastkonto: keine Mail, kein Passwort. Nach dem Abmelden kommt niemand
   * mehr heran, und Runden mit einem Gast am Tisch zaehlen nicht fuer die
   * Rangliste — beides muss die Oberflaeche daran erkennen koennen.
   */
  gast: boolean;
  /**
   * Womit die Kontoloeschung bestaetigt wird: Passwort, Code per Mail (Konto
   * nur ueber Google/Apple) oder beim Gast das Wort LÖSCHEN (oder DELETE). Fehlt es (aelterer
   * Server), gilt das Passwort wie bisher.
   */
  loeschenPer?: 'passwort' | 'code' | 'bestaetigung';
  /**
   * Bemalung der 3D-Figur. `null` heißt: nie bemalt, es gilt die
   * Standardoptik. Der Server hat sie schon geprüft.
   */
  figur?: Bemalung | null;
  /**
   * Gewaehlte Sprache, `null` = „Automatisch" (Geraetesprache). Fehlt es
   * (aelterer Server), gilt ebenfalls Automatisch.
   */
  sprache?: Sprache | null;
  /** Der Server kennt den Cup (`/api/cup`). Fehlt bei älteren Servern — dann kein Cup-Reiter. */
  cup?: boolean;
  displayName: string;
  coins: number;
  /**
   * Edelsteine — die zweite Waehrung. Sie entstehen nur aus Kauf oder
   * Geschenk, nie aus Truhen: sonst waere jede Truhe eine Geldquelle.
   */
  gems: number;
  /**
   * BroJetons — Pokerchips. Gekauft gegen Münzen, eingesetzt am Tisch.
   * Zurück in Münzen gehen sie nicht.
   */
  broJetons: number;
  /** Was der Pinguin gerade traegt, je Platz. */
  avatar: Getragen;
  /**
   * Was bereitliegt: offene Truhen und fertige, noch nicht abgeholte Aufgaben.
   *
   * Nur die Zahlen — die Listen stehen an `/chests` und `/quests`. Sie treiben
   * den Punkt an der Truhe auf dem Startbildschirm.
   */
  bereit: {
    truhen: number;
    aufgaben: number;
    /**
     * Abholbare Stufen des Trophäenwegs. Eigene Zahl, weil sie nicht unter
     * „Heute" liegen, sondern auf dem Weg. Optional, weil die App ihren
     * Client mitbringt und dabei an einen Server geraten kann, der das Feld
     * noch nicht kennt — dann gilt 0.
     */
    weg?: number;
    /** Bereitliegende Kisten (fertige im Regal, Tageskiste, Stufenkisten); nur mit Umfang `kisten`. */
    kisten?: number;
  };
  /**
   * Die Lernserie „Doppelkopf lernen" (Server, lernpfad.ts) — fuer die Flamme
   * auf dem Start. Optional aus demselben Grund wie `bereit.weg`.
   */
  lernen?: LernserieKurz;
  /** Browort fuer seine Flamme auf dem Start (Server, browort/dienst.ts). Optional wie `lernen`. */
  browort?: BrowortKurz;
  /**
   * Stufe und Fortschritt, fertig gerechnet vom Server.
   *
   * Bewusst nicht die Punkte allein: Die Kurve gehoert an eine Stelle, und
   * das ist der Server. Wird sie nachjustiert, gilt das sofort — der
   * Client zeigt nur an, was hier steht.
   */
  level: { stufe: number; xp: number; imLevel: number; fuerLevel: number };
  /**
   * Aussehen je Spiel: Kartenblatt und Tischszenerie.
   *
   * Je Spiel, weil ein Blatt nur zu seinem Spiel passt. Der Server liefert
   * immer alle bekannten Spiele mit, auch die noch nicht spielbaren —
   * sonst muesste der Client die Vorgaben ein zweites Mal pflegen.
   */
  themes: Record<string, { cardDeck: string; tableScene: string; cardBack: string }>;
  /** URL des eigenen Profilbilds, oder null. */
  avatarUrl: string | null;
  /** ISO-Kalendertag oder null bei Altkonten. */
  birthday: string | null;
  /** Tage bis zum naechsten Geburtstag; 0 = heute. */
  daysUntilBirthday: number | null;
  birthdayToday: boolean;
  birthdayRewardClaimable: boolean;
  /** Geburtstags-Pinguin schon mindestens einmal geholt. */
  hasBirthdayOutfit: boolean;
  stats: { gameId: string; trophies: number; parties: number; wins: number }[];
  clubs: { id: string; name: string }[];
  activeTable: ActiveTable | null;
  /**
   * Vorlieben des Kontos (seit dem 28.11.2026, Startseiten-Umbau): Favoriten
   * fuer „Deine Spiele" im Spiele-Tab und die Spielauswahl von Quick-Play
   * (null = alle Kandidaten). Am Konto und nicht im Geraet, damit App und Web
   * dasselbe zeigen (Robin). Optional wie `bereit.weg`: Ein App-Client kann
   * an einen Server geraten, der das Feld noch nicht kennt.
   */
  vorlieben?: { favoriten: string[]; schnellspiel: string[] | null };
  /**
   * Zuletzt gespielte Spiele, neueste zuerst, hoechstens acht — Tischspiele,
   * Solo-Spiele und Arenen (Kennungen wie in `GameSummary.id` bzw.
   * `SCHNELLSPIEL_ARENEN`). Optional wie `vorlieben`.
   */
  zuletzt?: { spiel: string; am: string }[];
  /**
   * Was dieses Konto darf. Kommt fertig vom Server — der Client rechnet
   * nichts aus Ablaufdaten aus, sonst gäbe es zwei Wahrheiten.
   */
  entitlements: {
    premium: boolean;
    unlimitedCoins: boolean;
    ownsEverything: boolean;
    /** Testkonto: hat alles. Wird dezent gekennzeichnet. */
    staff: boolean;
  };
  /** Welche Ausgabe läuft: `production`, `staging` oder `development`. */
  stage: 'production' | 'staging' | 'development';
  /**
   * Was diese Ausgabe anbietet (`UMFANG` im Server, siehe umfang.ts):
   * `null` heißt alles. Optional wie `lernen` — ein älterer Server kennt es
   * nicht, und dann ist ebenfalls alles an.
   */
  umfang?: string[] | null;
  /** Dezember-Kalender, nur App: was hinter offenen Tuerchen steht (`null` = kein Kalender). */
  kalenderFrei?: string[] | null;
  /** Was es auf dieser Plattform nicht gibt (Poker in der App). Optional: ein älterer Server kennt es nicht. */
  nichtHier?: string[];
}

export interface RankingEntry {
  rank: number;
  accountId: string;
  displayName: string;
  trophies: number;
  parties: number;
  wins: number;
  highestCheckpoint: number;
}

/**
 * Bestleistung je Inhalt (Bahn, Kurs, Paket) — seit dem 22.09.2026.
 *
 * `richtung` kommt mit, weil der Client sonst raten muesste, ob 27 gut oder
 * schlecht ist: Bei Golf gewinnt die kleinste Zahl, anderswo die groesste.
 * Die Reihenfolge der Liste ist fertig vom Server; hier wird nichts sortiert.
 * Zeitpunkte kommen als ISO-Zeichenkette ueber die Leitung.
 */
export type BestleistungRichtung = 'hoch' | 'tief';

export interface BestenlisteEintrag {
  rang: number;
  accountId: string;
  displayName: string;
  wert: number;
  richtung: BestleistungRichtung;
  erzieltAm: string;
  du: boolean;
}

export interface Bestenliste {
  gameId: string;
  inhaltId: string;
  eintraege: BestenlisteEintrag[];
  /** Null, solange man fuer diesen Inhalt nichts eingetragen hat. */
  eigene: { rang: number; wert: number; richtung: BestleistungRichtung; erzieltAm: string } | null;
  anzahl: number;
}

export interface EigeneBestleistung {
  inhaltId: string;
  wert: number;
  richtung: BestleistungRichtung;
  partyId: string | null;
  erzieltAm: string;
}

// ---------------------------------------------------------------------------
// Waehrungen, Truhen, Tagesaufgaben, Kosmetik
// ---------------------------------------------------------------------------

export type Waehrung = 'coins' | 'gems';
export type Guthaben = Waehrung | 'broJetons';

export type Grad = 'holz' | 'bronze' | 'silber' | 'gold' | 'diamant';

export interface Truhe {
  id: string;
  art: 'tag' | 'stufe';
  grad: Grad;
  /** Spanne, die drinsteckt. Sie wird angezeigt, damit nichts geraten wird. */
  von: number;
  bis: number;
  offen: boolean;
  geholt: boolean;
  /** Was drin war — erst gesetzt, wenn `geholt`. */
  coins: number | null;
  abStufe: number | null;
  fehltStufen: number | null;
  /** Feste Edelsteine obendrauf (nur Stufentruhen, seit 02.12.2026). */
  edelsteine?: number;
}

export interface Truhen {
  tag: Truhe;
  stufen: Truhe[];
}

export interface Fund {
  chestId: string;
  grad: Grad;
  coins: number;
  /** Feste Edelsteine aus einer Stufentruhe, sonst 0. */
  gems?: number;
  /** Muenzstand nach der Gutschrift. */
  stand: number;
}

// --- Kisten (Kisten-Rework, Umfang `kisten`) ---------------------------------
// Spiegel von server/src/kisten.ts und kisten-dienst.ts. Der Client würfelt und
// rechnet nichts davon nach: Chancen, Preise, Restzeiten und Teile-Stände kommen
// fertig vom Server, hier wird nur gezeichnet.

export type KistenArt = 'holz' | 'silber' | 'gold' | 'tag' | 'diamant';
export type TeilStufe = 'selten' | 'episch' | 'legendaer';
export type BoostArt =
  | 'xp'
  | 'muenzen'
  | 'manufaktur-schub'
  | 'manufaktur-ertrag'
  | 'siedler-eile'
  | 'startschild'
  | 'zweites-leben';

export interface RegalKiste {
  id: string;
  art: KistenArt;
  platz: number;
  zustand: 'wartet' | 'schliesst' | 'fertig';
  fertigAb: string | null;
  /** Restzeit bis offen in ms, gemessen beim Abruf (bei `wartet` die volle Zeit). */
  restMs: number;
  /** Was Abkürzen jetzt kostet; 0, wenn schon fertig. */
  abkuerzenPreis: number;
}

export interface KistenInhalt {
  muenzen: number;
  edelsteine: number;
  teile: { ziel: string; art: 'skin' | 'emote'; anzahl: number }[];
  joker: { stufe: TeilStufe; anzahl: number }[];
  boosts: BoostArt[];
  tischware: string | null;
  skin: string | null;
  uebrigeTeile: number;
}

export interface KistenFund {
  kisteId: string;
  art: KistenArt;
  quelle: string;
  inhalt: KistenInhalt;
  /** Feste Edelsteine obendrauf (Stufenkisten). */
  extraEdelsteine: number;
  /** Stücke, die durch diese Kiste vollständig wurden. */
  fertig: string[];
  stand: { coins: number; gems: number; broJetons: number };
}

export interface SammelStueck {
  id: string;
  art: 'skin' | 'emote';
  stufe: TeilStufe;
  hat: number;
  benoetigt: number;
  besitzt: boolean;
  auffuellenPreis: number;
}

export interface KistenChancen {
  art: KistenArt;
  muenzen: [number, number];
  teile: { anzahl: number; chance: number; mindestEpisch: number };
  stufen: Record<TeilStufe, number>;
  joker: number;
  boost: number;
  emote: number;
  tischware: number;
  edelsteine: { chance: number; von: number; bis: number } | null;
  skin: number;
  aufschliessenMs: number;
  preisEdelsteine: number | null;
}

export interface AktiverBoost {
  art: BoostArt;
  /** Ende in ISO-Zeit; null bei Boosts, die bis zum Verbrauch gelten (Startschild, Zweites Leben). */
  bis: string | null;
}

export interface KistenUebersicht {
  regal: (RegalKiste | null)[];
  tag: { geholt: boolean; erfuellt: number; noetig: number };
  stufen: { stufe: number; art: KistenArt; edelsteine: number; offen: boolean; geholt: boolean; fehltStufen: number }[];
  sammlung: SammelStueck[];
  joker: Record<TeilStufe, number>;
  /** Boost-Fach: Vorrat je Art. */
  boosts: Partial<Record<BoostArt, number>>;
  /** Aktive Boosts; fehlt bei einem Server ohne Boost-Teil. */
  aktiv?: AktiverBoost[];
  kauf: { art: KistenArt; preis: number }[];
  chancen: KistenChancen[];
}

export interface Aufgabe {
  id: string;
  nameKey: string;
  hinweisKey: string;
  ziel: number;
  fortschritt: number;
  fertig: boolean;
  abgeholt: boolean;
  belohnung: { waehrung: Waehrung; betrag: number };
}

export interface Aufgaben {
  /** Kalendertag in Europe/Berlin, auf den sich der Fortschritt bezieht. */
  tag: string;
  aufgaben: Aufgabe[];
  /** Summe der fertigen, noch nicht abgeholten Belohnungen. */
  offeneBelohnung: number;
}

/** Die Truhengrade, die der Trophäenweg vergibt — Holz gibt es dort nicht. */
export type WegGrad = Exclude<Grad, 'holz'>;

/**
 * Eine Stufe des Trophäenwegs, wie `/api/weg` sie liefert
 * (`server/src/trophaeenweg.ts`). Was es wo gibt, sagt allein der Server.
 */
export interface WegStufe {
  schwelle: number;
  /** Station (Truhe + Gegenstand), Checkpoint (feste Münzen), weiter (über 1.000). */
  art: 'station' | 'checkpoint' | 'weiter';
  truhe: { grad: WegGrad; von: number; bis: number } | null;
  /** Feste Münzen am Checkpoint oder zusätzlicher Bonus zur Truhe. */
  muenzen: number | null;
  /** Kennung des Gegenstands (`account_cosmetic`), sonst null. Name: `weg.<kennung>` in i18n. */
  gegenstand: string | null;
  erreicht: boolean;
  geholt: boolean;
  /** Was gutgeschrieben wurde — erst gesetzt, wenn `geholt`. */
  coins: number | null;
}

export interface Weg {
  /** Summe der Trophäen über alle Spiele, am Server gezählt. */
  trophaeen: number;
  stufen: WegStufe[];
  /** Wie viele Stufen jetzt abgeholt werden können. */
  bereit: number;
}

export interface WegFund {
  schwelle: number;
  /** Grad der Truhe; null bei festen Münzen (Checkpoint). */
  grad: WegGrad | null;
  coins: number;
  gegenstand: string | null;
  /** Nein, wenn der Gegenstand schon im Besitz war. */
  gegenstandNeu: boolean;
  /** Münzstand danach. */
  stand: number;
  /**
   * Mit Umfang `kisten`: die geöffnete Kiste dieser Stufe (Weg-Truhen bekommen
   * den neuen Inhalt). Dann gilt sie statt `coins`; fehlt ohne Umfang.
   */
  kiste?: Omit<KistenFund, 'stand'> | null;
}

export type Seltenheit = 'gewoehnlich' | 'selten' | 'episch' | 'legendaer';

/** Was ein Stück kostet — in beiden Währungen, bezahlt wird mit einer. */
export interface Preis {
  coins: number;
  gems: number;
}

export interface RegalStueck {
  id: string;
  slot: Platz;
  nameKey: string;
  seltenheit: Seltenheit;
  /** 0 in beiden heißt: gehört allen. */
  preis: Preis;
  besessen: boolean;
  /** Nur zu bekommen, nicht zu kaufen (Geburtstagsoutfit). */
  geschenk: boolean;
}

export interface Paket {
  id: string;
  nameKey: string;
  gibt: { waehrung: Guthaben; betrag: number } | null;
  /** Anzeigepreis in ganzen Cent, oder null: kostet kein Geld. */
  cents: number | null;
  /** Preis in Edelsteinen, oder null: dafür nicht zu haben. */
  gems: number | null;
  /** Preis in Münzen, oder null — so kosten die BroJeton-Pakete. */
  coins: number | null;
  /** Aufschlag gegenüber dem kleinsten Paket, in Prozent. */
  bonus: number | null;
  /** Läuft der Kauf wirklich, oder ist es ein Schaufenster? */
  kaufbar: boolean;
}

/** Eine Truhe aus dem Shop. Die Spanne steht dran, gewürfelt wird beim Kauf. */
export interface Kauftruhe {
  id: string;
  grad: Grad;
  nameKey: string;
  gems: number;
  von: number;
  bis: number;
}

/**
 * Eine Szenerie oder ein Kartenblatt im Regal.
 *
 * `wert` ist die Kennung ohne Praefix — so heisst sie in den Themen-
 * Einstellungen. `id` traegt das Praefix und ist die Kennung fuer den Kauf.
 */
export type WareArt = 'szene' | 'blatt' | 'ruecken' | 'emote' | 'lobbyemote' | 'wappen' | 'klang' | 'musik' | 'inhaltspaket' | 'kartteil';

export interface RegalWare {
  id: string;
  art: WareArt;
  wert: string;
  nameKey: string;
  seltenheit: string;
  /** Beide Preise — der Käufer wählt, wie bei der Kosmetik. */
  preis: Preis;
  besessen: boolean;
  /** Nur zu erspielen (Kartenruecken der Kartenmanufaktur), nicht zu kaufen. */
  nurErspielt?: true;
  /**
   * Nur bei `inhaltspaket` (Golf-Kurs, Partykiste-Themenpaket): Spiel und
   * Regelsatzfeld. Der Wert steht in `wert` — so sperrt die Auswahl des
   * Spiels genau diese Kachel, ohne die Kennung zu zerlegen.
   */
  inhalt?: { spiel: string; feld: string };
}

export interface MarktArtikel {
  id: string; art: string; wert: string; nameKey: string; seltenheit: string; normalpreis: number; slot?: Slot;
}
export interface MarktAngebot {
  id: string; spiel: string; stufe: string | null; rabatt: number; aufgedeckt: boolean;
  leer: boolean; artikel: MarktArtikel | null; preis: number | null; normalpreis: number | null; besessen: boolean;
}
export interface Tagesmarkt {
  tag: string; wechseltAm: string; serverZeit: string;
  gratisMuenzen: { betrag: number; geholt: boolean }; angebote: MarktAngebot[];
}

export interface Shop {
  paesse: Paket[];
  muenzpakete: Paket[];
  edelsteinpakete: Paket[];
  jetonpakete: Paket[];
  tischware: RegalWare[];
  truhen: Kauftruhe[];
  /** Münzen je Edelstein. Kommt vom Server, damit niemand falsch rechnet. */
  kurs: number;
  regale: { slot: Platz; stuecke: RegalStueck[] }[];
  /** Sonderangebote (server/src/angebote.ts). Fehlt bei alten Proben. */
  angebote?: Angebote;
}

/** Ein Paket aus dem Shop-Reiter „Angebote“: Edelsteine oder Münzen, einmal je Konto. */
export interface PaketAngebot {
  id: string;
  art: 'saison' | 'start' | 'woche';
  nameKey: string;
  waehrung: Waehrung;
  stuecke: { id: string; besessen: boolean }[];
  muenzen: number;
  /** Einzeln gekauft — steht durchgestrichen da. */
  wert: number;
  /** Was es dieses Konto kostet (Besitz abgezogen). Null: nichts mehr zu holen. */
  preis: number | null;
  gekauft: boolean;
  endetAm: string | null;
}

export interface TagesDeal {
  itemId: string;
  slot: Platz;
  seltenheit: string;
  normalpreis: number;
  preis: number;
  rabatt: number;
  besessen: boolean;
  endetAm: string;
}

export interface Angebote {
  pakete: PaketAngebot[];
  deal: TagesDeal;
  startgeschenk: { betrag: number; geholt: boolean };
}

/** Was ein Paketkauf gebracht hat. */
export interface Paketkauf {
  paketId: string;
  bezahlt: number;
  gibt: { waehrung: Guthaben; betrag: number };
  stand: { coins: number; gems: number; broJetons: number };
}

export interface TableRow {
  id: string;
  gameId: string;
  seats: number;
  maxRounds: number;
  visibility: string;
  occupied: number;
  /** Anzeigename dessen, der den Tisch aufgemacht hat. Null nur bei Altlasten. */
  host: string | null;
  /** Wie viele Sonderregeln an sind. 0 heißt Grundspiel. */
  ruleCount: number;
  /** Buy-in und Blinds, oder null wenn der Tisch keine Chips kennt. */
  stakes: { startJetons: number; kleinerBlind: number; grosserBlind: number } | null;
  /**
   * Spielart des Tisches, oder null wenn das Spiel keine kennt.
   *
   * Was die Zeichenkette bedeutet, weiss nur das jeweilige Spiel — der Server
   * reicht sie unbesehen durch (`varianteVon` in tables/service.ts). Filler
   * trennt daran seine beiden Match-Toepfe.
   */
  variante: string | null;
}

/** Was hinter einem Beitrittscode steckt, bevor man ihn benutzt. */
export interface TischVorschau {
  tableId: string;
  gameId: string;
  seats: number;
  occupied: number;
  /** Anzeigename dessen, der den Tisch aufgemacht hat. */
  host: string | null;
  visibility: string;
}

export interface GameDefaults {
  config: Record<string, unknown>;
  protocolVersion: number;
  seatCounts: number[];
  rounds: Record<string, number[]>;
  /**
   * Was das Modul dem Bildschirm VOR der Partie mitgibt (Golf: Kurse und
   * Themen der Bahnauswahl), unbesehen durchgereicht — seit dem 22.09.2026.
   * Der Bildschirm prüft die Form selbst; ältere Server schicken nichts.
   */
  lobby?: unknown;
  /** Ob Sitz 0 den Regelsatz in der Lobby noch ändern darf (`setRules`). */
  regelnInDerLobby?: boolean;
  /** Wählbare Rundenzahlen je Tischgröße (leer: keine Wahl) und die Vorgabe — seit dem 05.12.2026. */
  rundenWahl?: Record<string, number[]>;
  rundenStandard?: Record<string, number>;
  /** Tischgröße der Mitspielersuche, auch für Bot-Tische ohne Wahl. */
  suchSitze?: number | null;
}

export interface PlayerRef {
  id: string;
  displayName: string;
}

export type Relationship = 'self' | 'friends' | 'incoming' | 'outgoing' | 'none';

/** Gruende einer Meldung — muessen zu MELDEGRUENDE im Server passen. */
export type Meldegrund = 'beleidigung' | 'betrug' | 'unangemessen' | 'spam' | 'anderes';

export interface PlayerProfile {
  id: string;
  displayName: string;
  /** Jahr-Monat, mehr gibt ein fremdes Konto nicht preis. */
  memberSince: string;
  relationship: Relationship;
  /** Hat man diesen Spieler selbst blockiert? Fehlt bei aelteren Servern. */
  blockiert?: boolean;
  ranking: {
    gameId: string;
    trophies: number;
    highestCheckpoint: number;
    parties: number;
    wins: number;
  }[];
  totals: { parties: number; wins: number; trophies: number };
  /** Browort-Serie und Schnitt; null, wenn nie gespielt. Fehlt bei aelteren Servern. */
  browort?: BrowortProfil | null;
}

export interface FriendLists {
  friends: PlayerRef[];
  incoming: PlayerRef[];
  outgoing: PlayerRef[];
}

// ---------------------------------------------------------------------------
// Clans
// ---------------------------------------------------------------------------

/** Auswaehlbare Wappen. Muss zu CRESTS im Server passen. */
export const WAPPEN = [
  'wappen-1',
  'wappen-2',
  'wappen-3',
  'wappen-4',
  'wappen-5',
  'wappen-6',
  'wappen-7',
  'wappen-8',
  // Zweiter Satz. Wappen kosten nichts: Das Zeichen eines Vereins soll nicht
  // daran haengen, ob sein Anfuehrer Muenzen uebrig hat.
  'wappen-9',
  'wappen-10',
  'wappen-11',
  'wappen-12',
  'wappen-13',
  'wappen-14',
  'wappen-15',
  'wappen-16',
  'wappen-17',
  'wappen-18',
] as const;

export type ClubRole = 'admin' | 'vize' | 'elder' | 'member' | 'guest';
export type JoinMode = 'open' | 'on_request';

export interface ClubSummary {
  id: string;
  name: string;
  crest: string;
  motto: string | null;
  joinMode: JoinMode;
  minTrophies: number;
  members: number;
  maxMembers: number;
  trophies: number;
}

export interface ClubMemberView {
  accountId: string;
  displayName: string;
  role: ClubRole;
  trophies: number;
  since: string;
  /** Ob ein eigenes Bild hinterlegt ist — sonst sitzt dort ein Pinguin. */
  hasAvatar: boolean;
}

export interface ClubDetail extends ClubSummary {
  /** `null`, wenn man nicht Mitglied ist. */
  myRole: ClubRole | null;
  memberList: ClubMemberView[];
  /** Nur beim Admin gefuellt. */
  requests: ClubMemberView[];
  defaultRuleSetId: string | null;
}

/**
 * Eine Zeile im Clanchat.
 *
 * `system` schreibt der Server selbst (Kriegsbeginn, Ergebnis) und traegt
 * kein Konto — daran erkennt der Client sie, ohne den Text zu deuten.
 */
export interface ChatMessage {
  id: string;
  kind: 'text' | 'system';
  accountId: string | null;
  displayName: string | null;
  hasAvatar: boolean;
  /** `null`, wenn geloescht. */
  body: string | null;
  deleted: boolean;
  createdAt: string;
}

export interface WarSide {
  clubId: string;
  name: string;
  crest: string;
  score: number;
}

export interface WarContributor {
  accountId: string;
  displayName: string;
  points: number;
  games: number;
}

/** `resend` stellt zu, `log` schreibt nur ins Betriebslog (kein Versanddienst). */
export type MailVersand = 'resend' | 'log';

export interface Versandauskunft {
  /** Hat der Versanddienst die Mail angenommen? */
  mailVersandt: boolean;
  /** Muss der Link angeklickt werden, bevor die Anmeldung geht? */
  bestaetigungNoetig: boolean;
  mailVersand: MailVersand;
}

/** Antwort der Mail-Diagnose — Spiegel von `MailProbe` in server/src/mail/probe.ts. */
export interface MailProbe {
  mailer: MailVersand;
  absenderDomain: string | null;
  domainStatus: string;
  versandt: boolean;
  fehler: string | null;
  diagnose: string;
  linkBasis: string;
  letzterFehler: {
    zeit: string;
    status: number | null;
    name: string | null;
    text: string;
    empfaengerDomain: string;
  } | null;
}

export interface WarView {
  id: string;
  status: 'suche' | 'angefragt' | 'laeuft' | 'beendet' | 'abgesagt';
  wir: WarSide;
  gegner: WarSide | null;
  wirHabenGefordert: boolean;
  endsAt: string | null;
  ergebnis: 'wir' | 'gegner' | 'unentschieden' | null;
  beitraege: WarContributor[];
}

export interface WarState {
  aktuell: WarView | null;
  offeneAnfragen: WarView[];
  letzter: WarView | null;
  darfFuehren: boolean;
}

/** Antwort der Anbieter-Anmeldung: Sitzung — oder erst noch das Geburtsdatum. */
export type AnbieterAnmeldung =
  | { ok: true; neu: boolean; token?: string }
  /** `namensvorschlag` fehlt bei Servern vor dem 27.10.2026. */
  | { geburtstagNoetig: true; schein: string; namensvorschlag?: string };

/** Ein Tuerchen des Dezember-Kalenders, wie der Server es schickt (server/src/kalender.ts). */
export interface KalenderTuer {
  tag: number;
  /** `offen` schon da, `heute` heute neu, `morgen` als naechstes, `zu` spaeter. */
  zustand: 'offen' | 'heute' | 'morgen' | 'zu';
  /** Nur bei offenen Tuerchen und dem naechsten — und nur, wenn der Server das Spiel kennt. */
  spiel?: string;
  /** Belohnung fuer den ersten Sieg (server/src/kalender-belohnung.ts) — nur offene Tuerchen, angemeldet. */
  belohnung?: { stueck: string; zustand: 'offen' | 'gewonnen' | 'abgeholt' };
}

export interface KalenderSicht {
  aktiv: boolean;
  /** 0 vor dem Dezember, 1–31 im Dezember, 32 danach. */
  tag: number;
  jahr: number;
  tueren: KalenderTuer[];
}

/**
 * Ein alter Server nennt der App hinter einem Tuerchen noch ein Spiel, das es
 * dort nicht mehr gibt (Poker, umfang.ts `nichtHier`). Dann bleibt das Tuerchen
 * eine Ueberraschung ohne Spiel, so wie der neue Server es selbst schickt.
 */
function kalenderHier(sicht: KalenderSicht): KalenderSicht {
  return { ...sicht, tueren: sicht.tueren.map((t) => (t.spiel && !gibtEsHier(t.spiel) ? { tag: t.tag, zustand: t.zustand } : t)) };
}

/**
 * Der Regelsatz für einen neuen Tisch. In der App braucht die Partykiste immer
 * einen, auch wo sonst die Vorgabe des Moduls gälte: Die hat Trinkmodus.
 */
async function appRegelsatz(gameId: string, config: unknown): Promise<unknown> {
  if (!appZaehmt(gameId)) return config;
  return jugendfrei(gameId, config ?? (await api.defaults(gameId)).config);
}

export const api = {
  tanksStart: (partie: string, modus: import('@brauweg/broremote-kern').TanksModus) => bauAnfrage<{konto:string;partie:string}>('/brotanks/start',{partie,modus}),
  tanksErgebnis: (partie:string, ergebnis:import('@brauweg/broremote-kern').TanksErgebnis) => bauAnfrage<{muenzen:number;wiederholt:boolean}>('/brotanks/ergebnis',{partie,ergebnis}),
  tanksVerlauf: () => bauAnfrage<import('@brauweg/broremote-kern').TanksVerlauf>('/brotanks'),
  bauStart: (partie: string, modus: import('@brauweg/building-kern').BauModus) => bauAnfrage<{ konto: string; partie: string }>('/building/start', { partie, modus }),
  bauErgebnis: (partie: string, ergebnis: import('@brauweg/building-kern').BauErgebnis) => bauAnfrage<{ muenzen: number; abzeichen: string[]; wiederholt: boolean }>('/building/ergebnis', { partie, ergebnis }),
  bauVerlauf: () => bauAnfrage<{ konto: string; restMuenzen: number; runden: { partie: string; am: string; ergebnis: import('@brauweg/building-kern').BauErgebnis; muenzen: number }[] }>('/building'),
  /** Ein Aufruf ueber einen Werbelink `?q=` (herkunft.ts). */
  herkunftBesuch: (kennung: string) => post<{ ok: true }>('/herkunft/besuch', { kennung }),
  /** Besuch, geoeffnetes Spiel, Kalendertuer — ohne Kennung (statistik-ereignis.ts). */
  statistikEreignis: (
    ereignis:
      | { art: 'besuch'; plattform: 'web' | 'ios' | 'android'; quelle?: Quelle }
      | { art: 'spiel'; spiel: string }
      | { art: 'kalender'; tag: number }
      | { art: 'schritt'; schritt: TrichterSchritt }
      | { art: 'weg'; spiel: string; klicks: number; sekunden: number }
      | { art: 'installation'; plattform: 'ios' | 'android' },
  ) => post<{ ok: true }>('/statistik/ereignis', ereignis),
  /** Stufe 2, nur nach „Zulassen“ (analyse.ts). `keepalive` beim Schliessen der Seite. */
  analyseSenden: (
    sendung: {
      geraet: string;
      sitzung: string;
      plattform: 'web' | 'ios' | 'android';
      quelle?: Quelle;
      ereignisse: { t: number; art: string; name: string; wert?: string }[];
    },
    keepalive = false,
  ) =>
    request<{ ok: true }>('/analyse/ereignisse', {
      method: 'POST',
      body: JSON.stringify(sendung),
      keepalive,
    }),
  /** Lebt der Server? `analyse` fehlt bei einem, der die Nutzungsanalyse noch nicht kennt. */
  gesundheit: () => request<{ ok: true; analyse?: boolean }>('/health'),
  analyseWiderruf: (geraet: string) => post<{ ok: true }>('/analyse/widerruf', { geraet }),
  /** Nur fuer die Aufsicht (Staff): Trichter und Wege (screens/AnalyseUebersicht.tsx). */
  analyseUebersicht: (tage: number) => request<AnalyseUebersichtAntwort>(`/analyse/uebersicht?tage=${tage}`),
  analyseSitzung: (sitzung: string) =>
    request<{ ereignisse: { zeit: string; art: string; name: string; wert: string | null }[] }>(
      `/analyse/sitzung/${encodeURIComponent(sitzung)}`,
    ),
  /** Muenz-Code einloesen — nur auf der Webseite (server/src/muenzcodes.ts). */
  codeEinloesen: (code: string) =>
    post<{ ok: true; muenzen: number; stand: number; items?: string[]; admin?: boolean }>('/me/code', { code }),

  register: (body: {
    email: string;
    password: string;
    displayName: string;
    birthday: string;
  }) =>
    /*
     * Seit dem 23.09.2026 mit Auskunft ueber den Versand. `angemeldet` heisst:
     * Der Server verlangt keine Bestaetigung, weil kein Versanddienst haengt
     * — dann gibt es auch nichts abzuwarten.
     *
     * Kam der Aufruf ueber einen Werbelink, geht dessen Kennung mit wie beim
     * Gastkonto (herkunft.ts).
     */
    post<
      { ok: true; angemeldet: boolean; token?: string } & Omit<Versandauskunft, 'bestaetigungNoetig'>
    >('/auth/register', mitHerkunft(body)).then((antwort) => {
      if (antwort.token) setSessionToken(antwort.token);
      return antwort;
    }),

  /** Ob "Mit Google anmelden" auf dieser Ausgabe eingerichtet ist. */
  googleConfig: () =>
    request<{ clientId: string | null; iosClientId?: string | null }>('/auth/google/config'),
  /** Ob "Mit Apple anmelden" eingerichtet ist — samt der bei Apple eingetragenen Return-URL. */
  appleConfig: () =>
    request<{ clientId: string | null; redirectUri: string | null }>('/auth/apple/config'),
  /**
   * Einmal-Nonce fuer den naechsten Anbieter-Dialog. Der Anbieter schreibt sie
   * ins Token, der Server loest sie genau einmal ein — ein abgefangenes Token
   * oeffnet so kein zweites Mal etwas.
   */
  anbieterNonce: () => post<{ nonce: string }>('/auth/nonce'),
  /** PC-Client: im Browser die Anmeldung freigeben (server/src/http/pc-anmeldung-routen.ts). */
  pcFreigeben: (c: string) => post<{ code: string }>('/auth/pc/freigeben', { c }),
  /** PC-Client: Code aus dem Link plus Geheimnis der Hülle gegen das Sitzungscookie. */
  pcEinloesen: (code: string, v: string) => post<{ ok: true }>('/auth/pc/einloesen', { code, v }),
  /**
   * Anmeldung mit dem ID-Token aus dem Google-Knopf. Cookie wie beim Login.
   * Entstuende ein NEUES Konto, kommt statt der Sitzung ein Schein zurueck:
   * erst das Geburtsdatum, dann `anbieterAbschliessen`.
   */
  googleLogin: async (credential: string) => {
    const antwort = await post<AnbieterAnmeldung>('/auth/google', { credential });
    if ('token' in antwort && antwort.token) setSessionToken(antwort.token);
    return antwort;
  },
  /**
   * Anmeldung mit dem ID-Token aus Apples Popup. Der Vorname kommt nur beim
   * allerersten Mal mit — dann wird er Vorschlag fuer den Anzeigenamen.
   */
  appleLogin: async (idToken: string, vorname?: string) => {
    const antwort = await post<AnbieterAnmeldung>('/auth/apple', {
      idToken,
      ...(vorname ? { vorname } : {}),
    });
    if ('token' in antwort && antwort.token) setSessionToken(antwort.token);
    return antwort;
  },
  /**
   * Zweiter Schritt einer Erstanmeldung: Geburtsdatum und Anzeigename zum
   * Schein. Erst hier entsteht das Konto — deshalb geht die Werbelink-Kennung
   * hier mit und nicht schon bei `googleLogin`/`appleLogin`.
   */
  anbieterAbschliessen: async (schein: string, birthday: string, displayName?: string) => {
    const antwort = await post<{ ok: true; neu: boolean; token?: string }>(
      '/auth/anbieter/abschliessen',
      mitHerkunft({ schein, birthday, ...(displayName ? { displayName } : {}) }),
    );
    if (antwort.token) setSessionToken(antwort.token);
    return antwort;
  },
  /** Wie man in dieses Konto kommt: Passwort ja/nein, verknuepfte Anbieter. */
  anmeldearten: () =>
    request<{
      passwort: boolean;
      email: string | null;
      gast: boolean;
      anbieter: { anbieter: 'google' | 'apple'; email: string | null; seit: string }[];
    }>('/me/anmeldung'),
  /** Anbieter an das angemeldete Konto haengen — fuer einen Gast zugleich das Sichern. */
  verknuepfeGoogle: (credential: string, birthday?: string) =>
    post<{ ok: true; gesichert: boolean }>('/me/anmeldung/google', {
      credential,
      ...(birthday ? { birthday } : {}),
    }),
  verknuepfeApple: (idToken: string, birthday?: string) =>
    post<{ ok: true; gesichert: boolean }>('/me/anmeldung/apple', {
      idToken,
      ...(birthday ? { birthday } : {}),
    }),
  /** Trennen. Die letzte Anmeldeart lehnt der Server ab. */
  trenneAnbieter: (anbieter: 'google' | 'apple') =>
    request<{ ok: true }>(`/me/anmeldung/${anbieter}`, { method: 'DELETE' }),

  verify: (token: string) => post<{ ok: true }>('/auth/verify', { token }),
  resendVerification: (email: string) =>
    post<{ ok: true; mailVersand?: MailVersand }>('/auth/verification/resend', { email }),
  /**
   * Anmelden. Der Browser bekommt sein Cookie, die App zusaetzlich das
   * Token im Rumpf — sie hat keinen anderen Weg, ihre Sitzung zu halten.
   */
  login: async (email: string, password: string) => {
    const antwort = await post<{ ok: true; token?: string }>('/auth/login', {
      email,
      password,
    });
    if (antwort.token) setSessionToken(antwort.token);
    return antwort;
  },

  /**
   * Ohne Konto spielen: Ein Gastkonto entsteht auf der Stelle, nur mit
   * einem Anzeigenamen. Cookie und Token laufen wie bei `login` — die App
   * braucht das Token, weil sie kein Cookie ueber die Herkunftsgrenze
   * bekommt.
   *
   * Kam der Aufruf ueber einen Werbelink, geht dessen Kennung mit
   * (herkunft.ts) — wie bei `register` und `anbieterAbschliessen`, den
   * beiden anderen Wegen, auf denen ein Konto entsteht.
   */
  gastLogin: async (name: string) => {
    const antwort = await post<{
      ok: true;
      accountId: string;
      displayName: string;
      token?: string;
    }>('/auth/gast', mitHerkunft({ name }));
    if (antwort.token) setSessionToken(antwort.token);
    return antwort;
  },

  /**
   * Ein Gastkonto nachtraeglich sichern: Mail, Passwort und Geburtstag
   * nachtragen, ohne die laufende Sitzung zu verlieren. Braucht eine
   * bestehende Gast-Sitzung — dafuer sorgt der Server, nicht dieser Aufruf.
   */
  gastSichern: (email: string, password: string, birthday: string) =>
    post<{ ok: true } & Versandauskunft>('/auth/gast/sichern', { email, password, birthday }),

  /** Antwortet immer gleich, ob es die Adresse gibt oder nicht. */
  passwortVergessen: (email: string) =>
    post<{ ok: true; mailVersand: MailVersand }>('/auth/reset-request', { email }),
  /** Neues Passwort mit dem Token aus der Mail. Danach ist man angemeldet. */
  passwortNeu: async (token: string, password: string) => {
    const antwort = await post<{ ok: true; token?: string }>('/auth/reset', { token, password });
    if (antwort.token) setSessionToken(antwort.token);
    return antwort;
  },
  /** Mail-Diagnose, nur fuer Testkonten (docs/MAIL.md). */
  mailProbe: () => post<MailProbe>('/staff/mail-probe'),

  /**
   * Abmelden. Das Token faellt hier auch dann, wenn der Server nicht
   * erreichbar war: Wer sich abmeldet, will abgemeldet sein — und die
   * Sitzung laeuft serverseitig ohnehin ab.
   */
  logout: async () => {
    try {
      return await post<{ ok: true }>('/auth/logout');
    } finally {
      setSessionToken(null);
    }
  },
  // Der Umfang kommt mit /api/me und gilt ab da fuer jeden Bildschirm (umfang.ts).
  me: () =>
    request<Me>('/me').then((me) => {
      setzeUmfang(me.umfang);
      setzeKalenderFrei(me.kalenderFrei);
      setzeNichtHier(me.nichtHier);
      return me;
    }),
  /** Kartenblatt oder Szenerie eines Spiels setzen. */
  setTheme: (
    gameId: string,
    teil: { cardDeck?: string; tableScene?: string; cardBack?: string },
  ) =>
    patch<{ ok: true }>(`/me/themes/${gameId}`, teil),

  /** Die Bemalung der 3D-Figur speichern. Der Server prüft Form und Größe. */
  setFigur: (bemalung: Bemalung) =>
    patch<{ ok: true; figur: Bemalung }>('/me/figur', bemalung),
  /** Profilbild setzen (data-URL) oder mit null entfernen. */
  setAvatar: (avatar: string | null) => patch<{ ok: true }>('/me', { avatar }),
  /** Sprache am Konto speichern; null stellt auf „Automatisch" zurueck. */
  setSprache: (sprache: Sprache | null) => patch<{ ok: true }>('/me', { sprache }),
  /** Die Stufenleiter um den eigenen Stand herum. Nur beim Antippen geladen. */
  levels: () =>
    request<{
      stufe: number;
      xp: number;
      imLevel: number;
      fuerLevel: number;
      leiter: { stufe: number; ab: number; kosten: number; erreicht: boolean; aktuell: boolean }[];
    }>('/me/levels'),

  // --- Truhen ---------------------------------------------------------------

  /** Alle Truhen: die heutige und die Stufentruhen, auch die gesperrten. */
  chests: () => request<Truhen>('/chests'),
  /**
   * Truhe öffnen. Gewürfelt wird am Server, genau einmal — was zurückkommt,
   * steht danach fest.
   */
  openChest: (chestId: string) => post<Fund>(`/chests/${chestId}/open`),

  // --- Kisten (Umfang `kisten`) ---------------------------------------------

  /** Regal, Tages- und Stufenkisten, Sammlung, Joker, Boosts, Kauf-Kisten und Chancen in einem Aufruf. */
  /** News-Fenster (server/src/news.ts): was dieses Konto noch nicht gesehen hat. */
  news: () => request<{ news: NewsAnzeige[] }>('/news'),
  newsGesehen: (id: string, geklickt: boolean) => post<{ ok: true }>(`/news/${id}/gesehen`, { geklickt }),
  kisten: () => request<KistenUebersicht>('/kisten'),
  kisteAufschliessen: (kisteId: string) =>
    post<{ regal: (RegalKiste | null)[] }>(`/kisten/${kisteId}/aufschliessen`),
  kisteOeffnen: (kisteId: string) => post<KistenFund>(`/kisten/${kisteId}/oeffnen`),
  kisteAbkuerzen: (kisteId: string) => post<KistenFund>(`/kisten/${kisteId}/abkuerzen`),
  tagesKisteOeffnen: () => post<KistenFund>('/kisten/tag/oeffnen'),
  stufenKisteOeffnen: (stufe: number) => post<KistenFund>(`/kisten/stufe/${stufe}/oeffnen`),
  /**
   * Kauf-Kiste gegen Edelsteine. `anfrage` je Kauf EINMAL würfeln und bei einer
   * Wiederholung mitschicken: Der Server bucht sie dann nicht ein zweites Mal ab.
   */
  kisteKaufen: (art: KistenArt, anfrage: string) => post<KistenFund>(`/kisten/kauf/${art}`, { anfrage }),
  jokerEinsetzen: (ziel: string, anzahl: number) =>
    post<{ fertig: boolean; hat: number; benoetigt: number }>('/kisten/joker', { ziel, anzahl }),
  teileAuffuellen: (ziel: string) =>
    post<{ bezahlt: number; stand: { coins: number; gems: number; broJetons: number } }>('/kisten/auffuellen', { ziel }),
  /**
   * Boost-Karte einsetzen. `vorrat` ist der Rest dieser Karte; `ertrag` kommt
   * nur beim Manufaktur-Ertrag, der sofort wirkt und nie in `aktiv` steht.
   */
  boostEinsetzen: (art: BoostArt) =>
    post<{
      art: BoostArt;
      vorrat: number;
      aktiv: AktiverBoost[];
      ertrag?: { taler: number; produziert: number; muenzen: number };
    }>(`/kisten/boost/${art}/einsetzen`),

  // --- Tagesaufgaben --------------------------------------------------------

  quests: () => request<Aufgaben>('/quests'),
  claimQuest: (questId: string) =>
    post<{ betrag: number; waehrung: Waehrung; stand: number }>(`/quests/${questId}/claim`),

  // --- Trophäenweg ----------------------------------------------------------

  /** Alle Stufen bis zur nächsten über 1.000, mit Zustand. */
  weg: () => request<Weg>('/weg'),
  /** Eine Stufe abholen. Gewürfelt wird am Server, genau einmal. */
  wegHolen: (schwelle: number) => post<WegFund>(`/weg/${schwelle}/holen`),

  // --- Pro-Subway -----------------------------------------------------------

  /** Tagesstand: wie viele Hub-Münzen heute noch aus dem Runner kommen. */
  runnerToday: () =>
    request<{ verdient: number; restHeute: number; limitTag: number }>('/runner/today'),
  /**
   * Lauf beendet: Runner-Münzen (Anzahl Pickups) in Hub-Münzen umwandeln.
   * Server kappt pro Lauf und pro Tag.
   */
  runnerCashout: (coins: number) =>
    post<{
      gutgeschrieben: number;
      stand: number;
      restHeute: number;
      limitTag: number;
    }>('/runner/cashout', { coins }),
  /**
   * Lauf beendet — der eine Aufruf am Lebensende des Laufs: Münzen (mit
   * Kappen), Tagesaufgaben, Tagesbestwert und Platz in der Tagesliste.
   */
  runnerLauf: (lauf: { muenzen: number; punkte: number; meter: number; boost?: 'startschild' }) =>
    post<{
      gutgeschrieben: number;
      stand: number;
      restHeute: number;
      limitTag: number;
      rangHeute: number;
      /** Der Boost, den der Server diesem Lauf gutgeschrieben hat (Zeichen in der Liste). */
      boost?: string | null;
    }>('/runner/lauf', lauf),
  /** Die heutige Tagesliste: beste zehn plus eigener Platz. */
  runnerRangliste: () =>
    request<{
      eintraege: {
        rang: number;
        displayName: string;
        punkte: number;
        meter: number;
        muenzen: number;
        du: boolean;
        /** Mit einem Boost erspielt (Kisten-Rework: Zeichen in der Bestenliste). */
        boost?: string | null;
      }[];
      rang: number;
      punkte: number;
    }>('/runner/rangliste'),

  // --- Shop und Kleiderschrank ---------------------------------------------

  shop: () => request<Shop>('/shop'),
  tagesmarkt: () => request<Tagesmarkt>('/tagesmarkt'),
  marktAufdecken: (id: string, tag: string) => post<Tagesmarkt>(`/tagesmarkt/${id}/aufdecken`, { tag }),
  marktGratis: (tag: string) => post<{ coins: number; stand: number }>('/tagesmarkt/gratis', { tag }),
  /**
   * Kosmetik kaufen — gegen Münzen oder Edelsteine.
   *
   * Mit geht nur, **welche** Währung es sein soll. Der Betrag kommt vom Server;
   * ihn mitzuschicken wäre die Einladung, ihn zu ändern.
   */
  buyItem: (itemId: string, waehrung: Waehrung, tag?: string) =>
    post<{ itemId: string; bezahlt: number; waehrung: Waehrung; stand: number }>(
      `/shop/${itemId}/buy`,
      { waehrung, ...(tag ? { tag } : {}) },
    ),
  /** Ein Sonderangebot kaufen (Paket gegen Edelsteine oder Paket der Woche gegen Münzen). */
  buyAngebot: (angebotId: string) =>
    post<{ angebotId: string; waehrung: Waehrung; bezahlt: number; stuecke: string[]; muenzen: number; stand: { coins: number; gems: number; broJetons: number } }>(
      `/shop/angebote/${angebotId}/buy`,
    ),
  /** Das Startgeschenk (einmal Edelsteine je Konto, nur Webseite). */
  startgeschenk: () => post<{ gems: number; stand: { coins: number; gems: number; broJetons: number } }>('/shop/startgeschenk'),
  /** Ein Paket gegen Edelsteine kaufen — heute die drei Münzpakete. */
  buyPack: (paketId: string) => post<Paketkauf>(`/shop/pakete/${paketId}/buy`),
  /** Ein Stück anziehen, oder mit `null` den Platz leer machen. */
  wear: (slot: Platz, itemId: string | null) =>
    patch<{ ok: true; avatar: Getragen }>('/me/avatar', { slot, itemId }),

  /** Geburtstags-Pinguin einsammeln (nur am Geburtstag). */
  /**
   * Feldherr meldet seinen Ausgang. Der Server deckelt je Tag; was
   * zurueckkommt, ist das tatsaechlich Gebuchte, nicht das Erhoffte.
   */

  claimBirthdayReward: () => post<{ ok: true; item: string }>('/me/birthday-reward'),
  /** Unumkehrbar. Das Passwort schuetzt vor dem offen liegengelassenen Geraet. */
  /**
   * Konto loeschen. Der Nachweis haengt am Konto (`Me.loeschenPer`): das
   * Passwort, der Code aus der Mail oder beim Gast das Wort LÖSCHEN (oder DELETE). Ein
   * blosser Text ist das Passwort — so rufen es die bisherigen Stellen auf.
   */
  deleteMe: async (
    nachweis: string | { password?: string; code?: string; bestaetigung?: string },
  ) => {
    const antwort = await request<{ ok: true }>('/me', {
      method: 'DELETE',
      body: JSON.stringify(typeof nachweis === 'string' ? { password: nachweis } : nachweis),
    });
    // Die Loeschung hat die Sitzung schon widerrufen. Bliebe das Token
    // liegen, liefe jeder Start in ein 401 statt auf die Anmeldung.
    setSessionToken(null);
    return antwort;
  },

  /** Loeschcode an die Adresse eines Kontos ohne Passwort. */
  loeschcodeAnfordern: () =>
    post<{ ok: true; versandt: boolean; mailVersand: 'resend' | 'log' }>('/me/loeschcode'),

  // Ein alter Server nennt der App noch Spiele, die es dort nicht mehr gibt (umfang.ts, `nichtHier`).
  games: () => request<GameSummary[]>('/games').then((liste) => liste.filter((g) => gibtEsHier(g.id))),
  /** Der Dezember-Kalender (`UMFANG_KALENDER`, server/src/kalender.ts). Nur in der App `aktiv`. */
  kalender: () => request<KalenderSicht>('/kalender').then(kalenderHier),
  /** Die Belohnung eines Tuerchens abholen — nach dem ersten Sieg im Spiel. */
  kalenderBelohnung: (spiel: string) => post<KalenderSicht>(`/kalender/belohnung/${encodeURIComponent(spiel)}`).then(kalenderHier),
  /** Sieg in Bro Ice Clash vorlegen (Raumcode und Sitzschluessel der Arena) — der Server fragt die Arena selbst. */
  kalenderArenaSieg: (code: string, token: string) => post<{ gemerkt: boolean }>('/kalender/arena-sieg', { code, token }),
  vote: (gameId: string) => post<{ ok: true }>(`/games/${gameId}/vote`),
  defaults: (gameId: string) => request<GameDefaults>(`/games/${gameId}/defaults`),
  /**
   * Wie viele Menschen gerade in diesem einen Spiel stecken — suchend ODER
   * spielend. Die Tischliste kann das nicht beantworten: Sie zeigt nur Tische
   * im Zustand `waiting`.
   */
  aktiveSpieler: (gameId: string) => request<{ aktiv: number }>(`/games/${gameId}/aktiv`),
  /** Spieler an Tischen ueber alle Spiele — fuer die Kopfzeile des Homescreens. */
  aktiveGesamt: () => request<{ aktiv: number }>('/aktiv'),

  /**
   * Mitspieler suchen. Der Server sammelt 30 Sekunden lang alle Suchenden und
   * setzt sie danach an EINEN Tisch, freie Plaetze mit Bots.
   *
   * Abgefragt statt zugestellt: Der WebSocket kennt nur Raeume je Tisch, und
   * wer sucht, hat noch keinen. Das Nachfragen ist zugleich das Lebenszeichen
   * — hoert der Client damit auf (Netz weg, Tab zu), faellt er von selbst aus
   * der Schlange.
   */
  sucheStarten: async (gameId: string, roh?: unknown, sitze?: number) => {
    const config = await appRegelsatz(gameId, roh);
    return post<Suchstand>(
      `/suche/${gameId}`,
      // `sitze` nur, wenn ein Bildschirm die Tischgroesse waehlen laesst
      // (Filler Extreme 1v1 oder 1v1v1v1); sonst sucht der Server die
      // Groesse ab Werk, wie vorher.
      config === undefined && sitze === undefined
        ? undefined
        : { config, ...(sitze === undefined ? {} : { sitze }) },
    );
  },
  sucheStand: (gameId: string) => request<Suchstand>(`/suche/${gameId}`),
  sucheAbbrechen: (gameId: string) => post<{ ok: true }>(`/suche/${gameId}/abbrechen`),

  /**
   * Quick-Play (seit dem 28.11.2026): Der Server waehlt unter den erlaubten
   * Spielen zuerst eine Suche, in der schon jemand wartet, dann einen offenen
   * Tisch mit Menschen, sonst ein zufaelliges Spiel. `spiele` weggelassen =
   * die gespeicherte Auswahl des Kontos (`vorlieben.schnellspiel`).
   */
  schnellspielStarten: (spiele?: string[]) =>
    post<Schnellspielstand>('/schnellspiel', spiele === undefined ? undefined : { spiele }),
  /** Was Quick-Play hier nehmen kann — fuer das Zahnrad-Blatt. */
  schnellspielKandidaten: () => request<{ kandidaten: SchnellspielKandidat[] }>('/schnellspiel/kandidaten'),
  /** Auswahl fuer Quick-Play speichern; null = alle Kandidaten. */
  schnellspielAuswahl: (spiele: string[] | null) =>
    put<{ schnellspiel: string[] | null }>('/me/schnellspiel', { spiele }),
  /** Herz auf der Spielseite: Favorit an oder aus. Antwort ist die ganze Liste. */
  favoritSetzen: (spiel: string, an: boolean) =>
    post<{ favoriten: string[] }>('/me/favoriten', { spiel, an }),
  /**
   * „Zuletzt gespielt" fuer Spiele, die der Server nicht selbst sieht (Solo,
   * Arenen) — der Bildschirm meldet sich beim Oeffnen. Tischspiele traegt der
   * Server beim Hinsetzen selbst ein.
   */
  zuletztMelden: (spiel: string) => post<{ ok: true }>(`/zuletzt/${encodeURIComponent(spiel)}`),

  tables: (gameId: string) => request<TableRow[]>(`/tables?game=${gameId}`),
  createTable: (body: {
    gameId: string;
    /*
     * Weglassen heisst: der Regelsatz des Spielmoduls. Wer hier etwas
     * mitschickt, UEBERSTIMMT das Modul — dieselben Zahlen im Client noch
     * einmal auszuschreiben ist deshalb nur richtig, solange ein Bildschirm
     * sie auch wirklich einstellen laesst (Regelsatz-Editor). Ein Bildschirm
     * ohne Einstellungen laesst das Feld weg.
     */
    config?: unknown;
    seats: number;
    rounds: number;
    visibility?: 'public' | 'on_request' | 'club_only';
    clubId?: string;
    fillWithBots?: boolean;
    botLevel?: BotLevel;
    /* Die Antwort traegt den Beitrittscode gleich mit — ihn danach ueber
       `/tables/:id` nachzuholen waere ein zweiter Ruf fuer eine Zeile, die
       schon vorliegt. */
  }) =>
    // Ohne Zähmung unverändert und sofort — nur die App holt für die Partykiste etwas nach.
    appZaehmt(body.gameId)
      ? appRegelsatz(body.gameId, body.config).then((config) => post<{ id: string; joinCode: string | null }>('/tables', { ...body, config }))
      : post<{ id: string; joinCode: string | null }>('/tables', body),
  /**
   * `angefragt`: Der Tisch ist nicht öffentlich, man sitzt noch nicht, der
   * Gastgeber muss zusagen (Server: tables/anfragen.ts). Dann wartet der
   * Bildschirm mit `anfrageStand` auf die Antwort.
   */
  joinTable: (id: string) => post<{ ok: true; angefragt?: boolean }>(`/tables/${id}/join`),
  /**
   * Einen Freund an den wartenden Tisch einladen (Server:
   * tables/tischeinladung.ts). `benachrichtigt`: Die Mitteilung ging an sein
   * Telefon; `nichtErreichbar`: keine App oder Mitteilungen aus.
   */
  tischEinladen: (id: string, accountId: string) =>
    post<{ status: 'benachrichtigt' | 'nichtErreichbar' }>(`/tables/${id}/einladen`, { accountId }),
  /** Offene Beitrittsanfragen; nur der Gastgeber bekommt sie (sonst 403). */
  anfragen: (id: string) =>
    request<{ anfragen: { accountId: string; displayName: string }[] }>(`/tables/${id}/anfragen`),
  entscheideAnfrage: (id: string, accountId: string, annehmen: boolean) =>
    post<{ ok: true }>(`/tables/${id}/anfragen/${accountId}`, { annehmen }),
  anfrageStand: (id: string) =>
    request<{ stand: 'offen' | 'angenommen' | 'abgelehnt' }>(`/tables/${id}/anfrage`),
  zieheAnfrageZurueck: (id: string) =>
    request<{ ok: true }>(`/tables/${id}/anfrage`, { method: 'DELETE' }),
  /**
   * Lernpfad eines Spiels: Pfad, erledigte Lektionen und Serie (lernen/sicht.ts).
   * Doppelkopf auf den alten Wegen, alle anderen unter `/lernpfad/spiel/…`
   * (lernen/spiele.ts) — so geht Doppelkopf auch gegen einen Server, der den
   * neuen Weg noch nicht kennt (Apple prueft gegen die Produktion).
   */
  lernpfad: (spiel: LernSpiel = 'doppelkopf') => request<LernpfadAnsicht>(lernWeg(spiel)),
  lektion: (id: string, spiel: LernSpiel = 'doppelkopf') =>
    request<Lektion>(`${lernWeg(spiel)}/lektion/${encodeURIComponent(id)}`),
  /** Lektion geschafft — zaehlt als Spieltag der Serie. */
  lektionFertig: (id: string, spiel: LernSpiel = 'doppelkopf') =>
    post<Spieltag>(`${lernWeg(spiel)}/lektion/${encodeURIComponent(id)}/fertig`),
  /** Uebungstisch gegen drei Anfaenger-Bots (Doppelkopf: eine Runde, Tafelrunde: eine Partie). */
  lernUebung: (spiel: LernSpiel = 'doppelkopf') => post<{ tableId: string }>(`${lernWeg(spiel)}/uebung`),
  /** Browort: heutige Runde, Serie, Zahlen (browort/sicht.ts). */
  quadorle: () => request<QuadorleAnsicht>('/browort/quadorle'),
  quadorleVersuch: (wort: string, tag: string, anzahl: number) =>
    post<QuadorleAnsicht>('/browort/quadorle/versuch', { wort, tag, anzahl }),
  browort: () => request<BrowortAnsicht>('/browort'),
  /** Ein Versuch. Unbekannte Woerter kommen als `browortUnbekannt` zurueck und kosten nichts. */
  browortVersuch: (wort: string) =>
    post<BrowortAnsicht & { belohnung: Belohnung | null; geschuetzt: boolean }>('/browort/versuch', { wort }),
  /** Heutiges Clanwort; null ohne Clan. */
  clanwort: () => request<{ clanwort: ClanwortAnsicht | null }>('/clanwort'),
  clanwortWahl: (wort: string) => post<{ clanwort: ClanwortAnsicht }>('/clanwort/wahl', { wort }),
  clanwortVersuch: (wort: string) =>
    post<{ clanwort: ClanwortAnsicht; belohnung: Belohnung | null }>('/clanwort/versuch', { wort }),
  /** Flying Bro: Fortschritt, Vorrat, Tagesgrenzen (flyingbro/sicht.ts). */
  flyingbro: () => request<FlyingbroAnsicht>('/flyingbro'),
  /** Level beginnen — der Server merkt sich die Zeit; zu schnelle Meldungen lehnt er ab. */
  flyingbroStart: (levelId: string, hilfsmittel: string[], boost?: 'zweites-leben') =>
    post<FlyingbroStartAntwort>('/flyingbro/start', { levelId, hilfsmittel, ...(boost ? { boost } : {}) }),
  /** Versuch melden: Sterne, Meilen und Münzen rechnet der Server. */
  flyingbroErgebnis: (m: FlyingbroMeldung) => post<FlyingbroErgebnisAntwort>('/flyingbro/ergebnis', m),
  /** Shop im Spiel: nur mit Flugmeilen, nie mit Hub-Münzen (Spezifikation, „Shop im Spiel"). */
  flyingbroKauf: (id: string) => post<FlyingbroAnsicht>('/flyingbro/kauf', { id }),
  /** Brosiedler: Köpfe der gesicherten Spielstände (minispiele/brosiedler/oberflaeche/wolke.ts). `kopf` null = gelöscht. */
  brosiedlerPlaetze: () =>
    request<{ plaetze: { platz: number; kopf: BrosiedlerKopf | null; gespeichert: number }[] }>('/brosiedler'),
  /** Brosiedler: ein gesicherter Stand, `daten` gzip in Base64. */
  brosiedlerPlatz: (platz: number) => request<{ kopf: BrosiedlerKopf; daten: string; gespeichert: number }>(`/brosiedler/platz/${platz}`),
  /** Brosiedler: sichern. `ok: false`, wenn der Server schon einen neueren Stand hat. `keepalive` beim Verlassen der Seite. */
  brosiedlerSichern: (platz: number, kopf: BrosiedlerKopf, daten: string, keepalive = false) =>
    request<{ ok: boolean }>(`/brosiedler/platz/${platz}`, { method: 'POST', body: JSON.stringify({ kopf, daten }), keepalive }),
  brosiedlerLoeschen: (platz: number, gespeichert: number) =>
    post<{ ok: boolean }>(`/brosiedler/platz/${platz}/loeschen`, { gespeichert }),
  /** Kartrennen allein: Sterne und Krone je Pokal am Konto (minispiele/kart/pokal.ts). */
  kartPokale: () => request<{ pokale: Record<string, { sterne: number; krone: boolean }> }>('/kart/pokale'),
  /** Meldet den Stand des Geräts; der Server führt nur nach oben zusammen und schickt das Ergebnis zurück. */
  kartPokaleMelden: (pokale: Record<string, { sterne: number; krone: boolean }>) =>
    post<{ pokale: Record<string, { sterne: number; krone: boolean }> }>('/kart/pokale', { pokale }),
  /** Tarnname fürs ganze Konto, nur für Admins (Server: tarnname.ts). Alle anderen bekommen 403. `name` trägt das Konto gerade. */
  tarnname: () => request<{ an: boolean; eigene: string[]; name: string }>('/me/tarnname'),
  tarnnameSetzen: (stand: { an: boolean; eigene: string[] }) => put<{ an: boolean; eigene: string[]; name: string }>('/me/tarnname', stand),
  /** Kartenmanufaktur: bis jetzt nachrechnen und zeigen (manufaktur/sicht.ts). */
  manufaktur: () => request<ManufakturAntwort>('/manufaktur'),
  /** Ausbauen, Meister, Schicht, Presse freischalten, Umziehen. */
  /** `bei`: wann getippt wurde, in Server-Zeit — sonst rechnet der Server ab Eingang, und der Tipp springt zurueck. */
  manufakturAktion: (aktion: ManufakturAktion, bei?: number) =>
    post<ManufakturAntwort>('/manufaktur/aktion', { ...aktion, bei }),
  /**
   * Der Tisch hinter einem Beitrittscode — zum Ansehen, ohne beizutreten.
   *
   * Zwei Rufe statt einem, weil ein vertippter Code sonst stumm an
   * irgendeinen fremden Tisch fuehrte.
   */
  tischPerCode: (code: string) =>
    request<TischVorschau>(`/tables/code/${encodeURIComponent(code)}`),
  beitretenPerCode: (code: string) =>
    post<{ tableId: string; angefragt?: boolean }>(`/tables/code/${encodeURIComponent(code)}/join`),
  /**
   * Ein Tisch mit seinem Beitrittscode — fuer die Einladung im Wartesaal.
   *
   * Seit dem 22.09.2026. Die Route gab es schon (`GET /api/tables/:tableId`,
   * sie schickt die ganze Tischzeile); gefehlt hat nur der Aufruf. Nur die
   * drei Felder, die die Einladung liest — der Rest der Zeile ist Server-
   * Innenleben und soll hier nicht als Vertrag erscheinen.
   */
  tischMitCode: (id: string) =>
    request<{
      table: { id: string; gameId: string; status: string; joinCode: string | null };
    }>(`/tables/${encodeURIComponent(id)}`),
  leaveTable: (id: string) => post<{ ok: true }>(`/tables/${id}/leave`),
  /** Eine laufende Partie endgültig verlassen (Startseite): Ein Bot spielt weiter, der Tisch ist kein Weiterspielen mehr. */
  leaveTableEndgueltig: (id: string) => post<{ ok: true }>(`/tables/${id}/leave`, { endgueltig: true }),
  pauseTable: (id: string) => mitFrist<{ ok: true }>(`/tables/${id}/pause`, { method: 'POST' }),
  resumeTable: (id: string) => mitFrist<{ ok: true }>(`/tables/${id}/resume`, { method: 'POST' }),
  /** Der festgeschriebene Regelsatz eines Tisches, zum Nachlesen am Tisch. */
  tableRules: (id: string) =>
    request<{ config: Record<string, unknown> }>(`/tables/${id}/rules`),

  ranking: (gameId: string) => request<RankingEntry[]>(`/rankings/${gameId}`),
  overallRanking: () => request<RankingEntry[]>('/rankings'),
  /** BroweGGames-Cup: Rangliste, Boost-Plan, eigener Stand (server: src/cup-dienst.ts). */
  cup: () => request<CupStand>('/cup'),
  cupVerlauf: (vor?: string) => request<CupVerlauf>(`/cup/verlauf${vor ? `?vor=${encodeURIComponent(vor)}` : ''}`),
  /** Dev-Bereich des Cups (`/dev/cup`, nur staging): Stand an einem beliebigen Tag. */
  cupDev: (kennwort: string, tag: string) =>
    request<CupStand>(`/cup/dev?tag=${encodeURIComponent(tag)}`, { headers: { 'x-dev-passwort': kennwort } }),
  /** Dev-Bereich: eine Testrunde für sich selbst buchen. */
  cupDevRunde: (kennwort: string, runde: { spiel: string; platz: number; gegner: 'bots' | 'menschen'; tag: string }) =>
    request<{ tag: string; boost: number; pokale: number; sitze: number; platz: number; plus: number }>('/cup/dev/runde', {
      method: 'POST',
      body: JSON.stringify(runde),
      headers: { 'x-dev-passwort': kennwort },
    }),
  /** Dev-Bereich: die Cup-Hausspieler sofort einen Takt spielen lassen. */
  cupDevTakt: (kennwort: string, tag: string) =>
    request<{ gebucht: number; tag: string; imCup: boolean }>('/cup/dev/takt', {
      method: 'POST',
      body: JSON.stringify({ tag }),
      headers: { 'x-dev-passwort': kennwort },
    }),
  /** Automatischer Takt der Cup-Hausspieler: zuletzt, als Nächstes (für den Countdown). */
  cupDevTaktStand: (kennwort: string) =>
    request<{
      an: boolean;
      letzter: string | null;
      letzteGebucht: number | null;
      naechster: string | null;
      taktMs: number;
      tag: string;
      jetzt: string;
    }>('/cup/dev/takt', { headers: { 'x-dev-passwort': kennwort } }),
  /** Probe-Cup: für das eigene Konto ist überall dieser Tag „heute“ (null = aus). */
  cupDevProbe: (kennwort: string, tag: string | null) =>
    request<{ tag: string | null }>('/cup/dev/probe', {
      method: 'POST',
      body: JSON.stringify({ tag }),
      headers: { 'x-dev-passwort': kennwort },
    }),
  /** Top 20 fuer einen Inhalt (bei Golf: eine Bahn) plus der eigene Platz. */
  bestenliste: (gameId: string, inhaltId: string) =>
    request<Bestenliste>(
      `/games/${encodeURIComponent(gameId)}/bestleistungen/${encodeURIComponent(inhaltId)}`,
    ),
  eigeneBestleistungen: (gameId: string) =>
    request<EigeneBestleistung[]>(`/me/bestleistungen/${encodeURIComponent(gameId)}`),

  profile: (accountId: string) => request<PlayerProfile>(`/players/${accountId}`),
  searchPlayers: (q: string) => request<PlayerRef[]>(`/players?q=${encodeURIComponent(q)}`),
  friends: () => request<FriendLists>('/friends'),
  /** Blockieren und Melden (melden/MeldenBlatt.tsx, Server melden-routen.ts). */
  blockieren: (accountId: string) => post<{ ok: true; blockiert: true }>(`/players/${accountId}/block`),
  entblocken: (accountId: string) =>
    request<{ ok: true; blockiert: false }>(`/players/${accountId}/block`, { method: 'DELETE' }),
  melden: (accountId: string, grund: Meldegrund, text?: string) =>
    post<{ ok: true }>(`/players/${accountId}/report`, { grund, ...(text ? { text } : {}) }),

  freundescode: () => request<{ code: string }>('/friends/code'),
  anfrageMitCode: (code: string) => post<{ status: 'pending' | 'accepted'; name: string }>('/friends/code', { code }),
  requestFriend: (accountId: string) =>
    post<{ status: 'pending' | 'accepted' }>(`/friends/${accountId}/request`),
  acceptFriend: (accountId: string) => post<{ ok: true }>(`/friends/${accountId}/accept`),
  removeFriend: (accountId: string) =>
    request<{ ok: true }>(`/friends/${accountId}`, { method: 'DELETE' }),

  /** Clanliste zum Beitreten, dazu die eigenen offenen Anfragen. */
  clubs: (search?: string) =>
    request<{ clubs: ClubSummary[]; pending: string[] }>(
      search ? `/clubs?search=${encodeURIComponent(search)}` : '/clubs',
    ),
  club: (clubId: string) => request<ClubDetail>(`/clubs/${clubId}`),
  createClub: (body: {
    name: string;
    crest: string;
    motto?: string | null;
    joinMode?: JoinMode;
    minTrophies?: number;
  }) => post<{ id: string }>('/clubs', body),
  updateClub: (
    clubId: string,
    body: {
      name?: string;
      crest?: string;
      motto?: string | null;
      joinMode?: JoinMode;
      minTrophies?: number;
    },
  ) => patch<{ ok: true }>(`/clubs/${clubId}`, body),
  joinClub: (clubId: string) =>
    post<{ status: 'joined' | 'requested' }>(`/clubs/${clubId}/join`),
  cancelClubRequest: (clubId: string) =>
    request<{ ok: true }>(`/clubs/${clubId}/join`, { method: 'DELETE' }),
  leaveClub: (clubId: string) =>
    request<{ ok: true }>(`/clubs/${clubId}/members/me`, { method: 'DELETE' }),
  acceptClubRequest: (clubId: string, accountId: string) =>
    post<{ ok: true }>(`/clubs/${clubId}/requests/${accountId}/accept`),
  rejectClubRequest: (clubId: string, accountId: string) =>
    post<{ ok: true }>(`/clubs/${clubId}/requests/${accountId}/reject`),
  setClubRole: (clubId: string, accountId: string, role: ClubRole) =>
    patch<{ ok: true }>(`/clubs/${clubId}/members/${accountId}`, { role }),
  kickClubMember: (clubId: string, accountId: string) =>
    request<{ ok: true }>(`/clubs/${clubId}/members/${accountId}`, { method: 'DELETE' }),

  /**
   * Clanchat. `seit` holt nur Neueres — der offene Chat fragt im
   * Sekundentakt nach, und die volle Seite bei jedem Abgleich waere
   * Verschwendung auf einer Mobilfunkleitung.
   */
  clubMessages: (clubId: string, seit?: string) =>
    request<{ messages: ChatMessage[] }>(
      seit
        ? `/clubs/${clubId}/messages?seit=${encodeURIComponent(seit)}`
        : `/clubs/${clubId}/messages`,
    ),
  postClubMessage: (clubId: string, body: string) =>
    post<ChatMessage>(`/clubs/${clubId}/messages`, { body }),
  deleteClubMessage: (clubId: string, messageId: string) =>
    request<{ ok: true }>(`/clubs/${clubId}/messages/${messageId}`, { method: 'DELETE' }),

  // --- Mememory: Vorschlagskasten -------------------------------------------

  /**
   * Die freigegebenen hochgeladenen Motive.
   *
   * `hochgeladen` sind NUR die freigegebenen Einsendungen. Genau diese
   * Liste wandert als `zusatz` in die Tisch-config, und das Spielmodul legt
   * sie zu seinem eigenen Katalog — sie ist der Teil, den das Modul beim
   * Bauen noch nicht kennen konnte.
   *
   * `grund` ist der feste Katalog des Moduls, durchgereicht vom Server. Er
   * gehoert NICHT in die `zusatz`-Liste (das Modul hat ihn schon) und dient
   * allein der Sammlungsseite: Sie zeigt auch, was noch fehlt, und braucht
   * dafuer den ganzen Topf.
   */
  mememoryMotive: () =>
    request<{
      grund: string[];
      hochgeladen: string[];
      namen: Record<string, string>;
      /**
       * Welche Motive einen Ton haben. Der Client laedt nur diese vor —
       * sonst waeren es zwei Dutzend Abrufe je Partie, von denen fast alle
       * mit „nicht gefunden" enden.
       */
      toene: string[];
    }>('/mememory/motive'),

  /**
   * Was das eigene Konto noch einreichen darf. `frei: null` heisst
   * unbegrenzt (Aufsicht). Der Stapel-Upload fragt das, bevor er
   * zuschneiden laesst.
   */
  mememoryEigene: () =>
    request<{ offen: number; frei: number | null; hoechstens: number }>('/mememory/eigene'),

  /**
   * Ein Bild einreichen. `direkt` wirkt nur bei der Aufsicht (der Server
   * prueft das nach) und stellt es sofort ins Spiel. `frei` ist der Rest,
   * den das Konto danach noch einreichen darf.
   */
  mememoryEinreichen: (bild: string, titel: string | null, direkt = false) =>
    post<{ kennung: string; status: 'vorschlag' | 'frei'; frei: number | null }>(
      '/mememory/vorschlaege',
      { bild, titel, direkt },
    ),

  /** Feedback vom Staging-Widget, siehe FeedbackWidget.tsx. */
  feedbackSenden: (daten: { beschreibung: string; screenshot?: string; seite: string }) =>
    post<{ ok: true }>('/feedback', daten),

  /**
   * „Passt nicht" zu einem Inhalt der Partykiste — nur auf staging, wie das
   * Feedback (minispiele/partykiste/PasstNicht.tsx, Server partykiste-routen.ts).
   */
  partykisteMelden: (daten: {
    katalog: string;
    kennung: string;
    grund: string;
    freitext?: string;
    tischId?: string;
    stufe?: number;
  }) => post<{ ok: true }>('/partykiste/meldung', daten),

  /** Was im Kasten liegt, plus der freigegebene Bestand. Nur Aufsicht. */
  mememoryVorschlaege: () =>
    request<{
      vorschlaege: {
        kennung: string;
        titel: string | null;
        pack: string | null;
        bild: string;
        einreicher: string | null;
        eingereichtAm: string;
      }[];
      freigegeben: {
        kennung: string;
        titel: string | null;
        pack: string | null;
        /** Haengt ein Ton daran? Nur das Ja oder Nein, nicht der Ton selbst. */
        hatTon: boolean;
      }[];
    }>('/mememory/vorschlaege'),

  /** Nur die Zahl fuer den Punkt am Briefkasten. Nur Aufsicht. */
  mememoryOffen: () => request<{ offen: number }>('/mememory/vorschlaege/anzahl'),

  mememoryFreigeben: (kennung: string) =>
    post<{ ok: true }>(`/mememory/vorschlaege/${kennung}/freigeben`),

  /**
   * Ein freigegebenes Motiv nachtraeglich aendern — Name, Zuschnitt oder
   * beides. Die Kennung bleibt, damit laufende Tische keine leere Karte
   * bekommen. Nur Aufsicht.
   */
  mememoryAendern: (
    kennung: string,
    /**
     * `ton: null` nimmt den Ton weg, ein fehlendes Feld laesst ihn stehen.
     * Die beiden zu verwechseln hiesse, bei jedem Umbenennen den Ton zu
     * loeschen.
     */
    aenderung: { titel?: string | null; bild?: string; ton?: string | null },
  ) => patch<{ ok: true }>(`/mememory/motive/${kennung}`, aenderung),

  // --- Mememory: Sammlung und Emote-Gurt ------------------------------------

  /**
   * Aufgedeckte Motive gutschreiben. Zurueck kommt, wie viele wirklich neu
   * waren — nur dafuer lohnt sich eine Anzeige.
   */
  mememoryGesehen: (kennungen: string[]) =>
    // `gurt` nur, wenn der Server ihn gerade von selbst gefuellt hat (die
    // ersten drei Memes eines Kontos, siehe server/src/sammlung.ts).
    post<{ neu: number; gesamt: number; gurt?: string[] }>('/mememory/sammlung', { kennungen }),

  /**
   * Die eigene Sammlung samt Gurt (die drei fuer den Tisch), den Schloessern
   * der drei Faecher und dem Zufallsschalter.
   *
   * `gesperrt` steht Stellung fuer Stellung zum `gurt` — eine eigene Liste
   * und kein Feld an der Kennung, weil das Schloss zum FACH gehoert und
   * nicht zum Motiv.
   */
  mememorySammlung: () =>
    request<{
      gesammelt: { kennung: string; platz: number | null; gesperrt: boolean }[];
      gurt: string[];
      gesperrt: boolean[];
      zufall: boolean;
      hoechstens: number;
    }>('/mememory/sammlung'),

  /** Den Gurt neu belegen. Die Liste ist die ganze Wahrheit. */
  mememoryGurt: (kennungen: string[], gesperrt?: boolean[]) =>
    request<{ gurt: string[] }>('/mememory/sammlung/gurt', {
      method: 'PUT',
      body: JSON.stringify({ kennungen, gesperrt }),
    }),

  /**
   * Den Zufallsgurt ein- oder ausschalten. Wirkt sofort — anders als der
   * Gurt, der erst beim Merken geschrieben wird.
   */
  mememoryZufall: (an: boolean) =>
    request<{ zufall: boolean }>('/mememory/sammlung/zufall', {
      method: 'PUT',
      body: JSON.stringify({ an }),
    }),

  /** Ablehnen und Herausnehmen sind derselbe Handgriff: die Zeile geht weg. */
  mememoryLoeschen: (kennung: string) =>
    request<{ ok: true }>(`/mememory/motive/${kennung}`, { method: 'DELETE' }),

  /** Clankrieg: Stand, Gegnersuche, Herausforderung. */
  clubWar: (clubId: string) => request<WarState>(`/clubs/${clubId}/war`),
  searchWar: (clubId: string) =>
    post<{ status: 'gepaart' | 'sucht' }>(`/clubs/${clubId}/war/search`),
  challengeWar: (clubId: string, gegnerId: string) =>
    post<{ ok: true }>(`/clubs/${clubId}/war/challenge`, { gegnerId }),
  acceptWar: (clubId: string, warId: string) =>
    post<{ ok: true }>(`/clubs/${clubId}/war/${warId}/accept`),
  cancelWar: (clubId: string, warId: string) =>
    request<{ ok: true }>(`/clubs/${clubId}/war/${warId}`, { method: 'DELETE' }),
};

// ---------------------------------------------------------------------------
// Push-Mitteilungen (docs/PUSH.md) — nur die App ruft das auf.
// ---------------------------------------------------------------------------

/** Kennungen wie im Server (push/kennungen.ts). Nie umbenennen. */
export type PushAnlass =
  | 'dran'
  | 'start'
  | 'einladung'
  | 'anfrage'
  | 'serie'
  | 'browort'
  | 'clanwort'
  | 'tischeinladung'
  | 'kalender';

export interface PushEinstellungen {
  anlaesse: Record<PushAnlass, boolean>;
  /** Wie viele Geraete dieses Kontos gerade Mitteilungen bekommen koennen. */
  geraete: number;
}

export const pushApi = {
  geraetAnmelden: (plattform: 'ios' | 'android', token: string) =>
    post<{ ok: true }>('/push/geraet', { plattform, token }),
  geraetAbmelden: (token: string) =>
    request<{ ok: true; entfernt: boolean }>('/push/geraet', {
      method: 'DELETE',
      body: JSON.stringify({ token }),
    }),
  einstellungen: () => request<PushEinstellungen>('/push/einstellungen'),
  setzeEinstellungen: (aenderung: Partial<Record<PushAnlass, boolean>>) =>
    request<PushEinstellungen>('/push/einstellungen', {
      method: 'PUT',
      body: JSON.stringify(aenderung),
    }),
};

// ---------------------------------------------------------------------------
// Spielarten (seit dem 28.11.2026)
// ---------------------------------------------------------------------------

/**
 * Eine Spielart, wie sie das Modul liefert (`GameMeta.spielarten`). Die
 * `config` ist ein fertiger Regelsatz samt `variante` — der Client schickt
 * sie unveraendert an Suche und Tischbau und schreibt nichts davon ab.
 * Name und Satz stehen im Woerterbuch (`spielart.<spiel>.<id>.name/.text`).
 */
export interface Spielart {
  id: string;
  config: Record<string, unknown>;
  /** Rundenzahl der Suche in dieser Spielart, falls nicht die erste Vorschlagszahl. */
  runden?: number;
}

/**
 * Eigener Block statt eines Eintrags in `api`: Am Startseitenumbau arbeiten
 * mehrere Zweige gleichzeitig in derselben Datei, und jeder neue Eintrag
 * mitten in `api` waere eine Konfliktzeile mehr.
 */
export const spielartenApi = {
  /** Die Spielarten eines Spiels; leer, wenn es keine hat. Die erste ist die Vorgabe. */
  liste: (gameId: string) =>
    request<{ spielarten: Spielart[] }>(`/games/${gameId}/spielarten`).then((a) => ({
      ...a,
      spielarten: a.spielarten.filter((art) => spielartErlaubt(gameId, art.id)),
    })),
};

// ---------------------------------------------------------------------------
// Die Gruppe der neuen Startseite (Server: src/gruppe/dienst.ts)
// ---------------------------------------------------------------------------

export type GruppenEmote = 'winken' | 'tanzen' | 'jubeln' | 'lachen' | 'verbeugen' | 'daumen' | 'schneeball';

export interface GruppenSicht {
  readonly id: string;
  readonly code: string;
  readonly fuehrt: string;
  readonly ich: string;
  readonly mitglieder: readonly {
    id: string;
    name: string;
    bereit: boolean;
    online: boolean;
    emote: { art: GruppenEmote; nr: number } | null;
    vorschlag?: GruppenVorschlag;
    /** Der getragene Skin (`skin-<figur>`) oder null — `figurVonSkin` (spind/skin.ts) macht die Figur daraus. */
    skin: string | null;
    /**
     * Getragenes Zubehör (Hut, Brille, Oberteil; „keine Brille“ fehlt) —
     * `teileAus` (spind/skin.ts) macht daraus Kappe, Brille und Münze.
     * Optional, damit ein älterer Server nicht als Fehler auffällt.
     */
    zubehoer?: readonly string[];
  }[];
  readonly modus: { spiel: string; art: string | null; config?: Record<string, unknown>; auffuellen?: 'bots' | 'online' | 'keine'; sitze?: number; runden?: number };
  readonly arena?: 'ice-clash' | 'tanks-online';
  readonly arenaSitz?: { spiel: 'ice-clash' | 'tanks-online'; token: string; code: string };
  readonly countdownRest?: number | null;
  readonly startFehler?: string;
  /** `teilnehmer`: wer dort wirklich sitzt — nur die gehen hin. */
  readonly tisch: { id: string; gameId: string; nr: number; teilnehmer: readonly string[] } | null;
  /** Läuft eine gemeinsame Mitspielersuche: Restzeit und wie viele (mit Fremden) im Fenster. */
  /** `config`: Regelsatz des Suchfensters (seit dem 08.12.2026) — das Kartrennen liest daraus die Strecke zum Vorladen. */
  readonly suche: { gameId: string; restMs: number; suchende: number; config?: unknown } | null;
  /** Nur beim Betroffenen: Nummer des zuletzt abgelehnten Vorschlags. */
  readonly vorschlagAbgelehnt?: number;
  /** Spiel mit eigener Seite als Gruppenwahl (Göttingen Raid, Schuhkarton) und der Start dorthin — neue `nr` = alle gehen hin (12.12.2026). */
  readonly ziel?: Gruppenziel;
  /** Teamgröße des Raids, im Modus-Blatt gewählt (20.12.2026); fehlt bei einem älteren Server. */
  readonly teamgroesse?: RaidTeamgroesse;
  readonly ausflug?: { ziel: Gruppenziel; nr: number; teamgroesse?: RaidTeamgroesse };
}

/** Spiele mit eigener Seite, die der Server als Gruppenwahl kennt (gruppe/dienst.ts, `GRUPPENZIELE`). */
export type Gruppenziel = 'raid' | 'schuhkarton';

/** Solo, Duo, Trio, Squad — dieselben Kennungen wie `?modus=` des Raids. */
export type RaidTeamgroesse = 'solo' | 'duo' | 'trio' | 'squad';

/** Was ein Mitglied, das nicht führt, gern spielen würde (gruppe/dienst.ts). */
export interface GruppenWunsch {
  readonly spiel: string;
  readonly art?: string | null;
  readonly config?: unknown;
  readonly auffuellen?: 'bots' | 'online' | 'keine';
  readonly sitze?: number;
  readonly runden?: number;
  readonly teamgroesse?: RaidTeamgroesse;
}
export interface GruppenVorschlag extends GruppenWunsch {
  readonly nr: number;
  readonly hindernis?: 'gruppeZuGross' | 'spielGesperrt' | 'einstellungen';
}

export interface GruppenAbruf {
  readonly gruppe: GruppenSicht | null;
  readonly einladungen: readonly { id: string; von: { id: string; name: string; skin: string | null }; groesse: number; modus: string }[];
  /** `skin`: der getragene Skin (`skin-<figur>`) oder null — dieselben Pinguine wie auf der Bühne. */
  readonly freunde: readonly GruppenFreund[];
  /** Mitglieder des eigenen Clans, die keine Freunde sind — einladen darf man sie trotzdem. `null` ohne Clan. */
  readonly clan: { readonly name: string; readonly mitglieder: readonly GruppenFreund[] } | null;
}

export interface GruppenFreund {
  readonly id: string;
  readonly name: string;
  readonly online: boolean;
  readonly inGruppe: boolean;
  readonly gruppengroesse: number;
  readonly mitMir: boolean;
  readonly skin: string | null;
  /** Wie bei den Gruppenmitgliedern. */
  readonly zubehoer?: readonly string[];
}

/**
 * Im Takt abgefragt — das Nachfragen ist zugleich das Lebenszeichen, aus dem
 * „online“ entsteht (wie Suche und Bock-Lobby; der WebSocket kennt nur Tische).
 */
export const gruppeApi = {
  arena: (spiel: string, auffuellen: 'bots' | 'online') => put<GruppenSicht>('/gruppe/arena', {spiel, auffuellen}),
  abruf: () => request<GruppenAbruf>('/gruppe'),
  einladen: (kontoId: string) => post<GruppenAbruf>(`/gruppe/einladen/${kontoId}`),
  code: () => post<{ code: string }>('/gruppe/code'),
  beitreten: (code: string) => post<GruppenAbruf>(`/gruppe/beitreten/${encodeURIComponent(code)}`),
  annehmen: (einladungId: string) => post<GruppenAbruf>(`/gruppe/einladung/${einladungId}/annehmen`),
  ablehnen: (einladungId: string) => post<{ ok: true }>(`/gruppe/einladung/${einladungId}/ablehnen`),
  verlassen: () => post<{ ok: true }>('/gruppe/verlassen'),
  bereit: (bereit: boolean) => mitFrist<GruppenSicht>('/gruppe/bereit', { method: 'POST', body: JSON.stringify({ bereit }) }),
  emote: (emote: GruppenEmote) => post<GruppenSicht>('/gruppe/emote', { emote }),
  modus: (spiel: string, art: string | null, config?: unknown, auffuellen?: 'bots' | 'online' | 'keine', sitze?: number, runden?: number) =>
    put<GruppenSicht>('/gruppe/modus', { spiel, art, auffuellen, ...(config !== undefined ? { config: jugendfrei(spiel, config) } : {}), ...(sitze ? { sitze } : {}), ...(runden ? { runden } : {}) }),
  /** Spiel mit eigener Seite als Gruppenwahl; `los` schickt alle Mitglieder mit der Gruppenkennung dorthin. */
  ziel: (ziel: Gruppenziel | null, los = false, teamgroesse?: RaidTeamgroesse, countdown = false) =>
    put<GruppenSicht>('/gruppe/ziel', { ziel, los, ...(teamgroesse ? { teamgroesse } : {}), ...(countdown ? { countdown } : {}) }),
  vorschlag: (wunsch: GruppenWunsch) => put<GruppenSicht>('/gruppe/vorschlag', wunsch),
  vorschlagZuruecknehmen: () => post<GruppenSicht>('/gruppe/vorschlag/zuruecknehmen'),
  vorschlagUebernehmen: (von: string, nr: number) => post<GruppenSicht>(`/gruppe/vorschlag/${von}/uebernehmen`, { nr }),
  vorschlagAblehnen: (von: string, nr: number) => post<GruppenSicht>(`/gruppe/vorschlag/${von}/ablehnen`, { nr }),
  /** Mit Modus: Wahl und Start in EINEM Aufruf, kein Wettlauf mit einem früheren Modus-Update. */
  start: async (spiel?: string, art?: string | null, roh?: unknown, auffuellen: 'bots' | 'online' | 'keine' = 'bots', countdown = false, sitze?: number, runden?: number) => {
    const config = spiel ? await appRegelsatz(spiel, roh) : roh;
    return post<GruppenSicht>('/gruppe/start', { ...(spiel ? { spiel, art: art ?? null } : {}), ...(config !== undefined ? { config } : {}), auffuellen, countdown, ...(sitze && spiel ? { sitze } : {}), ...(runden && spiel ? { runden } : {}) });
  },
  /** Wer führt: die gemeinsame Mitspielersuche abbrechen. */
  countdownAbbrechen: () => post<GruppenSicht>('/gruppe/countdown/abbrechen'),
  sucheAbbrechen: () => post<GruppenSicht>('/gruppe/suche/abbrechen'),
};
