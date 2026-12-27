/** Fußabdrücke im Schnee und bunte Tritte. Ein Zeichenaufruf für alle; wo keiner ist, hat er die Größe null. */
import { BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';

import { SCHNEE, aufFleck } from '@brauweg/schuhkarton-kern/jagd/arena';
import { spurDauer } from '@brauweg/schuhkarton-kern/jagd/spuren';
import type { Spur } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPUR } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE, lage, mische } from '../../modelle/stil-haus';
import { SPURFARBEN } from './formen';

export interface Spurenmodell { netz: InstancedMesh; stelle: (spuren: readonly (Spur | null)[], zeit: number) => void; entsorgen: () => void }

/** Sohle und Absatz als zwei Ellipsen, deutlich größer als ein echter Fuß: Vom Auge des Alien aus ist das Haus weit weg. */
function abdruck(): BufferGeometry {
  const ort: number[] = [], index: number[] = [], n = 10;
  for (const [z, rx, rz] of [[0.09, 0.1, 0.15], [-0.15, 0.075, 0.085]] as const) {
    const mitte = ort.length / 3;
    ort.push(0, 0, z);
    for (let i = 0; i < n; i++) { const w = (i / n) * 2 * Math.PI; ort.push(Math.cos(w) * rx, 0, z + Math.sin(w) * rz); }
    for (let i = 0; i < n; i++) index.push(mitte, mitte + 1 + ((i + 1) % n), mitte + 1 + i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3));
  g.setIndex(index);
  return g;
}

/** Im letzten Teil seiner Zeit verschwindet ein Abdruck, statt auf einmal weg zu sein. */
const VERGEHEN = 0.35;
const FARBEN = SPURFARBEN.map((f) => new Color(f)), PAPPE = new Color(FARBE.pappeHell), SCHNEEHELL = new Color('#eef6fa');

export function baueSpuren(): Spurenmodell {
  const geometrie = abdruck(), stoff = new MeshBasicMaterial({ transparent: true, opacity: 0.86, depthWrite: false });
  const netz = new InstancedMesh(geometrie, stoff, SPUR.plaetze), m = new Matrix4(), farbe = new Color();
  netz.name = 'spuren';
  netz.instanceMatrix.setUsage(DynamicDrawUsage);
  netz.frustumCulled = false;
  netz.renderOrder = -1;
  for (let i = 0; i < SPUR.plaetze; i++) { netz.setMatrixAt(i, m.makeScale(0, 0, 0)); netz.setColorAt(i, FARBEN[0]!); }
  return {
    netz,
    stelle(spuren, zeit) {
      let bis = 0;
      for (let i = 0; i < SPUR.plaetze; i++) {
        const s = spuren[i], rest = s ? 1 - (zeit - s.um) / spurDauer(s.farbe) : 0;
        if (!s || rest <= 0) { netz.setMatrixAt(i, m.makeScale(0, 0, 0)); continue; }
        bis = i + 1;
        const blass = Math.min(1, rest / VERGEHEN), g = mische(0.55, 1.25, blass);
        // Über dem Schnee, der ein wenig höher liegt als der Boden.
        netz.setMatrixAt(i, m.copy(lage(s.x, 0.046, s.z, s.winkel)).scale({ x: s.links ? -g : g, y: 1, z: g } as never));
        netz.setColorAt(i, farbe.copy(FARBEN[s.farbe] ?? FARBEN[0]!).lerp(SCHNEE.some((f) => aufFleck(f, s.x, s.z)) ? SCHNEEHELL : PAPPE, 0.55 * (1 - blass)));
      }
      // Leere Plätze am Ende kosten sonst so viel wie volle.
      netz.count = bis;
      netz.instanceMatrix.needsUpdate = true;
      netz.instanceColor!.needsUpdate = true;
    },
    entsorgen() { geometrie.dispose(); stoff.dispose(); netz.dispose(); },
  };
}
