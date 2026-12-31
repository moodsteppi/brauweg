/**
 * Der Glashelm des Astronauten: ein Stück Kugel um die Kopfmitte, das nur seinen Rand und zwei Lichter zeigt. Es kann nicht im Netz der Figur
 * stecken, denn das ist undurchsichtig; ein Umriss wie bei allem anderen machte das Glas zu einem schwarzen Ball.
 */
import { Mesh, ShaderMaterial, SphereGeometry, type Matrix4 } from 'three';

export interface Kuppel {
  netz: Mesh;
  /** `lage`: der Kopf im Raum der Gruppe. */
  stelle: (lage: Matrix4) => void;
  entsorgen: () => void;
}

/** `rand`: So tief reicht sie, als Anteil des Halbmessers unter der Mitte; darunter sitzt der Halsring. */
export function baueKuppel(radius: number, rand: number, fein: boolean): Kuppel {
  const form = new SphereGeometry(radius, fein ? 22 : 16, fein ? 10 : 8, 0, Math.PI * 2, 0, Math.acos(rand));
  const stoff = new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vNormale; varying vec3 vBlick;
      void main() {
        vec4 ort = modelViewMatrix * vec4(position, 1.0);
        vNormale = normalMatrix * normal; vBlick = -ort.xyz;
        gl_Position = projectionMatrix * ort;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vNormale; varying vec3 vBlick;
      void main() {
        vec3 n = normalize(vNormale), b = normalize(vBlick);
        float rand = 1.0 - max(dot(n, b), 0.0);
        // Zum Rand hin wird es milchig, ganz außen steht eine blaue Linie: So liest man die Kugel auch auf hellem Grund.
        float milch = smoothstep(0.42, 0.86, rand), linie = smoothstep(0.7, 0.82, rand);
        // Links oben zwei Lichter, wo immer der Zuschauer steht.
        float licht = smoothstep(0.985, 0.99, dot(n, normalize(vec3(-0.5, 0.56, 0.66)))) + smoothstep(0.995, 0.998, dot(n, normalize(vec3(-0.64, 0.3, 0.7))));
        vec3 farbe = mix(mix(vec3(0.72, 0.89, 0.96), vec3(0.16, 0.36, 0.5), linie), vec3(1.0), min(1.0, licht));
        gl_FragColor = vec4(farbe, max(0.07 + 0.3 * milch + 0.36 * linie, min(1.0, licht) * 0.8));
        #include <colorspace_fragment>
      }`,
  });
  const netz = new Mesh(form, stoff);
  netz.name = 'glas';
  netz.matrixAutoUpdate = false;
  return {
    netz,
    stelle(lage) { netz.matrix.copy(lage); netz.matrixWorldNeedsUpdate = true; },
    entsorgen() { form.dispose(); stoff.dispose(); netz.removeFromParent(); },
  };
}
