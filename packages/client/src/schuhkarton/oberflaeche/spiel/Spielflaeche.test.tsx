import { Runde } from '@brauweg/schuhkarton-kern/runde';
import type { Aktion, Sicht } from '@brauweg/schuhkarton-kern/typen';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { holeEinstellungen, setzeEinstellungen } from '../../../klang';
import { kopfAus, type Kopf } from '../../netz';
import { Spielablauf } from '../../spielablauf';
import { Anzeige, type AnzeigeProps, type Tasten } from './Anzeige';
import { lageAus } from './anzeigelage';
import { vergissVibration } from './fuehlbar';
import { Spielflaeche } from './Spielflaeche';

const sicht = (rolle: 'mensch' | 'alien', aendere: (s: Sicht) => void = () => undefined): Sicht => {
  const r = new Runde({ startwert: 3, sitze: [{ rolle: 'alien', name: 'A', bot: rolle !== 'alien' }, { rolle: 'mensch', name: 'M', bot: rolle === 'alien' }, { rolle: 'mensch', name: 'N', bot: true }] });
  for (let i = 0; i < 5; i++) r.schritt();
  const s = structuredClone(r.sichtFuer(rolle === 'alien' ? 0 : 1));
  aendere(s);
  return s;
};
const wuensche = (s: Sicht): void => { s.wuensche.gewaehlt = ['weich', 'spielen']; s.wuensche.erfuellt = [false, false]; };
let getan: Aktion[], tasten: Tasten;
const zeige = (s: Sicht, mehr: Partial<AnzeigeProps> = {}): { neu: (x: Sicht) => void } => {
  tasten = { zeichen: () => undefined, ziffer: () => false, geschenk: () => undefined, pruefen: () => undefined };
  const bau = (x: Sicht): React.ReactElement => (
    <Anzeige kopf={kopfAus(x)} verbindung="offen" lage={lageAus(x, x.moebel[0] ?? null)} druck="los" tasten={tasten} tu={(a) => getan.push(a)}
      onRunter={() => undefined} onHoch={() => undefined} onVerlassen={() => undefined} geraeusche={null} {...mehr} />);
  const r = render(bau(s));
  return { neu: (x) => r.rerender(bau(x)) };
};
const knopf = (name: RegExp | string): HTMLElement => screen.getByRole('button', { name });
const druecke = (name: RegExp | string): void => { fireEvent.pointerDown(knopf(name)); };

beforeEach(() => { getan = []; localStorage.clear(); vergissVibration(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Mensch', () => {
  const wahl = (s: Sicht): void => {
    s.wuensche = { gewaehlt: [], erfuellt: [], geheim: { angebot: ['weich', 'spielen', 'geraeusch', 'staerkung'], stimmen: {} } };
  };

  it('zeigt Uhr, Ton, Wünsche und genau zwei Tatknöpfe', () => {
    zeige(sicht('mensch', wuensche));
    expect(screen.getByRole('timer')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Eure Wünsche' })).toBeInTheDocument();
    expect(screen.getAllByRole('button').map((b) => b.className)).toEqual(['sks-uhr', 'sks-ton', 'sks-klein', 'sks-tat']);
  });

  it('eine Stimme gilt sofort und weicht nach einer Sekunde wieder dem Server', () => {
    vi.useFakeTimers();
    zeige(sicht('mensch', wahl));
    druecke(/Weich/);
    expect(getan).toEqual([{ art: 'wunsch', wunsch: 'weich' }]);
    expect(knopf(/Weich/)).toHaveAttribute('aria-pressed', 'true');
    act(() => { vi.advanceTimersByTime(1100); });
    expect(knopf(/Weich/)).toHaveAttribute('aria-pressed', 'false');
  });

  it('mehr als zwei Stimmen schickt der Knopf gar nicht erst', () => {
    zeige(sicht('mensch', wahl));
    act(() => { tasten.ziffer(1); });
    act(() => { tasten.ziffer(2); });
    act(() => { tasten.ziffer(3); });
    expect(getan).toHaveLength(2);
  });

  it('warnt vor der Hand und vor dem Kippen in Worten', () => {
    const s = sicht('mensch', (x) => { wuensche(x); x.teile['alien-hand'] = { anlauf: { art: 'mensch', x: 1, z: 1, anteil: 0.2 }, ziel: x.ich.mensch }; });
    const { neu } = zeige(s);
    expect(screen.getByRole('alert')).toHaveTextContent('Die Hand greift nach dir!');
    neu(sicht('mensch', (x) => { wuensche(x); x.teile.kippen = { ankuendigung: -1 }; }));
    expect(screen.getByRole('alert')).toHaveTextContent('kippt nach rechts');
    neu(sicht('mensch', wuensche));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Q und Ziffer geben eines von vier Zeichen', () => {
    zeige(sicht('mensch', wuensche));
    act(() => tasten.zeichen());
    expect(within(screen.getByRole('group')).getAllByRole('button')).toHaveLength(4);
    act(() => { tasten.ziffer(3); });
    expect(getan).toEqual([{ art: 'zeichen', zeichen: 'leise' }]);
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('der Knopf sagt, was Tippen und was Halten tut', () => {
    const s = sicht('mensch', (x) => { x.teile['handeln-mensch'] = { knopf: { [String(x.ich.mensch)]: { tippen: 'feder', halten: 'ziehen', stand: null } } }; });
    zeige(s);
    expect(knopf(/Feder holen/)).toHaveTextContent('Halten: Ziehen');
    cleanup();
    zeige(s, { druck: 'haelt' });
    expect(knopf(/^Ziehen/)).toHaveTextContent('gedrückt halten');
  });

  it.each([['weg', { schautWeg: true }], ['schlaeft', { wach: false }]] as const)('zeigt den Blick „%s“ als Rand und sagt ihn Vorlesern', (blick, alien) => {
    zeige(sicht('mensch', (s) => Object.assign(s.alien, alien)));
    expect(document.querySelector('.sks-rand')).toHaveAttribute('data-blick', blick);
    expect(document.querySelector('.sks-rand .sks-vorleser')).not.toBeEmptyDOMElement();
  });
});

describe('Alien', () => {
  it('das Regal steht sofort da, drei Dinge mit je einem Satz, und schenkt', () => {
    zeige(sicht('alien', wuensche));
    druecke(/Geschenk/);
    expect(getan).toEqual([{ art: 'regal', auf: true }]);
    const karten = document.querySelectorAll('.sks-regal .sks-karte');
    expect(karten).toHaveLength(3);
    fireEvent.pointerDown(screen.getByRole('tab', { name: /Spiel/ }));
    druecke(/^Ball/);
    expect(getan.at(-1)).toEqual({ art: 'schenken', wunsch: 'spielen', ding: 'ball' });
    expect(document.querySelector('.sks-regal')).toBeNull();
  });

  it('prüft das Möbel unter der Hand, und nur solange noch etwas übrig ist', () => {
    const s = sicht('alien', wuensche);
    zeige(s);
    act(() => tasten.pruefen());
    expect(getan).toEqual([{ art: 'pruefen', moebel: lageAus(s, s.moebel[0]!).ziel!.id }]);
    cleanup(); getan = [];
    zeige(sicht('alien', (x) => { wuensche(x); x.alien.eigen!.pruefungenRest = 0; }));
    expect(knopf(/Prüfen|prüfen/)).toBeDisabled();
    act(() => tasten.pruefen());
    expect(getan).toEqual([]);
  });

  it('ohne Möbel unter der Hand sagt es, was fehlt, statt zu verpuffen', () => {
    zeige(sicht('alien', (s) => { wuensche(s); s.moebel = []; }));
    druecke(/Prüfen/);
    expect(getan).toEqual([]);
    expect(screen.getByText('Halt die Hand erst über ein Möbel.')).toBeInTheDocument();
  });

  it('Kippen, Schütteln und Wand stehen nur da, wenn die Regel sie erlaubt', () => {
    zeige(sicht('alien', (s) => { wuensche(s); s.alien.eigen!.kippenFrei = false; s.teile.paket = { schuettelnFrei: false }; }));
    expect(screen.queryByRole('button', { name: /Kippen/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Schütteln/ })).toBeNull();
    expect(knopf(/Wand ab/)).toBeInTheDocument();
    act(() => { expect(tasten.ziffer(3)).toBe(true); });
    expect(getan).toEqual([]);
    cleanup();
    zeige(sicht('alien', (s) => { wuensche(s); s.alien.eigen!.kippenFrei = true; s.alien.waende.links = 1; s.alien.haelt = { art: 'moebel', id: 1, seit: 0 }; }));
    expect(screen.queryByRole('button', { name: /Kippen/ })).toBeNull();
    druecke(/Wand zu/);
    expect(getan).toEqual([{ art: 'wand', wand: 'links', hoch: false }]);
  });

  it('3, 4 und 5 kippen, schütteln und heben die nächste Wand', () => {
    const s = sicht('alien', (x) => {
      wuensche(x);
      x.alien.eigen!.kippenFrei = true;
      const m = x.moebel[0]!;
      Object.assign(m, { zustand: 'normal', getragenVon: null, inDerHand: false, auf: null });
      for (const o of x.moebel) if (o.auf === m.id) o.auf = null;
      x.wege.paket.kiste = m.id;
      x.teile.paket = { schuettelnFrei: true };
    });
    zeige(s, { lage: lageAus(s, { x: 0.2, z: 2 }) });
    act(() => { tasten.ziffer(3); tasten.ziffer(4); tasten.ziffer(5); });
    expect(getan).toEqual([{ art: 'kippen', richtung: -1 }, { art: 'schuetteln', moebel: s.moebel[0]!.id }, { art: 'wand', wand: 'links', hoch: true }]);
  });

  it('blind: keine Tatknöpfe, dafür Geräusche nach Zimmer', () => {
    zeige(sicht('alien', (s) => { s.blind = true; s.uhr.phase = 'nacht'; s.alien.wach = false; s.laerm.grob = [{ zimmer: 1, stufe: 3, um: s.zeit }]; }));
    expect(screen.getAllByRole('button').map((b) => b.className)).toEqual(['sks-uhr', 'sks-ton']);
    expect(screen.getByRole('img', { name: 'Geräusch aus Zimmer 1' }).children).toHaveLength(3);
  });
});

describe('Menü', () => {
  it('Escape öffnet es, Vibration lässt sich ausschalten', () => {
    Object.defineProperty(navigator, 'vibrate', { value: vi.fn(() => true), configurable: true });
    zeige(sicht('mensch', wuensche));
    fireEvent.keyDown(window, { key: 'Escape' });
    const schalter = screen.getByRole('switch');
    fireEvent.click(schalter);
    expect(schalter).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(knopf('Weiterspielen'));
    expect(screen.queryByRole('dialog')).toBeNull();
    Reflect.deleteProperty(navigator, 'vibrate');
  });
});

describe('Tonregler', () => {
  const regler = (name: string): HTMLElement => screen.getByRole('slider', { name });
  it('stellt Musik und Geräusche getrennt, in der gemeinsamen Einstellung von brauweg', () => {
    setzeEinstellungen({ musik: 50, sounds: 80 });
    zeige(sicht('mensch', wuensche));
    druecke('Ton');
    expect(regler('Musik')).toHaveValue('50');
    fireEvent.change(regler('Musik'), { target: { value: '15' } });
    expect(holeEinstellungen()).toMatchObject({ musik: 15, sounds: 80 });
    fireEvent.change(regler('Geräusche'), { target: { value: '0' } });
    expect(JSON.parse(localStorage.getItem('brauweg.klang')!)).toMatchObject({ musik: 15, sounds: 0 });
    fireEvent.change(regler('Musik'), { target: { value: '0' } });
    expect(knopf('Ton, gerade stumm')).toHaveAttribute('aria-expanded', 'true');
  });
  it('Menü und Tonregler sind nie zugleich offen, Escape schließt', () => {
    zeige(sicht('alien'));
    druecke(/Ton/);
    druecke(/Menü/);
    expect(screen.getAllByRole('dialog').map((d) => d.getAttribute('aria-label'))).toEqual(['Menü']);
    druecke(/Ton/);
    expect(screen.queryByRole('dialog', { name: 'Menü' })).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('Pfeiltasten am Regler bewegen nicht die Figur', () => {
    const taste = vi.fn();
    window.addEventListener('keydown', taste);
    zeige(sicht('mensch', wuensche));
    druecke(/Ton/);
    fireEvent.keyDown(regler('Musik'), { key: 'ArrowRight' });
    expect(taste).not.toHaveBeenCalled();
    fireEvent.keyDown(regler('Musik'), { key: 'w' });
    expect(taste).toHaveBeenCalledTimes(1);
    window.removeEventListener('keydown', taste);
  });
});

it('Spielflaeche: ohne WebGL bleiben Uhr und Knöpfe, und es steht da, warum', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const s = sicht('mensch', wuensche), ablauf = new Spielablauf(() => undefined), kopf: Kopf = kopfAus(s);
  ablauf.empfange(s, 0);
  render(<Spielflaeche kopf={kopf} lage="offen" ablauf={ablauf} tu={(a) => getan.push(a)} onVerlassen={() => undefined} />);
  expect(screen.getByRole('alert')).toHaveTextContent('WebGL');
  expect(document.querySelector('.sks-tat')).toBeInTheDocument();
});
