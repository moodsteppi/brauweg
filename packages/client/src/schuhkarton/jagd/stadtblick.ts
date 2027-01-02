/**
 * Wie die Kamera nach Tropfstadt hineinkommt und wo sie dort sein kann. Nur Rechnen, wie kameraarm.ts.
 *
 * Es gibt keinen Schnitt und keine Blende: Läuft die Figur durch die Öffnung in der Wannenfront, folgt die Kamera ihr in einem Zug, rückt dabei heran und legt sich flach.
 * Vor und hinter der Öffnung wird ihr Platz nach und nach so eng wie das Loch selbst, darum geht sie hindurch und nicht durch die Fliesen daneben. Steht sie einmal doch
 * davor, während die Figur schon um die Ecke ist, löst `freiblick.ts` die Front auf.
 *
 * Drinnen halten sie die Wände der Wanne und der Bauch des Beckens. Unter dem bleibt sie immer, auch wer dort aufs Dach klettert, sieht das Email über sich. Die Häuser halten sie
 * nicht: Wo eines zwischen ihr und der Figur steht, löst es sich im Ganzen auf (`imWeg`, stoff.ts). Sonst klebte sie in jeder Gasse am Nacken.
 */
import { AUFBAUTEN, BAUCH, BAUPLAETZE, PFLASTER, STADTEINGANG, STADTRAND, TORHOEHE, TORPLATZ } from '@brauweg/schuhkarton-kern/jagd/stadt';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

/** Örtlich (stadt.ts im Kern) ↔ Bild. */
export const insStadtbild = (p: Punkt3): Punkt3 => ({ x: STADTEINGANG.x + p.x, y: p.y - TORHOEHE, z: STADTEINGANG.z + p.z });
export const ausStadtbild = (p: Punkt3): Punkt3 => ({ x: p.x - STADTEINGANG.x, y: p.y + TORHOEHE, z: p.z - STADTEINGANG.z });

/**
 * So steht sie in der Stadt: näher und flacher als im Haus, und das Bild ist weiter offen, damit man Gasse und Becken zugleich sieht. `dauer` (s): So lange geht es von einem ins andere.
 * `laengs`: So straff dreht sich der Blick in die Öffnung, solange man auf sie zuläuft. `eilt`: Schneller (m/s) rückt sie der Figur nie zur Seite, was auch im Weg ist.
 */
export const STADTKAMERA = { abstand: 2.25, hochkant: 2.75, neigung: 0.13, neigungHochkant: 0.17, wischen: [-0.5, 0.6], nah: 1.1, offener: 10, dauer: 0.95, laengs: 3, eilt: 10 } as const;
/** So weit bleibt sie von Wänden, Boden und Bauch weg. */
const LUFT = 0.24, BODENLUFT = 0.42;
const HALB = STADTEINGANG.b / 2 - 0.24, STURZ = STADTEINGANG.h - 0.2;
/** So schnell wird es vor der Öffnung wieder weit, je Meter Abstand: zur Seite, nach oben. Dahinter ebenso zur Seite. Nach oben flach, sonst nickte das Bild unter dem Sturz. */
const TRICHTER = { seite: 2.4, hoch: 0.6, innen: 2.6, ab: 0.12, bis: STADTRAND.z0 + 0.2 } as const;
const klemme = (w: number, a: number, b: number): number => Math.max(a, Math.min(b, w));

/** Im Bild, örtlich gezählt: Ist die Kamera im Hohlraum? */
export const imHohlraum = (p: Punkt3): boolean => { const o = ausStadtbild(p); return o.z > 0 && o.z < STADTRAND.z1 + 0.2 && o.x > STADTRAND.x0 - 0.2 && o.x < STADTRAND.x1 + 0.2 && o.y > -0.2 && o.y < (unterDemBauch(o, 0) ? BAUCH.y : STADTRAND.decke); };
/**
 * Schaut sie aus Tropfstadt? Nur im Hohlraum zu stehen genügt nicht: Wer draußen mit dem Rücken zur Wanne steht, drückt sie durch die Fliesen hinein. Die Figur muss selbst
 * darin sein oder durch das Loch zu sehen. Sonst verschwände das ganze Bad, obwohl man mitten darin steht.
 */
export const ausDerStadt = (kamera: Punkt3, figur: Punkt3): boolean => imHohlraum(kamera) && (imHohlraum(figur) || (figur.z < STADTEINGANG.z && durchsLoch(kamera, { ...figur, y: figur.y + 0.6 }, 0.6)));
const unterDemBauch = (o: { x: number; z: number }, rand: number): boolean => o.x > BAUCH.x0 - rand && o.x < BAUCH.x1 + rand && o.z > BAUCH.z0 - rand && o.z < BAUCH.z1 + rand;
/** Höher schaut man unter dem Bauch nicht. Beides im Bild. */
export const augenhoehe = (p: Punkt3, y: number): number => (unterDemBauch(ausStadtbild(p), 0.1) ? Math.min(y, BAUCH.y - TORHOEHE - 0.3) : y);

/** Wo sie stehen darf, wenn sie dorthin will. `auge`: Darauf schaut sie. Beide im Bild. */
export function hierHaelt(nach: Punkt3, auge: Punkt3): Punkt3 {
  const o = ausStadtbild(nach), a = ausStadtbild(auge);
  // Hinaus schaut sie nur, solange die Figur selbst noch in der Öffnung oder in der Gasse gleich dahinter ist und nicht hoch darüber auf einem Dach. Sonst hält sie die Front wie jede andere Wand.
  const vorn = STADTRAND.z0 + LUFT, ab = a.z < 0 ? -Infinity : vorn - klemme(1 - (Math.abs(a.x) - 0.7) / 0.9, 0, 1) * klemme(1 - (a.y - TORHOEHE - STURZ - 0.2) / 0.6, 0, 1) * Math.max(0, 3.1 - a.z) * 2, zu = klemme((ab + 0.3) / 0.6, 0, 1);
  o.z = klemme(o.z, ab, STADTRAND.z1 - LUFT);
  if (o.z > 0) o.x = klemme(o.x, STADTRAND.x0 + LUFT, STADTRAND.x1 - LUFT);
  // Der Trichter: vor der Öffnung und gleich dahinter.
  const davor = -TRICHTER.ab - o.z, dahinter = o.z - TRICHTER.bis, breit = HALB + (davor > 0 ? davor * TRICHTER.seite : dahinter > 0 ? dahinter * TRICHTER.innen : 0) + zu * 20, hoch = TORHOEHE + STURZ + (davor > 0 ? davor * TRICHTER.hoch : dahinter > 0 ? dahinter * TRICHTER.hoch : 0);
  o.x = klemme(o.x, -breit, breit);
  o.y = Math.min(o.y, hoch);
  if (o.z > 0) {
    // Wer neben dem Becken hoch oben steht, für den bleibt sie mit in der Lücke; sonst geht sie unter dem Bauch hindurch.
    if (unterDemBauch(o, LUFT)) {
      if (a.y > BAUCH.y - 0.1 && !unterDemBauch(a, 0)) {
        if (a.z < BAUCH.z0) o.z = BAUCH.z0 - LUFT; else if (a.z > BAUCH.z1) o.z = BAUCH.z1 + LUFT; else if (a.x < BAUCH.x0) o.x = BAUCH.x0 - LUFT; else o.x = BAUCH.x1 + LUFT;
      } else o.y = Math.min(o.y, BAUCH.y - LUFT);
    }
    o.y = klemme(o.y, (o.z < TORPLATZ.z1 && o.x < TORPLATZ.x1 ? TORHOEHE : PFLASTER) + BODENLUFT, STADTRAND.decke - LUFT);
    // Mit dem Rücken zur Wand: Sie steigt ein Stück und schaut über die Schulter.
    const weit = Math.hypot(o.x - a.x, o.z - a.z);
    if (weit < STADTKAMERA.nah) o.y = Math.min(o.y + (STADTKAMERA.nah - weit) * 0.55, unterDemBauch(o, LUFT) ? BAUCH.y - LUFT : STADTRAND.decke - LUFT);
  } else o.y = Math.max(o.y, TORHOEHE + BODENLUFT);
  return insStadtbild(o);
}

/** So weit (m) um die Öffnung gehört auch noch dazu, wer davorsteht: Dann geht die Kamera durch das Loch, statt sich durch die Fliesen zu drücken. */
const DAVOR = { quer: 1.1, weit: 2.6, bleibt: 1.8, zurueck: 4.5, trichter: 0.9 } as const;
/** Gilt für die Kamera die Stadt? `schon`: eben galt sie noch, und dort stand sie. */
export function nimmtStadt(figur: Punkt3, drin: boolean, gier: number, schon: Punkt3 | null): boolean {
  if (drin) return true;
  const f = ausStadtbild(figur), quer = Math.abs(f.x);
  if (figur.y < -0.3 || figur.y > STADTEINGANG.h || f.z > 0.2) return false;
  // Auch gleich davor noch: Ließe die Öffnung sie los, während sie eben hindurch ist, spränge sie unter dem Sturz hoch.
  const s = schon && ausStadtbild(schon);
  if (s && (imHohlraum(schon) || (s.z <= 0 && s.z > -DAVOR.trichter && Math.abs(s.x) < DAVOR.quer))) return quer < DAVOR.bleibt && f.z > -DAVOR.zurueck;
  return quer < DAVOR.quer && f.z > -DAVOR.weit && Math.cos(gier) < -0.35;
}
/** Höchstens so weit rückt sie in einem Bild gegenüber der Figur. */
export function sacht(alt: Punkt3, neu: Punkt3, dt: number): Punkt3 {
  const x = neu.x - alt.x, y = neu.y - alt.y, z = neu.z - alt.z, l = Math.hypot(x, y, z), k = Math.min(1, (STADTKAMERA.eilt * dt) / (l || 1));
  return { x: alt.x + x * k, y: alt.y + y * k, z: alt.z + z * k };
}
/** So sehr zieht die Öffnung den Blick zu sich, wenn jemand auf sie zuläuft: nur dicht davor und gleich dahinter. Im Bild. */
export const zurOeffnung = (p: Punkt3): number => { const o = ausStadtbild(p); return klemme(1 - Math.max(0, Math.abs(o.x) - 0.5) / 0.7, 0, 1) * klemme(1 - Math.max(0, Math.abs(o.z) - 0.6) / 1.2, 0, 1); };

/** Die Öffnung in der Front, wo sie der Blick von `kamera` nach `ziel` durchstößt: Geht er durch das Loch, steht nichts im Weg. `rand`: So viel daneben zählt auch noch. */
export function durchsLoch(kamera: Punkt3, ziel: Punkt3, rand = 0): boolean {
  const a = ausStadtbild(kamera), b = ausStadtbild(ziel);
  if (a.z * b.z >= 0) return true;
  const t = a.z / (a.z - b.z), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t - TORHOEHE;
  return Math.abs(x) < STADTEINGANG.b / 2 + rand && y < STADTEINGANG.h + rand;
}

type Umriss = readonly [x0: number, x1: number, z0: number, z1: number, y0: number, y1: number];
/** Ein Haus, das zwischen Kamera und Figur steht: seine Säule, und was sich mit ihm auflöst. */
export interface Hindernis { nr: number; x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; umriss: Umriss }
/** Was vorn dranhängt und was obenauf sitzt, geht mit. Zur Seite nichts: Dort steht Wand an Wand schon das nächste. */
const VORN = 0.42, SEITE = 0.012, AUFSATZ = { reich: 0.5, arm: 0.14 } as const;
const HAEUSER: readonly Hindernis[] = BAUPLAETZE.map((p) => {
  const [nx, nz] = p.front, k = { x0: p.x - p.b / 2, x1: p.x + p.b / 2, z0: p.z - p.t / 2, z1: p.z + p.t / 2 }, y1 = AUFBAUTEN.find((a) => a.auf === p.id)?.y ?? p.y0 + p.h, vor = (n: number): number => (n > 0 ? VORN : SEITE);
  return { nr: p.nr, ...k, y0: p.y0, y1, umriss: [k.x0 - vor(-nx), k.x1 + vor(nx), k.z0 - vor(-nz), k.z1 + vor(nz), p.y0 + 0.02, y1 + AUFSATZ[p.viertel]] as const };
});
/** Welche Häuser stehen auf der Strecke von der Kamera zur Figur? Beide örtlich. */
export function imWeg(kamera: Punkt3, figur: Punkt3): readonly Hindernis[] {
  return HAEUSER.filter((h) => {
    // Steht er darauf, soll es unter ihm nicht verschwinden.
    if (figur.y > h.y1 - 0.2 || (figur.y > h.y0 + 0.9 && figur.x > h.x0 - 0.1 && figur.x < h.x1 + 0.1 && figur.z > h.z0 - 0.1 && figur.z < h.z1 + 0.1)) return false;
    let ab = 0, bis = 0.93;
    for (const [von, nach, lo, hi] of [[kamera.x, figur.x, h.x0 - 0.15, h.x1 + 0.15], [kamera.y, figur.y + 0.7, h.y0, h.y1 + 0.4], [kamera.z, figur.z, h.z0 - 0.15, h.z1 + 0.15]] as const) {
      const w = nach - von;
      if (Math.abs(w) < 1e-6) { if (von < lo || von > hi) return false; continue; }
      const p = (lo - von) / w, q = (hi - von) / w;
      ab = Math.max(ab, Math.min(p, q)); bis = Math.min(bis, Math.max(p, q));
    }
    return ab < bis;
  });
}
