/**
 * Mit dem Flitzer (flitzer.ts) hinaus und bis auf die Straße: Er passt durch die offene Katzenklappe, und davor liegt eine kleine Strecke, die nur ihm gehört.
 *
 *         x 46    48    50    52    54    56    58    60
 *   z -14  +o-----------------------------[Schranke]o--+      o  Kieselreihe: Zu Fuß hüpft man darüber, das Auto kommt nicht hinüber.
 *          o            = = Schanze>> ~~Pfütze~~    o
 *   z -11  o   <(Baum)    o o o o Sträucher o o o o o
 *          o--o     Topf ooooooooooooooooooooooooooooo
 *   z -7      o   << Äste | | | | <<  (Busch)  <<       \
 *             ooooooooooooooooooooooooooooooooooo        |
 *   z -3  <<Fuß   \  >>     Topf !     ! Topf  >>       /
 *   z -0.6 ########[Klappe]#############################
 *
 * Hinaus nach links geht es weiter zu Fuß wie immer. Nach rechts fährt man Slalom um die Töpfe, kehrt um, durch den Busch und über die Äste zurück, eng um den Baum und mit
 * Anlauf über die Schanze. Wer dort trödelt, landet in der Pfütze, und die bremst. Am Ende geht die Schranke im Zaun langsam hoch, aber nur für ein Auto: Zu Fuß gewinnt hier niemand
 * etwas. Gut gefahren ist man etwas schneller als zu Fuß am Tor, schlecht gefahren langsamer; das misst jagd-autostrecke.test.ts.
 *
 * Woran man hier stößt, gehört zu HINDERNISSE (grund.ts), gefahren wird in bewegung.ts. Diese Datei kennt niemanden, damit grund.ts sie lesen kann.
 */
import type { Flaeche, Punkt, Rechteck } from './typen.js';

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });
const imRechteck = (r: Rechteck, { x, z }: Punkt, rand = 0): boolean => Math.abs(x - r.x) < r.b / 2 + rand && Math.abs(z - r.z) < r.t / 2 + rand;

// ---------------------------------------------------------------- Durch die Haustür

/** Das Loch unten in der Haustür: So breit, dass der Flitzer auch leicht schräg hindurchkommt, und so hoch wie einer, der darin sitzt, samt Wimpel. */
export const TUERLOCH = { ...von(48.9, 51.1, -0.6, 0), hoch: 1.5 } as const;
/** In der Öffnung selbst, also in der Wand. */
export const imTuerloch = (p: Punkt): boolean => imRechteck(TUERLOCH, p);
/**
 * Liegt in der Öffnung, solange die Klappe offen ist (festmacher in arena.ts), und stört niemanden. Zu Fuß geht dort trotzdem niemand einfach hindurch, sie klettern wie durch jeden
 * Ausgang; nur für den Flitzer hat die Wand dann dieses Loch (flitzerKoerper in arena.ts).
 */
export const SCHWELLE: Flaeche = { id: 'klappenschwelle', y: 0, dicke: 0.1, ...von(48.9, 51.1, -0.6, 0) };
/** Dieselbe Wand `w`, nur mit dem Loch darin. */
export const mitTuerloch = (w: Flaeche): Flaeche[] => {
  const links = w.x - w.b / 2, rechts = w.x + w.b / 2, a = TUERLOCH.x - TUERLOCH.b / 2, b = TUERLOCH.x + TUERLOCH.b / 2;
  return [
    { ...w, id: `${w.id}-links`, x: (links + a) / 2, b: a - links }, { ...w, id: `${w.id}-rechts`, x: (b + rechts) / 2, b: rechts - b },
    { ...w, id: `${w.id}-sturz`, x: TUERLOCH.x, b: TUERLOCH.b, dicke: w.y - TUERLOCH.hoch },
  ];
};

// ---------------------------------------------------------------- Die Strecke

/** So groß ist sie samt Rand. Hier pflanzt niemand etwas hin (beete in arena.ts). */
export const STRECKE: Rechteck = von(46.3, 61, -14, -0.6);
/** Die Schranke im Zaun, in derselben Form wie die Gartentore. `nr` zählt nach ihnen weiter; sie gilt nur für den, der im Flitzer sitzt (torBei in grund.ts). */
export const AUTOTOR = { nr: 3, achse: 'z', bei: -14, von: 56.8, bis: 59.5 } as const;
/** Sie geht hoch, solange ein Auto davor steht, und das dauert (FLITZER.schranke). Fährt es weg, fällt sie wieder zu. */
const VOR_DER_SCHRANKE: Rechteck = von(56.1, 59.75, -14, -11.6);
export const vorSchranke = (p: Punkt): boolean => imRechteck(VOR_DER_SCHRANKE, p);

/** Die Reihen aus Kieseln am Rand. So hoch, dass kein Rad hinaufkommt. */
export const KIESEL = { hoch: 0.45, dick: 0.3 } as const;
const D = KIESEL.dick;
export const KIESELREIHEN: readonly Rechteck[] = [
  // Zwischen der ersten und der zweiten Bahn. Links bleibt vor der Haustür Platz für den Weg zu Fuß.
  von(47.9, 57.4, -5.2, -5.2 + D),
  // Links herum bis zum Zaun, erst an diesem Weg entlang, dann weiter draußen um den Baum.
  von(47.9, 47.9 + D, -7.1, -5.2), von(46.3, 47.9 + D, -7.1 - D, -7.1), von(46.3, 46.3 + D, -14, -7.1 - D),
  // Zwischen der zweiten und der dritten, und rechts daneben der Abschluss: Sonst führe man außen herum gleich zur Schranke.
  von(51, 60.05, -8.65, -8.65 + D), von(60.05 - D, 60.05, -14, -8.65),
];
/** Zwei Töpfe und ein Topf vom Garten selbst (grund.ts), davor je ein Hütchen: Einmal links vorbei, einmal rechts. */
export const STRECKENTOEPFE: readonly Punkt[] = [{ x: 53.4, z: -4.15 }, { x: 56.6, z: -1.6 }];
/** Halbmesser unten, und so hoch. */
export const HUETCHEN = { radius: 0.28, hoch: 0.62 } as const;
export const HUETCHENPLAETZE: readonly Punkt[] = [{ x: 53.4, z: -3.1 }, { x: 56.6, z: -2.65 }];

/** Äste quer über der zweiten Bahn: Es holpert, und man kommt nicht auf Tempo. Zu Fuß läuft man einfach darüber. */
export const AESTE = { plaetze: [54.1, 53.2, 52.3, 51.4], dick: 0.26, hoch: 0.15, z0: -8.2, z1: -5.35 } as const;
const HOLPERN: Rechteck = von(AESTE.plaetze[3] - 0.4, AESTE.plaetze[0] + 0.4, AESTE.z0, AESTE.z1);
export const imHolpern = (p: Punkt): boolean => imRechteck(HOLPERN, p);

/** Ein Brett auf einem Klotz. Hinauf geht es nach +x, und über die Kante am Ende fliegt man (abflug). */
export const SCHANZE = { x0: 51.5, x1: 53.6, z: -12.7, breit: 1.9, hoch: 0.7, stufen: 10 } as const;
/** Flach auf dem Boden liegende Bretter davor: Nur darauf und auf der Schanze rollt es so schnell wie im Haus, und das braucht es für den Sprung. */
export const ANLAUF: Rechteck = von(49.9, SCHANZE.x0, SCHANZE.z - 0.85, SCHANZE.z + 0.85);
export const aufBrettern = (p: Punkt): boolean => imRechteck(ANLAUF, p) || (p.x >= SCHANZE.x0 && p.x < SCHANZE.x1 && Math.abs(p.z - SCHANZE.z) < SCHANZE.breit / 2);
/** Für die Regeln sind es lauter kleine Stufen, jede niedriger als ein Schritt. */
export const SCHANZENSTUFEN: readonly (Rechteck & { hoch: number })[] = Array.from({ length: SCHANZE.stufen }, (_, i) => {
  const tief = (SCHANZE.x1 - SCHANZE.x0) / SCHANZE.stufen;
  return { ...von(SCHANZE.x0 + i * tief, SCHANZE.x0 + (i + 1) * tief, SCHANZE.z - SCHANZE.breit / 2, SCHANZE.z + SCHANZE.breit / 2), hoch: Math.round((SCHANZE.hoch * (i + 1)) / SCHANZE.stufen * 100) / 100 };
});
/** Eben über die Kante hinausgerollt. */
export const anDerKante = ({ x, y, z }: Punkt & { y: number }): boolean => x >= SCHANZE.x1 && x < SCHANZE.x1 + 0.3 && Math.abs(z - SCHANZE.z) < SCHANZE.breit / 2 && y > SCHANZE.hoch - 0.05;

/** Die Pfütze dahinter, so breit wie die Bahn. Mit genug Schwung kommt kein Rad hinein. */
export const PFUETZE: Rechteck = von(53.85, 56.1, -13.7, -11.5);
export const inPfuetze = (p: Punkt): boolean => imRechteck(PFUETZE, p);

/** Die Mitte der Bahn, von der Klappe bis hinter die Schranke. Danach zeigen Pfeil und Karte, und danach sind die Reifenspuren gemalt. */
export const FAHRLINIE: readonly Punkt[] = [
  { x: 50, z: -0.3 }, { x: 50.3, z: -1.7 }, { x: 51.7, z: -2.2 }, { x: 53.4, z: -1.9 }, { x: 55, z: -2.7 }, { x: 56.6, z: -3.9 }, { x: 58.2, z: -4 }, { x: 59.3, z: -5.1 }, { x: 58.9, z: -6.5 }, { x: 57.4, z: -7 },
  { x: 54.6, z: -6.9 }, { x: 51.4, z: -6.9 }, { x: 49.4, z: -7.7 }, { x: 47.8, z: -9.3 }, { x: 47.6, z: -11.1 }, { x: 48.4, z: -12.5 }, { x: 50, z: -12.8 }, { x: 51.6, z: -12.7 }, { x: 54, z: -12.7 }, { x: 56.4, z: -12.7 }, { x: 57.6, z: -13.2 }, { x: 58.1, z: -14 },
];
/** So weit ist es von hier bis zur Mitte der Bahn. */
export function zurFahrlinie({ x, z }: Punkt): number {
  let nah = Infinity;
  for (let i = 1; i < FAHRLINIE.length; i++) {
    const a = FAHRLINIE[i - 1]!, b = FAHRLINIE[i]!, dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    nah = Math.min(nah, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return nah;
}
/** So viel bleibt neben der Mitte frei, damit das Auto überall vorbeikommt. */
export const FAHRBREIT = 0.8;
