/**
 * BroLegends: der Laden.
 *
 * Für Vasallen, Monster, Türme und Kills gibt es Münzen. Am eigenen Stützpunkt (und solange man liegt) kauft man
 * davon Gegenstände — seit dem 12.12.2026 zum Zusammenbauen (Tom: „im Shop machen wir jetzt auch wie bei League
 * of Legends Items, die man bauen kann … Buch für Zauberstärke, Magieresistenz und so").
 *
 * **Grundteile** kosten wenig und bringen einen Wert. **Fertige Gegenstände** bestehen aus zwei Grundteilen und
 * einem Aufpreis; wer die Teile schon in der Tasche hat, zahlt nur noch den Rest. In die Tasche passen sechs
 * Gegenstände. Verkaufen geht auch, zu 60 % des Preises.
 *
 * **Die Werte** sind Zahlen wie beim Vorbild, damit man sie vergleichen kann:
 * - Leben und Angriff zählen einfach dazu.
 * - Rüstung dämpft Grundangriffe, Magieresistenz dämpft Fähigkeiten: Es bleibt 100 / (100 + Wert) vom Schaden.
 *   40 Rüstung nehmen also 29 %, 100 die Hälfte — mehr hilft immer, aber nie ganz.
 * - Zauberstärke: je Punkt 1 % mehr Schaden der eigenen Fähigkeiten.
 * - Fähigkeitstempo: Abklingzeiten laufen um diesen Anteil schneller (20 → jede Fähigkeit ein Sechstel früher).
 * - Tempo und Angriffstempo in Prozent, Lebensraub als Anteil vom Schaden der eigenen Grundangriffe.
 */

export interface Werte {
  leben: number;
  angriff: number;
  ruestung: number;
  magieresistenz: number;
  zauberstaerke: number;
  /** Lauftempo in Prozent. */
  tempo: number;
  faehigkeitstempo: number;
  /** Angriffstempo in Prozent. */
  angriffstempo: number;
  /** Lebensraub in Prozent. */
  lebensraub: number;
}

export const WERT_REIHE = ['leben', 'angriff', 'ruestung', 'magieresistenz', 'zauberstaerke', 'tempo', 'faehigkeitstempo', 'angriffstempo', 'lebensraub'] as const satisfies readonly (keyof Werte)[];

/** Wie ein Wert heißt, welches Zeichen er hat und ob hinter der Zahl ein Prozent steht. */
export const WERT_INFO: Record<keyof Werte, { name: string; zeichen: string; prozent: boolean; text: string }> = {
  leben: { name: 'Leben', zeichen: 'fischherz', prozent: false, text: 'So viel hältst du aus.' },
  angriff: { name: 'Angriff', zeichen: 'eisdolch', prozent: false, text: 'Schaden deiner Grundangriffe.' },
  ruestung: { name: 'Rüstung', zeichen: 'lederwams', prozent: false, text: 'Dämpft Grundangriffe von Champions, Vasallen, Monstern und Türmen.' },
  magieresistenz: { name: 'Magieresistenz', zeichen: 'wollumhang', prozent: false, text: 'Dämpft den Schaden gegnerischer Fähigkeiten.' },
  zauberstaerke: { name: 'Zauberstärke', zeichen: 'zauberbuch', prozent: false, text: 'Je Punkt 1 % mehr Schaden deiner Fähigkeiten.' },
  tempo: { name: 'Tempo', zeichen: 'flitzeschuhe', prozent: true, text: 'Du läufst schneller.' },
  faehigkeitstempo: { name: 'Fähigkeitstempo', zeichen: 'sanduhr', prozent: false, text: 'Deine Fähigkeiten sind schneller wieder bereit.' },
  angriffstempo: { name: 'Angriffstempo', zeichen: 'federhandschuh', prozent: true, text: 'Du greifst öfter an.' },
  lebensraub: { name: 'Lebensraub', zeichen: 'eisklinge', prozent: true, text: 'So viel vom Schaden deiner Grundangriffe heilt dich.' },
};

/** Mehr als das zählt nicht — sonst gewinnt, wer sechsmal dieselben Schuhe kauft. */
export const WERT_GRENZE: Partial<Record<keyof Werte, number>> = { tempo: 30, angriffstempo: 120, lebensraub: 30 };

export const leereWerte = (): Werte => ({ leben: 0, angriff: 0, ruestung: 0, magieresistenz: 0, zauberstaerke: 0, tempo: 0, faehigkeitstempo: 0, angriffstempo: 0, lebensraub: 0 });

export interface Gegenstand {
  readonly id: string;
  readonly name: string;
  /** Der volle Preis — bei fertigen Gegenständen samt der Teile. */
  readonly preis: number;
  /** Die Teile, aus denen er gebaut wird (Kennungen); leer bei Grundteilen. */
  readonly aus: readonly string[];
  readonly werte: Partial<Werte>;
  /** Wozu man ihn kauft — ein, zwei Sätze für den Händler. */
  readonly wozu: string;
}

/** Die Reihenfolge ist zugleich die Nummer, unter der ein Gegenstand in der Tasche liegt und durch den Funk reist. */
export const GEGENSTAENDE: readonly Gegenstand[] = [
  // ---- Grundteile ----
  { id: 'fischherz', name: 'Fischherz', preis: 250, aus: [], werte: { leben: 120 }, wozu: 'Mehr Leben. Hilft gegen alles und steckt in vielen dicken Gegenständen.' },
  { id: 'eisdolch', name: 'Eisdolch', preis: 250, aus: [], werte: { angriff: 10 }, wozu: 'Deine Grundangriffe treffen härter: Vasallen, Monster und Türme fallen schneller.' },
  { id: 'lederwams', name: 'Lederwams', preis: 220, aus: [], werte: { ruestung: 15 }, wozu: 'Rüstung gegen Grundangriffe — von Champions, Vasallen, Monstern und Türmen.' },
  { id: 'wollumhang', name: 'Wollumhang', preis: 220, aus: [], werte: { magieresistenz: 15 }, wozu: 'Magieresistenz gegen alles, was aus einer Fähigkeit kommt.' },
  { id: 'zauberbuch', name: 'Zauberbuch', preis: 250, aus: [], werte: { zauberstaerke: 10 }, wozu: 'Zauberstärke: Deine Fähigkeiten richten mehr Schaden an.' },
  { id: 'flitzeschuhe', name: 'Flitzeschuhe', preis: 220, aus: [], werte: { tempo: 5 }, wozu: 'Schneller laufen: besser nachsetzen, leichter entkommen.' },
  { id: 'sanduhr', name: 'Sanduhr', preis: 220, aus: [], werte: { faehigkeitstempo: 10 }, wozu: 'Deine Fähigkeiten sind früher wieder bereit.' },
  { id: 'federhandschuh', name: 'Federhandschuh', preis: 220, aus: [], werte: { angriffstempo: 15 }, wozu: 'Du greifst öfter an.' },
  // ---- Fertige Gegenstände ----
  { id: 'walrosspanzer', name: 'Walrosspanzer', preis: 850, aus: ['fischherz', 'lederwams'], werte: { leben: 300, ruestung: 40 }, wozu: 'Viel Leben und viel Rüstung. Für alle, die vorn stehen und gegen Gegner, die viel zuschlagen.' },
  { id: 'geisterschleier', name: 'Geisterschleier', preis: 850, aus: ['fischherz', 'wollumhang'], werte: { leben: 300, magieresistenz: 40 }, wozu: 'Viel Leben und viel Magieresistenz. Gegen Gegner, die dich mit Fähigkeiten zerlegen.' },
  { id: 'bollwerk', name: 'Bollwerk', preis: 800, aus: ['lederwams', 'wollumhang'], werte: { leben: 120, ruestung: 30, magieresistenz: 30 }, wozu: 'Rüstung und Magieresistenz in einem — wenn der Gegner beides kann.' },
  { id: 'eisklinge', name: 'Eisklinge', preis: 850, aus: ['eisdolch', 'eisdolch'], werte: { angriff: 28, lebensraub: 10 }, wozu: 'Viel Angriff, und jeder Grundangriff heilt dich ein wenig. Für lange Kämpfe und den Dschungel.' },
  { id: 'sturmfeder', name: 'Sturmfeder', preis: 850, aus: ['eisdolch', 'federhandschuh'], werte: { angriff: 16, angriffstempo: 40 }, wozu: 'Du schlägst viel öfter zu. Reißt Türme ein und zermürbt jeden, der stehen bleibt.' },
  { id: 'kriegshammer', name: 'Kriegshammer', preis: 850, aus: ['eisdolch', 'fischherz'], werte: { angriff: 22, leben: 260 }, wozu: 'Angriff und Leben: austeilen und einstecken. Die sichere Wahl für Nahkämpfer.' },
  { id: 'zauberstab', name: 'Zauberstab', preis: 850, aus: ['zauberbuch', 'zauberbuch'], werte: { zauberstaerke: 30 }, wozu: 'Die meiste Zauberstärke. Wenn deine Fähigkeiten den Schaden machen sollen.' },
  { id: 'frostfoliant', name: 'Frostfoliant', preis: 850, aus: ['zauberbuch', 'sanduhr'], werte: { zauberstaerke: 18, faehigkeitstempo: 25 }, wozu: 'Zauberstärke und Fähigkeitstempo: Du wirfst härter und viel öfter.' },
  { id: 'gletscherkrone', name: 'Gletscherkrone', preis: 850, aus: ['zauberbuch', 'fischherz'], werte: { zauberstaerke: 20, leben: 260 }, wozu: 'Zauberstärke und Leben — für Zauberer, die nicht beim ersten Treffer umfallen wollen.' },
  { id: 'sturmstiefel', name: 'Sturmstiefel', preis: 750, aus: ['flitzeschuhe', 'federhandschuh'], werte: { tempo: 12, angriffstempo: 25 }, wozu: 'Schnell auf den Beinen und schnell mit den Fäusten.' },
  { id: 'eisenstiefel', name: 'Eisenstiefel', preis: 750, aus: ['flitzeschuhe', 'lederwams'], werte: { tempo: 12, ruestung: 25 }, wozu: 'Schnell und gepanzert: hinein in den Kampf und heil wieder heraus.' },
];

const NACH_ID = new Map(GEGENSTAENDE.map((g, i) => [g.id, i] as const));

/** Nummer eines Gegenstands aus seiner Kennung, −1 = unbekannt. */
export const gegenstandNr = (id: string): number => NACH_ID.get(id) ?? -1;
export const gegenstand = (nr: number): Gegenstand | null => GEGENSTAENDE[nr] ?? null;

/** So viele Gegenstände passen in die Tasche. */
export const TASCHE = 6;
/** Beim Verkaufen gibt es diesen Anteil vom vollen Preis zurück. */
export const VERKAUF_ANTEIL = 0.6;

/**
 * Was der Kauf eines Gegenstands bei dieser Tasche bedeutet: welche Plätze als Bauteile verbraucht werden, was
 * noch zu zahlen ist und ob danach Platz ist. Jedes Bauteil wird höchstens einmal verrechnet — wer für die
 * Eisklinge nur einen Eisdolch hat, zahlt den zweiten mit.
 */
export function kaufPlan(tasche: readonly number[], nr: number): { preis: number; verbraucht: number[]; platz: boolean } | null {
  const g = GEGENSTAENDE[nr];
  if (!g) return null;
  const verbraucht: number[] = [];
  let preis = g.preis;
  for (const teil of g.aus) {
    const teilNr = gegenstandNr(teil);
    const platz = tasche.findIndex((x, i) => x === teilNr && !verbraucht.includes(i));
    if (platz < 0) continue;
    verbraucht.push(platz);
    preis -= GEGENSTAENDE[teilNr]!.preis;
  }
  const belegt = tasche.filter((x) => x >= 0).length - verbraucht.length;
  return { preis, verbraucht, platz: belegt < TASCHE };
}

/** Die Werte einer Tasche zusammengezählt, mit den Grenzen aus `WERT_GRENZE`. */
export function taschenWerte(tasche: readonly number[]): Werte {
  const w = leereWerte();
  for (const nr of tasche) {
    const g = GEGENSTAENDE[nr];
    if (!g) continue;
    for (const k of WERT_REIHE) w[k] += g.werte[k] ?? 0;
  }
  for (const k of WERT_REIHE) {
    const grenze = WERT_GRENZE[k];
    if (grenze !== undefined) w[k] = Math.min(grenze, w[k]);
  }
  return w;
}

/** Ein Wert als Text: „+40 Rüstung", „+12 % Tempo". */
export function wertText(k: keyof Werte, v: number): string {
  const i = WERT_INFO[k];
  return `+${String(v).replace('.', ',')}${i.prozent ? ' %' : ''} ${i.name}`;
}

/** Alle Werte eines Gegenstands als Textzeilen. */
export const gegenstandWerte = (g: Gegenstand): string[] => WERT_REIHE.filter((k) => g.werte[k]).map((k) => wertText(k, g.werte[k]!));

/** Wie viel vom Schaden durchkommt, wenn so viel Rüstung oder Magieresistenz davorsteht. */
export const durchlass = (abwehr: number): number => 100 / (100 + Math.max(0, abwehr));

/** Wozu sich ein Grundteil ausbauen lässt — für den Händler: „wird zu …". */
export const wirdZu = (nr: number): Gegenstand[] => {
  const id = GEGENSTAENDE[nr]?.id;
  return id ? GEGENSTAENDE.filter((g) => g.aus.includes(id)) : [];
};

/** Münzen: was es wofür gibt. */
export const LOHN = {
  /** Je Sekunde, von selbst — damit auch der Verlierer irgendwann etwas kaufen kann. */
  jeSekunde: 1,
  nah: 12,
  fern: 10,
  belagerer: 28,
  robbe: 55,
  yeti: 85,
  drache: 220,
  turm: 160,
  kill: 200,
  /** Reicht für ein Grundteil gleich zu Beginn. */
  start: 250,
} as const;

/** So nah am eigenen Brunnen hat der Laden offen. */
export const LADEN_RADIUS = 20;

/**
 * Wachposten (Tom, 08.12.2026): im Laden kaufen, irgendwo hinstellen — dort sieht das Team, bis der Gegner ihn
 * kaputt schlägt. Zwei passen in die Tasche (eine eigene, neben den sechs Gegenständen), drei stehen je Champion zugleich.
 */
export const POSTEN = { preis: 70, tasche: 2, gestellt: 3, hp: 160, weite: 7, lohn: 30 } as const;
export const POSTEN_WOZU = 'Stell ihn hin, wo du sehen willst. Er deckt alles in seiner Nähe auf — auch im hohen Gras —, bis der Gegner ihn kaputt schlägt.';
