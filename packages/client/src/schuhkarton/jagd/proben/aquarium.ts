/**
 * Das große Aquarium allein, ohne Haus und Runde: zum Ansehen, Nachbessern und Messen. Wände und Boden vom Zimmer sind Platzhalter.
 * Schalter in der Adresse: guete=hoch|niedrig, sicht=mensch|alien, leute=x,y,z,gier;… stellt Figuren hin, fisch=0…3 mit gier=… hält einen Reitfisch zum Ansehen an.
 * Auf `window.aquarium` liegt `bild([x, y, z, zx, zy, zz, Öffnung], zeit)` für Aufnahmen und `zahl()` für die Kosten.
 */
import { Color, DirectionalLight, HemisphereLight, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from 'three';

import { neueFische } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { baueMensch } from '../../modelle/mensch';
import { amBoden, Bastler, lage, Stoffsatz } from '../../modelle/stil-haus';
import { baueAquarium } from '../modelle/aquarium';
import { alsUmriss, SCHNITT } from '../modelle/formen';
import { auskunft } from '../modelle/raumblick';

const wahl = new URLSearchParams(location.search), guete = wahl.get('guete') === 'niedrig' ? 'niedrig' : 'hoch', alien = wahl.get('sicht') === 'alien', T = TERRARIENRAUM, tief = alien ? 1 : 0;
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), szene = new Scene(), kamera = new PerspectiveCamera(60, 1, 0.05, 300), satz = new Stoffsatz(guete), k = new Bastler();
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = guete === 'hoch'; renderer.shadowMap.type = PCFShadowMap; renderer.info.autoReset = false;
szene.background = new Color('#8a7f9a');
const hoch = alien ? SCHNITT : 12;
k.bei(amBoden(0, 0, 0), () => k.blatt(alsUmriss({ ...T, z0: 46 }), { farbe: '#57506f', muster: 'papier', gross: 2 }));
for (const [x, z, w, b] of [[T.x0, T.z1, Math.PI / 2, T.z1 - T.z0], [T.x1, T.z0, -Math.PI / 2, T.z1 - T.z0], [T.x1, T.z1, Math.PI, T.x1 - T.x0], [T.x0, T.z0, 0, T.x1 - T.x0]] as const) k.bei(lage(x, 0, z, w), () => k.blatt([[0, 0], [b, 0], [b, hoch], [0, hoch]], { farbe: '#4d4a72', muster: 'papier', gross: 2 }));
if (!alien) k.bei(lage(T.x0, 12, T.z0, 0, Math.PI / 2), () => k.blatt([[0, 0], [T.x1 - T.x0, 0], [T.x1 - T.x0, T.z1 - T.z0], [0, T.z1 - T.z0]], { farbe: '#6a6590' }));
k.fertig(szene, guete, 0.6, satz);
const becken = baueAquarium(guete, satz, wahl.get('sanft') === '1');
szene.add(becken.gruppe);
const sonne = new DirectionalLight('#fff3da', 2); sonne.position.set(40, 52, 70); sonne.target.position.set(55, 0, 58); sonne.castShadow = guete === 'hoch'; sonne.shadow.mapSize.setScalar(2048); Object.assign(sonne.shadow, { bias: -0.0006, normalBias: 0.03 }); Object.assign(sonne.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 140 });
szene.add(new HemisphereLight('#ffffff', '#c9b48c', 1.6), sonne, sonne.target);
const leute = (wahl.get('leute') ?? '').split(';').filter(Boolean).map((s) => s.split(',').map(Number)).map(([x, y, z, w], i) => { const m = baueMensch({ guete, farbe: i as 0 }); m.gruppe.position.set(x!, y!, z!); m.gruppe.rotation.y = w ?? 0; szene.add(m.gruppe); return m; });

type Blick = readonly [x: number, y: number, z: number, zx: number, zy: number, zz: number, f: number];
const passe = (): void => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); };
addEventListener('resize', passe); passe();
const schau = ([x, y, z, zx, zy, zz, f]: Blick): void => { kamera.position.set(x, y, z); kamera.lookAt(zx, zy, zz); kamera.fov = f; kamera.updateProjectionMatrix(); kamera.updateMatrixWorld(true); };
/** Alle Figuren der Seite, und wo sich ein Fisch an einer festen Stelle ansehen lässt. */
const fuesse = leute.map((m) => m.gruppe.position), schaukasten = Number(wahl.get('fisch') ?? -1);
let zeit = 0;
const stelle = (dt: number): void => { zeit += dt; becken.stelle({ zeit, fische: neueFische().map((f) => (f.nr === schaukasten ? { ...f, reiter: 0 } : f)), geritten: () => ({ x: 57, y: 5, z: 60.4, winkel: Number(wahl.get('gier') ?? 1.2), neigung: 0 }), leute: fuesse, hand: null }); becken.aktualisieren(dt, tief); };
const zeichne = (dt: number): void => { Object.assign(auskunft(kamera), { tief: alien }); stelle(dt); for (const m of leute) m.aktualisieren?.(dt); renderer.info.reset(); renderer.render(szene, kamera); };
Object.assign(window, { aquarium: { becken, renderer, szene, bild(b: Blick, um: number) { schau(b); zeichne(0); for (let t = 0; t < um; t += 1 / 30) stelle(1 / 30); zeichne(0); return { dreiecke: renderer.info.render.triangles, aufrufe: renderer.info.render.calls }; } } });
if (wahl.get('laeuft') !== '0') {
  let gier = 0, neigung = 0, x = 56, z = 52, y = 2.5, war = performance.now();
  addEventListener('pointermove', (e) => { if (e.buttons) { gier += e.movementX * 0.005; neigung = Math.max(-1.2, Math.min(1.2, neigung + e.movementY * 0.004)); } });
  addEventListener('wheel', (e) => { const l = -e.deltaY * 0.004; x += Math.sin(gier) * l * Math.cos(neigung); z += Math.cos(gier) * l * Math.cos(neigung); y -= Math.sin(neigung) * l; });
  const lauf = (): void => { const jetzt = performance.now(), dt = Math.min(0.1, (jetzt - war) / 1000); war = jetzt; schau([x, y, z, x + Math.sin(gier), y - Math.sin(neigung), z + Math.cos(gier), 62]); zeichne(dt); requestAnimationFrame(lauf); };
  lauf();
}
