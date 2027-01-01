/**
 * Wie ein Bot reitet: hin zur Kreatur, auf ihr zum nächsten offenen Ausgang, durch den sie passt, und hinaus. Sein Wegenetz hilft ihm dabei nicht, das ist für Füße gemacht; er nimmt ihre Wege (KREATURNETZ) und das letzte
 * Stück geradeaus, denn hinauf und hinüber kommt sie überall. Ob er überhaupt will, sagt sein Wesen (`willReiten` in wesen.ts), Zahlen: VORHABEN.reiten.
 */
import { KREATURNETZ, freieSicht } from '../arena.js';
import { BADTUER, HEIZRAUM, HEIZTUER } from '../badezimmer.js';
import { LOCH } from '../fliegerplatz.js';
import { GARAGE, GARAGENTOR, INNEN, bereichBei, imSpinnentunnel } from '../grund.js';
import { weg } from '../kreaturwege.js';
import { RITTAUSGAENGE, rittOffen, vorRittausgang, type Rittausgang } from '../ritt.js';
import type { Lauffigur, Punkt, Sicht } from '../typen.js';
import { VORHABEN } from './werte.js';

const { punkte: PUNKTE } = KREATURNETZ;
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const TOR = (GARAGENTOR.von + GARAGENTOR.bis) / 2, BAD = (BADTUER.von + BADTUER.bis) / 2, HEIZUNG = (HEIZTUER.von + HEIZTUER.bis) / 2;
/** Von diesen Stellen aus geht es geradeaus auf die Öffnung zu. In der Reihenfolge von RITTAUSGAENGE. */
const ANLAUF: Readonly<Record<Rittausgang['art'], readonly Punkt[]>> = {
  fenster: [{ x: 61.8, z: 12.6 }], torloch: [{ x: INNEN.x1 - 1.5, z: TOR }, { x: GARAGE.x0 + 3, z: TOR }, { x: LOCH.x, z: LOCH.z + 4 }], mauerloch: [{ x: 14, z: 12 }], oberlicht: [{ x: 61.9, z: 5 }],
};
const naechste = (p: Punkt): number => PUNKTE.map((q, nr) => ({ nr, w: weit(p, q) + (freieSicht(p, q) ? 0 : 99) })).sort((a, b) => a.w - b.w)[0]!.nr;

/** Nur dann lohnt es sich für ihn, überhaupt aufzusteigen. */
export const rittLohnt = (s: Sicht): boolean => RITTAUSGAENGE.some((a) => rittOffen(a, s.durchgaenge, s.flieger));

export interface Rittplan { ziel: number; weg: Punkt[]; seit: number; /** So nah war er dem nächsten Punkt schon, und wann er das letzte Mal näher kam. */ nah: number; nahUm: number }
function plane(f: Punkt, s: Sicht, zeit: number): Rittplan | null {
  const wo = bereichBei(f), aus: Punkt[] = wo === 'garage' ? [{ x: GARAGE.x0 + 3, z: TOR }, { x: INNEN.x1 - 1.5, z: TOR }] : wo === 'bad' ? [{ x: BAD, z: HEIZRAUM.z0 + 1.5 }, { x: BAD, z: INNEN.z1 - 1.5 }] : wo === 'heizraum' && !imSpinnentunnel(f) ? [{ x: HEIZUNG, z: HEIZRAUM.z0 + 1.5 }, { x: HEIZUNG, z: INNEN.z1 - 1.5 }] : [], ab = aus.at(-1) ?? f;
  let beste: Rittplan | null = null, kurz = Infinity;
  for (const a of RITTAUSGAENGE) {
    if (!rittOffen(a, s.durchgaenge, s.flieger)) continue;
    const an = ANLAUF[a.art], von = naechste(ab), nach = naechste(an[0]!), strecke = wo === 'garage' && a.art === 'torloch' ? [an[2]!] : [...aus, PUNKTE[von]!, ...weg(von, nach).map((nr) => PUNKTE[nr]!), ...an], alle = [f, ...strecke];
    const lang = alle.slice(1).reduce((l, p, i) => l + weit(alle[i]!, p), 0);
    if (lang < kurz) { kurz = lang; beste = { ziel: a.nr, weg: [...strecke, a.ort], seit: zeit, nah: Infinity, nahUm: zeit }; }
  }
  return beste;
}

/** Was er in diesem Takt mit Stick und Knopf tut. `plan` merkt sich der Bot, solange er sitzt. */
export function reitstick(f: Lauffigur, s: Sicht, plan: Rittplan | null, zeit: number): { x: number; z: number; tun: boolean; plan: Rittplan | null } {
  const r = f.ritt!, still = { x: 0, z: 0, tun: false, plan };
  if (r.lage === 'steigt' || r.lage === 'hinaus') return still;
  plan ??= plane(f, s, zeit);
  // Nirgends geht es hinaus, oder er kommt seit einer Weile nicht voran: Dann steigt er lieber wieder ab.
  if (!plan || zeit - plan.nahUm > VORHABEN.reitetFest || zeit - plan.seit > VORHABEN.reitet) return r.lage === 'boden' ? { x: 0, z: 0, tun: f.tempo < 1, plan } : { x: r.nx, z: r.nz, tun: false, plan };
  const vor = vorRittausgang(f);
  if (vor && vor.nr === plan.ziel && rittOffen(vor, s.durchgaenge, s.flieger)) return { x: -vor.n.x, z: -vor.n.z, tun: false, plan };
  while (plan.weg.length > 1 && weit(f, plan.weg[0]!) < 1.1) { plan.weg.shift(); plan.nah = Infinity; }
  const ziel = plan.weg[0]!, l = weit(f, ziel) || 1;
  if (l < plan.nah - 0.5 || r.lage === 'wand') { plan.nah = Math.min(l, plan.nah); plan.nahUm = zeit; }
  return { x: (ziel.x - f.x) / l, z: (ziel.z - f.z) / l, tun: false, plan };
}
