// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/andere.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Andere Spieler und Bots: Figuren mit Namensschild, 100 ms hinterher geglättet zwischen zwei Ständen.
import * as THREE from 'three';
import { TAKT, type SpielerZeile, type Steckbrief } from '../../../raid-kern/src/protokoll.ts';
import { Figur } from './figur.ts';
import type { Stand } from './netz.ts';

/** 20.12.: Versatz passt sich dem Abstand der Stände an – 15/s (alter Server, offline) 110 ms, 30/s (mit Zwischenständen) ~75 ms */
const VERZUG_MAX = 110, VERZUG_MIN = 65;
/** 20.12. (Robin: „keine Verzögerung“, Proben mit Ping-Verzögerer): bei schwankender Ankunft darf der Versatz bis hierhin wachsen */
const VERZUG_SCHWANK_MAX = 220;
const TAKT_ZEITACHSE = typeof location === 'undefined' || !location.search.includes('ohnetaktachse');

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

interface Anderer { figur: Figur; schild?: THREE.Sprite; steck: Steckbrief; /** 20.12.: zuletzt gehaltene Waffe (Nummer) */ waffeNr?: number }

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
      if (s.team === this.meinTeam()) { a.schild = schild(s.name, '#7fd3ff'); figur.wurzel.add(a.schild); }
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
  /** gleitender Abstand der Stände (ms) und daraus der Versatz */
  private abstand = 66;
  verzug = VERZUG_MAX;
  /** 20.12.: Ankunft minus Takt-Zeit der letzten Stände und daraus die Streuung (p95 − min) */
  private versatz: number[] = [];
  private basis = Infinity;
  schwank = 0;
  stand(s: Stand) {
    const vor = this.verlauf[this.verlauf.length - 1];
    if (vor && s.tick <= vor.tick && vor.tick - s.tick < 60) return; // verspätet/doppelt
    if (vor && s.tick < vor.tick) this.verlauf.length = 0; // neue Runde: Takt fängt von vorn an
    if (vor && s.tick < vor.tick) { this.versatz.length = 0; this.basis = Infinity; }
    if (vor) this.abstand += (Math.min(200, s.zeit - vor.zeit) - this.abstand) * 0.05;
    if (TAKT_ZEITACHSE) {
      // Zeitachse aus dem Server-Takt statt der Ankunftszeit: Ankunft − Takt·33 ms streut mit der Netz-Schwankung. Untere Hülle der
      // letzten ~2 s = schnellste Ankunft; jeder Stand bekommt Takt-Zeit + diese Hülle, die Streuung darüber geht in den Versatz.
      const ankunft = s.zeit, tz = s.tick * (1000 / TAKT);
      this.versatz.push(ankunft - tz); if (this.versatz.length > 60) this.versatz.shift();
      let min = Infinity; for (const v of this.versatz) min = Math.min(min, v);
      const sort = [...this.versatz].sort((x, y) => x - y), p95 = sort[Math.floor(sort.length * 0.95)] ?? min;
      this.schwank += ((p95 - min) - this.schwank) * (p95 - min > this.schwank ? 0.3 : 0.02); // schnell rauf, langsam runter
      // Basis stetig: sinkt sofort auf eine schnellere Ankunft, steigt nur sehr langsam (kein Springen, wenn der schnellste Wert aus dem Fenster fällt)
      this.basis = !isFinite(this.basis) ? min : ankunft - tz < this.basis ? ankunft - tz : this.basis + (min - this.basis) * 0.002;
      const zeit = tz + this.basis;
      s = { ...s, zeit: vor && zeit < vor.zeit ? vor.zeit : zeit };
      if (vor) this.verzug = Math.max(VERZUG_MIN, Math.min(VERZUG_SCHWANK_MAX, Math.max(this.abstand * 2.2, this.abstand * 1.2 + this.schwank + 10)));
    } else if (vor) this.verzug = Math.max(VERZUG_MIN, Math.min(VERZUG_MAX, this.abstand * 2.2));
    this.verlauf.push(s);
    if (this.verlauf.length > 30) this.verlauf.shift();
  }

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
      f.figur.laedt = (bits & 8) !== 0; // BIT.LAEDT
      f.figur.liegt = (bits & 16) !== 0;
      f.figur.luft = (bits & 192) === 192 ? 3 : bits & 64 ? 1 : bits & 128 ? 2 : 0;
      f.figur.fern(!!um && Math.hypot(zb[1] - um.x, zb[2] - um.y) > this.fernAb);
      const sl = this.sitzLage?.(zb[0]);
      f.figur.sitzt = !!sl;
      if (sl) { f.figur.setzen(sl.x, sl.y, sl.z, sl.kurs, 0, dt, true); continue; }
      f.figur.setzen(l(1), l(2), l(3), (bits & 2) !== 0 ? zb[4] : blick, tempo, dt, (bits & 1) === 1);
    }
  }

  /** Namensschilder entzerren (Robin 12.12.: „Bot“ und „Tom-9170“ standen übereinander, wenn alle am selben Punkt sind):
   *  im Bild von nah nach fern; ein Schild, das ein näheres überdeckt, rückt eine Zeile höher (bis 4 Zeilen), weich angeglichen. */
  schilderOrdnen(kamera: THREE.PerspectiveCamera, hoehe: number, dt: number) {
    const f = (hoehe / 2) / Math.tan((kamera.fov * Math.PI) / 360);
    const liste: { s: THREE.Sprite; x: number; y: number; d: number; welt: THREE.Vector3 }[] = [];
    for (const a of this.figuren.values()) {
      if (!a.schild) continue;
      a.schild.visible = !this.mitMir?.(a.steck.id);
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
  /** 20.12.: Orte aller anderen Figuren (Daten-Koordinaten) – für das Ziel unter dem Fadenkreuz */
  *orte() { for (const a of this.figuren.values()) if (a.figur.wurzel.visible) { const p = a.figur.wurzel.position; yield { x: p.x, y: -p.z }; } }

  /** 20.12.: lebende Gegner (nicht im eigenen Team) mit Fußhöhe – für das rote Fadenkreuz */
  *gegnerOrte() { for (const a of this.figuren.values()) if (a.figur.wurzel.visible && !a.figur.liegt && a.steck.team !== this.meinTeam()) { const p = a.figur.wurzel.position; yield { x: p.x, y: -p.z, z: p.y }; } }

  get anzahl() { return this.figuren.size; }
}
