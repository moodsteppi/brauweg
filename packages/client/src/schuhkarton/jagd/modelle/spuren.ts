/** Die Fußspuren im Haus, jede in der Farbe dessen, der dort lief. Ein Zeichenaufruf für alle; wo keine ist, hat sie die Größe null. */
import { BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';

import { SCHNEE, aufFleck } from '@brauweg/schuhkarton-kern/jagd/arena';
import { spurDauer } from '@brauweg/schuhkarton-kern/jagd/spuren';
import type { Sitz, Spur } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPUR } from '@brauweg/schuhkarton-kern/jagd/werte';

import { bodenhoehe } from '../ebene';
import { SKINFARBE } from '../../farben';
import { FARBE, lage, mische } from '../../modelle/stil-haus';
import { skinVon } from '../../skin';
import { eimerton } from './eimerfarben';
import { anRampe } from './gangbogen';

export interface Spurenmodell { netz: InstancedMesh; stelle: (spuren: readonly (Spur | null)[], zeit: number, sitze: readonly Sitz[]) => void; entsorgen: () => void }

/** So viel von der Farbe bleibt im dunklen Saum. */
const SAUM = 0.3;
/** Sohle und Absatz als zwei Ellipsen, deutlich größer als ein echter Fuß: Vom Auge des Alien aus ist das Haus weit weg. */
function abdruck(): BufferGeometry {
  const ort: number[] = [], ton: number[] = [], index: number[] = [], n = 10;
  for (const [z, rx, rz] of [[0.09, 0.1, 0.15], [-0.15, 0.075, 0.085]] as const) {
    const mitte = ort.length / 3;
    ort.push(0, 0, z); ton.push(1, 1, 1);
    // Drei Kränze: die Farbe, ihr Rand und der dunkle Saum. Ohne ihn verschwindet Blau auf dem blauen Teppich.
    for (const [r, hell] of [[0.78, 1], [0.78, SAUM], [1.08, SAUM]] as const) for (let i = 0; i < n; i++) {
      const w = (i / n) * 2 * Math.PI;
      ort.push(Math.cos(w) * rx * r, 0, z + Math.sin(w) * rz * r); ton.push(hell, hell, hell);
    }
    for (let i = 0; i < n; i++) {
      const a = mitte + 1 + i, b = mitte + 1 + ((i + 1) % n);
      index.push(mitte, b, a, a + n, b + n, a + 2 * n, b + n, b + 2 * n, a + 2 * n);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3));
  g.setAttribute('color', new Float32BufferAttribute(ton, 3));
  g.setIndex(index);
  return g;
}

/** Im letzten Teil seiner Zeit verschwindet ein Abdruck, statt auf einmal weg zu sein. */
const VERGEHEN = 0.35;
/** Kräftiger und dunkler als die Jacke: Auf Pappe und Schnee ginge deren Ton sonst unter. */
const satteFarbe = (f: string): Color => { const c = new Color(f), hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl); return c.setHSL(hsl.h, Math.min(1, hsl.s * 1.7 + 0.12), hsl.l * 0.72); };
/**
 * Je Skin eine. Vier leuchten mehr als die Jacke: Der Blaue trägt genau das Blau des Teppichs, abgedunkeltes Senf läse sich im Schatten wie
 * Terrakotta, Flieder wie Blau, und Rosa ginge auf Pappe unter. Türkis bleibt heller als der Teppich, und Königsblau ist so tief, dass es
 * auch blass weder wie Hellblau noch wie Lila aussieht. Ein mildes Orange fiele auf den Dielen kaum auf und läge zwischen Terrakotta und Senf;
 * das des Churros ist darum so grell und geht ins Rote.
 * Der Astronaut hinterlässt Mondstaub: Weiß wäre im Schnee nicht zu sehen, und er hätte es dort leichter als alle anderen. Die Spur des
 * Rennfahrers ist dunkler als er, sonst sähe sie aus wie Terrakotta.
 */
const FARBEN = [new Color('#4a9cf0'), ...SKINFARBE.slice(1, 3).map(satteFarbe), new Color('#f5bd12'), new Color('#b04fe0'), new Color('#ff6aa8'), new Color('#10c2ae'), new Color('#1f33b0'), new Color('#8b93a6'), new Color('#7a0a2c'), new Color('#5a3a0c'), new Color('#fff23d'), new Color('#93d2ff'), new Color('#ff5a00')], PAPPE = new Color(FARBE.pappeHell), SCHNEEHELL = new Color('#eef6fa');

/** Aus der Pfütze im Bad kommt nur Wasser an die Sohle. Ein Hauch der eigenen Farbe bleibt, damit man sieht, wessen Weg es ist. */
const WASSER = new Color('#8fd4ec'), HAUCH = 0.22;

export function baueSpuren(): Spurenmodell {
  const geometrie = abdruck(), stoff = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.86, depthWrite: false });
  const netz = new InstancedMesh(geometrie, stoff, SPUR.plaetze), m = new Matrix4(), farbe = new Color();
  netz.name = 'spuren';
  netz.instanceMatrix.setUsage(DynamicDrawUsage);
  netz.frustumCulled = false;
  netz.renderOrder = -1;
  for (let i = 0; i < SPUR.plaetze; i++) { netz.setMatrixAt(i, m.makeScale(0, 0, 0)); netz.setColorAt(i, FARBEN[0]!); }
  return {
    netz,
    stelle(spuren, zeit, sitze) {
      let bis = 0;
      for (let i = 0; i < SPUR.plaetze; i++) {
        const s = spuren[i], rest = s ? 1 - (zeit - s.um) / spurDauer(s) : 0;
        if (!s || rest <= 0) { netz.setMatrixAt(i, m.makeScale(0, 0, 0)); continue; }
        bis = i + 1;
        const blass = Math.min(1, rest / VERGEHEN), g = mische(0.55, s.satt ? 1.45 : 1.1, blass);
        // Über dem Schnee, der ein wenig höher liegt als der Boden.
        netz.setMatrixAt(i, anRampe(m.copy(lage(s.x, bodenhoehe(s) + 0.046, s.z, s.winkel)), s).scale({ x: s.links ? -g : g, y: 1, z: g } as never));
        if (s.bunt) { netz.setColorAt(i, farbe.set(eimerton(s.bunt)).lerp(PAPPE, 0.5 * (1 - blass))); continue; }
        if (s.nass) { netz.setColorAt(i, farbe.copy(WASSER).lerp(FARBEN[skinVon(sitze, s.wer)]!, HAUCH)); continue; }
        netz.setColorAt(i, farbe.copy(FARBEN[skinVon(sitze, s.wer)]!).lerp(SCHNEE.some((f) => aufFleck(f, s.x, s.z)) ? SCHNEEHELL : PAPPE, (s.satt ? 0 : 0.2) + 0.55 * (1 - blass)));
      }
      // Leere Plätze am Ende kosten sonst so viel wie volle.
      netz.count = bis;
      netz.instanceMatrix.needsUpdate = true;
      netz.instanceColor!.needsUpdate = true;
    },
    entsorgen() { geometrie.dispose(); stoff.dispose(); netz.dispose(); },
  };
}
