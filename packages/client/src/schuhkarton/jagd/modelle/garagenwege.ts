/**
 * Was die Garage mit der Küche verbindet und sich bewegt: die Tür des Alien (garagentuer.ts), die Klappe über dem Vorratsschrank, hinter der die Rutsche
 * anfängt, und dahinter unten in der Wand ein ausgebrochenes Loch. Es ist jede Runde mit zwei Brettern vernagelt; je gelöstem Knackspiel löst sich eines und
 * hängt dann nur noch an einem Nagel. Durch die Ritzen fällt das Licht aus der Garage, daran sieht man das Loch auch hinter dem Schrank. Dazu die Geheimluke unter dem
 * Raumschiff (raumschiff.ts): Ihre beiden Klappen fallen hinter jedem wieder zu.
 */
import { Matrix4, type Bone } from 'three';

import { DURCHGAENGE, RUTSCHE_MASS as RUTSCHE, VORRATSSCHRANK } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARAGE_MASS as GARAGE, ortImPlan } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { GARAGENTIEFE } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { DurchgangSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, FLECK, klemme, lage, type Anstrich, type P2, type Saeule } from '../../modelle/stil-haus';
import { HOLZ, kreis, type Haus } from './formen';
import { AUS_DEM_PLAN, KUECHENWAND, MAUERMITTE as MITTE } from './garagenlage';
import { Garagentuer } from './garagentuer';
import { nachfedern, NACHFEDERN } from './klappern';
import { baueLukenplatte, lukenlage } from './raumschiff';

const einzig = (art: 'bretterloch' | 'rutsche' | 'schiffsluke'): (typeof DURCHGAENGE)[number] => DURCHGAENGE.find((d) => d.art === art)!;
const LOCH = einzig('bretterloch'), RUTSCH = einzig('rutsche'), LUKE = ortImPlan(einzig('schiffsluke').a), LUKENWEG = einzig('schiffsluke').nr, R = Math.PI / 2;
/** Die Öffnungen in der Mauer, im Plan der Garage (garagenlage.ts); ausgeschnitten werden sie in zimmer.ts. */
export const BRETTERLOCH = { x: ortImPlan(LOCH.a).x, breite: 1.7, hoch: 1.5 } as const;
/** Gemessen von der Küche aus. `rinne`: Zur Garage hin reicht die Öffnung tiefer, dort fällt die Rutsche schon ab. */
export const RUTSCHKLAPPE = { x: RUTSCHE.x, breite: 2, unten: VORRATSSCHRANK.hoehe, oben: VORRATSSCHRANK.hoehe + 2, rinne: VORRATSSCHRANK.hoehe - 0.5 } as const;
/** Sekunden, bis ein Brett herumgeschwungen ist. */
const FAELLT = 0.4;
/** So lange schwingt die Klappe hinter jemandem her. */
const SCHWINGT = 1.8;
/** Die Luke am Raumschiff: Sekunden, bis sie auf ist, bis sie wieder zufällt, und bis sie ausgewackelt hat. */
const LUKENZEIT = { auf: 0.16, bis: 0.85, zu: 0.22, ruhe: 1.8 } as const;
/** Je Brett: an welcher Seite der Nagel hält, wie hoch es sitzt und wie schief. */
const BRETTER = [{ seite: -1, y: 0.98, schief: 0.13 }, { seite: 1, y: 0.44, schief: 0.1 }] as const;
const BRETT = { lang: 2.3, hoch: 0.36, dick: 0.1, nagel: 0.98 } as const;
/** Gefressener Rand rings um das Loch, von unten links nach unten rechts. */
const RAND: readonly P2[] = [[-0.74, 0], [-0.82, 0.3], [-0.68, 0.52], [-0.8, 0.86], [-0.58, 1.06], [-0.6, 1.26], [-0.26, 1.22], [-0.08, 1.4], [0.2, 1.24], [0.46, 1.34], [0.6, 1.08], [0.8, 0.94], [0.7, 0.62], [0.82, 0.36], [0.74, 0]];

interface Brett { bone: Bone; wo: Matrix4; nr: 0 | 1; faellt: number; steht: number }

export class Garagenwege {
  private readonly bretter: Brett[] = [];
  private readonly klappe: Bone;
  private readonly tuer: Garagentuer;
  private readonly luke: readonly [unten: Bone, oben: Bone];
  private geklettert = Infinity;
  private auf = 0;
  private fortschritt = 0;
  private zittert = 0;
  private uhr = 0;
  private durch = Infinity;
  private tief = false;
  private erstes = true;
  /** Fliegt das Raumschiff, fliegt seine Luke mit (schiffsflug.ts). */
  schiff: { readonly rumpf: Matrix4; readonly boden: Matrix4; readonly bewegt: boolean } | null = null;

  constructor(h: Haus, private readonly sanft = false) {
    // Von beiden Seiten vernagelt: Man kommt auch von der Garage aus zurück.
    for (const [a, z, dreh, muster] of [[h.kueche, KUECHENWAND, Math.PI, 'kueche'], [h.garage, GARAGE.z0, 0, 'garage']] as const) {
      // Die Seite der Küche wird in den Maßen des Hauses gebaut.
      const { k, fest, boden } = a, hin = (m: Matrix4): Matrix4 => (a === h.kueche ? m.premultiply(AUS_DEM_PLAN) : m), wo = hin(lage(BRETTERLOCH.x, 0, z, dreh)), b = BRETTERLOCH.breite / 2 + 0.02, hoch = BRETTERLOCH.hoch + 0.02;
      k.an(fest, () => k.bei(wo, () => {
        k.blatt([[-b, 0], ...RAND, [b, 0], [b, hoch], [-b, hoch]], { muster, ...(muster === 'garage' && { farbe: '#a59eb6' }) }, [], 0.004);
        k.zug(RAND, '#5d5468', 9, 0.012);
        k.zug(RAND, FARBE.tinte, 1.8, 0.02);
      }));
      k.an(boden, () => k.bei(hin(amBoden(BRETTERLOCH.x, 0.03, z, dreh)), () => {
        k.bei(lage(0, -0.7, 0.006), () => k.fleck(FLECK.schein, 1.5, 1.4, dreh ? '#a98cff' : '#ffd98a', 0.3, 0.6));
        for (const [x, y, g] of [[-0.9, -0.5, 0.13], [0.7, -0.9, 0.09], [1.05, -0.35, 0.16], [-0.35, -1.1, 0.07], [0.2, -0.4, 0.1]] as const) k.bei(lage(x, y, 0.004), () => k.blatt(kreis(g, 5), { farbe: dreh ? '#d9c79c' : '#8f889f', linie: 0.8 }));
      }));
      for (const nr of [0, 1] as const) {
        const bone = k.gelenk(`bretterloch-${muster}-${nr}`), { lang, hoch: bh, dick, nagel } = BRETT, s = BRETTER[nr].seite;
        // Der Ursprung ist der Nagel, an dem es hängen bleibt.
        k.an(bone, () => k.bei(lage(-s * nagel, -bh / 2, 0.02), () => {
          const g = nr ? [[-lang / 2, 0.03], [lang / 2 - 0.08, 0], [lang / 2, bh * 0.45], [lang / 2 - 0.1, bh], [-lang / 2 + 0.06, bh]] as const : [[-lang / 2 + 0.05, 0], [lang / 2, 0.02], [lang / 2 - 0.06, bh], [-lang / 2 + 0.12, bh], [-lang / 2, bh * 0.5]] as const, holz: Anstrich = { ...HOLZ, farbe: nr ? '#b98452' : '#a86f43', linie: 1.4 };
          k.bei(lage(0, 0, dick), () => { k.platte(g, dick, holz, holz, { ...holz, muster: 'pappe' }); for (const x of [-nagel, nagel]) k.bei(lage(x, bh / 2, 0.012), () => k.blatt(kreis(0.06, 7), { farbe: '#5b6166', linie: 1 })); });
        }));
        this.bretter.push({ bone, wo: wo.clone().multiply(lage(s * nagel, BRETTER[nr].y + bh / 2, 0.02 + nr * 0.11, 0, 0, 0)), nr, faellt: 0, steht: Infinity });
      }
    }
    const { k } = h.garage;
    this.klappe = k.gelenk('rutschklappe');
    k.an(this.klappe, () => {
      const hh = RUTSCHKLAPPE.oben - RUTSCHKLAPPE.unten - 0.16, b = RUTSCHKLAPPE.breite - 0.14, gelb: Anstrich = { farbe: FARBE.senf, muster: 'stift', linie: 1.4 };
      k.bei(lage(0, -hh, 0), () => k.quader(b, hh, 0.09, gelb));
      // Vorn wie hinten: ein Pfeil, der die Rutsche hinuntersaust.
      for (const d of [0, Math.PI]) k.bei(lage(0, -hh / 2, 0, d), () => k.bei(lage(0, 0, 0.05), () => {
        k.blatt(kreis(0.6, 18), { farbe: FARBE.creme, linie: 1.3 }, [], 0.004);
        k.zug([[-0.36, 0.34], [-0.2, 0.3], [0, -0.02], [0.12, -0.2], [0.3, -0.24]], FARBE.terrakotta, 13, 0.012);
        k.zug([[0.14, -0.06], [0.34, -0.25], [0.12, -0.4]], FARBE.terrakotta, 13, 0.012);
      }));
    });
    // Der Rahmen der Klappe, in der Küche gut zu sehen: Daran erkennt man von unten, dass es dort oben hindurchgeht.
    for (const [a, z, dreh, auf] of [[h.kueche, KUECHENWAND, Math.PI, 0], [h.garage, GARAGE.z0, 0, GARAGENTIEFE]] as const) a.k.an(a.oben, () => a.k.bei(a === h.kueche ? lage(RUTSCHKLAPPE.x, RUTSCHKLAPPE.unten, z, dreh).premultiply(AUS_DEM_PLAN) : lage(RUTSCHKLAPPE.x, RUTSCHKLAPPE.unten + auf, z, dreh), () => {
      const hh = RUTSCHKLAPPE.oben - RUTSCHKLAPPE.unten, lack: Anstrich = { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.4 };
      for (const s of [-1, 1]) a.k.bei(lage(s * (RUTSCHKLAPPE.breite / 2 + 0.12), 0, 0.085), () => a.k.brett(0.26, hh + 0.24, 0.17, lack));
      a.k.bei(lage(0, hh, 0.085), () => a.k.brett(RUTSCHKLAPPE.breite, 0.26, 0.17, lack));
    }));
    this.tuer = new Garagentuer(h, sanft);
    this.luke = [k.gelenk('schiffsluke-unten'), k.gelenk('schiffsluke-oben')];
    for (const [i, b] of this.luke.entries()) k.an(b, () => baueLukenplatte(k, i === 0));
    this.stelle();
  }

  *bereiche(): Generator<readonly [Bone, Saeule]> {
    for (const { bone } of this.bretter) yield [bone, { x: BRETTERLOCH.x, z: MITTE, weit: 3, oben: 3 }];
    for (const b of this.luke) yield [b, { x: LUKE.x, z: LUKE.z, weit: 1.8, oben: 4 }];
    yield [this.klappe, { x: RUTSCHKLAPPE.x, z: MITTE, weit: 2, oben: RUTSCHKLAPPE.oben + GARAGENTIEFE + 1 }];
    yield* this.tuer.bereiche();
  }
  /** Über dem Schnitt sieht das Alien nichts: Dort sitzen die Flügel der Tür und die Klappe. */
  *verborgen(tief: number): Generator<Bone> { yield* this.tuer.verborgen(tief); if (tief > 0.3) yield this.klappe; }
  neu(): void { this.erstes = true; this.durch = this.geklettert = Infinity; this.tuer.neu(); for (const b of this.bretter) b.steht = Infinity; }
  setze(alle: readonly DurchgangSicht[]): void {
    const d = alle.find((e) => e.nr === LOCH.nr);
    if (!d) return;
    const auf = d.zustand === 'offen' ? BRETTER.length : d.auf;
    if (d.fortschritt > this.fortschritt && !this.erstes) this.zittert = 0.25;
    this.auf = auf;
    this.fortschritt = d.fortschritt;
    if (this.erstes) { for (const b of this.bretter) b.faellt = b.nr < auf ? 1 : 0; this.erstes = false; this.stelle(); }
  }
  /** `auf`: Das Alien will hindurch oder ist drüben. */
  setzeTor(auf: boolean): void { this.tuer.setze(auf); }
  get torZu(): boolean { return this.tuer.zu; }
  schwinge(nr: number): void { if (nr === RUTSCH.nr && !this.sanft) this.durch = 0; if (nr === LUKENWEG) this.geklettert = 0; }
  /** Liefert, ob die Liste des Verborgenen neu gerechnet werden muss. */
  aktualisieren(dt: number, tief: number): boolean {
    let bewegt = this.zittert > 0 || this.durch < SCHWINGT || this.geklettert < LUKENZEIT.ruhe || this.schiff?.bewegt === true;
    this.uhr += dt;
    this.zittert = Math.max(0, this.zittert - dt);
    this.durch += dt;
    this.geklettert += dt;
    this.tuer.aktualisieren(dt);
    for (const b of this.bretter) {
      const ziel = b.nr < this.auf ? 1 : 0;
      if (b.faellt !== ziel) { b.faellt = ziel ? Math.min(1, b.faellt + dt / FAELLT) : 0; b.steht = 0; bewegt = true; }
      else if (b.steht < NACHFEDERN) { b.steht += dt; bewegt = true; }
    }
    if (bewegt) this.stelle();
    const war = this.tief;
    this.tief = tief > 0.3;
    return war !== this.tief;
  }
  private stelle(): void {
    for (const { bone, wo, nr, faellt, steht } of this.bretter) {
      const { seite, schief } = BRETTER[nr], nach = this.sanft ? 0 : nachfedern(steht) * 0.35, zittert = nr === this.auf && this.zittert > 0 ? Math.sin(this.uhr * 70) * 0.04 : 0;
      // Es fällt um den Nagel, bis es senkrecht neben dem Loch hängt.
      bone.matrix.copy(wo).multiply(lage(0, 0, 0, 0, 0, seite * (schief + faellt * faellt * (R - 0.16 - schief) + nach) + zittert));
    }
    const t = this.durch, w = t < SCHWINGT ? Math.exp(-1.9 * t) * Math.sin(7.5 * t + 0.4) * (1 - (t / SCHWINGT) ** 2) * 1.1 : 0;
    this.klappe.matrix.copy(lage(RUTSCHKLAPPE.x, RUTSCHKLAPPE.oben + GARAGENTIEFE - 0.08, MITTE, 0, -w));
    const g = this.geklettert, zu = klemme((g - LUKENZEIT.bis) / LUKENZEIT.zu), auf = g < LUKENZEIT.ruhe ? klemme(g / LUKENZEIT.auf) * (1 - zu * zu) + (zu === 1 ? 0.12 * Math.exp(-(g - LUKENZEIT.bis - LUKENZEIT.zu) * 6) * Math.abs(Math.sin((g - LUKENZEIT.bis - LUKENZEIT.zu) * 13)) : 0) : 0, l = lukenlage(auf);
    this.luke[0].matrix.copy(l.unten); this.luke[1].matrix.copy(l.oben);
    if (this.schiff) { this.luke[0].matrix.premultiply(this.schiff.rumpf); this.luke[1].matrix.premultiply(this.schiff.boden); }
  }
}
