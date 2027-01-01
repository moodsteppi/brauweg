/**
 * Probeseite der Figur im Aquarium, mit Luftblase, in gedachtem Wasser. Jede Zeile ist ein Ablauf, jede Spalte ein Augenblick.
 *
 *   ?bild=<ablauf,…>   welche Abläufe (Schlüssel von ABLAEUFE), sonst alle
 *   ?skin=0,5          welche Figuren; jede bekommt ihre eigenen Zeilen
 *   ?zeiten=0.5,1,1.5  wann im Ablauf
 *   ?dreht=0.9         von wo: 0 ist genau von der Seite, π/2 von hinten
 *   ?skins=1           ein Ablauf, alle Figuren: je Feld eine
 *
 * Gerechnet wird in festen Schritten, also zeigt derselbe Aufruf immer dasselbe Bild.
 */
import { BoxGeometry, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshToonMaterial, PerspectiveCamera, PlaneGeometry, Scene, TorusGeometry, Vector3, WebGLRenderer } from 'three';

import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueMensch } from '../../modelle/mensch';
import { FLOSSENGRIFF } from '../../modelle/mensch/wasserhaltungen';
import type { Zustandsname } from '../../modelle/mensch/zustaende';
import { Luftblasen } from '../modelle/luftblase';

const BILD = 1 / 60, frage = new URLSearchParams(location.search), zahlen = (n: string): number[] | undefined => frage.get(n)?.split(',').map(Number);

/** Wie sich der Ort bewegt (m/s: voran, hinauf, und die Drehung in rad/s) und was die Figur dabei tut. */
interface Ablauf { zustand: Zustandsname; fahrt?: (t: number) => readonly [vor: number, auf: number, dreht: number]; tempo?: (t: number) => number; draussen?: (t: number) => boolean; griff?: true }
const ABLAEUFE: Record<string, Ablauf> = {
  still: { zustand: 'taucht' },
  waagerecht: { zustand: 'taucht', fahrt: () => [2.4, 0, 0] },
  hinauf: { zustand: 'taucht', fahrt: () => [0, 2, 0] },
  schraeg: { zustand: 'taucht', fahrt: () => [1.9, 1.5, 0] },
  sinkt: { zustand: 'taucht', fahrt: () => [0, -0.9, 0] },
  sinkt_schraeg: { zustand: 'taucht', fahrt: () => [2, -0.9, 0] },
  kurve: { zustand: 'taucht', fahrt: () => [2.4, 0, 2] },
  faengt_an: { zustand: 'taucht', fahrt: (t) => (t < 0.5 ? [0, 0, 0] : t < 1.6 ? [2.4, 0, 0] : [0, 2, 0]) },
  grund: { zustand: 'laeuft_am_grund', fahrt: () => [0.9, 0, 0] },
  fisch: { zustand: 'haengt_am_fisch', fahrt: () => [4.5, 0, 0], griff: true },
  fischkurve: { zustand: 'haengt_am_fisch', fahrt: () => [4.5, 0.6, 1.9], griff: true },
  qualle: { zustand: 'elektrisiert' },
  welle: { zustand: 'wirbelt', fahrt: (t) => [-3.4 * Math.exp(-3 * t), 0, 0] },
  hand: { zustand: 'zappelt_nass', tempo: (t) => (t / 1.1) % 1 },
  kiste: { zustand: 'knackt_nass' },
  hinein: { zustand: 'taucht', fahrt: () => [1.2, 0, 0], draussen: (t) => t < 0.6 },
  hinaus: { zustand: 'schuettelt', draussen: (t) => t > 0.3 },
};

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setScissorTest(true);
document.body.prepend(renderer.domElement);
const szene = new Scene();
szene.background = new Color('#2f8fa6');
szene.fog = new Fog('#2f8fa6', 5, 16);
szene.add(new HemisphereLight('#dff6ff', '#4d8a86', 2.3));
const sonne = new DirectionalLight('#eafcff', 1.9);
sonne.position.set(2, 7, 3);
szene.add(sonne);
const boden = new Mesh(new PlaneGeometry(60, 60), new MeshToonMaterial({ color: '#c9b98a' }));
boden.rotation.x = -Math.PI / 2;
szene.add(boden);
const kiste = new Mesh(new BoxGeometry(0.9, 0.7, 0.5).translate(0, 0.35, 0.25), new MeshToonMaterial({ color: '#6d3b52' }));
szene.add(kiste);
const griff = new Mesh(new TorusGeometry(0.05, 0.014, 6, 14), new MeshToonMaterial({ color: '#ff8f6b' }));
szene.add(griff);

function zeile(name: string, skin: SkinId, zeiten: readonly number[], feld: (i: number) => readonly [x: number, y: number, b: number, h: number]): void {
  const a = ABLAEUFE[name]!, m = baueMensch({ farbe: skin, guete: 'hoch' }), blasen = new Luftblasen(), g = m.gruppe, kamera = new PerspectiveCamera(26, 1, 0.1, 60), blick = Number(frage.get('dreht') ?? 0.5), ziel = new Vector3();
  szene.add(g, blasen.gruppe);
  g.position.y = a.zustand === 'laeuft_am_grund' ? 0 : 1.2;
  const anlauf = a.draussen ? 0 : 1.5;
  let n = Math.round(-anlauf / BILD);
  zeiten.forEach((bis, i) => {
    for (; n <= Math.round(bis / BILD); n++) {
      const t = n * BILD, [vor, auf, dreht] = a.fahrt?.(Math.max(0, t)) ?? [0, 0, 0];
      g.rotation.y += dreht * BILD;
      g.position.addScaledVector(ziel.set(Math.sin(g.rotation.y), 0, Math.cos(g.rotation.y)), vor * BILD).y += auf * BILD;
      // Kurze Abläufe fangen erst bei null an; davor schwebt sie.
      const wartet = t < 0 && ['elektrisiert', 'wirbelt', 'schuettelt'].includes(a.zustand);
      m.zustand(wartet ? 'taucht' : a.zustand, a.tempo?.(Math.max(0, t)) ?? Math.hypot(vor));
      m.aktualisieren(BILD);
      blasen.beginne(BILD);
      blasen.setze({ id: 1, skin, figur: g.matrixWorld, kopf: m.kopf.ort, drin: !(a.draussen?.(t) ?? false) });
      blasen.fertig();
    }
    griff.visible = a.griff === true;
    kiste.visible = a.zustand === 'knackt_nass';
    kiste.position.set(0, 0, 0.45).applyMatrix4(g.matrixWorld);
    kiste.rotation.y = g.rotation.y;
    g.updateMatrixWorld();
    griff.position.set(FLOSSENGRIFF.x, FLOSSENGRIFF.y, FLOSSENGRIFF.z).applyMatrix4(g.matrixWorld);
    const [x, y, b, h] = feld(i), w = g.rotation.y + Math.PI / 2 + blick;
    renderer.setViewport(x, innerHeight - y - h, b, h);
    renderer.setScissor(x, innerHeight - y - h, b - 1, h - 1);
    kamera.aspect = b / h;
    ziel.copy(g.position).y += 0.55;
    const weit = 4.1 / Math.min(1, kamera.aspect);
    kamera.position.set(ziel.x + Math.sin(w) * weit, ziel.y + 0.8, ziel.z + Math.cos(w) * weit);
    kamera.lookAt(ziel);
    kamera.updateProjectionMatrix();
    renderer.render(szene, kamera);
    const s = document.createElement('div');
    s.className = 'schild';
    s.textContent = `${name} ${skin} · ${bis}`;
    Object.assign(s.style, { left: `${x + 4}px`, top: `${y + h - 20}px` });
    document.body.append(s);
  });
  g.removeFromParent(); blasen.entsorgen(); m.entsorgen();
}

const namen = frage.get('bild')?.split(',') ?? Object.keys(ABLAEUFE), skins = (zahlen('skin') ?? [0]) as SkinId[];
if (frage.get('skins') === '1') {
  const alle = SKINS, sp = Number(frage.get('spalten') ?? 5), zl = Math.ceil(alle.length / sp), b = innerWidth / sp, h = innerHeight / zl;
  alle.forEach((skin, j) => zeile(namen[0]!, skin, [zahlen('zeiten')?.[0] ?? 1], () => [(j % sp) * b, Math.floor(j / sp) * h, b, h]));
} else {
  const zeiten = zahlen('zeiten') ?? [0.25, 0.5, 0.75, 1], zeilen = namen.flatMap((n) => skins.map((s) => [n, s] as const)), b = innerWidth / zeiten.length, h = innerHeight / zeilen.length;
  zeilen.forEach(([n, s], j) => zeile(n, s, zeiten, (i) => [i * b, j * h, b, h]));
}
document.title = 'fertig';
