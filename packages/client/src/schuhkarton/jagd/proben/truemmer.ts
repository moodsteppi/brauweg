/**
 * Die Trümmer der Inkursion allein, vor zwei einfach gemalten Erden: So sieht man sie, ohne dass das ganze Bild in den Scheiben fertig sein muss.
 * `?u=0.7` zeigt diese Stelle, `?laeuft=1` spielt vom Stoß bis zum Ende und zurück, `?guete=niedrig` spart. `?abstand=`, `?gier=`, `?neigung=`, `?weit=` stellen die Kamera. Auf `window.truemmer` liegt `bild(u)`.
 */
import { BoxGeometry, Color, Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer } from 'three';

import { MITTE, SCHEIBE } from '../modelle/planet/fenster';
import { FERNE } from '../modelle/planet/rahmen';
import { PUNKTE } from '../modelle/planet/shader';
import { Truemmer } from '../modelle/planet/truemmer';
import { ACHSE, erden, groesse, halberAbstand, PHASE } from '../modelle/planet/verlauf';
import { ladePlaneten } from '../modelle/flucht/wurmstoffe';

const wahl = new URLSearchParams(location.search), zahl = (n: string, sonst: number): number => Number(wahl.get(n) ?? sonst), fein = wahl.get('guete') !== 'niedrig';
const maler = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), szene = new Scene(), kamera = new PerspectiveCamera(zahl('weit', 56), 1, 0.05, 300);
document.body.append(maler.domElement);
szene.background = new Color('#1b1826');
const uniforms: ShaderMaterial['uniforms'] = {
  uMitte: { value: new Vector3(MITTE.x, MITTE.y, MITTE.z) }, uHalb: { value: new Vector2(SCHEIBE.halb, (SCHEIBE.oben - SCHEIBE.unten) / 2) }, uSonne: { value: new Vector3(0, 1, 0) }, uZeit: { value: 20 }, uDa: { value: 0 }, uSchiffe: { value: Array.from({ length: 5 }, () => new Vector3(0, 1, 0)) },
  tFarbe: { value: null }, tHoehe: { value: null }, tWolken: { value: null }, tLichter: { value: null }, uFunk: { value: 0 }, uU: { value: 0 }, uErde: { value: [new Vector3(), new Vector3()] }, uGross: { value: 1 }, uNaht: { value: 0 },
};
/** Nur ein Platzhalter für das Bild in den Scheiben: zwei Erden, eine glühende Naht, am Ende ein Punkt. */
const scheiben = new Mesh(new BoxGeometry(2 * SCHEIBE.halb, SCHEIBE.oben - SCHEIBE.unten, 2 * SCHEIBE.halb).translate(MITTE.x, MITTE.y, MITTE.z), new ShaderMaterial({
  uniforms, defines: { LUFTSCHRITTE: 4 },
  vertexShader: 'varying vec3 vWelt; varying vec3 vMitte; varying vec3 vNormale; void main() { vWelt = position; vMitte = vec3(0.0); vNormale = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    #define main scheibe
    ${PUNKTE}
    #undef main
    uniform float uU; uniform vec3 uErde[2]; uniform float uGross; uniform float uNaht;
    void main() {
      vec3 d = normalize(vWelt - cameraPosition), weg = cameraPosition - uMitte; float echt = length(weg);
      vec3 hinten = weg / echt, oben = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), rechts = normalize(cross(oben, hinten)), hoch = cross(hinten, rechts), o = vec3(0.0, 0.0, ${FERNE}), s = vec3(dot(d, rechts), dot(d, hoch), dot(d, hinten));
      float pixel = length(fwidth(d)), tp = 1e5; vec3 c = weltall(d, pixel), A = vec3(${ACHSE.join(', ')}), sonne = normalize(vec3(0.47, 0.2, -0.86)); float r = R * uGross;
      for (int i = 0; i < 2; i++) {
        float t = r > 0.02 ? kugel(o, s, uErde[i], r) : -1.0; if (t < 0.0 || t > tp) continue; tp = t;
        vec3 p = o + s * t, n = (p - uErde[i]) / r; float ab = length(vec2(length(p - A * dot(p, A)) - uNaht, dot(p, A)));
        c = uDa > 0.5 ? erde(n.zyx * (i == 0 ? 1.0 : -1.0), -s.zyx, sonne.zyx * (i == 0 ? 1.0 : -1.0), pixel * tp / r) : vec3(0.02, 0.06, 0.16);
        c += (vec3(1.6, 0.5, 0.1) * exp(-ab * 0.9) + vec3(2.5, 1.9, 1.0) * exp(-ab * ab * 9.0)) * step(${PHASE.stoss.toFixed(3)}, uU);
      }
      gl_FragColor = vec4(c, 1.0);
    }`,
}));
ladePlaneten(scheiben.material);
const truemmer = new Truemmer(fein, uniforms);
szene.add(scheiben, ...truemmer.netze);
const stelle = (u: number): void => {
  uniforms.uU!.value = u; uniforms.uGross!.value = u >= PHASE.implosion ? 0 : groesse(u); uniforms.uNaht!.value = Math.sqrt(Math.max(0, 25 * groesse(u) ** 2 - halberAbstand(u) ** 2));
  erden(u).forEach((e, i) => (uniforms.uErde!.value as Vector3[])[i]!.set(...e));
  truemmer.stelle(u);
};
const passe = (): void => { maler.setPixelRatio(devicePixelRatio); maler.setSize(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); };
addEventListener('resize', passe); passe();
const gier = zahl('gier', Math.PI), neigung = zahl('neigung', 0.3), abstand = zahl('abstand', 6);
kamera.position.set(MITTE.x + Math.sin(gier) * Math.cos(neigung) * abstand, MITTE.y + Math.sin(neigung) * abstand, MITTE.z + Math.cos(gier) * Math.cos(neigung) * abstand); kamera.lookAt(MITTE.x, MITTE.y, MITTE.z);
const bild = (u: number): void => { stelle(u); maler.render(szene, kamera); };
Object.assign(window, { truemmer: { bild, da: () => uniforms.uDa!.value === 1 } });
if (wahl.has('laeuft')) (function lauf() { const t = (performance.now() / 1000) % 9, u = PHASE.stoss + (1 - PHASE.stoss) * (t < 6 ? t / 6 : 1 - (t - 6) / 3); uniforms.uFunk!.value = performance.now() / 1000; bild(u); requestAnimationFrame(lauf); })();
else bild(zahl('u', 0.7));
