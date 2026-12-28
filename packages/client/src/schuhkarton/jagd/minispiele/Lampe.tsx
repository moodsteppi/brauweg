/** Das Licht ist aus: Der Finger führt einen Lichtkegel über die Werkstattwand, drei herausgesprungene Sicherungen wollen gefunden und hineingedrückt werden. */
import { memo, useRef, type ReactNode } from 'react';

import type { LampeAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { Buehne, Druckring, Hand, Pfeiltasten, STRICH, Taste, Wand, gehalten, jetzt, pfeil, setze, useBilder, useTasten, type Offenteil, type Ort } from './Buehne';

/** Das Feld, auf das sich die Anteile beziehen: Es beginnt unter der Kopfleiste. `lang` und `kurz` in Einheiten der Bühne. */
interface Wandmass { x: number; y: number; lang: number; kurz: number }
const QUER: Wandmass = { x: 0, y: 38, lang: 720, kurz: 336 }, HOCH: Wandmass = { x: 160, y: -112, lang: 560, kurz: 400 };
/** Halbe Seite einer Sicherung zum Tippen und so weit über dem Finger liegt der Kegel: Ein Daumen verdeckte ihn sonst. */
const NAH = 40, UEBER = 34;
/** Einheiten je Sekunde, die eine gehaltene Taste den Kegel schiebt. */
const SCHIEBT = 400;
const NACHT = '#17131f';

/** Eine Sicherung: herausgesprungen steht der Knopf vor und ist rot mit Zacken, gedrückt sitzt er tief und trägt einen Haken. */
const Sicherung = memo(function Sicherung({ drin }: { drin: boolean }): ReactNode {
  return (
    <>
      <path d="M-34 -38H34V38H-34Z" fill={FARBE.tinte} opacity="0.35" transform="translate(4 6)" /><path d="M-34 -38H34V38H-34Z" fill={FARBE.creme} {...STRICH} strokeWidth="4" /><circle cx="-25" cy="-29" r="3" fill={FARBE.tinte} /><circle cx="25" cy="29" r="3" fill={FARBE.tinte} />
      {drin
        ? <><circle r="21" fill="#6fae4e" {...STRICH} strokeWidth="4" /><path d="M-9 0L-2 8L10 -7" fill="none" stroke={FARBE.creme} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /></>
        : <><circle r="24" cy="6" fill="#7d3529" {...STRICH} strokeWidth="4" /><circle r="24" cy="-6" fill={FARBE.terrakotta} {...STRICH} strokeWidth="4" /><path d="M4 -22L-10 -4H0L-4 11L11 -8H1Z" fill={FARBE.creme} {...STRICH} strokeWidth="2.4" /></>}
    </>
  );
});

const UMRISS = { fill: 'none', stroke: '#8f6d49', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
/** Lochwand mit aufgemalten Umrissen von Werkzeug: gleichmäßig über die ganze Wand, damit nichts davon auf die Sicherungen deutet. */
const Lochwand = memo(function Lochwand(): ReactNode {
  return (
    <>
      <Wand farbe="#c9a070" linie="#c9a070" />
      {Array.from({ length: 30 }, (_, i) => <path key={i} d={`M-890 ${-560 + i * 44}H1620`} stroke="#8f6d49" strokeWidth="6" strokeLinecap="round" strokeDasharray="0.1 44" />)}
      {Array.from({ length: 45 }, (_, i) => {
        const x = -420 + (i % 9) * 196 + (Math.floor(i / 9) % 2) * 98, y = -260 + Math.floor(i / 9) * 176;
        return <path key={i} transform={`translate(${x} ${y}) rotate(${((i * 53) % 60) - 30})`} {...UMRISS} d={i % 3 === 0 ? 'M-26 -32H22Q32 -30 30 -18H-26ZM-6 -18V40H8V-18' : i % 3 === 1 ? 'M-14 -40Q-22 -20 -6 -14V34Q0 42 6 34V-14Q22 -20 14 -40L6 -28H-6Z' : 'M-44 8L36 -16L40 2L-40 24ZM36 -16Q58 -26 58 -6Q58 10 40 2'} />;
      })}
    </>
  );
});

export function Lampe({ gesperrt, fertig, hoch, vormachen, stand, ziehe }: Offenteil<LampeAufgabe>): ReactNode {
  const mass = hoch ? HOCH : QUER, radius = SPIEL.lampe.licht * mass.kurz, breite = hoch ? mass.kurz : mass.lang, hoehe = hoch ? mass.lang : mass.kurz, mitte = { x: mass.x + breite / 2, y: mass.y + hoehe / 2 };
  const nacht = useRef<SVGGElement>(null), hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null);
  const kegel = useRef<Ort>(mitte), ziel = useRef<{ wo: Ort; sofort: boolean } | null>(null), gedrueckt = useRef<Ort | null>(null), letztes = useRef(jetzt()), handOrt = useRef<Ort>({ x: mitte.x, y: mitte.y + 400 });
  const a = stand()?.aufgabe ?? null;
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
    const dt = Math.min(0.05, t - letztes.current), p = gehalten(unten.current), k = kegel.current, z = ziel.current;
    letztes.current = t;
    if (p.x || p.y) kegel.current = klemme({ x: k.x + p.x * SCHIEBT * dt, y: k.y + p.y * SCHIEBT * dt });
    else if (z) { const g = z.sofort ? 1 : 0.45; kegel.current = { x: k.x + (z.wo.x - k.x) * g, y: k.y + (z.wo.y - k.y) * g }; }
    // Vorgemacht wird mit dem Licht selbst: Es wandert ein Stück, ohne je zu verraten, wo etwas liegt.
    else if (vormachen && a) { const w = Math.min(1, dt * 6), s = { x: mitte.x + Math.sin(t * 2.4) * 46, y: mitte.y + Math.sin(t * 4.8) * 14 }; kegel.current = { x: k.x + (s.x - k.x) * w, y: k.y + (s.y - k.y) * w }; }
    setze(nacht.current, kegel.current);
    const c = kegel.current, h = handOrt.current, soll = vormachen ? { x: c.x + 8, y: c.y + UEBER } : { x: mitte.x + 80, y: mitte.y + 480 };
    handOrt.current = { x: h.x + (soll.x - h.x) * 0.3, y: h.y + (soll.y - h.y) * 0.3 };
    setze(hand.current, handOrt.current); setze(ring.current, handOrt.current);
    if (ring.current) ring.current.style.opacity = vormachen && a ? '1' : '0';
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
      <Lochwand />
      {a?.sicherungen.map((s, i) => { const o = ort(s); return <g key={i} transform={`translate(${o.x} ${o.y})`} data-sicherung={i}><Sicherung drin={a.drin[i]!} />{!a.drin[i] && <circle className="skm-wink" r="47" cy="-2" fill="none" stroke={FARBE.creme} strokeWidth="6" strokeDasharray="26 11" />}</g>; })}
      {/* Die Nacht ist ein sehr breiter Ring um den Kegel: Eine Maske über das ganze Bild ruckelt auf alten Handys. */}
      <g className="skm-nacht" data-aus={fertig || undefined}>
        <g ref={nacht}>
          <circle r={radius + 1300} fill="none" stroke={NACHT} strokeWidth="2600" />
          <circle r={radius - 7} fill="none" stroke={NACHT} strokeWidth="14" opacity="0.22" /><circle r={radius} fill="#ffe9a3" opacity="0.16" /><circle r={radius} fill="none" stroke="#ffe08a" strokeWidth="4" />
        </g>
        {/* Was sitzt, leuchtet auch im Dunkeln: So weiß man, wo man schon war. */}
        {a?.sicherungen.map((s, i) => { const o = ort(s); return a.drin[i] && <g key={i} transform={`translate(${o.x} ${o.y})`}><circle r="34" fill="#a9e07f" opacity="0.28" /><circle r="17" fill="#8fd165" {...STRICH} /><path d="M-7 0L-2 6L8 -6" fill="none" stroke={FARBE.creme} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g>; })}
      </g>
      {!hoch && <><Pfeiltasten x={20} y={336} /><Taste x={152} y={336} an="leer" /></>}
      <Druckring ref={ring} />
      <Hand ref={hand} griff="zeigt" dreh={-20} s={0.8} className={gesperrt ? 'skm-aua' : undefined} />
    </Buehne>
  );
}
