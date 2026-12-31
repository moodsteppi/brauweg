// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/andere.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Andere Spieler und Bots: Figuren mit Namensschild, 100 ms hinterher geglättet zwischen zwei Ständen.
import * as THREE from 'three';
import type { RutschLage } from './rutschbild.ts';
import { BIT, luftAus, type SpielerZeile, type Steckbrief } from '../../../raid-kern/src/protokoll.ts';
import { TaktAchse } from './taktachse.ts';
import { Figur } from './figur.ts';
import type { Stand } from './netz.ts';
import { SCHATTEN_EBENE } from '../grafik/schatten.ts';
import { blendeWeiter, stoertSicht, type Punkt } from './sichtfrei.ts';

/** 20.12.: Versatz passt sich dem Abstand der Stände an – 15/s (alter Server, offline) 110 ms, 30/s (mit Zwischenständen) ~75 ms */
const VERZUG_MAX = 110, VERZUG_MIN = 65;
/** 20.12. (Robin: „keine Verzögerung“, Proben mit Ping-Verzögerer): bei schwankender Ankunft darf der Versatz bis hierhin wachsen */
const VERZUG_SCHWANK_MAX = 220;

function schild(text: string, farbe: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d')!;
  g.font = 'bold 30px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(text, 128, 32);
  g.fillStyle = farbe; g.fillText(text, 128, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true, fog: false }));
  s.scale.set(1.6, 0.4, 1);
  s.position.y = 2.05;
  return s;
}

interface Anderer { figur: Figur; schild?: THREE.Sprite; steck: Steckbrief; /** 20.12.: zuletzt gehaltene Waffe (Nummer) */ waffeNr?: number; /** 23.12.: steht gerade im Blick */ imWeg?: boolean }

export class Andere {
  readonly gruppe = new THREE.Group();
  private figuren = new Map<number, Anderer>();
  /** 20.12.: ein anderer hat die Waffe gewechselt (Nummer in ARTEN, Ort) – für den Zieh-Klang */
  gezogen?: (nr: number, x: number, y: number) => void;
  private verlauf: Stand[] = [];

  constructor(private ichId: () => number, private meinTeam: () => number) {}

  abgleichen(steckbriefe: Map<number, Steckbrief>) {
    for (const [id, a] of this.figuren) if (!steckbriefe.has(id) || id === this.ichId()) {
      this.gruppe.remove(a.figur.wurzel); this.figuren.delete(id);
    }
    for (const [id, s] of steckbriefe) {
      if (id === this.ichId() || this.figuren.has(id)) continue;
      const figur = new Figur(s.skin);
      const a: Anderer = { figur, steck: s };
      if (s.team === this.meinTeam()) { a.schild = schild(s.name, '#7fd3ff'); figur.wurzel.add(a.schild); figur.sichtWeg.an = true; }
      this.figuren.set(id, a);
      this.gruppe.add(figur.wurzel);
    }
  }

  /** Figur im Auto: Sitz in Datenkoordinaten (setzt haupt.ts aus Autos) */
  sitzLage: ((id: number) => { x: number; y: number; z: number; kurs: number } | undefined) | null = null;
  /** sitzt diese Figur mit mir im selben Wagen? Dann kein Namensschild (12.12.: drei Bot-Schilder stapelten sich über dem Auto) */
  mitMir: ((id: number) => boolean) | null = null;

  /** 20.12.: Server-Takt, den die anderen Figuren gerade zeigen */
  sichtTick = 0;
  /** 20.12.: Zeitachse aus dem Server-Takt, Versatz nach Abstand und Schwankung (taktachse.ts) */
  private achse = new TaktAchse(VERZUG_MIN, VERZUG_SCHWANK_MAX, 2.2, VERZUG_MAX, 66);
  get verzug() { return this.achse.verzug; }
  get schwank() { return this.achse.schwank; }
  stand(s: Stand) {
    let vor: Stand | undefined = this.verlauf[this.verlauf.length - 1];
    if (vor && s.tick <= vor.tick && vor.tick - s.tick < 60) return; // verspätet/doppelt
    if (vor && s.tick < vor.tick) { this.verlauf.length = 0; this.achse.neu(); vor = undefined; } // neue Runde: Takt fängt von vorn an
    const ankunft = s.zeit;
    s = { ...s, zeit: this.achse.einordnen(s.tick, ankunft, vor?.zeit, this.letzteAnkunft) };
    this.letzteAnkunft = ankunft;
    this.verlauf.push(s);
    if (this.verlauf.length > 30) this.verlauf.shift();
  }
  private letzteAnkunft?: number;

  /** 22.12.: Staub und Klang für rutschende Spieler */
  rutscht?: (id: number, l: RutschLage, dt: number) => void;
  /** ab hier zeigen andere Figuren die Fernfassung (haupt.ts: Handy 20 m, PC 45 m) */
  fernAb = 45;
  zeichnen(dt: number, um?: { x: number; y: number }) {
    if (this.verlauf.length === 0) return;
    const ziel = performance.now() - this.verzug;
    let a = this.verlauf[0], b = this.verlauf[this.verlauf.length - 1];
    for (let i = 0; i + 1 < this.verlauf.length; i++) {
      if (this.verlauf[i].zeit <= ziel && this.verlauf[i + 1].zeit >= ziel) { a = this.verlauf[i]; b = this.verlauf[i + 1]; break; }
    }
    const t = b.zeit > a.zeit ? Math.min(1, Math.max(0, (ziel - a.zeit) / (b.zeit - a.zeit))) : 1;
    this.sichtTick = a.tick + (b.tick - a.tick) * t; // 20.12.: gezeigter Server-Takt (Verzögerungsausgleich beim Schuss)
    const ia = new Map<number, SpielerZeile>(a.s.map((z) => [z[0], z]));
    for (const zb of b.s) {
      const f = this.figuren.get(zb[0]);
      if (!f) continue;
      const za = ia.get(zb[0]) ?? zb;
      const l = (i: number) => za[i] + (zb[i] - za[i]) * t;
      const vx = l(5), vy = l(6), tempo = Math.hypot(vx, vy);
      const blick = tempo > 0.4 ? Math.atan2(vx, vy) : zb[4];
      const bits = zb[8];
      const wnr = (bits >> 8) & 255; // 20.12.: darüber liegt das Westen-Bit
      if (f.waffeNr !== undefined && f.waffeNr !== wnr) this.gezogen?.(wnr, zb[1], zb[2]); // 20.12.: Zieh-Klang
      f.waffeNr = wnr;
      f.figur.waffe(wnr, zb[10] ?? 0); // 20.12.: Stufe aus dem 11. Feld
      f.figur.weste(!!(bits & (1 << 16)));
      f.figur.ruecken((bits >> 17) & 255);
      f.figur.zielen((bits & 2) !== 0);
      f.figur.laedt = (bits & 8) !== 0; f.figur.heilt = (bits & 4) !== 0; // BIT.LAEDT, BIT.HEILT
      f.figur.liegt = (bits & 16) !== 0; f.figur.kriecht = (bits & BIT.UNTEN) !== 0; f.figur.rutscht = (zb[12] ?? 0) > 0; f.figur.rutschVz = l(7);
      f.figur.luft = luftAus(bits);
      f.figur.wurzel.visible = f.figur.luft !== 4; // sitzt noch im Flieger
      f.figur.fern(!!um && Math.hypot(zb[1] - um.x, zb[2] - um.y) > this.fernAb);
      this.rutscht?.(zb[0], { x: l(1), y: l(2), z: l(3), vx, vy, rutsch: zb[12], amBoden: (bits & 1) === 1 }, dt);
      const sl = this.sitzLage?.(zb[0]);
      f.figur.sitzt = !!sl;
      if (sl) { f.figur.setzen(sl.x, sl.y, sl.z, sl.kurs, 0, dt, true); continue; }
      f.figur.setzen(l(1), l(2), l(3), (bits & 2) !== 0 ? zb[4] : blick, tempo, dt, (bits & 1) === 1);
    }
  }

  /** 23.12.: Mitspieler dicht vor der Kamera oder zwischen ihr und der eigenen Figur (ich = deren Mitte) gerastert ausblenden, der Schatten
   *  bleibt. Gegner nie. ich = null: alle zeigen (freie Kamera). Nach kameraSetzen aufrufen. */
  sichtFrei(dt: number, kamera: THREE.PerspectiveCamera, ich: Punkt | null) {
    const e = kamera.matrixWorld.elements, auge = { x: e[12], y: -e[14], z: e[13] }, vorn = { x: -e[8], y: e[10], z: -e[9] };
    for (const a of this.figuren.values()) {
      const f = a.figur, p = f.wurzel.position, war = f.sichtWeg.value;
      // nicht: Gegner, Mitfahrer im Wagen, und wem man nach dem eigenen Tod zuschaut
      a.imWeg = !!ich && !!a.schild && f.wurzel.visible && !f.sitzt && Math.hypot(p.x - ich.x, p.z + ich.y) > 0.02
        && stoertSicht(auge, vorn, ich, { x: p.x, y: -p.z, z: p.y }, f.liegt || f.kriecht, !!a.imWeg);
      if (!a.imWeg && war === 0) continue;
      const neu = f.sichtWeg.value = blendeWeiter(war, a.imWeg, dt);
      if (a.schild) a.schild.material.opacity = 1 - neu;
      // ganz weg: nur noch im Schattenpass (spart die Zeichenaufrufe). Waffe und Gepäck teilen ihr Material mit anderen und können kein
      // Raster, sie wechseln auf halbem Weg. Jedes Bild neu, weil Waffen auch währenddessen gewechselt werden.
      f.wurzel.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m && o !== a.schild) o.layers.set(neu >= 1 || (neu > 0.5 && !m.userData?.rasterbar) ? SCHATTEN_EBENE : 0);
      });
    }
  }

  /** Namensschilder entzerren (Robin 12.12.: „Bot“ und „Tom-9170“ standen übereinander, wenn alle am selben Punkt sind):
   *  im Bild von nah nach fern; ein Schild, das ein näheres überdeckt, rückt eine Zeile höher (bis 4 Zeilen), weich angeglichen. */
  schilderOrdnen(kamera: THREE.PerspectiveCamera, hoehe: number, dt: number) {
    const f = (hoehe / 2) / Math.tan((kamera.fov * Math.PI) / 360);
    const liste: { s: THREE.Sprite; x: number; y: number; d: number; welt: THREE.Vector3 }[] = [];
    for (const a of this.figuren.values()) {
      if (!a.schild) continue;
      a.schild.visible = !this.mitMir?.(a.steck.id) && a.figur.sichtWeg.value < 1;
      if (!a.schild.visible || !a.figur.wurzel.visible) continue;
      const welt = a.figur.wurzel.localToWorld(new THREE.Vector3(0, 2.05, 0));
      const d = welt.distanceTo(kamera.position);
      const v = welt.clone().project(kamera);
      if (v.z > 1 || d < 0.5) continue;
      liste.push({ s: a.schild, x: v.x * kamera.aspect * (hoehe / 2), y: v.y * (hoehe / 2), d, welt });
    }
    liste.sort((p, q) => p.d - q.d);
    const belegt: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const e of liste) {
      const hb = (0.8 * f) / e.d * 0.8, hh = (0.2 * f) / e.d * 0.8, zeile = (0.42 * f) / e.d;
      let k = 0;
      for (; k < 4; k++) {
        const y = e.y + k * zeile;
        if (!belegt.some((r) => e.x + hb > r.x0 && e.x - hb < r.x1 && y + hh > r.y0 && y - hh < r.y1)) break;
      }
      belegt.push({ x0: e.x - hb, x1: e.x + hb, y0: e.y + k * zeile - hh, y1: e.y + k * zeile + hh });
      const ziel = 2.05 + k * 0.42 / Math.max(1e-3, e.s.parent?.scale.y ?? 1);
      e.s.position.y += (ziel - e.s.position.y) * Math.min(1, dt * 10);
    }
  }

  /** Figur eines anderen (für Effekte) */
  figur(id: number) { return this.figuren.get(id)?.figur; }
  /** 23.12.: Nummer der gehaltenen Waffe (Schlag-Klang), 0 solange unbekannt */
  waffeVon(id: number) { return this.figuren.get(id)?.waffeNr ?? 0; }
  /** 20.12.: Orte aller anderen Figuren (Daten-Koordinaten) – für das Ziel unter dem Fadenkreuz */
  *orte() { for (const a of this.figuren.values()) if (a.figur.wurzel.visible) { const p = a.figur.wurzel.position; yield { x: p.x, y: -p.z }; } }

  /** 20.12.: lebende Gegner (nicht im eigenen Team) mit Fußhöhe – für das rote Fadenkreuz */
  *gegnerOrte() { for (const a of this.figuren.values()) if (a.figur.wurzel.visible && !a.figur.liegt && a.steck.team !== this.meinTeam()) { const p = a.figur.wurzel.position; yield { x: p.x, y: -p.z, z: p.y }; } }

  get anzahl() { return this.figuren.size; }
}
