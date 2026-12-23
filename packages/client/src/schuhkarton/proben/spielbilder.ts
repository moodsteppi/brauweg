/**
 * Feste Lagen für die Probenseite der Anzeige: Eine echte Sicht aus dem Kern, in der genau das geändert ist,
 * was die noch leeren Regeln später selbst hineinschreiben. So sieht man jede Anzeige, ohne Regeln zu erfinden.
 */
import type { GeschenkArt, Rolle, Sicht, WunschArt } from '@brauweg/schuhkarton-kern/typen';
import { WUENSCHE } from '@brauweg/schuhkarton-kern/werte';

export interface Spielbild {
  rolle: Rolle;
  /** So weit wird die Runde vorgespult (Sekunden); Nacht 1 beginnt bei 75. */
  ab: number;
  aendere(s: Sicht): void;
}

const wuensche = (s: Sicht, ...gewaehlt: WunschArt[]): void => { s.wuensche.gewaehlt = gewaehlt; s.wuensche.erfuellt = gewaehlt.map((_, i) => i > 0); };
/** Vorschlag für die Auskunft des Kerns, siehe oberflaeche/spiel/knopf.ts. */
const knopf = (s: Sicht, tippen: string | null, halten: string | null = null, stand: number | null = null): void => {
  s.teile['handeln-mensch'] = { knopf: { [String(s.ich.mensch)]: { tippen, halten, stand } } };
};
const ich = (s: Sicht): Sicht['menschen'][number] => s.menschen.find((m) => m.id === s.ich.mensch)!;
const regal = (s: Sicht, ...arten: WunschArt[]): void => {
  s.alien.eigen!.regal = { offen: true, wegBis: 0, auswahl: arten.map((wunsch) => ({ wunsch, dinge: [...WUENSCHE[wunsch].dinge] as GeschenkArt[] })) };
};
const mensch = (aendere: (s: Sicht) => void, ab = 20): Spielbild => ({
  rolle: 'mensch', ab, aendere: (s) => { wuensche(s, 'weich', 'spielen'); aendere(s); },
});
const alien = (aendere: (s: Sicht) => void, ab = 20): Spielbild => ({
  rolle: 'alien', ab, aendere: (s) => { s.herzen = 3; wuensche(s, 'weich', 'spielen'); s.wuensche.erfuellt = [false, false]; aendere(s); },
});

export const SPIELBILDER = {
  // ------------------------------------------------------------ Mensch
  mensch: mensch((s) => { knopf(s, 'verstecken'); }),
  ziehen: mensch((s) => { knopf(s, 'feder', 'ziehen'); s.laerm.pegel = 0.35; }),
  graben: mensch((s) => { knopf(s, null, 'graben', 0.6); s.laerm.pegel = 0.7; s.alien.schautWeg = true; }),
  wunsch: mensch((s) => {
    s.wuensche = { gewaehlt: [], erfuellt: [], geheim: { angebot: ['weich', 'spielen', 'geraeusch', 'staerkung'], stimmen: { 0: ['weich'], 1: ['weich', 'spielen'] } } };
  }, 4),
  weg: mensch((s) => { knopf(s, 'seil'); s.alien.schautWeg = true; }),
  nacht: mensch((s) => { knopf(s, 'zudecken'); s.laerm.pegel = 0.5; }, 90),
  geweckt: mensch((s) => { knopf(s, 'verstecken'); s.laerm.pegel = 1; s.alien.wach = true; s.alien.lampe = true; s.alien.stimmung = 'suchend'; }, 90),
  gehoben: mensch((s) => { const m = ich(s); m.zustand = 'gehoben'; m.y = 1.2; m.zappeln = 0.45; s.alien.haelt = { art: 'mensch', id: m.id, seit: 0 }; }),
  // ------------------------------------------------------------ Alien
  alien: alien(() => undefined),
  regal: alien((s) => regal(s, 'weich', 'spielen')),
  geschenk: alien((s) => { s.alien.haelt = { art: 'geschenk', ding: 'sofa', wunsch: 'weich' }; }),
  wegschauen: alien((s) => { s.alien.schautWeg = true; s.alien.eigen!.regal.wegBis = s.zeit + 2.6; s.blind = true; s.menschen = []; s.moebel = []; }),
  schlaf: alien((s) => {
    s.laerm.grob = [{ zimmer: 1, stufe: 2, um: Math.floor(s.zeit / 3) * 3 }];
  }, 90),
  aufgebraucht: alien((s) => { s.alien.eigen!.pruefungenRest = 0; s.herzen = 5; }, 200),
} satisfies Record<string, Spielbild>;
export type Bildname = keyof typeof SPIELBILDER;
