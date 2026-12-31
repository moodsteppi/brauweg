/** Hilfen für die Tests zu Kippkasten, Echo, Halbieren, Schatten und Käfer: sichere Fehler, und was die Leitung davon durchlassen darf und was nicht. */
import type { EchoAufgabe, KippAufgabe } from '../src/jagd/knack/aufgaben.js';
import { SCHRITTE, nachbar, tuerOffen } from '../src/jagd/knack/echo.js';
import { falle } from '../src/jagd/knack/kippkasten.js';
import type { Knackaufgabe, KnackZug } from '../src/jagd/typen.js';

/** Eine Drehung, nach der er am Schleim hängt, falls gerade eine da ist. */
export const inDenSchleim = (a: KippAufgabe): 'links' | 'rechts' | null =>
  (['links', 'rechts'] as const).find((d) => falle(a, { fach: a.fach, dreh: a.dreh + (d === 'rechts' ? 1 : -1) }).ende === 'klebt') ?? null;
/** Ein Schritt gegen die geschlossene Tür, falls man davorsteht. */
export const gegenDieTuer = (a: EchoAufgabe): keyof typeof SCHRITTE | null =>
  tuerOffen(a) ? null : (Object.keys(SCHRITTE) as (keyof typeof SCHRITTE)[]).find((hin) => nachbar(a, a.ort, hin) === a.tuer) ?? null;

/** Ein Zug, der sicher danebengeht, oder null: Beim Schatten gibt es keinen, und den Käfer weckt kein Zug für sich, sondern das Weiterfeilen. */
export function falscherZugMehr(a: Knackaufgabe, um: number): KnackZug | null {
  switch (a.art) {
    case 'kippkasten': { const dreh = a.rausUm === null ? inDenSchleim(a) : null; return dreh && { spiel: 'kippkasten', dreh, um }; }
    case 'echo': { const hin = um < a.spultBis ? null : gegenDieTuer(a); return hin && { spiel: 'echo', hin, um }; }
    case 'halbieren': {
      if (um < a.ruhtBis || a.geteilt >= a.kleckse.length) return null;
      const xs = a.kleckse[a.geteilt]!.map(([x]) => x), x = Math.min(...xs) * 0.75 + Math.max(...xs) * 0.25;
      return { spiel: 'halbieren', strich: [[x, 0], [x, 110]], um };
    }
    default: return null;
  }
}

export const GUTE_ZUEGE: readonly KnackZug[] = [
  { spiel: 'kippkasten', dreh: 'links', um: 2 }, { spiel: 'kippkasten', dreh: null, um: 2 }, { spiel: 'echo', hin: 'hoch', um: 2 }, { spiel: 'halbieren', strich: null, um: 2 },
  { spiel: 'halbieren', strich: [[180, 0], [170.5, 140]], um: 2 }, { spiel: 'schatten', nr: 2, ort: [180, 120], um: 2 }, { spiel: 'kaefer', feilt: true, um: 2 }, { spiel: 'kaefer', feilt: false, um: 0 },
];
export const SCHLECHTE_ZUEGE: readonly unknown[] = [
  ...['mitte', undefined, 1].map((dreh) => ({ spiel: 'kippkasten', dreh, um: 1 })), ...['oben', null, undefined, 'toString'].map((hin) => ({ spiel: 'echo', hin, um: 1 })),
  ...[undefined, 0, [], [[1, 2]], [[1, 2], [3]], [[1, 2], [3, NaN]], [[1, 2], [3, 4], [5, 6]], [[1, 2, 3, 4], [5, 6]], { 0: [1, 2], 1: [3, 4], length: 2 }].map((strich) => ({ spiel: 'halbieren', strich, um: 1 })),
  ...[[3, [50, 100]], [-1, [50, 100]], [0.5, [50, 100]], [0, [50]], [0, [50, NaN]], [0, null], [undefined, [50, 100]], ['0', [50, 100]]].map(([nr, ort]) => ({ spiel: 'schatten', nr, ort, um: 1 })),
  ...[null, undefined, 1, 'ja'].map((feilt) => ({ spiel: 'kaefer', feilt, um: 1 })), { spiel: 'kaefer', feilt: true }, { spiel: 'echo', hin: 'hoch', um: NaN }, { spiel: 'kippkasten', dreh: 'links', um: '1' },
];
