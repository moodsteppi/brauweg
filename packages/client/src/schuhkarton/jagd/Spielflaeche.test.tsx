/** Die Nähte der Spielfläche gegen eine echte Runde: Knöpfe, Geräusche und Kamera kommen an, eine Reparatur öffnet das Minispiel. */
import { DURCHGAENGE, FLIEGERWEG, GRABUNG, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Aktion, Rolle, Sicht, Pannenart } from '@brauweg/schuhkarton-kern/jagd/typen';
import { versetze } from '@brauweg/schuhkarton-kern/jagd/welt';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const jagd = vi.hoisted(() => ({ start: vi.fn(), entsorgen: vi.fn(), werkfeld: vi.fn() }));
// jsdom hat keine Grafikkarte. Was Szene, Klang und Eingabe tun, prüfen ihre eigenen Tests.
vi.mock('./anschluss', () => ({ starteJagd: jagd.start }));

import { vergissGeraet } from './eingabe/geraet';
import { Probepad } from './eingabe/padprobe';
import { horchePads } from './eingabe/padquelle';
import { Spielablauf } from './spielablauf';
import { Spielflaeche } from './Spielflaeche';
import { Werkfeld } from './werkfeld/werkfeld';
import { Zuschauerkamera } from './zuschauerkamera';

let runde: Runde, ablauf: Spielablauf, getan: Aktion[], rolle: Rolle, kamera: { uebersicht: boolean }, zuschauer: Zuschauerkamera;
const szene = (kameraAlien: { uebersicht: boolean }) => ({ kameraMensch: { gier: 0, blickgier: 0 }, kameraAlien, zuschauer, imBild: () => null, leute: () => [], werkfeld: jagd.werkfeld });
const post = (): void => ablauf.empfange(JSON.parse(JSON.stringify(runde.sichtFuer(rolle === 'alien' ? 0 : 1))) as Sicht, runde.welt.zeit);
/** Ein Takt der Runde, danach ein Blick der Oberfläche. */
const weiter = (): void => act(() => { runde.schritt(); post(); vi.advanceTimersByTime(60); });
function zeige(r: Rolle, stelle: () => void = () => undefined): void {
  rolle = r;
  stelle();
  post();
  render(<Spielflaeche rolle={r} verbunden ablauf={ablauf} tu={(a) => getan.push(a)} onVerlassen={() => undefined} />);
  act(() => { vi.advanceTimersByTime(60); });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  getan = [];
  ablauf = new Spielablauf((a) => getan.push(a));
  runde = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  // Am Anfang ist das Alien fort. Hier geht es darum, was geschieht, wenn es da ist.
  while (runde.welt.alien.pflicht) runde.schritt();
  jagd.entsorgen.mockReset();
  jagd.werkfeld.mockReset();
  kamera = { uebersicht: false };
  zuschauer = new Zuschauerkamera(false);
  jagd.start.mockReset().mockImplementation(() => ({ szene: szene(kamera), entsorgen: jagd.entsorgen }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Knöpfe', () => {
  it('ein Druck unter einem Loch geht hinauf, und der Server nimmt ihn an', () => {
    const { nr, b } = DURCHGAENGE.find((d) => d.art === 'brett')!;
    zeige('mensch', () => { versetze(runde.welt.menschen[0]!, b); Object.assign(runde.welt.durchgaenge[nr]!, { zustand: 'offen', entdeckt: true }); });
    fireEvent.pointerDown(screen.getByRole('button', { name: /Hoch/ }), { button: 0 });
    expect(getan).toEqual([{ art: 'tun' }]);
    runde.handeln(1, getan[0]!);
    expect(runde.welt.menschen[0]!.gang?.nr).toBe(nr);
  });

  it('das ganze Haus schaltet die Kamera des Alien um, und der Knopf weiß, wie sie gerade steht', () => {
    zeige('alien');
    const knopf = (): HTMLElement => screen.getByRole('button', { name: 'Ganzes Haus' });
    fireEvent.pointerDown(knopf(), { button: 0 });
    expect(kamera.uebersicht).toBe(true);
    weiter();
    expect(knopf().getAttribute('aria-pressed')).toBe('true');
    // Mit zwei Fingern wieder heran: Das ging an der Anzeige vorbei.
    kamera.uebersicht = false;
    weiter();
    expect(knopf().getAttribute('aria-pressed')).toBe('false');
  });

  it('wer nicht mehr mitspielt, stellt mit denselben zwei Knöpfen seine Kamera, und der Server erfährt davon nichts', () => {
    zeige('mensch', () => Object.assign(runde.welt.menschen[0]!, { ort: 'raus', faenge: 3 }));
    // Die Szene ist hier nicht echt; ihr erstes Bild muss sie der Kamera trotzdem abverlangen.
    zuschauer.bild(0.05, { zuletzt: null, seiten: 2, wo: () => null });
    const druecke = (name: string): void => { fireEvent.pointerDown(screen.getByRole('button', { name }), { button: 0 }); act(() => { vi.advanceTimersByTime(60); }); };
    druecke('Fliegen');
    expect(zuschauer.art).toBe('frei');
    druecke('Ganzes Haus');
    expect(zuschauer.art).toBe('haus');
    druecke('Folgen');
    expect([zuschauer.art, zuschauer.ziel]).toEqual(['folgen', 'alien']);
    expect(screen.getByRole('button', { name: 'Dem Alien folgen' }).getAttribute('aria-pressed')).toBe('true');
    expect(getan).toEqual([]);
  });

  it.each([
    ['Finger', () => { fireEvent.pointerDown(screen.getByRole('button', { name: 'Springen' }), { button: 0 }); }],
    ['Leertaste', () => { fireEvent.keyDown(document.body, { code: 'Space' }); }],
    ['Maustaste', () => {
      Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => document.body });
      fireEvent.mouseDown(document.body, { button: 0 });
      Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => null });
    }],
    ['Controller', () => {
      const pad = new Probepad(), ab = pad.steck(), horcht = horchePads(), bild = (): void => act(() => { vi.advanceTimersByTime(40); });
      // Der erste Druck sagt nur, dass jetzt der Controller gilt.
      bild(); pad.knopf('hoch'); bild(); pad.knopf('hoch', false); bild(); expect(ablauf.beiAufbruch).not.toHaveBeenCalled();
      pad.knopf('ja'); bild(); ab(); horcht();
    }],
  ])('ein neuer Druck beendet den Film der eigenen Sabotage: %s', (_womit, druecke) => {
    // Mitten auf dem Teppich, wo es nichts zu tun gibt.
    zeige('mensch', () => versetze(runde.welt.menschen[0]!, { x: 12, y: 0, z: 40 }));
    Object.assign(ablauf, { filmt: true, beiAufbruch: vi.fn() });
    druecke();
    expect(ablauf.beiAufbruch).toHaveBeenCalledOnce();
    vergissGeraet();
  });
  it('steht man im Film vor etwas, beendet der Druck nur den Film und tut es nicht', () => {
    const { nr, a } = DURCHGAENGE.find((d) => d.art === 'klappe')!;
    zeige('mensch', () => { versetze(runde.welt.menschen[0]!, a); Object.assign(runde.welt.durchgaenge[nr]!, { zustand: 'offen', entdeckt: true }); });
    Object.assign(ablauf, { filmt: true, beiAufbruch: vi.fn() });
    fireEvent.keyDown(document.body, { code: 'KeyE' });
    expect([ablauf.beiAufbruch, getan]).toEqual([expect.objectContaining({ mock: expect.objectContaining({ calls: [[]] }) }), []]);
    ablauf.filmt = false;
    fireEvent.keyUp(document.body, { code: 'KeyE' }); fireEvent.keyDown(document.body, { code: 'KeyE' });
    expect(getan).toEqual([{ art: 'tun' }]);
  });

  it('Greifen packt zu, wo die Hand gerade ist, auch ins Leere, und der Server nimmt es an', () => {
    zeige('alien', () => { Object.assign(runde.welt.alien.hand, { x: 12, z: 34 }); Object.assign(runde.welt.alien.handZiel, { x: 12, z: 34 }); });
    // Den Ort der Hand kennt der Ablauf aus seinem letzten Bild.
    ablauf.bild(runde.welt.zeit); getan = [];
    fireEvent.pointerDown(screen.getByRole('button', { name: /Greifen/ }), { button: 0 });
    expect(getan).toEqual([{ art: 'greifen', x: 12, z: 34 }]);
    expect(runde.handeln(0, getan[0]!)).toBe(true);
    weiter();
    expect(ablauf.sicht!.alien.greift).toBe(true);
  });

  it('Schlag geht genau einmal an den Server', () => {
    zeige('alien');
    fireEvent.pointerDown(screen.getByRole('button', { name: /Schlag/ }), { button: 0 });
    expect(getan).toEqual([{ art: 'schlag' }]);
    expect(runde.handeln(0, getan[0]!)).toBe(true);
  });

  it('Horchen geht an den Server; wen die Welle verrät und wer nicht im Bild ist, bekommt einen Pfeil', () => {
    zeige('alien');
    fireEvent.pointerDown(screen.getByRole('button', { name: /Horchen/ }), { button: 0 });
    expect(getan).toEqual([{ art: 'horchen' }]);
    expect(runde.handeln(0, getan[0]!)).toBe(true);
    act(() => { jagd.start.mock.calls[0]![0].beiEreignis({ art: 'echo', mensch: 0, x: 26, y: 0, z: 5, um: runde.welt.zeit }); vi.advanceTimersByTime(100); });
    expect(document.querySelectorAll('.skj-echo')).toHaveLength(1);
  });

  it('wen sie gehört hat, der liest es, die anderen nicht', () => {
    // Im Schuhkarton hört das Alien niemanden.
    zeige('mensch', () => versetze(runde.welt.menschen[0]!, { x: 12, y: 0, z: 34 }));
    const satz = (): string | undefined => document.querySelector('.skj-hinweis')?.textContent ?? undefined, gehoert = 'Es hat dich gehört! Weg hier!';
    const echo = (mensch: number): void => act(() => { jagd.start.mock.calls[0]![0].beiEreignis({ art: 'echo', mensch, x: 26, y: 0, z: 5, um: runde.welt.zeit }); vi.advanceTimersByTime(60); });
    echo(1); expect(satz()).not.toBe(gehoert);
    echo(0); expect(satz()).toBe(gehoert);
  });

  it('bricht jemand aus, liest das Alien, ob er rennt oder fliegt', () => {
    for (const [durchgang, satz] of [[GRABUNG.nr, 'Jemand bricht aus!'], [FLIEGERWEG.nr, 'Da fliegt jemand! Greif zu, wenn er tief ist.']] as const) {
      // Wer eben durch die Hauswand ist, steht zwei Sekunden lang in `ausbrecher`; wie er hinauskam, sagt nur das Ereignis.
      zeige('alien', () => { versetze(runde.welt.menschen[0]!, { x: 70, y: 0, z: 51 }); runde.welt.menschen[0]!.draussenSeit = runde.welt.zeit; });
      act(() => { jagd.start.mock.calls.at(-1)![0].beiEreignis({ art: 'ausbruch', mensch: 0, durchgang, x: 66, y: 7, z: 51, um: runde.welt.zeit }); vi.advanceTimersByTime(60); });
      expect(document.querySelector('.skj-hinweis')?.textContent).toBe(satz);
      cleanup();
    }
  });
});

describe('Das Alien repariert', () => {
  /** Etwas ist kaputt, und die Hand steht davor. */
  const stehtVor = (spiel: Pannenart): void => { Object.assign(runde.welt.alien.hand, STATIONEN[spiel]); Object.assign(runde.welt.alien.handZiel, STATIONEN[spiel]); runde.welt.pannen = [{ spiel, seit: runde.welt.zeit }]; };
  const repariere = (): void => { stehtVor('kabel'); expect(runde.handeln(0, { art: 'reparieren', spiel: 'kabel' })).toBe(true); };
  const buehne = (): Element | null => document.querySelector('.skm-finger');

  it('steht die Hand davor, genügt ein Tipp auf den großen Knopf, und der Server nimmt ihn an', () => {
    zeige('alien', () => stehtVor('socken'));
    fireEvent.pointerDown(screen.getByRole('button', { name: /^Reparieren/ }), { button: 0 });
    expect(getan).toEqual([{ art: 'reparieren', spiel: 'socken' }]);
    expect(runde.handeln(0, getan[0]!)).toBe(true);
    expect(runde.welt.alien.pflicht).toMatchObject({ stufe: 'geht', spiel: 'socken' });
  });

  const zu = (): boolean => document.querySelector('.skm')!.hasAttribute('data-zu'), ankunft = (wo: { x: number; y: number } | null): void => act(() => { jagd.start.mock.calls[0]![0].beiAnkunft(wo); });

  it('zeigt die Leiste, sobald die Kamera davorsteht, und räumt danach alles weg', () => {
    zeige('alien');
    expect(buehne()).toBeNull();
    act(() => { repariere(); });
    weiter();
    expect(zu()).toBe(true);
    // Was kaputt ist, steht schon auf dem Hinflug in der Welt.
    expect(jagd.werkfeld.mock.lastCall![0]).toBeInstanceOf(Werkfeld);
    // Wird das Gerät dabei zu langsam, zieht das Angefangene in die neue Szene um.
    act(() => jagd.start.mock.calls[0]![0].beiWechsel(szene(kamera)));
    expect(jagd.werkfeld.mock.lastCall![0]).toBeInstanceOf(Werkfeld);
    ankunft({ x: 0.5, y: 0.47 });
    expect(zu()).toBe(false);
    act(() => { while (runde.welt.alien.pflicht?.stufe !== 'weg') runde.schritt(); });
    weiter();
    expect(buehne()).not.toBeNull();
    // Beim Umdrehen fliegt sie wieder fort. Die Leiste geht dann zu und nicht verloren.
    act(() => { while (runde.welt.alien.pflicht?.stufe !== 'kommt') runde.schritt(); });
    weiter(); ankunft(null);
    expect(zu()).toBe(false);
    act(() => { while (runde.welt.alien.pflicht) runde.schritt(); });
    weiter();
    expect(buehne()).toBeNull();
    expect(jagd.werkfeld.mock.lastCall![0]).toBeNull();
    // Beim Verlassen hört die Spielfläche auf zuzuhören.
    cleanup();
    expect(ablauf.beiSicht).toBeNull();
  });

  it('ohne Grafikkarte fliegt nichts: Dann ist die Leiste gleich da', () => {
    jagd.start.mockImplementation(() => { throw new Error('kein WebGL'); });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    zeige('alien');
    act(() => { repariere(); });
    weiter();
    expect(zu()).toBe(false);
  });

  it('zeigt dem Menschen nie ein Minispiel', () => {
    zeige('mensch');
    act(() => { repariere(); while (runde.welt.alien.pflicht?.stufe !== 'weg') runde.schritt(); });
    weiter();
    expect(buehne()).toBeNull();
  });
});

describe('Bild', () => {
  it('ist das Gerät zu langsam, läuft dieselbe Jagd weiter und bekommt nur eine andere Szene', () => {
    zeige('alien');
    const [v] = jagd.start.mock.calls[0]!, guete = (): string | null => document.querySelector('.sk-spiel')!.getAttribute('data-guete');
    expect(v.guete).toBe('hoch');
    act(() => v.zuLangsam());
    expect(guete()).toBe('hoch');
    const neu = { uebersicht: false };
    act(() => v.beiWechsel(szene(neu)));
    expect(guete()).toBe('niedrig');
    expect([jagd.start.mock.calls.length, jagd.entsorgen.mock.calls.length]).toEqual([1, 0]);
    // Die Knöpfe gehören jetzt zur neuen Szene.
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Ganzes Haus' }), { button: 0 });
    expect([neu.uebersicht, kamera.uebersicht]).toEqual([true, false]);
  });

  it('ohne WebGL steht da, woran es liegt', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    jagd.start.mockImplementation(() => { throw new Error('kein WebGL'); });
    zeige('mensch');
    expect(document.querySelector('.sk-meldung[role=alert]')?.textContent).toMatch(/WebGL|3D/);
  });
});
