/**
 * Probeseite zum Film durch das Wurmloch: alle Figuren in der Rettungskapsel, je Zeile ein Augenblick, je Spalte eine Figur. So sieht man, ob jede Faust den Knopf trifft und jedes Gesicht im Bullauge ist.
 *
 *   ?zeiten=3.55,4.1   Sekunden im Film    ?skin=0,5   welche Figuren, sonst alle    ?spalten=7
 *   ?seite=1           von der Seite statt aus der Kamera des Films
 *   ?ruhig=1           ohne Kapsel
 */
import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';

import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueMensch } from '../../modelle/mensch';
import { HUEFTE } from '../modelle/flucht/drehbuch';
import { KNOPF, WURMFILM, WURMSTUDIO, WURMWEG } from '../modelle/flucht/wurm';
import { baueWurmkulisse } from '../modelle/flucht/wurmbau';
import { filmlage, FLUCHTFILM } from '../sabotagefilm';

const BILD = 1 / 60, frage = new URLSearchParams(location.search), zahlen = (n: string): number[] | undefined => frage.get(n)?.split(',').map(Number);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight); renderer.setScissorTest(true);
document.body.prepend(renderer.domElement);
const szene = new Scene();
szene.background = new Color('#cfe3e6');
szene.add(new HemisphereLight('#ffffff', '#b9a68c', 2.2));
const sonne = new DirectionalLight('#fff3dc', 2); sonne.position.set(-10, 52, 15); szene.add(sonne);
const kulisse = baueWurmkulisse({ guete: 'hoch' }); szene.add(kulisse.gruppe);

const skins = (zahlen('skin') ?? [...SKINS]) as SkinId[], zeiten = zahlen('zeiten') ?? [3.55, 4.1], spalten = Number(frage.get('spalten') ?? 7), reihen = Math.ceil(skins.length / spalten) * zeiten.length, b = innerWidth / spalten, h = innerHeight / reihen;
const kamera = new PerspectiveCamera(50, b / h, 0.05, 300), ort = new Vector3();
/** Wie weit die Faust vom Knopf weg ist, je Figur: Zum Nachmessen aus der Probe heraus. */
const abstand: Record<number, number> = {};
skins.forEach((skin, i) => {
  const m = baueMensch({ farbe: skin, guete: 'hoch' }), g = m.gruppe;
  szene.add(g);
  let n = Math.round(2.5 / BILD);
  zeiten.forEach((bis, j) => {
    for (; n <= Math.round(bis / BILD); n++) {
      const f = WURMFILM.bild(n * BILD).figur!;
      g.rotation.set(f.neigt ?? 0, f.gier, f.rollt ?? 0, 'YXZ');
      g.position.set(0, HUEFTE, 0).applyQuaternion(g.quaternion).negate().add(ort.set(f.x, f.y + HUEFTE, f.z));
      m.zustand(f.haltung, f.tempo); m.aktualisieren(BILD);
    }
    g.updateMatrixWorld(true);
    const wurm = WURMFILM.bild(bis).wurm!;
    kulisse.stelle(wurm, bis);
    kulisse.gruppe.visible = !frage.has('ruhig');
    const l = filmlage(FLUCHTFILM + WURMWEG, bis, b / h);
    if (frage.has('seite')) { kamera.position.set(WURMSTUDIO.x + 2.6, WURMSTUDIO.y + 0.3, WURMSTUDIO.z + 0.9); kamera.fov = 32; kamera.lookAt(WURMSTUDIO.x, WURMSTUDIO.y - 0.05, WURMSTUDIO.z); } else { kamera.position.set(l.ort.x, l.ort.y, l.ort.z); kamera.rotation.set(-l.neigung, l.gier + Math.PI, 0, 'YXZ'); kamera.fov = l.oeffnung; }
    kamera.updateProjectionMatrix();
    const zeile = Math.floor(i / spalten) * zeiten.length + j, x = (i % spalten) * b, y = innerHeight - (zeile + 1) * h;
    renderer.setViewport(x, y, b, h); renderer.setScissor(x, y, b, h); renderer.render(szene, kamera);
    const k = new Vector3(KNOPF.x + WURMSTUDIO.x, KNOPF.y + 0.1 + WURMSTUDIO.y, KNOPF.z + WURMSTUDIO.z); let nah = Infinity;
    g.traverse((o) => { if (/hand|finger/i.test(o.name)) nah = Math.min(nah, o.getWorldPosition(ort).distanceTo(k)); });
    abstand[skin] = nah;
  });
  szene.remove(g); m.entsorgen?.();
});

Object.assign(window, { abstand }); document.title = 'fertig';
