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
  readonly zeichen: string;
  /** Was eine Stufe bringt, als Zahl (Bedeutung je Ware, siehe `text`). */
  readonly jeStufe: number;
  /** `{n}` wird der Wert der angegebenen Stufe. */
  readonly text: string;
}

/** Die Reihenfolge ist zugleich die Kennung (Index in `held.waren`). */
export const WAREN: readonly Ware[] = [
  { id: 'herz', name: 'Fischherz', zeichen: '❤️', jeStufe: 130, text: '+{n} Leben' },
  { id: 'klinge', name: 'Eisklinge', zeichen: '🗡️', jeStufe: 11, text: '+{n} Angriff' },
  { id: 'panzer', name: 'Brustpanzer', zeichen: '🛡️', jeStufe: 8, text: '−{n} % Schaden durch Angriffe' },
  { id: 'mantel', name: 'Zaubermantel', zeichen: '🔮', jeStufe: 9, text: '−{n} % Schaden durch Fähigkeiten' },
  { id: 'schuhe', name: 'Flitzeschuhe', zeichen: '👟', jeStufe: 6, text: '+{n} % Tempo' },
  { id: 'stab', name: 'Zauberstab', zeichen: '🪄', jeStufe: 10, text: '+{n} % Schaden deiner Fähigkeiten' },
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
