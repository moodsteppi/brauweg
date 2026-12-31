/** Eine Fliege nervt: fünfmal treffen. Sie schwirrt vor der Lampe, nach jedem Treffer schneller. */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import type { SpielSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueFliege } from '../werkfeld/fliege';
import { plopp } from '../werkfeld/regung';
import { Buehne, Zeigertasten, entlang, jetzt, nach, useBau, useBilder, useHand, useSeit, useWerkstatt, type Feld, type Ort, type Spielteil } from './Buehne';

/** Das Flugfeld der Regeln (0 bis 1) auf der Bühne. Der Umkreis ist dort eine Ellipse, quer rund 115 × 70, hochkant 80 × 100. */
const FLUG_QUER: Feld = { x: 120, y: 58, b: 480, h: 294 }, FLUG_HOCH: Feld = { x: 195, y: -20, b: 330, h: 420 };
const flugfeld = (hoch: boolean): Feld => (hoch ? FLUG_HOCH : FLUG_QUER);
const ausFeld = (f: Feld, o: Ort): Ort => ({ x: f.x + o.x * f.b, y: f.y + o.y * f.h });
const klemme = (v: number): number => Math.min(1, Math.max(0, v));
const insFeld = (f: Feld, o: Ort): Ort => ({ x: klemme((o.x - f.x) / f.b), y: klemme((o.y - f.y) / f.h) });
const RUHT_QUER: Ort = { x: 640, y: 306 }, RUHT_HOCH: Ort = { x: 520, y: 440 };
/** So lange liegt die Hand nach einem Schlag auf. */
const SCHLAG = 0.3;

/** So nah vor dem Schirm schwirrt sie, und so lange steht der Klecks und taumelt sie. */
const NAH = 26, PATSCH = 0.4, TAUMELT = 0.7;

export function Fliege({ aufgabe, punkte, gesperrt, fertig, hoch, vormachen, melde }: Spielteil<Extract<SpielSicht, { art: 'fliege' }>>): ReactNode {
  const RUHT = hoch ? RUHT_HOCH : RUHT_QUER, flugraum = flugfeld(hoch);
  const { sanft } = useWerkstatt(), teile = useBau(baueFliege, []), hand = useHand('flach', -26, 0.84);
  const flug = useRef<{ runde: number; von: Ort; bis: Ort; um: number; dauer: number } | null>(null), ort = useRef<Ort>({ x: 0.5, y: 0.5 });
  const schlag = useRef<{ wo: Ort; um: number } | null>(null), handOrt = useRef<Ort>(RUHT);
  const [getroffen, setzeGetroffen] = useState<{ um: number; wo: Ort } | null>(null);
  /** Ein Treffer ist unterwegs: Sie taumelt schon, die nächste kommt erst mit der Sicht. */
  const fliegt = aufgabe !== null && !fertig && punkte === aufgabe.runde, neuUm = useSeit(aufgabe?.runde);

  // Zwischen zwei Sichten gleiten; springt die Runde, ist es eine neue Fliege an einem anderen Ort.
  useLayoutEffect(() => {
    if (!aufgabe) { flug.current = null; return; }
    const neu = { x: aufgabe.x, y: aufgabe.y }, alt = flug.current, t = jetzt();
    flug.current = alt && alt.runde === aufgabe.runde && t - alt.um < 0.4
      ? { runde: alt.runde, von: ort.current, bis: neu, um: t, dauer: Math.min(0.1, Math.max(0.05, t - alt.um)) }
      : { runde: aufgabe.runde, von: neu, bis: neu, um: t, dauer: 0.05 };
  }, [aufgabe]);

  useBilder((t) => {
    const f = flug.current;
    if (f) {
      const k = Math.min(1, (t - f.um) / f.dauer);
      ort.current = { x: f.von.x + (f.bis.x - f.von.x) * k, y: f.von.y + (f.bis.y - f.von.y) * k };
    }
    const da = ausFeld(flugraum, ort.current);
    if (fliegt) {
      const x = da.x + Math.sin(t * 31) * 1.6, y = da.y + Math.cos(t * 37) * 1.6, dreh = Math.sin(t * 5) * 14, z = NAH + Math.sin(t * 3.1) * 8, s = plopp(t - neuUm);
      teile.leib.setze(x, y, { z, dreh, s });
      teile.fluegel.forEach((g, i) => g.setze(x, y, { z, dreh, s, wende: (i ? -1 : 1) * (sanft ? 15 : 18 + 42 * Math.sin(t * 90)) }));
      // Je weiter sie weg ist vom Schirm, desto weiter rutscht der Schatten.
      teile.schatten.setze(x + 14 + z * 0.5, y + 16 + z * 0.6, { z: -10, s });
    } else { teile.leib.weg(); teile.fluegel.forEach((g) => g.weg()); teile.schatten.weg(); }
    const vorbei = getroffen ? t - getroffen.um : Infinity;
    if (getroffen && vorbei < PATSCH) teile.patsch.setze(getroffen.wo.x, getroffen.wo.y, { z: 4, s: 1.25 * plopp(vorbei, 0.16) * (vorbei > 0.28 ? (PATSCH - vorbei) / 0.12 : 1) }); else teile.patsch.weg();
    if (getroffen && vorbei < TAUMELT) { const k = vorbei / TAUMELT; teile.tot.setze(getroffen.wo.x + 40 * k, getroffen.wo.y - 60 * k * (1 - k) + 300 * k * k, { z: 40 + 30 * k, dreh: sanft ? 180 * k : 620 * k, kipp: 200 * k, s: 1 - 0.3 * k }); } else teile.tot.weg();
    const s = schlag.current;
    let ziel = vormachen || s ? RUHT : { x: RUHT.x + 60, y: RUHT.y + 260 }, druck = 0;
    if (s && t - s.um < SCHLAG) { ziel = s.wo; druck = 1; } else if (vormachen) {
      // Ausholen, dorthin, wo sie gerade ist, zuschlagen, zurück.
      const v = t % 1.9, dort = aufgabe ? da : { x: 360, y: 200 };
      ziel = entlang([[0, RUHT], [0.5, RUHT], [1, dort], [1.35, dort], [1.8, RUHT]], v);
      druck = v > 1 && v < 1.35 ? 1 : 0;
    }
    handOrt.current = nach(handOrt.current, ziel, druck && s && t - s.um < SCHLAG ? 1 : 0.24);
    hand.setze(handOrt.current, druck > 0, druck ? 0.92 : 1.06, NAH);
  });

  const schlaegt = (wo: Ort): void => {
    schlag.current = { wo, um: jetzt() };
    if (!aufgabe || !fliegt || gesperrt) return;
    const da = insFeld(flugraum, wo), hier = ort.current;
    const trifft = Math.hypot(da.x - hier.x, da.y - hier.y) <= aufgabe.umkreis;
    const regung = melde({ spiel: 'fliege', ...da }, trifft ? 'gut' : 'falsch', wo);
    if (regung === 'gut') setzeGetroffen({ um: jetzt(), wo: ausFeld(flugraum, hier) });
  };

  return (
    <Buehne finger={{ runter: schlaegt }} zeiger={{ ab: { x: 360, y: 200 } }}>
      {!hoch && <Zeigertasten x={34} y={326} />}
    </Buehne>
  );
}
