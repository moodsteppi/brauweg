/**
 * Knacken: Wer an einem Kästchen, einem verriegelten Ausgang oder einem besetzten Glas arbeitet, spielt dabei kurze Geschicklichkeitsspiele.
 *
 * Aktionen: { art: 'knack', nr, zug }, solange die eigene Figur knackt oder befreit. true heißt gewertet, auch als Fehler; false heißt
 *   ohne Wirkung: verbrauchte Nummer, gesperrt, zu schnell oder kein möglicher Zug.
 * Schreibt: Mensch.knack (anlegen, austauschen, leeren) und den Fortschritt, an Kästchen und Ausgang
 *   (Riegelstand.auf, fortschritt) und am Glas (Glas.fortschritt). Was daraus folgt, entscheiden kasten.ts, durchgang.ts und glas.ts.
 *   Jede Person hat ihre eigene Aufgabe, gute Züge zählen zusammen. Was geschafft ist, bleibt auch, wenn alle weglaufen; nur am Glas
 *   beginnt es dann von vorn.
 * Meldet: knackZug, riegel. Den Lärm macht geraeusch.ts daraus. Zahlen: KNACK, KNACKEN, DURCHGANG.spiele, KASTEN.spiele, GLASWERTE.zuege.
 */
import { DURCHGAENGE, klemme } from './arena.js';
import { knackSchritt, knackZug, neueKnackaufgabe, type Knackurteil } from './knackspiele.js';
import type { Aktion, KnackArt, Kontext, Mensch, MenschId, Riegelstand, RegelteilFabrik, Teilsicht, TunZiel, Welt } from './typen.js';
import { menschAnSitz } from './welt.js';
import { DURCHGANG, GLASWERTE, KASTEN, KNACK, KNACKEN } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte. */
const EPS = 1e-9;

const standVon = (welt: Welt, ziel: Exclude<TunZiel, { art: 'glas' }>): Riegelstand => (ziel.art === 'kasten' ? welt.kaesten : welt.durchgaenge)[ziel.nr]!;
/** Welches Spiel hier als Nächstes dran ist. */
function artFuer(welt: Welt, ziel: TunZiel): KnackArt {
  if (ziel.art === 'glas') return 'hebel';
  const spiele: readonly KnackArt[] = ziel.art === 'kasten' ? KASTEN.spiele : DURCHGANG.spiele[DURCHGAENGE[ziel.nr]!.art];
  return spiele[(standVon(welt, ziel).auf + (ziel.art === 'kasten' ? ziel.nr : 0)) % spiele.length]!;
}
const riegelFuer = (welt: Welt, ziel: TunZiel): number => (ziel.art === 'glas' ? 0 : standVon(welt, ziel).auf);
export const amKnacken = (f: Mensch): boolean => f.tutAn !== null && (f.zustand === 'knackt' || f.zustand === 'befreit');

export const knacken: RegelteilFabrik = () => {
  /**
   * Wann der nächste Zug frühestens dran ist, je Mensch. Um KNACK.puffer darf er früher kommen: Zwei schnelle Tipper können auf der
   * Leitung zusammenrutschen. Fiele der zweite weg, passte beim Hebel schon der dritte nicht mehr, und die Strafe träfe das Netz.
   */
  const naechster = new Map<MenschId, number>();

  function fortschritt(k: Kontext, f: Mensch, ziel: TunZiel): void {
    const { welt } = k;
    if (ziel.art === 'glas') { welt.glaeser[ziel.nr]!.fortschritt += 1 / GLASWERTE.zuege; return; }
    const s = standVon(welt, ziel);
    s.fortschritt += 1 / KNACK[f.knack!.aufgabe.art].schritte;
    if (s.fortschritt < 1 - EPS) return;
    s.auf++;
    s.fortschritt = 0;
    k.melde({ art: 'riegel', mensch: f.id, rest: s.riegel - s.auf, x: f.x, y: f.y, z: f.z });
  }

  function werten(k: Kontext, f: Mensch, urteil: Knackurteil): void {
    if (urteil !== 'gut' && urteil !== 'falsch') return;
    const { zeit } = k.welt;
    k.melde({ art: 'knackZug', mensch: f.id, gut: urteil === 'gut', x: f.x, y: f.y, z: f.z });
    if (urteil === 'falsch') { f.knack!.gesperrtBis = zeit + KNACKEN.sperre; return; }
    naechster.set(f.id, Math.max(naechster.get(f.id) ?? 0, zeit) + KNACK[f.knack!.aufgabe.art].abstand);
    fortschritt(k, f, f.tutAn!);
  }

  return {
    name: 'knacken',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k;
      for (const f of welt.menschen) {
        if (!amKnacken(f)) { f.knack = null; continue; }
        const ziel = f.tutAn!;
        if (!f.knack || f.knack.riegel !== riegelFuer(welt, ziel)) {
          // Die Nummer zählt weiter: Ein Zug für die alte Aufgabe, der noch unterwegs war, ist damit verbraucht.
          f.knack = { aufgabe: neueKnackaufgabe(artFuer(welt, ziel), k.zufall, welt.zeit), nr: f.knack?.nr ?? 0, gesperrtBis: f.knack?.gesperrtBis ?? 0, riegel: riegelFuer(welt, ziel) };
        }
        werten(k, f, knackSchritt(f.knack.aufgabe, welt.zeit, KNACKEN.leitung));
      }
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const { welt } = k, f = menschAnSitz(welt, sitz);
      if (aktion.art !== 'knack' || !f?.knack || !amKnacken(f) || aktion.nr <= f.knack.nr) return false;
      const { zug } = aktion, a = f.knack.aufgabe;
      // Auch ein abgewiesener Zug verbraucht seine Nummer: Das Gerät zählt einfach weiter und muss nichts nachfragen.
      f.knack.nr = aktion.nr;
      if (welt.zeit < f.knack.gesperrtBis - EPS || welt.zeit < (naechster.get(f.id) ?? 0) - KNACK[a.art].puffer - EPS) return false;
      const um = 'um' in zug ? klemme(zug.um, welt.zeit - KNACKEN.leitung, welt.zeit) : welt.zeit;
      const urteil = knackZug(a, zug, um, k.zufall);
      werten(k, f, urteil);
      return urteil !== 'nichts';
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
