/**
 * BroLegends: Elemente und Fähigkeiten-Draft (Tom, 14.12.2026).
 *
 * Statt Champions wählt jeder seine vier Fähigkeiten selbst: Wer einen leeren Platz (Q, E, F, R) zum ersten Mal
 * lernt, bekommt drei Angebote aus dem Vorrat dieses Platzes — fünf Fähigkeiten, eine je Element, die drei immer
 * aus verschiedenen Elementen. Gleiche Elemente stapeln sich wie bei Merge Tactics: Eins allein bringt nichts, ab
 * zwei gibt es einen kleinen Bonus, die starken kommen bei drei und vier.
 *
 * Alle Zahlen der Boni stehen hier (`BONUS`), damit Tom sie an einer Stelle ändern kann. Das Konzept mit allen
 * Begründungen: docs/BROLEGENDS-ELEMENTE.md. Von Tom sind die Elemente Eis, Feuer, Blitz, Tier und Erde, die Boni von
 * Eis, Feuer und Blitz und die Regel „drei Angebote, verschiedene Elemente"; die Boni von Tier und Erde, die Zahlen
 * dazwischen und „ein eigenes Element ist immer dabei" sind dazuerfunden.
 */

export type Element = 'eis' | 'feuer' | 'blitz' | 'tier' | 'erde';
export const ELEMENT_REIHE: readonly Element[] = ['eis', 'feuer', 'blitz', 'tier', 'erde'];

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
};

/** Das Zeichen eines Elements in `Zeichen.tsx` (die Fähigkeit „blitz" hat ihr eigenes). */
export const elementZeichen = (e: Element): string => `el-${e}`;

/**
 * Der Vorrat: je Element eine Fähigkeit auf Q, E, F und R (Ult). Kennungen aus `faehigkeiten.ts`. Eine Fähigkeit
 * gehört zu genau einem Element und einem Platz. Wer tauschen will: hier eine Kennung ersetzen, fertig.
 */
export const VORRAT: Record<Element, readonly [string, string, string, string]> = {
  eis: ['schneeball', 'frostschock', 'eisloch', 'lawine'],
  feuer: ['feuerball', 'feuerfeld', 'flammensprung', 'meteor'],
  blitz: ['zap', 'blitz', 'blitzsprung', 'donnerspeer'],
  tier: ['kopfnuss', 'flossenhieb', 'rutscher', 'stampfer'],
  erde: ['felsspalt', 'wurzelgriff', 'steinhaut', 'treibsand'],
};

const ELEMENT_VON = new Map<string, Element>(ELEMENT_REIHE.flatMap((e) => VORRAT[e].map((id) => [id, e] as const)));
const PLATZ_VON = new Map<string, number>(ELEMENT_REIHE.flatMap((e) => VORRAT[e].map((id, platz) => [id, platz] as const)));

/** Zu welchem Element eine Fähigkeit gehört (null: liegt in keinem Platz, etwa die Eiswand). */
export const elementVon = (id: string | undefined): Element | null => ELEMENT_VON.get(id ?? '') ?? null;
/** Auf welchem Platz eine Fähigkeit angeboten wird, −1 = auf keinem. */
export const platzVon = (id: string): number => PLATZ_VON.get(id) ?? -1;

/** Wie viele Fähigkeiten eines Kits zu jedem Element gehören. Leere Plätze (`''`) zählen nicht. */
export function zaehle(kit: readonly string[]): Record<Element, number> {
  const n: Record<Element, number> = { eis: 0, feuer: 0, blitz: 0, tier: 0, erde: 0 };
  for (const id of kit) {
    const e = elementVon(id);
    if (e) n[e] += 1;
  }
  return n;
}

/**
 * Die Zahlen der Boni, je Element nach Anzahl gleicher Fähigkeiten (Stelle 0–4; 0 und 1 bringen nichts).
 * Prozentwerte sind Prozent, Rüstung und Magieresistenz Punkte (kern/laden.ts erklärt die Rechnung).
 */
export const BONUS = {
  eis: {
    /** Jeder Fähigkeitstreffer macht das Ziel so viel Prozent langsamer („unterkühlt"), zusätzlich zu allem anderen. */
    kalt: [0, 0, 10, 20, 35],
    kaltDauer: 2,
    /** Frosthand ab 3: Nach einer gewirkten Fähigkeit friert die nächste Auto-Attacke ein — so lange (s). */
    frieren: [0, 0, 0, 0.6, 1.0],
    /** So lange wartet die Frosthand nach dem Wirken auf eine Auto-Attacke. */
    frostWarten: 4,
  },
  feuer: {
    /** Mehr Schaden aller Fähigkeiten, in Prozent. */
    schaden: [0, 0, 10, 20, 30],
    magieresistenz: [0, 0, 5, 10, 15],
    /** Nachbrennen ab 3: Jeder Fähigkeitstreffer brennt so lange nach und macht dabei zusammen diesen Anteil des Treffers. */
    nachbrennenAb: 3,
    brandDauer: 5,
    brandAnteil: 0.25,
  },
  blitz: {
    tempo: [0, 0, 5, 10, 15],
    angriffstempo: [0, 0, 0, 15, 15],
    /** Entladung bei 4: Jede Auto-Attacke zappt — Zusatzschaden (Grund + je Stufe), ganz kurz betäubt, geladen. */
    entladungAb: 4,
    entladungSchaden: 25,
    entladungJeStufe: 4,
    entladungBetaeubt: 0.15,
    geladen: 5,
  },
  tier: {
    /** Mehr Leben, in Prozent. */
    leben: [0, 0, 10, 15, 25],
    lebensraub: [0, 0, 0, 10, 15],
    /** Urinstinkt bei 4: Fällt das Leben unter die Schwelle, gibt es einen Schild (Anteil am Leben) — höchstens alle `abkling` s. */
    urinstinktAb: 4,
    schwelle: 0.35,
    schild: 0.25,
    dauer: 4,
    abkling: 40,
  },
  erde: {
    ruestung: [0, 0, 10, 20, 30],
    magieresistenz: [0, 0, 5, 10, 15],
    /** Felshaut ab 3: Jede gewirkte Fähigkeit gibt einen Schild (Prozent vom Leben) für `felshautDauer` s. */
    felshaut: [0, 0, 0, 6, 10],
    felshautDauer: 3,
    /** Standfest bei 4: Betäubung, Festhalten und Verlangsamung enden um diesen Anteil früher. */
    standfestAb: 4,
    standfest: 0.35,
  },
} as const;

/** Was ein Element bei einer Anzahl bringt — in Worten, für Auswahl, Magierkarte und Infokarte. Leer bei 0 und 1. */
export function bonusText(e: Element, anzahl: number): string {
  const n = Math.min(4, anzahl);
  if (n < 2) return '';
  const p = (x: number): string => `${String(x).replace('.', ',')}`;
  switch (e) {
    case 'eis':
      return n < 3 ? `Fähigkeitstreffer verlangsamen um ${BONUS.eis.kalt[n]} %` : `Fähigkeitstreffer verlangsamen um ${BONUS.eis.kalt[n]} % · Frosthand: Nach jeder Fähigkeit friert die nächste Auto-Attacke ${p(BONUS.eis.frieren[n])} s ein`;
    case 'feuer':
      return `+${BONUS.feuer.schaden[n]} % Fähigkeitsschaden, +${BONUS.feuer.magieresistenz[n]} Magieresistenz${n >= BONUS.feuer.nachbrennenAb ? ` · Nachbrennen: Jeder Fähigkeitstreffer brennt ${BONUS.feuer.brandDauer} s` : ''}`;
    case 'blitz':
      return `+${BONUS.blitz.tempo[n]} % Tempo${BONUS.blitz.angriffstempo[n] > 0 ? `, +${BONUS.blitz.angriffstempo[n]} % Angriffstempo` : ''}${n >= BONUS.blitz.entladungAb ? ' · Entladung: Jede Auto-Attacke zappt, betäubt ganz kurz und lädt auf' : ''}`;
    case 'tier':
      return `+${BONUS.tier.leben[n]} % Leben${BONUS.tier.lebensraub[n] > 0 ? `, +${BONUS.tier.lebensraub[n]} % Lebensraub` : ''}${n >= BONUS.tier.urinstinktAb ? ` · Urinstinkt: Unter ${BONUS.tier.schwelle * 100} % Leben ein Schild (alle ${BONUS.tier.abkling} s)` : ''}`;
    case 'erde':
      return `+${BONUS.erde.ruestung[n]} Rüstung, +${BONUS.erde.magieresistenz[n]} Magieresistenz${BONUS.erde.felshaut[n] > 0 ? ` · Felshaut: Jede Fähigkeit gibt ${BONUS.erde.felshaut[n]} % Schild` : ''}${n >= BONUS.erde.standfestAb ? ' · Standfest: Kontrolle auf dir endet 35 % früher' : ''}`;
  }
}

/** Die Stufen, die ein Element überhaupt hat — für die Übersicht. */
export const STUFEN = [2, 3, 4] as const;

/** Die Werte, die die Elemente eines Kits zusammen bringen (Prozent und Punkte wie im Laden). */
export function elementWerte(kit: readonly string[]): { ruestung: number; magieresistenz: number; tempo: number; angriffstempo: number; lebensraub: number } {
  const n = zaehle(kit);
  const i = (e: Element): number => Math.min(4, n[e]);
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
 * Die drei Fähigkeiten, aus denen ein Pinguin für einen Platz wählt. Immer drei verschiedene Elemente (Tom). Hat er
 * auf anderen Plätzen schon Fähigkeiten, ist eine aus seinem häufigsten Element sicher dabei — sonst käme man auf
 * vier gleiche nur in gut jedem fünften Spiel. Bei Gleichstand entscheidet der Zufall, welches.
 */
export function angebot(saat: number, sitz: number, platz: number, kit: readonly string[]): string[] {
  const z = wuerfel(saat, sitz, platz);
  const andere = kit.filter((_, p) => p !== platz);
  const n = zaehle(andere);
  const meist = Math.max(...ELEMENT_REIHE.map((e) => n[e]));
  const gesetzt: Element[] = [];
  if (meist > 0) {
    const fuehrend = ELEMENT_REIHE.filter((e) => n[e] === meist);
    gesetzt.push(fuehrend[Math.floor(z() * fuehrend.length)]!);
  }
  // Der Rest gemischt (Fisher-Yates).
  const rest = ELEMENT_REIHE.filter((e) => !gesetzt.includes(e));
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(z() * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  const wahl = [...gesetzt, ...rest].slice(0, ANGEBOTE);
  // Die Reihenfolge noch einmal mischen: Das eigene Element soll nicht immer links stehen.
  for (let i = wahl.length - 1; i > 0; i -= 1) {
    const j = Math.floor(z() * (i + 1));
    [wahl[i], wahl[j]] = [wahl[j]!, wahl[i]!];
  }
  return wahl.map((e) => VORRAT[e][platz]!);
}

/**
 * Was eine Wahl an Element-Bonus bringt — für die Vorschau auf der Karte: das Element, die Anzahl vorher und
 * nachher und der Bonus, der damit gilt (leer, solange es weniger als zwei sind).
 */
export function vorschau(kit: readonly string[], platz: number, id: string): { element: Element; vorher: number; nachher: number; text: string } | null {
  const e = elementVon(id);
  if (!e) return null;
  const neu = [...kit];
  neu[platz] = id;
  const vorher = zaehle(kit)[e];
  const nachher = zaehle(neu)[e];
  return { element: e, vorher, nachher, text: bonusText(e, nachher) };
}
