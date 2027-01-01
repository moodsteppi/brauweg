/**
 * Die Zeit zurückdrehen: Um die beiden Erden liegt der Zeitring. Wer ihn gegen den Uhrzeigersinn zieht, dreht alles zurück; wer loslässt oder falsch herum zieht, sieht die
 * Zeiger wieder vorlaufen. Finger und Maus ziehen im Kreis, links hält man die Taste, am Controller kreist der Stick.
 */
import { useRef, type ReactNode } from 'react';

import type { PlanetAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { useGeraet } from '../eingabe/geraet';
import { amRing, baueZeitring, HOCH, LICHTER, QUER } from '../werkfeld/planet';
import { Buehne, Pfeiltasten, Taste, gehalten, klemme, pfeil, useBau, useBilder, useHand, useTasten, type Offenteil, type Ort } from './Buehne';

const { umdrehungen: RUNDEN } = SPIEL.planet;
/** Abstand zwischen zwei Zügen in Sekunden, wie beim Rühren. */
const SENDEN = 0.055;
/** Mit der Taste: Umdrehungen je Sekunde. */
const TASTE = 0.75;
/** Näher an der Mitte ist die Richtung des Fingers nur Zittern. */
const MITTE = 30, STICK_AB = 0.6, KREIS = 2 * Math.PI;

export function Planet({ fertig, hoch, vormachen, stand, ziehe, schau }: Offenteil<PlanetAufgabe>): ReactNode {
  const l = hoch ? HOCH : QUER, teile = useBau((m) => baueZeitring(m, hoch), [hoch]), hand = useHand('greift', -30, 0.86);
  /** Wo der Finger liegt, Bogenmaß im Uhrzeigersinn; null: gar nicht. */
  const finger = useRef<number | null>(null), ohneFinger = useRef(false), um = useRef(0), gesendet = useRef(0), fertigUm = useRef<number | null>(null);
  const unten = useTasten((code) => (pfeil(code)?.x ?? 0) !== 0);

  useBilder((t) => {
    const dt = klemme(t - um.current, 0, 0.05), a = stand()?.aufgabe ?? null, s = unten.stick, richtung = Math.hypot(s.x, s.y) > 0 ? 0 : gehalten(unten).x;
    um.current = t;
    if (Math.hypot(s.x, s.y) > STICK_AB) { finger.current = Math.atan2(s.y, s.x); ohneFinger.current = true; }
    else if (richtung) {
      // Links heißt zurück, rechts vorwärts: wie an einer Uhr, die man oben anfasst.
      const w = (finger.current ?? 0) + Math.sign(richtung) * TASTE * KREIS * dt;
      finger.current = Math.atan2(Math.sin(w), Math.cos(w)); ohneFinger.current = true;
    } else if (ohneFinger.current) { finger.current = null; ohneFinger.current = false; }
    const f = finger.current;
    if (f !== null && a && !fertig && t - gesendet.current >= SENDEN) { gesendet.current = t; ziehe({ spiel: 'planet', winkel: f }, amRing(l, (f * 180) / Math.PI + 90)); }
    schau(l.mitte);

    const weit = fertig ? RUNDEN : a?.weit ?? 0, grad = -weit * 360;
    fertigUm.current = fertig ? fertigUm.current ?? t : null;
    // Ohne Finger sitzt der Knauf dort, wohin die Zeit ihn trägt: Läuft sie vor, wandert er mit.
    const knauf = f !== null ? (f * 180) / Math.PI + 90 : vormachen ? -((t * 0.5) % 1) * 360 : grad, o = amRing(l, knauf);
    if (fertig) teile.knauf.weg(); else teile.knauf.setze(o.x, o.y);
    if (fertig) teile.pfeil.weg(); else teile.pfeil.setze(l.mitte.x, l.mitte.y, { s: vormachen ? 1 + 0.03 * Math.sin(t * 6) : 1 });
    teile.gross.setze(l.mitte.x, l.mitte.y, { dreh: grad });
    teile.klein.setze(l.mitte.x, l.mitte.y, { dreh: grad / 12 });
    teile.lichter.forEach((p, i) => {
      if (i >= (weit / RUNDEN) * LICHTER - 1e-6) { p.weg(); return; }
      const w = amRing({ ...l, r: l.r + 1 }, -((i + 0.5) / LICHTER) * 360);
      p.setze(w.x, w.y, { z: 10 });
    });
    teile.punkte.forEach((p, i) => { if (i < Math.floor(weit + 1e-6)) p.setze(l.mitte.x + (i - (RUNDEN - 1) / 2) * 34, l.mitte.y + l.r + 28, { z: 8 }); else p.weg(); });
    teile.schimmer.setze(l.mitte.x, l.mitte.y, { s: 0.55 + 0.45 * (weit / RUNDEN) + 0.02 * Math.sin(t * 3) });
    // Der letzte Schritt: ein kurzer heller Ring, der nach außen läuft.
    const seit = fertigUm.current === null ? -1 : t - fertigUm.current;
    if (seit >= 0 && seit < 0.7) teile.blitz.setze(l.mitte.x, l.mitte.y, { s: 0.2 + 1.3 * (seit / 0.7), sz: 1 - seit / 0.7 + 0.01 }); else teile.blitz.weg();
    hand.setze({ x: o.x + 40, y: o.y + 40 }, vormachen || f !== null, 1, 44);
  });

  const zieht = (o: Ort): void => {
    const x = o.x - l.mitte.x, y = o.y - l.mitte.y;
    if (Math.hypot(x, y) >= MITTE) finger.current = Math.atan2(y, x);
  };

  return (
    <Buehne finger={{ runter: zieht, zieht, hoch: () => { finger.current = null; } }}>
      {!hoch && <Drehtasten />}
    </Buehne>
  );
}
const Drehtasten = (): ReactNode => (useGeraet() === 'pad' ? <Pfeiltasten x={-34} y={326} /> : <><Taste x={34} y={326} an={180} /></>);
