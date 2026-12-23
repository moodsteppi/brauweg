// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/rasen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Rasen in 3D: Grasbüschel nah um die Kamera und Sträucher in den Grünflächen (Robin 12.12.: „Parkanlagen sehen noch sehr low aus“).
// Beides als InstancedMesh, platziert nach der Bodenkarte (Stadt.klasseBei: 4/10 Gras). Büschel nur nah (PC 26 m, Handy 13 m) und
// mit Wind; Sträucher weiter (PC 90 m, Handy 45 m), an Wegrändern gehäuft und in Nestern, mit Schatten am PC.
// 23.12. (Tom: mehr Göttingen und Zombies): seit Wochen mäht niemand. Ungleich hoher Wuchs, vertrocknete Flecken, Disteln, Ampfer,
// Brennnesseln, Laubhaufen, Trampelpfade, Wind in Böen, die als Wellen über die Fläche laufen.
// Spielregel: das Gras versteckt niemanden. Keine Halmspitze über GRAS_HOCH; ab 4 m Abstand zur Kamera sinkt sie, ab 12 m gilt FERN_HOCH (am Hang mehr, dort schaut man steiler drauf), damit
// Liegende und Beute frei bleiben. Alles Höhere steht auf jedem Gerät am selben Fleck (HOCH_RASTER/HOCH_R gelten für alle),
// der PC bekommt nur niedriges Füllgras dazu – sonst sähe ein Handyspieler, was am PC verdeckt ist. Probe: werkzeug/proben/grassicht.cjs
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { laubTextur } from './baeume.ts';
import { KISTEN_HELL } from './kisten.ts';
import { blumenHalme, bueschelHalme, FORM_HOCH, GRAS_HOCH, halmStoff, wuchsEinbauen } from './gebuesch/gras.ts';

const GRAS = (k: number) => k === 4 || k === 10;
const h2 = (x: number, y: number) => { let h = Math.imul(Math.floor(x) | 0, 374761393) ^ Math.imul(Math.floor(y) | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const glatt = (x: number, y: number, s: number) => { // weiches Wertrauschen 0..1
  const fx = x / s, fy = y / s, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b;
};

/** Rechenhilfen, einmal angelegt */
const HILF = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), dreh: new THREE.Quaternion(), nor: new THREE.Vector3(), p: new THREE.Vector3(), sk: new THREE.Vector3(), farbe: new THREE.Color() };
const ECKEN = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
/** hoher Bewuchs: Rasterweite und Umkreis, auf allen Geräten gleich (gleiche Sicht) */
const HOCH_RASTER = 0.55, HOCH_R = 14, FUELL_R = 24;
/** Höhe der zusätzlichen Halme zwischen den Büscheln (nur PC): so niedrig, dass sie nichts verdecken, was das Handy sieht */
const NAH_HOCH = 0.08;
/** Höhe der Kräuterform nach dem Kippen der Karten */
const KRAUT_HOCH = 0.42 * Math.cos(0.66);
const weich = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Trampelpfade: Höhenlinie eines weichen Rauschens, also durchgehende gewundene Linien statt einzelner Flecken; nur in Teilen der Fläche.
 *  Liefert den Abstand zur Pfadmitte in m (9 = weit weg) und schreibt den Weg zur Mitte und die Laufrichtung nach PF. */
const PF = { dx: 0, dy: 0, tx: 1, ty: 0 };
const pfadFeld = (x: number, y: number) => glatt(x + 911, y - 377, 31) * 0.74 + glatt(x - 53, y + 208, 11) * 0.26;
function pfad(x: number, y: number): number {
  const f = pfadFeld(x, y) - 0.5;
  if (Math.abs(f) > 0.1 || glatt(x - 640, y + 90, 48) < 0.4) return 9;
  const gx = (pfadFeld(x + 0.5, y) - pfadFeld(x - 0.5, y)), gy = (pfadFeld(x, y + 0.5) - pfadFeld(x, y - 0.5)), l = Math.hypot(gx, gy);
  if (l < 0.006) return 9; // Sattel: dort liefe der Pfad zu einem breiten Klecks aus
  PF.dx = (-f * gx) / (l * l); PF.dy = (-f * gy) / (l * l); PF.tx = -gy / l; PF.ty = gx / l;
  return Math.abs(f) / l;
}
/** vertrocknete Stellen 0..1 */
const trocken = (x: number, y: number) => weich(0.54, 0.7, glatt(x + 50, y, 9) * 0.75 + glatt(x, y + 31, 2.3) * 0.25);

/** mehrere Zeichnungen nebeneinander in einer Textur (ein Material, ein Zeichenaufruf); jede zeichnet auf 128 × 128, Rand bleibt frei */
function streifen(px: number, bilder: ((g: CanvasRenderingContext2D, z: () => number) => void)[]): THREE.Texture {
  const c = document.createElement('canvas'); c.width = px * bilder.length; c.height = px;
  const g = c.getContext('2d')!;
  bilder.forEach((b, i) => {
    let s = 7 + i * 34; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.save(); g.beginPath(); g.rect(i * px + 2, 0, px - 4, px); g.clip(); g.translate(i * px, 0); g.scale(px / 128, px / 128); b(g, z); g.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const blatt = (g: CanvasRenderingContext2D, x: number, y: number, w: number, l: number, b: number, zacken = 0) => {
  g.save(); g.translate(x, y); g.rotate(w); g.beginPath(); g.moveTo(0, 0);
  if (zacken) { for (const s of [-1, 1]) for (let k = 0; k <= zacken; k++) { const t = s < 0 ? k / zacken : 1 - k / zacken, br = Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12)) * b; g.lineTo(t * l, s * br); g.lineTo((t + s * -0.06) * l, s * br * 0.4); } }
  else { g.quadraticCurveTo(l * 0.45, -b, l, 0); g.quadraticCurveTo(l * 0.45, b, 0, 0); }
  g.fill(); g.restore();
};
/** 0 Disteln, 1 Ampfer und Brennnessel; je Kartenhälfte eine Pflanze. Das Gras selbst sind Halme aus gebuesch/gras.ts */
function krautTextur(px: number): THREE.Texture {
  return streifen(px, [
    (g, z) => { for (const mx of [32, 96]) {
      const kopf = (x: number, y: number, r: number) => {
        for (let k = 0; k < 13; k++) { g.fillStyle = k & 1 ? '#b065b8' : '#8c4a9c'; blatt(g, x, y, -1.57 + (k - 6) * 0.17, r * 2.1, r * 0.3); }
        g.fillStyle = '#5d6f45'; g.beginPath(); g.ellipse(x, y + r * 0.35, r * 0.85, r, 0, 0, 6.3); g.fill();
      };
      const spitze = 26 + z() * 14, n = (z() - 0.5) * 10;
      for (let k = 0; k < 9; k++) { const t = k / 9; g.fillStyle = `rgb(${122 + z() * 40},${150 + z() * 30},${104 + z() * 24})`;
        blatt(g, mx + n * t, 124 - (124 - spitze) * t * 0.92, (k & 1 ? -0.35 - z() * 0.5 : -2.79 + z() * 0.5), 27 - t * 13, 7 - t * 2.5, 5); }
      g.strokeStyle = '#6f8257'; g.lineWidth = 3; g.beginPath(); g.moveTo(mx, 128); g.quadraticCurveTo(mx, 80, mx + n, spitze + 4); g.stroke();
      g.lineWidth = 2; for (const s of [-1, 1]) { const x = mx + s * (11 + z() * 6), y = spitze + 14 + z() * 14; g.beginPath(); g.moveTo(mx + n * 0.5, y + 24); g.quadraticCurveTo(x, y + 18, x, y); g.stroke(); kopf(x, y, 5); }
      kopf(mx + n, spitze, 6.5);
    } },
    (g, z) => {
      // Ampfer: schlanke Blätter am Boden, lockere olivbraune Samenstände
      for (let k = 0; k < 9; k++) { g.fillStyle = `rgb(${66 + z() * 40},${100 + z() * 32},${42 + z() * 16})`; blatt(g, 32, 126, -1.57 + (k - 4) * 0.3, 34 + z() * 22, 6); }
      for (const [x, h] of [[33, 104], [24, 80], [42, 90]]) {
        g.strokeStyle = '#6d6a3e'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(32, 126); g.lineTo(x, 128 - h); g.stroke();
        for (let k = 0; k < 26; k++) { const t = z(), gruen = z() * 22; g.fillStyle = `rgb(${108 + z() * 30 - gruen},${96 + z() * 18},${58 + z() * 16})`; g.beginPath(); g.ellipse(x + (32 - x) * t * 0.45 + (z() - 0.5) * (3 + t * 5), 128 - h + t * h * 0.45, 1.3 + z() * 0.9, 1.9 + z(), 0, 0, 6.3); g.fill(); }
      }
      // Brennnesseln: gezähnte Blattpaare, nach oben kleiner
      for (const [x, h] of [[96, 116], [82, 92], [111, 100]]) {
        g.strokeStyle = '#4d6636'; g.lineWidth = 2; g.beginPath(); g.moveTo(96 + (x - 96) * 0.5, 128); g.lineTo(x, 128 - h); g.stroke();
        for (let k = 0; k < 7; k++) for (const s of [-1, 1]) { const t = k / 7; g.fillStyle = `rgb(${52 + z() * 26 + t * 22},${92 + z() * 26 + t * 24},${38 + z() * 14})`; blatt(g, x + (96 + (x - 96) * 0.5 - x) * (1 - t), 128 - h * (0.16 + t * 0.84), s < 0 ? -2.75 : -0.39, 19 - t * 9, 5.5 - t * 2, 4); }
      }
    },
  ]);
}

/** Kraut: drei gekreuzte Karten, 0,7 m breit, 0,42 m hoch (Fuß bei y=0), jede in zwei Hälften, die zu entgegengesetzten Seiten um 38° kippen */
function krautForm(): THREE.BufferGeometry {
  const teile: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) for (const seite of [-1, 1]) {
    const p = new THREE.PlaneGeometry(0.35, 0.42); p.translate(0.175 * seite, 0.21, 0);
    // UV der Hälfte: linke Hälfte u 0…0,5, rechte 0,5…1
    const uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (seite > 0 ? 0.5 : 0));
    p.rotateX(0.66 * seite); p.rotateY((k * Math.PI) / 3 + 0.4 * k);
    teile.push(p);
  }
  const g = mergeGeometries(teile)!;
  // Normalen nach oben (sonst je nach Blickrichtung schwarze Karten)
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

/** Strauch: Laubkarten um eine flache Halbkugel, ~1,6 m breit, ~1,1 m hoch */
function strauchForm(): THREE.BufferGeometry {
  let s = 3; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const teile: THREE.BufferGeometry[] = [];
  const achsen = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  for (let b = 0; b < 9; b++) {
    const w = z() * Math.PI * 2, r = Math.sqrt(z()) * 0.55;
    const m = new THREE.Vector3(Math.cos(w) * r, 0.35 + z() * 0.45 - r * 0.3, Math.sin(w) * r);
    const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(z() * 3, z() * 3, z() * 3));
    for (let k = 0; k < 2; k++) {
      const a = achsen[k].clone().applyQuaternion(rot), c = achsen[(k + 1) % 3].clone().applyQuaternion(rot), gr = 0.95 + z() * 0.4;
      const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => m.clone().addScaledVector(a, (u * gr) / 2).addScaledVector(c, (v * gr) / 2));
      const pos = new Float32Array([...p[0].toArray(), ...p[1].toArray(), ...p[2].toArray(), ...p[0].toArray(), ...p[2].toArray(), ...p[3].toArray()]);
      const kg = new THREE.BufferGeometry();
      kg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      kg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.3, 0, 1, 0, 1, 1, 0.3, 0, 1, 1, 0.3, 1]), 2));
      const nor = new Float32Array(18);
      for (let i = 0; i < 6; i++) { const q = p[[0, 1, 2, 0, 2, 3][i]]; const d = new THREE.Vector3(q.x, q.y * 0.6 + 0.4, q.z).normalize(); nor.set([d.x, d.y, d.z], i * 3); }
      kg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      teile.push(kg);
    }
  }
  return mergeGeometries(teile)!;
}

/** je Bodenbild: Deckkraft in der Mitte, wie viel davon einzelne Halme und Blätter zeichnen (Rest: geglättet), Anteil Rasenfarbe */
const FLECK_ART = [[0.92, 0.8, 0.1], [0.85, 0.35, 0.25], [0.8, 0.5, 0.3], [1, 0.7, 0.05], [0.72, 0.5, 0.32]];
/** mittlere Farbe des gezeichneten Rasens (stadt.ts, Klasse 4/10) in sRGB: dorthin rücken die Flecken */
const RASEN_TON = [118, 132, 74];
/** Aus den gezeichneten Flecken wird eine Textur mit weichem Rand: Die Deckkraft läuft nach außen aus, der Umriss ist unregelmäßig. Unter
 *  durchsichtigen Stellen liegt die mittlere Farbe des Flecks statt Schwarz, sonst säumte ihn beim Filtern ein dunkler Rand. */
function weicheFlecken(c: HTMLCanvasElement, px: number): THREE.DataTexture {
  const zahl = FLECK_ART.length, W = px * zahl, K = 32, d = c.getContext('2d')!.getImageData(0, 0, W, px).data, aus = new Uint8Array(d.length);
  FLECK_ART.forEach(([deck, scharf, ton], a) => {
    const s = px / K, grob = new Float32Array(K * K), mittel = [0, 0, 0]; let summe = 0; // Deckung auf 32 × 32 gemittelt
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { const o = (y * W + a * px + x) * 4, al = d[o + 3] / 255; grob[Math.floor(y / s) * K + Math.floor(x / s)] += al / (s * s); summe += al; for (let k = 0; k < 3; k++) mittel[k] += d[o + k] * al; }
    for (let k = 0; k < 3; k++) mittel[k] /= summe;
    const g = (i: number, j: number) => i < 0 || j < 0 || i >= K || j >= K ? 0 : grob[j * K + i];
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const o = (y * W + a * px + x) * 4, al = d[o + 3] / 255, gx = (x + 0.5) / s - 0.5, gy = (y + 0.5) / s - 0.5, i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j;
      const glattAl = (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
      const dx = (x + 0.5) / px - 0.5, dy = (y + 0.5) / px - 0.5, w = Math.atan2(dy, dx), buchten = 1 + 0.1 * Math.sin(3 * w + a * 2.1) + 0.07 * Math.sin(5 * w + a * 4.7) + 0.05 * Math.sin(9 * w + a);
      const r = Math.hypot(dx, dy) / (0.41 * buchten), rand = 1 - weich(a === 0 || a === 3 ? 0.55 : 0.25, 1, r); // Laub bleibt weiter außen liegen
      const fest = Math.min(1, al * 1.5); // fast leere Bildpunkte tragen im Canvas nur gerundete Farben
      for (let k = 0; k < 3; k++) aus[o + k] = (mittel[k] + (d[o + k] - mittel[k]) * fest) * (1 - ton) + RASEN_TON[k] * ton;
      aus[o + 3] = 255 * deck * rand * (glattAl + (al - glattAl) * scharf);
    }
  });
  const t = new THREE.DataTexture(aus, W, px); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Flecken am Boden, zum Rand ausfransend: 0 Laubstreu (13.12.), 1 Trampelpfad (Laufrichtung = u), 2 vertrocknetes Gras, 3 Laubhaufen, 4 liegende Wiese */
function bodenTextur(px: number): THREE.Texture {
  const laub = (zahl: number, dicht: number) => (g: CanvasRenderingContext2D, z: () => number) => {
    const farben = [[176, 118, 56], [204, 146, 66], [150, 98, 50], [160, 146, 72], [214, 170, 82], [128, 86, 46]];
    for (let i = 0; i < zahl; i++) {
      const w = z() * 6.283, r = Math.pow(z(), dicht) * 59; if (z() < weich(22, 60, r)) continue; // nach außen einzelne Blätter
      const f = farben[Math.floor(z() * farben.length)], hell = 0.75 + z() * 0.4, l = 2.3 + z() * 2.3;
      g.save(); g.translate(64 + Math.cos(w) * r, 64 + Math.sin(w) * r); g.rotate(z() * 6.28);
      g.fillStyle = `rgb(${f[0] * hell | 0},${f[1] * hell | 0},${f[2] * hell | 0})`; g.beginPath(); g.ellipse(0, 0, l, l * 0.55, 0, 0, 6.29); g.fill();
      g.strokeStyle = 'rgba(40,28,16,0.5)'; g.lineWidth = 0.4; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore();
    }
  };
  const strich = (g: CanvasRenderingContext2D, x: number, y: number, w: number, l: number) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(w) * l, y + Math.sin(w) * l); g.stroke(); };
  const roh = streifen(px, [
    laub(1300, 0.85),
    (g, z) => {
      for (let i = 0; i < 420; i++) { // festgetretene Erde, in der Mitte dicht
        const x = 8 + z() * 112, y = 64 + (z() + z() + z() - 1.5) * 44, t = 0.75 + z() * 0.35;
        g.fillStyle = `rgb(${122 * t | 0},${108 * t | 0},${84 * t | 0})`; g.beginPath(); g.ellipse(x, y, 4 + z() * 7, 2 + z() * 2.5, 0, 0, 6.3); g.fill();
      }
      for (let i = 0; i < 620; i++) { // plattgetretene Halme, grob in Laufrichtung
        const y = 64 + (z() + z() - 1) * 56, t = 0.7 + z() * 0.45, gruen = Math.abs(y - 64) > 26 + z() * 20;
        g.strokeStyle = gruen ? `rgb(${120 * t | 0},${126 * t | 0},${62 * t | 0})` : `rgb(${166 * t | 0},${154 * t | 0},${112 * t | 0})`; g.lineWidth = 0.7 + z() * 0.8;
        strich(g, 4 + z() * 112, y, (z() - 0.5) * 1.1, 6 + z() * 12);
      }
    },
    (g, z) => { for (let i = 0; i < 1900; i++) { // Strohmatte: kurze Halme kreuz und quer
      const w = z() * 6.283, r = Math.pow(z(), 0.7) * 56, t = 0.66 + z() * 0.45;
      g.strokeStyle = z() < 0.2 ? `rgb(${128 * t | 0},${124 * t | 0},${62 * t | 0})` : `rgb(${186 * t | 0},${170 * t | 0},${116 * t | 0})`; g.lineWidth = 0.6 + z() * 0.7;
      strich(g, 64 + Math.cos(w) * r, 64 + Math.sin(w) * r, z() * 6.28, 3 + z() * 6);
    } },
    laub(2300, 0.62),
    (g, z) => { for (let b = 0; b < 46; b++) { // Wiese: umgefallene lange Halme in Schöpfen, grün bis strohgelb
      const w = z() * 6.283, r = Math.pow(z(), 0.6) * 46, mx = 64 + Math.cos(w) * r, my = 64 + Math.sin(w) * r, lage = z() * 6.283, gelb = z() * z() * 0.75;
      for (let i = 0; i < 48; i++) {
        const t = 0.55 + z() * 0.6; g.strokeStyle = `rgb(${(92 + gelb * 96) * t | 0},${(112 + gelb * 52) * t | 0},${(44 + gelb * 54) * t | 0})`; g.lineWidth = 0.3 + z() * 0.5;
        strich(g, mx + (z() - 0.5) * 9, my + (z() - 0.5) * 9, lage + (z() - 0.5) * 1.3, 7 + z() * 10);
      }
    } },
  ]), t = weicheFlecken(roh.image as HTMLCanvasElement, px); roh.dispose();
  return t;
}

/** Bodenfleck 1 × 1 m als flache Kuppe (Höhe 1, wird je Fleck fast auf null oder auf Haufenhöhe gestaucht) */
function fleckForm(): THREE.BufferGeometry {
  const pos: number[] = [0, 1, 0], nor: number[] = [0, 1, 0], uv: number[] = [0.5, 0.5], idx: number[] = [], N = 8;
  for (const [r, h] of [[0.3, 0.72], [0.56, 0]]) for (let i = 0; i < N; i++) {
    const w = (i / N) * Math.PI * 2, x = Math.max(-0.5, Math.min(0.5, Math.cos(w) * r)), z = Math.max(-0.5, Math.min(0.5, Math.sin(w) * r));
    pos.push(x, h, z); nor.push(x * 1.4, 1, z * 1.4); uv.push(x + 0.5, 0.5 - z);
  }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; idx.push(0, 1 + j, 1 + i, 1 + i, 1 + j, 1 + N + i, 1 + j, 1 + N + j, 1 + N + i); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Plätze, deren Rasen auf den Fotos kahl ist: keine gewürfelten Hecken und Sträucher [x0, y0, x1, y1] */
const KAHLER_RASEN: [number, number, number, number][] = [[-353, 842, -296, 925]]; // Waageplatz vor dem Obergericht
const kahl = (x: number, y: number) => KAHLER_RASEN.some(([a, b, c, d]) => x > a && x < c && y > b && y < d);
/** Heckenlaub: dichte kleine Blätter (Liguster/Hainbuche) in Grüntönen, ohne Zweige, zum Rand hin lückig (13.12.) */
function heckenTextur(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  let s = 23; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const x = z() * 256, y = z() * 256, r = Math.hypot(x - 128, y - 128) / 128;
    if (r > 0.98 || z() < r * r * 0.8) continue;
    const hell = 0.55 + z() * 0.45, l = 7 + z() * 6;
    g.save(); g.translate(x, y); g.rotate(z() * 6.28);
    g.fillStyle = `rgb(${Math.round(70 * hell)},${Math.round(118 * hell)},${Math.round(48 * hell)})`;
    g.beginPath(); g.ellipse(0, 0, l, l * 0.5, 0, 0, 6.29); g.fill();
    g.fillStyle = `rgba(255,255,220,${0.08 + z() * 0.08})`; g.beginPath(); g.ellipse(-l * 0.2, -l * 0.12, l * 0.55, l * 0.22, 0, 0, 6.29); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Hecke: Laubkarten über einem Quader 1 × 1 × 1 (Fuß bei y=0), wird lang/hoch/tief skaliert.
 *  13.12. ~02:10: vorher 18 große Karten mit Baumkronen-Laub – Blätter wirkten wie Klingen, einzelne Karten leuchteten (Normale
 *  schräg zur Sonne), der dunkle Kern stand als Quader heraus. Jetzt 40 kleinere Karten, die Seiten und Deckel bedecken, Normalen
 *  ruhig nach außen-oben, Textur doppelt wiederholt (kleinere Blätter). */
function heckenForm(): THREE.BufferGeometry {
  let s = 5; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const teile: THREE.BufferGeometry[] = [];
  for (let b = 0; b < 40; b++) {
    const art = b % 5; // 0–1 Seite vorn, 2–3 Seite hinten, 4 Deckel
    const seite = art < 2 ? 1 : art < 4 ? -1 : 0;
    const m = seite ? new THREE.Vector3((z() - 0.5) * 1.0, 0.12 + z() * 0.72, seite * (0.2 + z() * 0.08))
      : new THREE.Vector3((z() - 0.5) * 0.98, 0.84 + z() * 0.1, (z() - 0.5) * 0.36);
    const p = new THREE.PlaneGeometry(0.42 + z() * 0.2, 0.4 + z() * 0.18);
    if (seite) { p.rotateY(seite < 0 ? Math.PI : 0); p.rotateX((z() - 0.5) * 0.7); p.rotateZ(z() * 6.28); }
    else { p.rotateX(-Math.PI / 2 + (z() - 0.5) * 0.8); p.rotateY(z() * 6.28); }
    p.translate(m.x, m.y, m.z);
    const d = seite ? new THREE.Vector3(m.x * 0.25, 0.45, seite).normalize() : new THREE.Vector3(m.x * 0.2, 1, m.z * 0.6).normalize();
    const n = p.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, d.x, d.y, d.z);
    teile.push(p);
  }
  return mergeGeometries(teile)!;
}

/** Merkt sich je Rasterzelle, was dort steht (höchstens eine Instanz): beim Weiterlaufen werden nur die neuen Zellen berechnet, das Setzen
 *  kostet sonst am Handy alle 5 m ein Vielfaches. Ringspeicher, die Seitenlänge muss den Umkreis fassen. Je Zelle 16 Matrix, 3 Farbe, Art, Höhe */
const FELD = 21;
class Zellen {
  readonly w: Float32Array; private i: Int32Array; private j: Int32Array; /** 0 leer, 1 belegt */ readonly da: Uint8Array;
  constructor(private seite: number) { const n = seite * seite; this.w = new Float32Array(n * FELD); this.i = new Int32Array(n).fill(0x7fffffff); this.j = new Int32Array(n); this.da = new Uint8Array(n); }
  platz(i: number, j: number) { return (i & (this.seite - 1)) * this.seite + (j & (this.seite - 1)); }
  kennt(c: number, i: number, j: number) { return this.i[c] === i && this.j[c] === j; }
  leer(c: number, i: number, j: number) { this.i[c] = i; this.j[c] = j; this.da[c] = 0; }
  setze(c: number, m: THREE.Matrix4, f: THREE.Color, art: number, h: number) { const o = c * FELD, w = this.w; m.toArray(w, o); w[o + 16] = f.r; w[o + 17] = f.g; w[o + 18] = f.b; w[o + 19] = art; w[o + 20] = h; this.da[c] = 1; }
}

export class Rasen {
  readonly gruppe = new THREE.Group();
  private bueschel: THREE.InstancedMesh;
  /** zusätzliche Halme bis 12 m (nur PC) */ private dicht: THREE.InstancedMesh | null = null;
  /** Disteln, Ampfer, Brennnesseln: wenige Bildkarten, auf allen Geräten dieselben */ private kraut: THREE.InstancedMesh;
  private straeucher: THREE.InstancedMesh;
  private hecken: THREE.InstancedMesh;
  private blumen: THREE.InstancedMesh;
  private heckenKern: THREE.InstancedMesh;
  private streu: THREE.InstancedMesh;
  private baumRaster = new Map<number, number[]>();
  private letzt = { bx: 1e9, by: 1e9, sx: 1e9, sy: 1e9, hx: 1e9, hy: 1e9, fx: 1e9, fy: 1e9 };
  private wind = { value: 0 };
  /** Sträucher und Hecken stellt gebuesch/ (dann hier keine) */
  private ohneGehoelz = false;
  private hochZellen = new Zellen(64); private fuellZellen: Zellen | null; private bodenZellen = new Zellen(64);
  gehoelzWeg() { this.ohneGehoelz = true; this.gruppe.remove(this.straeucher, this.hecken, this.heckenKern); }

  constructor(
    private klasse: (x: number, y: number) => number,
    private hoehe: (x: number, y: number) => number,
    private handy: boolean,
    /** Flächen ohne Sträucher/Büschel (Wall-Treppen) */
    private frei: (x: number, y: number) => boolean = () => false,
    /** Baumstandorte (Daten x, y) für die Laubstreu */
    baeume: ([number, number] | [number, number, number])[] = [],
  ) {
    for (const b of baeume) { const k = Math.floor(b[0] / 16) * 100003 + Math.floor(b[1] / 16); (this.baumRaster.get(k) ?? this.baumRaster.set(k, []).get(k)!).push(b[0], b[1]); }
    this.fuellZellen = handy ? null : new Zellen(128);
    // Halme und Blüten als Geometrie (gebuesch/gras.ts); Höhengrenze und Böen sitzen dort im Shader und gelten auch für die Kräuter
    const halme = halmStoff(this.wind);
    this.bueschel = new THREE.InstancedMesh(bueschelHalme(handy), halme, handy ? 2600 : 7000);
    this.bueschel.count = 0; this.bueschel.receiveShadow = true; this.bueschel.frustumCulled = false;
    if (!handy) { this.dicht = new THREE.InstancedMesh(bueschelHalme(false, true), halme, 2400); this.dicht.count = 0; this.dicht.receiveShadow = true; this.dicht.frustumCulled = false; }
    const krm = new THREE.MeshLambertMaterial({ map: krautTextur(handy ? 128 : 256), alphaTest: 0.42, side: THREE.DoubleSide });
    krm.onBeforeCompile = (sh) => {
      wuchsEinbauen(sh, this.wind, KRAUT_HOCH);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aArt;').replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv.x = (vMapUv.x + aArt) * 0.5;').replace('#include <project_vertex>', 'transformed.xz *= mix(1.0, wStauch, 0.75);\n#ifdef USE_INSTANCING_COLOR\n  vColor.rgb *= wHell;\n#endif\n#include <project_vertex>');
      // Karten schrumpfen im Ganzen (wStauch), nur flach gedrückt wären die Blätter ein Fleck. Rückseiten nicht umdrehen, sonst sind sie schwarz (siehe gebuesch/gras.ts)
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    krm.customProgramCacheKey = () => 'wildkraut';
    this.kraut = new THREE.InstancedMesh(krautForm(), krm, 240);
    this.kraut.count = 0; this.kraut.receiveShadow = true; this.kraut.frustumCulled = false;
    const sm = new THREE.MeshStandardMaterial({ map: laubTextur(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, color: 0x6f8a3c });
    this.straeucher = new THREE.InstancedMesh(strauchForm(), sm, handy ? 260 : 900);
    this.straeucher.count = 0; this.straeucher.castShadow = !handy; this.straeucher.receiveShadow = true; this.straeucher.frustumCulled = false;
    // Hecken am Rand zu Straße/Gehweg/Parkplatz, Blumenbeete in Nestern (13.12., Parks weiter)
    const hm = new THREE.MeshStandardMaterial({ map: heckenTextur(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, color: 0xb8c8a0 });
    // Schattenseite war fast schwarz (13.12.): wie bei den Kisten tagsüber aus der eigenen Farbe aufhellen, nachts kaum
    hm.onBeforeCompile = (sh) => {
      sh.uniforms.uHell = KISTEN_HELL;
      sh.fragmentShader = `uniform float uHell;
${sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * uHell * 0.7;`)}`;
    };
    hm.customProgramCacheKey = () => 'heckenhell';
    this.hecken = new THREE.InstancedMesh(heckenForm(), hm, handy ? 160 : 600);
    this.hecken.count = 0; this.hecken.castShadow = !handy; this.hecken.receiveShadow = true; this.hecken.frustumCulled = false;
    // dichter dunkler Kern, damit man nicht durch die Hecke sieht (Laubkarten allein wirkten löchrig, Seitenflächen leuchteten hell)
    const kern = new THREE.BoxGeometry(0.98, 0.8, 0.4); kern.translate(0, 0.42, 0);
    const km = new THREE.MeshStandardMaterial({ color: 0x34492a, roughness: 1 });
    km.onBeforeCompile = hm.onBeforeCompile; km.customProgramCacheKey = () => 'heckenkern'; // gleiche Aufhellung, sonst dunkler Streifen unten
    this.heckenKern = new THREE.InstancedMesh(kern, km, handy ? 160 : 600);
    this.heckenKern.count = 0; this.heckenKern.receiveShadow = true; this.heckenKern.frustumCulled = false; this.heckenKern.instanceMatrix = this.hecken.instanceMatrix;
    // eigener Stoff, gleiches Programm: Beete dürfen in der Ferne höher bleiben als Gras, sonst verschwinden die Blüten
    this.blumen = new THREE.InstancedMesh(blumenHalme(handy), halmStoff(this.wind, true), handy ? 500 : 2000);
    this.blumen.count = 0; this.blumen.receiveShadow = true; this.blumen.frustumCulled = false;
    // Instanzfarben gleich anlegen: sonst entsteht beim ersten setColorAt ein neues Programm (USE_INSTANCING_COLOR) –
    // das Vorab-Übersetzen am Ladebildschirm kannte es nicht, Ruckler beim Landen (13.12.)
    // Laubstreu: flache Flecken knapp über dem Boden, Tiefenversatz gegen Flimmern, kein Schattenwurf
    // 23.12.: durchsichtig ohne Tiefenschreiben statt alphaTest (harte, pixelige Ränder). alphaHash körnt ohne zeitliche Glättung und flimmert, siehe Probe rasenflecken.cjs
    // 23.12.: derselbe Zeichenaufruf trägt auch Trampelpfade, vertrocknete Stellen und Laubhaufen (aArt = Bild im Streifen)
    const stm = new THREE.MeshLambertMaterial({ map: bodenTextur(handy ? 256 : 512), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 }); // Faktor 0: er zöge flach gesehene Flecken vor den Fuß von Beute und Liegenden
    stm.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aArt;').replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv.x = (vMapUv.x + aArt) * 0.2;'); };
    stm.customProgramCacheKey = () => 'bodenflecken';
    this.streu = new THREE.InstancedMesh(fleckForm(), stm, handy ? 600 : 2400);
    for (const im of [this.kraut, this.streu]) im.geometry.setAttribute('aArt', new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count), 1));
    this.streu.renderOrder = -2; // nach allem Festen, vor den Kontaktschatten der Büsche (-1), Blut, Glas und Rauch
    this.streu.count = 0; this.streu.receiveShadow = true; this.streu.frustumCulled = false;
    for (const im of [this.bueschel, ...(this.dicht ? [this.dicht] : []), this.kraut, this.straeucher, this.hecken, this.blumen, this.streu]) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 3).fill(1), 3);
    if (this.dicht) this.gruppe.add(this.dicht);
    this.gruppe.add(this.streu, this.bueschel, this.kraut, this.straeucher, this.heckenKern, this.hecken, this.blumen);
  }

  /** Wind (jedes Bild) */
  zeit(t: number) { this.wind.value = t; }
  /** x,y = Kamera in Datenkoordinaten; gedrosselt aufrufen (setzt nur nach Bewegung neu) */
  aktualisieren(x: number, y: number) {
    // 23.12.: höchstens ein Teil je Aufruf (vorher Sträucher, Hecken und Streu im selben Bild)
    const { letzt } = this;
    if (Math.hypot(x - letzt.bx, y - letzt.by) > 5) { if (this.bueschelSetzen(x, y)) { letzt.bx = x; letzt.by = y; } return; }
    if (Math.hypot(x - letzt.fx, y - letzt.fy) > 12) { if (this.fleckenSetzen(x, y)) { letzt.fx = x; letzt.fy = y; } return; }
    if (!this.ohneGehoelz && Math.hypot(x - letzt.sx, y - letzt.sy) > 15) { if (this.straeucherSetzen(x, y)) { letzt.sx = x; letzt.sy = y; } return; }
    if (Math.hypot(x - letzt.hx, y - letzt.hy) > 15 && this.heckenBlumenSetzen(x, y)) { letzt.hx = x; letzt.hy = y; }
  }

  /** Flecken am Boden: Trampelpfade und vertrocknete Stellen im Umkreis, danach je Baum im Rasen 3–5 Laubflecken und manchmal ein Haufen */
  private fleckenSetzen(x: number, y: number): boolean {
    const max = this.streu.instanceMatrix.count, art = this.streu.geometry.attributes.aArt as THREE.InstancedBufferAttribute;
    const { m, q, dreh, nor, p, sk, farbe } = HILF;
    let n = 0, karteFehlt = false, zelle = -1; const zellen = this.bodenZellen; // zelle ≥ 0: für den Speicher statt gleich ins Netz
    const legen = (a: number, px: number, py: number, gier: number, l: number, b: number, h: number, t: number) => {
      const k = this.klasse(px, py); if (k < 0) { karteFehlt = true; return; } if (!GRAS(k) || this.frei(px, py)) return;
      if (a && a !== 3) { // nur Laub darf über die Kante aufs Pflaster wehen; alles andere schrumpft oder entfällt
        const c = Math.cos(gier) * 0.45, si = Math.sin(gier) * 0.45;
        const passt = (f: number) => ECKEN.every(([u, v]) => GRAS(this.klasse(px + (u * l * c + v * b * si) * f, py + (u * l * si - v * b * c) * f)));
        if (!passt(1)) { if (!passt(0.55)) return; l *= 0.55; b *= 0.55; }
      }
      const sx = this.hoehe(px + 0.6, py) - this.hoehe(px - 0.6, py), sy = this.hoehe(px, py + 0.6) - this.hoehe(px, py - 0.6);
      if (Math.abs(sx) + Math.abs(sy) > 2.2) return; // Mauerkante oder Stufe
      // über einer Kuppe (Wallkrone) stünde der ebene Fleck vorn über und verdeckte kleine Beute dahinter: schrumpfen oder weglassen
      const z0 = this.hoehe(px, py), co = Math.cos(gier) * 0.45, sn = Math.sin(gier) * 0.45;
      const steht = (f: number) => { let u = 0; for (const [a1, b1] of ECKEN) { const dx = (a1 * l * co + b1 * b * sn) * f, dy = (a1 * l * sn - b1 * b * co) * f; u = Math.max(u, z0 + (dx * sx + dy * sy) / 1.2 - this.hoehe(px + dx, py + dy)); } return u; };
      if (steht(1) > 0.03) { if (steht(0.55) > 0.03) return; l *= 0.55; b *= 0.55; }
      nor.set(-sx / 1.2, 1, sy / 1.2).normalize(); // am Hang mitkippen, sonst steckt der halbe Fleck in der Böschung
      q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, nor).multiply(dreh.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, gier));
      p.set(px, z0 + 0.006, -py); sk.set(l, h, b);
      m.compose(p, q, sk); farbe.setRGB(t, t * 0.95, t * 0.87);
      if (zelle >= 0) { zellen.setze(zelle, m, farbe, a, h); return; }
      this.streu.setMatrixAt(n, m); this.streu.setColorAt(n, farbe); art.setX(n, a); n++;
    };
    { const R = 24, s = 1.05, grenze = max * 0.75; let rest = this.handy ? 700 : 2500;
      for (const rechnen of [true, false]) {
        for (let j = Math.floor((y - R) / s); j <= Math.ceil((y + R) / s); j++) for (let i = Math.floor((x - R) / s); i <= Math.ceil((x + R) / s); i++) {
          const px = (i + h2(i * 3 + 5, j)) * s, py = (j + h2(i, j * 5 + 3)) * s; if (Math.hypot(px - x, py - y) > R) continue;
          const c = zellen.platz(i, j), kennt = zellen.kennt(c, i, j);
          if (!rechnen) { if (kennt && zellen.da[c] && n < grenze) { const w = zellen.w, o = c * FELD; m.fromArray(w, o); this.streu.setMatrixAt(n, m); this.streu.setColorAt(n, farbe.setRGB(w[o + 16], w[o + 17], w[o + 18])); art.setX(n++, w[o + 19]); } continue; }
          if (kennt) continue; if (rest-- <= 0) return false; // Rest beim nächsten Aufruf
          zellen.leer(c, i, j); if (this.klasse(px, py) < 0) { karteFehlt = true; zellen.leer(c, 0x7fffffff, 0); continue; }
          zelle = c;
          const z = h2(i * 23, j * 19), d = pfad(px, py);
          if (d < 0.55) legen(1, px + PF.dx, py + PF.dy, Math.atan2(PF.ty, PF.tx), 1.9 + z * 0.5, 0.85 + z * 0.35, 0.008, 0.78 + z * 0.16);
          else if (z < 0.34 && d > 1 && trocken(px, py) > 0.55) legen(2, px, py, z * 18, 1.5 + z * 4, 1.3 + h2(j, i) * 1.5, 0.008, 0.82 + h2(j * 3, i) * 0.25);
          else if (z > 0.68 && d > 0.9) legen(4, px, py, z * 37, 1.5 + h2(j, i) * 1.1, 1.3 + h2(i, j * 7), 0.008, 1.1 + h2(j * 3, i) * 0.4); // flach: verdeckt nie etwas
        }
        zelle = -1;
      } }
    const R = this.handy ? 40 : 75;
    for (let gy = Math.floor((y - R) / 16); gy <= Math.floor((y + R) / 16); gy++) for (let gx = Math.floor((x - R) / 16); gx <= Math.floor((x + R) / 16); gx++) {
      const l = this.baumRaster.get(gx * 100003 + gy); if (!l) continue;
      for (let b = 0; b < l.length && n < max; b += 2) {
        const bx = l[b], by = l[b + 1]; if (Math.hypot(bx - x, by - y) > R) continue;
        const zahl = 3 + Math.floor(h2(bx * 7, by * 3) * 3), haufen = h2(bx * 5, by * 11) < 0.5 ? 1 : 0;
        for (let k = -haufen; k < zahl && n < max; k++) {
          const w = h2(bx + k * 13, by - k * 7) * 6.283, r = (k < 0 ? 0.9 : 0.3) + h2(bx * 3 + k, by * 5 - k) * 2.0;
          const px = bx + Math.cos(w) * r, py = by + Math.sin(w) * r, gr = (k < 0 ? 1.3 : 1.8) + h2(px * 11, py * 13) * (k < 0 ? 0.8 : 1.4);
          legen(k < 0 ? 3 : 0, px, py, h2(py, px) * 6.28, gr * (0.7 + h2(py, px * 3) * 0.6), gr * (0.6 + h2(px, py * 3) * 0.6), k < 0 ? 0.07 : 0.008, 0.62 + h2(px * 5, py * 7) * 0.26);
        }
      }
    }
    this.streu.count = n; art.needsUpdate = true;
    this.streu.instanceMatrix.needsUpdate = true; if (this.streu.instanceColor) this.streu.instanceColor.needsUpdate = true;
    return !karteFehlt || n > 0;
  }

  /** eine Zelle ausrechnen; false: Karte dort noch nicht geladen, später noch einmal */
  private bueschelZelle(z: Zellen, c: number, i: number, j: number, s: number, hoch: number): boolean {
    const { m, q, dreh, nor, p, sk, farbe } = HILF, px = (i + h2(i, j * 3 + 1)) * s, py = (j + h2(i * 5 + 2, j)) * s;
    const dicht = glatt(px, py, 6); // dünne und dichte Stellen
    if (h2(i * 7, j * 11) > (hoch ? 0.62 + dicht * 0.6 : dicht * 0.8)) return true;
    const k = this.klasse(px, py); if (k < 0) return false; if (!GRAS(k)) return true;
    if (!GRAS(this.klasse(px + 0.6, py)) || !GRAS(this.klasse(px, py + 0.6)) || !GRAS(this.klasse(px - 0.6, py)) || !GRAS(this.klasse(px, py - 0.6))) return true;
    const pf = pfad(px, py); if (pf < 0.3) return true;
    const platt = weich(0.3, 1.3, pf), tr = trocken(px, py), zu = h2(i * 3, j * 7), wahl = h2(i * 31, j * 37);
    const wuchs = weich(0.25, 0.8, glatt(px + 20, py - 60, 5.5) * 0.65 + glatt(px, py + 13, 1.7) * 0.35); // ungleich hoch
    let art = 0, h = 0.04 + zu * 0.03, breit = (hoch ? 0.95 : 0.6) + zu * (hoch ? 0.6 : 0.3) + dicht * 0.3; // art 1 Distel, 2 Ampfer und Brennnessel
    const duerr = Math.max(tr, hoch && wuchs > 0.45 && wahl > 0.3 && wahl < 0.75 ? 0.5 : 0); // auch im Grünen einzelne Schöpfe schon strohig
    if (hoch) {
      h = (0.14 + 0.25 * wuchs * (1 - tr * 0.4)) * (0.8 + zu * 0.3);
      if (platt > 0.7 && tr < 0.5) {
        if (wahl > (glatt(px + 400, py, 7) > 0.7 ? 0.88 : 0.994)) { art = 1; h = 0.26 + zu * 0.09; breit = 0.8 + zu * 0.35; }
        else if (wahl < (glatt(px, py + 700, 6) > 0.68 ? 0.1 : 0.006)) { art = 2; h = 0.2 + zu * 0.12; breit = 0.7 + zu * 0.35; }
      }
      h = Math.min(GRAS_HOCH, 0.05 + (h - 0.05) * platt);
    }
    const z0 = this.hoehe(px, py), zx = this.hoehe(px + 0.5, py) - z0, zy = this.hoehe(px, py + 0.5) - z0;
    // Kanten (Wallkrone) sind kahl getreten: von unten streift der Blick genau darüber, dort verdeckte schon kurzes Gras die Beute dahinter
    const kuppe = Math.max(z0 - this.hoehe(px - 0.5, py) - zx, z0 - this.hoehe(px, py - 0.5) - zy);
    if (kuppe > 0.09) return true; if (kuppe > 0.03) h = Math.min(h, 0.03);
    // mit dem Hang kippen: der Shader liest daraus, wie steil man auf die Fläche schaut; an Kanten und Stufen gerade lassen
    if (Math.abs(zx) + Math.abs(zy) < 1) nor.set(-zx * 2, 1, zy * 2).normalize(); else nor.set(0, 1, 0);
    p.set(px, z0 - 0.01, -py); q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, nor).multiply(dreh.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, h2(i, j) * 6.28)); sk.set(breit, h / (art ? KRAUT_HOCH : FORM_HOCH), breit); m.compose(p, q, sk);
    const t = 0.75 + h2(i * 13, j * 17) * 0.5, gelb = glatt(px - 30, py + 70, 13);
    if (art) { z.setze(c, m, farbe.setRGB(t * 0.9, t * 0.9, t * 0.9), art, h); return true; }
    // trockene Stellen und Pfadränder: dieselben Halme, nur strohfarben
    farbe.setRGB(t * (1 + duerr * 0.65 + (1 - platt) * 0.2 + gelb * 0.25), t * (1 + duerr * 0.04 + gelb * 0.05), t * (1 + duerr * 0.55));
    z.setze(c, m, farbe, 0, h); return true;
  }

  private bueschelSetzen(x: number, y: number): boolean {
    const { dicht: nah, kraut, bueschel } = this, artFeld = kraut.geometry.attributes.aArt as THREE.InstancedBufferAttribute;
    const max = bueschel.instanceMatrix.count, maxNah = nah?.instanceMatrix.count ?? 0, maxKraut = kraut.instanceMatrix.count;
    // erst der hohe Bewuchs (alle Geräte gleich), dann am PC niedriges Füllgras
    const lagen: [Zellen, number, number, number][] = [[this.hochZellen, HOCH_RASTER, HOCH_R, 1]]; if (this.fuellZellen) lagen.push([this.fuellZellen, 0.55, FUELL_R, 0]);
    let n = 0, nn = 0, nk = 0, karteFehlt = false, rest = this.handy ? 700 : 2500; // so viele neue Zellen je Aufruf, der Rest beim nächsten
    const kreis = (tun: (z: Zellen, c: number, i: number, j: number, s: number, R: number, hoch: number) => void) => {
      for (const [z, s, R, hoch] of lagen) for (let j = Math.floor((y - R) / s); j <= Math.ceil((y + R) / s); j++) for (let i = Math.floor((x - R) / s); i <= Math.ceil((x + R) / s); i++) {
        if (Math.hypot((i + 0.5) * s - x, (j + 0.5) * s - y) < R + s) tun(z, z.platz(i, j), i, j, s, R, hoch);
      }
    };
    kreis((z, c, i, j, s, _R, hoch) => { if (z.kennt(c, i, j) || rest < 0 || !rest--) return; z.leer(c, i, j); if (!this.bueschelZelle(z, c, i, j, s, hoch)) { karteFehlt = true; z.leer(c, 0x7fffffff, 0); } });
    if (rest < 0) return false;
    const legen = (im: THREE.InstancedMesh, k: number, w: Float32Array, o: number, breit: number, hoch: number) => {
      const a = im.instanceMatrix.array, f = im.instanceColor!.array, q = k * 16;
      for (let e = 0; e < 16; e++) a[q + e] = w[o + e] * (e < 4 || (e > 7 && e < 12) ? breit : e < 8 ? hoch : 1);
      f[k * 3] = w[o + 16]; f[k * 3 + 1] = w[o + 17]; f[k * 3 + 2] = w[o + 18];
    };
    kreis((z, c, i, j, _s, R, hoch) => {
      if (!z.da[c] || !z.kennt(c, i, j)) return;
      const w = z.w, o = c * FELD, d = Math.hypot(w[o + 12] - x, -w[o + 14] - y); if (d > R) return;
      const breit = 1 - Math.max(0, (d - R * 0.75) / (R * 0.25)) * 0.8; // am Rand des Kreises schmaler statt hart aufhören
      if (w[o + 19]) { if (nk < maxKraut) { legen(kraut, nk, w, o, breit, 1); artFeld.setX(nk++, w[o + 19] - 1); } return; }
      if (n < max) legen(bueschel, n++, w, o, breit, 1);
      // 12 m und 5 m, die die Kamera bis zum nächsten Setzen läuft; niedrig gehalten: der PC darf nicht mehr verdecken als das Handy
      if (nah && hoch && d < 17 && nn < maxNah) legen(nah, nn++, w, o, breit * 0.8, Math.min(1, NAH_HOCH / w[o + 20]));
    });
    bueschel.count = n; kraut.count = nk; artFeld.needsUpdate = true; if (nah) nah.count = nn;
    for (const im of nah ? [bueschel, kraut, nah] : [bueschel, kraut]) { im.instanceMatrix.needsUpdate = true; im.instanceColor!.needsUpdate = true; }
    return !karteFehlt || n > 0;
  }

  private straeucherSetzen(x: number, y: number): boolean {
    const R = this.handy ? 45 : 90, s = 2.6, max = this.straeucher.instanceMatrix.count;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sk = new THREE.Vector3(), farbe = new THREE.Color();
    let n = 0, karteFehlt = false;
    const x0 = Math.floor((x - R) / s), x1 = Math.ceil((x + R) / s), y0 = Math.floor((y - R) / s), y1 = Math.ceil((y + R) / s);
    for (let j = y0; j <= y1 && n < max; j++) for (let i = x0; i <= x1 && n < max; i++) {
      const px = (i + h2(i * 3, j + 9)) * s, py = (j + h2(i + 4, j * 3)) * s;
      if (Math.hypot(px - x, py - y) > R) continue;
      const k = this.klasse(px, py); if (k < 0) { karteFehlt = true; continue; } if (!GRAS(k)) continue;
      // am Wegrand (Nicht-Gras 2–3,5 m daneben, aber nicht direkt dran: sonst ragt der Strauch über den Weg) oder in Nestern
      let rand = false, zuNah = false;
      for (let w = 0; w < 8; w++) {
        const ax = Math.cos(w * 0.785), ay = Math.sin(w * 0.785);
        if (!GRAS(this.klasse(px + ax * 1.2, py + ay * 1.2))) zuNah = true;
        else if (!GRAS(this.klasse(px + ax * 3, py + ay * 3))) rand = true;
      }
      if (zuNah || kahl(px, py) || this.frei(px, py)) continue;
      const nest = glatt(px, py, 14);
      const chance = rand ? 0.45 : nest > 0.68 ? 0.6 : 0.03;
      if (h2(i * 17, j * 31) > chance) continue;
      const gr = 0.9 + h2(i * 5, j * 9) * 0.9 + (nest > 0.68 ? 0.4 : 0);
      p.set(px, this.hoehe(px, py) - 0.1, -py); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, h2(j, i * 3) * 6.28); sk.set(gr * (0.9 + h2(i, j) * 0.4), gr * (0.75 + h2(j, i) * 0.5), gr);
      this.straeucher.setMatrixAt(n, m.compose(p, q, sk));
      const t = 0.75 + h2(i * 29, j * 3) * 0.45, art = h2(i * 41, j * 43);
      this.straeucher.setColorAt(n, art < 0.15 ? farbe.setRGB(t * 1.05, t * 0.8, t * 0.75) : art < 0.35 ? farbe.setRGB(t * 0.8, t * 0.95, t * 0.85) : farbe.setRGB(t, t, t));
      n++;
    }
    this.straeucher.count = n;
    this.straeucher.instanceMatrix.needsUpdate = true; if (this.straeucher.instanceColor) this.straeucher.instanceColor.needsUpdate = true;
    return !karteFehlt || n > 0;
  }

  private heckenBlumenSetzen(x: number, y: number): boolean {
    const HART = (k: number) => k === 1 || k === 2 || k === 7 || k === 11;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sk = new THREE.Vector3(), farbe = new THREE.Color();
    let karteFehlt = false;
    // Hecken: Rasenpunkte 1,6 m vom Rand zu Straße/Gehweg/Parkplatz, nur in zusammenhängenden Abschnitten (Rauschen 35 m)
    if (!this.ohneGehoelz) { const R = this.handy ? 45 : 85, s = 2.4, max = this.hecken.instanceMatrix.count; let n = 0;
      for (let j = Math.floor((y - R) / s); j <= Math.ceil((y + R) / s) && n < max; j++) for (let i = Math.floor((x - R) / s); i <= Math.ceil((x + R) / s) && n < max; i++) {
        const px = i * s + 1.2, py = j * s + 1.2;
        if (Math.hypot(px - x, py - y) > R || glatt(px + 300, py, 35) < 0.5 || kahl(px, py)) continue;
        const k = this.klasse(px, py); if (k < 0) { karteFehlt = true; continue; } if (!GRAS(k)) continue;
        let bx = 0, by = 0, hart = 0;
        for (let w = 0; w < 8; w++) { const ax = Math.cos(w * 0.785), ay = Math.sin(w * 0.785); const kk = this.klasse(px + ax * 1.6, py + ay * 1.6);
          if (HART(kk)) { bx += ax; by += ay; hart++; } else if (!GRAS(kk) && kk >= 0) hart = -99; }
        if (hart < 1 || hart > 4) continue; // genau an einer Kante, nicht an Ecken/Inseln
        const w = Math.atan2(by, bx);
        p.set(px, this.hoehe(px, py) - 0.05, -py); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, w + Math.PI / 2);
        sk.set(s * 1.12, 1.0 + glatt(px, py + 99, 20) * 0.5, 0.9);
        this.hecken.setMatrixAt(n, m.compose(p, q, sk));
        const t = 0.8 + h2(i * 7, j * 5) * 0.2; this.hecken.setColorAt(n, farbe.setRGB(t, t, t));
        n++;
      }
      this.hecken.count = n; this.heckenKern.count = n; this.hecken.instanceMatrix.needsUpdate = true; if (this.hecken.instanceColor) this.hecken.instanceColor.needsUpdate = true; }
    // Wildblumen in Nestern (Rauschen 9 m > 0,8), je Nest eine Farbe: Mohn, Rainfarn, Kornblume, Margerite, Lichtnelke
    { const R = this.handy ? 22 : 45, s = 0.7, max = this.blumen.instanceMatrix.count; let n = 0;
      const FARBEN = [[0.95, 0.16, 0.1], [0.95, 0.75, 0.15], [0.32, 0.4, 0.95], [0.95, 0.95, 0.9], [0.9, 0.4, 0.65]];
      for (let j = Math.floor((y - R) / s); j <= Math.ceil((y + R) / s) && n < max; j++) for (let i = Math.floor((x - R) / s); i <= Math.ceil((x + R) / s) && n < max; i++) {
        const px = (i + h2(i * 3, j)) * s, py = (j + h2(i, j * 3)) * s;
        if (Math.hypot(px - x, py - y) > R) continue;
        const beet = glatt(px - 77, py + 31, 9); if (beet < 0.8 || h2(i * 11, j * 7) < 0.35) continue; // verwildert: lückig
        const k = this.klasse(px, py); if (k < 0) { karteFehlt = true; continue; } if (!GRAS(k)) continue;
        if (!GRAS(this.klasse(px + 1.5, py)) || !GRAS(this.klasse(px - 1.5, py)) || !GRAS(this.klasse(px, py + 1.5)) || !GRAS(this.klasse(px, py - 1.5))) continue;
        const gr = 0.7 + (beet - 0.8) * 2 + h2(j, i) * 0.3;
        p.set(px, this.hoehe(px, py) - 0.02, -py); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, h2(i * 9, j) * 6.28); sk.set(gr, Math.min(GRAS_HOCH, 0.2 + h2(j * 5, i) * 0.16) / FORM_HOCH, gr);
        this.blumen.setMatrixAt(n, m.compose(p, q, sk));
        const f = FARBEN[Math.floor(h2(Math.floor((px - 77) / 9), Math.floor((py + 31) / 9)) * FARBEN.length)];
        this.blumen.setColorAt(n, farbe.setRGB(f[0], f[1], f[2]));
        n++;
      }
      this.blumen.count = n; this.blumen.instanceMatrix.needsUpdate = true; if (this.blumen.instanceColor) this.blumen.instanceColor.needsUpdate = true; }
    return !karteFehlt;
  }
}
