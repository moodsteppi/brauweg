/**
 * Das Gelände: Kacheln (32 × 32 Felder) mit vier Detailstufen, Schürzen
 * gegen Risse und einem Splat-Stoff, der acht Bodenschichten weich mischt.
 * Solange keine gemalten Bodentexturen unter `/brosiedler/boden/<schicht>.webp`
 * liegen, malt der Shader jede Schicht selbst aus Farben und Rauschen.
 */

import * as THREE from 'three';

import {
  CHUNK,
  LOD_SCHRITTE,
  SCHICHTEN,
  baueKachel,
  detailstufe,
  feldRahmenJeGruppe,
  kachelZahl,
  kachelnVon,
  splatBereich,
  splatKarte,
  type KachelGitter,
  type SplatKarte,
} from './gelaende';
import { kugelSichtbar } from './instanzen';
import { patche, type Gemeinsam } from './shader';
import type { Bild, Teil } from './typen';
import type { Qualitaet, WeltDaten } from './welt';

/** Zwei Farben je Schicht (sRGB), gemischt über Rauschen — gilt, solange die gemalte Textur fehlt. */
const FARBEN: Record<string, [string, string]> = {
  gras: ['#86b24a', '#5f9838'],
  'gras-dunkel': ['#517f33', '#3b6a2c'],
  sand: ['#ecd7a2', '#d7bb84'],
  erde: ['#8f6a45', '#6e5034'],
  fels: ['#959084', '#6c675f'],
  feld: ['#7c5a39', '#c2a64c'],
  pflaster: ['#b3aa98', '#6f675b'],
  weg: ['#b58a5a', '#946c45'],
};

/** Kachelgröße der gemalten Texturen in Feldern. */
const KACHEL: Record<string, number> = { gras: 3, 'gras-dunkel': 3, sand: 4, erde: 3, fels: 4, feld: 2.5, pflaster: 1.6, weg: 2.5 };

const NAH: Record<Qualitaet, number> = { hoch: 1.5, mittel: 1.1, niedrig: 0.7 };

interface Kachel {
  kx: number;
  ky: number;
  mesh: THREE.Mesh;
  lods: (THREE.BufferGeometry | null)[];
  lod: number;
  mitte: THREE.Vector3;
  /** Alte Form, die bis zum Neubau stehen bleibt. */
  alt: THREE.BufferGeometry | null;
}

function texKopf(): string {
  return SCHICHTEN.map((_, i) => `#ifdef TEX_${i}\nuniform sampler2D uTex${i};\n#endif`).join('\n');
}

const FRAGMENT_KOPF = /* glsl */ `
uniform sampler2D uSplatA;
uniform sampler2D uSplatB;
uniform vec2 uWeltGroesse;
uniform vec3 uFarbe[16];
uniform float uKachel[8];
varying vec3 vNormW;
${texKopf()}
vec3 bBump(vec3 pos, vec3 n, float h, float st) {
  vec3 sx = dFdx(pos);
  vec3 sy = dFdy(pos);
  vec3 r1 = cross(sy, n);
  vec3 r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec2 dh = vec2(dFdx(h), dFdy(h)) * st;
  vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * n - grad);
}
float bLum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
// Gegen sichtbare Wiederholung: zweite Abtastung gedreht und anders skaliert, nach Rauschen eingeblendet.
vec3 bKachel(sampler2D t, vec2 p, float k, float mischung) {
  vec3 a = texture(t, p / k).rgb;
  #ifdef ZWEITE_ABTASTUNG
  vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * p / (k * 1.73) + 0.37;
  vec3 b = texture(t, q).rgb;
  a = mix(a, b, mischung);
  #endif
  return a;
}
`;

/** Ein Abschnitt je Schicht: gemalte Textur oder Farbe aus Rauschen. Setzt cI und hI. */
function schicht(i: number, ersatz: string): string {
  return `
if (w${i} > 0.002) {
  #ifdef TEX_${i}
  c${i} = bKachel(uTex${i}, bP, uKachel[${i}], bMisch);
  h${i} = bLum(c${i}) * 1.4 - 0.2;
  #else
  ${ersatz}
  #endif
}`;
}

const FRAGMENT_FARBE = /* glsl */ `
vec2 bP = vWelt.xz;
vec2 bUv = bP / uWeltGroesse;
vec4 wa = texture(uSplatA, bUv);
vec4 wb = texture(uSplatB, bUv);
float bDist = length(vWelt - cameraPosition);
float bDet = 1.0 - smoothstep(45.0, 170.0, bDist);
float nG = texture(uRausch, bP * 0.011).r;
float nM = texture(uRausch, bP * 0.06).g;
float nF = texture(uRausch, bP * 0.19).b;
float nS = texture(uRausch, bP * 0.17 + vec2(0.31, 0.77)).a;
float bMisch = smoothstep(0.35, 0.65, texture(uRausch, bP * 0.021 + 0.5).r);
float steil = 1.0 - normalize(vNormW).y;

float w0 = wa.r, w1 = wa.g, w2 = wa.b, w3 = wa.a, w4 = wb.r, w5 = wb.g, w6 = wb.b, w7 = wb.a;
// Straßen: scharfe Kante mit leichtem Ausfransen statt weicher Verlauf.
float rand6 = smoothstep(0.32, 0.62, w6 + (nM - 0.5) * 0.35);
float rand7 = smoothstep(0.30, 0.66, w7 + (nM - 0.5) * 0.45);
float wegSumme = w6 + w7;
float rest = (1.0 - rand6 - rand7 * (1.0 - rand6)) / max(1e-4, 1.0 - wegSumme);
w0 *= rest; w1 *= rest; w2 *= rest; w3 *= rest; w4 *= rest; w5 *= rest;
w6 = rand6; w7 = rand7 * (1.0 - rand6);
// Steile Hänge werden Fels (außer unter Wasser und unter Straßen).
float felsHang = smoothstep(0.30, 0.52, steil + (nM - 0.5) * 0.22) * step(0.05, vWelt.y) * (1.0 - w6 - w7);
w0 *= 1.0 - felsHang; w1 *= 1.0 - felsHang; w2 *= 1.0 - felsHang; w3 *= 1.0 - felsHang; w5 *= 1.0 - felsHang;
w4 = max(w4, felsHang);

vec3 c0 = vec3(0.0), c1 = vec3(0.0), c2 = vec3(0.0), c3 = vec3(0.0), c4 = vec3(0.0), c5 = vec3(0.0), c6 = vec3(0.0), c7 = vec3(0.0);
float h0 = 0.0, h1 = 0.0, h2 = 0.0, h3 = 0.0, h4 = 0.0, h5 = 0.0, h6 = 0.0, h7 = 0.0;
${schicht(0, `c0 = mix(uFarbe[0], uFarbe[1], smoothstep(0.32, 0.72, nG)); c0 = mix(c0, uFarbe[0] * vec3(1.18, 1.1, 0.78), smoothstep(0.62, 0.8, nM) * 0.35); c0 *= 0.86 + 0.28 * mix(0.5, nF, bDet); h0 = nM * 0.8 + nF * 0.2;`)}
${schicht(1, `c1 = mix(uFarbe[2], uFarbe[3], smoothstep(0.3, 0.7, nG)) * (0.82 + 0.36 * mix(0.5, nF, bDet)); h1 = nM * 0.6 + nF * 0.4;`)}
${schicht(2, `float riffel = sin(bP.x * 5.0 + bP.y * 2.0 + nM * 6.0) * 0.5 + 0.5; c2 = mix(uFarbe[4], uFarbe[5], smoothstep(0.3, 0.75, nG) * 0.7 + riffel * 0.15 * bDet) * (0.94 + 0.12 * nF); h2 = 0.35 + nF * 0.25;`)}
${schicht(3, `c3 = mix(uFarbe[6], uFarbe[7], smoothstep(0.25, 0.75, nM)) * (0.85 + 0.3 * nF); h3 = 0.25 + nF * 0.4;`)}
if (w4 > 0.002) {
  #ifdef TEX_4
  // Fels dreiseitig projizieren, sonst zieht die Textur an Klippen Streifen.
  vec3 an = abs(normalize(vNormW));
  an = pow(an, vec3(4.0));
  an /= an.x + an.y + an.z;
  c4 = texture(uTex4, vWelt.zy / uKachel[4]).rgb * an.x + bKachel(uTex4, bP, uKachel[4], bMisch) * an.y + texture(uTex4, vWelt.xy / uKachel[4]).rgb * an.z;
  h4 = bLum(c4) * 1.4 - 0.1;
  #else
  float schicht = sin(vWelt.y * 7.0 + nM * 4.0) * 0.5 + 0.5;
  c4 = mix(uFarbe[9], uFarbe[8], smoothstep(0.25, 0.75, nG * 0.5 + schicht * 0.5)) * (0.78 + 0.4 * nF);
  h4 = 0.55 + nM * 0.45;
  #endif
  // Moos in flachen Stellen
  c4 = mix(c4, c4 * vec3(0.62, 0.78, 0.45), (1.0 - smoothstep(0.15, 0.4, steil)) * smoothstep(0.45, 0.7, nM) * 0.55 * step(vWelt.y, 3.5));
}
${schicht(5, `float furche = sin(bP.y * 15.7 + nM * 1.5) * 0.5 + 0.5; c5 = mix(uFarbe[10], uFarbe[11], smoothstep(0.35, 0.65, furche)) * (0.88 + 0.24 * nF); h5 = 0.4 + furche * 0.3;`)}
${schicht(6, `float fuge = smoothstep(0.08, 0.3, nS); float stein = fract(sin(dot(floor(bP * 3.0 + nS * 0.2), vec2(41.3, 17.1))) * 9131.7); c6 = mix(uFarbe[13], uFarbe[12] * (0.86 + 0.26 * stein), fuge); h6 = 0.2 + nS * 0.7;`)}
${schicht(7, `c7 = mix(uFarbe[14], uFarbe[15], smoothstep(0.3, 0.7, nM)) * (0.88 + 0.24 * nF); h7 = 0.3 + nF * 0.3;`)}
// Gemalte Texturen an die Szene angleichen: Feldweg weniger orange, Gras etwas natürlicher.
#ifdef TEX_7
c7 = mix(vec3(bLum(c7)), c7, 0.62) * vec3(0.98, 0.9, 0.82);
#endif
#ifdef TEX_0
c0 = mix(vec3(bLum(c0)), c0, 0.78) * vec3(1.03, 1.0, 0.9);
#endif
// Wiesen leben von Flecken: sattere Senken, trockene gelbliche Kuppen, Blumeninseln.
{
  float nT = texture(uRausch, bP * 0.0045 + 0.21).r;
  float nB = texture(uRausch, bP * 0.032 + 0.63).g;
  c0 = mix(c0, c0 * vec3(0.72, 0.86, 0.66), smoothstep(0.52, 0.72, nG) * 0.55);
  c0 = mix(c0, c0 * vec3(1.22, 1.08, 0.7), smoothstep(0.55, 0.78, nT) * 0.5);
  c0 = mix(c0, c0 * vec3(1.1, 1.0, 1.08), smoothstep(0.7, 0.85, nB) * 0.3 * bDet);
  c1 = mix(c1, c1 * vec3(0.8, 0.9, 0.75), smoothstep(0.5, 0.75, nT) * 0.4);
}
#ifdef TEX_2
c2 *= vec3(0.9, 0.85, 0.76);
#endif
#ifdef TEX_4
c4 = mix(vec3(bLum(c4)), c4, 0.7) * vec3(0.78, 0.76, 0.74);
#endif
// Äcker: je Schlag eine andere Frucht über die Furchen legen.
if (w5 > 0.002) {
  vec2 schlag = floor(bP / 6.0);
  float art = fract(sin(dot(schlag, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 frucht = art < 0.35 ? vec3(0.62, 0.5, 0.16) : vec3(0.24, 0.42, 0.1);
  c5 = art < 0.7 ? mix(c5, frucht * (0.8 + 0.4 * nF), smoothstep(0.42, 0.62, bLum(c5) * 1.6 + nF * 0.2) * 0.85) : c5;
}

// Höhenmischung: Jede Schicht hat ein eigenes Relief; wo zwei sich treffen, gewinnt das höhere.
float b0 = w0 + h0 * 0.4 * step(0.002, w0);
float b1 = w1 + h1 * 0.4 * step(0.002, w1);
float b2 = w2 + h2 * 0.4 * step(0.002, w2);
float b3 = w3 + h3 * 0.4 * step(0.002, w3);
float b4 = w4 + h4 * 0.4 * step(0.002, w4);
float b5 = w5 + h5 * 0.4 * step(0.002, w5);
float b6 = w6 + h6 * 0.25 * step(0.002, w6);
float b7 = w7 + h7 * 0.25 * step(0.002, w7);
float bm = max(max(max(b0, b1), max(b2, b3)), max(max(b4, b5), max(b6, b7))) - 0.14;
float r0 = max(b0 - bm, 0.0), r1 = max(b1 - bm, 0.0), r2 = max(b2 - bm, 0.0), r3 = max(b3 - bm, 0.0);
float r4 = max(b4 - bm, 0.0), r5 = max(b5 - bm, 0.0), r6 = max(b6 - bm, 0.0), r7 = max(b7 - bm, 0.0);
float rs = r0 + r1 + r2 + r3 + r4 + r5 + r6 + r7 + 1e-5;
vec3 bc = (c0 * r0 + c1 * r1 + c2 * r2 + c3 * r3 + c4 * r4 + c5 * r5 + c6 * r6 + c7 * r7) / rs;
float bHoehe = (h0 * r0 + h1 * r1 + h2 * r2 + h3 * r3 + h4 * r4 + h5 * r5 + h6 * r6 + h7 * r7) / rs;
float bBeule = (0.25 * r0 + 0.35 * r1 + 0.2 * r2 + 0.4 * r3 + 1.1 * r4 + 0.6 * r5 + 1.3 * r6 + 0.5 * r7) / rs;
// Nasser Sand am Wasser
bc *= 1.0 - 0.3 * (1.0 - smoothstep(0.02, 0.22, vWelt.y)) * step(-0.02, vWelt.y) * (r2 / rs);
// Schnee auf den Gipfeln
float schnee = smoothstep(8.0, 9.2, vWelt.y + (nM - 0.5) * 1.6) * (1.0 - smoothstep(0.45, 0.8, steil));
bc = mix(bc, vec3(0.93, 0.95, 0.98) * (0.9 + 0.1 * nF), schnee);
// Relief lesbar machen: Hänge dunkler, Höhen eine Spur heller und kühler.
bc *= 1.0 - steil * 0.28;
bc = mix(bc, bc * vec3(0.96, 1.0, 1.08) + 0.02, smoothstep(2.0, 9.0, vWelt.y) * 0.4);
// Große Flecken: leichte Farbschwankung über die ganze Insel.
bc *= 0.9 + 0.2 * nG;
bc = mix(bc, bc * vec3(1.06, 1.02, 0.9), smoothstep(0.55, 0.8, nG) * 0.5);
bc *= 1.0 - 0.22 * uNass;
// Nachts schimmern Wege und Pflaster hell im Mondlicht: Sonst versanken sie im dunklen Gras, und
// man sah nur noch die Fenster (Bewertung 29.11.2026, Prio 10).
// Erst in der echten Nacht: In der Abenddämmerung (uNacht ≈ 0,7) färbte es die Wege sonst violett.
bc = mix(bc, bc * vec3(1.25, 1.32, 1.5) + vec3(0.016, 0.02, 0.034), (r6 + r7) / rs * smoothstep(0.75, 1.0, uNacht));
// Lichtspiel unter Wasser (Kaustik) im flachen Wasser.
float bTief = -vWelt.y;
if (bTief > 0.0) {
  float k = texture(uRausch, bP * 0.21 + uZeit * vec2(0.021, 0.013)).b * texture(uRausch, bP * 0.27 - uZeit * vec2(0.017, 0.019)).b;
  bc += vec3(0.30, 0.42, 0.36) * smoothstep(0.24, 0.42, k) * (1.0 - smoothstep(0.1, 1.4, bTief)) * (1.0 - uNacht);
  bc *= mix(vec3(1.0), vec3(0.55, 0.78, 0.8), smoothstep(0.0, 1.2, bTief));
}
diffuseColor.rgb = bc;
`;

const FRAGMENT_NORMALE = /* glsl */ `
#ifdef BEULE
normal = bBump(-vViewPosition, normal, bHoehe * bDet, bBeule * 0.06);
#endif
`;

export class Boden implements Teil {
  readonly objekt = new THREE.Group();
  readonly stoff: THREE.MeshLambertMaterial;
  private splatA: THREE.DataTexture;
  private splatB: THREE.DataTexture;
  private kacheln: Kachel[] = [];
  private splat: SplatKarte | null = null;
  private welt: WeltDaten;
  private texturen: THREE.Texture[] = [];
  private qualitaet: Qualitaet;
  private texUniformen: Record<string, { value: THREE.Texture | null }> = Object.fromEntries(SCHICHTEN.map((_, i) => [`uTex${i}`, { value: null }]));
  /** Splat-Zeilen, die seit dem letzten Upload neu gerechnet wurden (1 = hochladen). */
  private splatZeilen = new Uint8Array(0);
  private splatSchmutzig = false;
  /** Splat-Texturen, deren ganzer Upload angefordert, aber noch nicht auf der GPU ist (`onUpdate`). */
  private splatGanzOffen = new Set<THREE.Texture>();
  /** Nach `entsorge` ankommende Bodentexturen gleich wieder freigeben, statt sie anzunehmen. */
  private entsorgt = false;

  constructor(welt: WeltDaten, g: Gemeinsam, qualitaet: Qualitaet) {
    this.welt = welt;
    this.qualitaet = qualitaet;
    this.objekt.name = 'boden';
    const leer = new Uint8Array(4);
    this.splatA = new THREE.DataTexture(leer, 1, 1);
    this.splatB = new THREE.DataTexture(leer, 1, 1);
    for (const tex of [this.splatA, this.splatB]) tex.onUpdate = () => this.splatGanzOffen.delete(tex);
    const farben: THREE.Color[] = [];
    for (const s of SCHICHTEN) for (const f of FARBEN[s]) farben.push(new THREE.Color(f));
    this.stoff = patche(new THREE.MeshLambertMaterial({ color: 0xffffff }), g, {
      name: 'brosiedler-boden',
      uniforms: {
        uSplatA: { value: this.splatA },
        uSplatB: { value: this.splatB },
        uWeltGroesse: { value: new THREE.Vector2(welt.breite, welt.hoehe) },
        uFarbe: { value: farben },
        uKachel: { value: SCHICHTEN.map((n) => KACHEL[n]) },
        ...this.texUniformen,
      },
      vertexKopf: 'varying vec3 vNormW;',
      vertexEnde: 'vNormW = objectNormal;',
      fragmentKopf: FRAGMENT_KOPF,
      fragmentFarbe: FRAGMENT_FARBE,
      fragmentNormale: FRAGMENT_NORMALE,
    });
    this.setzeQualitaet(qualitaet);
    this.baue(welt);
    this.ladeTexturen();
  }

  setzeQualitaet(q: Qualitaet): void {
    this.qualitaet = q;
    const d = this.stoff.defines ?? (this.stoff.defines = {});
    if (q === 'hoch') {
      d.BEULE = 1;
      d.ZWEITE_ABTASTUNG = 1;
    } else {
      delete d.BEULE;
      delete d.ZWEITE_ABTASTUNG;
    }
    this.stoff.needsUpdate = true;
    for (const k of this.kacheln) k.mesh.castShadow = q === 'hoch';
  }

  /** Gemalte Bodentexturen, sobald es sie gibt. Fehlt eine, bleibt die gemalte Farbe aus dem Shader. */
  private ladeTexturen(): void {
    const lader = new THREE.TextureLoader();
    SCHICHTEN.forEach((name, i) => {
      lader.load(
        `/brosiedler/boden/${name}.webp`,
        (t) => {
          if (this.entsorgt) {
            t.dispose();
            return;
          }
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 8;
          this.texturen.push(t);
          this.texUniformen[`uTex${i}`].value = t;
          const d = this.stoff.defines ?? (this.stoff.defines = {});
          d[`TEX_${i}`] = 1;
          this.stoff.needsUpdate = true;
        },
        undefined,
        () => {
          /* gibt es (noch) nicht — der Shader malt selbst */
        },
      );
    });
  }

  /**
   * Splat-Bilder ganz an die Textur geben (2 × 1 MB bei 256 × 256 Feldern) — nur beim Aufbau
   * und bei „alles neu“. Kleine Änderungen laden nur ihre Zeilen hoch (`schiebeSplat`):
   * Das ganze Bild samt Mipmaps je gesetzter Straße war am Handy ein spürbarer Hänger.
   */
  private ladeSplat(): void {
    const s = this.splat!;
    this.splatZeilen = new Uint8Array(s.hoehe);
    this.splatSchmutzig = false;
    this.splatGanzOffen.clear();
    for (const [tex, daten] of [
      [this.splatA, s.a],
      [this.splatB, s.b],
    ] as const) {
      tex.image = { data: daten, width: s.breite, height: s.hoehe } as unknown as typeof tex.image;
      tex.format = THREE.RGBAFormat;
      tex.type = THREE.UnsignedByteType;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.colorSpace = THREE.NoColorSpace;
      tex.clearUpdateRanges();
      tex.needsUpdate = true;
      this.splatGanzOffen.add(tex);
    }
  }

  /**
   * Geänderte Splat-Zeilen gebündelt hochladen (einmal je Bild, egal wie viele Änderungen kamen).
   * Steht der ganze Upload noch aus, keine Bereiche setzen: three legte die Textur dann neu an
   * und füllte nur diese Zeilen — der Rest wäre Müll.
   */
  private schiebeSplat(): void {
    if (!this.splatSchmutzig || !this.splat) return;
    this.splatSchmutzig = false;
    const s = this.splat;
    const zeilen = this.splatZeilen;
    let n = 0;
    for (let y = 0; y < zeilen.length; y++) n += zeilen[y];
    // Ab halber Höhe ist ein Upload am Stück billiger als hunderte einzelne Zeilen.
    const ganz = n > s.hoehe / 2;
    for (const tex of [this.splatA, this.splatB]) {
      tex.clearUpdateRanges();
      // three erwartet je Bereich genau eine Zeile (texSubImage2D mit Höhe 1).
      if (!ganz && !this.splatGanzOffen.has(tex)) for (let y = 0; y < zeilen.length; y++) if (zeilen[y]) tex.addUpdateRange(y * s.breite * 4, s.breite * 4);
      tex.needsUpdate = true;
    }
    zeilen.fill(0);
  }

  /** Alles neu: Splat und alle Kacheln. */
  baue(welt: WeltDaten): void {
    this.welt = welt;
    this.splat = splatKarte(welt, 2);
    this.ladeSplat();
    const [nx, ny] = kachelZahl(welt);
    if (this.kacheln.length !== nx * ny) {
      for (const k of this.kacheln) this.entsorgeKachel(k);
      this.kacheln = [];
      this.objekt.clear();
      for (let ky = 0; ky < ny; ky++) {
        for (let kx = 0; kx < nx; kx++) {
          const mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.stoff);
          mesh.receiveShadow = true;
          mesh.castShadow = this.qualitaet === 'hoch';
          mesh.matrixAutoUpdate = false;
          const k: Kachel = { kx, ky, mesh, lods: [null, null, null, null], lod: -1, mitte: new THREE.Vector3((kx + 0.5) * CHUNK, 0, (ky + 0.5) * CHUNK), alt: null };
          this.kacheln.push(k);
          this.objekt.add(mesh);
        }
      }
    } else {
      for (let i = 0; i < this.kacheln.length; i++) this.veralte(i);
    }
  }

  /** Teil-Update (siehe `WeltDaten.aenderungen`): Splat-Ausschnitt, Kacheln nur bei geänderten Höhen. */
  karteGeaendert(w: WeltDaten, felder: number[] | null, hoehen: boolean): void {
    if (!felder || !this.splat || w.breite * 2 !== this.splat.breite) {
      if (!felder && !hoehen && this.splat && w.breite * 2 === this.splat.breite) {
        // Ganze Karte, aber gleiche Höhen: nur Splat neu.
        this.welt = w;
        this.splat = splatKarte(w, 2);
        this.ladeSplat();
        return;
      }
      this.baue(w);
      return;
    }
    this.welt = w;
    if (!felder.length) return;
    // Geänderte Höhen wirken über die weiche Kurve bis zu zwei Felder weit.
    const rand = hoehen ? 2 : 0;
    // Je Gruppe ein kleiner Ausschnitt statt eines Rechtecks um alles (siehe `feldRahmenJeGruppe`).
    for (const r of feldRahmenJeGruppe(w.breite, felder)) {
      const [zy0, zy1] = splatBereich(w, this.splat, Math.max(0, r[0] - rand), Math.max(0, r[1] - rand), Math.min(w.breite - 1, r[2] + rand), Math.min(w.hoehe - 1, r[3] + rand), 2);
      this.splatZeilen.fill(1, zy0, zy1 + 1);
      this.splatSchmutzig = true;
    }
    if (hoehen) for (const k of kachelnVon(w, felder, 3)) this.veralte(k);
  }

  /** Kachel neu bauen lassen, die alte Form bleibt bis dahin stehen (kein Flackern). */
  private veralte(i: number): void {
    const k = this.kacheln[i];
    if (!k) return;
    // Schon veraltet (−2)? Dann zeigt das Netz noch `k.alt` — die bleibt, sonst gäbe ein zweites
    // Update eine noch gezeichnete Form frei und verlöre den Verweis zum späteren Freigeben.
    const sichtbar = k.lod >= 0 ? k.lods[k.lod] : k.alt;
    for (const g of k.lods) if (g && g !== sichtbar) g.dispose();
    if (k.alt && k.alt !== sichtbar) k.alt.dispose();
    k.alt = sichtbar;
    k.lods = [null, null, null, null];
    k.lod = -2;
  }

  private kachelGeometrie(k: Kachel, lod: number): THREE.BufferGeometry {
    const vorhanden = k.lods[lod];
    if (vorhanden) return vorhanden;
    const gitter: KachelGitter = baueKachel(this.welt, k.kx, k.ky, LOD_SCHRITTE[lod]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(gitter.positionen, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(gitter.normalen, 3));
    g.setIndex(new THREE.BufferAttribute(gitter.index, 1));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(k.kx * CHUNK, gitter.min - 0.7, k.ky * CHUNK), new THREE.Vector3((k.kx + 1) * CHUNK, gitter.max, (k.ky + 1) * CHUNK));
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    k.mitte.y = (gitter.min + gitter.max) / 2;
    k.lods[lod] = g;
    return g;
  }

  aktualisiere(b: Bild): void {
    const nah = NAH[b.qualitaet];
    const minLod = b.qualitaet === 'niedrig' ? 1 : 0;
    this.schiebeSplat();
    // Neue Gitter nach Zeitbudget (≈ 3 ms je Bild), damit Zoomen und Bauen nicht ruckeln.
    // Kacheln im Bild zuerst. Eine Kachel ganz ohne Form bekommt über dem Budget sofort die
    // gröbste Stufe (sonst klafft ein Loch) und wird in den nächsten Bildern verfeinert —
    // vorher baute der Start alle 64 Kacheln in voller Stufe in einem einzigen Bild.
    const start = performance.now();
    for (let durchgang = 0; durchgang < 2; durchgang++) {
      for (const k of this.kacheln) {
        const imBild = kugelSichtbar(b.frustum, k.mitte.x, k.mitte.y, k.mitte.z, CHUNK * 0.75 + 6);
        if (imBild !== (durchgang === 0)) continue;
        let lod = Math.max(minLod, detailstufe(b.kameraPos.distanceTo(k.mitte), nah));
        if (lod === k.lod) continue;
        if (!k.lods[lod] && performance.now() - start > 3) {
          const ohneForm = k.lod === -1 || (k.lod === -2 && !k.alt);
          if (!ohneForm) continue;
          lod = LOD_SCHRITTE.length - 1;
          if (lod === k.lod) continue;
        }
        k.mesh.geometry = this.kachelGeometrie(k, lod);
        k.lod = lod;
        if (k.alt) {
          k.alt.dispose();
          k.alt = null;
        }
      }
    }
  }

  entsorgeKachel(k: Kachel): void {
    for (const g of k.lods) g?.dispose();
    k.alt?.dispose();
  }

  entsorge(): void {
    this.entsorgt = true;
    for (const k of this.kacheln) this.entsorgeKachel(k);
    this.stoff.dispose();
    this.splatA.dispose();
    this.splatB.dispose();
    for (const t of this.texturen) t.dispose();
  }
}
