/**
 * Von Blatt zu Blatt an der Liane (blattsprung.ts im Kern): einsinken und in die Hocke gehen, sich abstoßen, fliegen, mit den Füßen voran landen.
 *
 * Solange sie im Blatt steht, hängt die Haltung daran, wie tief es gerade ist, und nicht an der Uhr: So gehen Knie und Blatt zusammen hinunter und wieder hinauf.
 * Im Flug zählt, wie viel davon um ist. Die Arme schwingen die ganze Zeit in einem Bogen: nach hinten, während es sinkt, vorn hinauf, wenn es sie wirft.
 */
import type { Lauf, Zustandsart } from './grundhaltung';
import { fuss, hand, lege, type Pose } from './pose';
import { klemme, mische, stufe, welle } from './rechnen';

/** Ein Arm im Bogen um die Schulter: 0 hängt er, positiv geht es nach vorn und oben (π ist senkrecht hoch), negativ nach hinten. `weit`: so weit steht er dabei zur Seite ab. */
function arm(p: Pose, s: 'L' | 'R', winkel: number, weit: number, ell = 0.3): void {
  const r = 0.96 * Math.sqrt(Math.max(0, 1 - weit * weit));
  hand(p, s, { x: weit, y: -Math.cos(winkel) * r, z: Math.sin(winkel) * r, ell });
}
/** Ganz hinten beim Ausholen, und ganz oben beim Absprung. */
const HINTEN = -1.05, OBEN = 2.75;

/** Die Hocke, 0 bis 1. Becken nach hinten, Rücken rund nach vorn, der Blick geht dabei hinauf zum nächsten Blatt. */
function hocke(p: Pose, tief: number): void {
  lege(p, { beckenY: mische(0.96, 0.5, tief), beckenZ: -0.24 * tief, beckenKipp: 0.16 * tief });
  p.beuge += 0.56 * tief;
  p.stauch -= 0.1 * tief;
  p.kopfNick -= 0.5 * tief;
}

/** Im Blatt, während es sinkt, ausschwingt oder ruht. `tempo`: wie tief es hängt, 1 ist ganz unten nach einem gewöhnlichen Sprung. */
function federt(p: Pose, l: Lauf): void {
  const tief = klemme(l.tempo, 0, 1.15), h = stufe(0.08, 1.05, tief), auf = Math.exp(-7 * l.t), aus = stufe(0.06, 0.34, l.t) * h, ruhig = stufe(0.7, 1.3, l.t);
  // Beim Aufkommen geben zuerst die Knie nach, noch ehe das Blatt nachgibt.
  const prall = Math.sin(Math.PI * klemme(l.t / 0.26, 0, 1)) * 0.16 * (1 - ruhig);
  hocke(p, Math.min(1, h * 0.94 + prall));
  const w = welle(l.t * 0.8), v = welle(l.t * 0.8 + 0.25);
  p.neige += w * 0.05 * ruhig;
  p.beckenX += w * 0.05 * ruhig;
  for (const [s, g] of [['L', 1], ['R', -1]] as const) {
    // Noch vom Flug her vorn und weit offen, zum Ausgleichen; dann schwingen sie nach hinten durch.
    const ruht = 0.25 + g * v * 0.14;
    arm(p, s, mische(mische(ruht, 1.25, auf * (1 - ruhig)), HINTEN, aus), mische(mische(0.62 + g * w * 0.07, 0.74, auf), 0.36, aus), 0.35);
    fuss(p, s, { x: 1.25 + 0.12 * h, y: 0, z: g * 0.05, dreh: 0.26 + 0.1 * h, knie: 0.18 * h });
  }
  lege(p, { auge: 1.08 + 0.12 * auf, blickY: 0.45 * h, braue: 0.35 * auf, zorn: 0.55 * h, mundBreit: 0.85, mundBogen: mische(0.35, 0.1, h), mundAuf: 0.32 * auf });
}

/** Das Blatt wirft sie. `tempo`: wie weit es wieder oben ist, 0 bis 1. Erst strecken sich Hüfte und Knie, zuletzt die Zehen. */
function stoesst(p: Pose, l: Lauf): void {
  const u = klemme(l.tempo, 0, 1), streckt = stufe(0, 0.92, u), zehen = stufe(0.5, 1, u);
  hocke(p, 1 - streckt);
  p.beckenY += 0.09 * zehen;
  p.beuge -= 0.1 * streckt;
  p.stauch += 0.08 * streckt;
  p.kopfNick -= 0.12 * streckt;
  for (const s of ['L', 'R'] as const) {
    arm(p, s, mische(HINTEN, 2.2, stufe(0, 1, u)), mische(0.36, 0.24, u), 0.3);
    fuss(p, s, { x: mische(1.37, 1.15, streckt), y: 0.02 * zehen, z: 0, kipp: 0.62 * zehen, dreh: 0.2, knie: 0.18 * (1 - streckt) });
  }
  lege(p, { auge: 1.1, blickY: 0.6, braue: 0.5, zorn: 0.7 * (1 - streckt), mundBreit: 0.8, mundBogen: 0.4, mundAuf: 0.25 + 0.3 * streckt });
}

/**
 * In der Luft zum nächsten Blatt. `tempo`: So lange dauert der Flug, und das Vorzeichen sagt, zu welcher Seite es geht. Lang gestreckt hinauf, am höchsten Punkt die Knie
 * an die Brust, zum Landen die Beine nach vorn unten. Ein Hopser auf der Stelle ist zu kurz für all das.
 */
function schnellt(p: Pose, l: Lauf): void {
  const dauer = Math.max(0.12, Math.abs(l.tempo)), seite = Math.sign(l.tempo), u = klemme(l.t / dauer, 0, 1), weit = klemme((dauer - 0.2) / 0.24, 0, 1);
  const lang = 1 - stufe(0.1, 0.4, u), landet = stufe(0.58, 0.94, u), zu = (1 - lang) * (1 - landet) * weit;
  lege(p, { beckenY: 1.04 - 0.06 * zu - 0.1 * landet, kipp: 0.1 * lang + 0.2 * zu - 0.1 * landet });
  // Die Schultern drehen sich zuerst, die Hüfte kommt nach; dabei legt sie sich leicht in die Kurve.
  const dreht = Math.sin(Math.PI * Math.min(1, u * 1.15)) * weit * seite;
  p.brustGier += 0.34 * dreht;
  p.beckenGier += 0.12 * dreht;
  p.roll -= 0.1 * dreht;
  p.kopfGier += 0.2 * dreht;
  p.stauch += 0.1 * lang - 0.06 * zu - 0.04 * landet;
  p.beuge += -0.12 * lang + 0.42 * zu + 0.24 * landet;
  p.kopfNick += -0.24 * lang - 0.06 * zu + 0.16 * landet;
  for (const [s, g] of [['L', 1], ['R', -1]] as const) {
    // Hochgerissen, dann offen zur Seite, zum Landen weit und vorn.
    const vorn = g * seite * 0.22 * zu;
    arm(p, s, mische(mische(OBEN, 1.75 + vorn, 1 - lang), 1.2, landet), mische(mische(0.26, 0.6, 1 - lang), 0.76, landet), 0.45);
    const knie = zu * (0.46 + g * seite * 0.09);
    fuss(p, s, { x: 1.12 + 0.14 * landet, y: knie + 0.05 * landet * weit, z: -0.1 * lang + zu * (0.16 + g * seite * 0.1) + 0.14 * landet * weit, kipp: mische(0.95 * lang + 0.42 * zu, -0.14, landet), dreh: 0.16 + 0.1 * landet, knie: 0.14 + 0.1 * zu });
  }
  lege(p, { auge: 1.18, blickX: 0.35 * dreht, blickY: mische(0.55, -0.65, stufe(0.35, 0.7, u)), braue: 0.75 - 0.3 * landet, zorn: 0.15 + 0.25 * landet, mundBreit: 0.95, mundBogen: 0.6 - 0.2 * landet, mundAuf: 0.5 * (1 - 0.6 * landet) });
}

/** `haengt`: Beim Landen federt das Blatt für sie, dann nicht auch noch der Boden (landung.ts). */
export const BLATTHALTUNGEN = {
  federt: { haltung: federt, haerte: 30, haengt: true },
  stoesst: { haltung: stoesst, haerte: 42, haengt: true },
  schnellt: { haltung: schnellt, haerte: 30, luft: true },
} as const satisfies Record<string, Zustandsart>;
