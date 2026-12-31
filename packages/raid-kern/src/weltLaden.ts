// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/weltLaden.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Welt aus der Grundriss-Datei: Kollision (mit Türen und Möbeln), Häuser, Höhe (drinnen = Hausboden).
import { auspacken } from './kachelformat.js';
import { Grundrisse, type KollKasten } from './kollision.js';
import { Haeuser } from './haeuser.js';
import { hoeheVon, type Gelaende } from './welt.js';
import { stufenHoehe, type Stufe } from './stufen.js';
import { wallStufenBegehbar } from './wallstufen.js';
import type { Strasse } from './wegnetz.js';
import { feuertonnenOrte } from './feuertonnen.js';
import { autosAufstellen, kulissenFinden } from './parkplaetze.js';
import { FORMEN } from './fahrzeuge.js';
import { autoMasse, GEGENSTAND, gegenstaendeFinden } from './rammen.js';

/** strassen: wenn gegeben, stehen die Feuertonnen (feuertonnen.ts) als feste Kästen in der Kollision */
export function weltAus(puffer: ArrayBuffer, gel: Gelaende, stufen: Stufe[] = [], strassen?: Strasse[]) {
  const paket = auspacken(puffer);
  const haeuser = new Haeuser(paket);
  const tonnen = strassen ? feuertonnenOrte(strassen, (x, y) => haeuser.bei(x, y) >= 0) : [];
  // 23.12. (Ladezeit): dieselben Kästen in derselben Reihenfolge wie [...haeuser.festeKaesten(), ...Tonnen], aber nur mit den Feldern,
  // die Grundrisse liest (KollKasten) – ohne Generator und ohne Kopie aller Möbelfelder
  const kaesten: KollKasten[] = [];
  for (let h = 0; h < haeuser.anzahl; h++) {
    const boden = haeuser.boden[h];
    for (const k of haeuser.einrichtung(h).kaesten) if (k.fest) kaesten.push({ x: k.x, y: k.y, ux: k.ux, uy: k.uy, w: k.w, t: k.t, boden, h: k.h });
  }
  for (const [x, y] of tonnen) kaesten.push({ x, y, ux: 1, uy: 0, w: 0.8, t: 0.8, boden: hoeheVon(gel, x, y), h: 0.95 });
  const kulisse = kulissenFinden(paket); // eingebackene Autos raus, echte rein (parkplaetze.ts)
  const moebel = gegenstaendeFinden(paket, kulisse.ringe); // Laternen, Bänke, Eimer: umfahrbare Kästen statt Wände (rammen.ts)
  const welt = new Grundrisse(paket, kaesten, new Set([...kulisse.ringe, ...moebel.ringe]));
  const draussen = (x: number, y: number) => hoeheVon(gel, x, y);
  const stufe = stufenHoehe([...stufen, ...wallStufenBegehbar(gel, draussen)]); // Wall-Treppen begehbar (13.12.)
  const hoehe = (x: number, y: number) => {
    const b = haeuser.bodenBei(x, y);
    if (b === b) return b;
    const d = draussen(x, y), s = stufe(x, y);
    return s > d ? s : d;
  };
  welt.gegenstaende = moebel.liste; moebel.liste.forEach((_, i) => welt.gegenstandFest(GEGENSTAND + i, i)); // vor den Autos: die weichen ihnen aus
  const autos = autosAufstellen(kulisse.autos, welt, hoehe, strassen);
  autos.forEach((a, id) => { const f = FORMEN[a.form]; welt.autoFest(id, a.x, a.y, a.z, a.kurs, f.lang, f.breit, f.hoch); welt.autoMassen.set(id, autoMasse(a.form)); if (a.kaputt) welt.autoFelge.add(id); });
  welt.autoPlaetze = autos;
  return { welt, haeuser, hoehe, draussen, tonnen, autos, kulissenAutos: kulisse.autos };
}
