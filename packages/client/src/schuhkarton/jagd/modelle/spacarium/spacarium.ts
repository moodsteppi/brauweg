/**
 * Das Spacarium auf dem Futtertisch: ein Becken, in dem ein Stück Weltall steht, und darin Wesen aus lila Energie, die wie Nervenzellen aussehen. Fest ist nur das Gestell; das Dunkel zeichnet
 * weltall.ts, die Wesen bewegt nervennetz.ts und malt nervenbild.ts.
 */
import type { Mesh } from 'three';

import { SPACARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { lage, wuerfel, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, rundeck, type Haus } from '../formen';
import { LEUCHTET, papp } from '../terrarien/bauteile';
import { LEISTE, MITTE, PFOSTEN, WANNE, WESEN } from './mass';
import { baueNervenbild, type Nervenbild } from './nervenbild';
import { Nervennetz } from './nervennetz';
import { baueWeltall, type Weltall } from './weltall';

const S = SPACARIUM, BREIT = S.x1 - S.x0, TIEF = S.z1 - S.z0, LILA = papp('#4a3a78', 1.4), DUNKEL = papp('#2b2447', 1.3), 
  /** Ohne Strich: Der wird ein Stück zur Kamera gerückt und schiene hinten durch das Weltall. */
  MESSING = papp('#d9a548', 0), SCHALE = papp('#4a3a78', 0);
/** Wanne, Pfosten, Leisten und das Schild. Alles zusammen ein Gegenstand: Steht er im Blick, wird er im Ganzen durchscheinend. */
export function baueSpacarium(h: Haus, fein: boolean): void {
  const { k, fest } = h.terrarien, n = fein ? 12 : 8;
  k.an(fest, () => k.bei(lage(MITTE.x, S.boden, MITTE.z), () => k.stueck(() => {
    k.quader(BREIT, 0.07, TIEF, DUNKEL); 
    for (const s of [-1, 1]) { k.bei(lage(0, 0.07, s * (TIEF / 2 - 0.055)), () => k.quader(BREIT - 0.08, WANNE - 0.1, 0.03, SCHALE)); k.bei(lage(s * (BREIT / 2 - 0.055), 0.07, 0), () => k.quader(0.03, WANNE - 0.101, TIEF - 0.14, SCHALE)); } 
    // Die Wanne ist hohl, und auch das Messing läuft nur ringsum: Innen ist kein Boden zu sehen, sonst wäre das Weltall dort zu Ende.
    for (const s of [-1, 1]) { k.bei(lage(0, WANNE - 0.03, s * (TIEF / 2 - 0.025)), () => k.quader(BREIT, 0.027, 0.05, MESSING)); k.bei(lage(s * (BREIT / 2 - 0.025), WANNE - 0.029, 0), () => k.quader(0.05, 0.025, TIEF - 0.1, MESSING)); }
    const hoch = S.hoehe - S.boden, oben = hoch - LEISTE;
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.bei(lage(x * (BREIT / 2 - PFOSTEN / 2), WANNE, z * (TIEF / 2 - PFOSTEN / 2)), () => k.quader(PFOSTEN, oben - WANNE, PFOSTEN, LILA));
    for (const z of [-1, 1]) k.bei(lage(0, oben, z * (TIEF / 2 - 0.075)), () => k.quader(BREIT, LEISTE, 0.15, LILA));
    for (const x of [-1, 1]) k.bei(lage(x * (BREIT / 2 - 0.075), oben + 0.004, 0), () => k.quader(0.15, LEISTE - 0.004, TIEF - 0.3, DUNKEL));
    for (const s of [-1, 1]) k.bei(lage(0, 0.07 + (WANNE - 0.1) / 2, s * (TIEF / 2 - 0.034), s < 0 ? Math.PI : 0), () => tafel(k, n));
  })));
}
/** Vorn und hinten: das Schild mit dem Planeten, daneben Lämpchen und ein Regler. */
function tafel(k: Bastler, n: number): void {
  k.blatt(rundeck(1.7, 0.17, 0.05, 2), { farbe: '#f3e6c8', muster: 'papier', linie: 1.2 });
  k.blatt(kreis(0.055, n).map(([a, b]): P2 => [a - 0.62, b]), { farbe: '#8a5fe0', linie: 0.9 }, [], 0.004); k.zug([[-0.73, -0.03], [-0.62, 0.006], [-0.51, 0.03]], '#2d2a32', 2, 0.008);
  // „SPACE“ in fünf Strichen je Buchstabe wäre zu klein zum Lesen: Sterne, die sich verbinden, sagen es auch.
  const P: readonly P2[] = [[-0.36, -0.02], [-0.16, 0.035], [0.02, -0.03], [0.2, 0.03], [0.4, -0.01], [0.6, 0.035]]; k.zug(P, '#8a5fe0', 1.8, 0.004); for (const [x, y] of P) k.blatt(kreis(0.022, 6).map(([a, b]): P2 => [a + x, b + y]), { farbe: '#c04bf0', linie: 0.7 }, [], 0.009);
  for (const [i, f] of ['#c98bff', '#ff8fd8', '#8fd0ff'].entries()) for (const s of [-1, 1]) k.bei(lage(s * (1.25 + i * 0.24), 0, -0.012), () => k.kugel(0.042, 7, papp(f, 0.9, LEUCHTET), 0.03));
  for (const s of [-1, 1]) k.blatt(kasten(0.5, 0.1).map(([a, b]): P2 => [a + s * 2.3, b]), { farbe: '#2b2447', linie: 1 }, [], 0.003);
}

/** Alles Bewegte darin. */
export class Spacariumleben {
  private readonly all: Weltall;
  private readonly bild: Nervenbild;
  private netz: Nervennetz;
  private gesehen = true;
  constructor(private readonly fein: boolean, private readonly sanft = false) {
    this.all = baueWeltall(fein); this.bild = baueNervenbild(fein ? WESEN.hoch : WESEN.niedrig, fein, wuerfel(877)); this.netz = this.neuesNetz();
    this.all.netz.onBeforeRender = () => { this.gesehen = true; };
    this.zeige();
  }
  private neuesNetz(): Nervennetz { const n = new Nervennetz(this.fein ? WESEN.hoch : WESEN.niedrig, wuerfel(2029)); for (let i = 0; i < 240; i++) n.schritt(0.05); return n; }
  get netze(): readonly Mesh[] { return [this.all.netz, this.bild.netz]; }
  get nerven(): Nervennetz { return this.netz; }
  neu(): void { this.netz = this.neuesNetz(); this.gesehen = true; }
  /** Hier stehen Füße; gezählt wird, wo der Kopf ist. */
  gaeste(fuesse: readonly Punkt3[]): void { this.netz.besuch(fuesse.map((f) => ({ x: f.x - MITTE.x, y: f.y + 1.1 - MITTE.y, z: f.z - MITTE.z }))); }
  /** Solange niemand hinsieht, steht alles still. */
  aktualisieren(dt: number): void {
    if (!this.gesehen) return;
    this.gesehen = false;
    const mal = dt * (this.sanft ? 0.3 : 1);
    for (let rest = Math.min(0.2, mal); rest > 1e-6; rest -= 0.05) this.netz.schritt(Math.min(0.05, rest));
    this.zeige();
  }
  private zeige(): void { this.bild.stelle(this.netz); this.all.stelle(this.netz.zeit); }
  entsorgen(): void { this.all.netz.removeFromParent(); this.all.entsorgen(); this.bild.entsorgen(); }
}
