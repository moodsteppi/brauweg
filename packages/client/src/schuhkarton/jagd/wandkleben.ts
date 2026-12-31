/** An der Wand kleben: was die Szene davon wissen muss. Die Regeln stehen in wandkleben.ts im Kern, das Bild in modelle/dellen.ts und wandkamera.ts. */
import type { EreignisSicht, Lauffigur, Sicht, Wandhalt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { klebelage } from '@brauweg/schuhkarton-kern/jagd/wandkleben';
import { WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../modelle/stil-haus';
import { insBild } from './ebene';
import type { Wirkungsmodell } from './modelle/wirkung';
import type { Wandlage } from './wandkamera';

/** So schnell (s) schießt für das Alien das Stück Wand hinter ihm hoch, und so lange braucht es hinunter, wenn er unten liegt. */
const HOCH = 0.12, HINUNTER = 0.35;
const klemme = (w: number): number => Math.max(0, Math.min(1, w));

/** Wer gerade an einer Wand hängt oder davon herunterkippt, und wie viel Wand dafür hinter ihm steht. Die eigene Figur kommt aus der Vorhersage. */
export function klebende({ menschen, ich }: Sicht, eigen: { gefuehrt: boolean; figur: Lauffigur } | null): { halt: Wandhalt; wand: number }[] {
  const liste: { halt: Wandhalt; wand: number }[] = [];
  for (const m of menschen) {
    const { klebt: halt, liegt } = eigen && !eigen.gefuehrt && m.id === ich.mensch ? eigen.figur : m;
    if (!halt || liegt === undefined) continue;
    const { seit } = klebelage(liegt), unten = seit - WURF.klebt - WURF.loest;
    if (unten < HINUNTER) liste.push({ halt, wand: klemme(0.3 + seit / HOCH) * klemme(1 - unten / HINUNTER) });
  }
  return liste;
}
export const wandlageVon = ({ x, y, z, klebt: halt, liegt }: Lauffigur): Wandlage | null => (halt ? { x, y, z, halt, liegt } : null);

const PUTZ = [FARBE.papier, FARBE.weiss, FARBE.creme] as const, PAPPE = [FARBE.pappeHell, FARBE.pappe] as const;
/** Beim Einschlag spritzt der Putz, beim Ablösen rieselt es noch einmal. Pappe staubt nur. */
export function zerbroeselt(wirkung: Pick<Wirkungsmodell, 'spritzt' | 'staub'>, e: Extract<EreignisSicht, { art: 'klebt' | 'pelltAb' }>): void {
  const ort = insBild({ x: e.x, y: e.y + 0.8, z: e.z }), hart = e.art === 'klebt';
  wirkung.spritzt(ort, { zahl: (hart ? 22 : 8) * (e.pappe ? 0.4 : 1), farben: e.pappe ? PAPPE : PUTZ, wucht: hart ? 0.6 : 0.2, gross: hart ? 0.17 : 0.1 });
  wirkung.staub(ort, hart ? 0.8 : 0.3, 0.5);
}
