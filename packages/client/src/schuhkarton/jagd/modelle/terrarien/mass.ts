/**
 * Maße im Terrarienraum, die sich Festes (becken.ts, aquarium.ts, einrichtung.ts), Glas und Wasser (luft.ts) und alles Bewegte (leben.ts) teilen. Wo etwas steht und wie hoch man darauf steht,
 * sagt allein der Kern (terrarienraum.ts). Kein three.js.
 */
import { AQUARIUM, WELTBECKEN, type Welt } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

export interface Quader { x0: number; x1: number; z0: number; z1: number; hoehe: number }
/** Jedes Becken bleibt um so viel in seinem Hindernis: Zwei Nachbarn lägen sonst Wand an Wand in derselben Ebene und flackerten. */
export const LUFT = 0.03;
/** Das Glas liegt hinter der Außenkante der Leisten, der Deckel aus Glas eben unter ihrer Oberkante: Dort stehen Füße. */
export const GLASTIEF = 0.05, DECKELTIEF = 0.012;
/** Wanne unten, Leisten oben, Pfosten an den Ecken. */
export const WANNE = 0.34, LEISTE = 0.16, PFOSTEN = 0.13;
/** Im Aquarium: So hoch steht das Wasser. Darüber bleibt ein Streifen Luft, sonst sähe man keinen Spiegel. */
export const WASSER = AQUARIUM.hoehe - 0.5;
/**
 * Die drei Welten sind groß gezeichnet, mit dem Boden auf 0 und aneinandergereiht an der rechten Wand. Im Haus stehen sie kleiner auf ihrem Tisch: `beckenstand` sagt, wie
 * (erst mal `mal`, dann plus `plus`). So bleibt jedes Blatt und jeder Kristall darin in Maßen, mit denen man zeichnen kann.
 */
const GEZEICHNET: Readonly<Record<Welt, Quader>> = { duenen: { x0: 61.6, x1: 64, z0: 50.4, z1: 54.4, hoehe: 1.5 }, kristalle: { x0: 61.6, x1: 64, z0: 54.4, z1: 58.4, hoehe: 2.9 }, pilzwald: { x0: 61.6, x1: 64, z0: 58.4, z1: 64, hoehe: 4.2 } };
export const becken = (welt: Welt): Quader => GEZEICHNET[welt];
export type Tripel = readonly [number, number, number];
export function beckenstand(welt: Welt): { mal: Tripel; plus: Tripel } {
  const von = GEZEICHNET[welt], nach = WELTBECKEN.find((w) => w.welt === welt)!, mal: Tripel = [(nach.x1 - nach.x0) / (von.x1 - von.x0), (nach.hoehe - nach.boden) / von.hoehe, (nach.z1 - nach.z0) / (von.z1 - von.z0)];
  return { mal, plus: [nach.x0 - von.x0 * mal[0], nach.boden, nach.z0 - von.z0 * mal[2]] };
}
/** Ein gezeichneter Ort, wo er im Haus ist. */
export const imStand = (welt: Welt, [x, y, z]: Tripel): Tripel => { const { mal: m, plus: p } = beckenstand(welt); return [x * m[0] + p[0], y * m[1] + p[1], z * m[2] + p[2]]; };
/** Was innen Platz hat. */
export const innen = (q: Quader): Quader => ({ x0: q.x0 + LUFT + PFOSTEN, x1: q.x1 - LUFT - 0.06, z0: q.z0 + LUFT + PFOSTEN, z1: q.z1 - LUFT - PFOSTEN, hoehe: q.hoehe - LEISTE });
/** Hier kommen im Aquarium Blasen herauf: aus dem Kies, aus dem Wrack und vom Filter. */
export const BLASENQUELLEN = [[53.1, 1.0, 62.9], [57.3, 1.5, 62.6], [60.7, 1.1, 61.7]] as const;
/** Die Wärmelampen: wo ihr Schirm unten aufhört, und bis wohin der Kegel fällt. Tiefer als gut 8 m hängt hier nichts: Wer auf einem Deckel steht, hat die Kamera vier Meter über den Füßen, und sie steckte sonst darin. */
export const LAMPEN = [{ x: 63.1, y: 8.6, z: 49.05, bis: 3.34, weit: 0.95, farbe: '#ffb45e' }, { x: 63.1, y: 9.6, z: 54.7, bis: 5.02, weit: 0.95, farbe: '#ffc98a' }] as const;
/** Kugeln mit Moos, die an Schnüren hängen, alle höher, als jemand springt. */
export const MOOSKUGELN = [{ x: 52.7, y: 9.1, z: 50.2, r: 0.62 }, { x: 55.2, y: 9.4, z: 56.6, r: 0.5 }, { x: 37.6, y: 9.0, z: 52.2, r: 0.66 }, { x: 40.0, y: 9.3, z: 57.4, r: 0.52 }, { x: 59.9, y: 8.9, z: 49.3, r: 0.48 }] as const;
