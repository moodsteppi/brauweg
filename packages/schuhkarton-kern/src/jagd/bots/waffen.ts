/**
 * Was der Alien-Bot mit den Waffen anfängt (../waffen.ts): wann er eine holt, wie er sie hinträgt, und wie er damit zumacht.
 *
 * Ob er sich um einen offenen Ausgang kümmert, entscheidet er einmal, wenn dessen Waffe auftaucht: nach seiner Stärke und nach seinem Wesen (wesen.ts). Los geht er nur, solange noch jemand im Haus ist, niemand in seiner Nähe herumläuft
 *   und sie nicht am anderen Ende liegt. Läuft ihm unterwegs einer vor die Hand, legt er sie weg und greift zu; danach darf er sie wieder holen.
 */
import { MITTE, entfernt, type Feldort } from '../spiele/waffen/gemeinsam.js';
import { drift, sporenziel } from '../spiele/waffen/algen.js';
import { lueckenort } from '../spiele/waffen/biber.js';
import { oesenort, oeseNach } from '../spiele/waffen/faden.js';
import { DORNENTEILE, dornenstand, samenort } from '../spiele/waffen/dornen.js';
import { eisfeld } from '../spiele/waffen/frost.js';
import { eichtakt, guckt, harzstelle } from '../spiele/waffen/harz.js';
import { kommtRecht } from '../spiele/waffen/harpune.js';
import { blasdauer, blase } from '../spiele/waffen/kaugummi.js';
import { eckenort } from '../spiele/waffen/nagler.js';
import { hakenort, vorhalt } from '../spiele/waffen/netz.js';
import { klafft } from '../spiele/waffen/schaum.js';
import { nahthoehe } from '../spiele/waffen/schweiss.js';
import { pendel } from '../spiele/waffen/magnet.js';
import { strom } from '../spiele/waffen/pfropfen.js';
import { brockenort } from '../spiele/waffen/schwerkraft.js';
import { STATIONEN, drinnen, klemme } from '../arena.js';
import { vorOffenem } from '../tun.js';
import type { BotKontext, MenschSicht, Punkt, Sicht, Waffenaufgabe, Waffenzug, WaffeStand } from '../typen.js';
import { DT, SPIEL, istWaffenspiel } from '../werte.js';
import { pflichtVon, weit, type Spielblick } from './gemeinsam.js';
import { BLICK, WAFFENBOT, WESEN, type Spanne, type Staerke } from './werte.js';
import type { AlienWesen } from './wesen.js';

export const istWaffenaufgabe = (a: Spielblick): a is Waffenaufgabe => istWaffenspiel(a.art);
export const waffendauer = (staerke: Staerke): Spanne => WAFFENBOT.spiel[staerke];

/** Wie viele gute Züge das Spiel braucht und wie viele schon getan sind. */
export function waffenstand(a: Waffenaufgabe): { getan: number; von: number } {
  const summe = (n: readonly number[]): number => n.reduce((x, y) => x + y, 0);
  switch (a.art) {
    case 'magnet': return { getan: a.treffer, von: a.platten.length };
    case 'frost': return { getan: a.eis.filter((e) => e !== null).length, von: a.eis.length };
    case 'nagler': return { getan: a.drin, von: a.reihe.length };
    case 'schweiss': return { getan: Math.floor(a.weit * 4), von: 4 };
    case 'schaum': return { getan: summe(a.voll), von: summe(a.loecher.map((l) => l.gross)) };
    case 'netz': return { getan: a.fest, von: a.reihe.length };
    case 'pfropfen': return { getan: a.drin, von: SPIEL.pfropfen.anzahl };
    case 'schwerkraft': return { getan: a.weg.filter(Boolean).length, von: a.weg.length };
    case 'harpune': return { getan: a.fest, von: a.stellen.length };
    case 'kaugummi': return { getan: a.voll.filter(Boolean).length, von: a.voll.length };
    case 'harz': return { getan: a.drin, von: a.reihe.length };
    case 'dornen': return { getan: Math.min(dornenstand(a), DORNENTEILE), von: DORNENTEILE };
    case 'biber': return { getan: a.fest, von: a.reihen.length };
    case 'faden': return { getan: a.naht, von: SPIEL.faden.oesen };
    case 'algen': return { getan: a.zu.filter(Boolean).length, von: a.zu.length };
  }
}

/** Der Zug, der jetzt dran ist, oder null: nach demselben Plan wie bei den Pannen. Es zielt, wie jeder zielt, ein bisschen daneben, und beim Patzen deutlich. */
export function zugMitWaffe(a: Waffenaufgabe, sp: { ab: number; dauer: number; zuletzt: number }, zeit: number, patzt: boolean, zufall: () => number): Waffenzug | null {
  const { getan, von } = waffenstand(a), faellig = sp.ab + (sp.dauer * (getan + 1)) / von, dran = zeit >= faellig && zeit - sp.zuletzt >= 0.35;
  const auf = (p: Feldort, trifft: number): Waffenzug => {
    const w = zufall() * 2 * Math.PI, r = trifft * (patzt ? 1.8 : 0.7 * zufall());
    return { spiel: a.art, x: klemme(p.x + Math.cos(w) * r, 0, 1), y: klemme(p.y + Math.sin(w) * r, 0, 1), um: zeit };
  };
  // Alles ist getroffen, nur der letzte Schuss ist noch unterwegs: Ein nächstes Ziel gibt es nicht. Der letzte Brocken in der Hand will aber noch hinein.
  if (getan >= von && !(a.art === 'schwerkraft' && a.haelt)) return null;
  switch (a.art) {
    case 'magnet': return dran ? auf({ x: 0.5 - pendel(a, zeit) + (patzt ? 2 * SPIEL.magnet.trifft : 0), y: 0.5 }, SPIEL.magnet.trifft) : null;
    case 'frost': {
      // Immer zum nächsten Fleck, der noch frei ist, Reihe für Reihe.
      const von = a.strahl ?? { x: 0, y: 0 }, ziel = a.eis.flatMap((e, nr) => (e === null ? [eisfeld(nr)] : [])).sort((p, q) => Math.abs(p.y - von.y) * 2 + Math.abs(p.x - von.x) - Math.abs(q.y - von.y) * 2 - Math.abs(q.x - von.x))[0];
      if (!ziel) return null;
      const weg = entfernt(von, ziel), f = a.strahl && weg > 0 ? Math.min(1, ((WAFFENBOT.bahn / sp.dauer) * DT * BLICK.alien) / weg) : 1;
      return { spiel: 'frost', x: von.x + (ziel.x - von.x) * f, y: von.y + (ziel.y - von.y) * f, um: zeit };
    }
    case 'nagler': return dran ? auf(eckenort(a, a.reihe[a.drin]!, zeit), SPIEL.nagler.trifft) : null;
    case 'schweiss': {
      // Ist es dem Plan voraus, war es eben neben der Naht.
      const voraus = a.weit > (zeit - sp.ab) / sp.dauer, daneben = patzt ? SPIEL.schweiss.daneben * 1.3 : voraus ? SPIEL.schweiss.trifft * 1.4 : 0;
      return { spiel: 'schweiss', x: a.weit, y: klemme(nahthoehe(a, a.weit) + (nahthoehe(a, a.weit) > 0.5 ? -daneben : daneben), 0, 1), um: zeit };
    }
    case 'schaum': {
      const nr = a.loecher.findIndex((_, i) => klafft(a, i, zeit));
      return dran && nr >= 0 ? auf(a.loecher[nr]!, SPIEL.schaum.trifft) : null;
    }
    case 'netz': return dran ? auf(vorhalt(a, hakenort(a.reihe[a.fest]!)), SPIEL.netz.trifft) : null;
    case 'pfropfen': {
      const { x, y } = strom(a, zeit);
      return dran ? auf(patzt ? { x: MITTE.x + x, y: MITTE.y + y } : { x: MITTE.x - x, y: MITTE.y - y }, SPIEL.pfropfen.trifft) : null;
    }
    case 'schwerkraft': {
      if (a.haelt) return zeit >= Math.max(faellig, a.haelt.um + WAFFENBOT.haelt) ? { spiel: 'schwerkraft', ...MITTE, um: zeit } : null;
      if (zeit < faellig - WAFFENBOT.haelt || zeit - sp.zuletzt < 0.35) return null;
      const nr = a.weg.indexOf(false);
      return nr < 0 ? null : auf(brockenort(a, nr, zeit), SPIEL.schwerkraft.greift);
    }
    // Es wartet, bis das Eichhörnchen drinnen ist, und nicht erst im letzten Augenblick. Beim Patzen nicht.
    case 'harz': return dran && (patzt ? guckt(a, zeit) : !guckt(a, zeit) && eichtakt(a, zeit) < 0.9) ? auf(harzstelle(a.reihe[a.drin]!), patzt ? SPIEL.harz.trifft / 2 : SPIEL.harz.trifft) : null;
    case 'dornen': return zeit >= sp.ab && zeit - sp.zuletzt >= Math.max(0.35, sp.dauer / WAFFENBOT.samen) ? { spiel: 'dornen', ...(patzt ? a.glut[0]! && { x: a.glut[0]!.x, y: a.glut[0]!.y } : samenort(a)), um: zeit } : null;
    // Beim Patzen zielt es auf die Öse, wo sie eben noch war.
    case 'faden': return dran ? auf(oesenort(a, oeseNach(a.naht), patzt ? zeit - SPIEL.faden.flug : zeit + SPIEL.faden.flug), SPIEL.faden.trifft) : null;
    case 'biber': return dran ? auf(lueckenort(a, a.fest, zeit + (patzt ? -SPIEL.biber.flug : SPIEL.biber.flug)), SPIEL.biber.trifft) : null;
    // Beim Patzen vergisst es den Sog.
    // Beim Patzen hat es die Strömung vergessen und zielt tief.
    case 'algen': { const p = dran ? sporenziel(a, zeit) : null; return p && auf(patzt ? { x: p.x + 2 * drift(a, zeit + SPIEL.algen.flug), y: p.y + 2 * SPIEL.algen.trifft } : p, patzt ? SPIEL.algen.trifft / 2 : SPIEL.algen.trifft); }
    // Beim Patzen schießt es, wenn der Deckel noch steigt.
    case 'harpune': return dran && kommtRecht(a, zeit) !== patzt ? auf(a.stellen[a.fest]!, patzt ? SPIEL.harpune.trifft / 2 : SPIEL.harpune.trifft) : null;
    case 'kaugummi': {
      const loch = a.loecher[a.voll.indexOf(false)];
      if (!loch) return null;
      // Es fängt so früh an zu blasen, dass sie zur rechten Zeit groß genug ist. Beim Patzen hält es zu lange.
      if (a.seit === null) return zeit >= faellig - blasdauer(loch.r) && zeit - sp.zuletzt >= 0.35 ? { spiel: 'kaugummi', x: loch.x, y: loch.y, um: zeit } : null;
      return blase(a, zeit) >= loch.r + SPIEL.kaugummi.passt * (patzt ? 1.5 : -0.4) ? auf(loch, SPIEL.kaugummi.trifft / 2) : null;
    }
  }
}

/** Was er sich zu den Waffen merkt: je Ausgang, ob er sich darum kümmert. `gern` und `weit`: wie oft und wie weit er dafür läuft, beides nach seinem Wesen. */
export interface Waffenplan { lohnt: Map<number, boolean>; gern: number; weit: number }
export const neuerWaffenplan = ({ riegelt }: Pick<AlienWesen, 'riegelt'> = { riegelt: 0 }): Waffenplan => ({ lohnt: new Map(), gern: WESEN.riegelt ** riegelt, weit: WAFFENBOT.weit * WESEN.riegeltWeit ** riegelt });

/** Womit die Hand das tut: aus bots/alien.ts, damit es sich für beide gleich anfühlt. */
export interface Haende { fuehre: (p: Punkt) => void; greife: (p: Punkt) => void; frei: boolean }

/** Kümmert er sich gerade um einen offenen Ausgang? `f`: Wen er sonst jagen würde. Bei `true` ist der Takt vergeben. */
export function kuemmertSichUmWaffe(k: BotKontext, sitz: number, plan: Waffenplan, s: Sicht, f: MenschSicht | null, staerke: Staerke, h: Haende): boolean {
  const { hand, waffe } = s.alien, da = new Set(s.waffen.map((w) => w.durchgang));
  for (const nr of plan.lohnt.keys()) if (!da.has(nr)) plan.lohnt.delete(nr);
  for (const nr of da) if (!plan.lohnt.has(nr)) plan.lohnt.set(nr, k.zufall() < WAFFENBOT.nutzt[staerke] ** (1 / plan.gern));
  const nah = f !== null && weit(f, hand) < (drinnen(f) ? WAFFENBOT.laesst : WAFFENBOT.laesstDraussen);
  if (waffe) {
    // Liegt der Mensch näher, ist er mehr wert: Die Hand legt sie ab und greift gleich nach ihm.
    if (nah) { h.greife(f); return true; }
    const w = s.waffen.find((e) => e.art === waffe.art);
    if (!w) return false;
    if (vorOffenem({ hand, durchgaenge: s.durchgaenge, flieger: s.flieger }) === w.durchgang && k.handeln(sitz, { art: 'zumachen' })) return true;
    h.fuehre(STATIONEN[w.art]);
    return true;
  }
  if (f || !h.frei || !s.stand.some((x) => x.lage === 'haus' || x.lage === 'karton')) return false;
  const weg = (w: WaffeStand): number => weit(hand, w), andere = s.weitere.filter((a) => !pflichtVon(a) && !a.traegt && !a.waffe);
  const ziel = s.waffen.filter((w) => w.lage === 'liegt' && plan.lohnt.get(w.durchgang) && weg(w) < plan.weit && !andere.some((a) => weit(a.hand, w) < weg(w))).sort((a, b) => weg(a) - weg(b))[0];
  if (!ziel) return false;
  if (weg(ziel) > 0.6) h.fuehre(ziel); else h.greife(ziel);
  return true;
}
