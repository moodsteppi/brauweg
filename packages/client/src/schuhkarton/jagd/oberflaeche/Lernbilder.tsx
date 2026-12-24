/** Die fünf Bilder je Rolle in der Anleitung. Jedes zeigt eine Sache; der Satz steht darunter, im Bild steht keine Schrift. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';
import { AlienArm, AlienG, MenschG } from '../../oberflaeche/rahmen/Figuren';
import { RufG, TeilG } from './Bilder';
import { Dach, Fortschritt, Glas, Leiterbild, PAPPFARBE, Platte, TINTE, Zeiger } from './Kulisse';

const Szene = ({ nr, children }: { nr: string; children: ReactNode }): ReactNode => (
  <svg className="sk-figur" viewBox="0 0 320 300" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <defs><clipPath id={`skj-szene-${nr}`}><rect x="2" y="2" width="316" height="296" rx="24" /></clipPath></defs>
    <g clipPath={`url(#skj-szene-${nr})`}>
      <rect width="320" height="300" fill={PAPPFARBE.wand} />
      <path d="M40 0V300M100 0V300M160 0V300M220 0V300M280 0V300" stroke={PAPPFARBE.welle} strokeWidth="14" />
      {children}
    </g>
    <rect x="2" y="2" width="316" height="296" rx="24" fill="none" {...TINTE} />
  </svg>
);
const Boden = (): ReactNode => <Platte x={-10} y={284} b={340} t={62} dicke={30} />;
const Striche = ({ x, y }: { x: number; y: number }): ReactNode => <path d={`M${x - 74} ${y - 6}l-22 -12M${x - 70} ${y - 34}l-16 -22M${x + 74} ${y - 6}l22 -12M${x + 70} ${y - 34}l16 -22`} {...TINTE} strokeWidth="6" fill="none" />;

export const LERNBILDER: Record<'mensch' | 'alien', readonly ReactNode[]> = {
  mensch: [
    <Szene nr="m1"><Boden />
      <TeilG art="brett" x={126} y={92} s={2.5} /><MenschG id={0} x={126} y={262} s={1.05} haltung="traegt" />
      <TeilG art="klebeband" x={236} y={252} s={1.15} /><TeilG art="schnur" x={286} y={222} s={1.1} /><TeilG art="klammer" x={40} y={250} s={1.1} />
    </Szene>,
    <Szene nr="m2"><Boden /><Platte x={-10} y={104} b={186} t={34} />
      <Leiterbild x={126} y={254} h={176} b={66} /><MenschG id={0} x={126} y={212} s={0.88} haltung="jubelt" />
      <MenschG id={1} x={236} y={268} s={0.88} haltung="zieht" spiegel /><Zeiger x={236} y={24} s={1.1} dreh={180} />
    </Szene>,
    <Szene nr="m3"><Boden />
      <path d="M44 150H276V262H44Z" fill={FARBE.tinte} fillOpacity="0.28" />
      <MenschG id={2} x={126} y={262} s={0.72} miene="ruhig" /><MenschG id={0} x={204} y={266} s={0.72} miene="ruhig" />
      <Platte x={22} y={150} b={276} t={36} /><AlienArm x={164} y={116} s={0.8} laenge={260} />
    </Szene>,
    <Szene nr="m4"><Boden />
      <Glas x={206} y={258} b={150} h={180} dreh={14}><MenschG id={1} x={0} y={-8} s={0.82} haltung="jubelt" /></Glas>
      <MenschG id={0} x={76} y={270} s={0.92} haltung="zieht" />
    </Szene>,
    <Szene nr="m5">
      <Platte x={-10} y={218} b={230} t={34} dicke={100} />
      <MenschG id={0} x={166} y={204} s={0.92} haltung="jubelt" /><Zeiger x={296} y={206} s={1.1} dreh={-50} />
      <g opacity="0.55"><AlienArm x={52} y={70} s={0.72} laenge={200} /></g><RufG spiel="kessel" x={244} y={62} s={1.7} />
    </Szene>,
  ],
  alien: [
    <Szene nr="a1"><Boden /><MenschG id={0} x={160} y={268} s={0.95} miene="erschrocken" /><AlienArm x={160} y={150} s={1} laenge={260} /><Fortschritt x={160} y={196} r={86} stand={0.7} /></Szene>,
    <Szene nr="a2"><Boden /><MenschG id={0} x={192} y={156} s={0.72} haltung="jubelt" miene="erschrocken" /><AlienArm x={192} y={62} s={0.72} laenge={200} />
      <Glas x={192} y={270} b={150} h={104} /><Zeiger x={66} y={214} s={1.2} /></Szene>,
    <Szene nr="a3"><Boden />
      <Dach x={112} y={264} b={160} h={104} /><g transform="rotate(38 252 226)"><MenschG id={2} x={252} y={266} s={0.72} haltung="jubelt" miene="erschrocken" /></g>
      <AlienArm x={112} y={112} s={0.9} laenge={200} /><Striche x={112} y={112} /></Szene>,
    <Szene nr="a4"><Boden /><Platte x={150} y={104} b={186} t={34} />
      <g transform="rotate(-13 178 254)"><Leiterbild x={178} y={254} h={176} b={66} /></g><AlienArm x={146} y={134} s={0.95} laenge={260} />
      <MenschG id={1} x={262} y={90} s={0.5} miene="erschrocken" /></Szene>,
    <Szene nr="a5"><AlienG x={122} y={178} s={1.02} laune="suchend" blick={[11, -6]} /><RufG spiel="kessel" x={256} y={86} s={2} /></Szene>,
  ],
};
