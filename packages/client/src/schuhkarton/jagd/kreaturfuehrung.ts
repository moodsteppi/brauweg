/**
 * Wo die Kreatur im Bild ist und was sie dort tut, und wie das Terrarium gerade aussieht. Die Regeln kennen nur Ort und Lage; hier wird daraus ein Tier: Im Terrarium schläft sie, hängt am Ast und kommt nach
 * vorn, sobald jemand davorsteht. Draußen schaut sie nach der Hand. Wird sie gepackt, hängt sie an der Hand, wie man sie sieht, und in ihrer Blase schwebt sie heim.
 *
 * Zeichnet nichts und kennt keine Regel. Was sie im Terrarium treibt, hängt nur an der Uhr der Runde: So sehen es alle gleich.
 */
import { flaecheUnter, TERRARIUM } from '@brauweg/schuhkarton-kern/jagd/arena';
import { hinterGlas } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { HINAUS } from '@brauweg/schuhkarton-kern/jagd/kreatur';
import { aliensIn } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { Flaeche, KreaturLage, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { mische, mischeWinkel } from '../abgleich';
import { HEBEHOEHE } from './modelle/dinge';
import type { Haltung, Pose } from './modelle/kreatur';
import type { Terrariumbild } from './modelle/terrarium';
import { ASTPLATZ, NEST } from './modelle/terrariummass';
import type { Ablaufbild } from './spielablauf';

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
/** Die Blase wächst und platzt in so vielen Sekunden. */
const BLASE = 0.28;
const kurz = (w: number): number => Math.atan2(Math.sin(w), Math.cos(w));
const weit = (a: Punkt3, b: Punkt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class Kreaturfuehrung {
  private war: Punkt3 | null = null;
  private lage: KreaturLage = 'drin';
  private rest: Punkt3 = { x: 0, y: 0, z: 0 };
  private deckel = 0;
  private klappe = { w: 0, v: 0 };
  private winkel = 0;
  /** Wo sie im letzten Bild war; `null`: Sie ist gerade nicht zu sehen. */
  pose: Pose | null = null;

  /** `hand`: wo die Hand dieses Alien im Bild ist. `spielt`: Die eigene Figur sitzt gerade an der Aufgabe mit dem Glöckchen. */
  bild(b: Ablaufbild, dt: number, hand: (nr: number) => Punkt3 | null, fest: readonly Flaeche[], spielt: boolean): Terrariumbild & { sofort: boolean } {
    const { von, bis, t } = b, k = bis.kreatur, zeit = mische(von.zeit, bis.zeit, t), { auf } = bis.terrarium, da = k === null || k.lage === 'drin';
    // Der Deckel hebt sich erst, wenn sie hinaufschaut.
    const offen = k ? k.lage !== 'drin' && !(k.lage === 'raus' && zeit - k.seit < 0.35) && (k.lage !== 'heim' || zeit < k.seit + k.dauer + 0.2) : bis.nurKreatur;
    this.deckel = b.frisch ? Number(offen) : offen ? Math.min(1, this.deckel + (1.02 - this.deckel) * (1 - Math.exp(-DECKEL.auf * dt))) : Math.max(0, this.deckel - dt * DECKEL.zu * (0.12 + 0.5 * (1 - this.deckel)));
    const sofort = b.frisch || !this.war, pose = k && this.stelle(b, zeit, dt, hand, fest, sofort);
    if (!pose) this.war = null;
    this.pose = pose;
    const blase = k?.lage === 'heim' ? Math.min(1, (zeit - k.seit) / BLASE, Math.max(0, (k.seit + k.dauer - zeit) / BLASE)) : 0;
    const draussen = k ? !da : bis.nurKreatur;
    this.schwinge(bis.terrarium.offen, dt, b.frisch);
    return { loch: auf >= 1 || draussen, riegel: auf >= 2 || draussen, deckel: this.deckel, schale: !draussen && !spielt, kreatur: pose, blase, klappe: this.klappe.w, sofort };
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

  private stelle(b: Ablaufbild, zeit: number, dt: number, hand: (nr: number) => Punkt3 | null, fest: readonly Flaeche[], sofort: boolean): Pose {
    const { von, bis, t } = b, k = bis.kreatur!, vorher = von.kreatur, a = vorher && weit(vorher, k) < SPRUNG ? vorher : k;
    const wechselt = !sofort && this.lage !== k.lage && (this.lage === 'hand' || k.lage === 'hand' || k.lage === 'heim' || k.lage === 'drin' || this.lage === 'drin');
    this.lage = k.lage;
    let ort: Punkt3 = { x: mische(a.x, k.x, t), y: mische(a.y, k.y, t), z: mische(a.z, k.z, t) }, winkel = mischeWinkel(a.winkel, k.winkel, t), haltung: Haltung = 'steht', { tempo } = k, schaut: Punkt3 | null = null, boden: number | null = null;
    switch (k.lage) {
      case 'drin': return this.daheim(b, zeit, dt, sofort);
      case 'raus': {
        const s = (zeit - k.seit) / k.dauer;
        haltung = s < HINAUS.wartet || (s >= HINAUS.klettert && s < HINAUS.schaut) || s >= HINAUS.flattert ? 'steht' : 'fliegt';
        // Erst schaut sie hinauf zum Deckel, dann vom Rand einmal in jede Richtung, und unten stemmt sie sich gegen die große Klappe.
        if (s < HINAUS.wartet) { ort = { ...ort, y: Math.max(ort.y, NEST.y) }; winkel = 0.15; schaut = { x: ort.x - 0.5, y: ort.y + 3, z: ort.z + 1.4 }; }
        else if (s < HINAUS.klettert) winkel = 0.2;
        else if (s < HINAUS.schaut) { winkel = s < (HINAUS.klettert + HINAUS.schaut) / 2 ? -0.75 : 0.7; schaut = { x: ort.x + Math.sin(winkel) * 5, y: ort.y - 1, z: ort.z + 5 }; }
        else if (s >= HINAUS.flattert) { winkel = Math.PI / 2; boden = 0; tempo = KRABBELT; schaut = { x: ort.x + 5, y: s < HINAUS.stupst ? 1.6 : 0.6, z: ort.z }; }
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
      case 'heim': haltung = 'schwebt'; break;
      default: {
        boden = flaecheUnter(ort.x, ort.z, ort.y + 0.2, fest)?.y ?? 0;
        const nah = aliensIn(bis).filter((x) => x.pflicht === null).map((x) => x.hand).sort((p, q) => Math.hypot(p.x - ort.x, p.z - ort.z) - Math.hypot(q.x - ort.x, q.z - ort.z))[0];
        if (nah && Math.hypot(nah.x - ort.x, nah.z - ort.z) < 9) schaut = { x: nah.x, y: 1.6, z: nah.z };
        else { const m = bis.menschen.find((f) => Math.hypot(f.x - ort.x, f.z - ort.z) < 6 && Math.abs(f.y - ort.y) < 2); if (m) schaut = { x: m.x, y: m.y + 0.8, z: m.z }; }
      }
    }
    if (sofort) this.rest = { x: 0, y: 0, z: 0 };
    else if (wechselt && this.war) { const r = { x: this.war.x - ort.x, y: this.war.y - ort.y, z: this.war.z - ort.z }; this.rest = Math.hypot(r.x, r.y, r.z) < SPRUNG ? r : { x: 0, y: 0, z: 0 }; }
    else { const s = Math.exp(-GLEITET * dt); this.rest = { x: this.rest.x * s, y: this.rest.y * s, z: this.rest.z * s }; }
    this.war = { x: ort.x + this.rest.x, y: ort.y + this.rest.y, z: ort.z + this.rest.z };
    this.winkel = winkel;
    return { ...this.war, winkel, haltung, tempo, schreck: k.flitzt || haltung === 'zappelt', muede: k.lage === 'muede', schaut, boden };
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
    return { ...ort, winkel: sofort ? hin : this.winkel, haltung: fliegt ? 'fliegt' : oben ? 'haengt' : !besuch && !unterwegs && uhr > 1.5 && uhr < TAG.schlaeft - 0.8 ? 'liegt' : 'steht', tempo: unterwegs && !fliegt ? KRABBELT : 0, schreck: false, muede: false, schaut, boden: oben || fliegt ? null : NEST.y - 0.02 };
  }
}
