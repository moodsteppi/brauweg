// Grasbüschel und Beetblumen für rasen.ts: einzelne Halme und Blüten als Geometrie statt ausgeschnittener Bildkarten.
// Karten sahen aus der Nähe wie Papierschnipsel aus, und ihre Rückseiten waren schwarz (three dreht die Normale der Rückseite um,
// sie zeigte dann in den Boden). Gesetzt werden sie weiter von rasen.ts: gleiche Plätze, gleiche Anzahl, je ein Zeichenaufruf.
// Kein discard im Shader: das spart die Bildpunkte, die die zusätzlichen Dreiecke kosten.
import * as THREE from 'three';

/** Mittellinie in position, Breite getrennt in quer: der Shader macht ferne Halme breiter, sonst flimmern sie unter einem Bildpunkt */
class Halme {
  p: number[] = []; q: number[] = []; n: number[] = []; f: number[] = []; ix: number[] = []; private s: number;
  constructor(saat: number) { this.s = saat; }
  z() { return (this.s = (this.s * 16807) % 2147483647) / 2147483647; }
  punkt(x: number, y: number, z: number, qx: number, qz: number, nx: number, nz: number, farbe: number[], bluete = 0) { this.p.push(x, y, z); this.q.push(qx, qz, bluete); const l = Math.hypot(nx, 1, nz); this.n.push(nx / l, 1 / l, nz / l); this.f.push(...farbe); return this.p.length / 3 - 1; }
  /** ein Halm aus zwei Dreiecken: schmal am Fuß, am breitesten im Knick, spitz am Ende */
  halm(x: number, z: number, w: number, weit: number, hoch: number, breit: number, unten: number[], mitte: number[], oben: number[], eigen = 0) {
    const c = Math.cos(w), s = Math.sin(w), t = 0.42 + this.z() * 0.12, qx = -s * breit, qz = c * breit, nx = c * 0.35, nz = s * 0.35, mx = x + c * weit * 0.28, mz = z + s * weit * 0.28;
    const a = this.punkt(x, 0, z, 0, 0, nx, nz, unten, eigen), b = this.punkt(mx, hoch * (t + 0.16), mz, qx, qz, nx - s * 0.3, nz + c * 0.3, mitte, eigen), d = this.punkt(mx, hoch * (t + 0.16), mz, -qx, -qz, nx + s * 0.3, nz - c * 0.3, mitte, eigen), e = this.punkt(x + c * weit, hoch, z + s * weit, 0, 0, nx, nz, oben, eigen);
    this.ix.push(a, b, d, b, e, d);
  }
  fertig(alle = 0) { if (alle) for (let i = 2; i < this.q.length; i += 3) this.q[i] = this.q[i] < 0 ? 0 : alle; // 1: Instanzfarbe auf alles statt nur auf Blüten, 2: dazu in der Ferne weg; eigen -1: nur die Helligkeit
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('quer', new THREE.Float32BufferAttribute(this.q, 3)); g.setAttribute('farbe', new THREE.Float32BufferAttribute(this.f, 3)); g.setIndex(this.ix); return g; }
}

/** Büschel: Halme aus einem engen Fuß nach außen gebogen, einzelne lange und einzelne trockene. Die Fassung „nah“ kommt nur dicht an
 *  der Kamera dazu (rasen.ts, dicht): kurze Halme zwischen den Büscheln, die bis 12 m im Shader auf null schrumpfen */
export function bueschelHalme(handy: boolean, nah = false): THREE.BufferGeometry {
  const h = new Halme(nah ? 53 : 17), zahl = nah ? 20 : handy ? 8 : 10;
  for (let i = 0; i < zahl; i++) {
    const w = i * 2.39996 + h.z() * 0.6, r = nah ? 0.05 + h.z() * 0.26 : 0.015 + h.z() * 0.09, lang = !nah && i % 5 === 0, hoch = (lang ? 0.4 : 0.2 + h.z() * 0.14), t = 0.8 + h.z() * 0.4, trocken = !nah && i % 6 === 4;
    const oben = trocken ? [0.4, 0.33, 0.15] : [0.215 * t, 0.33 * t, 0.085 * t], mitte = trocken ? [0.3, 0.27, 0.1] : [0.12 * t, 0.205 * t, 0.05 * t];
    h.halm(Math.cos(w) * r, Math.sin(w) * r, w + (h.z() - 0.5) * 0.9, 0.06 + h.z() * 0.17, hoch, (handy ? 0.0065 : 0.0048) * (0.8 + h.z() * 0.5), [0.045, 0.065, 0.02], mitte, oben, trocken ? -1 : 0); // Strohhalme behalten ihren Ton, sonst werden sie in trockenen Stellen lachsfarben
  }
  return h.fertig(nah ? 2 : 1);
}

/** Beetpflanze: einige Blüten auf Stielen in verschiedener Höhe, darunter Blätter. Die Farbe der Blüten kommt aus der Instanz */
export function blumenHalme(handy: boolean): THREE.BufferGeometry {
  const h = new Halme(29), blueten = handy ? 3 : 5;
  for (let i = 0; i < blueten; i++) {
    const w = i * 2.39996 + h.z(), r = 0.06 + h.z() * 0.24, hoch = 0.2 + h.z() * 0.2, x = Math.cos(w) * r, z = Math.sin(w) * r, gr = 0.032 + h.z() * 0.016, kx = (h.z() - 0.5) * 0.7, kz = (h.z() - 0.5) * 0.7, gruen = [0.07, 0.13, 0.035];
    const fx = x * 0.75, fz = z * 0.75, a = h.punkt(fx, 0, fz, 0.0035, 0, 0, 0, [0.04, 0.07, 0.02]), b = h.punkt(fx, 0, fz, -0.0035, 0, 0, 0, [0.04, 0.07, 0.02]), c = h.punkt(x, hoch, z, 0, 0, 0, 0, gruen); h.ix.push(a, b, c);
    // fünf Blütenblätter als Stern in einer flachen Schale; die Mitte ist gelb und läuft nach außen aus
    const m = h.punkt(x, hoch + 0.002, z, 0, 0, kx, kz, [0.75, 0.5, 0.06]), o = h.p.length / 3;
    for (let k = 0; k < 10; k++) { const v = (k / 10) * 6.2832 + i, rr = gr * (k % 2 ? 0.7 : 1), px = Math.cos(v) * rr, pz = Math.sin(v) * rr, hell = k % 2 ? 0.6 : 1; h.punkt(x + px, hoch + 0.002 + rr * 0.35 - px * kx - pz * kz, z + pz, 0, 0, kx + Math.cos(v) * 0.25, kz + Math.sin(v) * 0.25, [hell, hell, hell], 1); }
    for (let k = 0; k < 10; k++) h.ix.push(m, o + ((k + 1) % 10), o + k);
  }
  for (let i = 0; i < (handy ? 5 : 9); i++) { const w = i * 2.39996 + 1, r = 0.03 + h.z() * 0.2, t = 0.75 + h.z() * 0.5; h.halm(Math.cos(w) * r, Math.sin(w) * r, w + h.z(), 0.07 + h.z() * 0.1, 0.09 + h.z() * 0.14, 0.011 + h.z() * 0.006, [0.03, 0.055, 0.018], [0.075 * t, 0.15 * t, 0.04 * t], [0.12 * t, 0.21 * t, 0.055 * t]); }
  return h.fertig();
}

/** höchste Halmspitze (m) und Höhe ab 8 m Kameraabstand für Gras und für Beete: Obergrenzen im Shader. Das Gras darf niemanden verstecken */
export const GRAS_HOCH = 0.35, FERN_HOCH = 0.03, BEET_FERN = 0.1;
/** Höhe von Büschel und Beetpflanze bei Maßstab 1 */
export const FORM_HOCH = 0.4;

/** Höhengrenze und Böen in einen Vertexshader einbauen (Halme hier, Kräuterkarten in rasen.ts). Böen laufen als Wellen in fester Richtung über
 *  die Fläche (Verschiebung aus der Welt in die gedrehte Instanz zurückgerechnet), der Kamm wird etwas heller (wHell). Wind drückt nur
 *  nieder, er hebt nie über die Grenze. */
export function wuchsEinbauen(sh: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }, wind: { value: number }, formHoch: number, fern = FERN_HOCH, halme = '') {
  sh.uniforms.uWind = wind; sh.uniforms.uFern = { value: fern };
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind, uFern;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
  float wHell, wStauch;
  { vec3 fuss = instanceMatrix[3].xyz, auge = cameraPosition - fuss; float lang = length(instanceMatrix[1].xyz), hoch = lang * ${formHoch.toFixed(4)}, k = position.y / ${formHoch.toFixed(4)}, ab = length(auge.xz), d = length(auge);
    ${halme}
    float steil = dot(auge, instanceMatrix[1].xyz) / (lang * max(d, 0.1)); // Blick auf die Fläche: 0 streifend, 1 senkrecht
    float grenze = max(mix(${GRAS_HOCH.toFixed(2)}, uFern, smoothstep(2.5, 8.0, ab)), min(${GRAS_HOCH.toFixed(2)}, 0.55 * steil - 0.09)); // am Hang schaut man steiler drauf: dort darf es höher bleiben
    float stauch = min(1.0, grenze / max(hoch, 0.001)) * mix(0.3, 1.0, smoothstep(0.6, 1.5, ab)); // direkt vor der Linse niedrig
    wStauch = stauch;
    float welle = sin(dot(fuss.xz, vec2(0.33, 0.2)) - uWind * 1.45 + 1.4 * sin(dot(fuss.xz, vec2(-0.06, 0.1)) + uWind * 0.21));
    float boe = smoothstep(-0.1, 1.0, welle), zittern = sin(uWind * 5.3 + fuss.x * 3.1 + fuss.z * 2.3 + position.x * 9.0);
    float weg = k * k * hoch * stauch * (0.08 + 0.5 * boe + 0.05 * zittern);
    vec3 richt = vec3(0.86, 0.0, 0.51);
    transformed.x += weg * dot(instanceMatrix[0].xyz, richt) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
    transformed.z += weg * dot(instanceMatrix[2].xyz, richt) / dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz);
    transformed.y *= stauch * (1.0 - 0.16 * boe * k);
    wHell = (0.94 + 0.24 * boe * k) * (1.0 + 0.3 * (1.0 - stauch) * (1.0 - k)); } // gestauchte Büschel: der dunkle Fuß sähe sonst wie ein Strich aus`);
}

/** ein Programm für Büschel und Beete; Beete (beet) bleiben in der Ferne höher, damit die Blüten nicht verschwinden */
export function halmStoff(wind: { value: number }, beet = false): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.01 }); // alphaTest nur als Zeichen für grafik/nachbild.ts, siehe stoff.ts
  m.onBeforeCompile = (sh) => {
    wuchsEinbauen(sh, wind, FORM_HOCH, beet ? BEET_FERN : FERN_HOCH, 'transformed.xz += quer.xy * (1.0 + d * 0.17); if (quer.z > 1.5) transformed *= 1.0 - smoothstep(7.5, 12.0, d);');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 quer, farbe; varying vec3 vHalm;')
      .replace('#include <project_vertex>', `vHalm = farbe * wHell;
  #ifdef USE_INSTANCING_COLOR
  vHalm *= mix(vec3(dot(instanceColor, vec3(0.3333))), instanceColor, min(quer.z, 1.0));
  #endif
  #include <project_vertex>`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHalm;').replace('#include <color_fragment>', 'diffuseColor.rgb = vHalm;').replace('#include <alphatest_fragment>', '')
      // Rückseiten nicht umdrehen: Halme sind so dünn, dass beide Seiten gleich hell sind
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'grashalme';
  return m;
}
