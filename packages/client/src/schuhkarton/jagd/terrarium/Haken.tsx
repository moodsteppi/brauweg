/**
 * Der Haken hängt an einer Schnur und schwingt nach. Mit ihm zieht man den Stift durch die Rinne im Schloss; stößt er an, klirrt es. Der Griff am anderen Ende folgt dem Finger sofort, der Haken nicht:
 * Wer schnell zieht, muss auch rechtzeitig wieder bremsen.
 */
import { useRef, useState, type ReactNode } from 'react';

import { aufBahn } from '@brauweg/schuhkarton-kern/jagd/knack/draht';
import type { HakenAufgabe, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, TERRARIUMFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Buehne, jetzt, useBau, useBilder } from '../minispiele/Buehne';
import { Fuehrung } from './griff';
import type { Aufgabenteil } from './teil';
import { baueSchloss, SCHNUR } from './werkbank';

const { haken: Z } = KNACK, LUFT = Z.rinne / 2 - Z.stift;
const TEMPO = { tasten: 100, stick: 120 } as const;
/** So oft geht hinaus, wohin der Griff zieht. Dazwischen gilt der letzte: Gerät und Server rechnen so mit genau denselben Zügen. */
const TAKT = 1 / 18;
const RAND = 14;
const imFeld = ([x, y]: Stelle): Stelle => [Math.min(TERRARIUMFELD.b - RAND, Math.max(RAND, x)), Math.min(TERRARIUMFELD.h - RAND, Math.max(RAND, y))];
const rund = (v: number): number => Math.round(v * 100) / 100;

export function Haken({ aufgabe, tisch }: Aufgabenteil<HakenAufgabe>): ReactNode {
  const { bahn } = aufgabe, teile = useBau((m) => baueSchloss(m, bahn), []), [f] = useState(() => new Fuehrung(aufgabe.ziel, imFeld)), letztes = useRef(jetzt()), gesendet = useRef(-1), war = useRef<Stelle>([...aufgabe.ziel]);
  const fehler = useRef(tisch.fehler()), krach = useRef<{ um: number; ort: Stelle } | null>(null), vorher = useRef<Stelle>([...aufgabe.ort]);
  const vorn = (um: number): void => { fehler.current = tisch.fehler(); const { ort } = tisch.bild().aufgabe; krach.current = { um, ort: vorher.current }; f.setze(ort); war.current = [...ort]; };
  useBilder((um) => {
    const dt = Math.min(0.05, um - letztes.current);
    letztes.current = um;
    if (tisch.fehler() !== fehler.current) vorn(um);
    if (tisch.frei()) {
      const r = tisch.richtung();
      f.fahre(r, r.stick ? TEMPO.stick : TEMPO.tasten, dt);
      const ziel: Stelle = [rund(f.ort[0]), rund(f.ort[1])];
      if (um - gesendet.current >= TAKT && (ziel[0] !== war.current[0] || ziel[1] !== war.current[1])) {
        gesendet.current = um; war.current = ziel;
        if (tisch.tu({ spiel: 'haken', ziel, um: tisch.zeit() }) === 'fehler') vorn(um);
      }
    }
    const { aufgabe: a, fertig } = tisch.bild(), [x, y] = a.ort, [gx, gy] = f.ort;
    vorher.current = [x, y];
    tisch.laut(a.ab === null || fertig ? 0 : Math.min(1, Math.max(0, aufBahn(a.bahn, a.ort).daneben / LUFT)), 'beruehrt');
    teile.stift.setze(x, y, { dreh: Math.max(-28, Math.min(28, a.schwung[0] * 0.13)), z: fertig ? 26 : 0 });
    // Die Schnur hängt durch, solange sie nicht gespannt ist.
    const oben = { x, y: y - 14 }, lang = Math.hypot(gx - oben.x, gy + 14 - oben.y), durch = Math.max(0, 16 - lang * 0.3), an = (k: number): { x: number; y: number; z: number } => ({ x: oben.x + (gx - oben.x) * k, y: oben.y + (gy + 14 - oben.y) * k + Math.sin(k * Math.PI) * durch, z: 21 + 20 * k });
    teile.schnur.forEach((s, i) => { const p = an(i / SCHNUR), q = an((i + 1) / SCHNUR), l = Math.hypot(q.x - p.x, q.y - p.y); s.setze((p.x + q.x) / 2, (p.y + q.y) / 2, { z: (p.z + q.z) / 2, dreh: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI, sx: Math.max(0.12, l / 10) }); });
    teile.griff.setze(gx, gy + 14 - 20, { z: 41, s: f.haelt ? 1.08 : 1 });
    teile.ziel.setze(bahn.at(-1)![0], bahn.at(-1)![1], { s: 1 + 0.07 * Math.sin(um * 4) });
    const k = krach.current && (um - krach.current.um) / 0.45;
    if (k !== null && k < 1) teile.funkt.setze(krach.current!.ort[0], krach.current!.ort[1], { s: 0.6 + 0.8 * k }); else teile.funkt.weg();
  });
  return <Buehne finger={f.finger} />;
}
