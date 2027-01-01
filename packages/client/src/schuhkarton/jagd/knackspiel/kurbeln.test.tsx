/** Das Schnellkurbeln am Damm: im Ring kreisen oder tippen, was der Ring dabei zeigt, und wie viel davon über die Leitung geht. */
import { knackSchritt, knackZug, neueKnackaufgabe } from '@brauweg/schuhkarton-kern/jagd/knack/index';
import type { KnackZug, KurbelAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { setzeGeraet, vergissGeraet } from '../eingabe/geraet';
import { EIGENE_HAND } from '../modelle/wildgarten/kurbelblick';
import { Knackspiel } from './Knackspiel';
import { Drehsinn } from './Kurbeln';

const Z = KNACK.kurbeln;
let gesendet: { zug: KnackZug; um: number }[], jetzt: number, bild: Map<number, FrameRequestCallback>, server: KurbelAufgabe, laut: number, zeichne: () => void;
/** Ein Bild: der Server wertet, was kam, und schickt seinen Stand zurück. */
function bilder(n: number, je: (i: number) => void = () => undefined): void {
  for (let i = 0; i < n; i++) act(() => { jetzt += 1 / 60; je(i); if (knackSchritt(server, jetzt - 0.45) === 'laut') laut++; const alle = [...bild.values()]; bild.clear(); for (const f of alle) f(jetzt * 1000); zeichne(); });
}
const ring = (): HTMLElement => document.querySelector('.skk-ring')!, ohr = (): HTMLElement => document.querySelector('.skk-ohr')!;
/** Der Finger im Ring, `w` in Umdrehungen ab oben im Uhrzeigersinn; die Mitte liegt bei 100, 100. */
const finger = (art: 'pointerDown' | 'pointerMove' | 'pointerUp', w: number): void => { fireEvent[art](ring(), { pointerId: 3, pointerType: 'touch', button: 0, clientX: 100 + 70 * Math.sin(w * 2 * Math.PI), clientY: 100 - 70 * Math.cos(w * 2 * Math.PI) }); };
const taste = (): void => { fireEvent.keyDown(document.body, { code: 'Space' }); fireEvent.keyUp(document.body, { code: 'Space' }); };

beforeEach(() => {
  gesendet = []; jetzt = 10; laut = 0; bild = new Map(); setzeSprachwahl('de');
  let n = 0;
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { bild.set(++n, f); return n; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { bild.delete(id); });
  vi.spyOn(performance, 'now').mockImplementation(() => jetzt * 1000);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 200));
  server = neueKnackaufgabe('kurbeln', () => 0.5, jetzt) as KurbelAufgabe;
  const karte = () => <Knackspiel stelle={{ knack: { ziel: { art: 'ausgang', nr: 52 }, aufgabe: server, nr: gesendet.length, gesperrtBis: 0 }, riegel: 3, auf: 2, fortschritt: server.geschafft / Z.umdrehungen }} zeit={() => jetzt}
    schicke={(z) => { gesendet.push({ zug: structuredClone(z), um: jetzt }); if (knackZug(server, z, z.um) === 'laut') laut++; return gesendet.length; }} />;
  const { rerender } = render(karte());
  zeichne = () => rerender(karte());
  bilder(20);
});
afterEach(() => { cleanup(); vergissGeraet(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Kurbeln am Damm', () => {
  it.each([['im Uhrzeigersinn', 1], ['andersherum', -1]])('wer %s im Ring kreist, dreht die Kurbel mit und ist in sechs bis acht Sekunden durch', (_n, sinn) => {
    finger('pointerDown', 0.3);
    const ab = jetzt, stand = EIGENE_HAND.kurbel;
    for (let i = 1; server.geschafft < Z.umdrehungen; i++) { expect(i).toBeLessThan(600); bilder(1, () => finger('pointerMove', 0.3 + (sinn * i * 1.8) / 60)); }
    expect(jetzt - ab).toBeGreaterThan(6); expect(jetzt - ab).toBeLessThan(8);
    // Der Griff liegt unter dem Finger, in dessen Richtung.
    expect((EIGENE_HAND.kurbel - stand) / (jetzt - ab)).toBeCloseTo(sinn * 1.8, 0);
    expect(laut).toBe(0);
    expect(gesendet.length / (jetzt - ab), 'gebündelt').toBeLessThan(13);
    expect(JSON.stringify(gesendet.at(-1)!.zug).length).toBeLessThan(70);
  }, 20_000);
  it.each([['auf die Karte', () => { const k = document.querySelector('.skk')!; fireEvent.pointerDown(k, { pointerId: 1, button: 0 }); fireEvent.pointerUp(k, { pointerId: 1, button: 0 }); }], ['auf die Leertaste', taste]])('sechsmal je Sekunde %s getippt geht es genauso', (_n, tippe) => {
    const ab = jetzt;
    for (let i = 0; server.geschafft < Z.umdrehungen; i++) { expect(i).toBeLessThan(60); tippe(); bilder(10); }
    expect(jetzt - ab).toBeGreaterThan(5); expect(jetzt - ab).toBeLessThan(8); expect(laut).toBe(0);
  }, 20_000);
  it('der Ring ist grün, solange es schnell genug ist, zittert, kurz bevor es quietscht, und das Ohr kommt erst, wenn das Alien es hörte', () => {
    expect(ring().dataset.lage).toBe('wartet');
    finger('pointerDown', 0);
    bilder(150, (i) => finger('pointerMove', (i * 2) / 60));
    expect(ring().dataset.lage).toBe('schnell');
    const lagen: string[] = [];
    bilder(60, () => { if (server.quietschUm === null) lagen.push(ring().dataset.lage!); });
    // Das Gerät weiß vom Quietschen einen Augenblick vor dem Server.
    expect([...new Set(lagen)].slice(0, 2)).toEqual(['schnell', 'knapp']);
    expect(laut).toBe(1); expect(ohr().hidden).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('Zu langsam! Es quietscht.');
    server.gehoertUm = server.quietschUm; bilder(2);
    expect(ohr().hidden).toBe(false);
    bilder(120); expect(ohr().hidden).toBe(true); expect(screen.getByRole('status').textContent).toBe('Kurbel, so schnell du kannst!');
    // Nichts ist gesperrt und nichts verloren: Der nächste Dreh zählt sofort.
    const war = server.geschafft; finger('pointerMove', 0.2); finger('pointerMove', 0.4); bilder(10); expect(server.geschafft).toBeGreaterThan(war);
  });
  it('Wackeln auf der Stelle kurbelt nicht, und nach einem Wechsel der Richtung zählt es wieder', () => {
    const d = new Drehsinn();
    let weit = 0;
    for (let i = 0; i < 200; i++) weit += d.weiter(i % 2 ? -0.1 : 0.1);
    expect(weit).toBeCloseTo(0.1, 5);
    for (let i = 0; i < 20; i++) weit += d.weiter(-0.1);
    expect(weit).toBeGreaterThan(1.6); expect(weit).toBeLessThan(1.95);
  });
  it('am Controller steht da, welcher Knopf es ist', () => { act(() => setzeGeraet('pad')); expect(document.querySelector('.skk kbd[data-pad]')).not.toBeNull(); });
});
