/** Vier Teller drehen sich auf Stäben. Wer wackelt, braucht einen Stoß; wer ruhig läuft, fällt vom Anfassen. Durchhalten, bis die Leiste unten voll ist. */
import { useRef, useState, type ReactNode } from 'react';

import { spielzeit, wackelt } from '@brauweg/schuhkarton-kern/jagd/spiele/teller';
import type { TellerAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WEG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { nein, plopp } from '../werkfeld/regung';
import { baueTeller, HOCH, NEIGT, QUER, STAB } from '../werkfeld/teller';
import { Buehne, Taste, Zeigertasten, entlang, jetzt, klemme, nach, useBau, useBilder, useHand, useTasten, type Offenteil, type Ort } from './Buehne';

/** So lange fällt einer, bis er unten zerspringt, und so lange fliegen die Scherben. */
const FAELLT = 0.32, SPLITTERT = 0.5;

export function Teller({ gesperrt, fertig, hoch, vormachen, stand, ziehe, schau }: Offenteil<TellerAufgabe>): ReactNode {
  const { teller, feld, leiste, s: gr, ruht } = hoch ? HOCH : QUER;
  const teile = useBau((m) => baueTeller(m, hoch), [hoch]), hand = useHand('zeigt', -24, 0.84);
  const dreht = useRef<number[]>([0, 1, 2, 3]), handOrt = useRef<Ort>(ruht), letztes = useRef(jetzt()), stoss = useRef<{ nr: number; um: number } | null>(null);
  const zielUm = useRef<number | null>(null);
  /** Wann welcher Teller laut Aufgabe fällt, vom letzten Bild: Daran sieht man, welcher es war. */
  const faellt = useRef<readonly number[]>([]);
  /** Was gerade schiefging: `sturz` von allein, sonst wurde ein ruhiger angefasst. */
  const [malheur, setzeMalheur] = useState<{ nr: number; um: number; sturz: boolean } | null>(null);

  useBilder((t) => {
    const dt = Math.min(0.05, t - letztes.current), regung = schau({ x: leiste.x1, y: leiste.y - 20 }), s = stand();
    letztes.current = t;
    if (!s) return;
    const { aufgabe: a, zeit } = s, um = spielzeit(a, zeit), steht = zeit < a.ab;
    if (regung === 'fehler') { const nr = a.faellt.findIndex((f, i) => f !== faellt.current[i]); if (nr >= 0) setzeMalheur({ nr, um: t, sturz: true }); }
    faellt.current = a.faellt;

    let dringend = -1, am = 0;
    teller.forEach((p, i) => {
      const w = fertig ? 0 : wackelt(a, i, zeit);
      if (w > am) { am = w; dringend = i; }
      if (!steht) dreht.current[i]! += dt * (15 - 11 * w);
      // Beim Anfassen eines ruhigen kippt genau er, bis es weitergeht.
      const kippt = malheur?.nr === i && gesperrt && !malheur.sturz ? 1 : 0, neigt = kippt ? 22 * Math.sin(t * 34) : steht ? w * 14 : (4 + 24 * w) * Math.sin(um * (9 + 3 * w) + i) * (w > 0 ? 0.35 + 0.65 * w : 0);
      const vorn = kippt || steht ? 0 : 13 * w * Math.cos(um * (9 + 3 * w) + i);
      const huepft = stoss.current?.nr === i ? Math.max(0, 1 - (t - stoss.current.um) / 0.3) : 0, gefallen = malheur?.nr === i && malheur.sturz && t - malheur.um < WEG.sperre ? t - malheur.um : -1;
      const k = gefallen < 0 ? 0 : Math.min(1, gefallen / FAELLT), x = p.x + neigt * 0.45, y = p.y - 16 * Math.sin(Math.PI * huepft);
      if (k >= 1) teile.teller[i]!.weg();
      else teile.teller[i]!.setze(x + 34 * k, y + (p.boden - p.y) * k * k, { z: 60 * k, dreh: neigt + 150 * k, kipp: NEIGT + vorn, wende: (dreht.current[i]! * 180) / Math.PI, s: gr });
      const lang = Math.hypot(x - p.x, p.boden - 12 - p.y);
      teile.staebe[i]!.setze(p.x, p.boden - 12, { dreh: (Math.atan2(x - p.x, p.boden - 12 - p.y) * 180) / Math.PI, sy: (lang - 9) / STAB });
      if (w > 0 && gefallen < 0) teile.rufe[i]!.setze(p.x, p.y - 56 * gr, { z: 46, s: gr * (0.5 + 0.62 * w) * (steht ? 1 : 1 + 0.08 * Math.sin(t * 16)) }); else teile.rufe[i]!.weg();
    });
    const ab = malheur && gesperrt ? teller[malheur.nr]! : null, fliegt = ab && malheur!.sturz ? (t - malheur!.um - FAELLT) / SPLITTERT : -1;
    teile.scherben.forEach((e, i) => { const r = i - 2.5, f = Math.min(1, fliegt); if (ab && fliegt >= 0) e.setze(ab.x + 34 + r * (8 + 20 * f), ab.boden - 6 - 90 * f * (1 - f) * (1 + (i % 3) * 0.4), { z: 60 + 20 * f, dreh: i * 50 + 200 * f * Math.sign(r), kipp: i * 30, s: plopp(fliegt * SPLITTERT, 0.1) }); else e.weg(); });
    if (ab && !malheur!.sturz) teile.kreuz.setze(ab.x + nein(t - malheur!.um), ab.y - 54, { z: 60 }); else teile.kreuz.weg();
    const anteil = klemme(um / a.ziel);
    teile.voll.setze(leiste.x0, leiste.y, { sx: ((leiste.x1 - leiste.x0) * anteil) / 100 });
    if (anteil >= 1) zielUm.current ??= t; else zielUm.current = null;
    teile.stern.setze(leiste.x1, leiste.y, { s: zielUm.current === null ? 1 : 1 + 0.7 * Math.max(0, 1 - (t - zielUm.current) / 0.5), dreh: zielUm.current === null ? 0 : 144 * klemme((t - zielUm.current) / 0.5) });

    let ziel: Ort = vormachen ? ruht : { x: ruht.x + 60, y: ruht.y + 280 }, druck = false;
    if (vormachen) {
      const an = teller[dringend < 0 ? 1 : dringend]!, da = { x: an.x + 30, y: an.y + 8 }, v = t % 1.2;
      if (dringend >= 0) { ziel = entlang([[0, { x: da.x + 34, y: da.y + 44 }], [0.4, da], [0.65, da], [1.1, { x: da.x + 34, y: da.y + 44 }]], v); druck = v > 0.4 && v < 0.7; }
    }
    handOrt.current = nach(handOrt.current, ziel);
    hand.setze(handOrt.current, druck, undefined, 78);
  });

  const stosse = (nr: number): void => {
    const s = stand();
    if (!s) return;
    const urteil = ziehe({ spiel: 'teller', teller: nr, um: s.zeit }, { x: teller[nr]!.x, y: teller[nr]!.y - 30 });
    if (urteil === 'falsch') setzeMalheur({ nr, um: jetzt(), sturz: false });
    if (urteil === 'gut') { stoss.current = { nr, um: jetzt() }; faellt.current = stand()?.aufgabe.faellt ?? faellt.current; }
  };
  useTasten((code) => { const nr = /^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1]; if (!nr) return false; stosse(Number(nr) - 1); return true; });

  return (
    <Buehne finger={{ jeder: true, runter: (o) => { const nr = teller.findIndex((p) => Math.abs(o.x - p.x) <= feld.b && o.y >= p.y - feld.oben && o.y <= p.y + feld.unten); if (nr >= 0) stosse(nr); } }} zeiger={{ ab: teller[0]!, halte: teller }}>
      {!hoch && teller.map((p, i) => <Taste key={i} x={p.x + 46} y={p.boden - 8} an={String(i + 1)} />)}
      {!hoch && <Zeigertasten x={34} y={326} />}
    </Buehne>
  );
}
