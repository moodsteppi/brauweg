/**
 * Der rote Widerschein der Inkursion auf der Tischplatte und dem Boden ringsum. Keine Lampe und kein Schatten, nur zwei Flächen, die ihr Licht dazuzählen
 * (das braucht kein Sortieren). Zu sehen nur, solange es im Kasten brennt.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from 'three';

import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

const P = PLANETARIUM;

/** Ein Rahmen aus vier Streifen um das Glas auf der Platte, und eine Fläche auf dem Boden darunter. */
function flaechen(): BufferGeometry {
  const ort: number[] = [], index: number[] = [];
  const blatt = (x0: number, x1: number, z0: number, z1: number, y: number): void => {
    const ab = ort.length / 3;
    ort.push(P.x + x0, y, P.z + z0, P.x + x1, y, P.z + z0, P.x + x1, y, P.z + z1, P.x + x0, y, P.z + z1);
    index.push(ab, ab + 2, ab + 1, ab, ab + 3, ab + 2);
  };
  const t = P.tisch, g = P.glas, auf = P.boden + 0.014;
  blatt(-t, t, -t, -g, auf); blatt(-t, t, g, t, auf); blatt(-t, -g, -g, g, auf); blatt(g, t, -g, g, auf);
  blatt(-7, 7, -7, 7, 0.028);
  const geometrie = new BufferGeometry();
  geometrie.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
  geometrie.setIndex(index);
  geometrie.computeBoundingSphere();
  return geometrie;
}

export function baueSchein(): Mesh<BufferGeometry, ShaderMaterial> {
  const netz = new Mesh(flaechen(), new ShaderMaterial({
    uniforms: { uHell: { value: 0 } }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `varying vec3 vWelt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWelt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uHell; varying vec3 vWelt;
      void main() {
        vec2 ab = vWelt.xz - vec2(${P.x.toFixed(2)}, ${P.z.toFixed(2)});
        float weit = length(max(abs(ab) - ${P.glas.toFixed(2)}, 0.0));
        float oben = step(1.0, vWelt.y);
        float k = mix(exp(-pow(length(ab) / 4.2, 2.0)) * 0.55, exp(-weit * 3.4) * 0.55, oben);
        gl_FragColor = vec4(vec3(1.0, 0.24, 0.07) * k * uHell * 0.55, 1.0);
      }`,
  }));
  netz.name = 'planetenschein';
  netz.visible = false;
  return netz;
}
