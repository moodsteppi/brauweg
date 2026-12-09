/**
 * BroLegends: der Laden (Tom, 08.12.2026).
 *
 * Für Vasallen, Monster, Türme und Kills gibt es Münzen. Am eigenen Stützpunkt (und solange man liegt) kauft man
 * davon Ausrüstung: sechs Teile, jedes in vier Stufen. Die Fähigkeiten bleiben, wie sie sind — je Stufe ein Punkt;
 * der Laden ist der zweite Weg, stärker zu werden.
 */

export interface Ware {
  readonly id: string;
  readonly name: string;
  /** Was eine Stufe bringt, als Zahl (Bedeutung je Ware, siehe `text`). */
  readonly jeStufe: number;
  /** `{n}` wird der Wert der angegebenen Stufe. */
  readonly text: string;
  /** Wozu man sie kauft — ein, zwei Sätze für den Händler am Rechner, wo Platz dafür ist. */
  readonly wozu: string;
}

/** Die Reihenfolge ist zugleich die Kennung (Index in `held.waren`). */
export const WAREN: readonly Ware[] = [
  { id: 'herz', name: 'Fischherz', jeStufe: 130, text: '+{n} Leben', wozu: 'Mehr Leben. Du hältst im Zweikampf, unter dem Turm und im Dschungel länger durch — hilft gegen alles.' },
  { id: 'klinge', name: 'Eisklinge', jeStufe: 11, text: '+{n} Angriff', wozu: 'Deine Schneebälle treffen härter: Vasallen fallen schneller, Monster und Türme auch. Die erste Wahl zum Farmen.' },
  { id: 'panzer', name: 'Brustpanzer', jeStufe: 8, text: '−{n} % Schaden durch Angriffe', wozu: 'Dämpft Grundangriffe von Pinguinen, Vasallen, Monstern und Türmen. Gut gegen Gegner, die viel schießen.' },
  { id: 'mantel', name: 'Zaubermantel', jeStufe: 9, text: '−{n} % Schaden durch Fähigkeiten', wozu: 'Dämpft alles, was aus einer Fähigkeit kommt: Blitz, Lawine, Glutfeld. Gut gegen Gegner, die viel zaubern.' },
  { id: 'schuhe', name: 'Flitzeschuhe', jeStufe: 6, text: '+{n} % Tempo', wozu: 'Schneller laufen: besser nachsetzen, leichter entkommen und flinker vom Brunnen zurück auf die Lane.' },
  { id: 'stab', name: 'Zauberstab', jeStufe: 10, text: '+{n} % Schaden deiner Fähigkeiten', wozu: 'Deine eigenen Fähigkeiten richten mehr Schaden an. Lohnt sich, sobald du zwei oder drei gelernt hast.' },
];

export const WARE = { herz: 0, klinge: 1, panzer: 2, mantel: 3, schuhe: 4, stab: 5 } as const;
export const WAREN_STUFEN = 4;
/** Preis der nächsten Stufe (Index = Stufe, die man schon hat). */
export const WAREN_PREIS = [200, 350, 550, 800] as const;

export const warenPreis = (stufe: number): number => WAREN_PREIS[stufe] ?? Infinity;
export const warenText = (w: Ware, stufe: number): string => w.text.replace('{n}', String(w.jeStufe * Math.max(1, stufe)));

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
  start: 150,
} as const;

/** So nah am eigenen Brunnen hat der Laden offen. */
export const LADEN_RADIUS = 20;

/**
 * Wachposten (Tom, 08.12.2026): im Laden kaufen, irgendwo hinstellen — dort sieht das Team, bis der Gegner ihn
 * kaputt schlägt. Zwei passen in die Tasche, drei stehen je Pinguin zugleich.
 */
export const POSTEN = { preis: 70, tasche: 2, gestellt: 3, hp: 160, weite: 7, lohn: 30 } as const;
export const POSTEN_WOZU = 'Stell ihn hin, wo du sehen willst. Er deckt alles in seiner Nähe auf — auch im hohen Gras —, bis der Gegner ihn kaputt schlägt.';
