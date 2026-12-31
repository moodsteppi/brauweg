/** Das Regal kippt: acht Bücher fallen, der Wäschekorb fängt sie auf. Wo er stand, als ein Buch unten ankam, entscheidet. */
import { useRef, useState, type ReactNode } from 'react';

import { fallhoehe } from '@brauweg/schuhkarton-kern/jagd/spiele/buecher';
import type { BuecherAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { baueBuecher, FARBEN, HOCH, QUER } from '../werkfeld/buecher';
import { nein, plopp, pocht } from '../werkfeld/regung';
import { Buehne, Taste, gehalten, jetzt, pfeil, useBau, useBilder, useHand, useSeit, useTasten, useWerkstatt, type Offenteil, type Ort } from './Buehne';

const { buecher: Z } = SPIEL;
/** Höchstens so oft geht eine Stellung hinaus, und so schnell schieben die Tasten (Breiten je Sekunde). */
const TAKT = 1 / 15, SCHIEBT = 1.35;
const klemme = (x: number): number => Math.max(0.1, Math.min(0.9, x));

export function Buecher({ punkte, gesperrt, fertig, hoch, vormachen, stand, ziehe, schau }: Offenteil<BuecherAufgabe>): ReactNode {
  const { x0, b, brett, rand, boden } = hoch ? HOCH : QUER, { sanft } = useWerkstatt();
  // Die Hand trägt den Korb die ganze Zeit; man schiebt ihn an jeder Stelle.
  const teile = useBau((m) => baueBuecher(m, hoch), [hoch]), hand = useHand('flach', -8, 0.8);
  const wo = useRef(0.5), gesendet = useRef<{ x: number; um: number } | null>(null), letztes = useRef(jetzt()), vorher = useRef(-Infinity), schief = useRef(hoch ? -3 : -2.2), steht = useRef(0.5);
  const [daneben, setzeDaneben] = useState<{ x: number; nr: number } | null>(null);
  const px = (x: number): number => x0 + x * b, punktUm = useSeit(punkte), falschUm = useSeit(gesperrt);

  const unten = useTasten((code) => pfeil(code)?.x !== undefined && pfeil(code)!.x !== 0);
  useBilder((t) => {
    const dt = Math.min(0.05, t - letztes.current), richtung = gehalten(unten).x;
    letztes.current = t;
    if (richtung) wo.current = klemme(wo.current + richtung * SCHIEBT * dt);
    const vorab = stand(), x = wo.current;
    if (vorab && !fertig) {
      // Genau im Augenblick, in dem ein Buch ankommt, muss der Server wissen, wo der Korb steht: Dazwischen rechnet er sich eine Linie.
      for (const { landet } of vorab.aufgabe.plan) if (landet > vorher.current && landet <= vorab.zeit) { if (ziehe({ spiel: 'buecher', x, um: landet }) !== 'nichts') gesendet.current = { x, um: landet }; }
      const alt = gesendet.current;
      if (!alt || (Math.abs(alt.x - x) > 0.004 && vorab.zeit - alt.um >= TAKT)) { if (ziehe({ spiel: 'buecher', x, um: vorab.zeit }) !== 'nichts') gesendet.current = { x, um: vorab.zeit }; }
      vorher.current = vorab.zeit;
    }
    const regung = schau({ x: px(x), y: rand - 8 }), s = regung ? stand() : vorab, zuckt = gesperrt ? nein(t - falschUm) : 0;
    const luft = new Set<number>();
    if (s) {
      const { aufgabe: a, zeit } = s;
      if (regung === 'fehler') { const weg = a.plan[a.dran - 1]; if (weg) setzeDaneben({ x: weg.x, nr: a.dran }); }
      for (let i = 0; i < 3; i++) {
        const nr = a.dran + i, buch = a.plan[nr];
        if (!buch || buch.landet - Math.max(zeit, a.steht) >= Z.faellt + 0.35) continue;
        const h = fallhoehe(a, buch, zeit), bild = nr % FARBEN;
        luft.add(bild);
        // Erst schaut es über die Kante, dann fällt es, immer schneller, und überschlägt sich dabei.
        teile.faellt[bild]!.setze(px(buch.x), brett - 16 + (rand - brett + 16) * (0.3 * h + 0.7 * h * h), { z: 62 - 50 * h, dreh: h > 0 ? (nr % 2 ? 1 : -1) * 200 * h : 6 * Math.sin(t * 30), kipp: sanft ? 0 : (nr % 3 - 1) * 70 * h, s: hoch ? 0.96 : 1.1 });
      }
    }
    teile.faellt.forEach((f, i) => { if (!luft.has(i)) f.weg(); });
    // Das Brett hängt schief, bis alles gefangen ist: Von dort kommen die Bücher.
    schief.current += ((fertig ? 0 : hoch ? -3 : -2.2) - schief.current) * 0.12;
    teile.brett.setze(360, brett, { dreh: schief.current + (fertig || sanft ? 0 : 0.35 * Math.sin(t * 5)) });

    // Die Hand ruckelt nur am Korb, damit man sieht, dass er sich schieben lässt; fangen muss man selbst.
    if (vormachen && s) wo.current = 0.5 + 0.06 * Math.sin(t * 4);
    const kx = px(wo.current) + zuckt, neigt = sanft ? 0 : Math.max(-9, Math.min(9, (wo.current - steht.current) * 240)), sackt = 7 * Math.max(0, 1 - (t - punktUm) / 0.18);
    steht.current += (wo.current - steht.current) * 0.4;
    teile.korb.setze(kx, rand + sackt, { dreh: neigt });
    // Was schon drin ist, schaut heraus.
    teile.drin.forEach((d, i) => { if (i < punkte) d.setze(kx, rand + sackt, { dreh: neigt, s: i === punkte - 1 ? plopp(t - punktUm, 0.2) : 1 }); else d.weg(); });
    hand.setze({ x: kx, y: rand + 92 + sackt }, vormachen, 1, 0);
    teile.pfeile.forEach((p, i) => { const r = i ? 1 : -1; if (fertig) p.weg(); else p.setze(kx + r * (Z.korb * b * 0.5 + 30 + (sanft ? 0 : 4 * Math.sin(t * 6.5))), rand + 38, { z: 40, dreh: i ? 0 : 180, s: 0.85 * pocht(t, sanft ? 0 : 0.06) }); });
    teile.liegt.forEach((l, i) => { const da = daneben !== null && gesperrt && i === (daneben.nr - 1) % FARBEN; if (da) l.setze(px(daneben.x), boden - 14, { z: 30, dreh: 16, s: plopp(t - falschUm) }); else l.weg(); });
    if (daneben && gesperrt) teile.stern.setze(px(daneben.x), boden - 2, { z: 6, s: 1.15 * plopp(t - falschUm) }); else teile.stern.weg();
  });

  const folgt = (o: Ort): void => { wo.current = klemme((o.x - x0) / b); };
  return (
    <Buehne finger={{ runter: folgt, zieht: folgt, schwebt: folgt }}>
      {!hoch && <><Taste x={34} y={334} an={180} /><Taste x={68} y={334} an={0} /></>}
    </Buehne>
  );
}
