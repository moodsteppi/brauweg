/**
 * Eine schlanke Palme aus Code: gebogener Ringstamm, hängende gefiederte Wedel, Kokosnüsse.
 *
 * Warum nicht die Golfpalme: Sie ist für Bahnen gebaut, die man von schräg oben sieht, und hat
 * einen dicken, knolligen Stamm. Neben der Fahrbahn auf Augenhöhe wirkte sie wie eine Reihe
 * Ananas (Piratenbucht, 07.12.2026). Tripo-Guthaben für ein neues Modell war aufgebraucht —
 * und eine Palme ist ohnehin fast nur Linie und Fläche, das kann der Code besser als ein Scan.
 *
 * Genormt wie die Modelle der Kachelschar: Höhe ≈ 1, Fuß bei 0, Stamm am Ursprung.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';

/** Kleiner fester Zufall: Jede Palme gleicht der anderen, die Vielfalt kommt aus Drehung und Maß. */
function zufall(saat: number): () => number {
  let s = saat >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

class Bau {
  ort: number[] = [];
  farbe: number[] = [];
  index: number[] = [];
  punkt(x: number, y: number, z: number, c: Color): number {
    this.ort.push(x, y, z);
    this.farbe.push(c.r, c.g, c.b);
    return this.ort.length / 3 - 1;
  }
  drei(a: number, b: number, c: number): void {
    this.index.push(a, b, c);
  }
}

const STAMM_HELL = new Color('#a8794a');
const STAMM_DUNKEL = new Color('#6e4a2c');
const RIPPE = new Color('#8fcf4a');
const BLATT = new Color('#3e9a2e');
const BLATT_TIEF = new Color('#2a6e24');
const SPITZE = new Color('#b9cf55');
const NUSS = new Color('#5e3f22');

/** Punkt auf dem Stamm (quadratische Kurve): unten senkrecht, oben zur Seite geneigt. */
function stammBei(t: number, neigung: number): [number, number, number] {
  const u = 1 - t;
  const x = 2 * u * t * 0.01 + t * t * neigung;
  const y = 2 * u * t * 0.46 + t * t * 0.86;
  return [x, y, 0];
}

function stamm(b: Bau, neigung: number): void {
  // Sieben Seiten genügen: Die Ringe macht die Farbe, nicht die Form (Dreiecke zählen hier hundertfach).
  const RINGE = 24;
  const RUND = 7;
  const c = new Color();
  for (let i = 0; i <= RINGE; i += 1) {
    const t = i / RINGE;
    const [cx, cy, cz] = stammBei(t, neigung);
    // Sägezahn je Ring: unten breiter, oben eingeschnürt — so liest man die Blattnarben als Ringe.
    const ring = (t * 12) % 1;
    const r = (0.042 - t * 0.016) * (1 + 0.16 * (1 - ring));
    c.copy(STAMM_DUNKEL).lerp(STAMM_HELL, 0.35 + 0.65 * (1 - ring));
    for (let k = 0; k <= RUND; k += 1) {
      const w = (k / RUND) * Math.PI * 2;
      b.punkt(cx + Math.cos(w) * r, cy, cz + Math.sin(w) * r, c);
    }
  }
  for (let i = 0; i < RINGE; i += 1) {
    for (let k = 0; k < RUND; k += 1) {
      const a = i * (RUND + 1) + k;
      const o = a + RUND + 1;
      b.drei(a, o, a + 1);
      b.drei(a + 1, o, o + 1);
    }
  }
}

/** Ein Wedel: Mittelrippe mit gezackten Fiederrändern, die im Bogen nach unten hängt. */
function wedel(b: Bau, kopf: [number, number, number], winkel: number, laenge: number, hebung: number, haengen: number): void {
  const STUECKE = 12;
  const dx = Math.cos(winkel);
  const dz = Math.sin(winkel);
  // Quer zur Wedelrichtung, waagerecht.
  const qx = -dz;
  const qz = dx;
  const c = new Color();
  const reihe: [number, number, number][] = [];
  for (let i = 0; i <= STUECKE; i += 1) {
    const u = i / STUECKE;
    const weit = laenge * u;
    const y = kopf[1] + laenge * (hebung * u - haengen * u * u);
    const mx = kopf[0] + dx * weit;
    const mz = kopf[2] + dz * weit;
    // Zacken: jeder zweite Querschnitt schmal — aus der Ferne sehen die Kanten wie Fiederblätter aus.
    const breit = laenge * 0.2 * Math.sin(Math.PI * Math.min(1, u * 1.08)) ** 0.8 * (i % 2 === 0 ? 1 : 0.45);
    const fall = breit * 0.35;
    c.copy(BLATT).lerp(SPITZE, u * u * 0.6);
    const l = b.punkt(mx + qx * breit, y - fall, mz + qz * breit, c.clone().lerp(BLATT_TIEF, 0.4));
    const m = b.punkt(mx, y + laenge * 0.012, mz, c.clone().lerp(RIPPE, 0.55));
    const r = b.punkt(mx - qx * breit, y - fall, mz - qz * breit, c.clone().lerp(BLATT_TIEF, 0.4));
    reihe.push([l, m, r]);
  }
  for (let i = 0; i < STUECKE; i += 1) {
    const [l0, m0, r0] = reihe[i]!;
    const [l1, m1, r1] = reihe[i + 1]!;
    b.drei(l0, m0, l1);
    b.drei(l1, m0, m1);
    b.drei(m0, r0, m1);
    b.drei(m1, r0, r1);
  }
}

/** Kokosnuss als kleines Achtflach — mehr sieht man aus dem Kart nicht. */
function nuss(b: Bau, x: number, y: number, z: number, r: number): void {
  const p = [
    b.punkt(x + r, y, z, NUSS),
    b.punkt(x - r, y, z, NUSS),
    b.punkt(x, y + r, z, NUSS),
    b.punkt(x, y - r, z, NUSS),
    b.punkt(x, y, z + r, NUSS),
    b.punkt(x, y, z - r, NUSS),
  ];
  const f = [
    [0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0],
    [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5],
  ];
  for (const [a, c, d] of f) b.drei(p[a!]!, p[c!]!, p[d!]!);
}

let fertig: Group | null = null;

/** Die Palme als Gruppe mit einem Netz (für Kachelschar und `miss`). Einmal gebaut, dann geteilt. */
export function eigenePalme(): Group {
  if (fertig) return fertig;
  const r = zufall(7);
  const b = new Bau();
  const neigung = 0.14;
  stamm(b, neigung);
  const kopf = stammBei(1, neigung);
  // Große hängende Wedel rundum, dazu ein paar junge, die noch steil stehen.
  const ZAHL = 10;
  for (let k = 0; k < ZAHL; k += 1) {
    const w = (k / ZAHL) * Math.PI * 2 + r() * 0.35;
    wedel(b, kopf, w, 0.36 + r() * 0.08, 0.5 + r() * 0.25, 1.05 + r() * 0.35);
  }
  for (let k = 0; k < 4; k += 1) {
    wedel(b, kopf, (k / 4) * Math.PI * 2 + 0.4, 0.2, 1.1, 0.7);
  }
  for (let k = 0; k < 4; k += 1) {
    const w = (k / 4) * Math.PI * 2 + 0.8;
    nuss(b, kopf[0] + Math.cos(w) * 0.03, kopf[1] - 0.03, kopf[2] + Math.sin(w) * 0.03, 0.022);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(b.ort), 3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(b.farbe), 3));
  geo.setIndex(b.index);
  geo.computeVertexNormals();
  const stoff = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.82, metalness: 0 });
  const netz = new Mesh(geo, stoff);
  netz.name = 'palme';
  const g = new Group();
  g.add(netz);
  fertig = g;
  return g;
}

let busch: Group | null = null;

/** Farnbusch fürs Unterholz: dieselben Wedel, aber aus dem Boden und steil — füllt den Dschungelboden. */
export function eigenerBusch(): Group {
  if (busch) return busch;
  const r = zufall(11);
  const b = new Bau();
  const ZAHL = 9;
  for (let k = 0; k < ZAHL; k += 1) {
    const w = (k / ZAHL) * Math.PI * 2 + r() * 0.5;
    // Länge 3 bei Hebung 1,4 und Hängen 1,6: Scheitel bei ~0,9 — genormt wie die Modelle auf Höhe ≈ 1.
    wedel(b, [0, 0.02, 0], w, 2.6 + r() * 0.8, 1.3 + r() * 0.3, 1.6 + r() * 0.3);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(b.ort), 3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(b.farbe), 3));
  geo.setIndex(b.index);
  geo.computeVertexNormals();
  const netz = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.85, metalness: 0 }));
  netz.name = 'busch';
  const g = new Group();
  g.add(netz);
  busch = g;
  return g;
}
