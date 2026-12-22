// Dinge, die Menschen zurückgelassen haben: Baken mit Flatterband, Leitkegel, vernagelte Fenster, Planen, Koffer, Einkaufswagen,
// hochgedrückte Platten, Schutt, Müllsäcke, Grablichter, Pilze. Alles in einem Aufruf (BatchedMesh), Farbe an den Ecken.
// Nichts davon hat Kollision: es bleibt niedrig, weich oder liegt an der Wand.
import * as THREE from 'three';
import { LICHT } from './stapel.ts';

type F = [number, number, number];
const rgb = (h: number): F => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const FARBE = { rot: rgb(0xa32a22), weiss: rgb(0xd9d5ca), gummi: rgb(0x1b1b1c), holz: rgb(0x7f6a50), holz2: rgb(0x6f5438), grau: rgb(0x8f8c86), ziegel: rgb(0x7d5243), beton: rgb(0x9b978d), erde: rgb(0x4a3d2e), blau: rgb(0x3d5f80), gruen: rgb(0x4a6a4d), draht: rgb(0x9ea3a6), nagel: rgb(0x5b5147), sack: rgb(0x1f2226), sack2: rgb(0x2c3f5a), hut: rgb(0xa08458), stiel: rgb(0xcfc3a4), gift: rgb(0x8f9c5a), leder: rgb(0x5a3a26), futter: rgb(0xb9a98c), kerze: rgb(0x8a2a24), gold: rgb(0xa8893f), dose: rgb(0xa9adb0), orange: rgb(0xc65a1e) };
const zuf = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

/** sammelt Dreiecke; Wind 0…1 je Ecke (nur Band und Plane bewegen sich) */
class Bau {
  p: number[] = []; c: number[] = []; w: number[] = []; /** Glättung je Ecke: 0 kantig … 1 rund */ g: number[] = []; rund = 0; private m = new THREE.Matrix4(); private v = new THREE.Vector3();
  lage(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { this.m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s)); return this; }
  drei(a: F, b: F, c: F, f: F, wa = 0, wb = 0, wc = 0) { for (const [q, w] of [[a, wa], [b, wb], [c, wc]] as [F, number][]) { this.v.set(...q).applyMatrix4(this.m); this.p.push(this.v.x, this.v.y, this.v.z); this.c.push(...f); this.w.push(w); this.g.push(this.rund); } return this; }
  vier(a: F, b: F, c: F, d: F, f: F, w: [number, number, number, number] = [0, 0, 0, 0]) { this.drei(a, b, c, f, w[0], w[1], w[2]); return this.drei(a, c, d, f, w[0], w[2], w[3]); }
  /** Quader um den Mittelpunkt; wackel verschiebt die Ecken (Bruchsteine) */
  kiste(b: number, h: number, t: number, f: F, wackel = 0, z?: () => number) {
    const e: F[] = []; for (const y of [-1, 1]) for (const [x, zz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) e.push([x * b / 2 + (z ? (z() - 0.5) * wackel : 0), y * h / 2 + (z ? (z() - 0.5) * wackel : 0), zz * t / 2 + (z ? (z() - 0.5) * wackel : 0)]);
    this.vier(e[0], e[1], e[5], e[4], f).vier(e[1], e[2], e[6], e[5], f).vier(e[2], e[3], e[7], e[6], f).vier(e[3], e[0], e[4], e[7], f).vier(e[4], e[5], e[6], e[7], f); return this.vier(e[3], e[2], e[1], e[0], f);
  }
  /** Drehkörper aus [Halbmesser, Höhe]-Paaren */
  dreh(l: [number, number][], n: number, f: F | ((i: number) => F), knitter = 0, z?: () => number, rund = 0.9) {
    const r = l.map(([q, y]) => Array.from({ length: n }, (_, i): F => { const w = (i / n) * Math.PI * 2, k = q * (1 + (z ? (z() - 0.5) * knitter : 0)); return [Math.cos(w) * k, y + (z ? (z() - 0.5) * knitter * 0.12 : 0), Math.sin(w) * k]; }));
    this.rund = rund; for (let j = 0; j < l.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, c = typeof f === 'function' ? f(j) : f; if (l[j + 1][0] < 1e-4) this.drei(r[j][k], r[j][i], r[j + 1][0], c); else if (l[j][0] < 1e-4) this.drei(r[j][0], r[j + 1][i], r[j + 1][k], c); else this.vier(r[j][k], r[j][i], r[j + 1][i], r[j + 1][k], c); }
    this.rund = 0; return this;
  }
  stab(a: F, b: F, r: number, f: F) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), q = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), s = new THREE.Vector3().crossVectors(d, q), e = [0, 1, 2].map((i) => { const w = (i / 3) * Math.PI * 2; return new THREE.Vector3().addScaledVector(q, Math.cos(w) * r).addScaledVector(s, Math.sin(w) * r); });
    for (let i = 0; i < 3; i++) { const u = e[i], v = e[(i + 1) % 3]; this.vier([a[0] + u.x, a[1] + u.y, a[2] + u.z], [a[0] + v.x, a[1] + v.y, a[2] + v.z], [b[0] + v.x, b[1] + v.y, b[2] + v.z], [b[0] + u.x, b[1] + u.y, b[2] + u.z], f); }
    return this;
  }
  fertig() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('wind', new THREE.Float32BufferAttribute(this.w, 1)); g.computeVertexNormals();
    // Rundes glätten: Normalen aller Dreiecke, die sich eine Ecke teilen, mitteln
    const n = g.attributes.normal, m = new Map<string, number[]>(), k = (i: number) => `${Math.round(this.p[i * 3] * 2000)},${Math.round(this.p[i * 3 + 1] * 2000)},${Math.round(this.p[i * 3 + 2] * 2000)}`;
    this.g.forEach((r, i) => { if (!r) return; const s = m.get(k(i)) ?? [0, 0, 0]; s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); m.set(k(i), s); });
    this.g.forEach((r, i) => { if (!r) return; const s = m.get(k(i))!, l = Math.hypot(s[0], s[1], s[2]) || 1, v = new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)).multiplyScalar(1 - r).add(new THREE.Vector3(s[0] / l, s[1] / l, s[2] / l).multiplyScalar(r)).normalize(); n.setXYZ(i, v.x, v.y, v.z); });
    return g; }
}

/** Vieleck an der Geraden n·p = d abschneiden (für die schrägen Streifen der Baken) */
const schneiden = (v: [number, number][], nx: number, ny: number, d: number) => { const aus: [number, number][] = []; v.forEach((a, i) => { const b = v[(i + 1) % v.length], da = nx * a[0] + ny * a[1] - d, db = nx * b[0] + ny * b[1] - d; if (da >= 0) aus.push(a); if (da * db < 0) { const t = da / (da - db); aus.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); return aus; };
function bake(b: Bau) {
  b.kiste(0.78, 0.09, 0.36, FARBE.gummi);
  const B = 0.125, U = 0.12, O = 1.1; for (const s of [1, -1]) for (let i = -2; i < 9; i++) { const d = i * 0.14, k = Math.SQRT1_2; const v = schneiden(schneiden([[-B, U], [B, U], [B, O], [-B, O]], k * s, k, d), -k * s, -k, -d - 0.14); for (let j = 1; j < v.length - 1; j++) { const q = [v[0], v[j], v[j + 1]].map(([x, y]): F => [x, y, 0.022 * s]); if (s > 0) b.drei(q[0], q[1], q[2], i % 2 ? FARBE.rot : FARBE.weiss); else b.drei(q[2], q[1], q[0], i % 2 ? FARBE.rot : FARBE.weiss); } }
  b.kiste(0.05, 0.1, 0.05, FARBE.gummi); const r: F[][] = [-1, 1].map((x) => [[x * B, U, 0.022], [x * B, U, -0.022], [x * B, O, -0.022], [x * B, O, 0.022]]); b.vier(r[0][3], r[0][2], r[0][1], r[0][0], FARBE.weiss).vier(r[1][0], r[1][1], r[1][2], r[1][3], FARBE.weiss).vier([-B, O, 0.022], [B, O, 0.022], [B, O, -0.022], [-B, O, -0.022], FARBE.weiss);
}
/** Flatterband von a nach e mit Durchhang; frei = loses Ende, weht am Schluss am stärksten */
function band(b: Bau, a: F, e: F, hang: number, frei: boolean, saat: number) {
  const n = 14, z = zuf(saat); let vor: [F, F, number] | null = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n, dreh = Math.sin(t * 5 + saat) * 0.9 + (frei ? t * 4 : 0), y = a[1] + (e[1] - a[1]) * t - Math.sin(t * Math.PI) * hang * (frei ? 0 : 1), m: F = [a[0] + (e[0] - a[0]) * t, y + (z() - 0.5) * 0.03, a[2] + (e[2] - a[2]) * t + Math.sin(t * 9) * 0.04], q: [F, F, number] = [[m[0], m[1] + Math.cos(dreh) * 0.037, m[2] + Math.sin(dreh) * 0.037], [m[0], m[1] - Math.cos(dreh) * 0.037, m[2] - Math.sin(dreh) * 0.037], frei ? t : Math.sin(t * Math.PI) * 0.7];
    if (vor) { const f = i % 2 ? FARBE.rot : FARBE.weiss; b.vier(vor[1], q[1], q[0], vor[0], f, [vor[2], q[2], q[2], vor[2]]); } vor = q;
  }
}

export const DING = { bake: 0, bakeUm: 1, sperre: 2, kegel: 3, kegelUm: 4, bretter: 5, bretter2: 6, plane: 7, koffer: 8, wagen: 9, platten: 10, schutt: 11, saecke: 12, lichter: 13, pilze: 14, dosen: 15, planeBlau: 16 } as const;
function formen(): THREE.BufferGeometry[] {
  const aus: THREE.BufferGeometry[] = [], neu = (f: (b: Bau, z: () => number) => void) => { const b = new Bau(); f(b, zuf(aus.length * 977 + 31)); aus.push(b.fertig()); };
  neu((b) => { b.lage(0, 0.045, 0); bake(b); });
  neu((b) => { b.lage(0, 0.16, 0, -Math.PI / 2 + 0.06, 0.3, 0); bake(b); b.lage(0, 0, 0); band(b, [0.1, 0.13, -0.8], [1.5, 0.03, -0.2], 0, true, 3); });
  neu((b) => { for (const [x, zz, r, k] of [[-1.5, 0, 0.2, 0], [1.4, 0.25, -0.35, 0.14]] as const) { b.lage(x, 0.045, zz, k, r, 0); bake(b); } b.lage(); band(b, [-1.5, 0.98, 0.03], [1.4, 0.9, 0.42], 0.22, false, 5); band(b, [1.42, 0.93, 0.4], [2.7, 0.35, 0.75], 0, true, 8); band(b, [-1.52, 0.95, 0.03], [-2.4, 0.25, 0.3], 0, true, 11); });
  const kegel = (b: Bau) => { b.kiste(0.3, 0.03, 0.3, FARBE.gummi); b.dreh([[0.115, 0.015], [0.092, 0.13], [0.07, 0.24], [0.05, 0.34], [0.028, 0.46], [0, 0.47]], 9, (i) => (i % 2 ? FARBE.weiss : FARBE.orange)); };
  neu((b) => { b.lage(0, 0.015, 0); kegel(b); });
  neu((b) => { b.lage(0, 0.13, 0, 0, 0.5, -1.33); kegel(b); });
  // vernagelte Fenster: füllen 1 × 1 m um den Ursprung, je Fenster gestreckt
  const brett = (b: Bau, y: number, w: number, l: number, h: number, x: number, z: () => number) => { b.lage(x, y, 0.03 + z() * 0.025, 0, 0, w); const f = FARBE.holz.map(((k) => (v: number) => v * k)((0.72 + z() * 0.5))) as F; b.kiste(l, h, 0.022, f, 0.012, z); for (const s of [-1, 1]) for (const k of [-0.25, 0.25]) { b.lage(x + Math.cos(w) * s * l * 0.44, y + Math.sin(w) * s * l * 0.44 + k * h, 0.05); b.kiste(0.014, 0.014, 0.03, FARBE.nagel); } };
  neu((b, z) => { brett(b, 0.36, 0.05, 1.12, 0.15, 0.02, z); brett(b, 0.13, -0.07, 1.16, 0.17, -0.02, z); brett(b, -0.11, 0.03, 1.1, 0.14, 0.03, z); brett(b, -0.33, -0.12, 1.14, 0.16, 0, z); });
  neu((b, z) => { b.lage(0, 0, 0.012); const f = FARBE.futter.map((v) => v * 0.8) as F; b.kiste(0.56, 1.06, 0.016, f, 0.01, z); b.lage(0.35, -0.12, 0.012, 0, 0, 0.02); b.kiste(0.4, 0.78, 0.016, f.map((v) => v * 0.86) as F, 0.01, z); brett(b, 0.05, 0.62, 1.2, 0.13, 0, z); brett(b, 0.42, -0.04, 1.14, 0.12, 0, z); });
  const plane = (f0: F) => (b: Bau, z: () => number) => {
    b.lage(); const nx = 9, ny = 8, P: [F, number][][] = []; for (let j = 0; j <= ny; j++) { const v = j / ny; P.push(Array.from({ length: nx + 1 }, (_, i): [F, number] => { const u = i / nx, zug = Math.abs(Math.sin(u * Math.PI * 3)), riss = j === ny ? z() * 0.16 : 0; return [[(u - 0.5) * (1 - v * 0.08) + Math.sin(v * 3) * 0.03, 0.5 - v + riss - (1 - zug) * 0.05 * (1 - v), 0.03 + 0.05 * v + 0.045 * Math.sin(u * 17 + v * 2.5) * (0.3 + v)], v * v * 0.9]; })); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = P[j + 1][i], c = P[j + 1][i + 1], d = P[j][i + 1], e = P[j][i], f = f0.map(((k) => (q: number) => q * k)((0.86 + z() * 0.18))) as F; b.vier(a[0], c[0], d[0], e[0], f, [a[1], c[1], d[1], e[1]]); }
    b.lage(0, 0.49, 0.04); b.kiste(1.04, 0.035, 0.03, FARBE.holz2);
  };
  neu(plane(FARBE.gruen));
  neu((b, z) => { // aufgerissener Koffer, Kleider quellen heraus
    b.lage(0, 0.09, 0); b.kiste(0.68, 0.17, 0.46, FARBE.leder); b.lage(0, 0.178, 0); b.kiste(0.62, 0.012, 0.4, FARBE.futter); b.lage(0, 0.3, -0.33, -1.95); b.kiste(0.68, 0.44, 0.07, FARBE.leder); b.lage(0, 0.31, -0.29, -1.95); b.kiste(0.6, 0.37, 0.012, FARBE.futter);
    const k = [FARBE.blau, FARBE.weiss, FARBE.kerze, FARBE.grau, FARBE.gruen]; for (let i = 0; i < 8; i++) { const aussen = i > 4; b.lage(aussen ? (z() - 0.3) * 1.5 : (z() - 0.5) * 0.4, aussen ? 0.015 : 0.2, aussen ? 0.35 + z() * 0.45 : (z() - 0.5) * 0.24, 0, z() * 6); b.dreh([[0.18, 0], [0.17, 0.025], [0.12, 0.05], [0.05, 0.062], [0, 0.055]], 11, k[i % 5].map((v) => v * 0.72) as F, 0.55, z, 0.7); }
  });
  neu((b) => { // Einkaufswagen, umgekippt auf der Seite
    b.lage(0, 0.3, 0, 0.05, 0.4, Math.PI / 2 - 0.05); const u = (x: number, y: number, z: number): F => { const k = 0.82 + 0.18 * ((y + 0.05) / 0.45); return [x * k, y, z * k]; }, L = 0.42, W = 0.27;
    for (let i = 0; i <= 7; i++) { const x = -L + (2 * L * i) / 7; for (const s of [-1, 1]) b.stab(u(x, 0, s * W), u(x, 0.42, s * W), 0.0035, FARBE.draht); b.stab(u(x, 0, -W), u(x, 0, W), 0.0035, FARBE.draht); }
    for (let j = 0; j <= 5; j++) { const y = j * 0.084, r = j === 5 ? 0.009 : 0.0035; for (const s of [-1, 1]) { b.stab(u(-L, y, s * W), u(L, y, s * W), r, FARBE.draht); b.stab(u(s * L, y, -W), u(s * L, y, W), r, FARBE.draht); } }
    for (let i = 1; i < 6; i++) { const zz = -W + (2 * W * i) / 6; for (const s of [-1, 1]) b.stab(u(s * L, 0, zz), u(s * L, 0.42, zz), 0.0035, FARBE.draht); b.stab(u(-L, 0, zz), u(L, 0, zz), 0.0035, FARBE.draht); }
    for (const s of [-1, 1]) { b.stab([-0.4, -0.38, s * 0.24], [0.42, -0.34, s * 0.2], 0.012, FARBE.draht); b.stab([-0.4, -0.38, s * 0.24], [-0.36, 0, s * 0.22], 0.012, FARBE.draht); b.stab([-0.42, 0.42, s * 0.26], [-0.56, 0.55, s * 0.26], 0.01, FARBE.draht); for (const x of [-0.38, 0.4]) b.stab([x, -0.44, s * 0.22 - 0.015], [x, -0.44, s * 0.22 + 0.015], 0.055, FARBE.gummi); }
    b.stab([-0.56, 0.55, -0.27], [-0.56, 0.55, 0.27], 0.017, FARBE.kerze);
  });
  neu((b, z) => { // Gehwegplatten, von Wurzeln hochgedrückt (0,4-m-Raster wie der Gehweg)
    b.lage(0, 0, 0); b.dreh([[0.72, -0.02], [0.5, 0.045], [0.22, 0.075], [0, 0.08]], 11, FARBE.erde, 0.5, z);
    for (const [x, zz] of [[-0.4, -0.2], [0, -0.2], [0.4, -0.2], [-0.4, 0.2], [0, 0.2], [0.4, 0.2]]) { const h = z(); b.lage(x * 1.04, 0.045 + h * 0.055, zz * 1.05, (zz > 0 ? 1 : -1) * (0.1 + h * 0.24), (z() - 0.5) * 0.16, -x * 0.55 + (z() - 0.5) * 0.16); b.kiste(0.385, 0.06, 0.385, FARBE.beton.map(((k) => (v: number) => v * k)((0.8 + z() * 0.2))) as F, 0.018, z); }
  });
  neu((b, z) => { // Schutthaufen: Ziegel, Putz, Betonbrocken
    b.lage(0, 0, 0); b.dreh([[0.75, -0.02], [0.45, 0.07], [0, 0.12]], 10, FARBE.beton.map((v) => v * 0.7) as F, 0.4, z);
    for (let i = 0; i < 70; i++) { const r = z() ** 0.6 * 1.1, w = z() * 6.28, k = i > 44 ? 0.45 : 1, h = Math.max(0, 0.15 * (1 - r / 0.75)); b.lage(Math.cos(w) * r, h + 0.03 * k, Math.sin(w) * r, z() * 3, z() * 6, z() * 3, k); if (z() < 0.5) b.kiste(z() < 0.5 ? 0.2 : 0.11, 0.065, 0.1, (z() < 0.25 ? FARBE.beton : FARBE.ziegel).map(((k) => (v: number) => v * k)((0.7 + z() * 0.45))) as F, 0.014, z); else b.kiste(0.08 + z() * 0.16, 0.05 + z() * 0.08, 0.07 + z() * 0.12, FARBE.beton.map(((k) => (v: number) => v * k)((0.6 + z() * 0.4))) as F, 0.035, z); }
  });
  neu((b, z) => { for (const [x, zz, s, f] of [[0, 0, 1, 0], [0.5, 0.12, 0.85, 1], [0.2, 0.45, 0.75, 0]] as const) { b.lage(x, 0, zz, 0, z() * 6, (z() - 0.5) * 0.24, s); b.dreh([[0.2, 0], [0.29, 0.1], [0.27, 0.24], [0.16, 0.36], [0.045, 0.43], [0.07, 0.5], [0, 0.49]], 13, f ? FARBE.sack2 : FARBE.sack, 0.28, z, 0.55); } });
  neu((b, z) => { // Gedenkstelle: Grablichter und welke Blumen
    for (let i = 0; i < 9; i++) { const h = 0.1 + z() * 0.09; b.lage((z() - 0.5) * 0.9, 0, (z() - 0.5) * 0.36); b.dreh([[0.032, 0], [0.034, h * 0.8], [0.03, h * 0.82], [0.031, h], [0, h + 0.008]], 7, (j) => (j < 1 ? (i % 3 ? FARBE.kerze : FARBE.weiss) : FARBE.gold)); }
    for (let i = 0; i < 16; i++) { const x = 0.1 + (z() - 0.5) * 0.3, y0: F = [x - 0.2, 0.02, 0.25], e: F = [x + 0.16 + z() * 0.1, 0.05 + z() * 0.05, 0.1 + z() * 0.24]; b.lage(); b.stab(y0, e, 0.004, FARBE.gruen); b.lage(e[0], e[1], e[2], z() * 3, z() * 3); b.dreh([[0, -0.012], [0.028, 0], [0, 0.016]], 5, [FARBE.kerze, FARBE.weiss, FARBE.gold][i % 3]); }
  });
  neu((b, z) => { for (let i = 0; i < 13; i++) { const h = 0.05 + z() * 0.1, r = h * (0.4 + z() * 0.25), w = z() * 6.28, q = Math.sqrt(z()) * 0.24; b.lage(Math.cos(w) * q, 0, Math.sin(w) * q, (z() - 0.5) * 0.4, z() * 6, (z() - 0.5) * 0.4); b.dreh([[h * 0.12, 0], [h * 0.09, h * 0.75]], 6, FARBE.stiel); const f = (z() < 0.3 ? FARBE.gift : FARBE.hut).map(((k) => (v: number) => v * k)((0.75 + z() * 0.4))) as F; b.dreh([[h * 0.09, h * 0.72], [r, h * 0.74], [r * 0.92, h * 0.88], [r * 0.55, h * 1.02], [0, h * 1.07]], 9, (j) => (j ? f : FARBE.stiel)); } });
  neu((b, z) => { for (let i = 0; i < 6; i++) { const f = [FARBE.dose, FARBE.kerze, FARBE.gruen, FARBE.gold][i % 4]; b.lage((z() - 0.5) * 0.9, 0.034, (z() - 0.5) * 0.9, Math.PI / 2, z() * 6, 0); if (i === 3) b.dreh([[0, 0], [0.036, 0], [0.036, 0.16], [0.013, 0.21], [0.013, 0.27], [0, 0.27]], 8, FARBE.gruen); else b.dreh([[0, 0], [0.034, 0.004], [0.033, 0.115], [0, 0.119]], 8, (j) => (j === 1 ? f : FARBE.dose), 0.12, z); } });
  neu(plane(FARBE.blau));
  return aus;
}

export interface Ding { art: number; m: THREE.Matrix4; x: number; y: number; z: number; weit: number }
const WEITE = [70, 60, 85, 45, 40, 80, 80, 95, 45, 60, 45, 55, 60, 35, 18, 18, 95];
/** Lage aus Fußpunkt (three), Drehung um die Hochachse, Bodennormale und Streckung */
export function ding(art: number, x: number, y: number, z: number, dreh: number, normal?: THREE.Vector3, sx = 1, sy = 1, sz = 1): Ding {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dreh); if (normal) q.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal));
  return { art, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz)), x, y, z, weit: WEITE[art] };
}

export class Dingstapel {
  readonly netz: THREE.BatchedMesh; private ids: number[] = []; private form: number[] = [];
  constructor(readonly max: number, schatten: boolean) {
    const f = formen(), n = f.reduce((s, g) => s + g.attributes.position.count, 0), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uZeit: LICHT.zeit, uHell: LICHT.hell });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float wind; uniform float uZeit; varying vec3 vOrt;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec3 o = batchingMatrix[3].xyz; float ph = o.x * 1.3 + o.z * 0.7, b = 0.6 + 0.4 * sin(uZeit * 0.41 + ph);
  transformed += wind * b * vec3(0.05 * sin(uZeit * 5.1 + position.y * 6.0 + ph), 0.07 * sin(uZeit * 6.7 + position.x * 5.0 + ph), 0.12 * sin(uZeit * 4.3 + position.x * 4.0 + position.y * 3.0 + ph) + 0.05); vOrt = position + o; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHell; varying vec3 vOrt;')
        .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 q = vOrt * 5.0; float s = sin(q.x * 1.7 + sin(q.y * 2.3)) * sin(q.y * 1.9 + sin(q.z * 1.6)) * sin(q.z * 2.1 + sin(q.x * 1.3)), k = sin(q.x * 6.1 + 2.0 * sin(q.y * 1.7) + q.z * 3.3) * sin(q.y * 7.3 + 2.0 * sin(q.x * 1.1 + q.z));
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.86 + 0.08 * k), vec3(0.2, 0.17, 0.12), smoothstep(0.1, 0.8, s) * 0.45); } // Dreck, sonst sehen sie neu aus`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uHell;');
    };
    m.customProgramCacheKey = () => 'apo-ding2';
    this.netz = new THREE.BatchedMesh(max, n, 0, m); this.netz.castShadow = schatten; this.netz.receiveShadow = true; this.netz.frustumCulled = false; this.netz.sortObjects = false;
    this.form = f.map((g) => this.netz.addGeometry(g)); const weg = new THREE.Matrix4().makeTranslation(0, -500, 0);
    for (let i = 0; i < max; i++) { const id = this.netz.addInstance(this.form[i % f.length]); this.netz.setMatrixAt(id, weg); this.netz.setVisibleAt(id, i === 0); this.ids.push(id); }
  }
  /** l nach Entfernung sortiert */
  setzen(l: Ding[]) {
    const n = Math.min(l.length, this.max);
    for (let i = 0; i < this.max; i++) { const id = this.ids[i]; if (i >= n) { this.netz.setVisibleAt(id, false); continue; } this.netz.setGeometryIdAt(id, this.form[l[i].art]); this.netz.setMatrixAt(id, l[i].m); this.netz.setVisibleAt(id, true); }
    this.netz.visible = n > 0;
  }
}
