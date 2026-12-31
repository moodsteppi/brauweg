/** Das Titelbild: das Haus der Fangjagd von schräg oben, dahinter das Alien. Es greift nach einer mit Schlüssel, eine sitzt im Schuhkarton, einer versteckt sich hinterm Sofa, einer ist durchs Gartentor entwischt. */
import type { ReactNode } from 'react';

import { Karton } from '../../jagd/oberflaeche/Kulisse';
import { AlienG, MenschG } from './Figuren';
import { ArmHinten, ArmVorn, Busch, Garage, Gartentor, Haus, Klammerhand, Landschaft, Lider, Renner, Schluessel, Schulter, Weg, Zaun } from './Titelszene';

/** Vorlage des Titelbilds: public/schuhkarton/titel.svg ist diese Zeichnung, mit renderToStaticMarkup geschrieben (rahmen.test.tsx hält beide gleich). Ohne Text, das Wichtige steht in der Mitte und übersteht jeden Zuschnitt. `insel`: Die Landschaft endet in einem weichen Rand, statt am Bildrand abzubrechen. */
export function Titelbild({ insel }: { insel?: boolean }): ReactNode {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" {...(insel ? { className: 'sk-bild', 'aria-hidden': true } : {})}>
      <Landschaft insel={insel} />
      <Weg />
      <Schulter /><ArmHinten />
      <AlienG x={290} y={156} s={1.25} laune="froh" blick={[8, 9]} /><Lider x={290} y={156} s={1.25} />
      <Haus>
        <Karton x={324} y={422} b={98} h={40} tief={26}><MenschG id={2} x={0} y={-14} s={0.58} haltung="jubelt" miene="erschrocken" /></Karton>
        <MenschG id={1} x={546} y={416} s={0.58} haltung="jubelt" miene="erschrocken" />
        <Schluessel x={522} y={346} s={0.6} dreh={24} />
      </Haus>
      <Klammerhand x={232} y={222} />
      <ArmVorn />
      <Garage />
      <Zaun x={302} y={552} n={4} />
      <Gartentor x={236} y={556} />
      <Renner x={110} y={576} s={0.86} />
      <Busch x={690} y={596} s={0.9} />
    </svg>
  );
}
