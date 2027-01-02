import { ACESFilmicToneMapping, AmbientLight, BoxGeometry, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, PCFSoftShadowMap, PointLight, Scene, SpotLight, Vector3, WebGLRenderer, type Bone, type Object3D } from 'three';
import { amBoden, Bastler, FARBE, FLECK, lage, type Anstrich, type P2 } from '../../src/schuhkarton/modelle/stil-haus';
// Entsteht aus alien-tanz.patch (docs/ASSETS-START-KULISSEN.md) und gehört nicht ins Spiel.
import { baueTanzalien } from '../../src/schuhkarton/modelle/alien-tanz';
import { BILD, kamera, X } from './kamera';
import { zeigeNur } from './teile';
const BREIT = BILD.b > 1000;

const o = { ad: 12.9, ag: 0.64, ay: 2.95, ax: 0.5, blick: [-1.2, 5, 9], beuge: 0, mg: 1.98, ...(window as unknown as { schalter: object }).schalter };
const r = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setPixelRatio(devicePixelRatio); r.setSize(innerWidth, innerHeight); r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1.18; r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap;
document.body.append(r.domElement);
const s = new Scene(), k = new Bastler();
const kasten = (b: number, h: number): P2[] => [[-b / 2, 0], [b / 2, 0], [b / 2, h], [-b / 2, h]], kreis = (x: number, y: number, rx: number, ry = rx, n = 14): P2[] => Array.from({ length: n }, (_, i): P2 => { const w = (i / n) * Math.PI * 2, a = 1 + 0.03 * Math.sin(i * 2.7); return [x + Math.cos(w) * rx * a, y + Math.sin(w) * ry * a]; });
const AUSSEN: Anstrich = { farbe: '#c2604f', muster: 'pappe', linie: 0.84 }, INNEN: Anstrich = { farbe: '#dcb684', muster: 'pappe' }, KANTE: Anstrich = { muster: 'welle' };
// Der Karton: innen nackte Pappe, hinten ein Rand, über den jemand schaut.
const B = 1.95, VORN = 4.4, HINTEN = 10, HOCH = 2, D = 0.22, LANG = HINTEN - VORN;
k.bei(amBoden(0, 0, -HINTEN), () => k.blatt([[-B, 0], [B, 0], [B, -LANG], [-B, -LANG]], { ...INNEN, farbe: '#e2bd8a', linie: 0.67, quer: true }));
k.bei(lage(0, 0, -HINTEN), () => { k.platte(kasten(2 * B + 0.5, HOCH), D, { ...INNEN, linie: 0.76 }, AUSSEN, KANTE); k.bei(amBoden(0, HOCH + 0.004, 0), () => k.blatt([[-B - 0.25, 0], [B + 0.25, 0], [B + 0.25, D], [-B - 0.25, D]], { ...KANTE, linie: 0.67 })); });
for (const q of [-1, 1]) k.bei(lage(q * B, 0, -(VORN + HINTEN) / 2, -q * (Math.PI / 2)), () => { k.platte(kasten(LANG, HOCH), D, { ...INNEN, farbe: '#d3a873', linie: 0.76 }, AUSSEN, KANTE); k.bei(amBoden(0, HOCH + 0.004, 0), () => k.blatt([[-LANG / 2, 0], [LANG / 2, 0], [LANG / 2, D], [-LANG / 2, D]], { ...KANTE, linie: 0.67 })); });
// Luftlöcher, durch die das Licht hereinfällt.
k.bei(lage(0, 0, -HINTEN + 0.012), () => { for (let x = -1.68; x < 1.8; x += 0.48) k.blatt(kreis(x, HOCH - 0.24, 0.072), { farbe: '#fff3cf', licht: [0.8, 0.4], linie: 0.84 }); });
// Mit Wachsmalstift an der Wand: das durchgestrichene Alien, Striche für jeden Tag, ein Fenster, das nie aufgeht.
k.bei(lage(-1.42, 1.13, -HINTEN + 0.014, 0, 0, 0.05), () => { const f = FARBE.pflaume; k.bogen(0, 0, 0.25, f, 2.94); for (const q of [-1, 1]) { k.bogen(q * 0.095, 0.04, 0.045, f, 2.52); k.zug([[q * 0.08, 0.24], [q * 0.15, 0.4]], f, 2.52); } k.zug([[-0.1, -0.1], [0, -0.13], [0.1, -0.1]], f, 2.52); k.zug([[-0.34, -0.3], [0.34, 0.34]], '#d8442f', 4.2, 0.01); k.zug([[-0.34, 0.34], [0.34, -0.3]], '#d8442f', 4.2, 0.01); });
k.bei(lage(-B + 0.014, 0.98, -8.6, Math.PI / 2), () => { for (let g = 0; g < 4; g++) { for (let i = 0; i < 4; i++) k.zug([[g * 0.42 - 0.7 + i * 0.075, -0.16], [g * 0.42 - 0.69 + i * 0.075, 0.16]], '#7a4a34', 1.1); if (g < 3) k.zug([[g * 0.42 - 0.76, -0.09], [g * 0.42 - 0.4, 0.1]], '#7a4a34', 1.1); } });
k.bei(lage(B - 0.014, 1.0, -8.4, -Math.PI / 2), () => { k.blatt(kasten(0.9, 0.72).map(([x, y]): P2 => [x, y - 0.36]), { farbe: '#bfe0ea', muster: 'stift', linie: 1.26 }); k.zug([[0, -0.36], [0, 0.36]], '#5f7f92', 2.94, 0.01); k.zug([[-0.45, 0], [0.45, 0]], '#5f7f92', 2.94, 0.01); k.bogen(0.24, 0.18, 0.09, FARBE.senf, 2.94); });
// Die Leiter aus Streichhölzern lehnt hinten rechts.
k.stueck(() => k.bei(lage(1.13, 0, -HINTEN + 0.52, 0, -0.2), () => { for (const q of [-1, 1]) { k.bei(lage(q * 0.2, 0, 0), () => k.quader(0.075, 2.02, 0.07, { farbe: '#efd6a0', linie: 0.76 })); k.bei(lage(q * 0.2, 2.04, 0), () => k.kugel(0.075, 9, { farbe: '#d8442f', linie: 0.76 }, 0.1)); } for (let i = 0; i < 6; i++) k.bei(lage(0, 0.24 + i * 0.3, 0.045, 0, 0, (i % 2 ? 1 : -1) * 0.04), () => k.quader(0.54, 0.06, 0.05, { farbe: '#f4dfb0', linie: 0.67 })); }));
// Streichholzschachtel als Bett, Garnrolle als Hocker, ein Knopf.
k.stueck(() => k.bei(lage(-1.28, 0, -9.05, 0.24), () => { k.quader(1.02, 0.34, 0.6, { farbe: FARBE.blaugrau, muster: 'stift', linie: 0.84 }); k.bei(lage(0, 0.05, 0.305), () => { k.blatt(kasten(0.72, 0.24), { farbe: FARBE.senf, muster: 'stift', linie: 0.67 }); k.bogen(0, 0.12, 0.07, '#d8442f', 2.94); }); k.bei(lage(0.06, 0.34, 0.02), () => k.quader(0.8, 0.1, 0.5, { farbe: FARBE.creme, muster: 'stoff', linie: 0.76 })); k.bei(lage(-0.32, 0.44, 0.02), () => k.quader(0.2, 0.09, 0.36, { farbe: FARBE.terrakotta, muster: 'karo', linie: 0.76 })); }));
k.stueck(() => k.bei(lage(1.42, 0, -8.75), () => { k.drehkoerper([[0.25, 0], [0.25, 0.07], [0.15, 0.1]], 18, { farbe: '#efd6a0', linie: 0.76 }); k.drehkoerper([[0.2, 0.09], [0.22, 0.13], [0.2, 0.17], [0.22, 0.21], [0.2, 0.25], [0.22, 0.29], [0.2, 0.33]], 18, { farbe: '#34a58f', linie: 0.59 }); k.drehkoerper([[0.15, 0.32], [0.25, 0.35], [0.25, 0.42], [0.001, 0.42]], 18, { farbe: '#efd6a0', linie: 0.76 }); }));
// Kreidekreis auf dem Boden: Hier steht man.
k.bei(amBoden(0, 0.012, -7.5), () => { k.bogen(0, 0, 1.02, '#fff6df', 4.62, 0.1, Math.PI * 2 - 0.12, 46); k.bogen(0.02, 0.01, 0.9, '#f3b53f', 2.52, 0.5, Math.PI * 2 + 0.3, 46); });
for (const px of [46, 344]) k.bei(amBoden(X(px, 7.4), 0.012, -7.4), () => { for (let i = 0; i < 12; i++) k.bogen(0, 0, 0.44, '#fff6df', 3.78, (i / 12) * Math.PI * 2, (i / 12) * Math.PI * 2 + 0.3, 4); });
// Vorn ist die Pappe heruntergeschnitten, außen farbig bedruckt, mit vier ausgeschnittenen Fächern.
const FB = BREIT ? B + D : 3, FH = 0.85, FD = 0.3, zeile = (y: number): number => 2.58 - ((y - HORIZONT) * VORN) / 700, HORIZONT = 150, mitten = [72, 154, 235, 317].map((px) => X(px, VORN));
k.bei(lage(0, 0, -VORN, 0), () => {
  const faecher = mitten.map((x, i): P2[] => { const b = 0.2, u = zeile(494.5), t = zeile(440), e = 0.035; return [[x - b + e, u], [x + b - e, u + 0.004 * (i % 2)], [x + b, u + e], [x + b + 0.004, t - e], [x + b - e, t], [x - b + e, t + 0.004], [x - b, t - e], [x - b - 0.004, u + e]]; });
  const streif: P2[] = [[-FB, zeile(500)], [FB, zeile(500)], [FB, zeile(434.5)], [-FB, zeile(434.5)]];
  k.platte([[-FB, 0], [FB, 0], [FB, FH], [-FB, FH]], FD, { ...AUSSEN, gross: 1 }, INNEN, KANTE, faecher);
  k.bei(lage(0, 0, 0.006), () => k.blatt(streif, { farbe: FARBE.creme, muster: 'stift', linie: 0.84 }, faecher));
  k.bei(lage(0, 0, 0.01), () => { for (const f of faecher) k.zug([...f, f[0]!], FARBE.tinte, 1.1, 0.004); });
  k.bei(amBoden(0, FH + 0.004, 0), () => k.blatt([[-FB, 0], [FB, 0], [FB, FD], [-FB, FD]], { ...KANTE, linie: 0.92 }));
});
// Draußen: Dielen des Alien vorn, hinten sein Wohnzimmer am Abend.
if (!BREIT) k.bei(amBoden(0, -0.004, -VORN), () => k.blatt([[-4, 0.3], [4, 0.3], [4, -4.2], [-4, -4.2]], { muster: 'dielen', farbe: '#b9794a' }));
else k.bei(amBoden(0, -0.09, -VORN), () => k.blatt([[-26, 21.6], [26, 21.6], [26, -4.2], [-26, -4.2]], { muster: 'dielen', farbe: '#b9794a' }));
k.bei(lage(0, 0, -26), () => { k.blatt(kasten(BREIT ? 60 : 30, 18).map(([x, y]): P2 => [x, y - 4]), { farbe: '#b9a6e6', muster: 'wohnen', licht: [0.12, 0.1] }); });
k.bei(lage(X(38, 25.5), 1.2, -25.5), () => { k.platte(kasten(2.7, 2.1).map(([x, y]): P2 => [x, y - 1]), 0.2, { farbe: FARBE.senf, linie: 1.01 }, INNEN, INNEN); k.bei(lage(0, 0.05, 0.03), () => { k.blatt(kasten(2.1, 1.5).map(([x, y]): P2 => [x, y - 0.75]), { farbe: '#f3e6c8', linie: 0.76 }); k.bogen(0, 0, 0.42, FARBE.pflaume, 2.94); for (const q of [-1, 1]) { k.bogen(q * 0.16, 0.06, 0.07, FARBE.pflaume, 2.52); k.zug([[q * 0.14, 0.4], [q * 0.26, 0.62]], FARBE.pflaume, 2.52); } }); });
if (BREIT) {
  // Fußleiste, Teppich, Sofa, Stehlampe, Topfpflanze, Turnschuh-Karton mit Deckel: das Wohnzimmer rings um den Karton.
  k.bei(lage(0, 0, -25.9), () => k.platte(kasten(60, 1.1), 0.15, { farbe: '#fbf3df', linie: 1.2 }, INNEN, INNEN));
  k.bei(amBoden(0, -0.06, -14), () => { k.blatt(Array.from({ length: 64 }, (_, i): P2 => [Math.cos((i / 64) * Math.PI * 2) * 11.5, Math.sin((i / 64) * Math.PI * 2) * 7.4]), { farbe: '#a3475f', muster: 'stoff', linie: 1.4 }); });
  k.bei(amBoden(0, -0.04, -14), () => { for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2, b = ((i + 1.06) / 64) * Math.PI * 2; k.zug([[Math.cos(a) * 10.4, Math.sin(a) * 6.5], [Math.cos(b) * 10.4, Math.sin(b) * 6.5]], '#f2c567', 7, 0.004); } });
  k.stueck(() => k.bei(lage(-9.6, 0, -19.5, 0.42), () => { const sofa: Anstrich = { farbe: '#4f8f93', muster: 'stoff', linie: 1.5 }; k.quader(8.2, 1.9, 3.6, sofa); k.bei(lage(0, 1.9, -1.3), () => k.quader(8.2, 2.9, 1, sofa)); for (const q of [-1, 1]) { k.bei(lage(q * 4.3, 0, 0), () => k.quader(1.1, 3.2, 3.9, sofa)); k.bei(lage(q * 1.85, 1.9, 0.35), () => k.quader(3.6, 0.75, 2.7, { farbe: '#62a5a6', muster: 'stoff', linie: 1.4 })); } k.bei(lage(-2.6, 2.6, -0.3, 0.3, -0.25), () => k.quader(1.7, 1.6, 0.5, { farbe: FARBE.senf, muster: 'karo', linie: 1.3 })); }));
  k.stueck(() => k.bei(lage(8.9, 0, -20.5), () => { k.drehkoerper([[1.1, 0], [1.1, 0.16], [0.2, 0.3], [0.13, 0.4], [0.13, 6.2], [0.001, 6.2]], 20, { farbe: '#5a3d2c', linie: 1.3 }); k.bei(lage(0, 5.5, 0), () => k.drehkoerper([[1.75, 0], [1.0, 2.2], [0.001, 2.2]], 24, { farbe: '#f6d98a', muster: 'stoff', linie: 1.4, licht: [0.6, 0.35] })); }));
  k.stueck(() => k.bei(lage(13.2, 0, -19), () => { k.drehkoerper([[0.9, 0], [1.25, 1.7], [1.35, 1.7], [1.35, 2], [1.1, 2], [1.0, 1.75], [0.001, 1.75]], 20, { farbe: '#c2604f', linie: 1.4 }); for (let i = 0; i < 9; i++) { const w = (i / 9) * Math.PI * 2, e = 1.5 + (i % 3) * 0.55, h = 4.1 + ((i * 7) % 5) * 0.62; k.schlauch([[0, 1.7, 0], [Math.cos(w) * e * 0.35, h * 0.72, Math.sin(w) * e * 0.35], [Math.cos(w) * e, h, Math.sin(w) * e], [Math.cos(w) * e * 1.5, h - 0.7, Math.sin(w) * e * 1.5]], (t) => 0.06 + 0.34 * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 1.4, 8, { farbe: i % 2 ? '#6fa35a' : '#4f8a52', linie: 1.2 }); } }));
  // Der Deckel lehnt links am Karton, rechts liegt ein Turnschuh.
  k.bei(lage(-3.55, 0, -7.2, 0.5, -0.2), () => { k.platte(kasten(2.3, 3.1), 0.16, AUSSEN, INNEN, KANTE); k.bei(lage(0, 1.55, 0.01), () => { k.blatt(kasten(1.5, 1.0).map(([x, y]): P2 => [x, y - 0.5]), { farbe: FARBE.creme, muster: 'stift', linie: 1.1 }); k.zug([[-0.58, -0.26], [0.58, -0.26], [0.62, -0.12], [0.55, 0.0], [0.3, 0.07], [0.08, 0.2], [-0.06, 0.34], [-0.28, 0.3], [-0.34, 0.2], [-0.58, 0.28], [-0.6, -0.12], [-0.58, -0.26]], FARBE.tinte, 1.7, 0.004); k.zug([[-0.6, -0.13], [0.6, -0.13]], FARBE.tinte, 1.7, 0.004); for (const x of [0.02, 0.13, 0.24]) k.zug([[x - 0.1, 0.1 - x * 0.3], [x + 0.02, 0.24 - x * 0.55]], FARBE.tinte, 1.4, 0.004); }); });
}
const { netze } = k.fertig(s, 'hoch'); for (const n of netze) { n.frustumCulled = false; n.receiveShadow = true; n.castShadow = true; }

// Das Alien beugt sich über den Rand.
const a = baueTanzalien('hoch'); a.gruppe.scale.setScalar(o.ag); a.gruppe.position.set(o.ax, o.ay - 9.35 * o.ag, -o.ad); s.add(a.gruppe as Object3D);
for (let i = 0; i < 200; i++) a.steh({ beuge: o.beuge, blick: [o.blick[0]!, 9.35 - o.blick[1]!, o.blick[2]!] }, 1 / 30);
// Seine Finger auf der Pappe.
const finger: Object3D[] = [];
for (const q of [-1, 1]) for (let i = 0; i < 3; i++) { const f = new Bastler(), vorher = new Set(s.children), x = X(q < 0 ? 96 : 300, HINTEN) + i * 0.2, y = HOCH + 0.02; f.schlauch([[x + q * 0.05, y - 0.1, -HINTEN - 0.5], [x + q * 0.03, y + 0.09, -HINTEN - 0.26], [x, y + 0.1, -HINTEN + 0.03], [x - q * 0.01, y - 0.1, -HINTEN + 0.13], [x - q * 0.02, y - 0.34 + (i === 1 ? -0.05 : 0), -HINTEN + 0.1]], (t) => 0.082 + 0.026 * t, 12, { farbe: '#8a2c55', linie: 0.92 }); for (const n of f.fertig(s, 'hoch').netze) n.castShadow = true; finger.push(...s.children.filter((n) => !vorher.has(n)).map((n) => Object.assign(n, { name: `finger-${q < 0 ? 0 : 3}${i}` }))); }

for (const x of mitten) { const n = new Mesh(new BoxGeometry(0.5, 0.5, 0.02), new MeshBasicMaterial({ color: '#2b1a2c' })); n.position.set(x, 0.6, -VORN - FD + 0.02); s.add(n); }

s.add(new HemisphereLight('#fff4e0', '#b58d86', 1.55), new AmbientLight('#fff', 0.15));
const l = new DirectionalLight('#ffe7bd', 2.1); l.position.set(-3.4, 9, 0.5); l.target.position.set(0, 0, -8); l.castShadow = true; l.shadow.mapSize.set(4096, 4096); l.shadow.radius = 4; l.shadow.bias = -0.001; l.shadow.normalBias = 0.03; Object.assign(l.shadow.camera, BREIT ? { left: -17, right: 17, top: 17, bottom: -17, near: 0.5, far: 50 } : { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 24 }); if (BREIT) { l.position.set(-9, 20, 2); l.target.position.set(0, 0, -14); } s.add(l, l.target);
const warm = new PointLight('#ffb45c', 9, 14); warm.position.set(2.6, 4.2, -11); s.add(warm); void SpotLight; void FLECK;
const kam = kamera(); r.render(s, kam); r.render(s, kam);
if ((o as { knopf?: number }).knopf) { s.clear(); }

// Für die Startseite einzeln: Kopf, Fühler, Augen und Finger.
interface Innen { lage: { clone(): unknown }; lidschlag: number; blickAuge: Vector3; blickVor: Vector3; fuehler: { seite: number; schlauch: { knochen: Bone[] } }[]; bewegeAugen(dt: number, h: unknown): void }
const kopf = a.kopf as unknown as Innen, fuehler = (seite: number): Bone[] => kopf.fuehler.find((x) => x.seite === seite)!.schlauch.knochen, alle = [fuehler(1), fuehler(-1)].flat();
const knochen: Bone[] = []; a.gruppe.traverse((x) => { if ((x as Bone).isBone) knochen.push(x as Bone); });
const ruhe = new Map(knochen.map((b) => [b, b.matrix.clone()])), augeRuhe = kopf.blickAuge.clone();
const enthaelt = (t: Object3D, x: Object3D): boolean => { for (let p: Object3D | null = x; p; p = p.parent) if (p === t) return true; return false; };
/** Augen: wohin er schaut (in Maßen des Aliens, neben dem Blick in den Karton) und wie weit das Lid zu ist. Der Kopf steht dabei still, den bewegt die Seite. */
const BLICKE: Readonly<Record<string, readonly [number, number, number]>> = { ruhig: [0, 0, 0], links: [5, 0, 0], rechts: [-7, 0.5, 0], vorn: [-1.5, 6.5, 0] };
Object.assign(window, {
  teil(name: string, phase: string | number = 0): null {
    for (const [b, m] of ruhe) { b.matrix.copy(m); b.matrixWorldNeedsUpdate = true; }
    const weg = (liste: Bone[]): void => { for (const b of liste) { b.matrix.makeScale(0, 0, 0); b.matrixWorldNeedsUpdate = true; } };
    if (name === 'augen') {
      const [blick, zu] = String(phase).split('+'), d = BLICKE[blick!]!;
      kopf.blickAuge.copy(augeRuhe).add(new Vector3(...d)); kopf.lidschlag = zu === 'zu' ? 0.1 : zu === 'halb' ? 0.045 : -1; kopf.bewegeAugen(0, a.lieb); kopf.blickAuge.copy(augeRuhe); kopf.lidschlag = -1;
    }
    if (name === 'kopf' || name === 'augen') weg(alle);
    if (name === 'fuehler-l' || name === 'fuehler-r') { const da = new Set(fuehler(name === 'fuehler-l' ? 1 : -1)); weg(knochen.filter((b) => !da.has(b))); }
    zeigeNur(s, name === 'leer' ? (x) => !enthaelt(a.gruppe, x) && !finger.some((t) => /finger-0/.test(t.name) && enthaelt(t, x)) : name.startsWith('finger') ? (x) => finger.some((t) => t.name === name && enthaelt(t, x)) : (x) => enthaelt(a.gruppe, x));
    r.render(s, kam); r.render(s, kam); return null;
  },
});
document.body.dataset.fertig = 'ja';
