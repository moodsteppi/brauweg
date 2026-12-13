// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/treppen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Treppen am Stadtwall (OSM highway=steps, gebacken in gelaende.json): Sandsteinstufen auf der Böschung, je ~16 cm Steigung.
// Nur Bild – begehbar ist die Böschung darunter (Stufenoberkante liegt höchstens eine Steigung über dem Boden).
import * as THREE from 'three';
import type { Gelaende } from '../../../raid-kern/src/welt.ts';

/** Wangenbreite und wie weit sie über die Stufe ragt; Handlaufhöhe über der Wange */
const WANGE = 0.22, WANGE_UEBER = 0.14, HANDLAUF = 0.9;

export function treppenBauen(szene: THREE.Scene, gel: Gelaende, hoehe: (x: number, y: number) => number) {
  const stufen: { x: number; y: number; dx: number; dy: number; lauf: number; oben: number; unten: number; b: number }[] = [];
  /** Geländerpfosten (Datenlage + Fuß-Höhe) je Treppe und Seite, der Reihe nach – Handlauf verbindet benachbarte (13.12.) */
  const pfostenReihen: { x: number; y: number; h: number }[][] = [];
  for (const t of gel.treppen ?? []) {
    // Linienzug in gleich lange Stücke; Stufenzahl nach dem Höhenunterschied
    const p = t.p; let L = 0; const seg: number[] = [];
    for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); seg.push(l); L += l; }
    if (L < 1) continue;
    const bei = (s: number) => { for (let i = 0; i < seg.length; i++) { if (s <= seg[i] || i === seg.length - 1) { const f = Math.min(1, s / (seg[i] || 1)); return { x: p[i][0] + (p[i + 1][0] - p[i][0]) * f, y: p[i][1] + (p[i + 1][1] - p[i][1]) * f, dx: (p[i + 1][0] - p[i][0]) / (seg[i] || 1), dy: (p[i + 1][1] - p[i][1]) / (seg[i] || 1) }; } s -= seg[i]; } return { x: p[0][0], y: p[0][1], dx: 1, dy: 0 }; };
    const dh = Math.abs(hoehe(p[p.length - 1][0], p[p.length - 1][1]) - hoehe(p[0][0], p[0][1]));
    if (dh < 1) continue; // Treppen, die nicht über unsere Böschung führen (Wall dort flach gebacken), weglassen
    // fein genug, dass jede Stufe dem Hangprofil folgt (Böschung ist nicht linear): ≤ 16 cm Steigung UND ≤ 40 cm Auftritt
    const n = Math.max(3, Math.min(120, Math.round(Math.max(dh / 0.16, L / 0.4))));
    const lauf = L / n;
    const links: { x: number; y: number; h: number }[] = [], rechts: { x: number; y: number; h: number }[] = [];
    for (let k = 0; k < n; k++) {
      const a = bei(k * lauf), m = bei((k + 0.5) * lauf), e = bei((k + 1) * lauf);
      const ha = hoehe(a.x, a.y), he = hoehe(e.x, e.y);
      const s = { x: m.x, y: m.y, dx: m.dx, dy: m.dy, lauf, oben: Math.max(ha, he) + 0.03, unten: Math.min(ha, he) - 0.12, b: t.b };
      stufen.push(s);
      // Pfosten auf den Wangen: am Anfang, alle 4 Stufen und an der letzten
      if (k % 4 === 0 || k === n - 1) for (const [seite, reihe] of [[1, links], [-1, rechts]] as const) {
        const o = (t.b / 2 + WANGE / 2) * seite;
        reihe.push({ x: m.x - m.dy * o, y: m.y + m.dx * o, h: s.oben + WANGE_UEBER });
      }
    }
    pfostenReihen.push(links, rechts);
  }
  if (!stufen.length) return 0;
  const form = new THREE.BoxGeometry(1, 1, 1); form.translate(0, -0.5, 0);
  const stein = new THREE.MeshStandardMaterial({ color: 0x9a9184, roughness: 0.9 });
  const netz = new THREE.InstancedMesh(form, stein, stufen.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), farbe = new THREE.Color();
  // Drehung: lokal +z soll längs (dx, dy) laufen = Three (dx, 0, −dy) → Winkel atan2(dx, −dy) (13.12.: vorher atan2(dx, dy), schräge Treppen standen gespiegelt verdreht)
  stufen.forEach((s, i) => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(s.dx, -s.dy));
    m.compose(new THREE.Vector3(s.x, s.oben, -s.y), q, new THREE.Vector3(s.b, s.oben - s.unten, s.lauf + 0.02));
    netz.setMatrixAt(i, m);
    const t = 0.85 + ((i * 0.6180339) % 1) * 0.25; netz.setColorAt(i, farbe.setRGB(t, t * 0.97, t * 0.93));
  });
  netz.castShadow = true; netz.receiveShadow = true;
  szene.add(netz);

  // Wangen: Sandsteinbalken beidseits jeder Stufe, etwas über der Stufe, dunkler als die Stufen
  const wangen = new THREE.InstancedMesh(form, new THREE.MeshStandardMaterial({ color: 0x847a6c, roughness: 0.95 }), stufen.length * 2);
  let w = 0;
  for (const s of stufen) for (const seite of [1, -1]) {
    const o = (s.b / 2 + WANGE / 2) * seite;
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(s.dx, -s.dy));
    m.compose(new THREE.Vector3(s.x - s.dy * o, s.oben + WANGE_UEBER, -(s.y + s.dx * o)), q, new THREE.Vector3(WANGE, s.oben + WANGE_UEBER - s.unten, s.lauf + 0.02));
    wangen.setMatrixAt(w++, m);
  }
  wangen.castShadow = true; wangen.receiveShadow = true;
  szene.add(wangen);

  // Geländer: Pfosten (Rundstahl) und schräge Handläufe zwischen benachbarten Pfosten, dunkles Eisen
  const eisen = new THREE.MeshStandardMaterial({ color: 0x2c2e30, roughness: 0.55, metalness: 0.5 });
  const pfosten = pfostenReihen.flat();
  const stab = new THREE.CylinderGeometry(0.025, 0.025, 1, 6); stab.translate(0, 0.5, 0);
  const pf = new THREE.InstancedMesh(stab, eisen, pfosten.length);
  pfosten.forEach((p, i) => pf.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.h, -p.y), q.identity(), new THREE.Vector3(1, HANDLAUF, 1))));
  const laufZahl = pfostenReihen.reduce((s, r) => s + Math.max(0, r.length - 1), 0);
  const holm = new THREE.BoxGeometry(0.05, 0.05, 1);
  const hl = new THREE.InstancedMesh(holm, eisen, laufZahl * 2);
  let j = 0;
  const von = new THREE.Vector3(), bis = new THREE.Vector3(), mitte = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1), richtung = new THREE.Vector3();
  for (const r of pfostenReihen) for (let i = 1; i < r.length; i++) for (const hoch of [HANDLAUF, HANDLAUF * 0.5]) {
    von.set(r[i - 1].x, r[i - 1].h + hoch, -r[i - 1].y); bis.set(r[i].x, r[i].h + hoch, -r[i].y);
    richtung.subVectors(bis, von); const l = richtung.length(); if (l < 0.01) continue;
    q.setFromUnitVectors(z, richtung.normalize());
    hl.setMatrixAt(j++, m.compose(mitte.addVectors(von, bis).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, l + 0.05)));
  }
  hl.count = j;
  for (const g of [pf, hl]) { g.castShadow = true; szene.add(g); }
  return stufen.length;
}
