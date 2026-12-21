// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/treppen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Treppen am Stadtwall (OSM highway=steps, gebacken in gelaende.json): Sandsteinstufen auf der Böschung, je ~16 cm Steigung.
// Stufen aus gemeinsam/wallstufen.ts; seit 13.12. auch begehbar (weltLaden.ts) – hoehe hier ist die reine Geländehöhe.
import * as THREE from 'three';
import type { Gelaende } from '../../../raid-kern/src/welt.ts';
import { wallStufen, type WallStufe } from '../../../raid-kern/src/wallstufen.ts';

/** Liegt (x, y) auf einer Treppe oder bis `rand` m daneben? Für Sträucher/Büschel, die sonst die Stufen zuwachsen (13.12.) */
export function treppenNaehe(gel: Gelaende, rand: number): (x: number, y: number) => boolean {
  const Z = 8, raster = new Map<number, [number, number, number, number, number][]>();
  for (const t of gel.treppen ?? []) for (let i = 1; i < t.p.length; i++) {
    const [ax, ay] = t.p[i - 1], [bx, by] = t.p[i], r = t.b / 2 + rand;
    for (let gy = Math.floor((Math.min(ay, by) - r) / Z); gy <= Math.floor((Math.max(ay, by) + r) / Z); gy++)
      for (let gx = Math.floor((Math.min(ax, bx) - r) / Z); gx <= Math.floor((Math.max(ax, bx) + r) / Z); gx++) {
        const k = gx * 100003 + gy; (raster.get(k) ?? raster.set(k, []).get(k)!).push([ax, ay, bx, by, r]);
      }
  }
  return (x, y) => {
    for (const [ax, ay, bx, by, r] of raster.get(Math.floor(x / Z) * 100003 + Math.floor(y / Z)) ?? []) {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      if (Math.hypot(x - ax - dx * f, y - ay - dy * f) < r) return true;
    }
    return false;
  };
}

/** Wangenbreite und wie weit sie über die Stufe ragt; Handlaufhöhe über der Wange */
const WANGE = 0.22, WANGE_UEBER = 0.14, HANDLAUF = 0.9;

/** hoehe = reine Geländehöhe (weltAus().draussen ohne Stufen) */
export function treppenBauen(szene: THREE.Scene, gel: Gelaende, hoehe: (x: number, y: number) => number) {
  const stufen: WallStufe[] = [];
  /** Geländerpfosten (Datenlage + Fuß-Höhe) je Treppe und Seite, der Reihe nach – Handlauf verbindet benachbarte (13.12.) */
  const pfostenReihen: { x: number; y: number; h: number }[][] = [];
  for (const reihe of wallStufen(gel, hoehe)) {
    const links: { x: number; y: number; h: number }[] = [], rechts: { x: number; y: number; h: number }[] = [];
    for (const s of reihe) {
      stufen.push(s);
      // Pfosten auf den Wangen: am Anfang, alle 4 Stufen und an der letzten
      if (s.k % 4 === 0 || s.k === s.n - 1) for (const [seite, liste] of [[1, links], [-1, rechts]] as const) {
        const o = (s.b / 2 + WANGE / 2) * seite;
        liste.push({ x: s.x - s.dy * o, y: s.y + s.dx * o, h: s.oben + WANGE_UEBER });
      }
    }
    pfostenReihen.push(links, rechts);
  }
  if (!stufen.length) return 0;
  const form = new THREE.BoxGeometry(1, 1, 1); form.translate(0, -0.5, 0);
  // Stufen und Wangen in einem Netz (Wangen per Instanzfarbe dunkler), Pfosten und Holme in einem zweiten – 2 statt 4 Draw-Calls (13.12.)
  const stein = new THREE.MeshStandardMaterial({ color: 0x9a9184, roughness: 0.9 });
  const netz = new THREE.InstancedMesh(form, stein, stufen.length * 3);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), farbe = new THREE.Color();
  let k = 0;
  // Drehung: lokal +z soll längs (dx, dy) laufen = Three (dx, 0, −dy) → Winkel atan2(dx, −dy) (13.12.: vorher atan2(dx, dy), schräge Treppen standen gespiegelt verdreht)
  stufen.forEach((s, i) => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(s.dx, -s.dy));
    m.compose(new THREE.Vector3(s.x, s.oben, -s.y), q, new THREE.Vector3(s.b, s.oben - s.unten, s.lauf + 0.02));
    netz.setMatrixAt(k, m);
    const t = 0.85 + ((i * 0.6180339) % 1) * 0.25; netz.setColorAt(k++, farbe.setRGB(t, t * 0.97, t * 0.93));
    // Wangen: Sandsteinbalken beidseits, etwas über der Stufe, dunkler (0x847a6c statt 0x9a9184)
    for (const seite of [1, -1]) {
      const o = (s.b / 2 + WANGE / 2) * seite;
      m.compose(new THREE.Vector3(s.x - s.dy * o, s.oben + WANGE_UEBER, -(s.y + s.dx * o)), q, new THREE.Vector3(WANGE, s.oben + WANGE_UEBER - s.unten, s.lauf + 0.02));
      netz.setMatrixAt(k, m); netz.setColorAt(k++, farbe.setRGB(0.86, 0.84, 0.81));
    }
  });
  netz.castShadow = true; netz.receiveShadow = true;
  szene.add(netz);

  // Geländer: Pfosten und schräge Handläufe (Handlauf + Knieholm) zwischen benachbarten Pfosten, dunkles Eisen, ein Netz aus Quadern
  const eisen = new THREE.MeshStandardMaterial({ color: 0x2c2e30, roughness: 0.55, metalness: 0.5 });
  const pfosten = pfostenReihen.flat();
  const laufZahl = pfostenReihen.reduce((s, r) => s + Math.max(0, r.length - 1), 0);
  const gel_ = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), eisen, pfosten.length + laufZahl * 2);
  let j = 0;
  for (const p of pfosten) gel_.setMatrixAt(j++, m.compose(new THREE.Vector3(p.x, p.h + HANDLAUF / 2, -p.y), q.identity(), new THREE.Vector3(0.045, HANDLAUF, 0.045)));
  const von = new THREE.Vector3(), bis = new THREE.Vector3(), mitte = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1), richtung = new THREE.Vector3();
  for (const r of pfostenReihen) for (let i = 1; i < r.length; i++) for (const hoch of [HANDLAUF, HANDLAUF * 0.5]) {
    von.set(r[i - 1].x, r[i - 1].h + hoch, -r[i - 1].y); bis.set(r[i].x, r[i].h + hoch, -r[i].y);
    richtung.subVectors(bis, von); const l = richtung.length(); if (l < 0.01) continue;
    q.setFromUnitVectors(z, richtung.normalize());
    gel_.setMatrixAt(j++, m.compose(mitte.addVectors(von, bis).multiplyScalar(0.5), q, new THREE.Vector3(0.05, 0.05, l + 0.05)));
  }
  gel_.count = j; gel_.castShadow = true;
  szene.add(gel_);
  return stufen.length;
}
