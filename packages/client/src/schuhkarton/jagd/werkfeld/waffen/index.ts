/** Welche Waffe im Werkfeld wie aussieht. */
import type { WaffenArt, Waffenaufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';

import { algenbau } from './algen';
import { fadenbau } from './faden';
import { biberbau } from './biber';
import { dornenbau } from './dornen';
import { frostbau } from './frost';
import type { Waffenbau } from './gemeinsam';
import { harpunenbau } from './harpune';
import { harzbau } from './harz';
import { kaugummibau } from './kaugummi';
import { magnetbau } from './magnet';
import { naglerbau } from './nagler';
import { netzbau } from './netz';
import { pfropfenbau } from './pfropfen';
import { schaumbau } from './schaum';
import { schweissbau } from './schweiss';
import { schwerkraftbau } from './schwerkraft';

const BAU = { magnet: magnetbau, frost: frostbau, nagler: naglerbau, schweiss: schweissbau, schaum: schaumbau, netz: netzbau, pfropfen: pfropfenbau, schwerkraft: schwerkraftbau, harpune: harpunenbau, kaugummi: kaugummibau, harz: harzbau, dornen: dornenbau, biber: biberbau, algen: algenbau, faden: fadenbau };
/** Der Rahmen (minispiele/Waffe.tsx) kennt weder die Teile noch die genaue Aufgabe; beides gehört zusammen, weil beides nach derselben Art ausgesucht ist. */
export const waffenbau = (art: WaffenArt): Waffenbau<Waffenaufgabe, unknown> => BAU[art] as unknown as Waffenbau<Waffenaufgabe, unknown>;
export { frostpunkt } from './frost';
export { aufFeld, ausFeld, baueWaffe, haltung, strahle, type Feldort, type Schussbild } from './gemeinsam';
