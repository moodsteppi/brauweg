// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/rasen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Rasen in 3D: Grasbüschel nah um die Kamera und Sträucher in den Grünflächen (Robin 12.12.: „Parkanlagen sehen noch sehr low aus“).
// Beides als InstancedMesh, platziert nach der Bodenkarte (Stadt.klasseBei: 4/10 Gras). Büschel nur nah (PC 26 m, Handy 13 m) und
// mit Wind; Sträucher weiter (PC 90 m, Handy 45 m), an Wegrändern gehäuft und in Nestern, mit Schatten am PC.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { laubTextur } from './baeume.ts';
import { KISTEN_HELL } from './kisten.ts';
import { blumenHalme, bueschelHalme, halmStoff } from './gebuesch/gras.ts';

const GRAS = (k: number) => k === 4 || k === 10;
const h2 = (x: number, y: number) => { let h = Math.imul(Math.floor(x) | 0, 374761393) ^ Math.imul(Math.floor(y) | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const glatt = (x: number, y: number, s: number) => { // weiches Wertrauschen 0..1
  const fx = x / s, fy = y / s, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b;
};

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

/** Laubstreu unter Bäumen: verstreute kleine Blätter (braun/ocker/oliv), zur Mitte dichter, zum Rand ausfransend (13.12.) */
function streuTextur(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  let s = 41; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const farben = [[176, 118, 56], [204, 146, 66], [150, 98, 50], [160, 146, 72], [214, 170, 82], [128, 86, 46]];
  for (let i = 0; i < 1300; i++) {
    const w = z() * 6.283, r = Math.pow(z(), 0.85) * 120, x = 128 + Math.cos(w) * r, y = 128 + Math.sin(w) * r;
    const f = farben[Math.floor(z() * farben.length)], hell = 0.8 + z() * 0.35, l = 4.5 + z() * 4.5;
    g.save(); g.translate(x, y); g.rotate(z() * 6.28);
    g.fillStyle = `rgb(${Math.round(f[0] * hell)},${Math.round(f[1] * hell)},${Math.round(f[2] * hell)})`;
    g.beginPath(); g.ellipse(0, 0, l, l * 0.55, 0, 0, 6.29); g.fill();
    g.strokeStyle = 'rgba(40,28,16,0.5)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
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

export class Rasen {
  readonly gruppe = new THREE.Group();
  private bueschel: THREE.InstancedMesh;
  /** zusätzliche Halme bis 12 m (nur PC) */ private dicht: THREE.InstancedMesh | null = null;
  private straeucher: THREE.InstancedMesh;
  private hecken: THREE.InstancedMesh;
  private blumen: THREE.InstancedMesh;
  private heckenKern: THREE.InstancedMesh;
  private streu: THREE.InstancedMesh;
  private baumRaster = new Map<number, number[]>();
  private letzt = { bx: 1e9, by: 1e9, sx: 1e9, sy: 1e9 };
  private wind = { value: 0 };
  /** Sträucher und Hecken stellt gebuesch/ (dann hier keine) */
  private ohneGehoelz = false;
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
    // Halme und Blüten als Geometrie (gebuesch/gras.ts) statt der Bildkarten von vorher
    const halme = halmStoff(this.wind);
    this.bueschel = new THREE.InstancedMesh(bueschelHalme(handy), halme, handy ? 1800 : 7000);
    if (!handy) { this.dicht = new THREE.InstancedMesh(bueschelHalme(false, true), halme, 2400); this.dicht.count = 0; this.dicht.receiveShadow = true; this.dicht.frustumCulled = false; this.dicht.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(2400 * 3).fill(1), 3); this.gruppe.add(this.dicht); }
    this.bueschel.count = 0; this.bueschel.receiveShadow = true; this.bueschel.frustumCulled = false;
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
    this.blumen = new THREE.InstancedMesh(blumenHalme(handy), halme, handy ? 500 : 2000);
    this.blumen.count = 0; this.blumen.receiveShadow = true; this.blumen.frustumCulled = false;
    // Instanzfarben gleich anlegen: sonst entsteht beim ersten setColorAt ein neues Programm (USE_INSTANCING_COLOR) –
    // das Vorab-Übersetzen am Ladebildschirm kannte es nicht, Ruckler beim Landen (13.12.)
    // Laubstreu: flache Flecken knapp über dem Boden, Tiefenversatz gegen Flimmern, kein Schattenwurf
    const stm = new THREE.MeshStandardMaterial({ map: streuTextur(), alphaTest: 0.5, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const sf = new THREE.PlaneGeometry(1, 1); sf.rotateX(-Math.PI / 2);
    this.streu = new THREE.InstancedMesh(sf, stm, handy ? 300 : 1200);
    this.streu.count = 0; this.streu.receiveShadow = true; this.streu.frustumCulled = false;
    for (const im of [this.bueschel, this.straeucher, this.hecken, this.blumen, this.streu]) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 3).fill(1), 3);
    this.gruppe.add(this.streu, this.bueschel, this.straeucher, this.heckenKern, this.hecken, this.blumen);
  }

  /** Wind (jedes Bild) */
  zeit(t: number) { this.wind.value = t; }
  /** x,y = Kamera in Datenkoordinaten; gedrosselt aufrufen (setzt nur nach Bewegung neu) */
  aktualisieren(x: number, y: number) {
    const { letzt } = this;
    if (Math.hypot(x - letzt.bx, y - letzt.by) > 5) { if (this.bueschelSetzen(x, y)) { letzt.bx = x; letzt.by = y; } }
    if (Math.hypot(x - letzt.sx, y - letzt.sy) > 15) { if ((this.ohneGehoelz || this.straeucherSetzen(x, y)) && this.heckenBlumenSetzen(x, y) && this.streuSetzen(x, y)) { letzt.sx = x; letzt.sy = y; } }
  }

  /** Laubstreu: je Baum im Rasen 3–5 Flecken 1,4–2,6 m unter der Krone (bis 3,2 m vom Stamm) */
  private streuSetzen(x: number, y: number): boolean {
    const R = this.handy ? 40 : 75, max = this.streu.instanceMatrix.count;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sk = new THREE.Vector3(), farbe = new THREE.Color();
    let n = 0, karteFehlt = false;
    for (let gy = Math.floor((y - R) / 16); gy <= Math.floor((y + R) / 16); gy++) for (let gx = Math.floor((x - R) / 16); gx <= Math.floor((x + R) / 16); gx++) {
      const l = this.baumRaster.get(gx * 100003 + gy); if (!l) continue;
      for (let b = 0; b < l.length && n < max; b += 2) {
        const bx = l[b], by = l[b + 1]; if (Math.hypot(bx - x, by - y) > R) continue;
        const zahl = 3 + Math.floor(h2(bx * 7, by * 3) * 3);
        for (let k = 0; k < zahl && n < max; k++) {
          const w = h2(bx + k * 13, by - k * 7) * 6.283, r = 0.3 + h2(bx * 3 + k, by * 5 - k) * 2.0;
          const px = bx + Math.cos(w) * r, py = by + Math.sin(w) * r;
          const kl = this.klasse(px, py); if (kl < 0) { karteFehlt = true; continue; } if (!GRAS(kl) || this.frei(px, py)) continue;
          const gr = 1.8 + h2(px * 11, py * 13) * 1.4;
          p.set(px, this.hoehe(px, py) + 0.025, -py); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, h2(py, px) * 6.28); sk.set(gr * (0.7 + h2(py, px * 3) * 0.6), 1, gr * (0.6 + h2(px, py * 3) * 0.6));
          this.streu.setMatrixAt(n, m.compose(p, q, sk));
          const t = 0.72 + h2(px * 5, py * 7) * 0.3; this.streu.setColorAt(n, farbe.setRGB(t * 0.86, t * 0.8, t * 0.72));
          n++;
        }
      }
    }
    this.streu.count = n;
    this.streu.instanceMatrix.needsUpdate = true; if (this.streu.instanceColor) this.streu.instanceColor.needsUpdate = true;
    return !karteFehlt || n > 0;
  }

  private bueschelSetzen(x: number, y: number): boolean {
    const R = this.handy ? 13 : 26, s = this.handy ? 0.85 : 0.55, max = this.bueschel.instanceMatrix.count;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sk = new THREE.Vector3(), farbe = new THREE.Color();
    const { dicht: nah } = this; let nn = 0; // Name im Weg: dicht heißt unten das Rauschen
    let n = 0, karteFehlt = false;
    const x0 = Math.floor((x - R) / s), x1 = Math.ceil((x + R) / s), y0 = Math.floor((y - R) / s), y1 = Math.ceil((y + R) / s);
    for (let j = y0; j <= y1 && n < max; j++) for (let i = x0; i <= x1 && n < max; i++) {
      const px = (i + h2(i, j * 3 + 1)) * s, py = (j + h2(i * 5 + 2, j)) * s;
      const d = Math.hypot(px - x, py - y); if (d > R) continue;
      // Büschelnester: in dünnen Stellen fehlt jedes zweite, an Kanten (kein Gras nebenan) keine
      const dicht = glatt(px, py, 6);
      if (h2(i * 7, j * 11) > 0.35 + dicht * 0.65) continue;
      const k = this.klasse(px, py); if (k < 0) { karteFehlt = true; continue; } if (!GRAS(k)) continue;
      if (!GRAS(this.klasse(px + 0.6, py)) || !GRAS(this.klasse(px, py + 0.6)) || !GRAS(this.klasse(px - 0.6, py)) || !GRAS(this.klasse(px, py - 0.6))) continue;
      const rand = 1 - Math.max(0, (d - R * 0.7) / (R * 0.3)); // am Rand des Kreises kleiner werden statt hart aufhören
      const gr = (0.6 + h2(i * 3, j * 7) * 0.8 + dicht * 0.4) * rand;
      p.set(px, this.hoehe(px, py) - 0.02, -py); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, h2(i, j) * 6.28); sk.set(gr, gr * (0.35 + h2(j, i) * 0.25 + (dicht > 0.7 ? 0.5 : 0)), gr);
      this.bueschel.setMatrixAt(n, m.compose(p, q, sk));
      const t = 0.75 + h2(i * 13, j * 17) * 0.5, gelb = glatt(px + 50, py, 9) > 0.62 ? 0.25 : 0;
      this.bueschel.setColorAt(n, farbe.setRGB(t * (1 + gelb * 0.6), t, t * (1 - gelb)));
      if (nah && d < 17 && nn < nah.instanceMatrix.count) { nah.setMatrixAt(nn, m); nah.setColorAt(nn++, farbe); } // 12 m und 5 m, die die Kamera bis zum nächsten Setzen läuft
      n++;
    }
    if (nah) { nah.count = nn; nah.instanceMatrix.needsUpdate = true; nah.instanceColor!.needsUpdate = true; }
    this.bueschel.count = n;
    this.bueschel.instanceMatrix.needsUpdate = true; if (this.bueschel.instanceColor) this.bueschel.instanceColor.needsUpdate = true;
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
    // Blumenbeete: rundliche Flecken (Rauschen 9 m > 0,8) im Rasen, je Beet eine Farbe
    { const R = this.handy ? 22 : 45, s = 0.7, max = this.blumen.instanceMatrix.count; let n = 0;
      const FARBEN = [[1, 0.25, 0.2], [1, 0.85, 0.2], [0.75, 0.35, 1], [1, 1, 1], [1, 0.5, 0.75], [1, 0.55, 0.15]];
      for (let j = Math.floor((y - R) / s); j <= Math.ceil((y + R) / s) && n < max; j++) for (let i = Math.floor((x - R) / s); i <= Math.ceil((x + R) / s) && n < max; i++) {
        const px = (i + h2(i * 3, j)) * s, py = (j + h2(i, j * 3)) * s;
        if (Math.hypot(px - x, py - y) > R) continue;
        const beet = glatt(px - 77, py + 31, 9); if (beet < 0.8) continue;
        const k = this.klasse(px, py); if (k < 0) { karteFehlt = true; continue; } if (!GRAS(k)) continue;
        if (!GRAS(this.klasse(px + 1.5, py)) || !GRAS(this.klasse(px - 1.5, py)) || !GRAS(this.klasse(px, py + 1.5)) || !GRAS(this.klasse(px, py - 1.5))) continue;
        const gr = 0.7 + (beet - 0.8) * 2 + h2(j, i) * 0.3;
        p.set(px, this.hoehe(px, py) - 0.02, -py); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, h2(i * 9, j) * 6.28); sk.set(gr, gr, gr);
        this.blumen.setMatrixAt(n, m.compose(p, q, sk));
        const f = FARBEN[Math.floor(h2(Math.floor((px - 77) / 9), Math.floor((py + 31) / 9)) * FARBEN.length)];
        this.blumen.setColorAt(n, farbe.setRGB(f[0], f[1], f[2]));
        n++;
      }
      this.blumen.count = n; this.blumen.instanceMatrix.needsUpdate = true; if (this.blumen.instanceColor) this.blumen.instanceColor.needsUpdate = true; }
    return !karteFehlt;
  }
}
