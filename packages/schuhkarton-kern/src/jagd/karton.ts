/**
 * Der Schuhkarton: Startplatz und Gefängnis in einem.
 *
 * Für Springer gilt immer genau ein Weg, ein Loch im Boden, ein Loch in der Pappe oder ein Seil über den Rand (KARTONWEGE). Welcher, wird beim Anpfiff
 *   ausgelost. Er steht offen, liegt aber oben: Hin kommt man nur über die Sachen im Karton, von einer zur nächsten (KARTONSACHEN in arena.ts). Zu knacken
 *   gibt es nichts; wie lange jemand festsitzt, hängt daran, wie gut er läuft und springt.
 * Wer das nicht schafft oder nicht will, nimmt die Leiter (LEITER). Sie steht immer da, vom Boden aus, und bringt jeden ohne Können hinaus, dauert aber
 *   KARTONWERTE.leiter Sekunden, im Takt gezogen (KARTONWERTE.zug) etwas weniger. So sitzt niemand fest, und gut springen lohnt sich trotzdem.
 * Steckt das Alien jemanden in den leeren Karton, klebt es den Weg zu, und ein anderer gilt. Sitzt noch jemand darin, bleibt er: Wer schon halb oben ist,
 *   soll nicht umkehren müssen.
 * Hinein kommt niemand von allein. Im Karton greift die Hand niemanden, dort sind sie ja schon. Wer herauskommt, ist kurz unangreifbar, damit
 *   Davorhängen nichts bringt (durchgang.ts).
 * Schreibt: `zustand` der KARTONWEGE in durchgaenge. Meldet nichts.
 */
import { KARTONWEGE } from './arena.js';
import type { DurchgangZustand, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

/** Nur einer davon ist offen; die Leiter gehört nicht dazu. */
const SPRUNGWEGE: ReadonlySet<number> = new Set(KARTONWEGE.map((d) => d.nr));
/** Der Weg, der gerade gilt. Passt auf Welt und Sicht. */
export const kartonweg = <T extends { nr: number; zustand: DurchgangZustand | 'unbekannt' }>(durchgaenge: readonly T[]): T | undefined =>
  durchgaenge.find((s) => SPRUNGWEGE.has(s.nr) && s.zustand === 'offen');

/** Klebt den alten Weg zu und lost einen neuen aus, nie zweimal hintereinander denselben. */
export function neuerWeg({ welt: { durchgaenge }, zufall }: Pick<Kontext, 'welt' | 'zufall'>): void {
  const alt = kartonweg(durchgaenge), aus = KARTONWEGE.filter((d) => d.nr !== alt?.nr);
  if (alt) alt.zustand = 'zu';
  durchgaenge[aus[Math.floor(zufall() * aus.length)]!.nr]!.zustand = 'offen';
}

export const karton: RegelteilFabrik = () => ({
  name: 'karton',
  start: neuerWeg,
  schritt(): void {},
  handeln: () => false,
  sicht: (_k: Kontext): Teilsicht | null => null,
});
