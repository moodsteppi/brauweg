/**
 * Den Damm aufkurbeln: so schnell wie möglich drehen, mehr ist es nicht. Jede Drehung hebt den Schieber, nichts rutscht zurück. Wer nach einem kurzen Anlauf zu langsam wird oder
 * aufhört, bei dem quietscht die Kurbel, und das Alien hört, aus welcher Richtung (knacken.ts). Kein gewöhnlicher Riegel: Es kommt nur am Damm vor.
 *
 * Ein Zug nennt immer den ganzen Stand und nicht das Stück seit eben: Geht einer verloren, holt der nächste ihn nach, und ein halbes Dutzend je Sekunde genügt.
 * Zwischen zwei Zügen steht alles fest, auch wann es quietschen wird: Gerät und Server rechnen es aus, statt Schritt für Schritt mitzuzählen.
 */
import type { KnackZug, KurbelAufgabe } from '../typen.js';
import { KNACK } from '../werte.js';
import type { Knackspiel, Knackurteil } from './index.js';

const { kurbeln: Z } = KNACK;
/** Wie die Sicht rundet: So rechnet das Gerät mit denselben Zahlen weiter wie der Server. */
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Umdrehungen je Sekunde, geglättet: Wer tippt, dreht ruckweise, und zwischen zwei Tippern soll nichts quietschen. */
export const kurbeltempo = ({ tempo, um }: Pick<KurbelAufgabe, 'tempo' | 'um'>, zeit: number): number => tempo * Math.exp(-Z.glatt * Math.max(0, zeit - um));
/** Dann quietscht sie, wenn bis dahin niemand weiterdreht; `null`: Sie steht ohnehin still. */
export function quietschtUm({ tempo, um, ab, quietschUm }: KurbelAufgabe): number | null {
  if (ab === null) return null;
  const langsam = tempo <= Z.langsam ? -Infinity : um + Math.log(tempo / Z.langsam) / Z.glatt;
  return Math.max(ab + Z.anlauf, quietschUm === null ? -Infinity : quietschUm + Z.pause, langsam);
}

function rechne(a: KurbelAufgabe, zeit: number): Knackurteil {
  const um = quietschtUm(a);
  if (um === null || um > zeit) return 'nichts';
  a.quietschUm = r3(um);
  // Wer danach gar nicht mehr dreht, bei dem ist Ruhe. Wer weiterdreht, nimmt neu Anlauf.
  a.ab = null;
  return 'laut';
}

export const kurbeln: Knackspiel<KurbelAufgabe, Extract<KnackZug, { spiel: 'kurbeln' }>> = {
  neu: (_zufall, zeit) => ({ art: 'kurbeln', stand: 0, geschafft: 0, um: r3(zeit), vorrat: Z.vorrat, tempo: 0, ab: null, quietschUm: null, gehoertUm: null }),
  zug(a, { stand }, wann) {
    const laut = rechne(a, wann), neu = stand - a.stand;
    if (!(neu > 0)) return laut;
    const um = Math.max(a.um, wann), vorrat = Math.min(Z.vorrat, a.vorrat + Z.hoechstens * (um - a.um)), dreht = Math.min(neu, vorrat);
    // Was über das Höchsttempo hinausgeht, ist verloren und kommt nicht später doch noch: Sonst schickte ein verändertes Gerät einmal alles und wartete ab.
    a.stand = stand;
    a.tempo = r3(kurbeltempo(a, um) + Z.glatt * dreht);
    a.vorrat = r3(vorrat - dreht);
    a.geschafft = r3(Math.min(Z.umdrehungen, a.geschafft + dreht));
    a.um = r3(um);
    a.ab ??= a.um;
    return laut === 'laut' ? laut : a.geschafft >= Z.umdrehungen ? 'gut' : 'weiter';
  },
  schritt: rechne,
  anteil: (a) => a.geschafft / Z.umdrehungen,
};
