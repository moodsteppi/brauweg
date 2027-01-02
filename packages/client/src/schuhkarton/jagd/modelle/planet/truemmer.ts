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
import { erden, groesse, halberAbstand, PHASE, ringweite } from './verlauf';

/** So viele je Güte. `platten` zerbrechen in je höchstens `je` Schollen, die zu den Körpern zählen; `schritte`: in so vielen wird eine Wurfbahn gerechnet. */
export const ANZAHL = {
  hoch: { koerper: 6000, platten: 30, je: 26, staub: 40000, dampf: 240, kranz: 6000, schritte: 20 },
  niedrig: { koerper: 900, platten: 12, je: 8, staub: 8000, dampf: 60, kranz: 1400, schritte: 12 },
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
type P2 = readonly [number, number];
interface Scholle { ecken: P[]; flaechen: number[]; kruste: number[]; platz: P }
/** Schneidet von einem Umriss alles ab, was näher an `b` als an `a` liegt. */
function zuschnitt(umriss: readonly P2[], a: P2, b: P2): P2[] {
  const nx = b[0] - a[0], ny = b[1] - a[1], c = (b[0] ** 2 + b[1] ** 2 - a[0] ** 2 - a[1] ** 2) / 2, seite = (p: P2): number => p[0] * nx + p[1] * ny - c;
  return umriss.flatMap((p, i): P2[] => { const q = umriss[(i + 1) % umriss.length]!, s = seite(p), t = seite(q), k = s / (s - t), da: P2[] = s <= 0 ? [p] : []; return s <= 0 !== t <= 0 ? [...da, [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]] : da; });
}
/**
 * Ein Brocken Kruste, gebrochen wie eine Scheibe: zufällige Keime, jeder bekommt, was ihm am nächsten liegt. Der Umriss ist unregelmäßig, und mit `zackig` bekommt jede Kante noch einen Knick. Nachbarn teilen sich
 * ihre Kanten, also passen sie vor dem Bruch lückenlos. Nach unten laufen sie schief zu wie Fels, nicht wie Kacheln. `platz` ist die Mitte jeder Scholle, ihre Ecken zählen von dort.
 *
 * `kruste`: 2 in der Mitte der alten Erdoberfläche, 1 an ihrem Rand, 0,6 oben am Bruch, 0 unten.
 */
function gebrochen(r: () => number, zahl: number, zackig: boolean): Scholle[] {
  const lang = 0.62 + 0.38 * r(), versatz = r() * 9, rand = Array.from({ length: 11 }, (_, i): P2 => { const w = ((i + 0.6 * r()) / 11) * 2 * Math.PI, weit = 0.62 + 0.42 * r(); return [Math.cos(w) * weit, Math.sin(w) * weit * lang]; });
  const keime: P2[] = [];
  while (keime.length < zahl) { const w = r() * 2 * Math.PI, weit = Math.sqrt(r()) * 0.85; keime.push([Math.cos(w) * weit, Math.sin(w) * weit * lang]); }
  // Was zwei Schollen gemeinsam haben, hängt nur am Ort: So rechnen beide dasselbe aus.
  const fest = (x: number, y: number, was: number): number => { const s = Math.sin(Math.round(x * 4096) * 0.0127 + Math.round(y * 4096) * 0.0311 + was + versatz) * 43758.5453; return s - Math.floor(s); };
  const oben = (x: number, y: number): number => -0.2 * (x * x + y * y) + 0.07 * fest(x, y, 1);
  return keime.flatMap((k): Scholle[] => {
    let u: P2[] = rand; for (const a of keime) if (a !== k) u = zuschnitt(u, k, a);
    // Winzige Kanten wären nur Dreiecke, die keiner sieht.
    u = u.filter((p, i) => Math.hypot(p[0] - u[(i + 1) % u.length]![0], p[1] - u[(i + 1) % u.length]![1]) > 0.02);
    if (u.length < 3) return [];
    if (zackig) u = u.flatMap((p, i): P2[] => { const q = u[(i + 1) % u.length]!, x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2, l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.12) return [p]; const vor = p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]) ? 1 : -1, knick = (fest(x, y, 3) - 0.5) * 0.5 * vor; return [p, [x - (q[1] - p[1]) * knick, y + (q[0] - p[0]) * knick]]; });
    const n = u.length, mx = u.reduce((s, p) => s + p[0], 0) / n, my = u.reduce((s, p) => s + p[1], 0) / n, hoch = oben(mx, my), gross = Math.sqrt(Math.abs(u.reduce((s, p, i) => { const q = u[(i + 1) % n]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2), tief = gross * (0.55 + 0.6 * r());
    const ring = u.map(([x, y]): P => [x - mx, oben(x, y) - hoch, y - my]), unten = u.map(([x, y]): P => { const eng = 0.5 + 0.4 * r(); return [(x - mx) * eng, oben(x, y) - hoch - tief * (0.45 + 0.5 * r()), (y - my) * eng]; });
    const ecken: P[] = [[0, 0.05 * gross, 0], ...ring, ...ring, ...unten, [(r() - 0.5) * 0.3 * gross, -tief * (1 + 0.3 * r()), (r() - 0.5) * 0.3 * gross]], flaechen: number[] = [], o = 1, s = 1 + n, t = 1 + 2 * n, z = 1 + 3 * n;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; flaechen.push(0, o + j, o + i, s + i, s + j, t + j, s + i, t + j, t + i, z, t + i, t + j); }
    return [{ ecken, flaechen, kruste: [2, ...ring.map(() => 1), ...ring.map(() => 0.6), ...unten.map(() => 0), 0], platz: [mx, hoch, my] }];
  });
}
function koerper(fein: boolean): BufferGeometry {
  const n = ANZAHL[fein ? 'hoch' : 'niedrig'], r = wuerfel(8128), k = new Koerperbau(), vier = (): number[] => [r(), r(), r(), r()];
  let schollen = 0;
  for (let i = 0; i < n.platten; i++) {
    // Die großen kommen mit den ersten Stößen, langsam und gleichmäßig rundum, damit nie zwei ineinanderstecken, und sie brechen bald.
    const gross = 0.72 * (1 - i / n.platten) ** 1.5 + 0.2, los = [(i * 0.618 + 0.04 * r()) % 1, r(), 0.3 + 0.42 * r(), r()], mehr = [0.5 * r(), r(), 0.7 * r(), r()], bricht = 0.01 + 0.026 * r();
    for (const s of gebrochen(r, n.je, fein)) { schollen++; k.stueck(s.ecken, s.flaechen, s.platz, los, mehr, [0, gross, bricht, i * 3 + schollen * 0.37], (e) => s.kruste[e]!); }
  }
  const frei = n.koerper - schollen;
  for (let i = 0; i < frei; i++) {
    const { ecken, flaechen } = splitter(r), w = r(), art = w < 0.6 ? 0 : w < 0.86 ? 1 : 2;
    k.stueck(ecken, flaechen, [0, 0, 0], vier(), vier(), [art, bruchgroesse((i + r()) / frei, fein ? 0.022 : 0.034, art === 0 ? 0.15 : 0.11), 0, r()], r);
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
    art.set([dampf ? 3 : w < 0.56 ? 0 : w < 0.84 ? 1 : 2, dampf ? 0.55 + 1.1 * r() : tropfen ? 0.02 + 0.03 * r() : bruchgroesse(r(), fein ? 0.0095 : 0.021, fein ? 0.055 : 0.07), tropfen ? 1 : 0, i >= alle - EINSAM ? 2 : i >= alle - EINSAM - n.kranz ? 1 : 0], 4 * i);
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
    const uniforms = (this.werte = { uMitte: werte.uMitte!, uHalb: werte.uHalb!, uFunk: werte.uFunk!, uU: { value: 0 }, uErde: { value: [new Vector3(), new Vector3()] }, uGross: { value: 1 }, uNahtweite: { value: 0 }, uHoch: { value: 1000 }, uRing: { value: new Vector2() } }), defines = { SCHRITTE: ANZAHL[fein ? 'hoch' : 'niedrig'].schritte };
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
    (w.uRing!.value as Vector2).set(ringweite(u), (ringweite(u) - ringweite(u - 0.0005)) / 0.0005);
    w.uU!.value = u; w.uGross!.value = groesse(u); w.uNahtweite!.value = Math.sqrt(Math.max(0, (HALBMESSER * groesse(u)) ** 2 - halberAbstand(u) ** 2));
    erden(u).forEach((o, i) => (w.uErde!.value as Vector3[])[i]!.set(...o));
  }
  entsorgen(): void { for (const n of this.netze) { n.geometry.dispose(); n.material.dispose(); } }
}
