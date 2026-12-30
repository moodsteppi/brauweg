/**
 * Setzt den Krach auf die Bewegung: Jeder Aufschlag eines Krachmachers (`AUFPRALL`) klingt in dem Bild, in dem er zu sehen ist, und wo der
 * Boden bebt, klirrt es, sobald das Beben dort ist. Läuft mit derselben Uhr wie das Haus (`haus.aktualisieren`): Hakt das Bild, hakt der Ton mit.
 *
 * Gemeldet wird über `Szene.klinge`. Das Ereignis `krach` selbst ist stumm.
 */
import { KRACHMACHER } from '@brauweg/schuhkarton-kern/jagd/krach';
import type { KrachArt, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Klangmelder } from '../klang';
import { AUFPRALL, BEBT, klavierlauf, type Aufprall, type Tritt } from '../modelle/krachbewegung';
import type { Geklirr } from '../modelle/klappern';
import { trittAuf } from '../modelle/krachzeug';
import type { Krachname } from './krachklaenge';

/** `um`: Sekunden nach dem Tritt. `hoehe`: so viel höher als aufgenommen. */
export interface Note { um: number; name: Krachname; staerke: number; hoehe: number }
interface Satz {
  schlag: Krachname;
  /** Wie hoch der wievielte Aufschlag klingt. */
  hoehe?: (i: number, tritt: Tritt & { lang: number }) => number;
  /** Was darunter liegt: Es knarrt oder rollt über mehrere Aufschläge hinweg. */
  dazu?: Omit<Note, 'hoehe'>;
}
/** C-Dur in Halbtönen, eine Zahl je Taste der Matte. */
const LEITER = [0, 2, 4, 5, 7, 9, 11, 12] as const;
const SATZ: Readonly<Record<KrachArt, Satz>> = {
  // Platt gedrückt klingt sie tief, losgelassen hoch.
  ente: { schlag: 'ente_quietscht', hoehe: (i) => [0.82, 1.08, 0.95, 1.15, 1, 1.2][i] ?? 1 },
  diele: { schlag: 'diele_klappt', dazu: { name: 'diele_knarrt', um: 0, staerke: 1 } },
  // Vier Glöckchen, jedes hat seinen Ton.
  glocke: { schlag: 'gloeckchen', hoehe: (i) => [1, 1.19, 0.89, 1.33][i % 4]! },
  folie: { schlag: 'folie_knallt' },
  // Erst knirscht die Sohle, dann fallen Krümel.
  kruemel: { schlag: 'kruemel_knirschen', hoehe: (i) => (i ? 1.35 : 1) },
  dosen: { schlag: 'dose_scheppert', dazu: { name: 'dosen_rollen', um: 0.55, staerke: 0.5 } },
  klavier: { schlag: 'klavier_taste', hoehe: (i, tritt) => { const { hin, erste } = klavierlauf(tritt.lang, tritt); return 2 ** (LEITER[erste + hin * i]! / 12); } },
  murmeln: { schlag: 'murmel_klickt', dazu: { name: 'murmeln_rollen', um: 0.08, staerke: 1 } },
};

/** Zwei Aufschläge so dicht (s) beieinander hört man als einen. Dann klingt nur der stärkere. */
const DICHT = 0.045;
/** Über so viele Sekunden misst man, wie laut etwas ist (aussteuerung.ts). */
const FENSTER = 0.4;
function einzeln(l: readonly Aufprall[]): Aufprall[] {
  const da: Aufprall[] = [];
  for (const a of [...l].sort((x, y) => y.staerke - x.staerke)) if (da.every((b) => Math.abs(b.um - a.um) >= DICHT)) da.push(a);
  return da.sort((x, y) => x.um - y.um);
}
/** Ausgesteuert ist der einzelne Schlag. Prasseln viele zugleich, werden sie so weit leiser, dass alle zusammen so laut sind wie einer. */
const gedraengt = (l: readonly Aufprall[]): number => Math.sqrt(Math.max(1, ...l.map((a) => l.filter((b) => b.um >= a.um && b.um < a.um + FENSTER).reduce((s, b) => s + b.staerke ** 2, 0))));

/** Was zu hören ist, wenn jemand so darauftritt. Nach der Zeit geordnet. */
export function noten(art: KrachArt, tritt: Tritt & { lang: number }): Note[] {
  const { schlag, hoehe, dazu } = SATZ[art], l = einzeln(AUFPRALL[art]), teil = gedraengt(l);
  return [...(dazu ? [{ ...dazu, hoehe: 1 }] : []), ...l.map(({ um, staerke }, i): Note => ({ um, name: schlag, staerke: staerke / teil, hoehe: hoehe?.(i, tritt) ?? 1 }))].sort((a, b) => a.um - b.um);
}

/** Schwächer als das hört man nichts mehr. */
const HOERBAR = 0.08;

export class Krachklang {
  private wartet: (Note & { ort: Punkt3 })[] = [];

  constructor(private readonly klinge: Klangmelder) {}

  /** Jemand tritt darauf. `sanft`: Im Bild zittert nur kurz, was klingt; so lange klingt es dann auch. */
  krach(stelle: number, fuss?: Punkt, sanft = false): void {
    const k = KRACHMACHER[stelle];
    if (!k) return;
    for (const n of noten(k.art, trittAuf(k, fuss))) if (!sanft || n.um < BEBT) this.wartet.push({ ...n, ort: { x: k.x, y: 0.3, z: k.z } });
  }
  klirre(g: Geklirr | null): void {
    if (g && g.kraft >= HOERBAR) this.wartet.push({ um: g.nach, name: 'klirren', staerke: g.kraft, hoehe: 1, ort: g.ort });
  }
  neu(): void { this.wartet = []; }
  aktualisieren(dt: number): void {
    if (this.wartet.length === 0) return;
    for (const n of this.wartet) n.um -= dt;
    // Nach einer langen Pause (der Reiter lag im Hintergrund) prasselte sonst alles auf einmal.
    for (const n of this.wartet) if (n.um <= 0 && n.um > -0.5) this.klinge(n.name, n.ort, n.staerke, n.hoehe);
    this.wartet = this.wartet.filter((n) => n.um > 0);
  }
}
