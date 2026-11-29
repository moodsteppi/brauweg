/**
 * Leben auf der Insel: Leute und Träger, die über die Straßen laufen (mit
 * Gehanimation im Vertex-Shader: Beine und Arme schwingen um Hüfte und
 * Schulter), und ein paar Möwenschwärme über der Küste.
 *
 * Kommt vom Kern eine Liste `welt.leute`, zeigt die Bühne genau diese. Sonst
 * erzeugt sie selbst Fußgänger entlang der Straßen.
 */

import * as THREE from 'three';

import { Bauer } from './geometrie';
import { hoeheAn } from './gelaende';
import { Instanzen, hash01, kugelSichtbar } from './instanzen';
import { patche, type Gemeinsam } from './shader';
import { zufallsquelle } from './testwelt';
import type { Bild, Teil } from './typen';
import type { Qualitaet, WeltDaten } from './welt';

const HAUT = '#e8b48a';

/** Figur, 1 Einheit hoch. aTeil: 1/2 Beine, 3/4 Arme, 5 Kiste; aGlanz = Hemd (nimmt die Instanzfarbe). */
function figur(lod: number): THREE.BufferGeometry {
  const b = new Bauer();
  const hose = '#4a3f36';
  b.mitStil({ teil: 1 }, () => b.quader(-0.08, 0, 0, 0.12, 0.46, 0.14, hose));
  b.mitStil({ teil: 2 }, () => b.quader(0.08, 0, 0, 0.12, 0.46, 0.14, hose));
  b.mitStil({ glanz: 1 }, () => {
    b.quader(0, 0.44, 0, 0.32, 0.36, 0.2, '#ffffff');
    if (lod === 0) {
      b.mitStil({ teil: 3, glanz: 1 }, () => b.quader(-0.21, 0.46, 0, 0.09, 0.32, 0.11, '#ffffff'));
      b.mitStil({ teil: 4, glanz: 1 }, () => b.quader(0.21, 0.46, 0, 0.09, 0.32, 0.11, '#ffffff'));
    }
  });
  b.quader(0, 0.78, 0, 0.1, 0.05, 0.1, HAUT);
  if (lod === 0) b.klumpen(0, 0.92, 0, 0.12, HAUT, zufallsquelle(3), 0.05, 0, 1.1, 0.9);
  else b.quader(0, 0.82, 0, 0.2, 0.2, 0.2, HAUT);
  // Hut
  b.zylinder(0, 1.0, 0, 0.17, 0.025, 7, '#6b4a2f');
  b.zylinder(0, 1.02, 0, 0.1, 0.08, 7, '#6b4a2f', 0.09);
  // Kiste auf dem Rücken
  b.mitStil({ teil: 5 }, () => {
    b.quader(0, 0.62, -0.2, 0.26, 0.22, 0.2, '#a77b4a');
    b.quader(0, 0.73, -0.2, 0.27, 0.025, 0.21, '#7d5a36');
  });
  return b.geometrie();
}

const GEHEN = /* glsl */ `
#ifdef USE_INSTANCING_COLOR
vColor.rgb = mix(color.rgb, color.rgb * instanceColor, aGlanz);
#endif
{
  float geht = aExtra.y;
  float t = uZeit * 9.0 + aExtra.x * 6.283;
  float sw = sin(t) * 0.6 * geht;
  float teil = aTeil;
  if (teil > 0.5 && teil < 2.5) {
    float a = teil < 1.5 ? sw : -sw;
    float y = transformed.y - 0.46;
    float z = transformed.z;
    transformed.y = 0.46 + y * cos(a) - z * sin(a);
    transformed.z = y * sin(a) + z * cos(a);
  } else if (teil > 2.5 && teil < 4.5) {
    float a = (teil < 3.5 ? -sw : sw) * (1.0 - aExtra.z * 0.6);
    a -= aExtra.z * 0.4;
    float y = transformed.y - 0.76;
    float z = transformed.z;
    transformed.y = 0.76 + y * cos(a) - z * sin(a);
    transformed.z = y * sin(a) + z * cos(a);
  } else if (teil > 4.5) {
    transformed *= step(0.5, aExtra.z);
  }
  transformed.y += abs(sin(t)) * 0.04 * geht;
}
`;

const FLUEGEL = /* glsl */ `
{
  float t = uZeit * 7.0 + aExtra.x * 6.283;
  float schlag = sin(t) * 0.7 * aExtra.y + 0.15 * (1.0 - aExtra.y);
  if (aTeil > 0.5) {
    float seite = aTeil < 1.5 ? 1.0 : -1.0;
    float a = schlag * seite;
    float y = transformed.y;
    float z = transformed.z;
    transformed.y = y * cos(a) + z * sin(a);
    transformed.z = -y * sin(a) + z * cos(a);
  }
}
`;

function moewe(): THREE.BufferGeometry {
  const b = new Bauer();
  b.quader(0, -0.05, 0, 0.5, 0.1, 0.12, '#f4f4f0');
  b.quader(0.28, -0.03, 0, 0.1, 0.06, 0.06, '#f0b040');
  b.quader(-0.3, -0.03, 0, 0.14, 0.03, 0.14, '#d8d8d4');
  b.mitStil({ teil: 1 }, () => {
    b.dreieck([0.12, 0, 0.04], [-0.12, 0, 0.04], [0, 0, 0.62], '#eeeeea');
    b.dreieck([-0.12, 0, 0.04], [0.12, 0, 0.04], [0, 0, 0.62], '#b8bcc0');
    b.dreieck([0.04, 0, 0.45], [-0.06, 0, 0.45], [-0.02, 0, 0.62], '#3a3a3a');
  });
  b.mitStil({ teil: 2 }, () => {
    b.dreieck([-0.12, 0, -0.04], [0.12, 0, -0.04], [0, 0, -0.62], '#eeeeea');
    b.dreieck([0.12, 0, -0.04], [-0.12, 0, -0.04], [0, 0, -0.62], '#b8bcc0');
  });
  return b.geometrie();
}

interface Laeufer {
  x: number;
  y: number;
  nx: number;
  ny: number;
  t: number;
  tempo: number;
  traegt: boolean;
  phase: number;
  farbe: THREE.Color;
  /** Pause an einem Halt (Sekunden). */
  rast: number;
  /** Länge der laufenden Pause, für die Wende. */
  rastDauer: number;
  /** Steht am Sackgassenende und geht nach der Rast denselben Abschnitt zurück. */
  wendet: boolean;
  kurs: number;
}

/** So lange dauert die Wende am Sackgassenende (Sekunden), danach steht der Läufer still. */
const WENDE = 0.6;
/** Seitlicher Abstand zur Straßenmitte (rechts gehen). */
const SPUR = 0.2;

interface Vogel {
  mx: number;
  mz: number;
  r: number;
  w: number;
  h: number;
  phase: number;
  schwarm: number;
}

const HEMDEN = ['#c0463a', '#3e6aa8', '#e2b24f', '#4f8a3e', '#8a4fa0', '#e8e0d0', '#7a5a3a', '#2f7f8a'];
const ZAHL: Record<Qualitaet, number> = { hoch: 320, mittel: 180, niedrig: 80 };

export class Leben implements Teil {
  readonly objekt = new THREE.Group();
  private stoff: THREE.MeshLambertMaterial;
  private vogelStoff: THREE.MeshLambertMaterial;
  private leute: Instanzen[];
  private voegel: Instanzen;
  private laeufer: Laeufer[] = [];
  private schwaerme: Vogel[] = [];
  private strassen: Uint8Array | null = null;
  private gebaut = false;
  private stufe: Qualitaet = 'hoch';
  private z = zufallsquelle(4242);
  private qm = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private e = new THREE.Euler();

  constructor(g: Gemeinsam) {
    this.objekt.name = 'leben';
    const kopf = 'attribute float aTeil; attribute float aGlanz; attribute vec4 aExtra;';
    this.stoff = patche(new THREE.MeshLambertMaterial({ vertexColors: true }), g, { name: 'brosiedler-leute', vertexKopf: kopf, vertexForm: GEHEN, wolken: true });
    this.vogelStoff = patche(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), g, { name: 'brosiedler-voegel', vertexKopf: kopf, vertexForm: FLUEGEL, wolken: false });
    this.leute = [0, 1].map((lod) => {
      const t = new Instanzen(figur(lod), this.stoff, 600, true);
      t.mesh.castShadow = lod === 0;
      t.mesh.receiveShadow = true;
      this.objekt.add(t.mesh);
      return t;
    });
    this.voegel = new Instanzen(moewe(), this.vogelStoff, 80);
    this.voegel.mesh.castShadow = true;
    this.objekt.add(this.voegel.mesh);
  }

  /**
   * Straßen haben sich geändert: Wer jetzt neben der Straße steht, wird auf
   * eine Straße gesetzt; die Zahl der Läufer folgt dem Netz. Niemand springt,
   * der noch auf einer Straße ist.
   */
  karteGeaendert(w: WeltDaten): void {
    if (!this.gebaut) return;
    this.strassen = w.strasse;
    const felder: number[] = [];
    for (let i = 0; i < w.strasse.length; i++) if (w.strasse[i]) felder.push(i);
    if (!felder.length) {
      this.laeufer = [];
      return;
    }
    for (const l of this.laeufer) {
      const hier = w.strasse[l.y * w.breite + l.x];
      const dort = w.strasse[l.ny * w.breite + l.nx];
      if (hier && dort) continue;
      const f = felder[Math.floor(this.z() * felder.length)];
      l.x = l.nx = f % w.breite;
      l.y = l.ny = Math.floor(f / w.breite);
      l.t = 1;
      l.wendet = false;
    }
    const soll = Math.min(ZAHL[this.stufe], Math.floor(felder.length / 2.2));
    if (this.laeufer.length > soll) this.laeufer.length = soll;
    else this.neueLaeufer(w, felder, soll - this.laeufer.length);
  }

  private neueLaeufer(w: WeltDaten, felder: number[], n: number): void {
    for (let i = 0; i < n; i++) {
      const f = felder[Math.floor(this.z() * felder.length)];
      const x = f % w.breite;
      const y = Math.floor(f / w.breite);
      const l: Laeufer = {
        x,
        y,
        nx: x,
        ny: y,
        t: 1,
        tempo: 0.5 + this.z() * 0.35,
        traegt: this.z() < 0.4,
        phase: this.z(),
        farbe: new THREE.Color(HEMDEN[Math.floor(this.z() * HEMDEN.length)]).multiplyScalar(0.8 + this.z() * 0.3),
        rast: 0,
        rastDauer: 0,
        wendet: false,
        kurs: 0,
      };
      this.waehleZiel(l, w);
      l.t = this.z();
      this.laeufer.push(l);
    }
  }

  private baue(w: WeltDaten, q: Qualitaet): void {
    this.gebaut = true;
    this.stufe = q;
    this.strassen = w.strasse;
    const felder: number[] = [];
    for (let i = 0; i < w.strasse.length; i++) if (w.strasse[i]) felder.push(i);
    this.laeufer = [];
    this.neueLaeufer(w, felder, Math.min(ZAHL[q], Math.floor(felder.length / 2.2)));
    // Möwen: Schwärme über den Küsten (über die Welt verteilt, kreisen langsam).
    this.schwaerme = [];
    const zentren: [number, number][] = [];
    for (let k = 0; k < 40 && zentren.length < 9; k++) {
      const x = 20 + this.z() * (w.breite - 40);
      const y = 20 + this.z() * (w.hoehe - 40);
      const f = Math.floor(y) * w.breite + Math.floor(x);
      if (w.boden[f] !== 0) zentren.push([x, y]);
    }
    zentren.forEach(([x, y], s) => {
      const anzahl = 5 + Math.floor(this.z() * 5);
      for (let i = 0; i < anzahl; i++) {
        this.schwaerme.push({ mx: x, mz: y, r: 3 + this.z() * 5, w: (0.25 + this.z() * 0.2) * (this.z() < 0.5 ? 1 : -1), h: 5 + this.z() * 4, phase: this.z() * 6.28, schwarm: s });
      }
    });
  }

  /** Nächstes Straßenfeld: nicht zurück, außer in der Sackgasse. */
  private waehleZiel(l: Laeufer, w: WeltDaten): void {
    const s = this.strassen!;
    const optionen: [number, number][] = [];
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const x = l.nx + dx;
      const y = l.ny + dy;
      if (x < 0 || y < 0 || x >= w.breite || y >= w.hoehe) continue;
      if (!s[y * w.breite + x]) continue;
      if (x === l.x && y === l.y) continue;
      optionen.push([x, y]);
    }
    if (!optionen.length) {
      // Sackgasse: kurz verschnaufen, dann denselben Abschnitt zurück. Das Vorgängerfeld bleibt
      // bis nach der Rast stehen — überschrieben, sprang der Läufer beim Anhalten auf die
      // Straßenmitte und beim Losgehen auf die andere Spur.
      l.rast = l.rastDauer = 0.5 + this.z() * 2;
      l.wendet = true;
      l.t = 1;
      return;
    }
    l.x = l.nx;
    l.y = l.ny;
    // Geradeaus bevorzugt.
    const [nx, ny] = optionen[Math.floor(this.z() * optionen.length)];
    l.nx = nx;
    l.ny = ny;
    l.t = 0;
  }

  aktualisiere(b: Bild): void {
    const w = b.welt;
    if (!this.gebaut) this.baue(w, b.qualitaet);
    this.stufe = b.qualitaet;
    const zaehler = [0, 0];
    const lodWeit = b.qualitaet === 'hoch' ? 30 : 20;
    const sichtWeit = b.qualitaet === 'niedrig' ? 50 : 85;
    const setze = (x: number, z: number, kurs: number, geht: number, traegt: number, phase: number, c: THREE.Color, groesse: number) => {
      const y = hoeheAn(w, x, z);
      if (!kugelSichtbar(b.frustum, x, y + 0.1, z, 0.3)) return;
      const d = Math.hypot(x - b.kameraPos.x, y - b.kameraPos.y, z - b.kameraPos.z);
      if (d > sichtWeit) return;
      const lod = d < lodWeit ? 0 : 1;
      this.p.set(x, y, z);
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, kurs);
      this.s.setScalar(groesse);
      this.qm.compose(this.p, this.q, this.s);
      if (this.leute[lod].setze(zaehler[lod], this.qm.elements, 0, phase, geht, traegt, 0, c.r, c.g, c.b)) zaehler[lod]++;
    };
    if (w.leute) {
      for (const p of w.leute) {
        const c = new THREE.Color(HEMDEN[p.id % HEMDEN.length]);
        setze(p.x, p.y, Math.PI / 2 - (p.kurs * Math.PI) / 180, p.geht ? 1 : 0, p.traegt ? 1 : 0, hash01(p.id, 3), c, 0.19);
      }
    } else {
      for (const l of this.laeufer) {
        if (l.rast > 0) {
          l.rast -= b.dt;
          if (l.rast <= 0) {
            l.rast = 0;
            if (l.wendet) {
              // Zurück auf dem Abschnitt, auf dem er gekommen ist.
              const { x: ax, y: ay } = l;
              l.x = l.nx;
              l.y = l.ny;
              l.nx = ax;
              l.ny = ay;
              l.t = 0;
              l.wendet = false;
            } else this.waehleZiel(l, w);
          }
        } else {
          l.t += (b.dt * l.tempo) / 1;
          if (l.t >= 1) this.waehleZiel(l, w);
        }
        const t = Math.min(1, l.t);
        const dx = l.nx - l.x;
        const dy = l.ny - l.y;
        // Rechts gehen: seitlicher Versatz quer zur Laufrichtung.
        let ox = -dy * SPUR;
        let oy = dx * SPUR;
        if (l.wendet && (dx || dy)) {
          // Wende am Ende: ein kleiner Bogen von der eigenen auf die Gegenspur, Blick dreht mit.
          const k = Math.min(1, (l.rastDauer - l.rast) / Math.min(WENDE, l.rastDauer)) * Math.PI;
          const c = Math.cos(k);
          const s = Math.sin(k);
          ox = -dy * SPUR * c + dx * SPUR * s;
          oy = dx * SPUR * c + dy * SPUR * s;
          // Tangente des Bogens: anfangs vorwärts, in der Mitte quer, am Ende zurück.
          l.kurs = Math.atan2(dx * c + dy * s, dy * c - dx * s);
        } else if (dx || dy) l.kurs = Math.atan2(dx, dy);
        const x = l.x + 0.5 + dx * t + ox;
        const z = l.y + 0.5 + dy * t + oy;
        setze(x, z, l.kurs, l.rast > 0 ? 0 : 1, l.traegt ? 1 : 0, l.phase, l.farbe, 0.19);
      }
    }
    this.leute[0].schliesse(zaehler[0]);
    this.leute[1].schliesse(zaehler[1]);

    // Möwen
    let nv = 0;
    if (b.qualitaet !== 'niedrig') {
      for (const v of this.schwaerme) {
        const a = v.phase + b.zeit * v.w;
        const x = v.mx + Math.cos(a) * v.r + Math.sin(b.zeit * 0.05 + v.schwarm) * 6;
        const z = v.mz + Math.sin(a) * v.r * 0.7 + Math.cos(b.zeit * 0.04 + v.schwarm) * 6;
        const y = v.h + Math.sin(b.zeit * 0.7 + v.phase) * 0.6;
        if (!kugelSichtbar(b.frustum, x, y, z, 0.5)) continue;
        // Flugrichtung = Ableitung der Kreisbahn
        const kurs = Math.atan2(-Math.cos(a) * v.r * 0.7 * v.w, -Math.sin(a) * v.r * v.w);
        this.p.set(x, y, z);
        this.e.set(0, kurs, Math.sin(b.zeit + v.phase) * 0.15 - 0.25 * Math.sign(v.w));
        this.q.setFromEuler(this.e);
        this.s.setScalar(0.42);
        this.qm.compose(this.p, this.q, this.s);
        const gleiten = Math.sin(b.zeit * 0.3 + v.phase * 3) > 0.2 ? 0 : 1;
        if (this.voegel.setze(nv, this.qm.elements, 0, v.phase, gleiten, 0, 0)) nv++;
      }
    }
    this.voegel.schliesse(nv);
  }

  entsorge(): void {
    for (const t of [...this.leute, this.voegel]) t.entsorge();
    this.stoff.dispose();
    this.vogelStoff.dispose();
  }
}
