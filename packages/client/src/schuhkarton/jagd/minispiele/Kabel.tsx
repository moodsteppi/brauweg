/**
 * Das Licht ist aus: vier Kabel zum passenden Stecker ziehen. Jede Farbe hat ihre Form, und die Form steht groß auf beiden Enden;
 * so geht es auch, ohne Farben zu unterscheiden. Mit jedem Kabel wird es heller, beim letzten geht das Licht an.
 */
import { useRef, useState, type ReactNode } from 'react';

import { spielZug } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { SpielSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueKabel, HOCH, QUER, RUHE, STECKT } from '../werkfeld/kabel';
import { bogen, kette } from '../werkfeld/regung';
import { Buehne, Zeigertasten, entlang, klemme, nach, useBau, useBilder, useHand, useWerkstatt, type Ort, type Spielteil } from './Buehne';
import { kabelVoraus } from './voraus';

/** So hell ist es mit null bis vier Kabeln. Die Formen muss man immer erkennen. */
const HELL = [0.5, 0.6, 0.72, 0.86, 1.04] as const;

export function Kabel({ aufgabe, punkte, unterwegs, gesperrt, fertig, hoch, vormachen, melde }: Spielteil<Extract<SpielSicht, { art: 'kabel' }>>): ReactNode {
  const { links: LINKS, rechts: RECHTS, oben, je, nahX, nahY, birne, ruht: RUHT } = hoch ? HOCH : QUER, zeile = (i: number): number => oben + i * je, { werk } = useWerkstatt();
  /** Das Kabel am Finger. Die Stelle liegt daneben in einem Ref, damit nicht jede Bewegung neu zeichnet. */
  const [zieht, setzeZieht] = useState<number | null>(null);
  const finger = useRef<Ort | null>(null), handOrt = useRef<Ort>(RUHT), hell = useRef(HELL[0] as number);
  const lage = aufgabe && kabelVoraus(aufgabe, unterwegs);
  const teile = useBau((m) => baueKabel(m, aufgabe, hoch), [hoch, aufgabe && JSON.stringify([aufgabe.kabel, aufgabe.stecker])]), hand = useHand('greift', -24, 0.84);
  /** Wo die Stecker gerade sind: Losgelassen schnappen sie zurück. */
  const stecker = useRef<Ort[]>([]);
  const naechstes = lage ? lage.verbunden.indexOf(null) : -1;
  const ziel = lage && naechstes >= 0 ? lage.stecker.findIndex((s) => s.farbe === lage.kabel[naechstes]!.farbe && s.form === lage.kabel[naechstes]!.form) : -1;
  const gezogen = zieht ?? (vormachen && naechstes >= 0 ? naechstes : null);

  useBilder((t) => {
    let ort: Ort | null = finger.current, drueckt = false;
    if (!ort && vormachen) {
      const von = { x: LINKS + RUHE, y: zeile(Math.max(0, naechstes)) }, dort = { x: RECHTS + STECKT, y: zeile(Math.max(0, ziel)) }, v = t % 2.6;
      ort = lage ? entlang([[0, RUHT], [0.5, von], [0.8, von], [1.7, dort], [2.1, dort], [2.6, RUHT]], v) : RUHT;
      drueckt = lage !== null && v > 0.6 && v < 1.9;
    }
    handOrt.current = nach(handOrt.current, ort ?? (vormachen ? RUHT : { x: RUHT.x + 60, y: RUHT.y + 280 }), finger.current ? 1 : 0.22);
    const o = handOrt.current;
    hand.setze(o, drueckt, 1, 34);
    lage?.kabel.forEach((_, i) => {
      const steckt = lage.verbunden[i], frei = steckt === null || steckt === undefined, am = frei && i === gezogen && (finger.current !== null || drueckt);
      const soll = !frei ? { x: RECHTS + STECKT, y: zeile(steckt) } : am ? o : { x: LINKS + RUHE, y: zeile(i) }, p = (stecker.current[i] = am ? o : nach(stecker.current[i] ?? soll, soll, 0.4));
      const weit = klemme((p.x - LINKS - RUHE) / 160), hebt = 15 + (am ? 22 : 0) * weit, ruhig = Math.sin(t * 2 + i) * (frei && !am ? 3 : 0);
      teile.stecker[i]!.setze(p.x, p.y, { z: hebt, dreh: am ? klemme((p.y - zeile(i)) / 12, -14, 14) : ruhig });
      const a = [LINKS + 26, zeile(i)] as const, d = [p.x - 16, p.y - ruhig * 0.2] as const, w = Math.max(12, Math.abs(d[0] - a[0]) * 0.45), haengt = 14 * weit;
      // Jedes liegt ein Stück höher als das vorige, sonst schnitten sie sich, wo sie sich kreuzen.
      kette(teile.kabel[i]!, (k) => bogen([...a], [a[0] + w, a[1] + haengt], [d[0] - w, d[1] + haengt], [...d], k), (k) => 14 + (hebt - 15) * k + (6 + i * 11) * weit * Math.sin(Math.PI * k));
    });
    teile.lampen.forEach(({ an, aus }, i) => { const da = lage?.verbunden.includes(i) ?? false; (da ? an : aus).setze(RECHTS + (hoch ? 70 : 78), zeile(i)); (da ? aus : an).weg(); });
    const licht = fertig || punkte >= 4;
    teile.birne[licht ? 'an' : 'aus'].setze(birne.x, birne.y); teile.birne[licht ? 'aus' : 'an'].weg();
    hell.current += ((licht ? HELL[4] : HELL[Math.min(punkte, 4)]!) - hell.current) * 0.15;
    werk.hell(hell.current);
  });

  const nahe = (o: Ort, x: number): number => [0, 1, 2, 3].findIndex((i) => Math.abs(o.x - x) <= nahX && Math.abs(o.y - zeile(i)) <= nahY);
  const greift = (o: Ort): void => {
    const i = nahe(o, LINKS);
    if (!lage || gesperrt || i < 0 || lage.verbunden[i] !== null) return;
    finger.current = o;
    setzeZieht(i);
  };
  const laesstLos = (o: Ort): void => {
    const kabel = zieht, stecker = nahe(o, RECHTS);
    finger.current = null;
    setzeZieht(null);
    if (kabel === null || !lage || stecker < 0) return;
    const zug = { spiel: 'kabel', kabel, stecker } as const;
    melde(zug, spielZug(lage, zug, 0), { x: RECHTS - 30, y: zeile(stecker) });
  };

  return (
    <Buehne finger={{ runter: greift, zieht: (o) => { if (finger.current) finger.current = o; }, hoch: laesstLos }}
      zeiger={{ zieht: true, ab: { x: LINKS, y: zeile(0) }, halte: [LINKS, RECHTS].flatMap((x) => [0, 1, 2, 3].map((i) => ({ x, y: zeile(i) }))) }}>
      {!hoch && <Zeigertasten x={34} y={326} />}
    </Buehne>
  );
}
