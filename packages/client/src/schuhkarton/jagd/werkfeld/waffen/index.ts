/** Welche Waffe im Werkfeld wie aussieht. */
import { samenort } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/dornen';
import { lueckenort } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/biber';
import { harzstelle } from '@brauweg/schuhkarton-kern/jagd/spiele/waffen/harz';
import type { BiberAufgabe, DornenAufgabe, HarzAufgabe, WaffenArt, Waffenaufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { frostbau } from './frost';
import type { Waffenbau } from './gemeinsam';
import { harpunenbau } from './harpune';
import { kaugummibau } from './kaugummi';
import { magnetbau } from './magnet';
import { naglerbau } from './nagler';
import { netzbau } from './netz';
import { pfropfenbau } from './pfropfen';
import { schaumbau } from './schaum';
import { schweissbau } from './schweiss';
import { schlicht } from './schlicht';
import { schwerkraftbau } from './schwerkraft';

const BAU = { magnet: magnetbau, frost: frostbau, nagler: naglerbau, schweiss: schweissbau, schaum: schaumbau, netz: netzbau, pfropfen: pfropfenbau, schwerkraft: schwerkraftbau, harpune: harpunenbau, kaugummi: kaugummibau, harz: schlicht<HarzAufgabe>((a) => (a.drin < a.reihe.length ? harzstelle(a.reihe[a.drin]!) : null)), dornen: schlicht<DornenAufgabe>(samenort), biber: schlicht<BiberAufgabe>((a, zeit) => (a.fest < a.reihen.length ? lueckenort(a, a.fest, zeit + SPIEL.biber.flug) : null)) };
/** Der Rahmen (minispiele/Waffe.tsx) kennt weder die Teile noch die genaue Aufgabe; beides gehört zusammen, weil beides nach derselben Art ausgesucht ist. */
export const waffenbau = (art: WaffenArt): Waffenbau<Waffenaufgabe, unknown> => BAU[art] as unknown as Waffenbau<Waffenaufgabe, unknown>;
export { frostpunkt } from './frost';
export { aufFeld, ausFeld, baueWaffe, haltung, strahle, type Feldort, type Schussbild } from './gemeinsam';
