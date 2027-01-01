import type { KnackZug, SchnittAufgabe, Stelle } from '../typen.js';
import { KNACK, TERRARIUMFELD } from '../werte.js';
import type { Knackspiel } from './index.js';

const { schnitt: Z } = KNACK;
const abstand = ([ax, ay]: Stelle, [bx, by]: Stelle): number => Math.hypot(ax - bx, ay - by);
const laenge = (l: readonly Stelle[]): number => l.reduce((s, p, i) => (i === 0 ? 0 : s + abstand(l[i - 1]!, p)), 0);

/**
 * Wie weit neben der Linie, und welche Stelle ist das? Gesucht wird nur ein Stück vor und hinter dem, was schon geschnitten ist: Die Linie ist geschlossen, und am Anfang läge
 * sonst auch ihr Ende.
 */
export function aufLinie(linie: readonly Stelle[], [x, y]: Stelle, weit: number): { daneben: number; entlang: number } {
  let l = 0, daneben = Infinity, entlang = weit;
  for (let i = 1; i < linie.length; i++) {
    const [ax, ay] = linie[i - 1]!, [bx, by] = linie[i]!, dx = bx - ax, dy = by - ay, lang = Math.hypot(dx, dy);
    if (l + lang >= weit - Z.fenster && l <= weit + Z.fenster) {
      const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (lang * lang))), d = Math.hypot(ax + dx * k - x, ay + dy * k - y);
      if (d < daneben) { daneben = d; entlang = l + k * lang; }
    }
    l += lang;
  }
  return { daneben, entlang };
}
/** Wo man auf der Linie ist, wenn so viel davon geschnitten ist. */
export function stelleBei(linie: readonly Stelle[], weit: number): Stelle {
  for (let i = 1; i < linie.length; i++) {
    const [ax, ay] = linie[i - 1]!, [bx, by] = linie[i]!, lang = Math.hypot(bx - ax, by - ay);
    if (weit <= lang) return [ax + ((bx - ax) * weit) / lang, ay + ((by - ay) * weit) / lang];
    weit -= lang;
  }
  return [...linie.at(-1)!];
}
/** So voll ist die Hast zu dieser Zeit. */
export const hastBei = (a: SchnittAufgabe, zeit: number): number => Math.max(0, a.hast - Math.max(0, zeit - a.hastUm) * Z.tempo);
const geschafft = (a: SchnittAufgabe): boolean => a.weit >= laenge(a.linie) - Z.ziel;

export const schnitt: Knackspiel<SchnittAufgabe, Extract<KnackZug, { spiel: 'schnitt' }>> = {
  neu(zufall) {
    const beulen = Z.beulen.map(([mal, tief]) => ({ mal, tief: tief * (0.75 + zufall() * 0.5), dreh: zufall() * 2 * Math.PI }));
    const linie = Array.from({ length: Z.punkte + 1 }, (_, i): Stelle => {
      // Oben geht es los und rechts herum.
      const w = ((i % Z.punkte) / Z.punkte) * 2 * Math.PI, weit = 1 + beulen.reduce((s, b) => s + b.tief * Math.cos(b.mal * w + b.dreh), 0);
      return [Math.round((TERRARIUMFELD.b / 2 + Math.sin(w) * Z.radius.x * weit) * 100) / 100, Math.round((TERRARIUMFELD.h / 2 - Math.cos(w) * Z.radius.y * weit) * 100) / 100];
    });
    return { art: 'schnitt', linie, spitze: [...linie[0]!], weit: 0, hast: 0, hastUm: 0 };
  },
  zug(a, { punkte }, um) {
    a.hast = hastBei(a, um);
    a.hastUm = Math.max(a.hastUm, um);
    const vorher = a.weit;
    for (let i = 0; i + 1 < punkte.length; i += 2) {
      const nach: Stelle = [punkte[i]!, punkte[i + 1]!], von = a.spitze, weg = abstand(von, nach);
      // Ein Nachzügler von vor dem letzten Fehler: Da steht der Schneider längst wieder auf der Linie.
      if (weg > Z.sprung) return 'nichts';
      a.hast += weg;
      const schritte = Math.max(1, Math.ceil(weg / Z.schritt));
      for (let j = 1; j <= schritte; j++) {
        const hier: Stelle = [von[0] + ((nach[0] - von[0]) * j) / schritte, von[1] + ((nach[1] - von[1]) * j) / schritte], { daneben, entlang } = aufLinie(a.linie, hier, a.weit);
        // Geschnitten bleibt geschnitten: Er setzt dort wieder an, wo er abgerutscht ist.
        if (daneben > Z.daneben || a.hast > Z.hast) { Object.assign(a, { spitze: stelleBei(a.linie, a.weit), hast: 0 }); return 'falsch'; }
        a.spitze = hier;
        a.weit = Math.max(a.weit, entlang);
        if (geschafft(a)) return 'gut';
      }
    }
    return a.weit > vorher ? 'weiter' : 'nichts';
  },
  anteil: (a) => (geschafft(a) ? 1 : a.weit / laenge(a.linie)),
};
