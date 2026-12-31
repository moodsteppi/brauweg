// Oberflächenrelief und Spiegelung für Boden, Fassaden und Dächer (22.12.2026).
// Eigener Ordner, damit der Abgleich aus der Werkstatt (nach_broweg.py) die Datei nicht überschreibt – Einhängestellen: README.md.
//
// Bisher malten die Shader Steine, Fugen und Putz nur als Farbe; die Sonne sah eine völlig glatte Fläche. Hier entsteht die Neigung:
// Fugen und Ziegel aus denselben Formeln wie die Farbe (deckungsgleich, ohne Bilddatei), Korn und Putz aus einer kleinen Relieftafel.
// Die Tafel hat Mipmaps und anisotrope Filterung – ferne Flächen werden dadurch von selbst glatt, statt zu flimmern.
// Bewusst wenig Code: Die Fassaden-Programme sind für FXC (Windows) schon grenzwertig groß.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

const N = 512;
let tafel: THREE.DataTexture | null = null;

/** Kachelbares Höhenfeld aus Wertrauschen: je Eintrag [Zellen je Kachel, Gewicht] */
function hoehen(stufen: [number, number][], saat: number) {
  const h = new Float32Array(N * N);
  for (const [z, g] of stufen) {
    saat++;
    const gitter = new Float32Array(z * z);
    for (let i = 0; i < gitter.length; i++) { const w = Math.sin((i + 1) * 12.9898 + saat * 78.233) * 43758.5453; gitter[i] = w - Math.floor(w); }
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * z, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty), a = iy * z, b = ((iy + 1) % z) * z;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * z, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx), jx = (ix + 1) % z;
        const o = gitter[a + ix] + (gitter[a + jx] - gitter[a + ix]) * sx, u = gitter[b + ix] + (gitter[b + jx] - gitter[b + ix]) * sx;
        h[y * N + x] += (o + (u - o) * sy) * g;
      }
    }
  }
  return h;
}

/** RG = Neigung von Stein- und Asphaltkorn, BA = Neigung von Putz (Kellenzug, flache Buckel); 0,5 = eben */
export function reliefTafel() {
  if (tafel) return tafel;
  const korn = hoehen([[32, 0.5], [96, 0.8], [192, 0.6]], 3), putz = hoehen([[9, 1.6], [24, 1.3], [64, 0.8], [140, 0.4]], 11);
  const d = new Uint8Array(N * N * 4);
  const wert = (x: number) => Math.max(0, Math.min(255, Math.round((x * 0.5 + 0.5) * 255)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, r = y * N + ((x + 1) % N), l = y * N + ((x + N - 1) % N), o = ((y + 1) % N) * N + x, u = ((y + N - 1) % N) * N + x;
    d[i * 4] = wert((korn[r] - korn[l]) * 1.6); d[i * 4 + 1] = wert((korn[o] - korn[u]) * 1.6);
    d[i * 4 + 2] = wert((putz[r] - putz[l]) * 4); d[i * 4 + 3] = wert((putz[o] - putz[u]) * 4);
  }
  tafel = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  tafel.wrapS = tafel.wrapT = THREE.RepeatWrapping;
  tafel.magFilter = THREE.LinearFilter; tafel.minFilter = THREE.LinearMipmapLinearFilter;
  tafel.generateMipmaps = true; tafel.anisotropy = 8; tafel.needsUpdate = true;
  return tafel;
}

export const RELIEF_KOPF = /* glsl */ `
uniform sampler2D tRelief;
// Neigung eines Steins mit gefaster Kante: f = Lage im Stein (-0,5…0,5), b = Breite der Fase, id = Stein (leicht verkippt verlegt)
vec2 steinNeigung(vec2 f, float b, vec2 id, float kipp) {
  vec2 k = smoothstep(vec2(0.5 - b), vec2(0.5), abs(f)) * sign(f);
  return -k * 0.75 + (fract(sin(vec2(dot(id, vec2(12.99, 78.23)), dot(id, vec2(39.35, 11.14)))) * 43758.55) - 0.5) * kipp;
}`;

// ---- Boden: `neig` füllen die Klassen in stadt.ts (dh/dx, dh/dy in Metern je Meter, Datenachsen: y = Norden = -z)
export const BODEN_VORHER = 'vec2 neig = vec2(0.0); float kornMass = 0.0;';
/** nach dem Farbblock: Korn dazu (Gras und Wasser bekommen keins, kornMass = 0) */
export const BODEN_NORMALE = /* glsl */ `#include <normal_fragment_maps>
{
  vec2 wn = vec2(vWelt.x, -vWelt.z);
  vec2 kornN = (texture2D(tRelief, wn * 1.7).rg - 0.5) + (texture2D(tRelief, wn * 0.31).ba - 0.5) * 0.35;
  neig += kornN * kornMass;
  normal = normalize(normal + mat3(viewMatrix) * vec3(-neig.x, 0.0, neig.y) * bodenAnteil);
}`;

// ---- Fassaden: Putzrelief, Kanten aus der gemalten Farbe (Rahmen, Balken, Läden, Mauerfugen), leicht welliges Glas
export const FASSADE_VORHER = 'vec3 wandU = vec3(0.0), wandV = vec3(0.0), wandKante = vec3(0.0); float glasig = 0.0;';
/** am Ende des Farbblocks, solange dessen Ableitungen (dpxP, dpyP, detF) noch da sind */
export const FASSADE_ENDE = /* glsl */ `
  glasig = 1.0 - smoothstep(0.08, 0.2, rau);
  if (abs(detF) > 1e-12) {
    float hellF = dot(farbe, vec3(0.3, 0.59, 0.11)) * (1.0 - glasig);
    wandU = gU; wandV = gV;
    wandKante = (dpyP * dFdx(hellF) + dpxP * dFdy(hellF)) / detF * 0.012;
    wandKante *= 0.55 / max(0.55, length(wandKante)) * (1.0 - smoothstep(6.0, 22.0, length(vHausW - cameraPosition)));
  }`;
export const FASSADE_NORMALE = /* glsl */ `#include <normal_fragment_maps>
{
  vec4 rt = texture2D(tRelief, vFass.xy * 0.6) - 0.5;
  vec2 pn = mix(rt.ba * 0.2 + rt.rg * 0.12, rt.ba * 0.03, glasig); // schon bei 0,5 sieht Putz im Streiflicht aus wie zerknülltes Papier
  normal = normalize(normal - mat3(viewMatrix) * (wandU * pn.x + wandV * pn.y + wandKante));
}`;

/** Die Umgebung leuchtet in der Szene nur mit 6 % (Grundhelligkeit nach Fotos abgestimmt) – Glas soll sie trotzdem voll spiegeln. */
export const glasSpiegelt = (anteil: string) => `#include <lights_fragment_end>
reflectedLight.indirectSpecular *= 1.0 + 13.0 * ${anteil};`;

// ---- Dächer: S-Pfannen, gewölbt quer zur Traufe, Stufe an jeder Reihe; `dachN` in Weltachsen
export const DACH_VORHER = 'vec3 dachN = vec3(0.0); float dachGlas = 0.0;';
export const DACH_ENDE = /* glsl */ `
  {
    float nahD = (1.0 - smoothstep(14.0, 60.0, length(vDachW - cameraPosition))) * steil;
    vec3 hinab = normalize(vec3(ab.x * n.y, -sqrt(max(0.0, 1.0 - n.y * n.y)), ab.y * n.y));
    dachN = (vec3(quer.x, 0.0, quer.y) * sin((fq - 0.5) * 6.2832) * 0.42 + hinab * (smoothstep(0.75, 1.0, fr) * 0.7 - 0.12)) * nahD * (1.0 - dachGlas);
    dachN += vec3(quer.x, 0.0, quer.y) * (stein - 0.5) * 0.1 * nahD;
  }`;
export const DACH_NORMALE = `#include <normal_fragment_maps>
normal = normalize(normal + mat3(viewMatrix) * dachN);`;

/** Umgebungsbild für Spiegelungen: Himmel plus Straße und eine Häuserzeile ringsum – sonst spiegelt ein Fenster im
 *  Erdgeschoss blanken Himmel, wo gegenüber ein Haus steht. */
export function umgebungsbild(renderer: THREE.WebGLRenderer, sonne: THREE.Vector3) {
  const s = new THREE.Scene(), himmel = new Sky(), weg: { dispose(): void }[] = [];
  himmel.scale.setScalar(100); himmel.material.uniforms.sunPosition.value.copy(sonne); s.add(himmel);
  weg.push(himmel.geometry, himmel.material);
  const flaeche = (geo: THREE.BufferGeometry, farbe: number, hell: number) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(farbe).multiplyScalar(hell), side: THREE.DoubleSide }), n = new THREE.Mesh(geo, m);
    weg.push(geo, m); s.add(n); return n;
  };
  flaeche(new THREE.CircleGeometry(48, 32).rotateX(-Math.PI / 2), 0xb0a89c, 0.55).position.y = -1.6;
  const farben = [0xd8c8a8, 0xc89078, 0xe0dccc, 0xb8a890, 0xc8b080, 0xd0c0b8];
  for (let i = 0; i < 22; i++) {
    const w = (i / 22) * Math.PI * 2, h = 7 + ((i * 7) % 5) * 1.3, zurSonne = Math.cos(w) * sonne.x + Math.sin(w) * sonne.z;
    const haus = flaeche(new THREE.BoxGeometry(6, h, 2), farben[i % farben.length], 0.5 - 0.3 * zurSonne); // gegenüber der Sonne beleuchtet
    haus.position.set(Math.cos(w) * 20, h / 2 - 1.6, Math.sin(w) * 20); haus.lookAt(0, h / 2 - 1.6, 0);
    const dach = flaeche(new THREE.BoxGeometry(6.2, 2.4, 2), 0x9a4a34, 0.4 - 0.2 * zurSonne);
    dach.position.copy(haus.position).setY(h - 0.4); dach.quaternion.copy(haus.quaternion);
  }
  const pmrem = new THREE.PMREMGenerator(renderer), bild = pmrem.fromScene(s).texture;
  pmrem.dispose(); for (const w of weg) w.dispose();
  return bild;
}
