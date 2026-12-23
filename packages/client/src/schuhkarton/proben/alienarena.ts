/**
 * Probeseite für das Alien der Fangjagd: `alien.html?ort=arena`.
 *
 * Graue Ersatzarena nach den Maßen des Regelwerks, Pappmenschen, Gläser und Leitern — die richtigen Modelle
 * bauen andere Aufgaben. Zu sehen ist jede Jagdgeste aus den drei Blickwinkeln, die zählen: aus der Kamera des
 * Alien und aus der eines Menschen auf E0 und auf E2.
 *
 * `&bild=<geste>` baut eine Tafel: drei Zeitpunkte nebeneinander, darunter je eine Kamera. Jedes Feld wird erst in
 * voller Fenstergröße gezeichnet und dann verkleinert, damit Linien und Ausschnitt dem echten Bild entsprechen.
 * `&feld=<0..8>` zeigt ein einzelnes davon unverkleinert.
 */
import {
  BoxGeometry, CapsuleGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshToonMaterial, PCFShadowMap, PerspectiveCamera, Plane, Raycaster, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer,
  type BufferGeometry, type Object3D,
} from 'three';

import { baueAlien, baueJagdgesten, SITZ_ARENA, STIMMUNGEN, type Guete, type Punkt } from '../modelle/alien';
import { stufenVerlauf } from '../modelle/alien/werkstoffe';

const frage = new URLSearchParams(location.search);
const guete: Guete = frage.get('guete') === 'hoch' ? 'hoch' : 'niedrig';
const bildname = frage.get('bild');
const feld = frage.get('feld');

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: bildname !== null });
renderer.setPixelRatio(bildname ? 1 : Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
document.body.prepend(renderer.domElement);

const szene = new Scene();
szene.background = new Color('#d9e4df');
const kamera = new PerspectiveCamera(50, 1, 0.1, 200);
const sonne = new DirectionalLight('#fff3dc', 2.4);
sonne.position.set(4, 34, -10);
sonne.target.position.set(12, 0, 8);
sonne.castShadow = true;
sonne.shadow.mapSize.setScalar(guete === 'hoch' ? 2048 : 1024);
Object.assign(sonne.shadow.camera, { left: -24, right: 24, top: 24, bottom: -22, near: 1, far: 80 });
sonne.shadow.normalBias = 0.06;
szene.add(sonne, sonne.target, new HemisphereLight('#fdf6e6', '#b9a58c', 1.7));

const verlauf = stufenVerlauf();
const stoffe = new Map<string, MeshToonMaterial>();
const stoff = (ton: string) => {
  let m = stoffe.get(ton);
  if (!m) stoffe.set(ton, (m = new MeshToonMaterial({ color: ton, gradientMap: verlauf })));
  return m;
};
function teil(form: BufferGeometry, ton: string, x: number, y: number, z: number, in_: Object3D): Mesh {
  const m = new Mesh(form, stoff(ton));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  in_.add(m);
  return m;
}
/** Quader von Ecke zu Ecke, `y` ist die Oberkante. */
const platte = (x0: number, x1: number, z0: number, z1: number, y: number, dick: number, ton: string, in_: Object3D) =>
  teil(new BoxGeometry(x1 - x0, dick, z1 - z0), ton, (x0 + x1) / 2, y - dick / 2, (z0 + z1) / 2, in_);

platte(-11, 35, -8, 24, -0.2, 1, '#d8b98a', szene);
const kiste = new Group();
szene.add(kiste);
platte(-0.35, 24.35, -0.35, 12.35, 0, 0.2, '#e6cfa6', kiste);
platte(-0.35, 24.35, 12, 12.35, 7.5, 7.5, '#efe6d2', kiste);
platte(-0.35, 24.35, -0.35, 0, 7.5, 7.5, '#efe6d2', kiste);
platte(-0.35, 0, 0, 12, 7.5, 7.5, '#d5cbb2', kiste);
platte(24, 24.35, 0, 12, 7.5, 7.5, '#d5cbb2', kiste);
const E1 = '#c9dbd2', E2 = '#ecd2b8';
for (const [x0, x1, z0, z1] of [[0, 24, 0, 2.6], [0, 3, 2.6, 9], [21, 24, 2.6, 9], [9.5, 14.5, 5, 8.5]] as const) platte(x0, x1, z0, z1, 2.5, 0.2, E1, kiste);
for (const [x0, x1, z0, z1] of [[0, 5, 0, 3], [19, 24, 0, 3], [10, 14, 0, 2.2]] as const) platte(x0, x1, z0, z1, 5, 0.2, E2, kiste);

function leiter(x: number, z: number, von: number, bis: number): Group {
  const g = new Group();
  for (const s of [-0.35, 0.35]) teil(new BoxGeometry(0.12, bis - von + 0.9, 0.12), '#a97c4a', s, (bis - von + 0.9) / 2, 0, g);
  for (let y = 0.4; y < bis - von + 0.6; y += 0.45) teil(new BoxGeometry(0.7, 0.1, 0.1), '#c29a63', 0, y, 0, g);
  g.position.set(x, von, z);
  kiste.add(g);
  return g;
}
const leitern = { unten: leiter(3.2, 6, 0, 2.5), rechts: leiter(20.8, 6, 0, 2.5), oben: leiter(12, 2.4, 2.5, 5) };
const glasstoff = new MeshBasicMaterial({ color: '#8fc3cf', transparent: true, opacity: 0.35, side: 2, depthWrite: false });
for (const x of [4, 20]) {
  const g = new Mesh(new CylinderGeometry(0.9, 0.9, 2, 24, 1, true), glasstoff);
  g.position.set(x, 1, 10.8);
  kiste.add(g);
}

function mensch(ton: string, x: number, y: number, z: number): Group {
  const g = new Group();
  teil(new CapsuleGeometry(0.22, 0.3, 4, 10), ton, 0, 0.37, 0, g);
  teil(new SphereGeometry(0.24, 14, 10), '#f0c9a0', 0, 0.86, 0, g);
  g.position.set(x, y, z);
  kiste.add(g);
  return g;
}

const alien = baueAlien({ guete, sitz: SITZ_ARENA });
szene.add(alien.gruppe);
const gesten = baueJagdgesten(alien);

type Sicht = 'alien' | 'ganz' | 'mensch';
/** `wer` ist der Mensch, dem die Kamera folgt, bei `alien` die Stelle unter der Hand. */
function stelle(sicht: Sicht, wer: Punkt, seiten: number): void {
  kamera.aspect = seiten;
  if (sicht === 'mensch') {
    // Zahlen aus kamera.ts: 3,1 dahinter, 1,55 darüber, Bildfenster nach oben geschoben.
    kamera.position.set(wer.x, wer.y + 1.55, wer.z - 3.1);
    kamera.rotation.set(0, Math.PI, 0);
    kamera.near = Math.max(2.3, kamera.position.z < 0 ? -kamera.position.z + 0.085 : 0);
    kamera.fov = (2 * Math.atan((0.74 + 0.57) / 2) * 180) / Math.PI;
    kamera.updateProjectionMatrix();
    kamera.projectionMatrix.elements[9] = (0.74 - 0.57) / (0.74 + 0.57);
    kamera.projectionMatrixInverse.copy(kamera.projectionMatrix).invert();
    return;
  }
  const neigung = 0.98, halb = Math.tan((18 * Math.PI) / 180);
  const breite = sicht === 'ganz' ? 27 : 15;
  const weit = breite / 2 / (halb * seiten);
  const ziel = sicht === 'ganz' ? { x: 12, y: 1, z: 7 } : wer;
  kamera.fov = 36;
  kamera.position.set(ziel.x, ziel.y + 1 + Math.sin(neigung) * weit, ziel.z + Math.cos(neigung) * weit);
  kamera.lookAt(ziel.x, ziel.y + 1, ziel.z);
  // Kopf, Arm und Vorderwand stehen zwischen Linse und Boden. Die nahe Ebene schneidet sie weg, gemessen ab der
  // Zielstelle: Mitfahrend bleibt nur die Hand, in der Totalen bleiben auch die Arme auf dem Rand.
  kamera.near = Math.max(0.1, weit - (sicht === 'ganz' ? 12 : 5.7));
  kamera.updateProjectionMatrix();
}

function spule(sekunden: number, je?: () => void): void {
  const n = Math.round(sekunden * 60);
  for (let i = 0; i < n; i++) {
    je?.();
    gesten.aktualisieren(1 / 60);
    alien.aktualisieren(1 / 60);
  }
}

interface Ablauf {
  /** Zeitpunkte ab Beginn der Geste. */
  zeiten: [number, number, number];
  /** Wo der zuschauende Mensch steht und wohin die Geste geht: unten (E0) und oben (E2). */
  unten: { steht: Punkt; ziel: Punkt };
  oben: { steht: Punkt; ziel: Punkt };
  stimmung?: string;
  los: (ziel: Punkt, wer: Group, leiter: Group) => void;
  je?: (t: number) => void;
}
const U = { x: 7, y: 0, z: 4.5 }, O = { x: 12, y: 5, z: 1.2 };
const wackle = (g: Group) => (x: number, z: number) => void ((g.rotation.z = -x * 0.35), (g.rotation.x = z * 0.35));
const ABLAEUFE: Record<string, Ablauf> = {
  greifen: {
    zeiten: [0.1, 0.32, 0.52], unten: { steht: U, ziel: U }, oben: { steht: O, ziel: O },
    los: (ziel, wer) => gesten.greifen(ziel, { beiZugriff: () => gesten.tragen(wer) }),
  },
  fehlgriff: {
    zeiten: [0.14, 0.5, 0.85], unten: { steht: U, ziel: { x: 8.4, y: 0, z: 5.6 } }, oben: { steht: O, ziel: { x: 13.3, y: 5, z: 1.4 } },
    stimmung: 'veraergert', los: (ziel) => gesten.fehlgriff(ziel),
  },
  tragen: {
    zeiten: [0.5, 1.5, 2.12], unten: { steht: { x: 5.5, y: 0, z: 6.5 }, ziel: { x: 7.5, y: 0, z: 8 } }, oben: { steht: { x: 3.2, y: 5, z: 1.4 }, ziel: { x: 7.5, y: 0, z: 8 } },
    los(ziel) {
      const fang = mensch('#dba63c', ziel.x, ziel.y, ziel.z);
      fang.name = 'fang';
      gesten.fuehren({ ...ziel, y: 0 });
      gesten.tragen(fang);
    },
    je(t) {
      const s = Math.min(1, Math.max(0, (t - 0.5) / 0.9));
      if (t < 1.5) gesten.fuehren({ x: 7.5 - 3.5 * s, y: 0, z: 8 + 2.8 * s });
      else if (!eingeworfen) {
        eingeworfen = true;
        gesten.einwerfen({ x: 4, y: 0, z: 10.8 });
      }
    },
  },
  klopfen: {
    zeiten: [0.2, 0.46, 0.62], unten: { steht: U, ziel: { x: 8.6, y: 0, z: 6.2 } }, oben: { steht: O, ziel: { x: 11, y: 5, z: 1.6 } },
    los: (ziel) => gesten.klopfen(ziel),
  },
  abreissen: {
    zeiten: [0.5, 1.5, 2.2], unten: { steht: { x: 4.8, y: 0, z: 3 }, ziel: { x: 3.2, y: 2.9, z: 6 } }, oben: { steht: O, ziel: { x: 12, y: 5.6, z: 2.4 } },
    los: (ziel, _wer, l) => gesten.abreissen(ziel, { boden: ziel.y > 5 ? 5 : 0, beiVersatz: wackle(l), objekt: l }),
    je: (t) => gesten.fortschritt(Math.min(1, t / 2)),
  },
  schuetteln: {
    zeiten: [0.7, 1.45, 2.1], unten: { steht: { x: 8, y: 0, z: 4.5 }, ziel: { x: 12, y: 0, z: 5 } }, oben: { steht: O, ziel: { x: 12, y: 0, z: 5 } },
    los: () => gesten.schuetteln({ beiVersatz: (x) => void (kiste.position.x = x) }),
  },
  geblendet: {
    zeiten: [0.35, 1.2, 1.95], unten: { steht: U, ziel: U }, oben: { steht: O, ziel: O },
    los: () => gesten.geblendet(),
  },
};
let eingeworfen = false;

const messung = { bild: bildname, guete, alienAufrufe: 0, alienDreiecke: 0, felder: [] as { aufrufe: number; dreiecke: number }[] };
alien.gruppe.traverseVisible((o) => {
  const m = o as Mesh;
  if (!m.isMesh) return;
  messung.alienAufrufe++;
  messung.alienDreiecke += m.geometry.index!.count / 3;
});
Object.assign(window, { __alien: { alien, gesten, messung, spule, renderer, szene, kamera } });

function zeichne(sicht: Sicht, wer: Punkt): void {
  stelle(sicht, wer, innerWidth / innerHeight);
  renderer.render(szene, kamera);
  messung.felder.push({ aufrufe: renderer.info.render.calls, dreiecke: renderer.info.render.triangles });
}

/** Einen Ablauf spielen und zu jedem Zeitpunkt die gewünschten Kameras zeichnen. */
function spiele(a: Ablauf, wo: { steht: Punkt; ziel: Punkt }, l: Group, bild: (zeit: number) => void): void {
  eingeworfen = false;
  gesten.abbrechen();
  kiste.position.x = 0;
  const wer = mensch('#c2604f', wo.steht.x, wo.steht.y, wo.steht.z);
  alien.stimmung(a.stimmung ?? 'jagt');
  alien.blick(wo.steht);
  spule(2.5, () => gesten.fuehren(wo.ziel));
  a.los(wo.ziel, wer, l);
  let t = 0;
  a.zeiten.forEach((bis, i) => {
    spule(bis - t, () => {
      a.je?.(t);
      t += 1 / 60;
    });
    t = bis;
    bild(i);
  });
  gesten.abbrechen();
  wer.removeFromParent();
  kiste.getObjectByName('fang')?.removeFromParent();
  for (const [g, x, y, z] of [[leitern.unten, 3.2, 0, 6], [leitern.oben, 12, 2.5, 2.4]] as const) {
    g.position.set(x, y, z);
    g.rotation.set(0, 0, 0);
  }
}

function tafel(name: string): void {
  const a = ABLAEUFE[name]!;
  const [b, h] = [innerWidth, innerHeight];
  const blatt = document.createElement('canvas');
  // Handybilder in voller Größe, große auf ein Drittel der Breite.
  const mass = Math.min(1, 640 / b);
  blatt.width = Math.round(b * mass * 3);
  blatt.height = Math.round(h * mass * 3);
  const stift = blatt.getContext('2d')!;
  const lege = (spalte: number, zeile: number, sicht: Sicht, wer: Punkt, schild: string) => {
    if (feld !== null && Number(feld) !== zeile * 3 + spalte) return;
    zeichne(sicht, wer);
    if (feld !== null) return;
    const [x, y, w, hh] = [spalte * b * mass, zeile * h * mass, b * mass, h * mass];
    stift.drawImage(renderer.domElement, x + 2, y + 2, w - 4, hh - 4);
    stift.fillStyle = '#fbf7ec';
    stift.fillRect(x + 8, y + 8, 200, 24);
    stift.fillStyle = '#2d2a32';
    stift.font = '600 15px system-ui';
    stift.fillText(schild, x + 14, y + 26);
  };
  spiele(a, a.unten, leitern.unten, (i) => {
    lege(i, 0, name === 'schuetteln' ? 'ganz' : 'alien', a.unten.ziel, `Alien ${a.zeiten[i]} s`);
    lege(i, 1, 'mensch', a.unten.steht, `Mensch E0 ${a.zeiten[i]} s`);
  });
  spiele(a, a.oben, leitern.oben, (i) => lege(i, 2, 'mensch', a.oben.steht, `Mensch E2 ${a.zeiten[i]} s`));
  if (feld === null) {
    renderer.domElement.remove();
    blatt.id = 'blatt';
    document.body.prepend(blatt);
  } else document.body.dataset.einzeln = 'ja';
}

/** Alle neuen Gesichter nebeneinander, von schräg unten wie aus der Arena. */
function gesichter(): void {
  const namen = ['jagt', 'triumphiert', 'veraergert', 'geblendet'];
  const [b, h] = [innerWidth / namen.length, innerHeight];
  renderer.setScissorTest(true);
  namen.forEach((n, i) => {
    alien.blenden(0);
    if (n === 'geblendet') alien.blenden(1);
    else alien.stimmung(n);
    alien.blick({ x: 12, y: 4, z: -4 });
    alien.hand(null, 0);
    spule(n === 'triumphiert' ? 0.9 : 2.2);
    kamera.aspect = b / h;
    // Schmale Spalten (Hochkant, 1400x900) schnitten sonst die Augen ab: Es zählt die Breite des Gesichts.
    kamera.fov = Math.max(38, (360 / Math.PI) * Math.atan((0.24 * h) / b));
    kamera.near = 0.1;
    kamera.position.set(12, 13, -6);
    kamera.lookAt(12, 14, 21);
    kamera.updateProjectionMatrix();
    renderer.setViewport(i * b, 0, b - 4, h);
    renderer.setScissor(i * b, 0, b - 4, h);
    renderer.render(szene, kamera);
    const e = document.createElement('div');
    e.className = 'schild';
    e.textContent = n;
    e.style.left = `${i * b + b / 2}px`;
    e.style.top = '8px';
    document.body.append(e);
  });
}

function groesse(): void {
  renderer.setSize(innerWidth, innerHeight);
}
groesse();

if (bildname) {
  document.body.classList.add('bild');
  alien.hand(null, 0);
  spule(2);
  if (bildname === 'gesichter') gesichter();
  else if (bildname === 'totale') {
    mensch('#c2604f', 7, 0, 4.5);
    alien.stimmung('jagt');
    spule(3, () => gesten.fuehren(U));
    stelle('ganz', U, innerWidth / innerHeight);
    kamera.position.set(-16, 17, -20);
    kamera.near = 0.1;
    kamera.lookAt(13, 6, 14);
    kamera.fov = 48;
    kamera.updateProjectionMatrix();
    renderer.render(szene, kamera);
  } else tafel(ABLAEUFE[bildname] ? bildname : 'greifen');
  document.body.dataset.fertig = 'ja';
} else {
  // Von Hand: Zeiger führt die Hand, Knöpfe lösen die Gesten an der letzten Stelle aus.
  addEventListener('resize', groesse);
  const leiste = document.querySelector<HTMLDivElement>('#leiste')!;
  const knopf = (text: string, was: () => void) => {
    const k = document.createElement('button');
    k.textContent = text;
    k.addEventListener('click', was);
    leiste.append(k);
  };
  const spieler = mensch('#c2604f', U.x, U.y, U.z);
  const stelleHand: Punkt = { ...U };
  const sichten = ['ganz', 'alien', 'mensch'] as const;
  let sicht = 0;
  let fort = 0;
  let zieht = false;
  knopf('Ansicht', () => void (sicht = (sicht + 1) % sichten.length));
  knopf('greifen', () => gesten.greifen({ ...stelleHand }, {
    beiZugriff() {
      const nah = Math.hypot(spieler.position.x - stelleHand.x, spieler.position.z - stelleHand.z) < 0.55;
      if (nah) gesten.tragen(spieler);
      else gesten.fehlgriff({ ...stelleHand });
    },
  }));
  knopf('einwerfen', () => gesten.einwerfen({ x: stelleHand.x < 12 ? 4 : 20, y: 0, z: 10.8 }));
  knopf('klopfen', () => gesten.klopfen({ ...stelleHand }));
  knopf('abreissen', () => {
    fort = 0;
    zieht = true;
    gesten.abreissen({ x: 20.8, y: 2.9, z: 6 }, { beiVersatz: wackle(leitern.rechts) });
  });
  knopf('loslassen', () => gesten.loslassen());
  knopf('schuetteln', () => gesten.schuetteln({ beiVersatz: (x) => void (kiste.position.x = x) }));
  knopf('geblendet', () => gesten.geblendet());
  knopf('abbrechen', () => gesten.abbrechen());
  for (const s of STIMMUNGEN) knopf(s, () => alien.stimmung(s));

  const strahl = new Raycaster();
  const boden = new Plane(new Vector3(0, 1, 0), 0);
  const treffer = new Vector3();
  renderer.domElement.addEventListener('pointermove', (e) => {
    strahl.setFromCamera(new Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), kamera);
    if (!strahl.ray.intersectPlane(boden, treffer)) return;
    stelleHand.x = Math.min(24.6, Math.max(-0.6, treffer.x));
    stelleHand.z = Math.min(11.4, Math.max(-0.6, treffer.z));
    alien.blick(stelleHand);
  });
  const stand = document.querySelector<HTMLDivElement>('#stand')!;
  let vorher = performance.now();
  renderer.setAnimationLoop((jetzt: number) => {
    const dt = (jetzt - vorher) / 1000;
    vorher = jetzt;
    if (zieht && gesten.laeuft === 'abreissen') gesten.fortschritt((fort += dt / 2));
    else zieht = false;
    if (!gesten.laeuft || gesten.laeuft === 'tragen') gesten.fuehren(stelleHand);
    gesten.aktualisieren(dt);
    alien.aktualisieren(dt);
    stelle(sichten[sicht]!, sicht === 2 ? spieler.position : stelleHand, innerWidth / innerHeight);
    renderer.render(szene, kamera);
    const { calls, triangles } = renderer.info.render;
    stand.textContent = `${gesten.laeuft ?? 'schwebt'} · ${calls} Aufrufe · ${triangles} Dreiecke`;
  });
}

import.meta.hot?.accept(() => location.reload());
