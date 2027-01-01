import { ACESFilmicToneMapping, AmbientLight, DirectionalLight, HemisphereLight, MathUtils, OrthographicCamera, Scene, WebGLRenderer, type Object3D } from 'three';
import './lobbykleider'; import './lobbybewegung';
import { baueMensch } from '../../src/schuhkarton/modelle/mensch';
/** Raster wie in startseite/lobby.ts. */
const RASTER: Record<string, { bilder: number; weite: number; schleife?: boolean }> = { stand: { bilder: 6, weite: 1, schleife: true }, winken: { bilder: 8, weite: 1 }, tanzen: { bilder: 10, weite: 1.2, schleife: true }, jubeln: { bilder: 8, weite: 1.2 }, lachen: { bilder: 8, weite: 1 }, verbeugen: { bilder: 8, weite: 1 }, daumen: { bilder: 6, weite: 1 }, schneeball: { bilder: 8, weite: 1.2 } };
const FIGUR: Record<string, number> = { basis: 20, lebkuchen: 21, astronaut: 8, rennfahrer: 9, kuh: 11, weihnacht: 22 };
const o = (window as unknown as { schalter: { figuren: string[]; posen: string[]; kante: number; hoch?: number } }).schalter, K = o.kante, G = 2;
/** So hoch ist die Zelle in Hausmetern, und dort steht der Fuß (wie FUSS_BRO). */
const HOCH = o.hoch ?? 1.3, FUSS = 0.951;
const r = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1.18; r.setPixelRatio(1);
const s = new Scene(); s.add(new HemisphereLight('#fff4e0', '#b58d86', 1.7), new AmbientLight('#fff', 0.2)); const l = new DirectionalLight('#ffe7bd', 2.1); l.position.set(-3, 5, 5.5); s.add(l);
document.body.innerHTML = '';
for (const figur of o.figuren) {
  const m = baueMensch({ farbe: FIGUR[figur] as 9, guete: 'hoch' }); s.add(m.gruppe as Object3D);
  for (const pose of o.posen) {
    const { bilder, weite, schleife } = RASTER[pose]!, B = Math.round(K * weite), blatt = document.createElement('canvas'); blatt.width = B * bilder; blatt.height = K; const c = blatt.getContext('2d')!; c.imageSmoothingQuality = 'high';
    r.setSize(B * G, K * G, false);
    const kam = new OrthographicCamera(-HOCH * weite / 2, HOCH * weite / 2, HOCH * FUSS, -HOCH * (1 - FUSS), 0.1, 50), grad = MathUtils.degToRad(4); kam.position.set(0, Math.sin(grad) * 10, Math.cos(grad) * 10); kam.lookAt(0, 0, 0); kam.updateMatrixWorld();
    m.zustand('stehen'); for (let i = 0; i < 60; i++) m.aktualisieren(1 / 60);
    for (let i = 0; i < bilder; i++) {
      const u = schleife ? i / bilder : i / (bilder - 1), vor = schleife ? 12 : 6;
      for (let k = vor; k >= 0; k--) { m.zustand(`lobby_${pose}` as 'stehen', Math.max(0, u - (k / vor) * (1 / bilder))); m.aktualisieren(1 / 60); }
      r.render(s, kam); c.drawImage(r.domElement, B * i, 0, B, K);
    }
    blatt.dataset.name = `${figur}-${pose}`; blatt.style.cssText = 'display:block;width:100%'; document.body.append(blatt);
  }
  s.remove(m.gruppe as Object3D); m.entsorgen();
}
document.body.dataset.fertig = 'ja';
