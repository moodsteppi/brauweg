import type { HakenAufgabe, KnackZug, Stelle } from '../typen.js';
import { KNACK, TERRARIUMFELD } from '../werte.js';
import { aufBahn } from './draht.js';
import type { Knackspiel } from './index.js';
import { greift, NIE, rechne } from './laufend.js';

const { haken: Z } = KNACK;
const DT = 1 / Z.jeSekunde;
/** So viel Platz hat die Mitte vom Stift zu beiden Seiten. */
const LUFT = Z.rinne / 2 - Z.stift;
const ganz = (bahn: readonly Stelle[]): number => bahn.reduce((s, p, i) => (i === 0 ? 0 : s + Math.hypot(p[0] - bahn[i - 1]![0], p[1] - bahn[i - 1]![1])), 0);
const geschafft = (a: HakenAufgabe): boolean => a.weit >= 1;
/** Nach einem Fehler hängt er wieder an der letzten Ecke, an der er schon vorbei war. */
function zurueck(a: HakenAufgabe): void {
  const lang = ganz(a.bahn) - Z.ziel, war = a.weit * lang;
  let ecke = 0, bis = 0;
  for (let i = 1, l = 0; i < a.bahn.length; i++) { l += Math.hypot(a.bahn[i]![0] - a.bahn[i - 1]![0], a.bahn[i]![1] - a.bahn[i - 1]![1]); if (l <= war) { ecke = i; bis = l; } }
  a.ort = [...a.bahn[ecke]!]; a.ziel = [...a.bahn[ecke]!]; a.schwung = [0, 0]; a.weit = bis / lang;
}

/** Der Haken hängt am Finger wie an einem Gummi: Er kommt nach, schwingt ein wenig über das Ziel hinaus und pendelt aus. Dazu schwingt er immer ein wenig hin und her. */
function schritt(a: HakenAufgabe): boolean {
  const pendelt = Z.pendelt.weit * Math.sin(2 * Math.PI * Z.pendelt.jeSekunde * a.schritt * DT);
  for (const i of [0, 1] as const) {
    a.schwung[i] += (Z.zieht * (a.ziel[i] + (i === 0 ? pendelt : 0) - a.ort[i]) - Z.bremst * a.schwung[i]) * DT;
    a.ort[i] += a.schwung[i] * DT;
  }
  const { daneben, entlang } = aufBahn(a.bahn, a.ort);
  if (daneben > LUFT) return false;
  a.weit = Math.max(a.weit, Math.min(1, entlang / (ganz(a.bahn) - Z.ziel)));
  return true;
}
const bis = (a: HakenAufgabe, zeit: number): ReturnType<typeof rechne> => rechne(a, zeit, DT, geschafft, schritt, zurueck);

export const haken: Knackspiel<HakenAufgabe, Extract<KnackZug, { spiel: 'haken' }>> = {
  neu(zufall) {
    const streut = (v: number, s: number): number => Math.round(v + (zufall() * 2 - 1) * s), kopf = zufall() < 0.5;
    // Immer abwechselnd hinauf und hinunter, mit rechten Ecken. Ob es zuerst hinauf- oder hinuntergeht, ist gelost.
    const spalten = Z.spalten.map((x) => streut(x, Z.streut.x)), reihen = Z.reihen.map((y) => streut(y, Z.streut.y)).map((y) => (kopf ? TERRARIUMFELD.h - y : y));
    const bahn = spalten.flatMap((x, i): Stelle[] => [[x, reihen[i]!], [x, reihen[i + 1]!]]);
    return { art: 'haken', ab: null, schritt: 0, patzerUm: NIE, bahn, ort: [...bahn[0]!], schwung: [0, 0], ziel: [...bahn[0]!], weit: 0 };
  },
  zug(a, { ziel }, um) {
    const urteil = bis(a, um);
    if (urteil !== 'nichts') return urteil;
    if (a.ab === null) { if (!greift(a, um)) return 'nichts'; a.ab = um; }
    const anders = a.ziel[0] !== ziel[0] || a.ziel[1] !== ziel[1];
    a.ziel = [...ziel];
    return anders ? 'weiter' : 'nichts';
  },
  schritt: bis,
  anteil: (a) => a.weit,
};
