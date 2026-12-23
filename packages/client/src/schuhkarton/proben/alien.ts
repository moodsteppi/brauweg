/**
 * Probeseite für das Alien: graues Ersatzhaus, Pappmenschen, Becher — nur
 * damit Größe, Blick und Griff im echten Maßstab zu sehen sind. Die richtigen
 * Modelle bauen andere Aufgaben.
 *
 * `?bild=<name>` stellt ein Standbild: Die Zeit läuft dann nicht von selbst,
 * sondern wird in festen Schritten vorgespult — jedes Bild ist wiederholbar.
 */
import {
  AmbientLight,
  BoxGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshToonMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Object3D,
} from 'three';

import { baueAlien, baueGesten, sichtkreis, STIMMUNGEN, type Guete } from '../modelle/alien';
import { stufenVerlauf } from '../modelle/alien/werkstoffe';

const frage = new URLSearchParams(location.search);
const guete: Guete = frage.get('guete') === 'niedrig' ? 'niedrig' : 'hoch';
const bildname = frage.get('bild');

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: bildname !== null });
renderer.setPixelRatio(Math.min(devicePixelRatio, guete === 'hoch' ? 2 : 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
document.body.prepend(renderer.domElement);

const szene = new Scene();
const himmelTag = new Color('#d9e4df');
const himmelNacht = new Color('#23233a');
szene.background = himmelTag.clone();
const kamera = new PerspectiveCamera(50, 1, 0.1, 200);

const sonne = new DirectionalLight('#fff3dc', 2.4);
sonne.position.set(2, 24, -8);
sonne.target.position.set(9, 0, 6);
sonne.castShadow = true;
sonne.shadow.mapSize.setScalar(guete === 'hoch' ? 2048 : 1024);
Object.assign(sonne.shadow.camera, { left: -20, right: 20, top: 18, bottom: -18, near: 1, far: 60 });
sonne.shadow.normalBias = 0.06;
const himmel = new HemisphereLight('#fdf6e6', '#b9a58c', 1.7);
const grund = new AmbientLight('#8a90c8', 0);
szene.add(sonne, sonne.target, himmel, grund);

function nacht(an: boolean): void {
  (szene.background as Color).copy(an ? himmelNacht : himmelTag);
  sonne.intensity = an ? 0.55 : 2.4;
  sonne.color.set(an ? '#93a5e0' : '#fff3dc');
  himmel.intensity = an ? 0.35 : 1.7;
  grund.intensity = an ? 0.75 : 0;
}

const verlauf = stufenVerlauf();
const stoffe = new Map<string, MeshToonMaterial>();
const stoff = (ton: string) => {
  let m = stoffe.get(ton);
  if (!m) stoffe.set(ton, (m = new MeshToonMaterial({ color: ton, gradientMap: verlauf })));
  return m;
};
function koerper(form: BufferGeometry, ton: string, x: number, y: number, z: number, in_: Object3D): Mesh {
  const m = new Mesh(form, stoff(ton));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  in_.add(m);
  return m;
}
const kiste = (b: number, h: number, t: number, ton: string, x: number, y: number, z: number, in_: Object3D) =>
  koerper(new BoxGeometry(b, h, t), ton, x, y, z, in_);

// Schreibtisch und Ersatzhaus
kiste(40, 1, 24, '#d8b98a', 9, -0.5, 4, szene);
// Drehpunkt des Kippens ist die linke Unterkante, deshalb sitzt sie im Ursprung.
const haus = new Group();
szene.add(haus);
kiste(18.3, 0.2, 5.3, '#e6cfa6', 9, 0.1, 2.5, haus);
const wandton = ['#efe6d2', '#c9dbd2', '#ecd2b8'];
for (let i = 0; i < 3; i++) {
  kiste(6, 3, 0.15, wandton[i]!, 3 + i * 6, 1.7, 5.075, haus);
  kiste(6, 3, 0.15, wandton[i]!, 3 + i * 6, 1.7, -0.075, haus);
}
for (const x of [-0.075, 6, 12, 18.075]) kiste(0.15, 3, 5.3, '#e2d6bd', x, 1.7, 2.5, haus);

function mensch(ton: string, x: number, z: number): Group {
  const g = new Group();
  koerper(new CapsuleGeometry(0.22, 0.3, 4, 12), ton, 0, 0.37, 0, g);
  koerper(new SphereGeometry(0.24, 16, 12), '#f0c9a0', 0, 0.86, 0, g);
  g.position.set(x, 0.2, z);
  haus.add(g);
  return g;
}
const menschen = [mensch('#c2604f', 7.6, 1.6), mensch('#5f97a8', 10.4, 2.6), mensch('#dba63c', 3, 2)];

const sofa = new Group();
kiste(2, 0.45, 0.9, '#5f97a8', 0, 0.3, 0, sofa);
kiste(2, 0.6, 0.25, '#4d8294', 0, 0.75, 0.35, sofa);
sofa.position.set(10.2, 0.2, 4.2);
haus.add(sofa);
const kissen = kiste(0.7, 0.7, 0.7, '#a9cf8f', 8.6, 0.55, 3.4, haus);

const becher = new Group();
const becherwand = koerper(new CylinderGeometry(0.85, 1.05, 2.1, 24, 1, true), '#c2604f', 0, 1.05, 0, becher);
becherwand.material = stoff('#c2604f').clone();
(becherwand.material as MeshToonMaterial).side = 2;
koerper(new CylinderGeometry(0.85, 0.85, 0.08, 24), '#c2604f', 0, 2.1, 0, becher);
becher.position.set(21.5, 0, 3);
szene.add(becher);

const alien = baueAlien({ guete, lampenlicht: true });
szene.add(alien.gruppe);
const gesten = baueGesten(alien);
const kreis = sichtkreis(2.6);
kreis.staerke(0);
szene.add(kreis.gruppe);

const STREIFEN = 6;
function groesse(): void {
  renderer.setSize(innerWidth, innerHeight);
  kamera.aspect = innerWidth / innerHeight;
  kamera.updateProjectionMatrix();
}
groesse();
addEventListener('resize', groesse);

type Ansicht = 'totale' | 'gesicht' | 'innen' | 'oben' | 'hand';
function stelle(ansicht: Ansicht, x = 9, z = 1): void {
  const [ort, ziel, weite]: [Vector3, Vector3, number] = {
    totale: [new Vector3(9, 9, -20), new Vector3(9, 4.6, 6), 44],
    gesicht: [new Vector3(x, 5.6, -5), new Vector3(x, 8.6, 10), 46],
    // Augenhöhe eines Menschen: Hausboden 0,2 plus knapp ein Meter.
    innen: [new Vector3(x, 1.15, z), new Vector3(x, 6.3, 10), 62],
    // Alien-Sicht: die Kamera sitzt vor der Stirn, sonst verdeckt der eigene Kopf das Haus.
    oben: [new Vector3(9, 18, 8.8), new Vector3(9, 0, 2), 44],
    hand: [new Vector3(x - 5, 11.5, -8), new Vector3(x + 0.4, 3.4, 4), 44],
  }[ansicht] as [Vector3, Vector3, number];
  kamera.position.copy(ort);
  kamera.lookAt(ziel);
  kamera.fov = weite;
  kamera.updateProjectionMatrix();
}

function spule(sekunden: number): void {
  for (let t = 0; t < sekunden; t += 1 / 60) {
    gesten.aktualisieren(1 / 60);
    alien.aktualisieren(1 / 60);
    kreis.aktualisieren(1 / 60);
  }
}

/** Mehrere Ansichten nebeneinander in einer Leinwand. */
function tafel(spalten: number, felder: { schild: string; vor: () => void }[]): void {
  const zeilen = Math.ceil(felder.length / spalten);
  const [b, h] = [innerWidth / spalten, innerHeight / zeilen];
  renderer.setScissorTest(true);
  felder.forEach(({ schild, vor }, i) => {
    const [s, z] = [i % spalten, Math.floor(i / spalten)];
    vor();
    kamera.aspect = b / h;
    kamera.updateProjectionMatrix();
    const x = s * b + STREIFEN / 2;
    const y = innerHeight - (z + 1) * h + STREIFEN / 2;
    renderer.setViewport(x, y, b - STREIFEN, h - STREIFEN);
    renderer.setScissor(x, y, b - STREIFEN, h - STREIFEN);
    renderer.render(szene, kamera);
    const e = document.createElement('div');
    e.className = 'schild';
    e.textContent = schild;
    e.style.left = `${s * b + b / 2}px`;
    e.style.top = `${z * h + 8}px`;
    document.body.append(e);
  });
}

const einzel = () => renderer.render(szene, kamera);
const BILDER: Record<string, () => void> = {
  stimmungen() {
    alien.blick({ x: 9, y: 2.6, z: -3 });
    spule(3);
    tafel(
      6,
      STIMMUNGEN.map((s) => ({
        schild: s,
        vor() {
          alien.blick(s === 'beleidigt' ? { x: 8, y: 1.5, z: 1 } : { x: 9, y: 2.6, z: -3 });
          alien.stimmung(s);
          spule(s === 'schlafend' ? 7 : s === 'verliebt' ? 4 : 2.1);
          if (s === 'schlafend') {
            kamera.position.set(6.4, 11, -4.5);
            kamera.lookAt(8.8, 2.9, 8);
            kamera.fov = 42;
          } else stelle('gesicht');
        },
      })),
    );
  },
  greifen() {
    const ziel = kissen;
    alien.blick({ x: 8.6, y: 0.6, z: 3.4 });
    spule(3);
    gesten.heben(ziel).abstellen({ x: 11, y: 0.2, z: 1.2 }).ruhe();
    const nach = (t: number, schild: string) => ({
      schild,
      vor() {
        spule(t);
        alien.blick(ziel.getWorldPosition(new Vector3()));
        stelle('hand', 9.4);
      },
    });
    tafel(2, [nach(0.45, '1 ansetzen'), nach(0.68, '2 zufassen'), nach(0.6, '3 heben'), nach(1.42, '4 abstellen')]);
  },
  hand() {
    alien.blick({ x: 9, y: 1, z: 3 });
    spule(3);
    const naeher = (x: number) => {
      stelle('hand', x);
      kamera.fov = 25;
      kamera.lookAt(x, 2.5, 2.9);
      kamera.updateProjectionMatrix();
    };
    tafel(3, [
      {
        schild: 'offen',
        vor() {
          alien.hand({ x: 9, y: 2.2, z: 2.5 }, 0);
          spule(1);
          naeher(9);
        },
      },
      {
        schild: 'Mensch gehalten',
        vor() {
          const m = menschen[0]!.getWorldPosition(new Vector3());
          alien.hand({ x: m.x, y: 0.95, z: m.z }, 0);
          spule(1.2);
          alien.hand({ x: m.x, y: 0.95, z: m.z }, 1);
          alien.halten(menschen[0]!);
          spule(0.3);
          alien.hand({ x: 9, y: 2.4, z: 2.5 }, 1);
          spule(1.2);
          naeher(9);
        },
      },
      {
        schild: 'tippen',
        vor() {
          alien.halten(null);
          alien.hand({ x: 10.4, y: 1.34, z: 2.6 }, 0.4, { form: 'tippen' });
          spule(1.2);
          naeher(10);
        },
      },
    ]);
  },
  innen() {
    alien.blick({ x: 9, y: 0.9, z: 1.2 });
    spule(4);
    stelle('innen', 9, 0.6);
    einzel();
  },
  innennah() {
    alien.stimmung('neugierig');
    alien.blick({ x: 9, y: 0.9, z: 0.9 });
    spule(4);
    stelle('innen', 9, 0.6);
    einzel();
  },
  innenhand() {
    alien.blick({ x: 9.4, y: 0.9, z: 2.6 });
    alien.stimmung('neugierig');
    alien.hand({ x: 10.4, y: 1.5, z: 2.8 }, 0.1);
    spule(4);
    stelle('innen', 8.4, 0.4);
    einzel();
  },
  blick() {
    const orte: [string, number, number][] = [
      ['schaut ins linke Zimmer', 15, 2.5],
      ['schaut dich an', 9, 0.8],
      ['schaut ins rechte Zimmer', 3, 2.5],
    ];
    tafel(
      1,
      orte.map(([schild, x, z]) => ({
        schild,
        vor() {
          // Nur kurz nach dem Blickwechsel: Der Körper ist noch nicht nachgerutscht.
          alien.blick({ x: 9, y: 0.8, z: 1.5 });
          spule(5);
          alien.blick({ x, y: 0.8, z });
          spule(0.9);
          stelle('innen', 9, 0.6);
          kamera.fov = 27;
          kamera.lookAt(9, 7.6, 10);
        },
      })),
    );
  },
  schlaf() {
    nacht(true);
    alien.stimmung('schlafend');
    spule(9);
    kamera.position.set(4, 10.5, -7);
    kamera.lookAt(9.4, 2.6, 7);
    kamera.fov = 46;
    kamera.updateProjectionMatrix();
    einzel();
  },
  schlafinnen() {
    nacht(true);
    alien.stimmung('schlafend');
    spule(9);
    stelle('innen', 9, 0.4);
    einzel();
  },
  lampe() {
    nacht(true);
    alien.stimmung('misstrauisch');
    alien.lampe(true);
    alien.blick({ x: 7.6, y: 0.5, z: 1.8 });
    spule(4);
    // Von schräg oben: Sonst verdeckt die Hauswand genau den Lichtfleck.
    kamera.position.set(15, 17, -11);
    kamera.lookAt(8.4, 4, 4.6);
    kamera.fov = 46;
    kamera.updateProjectionMatrix();
    einzel();
  },
  lampeinnen() {
    nacht(true);
    alien.stimmung('misstrauisch');
    alien.lampe(true);
    alien.blick({ x: 8, y: 0.5, z: 2 });
    spule(4);
    stelle('innen', 10.2, 0.4);
    einzel();
  },
  kreis() {
    alien.blick({ x: 9.2, y: 0.6, z: 2.4 });
    kreis.ziel({ x: 9.2, y: 0.2, z: 2.4 });
    kreis.staerke(1);
    alien.hand({ x: 12.6, y: 1.6, z: 3 }, 0.2);
    spule(3);
    stelle('oben');
    einzel();
  },
  totale() {
    alien.blick({ x: 9, y: 0.6, z: 2 });
    alien.stimmung('neugierig');
    alien.hand({ x: 13, y: 2.4, z: 2.5 }, 0.2);
    spule(3);
    stelle('totale');
    einzel();
  },
  becher() {
    menschen[1]!.position.set(21.5, 0, -2);
    alien.blick({ x: 21, y: 1, z: 0 });
    spule(3.4);
    gesten.stuelpen(becher, { x: 21.5, y: 0, z: -2 });
    const v = (t: number, schild: string) => ({
      schild,
      vor() {
        spule(t);
        kamera.position.set(13, 9, -16);
        kamera.lookAt(21, 4, 2);
        kamera.fov = 44;
      },
    });
    tafel(3, [v(1.05, 'aufnehmen'), v(1.3, 'ausholen'), v(0.7, 'stülpen')]);
  },
  kippen() {
    alien.blick({ x: 14, y: 2, z: 2 });
    spule(3);
    kippe();
    const v = (t: number, schild: string) => ({
      schild,
      vor() {
        spule(t);
        stelle('totale');
      },
    });
    tafel(2, [v(0.85, 'ansetzen'), v(1.7, 'gekippt')]);
  },
};

function kippe(): void {
  gesten
    .kippen({
      kante: { x: 18.1, y: 3.3, z: 2.5 },
      drehpunkt: { x: 0, y: 0, z: 0 },
      winkel: 0.24,
      beiWinkel: (w) => void (haus.rotation.z = w),
    })
    .ruhe();
}

const messung = {
  bild: bildname,
  guete,
  aufrufe: 0,
  dreiecke: 0,
  alienDreiecke: 0,
};
alien.gruppe.traverse((o) => {
  const m = o as Mesh;
  if (m.isMesh && m.name.startsWith('alien')) messung.alienDreiecke += (m.geometry.index?.count ?? 0) / 3;
});
Object.assign(window, { __alien: { alien, gesten, messung, spule, renderer, szene, kamera } });

if (bildname) {
  document.body.classList.add('bild');
  (BILDER[bildname] ?? BILDER.totale!)();
  messung.aufrufe = renderer.info.render.calls;
  messung.dreiecke = renderer.info.render.triangles;
  document.body.dataset.fertig = 'ja';
} else {
  // Von Hand: Zeiger = Blick und Hand, Tippen auf einen Knopf = Geste.
  const leiste = document.querySelector<HTMLDivElement>('#leiste')!;
  const knoepfe: HTMLButtonElement[] = [];
  const knopf = (text: string, was: (k: HTMLButtonElement) => void) => {
    const k = document.createElement('button');
    k.textContent = text;
    k.addEventListener('click', () => was(k));
    leiste.append(k);
    return k;
  };
  let ansicht: Ansicht = 'totale';
  let dunkel = false;
  let leuchtet = false;
  let gedaempft = false;
  const ansichten: Ansicht[] = ['totale', 'innen', 'oben', 'gesicht'];
  knopf('Ansicht', () => stelle((ansicht = ansichten[(ansichten.indexOf(ansicht) + 1) % ansichten.length]!)));
  knopf('Nacht', () => nacht((dunkel = !dunkel)));
  knopf('Lampe', () => alien.lampe((leuchtet = !leuchtet)));
  knopf('Kreis', () => kreis.staerke((gedaempft = !gedaempft) ? 1 : 0));
  knopf('Tippen', () => gesten.tippen(menschen[0]!.getWorldPosition(new Vector3()).add(new Vector3(0, 1.1, 0))).ruhe());
  knopf('Heben', () => gesten.heben(kissen).abstellen({ x: 7 + Math.random() * 4, y: 0.2, z: 1.2 }).ruhe());
  knopf('Becher', () => gesten.stuelpen(becher, { x: 21 + Math.random() * 3, y: 0, z: -2 + Math.random() * 4 }).ruhe());
  knopf('Kippen', kippe);
  for (const s of STIMMUNGEN) {
    const k = knopf(s, () => {
      alien.stimmung(s);
      knoepfe.forEach((a) => a.setAttribute('aria-pressed', String(a === k)));
    });
    knoepfe.push(k);
  }
  stelle(ansicht);

  const strahl = new Raycaster();
  const ebene = new Plane(new Vector3(0, 1, 0), -0.8);
  const treffer = new Vector3();
  let gedrueckt = false;
  const zeiger = (e: PointerEvent) => {
    strahl.setFromCamera(
      new Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2),
      kamera,
    );
    if (!strahl.ray.intersectPlane(ebene, treffer) || treffer.length() > 60) return;
    alien.blick(treffer);
    kreis.ziel({ x: treffer.x, y: 0.2, z: treffer.z });
    if (gedrueckt && !gesten.laeuft) alien.hand(treffer, 0.2);
  };
  renderer.domElement.addEventListener('pointerdown', (e) => {
    gedrueckt = true;
    zeiger(e);
  });
  addEventListener('pointerup', () => {
    gedrueckt = false;
    if (!gesten.laeuft) alien.hand(null, 0);
  });
  addEventListener('pointermove', zeiger);

  const stand = document.querySelector<HTMLDivElement>('#stand')!;
  let vorher = performance.now();
  let bilder = 0;
  let seit = vorher;
  renderer.setAnimationLoop((jetzt: number) => {
    const dt = (jetzt - vorher) / 1000;
    vorher = jetzt;
    gesten.aktualisieren(dt);
    alien.aktualisieren(dt);
    kreis.aktualisieren(dt);
    renderer.render(szene, kamera);
    bilder++;
    if (jetzt - seit > 500) {
      const { calls, triangles } = renderer.info.render;
      stand.textContent = `${Math.round((bilder * 1000) / (jetzt - seit))} B/s · ${calls} Aufrufe · ${triangles} Dreiecke`;
      bilder = 0;
      seit = jetzt;
    }
  });
}

// Beim Entwickeln die Seite sauber neu laden statt ein zweites Alien zu stapeln.
import.meta.hot?.accept(() => location.reload());
