/** Die fünf Bilder je Rolle in der Anleitung. Jedes zeigt eine Sache; der Satz steht darunter, im Bild steht keine Schrift. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';
import { AlienArm, AlienG, MenschG } from '../../oberflaeche/rahmen/Figuren';
import { RufG } from './Bilder';
import { Bett, Fluchtschild, Fortschritt, Garten, Glas, HAUSFARBE, Klappe, Platte, TINTE, Wand, Wellen, Zeiger } from './Kulisse';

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

export const LERNBILDER: Record<'mensch' | 'alien', readonly ReactNode[]> = {
  mensch: [
    <Szene nr="m1"><rect x="190" width="140" height="300" fill={HAUSFARBE.tapete2} /><Boden />
      <Wand x={190} y={262} h={280} b={34} loch={132} /><MenschG id={0} x={112} y={264} s={0.95} haltung="zieht" /><Zeiger x={252} y={196} s={1.1} dreh={-90} />
    </Szene>,
    <Szene nr="m2"><Boden />
      <Wellen x={232} y={252} s={0.92} /><MenschG id={1} x={232} y={262} s={0.8} haltung="jubelt" miene="erschrocken" />
      <MenschG id={0} x={82} y={262} s={0.8} miene="ruhig" /><AlienArm x={232} y={104} s={0.85} laenge={260} />
    </Szene>,
    <Szene nr="m3"><Boden />
      <Bett x={160} y={262} b={236} h={112}><MenschG id={2} x={-36} y={-2} s={0.62} miene="ruhig" /><MenschG id={0} x={42} y={2} s={0.62} miene="ruhig" /></Bett>
      <AlienArm x={176} y={86} s={0.75} laenge={260} />
    </Szene>,
    <Szene nr="m4"><Boden />
      <Glas x={206} y={258} b={150} h={180} dreh={14}><MenschG id={1} x={0} y={-8} s={0.82} haltung="jubelt" /></Glas>
      <MenschG id={0} x={76} y={270} s={0.92} haltung="zieht" />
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
      <Bett x={112} y={264} b={176} h={84} /><g transform="rotate(38 252 226)"><MenschG id={2} x={252} y={266} s={0.72} haltung="jubelt" miene="erschrocken" /></g>
      <AlienArm x={112} y={104} s={0.85} laenge={200} /><Striche x={112} y={112} /></Szene>,
    <Szene nr="a4"><Boden />
      <rect x="172" width="150" height="300" fill={FARBE.tinte} fillOpacity="0.62" /><Wand x={172} y={262} h={280} b={26} loch={0} />
      <AlienArm x={88} y={190} s={0.95} laenge={260} /><Wellen x={248} y={226} s={0.78} /></Szene>,
    <Szene nr="a5"><AlienG x={122} y={178} s={1.02} laune="suchend" blick={[11, -6]} /><RufG spiel="kessel" x={256} y={86} s={2} /></Szene>,
  ],
};
