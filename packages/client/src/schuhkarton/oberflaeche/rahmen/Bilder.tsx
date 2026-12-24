/** Das Titelbild: ein offener Schuhkarton mit zwei Ebenen, eine Hand von oben und drei, die hinauswollen. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';
import { Leiterbild, PAPPFARBE, Platte } from '../../jagd/oberflaeche/Kulisse';
import { AlienArm, AlienG, MenschG } from './Figuren';

const STRICH = { stroke: FARBE.tinte, strokeWidth: 5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** Vorlage des Titelbilds: public/schuhkarton/titel.svg ist diese Zeichnung, mit renderToStaticMarkup geschrieben (rahmen.test.tsx hält beide gleich). Ohne Text, das Wichtige steht in der Mitte und übersteht jeden Zuschnitt. `insel`: Der Tisch hat eigene Kanten, statt am Bildrand zu enden. */
export function Titelbild({ insel }: { insel?: boolean }): ReactNode {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" {...(insel ? { className: 'sk-bild', 'aria-hidden': true } : {})}>
      {insel ? (
        <>
          <path d="M10 572H790V592H10Z" fill="#46798a" {...STRICH} />
          <path d="M64 452H736L790 574H10Z" fill={FARBE.blaugrau} {...STRICH} />
        </>
      ) : (
        <>
          <rect width="800" height="600" fill={FARBE.papier} />
          <path d="M-10 452H810V610H-10Z" fill={FARBE.blaugrau} {...STRICH} />
        </>
      )}
      <AlienG x={350} y={166} s={1.3} laune="suchend" blick={[8, 10]} />
      <path d="M130 238L52 296L78 340L150 300ZM670 238L748 296L722 340L650 300Z" fill={PAPPFARBE.oben} {...STRICH} />
      <path d="M130 238H670V520H130Z" fill={PAPPFARBE.wand} {...STRICH} strokeWidth="6" />
      <path d="M170 244V516M230 244V516M290 244V516M350 244V516M410 244V516M470 244V516M530 244V516M590 244V516M640 244V516" stroke={PAPPFARBE.welle} strokeWidth="16" />
      <path d="M130 238H670" {...STRICH} stroke={PAPPFARBE.kante} strokeWidth="14" />
      <path d="M130 231H670M130 245H670" {...STRICH} strokeWidth="3" />
      <Platte x={133} y={372} b={250} t={22} dicke={16} />
      <Platte x={133} y={516} b={534} t={40} dicke={8} />
      <Leiterbild x={176} y={360} h={138} b={50} />
      <Leiterbild x={430} y={502} h={250} b={58} />
      <MenschG id={0} x={226} y={238} s={0.84} haltung="jubelt" />
      <MenschG id={1} x={430} y={448} s={0.84} haltung="jubelt" miene="erschrocken" />
      <path d="M212 404H376V420H212Z" fill="#d9a86c" {...STRICH} strokeWidth="4" />
      <MenschG id={2} x={294} y={506} s={0.84} haltung="traegt" />
      <AlienArm x={540} y={372} s={1.35} laenge={420} />
      <path d="M116 520H684V556H116Z" fill={PAPPFARBE.kante} {...STRICH} strokeWidth="6" />
      <path d="M134 538H666" fill="none" stroke={PAPPFARBE.dunkel} strokeWidth="4" strokeDasharray="10 8" />
    </svg>
  );
}
