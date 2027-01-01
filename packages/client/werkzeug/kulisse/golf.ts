import { ACESFilmicToneMapping, BoxGeometry, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, ExtrudeGeometry, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, Path, PCFSoftShadowMap, PlaneGeometry, MirroredRepeatWrapping, RepeatWrapping, Scene, ShadowMaterial, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer, type BufferGeometry, type Material, type Object3D, type Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BILD, kamera, X } from './kamera';
import { FLUEGEL, ohneFluegel } from './muehle';
import { zeigeNur } from './teile';
const BREIT = BILD.b > 1000;

const W = '/golf/neu', r = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setPixelRatio(devicePixelRatio); r.setSize(innerWidth, innerHeight); r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap;
document.body.append(r.domElement);
const s = new Scene(), tl = new TextureLoader(), gl = new GLTFLoader();
async function bild(p: string, je = 0): Promise<Texture> { const t = await tl.loadAsync(p); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; if (je) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(1 / je, 1 / je); } return t; }
function setze(g: BufferGeometry, m: Material | Material[], x: number, y: number, d: number, schatten = true): Mesh { const n = new Mesh(g, m as Material); n.position.set(x, y, -d); n.castShadow = schatten; n.receiveShadow = true; s.add(n); return n; }
async function modell(p: string, x: number, d: number, hoch: number, dreh = 0, y = 0): Promise<Group> {
  const g = (await gl.loadAsync(p)).scene; g.scale.setScalar(hoch); g.rotation.y = dreh; g.position.set(x, y, -d);
  g.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const t = m.material as MeshStandardMaterial; t.metalness = 0; t.roughness = Math.max(0.7, t.roughness); if (t.map) t.map.anisotropy = 8; }); s.add(g); return g;
}
const M = `${W}/modelle`, K = '/kart/modelle';
const enthaelt = (t: Object3D, o: Object3D): boolean => { for (let p: Object3D | null = o; p; p = p.parent) if (p === t) return true; return false; };
const oval = (rx: number, rz: number): Shape => { const f = new Shape(); f.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0); return f; };
const eckig = (b: number, t: number, e: number): Shape => { const f = new Shape(), x = b / 2, y = t / 2; f.moveTo(-x + e, -y); f.lineTo(x - e, -y); f.quadraticCurveTo(x, -y, x, -y + e); f.lineTo(x, y - e); f.quadraticCurveTo(x, y, x - e, y); f.lineTo(-x + e, y); f.quadraticCurveTo(-x, y, -x, y - e); f.lineTo(-x, -y + e); f.quadraticCurveTo(-x, -y, -x + e, -y); return f; };
const flach = (g: BufferGeometry): BufferGeometry => g.rotateX(-Math.PI / 2);

(async () => {
  const [wiese, rasen, holz, pano] = await Promise.all([bild(`${W}/wiese.webp`, 2.6), bild(`${W}/burgrasen.webp`, 2.4), bild(`${W}/holz.webp`, 1.3), bild(`${W}/panorama-1.webp`)]);
  // Weite Landschaft: 639 Zeilen hoch, hier ein Ausschnitt von rund 1000 Spalten.
  // Oben läuft der Himmel in ein ruhiges Blau aus: Auf hohen Schirmen reicht er weit über das Bild hinaus.
  const himmel = document.createElement('canvas'), pb = pano.image as HTMLImageElement; himmel.width = pb.width; himmel.height = pb.height; const hc = himmel.getContext('2d')!; hc.drawImage(pb, 0, 0); const verlauf = hc.createLinearGradient(0, 0, 0, pb.height * 0.3); verlauf.addColorStop(0, 'rgb(20,128,236)'); verlauf.addColorStop(0.25, 'rgba(20,128,236,.85)'); verlauf.addColorStop(1, 'rgba(20,128,236,0)'); hc.fillStyle = verlauf; hc.fillRect(0, 0, pb.width, pb.height * 0.3);
  pano.image = himmel; pano.needsUpdate = true; pano.wrapS = MirroredRepeatWrapping; pano.repeat.set(BREIT ? 0.99 : 0.33, 1); pano.offset.set(BREIT ? 1.655 : 1.985, 0);
  const weit = new Mesh(new PlaneGeometry(BREIT ? 82.8 : 27.6, 15.8), new MeshBasicMaterial({ map: pano, toneMapped: false })); weit.position.set(0, 3.5, -40); s.add(weit);
  const oben = new Mesh(new PlaneGeometry(90, 14), new MeshBasicMaterial({ color: new Color('rgb(20,128,236)'), toneMapped: false })); oben.position.set(0, 18.35, -40.05); s.add(oben);
  const mWiese = new MeshStandardMaterial({ map: wiese, roughness: 1, color: '#c9ff9c' }), mRasen = new MeshStandardMaterial({ map: rasen, roughness: 1, color: '#d6ffb0' }), mHolz = new MeshStandardMaterial({ map: holz, roughness: 0.75, color: '#ffc28a' }), gold = new MeshStandardMaterial({ color: '#f2b632', roughness: 0.35, metalness: 0.35 }), dunkel = new MeshBasicMaterial({ color: '#15110d' });
  const boden = setze(flach(new PlaneGeometry(90, 34)), mWiese, 0, 0, 16, false);
  const uv = (g: BufferGeometry): void => { const p = g.attributes.position!, u = g.attributes.uv!; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i), p.getZ(i)); }; uv(boden.geometry);
  // Das Grün, auf dem man steht, mit runder Holzbande und goldenen Nieten.
  const RX = 2.08, RZ = 1.42, GD = 7.62, GH = 0.24;
  const rand = oval(RX, RZ); rand.holes.push(oval(RX - 0.17, RZ - 0.17) as unknown as Path);
  setze(flach(new ExtrudeGeometry(rand, { depth: GH + 0.07, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3, curveSegments: 72 })), mHolz, 0, 0, GD);
  const gruen = oval(RX - 0.15, RZ - 0.15), loch = { x: X(293, 7.45), d: 7.45, r: 0.17 }; gruen.holes.push(new Path().absellipse(loch.x, loch.d - GD, loch.r, loch.r, 0, Math.PI * 2, false, 0) as Path);
  // Gemähte Streifen.
  const streifen = document.createElement('canvas'); streifen.width = streifen.height = 1024; const c = streifen.getContext('2d')!; c.drawImage(rasen.image as HTMLImageElement, 0, 0, 1024, 1024); for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? 'rgba(20,60,0,.2)' : 'rgba(214,255,120,.16)'; c.fillRect(i * 102.4, 0, 102.4, 1024); }
  const mStreifen = (je: number, x0 = 0): MeshStandardMaterial => { const t = rasen.clone(); t.image = streifen; t.repeat.set(1 / je, 1 / je); t.offset.set(x0, 0); t.needsUpdate = true; return new MeshStandardMaterial({ map: t, roughness: 1, color: '#d8ffb4' }); };
  setze(flach(new ShapeGeometry(gruen, 72)), mStreifen(4.2, 0.5), 0, GH, GD, false);
  for (let i = 0; i < 18; i++) { const w = (i / 18) * Math.PI * 2; setze(new SphereGeometry(0.045, 14, 10), gold, Math.cos(w) * (RX - 0.085), GH + 0.115, GD - Math.sin(w) * (RZ - 0.085)).scale.y = 0.6; }
  const becher = (x: number, y: number, d: number, rr: number): void => { setze(new CylinderGeometry(rr, rr, 0.11, 48, 1, true), new MeshStandardMaterial({ color: '#8d8578', side: DoubleSide, roughness: 0.6 }), x, y - 0.056, d, false); setze(flach(new CircleGeometry(rr, 48)), dunkel, x, y - 0.11, d, false); const ring = new Shape().absellipse(0, 0, rr + 0.016, rr + 0.016, 0, Math.PI * 2, false, 0) as Shape; ring.holes.push(new Path().absellipse(0, 0, rr - 0.002, rr - 0.002, 0, Math.PI * 2, false, 0) as Path); setze(flach(new ShapeGeometry(ring, 48)), new MeshStandardMaterial({ color: '#fffbee', roughness: 0.5 }), x, y + 0.004, d, false); };
  becher(loch.x, GH, loch.d, loch.r);
  // Fahne am Loch.
  let wehe = (_phase: number): void => {}, stange: Mesh[] = [], tuchnetz!: Mesh;
  const fahne = (x: number, y: number, d: number, h: number, g: number): void => {
    stange = [setze(new CylinderGeometry(0.022 * g, 0.022 * g, h, 14), new MeshStandardMaterial({ color: '#fbf6ea', roughness: 0.4 }), x, y + h / 2, d), setze(new SphereGeometry(0.055 * g, 18, 12), gold, x, y + h, d)];
    const b = 0.56 * g, t = 0.42 * g, tuch = new PlaneGeometry(b, t, 24, 6), p = tuch.attributes.position!, glatt = Float32Array.from(p.array);
    // Die Welle läuft von der Stange zur Spitze; an der Stange hält das Tuch still.
    wehe = (phase) => { for (let i = 0; i < p.count; i++) { const x0 = glatt[i * 3]!, u = (x0 + b / 2) / b, w = Math.sin(u * 5 - phase * Math.PI * 2); p.setXYZ(i, (x0 + b / 2) * (1 - 0.03 * u), glatt[i * 3 + 1]! * (1 - u * 0.86) - t / 2 - 0.03 * g + 0.035 * g * u * Math.sin(u * 4 - phase * Math.PI * 2 + 0.8), w * 0.11 * g * u); } p.needsUpdate = true; tuch.computeVertexNormals(); }; wehe(0);
    tuchnetz = setze(tuch, new MeshStandardMaterial({ color: '#e5262b', side: DoubleSide, roughness: 0.7 }), x, y + h - 0.04 * g, d);
  };
  fahne(loch.x, GH - 0.1, loch.d, 1.72, 0.88);
  // Davor die Bahn mit vier Löchern: Dort liegen später die Kisten.
  const LH = 0.15, BD = 5.32, BB = 4.1, BT = 0.98, bande = eckig(BB + 0.3, BT + 0.3, 0.2); bande.holes.push(eckig(BB, BT, 0.12) as unknown as Path);
  setze(flach(new ExtrudeGeometry(bande, { depth: 0.22, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 12 })), new MeshStandardMaterial({ map: holz, roughness: 0.75, color: new Color(3.1, 2.7, 2.1) }), 0, 0, BD);
  const bahn = eckig(BB + 0.02, BT + 0.02, 0.12), stellen = [72, 154, 235, 317].map((px) => X(px, BD)); for (const x of stellen) bahn.holes.push(new Path().absellipse(x, 0, 0.215, 0.215, 0, Math.PI * 2, false, 0) as Path);
  setze(flach(new ShapeGeometry(bahn, 48)), mStreifen(2.6, 0.2), 0, LH, BD, false); for (const x of stellen) becher(x, LH, BD, 0.215);
  // Der Schläger steht links vom gelben Ball, denn das Loch ist rechts.
  const BALL = { px: 118, d: 6.86 };
  const ball = setze(new SphereGeometry(0.105, 32, 24), new MeshStandardMaterial({ color: '#ffc400', roughness: 0.3, emissive: '#5a3a00' }), X(BALL.px, BALL.d), GH + 0.105, BALL.d);
  const putter = new Group(), stiel = new Mesh(new CylinderGeometry(0.026, 0.022, 1.02, 14), new MeshStandardMaterial({ color: '#d9a25c', roughness: 0.5 })), griff = new Mesh(new CylinderGeometry(0.042, 0.036, 0.3, 14), new MeshStandardMaterial({ color: '#5a2d1c', roughness: 0.8 })), kopf = new Mesh(new BoxGeometry(0.15, 0.13, 0.34), mHolz);
  stiel.position.y = 0.55; griff.position.y = 1.02; kopf.position.set(0, 0.065, 0.06); putter.add(stiel, griff, kopf); putter.position.set(X(92, 6.9), GH, -6.9); putter.rotation.set(0.1, 0.12, -0.2); putter.traverse((o) => { o.castShadow = true; }); s.add(putter);

  const muehle = await modell(`${K}/muehle_hd.glb`, X(292, 12.6), 12.6, 4.3, -0.25), fluegelnetz = ohneFluegel(muehle); if (!(window as unknown as { schalter: { teile?: boolean } }).schalter.teile) s.add(fluegelnetz);
  const baumVorn = await modell(`${M}/baum.glb`, X(392, 10.6), 10.6, 3.1, 1.4), leute = [await modell(`${M}/zuschauer.glb`, X(92, 9.5), 9.5, 0.92, 0.3), await modell(`${M}/zuschauer.glb`, X(303, 9.5), 9.5, 0.92, -0.35)];
  await Promise.all([
    modell(`${M}/turm.glb`, X(52, 12), 12, 4.1, 0.3), modell(`${M}/fachwerkhaus.glb`, X(128, 15.5), 15.5, 3.9, 0.5), modell(`${M}/fachwerkhaus.glb`, X(372, 15), 15, 3.9, -0.6),
    modell(`${M}/baum.glb`, X(8, 10.4), 10.4, 3.5, 0.4), modell(`${M}/baum.glb`, X(210, 18), 18, 3.9, 2),
    modell(`${M}/brunnen.glb`, X(222, 13.5), 13.5, 1.7, 0.2), modell(`${M}/marktstand.glb`, X(105, 11.6), 11.6, 1.6, 0.35),
    ...([[18, 9.3, 1.05, 0], [64, 9.9, 0.85, 1], [250, 10.4, 0.8, 2], [330, 9.9, 0.95, 3], [376, 9.1, 1.05, 4], [-6, 6.6, 0.8, 2], [400, 6.5, 0.8, 5]] as const).map(([px, d, h, w]) => modell(`${M}/busch.glb`, X(px, d), d, h, w)),
    modell(`${M}/laterne.glb`, X(28, 8.3), 8.3, 2.15, 0.3), modell(`${M}/laterne.glb`, X(366, 8.3), 8.3, 2.15, -0.3),
    modell(`${M}/blumenbeet.glb`, X(6, 4.2), 4.2, 0.24, 0.3), modell(`${M}/blumenbeet.glb`, X(386, 4.2), 4.2, 0.24, 1.9),
  ]);
  if (BREIT) {
    const z = (n: number): number => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
    await Promise.all([
      modell(`${M}/fachwerkhaus.glb`, -8.3, 16.5, 4.4, 0.75), modell(`${M}/fachwerkhaus.glb`, 9.1, 17, 4.4, -0.8), modell(`${M}/turm.glb`, 6.4, 19, 5, 0.3), modell(`${M}/marktstand.glb`, 5.1, 12.4, 1.7, -0.5), modell(`${M}/brunnen.glb`, -5.4, 12.2, 1.8, 0.2),
      ...([[-4.6, 10.8, 3.7, 1], [-6.9, 12.6, 4.1, 2], [-10.4, 14.5, 4.6, 0], [4.9, 15.5, 4.2, 3], [7.1, 12.8, 4, 2], [10.9, 15, 4.6, 1], [-5.7, 8.3, 3.2, 3], [6.3, 9, 3.5, 0]] as const).map(([x, d, h, w]) => modell(`${M}/baum.glb`, x, d, h, w)),
      ...Array.from({ length: 22 }, (_, i) => { const q = i % 2 ? 1 : -1, d = 5.6 + z(i) * 5.5; return modell(`${M}/busch.glb`, q * (d * 0.36 + 0.8 + z(i + 40) * d * 0.42), d, 0.7 + z(i + 80) * 0.45, z(i + 9) * 6); }),
      ...([[-3.15, 7.4], [3.15, 7.4], [-4.1, 5.6], [4.1, 5.6]] as const).map(([x, d]) => modell(`${M}/laterne.glb`, x, d, 2.15, x < 0 ? 0.3 : -0.3)),
      ...([[-2.95, 4.6, 0.3], [2.95, 4.6, 1.9], [-3.6, 3.9, 1], [3.6, 3.9, 2.4]] as const).map(([x, d, w]) => modell(`${M}/blumenbeet.glb`, x, d, 0.24, w)),
      ...([[-3.9, 9, 0.5], [3.9, 9.3, -0.5], [-5.1, 9.8, 0.6], [5.2, 10.3, -0.6]] as const).map(([x, d, w]) => modell(`${M}/zuschauer.glb`, x, d, 0.95, w)),
    ]);
  }
  s.add(new HemisphereLight('#dff0ff', '#8fae5a', 1.55));
  const sonne = new DirectionalLight('#fff0cf', 3.1); sonne.position.set(-6.5, 11, 1.5); sonne.target.position.set(0.4, 0, -8); sonne.castShadow = true; sonne.shadow.mapSize.set(4096, 4096); sonne.shadow.radius = 5; sonne.shadow.bias = -0.0006; sonne.shadow.normalBias = 0.02;
  Object.assign(sonne.shadow.camera, BREIT ? { left: -15, right: 15, top: 14, bottom: -14, near: 0.5, far: 50 } : { left: -9, right: 9, top: 10, bottom: -9, near: 0.5, far: 40 }); s.add(sonne, sonne.target);
  const k = kamera(), bewegt: Record<string, Object3D[]> = { ball: [ball], schlaeger: [putter], fahne: [tuchnetz], 'pinguin-l': [leute[0]!], 'pinguin-r': [leute[1]!] };
  // Was vor Flügeln und Pinguinen steht, liegt auf der Seite noch einmal darüber.
  const vorn = [baumVorn, ...s.children.filter((o) => o !== sonne && -o.position.z < 9.4 && !(o as Mesh & { isLight?: boolean }).isLight && !Object.values(bewegt).flat().includes(o))].filter((o) => o !== boden); void stange;
  const male = (c: Parameters<WebGLRenderer['render']>[1]): void => { r.render(s, c); r.render(s, c); };
  const schattengrund = setze(flach(new PlaneGeometry(6, 4)), new ShadowMaterial({ opacity: 0.42 }), 0, GH + 0.002, GD, false); schattengrund.visible = false;
  Object.assign(window, {
    /** Zeichnet die Bühne ohne ihre beweglichen Teile (`leer`) oder genau ein Teil; gibt zurück, was die Seite darüber wissen muss. */
    teil(name: string, bild = 0): unknown {
      schattengrund.visible = false; ball.castShadow = true; wehe(bild / 16);
      if (name === 'leer') { ball.castShadow = false; zeigeNur(s, (o) => !Object.values(bewegt).flat().some((t) => enthaelt(t, o))); male(k); return null; }
      if (name === 'vorn') { zeigeNur(s, (o) => vorn.some((t) => enthaelt(t, o))); male(k); return null; }
      if (name === 'fluegel') {
        // Von vorn, ohne Perspektive: Die Seite dreht das Bild und legt es mit `lage` in die Ebene der Mühle.
        s.add(fluegelnetz); fluegelnetz.updateMatrixWorld(true); zeigeNur(s, (o) => enthaelt(fluegelnetz, o));
        const f = FLUEGEL, nabe = new Vector3(...f.nabe), q = new Vector3(...f.quer).normalize(), h = new Vector3(...f.hoch).normalize(), n = new Vector3().crossVectors(q, h), auf = (v: Vector3): Vector3 => fluegelnetz.localToWorld(v.clone());
        const e = f.weit * 4.3, v = e * (innerHeight / innerWidth), c = new OrthographicCamera(-e, e, v, -v, 0.1, 20); c.position.copy(auf(nabe.clone().addScaledVector(n, 2))); c.up.copy(auf(nabe.clone().add(h)).sub(auf(nabe))); c.lookAt(auf(nabe)); male(c); s.remove(fluegelnetz);
        const px = (v: Vector3): [number, number] => { const a = auf(v).project(k); return [(a.x * 0.5 + 0.5) * BILD.b, (0.5 - a.y * 0.5) * (BILD.oben + BILD.unten)]; }, m = f.weit, [x, y] = px(nabe), qp = px(nabe.clone().addScaledVector(q, m)), qm = px(nabe.clone().addScaledVector(q, -m)), hp = px(nabe.clone().addScaledVector(h, m)), hm = px(nabe.clone().addScaledVector(h, -m));
        return { x, y, seite: 2 * m, a: (qp[0] - qm[0]) / 2, b: (qp[1] - qm[1]) / 2, c: -(hp[0] - hm[0]) / 2, d: -(hp[1] - hm[1]) / 2 };
      }
      if (name === 'ballschatten') { schattengrund.visible = true; s.traverse((o) => { const m = o as Mesh; if (m.isMesh && m !== ball) { m.userData.wirft ??= m.castShadow; m.castShadow = false; } }); zeigeNur(s, (o) => o === schattengrund); male(k); s.traverse((o) => { if (o.userData.wirft !== undefined) { o.castShadow = o.userData.wirft as boolean; delete o.userData.wirft; } }); return null; }
      zeigeNur(s, (o) => bewegt[name]!.some((t) => enthaelt(t, o))); male(k); return null;
    },
  });
  male(k);
  document.body.dataset.fertig = 'ja';
})().catch((e: Error) => console.error(e.message));
