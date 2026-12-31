/**
 * Die Ameisenstadt allein, ohne Haus und Runde: zum Ansehen, Nachbessern und Messen. Schalter in der Adresse: guete=hoch|niedrig, startwert=<Zahl>, zeit=<Sekunden>, mit der
 * es losgeht; laeuft=0 hält an; draussen=1 zeigt statt der Stadt die Straße im Garten, mit einem Klotz als Mensch bei mx=, mz=. Ziehen dreht, das Mausrad rückt heran, ein Doppelklick erschreckt sie. Auf `window.ameisen` liegt `bild(kamera, zeit)` für Aufnahmen.
 */
import { AmbientLight, BoxGeometry, DirectionalLight, Mesh, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three';

import { RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { baueAmeisenstadt, DREHUNG } from '../modelle/wildgarten/ameisenstadt';
import { baueStrassen } from '../modelle/wildgarten/ameisenstrasse';

const wahl = new URLSearchParams(location.search), zahl = (n: string, sonst: number): number => Number(wahl.get(n) ?? sonst);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), szene = new Scene(), kamera = new PerspectiveCamera(60, 1, 0.05, 200);
document.body.append(renderer.domElement);
const stadt = baueAmeisenstadt({ guete: wahl.get('guete') === 'niedrig' ? 'niedrig' : 'hoch' });
szene.add(stadt.gruppe);
const draussen = wahl.get('draussen') === '1' ? baueStrassen({ guete: 'hoch' }) : null, mensch = wahl.has('mx') ? [{ x: zahl('mx', 0), y: 0, z: zahl('mz', 0) }] : [];
if (draussen) {
  const rasen = new Mesh(new PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: '#8fc06a' })), sonne = new DirectionalLight('#ffffff', 2); rasen.position.set(0, 0, 70); sonne.position.set(3, 8, 4);
  szene.add(draussen.gruppe, rasen, new AmbientLight('#ffffff', 1.6), sonne);
  for (const m of mensch) { const k = new Mesh(new BoxGeometry(0.4, 1.4, 0.3), new MeshLambertMaterial({ color: '#4a8fb0' })); k.position.set(m.x, 0.7, m.z); szene.add(k); }
}
let zeit = zahl('zeit', 5), gier = 0, neigung = 0.95, weit = 4.2, war = performance.now();
const passe = (): void => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); };
addEventListener('resize', passe); passe();
/** Örtlich: von, nach, Öffnung. */
type Blick = readonly [x: number, y: number, z: number, zx: number, zy: number, zz: number, f: number];
const stelle = ([x, y, z, zx, zy, zz, f]: Blick): void => {
  const c = Math.cos(DREHUNG), s = Math.sin(DREHUNG), ins = (a: number, b: number): [number, number] => [RIESENBAUM.x + a * c + b * s, RIESENBAUM.z - a * s + b * c], [kx, kz] = ins(x, z), [hx, hz] = ins(zx, zz);
  kamera.position.set(kx, y, kz); kamera.lookAt(hx, zy, hz); kamera.fov = f; kamera.updateProjectionMatrix(); kamera.updateMatrixWorld(true);
};
const zeichne = (dt: number): void => { draussen?.stelle({ zeit, kamera, menschen: mensch }, dt); stadt.stelle({ zeit, kamera, startwert: zahl('startwert', 7), figur: null }, dt); renderer.render(szene, kamera); };
Object.assign(window, { ameisen: { stadt, renderer, kamera, welt([x, y, z, zx, zy, zz, f]: Blick, um: number) { kamera.position.set(x, y, z); kamera.lookAt(zx, zy, zz); kamera.fov = f; kamera.updateProjectionMatrix(); kamera.updateMatrixWorld(true); for (let i = 0; i < 40; i++) { zeit = um - 3 + i * 0.077; draussen?.stelle({ zeit, kamera, menschen: mensch }, 0.08); } zeit = um; zeichne(0.02); }, bild(b: Blick, um: number) { stelle(b); const ab = zeit; zeit = um; for (let i = 0; i < 400; i++) stadt.stelle({ zeit, kamera, startwert: zahl('startwert', 7), figur: null }, 0.05); zeichne(Math.max(0, um - ab)); return renderer.info.render; } } });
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
