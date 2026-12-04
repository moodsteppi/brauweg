/**
 * Skat lernen — der Lernpfad (Robin, 03.12.2026: nach Doppelkopf und
 * Tafelrunde das dritte Spiel mit Tutorial).
 *
 * Fuenf Lektionen ohne Tisch, dann eine echte Runde gegen zwei Bots
 * (`uebung`, Server `lernpfad.ts`). Gebaut wie game-doppelkopf/src/lernen.ts.
 *
 * **Die Antworten rechnet die Engine aus.** Welche Karten man legen darf
 * (`legalCards`), wer den Stich bekommt (`winningIndex`), welcher Trumpf der
 * hoechste ist (`trumpStrength`), was eine Karte zaehlt (`augen`), wie viele
 * Truempfe es gibt (`trumpfLeiter`), was ein Spiel wert ist (`spitzen`,
 * `farbGrandWert`) und wie gereizt wird (`reizLeiter`, `naechsterReiz`).
 * Steht hier eine Zahl im Text, ist sie eingesetzt. `test/lernen.test.ts`
 * faellt, wenn eine Aufgabe dadurch keine eindeutige Antwort mehr hat.
 *
 * Die Lektionen gehen von den Standardregeln aus (`DEFAULT_RULESET`): ohne
 * Saechsische Spitze, ohne Patrouillen — genau das findet ein Anfaenger am
 * Uebungstisch vor. Mitspieler wie im Doppelkopf-Pfad: Ole links, Mia rechts.
 */

import { type Card, DECK_SIZE, type Rank, type Suit, augen, createDeck, sumAugen } from './cards.js';
import { type GameType, isTrump, legalCards, trumpStrength, winningIndex } from './order.js';
import { farbGrandWert, grundwert, naechsterReiz, reizLeiter, spitzen, trumpfLeiter } from './spielwert.js';

// ---------------------------------------------------------------------------
// Form — dieselbe wie im Doppelkopf-Pfad
// ---------------------------------------------------------------------------

/** Sitz 0 bist du. Skat sitzt zu dritt; die Namen sind die des Doppelkopf-Pfads. */
export const SKAT_LERN_NAMEN = ['Du', 'Ole', 'Mia'] as const;

export interface LernStichKarte {
  readonly sitz: number;
  readonly karte: Card;
}

export type LernSchritt =
  | { readonly art: 'erklaerung'; readonly titel: string; readonly text: string; readonly karten?: readonly Card[] }
  | {
      readonly art: 'waehlen';
      readonly titel: string;
      readonly text: string;
      readonly hand: readonly Card[];
      readonly stich: readonly LernStichKarte[];
      readonly richtig: readonly number[];
      readonly alle?: true;
      readonly hinweis: string;
      readonly merke: string;
    }
  | {
      readonly art: 'frage';
      readonly titel: string;
      readonly text: string;
      readonly karten?: readonly Card[];
      readonly stich?: readonly LernStichKarte[];
      readonly antworten: readonly string[];
      readonly richtig: number;
      readonly hinweis: string;
      readonly merke: string;
    };

export interface Lektion {
  readonly id: string;
  readonly titel: string;
  readonly kurz: string;
  readonly schritte: readonly LernSchritt[];
  readonly uebung?: true;
}

// ---------------------------------------------------------------------------
// Hilfen
// ---------------------------------------------------------------------------

/** Das Blatt der Engine: Jede Karte gibt es genau einmal, also auch jede Kennung. */
const BLATT = createDeck();

/** Mehr als die Haelfte aller Augen gewinnt — aus dem Blatt gerechnet, nicht abgetippt. */
const ZUM_SIEG = Math.floor(sumAugen(BLATT) / 2) + 1;

/** `k('HJ')` ist der Herz-Bube — die echte Karte aus dem Blatt. */
function k(kennung: string): Card {
  const suit = kennung[0] as Suit;
  const rank = kennung[1] as Rank;
  const karte = BLATT.find((c) => c.suit === suit && c.rank === rank);
  if (!karte || kennung.length !== 2) throw new Error(`Unbekannte Karte im Skat-Lernpfad: ${kennung}`);
  return karte;
}

function karten(...kennungen: string[]): Card[] {
  return kennungen.map(k);
}

const FARBE: Record<Suit, string> = { C: 'Kreuz', S: 'Pik', H: 'Herz', D: 'Karo' };
const RANG: Record<Rank, string> = {
  '7': 'Sieben',
  '8': 'Acht',
  '9': 'Neun',
  T: 'Zehn',
  J: 'Bube',
  Q: 'Dame',
  K: 'König',
  A: 'Ass',
};

export function skatKartenName(karte: Pick<Card, 'suit' | 'rank'>): string {
  return `${FARBE[karte.suit]}-${RANG[karte.rank]}`;
}

const farbspiel = (trump: Suit): GameType => ({ kind: 'suit', trump });
const GRAND: GameType = { kind: 'grand' };

/** Hand sortiert wie am Tisch: Truempfe vom staerksten abwaerts, dann Farben. */
function sortiert(hand: readonly Card[], gt: GameType): Card[] {
  const reihe = (c: Card): number =>
    isTrump(c, gt) ? 200 - trumpStrength(c, gt) : 300 + 'CSHD'.indexOf(c.suit) * 10 + 'ATKQJ987'.indexOf(c.rank);
  return [...hand].sort((a, b) => reihe(a) - reihe(b));
}

function stich(...gelegt: [number, string][]): LernStichKarte[] {
  return gelegt.map(([sitz, kennung]) => ({ sitz, karte: k(kennung) }));
}

function stichSieger(gelegt: readonly LernStichKarte[], gt: GameType): number {
  return gelegt[winningIndex(gelegt.map((g) => g.karte), gt)]!.sitz;
}

const ids = (liste: readonly Card[]): number[] => liste.map((c) => c.id);

function erklaerung(titel: string, text: string, gezeigt?: Card[]): LernSchritt {
  return gezeigt ? { art: 'erklaerung', titel, text, karten: gezeigt } : { art: 'erklaerung', titel, text };
}

/**
 * Eine Zahlenfrage. Die falschen Antworten liegen um die richtige herum,
 * aufsteigend sortiert, damit die Stelle nichts verraet.
 */
function frageZahl(
  titel: string,
  text: string,
  richtig: number,
  versuche: readonly number[],
  hinweis: string,
  merke: string,
  gezeigt?: Card[],
): LernSchritt {
  const werte = [...new Set([richtig, ...versuche.filter((v) => v >= 0)])].slice(0, 4).sort((a, b) => a - b);
  return {
    art: 'frage',
    titel,
    text,
    ...(gezeigt ? { karten: gezeigt } : {}),
    antworten: werte.map(String),
    richtig: werte.indexOf(richtig),
    hinweis,
    merke,
  };
}

/** Welche dieser Karten …? Genau eine muss passen. */
function frageKarte(
  titel: string,
  text: string,
  kandidaten: Card[],
  welche: (c: Card) => boolean,
  hinweis: string,
  merke: string,
): LernSchritt {
  const treffer = kandidaten.filter(welche);
  if (treffer.length !== 1) throw new Error(`Skat-Lernpfad: „${titel}" hat ${treffer.length} richtige Antworten`);
  return {
    art: 'frage',
    titel,
    text,
    karten: kandidaten,
    antworten: kandidaten.map(skatKartenName),
    richtig: kandidaten.indexOf(treffer[0]!),
    hinweis,
    merke,
  };
}

/** Den hoechsten Trumpf antippen — nach der Engine-Ordnung. */
function tippeHoechstenTrumpf(text: string, hand: Card[], gt: GameType, hinweis: string, merke: string): LernSchritt {
  const sortierteHand = sortiert(hand, gt);
  const truempfe = sortierteHand.filter((c) => isTrump(c, gt));
  const hoechster = truempfe.reduce((a, b) => (trumpStrength(b, gt) > trumpStrength(a, gt) ? b : a));
  return { art: 'waehlen', titel: 'Der höchste Trumpf', text, hand: sortierteHand, stich: [], richtig: [hoechster.id], hinweis, merke };
}

function legeErlaubt(text: string, hand: Card[], gelegt: LernStichKarte[], gt: GameType, hinweis: string, merke: string): LernSchritt {
  const sortierteHand = sortiert(hand, gt);
  const darf = ids(legalCards(sortierteHand, gelegt.map((g) => g.karte), gt));
  return {
    art: 'waehlen',
    titel: 'Was darfst du legen?',
    text: `${text} ${darf.length === 1 ? 'Tippe sie an.' : 'Tippe alle an, die erlaubt sind.'}`,
    hand: sortierteHand,
    stich: gelegt,
    richtig: darf,
    ...(darf.length > 1 ? { alle: true as const } : {}),
    hinweis,
    merke,
  };
}

function legeStechend(text: string, hand: Card[], gelegt: LernStichKarte[], gt: GameType, hinweis: string, merke: string): LernSchritt {
  const sortierteHand = sortiert(hand, gt);
  const darf = legalCards(sortierteHand, gelegt.map((g) => g.karte), gt);
  const holt = darf.filter((karte) => stichSieger([...gelegt, { sitz: 0, karte }], gt) === 0);
  if (holt.length === 0) throw new Error('Skat-Lernpfad: kein Stich zu holen');
  return { art: 'waehlen', titel: 'Hol dir den Stich', text, hand: sortierteHand, stich: gelegt, richtig: ids(holt), hinweis, merke };
}

function frageSieger(text: string, gelegt: LernStichKarte[], gt: GameType, hinweis: string, merke: string): LernSchritt {
  const sieger = stichSieger(gelegt, gt);
  return {
    art: 'frage',
    titel: 'Wer bekommt den Stich?',
    text,
    stich: gelegt,
    antworten: gelegt.map((g) => SKAT_LERN_NAMEN[g.sitz]!),
    richtig: gelegt.findIndex((g) => g.sitz === sieger),
    hinweis,
    merke,
  };
}

/** Spielwert eines Farb- oder Grandspiels ohne Hand, Schneider und Co. */
function einfacherWert(hand: readonly Card[], gt: GameType): { spitzen: number; wert: number } {
  const n = spitzen(hand, gt, BLATT);
  const wert = farbGrandWert(gt, { spitzenN: n, hand: false, schneider: false, schneiderAngesagt: false, schwarz: false, schwarzAngesagt: false, ouvert: false });
  return { spitzen: n, wert };
}

/**
 * Schmieren: Der Partner (`partner`) holt den Stich schon; richtig ist jede
 * erlaubte Fehlfarben-Karte mit den meisten Augen, die ihm den Stich laesst.
 * Truempfe zaehlen nicht — die braucht man spaeter zum Stechen.
 */
function legeSchmieren(
  text: string,
  hand: Card[],
  gelegt: LernStichKarte[],
  partner: number,
  gt: GameType,
  hinweis: string,
  merke: string,
): LernSchritt {
  const sortierteHand = sortiert(hand, gt);
  const darf = legalCards(sortierteHand, gelegt.map((g) => g.karte), gt).filter(
    (karte) => !isTrump(karte, gt) && stichSieger([...gelegt, { sitz: 0, karte }], gt) === partner,
  );
  const meiste = Math.max(...darf.map(augen));
  const richtig = darf.filter((c) => augen(c) === meiste);
  if (darf.length === 0 || meiste === 0) throw new Error('Skat-Lernpfad: nichts zu schmieren');
  return { art: 'waehlen', titel: 'Schmieren', text, hand: sortierteHand, stich: gelegt, richtig: ids(richtig), hinweis, merke };
}

/** Ole bietet mehr, als dein Spiel wert ist: weiter oder passen? */
function frageUeberreizen(wert: number, gebot: number): LernSchritt {
  const mitgehen = gebot <= wert;
  return {
    art: 'frage',
    titel: 'Nicht überreizen',
    text: `Dein bestes Spiel ist ${wert} wert. Ole reizt ${gebot}. Gehst du mit?`,
    antworten: ['Ja, mitgehen', 'Nein, passen'],
    richtig: mitgehen ? 0 : 1,
    hinweis: 'Wer mehr reizt, als sein Spiel am Ende wert ist, hat verloren — egal wie viele Augen er holt.',
    merke: mitgehen
      ? `Mitgehen: ${gebot} bekommst du mit deinem Spiel noch zusammen.`
      : `Passen: ${gebot} ist mehr als ${wert}. Überreizt ist verloren, auch mit ${ZUM_SIEG} Augen.`,
  };
}

// ---------------------------------------------------------------------------
// Die Lektionen
// ---------------------------------------------------------------------------

function lektionKarten(): Lektion {
  const alle = sumAugen(BLATT);
  const zumSieg = ZUM_SIEG;
  const reihe = karten('CA', 'CT', 'CK', 'CQ', 'CJ', 'C9', 'C8', 'C7');
  const zaehler = reihe.filter((c) => augen(c) > 0);
  // Ein Stich hat drei Karten — jeder legt eine.
  const stapel = karten('HA', 'ST', 'DK');
  return {
    id: 'karten',
    titel: 'Karten & Augen',
    kurz: 'Das Blatt und was die Karten zählen',
    schritte: [
      erklaerung(
        'Das Blatt',
        `Skat spielt man zu dritt mit ${DECK_SIZE} Karten: vier Farben — Kreuz, Pik, Herz, Karo — und in jeder Farbe Ass, Zehn, König, Dame, Bube, Neun, Acht, Sieben. Jeder bekommt zehn, zwei liegen verdeckt als „Skat" in der Mitte.`,
        reihe,
      ),
      erklaerung(
        'Augen',
        `Am Ende zählen die Augen in den Stichen: ${zaehler.map((c) => `${RANG[c.rank]} ${augen(c)}`).join(', ')}. Neun, Acht und Sieben zählen nichts.`,
        zaehler,
      ),
      frageZahl(
        'Die Zehn',
        'Wie viele Augen zählt eine Zehn?',
        augen(k('HT')),
        [augen(k('HK')), 1, augen(k('HA'))],
        'Sie ist die zweitwertvollste Karte — direkt nach dem Ass.',
        `${augen(k('HT'))} Augen. Ass und Zehn sind die dicken Brocken.`,
        [k('HT')],
      ),
      frageZahl(
        'Augen zählen',
        'Wie viele Augen sind in diesem Stich?',
        sumAugen(stapel),
        [sumAugen(stapel) - 4, sumAugen(stapel) + 7, sumAugen(stapel) - 10],
        'Ass 11, Zehn 10, König 4.',
        `${sumAugen(stapel)} Augen — ein fetter Stich.`,
        stapel,
      ),
      frageZahl(
        'Gewinnen',
        `Im ganzen Spiel stecken ${alle} Augen. Wie viele braucht der Alleinspieler in einem Farbspiel oder Grand zum Gewinnen?`,
        zumSieg,
        [zumSieg - 1, 90, 100],
        'Mehr als die Hälfte.',
        `${zumSieg}: Mit ${zumSieg - 1} gegen ${alle - (zumSieg - 1)} hätte er schon verloren. (Im Nullspiel zählen keine Augen — da darf er gar keinen Stich bekommen.)`,
      ),
    ],
  };
}

function lektionTrumpf(): Lektion {
  const herz = farbspiel('H');
  const imFarbspiel = trumpfLeiter(herz, BLATT).length;
  const imGrand = trumpfLeiter(GRAND, BLATT).length;
  const buben = trumpfLeiter(GRAND, BLATT);
  return {
    id: 'trumpf',
    titel: 'Buben & Trumpf',
    kurz: 'Welche Karten stechen alles',
    schritte: [
      erklaerung(
        'Die Buben',
        `In Farbspiel und Grand sind die vier Buben immer Trumpf — der höchste ist der Kreuz-Bube, dann Pik, Herz, Karo. (Nur das Nullspiel kennt keinen Trumpf; das lernst du später.)`,
        buben,
      ),
      erklaerung(
        'Farbspiel',
        `Der Alleinspieler sagt eine Trumpffarbe an, zum Beispiel Herz. Dann sind alle Herz-Karten Trumpf, unter den Buben: Ass, Zehn, König, Dame, Neun, Acht, Sieben.`,
        trumpfLeiter(herz, BLATT),
      ),
      frageZahl(
        'Wie viele Trümpfe?',
        'Wie viele Trümpfe gibt es in einem Farbspiel?',
        imFarbspiel,
        [imFarbspiel - 4, 8, imFarbspiel + 1],
        'Vier Buben plus alle Karten der Trumpffarbe — ohne deren Buben.',
        `${imFarbspiel}: vier Buben und sieben Karten der Farbe.`,
      ),
      tippeHoechstenTrumpf(
        'Herz ist Trumpf. Tippe deinen höchsten Trumpf.',
        karten('HA', 'SJ', 'DJ', 'CA', 'HT'),
        herz,
        'Buben schlagen jedes Ass — und unter den Buben zählt die Farbe.',
        'Der Pik-Bube: Nur der Kreuz-Bube wäre noch höher.',
      ),
      frageZahl(
        'Grand',
        'Im Grand ist keine Farbe Trumpf. Wie viele Trümpfe gibt es dann?',
        imGrand,
        [0, imGrand + 7, imGrand + 1],
        'Was ist immer Trumpf?',
        `${imGrand} — nur die Buben. Deshalb braucht ein Grand viele Buben oder lange Farben mit Assen.`,
      ),
    ],
  };
}

function lektionBedienen(): Lektion {
  const kreuz = farbspiel('C');
  const herz = farbspiel('H');
  return {
    id: 'bedienen',
    titel: 'Bedienen & Stiche',
    kurz: 'Was du legen musst und wer den Stich bekommt',
    schritte: [
      erklaerung(
        'Bedienen',
        'Wer ausspielt, gibt die Farbe vor. Hast du die Farbe, musst du sie legen. Hast du sie nicht, darfst du jede Karte legen — auch einen Trumpf, der sticht.',
      ),
      legeErlaubt(
        'Kreuz ist Trumpf. Ole spielt das Pik-Ass aus. Welche Karten darfst du legen?',
        karten('S7', 'SJ', 'SK', 'HA', 'CT'),
        stich([1, 'SA']),
        kreuz,
        'Der Pik-Bube sieht aus wie Pik — ist aber Trumpf.',
        'Pik-König und Pik-Sieben. Der Pik-Bube gehört zu den Trümpfen, nicht zu Pik.',
      ),
      legeErlaubt(
        'Herz ist Trumpf. Ole spielt den Karo-Buben aus — das ist Trumpf. Was darfst du legen?',
        karten('CJ', 'H7', 'DA', 'D9', 'SK'),
        stich([1, 'DJ']),
        herz,
        'Trumpf wird mit Trumpf bedient: Buben und Herz.',
        'Kreuz-Bube und Herz-Sieben — beides Trumpf.',
      ),
      legeStechend(
        'Herz ist Trumpf. Ole spielt Karo-Ass, Mia legt Karo dazu. Du hast kein Karo. Hol dir den Stich!',
        karten('H7', 'SA', 'ST', 'C9'),
        stich([1, 'DA'], [2, 'D8']),
        herz,
        'Ohne Karo darfst du stechen — womit?',
        'Mit der kleinsten Herz-Karte: Jeder Trumpf schlägt das Ass einer anderen Farbe.',
      ),
      frageSieger(
        'Pik ist Trumpf. Ole spielt Kreuz-Zehn, Mia legt Kreuz-Ass, du wirfst die Pik-Sieben ab. Wer bekommt den Stich?',
        stich([1, 'CT'], [2, 'CA'], [0, 'S7']),
        farbspiel('S'),
        'Eine der Karten ist Trumpf.',
        'Du: Selbst die kleinste Trumpfkarte sticht das Ass.',
      ),
      frageSieger(
        'Grand. Ole spielt Herz-Ass, Mia legt den Karo-Buben, du die Herz-Zehn. Wer bekommt den Stich?',
        stich([1, 'HA'], [2, 'DJ'], [0, 'HT']),
        GRAND,
        'Im Grand sind nur die Buben Trumpf.',
        'Mia: Auch der kleinste Bube sticht im Grand jedes Ass.',
      ),
    ],
  };
}

function lektionReizen(): Lektion {
  const herz = farbspiel('H');
  const pik = farbspiel('S');
  const handMit = karten('CJ', 'HJ', 'HA', 'HK', 'H9', 'SA', 'ST', 'D7', 'C8', 'D9');
  const handOhne = karten('DJ', 'SA', 'ST', 'SK', 'S9', 'S8', 'HA', 'C7', 'D8', 'CK');
  const mit = einfacherWert(handMit, herz);
  const ohne = einfacherWert(handOhne, pik);
  const leiter = reizLeiter();
  const erstes = leiter[0]!;
  const zweites = naechsterReiz(erstes)!;
  const grundwerte = (['D', 'H', 'S', 'C'] as Suit[]).map((s) => `${FARBE[s]} ${grundwert(farbspiel(s))}`);
  return {
    id: 'reizen',
    titel: 'Reizen & Spielwert',
    kurz: 'Wer spielt — und wie viel das Spiel wert ist',
    schritte: [
      erklaerung(
        'Wer spielt allein?',
        'Vor jedem Spiel wird gereizt: Wer die höchste Zahl bietet, spielt allein gegen die beiden anderen. Er darf den Skat aufnehmen, zwei Karten wieder weglegen („drücken") und sagt dann an, was Trumpf ist.',
      ),
      erklaerung(
        'Sagen und hören',
        'Mittelhand bietet zuerst. Vorhand kann den Wert halten oder passen. Wer von beiden bleibt, hört anschließend das Gebot von Hinterhand. Wer passt, steigt für dieses Spiel aus dem Reizen aus.',
      ),
      { art: 'frage', titel: 'Du bist Vorhand', text: 'Mittelhand sagt 18. Dein geplantes Spiel ist 20 wert. Wie bleibst du im Reizen?', antworten: ['Selbst 22 bieten', 'Die 18 halten', 'Passen'], richtig: 1, hinweis: 'Als Vorhand hörst du den Wert und entscheidest, ob du ihn hältst.', merke: 'Du hältst 18. Mittelhand kann weiterbieten oder passen.' },
      { art: 'frage', titel: 'Deine Grenze', text: 'Du hast auch 20 gehalten. Jetzt sagt Mittelhand 22. Dein Spiel kann höchstens 20 wert sein. Was tust du?', antworten: ['22 halten', 'Wieder 18 sagen', 'Passen'], richtig: 2, hinweis: 'Ein gehaltenes Gebot ist genauso bindend wie ein gesprochenes.', merke: 'Du passt. Jetzt darf Hinterhand gegen Mittelhand reizen.' },
      erklaerung(
        'Grundwert',
        `Jede Spielart hat einen Grundwert: ${grundwerte.join(', ')}, Grand ${grundwert(GRAND)}. Der Spielwert ist der Grundwert mal der Spitzen plus eins.`,
      ),
      erklaerung(
        'Spitzen',
        'Spitzen zählt man von oben, ab dem Kreuz-Buben: Hast du ihn, spielst du „mit" so vielen Trümpfen, wie du ohne Lücke von oben hast. Hast du ihn nicht, spielst du „ohne" so viele, wie dir von oben fehlen. Gezählt wird mit dem Skat: Die zwei Karten darin gehören dazu.',
      ),
      frageZahl(
        'Mit einem',
        'Du spielst Herz. Mit dem Skat hast du den Kreuz-Buben, aber nicht den Pik-Buben. Was ist dein Spiel wert?',
        mit.wert,
        [mit.wert - grundwert(herz), mit.wert + grundwert(herz), mit.wert + 2 * grundwert(herz)],
        `Mit ${mit.spitzen}, Spiel ${mit.spitzen + 1} — mal den Grundwert von Herz.`,
        `${mit.wert}: mit ${mit.spitzen}, Spiel ${mit.spitzen + 1}, mal ${grundwert(herz)}.`,
        handMit,
      ),
      frageZahl(
        'Ohne drei',
        'Du spielst Pik. Auch mit dem Skat hast du nur den Karo-Buben. Was ist dein Spiel wert?',
        ohne.wert,
        [ohne.wert - grundwert(pik), grundwert(pik) * 2, ohne.wert + grundwert(pik)],
        'Kreuz-, Pik- und Herz-Bube fehlen dir von oben.',
        `${ohne.wert}: ohne ${ohne.spitzen}, Spiel ${ohne.spitzen + 1}, mal ${grundwert(pik)}.`,
        handOhne,
      ),
      frageZahl(
        'Das erste Gebot',
        'Was ist das kleinste Gebot beim Reizen?',
        erstes,
        [10, zweites, naechsterReiz(zweites)!],
        'Das kleinste Spiel: Karo mit oder ohne einem, Spiel zwei.',
        `${erstes} — Karo mal zwei. Danach geht es ${zweites}, ${naechsterReiz(zweites)}, … weiter.`,
      ),
      frageUeberreizen(mit.wert, naechsterReiz(mit.wert)!),
    ],
  };
}

function lektionKlug(): Lektion {
  const kreuz = farbspiel('C');
  return {
    id: 'spielen',
    titel: 'Klug spielen',
    kurz: 'Trumpf ziehen, Augen schmieren',
    schritte: [
      erklaerung(
        'Als Alleinspieler',
        'Spiel zuerst Trumpf aus: Dann müssen die Gegner ihre Trümpfe abgeben, und deine Asse kommen später sicher durch.',
      ),
      frageKarte(
        'Ausspielen',
        'Kreuz ist Trumpf, du spielst allein und hast diese Karten. Welche spielst du am besten zuerst aus?',
        karten('CJ', 'HA', 'S7'),
        (c) => c.suit === 'C' && c.rank === 'J',
        'Erst die Trümpfe der Gegner herausholen.',
        'Den Kreuz-Buben: Er gewinnt sicher, und die Gegner müssen Trumpf bedienen.',
      ),
      erklaerung(
        'Als Gegenspieler',
        'Ihr seid zu zweit gegen einen. Gewinnt dein Partner gerade den Stich, leg ihm Augen dazu — das heißt „schmieren".',
      ),
      legeSchmieren(
        'Kreuz ist Trumpf. Ole spielt allein und spielt die Karo-Sieben aus, Mia — deine Partnerin — sticht mit dem Karo-Ass. Du hast kein Karo. Was legst du dazu?',
        karten('HT', 'HA', 'S8', 'CJ'),
        stich([1, 'D7'], [2, 'DA']),
        2,
        kreuz,
        'Der Stich gehört schon euch — mach ihn so fett wie möglich, ohne einen Trumpf zu verschwenden.',
        'Das Herz-Ass: 11 Augen für euch. Den Kreuz-Buben hebst du dir auf.',
      ),
    ],
  };
}

function lektionErsteRunde(): Lektion {
  return {
    id: 'erste-runde',
    titel: 'Dein erstes Spiel',
    kurz: 'Ein ganzes Spiel gegen zwei freundliche Bots',
    uebung: true,
    schritte: [
      erklaerung(
        'Jetzt wird gespielt',
        'Du spielst ein Spiel gegen zwei Bots, die es dir nicht zu schwer machen. Beim Reizen darfst du jederzeit „weg" sagen. Die Karten, die du legen darfst, leuchten auf, und oben steht ein Tipp. Viel Glück!',
      ),
    ],
  };
}

export const LEKTIONEN: readonly Lektion[] = [
  lektionKarten(),
  lektionTrumpf(),
  lektionBedienen(),
  lektionReizen(),
  lektionKlug(),
  lektionErsteRunde(),
];

export function lektionVon(id: string): Lektion | null {
  return LEKTIONEN.find((lektion) => lektion.id === id) ?? null;
}

export const UEBUNGS_LEKTION = LEKTIONEN.find((lektion) => lektion.uebung)!.id;
