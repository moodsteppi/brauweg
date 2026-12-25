/**
 * Probeseite für die Arena der Fangjagd mit Nachschub und Tisch. Licht wie in der Szene (`szene.ts`), Kameras
 * nach dem Regelwerk: das Alien mit ganzer Arena und mit rund 15 m Bildbreite, ein Mensch schräg von hinten.
 * Pappmenschen, Gläser und Alienkopf sind Klötze, nur damit Größe und Verdeckung zu beurteilen sind.
 *
 * `?bild=<name>` stellt ein Standbild: Die Zeit läuft dann nicht von selbst, sondern in festen Schritten.
 */
import {
  CapsuleGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, MeshToonMaterial, PCFShadowMap, PerspectiveCamera,
  Scene, SphereGeometry, Vector3, WebGLRenderer, type BufferGeometry, type Object3D,
} from 'three';

import { AUTOMAT, EBENE, GLAESER, GLASMASS, INNEN, KLAPPEN, WAGENMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import { ZUG } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Guete } from '../../modelle/schnittstellen';
import { baueArena } from '../modelle/arena';
import { baueNachschub, zugorte, type Automatzustand, type Klappenzustand } from '../modelle/nachschub';
import { baueTisch } from '../modelle/tisch';

const frage = new URLSearchParams(location.search);
const guete: Guete = frage.get('guete') === 'niedrig' ? 'niedrig' : 'hoch';
const bildname = frage.get('bild');

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: bildname !== null });
renderer.setPixelRatio(Math.min(devicePixelRatio, guete === 'hoch' ? 2 : 1.5));
renderer.shadowMap.enabled = guete === 'hoch';
renderer.shadowMap.type = PCFShadowMap;
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);

const szene = new Scene();
szene.background = new Color('#efe6d2');
const kamera = new PerspectiveCamera(36, 1, 0.1, 140);
const sonne = new DirectionalLight('#fff3da', 2);
sonne.castShadow = guete === 'hoch';
sonne.shadow.mapSize.setScalar(2048);
Object.assign(sonne.shadow, { bias: -0.0006, normalBias: 0.03 });
sonne.position.set(3, 26, 20);
sonne.target.position.set(INNEN.x1 / 2, 0, INNEN.z1 / 2);
Object.assign(sonne.shadow.camera, { left: -18, right: 18, top: 14, bottom: -14, near: 1, far: 60 });
szene.add(new HemisphereLight('#ffffff', '#c9b48c', 1.6), sonne, sonne.target);

const arena = baueArena({ guete }), nachschub = baueNachschub({ guete }), tisch = baueTisch({ guete });
szene.add(tisch.gruppe, arena.gruppe, nachschub.gruppe);

// ---------------------------------------------------------------- Platzhalter

const stoffe = new Map<string, MeshToonMaterial>();
function koerper(form: BufferGeometry, ton: string, x: number, y: number, z: number, in_: Object3D, deckt = 1): Mesh {
  let s = stoffe.get(ton);
  if (!s) stoffe.set(ton, (s = new MeshToonMaterial({ color: ton, transparent: deckt < 1, opacity: deckt })));
  const m = new Mesh(form, s);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = deckt === 1;
  in_.add(m);
  return m;
}
const menschen = ['#c2604f', '#5f97a8', '#dba63c', '#6f9f63', '#7a3358'].map((ton) => {
  const g = new Group();
  koerper(new CapsuleGeometry(0.22, 0.3, 4, 10), ton, 0, 0.37, 0, g);
  koerper(new SphereGeometry(0.24, 14, 10), '#f0c9a0', 0, 0.86, 0, g);
  szene.add(g);
  return g;
});
for (const g of GLAESER) koerper(new CylinderGeometry(GLASMASS.radius, GLASMASS.radius * 0.92, 2, 20, 1, true), '#cfe6ea', g.x, 1, g.z, szene, 0.4);
const alien = koerper(new SphereGeometry(1, 24, 16), '#9a7fb5', 12, 9, 22, szene);
alien.scale.set(5.5, 5, 4.5);
for (const s of [-1, 1]) koerper(new SphereGeometry(0.24, 14, 10), '#fbf7ec', s * 0.4, 0.05, -0.86, alien);

// ---------------------------------------------------------------- Zustand und Kameras

type Ort = readonly [number, number, number];
function stelle(...orte: Ort[]): void {
  menschen.forEach((m, i) => { m.visible = i < orte.length; if (orte[i]) m.position.set(...orte[i]!); });
}
function fahre(strecke: number): void {
  nachschub.zug(zugorte(strecke));
}

/** Das Alien schaut schräg von oben. `breite` in Metern am Zielpunkt, ohne Angabe die ganze Arena. */
function vonOben(breite?: number, zx = INNEN.x1 / 2, zz = 5.6): void {
  const neigung = 0.98, seiten = innerWidth / innerHeight, halb = Math.tan(MathUtils.degToRad(18));
  let d = (breite ?? 0) / (2 * halb * seiten), ziel = 2.2;
  if (!breite) {
    const hoch = 12.5 * Math.sin(neigung) + EBENE.rand * Math.cos(neigung);
    d = Math.max((INNEN.x1 + 1.6) / (2 * halb * seiten), hoch / (2 * halb)) + 6;
    ziel = 3;
  }
  kamera.clearViewOffset();
  Object.assign(kamera, { fov: 36, aspect: seiten, near: 1 });
  kamera.position.set(zx, ziel + Math.sin(neigung) * d, zz + Math.cos(neigung) * d);
  kamera.rotation.set(-neigung, 0, 0, 'YXZ');
  kamera.updateProjectionMatrix();
  alien.visible = false;
  arena.ansicht('alien');
}
/** Schräg hinter der Figur; vor einer Wand rückt die Kamera heran, statt hindurchzufahren. */
function hinterMensch([x, y, z]: Ort, gier: number): void {
  const augen = new Vector3(x, y + 0.95, z), weg = new Vector3(-Math.sin(gier) * 3.6, 1.05, -Math.cos(gier) * 3.6);
  let t = 1;
  const grenze = (o: number, r: number, min: number, max: number): void => { if (o + r > max) t = Math.min(t, (max - o) / r); if (o + r < min) t = Math.min(t, (min - o) / r); };
  if (y < EBENE.rand - 0.1) { grenze(x, weg.x, 0.3, INNEN.x1 - 0.3); grenze(z, weg.z, 0.3, INNEN.z1 - 0.3); }
  kamera.clearViewOffset();
  Object.assign(kamera, { fov: 62, aspect: innerWidth / innerHeight, near: 0.12 });
  kamera.position.copy(augen).addScaledVector(weg, t);
  kamera.lookAt(augen.x + Math.sin(gier) * 3, augen.y + 0.15, augen.z + Math.cos(gier) * 3);
  kamera.updateProjectionMatrix();
  alien.visible = true;
  arena.ansicht('mensch');
}
function frei(von: Ort, nach: Ort, fov: number, rolle: 'alien' | 'mensch'): void {
  kamera.clearViewOffset();
  Object.assign(kamera, { fov, aspect: innerWidth / innerHeight, near: 0.2 });
  kamera.position.set(...von);
  kamera.lookAt(...nach);
  kamera.updateProjectionMatrix();
  alien.visible = false;
  arena.ansicht(rolle);
}

const male = (): void => { renderer.info.reset(); renderer.render(szene, kamera); };
function schritt(dt: number): void { for (const m of [arena, nachschub, tisch]) m.aktualisieren(dt); }
function spule(sekunden: number): void { for (let t = 0; t < sekunden - 1e-6; t += 1 / 60) schritt(1 / 60); }

const VERTEILT: Ort[] = [[8.6, 0, 9.9], [1.6, EBENE.e1, 5], [12.6, EBENE.e1, 6.6], [21, EBENE.e2, 1.6], [0.3, EBENE.rand, 7]];
/** Alles einmal in der Arena: So sieht eine Runde in der Mitte aus. */
function belege(): void {
  stelle(...VERTEILT);
  fahre(1.5);
  for (let i = 0; i < ZUG.wagen; i++) nachschub.ladung(i, i !== 1);
  nachschub.klappe(0, 'klappert'); nachschub.klappe(1, 'auf'); nachschub.klappe(2, 'klappert'); nachschub.klappe(3, 'zu');
  nachschub.paeckchen(0, { x: 18, y: EBENE.e1, z: 1.7, dreh: 0.3 });
  nachschub.paeckchen(1, { x: 6.5, y: 0, z: 10.6, dreh: -0.4 }, true);
  nachschub.paeckchen(2, { x: 16.6, y: 0, z: 9.9, dreh: 0.8 });
  for (const [i, [x, y, z]] of ([[5.4, 0, 9.8], [12, 0, 10.2], [19.8, 0, 9.8], [2.2, EBENE.e1, 8], [10.4, EBENE.e1, 5.8], [3, EBENE.e2, 2.2]] as const).entries()) nachschub.knopf(i, { x, y, z });
}

const E0: Ort = [6.3, 0, 6.3], E1: Ort = [6, EBENE.e1, 1.6], E2: Ort = [3.6, EBENE.e2, 1.7], RAND: Ort = [3, EBENE.rand, 0.3];
const BILDER: Record<string, () => void> = {
  alien() { vonOben(); },
  alien15() { vonOben(15, 8, 5.6); },
  alien15rechts() { vonOben(15, 17, 6.4); },
  alien15hinten() { vonOben(15, 12, 2.4); },
  e0() { stelle(E0, ...VERTEILT.slice(1)); hinterMensch(E0, 0.25); },
  e0hinten() { stelle([12, 0, 9.8], ...VERTEILT.slice(1)); hinterMensch([12, 0, 9.8], Math.PI); },
  e0links() { stelle([5.6, 0, 6.7], ...VERTEILT.slice(1)); hinterMensch([5.6, 0, 6.7], -Math.PI / 2); },
  unterdach() { stelle([5, 0, 1.4], ...VERTEILT.slice(1)); hinterMensch([5, 0, 1.4], Math.PI / 2 - 0.3); },
  e1() { stelle(E1, ...VERTEILT.slice(1)); hinterMensch(E1, 0.75); },
  e1leiter() { stelle([12.8, EBENE.e1, 2.1], VERTEILT[0]!); hinterMensch([12.8, EBENE.e1, 2.1], -2.2); },
  e1steg() { stelle([22, EBENE.e1, 7.6], ...VERTEILT.slice(3)); hinterMensch([22, EBENE.e1, 7.6], Math.PI - 0.15); },
  e2() { stelle(E2, ...VERTEILT.slice(1, 4)); hinterMensch(E2, 0.8); },
  e2quer() { stelle([13, EBENE.e2, 1.4], VERTEILT[3]!); hinterMensch([13, EBENE.e2, 1.4], Math.PI / 2 - 0.2); },
  rand() { stelle(RAND, VERTEILT[3]!); hinterMensch(RAND, 0.6); },
  schraeg() { frei([-14, 22, 32], [12, 1, 6], 44, 'alien'); },
  schraegmensch() { frei([-10, 15, 30], [12, 2, 6], 44, 'mensch'); },
  seite() { frei([12, 5, 34], [12, 3.4, 6], 38, 'mensch'); },
  halb() { frei([-10, 15, 30], [12, 2, 6], 44, 'mensch'); arena.aktualisieren(0); arena.ansicht('alien'); },
  klappen() { frei([12, 4.4, 5.4], [12, 3.2, 0], 74, 'mensch'); },
  klappe() { frei([3.6, 4, 3.6], [6.4, 3.1, 0], 50, 'mensch'); },
  klappeauf() { frei([15.6, 4.1, 3.8], [18.2, 3, 0], 50, 'mensch'); },
  zug() { fahre(3.4); stelle([zugorte(3.4 - WAGENMASS.abstand)[1]!.x, WAGENMASS.h, 9]); frei([11.6, 1.7, 11.8], [14.4, 0.4, 8.6], 55, 'mensch'); },
  zugkurve() { fahre(11); frei([17.4, 3.4, 11.4], [21.6, 0.2, 8.2], 42, 'mensch'); },
  automat() { nachschub.automat('steht'); frei([20.4, 3.9, 6.4], [AUTOMAT.x, 3.4, AUTOMAT.z], 44, 'mensch'); },
  automatrattert() { nachschub.automat('rattert'); frei([20.4, 3.9, 6.4], [AUTOMAT.x, 3.4, AUTOMAT.z], 44, 'mensch'); },
  automatwirft() { nachschub.automat('wirft'); frei([20.4, 3.9, 6.4], [AUTOMAT.x, 3.4, AUTOMAT.z], 44, 'mensch'); },
  kleines() {
    nachschub.paeckchen(3, { x: 11.2, y: 0, z: 10.4, dreh: 0.4 }); nachschub.paeckchen(4, { x: 12.8, y: 0, z: 10.7, dreh: -0.3 }, true);
    nachschub.knopf(6, { x: 12, y: 0, z: 11.1 }); nachschub.knopf(7, { x: 13.6, y: 0, z: 10.2 });
    frei([12.2, 1.9, 13.6], [12.2, 0.3, 10.2], 50, 'alien');
  },
};

const groesse = (): void => renderer.setSize(innerWidth, innerHeight);
groesse();
belege();

if (bildname) {
  document.body.classList.add('bild');
  (BILDER[bildname] ?? BILDER.alien!)();
  // Bei „halb“ liegt die Vorderwand gerade auf halbem Weg.
  spule(bildname === 'halb' ? 0.24 : 1.12);
  male();
  document.title = 'bereit';
} else {
  const leiste = document.getElementById('leiste')!, stand = document.getElementById('stand')!;
  const ansichten: readonly (readonly [string, () => void])[] = [
    ['Alien', () => vonOben()], ['Alien 15 m', () => vonOben(15, 12 + Math.sin(performance.now() / 2600) * 5)], ['E0', () => hinterMensch(E0, dreh)], ['E1', () => hinterMensch(E1, dreh)],
    ['E2', () => hinterMensch(E2, dreh)], ['Rand', () => hinterMensch(RAND, dreh)], ['Schräg', () => BILDER.schraeg!()],
  ];
  let ansicht = 0, dreh = 0.6, faehrt = true, strecke = 0, klappe = 0, automat = 0, t0 = performance.now();
  const knopf = (text: string, an: () => boolean, tu: () => void): void => {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = () => { tu(); for (const k of leiste.children) (k as HTMLElement & { frisch: () => void }).frisch(); };
    Object.assign(b, { frisch: () => b.setAttribute('aria-pressed', String(an())) }).frisch();
    leiste.append(b);
  };
  ansichten.forEach(([text], i) => knopf(text, () => ansicht === i, () => { ansicht = i; stelle(...VERTEILT); if (i >= 2 && i <= 5) menschen[0]!.position.set(...[E0, E1, E2, RAND][i - 2]!); }));
  knopf('Drehen', () => false, () => { dreh += Math.PI / 4; });
  knopf('Zug', () => faehrt, () => { faehrt = !faehrt; });
  const kz: Klappenzustand[] = ['zu', 'klappert', 'auf'], az: Automatzustand[] = ['steht', 'rattert', 'wirft'];
  knopf('Klappen', () => klappe > 0, () => { klappe = (klappe + 1) % 3; KLAPPEN.forEach((_, i) => nachschub.klappe(i, kz[klappe]!)); });
  knopf('Automat', () => automat > 0, () => { automat = (automat + 1) % 3; nachschub.automat(az[automat]!); });
  addEventListener('resize', groesse);
  let bilder = 0, seit = t0;
  renderer.setAnimationLoop((jetzt) => {
    const dt = Math.min(0.05, Math.max(0, (jetzt - t0) / 1000));
    t0 = jetzt;
    if (faehrt) fahre(strecke += dt * 3);
    ansichten[ansicht]![1]();
    schritt(dt);
    male();
    if (++bilder >= 30) {
      stand.textContent = `${guete} · ${renderer.info.render.calls} Aufrufe · ${renderer.info.render.triangles.toLocaleString('de')} Dreiecke · ${((jetzt - seit) / bilder).toFixed(1)} ms je Bild`;
      bilder = 0; seit = jetzt;
    }
  });
}

// Für Messungen von außen: Zahlen je Modell, ohne Licht und Platzhalter, also auch ohne Schattenkarte.
const modelle = { arena, nachschub, tisch };
function allein(name: keyof typeof modelle): { calls: number; triangles: number } {
  const s = new Scene();
  s.add(modelle[name].gruppe);
  renderer.info.reset();
  renderer.render(s, kamera);
  const { calls, triangles } = renderer.info.render;
  szene.add(modelle[name].gruppe);
  return { calls, triangles };
}
Object.assign(window, {
  probe: {
    ...modelle, renderer, szene, kamera, male, spule, allein,
    zahlen() {
      male();
      const { calls, triangles } = renderer.info.render, ganz = { calls, triangles };
      const aus = { arena: allein('arena'), nachschub: allein('nachschub'), tisch: allein('tisch'), ganz };
      male();
      return aus;
    },
  },
});
