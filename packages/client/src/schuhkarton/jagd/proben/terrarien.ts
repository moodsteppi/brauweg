/**
 * Der Terrarienraum allein, ohne Haus und Runde: zum Ansehen, Nachbessern und Messen. Wände und Boden sind hier nur Platzhalter, im Spiel baut sie zimmer.ts.
 * Schalter in der Adresse: guete=hoch|niedrig, sicht=mensch|alien (Wände und alles Hohe weg), regeln=1 zeigt dazu die Hindernisse aus dem Kern als Drahtkästen, laeuft=0 hält an.
 * Ziehen dreht, das Mausrad geht vor. Auf `window.terrarien` liegt `bild([x, y, z, zx, zy, zz, Öffnung], zeit)` für Aufnahmen und `zahl()` für die Kosten.
 */
import { BoxGeometry, Color, DirectionalLight, EdgesGeometry, Group, HemisphereLight, LineBasicMaterial, LineSegments, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer, type Bone } from 'three';

import { MOEBEL } from '@brauweg/schuhkarton-kern/jagd/arena';
import { FUTTERTISCH, TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { baueMensch } from '../../modelle/mensch';
import { amBoden, Bastler, lage, wuerfel } from '../../modelle/stil-haus';
import { baueBiosphaere } from '../modelle/biosphaere';
import { alsUmriss, SCHNITT, type Abteil, type Haus } from '../modelle/formen';
import { baueSpacarium, Spacariumleben } from '../modelle/spacarium/spacarium';
import { baueTerrarienraum, Terrarienleben } from '../modelle/terrarien/raum';

const wahl = new URLSearchParams(location.search), guete = wahl.get('guete') === 'niedrig' ? 'niedrig' : 'hoch', fein = guete === 'hoch', alien = wahl.get('sicht') === 'alien', T = TERRARIENRAUM;
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), szene = new Scene(), kamera = new PerspectiveCamera(60, 1, 0.05, 300);
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = fein; renderer.shadowMap.type = PCFShadowMap; renderer.info.autoReset = false;
szene.background = new Color('#8a7f9a');
const k = new Bastler(), je = (was: string): Bone => k.gelenk(`${was}-terrarien`), a: Abteil = { k, boden: je('boden'), fest: je('fest'), krone: je('krone'), wand: je('wand'), oben: je('oben'), loch: je('loch') }, h = { terrarien: a } as unknown as Haus;
const gruppe = new Group(), hoch = alien ? SCHNITT : 12, lack = { farbe: '#4d4a72', muster: 'papier', gross: 2 } as const, sockel = { farbe: '#37475a', muster: 'dielen', gross: 2 } as const;
k.an(a.boden, () => { k.bei(amBoden(0, 0, 0), () => k.blatt(alsUmriss({ ...T, z0: 46 }), { farbe: '#57506f', muster: 'papier', gross: 2 })); for (let i = 0; i < 14; i++) for (let j = 0; j < 9; j++) if ((i + j) % 2) k.bei(amBoden(T.x0 + i * 2 + 1, 0.006, T.z0 + j * 2 + 0.6), () => k.blatt([[-0.98, -0.98], [0.98, -0.98], [0.98, 0.98], [-0.98, 0.98]], { farbe: '#625a7d', muster: 'papier', gross: 2 })); });
for (const [x, z, w, b, loch] of [[T.x0, T.z1, Math.PI / 2, T.z1 - T.z0, null], [T.x1, T.z0, -Math.PI / 2, T.z1 - T.z0, null], [T.x1, T.z1, Math.PI, T.x1 - T.x0, null], [T.x0, T.z0, 0, T.x1 - T.x0, [18.4, 24.4]]] as const) k.an(a.boden, () => k.bei(lage(x, 0, z, w), () => {
  for (const [u, v] of loch ? [[0, loch[0]], [loch[1], b]] as const : [[0, b]] as const) { k.blatt([[u, 0], [v, 0], [v, Math.min(2, hoch)], [u, Math.min(2, hoch)]], { ...sockel, linie: 1.4 }); if (hoch > 2) k.blatt([[u, 2], [v, 2], [v, hoch], [u, hoch]], { ...lack, linie: 1.4 }); }
}));
baueTerrarienraum(h, wuerfel(131), fein); baueSpacarium(h, fein);
if (wahl.get('momo') !== '0') baueBiosphaere(a, wuerfel(83), fein);
const leben = new Terrarienleben(h, fein, wahl.get('sanft') === '1'), all = new Spacariumleben(fein, wahl.get('sanft') === '1'), fertig = k.fertig(gruppe, guete, fein ? 0.6 : 0.9);
fertig.verstecke(alien ? [a.wand, a.oben, a.loch, ...leben.verborgen(1)] : [a.krone]);
gruppe.add(...leben.netze, ...all.netze);
// Der Futtertisch ist für das Alien nur Glas; seine Beine baut moebelbau.ts.
szene.add(gruppe);
const sonne = new DirectionalLight('#fff3da', 2); sonne.position.set(40, 52, 70); sonne.target.position.set(50, 0, 55); sonne.castShadow = fein; sonne.shadow.mapSize.setScalar(2048); Object.assign(sonne.shadow, { bias: -0.0006, normalBias: 0.03 }); Object.assign(sonne.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 });
szene.add(new HemisphereLight('#ffffff', '#c9b48c', 1.6), sonne, sonne.target);
if (wahl.get('regeln') === '1') for (const m of [...MOEBEL.filter((e) => e.x > T.x0 && e.x < T.x1 + 0.1 && e.z > T.z0), { x: (FUTTERTISCH.x0 + FUTTERTISCH.x1) / 2, z: (FUTTERTISCH.z0 + FUTTERTISCH.z1) / 2, b: 7, t: 3.1, y: 3, dicke: 0.4 }]) { const d = m.dicke ?? m.y, l = new LineSegments(new EdgesGeometry(new BoxGeometry(m.b, d, m.t)), new LineBasicMaterial({ color: '#ff2020' })); l.position.set(m.x, m.y - d / 2, m.z); szene.add(l); }
/** Zum Vergleich der Größe steht jemand da: auf dem Boden und auf jedem Deckel. */
const leute = (wahl.get('leute') ?? '').split(';').filter(Boolean).map((s) => s.split(',').map(Number)).map(([x, y, z, w], i) => { const m = baueMensch({ guete, farbe: i as 0 }); m.gruppe.position.set(x!, y!, z!); m.gruppe.rotation.y = w ?? 0; szene.add(m.gruppe); return m; });

type Blick = readonly [x: number, y: number, z: number, zx: number, zy: number, zz: number, f: number];
let zeit = 0;
const passe = (): void => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); };
addEventListener('resize', passe); passe();
const schau = ([x, y, z, zx, zy, zz, f]: Blick): void => { kamera.position.set(x, y, z); kamera.lookAt(zx, zy, zz); kamera.fov = f; kamera.updateProjectionMatrix(); kamera.updateMatrixWorld(true); };
const zeichne = (dt: number): void => { zeit += dt; fertig.uniformen.uTag.value = 1; leben.aktualisieren(dt, alien ? 1 : 0); all.gaeste(leute.map((m) => m.gruppe.position)); for (let d = dt; d > 0; d -= 0.2) { all.netze[0]!.onBeforeRender(...([] as unknown as Parameters<(typeof all.netze)[0]['onBeforeRender']>)); all.aktualisieren(Math.min(0.2, d)); } for (const m of leute) m.aktualisieren?.(dt); renderer.info.reset(); renderer.render(szene, kamera); };
Object.assign(window, { terrarien: { leben, all, leute, renderer, szene, bild(b: Blick, um: number) { schau(b); leben.neu(); all.neu(); zeit = 0; zeichne(0); zeichne(um); zeichne(0); }, zahl: () => ({ dreiecke: gruppe.children.map((o) => `${o.name} ${((o as unknown as { geometry?: { index: { count: number } } }).geometry?.index.count ?? 0) / 3}`).filter((s) => !s.endsWith(' 0')), aufrufe: renderer.info.render.calls }) } });
if (wahl.get('laeuft') !== '0') {
  let gier = 0.3, neigung = -0.05, x = 52.5, z = 58, war = performance.now();
  addEventListener('pointermove', (e) => { if (e.buttons) { gier += e.movementX * 0.005; neigung = Math.max(-1.2, Math.min(1.2, neigung + e.movementY * 0.004)); } });
  addEventListener('wheel', (e) => { x += Math.sin(gier) * -e.deltaY * 0.004; z += Math.cos(gier) * -e.deltaY * 0.004; });
  const lauf = (): void => { const jetzt = performance.now(), dt = Math.min(0.1, (jetzt - war) / 1000); war = jetzt; schau([x, 1.9, z, x + Math.sin(gier), 1.9 - Math.sin(neigung), z + Math.cos(gier), 62]); zeichne(dt); requestAnimationFrame(lauf); };
  lauf();
}
