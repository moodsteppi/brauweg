import { FLIEGERWEG, STATIONEN, WAFFE_FUER } from '../src/jagd/arena.js';
import type { Runde } from '../src/jagd/runde.js';
import { oesenort, oeseNach } from '../src/jagd/spiele/waffen/faden.js';
import { sporenziel } from '../src/jagd/spiele/waffen/algen.js';
import { lueckenort } from '../src/jagd/spiele/waffen/biber.js';
import { eisfeld } from '../src/jagd/spiele/waffen/frost.js';
import { samenort } from '../src/jagd/spiele/waffen/dornen.js';
import { eichtakt, guckt, harzstelle } from '../src/jagd/spiele/waffen/harz.js';
import { kommtRecht } from '../src/jagd/spiele/waffen/harpune.js';
import { blase } from '../src/jagd/spiele/waffen/kaugummi.js';
import { pendel } from '../src/jagd/spiele/waffen/magnet.js';
import { eckenort } from '../src/jagd/spiele/waffen/nagler.js';
import { hakenort, vorhalt } from '../src/jagd/spiele/waffen/netz.js';
import { strom } from '../src/jagd/spiele/waffen/pfropfen.js';
import { klafft } from '../src/jagd/spiele/waffen/schaum.js';
import { nahthoehe } from '../src/jagd/spiele/waffen/schweiss.js';
import { brockenort } from '../src/jagd/spiele/waffen/schwerkraft.js';
import type { AusgangArt, WaffenArt, Waffenaufgabe, Waffenzug } from '../src/jagd/typen.js';
import { SPIEL } from '../src/jagd/werte.js';
import { ausgang, handUeber } from './jagd-hilfe.js';

/** So lange zielt ein geübter Mensch, bis er schießt. Strahlen führt er ohne Pause. */
const RUHE: Record<WaffenArt, number> = { magnet: 0.9, frost: 0, nagler: 0.8, schweiss: 0, schaum: 0.45, netz: 0.9, pfropfen: 1, schwerkraft: 0.4, harpune: 0.7, kaugummi: 0.4, harz: 0.6, dornen: 0.6, biber: 0.9, algen: 0.8, faden: 0.5 };
/** Der nächste richtige Zug, allein aus dem, was in der Sicht steht. `ruht`: So lange tat er schon nichts. */
export function waffenzug(a: Waffenaufgabe, um: number, ruht: number): Waffenzug | null {
  if (ruht < RUHE[a.art] - 1e-6 && !(a.art === 'kaugummi' && a.seit !== null)) return null;
  const auf = ({ x, y }: { x: number; y: number }): Waffenzug => ({ spiel: a.art, x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)), um });
  switch (a.art) {
    case 'magnet': return auf({ x: 0.5 - pendel(a, um), y: 0.5 });
    case 'frost': {
      // In zwei Bahnen, jede zwischen zwei Reihen: hin und auf der anderen zurück. Der Finger läuft dem Strahl ein Stück voraus.
      if (!a.strahl) return auf({ x: eisfeld(0).x, y: 0.25 });
      const { x, y } = a.strahl, oben = a.eis.slice(0, SPIEL.frost.spalten * 2).includes(null), weg = 0.3;
      if (oben) return auf({ x: Math.min(eisfeld(SPIEL.frost.spalten - 1).x, x + weg), y: 0.25 });
      return y < 0.75 ? auf({ x, y: Math.min(0.75, y + weg) }) : auf({ x: Math.max(eisfeld(0).x, x - weg), y: 0.75 });
    }
    case 'nagler': return a.drin < a.reihe.length ? auf(eckenort(a, a.reihe[a.drin]!, um)) : null;
    case 'schweiss': return auf({ x: a.weit, y: nahthoehe(a, a.weit) });
    case 'schaum': { const nr = a.loecher.findIndex((_, i) => klafft(a, i, um)); return nr < 0 ? null : auf(a.loecher[nr]!); }
    case 'netz': return a.fest < a.reihe.length ? auf(vorhalt(a, hakenort(a.reihe[a.fest]!))) : null;
    case 'pfropfen': { const { x, y } = strom(a, um); return auf({ x: 0.5 - x, y: 0.5 - y }); }
    case 'schwerkraft': { const nr = a.weg.indexOf(false); return a.haelt ? auf({ x: 0.5, y: 0.5 }) : nr < 0 ? null : auf(brockenort(a, nr, um)); }
    case 'harpune': return a.fest < a.stellen.length && kommtRecht(a, um) ? auf(a.stellen[a.fest]!) : null;
    case 'harz': return a.drin < a.reihe.length && !guckt(a, um) && eichtakt(a, um) < 0.95 ? auf(harzstelle(a.reihe[a.drin]!)) : null;
    case 'dornen': return auf(samenort(a));
    case 'faden': return a.naht < SPIEL.faden.oesen ? auf(oesenort(a, oeseNach(a.naht), um + SPIEL.faden.flug)) : null;
    case 'algen': { const p = sporenziel(a, um); return p && auf(p); }
    case 'biber': return a.fest < a.reihen.length ? auf(lueckenort(a, a.fest, um + SPIEL.biber.flug)) : null;
    case 'kaugummi': { const loch = a.loecher[a.voll.indexOf(false)]; return loch && (a.seit === null || blase(a, um) >= loch.r - 0.01) ? auf(loch) : null; }
  }
}

export type Zumachbar = AusgangArt | 'flieger';
/** Kommt hier gerade niemand mehr hinaus? Beim Weg durch die Luft ist dafür das Loch verstopft und der Käfig bleibt offen. */
export const istZu = ({ welt }: Runde, nr: number): boolean => (nr === FLIEGERWEG.nr ? welt.flieger.gummi !== null : welt.durchgaenge[nr]!.zustand !== 'offen');
/** Dieser Ausgang ist auf, und die Waffe dazu liegt an ihrem Platz. */
export function oeffne(r: Runde, art: Zumachbar): number {
  const nr = ausgang(art), s = r.welt.durchgaenge[nr]!;
  // Wie ihn die Menschen hinterlassen: das Werkzeug angesetzt, jedes Schloss auf.
  Object.assign(s, { zustand: 'offen', auf: s.riegel, drin: true, entdeckt: true, fortschritt: 0 });
  if (art === 'flieger') { const f = r.welt.flieger; f.seil ??= r.welt.zeit; f.loch ??= r.welt.zeit; f.gummi = null; }
  r.schritt();
  return nr;
}
/** Es hat die Waffe für diesen offenen Ausgang in der Hand und steht damit davor. */
export function bewaffne(r: Runde, nr: number): WaffenArt {
  const w = r.welt.waffen.find((e) => e.durchgang === nr)!;
  Object.assign(w, { lage: 'hand', seit: r.welt.zeit });
  r.welt.alien.waffe = { art: w.art, seit: r.welt.zeit };
  handUeber(r, STATIONEN[w.art]);
  return w.art;
}
export const ZU: readonly (readonly [Zumachbar, WaffenArt])[] = Object.entries(WAFFE_FUER) as [Zumachbar, WaffenArt][];
