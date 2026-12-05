/**
 * Stadtbild auf der Bühne: Mauer mit Türmen und Toren, Stege mit Booten und
 * der Kleinkram in Höfen, Gärten und auf dem Marktplatz (Beete, Zäune,
 * Kisten, Brunnen, Marktstände …). Was wohin gehört, rechnet `stadtbild.ts`
 * neben dem Adapter; hier wird nur gezeichnet.
 *
 * Je Form ein Topf Instanzen (ein Draw Call), die Matrizen werden nur neu
 * gerechnet, wenn sich das Stadtbild oder die Höhen ändern. In jedem Bild
 * kommen nur die sichtbaren Einträge in den Topf; der Kleinkram zusätzlich
 * nur in der Nähe der Kamera — aus der Spielhöhe ist ein Fass kleiner als
 * ein Pixel und kostete trotzdem seine Dreiecke.
 */

import * as THREE from 'three';

import type { DingArt, Stadtdeko as Deko } from '../stadtbild';
import { Bauer } from './geometrie';
import { hoeheAn } from './gelaende';
import { Instanzen, entsorgeStoff, kugelSichtbar, schreibeMatrix } from './instanzen';
import { patche, type Gemeinsam } from './shader';
import type { Bild, Teil } from './typen';
import type { WeltDaten } from './welt';

const STEIN = '#c2b8a3';
const STEIN_D = '#9a9180';
const STEIN_H = '#d6cdb8';
const ZIEGEL = '#a84c32';
const SCHIEFER = '#5b6578';
const HOLZ = '#a0703f';
const HOLZ_D = '#6e4a2e';
const HOLZ_H = '#c49a62';
const ERDE = '#6b4a30';
const GRUEN = '#5f8f3a';
const GRUEN_D = '#46702c';
const WASSER = '#4f8fb3';

type Form = 'mauer' | 'turm' | 'tor' | 'steg' | 'boot' | Exclude<DingArt, 'laterne'>;

/** Bis zu dieser Entfernung (Welteinheiten) zeichnet die Bühne die Form, je Qualität. */
function weite(form: Form, q: Bild['qualitaet']): number {
  if (form === 'mauer' || form === 'turm' || form === 'tor' || form === 'steg' || form === 'boot') return 400;
  if (q === 'niedrig') return 0;
  const gross = form === 'stadtbrunnen' || form === 'stand' || form === 'brunnen';
  return (q === 'hoch' ? 85 : 55) * (gross ? 1.5 : 1);
}

/** Wirft die Form einen Schatten? Nur was hoch genug ist, dass man ihn sieht. */
const WIRFT = new Set<Form>(['mauer', 'turm', 'tor', 'stand', 'stadtbrunnen', 'brunnen', 'steg']);

// ---------------------------------------------------------------------------
// Formen (Modellraum: Boden y = 0, Mitte im Ursprung, Länge längs X bzw. +Z)
// ---------------------------------------------------------------------------

function zinnen(b: Bauer, laenge: number, y: number): void {
  for (const z of [-0.12, 0.12]) {
    for (let x = -laenge / 2 + 0.13; x < laenge / 2; x += 0.26) b.quader(x, y, z, 0.13, 0.13, 0.07, STEIN, STEIN_H);
  }
}

/** Ein Feld Mauer längs X (−0,5 … 0,5). Steckt 0,2 im Boden, damit sie am Hang nicht schwebt. */
function mauerForm(): THREE.BufferGeometry {
  const b = new Bauer();
  b.quader(0, -0.2, 0, 1.02, 0.28, 0.28, STEIN_D);
  b.quader(0, 0.08, 0, 1.0, 0.6, 0.22, STEIN);
  // Steinlagen: helle und dunkle Streifen, sonst sah die Mauer aus wie Beton.
  for (const [y, f] of [
    [0.24, STEIN_H],
    [0.44, STEIN_D],
  ] as const) {
    b.quader(0, y, 0.112, 1.0, 0.025, 0.004, f);
    b.quader(0, y, -0.112, 1.0, 0.025, 0.004, f);
  }
  b.quader(0, 0.68, 0, 1.0, 0.04, 0.3, STEIN_D, STEIN_H);
  zinnen(b, 1, 0.72);
  b.verdecke(0.3, 0.35);
  return b.geometrie();
}

function turmForm(): THREE.BufferGeometry {
  const b = new Bauer();
  b.zylinder(0, -0.2, 0, 0.3, 0.3, 8, STEIN_D);
  b.zylinder(0, 0.08, 0, 0.27, 1.02, 8, STEIN);
  b.zylinder(0, 1.08, 0, 0.32, 0.1, 8, STEIN_D);
  b.kegel(0, 1.18, 0, 0.35, 0.5, 8, SCHIEFER);
  // Schießscharten mit Licht dahinter: Nachts glimmen die Türme.
  b.mitStil({ glanz: 1 }, () => {
    for (let a = 0; a < 4; a++) {
      const w = (a / 4) * Math.PI * 2 + Math.PI / 8;
      b.quader(Math.cos(w) * 0.27, 0.72, Math.sin(w) * 0.27, 0.05, 0.12, 0.05, '#283646');
    }
  });
  b.verdecke(0.35, 0.35);
  return b.geometrie();
}

/** Torbogen längs X: zwei Pfeiler, ein Sturz mit Zinnen, ein offenes Holztor. */
function torForm(): THREE.BufferGeometry {
  const b = new Bauer();
  for (const x of [-0.5, 0.5]) {
    b.quader(x, -0.2, 0, 0.32, 1.05, 0.36, STEIN);
    b.quader(x, 0.85, 0, 0.36, 0.06, 0.4, STEIN_D);
  }
  b.quader(0, 0.55, 0, 0.7, 0.28, 0.3, STEIN, STEIN_H);
  b.quader(0, 0.5, 0, 0.7, 0.05, 0.31, STEIN_D);
  zinnen(b, 1.3, 0.83);
  // Offene Torflügel an den Pfeilern.
  for (const s of [-1, 1]) b.quader(s * 0.3, 0, 0.17, 0.05, 0.46, 0.22, HOLZ_D);
  b.verdecke(0.3, 0.3);
  return b.geometrie();
}

/** Ein Feld Steg längs +Z (0 … 1), Deck auf 0,24 über dem Wasser, Pfähle bis tief hinunter. */
function stegForm(): THREE.BufferGeometry {
  const b = new Bauer();
  for (let i = 0; i < 4; i++) b.quader(-0.165 + i * 0.11, 0.2, 0.5, 0.1, 0.05, 1.0, i % 2 ? HOLZ : HOLZ_H);
  b.quader(-0.22, 0.17, 0.5, 0.03, 0.04, 1.0, HOLZ_D);
  b.quader(0.22, 0.17, 0.5, 0.03, 0.04, 1.0, HOLZ_D);
  for (const x of [-0.22, 0.22]) b.zylinder(x, -1.2, 0.95, 0.035, 1.48, 5, HOLZ_D);
  return b.geometrie();
}

/** Ruderboot längs +Z, Wasserlinie y = 0. */
function bootForm(): THREE.BufferGeometry {
  const b = new Bauer();
  const L = 0.62;
  const W = 0.24;
  const rumpf = '#7d5130';
  // Rumpf aus zwei schrägen Seiten und einem spitzen Bug — beidseitig, weil man
  // von oben in das offene Boot hinein und von der Seite auf den Rumpf sieht
  // (der Stoff ist einseitig, eine Windung allein verschwände je nach Blick).
  const seite = (a: number[], b2: number[], c: number[], d: number[], hell: number) => {
    b.viereck(a, b2, c, d, rumpf, hell);
    b.viereck(a, d, c, b2, rumpf, hell * 0.85);
  };
  const bug = (a: number[], b2: number[], c: number[], hell: number) => {
    b.dreieck(a, b2, c, rumpf, hell);
    b.dreieck(a, c, b2, rumpf, hell * 0.85);
  };
  seite([-W / 2, 0.1, -L / 2], [-W / 2, 0.1, L / 2 - 0.12], [-W / 4, -0.04, L / 2 - 0.12], [-W / 4, -0.04, -L / 2], 0.9);
  seite([W / 4, -0.04, -L / 2], [W / 4, -0.04, L / 2 - 0.12], [W / 2, 0.1, L / 2 - 0.12], [W / 2, 0.1, -L / 2], 1);
  bug([-W / 2, 0.1, L / 2 - 0.12], [0, 0.12, L / 2], [-W / 4, -0.04, L / 2 - 0.12], 0.95);
  bug([W / 4, -0.04, L / 2 - 0.12], [0, 0.12, L / 2], [W / 2, 0.1, L / 2 - 0.12], 1);
  b.quader(0, -0.04, -0.02, W / 2, 0.02, L - 0.12, HOLZ_D);
  b.quader(0, -0.04, -L / 2, W, 0.14, 0.02, rumpf);
  b.quader(0, 0.06, 0.02, W - 0.02, 0.025, 0.07, HOLZ_H);
  b.quader(0, 0.06, -0.18, W - 0.02, 0.025, 0.06, HOLZ_H);
  // Ruder quer darüber.
  b.mit(0, 0.09, 0.02, 0.35, () => b.quader(0, 0, 0, 0.5, 0.015, 0.025, HOLZ));
  return b.geometrie();
}

function beetForm(): THREE.BufferGeometry {
  const b = new Bauer();
  for (let i = 0; i < 3; i++) {
    const z = -0.26 + i * 0.26;
    b.quader(0, 0, z, 0.74, 0.04, 0.17, ERDE);
    for (let k = 0; k < 5; k++) b.quader(-0.28 + k * 0.14, 0.04, z, 0.09, 0.07 + ((k + i) % 3) * 0.02, 0.09, (k + i) % 2 ? GRUEN : GRUEN_D);
  }
  return b.geometrie();
}

/** Lattenzaun längs X, eine Feldkante lang. */
function zaunForm(): THREE.BufferGeometry {
  const b = new Bauer();
  const f = '#e0d2b4';
  for (let i = 0; i < 7; i++) b.quader(-0.45 + i * 0.15, 0, 0, 0.035, 0.17, 0.025, f);
  b.quader(0, 0.05, 0, 0.94, 0.025, 0.02, '#c9b994');
  b.quader(0, 0.12, 0, 0.94, 0.025, 0.02, '#c9b994');
  return b.geometrie();
}

function kistenForm(): THREE.BufferGeometry {
  const b = new Bauer();
  b.quader(-0.12, 0, 0.05, 0.17, 0.15, 0.17, '#a77b4a', HOLZ_H);
  b.quader(0.08, 0, -0.06, 0.15, 0.13, 0.15, '#94683c', HOLZ_H);
  b.quader(-0.04, 0.15, 0.0, 0.14, 0.12, 0.14, '#b68a54', '#d2aa72');
  b.quader(0.24, 0, 0.18, 0.2, 0.025, 0.2, HOLZ_D);
  return b.geometrie();
}

function fassForm(): THREE.BufferGeometry {
  const b = new Bauer();
  for (const [x, z] of [
    [-0.08, 0.04],
    [0.1, -0.05],
  ]) {
    b.zylinder(x, 0, z, 0.075, 0.18, 7, '#7a5232', 0.068);
    b.zylinder(x, 0.035, z, 0.079, 0.02, 7, '#3b3b3b');
    b.zylinder(x, 0.13, z, 0.077, 0.02, 7, '#3b3b3b');
  }
  return b.geometrie();
}

/** Ziehbrunnen im Hof: Steinring, Pfosten, kleines Dach. */
function brunnenForm(): THREE.BufferGeometry {
  const b = new Bauer();
  b.zylinder(0, 0, 0, 0.17, 0.14, 8, STEIN);
  b.zylinder(0, 0.14, 0, 0.13, 0.005, 8, '#2f4f63');
  for (const x of [-0.15, 0.15]) b.quader(x, 0.14, 0, 0.03, 0.24, 0.03, HOLZ_D);
  b.quader(0, 0.33, 0, 0.32, 0.02, 0.02, HOLZ_D);
  b.satteldach(0, 0.36, 0, 0.32, 0.26, 0.1, ZIEGEL, HOLZ_D, 0.03);
  return b.geometrie();
}

/** Stadtbrunnen auf dem Markt: achteckiges Becken, Säule, Schale, Wasser. */
function stadtbrunnenForm(): THREE.BufferGeometry {
  const b = new Bauer();
  b.zylinder(0, 0, 0, 0.44, 0.03, 8, STEIN_D);
  b.zylinder(0, 0.03, 0, 0.4, 0.11, 8, STEIN, 0.41);
  b.mitStil({ glanz: 0.25 }, () => b.zylinder(0, 0.13, 0, 0.36, 0.005, 8, WASSER));
  b.zylinder(0, 0.03, 0, 0.06, 0.32, 6, STEIN_H);
  b.kegel(0, 0.3, 0, 0.17, 0.06, 8, STEIN, 0.07, true);
  b.mitStil({ glanz: 0.25 }, () => b.zylinder(0, 0.36, 0, 0.13, 0.005, 8, WASSER));
  b.zylinder(0, 0.36, 0, 0.035, 0.1, 6, STEIN_H);
  return b.geometrie();
}

function bankForm(): THREE.BufferGeometry {
  const b = new Bauer();
  b.quader(0, 0.07, 0, 0.4, 0.03, 0.1, HOLZ);
  b.quader(0, 0.1, -0.05, 0.4, 0.08, 0.02, HOLZ);
  for (const x of [-0.16, 0.16]) b.quader(x, 0, 0, 0.03, 0.07, 0.08, HOLZ_D);
  return b.geometrie();
}

function heuForm(): THREE.BufferGeometry {
  const b = new Bauer();
  // Rundballen liegend: Zylinder um X gedreht.
  b.mit(-0.12, 0.11, 0.05, 0, () => b.zylinder(0, -0.11, 0, 0.11, 0.22, 8, '#d8b860', 0.11), 1, 0, Math.PI / 2);
  b.mit(0.14, 0.1, -0.08, 0.6, () => b.zylinder(0, -0.1, 0, 0.1, 0.2, 8, '#ccaa50', 0.1), 1, 0, Math.PI / 2);
  return b.geometrie();
}

function karrenForm(): THREE.BufferGeometry {
  const b = new Bauer();
  b.quader(0, 0.09, 0, 0.3, 0.09, 0.2, HOLZ, HOLZ_H);
  for (const z of [-0.11, 0.11]) b.mit(0, 0.08, z, 0, () => b.zylinder(0, -0.015, 0, 0.08, 0.03, 8, HOLZ_D), 1, Math.PI / 2, 0);
  b.quader(0.27, 0.1, 0.05, 0.26, 0.02, 0.02, HOLZ_D);
  b.quader(0.27, 0.1, -0.05, 0.26, 0.02, 0.02, HOLZ_D);
  b.quader(-0.04, 0.18, 0, 0.18, 0.06, 0.14, '#d8b860');
  return b.geometrie();
}

function waescheForm(): THREE.BufferGeometry {
  const b = new Bauer();
  for (const x of [-0.38, 0.38]) b.quader(x, 0, 0, 0.025, 0.32, 0.025, HOLZ_D);
  b.quader(0, 0.3, 0, 0.76, 0.008, 0.008, '#e8e2d2');
  const farben = ['#f2eee2', '#6a8fc4', '#c45a4a', '#f2eee2', '#e2c35a'];
  for (let i = 0; i < farben.length; i++) b.quader(-0.28 + i * 0.14, 0.17, 0, 0.1, 0.13 - (i % 2) * 0.03, 0.008, farben[i]);
  return b.geometrie();
}

/** Marktstand: Tisch, vier Pfosten, gestreiftes Dach, Ware. */
function standForm(): THREE.BufferGeometry {
  const b = new Bauer();
  b.quader(0, 0.14, 0, 0.56, 0.04, 0.32, HOLZ);
  for (const x of [-0.26, 0.26]) for (const z of [-0.14, 0.14]) b.quader(x, 0, z, 0.03, 0.42, 0.03, HOLZ_D);
  for (let i = 0; i < 4; i++) b.quader(-0.21 + i * 0.14, 0.42, -0.02, 0.14, 0.02, 0.4, i % 2 ? '#f3ead8' : '#c0463a');
  const ware = ['#d9a441', '#c45a3a', '#8fb04a', '#e0c070'];
  for (let i = 0; i < 4; i++) b.quader(-0.18 + i * 0.12, 0.18, 0.04, 0.09, 0.05, 0.09, ware[i]);
  return b.geometrie();
}

const FORMEN: Record<Form, () => THREE.BufferGeometry> = {
  mauer: mauerForm,
  turm: turmForm,
  tor: torForm,
  steg: stegForm,
  boot: bootForm,
  beet: beetForm,
  zaun: zaunForm,
  kisten: kistenForm,
  fass: fassForm,
  brunnen: brunnenForm,
  stadtbrunnen: stadtbrunnenForm,
  bank: bankForm,
  heu: heuForm,
  karren: karrenForm,
  waesche: waescheForm,
  stand: standForm,
};

/** Fenster und Schießscharten (Glanz) glimmen nachts warm, das Brunnenwasser schimmert. */
const DEKO_LEUCHTEN = /* glsl */ `
totalEmissiveRadiance += vec3(1.0, 0.62, 0.28) * step(0.5, vGlanz) * smoothstep(0.15, 0.7, uNacht) * 1.6;
`;
const DEKO_FARBE = /* glsl */ `
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb + vec3(0.1, 0.14, 0.16), step(0.1, vGlanz) * (1.0 - step(0.5, vGlanz)) * (1.0 - uNacht));
`;

interface Topf {
  form: Form;
  inst: Instanzen;
  /** Je Eintrag 16 Matrixwerte. */
  matrizen: Float32Array;
  /** Je Eintrag x, y, z, Radius. */
  orte: Float32Array;
  zahl: number;
}

export class Stadtdeko implements Teil {
  readonly objekt = new THREE.Group();
  private stoff: THREE.MeshStandardMaterial;
  private geometrien = new Map<Form, THREE.BufferGeometry>();
  private toepfe = new Map<Form, Topf>();
  private version = -1;
  private plan: Deko | null = null;
  private hoehenNeu = false;

  constructor(g: Gemeinsam) {
    this.objekt.name = 'stadtdeko';
    this.stoff = patche(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }), g, {
      name: 'brosiedler-stadtdeko',
      vertexKopf: 'attribute float aGlanz; varying float vGlanz;',
      vertexForm: 'vGlanz = aGlanz;',
      fragmentKopf: 'varying float vGlanz;',
      fragmentFarbe: DEKO_FARBE,
      fragmentLeuchten: DEKO_LEUCHTEN,
    });
  }

  karteGeaendert(_w: WeltDaten, _felder: number[] | null, hoehen: boolean): void {
    // Die Dinge stehen auf dem Gelände: Ändern sich Höhen (Plateau eines neuen Gebäudes), neu setzen.
    if (hoehen) this.hoehenNeu = true;
  }

  private geometrie(form: Form): THREE.BufferGeometry {
    let g = this.geometrien.get(form);
    if (!g) {
      g = FORMEN[form]();
      this.geometrien.set(form, g);
    }
    return g;
  }

  /** Alle Einträge aus dem Stadtbild neu setzen. */
  private baue(w: WeltDaten, sb: Deko): void {
    const eintraege = new Map<Form, number[]>();
    const setze = (form: Form, x: number, y: number, z: number, dreh: number, r: number) => {
      let l = eintraege.get(form);
      if (!l) eintraege.set(form, (l = []));
      l.push(x, y, z, dreh, r);
    };
    for (const m of sb.mauern) {
      const laengsX = m.z0 === m.z1;
      const n = Math.round(laengsX ? m.x1 - m.x0 : m.z1 - m.z0);
      for (let t = 0; t < n; t++) {
        const x = laengsX ? m.x0 + t + 0.5 : m.x0;
        const z = laengsX ? m.z0 : m.z0 + t + 0.5;
        setze('mauer', x, hoeheAn(w, x, z), z, laengsX ? 0 : Math.PI / 2, 0.9);
      }
    }
    for (const t of sb.tuerme) setze('turm', t.x, hoeheAn(w, t.x, t.z), t.z, 0, 1.1);
    for (const t of sb.tore) setze('tor', t.x, hoeheAn(w, t.x, t.z), t.z, t.dreh ? Math.PI / 2 : 0, 1);
    for (const s of sb.stege) {
      for (let t = 0; t < s.laenge; t++) {
        const dx = [0, 1, 0, -1][s.dreh];
        const dz = [1, 0, -1, 0][s.dreh];
        setze('steg', s.x + dx * t, 0, s.z + dz * t, (s.dreh * Math.PI) / 2, 1.4);
      }
    }
    for (const b of sb.boote) setze('boot', b.x, 0, b.z, (b.dreh * Math.PI) / 2, 0.5);
    for (const d of sb.dinge) {
      if (d.art === 'laterne') continue;
      setze(d.art, d.x, hoeheAn(w, d.x, d.z), d.z, (d.dreh * Math.PI) / 2, d.art === 'stadtbrunnen' ? 0.6 : 0.45);
    }
    for (const [form, topf] of this.toepfe) {
      if (!eintraege.has(form)) topf.zahl = 0;
    }
    for (const [form, l] of eintraege) {
      const zahl = l.length / 5;
      let topf = this.toepfe.get(form);
      if (!topf || topf.inst.kapazitaet < zahl) {
        if (topf) {
          this.objekt.remove(topf.inst.mesh);
          topf.inst.entsorge();
        }
        const kap = Math.max(32, Math.ceil(zahl * 1.3));
        const inst = new Instanzen(this.geometrie(form), this.stoff, kap);
        inst.mesh.castShadow = WIRFT.has(form);
        inst.mesh.receiveShadow = true;
        inst.mesh.name = `stadtdeko-${form}`;
        this.objekt.add(inst.mesh);
        topf = { form, inst, matrizen: new Float32Array(kap * 16), orte: new Float32Array(kap * 4), zahl: 0 };
        this.toepfe.set(form, topf);
      }
      for (let i = 0; i < zahl; i++) {
        const [x, y, z, dreh, r] = [l[i * 5], l[i * 5 + 1], l[i * 5 + 2], l[i * 5 + 3], l[i * 5 + 4]];
        schreibeMatrix(topf.matrizen, i * 16, x, y, z, dreh, 1);
        topf.orte[i * 4] = x;
        topf.orte[i * 4 + 1] = y + r * 0.5;
        topf.orte[i * 4 + 2] = z;
        topf.orte[i * 4 + 3] = r;
      }
      topf.zahl = zahl;
    }
  }

  aktualisiere(b: Bild): void {
    const w = b.welt;
    const sb = w.stadtbild;
    // Ohne Versionszähler zählt jedes neue Plan-Objekt als neu (der Adapter setzt beide immer zusammen).
    const v = w.stadtbildVersion ?? 0;
    if (sb && (v !== this.version || sb !== this.plan || this.hoehenNeu)) {
      this.version = v;
      this.plan = sb;
      this.hoehenNeu = false;
      this.baue(w, sb);
    } else if (!sb && this.plan) {
      // Plan weg (z. B. andere Karte geladen): nichts Altes weiterzeichnen.
      this.plan = null;
      this.version = -1;
      for (const topf of this.toepfe.values()) topf.zahl = 0;
    }
    const kx = b.kameraPos.x;
    const kz = b.kameraPos.z;
    for (const topf of this.toepfe.values()) {
      const grenze = weite(topf.form, b.qualitaet);
      const g2 = grenze * grenze;
      let n = 0;
      if (grenze > 0) {
        for (let i = 0; i < topf.zahl; i++) {
          const x = topf.orte[i * 4];
          const z = topf.orte[i * 4 + 2];
          if ((x - kx) ** 2 + (z - kz) ** 2 > g2) continue;
          if (!kugelSichtbar(b.frustum, x, topf.orte[i * 4 + 1], z, topf.orte[i * 4 + 3])) continue;
          if (topf.inst.setze(n, topf.matrizen, i * 16, 1, 0, 0, 0)) n++;
        }
      }
      topf.inst.schliesse(n);
    }
  }

  entsorge(): void {
    for (const t of this.toepfe.values()) t.inst.entsorge();
    this.toepfe.clear();
    for (const g of this.geometrien.values()) g.dispose();
    this.geometrien.clear();
    entsorgeStoff(this.stoff);
  }
}
