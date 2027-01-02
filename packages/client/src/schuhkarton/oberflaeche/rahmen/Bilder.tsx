/** Das Titelbild: das Haus der Fangjagd von schräg oben, dahinter das Alien. Es greift nach einer mit Schlüssel, eine sitzt im Schuhkarton, einer versteckt sich hinterm Sofa, eine fährt in der Badewanne Boot, einer läuft zum Gartentor. */
import type { ReactNode } from 'react';

import { Karton } from '../../jagd/oberflaeche/Kulisse';
import { AlienG, MenschG } from './Figuren';
import { Bad } from './Titelbad';
import { ArmHinten, ArmVorn, Busch, Garage, Gartentor, Haus, Klammerhand, Landschaft, Lider, Renner, Schluessel, Schulter, Weg, Zaun } from './Titelszene';
import { Terrarien } from './Titelterrarien';

/** Vorlage des Titelbilds: public/schuhkarton/titel.svg ist diese Zeichnung, mit renderToStaticMarkup geschrieben (rahmen.test.tsx hält beide gleich). Ohne Text, das Wichtige steht in der Mitte: Quadratisch zugeschnitten bleibt das ganze Haus samt Alien, in 16:9 gehen nur Fühler und vorderer Saum verloren. `insel`: Die Landschaft endet in einem weichen Rand, statt am Bildrand abzubrechen. */
export function Titelbild({ insel }: { insel?: boolean }): ReactNode {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" {...(insel ? { className: 'sk-bild', 'aria-hidden': true } : {})}>
      <Landschaft insel={insel} />
      <Weg />
      {/* So groß und so gelegt, dass Alien, Haus und Garage ganz in die quadratische Kachel im Verzeichnis passen: Mit ihrem Rahmen zeigt sie nur x 135 bis 665 und erst ab y 30. Tor und Läufer stehen links daneben. */}
      <g transform="translate(72 56) scale(.81)">
        <Schulter /><ArmHinten />
        <AlienG x={290} y={159} s={1.2} laune="froh" blick={[8, 9]} /><Lider x={290} y={159} s={1.2} />
        <Haus>
          <Karton x={324} y={422} b={98} h={40} tief={26}><MenschG id={2} x={0} y={-14} s={0.58} haltung="jubelt" miene="erschrocken" /></Karton>
          <MenschG id={1} x={546} y={416} s={0.58} haltung="jubelt" miene="erschrocken" />
          <Schluessel x={522} y={346} s={0.6} dreh={24} />
        </Haus>
        <Klammerhand x={232} y={222} />
        <Garage />
        <ArmVorn />
        <Bad />
        <Terrarien />
      </g>
      <Zaun x={121} y={434} n={3} />
      <Gartentor x={74} y={440} s={0.7} />
      <Renner x={80} y={528} s={0.76} />
      <Busch x={690} y={596} s={0.9} />
    </svg>
  );
}
