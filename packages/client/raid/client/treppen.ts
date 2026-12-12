// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/treppen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Treppen am Stadtwall (OSM highway=steps, gebacken in gelaende.json): Sandsteinstufen auf der Böschung, je ~16 cm Steigung.
// Nur Bild – begehbar ist die Böschung darunter (Stufenoberkante liegt höchstens eine Steigung über dem Boden).
import * as THREE from 'three';
import type { Gelaende } from '../../../raid-kern/src/welt.ts';

export function treppenBauen(szene: THREE.Scene, gel: Gelaende, hoehe: (x: number, y: number) => number) {
  const stufen: { x: number; y: number; dx: number; dy: number; lauf: number; oben: number; unten: number; b: number }[] = [];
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
    for (let k = 0; k < n; k++) {
      const a = bei(k * lauf), m = bei((k + 0.5) * lauf), e = bei((k + 1) * lauf);
      const ha = hoehe(a.x, a.y), he = hoehe(e.x, e.y);
      stufen.push({ x: m.x, y: m.y, dx: m.dx, dy: m.dy, lauf, oben: Math.max(ha, he) + 0.03, unten: Math.min(ha, he) - 0.12, b: t.b });
    }
  }
  if (!stufen.length) return 0;
  const form = new THREE.BoxGeometry(1, 1, 1); form.translate(0, -0.5, 0);
  const stein = new THREE.MeshStandardMaterial({ color: 0x9a9184, roughness: 0.9 });
  const netz = new THREE.InstancedMesh(form, stein, stufen.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), farbe = new THREE.Color();
  stufen.forEach((s, i) => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(s.dx, s.dy));
    m.compose(new THREE.Vector3(s.x, s.oben, -s.y), q, new THREE.Vector3(s.b, s.oben - s.unten, s.lauf + 0.02));
    netz.setMatrixAt(i, m);
    const t = 0.85 + ((i * 0.6180339) % 1) * 0.25; netz.setColorAt(i, farbe.setRGB(t, t * 0.97, t * 0.93));
  });
  netz.castShadow = true; netz.receiveShadow = true;
  szene.add(netz);
  return stufen.length;
}
