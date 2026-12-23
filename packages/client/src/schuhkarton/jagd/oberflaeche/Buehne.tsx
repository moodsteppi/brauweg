/** Die beiden Bühnen der Übung als Zeichnung. Hundert Einheiten sind ein Meter; wer tiefer im Bild steht, steht etwas höher. */
import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';

import { EBENE, RAND } from '@brauweg/schuhkarton-kern/jagd/arena';

import { t } from '../../../i18n';
import { FARBE } from '../../farben';
import { AlienArm, MenschG, type Haltung } from '../../oberflaeche/rahmen/Figuren';
import { TeilG } from './Bilder';
import { Dach, Fortschritt, Glas, Leiterbild, PAPPFARBE, Platte, TINTE, Zeiger } from './Kulisse';
import { BRETT, DACH, FUSS, KISTE, MITTELLEITER, STERN, TISCHGLAS, WANDLEITER, type AlienUebung, type MenschUebung, type Punkt } from './uebungslauf';

// ---------------------------------------------------------------- Mensch

/** Wie stark die Tiefe das Bild anhebt, je Meter. */
const TIEFE = 32, VORN = 3.9;
const px = (x: number): number => x * 100;
const py = (y: number, z: number): number => -y * 100 - (VORN - z) * TIEFE;
/** So viel Höhe zeigt die Bühne; die Breite folgt dem Bildschirm. */
const BILDHOEHE = 600;

export interface Kamera { x: number; y: number }

function haltung(u: MenschUebung): Haltung {
  const f = u.figur;
  if (f.haende) return 'traegt';
  if (f.klettertAn || !f.amBoden) return 'jubelt';
  return u.baustelle && u.baustelle.fortschritt > 0 ? 'zieht' : 'steht';
}
/** Wohin der Pfeil zeigt. */
function ziel(u: MenschUebung): { x: number; y: number } | null {
  switch (u.aufgabe) {
    case 'springen': return { x: px(KISTE.x), y: py(KISTE.y, KISTE.z - KISTE.t / 2) - 10 };
    case 'klettern': return { x: px(MITTELLEITER.x), y: py(EBENE.e1 + 1.5, MITTELLEITER.z) };
    case 'holen': return { x: px(BRETT.x), y: py(BRETT.y, BRETT.z) - 50 };
    case 'hinstellen': return u.geist?.passt ? null : { x: px(u.geistX), y: py(EBENE.e2, FUSS) - 10 };
    case 'hoch': return u.leiter === null || u.figur.klettertAn ? null : { x: px(u.leiter), y: py(EBENE.e2 + 1.6, FUSS) };
    default: return null;
  }
}

export function MenschBuehne({ u, kamera }: { u: MenschUebung; kamera: RefObject<Kamera | null> & { current: Kamera | null } }): ReactNode {
  const flaeche = useRef<SVGSVGElement>(null), [breite, setBreite] = useState(BILDHOEHE * 2);
  useLayoutEffect(() => {
    const miss = (): void => { const r = flaeche.current?.getBoundingClientRect(); if (r?.height) setBreite((BILDHOEHE * r.width) / r.height); };
    miss();
    window.addEventListener('resize', miss);
    return () => window.removeEventListener('resize', miss);
  }, []);
  const f = u.figur, fx = px(f.x), fy = py(f.y, f.z);
  // Weich hinterher. Links von der Mitte, weil rechts unten die Knöpfe liegen.
  const nx = fx - breite * 0.4, ny = fy - BILDHOEHE * 0.62, k = kamera.current;
  kamera.current = k ? { x: k.x + (nx - k.x) * 0.07, y: k.y + (ny - k.y) * 0.07 } : { x: nx, y: ny };
  const { x: kx, y: ky } = kamera.current;

  const wippt = f.amBoden && f.tempo > 0.5 ? Math.abs(Math.sin(u.zeit * 13)) * 9 : f.klettertAn && f.tempo > 0.5 ? Math.sin(u.zeit * 14) * 4 : 0;
  const ich = (
    <g transform={`translate(${fx} ${fy - wippt})`}>
      <ellipse cx="0" cy={wippt} rx="30" ry="9" fill={FARBE.tinte} opacity={f.amBoden ? 0.25 : 0} />
      <MenschG id={0} s={0.95} haltung={haltung(u)} spiegel={Math.sin(f.winkel) < -0.2} />
      {f.haende && <TeilG art="brett" x={0} y={-118} s={2.2} />}
    </g>
  );
  const darunter = f.y < EBENE.e2 - 0.6 && f.z < 2.1, z = ziel(u), b = u.baustelle, freundY = py(EBENE.e2, 1.1);
  const e2 = py(EBENE.e2, 2.2), sims = py(RAND.y, RAND.breite);
  return (
    <svg ref={flaeche} className="sk-figur" viewBox={`${kx} ${ky} ${breite} ${BILDHOEHE}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {/* Über dem Rand ist nichts mehr: Dort beginnt das Zimmer. */}
      <rect x={-2000} y={-2400} width={6000} height={3000} fill="#cfdcd8" />
      <rect x={-2000} y={sims} width={6000} height={1600} fill={PAPPFARBE.wand} />
      {Array.from({ length: 30 }, (_, i) => <rect key={i} x={-400 + i * 80} y={sims} width="26" height={1600} fill={PAPPFARBE.welle} />)}
      <Platte x={-2000} y={sims} b={6000} t={RAND.breite * TIEFE} />
      <rect x={-2000} y={py(EBENE.e1, 0)} width={6000} height={VORN * TIEFE} fill={PAPPFARBE.oben} {...TINTE} />
      <rect x={-2000} y={py(EBENE.e1, VORN)} width={6000} height={600} fill={PAPPFARBE.kante} {...TINTE} />

      {u.aufgabe === 'laufen' && <path className="skj-huepft" d="m0 -34 10 21 23 3-17 16 4 23-20-11-20 11 4-23-17-16 23-3Z" transform={`translate(${px(STERN.x)} ${py(EBENE.e1, STERN.z) - 36})`} fill={FARBE.senf} {...TINTE} strokeWidth="4" />}
      <g>
        <rect x={px(KISTE.x - KISTE.b / 2)} y={py(KISTE.y, KISTE.z - KISTE.t / 2)} width={px(KISTE.b)} height={KISTE.t * TIEFE} fill={FARBE.creme} {...TINTE} />
        <rect x={px(KISTE.x - KISTE.b / 2)} y={py(KISTE.y, KISTE.z + KISTE.t / 2)} width={px(KISTE.b)} height={90} fill={FARBE.terrakotta} {...TINTE} />
        <path d={`M${px(KISTE.x)} ${py(KISTE.y, KISTE.z + KISTE.t / 2)}v90`} {...TINTE} stroke={FARBE.senf} strokeWidth="16" strokeLinecap="butt" />
      </g>
      {darunter && ich}
      <rect x={px(10)} y={e2} width={px(4)} height={42} fill={FARBE.tinte} opacity="0.12" />
      <Platte x={px(10)} y={e2} b={px(4)} t={2.2 * TIEFE} dicke={18} />
      <Leiterbild x={px(MITTELLEITER.x)} y={py(EBENE.e1, MITTELLEITER.z)} h={262} b={74} />

      {u.leiter !== null && <Leiterbild x={px(u.leiter)} y={py(EBENE.e2, FUSS)} h={262} b={74} />}
      {b && <><Leiterbild x={px(b.x)} y={py(EBENE.e2, FUSS)} h={262} b={74} blass /><Leiterbild x={px(b.x)} y={py(EBENE.e2, FUSS)} h={262} b={74} stand={b.fortschritt} /></>}
      {u.geist && <g className={u.geist.passt ? 'skj-pulst' : undefined}><Leiterbild x={px(u.geistX)} y={py(EBENE.e2, FUSS)} h={262} b={74} blass /></g>}
      {b && (
        <g transform={`translate(${px(b.x) - 150} ${py(EBENE.e2, FUSS) - 20})`}>
          {b.brett > 0 && <TeilG art="brett" x={0} y={0} s={1.2} />}{b.brett > 1 && <TeilG art="brett" x={10} y={-16} s={1.2} />}{b.schnur > 0 && <TeilG art="schnur" x={62} y={2} s={0.9} />}
        </g>
      )}
      {u.brettLiegt && <TeilG art="brett" x={px(BRETT.x)} y={py(BRETT.y, BRETT.z) - 10} s={1.7} />}
      <MenschG id={1} x={px(u.freundX)} y={freundY} s={0.95} haltung={u.freundHatBrett ? 'traegt' : b ? 'zieht' : 'steht'} spiegel />
      {u.freundHatBrett && <TeilG art="brett" x={px(u.freundX)} y={freundY - 118} s={2.2} />}
      {!darunter && ich}
      {u.handWeg < 1 && <AlienArm x={px(9.2)} y={py(RAND.y - 0.9, 0.5) - u.handWeg * 700} s={1.25} laenge={420} className="skj-lauert" />}
      {z && !u.ausgang && <Zeiger x={z.x} y={z.y} className="skj-huepft" />}
    </svg>
  );
}

// ---------------------------------------------------------------- Alien

const BREIT = 1200, HOCH = 560, BODEN = 470;
const ay = (y: number): number => BODEN - y * 100;

export function AlienBuehne({ u, onHand, onLos }: { u: AlienUebung; onHand: (ort: Punkt, greift?: boolean) => void; onLos: () => void }): ReactNode {
  /** Bildschirmpunkt → Meter. Dieselbe Rechnung wie preserveAspectRatio xMidYMax meet. */
  const ort = (e: PointerEvent<HTMLDivElement>): Punkt => {
    const r = e.currentTarget.getBoundingClientRect(), s = Math.min(r.width / BREIT, r.height / HOCH) || 1;
    return { x: (e.clientX - r.left - (r.width - BREIT * s) / 2) / s / 100, y: (BODEN - (HOCH - (r.bottom - e.clientY) / s)) / 100 };
  };
  const o = u.opfer, wackelt = u.bebt > 0 ? Math.sin(u.bebt * 70) * 8 : 0, dachX = DACH.x * 100, leiterX = WANDLEITER.x * 100, hx = u.hand.x * 100, hy = ay(u.hand.y);
  const opfer = <MenschG id={0} x={o.x * 100} y={ay(o.y)} s={0.95} haltung={o.lage === 'laeuft' || o.lage === 'glas' ? 'steht' : 'jubelt'} miene={o.lage === 'glas' ? 'ruhig' : 'erschrocken'} spiegel={o.sinn < 0} />;
  const h = u.heraus, zeiger = u.aufgabe === 'greifen' && u.anlauf === 0 ? { x: o.x * 100, y: ay(1.35) } : u.aufgabe === 'glas' ? { x: TISCHGLAS.x * 100, y: ay(TISCHGLAS.hoehe) - 14 } : u.aufgabe === 'klopfen' ? { x: dachX, y: ay(1.9) } : u.aufgabe === 'abreissen' && u.riss === 0 ? { x: leiterX, y: ay(1.7) } : null;
  return (
    <div className="skj-buehne" role="img" aria-label={t('schuhkarton.jagd.uebung.buehne')}
      onPointerDown={(e) => {
        if (e.button > 0) return;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
        onHand(ort(e), true);
      }}
      onPointerMove={(e) => onHand(ort(e))} onPointerUp={onLos} onPointerCancel={onLos} onLostPointerCapture={onLos}>
      <svg className="sk-figur" viewBox={`0 0 ${BREIT} ${HOCH}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <g transform={`translate(${wackelt} ${Math.abs(wackelt) / 2})`}>
          <rect x={-2000} y={-2000} width={6000} height={3000} fill={PAPPFARBE.wand} />
          {Array.from({ length: 60 }, (_, i) => <rect key={i} x={-1800 + i * 80} y={-2000} width="26" height={3000} fill={PAPPFARBE.welle} />)}
          <rect x={-2000} y={BODEN - 44} width={6000} height={700} fill={PAPPFARBE.oben} {...TINTE} />
          <Platte x={leiterX - 60} y={ay(WANDLEITER.y1)} b={260} t={44} dicke={18} />
          <MenschG id={1} x={leiterX + 120} y={ay(WANDLEITER.y1) - 14} s={0.8} miene={u.riss > 0 ? 'erschrocken' : 'froh'} haltung={u.riss > 0 ? 'jubelt' : 'steht'} />
          {u.leiterDa && <g transform={`rotate(${-u.riss * 9 + (u.riss > 0 ? Math.sin(u.zeit * 40) * 1.5 : 0)} ${leiterX} ${BODEN})`}><Leiterbild x={leiterX} y={BODEN} h={262} b={74} /></g>}
          {!u.leiterDa && <g transform={`rotate(82 ${leiterX} ${BODEN})`}><Leiterbild x={leiterX - 20} y={BODEN + 40} h={150} b={74} /></g>}
          <Dach x={dachX} y={BODEN} b={DACH.b * 100} h={140}>
            {h === null && <g className="skj-zwinkert" fill={FARBE.creme}><circle cx="-14" cy="-70" r="11" /><circle cx="18" cy="-70" r="11" /><g fill={FARBE.tinte}><circle cx="-12" cy="-69" r="5" /><circle cx="20" cy="-69" r="5" /></g></g>}
          </Dach>
          {h !== null && <g transform={`translate(${dachX - 40 - h * 130} ${BODEN - Math.sin(h * Math.PI) * 90}) rotate(${-h * 24})`}><MenschG id={2} s={0.95} haltung="jubelt" miene="erschrocken" /></g>}
          {o.lage !== 'glas' && opfer}
          <Glas x={TISCHGLAS.x * 100} y={BODEN}>{o.lage === 'glas' && <g transform={`translate(${-TISCHGLAS.x * 100} ${-BODEN - 6})`}>{opfer}</g>}</Glas>
          {zeiger && <Zeiger x={zeiger.x} y={zeiger.y} className="skj-huepft" />}
        </g>
        <AlienArm x={hx} y={hy} s={1.15} laenge={900} />
        {(u.anlauf > 0 || (u.aufgabe === 'abreissen' && u.riss > 0)) && <Fortschritt x={hx} y={hy} r={62} stand={u.anlauf || u.riss} />}
      </svg>
    </div>
  );
}
