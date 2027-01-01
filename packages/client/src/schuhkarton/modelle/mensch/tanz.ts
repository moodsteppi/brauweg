/**
 * Der Tanz des Churros, einmal durch in knapp dreizehn Sekunden: wiegen, wippen, in die Knie, ein Hopser mit ganzer Drehung, zu jeder Seite
 * einmal schräg, noch einmal wiegen, und von vorn. Er tanzt ihn, wo andere jubeln (mensch.ts); tanzen kann ihn aber jede Figur.
 *
 * Das Komische daran ist genau diese Bewegung. Sie ist deshalb nicht nachempfunden, sondern Bild für Bild abgenommen (tanzkurven.ts); hier
 * steht nur, was die Kurven nicht sagen: Füße, Gesicht und wie er vom letzten Bild wieder an den Anfang kommt.
 *
 * Dazu spielt der Ton desselben Videos (jagd/klang/tanzlied.ts). Beide springen an derselben Stelle zurück, also tanzt er zu jeder Stelle der Musik wie dort.
 */
import { LIED_S, LIEDSPRUNG } from '../../jagd/klang/tanzlied';
import type { Lauf } from './grundhaltung';
import { fuss, lege, type Pose } from './pose';
import { mische, stufe } from './rechnen';
import { KURVEN, packAus, TAKT, type Spur } from './tanzkurven';

const SPUREN = Object.keys(KURVEN) as Spur[];
/** So lange dauert das Vorbild; danach macht er einen kleinen Schritt dorthin, wo er im Vorbild zu derselben Musik schon einmal war, und am Schluss einen an den Anfang. */
const ENDE = (KURVEN.gier[2].length / 2 - 1) / TAKT, SCHRITT = 0.3;
/** Danach beginnt er von vorn, wie sein Lied. */
export const TANZDAUER = LIED_S;
/** Solange dreht er sich in der Luft. */
const LUFT = { ab: 8.12, an: 8.8 } as const;

let ausgepackt: Record<Spur, Float32Array> | null = null;
const kurven = (): Record<Spur, Float32Array> => (ausgepackt ??= Object.fromEntries(SPUREN.map((s) => [s, packAus(s)])) as Record<Spur, Float32Array>);

/** Weich durch die Werte (Catmull-Rom), nicht von einem zum nächsten geknickt: Sonst ruckelt es bei sechzig Bildern. */
function lies(r: Float32Array, t: number): number {
  const g = Math.min(r.length - 1.0001, Math.max(0, t * TAKT)), i = Math.floor(g), u = g - i;
  const a = r[Math.max(0, i - 1)]!, b = r[i]!, c = r[i + 1]!, d = r[Math.min(r.length - 1, i + 2)]!;
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
}

export type Tanzbild = Record<Spur, number> & { /** 1 mitten im Hopser. */ luft: number; /** 1 mitten in einem der beiden Schritte zurück. */ schritt: number };
/** Was der Tanz zu einem Zeitpunkt will: So lässt er sich auch auf jemand anderen übertragen. */
export function tanzbild(zeit: number): Tanzbild {
  const t = zeit % TANZDAUER, alle = kurven(), zurueck = stufe(ENDE, ENDE + SCHRITT, t), heim = stufe(TANZDAUER - SCHRITT, TANZDAUER, t), aus = {} as Tanzbild;
  for (const s of SPUREN) {
    // Eine ganze Drehung ist keine: Sonst drehte er sich beim nächsten Wechsel der Haltung zurück.
    const vorn = s === 'gier' && t > LUFT.an + 0.2 ? 0 : lies(alle[s], t);
    aus[s] = zurueck > 0 ? mische(mische(vorn, lies(alle[s], t - LIEDSPRUNG), zurueck), alle[s][0]!, heim) : vorn;
  }
  aus.luft = stufe(LUFT.ab, LUFT.ab + 0.14, t) * (1 - stufe(LUFT.an - 0.14, LUFT.an, t));
  aus.schritt = Math.sin(zurueck * Math.PI) + Math.sin(heim * Math.PI);
  return aus;
}

export function tanzen(p: Pose, l: Lauf): void {
  const { luft, schritt, ...bild } = tanzbild(l.t);
  lege(p, bild);
  // In der Luft hängen die Füße lose unter ihm, sonst stehen sie weit nach außen.
  for (const s of ['L', 'R'] as const) {
    const hebt = Math.min(1, bild[`fuss${s}y`] * 7);
    fuss(p, s, { dreh: mische(0.75, 0.2, luft), knie: 1.1 * (1 - luft), kipp: Math.max(0.5 * luft, 0.35 * hebt), y: bild[`fuss${s}y`] + 0.1 * schritt });
  }
  // Er verzieht dabei kaum eine Miene.
  lege(p, { auge: 1.05, braue: 0.15 + 0.35 * luft, mundBreit: 1.05, mundBogen: 0.55, mundAuf: 0.3 * luft });
}
