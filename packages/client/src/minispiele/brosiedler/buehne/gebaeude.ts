/**
 * Gebäude: je Art ein Topf Instanzen (fertig) und einer für Baustellen.
 * Echte Modelle kommen aus `/brosiedler/modelle/<art>.glb` (GLTFLoader im
 * Hintergrund, je Art genau einmal); bis dahin und in der Ferne steht das
 * Ersatzmodell aus `modelle.ts`.
 *
 * Bauen: Das Modell wächst von unten (alles über `bau × Höhe` wird
 * verworfen, die Innenseite zeigt rohes Holz), darum steht ein Gerüst, am
 * Boden liegen Bretter und Steine. Fertige Betriebe rauchen, wenn sie
 * arbeiten; nachts leuchten Fenster und Laternen.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { hoeheAn } from './gelaende';
import { Instanzen, entsorgeStoff, entsorgeSzene, hash01, kugelSichtbar, schreibeMatrix } from './instanzen';
import { polstereTextur } from './polster';
import { baustelleModell, ersatzModell, geruestModell, standardGroesse, type Modell } from './modelle';
import { GLSL_GEMEINSAM, patche, schattenStoff, type Gemeinsam } from './shader';
import type { Bild, Teil } from './typen';
import { STRASSE, type BuehnenGebaeude, type Qualitaet, type WeltDaten } from './welt';

const GEB_VERTEX_KOPF = /* glsl */ `
attribute float aGlanz;
attribute float aTeil;
attribute vec4 aExtra;
uniform vec3 uRotor;
varying float vGlanz;
varying float vLokalY;
varying vec4 vExtra;
`;

/** Mühlenflügel drehen sich, Fahnen flattern. */
const GEB_VERTEX_FORM = /* glsl */ `
vGlanz = aGlanz;
vLokalY = position.y;
vExtra = aExtra;
if (aTeil > 0.5 && aTeil < 1.5) {
  float a = -uZeit * 1.1 * aExtra.z;
  vec3 p = transformed - uRotor;
  float c = cos(a), s = sin(a);
  transformed = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z) + uRotor;
  objectNormal = vec3(objectNormal.x * c - objectNormal.y * s, objectNormal.x * s + objectNormal.y * c, objectNormal.z);
} else if (aTeil > 1.5 && aTeil < 2.5) {
  transformed.z += sin(uZeit * 6.0 + position.x * 30.0) * 0.015 * clamp((position.x) * 8.0, 0.0, 1.0);
}
`;

const GEB_FRAGMENT_KOPF = /* glsl */ `
uniform float uHoehe;
varying float vGlanz;
varying float vLokalY;
varying vec4 vExtra;
`;

const BAU_VERWERFEN = /* glsl */ `
#ifdef BAUSTELLE
{
  float grenze = vExtra.x * uHoehe * 1.03;
  float zack = (fract(sin(dot(floor(vWelt.xz * 9.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.05;
  if (vLokalY > grenze + zack) discard;
}
#endif
`;

const GEB_FRAGMENT_FARBE = /* glsl */ `
${BAU_VERWERFEN}
#ifdef BAUSTELLE
if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.45, 0.33, 0.22);
// Die frisch gesetzte Lage ist heller (Mörtel, neues Holz).
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.15 + 0.03, 1.0 - smoothstep(0.0, 0.05, abs(vLokalY - vExtra.x * uHoehe)));
#endif
// Fensterglas am Tag: dunkel mit Himmelsschimmer.
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb + vec3(0.06, 0.09, 0.12), vGlanz * (1.0 - uNacht) * 0.6);
#ifdef ECHTES_MODELL
// Gebackene Texturen sind sehr satt: eine Spur zurücknehmen, damit sie zur Szene passen.
diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), diffuseColor.rgb, 0.82) * 1.06;
#endif
// Leichte Einfärbung je Besitzer (aExtra.w: 0 = Spieler).
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.94, 0.97, 1.08), clamp(vExtra.w, 0.0, 1.0));
`;

const GEB_LEUCHTEN = /* glsl */ `
#ifdef ECHTES_MODELL
// Leuchtkarte eines echten Modells (emissiveMap im glb) brennt nur nachts.
totalEmissiveRadiance *= smoothstep(0.15, 0.7, uNacht) * 2.4;
#endif
{
  // Nicht jedes Fenster ist an: Zufall je Fensterort und Gebäude.
  float h = fract(sin(dot(floor(vWelt * 5.0).xz + vExtra.y * 13.0, vec2(41.3, 289.1))) * 43758.5453);
  float an = step(0.28, h) * step(0.999, vExtra.x);
  float flackern = 0.85 + 0.15 * sin(uZeit * 3.0 + h * 40.0);
  totalEmissiveRadiance += vec3(1.0, 0.6, 0.26) * vGlanz * smoothstep(0.15, 0.7, uNacht) * an * 2.6 * flackern;
}
`;

interface ArtDaten {
  ersatz: Modell;
  ersatzFertig: Instanzen;
  ersatzBau: Instanzen;
  /** Geladenes Modell: je Teilnetz ein Topf (fertig, Bau). */
  glb: { fertig: Instanzen; bau: Instanzen }[] | null;
  glbHoehe: number;
  glbSkala: number;
  laedt: boolean;
  zahlFertig: number;
  zahlBau: number;
  zahlGlb: number;
  zahlGlbBau: number;
  /** Alle Stoffe dieser Art, auch die Tiefenstoffe der Baustellen — `entsorge` gibt sie frei. */
  stoffe: THREE.Material[];
  /** Hüllquader der Modelle in Modellkoordinaten (fürs Antippen, siehe `huelle`). */
  ersatzKasten: THREE.Box3;
  glbKasten: THREE.Box3 | null;
}

/** Ab hier zeigt die Bühne das Ersatzmodell statt des echten (Detailstufe). */
const GLB_WEIT: Record<Qualitaet, number> = { hoch: 26, mittel: 18, niedrig: 0 };

const RAUCH_V = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
${GLSL_GEMEINSAM}
attribute vec4 aExtra;
varying float vAlpha;
varying vec2 vUv;
varying float vHell;
varying float vSaat;
void main() {
  vec3 quelle = instanceMatrix[3].xyz;
  float leben = fract(uZeit * 0.13 * (0.8 + aExtra.y * 0.4) + aExtra.x);
  vec2 drift = normalize(uWind + 1e-4) * leben * leben * 1.6 * length(uWind);
  vec3 p = quelle + vec3(drift.x, leben * 1.25, drift.y);
  p.x += sin(uZeit * 1.3 + aExtra.y * 20.0 + leben * 5.0) * 0.08 * leben;
  float groesse = (0.16 + leben * 0.62) * aExtra.z;
  vec3 rechts = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 oben = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  p += (rechts * position.x + oben * position.y) * groesse;
  vAlpha = smoothstep(0.0, 0.1, leben) * (1.0 - leben) * 0.42;
  vHell = 1.0 - leben * 0.25;
  vUv = uv;
  vSaat = aExtra.y + leben * 0.3;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const RAUCH_F = /* glsl */ `
#include <common>
${GLSL_GEMEINSAM}
uniform vec3 uFarbe;
varying float vAlpha;
varying vec2 vUv;
varying float vHell;
varying float vSaat;
#include <fog_pars_fragment>
void main() {
  vec2 d = vUv - 0.5;
  float r = length(d) * 2.0;
  float n = texture(uRausch, vUv * 0.3 + vSaat).g;
  // Absteigend als 1 − smoothstep: Mit edge0 ≥ edge1 ist smoothstep in GLSL undefiniert (je Treiber anders).
  float a = (1.0 - smoothstep(0.25, 1.0, r + (n - 0.5) * 0.5)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uFarbe * vHell, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

const GLUT_V = /* glsl */ `
${GLSL_GEMEINSAM}
attribute vec4 aExtra;
varying vec2 vUv;
varying float vStaerke;
void main() {
  vec3 ort = instanceMatrix[3].xyz;
  vec3 rechts = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 oben = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float s = aExtra.x * (0.95 + 0.05 * sin(uZeit * 5.0 + aExtra.y * 30.0));
  vec3 p = ort + (rechts * position.x + oben * position.y) * s;
  vUv = uv;
  vStaerke = smoothstep(0.2, 0.75, uNacht) * aExtra.z;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xyz += normalize(-mv.xyz) * 0.15;
  gl_Position = projectionMatrix * mv;
}
`;

const GLUT_F = /* glsl */ `
varying vec2 vUv;
varying float vStaerke;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  float a = pow(max(0.0, 1.0 - r), 2.2) * vStaerke;
  if (a < 0.005) discard;
  gl_FragColor = vec4(vec3(1.0, 0.66, 0.3) * a * 1.15, 1.0);
}
`;

export class Gebaeude implements Teil {
  readonly objekt = new THREE.Group();
  private g: Gemeinsam;
  private arten = new Map<string, ArtDaten>();
  private lader = new GLTFLoader();
  private gerueste: Instanzen;
  private baustellen: Instanzen;
  private rauch: Instanzen;
  private glut: Instanzen;
  private laternen: Instanzen;
  private laternenOrte: THREE.Vector3[] = [];
  private laternenNeu = true;
  private rauchLicht = new THREE.Color(0.86, 0.86, 0.84);
  private m = new Float32Array(16);
  private holzStoff: THREE.MeshStandardMaterial;
  /** Nach `entsorge` angekommene Modelle werden sofort wieder freigegeben statt angehängt. */
  private entsorgt = false;
  /**
   * Hüllquader je sichtbarem Gebäude, so wie es im letzten Bild gezeichnet wurde
   * (Modellwahl, Streckung, Drehung, Baufortschritt). Das Antippen nimmt genau diese:
   * Vorher rechnete es nach dem Laden mit der GLB-Höhe, während noch das Ersatzhaus stand,
   * und schnitt alles außerhalb der Grundfläche ab (Kontorsteg).
   */
  private huellen = new Map<number, { kasten: THREE.Box3; bild: number }>();
  private bildNr = 0;
  private matrix = new THREE.Matrix4();

  constructor(g: Gemeinsam) {
    this.g = g;
    this.objekt.name = 'gebaeude';
    this.holzStoff = patche(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), g, { name: 'brosiedler-holz' });
    this.gerueste = new Instanzen(geruestModell(), this.holzStoff, 200);
    this.gerueste.mesh.castShadow = true;
    this.gerueste.mesh.receiveShadow = true;
    this.baustellen = new Instanzen(baustelleModell(), this.holzStoff, 200);
    this.baustellen.mesh.receiveShadow = true;

    const quad = new THREE.PlaneGeometry(1, 1);
    const rauchStoff = new THREE.ShaderMaterial({
      vertexShader: RAUCH_V,
      fragmentShader: RAUCH_F,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...g, uFarbe: { value: new THREE.Color('#dcdcd8') } },
    });
    this.rauch = new Instanzen(quad, rauchStoff, 1600);
    this.rauch.mesh.renderOrder = 3;
    const glutStoff = new THREE.ShaderMaterial({
      vertexShader: GLUT_V,
      fragmentShader: GLUT_F,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...g },
    });
    this.glut = new Instanzen(quad, glutStoff, 1500);
    this.glut.mesh.renderOrder = 4;
    // Laternenpfahl mit Leuchte (Glanz = leuchtet nachts)
    this.laternen = new Instanzen(ersatzLaterne(), this.stoffFuer(0.5, undefined, false), 1500);
    this.laternen.mesh.castShadow = false;
    this.objekt.add(this.gerueste.mesh, this.baustellen.mesh, this.rauch.mesh, this.glut.mesh, this.laternen.mesh);
  }

  /** Stoff für Gebäude: Bauen, Fenster, Rotor, Einfärbung. */
  private stoffFuer(hoehe: number, rotor: THREE.Vector3 | undefined, baustelle: boolean, basis?: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    const m = basis ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
    if (baustelle) {
      m.side = THREE.DoubleSide;
      m.defines = { ...(m.defines ?? {}), BAUSTELLE: 1 };
    }
    if (basis) m.defines = { ...(m.defines ?? {}), ECHTES_MODELL: 1 };
    return patche(m, this.g, {
      name: `brosiedler-geb${baustelle ? '-bau' : ''}${basis ? '-glb' : ''}`,
      uniforms: { uHoehe: { value: hoehe }, uRotor: { value: rotor ?? new THREE.Vector3(0, -99, 0) } },
      vertexKopf: GEB_VERTEX_KOPF,
      vertexForm: GEB_VERTEX_FORM,
      fragmentKopf: GEB_FRAGMENT_KOPF,
      fragmentFarbe: GEB_FRAGMENT_FARBE,
      fragmentLeuchten: GEB_LEUCHTEN,
    });
  }

  private tiefeFuer(hoehe: number): THREE.MeshDepthMaterial {
    return schattenStoff(this.g, {
      name: 'brosiedler-geb-bau',
      uniforms: { uHoehe: { value: hoehe } },
      vertexKopf: 'attribute vec4 aExtra; varying float vLokalY; varying vec4 vExtra; varying vec3 vWelt;',
      vertexForm: 'vLokalY = position.y; vExtra = aExtra; { vec4 w = vec4(transformed, 1.0); \n#ifdef USE_INSTANCING\n w = instanceMatrix * w; \n#endif\n vWelt = (modelMatrix * w).xyz; }',
      fragmentKopf: 'uniform float uHoehe; varying float vLokalY; varying vec4 vExtra; varying vec3 vWelt;\n#define BAUSTELLE 1',
      verwerfen: BAU_VERWERFEN,
    });
  }

  private art(art: string): ArtDaten {
    let d = this.arten.get(art);
    if (d) return d;
    const ersatz = ersatzModell(art);
    const fertigStoff = this.stoffFuer(ersatz.hoehe, ersatz.rotor, false);
    const bauStoff = this.stoffFuer(ersatz.hoehe, ersatz.rotor, true);
    const ersatzFertig = new Instanzen(ersatz.geometrie, fertigStoff, 400);
    const ersatzBau = new Instanzen(ersatz.geometrie, bauStoff, 60);
    for (const t of [ersatzFertig, ersatzBau]) {
      t.mesh.castShadow = true;
      t.mesh.receiveShadow = true;
      this.objekt.add(t.mesh);
    }
    const tiefe = this.tiefeFuer(ersatz.hoehe);
    ersatzBau.mesh.customDepthMaterial = tiefe;
    if (!ersatz.geometrie.boundingBox) ersatz.geometrie.computeBoundingBox();
    d = {
      ersatz,
      ersatzFertig,
      ersatzBau,
      glb: null,
      glbHoehe: 1,
      glbSkala: 1,
      laedt: false,
      zahlFertig: 0,
      zahlBau: 0,
      zahlGlb: 0,
      zahlGlbBau: 0,
      stoffe: [fertigStoff, bauStoff, tiefe],
      ersatzKasten: ersatz.geometrie.boundingBox!.clone(),
      glbKasten: null,
    };
    this.arten.set(art, d);
    this.ladeModell(art, d);
    return d;
  }

  /** Lädt das echte Modell im Hintergrund. Fehlt es, bleibt das Ersatzmodell. */
  private ladeModell(art: string, d: ArtDaten): void {
    if (d.laedt) return;
    d.laedt = true;
    this.lader.load(
      `/brosiedler/modelle/${art}.glb`,
      (gltf) => {
        if (this.entsorgt) {
          entsorgeSzene(gltf.scene);
          return;
        }
        gltf.scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const groesse = box.getSize(new THREE.Vector3());
        const mitte = box.getCenter(new THREE.Vector3());
        const n = standardGroesse(art);
        // Grundfläche auf n × 0,92 einpassen, Fuß auf y = 0.
        const s = (n * 0.92) / Math.max(groesse.x, groesse.z, 1e-3);
        const anpassen = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-mitte.x, -box.min.y, -mitte.z));
        const toepfe: { fertig: Instanzen; bau: Instanzen }[] = [];
        const hoehe = groesse.y * s;
        const kasten = new THREE.Box3();
        gltf.scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const geo = mesh.geometry.clone();
          geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(anpassen, mesh.matrixWorld));
          geo.computeBoundingBox();
          kasten.union(geo.boundingBox!);
          const basis = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
          // Atlas polstern, damit die Mipmaps keinen Hintergrund in die Farbinseln mischen.
          if (basis.map) {
            const gepolstert = polstereTextur(basis.map, geo);
            if (gepolstert) {
              basis.map.dispose();
              basis.map = gepolstert;
            } else basis.map.anisotropy = 8;
          }
          const fertigStoff = this.stoffFuer(hoehe, undefined, false, basis.clone());
          const bauStoff = this.stoffFuer(hoehe, undefined, true, basis.clone());
          const fertig = new Instanzen(geo, fertigStoff, 400);
          const bau = new Instanzen(geo, bauStoff, 60);
          for (const t of [fertig, bau]) {
            t.mesh.castShadow = true;
            t.mesh.receiveShadow = true;
            this.objekt.add(t.mesh);
          }
          const tiefe = this.tiefeFuer(hoehe);
          bau.mesh.customDepthMaterial = tiefe;
          d.stoffe.push(fertigStoff, bauStoff, tiefe);
          toepfe.push({ fertig, bau });
        });
        if (toepfe.length) {
          d.glb = toepfe;
          d.glbHoehe = hoehe;
          d.glbKasten = kasten;
        }
      },
      undefined,
      (fehler) => {
        // Noch kein Modell — das Ersatzhaus bleibt. Nur echte Fehler melden, nicht „Datei fehlt“.
        const text = String((fehler as Error)?.message ?? fehler);
        if (import.meta.env.DEV && !/Unexpected token|not valid JSON/.test(text)) console.warn(`[Bühne] Modell ${art}: ${text}`);
      },
    );
  }

  /** Geometrie(n) für den Bau-Geist einer Art. */
  modellFuer(art: string): { geometrien: THREE.BufferGeometry[]; groesse: number; hoehe: number } {
    const d = this.art(art);
    if (d.glb) return { geometrien: d.glb.map((t) => t.fertig.mesh.geometry), groesse: standardGroesse(art), hoehe: d.glbHoehe };
    return { geometrien: [d.ersatz.geometrie], groesse: d.ersatz.groesse, hoehe: d.ersatz.hoehe };
  }

  /** Hüllquader eines Gebäudes, wie es im letzten Bild gezeichnet wurde; null, wenn es nicht im Bild war. */
  huelle(id: number): THREE.Box3 | null {
    const h = this.huellen.get(id);
    return h && h.bild === this.bildNr ? h.kasten : null;
  }

  /** Merkt den Hüllquader zur Matrix, die gerade in `this.m` steht (siehe `huellen`). */
  private merkeHuelle(geb: BuehnenGebaeude, modell: THREE.Box3, cy: number, bau: number, schnitt: number, geruestHoehe: number): void {
    let h = this.huellen.get(geb.id);
    if (!h) this.huellen.set(geb.id, (h = { kasten: new THREE.Box3(), bild: 0 }));
    h.bild = this.bildNr;
    const k = h.kasten.copy(modell).applyMatrix4(this.matrix.fromArray(this.m));
    if (bau < 1) {
      // Sichtbar ist nur, was unter der Schnittkante liegt (BAU_VERWERFEN), dazu Gerüst und Bauplatz.
      k.max.y = Math.min(k.max.y, cy + Math.max(geruestHoehe, schnitt));
      const r = geb.groesse * 0.475;
      const cx = geb.x + geb.groesse / 2;
      const cz = geb.y + geb.groesse / 2;
      k.min.x = Math.min(k.min.x, cx - r);
      k.min.z = Math.min(k.min.z, cz - r);
      k.max.x = Math.max(k.max.x, cx + r);
      k.max.z = Math.max(k.max.z, cz + r);
    }
    k.min.y = Math.min(k.min.y, cy - 0.1);
    k.max.y = Math.max(k.max.y, cy + 0.3);
  }

  /** Rauch ist grau-weiß und nimmt Himmel und Sonne an: abends rosig, nachts dunkel. */
  setzeRauchLicht(l: { sonneFarbe: THREE.Color; horizont: THREE.Color; hell: number }): void {
    this.rauchLicht
      .setRGB(0.5, 0.5, 0.5)
      .multiplyScalar(l.hell)
      .add(new THREE.Color().copy(l.horizont).multiplyScalar(0.25))
      .add(new THREE.Color().copy(l.sonneFarbe).multiplyScalar(0.12));
  }

  karteGeaendert(): void {
    this.laternenNeu = true;
  }

  private baueLaternen(w: WeltDaten): void {
    this.laternenNeu = false;
    this.laternenOrte = [];
    for (let y = 1; y < w.hoehe - 1; y++) {
      for (let x = 1; x < w.breite - 1; x++) {
        const f = y * w.breite + x;
        if (w.strasse[f] !== STRASSE.pflaster) continue;
        if (hash01(x * 3, y * 7) > 0.2) continue;
        // An den Rand der Straße, auf die Seite ohne Straße.
        const nachbarn = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].filter(([dx, dy]) => !w.strasse[(y + dy) * w.breite + x + dx]);
        if (!nachbarn.length) continue;
        const [dx, dy] = nachbarn[Math.floor(hash01(x, y) * nachbarn.length)];
        const px = x + 0.5 + dx * 0.42;
        const pz = y + 0.5 + dy * 0.42;
        let frei = true;
        for (const g of w.gebaeude) if (px >= g.x && px < g.x + g.groesse && pz >= g.y && pz < g.y + g.groesse) frei = false;
        if (frei) this.laternenOrte.push(new THREE.Vector3(px, hoeheAn(w, px, pz), pz));
      }
    }
  }

  aktualisiere(b: Bild): void {
    const w = b.welt;
    this.bildNr++;
    // Abgerissene Gebäude nicht ewig mitschleppen.
    if (this.huellen.size > w.gebaeude.length * 2 + 64) this.huellen.clear();
    if (this.laternenNeu) this.baueLaternen(w);
    for (const d of this.arten.values()) {
      d.zahlFertig = 0;
      d.zahlBau = 0;
      d.zahlGlb = 0;
      d.zahlGlbBau = 0;
    }
    let nG = 0;
    let nS = 0;
    let nR = 0;
    let nL = 0;
    const weit = GLB_WEIT[b.qualitaet];
    const rauchDichte = b.qualitaet === 'niedrig' ? 4 : b.qualitaet === 'mittel' ? 7 : 10;
    const v = new THREE.Vector3();
    for (const geb of w.gebaeude) {
      const d = this.art(geb.art);
      const n = geb.groesse;
      const cx = geb.x + n / 2;
      const cz = geb.y + n / 2;
      const cy = hoeheAn(w, cx, cz);
      const r = n * 0.9 + 1.2;
      if (!kugelSichtbar(b.frustum, cx, cy + 0.5, cz, r)) continue;
      const dreh = (geb.drehung % 4) * (Math.PI / 2);
      const abst = Math.hypot(cx - b.kameraPos.x, cy - b.kameraPos.y, cz - b.kameraPos.z);
      // Echte Modelle haben tausende Dreiecke: nur nah und nur, wenn man hineingezoomt hat.
      const echt = d.glb && abst < weit && b.abstand < 32;
      const skala = n / (echt ? standardGroesse(geb.art) : d.ersatz.groesse);
      // Gibt es ein echtes Modell, wird das Ersatzhaus in der Ferne auf dessen Höhe gestreckt:
      // (halb, damit Fenster nicht verzerren) — so springt die Silhouette beim Wechsel weniger.
      const streckY = !echt && d.glb ? Math.sqrt((d.glbHoehe * (n / standardGroesse(geb.art))) / (d.ersatz.hoehe * skala)) : 1;
      schreibeMatrix(this.m, 0, cx, cy, cz, dreh, skala, skala * streckY);
      const bau = Math.max(0, Math.min(1, geb.bau));
      const saat = hash01(geb.id, 17);
      const besitzer = geb.besitzer === 0 ? 0 : 1;
      const aktiv = geb.aktiv ? 1 : 0;
      const hoeheLokal = echt ? d.glbHoehe : d.ersatz.hoehe;
      const geruestHoehe = Math.max(0.25, Math.min(1, bau + 0.3)) * hoeheLokal * skala * 0.95;
      this.merkeHuelle(geb, echt ? d.glbKasten! : d.ersatzKasten, cy, bau, bau * hoeheLokal * 1.03 * skala * streckY, geruestHoehe);
      if (bau < 1) {
        if (echt) {
          for (const t of d.glb!) t.bau.setze(d.zahlGlbBau, this.m, 0, bau, saat, aktiv, besitzer);
          d.zahlGlbBau++;
        } else if (d.ersatzBau.setze(d.zahlBau, this.m, 0, bau, saat, aktiv, besitzer)) d.zahlBau++;
        // Gerüst etwas größer als die Grundfläche, so hoch wie der Bau gerade ist (+ ein Stück).
        schreibeMatrix(this.m, 0, cx, cy, cz, dreh, n * 0.86, geruestHoehe);
        if (this.gerueste.setze(nG, this.m, 0, 0, 0, 0, 0)) nG++;
        schreibeMatrix(this.m, 0, cx, cy + 0.005, cz, dreh, n * 0.95);
        if (this.baustellen.setze(nS, this.m, 0, 0, 0, 0, 0)) nS++;
        continue;
      }
      if (echt) {
        for (const t of d.glb!) t.fertig.setze(d.zahlGlb, this.m, 0, 1, saat, aktiv, besitzer);
        d.zahlGlb++;
      } else if (d.ersatzFertig.setze(d.zahlFertig, this.m, 0, 1, saat, aktiv, besitzer)) d.zahlFertig++;
      // Rauch und Lichter aus den Ersatzdaten (gelten auch für echte Modelle ungefähr).
      const c = Math.cos(dreh);
      const s = Math.sin(dreh);
      const k = n / d.ersatz.groesse;
      // Nicht jeder Ofen brennt: etwa jeder zweite Kamin raucht.
      if (geb.aktiv && abst < 140 && (d.ersatz.kamine.length && (saat < 0.55 || d.ersatz.groesse > 1))) {
        for (const p of d.ersatz.kamine) {
          v.set(cx + (p.x * c + p.z * s) * k, cy + p.y * k, cz + (-p.x * s + p.z * c) * k);
          for (let i = 0; i < rauchDichte; i++) {
            schreibeMatrix(this.m, 0, v.x, v.y, v.z, 0, 1);
            if (this.rauch.setze(nR, this.m, 0, i / rauchDichte, saat, 0.8 + k * 0.2, 0)) nR++;
          }
        }
      }
      if (this.g.uNacht.value > 0.1) {
        for (const p of d.ersatz.lichter) {
          v.set(cx + (p.x * c + p.z * s) * k, cy + p.y * k, cz + (-p.x * s + p.z * c) * k);
          schreibeMatrix(this.m, 0, v.x, v.y, v.z, 0, 1);
          if (this.glut.setze(nL, this.m, 0, 0.28 * k + 0.14, saat, 0.75, 0)) nL++;
        }
      }
    }
    // Straßenlaternen
    let nLat = 0;
    for (const p of this.laternenOrte) {
      if (!kugelSichtbar(b.frustum, p.x, p.y + 0.3, p.z, 0.6)) continue;
      schreibeMatrix(this.m, 0, p.x, p.y, p.z, 0, 1);
      if (this.laternen.setze(nLat, this.m, 0, 1, hash01(p.x * 10, p.z * 10), 0, 0)) nLat++;
      if (this.g.uNacht.value > 0.1) {
        schreibeMatrix(this.m, 0, p.x, p.y + 0.44, p.z, 0, 1);
        if (this.glut.setze(nL, this.m, 0, 0.42, p.x, 1, 0)) nL++;
      }
    }
    this.laternen.schliesse(nLat);
    for (const d of this.arten.values()) {
      d.ersatzFertig.schliesse(d.zahlFertig);
      d.ersatzBau.schliesse(d.zahlBau);
      if (d.glb) for (const t of d.glb) {
        t.fertig.schliesse(d.zahlGlb);
        t.bau.schliesse(d.zahlGlbBau);
      }
    }
    this.gerueste.schliesse(nG);
    this.baustellen.schliesse(nS);
    this.rauch.schliesse(nR);
    this.glut.schliesse(nL);
    // Rauch nimmt das Licht der Tageszeit an (siehe setzeRauchLicht).
    const rf = (this.rauch.mesh.material as THREE.ShaderMaterial).uniforms.uFarbe.value as THREE.Color;
    rf.copy(this.rauchLicht);
  }

  entsorge(): void {
    this.entsorgt = true;
    // Die GLB-Stoffe einer Art sind Klone desselben Grundstoffs und teilen ihre Texturen: jede nur einmal.
    const gesehen = new Set<unknown>();
    for (const d of this.arten.values()) {
      d.ersatzFertig.entsorge();
      d.ersatzBau.entsorge();
      d.ersatz.geometrie.dispose();
      if (d.glb) for (const t of d.glb) {
        t.fertig.entsorge();
        t.bau.entsorge();
      }
      for (const s of d.stoffe) entsorgeStoff(s, gesehen);
    }
    for (const t of [this.gerueste, this.baustellen, this.rauch, this.glut, this.laternen]) {
      t.entsorge();
      // Gerüst und Bauplatz teilen sich den Holzstoff; `gesehen` gibt ihn nur einmal frei.
      entsorgeStoff(t.mesh.material as THREE.Material, gesehen);
    }
    this.huellen.clear();
  }
}

/** Laternenpfahl, Leuchte bei y ≈ 0,44. */
function ersatzLaterne(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const glanz: number[] = [];
  const teil: number[] = [];
  const box = (cx: number, y0: number, cz: number, sx: number, sy: number, sz: number, farbe: string, gl = 0) => {
    const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
    g.translate(cx, y0 + sy / 2, cz);
    const c = new THREE.Color(farbe);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
      glanz.push(gl);
      teil.push(0);
    }
    g.dispose();
  };
  box(0, 0, 0, 0.035, 0.42, 0.035, '#3a3530');
  box(0, 0.4, 0, 0.08, 0.08, 0.08, '#ffd27a', 1);
  box(0, 0.48, 0, 0.1, 0.02, 0.1, '#3a3530');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aGlanz', new THREE.Float32BufferAttribute(glanz, 1));
  g.setAttribute('aTeil', new THREE.Float32BufferAttribute(teil, 1));
  return g;
}

export type { BuehnenGebaeude };
