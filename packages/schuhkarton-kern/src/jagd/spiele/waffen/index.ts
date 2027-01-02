/**
 * Die vierzehn Spiele, mit denen das Alien einen Ausgang wieder zumacht. Bedient werden alle gleich, damit niemand vierzehnmal neu lernt: eine Stelle im Feld anzielen und schießen
 * (Waffenzug). Nur was dabei geschieht, ist bei jedem anders. Wann eines beginnt und was danach mit dem Ausgang ist, steht in pflicht.ts und waffen.ts.
 */
import { algen } from './algen.js';
import { faden } from './faden.js';
import { biber } from './biber.js';
import { dornen } from './dornen.js';
import { frost } from './frost.js';
import { harpune } from './harpune.js';
import { harz } from './harz.js';
import { kaugummi } from './kaugummi.js';
import { magnet } from './magnet.js';
import { nagler } from './nagler.js';
import { netz } from './netz.js';
import { pfropfen } from './pfropfen.js';
import { schaum } from './schaum.js';
import { schweiss } from './schweiss.js';
import { schwerkraft } from './schwerkraft.js';

export const waffenspiele = { magnet, frost, nagler, schweiss, schaum, netz, pfropfen, schwerkraft, harpune, kaugummi, harz, dornen, biber, algen, faden };
