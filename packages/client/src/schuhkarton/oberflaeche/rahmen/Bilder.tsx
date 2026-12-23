/** Drei kurze bewegte Bilder je Rolle. Bewegt wird nur über CSS (rahmen.css); ohne Bewegung bleibt ein klares Standbild. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';
import { AlienArm, AlienG, MenschG } from './Figuren';

const STRICH = { stroke: FARBE.tinte, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
const HOLZ = '#c98a4b';

const Rahmen = ({ children, nacht }: { children: ReactNode; nacht?: boolean }): ReactNode => (
  <svg className="sk-bild" viewBox="0 0 480 300" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <defs><clipPath id="sk-ausschnitt"><rect width="480" height="300" rx="20" /></clipPath></defs>
    <g clipPath="url(#sk-ausschnitt)">
      <rect width="480" height="300" fill={nacht ? '#35314d' : '#dfe3cf'} />
      {children}
    </g>
  </svg>
);

/** Offenes Zimmer von vorn: Tapete, Leiste, Dielen. */
const Zimmer = ({ nacht }: { nacht?: boolean }): ReactNode => (
  <>
    <rect x="36" y="112" width="408" height="120" fill={nacht ? '#56607a' : '#bcd3a0'} />
    {[70, 138, 206, 274, 342, 410].map((x) => <rect key={x} x={x} y="112" width="22" height="120" fill={nacht ? '#4c556f' : '#aec793'} />)}
    <path d="M36 232H444L474 290H6Z" fill={nacht ? '#6f5a5c' : '#e0ae68'} {...STRICH} />
    <path d="M26 252H454M16 271H464" fill="none" stroke={nacht ? '#5d4a50' : '#c8924e'} strokeWidth="2" />
    <path d="M36 232V112H444V232" fill="none" {...STRICH} strokeWidth="5" />
    <path d="M36 106H444" fill="none" stroke={FARBE.tinte} strokeWidth="14" />
    <path d="M36 106H444" fill="none" stroke={HOLZ} strokeWidth="8" />
  </>
);

const Sofa = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="-46" y="-50" width="92" height="40" rx="14" fill={FARBE.terrakotta} {...STRICH} />
    <rect x="-36" y="-30" width="72" height="22" rx="7" fill="#d67a68" {...STRICH} />
    <rect x="-56" y="-36" width="22" height="32" rx="10" fill={FARBE.terrakotta} {...STRICH} />
    <rect x="34" y="-36" width="22" height="32" rx="10" fill={FARBE.terrakotta} {...STRICH} />
  </g>
);
const Tisch = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-34 -36V-2M34 -36V-2" fill="none" stroke={FARBE.tinte} strokeWidth="13" strokeLinecap="round" />
    <path d="M-34 -36V-2M34 -36V-2" fill="none" stroke={HOLZ} strokeWidth="7" strokeLinecap="round" />
    <rect x="-46" y="-50" width="92" height="15" rx="6" fill={HOLZ} {...STRICH} />
  </g>
);
const Hocker = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-15 -26L-18 -2M15 -26L18 -2" fill="none" stroke={FARBE.tinte} strokeWidth="11" strokeLinecap="round" />
    <path d="M-15 -26L-18 -2M15 -26L18 -2" fill="none" stroke={FARBE.senf} strokeWidth="5.5" strokeLinecap="round" />
    <rect x="-24" y="-36" width="48" height="13" rx="6" fill={FARBE.senf} {...STRICH} />
  </g>
);
const Bett = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="-66" y="-54" width="14" height="54" rx="6" fill={HOLZ} {...STRICH} />
    <rect x="52" y="-40" width="14" height="40" rx="6" fill={HOLZ} {...STRICH} />
    <rect x="-54" y="-32" width="108" height="20" rx="6" fill={FARBE.terrakotta} {...STRICH} />
    <rect x="-52" y="-42" width="34" height="16" rx="7" fill={FARBE.creme} {...STRICH} />
  </g>
);
const Herz = ({ x, y, s = 1, className }: { x: number; y: number; s?: number; className?: string }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className={className} d="M0 14C-14 3 -20 -4 -20 -12A10 10 0 0 1 0 -15A10 10 0 0 1 20 -12C20 -4 14 3 0 14Z" fill={FARBE.terrakotta} {...STRICH} />
  </g>
);
const Blase = ({ x, y, children, className }: { x: number; y: number; children: ReactNode; className?: string }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    <g className={className}>
      <circle cx="-34" cy="44" r="5" fill={FARBE.creme} {...STRICH} />
      <circle cx="-24" cy="31" r="8" fill={FARBE.creme} {...STRICH} />
      <ellipse rx="46" ry="30" fill={FARBE.creme} {...STRICH} />
      {children}
    </g>
  </g>
);

/** Mensch 1: wünschen, und das Alien liefert. */
const Wuenschen = (): ReactNode => (
  <Rahmen>
    <AlienG x={250} y={62} s={0.72} laune="froh" blick={[-6, 9]} />
    <Zimmer />
    <MenschG id={0} x={112} y={272} s={0.72} />
    <MenschG id={1} x={180} y={280} s={0.72} haltung="jubelt" className="sk-huepft" />
    <Blase x={172} y={142} className="sk-denkt"><g transform="translate(0 18) scale(0.52)"><Sofa x={0} y={4} /></g></Blase>
    <g className="sk-senkt"><Sofa x={344} y={276} /><AlienArm x={344} y={234} s={0.9} laenge={260} /></g>
  </Rahmen>
);
/** Mensch 2: heimlich Möbel zum Turm ziehen, solange das Auge woanders ist. */
const Bauen = (): ReactNode => (
  <Rahmen>
    <AlienG x={150} y={58} s={0.72} laune="ruhig" blick={[-11, 6]} />
    <Zimmer />
    <Tisch x={392} y={276} />
    <Hocker x={392} y={227} />
    <path d="M392 188V122" fill="none" stroke={FARBE.pflaume} strokeWidth="5" strokeLinecap="round" strokeDasharray="1 12" className="sk-weg-hoch" />
    <path d="M380 134L392 118L404 134" fill="none" stroke={FARBE.pflaume} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    <g className="sk-zieht">
      <Sofa x={228} y={282} />
      <MenschG id={0} x={312} y={284} s={0.7} haltung="zieht" miene="ruhig" spiegel className="sk-stapft" />
    </g>
    <MenschG id={2} x={92} y={278} s={0.72} haltung="jubelt" miene="ruhig" />
  </Rahmen>
);
/** Mensch 3: über den Schreibtisch zur Kante. */
const Fliehen = (): ReactNode => (
  <Rahmen>
    <rect y="150" width="480" height="96" fill={FARBE.blaugrau} />
    <path d="M0 150H480M0 246H480" fill="none" {...STRICH} />
    <rect y="246" width="480" height="20" fill={HOLZ} {...STRICH} />
    <rect y="268" width="480" height="40" fill="#e8dcc0" />
    <g>
      <path d="M22 84H150V192H22Z" fill="#c98a4b" {...STRICH} strokeWidth="4" />
      <path d="M12 84L30 58H158L160 84Z" fill="#b87a40" {...STRICH} strokeWidth="4" />
      <rect x="66" y="118" width="40" height="74" rx="4" fill="#5a3c2a" {...STRICH} />
    </g>
    <AlienG x={300} y={78} s={0.62} laune="suchend" blick={[8, 9]} />
    <g className="sk-greift"><AlienArm x={214} y={196} s={0.8} laenge={260} /></g>
    <g className="sk-rennt">
      <MenschG id={1} x={300} y={234} s={0.62} miene="erschrocken" className="sk-stapft" />
      <MenschG id={0} x={368} y={228} s={0.62} haltung="jubelt" className="sk-stapft sk-versetzt" />
    </g>
    <path d="M430 206V288M418 274L430 290L442 274" fill="none" stroke={FARBE.pflaume} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" className="sk-pocht" />
  </Rahmen>
);
/** Alien 1: Wunsch erfüllen, Herz bekommen. */
const Schenken = (): ReactNode => (
  <Rahmen>
    <AlienG x={330} y={62} s={0.72} laune="froh" blick={[-10, 8]} />
    <Zimmer />
    <g className="sk-senkt"><Sofa x={196} y={274} /><AlienArm x={196} y={232} s={0.9} laenge={260} /></g>
    <MenschG id={1} x={318} y={276} s={0.72} haltung="jubelt" className="sk-huepft" />
    <MenschG id={2} x={392} y={280} s={0.72} haltung="jubelt" className="sk-huepft sk-versetzt" />
    <Herz x={318} y={140} s={1.1} className="sk-steigt" />
  </Rahmen>
);
/** Alien 2: scharf sieht nur, wer hinschaut; unter dem Bett steckt jemand. */
const Pruefen = (): ReactNode => (
  <Rahmen>
    <AlienG x={236} y={62} s={0.72} laune="suchend" blick={[0, 10]} />
    <Zimmer />
    <ellipse cx="160" cy="264" rx="112" ry="30" fill={FARBE.creme} opacity="0.55" className="sk-lichtfleck" />
    <MenschG id={0} x={160} y={284} s={0.56} miene="erschrocken" />
    <g className="sk-hebt"><Bett x={160} y={222} /><AlienArm x={160} y={190} s={0.9} laenge={260} /></g>
    <MenschG id={1} x={372} y={278} s={0.72} miene="ruhig" offen />
  </Rahmen>
);
/** Alien 3: nachts schläft es, Lärm weckt es. */
const Schlafen = (): ReactNode => (
  <Rahmen nacht>
    <AlienG x={236} y={70} s={0.72} laune="schlaeft" className="sk-atmet" />
    <g fill="none" stroke={FARBE.creme} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <path className="sk-zzz" d="M330 58H350L330 80H350" /><path className="sk-zzz sk-versetzt" d="M364 22H392L364 52H392" />
    </g>
    <Zimmer nacht />
    <defs><clipPath id="sk-loch"><path d="M120 120H240V276H226A46 11 0 0 1 134 276H120Z" /></clipPath></defs>
    <ellipse cx="180" cy="276" rx="46" ry="11" fill={FARBE.tinte} />
    <g clipPath="url(#sk-loch)"><g className="sk-graebt"><MenschG id={0} x={180} y={306} s={0.66} miene="ruhig" /></g></g>
    <path d="M134 276A46 11 0 0 0 226 276" fill="none" {...STRICH} />
    <MenschG id={2} x={356} y={280} s={0.72} miene="erschrocken" />
    <g className="sk-laerm" fill="none" stroke={FARBE.senf} strokeWidth="5" strokeLinecap="round">
      <path d="M232 236Q240 248 232 260" /><path d="M246 226Q260 248 246 270" /><path d="M260 216Q280 248 260 280" />
    </g>
  </Rahmen>
);

export const BILDER = { mensch: [Wuenschen, Bauen, Fliehen], alien: [Schenken, Pruefen, Schlafen] } as const;

/** Vorlage des Titelbilds: public/schuhkarton/titel.svg ist diese Zeichnung, mit renderToStaticMarkup geschrieben (rahmen.test.tsx hält beide gleich). Ohne Text, Mitte frei für jeden Zuschnitt. `insel`: Der Tisch hat eigene Kanten, statt am Bildrand zu enden. */
export function Titelbild({ insel }: { insel?: boolean }): ReactNode {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" {...(insel ? { className: 'sk-bild', 'aria-hidden': true } : {})}>
      {insel ? (
        <>
          <path d="M10 572H790V592H10Z" fill="#46798a" {...STRICH} strokeWidth="5" />
          <path d="M64 452H736L790 574H10Z" fill={FARBE.blaugrau} {...STRICH} strokeWidth="5" />
        </>
      ) : (
        <>
          <rect width="800" height="600" fill={FARBE.papier} />
          <path d="M-10 452H810V610H-10Z" fill={FARBE.blaugrau} {...STRICH} strokeWidth="5" />
        </>
      )}
      <AlienG x={400} y={182} s={1.36} laune="ruhig" blick={[2, 11]} />
      <path d="M146 262L190 506H610L654 262Z" fill="#b8c98f" {...STRICH} strokeWidth="6" />
      {[222, 296, 370, 444, 518].map((x) => <path key={x} d={`M${x} 262H${x + 34}L${x + 30 - (x - 383) * 0.06} 430H${x + 4 - (x - 383) * 0.06}Z`} fill="#aabd80" />)}
      <path d="M197 440H603L618 512H182Z" fill="#e0ae68" {...STRICH} strokeWidth="5" />
      <path d="M192 464H608M187 488H613" fill="none" stroke="#c8924e" strokeWidth="3" />
      <rect x="452" y="300" width="84" height="66" rx="4" fill="#9cc4cf" {...STRICH} strokeWidth="5" />
      <path d="M494 300V366M452 333H536" fill="none" {...STRICH} strokeWidth="5" />
      <g transform="translate(0 -4)"><Bett x={262} y={496} /></g>
      <MenschG id={0} x={358} y={500} s={0.92} haltung="jubelt" />
      <MenschG id={1} x={438} y={504} s={0.92} />
      <path d="M150 252H650V280H150Z" fill="#c98a4b" {...STRICH} strokeWidth="6" />
      <path d="M156 262L206 512H170L128 262Z" fill="#a96f3a" {...STRICH} strokeWidth="6" />
      <path d="M644 262L594 512H630L672 262Z" fill="#a96f3a" {...STRICH} strokeWidth="6" />
      <path d="M646 268C672 300 664 380 676 470" fill="none" stroke={FARBE.tinte} strokeWidth="11" strokeLinecap="round" />
      <path d="M646 268C672 300 664 380 676 470" fill="none" stroke={FARBE.creme} strokeWidth="5" strokeLinecap="round" />
      <MenschG id={2} x={706} y={532} s={0.92} haltung="jubelt" />
      <path d="M166 516H634V548H166Z" fill="#8f5c30" {...STRICH} strokeWidth="6" />
      {[-1, 1].map((v) => (
        <g key={v} transform={`translate(${400 + v * 176} 262)`} fill={FARBE.pflaume} {...STRICH} strokeWidth="5">
          {[-24, 0, 24].map((f) => <rect key={f} x={f - 13} y="-26" width="26" height="54" rx="13" />)}
        </g>
      ))}
    </svg>
  );
}
