/**
 * Das große Aquarium im Terrarienraum (terrarienraum.ts), vom Boden bis zur Decke: Maße und Orte, sonst nichts. Man geht durch eine Wasserhaut hinein, schwimmt darin in alle Richtungen
 * und kommt durch die Filterklappe nach draußen. Der Boden liegt auf 0 wie im ganzen Raum.
 *
 * Von oben (Norden oben):
 *
 *        x 47        50,2  51,8      57  58,6            64
 * z 57,6 +-----------[ oben ]--------[unten]-------------+     oben: auf Höhe von Momos Tisch, mit einem Brett davor
 *        |                                        Quallen|
 *   60   +---------+                 Wrack               |
 *        |  Höhle  = Mund          (Untertasse)          |
 *   64   +---------+-------------------------[Filter]----+     Filter: hoch oben in der Südwand, dahinter ist draußen
 *
 * Und von vorn, die Höhe: Kies bis 0,3; die Höhle bis 2,6, darüber das Riff bis zum Sims auf 6; die Filterklappe auf 7,6; darüber der Wasserspiegel und der Deckel, auf dem man steht.
 */
import { MOMOTISCH } from './terrarienraum.js';
import type { Punkt3 } from './typen.js';
import { MENSCH, TAUCHEN } from './werte.js';

/** Außen gemessen, `hoehe` bis oben auf den Deckel; von dort bis zur Zimmerdecke (12) ist gerade Platz für eine Figur. Die Ost- und die Südseite sind die Wände vom Zimmer, die Nord- und die Westseite sind Glas. */
export const BECKEN = { x0: 47, x1: 64, z0: 57.6, z1: 64, hoehe: 10.8, glas: 0.25 } as const;
/** Bis hierher steht das Wasser. Höher kommt der Kopf nicht. */
export const WASSERSPIEGEL = 10.2;
/**
 * Oben liegt ein begehbares Gitter in einem silbernen Rahmen; hinauf geht es am dicken Kabel (technik.ts). `hoehe` ist seine Oberseite, und durch die Luke springt man hinter den Quallen ins
 * Wasser, gleich neben dem Filter. Das ist der Lohn fürs Klettern.
 */
export const DECKEL = { hoehe: BECKEN.hoehe, dicke: 0.2, luke: { x0: 60.2, x1: 61.8, z0: 62.4, z1: 63.8 } } as const;
/** Durch diese Öffnungen in der Nordscheibe läuft man einfach hindurch, ohne Knopf: Eine Wasserhaut hält das Wasser. Innen bildet sich die Luftblase um den Kopf. */
export const WASSERHAUT = {
  unten: { x0: 57, x1: 58.6, y0: 0, y1: 1.7 },
  oben: { x0: 50.2, x1: 51.8, y0: MOMOTISCH.hoehe, y1: MOMOTISCH.hoehe + 1.7 },
} as const;
/** Das Brett von Momos Tisch zur oberen Wasserhaut. */
export const STEGBRETT = { x0: 50, x1: 52, z0: MOMOTISCH.z1, z1: BECKEN.z0, hoehe: MOMOTISCH.hoehe } as const;
/** Die Höhle im Riff. Ihr Mund schaut nach Osten ins Becken. */
export const RIFFHOEHLE = { x0: 47.3, x1: 52, z0: 60, z1: 63.8, hoch: 2.2, dach: 2.6, mund: { z0: 61.2, z1: 62.8, hoch: 1.8 } } as const;
/** Oben auf dem Riff über der Höhle kann man stehen. */
export const RIFFSIMS = { x0: 47.3, x1: 50.6, z0: 61.4, z1: 63.8, hoehe: 6 } as const;
/** Die Untertasse, die hier untergegangen ist. Unter ihrem Rand steht eine Kiste. */
export const WRACK = { x: 56.4, z: 62.2, r: 1.6, hoehe: 1.5 } as const;
/** Mitte der Filterklappe in der Südwand: der Ausgang. Dreht sich ihr Rad, kommt niemand hindurch; ein Kiesel zwischen den Zähnen hält es an. */
export const FILTERKLAPPE: Punkt3 = { x: 61, y: 7.6, z: 64 };
/** Der Kasten um die Klappe, fest wie ein Möbel: Wer durch die Luke auf ihn springt, steht oben drauf und schwimmt von dort weiter. Von der Südwand so weit ins Wasser, `z0` ist seine Vorderseite. */
export const FILTERKASTEN = { x0: FILTERKLAPPE.x - 1.25, x1: FILTERKLAPPE.x + 1.25, y0: FILTERKLAPPE.y - 1.35, y1: FILTERKLAPPE.y + 1.35, z0: FILTERKLAPPE.z - 0.72 } as const;
/** Davor schwebt, wer an der Klappe arbeitet oder hindurch will, mit dem Bauch auf ihrer Höhe. Dicht an den Kasten, aber mit etwas Luft: Sonst schöbe er einen vom Platz. */
export const FILTERPLATZ: Punkt3 = { x: FILTERKLAPPE.x, y: FILTERKLAPPE.y - TAUCHEN.mitte, z: FILTERKASTEN.z0 - MENSCH.radius - 0.05 };
/** Quallen schweben wie ein Vorhang vor dem Filter. So weit weg, dass keine den trifft, der dort arbeitet. Zwischen ihnen ist immer wieder eine Lücke. */
export const QUALLENFELD = { x0: 57.6, x1: 63.6, y0: 5, y1: 9.2, z0: 59.9, z1: 62.1, anzahl: 7 } as const;
/** Hier stehen Kisten: hinten in der Ecke der Höhle, damit die Kamera zwischen ihr und dem Mund Platz hat, am Wrack und oben auf dem Riff. */
export const UNTERWASSERKISTEN: readonly Punkt3[] = [{ x: 47.95, y: 0, z: 63.2 }, { x: 53.8, y: 0, z: 63 }, { x: 48.4, y: RIFFSIMS.hoehe, z: 62.8 }];
/**
 * Die Ecke hinter der Höhlenkiste ist Fels bis auf ihre Höhe. Gezeichnet wölbt sich die Höhle, und noch weiter hinten steckte die Kiste zum Teil darin; ohne diesen Stein klemmte man beim Absinken
 * im Spalt dahinter.
 */
export const HOEHLENECKE = { x0: BECKEN.x0 + BECKEN.glas, x1: UNTERWASSERKISTEN[0]!.x + 0.45, z0: UNTERWASSERKISTEN[0]!.z - 0.35, z1: RIFFHOEHLE.z1, hoehe: 0.5 } as const;
/** So viele große Fische lassen sich reiten. Jeder schwimmt seine eigene Runde. */
export const REITFISCHE = 4;
