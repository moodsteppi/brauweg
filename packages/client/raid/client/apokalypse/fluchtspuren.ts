// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/apokalypse/szenen.ts). Heißt hier anders, weil szenen.ts in diesem
// Ordner schon die gestreuten Szenen vom 23.12. sind (Kontrollstelle, Sammelstelle …); beide stehen nebeneinander.
// Fluchtspuren in der Innenstadt: fünf kleine Szenen, jede erzählt etwas anderes. Der Zufall aus flecken.ts lässt die Mitte mit Absicht
// sauber (SCHUTZ und kein Herd in befall.ts), dort sah die Stadt deshalb aus wie an einem Sonntagmorgen. Gestreuter Müll hätte das nicht
// geändert – darum steht hier jedes Ding von Hand, wo ein Mensch es hätte fallen lassen.
// Nichts davon hat Kollision. Deshalb gilt (geprüft in der Werkstatt, szenen.test.ts): was höher ist als eine Bordsteinkante, steht an einem festen
// Gegenstand (Tisch, Kübel, Laterne, Marktstand), im Laufweg liegt nur Flaches; Türen bleiben frei.
import * as THREE from 'three';
import type { UmweltKontext } from '../umwelt/typen.ts';
import { DING, ding, type Ding } from './dinge.ts';
import { aufBoden } from './flecken.ts';
import { FLACH, Packer, type Pack } from './stapel.ts';

/** Art, Ost, Nord, Drehung (Grad gegen den Uhrzeiger, 0 = Längsachse nach Osten), auch am Handy, Größe */
export type Teil = [art: number, x: number, y: number, grad: number, handy?: 0 | 1, gross?: number];
/** Bild am Boden: Feld, Ost, Nord, Drehung, Größe in m, auch am Handy, Höhe zu Breite */
export type Bild = [feld: number, x: number, y: number, grad: number, gr: number, handy?: 0 | 1, hoehe?: number];
export interface Szene { name: string; x: number; y: number; dinge: Teil[]; boden: Bild[] }
const D = DING, F = FLACH;

export const SZENEN: Szene[] = [
  { name: 'Weender Straße: Straßencafé, in Panik verlassen', x: -128.4, y: 571, // die beiden festen Tische und der Kübel stehen schon da; die Flucht ging nach Süden
    dinge: [[D.tischUm, -128.62, 572.1, 70, 1], [D.stuhl, -129.45, 571.2, 25, 1], [D.stuhl, -127.75, 570.15, 200, 1], [D.stuhl, -128.75, 570.95, 130], [D.stuhl, -127.6, 572.75, 80], [D.stuhl, -130.35, 572.9, 300], [D.stuhl, -126.3, 570.3, 340],
      [D.geschirr, -128.7, 571.55, 0, 1], [D.geschirr, -127.2, 569.5, 100], [D.schirm, -128.4, 569.3, 12, 1], [D.tafel, -130.6, 570.1, 40, 1], [D.tasche, -129.5, 568.3, 200, 1], [D.verloren, -127.5, 567.6, 30, 1], [D.verloren, -128.9, 564.6, 160], [D.geschirr, -129.7, 573.8, 220]],
    boden: [[F.fleck, -128.3, 571.3, 40, 1.5, 1], [F.fleck, -127.1, 569.4, 200, 0.9], [F.muell, -128.6, 567.2, 10, 2.2, 1], [F.muell, -127.6, 563.6, 120, 1.8]] },
  { name: 'Markt: aufgegebener Sammelpunkt', x: -130.8, y: 494.5, // zwischen den Marktständen; die Leute sind in der Nacht aufgebrochen
    dinge: [[D.zettelwand, -130.8, 497, -90, 1], [D.lichter, -130.75, 498.2, 90, 1], [D.umzugskarton, -130.5, 492.9, 80, 1], [D.umzugskarton, -130.55, 492.15, 100], [D.umzugskarton, -130.45, 491.4, 85, 1], [D.umzugskarton, -129.75, 494.1, 10], [D.kanister, -129.1, 494.95, 170, 1], [D.kanister, -129.4, 490.05, 20],
      [D.decke, -132.5, 490.4, 3, 1], [D.decke, -132.6, 491.7, -4, 1], [D.decke, -132.4, 493.0, 2], [D.decke, -132.8, 494.4, 24, 1], [D.decke, -129.7, 493.9, 88], [D.teddy, -130.62, 493.55, -60, 1], [D.verloren, -132.6, 496.6, 70], [D.saecke, -129.2, 489.9, 40, 0, 0.9], [D.tasche, -130.5, 495.2, 130]],
    boden: [[F.muell, -131.4, 498.4, 20, 2.4, 1], [F.muell, -131.3, 494.9, 140, 2.2, 1], [F.muell, -133.8, 492.3, 250, 1.8], [F.fleck, -130.9, 490.2, 60, 1.1], [F.staub, -131.0, 493.2, 90, 4, 0, 0.25]] },
  { name: 'Kornmarkt: überrannte Sperre mit Lücke', x: -120.5, y: 421.3, // Tische, Räder und Gitter quer über die Gasse; bei den Kübeln ist sie aufgebrochen
    dinge: [[D.gitterSteht, -119.05, 421.74, 0, 1, 0.82], [D.tischUm, -119.95, 421.75, 100, 1], [D.stuhl, -118.35, 421.6, 40, 1], [D.tischUm, -117.5, 418.32, 15], [D.stuhl, -117.45, 420.5, 190, 1], [D.stuhl, -118.3, 419.1, 100],
      [D.gitter, -116.0, 420.9, 8, 1], [D.gitter, -122.85, 420.7, 74, 1], [D.gitter, -122.6, 424.2, 160], [D.gitter, -119.9, 418.6, -12, 1], [D.rad, -124.4, 424.05, 20, 1], [D.rad, -115.2, 418.4, 95], [D.rad, -124.5, 420.1, 200], [D.kegelUm, -121.35, 421.75, 30, 1], [D.verloren, -121.9, 418.4, 200, 1], [D.tasche, -122.4, 416.9, 60], [D.saecke, -120.9, 424.3, 0, 0, 0.8]],
    boden: [[F.muell, -122.2, 419.4, 40, 2.2, 1], [F.muell, -116.6, 422.4, 200, 1.9], [F.staub, -118.9, 421.7, 0, 4, 0, 0.25], [F.schotter, -122.7, 421.6, 10, 1.6]] },
  { name: 'Bahnhofsvorplatz: Gepäck, das niemand mehr abholt', x: -704.8, y: 888.6, // am Palmenkübel vor dem Eingang gewartet, bis kein Zug mehr kam
    dinge: [[D.kofferSteht, -705.5, 888.05, -40, 1], [D.kofferSteht, -705.85, 887.35, -15, 1], [D.kofferSteht, -705.6, 889.75, 30], [D.kofferSteht, -706.35, 890.0, 70, 1, 0.8], [D.kofferZu, -704.7, 888.75, 25, 1], [D.kofferZu, -704.0, 890.3, 110], [D.kofferZu, -702.9, 887.9, 200, 1], [D.kofferZu, -705.0, 886.3, 75],
      [D.koffer, -703.9, 887.1, 160, 1, 0.55], [D.tasche, -704.9, 889.7, 10, 1], [D.teddy, -702.7, 889.1, 130, 1], [D.wagen, -707.05, 887.5, 40], [D.verloren, -701.6, 890.2, 60, 1]],
    boden: [[F.muell, -703.8, 888.2, 30, 2.6, 1], [F.muell, -702.2, 891.6, 170, 2.2, 1], [F.muell, -705.4, 885.3, 80, 2], [F.fleck, -704.6, 887.4, 10, 1.1]] },
  { name: 'Groner Straße: Beute aus dem geplünderten Laden, an der Bordsteinkante liegen gelassen', x: -234, y: 405.3, // zwei wollten alles mitnehmen, der Wagen ist an der Laterne hängen geblieben
    dinge: [[D.wagen, -232.35, 404.4, 25, 1], [D.umzugskarton, -231.85, 405.2, 20, 1, 0.95], [D.umzugskarton, -230.85, 404.35, 110], [D.umzugskarton, -230.35, 405.55, 60, 1, 0.9], [D.fernseher, -233.9, 405.5, 15, 1], [D.dosen, -233.1, 404.9, 0, 1], [D.dosen, -233.9, 406.5, 90, 1], [D.dosen, -235.6, 406.9, 200],
      [D.pappe, -235.5, 405.7, 30, 1], [D.pappe, -237.4, 407.6, 100], [D.fernseher, -236.7, 405.5, 200], [D.saecke, -230.35, 404.75, 120, 1, 0.8], [D.umzugskarton, -232.0, 403.75, 65, 1, 0.8], [D.verloren, -236.6, 406.4, 320, 1], [D.saecke, -241.1, 408.35, 10, 1, 0.75], [D.umzugskarton, -242.15, 408.9, 75], [D.tasche, -238.7, 408.3, 60]],
    boden: [[F.muell, -234.3, 406.2, 60, 2.4, 1], [F.muell, -237.9, 407.9, 190, 2], [F.fleck, -232.7, 405.6, 90, 1.3, 1], [F.schotter, -238.9, 409.2, 30, 1.3]] },
];
const RAD = Math.PI / 180;

/** Was von den Szenen in dieses Bodenfeld fällt; null, wenn keine Szene hier liegt (das gilt für fast die ganze Stadt) */
export function* szenenIm(k: UmweltKontext, x0: number, y0: number, g: number): Generator<void, { dinge: Ding[]; flach: Pack[] } | null> {
  const drin = (x: number, y: number) => x >= x0 && x < x0 + g && y >= y0 && y < y0 + g, H = k.hoehe, dinge: Ding[] = [], p = new Packer();
  for (const s of SZENEN) {
    if (Math.abs(s.x - x0 - g / 2) > g || Math.abs(s.y - y0 - g / 2) > g) continue;
    for (const [art, x, y, grad, handy, gross = 1] of s.dinge) {
      if (!drin(x, y) || (k.handy && !handy)) continue; const e = 0.4, n = new THREE.Vector3((H(x - e, y) - H(x + e, y)) / (2 * e), 1, -(H(x, y - e) - H(x, y + e)) / (2 * e)).normalize();
      if (n.y > 0.97) dinge.push(ding(art, x, H(x, y), -y, grad * RAD, n, gross, gross, gross)); // auf einer Stufe schwebt es
    }
    yield; for (const [feld, x, y, grad, gr, handy, hoehe = 1] of s.boden) if (drin(x, y) && (!k.handy || handy)) aufBoden(p, H, x, y, gr, grad * RAD, feld, 60, 1, 1, hoehe);
  }
  return dinge.length || p.n ? { dinge, flach: yield* p.fertig(12) } : null;
}
