/** Eine Schnur läuft durch sechs Knöpfe und wieder zum ersten zurück, kreuz und quer. Zieht man die Knöpfe auseinander, bis sich nichts mehr kreuzt, geht sie ab. */
import type { KnackZug, KnotenAufgabe, Stelle } from '../typen.js';
import { KNACK, KNACKFELD } from '../werte.js';
import { einstellen } from './einstellen.js';
import type { Knackspiel } from './index.js';

const { knoten: Z } = KNACK;
const { b: B, h: H } = KNACKFELD;

/** Auf die Karte geholt: Ein Knopf bleibt immer ganz darauf. */
export const knopfOrt = ([x, y]: Stelle): Stelle => [Math.min(B - Z.rand, Math.max(Z.rand, x)), Math.min(H - Z.rand, Math.max(Z.rand, y))];

/** Wo sich zwei Fäden kreuzen, oder null. */
export function kreuzung([ax, ay]: Stelle, [bx, by]: Stelle, [cx, cy]: Stelle, [dx, dy]: Stelle): Stelle | null {
  const nenner = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (nenner === 0) return null;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / nenner, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / nenner;
  return t < 0 || t > 1 || u < 0 || u > 1 ? null : [ax + (bx - ax) * t, ay + (by - ay) * t];
}
/** Liegt der Knopf auf diesem Faden? Ohne Wurzel, denn ein Bot fragt das für jeden Zug, den er sich überlegt, sehr oft. */
function liegtAuf([x, y]: Stelle, [ax, ay]: Stelle, [bx, by]: Stelle): boolean {
  const dx = bx - ax, dy = by - ay, k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), wx = ax + dx * k - x, wy = ay + dy * k - y;
  return wx * wx + wy * wy < Z.luft * Z.luft;
}
/** Was noch im Weg ist: wo sich Fäden kreuzen, welche Knöpfe auf einem fremden Faden liegen, und welche Fäden das betrifft (jeder heißt nach dem Knopf, an dem er anfängt). Ohne solche Fäden ist sie entwirrt. */
export function gewirr(knoepfe: readonly Stelle[]): { kreuze: Stelle[]; drauf: Set<number>; faeden: Set<number> } {
  const n = knoepfe.length, kreuze: Stelle[] = [], drauf = new Set<number>(), faeden = new Set<number>();
  for (let i = 0; i < n; i++) {
    const a = knoepfe[i]!, b = knoepfe[(i + 1) % n]!;
    for (let j = i + 2; j < n; j++) {
      // Der letzte Faden endet dort, wo der erste anfängt.
      const wo = (j + 1) % n === i ? null : kreuzung(a, b, knoepfe[j]!, knoepfe[(j + 1) % n]!);
      if (wo) { kreuze.push(wo); faeden.add(i).add(j); }
    }
    // Liegt ein Faden unter einem fremden Knopf, sähe man nicht, ob er dort hindurchläuft.
    for (let k = 0; k < n; k++) if (k !== i && k !== (i + 1) % n && liegtAuf(knoepfe[k]!, a, b)) { drauf.add(k); faeden.add(i); }
  }
  return { kreuze, drauf, faeden };
}

export const knoten: Knackspiel<KnotenAufgabe, Extract<KnackZug, { spiel: 'knoten' }>> = {
  neu(zufall) {
    const reihe = Z.reihen[Math.floor(zufall() * Z.reihen.length)]!, ab = Math.floor(zufall() * Z.knoepfe), spiegel = zufall() < 0.5, streut = (): number => (zufall() * 2 - 1) * Z.streut;
    return {
      art: 'knoten', drinSeit: null, offen: false,
      // Die Knöpfe liegen im Oval; durcheinander ist nur, in welcher Reihenfolge die Schnur sie besucht.
      knoepfe: reihe.map((nr): Stelle => {
        const w = (2 * Math.PI * ((spiegel ? -nr : nr) + ab + 0.5)) / Z.knoepfe;
        return [Math.round(B / 2 + Z.oval.b * Math.cos(w) + streut()), Math.round(H / 2 + Z.oval.h * Math.sin(w) + streut())];
      }),
    };
  },
  ...einstellen(Z.halten, (a, { nr, ort }) => {
    const [x, y] = a.knoepfe[nr]!, neu = knopfOrt(ort);
    a.knoepfe[nr] = neu;
    return x !== neu[0] || y !== neu[1];
  }, (a) => gewirr(a.knoepfe).faeden.size === 0),
};
