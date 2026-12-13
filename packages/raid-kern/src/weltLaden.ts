// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/weltLaden.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Welt aus der Grundriss-Datei: Kollision (mit Türen und Möbeln), Häuser, Höhe (drinnen = Hausboden).
import { auspacken } from './kachelformat.js';
import { Grundrisse } from './kollision.js';
import { Haeuser } from './haeuser.js';
import { hoeheVon, type Gelaende } from './welt.js';
import { stufenHoehe, type Stufe } from './stufen.js';
import { wallStufenBegehbar } from './wallstufen.js';
import type { Strasse } from './wegnetz.js';
import { feuertonnenOrte } from './feuertonnen.js';

/** strassen: wenn gegeben, stehen die Feuertonnen (feuertonnen.ts) als feste Kästen in der Kollision */
export function weltAus(puffer: ArrayBuffer, gel: Gelaende, stufen: Stufe[] = [], strassen?: Strasse[]) {
  const paket = auspacken(puffer);
  const haeuser = new Haeuser(paket);
  const tonnen = strassen ? feuertonnenOrte(strassen, (x, y) => haeuser.bei(x, y) >= 0) : [];
  const welt = new Grundrisse(paket, [...haeuser.festeKaesten(),
    ...tonnen.map(([x, y]) => ({ x, y, ux: 1, uy: 0, w: 0.8, t: 0.8, boden: hoeheVon(gel, x, y), h: 0.95 }))]);
  const draussen = (x: number, y: number) => hoeheVon(gel, x, y);
  const stufe = stufenHoehe([...stufen, ...wallStufenBegehbar(gel, draussen)]); // Wall-Treppen begehbar (13.12.)
  const hoehe = (x: number, y: number) => {
    const b = haeuser.bodenBei(x, y);
    if (b === b) return b;
    const d = draussen(x, y), s = stufe(x, y);
    return s > d ? s : d;
  };
  return { welt, haeuser, hoehe, draussen, tonnen };
}
