/** Ein Klecks Wackelpudding, ein einziger Schnitt, zwei gleich schwere Hälften. Gerechnet wird die Fläche über das Vieleck, im Bild dieselbe. */
import type { Stelle } from '../typen.js';
import { KNACK } from '../werte.js';
import type { HalbierAufgabe, KnackZugMehr } from './aufgaben.js';
import type { Knackspiel } from './index.js';

const { halbieren: Z } = KNACK;
const EPS = 1e-6;

/** Fläche und Schwerpunkt. */
export function flaeche(ecken: readonly Stelle[]): { gross: number; mitte: Stelle } {
  let zwei = 0, x = 0, y = 0;
  ecken.forEach(([ax, ay], i) => { const [bx, by] = ecken[(i + 1) % ecken.length]!, k = ax * by - bx * ay; zwei += k; x += (ax + bx) * k; y += (ay + by) * k; });
  return { gross: Math.abs(zwei) / 2, mitte: zwei === 0 ? ecken[0] ?? [0, 0] : [x / (3 * zwei), y / (3 * zwei)] };
}
/** Was von dem Vieleck auf dieser Seite der Geraden liegt. Hat es Buchten, können es mehrere Stücke sein; sie hängen dann an der Schnittkante zusammen. */
function seite(ecken: readonly Stelle[], [ax, ay]: Stelle, [bx, by]: Stelle, vor: 1 | -1): Stelle[] {
  const weit = ([x, y]: Stelle): number => vor * ((bx - ax) * (y - ay) - (by - ay) * (x - ax)), aus: Stelle[] = [];
  ecken.forEach((p, i) => {
    const q = ecken[(i + 1) % ecken.length]!, dp = weit(p), dq = weit(q);
    if (dp >= 0) aus.push(p);
    if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) { const k = dp / (dp - dq); aus.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  });
  return aus;
}
export interface Haelften { links: Stelle[]; rechts: Stelle[]; /** Prozent auf der linken Schale, ganze Zahl: Was dasteht, ist auch, was zählt. */ prozent: number }
/** Schneidet entlang der ganzen Geraden. Auf die linke Schale kommt, was weiter links liegt. null: kein Schnitt, sondern vorbei oder nur getippt. */
export function halbiere(ecken: readonly Stelle[], [von, nach]: readonly [Stelle, Stelle]): Haelften | null {
  if (Math.hypot(nach[0] - von[0], nach[1] - von[1]) < Z.strich) return null;
  const a = seite(ecken, von, nach, 1), b = seite(ecken, von, nach, -1);
  if (a.length < 3 || b.length < 3) return null;
  const fa = flaeche(a), fb = flaeche(b), aLinks = fa.mitte[0] <= fb.mitte[0], prozent = Math.round((100 * (aLinks ? fa.gross : fb.gross)) / (fa.gross + fb.gross));
  return Math.min(prozent, 100 - prozent) < Z.rest ? null : { links: aLinks ? a : b, rechts: aLinks ? b : a, prozent };
}
export const gleichSchwer = (prozent: number): boolean => prozent >= Z.von && prozent <= Z.bis;

/** So viele Prozent liegt daneben, wer ihn einfach senkrecht in der Mitte seiner Breite teilt. */
export function schiefe(ecken: readonly Stelle[]): number {
  const xs = ecken.map(([x]) => x), m = (Math.min(...xs) + Math.max(...xs)) / 2;
  return Math.abs((halbiere(ecken, [[m, -500], [m, 500]])?.prozent ?? 100) - 50);
}
/** Ein runder Klecks mit ein paar weichen Beulen, auf seinen Platz gelegt und so groß, wie dort hinpasst. */
function klecks(zufall: () => number, beulen: number): Stelle[] {
  // Wenige langsame Wellen um den Rand: Er bleibt weich, und von der Mitte aus sieht man überall hin.
  const wellen = [1, 2, 3, 4].map((k) => ({ k, hoch: (beulen * (0.5 + zufall())) / (k === 1 ? 1 : k * 0.72), ab: zufall() * 2 * Math.PI })), breit = 1.35 + zufall() * 0.4;
  const roh = Array.from({ length: Z.ecken }, (_, i): Stelle => {
    const w = (2 * Math.PI * i) / Z.ecken, r = Math.max(0.36, 1 + wellen.reduce((s, { k, hoch, ab }) => s + hoch * Math.cos(k * w + ab), 0));
    return [r * Math.cos(w) * breit, r * Math.sin(w)];
  });
  const achse = (i: 0 | 1): [mitte: number, halb: number] => { const v = roh.map((p) => p[i]); return [(Math.min(...v) + Math.max(...v)) / 2, (Math.max(...v) - Math.min(...v)) / 2]; }, [mx, hx] = achse(0), [my, hy] = achse(1);
  const gross = Math.min(Z.halb[0] / hx, Z.halb[1] / hy), rund = (v: number): number => Math.round(v * 10) / 10;
  return roh.map(([x, y]) => [rund(Z.mitte[0] + (x - mx) * gross), rund(Z.mitte[1] + (y - my) * gross)]);
}

export const halbieren: Knackspiel<HalbierAufgabe, Extract<KnackZugMehr, { spiel: 'halbieren' }>> = {
  neu(zufall) {
    const kleckse = Z.krumm.map(({ beulen, schief: { von, bis } }) => {
      let bester = klecks(zufall, beulen), fehlt = Infinity;
      for (let v = 0; v < Z.versuche && fehlt > 0; v++) {
        const k = v === 0 ? bester : klecks(zufall, beulen), s = schiefe(k), daneben = Math.max(0, von - s, s - bis);
        if (daneben < fehlt) { bester = k; fehlt = daneben; }
      }
      return bester;
    });
    return { art: 'halbieren', kleckse, geteilt: 0, schnitt: null, ruhtBis: 0, offen: false };
  },
  zug(a, { strich }, um) {
    if (um < a.ruhtBis - EPS) return 'nichts';
    if (a.geteilt >= Z.kleckse) return halbieren.schritt!(a, um);
    const h = strich && halbiere(a.kleckse[a.geteilt]!, strich);
    if (!strich || !h) return 'nichts';
    const gut = gleichSchwer(h.prozent);
    a.schnitt = { strich, links: h.prozent, um, gut };
    if (!gut) return 'falsch';
    a.geteilt++;
    a.ruhtBis = um + (a.geteilt < Z.kleckse ? Z.zeigt : Z.zuletzt);
    return 'gut';
  },
  schritt(a, zeit) {
    if (a.offen || a.geteilt < Z.kleckse || zeit < a.ruhtBis - EPS) return 'nichts';
    a.offen = true;
    // Gut war schon der Schnitt.
    return 'weiter';
  },
  anteil: (a) => (a.offen ? 1 : Math.min(a.geteilt, Z.kleckse - 1) / Z.kleckse),
};
