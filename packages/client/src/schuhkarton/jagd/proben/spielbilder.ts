/**
 * Feste Sichten für die Probeseite und die Tests der Anzeige. Grundlage ist immer eine echte Runde; geändert wird nur, was das
 * Bild zeigen soll. So bleibt jedes Feld vorhanden, das die Sicht wirklich hat.
 */
import { EBENE, GLAESER, RAND } from '@brauweg/schuhkarton-kern/jagd/arena';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { BaustelleSicht, BauwerkArt, KleinTeil, MenschSicht, PflichtStufe, Punkt3, Sicht, SpielArt, TeilArt, Teilzahl } from '@brauweg/schuhkarton-kern/jagd/typen';
import { GLASWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Geist } from '../oberflaeche/tun';

export const NAMEN = ['Karla', 'Mia', 'Ole', 'Fritzi'] as const;
/** So lang, wie das Namensfeld sie zulässt. */
export const LANGE_NAMEN = ['Karoline Sonnenstern', 'Maximiliane Wunderer', 'Bartholomäus Knöpfle', 'Friederike Pappenhof'] as const;

/** Sicht des Alien (Sitz 0) oder des ersten Menschen (Sitz 1) auf eine frische Runde. */
export function frischeSicht(rolle: 'mensch' | 'alien', menschen = 3, namen: readonly string[] = NAMEN): Sicht {
  const runde = new Runde({
    startwert: 5,
    sitze: [{ rolle: 'alien', name: namen[0]!, bot: false }, ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: namen[i + 1]!, bot: false }))],
  });
  runde.schritt();
  const s = structuredClone(runde.sichtFuer(rolle === 'alien' ? 0 : 1));
  s.teile = [];
  s.uhr = { ...s.uhr, rest: 215 };
  return s;
}

export const ich = (s: Sicht): MenschSicht => s.menschen.find((m) => m.id === s.ich.mensch)!;
export function stelle(s: Sicht, ort: Punkt3): void { Object.assign(ich(s), ort, { zustand: 'steht', amBoden: true }); }
export function habe(s: Sicht, tasche: KleinTeil[], knoepfe = 0, haende: 'brett' | 'ballon' | null = null): void {
  const m = ich(s);
  m.haende = haende;
  m.geheim = { tasche, knoepfe, verdeckt: false };
}
let nr = 900;
export function lege(s: Sicht, art: TeilArt, ort: Punkt3): void { s.teile.push({ id: nr++, art, ...ort, wagen: null, blinkt: false } as Sicht['teile'][number]); }
export function baustelle(s: Sicht, art: BauwerkArt, ort: Punkt3, drin: Teilzahl, fortschritt = 0): void {
  s.baustellen.push({ id: nr++, art, ort: { ...ort, viertel: 2, hoehe: EBENE.e1 }, drin, fortschritt } as BaustelleSicht);
}
export function insGlas(s: Sicht, id: 0 | 1 | 2, glas: 0 | 1, endgueltig = false): void {
  s.glaeser.find((g) => g.nr === glas)!.insassen.push(id);
  Object.assign(s.stand.find((x) => x.id === id)!, { lage: endgueltig ? 'endgueltig' : 'glas', faenge: endgueltig ? GLASWERTE.leben : 1 });
  const m = s.menschen.find((x) => x.id === id);
  if (m) Object.assign(m, { x: GLAESER[glas]!.x, y: 0, z: GLAESER[glas]!.z, imGlas: glas, zustand: 'im_glas' });
}
export function pflicht(s: Sicht, stufe: PflichtStufe, spiel: SpielArt = 'kessel'): void { s.alien.pflicht = { stufe, spiel }; }

export interface Spielbild {
  rolle: 'mensch' | 'alien';
  /** Standbild aus arena.ts, das dahinter liegt, und die Blickrichtung seiner Kamera. */
  hinter: string;
  gier: number;
  geist?: Geist;
  aendere: (s: Sicht) => void;
}
const E1: Punkt3 = { x: 6, y: EBENE.e1, z: 1.6 };
const mensch = (aendere: (s: Sicht) => void, mehr: Partial<Spielbild> = {}): Spielbild => ({
  rolle: 'mensch', hinter: 'e1', gier: 0.75, ...mehr,
  aendere: (s) => { stelle(s, E1); habe(s, ['schnur', 'klebeband'], 4); aendere(s); },
});
const alien = (aendere: (s: Sicht) => void): Spielbild => ({
  rolle: 'alien', hinter: 'alien', gier: Math.PI,
  aendere: (s) => { s.alien.eigen = { tasche: [], griffPause: 0, klopfPause: 0, schuettelPause: 0 }; aendere(s); },
});
const VOLLE_TASCHE: KleinTeil[] = ['klebeband', 'batterie', 'haken', 'klammer'];

export const SPIELBILDER = {
  mensch: mensch((s) => { insGlas(s, 1, 0); }),
  /** Baubar: Leiter (zweites Brett liegt daneben), Pappdach. */
  baurad: mensch((s) => { habe(s, ['schnur', 'klebeband', 'batterie'], 4, 'brett'); lege(s, 'brett', { ...E1, x: 7.5 }); }),
  geist: mensch((s) => { habe(s, ['schnur'], 2, 'brett'); }, { geist: { bauwerk: 'leiter', passt: true } }),
  geistPasstNicht: mensch((s) => { habe(s, ['schnur'], 2, 'brett'); }, { geist: { bauwerk: 'rampe', passt: false } }),
  baustelle: mensch((s) => { baustelle(s, 'leiter', { x: 7.2, y: EBENE.e1, z: 2.6 }, { brett: 1 }); habe(s, ['batterie'], 2, 'brett'); }),
  baustelleFertig: mensch((s) => { baustelle(s, 'leiter', { x: 7.2, y: EBENE.e1, z: 2.6 }, { brett: 2, schnur: 1 }, 0.45); }),
  klappe: mensch((s) => { Object.assign(s.nachschub.klappen[0]!, { zustand: 'voll', fortschritt: 0.3 }); stelle(s, { x: 6, y: EBENE.e1, z: 0.8 }); }),
  automat: mensch((s) => {
    stelle(s, { x: 22.2, y: EBENE.e1, z: 4.3 });
    s.nachschub.automat = { arbeitet: false, angebot: ['klebeband', 'brett', 'batterie'] };
    s.zusatz.automat = { ...s.zusatz.automat, offen: [0] };
  }, { hinter: 'automat', gier: Math.PI / 2 }),
  automatArm: mensch((s) => {
    stelle(s, { x: 22.2, y: EBENE.e1, z: 4.3 }); habe(s, [], 1);
    s.nachschub.automat = { arbeitet: false, angebot: ['haken', 'ballon', 'schnur'] };
    s.zusatz.automat = { ...s.zusatz.automat, offen: [0] };
  }, { hinter: 'automat', gier: Math.PI / 2 }),
  befreien: mensch((s) => { insGlas(s, 1, 0); s.glaeser[0]!.fortschritt = 0.6; stelle(s, { x: 5.2, y: 0, z: 9.8 }); }, { hinter: 'e0', gier: 0.25 }),
  hand: mensch((s) => { ich(s).zustand = 'zappelt'; s.alien.traegt = { art: 'mensch', id: 0, seit: 1 } as Sicht['alien']['traegt']; }),
  imGlas: mensch((s) => { insGlas(s, 0, 0); s.zusatz.glas = { offenUm: [s.zeit + 17, null] }; }, { hinter: 'e0', gier: 0.25 }),
  hilfe: mensch((s) => { insGlas(s, 0, 0); s.glaeser[0]!.fortschritt = 0.5; }, { hinter: 'e0', gier: 0.25 }),
  endgueltig: mensch((s) => { insGlas(s, 0, 0, true); }, { hinter: 'e0', gier: 0.25 }),
  sims: mensch((s) => { stelle(s, { x: 3, y: RAND.y, z: 0.3 }); ich(s).zustand = 'steigt_aus'; ich(s).fortschritt = 0.4; }, { hinter: 'rand', gier: 0.6 }),
  frei: mensch((s) => { s.menschen = s.menschen.filter((m) => m.id !== 0); s.stand[0]!.lage = 'frei'; s.entkommen = 1; }, { hinter: 'rand', gier: 0.6 }),
  schuettelt: mensch((s) => { s.alien.schuettelt = { stufe: 'ankuendigung', seit: s.zeit }; }),
  ruf: mensch((s) => pflicht(s, 'ruf')),
  weg: mensch((s) => pflicht(s, 'geht')),
  kommt: mensch((s) => pflicht(s, 'kommt')),
  endspurt: mensch((s) => { s.uhr = { ...s.uhr, phase: 'endspurt', rest: 58 }; }),
  /** Alles zugleich und mit den längsten Wörtern. */
  voll: mensch((s) => {
    habe(s, VOLLE_TASCHE, 9, 'ballon'); insGlas(s, 1, 0); insGlas(s, 2, 1, true);
    baustelle(s, 'sprungfeder', { x: 7.2, y: EBENE.e1, z: 2.6 }, { feder: 1 }); baustelle(s, 'ballonkorb', { x: 9.5, y: EBENE.e1, z: 1.2 }, {});
    s.alien.schuettelt = { stufe: 'ankuendigung', seit: s.zeit };
  }),

  alien: alien((s) => { insGlas(s, 1, 0); s.alien.eigen = { tasche: ['klebeband', 'brett'], griffPause: 0, klopfPause: 3.4, schuettelPause: 0 }; s.alien.tascheZahl = 2; }),
  alienRuf: alien((s) => { insGlas(s, 1, 0); pflicht(s, 'ruf', 'socken'); }),
  alienKessel: alien((s) => pflicht(s, 'ruf', 'kessel')),
  alienFliege: alien((s) => pflicht(s, 'ruf', 'fliege')),
  alienSuppe: alien((s) => pflicht(s, 'ruf', 'suppe')),
  alienKabel: alien((s) => pflicht(s, 'ruf', 'kabel')),
  alienWeg: alien((s) => {
    // Wie sicht.ts es schickt: Von der Arena bleibt nichts übrig, die Gläser stehen nur noch im Stand.
    insGlas(s, 1, 0); pflicht(s, 'weg');
    s.menschen = []; s.glaeser.forEach((g) => { g.insassen = []; });
    s.alien.eigen = { tasche: [], griffPause: 0, klopfPause: 0, schuettelPause: 31 };
  }),
  alienZurueck: alien((s) => pflicht(s, 'kommt')),
  alienTraegt: alien((s) => { s.alien.traegt = { art: 'mensch', id: 2, seit: 1 } as Sicht['alien']['traegt']; }),
  alienGeblendet: alien((s) => { s.alien.geblendet = true; s.alien.eigen = { tasche: ['klebeband', 'batterie', 'ballon', 'schnur', 'haken'], griffPause: 0, klopfPause: 9, schuettelPause: 60 }; }),
} satisfies Record<string, Spielbild>;
export type Bildname = keyof typeof SPIELBILDER;
