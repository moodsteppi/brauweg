/** Die fünf Bilder je Rolle in der Anleitung. Jedes zeigt eine Sache; der Satz steht darunter, im Bild steht keine Schrift. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';
import { AlienArm, AlienG, MenschG } from '../../oberflaeche/rahmen/Figuren';
import { RufG } from './Bilder';
import { Busch, Fluchtschild, Fortschritt, Garten, Glas, HAUSFARBE, Kaestchen, Klappe, Platte, Spuren, TINTE, Tisch, Wand, Wellen, Zeiger } from './Kulisse';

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

export const LERNBILDER: Record<'mensch' | 'alien', readonly ReactNode[]> = {
  mensch: [
    <Szene nr="m1"><Boden />
      <MenschG id={0} x={88} y={266} s={0.95} /><Kaestchen x={224} y={266} s={1.25} auf />
    </Szene>,
    <Szene nr="m2"><Boden />
      <MenschG id={1} x={84} y={270} s={0.8} haltung="zieht" /><Kaestchen x={214} y={268} s={1.1} /><Bahn x={160} y={82} />
    </Szene>,
    <Szene nr="m3"><Boden />
      <Tisch x={104} y={266} b={172} h={136}><MenschG id={2} x={0} y={-2} s={0.82} miene="ruhig" /></Tisch>
      <Busch x={250} y={268} s={0.95} /><AlienArm x={112} y={96} s={0.75} laenge={260} />
    </Szene>,
    <Szene nr="m4"><Platte x={-10} y={284} b={340} t={92} dicke={30} />
      <path d="M-10 212Q40 194 96 204T206 200T330 210V282H-10Z" fill="#f4f8f8" {...TINTE} />
      <Spuren x={24} y={246} n={5} schritt={36} /><MenschG id={0} x={222} y={256} s={0.88} miene="erschrocken" />
    </Szene>,
    <Szene nr="m5"><Garten x={186} y={262} b={140} h={262} /><Platte x={-10} y={284} b={196} t={62} dicke={30} />
      <Wand x={186} y={262} h={280} b={34} loch={120} /><Klappe x={186} y={262} auf={0.45} loch={120} /><Fluchtschild x={106} y={98} s={0.95} />
      <MenschG id={0} x={112} y={264} s={0.86} haltung="zieht" /><Zeiger x={290} y={196} s={1.05} dreh={-90} />
    </Szene>,
  ],
  alien: [
    <Szene nr="a1"><Boden /><MenschG id={0} x={160} y={268} s={0.95} miene="erschrocken" /><AlienArm x={160} y={150} s={1} laenge={260} /><Fortschritt x={160} y={196} r={86} stand={0.7} /></Szene>,
    <Szene nr="a2"><Boden /><MenschG id={0} x={192} y={156} s={0.72} haltung="jubelt" miene="erschrocken" /><AlienArm x={192} y={62} s={0.72} laenge={200} />
      <Glas x={192} y={270} b={150} h={104} /><Zeiger x={66} y={214} s={1.2} /></Szene>,
    <Szene nr="a3"><Boden />
      <MenschG id={2} x={160} y={270} s={0.82} haltung="jubelt" miene="erschrocken" />
      <Tisch x={160} y={186} b={196} h={96} schatten={false} /><AlienArm x={160} y={100} s={0.85} laenge={200} /><Striche x={160} y={128} /></Szene>,
    <Szene nr="a4"><Platte x={-10} y={284} b={340} t={92} dicke={30} />
      <path d="M-10 212Q40 194 96 204T206 200T330 210V282H-10Z" fill="#f4f8f8" {...TINTE} /><Spuren x={150} y={246} n={5} schritt={34} />
      <path d="M0 0H320V300H0ZM96 74a92 118 0 1 0 0.1 0Z" fillRule="evenodd" fill={FARBE.tinte} fillOpacity="0.55" />
      <AlienArm x={96} y={196} s={0.9} laenge={260} /><Wellen x={262} y={150} s={0.7} /></Szene>,
    <Szene nr="a5"><AlienG x={122} y={178} s={1.02} laune="suchend" blick={[11, -6]} /><RufG spiel="kessel" x={256} y={86} s={2} /></Szene>,
  ],
};
