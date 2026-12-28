/**
 * Die Katze hat Hunger: mit der Schleuder drei Fischchen in den Napf. Gezeichnet wird alles für „geradeaus ist oben“; quer ist die ganze
 * Bahn um eine Vierteldrehung gelegt, und nur was aufrecht bleiben muss (die Katze), rechnet seinen Ort selbst aus.
 */
import { memo, useRef, useState, type ReactNode } from 'react';

import type { KatzeAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { Buehne, Druckring, Hand, STRICH, Taste, Wand, entlang, gehalten, jetzt, pfeil, setze, useBilder, useTasten, type Offenteil, type Ort } from './Buehne';

const { katze: Z } = SPIEL;
/** Wo die Schleuder steht, wie weit es bis zu einem Napf mit `weite` 1 ist, und wo die Katze neben ihm sitzt. */
interface Bahn { fuss: Ort; lang: number; sitzt: Ort; katze: number; ruht: Ort }
const QUER: Bahn = { fuss: { x: 226, y: 200 }, lang: 370, sitzt: { x: 66, y: 22 }, katze: 0.86, ruht: { x: 96, y: 420 } };
const HOCH: Bahn = { fuss: { x: 360, y: 252 }, lang: 262, sitzt: { x: 0, y: -16 }, katze: 0.72, ruht: { x: 470, y: 470 } };
/** So weit lässt sich das Gummi ziehen; unter `WENIG` war es kein Zug. */
const GUMMI = 104, WENIG = 34;
/** Der Napf ist kleiner als das, was noch zählt: Was knapp aussieht, geht hinein. */
const NAPF = 0.75;
/** So viel dreht eine gehaltene Taste, Bogenmaß je Sekunde. */
const DREHT = 0.75;
const TASCHE = -8;

/** Ort auf der Bahn, so weit von der Schleuder in dieser Richtung. */
const vor = (w: number, weit: number): Ort => ({ x: Math.sin(w) * weit, y: TASCHE - Math.cos(w) * weit });

const Fisch = (): ReactNode => (
  <>
    <path d="M0 -25C14 -16 14 6 0 17C-14 6 -14 -16 0 -25Z" fill={FARBE.blaugrau} {...STRICH} />
    <path d="M0 13L13 28H-13Z" fill={FARBE.blaugrau} {...STRICH} />
    <circle cx="-4" cy="-12" r="2.6" fill={FARBE.tinte} /><path d="M-8 -1Q0 4 8 -1M-6 7Q0 11 6 7" fill="none" {...STRICH} strokeWidth="2.4" />
  </>
);

/** Sitzt von vorn gesehen da, Pfoten bei (0, 0). Satt kneift sie die Augen zu. */
const Mieze = memo(function Mieze({ satt, boese }: { satt: boolean; boese: boolean }): ReactNode {
  const dick = { ...STRICH, strokeWidth: 4 };
  return (
    <>
      <path className="skm-schwanz" d="M34 -12Q72 -10 62 -52" fill="none" stroke={FARBE.tinte} strokeWidth="21" strokeLinecap="round" /><path className="skm-schwanz" d="M34 -12Q72 -10 62 -52" fill="none" stroke="#e39a4a" strokeWidth="13" strokeLinecap="round" />
      <path d="M-36 2C-44 -40 -26 -66 0 -66C26 -66 44 -40 36 2Z" fill="#e39a4a" {...dick} /><path d="M-15 1C-20 -30 -10 -44 0 -44C10 -44 20 -30 15 1Z" fill={FARBE.creme} />
      <ellipse cx="-15" cy="0" rx="13" ry="8" fill={FARBE.creme} {...dick} strokeWidth="3" /><ellipse cx="15" cy="0" rx="13" ry="8" fill={FARBE.creme} {...dick} strokeWidth="3" />
      <g className={satt ? 'skm-kaut' : undefined}>
        <path d="M-42 -86L-40 -128L-17 -112H17L40 -128L42 -86C42 -62 24 -52 0 -52C-24 -52 -42 -62 -42 -86Z" fill="#e39a4a" {...dick} />
        <path d="M-34 -108L-33 -118L-26 -112ZM34 -108L33 -118L26 -112Z" fill="#f3b9a8" /><path d="M-7 -110V-98M7 -110V-98M0 -112V-94" {...dick} strokeWidth="3.4" />
        {satt ? <path d="M-27 -82Q-19 -92 -11 -82M11 -82Q19 -92 27 -82" fill="none" {...dick} />
          : <><ellipse cx="-19" cy="-84" rx="9" ry="10" fill="#fff" {...dick} strokeWidth="3" /><ellipse cx="19" cy="-84" rx="9" ry="10" fill="#fff" {...dick} strokeWidth="3" /><circle cx="-18" cy="-81" r="5" fill={FARBE.tinte} /><circle cx="18" cy="-81" r="5" fill={FARBE.tinte} /></>}
        {boese && <path d="M-30 -99L-10 -91M30 -99L10 -91" {...dick} />}
        <path d="M-5 -73H5L0 -67Z" fill="#c2604f" {...dick} strokeWidth="2.4" /><path d="M0 -67Q-6 -58 -13 -63M0 -67Q6 -58 13 -63M-46 -76L-28 -73M-46 -66L-28 -67M46 -76L28 -73M46 -66L28 -67" fill="none" {...dick} strokeWidth="2.6" />
      </g>
    </>
  );
});

const Stube = memo(function Stube({ hoch }: { hoch: boolean }): ReactNode {
  const { fuss, lang } = hoch ? HOCH : QUER;
  return (
    <>
      <Wand farbe="#c79a66" linie="#c79a66" />
      {Array.from({ length: 38 }, (_, i) => <path key={i} d={`M-900 ${-700 + i * 46}H1620M${-900 + ((i * 7) % 5) * 90} ${-700 + i * 46}v46M${-440 + ((i * 7) % 5) * 90} ${-700 + i * 46}v46M${20 + ((i * 7) % 5) * 90} ${-700 + i * 46}v46M${480 + ((i * 7) % 5) * 90} ${-700 + i * 46}v46`} fill="none" stroke="#ad8252" strokeWidth="3" />)}
      {/* Der Teppich ist der Fächer, in dem der Napf stehen kann. */}
      <g transform={`translate(${fuss.x} ${fuss.y}) rotate(${hoch ? 0 : 90})`}>
        {[1.24, 1.12].map((k, i) => { const a = vor(-0.6, lang * k), b = vor(0.6, lang * k), c = vor(0.6, lang * (i ? 0.62 : 0.5)), d = vor(-0.6, lang * (i ? 0.62 : 0.5)); return <path key={k} d={`M${a.x} ${a.y}A${lang * k} ${lang * k} 0 0 1 ${b.x} ${b.y}L${c.x} ${c.y}Q0 ${c.y - 40} ${d.x} ${d.y}Z`} fill={i ? '#86ad8f' : '#5f8a78'} {...STRICH} strokeWidth={i ? 2.4 : 4} strokeDasharray={i ? '12 9' : undefined} />; })}
      </g>
    </>
  );
});

interface Flug { nr: number; ab: number; winkel: number; weit: number; napf: number; trifft: boolean }

export function Katze({ gesperrt, fertig, hoch, vormachen, stand, ziehe }: Offenteil<KatzeAufgabe>): ReactNode {
  const bahn = hoch ? HOCH : QUER, { fuss, lang, sitzt, ruht } = bahn;
  const gummi = useRef<SVGPathElement>(null), gummiRand = useRef<SVGPathElement>(null), fisch = useRef<SVGGElement>(null), linie = useRef<SVGGElement>(null), fliegt = useRef<SVGGElement>(null), hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null);
  const zug = useRef<{ von: Ort; p: Ort } | null>(null), taste = useRef<number | null>(null), tasche = useRef<Ort>({ x: 0, y: 0 }), handOrt = useRef<Ort>(ruht), letztes = useRef(jetzt());
  const flugJetzt = useRef<Flug | null>(null);
  const [flug, setzeFlug] = useState<Flug | null>(null);
  const a = stand()?.aufgabe ?? null;
  /** Solange das Fischchen fliegt, steht der Napf noch, wo er stand. */
  const nr = !a ? 0 : flug ? flug.napf : Math.min(a.treffer, a.naepfe.length - 1), napf = a?.naepfe[nr], frisst = fertig && !flug;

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
    if (taste.current !== null) { const p = gehalten(unten.current); taste.current = Math.max(-0.6, Math.min(0.6, taste.current + (hoch ? p.x || p.y : p.y || p.x) * DREHT * dt)); }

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
    const d = `M-38 -34L${(p.x - 15).toFixed(1)} ${(p.y + TASCHE + 5).toFixed(1)}Q${p.x.toFixed(1)} ${(p.y + TASCHE + 27).toFixed(1)} ${(p.x + 15).toFixed(1)} ${(p.y + TASCHE + 5).toFixed(1)}L38 -34`;
    gummi.current?.setAttribute('d', d); gummiRand.current?.setAttribute('d', d);
    const dreh = (w: number): string => ` rotate(${((w * 180) / Math.PI).toFixed(1)})`;
    setze(fisch.current, { x: p.x, y: p.y + TASCHE }, dreh(spannt?.winkel ?? 0));
    if (fisch.current) fisch.current.style.opacity = f || fertig ? '0' : '1';
    setze(linie.current, { x: 0, y: TASCHE }, dreh(spannt?.winkel ?? 0));
    if (linie.current) linie.current.style.opacity = spannt ? '1' : '0';

    if (f) {
      const v = Math.min(1, (t - f.ab) / Z.flug), o = vor(f.winkel, f.weit * v), hebt = Math.sin(Math.PI * v);
      setze(fliegt.current, o, `${dreh(f.winkel)} scale(${(1 + 0.45 * hebt).toFixed(3)})`);
      // Daneben bleibt es liegen, solange alles steht; der Napf rückt erst weiter, wenn es drin ist.
      if (t - f.ab > (f.trifft ? Z.flug + 0.04 : 0.8)) { flugJetzt.current = null; setzeFlug(null); }
    }
    const h = handOrt.current;
    handOrt.current = { x: h.x + (zeigt.x - h.x) * 0.35, y: h.y + (zeigt.y - h.y) * 0.35 };
    setze(hand.current, handOrt.current); setze(ring.current, handOrt.current);
    if (ring.current) ring.current.style.opacity = druck ? '1' : '0';
  });

  const n = napf ? hinaus(vor(napf.winkel, napf.weite * lang)) : null, rn = napf ? NAPF * Z.trifft * napf.weite * lang : 0;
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
      <Stube hoch={hoch} />
      {napf && n && (
        <g key={nr} transform={`translate(${n.x} ${n.y})`}>
          <g className="skm-taucht-auf">
            <g transform={`translate(${sitzt.x} ${sitzt.y - (hoch ? rn * 0.6 : 0)}) scale(${bahn.katze})`}><Mieze satt={frisst || (flug?.trifft ?? false)} boese={gesperrt} /></g>
            <circle r={rn + 5} cy="4" fill={FARBE.tinte} opacity="0.25" /><circle r={rn} fill={FARBE.terrakotta} {...STRICH} strokeWidth="4" /><circle r={rn * 0.72} fill="#7d3529" {...STRICH} />
            {/* Was schon drin ist, und eine Zielscheibe, solange nichts drin ist. */}
            {frisst ? <g transform="rotate(70) scale(0.8)"><Fisch /></g> : <><circle r={rn * 0.42} fill="none" stroke={FARBE.creme} strokeWidth="4" /><circle r={rn * 0.14} fill={FARBE.creme} /></>}
          </g>
        </g>
      )}
      <g transform={`translate(${fuss.x} ${fuss.y}) rotate(${hoch ? 0 : 90})`}>
        <g ref={linie} opacity="0">{Array.from({ length: 6 }, (_, i) => <circle key={i} cy={-52 - i * ((lang * 0.5 - 52) / 5)} r={8.5 - i * 0.7} fill={FARBE.creme} {...STRICH} strokeWidth="2.6" />)}</g>
        <path d="M0 78V20M0 22C-34 14 -40 -8 -38 -34M0 22C34 14 40 -8 38 -34" fill="none" stroke={FARBE.tinte} strokeWidth="27" strokeLinecap="round" />
        <path d="M0 78V20M0 22C-34 14 -40 -8 -38 -34M0 22C34 14 40 -8 38 -34" fill="none" stroke="#8d5a34" strokeWidth="19" strokeLinecap="round" />
        <path d="M-9 62H9M-9 50H9M-9 38H9" stroke={FARBE.creme} strokeWidth="6" />
        <path ref={gummiRand} fill="none" stroke={FARBE.tinte} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" /><path ref={gummi} fill="none" stroke={FARBE.pflaume} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M-49 -37H-27V-27H-49ZM27 -37H49V-27H27Z" fill={FARBE.senf} {...STRICH} />
        <g ref={fisch}><Fisch /></g>
        {flug && <g ref={fliegt} key={flug.nr}><Fisch /></g>}
        {/* Hier zieht man hin. */}
        {vormachen && <path className="skm-wink" transform="translate(0 116) rotate(90)" d="M-14 -9H6V-22L30 0L6 22V9H-14Z" fill={FARBE.creme} {...STRICH} />}
      </g>
      {!hoch && <g><Taste x={36} y={300} an={-90} /><Taste x={36} y={334} an={90} /><Taste x={100} y={334} an="leer" /></g>}
      <Druckring ref={ring} />
      <Hand ref={hand} griff="greift" dreh={-20} s={0.84} />
    </Buehne>
  );
}
