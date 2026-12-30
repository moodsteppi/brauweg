/**
 * Die Katze hat Hunger: mit der Schleuder drei Fischchen in den Napf. Gezeichnet wird alles für „geradeaus ist oben“; quer ist die ganze
 * Bahn um eine Vierteldrehung gelegt, und nur was aufrecht bleiben muss (die Katze), rechnet seinen Ort selbst aus.
 */
import { useRef, useState, type ReactNode } from 'react';

import type { KatzeAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { baueKatze, GABEL, HOCH, NAPF, QUER, TASCHE, vor } from '../werkfeld/katze';
import { kette, nein, plopp, pocht } from '../werkfeld/regung';
import { Buehne, Taste, entlang, gehalten, jetzt, nach, pfeil, useBau, useBilder, useHand, useSeit, useTasten, useWerkstatt, type Offenteil, type Ort } from './Buehne';

const { katze: Z } = SPIEL;
/** So weit lässt sich das Gummi ziehen; unter `WENIG` war es kein Zug. */
const GUMMI = 104, WENIG = 34;
/** Der Napf ist kleiner als das, was noch zählt: Was knapp aussieht, geht hinein. */
const KLEINER = 0.75;
/** So viel dreht eine gehaltene Taste, Bogenmaß je Sekunde. */
const DREHT = 0.75;

interface Flug { nr: number; ab: number; winkel: number; weit: number; napf: number; trifft: boolean }

export function Katze({ gesperrt, fertig, hoch, vormachen, stand, ziehe }: Offenteil<KatzeAufgabe>): ReactNode {
  const { fuss, lang, sitzt, katze, ruht } = hoch ? HOCH : QUER, { sanft } = useWerkstatt(), teile = useBau((m) => baueKatze(m, hoch), [hoch]), hand = useHand('greift', -20, 0.84);
  const zug = useRef<{ von: Ort; p: Ort } | null>(null), taste = useRef<number | null>(null), tasche = useRef<Ort>({ x: 0, y: 0 }), handOrt = useRef<Ort>(ruht), letztes = useRef(jetzt());
  const flugJetzt = useRef<Flug | null>(null);
  const [flug, setzeFlug] = useState<Flug | null>(null);
  const a = stand()?.aufgabe ?? null;
  /** Solange das Fischchen fliegt, steht der Napf noch, wo er stand. */
  const nr = !a ? 0 : flug ? flug.napf : Math.min(a.treffer, a.naepfe.length - 1), napf = a?.naepfe[nr], frisst = fertig && !flug, napfUm = useSeit(nr), falschUm = useSeit(gesperrt);

  /** Quer liegt die Bahn um eine Vierteldrehung im Uhrzeigersinn. */
  const hinaus = (o: Ort): Ort => (hoch ? { x: fuss.x + o.x, y: fuss.y + o.y } : { x: fuss.x - o.y, y: fuss.y + o.x });
  const herein = (o: Ort): Ort => (hoch ? o : { x: o.y, y: -o.x });
  const gespannt = (p: Ort): { winkel: number; weit: number } | null => { const weit = Math.hypot(p.x, p.y), winkel = Math.atan2(-p.x, p.y); return weit < WENIG || Math.abs(winkel) > 1.2 ? null : { winkel, weit }; };

  const schiess = (winkel: number): void => {
    const s = stand()?.aufgabe, ziel = s?.naepfe[s.treffer];
    if (!s || !ziel || flugJetzt.current) return;
    const urteil = ziehe({ spiel: 'katze', winkel }, hinaus(vor(ziel.winkel, ziel.weite * lang)), Z.flug);
    if (urteil !== 'gut' && urteil !== 'falsch') return;
    // Wer knapp trifft, trifft: Das Fischchen landet dann im Napf und nicht auf seinem Rand.
    const trifft = urteil === 'gut', neben = Math.max(-0.06, Math.min(0.06, winkel - ziel.winkel));
    flugJetzt.current = { nr: Math.random(), ab: jetzt(), winkel: trifft ? ziel.winkel + neben : winkel, weit: ziel.weite * lang * (trifft ? 1 : 1.05), napf: s.treffer, trifft };
    setzeFlug(flugJetzt.current);
  };

  const unten = useTasten((code) => {
    if (pfeil(code)) { taste.current ??= 0; return true; }
    if (code !== 'Space' && code !== 'Enter') return false;
    schiess(taste.current ?? 0);
    taste.current ??= 0;
    return true;
  });

  useBilder((t) => {
    const dt = Math.min(0.05, t - letztes.current), f = flugJetzt.current, s = stand()?.aufgabe, ziel = s?.naepfe[s.treffer];
    letztes.current = t;
    if (taste.current !== null) { const p = gehalten(unten); taste.current = Math.max(-0.6, Math.min(0.6, taste.current + (hoch ? p.x || p.y : p.y || p.x) * DREHT * dt)); }

    // Was das Gummi zeigt: den Finger, die Tasten oder beim Vormachen die Hand.
    let soll: Ort = { x: 0, y: 0 }, zeigt: Ort = vormachen ? ruht : { x: ruht.x + 40, y: ruht.y + 260 }, druck = false;
    if (zug.current) soll = herein(zug.current.p);
    else if (taste.current !== null) soll = { x: -Math.sin(taste.current) * 80, y: Math.cos(taste.current) * 80 };
    else if (vormachen && ziel) {
      const v = t % 2.4, wo = { x: -Math.sin(ziel.winkel) * 92, y: Math.cos(ziel.winkel) * 92 }, los = hinaus({ x: 0, y: TASCHE });
      zeigt = entlang([[0, ruht], [0.5, los], [0.65, los], [1.25, hinaus({ x: wo.x, y: wo.y + TASCHE })], [1.85, hinaus({ x: wo.x, y: wo.y + TASCHE })], [2.35, ruht]], v);
      druck = v > 0.5 && v < 1.85;
      if (v > 0.65 && v < 1.85) { const h = herein({ x: zeigt.x - los.x, y: zeigt.y - los.y }); soll = h; }
    }
    const weit = Math.hypot(soll.x, soll.y), k = weit > GUMMI ? GUMMI / weit : 1, folgt = druck || zug.current || taste.current !== null ? 1 : 0.5;
    tasche.current = { x: tasche.current.x + (soll.x * k - tasche.current.x) * folgt, y: tasche.current.y + (soll.y * k - tasche.current.y) * folgt };
    const p = f ? { x: 0, y: 0 } : tasche.current, spannt = f || gesperrt || fertig ? null : gespannt(p);
    const legt = hoch ? 0 : 90, grad = (w: number): number => (w * 180) / Math.PI + legt, winkel = grad(spannt?.winkel ?? 0), los = hinaus({ x: p.x, y: p.y + TASCHE });
    // Zwei Stränge von den Enden der Gabel zum Leder; gespannt werden sie dünner.
    teile.gummi.forEach((g, i) => { const von = hinaus({ x: i ? 38 : -38, y: -32 }), an = hinaus({ x: p.x + (i ? 17 : -17), y: p.y + TASCHE + 6 }); kette([g], (k) => [von.x + (an.x - von.x) * k, von.y + (an.y - von.y) * k], () => GABEL - 6, 1.15 - Math.hypot(p.x, p.y) / 300); });
    teile.tasche.setze(los.x, los.y, { z: GABEL - 6, dreh: winkel });
    if (f || fertig) teile.fisch.weg(); else teile.fisch.setze(los.x, los.y, { z: GABEL + 2, dreh: winkel });
    const ab = hinaus({ x: 0, y: TASCHE });
    if (spannt) teile.linie.setze(ab.x, ab.y, { z: 20, dreh: winkel }); else teile.linie.weg();
    if (f) {
      const v = Math.min(1, (t - f.ab) / Z.flug), o = hinaus(vor(f.winkel, f.weit * v)), hebt = Math.sin(Math.PI * v);
      teile.fliegt.setze(o.x, o.y, { z: GABEL * (1 - v) + 10 * v + 110 * hebt, dreh: grad(f.winkel), kipp: sanft ? 0 : 360 * v * (f.trifft ? 1 : 0.94), s: 1 + 0.1 * hebt });
      teile.schatten.setze(o.x + 6 + 20 * hebt, o.y + 8 + 26 * hebt, { dreh: grad(f.winkel), s: 1 + 0.5 * hebt });
      // Daneben bleibt es liegen, solange alles steht; der Napf rückt erst weiter, wenn es drin ist.
      if (t - f.ab > (f.trifft ? Z.flug + 0.04 : 0.8)) { flugJetzt.current = null; setzeFlug(null); }
    } else { teile.fliegt.weg(); teile.schatten.weg(); }

    // Der Napf mit der Katze dahinter. Rückt er weiter, springt beides an der neuen Stelle hervor.
    const n = napf ? hinaus(vor(napf.winkel, napf.weite * lang)) : null, satt = frisst || (flug?.trifft ?? false);
    if (n && napf) {
      const s = sanft ? 1 : plopp(t - napfUm), rn = (KLEINER * Z.trifft * napf.weite * lang) / NAPF, kx = n.x + sitzt.x, ky = n.y + sitzt.y - (hoch ? rn * NAPF * 0.6 : 0), schuettelt = gesperrt ? nein(t - falschUm) : 0, kaut = satt && !sanft ? 5 * Math.abs(Math.sin(t * 11)) : 0;
      teile.napf.setze(n.x, n.y, { z: 2, s: rn * s });
      if (frisst) { teile.drin.setze(n.x, n.y, { z: 12, dreh: 70, s: 0.85 }); teile.ziel.weg(); } else { teile.drin.weg(); teile.ziel.setze(n.x, n.y, { z: 2, s: rn * s * (sanft ? 1 : pocht(t, 0.05)) }); }
      teile.katze.setze(kx, ky, { z: 2, s: katze * s });
      teile.schwanz.setze(kx + 30 * katze, ky - 12 * katze, { z: 2, s: katze * s, dreh: sanft ? 0 : 12 * Math.sin(t * 2.6) });
      const kopf = { z: 40 * katze, s: katze * s, dreh: sanft ? 0 : 4 * Math.sin(t * 1.7) }, ox = kx + schuettelt, oy = ky + (-82 + kaut) * katze;
      teile.kopf.setze(ox, oy, kopf);
      teile.blick[satt ? 'zu' : 'offen'].setze(ox, oy, kopf); teile.blick[satt ? 'offen' : 'zu'].weg();
      if (gesperrt) teile.brauen.setze(ox, oy, kopf); else teile.brauen.weg();
    } else for (const e of [teile.napf, teile.drin, teile.ziel, teile.katze, teile.schwanz, teile.kopf, teile.blick.offen, teile.blick.zu, teile.brauen]) e.weg();

    // Hier zieht man hin.
    const hin = hinaus({ x: 0, y: 112 + (sanft ? 0 : 7 * Math.sin(t * 6.5)) });
    if (vormachen) teile.pfeil.setze(hin.x, hin.y, { z: 26, dreh: legt }); else teile.pfeil.weg();
    handOrt.current = nach(handOrt.current, zeigt, 0.35);
    hand.setze(handOrt.current, druck, 1, GABEL + 14);
  });

  return (
    <Buehne finger={{
      runter: (o) => { taste.current = null; zug.current = { von: o, p: { x: 0, y: 0 } }; },
      zieht: (o) => { const z = zug.current; if (z) z.p = { x: o.x - z.von.x, y: o.y - z.von.y }; },
      hoch: () => {
        const z = zug.current, spannt = z ? gespannt(herein(z.p)) : null;
        zug.current = null;
        if (spannt) schiess(spannt.winkel);
      },
    }}>
      {!hoch && <><Taste x={36} y={300} an={-90} /><Taste x={36} y={334} an={90} /><Taste x={100} y={334} an="leer" /></>}
    </Buehne>
  );
}
