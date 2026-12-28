/**
 * Die Karte der Menschen: das ganze Haus von oben, immer mit Norden oben, damit man es sich merken kann. Darauf die eigene Figur, die
 * anderen, was noch zu holen ist, und der Weg dorthin. Antippen macht sie groß, dann stehen auch die Gänge unter dem Boden darauf.
 *
 * Vom Alien steht hier nichts, auch nicht, wenn man es gerade sieht: Wo es ist, muss man hören und sehen.
 */
import { memo, useEffect, useState, type ReactNode } from 'react';

import { DURCHGAENGE, HOCHPLATTEN, INNEN, KAESTEN, KLEINHAUS, MAUER, MAUERN, MOEBEL, WAENDE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { alleSchluessel } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { MenschId, Punkt, Rechteck, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { beimDruck } from '../../oberflaeche/druck';
import { FARBE, MENSCHFARBE } from '../../farben';
import type { Spielquelle, Ziel } from './lage';

export interface Kartenlage {
  /** `grad` im Uhrzeigersinn, 0 = nach oben. Fehlt, wer unter dem Boden steckt oder in der Hand hängt, nur ohne Weg. */
  ich: Punkt & { id: MenschId; grad: number };
  andere: (Punkt & { id: MenschId; glas: boolean })[];
  /** Nummern der Kästchen, die noch zu sind. */
  kaesten: number[];
  ausgaenge: { nr: number; offen: boolean }[];
  /** Alle Schlüssel sind da: Ab jetzt zählen die Ausgänge. */
  alle: boolean;
}
const zehntel = (n: number): number => Math.round(n * 10) / 10;

/** Was sich auf der Karte bewegt; null, sobald man draußen ist. */
export function kartenlage(sicht: Sicht, gier: number): Kartenlage | null {
  const f = sicht.menschen.find((m) => m.id === sicht.ich.mensch);
  if (!f) return null;
  return {
    ich: { id: f.id, x: zehntel(f.x), z: zehntel(f.z), grad: Math.round((180 - (gier * 180) / Math.PI) / 5) * 5 },
    andere: sicht.menschen.filter((m) => m.id !== f.id).map((m) => ({ id: m.id, x: zehntel(m.x), z: zehntel(m.z), glas: m.imGlas !== null })),
    kaesten: KAESTEN.filter((k) => sicht.kaesten[k.nr]?.zustand === 'zu').map((k) => k.nr),
    ausgaenge: DURCHGAENGE.filter((d) => d.hinaus && ['offen', 'verriegelt'].includes(sicht.durchgaenge[d.nr]?.zustand ?? '')).map((d) => ({ nr: d.nr, offen: sicht.durchgaenge[d.nr]!.zustand === 'offen' })),
    alle: alleSchluessel(sicht.schluessel),
  };
}

/** Zimmerböden wie im Haus, nur blasser: Wohnzimmer, Küche, Schlafzimmer, Werkstatt. */
const BODEN = [['#ecd3ad', 0, 1], ['#f0ece0', 1, 1], ['#b9d3d6', 0, 0], ['#e2dccb', 1, 0]] as const;
const Kasten = ({ r }: { r: Rechteck }): ReactNode => <rect x={r.x - r.b / 2} y={r.z - r.t / 2} width={r.b} height={r.t} />;
/** Nur was groß genug ist, um sich daran zurechtzufinden. */
const GROSSES = [...MOEBEL.filter((m) => m.b * m.t > 11), ...HOCHPLATTEN];

/** Ändert sich nur, wenn eine Wand des kleinen Hauses einstürzt. */
const Grundriss = memo(function Grundriss({ kaputt }: { kaputt: string }): ReactNode {
  return (
    <g>
      {BODEN.map(([farbe, x, z]) => <rect key={farbe} x={x ? MAUER.x : INNEN.x0} y={z ? MAUER.z : INNEN.z0} width={INNEN.x1 / 2} height={INNEN.z1 / 2} fill={farbe} />)}
      <rect x={KLEINHAUS.x0} y={KLEINHAUS.z0} width={KLEINHAUS.x1 - KLEINHAUS.x0} height={KLEINHAUS.z1 - KLEINHAUS.z0} fill="#f7e7a9" />
      <g fill={FARBE.tinte} fillOpacity="0.16">{GROSSES.map((m, i) => <Kasten key={i} r={m} />)}</g>
      <g fill={FARBE.tinte}>
        {MAUERN.map((m) => <Kasten key={m.id} r={m} />)}
        {WAENDE.map((w, i) => kaputt[i] !== '1' && <Kasten key={w.id} r={{ ...w, b: Math.max(w.b, 0.7), t: Math.max(w.t, 0.7) }} />)}
      </g>
      <rect x={INNEN.x0} y={INNEN.z0} width={INNEN.x1} height={INNEN.z1} fill="none" stroke={FARBE.tinte} strokeWidth="1.4" />
    </g>
  );
});

const Schluessel = ({ x, z, s }: Punkt & { s: number }): ReactNode => (
  <g transform={`translate(${x} ${z}) scale(${s})`} fill="none" strokeLinecap="round"><path d="M0 0.4V3.6M0 3h1.7" stroke={FARBE.tinte} strokeWidth="2.6" /><circle cy="-1.1" r="1.7" stroke={FARBE.tinte} strokeWidth="2.9" /><path d="M0 0.4V3.6M0 3h1.7" stroke={FARBE.senf} strokeWidth="1.2" /><circle cy="-1.1" r="1.7" stroke={FARBE.senf} strokeWidth="1.5" /></g>
);
const Tuer = ({ x, z, s, bereit, offen }: Punkt & { s: number; bereit: boolean; offen: boolean }): ReactNode => (
  <g transform={`translate(${x} ${z}) scale(${s})`} data-ausgang={offen ? 'offen' : bereit ? 'bereit' : 'zu'}>
    <rect x="-2.4" y="-2.4" width="4.8" height="4.8" rx="1" fill={bereit || offen ? '#6fae4e' : '#b58449'} stroke={FARBE.tinte} strokeWidth="0.9" />
    <path d={offen ? 'M-1.2 0H1.1M0.2 -1L1.2 0L0.2 1' : 'M-1 -0.1H1V1.2H-1ZM-0.6 -0.2V-0.7a0.6 0.6 0 0 1 1.2 0V-0.2'} fill={offen ? 'none' : FARBE.creme} stroke={FARBE.creme} strokeWidth={offen ? 0.8 : 0.35} />
  </g>
);

export function Kartenbild({ lage, weg, kaputt, gross }: { lage: Kartenlage; weg: readonly Punkt[]; kaputt: string; gross: boolean }): ReactNode {
  // Auf der großen Karte müssen die Zeichen nicht mehr so viel größer sein als das, was sie zeigen.
  const { ich } = lage, s = gross ? 0.72 : 1;
  return (
    <svg viewBox="-3 -3 74 53" aria-hidden="true" style={{ stroke: 'none' }}>
      <Grundriss kaputt={kaputt} />
      {gross && DURCHGAENGE.filter((d) => d.art === 'brett').map((d) => (
        <g key={d.nr} stroke="#4a3f4d" fill="#4a3f4d"><path d={`M${d.a.x} ${d.a.z}L${d.b.x} ${d.b.z}`} fill="none" strokeWidth="0.5" strokeDasharray="1 1.1" /><circle cx={d.a.x} cy={d.a.z} r="0.9" /><circle cx={d.b.x} cy={d.b.z} r="0.9" /></g>
      ))}
      {weg.length > 0 && <path d={`M${[ich, ...weg].map((p) => `${p.x} ${p.z}`).join('L')}`} fill="none" stroke={FARBE.pflaume} strokeWidth={gross ? 0.9 : 1.3} strokeDasharray={gross ? '1.6 1.3' : '2.2 1.8'} strokeLinejoin="round" />}
      {lage.ausgaenge.map(({ nr, offen }) => <Tuer key={nr} s={s} x={DURCHGAENGE[nr]!.a.x} z={DURCHGAENGE[nr]!.a.z} bereit={lage.alle} offen={offen} />)}
      {!lage.alle && lage.kaesten.map((nr) => <Schluessel key={nr} s={s} x={KAESTEN[nr]!.x} z={KAESTEN[nr]!.z} />)}
      {lage.andere.map((a) => (
        <g key={a.id} transform={`translate(${a.x} ${a.z}) scale(${s})`} data-glas={a.glas || undefined}>
          {a.glas && <circle r="3.6" fill="#cfe5ea" stroke={FARBE.tinte} strokeWidth="0.8" />}
          <circle r="1.9" fill={MENSCHFARBE[a.id]} stroke={FARBE.tinte} strokeWidth="0.9" />
        </g>
      ))}
      <path data-ich transform={`translate(${ich.x} ${ich.z}) rotate(${ich.grad}) scale(${s})`} d="M0 -4.4L3.4 3.2L0 1.5L-3.4 3.2Z" fill={MENSCHFARBE[ich.id]} stroke={FARBE.creme} strokeWidth="2.6" strokeLinejoin="round" paintOrder="stroke" />
      <path transform={`translate(${ich.x} ${ich.z}) rotate(${ich.grad}) scale(${s})`} d="M0 -4.4L3.4 3.2L0 1.5L-3.4 3.2Z" fill="none" stroke={FARBE.tinte} strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

/** Zehnmal in der Sekunde: Auf dieser Größe ist ein Schritt kaum einen Punkt weit. */
const TAKT_MS = 100;

export function Minikarte({ quelle, ziel, gross, onGross }: { quelle: Spielquelle; ziel: Ziel | null; gross: boolean; onGross: () => void }): ReactNode {
  const [bild, setBild] = useState<{ lage: Kartenlage; kaputt: string } | null>(null);
  useEffect(() => {
    let zuletzt = '';
    const lies = (): void => {
      const s = quelle.sicht(), lage = s && kartenlage(s, quelle.blick().gier);
      if (!s || !lage) return;
      const neu = { lage, kaputt: s.waende.map((w) => (w ? 1 : 0)).join('') }, text = JSON.stringify(neu);
      if (text !== zuletzt) { zuletzt = text; setBild(neu); }
    };
    lies();
    const uhr = setInterval(lies, TAKT_MS);
    return () => clearInterval(uhr);
  }, [quelle]);
  if (!bild) return null;
  return (
    <button type="button" className="skj-karte" data-gross={gross || undefined} aria-expanded={gross} aria-label={t('schuhkarton.jagd.karte')} {...beimDruck(onGross)}>
      <Kartenbild {...bild} weg={ziel?.weg ?? []} gross={gross} /><kbd>M</kbd>
    </button>
  );
}
