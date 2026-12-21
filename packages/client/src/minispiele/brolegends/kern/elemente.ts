/**
 * BroLegends: Elemente und Fähigkeiten-Draft (Tom, 14.12.2026).
 *
 * Statt Champions wählt jeder seine vier Fähigkeiten selbst: Wer einen leeren Platz (Q, E, F, R) zum ersten Mal
 * lernt, bekommt drei Angebote aus dem Vorrat dieses Platzes — je Element eine oder zwei Fähigkeiten, die drei
 * Angebote immer aus verschiedenen Elementen. Gleiche Elemente stapeln sich wie bei Merge Tactics: Eins allein bringt nichts, ab
 * zwei gibt es einen kleinen Bonus, die starken kommen bei drei und vier.
 *
 * Seit dem 19.12.2026 zählt auch der Auto-Angriff (kern/autoangriff.ts): Er hat ein Element und wird vor dem Kampf
 * gewählt. Mit vier Fähigkeiten, dem Auto-Angriff und einem Meisterstück sind damit bis zu sechs eines Elements
 * möglich — die Boni haben deshalb die Stufen 2 bis 6 (Tom: „ich hatte ein Bild, da hatte ich so 5 Erde").
 *
 * Alle Zahlen der Boni stehen hier (`BONUS`), damit Tom sie an einer Stelle ändern kann. Das Konzept mit allen
 * Begründungen: docs/BROLEGENDS-ELEMENTE.md. Von Tom sind die Elemente Eis, Feuer, Blitz, Tier und Erde, die Boni von
 * Eis, Feuer und Blitz, die Regel „drei Angebote, verschiedene Elemente", dass das eigene Element nicht immer dabei
 * ist und es manchmal nur Neues gibt, und dass Meisterstücke mit Element mitzählen; die Boni von Tier und Erde und
 * die Zahlen dazwischen sind dazuerfunden. Das sechste Element, Dunkel, kam in Toms neunter Runde dazu (14.12.2026:
 * „dunkle Magie … Leben ziehen … wie so ein Dementor"); seine Fähigkeiten außer dem Seelenstrahl und seine Boni sind
 * Vorschläge.
 */

import { GEGENSTAENDE } from './laden';

export type Element = 'eis' | 'feuer' | 'blitz' | 'tier' | 'erde' | 'dunkel';
export const ELEMENT_REIHE: readonly Element[] = ['eis', 'feuer', 'blitz', 'tier', 'erde', 'dunkel'];

export interface Elementinfo {
  readonly name: string;
  readonly farbe: string;
  /** Ein Satz, wofür das Element steht — für Auswahl und Magierkarte. */
  readonly kurz: string;
}

export const ELEMENTE: Record<Element, Elementinfo> = {
  eis: { name: 'Eis', farbe: '#8fd8ff', kurz: 'Verlangsamen und einfrieren.' },
  feuer: { name: 'Feuer', farbe: '#ff7a3d', kurz: 'Mehr Schaden, alles brennt nach.' },
  blitz: { name: 'Blitz', farbe: '#ffe14d', kurz: 'Tempo, und am Ende zappt jeder Angriff.' },
  tier: { name: 'Tier', farbe: '#8fd16a', kurz: 'Leben, Lebensraub und ein Urinstinkt.' },
  erde: { name: 'Erde', farbe: '#c49a6c', kurz: 'Rüstung, Felsschild und standfest.' },
  dunkel: { name: 'Dunkel', farbe: '#a77bff', kurz: 'Leben stehlen, verfluchen, im Schatten verschwinden.' },
};

/** Das Zeichen eines Elements in `Zeichen.tsx` (die Fähigkeit „blitz" hat ihr eigenes). */
export const elementZeichen = (e: Element): string => `el-${e}`;

/**
 * Der Vorrat: je Element und Platz (Q, E, F, R = Ult) eine oder mehrere Fähigkeiten. Kennungen aus
 * `faehigkeiten.ts`. Eine Fähigkeit gehört zu genau einem Element und einem Platz. Kommt ein Element im Draft dran,
 * wird aus seiner Liste für diesen Platz eine gezogen. Wer tauschen will: hier eine Kennung ersetzen oder ergänzen.
 *
 * Seit Toms Wunsch nach mehr Abwechslung (14.12.2026) liegen auch wieder Fähigkeiten von früher im Angebot
 * (Maulsperre, Eiswand, Eiswirbel, Halsschwung, Galopp, Kaiserpinguin, Bambussnack), dazu neu Entzünden (Toms
 * „etwas in Richtung Ignite"), der Felshaken (Toms Haken: Gegner heranziehen oder sich an Fels ziehen) und der
 * Wirbelsturm (Toms Strudel, der alles auf einen Fleck zieht).
 */
export const VORRAT: Record<Element, readonly [readonly string[], readonly string[], readonly string[], readonly string[]]> = {
  eis: [['schneeball'], ['frostschock', 'maulsperre'], ['eisloch', 'eiswand', 'schneemann'], ['lawine', 'wirbel']],
  feuer: [['feuerball'], ['feuerfeld', 'entzuenden', 'irrlichter'], ['flammensprung'], ['meteor']],
  blitz: [['zap'], ['blitz'], ['blitzsprung'], ['donnerspeer', 'wirbelsturm']],
  tier: [['kopfnuss', 'halsschwung'], ['flossenhieb', 'moewen'], ['rutscher', 'galopp'], ['stampfer', 'kaiser']],
  erde: [['felsspalt', 'haken'], ['wurzelgriff', 'wurzelbrut'], ['steinhaut', 'bambussnack'], ['treibsand']],
  dunkel: [['seelenstrahl', 'fledermaeuse'], ['fluch'], ['schattenschritt'], ['seelenernte']],
};

/** Alle Fähigkeiten eines Elements, Platz für Platz hintereinander. */
export const vorratVon = (e: Element): string[] => VORRAT[e].flatMap((liste) => [...liste]);

const ELEMENT_VON = new Map<string, Element>(ELEMENT_REIHE.flatMap((e) => vorratVon(e).map((id) => [id, e] as const)));
const PLATZ_VON = new Map<string, number>(ELEMENT_REIHE.flatMap((e) => VORRAT[e].flatMap((liste, platz) => liste.map((id) => [id, platz] as const))));

/** Zu welchem Element eine Fähigkeit gehört (null: liegt in keinem Platz, etwa die Eiswand). */
export const elementVon = (id: string | undefined): Element | null => ELEMENT_VON.get(id ?? '') ?? null;
/** Auf welchem Platz eine Fähigkeit angeboten wird, −1 = auf keinem. */
export const platzVon = (id: string): number => PLATZ_VON.get(id) ?? -1;

/**
 * Mehr gleiche als sechs gibt es nicht: vier Fähigkeiten, der Auto-Angriff und ein Meisterstück. Die Boni haben die
 * Stufen 2 bis 6 (`STUFEN`).
 */
export const HOECHSTENS = 6;

const BIT: Record<Element, number> = { eis: 1, feuer: 2, blitz: 4, tier: 8, erde: 16, dunkel: 32 };

/**
 * Die Elemente der Meisterstücke in einer Tasche, jedes einmal. Tom (14.12.2026): Teure Gegenstände mit Element
 * zählen für die Synergie mit — so füllt man ein Element auf 4 auf, auch wenn der Draft es nicht mehr angeboten hat,
 * oder zieht nebenbei ein zweites hoch. Je Element zählt höchstens ein Gegenstand (zwei Frostzepter sind nicht zwei
 * Eis).
 */
export function taschenElemente(tasche: readonly number[]): Element[] {
  const da: Element[] = [];
  for (const nr of tasche) {
    const e = GEGENSTAENDE[nr]?.element;
    if (e && !da.includes(e)) da.push(e);
  }
  return da;
}

/**
 * Wie viele Fähigkeiten eines Kits zu jedem Element gehören, dazu je ein Meisterstück mit diesem Element aus der
 * Tasche (`taschenElemente`) und der Auto-Angriff (`auto`, sein Element). Leere Plätze (`''`) zählen nicht, mehr als
 * `HOECHSTENS` auch nicht. Für einen Pinguin im Ganzen: `zaehleHeld`.
 */
export function zaehle(kit: readonly string[], tasche: readonly number[] = [], auto: Element | null = null): Record<Element, number> {
  const n: Record<Element, number> = { eis: 0, feuer: 0, blitz: 0, tier: 0, erde: 0, dunkel: 0 };
  if (auto) n[auto] += 1;
  for (const id of kit) {
    const e = elementVon(id);
    if (e) n[e] += 1;
  }
  // Ohne neue Liste: Hier rechnet jeder Treffer mit (welt.ts, `anzahl`).
  let gesehen = 0;
  for (const nr of tasche) {
    const e = GEGENSTAENDE[nr]?.element;
    if (!e || gesehen & BIT[e]) continue;
    gesehen |= BIT[e];
    n[e] += 1;
  }
  for (const e of ELEMENT_REIHE) if (n[e] > HOECHSTENS) n[e] = HOECHSTENS;
  return n;
}

/** Was an einem Pinguin für die Elemente zählt: die vier Fähigkeiten, die Tasche und der Auto-Angriff. */
export interface Elementtraeger {
  readonly kit: readonly string[];
  readonly tasche: readonly number[];
  readonly auto: Element | null;
}

/**
 * Die Elemente eines Pinguins, alles zusammen: Fähigkeiten, je ein Meisterstück und der Auto-Angriff. Das ist die
 * eine Stelle, an der Kern und Anzeigen zählen — wer nur `kit` und `tasche` zählt, vergisst den Auto-Angriff.
 */
export const zaehleHeld = (h: Elementtraeger): Record<Element, number> => zaehle(h.kit, h.tasche, h.auto);

/**
 * Die Zahlen der Boni, je Element nach Anzahl (Stelle 0–6; 0 und 1 bringen nichts). Stufe 5 ist ein deutlicher
 * Schritt in den Zahlen, Stufe 6 bringt dazu eine eigene Wirkung (`…Ab: 6`).
 * Prozentwerte sind Prozent, Rüstung und Magieresistenz Punkte (kern/laden.ts erklärt die Rechnung).
 */
export const BONUS = {
  eis: {
    /** Jeder Fähigkeitstreffer macht das Ziel so viel Prozent langsamer („unterkühlt"), zusätzlich zu allem anderen. */
    kalt: [0, 0, 15, 30, 45, 55, 60],
    kaltDauer: 2,
    /** Frosthand ab 3: Nach einer gewirkten Fähigkeit friert die nächste Auto-Attacke ein — so lange (s). */
    frieren: [0, 0, 0, 1.0, 1.5, 1.75, 1.75],
    /** So lange wartet die Frosthand nach dem Wirken auf eine Auto-Attacke. */
    frostWarten: 4,
    /** Eiszeit bei 6: Wen die Frosthand einfriert, der ist so lange verwundbar (nimmt mehr Schaden, `WUND_FAKTOR`). */
    eiszeitAb: 6,
    eiszeitWund: 4,
  },
  feuer: {
    /** Mehr Schaden aller Fähigkeiten, in Prozent. */
    schaden: [0, 0, 15, 25, 35, 42, 50],
    magieresistenz: [0, 0, 5, 10, 15, 20, 25],
    /** Nachbrennen ab 3: Jeder Fähigkeitstreffer brennt so lange nach und macht dabei zusammen diesen Anteil des Treffers. */
    nachbrennenAb: 3,
    brandDauer: 5,
    brandAnteil: 0.4,
    /** Feuersbrunst bei 6: Das Nachbrennen macht diesen Anteil des Treffers statt `brandAnteil`. */
    brunstAb: 6,
    brunstAnteil: 0.7,
  },
  blitz: {
    tempo: [0, 0, 5, 10, 15, 18, 20],
    angriffstempo: [0, 0, 0, 10, 10, 20, 25],
    /** Entladung ab 4: Jede Auto-Attacke zappt — Zusatzschaden (Grund + je Stufe), ganz kurz betäubt, geladen. */
    entladungAb: 4,
    entladungSchaden: 15,
    entladungJeStufe: 3,
    entladungBetaeubt: 0.15,
    geladen: 5,
    /** Kettenblitz bei 6: Die Entladung springt auf so viele weitere Gegner im Umkreis über (Anteil ihres Schadens, lädt auf, betäubt nicht). */
    ketteAb: 6,
    ketteZiele: 2,
    ketteWeit: 5,
    ketteAnteil: 0.6,
  },
  tier: {
    /** Mehr Leben, in Prozent. */
    leben: [0, 0, 8, 12, 20, 25, 30],
    lebensraub: [0, 0, 0, 10, 15, 18, 22],
    /** Urinstinkt ab 4: Fällt das Leben unter die Schwelle, gibt es einen Schild (Anteil am Leben) — höchstens alle `abkling` s. */
    urinstinktAb: 4,
    schwelle: 0.35,
    schild: 0.25,
    dauer: 4,
    abkling: 40,
    /** Rudelinstinkt bei 6: Der Urinstinkt ist schon nach `rudelAbkling` s wieder bereit und heilt beim Auslösen diesen Anteil der Leben. */
    rudelAb: 6,
    rudelAbkling: 20,
    rudelHeil: 0.1,
  },
  erde: {
    ruestung: [0, 0, 7, 14, 20, 26, 32],
    magieresistenz: [0, 0, 5, 10, 15, 20, 25],
    /** Felshaut ab 3: Jede gewirkte Fähigkeit gibt einen Schild (Prozent vom Leben) für `felshautDauer` s. */
    felshaut: [0, 0, 0, 4, 7, 9, 11],
    felshautDauer: 3,
    /** Standfest ab 4: Betäubung, Festhalten und Verlangsamung enden um diesen Anteil früher. */
    standfestAb: 4,
    standfest: 0.25,
    /** Urgestein bei 6: Solange ein Schild hält, kommt nur dieser Anteil jedes Schadens durch. */
    urgesteinAb: 6,
    urgestein: 0.85,
  },
  dunkel: {
    /** Seelenraub: Fähigkeiten heilen um diesen Anteil ihres Schadens (Prozent). */
    seelenraub: [0, 0, 20, 30, 40, 45, 50],
    /** Seelenhunger ab 3: Wer unter der Schwelle ist, nimmt so viel mehr Fähigkeitsschaden (Prozent). */
    hunger: [0, 0, 0, 20, 30, 35, 40],
    schwelle: 0.3,
    /** Ab 4: Ein Kill heilt diesen Anteil der eigenen Leben. */
    killHeilAb: 4,
    killHeil: 0.15,
    /** Unersättlich bei 6: Der Seelenhunger gilt schon unter dieser Schwelle. */
    unersaettlichAb: 6,
    schwelleGross: 0.5,
  },
} as const;

/** Unter welchem Anteil der Leben der Seelenhunger gilt — bei 6 Dunkel früher (`unersaettlichAb`). */
export const hungerSchwelle = (dunkel: number): number => (dunkel >= BONUS.dunkel.unersaettlichAb ? BONUS.dunkel.schwelleGross : BONUS.dunkel.schwelle);

/** Was ein Element bei einer Anzahl bringt — in Worten, für Auswahl, Magierkarte und Infokarte. Leer bei 0 und 1. */
export function bonusText(e: Element, anzahl: number): string {
  const n = Math.min(HOECHSTENS, anzahl);
  if (n < 2) return '';
  const p = (x: number): string => `${String(x).replace('.', ',')}`;
  const pz = (x: number): string => p(Math.round(x * 100));
  switch (e) {
    case 'eis':
      return `Fähigkeitstreffer verlangsamen um ${BONUS.eis.kalt[n]} %${BONUS.eis.frieren[n]! > 0 ? ` · Frosthand: Nach jeder Fähigkeit friert die nächste Auto-Attacke ${p(BONUS.eis.frieren[n]!)} s ein` : ''}${n >= BONUS.eis.eiszeitAb ? ` · Eiszeit: Wen die Frosthand einfriert, der ist ${BONUS.eis.eiszeitWund} s verwundbar` : ''}`;
    case 'feuer':
      return `+${BONUS.feuer.schaden[n]} % Fähigkeitsschaden, +${BONUS.feuer.magieresistenz[n]} Magieresistenz${n >= BONUS.feuer.nachbrennenAb ? ` · Nachbrennen: Jeder Fähigkeitstreffer brennt ${BONUS.feuer.brandDauer} s` : ''}${n >= BONUS.feuer.brunstAb ? ` · Feuersbrunst: Das Nachbrennen macht ${pz(BONUS.feuer.brunstAnteil)} % des Treffers statt ${pz(BONUS.feuer.brandAnteil)} %` : ''}`;
    case 'blitz':
      return `+${BONUS.blitz.tempo[n]} % Tempo${BONUS.blitz.angriffstempo[n]! > 0 ? `, +${BONUS.blitz.angriffstempo[n]} % Angriffstempo` : ''}${n >= BONUS.blitz.entladungAb ? ' · Entladung: Jede Auto-Attacke zappt, betäubt ganz kurz und lädt auf' : ''}${n >= BONUS.blitz.ketteAb ? ` · Kettenblitz: Die Entladung springt auf bis zu ${BONUS.blitz.ketteZiele} weitere Gegner über` : ''}`;
    case 'tier':
      return `+${BONUS.tier.leben[n]} % Leben${BONUS.tier.lebensraub[n]! > 0 ? `, +${BONUS.tier.lebensraub[n]} % Lebensraub` : ''}${n >= BONUS.tier.urinstinktAb ? ` · Urinstinkt: Unter ${pz(BONUS.tier.schwelle)} % Leben ein Schild (alle ${n >= BONUS.tier.rudelAb ? BONUS.tier.rudelAbkling : BONUS.tier.abkling} s)` : ''}${n >= BONUS.tier.rudelAb ? ` · Rudelinstinkt: Der Urinstinkt heilt dazu ${pz(BONUS.tier.rudelHeil)} % der Leben` : ''}`;
    case 'dunkel':
      return `Fähigkeiten heilen dich um ${BONUS.dunkel.seelenraub[n]} % ihres Schadens${BONUS.dunkel.hunger[n]! > 0 ? ` · Seelenhunger: Wer unter ${pz(hungerSchwelle(n))} % Leben ist, nimmt ${BONUS.dunkel.hunger[n]} % mehr Fähigkeitsschaden` : ''}${n >= BONUS.dunkel.killHeilAb ? ` · Ein Kill heilt dich um ${pz(BONUS.dunkel.killHeil)} %` : ''}${n >= BONUS.dunkel.unersaettlichAb ? ` · Unersättlich: Der Seelenhunger gilt schon unter ${pz(BONUS.dunkel.schwelleGross)} % Leben` : ''}`;
    case 'erde':
      return `+${BONUS.erde.ruestung[n]} Rüstung, +${BONUS.erde.magieresistenz[n]} Magieresistenz${BONUS.erde.felshaut[n]! > 0 ? ` · Felshaut: Jede Fähigkeit gibt ${BONUS.erde.felshaut[n]} % Schild` : ''}${n >= BONUS.erde.standfestAb ? ` · Standfest: Kontrolle auf dir endet ${pz(BONUS.erde.standfest)} % früher` : ''}${n >= BONUS.erde.urgesteinAb ? ` · Urgestein: Solange ein Schild hält, nimmst du ${pz(1 - BONUS.erde.urgestein)} % weniger Schaden` : ''}`;
  }
}

/** Die Stufen, die ein Element überhaupt hat — für die Übersicht und jede Leiste, die Stufen zeigt. */
export const STUFEN = [2, 3, 4, 5, 6] as const;

/** Die Werte, die die Elemente eines Kits zusammen bringen (Prozent und Punkte wie im Laden). */
export function elementWerte(kit: readonly string[], tasche: readonly number[] = [], auto: Element | null = null): { ruestung: number; magieresistenz: number; tempo: number; angriffstempo: number; lebensraub: number } {
  const n = zaehle(kit, tasche, auto);
  const i = (e: Element): number => n[e];
  return {
    ruestung: BONUS.erde.ruestung[i('erde')]!,
    magieresistenz: BONUS.feuer.magieresistenz[i('feuer')]! + BONUS.erde.magieresistenz[i('erde')]!,
    tempo: BONUS.blitz.tempo[i('blitz')]!,
    angriffstempo: BONUS.blitz.angriffstempo[i('blitz')]!,
    lebensraub: BONUS.tier.lebensraub[i('tier')]!,
  };
}

// ---------------------------------------------------------------------------
// Draft
// ---------------------------------------------------------------------------

/** Zufall aus Saat, Sitz und Platz (mulberry32): Jedes Gerät rechnet dieselben Angebote, ohne Funk. */
function wuerfel(saat: number, sitz: number, platz: number): () => number {
  let t = ((saat >>> 0) ^ Math.imul(sitz + 1, 0x9e3779b9) ^ Math.imul(platz + 7, 0x85ebca6b)) >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** So viele Angebote gibt es je Wahl. */
export const ANGEBOTE = 3;

/**
 * Wie das Angebot gemischt wird, sobald man schon Fähigkeiten hat (Tom, 14.12.2026: das häufigste Element soll
 * nicht immer dabei sein, und ab und zu soll es nur Neues geben). Der Rest ist ein freier Zug aus allen Elementen.
 */
export const MISCHUNG = {
  /** So oft ist das häufigste eigene Element sicher dabei. */
  eigenes: 0.5,
  /** So oft gibt es nur Elemente, die man noch nicht hat — dann muss man etwas Neues nehmen. */
  nurNeu: 0.25,
} as const;

/** Fisher-Yates mit dem Würfel des Angebots. */
function mische<T>(liste: T[], z: () => number): T[] {
  for (let i = liste.length - 1; i > 0; i -= 1) {
    const j = Math.floor(z() * (i + 1));
    [liste[i], liste[j]] = [liste[j]!, liste[i]!];
  }
  return liste;
}

/**
 * Die drei Fähigkeiten, aus denen ein Pinguin für einen Platz wählt. Immer drei verschiedene Elemente (Tom). Hat er
 * auf anderen Plätzen schon Fähigkeiten, wird gewürfelt (`MISCHUNG`): Mal ist sein häufigstes Element sicher dabei,
 * mal gibt es nur Elemente, die er noch nicht hat, sonst drei beliebige. Aus jedem Element kommt eine der
 * Fähigkeiten, die es für diesen Platz gibt. Saat, Sitz und Platz legen alles fest — jedes Gerät rechnet dasselbe.
 */
export function angebot(saat: number, sitz: number, platz: number, kit: readonly string[]): string[] {
  const z = wuerfel(saat, sitz, platz);
  const andere = kit.filter((_, p) => p !== platz);
  const n = zaehle(andere);
  const meist = Math.max(...ELEMENT_REIHE.map((e) => n[e]));
  const art = z();
  let wahl: Element[];
  if (meist > 0 && art < MISCHUNG.eigenes) {
    const fuehrend = ELEMENT_REIHE.filter((e) => n[e] === meist);
    const gesetzt = fuehrend[Math.floor(z() * fuehrend.length)]!;
    wahl = [gesetzt, ...mische(ELEMENT_REIHE.filter((e) => e !== gesetzt), z)].slice(0, ANGEBOTE);
  } else if (meist > 0 && art < MISCHUNG.eigenes + MISCHUNG.nurNeu) {
    // Nur Neues; hat er schon drei Elemente, bleiben zwei neue, das dritte Angebot kommt aus dem Rest.
    const neu = mische(ELEMENT_REIHE.filter((e) => n[e] === 0), z);
    const alt = mische(ELEMENT_REIHE.filter((e) => n[e] > 0), z);
    wahl = [...neu, ...alt].slice(0, ANGEBOTE);
  } else {
    wahl = mische([...ELEMENT_REIHE], z).slice(0, ANGEBOTE);
  }
  // Die Reihenfolge noch einmal mischen: Das eigene Element soll nicht immer links stehen.
  mische(wahl, z);
  return wahl.map((e) => {
    const liste = VORRAT[e][platz]!;
    return liste[Math.floor(z() * liste.length)]!;
  });
}

/**
 * Was eine Wahl an Element-Bonus bringt — für die Vorschau auf der Karte: das Element, die Anzahl vorher und
 * nachher und der Bonus, der damit gilt (leer, solange es weniger als zwei sind). Meisterstücke mit Element in der
 * Tasche und der Auto-Angriff zählen mit.
 */
export function vorschau(kit: readonly string[], platz: number, id: string, tasche: readonly number[] = [], auto: Element | null = null): { element: Element; vorher: number; nachher: number; text: string } | null {
  const e = elementVon(id);
  if (!e) return null;
  const neu = [...kit];
  neu[platz] = id;
  const vorher = zaehle(kit, tasche, auto)[e];
  const nachher = zaehle(neu, tasche, auto)[e];
  return { element: e, vorher, nachher, text: bonusText(e, nachher) };
}
