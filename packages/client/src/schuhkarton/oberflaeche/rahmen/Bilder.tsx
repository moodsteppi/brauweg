/** Das Titelbild: ein aufgeschnittenes Haus, darüber das Alien. Eine sitzt im Schuhkarton, eine quetscht sich durchs Loch, einer ist draußen. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';
import { Fluchtschild, HAUSFARBE, Karton, Tisch, Wand } from '../../jagd/oberflaeche/Kulisse';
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
      <AlienG x={262} y={150} s={1.25} laune="suchend" blick={[8, 10]} />
      <path d="M96 222L132 172H560L596 222Z" fill={FARBE.terrakotta} {...STRICH} strokeWidth="6" />
      <path d="M150 197H544M128 222L160 172M216 222L236 172M304 222L312 172M392 222L386 172M480 222L462 172M566 222L536 172" fill="none" stroke={FARBE.tinte} strokeWidth="3" opacity="0.45" />
      <path d="M116 222H352V520H116Z" fill={HAUSFARBE.tapete} {...STRICH} /><path d="M352 222H576V520H352Z" fill={HAUSFARBE.tapete2} {...STRICH} />
      <path d="M152 225V476M208 225V476M264 225V476M318 225V476" stroke={HAUSFARBE.streifen} strokeWidth="16" /><path d="M392 225V476M448 225V476M504 225V476M546 225V476" stroke={HAUSFARBE.streifen2} strokeWidth="16" />
      <path d="M116 476H576V520H116Z" fill={HAUSFARBE.dielen} {...STRICH} />
      <Tisch x={484} y={504} b={150} h={104} />
      <Karton x={194} y={510} b={142} h={62} tief={30}><MenschG id={2} x={0} y={-12} s={0.72} haltung="jubelt" miene="erschrocken" /></Karton>
      <Wand x={352} y={516} h={294} b={28} loch={132} />
      <MenschG id={1} x={398} y={512} s={0.76} haltung="zieht" />
      <AlienArm x={300} y={398} s={1.05} laenge={260} />
      <Wand x={576} y={516} h={294} b={28} loch={126} /><Fluchtschild x={520} y={344} s={0.8} />
      <path d="M96 520H596V552H96Z" fill={HAUSFARBE.kante} {...STRICH} strokeWidth="6" /><path d="M114 536H580" fill="none" stroke={HAUSFARBE.dunkel} strokeWidth="4" strokeDasharray="10 8" />
      <path d="M598 552V522Q640 496 690 510T760 500V552Z" fill={HAUSFARBE.wiese} {...STRICH} />
      <MenschG id={0} x={668} y={514} s={0.92} haltung="jubelt" />
    </svg>
  );
}
