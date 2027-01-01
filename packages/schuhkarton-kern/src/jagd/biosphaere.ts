/**
 * Das große Terrarium im Raum hinter der Küche (terrarienraum.ts): eine kleine Welt hinter Glas, in der man herumläuft. Sie steht auf einem Tisch. Hier stehen nur Maße und Flächen; wer daran etwas darf, steht in terrarium.ts, wer darin wohnt, in kreatur.ts.
 *
 *   x 4,6      6,6  8,6     10,4  12          15,6
 * z 12,2 +--------------------+----------------+
 *        |  Fels | ihr   |    | Wurzeln  Fall  |
 *        |       | Kasten|    |  Stamm  Tümpel |
 * z 15,5 |       +-Glas--+    |   |            == große Klappe (z 15,4 bis 17,8)
 *        |       | Höhle |    |   v            ==
 * z 18,9 +-------+ Mund -+----+   |     Hügel  |
 *        |  Ausguck <--- Stamm ---+  Ameisen   |
 * z 20,6 +------------------------------( )----+  Schlupfloch (x 13,2 bis 14,5)
 *
 * Ein dunkler Bonsai liegt mit den Wurzeln um einen Felsen, und sein Stamm ist der Weg nach oben: niedrige Stufen, über die man einfach läuft (STAMM), außen am Felsen entlang, über den Mund der Höhle hinweg
 * bis zum Ausguck auf dem Dach. Von dort sieht man in den Schacht hinunter, in dem der Glaskasten der Kreatur steht. Unter dem Dach ist die Höhle: Dort öffnet man ihn.
 *
 * - Durch das Schlupfloch kommen Menschen immer hinein und hinaus. Die Kreatur ist dafür zu breit, die Hand erst recht.
 * - Die große Klappe steht nur offen, solange die Kreatur draußen ist. Schnappt sie zu, wird niemand zerdrückt: Wer darin steht, rutscht nach der näheren Seite (kreisGegen).
 * - Durch das Glas sieht das Alien hindurch, greifen und umwerfen kann es darin niemanden, auch nicht durch die offene Klappe. In der Höhle sieht es ihn auch nicht. Hören kann es ihn überall.
 */
import { MOMOTISCH } from './terrarienraum.js';
import type { Flaeche, Punkt, Punkt3, Rechteck } from './typen.js';
import { MENSCH } from './werte.js';

/**
 * Alles hier und in seinen Modellen ist in seinem eigenen Maß gezeichnet (der Plan oben), sein Boden auf 0. So weit steht es davon im Haus verschoben: oben auf dem großen Tisch
 * (MOMOTISCH), links daran vorbei geht es aus dem Spinnentunnel. Wer es umstellt, ändert nur das, und dazu, was darum herum liegt: KREATURNETZ, Krachmacher und Dinge.
 */
export const VERSATZ = { x: 35, y: MOMOTISCH.hoehe, z: 35.3 } as const;
const X = (x: number): number => Math.round((x + VERSATZ.x) * 1000) / 1000, Y = (y: number): number => Math.round((y + VERSATZ.y) * 1000) / 1000, Z = (z: number): number => Math.round((z + VERSATZ.z) * 1000) / 1000;

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });
/** Ein Körper zwischen zwei Höhen, gemessen ab dem Boden des Terrariums. */
const block = (id: string, r: Rechteck, unten: number, oben: number, mehr: Partial<Flaeche> = {}): Flaeche => ({ id: `bio-${id}`, ...r, y: Y(oben), dicke: oben - unten, ...mehr });

/** Außen gemessen. `hoehe` und alle Höhen darunter zählen ab seinem Boden, die Tischplatte ist `VERSATZ.y`. */
export const GLASHAUS = { x0: X(4.6), x1: X(15.6), z0: Z(12.2), z1: Z(20.6), wand: 0.2, hoehe: 5.6 } as const;
/** Der eigene kleine Zugang der Menschen in der Südwand, so hoch und breit wie ein Mauseloch. */
export const SCHLUPFLOCH = { x0: X(13.2), x1: X(14.5), hoch: 1.6 } as const;
/** Die große Klappe in der Ostwand, für die Kreatur. */
export const KLAPPE = { z0: Z(15.4), z1: Z(17.8), hoch: 2.2 } as const;
/** Vor der großen Klappe auf dem Tisch ist Platz für sie und für den, der aufsteigen will. */
export const WARTEPLATZ: Punkt3 = { x: GLASHAUS.x1 + 1.5, y: VERSATZ.y, z: (KLAPPE.z0 + KLAPPE.z1) / 2 };
/** Der Fels: innen der Schacht mit ihrem Glaskasten (nach oben offen) und davor die Höhle. `dach`: seine Oberseite. `schacht`: Bis hierher ist er oben offen. */
export const FELS = { x0: X(4.8), x1: X(10.4), z0: Z(12.4), z1: Z(18.9), wand: 0.6, dach: 2.6, decke: 2.2, schacht: { z0: Z(13.2), z1: Z(15.9) }, mund: { x0: X(6.6), x1: X(8.6), hoch: 1.7 } } as const;
/** Innen in der Höhle, ohne den Glaskasten. */
export const HOEHLE = { x0: FELS.x0 + FELS.wand, x1: FELS.x1 - FELS.wand, z0: Z(15.5), z1: FELS.z1 - FELS.wand } as const;

export interface Stammstufe extends Rechteck { /** Ab dem Boden des Terrariums. */ y: number; /** So dick ist er hier; unter dem hohen Teil läuft man hindurch. */ dick: number }
/** Eine Stufe ist niedriger als MENSCH.stufe, da läuft man einfach hinauf, und so lang, dass auf jeder Stellen vom Wegenetz frei sind: Sonst kämen Bots hinauf, aber nicht mehr hinunter. */
const STEIGT = 0.29;
/** Der Stamm Stück für Stück, von den Wurzeln im Norden bis zum Ausguck auf dem Felsen. */
export const STAMM: readonly Stammstufe[] = [
  von(10.4, 12, 13, 14), von(10.4, 12, 14, 15), von(10.4, 12, 15, 16), von(10.4, 12, 16, 17), von(10.4, 12, 17, 18), von(10.4, 12, 18, 20.4),
  von(9.4, 10.4, 19, 20.4), von(8.4, 9.4, 19, 20.4), von(7.4, 8.4, 19, 20.4), von(6.4, 7.4, 19, 20.4), von(4.9, 6.4, 19, 20.4),
  von(4.9, 6.4, 17.9, 19), von(4.9, 6.4, 16.4, 17.9),
].map((r, i) => { const y = Math.round(STEIGT * (i + 1) * 100) / 100; return { ...r, x: X(r.x), z: Z(r.z), y, dick: i < 5 ? y : 0.6 }; });
/** Oben am Ende: von hier schaut man in den Schacht. Die Höhe gilt im Haus. */
export const AUSGUCK: Punkt3 = { x: X(5.65), y: Y(STAMM[STAMM.length - 1]!.y), z: Z(17.15) };
/** Wasser zum Durchwaten, eine Ellipse, und der kleine Fall, der über Steine hineinläuft. */
export const TUEMPEL = { x: X(13.85), z: Z(14.05), rx: 1.35, rz: 0.95 } as const;
export const WASSERFALL = { x: X(14.75), z: Z(12.85), oben: 1.7 } as const;
/** Der Bau der Ameisen, und ihre Straße von dort bis zu den Blättern am Fuß des Stamms. */
export const AMEISENHUEGEL = { x: X(14.75), z: Z(18.95), r: 0.6, h: 0.55 } as const;
export const AMEISENSTRASSE: readonly Punkt[] = [[14.2, 18.75], [13.4, 18.45], [12.85, 17.8], [12.65, 16.9], [12.8, 16.0], [12.75, 15.1], [12.45, 14.3], [12.35, 13.4], [12.05, 12.8]].map(([x, z]) => ({ x: X(x!), z: Z(z!) }));

export const BIOSPHAERE: readonly Flaeche[] = (() => {
  const { x0, x1, z0, z1, wand: w, hoehe: h } = GLASHAUS, { schacht, mund, dach, decke } = FELS, glatt = { spitz: true };
  return [
    // Das Glas ringsum und der Deckel. Daran findet niemand Halt.
    block('nord', von(x0, x1, z0, z0 + w), 0, h, glatt), block('west', von(x0, x0 + w, z0 + w, z1 - w), 0, h, glatt),
    block('sued-a', von(x0, SCHLUPFLOCH.x0, z1 - w, z1), 0, h, glatt), block('sued-b', von(SCHLUPFLOCH.x1, x1, z1 - w, z1), 0, h, glatt), block('sued-sturz', von(SCHLUPFLOCH.x0, SCHLUPFLOCH.x1, z1 - w, z1), SCHLUPFLOCH.hoch, h, glatt),
    block('ost-a', von(x1 - w, x1, z0 + w, KLAPPE.z0), 0, h, glatt), block('ost-b', von(x1 - w, x1, KLAPPE.z1, z1 - w), 0, h, glatt), block('ost-sturz', von(x1 - w, x1, KLAPPE.z0, KLAPPE.z1), KLAPPE.hoch, h, glatt),
    block('deckel', von(x0, x1, z0, z1), h - w, h, glatt),
    // Der Fels.
    block('fels-nord', von(FELS.x0, FELS.x1, FELS.z0, schacht.z0), 0, dach), block('fels-west', von(FELS.x0, HOEHLE.x0, schacht.z0, FELS.z1), 0, dach), block('fels-ost', von(HOEHLE.x1, FELS.x1, schacht.z0, FELS.z1), 0, dach),
    block('fels-sued-a', von(HOEHLE.x0, mund.x0, HOEHLE.z1, FELS.z1), 0, dach), block('fels-sued-b', von(mund.x1, HOEHLE.x1, HOEHLE.z1, FELS.z1), 0, dach), block('fels-mund', von(mund.x0, mund.x1, HOEHLE.z1, FELS.z1), mund.hoch, dach),
    block('fels-dach', von(HOEHLE.x0, HOEHLE.x1, schacht.z1, HOEHLE.z1), decke, dach),
    // Über den Schacht hat sie ein Netz gesponnen: Auf ihren Deckel tritt niemand, sonst stünde er in der Luft, wenn er aufgeht.
    block('netz', von(HOEHLE.x0, HOEHLE.x1, schacht.z0, schacht.z1), dach, h - w, glatt),
    ...STAMM.map((s, i) => block(`stamm-${i}`, { x: s.x, z: s.z, b: s.b, t: s.t }, s.y - s.dick, s.y)),
    // Steine am Wasserfall, der Ameisenhügel und ein Stück Totholz.
    block('stein-0', { x: WASSERFALL.x, z: WASSERFALL.z, b: 1.1, t: 1.1 }, 0, WASSERFALL.oben, { rund: true }), block('stein-1', { x: X(13.75), z: Z(12.75), b: 0.7, t: 0.7 }, 0, 0.7, { rund: true }), block('stein-2', { x: X(12.75), z: Z(20.05), b: 0.6, t: 0.6 }, 0, 0.4, { rund: true }),
    block('huegel', { x: AMEISENHUEGEL.x, z: AMEISENHUEGEL.z, b: 2 * AMEISENHUEGEL.r, t: 2 * AMEISENHUEGEL.r }, 0, AMEISENHUEGEL.h, { rund: true }),
    block('totholz', von(X(5.1), X(7.2), Z(20.0), Z(20.4)), 0, 0.28),
  ];
})();
const ZU: readonly Flaeche[] = [block('klappe', von(GLASHAUS.x1 - GLASHAUS.wand, GLASHAUS.x1, KLAPPE.z0, KLAPPE.z1), 0, KLAPPE.hoch, { spitz: true })], OFFEN: readonly Flaeche[] = [];
/** Die große Klappe, solange sie zu ist. Ohne Angabe ist sie es. */
export const klappenFlaeche = (terrarium: { offen: boolean } | undefined): readonly Flaeche[] => (terrarium?.offen ? OFFEN : ZU);

/** Im Grundriss des Terrariums, das Glas zählt mit. */
export const imGlashaus = ({ x, z }: Punkt): boolean => x > GLASHAUS.x0 && x < GLASHAUS.x1 && z > GLASHAUS.z0 && z < GLASHAUS.z1;
/** Oben auf seinem Deckel, im Haus gemessen. */
export const GLASDECKE = Y(GLASHAUS.hoehe);
/** Wer springt, darf ein wenig tiefer sein als die Platte, aber darunter ist darunter. */
const ueberTisch = ({ y = 0 }: { y?: number }): boolean => y > VERSATZ.y - 0.5;
/** Steht hier jemand darin? Dann kommt keine Hand und keine Faust an ihn heran. Wer oben auf dem Deckel steht, ist draußen. */
export const hinterGlas = (p: Punkt & { y?: number }): boolean => imGlashaus(p) && ueberTisch(p) && (p.y ?? 0) < GLASDECKE - GLASHAUS.wand;
/** Steht hier jemand unter dem Tisch, auf dem es steht? Dort ist er nur unter einer Platte wie unter jedem anderen Tisch. */
export const unterGlashaus = (p: Punkt & { y?: number }): boolean => imGlashaus(p) && !ueberTisch(p);
/** In der Höhle unter dem Felsen. Dort sieht ihn das Alien nicht. */
export const inHoehle = (p: Punkt & { y?: number }): boolean => ueberTisch(p) && (p.y ?? 0) + MENSCH.hoehe < Y(FELS.dach) && p.x > HOEHLE.x0 && p.x < HOEHLE.x1 && p.z > HOEHLE.z0 && p.z < FELS.z1;
