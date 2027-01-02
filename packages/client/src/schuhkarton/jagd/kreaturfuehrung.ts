/**
 * Wo die Kreatur im Bild ist und was sie dort tut, und wie das Terrarium gerade aussieht. Die Regeln kennen nur Ort und Lage; hier wird daraus ein Tier: Im Terrarium schläft sie, hängt am Ast und kommt nach
 * vorn, sobald jemand davorsteht. Draußen schaut sie nach der Hand. Wird sie gepackt, hängt sie an der Hand, wie man sie sieht, und in ihrer Blase schwebt sie heim.
 *
 * Zeichnet nichts und kennt keine Regel. Was sie im Terrarium treibt, hängt nur an der Uhr der Runde: So sehen es alle gleich.
 */
import { flaecheUnter, TERRARIUM } from '@brauweg/schuhkarton-kern/jagd/arena';
import { hinterGlas, VERSATZ } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { HINAUS } from '@brauweg/schuhkarton-kern/jagd/kreatur';
import { tierort } from '@brauweg/schuhkarton-kern/jagd/ritt';
import { aliensIn } from '@brauweg/schuhkarton-kern/jagd/tun';
import { RITT } from '@brauweg/schuhkarton-kern/jagd/werte';
import type { Flaeche, KreaturLage, MenschId, MenschSicht, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { mische, mischeWinkel } from '../abgleich';
import { HEBEHOEHE } from './modelle/dinge';
import { bildhoehe, gleite } from './ebene';
import type { Haltung, Pose, Wandstand } from './modelle/kreatur';
import type { Terrariumbild } from './modelle/terrarium';
import { ASTPLATZ, NEST } from './modelle/terrariummass';
import { ortVon, type Ablaufbild } from './spielablauf';

/** Weiter (m) auseinander liegen zwei Meldungen nur, wenn dazwischen etwas anderes war. */
const SPRUNG = 3;
/** Kommt sie in eine Hand oder wieder heraus, gleitet sie hinüber, so straff (je Sekunde). */
const GLEITET = 12;
/** Vorn an der Scheibe, neben dem Loch: Von hier schaut sie zu. Und unter dem Deckel, wenn oben schon jemand die Schale hält. */
const VORN: Punkt3 = { x: TERRARIUM.x + 1.02, y: NEST.y, z: TERRARIUM.z + 0.52 }, DARUNTER: Punkt3 = { x: TERRARIUM.x + 0.25, y: NEST.y, z: TERRARIUM.z + 0.3 };
/** So nah (m) muss jemand sein, damit sie aufwacht: in der Höhle oder oben auf dem Ausguck. */
const WACHT_AUF = 3.6;
/** Ist niemand da: Schlafen, zum Ast hinauf, hängen, wieder hinunter. Sekunden, von vorn nach `runde`. */
const TAG = { runde: 26, schlaeft: 11, haengt: 22 } as const;
/** So schnell krabbelt sie im Terrarium (m/s), und so schnell ist der Deckel oben und wieder zu (je Sekunde). */
const KRABBELT = 1.7, DECKEL = { auf: 9, zu: 7 } as const;
/** Die große Klappe schwingt so weit auf (Bogenmaß), federt dabei nach und fällt am Ende zu. */
const KLAPPE = { auf: 2.75, zieht: 46, bremst: 5.2, prallt: 0.22 } as const;
/** Auf dem Tisch, in Sekunden: So lange sieht sie sich um, dann putzt sie sich, und von vorn. Zuletzt duckt sie sich. `dreht`: so weit dabei zur Seite (Bogenmaß). */
const WARTET = { runde: 4.2, schaut: 2.1, springt: 0.9, dreht: 0.9 } as const;
/** Die Blase wächst und platzt in so vielen Sekunden. */
const BLASE = 0.28;
/** An der Wand dreht sie den Kopf dorthin, wohin sie klettert, höchstens so weit (Bogenmaß) neben hinauf und so straff (je Sekunde). */
const KOPF = { weit: 1.3, straff: 9, ab: 0.4 } as const;
const kurz = (w: number): number => Math.atan2(Math.sin(w), Math.cos(w));
const weit = (a: Punkt3, b: Punkt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Wer gerade auf ihr sitzt oder aufspringt. `ort`: im Maß des Kerns, wo sie ist, er noch nicht. */
export interface Reiter { mensch: MenschId; ritt: NonNullable<MenschSicht['ritt']>; ort: Punkt3; winkel: number; tempo: number }

export class Kreaturfuehrung {
  /** Im letzten Bild ritt man selbst auf ihr: Das Gerät weiß es ein Zehntel früher als das Bild der anderen, auch beim Absteigen. */
  private meins = false;
  private kopf = 0;
  /** Wo der Kern sie im letzten Bild hatte: Daran sieht man, wohin sie klettert. */
  private kern: Punkt3 | null = null;
  reiter: Reiter | null = null;
  private war: Punkt3 | null = null;
  private lage: KreaturLage = 'drin';
  private rest: Punkt3 = { x: 0, y: 0, z: 0 };
  private deckel = 0;
  private klappe = { w: 0, v: 0 };
  private winkel = 0;
  /** Wo sie im letzten Bild war; `null`: Sie ist gerade nicht zu sehen. */
  pose: Pose | null = null;

  /** `hand`: wo die Hand dieses Alien im Bild ist. `spielt`: Die eigene Figur sitzt gerade an der Aufgabe mit dem Glöckchen. */
  bild(b: Ablaufbild, dt: number, hand: (nr: number) => Punkt3 | null, fest: readonly Flaeche[], spielt: boolean, vonOben = false): Terrariumbild & { sofort: boolean } {
    const { von, bis, t } = b, k = bis.kreatur, zeit = mische(von.zeit, bis.zeit, t), { auf } = bis.terrarium, da = k === null || k.lage === 'drin';
    // Der Deckel hebt sich erst, wenn sie hinaufschaut.
    const offen = k ? k.lage !== 'drin' && !(k.lage === 'raus' && zeit - k.seit < 0.35) && (k.lage !== 'heim' || zeit < k.seit + k.dauer + 0.2) : bis.nurKreatur;
    this.deckel = b.frisch ? Number(offen) : offen ? Math.min(1, this.deckel + (1.02 - this.deckel) * (1 - Math.exp(-DECKEL.auf * dt))) : Math.max(0, this.deckel - dt * DECKEL.zu * (0.12 + 0.5 * (1 - this.deckel)));
    const sofort = b.frisch || !this.war, sass = this.reiter;
    this.reiter = reiterIn(b);
    const pose = k && (this.reiter ? this.geritten(this.reiter, b, dt, fest, sofort, vonOben) : this.stelle(b, zeit, dt, hand, fest, sofort, sass !== null));
    if (!pose) this.war = null;
    if (!this.reiter) this.kern = null;
    this.pose = pose;
    const blase = k?.lage === 'heim' && !k.flattert ? Math.min(1, (zeit - k.seit) / BLASE, Math.max(0, (k.seit + k.dauer - zeit) / BLASE)) : 0;
    const draussen = k ? !da : bis.nurKreatur;
    this.schwinge(bis.terrarium.offen, dt, b.frisch);
    // Die Hülle platzt, sobald es losgeht; kurz vorher flackert sie.
    const huelle = k?.lage === 'wartet' ? { da: Math.min(1, Math.max(0, zeit - k.seit) / BLASE), rest: k.seit + k.dauer - zeit } : null;
    return { loch: auf >= 1 || draussen, riegel: auf >= 2 || draussen, deckel: this.deckel, schale: !draussen && !spielt, kreatur: pose, blase, huelle, klappe: this.klappe.w, sofort };
  }
  /** Eine Feder zieht die Klappe auf; zu fällt sie von selbst und hüpft noch einmal. */
  private schwinge(offen: boolean, dt: number, sofort: boolean): void {
    const k = this.klappe;
    if (sofort) { k.w = offen ? KLAPPE.auf : 0; k.v = 0; return; }
    for (let rest = Math.min(dt, 0.1); rest > 1e-6; rest -= 1 / 120) {
      const s = Math.min(rest, 1 / 120);
      k.v += ((offen ? KLAPPE.auf - k.w : -Math.sin(Math.min(k.w, 1.5)) * 0.6 - 0.1) * KLAPPE.zieht - k.v * (offen ? KLAPPE.bremst : 0.6)) * s;
      k.w += k.v * s;
      if (k.w < 0) { k.w = 0; k.v = k.v < -1 ? -k.v * KLAPPE.prallt : 0; }
    }
  }

  private stelle(b: Ablaufbild, zeit: number, dt: number, hand: (nr: number) => Punkt3 | null, fest: readonly Flaeche[], sofort: boolean, ebenGeritten: boolean): Pose {
    const { von, bis, t } = b, k = bis.kreatur!, vorher = von.kreatur, a = vorher && weit(vorher, k) < SPRUNG ? vorher : k;
    // Eben abgestiegen, und das Bild der anderen zeigt ihn noch auf ihr: Solange bleibt sie stehen, sonst liefe sie seinen letzten Weg ein zweites Mal.
    const meins = this.meins && b.eigen !== null && k.reiter === b.neu.ich.mensch && k.lage === 'frei';
    if (meins && this.pose) return { ...this.pose, wand: null, haltung: 'steht', tempo: 0, traegt: false };
    this.meins = false;
    const wechselt = !sofort && (ebenGeritten || this.lage !== k.lage) && (ebenGeritten || this.lage === 'hand' || k.lage === 'hand' || k.lage === 'heim' || k.lage === 'drin' || this.lage === 'drin');
    this.lage = k.lage;
    let ort: Punkt3 = gleite(a, k, t), winkel = mischeWinkel(a.winkel, k.winkel, t), haltung: Haltung = 'steht', { tempo } = k, schaut: Punkt3 | null = null, boden: number | null = null;
    switch (k.lage) {
      case 'drin': return this.daheim(b, zeit, dt, sofort);
      case 'raus': {
        const s = (zeit - k.seit) / k.dauer;
        haltung = s < HINAUS.wartet || (s >= HINAUS.klettert && s < HINAUS.schaut) || s >= HINAUS.flattert ? 'steht' : 'fliegt';
        // Erst schaut sie hinauf zum Deckel, dann vom Rand einmal in jede Richtung, und unten stemmt sie sich gegen die große Klappe.
        if (s < HINAUS.wartet) { ort = { ...ort, y: Math.max(ort.y, NEST.y) }; winkel = 0.15; schaut = { x: ort.x - 0.5, y: ort.y + 3, z: ort.z + 1.4 }; }
        else if (s < HINAUS.klettert) winkel = 0.2;
        else if (s < HINAUS.schaut) { winkel = s < (HINAUS.klettert + HINAUS.schaut) / 2 ? -0.75 : 0.7; schaut = { x: ort.x + Math.sin(winkel) * 5, y: ort.y - 1, z: ort.z + 5 }; }
        else if (s >= HINAUS.flattert) { winkel = Math.PI / 2; boden = VERSATZ.y; tempo = KRABBELT; schaut = { x: ort.x + 5, y: VERSATZ.y + (s < HINAUS.stupst ? 1.6 : 0.6), z: ort.z }; }
        break;
      }
      case 'hand': {
        const wer = aliensIn(bis).find((x) => x.kreatur), h = wer && hand(wer.nr);
        // `h` ist die Stelle am Boden darunter. Gehoben wird sie so hoch wie jedes Ding, das eine Hand hält.
        if (h) ort = { x: h.x, y: h.y + HEBEHOEHE, z: h.z };
        haltung = 'zappelt';
        winkel = k.winkel;
        break;
      }
      case 'wartet': {
        // Sie sieht sich um, putzt sich, und zuletzt duckt sie sich zum Sprung. Ist jemand da, schaut sie ihn an und macht sich klein für ihn: Steig auf!
        const s = zeit - k.seit, gast = bis.menschen.find((f) => Math.hypot(f.x - ort.x, f.z - ort.z) < RITT.neugier.weit && Math.abs(f.y - ort.y) < RITT.hoch);
        boden = VERSATZ.y; tempo = 0;
        if (gast) { schaut = { x: gast.x, y: bildhoehe(gast) + 0.8, z: gast.z }; haltung = Math.hypot(gast.x - ort.x, gast.z - ort.z) <= RITT.reichweite ? 'duckt' : 'steht'; }
        else if (k.dauer - s < WARTET.springt) haltung = 'duckt';
        else if (s % WARTET.runde > WARTET.schaut) haltung = 'putzt';
        else winkel = k.winkel + WARTET.dreht * Math.sin((s / WARTET.schaut) * 2 * Math.PI);
        break;
      }
      case 'heim': haltung = k.flattert ? 'segelt' : 'schwebt'; ort.y = bildhoehe(ort); break;
      default: {
        boden = bildhoehe({ ...ort, y: flaecheUnter(ort.x, ort.z, ort.y + 0.2, fest)?.y ?? 0 });
        const nah = aliensIn(bis).filter((x) => x.pflicht === null).map((x) => x.hand).sort((p, q) => Math.hypot(p.x - ort.x, p.z - ort.z) - Math.hypot(q.x - ort.x, q.z - ort.z))[0];
        if (nah && Math.hypot(nah.x - ort.x, nah.z - ort.z) < 9) schaut = { x: nah.x, y: 1.6, z: nah.z };
        else { const m = bis.menschen.find((f) => Math.hypot(f.x - ort.x, f.z - ort.z) < 6 && Math.abs(f.y - ort.y) < 2); if (m) schaut = { x: m.x, y: bildhoehe(m) + 0.8, z: m.z }; }
        ort.y = bildhoehe(ort);
      }
    }
    this.winkel = winkel;
    return { ...this.hinueber(ort, dt, sofort, wechselt), winkel, haltung, tempo, schreck: k.flitzt || haltung === 'zappelt', schaut, boden };
  }

  /** Wechselt, wer sagt, wo sie ist, gleitet sie das Stück hinüber. */
  private hinueber(ort: Punkt3, dt: number, sofort: boolean, wechselt: boolean): Punkt3 {
    if (sofort) this.rest = { x: 0, y: 0, z: 0 };
    else if (wechselt && this.war) { const r = { x: this.war.x - ort.x, y: this.war.y - ort.y, z: this.war.z - ort.z }; this.rest = Math.hypot(r.x, r.y, r.z) < SPRUNG ? r : { x: 0, y: 0, z: 0 }; }
    else { const s = Math.exp(-GLEITET * dt); this.rest = { x: this.rest.x * s, y: this.rest.y * s, z: this.rest.z * s }; }
    return this.war = { x: ort.x + this.rest.x, y: ort.y + this.rest.y, z: ort.z + this.rest.z };
  }

  /** Mit jemandem auf dem Rücken ist sie genau dort, wo er für die Regeln ist; der eigene Ritt kommt aus der Vorhersage und wartet auf niemanden. */
  private geritten(r: Reiter, b: Ablaufbild, dt: number, fest: readonly Flaeche[], sofort: boolean, vonOben: boolean): Pose {
    const { ritt, ort } = r, meins = r.mensch === b.neu.ich.mensch && b.eigen !== null, wechselt = !sofort && (this.lage !== 'frei' || this.kern === null || meins !== this.meins), war = this.kern ?? ort;
    this.meins = meins;
    this.lage = 'frei';
    this.kern = { ...ort };
    const haengt = ritt.nx !== 0 || ritt.nz !== 0, d = { x: ort.x - war.x, y: ort.y - war.y, z: ort.z - war.z }, hoch = dt > 0 ? d.y / dt : 0, quer = dt > 0 ? (d.x * ritt.nz - d.z * ritt.nx) / dt : 0, schnell = Math.hypot(hoch, quer);
    let wand: Wandstand | null = null, { tempo } = r;
    if (haengt) {
      if (!this.pose?.wand) this.kopf = 0;
      if (schnell > KOPF.ab && schnell < 20) this.kopf += (klemme(Math.atan2(quer, Math.max(hoch, 0.2 * schnell)), KOPF.weit) - this.kopf) * (1 - Math.exp(-KOPF.straff * dt));
      wand = { nx: ritt.nx, nz: ritt.nz, kopf: this.kopf };
      if (hoch < -0.5 * schnell) tempo = -tempo;
    }
    const y = bildhoehe(ort), unter = flaecheUnter(ort.x, ort.z, ort.y + 0.2, fest)?.y ?? 0;
    const haltung: Haltung = ritt.lage === 'steigt' ? 'duckt' : ritt.lage === 'segelt' ? 'segelt' : 'steht';
    const nah = aliensIn(b.bis).filter((x) => x.pflicht === null).map((x) => x.hand).sort((p, q) => weg(p, ort) - weg(q, ort))[0], droht = nah !== undefined && weg(nah, ort) < 9;
    this.winkel = r.winkel;
    // Fliegt ihr eine Hand hinterher, schielt sie dorthin; sonst schaut sie, wohin es geht, und beim Aufspringen auf den, der kommt.
    const schaut = ritt.lage === 'steigt' ? b.bis.menschen.find((m) => m.id === r.mensch) ?? null : droht ? { x: nah.x, y: y + 1.2, z: nah.z } : null;
    return { ...this.hinueber({ x: ort.x, y, z: ort.z }, dt, sofort, wechselt), winkel: r.winkel, haltung, tempo, schreck: false, schaut, boden: bildhoehe({ ...ort, y: unter }), wand, anWand: !vonOben, traegt: true };
  }

  /** Im Terrarium geht sie, wohin die Uhr oder die Neugier sie zieht: am Boden zu Fuß, zum Ast hinauf mit den Flügeln. */
  private daheim({ bis }: Ablaufbild, zeit: number, dt: number, sofort: boolean): Pose {
    const besuch = bis.menschen.filter((m) => hinterGlas(m) && Math.hypot(m.x - TERRARIUM.x, m.z - TERRARIUM.z) < WACHT_AUF).sort((a, b) => a.id - b.id)[0], uhr = zeit % TAG.runde;
    const ziel = besuch ? (bis.terrarium.auf >= 2 ? DARUNTER : VORN) : uhr < TAG.schlaeft || uhr >= TAG.haengt ? NEST : ASTPLATZ;
    const hier = sofort || !this.war ? { ...ziel } : this.war, d = weit(hier, ziel), schritt = Math.min(d, KRABBELT * dt), ort = d > 1e-4 ? { x: hier.x + ((ziel.x - hier.x) / d) * schritt, y: hier.y + ((ziel.y - hier.y) / d) * schritt, z: hier.z + ((ziel.z - hier.z) / d) * schritt } : { ...ziel };
    const unterwegs = d > 0.04, fliegt = unterwegs && Math.abs(ziel.y - hier.y) > 0.1, oben = !fliegt && ort.y > NEST.y + 0.5;
    this.war = ort;
    this.rest = { x: 0, y: 0, z: 0 };
    const schaut = besuch ? { x: besuch.x, y: besuch.y + 0.8, z: besuch.z } : null, hin = unterwegs ? Math.atan2(ziel.x - hier.x, ziel.z - hier.z) : besuch ? Math.atan2(besuch.x - ort.x, besuch.z - ort.z) * 0.7 : oben ? 0.1 : 0.35;
    this.winkel += kurz(hin - this.winkel) * (1 - Math.exp(-9 * dt));
    return { ...ort, winkel: sofort ? hin : this.winkel, haltung: fliegt ? 'fliegt' : oben ? 'haengt' : !besuch && !unterwegs && uhr > 1.5 && uhr < TAG.schlaeft - 0.8 ? 'liegt' : 'steht', tempo: unterwegs && !fliegt ? KRABBELT : 0, schreck: false, schaut, boden: oben || fliegt ? null : NEST.y - 0.02 };
  }
}

const klemme = (w: number, g: number): number => Math.max(-g, Math.min(g, w));
const weg = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Der eigene Ritt steht schon in der Vorhersage, jeder andere in den beiden Sichten, zwischen denen das Bild gerade gleitet. */
function reiterIn(b: Ablaufbild): Reiter | null {
  const { eigen: e, bis } = b, ich = b.neu.ich.mensch;
  if (e && !e.gefuehrt && e.figur.ritt && ich !== null) {
    const { ritt } = e.figur;
    return { mensch: ich, ritt, ort: ritt.lage === 'steigt' ? tierort(e.figur) : { x: e.x, y: e.y, z: e.z }, winkel: e.winkel, tempo: e.tempo };
  }
  const id = bis.kreatur?.reiter ?? null, m = id === null || (id === ich && e) ? undefined : bis.menschen.find((f) => f.id === id), o = m?.ritt ? ortVon(b.von, bis, b.t, m.id) : null;
  return m?.ritt && o ? { mensch: m.id, ritt: m.ritt, ort: m.ritt.lage === 'steigt' && m.ritt.nach ? m.ritt.nach : o, winkel: o.winkel, tempo: m.tempo } : null;
}
