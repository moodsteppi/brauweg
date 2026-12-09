/**
 * Die Items des Pinguin-Kartrennens (Schnitt 4, 06.12.2026; seit dem 09.12.2026 zwölf).
 *
 * Eigene Items, kein Nachbau (KART-PLAN Abschnitt 4): Fischrakete (einzeln
 * oder als Dreier), Schneeball, Schneeball-Dreier, Ölfleck, Eisring,
 * Quallenbombe, Regenwolke, Sturmflosse. Dazu seit dem 09.12.2026 (Robins
 * Nachtplan): Bauchrutscher (3 s Autopilot mit Turbo, rammt), Möwen-Klau
 * (klaut dem Vordermann sein Item), Schneegestöber (vereist allen vorne den
 * Bildrand) und Sprungfeder (hoher Sprung, Trick-Schub bei der Landung).
 *
 * **Platz-Tabelle:** Wer hinten fährt, bekommt Stärkeres. Gewürfelt wird
 * mit dem festen Zufall des Rennens, damit zwei Läufe gleich ausgehen (und
 * online später jedes Gerät dasselbe würfeln kann).
 *
 * **Roulette:** Ein Item dreht nach dem Einsammeln kurz durch, bevor es
 * steht — so sieht man es kommen, und niemand zündet aus Versehen sofort.
 *
 * Alles hier ist reine Logik ohne three: Die Bühne liest nur, was in
 * `Rennen.geschosse` und an den Fahrern steht.
 */

import { KART_MASS, type Kart, fahrLage, rangfolge, winkelDiff } from './physik';
import type { Fahrer, Rennen } from './rennen';
import { type Strecke, ortAufWeg, randVon, wegAbstand } from './strecke';

export type Item =
  | 'fisch'
  | 'fisch3'
  | 'schneeball'
  | 'schneeball3'
  | 'oel'
  | 'eisring'
  | 'qualle'
  | 'wolke'
  | 'sturm'
  | 'rutscher'
  | 'moewe'
  | 'gestoeber'
  | 'feder';

/** Die Reihenfolge ist Teil des Funks (`itemKode` in funk.ts): Neue Items nur hinten anhängen. */
export const ITEMS: readonly Item[] = ['fisch', 'fisch3', 'schneeball', 'schneeball3', 'oel', 'eisring', 'qualle', 'wolke', 'sturm', 'rutscher', 'moewe', 'gestoeber', 'feder'];

/** Name fürs Fach und die Ansage. */
export const ITEM_NAME: Record<Item, string> = {
  fisch: 'Fischrakete',
  fisch3: 'Fischrakete ×3',
  schneeball: 'Schneeball',
  schneeball3: 'Schneeball-Dreier',
  oel: 'Ölfleck',
  eisring: 'Eisring',
  qualle: 'Quallenbombe',
  wolke: 'Regenwolke',
  sturm: 'Sturmflosse',
  rutscher: 'Bauchrutscher',
  moewe: 'Möwen-Klau',
  gestoeber: 'Schneegestöber',
  feder: 'Sprungfeder',
};

/** Wie oft man ein Item zünden kann. */
const VORRAT: Record<Item, number> = {
  fisch: 1,
  fisch3: 3,
  schneeball: 1,
  schneeball3: 3,
  oel: 1,
  eisring: 1,
  qualle: 1,
  wolke: 1,
  sturm: 1,
  rutscher: 1,
  moewe: 1,
  gestoeber: 1,
  feder: 1,
};

/**
 * Gewichte je Abschnitt des Feldes: vorne, Mitte, hinten, ganz hinten. Die Sprungfeder ist mild (vorne gut),
 * Möwen-Klau braucht jemanden vor sich (ab Mitte), Gestöber und Bauchrutscher holen auf (hinten).
 */
const TABELLE: readonly Partial<Record<Item, number>>[] = [
  { schneeball: 26, oel: 24, eisring: 22, schneeball3: 9, fisch: 6, feder: 13 },
  { fisch: 15, schneeball: 17, schneeball3: 12, eisring: 10, qualle: 18, oel: 10, feder: 8, moewe: 10 },
  { fisch: 17, fisch3: 17, qualle: 15, wolke: 13, schneeball3: 13, moewe: 10, gestoeber: 8, rutscher: 7 },
  { fisch3: 28, sturm: 22, wolke: 14, qualle: 10, rutscher: 16, gestoeber: 10 },
];

/** In welchen Abschnitt fällt Platz `platz` (1-basiert) von `n`? */
export function abschnittVon(platz: number, n: number): number {
  if (n <= 1 || platz <= 1) return 0;
  const anteil = (platz - 1) / (n - 1);
  if (anteil >= 0.99) return 3;
  if (anteil >= 0.6) return 2;
  return 1;
}

/** Ein Item würfeln, passend zum Platz. `w` ist eine Zahl in [0, 1). */
export function itemFuerPlatz(platz: number, n: number, w: number): Item {
  const tab = TABELLE[abschnittVon(platz, n)]!;
  const eintraege = Object.entries(tab) as [Item, number][];
  const summe = eintraege.reduce((a, [, g]) => a + g, 0);
  let rest = w * summe;
  for (const [item, g] of eintraege) {
    rest -= g;
    if (rest < 0) return item;
  }
  return eintraege[eintraege.length - 1]![0];
}

/* --------------------------------------------------------------------------
 * Geschosse und liegende Dinge
 * ----------------------------------------------------------------------- */

export type Geschossart = 'schneeball' | 'oel' | 'qualle' | 'wolke' | 'moewe';

export interface Geschoss {
  art: Geschossart;
  /** Wer es geworfen hat (Index in `fahrer`). */
  von: number;
  x: number;
  y: number;
  z: number;
  /** Flugrichtung (Schneeball, Wolke) in Bogenmaß. */
  rich: number;
  /** Restzeit in Sekunden; bei 0 ist es weg. */
  leben: number;
  /** Seit wann es unterwegs ist. */
  alter: number;
  /** Suchhinweise für die Lage auf der Strecke. */
  index: number;
  neben: number;
  nebenIndex: number;
  /** Quallenbombe: Start- und Landepunkt des Bogens; danach liegt sie. */
  bogen: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number } | null;
  /** Regenwolke: Wen sie jagt; `regnet` = sitzt schon über ihm. */
  ziel: number;
  regnet: boolean;
  /** Schneeball rückwärts geworfen: keine Zielhilfe. */
  rueck: boolean;
  /** Platzt gerade (Quallenbombe): Restzeit des Blitzes. */
  platzt: number;
  /** Möwen-Klau: hat zugeschnappt und fliegt zum Dieb zurück; `beute` trägt sie im Schnabel (fürs Bild). */
  heim: boolean;
  beute: Item | null;
}

/** Was ein Fahrer gerade an Item-Zuständen trägt (an `Fahrer` gehängt). */
export interface Itemstand {
  item: Item | null;
  /** Wie oft das Item noch zündet (Dreier). */
  vorrat: number;
  /** Roulette: Restzeit, bis das Item steht. */
  itemDreh: number;
  /** Bots zünden ihr Item nach dieser Wartezeit. */
  itemUhr: number;
  /** Eisring: Restzeit des Schilds (fängt einen Treffer). */
  schild: number;
  /** Schneeball-Dreier: so viele Bälle kreisen gerade um das Kart. */
  kreisel: number;
  /** Sturmflosse: Restzeit. */
  sturm: number;
  /** Regenwolke über einem: Restzeit. */
  regen: number;
  /** Bauchrutscher: Restzeit (Autopilot, Turbo, unverwundbar, rammt). */
  rutsch: number;
  /** Schneegestöber: Restzeit, solange der Bildrand vereist ist (Bots fahren dann vorsichtig). */
  frost: number;
  /** Sprungfeder: Restzeit, solange die Feder unter dem Kart zu sehen ist (nur fürs Bild). */
  federBild: number;
}

export function leererItemstand(): Itemstand {
  return { item: null, vorrat: 0, itemDreh: 0, itemUhr: 0, schild: 0, kreisel: 0, sturm: 0, regen: 0, rutsch: 0, frost: 0, federBild: 0 };
}

const ROULETTE = 1.1;
const FISCH_SCHUB = 1.3;
const BALL_TEMPO = 44;
const BALL_RUECK = 30;
// 4,5 s statt 3 (09.12.2026, Robin: „die Range fühlt sich sehr kurz an“): rund 200 Strecke.
const BALL_LEBEN = 4.5;
/** Bis zu dieser Entfernung (und im Kegel `BALL_KEGEL` vor dem Ball) sucht der Schneeball ein Ziel. Bis 09.12.: 42. */
const BALL_SUCHE = 70;
const BALL_KEGEL = 0.7;
/** Ein gefundenes Ziel hält er bis zu dieser Entfernung fest, auch wenn es kurz aus dem Kegel fährt. */
const BALL_HALTEN = 90;
const OEL_LEBEN = 25;
const QUALLE_WEIT = 26;
const QUALLE_FLUG = 0.8;
const QUALLE_LIEGT = 7;
const QUALLE_RADIUS = 4.2;
const WOLKE_TEMPO = 62;
const WOLKE_REGEN = 3.5;
/** Im Regen fährt man höchstens so schnell (MAX ist 24). */
export const REGEN_TEMPO = 16.5;
const SCHILD = 9;
const STURM = 3.6;
const KREISEL_RADIUS = 2;
export const RUTSCH = 3;
const MOEWE_TEMPO = 70;
const MOEWE_LEBEN = 9;
export const FROST = 4.5;
/** Sprungfeder: Steiggeschwindigkeit (Schanze 9,5, Hüpfer 4,6). Bei Schwere 26 rund 3 m hoch und 0,9 s in der Luft. */
const FEDER_VY = 12;

/** Ein Würfel wurde eingesammelt: Item würfeln und das Roulette anwerfen. */
export function itemGeben(r: Rennen, f: Fahrer, platz: number, w: number): void {
  if (f.item !== null || f.kreisel > 0) return;
  const item = itemFuerPlatz(platz, r.fahrer.length, w);
  f.item = item;
  f.vorrat = VORRAT[item];
  f.itemDreh = ROULETTE;
  f.itemUhr = 0.4 + w * 2;
}

function neuesGeschoss(art: Geschossart, von: number, k: Kart, x: number, y: number, z: number, rich: number, leben: number): Geschoss {
  return { art, von, x, y, z, rich, leben, alter: 0, index: k.index, neben: k.neben, nebenIndex: k.nebenIndex, bogen: null, ziel: -1, regnet: false, rueck: false, platzt: 0, heim: false, beute: null };
}

/**
 * Zünden. `rueck` = nach hinten (Spieler hält dabei die Bremse, Bots
 * entscheiden selbst). Gibt den Namen fürs Ansagefeld zurück, sonst ''.
 */
export function zuenden(r: Rennen, i: number, rueck: boolean): string {
  const f = r.fahrer[i]!;
  const k = f.kart;
  if (f.item === null || f.itemDreh > 0 || k.rettung > 0) return '';
  const item = f.item;
  const vor = { x: Math.cos(k.fahrt), z: Math.sin(k.fahrt) };
  const verbrauchen = (): void => {
    f.vorrat -= 1;
    if (f.vorrat <= 0) {
      f.item = null;
      f.vorrat = 0;
    }
  };
  switch (item) {
    case 'fisch':
    case 'fisch3':
      k.boost = Math.max(k.boost, FISCH_SCHUB);
      k.schub = 3;
      verbrauchen();
      return '';
    case 'schneeball': {
      const g = neuesGeschoss('schneeball', i, k, k.x + vor.x * (rueck ? -2 : 2.2), k.y + 0.7, k.z + vor.z * (rueck ? -2 : 2.2), rueck ? k.fahrt + Math.PI : k.fahrt, rueck ? 1.6 : BALL_LEBEN);
      g.rueck = rueck;
      r.geschosse.push(g);
      verbrauchen();
      return '';
    }
    case 'schneeball3':
      // Erster Druck: Die drei Bälle fangen an zu kreisen. Jeder weitere wirft einen davon.
      if (f.kreisel === 0 && f.vorrat === 3) {
        f.kreisel = 3;
        f.vorrat = 0;
        f.item = null;
        return 'Schneeball-Dreier!';
      }
      return '';
    case 'oel': {
      // Hinter dem Kart abgelegt, auf dem Boden.
      r.geschosse.push(neuesGeschoss('oel', i, k, k.x - vor.x * 2.6, k.boden + 0.04, k.z - vor.z * 2.6, k.fahrt, OEL_LEBEN));
      verbrauchen();
      return '';
    }
    case 'eisring':
      f.schild = SCHILD;
      verbrauchen();
      return 'Eisring!';
    case 'qualle': {
      const fl = fahrLage(r.strecke, k, k.x, k.z);
      const ziel = ortAufWeg(r.strecke, fl.s + (rueck ? -8 : QUALLE_WEIT), Math.max(-fl.haupt.halb + 1, Math.min(fl.haupt.halb - 1, fl.haupt.quer)));
      const g = neuesGeschoss('qualle', i, k, k.x, k.y + 1, k.z, k.fahrt, QUALLE_FLUG + QUALLE_LIEGT);
      g.bogen = { x0: k.x, y0: k.y + 1, z0: k.z, x1: ziel.x, y1: ziel.y + 0.5, z1: ziel.z };
      r.geschosse.push(g);
      verbrauchen();
      return '';
    }
    case 'wolke': {
      // Jagt dem Ersten nach; ist man selbst vorn, dem Zweiten.
      const folge = rangfolge(r);
      const ziel = folge.find((j) => j !== i && r.fahrer[j]!.kart.ziel === null) ?? -1;
      if (ziel < 0) return '';
      const g = neuesGeschoss('wolke', i, k, k.x, k.y + 6, k.z, k.fahrt, 12);
      g.ziel = ziel;
      r.geschosse.push(g);
      verbrauchen();
      return 'Regenwolke!';
    }
    case 'sturm':
      f.sturm = STURM;
      k.boost = Math.max(k.boost, STURM);
      k.schub = 3;
      verbrauchen();
      return 'Sturmflosse!';
    case 'rutscher':
      // Auf den Bauch: Das Rennen lenkt (rennen.ts nimmt die Bot-Eingabe), der Schub hält die ganze Zeit.
      f.rutsch = RUTSCH;
      k.boost = Math.max(k.boost, RUTSCH);
      k.schub = 3;
      k.drift = 0;
      k.ladung = 0;
      k.anlauf = 0;
      verbrauchen();
      return 'Bauchrutscher!';
    case 'moewe': {
      const ziel = vordermann(r, i);
      if (ziel < 0) return '';
      const g = neuesGeschoss('moewe', i, k, k.x, k.y + 3, k.z, k.fahrt, MOEWE_LEBEN);
      g.ziel = ziel;
      r.geschosse.push(g);
      verbrauchen();
      return 'Möwen-Klau!';
    }
    case 'gestoeber': {
      // Alle vor einem bekommen den Frost — wer schon im Ziel ist nicht mehr.
      const folge = rangfolge(r);
      const mein = folge.indexOf(i);
      for (const j of folge.slice(0, Math.max(0, mein))) {
        const o = r.fahrer[j]!;
        if (o.kart.ziel === null) o.frost = FROST;
      }
      verbrauchen();
      return 'Schneegestöber!';
    }
    case 'feder':
      // Ein fernes Kart springt auf seinem Gerät; hier nur die Feder fürs Bild (es kann schon in der Luft sein).
      if (f.fern) {
        f.federBild = 0.5;
        verbrauchen();
        return '';
      }
      // Nur vom Boden: In der Luft verpuffte sie, und das Item wäre weg.
      if (k.luft || k.gleiter) return '';
      f.federBild = 0.5;
      k.luft = true;
      k.huepfer = false;
      k.luftZeit = 0;
      k.vy = FEDER_VY;
      k.y += 0.05;
      // Die Feder schlägt den Salto selbst: Die Landung gibt den Trick-Schub, ohne dass man tippen muss.
      k.trick = 0.45;
      k.trickBonus = true;
      k.drift = 0;
      k.ladung = 0;
      k.anlauf = 0;
      verbrauchen();
      return 'Sprungfeder!';
  }
}

/** Wen der Möwen-Klau anfliegt: den direkt davor; wer vorne liegt, den Zweiten. -1, wenn keiner mehr fährt. */
export function vordermann(r: Rennen, i: number): number {
  const folge = rangfolge(r).filter((j) => j === i || r.fahrer[j]!.kart.ziel === null);
  const mein = folge.indexOf(i);
  const kandidat = mein > 0 ? folge[mein - 1] : folge[mein + 1];
  return kandidat === undefined ? -1 : kandidat;
}

/**
 * Die Möwe hat das Opfer erreicht. Entschieden wird auf dem Gerät des Opfers (nur dort kennt man sein Item);
 * es meldet die Beute mit `geklaut` ans Gerät des Diebs. Offline sind beide hier.
 */
function klauen(r: Rennen, g: Geschoss, ansagen: (f: Fahrer, t: string) => void): void {
  const opfer = r.fahrer[g.ziel];
  if (!opfer || opfer.fern) return;
  if (opfer.schild > 0) {
    opfer.schild = 0;
    ansagen(opfer, 'Abgewehrt!');
    return;
  }
  const item = opfer.item;
  if (item === null) return;
  const vorrat = opfer.vorrat;
  opfer.item = null;
  opfer.vorrat = 0;
  opfer.itemDreh = 0;
  ansagen(opfer, 'Geklaut!');
  g.beute = item;
  beuteGeben(r, g.von, item, vorrat);
}

/** Die Beute dem Dieb ins Fach legen — oder, fährt ihn ein anderes Gerät, dorthin melden. */
export function beuteGeben(r: Rennen, dieb: number, item: Item, vorrat: number): void {
  const f = r.fahrer[dieb];
  if (!f) return;
  if (f.fern) {
    r.netz?.geklaut?.(r, dieb, item, vorrat);
    return;
  }
  // Hat er inzwischen etwas Neues, behält er das; die Beute fällt der Möwe aus dem Schnabel.
  if (f.item !== null || f.kreisel > 0) return;
  f.item = item;
  f.vorrat = Math.max(1, Math.min(VORRAT[item], vorrat));
  // Kurz drehen lassen, damit man sieht, dass etwas Neues im Fach liegt.
  f.itemDreh = 0.4;
  f.itemUhr = 0.3;
  f.ansage = 'Gemopst!';
  f.ansageUhr = 1.4;
}

/** Einen Ball aus dem Dreier werfen (zweiter und weiterer Druck). */
export function kreiselWerfen(r: Rennen, i: number, rueck: boolean): void {
  const f = r.fahrer[i]!;
  if (f.kreisel <= 0) return;
  const k = f.kart;
  f.kreisel -= 1;
  const vor = { x: Math.cos(k.fahrt), z: Math.sin(k.fahrt) };
  const g = neuesGeschoss('schneeball', i, k, k.x + vor.x * (rueck ? -2 : 2.2), k.y + 0.7, k.z + vor.z * (rueck ? -2 : 2.2), rueck ? k.fahrt + Math.PI : k.fahrt, rueck ? 1.6 : BALL_LEBEN);
  g.rueck = rueck;
  r.geschosse.push(g);
}

export type Trefferart = 'schneeball' | 'oel' | 'qualle' | 'wolke' | 'sturm' | 'kreisel' | 'rutscher';

const TREFFER_TEXT: Record<Trefferart, string> = {
  schneeball: 'Schneeball!',
  oel: 'Ausgerutscht!',
  qualle: 'Qualle!',
  wolke: 'Regen!',
  sturm: 'Weggewirbelt!',
  kreisel: 'Schneeball!',
  rutscher: 'Umgerutscht!',
};

/**
 * Ein Treffer. Sturmflosse macht unverwundbar, der Eisring fängt einen
 * Treffer, ein kreisender Ball auch. Gibt zurück, ob er wirklich traf.
 */
export function treffen(f: Fahrer, art: Trefferart, ansagen: (f: Fahrer, t: string) => void): boolean {
  const k = f.kart;
  if (f.sturm > 0 || f.rutsch > 0 || k.rettung > 0) return false;
  // Ein fernes Kart entscheidet auf seinem Gerät, ob es getroffen ist; hier nur, ob das Geschoss verbraucht ist.
  if (f.fern) return f.schild <= 0;
  if (art !== 'wolke' && f.trefferPause > 0) return false;
  if (f.schild > 0) {
    f.schild = 0;
    ansagen(f, 'Abgewehrt!');
    return false;
  }
  if (f.kreisel > 0 && art !== 'wolke' && art !== 'oel') {
    f.kreisel -= 1;
    ansagen(f, 'Abgewehrt!');
    return false;
  }
  if (art === 'wolke') {
    f.regen = WOLKE_REGEN;
    ansagen(f, TREFFER_TEXT.wolke);
    return true;
  }
  f.trefferPause = 1;
  k.drift = 0;
  k.ladung = 0;
  k.anlauf = 0;
  k.boost = 0;
  // Ausrutschen ist milder als ein Volltreffer: kurzer Dreher, wenig Tempoverlust.
  k.dreher = art === 'oel' ? 0.6 : art === 'sturm' || art === 'rutscher' ? 0.5 : 0.9;
  k.tempo *= art === 'oel' ? 0.6 : 0.35;
  ansagen(f, TREFFER_TEXT[art]);
  return true;
}

/** Wie weit darf ein Geschoss von der Mitte weg, bevor es verschwindet? */
function querErlaubt(strecke: Strecke, art: Parameters<typeof randVon>[0], halb: number): number {
  const rand = randVon(art);
  if (rand.faellt) return halb + 0.5;
  return halb + Math.min(rand.wand, 4.5);
}

/** Trefferradien sind Item plus Kart; nur der Kart-Anteil schrumpft mit dem Maßstab (KART_MASS). */
const TREFF = 0.5 + 0.5 * KART_MASS;

function nah(k: Kart, x: number, y: number, z: number, r: number, hoch = 1.8): boolean {
  return Math.abs(k.y + 0.6 - y) < hoch && (k.x - x) ** 2 + (k.z - z) ** 2 < r * r;
}

/** Ein Takt für alle Geschosse und Item-Zustände. */
export function itemsSchritt(r: Rennen, dt: number, ansagen: (f: Fahrer, t: string) => void): void {
  for (const f of r.fahrer) {
    if (f.itemDreh > 0) f.itemDreh = Math.max(0, f.itemDreh - dt);
    if (f.schild > 0) f.schild = Math.max(0, f.schild - dt);
    if (f.sturm > 0) f.sturm = Math.max(0, f.sturm - dt);
    if (f.rutsch > 0) f.rutsch = Math.max(0, f.rutsch - dt);
    if (f.frost > 0) f.frost = Math.max(0, f.frost - dt);
    if (f.federBild > 0) f.federBild = Math.max(0, f.federBild - dt);
    if (f.regen > 0) {
      f.regen = Math.max(0, f.regen - dt);
      // Im Regen kein Schub und gedeckelte Fahrt.
      f.kart.boost = 0;
      if (f.kart.tempo > REGEN_TEMPO) f.kart.tempo = REGEN_TEMPO;
    }
  }

  const fahrer = r.fahrer;
  for (const g of r.geschosse) {
    g.alter += dt;
    g.leben -= dt;
    if (g.platzt > 0) {
      g.platzt = Math.max(0, g.platzt - dt);
      if (g.platzt === 0) g.leben = 0;
      continue;
    }
    switch (g.art) {
      case 'schneeball': {
        // Zielhilfe (09.12.2026 überarbeitet): Robin fand die Interaktion „nicht clean“ und die Suche zu kurz. Der Ball
        // sucht jetzt bis 70 weit, hält ein gefundenes Ziel fest (`ziel`) und lenkt umso schärfer, je näher er ihm
        // kommt — vorher flog er oft knapp vorbei. Ohne Ziel folgt er der Strecke straff; vorher lenkte er höchstens
        // 3,2 rad/s, kam bei 44 m/s um keine enge Kurve und verschwand an der Wand.
        let soll: number | null = null;
        let scharf = 3.2;
        if (!g.rueck) {
          const z = g.ziel >= 0 ? fahrer[g.ziel] : undefined;
          if (z && z.kart.rettung <= 0 && (z.kart.x - g.x) ** 2 + (z.kart.z - g.z) ** 2 < BALL_HALTEN * BALL_HALTEN && Math.abs(z.kart.y - g.y) < 4) {
            soll = Math.atan2(z.kart.z - g.z, z.kart.x - g.x);
          } else {
            g.ziel = -1;
            let best = BALL_SUCHE * BALL_SUCHE;
            fahrer.forEach((o, j) => {
              if (j === g.von || o.kart.rettung > 0) return;
              const dx = o.kart.x - g.x;
              const dz = o.kart.z - g.z;
              const d2 = dx * dx + dz * dz;
              const w = Math.atan2(dz, dx);
              if (d2 < best && Math.abs(winkelDiff(w, g.rich)) < BALL_KEGEL && Math.abs(o.kart.y - g.y) < 4) {
                best = d2;
                soll = w;
                g.ziel = j;
              }
            });
          }
          if (g.ziel >= 0) {
            const zk = fahrer[g.ziel]!.kart;
            const d = Math.hypot(zk.x - g.x, zk.z - g.z);
            // Nah am Ziel scharf nachlenken: Auf den letzten Metern entscheidet der Winkel über Treffer oder Vorbei.
            scharf = d < 12 ? 9 : 5;
          }
        }
        const fl = fahrLage(r.strecke, g, g.x, g.z);
        g.index = fl.haupt.index;
        g.neben = fl.neben;
        if (soll === null && !g.rueck) {
          soll = Math.atan2(fl.lage.tz, fl.lage.tx) - Math.max(-0.4, Math.min(0.4, fl.lage.quer * 0.06));
          scharf = 10;
        }
        if (soll !== null) {
          const d = winkelDiff(soll, g.rich);
          g.rich += Math.max(-scharf * dt, Math.min(scharf * dt, d));
        }
        const v = g.rueck ? BALL_RUECK : BALL_TEMPO;
        g.x += Math.cos(g.rich) * v * dt;
        g.z += Math.sin(g.rich) * v * dt;
        const lf = fahrLage(r.strecke, g, g.x, g.z);
        const l = lf.lage;
        const erlaubt = querErlaubt(r.strecke, l.art, l.halb);
        // An einer Gabelung (`auchAnders`) liegt neben dem einen Weg der andere: Dort gibt es keine Wand.
        if (Math.abs(l.quer) > erlaubt && !lf.auchAnders) {
          // Fällt der Rand ab (Klippe, Wasser), ist er weg. An einer Wand prallt er ab und fliegt an ihr entlang
          // weiter — vorher verschwand er dort einfach, und das sah aus, als bräche der Wurf ab.
          if (randVon(l.art).faellt) {
            g.leben = 0;
            break;
          }
          const seite = Math.sign(l.quer);
          const zuviel = Math.abs(l.quer) - erlaubt + 0.2;
          g.x -= -l.tz * seite * zuviel;
          g.z -= l.tx * seite * zuviel;
          const bahn = Math.atan2(l.tz, l.tx);
          g.rich = Math.abs(winkelDiff(g.rich, bahn)) <= Math.PI / 2 ? bahn : bahn + Math.PI;
        }
        if (Math.abs(l.y + 0.7 - g.y) > 3) {
          g.leben = 0;
          break;
        }
        g.y += (l.y + 0.7 - g.y) * Math.min(1, dt * 12);
        for (let j = 0; j < fahrer.length; j += 1) {
          if (j === g.von && g.alter < 0.6) continue;
          const o = fahrer[j]!;
          if (nah(o.kart, g.x, g.y, g.z, 1.8 * TREFF)) {
            treffen(o, 'schneeball', ansagen);
            g.leben = 0;
            break;
          }
        }
        break;
      }
      case 'oel':
        for (const o of fahrer) {
          // Nur ein richtiger Sprung trägt über den Ölfleck, der flache Hüpfer nicht.
          if ((o.kart.luft && !o.kart.huepfer) || !nah(o.kart, g.x, g.y, g.z, 1.7 * TREFF, 2.2)) continue;
          // Der Leger selbst ist in der ersten Sekunde sicher, sonst fährt er sofort drüber.
          if (fahrer.indexOf(o) === g.von && g.alter < 1) continue;
          // Weg ist er so oder so: Auch der Eisring wischt ihn auf.
          treffen(o, 'oel', ansagen);
          g.leben = 0;
          break;
        }
        break;
      case 'qualle': {
        const b = g.bogen!;
        if (g.alter < QUALLE_FLUG) {
          const t = g.alter / QUALLE_FLUG;
          g.x = b.x0 + (b.x1 - b.x0) * t;
          g.z = b.z0 + (b.z1 - b.z0) * t;
          g.y = b.y0 + (b.y1 - b.y0) * t + Math.sin(t * Math.PI) * 5;
          break;
        }
        g.x = b.x1;
        g.y = b.y1;
        g.z = b.z1;
        // Liegt sie, platzt sie bei Berührung — oder am Ende von selbst.
        const ausloeser = fahrer.some((o, j) => !(j === g.von && g.alter < QUALLE_FLUG + 1) && nah(o.kart, g.x, g.y, g.z, 2.4, 2.5));
        if (ausloeser || g.leben <= 0.05) {
          for (const o of fahrer) if (nah(o.kart, g.x, g.y, g.z, QUALLE_RADIUS, 3)) treffen(o, 'qualle', ansagen);
          g.platzt = 0.45;
          g.leben = 1;
        }
        break;
      }
      case 'wolke': {
        const ziel = fahrer[g.ziel];
        if (!ziel) {
          g.leben = 0;
          break;
        }
        const zk = ziel.kart;
        if (g.regnet) {
          g.x = zk.x;
          g.z = zk.z;
          g.y = zk.y + 5;
          // Über einem fernen Kart regnet sie die volle Zeit: Sein Regen kommt erst mit dem nächsten Funk.
          if (ziel.regen <= 0 && !ziel.fern) g.leben = 0;
          break;
        }
        const dx = zk.x - g.x;
        const dz = zk.z - g.z;
        const d = Math.hypot(dx, dz);
        g.rich = Math.atan2(dz, dx);
        const schritt = Math.min(d, WOLKE_TEMPO * dt);
        if (d > 0) {
          g.x += (dx / d) * schritt;
          g.z += (dz / d) * schritt;
        }
        g.y += (zk.y + 5 - g.y) * Math.min(1, dt * 3);
        if (d < 2.5) {
          if (treffen(ziel, 'wolke', ansagen)) {
            g.regnet = true;
            g.leben = WOLKE_REGEN + 0.2;
          } else g.leben = 0;
        }
        break;
      }
      case 'moewe': {
        // Hin zum Opfer, zuschnappen, zurück zum Dieb. Sie fliegt über alles hinweg und folgt keiner Fahrbahn.
        const ziel = fahrer[g.heim ? g.von : g.ziel];
        if (!ziel) {
          g.leben = 0;
          break;
        }
        const zk = ziel.kart;
        const dx = zk.x - g.x;
        const dz = zk.z - g.z;
        const d = Math.hypot(dx, dz);
        g.rich = Math.atan2(dz, dx);
        const schritt = Math.min(d, MOEWE_TEMPO * dt);
        if (d > 0) {
          g.x += (dx / d) * schritt;
          g.z += (dz / d) * schritt;
        }
        g.y += (zk.y + (g.heim ? 3 : 1.8) - g.y) * Math.min(1, dt * 5);
        if (d < 2.2) {
          if (g.heim) g.leben = 0;
          else {
            g.heim = true;
            klauen(r, g, ansagen);
          }
        }
        break;
      }
    }
  }
  r.geschosse = r.geschosse.filter((g) => g.leben > 0);

  // Kreisende Bälle treffen, wen sie berühren; Sturmflosse wirbelt weg, wen man rammt.
  fahrer.forEach((f, i) => {
    const k = f.kart;
    if (f.kreisel > 0) {
      const orte = kreiselOrte(f, r.zeit);
      for (const o of fahrer) {
        if (o === f) continue;
        const p = orte.find((q) => nah(o.kart, q.x, q.y, q.z, 1.3 * TREFF));
        if (p && treffen(o, 'kreisel', ansagen)) f.kreisel -= 1;
        if (f.kreisel <= 0) break;
      }
    }
    if (f.sturm > 0 || f.rutsch > 0) {
      fahrer.forEach((o, j) => {
        if (j === i || !nah(o.kart, k.x, k.y + 0.6, k.z, 2.6 * TREFF, 2)) return;
        if (treffen(o, f.rutsch > 0 ? 'rutscher' : 'sturm', ansagen) && !o.fern) {
          // Zur Seite geschoben, weg vom Stürmer.
          const dx = o.kart.x - k.x;
          const dz = o.kart.z - k.z;
          const d = Math.hypot(dx, dz) || 1;
          o.kart.x += (dx / d) * 2;
          o.kart.z += (dz / d) * 2;
        }
      });
    }
  });
}

/** Wo die Bälle des Dreiers gerade kreisen (für Treffer und Bühne). */
export function kreiselOrte(f: Fahrer, zeit: number): { x: number; y: number; z: number }[] {
  const k = f.kart;
  const out: { x: number; y: number; z: number }[] = [];
  for (let n = 0; n < f.kreisel; n += 1) {
    const w = zeit * 4 + (n * Math.PI * 2) / 3;
    out.push({ x: k.x + Math.cos(w) * KREISEL_RADIUS, y: k.y + 0.7, z: k.z + Math.sin(w) * KREISEL_RADIUS });
  }
  return out;
}

/* --------------------------------------------------------------------------
 * Bots
 * ----------------------------------------------------------------------- */

/** Wer ist vor (oder hinter) Fahrer `i` in Reichweite und grob in Fahrtrichtung? */
function jemandIm(r: Rennen, i: number, weit: number, kegel: number, hinten: boolean): boolean {
  const k = r.fahrer[i]!.kart;
  const blick = hinten ? k.fahrt + Math.PI : k.fahrt;
  return r.fahrer.some((o, j) => {
    if (j === i || o.kart.rettung > 0) return false;
    const dx = o.kart.x - k.x;
    const dz = o.kart.z - k.z;
    const d = Math.hypot(dx, dz);
    return d > 1 && d < weit && Math.abs(winkelDiff(Math.atan2(dz, dx), blick)) < kegel && Math.abs(o.kart.y - k.y) < 3;
  });
}

/**
 * Bots setzen Items mit Absicht ein (KART-PLAN: nach vorn, wenn jemand vor
 * ihnen ist, nach hinten zur Abwehr). Gibt `[zünden, rückwärts]`.
 */
export function botItemWahl(r: Rennen, i: number, dt: number): [boolean, boolean] {
  const f = r.fahrer[i]!;
  const k = f.kart;
  if (k.rettung > 0 || k.luft) return [false, false];
  if (f.kreisel > 0) {
    if (jemandIm(r, i, 26, 0.3, false)) return [true, false];
    return [false, false];
  }
  if (f.item === null || f.itemDreh > 0) return [false, false];
  f.itemUhr -= dt;
  const geduldig = f.itemUhr > -6;
  switch (f.item) {
    case 'fisch':
    case 'fisch3':
    case 'sturm':
      // Schub nur, wenn er nicht in einen Drift hineinschießt.
      return [f.itemUhr <= 0 && k.drift === 0, false];
    case 'schneeball':
      if (jemandIm(r, i, 30, 0.35, false)) return [f.itemUhr <= 0, false];
      if (jemandIm(r, i, 9, 0.5, true)) return [f.itemUhr <= 0, true];
      return [!geduldig, false];
    case 'qualle':
      if (jemandIm(r, i, 34, 0.4, false)) return [f.itemUhr <= 0, false];
      return [!geduldig, false];
    case 'oel':
      if (jemandIm(r, i, 14, 0.5, true)) return [f.itemUhr <= 0, true];
      return [!geduldig, true];
    case 'eisring':
    case 'schneeball3':
    case 'wolke':
    case 'gestoeber':
      return [f.itemUhr <= 0, false];
    case 'rutscher':
      return [f.itemUhr <= 0 && k.drift === 0, false];
    case 'moewe':
      // Klauen lohnt, wenn der Vordermann etwas hat; ferne Karts zeigen ihr Item nicht, dann eben nach Geduld.
      return [f.itemUhr <= 0 && (r.fahrer[vordermann(r, i)]?.item != null || !geduldig), false];
    case 'feder':
      // Nicht mitten im Drift: lieber auf gerader Bahn, nah an der Mitte.
      return [f.itemUhr <= 0 && k.drift === 0 && Math.abs(k.quer) < 0.3, false];
  }
}

/** Kleiner Helfer für Tests und Bühne: Abstand entlang der Strecke von a nach b. */
export function vorsprung(strecke: Strecke, a: Kart, b: Kart): number {
  return wegAbstand(strecke, fahrLage(strecke, a, a.x, a.z).s, fahrLage(strecke, b, b.x, b.z).s);
}
