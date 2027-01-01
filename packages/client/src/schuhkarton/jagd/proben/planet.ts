/**
 * Der kleine Planet allein: sein Tisch samt Scheiben, darunter ein Boden. Zum Ansehen und Nachbessern. Ziehen geht um ihn herum, das Mausrad näher und weiter.
 * `?guete=niedrig` spart wie am alten Handy. `?u=0.5` zeigt die Inkursion an dieser Stelle, `?film=1` spielt sie in einer Schleife vor und zurück.
 * `?gier=`, `?neigung=`, `?abstand=` stellen die Kamera. Auf `window.planet` liegt `bild(gier, neigung, abstand, zeit, u)` für Aufnahmen.
 */
import { Color, DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer, type Bone } from 'three';

import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { amBoden, Bastler } from '../../modelle/stil-haus';
import type { Haus } from '../modelle/formen';
import { MITTE, Planetenfenster } from '../modelle/planet/fenster';
import { bauePlanetentisch } from '../modelle/planet/tisch';

const wahl = new URLSearchParams(location.search), fein = wahl.get('guete') !== 'niedrig';
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), szene = new Scene(), kamera = new PerspectiveCamera(60, 1, 0.05, 300);
document.body.append(renderer.domElement);
szene.background = new Color('#6d6488');
const k = new Bastler(), je = (was: string): Bone => k.gelenk(`${was}-terrarien`), a = { k, boden: je('boden'), fest: je('fest'), krone: je('krone'), wand: je('wand'), oben: je('oben'), loch: je('loch') };
const gruppe = new Group(), h = { terrarien: a } as unknown as Haus, P = PLANETARIUM;
k.an(a.boden, () => k.bei(amBoden(P.x, 0, P.z), () => k.blatt([[-9, -9], [9, -9], [9, 9], [-9, 9]], { farbe: '#57506f', muster: 'dielen', gross: 2 })));
bauePlanetentisch(h, fein);
const fertig = k.fertig(gruppe, fein ? 'hoch' : 'niedrig', 0.6), fenster = new Planetenfenster(false, undefined, fein);
gruppe.add(...fenster.teile);
const sonne = new DirectionalLight('#fff3da', 2); sonne.position.set(P.x - 10, 30, P.z - 12); sonne.target.position.set(P.x, 0, P.z);
szene.add(gruppe, new HemisphereLight('#ffffff', '#c9b48c', 1.6), sonne, sonne.target);

const passe = (): void => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); };
addEventListener('resize', passe); passe();
let gier = Number(wahl.get('gier') ?? Math.PI), neigung = Number(wahl.get('neigung') ?? 0.35), abstand = Number(wahl.get('abstand') ?? 6), zeit = 0, u = Number(wahl.get('u') ?? 0);
/** `?film=1`: in 9 s von heil bis verkeilt, 2 s Pause, in 4 s zurückgedreht, 1 s heil, und von vorn. */
const film = wahl.has('film'), imFilm = (t: number): number => { const s = t % 16; return s < 9 ? s / 9 : s < 11 ? 1 : s < 15 ? 1 - (s - 11) / 4 : 0; };
const stelle = (): void => { fenster.stelleInkursion(u, zeit); fenster.stelleHebel(Math.min(1, u * 12)); };
const zeichne = (): void => {
  kamera.position.set(P.x + Math.sin(gier) * Math.cos(neigung) * abstand, MITTE.y + Math.sin(neigung) * abstand, P.z + Math.cos(gier) * Math.cos(neigung) * abstand);
  kamera.lookAt(MITTE.x, MITTE.y - 0.1, MITTE.z);
  fertig.uniformen.uTag.value = 1;
  renderer.render(szene, kamera);
};
Object.assign(window, { planet: { bild(g: number, n: number, d: number, um: number, wie = u) { gier = g; neigung = n; abstand = d; u = wie; fenster.aktualisieren(um - zeit, 0); zeit = um; stelle(); zeichne(); } } });
addEventListener('pointermove', (e) => { if (e.buttons) { gier -= e.movementX * 0.008; neigung = Math.max(-0.4, Math.min(1.45, neigung + e.movementY * 0.006)); } });
addEventListener('wheel', (e) => { abstand = Math.max(1.6, Math.min(16, abstand + e.deltaY * 0.004)); });
let war = performance.now();
if (wahl.get('laeuft') !== '0') (function lauf() { const jetzt = performance.now(), dt = Math.min(0.1, (jetzt - war) / 1000); war = jetzt; fenster.aktualisieren(dt, 0); zeit += dt; if (film) u = imFilm(zeit); stelle(); zeichne(); requestAnimationFrame(lauf); })();
else { stelle(); zeichne(); }
