/**
 * BroLegends: die Champions (Tom, 12.12.2026).
 *
 * „Und zwar gibt es jetzt Champions, dass man nicht mehr so frei wählen kann. … Wir brauchen insgesamt
 * 4 Champions. Pinguin, Panda, Giraffe und noch Krabbe." Jeder Champion bringt vier feste Fähigkeiten mit
 * (Q, E, F und die Ult auf R, `kit` — Kennungen aus `faehigkeiten.ts`) und eigene Grundwerte. Gewählt wird vor
 * dem Start; im Spiel bleibt der Champion, wie er ist — stärker wird man über Ränge (ein Punkt je Stufe) und
 * über den Laden (`kern/laden.ts`).
 *
 * Von Tom stammen der Pinguin (Bauchrutscher, Schneeball, Eisloch, Lawine als Ult), bei der Giraffe die Kopfnuss
 * und der Stampfer und bei der Krabbe der Haken. Den Rest habe ich dazuerfunden, jeweils so, dass der Champion
 * eine erkennbare Rolle hat: Der Pinguin wirft von weitem, die Giraffe hält auf Abstand und wirft alle hoch, der
 * Panda geht rein und hält viel aus, die Krabbe holt sich einen heran und lässt ihn nicht mehr los.
 */

export interface Champion {
  readonly id: string;
  readonly name: string;
  /** In zwei, drei Worten, was er ist — für die Auswahl. */
  readonly rolle: string;
  /** Ein Satz, wie er sich spielt. */
  readonly text: string;
  readonly farbe: string;
  /** Die vier Fähigkeiten auf Q, E, F, R (Ult). */
  readonly kit: readonly [string, string, string, string];
  readonly hp: number;
  readonly hpJeStufe: number;
  readonly schaden: number;
  readonly schadenJeStufe: number;
  /** Reichweite des Grundangriffs, vom eigenen Mittelpunkt bis zum Rand des Ziels. */
  readonly reichweite: number;
  /** Sekunden zwischen zwei Grundangriffen. */
  readonly takt: number;
  readonly tempo: number;
  readonly radius: number;
  /** Grundwerte der Abwehr (kern/laden.ts erklärt die Rechnung). Nahkämpfer bringen mehr mit: Sie müssen hinein. */
  readonly ruestung: number;
  readonly magieresistenz: number;
  /** Nahkämpfer schlagen sofort zu; Fernkämpfer werfen ein Geschoss, das erst fliegen muss. */
  readonly nah: boolean;
  /** Wie hoch die Figur ist — so hoch hängen Lebensbalken und Zustandsschild. */
  readonly hoehe: number;
  /** In dieser Reihenfolge kauft der Bot ein (fertige Gegenstände, `kern/laden.ts`). */
  readonly bau: readonly string[];
}

export const CHAMPIONS: readonly Champion[] = [
  {
    id: 'pinguin',
    name: 'Pinguin',
    rolle: 'Fernkampf · Zauberer',
    text: 'Wirft Schneebälle von weit weg, rutscht auf dem Bauch in den Kampf und taucht durchs Eisloch wieder hinaus. Seine Lawine reißt alles mit.',
    farbe: '#7fd0ff',
    kit: ['schneeball', 'rutscher', 'eisloch', 'lawine'],
    hp: 700,
    hpJeStufe: 90,
    schaden: 66,
    schadenJeStufe: 8,
    reichweite: 7.0,
    takt: 0.72,
    tempo: 6.0,
    radius: 0.8,
    ruestung: 0,
    magieresistenz: 0,
    nah: false,
    hoehe: 3.9,
    bau: ['zauberstab', 'frostfoliant', 'gletscherkrone', 'sturmstiefel', 'geisterschleier', 'zauberstab'],
  },
  {
    id: 'panda',
    name: 'Panda',
    rolle: 'Nahkampf · Brocken',
    text: 'Hält am meisten aus. Springt mit dem Bambusstab mitten hinein, futtert sich im Kampf wieder gesund und wächst zum Riesenpanda.',
    farbe: '#8fd16a',
    kit: ['bambushieb', 'bambussprung', 'bambussnack', 'riesenpanda'],
    hp: 680,
    hpJeStufe: 95,
    schaden: 54,
    schadenJeStufe: 8,
    reichweite: 2.8,
    takt: 0.95,
    tempo: 6.0,
    radius: 0.9,
    ruestung: 18,
    magieresistenz: 14,
    nah: true,
    hoehe: 4.0,
    bau: ['walrosspanzer', 'kriegshammer', 'geisterschleier', 'eisenstiefel', 'bollwerk', 'gletscherkrone'],
  },
  {
    id: 'giraffe',
    name: 'Giraffe',
    rolle: 'Mittlere Reichweite · Kontrolle',
    text: 'Der lange Hals reicht weit: Die Kopfnuss betäubt aus der Ferne, der Halsschwung fegt Angreifer weg, und der Stampfer wirft alle ringsum in die Luft.',
    farbe: '#f2c14e',
    kit: ['kopfnuss', 'halsschwung', 'galopp', 'stampfer'],
    hp: 680,
    hpJeStufe: 88,
    schaden: 62,
    schadenJeStufe: 8.5,
    reichweite: 5.0,
    takt: 0.82,
    tempo: 5.8,
    radius: 0.85,
    ruestung: 10,
    magieresistenz: 8,
    nah: true,
    hoehe: 6.2,
    bau: ['kriegshammer', 'frostfoliant', 'sturmstiefel', 'eisklinge', 'walrosspanzer', 'geisterschleier'],
  },
  {
    id: 'krabbe',
    name: 'Krabbe',
    rolle: 'Nahkampf · Fänger',
    text: 'Holt sich einen Gegner mit dem Scherenhaken heran, hält ihn mit der Zange fest und sperrt mit dem Mahlstrom den Fluchtweg.',
    farbe: '#ff7a5c',
    kit: ['haken', 'zange', 'panzerung', 'mahlstrom'],
    hp: 650,
    hpJeStufe: 90,
    schaden: 52,
    schadenJeStufe: 9,
    reichweite: 3.0,
    takt: 0.85,
    tempo: 6.1,
    radius: 0.95,
    ruestung: 16,
    magieresistenz: 10,
    nah: true,
    hoehe: 3.0,
    bau: ['sturmfeder', 'eisklinge', 'walrosspanzer', 'eisenstiefel', 'geisterschleier', 'kriegshammer'],
  },
];

export const CHAMPION = { pinguin: 0, panda: 1, giraffe: 2, krabbe: 3 } as const;

/** Der Champion unter einer Nummer; eine unbekannte Nummer ergibt den Pinguin (so bleibt eine Welt immer spielbar). */
export const champion = (nr: number): Champion => CHAMPIONS[nr] ?? CHAMPIONS[0]!;

/** Nummer eines Champions aus seiner Kennung, −1 = unbekannt. */
export const championNr = (id: string): number => CHAMPIONS.findIndex((c) => c.id === id);

/** Ist das eine gültige Champion-Nummer? Für alles, was von außen kommt (Sicht, Funk, Adresszeile). */
export const istChampion = (nr: unknown): nr is number => typeof nr === 'number' && Number.isInteger(nr) && nr >= 0 && nr < CHAMPIONS.length;

/**
 * Welchen Champion ein Bot spielt: aus der Saat der Partie und seinem Sitz — so kommt jedes Gerät auf denselben,
 * ohne dass darüber gefunkt werden müsste, und nicht jede Runde sieht gleich aus.
 */
export function botChampion(saat: number, sitz: number): number {
  let t = ((saat >>> 0) + 0x9e3779b9 * (sitz + 1)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) % CHAMPIONS.length;
}
