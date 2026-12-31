/** Der Teekessel pfeift: Halten gießt ein, im grünen Feld loslassen. Dreimal. */
import { useRef, type ReactNode } from 'react';

import { spielSchritt, spielZug } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { Becher, KesselAufgabe, SpielSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueFeld, baueKessel, BECHER, breite, HERD, hoehe, SCHEIBEN, SCHWEBT, TASSEN, TUELLE } from '../werkfeld/kessel';
import { bogen, kette, plopp, pocht } from '../werkfeld/regung';
import { Buehne, Taste, jetzt, klemme, useBau, useBilder, useHand, useSeit, useTasten, useWerkstatt, weich, type Spielteil } from './Buehne';

const KIPPT = 34;
const VORGEMACHT: Becher = { von: 0.66, bis: 0.84, tempo: 0.65 };

export function Kessel({ aufgabe, punkte, gesperrt, fertig, hoch, vormachen, melde, fehler }: Spielteil<Extract<SpielSicht, { art: 'kessel' }>>): ReactNode {
  const { sanft } = useWerkstatt(), drueckt = useRef(false);
  /** Es fließt: dieselbe Aufgabe, die der Server hat, nur mit der Uhr des Geräts. */
  const fliesst = useRef<KesselAufgabe | null>(null);
  const lage = useRef({ x: HERD.x, y: HERD.y, kippt: 0, stand: 0, um: 0 });
  const becher = aufgabe?.becher ?? null;
  /** Der Becher ist dran. Ist sein Loslassen noch unterwegs, steht er schon auf dem Tablett, und der nächste ist unbekannt. */
  const dran = !fertig && (aufgabe === null || (becher !== null && punkte === aufgabe.voll));
  const zeigt = becher ?? VORGEMACHT;
  const teile = useBau((m) => baueKessel(m, hoch), [hoch]), feld = useBau((m) => baueFeld(m, zeigt), [zeigt.von, zeigt.bis]), hand = useHand('greift', 38, 0.86), glasUm = useSeit(punkte), falschUm = useSeit(gesperrt);

  const laesstLos = (): void => {
    drueckt.current = false;
    const a = fliesst.current;
    if (!a) return;
    fliesst.current = null;
    const zug = { spiel: 'kessel', haelt: false } as const;
    const { stand } = lage.current;
    melde(zug, spielZug(a, zug, jetzt()), { x: BECHER.x, y: hoehe(stand) }, undefined, stand < zeigt.von ? 'frueh' : 'spaet');
  };

  useTasten((code) => { if (code !== 'Space' && code !== 'Enter') return false; drueckt.current = true; return true; }, laesstLos);
  useBilder((t) => {
    const l = lage.current, dt = Math.min(0.05, t - l.um);
    l.um = t;
    if (drueckt.current && !fliesst.current && dran && becher && !gesperrt) {
      const zug = { spiel: 'kessel', haelt: true } as const;
      const a: KesselAufgabe = { art: 'kessel', becher: [becher], voll: 0, haeltSeit: null };
      melde(zug, spielZug(a, zug, t));
      fliesst.current = a;
    }
    const a = fliesst.current;
    if (a && spielSchritt(a, t) === 'falsch') { fliesst.current = null; drueckt.current = false; fehler(); }
    // Vormachen: drücken, bis zur Mitte des grünen Felds, loslassen.
    const runde = (zeigt.von + zeigt.bis) / 2 / zeigt.tempo, v = vormachen ? (t % (runde + 1.7)) - 0.7 : -1;
    const giesst = fliesst.current !== null || (vormachen && v >= 0 && v < runde);
    if (fliesst.current) l.stand = (t - fliesst.current.haeltSeit!) * zeigt.tempo;
    else if (vormachen) l.stand = v < 0 ? 0 : Math.min(v, runde) * zeigt.tempo;
    else l.stand = Math.max(0, l.stand - dt * 4);

    const ziel = fertig || (vormachen && aufgabe === null && v < -0.35) ? HERD : SCHWEBT, zieht = 1 - Math.exp(-dt * 12);
    l.x += (ziel.x - l.x) * zieht; l.y += (ziel.y - l.y) * zieht;
    l.kippt += ((giesst ? KIPPT : 0) - l.kippt) * (1 - Math.exp(-dt * 26));
    const w = (l.kippt * Math.PI) / 180, tuelle = { x: l.x + TUELLE.x * Math.cos(w) - TUELLE.y * Math.sin(w), y: l.y + TUELLE.x * Math.sin(w) + TUELLE.y * Math.cos(w) };
    teile.kessel.setze(l.x, l.y, { z: 6, dreh: l.kippt });
    teile.flammen.setze(HERD.x, 288, { sy: sanft ? 1 : 1 + 0.16 * Math.sin(t * 21) });
    // Er pfeift, solange niemand gießt.
    teile.pfiff.forEach((p, i) => { const k = (t * 0.9 + i / 3) % 1; if (giesst || fertig) p.weg(); else p.setze(tuelle.x + 6 + 34 * k, tuelle.y - 8 - 40 * k, { z: 10, s: sanft ? 0.8 : 0.45 + 0.9 * Math.sin(Math.PI * k) }); });
    hand.setze({ x: l.x - 6 + l.kippt * 0.9, y: l.y - 66 }, vormachen && giesst, 1, 22);

    // Ein neues Glas wird von rechts hereingeschoben.
    const gx = BECHER.x + 170 * (1 - weich(sanft ? 1 : (t - glasUm) / 0.28)), y = hoehe(l.stand), drin = l.stand >= zeigt.von && l.stand <= zeigt.bis;
    const voll = dran ? klemme(l.stand) * SCHEIBEN : 0, je = (BECHER.boden - BECHER.rand) / SCHEIBEN;
    if (dran) { teile.glas.setze(gx, BECHER.boden); feld[drin ? 'drin' : 'feld'].setze(gx, BECHER.boden, { s: 1 }); feld[drin ? 'feld' : 'drin'].weg(); } else { teile.glas.weg(); feld.feld.weg(); feld.drin.weg(); }
    teile.scheiben.forEach((s, i) => { const k = klemme(voll - i); if (k > 0.02) s.setze(gx, BECHER.boden - i * je, { sy: k }); else s.weg(); });
    if (voll > 0.02) teile.spiegel.setze(gx, y - 2 + (giesst && !sanft ? Math.sin(t * 24) * 1.4 : 0), { sx: (2 * breite(y)) / 100 }); else teile.spiegel.weg();
    if (giesst) kette(teile.strahl, (k) => bogen([tuelle.x, tuelle.y], [BECHER.x - 24, tuelle.y - 6], [BECHER.x - 6, BECHER.rand - 14], [BECHER.x - 4, Math.min(BECHER.boden - 4, y)], k), (k) => 6 + 2 * k, sanft ? 1 : 1 + 0.08 * Math.sin(t * 30)); else teile.strahl.forEach((s) => s.weg());

    const tassen = TASSEN[hoch ? 'hoch' : 'quer'];
    teile.tassen.forEach((p, i) => { if (i < punkte) p.setze(tassen.x[i]!, tassen.y + 2, { z: tassen.z, s: i === punkte - 1 ? plopp(t - glasUm) : 1 }); else p.weg(); });
    teile.dampf.forEach((p, i) => { if (i < punkte) p.setze(tassen.x[i]! + (sanft ? 0 : 2 * Math.sin(t * 2.4 + i)), tassen.y - 46 * tassen.s, { z: tassen.z, s: tassen.s * pocht(t + i, 0.08) }); else p.weg(); });
    const spritzt = gesperrt ? (t - falschUm) / 0.6 : -1;
    teile.spritzer.forEach((p, i) => { const r = (i - 2.5) * 26, k = klemme(spritzt); if (spritzt >= 0 && spritzt < 1) p.setze(BECHER.x + r * (0.6 + 1.1 * k), BECHER.rand - 20 - (200 + (i % 3) * 60) * k * (1 - k) + 150 * k * k, { z: 30 + 20 * k, dreh: r * k }); else p.weg(); });
    if (gesperrt) teile.lache.setze(BECHER.x, BECHER.boden + 8, { s: plopp(t - falschUm) }); else teile.lache.weg();
  });

  return (
    <Buehne finger={{ runter: () => { drueckt.current = true; }, hoch: laesstLos }}>
      {!hoch && <Taste x={371} y={350} an="leer" />}
    </Buehne>
  );
}
