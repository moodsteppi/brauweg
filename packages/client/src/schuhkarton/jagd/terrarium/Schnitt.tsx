/** Der Glasschneider: der Linie nach, langsam. Er folgt dem Finger genau; wer hastet oder danebenkommt, den hört das ganze Haus. */
import { useRef, useState, type ReactNode } from 'react';

import { aufLinie, hastBei } from '@brauweg/schuhkarton-kern/jagd/knack/schnitt';
import type { SchnittAufgabe, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Buehne, jetzt, useBau, useBilder } from '../minispiele/Buehne';
import { Fuehrung } from './griff';
import type { Aufgabenteil } from './teil';
import { baueSchnitt } from './werkbank';

const { schnitt: Z } = KNACK;
/** Mit Tasten so schnell, dass es gerade noch leise ist; mit dem Stick kann man zu schnell werden (Einheiten je Sekunde). */
const TEMPO = { tasten: 120, stick: 170 } as const;
/** Ein schneller Zug geht in so kurzen Stücken hinaus, dass der Kern jedes davon prüft statt es als Nachzügler zu verwerfen. */
const STUECK = Z.sprung * 0.8;
/** So weit ist es am Ende jedes Stücks der Linie. */
function enden(l: readonly Stelle[]): number[] {
  let s = 0;
  return l.slice(1).map(([x, y], i) => (s += Math.hypot(x - l[i]![0], y - l[i]![1])));
}

export function Schnitt({ aufgabe, tisch }: Aufgabenteil<SchnittAufgabe>): ReactNode {
  const { linie } = aufgabe, teile = useBau((m) => baueSchnitt(m, linie), []), [bis] = useState(() => enden(linie)), [f] = useState(() => new Fuehrung(aufgabe.spitze)), letztes = useRef(jetzt()), greift = useRef(0), fehler = useRef(tisch.fehler());
  useBilder((um) => {
    const dt = Math.min(0.05, um - letztes.current), b = tisch.bild();
    letztes.current = um;
    if (tisch.fehler() !== fehler.current) { fehler.current = tisch.fehler(); f.setze(b.aufgabe.spitze); }
    if (tisch.frei()) {
      const r = tisch.richtung();
      f.fahre(r, r.stick ? TEMPO.stick : TEMPO.tasten, dt);
      const von = b.aufgabe.spitze, dx = f.ort[0] - von[0], dy = f.ort[1] - von[1], weg = Math.hypot(dx, dy);
      if (weg > 0.4) {
        const n = Math.ceil(weg / STUECK), punkte = Array.from({ length: n }, (_, i) => [von[0] + (dx * (i + 1)) / n, von[1] + (dy * (i + 1)) / n]).flat();
        if (tisch.sammle({ spiel: 'schnitt', punkte, um: tisch.zeit() }) === 'fehler') { fehler.current = tisch.fehler(); f.setze(tisch.bild().aufgabe.spitze); }
      }
    }
    const a = tisch.bild().aufgabe, hier = a.spitze, eilt = hastBei(a, tisch.zeit()) / Z.hast, weicht = aufLinie(linie, hier, a.weit).daneben / Z.daneben, laut = b.fertig ? 0 : Math.min(1, Math.max(eilt, weicht)), zittert = laut > 0.55 ? (laut - 0.55) * 4 : 0;
    tisch.laut(laut, eilt >= weicht ? 'schnell' : 'daneben');
    greift.current += ((f.haelt ? 1 : 0) - greift.current) * (1 - Math.exp(-10 * dt));
    teile.schneider.setze(hier[0] + Math.sin(um * 90) * zittert, hier[1] + Math.cos(um * 73) * zittert, { z: 4 + 10 * (1 - greift.current), dreh: -8 * (1 - greift.current) });
    teile.kratzer.forEach((k, i) => { if (laut > 0.5 + i * 0.17) k.setze(hier[0], hier[1], { s: 0.8 + laut * 0.5 }); else k.weg(); });
    teile.geschnitten.forEach((g, i) => { if (b.fertig || a.weit >= bis[i]! - 2) g.setze(0, 0); else g.weg(); });
    if (a.weit < 6 && !b.fertig) teile.start.setze(linie[0]![0] + 7 * Math.max(0, Math.sin(um * 4)), linie[0]![1]); else teile.start.weg();
  });
  return <Buehne finger={f.finger} />;
}
