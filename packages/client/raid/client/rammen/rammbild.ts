// Rammen im Client (22.12.): führt die weggestoßenen Wagen und abgerissenen Gegenstände in der Vorhersage mit, damit sie im selben Bild
// wegfliegen, in dem man sie trifft. Bei jedem Stand geht alles auf die Lage des Servers zurück, danach laufen die offenen Eingaben neu.
import * as THREE from 'three';
import { FORMEN, type FahrzeugZeile } from '../../../../raid-kern/src/fahrzeuge.ts';
import type { Grundrisse } from '../../../../raid-kern/src/kollision.ts';
import type { Koerper } from '../../../../raid-kern/src/bewegung.ts';
import { autosRollen, delleVon, GEGENSTAND, motorKraft } from '../../../../raid-kern/src/rammen.ts';
import type { Autos, Lage } from '../autos.ts';
import { LACK } from '../autobild/lack.ts';
import { ART } from '../autobild/schwaden.ts';
import type { Stoff, Stoesser, Truemmer } from './truemmer.ts';

export interface RammTon { prall(wucht: number, abstand: number, pan: number): void; teil(stoff: Stoff, stark: number, abstand: number, pan: number): void }

export class Rammbild {
  /** eben von mir gestoßene Wagen: bis wann (s) ich sie selbst zeichne */
  private meine = new Map<number, number>();
  private vermutet = new Map<number, number>(); // abgerissen in der Vorhersage, vom Server noch nicht bestätigt
  private zuletzt = new Map<number, number>(); private teile = new Map<number, number>();
  private zeit = 0; private ichX = 0; private ichY = 0; private wagen: Stoesser[] = [];

  constructor(private welt: Grundrisse, private hoehe: (x: number, y: number) => number, private autos: Autos, readonly truemmer: Truemmer, private ton: RammTon, private splitter: (x: number, y: number, z: number, stoff: Stoff, stark: number) => void, private pan: (x: number, y: number) => number, private wackeln: (w: number) => void, private handy: boolean) {
    truemmer.aufschlag = (stoff, x, y, z, stark) => { const d = Math.hypot(x - this.ichX, y - this.ichY); if (d < 60) this.ton.teil(stoff, stark, d, this.pan(x, y)); if (stark > 4 && d < 45) { this.splitter(x, y, z, stoff, stark / 12); if (stoff === 'metall') this.funken(x, y, z, Math.min(8, stark), 0, 0); } };
  }

  /** neuer Stand, vor den Ereignissen: Hindernisse wie auf dem Server */
  stand(zeilen: readonly FahrzeugZeile[] | undefined) {
    for (const id of this.welt.beruehrt) if (id < GEGENSTAND) this.zeile(this.autos.zeilen.get(id)); else if (!this.truemmer.weg.has(id - GEGENSTAND) || this.vermutet.has(id - GEGENSTAND)) this.welt.gegenstandFest(id, id - GEGENSTAND);
    this.welt.beruehrt.clear(); for (const z of zeilen ?? []) this.zeile(z);
  }
  private zeile(z: FahrzeugZeile | undefined) {
    if (!z) return; const m = FORMEN[z[6]] ?? FORMEN[0]; this.welt.autoFest(z[0], z[1], z[2], z[3], z[4], m.lang, m.breit, m.hoch); if (z[12] >= 3) this.welt.autoFelge.add(z[0]); else this.welt.autoFelge.delete(z[0]);
    if (z[18] || z[19] || z[20]) this.welt.autoStoss.set(z[0], { vx: z[18], vy: z[19], w: z[20] }); else this.welt.autoStoss.delete(z[0]);
  }
  /** Motorkraft des Fahrers aus seiner Zeile */
  motor(z: FahrzeugZeile | undefined) { return z ? motorKraft(z[17]) : 1; }

  /** nach jeder gerechneten Eingabe; neu = zum ersten Mal (nicht beim Abspielen): dann gleich zeigen */
  takt(ich: Koerper, dt: number, neu: boolean) {
    if (ich.fz === undefined || ich.fz < 0 || ich.platz !== 0) { ich.stoesse = undefined; return; }
    const stoesse = [...(ich.stoesse ?? []), ...(this.welt.autoStoss.size ? autosRollen(this.welt, this.hoehe, dt, (id) => id === ich.fz) : [])]; ich.stoesse = undefined;
    if (!neu) return;
    for (const s of stoesse) {
      if (s.id >= GEGENSTAND) { const i = s.id - GEGENSTAND; if (!this.truemmer.weg.has(i)) { this.vermutet.set(i, this.zeit); const q = s.gegen === ich.fz ? undefined : this.welt.autoStoss.get(s.gegen), t = s.gegen === ich.fz ? s.wucht : 0; this.umgefahren(i, q?.vx ?? Math.sin(ich.kurs ?? 0) * t, q?.vy ?? Math.cos(ich.kurs ?? 0) * t, s.x, s.y); } }
      else if (s.gegen === ich.fz || this.meine.has(s.gegen)) { this.meine.set(s.id, this.zeit + 1.6); if (s.gegen === ich.fz) this.prallBild(ich.fz, s.wucht * 1.2, s.x, s.y, true); }
      else if (s.id === ich.fz && s.gegen === -1) this.prallBild(ich.fz, s.wucht, s.x, s.y, true);
    }
  }

  /** Lagen der Wagen, die ich gerade selbst wegstoße (Bruchteil a zwischen den Takten) */
  lagen(a: number, takt: number): Map<number, Lage & { vx: number; vy: number }> | undefined {
    if (!this.meine.size) return undefined; const aus = new Map<number, Lage & { vx: number; vy: number }>(), z = (1 - a) * takt;
    for (const [id, bis] of this.meine) { const k = this.welt.autoVon(id), s = this.welt.autoStoss.get(id); if (!k || (bis < this.zeit && !s)) { this.meine.delete(id); continue; } const w = s?.w ?? 0; aus.set(id, { x: k.x - (s?.vx ?? 0) * z, y: k.y - (s?.vy ?? 0) * z, z: k.z, kurs: Math.atan2(k.nx, k.ny) - w * z, vx: s?.vx ?? 0, vy: s?.vy ?? 0 }); }
    return aus;
  }

  ereignis(e: readonly (string | number)[]) {
    if (e[0] === 'umgefahren') { const [, i, vx, vy, x, y] = e as [string, number, number, number, number, number]; this.vermutet.delete(i); this.welt.kastenWeg(GEGENSTAND + i); this.umgefahren(i, vx, vy, x, y); }
    else if (e[0] === 'prall') { const [, id, wucht, , x, y] = e as [string, number, number, number, number, number]; this.prallBild(id, wucht, x, y, false); }
    else if (e[0] === 'aufgestellt') { for (const i of this.truemmer.weg) this.welt.gegenstandFest(GEGENSTAND + i, i); this.truemmer.aufstellen(); this.vermutet.clear(); this.teile.clear(); }
  }
  /** Nachzügler: was vor dem Beitritt schon lag */
  schonWeg(l: readonly number[]) { for (const i of l) { this.welt.autoFrei(GEGENSTAND + i); this.truemmer.los(i, 0, 0, 0, 0, true); } }

  private umgefahren(i: number, vx: number, vy: number, x: number, y: number) {
    if (this.truemmer.weg.has(i)) return; const g = this.welt.gegenstaende[i]; if (!g) return; const d = Math.hypot(g.x - this.ichX, g.y - this.ichY), t = Math.hypot(vx, vy);
    this.truemmer.los(i, vx, vy, x, y, d > (this.handy ? 90 : 170)); if (d > 90) return;
    const stoff: Stoff = g.sorte === 4 || g.sorte === 6 ? 'holz' : 'metall'; this.ton.teil(stoff, Math.min(20, t * 1.3), d, this.pan(g.x, g.y)); this.splitter(x, y, g.z + 0.5, stoff, Math.min(1.6, t / 10)); this.staub(x, y, g.z, vx, vy, Math.min(6, 2 + t * 0.2));
    if (g.h > 3) { this.splitter(g.x, g.y, g.z + g.h - 0.3, 'glas', 1); this.funken(g.x, g.y, g.z + g.h - 0.3, 12, vx * 0.3, vy * 0.3); } if (stoff === 'metall') this.funken(x, y, g.z + 0.5, Math.min(16, t), vx * 0.5, vy * 0.5);
    if (d < 4) this.wackeln(Math.min(0.5, (t / 30) * Math.min(1, g.masse / 90)));
  }

  private prallBild(id: number, wucht: number, x: number, y: number, eigen: boolean) {
    // der eigene Aufprall kam schon aus der Vorhersage, der Server bestätigt ihn nur
    const l = this.zeit - (this.zuletzt.get(id) ?? -9); if (l < (eigen ? 0.18 : 0.45)) return; this.zuletzt.set(id, this.zeit);
    const d = Math.hypot(x - this.ichX, y - this.ichY); if (d > 110) return; const z = this.hoehe(x, y) + 0.5; this.ton.prall(wucht, d, this.pan(x, y)); if (d < 5) this.wackeln(Math.min(0.95, wucht / 16)); if (d > 80) return;
    const r = this.autos.zeilen.get(id), v = r?.[5] ?? 0, kurs = r?.[4] ?? 0, vx = Math.sin(kurs) * v * 0.4, vy = Math.cos(kurs) * v * 0.4; this.funken(x, y, z, Math.min(34, wucht * 2), vx, vy); this.staub(x, y, z - 0.5, vx, vy, Math.min(9, 1 + wucht * 0.5)); this.splitter(x, y, z, 'metall', Math.min(1.8, wucht / 9)); if (wucht > 7) this.splitter(x, y, z + 0.4, 'glas', Math.min(1.6, wucht / 12));
    // ab hier fliegen Teile: je Wagen höchstens vier
    const n = this.teile.get(id) ?? 0; if (r && wucht > 7.5 && n < 4 && (!this.handy || n < 2)) { this.teile.set(id, n + 1); const c = LACK[r[7]] ?? LACK[0], art = n === 0 ? 'stange' : n === 1 ? 'kappe' : n === 2 ? 'spiegel' : 'stange'; this.truemmer.teil(art, new THREE.Color(c[0], c[1], c[2]), x, y, z, vx * 1.6, vy * 1.6, id * 7 + n); }
  }
  private funken(x: number, y: number, z: number, n: number, vx: number, vy: number) { const s = this.autos.schwaden, m = this.handy ? n * 0.4 : n; for (let i = 0; i < m; i++) s.dazu(ART.FUNKE, x, z, -y, vx + (Math.random() - 0.5) * 9, 0.8 + Math.random() * 4.5, -vy + (Math.random() - 0.5) * 9, 0.3 + Math.random() * 0.55, 0.028, 0.01, 1, 0.6 + Math.random() * 0.2, 0.25, 0.9, z - 0.5); }
  private staub(x: number, y: number, z: number, vx: number, vy: number, n: number) { const s = this.autos.schwaden, m = this.handy ? n * 0.4 : n; for (let i = 0; i < m; i++) s.dazu(ART.RAUCH, x + (Math.random() - 0.5) * 0.8, z + 0.25, -y + (Math.random() - 0.5) * 0.8, vx * 0.5 + (Math.random() - 0.5) * 2.4, 0.5 + Math.random(), -vy * 0.5 + (Math.random() - 0.5) * 2.4, 1.1 + Math.random() * 0.8, 0.3, 1.5 + Math.random() * 0.8, 0.6, 0.55, 0.48, 0.34, z); }

  /** je Bild: Flug der Teile; ich = Standort, dt in s */
  zeichnen(dt: number, x: number, y: number, eigen?: { id: number; vx: number; vy: number }) {
    this.zeit += dt; this.ichX = x; this.ichY = y;
    // hat der Server ein vermutetes Umfahren nach 2 s nicht bestätigt, gilt es trotzdem als gefallen: es steht dann nur nicht im Weg
    for (const [i, t] of this.vermutet) if (this.zeit - t > 2) { this.vermutet.delete(i); this.welt.autoFrei(GEGENSTAND + i); }
    this.wagen.length = 0;
    if (this.truemmer.lose) for (const r of this.autos.zeilen.values()) {
      const ich = eigen?.id === r[0]; if (!ich && Math.abs(r[5]) < 1 && !r[18] && !r[19]) continue; const l = this.autos.lage(r[0]); if (!l || Math.abs(l.x - x) > 120 || Math.abs(l.y - y) > 120) continue; const m = FORMEN[r[6]] ?? FORMEN[0];
      const vx = ich ? eigen!.vx : r[18] || Math.sin(l.kurs) * r[5], vy = ich ? eigen!.vy : r[19] || Math.cos(l.kurs) * r[5]; this.wagen.push({ x: l.x, y: l.y, z: l.z, kurs: l.kurs, vx, vy, hl: m.lang / 2, hb: m.breit / 2 });
    }
    this.truemmer.schritt(dt, this.wagen); if (eigen && Math.floor(this.zeit * 2) !== Math.floor((this.zeit - dt) * 2)) this.truemmer.vorbereiten(x + eigen.vx * 2, y + eigen.vy * 2);
  }
  /** Proben: Dellen eines Wagens als Ziffern */
  dellen(id: number) { const d = this.autos.zeilen.get(id)?.[16] ?? 0; return [0, 1, 2, 3, 4, 5, 6, 7].map((z) => delleVon(d, z)).join(''); }
}
