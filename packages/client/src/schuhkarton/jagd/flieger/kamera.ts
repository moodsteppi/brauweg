/**
 * Die Kamera an der Hakenkanone und im Papierflugzeug. An der Kanone liegt man beinahe auf dem Rücken und schaut zum Ring hinauf, oder über das Raumschiff hinweg auf den Kaugummi im Rolltor; im Flug hängt sie dicht hinter dem Heck,
 * legt sich mit in die Kurve und wird mit dem Tempo weiter. Auf den beiden Brettern unter der Decke bleibt sie dicht hinter ihm: Die gewohnte stünde dort über dem Dach oder hinter der Mauer.
 * Ebenso auf dem Brett mit dem Farbeimer: Dort drückt ihn die Mauer im Rücken heran, dafür steigt sie höher und schaut steiler hinab.
 * Wer aus dem Steigrohr kommt, schaut dabei zuerst zum Papierflugzeug hinüber.
 * Am Seil bleibt die gewohnte: Dort will man sich nach der Hand umsehen.
 */
import { EIMERBRETT } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { GARAGE } from '@brauweg/schuhkarton-kern/jagd/grund';
import { BRETTER, DECKENRING, FLUGZEUGPLATZ, LOCH, zielstelle } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import type { Luftweg, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FLUG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { insBild, tiefe } from '../ebene';
import { hochkant, kurz, type Blickziel, type Kameralage } from '../kamera';
import { TORBLICK, ZIELGIER, ZIELORT } from './bedienung';

/** `hinten`, `drueber`: Meter vom Heck; `voraus`: So weit vor der Nase schaut sie hin. `legt`: So viel von der Schräglage macht sie mit. */
const HINTER = { hinten: 3.5, hochkant: 4.4, drueber: 1.15, voraus: 5, folgt: 5.2, legt: 0.34, offen: 58, weiter: 17 } as const;
const ZIELT = { offen: 62, hochkant: 74, folgt: 0.35 } as const, TOR = { offen: 34, hochkant: 54 } as const;
/** `hinten`, `hoch`: so weit hinter und über den Füßen, wenn Platz ist. `flacher`: um so viel weniger schaut sie hinab als die gewohnte, quer und hochkant; auf dem kleinen Brett mehr, denn dort geht der Blick in die Ferne. `seitlich`: Er steht nicht genau davor. */
const BRETTBLICK = { hinten: 2.7, hoch: 1.95, flacher: { steigbrett: [0.32, 0.46], flugbrett: [0.12, 0.3], eimerbrett: [0.05, 0.12] }, seitlich: 0.4, offen: 60 } as const;
/** Steht er so dicht vor der Mauer, dass sie gar nicht hinter ihn passt: so viel höher, so steil hinab, quer und hochkant, und so weit offen. */
const GEDRAENGT = { hoeher: 0.75, neigung: [0.86, 0.94], offen: 66 } as const;
/** So lange (s) gleitet sie von der einen Haltung in die andere. */
const HINUEBER = 0.55;
/** So weit bleibt sie von Mauern und Dach weg. */
const LUFT = 0.35;
const klemme = (w: number, a: number, b: number): number => Math.max(a, Math.min(b, w));
const mische = (a: number, b: number, u: number): number => a + (b - a) * u;

const drin = ({ x, z }: Punkt): boolean => x < GARAGE.x1 + 0.2 && x > GARAGE.x0 - 0.2 && z > GARAGE.z0 - 0.2 && z < GARAGE.z1 + 0.2;
/** Solange er selbst drinnen ist (`er`), bleibt sie es auch, und wo die Mauer ist, geht sie durch das Loch und nicht daneben. */
function zwaenge({ x, y, z }: Punkt3, er: Punkt): Punkt3 {
  if (drin(er)) return { x: klemme(x, GARAGE.x0 + LUFT, GARAGE.x1 - LUFT), y: Math.min(y, FLUG.decke + 1), z: klemme(z, GARAGE.z0 + LUFT, GARAGE.z1 - LUFT) };
  const u = klemme(1 - (Math.abs(z - LOCH.z) - 0.5) / 1.3, 0, 1);
  if (u === 0 || x < GARAGE.x0 || x > GARAGE.x1) return { x, y, z };
  return { x: mische(x, klemme(x, LOCH.x - LOCH.breit * 0.65, LOCH.x + LOCH.breit * 0.65), u), y: mische(y, klemme(y, LOCH.y - LOCH.hoch * 0.6, LOCH.y + LOCH.hoch * 0.6), u), z };
}

type Brett = Pick<(typeof BRETTER)[number], 'x' | 'y' | 'z' | 'b' | 't'> & { name: (typeof BRETTER)[number]['name'] | 'eimerbrett' };
const ALLE: readonly Brett[] = [...BRETTER, { name: 'eimerbrett', x: EIMERBRETT.x, y: EIMERBRETT.y, z: EIMERBRETT.z, b: EIMERBRETT.b, t: EIMERBRETT.t }];
/** Auch mitten im Sprung noch. */
const brettVon = ({ x, y, z }: Punkt3): Brett | null => ALLE.find((b) => Math.abs(x - b.x) <= b.b / 2 && Math.abs(z - b.z) <= b.t / 2 && y > b.y - 0.3) ?? null;
/** Etwas links neben das Flugzeug, denn links steht er selbst. */
const ZUM_FLUGZEUG: Blickziel = { x: FLUGZEUGPLATZ.x + 2, z: FLUGZEUGPLATZ.z, steiler: 0 };
/** Wer aus dem Steigrohr kommt, sieht als Erstes, was da drüben steht. Wer selbst dreht, hat Vorrang (kamera.ts). */
export const brettziel = (f: Punkt3): Blickziel | null => (brettVon(f)?.name === 'steigbrett' ? ZUM_FLUGZEUG : null);

export class Luftkamera {
  private art: 'zielt' | 'flug' | 'brett' | null = null;
  private von: Kameralage | null = null;
  private seit = HINUEBER;
  private uhr = 0;
  private readonly weich = { gier: 0, steigt: 0, rollt: 0, tempo: 0, x: 0, z: 0 };
  constructor(private readonly ruhig = false) {}

  neu(): void { this.art = this.von = null; this.seit = HINUEBER; }
  /** Zeigt sie gerade etwas anderes als die gewohnte Kamera? */
  get an(): boolean { return this.art !== null; }

  /** `f`: wo die eigene Figur nach den Regeln ist. `sonst`: was die gewohnte Kamera zeigte. `zuletzt`: was eben auf dem Bild war. */
  bild(dt: number, weg: Luftweg | null, f: Punkt3 & { winkel: number }, sonst: Kameralage, zuletzt: Kameralage | null, seiten: number): Kameralage {
    this.uhr += dt;
    // Am Seil neben dem Brett noch nicht, erst wenn er darauf steht.
    const brett = weg ? null : brettVon(f), art = weg?.art === 'zielt' || weg?.art === 'flug' ? weg.art : brett ? 'brett' : null;
    if (art !== this.art) {
      this.art = art;
      this.von = zuletzt;
      this.seit = 0;
      if (weg?.art === 'flug') Object.assign(this.weich, { gier: f.winkel, steigt: 0, rollt: 0, tempo: weg.tempo });
      if (weg?.art === 'zielt') Object.assign(this.weich, { x: weg.x, z: weg.z });
    } else this.seit += dt;
    const soll = weg?.art === 'zielt' ? this.zielt(dt, weg, seiten) : weg?.art === 'flug' ? this.fliegt(dt, weg, f, seiten) : brett ? this.schaut(brett, f, sonst, seiten) : sonst;
    const u = klemme(this.seit / HINUEBER, 0, 1), v = this.von;
    if (!v || u >= 1) { this.von = null; return soll; }
    const w = u * u * (3 - 2 * u), kippen = mische(v.kippen ?? 0, soll.kippen ?? 0, w);
    return { ort: { x: mische(v.ort.x, soll.ort.x, w), y: mische(v.ort.y, soll.ort.y, w), z: mische(v.ort.z, soll.ort.z, w) }, gier: v.gier + kurz(soll.gier - v.gier) * w, neigung: mische(v.neigung, soll.neigung, w), oeffnung: mische(v.oeffnung, soll.oeffnung, w), kippen };
  }

  private zielt(dt: number, weg: Extract<Luftweg, { art: 'zielt' }>, seiten: number): Kameralage {
    const s = this.weich, k = 1 - Math.exp(-6 * dt), ort = insBild(weg.gummi ? TORBLICK : ZIELORT), atmet = this.ruhig ? 0 : 0.006 * Math.sin(this.uhr * 1.9);
    s.x += (weg.x - s.x) * k; s.z += (weg.z - s.z) * k;
    if (weg.gummi) {
      const auf = insBild(zielstelle({ x: s.x * ZIELT.folgt, z: s.z * ZIELT.folgt }, true)), dx = auf.x - ort.x, dz = auf.z - ort.z;
      return { ort, gier: Math.atan2(dx, dz), neigung: -Math.atan2(auf.y - ort.y, Math.hypot(dx, dz)) + atmet * 0.5, oeffnung: mische(TOR.offen, TOR.hochkant, hochkant(seiten)) };
    }
    const ring = insBild(DECKENRING), x = ring.x + s.x * ZIELT.folgt - ort.x, z = ring.z + s.z * ZIELT.folgt - ort.z, h = ring.y - ort.y;
    // Vom Ring weg gerechnet und nicht aus x und z allein: So steil hinauf drehte sich das Bild sonst im Kreis.
    const vorn = Math.sin(ZIELGIER) * x + Math.cos(ZIELGIER) * z, rechts = -Math.cos(ZIELGIER) * x + Math.sin(ZIELGIER) * z;
    return { ort, gier: ZIELGIER - Math.atan2(rechts, h) * 0.4, neigung: -Math.atan2(h, vorn) + atmet, oeffnung: mische(ZIELT.offen, ZIELT.hochkant, hochkant(seiten)) };
  }

  private schaut(brett: Brett, f: Punkt3, sonst: Kameralage, seiten: number): Kameralage {
    const { hinten, hoch, flacher, seitlich, offen } = BRETTBLICK, [quer, hochkantig] = flacher[brett.name], vx = Math.sin(sonst.gier), vz = Math.cos(sonst.gier), h = hochkant(seiten);
    const o = zwaenge({ x: f.x - vx * hinten - vz * seitlich, y: brett.y + hoch + Math.max(0, f.y - brett.y) * 0.5, z: f.z - vz * hinten + vx * seitlich }, f);
    const frei = { ort: insBild(o), gier: sonst.gier, neigung: sonst.neigung - mische(quer, hochkantig, h), oeffnung: Math.max(offen, sonst.oeffnung) };
    if (brett.name !== 'eimerbrett') return frei;
    const eng = klemme(1 - Math.hypot(f.x - o.x, f.z - o.z) / hinten, 0, 1), { hoeher, neigung } = GEDRAENGT;
    return { ...frei, ort: { ...frei.ort, y: frei.ort.y + hoeher * eng }, neigung: mische(frei.neigung, mische(neigung[0], neigung[1], h), eng), oeffnung: Math.max(frei.oeffnung, mische(offen, GEDRAENGT.offen, eng)) };
  }

  private fliegt(dt: number, weg: Extract<Luftweg, { art: 'flug' }>, f: Punkt3 & { winkel: number }, seiten: number): Kameralage {
    const s = this.weich, k = 1 - Math.exp(-HINTER.folgt * dt), hoch = hochkant(seiten), t = this.uhr, zittert = this.ruhig ? 0 : 0.4 + 0.6 * klemme(weg.tempo / FLUG.schnell, 0, 1);
    s.gier = kurz(s.gier + kurz(f.winkel - s.gier) * k);
    s.rollt += (weg.rollt - s.rollt) * k;
    s.tempo += (weg.tempo - s.tempo) * k * 0.6;
    s.steigt += (klemme(weg.nase * (weg.nase > 0 ? FLUG.hoch : FLUG.runter) - FLUG.gleitet, -0.6, 0.4) - s.steigt) * k;
    const weit = mische(HINTER.hinten, HINTER.hochkant, hoch) + 0.5 * klemme(s.tempo / FLUG.schnell, 0, 1), vx = Math.sin(s.gier), vz = Math.cos(s.gier);
    // Zuerst nach den Regeln, dann ins Bild: So liegt sie mit dem Flugzeug auf derselben schrägen Stufe hinter der Mauer.
    const o = zwaenge({ x: f.x - vx * weit * Math.cos(s.steigt), y: f.y + HINTER.drueber - weit * Math.sin(s.steigt) * 0.7, z: f.z - vz * weit * Math.cos(s.steigt) }, f), stufe = f.y - insBild(f).y;
    const ort = { x: o.x, y: o.y - (tiefe(o) > 0 && stufe > 0 ? Math.max(stufe, tiefe(o)) : stufe) + zittert * 0.03 * Math.sin(t * 7.3), z: o.z };
    const zx = f.x + Math.sin(f.winkel) * HINTER.voraus - ort.x, zz = f.z + Math.cos(f.winkel) * HINTER.voraus - ort.z, zy = f.y - stufe + 0.35 + Math.sin(s.steigt) * HINTER.voraus - ort.y;
    return {
      ort, gier: Math.atan2(zx, zz) + zittert * 0.006 * Math.sin(t * 5.1), neigung: -Math.atan2(zy, Math.hypot(zx, zz)), kippen: this.ruhig ? 0 : -s.rollt * HINTER.legt + zittert * 0.012 * Math.sin(t * 6.1 + 1),
      oeffnung: HINTER.offen + HINTER.weiter * klemme((s.tempo - FLUG.langsam) / (FLUG.schnell - FLUG.langsam), 0, 1) + 9 * hoch,
    };
  }
}
