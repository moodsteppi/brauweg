/**
 * Gebäude: je Art ein Topf Instanzen (fertig) und einer für Baustellen.
 * Echte Modelle kommen in zwei Detailstufen (GLTFLoader im Hintergrund, je
 * Art genau einmal): `/brosiedler/modelle/<art>.glb` nah, `<art>-mittel.glb`
 * dahinter und `<art>-fern.glb` ganz draußen (siehe `STUFEN`). Das Ersatzmodell aus `modelle.ts` steht
 * nur, solange keine Stufe geladen ist oder das Budget erschöpft ist.
 *
 * Bauen: Das Modell wächst von unten (alles über `bau × Höhe` wird
 * verworfen, die Innenseite zeigt rohes Holz), darum steht ein Gerüst, am
 * Boden liegen Bretter und Steine. Fertige Betriebe rauchen, wenn sie
 * arbeiten; nachts leuchten Fenster und Laternen.
 */

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { alsFloat } from './geometrie';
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
uniform vec4 uAkzent;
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
// Leuchtkarte eines echten Modells (emissiveMap im glb) brennt nur nachts. In der Ferne kräftiger:
// Die Fenster sind dann kleiner als ein Pixel, die Mipmaps mitteln sie mit der dunklen Wand weg,
// und die Stadt sah von weitem fast unbeleuchtet aus.
// Die Fernverstärkung war bis zum 29.11.2026 2,6-fach; mit der niedrigen Bloom-Schwelle von damals
// überstrahlten die Fenster dann die ganze Fassade.
totalEmissiveRadiance *= smoothstep(0.15, 0.7, uNacht) * 2.2 * (1.0 + 0.9 * smoothstep(18.0, 90.0, length(vWelt - cameraPosition)));
#endif
{
  // Nicht jedes Fenster ist an: Zufall je Fensterort und Gebäude.
  float h = fract(sin(dot(floor(vWelt * 5.0).xz + vExtra.y * 13.0, vec2(41.3, 289.1))) * 43758.5453);
  float an = step(0.28, h) * step(0.999, vExtra.x);
  float flackern = 0.85 + 0.15 * sin(uZeit * 3.0 + h * 40.0);
  totalEmissiveRadiance += vec3(1.0, 0.6, 0.26) * vGlanz * smoothstep(0.15, 0.7, uNacht) * an * 2.2 * flackern;
}
`;

/**
 * Nachts ein kühles Streiflicht auf Kanten und Flächen, die von der Kamera wegkippen (Mondlicht).
 * Ohne es soffen Gebäudekanten in der Nacht ab, und von einem Haus blieben nur die Fenster.
 * Dazu der Akzent je Gebäudeart (`AKZENT`): ein schwacher Saum, der mit der Entfernung wächst,
 * damit Kontor, Markt und die großen Werkstätten aus der Spielhöhe herausstehen.
 */
const GEB_LICHT = /* glsl */ `
{
  float kante = pow(1.0 - saturate(dot(normal, geometryViewDir)), 2.6);
  float hell = 0.45 + 0.55 * dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  reflectedLight.indirectDiffuse += vec3(0.26, 0.34, 0.56) * kante * smoothstep(0.6, 1.0, uNacht) * hell * 0.42;
  float fern = smoothstep(14.0, 48.0, length(vWelt - cameraPosition));
  // An der Helligkeit des Stoffs: In der Abenddämmerung färbte ein fester Saum ganze Fassaden.
  reflectedLight.indirectDiffuse += uAkzent.rgb * kante * uAkzent.a * fern * hell * (1.0 - 0.6 * uNacht);
}
`;

/** Eine geladene Detailstufe einer Art (volles Modell oder Fernmodell). */
interface Stufe {
  /** Je Teilnetz ein Topf (fertig, Bau). */
  toepfe: { fertig: Instanzen; bau: Instanzen }[];
  /** Höhe bei Grundfläche `standardGroesse` (Modellraum der Bühne). */
  hoehe: number;
  /** Hüllquader im Modellraum (fürs Antippen, siehe `huelle`). */
  kasten: THREE.Box3;
  zahl: number;
  zahlBau: number;
  /**
   * Nur beim Fernmodell: Schattenstellvertreter für die voll gezeichneten Häuser derselben Art.
   * Dieselbe Form, aber nur im Schattendurchgang (`nurSchatten`); die vollen Modelle werfen dann
   * selbst keinen Schatten. Sonst kostete die Schattenkarte noch einmal alle vollen Dreiecke —
   * bei 90 vollen Häusern rund 450 000 je Bild.
   */
  schatten: Instanzen[];
  zahlSchatten: number;
}

type StufenName = 'voll' | 'mittel' | 'fern';

/** Was der Bau-Geist von einer Gebäudeart braucht (siehe `Gebaeude.modellFuer`). */
export interface GeistModell {
  geometrien: THREE.BufferGeometry[];
  karten: (THREE.Texture | null)[];
  groesse: number;
  hoehe: number;
}

interface ArtDaten {
  ersatz: Modell;
  ersatzFertig: Instanzen;
  ersatzBau: Instanzen;
  zahlFertig: number;
  zahlBau: number;
  /** Volles Modell (`<art>.glb`, 4000–6500 Dreiecke) — nur nah und mit Budget. */
  voll: Stufe | null;
  /**
   * Mittelstufe (`<art>-mittel.glb`, 1800–3200 Dreiecke): das volle Modell, mit seiner Textur
   * vereinfacht (seit 05.12.2026). Das Fernmodell ist neu eingefärbt und hat Splitter im Dach; aus
   * mittlerer Entfernung sah man das, sobald das Budget der vollen Modelle erschöpft war.
   */
  mittel: Stufe | null;
  mittelWartet: GLTF | null;
  /** Fernmodell (`<art>-fern.glb`, 800–1500 Dreiecke) — überall sonst. */
  fern: Stufe | null;
  /** Rohmaße des vollen Modells (glb-Raum); das Fernmodell wird damit eingepasst, damit es deckungsgleich steht. */
  vollRoh: { mitte: THREE.Vector3; boden: number; groesse: THREE.Vector3 } | null;
  /** Ladezustand je Stufe: Das Fernmodell wartet auf das volle (siehe `vollRoh`). */
  vollFertig: boolean;
  fernWartet: GLTF | null;
  /** Rauch und Lichter, auf das echte Modell gesetzt (Modellraum, Grundfläche `standardGroesse`). */
  modellKamine: THREE.Vector3[] | null;
  modellLichter: THREE.Vector3[] | null;
  /** Gleichmäßige Zusatzgröße des Ersatzhauses, damit es die Grundfläche des echten Modells füllt (siehe `ersatzAngleichen`). */
  ersatzGroesse: number;
  /** Alle Stoffe dieser Art, auch die Tiefenstoffe der Baustellen — `entsorge` gibt sie frei. */
  stoffe: THREE.Material[];
  /** Hüllquader des Ersatzmodells in Modellkoordinaten (fürs Antippen, siehe `huelle`). */
  ersatzKasten: THREE.Box3;
}

/**
 * Detailstufen je Qualität. Gemessen wird `abst / √groesse` (große Gebäude wechseln später):
 * - bis `nah` steht das volle Modell, höchstens `budget` Stück (die nächsten zuerst),
 * - bis `mittel` die Mittelstufe, höchstens `mittelBudget` Stück (wieder die nächsten zuerst),
 * - sonst das Fernmodell, bis ganz hinaus zur Weltkarte: Es hat kaum mehr Dreiecke als das
 *   Ersatzhaus (Ersatz 350–2600, fern 800–1500) und kostet genauso einen Draw Call je Art.
 * - Fehlt das Fernmodell einer Art noch, nimmt die Bühne auch in der Ferne das volle, bis
 *   insgesamt `budgetOhneFern` volle Modelle stehen; erst der Rest wird Ersatzhaus.
 *
 * Vorher galt „nur bei abst < 26 und Kameraabstand < 32“: Im Spiel steht die Kamera fast immer
 * weiter weg, man sah die echten Modelle praktisch nie (Anspielen am 29.11.2026).
 */
const STUFEN: Record<Qualitaet, { nah: number; budget: number; budgetOhneFern: number; mittel: number; mittelBudget: number }> = {
  hoch: { nah: 46, budget: 90, budgetOhneFern: 160, mittel: 64, mittelBudget: 220 },
  mittel: { nah: 32, budget: 45, budgetOhneFern: 100, mittel: 50, mittelBudget: 140 },
  niedrig: { nah: 0, budget: 0, budgetOhneFern: 60, mittel: 34, mittelBudget: 70 },
};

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
varying float vBoden;
void main() {
  vec3 ort = instanceMatrix[3].xyz;
  vec3 rechts = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 oben = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float s = aExtra.x * (0.95 + 0.05 * sin(uZeit * 5.0 + aExtra.y * 30.0));
  vUv = uv;
  vStaerke = smoothstep(0.2, 0.75, uNacht) * aExtra.z;
  vBoden = aExtra.w;
  if (aExtra.w > 0.5) {
    // Lichtfleck einer Laterne auf dem Weg: flach liegend, damit das warme Licht sichtbar an ihr hängt.
    vec3 p = ort + vec3(position.x, 0.0, -position.y) * s;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  } else {
    vec3 p = ort + (rechts * position.x + oben * position.y) * s;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    mv.xyz += normalize(-mv.xyz) * 0.15;
    gl_Position = projectionMatrix * mv;
  }
}
`;

const GLUT_F = /* glsl */ `
varying vec2 vUv;
varying float vStaerke;
varying float vBoden;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  // Hof: kleiner, harter Kern statt weiter Glocke. Boden: weicher, schwacher Lichtfleck.
  float a = vBoden > 0.5 ? pow(max(0.0, 1.0 - r), 1.6) * 0.32 : pow(max(0.0, 1.0 - r), 3.0) * 1.1;
  a *= vStaerke;
  if (a < 0.005) discard;
  gl_FragColor = vec4(vec3(1.0, 0.66, 0.3) * a, 1.0);
}
`;

/**
 * Akzent je Gebäudeart (Farbe, Stärke): ein Saum an den Kanten, der erst aus mittlerer Entfernung
 * greift (`GEB_LICHT`). Aus der Spielhöhe rückten die Dächer farblich zusammen, und Kontor, Markt
 * oder Werft fand man nur über die Form (Bewertung 29.11.2026, Prio 9). Wohnhäuser bleiben ohne.
 */
const AKZENT: Record<string, [string, number]> = {
  kontor: ['#ffd27a', 0.38],
  marktplatz: ['#ffcf6a', 0.34],
  lagerhaus: ['#ffd27a', 0.2],
  werft: ['#bfe2ff', 0.24],
  kapelle: ['#eef2ff', 0.26],
  wirtshaus: ['#ffc080', 0.18],
  badehaus: ['#c8eef0', 0.18],
  muehle: ['#fff0c8', 0.2],
  saegewerk: ['#ffd0a0', 0.15],
  schmiede: ['#ffb080', 0.15],
  brauerei: ['#ffd090', 0.15],
  baeckerei: ['#ffd8a0', 0.15],
  ziegelei: ['#ffb090', 0.15],
  weberei: ['#f0dcc8', 0.15],
  glashuette: ['#d0f0ff', 0.15],
};

function akzentFuer(art: string): THREE.Vector4 {
  const a = AKZENT[art];
  if (!a) return new THREE.Vector4(0, 0, 0, 0);
  const c = new THREE.Color(a[0]);
  return new THREE.Vector4(c.r, c.g, c.b, a[1]);
}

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
  /** Stand des Stadtbilds, aus dem die Laternen an Platz, Steg und Tor stammen. */
  private laternenStadt = -1;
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
  /** Je Gebäude das Detailmaß im laufenden Bild (−1 = nicht sichtbar) und Puffer für die Budgetgrenzen. */
  private mass = new Float32Array(0);
  private nahMasse = new Float32Array(0);
  private ohneMasse = new Float32Array(0);
  private mittelMasse = new Float32Array(0);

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
  private stoffFuer(hoehe: number, rotor: THREE.Vector3 | undefined, baustelle: boolean, basis?: THREE.MeshStandardMaterial, art = ''): THREE.MeshStandardMaterial {
    const m = basis ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
    if (baustelle) {
      m.side = THREE.DoubleSide;
      m.defines = { ...(m.defines ?? {}), BAUSTELLE: 1 };
    }
    if (basis) m.defines = { ...(m.defines ?? {}), ECHTES_MODELL: 1 };
    return patche(m, this.g, {
      name: `brosiedler-geb${baustelle ? '-bau' : ''}${basis ? '-glb' : ''}`,
      uniforms: { uHoehe: { value: hoehe }, uRotor: { value: rotor ?? new THREE.Vector3(0, -99, 0) }, uAkzent: { value: akzentFuer(art) } },
      vertexKopf: GEB_VERTEX_KOPF,
      vertexForm: GEB_VERTEX_FORM,
      fragmentKopf: GEB_FRAGMENT_KOPF,
      fragmentFarbe: GEB_FRAGMENT_FARBE,
      fragmentLeuchten: GEB_LEUCHTEN,
      fragmentLicht: GEB_LICHT,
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
    const fertigStoff = this.stoffFuer(ersatz.hoehe, ersatz.rotor, false, undefined, art);
    const bauStoff = this.stoffFuer(ersatz.hoehe, ersatz.rotor, true);
    // Groß genug für eine ganze Weltkarte voller Hütten (alle Spieler): Ein voller Topf ließe Häuser weg.
    const ersatzFertig = new Instanzen(ersatz.geometrie, fertigStoff, 1500);
    const ersatzBau = new Instanzen(ersatz.geometrie, bauStoff, 120);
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
      zahlFertig: 0,
      zahlBau: 0,
      voll: null,
      mittel: null,
      mittelWartet: null,
      fern: null,
      vollRoh: null,
      vollFertig: false,
      fernWartet: null,
      modellKamine: null,
      modellLichter: null,
      ersatzGroesse: 1,
      stoffe: [fertigStoff, bauStoff, tiefe],
      ersatzKasten: ersatz.geometrie.boundingBox!.clone(),
    };
    this.arten.set(art, d);
    this.ladeModelle(art, d);
    return d;
  }

  /**
   * Lädt beide Detailstufen im Hintergrund: `<art>.glb` (voll) und `<art>-fern.glb`.
   * Das Fernmodell wird mit den Maßen des vollen eingepasst (beide kommen aus derselben
   * Form, das vereinfachte ist aber ein paar Prozent schmaler oder niedriger) — sonst
   * spränge das Haus beim Wechsel der Stufe sichtbar. Darum wartet es auf das volle.
   * Fehlt eine Datei, bleibt die andere Stufe bzw. das Ersatzhaus.
   */
  private ladeModelle(art: string, d: ArtDaten): void {
    const meldeFehler = (datei: string, fehler: unknown) => {
      // Noch kein Modell — Ersatz bleibt. Nur echte Fehler melden, nicht „Datei fehlt“ (Vite liefert dann HTML).
      const text = String((fehler as Error)?.message ?? fehler);
      if (import.meta.env.DEV && !/Unexpected token|not valid JSON|404/.test(text)) console.warn(`[Bühne] Modell ${datei}: ${text}`);
    };
    const vollErledigt = () => {
      d.vollFertig = true;
      const wartet = d.fernWartet;
      d.fernWartet = null;
      if (wartet) this.fernEinbauen(art, d, wartet);
      const mWartet = d.mittelWartet;
      d.mittelWartet = null;
      if (mWartet) this.mittelEinbauen(art, d, mWartet);
    };
    this.lader.load(
      `/brosiedler/modelle/${art}.glb`,
      (gltf) => {
        if (this.entsorgt) {
          entsorgeSzene(gltf.scene);
          return;
        }
        gltf.scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(gltf.scene);
        d.vollRoh = { mitte: box.getCenter(new THREE.Vector3()), boden: box.min.y, groesse: box.getSize(new THREE.Vector3()) };
        d.voll = this.baueStufe(art, d, gltf, d.vollRoh, 'voll');
        vollErledigt();
      },
      undefined,
      (fehler) => {
        meldeFehler(`${art}.glb`, fehler);
        vollErledigt();
      },
    );
    this.lader.load(
      `/brosiedler/modelle/${art}-fern.glb`,
      (gltf) => {
        if (this.entsorgt) {
          entsorgeSzene(gltf.scene);
          return;
        }
        if (d.vollFertig) this.fernEinbauen(art, d, gltf);
        else d.fernWartet = gltf;
      },
      undefined,
      (fehler) => meldeFehler(`${art}-fern.glb`, fehler),
    );
    this.lader.load(
      `/brosiedler/modelle/${art}-mittel.glb`,
      (gltf) => {
        if (this.entsorgt) {
          entsorgeSzene(gltf.scene);
          return;
        }
        if (d.vollFertig) this.mittelEinbauen(art, d, gltf);
        else d.mittelWartet = gltf;
      },
      undefined,
      (fehler) => meldeFehler(`${art}-mittel.glb`, fehler),
    );
  }

  /** Die Mittelstufe kommt aus derselben Datei wie das volle Modell und wird wie das Fernmodell eingepasst. */
  private mittelEinbauen(art: string, d: ArtDaten, gltf: GLTF): void {
    if (this.entsorgt) {
      entsorgeSzene(gltf.scene);
      return;
    }
    gltf.scene.updateMatrixWorld(true);
    d.mittel = this.baueStufe(art, d, gltf, d.vollRoh ?? rohMasse(gltf), 'mittel');
    this.schattenUeberStellvertreter(d);
  }

  /**
   * Volle und mittlere Modelle werfen ihren Schatten über den Stellvertreter des Fernmodells
   * (siehe `Stufe.schatten`), sobald es den gibt — sonst kostete die Schattenkarte ihre Dreiecke noch einmal.
   */
  private schattenUeberStellvertreter(d: ArtDaten): void {
    if (!d.fern?.schatten.length) return;
    for (const st of [d.voll, d.mittel]) if (st) for (const t of st.toepfe) t.fertig.mesh.castShadow = false;
  }

  private fernEinbauen(art: string, d: ArtDaten, gltf: GLTF): void {
    if (this.entsorgt) {
      entsorgeSzene(gltf.scene);
      return;
    }
    gltf.scene.updateMatrixWorld(true);
    d.fern = this.baueStufe(art, d, gltf, d.vollRoh ?? rohMasse(gltf), 'fern');
    this.schattenUeberStellvertreter(d);
  }

  /** Baut aus einer geladenen Szene die Töpfe einer Detailstufe (Grundfläche auf n × 0,92, Fuß auf y = 0). */
  private baueStufe(art: string, d: ArtDaten, gltf: GLTF, roh: { mitte: THREE.Vector3; boden: number; groesse: THREE.Vector3 }, name: StufenName): Stufe | null {
    const n = standardGroesse(art);
    const s = (n * 0.92) / Math.max(roh.groesse.x, roh.groesse.z, 1e-3);
    const anpassen = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-roh.mitte.x, -roh.boden, -roh.mitte.z));
    const hoehe = roh.groesse.y * s;
    const kasten = new THREE.Box3();
    const netze: { geo: THREE.BufferGeometry; basis: THREE.MeshStandardMaterial }[] = [];
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geo = alsFloat(mesh.geometry.clone());
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(anpassen, mesh.matrixWorld));
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      kasten.union(geo.boundingBox!);
      netze.push({ geo, basis: (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial });
    });
    if (!netze.length) {
      entsorgeSzene(gltf.scene);
      return null;
    }
    // Rauch und Lichter einmal auf das echte Modell setzen — am liebsten aus dem vollen.
    if (name === 'voll' || !d.modellKamine) {
      d.modellKamine = modellKamine(d.ersatz, netze.map((x) => x.geo), n);
      d.modellLichter = modellLichter(d.ersatz, netze, hoehe, n);
      ersatzAngleichen(d, netze, kasten);
    }
    const toepfe: Stufe['toepfe'] = [];
    const schatten: Instanzen[] = [];
    for (const { geo, basis } of netze) {
      // Atlas polstern, damit die Mipmaps keinen Hintergrund in die Farbinseln mischen.
      if (basis.map) {
        const gepolstert = polstereTextur(basis.map, geo);
        if (gepolstert) {
          basis.map.dispose();
          basis.map = gepolstert;
        } else basis.map.anisotropy = 8;
      }
      const fertigStoff = this.stoffFuer(hoehe, undefined, false, basis.clone(), art);
      const bauStoff = this.stoffFuer(hoehe, undefined, true, basis.clone());
      // Volle Modelle sind durch das Budget begrenzt; die Fernstufe trägt notfalls die ganze Weltkarte.
      const fertig = new Instanzen(geo, fertigStoff, name === 'voll' ? 400 : name === 'mittel' ? 600 : 1500);
      const bau = new Instanzen(geo, bauStoff, 120);
      for (const t of [fertig, bau]) {
        t.mesh.castShadow = true;
        t.mesh.receiveShadow = true;
        t.mesh.name = `${art}-${name}`;
        this.objekt.add(t.mesh);
      }
      const tiefe = this.tiefeFuer(hoehe);
      bau.mesh.customDepthMaterial = tiefe;
      d.stoffe.push(fertigStoff, bauStoff, tiefe);
      toepfe.push({ fertig, bau });
      if (name === 'fern') {
        // Stellvertreter für volle UND mittlere Modelle derselben Art (Budgets 90 + 220 auf „hoch“).
        const sch = new Instanzen(geo, fertigStoff, 800);
        sch.mesh.castShadow = true;
        sch.mesh.receiveShadow = false;
        sch.mesh.name = `${art}-schatten`;
        nurSchatten(sch.mesh);
        this.objekt.add(sch.mesh);
        schatten.push(sch);
      }
    }
    return { toepfe, hoehe: Math.max(kasten.max.y, 0.1), kasten, zahl: 0, zahlBau: 0, schatten, zahlSchatten: 0 };
  }

  /**
   * Geometrie(n) für den Bau-Geist einer Art, dazu je Geometrie die Farbtextur des echten Modells
   * (null = Eckfarben, beim Ersatzhaus). Die Texturen gehören weiter den Gebäudestoffen.
   */
  modellFuer(art: string): GeistModell {
    const d = this.art(art);
    const st = d.voll ?? d.mittel ?? d.fern;
    if (st) {
      return {
        geometrien: st.toepfe.map((t) => t.fertig.mesh.geometry),
        karten: st.toepfe.map((t) => (t.fertig.mesh.material as THREE.MeshStandardMaterial).map ?? null),
        groesse: standardGroesse(art),
        hoehe: st.hoehe,
      };
    }
    return { geometrien: [d.ersatz.geometrie], karten: [null], groesse: d.ersatz.groesse, hoehe: d.ersatz.hoehe };
  }

  /** Zum Nachmessen: wie viele Gebäude im letzten Bild in welcher Detailstufe standen. */
  stufenZahlen(): { voll: number; mittel: number; fern: number; ersatz: number } {
    const z = { voll: 0, mittel: 0, fern: 0, ersatz: 0 };
    for (const d of this.arten.values()) {
      z.ersatz += d.zahlFertig + d.zahlBau;
      if (d.voll) z.voll += d.voll.zahl + d.voll.zahlBau;
      if (d.mittel) z.mittel += d.mittel.zahl + d.mittel.zahlBau;
      if (d.fern) z.fern += d.fern.zahl + d.fern.zahlBau;
    }
    return z;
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
    // Stadtbild: Laternen an den Ecken des Marktplatzes und am Ende der Stege, Fackeln an den Toren.
    this.laternenStadt = w.stadtbildVersion ?? -1;
    const sb = w.stadtbild;
    if (!sb) return;
    for (const d of sb.dinge) {
      if (d.art !== 'laterne') continue;
      // Am Steg steht sie auf den Planken (über dem Wasser), sonst auf dem Boden.
      this.laternenOrte.push(new THREE.Vector3(d.x, Math.max(0.3, hoeheAn(w, d.x, d.z)), d.z));
    }
    for (const t of sb.tore) {
      for (const seite of [-1, 1]) {
        const px = t.x + (t.dreh === 0 ? seite * 0.62 : 0.3);
        const pz = t.z + (t.dreh === 0 ? 0.3 : seite * 0.62);
        this.laternenOrte.push(new THREE.Vector3(px, hoeheAn(w, px, pz), pz));
      }
    }
  }

  aktualisiere(b: Bild): void {
    const w = b.welt;
    this.bildNr++;
    // Abgerissene Gebäude nicht ewig mitschleppen.
    if (this.huellen.size > w.gebaeude.length * 2 + 64) this.huellen.clear();
    if (this.laternenNeu || (w.stadtbildVersion ?? -1) !== this.laternenStadt) this.baueLaternen(w);
    for (const d of this.arten.values()) {
      d.zahlFertig = 0;
      d.zahlBau = 0;
      for (const st of [d.voll, d.mittel, d.fern]) {
        if (!st) continue;
        st.zahl = 0;
        st.zahlBau = 0;
        st.zahlSchatten = 0;
      }
    }
    let nG = 0;
    let nS = 0;
    let nR = 0;
    let nL = 0;
    const stufen = STUFEN[b.qualitaet];
    const rauchDichte = b.qualitaet === 'niedrig' ? 4 : b.qualitaet === 'mittel' ? 7 : 10;
    const v = new THREE.Vector3();

    // 1. Durchgang: sichtbare Gebäude mit ihrem Detailmaß sammeln, Budgetgrenzen für volle Modelle finden.
    const liste = w.gebaeude;
    if (this.mass.length < liste.length) this.mass = new Float32Array(liste.length * 2);
    if (this.nahMasse.length < liste.length) {
      this.nahMasse = new Float32Array(liste.length * 2);
      this.ohneMasse = new Float32Array(liste.length * 2);
      this.mittelMasse = new Float32Array(liste.length * 2);
    }
    let nNah = 0;
    let nOhne = 0;
    let nMittel = 0;
    for (let i = 0; i < liste.length; i++) {
      const geb = liste[i];
      const n = geb.groesse;
      const cx = geb.x + n / 2;
      const cz = geb.y + n / 2;
      const cy = hoeheAn(w, cx, cz);
      if (!kugelSichtbar(b.frustum, cx, cy + 0.5, cz, n * 0.9 + 1.2)) {
        this.mass[i] = -1;
        continue;
      }
      // Große Gebäude sind auf dem Bildschirm größer: Sie bleiben weiter hinaus voll.
      const m = Math.hypot(cx - b.kameraPos.x, cy - b.kameraPos.y, cz - b.kameraPos.z) / Math.sqrt(n);
      this.mass[i] = m;
      const d = this.art(geb.art);
      if (!d.voll) continue;
      if (d.fern) {
        if (m < stufen.nah) this.nahMasse[nNah++] = m;
        if (d.mittel && m < stufen.mittel) this.mittelMasse[nMittel++] = m;
      } else this.ohneMasse[nOhne++] = m;
    }
    const grenzeNah = budgetGrenze(this.nahMasse, nNah, stufen.budget);
    // Die nächsten werden voll; das Mittelbudget zählt erst dahinter.
    const grenzeMittel = budgetGrenze(this.mittelMasse, nMittel, stufen.mittelBudget + Math.min(nNah, stufen.budget));
    const grenzeOhne = budgetGrenze(this.ohneMasse, nOhne, Math.max(0, stufen.budgetOhneFern - Math.min(nNah, stufen.budget)));
    let vollFrei = stufen.budgetOhneFern;
    // Fester Zähler zusätzlich zur Grenze: Gleich weite Häuser an der Grenze und volle Plätze von Arten
    // ohne Mittelstufe ließen das Budget sonst überlaufen (codex-Prüflauf 05.12.2026).
    let mittelFrei = stufen.mittelBudget;

    // 2. Durchgang: Stufe wählen und schreiben.
    for (let i = 0; i < liste.length; i++) {
      const m = this.mass[i];
      if (m < 0) continue;
      const geb = liste[i];
      const d = this.art(geb.art);
      const n = geb.groesse;
      const cx = geb.x + n / 2;
      const cz = geb.y + n / 2;
      const cy = hoeheAn(w, cx, cz);
      const dreh = (geb.drehung % 4) * (Math.PI / 2);
      const voll = !!d.voll && vollFrei > 0 && (d.fern ? m < stufen.nah && m <= grenzeNah : m <= grenzeOhne);
      const mittel = !voll && mittelFrei > 0 && !!d.mittel && !!d.fern && m < stufen.mittel && m <= grenzeMittel;
      if (mittel) mittelFrei--;
      const st: Stufe | null = voll ? d.voll : mittel ? d.mittel : d.fern;
      if (voll) vollFrei--;
      const modell = st ?? d.voll ?? d.fern;
      const skala = st ? n / standardGroesse(geb.art) : (n / d.ersatz.groesse) * (modell ? d.ersatzGroesse : 1);
      // Steht noch das Ersatzhaus, wird es auf die Höhe des echten Modells gestreckt
      // (halb, damit Fenster nicht verzerren) — so springt die Silhouette beim Wechsel weniger.
      const streckY = !st && modell ? Math.sqrt((modell.hoehe * (n / standardGroesse(geb.art))) / (d.ersatz.hoehe * skala)) : 1;
      // Stadtbild: Häuser am Markt etwas höher, Hütten am Rand flacher (nur in der Höhe gestreckt).
      const hf = geb.hoeheFaktor ?? 1;
      schreibeMatrix(this.m, 0, cx, cy, cz, dreh, skala, skala * streckY * hf);
      const bau = Math.max(0, Math.min(1, geb.bau));
      const saat = hash01(geb.id, 17);
      const besitzer = geb.besitzer === 0 ? 0 : 1;
      const aktiv = geb.aktiv ? 1 : 0;
      const abst = m * Math.sqrt(n);
      const hoeheLokal = st ? st.hoehe : d.ersatz.hoehe;
      const geruestHoehe = Math.max(0.25, Math.min(1, bau + 0.3)) * hoeheLokal * skala * 0.95 * hf;
      this.merkeHuelle(geb, st ? st.kasten : d.ersatzKasten, cy, bau, bau * hoeheLokal * 1.03 * skala * streckY * hf, geruestHoehe);
      if (bau < 1) {
        if (st) {
          if (st.zahlBau < st.toepfe[0].bau.kapazitaet) {
            for (const t of st.toepfe) t.bau.setze(st.zahlBau, this.m, 0, bau, saat, aktiv, besitzer);
            st.zahlBau++;
          }
        } else if (d.ersatzBau.setze(d.zahlBau, this.m, 0, bau, saat, aktiv, besitzer)) d.zahlBau++;
        // Gerüst etwas größer als die Grundfläche, so hoch wie der Bau gerade ist (+ ein Stück).
        schreibeMatrix(this.m, 0, cx, cy, cz, dreh, n * 0.86, geruestHoehe);
        if (this.gerueste.setze(nG, this.m, 0, 0, 0, 0, 0)) nG++;
        schreibeMatrix(this.m, 0, cx, cy + 0.005, cz, dreh, n * 0.95);
        if (this.baustellen.setze(nS, this.m, 0, 0, 0, 0, 0)) nS++;
        continue;
      }
      if (st) {
        if (st.zahl < st.toepfe[0].fertig.kapazitaet) {
          for (const t of st.toepfe) t.fertig.setze(st.zahl, this.m, 0, 1, saat, aktiv, besitzer);
          st.zahl++;
        }
        const f = d.fern;
        if (st !== f && f && f.schatten.length && f.zahlSchatten < f.schatten[0].kapazitaet) {
          for (const t of f.schatten) t.setze(f.zahlSchatten, this.m, 0, 1, saat, aktiv, besitzer);
          f.zahlSchatten++;
        }
      } else if (d.ersatzFertig.setze(d.zahlFertig, this.m, 0, 1, saat, aktiv, besitzer)) d.zahlFertig++;
      // Rauch und Lichter: am echten Modell aus dessen Form (siehe `modellKamine`/`modellLichter`),
      // sonst aus den Ersatzdaten.
      const c = Math.cos(dreh);
      const s = Math.sin(dreh);
      const echt = !!st && !!d.modellKamine;
      const k = skala;
      const kamine = echt ? d.modellKamine! : d.ersatz.kamine;
      // Nicht jeder Ofen brennt: etwa jeder zweite Kamin raucht.
      if (geb.aktiv && abst < 140 && kamine.length && (saat < 0.55 || d.ersatz.groesse > 1)) {
        for (const p of kamine) {
          v.set(cx + (p.x * c + p.z * s) * k, cy + p.y * k * (echt ? 1 : streckY) * hf, cz + (-p.x * s + p.z * c) * k);
          for (let j = 0; j < rauchDichte; j++) {
            schreibeMatrix(this.m, 0, v.x, v.y, v.z, 0, 1);
            if (this.rauch.setze(nR, this.m, 0, j / rauchDichte, saat, 0.8 + k * 0.2, 0)) nR++;
          }
        }
      }
      if (this.g.uNacht.value > 0.1) {
        const lichter = echt && d.modellLichter ? d.modellLichter : d.ersatz.lichter;
        // Am echten Modell sitzen die Lichter an Fenstern und Türen: kleine Höfe (bis 29.11.2026
        // fast doppelt so groß — sie verdeckten die Fassade, an der sie hingen).
        const hof = echt ? 0.13 * k + 0.06 : 0.18 * k + 0.08;
        for (const p of lichter) {
          v.set(cx + (p.x * c + p.z * s) * k, cy + p.y * k * (echt ? 1 : streckY) * hf, cz + (-p.x * s + p.z * c) * k);
          schreibeMatrix(this.m, 0, v.x, v.y, v.z, 0, 1);
          if (this.glut.setze(nL, this.m, 0, hof, saat, 0.75, 0)) nL++;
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
        if (this.glut.setze(nL, this.m, 0, 0.26, p.x, 1, 0)) nL++;
        // Und der Lichtfleck darunter auf dem Weg.
        schreibeMatrix(this.m, 0, p.x, p.y + 0.035, p.z, 0, 1);
        if (this.glut.setze(nL, this.m, 0, 2.4, p.x, 1, 1)) nL++;
      }
    }
    this.laternen.schliesse(nLat);
    for (const d of this.arten.values()) {
      d.ersatzFertig.schliesse(d.zahlFertig);
      d.ersatzBau.schliesse(d.zahlBau);
      for (const st of [d.voll, d.mittel, d.fern]) {
        if (!st) continue;
        for (const t of st.toepfe) {
          t.fertig.schliesse(st.zahl);
          t.bau.schliesse(st.zahlBau);
        }
        for (const t of st.schatten) t.schliesse(st.zahlSchatten);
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
      for (const st of [d.voll, d.mittel, d.fern]) {
        if (!st) continue;
        for (const t of st.toepfe) {
          t.fertig.entsorge();
          t.bau.entsorge();
        }
        for (const t of st.schatten) t.entsorge();
      }
      if (d.fernWartet) entsorgeSzene(d.fernWartet.scene, gesehen);
      d.fernWartet = null;
      if (d.mittelWartet) entsorgeSzene(d.mittelWartet.scene, gesehen);
      d.mittelWartet = null;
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

/** Rohmaße einer Szene (Mitte, Fuß, Größe), falls das volle Modell fehlt. */
function rohMasse(gltf: GLTF): { mitte: THREE.Vector3; boden: number; groesse: THREE.Vector3 } {
  const box = new THREE.Box3().setFromObject(gltf.scene);
  return { mitte: box.getCenter(new THREE.Vector3()), boden: box.min.y, groesse: box.getSize(new THREE.Vector3()) };
}

/**
 * Ein Topf, der nur in die Schattenkarte zeichnet: Im Hauptdurchgang steht seine Anzahl für den
 * Aufruf auf 0 (`onBeforeRender` läuft nur dort, der Schattendurchgang ruft `onBeforeShadow`).
 * three kennt keinen Schalter „nur Schatten“; Ebenen helfen nicht, weil die Schattenkarte die
 * Ebenen der Hauptkamera prüft.
 */
function nurSchatten(mesh: THREE.InstancedMesh): void {
  let zahl = 0;
  mesh.onBeforeRender = () => {
    zahl = mesh.count;
    mesh.count = 0;
  };
  mesh.onAfterRender = () => {
    mesh.count = zahl;
  };
}

/**
 * Größtes erlaubtes Detailmaß, damit höchstens `budget` der `anzahl` Werte darunter liegen
 * (die nächsten gewinnen). Sortiert nur, wenn das Budget überhaupt knapp ist.
 */
export function budgetGrenze(masse: Float32Array, anzahl: number, budget: number): number {
  if (anzahl <= budget) return Infinity;
  if (budget <= 0) return -Infinity;
  const teil = masse.subarray(0, anzahl);
  teil.sort();
  return teil[budget - 1];
}

/**
 * Ersatzhaus an das echte Modell angleichen, damit der Wechsel (Laden, Budget) nicht springt:
 * Es wird so groß, dass es die Grundfläche des Modells ähnlich füllt (die Modelle nutzen fast das
 * ganze Feld, die Ersatzhütte nur gut die Hälfte), und seine Dächer bekommen die mittlere
 * Dachfarbe des Modells — gemessen auf der Textur unter allen nach oben zeigenden Flächen.
 * Die Helligkeitsabstufung je Fläche bleibt erhalten.
 */
function ersatzAngleichen(d: ArtDaten, netze: { geo: THREE.BufferGeometry; basis: THREE.MeshStandardMaterial }[], kasten: THREE.Box3): void {
  const e = d.ersatzKasten;
  const ersatzBreite = Math.max(e.max.x - e.min.x, e.max.z - e.min.z, 1e-3);
  const modellBreite = Math.max(kasten.max.x - kasten.min.x, kasten.max.z - kasten.min.z);
  d.ersatzGroesse = THREE.MathUtils.clamp(modellBreite / ersatzBreite, 0.85, 1.6);
  const dach = mittlereDachfarbe(netze);
  if (!dach) return;
  const geo = d.ersatz.geometrie;
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const col = geo.getAttribute('color') as THREE.BufferAttribute;
  // Dachflächen des Ersatzhauses: geneigt (Sattel-, Walm-, Kegeldach) und nicht am Boden.
  const istDach = (i: number) => nor.getY(i) > 0.3 && nor.getY(i) < 0.97 && pos.getY(i) > 0.15;
  let summe = 0;
  let zahl = 0;
  for (let i = 0; i < pos.count; i++) {
    if (!istDach(i)) continue;
    summe += col.getX(i) * 0.2126 + col.getY(i) * 0.7152 + col.getZ(i) * 0.0722;
    zahl++;
  }
  if (!zahl || summe <= 0) return;
  const mittel = summe / zahl;
  for (let i = 0; i < pos.count; i++) {
    if (!istDach(i)) continue;
    const f = (col.getX(i) * 0.2126 + col.getY(i) * 0.7152 + col.getZ(i) * 0.0722) / mittel;
    col.setXYZ(i, dach.r * f, dach.g * f, dach.b * f);
  }
  col.needsUpdate = true;
}

/** Mittlere Farbe (linear) der nach oben zeigenden Flächen eines Modells, gewichtet nach Fläche. */
function mittlereDachfarbe(netze: { geo: THREE.BufferGeometry; basis: THREE.MeshStandardMaterial }[]): THREE.Color | null {
  if (typeof document === 'undefined') return null;
  const B = 64;
  const leinwand = document.createElement('canvas');
  leinwand.width = B;
  leinwand.height = B;
  const ctx = leinwand.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  let r = 0;
  let g = 0;
  let b = 0;
  let w = 0;
  const a = new THREE.Vector3();
  const b2 = new THREE.Vector3();
  const c = new THREE.Vector3();
  const nn = new THREE.Vector3();
  const farbe = new THREE.Color();
  for (const { geo, basis } of netze) {
    const bild = basis.map?.image as (CanvasImageSource & { width: number }) | undefined;
    const uv = geo.getAttribute('uv');
    if (!bild || !bild.width || !uv) continue;
    try {
      ctx.clearRect(0, 0, B, B);
      ctx.drawImage(bild, 0, 0, B, B);
    } catch {
      continue;
    }
    const px = ctx.getImageData(0, 0, B, B).data;
    const pos = geo.getAttribute('position');
    const index = geo.index;
    const n = index ? index.count : pos.count;
    for (let i = 0; i + 2 < n; i += 3) {
      const i0 = index ? index.getX(i) : i;
      const i1 = index ? index.getX(i + 1) : i + 1;
      const i2 = index ? index.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, i0);
      b2.fromBufferAttribute(pos, i1);
      c.fromBufferAttribute(pos, i2);
      nn.crossVectors(b2.clone().sub(a), c.clone().sub(a));
      const flaeche = nn.length() / 2;
      if (flaeche <= 0) continue;
      // Nach oben geneigt und nicht der Boden — Dächer (die Modelle sind doppelseitig, darum |y|).
      if (Math.abs(nn.y) / (flaeche * 2) < 0.45 || (a.y + b2.y + c.y) / 3 < 0.2) continue;
      const u = (uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3;
      const v = (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3;
      const o = (Math.min(B - 1, Math.max(0, Math.floor((u - Math.floor(u)) * B))) + Math.min(B - 1, Math.max(0, Math.floor((v - Math.floor(v)) * B))) * B) * 4;
      farbe.setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace);
      r += farbe.r * flaeche;
      g += farbe.g * flaeche;
      b += farbe.b * flaeche;
      w += flaeche;
    }
  }
  if (w <= 0) return null;
  // Gebackene Texturen tragen Schatten mit: etwas aufhellen, sonst ist das Ersatzdach dunkler als das echte.
  return new THREE.Color(r / w, g / w, b / w).multiplyScalar(1.25);
}

/**
 * Rauchquellen am echten Modell: Je Schornstein des Ersatzhauses der höchste Punkt des
 * Modells in seiner Nähe (Grundriss). Die Ersatzhöhe passte nicht — der Rauch stand mitten
 * in der Luft oder kam aus der Wand, weil die Modelle anders gebaut und höher sind.
 */
export function modellKamine(ersatz: Pick<Modell, 'kamine'>, geos: THREE.BufferGeometry[], n: number): THREE.Vector3[] {
  const r = 0.24 * n;
  const aus: THREE.Vector3[] = [];
  for (const k of ersatz.kamine) {
    let best: THREE.Vector3 | null = null;
    for (const geo of geos) {
      const p = geo.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i);
        if ((x - k.x) ** 2 + (z - k.z) ** 2 > r * r) continue;
        const y = p.getY(i);
        if (!best || y > best.y) best = (best ?? new THREE.Vector3()).set(x, y, z);
      }
    }
    if (best) aus.push(best.setY(best.y + 0.02));
  }
  return aus;
}

/**
 * Lichter (nachts ein Glühhof) am echten Modell. Hat es eine Leuchtkarte (emissiveMap),
 * sitzen die Höfe auf deren hellsten Flecken (Fenster, Türen). Sonst werden die Lichter des
 * Ersatzhauses waagrecht von außen auf die Modellwand geschoben — vorher hingen sie dort,
 * wo das kleinere Ersatzhaus seine Tür hatte, also oft im Inneren oder vor dem Haus in der Luft.
 */
export function modellLichter(
  ersatz: Pick<Modell, 'lichter' | 'hoehe'>,
  netze: { geo: THREE.BufferGeometry; basis: THREE.MeshStandardMaterial }[],
  hoehe: number,
  n: number,
): THREE.Vector3[] {
  for (const { geo, basis } of netze) {
    if (!basis.emissiveMap) continue;
    const punkte = leuchtFlecken(geo, basis.emissiveMap, n);
    if (punkte.length) return punkte;
  }
  const aus: THREE.Vector3[] = [];
  const strahl = new THREE.Raycaster();
  const ziel = new THREE.Vector3();
  const richt = new THREE.Vector3();
  const netz = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  for (const l of ersatz.lichter) {
    const y = Math.min(Math.max(0.06, (l.y * hoehe) / Math.max(0.2, ersatz.hoehe)), hoehe * 0.45);
    const lang = Math.hypot(l.x, l.z);
    richt.set(lang > 1e-3 ? -l.x / lang : 0, 0, lang > 1e-3 ? -l.z / lang : -1);
    // Von außerhalb der Grundfläche zur Mitte hin.
    strahl.set(new THREE.Vector3(-richt.x * n * 1.5, y, -richt.z * n * 1.5), richt);
    let treffer: THREE.Intersection | null = null;
    for (const { geo } of netze) {
      netz.geometry = geo;
      const t = strahl.intersectObject(netz, false)[0];
      if (t && (!treffer || t.distance < treffer.distance)) treffer = t;
    }
    if (treffer) aus.push(ziel.copy(treffer.point).addScaledVector(richt, -0.04).clone());
  }
  (netz.material as THREE.Material).dispose();
  return aus;
}

/** Die hellsten Flecken einer Leuchtkarte als Punkte im Modellraum (höchstens sechs). */
function leuchtFlecken(geo: THREE.BufferGeometry, karte: THREE.Texture, n: number): THREE.Vector3[] {
  const bild = karte.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!bild || !uv || !bild.width || typeof document === 'undefined') return [];
  const B = 128;
  const leinwand = document.createElement('canvas');
  leinwand.width = B;
  leinwand.height = B;
  const ctx = leinwand.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  try {
    ctx.drawImage(bild, 0, 0, B, B);
  } catch {
    return [];
  }
  const px = ctx.getImageData(0, 0, B, B).data;
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const index = geo.index;
  const zahl = index ? index.count : pos.count;
  const zelle = 0.2 * n;
  const zellen = new Map<number, { x: number; y: number; z: number; nx: number; ny: number; nz: number; w: number }>();
  const a = new THREE.Vector3();
  const b2 = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i + 2 < zahl; i += 3) {
    const i0 = index ? index.getX(i) : i;
    const i1 = index ? index.getX(i + 1) : i + 1;
    const i2 = index ? index.getX(i + 2) : i + 2;
    // glTF: UV-Ursprung oben links, Bild ungespiegelt.
    const u = (uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3;
    const vv = (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3;
    const ix = Math.min(B - 1, Math.max(0, Math.floor((u - Math.floor(u)) * B)));
    const iy = Math.min(B - 1, Math.max(0, Math.floor((vv - Math.floor(vv)) * B)));
    const o = (iy * B + ix) * 4;
    const hell = Math.max(px[o], px[o + 1], px[o + 2]) / 255;
    if (hell < 0.5) continue;
    a.fromBufferAttribute(pos, i0);
    b2.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    const flaeche = b2.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
    const w = flaeche * hell;
    const mx = (a.x + b2.x + c.x) / 3;
    const my = (a.y + b2.y + c.y) / 3;
    const mz = (a.z + b2.z + c.z) / 3;
    const schluessel = (Math.floor(mx / zelle) + 64) * 16384 + (Math.floor(my / zelle) + 64) * 128 + (Math.floor(mz / zelle) + 64);
    let e = zellen.get(schluessel);
    if (!e) zellen.set(schluessel, (e = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, w: 0 }));
    e.x += mx * w;
    e.y += my * w;
    e.z += mz * w;
    if (nor) {
      e.nx += (nor.getX(i0) + nor.getX(i1) + nor.getX(i2)) * w;
      e.ny += (nor.getY(i0) + nor.getY(i1) + nor.getY(i2)) * w;
      e.nz += (nor.getZ(i0) + nor.getZ(i1) + nor.getZ(i2)) * w;
    }
    e.w += w;
  }
  const liste = [...zellen.values()].sort((x, y) => y.w - x.w);
  if (!liste.length) return [];
  const schwelle = liste[0].w * 0.2;
  return liste
    .filter((e) => e.w >= schwelle)
    .slice(0, 6)
    .map((e) => {
      const p = new THREE.Vector3(e.x / e.w, e.y / e.w, e.z / e.w);
      const nn = new THREE.Vector3(e.nx, e.ny, e.nz);
      if (nn.lengthSq() > 1e-8) p.addScaledVector(nn.normalize(), 0.04);
      return p;
    });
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
