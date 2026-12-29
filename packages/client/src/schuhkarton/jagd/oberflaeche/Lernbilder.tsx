/** Die fünf Bilder je Rolle in der Anleitung. Jedes zeigt eine Sache; der Satz steht darunter, im Bild steht keine Schrift. */
import type { ReactNode } from 'react';

import { FARBE, MENSCHFARBE } from '../../farben';
import { AlienArm, AlienG, MenschG } from '../../oberflaeche/rahmen/Figuren';
import { WerkzeugG } from './Bilder';
import { Echo, Ente, Fangkreis, Fluchtschild, Garten, HAUSFARBE, Kaestchen, Karton, Kartonraum, Klappe, Knopfturm, Lichtschalter, Pappwand, Platte, Risse, Schachtelstapel, Schall, Schuh, Seil, Sterne, TINTE, Tisch, Truemmer, Wand, Wuerfel, Zeiger } from './Kulisse';

const Szene = ({ nr, children }: { nr: string; children: ReactNode }): ReactNode => (
  <svg className="sk-figur" viewBox="0 0 320 300" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <defs><clipPath id={`skj-szene-${nr}`}><rect x="2" y="2" width="316" height="296" rx="24" /></clipPath></defs>
    <g clipPath={`url(#skj-szene-${nr})`}>
      <rect width="320" height="300" fill={HAUSFARBE.tapete} />
      <path d="M40 0V300M100 0V300M160 0V300M220 0V300M280 0V300" stroke={HAUSFARBE.streifen} strokeWidth="14" />
      {children}
    </g>
    <rect x="2" y="2" width="316" height="296" rx="24" fill="none" {...TINTE} />
  </svg>
);
const Boden = (): ReactNode => <Platte x={-10} y={284} b={340} t={62} dicke={30} />;
const Striche = ({ x, y }: { x: number; y: number }): ReactNode => <path d={`M${x - 74} ${y - 6}l-22 -12M${x - 70} ${y - 34}l-16 -22M${x + 74} ${y - 6}l22 -12M${x + 70} ${y - 34}l16 -22`} {...TINTE} strokeWidth="6" fill="none" />;
/** Der Boden aufgeschnitten: rechts ein Loch mit Leiter und darunter der Gang. */
const Tunnel = (): ReactNode => (
  <g>
    <path d="M-4 212H324V304H-4Z" fill="#6d5341" {...TINTE} strokeWidth="4" />
    <path d="M248 212H300V240H330V290H-10V240H248Z" fill="#33272c" {...TINTE} strokeWidth="4" />
    <path d="M-4 200H248V222H-4ZM300 200H324V222H300Z" fill={HAUSFARBE.dielen} {...TINTE} strokeWidth="4" />
    {([[FARBE.tinte, 11], [FARBE.senf, 5]] as const).map(([farbe, dick]) => <path key={farbe} d="M260 184V286M288 184V286M260 200H288M260 222H288M260 244H288M260 266H288" stroke={farbe} strokeWidth={dick} strokeLinecap="round" />)}
  </g>
);
/** Zwei Pfosten im Zaun, der Durchgang ist offen. */
const Gartentor = (): ReactNode => (
  <g {...TINTE} strokeWidth="4">
    {[-10, 26, 62, 98, 134, 170].map((x) => <path key={x} d={`M${x} 206V146l15 -16 15 16V206Z`} fill={HAUSFARBE.kante} />)}
    <path d="M206 214V108h18V214ZM292 214V108h18V214Z" fill={FARBE.blattgruen} /><Fluchtschild x={258} y={92} s={0.8} />
    <path d="M236 292h40l-8 -14h-24Z" fill={FARBE.creme} />
  </g>
);

/** Zwei Wellen um eine Fingerspitze: Hier wurde getippt. */
const Tipp = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke={FARBE.senf} strokeWidth="8"><circle r="34" {...TINTE} strokeWidth="13" /><circle r="34" /><circle r="56" {...TINTE} strokeWidth="11" strokeDasharray="22 13" /><circle r="56" strokeWidth="6" strokeDasharray="22 13" /></g>
);
/** Umgefallen, mit Sternen über dem Kopf. */
const Liegt = ({ id, x, y, s, spiegel = false }: { id: 0 | 1 | 2; x: number; y: number; s: number; spiegel?: boolean }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${spiegel ? -1 : 1} 1)`}><g transform="rotate(-84)"><MenschG id={id} s={s} haltung="jubelt" miene="erschrocken" /></g><Sterne x={-100 * s} y={-46 * s} /></g>
);

export const LERNBILDER: Record<'mensch' | 'alien', readonly ReactNode[]> = {
  mensch: [
    <Szene nr="m1">
      <Kartonraum x={-20} y={300} b={262} h={196} hinten={34} dick={24} />
      <Wuerfel x={48} y={284} b={62} h={50} /><Knopfturm x={118} y={284} b={62} h={84} n={3} /><Schachtelstapel x={194} y={284} b={78} h={128} />
      <Pappwand x={242} y={300} h={210} dick={24} /><Seil x={242} y={90} innen={62} aussen={178} dick={24} />
      <MenschG id={0} x={112} y={194} s={0.66} haltung="jubelt" /><Zeiger x={190} y={138} s={0.7} /><Zeiger x={300} y={262} s={0.8} />
    </Szene>,
    <Szene nr="m2"><Boden />
      <Tisch x={226} y={272} b={164} h={150} bein={22} /><Kaestchen x={236} y={116} s={0.86} />
      <MenschG id={1} x={122} y={214} s={0.72} haltung="zieht" /><Zeiger x={92} y={86} s={1.05} dreh={180} />
    </Szene>,
    <Szene nr="m3"><Tunnel />
      <Fangkreis x={52} y={196} r={64} /><AlienArm x={52} y={112} s={0.86} laenge={220} />
      <Schuh x={180} y={206} b={132} h={74} drin /><MenschG id={1} x={164} y={202} s={0.42} miene="ruhig" />
      <MenschG id={0} x={132} y={284} s={0.4} haltung="zieht" /><Zeiger x={274} y={176} s={0.8} />
    </Szene>,
    <Szene nr="m4"><Boden />
      <AlienArm x={62} y={250} s={0.95} laenge={260} /><Schall x={150} y={268} h={190} /><MenschG id={2} x={206} y={268} s={0.9} miene="ruhig" /><Ente x={276} y={270} s={0.85} />
    </Szene>,
    <Szene nr="m5"><Garten x={186} y={262} b={140} h={262} /><Platte x={-10} y={284} b={196} t={62} dicke={30} />
      <Wand x={186} y={262} h={280} b={34} loch={120} /><Klappe x={186} y={262} auf={0.45} loch={120} /><Fluchtschild x={122} y={126} s={0.95} />
      <WerkzeugG art="schraubenzieher" x={56} y={92} s={1.7} /><MenschG id={0} x={104} y={264} s={0.86} haltung="zieht" /><Zeiger x={290} y={196} s={1.05} dreh={-90} />
    </Szene>,
  ],
  alien: [
    <Szene nr="a1"><Boden /><AlienArm x={62} y={250} s={0.95} laenge={260} /><Schall x={168} y={268} h={190} /><Echo x={246} y={270} farbe={MENSCHFARBE[2]} /><MenschG id={2} x={246} y={268} s={0.88} haltung="zieht" miene="erschrocken" /></Szene>,
    <Szene nr="a2"><Boden /><Fangkreis x={92} y={266} r={82} /><MenschG id={0} x={98} y={262} s={0.72} haltung="jubelt" miene="erschrocken" /><AlienArm x={92} y={150} s={0.86} laenge={260} />
      <Karton x={246} y={278} b={132} h={70} tief={30}><MenschG id={2} x={0} y={-16} s={0.62} miene="ruhig" /></Karton><Zeiger x={246} y={148} s={0.9} /></Szene>,
    <Szene nr="a3"><Boden /><Risse x={160} y={264} s={1.05} /><Truemmer x={160} y={258} s={0.95} /><AlienArm x={160} y={224} s={1.15} laenge={260} faust />
      <Liegt id={1} x={112} y={266} s={0.66} /><Liegt id={0} x={208} y={266} s={0.66} spiegel /></Szene>,
    <Szene nr="a4"><Boden /><path d="M0 0H320V300H0Z" fill={FARBE.tinte} fillOpacity="0.42" />
      <circle cx="206" cy="134" r="76" fill={FARBE.senf} fillOpacity="0.5" /><Lichtschalter x={206} y={134} s={1.5} an={false} /><AlienArm x={104} y={196} s={1} laenge={260} /><Tipp x={206} y={134} s={0.9} /></Szene>,
    <Szene nr="a5"><Garten x={-4} y={236} b={328} h={236} /><Gartentor />
      <MenschG id={0} x={176} y={272} s={0.8} haltung="zieht" miene="erschrocken" /><AlienArm x={84} y={222} s={0.95} laenge={260} /></Szene>,
  ],
};
