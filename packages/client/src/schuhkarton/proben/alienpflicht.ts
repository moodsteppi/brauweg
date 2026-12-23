/**
 * Probeseite für die Pflicht des Alien: `alien.html?ort=pflicht`. Es horcht auf, geht, ist fort und kommt zurück,
 * gesehen von Menschen auf E0 und auf E2. Dort muss man es ohne Text erkennen; aus der Alienkamera sieht man nur Hände.
 *
 * `&bild=ruf|geht|weg|kommt` stellt eine Stufe als Bildfolge (oben E0, unten E2), `&spiel=` wählt den Anlass.
 * `&bild=anlaesse&stufe=ruf|weg` stellt die fünf Anlässe nebeneinander, `&bild=abbruch` Wechsel mitten in der Stufe.
 * `&feld=<n>` zeigt ein Feld davon in voller Größe. Ohne `bild` laufen die Stufen von Hand.
 *
 * Arena und Zimmer baut eine andere Aufgabe. Liegen ihre Modelle schon da, stehen sie hier; sonst tut es Pappe mit
 * offenen Fenstern in der Vorderwand. Eine dichte Wand zeigte für E0 ein falsches Bild: Man sieht dort hindurch.
 */
import {
  BoxGeometry, CapsuleGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshToonMaterial, PerspectiveCamera,
  Scene, SphereGeometry, WebGLRenderer, type BufferGeometry, type Object3D,
} from 'three';

import {
  ANLAESSE, baueAlien, PFLICHT_DAUER, PFLICHTSTUFEN, SITZ_ARENA, stosswert,
  type Alien, type Guete, type PflichtStufe, type Punkt, type SpielArt,
} from '../modelle/alien';
import { stufenVerlauf } from '../modelle/alien/werkstoffe';

const frage = new URLSearchParams(location.search);
const guete: Guete = frage.get('guete') === 'hoch' ? 'hoch' : 'niedrig';
const bildname = frage.get('bild');
const feld = frage.get('feld');
const auswahl = <T extends string>(liste: readonly T[], wert: string | null, sonst: T): T => liste.find((x) => x === wert) ?? sonst;
const anlass = auswahl(ANLAESSE, frage.get('spiel'), 'kessel');

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: bildname !== null });
renderer.setPixelRatio(bildname ? 1 : Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);

// Licht wie in der Szene.
const szene = new Scene();
szene.background = new Color('#efe6d2');
const sonne = new DirectionalLight('#fff3da', 2);
sonne.position.set(3, 26, 20);
sonne.target.position.set(12, 0, 6);
szene.add(new HemisphereLight('#ffffff', '#c9b48c', 1.6), sonne, sonne.target);
const kamera = new PerspectiveCamera(50, 1, 0.1, 200);

// ---------------------------------------------------------------- Umgebung

const verlauf = stufenVerlauf();
function teil(form: BufferGeometry, ton: string, x: number, y: number, z: number, in_: Object3D): Mesh {
  const m = new Mesh(form, new MeshToonMaterial({ color: ton, gradientMap: verlauf }));
  m.position.set(x, y, z);
  in_.add(m);
  return m;
}
/** Quader von Ecke zu Ecke. */
const klotz = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, ton: string, in_: Object3D) =>
  teil(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), ton, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, in_);

function ersatzarena(g: Group): void {
  klotz(-0.3, 24.3, -0.2, 0, -0.3, 12.3, '#e6cfa6', g);
  klotz(-0.3, 24.3, 0, 7.5, -0.3, 0, '#efe6d2', g);
  for (const x of [-0.3, 24]) klotz(x, x + 0.3, 0, 7.5, 0, 12, '#d5cbb2', g);
  klotz(0, 24, 0, 0.45, 12, 12.3, '#efe6d2', g);
  klotz(0, 24, 6.9, 7.5, 12, 12.3, '#efe6d2', g);
  for (const x of [0, 7.88, 15.88, 23.7]) klotz(x, x + 0.3, 0.45, 6.9, 12, 12.3, '#efe6d2', g);
  for (const [x0, x1, z1] of [[0, 5, 3], [19, 24, 3], [10, 14, 2.2]] as const) klotz(x0, x1, 4.8, 5, 0, z1, '#ecd2b8', g);
  klotz(0, 24, 2.3, 2.5, 0, 2.6, '#c9dbd2', g);
}
function ersatzzimmer(g: Group): void {
  klotz(-11, 35, -1.2, -0.2, -8, 24, '#d8b98a', g);
  klotz(-60, 60, -18.6, -18.2, -20, 46, '#c9b48c', g);
  klotz(-60, 60, -18.2, 40, 45, 46, '#e3d8bf', g);
  for (let i = 0; i < 4; i++) klotz(-10, 28, -18 + i * 13, -17 + i * 13, 39, 45, '#b98d5b', g);
}

interface Kulisse { gruppe: Object3D; aktualisieren(dt: number): void; ansicht?(rolle: 'mensch'): void }
const module = import.meta.glob<Record<string, (a: { guete: Guete }) => Kulisse>>('../jagd/modelle/{arena,tisch}.ts');
async function kulisse(datei: 'arena' | 'tisch', ersatz: (g: Group) => void): Promise<boolean> {
  const bau = (await module[`../jagd/modelle/${datei}.ts`]?.())?.[datei === 'arena' ? 'baueArena' : 'baueTisch'];
  if (!bau) {
    const g = new Group();
    ersatz(g);
    szene.add(g);
    return false;
  }
  const m = bau({ guete });
  m.ansicht?.('mensch');
  m.aktualisieren(0);
  szene.add(m.gruppe);
  return true;
}
const echt = { arena: await kulisse('arena', ersatzarena), zimmer: await kulisse('tisch', ersatzzimmer) };

const MENSCHEN: Record<'E0' | 'E2', Punkt> = { E0: { x: 7, y: 0, z: 4.5 }, E2: { x: 12, y: 5, z: 1.2 } };
for (const [ton, p] of [['#c2604f', MENSCHEN.E0], ['#5f97a8', MENSCHEN.E2]] as const) {
  const g = new Group();
  teil(new CapsuleGeometry(0.22, 0.3, 4, 10), ton, 0, 0.37, 0, g);
  teil(new SphereGeometry(0.24, 14, 10), '#f0c9a0', 0, 0.86, 0, g);
  g.position.set(p.x, p.y, p.z);
  szene.add(g);
}

/** Zahlen aus kamera.ts: 3,1 hinter dem Menschen, 1,55 darüber, Bildfenster nach oben geschoben. `stoss` wackelt. */
function stelle(wer: Punkt, stoss = 0): void {
  kamera.aspect = innerWidth / innerHeight;
  kamera.position.set(wer.x, wer.y + 1.55 + stoss * 0.09, wer.z - 3.1);
  kamera.rotation.set(0, Math.PI, 0);
  kamera.near = Math.max(2.3, -kamera.position.z + 0.085);
  kamera.fov = (2 * Math.atan((0.74 + 0.57) / 2) * 180) / Math.PI;
  kamera.updateProjectionMatrix();
  kamera.projectionMatrix.elements[9] = (0.74 - 0.57) / (0.74 + 0.57);
  kamera.projectionMatrixInverse.copy(kamera.projectionMatrix).invert();
}

// ---------------------------------------------------------------- Alien und Abläufe

let alien: Alien;
/** Ein frisches Alien, das eben noch einen Menschen auf E0 gejagt hat. */
function neuesAlien(): void {
  alien?.gruppe.removeFromParent();
  alien?.entsorgen();
  alien = baueAlien({ guete, sitz: SITZ_ARENA });
  szene.add(alien.gruppe);
  alien.stimmung('jagt');
  alien.blick(MENSCHEN.E0);
  alien.hand({ x: 9, y: 0, z: 6 }, 0);
}
function spule(sekunden: number): void {
  const n = Math.round(sekunden * 60);
  for (let i = 0; i < n; i++) alien.aktualisieren(1 / 60);
}
const WEG_DAUER = 6;
/** Alle Stufen vor `bis` in voller Länge, dann diese beginnen. */
function spieleBis(bis: PflichtStufe, spiel: SpielArt): void {
  neuesAlien();
  spule(2);
  for (const stufe of PFLICHTSTUFEN) {
    alien.pflicht({ stufe, spiel, seit: 0 });
    if (stufe === bis) return;
    spule(stufe === 'weg' ? WEG_DAUER : PFLICHT_DAUER[stufe]);
  }
}

interface Feldmass { schild: string; alienAufrufe: number; alienDreiecke: number; aufrufe: number; dreiecke: number }
const messung = { bild: bildname, guete, echt, felder: [] as Feldmass[] };
Object.assign(window, { __alien: { messung } });

function zeichne(wer: Punkt, schild: string): void {
  stelle(wer);
  renderer.render(szene, kamera);
  let alienAufrufe = 0, alienDreiecke = 0;
  alien.gruppe.traverseVisible((o) => {
    if (!(o as Mesh).isMesh) return;
    alienAufrufe++;
    alienDreiecke += (o as Mesh).geometry.index!.count / 3;
  });
  messung.felder.push({ schild, alienAufrufe, alienDreiecke, aufrufe: renderer.info.render.calls, dreiecke: renderer.info.render.triangles });
}

const ZEITEN: Record<PflichtStufe, readonly number[]> = {
  ruf: [0, 0.4, 1.5, 2.4, 3.8], geht: [0.3, 0.7, 1.05, 1.4, 1.8], weg: [0.3, 1.5, 3, 5], kommt: [0.3, 0.8, 1.3, 1.8, 2.45],
};

function tafel(): void {
  const spalten: { schild: string; los: () => void }[] = [];
  if (bildname === 'anlaesse') {
    const stufe = auswahl(PFLICHTSTUFEN, frage.get('stufe'), 'weg');
    const t = stufe === 'ruf' ? 3.4 : 1.6;
    for (const spiel of ANLAESSE) spalten.push({ schild: `${stufe} ${spiel}`, los: () => (spieleBis(stufe, spiel), spule(t)) });
  } else if (bildname === 'abbruch') {
    // Mitten im Gehen kommt die nächste Stufe zu früh; zuletzt bricht die Pflicht ganz ab.
    for (const [nach, t] of [['weg', 0], ['weg', 0.2], ['kommt', 0.2], ['nichts', 0], ['nichts', 0.3]] as const) {
      spalten.push({
        schild: `geht 1 s, ${nach} ${t} s`,
        los() {
          spieleBis('geht', anlass);
          spule(1);
          alien.pflicht(nach === 'nichts' ? null : { stufe: nach, spiel: anlass, seit: 0 });
          spule(t);
          if (t === 0) alien.aktualisieren(0);
        },
      });
    }
  } else {
    const stufe = auswahl(PFLICHTSTUFEN, bildname, 'weg');
    let vorher = 0;
    ZEITEN[stufe].forEach((t, i) => spalten.push({
      schild: `${stufe} ${t} s`,
      los() {
        if (i === 0) spieleBis(stufe, anlass);
        spule(t - vorher);
        vorher = t;
      },
    }));
  }
  const [b, h] = [innerWidth, innerHeight];
  const blatt = document.createElement('canvas');
  const mass = Math.min(1, 640 / b);
  blatt.width = Math.round(b * mass * spalten.length);
  blatt.height = Math.round(h * mass * 2);
  const stift = blatt.getContext('2d')!;
  spalten.forEach(({ schild, los }, i) => {
    los();
    (['E0', 'E2'] as const).forEach((ebene, zeile) => {
      if (feld !== null && Number(feld) !== zeile * spalten.length + i) return;
      zeichne(MENSCHEN[ebene], `${ebene} ${schild}`);
      if (feld !== null) return;
      const [x, y, w, hh] = [i * b * mass, zeile * h * mass, b * mass, h * mass];
      stift.drawImage(renderer.domElement, x + 2, y + 2, w - 4, hh - 4);
      stift.fillStyle = '#fbf7ec';
      stift.font = '600 15px system-ui';
      stift.fillRect(x + 8, y + 8, stift.measureText(`${ebene} ${schild}`).width + 12, 24);
      stift.fillStyle = '#2d2a32';
      stift.fillText(`${ebene} ${schild}`, x + 14, y + 26);
    });
  });
  if (feld !== null) return;
  renderer.domElement.remove();
  blatt.id = 'blatt';
  // Die Tafel ist breiter als jedes Fenster; ganz sehen heißt einpassen.
  blatt.style.width = '100%';
  document.body.prepend(blatt);
}

if (bildname) {
  document.body.classList.add('bild');
  tafel();
  document.body.dataset.fertig = 'ja';
} else {
  addEventListener('resize', () => renderer.setSize(innerWidth, innerHeight));
  const leiste = document.querySelector<HTMLDivElement>('#leiste')!;
  const knopf = (text: string, was: () => void) => {
    const k = document.createElement('button');
    k.textContent = text;
    k.addEventListener('click', was);
    leiste.append(k);
  };
  let ebene: 'E0' | 'E2' = 'E0', spiel: SpielArt = anlass;
  let stufe: PflichtStufe | null = null, seit = 0, reihe = false;
  const beginne = (neu: PflichtStufe | null) => {
    stufe = neu;
    seit = 0;
    alien.pflicht(neu && { stufe: neu, spiel, seit: 0 });
  };
  neuesAlien();
  knopf('E0 / E2', () => void (ebene = ebene === 'E0' ? 'E2' : 'E0'));
  knopf('Ablauf', () => (reihe = true, beginne('ruf')));
  for (const s of PFLICHTSTUFEN) knopf(s, () => (reihe = false, beginne(s)));
  knopf('abbrechen', () => (reihe = false, beginne(null)));
  for (const a of ANLAESSE) knopf(a, () => void (spiel = a));
  const stand = document.querySelector<HTMLDivElement>('#stand')!;
  let vorher = performance.now();
  renderer.setAnimationLoop((jetzt: number) => {
    const dt = (jetzt - vorher) / 1000;
    vorher = jetzt;
    seit += dt;
    if (reihe && stufe && seit >= (stufe === 'weg' ? WEG_DAUER : PFLICHT_DAUER[stufe])) {
      const naechste = PFLICHTSTUFEN[PFLICHTSTUFEN.indexOf(stufe) + 1] ?? null;
      reihe = naechste !== null;
      beginne(naechste);
    }
    alien.aktualisieren(dt);
    stelle(MENSCHEN[ebene], stufe ? stosswert(stufe, seit) : 0);
    renderer.render(szene, kamera);
    stand.textContent = `${ebene} · ${spiel} · ${stufe ?? 'spielt'} ${seit.toFixed(1)} s · ${renderer.info.render.calls} Aufrufe`;
  });
}

import.meta.hot?.accept(() => location.reload());
