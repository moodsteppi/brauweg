/**
 * Probeseite für Puppenhaus und Schreibtisch. Licht und Kameras sind so gestellt wie in der Szene des
 * Grundgerüsts, dazu Pappmenschen, Kistenmöbel und ein Alienkopf als Klotz: nur damit Größe, Verdeckung
 * und Helligkeit im echten Maßstab zu beurteilen sind. Die richtigen Figuren bauen andere Aufgaben.
 *
 * `?bild=<name>` stellt ein Standbild: Die Zeit läuft dann nicht von selbst, sondern in festen Schritten.
 */
import {
  ACESFilmicToneMapping, AmbientLight, BoxGeometry, CapsuleGeometry, Color, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh,
  MeshToonMaterial, PCFSoftShadowMap, PerspectiveCamera, Scene, SphereGeometry, WebGLRenderer, type BufferGeometry, type Object3D,
} from 'three';

import { baueHaus, type Guete, type Zimmer } from '../modelle/haus';
import { baueTisch } from '../modelle/tisch';

const frage = new URLSearchParams(location.search);
const guete: Guete = frage.get('guete') === 'niedrig' ? 'niedrig' : 'hoch';
const bildname = frage.get('bild');
const mische = MathUtils.lerp;

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: bildname !== null });
renderer.setPixelRatio(Math.min(devicePixelRatio, guete === 'hoch' ? 2 : 1.5));
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = guete === 'hoch';
renderer.shadowMap.type = PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const szene = new Scene();
const himmelTag = new Color('#efe6d2'), himmelNacht = new Color('#1d1b2b');
szene.background = himmelTag.clone();
const kamera = new PerspectiveCamera(36, 1, 0.1, 80);
const himmel = new HemisphereLight('#ffffff', '#c9b48c', 1.5), grund = new AmbientLight('#8f93c9', 0), sonne = new DirectionalLight('#fff3da', 2.1);
sonne.castShadow = guete === 'hoch';
sonne.shadow.mapSize.setScalar(2048);
Object.assign(sonne.shadow, { radius: 5, bias: -0.0006, normalBias: 0.03 });
szene.add(himmel, grund, sonne, sonne.target);

const haus = baueHaus({ guete }), tisch = baueTisch({ guete });
szene.add(tisch.gruppe, haus.gruppe);

// ---------------------------------------------------------------- Platzhalter

const stoffe = new Map<string, MeshToonMaterial>();
function koerper(form: BufferGeometry, ton: string, x: number, y: number, z: number, in_: Object3D): Mesh {
  let s = stoffe.get(ton);
  if (!s) stoffe.set(ton, (s = new MeshToonMaterial({ color: ton })));
  const m = new Mesh(form, s);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  in_.add(m);
  return m;
}
const statisten = new Group(), moebel = [new Group(), new Group(), new Group()];
szene.add(statisten, ...moebel);
const kiste = (i: number, b: number, h: number, t: number, ton: string, x: number, z: number): Mesh => koerper(new BoxGeometry(b, h, t), ton, x, 0.2 + h / 2, z, moebel[i]!);
kiste(0, 1.2, 0.5, 2, '#5f97a8', 0.8, 1.2); kiste(0, 1.4, 0.7, 0.9, '#c2604f', 3.2, 3.6);
kiste(1, 1, 0.8, 0.5, '#a9cf8f', 8.2, 0.35); kiste(1, 0.5, 0.45, 0.5, '#7a3358', 10.6, 3.9);
kiste(2, 1.4, 0.7, 0.9, '#c2604f', 15.6, 1.2); kiste(2, 1, 0.8, 0.5, '#5f97a8', 17.6, 3.4);
function mensch(ton: string): Group {
  const g = new Group();
  koerper(new CapsuleGeometry(0.22, 0.3, 4, 10), ton, 0, 0.37, 0, g);
  koerper(new SphereGeometry(0.24, 14, 10), '#f0c9a0', 0, 0.86, 0, g);
  statisten.add(g);
  return g;
}
const menschen = [mensch('#c2604f'), mensch('#5f97a8'), mensch('#dba63c')];
const alien = koerper(new SphereGeometry(1, 24, 16), '#9a7fb5', 9, 6.4, 13.2, szene);
alien.scale.set(3.5, 3, 2.8);
for (const s of [-1, 1]) koerper(new SphereGeometry(0.24, 14, 10), '#fbf7ec', s * 0.4, 0.05, -0.86, alien);

// ---------------------------------------------------------------- Zustand und Kameras

let zimmer: Zimmer = 3, tag = 1;
function licht(anteil: number): void {
  tag = anteil;
  (szene.background as Color).lerpColors(himmelNacht, himmelTag, tag);
  himmel.intensity = mische(0.12, 1.5, tag);
  grund.intensity = mische(1.1, 0, tag);
  sonne.intensity = mische(0.18, 2.1, tag);
  haus.tageslicht(tag);
  tisch.tageslicht(tag);
}
function zeige(n: Zimmer): void {
  zimmer = n;
  haus.zimmerZeigen(n);
  moebel.forEach((m, i) => { m.visible = i < n; });
  const mx = n * 3, s = sonne.shadow.camera;
  sonne.position.set(mx - 9, 18, 10);
  sonne.target.position.set(mx, 0, 2.5);
  Object.assign(s, { left: -mx - 4, right: mx + 4, top: 10, bottom: -10, near: 1, far: 45 });
  s.updateProjectionMatrix();
  alien.position.x = mx;
}
function stelleMenschen(...orte: [number, number, number][]): void {
  menschen.forEach((m, i) => { m.visible = i < orte.length; if (orte[i]) m.position.set(...orte[i]!); });
}

/** Das Alien schaut schräg von oben; `drehung` läuft um das Haus. */
function vonOben(drehung = 0): void {
  const neigung = 0.98, seiten = innerWidth / innerHeight, halb = Math.tan(MathUtils.degToRad(18)), breite = zimmer * 3 + 0.8;
  const c = Math.abs(Math.cos(drehung)), s = Math.abs(Math.sin(drehung));
  const quer = breite * c + 3 * s, laengs = 3 * c + breite * s, hoch = laengs * Math.sin(neigung) + 1.5 * Math.cos(neigung);
  const d = Math.max(quer / (halb * seiten), hoch / halb) + laengs * Math.cos(neigung);
  kamera.clearViewOffset();
  Object.assign(kamera, { fov: 36, aspect: seiten, near: Math.max(1, d - laengs - 3.5) });
  kamera.position.set(zimmer * 3 + Math.sin(drehung) * Math.cos(neigung) * d, 1 + Math.sin(neigung) * d, 2.5 + Math.cos(drehung) * Math.cos(neigung) * d);
  kamera.rotation.set(-neigung, drehung, 0, 'YXZ');
  kamera.updateProjectionMatrix();
  alien.visible = false;
}
/** Hinter der Figur, Blick zum Alien. Auf dem Tisch weiter weg und höher. */
function hinterMensch(x: number, z: number, aufTisch = false, gier = 0): void {
  const seiten = innerWidth / innerHeight, d = aufTisch ? 5.5 : 3.1;
  const [oben, unten] = aufTisch ? [0.55, 0.62] : [0.74, 0.52], hebung = (oben! - unten!) / 2 / (oben! + unten!);
  const ox = aufTisch ? x - Math.sin(gier) * d : MathUtils.clamp(x, 0.7, zimmer * 6 - 0.7), oz = z - Math.cos(gier) * d;
  Object.assign(kamera, { fov: MathUtils.radToDeg(2 * Math.atan((oben! + unten!) / 2)), aspect: seiten, near: aufTisch ? 0.3 : Math.max(d - 0.8, oz < 0 ? -oz + 0.06 : 0) });
  kamera.position.set(ox, aufTisch ? 3 : 1.75, oz);
  kamera.rotation.set(0, gier + Math.PI, 0, 'YXZ');
  kamera.setViewOffset(1000 * seiten, 1000, 0, -1000 * hebung, 1000 * seiten, 1000);
  alien.visible = true;
}
function frei(x: number, y: number, z: number, zx: number, zy: number, zz: number, fov = 40): void {
  kamera.clearViewOffset();
  Object.assign(kamera, { fov, aspect: innerWidth / innerHeight, near: 0.3 });
  kamera.position.set(x, y, z);
  kamera.lookAt(zx, zy, zz);
  kamera.updateProjectionMatrix();
  alien.visible = false;
}

const male = (): void => { renderer.info.reset(); renderer.render(szene, kamera); };
renderer.info.autoReset = false;
function schritt(dt: number): void { haus.aktualisieren(dt); tisch.aktualisieren(dt); }
function spule(sekunden: number): void { for (let t = 0; t < sekunden - 1e-6; t += 1 / 60) schritt(1 / 60); }

/** Je Zimmer drei Menschen, dazu in jeder Ansicht dieselben Orte. */
const inZimmer = (i: number): void => stelleMenschen([i * 6 + 2.2, 0.2, 2.6], [i * 6 + 3.7, 0.2, 4.1], [i * 6 + 4.9, 0.2, 3.2]);
const zumRand = (x: number, z: number): number => Math.atan2(x - zimmer * 3, z - 2.5);

const BILDER: Record<string, () => void> = {
  tag() { zeige(3); licht(1); inZimmer(1); vonOben(); },
  nacht() { zeige(3); licht(0); inZimmer(1); vonOben(); },
  zimmer1() { zeige(1); licht(1); inZimmer(0); vonOben(); },
  zimmer2() { zeige(2); licht(1); inZimmer(1); vonOben(); },
  zimmer1nacht() { zeige(1); licht(0); inZimmer(0); vonOben(); },
  innen1() { zeige(3); licht(1); inZimmer(0); hinterMensch(2.2, 2.6); },
  innen2() { zeige(3); licht(1); inZimmer(1); hinterMensch(8.2, 2.6); },
  innen3() { zeige(3); licht(1); inZimmer(2); hinterMensch(14.2, 2.6); },
  innen1nacht() { zeige(3); licht(0); inZimmer(0); hinterMensch(2.2, 2.6); },
  innen2nacht() { zeige(3); licht(0); inZimmer(1); hinterMensch(8.2, 2.6); },
  innen3nacht() { zeige(3); licht(0); inZimmer(2); hinterMensch(14.2, 2.6); },
  // Quer durchs Zimmer: So sieht man Rück- und Seitenwände, die das Spiel nur beim Alien zeigt.
  wohnen() { zeige(3); licht(1); inZimmer(0); frei(5.6, 2.3, 4.7, 1.2, 1.2, 0, 62); },
  schlafen() { zeige(3); licht(1); inZimmer(1); frei(11.6, 2.3, 4.7, 7.6, 1.2, 0, 62); },
  kueche() { zeige(3); licht(1); inZimmer(2); frei(12.5, 2.3, 4.7, 16.4, 1.2, 0, 62); },
  tischkante() { zeige(3); licht(1); stelleMenschen([25, 0, 10], [22, 0, 8]); hinterMensch(25, 10, true, zumRand(25, 10)); },
  tischkantenacht() { zeige(3); licht(0); stelleMenschen([25, 0, 10], [22, 0, 8]); hinterMensch(25, 10, true, zumRand(25, 10)); },
  tischlinks() { zeige(3); licht(1); stelleMenschen([-3, 0, 6.5]); hinterMensch(-3, 6.5, true, zumRand(-3, 6.5)); },
  tischhinten() { zeige(3); licht(1); stelleMenschen([10, 0, -3]); hinterMensch(10, -3, true, zumRand(10, -3)); },
  tischvorn() { zeige(3); licht(1); stelleMenschen([5, 0, 6.6]); hinterMensch(5, 6.6, true, zumRand(5, 6.6)); },
  rueckwand() { zeige(3); licht(1); stelleMenschen([2, 0, 0.5]); hinterMensch(2, 0.5); },
  schraeg() { zeige(3); licht(1); inZimmer(1); frei(-4, 18, 24, 9.5, 0, 4, 50); },
  schraegnacht() { zeige(3); licht(0); inZimmer(1); frei(-4, 18, 24, 9.5, 0, 4, 50); },
  aussen() { zeige(3); licht(1); stelleMenschen([4, 0, 8]); frei(6, 2.9, 16, 9, 2, 5, 60); },
  gedreht() { zeige(3); licht(1); inZimmer(1); vonOben(Math.PI / 2); },
  hinten() { zeige(3); licht(1); inZimmer(1); vonOben(Math.PI); },
  wand() { zeige(3); licht(1); inZimmer(1); haus.wandHeben('vorn', 0.55); hinterMensch(8.2, 2.6); },
  kippen() { zeige(3); licht(1); stelleMenschen(); haus.kippen(1); vonOben(); },
  brett() { zeige(3); licht(1); inZimmer(1); haus.brettLoesen(2, 1); haus.brettLoesen(1, 0.5); vonOben(); frei(8.4, 7, 9, 7.4, 0.2, 2.2, 36); },
  ...Object.fromEntries([15, 30, 45, 60, 75].map((n) => [`wachsen${n}`, () => { zeige(1); licht(1); inZimmer(0); zeige(3); vonOben(); }])),
};

function groesse(): void {
  renderer.setSize(innerWidth, innerHeight);
}
groesse();

if (bildname) {
  document.body.classList.add('bild');
  const wachsen = /^wachsen(\d+)$/.exec(bildname);
  if (wachsen) {
    // Erst ein Zimmer in Ruhe, dann der Zug auf drei und nach so vielen Bildern (60 je Sekunde) angehalten.
    zeige(1); licht(1); vonOben(); male(); spule(0.1);
    inZimmer(0); zeige(3); vonOben(); male(); spule(Number(wachsen[1]) / 60);
  } else {
    (BILDER[bildname] ?? BILDER.tag!)();
    // Die Laschen richten sich nach der Kamera des vorigen Bildes, deshalb erst einmal ins Leere.
    male(); spule(0.5);
  }
  male();
  document.title = 'bereit';
} else {
  const leiste = document.getElementById('leiste')!, stand = document.getElementById('stand')!;
  let ansicht: 'oben' | 'innen' | 'tisch' = 'oben', dreh = 0, ziel = 1, heben = 0, hebt = 0, kipp = 0, brett = 0, t0 = performance.now();
  const knopf = (text: string, an: () => boolean, tu: () => void): void => {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = () => { tu(); for (const k of leiste.children) (k as HTMLElement & { frisch: () => void }).frisch(); };
    Object.assign(b, { frisch: () => b.setAttribute('aria-pressed', String(an())) }).frisch();
    leiste.append(b);
  };
  zeige(3); licht(1);
  for (const n of [1, 2, 3] as const) knopf(`Zimmer ${n}`, () => zimmer === n, () => zeige(n));
  knopf('Nacht', () => ziel === 0, () => { ziel = 1 - ziel; });
  for (const [a, text] of [['oben', 'Alien'], ['innen', 'Mensch'], ['tisch', 'Tischkante']] as const) knopf(text, () => ansicht === a, () => { ansicht = a; });
  knopf('Drehen', () => false, () => { dreh += Math.PI / 4; });
  knopf('Wand ab', () => heben > 0, () => { heben = 1 - heben; });
  knopf('Kippen', () => kipp !== 0, () => { kipp = kipp ? 0 : 1; });
  knopf('Brett', () => brett > 0, () => { brett = 1 - brett; });
  addEventListener('resize', groesse);
  let bilder = 0, seit = t0, winkel = 0;
  renderer.setAnimationLoop((jetzt) => {
    const dt = Math.min(0.05, Math.max(0, (jetzt - t0) / 1000));
    t0 = jetzt;
    if (Math.abs(ziel - tag) > 0.001) licht(mische(tag, ziel, 1 - Math.exp(-dt * 3)));
    hebt = mische(hebt, heben, 1 - Math.exp(-dt * 5));
    winkel = mische(winkel, dreh, 1 - Math.exp(-dt * 6));
    haus.wandHeben('vorn', hebt);
    haus.kippen(kipp * Math.sin(jetzt / 700));
    haus.brettLoesen(zimmer, brett);
    if (ansicht === 'tisch') { stelleMenschen([25, 0, 10]); hinterMensch(25, 10, true, zumRand(25, 10)); }
    else { inZimmer(zimmer - 1); if (ansicht === 'oben') vonOben(winkel); else hinterMensch(zimmer * 6 - 3.8, 2.6); }
    schritt(dt);
    male();
    if (++bilder >= 30) {
      stand.textContent = `${guete} · ${renderer.info.render.calls} Aufrufe · ${renderer.info.render.triangles.toLocaleString('de')} Dreiecke · ${((jetzt - seit) / bilder).toFixed(1)} ms je Bild`;
      bilder = 0; seit = jetzt;
    }
  });
}

// Für Messungen von außen: Zahlen je Modell und ein Aufräumtest.
Object.assign(window, {
  probe: {
    haus, tisch, renderer, szene, kamera, male, spule,
    allein(modell: 'haus' | 'tisch') {
      const s = new Scene();
      s.add((modell === 'haus' ? haus : tisch).gruppe);
      renderer.info.reset();
      renderer.render(s, kamera);
      const { calls, triangles } = renderer.info.render;
      szene.add((modell === 'haus' ? haus : tisch).gruppe);
      return { calls, triangles };
    },
  },
});
