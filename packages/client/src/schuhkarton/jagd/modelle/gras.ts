/**
 * Das hohe Gras im Garten. Es steht in Büscheln, ein Netz für alle, und biegt sich um jeden, der hindurchläuft: Die Halme weichen ihm aus und wackeln. Wer darin steht oder
 * schleicht, um den bleiben sie ruhig; sie liegen dann nur auseinander, damit man die eigene Figur noch sieht.
 *
 * Gebogen wird auf der Grafikkarte, nach den Orten der Füße. Das Alien bekommt vom Server keine Füße im Gras, bei ihm bewegt sich deshalb nichts: Sähe es die Halme wackeln, wüsste
 * es, wo jemand ist, und das Gras deckte niemanden.
 */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, Matrix4, MeshToonMaterial, Quaternion, Vector3, Vector4 } from 'three';

import { GRUND, HINDERNISSE, UMRISS } from '@brauweg/schuhkarton-kern/jagd/grund';
import { GRUEN, GRUENHOCH } from '@brauweg/schuhkarton-kern/jagd/gruen';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { wuerfel, type Guete } from '../../modelle/stil-haus';

/** Für so viele Füße zugleich weicht es aus; die nächsten zuerst zählt der Aufrufer. */
export const FUESSE = 6;
/** Büschel je Quadratmeter und Halme je Büschel. */
const DICHTE = { hoch: 3.6, niedrig: 2.6 } as const, HALME = { hoch: 7, niedrig: 5 } as const;
const TOENE = ['#7fae66', '#6f9f63', '#8dbb78', '#95b765'] as const;
/** Wo ein Baum oder ein Topf darin steht, wächst keines. */
const RAND = 0.25;

/** Läuft jemand an, ist das Wackeln nach dieser Zeit (s) ganz da, und bleibt er stehen, hört es so schnell auf. */
const REGT = 8;

export interface Grasmodell {
  netz: InstancedMesh;
  /** Je Bild. `tempo`: So schnell läuft er dort; ab `MENSCH.leise` wackelt es. */
  stelle: (fuesse: readonly (Punkt3 & { tempo: number })[], dt: number) => void;
  entsorgen: () => void;
}

/** Ein Büschel: Halme aus Papier, jeder nach außen geneigt, mit dunklem Fuß und hellem Rand. */
function bueschel(halme: number): BufferGeometry {
  const g = new BufferGeometry(), ort: number[] = [], normale: number[] = [], ton: number[] = [], rand: number[] = [], index: number[] = [], z = wuerfel(71), h = GRUENHOCH.gras;
  for (let i = 0; i < halme; i++) {
    const w = (i / halme) * 6.283 + z() * 0.7, hoch = h * (0.72 + z() * 0.36), aus = 0.1 + z() * 0.16, neigt = 0.12 + z() * 0.3, b = 0.07 + z() * 0.03, [s, c] = [Math.sin(w), Math.cos(w)], dreh = w + (z() - 0.5) * 1.2, [qx, qz] = [Math.cos(dreh) * b, -Math.sin(dreh) * b], ab = ort.length / 3;
    // Fuß, Mitte, Spitze: je Stufe links und rechts, oben eine Spitze.
    for (const [y, weit, breit, hell] of [[0, aus, 0.8, 0.5], [0.55, aus + neigt * 0.35, 1, 0.86], [1, aus + neigt, 0, 1.08]] as const) for (const l of breit ? [-1, 1] : [0]) {
      ort.push(s * weit + qx * breit * l, y * hoch, c * weit + qz * breit * l);
      normale.push(s * 0.35, 0.94, c * 0.35);
      ton.push(hell, hell, hell);
      rand.push(l);
    }
    index.push(ab, ab + 1, ab + 3, ab, ab + 3, ab + 2, ab + 2, ab + 3, ab + 4);
  }
  g.setAttribute('position', new Float32BufferAttribute(ort, 3)); g.setAttribute('normal', new Float32BufferAttribute(normale, 3)); g.setAttribute('color', new Float32BufferAttribute(ton, 3)); g.setAttribute('aRand', new Float32BufferAttribute(rand, 1));
  g.setIndex(index);
  return g;
}

export function baueGras(guete: Guete, sanft: boolean): Grasmodell {
  const z = wuerfel(83), stellen: { x: number; z: number }[] = [];
  for (const g of GRUEN) if (g.art === 'gras' && !g.wild) {
    const schritt = 1 / Math.sqrt(DICHTE[guete]), nx = Math.max(1, Math.round(g.b / schritt)), nz = Math.max(1, Math.round(g.t / schritt));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const p = { x: g.x - g.b / 2 + ((i + 0.15 + z() * 0.7) * g.b) / nx, z: g.z - g.t / 2 + ((j + 0.15 + z() * 0.7) * g.t) / nz };
      if (HINDERNISSE.some((h) => Math.abs(p.x - h.x) < h.b / 2 + RAND && Math.abs(p.z - h.z) < h.t / 2 + RAND) || p.x < GRUND.x0 + 0.1 || p.x > GRUND.x1 - 0.1 || (p.x > UMRISS.x0 - 0.1 && p.x < UMRISS.x1 + 0.1 && p.z > UMRISS.z0 - 0.1)) continue;
      stellen.push(p);
    }
  }
  const uFuesse = { value: Array.from({ length: FUESSE }, () => new Vector4(0, 0, 0, -1)) }, uUhr = { value: 0 }, uWind = { value: sanft ? 0 : 1 };
  const stoff = new MeshToonMaterial({ vertexColors: true, side: DoubleSide });
  stoff.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFuesse, uUhr, uWind });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform vec4 uFuesse[${FUESSE}]; // x, z, wie sehr es dort wackelt, und 1, wenn dort jemand ist\nuniform float uUhr;\nuniform float uWind;\nattribute float aRand;\nvarying float vHalm;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vHalm = aRand;
        vec2 wurzel = instanceMatrix[3].xz;
        float hoch = position.y / ${GRUENHOCH.gras.toFixed(2)};
        // Ein Hauch von Wind, damit es nicht wie Pappe steht.
        vec2 biegt = uWind * 0.05 * vec2(sin(uUhr * 1.3 + wurzel.x * 0.6 + wurzel.y * 0.4), cos(uUhr * 1.1 + wurzel.y * 0.7));
        for (int i = 0; i < ${FUESSE}; i++) {
          vec4 f = uFuesse[i];
          if (f.w <= 0.0) continue;
          vec2 d = wurzel - f.xy;
          float weit = length(d);
          biegt += d / max(weit, 0.08) * (1.0 - smoothstep(0.25, 1.05, weit)) * f.w * 0.75;
          biegt += (1.0 - smoothstep(0.5, 1.9, weit)) * f.z * 0.3 * vec2(sin(uUhr * 21.0 + wurzel.x * 9.0), cos(uUhr * 17.0 + wurzel.y * 11.0));
        }
        vec3 zur = vec3(biegt.x, -0.45 * dot(biegt, biegt), biegt.y) * hoch * hoch;
        // Zurück in die Maße des Büschels, das gedreht und verschieden groß ist.
        transformed += (transpose(mat3(instanceMatrix)) * zur) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHalm;')
      // Am Rand Tusche, wie an allem, was hier gebastelt ist.
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat strich = fwidth(vHalm);\nif (strich < 0.9) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.15, 0.08), 0.75 * smoothstep(1.0 - max(0.22, 1.4 * strich), 1.0, abs(vHalm)));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.18;');
  };
  stoff.customProgramCacheKey = () => 'schuhkarton-gras';
  const netz = new InstancedMesh(bueschel(HALME[guete]), stoff, stellen.length), m = new Matrix4(), dreh = new Quaternion(), oben = new Vector3(0, 1, 0), ton = new Color();
  netz.name = 'gras';
  stellen.forEach((p, i) => {
    const g = 0.84 + z() * 0.32;
    netz.setMatrixAt(i, m.compose(new Vector3(p.x, 0, p.z), dreh.setFromAxisAngle(oben, z() * 6.283), new Vector3(g, g, g)));
    netz.setColorAt(i, ton.set(TOENE[Math.floor(z() * TOENE.length)]!));
  });
  netz.castShadow = false;
  netz.receiveShadow = true;
  // Es umgibt das Haus auf drei Seiten; ein Stück davon ist im Garten immer im Bild.
  netz.frustumCulled = false;
  return {
    netz,
    stelle(fuesse, dt) {
      uUhr.value = (uUhr.value + dt) % 1000;
      uFuesse.value.forEach((u, i) => {
        const f = fuesse[i];
        if (!f) { u.set(u.x, u.y, 0, 0); return; }
        // Wer eben erst dazukam, übernimmt nicht das Wackeln eines anderen.
        const war = u.w > 0 && Math.hypot(u.x - f.x, u.y - f.z) < 1 ? u.z : 0, soll = f.y < 1 && f.tempo > MENSCH.leise ? 1 : 0;
        u.set(f.x, f.z, war + (soll - war) * (1 - Math.exp(-REGT * dt)), f.y < 1 ? 1 : 0);
      });
    },
    entsorgen() { netz.geometry.dispose(); stoff.dispose(); netz.dispose(); },
  };
}
