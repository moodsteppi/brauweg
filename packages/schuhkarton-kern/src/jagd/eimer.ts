/**
 * Der große Farbeimer auf dem Brett in der Garage (eimerplatz.ts): Wer dahintersteht, kippt ihn hinunter. Er knallt neben der Alientreppe auf, und die Farbe spritzt durch die halbe Garage.
 *
 * Das gibt Durcheinander, sonst nichts: Kaputt geht dabei nichts, aber jedes Alien hört den Knall und aus welcher Richtung er kam (krach.ts). Trifft er eine Hand, lässt sie alles los, was sie
 * gerade hält, ist kurz benommen, und ihrem Alien klebt Farbe am Rand der Augen. Trifft er einen Menschen, haut es den um, und er ist eine Weile bunt. Die Farbe bleibt liegen: Wer hindurchläuft, rutscht
 * und hinterlässt danach bunte Tritte (spuren.ts). Ist sie trocken, zieht die Seilwinde den nächsten Eimer hinauf.
 *
 * Aktionen: { art: 'tun' } auf dem Platz dahinter, wenn einer dasteht. Ab da ist die Figur `sabotiert`, wird an den Eimer geführt und schaut ihm danach kurz hinterher; wird sie gepackt oder umgeworfen, ehe er kippt, war nichts.
 * Schreibt: welt.eimer, von den Menschen Ort, Blick, Zustand, glatt, farbe, buntBis und lautBis, von einem getroffenen Alien, was es in der Hand hat, seine Pausen und bekleckst.
 * Meldet: eimerKippt, eimerKnallt, laerm, eimerWinde. Gewürfelt wird nur im Krach. Zahlen: FARBEIMER in werte.ts.
 */
import { freieSicht } from './arena.js';
import { pause } from './alien-hand.js';
import { stelleAb } from './dinge.js';
import { lassFlitzer } from './flitzer.js';
import { EIMER, EIMERBRETT, EIMERBRETT_MASS, EIMERKNALL, HAKENUM, HEBTUM, KIPPPLATZ, KIPPPLATZ_MASS, KNALLUM, LOSUM, SCHAUTUM, eimerfarbe, eimerWieder, inFarbe } from './eimerplatz.js';
import { ortIn } from './garagenplan.js';
import { laermt } from './krach.js';
import { laesstSichUmwerfen } from './schlag.js';
import { istWeg } from './sicht.js';
import { vorEimer } from './tun.js';
import type { Aktion, Alien, EimerStand, Kontext, Mensch, MenschId, RegelteilFabrik } from './typen.js';
import { lassWaffe } from './waffen.js';
import { alsAlien, menschAnSitz, menschVon, wirfUm } from './welt.js';
import { FARBEIMER } from './werte.js';

/** Zeiten laufen in Takten auf; ohne den Spielraum käme mancher Wechsel einen Takt zu spät. */
const EPS = 1e-6;

/** Um diese Zeit steht der nächste bereit; null: jetzt schon. Für den Knopf, der bis dahin herunterzählt. */
export const eimerPause = (stand: EimerStand, zeit: number): number | null => { const um = eimerWieder(stand); return um !== null && um > zeit ? um : null; };

/** Führt ihn hinter den Eimer, danach stemmt er sich mit ihm nach vorn, und ist der über die Kante, tritt er selbst dorthin und schaut hinunter. */
function fuehre(f: Mensch, seit: number, dt: number): void {
  const vor = Math.max(0, seit - FARBEIMER.hin) / FARBEIMER.kippt, da = seit < LOSUM ? FARBEIMER.hin : LOSUM + 0.4, ziel = { ...KIPPPLATZ, ...ortIn({ x: KIPPPLATZ_MASS.x, z: seit < LOSUM ? KIPPPLATZ_MASS.z + 0.3 * Math.min(1, vor * 2) : EIMERBRETT_MASS.vorn - 0.45 }) };
  const anteil = Math.min(1, dt / (Math.max(0, da - seit) + dt)), dreh = ziel.winkel - f.winkel;
  f.x += (ziel.x - f.x) * anteil;
  f.y = ziel.y;
  f.z += (ziel.z - f.z) * anteil;
  f.winkel += Math.atan2(Math.sin(dreh), Math.cos(dreh)) * anteil;
  f.absprungY = f.kanteBis = f.y;
}

/** Sie lässt los, was sie hält, und einen Augenblick geht nichts. `welt.alien` ist dieses. */
function treffeHand(k: Kontext, a: Alien, farbe: number): void {
  const { welt } = k;
  Object.assign(a, { griff: null, ablage: null, anlauf: null, schlag: null });
  stelleAb(k);
  lassFlitzer(k);
  if (a.waffe) lassWaffe(k);
  // Wen sie trug, der fällt herunter: Das meldet fangen.ts.
  a.traegt = null;
  a.griffPause = Math.max(a.griffPause, pause(welt, FARBEIMER.benommen));
  a.schlagPause = Math.max(a.schlagPause, FARBEIMER.benommen);
  a.fehlgriffBis = Math.max(a.fehlgriffBis, welt.zeit + FARBEIMER.benommen);
  a.bekleckst = { seit: welt.zeit, farbe };
}

function knallt(k: Kontext, wer: MenschId | null): void {
  const { welt } = k, farbe = eimerfarbe(welt.eimer.mal - 1), ort = { ...EIMERKNALL, y: 0 }, menschen: MenschId[] = [];
  const weit = (p: { x: number; z: number }): number => Math.hypot(p.x - ort.x, p.z - ort.z);
  let hand = false;
  for (const a of welt.aliens) {
    if (istWeg({ alien: a }) || weit(a.hand) > FARBEIMER.hand + EPS || !freieSicht(ort, a.hand)) continue;
    alsAlien(welt, a, () => treffeHand(k, a, farbe));
    hand = true;
  }
  for (const f of welt.menschen) {
    if (!laesstSichUmwerfen(welt, f) || f.y > FARBEIMER.hoch || weit(f) > FARBEIMER.mensch + EPS) continue;
    wirfUm(f, ort, 1 - weit(f) / (2 * FARBEIMER.mensch));
    Object.assign(f, { farbe, buntBis: welt.zeit + FARBEIMER.bunt, farbtritte: FARBEIMER.tritte });
    menschen.push(f.id);
  }
  k.melde({ art: 'eimerKnallt', mensch: wer, farbe, hand, menschen, ...ort });
  laermt(k, ort);
}

export const eimer: RegelteilFabrik = () => {
  /** Wer ihn anstieß, und ob er noch dabeisteht. */
  let wer: MenschId | null = null, dabei = false;

  function weiter(k: Kontext, dt: number): void {
    const { welt } = k, e = welt.eimer, seit = welt.zeit - e.seit! + EPS;
    if (dabei && seit >= LOSUM) {
      // Über die Kante ist er: Jetzt hält ihn nichts mehr auf, auch nicht, wenn die Hand den holt, der ihm nachschaut.
      const f = menschVon(welt, wer!);
      dabei = f?.zustand === 'sabotiert' && seit < SCHAUTUM;
      if (f && dabei) fuehre(f, seit, dt); else if (f?.zustand === 'sabotiert') f.zustand = 'steht';
    }
    if (e.lage === 'kippt') {
      if (seit < LOSUM) {
        const f = wer === null ? undefined : menschVon(welt, wer);
        // Gepackt oder umgeworfen, ehe er über die Kante ging: Er wackelt nur und bleibt stehen.
        if (f?.zustand !== 'sabotiert') { welt.eimer = { lage: 'steht', seit: null, mal: e.mal - 1 }; dabei = false; return; }
        fuehre(f, seit, dt);
        return;
      }
      if (seit < KNALLUM) return;
      e.lage = 'liegt';
      knallt(k, wer);
      return;
    }
    if (e.lage === 'liegt') {
      if (seit < HEBTUM) return;
      e.lage = 'winde';
      return;
    }
    if (seit < FARBEIMER.pause) return;
    e.lage = 'steht';
    k.melde({ art: 'eimerWinde', oben: true, x: EIMER.x, y: EIMERBRETT.y, z: EIMER.z });
  }

  return {
    name: 'eimer',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, { eimer: e, zeit } = welt;
      if (e.lage !== 'steht') {
        // Kurz bevor sich der Haken senkt, hört man die Winde anlaufen.
        const vorher = zeit - dt - e.seit! + EPS;
        weiter(k, dt);
        if (e.lage === 'liegt' && vorher < HAKENUM && zeit - e.seit! + EPS >= HAKENUM) k.melde({ art: 'eimerWinde', oben: false, x: EIMERKNALL.x, y: EIMERBRETT.y, z: EIMERKNALL.z });
      }
      for (const f of welt.menschen) if (f.ort === 'haus' && f.amBoden && !f.fahrt && !f.gang && inFarbe(f, welt.eimer, zeit) !== null) f.glatt = FARBEIMER.glatt;
      for (const a of welt.aliens) if (a.bekleckst && zeit - a.bekleckst.seit >= FARBEIMER.geblendet) a.bekleckst = null;
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const { welt } = k, f = menschAnSitz(welt, sitz);
      if (aktion.art !== 'tun' || !f || !vorEimer(f) || welt.eimer.lage !== 'steht') return false;
      welt.eimer = { lage: 'kippt', seit: welt.zeit, mal: welt.eimer.mal + 1 };
      wer = f.id; dabei = true;
      Object.assign(f, { zustand: 'sabotiert', tempo: 0, vx: 0, vz: 0, vy: 0, sprungWunsch: 0 });
      f.lautBis = Math.max(f.lautBis, welt.zeit + FARBEIMER.laut);
      k.melde({ art: 'eimerKippt', mensch: f.id, x: f.x, y: f.y, z: f.z });
      return true;
    },
    // Wie es um ihn steht, sagt Sicht.eimer, für alle gleich.
    sicht: () => null,
  };
};
