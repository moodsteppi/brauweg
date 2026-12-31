// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/dinge.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Gegenstände in der Welt: kleine Modelle (aus Grundformen gebaut) mit Leuchtring je Sorte.
// Nur was in der Nähe liegt, bekommt ein Modell; der Rest ist nur eine Zeile in der Liste.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ARTEN, DINGE, type Art, type DingZeile } from '../../../raid-kern/src/kampf.ts';
import { STUFEN } from '../../../raid-kern/src/seltenheit.ts';
import { istKiste } from './kisten.ts';
import { imLaternenlicht } from './laternen.ts';

const RING_FARBE: Record<string, number> = { nah: 0xc8c8c8, fern: 0xff9a3c, muni: 0xf2d24b, heil: 0x6fe07a, wert: 0xffd36b, bau: 0xb08050, schild: 0x4aa8ff, wurf: 0xff7a4a };
// 19.12.: Waffen leuchten in der Farbe ihrer Seltenheit (Schlüssel s0 … s4), alles andere wie bisher nach Sorte
STUFEN.forEach((s, k) => { RING_FARBE['s' + k] = s.farbe; });
const ringSchluessel = (q: DingZeile) => { const a = ARTEN[q[1]], typ = DINGE[a].typ; return (typ === 'nah' || typ === 'fern') && a !== 'faust' ? 's' + (q[6] ?? 0) : typ; };

const mat = (farbe: number, rau = 0.6, metall = 0) => new THREE.MeshStandardMaterial({ color: farbe, roughness: rau, metalness: metall });
const M = {
  stahl: mat(0x2a2c30, 0.42, 0.8), dunkel: mat(0x18191b, 0.5, 0.4), holz: mat(0x6b4426, 0.7), rot: mat(0xb3221b, 0.45, 0.3),
  messing: mat(0xc9a046, 0.35, 0.8), weiss: mat(0xeeeeea, 0.7), gruen: mat(0x2f7a3a, 0.6), silber: mat(0xc0c4c8, 0.3, 0.9), klinge: mat(0x868b90, 0.42, 0.7), // 12.12. Nacht: Machetenklinge in silber spiegelte den Himmel fast reinweiß
 
  gold: mat(0xe0b040, 0.25, 1), papier: mat(0x5d8a4c, 0.9), griff: mat(0x222222, 0.8), orange: mat(0xe07a20, 0.6), blau: mat(0x2b5b9a, 0.5),
  glas: mat(0x3a5a78, 0.08, 0.6),
};

// 12.12. Nacht (Robin: „Die Waffen sehen noch sehr simpel aus“): prozedurale Oberflächen statt glatter Grundfarbe –
// Holzmaserung, Schleifspuren und Kratzer auf Stahl, Fischhaut am Griff. Muster aus der Modellposition (Meter), keine Texturen.
const MUSTER_GLSL = `
varying vec3 vMP;
float mh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float mn(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(mh(i), mh(i + vec3(1, 0, 0)), f.x), mix(mh(i + vec3(0, 1, 0)), mh(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(mh(i + vec3(0, 0, 1)), mh(i + vec3(1, 0, 1)), f.x), mix(mh(i + vec3(0, 1, 1)), mh(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;
const MUSTER_FARBE = [
  // Holz: Jahreslinien quer zur Längsachse (z), verzogen, mit dunklen Spätholzstreifen; Poren längs; dunkle Griffflecken
  `float hr = fract(vMP.y * 60.0 + vMP.x * 35.0 + mn(vMP * vec3(16.0, 16.0, 2.5)) * 2.2);
   float hl = smoothstep(0.62, 0.8, hr) * smoothstep(1.0, 0.86, hr);
   float hp = mn(vec3(vMP.x * 300.0, vMP.y * 300.0, vMP.z * 10.0));
   diffuseColor.rgb *= (1.0 - 0.38 * hl) * (0.86 + 0.24 * hp) * (0.92 + 0.16 * mn(vMP * vec3(9.0, 9.0, 1.5))) * (1.0 - 0.2 * smoothstep(0.64, 0.82, mn(vMP * 20.0)));`,
  // Stahl: Brünierung fleckig, blanke Abriebstellen (heller), Schleifspuren längs, einzelne helle Kratzer
  // 19.12. Abend: Abriebflecken waren groß, hell UND glatt → spiegelten den Himmel als milchige Kleckse; jetzt selten, klein, nur leicht heller
  `float ss = mn(vec3(vMP.x * 260.0, vMP.y * 260.0, vMP.z * 5.0)), sf = mn(vMP * 28.0), ab = smoothstep(0.74, 0.88, mn(vMP * 22.0 + 3.7));
   float kr = smoothstep(0.975, 0.995, mn(vec3(vMP.x * 150.0, vMP.y * 150.0, vMP.z * 7.0))) * step(0.55, mn(vMP * 9.0 + 1.3)); // selten, lang gezogen, nur in Abriebzonen
   diffuseColor.rgb *= (0.8 + 0.3 * ss) * (0.85 + 0.3 * sf);
   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.31, 0.33), ab * 0.4);
   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.46, 0.48), kr * 0.4);`,
  // Griff: Fischhaut (Rauten) und matte Kanten
  `vec2 fq = fract(vec2(vMP.z + vMP.y, vMP.z - vMP.y) * 200.0);
   float fh = smoothstep(0.08, 0.24, min(min(fq.x, 1.0 - fq.x), min(fq.y, 1.0 - fq.y)));
   diffuseColor.rgb *= 0.62 + 0.55 * fh;`,
];
const MUSTER_RAU = [
  `roughnessFactor = clamp(roughnessFactor * (0.85 + 0.3 * hp) + 0.08 * hl, 0.05, 1.0);`,
  `roughnessFactor = clamp(roughnessFactor * (0.8 + 0.5 * sf) - 0.05 * ab - 0.12 * kr, 0.05, 1.0);`,
  `roughnessFactor = clamp(roughnessFactor + 0.15 * (1.0 - fh), 0.05, 1.0);`,
];
function muster(m: THREE.MeshStandardMaterial, art: 0 | 1 | 2) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + MUSTER_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + MUSTER_FARBE[art])
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + MUSTER_RAU[art]);
  };
  m.customProgramCacheKey = () => 'muster' + art;
}
muster(M.holz, 0); muster(M.stahl, 1); muster(M.dunkel, 1); muster(M.klinge, 1); muster(M.griff, 2);
for (const m of Object.values(M)) imLaternenlicht(m);

function kreuzTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#c4231c'; g.fillRect(24, 10, 16, 44); g.fillRect(10, 24, 44, 16);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let kreuz: THREE.Texture | null = null;

function box(w: number, h: number, t: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  // 12.12. Nacht: messerscharfe Kanten ließen die Waffen wie Bauklötze wirken – Kästen ab 2 cm mit gerundeter Kante (ein Segment)
  const k = Math.min(w, h, t);
  const geo = k >= 0.02 ? new RoundedBoxGeometry(w, h, t, 1, Math.min(0.006, k / 4)) : new THREE.BoxGeometry(w, h, t);
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; return o;
}
function zyl(r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, liegend = false) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), m); o.position.set(x, y, z); if (liegend) o.rotation.z = Math.PI / 2; o.castShadow = true; return o;
}
/** Lichtsäule/Lichtstrahl (offener Zylinder) mit weichen Rändern: zum Umriss hin durchsichtig. Ohne das stand über der offenen Kiste
 *  ein hartkantiges gelbes Rechteck, das den Deckel durchschnitt (23.12., Bilder zu 25b695b2). */
function weicherRand(m: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vRandN; varying vec3 vRandV;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vRandN = normalMatrix * normal; vRandV = -mvPosition.xyz;`);
    sh.fragmentShader = 'varying vec3 vRandN; varying vec3 vRandV;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float randK = abs(dot(normalize(vRandN), normalize(vRandV))); diffuseColor.a *= randK * randK;`);
  };
  m.customProgramCacheKey = () => 'weicherRand';
  return m;
}

/** Rohr entlang z (Lauf, Zielfernrohr): Mitte bei (x, y, z), Länge l, Radien hinten/vorn */
function rohr(r0: number, r1: number, l: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 12) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, l, seg), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); o.castShadow = true; return o;
}
/** gekippter Quader (Griffe, Kolbenhals): Drehung um x */
function kipp(w: number, h: number, t: number, m: THREE.Material, x: number, y: number, z: number, rx: number) { const o = box(w, h, t, m, x, y, z); o.rotation.x = rx; return o; }
/** flaches Profil in der y-z-Ebene (Klinge, Schaft), Dicke d entlang x */
function profil(pz: number[], py: number[], d: number, m: THREE.Material) {
  const s = new THREE.Shape(); s.moveTo(pz[0], py[0]); for (let i = 1; i < pz.length; i++) s.lineTo(pz[i], py[i]);
  // Kolben/Schäfte (dicker als 2 cm) mit Fase rundum, dünne Klingen ohne
  const fa = d > 0.02 ? 0.005 : 0;
  const g = new THREE.ExtrudeGeometry(s, fa ? { depth: d - 2 * fa, bevelEnabled: true, bevelThickness: fa, bevelSize: fa * 0.8, bevelOffset: -fa * 0.8, bevelSegments: 2 } : { depth: d, bevelEnabled: false });
  g.translate(0, 0, fa ? -(d - 2 * fa) / 2 : -d / 2); g.rotateY(-Math.PI / 2);
  const o = new THREE.Mesh(g, m); o.castShadow = true; return o;
}

/** Abzugsbügel als unterer Halbring in der y-z-Ebene: Mitte (y, z), Radius r */
function buegel(r: number, y: number, z: number, m: THREE.Material) {
  const geo = new THREE.TorusGeometry(r, 0.003, 6, 12, Math.PI); geo.rotateZ(Math.PI); geo.rotateY(Math.PI / 2);
  const o = new THREE.Mesh(geo, m); o.position.set(0, y, z); o.castShadow = true; return o;
}
/** 19.12.: gebogenes Magazin als Umriss (z, y): oben bei y = 0 von z0 bis z0 + breite, unten bei y = tiefe (negativ) um vor nach vorn gewandert */
function bogen(z0: number, breite: number, tiefe: number, vor: number): [number, number][] {
  const n = 8, vorn: [number, number][] = [], hinten: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const u = i / n, dz = vor * u * u; vorn.push([z0 + breite + dz, tiefe * u]); hinten.push([z0 + dz, tiefe * u]); }
  return [...vorn, ...hinten.reverse()];
}
/** Umriss (z, y) um (zc, yc) mit Drehung rx wie kipp(), als Profil der Dicke d */
function gedreht(pts: [number, number][], zc: number, yc: number, rx: number, d: number, m: THREE.Material) {
  const c = Math.cos(rx), s = Math.sin(rx);
  return profil(pts.map(([z, y]) => y * s + z * c + zc), pts.map(([z, y]) => y * c - z * s + yc), d, m);
}

/** Modell für eine Sorte; Waffen zeigen entlang +z (Lauf nach vorn) */
export function modellFuer(art: Art): THREE.Object3D {
  const g = new THREE.Group();
  switch (art) {
    // 12.12. Nacht (Robin: „die Waffen selbst sehen noch sehr simpel aus“): Waffen aus mehr Teilen – Schlitten/Rahmen/Abzugsbügel/
    // Kimme, Pumpe mit Rillen und Röhrenmagazin, Repetierer mit Kammerstängel, Magazin und Zielfernrohr mit Glas; Ursprung = Griff
    case 'pistole':
      g.add(
        // Schlitten als Umriss: vorn schräg abgesetzte Nase, hinten leicht abgeschrägt (12.12. früh, vorher Quader)
        profil([-0.04, 0.142, 0.15, 0.15, 0.138, -0.035, -0.04], [0.03, 0.03, 0.036, 0.054, 0.064, 0.064, 0.058], 0.03, M.dunkel),
        box(0.028, 0.02, 0.15, M.stahl, 0, 0.02, 0.05),               // Rahmen
        rohr(0.008, 0.008, 0.012, M.stahl, 0, 0.05, 0.152),           // Mündung
        // 12.12. früh: Griff als Umriss statt Quader – Biberschwanz oben hinten, Fingerauflage vorn, Magazinschacht unten abgesetzt
        gedreht([[0.023, 0.05], [0.02, 0.03], [0.024, 0.012], [0.02, -0.005], [0.024, -0.024], [0.021, -0.05], [0.016, -0.0525], [-0.018, -0.0525], [-0.022, -0.046], [-0.023, 0.03], [-0.026, 0.046], [-0.036, 0.054], [-0.03, 0.0525]], -0.022, -0.035, 0.22, 0.029, M.griff), // Neigung umgedreht: unten nach hinten (vorher zeigte der Griff unten zur Mündung)
        box(0.03, 0.012, 0.05, M.dunkel, 0, -0.09, -0.034),          // Magazinboden (folgt der Griffneigung)
        buegel(0.02, 0.014, 0.04, M.stahl),                           // Abzugsbügel (Halbring)
        box(0.005, 0.02, 0.006, M.stahl, 0, 0.012, 0.032),            // Abzug
        box(0.022, 0.01, 0.008, M.stahl, 0, 0.068, -0.03), box(0.005, 0.01, 0.008, M.stahl, 0, 0.068, 0.14), // Kimme, Korn
        box(0.002, 0.012, 0.03, M.griff, 0.0155, 0.054, 0.085),       // Auswurffenster rechts
        box(0.026, 0.006, 0.05, M.stahl, 0, 0.012, 0.098),            // Staubschutz vor dem Bügel (19.12. Abend: ragte 1,5 cm unter der Mündung vor)
      );
      for (let k = 0; k < 6; k++) g.add(box(0.0312, 0.024, 0.0018, M.griff, 0, 0.049, -0.03 + k * 0.006)); // Griffrillen am Schlitten
      break;
    case 'schrot': {
      g.add(
        rohr(0.017, 0.016, 0.52, M.dunkel, 0, 0.045, 0.37),          // Lauf
        rohr(0.013, 0.013, 0.42, M.stahl, 0, 0.014, 0.31),           // Röhrenmagazin
        rohr(0.026, 0.026, 0.17, M.holz, 0, 0.022, 0.3, 16),         // Pumpe
        rohr(0.024, 0.019, 0.03, M.dunkel, 0, 0.045, 0.14),          // Übergang Gehäuse–Lauf
        box(0.03, 0.006, 0.08, M.griff, 0, -0.0005, 0.05),           // Ladeöffnung unten
        box(0.005, 0.02, 0.006, M.stahl, 0, -0.002, -0.005),         // Abzug
        box(0.044, 0.065, 0.2, M.dunkel, 0, 0.032, 0.03),            // Verschlussgehäuse
        box(0.046, 0.02, 0.06, M.stahl, 0, 0.04, 0.05),              // Auswurf
        box(0.006, 0.006, 0.06, M.stahl, 0, -0.012, -0.02), box(0.006, 0.03, 0.006, M.stahl, 0, 0.0, 0.008), // Abzugsbügel
        // 12.12. früh: Hals und Kolben als ein Umriss – Senke hinter dem Gehäuse, halber Pistolengriff, Kolbenrücken, Fersen- und Spitzenkante
        profil([-0.06, -0.16, -0.25, -0.435, -0.44, -0.44, -0.43, -0.26, -0.18, -0.15, -0.12, -0.095, -0.06], [0.045, 0.022, 0.026, 0.035, 0.028, -0.09, -0.097, -0.06, -0.045, -0.062, -0.066, -0.03, -0.006], 0.04, M.holz),
        box(0.042, 0.132, 0.02, M.griff, 0, -0.031, -0.448),         // Schaftkappe
        new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 4), M.messing), // Perlkorn
      );
      (g.children[g.children.length - 1] as THREE.Mesh).position.set(0, 0.066, 0.62);
      for (const z of [0.23, 0.25, 0.27, 0.29, 0.31, 0.33, 0.35, 0.37]) g.add(rohr(0.0272, 0.0272, 0.005, M.dunkel, 0, 0.022, z, 16)); // Rillen der Pumpe
      break;
    }
    case 'gewehr': {
      g.add(
        rohr(0.013, 0.009, 0.5, M.stahl, 0, 0.05, 0.46),             // Lauf, verjüngt
        // 12.12. früh: Vorderschaft mit gerundeter Spitze und schlanker werdender Unterkante statt Rechteck
        // Schaft läuft unter dem System bis zum Kolbenhals durch (vorher Lücke zwischen Vorderschaft und Kolben)
        profil([-0.065, 0.38, 0.41, 0.425, 0.425, 0.41, 0.3, 0.14, -0.065], [0.04, 0.04, 0.036, 0.026, 0.012, 0.004, -0.004, -0.014, -0.014], 0.04, M.holz),
        box(0.036, 0.042, 0.17, M.stahl, 0, 0.05, 0.02),             // System
        rohr(0.007, 0.007, 0.05, M.stahl, -0.03, 0.05, -0.04),       // Kammerstängel …
        box(0.03, 0.045, 0.07, M.dunkel, 0, 0.0, 0.04),              // Magazin
        box(0.006, 0.006, 0.06, M.stahl, 0, -0.012, -0.03), box(0.006, 0.03, 0.006, M.stahl, 0, 0.0, -0.002),
        // Schaft als ein Umriss: Hals mit Senke, Pistolengriff mit Kappe, Schaftrücken mit Nase, Fersen- und Spitzenkante
        profil([-0.06, -0.16, -0.24, -0.435, -0.44, -0.44, -0.435, -0.25, -0.2, -0.17, -0.145, -0.115, -0.09, -0.07, -0.06], [0.042, 0.03, 0.042, 0.048, 0.04, -0.08, -0.088, -0.062, -0.06, -0.064, -0.1, -0.1, -0.055, -0.02, -0.01], 0.044, M.holz),
        box(0.006, 0.014, 0.034, M.griff, 0, -0.103, -0.13),         // Griffkappe
        box(0.046, 0.136, 0.02, M.griff, 0, -0.02, -0.447),          // Schaftkappe
        box(0.005, 0.02, 0.006, M.stahl, 0, -0.003, -0.02),          // Abzug
        rohr(0.0105, 0.0105, 0.012, M.dunkel, 0, 0.05, 0.705),       // Mündung
        zyl(0.011, 0.022, M.dunkel, 0, 0.134, 0.02),                 // Höhenturm
        zyl(0.011, 0.022, M.dunkel, 0.026, 0.112, 0.02, true),       // Seitenturm
        rohr(0.017, 0.017, 0.22, M.dunkel, 0, 0.112, 0.02),          // Zielfernrohr
        rohr(0.018, 0.025, 0.06, M.dunkel, 0, 0.112, 0.16),          // Objektiv
        rohr(0.021, 0.019, 0.05, M.dunkel, 0, 0.112, -0.115),        // Okular
        box(0.03, 0.04, 0.02, M.stahl, 0, 0.083, -0.03), box(0.03, 0.04, 0.02, M.stahl, 0, 0.083, 0.08), // Montageringe
        rohr(0.022, 0.022, 0.004, M.glas, 0, 0.112, 0.192), rohr(0.017, 0.017, 0.004, M.glas, 0, 0.112, -0.141), // Gläser
      );
      // Backe links am Schaftrücken (Rechtsschütze legt die Wange links an)
      const backe = profil([-0.22, -0.37, -0.375, -0.24], [0.038, 0.046, 0.004, 0.006], 0.012, M.holz); backe.position.x = -0.025; g.add(backe);
      const knauf = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), M.stahl); knauf.position.set(-0.055, 0.04, -0.04); knauf.castShadow = true;
      (g.children[3] as THREE.Mesh).rotation.set(0, 0, Math.PI / 2 + 0.5); (g.children[3] as THREE.Mesh).position.set(-0.035, 0.045, -0.04);
      g.add(knauf);
      break;
    }
    // 19.12.: Revolver – Trommel mit Kammern, langer runder Lauf mit Laufschiene, gebogener Holzgriff, Hahn
    case 'revolver': {
      // 19.12. Abend: vorher Kasten + langes Rohr (Trommel ging im Rahmen unter, Hahn kaum zu sehen, Griff ein Brett).
      // Jetzt: Rahmen als Umriss mit Oberbrücke und Stoßboden, Trommel breiter als der Rahmen mit sechs Rillen,
      // 11-cm-Lauf mit Unterlauf-Schiene, Hahn mit Sporn nach hinten, geschwungener Holzgriff („Vogelkopf“)
      const ty = 0.042, tz = 0.028;                                  // Trommelmitte
      // Trommel samt Kammern und Rillen als eigene Gruppe (Drehpunkt = Trommelmitte, Achse z): dreht sich je Schuss um 60° (19.12. Abend)
      const dreh = new THREE.Group(); dreh.position.set(0, ty, tz); dreh.userData.trommel = true;
      const trommel = zyl(0.026, 0.044, M.stahl, 0, 0, 0); trommel.rotation.x = Math.PI / 2; dreh.add(trommel);
      g.add(
        // Rahmen: hinten Stoßboden bis unter den Hahn, oben Brücke über der Trommel, unten bis vor den Bügel
        profil([-0.012, 0.004, 0.004, 0.056, 0.062, 0.062, 0.05, 0.004, -0.004, -0.026, -0.03, -0.022],
               [0.004, 0.004, 0.012, 0.012, 0.02, 0.07, 0.074, 0.074, 0.07, 0.07, 0.05, 0.016], 0.02, M.stahl),
        dreh,
        rohr(0.0095, 0.0095, 0.11, M.stahl, 0, 0.056, 0.115),       // Lauf
        box(0.014, 0.018, 0.105, M.stahl, 0, 0.042, 0.115),         // Unterlauf-Schiene (Ausstoßerstange darin)
        box(0.008, 0.008, 0.11, M.stahl, 0, 0.068, 0.115),          // Laufschiene oben
        box(0.004, 0.01, 0.01, M.stahl, 0, 0.076, 0.163),           // Korn
        box(0.012, 0.006, 0.008, M.stahl, 0, 0.077, -0.016),        // Kimme in der Brücke
        buegel(0.017, 0.006, 0.026, M.stahl),                        // Abzugsbügel
        box(0.005, 0.02, 0.006, M.stahl, 0, 0.008, 0.02),            // Abzug
        rohr(0.004, 0.004, 0.012, M.stahl, 0, ty, tz + 0.028),       // Ausstoßerkopf vor der Trommel
      );
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, b = a + Math.PI / 6;
        const c = zyl(0.0055, 0.045, M.dunkel, Math.sin(a) * 0.016, Math.cos(a) * 0.016, 0); c.rotation.x = Math.PI / 2; dreh.add(c); // Kammern
        const r = box(0.006, 0.006, 0.03, M.dunkel, Math.sin(b) * 0.024, Math.cos(b) * 0.024, 0); r.rotation.z = -b; dreh.add(r);   // Rillen außen
      }
      // Griff: Umriss in der Ebene, nach hinten geschwungen, unten gerundet (Vogelkopf), Holz mit Fase
      g.add(profil([-0.004, -0.03, -0.038, -0.046, -0.05, -0.044, -0.03, -0.012, -0.006, -0.006, 0.002],
                   [0.012, 0.05, 0.03, 0.0, -0.035, -0.06, -0.068, -0.058, -0.03, -0.004, 0.004], 0.03, M.holz));
      g.add(box(0.032, 0.006, 0.008, M.stahl, 0, 0.004, -0.004)); // Griffrahmen-Kante
      // Hahn samt Sporn als eigene Gruppe (Drehpunkt unten am Rahmen, Achse x): schnellt beim Schuss nach vorn und spannt wieder (19.12. Abend)
      const hahn = new THREE.Group(); hahn.position.set(0, 0.064, -0.014); hahn.userData.hahn = true;
      hahn.add(kipp(0.008, 0.02, 0.01, M.stahl, 0, 0.009, -0.008, -0.35), kipp(0.011, 0.005, 0.016, M.stahl, 0, 0.017, -0.017, 0.25));
      g.add(hahn);
      break;
    }
    // 19.12.: Molotow – grüne Glasflasche (Bauch + Hals), Lappen im Hals, oben ein Stück glühender Stoff
    case 'molotow': {
      const glas = new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.8 });
      const bauch = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.12, 14), glas); bauch.position.y = 0.06;
      const schulter = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.032, 0.035, 14), glas); schulter.position.y = 0.1375;
      const hals = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.05, 10), glas); hals.position.y = 0.18;
      const inhalt = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.031, 0.08, 12), mat(0xc98a2a, 0.3)); inhalt.position.y = 0.042;
      const lappen = box(0.018, 0.05, 0.014, mat(0xd8c8a8, 0.95), 0.004, 0.215, 0); lappen.rotation.z = 0.35;
      const glut = box(0.016, 0.014, 0.012, new THREE.MeshBasicMaterial({ color: 0xff7a1a }), 0.012, 0.24, 0);
      g.add(bauch, schulter, hals, inhalt, lappen, glut);
      break;
    }
    // 19.12.: Granate – olivgrüner geriffelter Körper (Ei), Zünderkopf, Bügel an der Seite, Ring am Splint
    case 'granate': {
      const koerper = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), mat(0x4b5a2c, 0.75)); koerper.scale.set(1, 1.25, 1); koerper.castShadow = true;
      g.add(koerper,
        zyl(0.014, 0.03, M.stahl, 0, 0.05, 0),                        // Zünderkopf
        box(0.008, 0.07, 0.012, M.stahl, 0.022, 0.03, 0),             // Bügel
      );
      for (const y of [-0.02, 0, 0.02]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.035 * Math.cos(y / 0.042), 0.0028, 4, 18), M.dunkel); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0025, 5, 14), M.silber); ring.position.set(-0.022, 0.058, 0); ring.rotation.y = Math.PI / 2; g.add(ring);
      break;
    }
    // 19.12.: Maschinenpistole. v2 (Abend, Mangel „nur Quader“): Gehäuse als Umriss mit abgeschrägter Nase, Handschutz darunter,
    // gebogenes Magazin, schräger Pistolengriff, Spannrohr über dem Lauf, Trommelkimme, Ringkorn, Schiebeschaft mit Kappe
    case 'mp': {
      g.add(
        profil([-0.07, -0.07, -0.06, 0.16, 0.178, 0.192, 0.192, 0.17], [0.014, 0.058, 0.068, 0.068, 0.062, 0.048, 0.028, 0.014], 0.042, M.dunkel), // Gehäuse
        box(0.046, 0.054, 0.012, M.stahl, 0, 0.041, -0.074),         // Gehäusedeckel hinten
        profil([0.12, 0.24, 0.258, 0.258, 0.244, 0.14, 0.12], [0.03, 0.03, 0.022, 0.002, -0.012, -0.012, 0.004], 0.048, M.griff), // Handschutz
        rohr(0.009, 0.009, 0.1, M.stahl, 0, 0.036, 0.29),            // Lauf
        rohr(0.013, 0.012, 0.028, M.dunkel, 0, 0.036, 0.345, 10),    // Mündung
        rohr(0.0085, 0.0085, 0.13, M.stahl, 0, 0.062, 0.25, 10),     // Spannrohr
        box(0.008, 0.012, 0.016, M.stahl, -0.012, 0.064, 0.27),      // Spanngriff links
        box(0.036, 0.03, 0.05, M.dunkel, 0, 0.0, 0.1),               // Magazinschacht
        gedreht(bogen(0.0, 0.032, -0.175, 0.04), 0.084, 0.0, 0, 0.022, M.dunkel), // gebogenes Magazin
        box(0.026, 0.008, 0.036, M.stahl, 0, -0.178, 0.137),         // Magazinboden
        gedreht([[0.018, 0], [0.021, -0.03], [0.016, -0.045], [0.021, -0.07], [0.018, -0.1], [-0.018, -0.104], [-0.022, -0.06], [-0.02, 0]], -0.022, 0.014, 0.26, 0.032, M.griff), // Griff
        buegel(0.019, 0.012, 0.028, M.stahl),
        box(0.005, 0.02, 0.006, M.stahl, 0, 0.006, 0.026),           // Abzug
        zyl(0.011, 0.022, M.stahl, 0, 0.08, -0.045, true),            // Trommelkimme
      );
      const hood = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0028, 6, 14), M.stahl); hood.position.set(0, 0.082, 0.235); g.add(hood, box(0.004, 0.012, 0.004, M.stahl, 0, 0.076, 0.235));
      for (const x of [-0.017, 0.017]) g.add(rohr(0.0042, 0.0042, 0.2, M.stahl, x, 0.04, -0.17, 6)); // Schiebeschaft
      g.add(profil([-0.262, -0.262, -0.272, -0.282, -0.282, -0.272], [-0.02, 0.07, 0.078, 0.066, -0.026, -0.032], 0.046, M.dunkel)); // Schaftkappe
      g.add(box(0.002, 0.016, 0.04, M.griff, 0.0215, 0.05, 0.06));    // Auswurffenster rechts
      break;
    }
    // 19.12.: Sturmgewehr. v2 (Abend, Mangel „nur Quader“): Ober- und Untergehäuse als Umriss (Magazinschacht ausgestellt),
    // achteckiger Handschutz mit Schlitzen, Bananenmagazin, Dreieckskorn, Puffer-Rohr mit Schulterstütze, Spannhebel, Feuerdämpfer mit Schlitzen
    case 'sturm': {
      g.add(
        profil([-0.1, -0.1, -0.094, 0.168, 0.174, 0.174], [0.046, 0.08, 0.088, 0.088, 0.082, 0.046], 0.04, M.dunkel), // Obergehäuse
        profil([-0.1, 0.174, 0.174, 0.148, 0.142, 0.072, 0.066, 0.02, -0.045, -0.1], [0.047, 0.047, 0.03, 0.008, -0.026, -0.026, 0.0, 0.0, 0.004, 0.022], 0.044, M.stahl), // Untergehäuse mit Schacht
        rohr(0.026, 0.026, 0.27, M.griff, 0, 0.064, 0.31, 8),          // Handschutz (achteckig)
        rohr(0.0105, 0.0105, 0.24, M.stahl, 0, 0.064, 0.55),         // Lauf
        box(0.03, 0.032, 0.03, M.dunkel, 0, 0.066, 0.47),             // Gasblock
        profil([0.456, 0.484, 0.474, 0.462], [0.08, 0.08, 0.14, 0.14], 0.012, M.dunkel), // Dreieckskorn
        rohr(0.0145, 0.0145, 0.065, M.dunkel, 0, 0.064, 0.695, 6),    // Feuerdämpfer
        gedreht(bogen(0.0, 0.058, -0.2, 0.06), 0.076, -0.02, 0, 0.026, M.dunkel), // Bananenmagazin
        gedreht([[0.02, 0], [0.023, -0.028], [0.017, -0.042], [0.023, -0.065], [0.02, -0.1], [-0.019, -0.106], [-0.024, -0.06], [-0.021, 0]], -0.035, 0.008, 0.32, 0.034, M.griff), // Griff
        buegel(0.022, 0.003, 0.03, M.stahl),
        box(0.005, 0.022, 0.006, M.stahl, 0, -0.003, 0.028),          // Abzug
        box(0.016, 0.012, 0.56, M.stahl, 0, 0.094, 0.17),            // Schiene über Gehäuse + Handschutz
        box(0.022, 0.032, 0.024, M.stahl, 0, 0.114, -0.05),           // Kimme
        box(0.034, 0.008, 0.018, M.stahl, 0, 0.084, -0.112),          // Spannhebel
        zyl(0.008, 0.012, M.stahl, 0.024, 0.07, 0.11, true),           // Schließhilfe rechts
        box(0.002, 0.02, 0.06, M.griff, 0.0205, 0.064, 0.07),         // Auswurffenster rechts
        rohr(0.017, 0.017, 0.15, M.stahl, 0, 0.064, -0.17, 12),       // Puffer-Rohr
        profil([-0.2, -0.39, -0.402, -0.402, -0.388, -0.31, -0.2], [0.092, 0.086, 0.074, -0.056, -0.062, -0.018, 0.034], 0.042, M.griff), // Schulterstütze
        profil([-0.402, -0.418, -0.418, -0.402], [0.078, 0.074, -0.06, -0.058], 0.046, M.dunkel), // Gummikappe
      );
      for (let z = 0.2; z < 0.43; z += 0.038) g.add(box(0.056, 0.008, 0.02, M.dunkel, 0, 0.064, z)); // Schlitze im Handschutz
      for (let z = -0.05; z < 0.44; z += 0.03) g.add(box(0.02, 0.004, 0.01, M.dunkel, 0, 0.101, z)); // Rasten der Schiene
      for (const r of [0, 2.1, 4.2]) { const s = box(0.004, 0.03, 0.03, M.griff, 0, 0.064, 0.705); s.rotation.z = r; g.add(s); } // Schlitze am Dämpfer
      break;
    }
    case 'brecheisen': {
      const s = zyl(0.012, 0.7, M.rot, 0, 0, 0.3); s.rotation.x = Math.PI / 2;
      const h = box(0.02, 0.02, 0.09, M.rot, 0, 0.035, 0.66); h.rotation.x = -0.9;
      g.add(s, h);
      break;
    }
    case 'machete': {
      // Klinge: gerader Rücken, Schneide nach vorn breiter, Spitze schräg zum Rücken (klassische Buschmachete); dunkler Rücken, blanke Schneide
      g.add(
        profil([0.07, 0.5, 0.56, 0.5, 0.07], [0.02, 0.022, 0.012, -0.045, -0.025], 0.006, M.klinge),
        profil([0.07, 0.5, 0.5, 0.07], [0.022, 0.024, 0.012, 0.01], 0.0075, M.stahl),
        box(0.03, 0.062, 0.012, M.dunkel, 0, 0.0, 0.066),            // Parierstück
        box(0.026, 0.036, 0.125, M.griff, 0, -0.002, 0.0),            // Griff
        box(0.03, 0.042, 0.02, M.dunkel, 0, -0.004, -0.07),           // Knauf
      );
      for (const z of [-0.035, 0.0, 0.035]) { const n = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 4), M.messing); n.position.set(0.014, 0, z); g.add(n); } // Nieten
      // 12.12. Nacht: blank geschliffene Schneide als heller Streifen entlang der Unterkante bis in die Spitze, Griff mit Fingerrillen
      g.add(profil([0.075, 0.5, 0.548, 0.5, 0.075], [-0.025, -0.045, 0.002, -0.034, -0.015], 0.0068, M.silber));
      for (const z of [-0.042, -0.014, 0.014, 0.042]) g.add(box(0.028, 0.038, 0.005, M.dunkel, 0, -0.002, z));
      break;
    }
    case 'faust': break;
    case 'muni_p': case 'muni_s': case 'muni_g': {
      const f = art === 'muni_p' ? M.messing : art === 'muni_s' ? M.rot : M.gruen;
      g.add(box(0.14, 0.07, 0.09, M.dunkel, 0, 0.035, 0), box(0.142, 0.03, 0.092, f, 0, 0.05, 0));
      break;
    }
    // 20.12.: Raketenwerfer – olivgrünes Rohr (1,1 m) über dem Griff, Trichter hinten, Rakete mit Sprengkopf vorn sichtbar,
    // Visierkasten oben, Schulterpolster, zweiter Griff vorn; Ursprung = Pistolengriff wie bei den anderen Waffen
    case 'werfer': {
      const oliv = mat(0x4a5530, 0.75), polster = mat(0x2a2a26, 0.9);
      g.add(
        rohr(0.058, 0.058, 1.0, oliv, 0, 0.1, 0.12, 16),                 // Rohr
        rohr(0.062, 0.062, 0.05, M.dunkel, 0, 0.1, -0.36, 16),          // Band hinten
        rohr(0.062, 0.062, 0.05, M.dunkel, 0, 0.1, 0.5, 16),            // Band vorn
        rohr(0.058, 0.085, 0.16, M.dunkel, 0, 0.1, -0.46, 16),          // Trichter hinten (Ausströmer)
        box(0.05, 0.05, 0.1, M.dunkel, -0.06, 0.17, 0.2),               // Visierkasten
        rohr(0.018, 0.018, 0.04, M.glas, -0.06, 0.18, 0.27, 10),        // Optik
        box(0.07, 0.04, 0.2, polster, 0, 0.04, -0.12),                  // Schulterpolster unten
        box(0.026, 0.09, 0.034, M.griff, 0, -0.01, 0),                  // Pistolengriff
        box(0.026, 0.08, 0.03, M.griff, 0, 0.0, 0.3),                   // Vordergriff
        buegel(0.018, 0.035, 0.03, M.stahl),
        box(0.005, 0.02, 0.006, M.stahl, 0, 0.035, 0.03),               // Abzug
      );
      // Sprengkopf (Rakete schaut vorn heraus) als eigenes Teil: nach dem Schuss leer, bis nachgeladen ist (waffeGebacken: userData.kopf)
      const kopf = new THREE.Group(); kopf.userData.kopf = true; kopf.position.set(0, 0.1, 0.68);
      kopf.add(rohr(0.05, 0.034, 0.12, oliv, 0, 0, 0, 14), rohr(0.034, 0.004, 0.08, M.rot, 0, 0, 0.1, 12));
      g.add(kopf);
      break;
    }
    // 20.12.: Raketen (Munition) – zwei Raketen nebeneinander: olivgrüner Körper, Sprengkopf mit roter Spitze, Leitflossen hinten
    case 'muni_r': {
      const oliv = mat(0x4a5530, 0.75);
      for (const s of [-1, 1]) {
        const r = new THREE.Group();
        r.add(rohr(0.03, 0.03, 0.32, oliv, 0, 0, 0, 12), rohr(0.04, 0.022, 0.12, oliv, 0, 0, 0.22, 12), rohr(0.022, 0.003, 0.06, M.rot, 0, 0, 0.31, 10));
        for (const a of [0, Math.PI / 2]) { const f = box(0.12, 0.004, 0.06, M.dunkel, 0, 0, -0.14); f.rotation.z = a; r.add(f); }
        r.position.set(s * 0.05, 0.04, 0); g.add(r);
      }
      break;
    }
    // 20.12.: Schutzweste – flach liegend. v2 (Bild `runde27/weste/nah.png`: v1 war ein Quaderklotz): Umriss mit V-Ausschnitt, Armlöchern
    // und Schulterstücken als flache Extrusion mit Fase, darauf Reflexstreifen, Taschen, Reißverschluss, Klettfeld; liegt ~0,5 m lang (× 1,6)
    case 'weste': {
      const k = 0.68, P: [number, number][] = [[-0.22, 0], [0.22, 0], [0.225, 0.29], [0.18, 0.33], [0.155, 0.39], [0.15, 0.46], [0.075, 0.46], [0, 0.31],
        [-0.075, 0.46], [-0.15, 0.46], [-0.155, 0.39], [-0.18, 0.33], [-0.225, 0.29]];
      const form = new THREE.Shape(); P.forEach(([x, v], i) => (i ? form.lineTo(x * k, (v - 0.23) * k) : form.moveTo(x * k, (v - 0.23) * k)));
      const geo = new THREE.ExtrudeGeometry(form, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 });
      geo.rotateX(-Math.PI / 2); geo.translate(0, 0.006, 0);
      const stoff = mat(0x1f2f4e, 0.85), streifen = mat(0xdfe4ea, 0.3, 0.2), dunkel = mat(0x0f1218, 0.8);
      const koerper = new THREE.Mesh(geo, stoff); koerper.castShadow = true; g.add(koerper);
      const y = 0.027, v = (w: number) => -(w - 0.23) * k; // Lage längs (oben = Hals = −z)
      for (const s of [-1, 1]) {
        g.add(box(0.13 * k, 0.004, 0.028 * k, streifen, s * 0.115 * k, y, v(0.2)));        // Reflexstreifen Brust
        g.add(box(0.13 * k, 0.004, 0.022 * k, streifen, s * 0.115 * k, y, v(0.06)));       // Reflexstreifen unten
        g.add(box(0.075 * k, 0.012, 0.06 * k, dunkel, s * 0.12 * k, y + 0.002, v(0.12)));  // Tasche
        g.add(box(0.06 * k, 0.008, 0.07 * k, dunkel, s * 0.112 * k, y, v(0.42)));          // Schulterriemen
      }
      g.add(box(0.012 * k, 0.005, 0.3 * k, dunkel, 0, y, v(0.155)));                       // Reißverschluss
      g.add(box(0.1 * k, 0.005, 0.035 * k, mat(0x3a4a68, 0.95), -0.11 * k, y + 0.001, v(0.27))); // Klettfeld fürs Namensschild
      break;
    }
    case 'verband': g.add(zyl(0.04, 0.09, M.weiss, 0, 0.04, 0, true), zyl(0.04, 0.09, M.weiss, 0.06, 0.04, 0.05, true)); break;
    case 'medkit': {
      kreuz ??= kreuzTextur();
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.2), new THREE.MeshStandardMaterial({ map: kreuz, roughness: 0.6 }));
      k.position.y = 0.06; k.castShadow = true; g.add(k);
      break;
    }
    case 'konserve': g.add(zyl(0.04, 0.1, M.silber, -0.05, 0.05, 0), zyl(0.041, 0.06, M.orange, -0.05, 0.05, 0), zyl(0.04, 0.1, M.silber, 0.05, 0.05, 0.02), zyl(0.041, 0.06, M.blau, 0.05, 0.05, 0.02)); break;
    case 'medizin': g.add(zyl(0.03, 0.08, M.orange, 0, 0.04, 0), zyl(0.032, 0.02, M.weiss, 0, 0.09, 0), box(0.1, 0.04, 0.06, M.weiss, 0.08, 0.02, 0)); break;
    case 'elektronik': g.add(box(0.3, 0.02, 0.21, M.dunkel, 0, 0.01, 0), box(0.07, 0.01, 0.14, M.stahl, 0.2, 0.005, 0.05)); break;
    case 'schmuck': {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 20), M.gold); r.position.y = 0.05; r.rotation.x = 1.2;
      g.add(r, box(0.08, 0.05, 0.06, M.rot, 0.09, 0.025, 0));
      break;
    }
    case 'bargeld': g.add(box(0.16, 0.03, 0.08, M.papier, 0, 0.015, 0), box(0.16, 0.03, 0.08, M.papier, 0.02, 0.045, 0.01)); break;
    case 'bretter': {
      const holz = new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.9 });
      for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 1.1), holz); b.position.set(-0.17 + i * 0.17, 0.0125 + (i % 2) * 0.026, (i - 1) * 0.04); b.rotation.y = (i - 1) * 0.08; b.castShadow = true; g.add(b); }
      break;
    }
    case 'koffer': {
      kreuz ??= kreuzTextur();
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.14), new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.8, roughness: 0.3 }));
      k.position.y = 0.18; k.castShadow = true;
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshBasicMaterial({ map: kreuz }));
      s.position.set(0, 0.2, 0.071);
      g.add(k, s, box(0.16, 0.04, 0.03, M.dunkel, 0, 0.38, 0));
      break;
    }
    case 'marke': {
      const p = box(0.05, 0.004, 0.08, M.silber, 0, 0.004, 0);
      const k = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.004, 6, 24), M.silber); k.rotation.x = Math.PI / 2; k.position.set(0, 0.004, 0.1);
      g.add(p, k);
      break;
    }
  }
  return g;
}

const ringGeo = new THREE.RingGeometry(0.28, 0.42, 28).rotateX(-Math.PI / 2);
const ringMat = new Map<string, THREE.MeshBasicMaterial>();

interface Platz { zeile: DingZeile; sicht: boolean; phase: number; /** 20.12.: Einschweben 0…1 (seltene Waffen) */ schwebt?: number; /** steigt ab dieser Zeit aus einer Kiste */ auf?: number;
  /** 20.12. abends: auf einem Möbelstück (einmal geprüft) */ moebel?: number | false; /** 19.12.: aus der Kiste geworfen – fliegt ab auf im Bogen von hier (Daten x, y, z) zur Ablage */ von?: [number, number, number]; /** lag in einer Kiste/einem Spind: kleiner Ring, der nicht aus dem Kasten ragt */ inKiste?: boolean }
/** Gebündelte Instanzen: je Sorte ein Mesh pro Material (statt 3–5 Draw Calls je Gegenstand) */
interface Buendel { meshes: THREE.InstancedMesh[]; n: number }

/** Modell einer Sorte zu je einer Geometrie pro Material zusammenbacken (liegend, skaliert, ohne Wippen) */
function backen(art: Art): { geo: THREE.BufferGeometry; mat: THREE.Material }[] {
  const typ = DINGE[art].typ, m = modellFuer(art);
  if (typ === 'nah' || typ === 'fern') m.rotation.z = Math.PI / 2;
  // 21.12. (Robin: „Items immer noch schwer zu erkennen“): Waffen 1,15 → 1,7; alles andere auf rund 60 cm Kantenlänge
  const gr = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
  m.scale.setScalar(typ === 'fern' || typ === 'nah' ? 1.7 : THREE.MathUtils.clamp(0.6 / Math.max(gr.x, gr.y, gr.z), 1.6, 3));
  m.updateMatrixWorld(true);
  const jeMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  m.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    let g = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed(); // Extrusionen (Klinge, Kolben) sind ohne Index – sonst scheitert mergeGeometries
    g.clearGroups();
    const mat = o.material as THREE.Material;
    (jeMat.get(mat) ?? (jeMat.set(mat, []), jeMat.get(mat)!)).push(g);
  });
  return [...jeMat].map(([mat, gs]) => ({ mat, geo: gs.length === 1 ? gs[0] : mergeGeometries(gs)! }));
}

/** Waffe für die Hand: je Material ein Mesh (Draw Calls je Figur ~4 statt ~15 Einzelteile), Ursprung am Griff.
 *  21.12.: je Art einmal gebaut, dann geklont (gleiche Geometrie) – vorher baute jeder Waffenwechsel jeder Figur alles neu und gab nichts frei */
const gebacken = new Map<string, THREE.Group>();
const BEWEGLICH = ['trommel', 'hahn', 'kopf'] as const;
export function waffeGebacken(art: Art, mass: number): THREE.Object3D {
  const k = `${art}:${mass}`;
  let v = gebacken.get(k); if (!v) { v = waffeBacken(art, mass); gebacken.set(k, v); }
  const g = v.clone();
  for (const c of g.children) for (const n of BEWEGLICH) if (c.userData[n]) g.userData[n] = c;
  return g;
}
function waffeBacken(art: Art, mass: number): THREE.Group {
  const m = modellFuer(art); m.scale.setScalar(mass); m.updateMatrixWorld(true);
  // bewegliche Teile (userData.trommel) werden für sich gebacken und bleiben drehbar: Untergruppe am Drehpunkt, Maß wie das Ganze
  const backen = (wurzel: THREE.Object3D, bezug: THREE.Matrix4, ziel: THREE.Group, ohne: THREE.Object3D[] = []) => {
    const jeMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const lauf = (o: THREE.Object3D) => {
      if (ohne.includes(o)) return;
      if (o instanceof THREE.Mesh) {
        let g = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(bezug.clone().multiply(o.matrixWorld));
        if (g.index) g = g.toNonIndexed(); g.clearGroups();
        const mat = o.material as THREE.Material;
        (jeMat.get(mat) ?? (jeMat.set(mat, []), jeMat.get(mat)!)).push(g);
      }
      for (const k of o.children) lauf(k);
    };
    lauf(wurzel);
    for (const [mat, gs] of jeMat) { const me = new THREE.Mesh(gs.length === 1 ? gs[0] : mergeGeometries(gs)!, mat); me.castShadow = true; ziel.add(me); }
  };
  // 19.12. Abend: mehrere bewegliche Teile (Trommel, Hahn) – je Teil eine Untergruppe, im Ganzen ausgespart
  const teile: [THREE.Object3D, 'trommel' | 'hahn' | 'kopf'][] = [];
  m.traverse((o) => { if (o.userData.trommel) teile.push([o, 'trommel']); else if (o.userData.hahn) teile.push([o, 'hahn']); else if (o.userData.kopf) teile.push([o, 'kopf']); });
  const grp = new THREE.Group();
  backen(m, new THREE.Matrix4(), grp, teile.map(([o]) => o));
  for (const [teil, name] of teile) {
    const sub = new THREE.Group(); sub.userData[name] = true;
    const pos = new THREE.Vector3().setFromMatrixPosition(teil.matrixWorld); sub.position.copy(pos); sub.scale.setScalar(mass);
    // Geometrie im eigenen Raum des Teils (ohne Maß), das Maß trägt die Untergruppe
    backen(teil, teil.matrixWorld.clone().invert(), sub);
    grp.add(sub);
  }
  return grp;
}

/** Tripo-Waffen für die Hand (12.12., Robin: „die Waffen selbst sehen noch sehr simpel aus“): Datei, echte Länge der längsten Achse in m,
 *  Drehung (Euler xyz), damit der Lauf nach +z und oben nach +y zeigt, Griffpunkt als Anteil der gedrehten Box (0..1 je Achse) = Ursprung,
 *  Helligkeitsfaktor auf die (oft dunkle) Tripo-Textur. Bis das Modell geladen ist, hält die Figur die gebaute Waffe. */
interface WaffeTripo { datei: string; laenge: number; drehung: [number, number, number]; griff: [number, number, number]; ton?: number;
  /** Modell liegt schräg (Machete): erst nach der Hauptachse der Punkte ausrichten – längste → z (dickeres Ende = Griff nach −z), zweite → y */
  achse?: boolean }
export const WAFFEN_TRIPO: Partial<Record<Art, WaffeTripo>> = {
  // Tripo „worn 9mm police pistol“ (12.12., ~45 Credits): Modell längs z, oben y; Länge wie die gebaute (0,19 m vor Maß)
  pistole: { datei: 'waffe_pistole', laenge: 0.2, drehung: [0, 0, 0], griff: [0.5, 0.6, 0.2] },
  // Pumpgun (12.12., ~45 Credits): Länge wie die gebaute (1,08 m), Griff hinter dem Abzug
  schrot: { datei: 'waffe_schrot', laenge: 1.08, drehung: [0, 0, 0], griff: [0.5, 0.55, 0.42] },
  // Repetierer mit Zielfernrohr (12.12., ~45 Credits): 1,16 m wie das gebaute, Fernrohr oben → Griff tiefer in der Box
  gewehr: { datei: 'waffe_gewehr', laenge: 1.16, drehung: [0, Math.PI, 0], griff: [0.5, 0.43, 0.39] },
  // Buschmachete (12.12., ~45 Credits): 0,64 m wie die gebaute, Griff am hinteren Ende (Wischspur figur.ts 0,3–0,92 m an der Klinge)
  machete: { datei: 'waffe_machete', laenge: 0.64, drehung: [0, 0, 0], griff: [0.5, 0.5, 0.14], achse: true },
  // 19.12. Abend (Robin: BR – „an den verschiedenen Waffen nochmal sehr arbeiten“): MP und Sturmgewehr waren als einzige noch Kästen
  // neben den Tripo-Waffen. Je ~45 Credits wie am 12.12. (HD v3.1, Textur standard, PBR). Länge/Griffpunkt von den gebauten gemessen
  // (MP 0,64 m, Griff bei 44 % der Länge; Sturm 1,15 m, Griff bei 36,5 %)
  mp: { datei: 'waffe_mp', laenge: 0.64, drehung: [0, 0, 0], griff: [0.5, 0.62, 0.44] },
  // 20.12.: Modell liegt mit dem Lauf nach −z (wie das Jagdgewehr) – wurde seit 19.12. verkehrt herum gehalten (runde27/ruecken/hand_seite_alle.jpg)
  sturm: { datei: 'waffe_sturm', laenge: 1.15, drehung: [0, Math.PI, 0], griff: [0.5, 0.6, 0.365] },
};
const wLader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** Drehung, die die Hauptachsen der Modellpunkte auf z (längste) und y (zweite) legt; das dickere Ende der Längsachse zeigt nach −z */
export function hauptachsen(m: THREE.Object3D): THREE.Quaternion {
  m.updateMatrixWorld(true);
  const p: THREE.Vector3[] = [], v = new THREE.Vector3();
  m.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const a = (o.geometry as THREE.BufferGeometry).getAttribute('position'), schritt = Math.max(1, Math.floor(a.count / 4000));
    for (let i = 0; i < a.count; i += schritt) p.push(v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).clone());
  });
  const mitte = p.reduce((s, x) => s.add(x), new THREE.Vector3()).divideScalar(p.length);
  const k = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const x of p) { const d = [x.x - mitte.x, x.y - mitte.y, x.z - mitte.z]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k[i * 3 + j] += d[i] * d[j]; }
  const mal = (e: THREE.Vector3) => new THREE.Vector3(k[0] * e.x + k[1] * e.y + k[2] * e.z, k[3] * e.x + k[4] * e.y + k[5] * e.z, k[6] * e.x + k[7] * e.y + k[8] * e.z);
  const e1 = new THREE.Vector3(0.3, 0.2, 1).normalize();
  for (let i = 0; i < 60; i++) e1.copy(mal(e1).normalize());
  let e2 = new THREE.Vector3(1, 0.1, 0.2);
  for (let i = 0; i < 60; i++) { e2 = mal(e2); e2.addScaledVector(e1, -e2.dot(e1)).normalize(); }
  let e3 = new THREE.Vector3().crossVectors(e1, e2);
  // dickeres Ende (Streuung quer zur Klinge, entlang e3) = Griff → nach −z
  const t = p.map((x) => x.clone().sub(mitte).dot(e1)), tMin = Math.min(...t), tMax = Math.max(...t), L = tMax - tMin;
  const dicke = (vorn: boolean) => { const w = p.filter((_, i) => vorn ? t[i] > tMax - L * 0.2 : t[i] < tMin + L * 0.2).map((x) => x.clone().sub(mitte).dot(e3)); return Math.max(...w) - Math.min(...w); };
  if (dicke(true) > dicke(false)) { e1.negate(); e3.negate(); }
  e3 = new THREE.Vector3().crossVectors(e2, e1); // rechtshändig: x = y × z
  const basis = new THREE.Matrix4().makeBasis(e3, e2, e1); // Spalten = Modellachsen in Weltrichtung
  return new THREE.Quaternion().setFromRotationMatrix(basis).invert();
}
const wCache = new Map<Art, Promise<THREE.Object3D | null>>();
export function waffeTripo(art: Art, mass: number): Promise<THREE.Object3D | null> {
  const c = WAFFEN_TRIPO[art];
  if (!c) return Promise.resolve(null);
  if (!wCache.has(art)) wCache.set(art, wLader.loadAsync(`modelle/${c.datei}.glb`).then((g) => {
    const m = g.scene, h = new THREE.Group();
    const q = c.achse ? hauptachsen(m) : new THREE.Quaternion();
    m.quaternion.copy(new THREE.Quaternion().setFromEuler(new THREE.Euler(...c.drehung)).multiply(q)); h.add(m); h.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(h), gr = box.getSize(new THREE.Vector3());
    m.position.set(-(box.min.x + gr.x * c.griff[0]), -(box.min.y + gr.y * c.griff[1]), -(box.min.z + gr.z * c.griff[2]));
    h.scale.setScalar(c.laenge / Math.max(gr.x, gr.y, gr.z));
    m.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true;
      if (c.ton && o.material instanceof THREE.MeshStandardMaterial) { o.material = o.material.clone(); o.material.color.multiplyScalar(c.ton); }
    });
    return h;
  }).catch(() => null));
  return wCache.get(art)!.then((h) => { if (!h) return null; const k = h.clone(); k.scale.multiplyScalar(mass); return k; });
}

/** 12.12.: Beute am Boden mit den Tripo-Waffen statt der gebauten – gleich gelegt und skaliert wie backen(), je Tripo-Mesh ein Teil */
function tripoTeile(art: Art): Promise<{ geo: THREE.BufferGeometry; mat: THREE.Material }[] | null> {
  const typ = DINGE[art].typ;
  return waffeTripo(art, typ === 'fern' || typ === 'nah' ? 1.15 : 1.6).then((h) => {
    if (!h) return null;
    const w = new THREE.Group(); w.add(h);
    if (typ === 'nah' || typ === 'fern') w.rotation.z = Math.PI / 2;
    w.updateMatrixWorld(true);
    const teile: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
    w.traverse((o) => { if (o instanceof THREE.Mesh) teile.push({ geo: (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld), mat: o.material as THREE.Material }); });
    return teile.length ? teile : null;
  });
}

export class Dinge {
  readonly gruppe = new THREE.Group();
  private liste = new Map<number, Platz>();
  private zeit = 0;
  private sorten = new Map<Art, { teile: { geo: THREE.BufferGeometry; mat: THREE.Material }[] } & Buendel>();
  private ringe = new Map<string, Buendel>();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private achse = new THREE.Vector3(0, 1, 0);
  private eins = new THREE.Vector3(1, 1, 1); private klein = new THREE.Vector3(0.55, 1, 0.55);
  private gross = new THREE.Vector3(1, 1, 1);
  private pos = new THREE.Vector3();
  /** Sichtweite: ab nah wird gezeigt, ab fern nicht mehr (Handy kürzer) */
  constructor(private nah = 55, private fern = 70) {}

  /** Kisten-Öffnungen der letzten Sekunde (kisten.ts): Dinge, die dort auftauchen, steigen aus dem Kasten */
  kistenOffen: { x: number; y: number; z: number; t: number }[] = [];
  /** Lichtsäulen (19.12.): offener Zylinder, additiv, steigt 0,15 s hoch und verblasst in 2,2 s */
  private saeulen: { m: THREE.Mesh; t: number; stufe: number; x: number; y: number; max: number }[] = [];
  /** 19.12. Nacht: Deckenhöhe über (x, y, z) – drinnen endet die Säule an der Decke (haupt.ts setzt das) */
  decke?: (x: number, y: number, z: number) => number;
  /** 19.12. Nacht: unten (bis ~1,7 m bei 7 m Höhe) schwach – sonst überstrahlt die Säule den aufspringenden Deckel */
  private saeuleGeo = (() => {
    const g = new THREE.CylinderGeometry(0.32, 0.42, 1, 20, 28, true).translate(0, 0.5, 0), p = g.getAttribute('position'), f = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = Math.min(1, Math.max(0, (y - 0.08) / 0.16)), o = Math.min(1, Math.max(0, (1 - y) / 0.45)), v = (0.12 + 0.88 * k * k * (3 - 2 * k)) * o * o * (3 - 2 * o); f[i * 3] = f[i * 3 + 1] = f[i * 3 + 2] = v; }
    g.setAttribute('color', new THREE.BufferAttribute(f, 3)); return g;
  })();
  /** 19.12. Abend: Funkenstoß beim Aufschnappen (mit der Lichtsäule) – Funken in Stufenfarbe fliegen hoch und rieseln, höchstens 120 */
  private funken: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; r: number; g: number; b: number }[] = [];
  private funkenMesh = (() => {
    const m = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.055, 0), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 120);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(120 * 3), 3); m.count = 0; m.frustumCulled = false; return m;
  })();
  private funkenFarbe = new THREE.Color();
  /** 19.12.: Episch/Legendär am Boden – schmaler Lichtstrahl 2,6 m in Stufenfarbe (von Weitem zu sehen), höchstens 48 */
  private strahlen = (() => {
    const geo = new THREE.CylinderGeometry(0.05, 0.13, 2.6, 10, 1, true).translate(0, 1.3, 0), p = geo.getAttribute('position');
    // 23.12.: läuft nach oben aus (vorher stumpfes Ende), Ränder weich
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).map((_, i) => (p.getY(Math.floor(i / 3)) > 1.3 ? 0 : 1)), 3));
    const m = new THREE.InstancedMesh(geo, weicherRand(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexColors: true })), 48);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(48 * 3), 3); m.count = 0; m.frustumCulled = false; return m;
  })();
  private strahlFarbe = new THREE.Color();
  /** 20.12. abends (Robin: „Items schweben leicht mit Glow-Effekt in der Farbe“): weicher Leuchtschein um jeden schwebenden Fund,
   *  Billboard im Vertex-Shader (immer zur Kamera), additiv, Farbe = Seltenheit (Waffen) bzw. Ringfarbe der Sorte. Aus mit ?ohneschein */
  private schein = (() => {
    const N = 160, geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { zeit: { value: 0 } },
      vertexShader: `varying vec2 vP; varying vec3 vF;
        void main() {
          vP = position.xy;
          #ifdef USE_INSTANCING_COLOR
          vF = instanceColor;
          #else
          vF = vec3(1.0);
          #endif
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float s = length(instanceMatrix[0].xyz);
          mv.xy += position.xy * s;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec2 vP; varying vec3 vF;
        void main() {
          float r = length(vP); if (r > 1.0) discard;
          float a = pow(1.0 - r, 2.2);
          gl_FragColor = vec4(vF * a, 1.0);
        }`,
    });
    const m = new THREE.InstancedMesh(geo, mat, N);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); m.count = 0; m.frustumCulled = false; m.renderOrder = 4; return m;
  })();
  private scheinAn = typeof location === 'undefined' || !location.search.includes('ohneschein');
  /** 19.12.: Rückruf für den Fund-Klang (stufe -1 = keine Waffe in der Kiste) */
  fund?: (stufe: number, x: number, y: number) => void;
  /** 20.12. abends: liegt der Fund auf/in einem Möbelstück (Regal, Theke)? Dann schwebt er nur 6 cm (sonst ragt er ins Brett darüber) */
  /** 22.12.: Drehwinkel längs des Möbels (Machete im Regal stach beim Kreisen durch die Außenwand), false = liegt frei */
  aufMoebel?: (x: number, y: number, z: number) => number | false;
  private fundOffen: { x: number; y: number; stufe: number; t: number } | null = null;
  private fundSammeln(x: number, y: number, stufe: number) {
    const f = this.fundOffen;
    if (f && Math.hypot(f.x - x, f.y - y) < 0.5) { f.stufe = Math.max(f.stufe, stufe); return; }
    if (f) this.fund?.(f.stufe, f.x, f.y);
    this.fundOffen = { x, y, stufe, t: this.zeit };
  }
  /** 19.12. Abend: Säule + Funken auch ohne Kiste (Koloss-Beute) */
  beuteZeigen(x: number, y: number, z: number, stufe: number) { this.saeule(x, y, z - 0.3, stufe); }
  private saeulenFrei: THREE.Mesh[] = [];
  private saeuleNeu() { return new THREE.Mesh(this.saeuleGeo, weicherRand(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexColors: true }))); }
  private saeule(x: number, y: number, z: number, stufe: number) {
    const da = this.saeulen.find((s) => Math.hypot(s.x - x, s.y - y) < 0.5 && this.zeit - s.t < 2.2);
    if (da) { if (stufe > da.stufe) { da.stufe = stufe; (da.m.material as THREE.MeshBasicMaterial).color.setHex(STUFEN[stufe].farbe); } return; }
    // (wiederverwendet statt entsorgt: sonst übersetzte die nächste Kiste das Programm neu)
    const m = this.saeulenFrei.pop() ?? this.saeuleNeu();
    (m.material as THREE.MeshBasicMaterial).color.setHex(STUFEN[stufe].farbe);
    m.position.set(x, z, -y); m.frustumCulled = false; this.gruppe.add(m);
    this.saeulen.push({ m, t: this.zeit + 0.28, stufe, x, y, max: Math.max(0.8, Math.min(7, (this.decke?.(x, y, z) ?? Infinity) - z - 0.05)) }); // erst wenn der Deckel aufschnappt
    // Funken: 26 (Legendär 40) aus der Kistenöffnung, nach oben und außen, jeder etwas heller als die Stufenfarbe
    const c = this.funkenFarbe.setHex(STUFEN[stufe].farbe), n = stufe >= 4 ? 40 : 26;
    for (let i = 0; i < n && this.funken.length < 120; i++) {
      const w = Math.random() * Math.PI * 2, v = 1.2 + Math.random() * 2.2, hell = 0.08 + Math.random() * 0.3;
      this.funken.push({ x: x + Math.sin(w) * 0.2, y: y + Math.cos(w) * 0.2, z: z + 0.55, vx: Math.sin(w) * v * 0.55, vy: Math.cos(w) * v * 0.55, vz: 2.6 + Math.random() * 3.2,
        t: this.zeit + 0.26 + Math.random() * 0.06, r: c.r + (1 - c.r) * hell, g: c.g + (1 - c.g) * hell, b: c.b + (1 - c.b) * hell });
    }
  }

  // Kisten zeichnet kisten.ts – hier nur lose Dinge
  setzen(zeilen: DingZeile[]) { for (const z of zeilen) if (!istKiste(z[1])) this.liste.set(z[0], { zeile: z, sicht: false, phase: Math.random() * 6 }); }

  ereignis(e: (string | number)[]) {
    if (e[0] === 'ding+') {
      const z = e.slice(1) as DingZeile; if (istKiste(z[1])) return;
      // aus einer gerade geöffneten Kiste: erst nach dem Deckel (0,3 s) aus dem Kasten steigen
      const k = this.kistenOffen.find((k) => Math.hypot(k.x - z[3], k.y - z[4]) < 1.8 && Math.abs(k.z - z[5]) < 1);
      // weiter als 0,6 m weg: aus der Kiste geworfen (große Kisten draußen, 19.12.), sonst liegt es im Kasten
      const geworfen = !!k && Math.hypot(k.x - z[3], k.y - z[4]) > 0.6;
      this.liste.set(z[0], { zeile: z, sicht: false, phase: 0, auf: k ? this.zeit + 0.3 + (geworfen ? (z[0] % 4) * 0.08 : 0) : undefined, inKiste: !!k && !geworfen,
        von: geworfen ? [k.x, k.y, k.z + 0.4] : undefined });
      // Lichtsäule über der Kiste in der Farbe der besten Waffe (ab Selten), einmal je Kiste
      if (k && (z[6] ?? 0) >= 2) this.saeule(k.x, k.y, k.z, z[6]!);
      // Fund-Klang: einmal je Kiste mit der besten Stufe (kurz gesammelt, die Teile kommen im selben Takt)
      if (k && this.fund) { const st = DINGE[ARTEN[z[1]]]?.typ === 'fern' || DINGE[ARTEN[z[1]]]?.typ === 'nah' ? z[6] ?? 0 : -1; this.fundSammeln(k.x, k.y, st); }
    }
    else if (e[0] === 'ding-') this.liste.delete(e[1] as number);
  }

  /** nächstes Ding in Reichweite (gleiche Regel wie der Server) */
  naechstes(x: number, y: number, z: number, r = 1.8): { art: Art; n: number; x: number; y: number; stufe: number } | null {
    let best: DingZeile | null = null, bd = r;
    for (const { zeile: q } of this.liste.values()) {
      if (Math.abs(q[3] - x) > r || Math.abs(q[4] - y) > r) continue;
      const d = Math.hypot(q[3] - x, q[4] - y);
      if (d < bd && Math.abs(q[5] - z) < 2) { bd = d; best = q; }
    }
    return best ? { art: ARTEN[best[1]], n: best[2], x: best[3], y: best[4], stufe: best[6] ?? 0 } : null;
  }

  /** Platz für n Instanzen schaffen (verdoppeln, alte Meshes ersetzen) */
  private platz(b: Buendel, teile: { geo: THREE.BufferGeometry; mat: THREE.Material }[], n: number, schatten: boolean) {
    const kap = b.meshes[0]?.instanceMatrix.count ?? 0;
    if (n <= kap) return;
    let neu = Math.max(16, kap);
    while (neu < n) neu *= 2;
    for (const m of b.meshes) { this.gruppe.remove(m); m.dispose(); }
    b.meshes = teile.map(({ geo, mat }) => {
      const m = new THREE.InstancedMesh(geo, mat, neu);
      m.frustumCulled = false; m.castShadow = schatten; m.count = 0;
      this.gruppe.add(m);
      return m;
    });
  }

  /** Vorab-Übersetzen (Ladebildschirm): fertige Tripo-Modelle bekommen ein eigenes Programm – haupt.ts reicht renderer.compileAsync herein */
  uebersetzen?: (o: THREE.Object3D) => Promise<unknown>;

  private sorte(art: Art) {
    let s = this.sorten.get(art);
    if (!s) {
      const neu = { teile: backen(art), meshes: [] as THREE.InstancedMesh[], n: 0 };
      s = neu; this.sorten.set(art, neu);
      // gebaute Waffe, bis das Tripo-Modell geladen ist; dann Meshes verwerfen, platz() baut sie im nächsten Bild neu
      if (WAFFEN_TRIPO[art]) void tripoTeile(art).then(async (tt) => {
        if (!tt) return;
        if (this.uebersetzen) { // erst übersetzen, dann tauschen – sonst hängt das Bild beim ersten Anblick (13.12.: 180 ms im Flug)
          const probe = new THREE.Group();
          for (const { geo, mat } of tt) { const m = new THREE.InstancedMesh(geo, mat, 1); m.castShadow = true; probe.add(m); }
          await this.uebersetzen(probe).catch(() => undefined);
        }
        for (const m of neu.meshes) { this.gruppe.remove(m); m.dispose(); }
        neu.meshes = []; neu.teile = tt;
        this.bilder.delete(art); this.bilderStand++;
      });
    }
    return s;
  }

  /** Hotbar-Bildchen (13.12.): das echte Modell schräg von oben in 128×128 gerendert, als data-URL; nach dem Tripo-Tausch neu */
  private bilder = new Map<Art, string>();
  /** zählt hoch, wenn Bildchen ungültig wurden (Hotbar zeichnet dann neu) */
  bilderStand = 0;
  private bildZiel: THREE.WebGLRenderTarget | null = null;
  /** hinter dem Ladebildschirm: ein fehlendes Bildchen je Aufruf; true = alle da (21.12.) */
  bildVorrat(renderer: THREE.WebGLRenderer): boolean {
    const art = ARTEN.find((a) => a !== 'faust' && DINGE[a].typ !== 'kiste' && !this.bilder.has(a));
    if (art) this.bildVon(art, renderer);
    return !art;
  }
  bildVon(art: Art, renderer: THREE.WebGLRenderer): string {
    const fertig = this.bilder.get(art); if (fertig) return fertig;
    const N = 128;
    if (!this.bildZiel) { this.bildZiel = new THREE.WebGLRenderTarget(N, N, { samples: 4 }); this.bildZiel.texture.colorSpace = THREE.SRGBColorSpace; }
    const szene = new THREE.Scene(), g = new THREE.Group();
    for (const { geo, mat } of this.sorte(art).teile) g.add(new THREE.Mesh(geo, mat));
    // flach hinlegen wie in der Welt, dann schräg ansehen
    g.rotation.set(0, Math.PI * 0.25, 0); szene.add(g);
    const box = new THREE.Box3().setFromObject(g), mitte = box.getCenter(new THREE.Vector3()), gr = box.getSize(new THREE.Vector3()).length() || 0.3;
    const kam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
    kam.position.copy(mitte).add(new THREE.Vector3(0, 0.75, 1).normalize().multiplyScalar(gr * 1.75)); kam.lookAt(mitte);
    szene.add(new THREE.HemisphereLight(0xffffff, 0x404048, 2.2));
    const l = new THREE.DirectionalLight(0xffffff, 2.4); l.position.set(1, 2, 1.5); szene.add(l);
    const altZiel = renderer.getRenderTarget(), altFarbe = renderer.getClearColor(new THREE.Color()), altA = renderer.getClearAlpha(), altSchatten = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.bildZiel); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(szene, kam);
    const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(this.bildZiel, 0, 0, N, N, px);
    renderer.setRenderTarget(altZiel); renderer.setClearColor(altFarbe, altA); renderer.shadowMap.autoUpdate = altSchatten;
    const c = document.createElement('canvas'); c.width = c.height = N; const cx = c.getContext('2d')!, bild = cx.createImageData(N, N);
    for (let y = 0; y < N; y++) bild.data.set(px.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4); // WebGL liest von unten
    cx.putImageData(bild, 0, 0);
    const url = c.toDataURL('image/png'); this.bilder.set(art, url);
    return url;
  }

  private ring(typ: string) {
    let r = this.ringe.get(typ);
    if (!r) { r = { meshes: [], n: 0 }; this.ringe.set(typ, r); }
    return r;
  }

  /** alle Arten schon anlegen (je ein leeres Mesh), damit ihre Programme hinter dem Ladebildschirm übersetzt werden und nicht beim
   *  ersten Anblick (13.12.: „muster0“ = Holzmaterial der Waffen hing 270–470 ms beim Landen) */
  alleAnlegen() {
    { const m = this.saeuleNeu(); m.visible = false; this.gruppe.add(m); this.saeulenFrei.push(m); } // Lichtsäule: Programm mit vorbereiten
    for (const art of ARTEN) { if (DINGE[art].typ === 'kiste') continue; this.sorte(art); this.ring(DINGE[art].typ); }
    STUFEN.forEach((_, k) => this.ring('s' + k));
    this.zeichnen(0, 1e9, 1e9);
    for (const [, s] of this.sorten) this.platz(s, s.teile, 1, true);
    for (const [typ, r] of this.ringe) { const rm = ringMat.get(typ); if (rm) this.platz(r, [{ geo: ringGeo, mat: rm }], 1, false); }
  }

  zeichnen(dt: number, x: number, y: number) {
    this.zeit += dt;
    if (this.fundOffen && this.zeit - this.fundOffen.t > 0.05) { const f = this.fundOffen; this.fundOffen = null; if (f.stufe >= 0) this.fund?.(f.stufe, f.x, f.y); }
    for (let i = this.saeulen.length - 1; i >= 0; i--) {
      const s = this.saeulen[i], a = this.zeit - s.t;
      if (a > 2.2) { s.m.visible = false; this.saeulenFrei.push(s.m); this.saeulen.splice(i, 1); continue; }
      if (a < 0) { s.m.visible = false; continue; }
      s.m.visible = true;
      const hoch = s.max * Math.min(1, a / 0.15);
      s.m.scale.set(1, hoch, 1);
      (s.m.material as THREE.MeshBasicMaterial).opacity = 0.55 * Math.min(1, a / 0.1) * (1 - Math.max(0, a - 0.8) / 1.4);
    }
    // Funken: Schwerkraft mit Luftwiderstand, 1,1 s Leben, am Ende kleiner
    if (!this.funkenMesh.parent) this.gruppe.add(this.funkenMesh);
    let fn = 0;
    for (let i = this.funken.length - 1; i >= 0; i--) {
      const f = this.funken[i], a = this.zeit - f.t;
      if (a > 1.1) { this.funken.splice(i, 1); continue; }
      if (a < 0) continue;
      f.vz -= 6 * dt; const luft = Math.exp(-2.2 * dt); f.vx *= luft; f.vy *= luft; f.vz *= Math.exp(-0.8 * dt);
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      const g = (1 - a / 1.1) * (0.7 + 0.3 * Math.sin(a * 40 + i));
      this.m4.makeScale(g, g, g).setPosition(f.x, f.z, -f.y); this.funkenMesh.setMatrixAt(fn, this.m4);
      this.funkenMesh.setColorAt(fn++, this.funkenFarbe.setRGB(f.r, f.g, f.b));
    }
    this.funkenMesh.count = fn; this.funkenMesh.instanceMatrix.needsUpdate = true; if (this.funkenMesh.instanceColor) this.funkenMesh.instanceColor.needsUpdate = true;
    for (const b of this.sorten.values()) b.n = 0;
    for (const b of this.ringe.values()) b.n = 0;
    // erst zählen, dann Platz schaffen, dann füllen
    const sichtbar: Platz[] = [];
    for (const p of this.liste.values()) {
      const q = p.zeile, d = Math.max(Math.abs(q[3] - x), Math.abs(q[4] - y));
      if (!p.sicht && d < this.nah) p.sicht = true; else if (p.sicht && d > this.fern) p.sicht = false;
      if (!p.sicht) continue;
      sichtbar.push(p);
      const art = ARTEN[q[1]];
      this.sorte(art).n++;
      this.ring(ringSchluessel(q)).n++;
    }
    for (const s of this.sorten.values()) { this.platz(s, s.teile, s.n, true); for (const m of s.meshes) m.count = 0; }
    for (const [typ, r] of this.ringe) {
      let rm = ringMat.get(typ);
      if (!rm) { rm = new THREE.MeshBasicMaterial({ color: RING_FARBE[typ] ?? 0xff7a4a, transparent: true, opacity: typ === 's3' || typ === 's4' ? 0.8 : 0.55, depthWrite: false, blending: THREE.AdditiveBlending }); ringMat.set(typ, rm); }
      this.platz(r, [{ geo: ringGeo, mat: rm }], r.n, false);
      for (const m of r.meshes) m.count = 0;
    }
    this.strahlen.count = 0;
    if (!this.strahlen.parent) this.gruppe.add(this.strahlen);
    this.schein.count = 0;
    if (this.scheinAn && !this.schein.parent) this.gruppe.add(this.schein);
    for (const p of sichtbar) {
      const q = p.zeile, art = ARTEN[q[1]];
      const s = this.sorten.get(art)!, r = this.ringe.get(ringSchluessel(q))!;
      this.q.setFromAxisAngle(this.achse, (q[0] * 2.399) % (Math.PI * 2));
      // aus der Kiste steigen: vorher unsichtbar klein, dann 0,45 s hoch mit leichtem Überschießen
      let hoch = 0, gr = 1;
      let px = q[3], py = q[4], pz = q[5];
      if (p.von && p.auf !== undefined) {
        // im Bogen aus der Kiste: 0,55 s, Scheitel 0,9 m, dreht sich dabei; vorher in der Kiste versteckt
        const u = (this.zeit - p.auf) / 0.55;
        if (u >= 1.8) { p.auf = undefined; p.von = undefined; }
        else if (u < 0) { gr = 0.01; px = p.von[0]; py = p.von[1]; pz = p.von[2] - 0.3; }
        else if (u < 1) {
          px = p.von[0] + (q[3] - p.von[0]) * u; py = p.von[1] + (q[4] - p.von[1]) * u;
          pz = p.von[2] + (q[5] - p.von[2]) * u + 0.9 * 4 * u * (1 - u); gr = 0.6 + 0.4 * u;
          this.q.setFromAxisAngle(this.achse, (q[0] * 2.399 + u * 5) % (Math.PI * 2));
        } else hoch = 0.1 * Math.sin(Math.min(1, (u - 1) / 0.8) * Math.PI) * (1.8 - u); // kleiner Hüpfer beim Landen
      } else if (p.auf !== undefined) {
        const u = (this.zeit - p.auf) / 0.45;
        if (u >= 1.6) p.auf = undefined;
        else if (u < 0) { hoch = -0.3; gr = 0.01; }
        else { const k = Math.min(1, u); hoch = -0.3 * (1 - k) + 0.12 * Math.sin(Math.min(1, u / 1.6) * Math.PI); gr = 0.3 + 0.7 * k; }
      }
      // 20.12.: Waffen ab Ungewöhnlich schweben nach der Landung über ihrem Ring und drehen sich langsam (im Truhenbild lagen sie klein
      // und flach auf dem Pflaster, `runde27/truhe/blatt.jpg`); Einschweben 0,6 s, damit der Landehüpfer erhalten bleibt
      let schweben = 0;
      const typ = DINGE[art]?.typ;
      // 20.12. abends (Robin: „Items könnten statt liegen leicht schweben mit Glow“): alle losen Funde schweben, Waffen etwas höher
      const waffe = (typ === 'fern' || typ === 'nah') && art !== 'faust';
      if (typ !== 'kiste' && !p.inKiste && p.auf === undefined) {
        p.schwebt = Math.min(1, (p.schwebt ?? 0) + dt / 0.6);
        if (p.moebel === undefined) p.moebel = this.aufMoebel?.(q[3], q[4], q[5]) ?? false;
        schweben = (p.moebel !== false ? 0.06 : waffe ? 0.42 : 0.34) * p.schwebt * p.schwebt * (3 - 2 * p.schwebt);
        this.q.setFromAxisAngle(this.achse, p.moebel !== false ? p.moebel : ((q[0] * 2.399) + this.zeit * 0.9 * p.schwebt) % (Math.PI * 2));
      }
      this.m4.compose(this.pos.set(px, pz + 0.06 + hoch + schweben + Math.sin(this.zeit * 2 + p.phase) * (0.025 + schweben * 0.15), -py), this.q, this.gross.setScalar(gr));
      for (const m of s.meshes) m.setMatrixAt(m.count++, this.m4);
      const fliegt = !!p.von && p.auf !== undefined && this.zeit - p.auf < 0.55; // Ring erst nach der Landung
      this.m4.compose(this.pos.set(q[3], q[5] + 0.03, -q[4]), this.q, fliegt ? this.gross.setScalar(0.001) : p.inKiste ? this.klein : this.eins);
      for (const m of r.meshes) m.setMatrixAt(m.count++, this.m4);
      if (this.scheinAn && schweben > 0.02 && this.schein.count < 160) {
        const n = this.schein.count++, st = q[6] ?? 0;
        this.m4.compose(this.pos.set(px, pz + 0.12 + schweben + Math.sin(this.zeit * 2 + p.phase) * (0.025 + schweben * 0.15), -py), this.q.identity(), this.gross.setScalar((waffe ? 0.7 + st * 0.08 : 0.55) * (p.schwebt ?? 1)));
        this.schein.setMatrixAt(n, this.m4);
        this.schein.setColorAt(n, this.strahlFarbe.setHex(RING_FARBE[ringSchluessel(q)] ?? 0xff7a4a).multiplyScalar((waffe ? 0.95 + st * 0.12 : 0.85) * (0.85 + 0.15 * Math.sin(this.zeit * 3 + p.phase))));
      }
      if ((q[6] ?? 0) >= 3 && !p.inKiste && !fliegt && this.strahlen.count < 48) {
        const n = this.strahlen.count++;
        this.m4.makeTranslation(q[3], q[5], -q[4]); this.strahlen.setMatrixAt(n, this.m4);
        this.strahlen.setColorAt(n, this.strahlFarbe.setHex(STUFEN[q[6]!].farbe).multiplyScalar(0.75 + 0.25 * Math.sin(this.zeit * 3 + p.phase)));
      }
    }
    this.strahlen.instanceMatrix.needsUpdate = true; if (this.strahlen.instanceColor) this.strahlen.instanceColor.needsUpdate = true;
    this.schein.instanceMatrix.needsUpdate = true; if (this.schein.instanceColor) this.schein.instanceColor.needsUpdate = true;
    for (const b of [...this.sorten.values(), ...this.ringe.values()]) for (const m of b.meshes) m.instanceMatrix.needsUpdate = true;
  }

  get anzahl() { return this.liste.size; }
}
