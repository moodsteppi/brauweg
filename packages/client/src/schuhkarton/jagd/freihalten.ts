/**
 * Schilder in der Welt geben den Blick auf jeden Menschen frei, den dieses Gerät gerade zeigt. Nur Rechnen: kein Browser und keine Grafikkarte.
 *
 * Möbel weichen nur vor der eigenen Figur (freiblick.ts). Schilder hängen aber genau dort, wo sich alle treffen: am Ausgang. Deshalb zählt
 * für sie jeder, der dahinter steht, fürs Alien wie für die Mitspieler.
 *
 * Ein Schild, das blass wird, sagt: Dahinter ist jemand. Wer ihn ohnehin sieht, dem verrät das nichts. Also darf hier nur herein, wen das Bild wirklich
 * zeigt (`gezeigte`), und nie jemand, von dem nur das Gerät weiß.
 */
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

/** Ein Schild an seiner Wand: (x, y, z) ist die Mitte seiner Unterkante, `dreh` seine Drehung um die Hochachse (0 schaut nach +z). */
export interface Schild extends Punkt3 { dreh: number; b: number; h: number }
/** Was frei bleiben muss, als Säule: (x, y, z) sind die Füße, `halb` ist ihr Halbmesser. */
export interface Leib extends Punkt3 { halb: number; hoch: number }

/** So viele Schilder kennt die Grafikkarte, vier je Zahlenpaket. */
export const SCHILDER_HOECHSTENS = 24;
/** So breit und hoch ist ein Mensch, mit etwas Luft; wer an einem Schloss arbeitet, braucht mehr: Auch das Schloss vor ihm soll man sehen. */
export const LEIB = { halb: 0.42, hoch: 1.3 } as const, AM_SCHLOSS = { halb: 0.85, hoch: 1.45 } as const;
/** So nah (m) muss jemand vorbeikommen, bis ein Schild weicht, und so weit weg sein, bis es wiederkommt. Dazwischen bleibt es, wie es ist: Sonst flackerte es. */
const NAH = 0.1, WEIT = 0.55;
/** So schnell (je Sekunde) wird es blass und wieder fest. Zurück darf es sich Zeit lassen. */
const WEG = 14, HER = 5;

/**
 * Verdeckt dieses Schild der Kamera etwas von dieser Säule? Beide stehen senkrecht, also schneidet jeder Blick auf die Säule die Ebene des Schilds im
 * selben Verhältnis: Es genügt ein Schnitt, und die Säule wird darin zu einem Rechteck.
 */
export function verdeckt(kamera: Punkt3, s: Schild, l: Leib, luft: number): boolean {
  const nx = Math.sin(s.dreh), nz = Math.cos(s.dreh), dx = l.x - kamera.x, dz = l.z - kamera.z, quer = nx * dx + nz * dz;
  // Genau von der Seite ist es nur ein Strich.
  if (Math.abs(quer) < 1e-3) return false;
  const t = (nx * (s.x - kamera.x) + nz * (s.z - kamera.z)) / quer;
  if (t <= 0 || t >= 1) return false;
  const neben = (kamera.x + dx * t - s.x) * nz - (kamera.z + dz * t - s.z) * nx;
  if (Math.abs(neben) > s.b / 2 + luft + l.halb * t) return false;
  const fuss = kamera.y + (l.y - kamera.y) * t;
  return fuss < s.y + s.h + luft && fuss + l.hoch * t > s.y - luft;
}

/** Wie weit jedes Schild gerade fort ist, 0 bis 1. */
export class Schilderblick {
  readonly weg: number[] = [];
  private readonly weicht: boolean[] = [];
  constructor(private readonly schilder: readonly Schild[]) {}
  /** Beim Wechsel der Güte: Sonst blitzten beim ersten Bild alle Schilder einmal auf. */
  uebernimm(alt: Schilderblick): void { this.weg.splice(0, Infinity, ...alt.weg); this.weicht.splice(0, Infinity, ...alt.weicht); }
  /** Je Bild. `dt` = 0 stellt sofort. */
  stelle(kamera: Punkt3, leute: readonly Leib[], dt: number): readonly number[] {
    this.schilder.forEach((s, i) => {
      const luft = this.weicht[i] ? WEIT : NAH, muss = (this.weicht[i] = leute.some((l) => verdeckt(kamera, s, l, luft))), ziel = muss ? 1 : 0, war = this.weg[i] ?? 0;
      const neu = dt > 0 ? war + (ziel - war) * (1 - Math.exp(-(muss ? WEG : HER) * dt)) : ziel;
      this.weg[i] = Math.abs(ziel - neu) < 0.01 ? ziel : neu;
    });
    return this.weg;
  }
}

/** Eine Öffnung in einer Wand, die bei `bei` quer zur `achse` steht: längs von `von` bis `bis`, in der Höhe von `unten` bis `oben`. */
export interface Durchblick { achse: 'x' | 'z'; bei: number; von: number; bis: number; unten: number; oben: number }
/** Sieht man durch eine davon etwas von dem, der dort steht? Der Kopf oder die Brust genügt. */
export function durchblickt(kamera: Punkt3, l: Punkt3, oeffnungen: readonly Durchblick[]): boolean {
  return oeffnungen.some(({ achse, bei, von, bis, unten, oben }) => {
    const t = (bei - kamera[achse]) / (l[achse] - kamera[achse]), quer = achse === 'x' ? 'z' : 'x', laengs = kamera[quer] + (l[quer] - kamera[quer]) * t;
    if (!(t > 0 && t < 1) || laengs < von || laengs > bis) return false;
    return [0.6, 1.05].some((h) => { const y = kamera.y + (l.y + h - kamera.y) * t; return y > unten && y < oben; });
  });
}

/** Eine Figur, wie sie das Bild gerade zeigt: `sichtbar`, ob es sie zeichnet. */
export interface Gezeigt extends Punkt3 { id: number; sichtbar: boolean }
/**
 * Vor wem Schilder und Zeichen weichen. Drei Bedingungen, und jede für sich ist nötig: Der Server hat ihn diesem Gerät eben gemeldet (`gemeldet`), das Bild zeichnet ihn,
 * und er ist darauf auch zu sehen (`frei`): im Rahmen und hinter nichts Festem. Fehlt eine, zählt er nicht: Sonst verriete ein blasses Schild, wer im Dunkeln, hinter der
 * Mauer oder knapp neben dem Bild steht.
 */
export function gezeigte(figuren: readonly Gezeigt[], gemeldet: ReadonlySet<number>, frei: (f: Gezeigt) => boolean, amSchloss: (f: Gezeigt) => boolean): Leib[] {
  return figuren.filter((f) => f.sichtbar && gemeldet.has(f.id) && frei(f)).map((f) => ({ x: f.x, y: f.y, z: f.z, ...(amSchloss(f) ? AM_SCHLOSS : LEIB) }));
}

/** So weit (Anteil des Bildes) muss jemand wieder hinaus sein, bis er nicht mehr zählt: Wer am Rand neben einem herläuft, ruckt sonst dauernd herein und hinaus. */
const RAHMEN = 0.03;
/** Wer gerade im Bild ist. Gefragt wird nach Stellen am Körper und nicht nach einem Kasten um ihn: Der ragt schon herein, wenn man von ihm noch nichts sieht. */
export class Rahmen {
  private readonly drin = new Set<number>();
  zeigt(id: number, stellen: readonly ({ x: number; y: number } | null)[]): boolean {
    const rand = this.drin.has(id) ? RAHMEN : 0, drin = stellen.some((p) => p !== null && p.x > -rand && p.x < 1 + rand && p.y > -rand && p.y < 1 + rand);
    if (drin) this.drin.add(id); else this.drin.delete(id);
    return drin;
  }
}

/** Ein Rechteck im Bild, in Anteilen von links oben (0) bis rechts unten (1). */
export interface Bildkasten { x0: number; y0: number; x1: number; y1: number }
/** Rundherum und nicht in die Ecken: Dort wäre die Säule 1,4-mal so breit, und der Fangkreis machte Knöpfe blass, die er gar nicht berührt. */
const RUNDUM = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as const);
/** Das Rechteck, das diese Säule im Bild füllt; `null`, wenn sie daneben oder hinter der Kamera liegt. */
export function kastenUm(l: Leib, imBild: (p: Punkt3) => { x: number; y: number } | null): Bildkasten | null {
  const k: Bildkasten = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const [cx, cz] of RUNDUM) for (const y of [l.y, l.y + l.hoch]) {
    const p = imBild({ x: l.x + cx * l.halb, y, z: l.z + cz * l.halb });
    if (!p) return null;
    k.x0 = Math.min(k.x0, p.x); k.x1 = Math.max(k.x1, p.x); k.y0 = Math.min(k.y0, p.y); k.y1 = Math.max(k.y1, p.y);
  }
  return k.x1 < 0 || k.x0 > 1 || k.y1 < 0 || k.y0 > 1 ? null : k;
}
