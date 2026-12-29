/**
 * Feste Sichten für die Tests der Anzeige und für die Probeseite. Grundlage ist immer eine echte Runde; geändert wird nur, was das
 * Bild zeigen soll. So bleibt jedes Feld vorhanden, das die Sicht wirklich hat.
 */
import { ABLAGEN, DURCHGAENGE, GLAESER, GLASMASS, KAESTEN, KASTENMASS, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { LOECHER, TIEFE } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { AusgangArt, DurchgangArt, DurchgangZustand, KnackArt, Knackaufgabe, KnackSicht, MenschId, MenschSicht, PflichtStufe, Punkt3, Sicht, SpielArt, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { neueKnackaufgabe } from '@brauweg/schuhkarton-kern/jagd/knack/index';
import { GLASSPIEL, KNACKSPIELE, SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';

export const NAMEN = ['Karla', 'Mia', 'Ole', 'Fritzi', 'Juna', 'Enno'] as const;
/** So lang, wie das Namensfeld sie zulässt. */
export const LANGE_NAMEN = ['Karoline Sonnenstern', 'Maximiliane Wunderer', 'Bartholomäus Knöpfle', 'Friederike Pappenhof', 'Konstantin Wolkenmeier', 'Annemarie Silberbach'] as const;

/** Sicht des Alien (Sitz 0) oder des ersten Menschen (Sitz 1) auf eine frische Runde. */
export function frischeSicht(rolle: 'mensch' | 'alien', menschen = 3, namen: readonly string[] = NAMEN): Sicht {
  const runde = new Runde({
    startwert: 5,
    sitze: [{ rolle: 'alien', name: namen[0]!, bot: false }, ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: namen[i + 1]!, bot: false }))],
  });
  runde.schritt();
  const s = structuredClone(runde.sichtFuer(rolle === 'alien' ? 0 : 1));
  s.uhr = { ...s.uhr, rest: 215 };
  // Jede Runde beginnt damit, dass das Alien fort ist; die Bilder zeigen das, wo es dazugehört.
  s.alien.pflicht = null;
  return s;
}

export const ich = (s: Sicht): MenschSicht => s.menschen.find((m) => m.id === s.ich.mensch)!;
export function stelle(s: Sicht, ort: Punkt3): void { Object.assign(ich(s), { x: ort.x, y: ort.y, z: ort.z, zustand: 'steht', amBoden: true, gang: null, imGlas: null }); }
/** Neben das erste Glas, in Reichweite. */
export const AM_GLAS: Punkt3 = { x: GLAESER[0]!.x + GLASMASS.radius + 0.5, y: 0, z: GLAESER[0]!.z };
/** Vor dieses Kästchen. */
export function vorKasten(s: Sicht, nr = 1): void {
  const k = KAESTEN[nr]!;
  stelle(s, { x: k.x, y: 0, z: k.z + KASTENMASS.t / 2 + 0.4 });
  Object.assign(s.kaesten[nr]!, { zustand: 'zu', riegel: 2, auf: 0, fortschritt: 0 });
}
/** Immer dieselbe Zahlenfolge. */
function wuerfel(n: number): () => number { return () => (n = (n * 16807) % 2147483647) / 2147483647; }
/** Mitten im Knacken: je Spiel eine Aufgabe, wie der Kern sie stellt, begonnen bei 0. */
export const AUFGABEN = Object.fromEntries([...KNACKSPIELE, 'hebel' as const].map((art) => [art, neueKnackaufgabe(art, wuerfel(48271), 0)])) as { readonly [A in KnackArt]: Extract<Knackaufgabe, { art: A }> };
export function knackt(s: Sicht, ziel: KnackSicht['ziel'], art: KnackArt): void {
  ich(s).zustand = ziel.art === 'glas' ? 'befreit' : 'knackt';
  s.ich.knack = { ziel, aufgabe: structuredClone(AUFGABEN[art]), nr: 0, gesperrtBis: 0 };
}
const KLAPPE = DURCHGAENGE.find((d) => d.art === 'klappe')!.nr;
export const alleSchluessel = (s: Sicht): void => { s.schluessel.da = s.schluessel.noetig; };
/** Vor diesen Durchgang, auf der Seite, von der es hinausgeht. */
export function vor(s: Sicht, art: DurchgangArt, zustand: DurchgangZustand, fortschritt = 0): void {
  const d = DURCHGAENGE.find((x) => x.art === art)!;
  stelle(s, d.a);
  Object.assign(s.durchgaenge[d.nr]!, { zustand, fortschritt });
}
/** Das Werkzeug für diesen Ausgang: in der Tasche, oder es liegt auf dieser Ablage. */
export function werkzeug(s: Sicht, fuer: AusgangArt, liegtAuf: number | null = null): void {
  const art = WERKZEUG_FUER[fuer], { x, z } = ABLAGEN[liegtAuf ?? 0]!;
  s.werkzeuge = [...s.werkzeuge.filter((w) => w.art !== art), { art, x, z, da: liegtAuf === null }];
}
/** Was die Menschen über die Ausgänge wissen: Diese drei gehen auf, die anderen sind vernagelt. */
export function kenntAusgaenge(s: Sicht, ...moeglich: AusgangArt[]): void {
  for (const d of DURCHGAENGE) if (d.hinaus) s.durchgaenge[d.nr]!.zustand = moeglich.some((a) => a === d.art) ? 'verriegelt' : 'zu';
}
/** Vor einem Ausgang mit Schlössern, und alle Schlüssel und das Werkzeug sind da. */
function riegel(s: Sicht, art: AusgangArt, auf = 0, fortschritt = 0): void {
  vor(s, art, 'verriegelt', fortschritt); werkzeug(s, art);
  s.durchgaenge.find((d) => DURCHGAENGE[d.nr]!.art === art)!.auf = auf;
  alleSchluessel(s);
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
/** Eben kaputtgegangen, in dieser Reihenfolge. */
export function kaputt(s: Sicht, ...spiele: SpielArt[]): void { s.alien.pannen = spiele.map((spiel, i) => ({ spiel, seit: s.zeit - 0.5 * (spiele.length - i) })); }

export interface Spielbild { rolle: 'mensch' | 'alien'; aendere: (s: Sicht) => void }
const mensch = (aendere: (s: Sicht) => void): Spielbild => ({ rolle: 'mensch', aendere });
/** Beim Alien ist die Runde schon ein Weilchen alt, sonst stünde überall noch der Satz vom Anfang. */
const alien = (aendere: (s: Sicht) => void): Spielbild => ({ rolle: 'alien', aendere: (s) => { s.zeit = 60; aendere(s); } });
const packt = (s: Sicht, id: MenschId): void => { s.alien.traegt = { id, seit: 1 }; };

/** Der erste Mensch rennt durch den Garten. Dort sieht ihn auch das Alien, das sonst nur sieht, wer im selben Zimmer ist. */
export function imGarten(s: Sicht): void {
  const m = s.menschen[0] ?? structuredClone(frischeSicht('mensch').menschen[0]!);
  s.menschen[0] = Object.assign(m, { x: 30, y: 0, z: -4, gang: null, imGlas: null, zustand: 'laeuft' });
}
export const SPIELBILDER = {
  mensch: mensch(() => undefined),
  versteckt: mensch((s) => { ich(s).geheim = { verdeckt: true }; }),
  aufgedeckt: mensch((s) => { s.alien.geste = 'heben'; s.alien.hand = { x: ich(s).x, y: 2.4, z: ich(s).z }; }),
  kasten: mensch((s) => vorKasten(s)),
  schloss: mensch((s) => { vorKasten(s); s.kaesten[1]!.fortschritt = 1 / 3; knackt(s, { art: 'kasten', nr: 1 }, 'schloss'); }),
  tresor: mensch((s) => { vorKasten(s); s.kaesten[1]!.auf = 1; knackt(s, { art: 'kasten', nr: 1 }, 'tresor'); }),
  draht: mensch((s) => { riegel(s, 'klappe', 1, 0.4); knackt(s, { art: 'ausgang', nr: KLAPPE }, 'draht'); }),
  wippe: mensch((s) => { riegel(s, 'klappe', 2, 0.5); knackt(s, { art: 'ausgang', nr: KLAPPE }, 'wippe'); }),
  schluesselFehlen: mensch((s) => { vor(s, 'klappe', 'verriegelt'); werkzeug(s, 'klappe'); }),
  werkzeugFehlt: mensch((s) => { vor(s, 'mauerloch', 'verriegelt'); alleSchluessel(s); }),
  vernagelt: mensch((s) => vor(s, 'oberlicht', 'zu')),
  /** Zwei Werkzeuge in der Tasche, eines liegt noch herum, und alle drei Ausgänge sind gefunden. */
  taschen: mensch((s) => { kenntAusgaenge(s, 'klappe', 'mauerloch', 'abfluss'); werkzeug(s, 'klappe'); werkzeug(s, 'mauerloch'); werkzeug(s, 'abfluss', 5); }),
  riegel: mensch((s) => riegel(s, 'klappe', 1, 0.5)),
  brett: mensch((s) => vor(s, 'brett', 'offen')),
  zu: mensch((s) => vor(s, 'brett', 'zu')),
  klappe: mensch((s) => vor(s, 'klappe', 'offen')),
  fenster: mensch((s) => vor(s, 'fenster', 'offen')),
  luke: mensch((s) => vor(s, 'luke', 'offen')),
  gitter: mensch((s) => vor(s, 'gitter', 'offen')),
  mauerloch: mensch((s) => vor(s, 'mauerloch', 'offen')),
  oberlicht: mensch((s) => vor(s, 'oberlicht', 'offen')),
  abfluss: mensch((s) => vor(s, 'abfluss', 'offen')),
  unterwegs: mensch((s) => { ich(s).gang = 2; ich(s).zustand = 'kriecht'; }),
  befreien: mensch((s) => { insGlas(s, 1, 0); stelle(s, AM_GLAS); }),
  befreit: mensch((s) => { insGlas(s, 1, 0); s.glaeser[0]!.fortschritt = 0.6; stelle(s, AM_GLAS); knackt(s, { art: 'glas', nr: 0 }, 'hebel'); }),
  hand: mensch((s) => { ich(s).zustand = 'zappelt'; packt(s, 0); }),
  imGlas: mensch((s) => { insGlas(s, 0, 0); s.zusatz.glas = { offenUm: [s.zeit + 17, null] }; }),
  /** Drei Schläge sind schon drin, der vierte ist gleich dran. */
  glasspiel: mensch((s) => {
    insGlas(s, 0, 0); s.zusatz.glas = { offenUm: [s.zeit + 17, null] }; s.glaeser[0]!.risse = 0.25;
    s.ich.glasspiel = { seit: s.zeit - GLASSPIEL.vorlauf - 3 * GLASSPIEL.takt + 0.5, stellen: Array.from({ length: GLASSPIEL.stellen }, (_, i): Stelle => [50 + (i % 3) * 130, i % 2 ? 105 : 40]), schlaege: Array.from({ length: GLASSPIEL.stellen }, (_, i) => [1, 0.5, 1][i] ?? null) };
  }),
  garten: mensch((s) => { alleSchluessel(s); stelle(s, { x: 30, y: 0, z: -4 }); }),
  klettert: mensch((s) => { alleSchluessel(s); stelle(s, { x: 44.2, y: 0.9, z: -6 }); ich(s).zustand = 'klettert'; s.ich.figur!.klettert = { x: -1, z: 0, seit: 0.5, schwung: 0, folge: 0 }; }),
  unterLoch: mensch((s) => stelle(s, { x: LOECHER[4]!.x, y: -TIEFE, z: LOECHER[4]!.z })),
  tunnel: mensch((s) => { const [a, b] = LOECHER; stelle(s, { x: (a!.x + b!.x) / 2, y: -TIEFE, z: (a!.z + b!.z) / 2 }); }),
  horcht: mensch((s) => { s.alien.horcht = { x: ich(s).x + 12, z: ich(s).z, seit: s.zeit }; }),
  hilfe: mensch((s) => { insGlas(s, 0, 0); s.glaeser[0]!.fortschritt = 0.5; }),
  frei: mensch((s) => istFrei(s, 0)),
  liegt: mensch((s) => { ich(s).zustand = 'geworfen'; s.ich.figur!.liegt = 1; }),
  panne: mensch((s) => { s.zeit = 40; kaputt(s, 'kabel'); }),
  weg: mensch((s) => pflicht(s, 'geht')),
  kommt: mensch((s) => pflicht(s, 'kommt')),
  endspurt: mensch((s) => { s.zeit = 230; s.uhr = { ...s.uhr, phase: 'endspurt', rest: 40 }; }),
  /** Alles zugleich: einer im Glas, einer draußen, ein Ausgang fast geknackt, und das Alien kommt zurück. */
  voll: mensch((s) => { insGlas(s, 1, 0); istFrei(s, 2); riegel(s, 'klappe', 2, 0.7); kaputt(s, 'kabel', 'socken'); pflicht(s, 'kommt'); }),

  alien: alien((s) => insGlas(s, 1, 0)),
  alienAusbruch: alien((s) => { alleSchluessel(s); imGarten(s); }),
  alienPanne: alien((s) => kaputt(s, 'kabel')),
  alienPannen: alien((s) => kaputt(s, 'fliege', 'socken')),
  alienDampf: alien((s) => kaputt(s, 'kessel', 'suppe')),
  alienGeht: alien((s) => { kaputt(s, 'kabel'); pflicht(s, 'geht', 'kabel'); }),
  alienWeg: alien((s) => {
    // Wie sicht.ts es schickt: Vom Haus bleibt nichts übrig, die Gläser stehen nur noch im Stand.
    insGlas(s, 1, 0); pflicht(s, 'weg');
    s.menschen = []; s.glaeser.forEach((g) => { g.insassen = []; });
  }),
  alienZurueck: alien((s) => pflicht(s, 'kommt')),
  alienTraegt: alien((s) => packt(s, 2)),
  alienFaust: alien((s) => { s.alien.eigen = { griffPause: 0.4, schlagPause: SCHLAG.pause, horchPause: 0 }; }),
  alienHaelt: alien((s) => { s.alien.haelt = { nr: 4, seit: 59 }; s.alien.geste = 'heben'; }),
} satisfies Record<string, Spielbild>;
export type Bildname = keyof typeof SPIELBILDER;
/** Fertige Sicht zu einem dieser Bilder. */
export function bildsicht(name: Bildname): Sicht {
  const b: Spielbild = SPIELBILDER[name], s = frischeSicht(b.rolle);
  b.aendere(s);
  return s;
}
