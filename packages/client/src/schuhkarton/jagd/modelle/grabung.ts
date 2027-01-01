/**
 * Der gegrabene Ausgang: unten im Holzstollen, wo er aufhört, und draußen das Erdloch gleich hinter der Außenwand.
 *
 * Statt Schlössern sieht man, wie weit es ist: Mit jedem wächst das Loch in der Erde und daneben der Aushub. Steckt die Schaufel schon, steht sie im
 * Boden und gräbt mit, solange jemand daran arbeitet. Ist er durch, fällt Tageslicht herein, und draußen liegt Erde um ein Loch, das vorher nicht da war.
 */
import { Matrix4, type Bone } from 'three';

import { GRABLOCH, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GRABSTELLE, netzpunkte, TIEFE, TUNNELNETZE } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { DurchgangSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { AUSGANGFARBEN, HOLZ, kreis, type Zufall } from './formen';
import { fluchtmann, tafelrahmen, werkzeugtafel } from './schilder';
import { werkzeugform } from './werkzeug';

/** Seine Farbe hat er in jeder Runde (durchgang.ts). */
export const GRABFARBE = AUSGANGFARBEN[3];
const ERDE = ['#8a6748', '#7a5a3f', '#9b7753'] as const;
const klumpen = (k: Bastler, x: number, y: number, z: number, g: number, i: number): void => k.bei(lage(x, y, z, i * 1.7), () => k.kugel(g, 6, { farbe: ERDE[i % 3]!, muster: 'stift', linie: 1 }, g * 0.75));
/** Ein Loch, wie man es mit der Schaufel gräbt: nicht ganz rund. */
const rand = (r: number, z: Zufall, n = 14): P2[] => kreis(1, n).map(([a, b]) => { const q = r * (0.88 + z() * 0.2); return [a * q, b * q]; });
/** Klein fängt es an, ganz zu ist es nie: Man soll sehen, wo gegraben wird. */
const ANFANG = 0.16;
/** So oft je Sekunde sticht die Schaufel zu. */
const STICHE = 1.7;

export interface Grabstelle { stelle(d: DurchgangSicht | undefined, zeit: number): void }

/** In diese Richtung läuft das letzte Stück des Gangs: Ihm steht die Erdwand quer im Weg. */
const LETZTES = ((): { x: number; z: number } => {
  const netz = TUNNELNETZE.find((n) => n.sackgasse)!, alle = netzpunkte(netz), ende = alle.findIndex((p) => p.x === GRABSTELLE.x && p.z === GRABSTELLE.z), [a, b] = netz.strecken.find((s) => s.includes(ende))!, von = alle[a === ende ? b : a]!;
  const x = GRABSTELLE.x - von.x, z = GRABSTELLE.z - von.z, l = Math.hypot(x, z);
  return { x: x / l, z: z / l };
})();

/** `weit`: So weit steht die Erdwand hinter dem Ende des Gangs. */
export function baueGrabung(k: Bastler, fest: Bone, weit: number, schnitt: number, z: Zufall): Grabstelle {
  const wand = lage(GRABSTELLE.x + LETZTES.x * (weit - 0.05), -TIEFE, GRABSTELLE.z + LETZTES.z * (weit - 0.05), Math.atan2(-LETZTES.x, -LETZTES.z)), hoch = TIEFE + schnitt, mitte = hoch * 0.52;
  const [loch, licht, haufen, schaufel] = ['loch', 'licht', 'haufen', 'schaufel'].map((n) => k.gelenk(`grab-${n}`)) as [Bone, Bone, Bone, Bone];
  k.an(fest, () => {
    k.bei(wand, () => {
      // Zwei Stützen und ein Balken: Bis hierher ist er abgestützt, dahinter steht nur noch Erde.
      for (const s of [-1, 1]) k.bei(lage(s * 0.78, 0, 0.12), () => k.quader(0.2, hoch + 0.05, 0.2, HOLZ));
      k.bei(lage(0, hoch - 0.06, 0.14), () => k.quader(1.9, 0.2, 0.24, HOLZ));
      for (const [i, [x, y, g]] of ([[-0.5, 0.08, 0.16], [0.46, 0.1, 0.19], [0.58, 0.32, 0.11], [-0.6, 0.3, 0.12], [-0.56, 0.86, 0.1], [0.54, 0.84, 0.12]] as const).entries()) klumpen(k, x, y, 0.1, g, i);
      // Das Schild steht auf der abgeschnittenen Erde darüber, daneben die Tafel mit der Schaufel.
      fluchtmann(k, -0.62, hoch + 0.12, -0.1, 0, 1.05, GRABFARBE);
      const tafel = [0.78, hoch + 0.62, -0.1, 0] as const;
      tafelrahmen(k, ...tafel, GRABFARBE);
      werkzeugtafel(k, WERKZEUG_FUER.grabung, ...tafel);
    });
    k.bei(amBoden(GRABSTELLE.x, -TIEFE + 0.03, GRABSTELLE.z), () => k.blatt(kreis(0.78, 22), { farbe: GRABFARBE, muster: 'stift', linie: 1.4, licht: [0.3, 0.5] }, [kreis(0.58, 20)]));
  });
  k.an(loch, () => {
    k.blatt(rand(0.62, z), { farbe: '#a98660', muster: 'stift', linie: 1.2 });
    k.bei(lage(0, 0, 0.012), () => k.blatt(rand(0.52, z), { farbe: '#1f1613', linie: 1.2 }));
  });
  k.an(licht, () => { k.blatt(kreis(0.34, 12), { farbe: '#f6f1cf', licht: [0.9, 1], linie: 0 }); k.bei(lage(0, 0, 0.03), () => k.fleck(FLECK.schein, 1.3, 1.1, '#fff2b8', 0.6, 0.8)); });
  k.an(haufen, () => { for (const [i, [x, zz, g]] of ([[0, 0, 0.2], [0.2, 0.12, 0.15], [-0.18, 0.16, 0.16], [0.05, 0.3, 0.13], [0.26, -0.1, 0.1]] as const).entries()) klumpen(k, x, g * 0.4, zz, g, i); });
  k.an(schaufel, () => werkzeugform(k, WERKZEUG_FUER.grabung));
  const weg = (b: Bone): void => { b.matrix.makeScale(0, 0, 0); };
  return {
    stelle(d, zeit) {
      const offen = d?.zustand === 'offen', stand = offen ? 1 : d ? Math.min(1, (d.auf + d.fortschritt) / Math.max(1, d.riegel)) : 0, g = ANFANG + (1 - ANFANG) * stand;
      loch.matrix.copy(wand).multiply(lage(0, mitte * (0.75 + 0.25 * g), 0.14)).multiply(new Matrix4().makeScale(g, g, 1));
      if (offen) licht.matrix.copy(wand).multiply(lage(0, mitte, 0.17)); else weg(licht);
      const h = stand > 0 ? 0.35 + 0.75 * stand : 0;
      haufen.matrix.copy(wand).multiply(lage(-0.55, 0, 0.55)).multiply(new Matrix4().makeScale(h, h, h));
      if (!d?.drin || offen) { weg(schaufel); return; }
      // Sie steckt schräg im Boden, der Griff nach oben. Beim Graben sticht sie in die Wand.
      const graebt = d.fortschritt > 0 && d.auf < d.riegel ? Math.max(0, Math.sin(zeit * STICHE * 2 * Math.PI)) : 0;
      schaufel.matrix.copy(wand).multiply(lage(0.52, 0.5 + 0.12 * graebt, 0.5 - 0.22 * graebt, 0.35, 0.3 + 0.35 * graebt)).multiply(lage(0, 0, 0, 0, 0, -Math.PI / 2 - 0.12)).multiply(new Matrix4().makeScale(0.78, 0.78, 0.78));
    },
  };
}

/** Draußen. `zu` ist zu sehen, solange nichts ist: ein kahler Fleck. `auf`: das Loch und ringsum, was herausflog. Beide mit der Mitte im Ursprung. */
export function baueErdloch(k: Bastler, zu: Bone, auf: Bone, z: Zufall): void {
  k.an(zu, () => k.bei(amBoden(0, 0.02, 0), () => { k.blatt(rand(0.7, z), { farbe: '#b89a6c', muster: 'stift', linie: 0.8 }); k.zug([[-0.3, 0.1], [-0.05, -0.05], [0.1, 0.12], [0.36, -0.02]], ERDE[1], 1.6, 0.006); }));
  k.an(auf, () => {
    k.bei(amBoden(0, 0.024, 0), () => { k.blatt(rand(1.05, z), { farbe: ERDE[2], muster: 'stift', linie: 1.2 }); k.blatt(rand(0.72, z), { farbe: '#1f1613', linie: 1.4 }, [], 0.006); });
    // Nach Süden steht gleich die Hauswand, dorthin fliegt nichts.
    for (let i = 0; i < 13; i++) { const w = (i / 13) * 2 * Math.PI, r = 0.92 + z() * 0.14; if (Math.sin(w) * r < 0.6) klumpen(k, Math.cos(w) * r, 0.05, Math.sin(w) * r, 0.13 + z() * 0.1, i); }
    for (let i = 0; i < 6; i++) { const w = z() * 6.28, r = 1.2 + z() * 0.5; if (Math.sin(w) * r < 0.6) k.bei(amBoden(Math.cos(w) * r, 0.03, Math.sin(w) * r, z() * 6), () => k.blatt(kreis(0.08 + z() * 0.07, 6), { farbe: ERDE[i % 3]!, linie: 0.8 } as Anstrich)); }
    k.bei(lage(0.2, 0, -1.2, 0.4), () => k.kugel(0.2, 7, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1 }, 0.15));
  });
}
export const ERDLOCH = GRABLOCH;
