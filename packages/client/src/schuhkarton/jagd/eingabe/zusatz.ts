/**
 * Controller, Maus und Tasten in der laufenden Runde: Laufen, Umsehen und beim Alien das Führen der Hand. Der Finger hat seine eigenen Dateien
 * (mensch.ts, alien.ts). Hier kommt dazu, was ohne ihn geht, und beides gilt nebeneinander. Die Knöpfe gehören der Anzeige (oberflaeche/padtasten.ts).
 */
import type { Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { tempoFaktor } from './empfindlichkeit';
import type { MenschZiele } from './mensch';
import { empfangePad, RANG } from './padquelle';
import { NULL, type Ausschlag } from './padwerte';
import { verbindeMausblick } from './mausblick';
import { lauftasten, SCHLEICHEN, type Richtung } from './stick';

/** So schnell dreht ein ganz ausgelenkter Stick, in den Bildpunkten, die auch der Finger zieht: gut ein halber Kreis je Sekunde. Senkrecht reicht weniger. */
const BLICK = { quer: 560, hoch: 330 } as const;

export interface Zusatz {
  /** Der linke Stick, beim Alien samt WASD. Mit Schleichtaste höchstens so schnell, dass einen niemand hört. */
  richtung(): Richtung;
  /** Umsehen für den Finger; Maus und Stick teilen sich dieselbe Kamera. */
  readonly umsehen: Required<MenschZiele>;
  /** Was gerade gehalten wird, gilt nicht mehr. */
  loslassen(): void;
  entsorgen(): void;
}

export function verbindeZusatz(flaeche: HTMLElement, rolle: Rolle, kamera: Required<MenschZiele>): Zusatz {
  const ab = new AbortController(), tasten = rolle === 'alien' ? lauftasten(ab.signal) : null;
  /** Wer die Kamera gerade festhält. Lässt der Daumen los, während die Maus sie noch hat, schwenkt sie nicht von selbst weg. */
  const haelt = new Set<'finger' | 'maus' | 'stick'>();
  const halte = (wer: 'finger' | 'maus' | 'stick', an: boolean): void => {
    const vorher = haelt.size > 0;
    if (an) haelt.add(wer); else haelt.delete(wer);
    if (vorher !== haelt.size > 0) kamera.haelt(haelt.size > 0);
  };
  let stick: Ausschlag = NULL, leise = false, gerastet = false;
  const lass = (): void => { stick = NULL; leise = gerastet = false; halte('stick', false); };
  const abPad = empfangePad({
    rang: RANG.spiel, stickSofort: true, lass,
    bild(p, dt) {
      stick = p.links;
      // Der Stickdruck rastet ein, bis man stehen bleibt: Ihn beim Laufen gedrückt zu halten, tut im Daumen weh.
      if (p.neu.has('l3')) gerastet = !gerastet; else if (stick === NULL) gerastet = false;
      leise = gerastet || p.lt > 0.3;
      if (rolle !== 'mensch') return;
      const { x, y } = p.rechts, dreht = x !== 0 || y !== 0, f = tempoFaktor() * dt;
      halte('stick', dreht);
      if (dreht) kamera.drehen(x * BLICK.quer * f, y * BLICK.hoch * f);
    },
  });
  const abMaus = rolle === 'mensch' ? verbindeMausblick(flaeche, { drehen: kamera.drehen, haelt: (an) => halte('maus', an) }) : () => undefined;
  return {
    richtung() {
      const t = tasten?.richtung() ?? { rechts: 0, vor: 0 }, rechts = stick.x + t.rechts, vor = t.vor - stick.y, l = Math.hypot(rechts, vor), hoechstens = leise ? SCHLEICHEN : 1;
      return l > hoechstens ? { rechts: (rechts / l) * hoechstens, vor: (vor / l) * hoechstens } : { rechts, vor };
    },
    umsehen: { drehen: (dx, dy) => { const f = tempoFaktor(); kamera.drehen(dx * f, dy * f); }, haelt: (an) => halte('finger', an) },
    loslassen() { tasten?.loslassen(); lass(); },
    entsorgen() { ab.abort(); abPad(); abMaus(); lass(); },
  };
}
