/**
 * Sucht, was am Bildschirm flackert: zwei Flächen in derselben Ebene, die sich überdecken und verschieden aussehen. Welche davon vorn liegt, entscheidet
 * dann der Rundungsfehler der Grafikkarte, und der ist in jedem Bild ein anderer, sobald sich die Kamera rührt.
 *
 * Gesucht wird in den echten Netzen, so wie die Szene sie zeichnet, nicht in den Bauplänen. Nur für die Prüfung (flackern.test.ts), das Spiel lädt das nie.
 */
import { InstancedBufferGeometry, InstancedMesh, SkinnedMesh, Vector3, type Material, type Mesh, type Object3D } from 'three';

import { INNEN, MAUER, TUEREN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { VERSATZ, imGlashaus } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { AUSSENWAND, GARAGE, GARAGENTOR, inVerbindung } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM, TERRARIENTUER } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { bodenhoehe } from '../ebene';
import { gezeichneteEcken } from '../../modelle/stil-haus';

/** Alle Dreiecke in einem Rutsch, je Zahl ein Feld: Es sind rund zweihunderttausend, als Gegenstände wären sie zu langsam. */
export interface Netzliste {
  zahl: number;
  /** Je Dreieck neun Zahlen: die drei Ecken in der Welt. */
  ort: Float64Array;
  /** Je Dreieck die Richtung, in die es schaut, aus der Reihenfolge seiner Ecken. */
  nach: Float64Array;
  /** Farbe (0 bis 1), Eigenlicht und Nummer des Musters: Was darin gleich ist, sieht man nicht flackern. */
  farbe: Float32Array;
  /** Je Dreieck sechs Zahlen: wo auf dem Muster seine Ecken liegen. */
  bild: Float32Array;
  /** Woran es hängt: Teil des Hauses und Gelenk. */
  gelenk: string[];
  /** 1, wenn es die Tiefe schreibt. Zwei, die es beide nicht tun, streiten nicht: Durchscheinendes kommt immer in derselben Reihenfolge. 2: ein Schatten oder Lichtschein. */
  dicht: Uint8Array;
}

export function leereListe(): { ort: number[]; nach: number[]; farbe: number[]; bild: number[]; gelenk: string[]; dicht: number[] } { return { ort: [], nach: [], farbe: [], bild: [], gelenk: [], dicht: [] }; }

/** Sammelt, was unter `wurzel` gerade gezeichnet würde. `teil` nennt es im Bericht. */
export function sammle(ziel: ReturnType<typeof leereListe>, wurzel: Object3D, teil: string, nur: (o: Object3D) => boolean = () => true): void {
  wurzel.updateMatrixWorld(true);
  const p = [new Vector3(), new Vector3(), new Vector3()], u = new Vector3(), v = new Vector3();
  const geh = (o: Object3D, name: string): void => {
    if (!o.visible || !nur(o)) return;
    const netz = o as Mesh;
    // Striche rückt ihr Stoff ohnehin zur Kamera hin. Und wo Kopien stehen, weiß nur ihr Programm: Hier lägen sie alle aufeinander im Ursprung.
    if (netz.isMesh && !(netz instanceof InstancedMesh) && !(netz.geometry instanceof InstancedBufferGeometry) && netz.name !== 'linien') lies(netz, name);
    for (const k of o.children) geh(k, o.name || name);
  };
  const lies = (netz: Mesh, name: string): void => {
    const g = netz.geometry, ort = g.getAttribute('position'), farbe = g.getAttribute('color'), muster = g.getAttribute('aMuster'), licht = g.getAttribute('aLicht'), bild = g.getAttribute('uv'), art = g.getAttribute('aArt'), haut = netz instanceof SkinnedMesh ? netz : null, knochen = haut && g.getAttribute('skinIndex');
    haut?.skeleton.update();
    const index = gezeichneteEcken(g);
    for (let i = 0; i < index.length; i += 3) {
      for (let e = 0; e < 3; e++) { const nr = index[i + e]!; p[e]!.fromBufferAttribute(ort, nr); if (haut) haut.applyBoneTransform(nr, p[e]!); p[e]!.applyMatrix4(netz.matrixWorld); }
      u.subVectors(p[1]!, p[0]!).cross(v.subVectors(p[2]!, p[0]!));
      const l = u.length();
      if (l < 1e-6) continue;
      const nr = index[i]!;
      for (const q of p) ziel.ort.push(q.x, q.y, q.z);
      ziel.nach.push(u.x / l, u.y / l, u.z / l);
      for (let e = 0; e < 3; e++) ziel.bild.push(bild?.getX(index[i + e]!) ?? 0, bild?.getY(index[i + e]!) ?? 0);
      // Erde und Blech der Gänge malt ihr eigener Stoff, je nach Art und Ort: Gleiche Art am selben Ort sieht gleich aus.
      ziel.farbe.push(farbe?.getX(nr) ?? 1, farbe?.getY(nr) ?? 1, farbe?.getZ(nr) ?? 1, licht?.getX(nr) ?? 0, muster?.getX(nr) ?? -1 - (art?.getX(nr) ?? 99));
      // Im Wildgarten zittert jedes Blatt in seinem eigenen Takt: Zwei liegen nie lange in einer Ebene. Mit allem anderen darf trotzdem keines streiten.
      ziel.dicht.push(netz.name === 'flecken' ? 2 : netz.name === 'laub' ? 0 : (netz.material as Material).depthWrite ? 1 : 0);
      ziel.gelenk.push(`${teil}/${name}/${haut && knochen ? haut.skeleton.bones[knochen.getX(nr)]!.name : '-'}`);
    }
  };
  geh(wurzel, wurzel.name);
}
export const fertigeListe = (l: ReturnType<typeof leereListe>): Netzliste => ({ zahl: l.gelenk.length, ort: Float64Array.from(l.ort), nach: Float64Array.from(l.nach), farbe: Float32Array.from(l.farbe), bild: Float32Array.from(l.bild), gelenk: l.gelenk, dicht: Uint8Array.from(l.dicht) });

export interface Fund {
  a: number; b: number;
  /** So viel überdecken sie sich, in m², und so weit liegen sie dort höchstens auseinander, in m. */
  flaeche: number; abstand: number;
  /** Mitte der Überdeckung. */
  ort: [number, number, number];
  /** Schauen beide in dieselbe Richtung? Sonst liegt Rücken an Rücken, oder ein Kasten steht auf etwas. */
  gleich: boolean;
}

/** Wie verschieden zwei Flächen an dieser Stelle aussehen: Unterschied der Farbe in Bildschirmwerten (0 bis 1), anderes Muster, oder dasselbe Muster an anderer Stelle. */
export function unterschied(n: Netzliste, { a, b, ort }: Fund): { farbe: number; muster: boolean; versatz: number } {
  const hell = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055), je = (i: number, e: number): number => n.farbe[i * 5 + e]!;
  const stelle = (i: number): [number, number] => {
    // Anteile der drei Ecken an diesem Ort, aus Flächen.
    const p = (e: number): Vector3 => new Vector3().fromArray(n.ort, (i * 3 + e) * 3), [A, B, C] = [p(0), p(1), p(2)], o = new Vector3(...ort), u = B.clone().sub(A), v = C.clone().sub(A), w = o.sub(A), nn = u.clone().cross(v), l = nn.lengthSq();
    const s = u.clone().cross(w).dot(nn) / l, t = w.clone().cross(v).dot(nn) / l, g = [1 - s - t, t, s];
    return [0, 1].map((k) => g.reduce((x, f, e) => x + f * n.bild[i * 6 + e * 2 + k]!, 0)) as [number, number];
  };
  const [p, q] = [stelle(a), stelle(b)], rest = (d: number): number => Math.abs(d - Math.round(d));
  return {
    farbe: Math.max(...[0, 1, 2].map((e) => Math.abs(hell(je(a, e)) - hell(je(b, e)))), Math.abs(je(a, 3) - je(b, 3))),
    muster: je(a, 4) !== je(b, 4), versatz: Math.hypot(rest(p[0] - q[0]), rest(p[1] - q[1])),
  };
}

/** Näher beieinander gilt als dieselbe Ebene; so schräg zueinander dürfen sie dabei stehen. */
const NAH = 0.003, SCHRAEG = 0.9995;
/** Kantenlänge der Kästchen im Grundriss, in denen nach Nachbarn gesucht wird. */
const KAESTCHEN = 1.5;

/** Alle Paare, die in derselben Ebene liegen und sich um mindestens `ab` m² überdecken. */
export function suche(n: Netzliste, ab = 1e-5, nah = NAH): Fund[] {
  const { ort, nach } = n, kiste = new Float64Array(n.zahl * 6), fach = new Map<number, number[]>(), funde: Fund[] = [];
  for (let i = 0; i < n.zahl; i++) for (let e = 0; e < 3; e++) {
    const a = ort[i * 9 + e]!, b = ort[i * 9 + 3 + e]!, c = ort[i * 9 + 6 + e]!;
    kiste[i * 6 + e] = Math.min(a, b, c) - nah; kiste[i * 6 + 3 + e] = Math.max(a, b, c) + nah;
  }
  const zelle = (w: number): number => Math.floor(w / KAESTCHEN) + 4096;
  for (let i = 0; i < n.zahl; i++) for (let x = zelle(kiste[i * 6]!); x <= zelle(kiste[i * 6 + 3]!); x++) for (let z = zelle(kiste[i * 6 + 2]!); z <= zelle(kiste[i * 6 + 5]!); z++) {
    const s = x * 16384 + z, l = fach.get(s);
    if (l) l.push(i); else fach.set(s, [i]);
  }
  for (const [s, l] of fach) {
    const fx = Math.floor(s / 16384), fz = s % 16384;
    l.sort((i, j) => kiste[i * 6 + 1]! - kiste[j * 6 + 1]!);
    for (let p = 0; p < l.length; p++) {
      const i = l[p]!, oben = kiste[i * 6 + 4]!;
      for (let q = p + 1; q < l.length; q++) {
        const j = l[q]!;
        if (kiste[j * 6 + 1]! > oben) break;
        if (kiste[i * 6]! > kiste[j * 6 + 3]! || kiste[j * 6]! > kiste[i * 6 + 3]! || kiste[i * 6 + 2]! > kiste[j * 6 + 5]! || kiste[j * 6 + 2]! > kiste[i * 6 + 5]!) continue;
        const wie = nach[i * 3]! * nach[j * 3]! + nach[i * 3 + 1]! * nach[j * 3 + 1]! + nach[i * 3 + 2]! * nach[j * 3 + 2]!;
        if (Math.abs(wie) < SCHRAEG) continue;
        // Dasselbe Paar teilt sich oft mehrere Kästchen; es zählt nur dort, wo ihre gemeinsame Ecke liegt.
        if (zelle(Math.max(kiste[i * 6]!, kiste[j * 6]!)) !== fx || zelle(Math.max(kiste[i * 6 + 2]!, kiste[j * 6 + 2]!)) !== fz) continue;
        const f = deckt(n, i, j, nah);
        if (f && f.flaeche >= ab) funde.push({ ...f, a: i, b: j, gleich: wie > 0 });
      }
    }
  }
  return funde.sort((a, b) => b.flaeche - a.flaeche);
}

/** Schneidet `b` in der Ebene von `a` zurecht und misst, was übrig bleibt. */
function deckt({ ort, nach }: Netzliste, a: number, b: number, nah: number): Pick<Fund, 'flaeche' | 'abstand' | 'ort'> | null {
  const nx = nach[a * 3]!, ny = nach[a * 3 + 1]!, nz = nach[a * 3 + 2]!, ox = ort[a * 9]!, oy = ort[a * 9 + 1]!, oz = ort[a * 9 + 2]!;
  // Zwei Richtungen in der Ebene, dazu die Höhe darüber.
  const quer = Math.abs(nx) < 0.7 ? [1, 0, 0] as const : [0, 1, 0] as const;
  let ux = ny * quer[2] - nz * quer[1], uy = nz * quer[0] - nx * quer[2], uz = nx * quer[1] - ny * quer[0];
  const l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
  const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
  const eben = (i: number, e: number): [number, number, number] => { const x = ort[i * 9 + e * 3]! - ox, y = ort[i * 9 + e * 3 + 1]! - oy, z = ort[i * 9 + e * 3 + 2]! - oz; return [x * ux + y * uy + z * uz, x * vx + y * vy + z * vz, x * nx + y * ny + z * nz]; };
  const A = [eben(a, 0), eben(a, 1), eben(a, 2)];
  let rest = [eben(b, 0), eben(b, 1), eben(b, 2)];
  if (rest.every((r) => r[2] > nah) || rest.every((r) => r[2] < -nah)) return null;
  for (let e = 0; e < 3 && rest.length; e++) {
    const p = A[e]!, q = A[(e + 1) % 3]!, innen = (r: readonly number[]): number => (q[0] - p[0]) * (r[1]! - p[1]) - (q[1] - p[1]) * (r[0]! - p[0]), neu: typeof rest = [];
    rest.forEach((r, i) => {
      const s = rest[(i + 1) % rest.length]!, dr = innen(r), ds = innen(s);
      if (dr >= 0) neu.push(r);
      if (dr > 0 !== ds > 0 && dr !== ds) { const t = dr / (dr - ds); neu.push([r[0] + (s[0] - r[0]) * t, r[1] + (s[1] - r[1]) * t, r[2] + (s[2] - r[2]) * t]); }
    });
    rest = neu;
  }
  if (rest.length < 3) return null;
  let flaeche = 0, abstand = 0, mx = 0, my = 0, mz = 0;
  rest.forEach((r, i) => { const s = rest[(i + 1) % rest.length]!; flaeche += (r[0] * s[1] - s[0] * r[1]) / 2; abstand = Math.max(abstand, Math.abs(r[2])); mx += r[0] / rest.length; my += r[1] / rest.length; mz += r[2] / rest.length; });
  if (abstand > nah) return null;
  return { flaeche: Math.abs(flaeche), abstand, ort: [ox + ux * mx + vx * my + nx * mz, oy + uy * mx + vy * my + ny * mz, oz + uz * mx + vz * my + nz * mz] };
}

/** So weit weg von der Stelle könnte eine Kamera stehen; der letzte Wert ist zugleich, wie weit überhaupt nachgesehen wird. */
const BLICKPUNKTE = [0.35, 0.7, 1.2, 2, 3, 4.5, 6.5] as const, WEIT = 6.5;
/** Richtungen, in die geschaut wird: gerade weg und dreimal acht rundum, steil bis flach. */
const BLICKE: readonly (readonly [auf: number, um: number])[] = [[1, 0], ...[0.8, 0.5, 0.25].flatMap((auf) => Array.from({ length: 8 }, (_, i) => [auf, (i * Math.PI) / 4 + auf] as const))];
const RUNDUM = [[1, 0.1, 0.2], [-1, 0.2, 0.1], [0.1, 0.2, 1], [0.2, 0.1, -1], [0.2, 1, 0.1], [0.7, 0.3, 0.7], [-0.7, 0.3, -0.7]].map(([x, y, z]) => new Vector3(x, y, z).normalize());
/** Kann dort eine Kamera sein? Nicht in den Mauern, nicht unter dem Boden und nicht höher, als sie im Spiel je steigt. */
export function imFreien({ x, y, z }: Vector3): boolean {
  const boden = bodenhoehe({ x, z }), d = MAUER.dicke / 2, a = AUSSENWAND;
  if (y < boden + 0.05 || y > 40) return false;
  if (y > MAUER.hoehe + 0.5) return true;
  if (inVerbindung({ x, z })) return true;
  // Was ans Haus angebaut ist, mit seinen Mauern ringsum; nur in der Tür dazwischen kann auch jemand stehen.
  if (x > INNEN.x1 && x < GARAGE.x1 + a && z > GARAGE.z0 - a && z < GARAGE.z1 + a) return (x > GARAGE.x0 && x < GARAGE.x1 && z > GARAGE.z0 && z < GARAGE.z1) || (x <= GARAGE.x0 && z > GARAGENTOR.von && z < GARAGENTOR.bis);
  const T = TERRARIENRAUM;
  if (z > INNEN.z1 && x > T.x0 - a && x < T.x1 + a && z < T.z1 + a) return (x > T.x0 && x < T.x1 && z > T.z0 && z < T.z1) || (z <= T.z0 && x > TERRARIENTUER.von && x < TERRARIENTUER.bis);
  if (x < INNEN.x0 - a || x > INNEN.x1 + a || z < INNEN.z0 - a || z > INNEN.z1 + a) return true;
  const tuer = (achse: 'x' | 'z', l: number): boolean => TUEREN.some((t) => t.achse === achse && l > t.von && l < t.bis);
  return x > INNEN.x0 && x < INNEN.x1 && z > INNEN.z0 && z < INNEN.z1 && (Math.abs(x - MAUER.x) > d || tuer('x', z)) && (Math.abs(z - MAUER.z) > d || tuer('z', x));
}

/** Ist diese Stelle von irgendwo zu sehen, oder liegt sie im Inneren von etwas, unter einem Möbel, in der Mauer? `da`: ob an einem Ort eine Kamera sein kann. */
export function sichtbarkeit(n: Netzliste, da: (p: Vector3) => boolean = imFreien): (f: Fund) => boolean {
  const { ort, nach } = n, fach = new Map<number, number[]>(), zelle = (w: number): number => Math.floor(w / KAESTCHEN) + 4096, p = new Vector3(), q = new Vector3();
  for (let i = 0; i < n.zahl; i++) {
    // Durch einen Schatten sieht man hindurch.
    if (n.dicht[i] === 2) continue;
    const x = [0, 3, 6].map((e) => ort[i * 9 + e]!), z = [2, 5, 8].map((e) => ort[i * 9 + e]!);
    for (let a = zelle(Math.min(...x)); a <= zelle(Math.max(...x)); a++) for (let b = zelle(Math.min(...z)); b <= zelle(Math.max(...z)); b++) { const s = a * 16384 + b, l = fach.get(s); if (l) l.push(i); else fach.set(s, [i]); }
  }
  /** Wie weit es von `o` nach `r` bis zur ersten Vorderseite und bis zur ersten Rückseite ist. */
  const treffer = (o: Vector3, r: Vector3): { vorn: number; hinten: number } => {
    let vorn = WEIT, hinten = WEIT;
    // Kästchen für Kästchen am Strahl entlang; im ersten mit einem Treffer ist Schluss.
    for (let ab = 0; ab < Math.min(vorn, hinten); ab += KAESTCHEN) {
      const bis = Math.min(WEIT, ab + KAESTCHEN), x0 = zelle(Math.min(o.x + r.x * ab, o.x + r.x * bis)), x1 = zelle(Math.max(o.x + r.x * ab, o.x + r.x * bis)), z0 = zelle(Math.min(o.z + r.z * ab, o.z + r.z * bis)), z1 = zelle(Math.max(o.z + r.z * ab, o.z + r.z * bis));
      for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) for (const i of fach.get(a * 16384 + b) ?? []) {
        const t = trifft(ort, nach, i, o, r, WEIT);
        if (t === Infinity) continue;
        if (nach[i * 3]! * r.x + nach[i * 3 + 1]! * r.y + nach[i * 3 + 2]! * r.z < 0) vorn = Math.min(vorn, t); else hinten = Math.min(hinten, t);
      }
    }
    return { vorn, hinten };
  };
  /** Steckt dieser Ort in etwas? Dann schaut man rundum auf Rückseiten. */
  const steckt = (o: Vector3): boolean => RUNDUM.filter((r) => { const { vorn, hinten } = treffer(o, r); return hinten < vorn; }).length > RUNDUM.length / 2;
  /** Steht am Strahl von `o` nach `r` eine Kamera, bevor etwas im Weg ist? Trifft er als Erstes die Rückseite von etwas, steckt die Stelle darin. */
  const zuSehen = (o: Vector3, r: Vector3): boolean => {
    if (!BLICKPUNKTE.some((t) => da(p.copy(o).addScaledVector(r, t)))) return false;
    const { vorn, hinten } = treffer(o, r);
    // Lehnt ein Schrank an der Wand, liegen seine Rückwand und die Tapete gleich weit weg: Auch dann steckt man in ihm.
    if (hinten < WEIT && hinten <= vorn + 0.01) return false;
    return BLICKPUNKTE.some((t) => t < vorn && da(p.copy(o).addScaledVector(r, t)) && !steckt(q.copy(p)));
  };
  return (f) => {
    const schatten = n.dicht[f.a] === 2 || n.dicht[f.b] === 2, hin = new Vector3().fromArray(nach, (n.dicht[f.a] === 2 ? f.b : f.a) * 3), u = new Vector3(), v = new Vector3(), o = new Vector3(), r = new Vector3();
    // Die Unterseite von etwas, das auf oder dicht über dem Boden liegt, sieht niemand, auch wenn es nach oben offen ist: So tief kommt keine Kamera.
    if ((f.gleich || schatten) && hin.y < -0.7 && f.ort[1] < bodenhoehe({ x: f.ort[0], z: f.ort[2] }) + 0.25) return false;
    // Ebenso im großen Terrarium: Es steht auf seinem Tisch, und dessen Platte ist dazwischen.
    if (hin.y < -0.7 && Math.abs(f.ort[1] - VERSATZ.y) < 0.25 && imGlashaus({ x: f.ort[0], z: f.ort[2] })) return false;
    u.set(Math.abs(hin.x) < 0.7 ? 1 : 0, Math.abs(hin.x) < 0.7 ? 0 : 1, 0).cross(hin).normalize(); v.copy(hin).cross(u);
    for (const s of [1, -1]) {
      o.set(...f.ort).addScaledVector(hin, s * 0.006);
      for (const [auf, um] of BLICKE) {
        const flach = Math.sqrt(1 - auf * auf);
        r.copy(hin).multiplyScalar(s * auf).addScaledVector(u, flach * Math.cos(um)).addScaledVector(v, flach * Math.sin(um));
        if (zuSehen(o, r)) return true;
      }
    }
    return false;
  };
}
/** Nach wie vielen Metern der Strahl das Dreieck trifft. */
function trifft(ort: Float64Array, nach: Float64Array, i: number, o: Vector3, r: Vector3, weit: number): number {
  const nx = nach[i * 3]!, ny = nach[i * 3 + 1]!, nz = nach[i * 3 + 2]!, faellt = nx * r.x + ny * r.y + nz * r.z;
  if (Math.abs(faellt) < 1e-9) return Infinity;
  const k = i * 9, t = (nx * (ort[k]! - o.x) + ny * (ort[k + 1]! - o.y) + nz * (ort[k + 2]! - o.z)) / faellt;
  if (t < 0 || t > weit) return Infinity;
  const x = o.x + r.x * t, y = o.y + r.y * t, z = o.z + r.z * t;
  for (let e = 0; e < 3; e++) {
    const p = k + e * 3, q = k + ((e + 1) % 3) * 3, ax = ort[q]! - ort[p]!, ay = ort[q + 1]! - ort[p + 1]!, az = ort[q + 2]! - ort[p + 2]!, bx = x - ort[p]!, by = y - ort[p + 1]!, bz = z - ort[p + 2]!;
    if ((ay * bz - az * by) * nx + (az * bx - ax * bz) * ny + (ax * by - ay * bx) * nz < 0) return Infinity;
  }
  return t;
}

/** Näher als so (m) kann die Grafikkarte zwei Flächen quer durchs Haus nicht mehr sicher auseinanderhalten: Bei 40 m Abstand ist ein Schritt ihrer Tiefe 0,8 mm. */
export const ZU_NAH = 0.0015;
/**
 * Schatten und Scheine rückt ihr Stoff zur Kamera hin, je nach Abstand und Blickwinkel um 1 bis 9 mm. Liegt einer so knapp unter etwas, schiebt er sich beim Umsehen darüber
 * und wieder darunter. Er gehört also ganz obenauf, oder mehr als so viel (m) tiefer.
 */
const KNAPP = 0.007;
/** Ab so viel Fläche (m²) an einer Stelle fällt es auf: sechs mal sechs Zentimeter, wenn die Farben verschieden sind; sind sie gleich, springt nur das Muster; ein Schatten hat weiche Ränder. */
const AB_FARBE = 0.004, AB_MUSTER = 0.05, AB_SCHATTEN = 0.1;
/** Was in demselben Stück Ebene von diesen zwei Teilen übereinanderliegt, ist eine Stelle; so groß (m) ist so ein Stück. */
const STUECK = 2;

/** Alle Stellen, an denen es flackert, die größte zuerst, zum Nachlesen: Fläche, Ort, Richtung, und welche beiden sich streiten. */
export function flackerstellen(n: Netzliste, da: (p: Vector3) => boolean = imFreien): string[] {
  const hex = (i: number): string => `#${[0, 1, 2].map((e) => { const v = n.farbe[i * 5 + e]!, h = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; return Math.round(h * 255).toString(16).padStart(2, '0'); }).join('')}`;
  const stellen = new Map<string, { flaeche: number; ab: number; paar: string; funde: Fund[] }>(), zu = sichtbarkeit(n, da);
  /** Wie hoch das eine über dem Schatten liegt, und zwar auf der Seite, von der man es sieht. */
  const ueber = (f: Fund): number => { const [w, k] = n.dicht[f.a] === 2 ? [f.b, f.a] : [f.a, f.b]; return [0, 1, 2].reduce((s, e) => s + n.nach[w * 3 + e]! * (n.ort[w * 9 + e]! - n.ort[k * 9 + e]!), 0); };
  for (const f of suche(n, 1e-4, KNAPP)) {
    const schatten = (n.dicht[f.a] === 2 ? 1 : 0) + (n.dicht[f.b] === 2 ? 1 : 0);
    if (schatten === 2 || (schatten ? ueber(f) < 0.0008 : f.abstand > ZU_NAH)) continue;
    // Schauen sie voneinander weg, steht eines auf dem anderen oder lehnt daran. Die Berührung sieht man nur, wo sich davor etwas auflöst, und dort weicht die Rückseite zurück (RUECKSEITE_GLSL in stil-haus.ts).
    if (!schatten && (!f.gleich || (!n.dicht[f.a] && !n.dicht[f.b]))) continue;
    const u = unterschied(n, f), bunt = u.farbe > 0.02 || u.muster;
    if (!schatten && !bunt && u.versatz < 0.01) continue;
    const paar = [f.a, f.b].map((i) => `${n.gelenk[i]} ${n.dicht[i] === 2 ? 'Schatten ' : ''}${hex(i)}`).sort().join(' | '), nach = [0, 1, 2].map((e) => +n.nach[f.a * 3 + e]!.toFixed(1) + 0).join(), s = [paar, nach, ...f.ort.map((v) => Math.floor(v / STUECK))].join(), e = stellen.get(s);
    if (e) { e.flaeche += f.flaeche; e.funde.push(f); } else stellen.set(s, { flaeche: f.flaeche, ab: schatten ? AB_SCHATTEN : bunt ? AB_FARBE : AB_MUSTER, paar: `Richtung ${nach}: ${paar}`, funde: [f] });
  }
  // Erst jetzt nachsehen, ob man hinschauen kann: Das ist das Teure daran.
  return [...stellen.values()].filter((e) => e.flaeche > e.ab).map((e) => ({ ...e, funde: e.funde.filter(zu) })).map((e) => ({ ...e, flaeche: e.funde.reduce((s, f) => s + f.flaeche, 0) })).filter((e) => e.flaeche > e.ab)
    .sort((a, b) => b.flaeche - a.flaeche).map((e) => `${e.flaeche.toFixed(3)} m² bei ${e.funde[0]!.ort.map((v) => v.toFixed(2)).join(' ')}, ${e.paar}`);
}
