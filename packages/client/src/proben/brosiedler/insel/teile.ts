/**
 * Weg B der Gebäude-Probe: Low-Poly-Häuser aus einfachen Formen.
 *
 * Jedes Gebäude ist eine Liste von TEILEN (Form, Stoff, Lage). Die Bühne
 * zeichnet jedes Teil eines Typs als EIN `InstancedMesh` für alle Gebäude
 * dieses Typs — so kostet die hundertste Hütte keinen einzigen Draw Call
 * mehr als die erste. Genau daran hängt, ob die Insel am iPhone flüssig
 * bleibt (docs/BROSIEDLER-PLAN.md, Abschnitt 8: unter 150 Draw Calls).
 *
 * Alle Maße in Feldern; der Ursprung ist die Mitte der Grundfläche am Boden.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { GebaeudeArt } from './karte';

export interface Teil {
  readonly form: THREE.BufferGeometry;
  readonly stoff: THREE.Material;
  readonly lage: THREE.Matrix4;
  /** Dreht sich um die eigene z-Achse (Mühlenflügel); Umdrehungen je Sekunde. */
  readonly dreht?: number;
}

function stoff(farbe: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: farbe, flatShading: true, roughness: 0.85, metalness: 0 });
}

export const STOFF = {
  wand: stoff('#ecdcb8'),
  balken: stoff('#6b4226'),
  reet: stoff('#d6a23c'),
  ziegel: stoff('#b4492f'),
  holz: stoff('#93603a'),
  holzDunkel: stoff('#5a3a22'),
  stein: stoff('#a39d92'),
  steinDunkel: stoff('#757068'),
  segel: stoff('#f1e8d4'),
  fenster: stoff('#3b3a4a'),
  sack: stoff('#e6d6ae'),
  netz: new THREE.MeshStandardMaterial({ color: '#5a4b3a', transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
};

const kiste = (b: number, h: number, t: number) => new THREE.BoxGeometry(b, h, t);
const walze = (r: number, h: number, seg = 7) => new THREE.CylinderGeometry(r, r, h, seg);

/** Ein Satteldach: Dreieck, quer zur x-Achse, in die Tiefe gezogen. Firsthöhe über der Traufe. */
function satteldach(breite: number, hoehe: number, tiefe: number): THREE.BufferGeometry {
  const form = new THREE.Shape();
  form.moveTo(-breite / 2, 0);
  form.lineTo(breite / 2, 0);
  form.lineTo(0, hoehe);
  form.closePath();
  const g = new THREE.ExtrudeGeometry(form, { depth: tiefe, bevelEnabled: false });
  g.translate(0, 0, -tiefe / 2);
  return g;
}

function m(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(s, s, s),
  );
}

/** Legt mehrere Formen mit demselben Stoff zu einer zusammen — ein Teil weniger, ein Draw Call weniger. */
function zusammen(...stuecke: [THREE.BufferGeometry, THREE.Matrix4][]): THREE.BufferGeometry {
  const fertig = stuecke.map(([g, lage]) => {
    const k = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(lage);
    k.deleteAttribute('uv');
    return k;
  });
  return mergeGeometries(fertig)!;
}

function huette(): Teil[] {
  return [
    { form: kiste(0.66, 0.4, 0.56), stoff: STOFF.wand, lage: m(0, 0.2, 0) },
    { form: satteldach(0.82, 0.36, 0.7), stoff: STOFF.reet, lage: m(0, 0.4, 0) },
    {
      form: zusammen(
        [kiste(0.14, 0.24, 0.02), m(0.12, 0.12, 0.285)],
        [kiste(0.1, 0.1, 0.02), m(-0.15, 0.24, 0.285)],
      ),
      stoff: STOFF.balken,
      lage: m(0, 0, 0),
    },
    { form: kiste(0.1, 0.26, 0.1), stoff: STOFF.steinDunkel, lage: m(-0.2, 0.62, -0.12) },
    {
      form: zusammen(
        [walze(0.035, 0.26), m(0.4, 0.04, -0.05, Math.PI / 2, 0, 0)],
        [walze(0.035, 0.26), m(0.4, 0.04, 0.03, Math.PI / 2, 0, 0)],
        [walze(0.035, 0.26), m(0.4, 0.1, -0.01, Math.PI / 2, 0, 0)],
      ),
      stoff: STOFF.holz,
      lage: m(0, 0, 0),
    },
  ];
}

function buergerhaus(): Teil[] {
  const pfosten: [THREE.BufferGeometry, THREE.Matrix4][] = [];
  for (const x of [-0.35, 0.35]) for (const z of [-0.31, 0.31]) pfosten.push([kiste(0.05, 0.72, 0.05), m(x, 0.36, z)]);
  pfosten.push([kiste(0.74, 0.04, 0.66), m(0, 0.36, 0)]);
  pfosten.push([kiste(0.05, 0.36, 0.02), m(0, 0.54, 0.335)]);
  pfosten.push([kiste(0.05, 0.4, 0.02), m(-0.18, 0.54, 0.335, 0, 0, 0.6)]);
  pfosten.push([kiste(0.05, 0.4, 0.02), m(0.18, 0.54, 0.335, 0, 0, -0.6)]);
  return [
    { form: kiste(0.7, 0.72, 0.62), stoff: STOFF.wand, lage: m(0, 0.36, 0) },
    { form: zusammen(...pfosten), stoff: STOFF.balken, lage: m(0, 0, 0) },
    { form: satteldach(0.86, 0.42, 0.76), stoff: STOFF.ziegel, lage: m(0, 0.72, 0) },
    {
      form: zusammen(
        [kiste(0.12, 0.12, 0.02), m(-0.18, 0.2, 0.315)],
        [kiste(0.12, 0.12, 0.02), m(0.18, 0.2, 0.315)],
        [kiste(0.1, 0.1, 0.02), m(-0.2, 0.56, 0.315)],
        [kiste(0.1, 0.1, 0.02), m(0.2, 0.56, 0.315)],
      ),
      stoff: STOFF.fenster,
      lage: m(0, 0, 0),
    },
  ];
}

function holzfaeller(): Teil[] {
  const stamm: [THREE.BufferGeometry, THREE.Matrix4][] = [];
  for (let i = 0; i < 3; i++) stamm.push([walze(0.07, 0.7), m(0.55, 0.07, -0.3 + i * 0.15, 0, 0, Math.PI / 2)]);
  for (let i = 0; i < 2; i++) stamm.push([walze(0.07, 0.7), m(0.55, 0.19, -0.23 + i * 0.15, 0, 0, Math.PI / 2)]);
  stamm.push([walze(0.12, 0.16, 8), m(-0.5, 0.08, 0.55)]);
  return [
    { form: kiste(1.0, 0.52, 0.78), stoff: STOFF.holz, lage: m(-0.2, 0.26, -0.15) },
    { form: satteldach(1.16, 0.42, 0.94), stoff: STOFF.holzDunkel, lage: m(-0.2, 0.52, -0.15) },
    { form: zusammen(...stamm), stoff: STOFF.balken, lage: m(0, 0, 0) },
    { form: kiste(0.18, 0.26, 0.02), stoff: STOFF.fenster, lage: m(-0.1, 0.13, 0.245) },
  ];
}

function fischer(): Teil[] {
  const pfaehle: [THREE.BufferGeometry, THREE.Matrix4][] = [];
  for (const x of [-0.55, 0.55]) for (const z of [-0.5, 0.5]) pfaehle.push([walze(0.05, 0.5), m(x, 0.25, z)]);
  pfaehle.push([walze(0.03, 0.7), m(0.75, 0.35, 0.65)]);
  pfaehle.push([walze(0.03, 0.7), m(0.75, 0.35, -0.15)]);
  return [
    { form: zusammen(...pfaehle), stoff: STOFF.holzDunkel, lage: m(0, 0, 0) },
    { form: kiste(1.3, 0.07, 1.2), stoff: STOFF.holz, lage: m(0, 0.5, 0) },
    { form: kiste(0.8, 0.42, 0.66), stoff: STOFF.wand, lage: m(-0.15, 0.74, -0.15) },
    { form: satteldach(0.98, 0.34, 0.82), stoff: STOFF.reet, lage: m(-0.15, 0.95, -0.15) },
    { form: kiste(0.02, 0.4, 0.78), stoff: STOFF.netz, lage: m(0.75, 0.45, 0.25) },
    { form: walze(0.1, 0.2, 8), stoff: STOFF.balken, lage: m(0.35, 0.63, 0.35) },
  ];
}

function muehle(): Teil[] {
  const fluegel: [THREE.BufferGeometry, THREE.Matrix4][] = [];
  for (let i = 0; i < 4; i++) {
    const w = (i * Math.PI) / 2;
    fluegel.push([kiste(0.16, 0.62, 0.015), m(Math.sin(w) * 0.36, Math.cos(w) * 0.36, 0, 0, 0, -w)]);
    fluegel.push([kiste(0.03, 0.72, 0.03), m(Math.sin(w) * 0.36, Math.cos(w) * 0.36, -0.015, 0, 0, -w)]);
  }
  return [
    { form: new THREE.CylinderGeometry(0.38, 0.52, 1.05, 8), stoff: STOFF.stein, lage: m(0, 0.525, 0) },
    { form: new THREE.ConeGeometry(0.46, 0.42, 8), stoff: STOFF.holzDunkel, lage: m(0, 1.26, 0) },
    { form: kiste(0.18, 0.28, 0.04), stoff: STOFF.holzDunkel, lage: m(0, 0.14, 0.48) },
    { form: zusammen(...fluegel), stoff: STOFF.segel, lage: m(0, 1.12, 0.5), dreht: 0.18 },
    {
      form: zusammen(
        [new THREE.SphereGeometry(0.1, 6, 4), m(0.42, 0.08, 0.55)],
        [new THREE.SphereGeometry(0.09, 6, 4), m(0.58, 0.08, 0.45)],
      ),
      stoff: STOFF.sack,
      lage: m(0, 0, 0),
    },
  ];
}

function kontor(): Teil[] {
  const kisten: [THREE.BufferGeometry, THREE.Matrix4][] = [];
  for (const [x, z, s] of [
    [1.05, 1.0, 0.24],
    [1.25, 1.05, 0.2],
    [1.12, 1.22, 0.18],
    [-1.15, 1.1, 0.22],
  ] as const) {
    kisten.push([kiste(s, s, s), m(x, s / 2, z)]);
  }
  return [
    { form: kiste(2.3, 0.5, 1.8), stoff: STOFF.stein, lage: m(0, 0.25, -0.2) },
    { form: kiste(2.1, 0.55, 1.6), stoff: STOFF.wand, lage: m(0, 0.775, -0.2) },
    { form: satteldach(2.4, 0.75, 1.9), stoff: STOFF.ziegel, lage: m(0, 1.05, -0.2) },
    { form: kiste(0.6, 0.62, 0.04), stoff: STOFF.holzDunkel, lage: m(0, 0.31, 0.71) },
    { form: zusammen(...kisten), stoff: STOFF.holz, lage: m(0, 0, 0) },
    {
      form: zusammen(
        [walze(0.05, 1.5), m(-1.3, 0.75, 0.9)],
        [kiste(0.05, 0.05, 0.7), m(-1.3, 1.45, 0.6)],
      ),
      stoff: STOFF.balken,
      lage: m(0, 0, 0),
    },
  ];
}

let lager: Record<GebaeudeArt, Teil[]> | null = null;

/** Die Teile je Typ — einmal gebaut und von allen Bühnen geteilt, nie je Gebäude neu. */
export function teileVon(art: GebaeudeArt): Teil[] {
  lager ??= { huette: huette(), buergerhaus: buergerhaus(), holzfaeller: holzfaeller(), fischer: fischer(), muehle: muehle(), kontor: kontor() };
  return lager[art];
}
