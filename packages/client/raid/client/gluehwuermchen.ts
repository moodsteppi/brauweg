// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/gluehwuermchen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Glühwürmchen (Aufgabe 8d5a20c9, Wunsch Tom 23.12.): in der Dämmerung und nachts kleine Gruppen über den Grünflächen – Wall,
// Cheltenhampark, Gärten – und an den Bäumen der Kirchhöfe. Tagsüber und bei Regen keine.
//
// Ein Zeichenaufruf (THREE.Points), alle Bewegung im Shader; auf der CPU nur neu setzen, wenn die Kamera 5 m weiter ist.
// Orte entstehen aus der Bodenkarte (Stadt.klasseBei: 4/10 Gras), den Baumdaten und den Straßennamen („…kirchhof“), fest aus dem
// Ort gerechnet: jeder Spieler sieht dieselben Gruppen.
// Nicht verwechselbar: Gelbgrün, winzig, weich an und aus (Zombieaugen rot und paarweise, Mündungsfeuer orange und schlagartig,
// Beute orange am Boden). Kein Licht in der Szene, also fällt auch keins auf Figuren. Dass sie ausweichen, sieht man nur im
// Umkreis von 14 m – ferne Schwärme sollen niemanden verraten, der dort im Dunkeln steht.
// Abschalten: ?ohnegluehwuermchen
import * as THREE from 'three';
import { lage, wetterBei } from './wetterplan.ts';

type Ort = { x: number; y: number };

export interface GluehAnschluss {
  handy: boolean;
  /** Handy und Onboard: weniger Tiere, kleinerer Umkreis */
  sparsam: boolean;
  /** Bodenklasse in Datenkoordinaten, -1 = Kachel noch nicht da */
  klasse: (x: number, y: number) => number;
  hoehe: (x: number, y: number) => number;
  imHaus: (x: number, y: number) => boolean;
  baeume: readonly (readonly number[])[];
  strassen: readonly { n?: string; p: readonly (readonly number[])[] }[];
  /** 0 Tag … 1 Nacht */
  nacht: { value: number };
  /** Rundenzeit in Sekunden bei Tempo 1 (fürs Wetter), null = keine Runde */
  zeit: () => number | null;
  /** Startzahl des Wetters und festgehaltenes Wetter (wetter.ts), null = Wetter abgeschaltet */
  wetter: () => { saat: number; fest: number | null } | null;
  /** eigene Figur (three-Koordinaten) */
  ich: () => THREE.Vector3;
  /** wer sie sonst aufscheucht: andere Spieler und Zombies (Datenkoordinaten) */
  andere: () => Iterable<Ort>[];
}

/** Ab dieser Dunkelheit (rund 19:35 bzw. bis 6:25 Uhr) kommen die ersten, ab etwa 0,7 sind alle da */
const AB_DUNKEL = 0.3;
const ZELLE = 9.5, STOERWEITE = 14;
const GRAS = (k: number) => k === 4 || k === 10;
const h2 = (x: number, y: number) => { let h = Math.imul(Math.floor(x) | 0, 374761393) ^ Math.imul(Math.floor(y) | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Regenstärke 0…1, dieselbe Rechnung wie im Bild (wetter.ts): Rundenzeit bei Tempo 1 (null = keine Runde, trocken) und Startzahl der Runde.
 *  Ein festgehaltenes Wetter (?wetter=regen, Proben) geht vor. Ohne Wetter (?ohnewetter) bleibt es trocken. */
export const regenBei = (zeit: number | null, wetter: { saat: number; fest: number | null } | null) =>
  !wetter ? 0 : wetter.fest !== null ? lage(wetter.fest).regen : zeit === null ? 0 : wetterBei(zeit, wetter.saat).regen;

const VERTEX = (n: number) => /* glsl */ `
  attribute vec4 keim;
  uniform float uZeit, uNacht, uTrocken, uPunkt, uWeit, uNebel;
  uniform vec3 uStoerer[${n}]; // x, z, Stärke
  varying float vHell;
  void main() {
    vec4 w = keim * 6.2831853;
    vec3 p = position;
    // Schweben: zwei langsame Schwingungen je Achse, höchstens ~0,5 m/s
    p.x += 0.72 * sin(uZeit * 0.31 + w.x) + 0.28 * sin(uZeit * 0.83 + w.y);
    p.z += 0.72 * sin(uZeit * 0.27 + w.z) + 0.28 * sin(uZeit * 0.74 + w.x);
    p.y += 0.22 * sin(uZeit * 0.47 + w.w) + 0.06 * sin(uZeit * 1.9 + w.y);
    // Glimmen im eigenen Takt (3,2–6,5 s): weich an, weich aus, dann Pause
    float takt = fract(uZeit / mix(3.2, 6.5, keim.w) + keim.z);
    float glimm = smoothstep(0.0, 0.24, takt) * (1.0 - smoothstep(0.45, 0.8, takt));
    // Ausweichen: zur Seite und nach oben, dabei fast dunkel; Richtung nahe der Mitte weich, sonst sprängen sie beim Durchlaufen
    vec3 weg = vec3(0.0);
    float scheu = 0.0;
    for (int i = 0; i < ${n}; i++) {
      vec2 d = p.xz - uStoerer[i].xy;
      float l2 = dot(d, d), s = 1.0 - smoothstep(0.0, 3.0, sqrt(l2));
      s *= uStoerer[i].z;
      weg += vec3(d.x, 0.0, d.y) / sqrt(l2 + 0.5) * s * 1.7 + vec3(0.0, s * 0.8, 0.0);
      scheu = max(scheu, s);
    }
    p += weg * min(1.0, 2.2 / max(length(weg), 0.001));
    vec4 mv = viewMatrix * vec4(p, 1.0);
    float ab = length(mv.xyz), nebel = ab * uNebel, gross = 0.3 * uPunkt * projectionMatrix[1][1] / max(-mv.z, 0.1);
    float da = smoothstep(0.0, 0.15, uNacht - mix(${AB_DUNKEL.toFixed(2)}, 0.58, keim.y)); // jedes hat seine Stunde
    vHell = glimm * da * uTrocken * (1.0 - 0.8 * scheu) * (1.0 - smoothstep(uWeit * 0.65, uWeit, ab)) * smoothstep(0.9, 2.2, ab)
      * exp(-nebel * nebel) * min(1.0, gross / 3.5);
    gl_Position = vHell < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv; // dunkle kosten keinen Bildpunkt
    gl_PointSize = clamp(gross, 3.5, 44.0);
  }`;

const FRAGMENT = /* glsl */ `
  varying float vHell;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0) discard;
    float hof = exp(-r * r * 6.0) * (1.0 - r), kern = 1.0 - smoothstep(0.1, 0.34, r);
    gl_FragColor = vec4((vec3(0.30, 0.52, 0.05) * hof * 0.9 + vec3(0.80, 1.0, 0.22) * kern) * vHell, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Gluehwuermchen {
  readonly punkte: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly max: number;
  private readonly weit: number;
  private readonly stoerer: THREE.Vector3[];
  private readonly baumRaster = new Map<number, number[]>();
  /** Bäume höchstens 25 m neben einem Kirchhof: dort auch auf Pflaster */
  private readonly kirchbaeume: number[] = [];
  private letzt = { x: 1e9, y: 1e9 };
  private warte = 0;
  private readonly fertig = new Map<number, number[]>();
  private fehlt = false;

  constructor(private readonly an: GluehAnschluss) {
    this.max = an.handy ? 60 : an.sparsam ? 100 : 240;
    this.weit = an.handy ? 28 : an.sparsam ? 34 : 46;
    this.stoerer = Array.from({ length: an.sparsam ? 4 : 8 }, () => new THREE.Vector3());
    const hoefe = an.strassen.filter((s) => /kirchhof/i.test(s.n ?? ''));
    for (const b of an.baeume) {
      const k = this.fach(b[0], b[1]); (this.baumRaster.get(k) ?? this.baumRaster.set(k, []).get(k)!).push(b[0], b[1]);
      if (hoefe.some((s) => s.p.some((q, i) => i > 0 && zurStrecke(b[0], b[1], s.p[i - 1], q) < 25))) this.kirchbaeume.push(b[0], b[1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.max * 3), 3));
    g.setAttribute('keim', new THREE.BufferAttribute(new Float32Array(this.max * 4), 4));
    g.setDrawRange(0, 0);
    const u = { uZeit: { value: 0 }, uNacht: { value: 0 }, uTrocken: { value: 1 }, uPunkt: { value: 540 }, uWeit: { value: this.weit }, uNebel: { value: 0 }, uStoerer: { value: this.stoerer } };
    this.punkte = new THREE.Points(g, new THREE.ShaderMaterial({ name: 'gluehwuermchen', uniforms: u, vertexShader: VERTEX(this.stoerer.length), fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.punkte.name = 'gluehwuermchen'; this.punkte.frustumCulled = false; this.punkte.visible = false;
    const g2 = new THREE.Vector2();
    this.punkte.onBeforeRender = (r) => { u.uPunkt.value = (r.getRenderTarget()?.height ?? r.getDrawingBufferSize(g2).y) * (an.handy ? 0.7 : 0.62); }; // Handy: kleiner Schirm, etwas größer
  }

  private fach(x: number, y: number) { return Math.floor(x / 9) * 100003 + Math.floor(y / 9); }

  /** jedes Bild; am Tag und bei Regen kehrt es sofort zurück */
  aktualisieren(dt: number, kamera: THREE.Camera, nebel: number) {
    const u = this.punkte.material.uniforms, nacht = this.an.nacht.value;
    const trocken = nacht > AB_DUNKEL ? 1 - THREE.MathUtils.smoothstep(regenBei(this.an.zeit(), this.an.wetter()), 0.02, 0.3) : 0;
    if (trocken <= 0) { this.punkte.visible = false; return; }
    const kx = kamera.position.x, ky = -kamera.position.z;
    this.warte -= dt;
    if (this.warte <= 0 && Math.hypot(kx - this.letzt.x, ky - this.letzt.y) > 5) {
      if (this.setzen(kx, ky)) { this.letzt.x = kx; this.letzt.y = ky; } else this.warte = 0.5; // Bodenkarte lädt noch
    }
    this.punkte.visible = this.punkte.geometry.drawRange.count > 0;
    if (!this.punkte.visible) return;
    u.uZeit.value += dt; u.uNacht.value = nacht; u.uTrocken.value = trocken; u.uNebel.value = nebel;
    // Störer: ich selbst, dazu die nächsten im Umkreis; zum Rand hin schwächer, damit keiner sichtbar in die Liste springt
    const nah: { x: number; y: number; d: number }[] = [];
    for (const l of this.an.andere()) for (const { x, y } of l) { const d = Math.hypot(x - kx, y - ky); if (d < STOERWEITE) nah.push({ x, y, d }); }
    if (nah.length >= this.stoerer.length) nah.sort((a, b) => a.d - b.d);
    const ich = this.an.ich(); this.stoerer[0].set(ich.x, ich.z, 1);
    for (let i = 1; i < this.stoerer.length; i++) { const s = nah[i - 1]; if (s) this.stoerer[i].set(s.x, -s.y, 1 - THREE.MathUtils.smoothstep(s.d, STOERWEITE - 4, STOERWEITE)); else this.stoerer[i].z = 0; }
  }

  /** Gruppen um (x, y) neu setzen; falsch, wenn eine Bodenkarte noch fehlt */
  private setzen(x: number, y: number): boolean {
    const R = this.weit + 5, nah: { d: number; tiere: number[] }[] = [];
    this.fehlt = false;
    if (this.fertig.size > 3000) this.fertig.clear();
    // Fertige Gruppen bleiben gemerkt: beim Laufen wird nur der neue Rand gerechnet
    const gruppe = (nr: number, px: number, py: number, rechnen: () => number[]) => {
      const d = Math.hypot(px - x, py - y); if (d > R) return;
      let tiere = this.fertig.get(nr);
      if (!tiere) { const vor = this.fehlt; this.fehlt = false; tiere = rechnen(); if (!this.fehlt) this.fertig.set(nr, tiere); this.fehlt ||= vor; }
      if (tiere.length) nah.push({ d, tiere });
    };
    for (let j = Math.floor((y - R) / ZELLE); j <= Math.floor((y + R) / ZELLE); j++) for (let i = Math.floor((x - R) / ZELLE); i <= Math.floor((x + R) / ZELLE); i++) {
      const px = (i + h2(i * 3 + 1, j)) * ZELLE, py = (j + h2(i, j * 3 + 2)) * ZELLE;
      gruppe((i + 5000) * 10000 + j + 5000, px, py, () => {
        // kein schmaler Grünstreifen an der Fahrbahn; am liebsten unter Bäumen
        if (![[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([a, b]) => this.gras(px + a, py + b)) || h2(i * 7 + 5, j * 11) > (this.baumNah(px, py) ? 0.95 : 0.5)) return [];
        return this.tiere(px, py, 0.7, 2.7, false);
      });
    }
    for (let i = 0; i < this.kirchbaeume.length; i += 2) {
      const px = this.kirchbaeume[i], py = this.kirchbaeume[i + 1];
      if (h2(px * 3, py * 5) < 0.8) gruppe(-1 - i, px, py, () => this.tiere(px, py, 0.9, 3.0, true));
    }
    nah.sort((a, b) => a.d - b.d);
    const { position, keim } = this.punkte.geometry.attributes as Record<string, THREE.BufferAttribute>;
    let n = 0;
    for (const { tiere: t } of nah) for (let k = 0; k < t.length && n < this.max; k += 7, n++) { position.setXYZ(n, t[k], t[k + 1], t[k + 2]); keim.setXYZW(n, t[k + 3], t[k + 4], t[k + 5], t[k + 6]); }
    this.punkte.geometry.setDrawRange(0, n);
    position.needsUpdate = keim.needsUpdate = true;
    return !this.fehlt;
  }

  private gras(x: number, y: number) { const k = this.an.klasse(x, y); if (k < 0) this.fehlt = true; return GRAS(k); }

  /** Eine Gruppe um (gx, gy), je Tier Ort (three) und vier Zufallswerte; frei = auch über Pflaster */
  private tiere(gx: number, gy: number, h0: number, h1: number, frei: boolean): number[] {
    const aus: number[] = [], zahl = (this.an.sparsam ? 5 : 7) + Math.floor(h2(gx * 17, gy * 13) * (this.an.sparsam ? 3 : 6));
    for (let k = 0; k < zahl; k++) {
      const z = (a: number) => h2(gx * 31 + k * 17 + a * 101, gy * 29 - k * 13 + a * 57);
      const w = z(1) * 6.2832, r = Math.sqrt(z(2)) * 2.5, px = gx + Math.cos(w) * r, py = gy + Math.sin(w) * r;
      if (!frei && !this.gras(px, py)) continue;
      // Boden im Bereich, den es durchschwebt: höchste Stelle zählt (Wallböschung), Häuser scheiden aus
      let boden = -1e9, haus = false;
      for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { haus ||= this.an.imHaus(px + a, py + b); boden = Math.max(boden, this.an.hoehe(px + a, py + b)); }
      if (!haus) aus.push(px, boden + h0 + z(3) * (h1 - h0), -py, z(4), z(5), z(6), z(7));
    }
    return aus;
  }

  private baumNah(x: number, y: number): boolean {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const l = this.baumRaster.get(this.fach(x + i * 9, y + j * 9)) ?? [];
      for (let b = 0; b < l.length; b += 2) if (Math.hypot(l[b] - x, l[b + 1] - y) < 9) return true;
    }
    return false;
  }
}

function zurStrecke(x: number, y: number, a: readonly number[], b: readonly number[]) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}
