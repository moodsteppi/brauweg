/**
 * Was bei der Inkursion nach dem Stoß fliegt, als echte Körper und Punkte: eine Handvoll Krustenplatten, die unterwegs zerbrechen, Tausende Splitter und Zehntausende Staubkörner, Schmelztropfen und Funken,
 * dazu Gesteinsdampf. Es sind zwei Zeichenaufrufe. Wie sie fliegen und glühen, rechnet die Grafikkarte aus `u` (truemmer-shader.ts); hier entstehen nur die Stücke, und von jedem steht danach nichts mehr fest als
 * seine Form und seine Würfe.
 *
 * Zeiten und Orte kommen aus verlauf.ts, der Rahmen aus rahmen.ts. Nach der Implosion läuft ein Kranz Funken mit dem Ring hinaus (`ringweite`), und ein paar Körner bleiben in der Leere.
 */
import { AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Mesh, OneFactor, OneMinusSrcAlphaFactor, Points, ShaderMaterial, Vector2, Vector3 } from 'three';

import { HALBMESSER } from './shader';
import { KOERPER_ECKEN, KOERPER_PUNKTE, STAUB_ECKEN, STAUB_PUNKTE } from './truemmer-shader';
import { erden, groesse, halberAbstand, PHASE } from './verlauf';

export { ringweite } from './truemmer-shader';

/** So viele je Güte. `platten` zerbrechen in je `je`² Stücke, die zu den Körpern zählen; `schritte`: in so vielen wird eine Wurfbahn gerechnet. */
export const ANZAHL = {
  hoch: { koerper: 6000, platten: 15, je: 6, staub: 40000, dampf: 240, kranz: 6000, schritte: 20 },
  niedrig: { koerper: 900, platten: 7, je: 4, staub: 8000, dampf: 60, kranz: 1400, schritte: 12 },
} as const;

/** Fester Zufall: immer dieselben Trümmer. */
function wuerfel(start: number): () => number { let a = start >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
type P = readonly [number, number, number];

/** Was aus einem Ganzen bricht, folgt einem Potenzgesetz: halb so groß, viermal so viele. `w` von 0 bis 1. */
export const bruchgroesse = (w: number, kleinste: number, groesste: number): number => Math.min(groesste, kleinste / Math.sqrt(Math.max(w, 1e-6)));

class Koerperbau {
  readonly ort: number[] = []; readonly platz: number[] = []; readonly los: number[] = []; readonly mehr: number[] = []; readonly art: number[] = []; readonly kruste: number[] = []; readonly index: number[] = [];
  stueck(ecken: readonly P[], flaechen: readonly number[], platz: P, los: readonly number[], mehr: readonly number[], art: readonly number[], kruste: (ecke: number) => number): void {
    const ab = this.ort.length / 3;
    ecken.forEach((_, i) => this.kruste.push(kruste(i)));
    for (const e of ecken) { this.ort.push(...e); this.platz.push(...platz); this.los.push(...los); this.mehr.push(...mehr); this.art.push(...art); }
    for (const i of flaechen) this.index.push(ab + i);
  }
}
const TETRA = [0, 1, 2, 0, 3, 1, 1, 3, 2, 2, 3, 0], DOPPEL = [0, 1, 3, 1, 2, 3, 2, 0, 3, 1, 0, 4, 2, 1, 4, 0, 2, 4], KLOTZ = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
/** Ein Splitter ohne zwei gleiche: Keil, Doppelkeil oder schiefer Klotz mit 4 bis 12 Dreiecken. Im Mittel reicht er eine Länge weit. */
function splitter(r: () => number): { ecken: P[]; flaechen: number[] } {
  const s = (x: number): number => x * (0.55 + 0.9 * r()), flach = 0.35 + 0.65 * r(), lang = 0.9 + 0.9 * r() * r(), art = r(), fertig = (e: P[]): P[] => e.map(([x, y, z]) => [x * lang, y * flach, z]);
  if (art < 0.34) return { ecken: fertig([[s(0.9), s(-0.5), s(0.1)], [s(-0.6), s(-0.5), s(0.8)], [s(-0.5), s(-0.4), s(-0.8)], [s(0.1), s(0.9), s(0.1)]]), flaechen: TETRA };
  if (art < 0.68) return { ecken: fertig([0, 1, 2].map((i): P => { const w = (i / 3) * Math.PI * 2 + r() * 0.9; return [s(Math.cos(w)), (r() - 0.5) * 0.5, s(Math.sin(w))]; }).concat([[(r() - 0.5) * 0.5, s(0.8), (r() - 0.5) * 0.5], [(r() - 0.5) * 0.5, s(-0.7), (r() - 0.5) * 0.5]])), flaechen: DOPPEL };
  return { ecken: fertig(([[-0.6, -0.5, -0.6], [0.6, -0.5, -0.6], [0.6, -0.5, 0.6], [-0.6, -0.5, 0.6], [-0.6, 0.5, -0.6], [0.6, 0.5, -0.6], [0.6, 0.5, 0.6], [-0.6, 0.5, 0.6]] as const).map(([x, y, z]): P => [s(x), s(y), s(z)])), flaechen: KLOTZ };
}
/**
 * Eine Krustenplatte aus `n` × `n` Schollen, die lückenlos aneinanderpassen: Nachbarn teilen sich ihre Ecken, der Rand ist ausgebrochen. Sie ist leicht gewölbt wie die Kugel, von der sie kommt, und rund zwei
 * Längen breit. `platz` ist die Mitte jeder Scholle, ihre Ecken zählen von dort.
 */
function platte(r: () => number, n: number): { ecken: P[]; platz: P }[] {
  const dick = 0.15 + 0.1 * r(), teilt = (): number[] => { const l = [0]; for (let i = 0; i < n; i++) l.push(l[i]! + 0.45 + r() * r() * 2); return l.map((x) => x / l[n]!); }, quer = teilt(), laengs = teilt(), punkt = Array.from({ length: (n + 1) ** 2 }, (_, i) => { const x = i % (n + 1), y = Math.floor(i / (n + 1)), rand = x === 0 || y === 0 || x === n || y === n, a = (quer[x]! + ((r() - 0.5) * 0.5) / n) * 2 - 1, b = (laengs[y]! + ((r() - 0.5) * 0.5) / n) * 2 - 1, k = rand ? 0.72 + 0.34 * r() : 1, e = Math.max(1, Math.hypot(a, b) / 1.12); return { x: (a * k) / e, z: (b * k) / e, oben: dick * (0.7 + 0.5 * r()), unten: -dick * (0.4 + 1.3 * r()) }; });
  const stuecke: { ecken: P[]; platz: P }[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * (n + 1) + x, vier = [punkt[i]!, punkt[i + 1]!, punkt[i + n + 2]!, punkt[i + n + 1]!], woelbt = (p: { x: number; z: number }): number => -0.22 * (p.x * p.x + p.z * p.z);
    const mitte: P = [vier.reduce((s, p) => s + p.x, 0) / 4, vier.reduce((s, p) => s + woelbt(p), 0) / 4, vier.reduce((s, p) => s + p.z, 0) / 4];
    stuecke.push({ platz: mitte, ecken: [...vier.map((p): P => [p.x - mitte[0], woelbt(p) + p.unten - mitte[1], p.z - mitte[2]]), ...vier.map((p): P => [p.x - mitte[0], woelbt(p) + p.oben - mitte[1], p.z - mitte[2]])] });
  }
  return stuecke;
}
function koerper(fein: boolean): BufferGeometry {
  const n = ANZAHL[fein ? 'hoch' : 'niedrig'], r = wuerfel(8128), k = new Koerperbau(), vier = (): number[] => [r(), r(), r(), r()];
  for (let i = 0; i < n.platten; i++) {
    // Die großen kommen mit den ersten beiden Stößen, langsam und gleichmäßig rundum, damit nie zwei ineinanderstecken. `aLos.x` unter 0,3 in der Nachkommastelle hieße: außerhalb der Strahlen.
    const gross = 1.15 * (1 - i / n.platten) ** 1.5 + 0.36, los = [(i + 0.2 + 0.5 * r()) / n.platten, r(), 0.3 + 0.42 * r(), r()], mehr = [0.28 + 0.3 * r(), r(), 0.7 * r(), r()], bricht = 0.05 + 0.07 * r();
    for (const s of platte(r, n.je)) k.stueck(s.ecken, KLOTZ, s.platz, los, mehr, [0, gross, bricht, i + r()], (e) => (e < 4 ? 0 : 1));
  }
  const frei = n.koerper - n.platten * n.je ** 2;
  for (let i = 0; i < frei; i++) {
    const { ecken, flaechen } = splitter(r), w = r(), art = w < 0.6 ? 0 : w < 0.86 ? 1 : 2;
    k.stueck(ecken, flaechen, [0, 0, 0], vier(), vier(), [art, bruchgroesse((i + r()) / frei, fein ? 0.022 : 0.034, art === 0 ? 0.42 : 0.2), 0, r()], r);
  }
  const g = new BufferGeometry(), setze = (name: string, werte: number[], je: number): void => { g.setAttribute(name, new BufferAttribute(new Float32Array(werte), je)); };
  setze('position', k.ort, 3); setze('aPlatz', k.platz, 3); setze('aLos', k.los, 4); setze('aMehr', k.mehr, 4); setze('aArt', k.art, 4); setze('aKruste', k.kruste, 1);
  g.setIndex(k.index);
  return g;
}
function staub(fein: boolean): BufferGeometry {
  const n = ANZAHL[fein ? 'hoch' : 'niedrig'], r = wuerfel(496), alle = n.staub, los = new Float32Array(4 * alle).map(r), mehr = new Float32Array(4 * alle).map(r), art = new Float32Array(4 * alle), EINSAM = 42;
  for (let i = 0; i < alle; i++) {
    // Der Dampf zuerst: Alles andere liegt darüber.
    const dampf = i < n.dampf, w = r(), tropfen = !dampf && r() < 0.05;
    art.set([dampf ? 3 : w < 0.56 ? 0 : w < 0.84 ? 1 : 2, dampf ? 0.55 + 1.1 * r() : tropfen ? 0.02 + 0.03 * r() : bruchgroesse(r(), fein ? 0.0095 : 0.016, 0.055), tropfen ? 1 : 0, i >= alle - EINSAM ? 2 : i >= alle - EINSAM - n.kranz ? 1 : 0], 4 * i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(3 * alle), 3));
  g.setAttribute('aLos', new BufferAttribute(los, 4)); g.setAttribute('aMehr', new BufferAttribute(mehr, 4)); g.setAttribute('aArt', new BufferAttribute(art, 4));
  return g;
}

export class Truemmer {
  readonly netze: readonly [Mesh<BufferGeometry, ShaderMaterial>, Points<BufferGeometry, ShaderMaterial>];
  private readonly werte: ShaderMaterial['uniforms'];

  /** `werte`: die der Scheiben, daraus `uMitte`, `uHalb` und `uFunk`. Alles Übrige rechnet sie selbst aus `u`. */
  constructor(fein: boolean, werte: ShaderMaterial['uniforms']) {
    const uniforms = (this.werte = { uMitte: werte.uMitte!, uHalb: werte.uHalb!, uFunk: werte.uFunk!, uU: { value: 0 }, uErde: { value: [new Vector3(), new Vector3()] }, uGross: { value: 1 }, uNahtweite: { value: 0 }, uHoch: { value: 1000 } }), defines = { SCHRITTE: ANZAHL[fein ? 'hoch' : 'niedrig'].schritte };
    const steine = new Mesh(koerper(fein), new ShaderMaterial({ uniforms, defines, side: DoubleSide, vertexShader: KOERPER_ECKEN, fragmentShader: KOERPER_PUNKTE }));
    const korn = new Points(staub(fein), new ShaderMaterial({ uniforms, defines, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, vertexShader: STAUB_ECKEN, fragmentShader: STAUB_PUNKTE }));
    const flaeche = new Vector2();
    // Ein Punkt ist in Bildpunkten groß, also muss er wissen, wie hoch das Bild gerade ist.
    korn.onBeforeRender = (maler) => { const ziel = maler.getRenderTarget(); uniforms.uHoch.value = ziel ? ziel.height : maler.getDrawingBufferSize(flaeche).y; korn.material.uniformsNeedUpdate = true; };
    steine.name = 'planetenbrocken'; korn.name = 'planetenkorn';
    steine.frustumCulled = korn.frustumCulled = false;
    // Sie fliegen auch dicht an der Kamera vorbei und müssen dort ganz bleiben (freiblick.ts).
    steine.material.userData.ohneFreiblick = korn.material.userData.ohneFreiblick = true;
    // Über dem Rauch der Raketen (raketen.ts zeichnet bis 5): Sonst läge er grau auf der glühenden Naht.
    korn.renderOrder = 6;
    steine.raycast = korn.raycast = () => {};
    this.netze = [steine, korn];
    this.stelle(0);
  }
  /** Zu sehen vom Stoß an; die Körper sind mit der Implosion weg. */
  stelle(u: number): void {
    const [steine, korn] = this.netze, w = this.werte;
    steine.visible = u > PHASE.stoss && u < PHASE.implosion;
    korn.visible = steine.visible || u > PHASE.ring;
    if (!korn.visible) return;
    w.uU!.value = u; w.uGross!.value = groesse(u); w.uNahtweite!.value = Math.sqrt(Math.max(0, (HALBMESSER * groesse(u)) ** 2 - halberAbstand(u) ** 2));
    erden(u).forEach((o, i) => (w.uErde!.value as Vector3[])[i]!.set(...o));
  }
  entsorgen(): void { for (const n of this.netze) { n.geometry.dispose(); n.material.dispose(); } }
}
