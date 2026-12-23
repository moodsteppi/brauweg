/**
 * Probeseite der drei Menschen. Ohne Schalter zum Anfassen, mit `?bild=` als Standbild:
 *
 *   ?bild=alle              alle drei nebeneinander, von vorn, von der Seite, von hinten und von oben
 *   ?bild=<zustand>         vier Bilder des Ablaufs: schräg von vorn, von oben, von hinten
 *   ?bild=zustaende         jeder Zustand ein Bild
 *   ?bild=zeichen           jedes Zeichen ein Bild, `?sicht=oben` von oben
 *   ?bild=ablauf            zehn Sekunden Spiel als Bildfolge, zwei Bilder je Sekunde
 *   ?bild=wechsel           Übergänge zwischen gegensätzlichen Zuständen, Bild für Bild
 *   ?guete=niedrig          wie am schwachen Handy
 *
 * Standbilder rechnen mit festen Zeitschritten, also zeigt derselbe Aufruf immer dasselbe Bild.
 */
import {
  ACESFilmicToneMapping, BoxGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshToonMaterial,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, TorusGeometry, Vector3, WebGLRenderer, type Object3D,
} from 'three';

import { baueMensch, type Menschfigur, type MenschZeichenname, type MenschZustandsname } from '../modelle/mensch';
import { ZEICHEN, type Zeichenname } from '../modelle/mensch/zeichen';
import { GRIFF, SITZHOEHE, ZUSTAENDE, type Zustandsname } from '../modelle/mensch/zustaende';

const frage = new URLSearchParams(location.search);
const guete = frage.get('guete') === 'niedrig' ? 'niedrig' : 'hoch';
const bild = frage.get('bild');
const BILD = 1 / 60;

const TEMPO: Partial<Record<Zustandsname, number>> = { laufen: 2.4, schleichen: 0.8, ziehen: 0.8, schieben: 0.8, tragen: 1.9, rennen: 3.2 };
/** Wann die vier Bilder entstehen: Beginn und Abstand in Sekunden. */
const TAKT: Partial<Record<Zustandsname, readonly [number, number]>> = {
  stehen: [1, 1.7], laufen: [1, 0.09], schleichen: [1, 0.2], ziehen: [1, 0.17], schieben: [1, 0.17], tragen: [1, 0.1], rennen: [1, 0.075],
  klettern: [1, 0.24], graben: [1.48, 0.185], verstecken: [1.2, 0.55], schlafen: [1.5, 1.2], essen: [1.9, 0.42], sofa: [1.5, 0.45],
  gehoben: [1, 0.6], zappeln: [1, 0.08], gefangen: [1.016, 0.469], rutschen: [1, 0.15], jubeln: [0.9, 0.12], traurig: [1, 0.75],
  stolpern: [0.12, 0.41], benutzen: [1, 0.27], beleidigt: [1, 0.2],
};

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: bild !== null });
renderer.setPixelRatio(Math.min(devicePixelRatio, guete === 'hoch' ? 2 : 1.5));
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = guete === 'hoch';
renderer.shadowMap.type = PCFShadowMap;
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);

const szene = new Scene();
szene.background = new Color('#efe6d2');
szene.add(new HemisphereLight('#ffffff', '#c9b48c', 1.6));
const sonne = new DirectionalLight('#fff3da', 2);
sonne.position.set(3.5, 7, 4.5);
sonne.castShadow = true;
sonne.shadow.mapSize.set(2048, 2048);
sonne.shadow.radius = 5;
sonne.shadow.bias = -0.0006;
sonne.shadow.normalBias = 0.03;
Object.assign(sonne.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 22 });
szene.add(sonne);
const stoff = (farbe: string): MeshToonMaterial => new MeshToonMaterial({ color: farbe });
const boden = new Mesh(new PlaneGeometry(40, 40), stoff('#e2d3b0'));
boden.rotation.x = -Math.PI / 2;
boden.receiveShadow = true;
szene.add(boden);

/** Schlichte Gegenstände, damit man sieht, woran die Figur zieht, sitzt oder klopft. */
function kiste(b: number, h: number, t: number, farbe: string): Mesh {
  const m = new Mesh(new BoxGeometry(b, h, t).translate(0, h / 2, 0), stoff(farbe));
  m.castShadow = m.receiveShadow = true;
  return m;
}
function requisite(z: Zustandsname): Object3D | null {
  const g = new Group();
  if (z === 'ziehen' || z === 'schieben') {
    const m = kiste(0.62, 0.58, 0.4, '#c9a06a'), vorn = GRIFF.vor + (z === 'ziehen' ? 0.06 : 0.035);
    m.position.z = vorn + 0.2;
    g.add(m);
    if (z === 'ziehen') {
      const stange = kiste(0.4, 0.035, 0.035, '#7a3358');
      stange.position.set(0, GRIFF.hoch - 0.02, GRIFF.vor + 0.005);
      g.add(stange);
    }
  } else if (z === 'klettern') {
    const m = kiste(0.9, 1.7, 0.4, '#b98f5e');
    m.position.z = 0.46;
    g.add(m);
  } else if (z === 'sofa') {
    const sitz = kiste(1, SITZHOEHE, 0.7, '#7a3358'), lehne = kiste(1, 0.85, 0.2, '#7a3358');
    sitz.position.z = -0.12;
    lehne.position.z = -0.5;
    g.add(sitz, lehne);
  } else if (z === 'schlafen') g.add(kiste(0.95, 0.02, 1.5, '#5f97a8'));
  else if (z === 'gefangen') {
    const glas = new Mesh(new CylinderGeometry(0.36, 0.43, 1.3, 32, 1, true).translate(0, 0.65, 0), new MeshToonMaterial({ color: '#cfe6ec', transparent: true, opacity: 0.17, side: DoubleSide, depthWrite: false }));
    const rand = new Mesh(new TorusGeometry(0.36, 0.012, 6, 40).rotateX(Math.PI / 2).translate(0, 1.3, 0), stoff('#5f97a8'));
    const fuss = new Mesh(new TorusGeometry(0.43, 0.014, 6, 40).rotateX(Math.PI / 2).translate(0, 0.014, 0), stoff('#5f97a8'));
    g.add(glas, rand, fuss);
  } else return null;
  return g;
}

interface Platz { figur: Menschfigur; traeger: Group; beiwerk: Object3D | null }
const plaetze: Platz[] = ([0, 1, 2] as const).map((farbe) => {
  const figur = baueMensch({ farbe, guete }), traeger = new Group();
  traeger.add(figur.gruppe);
  szene.add(traeger);
  return { figur, traeger, beiwerk: null };
});

/** Setzt die Figuren in eine Reihe. */
function reihe(abstand: number, gier = 0, mitte = 0): void {
  plaetze.forEach((p, i) => { p.traeger.position.set((i - 1) * abstand + mitte, 0, 0); p.traeger.rotation.set(0, gier, 0); });
}

function stelle(z: Zustandsname): void {
  reihe(ABSTAND[z] ?? 0.92, GIER[z] ?? 0, MITTE[z] ?? 0);
  plaetze.forEach((p) => {
    p.beiwerk?.removeFromParent();
    p.beiwerk = requisite(z);
    if (p.beiwerk) p.traeger.add(p.beiwerk);
    p.figur.zustand(z, TEMPO[z] ?? 0);
    p.figur.tragen(z === 'tragen' ? kiste(0.44, 0.3, 0.34, '#c9a06a') : null);
    p.figur.gruppe.position.y = z === 'gehoben' || z === 'zappeln' ? 0.55 : z === 'klettern' ? 0.3 : z === 'schlafen' ? 0.02 : 0;
    p.traeger.rotation.x = z === 'rutschen' ? 0.22 : 0;
  });
  boden.rotation.x = -Math.PI / 2 + (z === 'rutschen' ? 0.22 : 0);
}

const rechne = (dauer: number): void => {
  for (let n = Math.round(dauer / BILD); n > 0; n--) for (const p of plaetze) p.figur.aktualisieren(BILD);
};

interface Blick { von: readonly [number, number, number]; auf: readonly [number, number, number]; weit?: number }
const VORN: Blick = { von: [1.5, 2, 5.2], auf: [0, 0.6, 0], weit: 21 };
const OBEN: Blick = { von: [0, 5.2, 3.4], auf: [0, 0.45, 0], weit: 20 };
const HINTEN: Blick = { von: [-1.5, 2.2, -5.2], auf: [0, 0.6, 0], weit: 21 };
/** Zustände, bei denen ein Gegenstand vor der Figur steht, zeigen sie von der Seite oder von hinten. */
const GIER: Partial<Record<Zustandsname, number>> = { ziehen: 1.2, schieben: 1.2, klettern: 2.5, tragen: 0.6, schlafen: -1.2, graben: 0.7 };
/** Was vor oder hinter der Figur steht, zählt für die Bildmitte mit. */
const MITTE: Partial<Record<Zustandsname, number>> = { ziehen: -0.3, schieben: -0.3, tragen: -0.12, schlafen: -0.14 };
const ABSTAND: Partial<Record<Zustandsname, number>> = { ziehen: 1.35, schieben: 1.35, schlafen: 1.35, sofa: 1.2, klettern: 1.05, rutschen: 1.1, zappeln: 1.1, stolpern: 1.1, graben: 1.05, gefangen: 1 };
const kamera = new PerspectiveCamera(30, 1, 0.1, 80);

/** Zeichnet in ein Feld eines Rasters; `x`, `y` zählen von oben links. */
function zelle(x: number, y: number, spalten: number, zeilen: number, b: Blick, titel = '', breite = 1.75): void {
  const w = innerWidth / spalten, h = innerHeight / zeilen;
  renderer.setViewport(x * w, innerHeight - (y + 1) * h, w, h);
  renderer.setScissor(x * w, innerHeight - (y + 1) * h, w - 1, h - 1);
  renderer.setScissorTest(true);
  kamera.aspect = w / h;
  kamera.fov = b.weit ?? 30;
  // Schmale Felder zeigen denselben Ausschnitt in der Breite, statt die Äußeren abzuschneiden.
  const soll = breite;
  if (kamera.aspect < soll) kamera.fov = (Math.atan(Math.tan((kamera.fov * Math.PI) / 360) * (soll / kamera.aspect)) * 360) / Math.PI;
  kamera.position.set(...b.von);
  kamera.lookAt(...b.auf);
  kamera.updateProjectionMatrix();
  renderer.render(szene, kamera);
  if (!titel) return;
  const s = document.createElement('div');
  s.className = 'schild';
  s.textContent = titel;
  s.style.left = `${x * w + 6}px`;
  // Unten links, denn oben stehen Mützen und Sprechblasen.
  s.style.bottom = `${innerHeight - (y + 1) * h + 5}px`;
  document.body.append(s);
}

const zustandsnamen = Object.keys(ZUSTAENDE) as Zustandsname[];
const zeichennamen = Object.keys(ZEICHEN) as Zeichenname[];

/** Zehn Sekunden Spiel: Wer ist wann wo und tut was. */
interface Szenenpunkt { t: number; x: number; z: number; tut: Zustandsname; sagt?: Zeichenname; hoch?: number }
const REGIE: readonly (readonly Szenenpunkt[])[] = [
  [
    { t: 0, x: -1.6, z: 0.6, tut: 'schleichen' }, { t: 2, x: -0.5, z: 0.9, tut: 'stehen', sagt: 'leise' }, { t: 3.4, x: -0.5, z: 0.9, tut: 'stehen', sagt: 'dort' },
    { t: 4.4, x: -0.5, z: 0.9, tut: 'laufen' }, { t: 5.4, x: 1.2, z: -0.4, tut: 'verstecken' }, { t: 7.6, x: 1.2, z: -0.4, tut: 'laufen' }, { t: 8.5, x: 0.7, z: 0.9, tut: 'jubeln' }, { t: 10, x: 0.7, z: 0.9, tut: 'jubeln' },
  ],
  [
    { t: 0, x: 1.7, z: 0.4, tut: 'essen' }, { t: 1.8, x: 1.7, z: 0.4, tut: 'stehen' }, { t: 2.2, x: 1.7, z: 0.4, tut: 'rennen' }, { t: 3, x: 0.6, z: 1.3, tut: 'stolpern' }, { t: 4.8, x: 0.9, z: 1.3, tut: 'traurig' },
    { t: 6, x: 0.9, z: 1.3, tut: 'laufen' }, { t: 7, x: -0.4, z: 1, tut: 'graben' }, { t: 8.6, x: -0.4, z: 1, tut: 'jubeln' }, { t: 10, x: -0.4, z: 1, tut: 'jubeln' },
  ],
  [
    { t: 0, x: 0.3, z: -0.9, tut: 'tragen' }, { t: 1.6, x: -1.3, z: -0.8, tut: 'stehen', sagt: 'komm' }, { t: 3, x: -1.3, z: -0.8, tut: 'gehoben', hoch: 0.8 }, { t: 4, x: -0.9, z: -0.6, tut: 'zappeln', hoch: 0.9, sagt: 'hilf' },
    { t: 5.6, x: -1.4, z: 0.4, tut: 'stehen' }, { t: 6, x: -1.4, z: 0.4, tut: 'stehen', sagt: 'ablenken' }, { t: 8, x: -1.4, z: 0.4, tut: 'laufen' }, { t: 8.7, x: -1.4, z: 1, tut: 'jubeln' }, { t: 10, x: -1.4, z: 1, tut: 'jubeln' },
  ],
];
const last = kiste(0.5, 0.4, 0.4, '#c9a06a');
function regie(t: number, dt: number): void {
  REGIE.forEach((punkte, i) => {
    const { figur } = plaetze[i]!, g = figur.gruppe;
    let n = 0;
    while (n < punkte.length - 2 && t >= punkte[n + 1]!.t) n++;
    const a = punkte[n]!, b = punkte[n + 1]!, u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))), weit = Math.hypot(b.x - a.x, b.z - a.z);
    g.position.set(a.x + (b.x - a.x) * u, 0, a.z + (b.z - a.z) * u);
    const hochSoll = a.hoch ?? 0;
    figur.gruppe.userData.hoch = (g.userData.hoch as number | undefined ?? 0) + (hochSoll - (g.userData.hoch as number | undefined ?? 0)) * (1 - Math.exp(-7 * dt));
    g.position.y = g.userData.hoch as number;
    const soll = weit > 0.05 && !a.hoch ? Math.atan2(b.x - a.x, b.z - a.z) : 0.1, diff = Math.atan2(Math.sin(soll - g.rotation.y), Math.cos(soll - g.rotation.y));
    g.rotation.y = t === 0 ? soll : g.rotation.y + diff * (1 - Math.exp(-10 * dt));
    figur.zustand(a.tut, weit / (b.t - a.t));
    figur.tragen(a.tut === 'tragen' ? last : null);
    if (a.sagt && t - a.t < 1.3) figur.zeichen(a.sagt); else figur.zeichen(null);
    figur.aktualisieren(dt);
  });
}

/** Wer mit einem Möbel hantiert oder liegt, braucht mehr Platz am Rand. */
const RAND: Partial<Record<Zustandsname, number>> = { ziehen: 1.18, schieben: 1.12, schlafen: 1.12 };

function standbild(name: string): void {
  document.body.classList.add('bild');
  const oben = frage.get('sicht') === 'oben';
  if (name === 'alle') {
    reihe(0.95);
    rechne(0.8);
    const nah: Blick = { von: [0, 1.15, 5.2], auf: [0, 0.6, 0], weit: 16 };
    zelle(0, 0, 2, 2, nah, 'vorn');
    reihe(0.95, 0.7);
    rechne(0.6);
    zelle(1, 0, 2, 2, { ...nah, von: [0, 1.9, 5] }, 'schräg vorn');
    reihe(0.95, Math.PI);
    rechne(0.6);
    zelle(0, 1, 2, 2, { ...nah, von: [0, 1.7, 5] }, 'hinten (Kamera der Menschen)');
    reihe(0.95, 0);
    rechne(0.6);
    zelle(1, 1, 2, 2, { von: [0, 4.6, 3.1], auf: [0, 0.4, 0], weit: 17 }, 'oben (Kamera des Aliens)');
  } else if (name === 'zustaende') {
    zustandsnamen.forEach((z, i) => {
      stelle(z);
      rechne(TAKT[z]![0]);
      zelle(i % 6, Math.floor(i / 6), 6, 4, oben ? OBEN : VORN, z, 1.75 * (RAND[z] ?? 1));
    });
  } else if (name === 'zeichen') {
    reihe(1.05);
    zeichennamen.forEach((z, i) => {
      plaetze.forEach((p) => p.figur.zeichen(z));
      rechne(0.62);
      zelle(i % 4, Math.floor(i / 4), 4, 3, oben ? OBEN : { ...VORN, auf: [0, 0.8, 0], weit: 22 }, z);
      plaetze.forEach((p) => p.figur.zeichen(null));
      rechne(0.6);
    });
  } else if (name === 'ablauf') {
    reihe(0);
    let n = 0;
    for (let i = 0; i < 20; i++) {
      for (; n <= i * 30 + 15; n++) regie(n * BILD, BILD);
      zelle(i % 5, Math.floor(i / 5), 5, 4, { von: [0, 3.6, 6.8], auf: [0, 0.88, 0.2], weit: 29 }, `${((n - 1) * BILD).toFixed(1).replace('.', ',')} s`, 1.45);
    }
  } else if (name === 'wechsel') {
    const paare: [Zustandsname, Zustandsname][] = [['stehen', 'schlafen'], ['laufen', 'verstecken'], ['schlafen', 'rennen'], ['jubeln', 'sofa']];
    paare.forEach(([a, b], y) => {
      stelle(a);
      rechne(1.4);
      for (let x = 0; x < 6; x++) {
        if (x === 1) stelle(b);
        if (x) rechne(0.084);
        zelle(x, y, 6, 4, VORN, x ? `${b} ${Math.round(x * 83)} ms` : a);
      }
    });
  } else if (name in ZUSTAENDE) {
    const z = name as Zustandsname, [ab, takt] = TAKT[z]!;
    stelle(z);
    rechne(ab);
    for (let i = 0; i < 4; i++) {
      if (i) rechne(takt);
      const eng = 1.32 * Math.max(1.06, (ABSTAND[z] ?? 0) / 0.92) * (RAND[z] ?? 1);
      zelle(i, 0, 4, 3, VORN, `${z} · ${(ab + i * takt).toFixed(2).replace('.', ',')} s`, eng);
      zelle(i, 1, 4, 3, OBEN, '', eng);
      zelle(i, 2, 4, 3, HINTEN, '', eng);
    }
  }
}

/** Aufrufe und Dreiecke für ein Bild mit allen dreien, ohne Boden und Beiwerk. */
function messe(): { aufrufe: number; dreiecke: number; msJeBild: number } {
  const versteckt = szene.children.filter((k) => k.visible && k instanceof Mesh);
  for (const v of versteckt) v.visible = false;
  renderer.info.reset();
  renderer.setScissorTest(false);
  kamera.position.set(0, 1.5, 6);
  kamera.lookAt(0, 0.5, 0);
  renderer.render(szene, kamera);
  const { calls, triangles } = renderer.info.render;
  for (const v of versteckt) v.visible = true;
  const n = 600, start = performance.now();
  for (let i = 0; i < n; i++) for (const p of plaetze) p.figur.aktualisieren(BILD);
  return { aufrufe: calls, dreiecke: triangles, msJeBild: (performance.now() - start) / n };
}

function zumAnfassen(): void {
  let jetzt: MenschZustandsname = 'stehen', sagt: MenschZeichenname | null = null, sagtBis = 0, abspiel = -1;
  let dreh = 0.3, neigung = 0.32, weite = 6;
  const leiste = document.querySelector<HTMLElement>('#leiste')!, stand = document.querySelector<HTMLElement>('#stand')!;
  const knopf = (text: string, tun: () => void, klasse = ''): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.className = klasse;
    b.addEventListener('click', tun);
    leiste.append(b);
    return b;
  };
  const markiere = (): void => { for (const b of leiste.children) b.setAttribute('aria-pressed', String(b.textContent === (abspiel >= 0 ? 'Ablauf' : jetzt))); };
  knopf('Ablauf', () => { stelle('stehen'); reihe(0); abspiel = 0; markiere(); });
  for (const z of zustandsnamen) knopf(z, () => {
    abspiel = -1;
    jetzt = z;
    for (const p of plaetze) { p.figur.gruppe.position.set(0, 0, 0); p.figur.gruppe.rotation.y = 0; }
    stelle(z);
    markiere();
  });
  for (const z of zeichennamen) knopf(z, () => { sagt = z; sagtBis = performance.now() + 2500; }, 'zeichen');
  reihe(1.1);
  markiere();

  let zieht = false;
  const c = renderer.domElement;
  c.addEventListener('pointerdown', (e) => { zieht = true; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointerup', () => { zieht = false; });
  c.addEventListener('pointercancel', () => { zieht = false; });
  c.addEventListener('pointermove', (e) => {
    if (!zieht) return;
    dreh -= e.movementX * 0.008;
    neigung = Math.min(1.5, Math.max(0.02, neigung + e.movementY * 0.006));
  });
  c.addEventListener('wheel', (e) => { weite = Math.min(14, Math.max(2.5, weite * (1 + e.deltaY * 0.001))); }, { passive: true });

  let vorher = performance.now(), n = 0, seit = vorher;
  const auf = new Vector3(0, 0.5, 0);
  renderer.setAnimationLoop((jetztMs: number) => {
    const dt = Math.min(0.1, Math.max(0, (jetztMs - vorher) / 1000));
    vorher = jetztMs;
    if (abspiel >= 0) { regie(abspiel, dt); abspiel = abspiel + dt > 10 ? 0 : abspiel + dt; }
    else for (const p of plaetze) { if (sagt && jetztMs < sagtBis) p.figur.zeichen(sagt); p.figur.aktualisieren(dt); }
    renderer.info.reset();
    kamera.aspect = innerWidth / innerHeight;
    kamera.fov = 30;
    kamera.position.set(Math.sin(dreh) * Math.cos(neigung), Math.sin(neigung), Math.cos(dreh) * Math.cos(neigung)).multiplyScalar(weite).add(auf);
    kamera.lookAt(auf);
    kamera.updateProjectionMatrix();
    renderer.render(szene, kamera);
    n++;
    if (jetztMs - seit > 500) {
      const { calls, triangles } = renderer.info.render;
      stand.textContent = `${guete} · ${Math.round((n * 1000) / (jetztMs - seit))} Bilder/s · ${calls} Aufrufe · ${triangles.toLocaleString('de')} Dreiecke`;
      n = 0;
      seit = jetztMs;
    }
  });
}

const passe = (): void => renderer.setSize(innerWidth, innerHeight);
passe();
Object.assign(window, { messe });
if (bild) {
  standbild(bild);
  document.body.dataset.fertig = 'ja';
} else {
  addEventListener('resize', passe);
  zumAnfassen();
}
