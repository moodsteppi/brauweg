/**
 * Was in Tropfstadt gilt: wie lange die Käfer einen Gast dulden, und der eine Handel, den sie je Runde anbieten.
 *
 * Unten kann das Alien niemanden packen. Damit sich dort niemand die ganze Runde versteckt, werden die Käfer ungeduldig: Erst tuscheln sie, und wer dann nicht geht,
 * für den läuten sie die Glocke, wieder und wieder. Das Alien hört sie als Krach (krach.ts) und weiß dann, bei welchem Loch es warten muss.
 *
 * Der Handel: Irgendwo in der Stadt liegt etwas Glänzendes. Wer darüberläuft, hat es; wer damit vor den Laden tritt, der es haben will, bekommt dafür verraten, wo ein
 * Werkzeug liegt, das noch niemand gesehen hat. Beides geht ohne Knopf und zeigt sich auf der Karte, die es schon gibt.
 *
 * Keine Aktionen. Schreibt: werkzeuge und durchgaenge (beim Handel). Meldet: stadt, werkzeugGesehen, laerm.
 */
import { AUSGAENGE } from './arena.js';
import { laermt } from './krach.js';
import { BAUPLAETZE, FUNDORTE, STADTEINGANG, imStadt, oertlich, stadtplan, wasserdruck, type Ladenart } from './stadt.js';
import { ausgangZu } from './tun.js';
import type { Json, Kontext, Mensch, MenschId, Punkt3, RegelteilFabrik, Sicht, Teilsicht } from './typen.js';

export const STADTWERTE = {
  /** Sekunden, bis sie läuten, und so viele davor fangen sie an zu tuscheln. */
  geduld: 40, vorher: 12,
  /** So oft läuten sie dann wieder. */
  wieder: 7,
  /** Draußen vergessen sie einen so viel schneller, als sie ungeduldig werden. Kurz den Kopf hinausstecken hilft also nicht. */
  vergessen: 1.5,
  /** So nah muss man dem Fund kommen und dem Händler. */
  greifen: 0.7, handeln: 1.15,
} as const;

/** Was glänzt, und wer es haben will. Die Kartenlegerin lässt sich bezahlen. */
export type Fundart = 'knopf' | 'murmel' | 'muenze';
export const HAENDLER: Readonly<Record<Fundart, Ladenart>> = { knopf: 'knoepfe', murmel: 'murmeln', muenze: 'karten' };
const FUNDARTEN: readonly Fundart[] = ['knopf', 'murmel', 'muenze'];
/** `mensch`: Der hat es. `fertig`: Es ist getauscht. */
export interface Fund { art: Fundart; ort: number; mensch: MenschId | null; fertig: boolean }
/** Was alle Menschen über die Stadt wissen. `unruhe`: je Gast, wie lange er schon da ist, 0 bis 1; ab 1 läuten sie. */
export interface Stadtlage { wurf: number; druck: number; fund: Fund | null; unruhe: Readonly<Record<string, number>> }
/** Ab hier tuscheln sie. */
export const TUSCHELN = 1 - STADTWERTE.vorher / STADTWERTE.geduld;

/** Liest sie wieder aus der Sicht; null auf der Seite des Alien und vor dem ersten Takt. */
export function stadtAus({ zusatz }: Pick<Sicht, 'zusatz'>): Stadtlage | null {
  const roh = zusatz.stadt as { wurf?: unknown } | undefined;
  return typeof roh?.wurf === 'number' ? (roh as unknown as Stadtlage) : null;
}
/** Vor diesen Theken nimmt es jemand, örtlich. */
export const abnehmer = (wurf: number, art: Fundart): readonly Punkt3[] => {
  const plan = stadtplan(wurf);
  return BAUPLAETZE.flatMap((p) => (plan[p.nr]!.laden !== HAENDLER[art] ? [] : [p.theke ? { x: p.theke.x, y: p.y0, z: p.theke.z } : { x: p.x, y: p.y0, z: p.z }]));
};
const nah = (f: Mensch, o: Punkt3, weit: number): boolean => { const p = oertlich(f); return imStadt(f.y) && !f.gang && Math.hypot(p.x - o.x, p.z - o.z) <= weit && Math.abs(p.y - o.y) < 0.9; };

export const stadt: RegelteilFabrik = () => {
  const da = new Map<MenschId, { zeit: number; getuschelt: boolean; naechstes: number }>();
  let wurf = 0, fund: Fund | null = null;

  /** Das Werkzeug, das noch niemand kennt; sonst ein Ausgang, den noch niemand gesehen hat. */
  function verrate(k: Kontext, f: Mensch): void {
    const w = k.welt.werkzeuge.find((x) => !x.gesehen && !x.da);
    if (w) {
      w.gesehen = true;
      k.welt.durchgaenge[ausgangZu(w.art)]!.entdeckt = true;
      k.melde({ art: 'werkzeugGesehen', mensch: f.id, werkzeug: w.art, x: w.x, y: w.y, z: w.z });
      return;
    }
    const d = AUSGAENGE.find((x) => !k.welt.durchgaenge[x.nr]!.entdeckt);
    if (!d) return;
    k.welt.durchgaenge[d.nr]!.entdeckt = true;
    k.melde({ art: 'entdeckt', mensch: f.id, durchgang: d.nr, moeglich: k.welt.durchgaenge[d.nr]!.zustand !== 'zu', ...d.a });
  }

  function handel(k: Kontext, menschen: readonly Mensch[]): void {
    if (!fund || fund.fertig) return;
    const hat = menschen.find((f) => f.id === fund!.mensch);
    // Wer damit entkommt, hat ihn im Laufen verloren: Er liegt wieder da.
    if (fund.mensch !== null && (!hat || hat.ort !== 'haus')) { fund.mensch = null; return; }
    if (!hat) {
      const f = menschen.find((x) => nah(x, FUNDORTE[fund!.ort]!, STADTWERTE.greifen));
      if (f) { fund.mensch = f.id; k.melde({ art: 'stadt', was: 'gefunden', mensch: f.id, x: f.x, y: f.y, z: f.z }); }
    } else if (abnehmer(wurf, fund.art).some((o) => nah(hat, o, STADTWERTE.handeln))) {
      fund.fertig = true;
      k.melde({ art: 'stadt', was: 'getauscht', mensch: hat.id, x: hat.x, y: hat.y, z: hat.z });
      verrate(k, hat);
    }
  }

  return {
    name: 'stadt',
    start({ zufall }: Kontext): void {
      wurf = Math.floor(zufall() * 2 ** 31);
      fund = { art: FUNDARTEN[Math.floor(zufall() * FUNDARTEN.length)]!, ort: Math.floor(zufall() * FUNDORTE.length), mensch: null, fertig: false };
    },
    schritt(k: Kontext, dt: number): void {
      for (const f of k.welt.menschen) {
        const drin = f.ort === 'haus' && imStadt(f.y);
        let g = da.get(f.id);
        if (!g) { if (!drin) continue; da.set(f.id, g = { zeit: 0, getuschelt: false, naechstes: STADTWERTE.geduld }); }
        g.zeit = drin ? g.zeit + dt : g.zeit - dt * STADTWERTE.vergessen;
        if (g.zeit <= 0) { da.delete(f.id); continue; }
        if (!drin) { g.zeit = Math.min(g.zeit, STADTWERTE.geduld); g.naechstes = STADTWERTE.geduld; g.getuschelt &&= g.zeit >= STADTWERTE.geduld - STADTWERTE.vorher; continue; }
        const melde = (was: 'warnt' | 'laeutet'): void => k.melde({ art: 'stadt', was, mensch: f.id, x: f.x, y: f.y, z: f.z });
        if (!g.getuschelt && g.zeit >= STADTWERTE.geduld - STADTWERTE.vorher) { g.getuschelt = true; melde('warnt'); }
        if (g.zeit < g.naechstes) continue;
        g.naechstes = g.zeit + STADTWERTE.wieder;
        melde('laeutet');
        laermt(k, STADTEINGANG);
      }
      handel(k, k.welt.menschen);
    },
    handeln: () => false,
    sicht({ welt }: Kontext): Teilsicht {
      const unruhe: { [id: string]: Json } = {};
      for (const [id, g] of da) unruhe[id] = Math.round(Math.min(1, g.zeit / STADTWERTE.geduld) * 100) / 100;
      return { nurMenschen: { wurf, druck: wasserdruck(welt), fund: fund && { ...fund }, unruhe } };
    },
  };
};
