import { neueKnackhand, knackzug } from '@brauweg/schuhkarton-kern/jagd/bots/knacker';
import { MENSCHEN } from '@brauweg/schuhkarton-kern/jagd/bots/werte';
import { wegWeiter } from '@brauweg/schuhkarton-kern/jagd/knack/echo';
import { flaeche } from '@brauweg/schuhkarton-kern/jagd/knack/halbieren';
import { loesung } from '@brauweg/schuhkarton-kern/jagd/knack/kippkasten';
import { gruen, zeigerOrt } from '@brauweg/schuhkarton-kern/jagd/knack/schloss';
import { kurzum, sternwinkel } from '@brauweg/schuhkarton-kern/jagd/knack/marken';
import { besteLinie } from '@brauweg/schuhkarton-kern/jagd/knack/trennen';
import { staubfeld } from '@brauweg/schuhkarton-kern/jagd/knack/wischen';
import type { DrahtAufgabe, KnackArt, KnackZug, Knackaufgabe, Stelle, WippeAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, KNACK, KNACKEN } from '@brauweg/schuhkarton-kern/jagd/werte';
import { beforeEach, describe, expect, it } from 'vitest';

import { AUFGABEN, bildsicht } from '../proben/spielbilder';
import { ANLAUF, Knackbuch, knackstelle, LEBENSZEICHEN, sammelt, SENDETAKT, type Knackstelle, type Regung, type Sammelzug } from './knackbuch';
import { Knackprobe } from './knackprobe';

const ARTEN = Object.keys(AUFGABEN) as KnackArt[];
let gesendet: KnackZug[], buch: Knackbuch;
const stelle = (aufgabe: Knackaufgabe, mehr: Partial<Knackstelle> = {}, nr = 0, gesperrtBis = 0): Knackstelle =>
  ({ knack: { ziel: { art: 'ausgang', nr: 2 }, aufgabe, nr, gesperrtBis }, riegel: 3, auf: 0, fortschritt: 0, ...mehr });
/** Nimmt das oberste Brett weg: ein Zug, der immer gilt und den man der Aufgabe ansieht. */
const brett = (um: number): KnackZug => ({ spiel: 'latten', nr: 3, um });
const OBEN_WEG = [false, false, false, true], ALLE_DA = [false, false, false, false];
/** Wann der Zeiger nach `ab` mitten im Grünen steht oder weit davon weg. */
function wann(ab: number, drin: boolean, a = AUFGABEN.schloss): number {
  for (let um = ab; ; um += 0.01) { const { von, bis } = gruen(a), weg = Math.abs(zeigerOrt(a, um) - (von + bis) / 2); if (drin ? weg < 0.03 : weg > KNACK.schloss.breite) return um; }
}
const DREHUNGEN = loesung(AUFGABEN.kippkasten, AUFGABEN.kippkasten)!, SCHRITTE = wegWeiter(AUFGABEN.echo)!;
/** Senkrecht durch den Schwerpunkt dieses Kleckses. */
const mitten = (nr: number): [[number, number], [number, number]] => { const [x] = flaeche(AUFGABEN.halbieren.kleckse[nr]!).mitte; return [[x, 0], [x, 100]]; };
/** Die ersten beiden Züge, mit denen es in jedem Spiel vorangeht. */
const ZUEGE: { [A in KnackArt]: (um: number) => [KnackZug, KnackZug] } = {
  schloss: (um) => [{ spiel: 'schloss', um: wann(um, true) }, { spiel: 'schloss', um: wann(wann(um, true) + 0.05, true, { ...AUFGABEN.schloss, treffer: 1 }) }],
  wischen: (um) => [{ spiel: 'wischen', punkte: [40, 35, 160, 35], neu: true, um }, { spiel: 'wischen', punkte: [280, 35], neu: false, um: um + 0.1 }],
  latten: (um) => [{ spiel: 'latten', nr: 3, um }, { spiel: 'latten', nr: 2, um: um + 0.1 }],
  draht: (um) => { const [, b, c] = AUFGABEN.draht.bahn; return [{ spiel: 'draht', punkte: [...b!], um }, { spiel: 'draht', punkte: [...c!], um: um + 0.1 }]; },
  tresor: (um) => [{ spiel: 'tresor', stand: 0.5, um }, { spiel: 'tresor', stand: AUFGABEN.tresor.ort, um: um + 0.1 }],
  merken: (um) => [{ spiel: 'merken', feld: AUFGABEN.merken.ziele[0]!, um }, { spiel: 'merken', feld: AUFGABEN.merken.ziele[1]!, um: um + 0.1 }],
  wippe: (um) => [{ spiel: 'wippe', druck: AUFGABEN.wippe.lage > 0 ? 'links' : 'rechts', um }, { spiel: 'wippe', druck: null, um: um + 0.1 }],
  trennen: (um) => [{ spiel: 'trennen', gewichte: [0.1, -0.2, 0.3], um }, { spiel: 'trennen', gewichte: besteLinie(AUFGABEN.trennen.punkte), um: um + 0.1 }],
  knoten: (um) => [{ spiel: 'knoten', nr: 0, ort: [60, 50], um }, { spiel: 'knoten', nr: 4, ort: [300, 100], um: um + 0.1 }],
  welle: (um) => [{ spiel: 'welle', wellen: 2, hoehe: 30, um }, { spiel: 'welle', ...AUFGABEN.welle.ziel, um: um + 0.1 }],
  kippkasten: (um) => [{ spiel: 'kippkasten', dreh: DREHUNGEN[0]! > 0 ? 'rechts' : 'links', um }, { spiel: 'kippkasten', dreh: DREHUNGEN[1]! > 0 ? 'rechts' : 'links', um: um + 0.1 }],
  echo: (um) => [{ spiel: 'echo', hin: SCHRITTE[0]!, um }, { spiel: 'echo', hin: SCHRITTE[1]!, um: um + 0.1 }],
  halbieren: (um) => [{ spiel: 'halbieren', strich: mitten(0), um }, { spiel: 'halbieren', strich: mitten(1), um: um + KNACK.halbieren.zeigt + 0.05 }],
  schatten: (um) => [{ spiel: 'schatten', nr: 0, ort: [100, 110], um }, { spiel: 'schatten', nr: 2, ort: [250, 120], um: um + 0.1 }],
  kaefer: (um) => [{ spiel: 'kaefer', feilt: true, um }, { spiel: 'kaefer', feilt: false, um: um + 0.1 }],
  // Einen Ruck je Tal, das zweite Mal in der nächsten Welle.
  kurbeln: (um) => [{ spiel: 'kurbeln', um, stand: 0.3 }, { spiel: 'kurbeln', um: um + 0.15, stand: 0.6 }],
  marken: (um) => { const a = AUFGABEN.marken, w = kurzum(sternwinkel(a, um)); return [{ spiel: 'marken', um, winkel: w }, { spiel: 'marken', um: um + 0.6, winkel: kurzum(w - Math.sign(a.tempo) * KNACK.marken.tempo[1] * 0.6) }]; },
  giessen: (um) => [{ spiel: 'giessen', giesst: true, um }, { spiel: 'giessen', giesst: false, um: um + 0.1 }],
  schnitt: (um) => { const [, b, c] = AUFGABEN.schnitt.linie; return [{ spiel: 'schnitt', punkte: [...b!], um }, { spiel: 'schnitt', punkte: [...c!], um: um + 0.2 }]; },
  haken: (um) => { const [[x, y]] = AUFGABEN.haken.bahn as [Stelle]; return [{ spiel: 'haken', ziel: [x + 3, y], um }, { spiel: 'haken', ziel: [x, y + 3], um: um + 0.1 }]; },
  gloeckchen: (um) => [{ spiel: 'gloeckchen', neigung: [0.3, 0], um }, { spiel: 'gloeckchen', neigung: [-0.3, 0], um: um + 0.1 }],
};
const T = 10 + ANLAUF;
/** Die Wippe fiele bis dahin mehrmals, wenn sie schon seit 0 liefe; der Käfer schläft erst jetzt ein, und im Topf wäre kein Wasser mehr. */
const frisch = <A extends KnackArt>(art: A) => ({ ...structuredClone(AUFGABEN[art]), ...((art === 'wippe' || art === 'kaefer' || art === 'giessen') && { seit: 10 }) });

beforeEach(() => { gesendet = []; buch = new Knackbuch((zug) => gesendet.push(structuredClone(zug))); });

describe('Woran geknackt wird', () => {
  it('Kästchen und Ausgang, mit dem Stand für alle', () => {
    expect(knackstelle(bildsicht('mensch'))).toBeNull();
    const s = bildsicht('schloss'), { knack } = s.ich;
    Object.assign(s.kaesten[1]!, { riegel: 3, auf: 1, fortschritt: 0.4 }); Object.assign(s.durchgaenge[2]!, { riegel: 5, auf: 2, fortschritt: 0.6 });
    knack!.ziel = { art: 'kasten', nr: 1 }; expect(knackstelle(s)).toEqual({ knack, riegel: 3, auf: 1, fortschritt: 0.4 });
    knack!.ziel = { art: 'ausgang', nr: 2 }; expect(knackstelle(s)).toEqual({ knack, riegel: 5, auf: 2, fortschritt: 0.6 });
    // Eine Pflanze hat keine Schlösser.
    knack!.ziel = { art: 'pflanze', nr: 0 }; expect(knackstelle(s)).toEqual({ knack, riegel: 0, auf: 0, fortschritt: 0 });
  });
});

describe('Jeder Zug ist sofort zu sehen', () => {
  it.each(ARTEN)('%s: zwei Züge ohne Antwort, und eine späte Antwort ändert am Bild nichts', (art) => {
    const erste = stelle(frisch(art));
    const vorher = structuredClone(erste);
    buch.sicht(erste, 10);
    const [a, b] = ZUEGE[art](T), bilder: Knackaufgabe[] = [];
    for (const z of [a, b]) {
      expect(sammelt(z) ? buch.sammle(z, z.um) : buch.zug(z, z.um)).not.toBe('fehler');
      bilder.push(structuredClone(buch.bild(z.um)!.aufgabe));
    }
    buch.leere(b.um);
    expect(bilder[0]).not.toEqual(frisch(art));
    expect(bilder[1]).not.toEqual(bilder[0]);
    // Die Sicht selbst bleibt, wie sie kam.
    expect(erste).toEqual(vorher);
    // Der Server kennt erst den ersten Zug, dann beide: Es springt nichts zurück.
    const server = new Knackbuch(() => 0);
    server.sicht(erste, 10);
    if (sammelt(gesendet[0]!)) server.sammle(gesendet[0], a.um); else server.zug(gesendet[0]!, a.um);
    buch.sicht(stelle(structuredClone(server.bild(a.um)!.aufgabe), {}, 1), b.um);
    expect(buch.bild(b.um)!.aufgabe).toEqual(bilder[1]);
    buch.sicht(stelle(bilder[1]!, {}, gesendet.length), b.um);
    expect(buch.bild(b.um)!.aufgabe).toEqual(bilder[1]);
  });
  it('ein abgelehnter Zug fällt weg, sobald seine Nummer verbraucht ist', () => {
    buch.sicht(stelle(frisch('latten')), 10);
    buch.zug(brett(T), T);
    expect(buch.bild(T)!.aufgabe).toMatchObject({ weg: OBEN_WEG });
    buch.sicht(stelle(frisch('latten'), {}, 1), T + 0.3);
    expect(buch.bild(T + 0.3)!.aufgabe).toMatchObject({ weg: ALLE_DA });
  });
  it('kommt gar keine Antwort, gilt er nach einer Weile als verloren', () => {
    buch.sicht(stelle(frisch('latten')), 10);
    buch.zug(brett(T), T);
    buch.sicht(stelle(frisch('latten')), T + 1.4);
    expect(buch.bild(T + 1.4)!.aufgabe).toMatchObject({ weg: OBEN_WEG });
    buch.sicht(stelle(frisch('latten')), T + 1.6);
    expect(buch.bild(T + 1.6)!.aufgabe).toMatchObject({ weg: ALLE_DA });
  });
  it('der Balken: was am Riegel steht plus der eigene Anteil, von dem der Server noch nichts weiß, und nie über voll', () => {
    buch.sicht(stelle(frisch('latten'), { fortschritt: 0.5 }), 10);
    buch.zug({ spiel: 'latten', nr: 3, um: T }, T);
    expect(buch.bild(T)!.fortschritt).toBeCloseTo(0.75);
    buch.sicht(stelle({ ...AUFGABEN.latten, weg: OBEN_WEG }, { fortschritt: 0.75 }, 1), T + 0.1);
    expect(buch.bild(T + 0.1)!.fortschritt).toBeCloseTo(0.75);
    buch.zug({ spiel: 'latten', nr: 2, um: T + 0.1 }, T + 0.1); buch.zug({ spiel: 'latten', nr: 1, um: T + 0.2 }, T + 0.2);
    expect(buch.bild(T + 0.2)!.fortschritt).toBe(1);
  });
});

describe('Ein neues Spiel', () => {
  it('nimmt kurz nichts an, auch nicht dasselbe Spiel am nächsten Riegel', () => {
    buch.sicht(stelle(frisch('latten')), 10);
    expect(buch.zug(brett(10.1), 10.1)).toBeNull();
    expect(gesendet).toEqual([]);
    expect(buch.zug(brett(T), T)).toBe('gut');
    const war = buch.spiel;
    buch.sicht(stelle(frisch('latten'), { auf: 1 }, 1), 12);
    expect(buch.spiel).not.toBe(war);
    expect(buch.frei(12.1)).toBe(false);
    expect(buch.frei(12 + ANLAUF)).toBe(true);
  });
  it('der eine Takt, in dem die gelöste Aufgabe schon am nächsten Riegel steht, ist keines', () => {
    buch.sicht(stelle(frisch('tresor')), 10);
    const war = buch.spiel;
    buch.sicht(stelle({ ...AUFGABEN.tresor, offen: true }, { auf: 1 }), 11);
    expect(buch.spiel).toBe(war);
    expect(buch.schritt(11)).toBe('gut');
    expect(buch.schritt(11.02)).toBeNull();
    buch.sicht(stelle(frisch('merken'), { auf: 1 }), 11.05);
    expect(buch.spiel).not.toBe(war);
  });
});

describe('Fehler', () => {
  it('sperrt sofort, und die Sicht hat recht, wie lange', () => {
    buch.sicht(stelle(frisch('schloss')), 10);
    const um = wann(T, false);
    expect(buch.zug({ spiel: 'schloss', um }, um)).toBe('fehler');
    expect(buch.bild(um)!.gesperrt).toBe(true);
    expect(buch.zug({ spiel: 'schloss', um: um + 0.3 }, um + 0.3)).toBeNull();
    expect(gesendet).toHaveLength(1);
    buch.sicht(stelle(frisch('schloss'), {}, 1, um + 0.2 + KNACKEN.sperre), um + 0.4);
    expect(buch.schritt(um + 0.4)).toBeNull();
    expect(buch.bild(um + KNACKEN.sperre + 0.1)!.gesperrt).toBe(true);
    expect(buch.bild(um + KNACKEN.sperre + 0.21)!.gesperrt).toBe(false);
  });
  it('einen, den nur der Server sah, zeigt das nächste Bild, genau einmal', () => {
    buch.sicht(stelle(frisch('merken')), 10);
    buch.sicht(stelle(frisch('merken'), {}, 0, 11.7), 11);
    expect([buch.schritt(11), buch.schritt(11.02), buch.schritt(11.1)]).toEqual(['fehler', null, null]);
  });
  it('der Schlüssel fällt von allein: einmal gemeldet, auch wenn die Sicht erst später davon weiß', () => {
    const a = frisch('wippe') as WippeAufgabe, regungen: { r: Regung; um: number }[] = [];
    buch.sicht(stelle(a), 10);
    const bis = (von: number, ende: number): void => { for (let um = von; um < ende; um += 1 / 60) { const r = buch.schritt(um); if (r) regungen.push({ r, um }); } };
    bis(10, 11.5);
    expect(regungen.map(({ r }) => r)).toEqual(['fehler']);
    const { um } = regungen[0]!;
    expect(buch.bild(um + 0.1)!.gesperrt).toBe(true);
    // Der Server sieht es 0,3 s später und schickt die Aufgabe danach.
    const danach = structuredClone(buch.bild(um + 0.02)!.aufgabe);
    buch = new Knackbuch((zug) => gesendet.push(zug)); regungen.length = 0;
    buch.sicht(stelle(a), 10);
    bis(10, um + 0.3);
    buch.sicht(stelle(danach, {}, 0, um + 0.3 + KNACKEN.sperre), um + 0.3);
    bis(um + 0.3, um + KNACKEN.sperre);
    expect(regungen.map(({ r }) => r)).toEqual(['fehler']);
  });
});

describe('Was hinausgeht', () => {
  it('ein ziehender Finger schickt im Takt, höchstens 24 Punkte, und kein Punkt geht verloren', () => {
    buch.sicht(stelle(frisch('wischen')), 10);
    const punkte: number[] = [], wege: [number, number][] = [];
    let um = T;
    for (let i = 0; i < 480; i++, um += 1 / 240) {
      const p: [number, number] = [i % 360, 35], vorher = gesendet.length;
      punkte.push(...p);
      buch.sammle({ spiel: 'wischen', punkte: p, neu: i === 0, um }, um);
      if (gesendet.length > vorher) wege.push([um, gesendet.length]);
    }
    expect(gesendet[0]).toMatchObject({ punkte: [0, 35], neu: true });
    buch.leere(um);
    expect(gesendet.flatMap((z) => (z.spiel === 'wischen' ? z.punkte : []))).toEqual(punkte);
    expect(Math.max(...gesendet.map((z) => (z.spiel === 'wischen' ? z.punkte.length / 2 : 0)))).toBeLessThanOrEqual(24);
    expect(gesendet.filter((z) => z.spiel === 'wischen' && z.neu)).toHaveLength(1);
    for (let i = 1; i < wege.length; i++) expect(wege[i]![0] - wege[i - 1]![0]).toBeGreaterThan(SENDETAKT - 1e-6);
  });
  it('viele Punkte auf einmal gehen vor dem Takt', () => {
    buch.sicht(stelle(frisch('wischen')), 10);
    for (let i = 0; i < 60; i++) buch.sammle({ spiel: 'wischen', punkte: [i * 5, 105], neu: i === 0, um: T }, T);
    buch.leere(T);
    expect(gesendet.map((z) => (z.spiel === 'wischen' ? z.punkte.length / 2 : 0))).toEqual([1, 24, 24, 11]);
  });
  it('der Tresor meldet sich in der Zone auch ohne Bewegung und klickt genau einmal auf', () => {
    buch.sicht(stelle(frisch('tresor')), 10);
    buch.sammle({ spiel: 'tresor', stand: AUFGABEN.tresor.ort, um: T }, T);
    expect(gesendet).toHaveLength(1);
    const regungen: Regung[] = [];
    for (let um = T; um < T + 0.6; um += 1 / 60) regungen.push(buch.schritt(um));
    expect(regungen.filter(Boolean)).toEqual(['gut']);
    expect(buch.bild(T + 0.5)).toMatchObject({ fertig: true, fortschritt: 1 });
    expect(gesendet.slice(1).every((z) => z.spiel === 'tresor' && z.stand === AUFGABEN.tresor.ort)).toBe(true);
    expect(gesendet[1]!.um - T).toBeLessThan(LEBENSZEICHEN + 0.02);
  });
  it.each([
    ['trennen', { spiel: 'trennen', gewichte: besteLinie(AUFGABEN.trennen.punkte), um: T }],
    ['knoten', { spiel: 'knoten', nr: 0, ort: [40, 60], um: T }],
    ['welle', { spiel: 'welle', ...AUFGABEN.welle.ziel, um: T }],
  ] as const)('%s: Bleibt es dabei, meldet es sich ohne Bewegung und geht genau einmal auf', (art, zug) => {
    const a = frisch(art);
    // Frei liegende Knöpfe reihum, bis auf den einen, der noch quer hängt.
    if (a.art === 'knoten') a.knoepfe = [[300, 70], [120, 30], [200, 30], [280, 40], [200, 115], [120, 115]];
    buch.sicht(stelle(a), 10);
    expect(buch.bild(T)!.aufgabe).toMatchObject({ drinSeit: null });
    buch.sammle(structuredClone(zug) as unknown as Sammelzug, T);
    const regungen: Regung[] = [];
    for (let um = T; um < T + 0.6; um += 1 / 60) regungen.push(buch.schritt(um));
    expect(regungen.filter(Boolean)).toEqual(['gut']);
    // Was es wiederholt, ändert beim Server nichts.
    expect(gesendet.length).toBeGreaterThan(1);
    const server = new Knackbuch(() => 0);
    server.sicht(stelle(structuredClone(a)), 10);
    for (const z of gesendet) if (sammelt(z)) server.sammle(z, z.um);
    expect(server.bild(T + 0.6)!.aufgabe).toEqual(buch.bild(T + 0.6)!.aufgabe);
  });
  it('Knoten: Wechselt der Finger den Knopf, geht der letzte Ort des vorigen noch hinaus; sonst zählt nur der neueste', () => {
    buch.sicht(stelle(frisch('knoten')), 10);
    for (const [nr, x, um] of [[1, 50, T], [1, 60, T + 0.01], [1, 70, T + 0.02], [3, 200, T + 0.03], [3, 210, T + 0.04]] as const) buch.sammle({ spiel: 'knoten', nr, ort: [x, 70], um }, um);
    buch.leere(T + 0.05);
    expect(gesendet.map((z) => z.spiel === 'knoten' && [z.nr, z.ort[0]])).toEqual([[1, 50], [1, 70], [3, 210]]);
  });
  it('die Wippe wiederholt ihren Stand viermal je Sekunde', () => {
    const a = frisch('wippe') as WippeAufgabe, druck = a.lage > 0 ? 'links' as const : 'rechts' as const;
    buch.sicht(stelle(a), 10);
    buch.zug({ spiel: 'wippe', druck, um: T }, T);
    for (let um = T; um < T + 0.6; um += 1 / 60) buch.schritt(um);
    // Vor dem eigenen Druck geht einmal der Stand von eben hinaus: Es war das erste Bild.
    expect(gesendet.map((z) => z.spiel === 'wippe' && z.druck)).toEqual([null, druck, druck, druck]);
    expect(gesendet[3]!.um - gesendet[2]!.um).toBeCloseTo(LEBENSZEICHEN, 1);
  });
});

/**
 * Gerät und Server mit einer Leitung dazwischen. Es spielt ein Bot, der wie ein Mensch danebengreift, und er sieht nur das eigene Bild.
 * Zurück kommt, wann das Gerät einen Fehler zeigte und wann der Server einen gab.
 */
function gegenDenServer(art: KnackArt, verzug: number, saat: number, sekunden = 20, spielt?: (a: Knackaufgabe, um: number) => KnackZug | null) {
  const probe = new Knackprobe(art, saat), hand = neueKnackhand(), hin: [number, () => void][] = [], her: [number, () => void][] = [], gezeigt: number[] = [], gewertet: number[] = [];
  let zahl = saat * 7919, jetzt = 0, takt = 0, nr = 0, spiel = '', versatz: number | null = null, da = false;
  const zufall = (): number => (zahl = (zahl * 16807) % 2147483647) / 2147483647;
  const geraet = new Knackbuch((zug) => { const n = ++nr, z = structuredClone(zug); hin.push([jetzt + verzug, () => probe.nimm(n, z)]); return n; });
  const liefere = (post: [number, () => void][]): void => { while (post.length > 0 && post[0]![0] <= jetzt) post.shift()![1](); };
  for (; jetzt < sekunden; jetzt += 1 / 60) {
    for (; takt * DT <= jetzt; takt++) {
      liefere(hin);
      const s = probe.schritt(), um = takt * DT;
      if (probe.gewertet > gewertet.length) gewertet.push(um);
      her.push([um + verzug, () => { versatz ??= um + verzug - s.zeit; da = s.stelle !== null; if (s.stelle) geraet.sicht(s.stelle, jetzt - versatz - DT); }]);
    }
    liefere(her);
    if (!da) continue;
    const zeit = jetzt - versatz! - DT, b = geraet.bild(zeit)!, zeige = (r: Regung): void => { if (r === 'fehler') gezeigt.push(jetzt); };
    // Am nächsten Riegel fängt auch seine Hand von vorn an.
    if (geraet.spiel !== spiel) { spiel = geraet.spiel; Object.assign(hand, neueKnackhand()); }
    const zug = spielt ? (geraet.frei(zeit) ? spielt(b.aufgabe, zeit) : null) : geraet.frei(zeit) || b.gesperrt ? knackzug(hand, { ziel: { art: 'kasten', nr: 1 }, aufgabe: b.aufgabe, nr: 0, gesperrtBis: b.gesperrt ? zeit + DT : 0 }, zeit, MENSCHEN.leicht, zufall) : null;
    if (zug) zeige(sammelt(zug) ? geraet.sammle(zug, zeit) : geraet.zug(zug, zeit));
    zeige(geraet.schritt(zeit));
  }
  // Was ganz am Ende geschah, war vielleicht noch unterwegs.
  const zaehlt = gezeigt.filter((um) => um < sekunden - 1);
  return { geschafft: probe.zeiten.length, gezeigt: zaehlt, gewertet: gewertet.slice(0, zaehlt.length), mehr: gewertet.slice(zaehlt.length).filter((um) => um < sekunden - 1) };
}

describe('Gerät und Server sind sich einig', () => {
  it.each(ARTEN.flatMap((art) => [0, 60, 150].map((ms) => [art, ms] as const)))('%s bei %i ms je Richtung: jeder Fehler auf beiden Seiten, keiner doppelt', (art, ms) => {
    let geschafft = 0, fehler = 0;
    for (const saat of [3, 11]) {
      const e = gegenDenServer(art, ms / 1000, saat, art === 'kurbeln' ? 45 : undefined);
      expect(e.mehr).toEqual([]);
      expect(e.gewertet).toHaveLength(e.gezeigt.length);
      // Das Gerät zeigt ihn sofort, der Server gibt ihn einen Weg und höchstens einen Takt später.
      e.gezeigt.forEach((um, i) => { expect(e.gewertet[i]! - um).toBeGreaterThan(-DT); expect(e.gewertet[i]! - um).toBeLessThan(ms / 1000 + 2 * DT); });
      geschafft += e.geschafft; fehler += e.gezeigt.length;
    }
    expect(geschafft).toBeGreaterThan(2);
    // Beim Wischen und wo man nur einstellt, kann nichts schiefgehen, an der Kurbel quietscht es nur, und der Sternring summt, und beim Gießen lässt der Bot nichts überlaufen: Das tut unten einer, der nie loslässt.
    if (['wischen', 'tresor', 'trennen', 'knoten', 'welle', 'schatten', 'giessen', 'kurbeln', 'marken'].includes(art)) expect(fehler).toBe(0); else expect(fehler).toBeGreaterThan(0);
  });
  it.each([0, 60, 150])('giessen bei %i ms je Richtung, ohne je loszulassen: Jedes Überlaufen zählt auf beiden Seiten einmal', (ms) => {
    const e = gegenDenServer('giessen', ms / 1000, 5, 20, (a, um) => (a.art === 'giessen' && !a.giesst ? { spiel: 'giessen', giesst: true, um } : null));
    expect(e.gezeigt.length).toBeGreaterThan(3);
    expect(e.mehr).toEqual([]);
    expect(e.gewertet).toHaveLength(e.gezeigt.length);
    e.gezeigt.forEach((um, i) => { expect(e.gewertet[i]! - um).toBeGreaterThan(-DT); expect(e.gewertet[i]! - um).toBeLessThan(ms / 1000 + 2 * DT); });
    expect(e.geschafft).toBe(0);
  });
});

describe('Die Aufgaben in den Proben', () => {
  it('passen zu dem, was hier vorausgesetzt ist', () => {
    expect(staubfeld(0)[1]).toBeLessThan(35);
    expect((AUFGABEN.draht as DrahtAufgabe).bahn).toHaveLength(5);
  });
});
