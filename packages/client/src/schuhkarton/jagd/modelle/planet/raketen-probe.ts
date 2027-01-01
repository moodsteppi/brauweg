/**
 * Die Raketen allein, ohne Server und ohne das Bild der Scheiben: Zwei schlichte Erden stehen genau dort, wo verlauf.ts sie hat. `?u=0.44` zeigt ein Bild, `?film=1` spielt die Raketenzeit in Schleife.
 * `&guete=niedrig` wie am alten Handy, `&abstand=` rückt näher. Auf `window.raketen` liegt `bild(u, zeit)`.
 */
import { Color, Mesh, PerspectiveCamera, Scene, ShaderMaterial, SphereGeometry, TextureLoader, Vector2, Vector3, WebGLRenderer, RepeatWrapping } from 'three';

import { RAHMEN } from './rahmen';
import { HALBMESSER } from './shader';
import { Raketen } from './raketen';
import { erden, filmU, groesse, PHASE, sog } from './verlauf';

const wahl = new URLSearchParams(location.search), fein = wahl.get('guete') !== 'niedrig';
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), szene = new Scene(), auge = new PerspectiveCamera(60, 1, 0.05, 300);
document.body.append(renderer.domElement);
szene.background = new Color('#05060d');
const werte = { uMitte: { value: new Vector3() }, uHalb: { value: new Vector2(1.3, 1.3) }, uErde: { value: [new Vector3(), new Vector3()] }, uGross: { value: 1 }, uSog: { value: 0 }, uU: { value: 0 }, uFunk: { value: 0 } };
const farbe = new TextureLoader().load(`${import.meta.env.BASE_URL}spiele/schuhkarton/planet/farbe.webp`, () => zeichne());
farbe.wrapS = RepeatWrapping;
for (const i of [0, 1]) {
  const erde = new Mesh(new SphereGeometry(HALBMESSER, 96, 64), new ShaderMaterial({
    uniforms: { ...werte, tFarbe: { value: farbe }, uNr: { value: i } },
    vertexShader: /* glsl */ `uniform int uNr; varying vec2 vUv; varying vec3 vN;
      ${RAHMEN}
      void main() { float mass; vUv = uv + vec2(float(uNr) * 0.37, 0.0); vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(inDieWelt(uErde[uNr] + position * uGross, mass), 1.0); }`,
    fragmentShader: /* glsl */ `uniform sampler2D tFarbe; varying vec2 vUv; varying vec3 vN;
      void main() { float tag = smoothstep(-0.25, 0.6, dot(normalize(vN), normalize(vec3(-0.75, 0.45, 0.35)))); gl_FragColor = vec4(texture2D(tFarbe, vUv).rgb * (0.07 + 0.8 * tag) + vec3(0.1, 0.3, 0.7) * pow(1.0 - abs(vN.z), 4.0) * 0.4, 1.0); }`,
  }));
  erde.frustumCulled = false;
  szene.add(erde);
}
const raketen = new Raketen(fein, werte);
szene.add(...raketen.netze);
let u = Number(wahl.get('u') ?? 0.44), zeit = 0;
function zeichne(): void {
  werte.uU.value = u; werte.uFunk.value = zeit; werte.uGross.value = groesse(u); werte.uSog.value = sog(u);
  erden(u).forEach((o, i) => werte.uErde.value[i]!.set(...o));
  raketen.stelle(u);
  const gier = Math.PI, neigung = 0.12, abstand = Number(wahl.get('abstand') ?? 6);
  auge.position.set(Math.sin(gier) * Math.cos(neigung) * abstand, Math.sin(neigung) * abstand, Math.cos(gier) * Math.cos(neigung) * abstand);
  auge.lookAt(0, 0, 0);
  renderer.render(szene, auge);
}
const passe = (): void => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight); auge.aspect = innerWidth / innerHeight; auge.updateProjectionMatrix(); zeichne(); };
addEventListener('resize', passe); passe();
Object.assign(window, { raketen: { bild(x: number, um = 1) { u = x; zeit = um; zeichne(); return { aufrufe: renderer.info.render.calls - 2, dreiecke: renderer.info.render.triangles }; } } });
if (wahl.get('film') === '1') { const ab = performance.now(); (function lauf() { zeit = (performance.now() - ab) / 1000; u = filmU(2.4 + (zeit % 5.4)); if (u < PHASE.raketen.von) u = PHASE.raketen.von; zeichne(); requestAnimationFrame(lauf); })(); }
