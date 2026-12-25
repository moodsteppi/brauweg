/** Die beiden Bühnen der Übung als Zeichnung. Hundert Einheiten sind ein Meter; wer tiefer im Bild steht, steht etwas höher. */
import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';

import { t } from '../../../i18n';
import { FARBE } from '../../farben';
import { AlienArm, MenschG, type Haltung } from '../../oberflaeche/rahmen/Figuren';
import { Bett, Fluchtschild, Fortschritt, Garten, Glas, HAUSFARBE, Klappe, Platte, TINTE, Wand, Wellen, Zeiger } from './Kulisse';
import { ALIENBREITE, BETT, HAUSWAND, KISTE, LOCHWAND, STERN, TISCHGLAS, type AlienUebung, type MenschUebung, type Punkt } from './uebungslauf';

// ---------------------------------------------------------------- Mensch

/** Wie stark die Tiefe das Bild anhebt, je Meter. */
const TIEFE = 32, VORN = 3.9;
const px = (x: number): number => x * 100;
const py = (y: number, z: number): number => -y * 100 - (VORN - z) * TIEFE;
/** So viel ist mindestens zu sehen, hoch und breit. Quer bestimmt die Höhe den Ausschnitt, hochkant die Breite. */
const HOCH = 600, BREIT = 560;

export interface Kamera { x: number; y: number }

function haltung(u: MenschUebung): Haltung {
  if (!u.gang && !u.figur.amBoden) return 'jubelt';
  return u.gang || u.drueckt ? 'zieht' : 'steht';
}
/** Wohin der Pfeil zeigt. */
function ziel(u: MenschUebung): { x: number; y: number } | null {
  if (u.gang || u.drueckt) return null;
  switch (u.aufgabe) {
    case 'springen': return { x: px(KISTE.x), y: py(KISTE.y, KISTE.z - KISTE.t / 2) - 10 };
    case 'loch': return { x: px(LOCHWAND - 0.5), y: py(1.6, 2) };
    case 'druecken': return { x: px(HAUSWAND - 0.5), y: py(1.6, 2) };
    default: return null;
  }
}

const Streifen = ({ von, bis, farbe }: { von: number; bis: number; farbe: string }): ReactNode => Array.from({ length: Math.ceil((bis - von) / 80) }, (_, i) => <rect key={i} x={von + i * 80} y={-2400} width="26" height={2400} fill={farbe} />);

export function MenschBuehne({ u, kamera }: { u: MenschUebung; kamera: RefObject<Kamera | null> & { current: Kamera | null } }): ReactNode {
  const flaeche = useRef<SVGSVGElement>(null), [bild, setBild] = useState({ b: HOCH * 2, h: HOCH });
  useLayoutEffect(() => {
    const miss = (): void => {
      const r = flaeche.current?.getBoundingClientRect();
      if (!r?.height || !r.width) return;
      const h = Math.max(HOCH, (BREIT * r.height) / r.width);
      setBild({ b: (h * r.width) / r.height, h });
    };
    miss();
    window.addEventListener('resize', miss);
    return () => window.removeEventListener('resize', miss);
  }, []);
  const f = u.figur, fx = px(f.x), fy = py(f.y, f.z);
  // Weich hinterher. Links von der Mitte, weil es immer nach rechts geht.
  const nx = fx - bild.b * 0.4, ny = fy - bild.h * 0.62, k = kamera.current;
  kamera.current = k ? { x: k.x + (nx - k.x) * 0.07, y: k.y + (ny - k.y) * 0.07 } : { x: nx, y: ny };
  const { x: kx, y: ky } = kamera.current;

  const wippt = f.amBoden && f.tempo > 0.5 ? Math.abs(Math.sin(u.zeit * (f.tempo > 2.4 ? 13 : 7))) * (f.tempo > 2.4 ? 9 : 4) : 0;
  const z = ziel(u), hinten = py(0, 0), wand = px(LOCHWAND), aussen = px(HAUSWAND), mitte = py(0, 2);
  return (
    <svg ref={flaeche} className="sk-figur" viewBox={`${kx} ${ky} ${bild.b} ${bild.h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect x={-2000} y={-2400} width={2000 + wand} height={2400} fill={HAUSFARBE.tapete} /><Streifen von={-400} bis={wand} farbe={HAUSFARBE.streifen} />
      <rect x={wand} y={-2400} width={aussen - wand} height={2400} fill={HAUSFARBE.tapete2} /><Streifen von={wand + 20} bis={aussen} farbe={HAUSFARBE.streifen2} />
      <Garten x={aussen} y={0} b={1600} h={2400} />
      <rect x={-2000} y={hinten} width={2000 + aussen} height={-hinten} fill={HAUSFARBE.dielen} {...TINTE} />
      <rect x={-2000} y={0} width={2000 + aussen} height={900} fill={HAUSFARBE.kante} {...TINTE} />

      {u.aufgabe === 'laufen' && <path className="skj-huepft" d="m0 -34 10 21 23 3-17 16 4 23-20-11-20 11 4-23-17-16 23-3Z" transform={`translate(${px(STERN.x)} ${py(0, STERN.z) - 36})`} fill={FARBE.senf} {...TINTE} strokeWidth="4" />}
      <g>
        <rect x={px(KISTE.x - KISTE.b / 2)} y={py(KISTE.y, KISTE.z - KISTE.t / 2)} width={px(KISTE.b)} height={KISTE.t * TIEFE} fill={FARBE.creme} {...TINTE} />
        <rect x={px(KISTE.x - KISTE.b / 2)} y={py(KISTE.y, KISTE.z + KISTE.t / 2)} width={px(KISTE.b)} height={90} fill={FARBE.terrakotta} {...TINTE} />
        <path d={`M${px(KISTE.x)} ${py(KISTE.y, KISTE.z + KISTE.t / 2)}v90`} {...TINTE} stroke={FARBE.senf} strokeWidth="16" strokeLinecap="butt" />
      </g>
      <Wand x={wand} y={mitte + 20} h={2400} />
      <Wand x={aussen} y={mitte + 20} h={2400} /><Fluchtschild x={aussen - 74} y={py(2.4, 2)} />

      <g transform={`translate(${fx} ${fy - wippt})`}>
        <ellipse cx="0" cy={wippt} rx="30" ry="9" fill={FARBE.tinte} opacity={f.amBoden ? 0.25 : 0} />
        {u.ruf?.text === 'zuLaut' && <Wellen x={0} y={-4} className="skj-pulst" />}
        <g transform={u.gang ? 'scale(1 0.72)' : undefined}><MenschG id={0} s={0.95} haltung={haltung(u)} spiegel={Math.sin(f.winkel) < -0.2} miene={u.ruf?.text === 'zuLaut' ? 'erschrocken' : 'froh'} /></g>
      </g>
      <Klappe x={aussen} y={mitte + 20} auf={u.klappe + (u.drueckt ? Math.sin(u.zeit * 40) * 0.012 : 0)} />
      {u.n >= 2 && u.handWeg < 1 && <AlienArm x={px(13.1)} y={py(2.5, 1) - u.handWeg * 900} s={1.15} laenge={2000} className="skj-lauert" />}
      {z && !u.ausgang && <Zeiger x={z.x} y={z.y} className="skj-huepft" />}
    </svg>
  );
}

// ---------------------------------------------------------------- Alien

const ALIEN_B = ALIENBREITE * 100, ALIEN_H = 560, BODEN = 470;
const ay = (y: number): number => BODEN - y * 100;

export function AlienBuehne({ u, onHand, onLos }: { u: AlienUebung; onHand: (ort: Punkt, greift?: boolean) => void; onLos: () => void }): ReactNode {
  /** Bildschirmpunkt → Meter. Dieselbe Rechnung wie preserveAspectRatio xMidYMid meet. */
  const ort = (e: PointerEvent<HTMLDivElement>): Punkt => {
    const r = e.currentTarget.getBoundingClientRect(), s = Math.min(r.width / ALIEN_B, r.height / ALIEN_H) || 1;
    return { x: (e.clientX - r.left - (r.width - ALIEN_B * s) / 2) / s / 100, y: (BODEN - (e.clientY - r.top - (r.height - ALIEN_H * s) / 2) / s) / 100 };
  };
  const o = u.opfer, wackelt = u.bebt > 0 ? Math.sin(u.bebt * 70) * 8 : 0, bettX = BETT.x * 100, hx = u.hand.x * 100, hy = ay(u.hand.y);
  const opfer = <MenschG id={0} x={o.x * 100} y={ay(o.y)} s={0.95} haltung={o.lage === 'laeuft' || o.lage === 'glas' ? 'steht' : 'jubelt'} miene={o.lage === 'glas' ? 'ruhig' : 'erschrocken'} spiegel={o.sinn < 0} />;
  const h = u.heraus, zeiger = u.aufgabe === 'greifen' && u.anlauf === 0 ? { x: o.x * 100, y: ay(1.35) } : u.aufgabe === 'glas' ? { x: TISCHGLAS.x * 100, y: ay(TISCHGLAS.hoehe) - 14 } : u.aufgabe === 'klopfen' ? { x: bettX, y: ay(1.7) } : null;
  return (
    <div className="skj-buehne" role="img" aria-label={t('schuhkarton.jagd.uebung.buehne')}
      onPointerDown={(e) => {
        if (e.button > 0) return;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
        onHand(ort(e), true);
      }}
      onPointerMove={(e) => onHand(ort(e))} onPointerUp={onLos} onPointerCancel={onLos} onLostPointerCapture={onLos}>
      <svg className="sk-figur" viewBox={`0 0 ${ALIEN_B} ${ALIEN_H}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g transform={`translate(${wackelt} ${Math.abs(wackelt) / 2})`}>
          <rect x={-2000} y={-2400} width={6000} height={3000} fill={HAUSFARBE.tapete} />
          {Array.from({ length: 60 }, (_, i) => <rect key={i} x={-1800 + i * 80} y={-2400} width="26" height={3000} fill={HAUSFARBE.streifen} />)}
          <rect x={-2000} y={BODEN - 44} width={6000} height={90} fill={HAUSFARBE.dielen} {...TINTE} /><rect x={-2000} y={BODEN + 46} width={6000} height={1600} fill={HAUSFARBE.kante} {...TINTE} />
          <Bett x={bettX} y={BODEN} b={BETT.b * 100}>
            {h === null && <g className="skj-zwinkert" fill={FARBE.creme}><circle cx="-14" cy="-50" r="11" /><circle cx="18" cy="-50" r="11" /><g fill={FARBE.tinte}><circle cx="-12" cy="-49" r="5" /><circle cx="20" cy="-49" r="5" /></g></g>}
          </Bett>
          {h !== null && <g transform={`translate(${bettX - 40 - h * 130} ${BODEN - Math.sin(h * Math.PI) * 90}) rotate(${-h * 24})`}><MenschG id={2} s={0.95} haltung="jubelt" miene="erschrocken" /></g>}
          {o.lage !== 'glas' && opfer}
          <Glas x={TISCHGLAS.x * 100} y={BODEN}>{o.lage === 'glas' && <g transform={`translate(${-TISCHGLAS.x * 100} ${-BODEN - 6})`}>{opfer}</g>}</Glas>
          {zeiger && <Zeiger x={zeiger.x} y={zeiger.y} className="skj-huepft" />}
        </g>
        <AlienArm x={hx} y={hy} s={1.15} laenge={2400} />
        {u.anlauf > 0 && <Fortschritt x={hx} y={hy} r={62} stand={u.anlauf} />}
      </svg>
    </div>
  );
}
