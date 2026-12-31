/**
 * Der gezeichnete Churro: eine gerippte Teigstange, an der Kopf und Leib eins sind, mit Knopfaugen auf zwei seitlichen Beulen, dünnen Ärmchen und kurzen
 * Beinen. Farben wie sein Modell im Spiel (modelle/mensch/figuren.ts).
 *
 * Maße wie in Figuren.tsx: Füße bei (0, 0). Die Augen liegen tiefer als bei seinem Vorbild aus Teig: Oben rechts steht im Warteraum das Fragezeichen des Loses.
 */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';
import { STRICH, type Haltung, type Miene } from './zeichnung';

const TEIG = '#f0cf8a', RIPPE = '#e0a552', RILLE = '#b06f2e', STREIFEN = '#f7e0a8', ARM = '#f7e29a', NASE = '#7a4a2a', FUSS = '#b5653a', WANGE = '#dd7f52';

/** Links x, y, rechts x, y. Er greift höher und weiter außen als die anderen, sonst lägen die Hände auf seinen Augen. */
const GRIFF: Record<Haltung, readonly [number, number, number, number]> = {
  steht: [-33, -58, 33, -58],
  jubelt: [-40, -120, 40, -120],
  zieht: [32, -66, 37, -56],
  traegt: [-36, -100, 36, -100],
};

/** Der Umriss samt Beulen; oben und unten zackig wie frisch aus der Tülle. */
const umriss = (unten: number): string =>
  `M-20 ${unten}V-99C-30 -100 -33 -120 -20 -124V-138Q-17 -146 -13 -140Q-9 -148 -5 -141Q0 -150 5 -141Q9 -148 13 -140Q17 -146 20 -138V-124C33 -120 30 -100 20 -99V${unten}Q16 ${unten + 6} 13 ${unten + 1}Q9 ${unten + 7} 5 ${unten + 2}Q0 ${unten + 8} -5 ${unten + 2}Q-9 ${unten + 7} -13 ${unten + 1}Q-16 ${unten + 6} -20 ${unten}Z`;

/** Leib und Gesicht in einem. `unten` ist, wo die Stange aufhört. */
function Stange({ unten, miene }: { unten: number; miene: Miene }): ReactNode {
  const auf = miene === 'erschrocken';
  return (
    <>
      <path d={umriss(unten)} fill={RIPPE} />
      {/* Die Rücken der Rippen fangen Licht, die Rillen dazwischen sind dunkler; im Gesicht läuft beides aus. */}
      <path d={`M-16.5 -139V-126M-16.5 -88V${unten + 1}M-9 -141V-128M-9 -86V${unten + 2}M9 -141V-128M9 -86V${unten + 2}M0 -86V${unten + 3}`} fill="none" stroke={TEIG} strokeWidth="3" strokeLinecap="round" />
      <path d={`M-13 -139V-127M-13 -87V${unten + 1}M-5 -140V-128M-5 -85V${unten + 2}M5 -140V-128M5 -85V${unten + 2}M13 -139V-127M13 -87V${unten + 1}`} fill="none" stroke={RILLE} strokeWidth="3" strokeLinecap="round" />
      <path d="M-20 -99C-30 -100 -33 -120 -20 -124Q0 -131 20 -124C33 -120 30 -100 20 -99Q14 -88 0 -88Q-14 -88 -20 -99Z" fill={TEIG} />
      <path d="M-4 -140Q0 -147 4 -140L5.5 -108Q0 -104 -5.5 -108Z" fill={STREIFEN} />
      <path d={umriss(unten)} fill="none" {...STRICH} />
      {[-1, 1].map((s) => (
        <g key={s}>
          <circle cx={s * 18.5} cy="-112" r={auf ? 6.6 : 5.6} fill={FARBE.tinte} />
          <circle cx={s * 18.5 - 1.8} cy="-114" r="1.9" fill={FARBE.creme} />
          <ellipse cx={s * 14} cy="-99" rx="3.8" ry="2.4" fill={WANGE} opacity="0.55" />
        </g>
      ))}
      <ellipse cx="0" cy="-104" rx="5.6" ry="4.6" fill={NASE} {...STRICH} strokeWidth="2" />
      <path d="M-2.2 -105.6h1.4" stroke={STREIFEN} strokeWidth="1.6" strokeLinecap="round" />
      {miene === 'froh' && <path d="M-5.5 -96.5Q0 -90.5 5.5 -96.5" fill="none" {...STRICH} strokeWidth="2.4" />}
      {miene === 'ruhig' && <path d="M-4 -94.5H4" fill="none" {...STRICH} strokeWidth="2.4" />}
      {auf && <ellipse cx="0" cy="-93.5" rx="3" ry="4" fill={FARBE.tinte} />}
    </>
  );
}

/** Dünn und ohne Ärmel; der Ellbogen zeigt immer nach außen. */
function Aermchen({ s, x, y }: { s: -1 | 1; x: number; y: number }): ReactNode {
  const von = s * 18, d = `M${von} -80Q${Math.abs(x - von) > 40 ? (von + x) / 2 : s * 36} ${y > -80 ? -83 : -80} ${x} ${y}`;
  return <><path d={d} fill="none" stroke={FARBE.tinte} strokeWidth="11.5" strokeLinecap="round" /><path d={d} fill="none" stroke={ARM} strokeWidth="6" strokeLinecap="round" /></>;
}

export function Churro({ haltung, miene }: { haltung: Haltung; miene: Miene }): ReactNode {
  const [lx, ly, rx, ry] = GRIFF[haltung], links = <Aermchen s={-1} x={lx} y={ly} />;
  return (
    <>
      <path d="M-11 -26Q-17 -18 -14 -8M11 -26Q17 -18 14 -8" fill="none" stroke={FARBE.tinte} strokeWidth="15" strokeLinecap="round" />
      <path d="M-11 -26Q-17 -18 -14 -8M11 -26Q17 -18 14 -8" fill="none" stroke={TEIG} strokeWidth="9.5" strokeLinecap="round" />
      <ellipse cx="-16" cy="-5" rx="10" ry="6" fill={FUSS} {...STRICH} />
      <ellipse cx="16" cy="-5" rx="10" ry="6" fill={FUSS} {...STRICH} />
      {/* Die Arme setzen seitlich an, also dahinter; nur wenn er mit beiden Händen zieht, greift der linke vorn herum. */}
      {haltung !== 'zieht' && links}
      <Aermchen s={1} x={rx} y={ry} />
      <Stange unten={-26} miene={miene} />
      {/* Zuckerkörnchen */}
      <path d="M-16 -74h.1M-8.5 -50h.1M-15.5 -38h.1M0 -64h.1M9 -74h.1M16 -56h.1M8.5 -36h.1M-9 -135h.1M16 -133h.1" stroke={FARBE.creme} strokeWidth="2.8" strokeLinecap="round" />
      {haltung === 'zieht' && links}
    </>
  );
}

/** Der Kopf im Feld von 48 × 48, für die kleinen Bilder: ein Stück Stange. Der Strich des Bilds soll hier nicht hin, wo keiner angegeben ist. */
export const Churrogesicht = (): ReactNode => <g transform="translate(24 104) scale(0.69)" stroke="none"><Stange unten={-86} miene="froh" /></g>;
