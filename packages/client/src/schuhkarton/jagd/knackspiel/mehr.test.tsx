/** Kippkasten, Echo, Halbieren, Schatten und Käfer auf der Karte: mit dem Finger, mit Tasten und mit dem Controller, und was man dabei sieht. Was alle Spiele gemeinsam haben, prüft Knackspiel.test.tsx. */
import type { EchoAufgabe, HalbierAufgabe, KaeferAufgabe, KippAufgabe, SchattenAufgabe, Schritt } from '@brauweg/schuhkarton-kern/jagd/knack/aufgaben';
import { nachbar, wegWeiter } from '@brauweg/schuhkarton-kern/jagd/knack/echo';
import { flaeche } from '@brauweg/schuhkarton-kern/jagd/knack/halbieren';
import { knackZug, knackSchritt, neueKnackaufgabe } from '@brauweg/schuhkarton-kern/jagd/knack/index';
import { falle, loesung } from '@brauweg/schuhkarton-kern/jagd/knack/kippkasten';
import { sitzt, wurf } from '@brauweg/schuhkarton-kern/jagd/knack/schatten';
import type { KnackArt, KnackZug, Knackaufgabe, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, KNACKEN, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';
import { zufallAus } from '@brauweg/schuhkarton-kern/zufall';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { setzeGeraet, vergissGeraet } from '../eingabe/geraet';
import { horchePads } from '../eingabe/padquelle';
import { Probepad } from '../eingabe/padprobe';
import type { Knackstelle } from './knackbuch';
import { Knackspiel } from './Knackspiel';

let gesendet: KnackZug[], jetzt: number, bild: Map<number, FrameRequestCallback>, server: Knackaufgabe, fehler: number;
function warte(sekunden: number): void {
  for (let i = Math.max(1, Math.round(sekunden * 60)); i > 0; i--) act(() => { jetzt += 1 / 60; const alle = [...bild.values()]; bild.clear(); for (const f of alle) f(jetzt * 1000); });
}
/** Zeigt das Spiel. `server` ist eine Aufgabe, auf der jeder Zug so gewertet wird, wie der Server es täte; die Karte bekommt davon nichts zurück. */
function zeige<A extends KnackArt>(art: A, saat = 5): Extract<Knackaufgabe, { art: A }> {
  const aufgabe = neueKnackaufgabe(art, zufallAus(saat * 31), jetzt), stelle: Knackstelle = { knack: { ziel: { art: 'ausgang', nr: 2 }, aufgabe, nr: 0, gesperrtBis: 0 }, riegel: 3, auf: 1, fortschritt: 0 };
  server = structuredClone(aufgabe); fehler = 0;
  render(<Knackspiel stelle={stelle} zeit={() => jetzt} schicke={(z) => { gesendet.push(structuredClone(z)); if (knackZug(server, z, z.um) === 'falsch') fehler++; return gesendet.length; }} />);
  warte(0.3);
  return server as Extract<Knackaufgabe, { art: A }>;
}
const karte = (): HTMLElement => document.querySelector('.skk')!;
const satz = (): string => screen.getByRole('status').textContent!;
const ruf = (): string => document.querySelector('.skk .skj-patzer')!.textContent!;
const taste = (code: string): void => { fireEvent.keyDown(document.body, { code }); fireEvent.keyUp(document.body, { code }); };
const finger = (art: 'pointerDown' | 'pointerMove' | 'pointerUp', [x, y]: Stelle = [0, 0]): void => { fireEvent[art](karte(), { pointerId: 7, pointerType: 'touch', button: 0, clientX: x, clientY: y }); };
const tippe = (ort: Stelle): void => { finger('pointerDown', ort); finger('pointerUp', ort); };
const wisch = (von: Stelle, nach: Stelle): void => { finger('pointerDown', von); finger('pointerMove', [(von[0] + nach[0]) / 2, (von[1] + nach[1]) / 2]); finger('pointerMove', nach); finger('pointerUp', nach); };
const PFEIL: Readonly<Record<Schritt, string>> = { links: 'ArrowLeft', rechts: 'ArrowRight', hoch: 'ArrowUp', runter: 'ArrowDown' };
/** Was der Server zwischen zwei Zügen selbst merkt. */
const laeuft = (): void => { while (knackSchritt(server, jetzt - KNACKEN.leitung) === 'falsch') fehler++; };

beforeEach(() => {
  gesendet = []; jetzt = 10; bild = new Map(); setzeSprachwahl('de');
  let n = 0;
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { bild.set(++n, f); return n; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { bild.delete(id); });
  vi.spyOn(performance, 'now').mockImplementation(() => jetzt * 1000);
  // Ein Punkt auf dem Bildschirm ist eine Einheit der Karte.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, KNACKFELD.b, KNACKFELD.h));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Kippkasten', () => {
  const drehungen = (): unknown[] => gesendet.flatMap((z) => (z.spiel === 'kippkasten' && z.dreh ? [z.dreh] : []));
  it.each([
    ['getippt', (d: number) => tippe(d > 0 ? [320, 60] : [40, 60])], ['mit Pfeilen', (d: number) => taste(d > 0 ? 'ArrowRight' : 'ArrowLeft')],
    ['auf das Kästchen getippt', (d: number) => tippe(d > 0 ? [220, 70] : [140, 70])],
  ])('%s: jede Drehung geht sofort hinaus, und am Ende fällt der Schlüssel heraus', (_, drehe) => {
    const a = zeige('kippkasten') as KippAufgabe, folge = loesung(a, a)!;
    for (const d of folge) { expect(karte().dataset.fertig).toBeUndefined(); drehe(d); warte(0.1); }
    expect(drehungen()).toEqual(folge.map((d) => (d > 0 ? 'rechts' : 'links')));
    // Man sieht ihn noch fallen; dann fragt das Gerät nach, damit der Server es im selben Augenblick wertet.
    expect(karte().dataset.fertig).toBeUndefined();
    warte(KNACK.kippkasten.faellt);
    expect([karte().dataset.fertig, a.raus, fehler]).toEqual(['true', true, 0]);
  });
  it('Gewischt wird wie an einem Rad: oben nach rechts dreht rechtsherum, unten nach rechts linksherum, je Wischer einmal', () => {
    zeige('kippkasten');
    wisch([160, 25], [215, 27]); warte(0.1);
    expect(drehungen()).toEqual(['rechts']);
    cleanup(); gesendet = []; zeige('kippkasten');
    wisch([160, 115], [215, 113]); warte(0.1);
    expect(drehungen()).toEqual(['links']);
    cleanup(); gesendet = []; zeige('kippkasten');
    wisch([150, 70], [215, 70]);
    expect(drehungen()).toEqual(['rechts']);
  });
  it('Im Schleim bleibt er kleben: großes Wort, und danach liegt er wieder am Anfang', () => {
    for (let saat = 1; ; saat++) {
      const a = zeige('kippkasten', saat) as KippAufgabe, d = [1, -1].find((x) => falle(a, { fach: a.fach, dreh: a.dreh + x }).ende === 'klebt');
      if (!d) { cleanup(); continue; }
      const wo = (): string => document.querySelector('.skk-bild > g:last-child')!.getAttribute('transform')!, vorher = wo();
      taste(d > 0 ? 'ArrowRight' : 'ArrowLeft'); warte(0.4);
      expect([ruf(), satz(), fehler]).toEqual(['Klebt!', 'Igitt, Schleim! Von vorn.', 1]);
      expect(wo()).not.toBe(vorher);
      warte(KNACKEN.sperre + 0.3);
      expect(satz()).toBe('Kipp den Schlüssel hinaus!');
      expect([a.fach, a.dreh]).toEqual([a.anfang.fach, a.anfang.dreh]);
      return;
    }
  });
});

describe('Echo', () => {
  const schritte = (): Schritt[] => gesendet.flatMap((z) => (z.spiel === 'echo' ? [z.hin] : []));
  const a = (): EchoAufgabe => server as EchoAufgabe;
  /** Wo dieses Feld auf der Karte liegt: Das Begehbare steht in der Mitte. */
  const ort = (n: number): Stelle => { const da = a().boden.flatMap((b, i) => (b ? [i % 7] : [])), l = (360 - (Math.max(...da) + Math.min(...da) + 1) * 45) / 2; return [l + (n % 7 + 0.5) * 45, 2.5 + (Math.floor(n / 7) + 0.5) * 45]; };
  it('Mit Pfeilen: zur Platte, die Zeit läuft zurück, dann hält das Echo die Tür', () => {
    zeige('echo');
    expect(satz()).toBe('Tritt auf die Platte!');
    for (const h of wegWeiter(a())!) { taste(PFEIL[h]); warte(0.05); }
    expect(satz()).toBe('Dein Echo hält die Tür!');
    const n = gesendet.length;
    taste('ArrowLeft'); taste('ArrowRight'); taste('ArrowUp'); taste('ArrowDown');
    expect(gesendet).toHaveLength(n);
    warte(KNACK.echo.spult);
    for (const h of wegWeiter(a())!) { taste(PFEIL[h]); warte(0.05); }
    expect([a().da, fehler, karte().dataset.fertig]).toEqual([true, 0, 'true']);
  });
  it('Mit dem Finger: Ein Tipp auf die Platte führt Feld für Feld dorthin, und danach geht er nicht von selbst noch einmal los', () => {
    zeige('echo');
    const n = wegWeiter(a())!.length;
    tippe(ort(a().platte));
    expect(schritte()).toHaveLength(1);
    warte(0.15 * n + KNACK.echo.spult + 0.5);
    expect(schritte()).toHaveLength(n);
    expect([a().echo, a().ort]).toEqual([0, a().anfang]);
  });
  it('Vor der geschlossenen Tür bleibt er stehen; erst wer noch einmal darauf tippt, läuft dagegen', () => {
    // Ein Feld, auf dem man ohne Echo bis vor die Tür kommt, ohne über die Platte zu gehen.
    for (let saat = 1; saat < 60; saat++) {
      zeige('echo', saat);
      tippe(ort(a().schluessel)); warte(1.5);
      if (a().echo !== null || schritte().length === 0) { cleanup(); gesendet = []; continue; }
      expect((['links', 'rechts', 'hoch', 'runter'] as const).some((h) => nachbar(a(), a().ort, h) === a().tuer)).toBe(true);
      expect(fehler).toBe(0);
      tippe(ort(a().tuer)); warte(0.05);
      expect([fehler, ruf(), satz()]).toEqual([1, 'Noch zu!', 'Die Tür ist noch zu!']);
      return;
    }
    throw new Error('kein solches Feld');
  });
  it('Wer die Taste liegen lässt, geht weiter, aber nie von selbst gegen die Tür', () => {
    for (let saat = 1; saat < 12; saat++) {
      zeige('echo', saat);
      for (const code of Object.values(PFEIL)) { fireEvent.keyDown(document.body, { code }); if (gesendet.length === 0 || fehler === 0) warte(0.9); fireEvent.keyUp(document.body, { code }); }
      expect(a().echo !== null || schritte().length > 0).toBe(true);
      cleanup(); gesendet = [];
    }
  });
});

describe('Halbieren', () => {
  const a = (): HalbierAufgabe => server as HalbierAufgabe, mitten = (): Stelle => flaeche(a().kleckse[a().geteilt]!).mitte;
  const schnitte = (): KnackZug[] => gesendet.filter((z) => z.spiel === 'halbieren' && z.strich !== null);
  it('Ein Strich durch die Mitte teilt ihn, die Zahlen stehen da; zwei Kleckse, dann ist es offen', () => {
    zeige('halbieren');
    const [x, y] = mitten();
    finger('pointerDown', [x, y - 45]); finger('pointerMove', [x, y + 45]); warte(0.05);
    expect(schnitte()).toHaveLength(0);
    finger('pointerUp', [x, y + 45]);
    expect(schnitte()).toHaveLength(1);
    warte(0.4);
    const zahlen = [...document.querySelectorAll('.skk-prozent > g')].map((g) => Number.parseInt(g.lastElementChild!.textContent!, 10));
    expect(zahlen[0]! + zahlen[1]!).toBe(100);
    expect(zahlen[0]).toBe(a().schnitt!.links);
    warte(KNACK.halbieren.zeigt);
    const [x2, y2] = mitten();
    wisch([x2 - 5, y2 - 45], [x2 + 5, y2 + 45]);
    expect(karte().dataset.fertig).toBeUndefined();
    warte(KNACK.halbieren.zuletzt + 0.05);
    expect([karte().dataset.fertig, a().offen, fehler]).toEqual(['true', true, 0]);
  });
  it('Schief geteilt: großes Wort, die schwerere Seite sinkt; ein Tipper schneidet nichts', () => {
    zeige('halbieren');
    tippe([180, 50]); wisch([180, 50], [188, 56]);
    expect(gesendet).toEqual([]);
    const [x, y] = mitten();
    wisch([x - 40, y - 45], [x - 40, y + 45]); warte(0.4);
    expect([ruf(), satz(), fehler]).toEqual(['Schief!', 'Eine Hälfte ist schwerer!', 1]);
    warte(KNACKEN.sperre);
    expect([satz(), a().geteilt]).toEqual(['Teil den Pudding genau halb!', 0]);
  });
  it('Wer eine Weile nichts tut, bekommt den Schnitt gezeigt, mitten durch den Schwerpunkt; wer gleich schneidet, nie', () => {
    zeige('halbieren');
    const hilfe = document.querySelector('.skk-hilfe')!, [x, y] = mitten();
    expect(hilfe.hasAttribute('data-hilft')).toBe(false);
    warte(1.4);
    expect(hilfe.hasAttribute('data-hilft')).toBe(true);
    expect(hilfe.getAttribute('transform')).toBe(`translate(${(x - KNACK.halbieren.mitte[0]).toFixed(1)} ${(y - KNACK.halbieren.mitte[1]).toFixed(1)})`);
    finger('pointerDown', [x - 40, y - 45]); finger('pointerMove', [x - 40, y + 45]); finger('pointerUp', [x - 40, y + 45]); warte(3);
    expect(hilfe.hasAttribute('data-hilft')).toBe(false);
  });
  it('Nur mit Tasten: Der erste Druck zeigt die Linie, Pfeile schieben und drehen sie, der nächste schneidet', () => {
    zeige('halbieren');
    const messer = (): string | null => document.querySelector('.skk-messer')!.getAttribute('visibility'), weg = (): string => document.querySelector('.skk-messer > path')!.getAttribute('d')!;
    expect(messer()).toBe('hidden');
    taste('Space'); warte(0.05);
    expect([messer(), gesendet.length]).toEqual(['visible', 0]);
    const vorher = weg();
    fireEvent.keyDown(document.body, { code: 'ArrowRight' }); warte(0.2); fireEvent.keyUp(document.body, { code: 'ArrowRight' });
    const geschoben = weg();
    fireEvent.keyDown(document.body, { code: 'ArrowUp' }); warte(0.2); fireEvent.keyUp(document.body, { code: 'ArrowUp' }); warte(0.02);
    expect(new Set([vorher, geschoben, weg()]).size).toBe(3);
    taste('Space');
    expect(schnitte()).toHaveLength(1);
  });
});

describe('Schatten', () => {
  const a = (): SchattenAufgabe => server as SchattenAufgabe;
  it('Mit dem Finger: Das nächste Ding kommt mit, ohne zu springen; passen alle und bleibt es so, geht es auf', () => {
    zeige('schatten');
    while (a().dinge.some((d) => !sitzt(d))) {
      const nr = a().dinge.findIndex((d) => !sitzt(d)), { ort: [x, y], ziel: [zx, zy] } = a().dinge[nr]!;
      finger('pointerDown', [x + 3, y - 5]); warte(0.1);
      expect(a().dinge[nr]!.ort).toEqual([x, y]);
      for (let i = 1; i <= 6; i++) { finger('pointerMove', [x + 3 + ((zx - x) * i) / 6, y - 5 + ((zy - y) * i) / 6]); warte(1 / 60); }
      finger('pointerUp', [zx + 3, zy - 5]);
      expect(sitzt(a().dinge[nr]!)).toBe(true);
    }
    expect(karte().dataset.fertig).toBeUndefined();
    warte(KNACK.schatten.halten + 0.05);
    expect([karte().dataset.fertig, a().offen, fehler]).toEqual(['true', true, 0]);
  });
  it('Am Schatten gezogen wandert der Schatten mit dem Finger', () => {
    zeige('schatten');
    const vorher = structuredClone(a().dinge), x = wurf(vorher.find((d) => !sitzt(d))!.ort).x, ab: Stelle = [Math.min(330, Math.max(30, x)), 60], hin = ab[0] > 180 ? -30 : 30;
    finger('pointerDown', ab); finger('pointerMove', [ab[0] + hin, 60]); finger('pointerUp', [ab[0] + hin, 60]);
    const bewegt = a().dinge.flatMap((d, i) => (d.ort[0] === vorher[i]!.ort[0] ? [] : [i]));
    expect(bewegt).toHaveLength(1);
    expect(Math.abs(wurf(a().dinge[bewegt[0]!]!.ort).x - wurf(vorher[bewegt[0]!]!.ort).x - hin)).toBeLessThan(0.5);
  });
  it('Mit Tasten: Der erste Druck zeigt, welches gemeint ist, der nächste nimmt das folgende, Ziffern gehen auch, Pfeile ziehen', () => {
    zeige('schatten');
    const wahl = (): number => [...document.querySelectorAll('.skk-sache')].findIndex((e) => e.hasAttribute('data-wahl'));
    expect(wahl()).toBe(-1);
    taste('Space'); warte(0.02);
    const erstes = wahl();
    expect(sitzt(a().dinge[erstes]!)).toBe(false);
    taste('Space'); warte(0.02);
    expect(wahl()).toBe((erstes + 1) % 3);
    taste('Digit1'); warte(0.02);
    expect(wahl()).toBe(0);
    const [x, y] = a().dinge[0]!.ort, code = x > 180 ? 'ArrowLeft' : 'ArrowRight';
    fireEvent.keyDown(document.body, { code }); warte(0.3); fireEvent.keyUp(document.body, { code }); warte(0.05);
    expect(Math.abs(a().dinge[0]!.ort[0] - x)).toBeGreaterThan(20);
    expect(a().dinge[0]!.ort[1]).toBe(y);
  });
});

describe('Käfer', () => {
  const a = (): KaeferAufgabe => server as KaeferAufgabe, feilt = (): boolean[] => gesendet.flatMap((z) => (z.spiel === 'kaefer' ? [z.feilt] : [])).filter((f, i, alle) => f !== alle[i - 1]);
  const blase = (): Element => document.querySelector('.skk-blase')!;
  it.each([
    ['mit dem Finger', () => finger('pointerDown', [80, 80]), () => finger('pointerUp', [80, 80])],
    ['mit der Leertaste', () => fireEvent.keyDown(document.body, { code: 'Space' }), () => fireEvent.keyUp(document.body, { code: 'Space' })],
  ])('%s: feilt, solange gehalten wird; wer bei der großen Blase loslässt, weckt ihn nie', (_, halte, lass) => {
    zeige('kaefer');
    let haelt = false;
    for (let i = 0; i < 700 && !karte().dataset.fertig; i++) {
      // Nur nach dem, was man sieht: Die Blase färbt sich, dann ist gleich Pause.
      const soll = !blase().hasAttribute('data-gleich') && blase().getAttribute('r') !== '0.0';
      if (soll !== haelt) { if (soll) halte(); else lass(); haelt = soll; }
      warte(1 / 60); laeuft();
    }
    expect([karte().dataset.fertig, fehler]).toEqual(['true', 0]);
    expect(feilt().length).toBeGreaterThan(2);
  });
  it('Wer weiterfeilt, weckt ihn: großes Wort, er schaut sich um, und die Feile ruht', () => {
    zeige('kaefer');
    finger('pointerDown', [300, 70]);
    for (let i = 0; i < 200 && !karte().dataset.gesperrt; i++) warte(1 / 60);
    expect([ruf(), satz()]).toEqual(['Geweckt!', 'Er ist wach! Kurz stillhalten.']);
    warte(0.1);
    expect(document.querySelector('.skk-wachkaefer')!.hasAttribute('data-wach')).toBe(true);
    warte(KNACKEN.leitung); laeuft();
    expect([fehler, a().gefeilt]).toEqual([1, 0]);
    warte(KNACKEN.sperre);
    expect(document.querySelector('.skk-wachkaefer')!.hasAttribute('data-wach')).toBe(false);
  });
  it('Mit dem Controller: A halten feilt, loslassen hört auf', () => {
    const pad = new Probepad(), ab = pad.steck(), weg = horchePads();
    setzeGeraet('pad');
    zeige('kaefer');
    pad.knopf('ja'); warte(0.1); pad.knopf('ja', false); warte(0.1);
    expect(feilt().slice(-2)).toEqual([true, false]);
    weg(); ab(); vergissGeraet();
  });
});
