/**
 * Was über dem Bild liegt, geht den Menschen darunter aus dem Weg: erst ein Stück zur Seite, und wo dafür kein Platz ist, wird es klein und
 * durchscheinend. Nur Rechnen, in Bildpunkten; bewegt wird in Auswege.tsx, Wegpunkt.tsx und Freihalter.tsx.
 *
 * Damit nichts zittert, sind die Abstände verschieden: Weg muss ein Zeichen, sobald es jemanden berührt, und zurück darf es erst, wenn an seiner
 * alten Stelle wieder reichlich Platz ist. Solange es fort ist, bleibt es, wo es ausgewichen ist, statt jedem Schritt zu folgen.
 */
import type { Bildkasten } from '../freihalten';

export interface Kasten { x0: number; y0: number; x1: number; y1: number }
/** Wie weit ein Zeichen neben seiner Stelle steht, und ob es dort, wo es ist, nur noch angedeutet wird. */
export interface Versatz { dx: number; dy: number; blass: boolean }
export const DAHEIM: Versatz = { dx: 0, dy: 0, blass: false };
export type Weg = 'hoch' | 'runter' | 'links' | 'rechts';
export interface Spielraum { /** So weit darf es ausweichen (px). */ hoechstens: number; /** So viel Platz muss an seiner alten Stelle sein, bis es zurückkommt (px). */ weit?: number; wege: readonly Weg[]; /** Darf es dort stehen? */ erlaubt?: (k: Kasten) => boolean }

/** Berührt: weg. Reichlich Platz: zurück. Und so viel Luft lässt es, wenn es sich eine neue Stelle sucht (px). */
const NAH = 2, WEIT = 24, LUFT = 10;
/** Muss es noch einmal weiter, nimmt es gleich so viel mehr Luft: Sonst schöbe es jemand, der langsam darauf zuläuft, in lauter kleinen Rucken vor sich her. Und aus dem Blassen kommt es nur dafür heraus. */
const NOCH_EINMAL = 20;

export const verschoben = (k: Kasten, dx: number, dy: number): Kasten => ({ x0: k.x0 + dx, x1: k.x1 + dx, y0: k.y0 + dy, y1: k.y1 + dy });
const beruehrt = (a: Kasten, b: Kasten, luft: number): boolean => a.x0 < b.x1 + luft && a.x1 > b.x0 - luft && a.y0 < b.y1 + luft && a.y1 > b.y0 - luft;
export const imWeg = (k: Kasten, leute: readonly Kasten[], luft = NAH): boolean => leute.some((l) => beruehrt(k, l, luft));
/** Von Anteilen des Bilds in Bildpunkte. */
export const inPunkten = (leute: readonly Bildkasten[], b: number, h: number): Kasten[] => leute.map((l) => ({ x0: l.x0 * b, x1: l.x1 * b, y0: l.y0 * h, y1: l.y1 * h }));

/** So weit muss es auf diesem Weg, bis niemand mehr darunter ist. Hinter einem steht oft gleich der nächste. */
function strecke(k: Kasten, leute: readonly Kasten[], weg: Weg, luft: number): number {
  let s = 0;
  for (let mal = 0; mal <= leute.length; mal++) {
    const [dx, dy] = [weg === 'links' ? -s : weg === 'rechts' ? s : 0, weg === 'hoch' ? -s : weg === 'runter' ? s : 0], hier = verschoben(k, dx, dy), l = leute.find((e) => beruehrt(hier, e, luft));
    if (!l) return s;
    // Einen halben Punkt mehr, sonst berührte es ihn wegen der Rundung noch immer.
    s += 0.5 + luft + (weg === 'links' ? hier.x1 - l.x0 : weg === 'rechts' ? l.x1 - hier.x0 : weg === 'hoch' ? hier.y1 - l.y0 : l.y1 - hier.y0);
  }
  return Infinity;
}

/** Wohin mit dem Zeichen, dessen Platz `k` ist? `war` ist die Antwort vom letzten Mal. */
export function machePlatz(k: Kasten, leute: readonly Kasten[], war: Versatz, { hoechstens, wege, erlaubt = () => true, weit: zurueck = WEIT }: Spielraum): Versatz {
  const fort = war.blass || war.dx !== 0 || war.dy !== 0;
  if (!imWeg(k, leute, fort ? zurueck : NAH)) return DAHEIM;
  if (fort && !war.blass) { const hier = verschoben(k, war.dx, war.dy); if (!imWeg(hier, leute) && erlaubt(hier)) return war; }
  const suche = (luft: number): Versatz | null => {
    let bester: Versatz | null = null, weit = hoechstens;
    for (const weg of wege) {
      const s = strecke(k, leute, weg, luft);
      if (s > weit) continue;
      const dx = weg === 'links' ? -s : weg === 'rechts' ? s : 0, dy = weg === 'hoch' ? -s : weg === 'runter' ? s : 0;
      if (!erlaubt(verschoben(k, dx, dy))) continue;
      weit = s; bester = { dx, dy, blass: false };
    }
    return bester;
  };
  return (fort ? suche(LUFT + NOCH_EINMAL) : null) ?? (war.blass ? null : suche(LUFT)) ?? { ...DAHEIM, blass: true };
}

/** So schnell (je Sekunde) rutscht es hinüber: zügig, aber man sieht, wohin. */
const RUTSCHT = 14;
/** Ein Zeichen und sein Weg zur Seite: merkt sich die letzte Antwort und gleitet zu ihr hin. */
export class Platzmacher {
  versatz: Versatz = DAHEIM;
  /** So weit ist es gerade daneben. */
  x = 0;
  y = 0;
  /** `dt` in Sekunden, 0 stellt sofort. */
  stelle(ziel: Versatz, dt: number): void {
    this.versatz = ziel;
    const n = dt > 0 ? 1 - Math.exp(-RUTSCHT * dt) : 1;
    this.x += (ziel.dx - this.x) * n; this.y += (ziel.dy - this.y) * n;
    if (Math.hypot(ziel.dx - this.x, ziel.dy - this.y) < 0.3) { this.x = ziel.dx; this.y = ziel.dy; }
  }
}
