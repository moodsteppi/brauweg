// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/weltLaden.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Welt aus der Grundriss-Datei: Kollision (mit Türen und Möbeln), Häuser, Höhe (drinnen = Hausboden).
import { auspacken } from './kachelformat.js';
import { Grundrisse } from './kollision.js';
import { Haeuser } from './haeuser.js';
import { hoeheVon, type Gelaende } from './welt.js';
import { stufenHoehe, type Stufe } from './stufen.js';

export function weltAus(puffer: ArrayBuffer, gel: Gelaende, stufen: Stufe[] = []) {
  const paket = auspacken(puffer);
  const haeuser = new Haeuser(paket);
  const welt = new Grundrisse(paket, haeuser.festeKaesten());
  const draussen = (x: number, y: number) => hoeheVon(gel, x, y);
  const stufe = stufenHoehe(stufen);
  const hoehe = (x: number, y: number) => {
    const b = haeuser.bodenBei(x, y);
    if (b === b) return b;
    const d = draussen(x, y), s = stufe(x, y);
    return s > d ? s : d;
  };
  return { welt, haeuser, hoehe, draussen };
}
