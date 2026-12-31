/**
 * Der Wildgarten: Maße und Orte, sonst nichts. Ein abgeschlossener Raum unter freiem Himmel, der sich im Westen und Süden um das Bad legt. Ringsum steht eine Hecke, so
 * hoch und dicht, dass niemand hinüberkommt. Hinein und wieder heraus kommen Menschen nur durch das gekippte Fenster oben im Bad: innen hinauf, außen an der Hauswand
 * hinunter und umgekehrt. Das Alien geht wie überall durch die Wand.
 *
 *         x -15               3.4                        32.6 34
 *  z 47.4  +===================+
 *          | Farn      Busch   |            Bad
 *          |~~~~               |
 *          | Kiste ~~~   Stamm |
 *          | Gras    ~~~       |
 *  z 64.6  |            ~~     +--------[Fenster]---------------+
 *          |          ~~  ~~~~~       Efeu        Gras   Kiste   |
 *          | Busch  ~~  Insel   ~~~~~                            |
 *          |       ~~   (BAUM)      ~~~    Blumen      MÄHER     |
 *          | Kiste ~~   Loch          ~~                 |       |
 *          |       ~~        Schilf   ~~ Steg  Farn      |       |
 *  z 86    +======[Gitter]==========[Damm]===========[Schneise]==+
 *
 * Der Fluss kommt links oben herein, teilt sich und fließt um eine Insel herum; darauf steht der Riesenbaum. Drei Wege führen hinaus, und jeder gleich ganz in die
 * Freiheit: oben vom Baum auf dem Eichhörnchen, mit dem Rasenmäher durch die Hecke und im Papierboot, sobald jemand den Damm aufgekurbelt hat. Unten im Baum ist ein
 * Loch: Er ist hohl, und durch seinen Boden aus klarem Harz sieht man die Ameisenstadt darunter.
 */
import type { Punkt, Punkt3, Rechteck } from './typen.js';

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });
const punkte = (p: readonly (readonly [number, number])[]): Punkt[] => p.map(([x, z]) => ({ x, z }));

/** Bis zu den Hecken, innen gemessen. Die Nordostecke davon ist das Bad. */
export const WILDGARTEN = { x0: -15, x1: 34, z0: 47.4, z1: 86 } as const;
/** Hier beginnt außen die Wand vom Bad: links von `x` und unter `z` ist Garten. */
export const BADECKE = { x: 3.4, z: 64.6 } as const;
/** Der Garten besteht aus zwei Streifen: links vom Bad und unter ihm. Sie überdecken sich nicht. */
export const WILDSTREIFEN: readonly Rechteck[] = [von(WILDGARTEN.x0, BADECKE.x, WILDGARTEN.z0, WILDGARTEN.z1), von(BADECKE.x, WILDGARTEN.x1, BADECKE.z, WILDGARTEN.z1)];
export const imWildgarten = ({ x, z }: Punkt): boolean => WILDSTREIFEN.some((r) => Math.abs(x - r.x) <= r.b / 2 && Math.abs(z - r.z) <= r.t / 2);
/** Die Hecke ringsum: so hoch, und so dick nach außen. */
export const WILDHECKE = { hoch: 5.2, dick: 1.4 } as const;

/** Das schiefe Fenster oben im Bad steht gekippt offen. `sims`: So hoch liegt das Brett, innen wie außen, und durch einen Spalt von `b` mal `h` darüber passt ein Mensch. */
export const KIPPFENSTER = { x: 13.4, sims: 8, b: 2.4, h: 1.6, innen: 64, aussen: BADECKE.z } as const;
/** Außen führt ein Spalier mit Efeu hinauf, von unten bis ans Fensterbrett. Daran klettert man im Takt wie an einer Hecke. */
/** `tief`: So weit steht es vor der Wand. Oben ist es zugleich das äußere Fensterbrett: So breit muss es sein, damit man dort stehen kann. */
export const SPALIER = { x: KIPPFENSTER.x, b: 2.6, z: BADECKE.z, tief: 0.65, oben: KIPPFENSTER.sims } as const;
/** Ein Blumenkasten rechts daneben an der Wand: Klettern geht nur hinauf, also springt man in zwei Sätzen hinunter. In einem wäre es zu tief (STURZ.ab), und man läge danach da. */
export const BLUMENKASTEN = { x: 15.95, z: BADECKE.z + 0.6, b: 2.3, t: 1.2, y: 4.2, h: 0.8 } as const;
/**
 * Und innen im Bad: vom hinteren Wannenrand (4,2 hoch) aus. Rechts vom Fenster zwei Ablagen, jede einen Sprung höher als die davor, links davon ein Handtuch, das vom
 * Fensterbrett bis auf den Rand hängt und an dem man klettert. `sims`: das Brett selbst. Auf Ablagen und Rand passt man auch unter dem nächsten hindurch.
 */
export const FENSTERWEG = {
  sims: { ...von(12.2, 14.6, 63.2, 64), y: KIPPFENSTER.sims, dicke: 0.25 },
  ablagen: [{ ...von(17.6, 19.2, 63.2, 64), y: 5.5, dicke: 0.15 }, { ...von(15.2, 16.8, 63.2, 64), y: 6.75, dicke: 0.15 }],
  handtuch: { ...von(12, 12.2, 63.2, 64), y: KIPPFENSTER.sims, dicke: KIPPFENSTER.sims - 4.2 },
} as const;

/** Der Riesenbaum auf der Insel. `r`: so dick ist er unten, `wurzel`: so weit reichen die Wurzeln, `hohl`: so weit ist er innen, bis `decke` hoch. */
export const RIESENBAUM = { x: 3.6, z: 78, r: 3.3, wurzel: 5.2, hohl: 2.3, decke: 3.2, hoch: 17, krone: 9.5 } as const;
/** Das Loch zwischen zwei Wurzeln, zum Fenster hin. `w`: Winkel von der Mitte aus, 0 ist +x, PI / 2 ist +z. */
export const BAUMLOCH = { w: -0.95, b: 1.4, h: 1.7 } as const;
/** Der Boden im Baum ist ein Stück klares Harz: Hier steht man, und darunter bis `tief` liegt die Ameisenstadt. Sie ist nur zu sehen, hinunter kommt niemand. */
export const HARZBODEN = { r: 2, tief: 4.6 } as const;
/** Baumpilze wie eine Wendeltreppe um den Stamm, immer einen Sprung auseinander, von unten nach oben. */
export const BAUMPILZE: readonly Punkt3[] = Array.from({ length: 12 }, (_, i) => {
  const w = 0.1 + i * 0.53, ab = RIESENBAUM.r + 0.55;
  return { x: RIESENBAUM.x + Math.cos(w) * ab, y: Math.round((0.85 + i * 0.86) * 100) / 100, z: RIESENBAUM.z + Math.sin(w) * ab };
});
export const PILZMASS = { b: 1.7, dick: 0.35 } as const;
/** Der letzte Pilz führt auf einen breiten Ast. An seinem Ende sitzt das Eichhörnchen. */
export const EICHHORNAST = { von: { x: 6.9, y: 11.1, z: 78.6 }, bis: { x: 11.8, y: 11.1, z: 79.6 }, b: 1.5 } as const;

/**
 * Der Fluss: der Zulauf von links oben und die zwei Arme um die Insel. Man watet wie im Bach, nur trägt die Strömung einen sacht mit. Der linke Arm verschwindet unter
 * einem Gitter, im rechten steht vor der Hecke der Damm: Davor staut es sich, dahinter ist nur ein Rinnsal, bis er offen ist.
 */
export const FLUSS = {
  zulauf: punkte([[-15, 51.6], [-11.6, 53.4], [-9.6, 57], [-8, 61], [-4.6, 65.2]]),
  links: punkte([[-4.6, 65.2], [-6.2, 69.4], [-7.6, 74.4], [-7.8, 80], [-7, 86]]),
  rechts: punkte([[-4.6, 65.2], [0.6, 67.2], [6.4, 69.2], [11.4, 72.4], [14.4, 77], [15.4, 81.4], [15.8, 86]]),
} as const;
export const FLUSSBREITE = 2.8;
/** So schnell trägt die Strömung, wer darin watet (m/s). Dagegen kommt man immer an. */
export const STROEMUNG = 0.7;
/** Trockenen Fußes hinüber geht es auf Steinen, je Arm eine Reihe, und oben auf dem umgestürzten Stamm. */
export const FLUSSSTEINE: readonly Punkt[] = punkte([[9.6, 69.6], [8.9, 71], [8.1, 72.3], [-9.2, 77.2], [-7.7, 77.2], [-6.2, 77.2], [1.2, 66], [0.6, 67.4], [-0.1, 68.8]]);
export const FLUSSSTAMM = { a: { x: -12, z: 60.6 }, b: { x: -5, z: 57.6 }, r: 0.55, y: 0.95 } as const;
/** Am Steg liegt das Papierboot, vertäut vor dem Damm. */
export const STEG = { x: 17.6, z: 80.2, b: 1.8, t: 1.4, y: 0.35 } as const;
/** Der Damm aus Ästen mit einem Schieber in der Mitte. Daran fehlt die Kurbel. Offen schießt das Wasser hindurch und nimmt das Boot mit. */
export const DAMM = { x: 15.8, z: 84.6, b: 3.6, h: 1.7, kurbel: { x: 18, z: 83.9 } } as const;
export const FLUSSBOGEN = { x: 15.8, z: WILDGARTEN.z1, b: 3, h: 2.2 } as const;

/** Der Rasenmäher mit den Lasern steht mit der Nase zur Hecke; dort brennt er sich hindurch. */
export const MAEHER = { x: 28, z: 76.4, b: 2.6, t: 3.6, h: 1.5 } as const;
export const SCHNEISE = { x: MAEHER.x, z: WILDGARTEN.z1, b: 3.2 } as const;

/** Worin man verschwindet. Schilf steht am Wasser. */
export const WILDGRUEN: readonly (Rechteck & { art: 'gras' | 'busch' | 'farn' | 'laub' | 'schilf'; rund?: true })[] = [
  { ...von(-14.4, -10.8, 62, 68.4), art: 'gras' }, { ...von(20.4, 25.6, 65.6, 70), art: 'gras' }, { ...von(19.6, 24.4, 73.4, 77.4), art: 'gras' },
  { x: -5.2, z: 50.2, b: 3.8, t: 3.8, art: 'farn', rund: true }, { x: 22.6, z: 82.6, b: 3.8, t: 3.8, art: 'farn', rund: true }, { x: -2.6, z: 73.2, b: 3.2, t: 3.2, art: 'farn', rund: true },
  { x: 0.8, z: 55.4, b: 3.4, t: 3.4, art: 'busch', rund: true }, { x: -12.4, z: 73.2, b: 3, t: 3, art: 'busch', rund: true }, { x: 17.4, z: 69.6, b: 3, t: 3, art: 'busch', rund: true },
  { x: 5.4, z: 66, b: 2.4, t: 2.4, art: 'laub', rund: true }, { x: 31.6, z: 83.4, b: 3, t: 3, art: 'laub', rund: true },
  { x: -3.6, z: 83.4, b: 3, t: 3, art: 'schilf', rund: true }, { x: 12, z: 83.6, b: 3, t: 3, art: 'schilf', rund: true }, { x: -1.4, z: 61.6, b: 3, t: 3, art: 'schilf', rund: true },
];
/** Hier können Kästchen stehen: am Fluss, hinter dem Wasser in der Ecke und beim Mäher. */
export const WILDKAESTEN: readonly Punkt3[] = [{ x: -13, y: 0, z: 57.4 }, { x: -12.6, y: 0, z: 83.6 }, { x: 31.8, y: 0, z: 67.4 }];

/** Und hier kann ein Werkzeug liegen: oben links hinter dem Farn und rechts neben dem Mäher. */
export const WILDABLAGEN: readonly Punkt3[] = [{ x: -13.4, y: 0, z: 49 }, { x: 32.8, y: 0, z: 78.6 }];

/** Die drei Wege hinaus. `davor`: Hier steht man, wenn man ihn aufmacht. */
export const WILDFLUCHTEN = {
  /** Mit einer Nuss lockt man das Eichhörnchen, und es trägt einen durch die Wipfel davon. */
  eichhorn: { davor: { x: 10.6, y: 11.1, z: 79.35 }, werkzeug: 'nuss' },
  /** Mit der Zelle springt der Mäher an und brennt eine Schneise in die Hecke. */
  maeher: { davor: { x: 28, y: 0, z: 73.9 }, werkzeug: 'laserzelle' },
  /** Mit der Kurbel öffnet man den Damm. */
  papierboot: { davor: { x: 18, y: 0, z: 83.2 }, werkzeug: 'kurbel' },
} as const;

export type Wildflucht = keyof typeof WILDFLUCHTEN;

// ---------------------------------------------------------------- Fragen dazu

/** Im Garten und wenigstens `rand` von Hecke und Hauswand weg? Beide Streifen reichen dafür über die Ecke hinweg, sonst bliebe zwischen ihnen eine Fuge. */
const LAPPEN = [{ x0: WILDGARTEN.x0, x1: BADECKE.x, z0: WILDGARTEN.z0, z1: WILDGARTEN.z1 }, { x0: WILDGARTEN.x0, x1: WILDGARTEN.x1, z0: BADECKE.z, z1: WILDGARTEN.z1 }] as const;
const klemme = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const imWildgartenMit = ({ x, z }: Punkt, rand: number): boolean => LAPPEN.some((f) => x >= f.x0 + rand && x <= f.x1 - rand && z >= f.z0 + rand && z <= f.z1 - rand);
/** Die nächste Stelle darin. */
export const inDenWildgarten = ({ x, z }: Punkt, rand = 0): Punkt => {
  const [a, b] = LAPPEN.map((f): Punkt => ({ x: klemme(x, f.x0 + rand, f.x1 - rand), z: klemme(z, f.z0 + rand, f.z1 - rand) })) as [Punkt, Punkt];
  return Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b;
};
/** Im Spalt des gekippten Fensters, mitten in der Wand. Wer dort hindurchschlüpft, ist nicht draußen. */
export const imFensterspalt = ({ x, z }: Punkt): boolean => z > KIPPFENSTER.innen && z < KIPPFENSTER.aussen && Math.abs(x - KIPPFENSTER.x) <= KIPPFENSTER.b / 2;

const STRECKEN: readonly (readonly [Punkt, Punkt])[] = [FLUSS.zulauf, FLUSS.links, FLUSS.rechts].flatMap((arm) => arm.slice(1).map((b, i) => [arm[i]!, b] as const));
/** Wohin das Wasser hier treibt (Länge 1), oder null, wenn hier keines ist. */
export function flussBei(x: number, z: number): Punkt | null {
  if (!imWildgarten({ x, z })) return null;
  let hin: Punkt | null = null, wert = FLUSSBREITE / 2;
  for (const [a, b] of STRECKEN) {
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), t = klemme(((x - a.x) * dx + (z - a.z) * dz) / (l * l), 0, 1), w = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (w < wert) { wert = w; hin = { x: dx / l, z: dz / l }; }
  }
  return hin;
}
/** Im hohlen Baum, auf dem Harz oder im Loch. */
export const imBaum = ({ x, y = 0, z }: Punkt & { y?: number }): boolean => y > -0.5 && y < RIESENBAUM.decke && Math.hypot(x - RIESENBAUM.x, z - RIESENBAUM.z) < RIESENBAUM.r - 0.1;
/** Mitten in dieser Richtung liegt das Loch, und so steht man davor. */
export const LOCHRICHTUNG: Punkt = { x: Math.cos(BAUMLOCH.w), z: Math.sin(BAUMLOCH.w) };
export const VOR_DEM_BAUM: Punkt = { x: RIESENBAUM.x + LOCHRICHTUNG.x * (RIESENBAUM.r + 0.6), z: RIESENBAUM.z + LOCHRICHTUNG.z * (RIESENBAUM.r + 0.6) };
