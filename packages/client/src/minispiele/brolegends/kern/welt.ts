/**
 * BroLegends: der Spielkern (Tom, 08.12.2026).
 *
 * Eine Welt, ein Schritt: `schritt(welt, dt)` rechnet Pinguine, Vasallen,
 * Türme, Dschungel, Geschosse und Felder weiter. Ohne React, ohne three,
 * ohne Netz — die Bühne liest die Welt nur, der Funk packt sie nur ein.
 *
 * Wer rechnet: allein das eigene Gerät, online der Gastgeber. Der Gast
 * bekommt die Welt gefunkt und bewegt nur seinen eigenen Pinguin
 * (`held.fern` beim Gastgeber, `spiegelSchritt` beim Gast, siehe funk.ts).
 *
 * Zufall kommt nur aus `welt.zufall` (Saat aus der Partie): Zwei Läufe mit
 * derselben Saat und denselben Eingaben enden gleich — so lässt sich der
 * Kern prüfen.
 */

import { type Faehigkeit, PLAETZE, PLATZ_ULT, RANG_MAX, type Zustand, ZUSTAND_REIHE, faehigkeit, faehigkeitNr, faehigkeitPer, rangAb } from './faehigkeiten';
import { ANZAHL, BEGLEITER, type BegleiterArt, type Hilfen, RANG_FAKTOR, SCHLUEPFEN, begleiterSchritt, istBegleiterTyp, urheber } from './begleiter';
import { rechneSicht, sieht } from './blick';
import { AUTO, AUTO_GESCHOSSE, type AutoGeschoss, autoNr, autoVon } from './autoangriff';
import { BONUS, ELEMENT_REIHE, type Element, type Elementtraeger, angebot, elementWerte, hungerSchwelle, zaehleHeld } from './elemente';
import { AKTIV, type Aktiv, GEGENSTAENDE, LADEN_RADIUS, LOHN, PASSIV, POSTEN, TASCHE, VERKAUF_ANTEIL, type Werte, durchlass, hatPassiv, kaufPlan, meisterPlaetze, taschenWerte } from './laden';
import { BRUNNEN, BRUNNEN_RADIUS, HALB_X, HALB_Z, HINDERNISSE, LAGER, type MonsterTyp, NEXUS, type Team, TUERME, abstand, wegVon } from './karte';

// ---------------------------------------------------------------------------
// Zahlen
// ---------------------------------------------------------------------------

export const KILL_ZIEL = 7;
export const STUFE_MAX = 9;
/**
 * Bis Stufe 1 braucht es so viel Erfahrung: etwa eine halbe Welle. Der Pinguin beginnt auf Stufe 0, nur mit seinem
 * Auto-Angriff (Tom, 19.12.2026). Gemessen kommt die erste Fähigkeit auf der Lane 5 bis 14 s nach dem ersten Kontakt
 * der Vasallen (der ist nach 21,5 s); wer zuerst ein Lager im Dschungel räumt, hat sie nach etwa 12 s. Später geht
 * es nicht, ohne Stufe 2 zu verschieben: Die kam schon immer 13 bis 28 s nach dem Kontakt.
 */
export const XP_ERSTE = 50;
/**
 * Erfahrung bis zur nächsten Stufe, ab Stufe 0. Die ersten beiden Schritte zusammen kosten so viel wie früher der
 * erste (110): Stufe 2 und alles danach kommt, wann es immer kam.
 */
const XP_BIS = [XP_ERSTE, 110 - XP_ERSTE, 170, 230, 290, 350, 410, 470, 530];
/** So lange haben alle Zeit, vor dem Kampf ihren Auto-Angriff zu wählen (s). Wer dann keinen hat, bekommt einen zugelost. */
export const START_WAHL = 20;
/** In diesem Umkreis bekommt ein Pinguin Erfahrung für gefallene Vasallen. */
const XP_UMKREIS = 14;

/**
 * Die Grundwerte des Pinguins. Seit dem 14.12.2026 gibt es keine Champions mehr (Tom: Fähigkeiten-Draft mit
 * Elementen): Alle spielen denselben Pinguin mit dem Skin aus der Lobby — die Werte des früheren Pinguin-Champions,
 * mit etwas Grundabwehr, weil die Spezial-Gegenstände teurer sind. Er wirft Schneebälle (Fernkampf).
 */
export const PINGUIN = { hp: 700, hpJeStufe: 90, schaden: 66, schadenJeStufe: 8, reichweite: 7, takt: 0.72, tempo: 6, radius: 0.8, ruestung: 10, magieresistenz: 10, hoehe: 3.9 } as const;

export const VASALL = {
  nah: { hp: 300, schaden: 14, reichweite: 1.8, takt: 1.0, tempo: 3.6, radius: 0.55, xp: 22 },
  fern: { hp: 190, schaden: 22, reichweite: 6, takt: 1.3, tempo: 3.6, radius: 0.5, xp: 18 },
  belagerer: { hp: 520, schaden: 40, reichweite: 7.5, takt: 1.8, tempo: 3.2, radius: 0.8, xp: 45 },
  // Begleiter stehen in derselben Liste wie die Vasallen der Wellen (kern/begleiter.ts).
  ...BEGLEITER,
} as const;
export type VasallTyp = keyof typeof VASALL;
/** Die Vasallen der Wellen — ohne die Begleiter. */
export type Wellentyp = Exclude<VasallTyp, BegleiterArt>;
const TURM = { hp: [1600, 1800], schaden: 85, reichweite: 8.5, takt: 1.0, radius: 1.6 } as const;
const NEXUS_HP = 2000;
const NEXUS_RADIUS = 2.8;
export const MONSTER = {
  robbe: { hp: 520, schaden: 26, reichweite: 2.2, takt: 1.2, radius: 1.0, xp: 70, wieder: 90 },
  yeti: { hp: 950, schaden: 42, reichweite: 2.6, takt: 1.3, radius: 1.3, xp: 110, wieder: 90 },
  drache: { hp: 2200, schaden: 70, reichweite: 4.2, takt: 1.5, radius: 2.2, xp: 220, wieder: 120 },
} as const;
/** Der Drache erscheint zum ersten Mal nach so vielen Sekunden. */
export const DRACHE_AB = 90;
const WELLE_AB = 5;
const WELLE_TAKT = 25;
/** Sichtweite der Vasallen: so weit entfernt lassen sie sich vom Weg ablenken. */
const SICHT = 7.5;
/**
 * Was ein erlegtes Monster bringt: Die Robbe heilt um diesen Anteil des vollen Lebens, der Yeti stärkt den
 * Auto-Angriff für `dauer` Sekunden, jeder Drache bringt bleibend `anteil` mehr Schaden und Leben, höchstens
 * `hoechstens`-mal. Das Regelwerk und die Übersicht füllen ihre Sätze hieraus (`karteninfo.ts`): Wer hier nachstellt,
 * ändert die Erklärung in jeder Sprache mit.
 */
export const BEUTE = {
  robbe: { heilung: 0.15 },
  yeti: { dauer: 45, faktor: 1.2 },
  drache: { anteil: 0.1, hoechstens: 3 },
} as const;
/** Kombos: so viel mehr Schaden macht die zweite Fähigkeit auf ein markiertes Ziel. */
export const KOMBO = { blitzAufGeladen: 1.6, eisAufGefroren: 1.35, angriffAufBrennend: 1.25 } as const;
export const FEUER_DAUER = 4;
export const WAND_DAUER = 30;
const MAUER_DICKE = 0.7;
export const KAISER_DAUER = 8;
/** So lange hält ein Schild, der nicht an eine Verwandlung gebunden ist (Bambussnack). */
export const SCHILD_DAUER = 4;
/** Galopp: so viel schneller läuft die Giraffe, solange er wirkt. */
export const EILE_FAKTOR = 1.4;
/** Mahlstrom: so schnell zieht er zur Mitte (m/s) — langsamer als ein Verlangsamter läuft, heraus kommt man also. */
export const STRUDEL_ZUG = 2.0;
/** Wirbelsturm: so lange zieht er, so schnell (m/s) — da kommt keiner heraus —, und so nah an der Mitte schleudert er hoch. */
export const STURM = { dauer: 1.2, zug: 7, mitte: 2.6 } as const;
/** Seelenstrahl: So weit darf das Ziel weg sein, bevor er reißt; dieser Anteil vom Schaden heilt den Werfer. */
export const SAUG_REISST = 11;
export const SAUG_HEIL = 0.5;
/** Halsschwung: Der Bogen nach vorn ist gut ein Drittel des Kreises (Kosinus des halben Winkels). */
const SCHWUNG_COS = Math.cos((65 * Math.PI) / 180);
/** Zustände: so viel weniger teilt ein Schwacher aus, so viel mehr steckt ein Verwundbarer ein. */
export const SCHWACH_FAKTOR = 0.7;
export const WUND_FAKTOR = 1.25;
export const WUND_DAUER = 5;
/** Mit gehaltenem Angriffsknopf setzt der Pinguin so weit über seine Reichweite hinaus nach. */
const NACHSETZEN = 6;
/**
 * Der Bot bekommt weniger Erfahrung und Münzen als ein Mensch (Tom nach den ersten Runden, 08.12.2026: „der
 * farmt zu gut, der ist immer ein Level höher als ich"). Er steht pausenlos an der Welle und verpasst keinen
 * Vasallen — ein Mensch läuft, kauft ein und schaut auf die Karte. Der Abschlag gleicht das aus.
 */
export const BOT_ERTRAG = 0.72;
/**
 * Wirkzeit (Tom, 18.12.2026: „Die Fähigkeiten sind alle instant, das ist das Problem … erst eine Animation, ein
 * Kreis, der sich bildet, und dann kommt der Schaden"). Wie lange eine Fähigkeit braucht, steht bei ihr
 * (`wirkzeit` in kern/faehigkeiten.ts); hier stehen die Regeln, die für alle gelten:
 *
 * - `wirke` prüft und beginnt den Wurf; die Wirkung kommt, wenn die Wirkzeit um ist (`loeseAus`).
 * - Ort und Richtung stehen ab dem Beginn fest — wer aus dem Feld läuft, wird nicht getroffen. Ein anvisiertes
 *   Ziel wird verfolgt; der Wurf verpufft, wenn es stirbt, verschwindet oder deutlich außer Reichweite gerät.
 * - Der Pinguin steht während der Wirkzeit (außer bei `imLauf`) und greift nicht an.
 * - Die Abklingzeit beginnt mit dem Wurf. Betäubung, Stummheit und Tod brechen ihn ab; dann ist die Fähigkeit
 *   schon nach einem Viertel ihrer Abklingzeit wieder da.
 */
export const WIRK = {
  /** Abgebrochen oder verpufft: Von der Abklingzeit bleibt höchstens dieser Anteil, aber nicht weniger als `abbruchMindestens` s. */
  abbruchAnteil: 0.25,
  abbruchMindestens: 1.5,
  /** So weit darf ein anvisiertes Ziel über die Reichweite hinaus sein (Meter). Weglaufen reicht dafür nicht, ein Sprung oder Rutscher schon. */
  leine: 4,
  /** Kürzere Betäubungen (die Entladung des Blitz-Bonus) brechen nicht ab — sie halten die Wirkzeit nur kurz an. */
  unterbrichtAb: 0.2,
} as const;
/** Pinguin-Rutscher: höchstens so lange, so schnell, und so stark lässt er sich mit dem Stick lenken (rad/s). */
export const RUTSCH_DAUER = 4;
export const RUTSCH_TEMPO = 10.5;
const RUTSCH_LENKEN = 1.7;

// ---------------------------------------------------------------------------
// Typen
// ---------------------------------------------------------------------------

/** Was alle Kämpfer gemeinsam haben. `team` 2 = neutral (Dschungel). */
export interface Einheit {
  id: number;
  team: 0 | 1 | 2;
  x: number;
  z: number;
  r: number;
  rich: number;
  hp: number;
  maxHp: number;
  tot: boolean;
  /** Sekunden bis zum nächsten Schlag. */
  angriffUhr: number;
  /** Kennung des Ziels, −1 = keins. */
  ziel: number;
  betaeubt: number;
  langsam: number;
  /** Läuft für die Bühne nach einem Schlag ab (Ausholbewegung). */
  schlag: number;
  /** Läuft für die Bühne nach einem Treffer ab (Aufblitzen). */
  treffer: number;
  /** Kombo-Marken (Sekunden): vom Zap aufgeladen, vom Frostschock gefroren, vom Glutfeld in Brand. */
  geladen: number;
  gefroren: number;
  brennt: number;
  /** Weitere Zustände (Sekunden): keine Fähigkeiten · weniger Schaden austeilen · nicht laufen · mehr Schaden nehmen. */
  stumm: number;
  schwach: number;
  wurzel: number;
  wund: number;
  /** Unterkühlt (Eis-Bonus, Frostzepter): so viel Prozent langsamer, solange `kaltUhr` läuft. */
  kalt: number;
  kaltUhr: number;
  /** Nachbrennen (Feuer-Bonus): Schaden je Sekunde, wie lange noch, und von wem. */
  brand: number;
  brandUhr: number;
  brandQuelle: number;
}

/**
 * Woher ein Schaden kommt: Grundangriff (Rüstung hilft), Fähigkeit (Magieresistenz hilft) oder `magie` — von
 * Magieresistenz gedämpft wie eine Fähigkeit, löst aber selbst nichts aus (Nachbrennen, Entladungen, Dornen). Sonst
 * zündete jeder Brandschaden wieder einen Brand.
 */
export type Schadensart = 'angriff' | 'zauber' | 'magie';

export interface Eingabe {
  /** Laufrichtung in Weltachsen, Länge höchstens 1. */
  bx: number;
  bz: number;
  /** Angriffsknopf gehalten. */
  angriff: boolean;
  /** Gewähltes Ziel für den Angriff, −1 = das nächste. */
  zielId: number;
}

export interface Held extends Einheit {
  sitz: number;
  name: string;
  figur: string;
  bot: boolean;
  /** Online beim Gastgeber: Ort und Würfe kommen vom Gerät des Gasts. */
  fern: boolean;
  stufe: number;
  xp: number;
  /** Unverteilte Fähigkeitspunkte. */
  punkte: number;
  /**
   * Die vier Fähigkeiten auf Q, E, F, R — Kennungen aus faehigkeiten.ts, `''` = noch nicht gewählt. Gewählt wird
   * beim ersten Punkt auf einen Platz (`waehle`, Angebote aus kern/elemente.ts).
   */
  kit: readonly string[];
  /**
   * Der Auto-Angriff: sein Element (kern/autoangriff.ts), `null` = noch keiner gewählt. Er zählt für die Boni der
   * Elemente mit wie eine Fähigkeit (`zaehleHeld`) — mit vier Fähigkeiten und einem Meisterstück sind es bis zu sechs.
   */
  auto: Element | null;
  /** Zählt die Treffer des Auto-Angriffs: Eis unterkühlt bei jedem dritten, Blitz springt bei jedem vierten über. */
  autoTreffer: number;
  /** Rang (0 = nicht gelernt, bis 3) und Abklingzeit je Platz. */
  rang: number[];
  abkling: number[];
  /**
   * Wirkzeit (`WIRK`): der Platz, der gerade gewirkt wird (−1 = keiner), und wie lange es noch dauert. `wirkX`,
   * `wirkZ` halten fest, wohin: bei `punkt` der Ort, bei `richtung` die Richtung (Länge 1), bei `einheit` der
   * letzte Ort des Ziels mit der Kennung `wirkZiel`.
   */
  wirkPlatz: number;
  wirkUhr: number;
  wirkX: number;
  wirkZ: number;
  wirkZiel: number;
  kills: number;
  tode: number;
  /** Sekunden bis zum Aufstehen, 0 = lebt. */
  wiederUhr: number;
  /** Schild (fängt Schaden vor dem Leben ab) und wie lange er noch hält. */
  schild: number;
  schildUhr: number;
  /** Gewachsen: Kaiserpinguin oder Riesenpanda — größer, mehr Schaden, schnellere Schläge. */
  kaiserUhr: number;
  yetiUhr: number;
  /** Galopp: so lange läuft er schneller; `tritt` ist der Zusatzschaden des nächsten Grundangriffs in dieser Zeit. */
  eile: number;
  tritt: number;
  /** Münzen für den Laden und die Tasche: je Platz die Nummer eines Gegenstands (kern/laden.ts), −1 = leer. */
  muenzen: number;
  tasche: number[];
  /** Wachposten in der Tasche (gekauft, noch nicht gestellt). */
  posten: number;
  /** Spiegeleis: so lange prallt die nächste gegnerische Fähigkeit ab; `bannHeil` heilt dabei. */
  bann: number;
  bannHeil: number;
  /** Drachenfeuer: bleibende Stapel (bis `BEUTE.drache.hoechstens`). */
  drache: number;
  /** Für die Übersicht auf Tab (Tom, 14.12.2026): letzte Schläge an Vasallen, leer geräumte Lager, erlegte Drachen, verdiente Münzen ohne den Sold je Sekunde. */
  vasallen: number;
  lager: number;
  drachen: number;
  verdient: number;
  /** Engel des Lebens: so lange liegt er noch (0 = steht), und so lange, bis der Engel wieder bereit ist. */
  engelUhr: number;
  engelAbkling: number;
  /** Engel des Lebens: Wer den tödlichen Treffer gesetzt hat — sein Kill, wenn das Fenster ungenutzt verstreicht. */
  engelQuelle: number;
  /** Frosthand (Eis-Bonus ab 3): so lange friert die nächste Auto-Attacke ein. */
  frostUhr: number;
  /** Unsichtbar (Ring der Macht, Schattenschritt): so lange sehen ihn Gegner nicht (kern/blick.ts). */
  unsichtbar: number;
  /**
   * Seelenstrahl und Seelenernte: an wem der Strahl hängt (−1 = an keinem), wie lange noch, wie viel Schaden je
   * Sekunde, und ob es die Ernte ist (die setzt die Ult zurück, wenn das Ziel daran stirbt).
   */
  saugZiel: number;
  saugUhr: number;
  saugDps: number;
  saugErnte: boolean;
  /** Steinform des Felsenpanzers: so lange weniger Schaden und nicht zu verschieben. */
  steinform: number;
  /** Abklingzeit der auslösbaren Meisterstücke, je Taschenplatz. */
  aktivAbkling: number[];
  /** Urinstinkt (Tier-Bonus bei 4): so lange, bis er wieder schützen kann. */
  urinstinktUhr: number;
  /** Zählt die Auto-Attacken für die Donnerklinge (jede dritte entlädt). */
  schlagNr: number;
  eingabe: Eingabe;
  /** Pinguin-Rutscher: Restzeit, Richtung (Länge = Tempo), Rammschaden und Betäubung beim Aufprall. */
  rutschUhr: number;
  rutschX: number;
  rutschZ: number;
  rutschSchaden: number;
  rutschStun: number;
  rutschGetroffen: number[];
  /** Eisloch: wohin die Fähigkeit beim zweiten Tipp zurückbringt, und wie lange noch (0 = keins). */
  ankerX: number;
  ankerZ: number;
  ankerUhr: number;
  /** So lange nach einem Treffer auf den gegnerischen Pinguin zielen Türme auf einen. */
  turmZorn: number;
  /** So lange nach einem Treffer eines gegnerischen Pinguins zählt der eigene Tod als dessen Kill (`gejagtVon` = Kennung). */
  gejagt: number;
  gejagtVon: number;
  /** Sekunden seit dem letzten erlittenen Schaden (Erholung setzt danach ein). */
  ruhe: number;
  bewegt: boolean;
}

export interface Vasall extends Einheit {
  typ: VasallTyp;
  lane: number;
  /** Nächster Wegpunkt. */
  weg: number;
  denkUhr: number;
  /** Nur Begleiter (kern/begleiter.ts): der Pinguin, dem er gehört. */
  herr?: number;
  /** Nur Begleiter: so lange lebt er noch. */
  rest?: number;
  /** Nur Begleiter: Schaden je Treffer (nach dem Rang der Fähigkeit). */
  kraft?: number;
  /** Nur Begleiter: Winkel auf der Kreisbahn (Möwe), Zeit, bis er aus dem Boden ist (Krabbe), oder Weg hinaus (Schwarm). */
  phase?: number;
  /** Nur der Fledermausschwarm: wen er auf diesem Weg schon gebissen hat, und wie viel Schaden er heimbringt. */
  gebissen?: number[];
  beute?: number;
}

export interface Turm extends Einheit {
  lane: number;
  stufe: number;
  /** Wie oft in Folge derselbe Pinguin getroffen wurde — jeder Schuss tut mehr weh. */
  folge: number;
}

export interface Monster extends Einheit {
  lager: number;
  typ: MonsterTyp;
  heimX: number;
  heimZ: number;
  /** Sekunden bis zum Wiedererscheinen, 0 = da. */
  wiederUhr: number;
}

/** `harpune` ist der Donnerspeer (der Name blieb, weil der Funk die Arten nach ihrer Stelle zählt), `feuer` der Feuerball. */
/** `frost`: der Frostbolzen der Eistürme (seit 14.12.2026; vorher schossen sie die Kugel der Belagerer). */
/** Seit dem 19.12.2026 dazu: die Geschosse der Auto-Angriffe (kern/autoangriff.ts) und `kette`, der überspringende Funke des Funkenschlags. */
export type GeschossArt = 'ball' | 'pfeil' | 'kugel' | 'zapfen' | 'fisch' | 'lawine' | 'schnee' | 'harpune' | 'haken' | 'feuer' | 'frost' | AutoGeschoss | 'kette' | 'schneewurf';

export interface Geschoss {
  id: number;
  art: GeschossArt;
  team: 0 | 1 | 2;
  quelle: number;
  x: number;
  z: number;
  /** Flugrichtung (bei zielsuchenden wird sie jeden Schritt neu gesetzt). */
  dx: number;
  dz: number;
  tempo: number;
  /** Zielsuchend: Kennung; sonst −1. */
  ziel: number;
  /** Verbleibender Weg (nur ohne Ziel). */
  rest: number;
  schaden: number;
  /** Zweiter Wert der Fähigkeit (Heilung, Verlangsamung). */
  wert: number;
  /** Schaden einer Fähigkeit (Zaubermantel, Spiegeleis) statt eines Grundangriffs. */
  zauber: boolean;
  getroffen: number[];
}

export type FeldArt = 'feuer' | 'brocken' | 'anker' | 'wirbel' | 'strudel' | 'sturm';

/**
 * Eine Eiswand: steht wie ein Bau im Weg, hat Leben und lässt sich kaputt schlagen. Eine Strecke um die Mitte,
 * halbe Länge `halb`, Ausrichtung `rich` (Winkel der Längsachse). Kennungen 40–59.
 */
export interface Mauer extends Einheit {
  halb: number;
  uhr: number;
  dauer: number;
}

/**
 * Ein Wachposten: steht, wo er gestellt wurde, und sieht für sein Team — bis ein Gegner ihn kaputt schlägt.
 * Kennungen 60–79.
 */
export interface Posten extends Einheit {
  /** Kennung des Pinguins, der ihn gestellt hat. */
  von: number;
}

export interface Feld {
  id: number;
  art: FeldArt;
  team: 0 | 1;
  quelle: number;
  x: number;
  z: number;
  r: number;
  rich: number;
  uhr: number;
  dauer: number;
  schaden: number;
  wert: number;
}

/** Ereignisse für Bühne, Ton und Funk — nur Zahlen, damit sie durch den Funk passen. */
export const E = {
  treffer: 1,
  vasallTod: 2,
  heldTod: 3,
  turmFall: 4,
  stufe: 5,
  wurf: 6,
  drache: 7,
  monsterTod: 8,
  nexusFall: 9,
  schuss: 10,
  versetzt: 11,
  stoss: 12,
  brocken: 13,
  aufgestanden: 14,
  zap: 15,
  blitz: 16,
  mauerFall: 17,
  /** Spiegeleis hat eine Fähigkeit abprallen lassen (a = Sitz). */
  geblockt: 18,
  /** Ein Ring am Boden für Fähigkeiten ohne eigenes Bild (a = Radius, b = Farbnummer in `RINGFARBEN`). */
  ring: 19,
  /** Im Laden gekauft (a = Sitz, b = Nummer des Gegenstands; −1 = Wachposten, −2 = etwas verkauft). */
  kauf: 20,
  /** Stampfer: Die Erde bebt, alle Gegner im Umkreis fliegen hoch (a = Radius, b = Sitz des Stampfenden). */
  beben: 21,
  /** Ein Stoß geradeaus (a = Winkel, b = Länge in Dezimetern × 10 + Art: 0 = Kopfnuss, 1 = Bambushieb). */
  stich: 22,
  /** Halsschwung: ein Bogen nach vorn (a = Winkel, b = Reichweite). */
  schwung: 23,
  /** Flammensprung: gelandet (a = Sitz, b = Radius der Landung). Wie bei `versetzt` gilt für den Springer dieser Ort. */
  sprung: 24,
  /** Engel des Lebens: hingefallen (b = 0) oder wieder aufgestanden (b = 1); a = Sitz. */
  engel: 25,
  /** Draft: eine Fähigkeit gewählt (a = Sitz, b = Nummer der Fähigkeit). */
  wahl: 26,
  /** Felshaken: Der Werfer wird an den Fels gezogen (x, z = Ankunft, a = Sitz). Wie bei `versetzt` gilt dieser Ort. */
  zug: 27,
  /** Wirbelsturm: Er schleudert hoch (a = Radius, b = Sitz des Werfers). */
  sturm: 28,
  /** Entzünden: Ein Gegner fängt Feuer (x, z = Ziel, a = Sitz des Werfers). */
  zuenden: 29,
  /** Ein Meisterstück ausgelöst (a = Sitz, b = Nummer in `AKTIV_REIHE`). Beim Sternensprung gilt für ihn dieser Ort. */
  nutze: 30,
  /** Seelenstrahl oder Seelenernte packt zu (x, z = Ziel, a = Sitz des Werfers, b = 1 bei der Ernte). */
  saug: 31,
  /** Fluch (x, z = Ziel, a = Sitz des Werfers). */
  fluch: 32,
  /** Schattenschritt: Er verschwindet (a = Sitz). */
  schatten: 33,
  /** Wirkzeit: Ein Pinguin holt aus (a = Sitz, b = Nummer der Fähigkeit). Die Ansage selbst liest die Bühne am Pinguin ab (`wirkPlatz`). */
  wirkt: 34,
  /** Wirkzeit: Der Wurf ist abgebrochen (betäubt, stumm) oder verpufft (Ziel weg); a = Sitz, b = Nummer der Fähigkeit. */
  abbruch: 35,
  /** Startwahl: Ein Pinguin hat seinen Auto-Angriff (a = Sitz, b = Nummer des Elements in `ELEMENT_REIHE`). */
  autoWahl: 36,
  /**
   * Die besondere Wirkung eines Auto-Angriffs (a = Kennung des Pinguins, b = Nummer des Elements): Eis unterkühlt
   * (x, z = Ziel), Blitz springt über (x, z = Ziel, von dort fliegt der Funke), Dunkel heilt (x, z = der Pinguin).
   * Nur fürs Auge. Bei `schuss` steht seit demselben Tag in b das Element des Auto-Angriffs plus eins (0 = keiner).
   */
  auto: 37,
} as const;

/** Die auslösbaren Wirkungen der Meisterstücke in fester Reihenfolge — so reisen sie in `E.nutze` durch den Funk. */
export const AKTIV_REIHE: readonly Aktiv[] = ['engel', 'heilung', 'unsichtbar', 'beben', 'frost', 'fels', 'sprung', 'brut'];

export interface Ereignis {
  nr: number;
  art: number;
  x: number;
  z: number;
  a: number;
  b: number;
}

export interface Ausgang {
  sieger: number;
  grund: 'nexus' | 'kills';
}

export interface Welt {
  zeit: number;
  /** Die Saat der Partie, unverändert — aus ihr rechnen sich die Draft-Angebote (auf jedem Gerät dieselben). */
  saat: number;
  zufall: number;
  /** Zwei Pinguine (1 gegen 1) oder vier (2 gegen 2). Team = Sitz % 2: Sitze 0 und 2 gegen 1 und 3. */
  helden: Held[];
  vasallen: Vasall[];
  tuerme: Turm[];
  nexus: [Einheit, Einheit];
  monster: Monster[];
  geschosse: Geschoss[];
  felder: Feld[];
  mauern: Mauer[];
  mauerNr: number;
  posten: Posten[];
  postenNr: number;
  /** Je Team die Kennungen der Gegner, die es gerade sieht (kern/blick.ts); `sichtUhr` zählt bis zum nächsten Rechnen. */
  gesehen: [Set<number>, Set<number>];
  sichtUhr: number;
  ereignisse: Ereignis[];
  ereignisNr: number;
  naechsteId: number;
  naechsteWelle: number;
  welle: number;
  killZiel: number;
  ausgang: Ausgang | null;
  /**
   * Startwahl: so viele Sekunden bleiben noch, den Auto-Angriff zu wählen (`START_WAHL`); 0 = das Spiel läuft.
   * Solange die Wahl läuft, steht die Welt: keine Zeit, keine Wellen, keine Bewegung.
   */
  startUhr: number;
}

// ---------------------------------------------------------------------------
// Aufbau
// ---------------------------------------------------------------------------

function grund(id: number, team: 0 | 1 | 2, x: number, z: number, r: number, hp: number): Einheit {
  return { id, team, x, z, r, rich: team === 1 ? Math.PI : 0, hp, maxHp: hp, tot: false, angriffUhr: 0, ziel: -1, ...leereZustaende() };
}

/** Alle Zustände und Uhren einer Einheit auf null — auch für die Einheiten, die der Funk beim Gast anlegt. */
export function leereZustaende(): Pick<Einheit, 'betaeubt' | 'langsam' | 'schlag' | 'treffer' | 'geladen' | 'gefroren' | 'brennt' | 'stumm' | 'schwach' | 'wurzel' | 'wund' | 'kalt' | 'kaltUhr' | 'brand' | 'brandUhr' | 'brandQuelle'> {
  return { betaeubt: 0, langsam: 0, schlag: 0, treffer: 0, geladen: 0, gefroren: 0, brennt: 0, stumm: 0, schwach: 0, wurzel: 0, wund: 0, kalt: 0, kaltUhr: 0, brand: 0, brandUhr: 0, brandQuelle: -1 };
}

/**
 * Farben für `E.ring` — und damit die Nummern der Ringe: 0 Flossenhieb, 1 Maulsperre, 2 Spiegeleis, 3 Rutscher
 * kracht ein, 4 Wachposten, 5 Galopp, 6 Bambussnack, 7 Riesenpanda, 8 Wurzelgriff, 9 Steinhaut, 10 Frosthand friert
 * ein, 11 Engel des Lebens.
 */
export const RINGFARBEN = ['#c9a27a', '#d59bff', '#e8f7ff', '#7fe3ff', '#ffe27a', '#ffd98a', '#6fbf73', '#ffe27a', '#8fbf5a', '#d8b98a', '#bfe9ff', '#fff1b8'] as const;

export interface Spielerangabe {
  name: string;
  figur: string;
  bot: boolean;
  fern?: boolean;
  /** Der Auto-Angriff steht schon fest (Proben, Schaukasten, Messungen). Haben ihn alle, entfällt die Startwahl. */
  auto?: Element;
}

/**
 * Wo ein Pinguin aufsteht: am Brunnen, aber ein Stück neben der Mittelachse. Genau dahinter stünde er in einer
 * Linie mit dem eigenen Nexus und liefe beim ersten Schritt nach vorn frontal dagegen.
 */
export function startOrt(sitz: number): { x: number; z: number } {
  const team = teamVonSitz(sitz);
  const b = BRUNNEN[team];
  // Der zweite Pinguin eines Teams steht auf der anderen Seite der Mittelachse.
  const seite = (team === 0 ? -1 : 1) * (sitz < 2 ? 1 : -1);
  return { x: b.x + seite * 3.5, z: b.z + (team === 0 ? 2 : -2) };
}

export const teamVonSitz = (sitz: number): Team => (sitz % 2) as Team;
/** Kennung eines Pinguins: 1 und 2 für die ersten beiden Sitze, 5 und 6 für die Sitze 2 und 3 (3 und 4 sind die Nexus). */
export const heldId = (sitz: number): number => (sitz < 2 ? 1 + sitz : 3 + sitz);
/** Kills eines Teams. */
export const teamKills = (w: Pick<Welt, 'helden'>, team: number): number => w.helden.reduce((s, h) => s + (h.team === team ? h.kills : 0), 0);

function neuerHeld(sitz: number, s: Spielerangabe): Held {
  const ort = startOrt(sitz);
  return {
    ...grund(heldId(sitz), teamVonSitz(sitz), ort.x, ort.z, PINGUIN.radius, PINGUIN.hp),
    sitz,
    name: s.name,
    figur: s.figur,
    bot: s.bot,
    fern: !!s.fern,
    // Stufe 0: noch keine Fähigkeit und kein Punkt — nur der Auto-Angriff. Der erste Punkt kommt mit Stufe 1.
    stufe: 0,
    xp: 0,
    punkte: 0,
    kit: Array.from({ length: PLAETZE }, () => ''),
    auto: s.auto ?? null,
    autoTreffer: 0,
    rang: Array.from({ length: PLAETZE }, () => 0),
    abkling: Array.from({ length: PLAETZE }, () => 0),
    wirkPlatz: -1,
    wirkUhr: 0,
    wirkX: 0,
    wirkZ: 0,
    wirkZiel: -1,
    kills: 0,
    tode: 0,
    wiederUhr: 0,
    schild: 0,
    schildUhr: 0,
    kaiserUhr: 0,
    yetiUhr: 0,
    eile: 0,
    tritt: 0,
    muenzen: LOHN.start,
    tasche: Array.from({ length: TASCHE }, () => -1),
    posten: 0,
    bann: 0,
    bannHeil: 0,
    drache: 0,
    vasallen: 0,
    lager: 0,
    drachen: 0,
    verdient: 0,
    engelUhr: 0,
    engelAbkling: 0,
    engelQuelle: -1,
    frostUhr: 0,
    unsichtbar: 0,
    saugZiel: -1,
    saugUhr: 0,
    saugDps: 0,
    saugErnte: false,
    steinform: 0,
    aktivAbkling: Array.from({ length: TASCHE }, () => 0),
    urinstinktUhr: 0,
    schlagNr: 0,
    eingabe: { bx: 0, bz: 0, angriff: false, zielId: -1 },
    rutschUhr: 0,
    rutschX: 0,
    rutschZ: 0,
    rutschSchaden: 0,
    rutschStun: 0,
    rutschGetroffen: [],
    ankerX: 0,
    ankerZ: 0,
    ankerUhr: 0,
    turmZorn: 0,
    gejagt: 0,
    gejagtVon: -1,
    ruhe: 99,
    bewegt: false,
  };
}

export function erzeugeWelt(saat: number, spieler: readonly Spielerangabe[], killZiel = KILL_ZIEL): Welt {
  return {
    zeit: 0,
    saat: saat >>> 0,
    zufall: (saat >>> 0) || 1,
    helden: spieler.map((s, sitz) => neuerHeld(sitz, s)),
    vasallen: [],
    tuerme: TUERME.map((t, i) => ({ ...grund(10 + i, t.team, t.x, t.z, TURM.radius, TURM.hp[t.stufe]!), lane: t.lane, stufe: t.stufe, folge: 0 })),
    nexus: [grund(3, 0, NEXUS[0].x, NEXUS[0].z, NEXUS_RADIUS, NEXUS_HP), grund(4, 1, NEXUS[1].x, NEXUS[1].z, NEXUS_RADIUS, NEXUS_HP)],
    monster: LAGER.map((l, i) => {
      const m = MONSTER[l.typ];
      const e = grund(20 + i, 2, l.x, l.z, m.radius, m.hp);
      // Der Drache schläft bis DRACHE_AB; die Lager stehen von Anfang an.
      return { ...e, lager: i, typ: l.typ, heimX: l.x, heimZ: l.z, wiederUhr: l.typ === 'drache' ? DRACHE_AB : 0, tot: l.typ === 'drache' };
    }),
    geschosse: [],
    felder: [],
    mauern: [],
    mauerNr: 0,
    posten: [],
    postenNr: 0,
    gesehen: [new Set(), new Set()],
    sichtUhr: 0,
    ereignisse: [],
    ereignisNr: 0,
    naechsteId: 100,
    naechsteWelle: WELLE_AB,
    welle: 0,
    killZiel,
    ausgang: null,
    startUhr: spieler.every((s) => s.auto) ? 0 : START_WAHL,
  };
}

/** Zufallszahl in [0, 1) aus der Welt (mulberry32). */
export function zufall(w: Welt): number {
  w.zufall = (w.zufall + 0x6d2b79f5) >>> 0;
  let t = w.zufall;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function melde(w: Welt, art: number, x: number, z: number, a = 0, b = 0): void {
  w.ereignisNr += 1;
  w.ereignisse.push({ nr: w.ereignisNr, art, x, z, a, b });
  // Ein Ring: Bühne und Funk merken sich, bis wohin sie gelesen haben.
  if (w.ereignisse.length > 96) w.ereignisse.splice(0, w.ereignisse.length - 96);
}
export { melde as meldeEreignis };

// ---------------------------------------------------------------------------
// Nachschlagen
// ---------------------------------------------------------------------------

export function einheit(w: Welt, id: number): Einheit | null {
  if (id < 0) return null;
  if (id === 1 || id === 2) return w.helden[id - 1]!;
  if (id === 5 || id === 6) return w.helden[id - 3] ?? null;
  if (id === 3 || id === 4) return w.nexus[id - 3]!;
  if (id >= 10 && id < 18) return w.tuerme[id - 10] ?? null;
  if (id >= 20 && id < 20 + w.monster.length) return w.monster[id - 20] ?? null;
  if (id >= 40 && id < 60) return w.mauern.find((m) => m.id === id) ?? null;
  if (id >= 60 && id < 80) return w.posten.find((p) => p.id === id) ?? null;
  for (const v of w.vasallen) if (v.id === id) return v;
  return null;
}

export const istHeld = (e: Einheit): e is Held => e.id === 1 || e.id === 2 || e.id === 5 || e.id === 6;
export const istBau = (e: Einheit): boolean => e.id === 3 || e.id === 4 || (e.id >= 10 && e.id < 18);
export const istMonster = (e: Einheit): e is Monster => e.id >= 20 && e.id < 30;
export const istVasall = (e: Einheit): e is Vasall => e.id >= 100;
export const istMauer = (e: Einheit): e is Mauer => e.id >= 40 && e.id < 60;
export const istPosten = (e: Einheit): e is Posten => e.id >= 60 && e.id < 80;

/** Darf dieser Bau schon angegriffen werden? Außen immer, innen nach dem äußeren, der Nexus nach einem inneren Turm. */
export function angreifbar(w: Welt, e: Einheit): boolean {
  if (e.tot) return false;
  if (e.id === 3 || e.id === 4) {
    const team = e.team;
    return w.tuerme.some((t) => t.team === team && t.stufe === 1 && t.tot);
  }
  if (e.id >= 10 && e.id < 18) {
    const t = e as Turm;
    if (t.stufe === 0) return true;
    return w.tuerme.some((a) => a.team === t.team && a.lane === t.lane && a.stufe === 0 && a.tot);
  }
  return true;
}

/** Was Tasche (kern/laden.ts) und Element-Boni (kern/elemente.ts) zusammen bringen. */
export const heldWerte = (h: Elementtraeger): Werte => {
  const dazu = elementWerte(h.kit, h.tasche, h.auto);
  // Der Flossenklatscher bringt seinen Lebensraub mit.
  if (h.auto === 'tier') dazu.lebensraub += AUTO.tier.lebensraub;
  return taschenWerte(h.tasche, dazu);
};

/**
 * Wie viele eines Elements der Pinguin hat (0–6): Fähigkeiten, je ein Meisterstück und der Auto-Angriff — daran
 * hängen die Element-Boni. Gezählt wird an einer Stelle: `zaehleHeld` (kern/elemente.ts).
 */
export const anzahl = (h: Elementtraeger, e: Element): number => zaehleHeld(h)[e];

/** Stufe 0 und Stufe 1 haben dieselben Grundwerte: Der Aufstieg auf 1 bringt die erste Fähigkeit, nicht mehr Leben. */
const stufenUeberEins = (h: Pick<Held, 'stufe'>): number => Math.max(0, h.stufe - 1);

/** Drachenfeuer: der Faktor auf Schaden und Leben. */
const drachenfeuer = (h: Pick<Held, 'drache'>): number => 1 + BEUTE.drache.anteil * h.drache;

/** Schaden eines Grundangriffs: der Auto-Angriff (kern/autoangriff.ts), die Stufe, die Tasche und alles, was gerade stärkt. */
export function heldSchaden(h: Held): number {
  const a = autoVon(h);
  let s = (a?.schaden ?? PINGUIN.schaden) + (a?.schadenJeStufe ?? PINGUIN.schadenJeStufe) * stufenUeberEins(h) + heldWerte(h).angriff;
  s *= drachenfeuer(h);
  if (h.yetiUhr > 0) s *= BEUTE.yeti.faktor;
  if (h.kaiserUhr > 0) s *= 1.35;
  return s;
}

export function heldMaxHp(h: Held): number {
  const tier = 1 + BONUS.tier.leben[anzahl(h, 'tier')]! / 100;
  return Math.round((PINGUIN.hp + PINGUIN.hpJeStufe * stufenUeberEins(h) + heldWerte(h).leben) * drachenfeuer(h) * tier);
}

/** Lauftempo mit Schuhen, Blitz-Bonus und Galopp, ohne Verlangsamung. */
export const heldTempo = (h: Held): number => PINGUIN.tempo * (1 + heldWerte(h).tempo / 100) * (h.eile > 0 ? EILE_FAKTOR : 1);
/** Sekunden zwischen zwei Grundangriffen. Der Blutrausch des Wildherz kommt unter 40 % Leben dazu (über die Grenze hinaus). */
export const heldTakt = (h: Held): number => {
  const rausch = hatPassiv(h.tasche, 'blutrausch') && h.hp < h.maxHp * PASSIV.blutrausch.schwelle ? PASSIV.blutrausch.angriffstempo : 0;
  return ((autoVon(h)?.takt ?? PINGUIN.takt) / (1 + (heldWerte(h).angriffstempo + rausch) / 100)) * (h.kaiserUhr > 0 ? 0.7 : 1);
};
export const heldRuestung = (h: Held): number => PINGUIN.ruestung + heldWerte(h).ruestung;
export const heldMagieresistenz = (h: Held): number => PINGUIN.magieresistenz + heldWerte(h).magieresistenz;
/** Um so viel verstärken Zauberstärke und Feuer-Bonus die Fähigkeiten: je Punkt Zauberstärke 1 %, dazu 10/20/30 % Feuer. */
export const zauberFaktor = (h: Held): number => (1 + heldWerte(h).zauberstaerke / 100) * (1 + BONUS.feuer.schaden[anzahl(h, 'feuer')]! / 100);
/** Fähigkeitstempo: Auf diesen Anteil schrumpfen die Abklingzeiten. */
export const abklingFaktor = (h: Held): number => 100 / (100 + heldWerte(h).faehigkeitstempo);
/** Die Abklingzeit eines Platzes nach dem Wirken — der Sternenmantel kürzt die der Ult. */
export const abklingFuer = (h: Held, platz: number, sekunden: number): number => sekunden * abklingFaktor(h) * (platz === PLATZ_ULT && hatPassiv(h.tasche, 'ultTempo') ? PASSIV.ultTempo.faktor : 1);

/** Wie stark ein Gegner unterkühlt, wenn ihn eine Fähigkeit dieses Pinguins trifft: Eis-Bonus oder Frostzepter, der stärkere. */
const kaltVon = (h: Held): number => Math.max(BONUS.eis.kalt[anzahl(h, 'eis')]!, hatPassiv(h.tasche, 'eiseshauch') ? PASSIV.eiseshauch.kalt : 0);

/** Die Zustände, die gerade auf einer Einheit liegen — in der Reihenfolge der Anzeige. */
export function zustaende(e: Einheit): Zustand[] {
  return ZUSTAND_REIHE.filter((z) => zustandUhr(e, z) > 0);
}

/** Wie lange ein Zustand noch wirkt (0 = gar nicht) — die meisten stehen unter ihrem Namen an der Einheit. */
export function zustandUhr(e: Einheit, z: Zustand): number {
  switch (z) {
    case 'bann':
      return istHeld(e) ? e.bann : 0;
    case 'schutzengel':
      return istHeld(e) ? e.engelUhr : 0;
    case 'frosthand':
      return istHeld(e) ? e.frostUhr : 0;
    case 'unsichtbar':
      return istHeld(e) ? e.unsichtbar : 0;
    case 'steinform':
      return istHeld(e) ? e.steinform : 0;
    case 'unterkuehlt':
      return e.kaltUhr;
    default:
      return e[z];
  }
}

/** Hat der Laden für diesen Pinguin offen? Am eigenen Stützpunkt, und solange er liegt. */
export function ladenOffen(h: Held): boolean {
  const b = BRUNNEN[h.team as Team];
  return h.tot || abstand(h.x, h.z, b.x, b.z) <= LADEN_RADIUS;
}

/** Einen Wachposten kaufen (in die Tasche). Gibt zurück, ob es ging. */
export function kaufePosten(w: Welt, h: Held): boolean {
  if (w.ausgang || !ladenOffen(h) || h.posten >= POSTEN.tasche || h.muenzen < POSTEN.preis) return false;
  h.muenzen -= POSTEN.preis;
  h.posten += 1;
  melde(w, E.kauf, h.x, h.z, h.sitz, -1);
  return true;
}

/** Einen Wachposten stellen: am Punkt, höchstens `POSTEN.weite` vom Pinguin. Der älteste eigene weicht, wenn es zu viele werden. */
export function stellePosten(w: Welt, h: Held, x: number, z: number): boolean {
  if (w.ausgang || h.tot || h.posten <= 0 || h.betaeubt > 0) return false;
  let dx = x - h.x;
  let dz = z - h.z;
  const d = Math.hypot(dx, dz);
  if (d > POSTEN.weite) {
    dx = (dx / d) * POSTEN.weite;
    dz = (dz / d) * POSTEN.weite;
  }
  const eigene = w.posten.filter((p) => p.von === h.id);
  if (eigene.length >= POSTEN.gestellt) w.posten = w.posten.filter((p) => p !== eigene[0]);
  const id = 60 + (w.postenNr % 20);
  w.postenNr += 1;
  w.posten = w.posten.filter((p) => p.id !== id);
  const p: Posten = { ...grund(id, h.team, h.x + dx, h.z + dz, 0.6, POSTEN.hp), von: h.id };
  // Nicht in einen Felsen: an den Rand schieben.
  loese(w, p, true);
  w.posten.push(p);
  h.posten -= 1;
  melde(w, E.ring, p.x, p.z, 3, 4);
  rechneSicht(w);
  return true;
}

/** Nach Kauf oder Verkauf: Das Leben wächst oder schrumpft mit dem Höchstwert, fällt dabei aber nie auf null. */
function lebenNachTasche(h: Held): void {
  const neu = heldMaxHp(h);
  if (!h.tot) h.hp = Math.max(1, Math.min(neu, h.hp + (neu - h.maxHp)));
  h.maxHp = neu;
}

/**
 * Einen Gegenstand kaufen (Nummer in `GEGENSTAENDE`). Bauteile, die schon in der Tasche liegen, werden verbaut
 * und vom Preis abgezogen. Gibt zurück, ob es ging.
 */
export function kaufe(w: Welt, h: Held, nr: number): boolean {
  if (w.ausgang || !ladenOffen(h)) return false;
  const plan = kaufPlan(h.tasche, nr);
  if (!plan || !plan.platz || h.muenzen < plan.preis) return false;
  h.muenzen -= plan.preis;
  for (const platz of plan.verbraucht) h.tasche[platz] = -1;
  h.tasche[h.tasche.indexOf(-1)] = nr;
  lebenNachTasche(h);
  melde(w, E.kauf, h.x, h.z, h.sitz, nr);
  return true;
}

/** Den Gegenstand auf einem Taschenplatz verkaufen: 60 % des Preises zurück. Geht wie Kaufen nur am Stützpunkt. */
export function verkaufe(w: Welt, h: Held, platz: number): boolean {
  const g = GEGENSTAENDE[h.tasche[platz] ?? -1];
  if (w.ausgang || !g || !ladenOffen(h)) return false;
  h.muenzen += Math.floor(g.preis * VERKAUF_ANTEIL);
  h.tasche[platz] = -1;
  lebenNachTasche(h);
  melde(w, E.kauf, h.x, h.z, h.sitz, -2);
  return true;
}

/**
 * Ein Meisterstück auslösen (Tom, 14.12.2026): `nr` ist der Platz 1 bis 4 als 0 bis 3 — die Meisterstücke der
 * Tasche in ihrer Reihenfolge. Der Engel geht nur in den 3 s nach dem tödlichen Treffer, alles andere nur, wer steht.
 */
export function nutze(w: Welt, h: Held, nr: number): boolean {
  const platz = meisterPlaetze(h.tasche)[nr];
  if (w.ausgang || platz === undefined) return false;
  const a = GEGENSTAENDE[h.tasche[platz]!]?.aktiv;
  if (!a) return false;
  if (a.art === 'engel') {
    if (h.tot || h.engelUhr <= 0 || h.engelAbkling > 0) return false;
    h.engelUhr = 0;
    h.engelAbkling = a.abkling;
    h.hp = Math.max(h.hp, h.maxHp * PASSIV.zweitesLeben.leben);
    melde(w, E.engel, h.x, h.z, h.sitz, 1);
    melde(w, E.nutze, h.x, h.z, h.sitz, AKTIV_REIHE.indexOf('engel'));
    return true;
  }
  if (h.tot || h.engelUhr > 0 || h.betaeubt > 0 || (h.aktivAbkling[platz] ?? 0) > 0) return false;
  switch (a.art) {
    case 'heilung':
      h.hp = Math.min(h.maxHp, h.hp + (h.maxHp - h.hp) * AKTIV.heilung.anteil);
      h.eile = Math.max(h.eile, AKTIV.heilung.eile);
      break;
    case 'unsichtbar':
      h.unsichtbar = AKTIV.unsichtbar.dauer;
      h.saugUhr = 0;
      break;
    case 'beben': {
      const schaden = heldSchaden(h) * AKTIV.beben.faktor;
      for (const e of [...gegner(w, h.team, true)]) {
        const d = abstand(h.x, h.z, e.x, e.z);
        if (d > AKTIV.beben.radius + e.r) continue;
        schade(w, e, schaden, h.id, 'angriff');
        if (e.tot) continue;
        betaeube(w, e, AKTIV.beben.stun);
        if (!istMonster(e) && d > 0.1) stosse(w, e, ((e.x - h.x) / d) * 2.5, ((e.z - h.z) / d) * 2.5);
      }
      break;
    }
    case 'frost':
      for (const e of [...gegner(w, h.team, true)]) {
        if (abstand(h.x, h.z, e.x, e.z) > AKTIV.frost.radius + e.r || !trifft(w, e)) continue;
        betaeube(w, e, AKTIV.frost.dauer);
        e.gefroren = Math.max(e.gefroren, AKTIV.frost.dauer + 2);
      }
      break;
    case 'fels':
      h.steinform = AKTIV.fels.dauer;
      break;
    case 'brut':
      // Krabbennest: zwei Holzkrabben links und rechts vor dem Pinguin, so stark wie die der Wurzelbrut auf Rang 3.
      for (let n = 0; n < ANZAHL.krabbennest; n += 1) {
        const wi = h.rich + (n === 0 ? -0.9 : 0.9);
        rufeBegleiter(w, h, 'krabbe', h.x + Math.sin(wi) * 1.5, h.z + Math.cos(wi) * 1.5, 3, n);
      }
      break;
    case 'sprung': {
      if (h.wurzel > 0) return false;
      const ort = sprungOrt(w, h, AKTIV.sprung.weite, { x: h.x + Math.sin(h.rich) * AKTIV.sprung.weite, z: h.z + Math.cos(h.rich) * AKTIV.sprung.weite });
      h.x = ort.x;
      h.z = ort.z;
      h.rutschUhr = 0;
      break;
    }
  }
  h.unsichtbar = a.art === 'unsichtbar' ? h.unsichtbar : 0;
  h.aktivAbkling[platz] = a.abkling;
  melde(w, E.nutze, h.x, h.z, h.sitz, AKTIV_REIHE.indexOf(a.art));
  rechneSicht(w);
  return true;
}

/** Reichweite des Grundangriffs — für alle gleich, seit es keine Champions mehr gibt. */
/** Wie weit der Grundangriff reicht: je nach Auto-Angriff — der Flossenklatscher nur im Nahkampf. */
export const heldReichweite = (h?: { readonly auto: Element | null }): number => (h ? autoVon(h)?.reichweite : undefined) ?? PINGUIN.reichweite;
export const xpBis = (stufe: number): number => XP_BIS[stufe] ?? 0;

/**
 * Startwahl: den Auto-Angriff festlegen. Geht nur, solange die Wahl läuft (`startUhr`) und der Pinguin noch keinen
 * hat. Gibt zurück, ob es ging.
 */
export function waehleAuto(w: Welt, h: Held, e: Element): boolean {
  if (w.ausgang || w.startUhr <= 0 || h.auto !== null || !ELEMENT_REIHE.includes(e)) return false;
  setzeAuto(w, h, e);
  return true;
}

function setzeAuto(w: Welt, h: Held, e: Element): void {
  h.auto = e;
  h.maxHp = heldMaxHp(h);
  h.hp = h.maxHp;
  melde(w, E.autoWahl, h.x, h.z, h.sitz, autoNr(e));
}

/**
 * Die Startwahl läuft: Die Welt steht. Haben alle gewählt, geht es sofort los; nach `START_WAHL` Sekunden
 * bekommt jeder, der noch fehlt, einen Auto-Angriff zugelost — niemand kann das Spiel aufhalten. Gibt zurück, ob
 * noch gewartet wird.
 */
function startSchritt(w: Welt, dt: number): boolean {
  if (w.startUhr <= 0) return false;
  if (w.helden.every((h) => h.auto !== null)) {
    w.startUhr = 0;
    return false;
  }
  w.startUhr -= dt;
  if (w.startUhr > 0) return true;
  for (const h of w.helden) if (h.auto === null) setzeAuto(w, h, ELEMENT_REIHE[Math.floor(zufall(w) * ELEMENT_REIHE.length)]!);
  w.startUhr = 0;
  return false;
}

/** Alle lebenden Einheiten, die `team` angreifen darf — ohne Bauten. */
function* gegner(w: Welt, team: 0 | 1 | 2, mitMonstern: boolean): Generator<Einheit> {
  for (const h of w.helden) if (h.team !== team && !h.tot) yield h;
  for (const v of w.vasallen) if (v.team !== team && !v.tot) yield v;
  if (mitMonstern) for (const m of w.monster) if (!m.tot) yield m;
}

/** Alle lebenden Gegner, die das Team sieht, samt angreifbarer Bauten — für die Zielhilfe und den Angriffsknopf. */
export function ziele(w: Welt, team: Team, mitBauten: boolean): Einheit[] {
  const r = [...gegner(w, team, true)].filter((e) => sieht(w, team, e));
  if (mitBauten) {
    for (const p of w.posten) if (p.team !== team && !p.tot && sieht(w, team, p)) r.push(p);
    for (const t of w.tuerme) if (t.team !== team && angreifbar(w, t)) r.push(t);
    const n = w.nexus[1 - team]!;
    if (angreifbar(w, n)) r.push(n);
    for (const m of w.mauern) if (m.team !== team && !m.tot) r.push(m);
  }
  return r;
}

// ---------------------------------------------------------------------------
// Schaden, Tod, Erfahrung
// ---------------------------------------------------------------------------

/** Münzen gutschreiben — dem Bot etwas weniger (`BOT_ERTRAG`). Was nicht Sold je Sekunde ist, zählt als verdient. */
function lohne(h: Held, menge: number, sold = false): void {
  const m = menge * (h.bot ? BOT_ERTRAG : 1);
  h.muenzen += m;
  if (!sold) h.verdient += m;
}

function gibXp(w: Welt, h: Held, roh: number): void {
  if (h.stufe >= STUFE_MAX) return;
  const menge = roh * (h.bot ? BOT_ERTRAG : 1);
  h.xp += menge;
  while (h.stufe < STUFE_MAX && h.xp >= xpBis(h.stufe)) {
    h.xp -= xpBis(h.stufe);
    h.stufe += 1;
    h.punkte += 1;
    const neu = heldMaxHp(h);
    h.hp += neu - h.maxHp;
    h.maxHp = neu;
    melde(w, E.stufe, h.x, h.z, h.sitz, h.stufe);
  }
  if (h.stufe >= STUFE_MAX) h.xp = 0;
}

function pruefeEnde(w: Welt): void {
  if (w.ausgang) return;
  // Der Sieger ist ein Team (0 oder 1) — im 1 gegen 1 zugleich der Sitz.
  for (const team of [0, 1]) if (teamKills(w, team) >= w.killZiel) w.ausgang = { sieger: team, grund: 'kills' };
  for (const n of w.nexus) if (n.tot) w.ausgang = { sieger: 1 - n.team, grund: 'nexus' };
}

/** Das Team, für das eine Quelle kämpft (Pinguin, Vasall, Turm); 2 = neutral oder unbekannt. */
function teamVon(w: Welt, quelle: number): 0 | 1 | 2 {
  return einheit(w, quelle)?.team ?? 2;
}

function stirb(w: Welt, e: Einheit, quelle0: number): void {
  // Was ein Begleiter erschlägt, hat sein Pinguin erschlagen.
  const quelle = urheber(w, quelle0);
  e.tot = true;
  e.hp = 0;
  e.brand = 0;
  e.brandUhr = 0;
  e.kalt = 0;
  e.kaltUhr = 0;
  const team = teamVon(w, quelle);
  if (istMauer(e)) {
    melde(w, E.mauerFall, e.x, e.z, e.team);
    return;
  }
  if (istPosten(e)) {
    w.posten = w.posten.filter((p) => p !== e);
    melde(w, E.mauerFall, e.x, e.z, e.team);
    const q = einheit(w, quelle);
    if (q && istHeld(q)) lohne(q, POSTEN.lohn);
    return;
  }
  if (istVasall(e)) {
    melde(w, E.vasallTod, e.x, e.z, e.team, quelle);
    if (istBegleiterTyp(e.typ)) {
      // Ein Begleiter gibt nur dem etwas, der ihn erschlägt — und wenig.
      const q = einheit(w, quelle);
      if (q && istHeld(q) && q.team !== e.team) {
        gibXp(w, q, BEGLEITER[e.typ].xp);
        lohne(q, BEGLEITER[e.typ].lohn);
      }
      return;
    }
    const nahe = w.helden.filter((h) => h.team !== e.team && !h.tot && abstand(h.x, h.z, e.x, e.z) <= XP_UMKREIS);
    // Stehen zwei dabei, teilen sie: jeder 65 % — zusammen mehr als allein, aber nicht das Doppelte.
    const teil = nahe.length > 1 ? 0.65 : 1;
    for (const gegner of nahe) {
      // Der letzte Schlag lohnt sich, wie beim Vorbild: 40 % obendrauf.
      gibXp(w, gegner, VASALL[e.typ].xp * teil * (quelle === gegner.id ? 1.4 : 1));
      // Münzen ebenso: Dabeistehen bringt gut die Hälfte, der letzte Schlag alles.
      lohne(gegner, LOHN[e.typ as Wellentyp] * teil * (quelle === gegner.id ? 1 : 0.6));
      if (quelle === gegner.id) gegner.vasallen += 1;
    }
    return;
  }
  if (istMonster(e)) {
    const m = MONSTER[e.typ];
    e.wiederUhr = m.wieder;
    melde(w, E.monsterTod, e.x, e.z, e.lager, team);
    if (team === 2) return;
    // Lohn und Stärkung bekommt, wer den letzten Schlag tat (sonst der Erste des Teams); das Drachenfeuer das ganze Team.
    const q = einheit(w, quelle);
    const h = q && istHeld(q) ? q : w.helden.find((x) => x.team === team);
    if (!h) return;
    gibXp(w, h, m.xp);
    lohne(h, LOHN[e.typ]);
    if (e.typ === 'drache') h.drachen += 1;
    else if (w.monster.every((x) => x.lager !== e.lager || x.tot)) h.lager += 1;
    if (e.typ === 'robbe') h.hp = Math.min(h.maxHp, h.hp + h.maxHp * BEUTE.robbe.heilung);
    if (e.typ === 'yeti') h.yetiUhr = BEUTE.yeti.dauer;
    if (e.typ === 'drache') {
      for (const x of w.helden) {
        if (x.team !== team || x.drache >= BEUTE.drache.hoechstens) continue;
        x.drache += 1;
        const neu = heldMaxHp(x);
        if (!x.tot) x.hp += neu - x.maxHp;
        x.maxHp = neu;
      }
    }
    return;
  }
  if (istHeld(e)) {
    // Ein Kill ist es nur, wenn ein gegnerischer Pinguin beteiligt war; sonst hat einen der Turm oder der Yeti erwischt.
    const q = einheit(w, quelle);
    const jaeger = q && istHeld(q) && q.team !== e.team ? q : e.gejagt > 0 ? einheit(w, e.gejagtVon) : null;
    const gegner = jaeger && istHeld(jaeger) ? jaeger : null;
    const kill = gegner !== null;
    e.tode += 1;
    // Je später die Runde, desto länger liegt man: Ein Kill öffnet dann ein Fenster zum Durchbruch.
    e.wiederUhr = Math.min(28, 5 + 1.2 * e.stufe + w.zeit / 60);
    e.betaeubt = 0;
    e.langsam = 0;
    e.schild = 0;
    e.schildUhr = 0;
    e.kaiserUhr = 0;
    e.eile = 0;
    e.tritt = 0;
    e.rutschUhr = 0;
    e.geladen = 0;
    e.gefroren = 0;
    e.brennt = 0;
    e.stumm = 0;
    e.schwach = 0;
    e.wurzel = 0;
    e.wund = 0;
    e.bann = 0;
    e.frostUhr = 0;
    e.engelUhr = 0;
    e.unsichtbar = 0;
    e.saugZiel = -1;
    e.saugUhr = 0;
    e.steinform = 0;
    e.ziel = -1;
    // Wer mitten im Wurf stirbt, hat nicht geworfen.
    brichAb(w, e, true);
    // Seelenernte: Stirbt das Ziel am Strahl, ist die Ult des Erntenden zur Hälfte wieder bereit.
    for (const h of w.helden) {
      if (h.saugZiel !== e.id) continue;
      if (h.saugErnte) for (let p = 0; p < PLAETZE; p += 1) if (h.kit[p] === 'seelenernte') h.abkling[p] = h.abkling[p]! / 2;
      h.saugZiel = -1;
      h.saugUhr = 0;
    }
    if (gegner) {
      gegner.kills += 1;
      // Dunkel bei 4: Ein Kill heilt.
      if (anzahl(gegner, 'dunkel') >= BONUS.dunkel.killHeilAb && !gegner.tot) gegner.hp = Math.min(gegner.maxHp, gegner.hp + gegner.maxHp * BONUS.dunkel.killHeil);
      lohne(gegner, LOHN.kill);
      gibXp(w, gegner, 120 + 20 * e.stufe);
      // Wer daneben stand, bekommt die Hälfte.
      for (const mit of w.helden) {
        if (mit === gegner || mit.team !== gegner.team || mit.tot || abstand(mit.x, mit.z, e.x, e.z) > XP_UMKREIS) continue;
        lohne(mit, LOHN.kill / 2);
        gibXp(w, mit, (120 + 20 * e.stufe) / 2);
      }
    }
    melde(w, E.heldTod, e.x, e.z, e.sitz, kill ? 1 : 0);
    pruefeEnde(w);
    return;
  }
  if (e.id >= 10 && e.id < 18) {
    melde(w, E.turmFall, e.x, e.z, e.id, e.team);
    for (const h of w.helden) {
      if (h.team === e.team) continue;
      gibXp(w, h, 60);
      lohne(h, LOHN.turm);
    }
    return;
  }
  if (e.id === 3 || e.id === 4) {
    melde(w, E.nexusFall, e.x, e.z, e.team);
    pruefeEnde(w);
  }
}

/** Schaden zufügen. `quelle` ist die Kennung des Verursachers (−1 = niemand). */
export function schade(w: Welt, e: Einheit, roh: number, quelle: number, art: Schadensart = 'angriff'): void {
  if (e.tot || roh <= 0 || w.ausgang) return;
  if (istBau(e) && !angreifbar(w, e)) return;
  // Wer vom Engel aufgefangen liegt, dem tut niemand etwas: Er hat 3 s, um aufzustehen.
  if (istHeld(e) && e.engelUhr > 0) return;
  let betrag = roh;
  const von = einheit(w, quelle);
  if (von && von.schwach > 0) betrag *= SCHWACH_FAKTOR;
  if (e.wund > 0) betrag *= WUND_FAKTOR;
  if (istHeld(e) && e.steinform > 0) betrag *= AKTIV.fels.durchlass;
  // Seelenhunger (Dunkel ab 3): Fähigkeiten treffen Angeschlagene härter.
  // Bei 6 Dunkel gilt er schon unter der halben Lebensleiste (Unersättlich).
  if (art === 'zauber' && von && istHeld(von)) {
    const dunkel = anzahl(von, 'dunkel');
    if (e.hp < e.maxHp * hungerSchwelle(dunkel)) betrag *= 1 + BONUS.dunkel.hunger[dunkel]! / 100;
  }
  // Urgestein (Erde bei 6): Solange ein Schild hält, kommt weniger durch.
  if (istHeld(e) && e.schild > 0 && anzahl(e, 'erde') >= BONUS.erde.urgesteinAb) betrag *= BONUS.erde.urgestein;
  // Glutfoliant: Fähigkeiten treffen Brennende härter.
  if (art === 'zauber' && e.brennt > 0 && von && istHeld(von) && hatPassiv(von.tasche, 'glut')) betrag *= PASSIV.glut.faktor;
  // Rüstung dämpft Grundangriffe, Magieresistenz Fähigkeiten und Magie (kern/laden.ts, `durchlass`).
  if (istHeld(e)) betrag *= durchlass(art === 'angriff' ? heldRuestung(e) : heldMagieresistenz(e));
  let rest = betrag;
  if (istHeld(e)) {
    if (e.schild > 0) {
      const ab = Math.min(e.schild, rest);
      e.schild -= ab;
      rest -= ab;
    }
    e.ruhe = 0;
    const q = von;
    if (q && istHeld(q)) {
      e.gejagt = 8;
      e.gejagtVon = q.id;
      q.turmZorn = 2.5;
    }
  }
  if (istMonster(e) && quelle >= 0 && e.ziel < 0) e.ziel = quelle;
  e.treffer = 0.18;
  e.hp -= rest;
  melde(w, E.treffer, e.x, e.z, e.id, Math.round(betrag));
  if (e.hp <= 0) {
    if (!istHeld(e) || !engelRettet(w, e, quelle)) stirb(w, e, quelle);
    return;
  }
  if (von && istHeld(von) && art === 'zauber') faehigkeitsFolgen(von, e, betrag);
  if (istHeld(e)) urinstinkt(w, e);
  // Felsenpanzer: Wer den Träger mit Grundangriffen schlägt, bekommt einen Teil zurück — nur Pinguine, Vasallen und Monster.
  if (art === 'angriff' && istHeld(e) && von && !von.tot && !istBau(von) && hatPassiv(e.tasche, 'dornen')) schade(w, von, betrag * PASSIV.dornen.anteil, e.id, 'magie');
}

/**
 * Was ein Fähigkeitstreffer außer dem Schaden noch tut — die Element-Boni des Werfers (kern/elemente.ts) und das
 * Frostzepter: Eis unterkühlt (langsamer), Feuer ab 3 zündet ein Nachbrennen von einem Viertel des Treffers über 5 s.
 */
/** Ein Brand: `dps` Schaden je Sekunde, `dauer` s lang. Ein schwächerer Brand ersetzt keinen stärkeren. */
function zuende(e: Einheit, dps: number, dauer: number, quelle: number): void {
  if (e.brandUhr <= 0 || dps >= e.brand) {
    e.brand = dps;
    e.brandQuelle = quelle;
  }
  e.brandUhr = Math.max(e.brandUhr, dauer);
  e.brennt = Math.max(e.brennt, e.brandUhr);
}

function faehigkeitsFolgen(h: Held, e: Einheit, betrag: number): void {
  if (e.tot || istBau(e) || istMauer(e) || istPosten(e)) return;
  const kalt = kaltVon(h);
  if (kalt > 0) {
    e.kalt = e.kaltUhr > 0 ? Math.max(e.kalt, kalt) : kalt;
    e.kaltUhr = Math.max(e.kaltUhr, BONUS.eis.kaltDauer, PASSIV.eiseshauch.dauer);
  }
  const feuer = anzahl(h, 'feuer');
  // Bei 6 Feuer brennt es stärker nach (Feuersbrunst).
  if (feuer >= BONUS.feuer.nachbrennenAb) zuende(e, (betrag * (feuer >= BONUS.feuer.brunstAb ? BONUS.feuer.brunstAnteil : BONUS.feuer.brandAnteil)) / BONUS.feuer.brandDauer, BONUS.feuer.brandDauer, h.id);
  // Seelenraub (Dunkel ab 2): Fähigkeiten heilen um einen Teil ihres Schadens.
  const raub = BONUS.dunkel.seelenraub[anzahl(h, 'dunkel')]!;
  if (raub > 0 && !h.tot) h.hp = Math.min(h.maxHp, h.hp + (betrag * raub) / 100);
}

/**
 * Urinstinkt (Tier ab 4): Fällt das Leben unter die Schwelle, gibt es einen Schild — dann eine Weile nicht mehr.
 * Bei 6 Tier (Rudelinstinkt) ist er doppelt so oft bereit und heilt dazu.
 */
function urinstinkt(w: Welt, h: Held): void {
  const tier = anzahl(h, 'tier');
  if (h.tot || h.urinstinktUhr > 0 || tier < BONUS.tier.urinstinktAb || h.hp >= h.maxHp * BONUS.tier.schwelle) return;
  const rudel = tier >= BONUS.tier.rudelAb;
  h.urinstinktUhr = rudel ? BONUS.tier.rudelAbkling : BONUS.tier.abkling;
  if (rudel) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * BONUS.tier.rudelHeil);
  h.schild = Math.max(h.schild, h.maxHp * BONUS.tier.schild);
  h.schildUhr = Math.max(h.schildUhr, BONUS.tier.dauer);
  melde(w, E.ring, h.x, h.z, 2.4, 5);
}

/**
 * Engel des Lebens (Tom, 14.12.2026: „dass man das auslösen muss, dass man, nachdem man stirbt, irgendwie ein
 * 3-Sekunden-Window hat"): Statt zu sterben, fällt der Träger hin. Niemand kann ihm in der Zeit etwas tun
 * (`schade`). Löst er den Engel aus (`nutze`), steht er mit 40 % Leben auf; sonst stirbt er, wenn das Fenster
 * verstreicht, und der Engel bleibt geladen. Die lange Abklingzeit beginnt erst beim Aufstehen.
 */
function engelRettet(w: Welt, h: Held, quelle: number): boolean {
  if (h.engelUhr > 0 || h.engelAbkling > 0 || !hatPassiv(h.tasche, 'zweitesLeben')) return false;
  h.hp = 1;
  h.engelUhr = PASSIV.zweitesLeben.dauer;
  h.engelQuelle = quelle;
  h.rutschUhr = 0;
  brichAb(w, h);
  h.saugZiel = -1;
  h.saugUhr = 0;
  h.ziel = -1;
  melde(w, E.engel, h.x, h.z, h.sitz, 0);
  melde(w, E.ring, h.x, h.z, 2.6, 11);
  return true;
}

/** Nachbrennen: tickt viermal je Sekunde als Magie (die selbst nichts mehr zündet). */
function brandSchritt(w: Welt, e: Einheit, dt: number): void {
  if (e.brandUhr <= 0 || e.tot) return;
  const vorher = e.brandUhr;
  e.brandUhr = Math.max(0, e.brandUhr - dt);
  e.brennt = Math.max(e.brennt, e.brandUhr);
  if (Math.floor(vorher * 4) !== Math.floor(e.brandUhr * 4)) schade(w, e, e.brand / 4, e.brandQuelle, 'magie');
  if (e.brandUhr <= 0) e.brand = 0;
}

/**
 * Trifft eine Fähigkeit dieses Ziel? Nein, wenn Spiegeleis sie abprallen lässt — dann ist der Panzer verbraucht,
 * und sein Träger heilt sich. Jede Fähigkeit fragt hier, bevor sie Schaden macht oder einen Zustand setzt.
 */
function trifft(w: Welt, e: Einheit): boolean {
  if (!istHeld(e) || e.bann <= 0) return true;
  e.bann = 0;
  e.hp = Math.min(e.maxHp, e.hp + e.bannHeil);
  melde(w, E.geblockt, e.x, e.z, e.sitz);
  return false;
}

// ---------------------------------------------------------------------------
// Bewegung und Stoßen
// ---------------------------------------------------------------------------

/** Abstand eines Punkts zur Mauer (Strecke um die Feldmitte, halbe Länge `r`). */
export function mauerAbstand(f: { x: number; z: number; rich: number; halb: number }, x: number, z: number): { d: number; nx: number; nz: number } {
  const ax = Math.cos(f.rich);
  const az = Math.sin(f.rich);
  const t = Math.max(-f.halb, Math.min(f.halb, (x - f.x) * ax + (z - f.z) * az));
  const px = f.x + ax * t;
  const pz = f.z + az * t;
  const d = Math.hypot(x - px, z - pz);
  return d > 1e-6 ? { d, nx: (x - px) / d, nz: (z - pz) / d } : { d: 0, nx: -az, nz: ax };
}

/** Schiebt einen Kreis aus Feldrand, Hindernissen, Bauten und Mauern. `hindernisse` nur für Pinguine. */
export function loese(w: Pick<Welt, 'tuerme' | 'nexus' | 'mauern'>, e: { x: number; z: number; r: number }, hindernisse: boolean): void {
  e.x = Math.max(-HALB_X, Math.min(HALB_X, e.x));
  e.z = Math.max(-HALB_Z, Math.min(HALB_Z, e.z));
  const kreis = (cx: number, cz: number, cr: number): void => {
    const d = Math.hypot(e.x - cx, e.z - cz);
    const soll = cr + e.r;
    if (d >= soll) return;
    if (d < 1e-6) {
      e.x += soll;
      return;
    }
    e.x = cx + ((e.x - cx) / d) * soll;
    e.z = cz + ((e.z - cz) / d) * soll;
  };
  if (hindernisse) for (const h of HINDERNISSE) kreis(h.x, h.z, h.r);
  for (const t of w.tuerme) if (!t.tot) kreis(t.x, t.z, t.r);
  for (const n of w.nexus) if (!n.tot) kreis(n.x, n.z, n.r);
  for (const f of w.mauern) {
    if (f.tot) continue;
    const a = mauerAbstand(f, e.x, e.z);
    const soll = MAUER_DICKE + e.r;
    if (a.d < soll) {
      e.x += a.nx * (soll - a.d);
      e.z += a.nz * (soll - a.d);
    }
  }
}

/** Tempo nach Verlangsamung (−40 %) und Unterkühlung (Eis-Bonus, Prozent). Der Funk rechnet beim Gast damit. */
export function tempoVon(e: Pick<Einheit, 'langsam' | 'kalt' | 'kaltUhr'>, grundTempo: number): number {
  const t = e.langsam > 0 ? grundTempo * 0.6 : grundTempo;
  return e.kaltUhr > 0 ? t * (1 - e.kalt / 100) : t;
}

/** Wie weit ist ein Ziel entfernt, vom Rand gemessen? Bei der Eiswand zählt die ganze Strecke, nicht nur die Mitte. */
export function weite(vonX: number, vonZ: number, ziel: Einheit): number {
  if (istMauer(ziel)) return mauerAbstand(ziel, vonX, vonZ).d - MAUER_DICKE;
  return abstand(vonX, vonZ, ziel.x, ziel.z) - ziel.r;
}

function dreheZu(e: Einheit, x: number, z: number): void {
  if (Math.abs(x - e.x) + Math.abs(z - e.z) > 1e-4) e.rich = Math.atan2(x - e.x, z - e.z);
}

/** Betäuben. Der Drache schüttelt die Hälfte ab. Wer gerade ausholt, dem bricht der Wurf ab (`WIRK`). */
function betaeube(w: Welt, e: Einheit, dauer: number): void {
  e.betaeubt = Math.max(e.betaeubt, istMonster(e) && e.typ === 'drache' ? dauer / 2 : dauer);
  if (istHeld(e) && dauer >= WIRK.unterbrichtAb) brichAb(w, e);
}

/** Stumm machen: keine Fähigkeiten — und ein Wurf, der gerade ausholt, bricht ab. */
function verstumme(w: Welt, e: Einheit, dauer: number): void {
  e.stumm = Math.max(e.stumm, dauer);
  if (istHeld(e)) brichAb(w, e);
}

/**
 * Einen Wurf abbrechen, der noch ausholt: Die Wirkung bleibt aus, und von der Abklingzeit (die mit dem Wurf
 * begonnen hat) bleibt nur ein Viertel — mindestens anderthalb Sekunden, damit niemand im Takt neu ansetzt.
 * `still`: ohne Meldung (der Pinguin ist tot, es gibt nichts zu zeigen).
 */
function brichAb(w: Welt, h: Held, still = false): void {
  const platz = h.wirkPlatz;
  if (platz < 0) return;
  h.wirkPlatz = -1;
  h.wirkUhr = 0;
  h.wirkZiel = -1;
  const f = faehigkeit(h, platz);
  if (!f) return;
  const voll = abklingFuer(h, platz, f.abkling[Math.max(0, h.rang[platz]! - 1)]!);
  h.abkling[platz] = Math.min(h.abkling[platz]!, Math.max(WIRK.abbruchMindestens, voll * WIRK.abbruchAnteil));
  if (!still) melde(w, E.abbruch, h.x, h.z, h.sitz, faehigkeitNr(f.id));
}

/**
 * Eine Einheit ein Stück versetzen (Lawine, Halsschwung, Scherenhaken). Den fernen Champion bewegt sein eigenes
 * Gerät — dem funken wir den Stoß (`E.stoss`, funk.ts).
 */
function stosse(w: Welt, e: Einheit, dx: number, dz: number): void {
  // Steinform: Nichts schiebt ihn weg.
  if (istHeld(e) && e.steinform > 0) return;
  if (istHeld(e) && e.fern) melde(w, E.stoss, dx, dz, e.sitz);
  e.x += dx;
  e.z += dz;
  loese(w, e, istHeld(e));
}

/**
 * Wo ein Sprung landet: am Zielpunkt, höchstens `weit` entfernt, und nie in einem Felsen oder Bau. Der Kern und
 * das Gerät des Gasts (das seinen Champion selbst bewegt) rechnen damit dasselbe. Wer schon am Ziel steht — der
 * Gast ist dort, bevor sein Befehl beim Gastgeber ankommt —, bleibt, wo er ist.
 */
export function sprungOrt(w: Pick<Welt, 'tuerme' | 'nexus' | 'mauern'>, h: { x: number; z: number; r: number }, weit: number, ziel: { x: number; z: number }): { x: number; z: number } {
  const dx = ziel.x - h.x;
  const dz = ziel.z - h.z;
  const d = Math.hypot(dx, dz);
  const p = { x: h.x, z: h.z, r: h.r };
  if (d > 0.05) {
    const k = Math.min(d, weit) / d;
    p.x += dx * k;
    p.z += dz * k;
  }
  loese(w, p, true);
  return { x: p.x, z: p.z };
}

/** Treibsand und Wirbelsturm: ziehen einen Kreis ein Stück zur Mitte des Felds (der Sturm viel schneller). */
export function strudelZug(w: Pick<Welt, 'tuerme' | 'nexus' | 'mauern'>, f: { x: number; z: number; r: number; art?: FeldArt }, e: { x: number; z: number; r: number }, dt: number, hindernisse: boolean): void {
  const dx = f.x - e.x;
  const dz = f.z - e.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.3 || d > f.r + e.r) return;
  const t = Math.min(d, (f.art === 'sturm' ? STURM.zug : STRUDEL_ZUG) * dt);
  e.x += (dx / d) * t;
  e.z += (dz / d) * t;
  loese(w, e, hindernisse);
}

/**
 * Ein Grundangriff kommt an — beim Nahkämpfer sofort, beim Fernkämpfer mit dem Geschoss. Hier hängt alles, was
 * am Treffer hängt: der Huftritt aus dem Galopp und der Lebensraub aus dem Laden.
 */
/**
 * Was der Auto-Angriff eines Elements außer dem Schaden tut (kern/autoangriff.ts, `AUTO`). Tier und Erde stehen
 * nicht hier: Der Lebensraub des Flossenklatschers steckt in `heldWerte`, der Bonus des Kieselwurfs gegen Bauten im
 * Schaden selbst (`heldSchritt`).
 */
function autoWirkung(w: Welt, q: Held, ziel: Einheit, schaden: number, genommen: number, lebt: boolean): void {
  q.autoTreffer += 1;
  if (!lebt) return;
  if (q.auto === 'eis') {
    if (q.autoTreffer % AUTO.eis.jeder !== 0 || ziel.tot) return;
    ziel.kalt = ziel.kaltUhr > 0 ? Math.max(ziel.kalt, AUTO.eis.kalt) : AUTO.eis.kalt;
    ziel.kaltUhr = Math.max(ziel.kaltUhr, AUTO.eis.dauer);
    melde(w, E.auto, ziel.x, ziel.z, q.id, autoNr('eis'));
  } else if (q.auto === 'feuer') {
    // Ein eigener kleiner Brand. Brennt schon ein stärkerer (Entzünden, Nachbrennen), bleibt der, wie er ist —
    // sonst hielte jeder Glutwurf ihn am Leben.
    const dps = (schaden * AUTO.feuer.brandAnteil) / AUTO.feuer.brandDauer;
    if (!ziel.tot && (ziel.brandUhr <= 0 || dps >= ziel.brand)) zuende(ziel, dps, AUTO.feuer.brandDauer, q.id);
  } else if (q.auto === 'blitz') {
    if (q.autoTreffer % AUTO.blitz.jeder !== 0) return;
    // Der Funke springt vom Ziel auf den nächsten Gegner daneben.
    let naechster: Einheit | null = null;
    let bestD = Infinity;
    for (const e of gegner(w, q.team, true)) {
      if (e === ziel || !sieht(w, q.team, e)) continue;
      const d = abstand(ziel.x, ziel.z, e.x, e.z) - e.r;
      if (d <= AUTO.blitz.sprungWeit && d < bestD) {
        bestD = d;
        naechster = e;
      }
    }
    if (!naechster) return;
    schiesse(w, q, 'kette', { x: ziel.x, z: ziel.z, ziel: naechster.id, tempo: 34, schaden: schaden * AUTO.blitz.sprungAnteil });
    melde(w, E.auto, ziel.x, ziel.z, q.id, autoNr('blitz'));
  } else if (q.auto === 'dunkel') {
    if (genommen <= 0) return;
    q.hp = Math.min(q.maxHp, q.hp + genommen * AUTO.dunkel.heilung);
    melde(w, E.auto, q.x, q.z, q.id, autoNr('dunkel'));
  }
}

function grundTreffer(w: Welt, quelle: number, ziel: Einheit, schaden: number): void {
  const vorher = ziel.hp;
  schade(w, ziel, schaden, quelle);
  const q = einheit(w, quelle);
  if (!q || !istHeld(q) || q.tot) return;
  if (q.tritt > 0 && q.eile > 0) {
    const tritt = q.tritt;
    q.tritt = 0;
    if (!ziel.tot) {
      schade(w, ziel, tritt, quelle, 'zauber');
      if (!ziel.tot && !istBau(ziel)) ziel.langsam = Math.max(ziel.langsam, 1.5);
    }
  }
  // Lebensraub nur an dem, was lebt: An Türmen, Eiswänden und Wachposten gibt es nichts zu holen.
  const lebt = !istBau(ziel) && !istMauer(ziel) && !istPosten(ziel);
  const raub = heldWerte(q).lebensraub;
  const genommen = Math.max(0, vorher - Math.max(0, ziel.hp));
  if (raub > 0 && lebt) q.hp = Math.min(q.maxHp, q.hp + (genommen * raub) / 100);
  if (q.auto) autoWirkung(w, q, ziel, schaden, genommen, lebt);
  if (!lebt) return;
  // Riesenmorgenstern: Der Schlag trifft auch, wer um das Ziel herum steht.
  if (hatPassiv(q.tasche, 'flaechenschlag')) {
    for (const e of [...gegner(w, q.team, true)]) {
      if (e === ziel || abstand(ziel.x, ziel.z, e.x, e.z) > PASSIV.flaechenschlag.radius + e.r) continue;
      schade(w, e, schaden * PASSIV.flaechenschlag.anteil, quelle);
    }
  }
  if (ziel.tot) return;
  // Frosthand (Eis ab 3): Die erste Auto-Attacke nach einer Fähigkeit friert ein.
  if (q.frostUhr > 0) {
    q.frostUhr = 0;
    const dauer = BONUS.eis.frieren[anzahl(q, 'eis')]!;
    if (dauer > 0) {
      betaeube(w, ziel, dauer);
      ziel.gefroren = Math.max(ziel.gefroren, dauer + 2);
      // Eiszeit (Eis bei 6): Wer so einfriert, ist danach verwundbar.
      if (anzahl(q, 'eis') >= BONUS.eis.eiszeitAb) ziel.wund = Math.max(ziel.wund, BONUS.eis.eiszeitWund);
      melde(w, E.ring, ziel.x, ziel.z, 1.8, 10);
    }
  }
  // Entladung (Blitz ab 4): Jede Auto-Attacke zappt.
  const blitz = anzahl(q, 'blitz');
  if (blitz >= BONUS.blitz.entladungAb) {
    const zap = BONUS.blitz.entladungSchaden + BONUS.blitz.entladungJeStufe * q.stufe;
    // Kettenblitz (Blitz bei 6): Die Entladung springt auf die nächsten Gegner um das Ziel über — schwächer, ohne zu betäuben.
    if (blitz >= BONUS.blitz.ketteAb) {
      const nahe = [...gegner(w, q.team, true)]
        .filter((e) => e !== ziel && !e.tot && !istBau(e) && !istMauer(e) && !istPosten(e) && abstand(ziel.x, ziel.z, e.x, e.z) <= BONUS.blitz.ketteWeit + e.r)
        .sort((a, b) => abstand(ziel.x, ziel.z, a.x, a.z) - abstand(ziel.x, ziel.z, b.x, b.z))
        .slice(0, BONUS.blitz.ketteZiele);
      for (const e of nahe) {
        schade(w, e, zap * BONUS.blitz.ketteAnteil, quelle, 'magie');
        if (!e.tot) e.geladen = Math.max(e.geladen, BONUS.blitz.geladen);
        melde(w, E.zap, e.x, e.z, 1.2);
      }
    }
    schade(w, ziel, zap, quelle, 'magie');
    if (!ziel.tot) {
      betaeube(w, ziel, BONUS.blitz.entladungBetaeubt);
      ziel.geladen = Math.max(ziel.geladen, BONUS.blitz.geladen);
    }
  }
  // Donnerklinge: Jeder dritte Schlag entlädt sich.
  if (hatPassiv(q.tasche, 'entladung')) {
    q.schlagNr += 1;
    if (q.schlagNr % PASSIV.entladung.jede === 0 && !ziel.tot) {
      schade(w, ziel, PASSIV.entladung.schaden, quelle, 'magie');
      ziel.geladen = Math.max(ziel.geladen, BONUS.blitz.geladen);
      melde(w, E.zap, ziel.x, ziel.z, 1.2);
    }
  }
}

// ---------------------------------------------------------------------------
// Geschosse
// ---------------------------------------------------------------------------

/**
 * Ob an dieser Stelle etwas Festes steht, an dem der Felshaken hält: Fels oder eine Eiswand. Türme und Nexus
 * nicht — der Haken zog sonst jeden, der auf einen Gegner nahe dessen Turm zielte, mitten unter den Turm.
 */
function hakenFasst(w: Welt, x: number, z: number): boolean {
  for (const h of HINDERNISSE) if (Math.hypot(x - h.x, z - h.z) < h.r) return true;
  for (const m of w.mauern) if (!m.tot && mauerAbstand(m, x, z).d < MAUER_DICKE) return true;
  return false;
}

/** Der Felshaken hat gefasst: Der Werfer landet direkt davor (nie im Fels). Den Gast setzt sein Gerät um (`E.zug`). */
function ziehHin(w: Welt, g: Geschoss): void {
  const h = einheit(w, g.quelle);
  if (!h || !istHeld(h) || h.tot || h.betaeubt > 0 || h.wurzel > 0) return;
  const ort = sprungOrt(w, h, 99, { x: g.x - g.dx * (h.r + 0.4), z: g.z - g.dz * (h.r + 0.4) });
  h.x = ort.x;
  h.z = ort.z;
  h.rutschUhr = 0;
  melde(w, E.zug, ort.x, ort.z, h.sitz, 0);
}

function schiesse(w: Welt, von: Einheit, art: GeschossArt, o: Partial<Geschoss>): Geschoss {
  const g: Geschoss = { id: w.naechsteId++, art, team: von.team, quelle: von.id, x: von.x, z: von.z, dx: 0, dz: 1, tempo: 18, ziel: -1, rest: 0, schaden: 0, wert: 0, zauber: false, getroffen: [], ...o };
  w.geschosse.push(g);
  return g;
}

function geschossSchritt(w: Welt, dt: number): void {
  for (const g of w.geschosse) {
    if (g.ziel >= 0) {
      const z = einheit(w, g.ziel);
      if (!z || z.tot) {
        g.rest = -1;
        continue;
      }
      const d = abstand(g.x, g.z, z.x, z.z);
      const weg = g.tempo * dt;
      if (d <= weg + z.r) {
        // Ball, Splitter, Glut, Funke, Kiesel und Schatten sind Grundangriffe eines Pinguins; Pfeile und Kugeln
        // kommen von Vasallen und Türmen, die Kette ist der übergesprungene Funke.
        if (AUTO_GESCHOSSE.includes(g.art)) grundTreffer(w, g.quelle, z, g.schaden);
        else schade(w, z, g.schaden, g.quelle);
        // Der Schneeball des Schneemanns macht langsam.
        if (g.art === 'schneewurf' && !z.tot) z.langsam = Math.max(z.langsam, BEGLEITER.schneemann.langsam);
        if (g.art === 'fisch') {
          const q = einheit(w, g.quelle);
          if (q && !q.tot) q.hp = Math.min(q.maxHp, q.hp + g.wert);
        }
        g.rest = -1;
        continue;
      }
      g.dx = (z.x - g.x) / d;
      g.dz = (z.z - g.z) / d;
      g.x += g.dx * weg;
      g.z += g.dz * weg;
      continue;
    }
    const weg = Math.min(g.rest, g.tempo * dt);
    g.x += g.dx * weg;
    g.z += g.dz * weg;
    g.rest -= weg;
    // Der Felshaken schlägt in Fels, Mauer oder Turm ein und zieht den Werfer hin.
    if (g.art === 'haken' && hakenFasst(w, g.x, g.z)) {
      ziehHin(w, g);
      g.rest = -1;
      continue;
    }
    const breit = g.art === 'lawine' ? 2.2 : 0.7;
    for (const e of gegner(w, g.team, true)) {
      if (g.getroffen.includes(e.id) || abstand(g.x, g.z, e.x, e.z) > breit + e.r) continue;
      // Die Harpune fliegt über Vasallen hinweg: Sie sucht Pinguin oder Monster.
      if (g.art === 'harpune' && istVasall(e)) continue;
      g.getroffen.push(e.id);
      if (g.zauber && !trifft(w, e)) {
        if (g.art !== 'lawine') {
          g.rest = -1;
          break;
        }
        continue;
      }
      schade(w, e, g.schaden * (g.art === 'lawine' && e.gefroren > 0 ? KOMBO.eisAufGefroren : 1), g.quelle, g.zauber ? 'zauber' : 'angriff');
      if (g.art === 'zapfen' || g.art === 'schnee') {
        e.langsam = Math.max(e.langsam, g.wert);
        g.rest = -1;
        break;
      }
      if (g.art === 'feuer') {
        if (!e.tot) e.brennt = Math.max(e.brennt, g.wert);
        g.rest = -1;
        break;
      }
      if (g.art === 'harpune') {
        if (!e.tot) {
          e.wurzel = Math.max(e.wurzel, g.wert);
          e.wund = WUND_DAUER;
        }
        g.rest = -1;
        break;
      }
      if (g.art === 'haken') {
        const q = einheit(w, g.quelle);
        if (!e.tot) {
          betaeube(w, e, g.wert);
          // Heranziehen bis vor die Scheren. Monster bleiben in ihrem Lager: Die packt der Haken, zieht sie aber nicht.
          if (q && !q.tot && !istMonster(e)) {
            const d = abstand(q.x, q.z, e.x, e.z);
            const soll = q.r + e.r + 0.5;
            if (d > soll) stosse(w, e, ((q.x - e.x) * (d - soll)) / d, ((q.z - e.z) * (d - soll)) / d);
          }
        }
        g.rest = -1;
        break;
      }
      // Mitreißen.
      if (g.art === 'lawine' && !e.tot && !istMonster(e)) stosse(w, e, g.dx * g.wert, g.dz * g.wert);
    }
    if (g.rest <= 0) g.rest = -1;
  }
  w.geschosse = w.geschosse.filter((g) => g.rest !== -1);
}

// ---------------------------------------------------------------------------
// Fähigkeiten
// ---------------------------------------------------------------------------

export interface Zielangabe {
  /** Zielpunkt in Weltachsen (für `richtung` genügt die Richtung vom Pinguin dorthin). */
  x: number;
  z: number;
  /** Kennung des Ziels bei `einheit`. */
  id: number;
}

/**
 * Einen Punkt auf einen Platz setzen (0–3: Q, E, F, R) und den Rang der Fähigkeit dort heben. Ein leerer Platz
 * braucht erst eine Wahl (`waehle`). Die Ult gibt es ab Stufe 6, ihre weiteren Ränge später (`rangAb`). Gibt
 * zurück, ob es ging.
 */
export function lerne(w: Welt, h: Held, platz: number): boolean {
  if (h.punkte <= 0 || !Number.isInteger(platz) || platz < 0 || platz >= PLAETZE || !faehigkeit(h, platz)) return false;
  const rang = h.rang[platz]!;
  if (rang >= RANG_MAX || h.stufe < rangAb(platz, rang)) return false;
  h.rang[platz] = rang + 1;
  h.punkte -= 1;
  melde(w, E.stufe, h.x, h.z, h.sitz, -1 - platz);
  return true;
}

/**
 * Draft: Auf einen leeren Platz eine der angebotenen Fähigkeiten setzen (kern/elemente.ts, `angebot`). Das kostet
 * den Punkt und gibt Rang 1. Die Angebote rechnet jedes Gerät aus der Saat selbst; hier wird nur geprüft, dass die
 * Wahl darunter war. Gibt zurück, ob es ging.
 */
export function waehle(w: Welt, h: Held, platz: number, id: string): boolean {
  if (w.ausgang || h.punkte <= 0 || !Number.isInteger(platz) || platz < 0 || platz >= PLAETZE || h.kit[platz] !== '') return false;
  if (h.stufe < rangAb(platz, 0) || !angebot(w.saat, h.sitz, platz, h.kit).includes(id)) return false;
  const kit = [...h.kit];
  kit[platz] = id;
  h.kit = kit;
  h.rang[platz] = 1;
  h.punkte -= 1;
  // Der Tier-Bonus hebt das Leben.
  lebenNachTasche(h);
  melde(w, E.wahl, h.x, h.z, h.sitz, faehigkeitNr(id));
  melde(w, E.stufe, h.x, h.z, h.sitz, -1 - platz);
  return true;
}

/** Kann der Pinguin diesen Platz gerade wirken? Wer vom Engel aufgefangen am Boden liegt oder schon ausholt, nicht. */
export function wurfBereit(h: Held, platz: number): boolean {
  return !h.tot && h.betaeubt <= 0 && h.stumm <= 0 && h.engelUhr <= 0 && h.rang[platz]! > 0 && h.abkling[platz]! <= 0 && h.rutschUhr <= 0 && h.wirkPlatz < 0;
}

/** Holt der Pinguin gerade zu einer Fähigkeit aus? Dann die Fähigkeit und wie weit er ist (0 = eben begonnen, 1 = jetzt). */
export function wirkStand(h: Pick<Held, 'kit' | 'wirkPlatz' | 'wirkUhr' | 'tot'>): { f: Faehigkeit; anteil: number } | null {
  if (h.tot || h.wirkPlatz < 0) return null;
  const f = faehigkeit(h, h.wirkPlatz);
  if (!f || f.wirkzeit <= 0) return null;
  return { f, anteil: Math.max(0, Math.min(1, 1 - h.wirkUhr / f.wirkzeit)) };
}

/** Nach jeder gewirkten Fähigkeit: Frosthand (Eis ab 3) wird scharf, Felshaut (Erde ab 3) gibt einen Schild. */
function nachWurf(h: Held): void {
  if (anzahl(h, 'eis') >= 3) h.frostUhr = BONUS.eis.frostWarten;
  const fels = BONUS.erde.felshaut[anzahl(h, 'erde')]!;
  if (fels > 0) {
    h.schild = Math.max(h.schild, (h.maxHp * fels) / 100);
    h.schildUhr = Math.max(h.schildUhr, BONUS.erde.felshautDauer);
  }
}

/** Wohin ein Wurf geht — beim Beginn festgelegt (`wirke`), beim Auslösen gebraucht (`loeseAus`). */
interface Wurf {
  /** Richtung vom Pinguin zum Ziel, Länge 1. */
  nx: number;
  nz: number;
  /** Zielpunkt, auf die Reichweite gekürzt. */
  px: number;
  pz: number;
  /** Das anvisierte Ziel bei `einheit`. */
  opfer: Einheit | null;
  /** Der getippte Punkt, ungekürzt (Sprünge kürzen selbst und weichen Felsen aus). */
  zx: number;
  zz: number;
}

/**
 * Fähigkeit eines Platzes wirken. Prüft Abklingzeit, Reichweite und Ziel; gibt zurück, ob der Wurf begonnen hat.
 * Hat die Fähigkeit eine Wirkzeit, holt der Pinguin jetzt aus, und die Wirkung kommt später (`heldSchritt`,
 * `loeseAus`); ohne Wirkzeit wirkt sie sofort.
 */
export function wirke(w: Welt, h: Held, platz: number, ziel: Zielangabe): boolean {
  if (w.ausgang) return false;
  const f = faehigkeit(h, platz);
  if (!f) return false;
  const nr = faehigkeitNr(f.id);
  // Bauchrutscher, zweiter Tipp: aufstehen.
  if (f.id === 'rutscher' && h.rutschUhr > 0 && !h.tot) {
    if (h.rutschUhr > RUTSCH_DAUER - 0.3) return false;
    h.rutschUhr = 0;
    return true;
  }
  if (!wurfBereit(h, platz)) return false;
  const i = h.rang[platz]! - 1;
  // Eisloch, zweiter Tipp: zurück zum Loch. Erst jetzt beginnt die eigentliche Abklingzeit.
  if (f.id === 'eisloch' && h.ankerUhr > 0) {
    h.x = h.ankerX;
    h.z = h.ankerZ;
    loese(w, h, true);
    h.ankerUhr = 0;
    // Das kalte Wasser tut gut: Der Rücksprung heilt (bei dieser Fähigkeit steht die Heilung im Feld `schaden`).
    h.hp = Math.min(h.maxHp, h.hp + f.schaden[i]!);
    w.felder = w.felder.filter((x) => !(x.art === 'anker' && x.quelle === h.id));
    h.abkling[platz] = abklingFuer(h, platz, f.abkling[i]!);
    melde(w, E.versetzt, h.x, h.z, h.sitz);
    melde(w, E.wurf, h.x, h.z, h.sitz, nr);
    return true;
  }
  // Wer festgehalten wird, springt nicht — der Blitzsprung aber fährt als Blitz davon.
  if (f.id === 'flammensprung' && h.wurzel > 0) return false;
  let dx = ziel.x - h.x;
  let dz = ziel.z - h.z;
  let d = Math.hypot(dx, dz);
  if (d < 1e-3) {
    dx = Math.sin(h.rich);
    dz = Math.cos(h.rich);
    d = 1;
  }
  const nx = dx / d;
  const nz = dz / d;
  // Zielpunkt auf die Reichweite kürzen: Wer zu weit tippt, wirft so weit er kann.
  const weit = Math.min(d, f.reichweite);
  const px = h.x + nx * weit;
  const pz = h.z + nz * weit;
  let opfer: Einheit | null = null;
  if (f.zielart === 'einheit') {
    opfer = einheit(w, ziel.id);
    if (!opfer || opfer.tot || opfer.team === h.team || istBau(opfer) || istPosten(opfer) || !sieht(w, h.team, opfer)) return false;
    // Ein Meter Nachsicht: Das Ziel läuft, während der Finger tippt.
    if (abstand(h.x, h.z, opfer.x, opfer.z) > f.reichweite + opfer.r + 1) return false;
    dreheZu(h, opfer.x, opfer.z);
  } else if (f.zielart !== 'sofort') {
    h.rich = Math.atan2(nx, nz);
  }
  // Wer aus der Unsichtbarkeit heraus wirkt, ist wieder zu sehen (der Schattenschritt setzt sie gleich neu).
  h.unsichtbar = 0;
  const wurf: Wurf = { nx, nz, px, pz, opfer, zx: ziel.x, zz: ziel.z };
  if (f.wirkzeit <= 0) return loeseAus(w, h, platz, f, wurf);
  // Ausholen: Ort, Richtung oder Ziel stehen ab jetzt fest, und die Abklingzeit läuft schon.
  h.wirkPlatz = platz;
  h.wirkUhr = f.wirkzeit;
  h.wirkZiel = opfer?.id ?? -1;
  h.wirkX = f.zielart === 'richtung' ? nx : opfer ? opfer.x : f.zielart === 'sofort' ? h.x : px;
  h.wirkZ = f.zielart === 'richtung' ? nz : opfer ? opfer.z : f.zielart === 'sofort' ? h.z : pz;
  h.abkling[platz] = abklingFuer(h, platz, f.abkling[i]!);
  h.ziel = -1;
  melde(w, E.wirkt, h.x, h.z, h.sitz, nr);
  return true;
}

/**
 * Die Wirkzeit eines Pinguins weiterzählen (einmal je Schritt, nur wer nicht betäubt ist). Ein anvisiertes Ziel
 * wird verfolgt; ist es tot, nicht mehr zu sehen oder deutlich zu weit weg, verpufft der Wurf. Ist die Zeit um,
 * wirkt die Fähigkeit — auf den Ort, der beim Ausholen feststand. Gibt zurück, ob er danach noch ausholt.
 */
function wirkSchritt(w: Welt, h: Held, dt: number): boolean {
  const platz = h.wirkPlatz;
  const f = faehigkeit(h, platz);
  if (!f) {
    h.wirkPlatz = -1;
    return false;
  }
  let opfer: Einheit | null = null;
  if (f.zielart === 'einheit') {
    opfer = einheit(w, h.wirkZiel);
    if (!opfer || opfer.tot || !sieht(w, h.team, opfer) || abstand(h.x, h.z, opfer.x, opfer.z) > f.reichweite + opfer.r + WIRK.leine) {
      brichAb(w, h);
      return false;
    }
    dreheZu(h, opfer.x, opfer.z);
    h.wirkX = opfer.x;
    h.wirkZ = opfer.z;
  }
  h.wirkUhr -= dt;
  if (h.wirkUhr > 0) return true;
  h.wirkPlatz = -1;
  h.wirkUhr = 0;
  h.wirkZiel = -1;
  let nx = h.wirkX;
  let nz = h.wirkZ;
  let px = h.wirkX;
  let pz = h.wirkZ;
  if (f.zielart === 'richtung') {
    px = h.x + nx * f.reichweite;
    pz = h.z + nz * f.reichweite;
  } else {
    // Die Richtung zum festen Ort (die Eiswand steht quer dazu); wer genau darauf steht, nimmt seinen Blick.
    const d = Math.hypot(px - h.x, pz - h.z);
    nx = d > 1e-3 ? (px - h.x) / d : Math.sin(h.rich);
    nz = d > 1e-3 ? (pz - h.z) / d : Math.cos(h.rich);
  }
  // Wer inzwischen unsichtbar wurde (Ring der Macht), den holt die Wirkung wieder heraus.
  h.unsichtbar = 0;
  loeseAus(w, h, platz, f, { nx, nz, px, pz, opfer, zx: px, zz: pz });
  return false;
}

/**
 * Die Wirkzeit eines Pinguins auf einmal ablaufen lassen: Was er gerade ausholt, wirkt jetzt. Für Proben, die nur
 * die Wirkung einer Fähigkeit messen wollen (ohne dass in der Zwischenzeit Grundangriffe und Erholung mitrechnen),
 * und für die Konsole in der Entwicklung. Im Spiel zählt `schritt` die Wirkzeit herunter.
 */
export function spuleWirkzeit(w: Welt, h: Held): void {
  if (h.wirkPlatz >= 0 && !h.tot && !w.ausgang) wirkSchritt(w, h, h.wirkUhr + 1e-9);
}

/**
 * Die Wirkung einer Fähigkeit — sofort (`wirke`) oder nach der Wirkzeit (`wirkSchritt`). Schaden, Zustände,
 * Geschosse und Felder entstehen erst hier; darum trifft nur, wer jetzt noch im Feld oder auf der Linie steht.
 */
function loeseAus(w: Welt, h: Held, platz: number, f: Faehigkeit, wurf: Wurf): boolean {
  const { nx, nz, px, pz, opfer } = wurf;
  const ziel = { x: wurf.zx, z: wurf.zz };
  const nr = faehigkeitNr(f.id);
  const i = Math.max(0, h.rang[platz]! - 1);
  const schaden = f.schaden[i]! * drachenfeuer(h) * (h.kaiserUhr > 0 ? 1.2 : 1) * zauberFaktor(h);
  const wert = f.wert[i]!;
  switch (f.id) {
    case 'zap':
      melde(w, E.zap, px, pz, f.radius);
      for (const e of [...gegner(w, h.team, true)]) {
        if (abstand(px, pz, e.x, e.z) > f.radius + e.r || !trifft(w, e)) continue;
        schade(w, e, schaden, h.id, 'zauber');
        if (e.tot) continue;
        e.geladen = wert;
        // Eine halbe Sekunde betäubt (Tom, 08.12.2026) — der Drache schüttelt die Hälfte ab.
        betaeube(w, e, 0.5);
      }
      break;
    case 'schneeball':
      schiesse(w, h, 'schnee', { dx: nx, dz: nz, tempo: 22, rest: f.reichweite, schaden, wert, zauber: true });
      break;
    case 'feuerball':
      schiesse(w, h, 'feuer', { dx: nx, dz: nz, tempo: 24, rest: f.reichweite, schaden, wert, zauber: true });
      break;
    case 'blitzsprung': {
      // Tom: ein Zap, der teleportiert. Sofort am Ziel, auch über Felsen; bei der Ankunft zappt es.
      const ort = sprungOrt(w, h, f.reichweite, ziel);
      h.x = ort.x;
      h.z = ort.z;
      h.rutschUhr = 0;
      melde(w, E.versetzt, h.x, h.z, h.sitz);
      melde(w, E.zap, h.x, h.z, f.radius);
      for (const e of [...gegner(w, h.team, true)]) {
        if (abstand(h.x, h.z, e.x, e.z) > f.radius + e.r || !trifft(w, e)) continue;
        schade(w, e, schaden, h.id, 'zauber');
        if (e.tot) continue;
        betaeube(w, e, 0.25);
        e.geladen = Math.max(e.geladen, wert);
      }
      break;
    }
    case 'flossenhieb':
      melde(w, E.ring, h.x, h.z, f.radius, 0);
      for (const e of [...gegner(w, h.team, true)]) {
        if (abstand(h.x, h.z, e.x, e.z) > f.radius + e.r || !trifft(w, e)) continue;
        schade(w, e, schaden, h.id, 'zauber');
        if (!e.tot) e.schwach = Math.max(e.schwach, wert);
      }
      break;
    case 'maulsperre':
      melde(w, E.ring, px, pz, f.radius, 1);
      for (const e of [...gegner(w, h.team, true)]) {
        if (abstand(px, pz, e.x, e.z) > f.radius + e.r || !trifft(w, e)) continue;
        schade(w, e, schaden, h.id, 'zauber');
        if (!e.tot) verstumme(w, e, wert);
      }
      break;
    case 'spiegeleis':
      h.bann = wert;
      // Bei dieser Fähigkeit steht die Heilung im Feld `schaden` — ohne Drachen- und Stabaufschlag.
      h.bannHeil = f.schaden[i]!;
      melde(w, E.ring, h.x, h.z, 2.4, 2);
      break;
    case 'rutscher':
      h.rutschUhr = RUTSCH_DAUER;
      h.rutschX = nx * RUTSCH_TEMPO;
      h.rutschZ = nz * RUTSCH_TEMPO;
      h.rutschSchaden = schaden;
      h.rutschStun = wert;
      h.rutschGetroffen = [];
      break;
    case 'donnerspeer':
      schiesse(w, h, 'harpune', { dx: nx, dz: nz, tempo: 34, rest: f.reichweite, schaden, wert, zauber: true });
      break;
    case 'wirbel':
      w.felder.push({ id: w.naechsteId++, art: 'wirbel', team: h.team as Team, quelle: h.id, x: h.x, z: h.z, r: f.radius, rich: 0, uhr: wert, dauer: wert, schaden, wert: 0 });
      break;
    case 'feuerfeld':
      w.felder.push({ id: w.naechsteId++, art: 'feuer', team: h.team as Team, quelle: h.id, x: px, z: pz, r: f.radius, rich: 0, uhr: FEUER_DAUER, dauer: FEUER_DAUER, schaden, wert });
      break;
    case 'eisloch':
      h.ankerX = px;
      h.ankerZ = pz;
      h.ankerUhr = wert;
      w.felder = w.felder.filter((x) => !(x.art === 'anker' && x.quelle === h.id));
      w.felder.push({ id: w.naechsteId++, art: 'anker', team: h.team as Team, quelle: h.id, x: px, z: pz, r: 1.2, rich: 0, uhr: wert, dauer: wert, schaden: 0, wert: 0 });
      // Nur kurz gesperrt: Der zweite Tipp soll bald gehen. Die volle Abklingzeit beginnt mit dem Rücksprung
      // (oder wenn das Loch zufriert, siehe heldSchritt).
      h.abkling[platz] = 1;
      h.schlag = 0.25;
      nachWurf(h);
      melde(w, E.wurf, h.x, h.z, h.sitz, nr);
      return true;
    case 'blitz': {
      melde(w, E.blitz, h.x, h.z, Math.atan2(nx, nz), f.reichweite);
      for (const e of [...gegner(w, h.team, true)]) {
        // Abstand zur Blitzlinie: wie weit vorn (t) und wie weit seitlich (q).
        const t = (e.x - h.x) * nx + (e.z - h.z) * nz;
        const q = Math.abs((e.x - h.x) * nz - (e.z - h.z) * nx);
        if (t < 0 || t > f.reichweite + e.r || q > 0.9 + e.r || !trifft(w, e)) continue;
        const kombo = e.geladen > 0;
        schade(w, e, schaden * (kombo ? 1 + wert / 100 : 1), h.id, 'zauber');
        e.geladen = 0;
      }
      break;
    }
    case 'eiswand': {
      // Quer zur Blickrichtung: Die Wand versperrt den Weg, statt ihn zu säumen.
      const id = 40 + (w.mauerNr % 20);
      w.mauerNr += 1;
      w.mauern = w.mauern.filter((m) => m.id !== id);
      w.mauern.push({ ...grund(id, h.team as Team, px, pz, 1.2, wert), rich: Math.atan2(nx, -nz), halb: f.radius, uhr: WAND_DAUER, dauer: WAND_DAUER });
      break;
    }
    case 'frostschock':
      if (!trifft(w, opfer!)) break;
      schade(w, opfer!, schaden, h.id, 'zauber');
      if (!opfer!.tot) {
        // Der Drache schüttelt die halbe Betäubung ab.
        const dauer = istMonster(opfer!) && opfer!.typ === 'drache' ? wert / 2 : wert;
        betaeube(w, opfer!, wert);
        opfer!.gefroren = dauer + 2;
      }
      break;
    case 'meteor':
      w.felder.push({ id: w.naechsteId++, art: 'brocken', team: h.team as Team, quelle: h.id, x: px, z: pz, r: f.radius, rich: 0, uhr: 0.9, dauer: 0.9, schaden, wert });
      break;
    case 'lawine':
      schiesse(w, h, 'lawine', { dx: nx, dz: nz, tempo: 20, rest: f.reichweite, schaden, wert, zauber: true });
      break;
    case 'kaiser':
      h.kaiserUhr = KAISER_DAUER;
      h.schild = wert;
      h.schildUhr = KAISER_DAUER;
      break;
    // ---- Tier ----
    case 'kopfnuss': {
      // Der Hals trifft den Ersten auf der Linie — auch einen Vasallen: Wer hinter seiner Welle steht, ist sicher.
      let erster: Einheit | null = null;
      let weite1 = Infinity;
      for (const e of gegner(w, h.team, true)) {
        const t = (e.x - h.x) * nx + (e.z - h.z) * nz;
        const q = Math.abs((e.x - h.x) * nz - (e.z - h.z) * nx);
        if (t < 0 || t > f.reichweite + e.r || q > 0.8 + e.r || t >= weite1) continue;
        weite1 = t;
        erster = e;
      }
      melde(w, E.stich, h.x, h.z, Math.atan2(nx, nz), Math.round((erster ? Math.max(2, weite1) : f.reichweite) * 10) * 10);
      if (erster && trifft(w, erster)) {
        schade(w, erster, schaden, h.id, 'zauber');
        if (!erster.tot) betaeube(w, erster, wert);
      }
      break;
    }
    case 'halsschwung':
      melde(w, E.schwung, h.x, h.z, Math.atan2(nx, nz), f.reichweite);
      for (const e of [...gegner(w, h.team, true)]) {
        const ex = e.x - h.x;
        const ez = e.z - h.z;
        const ed = Math.hypot(ex, ez);
        // Im Bogen nach vorn; wer ganz dicht dran steht, wird immer erwischt.
        if (ed > f.reichweite + e.r || (ed > 1.5 && (ex * nx + ez * nz) / ed < SCHWUNG_COS) || !trifft(w, e)) continue;
        schade(w, e, schaden, h.id, 'zauber');
        if (e.tot) continue;
        e.langsam = Math.max(e.langsam, 1.5);
        // Weg von der Giraffe. Monster bleiben in ihrem Lager.
        if (!istMonster(e)) stosse(w, e, (ed > 0.01 ? ex / ed : nx) * wert, (ed > 0.01 ? ez / ed : nz) * wert);
      }
      break;
    case 'galopp':
      h.eile = wert;
      h.tritt = schaden;
      melde(w, E.ring, h.x, h.z, 2.2, 5);
      break;
    case 'stampfer':
      melde(w, E.beben, h.x, h.z, f.radius, h.sitz);
      for (const e of [...gegner(w, h.team, true)]) {
        if (abstand(h.x, h.z, e.x, e.z) > f.radius + e.r || !trifft(w, e)) continue;
        schade(w, e, schaden, h.id, 'zauber');
        if (!e.tot) betaeube(w, e, wert);
      }
      break;
    // ---- Erde und Feuer (früher Panda und Krabbe) ----
    case 'felsspalt':
      melde(w, E.stich, h.x, h.z, Math.atan2(nx, nz), Math.round(f.reichweite * 10) * 10 + 1);
      for (const e of [...gegner(w, h.team, true)]) {
        const t = (e.x - h.x) * nx + (e.z - h.z) * nz;
        const q = Math.abs((e.x - h.x) * nz - (e.z - h.z) * nx);
        if (t < 0 || t > f.reichweite + e.r || q > 1 + e.r || !trifft(w, e)) continue;
        schade(w, e, schaden, h.id, 'zauber');
        if (!e.tot) e.langsam = Math.max(e.langsam, wert);
      }
      break;
    case 'flammensprung': {
      const ort = sprungOrt(w, h, f.reichweite, ziel);
      h.x = ort.x;
      h.z = ort.z;
      melde(w, E.sprung, h.x, h.z, h.sitz, f.radius);
      for (const e of [...gegner(w, h.team, true)]) {
        if (abstand(h.x, h.z, e.x, e.z) > f.radius + e.r || !trifft(w, e)) continue;
        schade(w, e, schaden, h.id, 'zauber');
        if (!e.tot) e.brennt = Math.max(e.brennt, wert);
      }
      break;
    }
    case 'bambussnack':
      // Bei dieser Fähigkeit steht die Heilung im Feld `schaden` — ohne Drachen- und Zauberaufschlag.
      h.hp = Math.min(h.maxHp, h.hp + f.schaden[i]!);
      h.schild = Math.max(h.schild, wert);
      h.schildUhr = Math.max(h.schildUhr, SCHILD_DAUER);
      melde(w, E.ring, h.x, h.z, 2.2, 6);
      break;
    case 'riesenpanda':
      h.kaiserUhr = KAISER_DAUER;
      h.schild = Math.max(h.schild, wert);
      h.schildUhr = KAISER_DAUER;
      melde(w, E.ring, h.x, h.z, f.radius, 7);
      for (const e of [...gegner(w, h.team, true)]) {
        if (abstand(h.x, h.z, e.x, e.z) > f.radius + e.r || !trifft(w, e)) continue;
        schade(w, e, schaden, h.id, 'zauber');
        if (!e.tot) e.langsam = Math.max(e.langsam, 2);
      }
      break;
    // ---- Reserve ----
    case 'haken':
      schiesse(w, h, 'haken', { dx: nx, dz: nz, tempo: 26, rest: f.reichweite, schaden, wert, zauber: true });
      break;
    case 'wurzelgriff':
      melde(w, E.ring, opfer!.x, opfer!.z, 1.8, 8);
      if (!trifft(w, opfer!)) break;
      schade(w, opfer!, schaden, h.id, 'zauber');
      if (!opfer!.tot) {
        opfer!.wurzel = Math.max(opfer!.wurzel, wert);
        opfer!.schwach = Math.max(opfer!.schwach, 3);
      }
      break;
    case 'steinhaut':
      h.bann = wert;
      // Wie beim Spiegeleis steht die Heilung im Feld `schaden`.
      h.bannHeil = f.schaden[i]!;
      melde(w, E.ring, h.x, h.z, 2.4, 9);
      break;
    // ---- Begleiter (19.12.2026) ----
    case 'wurzelbrut':
      // Wurzeln brechen im Kreis aus dem Boden und halten fest; aus den Löchern krabbeln die Holzkrabben.
      melde(w, E.ring, px, pz, f.radius, 8);
      for (const e of [...gegner(w, h.team, true)]) {
        if (abstand(px, pz, e.x, e.z) > f.radius + e.r || !trifft(w, e)) continue;
        schade(w, e, schaden, h.id, 'zauber');
        if (!e.tot) e.wurzel = Math.max(e.wurzel, wert);
      }
      for (let n = 0; n < ANZAHL.wurzelbrut; n += 1) {
        const wi = h.rich + (n * Math.PI * 2) / ANZAHL.wurzelbrut;
        rufeBegleiter(w, h, 'krabbe', px + Math.sin(wi) * 1.5, pz + Math.cos(wi) * 1.5, i + 1, n);
      }
      break;
    case 'moewen':
      melde(w, E.ring, h.x, h.z, BEGLEITER.moewe.reichweite, 6);
      for (let n = 0; n < ANZAHL.moewen; n += 1) rufeBegleiter(w, h, 'moewe', h.x, h.z, i + 1, n).kraft = schaden;
      break;
    case 'fledermaeuse': {
      // Der Schwarm fliegt in Wurfrichtung los, so weit die Fähigkeit reicht, und kommt zurück.
      const v = rufeBegleiter(w, h, 'fledermaus', h.x + nx * 0.8, h.z + nz * 0.8, i + 1);
      v.kraft = schaden;
      v.rich = Math.atan2(nx, nz);
      v.phase = f.reichweite;
      break;
    }
    case 'irrlichter':
      melde(w, E.ring, h.x, h.z, BEGLEITER.irrlicht.reichweite, 3);
      for (let n = 0; n < ANZAHL.irrlichter; n += 1) rufeBegleiter(w, h, 'irrlicht', h.x, h.z, i + 1, n).kraft = schaden;
      break;
    case 'schneemann':
      melde(w, E.ring, px, pz, 1.6, 1);
      rufeBegleiter(w, h, 'schneemann', px, pz, i + 1).kraft = schaden;
      break;
    case 'treibsand':
      w.felder.push({ id: w.naechsteId++, art: 'strudel', team: h.team as Team, quelle: h.id, x: px, z: pz, r: f.radius, rich: 0, uhr: wert, dauer: wert, schaden, wert: 0 });
      break;
    case 'wirbelsturm':
      w.felder.push({ id: w.naechsteId++, art: 'sturm', team: h.team as Team, quelle: h.id, x: px, z: pz, r: f.radius, rich: 0, uhr: STURM.dauer, dauer: STURM.dauer, schaden, wert });
      break;
    case 'seelenstrahl':
    case 'seelenernte': {
      const ernte = f.id === 'seelenernte';
      melde(w, E.saug, opfer!.x, opfer!.z, h.sitz, ernte ? 1 : 0);
      if (!trifft(w, opfer!) || opfer!.tot) break;
      if (ernte) opfer!.wurzel = Math.max(opfer!.wurzel, wert);
      h.saugZiel = opfer!.id;
      h.saugUhr = wert;
      h.saugDps = schaden / wert;
      h.saugErnte = ernte;
      break;
    }
    case 'fluch':
      melde(w, E.fluch, opfer!.x, opfer!.z, h.sitz, 0);
      if (!trifft(w, opfer!)) break;
      schade(w, opfer!, schaden, h.id, 'zauber');
      if (opfer!.tot) break;
      opfer!.wund = Math.max(opfer!.wund, wert);
      opfer!.schwach = Math.max(opfer!.schwach, wert);
      break;
    case 'schattenschritt':
      h.unsichtbar = wert;
      h.eile = Math.max(h.eile, wert);
      melde(w, E.schatten, h.x, h.z, h.sitz, 0);
      rechneSicht(w);
      break;
    case 'entzuenden':
      melde(w, E.zuenden, opfer!.x, opfer!.z, h.sitz, 0);
      if (!trifft(w, opfer!) || opfer!.tot) break;
      zuende(opfer!, schaden / wert, wert, h.id);
      break;
    default:
      return false;
  }
  // Ohne Wirkzeit beginnt die Abklingzeit hier; mit Wirkzeit läuft sie schon seit dem Ausholen.
  if (f.wirkzeit <= 0) h.abkling[platz] = abklingFuer(h, platz, f.abkling[i]!);
  h.schlag = 0.25;
  nachWurf(h);
  melde(w, E.wurf, h.x, h.z, h.sitz, nr);
  return true;
}

function felderSchritt(w: Welt, dt: number): void {
  for (const f of w.felder) {
    const vorher = f.uhr;
    f.uhr -= dt;
    if (f.art === 'feuer') {
      for (const e of gegner(w, f.team, true)) {
        if (abstand(f.x, f.z, e.x, e.z) > f.r + e.r) continue;
        e.brennt = 1.5;
        // Schaden in Vierteln einer Sekunde: sonst blitzt jede Einheit 60-mal je Sekunde auf.
        if (Math.floor(vorher * 4) !== Math.floor(f.uhr * 4)) schade(w, e, f.schaden / 4, f.quelle, 'zauber');
      }
      // Wer das Feld geworfen hat, heilt darin.
      const h = einheit(w, f.quelle);
      if (h && !h.tot && abstand(f.x, f.z, h.x, h.z) <= f.r + h.r) h.hp = Math.min(h.maxHp, h.hp + f.wert * dt);
    }
    if (f.art === 'wirbel') {
      // Der Wirbel dreht sich um den, der ihn gerufen hat — und endet mit ihm.
      const h = einheit(w, f.quelle);
      if (!h || h.tot) f.uhr = 0;
      else {
        f.x = h.x;
        f.z = h.z;
      }
      for (const e of [...gegner(w, f.team, true)]) {
        if (abstand(f.x, f.z, e.x, e.z) > f.r + e.r) continue;
        e.langsam = Math.max(e.langsam, 0.6);
        if (Math.floor(vorher * 4) !== Math.floor(f.uhr * 4)) schade(w, e, f.schaden / 4, f.quelle, 'zauber');
      }
    }
    if (f.art === 'sturm') {
      // Erst ziehen — so schnell, dass keiner herauskommt —, am Ende alle nahe der Mitte hochschleudern.
      for (const e of [...gegner(w, f.team, true)]) {
        if (abstand(f.x, f.z, e.x, e.z) > f.r + e.r) continue;
        if (!e.tot && !istMonster(e) && !(istHeld(e) && e.fern)) strudelZug(w, f, e, dt, istHeld(e));
      }
      if (f.uhr <= 0) {
        const q = einheit(w, f.quelle);
        melde(w, E.sturm, f.x, f.z, STURM.mitte + 1, q && istHeld(q) ? q.sitz : -1);
        for (const e of [...gegner(w, f.team, true)]) {
          if (abstand(f.x, f.z, e.x, e.z) > STURM.mitte + 1 + e.r || !trifft(w, e)) continue;
          schade(w, e, f.schaden, f.quelle, 'zauber');
          if (!e.tot) betaeube(w, e, istMonster(e) && e.typ === 'drache' ? f.wert / 2 : f.wert);
        }
      }
    }
    if (f.art === 'strudel') {
      for (const e of [...gegner(w, f.team, true)]) {
        if (abstand(f.x, f.z, e.x, e.z) > f.r + e.r) continue;
        e.langsam = Math.max(e.langsam, 0.4);
        if (Math.floor(vorher * 4) !== Math.floor(f.uhr * 4)) schade(w, e, f.schaden / 4, f.quelle, 'zauber');
        // Zur Mitte ziehen. Den fernen Pinguin zieht sein eigenes Gerät (funk.ts), Monster bleiben in ihrem Lager.
        if (!e.tot && !istMonster(e) && !(istHeld(e) && e.fern)) strudelZug(w, f, e, dt, istHeld(e));
      }
    }
    if (f.art === 'brocken' && f.uhr <= 0) {
      melde(w, E.brocken, f.x, f.z, f.r);
      for (const e of [...gegner(w, f.team, true)]) {
        if (abstand(f.x, f.z, e.x, e.z) > f.r + e.r || !trifft(w, e)) continue;
        schade(w, e, f.schaden * (e.gefroren > 0 ? KOMBO.eisAufGefroren : 1), f.quelle, 'zauber');
        if (!e.tot) {
          betaeube(w, e, f.wert);
          e.brennt = Math.max(e.brennt, 3);
        }
      }
    }
  }
  w.felder = w.felder.filter((f) => f.uhr > 0);
  for (const m of w.mauern) {
    uhren(m, dt);
    m.uhr -= dt;
    if (m.uhr <= 0) m.tot = true;
  }
  w.mauern = w.mauern.filter((m) => !m.tot);
}

// ---------------------------------------------------------------------------
// Pinguine
// ---------------------------------------------------------------------------

/** Beim Rutschen lenkt der Stick: Die Richtung dreht sich höchstens `RUTSCH_LENKEN` rad je Sekunde dorthin. */
export function rutschLenken(h: Held, dt: number): void {
  const e = h.eingabe;
  if (Math.hypot(e.bx, e.bz) < 0.3) return;
  const jetzt = Math.atan2(h.rutschX, h.rutschZ);
  let d = Math.atan2(e.bx, e.bz) - jetzt;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const neu = jetzt + Math.max(-RUTSCH_LENKEN * dt, Math.min(RUTSCH_LENKEN * dt, d));
  h.rutschX = Math.sin(neu) * RUTSCH_TEMPO;
  h.rutschZ = Math.cos(neu) * RUTSCH_TEMPO;
}

/** Das Ziel für den Grundangriff: das gewählte, sonst der Pinguin in Reichweite, sonst das Nächste. */
function waehleZiel(w: Welt, h: Held): Einheit | null {
  const weit = heldReichweite(h);
  const gewaehlt = einheit(w, h.eingabe.zielId);
  if (gewaehlt && !gewaehlt.tot && gewaehlt.team !== h.team && sieht(w, h.team, gewaehlt) && (!istBau(gewaehlt) || angreifbar(w, gewaehlt))) {
    if (weite(h.x, h.z, gewaehlt) <= weit + (h.eingabe.angriff ? NACHSETZEN : 0)) return gewaehlt;
  }
  // Mit gehaltenem Knopf zählt auch, was knapp außer Reichweite steht: Der Pinguin läuft hin (heldSchritt).
  const grenze = weit + (h.eingabe.angriff ? NACHSETZEN : 0);
  let best: Einheit | null = null;
  let bestD = Infinity;
  for (const e of ziele(w, h.team as Team, true)) {
    const d = weite(h.x, h.z, e);
    if (d > grenze) continue;
    // Der gegnerische Pinguin geht vor, Bauten und Eiswände kommen zuletzt — sonst schießt man auf den Turm, während man verprügelt wird.
    const wert = d + (istHeld(e) ? -100 : istBau(e) || istMauer(e) ? 100 : istPosten(e) ? 50 : 0);
    if (wert < bestD) {
      bestD = wert;
      best = e;
    }
  }
  return best;
}

function heldSchritt(w: Welt, h: Held, dt: number): void {
  for (let i = 0; i < PLAETZE; i += 1) h.abkling[i] = Math.max(0, h.abkling[i]! - dt);
  h.kaiserUhr = Math.max(0, h.kaiserUhr - dt);
  h.schildUhr = Math.max(0, h.schildUhr - dt);
  if (h.schildUhr <= 0 && h.schild > 0) h.schild = 0;
  h.yetiUhr = Math.max(0, h.yetiUhr - dt);
  h.eile = Math.max(0, h.eile - dt);
  // Der Huftritt gehört zum Galopp: Ist der vorbei, verfällt er.
  if (h.eile <= 0) h.tritt = 0;
  if (h.ankerUhr > 0) {
    h.ankerUhr -= dt;
    // Das Eisloch friert ungenutzt zu: Jetzt erst beginnt die Abklingzeit der Fähigkeit.
    if (h.ankerUhr <= 0) {
      h.ankerUhr = 0;
      for (let p = 0; p < PLAETZE; p += 1) {
        const f = faehigkeit(h, p);
        if (f?.id === 'eisloch') h.abkling[p] = abklingFuer(h, p, f.abkling[Math.max(0, h.rang[p]! - 1)]!);
      }
    }
  }
  h.turmZorn = Math.max(0, h.turmZorn - dt);
  h.gejagt = Math.max(0, h.gejagt - dt);
  h.bann = Math.max(0, h.bann - dt);
  h.engelAbkling = Math.max(0, h.engelAbkling - dt);
  h.frostUhr = Math.max(0, h.frostUhr - dt);
  h.unsichtbar = Math.max(0, h.unsichtbar - dt);
  h.steinform = Math.max(0, h.steinform - dt);
  for (let p = 0; p < h.aktivAbkling.length; p += 1) h.aktivAbkling[p] = Math.max(0, h.aktivAbkling[p]! - dt);
  h.urinstinktUhr = Math.max(0, h.urinstinktUhr - dt);
  // Standfest (Erde bei 4, Eisenstiefel): Kontrolle läuft schneller ab — der stärkere Wert zählt.
  const fest = Math.max(anzahl(h, 'erde') >= BONUS.erde.standfestAb ? BONUS.erde.standfest : 0, hatPassiv(h.tasche, 'standfest') ? PASSIV.standfest.anteil : 0);
  if (fest > 0) {
    const mehr = (dt * fest) / (1 - fest);
    h.betaeubt = Math.max(0, h.betaeubt - mehr);
    h.wurzel = Math.max(0, h.wurzel - mehr);
    h.langsam = Math.max(0, h.langsam - mehr);
    h.kaltUhr = Math.max(0, h.kaltUhr - mehr);
  }
  h.ruhe += dt;
  lohne(h, LOHN.jeSekunde * dt, true);

  if (h.tot) {
    h.wiederUhr -= dt;
    if (h.wiederUhr <= 0) {
      const ort = startOrt(h.sitz);
      h.tot = false;
      h.wiederUhr = 0;
      h.maxHp = heldMaxHp(h);
      h.hp = h.maxHp;
      h.x = ort.x;
      h.z = ort.z;
      h.rich = h.team === 0 ? 0 : Math.PI;
      melde(w, E.aufgestanden, h.x, h.z, h.sitz);
    }
    return;
  }

  // Vom Engel aufgefangen: Er liegt und hat 3 s, um ihn auszulösen (`nutze`). Verstreicht die Zeit, stirbt er.
  if (h.engelUhr > 0) {
    h.engelUhr = Math.max(0, h.engelUhr - dt);
    h.bewegt = false;
    h.ziel = -1;
    if (h.engelUhr <= 0) {
      h.hp = 0;
      stirb(w, h, h.engelQuelle);
    }
    return;
  }

  // Ring der Macht: Er zehrt — aber er tötet nicht.
  if (hatPassiv(h.tasche, 'last') && h.hp > 1) h.hp = Math.max(1, h.hp - PASSIV.last.jeSekunde * dt);

  // Seelenstrahl und Seelenernte: Viermal je Sekunde fließt Leben vom Ziel zum Werfer. Wer betäubt oder stumm
  // wird oder das Ziel zu weit weglässt, verliert den Strahl.
  if (h.saugUhr > 0) {
    const ziel = einheit(w, h.saugZiel);
    const vorher = h.saugUhr;
    h.saugUhr = Math.max(0, h.saugUhr - dt);
    if (!ziel || ziel.tot || h.betaeubt > 0 || h.stumm > 0 || abstand(h.x, h.z, ziel.x, ziel.z) > SAUG_REISST) {
      h.saugUhr = 0;
    } else if (Math.floor(vorher * 4) !== Math.floor(h.saugUhr * 4) || h.saugUhr <= 0) {
      const hp = ziel.hp;
      schade(w, ziel, h.saugDps / 4, h.id, 'zauber');
      h.hp = Math.min(h.maxHp, h.hp + Math.max(0, hp - ziel.hp) * SAUG_HEIL);
    }
    if (h.saugUhr <= 0) h.saugZiel = -1;
  }

  // Erholung: am Brunnen schnell, sonst langsam und erst nach ein paar Sekunden Ruhe.
  const b = BRUNNEN[h.team as Team];
  if (abstand(h.x, h.z, b.x, b.z) <= BRUNNEN_RADIUS) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.25 * dt);
  else h.hp = Math.min(h.maxHp, h.hp + (h.ruhe > 5 ? 14 : 3) * dt);
  // Ein Tröpfeln Erfahrung, damit niemand auf Stufe 1 festhängt, der gerade nicht farmen kann.
  gibXp(w, h, dt * 0.5);

  h.bewegt = false;
  if (h.betaeubt > 0) return;

  // Pinguin-Rutscher: schlittert, lenkt mit dem Stick und rammt, was im Weg ist. Den fernen Pinguin bewegt sein
  // Gerät; hier zählt nur der Aufprall.
  if (h.rutschUhr > 0) {
    h.rutschUhr = Math.max(0, h.rutschUhr - dt);
    if (!h.fern) {
      rutschLenken(h, dt);
      if (h.wurzel <= 0) {
        h.x += h.rutschX * dt;
        h.z += h.rutschZ * dt;
        loese(w, h, true);
      }
    }
    h.rich = Math.atan2(h.rutschX, h.rutschZ);
    for (const e of [...gegner(w, h.team, true)]) {
      if (h.rutschGetroffen.includes(e.id) || abstand(h.x, h.z, e.x, e.z) > 1.3 + e.r) continue;
      h.rutschGetroffen.push(e.id);
      if (!trifft(w, e)) {
        h.rutschUhr = 0;
        break;
      }
      // Vasallen kegelt er um und rutscht weiter (halber Schaden); an Pinguin oder Monster ist Schluss.
      const gross = !istVasall(e);
      schade(w, e, h.rutschSchaden * (gross ? 1 : 0.5), h.id, 'zauber');
      if (!e.tot) betaeube(w, e, gross ? h.rutschStun : 0.3);
      if (gross) {
        melde(w, E.ring, e.x, e.z, 2.6, 3);
        h.rutschUhr = 0;
        break;
      }
    }
    // Vor einer Eiswand oder einem Turm bleibt er liegen: Es geht nicht weiter.
    h.bewegt = true;
    return;
  }

  // Wirkzeit: Er holt aus. Solange steht er (außer bei Fähigkeiten im Lauf) und greift nicht an.
  let holtAus = false;
  if (h.wirkPlatz >= 0) {
    const imLauf = faehigkeit(h, h.wirkPlatz)?.imLauf === true;
    holtAus = wirkSchritt(w, h, dt);
    if (holtAus && !imLauf) {
      h.ziel = -1;
      return;
    }
  }

  const e = h.eingabe;
  const laeuft = Math.hypot(e.bx, e.bz) > 0.15;
  // Angreifen: mit gehaltenem Knopf immer, sonst von selbst, sobald der Daumen den Stick loslässt.
  const ziel = holtAus ? null : e.angriff || !laeuft ? waehleZiel(w, h) : null;
  h.ziel = ziel?.id ?? -1;
  if (ziel) {
    const d = weite(h.x, h.z, ziel);
    dreheZu(h, ziel.x, ziel.z);
    if (d <= heldReichweite(h)) {
      if (h.angriffUhr <= 0) {
        h.angriffUhr = heldTakt(h);
        h.schlag = 0.25;
        // Auf Bauten nur 60 %: Türme sollen an den Wellen fallen, nicht an einem Pinguin, der allein davorsteht —
        // im ersten Probespiel hatte der Bot den äußeren Turm nach einer Minute halb abgetragen.
        // Der Kieselwurf trifft Bauten härter.
        const a = autoVon(h);
        const bau = istBau(ziel) ? 0.6 * (h.auto === 'erde' ? AUTO.erde.bauten : 1) : 1;
        const schaden = heldSchaden(h) * bau * (ziel.brennt > 0 ? KOMBO.angriffAufBrennend : 1);
        h.unsichtbar = 0;
        melde(w, E.schuss, h.x, h.z, h.id, autoNr(h.auto) + 1);
        // Im Nahkampf sitzt der Schlag sofort; alles andere fliegt und muss erst ankommen.
        if (a?.nah) grundTreffer(w, h.id, ziel, schaden);
        else schiesse(w, h, a?.geschoss ?? 'ball', { ziel: ziel.id, tempo: a?.tempo ?? 20, schaden });
      }
      return;
    }
    // Ziel knapp außer Reichweite: nachsetzen.
    if (!h.fern && !laeuft && h.wurzel <= 0) {
      const t = tempoVon(h, heldTempo(h)) * dt;
      h.x += Math.sin(h.rich) * t;
      h.z += Math.cos(h.rich) * t;
      loese(w, h, true);
      h.bewegt = true;
      return;
    }
  }
  if (laeuft && !h.fern && h.wurzel <= 0) {
    const l = Math.min(1, Math.hypot(e.bx, e.bz));
    const t = tempoVon(h, heldTempo(h)) * dt * l;
    const n = Math.hypot(e.bx, e.bz);
    h.x += (e.bx / n) * t;
    h.z += (e.bz / n) * t;
    h.rich = Math.atan2(e.bx, e.bz);
    loese(w, h, true);
    h.bewegt = true;
  }
}

// ---------------------------------------------------------------------------
// Vasallen
// ---------------------------------------------------------------------------

function welle(w: Welt): void {
  w.welle += 1;
  // Die Wellen werden mit der Zeit zäher und bringen öfter Belagerer mit: Türme wachsen nicht mit, also
  // kippt jede Runde irgendwann — gemessen mit zwei Bots blieb sie sonst an den inneren Türmen stehen.
  const zaeh = 1 + Math.min(3, w.zeit / 360) * 0.9;
  const belagerer = w.zeit < 120 ? (w.welle % 3 === 0 ? 1 : 0) : w.zeit < 240 ? (w.welle % 2 === 0 ? 1 : 0) : w.zeit < 360 ? 1 : 2;
  for (const team of [0, 1] as const) {
    for (const lane of [0, 1]) {
      const start = NEXUS[team];
      const typen: VasallTyp[] = ['nah', 'nah', 'nah', 'fern', ...Array.from({ length: belagerer }, () => 'belagerer' as const)];
      typen.forEach((typ, i) => {
        const v = VASALL[typ];
        const e = grund(w.naechsteId++, team, start.x + (lane === 0 ? -3 : 3) + (i % 2) * 0.8, start.z + (team === 0 ? 1 : -1) * (3 - i * 0.9), v.radius, Math.round(v.hp * zaeh));
        w.vasallen.push({ ...e, typ, lane, weg: 0, denkUhr: i * 0.07 });
      });
    }
  }
}

function vasallZiel(w: Welt, v: Vasall): number {
  let best = -1;
  let bestD = Infinity;
  for (const e of gegner(w, v.team, false)) {
    const d = abstand(v.x, v.z, e.x, e.z) - e.r;
    // Wer im Busch steht und nicht gesehen wird, den greifen auch Vasallen nicht an.
    if (d < SICHT && d < bestD && sieht(w, v.team, e)) {
      bestD = d;
      best = e.id;
    }
  }
  if (best >= 0) return best;
  // Eine gegnerische Eiswand direkt im Weg: kaputt schlagen, statt 30 Sekunden davor zu stehen.
  for (const m of w.mauern) if (m.team !== v.team && !m.tot && weite(v.x, v.z, m) < 1.6) return m.id;
  // Kein Gegner in Sicht: Bauten, die schon fallen dürfen.
  for (const t of w.tuerme) {
    if (t.team === v.team || !angreifbar(w, t)) continue;
    const d = abstand(v.x, v.z, t.x, t.z) - t.r;
    if (d < SICHT + 1.5 && d < bestD) {
      bestD = d;
      best = t.id;
    }
  }
  const n = w.nexus[1 - v.team]!;
  if (angreifbar(w, n) && abstand(v.x, v.z, n.x, n.z) - n.r < SICHT + 1.5) best = n.id;
  return best;
}

/** Ein Begleiter erscheint: `nr` zählt die Geschwister durch (Kreisbahn, erster Angriff versetzt). */
export function rufeBegleiter(w: Welt, h: Held, art: BegleiterArt, x: number, z: number, rang: number, nr = 0): Vasall {
  const k = BEGLEITER[art];
  const faktor = RANG_FAKTOR[Math.min(RANG_FAKTOR.length, Math.max(1, rang)) - 1]!;
  const e = grund(w.naechsteId++, h.team, x, z, k.radius, Math.round(k.hp * faktor));
  const v: Vasall = { ...e, typ: art, lane: 0, weg: 0, denkUhr: 0, herr: h.id, rest: k.dauer, kraft: k.schaden * faktor, phase: k.verhalten === 'kreist' ? (nr * Math.PI * 2) / 3 : art === 'krabbe' ? SCHLUEPFEN : 0 };
  v.rich = h.rich;
  v.angriffUhr = 0.3 + nr * 0.35;
  loese(w, v, false);
  w.vasallen.push(v);
  return v;
}

const BEGLEITER_HILFEN: Hilfen = {
  einheit,
  feinde: (w, team) => gegner(w, team, true),
  sieht: (w, team, e) => sieht(w, team, e),
  schade: (w, ziel, betrag, quelle) => schade(w, ziel, betrag, quelle),
  brenne: (_w, ziel, dps, dauer, quelle) => zuende(ziel, dps, dauer, quelle),
  heile: (_w, h, betrag) => {
    if (!h.tot) h.hp = Math.min(h.maxHp, h.hp + betrag);
  },
  wirf: (w, von, ziel, schaden) => void schiesse(w, von, 'schneewurf', { ziel: ziel.id, tempo: 13, schaden }),
  loese: (w, e) => loese(w, e, false),
  tempo: (e, grundTempo) => tempoVon(e, grundTempo),
  ende: (w, v) => {
    v.tot = true;
    v.hp = 0;
    melde(w, E.vasallTod, v.x, v.z, v.team, -1);
  },
};

function vasallSchritt(w: Welt, v: Vasall, dt: number): void {
  if (istBegleiterTyp(v.typ)) {
    begleiterSchritt(w, v, dt, BEGLEITER_HILFEN);
    return;
  }
  if (v.betaeubt > 0) return;
  const k = VASALL[v.typ];
  v.denkUhr -= dt;
  if (v.denkUhr <= 0) {
    v.denkUhr = 0.4;
    v.ziel = vasallZiel(w, v);
  }
  const ziel = einheit(w, v.ziel);
  if (ziel && !ziel.tot) {
    const d = weite(v.x, v.z, ziel);
    dreheZu(v, ziel.x, ziel.z);
    if (d <= k.reichweite) {
      if (v.angriffUhr <= 0) {
        v.angriffUhr = k.takt;
        v.schlag = 0.25;
        // Belagerer sind für Bauten da: dort zweieinhalbfach.
        // Mit der Zeit schlagen die Vasallen härter zu — auf Bauten stark, auf alles andere mäßig: Wer die Welle
        // spät noch allein wegräumen will, braucht dafür länger, und die Runde kippt.
        const s = k.schaden * (v.typ === 'belagerer' && istBau(ziel) ? 2.5 : 1) * (istBau(ziel) ? 1 + Math.min(4, w.zeit / 150) : 1 + Math.min(1.5, w.zeit / 400));
        if (v.typ === 'nah') schade(w, ziel, s, v.id);
        else schiesse(w, v, v.typ === 'fern' ? 'pfeil' : 'kugel', { ziel: ziel.id, tempo: 14, schaden: s });
      }
      return;
    }
    if (v.wurzel > 0) return;
    const t = tempoVon(v, k.tempo) * dt;
    v.x += Math.sin(v.rich) * t;
    v.z += Math.cos(v.rich) * t;
    loese(w, v, false);
    return;
  }
  v.ziel = -1;
  if (v.wurzel > 0) return;
  const weg = wegVon(v.team as Team, v.lane);
  const p = weg[Math.min(v.weg, weg.length - 1)]!;
  if (abstand(v.x, v.z, p.x, p.z) < 1.2 && v.weg < weg.length - 1) v.weg += 1;
  dreheZu(v, p.x, p.z);
  const t = tempoVon(v, k.tempo) * dt;
  v.x += Math.sin(v.rich) * t;
  v.z += Math.cos(v.rich) * t;
  loese(w, v, false);
}

/** Vasallen schieben sich auseinander, statt ineinander zu stehen. */
function entzerre(w: Welt): void {
  const v = w.vasallen;
  for (let i = 0; i < v.length; i += 1) {
    for (let j = i + 1; j < v.length; j += 1) {
      const a = v[i]!;
      const b = v[j]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      const soll = a.r + b.r;
      if (d >= soll || d < 1e-6) continue;
      // Möwen fliegen, der Schneemann steht: Die schiebt niemand, und sie schieben niemanden.
      if ((istBegleiterTyp(a.typ) && BEGLEITER[a.typ].verhalten !== 'folgt') || (istBegleiterTyp(b.typ) && BEGLEITER[b.typ].verhalten !== 'folgt')) continue;
      const s = (soll - d) / 2 / d;
      a.x -= dx * s;
      a.z -= dz * s;
      b.x += dx * s;
      b.z += dz * s;
    }
  }
}

// ---------------------------------------------------------------------------
// Türme und Dschungel
// ---------------------------------------------------------------------------

function turmSchritt(w: Welt, t: Turm): void {
  if (t.tot || t.angriffUhr > 0) return;
  const weit = TURM.reichweite;
  const inReichweite = (e: Einheit): boolean => !e.tot && abstand(t.x, t.z, e.x, e.z) - e.r <= weit;
  const feinde = w.helden.filter((h) => h.team !== t.team && inReichweite(h) && sieht(w, t.team, h)).sort((a, b) => abstand(t.x, t.z, a.x, a.z) - abstand(t.x, t.z, b.x, b.z));
  let ziel: Einheit | null = null;
  // Wer den eigenen Pinguin unter dem Turm angreift, zieht das Feuer auf sich.
  ziel = feinde.find((h) => h.turmZorn > 0) ?? null;
  if (!ziel) {
    const altes = einheit(w, t.ziel);
    if (altes && altes.team !== t.team && inReichweite(altes) && !istHeld(altes)) ziel = altes;
  }
  if (!ziel) {
    let bestD = Infinity;
    for (const v of w.vasallen) {
      if (v.team === t.team || !inReichweite(v)) continue;
      const d = abstand(t.x, t.z, v.x, v.z);
      if (d < bestD) {
        bestD = d;
        ziel = v;
      }
    }
  }
  if (!ziel) ziel = feinde[0] ?? null;
  if (!ziel) {
    t.ziel = -1;
    t.folge = 0;
    return;
  }
  if (t.ziel !== ziel.id) t.folge = 0;
  t.ziel = ziel.id;
  t.angriffUhr = TURM.takt;
  t.schlag = 0.25;
  // Auf Pinguine tut jeder weitere Schuss mehr weh: Unter dem Turm steht man nicht lange.
  const schaden = istHeld(ziel) ? (TURM.schaden + 10) * (1 + 0.3 * t.folge) : TURM.schaden;
  if (istHeld(ziel)) t.folge = Math.min(4, t.folge + 1);
  schiesse(w, t, 'frost', { ziel: ziel.id, tempo: 20, schaden });
  melde(w, E.schuss, t.x, t.z, t.id);
}

function monsterSchritt(w: Welt, m: Monster, dt: number): void {
  const k = MONSTER[m.typ];
  if (m.tot) {
    m.wiederUhr -= dt;
    if (m.wiederUhr <= 0) {
      m.tot = false;
      m.wiederUhr = 0;
      m.hp = m.maxHp;
      m.x = m.heimX;
      m.z = m.heimZ;
      m.ziel = -1;
      if (m.typ === 'drache') melde(w, E.drache, m.x, m.z);
    }
    return;
  }
  if (m.betaeubt > 0) return;
  const ziel = einheit(w, m.ziel);
  // Zu weit vom Lager gelockt oder Ziel weg: zurück und erholen.
  if (!ziel || ziel.tot || abstand(m.heimX, m.heimZ, ziel.x, ziel.z) > 10) {
    m.ziel = -1;
    const d = abstand(m.x, m.z, m.heimX, m.heimZ);
    if (d > 0.2) {
      dreheZu(m, m.heimX, m.heimZ);
      const t = Math.min(d, 5 * dt);
      m.x += Math.sin(m.rich) * t;
      m.z += Math.cos(m.rich) * t;
    }
    m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.2 * dt);
    return;
  }
  const d = abstand(m.x, m.z, ziel.x, ziel.z) - ziel.r;
  dreheZu(m, ziel.x, ziel.z);
  if (d <= k.reichweite) {
    if (m.angriffUhr <= 0) {
      m.angriffUhr = k.takt;
      m.schlag = 0.3;
      schade(w, ziel, k.schaden, m.id);
    }
    return;
  }
  if (m.wurzel > 0) return;
  const t = tempoVon(m, 4.2) * dt;
  m.x += Math.sin(m.rich) * t;
  m.z += Math.cos(m.rich) * t;
}

// ---------------------------------------------------------------------------
// Der Schritt
// ---------------------------------------------------------------------------

function uhren(e: Einheit, dt: number): void {
  e.geladen = Math.max(0, e.geladen - dt);
  e.gefroren = Math.max(0, e.gefroren - dt);
  e.brennt = Math.max(0, e.brennt - dt);
  e.stumm = Math.max(0, e.stumm - dt);
  e.schwach = Math.max(0, e.schwach - dt);
  e.wurzel = Math.max(0, e.wurzel - dt);
  e.wund = Math.max(0, e.wund - dt);
  e.kaltUhr = Math.max(0, e.kaltUhr - dt);
  if (e.kaltUhr <= 0) e.kalt = 0;
  e.angriffUhr = Math.max(0, e.angriffUhr - dt);
  e.betaeubt = Math.max(0, e.betaeubt - dt);
  e.langsam = Math.max(0, e.langsam - dt);
  e.schlag = Math.max(0, e.schlag - dt);
  e.treffer = Math.max(0, e.treffer - dt);
}

/** Die Welt um `dt` Sekunden weiterrechnen. Große `dt` werden in Scheiben geschnitten. */
export function schritt(w: Welt, dt: number): void {
  let rest = Math.min(dt, 0.25);
  while (rest > 1e-6) {
    const t = Math.min(rest, 1 / 30);
    rest -= t;
    einSchritt(w, t);
  }
}

function einSchritt(w: Welt, dt: number): void {
  if (w.ausgang) return;
  // Startwahl: Bis alle ihren Auto-Angriff haben (höchstens `START_WAHL` s), steht die Welt.
  if (startSchritt(w, dt)) return;
  w.zeit += dt;
  w.sichtUhr -= dt;
  if (w.sichtUhr <= 0) {
    // Zehnmal je Sekunde reicht: Niemand läuft in einer Zehntelsekunde aus dem Blick.
    w.sichtUhr = 0.1;
    rechneSicht(w);
  }
  if (w.zeit >= w.naechsteWelle) {
    w.naechsteWelle += WELLE_TAKT;
    welle(w);
  }
  for (const h of w.helden) {
    uhren(h, dt);
    brandSchritt(w, h, dt);
    heldSchritt(w, h, dt);
  }
  for (const v of w.vasallen) {
    uhren(v, dt);
    brandSchritt(w, v, dt);
    if (!v.tot) vasallSchritt(w, v, dt);
  }
  entzerre(w);
  for (const t of w.tuerme) {
    uhren(t, dt);
    turmSchritt(w, t);
  }
  for (const n of w.nexus) uhren(n, dt);
  for (const p of w.posten) uhren(p, dt);
  for (const m of w.monster) {
    uhren(m, dt);
    brandSchritt(w, m, dt);
    monsterSchritt(w, m, dt);
  }
  geschossSchritt(w, dt);
  felderSchritt(w, dt);
  w.vasallen = w.vasallen.filter((v) => !v.tot);
}

/** Zeit bis zur nächsten Welle — für die Anzeige. */
export const bisWelle = (w: Welt): number => Math.max(0, w.naechsteWelle - w.zeit);
