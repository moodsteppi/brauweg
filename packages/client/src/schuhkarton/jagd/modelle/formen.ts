/** Maße und Zuschnitte, die Zimmer, Möbel und Dinge teilen. Hier steht keine Spielregel: Was Regel ist, kommt aus jagd/arena.ts. */
import type { Bone } from 'three';

import { HANDHOCH, INNEN, raumBei, TIEFE, type Fleck, type Moebel } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Punkt, Raum } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BAD } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { AUSSENWAND, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
/** So dick sind die Außenwände; innen sitzen sie genau auf INNEN. */
export { AUSSENWAND };

import { imPlan } from './garagenlage';
import { amBoden, FARBE, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';

export interface Kanten { x0: number; x1: number; z0: number; z1: number }
/** Der Streifen zwischen Bad und Terrarienraum hinter dem Spinnentunnel, innen gemessen: Darin liegen nur Rohre der Heizung (heizraum.ts), hinein kommt niemand. */
export const ROHRGASSE = { x0: BAD.x1 + AUSSENWAND, x1: TERRARIENRAUM.x0 - AUSSENWAND, z0: VERBINDUNG.z1 + AUSSENWAND, z1: BAD.z1 } as const satisfies Kanten;
/** Je Tunnelnetz eine Farbe, an seinen Löchern, auf der Karte und unten an den Wänden: So sieht man, welche zusammenhängen. */
export const NETZFARBEN = ['#4f8fb0', '#e0a93a', '#a2588c', '#d9785f'] as const;
/** Und die Rohre in den Wänden: an ihren Öffnungen, innen am Rand und auf der Karte. */
export const ROHRFARBE = '#2fb3a0';
/**
 * Die Ausgänge einer Runde, nach Ausgangfarbe: blau, orange, pink für die drei im Haus, grün immer für den gegrabenen unter der Erde, violett für den durch die Luft, türkis für das Wurmloch. Schild und Boden am Ausgang, der Ring unter seinem Werkzeug, die Zeichen
 * im Bild und die Karte haben dieselbe. Kräftiger als alles andere im Haus, damit man sie nicht mit einem Tunnel oder einer Figur verwechselt.
 */
export const AUSGANGFARBEN = ['#2474e5', '#f27a0a', '#e6308a', '#17a34a', '#7a3ff2', '#08b4d8'] as const;
/** Nur diese werden an die Ausgänge im Haus verteilt. */
export const HAUSFARBEN = AUSGANGFARBEN.slice(0, 3);
/** So tief liegt der Boden unter der Kellerluke. */
export const GRUBE = TIEFE + 0.25;
/** So tief schaut man von oben in die Pappröhren des Schuhkartons. */
export const ROHRTIEFE = 1.1;
/** Der Teppich im Wohnzimmer, unter dem Couchtisch. Er bleibt von allen Löchern im Boden weg: Die muss man von Weitem sehen. */
export const TEPPICH: Kanten = { x0: 7.6, x1: 17.2, z0: 29.3, z1: 38.2 };
/** So hoch bleiben Wände und Mauern für das Alien stehen. Katzenklappe und Gitter enden genau hier. */
export const SCHNITT = 0.9;
/** So niedrig sind für das Alien die Möbel, um die seine Hand herumgreift. Höher verdeckten sie ihm den Boden dahinter. */
export const MOEBELSCHNITT = 2;
/** Was dem Alien niedrig genug sein muss, um dahinter oder dazwischen den Boden zu sehen: Stangen, und die Wände vom Kleiderschrank und unter dem Bett mit den Gängen darin. */
const NIEDRIG: ReadonlySet<Moebel['art']> = new Set(['saeule', 'werkbankbein', 'stuhlbein', 'lampenstange', 'schrankwand', 'waesche', 'schuhkartons', 'pappwand', 'buecherwand', 'kistenwand', 'geraetewand', 'bettsaum']);
/** So hoch über dem Boden steht ein Möbel; das meiste ist unten. */
export const fusshoehe = (m: Moebel): number => m.y - (m.dicke ?? m.y);
/** So hoch ist ein Möbel in der Sicht des Alien. Über allem, was höher ist als die schwebende Hand, drückt sie es zusammen; was auf einem anderen steht, bleibt. */
export const sichthoehe = (m: Moebel): number => (NIEDRIG.has(m.art) ? SCHNITT : m.y > HANDHOCH && fusshoehe(m) === 0 ? MOEBELSCHNITT : m.y);

/**
 * Ein Stück Haus mit eigenen Netzen: je Zimmer eines, die Garage und der Garten. Was nicht im Bild ist, lässt die Grafikkarte so ganz aus. Alle zählen in den Maßen des
 * Hauses, nur die Garage in ihrem Bauplan (garagenlage.ts).
 * An `wand` hängen die Wände über dem Schnitt und an `oben`, was sonst nur die Menschen sehen: Tischplatten, Lampen, Bilder. Das Alien
 * schaut von oben darauf und sähe darunter nichts. `loch`: die Mauselöcher, für das Alien so niedrig wie die Mauer. `krone`: die
 * Schnittflächen, die nur das Alien sieht. `boden`: was flach liegt und deshalb keinen Schatten wirft.
 */
export interface Abteil { k: Bastler; boden: Bone; fest: Bone; krone: Bone; wand: Bone; oben: Bone; loch: Bone }
export type Ort = Raum | 'garten';
export type Haus = Readonly<Record<Ort, Abteil>>;
export const abteilBei = (h: Haus, x: number, z: number): Abteil => h[raumBei(x, z) ?? 'garten'];
/** Dasselbe für ein Ding aus den Regeln, und das Ding in den Maßen, in denen dort gebaut wird. */
export const platzFuer = <P extends Punkt & { b?: number; t?: number }>(h: Haus, p: P): Abteil & { da: P } => ({ ...abteilBei(h, p.x, p.z), da: imPlan(p) });

export const LEISTE: Anstrich = { farbe: FARBE.creme, muster: 'stift' };
export const HOLZ: Anstrich = { farbe: FARBE.holz, muster: 'dielen', linie: 1.1 };
/** Was in den Lachen schwimmt und was davon an den Schuhen klebt; die Stelle ist `farbe` aus dem Kern, 0 ist ein Abdruck im Schnee. */
export const SPURFARBEN = ['#8fb0c4', '#c8432f', '#2f6f9e', '#fffdf4'] as const;

export type Zufall = () => number;
export const kreis = (r: number, ecken: number): P2[] => Array.from({ length: ecken }, (_, i): P2 => [Math.cos((i / ecken) * 2 * Math.PI) * r, Math.sin((i / ecken) * 2 * Math.PI) * r]);
export const kasten = (b: number, h: number): P2[] => [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]];
/** Rechteck mit runden Ecken; `teile` je Ecke. */
export const rundeck = (b: number, t: number, r: number, teile = 2): P2[] =>
  ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).flatMap(([sx, sy], ecke) => Array.from({ length: teile + 1 }, (_, i): P2 => { const w = ((ecke + i / teile) * Math.PI) / 2; return [sx * (b / 2 - r) + Math.cos(w) * r, sy * (t / 2 - r) + Math.sin(w) * r]; }));
/** Ein Polster mit Deckel, für alles Große, das oben flach endet. Ohne ihn schaut man von oben hinein (deckel.test.ts); liefe es stattdessen auf einen Punkt zu, zöge sich das Karo in die Mitte. */
export function gepolstert(k: Bastler, umriss: readonly P2[], stufen: readonly (readonly [anteil: number, y: number])[], a: Anstrich): void {
  const [g, y] = stufen[stufen.length - 1]!;
  k.polster(umriss, stufen, a);
  k.bei(amBoden(0, y, 0), () => k.blatt(umriss.map(([x, z]): P2 => [x * g, z * g]), { ...a, linie: 0 }));
}
/**
 * Von einer Wand, die der Kamera im Weg steht, bleibt unten ein Sockel (FUSSLEISTE in freiblick.ts). Etwas tiefer liegt in jeder ein Blatt, das man sonst nie sieht: Es
 * füllt den Sockel, sonst schaute man in etwas Hohles.
 */
export const SOCKELFUELLUNG = 0.14;
/** So sieht aufgeschnittene Pappe aus. */
export const SCHNITTKANTE: Anstrich = { muster: 'welle', linie: 1.1 };
/** Das eckige Loch in der hinteren Wand vom Bad, in dem das schiefe Fenster sitzt (badezimmer.ts). */
export const FENSTERLOCH = { x0: 9.9, x1: 16.5, unten: 7.7, oben: 11.25 } as const;
/** Umriss einer Bodenfläche in der Zeichenebene von `amBoden`, die nach hinten zählt. */
export const alsUmriss = (f: Kanten): P2[] => [[f.x0, -f.z1], [f.x1, -f.z1], [f.x1, -f.z0], [f.x0, -f.z0]];
/** Ein verlaufener Fleck um seine Mitte. Er bleibt innerhalb der Ellipse aus dem Kern: Wo keine Farbe liegt, darf keine kleben bleiben, und umgekehrt nur knapp. */
export const klecks = (f: Fleck, anteil: number, ecken: number, z: Zufall, zacken = 0.1): P2[] =>
  Array.from({ length: ecken }, (_, i): P2 => { const w = (i / ecken) * 2 * Math.PI, r = anteil * (1 - z() * zacken); return [Math.cos(w) * f.rx * r, Math.sin(w) * f.rz * r]; });
