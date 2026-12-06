/**
 * Tafelrunde lernen — der Lernpfad (Robin, 03.12.2026: „wie für Doppelkopf so
 * ein Tutorial … auf Dauer für jedes Spiel").
 *
 * Fuenf Lektionen ohne Tisch, dann eine echte Partie gegen leichte Bots
 * (`uebung`, siehe Server `lernpfad.ts`). Aufgebaut wie der Doppelkopf-Pfad
 * (game-doppelkopf/src/lernen.ts): erklaeren, dann sofort eine Frage.
 *
 * **Die Antworten rechnet die Engine aus, nicht diese Datei.** Startleben,
 * Preise, Zins, wie viele Kopien verschmelzen, was ein Verkauf bringt, wie
 * viele Feldplaetze Runde 1 hat, ab wann eine Marke wirkt — alles kommt aus
 * `regeln.ts`, `katalog.ts` und `synergien.ts`. Steht eine Zahl im Text, ist
 * sie eingesetzt, nicht abgeschrieben: Als die Startleben am 28.11.2026 von 12
 * auf 16 gingen, waere eine abgetippte Lektion still falsch geworden.
 * `test/lernen.test.ts` faellt, wenn eine Frage dadurch zwei gleiche
 * Antworten bekaeme.
 *
 * Statt Spielkarten zeigt ein Schritt Recken (`einheiten`): Kennungen aus dem
 * Katalog, der Client legt das Portraet dazu.
 */

import {
  type EinheitId,
  MAX_STUFE,
  PREIS_JE_KOSTEN,
  VERSCHMELZ_ZAHL,
  einheit,
  erloes,
  kartenZahl,
  verschmelzBonus,
} from './katalog.js';
import {
  DEFAULT_REGELN,
  type TafelrundeRegeln,
  ZINS_MAX,
  ZINS_SCHRITT,
  feldplaetze,
  levelFuerRunde,
  serienBonus,
  zins,
} from './regeln.js';
import { synergie, zaehleMarken } from './synergien.js';

// ---------------------------------------------------------------------------
// Form — dieselbe wie im Doppelkopf-Pfad, nur ohne Karten
// ---------------------------------------------------------------------------

export type LernSchritt =
  /** Lesen und weiter. `einheiten` zeigt Recken zur Anschauung. */
  | {
      readonly art: 'erklaerung';
      readonly titel: string;
      readonly text: string;
      readonly einheiten?: readonly EinheitId[];
    }
  /** Eine von mehreren Antworten tippen. */
  | {
      readonly art: 'frage';
      readonly titel: string;
      readonly text: string;
      readonly einheiten?: readonly EinheitId[];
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
  /** Endet an einem echten Tisch (Server, `lernpfad.ts`). */
  readonly uebung?: true;
}

/**
 * Der Regelsatz am Uebungstisch: die Vorgabe, aber mit dem kleinsten
 * erlaubten Leben (kuerzere Partie) und doppelt so viel Zeit zum Ruesten —
 * wer zum ersten Mal spielt, liest noch die Einweisung, waehrend die Uhr
 * laeuft. Beides innerhalb der SCHRANKEN in regeln.ts, sonst lehnte der
 * Server den Tisch ab.
 */
export const UEBUNGS_REGELN: TafelrundeRegeln = {
  ...DEFAULT_REGELN,
  startLeben: 10,
  vorbereitungMs: 90_000,
};

// ---------------------------------------------------------------------------
// Hilfen
// ---------------------------------------------------------------------------

function erklaerung(titel: string, text: string, einheiten?: readonly EinheitId[]): LernSchritt {
  return einheiten ? { art: 'erklaerung', titel, text, einheiten } : { art: 'erklaerung', titel, text };
}

/**
 * Eine Frage. Die richtige Antwort steht nicht immer oben: Die Stelle haengt
 * fest am Fragetext (keine Uhr, kein Zufall — ein Modul hat keinen), damit
 * man nicht lernt, immer die erste zu tippen.
 */
function frage(
  titel: string,
  text: string,
  richtig: string | number,
  falsch: readonly (string | number)[],
  hinweis: string,
  merke: string,
  einheiten?: readonly EinheitId[],
): LernSchritt {
  const falsche = falsch.map(String);
  let summe = 0;
  for (const zeichen of text) summe = (summe * 31 + zeichen.charCodeAt(0)) % 9973;
  const stelle = summe % (falsche.length + 1);
  const antworten = [...falsche.slice(0, stelle), String(richtig), ...falsche.slice(stelle)];
  return {
    art: 'frage',
    titel,
    text,
    ...(einheiten ? { einheiten } : {}),
    antworten,
    richtig: stelle,
    hinweis,
    merke,
  };
}

/** Plausible falsche Zahlen um die richtige herum — nie die richtige selbst, nie negativ. */
function daneben(richtig: number, versuche: readonly number[]): number[] {
  const raus: number[] = [];
  for (const v of versuche) {
    if (v !== richtig && v >= 0 && !raus.includes(v)) raus.push(v);
    if (raus.length === 3) break;
  }
  return raus;
}

const name = (id: EinheitId): string => einheit(id).name;
const ZAHLWORT: Readonly<Record<number, string>> = { 2: 'zwei', 3: 'drei', 4: 'vier' };
/** Kleine Zahlen im Satz als Wort — „zwei gleiche Recken“ liest sich besser als „2“. */
const wort = (n: number): string => ZAHLWORT[n] ?? String(n);
const gold = (n: number): string => `${n} Gold`;

// ---------------------------------------------------------------------------
// Die Lektionen
// ---------------------------------------------------------------------------

function lektionZiel(): Lektion {
  const leben = DEFAULT_REGELN.startLeben;
  return {
    id: 'ziel',
    titel: 'Worum es geht',
    kurz: 'Truppe aufbauen, kämpfen lassen, übrig bleiben',
    schritte: [
      erklaerung(
        'Deine Truppe',
        'Jeder am Tisch führt eine Truppe aus Recken. Jede Runde hat zwei Teile: Erst rüstest du — Recken kaufen und aufstellen. Dann kämpft deine Truppe gegen die eines Gegners.',
        ['dorfwache', 'astschuetze', 'moosheiler'],
      ),
      erklaerung(
        'Der Kampf läuft von allein',
        'Im Kampf tippst du nichts an: Die Recken laufen los, greifen an und setzen ihre Fähigkeiten selbst ein. Gewonnen wird vorher — mit den richtigen Recken am richtigen Platz.',
      ),
      frage(
        'Leben',
        'Verlierst du einen Kampf, verlierst du Leben. Wer keine mehr hat, scheidet aus. Mit wie vielen Leben startest du?',
        leben,
        daneben(leben, [10, 20, 30, 100]),
        'Die Zahl steht oben neben deinem Namen.',
        `${leben} Leben — und der Letzte, der noch welche hat, gewinnt.`,
      ),
      frage(
        'Im Kampf',
        'Der Kampf beginnt. Was machst du jetzt?',
        'Zuschauen — die Recken kämpfen allein',
        ['Jeden Angriff antippen', 'Die Recken übers Feld ziehen', 'Würfeln, wer zuerst schlägt'],
        'Im Kampf steuerst du deine Recken nicht.',
        'Die Recken kämpfen selbst. Du kannst nebenbei schon im Laden stöbern.',
      ),
    ],
  };
}

function lektionLaden(): Lektion {
  const r = DEFAULT_REGELN;
  const wache = einheit('dorfwache');
  const zinsBeispiel = 27;
  const reich = 63;
  const einkommenReich = r.grundeinkommen + zins(reich);
  const deckel = ZINS_SCHRITT * ZINS_MAX;
  const preise = Object.values(PREIS_JE_KOSTEN);
  return {
    id: 'laden',
    titel: 'Gold & Laden',
    kurz: 'Was Recken kosten und woher das Gold kommt',
    schritte: [
      erklaerung(
        'Der Laden',
        `Unten liegen ${r.ladenPlaetze} Recken im Laden. Du startest mit ${gold(r.startGold)}. Ein Recke kostet ${preise.slice(0, -1).join(', ')} oder ${preise[preise.length - 1]} Gold — je seltener, desto teurer und stärker.`,
        ['dorfwache', 'grimmbart', 'drachenkind'],
      ),
      frage(
        'Preis',
        `Was kostet die ${wache.name}?`,
        gold(wache.preis),
        daneben(wache.preis, [wache.preis - 1, wache.preis + 1, wache.preis + 2, wache.preis + 3]).map(gold),
        'Die günstigsten Recken kosten am wenigsten — der Preis steht auf der Karte.',
        `${gold(wache.preis)}: Sie gehört zu den günstigsten Recken.`,
        ['dorfwache'],
      ),
      erklaerung(
        'Einkommen',
        `Nach jeder Runde bekommst du ${gold(r.grundeinkommen)}. Dazu Zins: Je ${ZINS_SCHRITT} gespartes Gold gibt es 1 Gold extra, höchstens ${ZINS_MAX}. Und wer mehrmals hintereinander gewinnt — oder verliert —, bekommt einen Serienbonus.`,
      ),
      frage(
        'Zins',
        `Du hast ${gold(zinsBeispiel)} gespart. Wie viel Zins bekommst du?`,
        gold(zins(zinsBeispiel)),
        daneben(zins(zinsBeispiel), [zins(zinsBeispiel) + 1, zinsBeispiel, zins(zinsBeispiel) - 1, ZINS_MAX]).map(gold),
        `1 Gold je volle ${ZINS_SCHRITT}.`,
        `${gold(zins(zinsBeispiel))} Zins — angebrochene ${ZINS_SCHRITT} zählen nicht.`,
      ),
      frage(
        'Sparen hat einen Deckel',
        `Du hast ${gold(reich)}. Wie viel Gold bekommst du nach der Runde, ohne Serie?`,
        gold(einkommenReich),
        daneben(einkommenReich, [r.grundeinkommen + Math.floor(reich / ZINS_SCHRITT), r.grundeinkommen, einkommenReich - 2, einkommenReich + 3]).map(gold),
        `Grundeinkommen plus Zins — und der Zins hat einen Höchstwert.`,
        `${gold(r.grundeinkommen)} plus ${gold(ZINS_MAX)} Zins. Mehr als ${gold(deckel)} zu sparen bringt nichts mehr.`,
      ),
      frage(
        'Serienbonus',
        'Du hast vier Kämpfe hintereinander verloren. Bekommst du trotzdem einen Bonus?',
        `Ja, ${gold(serienBonus(4))}`,
        ['Nein, nur Siege zählen', `Ja, ${gold(serienBonus(4) + 2)}`, 'Nein, du verlierst Gold'],
        'Auch eine Niederlagenserie ist eine Serie.',
        `Ja: ${gold(serienBonus(4))}. Wer hinten liegt, soll aufholen können.`,
      ),
    ],
  };
}

function lektionVerschmelzen(): Lektion {
  const fuchs = einheit('bogenmeisterin');
  const wache = einheit('dorfwache');
  const fuerDrei = kartenZahl(3);
  const wacheZurueck = erloes('dorfwache', 1);
  const fuchsZurueck = erloes('bogenmeisterin', 2);
  return {
    id: 'verschmelzen',
    titel: 'Verschmelzen',
    kurz: 'Aus gleichen Recken werden stärkere',
    schritte: [
      erklaerung(
        'Zwei werden eins',
        `Hast du ${wort(VERSCHMELZ_ZAHL)} gleiche Recken, verschmelzen sie von selbst zu einem mit zwei Sternen — deutlich stärker. ${wort(VERSCHMELZ_ZAHL)[0]!.toUpperCase()}${wort(VERSCHMELZ_ZAHL).slice(1)} Zweisterner werden zu einem Dreisterner. Mehr als ${MAX_STUFE} Sterne gibt es nicht.`,
        ['dorfwache', 'dorfwache'],
      ),
      frage(
        'Drei Sterne',
        `Wie viele ${wache.name}n mit einem Stern stecken in einer mit drei Sternen?`,
        fuerDrei,
        daneben(fuerDrei, [fuerDrei - 1, fuerDrei + 2, 3 * VERSCHMELZ_ZAHL, VERSCHMELZ_ZAHL + 1]),
        `Je ${wort(VERSCHMELZ_ZAHL)} Zweisterner braucht es — und in jedem stecken schon ${wort(VERSCHMELZ_ZAHL)}.`,
        `${fuerDrei}: ${VERSCHMELZ_ZAHL} mal ${VERSCHMELZ_ZAHL}. Ein Dreisterner ist eine echte Ansage.`,
      ),
      erklaerung(
        'Verschmelzen lohnt sich',
        `Beim Verschmelzen gibt es sogar Gold: ${gold(verschmelzBonus(2))} für zwei Sterne, ${gold(verschmelzBonus(3))} für drei. Verkaufen kannst du jeden Recken — du bekommst aber immer einen Gold weniger zurück, als er gekostet hat.`,
      ),
      frage(
        'Verkaufen',
        `Du verkaufst eine ${wache.name} mit einem Stern. Gekauft hast du sie für ${gold(wache.preis)}. Was bekommst du zurück?`,
        gold(wacheZurueck),
        daneben(wacheZurueck, [wache.preis, wacheZurueck - 1, wache.preis + 1, 0]).map(gold),
        'Ein Verkauf bringt etwas weniger, als der Kauf gekostet hat.',
        `${gold(wacheZurueck)} — immer einen weniger als bezahlt.`,
        ['dorfwache'],
      ),
      frage(
        'Verkaufen mit Sternen',
        `Eine ${fuchs.name} kostet ${gold(fuchs.preis)}. Du verkaufst eine mit zwei Sternen. Was bekommst du?`,
        gold(fuchsZurueck),
        daneben(fuchsZurueck, [fuchsZurueck + 1, fuchs.preis - 1, fuchs.preis, fuchsZurueck - 2]).map(gold),
        `In zwei Sternen stecken ${wort(VERSCHMELZ_ZAHL)} Recken.`,
        `${gold(fuchsZurueck)}: was alle ${wort(VERSCHMELZ_ZAHL)} gekostet haben, minus eins.`,
        ['bogenmeisterin'],
      ),
    ],
  };
}

function lektionAufstellen(): Lektion {
  const r = DEFAULT_REGELN;
  const ersteRunde = feldplaetze(levelFuerRunde(1));
  const voll = feldplaetze(levelFuerRunde(1000));
  let volleRunde = 1;
  while (feldplaetze(levelFuerRunde(volleRunde)) < voll) volleRunde += 1;
  const hinten: EinheitId[] = ['dorfwache', 'sturmrufer', 'grimmbart'];
  const weitester = hinten.reduce((a, b) => (einheit(b).reichweite > einheit(a).reichweite ? b : a));
  const vorne: EinheitId[] = ['astschuetze', 'schildknappe', 'moosheiler'];
  const nahkaempfer = vorne.filter((id) => einheit(id).reichweite === 1);
  if (nahkaempfer.length !== 1) throw new Error('Lektion Aufstellen: genau ein Nahkaempfer erwartet');
  return {
    id: 'aufstellen',
    titel: 'Aufstellen',
    kurz: 'Bank, Feld und wer nach vorne gehört',
    schritte: [
      erklaerung(
        'Bank und Feld',
        `Gekaufte Recken landen auf der Bank — dort ist Platz für ${r.bankPlaetze}. Kämpfen tun nur die Recken auf dem Feld. Zieh sie mit dem Finger von der Bank aufs Feld.`,
      ),
      frage(
        'Plätze auf dem Feld',
        'Wie viele Recken dürfen in der ersten Runde aufs Feld?',
        ersteRunde,
        daneben(ersteRunde, [ersteRunde + 1, ersteRunde - 1, voll, ersteRunde + 3]),
        'Am Anfang ist das Feld klein — es wächst mit jeder Runde.',
        `${ersteRunde}. Jede Runde kommt ein Platz dazu, bis ${voll} erreicht sind.`,
      ),
      frage(
        'Volles Feld',
        `Ab welcher Runde hast du alle ${voll} Feldplätze?`,
        `Runde ${volleRunde}`,
        daneben(volleRunde, [volleRunde + 1, volleRunde - 1, voll, volleRunde + 3]).map((n) => `Runde ${n}`),
        `Runde 1 hat ${ersteRunde}, danach kommt jede Runde einer dazu.`,
        `Runde ${volleRunde}. Bis dahin entscheidest du jede Runde neu, wer mitkämpft.`,
      ),
      erklaerung(
        'Vorne und hinten',
        'Recken mit Reichweite 1 kämpfen Mann gegen Mann — sie gehören nach vorn. Schützen und Heiler treffen aus der Ferne und stehen besser dahinter, geschützt von den Vorderen.',
        ['dorfwache', 'astschuetze'],
      ),
      frage(
        'Ganz nach hinten',
        'Wer von diesen dreien gehört in die hinterste Reihe?',
        name(weitester),
        hinten.filter((id) => id !== weitester).map(name),
        'Hinten steht, wer am weitesten trifft.',
        `${name(weitester)}: Reichweite ${einheit(weitester).reichweite}, das trifft von ganz hinten.`,
        hinten,
      ),
      frage(
        'Ganz nach vorn',
        'Und wer von diesen dreien gehört nach vorn?',
        name(nahkaempfer[0]!),
        vorne.filter((id) => id !== nahkaempfer[0]).map(name),
        'Nach vorn gehört, wer nur Reichweite 1 hat.',
        `${name(nahkaempfer[0]!)}: Reichweite 1 — wer nur auf kurze Distanz trifft, hält vorne die Stellung.`,
        vorne,
      ),
    ],
  };
}

function lektionMarken(): Lektion {
  const krieger = synergie('krieger');
  const schwelle = krieger.stufen[0]!.schwelle;
  const zweiWachen = zaehleMarken([{ id: 'dorfwache' }, { id: 'dorfwache' }]).krieger;
  const wacheMarken = einheit('dorfwache').marken;
  const zweite = wacheMarken.find((m) => m !== 'krieger')!;
  const andere = (['meuchler', 'drache', 'untot', 'elementar', 'naturwesen'] as const)
    .filter((m) => !wacheMarken.includes(m))
    .slice(0, 3)
    .map((m) => synergie(m).name);
  return {
    id: 'marken',
    titel: 'Marken',
    kurz: 'Recken mit gleicher Marke stärken sich',
    schritte: [
      erklaerung(
        'Jeder Recke hat Marken',
        'Jeder Recke trägt ein oder zwei Marken — Krieger, Wächter, Untot und so weiter. Stehen genug Recken mit derselben Marke auf dem Feld, bekommen sie einen Bonus. Oben am Rand siehst du, welche Marken gerade wirken.',
        ['dorfwache', 'steinschleuderer', 'grimmbart'],
      ),
      frage(
        'Zwei Marken',
        `Die ${name('dorfwache')} ist Krieger und …?`,
        synergie(zweite).name,
        andere,
        'Tipp auf einen Recken, dann siehst du seine Marken.',
        `${synergie(zweite).name}. Mit zwei Marken hilft ein Recke zwei Gruppen auf einmal.`,
        ['dorfwache'],
      ),
      frage(
        'Ab wann wirkt es?',
        'Ab wie vielen Kriegern auf dem Feld wirkt die Marke Krieger?',
        schwelle,
        daneben(schwelle, [schwelle + 1, schwelle - 1, schwelle + 3, schwelle + 2]),
        'Ein einzelner Krieger reicht noch nicht.',
        `Ab ${schwelle}: ${krieger.stufen[0]!.text}`,
      ),
      frage(
        'Gleiche zählen einmal',
        `Auf dem Feld stehen eine ${name('dorfwache')} mit zwei Sternen und eine mit einem. Wie viele Krieger zählen für die Marke?`,
        zweiWachen,
        daneben(zweiWachen, [zweiWachen + 1, zweiWachen + 3, 0]),
        'Für Marken zählt jeder Recke nur einmal — egal wie oft er dasteht.',
        `${zweiWachen}. Marken baust du mit verschiedenen Recken, nicht mit Kopien.`,
        ['dorfwache', 'dorfwache'],
      ),
    ],
  };
}

function lektionErstePartie(): Lektion {
  const r = UEBUNGS_REGELN;
  return {
    id: 'erste-partie',
    titel: 'Deine erste Partie',
    kurz: 'Eine ganze Partie gegen freundliche Bots',
    uebung: true,
    schritte: [
      erklaerung(
        'Jetzt wird gespielt',
        `Du spielst gegen drei Bots, die es dir nicht zu schwer machen. Ihr startet mit ${r.startLeben} Leben, und zum Rüsten hast du jede Runde ${Math.round(r.vorbereitungMs / 1000)} Sekunden. Fliegst du raus, darfst du bis zum Ende zuschauen — gezählt wird die Partie, wenn sie vorbei ist. Viel Glück!`,
      ),
    ],
  };
}

/** Der ganze Pfad, in der Reihenfolge, in der man ihn geht. */
export const LEKTIONEN: readonly Lektion[] = [
  lektionZiel(),
  lektionLaden(),
  lektionVerschmelzen(),
  lektionAufstellen(),
  lektionMarken(),
  lektionErstePartie(),
];

export function lektionVon(id: string): Lektion | null {
  return LEKTIONEN.find((lektion) => lektion.id === id) ?? null;
}

/** Die Lektion, die mit einer Uebungspartie endet. */
export const UEBUNGS_LEKTION = LEKTIONEN.find((lektion) => lektion.uebung)!.id;
