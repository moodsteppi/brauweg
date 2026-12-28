/** Das Rohr ist geplatzt: sechs Stücke antippen, bis das Wasser vom Hahn ins Becken läuft. Es füllt sofort, was verbunden ist; wo es spritzt, geht es weiter. */
import { memo, useRef, useState, type ReactNode } from 'react';

import type { Himmel, RohrAufgabe, Rohrstueck } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import { Band, Buehne, Druckring, Hand, Pappe, Pfeiltasten, STRICH, Taste, Wand, entlang, pfeil, setze, useBilder, useTasten, type Offenteil, type Ort } from './Buehne';

/** Linke obere Ecke des Kastens, Seite eines Felds, und wo das Fallrohr und das Becken sind. */
interface Kastenmass { x: number; y: number; je: number; fall: number; becken: { x0: number; x1: number; y: number }; ruht: Ort }
const QUER: Kastenmass = { x: 216, y: 60, je: 96, fall: 578, becken: { x0: 528, x1: 704, y: 322 }, ruht: { x: 636, y: 392 } };
const HOCH: Kastenmass = { x: 196, y: -60, je: 102, fall: 532, becken: { x0: 336, x1: 552, y: 322 }, ruht: { x: 470, y: 452 } };
const WASSER = '#3f9ad0', WASSER_HELL = '#a5dcf2', METALL = '#c9d2d3', LEER = '#6c7f88';
/** Rohrdicke mit Rand, Metall, Rinne. */
const DICK = { rand: 50, metall: 43, rinne: 21 } as const;

const kante = (d: Himmel, h: number): Ort => [{ x: 0, y: -h }, { x: h, y: 0 }, { x: 0, y: h }, { x: -h, y: 0 }][d]!;
const weg = (t: Rohrstueck, h: number): string => { const a = kante(t.ein, h), b = kante(t.aus, h); return `M${a.x} ${a.y}Q0 0 ${b.x} ${b.y}`; };

/** Ein Stück Rohr: Metall mit einer Rinne in der Mitte. In ihr steht Wasser oder nichts. */
function Leitung({ d, voll }: { d: string; voll: boolean }): ReactNode {
  return (
    <>
      <path d={d} fill="none" stroke={FARBE.tinte} strokeWidth={DICK.rand} />
      <path d={d} fill="none" stroke={METALL} strokeWidth={DICK.metall} />
      <path d={d} fill="none" stroke={FARBE.tinte} strokeWidth={DICK.rinne + 5} />
      <path d={d} fill="none" stroke={LEER} strokeWidth={DICK.rinne} />
      {voll && <path className="skm-fuellt" d={d} pathLength="1" fill="none" stroke={WASSER} strokeWidth={DICK.rinne} strokeDasharray="1.02 1.02" />}
      {voll && <path className="skm-fliesst" d={d} fill="none" stroke={WASSER_HELL} strokeWidth="5" strokeLinecap="round" strokeDasharray="10 22" />}
    </>
  );
}
const Muffe = ({ d, h }: { d: Himmel; h: number }): ReactNode => <rect x="-31" y={-h + 1} width="62" height="15" rx="4" transform={`rotate(${d * 90})`} fill={FARBE.senf} {...STRICH} />;

const Bad = memo(function Bad({ hoch, von, nach, laeuft }: { hoch: boolean; von: number; nach: number; laeuft: boolean }): ReactNode {
  const { x, y, je, fall, becken: b } = hoch ? HOCH : QUER, ende = x + 3 * je, seite = 3 * je;
  const zulauf = `M-900 ${von}H${x}`, ablauf = `M${ende} ${nach}H${fall - 26}Q${fall} ${nach} ${fall} ${nach + 24}V${Math.max(nach + 26, b.y - (hoch ? 46 : 20))}`, unten = Math.max(nach + 26, b.y - (hoch ? 46 : 20));
  const m = (b.x0 + b.x1) / 2, schale = (ab: number): string => `M${b.x0 + 14} ${b.y + ab}H${b.x1 - 14}C${b.x1 - 20} ${b.y + 74} ${b.x1 - 46} ${b.y + 92} ${b.x1 - 74} ${b.y + 92}H${b.x0 + 74}C${b.x0 + 46} ${b.y + 92} ${b.x0 + 20} ${b.y + 74} ${b.x0 + 14} ${b.y + ab}Z`;
  return (
    <>
      <Wand farbe="#a9d0c4" linie="#95bfb2" />
      <path d={Array.from({ length: 30 }, (_, i) => `M-900 ${-700 + i * 60}H1620`).join('')} stroke="#95bfb2" strokeWidth="2" opacity="0.5" />
      <Pappe d={`M${x - 14} ${y - 14}H${ende + 14}V${y + seite + 14}H${x - 14}Z`} farbe="#8d7a63" schatten={7} rand={4} />
      <Band x={x - 8} y={y - 8} dreh={-42} /><Band x={x - 8} y={y + seite + 8} dreh={42} />
      {/* Mauer, wo kein Rohr liegt. */}
      {Array.from({ length: 9 }, (_, i) => (
        <g key={i} transform={`translate(${x + (i % 3) * je} ${y + Math.floor(i / 3) * je})`}>
          <path d={`M3 3H${je - 3}V${je - 3}H3Z`} fill="#b98468" />
          <path d={`M3 ${je * 0.34}H${je - 3}M3 ${je * 0.67}H${je - 3}M${je * 0.5} 3V${je * 0.34}M${je * 0.24} ${je * 0.34}V${je * 0.67}M${je * 0.76} ${je * 0.34}V${je * 0.67}M${je * 0.5} ${je * 0.67}V${je - 3}`} stroke="#94614a" strokeWidth="3" />
        </g>
      ))}
      <Leitung d={zulauf} voll />
      {!hoch && (
        // Der Hahn: ein rotes Rad auf dem Rohr.
        <g transform={`translate(108 ${von})`}>
          <path d="M-7 -20V-50H7V-20Z" fill={METALL} {...STRICH} /><circle cy="-56" r="21" fill={FARBE.terrakotta} {...STRICH} /><path d="M-14 -56H14M0 -70V-42" {...STRICH} /><circle cy="-56" r="5" fill={FARBE.creme} {...STRICH} />
          <path d="M-31 -31H-17V31H-31ZM17 -31H31V31H17Z" fill={FARBE.senf} {...STRICH} />
        </g>
      )}
      {laeuft && <path className="skm-strahl" d={`M${fall} ${unten - 6}V${b.y + 40}`} stroke={WASSER} strokeWidth="24" strokeLinecap="round" />}
      <Leitung d={ablauf} voll={laeuft} />
      <path d={`M${fall - 31} ${unten - 12}H${fall + 31}V${unten + 3}H${fall - 31}Z`} fill={FARBE.senf} {...STRICH} />
      <path d={`M${m - 30} ${b.y + 80}H${m + 30}L${m + 44} 1060H${m - 44}Z`} fill="#c8d5d1" {...STRICH} strokeWidth="4" />
      <path d={schale(8)} fill="#dfe9e6" {...STRICH} strokeWidth="4" />
      {laeuft && <path className="skm-blende" d={schale(28)} fill={WASSER} opacity="0.85" />}
      <path d={`M${b.x0} ${b.y - 6}H${b.x1}V${b.y + 12}H${b.x0}Z`} fill={FARBE.creme} {...STRICH} strokeWidth="4" />
    </>
  );
});

export function Rohr({ gesperrt, fertig, hoch, vormachen, stand, ziehe }: Offenteil<RohrAufgabe>): ReactNode {
  const mass = hoch ? HOCH : QUER, { x, y, je, ruht } = mass, h = je / 2;
  const hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null), handOrt = useRef<Ort>(ruht);
  /** Jede Drehung läuft vorwärts weiter, auch über die volle Runde. */
  const grad = useRef<{ dreh: number; grad: number }[]>([]);
  /** Welches Stück die Tasten meinen; ohne Tasten keines. */
  const [gewaehlt, waehle] = useState<number | null>(null);
  const a = stand()?.aufgabe ?? null, dran = a && !fertig && a.voll < a.teile.length ? a.voll : -1;
  const mitte = (t: Rohrstueck): Ort => ({ x: x + je * (t.spalte + 0.5), y: y + je * (t.zeile + 0.5) });
  const zeile = (z: number): number => y + je * (z + 0.5);

  useBilder((t) => {
    const p = handOrt.current, v = t % 1.3, teil = a?.teile[dran], tippt = vormachen && teil !== undefined;
    const ziel = tippt ? entlang([[0, { x: mitte(teil).x + 26, y: mitte(teil).y + 30 }], [0.45, mitte(teil)], [0.7, mitte(teil)], [1.2, { x: mitte(teil).x + 26, y: mitte(teil).y + 30 }]], v) : vormachen ? ruht : { x: ruht.x + 60, y: ruht.y + 260 };
    handOrt.current = { x: p.x + (ziel.x - p.x) * 0.24, y: p.y + (ziel.y - p.y) * 0.24 };
    const druck = tippt && v > 0.45 && v < 0.75;
    setze(hand.current, handOrt.current, druck ? ' scale(0.94)' : ''); setze(ring.current, handOrt.current);
    if (ring.current) ring.current.style.opacity = druck ? '1' : '0';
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

  const erstes = a?.teile[0], letztes = a?.teile.at(-1);
  return (
    <Buehne finger={{ runter: tippt, jeder: true }}>
      <Bad hoch={hoch} von={zeile(erstes?.zeile ?? 0)} nach={zeile(letztes?.zeile ?? 2)} laeuft={fertig} />
      {a?.teile.map((t, i) => {
        const m = mitte(t), alt = grad.current[i], neu = alt ? alt.grad + ((t.dreh - alt.dreh + 4) % 4) * 90 : t.dreh * 90, voll = i < a.voll;
        grad.current[i] = { dreh: t.dreh, grad: neu };
        return (
          <g key={i} transform={`translate(${m.x} ${m.y})`} data-voll={voll || undefined} className="skm-rohr">
            <path d={`M${-h + 4} ${-h + 4}H${h - 4}V${h - 4}H${-h + 4}Z`} fill={voll ? '#bfe3ee' : i === dran ? '#fff3c9' : '#e9dcbf'} {...STRICH} strokeWidth={i === dran ? 5 : 3} />
            <g className="skm-dreht" style={{ transform: `rotate(${neu}deg)` }}><Leitung d={weg(t, h)} voll={voll} /><Muffe d={t.ein} h={h} /><Muffe d={t.aus} h={h} /></g>
          </g>
        );
      })}
      {dran >= 0 && a && (() => {
        const t = a.teile[dran]!, m = mitte(t);
        return (
          <g transform={`translate(${m.x} ${m.y})`}>
            {/* Dreh mich: zwei Pfeile im Kreis um das Stück, an dem es weitergeht. */}
            <g className="skm-kreisel"><path d={`M${-h * 0.36} ${-h * 0.76}A${h * 0.84} ${h * 0.84} 0 0 1 ${h * 0.76} ${-h * 0.36}M${h * 0.36} ${h * 0.76}A${h * 0.84} ${h * 0.84} 0 0 1 ${-h * 0.76} ${h * 0.36}`} fill="none" stroke={FARBE.tinte} strokeWidth="13" strokeLinecap="round" /><path d={`M${-h * 0.36} ${-h * 0.76}A${h * 0.84} ${h * 0.84} 0 0 1 ${h * 0.76} ${-h * 0.36}M${h * 0.36} ${h * 0.76}A${h * 0.84} ${h * 0.84} 0 0 1 ${-h * 0.76} ${h * 0.36}`} fill="none" stroke={FARBE.creme} strokeWidth="7" strokeLinecap="round" />
              {[0, 180].map((w) => <path key={w} transform={`rotate(${w}) translate(${h * 0.8} ${-h * 0.24}) rotate(72)`} d="M-9 -10L9 0L-9 10Z" fill={FARBE.creme} {...STRICH} />)}
            </g>
            <g transform={`rotate(${t.ein * 90}) translate(0 ${-h})`}>
              <g className="skm-tropft">{[-78, -52, -26, 0, 26, 52, 78].map((w, i) => <g key={w} transform={`rotate(${w})`}><path style={{ animationDelay: `${(i * 0.37) % 0.5 - 0.5}s` }} d="M0 8Q12 23 7 29Q0 35 -7 29Q-12 23 0 8Z" fill={WASSER} {...STRICH} strokeWidth="2.6" /></g>)}</g>
            </g>
          </g>
        );
      })()}
      {a && gewaehlt !== null && !fertig && <path transform={`translate(${mitte(a.teile[gewaehlt]!).x} ${mitte(a.teile[gewaehlt]!).y})`} d={`M${-h} ${-h}H${h}V${h}H${-h}Z`} fill="none" stroke={FARBE.terrakotta} strokeWidth="8" strokeLinejoin="round" />}
      {!hoch && <><Pfeiltasten x={20} y={318} /><Taste x={152} y={318} an="leer" /></>}
      <Druckring ref={ring} />
      <Hand ref={hand} griff="zeigt" dreh={-24} s={0.84} className={gesperrt ? 'skm-aua' : undefined} />
    </Buehne>
  );
}
