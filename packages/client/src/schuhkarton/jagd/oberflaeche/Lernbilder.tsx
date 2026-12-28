/** Die fünf Bilder je Rolle in der Anleitung. Jedes zeigt eine Sache; der Satz steht darunter, im Bild steht keine Schrift. */
import type { ReactNode } from 'react';

import { FARBE, MENSCHFARBE } from '../../farben';
import { AlienArm, AlienG, MenschG } from '../../oberflaeche/rahmen/Figuren';
import { WerkzeugG } from './Bilder';
import { Echo, Ente, Fluchtschild, Garten, Glas, HAUSFARBE, Kaestchen, Klappe, Lichtschalter, Platte, Risse, Schall, Sterne, TINTE, Tisch, Truemmer, Wand, Zeiger } from './Kulisse';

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
/** Die Bahn aus dem Schlossspiel, verkleinert: Der Stift steht im Grünen. */
const Bahn = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="-112" y="-46" width="224" height="92" rx="18" fill={FARBE.creme} {...TINTE} strokeWidth="4" />
    <rect x="-94" y="-16" width="188" height="32" rx="10" fill="#d8c49b" {...TINTE} /><rect x="8" y="-14" width="52" height="28" rx="5" fill="#6fae4e" />
    <path d="M34 -32V32" {...TINTE} strokeWidth="13" /><path d="M34 -32V32" {...TINTE} stroke={FARBE.terrakotta} strokeWidth="7" />
  </g>
);

/** Der Boden aufgeschnitten: ein Loch mit Leiter und darunter der Gang. */
const Tunnel = (): ReactNode => (
  <g>
    <path d="M-4 150H324V304H-4Z" fill="#6d5341" {...TINTE} strokeWidth="4" />
    <path d="M36 150H92V196H330V280H36Z" fill="#33272c" {...TINTE} strokeWidth="4" />
    <path d="M-4 144H36V164H-4ZM92 144H324V164H92Z" fill={HAUSFARBE.dielen} {...TINTE} strokeWidth="4" />
    <path d="M50 126V278M78 126V278M50 146H78M50 170H78M50 194H78M50 218H78M50 242H78M50 264H78" stroke={FARBE.tinte} strokeWidth="11" strokeLinecap="round" /><path d="M50 126V278M78 126V278M50 146H78M50 170H78M50 194H78M50 218H78M50 242H78M50 264H78" stroke={FARBE.senf} strokeWidth="5" strokeLinecap="round" />
    <path d="M116 226h-26M112 248h-34M118 270h-22" stroke={FARBE.creme} strokeWidth="5" strokeLinecap="round" />
  </g>
);
/** Ein Loch in der Ziegelwand, aber es steckt voller Brocken. */
const Mauerloch = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`} {...TINTE} strokeWidth="4">
    <path d="M-58 0V-96L-40 -132L-8 -146L30 -138L54 -104L60 0Z" fill="#c98d6c" /><path d="M-40 0V-86L-22 -112L6 -120L30 -108L40 -78V0Z" fill={HAUSFARBE.loch} />
    <path d="M-52 -40H-40M-52 -74H-41M42 -36H58M41 -70H56M-16 -128V-116M16 -130V-117" />
    <path d="M-36 0L-32 -34L-8 -40L4 -22L2 0Z" fill="#d9a184" /><path d="M2 0L6 -30L30 -36L42 -14L40 0Z" fill="#cdbfa6" /><path d="M-22 -38L-14 -68L12 -70L20 -34L4 -26Z" fill="#b9775a" />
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
    <Szene nr="m1"><Boden />
      <MenschG id={0} x={84} y={270} s={0.8} haltung="zieht" /><Kaestchen x={214} y={268} s={1.1} auf /><Bahn x={132} y={78} />
    </Szene>,
    <Szene nr="m2">
      <Tunnel /><MenschG id={1} x={196} y={274} s={0.62} haltung="zieht" /><AlienArm x={218} y={140} s={0.86} laenge={220} />
    </Szene>,
    <Szene nr="m3"><Boden />
      <AlienArm x={62} y={250} s={0.95} laenge={260} /><Schall x={150} y={268} h={190} /><MenschG id={2} x={206} y={268} s={0.9} miene="ruhig" /><Ente x={276} y={270} s={0.85} />
    </Szene>,
    <Szene nr="m4"><Boden />
      <Mauerloch x={226} y={262} /><Fluchtschild x={226} y={62} s={1.05} />
      <MenschG id={2} x={84} y={268} s={0.86} haltung="zieht" /><WerkzeugG art="spitzhacke" x={122} y={96} s={2.1} />
    </Szene>,
    <Szene nr="m5"><Garten x={186} y={262} b={140} h={262} /><Platte x={-10} y={284} b={196} t={62} dicke={30} />
      <Wand x={186} y={262} h={280} b={34} loch={120} /><Klappe x={186} y={262} auf={0.45} loch={120} /><Fluchtschild x={106} y={98} s={0.95} />
      <MenschG id={0} x={112} y={264} s={0.86} haltung="zieht" /><Zeiger x={290} y={196} s={1.05} dreh={-90} />
    </Szene>,
  ],
  alien: [
    <Szene nr="a1"><Boden /><AlienArm x={62} y={250} s={0.95} laenge={260} /><Schall x={168} y={268} h={190} /><Echo x={246} y={270} farbe={MENSCHFARBE[1]} /><MenschG id={1} x={246} y={268} s={0.88} haltung="zieht" miene="erschrocken" /></Szene>,
    <Szene nr="a2"><Boden /><MenschG id={0} x={160} y={156} s={0.72} haltung="jubelt" miene="erschrocken" /><AlienArm x={160} y={62} s={0.72} laenge={200} />
      <Glas x={160} y={270} b={160} h={104} /><Tipp x={160} y={226} s={0.62} /></Szene>,
    <Szene nr="a3"><Boden /><Risse x={160} y={264} s={1.05} /><Truemmer x={160} y={258} s={0.95} /><AlienArm x={160} y={224} s={1.15} laenge={260} faust />
      <Liegt id={1} x={112} y={266} s={0.66} /><Liegt id={0} x={208} y={266} s={0.66} spiegel /></Szene>,
    <Szene nr="a4"><Boden /><path d="M0 0H320V300H0Z" fill={FARBE.tinte} fillOpacity="0.42" />
      <circle cx="206" cy="134" r="76" fill={FARBE.senf} fillOpacity="0.5" /><Lichtschalter x={206} y={134} s={1.5} an={false} /><AlienArm x={104} y={196} s={1} laenge={260} /><Tipp x={206} y={134} s={0.9} /></Szene>,
    <Szene nr="a5"><Garten x={-4} y={236} b={328} h={236} /><Gartentor />
      <MenschG id={0} x={176} y={272} s={0.8} haltung="zieht" miene="erschrocken" /><AlienArm x={84} y={222} s={0.95} laenge={260} /></Szene>,
  ],
};
