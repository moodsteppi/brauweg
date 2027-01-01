/**
 * Der kleine Planet allein: sein Tisch samt Scheiben, darunter ein Boden. Zum Ansehen und Nachbessern. Ziehen geht um ihn herum, das Mausrad näher und weiter.
 * `?guete=niedrig` spart wie am alten Handy. `?u=0.5` zeigt die Inkursion an dieser Stelle, `?film=1` spielt sie in einer Schleife (19,5 s: vier Einstellungen und zurück).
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
/**
 * `?film=1`: vier Einstellungen und zurück. Je Bild eine Zeile: Sekunde, `u`, Blickrichtung, Neigung, Abstand, Öffnungswinkel. Zwischen zwei Zeilen derselben
 * Einstellung fährt die Kamera weich; steht zweimal dieselbe Sekunde, ist dort ein Schnitt.
 */
const FAHRT: readonly (readonly [number, number, number, number, number, number])[] = [
  // Totale: Riss, zweite Erde, Beschuss bis zum Stoß.
  [0, 0, 3.14, 0.3, 6.6, 60], [1.6, 0.16, 3.1, 0.3, 6.3, 60], [7.2, 0.72, 2.8, 0.22, 5.6, 56],
  // Ganz nah an der Naht, die Brocken treiben auf einen zu.
  [7.2, 0.735, 3.25, 0.06, 3.7, 34], [10, 0.84, 3.05, 0.1, 3.3, 34],
  // Totale der Trümmer, alles treibt langsam auseinander.
  [10, 0.845, 3.5, 0.34, 7, 56], [13, 0.9, 3.3, 0.3, 7.4, 58],
  // Der Kern bricht aus.
  [13, 0.9, 3.14, 0.18, 4.4, 42], [15.5, 1, 3.14, 0.18, 3.9, 42],
  // In drei Sekunden zurück bis heil, und einen Augenblick so stehen lassen.
  [15.5, 1, 3.14, 0.3, 6.6, 60], [18.5, 0, 3.14, 0.3, 6.6, 60], [19.5, 0, 3.14, 0.3, 6.6, 60],
];
const film = wahl.has('film'), LANG = FAHRT[FAHRT.length - 1]![0];
const imFilm = (t: number): void => {
  const s = t % LANG;
  let i = 0;
  while (i + 2 < FAHRT.length && FAHRT[i + 1]![0] <= s) i++;
  const a = FAHRT[i]!, b = FAHRT[i + 1]!, x = Math.min(1, Math.max(0, (s - a[0]) / Math.max(1e-3, b[0] - a[0]))), weich = x * x * (3 - 2 * x);
  const je = (n: number): number => a[n]! + (b[n]! - a[n]!) * weich;
  u = a[1] + (b[1] - a[1]) * x; gier = je(2); neigung = je(3); abstand = je(4);
  kamera.fov = je(5); kamera.updateProjectionMatrix();
};
const stelle = (): void => { fenster.stelleInkursion(u, zeit); fenster.stelleHebel(Math.min(1, u * 12)); };
const zeichne = (): void => {
  kamera.position.set(P.x + Math.sin(gier) * Math.cos(neigung) * abstand, MITTE.y + Math.sin(neigung) * abstand, P.z + Math.cos(gier) * Math.cos(neigung) * abstand);
  kamera.lookAt(MITTE.x, MITTE.y - 0.1, MITTE.z);
  fertig.uniformen.uTag.value = 1;
  renderer.render(szene, kamera);
};
Object.assign(window, { planet: { film(t: number) { imFilm(t); fenster.aktualisieren(t - zeit, 0); zeit = t; stelle(); zeichne(); }, bild(g: number, n: number, d: number, um: number, wie = u, weit = kamera.fov) { gier = g; neigung = n; abstand = d; u = wie; kamera.fov = weit; kamera.updateProjectionMatrix(); fenster.aktualisieren(um - zeit, 0); zeit = um; stelle(); zeichne(); } } });
addEventListener('pointermove', (e) => { if (e.buttons) { gier -= e.movementX * 0.008; neigung = Math.max(-0.4, Math.min(1.45, neigung + e.movementY * 0.006)); } });
addEventListener('wheel', (e) => { abstand = Math.max(1.6, Math.min(16, abstand + e.deltaY * 0.004)); });
let war = performance.now();
if (wahl.get('laeuft') !== '0') (function lauf() { const jetzt = performance.now(), dt = Math.min(0.1, (jetzt - war) / 1000); war = jetzt; fenster.aktualisieren(dt, 0); zeit += dt; if (film) imFilm(zeit); stelle(); zeichne(); requestAnimationFrame(lauf); })();
else { stelle(); zeichne(); }
