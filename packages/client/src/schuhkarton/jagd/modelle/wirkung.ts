/**
 * Was für Augenblicke auf dem Bild steht: Staub, Splitter und Ringe am Boden. Dazu die Zeichen, mit denen das Alien zielt.
 *
 * Alles hat eine feste Zahl und wird wiederverwendet; ist der Vorrat leer, trifft es das älteste Stück. Vier Zeichenaufrufe höchstens:
 * Wolken, Splitter, Ringe auf dem Boden, Ringe über allem. Was gerade nichts zeigt, zeichnet nicht.
 *
 * Der Staub ist gezeichnet wie der Rest des Hauses: helle Kleckse mit Tintenrand. Wo sich zwei überdecken, verschwindet der Rand dazwischen,
 * und aus vielen wird eine Wolke. Das macht die Tiefe: Der Rand liegt ein Stück hinter seinem Klecks.
 */
import {
  BoxGeometry, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshToonMaterial, PlaneGeometry, Quaternion, ShaderMaterial, Vector3,
} from 'three';

import type { DingArt, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { FARBE } from '../../modelle/stil-haus';

const FALLEN = 15;

// ---------------------------------------------------------------- Ringe

/** Ein Ring am Boden. Radien in Metern. */
export interface Ringbild {
  x: number; y: number; z: number;
  radius: number;
  /** Strichbreite als Anteil des Radius; 1 = gefüllt. */
  dick: number;
  farbe: string;
  deckung: number;
  /** So viel vom Umlauf ist hell, der Rest blass: eine Uhr. Ohne Angabe ganz. */
  anteil?: number;
  /** Aus so vielen Strichen statt durchgezogen, um `anteil` Umläufe weitergedreht. */
  striche?: number;
  /** Er liegt nicht am Boden, sondern an einer Wand; dorthin schaut er, ein Schritt lang. */
  wand?: Punkt;
}

const UNTEN = new Vector3(0, -1, 0);
/** Zeichnet bis zu `hoechstens` Ringe mit einem Aufruf. Je Bild neu: `beginne`, `ring` für jeden, `fertig`. */
export class Ringe {
  readonly netz: InstancedMesh;
  private readonly art: InstancedBufferAttribute;
  private readonly farbe = new Color();
  private readonly m = new Matrix4();
  private readonly quer = new Vector3();
  private readonly vorn = new Vector3();
  private readonly gross = new Vector3();
  private zahl = 0;

  constructor(private readonly hoechstens: number, ueberAllem: boolean) {
    const form = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.art = new InstancedBufferAttribute(new Float32Array(hoechstens * 3), 3).setUsage(DynamicDrawUsage);
    form.setAttribute('aArt', this.art);
    const stoff = new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: !ueberAllem,
      vertexShader: /* glsl */ `
        attribute vec3 aArt; varying vec3 vArt; varying vec3 vFarbe; varying vec2 vOrt;
        void main() { vArt = aArt; vFarbe = instanceColor; vOrt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vArt; varying vec3 vFarbe; varying vec2 vOrt;
        void main() {
          float r = length(vOrt), k = fwidth(r) * 1.2 + 1e-4, innen = 1.0 - vArt.x, tinte = k;
          float drin = smoothstep(1.0, 1.0 - k, r) * (innen <= 0.0 ? 1.0 : smoothstep(innen - k, innen, r));
          if (drin < 0.01) discard;
          float rand = max(smoothstep(1.0 - tinte - k, 1.0 - tinte, r), innen <= 0.0 ? 0.0 : smoothstep(innen + tinte + k, innen + tinte, r));
          float uhr = fract(atan(vOrt.x, -vOrt.y) / 6.2831853);
          float hell = uhr <= vArt.z ? 1.0 : 0.28;
          // Über eins steht vor dem Komma die Zahl der Striche und dahinter, wie weit sie gedreht sind.
          if (vArt.z >= 2.0) { float s = abs(fract(uhr * floor(vArt.z) + fract(vArt.z)) - 0.5), ks = fwidth(uhr * floor(vArt.z)); if (ks < 0.5) drin *= smoothstep(0.31 + ks, 0.31 - ks, s); hell = 1.0; }
          gl_FragColor = vec4(mix(vFarbe, vec3(0.026, 0.023, 0.032), rand * 0.85), drin * vArt.y * hell);
          #include <colorspace_fragment>
        }`,
    });
    this.netz = new InstancedMesh(form, stoff, hoechstens);
    this.netz.name = ueberAllem ? 'ringe-oben' : 'ringe-boden';
    this.netz.instanceMatrix.setUsage(DynamicDrawUsage);
    this.netz.frustumCulled = false;
    this.netz.renderOrder = ueberAllem ? 6 : -1;
    // Legt die Farben an, bevor der Stoff zum ersten Mal übersetzt wird.
    this.netz.setColorAt(0, this.farbe);
    this.netz.visible = false;
  }

  beginne(): void { this.zahl = 0; }
  ring(r: Ringbild): void {
    if (this.zahl >= this.hoechstens || r.deckung <= 0.01 || r.radius <= 0) return;
    const i = this.zahl++;
    if (r.wand) this.m.makeBasis(this.quer.set(r.wand.z, 0, -r.wand.x), this.vorn.set(r.wand.x, 0, r.wand.z), UNTEN).scale(this.gross.set(r.radius, 1, r.radius));
    else this.m.makeScale(r.radius, 1, r.radius);
    this.netz.setMatrixAt(i, this.m.setPosition(r.x, r.y, r.z));
    this.netz.setColorAt(i, this.farbe.set(r.farbe));
    this.art.setXYZ(i, r.dick, r.deckung, r.striche ? r.striche + Math.min(0.99, (((r.anteil ?? 0) % 1) + 1) % 1) : r.anteil ?? 1);
  }
  fertig(): void {
    this.netz.count = this.zahl;
    this.netz.visible = this.zahl > 0;
    if (this.zahl === 0) return;
    this.netz.instanceMatrix.needsUpdate = this.netz.instanceColor!.needsUpdate = this.art.needsUpdate = true;
  }
  entsorgen(): void { this.netz.geometry.dispose(); (this.netz.material as ShaderMaterial).dispose(); this.netz.dispose(); }
}

// ---------------------------------------------------------------- Staub und Splitter

interface Stueck { t: number; dauer: number; ort: Vector3; weg: Vector3; gross: number; dreh: number; wirbel: number; achse: Vector3; form: Vector3 }
const leer = (): Stueck => ({ t: 1, dauer: 1, ort: new Vector3(), weg: new Vector3(), gross: 1, dreh: 0, wirbel: 0, achse: new Vector3(0, 1, 0), form: new Vector3(1, 1, 1) });

/** Aus welchem Papier ein Ding war: Daraus sind auch seine Splitter. */
const SPLITTER: Record<DingArt, readonly string[]> = {
  bank: [FARBE.holz, FARBE.holzTief, FARBE.blaugrau], hocker: [FARBE.holz, FARBE.holzTief, FARBE.senf], tablett: [FARBE.blaugrau, FARBE.holzTief, FARBE.creme],
  schachtel: [FARBE.terrakotta, FARBE.creme, FARBE.pappeHell], stiefel: [FARBE.senf, FARBE.tinte, FARBE.creme], pantoffel: [FARBE.pflaume, FARBE.creme, FARBE.holz],
  topf: [FARBE.terrakotta, FARBE.tinte, FARBE.blaugrau], tasche: [FARBE.pflaume, FARBE.holzTief, FARBE.senf], korb: [FARBE.band, FARBE.holz, FARBE.creme],
  buch: [FARBE.papier, FARBE.weiss, FARBE.pflaume], socke: [FARBE.blaugrau, FARBE.terrakotta, FARBE.creme], muetze: [FARBE.senf, FARBE.pflaume, FARBE.creme],
  klorolle: [FARBE.weiss, FARBE.papier, FARBE.pappe], karton: [FARBE.pappe, FARBE.pappeHell, FARBE.band], schuh: [FARBE.terrakotta, FARBE.creme, FARBE.pflaume],
  tasse: [FARBE.blaugrau, FARBE.creme, FARBE.weiss], kissen: [FARBE.senf, FARBE.creme, FARBE.weiss], busch: [FARBE.laub, FARBE.laubTief, FARBE.blattgruen],
  papier: [FARBE.papier, FARBE.weiss, FARBE.creme], zeitung: [FARBE.papier, FARBE.creme, FARBE.weiss],
};

/** So viele Fetzen lösen sich, wenn jemand hineinspringt. */
const GERASCHEL: Partial<Record<DingArt, number>> = { busch: 9, papier: 7, zeitung: 3, kissen: 3, korb: 3, klorolle: 4, schachtel: 2 };

/** Ein Schlag: wo, wie weit seine Welle reicht, und was dabei zu Bruch ging. */
export interface Einschlag { ort: Punkt3; umkreis: number; bruch: readonly DingArt[] }

export interface Wirkungsmodell extends Modell {
  einschlag(e: Einschlag): void;
  /** Ein Fuß oder ein schweres Möbel setzt auf. `staerke` 0 bis 1. `klein`: So viel kleiner sind die Wölkchen, wenn die Kamera dicht davor steht. */
  staub(ort: Punkt3, staerke: number, klein?: number): void;
  /** Jemand schlüpft hier in ein Ding dieser Art oder heraus: Aus dem Busch fliegen Blätter, aus dem Haufen Papier. Von Möbeln löst sich nichts. */
  geraschel(ort: Punkt, art: DingArt): void;
  /** Funken, Wassertropfen oder Scherben in diesen Farben. `wucht`: 1 = wie bei einem Faustschlag. */
  spritzt(ort: Punkt3, was: { zahl: number; farben: readonly string[]; wucht: number; gross: number }): void;
  /** Alles Laufende vergessen, etwa beim Beginn einer Runde. */
  neu(): void;
}

/** Eigene Zufallsfolge: Proben zeigen so jedes Mal dieselbe Wolke. */
function zufallsfolge(start: number): (a?: number, b?: number) => number {
  let s = start;
  return (a = 0, b = 1) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return a + ((b - a) * s) / 4294967296; };
}

const WELLE = { dauer: 0.5, zweite: 0.09 } as const;

export function baueWirkung({ guete }: Bauart): Wirkungsmodell {
  const fein = guete === 'hoch', WOLKEN = fein ? 64 : 36, STUECKE = fein ? 56 : 30;
  const gruppe = new Group(), zufall = zufallsfolge(977);
  gruppe.name = 'wirkung';

  const stoffWolke = new ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec2 vOrt; varying vec3 vFarbe; varying float vTief;
      void main() {
        vec4 mitte = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float gross = length(instanceMatrix[0].xyz);
        vOrt = position.xy; vFarbe = instanceColor;
        mitte.xy += position.xy * gross;
        gl_Position = projectionMatrix * mitte;
        // So weit rückt der Tintenrand nach hinten, umgerechnet in Tiefe des Bilds.
        vec4 fern = projectionMatrix * (mitte - vec4(0.0, 0.0, gross * 1.8, 0.0));
        vTief = (fern.z / fern.w - gl_Position.z / gl_Position.w) * 0.5;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vOrt; varying vec3 vFarbe; varying float vTief;
      void main() {
        float r = length(vOrt);
        if (r > 1.0) discard;
        // Überall gleich dünn, wie die Linien am Haus; an kleinen Wölkchen entsprechend schmaler.
        float rand = step(1.0 - clamp(2.0 * fwidth(r), 0.03, 0.2), r);
        // Unten ein Schattenbogen, sonst wären es Pappscheiben.
        float schatten = step(0.62, length(vOrt - vec2(-0.2, 0.3)) * 0.85);
        gl_FragColor = vec4(mix(vFarbe * mix(1.0, 0.72, schatten), vec3(0.026, 0.023, 0.032), rand), 1.0);
        gl_FragDepth = clamp(gl_FragCoord.z + rand * vTief, 0.0, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const wolken = new InstancedMesh(new PlaneGeometry(2, 2), stoffWolke, WOLKEN);
  const stoffSplitter = new MeshToonMaterial();
  const splitter = new InstancedMesh(new BoxGeometry(1, 1, 1), stoffSplitter, STUECKE);
  const farbe = new Color();
  for (const n of [wolken, splitter]) {
    n.instanceMatrix.setUsage(DynamicDrawUsage);
    n.frustumCulled = false;
    n.setColorAt(0, farbe);
    n.visible = false;
    gruppe.add(n);
  }
  const boden = new Ringe(6, false);
  gruppe.add(boden.netz);

  const staubt = Array.from({ length: WOLKEN }, leer), fliegt = Array.from({ length: STUECKE }, leer);
  let naechsteWolke = 0, naechstesStueck = 0;
  const wellen: { t: number; ort: Punkt3; umkreis: number }[] = [];
  const m = new Matrix4(), q = new Quaternion(), v = new Vector3();

  function wolke(ort: Punkt3, winkel: number, abstand: number, tempo: number, hoch: number, gross: number, dauer: number, ton: string): void {
    const i = naechsteWolke++ % WOLKEN, s = staubt[i]!;
    Object.assign(s, { t: 0, dauer, gross });
    s.ort.set(ort.x + Math.sin(winkel) * abstand, ort.y + gross * 0.35, ort.z + Math.cos(winkel) * abstand);
    s.weg.set(Math.sin(winkel) * tempo, hoch, Math.cos(winkel) * tempo);
    wolken.setColorAt(i, farbe.set(ton));
    wolken.instanceColor!.needsUpdate = true;
  }
  /** `wucht`: 1 = ein Faustschlag. */
  function stueck(ort: Punkt3, ton: string, gross: number, wucht = 1): void {
    const i = naechstesStueck++ % STUECKE, s = fliegt[i]!, w = zufall(0, Math.PI * 2), weit = zufall(2, 8) * wucht;
    Object.assign(s, { t: 0, dauer: zufall(0.9, 1.5), gross: 1, dreh: zufall(0, 6), wirbel: zufall(-14, 14) });
    s.ort.set(ort.x + Math.sin(w) * 0.5, ort.y + zufall(0.2, 1.4), ort.z + Math.cos(w) * 0.5);
    s.weg.set(Math.sin(w) * weit, zufall(3.5, 9) * Math.sqrt(wucht), Math.cos(w) * weit);
    s.achse.set(zufall(-1, 1), zufall(-1, 1), zufall(-1, 1)).normalize();
    // Flache, eckige Fetzen: So bricht Pappe.
    s.form.set(gross * zufall(0.5, 1.4), gross * 0.14, gross * zufall(0.3, 0.9));
    splitter.setColorAt(i, farbe.set(ton));
    splitter.instanceColor!.needsUpdate = true;
  }

  function stelleStaub(dt: number): void {
    let da = false;
    staubt.forEach((s, i) => {
      if (s.t >= 1) { wolken.setMatrixAt(i, m.makeScale(0, 0, 0)); return; }
      s.t = Math.min(1, s.t + dt / s.dauer);
      s.weg.multiplyScalar(Math.exp(-5.5 * dt));
      s.ort.addScaledVector(s.weg, dt);
      s.ort.y += 0.5 * dt;
      // Platzt auf und schrumpft weg, statt blass zu werden: Durchsichtiges müsste sortiert werden.
      const r = s.gross * Math.min(1, 0.35 + s.t * 5) * Math.sqrt(1 - s.t ** 3) * (1 - 0.35 * s.t);
      wolken.setMatrixAt(i, m.makeScale(r, r, r).setPosition(s.ort));
      da = true;
    });
    wolken.visible = da;
    wolken.instanceMatrix.needsUpdate = true;
  }
  function stelleSplitter(dt: number): void {
    let da = false;
    fliegt.forEach((s, i) => {
      if (s.t >= 1) { splitter.setMatrixAt(i, m.makeScale(0, 0, 0)); return; }
      s.t = Math.min(1, s.t + dt / s.dauer);
      s.weg.y -= FALLEN * dt;
      s.ort.addScaledVector(s.weg, dt);
      s.dreh += s.wirbel * dt;
      if (s.ort.y < 0.08 && s.weg.y < 0) {
        s.ort.y = 0.08;
        s.weg.set(s.weg.x * 0.45, -s.weg.y * 0.3, s.weg.z * 0.45);
        s.wirbel *= 0.4;
      }
      const weg = s.t > 0.75 ? 1 - (s.t - 0.75) / 0.25 : 1;
      q.setFromAxisAngle(s.achse, s.dreh);
      splitter.setMatrixAt(i, m.compose(s.ort, q, v.copy(s.form).multiplyScalar(weg)));
      da = true;
    });
    splitter.visible = da;
    splitter.instanceMatrix.needsUpdate = true;
  }
  function stelleWellen(dt: number): void {
    boden.beginne();
    for (let i = wellen.length - 1; i >= 0; i--) {
      const w = wellen[i]!;
      w.t += dt;
      if (w.t >= WELLE.dauer + WELLE.zweite) { wellen.splice(i, 1); continue; }
      // Vorn der kräftige Ring, dicht dahinter ein dünner. Beide schießen los und bremsen am Rand: Der zeigt, wen es trifft.
      for (const [spaeter, dick, deckung] of [[0, 0.16, 0.95], [WELLE.zweite, 0.05, 0.8]] as const) {
        const t = (w.t - spaeter) / WELLE.dauer;
        if (t <= 0 || t >= 1) continue;
        const { x, y, z } = w.ort;
        boden.ring({ x, y: y + 0.07, z, radius: Math.max(0.5, w.umkreis * (1 - (1 - t) ** 3)), dick: dick * (1 - 0.6 * t), farbe: FARBE.weiss, deckung: deckung * (1 - t ** 3) });
      }
    }
    boden.fertig();
  }

  return {
    gruppe,
    einschlag({ ort, umkreis, bruch }) {
      wellen.push({ t: 0, ort: { ...ort }, umkreis });
      const n = fein ? 22 : 13;
      // Ein Kranz, der nach außen rollt, und eine kurze Säule in der Mitte.
      for (let i = 0; i < n; i++) wolke(ort, ((i + zufall(-0.3, 0.3)) / n) * Math.PI * 2, 1.2, zufall(9, 15), zufall(0.4, 1.6), zufall(0.45, 0.95), zufall(0.55, 0.95), i % 3 ? FARBE.papier : FARBE.creme);
      for (let i = 0; i < (fein ? 8 : 5); i++) wolke(ort, zufall(0, 6.3), zufall(0.2, 1), zufall(1, 3), zufall(5, 11), zufall(0.5, 0.9), zufall(0.5, 0.8), FARBE.creme);
      const arten = bruch.length ? bruch : null, zahl = arten ? Math.min(STUECKE, 14 * arten.length + 6) : 8;
      for (let i = 0; i < zahl; i++) {
        // Ging nichts zu Bruch, springen ein paar Dielensplitter hoch.
        const toene = arten ? SPLITTER[arten[i % arten.length]!] : [FARBE.holz, FARBE.holzTief];
        stueck(ort, toene[Math.floor(zufall(0, toene.length))]!, arten ? zufall(0.3, 0.75) : zufall(0.16, 0.34));
      }
    },
    geraschel({ x, z }, art) {
      const toene = SPLITTER[art], n = Math.round((GERASCHEL[art] ?? 0) * (fein ? 1 : 0.6));
      for (let i = 0; i < n; i++) stueck({ x, y: 0.5, z }, toene[i % toene.length]!, zufall(0.14, 0.26), 0.3);
    },
    spritzt(ort, { zahl, farben, wucht, gross }) {
      for (let i = 0, n = Math.round(zahl * (fein ? 1 : 0.6)); i < n; i++) stueck({ x: ort.x, y: Math.max(0, ort.y - 0.7), z: ort.z }, farben[i % farben.length]!, gross * zufall(0.8, 1.3), wucht);
    },
    staub(ort, staerke, klein = 1) {
      const n = Math.round((fein ? 8 : 5) * (0.5 + 0.5 * staerke));
      for (let i = 0; i < n; i++) wolke(ort, ((i + zufall(-0.3, 0.3)) / n) * Math.PI * 2, (1.2 + 0.4 * staerke) * klein, zufall(4, 7) * (0.6 + 0.5 * staerke) * klein, zufall(0.3, 0.9), zufall(0.32, 0.6) * (0.7 + 0.5 * staerke) * klein, zufall(0.45, 0.75), i % 3 ? FARBE.papier : FARBE.creme);
    },
    neu() {
      wellen.length = 0;
      for (const s of [...staubt, ...fliegt]) s.t = 1;
    },
    aktualisieren(dt) { stelleStaub(dt); stelleSplitter(dt); stelleWellen(dt); },
    entsorgen() {
      for (const n of [wolken, splitter]) { n.geometry.dispose(); n.dispose(); }
      stoffWolke.dispose();
      stoffSplitter.dispose();
      boden.entsorgen();
      gruppe.removeFromParent();
      gruppe.clear();
    },
  };
}
