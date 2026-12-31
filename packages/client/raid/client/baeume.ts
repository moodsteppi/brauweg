// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/baeume.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Straßenbäume aus OpenStreetMap als Instanzen: Stamm + Krone aus Klumpen.
import * as THREE from 'three';
import { rindeEinlegen, stammForm } from './rinde.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { imLaternenlicht } from './laternen.ts';

/**
 * Zweigtextur: links ein deckender Streifen (dort holen sich die Äste ihre Farbe), rechts feines Reisig auf transparentem Grund.
 * Wird mit der Rindenfarbe (Vertexfarben) multipliziert, Alpha-Test statt Sortierung.
 */
let zweigBild: THREE.Texture | null = null;
function zweigTextur(): THREE.Texture {
  if (zweigBild) return zweigBild;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 256); // breiter deckender Streifen: bleibt auch in kleinen Mipmaps deckend
  let s = 7;
  const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  const zweig = (x: number, y: number, w: number, l: number, d: number) => {
    const x2 = x + Math.sin(w) * l, y2 = y - Math.cos(w) * l;
    g.lineWidth = Math.max(0.8, d * 0.9); g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
    if (d <= 0.4) return;
    const n = 2 + Math.floor(z() * 2);
    for (let i = 0; i < n; i++) zweig(x + (x2 - x) * (0.4 + z() * 0.6), y + (y2 - y) * (0.4 + z() * 0.6), w + (z() - 0.5) * 1.5, l * (0.5 + z() * 0.25), d * 0.6);
  };
  for (let k = 0; k < 3; k++) zweig(162 + (k - 1) * 12, 254, (k - 1) * 0.2, 90, 3.2);
  zweigBild = new THREE.CanvasTexture(c);
  zweigBild.colorSpace = THREE.SRGBColorSpace;
  zweigBild.anisotropy = 4;
  return zweigBild;
}

/**
 * Laubtextur: links derselbe deckende Streifen (Äste, Füllkörper), rechts ein Büschel aus vielen kleinen Blättern
 * in Grautönen (Licht/Schatten im Büschel), Farbe kommt aus den Vertexfarben.
 */
let laubBild: THREE.Texture | null = null;
export function laubTextur(): THREE.Texture {
  if (laubBild) return laubBild;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 256);
  let s = 11;
  const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // Büschel im Feld x 72–256: dichter Kern, ausgefranster Rand
  for (let i = 0; i < 520; i++) {
    const w = z() * Math.PI * 2, rr = Math.pow(z(), 0.65) * 88;
    const x = 164 + Math.cos(w) * rr, y = 128 + Math.sin(w) * rr * 1.25;
    if (x < 76) continue;
    const hell = Math.round(150 + 105 * (1 - rr / 88) * (0.6 + 0.4 * z()) + (y < 128 ? 20 : -10));
    g.fillStyle = `rgb(${hell},${hell},${hell})`;
    g.save(); g.translate(x, y); g.rotate(z() * Math.PI * 2);
    g.beginPath(); g.ellipse(0, 0, 3.2 + z() * 2.6, 1.8 + z() * 1.4, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  laubBild = new THREE.CanvasTexture(c);
  laubBild.colorSpace = THREE.SRGBColorSpace;
  laubBild.anisotropy = 4;
  return laubBild;
}

/*
 * 23.12. (Wunsch Niklas „schöner, mehr Zombie-Apokalypse“; ABHAKLISTE: gerade Kartenkanten im Laub, Arten nur im Wuchs verschieden):
 * Blattatlas der Sommerkronen, 1024 × 512, im Code gezeichnet. Links der deckende Fleck bei (0,12 | 0,5) für Äste und Stamm wie bisher,
 * rechts sechs Felder à 256 px mit eigenen Blattbildern. Jede Art bekommt ihr Feld; Karten greifen nur ins Innere ihres Feldes.
 * Die geraden Kanten kamen aus der alten Textur: Karten reichten bis u = 1 und holten sich mit Wiederholung den deckenden Streifen
 * vom linken Rand, in kleinen Mipmaps lief der Streifen zudem ins Büschel, und das Büschel war bei x = 76 gerade abgeschnitten.
 * Jetzt Ränder an Kante geklemmt, jedes Feld mit durchsichtigem Rand, Mipmaps selbst gerechnet: Farbe nach Deckung gewichtet (keine
 * dunklen Säume), Deckung je Feld wie im Original (lichte Büschel lösen sich in der Ferne sonst ganz auf).
 */
export const BLATT = { LINDE: 0, AHORN: 1, BIRKE: 2, ZWEIG: 3, NADEL: 4, AMBER: 5 } as const;
const ATLAS_B = 1024, ATLAS_H = 512, FELD = 256, FELD_RAND = 8;
const feldXY = (f: number) => [FELD * (1 + (f % 3)), FELD * Math.floor(f / 3)] as const;
/** Kartenkoordinate (0…1) im Feld f → Atlas-uv (flipY: v = 1 oben) */
function feldUV(f: number, lu: number, lv: number): [number, number] {
  const [x, y] = feldXY(f), innen = FELD - 2 * FELD_RAND;
  return [(x + FELD_RAND + lu * innen) / ATLAS_B, 1 - (y + FELD_RAND + (1 - lv) * innen) / ATLAS_H];
}

function blattBilder(g: CanvasRenderingContext2D) {
  g.fillStyle = '#fff'; g.fillRect(40, 128, 160, 256); // deckender Fleck um uv (0,12 | 0,5): Äste, Nadelstamm
  let s = 23;
  const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const grau = (h: number) => { const v = Math.max(0, Math.min(255, Math.round(h))); return `rgb(${v},${v},${v})`; };
  const blatt = (art: number, x: number, y: number, gr: number, w: number, h: number) => {
    g.save(); g.translate(x, y); g.rotate(w); g.fillStyle = grau(h); g.beginPath();
    if (art === BLATT.LINDE) { // herzförmig mit Spitze
      g.moveTo(0, gr); g.bezierCurveTo(gr * 1.25, gr * 0.15, gr * 0.75, -gr * 0.95, 0, -gr * 0.4); g.bezierCurveTo(-gr * 0.75, -gr * 0.95, -gr * 1.25, gr * 0.15, 0, gr);
    } else if (art === BLATT.AHORN || art === BLATT.AMBER) { // fünf spitze Lappen
      const n = 5, innen = art === BLATT.AHORN ? 0.42 : 0.36;
      for (let k = 0; k <= 2 * n; k++) { const a = (k / (2 * n)) * Math.PI * 2 - Math.PI / 2, r = k % 2 ? gr * innen : gr * (k === 4 || k === 6 ? 0.75 : 1); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    } else if (art === BLATT.BIRKE) { // kleine Raute
      g.moveTo(0, -gr); g.lineTo(gr * 0.62, gr * 0.1); g.lineTo(0, gr * 0.75); g.lineTo(-gr * 0.62, gr * 0.1);
    }
    g.closePath(); g.fill(); g.restore();
  };
  const strich = (x1: number, y1: number, x2: number, y2: number, d: number, h: number) => { g.strokeStyle = grau(h); g.lineWidth = d; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  for (const art of [BLATT.LINDE, BLATT.AHORN, BLATT.BIRKE, BLATT.NADEL, BLATT.AMBER]) {
    const [fx, fy] = feldXY(art), mx = fx + 128, my = fy + 128, R = 104;
    // Büschel aus einzelnen Trieben mit Lücken dazwischen – ungleichmäßiger Umriss, Durchblick in der Krone
    const triebe = art === BLATT.BIRKE ? 9 : art === BLATT.AMBER ? 7 : 6;
    const blaetter = { [BLATT.LINDE]: 70, [BLATT.AHORN]: 34, [BLATT.BIRKE]: 0, [BLATT.NADEL]: 0, [BLATT.AMBER]: 40 }[art]!;
    for (let t = 0; t < triebe; t++) {
      const w = (t / triebe) * Math.PI * 2 + z() * 0.7, r = 22 + z() * 46, tx = mx + Math.cos(w) * r, ty = my + Math.sin(w) * r * 0.9;
      const tr = art === BLATT.AHORN ? 30 + z() * 14 : 24 + z() * 16, licht = (my - ty) / R; // oben heller
      strich(mx + (tx - mx) * 0.15, my + (ty - my) * 0.15, tx, ty, 2.2, 95);
      if (art === BLATT.BIRKE) { // hängende Ruten mit kleinen Blättern
        for (let k = 0; k < 4; k++) {
          let x = tx + (z() - 0.5) * tr, y = ty - tr * 0.5; const dx = (z() - 0.5) * 0.5, lang = 40 + z() * 40;
          for (let l = 0; l < lang; l += 5) {
            const nx = x + dx * 5 + Math.sin(l * 0.08) * 1.2, ny = y + 5; if (Math.hypot(nx - mx, ny - my) > R) break;
            strich(x, y, nx, ny, 1, 110); x = nx; y = ny;
            if (z() < 0.8) blatt(art, x + (z() - 0.5) * 6, y, 3 + z() * 1.6, z() * 6.28, 165 + licht * 45 + z() * 50);
          }
        }
        continue;
      }
      if (art === BLATT.NADEL) { // Nadelzweig: Mittelrippe mit dichten Nadeln
        for (let k = 0; k < 5; k++) {
          const a = w + (z() - 0.5) * 1.6, l = tr * (0.7 + z() * 0.5), x0 = tx - Math.cos(a) * l * 0.4, y0 = ty - Math.sin(a) * l * 0.4;
          for (let q = 0; q < l; q += 2.2) {
            const x = x0 + Math.cos(a) * q, y = y0 + Math.sin(a) * q; if (Math.hypot(x - mx, y - my) > R - 6) break;
            const h = 150 + licht * 40 + z() * 60;
            strich(x, y, x + Math.cos(a + 0.9) * 6, y + Math.sin(a + 0.9) * 6, 1.4, h); strich(x, y, x + Math.cos(a - 0.9) * 6, y + Math.sin(a - 0.9) * 6, 1.4, h);
          }
        }
        continue;
      }
      const n = Math.round(blaetter * (0.7 + z() * 0.6));
      for (let k = 0; k < n; k++) {
        const a = z() * Math.PI * 2, rr = Math.sqrt(z()) * tr, x = tx + Math.cos(a) * rr, y = ty + Math.sin(a) * rr;
        const gr = art === BLATT.LINDE ? 5 + z() * 2.6 : art === BLATT.AHORN ? 8 + z() * 4 : 5.5 + z() * 2.5;
        if (Math.hypot(x - mx, y - my) > R - gr) continue;
        const h = (art === BLATT.AHORN ? 135 : 160) + licht * 45 + (1 - rr / tr) * 40 + z() * 45;
        blatt(art, x, y, gr, z() * 6.28, h);
      }
    }
  }
  // Reisig für dürre Kronen: Zweige strahlen aus der Mitte, verzweigen sich zweimal
  const [zx, zy] = feldXY(BLATT.ZWEIG), zm = [zx + 128, zy + 128] as const;
  const zweig = (x: number, y: number, w: number, l: number, d: number) => {
    const x2 = x + Math.cos(w) * l, y2 = y + Math.sin(w) * l;
    if (Math.hypot(x2 - zm[0], y2 - zm[1]) > 106) return;
    strich(x, y, x2, y2, Math.max(0.9, d), 235);
    if (d <= 0.7) return;
    for (let i = 0; i < 2 + Math.floor(z() * 2); i++) zweig(x + (x2 - x) * (0.5 + z() * 0.5), y + (y2 - y) * (0.5 + z() * 0.5), w + (z() - 0.5) * 1.3, l * (0.5 + z() * 0.2), d * 0.6);
  };
  for (let k = 0; k < 6; k++) zweig(zm[0] + (z() - 0.5) * 10, zm[1] + (z() - 0.5) * 10, (k / 6) * Math.PI * 2 + z() * 0.6, 44, 3);
}

/** Mipmaps selbst: Farbe nach Deckung gewichtet, Deckung je Feld wie in Stufe 0 (Alpha-Test 0,4 lässt lichte Büschel sonst verschwinden) */
function mipKette(b0: ImageData): ImageData[] {
  const kette = [b0], SCHWELLE = 0.4 * 255;
  const felder = [0, 1, 2, 3, 4, 5].map((f) => { const [x, y] = feldXY(f); return [x, y, FELD, FELD]; });
  const deckung = (d: Uint8ClampedArray, w: number, [x, y, fw, fh]: number[], k: number, faktor = 1) => {
    let n = 0, t = 0; for (let j = y >> k; j < (y + fh) >> k; j++) for (let i = x >> k; i < (x + fw) >> k; i++) { t++; if (d[(j * w + i) * 4 + 3] * faktor >= SCHWELLE) n++; }
    return t ? n / t : 0;
  };
  const ziel = felder.map((f) => deckung(b0.data, b0.width, f, 0));
  // durchsichtige Punkte bekommen ein mittleres Grau statt Schwarz, sonst färbt die lineare Filterung die Blattränder dunkel
  for (let i = 0; i < b0.data.length; i += 4) if (b0.data[i + 3] === 0) b0.data[i] = b0.data[i + 1] = b0.data[i + 2] = 190;
  let a = b0, k = 0;
  while (a.width > 1 || a.height > 1) {
    k++;
    const w = Math.max(1, a.width >> 1), h = Math.max(1, a.height >> 1), d = new Uint8ClampedArray(w * h * 4), q = a.data;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let r = 0, gg = 0, bb = 0, al = 0, rr = 0, ug = 0, ub = 0, n = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const x = Math.min(a.width - 1, i * 2 + dx), y = Math.min(a.height - 1, j * 2 + dy), o = (y * a.width + x) * 4, al1 = q[o + 3];
        r += q[o] * al1; gg += q[o + 1] * al1; bb += q[o + 2] * al1; al += al1; rr += q[o]; ug += q[o + 1]; ub += q[o + 2]; n++;
      }
      const o = (j * w + i) * 4;
      if (al > 0) { d[o] = r / al; d[o + 1] = gg / al; d[o + 2] = bb / al; } else { d[o] = rr / n; d[o + 1] = ug / n; d[o + 2] = ub / n; }
      d[o + 3] = al / n;
    }
    // Deckung je Feld nachstellen (nur solange ein Feld noch mindestens 4 Punkte breit ist)
    if (FELD >> k >= 4) felder.forEach((f, fi) => {
      if (ziel[fi] <= 0) return;
      let lo = 1, hi = 6;
      for (let it = 0; it < 12; it++) { const m = (lo + hi) / 2; if (deckung(d, w, f, k, m) < ziel[fi]) lo = m; else hi = m; }
      const [x, y] = f; for (let jj = y >> k; jj < (y + FELD) >> k; jj++) for (let ii = x >> k; ii < (x + FELD) >> k; ii++) { const o = (jj * w + ii) * 4 + 3; d[o] = Math.min(255, d[o] * hi); }
    });
    a = new ImageData(d, w, h); kette.push(a);
  }
  return kette;
}

let atlasBild: THREE.Texture | null = null;
export function blattAtlas(): THREE.Texture {
  if (atlasBild) return atlasBild;
  const c = document.createElement('canvas'); c.width = ATLAS_B; c.height = ATLAS_H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  blattBilder(g);
  const kette = mipKette(g.getImageData(0, 0, ATLAS_B, ATLAS_H));
  const t = new THREE.Texture(kette[0] as unknown as HTMLImageElement);
  t.mipmaps = kette; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  atlasBild = t;
  return t;
}

/**
 * Karten einer Krone ins Feld ihrer Art legen und je Ecke aBlatt setzen: x = Zufall je Karte (lichter: Karten über der Dichte fallen weg),
 * y = Lage um den Stamm (0…1, Sektor – „teilweise kahl“ trifft eine Seite, nicht gleichmäßig), z = Teil (0 immer, 1/2 nur bei passender Instanz).
 * Karten erkennt man an u ≥ 0,25 (Äste und Stamm liegen auf dem deckenden Fleck bei 0,12), je sechs Ecken eine Karte.
 */
function inAtlas(g: THREE.BufferGeometry, feld: number, teil: number, seed: number): THREE.BufferGeometry {
  let s = seed * 7 + 3; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const uv = g.attributes.uv as THREE.BufferAttribute, pos = g.attributes.position, n = uv.count, blatt = new Float32Array(n * 3);
  let karte = -1, zufall = 0, sektor = 0;
  for (let i = 0; i < n; i++) {
    const u = uv.getX(i);
    if (u < 0.25) { blatt.set([-1, 0, teil], i * 3); continue; }
    if (karte < 0 || (i - karte) % 6 === 0) {
      if (karte < 0) karte = i;
      let mx = 0, mz = 0; for (let k = 0; k < 6 && i + k < n; k++) { mx += pos.getX(i + k); mz += pos.getZ(i + k); }
      zufall = z(); sektor = ((Math.atan2(mz, mx) / (Math.PI * 2) + 1) % 1) * 0.8 + z() * 0.2;
    }
    const [au, av] = feldUV(feld, (u - 0.3) / 0.7, uv.getY(i)); uv.setXY(i, au, av);
    blatt.set([zufall, sektor, teil], i * 3);
  }
  g.setAttribute('aBlatt', new THREE.BufferAttribute(blatt, 3));
  return g;
}

/**
 * Jungbaum am Pfahl (Rote Straße, Foto strasse_rote.jpg): dünne Leittriebe, wenige kleine Büschel, Dreibock aus drei Pfählen
 * mit Querlatten. Gebaut in echten Metern und auf die Instanzgröße JUNG zurückgerechnet (Stamm ist der gemeinsame, gestauchte Stamm).
 */
const JUNG = { breit: 0.32, hoch: 0.55 } as const;
function jungKrone(detail: number): THREE.BufferGeometry {
  let s = 977; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const teile: THREE.BufferGeometry[] = [], farbe: number[][] = [];
  const v = (x: number, y: number, zz: number) => new THREE.Vector3(x / JUNG.breit, y / JUNG.hoch, zz / JUNG.breit);
  const seiten = detail > 0 ? 5 : 3, oben = new THREE.Vector3(0, 1, 0);
  const holz = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, f: number[]) => {
    const d = b.clone().sub(a), l = d.length(), cg = new THREE.CylinderGeometry(r1, r0, l, seiten, 1, true);
    cg.translate(0, l / 2, 0); cg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(oben, d.normalize())); cg.translate(a.x, a.y, a.z);
    const ng = cg.toNonIndexed(), uv = ng.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.12, 0.5);
    teile.push(ng); farbe.push(f);
  };
  // Dreibock: drei Pfähle 2,0 m, 0,4 m vom Stamm, oben und unten verlattet (Radien in echten Metern, quer gestaucht)
  const pfahl = [0.38, 0.27, 0.12], latte = [0.46, 0.36, 0.2];
  const p = [0, 1, 2].map((k) => { const w = k * 2.094 + 0.4; return [Math.cos(w) * 0.42, Math.sin(w) * 0.42]; });
  for (const [x, zz] of p) holz(v(x, 0, zz), v(x, 2.0, zz), 0.045 / JUNG.breit, 0.04 / JUNG.breit, pfahl);
  if (detail > 0) for (const h of [1.75, 0.35]) for (let k = 0; k < 3; k++) { const [x1, z1] = p[k], [x2, z2] = p[(k + 1) % 3]; holz(v(x1, h, z1), v(x2, h, z2), 0.025 / JUNG.breit, 0.025 / JUNG.breit, latte); }
  // Leittrieb und sechs dünne Äste ab 2,2 m, Spitzen tragen kleine Büschel
  const astF = [0.12, 0.09, 0.065], spitzen: THREE.Vector3[] = [];
  holz(v(0, 2.6, 0), v(0.05, 4.3, 0.03), 0.035 / JUNG.breit, 0.012 / JUNG.breit, astF); spitzen.push(v(0.05, 4.3, 0.03));
  for (let k = 0; k < (detail > 0 ? 7 : 4); k++) {
    const w = k * 2.4 + z() * 0.5, y0 = 2.2 + k * 0.22, l = 0.9 + z() * 0.6, neig = 0.7 + z() * 0.3;
    const a = v(0, y0, 0), e = [Math.cos(w) * l * neig, y0 + l * 0.75, Math.sin(w) * l * neig] as const;
    holz(a, v(...e), 0.022 / JUNG.breit, 0.008 / JUNG.breit, astF); spitzen.push(v(...e));
  }
  // Büschel: je Spitze zwei kleine gekreuzte Karten (0,7 m), dazu zwei auf halber Asthöhe
  for (const sp of spitzen) for (let k = 0; k < 2; k++) {
    const gr = 0.75, w = z() * Math.PI, a = new THREE.Vector3(Math.cos(w + k * 1.57), 0.3 * (z() - 0.5), Math.sin(w + k * 1.57)).normalize(), b = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Vector3(sp.x * JUNG.breit, sp.y * JUNG.hoch, sp.z * JUNG.breit);
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([uu, vv]) => { const r = c.clone().addScaledVector(a, (uu * gr) / 2).addScaledVector(b, (vv * gr) / 2); return v(r.x, r.y, r.z); });
    const kg = new THREE.BufferGeometry();
    kg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...q[0].toArray(), ...q[1].toArray(), ...q[2].toArray(), ...q[0].toArray(), ...q[2].toArray(), ...q[3].toArray()]), 3));
    kg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(18).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    kg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.3, 0, 1, 0, 1, 1, 0.3, 0, 1, 1, 0.3, 1]), 2));
    teile.push(kg); farbe.push([0.42, 0.58, 0.16]);
  }
  const g = mergeGeometries(teile)!, f = new Float32Array(g.attributes.position.count * 3);
  let o = 0; teile.forEach((t, i) => { for (let k = 0; k < t.attributes.position.count; k++) f.set(farbe[i], (o + k) * 3); o += t.attributes.position.count; });
  g.setAttribute('color', new THREE.BufferAttribute(f, 3));
  return g;
}

/*
 * Ohne Pflege (Zombie-Apokalypse): rund jeder zwölfte Straßenbaum ist halb kahl oder ganz abgestorben. Fest am Standort (Ortshash),
 * damit alle Mitspieler denselben Baum sehen. Nicht in Parks und Gruppen, nicht an Foto-Bäumen und nicht vor Wahrzeichen und an Foto-Orten.
 */
const SCHUTZ: [number, number, number][] = [
  [-150, 490, 60], // Markt, Altes Rathaus, Gänseliesel (marktplatz.jpg, rathaus.jpg, markt_gaenseliesel.jpg)
  [-135, 650, 50], // Weender Straße bis Nabel (weender.jpg)
  [-232, 525, 50], // Johanniskirche und -kirchhof (johannis_weit.jpg, johannis_tuerme.jpg)
  [-100, 735, 50], // St. Jacobi (jacobi.jpg)
  [60, 605, 55], // Wilhelmsplatz, Aula (aula.jpg)
  [-49.5, 367.1, 35], // Lange-Geismar-Straße, Amberbaum (strasse_langegeismar.jpg)
  [90, 531, 35], // Rote Straße, Jungbäume (strasse_rote.jpg)
  [-75, 560, 45], // Barfüßerstraße, Junkernschänke (strasse_barfuesser.jpg, junkernschaenke.jpg)
  [-710, -176, 35], // Brauweg 23 (brauweg23_front.jpg, brauweg23_garage.jpg)
  [-735, 880, 90], // Bahnhof (bahnhof.jpg, bahnhof_front.jpg)
  [200, 880, 60], // Deutsches Theater, Theaterplatz
  [290, 570, 50], // St. Albani
];
export function baumZustand(x: number, y: number): 'gesund' | 'halbkahl' | 'tot' {
  if (SCHUTZ.some(([sx, sy, r]) => Math.hypot(x - sx, y - sy) < r)) return 'gesund';
  const h = Math.abs(Math.sin(x * 1.731 + y * 0.643) * 24133.7) % 1;
  return h < 1 / 24 ? 'tot' : h < 1 / 12 ? 'halbkahl' : 'gesund';
}

/** Einzelbäume nach Foto: Lage (auf 1 m), Form, Größe quer/hoch, Dichte des Laubs */
export const EINZELN: { x: number; y: number; form?: number; breit: number; hoch: number; dichte: number }[] = [
  // Baum hinter dem Nabel (weender.jpg): hoch und licht, Krone über den Traufen der Weender Straße
  { x: -136.3, y: 664.14, form: 1, breit: 1.15, hoch: 1.55, dichte: 0.55 },
  // St. Jacobi (jacobi.jpg): zwei Linden vor der Westfront, in den Stadtdaten je doppelt (1–2 m auseinander) – zusammen eine lichte Krone
  { x: -131.15, y: 733.22, form: 1, breit: 1.25, hoch: 1.5, dichte: 0.36 },
  { x: -131.72, y: 732.21, form: 1, breit: 0.85, hoch: 1.5, dichte: 0.28 },
  { x: -129.26, y: 720.44, form: 1, breit: 1.25, hoch: 1.5, dichte: 0.36 },
  { x: -130.82, y: 721.22, form: 1, breit: 0.85, hoch: 1.5, dichte: 0.28 },
  // St. Johannis (johannis_weit.jpg): Nordseite mit hohen Stämmen und lichten Kronen bis über die Traufe, dazu die Linde am Chor
  { x: -246, y: 530.5, form: 0, breit: 1.45, hoch: 1.9, dichte: 0.42 },
  { x: -214, y: 531.5, form: 0, breit: 1.5, hoch: 1.8, dichte: 0.45 },
  { x: -203.03, y: 499.28, form: 0, breit: 1.1, hoch: 1.5, dichte: 0.42 },
  // Aula am Wilhelmsplatz (aula.jpg): Platanen mit hohem Kronenansatz, Himmel und Flügel scheinen durch
  { x: 47.66, y: 600.75, form: 0, breit: 1.05, hoch: 1.35, dichte: 0.36 },
  { x: 45, y: 613, form: 2, breit: 1.2, hoch: 1.25, dichte: 0.5 },
  { x: 68.8, y: 586.5, form: 0, breit: 1.25, hoch: 1.6, dichte: 0.36 },
  { x: 76.89, y: 588.8, form: 0, breit: 1, hoch: 1.15, dichte: 0.4 },
  { x: 65.65, y: 583.91, form: 0, breit: 1, hoch: 1.25, dichte: 0.36 },
];

/** Kahler Winterbaum: Äste in drei Ordnungen als dünne, sich verjüngende Zylinder (Rinde graubraun), an den Spitzen Reisig-Karten */
// form: 0 rund (Linde), 1 schlank-säulig (Hainbuche/Säulenahorn), 2 breit ausladend (Platane/Kastanie)
/** Nadelbaum (Fichte/Tanne, 13.12.): Kegel aus hängenden Zweigkarten in Etagen bis ~12,5 m, Mittelstamm bis zur Spitze; Winter wie Sommer */
function nadelKrone(seed: number, detail = 3): THREE.BufferGeometry {
  let s = seed; const zufall = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const teile: THREE.BufferGeometry[] = [];
  const stamm = new THREE.CylinderGeometry(0.06, 0.2, 8, detail > 0 ? 5 : 3, 1, true); stamm.translate(0, 8.6, 0);
  const sn = stamm.toNonIndexed(); const suv = sn.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < suv.count; i++) suv.setXY(i, 0.12, 0.5);
  teile.push(sn);
  const stammEcken = sn.attributes.position.count;
  const unten = 1.6, spitze = 12.6, etagen = detail > 0 ? 11 : 6;
  for (let e = 0; e < etagen; e++) {
    const y = unten + (spitze - unten) * (e / etagen) + zufall() * 0.3;
    const r = 3.0 * Math.pow(1 - (y - unten) / (spitze - unten), 0.9) + 0.35;
    const n = detail > 0 ? 7 : 4, w0 = zufall() * 6.28;
    for (let k = 0; k < n; k++) {
      const w = w0 + (k / n) * Math.PI * 2 + (zufall() - 0.5) * 0.4;
      const dx = Math.cos(w), dz = Math.sin(w), qx = -dz, qz = dx;
      const breit = (0.9 + r * 0.35) * (detail > 0 ? 1 : 1.5), haengen = 0.35 + r * 0.18;
      // innen am Stamm, außen hängend: Karte von der Achse bis r, nach außen abfallend
      const a = new THREE.Vector3(dx * 0.1, y + 0.15, dz * 0.1), b = new THREE.Vector3(dx * r, y - haengen, dz * r);
      const p = [a.clone().addScaledVector(new THREE.Vector3(qx, 0, qz), -breit * 0.25), a.clone().addScaledVector(new THREE.Vector3(qx, 0, qz), breit * 0.25),
        b.clone().addScaledVector(new THREE.Vector3(qx, 0, qz), breit / 2), b.clone().addScaledVector(new THREE.Vector3(qx, 0, qz), -breit / 2)];
      const pos = new Float32Array([...p[0].toArray(), ...p[1].toArray(), ...p[2].toArray(), ...p[0].toArray(), ...p[2].toArray(), ...p[3].toArray()]);
      const kg = new THREE.BufferGeometry();
      kg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const nv = new THREE.Vector3(dx * 0.55, 0.8, dz * 0.55).normalize(), nor = new Float32Array(18); for (let i = 0; i < 6; i++) nor.set(nv.toArray(), i * 3);
      kg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      kg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.3, 0, 1, 0, 1, 1, 0.3, 0, 1, 1, 0.3, 1]), 2));
      teile.push(kg);
    }
  }
  const g = mergeGeometries(teile)!;
  const farben = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) {
    if (i < stammEcken) { farben.set([0.11, 0.08, 0.06], i * 3); continue; }
    const t = 0.75 + zufall() * 0.3; farben.set([0.09 * t, 0.2 * t, 0.12 * t], i * 3); // dunkles Blaugrün
  }
  g.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  return g;
}

function kahleKrone(seed: number, detail = 3, laub = false, form = 0): THREE.BufferGeometry {
  if (form === 3) return nadelKrone(seed, detail);
  const teile: THREE.BufferGeometry[] = [];
  const spitzen: [THREE.Vector3, THREE.Vector3, number][] = [];
  const zweige: THREE.Vector3[] = [];
  let s = seed;
  const zufall = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const seiten = detail > 0 ? 5 : 3;
  const oben = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), q = new THREE.Quaternion();
  const ast = (von: THREE.Vector3, richtung: THREE.Vector3, laenge: number, r: number, ordnung: number) => {
    const g = new THREE.CylinderGeometry(r * 0.6, r, laenge, seiten, 1, true);
    g.translate(0, laenge / 2, 0);
    q.setFromUnitVectors(oben, richtung);
    g.applyQuaternion(q); g.translate(von.x, von.y, von.z);
    const ng = g.index ? g.toNonIndexed() : g;
    const uv = ng.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.12, 0.5); // deckender Streifen der Zweigtextur
    teile.push(ng);
    if (ordnung === 2) zweige.push(von.clone().addScaledVector(richtung, laenge * 0.8));
    if (ordnung >= (detail > 0 ? 3 : 2)) { spitzen.push([von.clone().addScaledVector(richtung, laenge), richtung.clone(), laenge]); return; }
    const n = ordnung === 0 ? 3 : 2 + Math.floor(zufall() * 2);
    for (let i = 0; i < n; i++) {
      const t = 0.45 + zufall() * 0.5;
      const start = von.clone().addScaledVector(richtung, laenge * t);
      const w = zufall() * Math.PI * 2, neig = form === 1 ? 0.3 + zufall() * 0.3 : form === 2 ? 0.85 + zufall() * 0.7 : 0.55 + zufall() * 0.6;
      v.set(Math.cos(w) * neig, 1, Math.sin(w) * neig).normalize();
      const neu = richtung.clone().multiplyScalar(0.7).add(v).normalize();
      ast(start, neu, laenge * (form === 1 ? 0.45 + zufall() * 0.15 : 0.5 + zufall() * 0.2), r * 0.55, ordnung + 1);
    }
  };
  if (form === 5) { // Amberbaum (Foto strasse_langegeismar.jpg): durchgehender Mitteltrieb bis 12 m, Seitenäste nach oben kürzer, lockerer Kegel
    ast(new THREE.Vector3(0, 4.9, 0), oben.clone(), 7, 0.15, 9);
    const lagen = detail > 0 ? 17 : 8;
    for (let k = 0; k < lagen; k++) {
      const t = k / (lagen - 1), y = 3.4 + t * 7.6, w = k * 2.4 + zufall() * 0.5, lang = (2.5 * (1 - t) + 0.55) * (0.75 + zufall() * 0.4);
      ast(new THREE.Vector3(0, y, 0), new THREE.Vector3(Math.cos(w), 0.45 + zufall() * 0.4, Math.sin(w)).normalize(), lang, 0.07 * (1 - t * 0.6), detail > 0 ? 2 : 9);
    }
    return laubKrone(teile, spitzen, zweige, detail, zufall, 0.62);
  }
  // vier bis fünf Hauptäste ab 2,8–4 m
  const haupt = 4 + Math.floor(zufall() * 2);
  for (let k = 0; k < haupt; k++) {
    const w = (k / haupt) * Math.PI * 2 + zufall() * 0.6;
    const neig = form === 1 ? 0.22 + zufall() * 0.2 : form === 2 ? 1.2 + zufall() * 0.6 : 0.7 + zufall() * 0.5;
    const von = new THREE.Vector3(0, (form === 2 ? 2.4 : 2.8) + zufall() * 1.4, 0);
    const lang = (3.4 + zufall() * 1.6) * (form === 1 ? 1.3 : form === 2 ? 1.15 : 1);
    ast(von, new THREE.Vector3(Math.cos(w) * neig, 1, Math.sin(w) * neig).normalize(), lang, 0.17, 1);
  }
  ast(new THREE.Vector3(0, 4.9, 0), new THREE.Vector3(0.05, 1, 0).normalize(), 3.8, 0.17, 1); // setzt im Stamm an (endet bei 5,2 m), sonst Lücke
  if (laub) return laubKrone(teile, spitzen, zweige, detail, zufall);
  // Reisig: je Spitze zwei gekreuzte Karten entlang der Astrichtung
  const astEcken = teile.reduce((n, t) => n + t.attributes.position.count, 0);
  const gross = detail > 0 ? 1.0 : 1.5;
  for (const [ende, dir] of spitzen) {
    const quer1 = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0.3).normalize()).normalize();
    const quer2 = new THREE.Vector3().crossVectors(dir, quer1).normalize();
    for (const quer of [quer1, quer2]) {
      const lang = 1.9 * gross, breit = 1.7 * gross;
      const a = ende.clone().addScaledVector(dir, -0.45 * gross), b = ende.clone().addScaledVector(dir, lang - 0.45 * gross);
      const p = [a.clone().addScaledVector(quer, -breit / 2), a.clone().addScaledVector(quer, breit / 2), b.clone().addScaledVector(quer, breit / 2), b.clone().addScaledVector(quer, -breit / 2)];
      const pos = new Float32Array([...p[0].toArray(), ...p[1].toArray(), ...p[2].toArray(), ...p[0].toArray(), ...p[2].toArray(), ...p[3].toArray()]);
      const uvs = new Float32Array([0.3, 0, 1, 0, 1, 1, 0.3, 0, 1, 1, 0.3, 1]);
      const n = new THREE.Vector3(0, 1, 0); // Reisig hell wie von oben beleuchtet, beidseitig gleich (siehe kroneM)
      const nor = new Float32Array(18); for (let i = 0; i < 6; i++) nor.set(n.toArray(), i * 3);
      const kg = new THREE.BufferGeometry();
      kg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      kg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      kg.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      teile.push(kg);
    }
  }
  const g = mergeGeometries(teile)!;
  const farben = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) {
    const t = (0.8 + zufall() * 0.25) * (i < astEcken ? 1 : 0.42); // Reisig dunkler: Karten fangen sonst volles Licht
    farben.set([0.26 * t, 0.235 * t, 0.21 * t], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  return g;
}

/**
 * Sommerkrone auf dem Astgerüst: dunkle Füllkörper an den Zweigen geben Dichte, darüber Blattbüschel-Karten
 * (drei Lagen je Spitze). Normalen von der Kronenmitte weg: oben hell, unten im Schatten wie echtes Laub.
 */
function laubKrone(teile: THREE.BufferGeometry[], spitzen: [THREE.Vector3, THREE.Vector3, number][], zweige: THREE.Vector3[], detail: number, zufall: () => number, skala = 1): THREE.BufferGeometry {
  const astEcken = teile.reduce((n, t) => n + t.attributes.position.count, 0);
  const mitte = new THREE.Vector3();
  for (const [e] of spitzen) mitte.add(e);
  mitte.divideScalar(spitzen.length || 1); mitte.y -= 0.8;
  const fern = detail === 0;
  // Keine geschlossenen Füllkörper mehr (wirkten von unten wie flache Scheiben): Dichte nur aus Blattbüscheln,
  // an den Spitzen und als Wolke um die Zweige verteilt, jede Karte zufällig gedreht
  const gross = (fern ? 2.4 : 1.0) * skala; // fern: wenige, aber große Büschel, sonst wirken die Kronen am Horizont wie Palmen
  const achsen = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const buesche: THREE.Vector3[] = [];
  for (const [e, d] of spitzen) buesche.push(e.clone().addScaledVector(d, 0.35));
  const wolke = fern ? 1 : 3; // 23.12.: lichter (vorher 4 Büschel je Zweig)
  for (const p of zweige) for (let k = 0; k < wolke; k++) {
    const w = zufall() * Math.PI * 2, r = (fern ? 1.2 + zufall() * 1.2 : 0.6 + zufall() * 1.3) * skala;
    buesche.push(p.clone().add(new THREE.Vector3(Math.cos(w) * r, (zufall() - 0.3) * 1.4, Math.sin(w) * r)));
  }
  for (const zentrum of buesche) {
    const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(zufall() * 3, zufall() * 3, zufall() * 3));
    const lagen = fern ? 2 : 3;
    for (let k = 0; k < lagen; k++) {
      const a = achsen[k].clone().applyQuaternion(rot), b = achsen[(k + 1) % 3].clone().applyQuaternion(rot);
      const gr = (2.5 + zufall() * 0.9) * gross;
      const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => zentrum.clone().addScaledVector(a, (u * gr) / 2).addScaledVector(b, (v * gr) / 2));
      const pos = new Float32Array([...p[0].toArray(), ...p[1].toArray(), ...p[2].toArray(), ...p[0].toArray(), ...p[2].toArray(), ...p[3].toArray()]);
      const uvs = new Float32Array([0.3, 0, 1, 0, 1, 1, 0.3, 0, 1, 1, 0.3, 1]);
      const kg = new THREE.BufferGeometry();
      kg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      kg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(18), 3));
      kg.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      teile.push(kg);
    }
  }
  const g = mergeGeometries(teile)!;
  const pos = g.attributes.position, nor = g.attributes.normal as THREE.BufferAttribute;
  const farben = new Float32Array(pos.count * 3);
  // Baumton: von sattem zu gelblichem Grün
  const ton = zufall();
  const blatt = [0.25 + ton * 0.1, 0.4 + ton * 0.05, 0.1 + ton * 0.02];
  for (let i = 0; i < pos.count; i++) {
    // Äste dunkel wie der Stamm (hellgraue Äste wirkten unter der Krone wie Kunststoff)
    if (i < astEcken) { const t = 0.8 + zufall() * 0.3; farben.set([0.105 * t, 0.094 * t, 0.08 * t], i * 3); continue; }
    // Normale halb von der Kronenmitte weg, halb nach oben: Unterseite bleibt grün statt fast schwarz (durchscheinendes Laub)
    const x = pos.getX(i) - mitte.x, y = pos.getY(i) - mitte.y, zz = pos.getZ(i) - mitte.z, l = Math.hypot(x, y, zz) || 1;
    const nx = (x / l) * 0.6, ny = (y / l) * 0.6 + 0.4, nz = (zz / l) * 0.6, nl = Math.hypot(nx, ny, nz) || 1;
    nor.setXYZ(i, nx / nl, ny / nl, nz / nl);
    const t = (0.95 + zufall() * 0.35) * (0.9 + 0.12 * Math.min(1, Math.max(-1, y / 4)));
    farben.set([blatt[0] * t, blatt[1] * t, blatt[2] * t], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  return g;
}

/**
 * Vertex-Teil der Sommerkronen (Farbe und Schatten): Karten über der Dichte des Baums fallen weg (lichter), auf der kahlen Seite
 * zeigt gut die Hälfte der Karten dürres Reisig aus dem Zweigfeld, der Rest fällt weg; Teile 1/2 nur bei passender Instanz.
 * Weggefallene Ecken liegen alle im Ursprung: Dreieck ohne Fläche, kein Pixel.
 */
function baumVertex(v: string): string {
  return v.replace('#include <common>', '#include <common>\nattribute vec3 aBlatt;\nattribute vec3 aLaub;\nvarying float vDuerr;')
    .replace('#include <uv_vertex>', `#include <uv_vertex>
  float baumWeg = 0.0; vDuerr = 0.0;
  if (aBlatt.z > 0.5 && abs(aBlatt.z - aLaub.z) > 0.5) baumWeg = 1.0;
  else if (aBlatt.x >= 0.0) {
    if (aBlatt.x >= aLaub.x) baumWeg = 1.0;
    else if (aBlatt.y < aLaub.y) {
      if (fract(aBlatt.x * 7.31) < 0.55) { vDuerr = 1.0; vMapUv = vec2(0.25 + fract(vMapUv.x * 4.0) * 0.25, fract(vMapUv.y * 2.0) * 0.5); }
      else baumWeg = 1.0;
    }
  }`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (baumWeg > 0.5) transformed = vec3(0.0);');
}

/**
 * Bäume mit zwei Stufen: nah die volle Krone mit Schatten, fern eine grobe Krone ohne Schatten,
 * außerhalb der Sichtweite gar nicht. aktualisieren() sortiert neu, wenn man sich bewegt hat.
 */
export class Baeume {
  readonly gruppe = new THREE.Group();
  private stufen: { stamm: THREE.InstancedMesh; kronen: THREE.InstancedMesh[] }[] = [];
  private matrizen: THREE.Matrix4[] = [];
  private sorte: number[] = [];
  private toene: THREE.Color[] = [];
  private stammFarbe: THREE.Color[] = [];
  /** je Baum: Dichte des Laubs, Anteil kahler Seite (über 1 = abgestorben), Teil der Krone (0 alle, 1 Amberbaum, 2 Jungbaum) */
  private laub: number[] = [];
  private lx = 1e9; private ly = 1e9;

  constructor(private punkte: ([number, number] | [number, number, number] | [number, number, number, number])[], hoehe: (x: number, y: number) => number, schatten: boolean, private nah = 90, private weit = 900, winter = false) {
    // Stammfarbe je Baum über Instanzfarbe (Birken weiß), Grundfarbe deshalb weiß
    const stammM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    rindeEinlegen(stammM);
    const stammBraun = new THREE.Color(winter ? 0x5a554e : 0x6b6258), stammBirke = new THREE.Color(0xcfcac0);
    const kroneM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, map: winter ? zweigTextur() : blattAtlas(), alphaTest: 0.4 });
    // Karten beidseitig: Rückseiten nicht umdrehen, sonst ist eine Seite schwarz
    kroneM.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
      if (!winter) { sh.vertexShader = baumVertex(sh.vertexShader); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDuerr;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nif (vDuerr > 0.5) diffuseColor.rgb = vec3(0.2, 0.175, 0.15);'); }
    };
    if (!winter) kroneM.customProgramCacheKey = () => 'baumkrone';
    // Schatten der Kronen mit denselben Regeln (kahle Karten werfen keinen Laubschatten)
    const tiefeM = winter ? undefined : new THREE.MeshDepthMaterial({ map: blattAtlas(), alphaTest: 0.4, side: THREE.DoubleSide });
    if (tiefeM) { tiefeM.onBeforeCompile = (sh) => { sh.vertexShader = baumVertex(sh.vertexShader); }; tiefeM.customProgramCacheKey = () => 'baumtiefe'; }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    // Nachbarn je Baum (Raster 18 m) – trennt Park-/Waldgruppen von Straßenreihen
    const raster = new Map<string, number[]>();
    punkte.forEach(([x, y], i) => { const k = Math.floor(x / 18) + ',' + Math.floor(y / 18); (raster.get(k) ?? raster.set(k, []).get(k)!).push(i); });
    const dicht = punkte.map(([x, y]) => { let c = 0; const i0 = Math.floor(x / 18), j0 = Math.floor(y / 18);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of raster.get((i0 + a) + ',' + (j0 + b)) ?? []) { const [ox, oy] = punkte[o]; const d = Math.hypot(ox - x, oy - y); if (d > 0 && d < 18) c++; }
      return c; });
    punkte.forEach(([x, y, faktor, fest], n) => { // fest: Baumform aus dem Foto (5 = Amberbaum), dann ist faktor die genaue Größe
      const h = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const z = Math.abs(h);
      const groesse = fest ? faktor ?? 1 : (0.75 + z * 0.55) * (faktor ?? 1); // Faktor: alte Platzbäume aus Luftbild/Foto
      const einzeln = EINZELN.find((b) => Math.abs(b.x - x) < 1 && Math.abs(b.y - y) < 1);
      const jung = !fest && faktor !== undefined && faktor < 0.5; // frisch gepflanzt am Pfahl (Rote Straße)
      e.set((z - 0.5) * 0.06, z * 6.28, 0);
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, hoehe(x, y) - 0.1, -y), q, jung ? new THREE.Vector3(JUNG.breit, JUNG.hoch, JUNG.breit)
        : einzeln ? new THREE.Vector3(einzeln.breit, einzeln.hoch, einzeln.breit) : new THREE.Vector3(groesse, groesse * (0.9 + z * 0.2), groesse));
      this.matrizen.push(m.clone());
      // Art je 50-m-Feld (Alleen einheitlich), alte Platzbäume breit ausladend
      const feld = Math.abs(Math.sin(Math.floor(x / 50) * 7.13 + Math.floor(y / 50) * 3.71) * 1000) % 1;
      // 13.12. (Robin: Parks „sehr low“): je Art zwei Kronen (Index form*2+Variante) und eigener Laubton je Baum –
      // vorher waren alle Bäume einer Art deckungsgleich und gleich grün
      // Nadelbäume nur in dichten Gruppen (Park/Wald, ≥ 6 Nachbarn in 18 m), nie in Alleen; dort jedes dritte 50-m-Feld
      const birke = !fest && !(faktor && faktor > 1.2) && Math.abs(Math.sin(x * 0.917 + y * 0.311) * 5531) % 1 < 0.1; // jede zehnte, einzeln gestreut
      const form = fest ?? einzeln?.form ?? (birke ? 4 : faktor && faktor > 1.2 ? 2 : dicht[n] >= 6 && feld > 0.66 ? 3 : feld < 0.5 ? 0 : feld < 0.75 ? 1 : 2);
      this.stammFarbe.push(birke ? stammBirke : stammBraun);
      const v = Math.abs(Math.sin(x * 3.17 + y * 9.71) * 9973) % 1;
      // Amberbaum und Jungbäume teilen sich Krone 10 (zwei Teile, je Instanz einer sichtbar) – kein zusätzlicher Zeichenaufruf
      this.sorte.push(form === 5 || jung ? 10 : form * 2 + (v < 0.5 ? 0 : 1));
      const zustand = fest || faktor !== undefined || einzeln || dicht[n] >= 6 ? 'gesund' : baumZustand(x, y);
      const kahl = zustand === 'tot' ? 1.01 : zustand === 'halbkahl' ? 0.35 + Math.abs(Math.sin(x * 2.9 + y * 4.1) * 613) % 1 * 0.3 : 0;
      this.laub.push(form === 5 ? 0.62 : einzeln ? einzeln.dichte : zustand === 'halbkahl' ? 0.9 : 1, kahl, form === 5 ? 1 : jung ? 2 : 0);
      const t2 = Math.abs(Math.sin(x * 5.3 + y * 1.9) * 4271) % 1, hell = 0.82 + Math.abs(Math.sin(x * 0.7 - y * 2.3) * 811) % 1 * 0.32;
      // Ton: gelbgrün (Linde/Birke) … neutral … blaugrün-dunkel (Eiche/Buche); im Winter nur Helligkeit
      const ton = winter ? new THREE.Color(hell, hell, hell)
        : zustand === 'tot' ? new THREE.Color(0.85, 0.82, 0.78) // abgestorben: graues Holz
        : jung ? new THREE.Color(1.05, 1.08, 0.95)
        : form === 5 ? new THREE.Color().setRGB(1.35, 1.5, 0.6) // Amberbaum im Frühsommer: helles Gelbgrün (23.12.: heller, Foto)
        : form === 4 ? new THREE.Color().setRGB(hell * 1.25, hell * 1.12, hell * 0.62) // Birke: helles Gelbgrün
        : new THREE.Color().setRGB(hell * (0.92 + t2 * 0.22), hell * (1.02 - t2 * 0.04), hell * (0.78 + (1 - t2) * 0.3));
      this.toene.push(ton);
    });
    for (const [detail, stammSeiten, mitSchatten] of [[3, 7, schatten], [0, 4, false]] as const) {
      const stammG = stammForm(stammSeiten, detail > 0);
      imLaternenlicht(stammM); imLaternenlicht(kroneM);
      const stamm = new THREE.InstancedMesh(stammG, stammM, punkte.length);
      stamm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(punkte.length * 3).fill(1), 3);
      stamm.castShadow = mitSchatten; stamm.count = 0;
      const kronen = [11, 53, 23, 71, 37, 89, 41, 97, 61, 83, 29, 67].map((seed, i) => {
        // Form 4 = Birke: schlankes Gerüst (wie 1), eigene Kronen
        const form = i >> 1;
        let g = kahleKrone(seed, detail, !winter, form === 4 ? 1 : form);
        if (!winter) {
          g = inAtlas(g, [BLATT.LINDE, BLATT.AHORN, BLATT.AHORN, BLATT.NADEL, BLATT.BIRKE, BLATT.AMBER][form], form === 5 ? 1 : 0, seed);
          if (i === 10) g = mergeGeometries([g, inAtlas(jungKrone(detail), BLATT.AMBER, 2, seed + 1)])!;
          g.setAttribute('aLaub', new THREE.InstancedBufferAttribute(new Float32Array(punkte.length * 3), 3));
        }
        const im = new THREE.InstancedMesh(g, kroneM, punkte.length);
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(punkte.length * 3).fill(1), 3);
        im.castShadow = mitSchatten; im.receiveShadow = mitSchatten; im.count = 0;
        if (tiefeM) im.customDepthMaterial = tiefeM;
        return im;
      });
      this.gruppe.add(stamm, ...kronen);
      this.stufen.push({ stamm, kronen });
    }
  }

  /** Spielerposition (x Ost, y Nord): nah/fern neu verteilen, wenn mehr als 12 m bewegt */
  aktualisieren(x: number, y: number) {
    if (Math.hypot(x - this.lx, y - this.ly) < 12) return;
    this.lx = x; this.ly = y;
    for (const st of this.stufen) { st.stamm.count = 0; for (const k of st.kronen) k.count = 0; }
    this.punkte.forEach(([px, py], i) => {
      const d = Math.hypot(px - x, py - y);
      if (d > this.weit) return;
      const st = this.stufen[d < this.nah ? 0 : 1];
      st.stamm.setColorAt(st.stamm.count, this.stammFarbe[i]);
      st.stamm.setMatrixAt(st.stamm.count++, this.matrizen[i]);
      const k = st.kronen[this.sorte[i]];
      k.setColorAt(k.count, this.toene[i]);
      const l = k.geometry.attributes.aLaub as THREE.InstancedBufferAttribute | undefined;
      if (l) l.setXYZ(k.count, this.laub[i * 3], this.laub[i * 3 + 1], this.laub[i * 3 + 2]);
      k.setMatrixAt(k.count++, this.matrizen[i]);
    });
    for (const st of this.stufen) for (const im of [st.stamm, ...st.kronen]) {
      if (!im.count) continue;
      // 21.12.: nur die belegten Plätze hochladen (0,2 statt 8,7 MB je Umsortieren)
      const c = im.instanceColor!;
      im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, im.count * 16); im.instanceMatrix.needsUpdate = true;
      c.clearUpdateRanges(); c.addUpdateRange(0, im.count * 3); c.needsUpdate = true; im.computeBoundingSphere();
      const l = im.geometry.attributes.aLaub as THREE.InstancedBufferAttribute | undefined;
      if (l) { l.clearUpdateRanges(); l.addUpdateRange(0, im.count * 3); l.needsUpdate = true; }
    }
  }
}
