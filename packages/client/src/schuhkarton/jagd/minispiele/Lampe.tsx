/** Das Licht ist aus: Der Finger führt einen Lichtkegel über die Flurwand, drei herausgesprungene Sicherungen wollen gefunden und hineingedrückt werden. */
import { useLayoutEffect, useRef, type ReactNode } from 'react';

import type { LampeAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { baueLampe, HOCH, Nacht, QUER, VORN } from '../werkfeld/lampe';
import { pocht } from '../werkfeld/regung';
import { Buehne, Pfeiltasten, Taste, gehalten, jetzt, nach, pfeil, useBau, useBilder, useHand, useTasten, useWerkstatt, type Offenteil, type Ort } from './Buehne';

/** Halbe Seite einer Sicherung zum Tippen und so weit über dem Finger liegt der Kegel: Ein Daumen verdeckte ihn sonst. */
const NAH = 40, UEBER = 34;
/** Einheiten je Sekunde, die eine gehaltene Taste den Kegel schiebt. */
const SCHIEBT = 400;

export function Lampe({ fertig, hoch, vormachen, stand, ziehe }: Offenteil<LampeAufgabe>): ReactNode {
  const mass = hoch ? HOCH : QUER, radius = SPIEL.lampe.licht * mass.kurz, breite = hoch ? mass.kurz : mass.lang, hoehe = hoch ? mass.lang : mass.kurz, mitte = { x: mass.x + breite / 2, y: mass.y + hoehe / 2 };
  const { werk, sanft } = useWerkstatt(), teile = useBau(baueLampe, []), hand = useHand('zeigt', -20, 0.8), nacht = useRef<Nacht | null>(null), dunkel = useRef(1);
  useLayoutEffect(() => { const n = (nacht.current = new Nacht(werk, radius)); return () => { nacht.current = null; n.entsorgen(); }; }, [werk, radius]);
  const kegel = useRef<Ort>(mitte), ziel = useRef<{ wo: Ort; sofort: boolean } | null>(null), gedrueckt = useRef<Ort | null>(null), letztes = useRef(jetzt()), handOrt = useRef<Ort>({ x: mitte.x, y: mitte.y + 400 });
  const ort = (s: { lang: number; kurz: number }): Ort => (hoch ? { x: mass.x + s.kurz * mass.kurz, y: mass.y + s.lang * mass.lang } : { x: mass.x + s.lang * mass.lang, y: mass.y + s.kurz * mass.kurz });
  const klemme = (o: Ort): Ort => ({ x: Math.max(mass.x, Math.min(mass.x + breite, o.x)), y: Math.max(mass.y, Math.min(mass.y + hoehe, o.y)) });

  /** Drückt die Sicherung, die im Licht und dem Finger am nächsten liegt. */
  const druecke = (finger: Ort, nah: number): boolean => {
    const s = stand()?.aufgabe, k = kegel.current;
    if (!s) return false;
    const [nr = -1] = s.sicherungen.map((e, i) => ({ i, o: ort(e) })).filter(({ i, o }) => !s.drin[i] && Math.hypot(o.x - k.x, o.y - k.y) <= radius && Math.max(Math.abs(o.x - finger.x), Math.abs(o.y - finger.y)) <= nah)
      .sort((p, q) => Math.hypot(p.o.x - finger.x, p.o.y - finger.y) - Math.hypot(q.o.x - finger.x, q.o.y - finger.y)).map(({ i }) => i);
    if (nr < 0) return false;
    const lx = (k.x - mass.x) / breite, ly = (k.y - mass.y) / hoehe;
    return ziehe({ spiel: 'lampe', nr, lang: hoch ? ly : lx, kurz: hoch ? lx : ly }, ort(s.sicherungen[nr]!)) === 'gut';
  };
  const leuchte = (o: Ort, maus: boolean): void => { ziel.current = { wo: klemme(maus ? o : { x: o.x, y: o.y - UEBER }), sofort: maus }; if (maus) kegel.current = ziel.current.wo; };

  const unten = useTasten((code) => {
    if (pfeil(code)) { ziel.current = null; return true; }
    if (code !== 'Space' && code !== 'Enter') return false;
    druecke(kegel.current, radius);
    return true;
  });

  useBilder((t) => {
    const dt = Math.min(0.05, t - letztes.current), p = gehalten(unten), k = kegel.current, z = ziel.current, a = stand()?.aufgabe;
    letztes.current = t;
    if (p.x || p.y) kegel.current = klemme({ x: k.x + p.x * SCHIEBT * dt, y: k.y + p.y * SCHIEBT * dt });
    else if (z) kegel.current = nach(k, z.wo, z.sofort ? 1 : 0.45);
    // Vorgemacht wird mit dem Licht selbst: Es wandert ein Stück, ohne je zu verraten, wo etwas liegt.
    else if (vormachen && a) kegel.current = nach(k, { x: mitte.x + Math.sin(t * 2.4) * 46, y: mitte.y + Math.sin(t * 4.8) * 14 }, Math.min(1, dt * 6));
    const c = kegel.current;
    dunkel.current = Math.max(0, Math.min(1, dunkel.current + (fertig ? -dt / 0.4 : dt / 0.4)));
    nacht.current?.zeige(c.x, c.y, dunkel.current);
    a?.sicherungen.forEach((s, i) => {
      const o = ort(s), drin = a.drin[i]!;
      // Die Nacht ist nicht ganz schwarz, damit man noch das Zimmer ahnt; eine Sicherung aber ist da erst zu sehen, wenn das Licht an sie herankommt.
      if (!drin && dunkel.current > 0.5 && Math.hypot(o.x - c.x, o.y - c.y) > radius + 34) { teile.raus[i]!.weg(); teile.ringe[i]!.weg(); return; }
      teile[drin ? 'drin' : 'raus'][i]!.setze(o.x, o.y); teile[drin ? 'raus' : 'drin'][i]!.weg();
      if (drin) { teile.glut[i]!.setze(o.x, o.y); teile.ringe[i]!.weg(); } else teile.ringe[i]!.setze(o.x, o.y, { s: sanft ? 1 : pocht(t, 0.06), dreh: sanft ? 0 : t * 40 });
    });
    handOrt.current = nach(handOrt.current, vormachen ? { x: c.x + 8, y: c.y + UEBER } : { x: mitte.x + 80, y: mitte.y + 480 }, 0.3);
    hand.setze(handOrt.current, vormachen && !!a, 1, VORN);
  });

  return (
    <Buehne finger={{
      runter: (o, maus) => {
        if (maus) leuchte(o, true);
        gedrueckt.current = druecke(o, NAH) ? o : null;
        if (!gedrueckt.current) leuchte(o, maus);
      },
      zieht: (o, maus) => {
        // Wer eben gedrückt hat, soll das Licht nicht aus Versehen mitnehmen.
        if (gedrueckt.current && Math.hypot(o.x - gedrueckt.current.x, o.y - gedrueckt.current.y) < 26) return;
        gedrueckt.current = null;
        leuchte(o, maus);
      },
      schwebt: (o) => leuchte(o, true),
    }}>
      {!hoch && <><Pfeiltasten x={20} y={336} /><Taste x={152} y={336} an="leer" /></>}
    </Buehne>
  );
}
