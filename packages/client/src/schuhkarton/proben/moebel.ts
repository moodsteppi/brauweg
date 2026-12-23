/**
 * Probeseite für Möbel und Geschenke. Haus und Mensch sind einfache
 * Ersatzkörper im richtigen Maß — die echten bauen andere Aufgaben.
 *
 * Ohne `?bild=` läuft ein einzelnes Möbel zum Drehen und Umschalten. Mit
 * `?bild=<name>` steht ein Standbild: Die Zeit wird in festen Schritten
 * vorgespult, damit jedes Bild wiederholbar ist. Namen: siehe BILDER.
 */
import {
  ACESFilmicToneMapping, BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshToonMaterial,
  OrthographicCamera, PCFShadowMap, PerspectiveCamera, Scene, SphereGeometry, Vector3, WebGLRenderer, type Camera, type Object3D,
} from 'three';

import { baueMoebel, MOEBELARTEN, type Guete, type MoebelArt, type Moebelmodell, type MoebelZustand } from '../modelle/moebel';

const frage = new URLSearchParams(location.search);
const guete: Guete = frage.get('guete') === 'niedrig' ? 'niedrig' : 'hoch';
const bildname = frage.get('bild');

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: bildname !== null });
renderer.setPixelRatio(Math.min(devicePixelRatio, guete === 'hoch' ? 2 : 1.5));
renderer.setSize(innerWidth, innerHeight);
// Wie in der Spielszene: Schattenkarte nur in hoher Güte, gleiche Tonwertkurve.
renderer.shadowMap.enabled = guete === 'hoch';
renderer.shadowMap.type = PCFShadowMap;
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.prepend(renderer.domElement);

// Licht und Tonwerte sind die der Spielszene bei Tag; sonst stimmten die Farben hier und dort nicht überein.
const szene = new Scene();
szene.background = new Color('#e6dcc6');
const himmel = new HemisphereLight('#ffffff', '#c9b48c', 1.5);
const sonne = new DirectionalLight('#fff3da', 2.1);
sonne.castShadow = true;
sonne.shadow.mapSize.setScalar(2048);
sonne.shadow.normalBias = 0.03;
sonne.shadow.radius = 4;
szene.add(himmel, sonne, sonne.target);
function sonneAuf(mitte: Vector3, halb: number): void {
  sonne.target.position.copy(mitte);
  sonne.position.copy(mitte).add(new Vector3(-0.35, 1, 0.55).multiplyScalar(20));
  Object.assign(sonne.shadow.camera, { left: -halb, right: halb, top: halb, bottom: -halb, near: 1, far: 45 });
  sonne.shadow.camera.updateProjectionMatrix();
}

const stoffe = new Map<string, MeshToonMaterial>();
const stoff = (ton: string): MeshToonMaterial => {
  let m = stoffe.get(ton);
  if (!m) stoffe.set(ton, (m = new MeshToonMaterial({ color: ton })));
  return m;
};
function koerper(form: BoxGeometry | SphereGeometry, ton: string, x: number, y: number, z: number, wohin: Object3D): Mesh {
  const m = new Mesh(form, stoff(ton));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  wohin.add(m);
  return m;
}
const block = (b: number, h: number, t: number, ton: string, x: number, y: number, z: number, wohin: Object3D = szene): Mesh =>
  koerper(new BoxGeometry(b, h, t), ton, x, y, z, wohin);
function ellipse(rx: number, ry: number, rz: number, ton: string, x: number, y: number, z: number, wohin: Object3D): void {
  koerper(new SphereGeometry(1, 20, 14), ton, x, y, z, wohin).scale.set(rx, ry, rz);
}

/** Vergleichsmensch, 1,1 hoch, Radius 0,25, in den Farben von Mensch 0 — nur Maßstab, nicht das Spielmodell. */
function mensch(ton: string, x: number, z: number, y = 0, wohin: Object3D = szene): Group {
  const g = new Group();
  for (const s of [-1, 1]) {
    ellipse(0.075, 0.2, 0.08, '#2d3a4a', s * 0.085, 0.2, 0, g);
    ellipse(0.06, 0.04, 0.1, '#fbf7ec', s * 0.085, 0.04, 0.02, g);
    ellipse(0.055, 0.16, 0.06, ton, s * 0.2, 0.52, 0.02, g);
    ellipse(0.05, 0.05, 0.05, '#f2cda6', s * 0.21, 0.38, 0.05, g);
  }
  ellipse(0.2, 0.22, 0.16, ton, 0, 0.5, 0, g);
  ellipse(0.21, 0.215, 0.2, '#f2cda6', 0, 0.86, 0.01, g);
  ellipse(0.222, 0.17, 0.21, '#5b3a2c', 0, 0.945, -0.04, g);
  ellipse(0.11, 0.045, 0.1, '#dba63c', 0, 0.665, 0.03, g);
  for (const s of [-1, 1]) ellipse(0.02, 0.028, 0.012, '#2d2a32', s * 0.07, 0.83, 0.2, g);
  g.position.set(x, y, z);
  wohin.add(g);
  return g;
}

const stuecke: Moebelmodell[] = [];
interface Stand { y?: number; viertel?: number; zustand?: MoebelZustand; wohin?: Object3D }
function stelle(art: MoebelArt, x: number, z: number, { y = 0, viertel = 0, zustand = 'normal', wohin = szene }: Stand = {}): Moebelmodell {
  const m = baueMoebel(art, { guete });
  m.gruppe.position.set(x, y, z);
  m.gruppe.rotation.y = (viertel * Math.PI) / 2;
  m.zustand(zustand);
  wohin.add(m.gruppe);
  stuecke.push(m);
  return m;
}
/** Feste Schritte: Zwei Aufnahmen desselben Bilds sind Punkt für Punkt gleich. */
const spule = (sekunden: number): void => { for (let k = 0; k < sekunden * 60; k++) for (const m of stuecke) m.aktualisieren(1 / 60); };

const boden = (b: number, t: number, x: number, z: number, ton = '#e2c79c'): Mesh => block(b, 0.2, t, ton, x, -0.1, z);

const perspektive = new PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 200);
/** Rückt so weit ab und schiebt so lange, bis der Kasten das Bild füllt — auf jedem Seitenverhältnis. */
function rahme(min: Vector3, max: Vector3, richtung: Vector3, oeffnung = 36, rand = 1.03): Camera {
  const ziel = min.clone().add(max).multiplyScalar(0.5), p = new Vector3(), rechts = new Vector3(), hoch = new Vector3(), n = richtung.clone().normalize();
  perspektive.fov = oeffnung;
  perspektive.updateProjectionMatrix();
  const halb = Math.tan((oeffnung * Math.PI) / 360);
  let weit = 30;
  for (let k = 0; k < 60; k++) {
    perspektive.position.copy(ziel).addScaledVector(n, weit);
    perspektive.lookAt(ziel);
    perspektive.updateMatrixWorld();
    let [l, r, u, o] = [9, -9, 9, -9];
    for (let e = 0; e < 8; e++) {
      p.set(e & 1 ? max.x : min.x, e & 2 ? max.y : min.y, e & 4 ? max.z : min.z).project(perspektive);
      [l, r, u, o] = [Math.min(l, p.x), Math.max(r, p.x), Math.min(u, p.y), Math.max(o, p.y)];
    }
    perspektive.matrixWorld.extractBasis(rechts, hoch, p);
    ziel.addScaledVector(rechts, ((l + r) / 2) * weit * halb * perspektive.aspect * 0.6).addScaledVector(hoch, ((u + o) / 2) * weit * halb * 0.6);
    weit *= 1 + (Math.max(r - l, o - u) / 2 * rand - 1) * 0.6;
  }
  return perspektive;
}
function schild(text: string, links: number, oben: number): void {
  const d = document.createElement('div');
  d.className = 'schild';
  d.textContent = text;
  d.style.left = `${links}px`;
  d.style.top = `${oben}px`;
  document.body.append(d);
}
function schildAn(text: string, ort: Vector3): void {
  const p = ort.clone().project(perspektive);
  schild(text, ((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight);
}
const messwerte = { stuecke: 0, moebelAufrufe: 0, moebelDreiecke: 0 };
function messen(): { aufrufe: number; dreiecke: number } {
  const { calls, triangles } = renderer.info.render;
  return { aufrufe: calls, dreiecke: triangles };
}
function zeichne(kamera: Camera, text = ''): void {
  renderer.render(szene, kamera);
  const { aufrufe, dreiecke } = messen();
  // Die Möbel für sich: Schattenkarte, Ersatzhaus und Ersatzmenschen zählen im Gesamtwert mit.
  let netze = 0, flaechen = 0;
  for (const m of stuecke) m.gruppe.traverseVisible((o) => { if (o instanceof Mesh) { netze++; flaechen += o.geometry.getIndex()!.count / 3; } });
  Object.assign(messwerte, { stuecke: stuecke.length, moebelAufrufe: netze, moebelDreiecke: flaechen });
  stand.textContent = `${text} · Güte ${guete} · gesamt ${aufrufe} Aufrufe, ${dreiecke.toLocaleString('de-DE')} Dreiecke · nur Möbel ${netze} und ${flaechen.toLocaleString('de-DE')}`;
}
const stand = document.getElementById('stand')!;

// ------------------------------------------------------------------ Standbilder

const breitbild = innerWidth / innerHeight;
function uebersicht(richtung: Vector3, titel: string): void {
  const spalten = breitbild > 1.9 ? 9 : 7, zeilen = Math.ceil(MOEBELARTEN.length / spalten), dx = 3, dz = richtung.z > 0.1 || richtung.z < 0 ? 4 : 2.75;
  boden(spalten * dx + 60, zeilen * dz + 60, 0, 0);
  const ort = (k: number): [number, number] => [((k % spalten) - (spalten - 1) / 2) * dx, (Math.floor(k / spalten) - (zeilen - 1) / 2) * dz];
  MOEBELARTEN.forEach((art, k) => {
    const [x, z] = ort(k);
    // Das Turmseil hängt über drei Meter hoch; weiter vorn verdeckt es die Reihe dahinter nicht.
    stelle(art, x - 0.35, z + (art === 'turmseil' && richtung.z > 0.1 ? 1.6 : 0));
    // Neben jedem Stück derselbe Mensch: So ist die Größe ohne Rechnen zu sehen.
    mensch('#5f97a8', x + 1.12, z + 0.2);
  });
  const halb = new Vector3((spalten * dx) / 2, 0, (zeilen * dz) / 2);
  sonneAuf(new Vector3(), Math.max(halb.x, halb.z) + 1);
  // Lange Brennweite: Die Stücke am Rand stünden sonst schräg im Bild.
  const kamera = rahme(halb.clone().negate(), halb.clone().setY(0.6), richtung, 14);
  MOEBELARTEN.forEach((art, k) => { const [x, z] = ort(k); schildAn(art, new Vector3(x, 0, z + 1.08)); });
  zeichne(kamera, titel);
}

/** Jede Art von oben, von vorn, von hinten und von der Seite, das größte Maß genau 40 CSS-Pixel. */
function klein(): void {
  // Am Handy rücken die Zellen zusammen; die 40 Pixel bleiben, sonst sagte die Tafel nichts aus.
  const px = 40, zelle = innerHeight < 500 ? 42 : 50, je = 4, gruppeB = zelle * je + (innerHeight < 500 ? 0 : 16), spalten = Math.max(1, Math.floor(innerWidth / gruppeB)), hoehe = 52, zeileH = hoehe + 16;
  const blicke: [Vector3, Vector3][] = [
    [new Vector3(0, 1, 0), new Vector3(0, 0, -1)], [new Vector3(0, 0.25, 1), new Vector3(0, 1, 0)],
    [new Vector3(0, 0.25, -1), new Vector3(0, 1, 0)], [new Vector3(1, 0.25, 0), new Vector3(0, 1, 0)],
  ];
  const ortho = new OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  renderer.autoClear = false;
  renderer.setClearColor('#e6dcc6');
  renderer.clear();
  renderer.setScissorTest(true);
  MOEBELARTEN.forEach((art, k) => {
    const m = stelle(art, 0, 0), { b, t, h } = m.masse;
    const x0 = (k % spalten) * gruppeB + (innerWidth - spalten * gruppeB) / 2, y0 = Math.floor(k / spalten) * zeileH + (innerHeight < 500 ? 4 : 30);
    sonneAuf(new Vector3(0, h / 2, 0), 2.5);
    // Ein Maßstab für alle vier Ansichten: So groß ist das Stück im Spiel, keine Ansicht wird geschönt.
    const halb = (Math.max(b, t, h) / 2) * (zelle / px);
    blicke.forEach(([richtung, hoch], j) => {
      Object.assign(ortho, { left: -halb, right: halb, top: (halb * hoehe) / zelle, bottom: (-halb * hoehe) / zelle });
      ortho.updateProjectionMatrix();
      ortho.up.copy(hoch);
      ortho.position.set(0, h / 2, 0).addScaledVector(richtung.clone().normalize(), 15);
      ortho.lookAt(0, h / 2, 0);
      const x = x0 + j * zelle, y = innerHeight - y0 - hoehe;
      renderer.setViewport(x, y, zelle, hoehe);
      renderer.setScissor(x, y, zelle, hoehe);
      renderer.render(szene, ortho);
    });
    szene.remove(m.gruppe);
    m.entsorgen();
    schild(art, x0 + (zelle * je) / 2, y0 + hoehe);
  });
  stuecke.length = 0;
  stand.textContent = innerHeight < 500 ? '' : 'je Art: oben · vorn · hinten · Seite, 40 px';
}

const ZUSTAENDE: MoebelZustand[] = ['normal', 'gezogen', 'verdeckt', 'offen', 'wackelt'];
function zustaende(arten: MoebelArt[], richtung = new Vector3(0.05, 0.75, 1), titel = 'Zustände'): void {
  const dx = 3.2, dz = 3.5, spalten = ZUSTAENDE.length;
  boden(80, 80, 0, 0);
  arten.forEach((art, r) => ZUSTAENDE.forEach((zustand, k) =>
    stelle(art, (k - (spalten - 1) / 2) * dx, (r - (arten.length - 1) / 2) * dz, { zustand })));
  // Kurz nach Beginn: Das Nachbeben ist noch zu sehen, alles andere steht schon.
  spule(0.56);
  const halb = new Vector3((spalten * dx) / 2, 0, (arten.length * dz) / 2);
  sonneAuf(new Vector3(), Math.max(halb.x, halb.z) + 1);
  const kamera = rahme(halb.clone().negate(), halb.clone().setY(1.2), richtung, 20);
  ZUSTAENDE.forEach((z, k) => schildAn(z, new Vector3((k - (spalten - 1) / 2) * dx, 0, halb.z - 0.15)));
  zeichne(kamera, titel);
}

/** Der weiche Übergang in Einzelbildern: links der Anfang, rechts das Ende. */
function verlauf(): void {
  const reihen: [MoebelArt, MoebelZustand][] = [['tisch', 'verdeckt'], ['kiste', 'offen'], ['schrank', 'offen']], zeiten = [0.05, 0.15, 0.25, 0.4, 0.7, 1.4];
  boden(80, 80, 0, 0);
  reihen.forEach(([art, zustand], r) => zeiten.forEach((zeit, k) => {
    const m = stelle(art, (k - 2.5) * 2.3, (r - 1) * 3.6);
    m.aktualisieren(1 / 60);
    m.zustand(zustand);
    for (let s = 0; s < zeit * 60; s++) m.aktualisieren(1 / 60);
  }));
  sonneAuf(new Vector3(), 9);
  const kamera = rahme(new Vector3(-7, 0, -4.4), new Vector3(7, 1.2, 5), new Vector3(0.05, 0.75, 1), 20);
  zeiten.forEach((zeit, k) => schildAn(`${zeit.toLocaleString('de-DE')} s`, new Vector3((k - 2.5) * 2.3, 0, 4.7)));
  zeichne(kamera, 'Verlauf nach dem Umschalten');
}

/** Oben Mensch gegen Pappe aus Alien-Sicht, rechts dieselbe Pappe von der Seite. */
function pappfigur(): void {
  boden(80, 80, 0, 0);
  mensch('#5f97a8', -0.7, 0);
  stelle('pappfigur', 0.7, 0);
  sonneAuf(new Vector3(), 4);
  renderer.autoClear = false;
  const blicke: [string, Vector3][] = [['genau von oben', new Vector3(0, 1, 0.001)], ['Alien-Sicht', new Vector3(0, 1.48, 1)], ['schräg vorn', new Vector3(0.5, 0.5, 1)], ['von der Seite', new Vector3(1, 0.22, 0.25)]];
  boden(300, 300, 0, 0).position.y = -0.11;
  const b = innerWidth / blicke.length;
  perspektive.aspect = b / innerHeight;
  perspektive.updateProjectionMatrix();
  renderer.clear();
  renderer.setScissorTest(true);
  blicke.forEach(([text, richtung], k) => {
    renderer.setViewport(k * b, 0, b, innerHeight);
    renderer.setScissor(k * b, 0, b, innerHeight);
    renderer.render(szene, rahme(new Vector3(-1.1, 0, -0.4), new Vector3(1.1, 1.15, 0.4), richtung, 24));
    schild(text, (k + 0.5) * b, innerHeight - 30);
  });
  stand.textContent = 'links Mensch, rechts Pappfigur';
}

/** Oberkante des Bodens; in der Probe liegt er auf 0 statt auf 0,2. */
const HAUSBODEN = 0;
function haus(x0: number, x1: number): void {
  boden(x1 - x0, 5, (x0 + x1) / 2, 2.5, '#dcbf92');
  block(x1 - x0, 3, 0.15, '#c9dbd2', (x0 + x1) / 2, 1.5, -0.075);
  block(0.15, 3, 5.15, '#efe6d2', x0 - 0.075, 1.5, 2.425);
  // Rechts nur ein Rest der Wand, damit man hineinsieht
  block(0.15, 0.25, 5.15, '#efe6d2', x1 + 0.075, 0.125, 2.425);
  for (let k = 1; k < x1 - x0; k++) block(0.02, 0.004, 5, '#c7a878', x0 + k, 0.001, 2.5).castShadow = false;
}
/** Nach dieser Zeit stehen alle Federn, ein Nachbeben ist noch zu sehen. */
const RUHE = 0.9;
function turm(): void {
  haus(0, 6);
  // Reihenfolge des Kerns: breit nach unten; Abstand zur Wand 0,5
  let y = HAUSBODEN;
  for (const art of ['tisch', 'kommode', 'hocker'] as const) { y += stelle(art, 2, 0.75, { y }).masse.h; }
  mensch('#c2604f', 2, 0.75, y);
  stelle('turmseil', 3.2, 0);
  y = HAUSBODEN;
  for (const art of ['sofa', 'fernseher', 'kiste', 'buch'] as const) { y += stelle(art, 4.75, 0.75, { y, zustand: art === 'buch' ? 'wackelt' : 'normal' }).masse.h; }
  mensch('#a9cf8f', 3.4, 2.4);
  spule(RUHE);
  sonneAuf(new Vector3(3, 1, 2), 5);
  zeichne(rahme(new Vector3(0.2, 0, 0), new Vector3(5.9, 3.5, 2.6), new Vector3(-0.35, 0.5, 1)), 'Turm an der Wand');
}
/** Eingerichtetes Haus mit allem, was in einer Nacht zusammenkommen kann. */
function einrichten(): void {
  haus(0, 6);
  stelle('bett', 0.8, 1.2);
  stelle('schrank', 4.9, 0.4, { zustand: 'offen' });
  stelle('kommode', 3.4, 0.35);
  stelle('teppich', 3.0, 3.0);
  stelle('tisch', 3.2, 2.9);
  stelle('stuhl', 2.0, 2.9, { viertel: 1 });
  stelle('hocker', 4.4, 3.3);
  stelle('suppe', 3.35, 2.85, { y: 0.75 });
  stelle('buch', 2.85, 2.95, { y: 0.75, viertel: 1 });
  stelle('wecker', 3.6, 0.35, { y: 0.8 });
  stelle('lampe', 1.9, 0.45);
  stelle('kissen', 1.55, 3.9);
  stelle('ball', 5.4, 4.3);
  stelle('kiste', 0.75, 3.9, { viertel: 1, zustand: 'gezogen' });
  stelle('pappfigur', 5.4, 2.3);
}
function zimmer(richtung: Vector3, titel: string): void {
  einrichten();
  mensch('#c2604f', 4.2, 4.3);
  spule(RUHE);
  sonneAuf(new Vector3(3, 0.5, 2.5), 5);
  zeichne(rahme(new Vector3(0, 0, 0), new Vector3(6, 1.9, 5), richtung), titel);
}
/** Blick der Menschen: von der Rückwand nach vorn, Augenhöhe — sie sehen die Möbel von hinten. */
function innen(): void {
  haus(0, 6);
  stelle('sofa', 2.2, 3.2);
  stelle('fernseher', 4.4, 3.4);
  stelle('kommode', 0.9, 3.3);
  stelle('stuhl', 3.4, 2.4);
  stelle('kiste', 5.4, 2.3);
  stelle('wecker', 0.9, 3.3, { y: 0.8 });
  mensch('#5f97a8', 2.9, 1.7);
  sonneAuf(new Vector3(3, 0.5, 2.5), 5);
  perspektive.fov = 55;
  perspektive.updateProjectionMatrix();
  perspektive.position.set(2.9, 1.75, -0.9);
  perspektive.lookAt(2.9, 0.6, 3.2);
  szene.children.filter((o) => o.position.z === -0.075).forEach((o) => { o.visible = false; });
  zeichne(perspektive, 'Menschensicht, Möbel von hinten');
}
/** Volle Spielrunde: 25 Möbel in drei Zimmern, für die Messwerte. */
function haushalt(): void {
  einrichten();
  haus(0, 18);
  const rest: [MoebelArt, number, number, Stand?][] = [
    ['kommode', 8.2, 0.35, { zustand: 'offen' }], ['hocker', 10.6, 3.9], ['vorhang', 9.8, 0.2], ['sofa', 8.4, 3, { zustand: 'verdeckt' }], ['fernseher', 11, 1.2],
    ['tisch', 15.6, 1.2, { zustand: 'verdeckt' }], ['hocker', 13.4, 4.2], ['kommode', 17.6, 3.4, { viertel: 1 }], ['lieferkiste', 14, 1, { zustand: 'offen' }], ['bodenloch', 15.5, 3.4, { zustand: 'offen' }],
  ];
  for (const [art, x, z, s] of rest) stelle(art, x, z, s);
  spule(RUHE);
  sonneAuf(new Vector3(9, 0, 2.5), 11);
  zeichne(rahme(new Vector3(0, 0, 0), new Vector3(18, 1.5, 5), new Vector3(0, 1.48, 1)), `${stuecke.length} Möbel`);
}

const BILDER: Record<string, () => void> = {
  oben: () => uebersicht(new Vector3(0, 1, 0.001), 'von oben'),
  schraeg: () => uebersicht(new Vector3(0, 0.75, 1), 'von schräg vorn'),
  hinten: () => uebersicht(new Vector3(0, 0.6, -1), 'von hinten'),
  klein,
  verlauf,
  pappfigur,
  turm,
  innen,
  haushalt,
  zustaende1: () => zustaende(['schrank', 'kiste', 'tisch', 'kommode']),
  zustaende2: () => zustaende(['lieferkiste', 'sofa', 'bett', 'pappfigur']),
  zustaende3: () => zustaende(['vorhang', 'fernseher', 'stuhl', 'lampe']),
  zustaende4: () => zustaende(['teppich', 'decke', 'ball', 'bodenloch']),
  zimmer: () => zimmer(new Vector3(0.12, 1.1, 1), 'Zimmer von schräg vorn'),
  zimmeroben: () => zimmer(new Vector3(0, 1, 0.12), 'Zimmer von oben'),
};

// ------------------------------------------------------------------ Einzelstück

function einzeln(): void {
  boden(40, 40, 0, 0);
  mensch('#5f97a8', 1.6, 0);
  sonneAuf(new Vector3(), 4);
  let art = (frage.get('art') as MoebelArt | null) ?? 'schrank', zustand: MoebelZustand = 'normal', stueck = stelle(art, 0, 0);
  let kreis = 0.5, neigung = 0.6, weit = 6;
  const leiste = (id: string, namen: readonly string[], ist: () => string, wahl: (name: string) => void): void => {
    const knoepfe = namen.map((name) => {
      const k = document.createElement('button');
      k.textContent = name;
      k.onclick = () => { wahl(name); male(); };
      document.getElementById(id)!.append(k);
      return k;
    });
    const male = (): void => knoepfe.forEach((k) => k.setAttribute('aria-pressed', String(k.textContent === ist())));
    male();
  };
  leiste('arten', MOEBELARTEN, () => art, (name) => {
    szene.remove(stueck.gruppe);
    stueck.entsorgen();
    stuecke.length = 0;
    art = name as MoebelArt;
    stueck = stelle(art, 0, 0, { zustand });
  });
  leiste('zustaende', ZUSTAENDE, () => zustand, (name) => { zustand = name as MoebelZustand; });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!e.buttons) return;
    kreis -= e.movementX * 0.008;
    neigung = Math.min(1.5, Math.max(0.05, neigung + e.movementY * 0.006));
  });
  renderer.domElement.addEventListener('wheel', (e) => { weit = Math.min(20, Math.max(2, weit * (1 + e.deltaY * 0.001))); }, { passive: true });
  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    perspektive.aspect = innerWidth / innerHeight;
    perspektive.updateProjectionMatrix();
  });
  let zuletzt = performance.now();
  renderer.setAnimationLoop((jetzt) => {
    stueck.zustand(zustand);
    stueck.aktualisieren((jetzt - zuletzt) / 1000);
    zuletzt = jetzt;
    perspektive.position.set(Math.sin(kreis) * Math.cos(neigung), Math.sin(neigung), Math.cos(kreis) * Math.cos(neigung)).multiplyScalar(weit).add(new Vector3(0.4, 0.5, 0));
    perspektive.lookAt(0.4, 0.4, 0);
    zeichne(perspektive, art);
  });
}

if (bildname) {
  document.body.classList.add('bild');
  (BILDER[bildname] ?? BILDER.schraeg!)();
} else einzeln();
document.body.dataset.fertig = 'ja';
Object.assign(window, { __moebel: { ...messen(), ...messwerte, geometrien: renderer.info.memory.geometries, programme: renderer.info.programs?.length } });
