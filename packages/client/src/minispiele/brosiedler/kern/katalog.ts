/**
 * Brosiedler-Kern: die Kataloge (Waren, Stufen, Gebäude, Schiffe, Ziele) und
 * alle Stellschrauben an einer Stelle.
 *
 * Die Zahlen für Stufe 1–2 stammen unverändert aus der Wirtschafts-Probe
 * (`proben/brosiedler/wirtschaft/wirtschaft.ts`), dort sind sie mit Robin
 * abgestimmt. Stufe 3–4 sind nach demselben Muster weitergebaut: Ein Haus der
 * nächsten Stufe zahlt deutlich mehr, als seine neuen Ketten im Unterhalt
 * kosten, aber erst, wenn drei bis fünf Häuser an einer Kette hängen.
 *
 * Geld (29.11.2026): Beim Anspielen lagen nach zwei Stunden 25 650 Taler bei
 * +123/min in der Kasse, Geld war kein Engpass mehr. Seitdem: Unterhalt der
 * Werkstätten für Stufe 3–4 gut verdreifacht, Schiffe 12 und 30 statt 3 und
 * 8, Aufstieg zu Kaufleuten 500 und zum Adel 2 500 Taler, knappe Luxuswaren
 * beim Händler deutlich teurer (`LUXUSWAREN`), Bürgersteuer 4,5 statt 5.
 * Gemessen mit dem Bot „mittel“, der nur über `befehl` wirtschaftet
 * (`messung.test.ts`, Taler / Bewohner):
 *
 *   Partie            30 min       60 min        120 min
 *   Saat 7,  1 Bot    134 / 48     1 017 / 110   8 241 / 290  (vorher 36 055 / 382)
 *   Saat 13, 1 Bot     72 / 48       839 / 110   6 984 / 392
 *   Saat 21, 1 Bot    114 / 24       265 / 68    2 250 / 300
 *   Saat 13, 3 Bots   60–1 078      263–2 025    862–4 916    (vorher bis 32 744)
 *   Saat 21, 2 Bots   107–114 / 24  336–379      5 466 / 328 und 19 580 / 182
 *
 * Der Tiefststand der Kasse liegt bei 40–50 Talern: Zwischendurch heißt es
 * warten oder abwägen. Der eine Ausreißer (19 580) ist ein Bot, dessen
 * Heimat ab Minute 90 zugebaut ist (kein Lagerhausplatz, Lager 40/40) und
 * der darum nur noch sammelt — eine Schwäche der Bot-Platzwahl, keine der
 * Zahlen. Die späten Hebel allein ließen die Bots bei 7 000–19 000 Talern,
 * weil das Geld schon in der Bürgerstufe entsteht; deshalb die Bürgersteuer.
 *
 * Das Stocken ab drei Stunden (29.11.2026). Ein Bot „schwer“ auf Platz 0
 * (Saat 21, zwei Bots „mittel“, Kampf an, `demostand.test.ts`) stand ab
 * Minute 270 bei 942 Bewohnern (882 Bürger, 60 Kaufleute, kein Adel), 695
 * Gebäuden und +2 400 Talern je Minute: 180 000 nach vier, 477 000 nach sechs
 * Stunden. An den Zahlen dieser Datei lag es nicht, sondern an vier Dingen in
 * bots.ts, und alle vier hätten einen Menschen nur zum Teil getroffen:
 *
 *   1. Keine Wein- und keine Erzinsel. Die Karte hat beide nur zweimal, und
 *      `laesstMenschenPlatz` hielt sie für niemanden frei, weil auf Platz 0
 *      ein Bot saß. Ohne Wein und Werkzeug blieb die Kaufleute-Stufe
 *      gesperrt, 146 Bürgerhäuser warteten. Ein echter Mensch wäre geschützt
 *      gewesen; jetzt gilt Platz 0 immer als seiner.
 *   2. Die Heimat war voll — nicht zu klein (5 089 Felder), sondern zugebaut:
 *      147 Bürgerhäuser und über 600 Betriebe für ihre Ketten belegten jeden
 *      Block, für Brauerei und Kelterei war keiner mehr frei. Jetzt baut der
 *      Bot ab einer erreichbaren Stufe mit acht wartenden Häusern keine
 *      Hütten mehr, solange Geld da ist („erst aufsteigen, dann wachsen“), und
 *      setzt Verarbeiter auf die Kolonie ihres Rohstoffs (Kelterei zum
 *      Weinberg), wenn daheim kein Platz ist. Ein Mensch, der die Bürgerstadt
 *      bis an den Rand baut, fährt sich genauso fest; dafür sagen die
 *      Hinweise jetzt, was Kaufleute und Adel brauchen (`hinweise.ts`).
 *   3. Die Schiffe. Hopfen, Gold und Schmuck stauten sich auf den Kolonien,
 *      weil die Anteile je Schiff nur nach der Rate gingen. Jetzt zählt der
 *      Stau mit, und staut es sich, baut der Bot ein Schiff mehr (höchstens 20).
 *   4. Wirtshaus und Badehaus kamen erst, wenn ein Haus der Stufe sie
 *      vermisste — dann war kein Block mehr frei. Jetzt plant der Bot sie eine
 *      Stufe vorher, solange Geld da ist.
 *
 * Gleiche Partie danach (Taler / Bewohner, davon Kaufleute und Adel):
 *
 *   Minute   vorher                   nachher
 *   180       51 297 /  802 (24/0)     35 577 /   294 (72/0)
 *   240      180 549 /  924 (24/0)     48 632 /   518 (516/0)
 *   300      328 799 /  942 (60/0)     58 399 / 1 092 (708/360)
 *   360      477 555 /  942 (60/0)     55 205 / 1 452 (288/1 140)
 *
 * Nachher wächst die Stadt zwischen Minute 120 und 210 langsamer — der Bot
 * baut Ketten statt Hütten —, dafür steigt sie danach in zwei Stufen auf.
 * Allein mit dem Schutz aus Punkt 1 stiegen bei Minute 240 alle 116
 * wartenden Häuser zugleich zu Kaufleuten auf, Bier und Wein reichten für ein
 * Drittel, und weil daheim kein Platz für Brauereien war, blieb es dabei.
 *
 * Wohin das Geld jetzt geht: in den Aufstieg (500 Taler je Kaufmannshaus,
 * 2 500 je Stadtpalais — zwischen Minute 330 und 360 knapp 100 000) und in
 * den Unterhalt der späten Ketten (bei vollem Adel 4 800 Taler je Minute,
 * davon Brauereien 900, Keltereien 700, Goldschmiede 550, Kerzenzieher 490).
 * Ist alles Adel, steigt die Kasse wieder (+6 000 je Minute) — dann gibt es
 * nichts mehr zu kaufen. Dafür bräuchte es einen Prestigebau (neues Gebäude
 * mit Bildern, nicht ohne Robin). Ebenso offen: Hat ein Siedler keine
 * Wein- oder Erzinsel, bleibt er bei den Bürgern und spart (in derselben
 * Partie die Bots „mittel“: 382 000 und 467 000 Taler nach sechs Stunden).
 * Mehr Fruchtbarkeitsinseln in welt.ts änderten jede Karte, auch die schon
 * gespeicherter Spielstände, die beim Laden aus der Saat neu entstehen.
 *
 * Die Bots „mittel“ nach zwei Stunden (`messung.test.ts`, gleiche Partien
 * wie oben): Saat 7 8 956 / 314, Saat 13 6 350 / 298, Saat 21 1 289 / 252,
 * Saat 13 mit drei Bots 1 037–14 218, Saat 21 mit zwei 6 018 und 6 693 —
 * die Kasse bleibt knapp, der Tiefststand weiter bei 40–50 Talern, und bei
 * Saat 13 und 21 gibt es nach zwei Stunden schon die ersten Adligen.
 *
 * Die Ids der Gebäude sind verbindlich (docs/BROSIEDLER-UMSETZUNG.md), an
 * ihnen hängen die Bilder `public/brosiedler/geb/<id>-<r>.webp`.
 */

// ---------------------------------------------------------------------------
// Waren
// ---------------------------------------------------------------------------

export const WAREN = [
  'fisch',
  'obst',
  'most',
  'weizen',
  'mehl',
  'brot',
  'wolle',
  'kleidung',
  'hopfen',
  'bier',
  'trauben',
  'wein',
  'wachs',
  'kerzen',
  'gold',
  'schmuck',
  'holz',
  'bretter',
  'lehm',
  'ziegel',
  'erz',
  'eisen',
  'werkzeug',
  'sand',
  'glas',
] as const;
export type Ware = (typeof WAREN)[number];

export const WARENNAMEN: Record<Ware, string> = {
  fisch: 'Fisch',
  obst: 'Obst',
  most: 'Most',
  weizen: 'Weizen',
  mehl: 'Mehl',
  brot: 'Brot',
  wolle: 'Wolle',
  kleidung: 'Kleidung',
  hopfen: 'Hopfen',
  bier: 'Bier',
  trauben: 'Trauben',
  wein: 'Wein',
  wachs: 'Wachs',
  kerzen: 'Kerzen',
  gold: 'Gold',
  schmuck: 'Schmuck',
  holz: 'Holz',
  bretter: 'Bretter',
  lehm: 'Lehm',
  ziegel: 'Ziegel',
  erz: 'Erz',
  eisen: 'Eisen',
  werkzeug: 'Werkzeug',
  sand: 'Sand',
  glas: 'Glas',
};

/** Was beim Bauen und Aufsteigen bezahlt wird (neben Talern). */
export const BAUSTOFFE = ['holz', 'bretter', 'ziegel', 'werkzeug', 'glas'] as const;
export type Baustoff = (typeof BAUSTOFFE)[number];

export type Kosten = { taler: number } & Partial<Record<Baustoff, number>>;

// ---------------------------------------------------------------------------
// Inseln
// ---------------------------------------------------------------------------

export const KLIMAS = ['nord', 'mitte', 'sued'] as const;
export type Klima = (typeof KLIMAS)[number];
export const KLIMANAMEN: Record<Klima, string> = { nord: 'Nord', mitte: 'Mitte', sued: 'Süd' };

/**
 * Was nur auf manchen Inseln wächst. Lehm steht mit drin, weil der Auftrag
 * sagt „die Startinsel hat immer … Lehm“ — das ergibt nur Sinn, wenn andere
 * Inseln keinen haben dürfen.
 */
export const FRUCHTBARKEITEN = ['obst', 'hopfen', 'wein', 'gold', 'erz', 'lehm'] as const;
export type Fruchtbarkeit = (typeof FRUCHTBARKEITEN)[number];
export const FRUCHTBARKEITSNAMEN: Record<Fruchtbarkeit, string> = {
  obst: 'Obst',
  hopfen: 'Hopfen',
  wein: 'Wein',
  gold: 'Gold',
  erz: 'Erz',
  lehm: 'Lehm',
};

export const INSELGROESSEN = ['klein', 'mittel', 'gross'] as const;
export type Inselgroesse = (typeof INSELGROESSEN)[number];
export const INSELGROESSENNAMEN: Record<Inselgroesse, string> = { klein: 'klein', mittel: 'mittel', gross: 'groß' };

/**
 * Böden. Auf der Karte steht je Feld nur der Index in diese Liste (ein Byte),
 * weil die Welt 256 × 256 Felder hat und ein Text je Feld den Speicher und
 * jedes Kopieren aufbläht.
 */
export const BOEDEN = ['wasser', 'strand', 'wiese', 'huegel', 'berg'] as const;
export type Boden = (typeof BOEDEN)[number];
export const WASSER = 0;
export const STRAND = 1;
export const WIESE = 2;
export const HUEGEL = 3;
export const BERG = 4;

// ---------------------------------------------------------------------------
// Stufen
// ---------------------------------------------------------------------------

export const STUFEN = ['bauern', 'buerger', 'kaufleute', 'adel'] as const;
export type Stufe = (typeof STUFEN)[number];
export const STUFENNAMEN: Record<Stufe, string> = {
  bauern: 'Bauern',
  buerger: 'Bürger',
  kaufleute: 'Kaufleute',
  adel: 'Adel',
};

export const DIENSTE = ['marktplatz', 'kapelle', 'wirtshaus', 'badehaus'] as const;
export type Dienst = (typeof DIENSTE)[number];
/** Bit je Dienst, so passt die Abdeckung eines Hauses in eine Zahl. */
export const DIENSTBIT: Record<Dienst, number> = { marktplatz: 1, kapelle: 2, wirtshaus: 4, badehaus: 8 };

export interface Stufenwerte {
  haus: GebaeudeId;
  bewohner: number;
  /** Taler je Bewohner und Minute bei voller Zufriedenheit. */
  steuer: number;
  /** Einheiten je Bewohner und Minute. Fehlt eine Ware, braucht die Stufe sie nicht. */
  verbrauch: Partial<Record<Ware, number>>;
  dienste: Dienst[];
  /** Was der Aufstieg IN diese Stufe kostet (aus dem Lager der Insel). */
  aufstieg: Partial<Record<Baustoff, number>>;
  /** Taler, die der Aufstieg IN diese Stufe zusätzlich kostet (aus der Kasse). */
  aufstiegTaler: number;
}

export const STUFENWERTE: Record<Stufe, Stufenwerte> = {
  // Stufe 1–2: Zahlen der Probe (bis auf die Bürgersteuer, siehe dort).
  bauern: {
    haus: 'huette',
    bewohner: 2,
    steuer: 3,
    verbrauch: { fisch: 0.12, most: 0.1 },
    dienste: ['marktplatz'],
    aufstieg: {},
    aufstiegTaler: 0,
  },
  // Die einzige Abweichung von der Probe: Bürger zahlen seit dem 29.11.2026
  // 4,5 statt 5 Taler je Kopf. Die späten Hebel allein (Kopf dieser Datei)
  // ließen die Bots nach zwei Stunden auf 7 000–19 000 Talern sitzen, weil
  // das Geld in der Bürgerstufe entsteht, lange bevor Stufe 3–4 kostet. Mit
  // 4 war der Anfang zäh (+1 Taler je Minute nach einer halben Stunde).
  buerger: {
    haus: 'fachwerkhaus',
    bewohner: 6,
    steuer: 4.5,
    verbrauch: { fisch: 0.08, most: 0.08, brot: 0.1, kleidung: 0.06 },
    dienste: ['marktplatz', 'kapelle'],
    aufstieg: { holz: 2, bretter: 4 },
    aufstiegTaler: 0,
  },
  // Stufe 3–4: weitergebaut. Ein Bürgerhaus zahlt 84 statt 27 Taler je
  // Minute; die Bier- und Weinkette (mit Wirtshaus) kostet seit dem
  // 29.11.2026 rund 60 im Unterhalt und trägt drei bis vier Häuser — es lohnt
  // sich weiter, aber nicht mehr nebenbei. Der Aufstieg kostet 500 Taler
  // (Rückfluss nach knapp zehn Minuten). Der Grundverbrauch sinkt je Kopf, sonst
  // fräßen zwölf Kaufleute die Fischer leer, die vorher sechs Bürger trugen.
  kaufleute: {
    haus: 'buergerhaus',
    bewohner: 12,
    steuer: 7,
    verbrauch: { fisch: 0.05, most: 0.05, brot: 0.08, kleidung: 0.05, bier: 0.05, wein: 0.04 },
    dienste: ['marktplatz', 'kapelle', 'wirtshaus'],
    aufstieg: { bretter: 4, ziegel: 4, werkzeug: 2 },
    // Ein Geldziel mitten im Spiel: Wer viele Häuser auf einmal aufsteigen
    // lassen will, muss dafür sparen (siehe Kopf).
    aufstiegTaler: 500,
  },
  adel: {
    haus: 'stadtpalais',
    bewohner: 20,
    steuer: 10,
    verbrauch: {
      fisch: 0.03,
      most: 0.03,
      brot: 0.06,
      kleidung: 0.05,
      bier: 0.04,
      wein: 0.05,
      kerzen: 0.04,
      schmuck: 0.025,
    },
    dienste: ['marktplatz', 'kapelle', 'wirtshaus', 'badehaus'],
    aufstieg: { ziegel: 6, werkzeug: 3, glas: 4 },
    // Das Stadtpalais ist die späte Verwendung für Geld (siehe Kopf): Es
    // zahlt 116 Taler je Minute mehr als das Bürgerhaus, der Aufstieg hat
    // sich also nach gut zwanzig Minuten bezahlt — aber er muss erst bezahlt werden.
    aufstiegTaler: 2500,
  },
};

/** Waren, die irgendeine Stufe verbraucht — der Rest sind Zwischenwaren und Baustoffe. */
export const ENDWAREN: Ware[] = WAREN.filter((w) => STUFEN.some((s) => (STUFENWERTE[s].verbrauch[w] ?? 0) > 0));

/** Bedürfnisse einer Stufe in fester Reihenfolge: erst Waren, dann Dienste. Bit i im Mangel-Feld eines Hauses ist Eintrag i. */
export function beduerfnisse(stufe: Stufe): { art: 'ware' | 'dienst'; id: Ware | Dienst; rate: number }[] {
  const w = STUFENWERTE[stufe];
  const liste: { art: 'ware' | 'dienst'; id: Ware | Dienst; rate: number }[] = [];
  for (const ware of WAREN) {
    const rate = w.verbrauch[ware] ?? 0;
    if (rate > 0) liste.push({ art: 'ware', id: ware, rate });
  }
  for (const d of w.dienste) liste.push({ art: 'dienst', id: d, rate: 0 });
  return liste;
}

// ---------------------------------------------------------------------------
// Gebäude
// ---------------------------------------------------------------------------

export const GEBAEUDE_IDS = [
  'huette',
  'fachwerkhaus',
  'buergerhaus',
  'stadtpalais',
  'kontor',
  'lagerhaus',
  'marktplatz',
  'kapelle',
  'wirtshaus',
  'badehaus',
  'holzfaeller',
  'fischer',
  'obstgarten',
  'schaffarm',
  'weizenfeld',
  'hopfengarten',
  'weinberg',
  'imkerei',
  'goldmine',
  'erzmine',
  'lehmgrube',
  'sandgrube',
  'mosterei',
  'muehle',
  'baeckerei',
  'weberei',
  'brauerei',
  'kelterei',
  'kerzenzieher',
  'goldschmied',
  'saegewerk',
  'ziegelei',
  'schmelze',
  'schmiede',
  'glashuette',
  'werft',
  'wachturm',
  'foerster',
] as const;
export type GebaeudeId = (typeof GEBAEUDE_IDS)[number];

export type Gruppe = 'wohnen' | 'oeffentlich' | 'rohstoff' | 'werkstatt' | 'hafen';
export const GRUPPENNAMEN: Record<Gruppe, string> = {
  wohnen: 'Wohnen',
  oeffentlich: 'Öffentlich',
  rohstoff: 'Rohstoffe',
  werkstatt: 'Werkstätten',
  hafen: 'Häfen und Wehr',
};

export interface Lage {
  /** Wasser muss an die Grundfläche grenzen. */
  ufer?: boolean;
  /** Ein Bergfeld muss an die Grundfläche grenzen; gebaut wird auch auf Hügeln. */
  berg?: boolean;
  /** Mindestens ein Feld der Grundfläche ist Strand. */
  strand?: boolean;
  /** So viele Bäume müssen in Reichweite stehen. */
  wald?: boolean;
  fruchtbarkeit?: Fruchtbarkeit;
}

export interface GebaeudeDef {
  id: GebaeudeId;
  name: string;
  gruppe: Gruppe;
  groesse: 1 | 2 | 3;
  kosten: Kosten;
  /** Taler je Minute, auch im Leerlauf (Probe: sonst lohnt Überbauen nie zu wenig). */
  unterhalt: number;
  /** Ab dieser Stufe (höchste je erreichte des Spielers) freigeschaltet. */
  stufe: Stufe;
  /** Wohnhäuser ab Stufe 2 entstehen nur durch Aufstieg. */
  baubar: boolean;
  lage: Lage;
  betrieb?: { ware: Ware; rohstoffe: Ware[]; takte: number };
  dienst?: { dienst: Dienst; reichweite: number };
  einfluss?: number;
  /**
   * Darf AUSSERHALB des eigenen Einflusses stehen, solange sein eigener
   * Einflusskreis an das bestehende Gebiet anschließt (`anschluss` in
   * bauen.ts). Robin, Testrunde 05.12.2026: Marktplatz und Lagerhaus sollen
   * „groß erweitern“, statt dass man sich Feld für Feld an den Rand schiebt.
   */
  ausdehnen?: boolean;
  /** Lagerplatz je Ware, den das Gebäude der Insel gibt. */
  lager?: number;
  haus?: Stufe;
  /** Förster: pflanzt alle `takte` Sekunden einen Baum im Umkreis `reichweite`. */
  foerster?: { reichweite: number; takte: number };
  /** Nur mit eingeschaltetem Kampf. */
  kampf?: boolean;
}

const k = (taler: number, holz = 0, bretter = 0, ziegel = 0, werkzeug = 0, glas = 0): Kosten => {
  const kosten: Kosten = { taler };
  if (holz) kosten.holz = holz;
  if (bretter) kosten.bretter = bretter;
  if (ziegel) kosten.ziegel = ziegel;
  if (werkzeug) kosten.werkzeug = werkzeug;
  if (glas) kosten.glas = glas;
  return kosten;
};

function betrieb(
  id: GebaeudeId,
  name: string,
  gruppe: Gruppe,
  ware: Ware,
  rohstoffe: Ware[],
  takte: number,
  unterhalt: number,
  kosten: Kosten,
  stufe: Stufe,
  lage: Lage = {},
): GebaeudeDef {
  return { id, name, gruppe, groesse: 2, kosten, unterhalt, stufe, baubar: true, lage, betrieb: { ware, rohstoffe, takte } };
}

const LISTE: GebaeudeDef[] = [
  // Wohnen. Die Hütte kostet wie in der Probe 30 Taler und 3 Holz.
  { id: 'huette', name: 'Hütte', gruppe: 'wohnen', groesse: 1, kosten: k(30, 3), unterhalt: 0, stufe: 'bauern', baubar: true, lage: {}, haus: 'bauern' },
  { id: 'fachwerkhaus', name: 'Fachwerkhaus', gruppe: 'wohnen', groesse: 1, kosten: k(0), unterhalt: 0, stufe: 'buerger', baubar: false, lage: {}, haus: 'buerger' },
  { id: 'buergerhaus', name: 'Bürgerhaus', gruppe: 'wohnen', groesse: 1, kosten: k(0), unterhalt: 0, stufe: 'kaufleute', baubar: false, lage: {}, haus: 'kaufleute' },
  { id: 'stadtpalais', name: 'Stadtpalais', gruppe: 'wohnen', groesse: 2, kosten: k(0), unterhalt: 0, stufe: 'adel', baubar: false, lage: {}, haus: 'adel' },

  // Öffentlich. Das Kontor kostet keinen Unterhalt: Es ist die Verwaltung,
  // und ein Unterhalt hier hätte die abgestimmte Probe-Bilanz verschoben.
  { id: 'kontor', name: 'Kontor', gruppe: 'oeffentlich', groesse: 3, kosten: k(300, 6, 6), unterhalt: 0, stufe: 'bauern', baubar: true, lage: { ufer: true }, einfluss: 20, lager: 40 },
  { id: 'lagerhaus', name: 'Lagerhaus', gruppe: 'oeffentlich', groesse: 2, kosten: k(80, 4, 2), unterhalt: 1, stufe: 'bauern', baubar: true, lage: {}, einfluss: 18, ausdehnen: true, lager: 30 },
  { id: 'marktplatz', name: 'Marktplatz', gruppe: 'oeffentlich', groesse: 3, kosten: k(100, 4, 2), unterhalt: 2.5, stufe: 'bauern', baubar: true, lage: {}, einfluss: 18, ausdehnen: true, dienst: { dienst: 'marktplatz', reichweite: 12 } },
  { id: 'kapelle', name: 'Kapelle', gruppe: 'oeffentlich', groesse: 2, kosten: k(150, 4, 5), unterhalt: 5, stufe: 'bauern', baubar: true, lage: {}, dienst: { dienst: 'kapelle', reichweite: 10 } },
  { id: 'wirtshaus', name: 'Wirtshaus', gruppe: 'oeffentlich', groesse: 2, kosten: k(250, 0, 6, 4), unterhalt: 8, stufe: 'buerger', baubar: true, lage: {}, dienst: { dienst: 'wirtshaus', reichweite: 10 } },
  { id: 'badehaus', name: 'Badehaus', gruppe: 'oeffentlich', groesse: 2, kosten: k(400, 0, 6, 6, 2, 4), unterhalt: 12, stufe: 'kaufleute', baubar: true, lage: {}, dienst: { dienst: 'badehaus', reichweite: 10 } },

  // Rohstoffe. Holzfäller und Sägewerk kosten keine Bretter (Probe: sonst
  // fährt sich die Insel fest — kein Brett ohne Sägewerk, kein Sägewerk ohne Brett).
  // Holzfäller seit dem Anspielen am 29.11.2026 alle 15 statt 20 s: Mit drei
  // Holz je Minute fraß ein Sägewerk (zwei) fast alles, und jede Hütte (drei
  // Holz) wartete eine Minute — die erste Viertelstunde war Warten auf Holz.
  betrieb('holzfaeller', 'Holzfäller', 'rohstoff', 'holz', [], 15, 1, k(30), 'bauern', { wald: true }),
  betrieb('fischer', 'Fischerhütte', 'rohstoff', 'fisch', [], 30, 2.5, k(60, 3, 2), 'bauern', { ufer: true }),
  betrieb('obstgarten', 'Obstgarten', 'rohstoff', 'obst', [], 30, 1.5, k(40, 2), 'bauern', { fruchtbarkeit: 'obst' }),
  betrieb('schaffarm', 'Schaffarm', 'rohstoff', 'wolle', [], 45, 2.5, k(50, 3, 1), 'bauern'),
  betrieb('weizenfeld', 'Weizenfeld', 'rohstoff', 'weizen', [], 40, 1.5, k(40, 2), 'bauern'),
  betrieb('hopfengarten', 'Hopfengarten', 'rohstoff', 'hopfen', [], 40, 2, k(60, 2, 2), 'buerger', { fruchtbarkeit: 'hopfen' }),
  betrieb('weinberg', 'Weinberg', 'rohstoff', 'trauben', [], 40, 2.5, k(80, 2, 2), 'buerger', { fruchtbarkeit: 'wein' }),
  betrieb('imkerei', 'Imkerei', 'rohstoff', 'wachs', [], 40, 2.5, k(150, 0, 4, 2, 1), 'kaufleute'),
  betrieb('goldmine', 'Goldmine', 'rohstoff', 'gold', [], 60, 8, k(300, 0, 6, 4, 3), 'kaufleute', { berg: true, fruchtbarkeit: 'gold' }),
  // Die Erzmine kostet kein Werkzeug: Werkzeug entsteht erst aus Erz.
  betrieb('erzmine', 'Erzmine', 'rohstoff', 'erz', [], 40, 4, k(120, 4, 4), 'buerger', { berg: true, fruchtbarkeit: 'erz' }),
  betrieb('lehmgrube', 'Lehmgrube', 'rohstoff', 'lehm', [], 30, 1.5, k(40, 2), 'bauern', { fruchtbarkeit: 'lehm' }),
  betrieb('sandgrube', 'Sandgrube', 'rohstoff', 'sand', [], 30, 1.5, k(60, 2, 2), 'kaufleute', { strand: true }),

  // Werkstätten. Stufe 1–2 wie in der Probe; die Brotkette ist schon für
  // Bauern frei, weil der Bauplan-Bot (und ein Spieler) sie vor den ersten
  // Bürgern baut.
  betrieb('mosterei', 'Mosterei', 'werkstatt', 'most', ['obst'], 30, 3, k(80, 2, 3), 'bauern'),
  betrieb('muehle', 'Mühle', 'werkstatt', 'mehl', ['weizen'], 20, 5, k(120, 3, 4), 'bauern'),
  betrieb('baeckerei', 'Bäckerei', 'werkstatt', 'brot', ['mehl'], 20, 5, k(100, 3, 4), 'bauern'),
  betrieb('weberei', 'Weberei', 'werkstatt', 'kleidung', ['wolle'], 30, 5.5, k(120, 3, 4), 'bauern'),
  // Die Werkstätten der Stufen 3–4 (Bier und Wein für Kaufleute, Kerzen und
  // Schmuck für den Adel, Glas) seit dem 29.11.2026 mit gut dem Dreifachen
  // an Unterhalt: Beim Anspielen lagen nach zwei Stunden 25 650 Taler in der
  // Kasse, Geld war kein Engpass mehr (Zahlen im Kopf dieser Datei).
  betrieb('brauerei', 'Brauerei', 'werkstatt', 'bier', ['hopfen', 'weizen'], 30, 25, k(200, 0, 6, 4), 'buerger'),
  betrieb('kelterei', 'Kelterei', 'werkstatt', 'wein', ['trauben'], 30, 22, k(200, 0, 6, 4), 'buerger'),
  betrieb('kerzenzieher', 'Kerzenzieher', 'werkstatt', 'kerzen', ['wachs'], 40, 35, k(300, 0, 4, 6, 2), 'kaufleute'),
  betrieb('goldschmied', 'Goldschmied', 'werkstatt', 'schmuck', ['gold'], 60, 50, k(500, 0, 4, 8, 4, 2), 'kaufleute'),
  betrieb('saegewerk', 'Sägewerk', 'werkstatt', 'bretter', ['holz'], 30, 2.5, k(60, 4), 'bauern'),
  // Die Ziegelei kommt mit den Bürgern: Ziegel braucht erst, was Bürger
  // freischalten (Wirtshaus, Brauerei, Aufstieg zu Kaufleuten).
  betrieb('ziegelei', 'Ziegelei', 'werkstatt', 'ziegel', ['lehm'], 30, 4, k(100, 2, 4), 'buerger'),
  betrieb('schmelze', 'Schmelze', 'werkstatt', 'eisen', ['erz', 'holz'], 40, 6, k(180, 0, 4, 6), 'buerger'),
  betrieb('schmiede', 'Schmiede', 'werkstatt', 'werkzeug', ['eisen'], 40, 7, k(200, 0, 4, 6), 'buerger'),
  betrieb('glashuette', 'Glashütte', 'werkstatt', 'glas', ['sand', 'holz'], 40, 25, k(250, 0, 4, 6, 2), 'kaufleute'),

  { id: 'werft', name: 'Werft', gruppe: 'hafen', groesse: 3, kosten: k(300, 6, 10), unterhalt: 5, stufe: 'bauern', baubar: true, lage: { ufer: true } },
  // Der Förster ist die Antwort auf den Kahlschlag: Ohne ihn fällt ein
  // Holzfäller seinen Wald in einer Viertelstunde, der Nachwuchs allein
  // reicht nicht (siehe WERTE.wald). Mit vier Bäumen je Minute hält ein
  // Förster genau einen Holzfäller (vier je Minute) im Gleichgewicht.
  { id: 'foerster', name: 'Förster', gruppe: 'rohstoff', groesse: 1, kosten: k(40, 2), unterhalt: 1, stufe: 'bauern', baubar: true, lage: {}, foerster: { reichweite: 5, takte: 15 } },
  { id: 'wachturm', name: 'Wachturm', gruppe: 'hafen', groesse: 1, kosten: k(200, 0, 4, 6, 2), unterhalt: 4, stufe: 'kaufleute', baubar: true, lage: {}, kampf: true },
];

export const GEBAEUDE: Record<GebaeudeId, GebaeudeDef> = Object.fromEntries(LISTE.map((g) => [g.id, g])) as Record<
  GebaeudeId,
  GebaeudeDef
>;

/** Ist `id` eine eigene Gebäude-Id des Katalogs? Für alles, was von außen kommt (Befehl, Vorschau, Spielstand). */
export function istGebaeudeId(id: unknown): id is GebaeudeId {
  return typeof id === 'string' && Object.hasOwn(GEBAEUDE, id);
}

/** Welcher Betrieb stellt eine Ware her? Jede Ware hat genau einen. */
export const HERSTELLER: Record<Ware, GebaeudeId> = Object.fromEntries(
  LISTE.filter((g) => g.betrieb).map((g) => [g.betrieb!.ware, g.id]),
) as Record<Ware, GebaeudeId>;

/** Gebäude mit Lager: Hier holen und bringen Betriebe ihre Waren. */
export function istLager(id: GebaeudeId): boolean {
  return GEBAEUDE[id].lager !== undefined;
}

// ---------------------------------------------------------------------------
// Schiffe
// ---------------------------------------------------------------------------

export const SCHIFFSARTEN = ['handelsschiff', 'kriegsschiff', 'piratenschiff', 'haendlerschiff'] as const;
export type Schiffsart = (typeof SCHIFFSARTEN)[number];

/**
 * Tempo in Feldern je Sekunde. Auf der 256er-Karte liegen Inseln 60–150
 * Felder auseinander; schneller als in der ersten Fassung, damit eine
 * Handelsfahrt eher zwei Minuten als fünf dauert.
 */
export interface SchiffDef {
  name: string;
  kosten: Kosten;
  /** Sekunden in der Werft. */
  bauzeit: number;
  /** Felder je Sekunde. */
  tempo: number;
  laderaum: number;
  lebenspunkte: number;
  /** Schaden je Sekunde und Reichweite in Feldern; 0 = unbewaffnet. */
  schaden: number;
  reichweite: number;
  unterhalt: number;
  stufe: Stufe;
  kampf: boolean;
  /** Darf ein Spieler es in der Werft bauen? */
  baubar: boolean;
}

export const SCHIFFE: Record<Schiffsart, SchiffDef> = {
  // Unterhalt seit dem 29.11.2026 deutlich höher (3 → 12, 8 → 30): Eine
  // Flotte ist eine laufende Entscheidung, kein einmaliger Kauf.
  handelsschiff: { name: 'Handelsschiff', kosten: k(300, 6, 10), bauzeit: 60, tempo: 1.2, laderaum: 80, lebenspunkte: 60, schaden: 0, reichweite: 0, unterhalt: 12, stufe: 'bauern', kampf: false, baubar: true },
  kriegsschiff: { name: 'Kriegsschiff', kosten: k(800, 0, 12, 0, 4), bauzeit: 90, tempo: 1.5, laderaum: 0, lebenspunkte: 100, schaden: 2, reichweite: 5, unterhalt: 30, stufe: 'kaufleute', kampf: true, baubar: true },
  piratenschiff: { name: 'Piratenschiff', kosten: k(0), bauzeit: 0, tempo: 1.3, laderaum: 999, lebenspunkte: 60, schaden: 0, reichweite: 0, unterhalt: 0, stufe: 'bauern', kampf: true, baubar: false },
  haendlerschiff: { name: 'Fahrender Händler', kosten: k(0), bauzeit: 0, tempo: 2.0, laderaum: 0, lebenspunkte: 999, schaden: 0, reichweite: 0, unterhalt: 0, stufe: 'bauern', kampf: false, baubar: false },
};

// ---------------------------------------------------------------------------
// Stellschrauben
// ---------------------------------------------------------------------------

export const WERTE = {
  start: {
    // 1500 statt 1000 (Robin, Testrunde 05.12.2026: „anfangs etwas zu wenig Geld“).
    taler: 1500,
    /** Wie in der Probe: Ein kleiner Vorrat, damit die ersten Bauern nicht gleich hungern. */
    lager: { fisch: 6, most: 6, holz: 40, bretter: 20 } as Partial<Record<Ware, number>>,
  },
  /** Taler je neuem Straßenfeld. Klein, aber nicht null: Sonst pflastert ein Bot die Insel zu. */
  strasseKosten: 2,
  /** Bis zu dieser Weglänge arbeitet ein Betrieb voll, danach linear langsamer bis `wegMin`. */
  wegFrei: 10,
  wegAbfallBis: 40,
  wegMin: 0.5,
  /** Bäume in Reichweite, die ein Holzfäller beim Bauen mindestens braucht. */
  waldBaeume: 4,
  waldReichweite: 5,
  /**
   * Wald ist eine echte Ressource: Jedes Holz kostet einen Baum im Umkreis
   * des Holzfällers. Mit `voll` Bäumen in Reichweite arbeitet er voll, darunter
   * anteilig langsamer, ohne Baum steht er still. Bäume wachsen nach — auf
   * Wiese und Hügel neben mindestens `nachbarn` Bäumen —, aber langsam: Alle
   * `nachwuchsAlle` Sekunden werden `nachwuchsProben` Zufallsfelder der Karte
   * angesehen. Das ergibt grob einen Baum je Minute und Waldrand eines
   * Holzfällers, der drei fällt; ohne Förster wird es also licht.
   */
  wald: {
    voll: 10,
    nachwuchsAlle: 10,
    nachwuchsProben: 300,
    nachbarn: 2,
    /** Taler je Baum beim Befehl `aufforsten`. */
    pflanzKosten: 3,
  },
  aufstieg: {
    /** Anteil der Bedürfnisse (0–1), ab dem ein Haus als voll versorgt gilt. */
    versorgungsschwelle: 0.95,
    /** So viele Sekunden muss ein Haus voll versorgt sein. */
    dauer: 240,
    /** So viele Häuser einer Stufe dürfen auch bei gesperrtem Aufstieg entstehen (von Robin abgesegnet). */
    vorhut: 2,
  },
  zufriedenheit: {
    start: 0.6,
    anstieg: 0.25,
    abfall: 0.15,
    /** Steuer-Sockel (von Robin abgesegnet): ohne ihn eine Todesspirale aus Mangel und leerer Kasse. */
    steuerGrund: 0.4,
  },
  /** Stilllegen spart die Hälfte des Unterhalts — ganz kostenlos wäre Horten von Betrieben gratis. */
  stillgelegtUnterhalt: 0.5,
  /** Abreißen gibt die Hälfte der Baustoffe zurück, Taler nicht. */
  abrissErstattung: 0.5,
  /** Sekunden zum Laden und Löschen an einem Halt. */
  liegezeit: 5,
  kampf: {
    /** So viele Sekunden Dauerbeschuss braucht ein Kontor, bis es fällt. */
    kontorWiderstand: 120,
    /** Abbau des Beschusses je Sekunde ohne Treffer. */
    erholung: 0.5,
    /** Kriegsschiffe beschießen ein Kontor aus dieser Entfernung (Felder, Mitte zu Mitte). */
    angriffsweite: 5,
    wachturmReichweite: 6,
    wachturmSchaden: 3,
    piratenAb: 1200,
    piratenAbstandMin: 600,
    piratenAbstandMax: 900,
    piratenMax: 2,
    /** Nach so vielen Sekunden ziehen Piraten ab, mit oder ohne Beute. */
    piratenDauer: 420,
    /** Eine eroberte Insel greift kein Bot vor Ablauf dieser Sekunden wieder an. */
    inselSperre: 60 * 60,
    /** Nach einer eigenen Eroberung wartet ein Bot so lange bis zum nächsten Angriff. */
    botPause: 40 * 60,
    /** Zwischen zwei Eroberungen durch irgendeinen Bot liegen mindestens so viele Sekunden. */
    botAbstand: 25 * 60,
  },
  haendler: {
    /** Vorrat und Abnahme des Händlers je Ware; füllt sich langsam wieder auf. */
    menge: 30,
    nachfuellen: 20,
    /** Preise, wenn das Händlerschiff anlegt und die Aufträge abarbeitet. */
    kaufAufschlag: 1.25,
    verkaufAbschlag: 0.7,
    /** Sofort-Handel am Kontor, ohne auf das Schiff zu warten: deutlich teurer. */
    sofortKaufAufschlag: 2,
    sofortVerkaufAbschlag: 0.4,
    /** Knappe Luxuswaren (`LUXUSWAREN`): Einkauf beim Händler und sofort am Kontor. */
    luxusKaufAufschlag: 2.5,
    luxusSofortKaufAufschlag: 4,
    /** So lange liegt der Händler an einem Kontor. */
    liegezeit: 10,
  },
  /** Höchstens so viele Sekunden rechnet `nachrechnen` nach (Plan: 8 h). */
  nachrechnenMax: 8 * 3600,
};

/**
 * Wie weit ein Gebäude wirkt (Felder, Kreis um die Mitte der Grundfläche),
 * oder null: Dienste versorgen Häuser, der Förster pflanzt, der Holzfäller
 * fällt, der Wachturm schießt. Die Oberfläche zeichnet damit den Kreis beim
 * Bauen und Antippen — dieselbe Zahl, mit der der Kern rechnet.
 */
export function reichweiteVon(art: GebaeudeId): number | null {
  if (!istGebaeudeId(art)) return null;
  const def = GEBAEUDE[art];
  if (def.dienst) return def.dienst.reichweite;
  if (def.foerster) return def.foerster.reichweite;
  if (def.lage.wald) return WERTE.waldReichweite;
  if (art === 'wachturm') return WERTE.kampf.wachturmReichweite;
  return null;
}

/** Grundpreis je Ware beim fahrenden Händler. Kauf und Verkauf leiten sich ab. */
export const HAENDLERPREIS: Record<Ware, number> = {
  fisch: 6,
  obst: 3,
  most: 8,
  weizen: 3,
  mehl: 6,
  brot: 12,
  wolle: 4,
  kleidung: 16,
  hopfen: 5,
  bier: 20,
  trauben: 5,
  wein: 22,
  wachs: 8,
  kerzen: 30,
  gold: 20,
  schmuck: 60,
  holz: 4,
  bretter: 8,
  lehm: 3,
  ziegel: 10,
  erz: 6,
  eisen: 14,
  werkzeug: 25,
  sand: 3,
  glas: 20,
};

/**
 * Knappe Luxuswaren: Was nur auf manchen Inseln wächst (Hopfen, Trauben,
 * Gold) und die Endwaren der Stufen 3–4. Der Händler verkauft sie deutlich
 * teurer, damit der Zukauf eine Abwägung bleibt und keine eigene Kette
 * ersetzt. Nur der Einkauf: Ein höherer Grundpreis höbe auch den Erlös beim
 * Verkauf und machte den Händler zur Geldquelle.
 */
export const LUXUSWAREN: readonly Ware[] = ['hopfen', 'trauben', 'gold', 'bier', 'wein', 'kerzen', 'schmuck', 'glas'];
const istLuxus = (ware: Ware) => LUXUSWAREN.includes(ware);

export function kaufpreis(ware: Ware): number {
  return Math.ceil(HAENDLERPREIS[ware] * (istLuxus(ware) ? WERTE.haendler.luxusKaufAufschlag : WERTE.haendler.kaufAufschlag));
}
export function verkaufpreis(ware: Ware): number {
  return Math.floor(HAENDLERPREIS[ware] * WERTE.haendler.verkaufAbschlag);
}
export function sofortKaufpreis(ware: Ware): number {
  return Math.ceil(HAENDLERPREIS[ware] * (istLuxus(ware) ? WERTE.haendler.luxusSofortKaufAufschlag : WERTE.haendler.sofortKaufAufschlag));
}
export function sofortVerkaufpreis(ware: Ware): number {
  return Math.max(1, Math.floor(HAENDLERPREIS[ware] * WERTE.haendler.sofortVerkaufAbschlag));
}

// ---------------------------------------------------------------------------
// Bots
// ---------------------------------------------------------------------------

export const BOTSTAERKEN = ['leicht', 'mittel', 'schwer'] as const;
export type Botstaerke = (typeof BOTSTAERKEN)[number];
export const BOTSTAERKENAMEN: Record<Botstaerke, string> = { leicht: 'leicht', mittel: 'mittel', schwer: 'schwer' };

export interface Botwerte {
  /** Der Bot handelt alle so viele Sekunden einmal. */
  takt: number;
  marge: number;
  reserveHaus: number;
  reserveBetrieb: number;
  baustoffGrund: number;
  baustoffJeBewohner: number;
  vorgriff: number;
  /** Höchstens so viele Inseln außer der Heimat. */
  kolonien: number;
  /** Greift fremde Kontore an (nur „schwer“, Auftrag). */
  angriff: boolean;
}

export const BOTWERTE: Record<Botstaerke, Botwerte> = {
  // „mittel“ ist der Bauplan-Bot der Probe. „leicht“ denkt seltener und
  // dehnt sich kaum aus, „schwer“ denkt öfter, kolonisiert weiter und greift an.
  // „mittel“ seit dem 29.11.2026 mit drei Kolonien statt zwei: Mit zweien
  // gingen sie an Erz und Hopfen, und für Wein war nie Platz. Mehr als den
  // fairen Anteil an Inseln nimmt kein Bot (`fairerAnteil` in bots.ts).
  leicht: { takt: 20, marge: 1.1, reserveHaus: 400, reserveBetrieb: 60, baustoffGrund: 1, baustoffJeBewohner: 0.02, vorgriff: 1, kolonien: 1, angriff: false },
  mittel: { takt: 10, marge: 1.1, reserveHaus: 300, reserveBetrieb: 40, baustoffGrund: 1, baustoffJeBewohner: 0.02, vorgriff: 2, kolonien: 3, angriff: false },
  schwer: { takt: 6, marge: 1.15, reserveHaus: 250, reserveBetrieb: 40, baustoffGrund: 1.2, baustoffJeBewohner: 0.025, vorgriff: 3, kolonien: 4, angriff: true },
};

// ---------------------------------------------------------------------------
// Ziele (Meilensteine)
// ---------------------------------------------------------------------------

export const ZIELE = [
  { id: 'erste_huette', name: 'Die erste Hütte' },
  { id: 'bewohner_50', name: '50 Bewohner' },
  { id: 'erste_buerger', name: 'Die ersten Bürger' },
  { id: 'buerger_50', name: '50 Bürger' },
  { id: 'zweite_insel', name: 'Eine zweite Insel' },
  { id: 'erste_route', name: 'Die erste Handelsroute' },
  { id: 'bewohner_200', name: '200 Bewohner' },
  { id: 'erste_kaufleute', name: 'Die ersten Kaufleute' },
  { id: 'drei_inseln', name: 'Drei Inseln' },
  { id: 'bewohner_500', name: '500 Bewohner' },
  { id: 'erster_adel', name: 'Der erste Adel' },
  { id: 'taler_10000', name: '10 000 Taler in der Kasse' },
  { id: 'bewohner_1000', name: '1000 Bewohner' },
  { id: 'erste_eroberung', name: 'Ein fremdes Kontor erobert' },
  { id: 'piraten_versenkt', name: 'Ein Piratenschiff versenkt' },
] as const;
export type ZielId = (typeof ZIELE)[number]['id'];

// ---------------------------------------------------------------------------
// Gründe (feste Kennungen für die Übersetzung)
// ---------------------------------------------------------------------------

export const GRUENDE = {
  unbekannter_befehl: 'Diesen Befehl gibt es nicht.',
  ungueltig: 'Die Angaben passen nicht.',
  unbekannter_spieler: 'Diesen Spieler gibt es nicht.',
  unbekanntes_gebaeude: 'Dieses Gebäude gibt es nicht.',
  nur_durch_aufstieg: 'Dieses Haus entsteht nur durch Aufstieg.',
  stufe_fehlt: 'Dafür fehlt noch eine Bewohnerstufe.',
  kampf_aus: 'Kampf ist in diesem Spielstand abgeschaltet.',
  ausserhalb: 'Das liegt außerhalb der Karte.',
  kein_land: 'Dort ist kein Land einer einzigen Insel.',
  boden: 'Auf diesem Boden kann man das nicht bauen.',
  belegt: 'Dort steht schon etwas.',
  insel_frei: 'Diese Insel gehört niemandem: Zuerst ein Kontor bauen.',
  fremde_insel: 'Diese Insel gehört einem anderen Siedler.',
  kein_schiff: 'Für eine neue Insel braucht es ein Handelsschiff.',
  einfluss: 'Das liegt außerhalb des eigenen Einflussgebiets.',
  kein_ufer: 'Das muss am Wasser stehen.',
  kein_berg: 'Das muss an einem Berg stehen.',
  kein_strand: 'Das muss am Strand stehen.',
  kein_wald: 'In der Nähe steht zu wenig Wald.',
  fruchtbarkeit: 'Das wächst auf dieser Insel nicht.',
  taler: 'Es fehlen Taler.',
  baustoffe: 'Es fehlen Baustoffe im Lager der Insel.',
  nicht_eigen: 'Das gehört einem anderen.',
  nicht_gefunden: 'Das gibt es nicht (mehr).',
  keine_strasse: 'Dort kann keine Straße liegen.',
  keine_werft: 'Dafür braucht es eine eigene Werft.',
  werft_belegt: 'Die Werft baut gerade schon ein Schiff.',
  kein_kontor: 'Dort steht kein eigenes Kontor.',
  route_ungueltig: 'Diese Route geht so nicht.',
  kein_handelsschiff: 'Das kann nur ein Handelsschiff.',
  kein_kriegsschiff: 'Das kann nur ein Kriegsschiff.',
  kein_ziel: 'Dieses Ziel kann man nicht angreifen.',
  kein_wasser: 'Dort ist kein Wasser.',
  haendler_leer: 'Der Händler hat davon gerade nichts mehr.',
  haendler_satt: 'Der Händler nimmt davon gerade nichts mehr.',
  lager_leer: 'Davon ist zu wenig im Lager.',
  lager_voll: 'Das Lager ist voll.',
  kein_haus: 'Das ist kein Wohnhaus.',
  kein_betrieb: 'Das lässt sich nicht stilllegen.',
  kontor_letztes: 'Das letzte Kontor einer Insel lässt sich nicht abreißen.',
  kein_foerster: 'Dort pflanzt kein eigener Förster.',
  auftrag_ungueltig: 'Dieser Handelsauftrag geht so nicht.',
} as const;
export type Grund = keyof typeof GRUENDE;
