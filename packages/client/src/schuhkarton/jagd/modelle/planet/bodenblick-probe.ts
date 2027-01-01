/**
 * Der Bodenblick allein, ohne Server: `?t=0.5` zeigt ein Bild, `?film=1` lässt ihn laufen (DAUER Sekunden, in Schleife; `&dauer=3` kürzer).
 * `&guete=niedrig` und `&sanft=1` wie im Spiel. Auf `window.bodenblick` liegt `bild(t)` für Aufnahmen.
 */
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';

import { baueBodenblick } from './bodenblick';
import { DAUER } from './bodenblick-takt';

const wahl = new URLSearchParams(location.search), blick = baueBodenblick(wahl.get('guete') === 'niedrig' ? 'niedrig' : 'hoch', wahl.get('sanft') === '1');
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), szene = new Scene(), auge = new PerspectiveCamera(60, 1, 0.1, 500);
document.body.append(renderer.domElement);
szene.add(blick.gruppe);
let t = Number(wahl.get('t') ?? 0.5);
const zeichne = (): void => {
  blick.stelle(t);
  const k = blick.kamera(t);
  auge.position.set(k.lage.x, k.lage.y, k.lage.z); auge.fov = k.oeffnung; auge.updateProjectionMatrix(); auge.lookAt(k.blick.x, k.blick.y, k.blick.z);
  renderer.render(szene, auge);
};
const passe = (): void => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight); auge.aspect = innerWidth / innerHeight; zeichne(); };
addEventListener('resize', passe); passe();
Object.assign(window, { bodenblick: { bild(x: number) { t = x; zeichne(); return { aufrufe: renderer.info.render.calls, dreiecke: renderer.info.render.triangles }; } } });
if (wahl.get('film') === '1') { const ab = performance.now(), dauer = Number(wahl.get('dauer') ?? DAUER); (function lauf() { t = (((performance.now() - ab) / 1000) % dauer) / dauer; zeichne(); requestAnimationFrame(lauf); })(); }
