/** Die fünf Bilder je Rolle in der Anleitung. Jedes zeigt eine Sache; der Satz steht darunter, im Bild steht keine Schrift. */
import type { ReactNode } from 'react';

import { FARBE, MENSCHFARBE } from '../../farben';
import { AlienArm, AlienG, MenschG } from '../../oberflaeche/rahmen/Figuren';
import { PannenG } from './Bilder';
import { Echo, Fluchtschild, Garten, Glas, HAUSFARBE, Kaestchen, Klappe, Platte, Risse, Schall, Sterne, TINTE, Tisch, Truemmer, Wand, Zeiger } from './Kulisse';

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
    <Szene nr="m2"><rect x="160" width="160" height="300" fill={HAUSFARBE.tapete2} /><path d="M190 0V300M250 0V300M310 0V300" stroke={HAUSFARBE.streifen2} strokeWidth="14" /><Boden />
      <Wand x={176} y={262} h={280} b={36} loch={122} /><MenschG id={1} x={238} y={266} s={0.84} haltung="zieht" /><AlienArm x={84} y={224} s={0.95} laenge={260} />
    </Szene>,
    <Szene nr="m3"><Boden />
      <AlienArm x={62} y={250} s={0.95} laenge={260} /><Schall x={176} y={268} h={190} /><MenschG id={2} x={244} y={268} s={0.95} miene="ruhig" />
    </Szene>,
    <Szene nr="m4"><Boden />
      <AlienG x={108} y={112} s={0.86} laune="suchend" blick={[12, 2]} /><PannenG spiel="kabel" x={256} y={70} s={1.9} />
      <MenschG id={0} x={150} y={268} s={0.66} haltung="zieht" /><MenschG id={2} x={226} y={268} s={0.66} haltung="zieht" />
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
    <Szene nr="a3"><Boden />
      <MenschG id={2} x={160} y={270} s={0.82} haltung="jubelt" miene="erschrocken" />
      <Tisch x={160} y={186} b={196} h={96} schatten={false} /><AlienArm x={160} y={100} s={0.85} laenge={200} /><Striche x={160} y={128} /></Szene>,
    <Szene nr="a4"><Boden /><Risse x={160} y={264} s={1.05} /><Truemmer x={160} y={258} s={0.95} /><AlienArm x={160} y={224} s={1.15} laenge={260} faust />
      <Liegt id={1} x={112} y={266} s={0.66} /><Liegt id={0} x={208} y={266} s={0.66} spiegel /></Szene>,
    <Szene nr="a5"><path d="M0 0H320V300H0Z" fill={FARBE.tinte} fillOpacity="0.45" /><AlienG x={116} y={178} s={0.98} laune="suchend" blick={[11, -6]} /><PannenG spiel="kabel" x={254} y={86} s={2} /></Szene>,
  ],
};
