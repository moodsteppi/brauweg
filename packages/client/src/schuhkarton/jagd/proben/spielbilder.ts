/**
 * Feste Sichten für die Tests der Anzeige und für die Probeseite. Grundlage ist immer eine echte Runde; geändert wird nur, was das
 * Bild zeigen soll. So bleibt jedes Feld vorhanden, das die Sicht wirklich hat.
 */
import { ABLAGEN, AUSGAENGE, DURCHGAENGE, imKarton, KAESTEN, KARTONWEGE, KASTENMASS, LEITER, PAPPE, STARTLOCH, STARTPLAETZE, STATIONEN, WAFFENPLAETZE, WAFFE_FUER, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { LOECHER, TIEFE } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { AusgangArt, Ausgangfarbe, DurchgangArt, DurchgangZustand, KnackArt, Knackaufgabe, KnackSicht, MenschId, MenschSicht, Pannenart, PflichtStufe, Punkt3, Sicht, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { neueKnackaufgabe } from '@brauweg/schuhkarton-kern/jagd/knack/index';
import { KNACKSPIELE, SCHLAG, WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

export const NAMEN = ['Karla', 'Mia', 'Ole', 'Fritzi', 'Juna', 'Enno', 'Lotte', 'Piet'] as const;
/** So lang, wie das Namensfeld sie zulässt. */
export const LANGE_NAMEN = ['Karoline Sonnenstern', 'Maximiliane Wunderer', 'Bartholomäus Knöpfle', 'Friederike Pappenhof', 'Konstantin Wolkenmeier', 'Annemarie Silberbach', 'Leopoldine Kirschbaum', 'Valentin Apfelstrudel'] as const;

/** Sicht des Alien (Sitz 0) oder des ersten Menschen (Sitz 1) auf eine frische Runde, das zweite Alien sitzt ganz hinten: Die Menschen sitzen noch alle im Schuhkarton. */
export function frischeSicht(rolle: 'mensch' | 'alien', menschen = 3, namen: readonly string[] = NAMEN, aliens = 1): Sicht {
  const runde = new Runde({
    startwert: 5,
    sitze: [{ rolle: 'alien', name: namen[0]!, bot: false }, ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: namen[i + 1]!, bot: false })), ...(aliens > 1 ? [{ rolle: 'alien' as const, name: namen[menschen + 1]!, bot: false }] : [])],
  });
  runde.schritt();
  const s = structuredClone(runde.sichtFuer(rolle === 'alien' ? 0 : 1));
  s.uhr = { ...s.uhr, rest: 215 };
  // Jede Runde beginnt damit, dass das Alien fort ist; die Bilder zeigen das, wo es dazugehört.
  s.alien.pflicht = null;
  // Vom Haus hat noch keiner etwas gesehen: Was man auf einem Bild kennt, sagt das Bild.
  if (rolle === 'mensch') { s.werkzeuge = []; for (const { nr } of AUSGAENGE) Object.assign(s.durchgaenge[nr]!, { zustand: 'unbekannt', farbe: null }); }
  return s;
}

export const ich = (s: Sicht): MenschSicht => s.menschen.find((m) => m.id === s.ich.mensch)!;
export function stelle(s: Sicht, ort: Punkt3): void {
  const wo = { x: ort.x, y: ort.y, z: ort.z };
  Object.assign(ich(s), wo, { zustand: 'steht', amBoden: true, gang: null }); if (s.ich.figur) Object.assign(s.ich.figur, wo);
  s.stand.find((x) => x.id === s.ich.mensch)!.lage = imKarton(ort) ? 'karton' : 'haus';
}
/** Freier Boden, je einer im Wohnzimmer, in der Küche und im Flur: Nichts ist so nah, dass es etwas zu tun gäbe. */
const DRAUSSEN: readonly Punkt3[] = [{ x: 24.6, y: 0, z: 24.9 }, { x: 38, y: 0, z: 39 }, { x: 45, y: 0, z: 17 }];
/** Mitten in der Runde: Alle sind aus dem Schuhkarton heraus und im Haus verteilt. */
export function alleDraussen(s: Sicht): void {
  for (const x of s.stand) x.lage = 'haus';
  for (const m of s.menschen) Object.assign(m, DRAUSSEN[m.id % DRAUSSEN.length]);
  if (s.ich.mensch !== null) stelle(s, DRAUSSEN[0]!);
}
/** Vor dieses Kästchen. */
export function vorKasten(s: Sicht, nr = 1): void {
  const k = KAESTEN[nr]!;
  stelle(s, { x: k.x, y: 0, z: k.z + KASTENMASS.t / 2 + 0.4 });
  Object.assign(s.kaesten[nr]!, { zustand: 'zu', riegel: 2, auf: 0, fortschritt: 0 });
}
/** Immer dieselbe Zahlenfolge. */
function wuerfel(n: number): () => number { return () => (n = (n * 16807) % 2147483647) / 2147483647; }
/** Mitten im Knacken: je Spiel eine Aufgabe, wie der Kern sie stellt, begonnen bei 0. */
export const AUFGABEN = Object.fromEntries([...KNACKSPIELE, 'giessen' as const, 'kurbeln' as const, 'marken' as const].map((art) => [art, neueKnackaufgabe(art, wuerfel(48271), 0)])) as { readonly [A in KnackArt]: Extract<Knackaufgabe, { art: A }> };
export function knackt(s: Sicht, ziel: KnackSicht['ziel'], art: KnackArt): void {
  ich(s).zustand = 'knackt';
  s.ich.knack = { ziel, aufgabe: structuredClone(AUFGABEN[art]), nr: 0, gesperrtBis: 0 };
}
const KLAPPE = DURCHGAENGE.find((d) => d.art === 'klappe')!.nr;
export const alleSchluessel = (s: Sicht): void => { s.schluessel.da = s.schluessel.noetig; };
/** Die Farbe, die ein Ausgang auf diesen Bildern hat. */
const farbeVon = (art: DurchgangArt): Ausgangfarbe | null => { const i = AUSGAENGE.findIndex((d) => d.art === art); return art === 'grabung' ? 3 : art === 'wurmloch' ? 5 : i < 0 ? null : (i % 3) as Ausgangfarbe; };
/** Vor diesen Durchgang, auf der Seite, von der es hinausgeht. */
export function vor(s: Sicht, art: DurchgangArt, zustand: DurchgangZustand, fortschritt = 0): void {
  const d = DURCHGAENGE.find((x) => x.art === art)!;
  stelle(s, d.a);
  Object.assign(s.durchgaenge[d.nr]!, { zustand, fortschritt, farbe: zustand === 'zu' ? null : farbeVon(art) });
}
/** Vor diesen Weg aus dem Schuhkarton; nur er ist offen, und die Leiter, die es immer ist. */
function amKartonweg(s: Sicht, art: DurchgangArt): void {
  insKarton(s, 0);
  for (const d of KARTONWEGE) s.durchgaenge[d.nr]!.zustand = 'zu';
  vor(s, art, 'offen');
}
/** Das Werkzeug für diesen Ausgang: in der Tasche, oder es liegt auf dieser Ablage. */
export function werkzeug(s: Sicht, fuer: AusgangArt, liegtAuf: number | null = null): void {
  const art = WERKZEUG_FUER[fuer], { x, y, z } = ABLAGEN[liegtAuf ?? 0]!;
  s.werkzeuge = [...s.werkzeuge.filter((w) => w.art !== art), { art, farbe: farbeVon(fuer)!, x, y, z, da: liegtAuf === null }];
}
/** Was die Menschen über die Ausgänge wissen: Diese drei gehen auf, die anderen sind vernagelt. */
export function kenntAusgaenge(s: Sicht, ...moeglich: AusgangArt[]): void {
  for (const d of AUSGAENGE) Object.assign(s.durchgaenge[d.nr]!, moeglich.some((a) => a === d.art) ? { zustand: 'verriegelt', farbe: farbeVon(d.art) } : { zustand: 'zu', farbe: null });
}
/** Das Werkzeug sitzt schon an diesem Ausgang. */
export const steckt = (s: Sicht, art: AusgangArt): void => { s.durchgaenge.find((d) => DURCHGAENGE[d.nr]!.art === art)!.drin = true; };
/** Vor einem Ausgang mit Schlössern, und alle Schlüssel und das Werkzeug sind da. */
function riegel(s: Sicht, art: AusgangArt, auf = 0, fortschritt = 0): void {
  vor(s, art, 'verriegelt', fortschritt); werkzeug(s, art); steckt(s, art);
  s.durchgaenge.find((d) => DURCHGAENGE[d.nr]!.art === art)!.auf = auf;
  alleSchluessel(s);
}
/** Einmal erwischt und wieder im Schuhkarton. */
export function insKarton(s: Sicht, id: MenschId): void {
  Object.assign(s.stand.find((x) => x.id === id)!, { lage: 'karton', faenge: 1 });
  const m = s.menschen.find((x) => x.id === id);
  if (m) Object.assign(m, STARTPLAETZE[id], { zustand: 'steht', gang: null });
  // Seit dem ersten Fang ist das Loch vom Anfang zugeklebt, und einer der anderen Wege ist offen.
  if (s.durchgaenge[STARTLOCH.nr]!.zustand === 'zu') return;
  s.durchgaenge[STARTLOCH.nr]!.zustand = 'zu';
  if (KARTONWEGE.every((d) => s.durchgaenge[d.nr]!.zustand === 'zu')) s.durchgaenge[KARTONWEGE.at(-1)!.nr]!.zustand = 'offen';
}
export function istFrei(s: Sicht, id: MenschId): void {
  s.menschen = s.menschen.filter((m) => m.id !== id);
  s.stand.find((x) => x.id === id)!.lage = 'frei';
}
export function pflicht(s: Sicht, stufe: PflichtStufe, spiel: SpielArt = 'kessel'): void { s.alien.pflicht = { stufe, spiel }; }
/** Eben kaputtgegangen, in dieser Reihenfolge. */
export function kaputt(s: Sicht, ...spiele: Pannenart[]): void { s.alien.pannen = spiele.map((spiel, i) => ({ spiel, seit: s.zeit - 0.5 * (spiele.length - i) })); }

export interface Spielbild { rolle: 'mensch' | 'alien'; aendere: (s: Sicht) => void }
const mensch = (aendere: (s: Sicht) => void): Spielbild => ({ rolle: 'mensch', aendere: (s) => { alleDraussen(s); aendere(s); } });
/** Beim Alien ist die Runde schon ein Weilchen alt, sonst stünde überall noch der Satz vom Anfang. */
const alien = (aendere: (s: Sicht) => void): Spielbild => ({ rolle: 'alien', aendere: (s) => { s.zeit = 60; alleDraussen(s); aendere(s); } });
/** Wen es in der Hand hat, sieht das Alien immer. */
const packt = (s: Sicht, id: MenschId): void => {
  s.alien.traegt = { id, seit: 1 };
  if (!s.menschen.some((m) => m.id === id)) s.menschen.push({ ...frischeSicht('mensch').menschen.find((m) => m.id === id)!, ...s.alien.hand, zustand: 'zappelt' });
};

/** Dieser Ausgang ist offen, und seine Waffe liegt da oder ist in der Hand; die ist dann vor dem Ausgang, der bei `vor` steht. */
export function waffeFuer(s: Sicht, art: AusgangArt, liegt: boolean, davor: AusgangArt | null = null): void {
  const { nr } = DURCHGAENGE.find((d) => d.art === art)!, waffe = WAFFE_FUER[art]!;
  Object.assign(s.durchgaenge[nr]!, { zustand: 'offen', entdeckt: true, farbe: farbeVon(art) });
  s.waffen = [...s.waffen.filter((w) => w.art !== waffe), { art: waffe, durchgang: nr, ...WAFFENPLAETZE[waffe], lage: liegt ? 'liegt' : 'hand', seit: s.zeit - 1 }];
  if (!liegt) { s.alien.waffe = { art: waffe, seit: s.zeit - 1 }; s.alien.geste = 'heben'; }
  if (davor) Object.assign(s.alien.hand, STATIONEN[WAFFE_FUER[davor]!]);
}
/** Der erste Mensch rennt durch den Garten. Im Offenen sieht ihn dort auch das Alien, das sonst nur sieht, wer im selben Zimmer ist. */
export function imGarten(s: Sicht): void {
  const m = s.menschen[0] ?? structuredClone(frischeSicht('mensch').menschen[0]!);
  s.menschen[0] = Object.assign(m, { x: 30, y: 0, z: -4, gang: null, zustand: 'laeuft' });
}
export const SPIELBILDER = {
  /** Wie jede Runde beginnt: im Schuhkarton. */
  mensch: { rolle: 'mensch', aendere: () => undefined },
  versteckt: mensch((s) => { ich(s).geheim = { verdeckt: true, gedeckt: false }; }),
  gedeckt: mensch((s) => { ich(s).geheim = { verdeckt: false, gedeckt: true }; }),
  aufgedeckt: mensch((s) => { s.alien.geste = 'heben'; s.alien.hand = { x: ich(s).x, y: 2.4, z: ich(s).z }; }),
  kasten: mensch((s) => vorKasten(s)),
  schloss: mensch((s) => { vorKasten(s); s.kaesten[1]!.fortschritt = 1 / 3; knackt(s, { art: 'kasten', nr: 1 }, 'schloss'); }),
  tresor: mensch((s) => { vorKasten(s); s.kaesten[1]!.auf = 1; knackt(s, { art: 'kasten', nr: 1 }, 'tresor'); }),
  draht: mensch((s) => { riegel(s, 'klappe', 1, 0.4); knackt(s, { art: 'ausgang', nr: KLAPPE }, 'draht'); }),
  wippe: mensch((s) => { riegel(s, 'klappe', 2, 0.5); knackt(s, { art: 'ausgang', nr: KLAPPE }, 'wippe'); }),
  schluesselFehlen: mensch((s) => { vor(s, 'klappe', 'verriegelt'); werkzeug(s, 'klappe'); steckt(s, 'klappe'); }),
  /** Schlüssel fehlen noch, aber das Werkzeug kann schon hinein. */
  ansetzen: mensch((s) => { vor(s, 'mauerloch', 'verriegelt'); werkzeug(s, 'mauerloch'); s.schluessel.da = 3; }),
  werkzeugFehlt: mensch((s) => vor(s, 'mauerloch', 'verriegelt')),
  vernagelt: mensch((s) => vor(s, 'oberlicht', 'zu')),
  /** Ein Werkzeug steckt schon, eines ist in der Tasche, eines liegt noch herum, und alle drei Ausgänge sind gefunden. */
  taschen: mensch((s) => { kenntAusgaenge(s, 'klappe', 'mauerloch', 'luke'); werkzeug(s, 'klappe'); steckt(s, 'klappe'); werkzeug(s, 'mauerloch', 5); werkzeug(s, 'luke'); }),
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
  grabung: mensch((s) => vor(s, 'grabung', 'offen')),
  toilette: mensch((s) => vor(s, 'toilette', 'offen')),
  unterwegs: mensch((s) => { ich(s).gang = 2; ich(s).zustand = 'kriecht'; }),
  hand: mensch((s) => { ich(s).zustand = 'zappelt'; packt(s, 0); }),
  imKarton: mensch((s) => insKarton(s, 0)),
  /** Oben vor je einem der Wege aus dem Schuhkarton. */
  kartonrolle: mensch((s) => amKartonweg(s, 'bodenloch')),
  kartonloch: mensch((s) => amKartonweg(s, 'wandloch')),
  kartonseil: mensch((s) => amKartonweg(s, 'seil')),
  /** Vor der Leiter und halb hinauf. */
  kartonleiter: mensch((s) => { insKarton(s, 0); vor(s, 'leiter', 'offen'); }),
  aufLeiter: mensch((s) => { insKarton(s, 0); stelle(s, { ...LEITER.a, y: PAPPE.hoehe / 2 }); ich(s).gang = LEITER.nr; ich(s).zustand = 'klettert'; }),
  garten: mensch((s) => { alleSchluessel(s); stelle(s, { x: 30, y: 0, z: -4 }); }),
  klettert: mensch((s) => { alleSchluessel(s); stelle(s, { x: 44.2, y: 0.9, z: -6 }); ich(s).zustand = 'klettert'; s.ich.figur!.klettert = { x: -1, z: 0, seit: 0.5, schwung: 0, folge: 0, patzer: 0, spaet: false }; }),
  unterLoch: mensch((s) => stelle(s, { x: LOECHER[4]!.x, y: -TIEFE, z: LOECHER[4]!.z })),
  tunnel: mensch((s) => { const [a, b] = LOECHER; stelle(s, { x: (a!.x + b!.x) / 2, y: -TIEFE, z: (a!.z + b!.z) / 2 }); }),
  horcht: mensch((s) => { s.alien.horcht = { x: ich(s).x + 12, z: ich(s).z, seit: s.zeit }; }),
  frei: mensch((s) => istFrei(s, 0)),
  liegt: mensch((s) => { ich(s).zustand = 'geworfen'; s.ich.figur!.liegt = 1; }),
  /** Das Alien hat ihn geschleudert, und er hat noch nicht gedrückt. */
  geschleudert: mensch((s) => { ich(s).zustand = 'geworfen'; Object.assign(s.ich.figur!, { liegt: 6, aufrappeln: { rest: WURF.liegen - WURF.aufrappeln.schnellstens, um: 0 } }); }),
  panne: mensch((s) => { s.zeit = 40; kaputt(s, 'kabel'); }),
  weg: mensch((s) => pflicht(s, 'geht')),
  kommt: mensch((s) => pflicht(s, 'kommt')),
  endspurt: mensch((s) => { s.zeit = 230; s.uhr = { ...s.uhr, phase: 'endspurt', rest: 40 }; }),
  verlaengerung: mensch((s) => { s.zeit = 340; s.uhr = { ...s.uhr, phase: 'verlaengerung', rest: 140 }; }),
  /** Alles zugleich: einer im Schuhkarton, einer draußen, ein Ausgang fast geknackt, und das Alien kommt zurück. */
  voll: mensch((s) => { insKarton(s, 1); istFrei(s, 2); riegel(s, 'klappe', 2, 0.7); kaputt(s, 'kabel', 'socken'); pflicht(s, 'kommt'); }),

  alien: alien((s) => insKarton(s, 1)),
  alienAusbruch: alien((s) => { alleSchluessel(s); imGarten(s); const { id, x, y, z } = s.menschen[0]!; s.ausbrecher = [{ mensch: id, x, y, z, seit: s.zeit }]; }),
  alienPanne: alien((s) => kaputt(s, 'kabel')),
  alienPannen: alien((s) => kaputt(s, 'fliege', 'socken')),
  alienDampf: alien((s) => kaputt(s, 'kessel', 'suppe')),
  alienGeht: alien((s) => { kaputt(s, 'kabel'); pflicht(s, 'geht', 'kabel'); }),
  alienWeg: alien((s) => {
    // Wie sicht.ts es schickt: Vom Haus bleibt nichts übrig, wer im Schuhkarton sitzt, steht nur noch im Stand.
    insKarton(s, 1); pflicht(s, 'weg');
    s.menschen = [];
  }),
  alienZurueck: alien((s) => pflicht(s, 'kommt')),
  alienTraegt: alien((s) => packt(s, 2)),
  alienFaust: alien((s) => { s.alien.eigen = { griffPause: 0.4, schlagPause: SCHLAG.pause, horchPause: 0 }; }),
  alienHaelt: alien((s) => { s.alien.haelt = { nr: 4, seit: 59 }; s.alien.geste = 'heben'; }),
  alienWaffeLiegt: alien((s) => waffeFuer(s, 'klappe', true)),
  alienWaffeHand: alien((s) => waffeFuer(s, 'klappe', false)),
  alienWaffeDavor: alien((s) => waffeFuer(s, 'klappe', false, 'klappe')),
  alienWaffeFalsch: alien((s) => { waffeFuer(s, 'gitter', true); waffeFuer(s, 'klappe', false, 'gitter'); }),
  alienFlitzer: alien((s) => { s.alien.flitzer = { seit: 59 }; s.alien.geste = 'heben'; s.flitzer = { ...s.alien.hand, winkel: 0, tempo: 0, lage: 'hand', fahrer: null }; }),
} satisfies Record<string, Spielbild>;
export type Bildname = keyof typeof SPIELBILDER;
/** Fertige Sicht zu einem dieser Bilder. */
export function bildsicht(name: Bildname): Sicht {
  const b: Spielbild = SPIELBILDER[name], s = frischeSicht(b.rolle);
  b.aendere(s);
  return s;
}
