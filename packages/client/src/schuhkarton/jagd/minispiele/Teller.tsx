/** Vier Teller drehen sich auf Stäben. Wer wackelt, braucht einen Stoß; wer ruhig läuft, fällt vom Anfassen. Durchhalten, bis die Leiste unten voll ist. */
import { memo, useRef, useState, type ReactNode } from 'react';

import { spielzeit, wackelt } from '@brauweg/schuhkarton-kern/jagd/spiele/teller';
import type { TellerAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WEG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { Buehne, Druckring, Hand, Pappe, STRICH, Taste, Wand, Zeigertasten, entlang, jetzt, setze, useBilder, useTasten, type Offenteil, type Ort } from './Buehne';

/** Mitte jedes Tellers, sein Boden, und das Tippfeld um ihn herum (halbe Breite, nach oben, nach unten). */
interface Reihe { teller: readonly (Ort & { boden: number })[]; feld: { b: number; oben: number; unten: number }; leiste: { x0: number; x1: number; y: number }; s: number; ruht: Ort }
const QUER: Reihe = { teller: [96, 272, 448, 624].map((x) => ({ x, y: 146, boden: 306 })), feld: { b: 88, oben: 160, unten: 176 }, leiste: { x0: 60, x1: 660, y: 338 }, s: 1, ruht: { x: 360, y: 420 } };
// Hochkant stehen zwei auf dem Regal und zwei auf dem Boden, sonst wären sie halb so breit wie ein Daumen.
const HOCH: Reihe = { teller: [{ x: 256, y: 10, boden: 146 }, { x: 464, y: 10, boden: 146 }, { x: 256, y: 252, boden: 392 }, { x: 464, y: 252, boden: 392 }], feld: { b: 104, oben: 100, unten: 142 }, leiste: { x0: 186, x1: 534, y: 424 }, s: 1.08, ruht: { x: 380, y: 480 } };
const GLASUR = ['#4f86a8', FARBE.blattgruen, FARBE.pflaume, '#e8bb4a'] as const;
/** So lange fällt einer, bis er unten zerspringt. */
const FAELLT = 0.32;

const Buehnenbild = memo(function Buehnenbild({ hoch }: { hoch: boolean }): ReactNode {
  const boden = hoch ? 392 : 306;
  return (
    <>
      <Wand farbe="#e9cf9c" linie="#d8bb82" />
      {/* Sonnenstrahlen wie im Zirkus: Hier wird etwas vorgeführt. */}
      <g transform={`translate(360 ${hoch ? 160 : 190})`} opacity="0.75">{Array.from({ length: 12 }, (_, i) => <path key={i} transform={`rotate(${i * 30})`} d="M0 0L-150 -1150H150Z" fill="#f2dfb8" />)}</g>
      <Pappe d={`M-900 ${boden}H1620V1060H-900Z`} farbe="#a9593f" rand={4} />
      <path d={`M-900 ${boden + 12}H1620`} stroke="#8b4530" strokeWidth="4" />
      {hoch && <><Pappe d="M176 146H544V166H176Z" farbe="#a9593f" rand={4} /><path d="M206 168V192M514 168V192" {...STRICH} strokeWidth="9" /></>}
    </>
  );
});

/** Der Teller selbst wird in jedem Bild gelegt; was sich auf ihm dreht, sind Punkte auf einer Ellipse. */
const Scheibe = memo(function Scheibe({ farbe }: { farbe: string }): ReactNode {
  return (
    <>
      <path d="M-26 8Q0 24 26 8Z" fill="#d9cbb0" {...STRICH} />
      <ellipse rx="74" ry="19" fill={FARBE.creme} {...STRICH} strokeWidth="4" /><ellipse rx="60" ry="14.5" fill={farbe} {...STRICH} strokeWidth="2.6" /><ellipse rx="32" ry="7.6" fill={FARBE.creme} {...STRICH} strokeWidth="2.6" />
      {[0, 1, 2].map((i) => <ellipse key={i} className="skm-tupfen" rx="8" ry="4" fill={FARBE.creme} />)}
      {/* Was dreht, zieht Streifen: Bei einem ruhigen sieht man sie laufen. */}
      <ellipse className="skm-streif" rx="67" ry="16.8" pathLength="100" fill="none" stroke={FARBE.blaugrau} strokeWidth="4" strokeDasharray="14 11" />
    </>
  );
});

const Scherben = (): ReactNode => <>{[[-52, 4, -20], [-20, -4, 14], [16, 2, -8], [50, -2, 30]].map(([x, y, w]) => <path key={x} transform={`translate(${x} ${y}) rotate(${w})`} d="M-16 6L-10 -12L4 -6L16 -10L12 8Z" fill={FARBE.creme} {...STRICH} />)}</>;

export function Teller({ gesperrt, fertig, hoch, vormachen, stand, ziehe, schau }: Offenteil<TellerAufgabe>): ReactNode {
  const { teller, feld, leiste, s: gr, ruht } = hoch ? HOCH : QUER;
  const teile = useRef<(SVGGElement | null)[]>([]), staebe = useRef<(SVGPathElement | null)[]>([]), rufe = useRef<(SVGGElement | null)[]>([]), hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null), voll = useRef<SVGPathElement>(null), fahne = useRef<SVGGElement>(null);
  const dreht = useRef<number[]>([0, 1, 2, 3]), handOrt = useRef<Ort>(ruht), letztes = useRef(jetzt()), stoss = useRef<{ nr: number; um: number } | null>(null);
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
      const w = fertig ? 0 : wackelt(a, i, zeit), g = teile.current[i];
      if (w > am) { am = w; dringend = i; }
      if (!steht) dreht.current[i]! += dt * (15 - 11 * w);
      // Beim Anfassen eines ruhigen kippt genau er, bis es weitergeht.
      const kippt = malheur?.nr === i && gesperrt && !malheur.sturz ? 1 : 0, neigt = kippt ? 22 * Math.sin(t * 34) : steht ? w * 14 : (4 + 24 * w) * Math.sin(um * (9 + 3 * w) + i) * (w > 0 ? 0.35 + 0.65 * w : 0);
      const huepft = stoss.current?.nr === i ? Math.max(0, 1 - (t - stoss.current.um) / 0.3) : 0, gefallen = malheur?.nr === i && malheur.sturz && t - malheur.um < WEG.sperre ? t - malheur.um : -1;
      const k = gefallen < 0 ? 0 : Math.min(1, gefallen / FAELLT);
      setze(g ?? null, { x: p.x + neigt * 0.45 + 34 * k, y: p.y - 16 * Math.sin(Math.PI * huepft) + (p.boden - p.y) * k * k }, ` rotate(${(neigt + 150 * k).toFixed(1)}) scale(${gr})`);
      if (g) {
        g.style.opacity = k >= 1 ? '0' : '1';
        g.querySelector('.skm-streif')?.setAttribute('stroke-dashoffset', (-dreht.current[i]! * 15.9).toFixed(1));
        g.querySelectorAll<SVGElement>('.skm-tupfen').forEach((e, j) => { const r = dreht.current[i]! + (j * 2 * Math.PI) / 3; e.setAttribute('cx', (46 * Math.cos(r)).toFixed(1)); e.setAttribute('cy', (11 * Math.sin(r)).toFixed(1)); });
      }
      staebe.current[i]?.setAttribute('d', `M${p.x} ${p.boden + 4}Q${p.x} ${(p.y + p.boden) / 2} ${(p.x + neigt * 0.45).toFixed(1)} ${p.y + 14}`);
      const ruf = rufe.current[i];
      setze(ruf ?? null, { x: p.x, y: p.y - 58 * gr }, ` scale(${(gr * (0.5 + 0.62 * w) * (steht ? 1 : 1 + 0.08 * Math.sin(t * 16))).toFixed(3)})`);
      if (ruf) ruf.style.opacity = w > 0 && gefallen < 0 ? '1' : '0';
    });
    const anteil = Math.min(1, um / a.ziel), x = leiste.x0 + (leiste.x1 - leiste.x0) * anteil;
    voll.current?.setAttribute('d', `M${leiste.x0} ${leiste.y}H${x.toFixed(1)}`);
    if (fahne.current) fahne.current.dataset.da = anteil >= 1 ? '1' : '';

    let ziel: Ort = vormachen ? ruht : { x: ruht.x + 60, y: ruht.y + 280 }, druck = false;
    if (vormachen) {
      const an = teller[dringend < 0 ? 1 : dringend]!, da = { x: an.x + 30, y: an.y + 8 }, v = t % 1.2;
      if (dringend >= 0) { ziel = entlang([[0, { x: da.x + 34, y: da.y + 44 }], [0.4, da], [0.65, da], [1.1, { x: da.x + 34, y: da.y + 44 }]], v); druck = v > 0.4 && v < 0.7; }
    }
    const h = handOrt.current;
    handOrt.current = { x: h.x + (ziel.x - h.x) * 0.24, y: h.y + (ziel.y - h.y) * 0.24 };
    setze(hand.current, handOrt.current, druck ? ' scale(0.94)' : ''); setze(ring.current, handOrt.current);
    if (ring.current) ring.current.style.opacity = druck ? '1' : '0';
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
      <Buehnenbild hoch={hoch} />
      {teller.map((p, i) => (
        <g key={i}>
          <path ref={(e) => { staebe.current[i] = e; }} fill="none" stroke={FARBE.tinte} strokeWidth="14" strokeLinecap="round" />
          <path d={`M${p.x - 26} ${p.boden + 12}L${p.x - 15} ${p.boden - 14}H${p.x + 15}L${p.x + 26} ${p.boden + 12}Z`} fill={FARBE.senf} {...STRICH} strokeWidth="4" />
        </g>
      ))}
      {teller.map((_, i) => <g key={i} ref={(e) => { teile.current[i] = e; }} className="skm-teller"><Scheibe farbe={GLASUR[i]!} /></g>)}
      {/* Zacken und Ausrufezeichen, je dringender desto größer. Wer sie nicht hat, will in Ruhe gelassen werden. */}
      {teller.map((_, i) => (
        <g key={i} ref={(e) => { rufe.current[i] = e; }} opacity="0">
          <path d="M0 -40L10 -26L26 -32L26 -14L42 -8L30 4L36 20L19 20L10 34L0 23L-10 34L-19 20L-36 20L-30 4L-42 -8L-26 -14L-26 -32L-10 -26Z" fill={FARBE.terrakotta} {...STRICH} strokeWidth="4" /><path d="M0 -20V0" fill="none" stroke={FARBE.creme} strokeWidth="9" strokeLinecap="round" /><circle cy="13" r="5" fill={FARBE.creme} />
        </g>
      ))}
      {malheur && gesperrt && (malheur.sturz
        ? <g key={malheur.um} transform={`translate(${teller[malheur.nr]!.x + 34} ${teller[malheur.nr]!.boden + 2})`}><g className="skm-splittert"><Scherben /></g></g>
        : <g key={malheur.um} transform={`translate(${teller[malheur.nr]!.x} ${teller[malheur.nr]!.y - 52})`}><path className="skm-nein" d="M-22 -22L22 22M22 -22L-22 22" stroke={FARBE.tinte} strokeWidth="19" strokeLinecap="round" /><path className="skm-nein" d="M-22 -22L22 22M22 -22L-22 22" stroke={FARBE.terrakotta} strokeWidth="11" strokeLinecap="round" /></g>)}
      {/* So lange noch. */}
      <path d={`M${leiste.x0} ${leiste.y}H${leiste.x1}`} stroke={FARBE.tinte} strokeWidth="24" strokeLinecap="round" /><path d={`M${leiste.x0} ${leiste.y}H${leiste.x1}`} stroke={FARBE.creme} strokeWidth="17" strokeLinecap="round" />
      <path ref={voll} stroke="#6fae4e" strokeWidth="17" strokeLinecap="round" />
      <g ref={fahne} transform={`translate(${leiste.x1} ${leiste.y})`} className="skm-stern"><path d="M0 -25L7.5 -9L25 -7.5L11.5 4.5L15.5 21.5L0 12.5L-15.5 21.5L-11.5 4.5L-25 -7.5L-7.5 -9Z" fill={FARBE.senf} {...STRICH} strokeWidth="4" /></g>
      {!hoch && teller.map((p, i) => <Taste key={i} x={p.x + 46} y={p.boden - 8} an={String(i + 1)} />)}
      <Druckring ref={ring} />
      <Hand ref={hand} griff="zeigt" dreh={-24} s={0.84} />
    </Buehne>
  );
}
