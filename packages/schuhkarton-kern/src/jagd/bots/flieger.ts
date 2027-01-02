/**
 * Wie ein Bot den Weg durch die Luft geht: an der Hakenkanone, am Seil, auf dem Brett und im Papierflugzeug.
 *
 * Kaum einer nimmt ihn (VORHABEN.flieger in bots/werte.ts), und wer es tut, zielt, zieht und lenkt mit denselben Schwächen wie beim Zappeln. Was er sieht, sieht auch ein Gerät:
 * die eigene Figur und den Stand in Sicht.flieger. Hin zum Käfig und zum Seil läuft er mit dem Wegenetz (mensch.ts), ab da führt ihn dieses Blatt.
 */
import { klemme } from '../arena.js';
import { flugzeugDa, lochFrei } from '../fliegerlage.js';
import { FLUGZEUGPLATZ, LOCH, brettUnter } from '../fliegerplatz.js';
import { richtungIn } from '../garagenplan.js';
import type { Fliegerstand, Lauffigur, Luftweg, Punkt } from '../typen.js';
import { DT, FLUG, KANONE, SEIL } from '../werte.js';
import { inSpanne } from './gemeinsam.js';
import type { Spanne } from './werte.js';

/** Sein nächster Druck am Seil und wie weit er beim Zielen und Lenken danebenliegt. `seit`: wann er zum ersten Mal losging. */
export interface Fliegerhand { takt: number; druckBei: number; schief: Punkt; obenSeit: number | null; seit: number | null }
export const neueFliegerhand = (): Fliegerhand => ({ takt: -1, druckBei: 0, schief: { x: 0, z: 0 }, obenSeit: null, seit: null });
/** `trifft`: Anteil der Drücke, die sitzen, beim schnellsten und beim längsten Takt, wie beim Zappeln. */
export interface Koennen { trifft: Spanne; schief: number }
export interface Stick extends Punkt { zieht?: boolean }

type Von<A extends Luftweg['art']> = Extract<Luftweg, { art: A }>;
const ruhig: Stick = { x: 0, z: 0 };
const laenge = (x: number, z: number): Stick => { const l = Math.max(1, Math.hypot(x, z)); return { x: x / l, z: z / l }; };

function zielen(z: Von<'zielt'>, hand: Fliegerhand, { schief }: Koennen, zufall: () => number): Stick {
  // Nach jedem Fehlschuss zielt er neu. Sonst schösse einer, der danebenhält, immer wieder auf dieselbe Stelle.
  if (z.seit < 0.1 || z.laedt > KANONE.laedt - DT / 2) hand.schief = { x: (zufall() * 2 - 1) * schief, z: (zufall() * 2 - 1) * schief };
  const dx = hand.schief.x - z.x, dz = hand.schief.z - z.z;
  return { ...laenge(dx * 3, dz * 3), zieht: z.laedt === 0 && z.seit > 0.6 && Math.hypot(dx, dz) < KANONE.trifft * 0.5 };
}

function hangeln(s: Von<'seil'>, hand: Fliegerhand, { trifft }: Koennen, zufall: () => number): Stick {
  if (hand.takt !== s.nr) {
    const ab = s.lang * (1 - SEIL.fenster), frueh = s.lang * SEIL.zuSpaet, { sonst, schnell } = SEIL.takt;
    hand.takt = s.nr;
    hand.druckBei = zufall() < inSpanne(trifft, (s.lang - schnell.von) / (sonst.bis - schnell.von)) ? ab + s.lang * SEIL.fenster * (0.15 + 0.55 * zufall()) : frueh + (ab - frueh) * zufall();
  }
  return { ...ruhig, zieht: s.druck === null && s.im + DT >= hand.druckBei };
}

/** Er peilt erst eine Stelle vor dem Loch an, dann das Loch, dann den Zaun rechts davon. Ohne Loch kreist er. */
export function flugstick(f: Pick<Lauffigur, 'x' | 'y' | 'z' | 'winkel'>, g: Von<'flug'>, schief: Punkt = ruhig): Stick {
  if (!g.loch) return { x: g.seit < 1 ? 0 : 1, z: 0 };
  // `bis`: so weit ist es noch bis zum Loch. Es geht nach oben auf der Karte hinaus, und der nächste Zaun ist der rechte.
  const bis = f.z - LOCH.z, ziel = bis < 1 ? { x: LOCH.x + 30, z: LOCH.z - 20 } : { x: LOCH.x + schief.x, z: bis > 9 ? LOCH.z + 7 : LOCH.z - 1 };
  const soll = Math.atan2(ziel.x - f.x, ziel.z - f.z), weg = Math.atan2(Math.sin(soll - f.winkel), Math.cos(soll - f.winkel));
  // Wie hoch es dort noch wäre, wenn es so weitergleitet.
  const weit = Math.max(0, bis), dort = f.y + FLUG.mitte - weit * Math.tan(FLUG.gleitet) * 1.05, daneben = dort - (LOCH.y + schief.z);
  return laenge(klemme(-weg * 2.4, -1, 1), bis < 1 ? 0 : klemme(daneben * 0.5, -0.12, 0.7));
}

/** Was er in diesem Takt mit Stick und Knopf tut. */
export function luftstick(f: Lauffigur, weg: Luftweg, hand: Fliegerhand, koennen: Koennen, zufall: () => number): Stick {
  if (weg.art === 'zielt') return zielen(weg, hand, koennen, zufall);
  if (weg.art === 'seil') return hangeln(weg, hand, koennen, zufall);
  if (weg.seit < 0.1) hand.schief = { x: (zufall() * 2 - 1) * koennen.schief * 2.2, z: (zufall() * 2 - 1) * koennen.schief * 1.6 };
  return flugstick(f, weg, hand.schief);
}

/** So lange (s) geht er beim Warten in eine Richtung, und so weit (m). */
const AUF_UND_AB = { dauer: 2.2, weit: 1.4 } as const;
/** So lange (s) wartet er oben, ob einer unten den Kaugummi wegschießt. */
const GUMMIGEDULD = 6;
/** Oben auf dem Brett: `null`, wenn er dort nicht steht. `ein`: Er drückt den Knopf. Ist das Loch noch nicht da, geht er `geduld` Sekunden lang auf und ab und fliegt dann trotzdem; ist es verstopft, tut er das bald: Unten steht die Kanone. */
export function aufDemBrett(f: Lauffigur, stand: Fliegerstand, hand: Fliegerhand, zeit: number, geduld: number): (Stick & { ein: boolean }) | null {
  if (!f.amBoden || brettUnter(f) !== 0) { hand.obenSeit = null; return null; }
  hand.obenSeit ??= zeit;
  // Neben dem Flugzeug, nicht darin, und weg von der Kante.
  const lang = zeit - hand.obenSeit, los = flugzeugDa(stand, zeit) && (lochFrei(stand) || lang > (stand.gummi === null ? geduld : GUMMIGEDULD)), ab = !los && Math.floor(lang / AUF_UND_AB.dauer) % 2 === 1 ? AUF_UND_AB.weit : 0;
  const neben = richtungIn({ x: -0.6, z: -0.95 - ab }), dx = FLUGZEUGPLATZ.x + neben.x - f.x, dz = FLUGZEUGPLATZ.z + neben.z - f.z, l = Math.hypot(dx, dz);
  return l > 0.2 ? { ...laenge(dx * 2, dz * 2), ein: false } : { ...ruhig, ein: los };
}
