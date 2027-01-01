/**
 * Maße im Terrarienraum, die sich Festes (becken.ts, aquarium.ts, einrichtung.ts), Glas und Wasser (luft.ts) und alles Bewegte (leben.ts) teilen. Wo etwas steht und wie hoch man darauf steht,
 * sagt allein der Kern (terrarienraum.ts). Kein three.js.
 */
import { AQUARIUM, QUALLENKUGEL, WELTBECKEN, type Welt } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

export interface Quader { x0: number; x1: number; z0: number; z1: number; hoehe: number }
/** Jedes Becken bleibt um so viel in seinem Hindernis: Zwei Nachbarn lägen sonst Wand an Wand in derselben Ebene und flackerten. */
export const LUFT = 0.03;
/** Das Glas liegt hinter der Außenkante der Leisten, der Deckel aus Glas eben unter ihrer Oberkante: Dort stehen Füße. */
export const GLASTIEF = 0.05, DECKELTIEF = 0.012;
/** Wanne unten, Leisten oben, Pfosten an den Ecken. */
export const WANNE = 0.34, LEISTE = 0.16, PFOSTEN = 0.13;
/** Im Aquarium: So hoch steht das Wasser. Darüber bleibt ein Streifen Luft, sonst sähe man keinen Spiegel. */
export const WASSER = AQUARIUM.hoehe - 0.5;
/** Die Glaskugel sitzt im Gestell; dessen Deckel ist so breit wie das Hindernis, damit niemand neben der Kugel in der Luft steht. */
export const KUGEL = { x: QUALLENKUGEL.x, y: 2.13, z: QUALLENKUGEL.z, r: 1.26 } as const;
export const becken = (welt: Welt): Quader => WELTBECKEN.find((w) => w.welt === welt)!;
/** Was innen Platz hat. */
export const innen = (q: Quader): Quader => ({ x0: q.x0 + LUFT + PFOSTEN, x1: q.x1 - LUFT - 0.06, z0: q.z0 + LUFT + PFOSTEN, z1: q.z1 - LUFT - PFOSTEN, hoehe: q.hoehe - LEISTE });
/** Hier kommen im Aquarium Blasen herauf: aus dem Kies, aus dem Wrack und vom Filter. */
export const BLASENQUELLEN = [[53.1, 1.0, 62.9], [57.3, 1.5, 62.6], [60.7, 1.1, 61.7]] as const;
/** Die Wärmelampen: wo ihr Schirm unten aufhört, und bis wohin der Kegel fällt. Tiefer als gut 8 m hängt hier nichts: Wer auf einem Deckel steht, hat die Kamera vier Meter über den Füßen, und sie steckte sonst darin. */
export const LAMPEN = [{ x: 62.75, y: 8.3, z: 52.5, bis: 1.5, weit: 1.2, farbe: '#ffb45e' }, { x: 62.75, y: 9.6, z: 60.1, bis: 4.2, weit: 1.1, farbe: '#ffc98a' }] as const;
/** Kugeln mit Moos, die an Schnüren hängen, alle höher, als jemand springt. */
export const MOOSKUGELN = [{ x: 52.7, y: 9.1, z: 50.2, r: 0.62 }, { x: 54.3, y: 9.4, z: 58.6, r: 0.5 }, { x: 48.2, y: 9.0, z: 58.2, r: 0.66 }, { x: 40.0, y: 9.3, z: 57.4, r: 0.52 }, { x: 59.9, y: 8.9, z: 49.3, r: 0.48 }] as const;
