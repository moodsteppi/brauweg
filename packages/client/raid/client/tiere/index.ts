// Tiere in der Stadt: Tauben, Krähen, Spatzen und Amseln, Zombie-Mäuse, Tagfalter. Je Art eine Instanzgruppe (nah, fern, Schatten), ein gemeinsames Material (tiermaterial.ts).
import * as THREE from 'three';
import type { UmweltBild, UmweltKontext, UmweltTeil } from '../umwelt/typen.ts';
import { Bodenflecken } from './bodenflecken.ts';
import { fellBild } from './fell.ts';
import { formen, type Art, type Form } from './formen.ts';
import { Faltervolk } from './falter.ts';
import { Kleinvoegel } from './kleinvoegel.ts';
import { Kraehen } from './kraehen.ts';
import { Fahrwege } from './wagen.ts';
import { ladeModelle } from './modelle.ts';
import { Maeuse } from './maeuse.ts';
import { Tauben } from './tauben.ts';
import { schattenMaterial, Tiergruppe, TIERLICHT, tierMaterial, type Stufen } from './tiermaterial.ts';

export class Tiere implements UmweltTeil {
  readonly gruppe = new THREE.Group();
  readonly formen: Record<Art, Form>;
  readonly gruppen: Record<Art, Tiergruppe>;
  readonly tauben: Tauben; readonly maeuse: Maeuse; readonly kraehen: Kraehen; readonly klein: Kleinvoegel; readonly falter: Faltervolk;
  readonly flecken: Bodenflecken; readonly wege = new Fahrwege();
  private sonne: THREE.DirectionalLight | null | undefined;

  constructor(private k: UmweltKontext) {
    this.gruppe.name = 'tiere'; this.formen = formen();
    const mat = tierMaterial(fellBild(k.handy)), sch = k.handy ? null : schattenMaterial(), f = this.formen, h = k.handy;
    // Handy: eine Stufe gröber, weniger Tiere, keine Schatten
    const vogelStufen = (q: Form, nah: number, fern: number, weit: number, schatten = 0): Stufen => (h ? { nah: [q.fern, nah], weit: [q.weit, Math.ceil(weit / 3)] } : { nah: [q.nah, nah], fern: [q.fern, fern], weit: [q.weit, weit], ...(schatten ? { schatten: [q.weit, schatten] } : {}) });
    this.gruppen = {
      taube: new Tiergruppe('taube', vogelStufen(f.taube, h ? 6 : 8, 36, 120, 90), mat, sch), kraehe: new Tiergruppe('kraehe', h ? { nah: [f.kraehe.weit, 14], weit: [f.kraehe.weit, 24] } : vogelStufen(f.kraehe, 3, 8, 80), mat, null),
      spatz: new Tiergruppe('spatz', { nah: [h ? f.spatz.weit : f.spatz.nah, h ? 14 : 10], ...(h ? {} : { weit: [f.spatz.weit, 40] }) }, mat, null),
      maus: new Tiergruppe('maus', h ? { nah: [f.maus.fern, 16] } : { nah: [f.maus.nah, 8], fern: [f.maus.fern, 40], schatten: [f.maus.weit, 30] }, mat, sch),
      falter: new Tiergruppe('falter', { nah: [f.falter.nah, h ? 8 : 24] }, mat, null),
    };
    const fl = this.flecken = new Bodenflecken(h ? 12 : 160, h);
    this.tauben = new Tauben(k, this.gruppen.taube, f.taube, fl, this.wege); this.maeuse = new Maeuse(k, this.gruppen.maus, f.maus, fl, this.wege);
    const vs = h ? null : this.gruppen.taube; this.kraehen = new Kraehen(k, this.gruppen.kraehe, vs, f.kraehe, fl, this.wege); this.klein = new Kleinvoegel(k, this.gruppen.spatz, vs, f.spatz, fl, this.wege);
    this.falter = new Faltervolk(k, this.gruppen.falter, f.falter);
    for (const g of Object.values(this.gruppen)) this.gruppe.add(g.gruppe); this.gruppe.add(this.flecken.mesh);
    ladeModelle().then((m) => { for (const [art, g] of Object.entries(this.gruppen)) { if (!h || art === 'taube' || art === 'maus') g.tauschen('nah', m.get(`${art}.${h ? 'fern' : 'nah'}`)); g.tauschen('fern', m.get(art + '.fern')); } }, (e) => console.warn('Tiermodelle fehlen, Formen aus dem Code bleiben', e));
  }
  aktualisieren(b: UmweltBild) {
    if (this.sonne === undefined) { let w: THREE.Object3D = this.gruppe; while (w.parent) w = w.parent; this.sonne = null; w.traverse((o) => { if ((o as THREE.DirectionalLight).isDirectionalLight && !this.sonne) this.sonne = o as THREE.DirectionalLight; }); }
    const n = this.k.nacht.value; TIERLICHT.uTierNacht.value = n; TIERLICHT.uHell.value = 0.01 + 0.15 * (1 - n); TIERLICHT.uSchatten.value = 0.62 - 0.3 * n;
    if (this.sonne) TIERLICHT.uSonne.value.copy(this.sonne.position).sub(this.sonne.target.position).normalize();
    for (const g of Object.values(this.gruppen)) g.beginnen(); this.flecken.beginnen();
    b.kamera.updateMatrixWorld(); this.wege.merken(b.stoerer, b.dt); this.tauben.aktualisieren(b); this.maeuse.aktualisieren(b); this.kraehen.aktualisieren(b); this.klein.aktualisieren(b); this.falter.aktualisieren(b);
    for (const g of Object.values(this.gruppen)) g.fertig(); this.flecken.fertig();
  }
  /** Proben: Trupp oder Rudel an einen Ort setzen (Browser: spiel.umwelt.teile.find((t) => t.name === 'tiere').teil.probe('taube', x, y)) */
  probe(art: Art, x: number, y: number, zahl?: number) {
    const saat = Math.round(x * 31 + y), merke = (wo: object, liste: string, was: unknown) => { ((wo as Record<string, Map<string, unknown>>)[liste]).set(`p${x},${y}`, was); return was; };
    if (art === 'kraehe') return merke(this.kraehen, 'scharen', this.kraehen.schar(x, y, saat, zahl));
    if (art === 'spatz') return merke(this.klein, 'schwaerme', this.klein.schwarm([x, y], saat));
    return art === 'taube' ? merke(this.tauben, 'trupps', this.tauben.trupp(x, y, saat, zahl)) : merke(this.maeuse, 'rudel', this.maeuse.einrichten(x, y, saat, zahl));
  }
}
