/** Der Müll quillt über: Glas oder Papier? Acht Stücke nach links oder rechts in die richtige Tonne schnippen. Nach dem vierten tauschen die Tonnen die Plätze. */
import { useRef, useState, type ReactNode } from 'react';

import type { MuellAufgabe, Seite, Sorte } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { baueMuell, HOCH, QUER } from '../werkfeld/muell';
import { nein, plopp, pocht } from '../werkfeld/regung';
import { Buehne, Taste, entlang, jetzt, klemme, nach, pfeil, useBau, useBilder, useHand, useSeit, useTasten, useWerkstatt, weich, type Offenteil, type Ort } from './Buehne';

/** Ab so viel Weg zur Seite fliegt es, ohne auf das Abheben zu warten; beim Abheben reicht weniger. */
const WEIT = 46, ZUCKT = 14;
/** So lange fliegt es (Sekunden), und so lange rutscht das nächste nach. */
const WURF = 0.26, RUTSCHT = 0.18;

/** `nr`: das wievielte Stück. */
interface Wurf { nr: number; um: number; von: Ort; nach: Ort }

export function Muell({ gesperrt, fertig, hoch, vormachen, stand, ziehe }: Offenteil<MuellAufgabe>): ReactNode {
  const { links, rechts, boden, s: gr, stueck, gross, ruht } = hoch ? HOCH : QUER, { sanft } = useWerkstatt();
  const s0 = stand(), a = s0?.aufgabe ?? null, wandern = s0 !== null && s0.zeit < s0.aufgabe.tauschtBis;
  const teile = useBau((m) => baueMuell(m, a?.stuecke ?? [], hoch), [hoch, a && JSON.stringify(a.stuecke)]), hand = useHand('zeigt', -24, 0.84);
  const zug = useRef<{ von: Ort; weg: Ort } | null>(null), handOrt = useRef<Ort>(ruht), gezogen = useRef<Ort>({ x: 0, y: 0 }), wuerfe = useRef<readonly Wurf[]>([]);
  /** Welche Tonne den letzten Fehlwurf abgelehnt hat. */
  const [falsch, setzeFalsch] = useState<Sorte | null>(null);
  const falschUm = useSeit(gesperrt), dranUm = useSeit(`${a?.getan}${wandern}`);
  /** Wo das nächste wartet, kleiner. */
  const danach: Ort = { x: stueck.x, y: stueck.y + (hoch ? -110 : 132) };

  useBilder((t) => {
    const s = stand(), linksGlas = s?.aufgabe.glasLinks ?? true, k = weich(s ? 1 - klemme((s.aufgabe.tauschtBis - s.zeit) / SPIEL.muell.tausch) : 1), bogen = Math.sin(Math.PI * k), zuckt = (sorte: Sorte): number => (gesperrt && falsch === sorte ? nein(t - falschUm) : 0);
    // Beim Tausch geht die eine hinten herum, die andere vorn vorbei.
    const von = linksGlas ? rechts : links, hin = linksGlas ? links : rechts;
    teile.glas.setze(von + (hin - von) * k + zuckt('glas'), boden - 14 * bogen, { s: gr, z: -110 * bogen });
    teile.papier.setze(hin + (von - hin) * k + zuckt('papier'), boden, { s: gr, z: 90 * bogen });
    const z = zug.current;
    gezogen.current = nach(gezogen.current, z ? z.weg : { x: 0, y: 0 }, z ? 1 : 0.3);
    let versatz = gezogen.current, druck = false, ziel: Ort = vormachen ? ruht : { x: ruht.x + 60, y: ruht.y + 280 };
    if (vormachen && s) {
      // Einmal zur richtigen Seite wischen und zurück; geschossen wird dabei nicht.
      const v = t % 1.9, richtig = (s.aufgabe.stuecke[s.aufgabe.getan]?.sorte === 'glas') === linksGlas ? -1 : 1, wisch = { x: stueck.x + richtig * 92, y: stueck.y + 16 };
      ziel = entlang([[0, ruht], [0.5, stueck], [0.7, stueck], [1.05, wisch], [1.25, wisch], [1.8, ruht]], v);
      druck = v > 0.5 && v < 1.2;
      if (druck && v > 0.7) versatz = { x: (ziel.x - stueck.x) * 0.9, y: 0 };
    }
    const jetzige = s?.aufgabe.getan ?? 0, geht = s !== null && s.zeit < s.aufgabe.tauschtBis, da = !fertig && !geht;
    teile.stuecke.forEach((st, i) => {
      const w = wuerfe.current.find((x) => x.nr === i), f = w ? (t - w.um) / WURF : 1;
      if (w && f < 1) { st.setze(w.von.x + (w.nach.x - w.von.x) * f, w.von.y + (w.nach.y - w.von.y) * f - 70 * Math.sin(Math.PI * f), { z: 74 - 60 * f * f, dreh: sanft ? 0 : Math.sign(w.nach.x - w.von.x) * 260 * f, s: gross * (1 - 0.5 * f) }); return; }
      if (i === jetzige && da) {
        const r = sanft ? 1 : weich((t - dranUm) / RUTSCHT), klein = 1 - r;
        st.setze(stueck.x + versatz.x + (danach.x - stueck.x) * klein + (gesperrt ? nein(t - falschUm) : 0), stueck.y + versatz.y * 0.5 + (danach.y - stueck.y) * klein, { z: 74 + (sanft ? 0 : 3 * Math.sin(t * 3)), dreh: versatz.x * 0.16, wende: versatz.x * 0.35, s: gross * (0.36 + 0.64 * r) });
      } else if (i === jetzige + 1 && da) st.setze(danach.x, danach.y, { z: 50, s: 0.4 * plopp(t - dranUm - RUTSCHT / 2) }); else st.weg();
    });
    // Wohin man schnippen kann.
    teile.pfeile.forEach((p, i) => { const r = i ? 1 : -1; if (da) p.setze(stueck.x + r * (108 + (sanft ? 0 : 5 * Math.sin(t * 6.5))), stueck.y, { z: 74, dreh: i ? 0 : 180, s: pocht(t, sanft ? 0 : 0.06) }); else p.weg(); });
    handOrt.current = nach(handOrt.current, ziel, 0.3);
    hand.setze(handOrt.current, druck, undefined, 90);
  });

  const wirf = (seite: Seite): void => {
    const s = stand();
    if (!s?.aufgabe.stuecke[s.aufgabe.getan]) return;
    const dort = { x: seite === 'links' ? links : rechts, y: boden - 176 * gr }, von = { x: stueck.x + gezogen.current.x, y: stueck.y };
    zug.current = null;
    const urteil = ziehe({ spiel: 'muell', seite, um: s.zeit }, dort, 0.2);
    if (urteil === 'falsch') setzeFalsch((seite === 'links') === s.aufgabe.glasLinks ? 'glas' : 'papier');
    if (urteil !== 'gut') return;
    gezogen.current = { x: 0, y: 0 };
    wuerfe.current = [...wuerfe.current.slice(-2), { nr: s.aufgabe.getan, um: jetzt(), von, nach: dort }];
  };
  useTasten((code) => { const p = pfeil(code); if (!p?.x) return false; wirf(p.x < 0 ? 'links' : 'rechts'); return true; });

  return (
    <Buehne finger={{
      runter: (o) => { zug.current = { von: o, weg: { x: 0, y: 0 } }; },
      zieht: (o) => {
        const z = zug.current;
        if (!z) return;
        z.weg = { x: o.x - z.von.x, y: o.y - z.von.y };
        if (!gesperrt && !wandern && Math.abs(z.weg.x) >= WEIT) wirf(z.weg.x < 0 ? 'links' : 'rechts');
      },
      hoch: () => { const z = zug.current; zug.current = null; if (z && Math.abs(z.weg.x) >= ZUCKT) wirf(z.weg.x < 0 ? 'links' : 'rechts'); },
    }}>
      {!hoch && <><Taste x={links} y={boden + 8} an={180} /><Taste x={rechts} y={boden + 8} an={0} /></>}
    </Buehne>
  );
}
