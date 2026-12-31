/** Die Waschmaschine ist fertig: neun Socken an der Leine, vier Paare antippen, eine bleibt übrig. Farbe und Muster gehören zusammen. */
import { useRef, useState, type ReactNode } from 'react';

import { spielZug } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { SpielSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { nein } from '../werkfeld/regung';
import { baueSocken, HOCH, KORB_HOCH, KORB_QUER, QUER } from '../werkfeld/socken';
import { Buehne, Zeigertasten, entlang, jetzt, klemme, nach, useBau, useBilder, useHand, useSeit, useWerkstatt, weich, type Ort, type Spielteil } from './Buehne';
import { sockenVoraus } from './voraus';

/** Trefferfeld um die Mitte der Socke: 124 × 138. */
const NAH = { x: 62, y: 69 } as const;
const RUHT_QUER: Ort = { x: 584, y: 330 }, RUHT_HOCH: Ort = { x: 420, y: 440 };
/** So lange fliegt eine in den Korb. */
const WEG = 0.38;

export function Socken({ aufgabe, unterwegs, gesperrt, fertig, hoch, vormachen, melde }: Spielteil<Extract<SpielSicht, { art: 'socken' }>>): ReactNode {
  const PLATZ = hoch ? HOCH : QUER, KORB = hoch ? KORB_HOCH : KORB_QUER, RUHT = hoch ? RUHT_HOCH : RUHT_QUER, { sanft } = useWerkstatt();
  const handOrt = useRef<Ort>(RUHT), tippt = useRef<{ wo: Ort; um: number } | null>(null);
  const [gewaehlt, waehle] = useState<number | null>(null);
  const [falsch, setzeFalsch] = useState<readonly number[]>([]);
  const lage = aufgabe && sockenVoraus(aufgabe, unterwegs), falschUm = useSeit(gesperrt);
  const teile = useBau((m) => baueSocken(m, aufgabe?.socken ?? [], hoch), [hoch, aufgabe && JSON.stringify(aufgabe.socken.map((s) => [s.farbe, s.muster]))]), hand = useHand('zeigt', -24, 0.84);
  /** Wann welche verschwand, und wie hoch jede gerade liegt. */
  const fort = useRef<(number | null)[]>([]), hebt = useRef<number[]>([]);
  const mitte = (i: number): Ort => ({ x: PLATZ[i]!.x, y: PLATZ[i]!.y + 58 });

  // Vorgemacht wird mit dem ersten Paar, das da hängt.
  const paar = ((): [number, number] | null => {
    if (!vormachen || !lage) return null;
    for (let a = 0; a < lage.socken.length; a++) for (let b = a + 1; b < lage.socken.length; b++) {
      if (lage.weg[a] || lage.weg[b]) continue;
      if (lage.socken[a]!.farbe === lage.socken[b]!.farbe && lage.socken[a]!.muster === lage.socken[b]!.muster) return [a, b];
    }
    return null;
  })();

  useBilder((t) => {
    let zeichen = false, augen = false;
    teile.socken.forEach((teil, i) => {
      const p = mitte(i), schief = ((i * 47) % 13) - 6, an = gewaehlt === i && !lage?.weg[i];
      // Wer erst später dazukommt, sieht die schon gefundenen nicht mehr fliegen.
      if (!lage?.weg[i]) fort.current[i] = Infinity; else if (fort.current[i] === undefined) fort.current[i] = -Infinity; else if (fort.current[i] === Infinity) fort.current[i] = t;
      const f = klemme((t - (fort.current[i] ?? Infinity)) / WEG);
      if (f >= 1) { teil.weg(); return; }
      if (f > 0) { const k = weich(f); teil.setze(p.x + (KORB.x - p.x) * k, p.y + (KORB.y - p.y) * k, { z: 12 + 130 * Math.sin(Math.PI * k), dreh: schief + 200 * k, s: 1 - 0.55 * k }); return; }
      const h = (hebt.current[i] = (hebt.current[i] ?? 0) + ((an ? 1 : 0) - (hebt.current[i] ?? 0)) * 0.35), x = p.x + (gesperrt && falsch.includes(i) ? nein(t - falschUm) : 0), wackelt = an && !sanft ? 4 * Math.sin(t * 9) : 0;
      teil.setze(x, p.y, { z: 6 + 26 * h, dreh: schief * (1 - h) + wackelt, s: 1 + 0.06 * h });
      if (an) { teile.schein.setze(x, p.y, { z: 24 * h, dreh: wackelt, s: 1.06 }); zeichen = true; }
      // Die übrig bleibt, schaut traurig.
      if (fertig) { teile.augen.setze(x, p.y, { z: 6, dreh: schief }); augen = true; }
    });
    if (!zeichen) teile.schein.weg();
    if (!augen) teile.augen.weg();
    const letzter = tippt.current, eben = letzter !== null && t - letzter.um < 0.45;
    let ziel = vormachen || eben ? RUHT : { x: RUHT.x + 60, y: RUHT.y + 280 }, druck = false;
    if (letzter && eben) { ziel = letzter.wo; druck = t - letzter.um < 0.16; } else if (paar) {
      const a = mitte(paar[0]), b = mitte(paar[1]), v = t % 2.8;
      ziel = entlang([[0, RUHT], [0.6, a], [1, a], [1.5, b], [1.9, b], [2.5, RUHT]], v);
      druck = (v > 0.65 && v < 0.95) || (v > 1.55 && v < 1.85);
    }
    handOrt.current = nach(handOrt.current, ziel, eben ? 0.55 : 0.2);
    hand.setze(handOrt.current, druck, undefined, 20);
  });

  const tipptAn = (o: Ort): void => {
    tippt.current = { wo: o, um: jetzt() };
    if (!lage || gesperrt) return;
    const i = PLATZ.findIndex((_, j) => { const m = mitte(j); return !lage.weg[j] && Math.abs(o.x - m.x) <= NAH.x && Math.abs(o.y - m.y) <= NAH.y; });
    if (i < 0) return;
    if (gewaehlt === null || lage.weg[gewaehlt]) { waehle(i); return; }
    waehle(null);
    if (gewaehlt === i) return;
    const zug = { spiel: 'socken', a: gewaehlt, b: i } as const;
    if (melde(zug, spielZug(lage, zug, 0), mitte(i)) === 'fehler') setzeFalsch([gewaehlt, i]);
  };

  return (
    <Buehne finger={{ runter: tipptAn }} zeiger={{ ab: mitte(0), halte: PLATZ.map((_, i) => mitte(i)).filter((_, i) => !lage?.weg[i]) }}>
      {!hoch && <Zeigertasten x={34} y={326} />}
    </Buehne>
  );
}
