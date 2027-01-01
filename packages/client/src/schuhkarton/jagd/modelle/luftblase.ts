/**
 * Die Luftblase um den Kopf: Wer durch die Wasserhaut ins Aquarium geht, dem ploppt sie auf, und deshalb ertrinkt niemand. Sie wackelt, hat zwei Lichtpunkte und lässt kleine Bläschen
 * steigen. Draußen platzt sie mit ein paar Tropfen, und danach tropft man noch eine Weile.
 *
 * Nur im Bild. Gezeichnet wird mit zwei Aufrufen für alle zusammen: einer für die Blasen, einer für Bläschen und Tropfen. Wie beim Glashelm (modelle/mensch/kuppel.ts) sieht man fast nur
 * den Rand: Das Gesicht darin bleibt frei.
 */
import { DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial, SphereGeometry, Vector3, type BufferGeometry } from 'three';

import { WASSERSPIEGEL } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import type { SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

import { klemme, mische, stufe, wuerfel } from '../../modelle/mensch/rechnen';

/** Je Figur, vom Kopf aus: wie weit die Mitte darüber und davor liegt und wie groß sie ist (m). Hüte, Hörner und Haare sitzen mit darin; was lang herunterhängt, darf hinausschauen. */
export const BLASENMASS: Readonly<Record<SkinId, readonly [hoch: number, vorn: number, radius: number]>> = {
  0: [0.07, 0.02, 0.31], 1: [0.08, 0, 0.315], 2: [0.08, -0.07, 0.345], 3: [0.04, -0.06, 0.335], 4: [0.06, -0.06, 0.305], 5: [0.05, 0.04, 0.3], 6: [0.06, -0.02, 0.29],
  7: [0.13, -0.03, 0.345], 8: [0.01, 0, 0.3], 9: [0.01, 0.04, 0.28], 10: [0.01, 0.03, 0.3], 11: [0.06, 0, 0.365], 12: [0.11, 0.01, 0.345], 13: [0.02, 0.01, 0.205],
};
/** Sekunden: So lange ploppt sie auf, so lange platzt sie, und so lange tropft man danach. */
export const BLASE = { plopp: 0.5, platzt: 0.16, tropft: 2.8 } as const;
/** Wie groß sie so lange nach dem Eintauchen ist: Sie schießt über das Ziel hinaus und federt sich ein. */
export const ploppt = (t: number): number => (t >= BLASE.plopp * 2 ? 1 : 1 - Math.exp(-t * 8.5) * Math.cos(t * 17));

const KOEPFE = 8, KUGELN = 72;
/** Steigt so schnell (m/s), lebt höchstens so lange (s), und im Schnitt kommt alle so viele Sekunden eine. */
const PERLE = { steigt: 1.15, lebt: 2.4, alle: 0.42 } as const;
const TROPFEN = { faellt: 11, lebt: 1.1, alle: 0.13 } as const;

function stoff(uUhr: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uUhr },
    vertexShader: /* glsl */ `
      attribute vec4 aArt; // Takt, wie sehr sie zittert, Deckkraft, 1 = Wassertropfen
      uniform float uUhr;
      varying vec3 vNormale; varying vec3 vBlick; varying vec2 vArt;
      void main() {
        vec3 p = position;
        float t = uUhr * 3.1 + aArt.x * 6.283;
        // Zwei träge Wellen laufen um sie herum: eine dellt sie ein, eine zieht sie in die Länge.
        float delle = sin(p.y * 3.4 + t) * 0.5 + sin(p.x * 2.9 - p.z * 2.3 + t * 1.31) * 0.5;
        p *= 1.0 + aArt.y * delle;
        p.y *= 1.0 + aArt.y * 0.8 * sin(t * 0.83);
        vec4 ort = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        vNormale = normalize(normalMatrix * mat3(instanceMatrix) * normal); vBlick = -ort.xyz; vArt = aArt.zw;
        gl_Position = projectionMatrix * ort;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vNormale; varying vec3 vBlick; varying vec2 vArt;
      void main() {
        vec3 n = normalize(vNormale);
        float rand = 1.0 - max(dot(n, normalize(vBlick)), 0.0);
        // Innen klar, am Rand erst milchig, dann ein heller Saum und ganz außen die Tinte: So liest man sie vor hellem Kies wie vor dunklem Wasser.
        float milch = smoothstep(0.45, 0.8, rand), saum = smoothstep(0.5, 0.62, rand) * (1.0 - smoothstep(0.72, 0.8, rand)), tinte = smoothstep(0.74, 0.84, rand);
        float licht = smoothstep(0.972, 0.98, dot(n, normalize(vec3(-0.52, 0.56, 0.64)))) + smoothstep(0.992, 0.996, dot(n, normalize(vec3(-0.68, 0.28, 0.68)))) + 0.55 * smoothstep(0.985, 0.992, dot(n, normalize(vec3(0.56, -0.5, 0.66))));
        licht = min(1.0, licht);
        vec3 farbe = mix(mix(mix(vec3(0.62, 0.9, 0.97), vec3(0.95, 1.0, 1.0), saum), vec3(0.09, 0.29, 0.42), tinte), vec3(1.0), licht);
        float deckt = max(0.04 + 0.2 * milch + 0.5 * saum + 0.5 * tinte, licht * 0.92);
        // Ein Tropfen ist voll Wasser, nicht voll Luft.
        vec3 nass = mix(mix(vec3(0.36, 0.72, 0.9), vec3(0.09, 0.29, 0.42), tinte), vec3(1.0), licht);
        gl_FragColor = vec4(mix(farbe, nass, vArt.y), mix(deckt, 0.9, vArt.y) * vArt.x);
        #include <colorspace_fragment>
      }`,
  });
}

interface Kopf {
  drin: boolean;
  /** Sekunden seit dem letzten Wechsel. */
  seit: number;
  /** Bis zur nächsten Perle oder zum nächsten Tropfen. */
  bis: number;
  takt: number;
  gesehen: boolean;
}
interface Kugel { ort: Vector3; tempo: Vector3; r: number; alter: number; lebt: number; nass: boolean; takt: number; boden: number }

export interface Blasenlage {
  id: number;
  skin: SkinId;
  /** Wo die Figur steht, und wo ihr Kopf darin ist. */
  figur: Matrix4;
  kopf: Matrix4;
  /** Ist sie im Aquarium? */
  drin: boolean;
}

export class Luftblasen {
  readonly gruppe = new Group();
  private readonly uhr = { value: 0 };
  private readonly stoff = stoff(this.uhr);
  private readonly blasen = this.netz(new SphereGeometry(1, 22, 14), KOEPFE);
  private readonly kugeln = this.netz(new SphereGeometry(1, 8, 6), KUGELN);
  private readonly koepfe = new Map<number, Kopf>();
  private readonly fliegt: Kugel[] = [];
  private zahl = 0;
  private dt = 0;
  private wurf = 0;
  private readonly m = new Matrix4();
  private readonly mitte = new Vector3();
  private readonly hoch = new Vector3();

  /** `beiWechsel`: Eben ploppte eine auf, oder sie platzte. */
  constructor(private readonly beiWechsel?: (id: number, hinein: boolean, ort: Vector3) => void) { this.gruppe.name = 'luftblasen'; }

  private netz(form: BufferGeometry, zahl: number): InstancedMesh {
    const n = new InstancedMesh(form, this.stoff, zahl), art = new InstancedBufferAttribute(new Float32Array(zahl * 4), 4);
    for (const a of [art, n.instanceMatrix]) a.setUsage(DynamicDrawUsage);
    form.setAttribute('aArt', art);
    n.count = 0; n.visible = false; n.frustumCulled = false;
    // Nach dem Wasser: Sonst läge dessen Schleier über dem Gesicht und der Rand verschwände darin.
    n.renderOrder = 6;
    this.gruppe.add(n);
    return n;
  }
  private zufall(): number { return wuerfel(++this.wurf); }

  beginne(dt: number): void {
    this.dt = dt; this.zahl = 0; this.uhr.value += dt;
    for (const k of this.koepfe.values()) k.gesehen = false;
  }

  setze({ id, skin, figur, kopf, drin }: Blasenlage): void {
    const [hoch, vorn, r] = BLASENMASS[skin], { m, mitte } = this;
    let k = this.koepfe.get(id);
    // Wer beim ersten Mal schon drin ist, hat sie längst: Nach einem Schnitt soll nichts aufploppen.
    if (!k) { k = { drin, seit: 99, bis: 0.2, takt: wuerfel(id + 3), gesehen: true }; this.koepfe.set(id, k); }
    k.gesehen = true;
    k.seit += this.dt;
    mitte.set(0, hoch, vorn).applyMatrix4(m.multiplyMatrices(figur, kopf));
    if (k.drin !== drin) {
      k.drin = drin; k.seit = 0; k.bis = 0;
      for (let i = 0; i < (drin ? 9 : 12); i++) this.wirf(mitte, r, !drin, figur.elements[13]!, drin ? 1.2 : 2.3);
      this.beiWechsel?.(id, drin, mitte);
    }
    k.bis -= this.dt;
    if (drin && k.bis <= 0) { k.bis = PERLE.alle * (0.4 + 1.2 * this.zufall()); this.wirf(mitte, r, false, 0, 0.25); }
    if (!drin && k.seit < BLASE.tropft && k.bis <= 0) {
      k.bis = TROPFEN.alle * (1 + 3 * (k.seit / BLASE.tropft));
      // Es tropft von überall, nicht nur vom Kopf.
      this.hoch.copy(mitte).y -= 0.55 * this.zufall() * Math.max(0, mitte.y - figur.elements[13]!);
      this.wirf(this.hoch, r * 0.7, true, figur.elements[13]!, 0.15);
    }
    if (this.zahl >= KOEPFE || (!drin && k.seit >= BLASE.platzt)) return;
    const u = drin ? 1 : klemme(k.seit / BLASE.platzt, 0, 1), weit = drin ? Math.max(0.01, ploppt(k.seit)) : 1 + 0.28 * u;
    this.trage(this.blasen, this.zahl++, mitte, r * weit, k.takt, drin ? 0.018 + 0.07 * Math.exp(-k.seit * 2.2) : 0.1, 1 - u * (drin ? 0 : 1), 0);
  }
  private trage(n: InstancedMesh, i: number, ort: Vector3, r: number, takt: number, zittert: number, deckt: number, nass: number): void {
    n.setMatrixAt(i, this.m.makeScale(r, r, r).setPosition(ort));
    (n.geometry.getAttribute('aArt') as InstancedBufferAttribute).setXYZW(i, takt, zittert, deckt, nass);
  }
  /** Von der Hülle aus in eine zufällige Richtung. */
  private wirf(mitte: Vector3, r: number, nass: boolean, boden: number, kraft: number): void {
    if (this.fliegt.length >= KUGELN) return;
    const w = this.zufall() * 2 * Math.PI, h = this.zufall() * 1.6 - 0.6, q = Math.sqrt(Math.max(0, 1 - h * h)), hin = new Vector3(Math.cos(w) * q, h, Math.sin(w) * q);
    this.fliegt.push({ ort: hin.clone().multiplyScalar(r * 0.95).add(mitte), tempo: hin.multiplyScalar(kraft * (0.5 + this.zufall())), r: nass ? mische(0.014, 0.03, this.zufall()) : mische(0.028, 0.07, this.zufall() ** 2), alter: 0, lebt: nass ? TROPFEN.lebt : PERLE.lebt * (0.6 + 0.4 * this.zufall()), nass, takt: this.zufall(), boden });
  }

  fertig(): void {
    const { dt, fliegt } = this;
    for (const [id, k] of this.koepfe) if (!k.gesehen) this.koepfe.delete(id);
    for (let i = fliegt.length - 1; i >= 0; i--) {
      const f = fliegt[i]!;
      f.alter += dt;
      if (f.nass) f.tempo.y -= TROPFEN.faellt * dt;
      else {
        const b = 1 - Math.exp(-4 * dt);
        f.tempo.x += (0.16 * Math.sin(f.alter * 5 + f.takt * 9) - f.tempo.x) * b; f.tempo.z += (0.16 * Math.cos(f.alter * 4.3 + f.takt * 7) - f.tempo.z) * b; f.tempo.y += (PERLE.steigt * (0.7 + 9 * f.r) - f.tempo.y) * b;
      }
      f.ort.addScaledVector(f.tempo, dt);
      if (f.alter > f.lebt || (f.nass ? f.ort.y < f.boden + 0.01 : f.ort.y > WASSERSPIEGEL)) fliegt.splice(i, 1);
    }
    fliegt.forEach((f, i) => this.trage(this.kugeln, i, f.ort, f.r * stufe(0, 0.08, f.alter), f.takt, f.nass ? 0.1 : 0.06, 1 - stufe(f.lebt * 0.8, f.lebt, f.alter), f.nass ? 1 : 0));
    for (const [n, zahl] of [[this.blasen, this.zahl], [this.kugeln, fliegt.length]] as const) {
      n.count = zahl; n.visible = zahl > 0;
      if (zahl) { n.instanceMatrix.needsUpdate = true; n.geometry.getAttribute('aArt').needsUpdate = true; }
    }
  }
  entsorgen(): void { for (const n of [this.blasen, this.kugeln]) { n.geometry.dispose(); n.dispose(); } this.stoff.dispose(); this.gruppe.removeFromParent(); }
}
