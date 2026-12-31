/**
 * Die Ameisenstadt allein, ohne Haus und Runde: zum Ansehen, Nachbessern und Messen. Schalter in der Adresse: guete=hoch|niedrig, startwert=<Zahl>, zeit=<Sekunden>, mit der
 * es losgeht; laeuft=0 hält an. Ziehen dreht, das Mausrad rückt heran, ein Doppelklick erschreckt sie. Auf `window.ameisen` liegt `bild(kamera, zeit)` für Aufnahmen.
 */
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';

import { RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { baueAmeisenstadt, DREHUNG } from '../modelle/wildgarten/ameisenstadt';

const wahl = new URLSearchParams(location.search), zahl = (n: string, sonst: number): number => Number(wahl.get(n) ?? sonst);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), szene = new Scene(), kamera = new PerspectiveCamera(60, 1, 0.05, 200);
document.body.append(renderer.domElement);
const stadt = baueAmeisenstadt({ guete: wahl.get('guete') === 'niedrig' ? 'niedrig' : 'hoch' });
szene.add(stadt.gruppe);
let zeit = zahl('zeit', 5), gier = 0, neigung = 0.95, weit = 4.2, war = performance.now();
const passe = (): void => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); };
addEventListener('resize', passe); passe();
/** Örtlich: von, nach, Öffnung. */
type Blick = readonly [x: number, y: number, z: number, zx: number, zy: number, zz: number, f: number];
const stelle = ([x, y, z, zx, zy, zz, f]: Blick): void => {
  const c = Math.cos(DREHUNG), s = Math.sin(DREHUNG), ins = (a: number, b: number): [number, number] => [RIESENBAUM.x + a * c + b * s, RIESENBAUM.z - a * s + b * c], [kx, kz] = ins(x, z), [hx, hz] = ins(zx, zz);
  kamera.position.set(kx, y, kz); kamera.lookAt(hx, zy, hz); kamera.fov = f; kamera.updateProjectionMatrix(); kamera.updateMatrixWorld(true);
};
const zeichne = (dt: number): void => { stadt.stelle({ zeit, kamera, startwert: zahl('startwert', 7), figur: null }, dt); renderer.render(szene, kamera); };
Object.assign(window, { ameisen: { stadt, renderer, kamera, bild(b: Blick, um: number) { stelle(b); const ab = zeit; zeit = um; for (let i = 0; i < 400; i++) stadt.stelle({ zeit, kamera, startwert: zahl('startwert', 7), figur: null }, 0.05); zeichne(Math.max(0, um - ab)); return renderer.info.render; } } });
if (wahl.get('laeuft') !== '0') {
  addEventListener('pointermove', (e) => { if (e.buttons) { gier -= e.movementX * 0.006; neigung = Math.max(0.2, Math.min(1.5, neigung + e.movementY * 0.005)); } });
  addEventListener('wheel', (e) => { weit = Math.max(1.5, Math.min(9, weit + e.deltaY * 0.004)); });
  addEventListener('dblclick', () => stadt.erschrecke({ x: RIESENBAUM.x, y: 0, z: RIESENBAUM.z }, zeit));
  const lauf = (): void => {
    const jetzt = performance.now(), dt = Math.min(0.1, (jetzt - war) / 1000); war = jetzt; zeit += dt;
    stelle([Math.sin(gier) * Math.cos(neigung) * weit, -1.2 + Math.sin(neigung) * weit, Math.cos(gier) * Math.cos(neigung) * weit, 0, -1.2, 0, 62]);
    zeichne(dt); requestAnimationFrame(lauf);
  };
  lauf();
}
