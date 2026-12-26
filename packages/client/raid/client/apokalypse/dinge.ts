// Dinge, die Menschen zurückgelassen haben: Baken mit Flatterband, Leitkegel, vernagelte Fenster, Planen, Koffer, Einkaufswagen,
// hochgedrückte Platten, Schutt, Müllsäcke, Grablichter, Pilze – und seit dem 23.12. kleine Szenen (Kontrollstelle, Sammelstelle,
// geplünderter Laden, verlassener Hauseingang, Gedenkstelle) samt Aushängen. Alles in einem Aufruf (BatchedMesh), Farbe an den Ecken,
// Schrift aus einer im Code gemalten Leinwand (aushang.ts). Nichts davon hat Kollision: es bleibt niedrig, weich, liegt an der Wand
// oder steht so, dass man darunter durchgeht (Pavillon). Ab 29 stehen die Dinge der Fluchtspuren (fluchtspuren.ts, 25.12.).
import * as THREE from 'three';
import { LICHT } from './stapel.ts';
import { imLaternenlicht } from '../laternen.ts';
import { WEISS_UV, aushangBild, feldUv, type Feldname } from './aushang.ts';

type F = [number, number, number];
const rgb = (h: number): F => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const FARBE = { rot: rgb(0xa32a22), weiss: rgb(0xd9d5ca), gummi: rgb(0x1b1b1c), holz: rgb(0x7f6a50), holz2: rgb(0x6f5438), grau: rgb(0x8f8c86), ziegel: rgb(0x7d5243), beton: rgb(0x9b978d), erde: rgb(0x4a3d2e), blau: rgb(0x3d5f80), gruen: rgb(0x4a6a4d), draht: rgb(0x9ea3a6), nagel: rgb(0x5b5147), sack: rgb(0x1f2226), sack2: rgb(0x2c3f5a), hut: rgb(0xa08458), stiel: rgb(0xcfc3a4), gift: rgb(0x8f9c5a), leder: rgb(0x5a3a26), futter: rgb(0xb9a98c), kerze: rgb(0x8a2a24), gold: rgb(0xa8893f), dose: rgb(0xa9adb0), orange: rgb(0xc65a1e),
  sand: rgb(0x8a7a58), metall: rgb(0x6f7376), glas: rgb(0xe8d9a8), warn: rgb(0xe08a1a), gelb: rgb(0xc9a227), zelt: rgb(0xcfd2cc), oliv: rgb(0x5a5f44), kanister: rgb(0x3e6a8c), karton: rgb(0xa58658), scherbe: rgb(0xb8c8c8), plastik: rgb(0xd8d8d2), teddy: rgb(0x8a6440), flamme: rgb(0xffc06a), papier: rgb(0xe6e2d6),
  // Fluchtspuren: eigene Namen, wo es den Ton oben schon anders gibt
  lack: rgb(0x3a3f42), flecht: rgb(0x9a7c4e), porz: rgb(0xd2cdc0), tuch: rgb(0xb8a98a), pappe: rgb(0xa1814f), pappe2: rgb(0x86693e), wolle: rgb(0x77736a), wolle2: rgb(0x74403a), wolle3: rgb(0x4d5f6b), papierAlt: rgb(0xcfcabb), gelbAlt: rgb(0xc9b45a), rosa: rgb(0xb98a86), tinte: rgb(0x55524c), glasDunkel: rgb(0x15181b), pelz: rgb(0x8a6236), schild: rgb(0x2f7a4c) };
const zuf = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

/** sammelt Dreiecke; Wind 0…1 je Ecke (nur Band und Plane bewegen sich); glut: 0 nichts, 1 Laterne, 2 Kerze, 3 Warnleuchte */
class Bau {
  p: number[] = []; c: number[] = []; w: number[] = []; t: number[] = []; l: number[] = []; /** Glättung je Ecke: 0 kantig … 1 rund */ g: number[] = []; rund = 0; glut = 0; /** Lampen dieser Form: x, y, z (örtlich), Art wie glut */ lichter: number[][] = []; private m = new THREE.Matrix4(); private v = new THREE.Vector3();
  lage(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { this.m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s)); return this; }
  private ecke(q: F, f: F, w: number, uv: [number, number]) { this.v.set(...q).applyMatrix4(this.m); this.p.push(this.v.x, this.v.y, this.v.z); this.c.push(...f); this.w.push(w); this.g.push(this.rund); this.t.push(uv[0], uv[1]); this.l.push(this.glut); }
  drei(a: F, b: F, c: F, f: F, wa = 0, wb = 0, wc = 0) { this.ecke(a, f, wa, WEISS_UV); this.ecke(b, f, wb, WEISS_UV); this.ecke(c, f, wc, WEISS_UV); return this; }
  vier(a: F, b: F, c: F, d: F, f: F, w: [number, number, number, number] = [0, 0, 0, 0]) { this.drei(a, b, c, f, w[0], w[1], w[2]); return this.drei(a, c, d, f, w[0], w[2], w[3]); }
  /** Blatt mit Schrift in der xy-Ebene um den Ursprung, Vorderseite +z; rueck gibt freistehenden Schildern eine schlichte Rückseite */
  tafel(br: number, ho: number, feld: Feldname, hell = 0.93, rueck?: F) {
    const a: F = [-br / 2, -ho / 2, 0], b: F = [br / 2, -ho / 2, 0], c: F = [br / 2, ho / 2, 0], d: F = [-br / 2, ho / 2, 0], f: F = [hell, hell, hell], ua = feldUv(feld, 0, 0), ub = feldUv(feld, 1, 0), uc = feldUv(feld, 1, 1), ud = feldUv(feld, 0, 1);
    this.ecke(a, f, 0, ua); this.ecke(b, f, 0, ub); this.ecke(c, f, 0, uc); this.ecke(a, f, 0, ua); this.ecke(c, f, 0, uc); this.ecke(d, f, 0, ud);
    if (rueck) { const z = -0.004; this.drei([br / 2, -ho / 2, z], [-br / 2, -ho / 2, z], [-br / 2, ho / 2, z], rueck).drei([br / 2, -ho / 2, z], [-br / 2, ho / 2, z], [br / 2, ho / 2, z], rueck); }
    return this;
  }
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
  fertig() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('wind', new THREE.Float32BufferAttribute(this.w, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute('glut', new THREE.Float32BufferAttribute(this.l, 1)); g.computeVertexNormals();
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

export const DING = { bake: 0, bakeUm: 1, sperre: 2, kegel: 3, kegelUm: 4, bretter: 5, bretter2: 6, plane: 7, koffer: 8, wagen: 9, platten: 10, schutt: 11, saecke: 12, lichter: 13, pilze: 14, dosen: 15, planeBlau: 16,
  kontrolle: 17, pavillon: 18, ware: 19, ware2: 20, karton: 21, bandX: 22, gepaeck: 23, zettel: 24, gedenk: 25, aushangA: 26, aushangB: 27, aushangC: 28,
  // Fluchtspuren (25.12.). In der Werkstatt heißen 35 und 38 karton und zettel; die Namen sind hier vergeben
  stuhl: 29, tischUm: 30, geschirr: 31, schirm: 32, tasche: 33, verloren: 34, umzugskarton: 35, decke: 36, kanister: 37, zettelwand: 38, gitter: 39, gitterSteht: 40, rad: 41, kofferZu: 42, kofferSteht: 43, teddy: 44, fernseher: 45, tafel: 46, pappe: 47 } as const;
const ton = (f: F, k: number): F => [f[0] * k, f[1] * k, f[2] * k];
/** Reif in der xy-Ebene (Räder, Tischrand) */
const reif = (b: Bau, x: number, y: number, r: number, dick: number, n: number, f: F) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, c = ((i + 1) / n) * 6.2832; b.stab([x + Math.cos(a) * r, y + Math.sin(a) * r, 0], [x + Math.cos(c) * r, y + Math.sin(c) * r, 0], dick, f); } };
/** Absperrgitter in der xy-Ebene, 2,2 × 1,1 m; fuss = halbe Länge der Standbügel */
const gitter = (b: Bau, fuss: number) => {
  const X = 1.1, r = 0.019; b.stab([-X, 0.18, 0], [X, 0.18, 0], r, FARBE.draht).stab([-X, 1.1, 0], [X, 1.1, 0], r, FARBE.draht); for (const x of [-X, X]) b.stab([x, 0.03, 0], [x, 1.1, 0], r, FARBE.draht);
  for (let i = 1; i < 15; i++) b.stab([-X + (2 * X * i) / 15, 0.18, 0], [-X + (2 * X * i) / 15, 1.1, 0], 0.008, FARBE.draht); for (const x of [-0.8, 0.8]) b.stab([x, 0.02, -fuss], [x, 0.02, fuss], 0.017, FARBE.draht).stab([x, 0.02, 0], [x, 0.18, 0], 0.017, FARBE.draht);
};
const koffer = (b: Bau, f: F) => { b.kiste(0.44, 0.64, 0.24, f); for (const y of [-0.2, 0, 0.2]) for (const s of [-1, 1]) b.stab([-0.21, y, s * 0.122], [0.21, y, s * 0.122], 0.008, ton(f, 0.6)); };
/** Was die Fluchtspuren in der Innenstadt brauchen (fluchtspuren.ts). Alles klein, Marken und Namen stehen nirgends */
function fluchtFormen(neu: (f: (b: Bau, z: () => number) => void) => void) {
  neu((b) => { // Bistrostuhl, auf die Seite gefallen
    b.lage(0, 0.23, 0, 0.04, 0, Math.PI / 2); const S = 0.2; for (const x of [-S, S]) { b.stab([x, -0.43, S + 0.03], [x, 0, S], 0.012, FARBE.lack).stab([x, -0.43, -S - 0.05], [x, 0, -S], 0.012, FARBE.lack).stab([x, 0, -S], [x, 0.43, -S - 0.08], 0.012, FARBE.lack); }
    b.kiste(0.42, 0.025, 0.42, FARBE.flecht); for (const y of [0.16, 0.27, 0.38]) b.stab([-S, y, -S - y * 0.18], [S, y, -S - y * 0.18], 0.022, FARBE.flecht); b.stab([-S, -0.25, S], [S, -0.25, S], 0.009, FARBE.lack).stab([-S, -0.25, -S], [S, -0.25, -S], 0.009, FARBE.lack);
  });
  neu((b) => { // Bistrotisch, umgestoßen: steht auf der Kante der Platte
    b.lage(0, 0.32, 0, 0, 0, Math.PI / 2 - 0.12); b.dreh([[0, 0.3], [0.32, 0.3], [0.33, 0.315], [0.32, 0.33], [0, 0.33]], 16, FARBE.wolle, 0, undefined, 0.2); b.stab([0, 0.3, 0], [0, -0.36, 0], 0.03, FARBE.lack); b.dreh([[0.2, -0.38], [0.2, -0.36], [0.05, -0.34], [0, -0.34]], 10, FARBE.lack);
  });
  neu((b, z) => { // Geschirr: Tassen, Teller, Scherben
    for (let i = 0; i < 4; i++) { b.lage((z() - 0.5) * 1.1, 0.004, (z() - 0.5) * 1.1, i === 1 ? 0.12 : 0); b.dreh([[0.05, 0], [0.09, 0.012], [0.086, 0.015], [0, 0.007]], 12, FARBE.porz); }
    for (let i = 0; i < 4; i++) { b.lage((z() - 0.5) * 1.2, 0.036, (z() - 0.5) * 1.2, Math.PI / 2, z() * 6); b.dreh([[0, -0.035], [0.022, -0.035], [0.037, 0.035], [0.033, 0.035], [0.02, -0.025]], 9, FARBE.porz); }
    for (let i = 0; i < 16; i++) { const w = z() * 6.28, r = 0.03 + z() * 0.03; b.lage((z() - 0.5) * 1.3, 0.006 + z() * 0.008, (z() - 0.5) * 1.3, (z() - 0.5) * 0.4, w); b.drei([0, 0, r], [r, 0, -r * 0.6], [-r * 0.8, 0, -r], FARBE.porz); }
  });
  neu((b, z) => { b.lage(0, 0.11, 0, 0, 0, Math.PI / 2 - 0.02); b.stab([0, -1.2, 0], [0, 1.25, 0], 0.02, FARBE.holz2); b.dreh([[0.02, 1.15], [0.06, 0.9], [0.1, 0.4], [0.13, -0.15], [0.09, -0.45], [0.03, -0.42]], 11, (i) => ton(FARBE.tuch, i % 2 ? 0.92 : 1), 0.5, z, 0.4); }); // Sonnenschirm, zugeklappt, umgefallen
  neu((b, z) => { b.lage(0, 0.1, 0, 0.35, 0.3, 0.06); b.kiste(0.36, 0.2, 0.13, FARBE.leder, 0.035, z); b.lage(0, 0.125, 0.045, 0.3, 0.3, 0.06); b.kiste(0.345, 0.13, 0.09, ton(FARBE.leder, 0.75), 0.02, z); b.lage(0, 0.1, 0, 0.35, 0.3, 0.06); for (const [p, q] of [[[-0.15, 0.09, 0], [-0.1, 0.16, 0.1]], [[-0.1, 0.16, 0.1], [0.08, 0.13, 0.17]], [[0.08, 0.13, 0.17], [0.15, 0.09, 0]]] as [F, F][]) b.stab(p, q, 0.011, ton(FARBE.leder, 0.6)); b.lage(0.34, 0.012, 0.14, 0, 0.7); b.kiste(0.16, 0.02, 0.09, FARBE.wolle2); b.lage(0.42, 0.006, -0.08, 0, 0.2); b.kiste(0.075, 0.009, 0.15, FARBE.glasDunkel); }); // Handtasche, Geldbörse und Telefon herausgefallen
  neu((b, z) => { // beim Rennen verloren: Schuh, Schal, Zettel, Becher
    b.lage(0.1, 0.035, 0.05, 0, 0.8, 0.1); b.kiste(0.27, 0.05, 0.1, FARBE.lack, 0.02, z); b.lage(0.05, 0.075, 0.09, 0, 0.8); b.kiste(0.12, 0.07, 0.085, FARBE.lack, 0.02, z);
    b.lage(); let v: [F, F] | null = null; for (let i = 0; i <= 12; i++) { const t = i / 12, x = -0.55 + t * 0.95, y = 0.012 + (z() * 0.022), q = -0.28 + Math.sin(t * 7) * 0.1, k: [F, F] = [[x, y, q - 0.085], [x + 0.03, y * 0.7, q + 0.085]]; if (v) b.vier(v[1], k[1], k[0], v[0], i === 1 || i === 12 ? FARBE.wolle : FARBE.wolle3); v = k; }
    for (let i = 0; i < 5; i++) { b.lage((z() - 0.5) * 1.5, 0.008 + z() * 0.012, (z() - 0.5) * 1.5, (z() - 0.5) * 0.16, z() * 6); b.kiste(0.15, 0.002, 0.21, ton(FARBE.papierAlt, 0.8 + z() * 0.2)); } b.lage(-0.3, 0.035, 0.42, Math.PI / 2, 1.1); b.dreh([[0, -0.05], [0.027, -0.05], [0.038, 0.05], [0.03, 0.05]], 9, FARBE.papierAlt);
  });
  neu((b, z) => { // offener Umzugskarton
    const B = 0.25, T = 0.18, H = 0.28; b.lage(0, 0.01, 0); b.kiste(2 * B, 0.012, 2 * T, FARBE.pappe2); for (const s of [-1, 1]) { b.lage(0, H / 2, s * T); b.kiste(2 * B, H, 0.01, FARBE.pappe); b.lage(s * B, H / 2, 0); b.kiste(0.01, H, 2 * T, ton(FARBE.pappe, 0.9)); b.lage(0, H - 0.02 + z() * 0.03, s * (T + 0.075), s * (0.3 + z() * 0.5)); b.kiste(2 * B, 0.008, 0.16, FARBE.pappe); b.lage(s * (B + 0.075), H - 0.03, 0, 0, 0, -s * (0.3 + z() * 0.6)); b.kiste(0.16, 0.008, 2 * T, FARBE.pappe); }
    for (let i = 0; i < 5; i++) { b.lage((z() - 0.5) * 0.3, 0.15 + z() * 0.06, (z() - 0.5) * 0.2, z(), z() * 6, z()); b.kiste(0.13, 0.13, 0.1, [FARBE.wolle, FARBE.papierAlt, FARBE.blau][i % 3]); }
  });
  neu((b, z) => { // Schlafplatz: Decke, halb zurückgeschlagen, mit Kissen
    b.lage(0, 0.012, 0); b.kiste(1.92, 0.022, 0.74, FARBE.pappe2); b.lage(); const nx = 11, ny = 6, P = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i): F => { const rand = i === 0 || j === 0 || i === nx || j === ny; return [-0.55 + (i / nx) * 1.5 + (z() - 0.5) * 0.06, rand ? 0.012 : 0.045 + z() * 0.07, (j / ny - 0.5) * 0.98 + (z() - 0.5) * 0.08]; }));
    b.rund = 0.6; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) b.vier(P[j + 1][i], P[j + 1][i + 1], P[j][i + 1], P[j][i], ton(i === 2 || i === 9 ? FARBE.tuch : FARBE.wolle3, 0.85 + z() * 0.2)); b.rund = 0; b.lage(-0.76, 0.03, 0, 0, 0.15); b.dreh([[0.2, 0], [0.24, 0.035], [0.15, 0.08], [0, 0.085]], 8, FARBE.papierAlt, 0.15, z);
  });
  neu((b, z) => { for (const [x, zz, um] of [[-0.2, 0, 0], [0.08, 0.05, 0], [0.42, -0.1, 1]] as const) { if (um) b.lage(x, 0.11, zz, Math.PI / 2, 0.6 + z()); else b.lage(x, 0.15, zz, 0, z() * 0.5); b.kiste(0.24, 0.29, 0.2, ton(FARBE.blau, 0.95 + z() * 0.3), 0.02, z); b.dreh([[0.028, 0.14], [0.028, 0.185], [0, 0.185]], 7, FARBE.papierAlt); b.stab([-0.09, 0.15, -0.05], [-0.09, 0.2, 0.02], 0.012, FARBE.blau).stab([-0.09, 0.2, 0.02], [-0.09, 0.15, 0.09], 0.012, FARBE.blau); } }); // Wasserkanister
  neu((b, z) => { // Zettelwand, schräg angelehnt: oben das Zeichen für den Sammelpunkt (vier Pfeile zur Mitte), darunter Suchzettel – nur Striche, keine Namen, keine Gesichter
    b.lage(0, 0, -0.3, -0.19); for (const x of [-0.72, 0.72]) b.stab([x, 0, 0], [x, 1.5, 0], 0.024, FARBE.holz2); const tafel = (y: number) => { b.lage(0, Math.cos(0.19) * y, -0.3 - Math.sin(0.19) * y, -0.19); return b; };
    tafel(0.78).kiste(1.56, 1.2, 0.022, ton(FARBE.futter, 0.8)); const S = (x0: number, y0: number, x1: number, y1: number, d: number, f: F) => b.vier([x0, y0, d], [x1, y0, d], [x1, y1, d], [x0, y1, d], f);
    tafel(0.78); S(-0.76, 0.33, 0.76, 0.58, 0.014, FARBE.schild); for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const p = (u: number, v: number): F => [sx * u, 0.455 + sy * v, 0.018]; b.drei(p(0.02, 0.018), p(0.075, 0.018), p(0.02, 0.066), FARBE.papierAlt).vier(p(0.05, 0.062), p(0.066, 0.045), p(0.12, 0.092), p(0.104, 0.109), FARBE.papierAlt); }
    for (const x of [-0.45, 0.45]) S(x - 0.18, 0.44, x + 0.18, 0.47, 0.018, FARBE.papierAlt);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { if (z() < 0.16) continue; const x = -0.62 + i * 0.248 + (z() - 0.5) * 0.09, y = -0.42 + j * 0.285 + (z() - 0.5) * 0.08, w = (z() - 0.5) * 0.36, c = Math.cos(w), q = Math.sin(w), f = [FARBE.papierAlt, FARBE.papierAlt, FARBE.papierAlt, FARBE.gelbAlt, FARBE.papierAlt, FARBE.rosa][Math.floor(z() * 6)], k = 0.1 + z() * 0.03, h = k * 1.3, t = 0.015 + i * 0.0012, p = (u: number, v: number, d: number): F => [x + u * c - v * q, y + u * q + v * c, d];
      b.vier(p(-k, -h, t + 0.012), p(k, -h, t + 0.004), p(k, h, t), p(-k, h, t), ton(f, 0.85 + z() * 0.2)); for (let n = 0; n < 4; n++) { const v = h * (0.62 - n * 0.36), l = k * (0.2 + z() * 0.6), d = n ? 0.0035 : 0.011; b.vier(p(-k * 0.78, v - d, t + 0.014), p(l, v - d, t + 0.014), p(l, v + d, t + 0.014), p(-k * 0.78, v + d, t + 0.014), ton(FARBE.tinte, 1.6)); } }
  });
  neu((b) => { b.lage(0, 0.05, 0.6, -Math.PI / 2 + 0.03); gitter(b, 0.09); b.lage(); band(b, [-1.0, 0.09, 0.2], [-2.1, 0.03, 0.75], 0, true, 6); }); // Absperrgitter, umgerannt, Bandrest daran
  neu((b) => { b.lage(); gitter(b, 0.26); band(b, [-1.05, 0.98, 0.03], [1.05, 0.9, 0.03], 0.12, false, 9); }); // Absperrgitter, steht: nur wo ein fester Gegenstand den Weg ohnehin sperrt
  neu((b) => { // Fahrrad, liegt auf der Seite
    b.lage(0, 0.1, 0.35, -Math.PI / 2 + 0.16, 0, 0); const R = 0.33, h: F = [-0.52, R, 0], v: F = [0.54, R, 0], t: F = [-0.08, 0.3, 0], s: F = [-0.2, 0.8, 0], l: F = [0.36, 0.84, 0], f = FARBE.gruen; for (const q of [h, v]) { reif(b, q[0], q[1], R, 0.016, 14, FARBE.gummi); for (let i = 0; i < 6; i++) { const w = (i / 6) * Math.PI; b.stab([q[0] - Math.cos(w) * R, q[1] - Math.sin(w) * R, 0], [q[0] + Math.cos(w) * R, q[1] + Math.sin(w) * R, 0], 0.0028, FARBE.draht); } }
    b.stab(h, t, 0.011, f).stab(h, [-0.18, 0.72, 0], 0.009, f).stab(t, s, 0.015, f).stab(t, [0.4, 0.7, 0], 0.017, f).stab([-0.18, 0.72, 0], l, 0.015, f).stab(v, [0.33, 0.95, 0], 0.013, f); b.stab([0.33, 0.95, -0.12], [0.33, 0.95, 0.26], 0.013, FARBE.lack).stab([t[0], t[1], -0.09], [t[0], t[1], 0.09], 0.02, FARBE.lack); b.lage(-0.215, 0.24, -0.5, -Math.PI / 2 + 0.16); b.kiste(0.23, 0.045, 0.1, FARBE.gummi);
  });
  neu((b) => { b.lage(0, 0.125, 0, Math.PI / 2, 0, 0); koffer(b, FARBE.wolle3); b.stab([-0.08, 0.32, 0], [-0.08, 0.38, 0], 0.01, FARBE.lack).stab([-0.08, 0.38, 0], [0.08, 0.38, 0], 0.012, FARBE.lack).stab([0.08, 0.38, 0], [0.08, 0.32, 0], 0.01, FARBE.lack); }); // Rollkoffer, umgefallen
  neu((b) => { b.lage(0, 0.37, 0, 0.05); koffer(b, FARBE.wolle2); b.stab([-0.1, 0.3, -0.08], [-0.1, 0.57, -0.08], 0.009, FARBE.draht).stab([0.1, 0.3, -0.08], [0.1, 0.57, -0.08], 0.009, FARBE.draht).stab([-0.1, 0.57, -0.08], [0.1, 0.57, -0.08], 0.014, FARBE.lack); for (const x of [-0.16, 0.16]) b.stab([x - 0.015, -0.335, -0.08], [x + 0.015, -0.335, -0.08], 0.03, FARBE.gummi); }); // Rollkoffer, steht
  neu((b) => { // Stofftier, sitzt
    const kugel = (x: number, y: number, z: number, r: number, f: F) => { b.lage(x, y, z); b.dreh([[0, -r], [r * 0.7, -r * 0.7], [r, 0], [r * 0.7, r * 0.7], [0, r]], 9, f); };
    kugel(0, 0.075, 0, 0.075, FARBE.pelz); kugel(0, 0.175, 0.01, 0.055, FARBE.pelz); kugel(0, 0.165, 0.055, 0.023, FARBE.tuch); for (const s of [-1, 1]) { kugel(s * 0.045, 0.22, 0, 0.02, FARBE.pelz); kugel(s * 0.06, 0.03, 0.08, 0.032, FARBE.pelz); kugel(s * 0.085, 0.1, 0.02, 0.027, FARBE.pelz); kugel(s * 0.02, 0.185, 0.06, 0.007, FARBE.glasDunkel); }
  });
  neu((b, z) => { b.lage(0, 0.045, 0, 0.02, 0, 0.03); b.kiste(1.02, 0.045, 0.6, FARBE.lack); b.lage(0, 0.07, 0, 0.02, 0, 0.03); b.kiste(0.98, 0.004, 0.55, FARBE.glasDunkel); for (let i = 0; i < 9; i++) { const w = (i / 9) * 6.28 + z() * 0.4, r = 0.12 + z() * 0.16; b.stab([0.12, 0.004, 0.03], [0.12 + Math.cos(w) * r, 0.004, 0.03 + Math.sin(w) * r * 0.8], 0.0022, FARBE.draht); } for (let i = 0; i < 9; i++) { const r = 0.02 + z() * 0.03; b.lage((z() - 0.5) * 1.5, 0.008, 0.4 + z() * 0.35, 0, z() * 6); b.drei([0, 0, r], [r, 0, -r], [-r, 0, -r * 0.5], FARBE.glasDunkel); } }); // Fernseher, fallen gelassen, Scheibe gesprungen
  neu((b) => { b.lage(0, 0.03, 0); b.kiste(0.62, 0.03, 1.0, FARBE.holz2); b.lage(0, 0.047, 0); b.kiste(0.52, 0.006, 0.86, FARBE.glasDunkel); b.lage(0.02, 0.075, 0.03, 0, 0.09); b.kiste(0.62, 0.025, 1.0, FARBE.holz2); b.lage(0.02, 0.089, 0.03, 0, 0.09); b.kiste(0.52, 0.005, 0.86, FARBE.lack); for (const [y, l] of [[-0.3, 0.3], [-0.15, 0.38], [0, 0.25], [0.15, 0.34]]) b.stab([-0.2, 0.004, y], [-0.2 + l, 0.004, y], 0.006, FARBE.papierAlt); }); // Aufsteller, umgefallen, Kreide verwischt
  neu((b, z) => { for (const [x, zz, w] of [[0, 0, 0.1], [0.42, 0.3, 1.2]] as const) { b.lage(x, 0.02 + x * 0.05, zz, (z() - 0.5) * 0.1, w, (z() - 0.5) * 0.1); b.kiste(0.62, 0.018, 0.4, FARBE.pappe, 0.02, z); b.lage(x, 0.035 + x * 0.05, zz, 0.12, w); b.kiste(0.5, 0.008, 0.2, FARBE.pappe2, 0.02, z); } }); // Kartons, platt getreten
}
function formen(): { aus: THREE.BufferGeometry[]; lichter: number[][][] } {
  const aus: THREE.BufferGeometry[] = [], lichter: number[][][] = [], neu = (f: (b: Bau, z: () => number) => void) => { const b = new Bau(); f(b, zuf(aus.length * 977 + 31)); aus.push(b.fertig()); lichter.push(b.lichter); };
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
  // ---- Szenen (23.12.): je Szene wenige große Formen, damit eine ganze Ecke nur zwei, drei Plätze im Stapel kostet ----
  const laterne = (b: Bau, x: number, y: number, z: number) => { b.lage(x, y + 0.012, z); b.kiste(0.13, 0.024, 0.13, FARBE.metall); b.glut = 1; b.lage(x, y + 0.024, z); b.dreh([[0.044, 0], [0.05, 0.06], [0.044, 0.12]], 8, FARBE.glas, 0, undefined, 0.8); b.glut = 0; b.lage(x, y + 0.155, z); b.kiste(0.12, 0.02, 0.12, FARBE.metall); b.lage(); b.stab([x - 0.05, y + 0.165, z], [x, y + 0.235, z], 0.004, FARBE.metall).stab([x, y + 0.235, z], [x + 0.05, y + 0.165, z], 0.004, FARBE.metall); b.lichter.push([x, y + 0.085, z, 1]); };
  const kerze = (b: Bau, x: number, z: number, h: number, f: F) => { b.lage(x, 0, z); b.dreh([[0.032, 0], [0.034, h * 0.8], [0.03, h * 0.82], [0.031, h], [0, h + 0.004]], 7, (j) => (j < 1 ? f : FARBE.gold)); b.glut = 2; b.lage(x, h + 0.004, z); b.dreh([[0.008, 0], [0.011, 0.012], [0, 0.04]], 5, FARBE.flamme); b.glut = 0; };
  const sack = (b: Bau, x: number, y: number, zz: number, z: () => number) => { b.lage(x, y, zz, (z() - 0.5) * 0.08, (z() - 0.5) * 0.14, (z() - 0.5) * 0.08); b.rund = 0.75; b.kiste(0.56, 0.16, 0.32, FARBE.sand.map((v) => v * (0.85 + z() * 0.25)) as F, 0.035, z); b.rund = 0; };
  const blatt = (b: Bau, x: number, y: number, br: number, ho: number, f: Feldname, z: () => number, n: number) => { b.lage(x, y, 0.006 + n * 0.0025, 0, 0, (z() - 0.5) * 0.07); b.tafel(br, ho, f, 0.88 + z() * 0.08); };
  const dosen = (b: Bau, z: () => number, n: number, x0: number, x1: number, z0: number, z1: number) => { for (let i = 0; i < n; i++) { const f = [FARBE.dose, FARBE.kerze, FARBE.gruen, FARBE.gelb, FARBE.blau][i % 5]; b.lage(x0 + z() * (x1 - x0), 0.034, z0 + z() * (z1 - z0), Math.PI / 2, z() * 6, 0); b.dreh([[0, 0], [0.034, 0.004], [0.033, 0.115], [0, 0.119]], 8, (j) => (j === 1 ? f : FARBE.dose), 0.12, z); } };
  const scherben = (b: Bau, z: () => number, n: number, x0: number, x1: number, z0: number, z1: number) => { for (let i = 0; i < n; i++) { const x = x0 + z() * (x1 - x0), zz = z0 + z() * (z1 - z0), r = 0.025 + z() * 0.07, w = z() * 6.28; b.lage(); b.drei([x + Math.cos(w) * r, 0.006, zz + Math.sin(w) * r], [x + Math.cos(w + 2.3) * r * 0.7, 0.006, zz + Math.sin(w + 2.3) * r * 0.7], [x + Math.cos(w + 4.1) * r, 0.006, zz + Math.sin(w + 4.1) * r], FARBE.scherbe); } };
  neu((b, z) => { // 17 Kontrollstelle am Bordstein: Sandsackwall, Schild, Laterne, Schranke mit Warnleuchte, Kegel; vorne (+z) liegt die Fahrbahn
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - (r === 2 ? 1 : 0); i++) sack(b, -2.1 + i * 0.56 + (r % 2) * 0.28, 0.08 + r * 0.155, (z() - 0.5) * 0.04, z);
    b.lage(-1.0, 0.27, 0.26, -0.28); b.tafel(1.2, 0.3, 'kontroll', 0.95, FARBE.holz);
    laterne(b, -1.75, 0.47, 0);
    for (const x of [1.0, 2.8]) { b.lage(); b.stab([x, 0, 0.32], [x, 0.98, 0], 0.02, FARBE.metall).stab([x, 0, -0.32], [x, 0.98, 0], 0.02, FARBE.metall); }
    b.lage(1.9, 0.92, 0.024); b.tafel(2.1, 0.16, 'band', 0.95); b.lage(1.9, 0.92, -0.024, 0, Math.PI); b.tafel(2.1, 0.16, 'band', 0.95);
    b.lage(2.8, 1.07, 0); b.kiste(0.16, 0.16, 0.07, FARBE.gelb); b.glut = 3; for (const s of [1, -1]) { b.lage(2.8, 1.07, s * 0.036, s * Math.PI / 2); b.dreh([[0, 0], [0.062, 0], [0.055, 0.02], [0, 0.026]], 9, FARBE.warn); } b.glut = 0; b.lichter.push([2.8, 1.07, 0.12, 3]);
    b.lage(3.5, 0.015, 0.25); kegel(b); b.lage(4.0, 0.13, 0.1, 0, 2.1, -1.33); kegel(b);
  });
  neu((b, z) => { // 18 Sammelstelle: Pavillon 3 × 3 m (darunter frei), Tisch mit Laterne und Kanistern, Feldbett, Kisten, Aufsteller
    const E = 2.4, S = 1.5, ecken: F[] = [[-S, E, -S], [S, E, -S], [S, E, S], [-S, E, S]], spitze: F = [0, 3.0, 0];
    for (const [x, , zz] of ecken) { b.lage(); b.stab([x, 0, zz], [x, E, zz], 0.022, FARBE.weiss); b.lage(x, 0.01, zz); b.kiste(0.12, 0.02, 0.12, FARBE.metall); }
    b.lage(); for (let i = 0; i < 4; i++) { const a = ecken[i], c = ecken[(i + 1) % 4]; b.drei(c, a, spitze, FARBE.zelt).vier([a[0], E - 0.4, a[2]], [c[0], E - 0.4, c[2]], c, a, FARBE.zelt); }
    b.lage(0, E - 0.2, S + 0.006); b.tafel(2.0, 0.375, 'sammelBand', 0.95); b.lage(0, E - 0.2, -S - 0.006, 0, Math.PI); b.tafel(2.0, 0.375, 'sammelBand', 0.95);
    const tx = 0.2, tz = -0.7; b.lage(tx, 0.74, tz); b.kiste(1.8, 0.035, 0.7, FARBE.plastik); for (const dx of [-0.82, 0.82]) for (const dz of [-0.3, 0.3]) { b.lage(); b.stab([tx + dx, 0, tz + dz], [tx + dx, 0.73, tz + dz], 0.014, FARBE.metall); }
    laterne(b, tx - 0.6, 0.757, tz);
    for (let i = 0; i < 3; i++) { b.lage(tx + 0.25 + i * 0.24, 0.757 + 0.15, tz - 0.1, 0, (z() - 0.5) * 0.3); b.kiste(0.2, 0.3, 0.13, FARBE.kanister); b.lage(tx + 0.31 + i * 0.24, 0.757 + 0.32, tz - 0.1); b.kiste(0.04, 0.04, 0.04, FARBE.gelb); }
    b.lage(tx - 0.12, 0.757 + 0.17, tz + 0.22, -0.2); b.tafel(0.34, 0.34, 'wasser', 0.95, FARBE.plastik);
    for (let i = 0; i < 4; i++) { b.lage(tx + 0.1 + i * 0.07, 0.777 + i * 0.002, tz + 0.2, 0, z() * 0.6); b.kiste(0.21, 0.002, 0.3, FARBE.papier); }
    b.lage(tx + 0.4, 0.2, tz); b.kiste(0.6, 0.4, 0.42, FARBE.karton); b.lage(tx - 0.2, 0.15, tz + 0.05, 0, 0.4); b.kiste(0.45, 0.3, 0.35, FARBE.karton.map((v) => v * 0.9) as F);
    b.lage(-0.2, 0.42, 0.6); b.kiste(1.9, 0.04, 0.62, FARBE.oliv); for (const x of [-1.05, -0.2, 0.65]) { b.lage(); b.stab([x, 0, 0.32], [x, 0.41, 0.88], 0.012, FARBE.metall).stab([x, 0, 0.88], [x, 0.41, 0.32], 0.012, FARBE.metall); }
    b.lage(-0.55, 0.44, 0.6); b.dreh([[0.34, 0], [0.3, 0.05], [0.14, 0.09], [0, 0.1]], 10, FARBE.grau, 0.6, z, 0.7);
    const ax = S + 0.85, az = S - 0.4; b.lage(ax, 0.45, az + 0.12, -0.27); b.tafel(0.6, 0.6, 'sammelSchild', 0.95, FARBE.plastik); b.lage(ax, 0.45, az - 0.12, -0.27, Math.PI); b.tafel(0.6, 0.6, 'sammelSchild', 0.95, FARBE.plastik);
  });
  neu((b, z) => { // 19 geplünderter Laden: Regal auf dem Rücken, Kartons, Dosen, Flaschenkasten, Scherben; die Wand ist hinten (z = 0)
    b.lage(0.1, 0, 0.75, 0, 0.12); const r: [number, number, number, number, number, number][] = [[0, 0.015, 0, 1.5, 0.03, 0.45], [0, 0.165, 0.21, 1.5, 0.3, 0.03], [0, 0.165, -0.21, 1.5, 0.3, 0.03]]; for (const x of [-0.73, -0.25, 0.25, 0.73]) r.push([x, 0.165, 0, 0.03, 0.3, 0.45]);
    for (const [x, y, zz, br, ho, t] of r) { b.lage(0.1 + x * Math.cos(0.12) + zz * Math.sin(0.12), y, 0.75 - x * Math.sin(0.12) + zz * Math.cos(0.12), 0, 0.12); b.kiste(br, ho, t, FARBE.metall); }
    b.lage(-0.75, 0.15, 0.35, 0, 0.5, 0.25); b.kiste(0.4, 0.3, 0.34, FARBE.karton); b.lage(-0.2, 0.012, 0.25, 0, 1.2); b.kiste(0.6, 0.015, 0.45, FARBE.karton.map((v) => v * 0.85) as F); b.lage(0.85, 0.14, 0.3, 1.2, 0.3, 0); b.kiste(0.36, 0.28, 0.3, FARBE.karton.map((v) => v * 0.95) as F);
    b.lage(-0.55, 0.14, 0.95, 0, 0.6); b.kiste(0.4, 0.28, 0.3, FARBE.gelb); for (let i = 0; i < 5; i++) { b.lage(-0.55 + (i - 2) * 0.07, 0.28, 0.95 + (i % 2) * 0.06, 0, 0.6); b.dreh([[0.032, 0], [0.032, 0.12], [0.012, 0.17], [0, 0.18]], 7, i % 2 ? FARBE.gruen : FARBE.leder); }
    dosen(b, z, 10, -1.0, 1.0, 0.2, 1.25); for (let i = 0; i < 6; i++) { b.lage(-0.9 + z() * 1.8, 0.03, 0.2 + z() * 1.0, 0, z() * 6, Math.PI / 2); b.kiste(0.12, 0.18, 0.06, [FARBE.gelb, FARBE.rot, FARBE.blau, FARBE.weiss][i % 4]); }
    scherben(b, z, 30, -1.1, 1.1, 0.03, 0.7);
  });
  neu((b, z) => { // 20 Laden, zweite Art: zerbrochene Obstkisten, Tüten, verstreute Packungen, Pappschild am Boden
    for (let i = 0; i < 3; i++) { const x = -0.7 + i * 0.6, zz = 0.35 + z() * 0.4, w = z() * 0.8; for (const s of [-1, 1]) { b.lage(x + s * 0.2 * Math.cos(w), 0.08, zz - s * 0.2 * Math.sin(w), 0, w + Math.PI / 2, i === 1 ? 0.6 : 0); b.kiste(0.3, 0.14, 0.02, FARBE.holz.map((v) => v * (0.8 + z() * 0.3)) as F, 0.01, z); } for (const s of [-1, 1]) { b.lage(x + s * 0.13 * Math.sin(w), 0.08, zz + s * 0.13 * Math.cos(w), 0, w); b.kiste(0.4, 0.14, 0.02, FARBE.holz.map((v) => v * (0.8 + z() * 0.3)) as F, 0.01, z); } }
    for (let i = 0; i < 4; i++) { b.lage(-0.9 + z() * 1.8, 0, 0.3 + z() * 0.8, 0, z() * 6); b.dreh([[0.16, 0], [0.18, 0.08], [0.12, 0.18], [0.04, 0.24], [0.06, 0.3], [0, 0.29]], 9, FARBE.plastik, 0.45, z, 0.6); }
    for (let i = 0; i < 9; i++) { b.lage(-1.0 + z() * 2.0, 0.03, 0.15 + z() * 1.1, 0, z() * 6, Math.PI / 2); b.kiste(0.14, 0.2, 0.06, [FARBE.gelb, FARBE.rot, FARBE.blau, FARBE.weiss, FARBE.gruen][i % 5]); }
    b.lage(0.55, 0.008, 0.8, -Math.PI / 2, 0.3); b.tafel(0.62, 0.31, 'karton', 0.9); dosen(b, z, 5, -0.8, 0.8, 0.3, 1.1); scherben(b, z, 14, -0.8, 0.8, 0.03, 0.5);
  });
  neu((b, z) => { b.lage(0, 0, 0.012, 0, 0, (z() - 0.5) * 0.08); b.tafel(0.62, 0.31, 'karton', 0.92); for (const s of [-1, 1]) { b.lage(s * 0.29, 0.14, 0.016, 0, 0, s * 0.6); b.kiste(0.12, 0.035, 0.001, FARBE.futter); } }); // 21 Pappschild ins Schaufenster
  neu((b) => { for (const s of [1, -1]) { b.lage(0, 0, 0.02 + (s > 0 ? 0 : 0.004), 0, 0, (s * Math.PI) / 4); b.tafel(1.42, 0.075, 'band', 0.95); } }); // 22 Absperrband über Kreuz, je Fenster gestreckt wie die Bretter
  neu((b, z) => { // 23 verlassener Hauseingang: Hartschalenkoffer, Reisetasche, Rucksack, Tüte
    b.lage(-0.45, 0.34, 0.22, 0, 0.3); b.rund = 0.35; b.kiste(0.44, 0.62, 0.24, FARBE.blau); b.rund = 0; b.lage(); const ux = Math.cos(0.3), uz = -Math.sin(0.3); for (const s of [-1, 1]) { b.stab([-0.45 + ux * s * 0.1, 0.65, 0.22 + uz * s * 0.1], [-0.45 + ux * s * 0.1, 0.8, 0.22 + uz * s * 0.1], 0.008, FARBE.metall); b.lage(-0.45 + ux * s * 0.17, 0.025, 0.22 + uz * s * 0.17); b.kiste(0.05, 0.05, 0.05, FARBE.gummi); b.lage(); } b.stab([-0.45 - ux * 0.1, 0.8, 0.22 - uz * 0.1], [-0.45 + ux * 0.1, 0.8, 0.22 + uz * 0.1], 0.012, FARBE.gummi);
    b.lage(0.25, 0.16, 0.5, 0, 0.5, Math.PI / 2); b.dreh([[0, -0.33], [0.13, -0.31], [0.17, -0.16], [0.17, 0.16], [0.13, 0.31], [0, 0.33]], 10, FARBE.oliv, 0.22, z, 0.85);
    b.lage(0.8, 0.22, 0.17, -0.3); b.rund = 0.6; b.kiste(0.3, 0.42, 0.18, FARBE.rot.map((v) => v * 0.8) as F, 0.02, z); b.lage(0.8, 0.12, 0.29, -0.3); b.kiste(0.22, 0.17, 0.07, FARBE.rot.map((v) => v * 0.7) as F); b.rund = 0;
    b.lage(-0.05, 0, 0.75, 0, 1.2); b.dreh([[0.12, 0], [0.14, 0.07], [0.09, 0.16], [0.03, 0.2], [0, 0.19]], 9, FARBE.plastik, 0.5, z, 0.6);
  });
  neu((b, z) => { b.lage(0, 0, 0.008, 0, 0, (z() - 0.5) * 0.12); b.tafel(0.21, 0.3, 'tuerZettel', 0.92); }); // 24 Zettel neben der Haustür
  neu((b, z) => { // 25 Gedenkstelle an der Wand: Tafel, Bilderrahmen, Kerzen, Blumen, Teddy; Zettel kleben darüber
    b.lage(0, 0.21, 0.13, -0.32); b.tafel(0.6, 0.4, 'gedenkTafel', 0.88, FARBE.holz2);
    for (const [x, gr] of [[-0.48, 0.17], [0.44, 0.15]]) { b.lage(x, gr / 2 + 0.01, 0.09, -0.25, x > 0 ? -0.2 : 0.2); b.tafel(gr, gr, 'foto', 0.88, FARBE.holz2); }
    for (let i = 0; i < 12; i++) { const x = (z() - 0.5) * 1.4, zz = 0.26 + z() * 0.24; kerze(b, x, zz, 0.09 + z() * 0.09, i % 3 ? FARBE.kerze : FARBE.weiss); if (i === 0 || i === 6) b.lichter.push([x, 0.15, zz, 2]); }
    for (let i = 0; i < 22; i++) { const x = (z() - 0.5) * 1.2, y0: F = [x - 0.15, 0.02, 0.2], e: F = [x + 0.1 + z() * 0.1, 0.05 + z() * 0.07, 0.12 + z() * 0.3]; b.lage(); b.stab(y0, e, 0.004, FARBE.gruen); b.lage(e[0], e[1], e[2], z() * 3, z() * 3); b.dreh([[0, -0.012], [0.03, 0], [0, 0.018]], 5, [FARBE.kerze, FARBE.weiss, FARBE.gold, FARBE.rot][i % 4]); }
    const tx = 0.62, tz = 0.16, tb = FARBE.teddy; b.lage(tx, 0, tz, -0.15); b.dreh([[0, 0], [0.06, 0.015], [0.075, 0.07], [0.06, 0.13], [0, 0.15]], 9, tb, 0.08, z); b.lage(tx, 0.15, tz - 0.02); b.dreh([[0, 0], [0.05, 0.015], [0.055, 0.05], [0.04, 0.09], [0, 0.1]], 9, tb); for (const s of [-1, 1]) { b.lage(tx + s * 0.045, 0.24, tz - 0.03); b.dreh([[0, 0], [0.022, 0.01], [0, 0.03]], 6, tb); b.lage(); b.stab([tx + s * 0.05, 0.03, tz + 0.02], [tx + s * 0.07, 0.03, tz + 0.12], 0.025, tb).stab([tx + s * 0.06, 0.11, tz], [tx + s * 0.11, 0.05, tz + 0.06], 0.02, tb); }
    blatt(b, -0.05, 0.86, 0.21, 0.3, 'gedenkZettel', z, 0); blatt(b, 0.28, 0.98, 0.21, 0.3, 'such1', z, 1);
  });
  neu((b, z) => { blatt(b, -0.38, 0, 0.42, 0.59, 'evakA', z, 0); blatt(b, 0.08, 0.13, 0.21, 0.3, 'such0', z, 1); blatt(b, 0.33, -0.05, 0.21, 0.3, 'such2', z, 2); blatt(b, 0.12, -0.2, 0.21, 0.3, 'such1', z, 3); }); // 26–28 Aushänge an der Wand
  neu((b, z) => { blatt(b, -0.3, 0, 0.42, 0.59, 'evakB', z, 0); blatt(b, 0.2, 0.08, 0.4, 0.4, 'wasser', z, 1); blatt(b, 0.52, -0.16, 0.21, 0.3, 'such3', z, 2); });
  neu((b, z) => { blatt(b, -0.2, 0, 0.42, 0.59, 'sperr', z, 0); blatt(b, 0.22, 0.1, 0.21, 0.3, 'such0', z, 1); blatt(b, 0.45, -0.08, 0.21, 0.3, 'such1', z, 2); });
  fluchtFormen(neu);
  return { aus, lichter };
}

/** licht: je Lampe x, y, z (three), Art (1 Laterne, 2 Kerze, 3 Warnleuchte), Bodenhöhe – für den Schein in luft.ts und das Licht auf den Dingen */
export interface Ding { art: number; m: THREE.Matrix4; x: number; y: number; z: number; weit: number; licht?: number[] }
const WEITE = [70, 60, 85, 45, 40, 80, 80, 95, 45, 60, 45, 55, 60, 35, 18, 18, 95, 110, 150, 65, 65, 45, 80, 55, 30, 60, 45, 45, 45, 55, 60, 20, 60, 32, 24, 45, 55, 40, 80, 60, 80, 60, 45, 60, 22, 40, 40, 32];
let FORMEN: ReturnType<typeof formen> | null = null; const formenHolen = () => (FORMEN ??= formen());
const lv = new THREE.Vector3();
/** Lage aus Fußpunkt (three), Drehung um die Hochachse, Bodennormale und Streckung */
export function ding(art: number, x: number, y: number, z: number, dreh: number, normal?: THREE.Vector3, sx = 1, sy = 1, sz = 1): Ding {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dreh); if (normal) q.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal));
  const d: Ding = { art, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz)), x, y, z, weit: WEITE[art] }, l = art > 16 ? formenHolen().lichter[art] : [];
  if (l.length) { d.licht = []; for (const [a, b, c, k] of l) { lv.set(a, b, c).applyMatrix4(d.m); d.licht.push(lv.x, lv.y, lv.z, k, y); } }
  return d;
}

/** Lampen fürs Bild: die nächsten acht (PC) bzw. vier (Handy), x y z Art; Art 0 = aus. Dinge und Luft lesen dasselbe Feld */
export const LAMPEN = 8;

export class Dingstapel {
  readonly netz: THREE.BatchedMesh; private ids: number[] = []; private form: number[] = [];
  constructor(readonly max: number, schatten: boolean) {
    const f = formenHolen().aus, n = f.reduce((s, g) => s + g.attributes.position.count, 0), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide, map: aushangBild() });
    const [wu, wv] = WEISS_UV;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uZeit: LICHT.zeit, uHell: LICHT.hell, uNacht: LICHT.nacht, uLampen: LICHT.lampen });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float wind, glut; uniform float uZeit; varying vec3 vOrt, vWelt; varying float vGlut;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec3 o = batchingMatrix[3].xyz; float ph = o.x * 1.3 + o.z * 0.7, b = 0.6 + 0.4 * sin(uZeit * 0.41 + ph);
  transformed += wind * b * vec3(0.05 * sin(uZeit * 5.1 + position.y * 6.0 + ph), 0.07 * sin(uZeit * 6.7 + position.x * 5.0 + ph), 0.12 * sin(uZeit * 4.3 + position.x * 4.0 + position.y * 3.0 + ph) + 0.05); vOrt = position + o;
  vGlut = glut; vWelt = (modelMatrix * batchingMatrix * vec4(transformed, 1.0)).xyz; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uHell, uNacht, uZeit; uniform vec4 uLampen[${LAMPEN}]; varying vec3 vOrt, vWelt; varying float vGlut;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 q = vOrt * 5.0; float s = sin(q.x * 1.7 + sin(q.y * 2.3)) * sin(q.y * 1.9 + sin(q.z * 1.6)) * sin(q.z * 2.1 + sin(q.x * 1.3)), k = sin(q.x * 6.1 + 2.0 * sin(q.y * 1.7) + q.z * 3.3) * sin(q.y * 7.3 + 2.0 * sin(q.x * 1.1 + q.z));
  float papier = step(0.03, distance(vMapUv, vec2(${wu.toFixed(4)}, ${wv.toFixed(4)}))); // Schrift nur leicht verschmutzen, sonst liest man sie nicht
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.86 + 0.08 * k), vec3(0.2, 0.17, 0.12), smoothstep(0.1, 0.8, s) * 0.45 * (1.0 - 0.7 * papier)); } // Dreck, sonst sehen sie neu aus`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * uHell;
float blink = step(0.55, fract(uZeit * 0.9));
// Leuchtende Teile: Laternenglas, Kerzenflamme, Warnleuchte. „Nachts leuchtet nichts, was keine Lampe ist“ – das hier sind Lampen
if (vGlut > 0.5) { float fl = 0.8 + 0.2 * sin(uZeit * 13.0 + vOrt.x * 7.0) * sin(uZeit * 7.7 + vOrt.z * 5.0);
  totalEmissiveRadiance += vGlut < 1.5 ? vec3(1.0, 0.7, 0.36) * (0.2 + 5.0 * uNacht) : vGlut < 2.5 ? vec3(1.0, 0.62, 0.26) * (0.6 + 4.0 * uNacht) * fl : vec3(1.0, 0.5, 0.1) * blink * (0.5 + 4.0 * uNacht); }
// ihr Schein auf den Dingen der Szene (der Boden bekommt seinen in luft.ts); tagsüber wäre er ohnehin null (· uNacht), die Schleife spart man sich
if (uNacht > 0.01) for (int i = 0; i < ${LAMPEN}; i++) { vec4 L = uLampen[i]; if (L.w < 0.5) continue; vec3 d = L.xyz - vWelt; float r2 = dot(d, d); if (r2 > 36.0) continue;
  vec3 f = L.w < 1.5 ? vec3(1.0, 0.68, 0.34) * 1.6 : L.w < 2.5 ? vec3(1.0, 0.6, 0.25) * 0.3 : vec3(1.0, 0.48, 0.1) * blink;
  totalEmissiveRadiance += diffuseColor.rgb * f * uNacht * max(0.15, dot(normal, normalize((viewMatrix * vec4(d, 0.0)).xyz))) / (1.0 + r2 * 2.0); }`);
    };
    m.customProgramCacheKey = () => 'apo-ding4'; imLaternenlicht(m); // sonst lag unter der Laterne ein schwarzer Karton auf hellem Pflaster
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
