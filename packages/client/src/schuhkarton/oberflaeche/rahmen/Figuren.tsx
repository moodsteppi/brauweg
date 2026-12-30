/**
 * Alle Figuren als Zeichnung, passend zu den Modellen im Spiel: gleiche Farben, gleiche Erkennungszeichen
 * (Schal, Dutts, Zipfelmütze, Südwester, Locken mit Haarband, Pinguin im Frack, Dino-Kostüm, Kochmütze, Ringelärmel). Alles sind Gruppen, damit Warteraum, Anleitung und Ergebnis
 * dieselbe Zeichnung in ihre Szenen stellen. Farben stehen in den Teilen selbst, nicht im CSS: Das Titelbild
 * wird daraus als einzelne Datei geschrieben.
 */
import type { ReactNode } from 'react';

import type { SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, SKINFARBE } from '../../farben';
import { ZWEITES } from '../../modelle/alien/palette';

const HAUT = ['#f0c79c', '#d99a6c', '#b97a50', '#eab98c', '#a8714e', FARBE.creme, '#f4d0ac', '#9c6644'] as const;
const HOSE = ['#3b4353', '#6b2f4b', '#4a3a33', '#3a4a58', FARBE.flieder, FARBE.schnabel, FARBE.tuerkis, '#3b4353'] as const;
const SCHUH = ['#fbf7ec', '#dba63c', '#7a3358', '#3f6b78', FARBE.terrakotta, FARBE.schnabel, '#1f9786', FARBE.terrakotta] as const;
/** Kragen, Taschen und Hutnaht am Regenmantel; Locken und Haarband. */
const NAHT = '#b57a1f', LOCKEN = '#4d3034', HAARBAND = '#b3a4f5';
/** Das Gefieder des Pinguins; hell genug, dass die Umrisse sich davon abheben. */
const FRACK = '#4e5a78';
/** Heller Bauch, seine Falten und die Zacken des Dino-Kostüms. */
const BAUCH = '#f6efc4', FALTEN = '#dccf93', ZACKEN = '#ffc94d';
const ALIEN = { hell: '#a65c80', tief: '#5d2545', tupfen: '#bb7d99', wange: '#d0707a' } as const;
const STRICH = { stroke: FARBE.tinte, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

export type Haltung = 'steht' | 'jubelt' | 'zieht' | 'traegt';
export type Miene = 'froh' | 'ruhig' | 'erschrocken';
export type Laune = 'ruhig' | 'froh' | 'traurig' | 'schlaeft' | 'suchend';

/** Wo die Hände hingehören: links x, y, rechts x, y. */
const HAENDE: Record<Haltung, [number, number, number, number]> = {
  steht: [-25, -42, 25, -42],
  jubelt: [-33, -104, 33, -104],
  zieht: [30, -56, 34, -48],
  traegt: [-27, -88, 27, -88],
};

function Arm({ von, bis, farbe, haut }: { von: [number, number]; bis: [number, number]; farbe: string; haut: string }): ReactNode {
  const d = `M${von[0]} ${von[1]}L${bis[0]} ${bis[1]}`;
  return (
    <>
      <circle cx={bis[0]} cy={bis[1]} r="5.5" fill={haut} {...STRICH} />
      <path d={d} fill="none" stroke={FARBE.tinte} strokeWidth="14" strokeLinecap="round" />
      <path d={d} fill="none" stroke={farbe} strokeWidth="8.5" strokeLinecap="round" />
    </>
  );
}

/** Was hinter Kopf und Körper liegt: die Nackenkrempe, die Lockenwolke und der Schwanz des Dinos. */
const Hinterkopf = ({ id }: { id: SkinId }): ReactNode => {
  if (id === 3) return <path d="M-41 -105C-37 -88 -20 -79 0 -79C20 -79 37 -88 41 -105Z" fill={NAHT} {...STRICH} />;
  if (id === 4) return <path d="M-29 -84a13 13 0 0 1 -9 -20a13 13 0 0 1 4 -22a14 14 0 0 1 20 -15a14.5 14.5 0 0 1 28 0a14 14 0 0 1 20 15a13 13 0 0 1 4 22a13 13 0 0 1 -9 20Z" fill={LOCKEN} {...STRICH} />;
  if (id === 6) return (
    <>
      <path d="M25 -44L35 -47L34 -36ZM34 -35L45 -34L40 -24Z" fill={ZACKEN} {...STRICH} />
      <path d="M8 -48C26 -47 42 -34 45 -11C37 -20 28 -22 10 -24Z" fill={FARBE.tuerkis} {...STRICH} />
    </>
  );
  return null;
};
/** Die Latzhose liegt über dem hellen Hemd. */
const Latz = (): ReactNode => (
  <>
    <path d="M-8 -64L-11 -76M8 -64L11 -76" fill="none" stroke={FARBE.tinte} strokeWidth="7.5" />
    <path d="M-8 -64L-11 -76M8 -64L11 -76" fill="none" stroke={FARBE.flieder} strokeWidth="3.5" />
    <path d="M-20 -50L-10.5 -52V-65H10.5V-52L20 -50L22 -36Q0 -28 -22 -36Z" fill={FARBE.flieder} {...STRICH} />
    <path d="M-7 -61H-6.9M7 -61H6.9" stroke={FARBE.creme} strokeWidth="4" strokeLinecap="round" />
  </>
);

/** Heller Bauch mit Querfalten, an den Füßen Krallen. */
const Dinobauch = (): ReactNode => (
  <>
    <path d="M-9 -76Q0 -79 9 -76L14 -39Q0 -33 -14 -39Z" fill={BAUCH} />
    <path d="M-10 -63Q0 -60 10 -63M-11.5 -54Q0 -51 11.5 -54M-13 -45Q0 -42 13 -45" fill="none" stroke={FALTEN} strokeWidth="2.6" />
    <path d="M-18 -3H-17.9M-12 -1.5H-11.9M-6 -3H-5.9M6 -3H6.1M12 -1.5H12.1M18 -3H18.1" stroke={BAUCH} strokeWidth="4" strokeLinecap="round" />
  </>
);
const Schuerze = (): ReactNode => (
  <>
    <path d="M-19.5 -52L-10 -53V-67H10V-53L19.5 -52L22 -36Q0 -28 -22 -36Z" fill={FARBE.koenigsblau} {...STRICH} />
    <path d="M-7 -46Q0 -44 7 -46" fill="none" stroke={FARBE.creme} strokeWidth="3" strokeLinecap="round" />
  </>
);

const Haar = ({ id }: { id: SkinId }): ReactNode => {
  if (id === 0) return (
    <path d="M-27 -101C-30 -122 -16 -133 -4 -131C-6 -140 4 -145 9 -139C8 -136 9 -133 12 -130C24 -126 29 -114 27 -101C20 -104 17 -112 14 -116C6 -110 -8 -109 -16 -113C-20 -110 -22 -104 -27 -101Z" fill="#6b4630" {...STRICH} />
  );
  if (id === 1) return (
    <>
      <circle cx="-22" cy="-127" r="11" fill="#3a2430" {...STRICH} />
      <circle cx="22" cy="-127" r="11" fill="#3a2430" {...STRICH} />
      <path d="M-28 -98C-31 -120 -16 -131 0 -131C16 -131 31 -120 28 -98C22 -104 20 -110 18 -114C8 -110 -8 -110 -18 -114C-20 -110 -22 -104 -28 -98Z" fill="#3a2430" {...STRICH} />
    </>
  );
  if (id === 3) return (
    <>
      <path d="M-28 -96C-30 -112 -16 -120 0 -120C16 -120 30 -112 28 -96C24 -102 22 -106 18 -109C8 -106 -8 -106 -18 -109C-22 -106 -24 -102 -28 -96Z" fill="#4a3230" {...STRICH} />
      <path d="M-26 -114C-26 -138 -12 -145 0 -145C12 -145 26 -138 26 -114Z" fill={FARBE.senf} {...STRICH} />
      <path d="M0 -143V-120" fill="none" stroke={NAHT} strokeWidth="4" />
      <path d="M-42 -104C-36 -118 -18 -124 0 -124C18 -124 36 -118 42 -104C30 -108 16 -112 0 -112C-16 -112 -30 -108 -42 -104Z" fill={FARBE.senf} {...STRICH} />
    </>
  );
  if (id === 4) return (
    <>
      <path d="M-20 -108a6.5 6.5 0 0 1 9 -9a7.5 7.5 0 0 1 11 -2a7.5 7.5 0 0 1 11 2a6.5 6.5 0 0 1 9 9a6.5 6.5 0 0 1 -11 1a8 8 0 0 1 -9 0a8 8 0 0 1 -9 0a6.5 6.5 0 0 1 -11 -1Z" fill={LOCKEN} {...STRICH} />
      <path d="M-30 -100C-30 -122 -14 -131 0 -131C14 -131 30 -122 30 -100L22.5 -102C22 -115 12 -121.5 0 -121.5C-12 -121.5 -22 -115 -22.5 -102Z" fill={HAARBAND} {...STRICH} />
    </>
  );
  if (id === 6) return (
    <>
      <path d="M-7 -125C-6 -136 -2 -144 5 -149C5 -141 7 -134 9 -125Z" fill={ZACKEN} {...STRICH} />
      <path d="M-31 -100C-31 -120 -16 -130 0 -130C16 -130 31 -120 31 -100C31 -82 16 -73 0 -73C-16 -73 -31 -82 -31 -100ZM-22.5 -97C-22.5 -84 -12 -77 0 -77C12 -77 22.5 -84 22.5 -97C22.5 -110 12 -115 0 -115C-12 -115 -22.5 -110 -22.5 -97Z" fill={FARBE.tuerkis} fillRule="evenodd" {...STRICH} />
      <path d="M-14 -116L-10.5 -107.5L-7 -114.5M-3.5 -114L0 -106.5L3.5 -114M7 -114.5L10.5 -107.5L14 -116" fill={FARBE.creme} {...STRICH} strokeWidth="2" />
      <path d="M-20 -121C-20 -129 -10 -131 0 -131C10 -131 20 -129 20 -121C20 -114 10 -112.5 0 -112.5C-10 -112.5 -20 -114 -20 -121Z" fill={FARBE.tuerkis} {...STRICH} />
      <path d="M-5 -122H-4.9M5 -122H5.1" stroke={SCHUH[6]} strokeWidth="3.6" strokeLinecap="round" />
      {[-16, 16].map((x) => <g key={x}><circle cx={x} cy="-131" r="7" fill={BAUCH} {...STRICH} /><circle cx={x} cy="-130" r="2.8" fill={FARBE.tinte} /></g>)}
    </>
  );
  if (id === 7) return (
    <>
      <path d="M-28 -93C-31 -112 -18 -120 0 -120C18 -120 31 -112 28 -93C24 -98 22 -103 20 -108C8 -112 -8 -112 -20 -108C-22 -103 -24 -98 -28 -93Z" fill="#33232a" {...STRICH} />
      <path d="M-24 -122C-38 -126 -37 -142 -25 -143C-23 -153 -10 -157 -2 -151C6 -157 21 -154 24 -143C37 -142 38 -126 24 -122Z" fill={FARBE.creme} {...STRICH} />
      <path d="M-10 -127Q-12 -133 -10 -138M9 -127Q12 -134 10 -140" fill="none" {...STRICH} strokeWidth="2.4" />
      <rect x="-26" y="-126" width="52" height="15" rx="4" fill={FARBE.creme} {...STRICH} />
      <path d="M-24.5 -115H24.5" stroke={FARBE.koenigsblau} strokeWidth="5" />
    </>
  );
  return (
    <>
      <path d="M-27 -108C-24 -130 -8 -146 14 -152C20 -150 21 -147 18 -144C24 -134 28 -120 27 -108Z" fill={FARBE.blattgruen} {...STRICH} />
      <circle cx="17" cy="-151" r="6.5" fill={FARBE.creme} {...STRICH} />
      <rect x="-31" y="-114" width="62" height="12" rx="6" fill={FARBE.creme} {...STRICH} />
    </>
  );
};

/** Flosse statt Arm und Hand. */
const Flosse = ({ von, bis }: { von: [number, number]; bis: [number, number] }): ReactNode => {
  const dx = bis[0] - von[0], dy = bis[1] - von[1], l = Math.hypot(dx, dy) + 5, grad = (Math.atan2(dy, dx) * 180) / Math.PI;
  return <path transform={`translate(${von[0]} ${von[1]}) rotate(${grad})`} d={`M0 -5C${l * 0.4} -10 ${l * 0.85} -8 ${l} 0C${l * 0.85} 8 ${l * 0.4} 9 0 5Z`} fill={FRACK} {...STRICH} />;
};
const watschelfuss = (x: number): string => `M${x - 7} -8Q${x} -13 ${x + 7} -8L${x + 13} -1Q${x + 9} 3 ${x + 5} 0Q${x} 4 ${x - 5} 0Q${x - 9} 3 ${x - 13} -1Z`;
/** Der Pinguin hat seinen eigenen Leib; Maße, Hände und Mienen wie bei den anderen. */
function Pinguin({ haltung, miene }: { haltung: Haltung; miene: Miene }): ReactNode {
  const [lx, ly, rx, ry] = HAENDE[haltung], flossen = <><Flosse von={[-19, -66]} bis={[haltung === 'steht' ? lx - 9 : lx, ly]} /><Flosse von={[19, -66]} bis={[haltung === 'steht' ? rx + 9 : rx, ry]} /></>;
  return (
    <>
      <path d={watschelfuss(-13)} fill={FARBE.schnabel} {...STRICH} />
      <path d={watschelfuss(13)} fill={FARBE.schnabel} {...STRICH} />
      {haltung === 'steht' && flossen}
      <path d="M-17 -76C-29 -64 -33 -46 -29 -27C-24 -5 24 -5 29 -27C33 -46 29 -64 17 -76Z" fill={FRACK} {...STRICH} />
      <path d="M-11 -76C-20 -62 -24 -46 -20 -28C-15 -11 15 -11 20 -28C24 -46 20 -62 11 -76Z" fill={FARBE.creme} />
      <path d="M0 -54V-37" fill="none" stroke={FRACK} strokeWidth="5" strokeDasharray="0.1 14" strokeLinecap="round" />
      {haltung !== 'steht' && flossen}
      <path d="M-5 -122C-10 -130 -5 -138 1 -142C0 -136 4 -134 9 -136C7 -131 7 -126 6 -122Z" fill={FRACK} {...STRICH} />
      <ellipse cx="0" cy="-99" rx="28" ry="25" fill={FRACK} {...STRICH} />
      <path d="M0 -109C-5 -119 -21 -117 -22 -100C-22 -86 -11 -77 0 -77C11 -77 22 -86 22 -100C21 -117 5 -119 0 -109Z" fill={FARBE.creme} />
      <path d="M-29 -103C-30 -134 30 -134 29 -103" fill="none" stroke={FARBE.tinte} strokeWidth="11" />
      <path d="M-29 -103C-30 -134 30 -134 29 -103" fill="none" stroke={SKINFARBE[5]} strokeWidth="5" />
      <ellipse cx="-29" cy="-98" rx="7" ry="11" fill={SKINFARBE[5]} {...STRICH} />
      <ellipse cx="29" cy="-98" rx="7" ry="11" fill={SKINFARBE[5]} {...STRICH} />
      <ellipse cx="-10" cy="-99" rx="3" ry={miene === 'erschrocken' ? 4.6 : 3.8} fill={FARBE.tinte} />
      <ellipse cx="10" cy="-99" rx="3" ry={miene === 'erschrocken' ? 4.6 : 3.8} fill={FARBE.tinte} />
      <ellipse cx="-15" cy="-90" rx="4" ry="2.6" fill={SKINFARBE[5]} />
      <ellipse cx="15" cy="-90" rx="4" ry="2.6" fill={SKINFARBE[5]} />
      {miene !== 'ruhig' && <path d={miene === 'froh' ? 'M-6 -90Q0 -78 6 -90Z' : 'M-6 -90Q0 -72 6 -90Z'} fill="#c2571a" {...STRICH} strokeWidth="2.6" />}
      <path d="M-9 -90Q0 -100 9 -90Q0 -84 -9 -90Z" fill={FARBE.schnabel} {...STRICH} strokeWidth="2.6" />
      <path d="M0 -70L-13 -77V-63ZM0 -70L13 -77V-63Z" fill={SKINFARBE[5]} {...STRICH} strokeWidth="2.6" />
    </>
  );
}

/** Füße bei (x, y); ohne Vergrößerung rund 145 hoch. `offen`: Das Los entscheidet noch, ob es dieser Mensch wird oder das Alien. */
export function MenschG({ id, x = 0, y = 0, s = 1, haltung = 'steht', miene = 'froh', offen, spiegel, className }: {
  id: SkinId; x?: number; y?: number; s?: number; haltung?: Haltung; miene?: Miene; offen?: boolean; spiegel?: boolean; className?: string;
}): ReactNode {
  const lage = `translate(${x} ${y}) scale(${spiegel ? -s : s} ${s})`;
  if (offen) return (
    <>
      <MenschG id={id} x={x} y={y} s={s} haltung={haltung} miene={miene} spiegel={spiegel} className={className} />
      <g transform={`translate(${x + 32 * s} ${y - 134 * s}) scale(${s})`}>
        <circle r="15" fill={FARBE.creme} {...STRICH} />
        <path d="M-4.5 -4.5C-4.5 -11 5 -11 5 -4.5C5 0 0 0 0 4.5M0 9.5V9.6" fill="none" {...STRICH} strokeWidth="4" />
      </g>
    </>
  );
  if (id === 5) return <g transform={lage}><g className={className}><Pinguin haltung={haltung} miene={miene} /></g></g>;
  const farbe = id === 4 || id === 7 ? FARBE.creme : SKINFARBE[id], haut = HAUT[id], [lx, ly, rx, ry] = HAENDE[haltung];
  return (
    <g transform={lage}>
      <g className={className}>
        <Hinterkopf id={id} />
        <path d="M-10 -36V-8M10 -36V-8" fill="none" stroke={FARBE.tinte} strokeWidth="16" />
        <path d="M-10 -36V-8M10 -36V-8" fill="none" stroke={HOSE[id]} strokeWidth="10.5" />
        <ellipse cx="-12" cy="-5" rx="10" ry="6" fill={SCHUH[id]} {...STRICH} />
        <ellipse cx="12" cy="-5" rx="10" ry="6" fill={SCHUH[id]} {...STRICH} />
        {haltung === 'steht' && <Arm von={[-16, -67]} bis={[lx, ly]} farbe={farbe} haut={haut} />}
        {haltung === 'steht' && <Arm von={[16, -67]} bis={[rx, ry]} farbe={farbe} haut={haut} />}
        <path d="M-16 -74Q0 -82 16 -74L22 -36Q0 -28 -22 -36Z" fill={farbe} {...STRICH} />
        {id === 1 && <path d="M-20.5 -47Q0 -39 20.5 -47" fill="none" stroke={FARBE.creme} strokeWidth="4" />}
        {id === 2 && <path d="M0 -70V-40" fill="none" stroke={FARBE.creme} strokeWidth="3.5" strokeDasharray="0.1 8" strokeLinecap="round" />}
        {id === 3 && <path d="M0 -76V-34M-14 -50h7v7h-7ZM14 -50h-7v7h7Z" fill={NAHT} stroke={NAHT} strokeWidth="3.5" strokeLinejoin="round" />}
        {id === 4 && <Latz />}
        {id === 6 && <Dinobauch />}
        {id === 7 && <Schuerze />}
        {haltung !== 'steht' && <Arm von={[-15, -67]} bis={[lx, ly]} farbe={farbe} haut={haut} />}
        {haltung !== 'steht' && <Arm von={[15, -67]} bis={[rx, ry]} farbe={farbe} haut={haut} />}
        <ellipse cx="0" cy="-99" rx="28" ry="25" fill={haut} {...STRICH} />
        {id === 0 && <path d="M-17 -77Q0 -68 17 -77L16 -69Q0 -61 -16 -69Z" fill={FARBE.senf} {...STRICH} />}
        {id === 7 && <path d="M-17 -78Q0 -69 17 -78L16 -70Q8 -66 3 -65L10 -54L1 -57L-7 -53L-3 -65Q-8 -66 -16 -70Z" fill={FARBE.koenigsblau} {...STRICH} />}
        <ellipse cx="-10" cy="-97" rx="3" ry={miene === 'erschrocken' ? 4.6 : 3.8} fill={FARBE.tinte} />
        <ellipse cx="10" cy="-97" rx="3" ry={miene === 'erschrocken' ? 4.6 : 3.8} fill={FARBE.tinte} />
        <ellipse cx="-17" cy="-89" rx="4" ry="2.6" fill={FARBE.terrakotta} opacity="0.45" />
        <ellipse cx="17" cy="-89" rx="4" ry="2.6" fill={FARBE.terrakotta} opacity="0.45" />
        {miene === 'froh' && <path d="M-7 -88Q0 -80 7 -88" fill="none" {...STRICH} strokeWidth="2.6" />}
        {miene === 'ruhig' && <path d="M-5 -86H5" fill="none" {...STRICH} strokeWidth="2.6" />}
        {miene === 'erschrocken' && <ellipse cx="0" cy="-85" rx="3.5" ry="4.5" fill={FARBE.tinte} />}
        <Haar id={id} />
      </g>
    </g>
  );
}

const MUND: Record<Laune, string> = {
  ruhig: 'M-24 34Q0 44 24 34', froh: 'M-32 28Q0 60 32 28Q0 38 -32 28Z', traurig: 'M-22 44Q0 30 22 44',
  schlaeft: 'M-10 38Q0 44 10 38', suchend: 'M-14 38H16',
};

function Auge({ x, laune, blick }: { x: number; laune: Laune; blick: [number, number] }): ReactNode {
  if (laune === 'schlaeft') return <path d={`M${x - 25} -8Q${x} 14 ${x + 25} -8`} fill="none" {...STRICH} strokeWidth="5" />;
  const aussen = x < 0 ? -1 : 1;
  // Trauriges Lid hängt außen, suchendes innen; ruhig liegt es halb auf dem Auge.
  const [innen, rand] = laune === 'froh' ? [-24, -22] : laune === 'traurig' ? [-22, -4] : laune === 'suchend' ? [-6, -16] : [-14, -13];
  const links = aussen < 0 ? rand : innen, rechts = aussen < 0 ? innen : rand;
  return (
    <g transform={`translate(${x} -10)`}>
      <ellipse rx="28" ry="25" fill={FARBE.creme} {...STRICH} />
      <g className="sk-auge" transform={`translate(${blick[0]} ${blick[1]})`}>
        <circle r="15" fill={FARBE.senf} />
        <circle r="9.5" fill={FARBE.tinte} />
        <circle cx="-4" cy="-5" r="3.6" fill={FARBE.creme} />
      </g>
      <path d={`M-30 ${links}C-26 -36 26 -36 30 ${rechts}Q0 ${(links + rechts) / 2 - 5} -30 ${links}Z`} fill={ALIEN.tief} {...STRICH} />
    </g>
  );
}

/** Kopfmitte bei (x, y); ohne Vergrößerung rund 200 breit und 190 hoch samt Fühlern. */
/** `nr`: das wievielte Alien. Das zweite ist auch im Spiel grün. */
export function AlienG({ nr = 0, x = 0, y = 0, s = 1, laune = 'ruhig', blick = [0, 5], className }: {
  nr?: number; x?: number; y?: number; s?: number; laune?: Laune; blick?: [number, number]; className?: string;
}): ReactNode {
  const f = (vorlage: string): string => (nr > 0 && ZWEITES[vorlage]) || vorlage;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className={className}>
        {[-1, 1].map((v) => (
          <g key={v}>
            <path d={`M${v * 26} -66Q${v * 34} -98 ${v * 56} -110`} fill="none" stroke={FARBE.tinte} strokeWidth="13" strokeLinecap="round" />
            <path d={`M${v * 26} -66Q${v * 34} -98 ${v * 56} -110`} fill="none" stroke={f(ALIEN.tief)} strokeWidth="7" strokeLinecap="round" />
            <circle cx={v * 58} cy="-111" r="10" fill={f(ALIEN.hell)} {...STRICH} />
          </g>
        ))}
        <path d="M-100 4C-104 -50 -58 -74 0 -74C58 -74 104 -50 100 4C97 48 52 70 0 70C-52 70 -97 48 -100 4Z" fill={f(FARBE.pflaume)} {...STRICH} strokeWidth="4" />
        <ellipse cx="0" cy="40" rx="62" ry="24" fill={f(ALIEN.hell)} opacity="0.35" />
        <ellipse cx="-14" cy="-56" rx="13" ry="6" fill={f(ALIEN.tupfen)} opacity="0.55" />
        <ellipse cx="14" cy="-60" rx="7" ry="4" fill={f(ALIEN.tupfen)} opacity="0.55" />
        <ellipse cx="4" cy="-46" rx="5" ry="3" fill={f(ALIEN.tupfen)} opacity="0.55" />
        <Auge x={-46} laune={laune} blick={blick} />
        <Auge x={46} laune={laune} blick={blick} />
        <circle cx="-7" cy="18" r="3" fill={FARBE.tinte} />
        <circle cx="7" cy="18" r="3" fill={FARBE.tinte} />
        <ellipse cx="-62" cy="28" rx="11" ry="6" fill={f(ALIEN.wange)} opacity="0.7" />
        <ellipse cx="62" cy="28" rx="11" ry="6" fill={f(ALIEN.wange)} opacity="0.7" />
        <path d={MUND[laune]} fill={laune === 'froh' ? f('#3b1830') : 'none'} {...STRICH} strokeWidth="4" />
      </g>
    </g>
  );
}

/** Arm von oben mit Ringelärmel; die Fingerspitzen liegen bei (x, y), mit `faust` die Knöchel. */
export function AlienArm({ x, y, s = 1, laenge = 200, faust = false, className }: { x: number; y: number; s?: number; laenge?: number; faust?: boolean; className?: string }): ReactNode {
  const oben = -58 - laenge;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className={className}>
        {!faust && [-20, 0, 20].map((f) => (
          <path key={f} d={`M${f * 0.8} -40Q${f * 1.5} -22 ${f} -8`} fill="none" stroke={FARBE.tinte} strokeWidth="19" strokeLinecap="round" />
        ))}
        <path d={`M-20 ${oben}V-60C-26 -46 -22 -32 0 -32C22 -32 26 -46 20 -60V${oben}Z`} fill={FARBE.pflaume} {...STRICH} strokeWidth="4" />
        {faust
          ? <><rect x="-40" y="-58" width="80" height="58" rx="24" fill={FARBE.pflaume} {...STRICH} strokeWidth="4" /><path d="M-15 -30V-4M13 -30V-4M-30 -34Q0 -44 30 -34" fill="none" {...STRICH} /></>
          : [-20, 0, 20].map((f) => (
            <path key={f} d={`M${f * 0.8} -42Q${f * 1.5} -22 ${f} -8`} fill="none" stroke={f === 0 ? ALIEN.hell : FARBE.pflaume} strokeWidth="12.5" strokeLinecap="round" />
          ))}
        <path d={`M-25 ${oben}V-86H25V${oben}Z`} fill={FARBE.blaugrau} {...STRICH} strokeWidth="4" />
        {Array.from({ length: Math.ceil(laenge / 52) }, (_, i) => <rect key={i} x="-23" y={-104 - i * 52} width="46" height="16" fill={FARBE.creme} />)}
        <path d={`M-25 ${oben}V-86H25V${oben}`} fill="none" {...STRICH} strokeWidth="4" />
      </g>
    </g>
  );
}

export function MenschBild({ id, haltung, miene, offen, className }: { id: SkinId; haltung?: Haltung; miene?: Miene; offen?: boolean; className?: string }): ReactNode {
  return <svg className="sk-figur" viewBox="-48 -162 96 166" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><MenschG id={id} haltung={haltung} miene={miene} offen={offen} className={className} /></svg>;
}
export function AlienBild({ nr, laune, className }: { nr?: number; laune?: Laune; className?: string }): ReactNode {
  return <svg className="sk-figur" viewBox="-108 -128 216 206" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><AlienG nr={nr} laune={laune} className={className} /></svg>;
}
