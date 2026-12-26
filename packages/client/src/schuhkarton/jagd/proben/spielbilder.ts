/**
 * Feste Sichten für die Tests der Anzeige und für die Probeseite. Grundlage ist immer eine echte Runde; geändert wird nur, was das
 * Bild zeigen soll. So bleibt jedes Feld vorhanden, das die Sicht wirklich hat.
 */
import { DURCHGAENGE, GLAESER, GLASMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { DurchgangArt, DurchgangZustand, MenschId, MenschSicht, PflichtStufe, Punkt3, Sicht, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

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
  s.uhr = { ...s.uhr, rest: 215 };
  return s;
}

export const ich = (s: Sicht): MenschSicht => s.menschen.find((m) => m.id === s.ich.mensch)!;
export function stelle(s: Sicht, ort: Punkt3): void { Object.assign(ich(s), { x: ort.x, y: ort.y, z: ort.z, zustand: 'steht', amBoden: true, gang: null, imGlas: null }); }
/** Neben das erste Glas, in Reichweite. */
export const AM_GLAS: Punkt3 = { x: GLAESER[0]!.x + GLASMASS.radius + 0.5, y: 0, z: GLAESER[0]!.z };
/** Vor diesen Durchgang, auf der Seite, von der es hinausgeht. */
export function vor(s: Sicht, art: DurchgangArt, zustand: DurchgangZustand, fortschritt = 0): void {
  const d = DURCHGAENGE.find((x) => x.art === art)!;
  stelle(s, d.a);
  Object.assign(s.durchgaenge[d.nr]!, { zustand, fortschritt });
}
export function insGlas(s: Sicht, id: MenschId, glas: 0 | 1): void {
  s.glaeser.find((g) => g.nr === glas)!.insassen.push(id);
  Object.assign(s.stand.find((x) => x.id === id)!, { lage: 'glas', faenge: 1 });
  const m = s.menschen.find((x) => x.id === id);
  if (m) Object.assign(m, { x: GLAESER[glas]!.x, y: 0, z: GLAESER[glas]!.z, imGlas: glas, zustand: 'im_glas' });
}
export function istFrei(s: Sicht, id: MenschId): void {
  s.menschen = s.menschen.filter((m) => m.id !== id);
  s.stand.find((x) => x.id === id)!.lage = 'frei';
}
export function pflicht(s: Sicht, stufe: PflichtStufe, spiel: SpielArt = 'kessel'): void { s.alien.pflicht = { stufe, spiel }; }

export interface Spielbild { rolle: 'mensch' | 'alien'; aendere: (s: Sicht) => void }
const mensch = (aendere: (s: Sicht) => void): Spielbild => ({ rolle: 'mensch', aendere });
/** Beim Alien ist die Runde schon ein Weilchen alt, sonst stünde überall noch der Satz vom Anfang. */
const alien = (aendere: (s: Sicht) => void): Spielbild => ({ rolle: 'alien', aendere: (s) => { s.zeit = 60; aendere(s); } });
const packt = (s: Sicht, id: MenschId): void => { s.alien.traegt = { id, seit: 1 }; };

export const SPIELBILDER = {
  mensch: mensch(() => undefined),
  spalt: mensch((s) => vor(s, 'spalt', 'offen')),
  loch: mensch((s) => vor(s, 'loch', 'offen')),
  brett: mensch((s) => vor(s, 'brett', 'offen')),
  zu: mensch((s) => vor(s, 'brett', 'zu')),
  klemmt: mensch((s) => vor(s, 'klappe', 'klemmt')),
  drueckt: mensch((s) => { vor(s, 'klappe', 'klemmt', 0.42); ich(s).zustand = 'drueckt'; }),
  klappe: mensch((s) => vor(s, 'klappe', 'offen')),
  fenster: mensch((s) => vor(s, 'fenster', 'offen')),
  luke: mensch((s) => vor(s, 'luke', 'offen')),
  unterwegs: mensch((s) => { ich(s).gang = 2; ich(s).zustand = 'kriecht'; }),
  befreien: mensch((s) => { insGlas(s, 1, 0); stelle(s, AM_GLAS); }),
  befreit: mensch((s) => { insGlas(s, 1, 0); s.glaeser[0]!.fortschritt = 0.6; stelle(s, AM_GLAS); ich(s).zustand = 'befreit'; }),
  hand: mensch((s) => { ich(s).zustand = 'zappelt'; packt(s, 0); }),
  imGlas: mensch((s) => { insGlas(s, 0, 0); s.zusatz.glas = { offenUm: [s.zeit + 17, null] }; }),
  hilfe: mensch((s) => { insGlas(s, 0, 0); s.glaeser[0]!.fortschritt = 0.5; }),
  frei: mensch((s) => istFrei(s, 0)),
  ruf: mensch((s) => pflicht(s, 'ruf')),
  weg: mensch((s) => pflicht(s, 'geht')),
  kommt: mensch((s) => pflicht(s, 'kommt')),
  endspurt: mensch((s) => { s.zeit = 200; s.uhr = { ...s.uhr, phase: 'endspurt', rest: 40 }; }),
  /** Alles zugleich: einer im Glas, einer draußen, ein Ausgang vor der Nase, und das Alien muss gleich weg. */
  voll: mensch((s) => { insGlas(s, 1, 0); istFrei(s, 2); vor(s, 'klappe', 'klemmt', 0.7); ich(s).zustand = 'drueckt'; pflicht(s, 'ruf'); }),

  alien: alien((s) => { insGlas(s, 1, 0); s.alien.eigen = { griffPause: 0, klopfPause: 3.4 }; }),
  alienRuf: alien((s) => { insGlas(s, 1, 0); pflicht(s, 'ruf', 'socken'); }),
  alienKessel: alien((s) => pflicht(s, 'ruf', 'kessel')),
  alienFliege: alien((s) => pflicht(s, 'ruf', 'fliege')),
  alienSuppe: alien((s) => pflicht(s, 'ruf', 'suppe')),
  alienKabel: alien((s) => pflicht(s, 'ruf', 'kabel')),
  alienWeg: alien((s) => {
    // Wie sicht.ts es schickt: Vom Haus bleibt nichts übrig, die Gläser stehen nur noch im Stand.
    insGlas(s, 1, 0); pflicht(s, 'weg');
    s.menschen = []; s.glaeser.forEach((g) => { g.insassen = []; });
  }),
  alienZurueck: alien((s) => pflicht(s, 'kommt')),
  alienTraegt: alien((s) => packt(s, 2)),
} satisfies Record<string, Spielbild>;
export type Bildname = keyof typeof SPIELBILDER;
/** Fertige Sicht zu einem dieser Bilder. */
export function bildsicht(name: Bildname): Sicht {
  const b: Spielbild = SPIELBILDER[name], s = frischeSicht(b.rolle);
  b.aendere(s);
  return s;
}
