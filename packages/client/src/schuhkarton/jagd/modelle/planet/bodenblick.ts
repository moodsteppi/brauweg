/**
 * Der Bodenblick: eine kurze Filmeinstellung auf dem kleinen Planeten. Man steht nachts auf einem Dach über einer winzigen erfundenen Stadt,
 * am Himmel hängt die zweite Erde, und der Beschuss läuft von unten gesehen ab. Drei Netze, also drei Zeichenaufrufe: Himmel, Stadt, Teilchen.
 *
 * Alles hängt nur an `t` (siehe bodenblick-takt.ts). Die Kulisse ist unsichtbar, bis `stelle` sie zeigt; wer den Film beendet, setzt `gruppe.visible = false`.
 */
import { BufferAttribute, BufferGeometry, Color, CustomBlending, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, RepeatWrapping, ShaderMaterial, SphereGeometry, TextureLoader, Vector2, Vector3, Vector4 } from 'three';

import type { Guete } from '../../../modelle/schnittstellen';
import { HIMMEL_ECKEN, HIMMEL_PUNKTE, STADT_ECKEN, STADT_PUNKTE, TEILCHEN_ECKEN, TEILCHEN_PUNKTE } from './bodenblick-shader';
import { BLITZE, DAUER, EINSCHLAEGE, huellkurve, kamera, licht, ORT, RAKETEN, type Kamera } from './bodenblick-takt';

export interface Bodenblick {
  gruppe: Group;
  /** `zeit` wird nicht gebraucht: Das Bild hängt nur an `t`, damit vorwärts und rückwärts genau dasselbe herauskommt. */
  stelle: (t: number, zeit?: number) => void;
  kamera: (t: number) => Kamera;
  entsorgen: () => void;
}

type P3 = readonly [number, number, number];
/** Fester Zufall je Nummer, ohne Gedächtnis. */
const los = (i: number, was: number): number => { const s = Math.sin(i * 127.1 + was * 311.7) * 43758.5453; return s - Math.floor(s); };

const WAND = 0, PAPPE = 1, STRASSE = 2, LAUB = 3;

class Stadtbau {
  private readonly ort: number[] = [];
  private readonly normale: number[] = [];
  private readonly farbe: number[] = [];
  private readonly feld: number[] = [];
  private readonly mass: number[] = [];
  private readonly art: number[] = [];
  private readonly index: number[] = [];

  /** Ein Viereck, von vorn gesehen gegen den Uhrzeiger. */
  viereck(e: readonly [P3, P3, P3, P3], farbe: string, art: number): void {
    const ab = this.art.length, [a, b, , d] = e, c = new Color(farbe).convertLinearToSRGB();
    const u = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), v = new Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const n = u.clone().cross(v).normalize(), bu = u.length(), bv = v.length();
    e.forEach((p, i) => {
      this.ort.push(...p); this.normale.push(n.x, n.y, n.z); this.farbe.push(c.r, c.g, c.b);
      this.feld.push(i === 1 || i === 2 ? bu : 0, i > 1 ? bv : 0); this.mass.push(bu, bv); this.art.push(art);
    });
    this.index.push(ab, ab + 1, ab + 2, ab, ab + 2, ab + 3);
  }
  /** Ein Haus: vier Wände und ein Deckel. */
  klotz(x: number, z: number, b: number, t: number, unten: number, oben: number, farbe: string, dach: string, wand = WAND): void {
    const x0 = x - b / 2, x1 = x + b / 2, z0 = z - t / 2, z1 = z + t / 2;
    this.viereck([[x0, unten, z1], [x1, unten, z1], [x1, oben, z1], [x0, oben, z1]], farbe, wand);
    // Die Rückseite sieht die Kamera nie, sie steht immer vor allem.
    this.viereck([[x1, unten, z1], [x1, unten, z0], [x1, oben, z0], [x1, oben, z1]], farbe, wand);
    this.viereck([[x0, unten, z0], [x0, unten, z1], [x0, oben, z1], [x0, oben, z0]], farbe, wand);
    this.viereck([[x0, oben, z1], [x1, oben, z1], [x1, oben, z0], [x0, oben, z0]], dach, PAPPE);
  }
  /** Eine Baumkrone: acht Flächen. */
  krone(x: number, y: number, z: number, r: number): void {
    const oben: P3 = [x, y + r * 0.8, z], unten: P3 = [x, y - r * 0.7, z], ring: P3[] = [[x + r, y, z], [x, y, z - r], [x - r, y, z], [x, y, z + r]];
    ring.forEach((p, i) => { const q = ring[(i + 1) % 4]!; this.viereck([p, q, oben, oben], '#3f5236', LAUB); this.viereck([q, p, unten, unten], '#3f5236', LAUB); });
  }
  geometrie(): BufferGeometry {
    const g = new BufferGeometry(), setze = (name: string, werte: number[], n: number): void => { g.setAttribute(name, new BufferAttribute(new Float32Array(werte), n)); };
    setze('position', this.ort, 3); setze('normal', this.normale, 3); setze('aFarbe', this.farbe, 3); setze('aFeld', this.feld, 2); setze('aMass', this.mass, 2); setze('aArt', this.art, 1);
    g.setIndex(this.index);
    return g;
  }
}

/** Längsstraßen bei |x| = 0, 22 und 44, Querstraßen bei z = −9 − 18k. Die Laternen stehen so, wie der Straßenshader sie rechnet. */
export function laternen(fein: boolean): P3[] {
  const l: P3[] = [];
  for (let i = 0; i < 20; i++) for (const s of [-1, 1]) {
    l.push([s * 3, 2.4, -3 - i * 6]);
    if (i > 1) l.push([s * 22, 2.4, -3 - i * 6], ...(fein || i % 2 === 0 ? [[s * 44, 2.4, -3 - i * 6] as P3] : []));
  }
  for (let k = 0; k < 6; k++) for (let i = -7; i <= 6; i++) { const x = i * 7 + 3.5; if (Math.abs(x) > 6 && (fein || i % 2 === 0)) l.push([x, 2.2, -9 - 18 * k + 2.2]); }
  return l;
}

const WAENDE = ['#8b7262', '#6f6a76', '#8a6a58', '#5f6b73', '#7d7468'], DAECHER = ['#54433d', '#43454f', '#6a4a3d'];

function baueStadt(fein: boolean): BufferGeometry {
  const s = new Stadtbau();
  s.viereck([[-184, 0, 10], [184, 0, 10], [184, 0, -184], [-184, 0, -184]], '#262a35', STRASSE);
  // Häuserblöcke zwischen den Straßen.
  let i = 0;
  for (let reihe = 0; reihe < 6; reihe++) for (const halb of [0, 1]) for (const spalte of [9, 16.8, 29, 36.8, 49]) for (const seite of [-1, 1]) {
    i++;
    const z = -15 - reihe * 18 - halb * 6, x = seite * spalte;
    const hoch = 2.6 + 5 * los(i, 1) ** 2 + (los(i, 2) > 0.92 ? 3.5 : 0), b = 5.4 + 1.6 * los(i, 3), t = 4.2 + 1.2 * los(i, 4);
    s.klotz(x, z, b, t, 0, hoch, WAENDE[i % WAENDE.length]!, DAECHER[i % DAECHER.length]!);
    if (fein && reihe < 2 && los(i, 5) > 0.5) s.klotz(x + (los(i, 6) - 0.5) * 2, z, 1, 1, hoch, hoch + 0.8, '#6f6a76', '#43454f', PAPPE);
  }
  // Ganz hinten nur noch Umrisse.
  for (let j = 0; j < 30; j++) { const x = -140 + j * 9.6 + (los(j, 9) - 0.5) * 5; s.klotz(x, -128 - los(j, 10) * 22, 5 + 5 * los(j, 11), 4, 0, 3 + 9 * los(j, 12) ** 2, '#4d4a5a', '#3a3944', PAPPE); }
  // Bäume nur hier und da, auf beiden Seiten: In einer Reihe würden sie zum grünen Balken.
  laternen(fein).forEach(([x, , z], j) => { if (z > -80 && Math.abs(x) < 20 && los(j, 21) > (fein ? 0.55 : 0.7)) s.krone(x + Math.sign(x) * 0.9, 1.8, z - 2.6, 0.75 + 0.5 * los(j, 20)); });
  // Vorn angeschnitten das Dach, auf dem man steht: schräge Kante, Brüstung, Kamin und Antenne.
  const dach = 10.6, l = -9, r = 9, vl = -5.4, vr = -6.6;
  s.viereck([[l, dach, 2], [r, dach, 2], [r, dach, vr], [l, dach, vl]], '#6d5648', PAPPE);
  s.viereck([[l, 0, vl], [r, 0, vr], [r, dach, vr], [l, dach, vl]], '#7d6455', WAND);
  s.viereck([[l, dach + 0.5, vl + 0.35], [r, dach + 0.5, vr + 0.35], [r, dach + 0.5, vr], [l, dach + 0.5, vl]], '#b08d66', PAPPE);
  s.viereck([[l, dach, vl + 0.35], [r, dach, vr + 0.35], [r, dach + 0.5, vr + 0.35], [l, dach + 0.5, vl + 0.35]], '#8f7054', PAPPE);
  s.klotz(-1.25, -5, 0.55, 0.5, dach, dach + 0.95, '#8a5a4a', '#5a3d36', PAPPE);
  s.klotz(-1.25, -5, 0.68, 0.62, dach + 0.95, dach + 1.07, '#5a3d36', '#43332f', PAPPE);
  s.klotz(1.45, -5.9, 0.05, 0.05, dach, dach + 1.9, '#4a4a55', '#4a4a55', PAPPE);
  for (const [h, b] of [[1.75, 0.55], [1.5, 0.4]] as const) s.klotz(1.45, -5.9, b, 0.04, dach + h, dach + h + 0.04, '#4a4a55', '#4a4a55', PAPPE);
  return s.geometrie();
}

const GLUT = 0, SAEULE = 1, FEUERBALL = 2, PILZ = 3, STAUB = 4, LATERNE = 5, SPIEGEL = 6, BLITZ = 7, BROCKEN = 8, AUTO = 9, SCHEIN = 10;
interface Teil { art: number; a: P3; b?: P3; zahl: readonly [number, number, number, number]; /** Wie fern, nur zum Ordnen. */ z?: number }

function teile(fein: boolean): Teil[] {
  const t: Teil[] = [];
  const puffs = fein ? 60 : 34;
  RAKETEN.forEach(([start, weg, a, b], i) => {
    const ab = start * DAUER, flug = weg * DAUER;
    const z = (a[2] + b[2]) / 2;
    for (let j = 0; j < puffs; j++) t.push({ art: SAEULE, a, b, zahl: [ab, flug, (j + 0.5) / puffs, (fein ? 1.2 : 1.6) * (0.75 + 0.5 * los(i * 40 + j, 1))], z });
    t.push({ art: GLUT, a, b, zahl: [ab, flug, 0, 1.6], z: z + 0.1 });
  });
  EINSCHLAEGE.forEach((e, i) => {
    const nah = e.z > -80, hoch = nah ? 15 : 22, um = e.t * DAUER;
    t.push({ art: FEUERBALL, a: [e.x, nah ? 7 : 10, e.z], zahl: [um, i, los(i, 2), (nah ? 9 : 14) * e.gross], z: e.z + 2 });
    const n = fein ? 14 : 8;
    for (let j = 0; j < n; j++) {
      const hut = j >= n / 2, w = los(i * 20 + j, 3) * Math.PI * 2;
      const ziel: P3 = hut ? [e.x + Math.cos(w) * 5.5 * e.gross, hoch + Math.sin(w) * 2, e.z] : [e.x + (los(i * 20 + j, 4) - 0.5) * 2, 3 + (j / (n / 2)) * hoch, e.z];
      t.push({ art: PILZ, a: [e.x, 3, e.z], b: ziel, zahl: [um, i, los(i * 20 + j, 5), (hut ? 5 : 2.8) * e.gross], z: e.z });
    }
    t.push({ art: SCHEIN, a: [e.x, hoch / 2, e.z], zahl: [um, i, 0, 26 * e.gross], z: e.z + 4 });
    for (let j = 0; j < (fein ? 22 : 12); j++) t.push({ art: BROCKEN, a: [e.x, 4, e.z], zahl: [um, i, los(i * 50 + j, 12), (0.22 + 0.3 * los(i * 50 + j, 13)) * e.gross], z: e.z + 3 });
    if (nah) for (let j = 0; j < (fein ? 26 : 14); j++) {
      const q = los(j, 6) - 0.5, vorn = los(j, 7);
      t.push({ art: STAUB, a: [e.x + q * 6, 2.5, e.z], b: [e.x * (1 - vorn) + q * 26, 2.4 + los(j, 8) * 4, e.z + 10 + vorn * 30], zahl: [um, i, los(j, 9), 2.6 + 2.2 * los(j, 10)], z: e.z + 10 + vorn * 30 });
    }
  });
  laternen(fein).forEach((p, i) => {
    t.push({ art: LATERNE, a: p, zahl: [0, 0, los(i, 30), 0.55], z: p[2] });
    t.push({ art: SPIEGEL, a: [p[0] * 0.9, 0.05, p[2]], zahl: [0, 0, los(i, 31), 1], z: p[2] });
  });
  // Winzige Autos auf den Längs- und Querstraßen; sie fahren, wie die Zeit läuft, und rückwärts zurück.
  for (let j = 0; j < (fein ? 34 : 20); j++) {
    const quer = j % 3 === 0, hin = los(j, 60) > 0.5;
    const spur = [1.1, 22, -22, 44, -44][j % 5]! * (j % 5 === 0 && !hin ? -1 : 1), reihe = -9 - 18 * (1 + (j % 4));
    const a: P3 = quer ? [-56, 0.5, reihe] : [spur, 0.5, -130], b: P3 = quer ? [56, 0.5, reihe] : [spur, 0.5, -8];
    t.push({ art: AUTO, a: hin ? a : b, b: hin ? b : a, zahl: [0, quer ? 0.07 : 0.06, los(j, 61), 0.5], z: quer ? reihe : -60 });
  }
  BLITZE.forEach((e, i) => {
    const um = e.t * DAUER;
    const strang = (von: P3, nach: P3, stuecke: number, dick: number, was: number): P3[] => {
      let vor = von;
      const punkte: P3[] = [von];
      for (let j = 1; j <= stuecke; j++) {
        const f = j / stuecke, zack = j === stuecke ? 0 : 1;
        const p: P3 = [von[0] + (nach[0] - von[0]) * f + (los(was + j, 40) - 0.5) * 7 * zack, von[1] + (nach[1] - von[1]) * f + (los(was + j, 41) - 0.5) * 3 * zack, e.z];
        t.push({ art: BLITZ, a: vor, b: p, zahl: [um, i, 0, dick * e.gross], z: e.z });
        punkte.push(p);
        vor = p;
      }
      return punkte;
    };
    const haupt = strang([e.x + 6, 62, e.z], [e.x, 1, e.z], 14, 1.15, i * 100);
    for (const [n, j] of [3, 6, 9].entries()) { const p = haupt[j]!, s = n % 2 ? 1 : -1; strang(p, [p[0] + s * (9 + 8 * los(j, i)), p[1] - 8 - 7 * los(j, i + 5), e.z], fein ? 5 : 3, 0.5, i * 100 + j * 7); }
    strang([e.x + 6, 56, e.z], [e.x + 38, 48, e.z], fein ? 7 : 4, 0.45, i * 100 + 80);
  });
  // Von hinten nach vorn, damit der Rauch richtig übereinanderliegt. Die Kamera schaut nach −z.
  return t.sort((x, y) => (x.z ?? 0) - (y.z ?? 0));
}

function baueTeilchen(fein: boolean): BufferGeometry {
  const liste = teile(fein), n = liste.length, g = new BufferGeometry();
  const ecke = new Float32Array(n * 12), a = new Float32Array(n * 12), b = new Float32Array(n * 12), zahl = new Float32Array(n * 16), art = new Float32Array(n * 4), index: number[] = [];
  liste.forEach((t, i) => {
    ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).forEach(([u, v], j) => {
      const k = i * 4 + j;
      ecke.set([u, v, 0], k * 3); a.set(t.a, k * 3); b.set(t.b ?? t.a, k * 3); zahl.set(t.zahl, k * 4); art[k] = t.art;
    });
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  for (const [name, werte, breite] of [['position', ecke, 3], ['aA', a, 3], ['aB', b, 3], ['aZahl', zahl, 4], ['aArt', art, 1]] as const) g.setAttribute(name, new BufferAttribute(werte, breite));
  g.setIndex(index);
  return g;
}

export const BILDER = ['farbe', 'hoehe', 'wolken', 'lichter'] as const;

/** `sanft`: weiche, schwächere Aufleuchten und weniger Wackeln, für alle, die das Blitzen nicht vertragen. */
export function baueBodenblick(guete: Guete, sanft = false): Bodenblick {
  const fein = guete !== 'niedrig', zahl = EINSCHLAEGE.length;
  const uniforms = {
    uSek: { value: 0 }, uT: { value: 0 }, uBlitz: { value: new Vector3() }, uVon: { value: new Vector3(0, 0.3, -1) }, uOrt: { value: new Vector3(ORT.x, ORT.y, ORT.z) },
    uHerd: { value: EINSCHLAEGE.map((e) => new Vector4(e.x, e.z > -80 ? 7 : 10, e.z, 0)) }, uWelle: { value: EINSCHLAEGE.map(() => new Vector2()) },
    uAus: { value: EINSCHLAEGE.map((e) => new Vector4(e.x, e.z, e.t * DAUER, 10 * e.gross)) },
    uDa: { value: 0 }, tFarbe: { value: null as unknown }, tHoehe: { value: null as unknown }, tWolken: { value: null as unknown }, tLichter: { value: null as unknown },
  };
  // Die Bilder des kleinen Planeten. Bis alle da sind, hilft sich der Himmel mit Rauschen.
  let fehlt = BILDER.length;
  const lader = new TextureLoader(), bilder = BILDER.map((name) => {
    const t = lader.load(`${import.meta.env.BASE_URL}spiele/schuhkarton/planet/${name}.webp`, () => { if (--fehlt === 0) uniforms.uDa.value = 1; });
    t.wrapS = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
    uniforms[`t${name[0]!.toUpperCase()}${name.slice(1)}` as 'tFarbe'].value = t;
    return t;
  });
  const himmel = new Mesh(new SphereGeometry(185, fein ? 32 : 24, fein ? 16 : 12), new ShaderMaterial({ uniforms, vertexShader: HIMMEL_ECKEN, fragmentShader: HIMMEL_PUNKTE, defines: { STUFEN: fein ? 5 : 3 }, side: 1 }));
  const stadt = new Mesh(baueStadt(fein), new ShaderMaterial({ uniforms, vertexShader: STADT_ECKEN, fragmentShader: STADT_PUNKTE }));
  const teilchen = new Mesh(baueTeilchen(fein), new ShaderMaterial({ uniforms, vertexShader: TEILCHEN_ECKEN, fragmentShader: TEILCHEN_PUNKTE, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, side: 2 }));
  himmel.name = 'himmel'; stadt.name = 'stadt'; teilchen.name = 'teilchen';
  himmel.renderOrder = 2; teilchen.renderOrder = 3; stadt.renderOrder = 1;
  const netze = [stadt, himmel, teilchen];
  const gruppe = new Group();
  gruppe.name = 'bodenblick';
  gruppe.position.set(ORT.x, ORT.y, ORT.z);
  // Die Ecken wandern erst im Shader an ihren Platz, three darf sie deshalb nicht selbst aussortieren.
  for (const m of netze) { m.frustumCulled = false; m.raycast = () => {}; gruppe.add(m); }
  gruppe.visible = false;
  let weg = false;
  return {
    gruppe,
    stelle(t) {
      const u = Math.min(1, Math.max(0, t)), l = licht(u, sanft);
      const s = u * DAUER;
      uniforms.uSek.value = s;
      uniforms.uT.value = u;
      EINSCHLAEGE.forEach((e, i) => {
        const a = s - e.t * DAUER;
        // Helles Aufleuchten, danach brennt es schwach weiter.
        uniforms.uHerd.value[i]!.w = a <= 0 ? 0 : e.gross * (huellkurve(a * 0.95, sanft) * 0.85 + 0.035 * Math.min(1, a * 3));
        uniforms.uWelle.value[i]!.set(Math.max(0, a) * 44, a <= 0 ? 0 : Math.exp(-a * 2.6) * e.gross * (sanft ? 0.25 : 0.6));
      });
      uniforms.uBlitz.value.set(...l.farbe);
      uniforms.uVon.value.set(...l.von);
      gruppe.visible = true;
    },
    kamera: (t) => kamera(t, sanft),
    entsorgen() {
      if (weg) return;
      weg = true;
      for (const m of netze) { m.geometry.dispose(); m.material.dispose(); }
      for (const t of bilder) t.dispose();
      gruppe.removeFromParent();
    },
  };
}
