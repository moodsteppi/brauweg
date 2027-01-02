/**
 * Das Wurmloch an der Scheibe vom kleinen Planeten: der Sternring, der Strudel darin, und wenn das Alien es zugenäht hat, der Lichtfaden. Regeln im Kern (wurmloch.ts), das Bild rechnet
 * wurmloch-shader.ts in einem einzigen Aufruf. Zu sehen ist davon nichts, bis der Ausgang freigeschaltet ist.
 */
import { BufferAttribute, BufferGeometry, ConeGeometry, Mesh, PlaneGeometry, ShaderMaterial, Color, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { WURMLOCH } from '@brauweg/schuhkarton-kern/jagd/arena';
import { WURMLOCHRING } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { DurchgangSicht, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Wurmlochklangname } from '../../klang/wurmlochklaenge';
import { AUSGANGFARBEN } from '../formen';
import { EIGENER_RING } from './ringblick';
import { LOCH_ECKEN, LOCH_PUNKTE } from './wurmloch-shader';

const O = WURMLOCHRING;
/** So weit (Ringhalbmesser) reicht die Fläche, auf der Sterne und Staub sind. */
const FLAECHE = 1.62;
/** Sekunden: bis der Ring sitzt, das Loch offen ist, der Faden gezogen, und so lange summt er rot. */
const DAUER = { da: 0.45, offen: 1.1, naht: 1.2, summt: 0.5 } as const;
/** So nah (m) zieht es schon Staub hinein. */
const NAH = 3.2;
export interface Wurmlochlaut { name: Wurmlochklangname; ort: Punkt3; hoehe?: number }

/** Steht im Raum des Rings: x nach rechts für den, der davorsteht, y nach oben, z zu ihm hin. */
function form(fein: boolean): BufferGeometry {
  const teil = (g: BufferGeometry, nr: number): BufferGeometry => { g.deleteAttribute('uv'); const n = g.getAttribute('position').count; g.setAttribute('aTeil', new BufferAttribute(new Float32Array(n).fill(nr), 1)); return g.index ? g.toNonIndexed() : g; };
  const marken = KNACK.marken.bild.map((w) => teil(new ConeGeometry(0.085, 0.24, fein ? 8 : 5).translate(0, 1.13, 0.05).rotateZ(-w), 2));
  const g = mergeGeometries([teil(new PlaneGeometry(2 * FLAECHE, 2 * FLAECHE), 0), teil(new TorusGeometry(1, 0.085, fein ? 10 : 6, fein ? 48 : 28).translate(0, 0, 0.03), 1), ...marken])!;
  g.computeBoundingSphere();
  return g;
}
const geh = (von: number, nach: number, schritt: number): number => von + Math.max(-schritt, Math.min(schritt, nach - von));

export class Wurmloch {
  readonly netz: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly laute: Wurmlochlaut[] = [];
  private stand: { da: boolean; offen: boolean; naht: boolean; frei: boolean; gesperrt: boolean } = { da: false, offen: false, naht: false, frei: false, gesperrt: false };
  private sofort = true;
  private da = 0;
  private offen = 0;
  private naht = 0;
  private sperre = 0;
  private nah = 0;
  /** Im Inkursionsfilm stünde die gesperrte Scheibe groß vor beiden Erden: so lange weicht sie (0 da, 1 weg). */
  private weg = 0;
  private weicht = false;
  private nahe = false;
  private summt: number | null = null;
  private summtSeit = Infinity;
  private stern = 0;
  private uhr = 0;

  constructor(private readonly sanft = false, fein = true) {
    this.netz = new Mesh(form(fein), new ShaderMaterial({
      vertexShader: LOCH_ECKEN, fragmentShader: LOCH_PUNKTE, transparent: true, depthWrite: false,
      uniforms: {
        uZeit: { value: 0 }, uWeg: { value: 0 }, uOffen: { value: 0 }, uNaht: { value: 0 }, uDa: { value: 0 }, uFrei: { value: 0 }, uSterne: { value: 0 }, uStern: { value: 0 }, uSitzt: { value: 0 }, uSperre: { value: 0 }, uNah: { value: 0 }, uSumm: { value: 0 }, uRing: { value: 0 }, uPuls: { value: 0 },
        uFarbe: { value: new Color(AUSGANGFARBEN[5]) }, uBild: { value: new Vector3(...KNACK.marken.bild) },
      },
    }));
    this.netz.name = 'wurmloch';
    // Nach Norden gewandt, zu dem hin, der auf dem Tischrand steht, und eine Handbreit vor der Scheibe.
    this.netz.position.set(O.x, O.y, O.z - 0.05);
    this.netz.rotation.y = Math.PI;
    this.netz.scale.setScalar(O.r);
    // Über der Scheibe und allem, was sie selbst dazuzählt.
    this.netz.renderOrder = 3;
    this.netz.visible = false;
  }
  neu(): void { this.sofort = true; this.laute.length = 0; this.summt = null; this.summtSeit = Infinity; }
  /** `frei`: Die Menschen haben ihn freigeschaltet (freigeschaltet in tun.ts); das Alien weiß immer, wo er ist. */
  setze(d: DurchgangSicht, frei: boolean): void {
    const geheim = d.zustand === 'zu' || d.zustand === 'unbekannt', war = this.stand;
    this.stand = { frei: frei && !geheim, da: !geheim && (d.drin || d.zustand === 'offen' || d.geflickt === true), offen: d.zustand === 'offen', naht: d.zustand !== 'offen' && d.geflickt === true, gesperrt: d.gesperrt === true };
    if (this.sofort) return;
    const s = this.stand;
    if (s.offen && !war.offen) this.laute.push({ name: 'wurmloch_auf', ort: O });
    if (s.naht && !war.naht) this.laute.push({ name: 'faden_naeht', ort: O });
  }
  /** Die Füße von allen: Steht einer davor, zieht es Staub hinein. */
  schaue(fuesse: readonly Punkt3[]): void { this.nahe = fuesse.some((p) => Math.hypot(p.x - O.davor.x, p.y - O.davor.y, p.z - O.davor.z) < NAH); }
  /** Wie weit die Inkursion ist (`inkursionU`). Danach hängt es gesperrt wieder da und sagt, warum man nicht hindurchkommt. */
  weiche(u: number): void { this.weicht = u > 0 && u < 1; }
  hole(): Wurmlochlaut[] { return this.laute.splice(0); }
  aktualisieren(dt: number): void {
    const s = this.stand, t = this.sofort ? Infinity : dt, { uniforms: u } = this.netz.material, eigen = EIGENER_RING.sterne !== null;
    this.sofort = false;
    this.uhr = (this.uhr + dt * (this.sanft ? 0.3 : 1)) % 3600;
    this.da = geh(this.da, Number(s.da), t / DAUER.da); this.offen = geh(this.offen, Number(s.offen), t / DAUER.offen); this.naht = s.naht ? geh(this.naht, 1, t / DAUER.naht) : geh(this.naht, 0, t / 0.3);
    this.weg = geh(this.weg, Number(this.weicht), t / 0.4); this.sperre = geh(this.sperre, Number(s.gesperrt), t / 0.4); this.nah = geh(this.nah, Number(this.nahe && s.offen && !s.gesperrt), t / 0.6); this.stern = geh(this.stern, Number(eigen), t / 0.3);
    if (EIGENER_RING.summtUm !== null && EIGENER_RING.summtUm !== this.summt) { this.summtSeit = 0; this.laute.push({ name: 'ring_summt', ort: O }); }
    this.summt = EIGENER_RING.summtUm; this.summtSeit += dt;
    const summt = Math.max(0, 1 - this.summtSeit / DAUER.summt), auf = this.offen;
    this.netz.visible = this.weg < 1 && (s.frei || this.da > 0);
    if (!this.netz.visible) return;
    u.uZeit!.value = this.uhr; u.uWeg!.value = this.weg; u.uDa!.value = this.da * this.da * (3 - 2 * this.da);
    // Es reißt auf, schwingt ein wenig über und steht dann.
    u.uOffen!.value = auf === 0 ? 0 : Math.min(1, auf * auf * (3 - 2 * auf) * (1 + 0.1 * Math.sin(auf * Math.PI)));
    u.uNaht!.value = this.naht; u.uFrei!.value = Number(s.frei); u.uSperre!.value = this.sperre; u.uNah!.value = this.sanft ? 0 : this.nah; u.uSumm!.value = summt;
    u.uPuls!.value = this.sanft || summt === 0 ? 0 : summt * 0.05 * Math.sin(this.summtSeit * 90);
    u.uStern!.value = this.stern; u.uSitzt!.value = EIGENER_RING.sitzt ? 1 : 0;
    if (eigen) u.uSterne!.value = EIGENER_RING.sterne;
    // Wer nicht selbst dreht, sieht ihn langsam wandern, sobald er offen ist.
    u.uRing!.value = eigen ? EIGENER_RING.winkel : auf * this.uhr * 0.25;
  }
  entsorgen(): void { this.netz.geometry.dispose(); this.netz.material.dispose(); }
}
export const WURMLOCHNR = WURMLOCH.nr;
