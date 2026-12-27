/** Die beiden Bühnen der Übung als Zeichnung. Hundert Einheiten sind ein Meter; wer tiefer im Bild steht, steht etwas höher. */
import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';

import { t } from '../../../i18n';
import { FARBE } from '../../farben';
import { AlienArm, MenschG, type Haltung } from '../../oberflaeche/rahmen/Figuren';
import { Busch, Fluchtschild, Fortschritt, Garten, Glas, HAUSFARBE, Kaestchen, Klappe, TINTE, Tisch, Wand, Wellen, Zeiger } from './Kulisse';
import { ALIENBREITE, BUSCH, HAUSWAND, KASTENPLATZ, STERN, TISCH, TISCHGLAS, TISCHPLATZ, type AlienUebung, type MenschUebung, type Punkt } from './uebungslauf';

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
  return u.gang || u.knacktGerade ? 'zieht' : 'steht';
}
/** Wohin der Pfeil zeigt. */
function ziel(u: MenschUebung): { x: number; y: number } | null {
  if (u.gang || u.knacktGerade) return null;
  switch (u.aufgabe) {
    case 'verstecken': return u.unterDemTisch ? null : { x: px(TISCHPLATZ.x), y: py(0.45, TISCHPLATZ.z) };
    case 'kasten': return { x: px(KASTENPLATZ.x), y: py(0.85, KASTENPLATZ.z) };
    case 'klappe': return { x: px(HAUSWAND - 0.5), y: py(1.6, 2) };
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
  const z = ziel(u), hinten = py(0, 0), aussen = px(HAUSWAND), mitte = py(0, 2), tisch = px(TISCHPLATZ.x);
  const { klappe } = u.schloesser, figurHinten = f.z < KASTENPLATZ.z;
  return (
    <svg ref={flaeche} className="sk-figur" viewBox={`${kx} ${ky} ${bild.b} ${bild.h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect x={-2000} y={-2400} width={2000 + aussen} height={2400} fill={HAUSFARBE.tapete} /><Streifen von={-400} bis={aussen} farbe={HAUSFARBE.streifen} />
      <Garten x={aussen} y={0} b={1600} h={2400} />
      <rect x={-2000} y={hinten} width={2000 + aussen} height={-hinten} fill={HAUSFARBE.dielen} {...TINTE} />
      <rect x={-2000} y={0} width={2000 + aussen} height={900} fill={HAUSFARBE.kante} {...TINTE} />

      {u.aufgabe === 'laufen' && <path className="skj-huepft" d="m0 -34 10 21 23 3-17 16 4 23-20-11-20 11 4-23-17-16 23-3Z" transform={`translate(${px(STERN.x)} ${py(0, STERN.z) - 36})`} fill={FARBE.senf} {...TINTE} strokeWidth="4" />}
      {/* Der Tisch steht hinten und vorn um die Figur herum: erst sein Schatten, dann sie, zuletzt die Platte. */}
      <rect x={tisch - px(TISCHPLATZ.b) / 2 + 10} y={py(TISCHPLATZ.h, TISCHPLATZ.z)} width={px(TISCHPLATZ.b) - 20} height={px(TISCHPLATZ.h)} fill={FARBE.tinte} fillOpacity="0.32" />
      <Wand x={aussen} y={mitte + 20} h={2400} /><Fluchtschild x={aussen - 74} y={py(2.4, 2)} />
      {!figurHinten && <Kaestchen x={px(KASTENPLATZ.x)} y={py(0, KASTENPLATZ.z) + 8} auf={u.n > 2} />}

      <g transform={`translate(${fx} ${fy - wippt})`}>
        <ellipse cx="0" cy={wippt} rx="30" ry="9" fill={FARBE.tinte} opacity={f.amBoden ? 0.25 : 0} />
        {u.ruf?.text === 'zuLaut' && <Wellen x={0} y={-4} className="skj-pulst" />}
        <g transform={u.gang ? 'scale(1 0.72)' : undefined}><MenschG id={0} s={0.95} haltung={haltung(u)} spiegel={Math.sin(f.winkel) < -0.2} miene={u.ruf?.text === 'zuLaut' ? 'erschrocken' : 'froh'} /></g>
      </g>
      {figurHinten && <Kaestchen x={px(KASTENPLATZ.x)} y={py(0, KASTENPLATZ.z) + 8} auf={u.n > 2} />}
      <Tisch x={tisch} y={py(0, TISCHPLATZ.z) + 26} b={px(TISCHPLATZ.b)} h={px(TISCHPLATZ.h) + 26} schatten={false} />
      <Klappe x={aussen} y={mitte + 20} auf={u.gang || f.x > HAUSWAND ? 1 : (klappe.auf + klappe.fortschritt) / 4} />
      {/* Sie hängt über dem Tisch, solange man sich verstecken soll, und weiter rechts, solange man schleicht. */}
      {u.handWeg < 1 && <AlienArm x={px(u.aufgabe === 'verstecken' ? TISCHPLATZ.x + 0.3 : 14)} y={py(u.aufgabe === 'verstecken' ? 2 : 2.6, 1) - u.handWeg * 900} s={1.15} laenge={2000} className="skj-lauert" />}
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
  const o = u.opfer, wackelt = u.bebt > 0 ? Math.sin(u.bebt * 70) * 8 : 0, hx = u.hand.x * 100, hy = ay(u.hand.y);
  const { tisch, heraus, ertappt } = u, bx = BUSCH.x * 100, tx = TISCH.x * 100, weht = ertappt === null ? 0 : Math.min(1, ertappt * 2);
  const opfer = <MenschG id={0} x={o.x * 100} y={ay(o.y)} s={0.95} haltung={o.lage === 'laeuft' || o.lage === 'glas' ? 'steht' : 'jubelt'} miene={o.lage === 'glas' ? 'ruhig' : 'erschrocken'} spiegel={o.sinn < 0} />;
  /** Wer sein Versteck verliert, erschrickt kurz und rennt dann nach rechts aus dem Bild. */
  const rennt = (id: 1 | 2, von: number, teil: number): ReactNode => {
    const weg = Math.max(0, teil - 0.25) / 0.75;
    return <MenschG id={id} x={von + weg * weg * (ALIEN_B + 100 - von)} y={BODEN - Math.abs(Math.sin(weg * 22)) * 14} s={0.95} haltung={weg > 0 ? 'zieht' : 'jubelt'} miene="erschrocken" />;
  };
  const zeiger = u.anlauf > 0 || u.ausgang ? null : u.aufgabe === 'greifen' ? { x: o.x * 100, y: ay(1.35) } : u.aufgabe === 'glas' ? { x: TISCHGLAS.x * 100, y: ay(TISCHGLAS.hoehe) - 14 }
    : u.aufgabe === 'heben' ? { x: tx, y: ay(TISCH.h) - 26 } : u.aufgabe === 'abstellen' ? { x: tisch.x * 100, y: BODEN - 6 } : u.aufgabe === 'busch' ? { x: bx, y: ay(1.45) } : null;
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
          {ertappt !== null && ertappt < 1 && rennt(1, bx, ertappt)}
          {weht < 1 && (
            <g transform={`translate(${weht * -520} ${-Math.sin(weht * Math.PI) * 260}) rotate(${weht * -300} ${bx} ${BODEN - 70})`}>
              <g className={u.aufgabe === 'busch' && ertappt === null ? 'skj-raschelt' : undefined}><Busch x={bx} y={BODEN} /></g>
            </g>
          )}
          {heraus !== null && heraus < 1 && rennt(2, tx, heraus)}
          <Tisch x={tisch.x * 100} y={ay(tisch.y)} b={TISCH.b * 100} h={TISCH.h * 100} schatten={tisch.lage !== 'gehoben'}>
            {heraus === null && <g className="skj-zwinkert" fill={FARBE.creme}><circle cx="-14" cy="-60" r="11" /><circle cx="18" cy="-60" r="11" /><g fill={FARBE.tinte}><circle cx="-12" cy="-59" r="5" /><circle cx="20" cy="-59" r="5" /></g></g>}
          </Tisch>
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
