/**
 * Die drei Türen, durch die das Alien in den Garten langt: Balkontür, Haustür und Hintertür. Es sind halbe Türen wie am Stall: Unten
 * bleibt ein Stück zu, gerade so hoch wie die abgeschnittene Wand in der Sicht des Alien, und kein Mensch kommt darüber. Oben gehen zwei
 * Flügel auf, sobald die Hand dort hinauswill, und nur an dieser einen Tür. Von draußen gehören Rahmen und untere Hälfte dazu: Ohne sie
 * steht man vor einem Loch in der Wand.
 */
import type { Bone } from 'three';

import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { TUERLOCH } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { AUSSENWAND, GARTENTUEREN, INNEN } from '@brauweg/schuhkarton-kern/jagd/grund';

import { FARBE, klemme, lage, type Anstrich, type P2, type Saeule } from '../../modelle/stil-haus';
import { LEISTE, SCHNITT, type Abteil, type Haus } from './formen';
import { nachfedern, NACHFEDERN } from './klappern';

/** Bis hierher reicht die Öffnung in der Wand: Das Alien geht aufrecht hindurch. */
export const TUEROBEN = 11.2;
type Tuer = (typeof GARTENTUEREN)[number];
const R = Math.PI / 2, LACK = ['#4f8a97', '#b5677d', '#7d9464'] as const;
/** In welchem Zimmer sie sitzt, in der Reihenfolge von GARTENTUEREN. */
const ZIMMER = ['flur', 'schlafzimmer', 'flur'] as const;
/** Sekunden, bis ein Flügel offen steht, und wie weit er aufgeht. */
const DAUER = 0.4, WEIT = 1.9;
/** Von innen gesehen: x läuft an der Wand entlang, +z zeigt ins Zimmer, der Ursprung liegt in der Mitte der Tür an der Innenseite der Wand. */
const wo = (t: Tuer): ReturnType<typeof lage> => { const m = (t.von + t.bis) / 2; return t.achse === 'z' ? lage(m, 0, INNEN.z0) : t.seite < 0 ? lage(INNEN.x0, 0, m, R) : lage(INNEN.x1, 0, m, -R); };

export class Gartentueren {
  private readonly fluegel: { bone: Bone; tuer: number; seite: -1 | 1 }[] = [];
  private readonly offen = GARTENTUEREN.map(() => 0);
  private readonly ziel = GARTENTUEREN.map(() => 0);
  /** Sekunden, seit sie angeschlagen sind: Danach federn sie nach. */
  private readonly steht = GARTENTUEREN.map(() => Infinity);
  private tief = false;

  constructor(h: Haus, private readonly sanft = false) {
    GARTENTUEREN.forEach((t, nr) => {
      const a: Abteil = h[ZIMMER[nr]!], { k, fest, wand } = a, breit = t.bis - t.von, lack: Anstrich = { farbe: LACK[nr]!, muster: 'tischholz', gross: 0.6, linie: 1.4 };
      k.bei(wo(t), () => {
        for (const s of [-1, 1]) {
          // Reicht die Tür bis an eine Mauer, steckte der Pfosten in ihr und teilte sich die Fläche mit der Tapete.
          const r = s * (t.achse === 'x' && t.seite < 0 ? -1 : 1), weit = ((t.achse === 'x' ? MAUER.z : MAUER.x) - (t.von + t.bis) / 2) * r - breit / 2 - MAUER.dicke / 2, b = weit > -MAUER.dicke ? Math.min(0.6, weit) : 0.6;
          if (b < 0.02) continue;
          // Hinten bündig mit der Wand, nicht in die Laibung hinein.
          k.an(fest, () => k.bei(lage(s * (breit + b) / 2, 0, 0.105), () => k.brett(b, SCHNITT, 0.21, { ...LEISTE, linie: 1.3 })));
          k.an(wand, () => k.bei(lage(s * (breit + b) / 2, SCHNITT, 0.105), () => k.brett(b, TUEROBEN - SCHNITT, 0.21, { ...LEISTE, linie: 1.3 })));
        }
        k.an(wand, () => k.bei(lage(0, TUEROBEN, 0.09), () => k.brett(breit + 1.2, 0.7, 0.28, { ...LEISTE, linie: 1.3 })));
        // Die Kante der unteren Hälfte: Darüber geht es hinaus.
        if (nr) k.an(fest, () => {
          k.blatt([[-breit / 2, 0], [breit / 2, 0], [breit / 2, SCHNITT], [-breit / 2, SCHNITT]], lack, [], 0.03);
          k.zug([[0, 0], [0, SCHNITT]], FARBE.tinte, 1.4, 0.04);
        });
      });
      this.aussen(h.garten, t, nr, lack);
      for (const s of [-1, 1] as const) {
        const bone = k.gelenk(`gartentuer-${nr}-${s}`), l = breit / 2 - 0.04, hh = TUEROBEN - SCHNITT - 0.06;
        this.fluegel.push({ bone, tuer: nr, seite: s });
        // Von der Angel aus: Der Flügel reicht zur Mitte der Tür.
        k.an(bone, () => k.bei(lage((-s * l) / 2, 0, 0), () => {
          // In der Haustür reicht die Katzenklappe über die untere Hälfte hinauf: Dort fehlt jedem Flügel unten an der Mitte ein Stück.
          if (nr) k.quader(l, hh, 0.2, lack);
          else {
            const innen = (-s * l) / 2, ecke = -s * (l / 2 + 0.04 - TUERLOCH.b / 2), oben = TUERLOCH.hoch - SCHNITT - 0.03, umriss: P2[] = [[-innen, 0], [ecke, 0], [ecke, oben], [innen, oben], [innen, hh], [-innen, hh]];
            k.bei(lage(0, 0, 0.1), () => k.platte(s > 0 ? [...umriss].reverse() : umriss, 0.2, lack, lack, lack));
          }
          for (const v of [1, -1]) k.bei(lage(0, 0, v * 0.1, v > 0 ? 0 : Math.PI), () => {
            for (const [y, b] of [[0.7, 4.1], [5.5, 4]] as const) k.bei(lage(0, y, 0.03), () => k.brett(l * 0.68, b, 0.06, { ...lack, linie: 1.1 }));
            k.bei(lage(-s * v * (l / 2 - 0.4), 3.9, 0.25), () => k.kugel(0.26, 8, { farbe: FARBE.senf, muster: 'stift' }));
          });
        }));
      }
    });
    this.stelle();
  }
  /** Was man vom Garten aus davon sieht. Hier läuft x von außen gesehen nach rechts, und +z zeigt in den Garten. */
  private aussen({ k, fest, wand }: Abteil, t: Tuer, nr: number, lack: Anstrich): void {
    const breit = t.bis - t.von, rahmen: Anstrich = { ...LEISTE, linie: 1.3 }, frei = nr ? 0 : TUERLOCH.b / 2 + 0.16;
    k.bei(wo(t), () => k.bei(lage(0, 0, -AUSSENWAND - 0.05, Math.PI), () => {
      for (const s of [-1, 1]) {
        k.an(fest, () => k.bei(lage(s * (breit / 2 + 0.3), 0, 0.12), () => k.brett(0.6, SCHNITT, 0.24, rahmen)));
        k.an(wand, () => k.bei(lage(s * (breit / 2 + 0.3), SCHNITT, 0.12), () => k.brett(0.6, TUEROBEN - SCHNITT, 0.24, rahmen)));
        // Die untere Hälfte: je Flügel ein Brett mit Füllung, und vorn dran eine Schwelle. In der Haustür sitzt die Katzenklappe dazwischen.
        const l = breit / 2 - frei, x = s * (frei + l / 2);
        k.an(fest, () => {
          k.bei(lage(x, 0, 0.07), () => k.brett(l - 0.03, SCHNITT, 0.14, lack));
          k.bei(lage(x, 0.2, 0.17), () => k.brett(l * 0.74, SCHNITT - 0.4, 0.06, { ...lack, linie: 1.1 }));
          k.bei(lage(x, SCHNITT - 0.07, 0.12), () => k.brett(l, 0.09, 0.3, rahmen));
        });
      }
      k.an(wand, () => {
        k.bei(lage(0, TUEROBEN, 0.16), () => k.brett(breit + 1.5, 0.55, 0.32, rahmen));
        // Eine Lampe auf der Seite, auf der die Leitung nicht hängt.
        k.bei(lage(breit / 2 + 1.35, 7.6, 0), () => {
          k.bei(lage(0, 0.95, 0.3), () => k.brett(0.16, 0.16, 0.6, { farbe: FARBE.tinte }));
          k.bei(lage(0, 0.86, 0.5), () => k.brett(0.86, 0.14, 0.86, { farbe: FARBE.tinte }));
          k.bei(lage(0, 0.1, 0.5), () => k.brett(0.6, 0.76, 0.6, { farbe: FARBE.senf, muster: 'stift', linie: 1.2 }));
          k.bei(lage(0, 0, 0.5), () => k.brett(0.7, 0.1, 0.7, { farbe: FARBE.tinte }));
        });
      });
    }));
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const { bone, tuer } of this.fluegel) { const t = GARTENTUEREN[tuer]!, m = (t.von + t.bis) / 2; yield [bone, { x: t.achse === 'x' ? t.bei : m, z: t.achse === 'x' ? m : t.bei, weit: t.bis - t.von, oben: TUEROBEN }]; } }
  /** Für das Alien ist über dem Schnitt nichts, auch kein Flügel. */
  *verborgen(tief: number): Generator<Bone> { if (tief > 0.3) for (const f of this.fluegel) yield f.bone; }
  /** `auf`: je Tür, ob sie offen stehen soll. */
  setze(auf: readonly boolean[]): void { auf.forEach((a, i) => { this.ziel[i] = a ? 1 : 0; }); }
  neu(): void { this.ziel.forEach((z, i) => { this.offen[i] = z; this.steht[i] = Infinity; }); this.stelle(); }
  /** Liefert, ob die Liste des Verborgenen neu gerechnet werden muss. */
  aktualisieren(dt: number, tief: number): boolean {
    let bewegt = false;
    this.offen.forEach((o, i) => {
      if (o !== this.ziel[i]) { this.offen[i] = o + klemme(this.ziel[i]! - o, -dt / DAUER, dt / DAUER); this.steht[i] = 0; bewegt = true; }
      else if (this.steht[i]! < NACHFEDERN) { this.steht[i]! += dt; bewegt = true; }
    });
    if (bewegt) this.stelle();
    const war = this.tief;
    this.tief = tief > 0.3;
    return war !== this.tief;
  }
  private stelle(): void {
    for (const { bone, tuer, seite } of this.fluegel) {
      const t = GARTENTUEREN[tuer]!, o = this.offen[tuer]!, nach = this.sanft ? 0 : nachfedern(this.steht[tuer]!) * 0.16, w = o * o * (3 - 2 * o) * WEIT + (o < 1 ? Math.abs(nach) : nach);
      bone.matrix.copy(wo(t)).multiply(lage(seite * ((t.bis - t.von) / 2 - 0.02), SCHNITT + 0.03, -AUSSENWAND / 2, seite * w));
    }
  }
}
