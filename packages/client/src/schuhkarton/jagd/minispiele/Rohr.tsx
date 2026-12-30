/** Das Rohr ist geplatzt: sechs Stücke antippen, bis das Wasser vom Hahn ins Becken läuft. Es füllt sofort, was verbunden ist; wo es spritzt, geht es weiter. */
import { useRef, useState, type ReactNode } from 'react';

import type { RohrAufgabe, Rohrstueck } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueRohr, HOCH, kante, OBENAUF, QUER } from '../werkfeld/rohr';
import { Buehne, Pfeiltasten, Taste, entlang, klemme, nach, pfeil, useBau, useBilder, useHand, useTasten, useWerkstatt, weich, type Offenteil, type Ort } from './Buehne';

/** So lange dreht sich ein Stück (Sekunden), und so lange braucht das Wasser durch eines. */
const DREHT = 0.13, FUELLT = 0.16;

export function Rohr({ fertig, hoch, vormachen, stand, ziehe }: Offenteil<RohrAufgabe>): ReactNode {
  const { x, y, je, ruht } = hoch ? HOCH : QUER, h = je / 2, { sanft } = useWerkstatt();
  /** Welches Stück die Tasten meinen; ohne Tasten keines. */
  const [gewaehlt, waehle] = useState<number | null>(null);
  const a = stand()?.aufgabe ?? null;
  const mitte = (t: Rohrstueck): Ort => ({ x: x + je * (t.spalte + 0.5), y: y + je * (t.zeile + 0.5) });
  const teile = useBau((m) => baueRohr(m, a, hoch), [hoch, a?.teile.map((t) => [t.spalte, t.zeile, t.ein, t.aus].join()).join('|')]);
  const hand = useHand('zeigt', -24, 0.8), handOrt = useRef<Ort>(ruht);
  /** Jede Drehung läuft vorwärts weiter, auch über die volle Runde; `ist` holt `grad` ein. */
  const grad = useRef<{ dreh: number; grad: number; ist: number }[]>([]), um = useRef(0), voll = useRef({ zahl: 0, um: 0 });

  useBilder((t) => {
    const jetzige = stand()?.aufgabe, dt = klemme(t - um.current, 0, 0.05);
    um.current = t;
    if (!jetzige) { hand.weg(); return; }
    const dran = !fertig && jetzige.voll < jetzige.teile.length ? jetzige.voll : -1;
    if (voll.current.zahl !== jetzige.voll) voll.current = { zahl: jetzige.voll, um: t };
    jetzige.teile.forEach((s, i) => {
      const m = mitte(s), g = (grad.current[i] ??= { dreh: s.dreh, grad: s.dreh * 90, ist: s.dreh * 90 }), nass = i < jetzige.voll, bau = teile.stuecke[i]!;
      g.grad += ((s.dreh - g.dreh + 4) % 4) * 90; g.dreh = s.dreh;
      g.ist = sanft ? g.grad : Math.min(g.grad, g.ist + (dt / DREHT) * Math.max(90, g.grad - g.ist));
      // Beim Drehen hebt es sich aus der Reihe, sonst schrammte es an den Nachbarn.
      const hub = Math.sin(((g.ist % 90) / 90) * Math.PI) * 14, art = nass ? 2 : i === dran ? 1 : 0;
      bau.platte.forEach((p, k) => { if (k === art) p.setze(m.x, m.y); else if (p.ort) p.weg(); });
      const [da, fort] = nass ? [bau.voll, bau.leer] : [bau.leer, bau.voll];
      da.setze(m.x, m.y, { dreh: g.ist, z: hub }); fort.weg();
    });
    const laeuft = jetzige.voll >= jetzige.teile.length;
    teile.ablauf[laeuft ? 'voll' : 'leer'].setze(0, 0); teile.ablauf[laeuft ? 'leer' : 'voll'].weg();
    const { becken: b, fall } = hoch ? HOCH : QUER, seit = t - voll.current.um;
    if (laeuft) { const fuss = b.y + 6; teile.strahl.setze(sanft ? 0 : Math.sin(t * 40) * 0.8, 0); teile.bad.setze((b.x0 + b.x1) / 2, fuss - 2 - 7 * weich(seit / 0.6)); } else { teile.strahl.weg(); teile.bad.weg(); }
    // Helle Perlen treiben durch alles, was voll ist: durch den Zulauf, und mit dem Wasser weiter.
    const wege = jetzige.teile.slice(0, jetzige.voll).map((s) => { const m = mitte(s), e = kante(s.ein, h), z = kante(s.aus, h); return (k: number): Ort => ({ x: m.x + (1 - k) ** 2 * e.x + k * k * z.x, y: m.y + (1 - k) ** 2 * e.y + k * k * z.y }); });
    const links = y + je * (jetzige.teile[0]!.zeile + 0.5), strecke = wege.length + 2;
    teile.perlen.forEach((p, i) => {
      const s = ((sanft ? 0 : t * 1.9) + (i * strecke) / teile.perlen.length) % strecke, k = s < 2 ? { x: x - (2 - s) * je, y: links } : wege[Math.floor(s - 2)]!((s - 2) % 1), v = s < 2 ? { x: k.x + 1, y: k.y } : wege[Math.floor(s - 2)]!(Math.min(1, ((s - 2) % 1) + 0.02));
      if (s > strecke - 1 && seit < FUELLT) p.weg(); else p.setze(k.x, k.y, { z: OBENAUF, dreh: (Math.atan2(v.y - k.y, v.x - k.x) * 180) / Math.PI });
    });
    const teil = jetzige.teile[dran];
    if (teil) {
      const m = mitte(teil), w = teil.ein * Math.PI / 2, wo = kante(teil.ein, h);
      teile.kreisel.setze(m.x, m.y, { z: OBENAUF + 8, dreh: sanft ? 0 : Math.sin(t * 5.2) * 8 });
      // Dort kommt das Wasser an und findet nicht weiter: Es spritzt.
      teile.tropfen.forEach((p, i) => { const f = ((i / teile.tropfen.length) * 0.5 - 0.25 + (i % 2 ? 0.02 : -0.02)) * Math.PI * 1.7, k = sanft ? 0.5 : (t * 2 + i * 0.37) % 1, l = 12 + k * 66; p.setze(m.x + wo.x + Math.sin(w + f) * l, m.y + wo.y - Math.cos(w + f) * l + k * k * 26, { z: OBENAUF + 6 + 60 * k * (1 - k), s: 1.15 - k * 0.7 }); });
    } else { teile.kreisel.weg(); teile.tropfen.forEach((p) => p.weg()); }
    if (gewaehlt !== null && !fertig) { const m = mitte(jetzige.teile[gewaehlt]!); teile.rahmen.setze(m.x, m.y); } else teile.rahmen.weg();

    const v = t % 1.3, tippt = vormachen && teil !== undefined, m = teil && mitte(teil);
    const ziel = tippt && m ? entlang([[0, { x: m.x + 26, y: m.y + 30 }], [0.45, m], [0.7, m], [1.2, { x: m.x + 26, y: m.y + 30 }]], v) : vormachen ? ruht : { x: ruht.x + 60, y: ruht.y + 260 };
    handOrt.current = nach(handOrt.current, ziel);
    hand.setze(handOrt.current, tippt && v > 0.45 && v < 0.75, undefined, OBENAUF);
  });

  const drehe = (teil: number): void => { const s = stand(), t = s?.aufgabe.teile[teil]; if (t) ziehe({ spiel: 'rohr', teil }, mitte(t)); };
  useTasten((code) => {
    const s = stand(), p = pfeil(code);
    if (!s || (!p && code !== 'Space' && code !== 'Enter')) return false;
    const { teile, voll } = s.aufgabe, jetzige = gewaehlt ?? Math.min(voll, teile.length - 1);
    if (!p) { waehle(jetzige); drehe(jetzige); return true; }
    // Das nächste Stück in dieser Richtung; dazwischen darf Mauer liegen.
    const von = teile[jetzige]!, weit = (t: Rohrstueck): number => { const l = (t.spalte - von.spalte) * p.x + (t.zeile - von.zeile) * p.y, q = Math.abs((t.spalte - von.spalte) * p.y) + Math.abs((t.zeile - von.zeile) * p.x); return l > 0 ? l + 2.5 * q : Infinity; };
    const naechstes = teile.reduce((b, t, i) => (weit(t) < (b < 0 ? Infinity : weit(teile[b]!)) ? i : b), -1);
    waehle(naechstes < 0 ? jetzige : naechstes);
    return true;
  });
  const tippt = (o: Ort): void => {
    waehle(null);
    const s = Math.floor((o.x - x) / je), z = Math.floor((o.y - y) / je), i = stand()?.aufgabe.teile.findIndex((t) => t.spalte === s && t.zeile === z) ?? -1;
    if (i >= 0) drehe(i);
  };

  return <Buehne finger={{ runter: tippt, jeder: true }}>{!hoch && <><Pfeiltasten x={20} y={318} /><Taste x={152} y={318} an="leer" /></>}</Buehne>;
}
