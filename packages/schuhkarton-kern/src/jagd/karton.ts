/**
 * Der Schuhkarton: Startplatz und Gefängnis in einem.
 *
 * Beim Anpfiff steht unten in der Pappe ein Loch offen (STARTLOCH), und man läuft einfach hinaus. Sind alle draußen, ist es zu, und zwar für den Rest der Runde. Bleibt
 *   einer sitzen, ist es spätestens zu, wenn das Alien den ersten Gefangenen bringt.
 * Danach gilt für Springer immer genau ein Weg, ein Loch im Boden, ein Loch in der Pappe oder ein Seil über den Rand (KARTONWEGE). Welcher, wird beim ersten
 *   Fang ausgelost. Er steht offen, liegt aber oben: Hin kommt man nur über die Sachen im Karton, von einer zur nächsten (KARTONSACHEN in arena.ts). Zu knacken
 *   gibt es nichts; wie lange jemand festsitzt, hängt daran, wie gut er läuft und springt.
 * Wer das nicht schafft oder nicht will, nimmt die Leiter (LEITER). Sie steht immer da, vom Boden aus, und bringt jeden ohne Können hinaus, dauert aber
 *   KARTONWERTE.leiter Sekunden, im Takt gezogen (KARTONWERTE.zug) etwas weniger. So sitzt niemand fest, und gut springen lohnt sich trotzdem.
 * Steckt das Alien jemanden in den leeren Karton, klebt es den Weg zu, und ein anderer gilt. Sitzt noch jemand darin, bleibt er: Wer schon halb oben ist,
 *   soll nicht umkehren müssen.
 * Hinein kommt niemand von allein. Im Karton greift die Hand niemanden, dort sind sie ja schon. Wer herauskommt, ist kurz unangreifbar, damit
 *   Davorhängen nichts bringt (durchgang.ts).
 * Schreibt: `zustand` der KARTONWEGE und des STARTLOCHs in durchgaenge. Meldet: zugeklebt, wenn das Startloch hinter dem Letzten zugeht.
 */
import { KARTONWEGE, STARTLOCH, imKarton } from './arena.js';
import type { DurchgangZustand, Kontext, Mensch, RegelteilFabrik, Teilsicht } from './typen.js';

/** Nur einer davon ist offen; die Leiter gehört nicht dazu. */
const SPRUNGWEGE: ReadonlySet<number> = new Set(KARTONWEGE.map((d) => d.nr));
/** Der Weg, der gerade gilt; bis zum ersten Fang keiner. Passt auf Welt und Sicht. */
export const kartonweg = <T extends { nr: number; zustand: DurchgangZustand | 'unbekannt' }>(durchgaenge: readonly T[]): T | undefined =>
  durchgaenge.find((s) => SPRUNGWEGE.has(s.nr) && s.zustand === 'offen');

/** Läuft man noch durch das Loch vom Anpfiff hinaus? */
export const startlochOffen = (durchgaenge: readonly { zustand: DurchgangZustand | 'unbekannt' }[]): boolean => durchgaenge[STARTLOCH.nr]?.zustand === 'offen';

/** Klebt zu, was offen war, und lost einen neuen Weg aus, nie zweimal hintereinander denselben. */
export function neuerWeg({ welt: { durchgaenge }, zufall }: Pick<Kontext, 'welt' | 'zufall'>): void {
  const alt = kartonweg(durchgaenge), aus = KARTONWEGE.filter((d) => d.nr !== alt?.nr);
  if (alt) alt.zustand = 'zu';
  durchgaenge[STARTLOCH.nr]!.zustand = 'zu';
  durchgaenge[aus[Math.floor(zufall() * aus.length)]!.nr]!.zustand = 'offen';
}

/** Wer noch halb im Loch steckt, zählt mit: Die Pappe soll niemandem auf den Fersen zugehen. */
const nochDrin = (f: Mensch): boolean => f.ort === 'haus' && (imKarton(f) || f.gang?.nr === STARTLOCH.nr);

export const karton: RegelteilFabrik = () => ({
  name: 'karton',
  start({ welt }): void { welt.durchgaenge[STARTLOCH.nr]!.zustand = 'offen'; },
  schritt({ welt, melde }): void {
    if (!startlochOffen(welt.durchgaenge) || welt.menschen.some(nochDrin)) return;
    welt.durchgaenge[STARTLOCH.nr]!.zustand = 'zu';
    melde({ art: 'zugeklebt', ...STARTLOCH.a });
  },
  handeln: () => false,
  sicht: (_k: Kontext): Teilsicht | null => null,
});
