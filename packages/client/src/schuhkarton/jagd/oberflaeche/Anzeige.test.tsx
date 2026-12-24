/** Die Anzeige bedient wie ein Mensch: Finger, Tasten, Vorlesename. Feste Sichten kommen aus derselben Quelle wie die Probeseite. */
import type { Aktion, BauwerkArt, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { vergissVibration } from '../../oberflaeche/fuehlbar';
import { SPIELBILDER, frischeSicht, pflicht, type Bildname, type Spielbild } from '../proben/spielbilder';
import { Anzeige } from './Anzeige';
import type { Spielquelle } from './lage';
import type { Geist } from './tun';

let getan: Aktion[], gewaehlt: (BauwerkArt | null)[], gesetzt: number, gehuepft: boolean[], jetzt: Sicht | null;

function Spiel({ geist: erster, verbunden = true, passt = true }: { geist: Geist | null; verbunden?: boolean; passt?: boolean }): ReactNode {
  const [geist, setGeist] = useState(erster);
  const [quelle] = useState<Spielquelle>(() => ({ sicht: () => jetzt, gier: () => 0, aufSchirm: () => ({ x: 1, y: 1 }) }));
  return (
    <Anzeige quelle={quelle} verbunden={verbunden} geist={geist} tu={(a) => getan.push(a)} springen={(an) => gehuepft.push(an)}
      onWaehle={(b) => { gewaehlt.push(b); setGeist(b && { bauwerk: b, passt }); }} onSetzen={() => { gesetzt++; }} onVerlassen={() => undefined} />
  );
}
function zeige(name: Bildname, aendere: (s: Sicht) => void = () => undefined, mehr: { verbunden?: boolean } = {}): void {
  const b: Spielbild = SPIELBILDER[name];
  jetzt = frischeSicht(b.rolle);
  b.aendere(jetzt); aendere(jetzt);
  render(<Spiel geist={b.geist ?? null} {...mehr} />);
  // Vom ersten Blick räumt die Anzeige eine alte Auswahl weg; das ist nicht, was hier geprüft wird.
  gewaehlt = [];
}
/** Neue Sicht vom Server, dann einen Blick der Anzeige später. */
const spaeter = (aendere: (s: Sicht) => void, ms = 60): void => { act(() => { jetzt = structuredClone(jetzt!); aendere(jetzt); vi.advanceTimersByTime(ms); }); };
const knopf = (name: RegExp | string): HTMLElement => screen.getByRole('button', { name });
const da = (name: RegExp | string): boolean => screen.queryByRole('button', { name }) !== null;
const druecke = (name: RegExp | string): void => { fireEvent.pointerDown(knopf(name), { button: 0, pointerId: 1 }); };
const lass = (name: RegExp | string): void => { fireEvent.pointerUp(knopf(name), { pointerId: 1 }); };
const taste = (code: string, mehr = {}): void => { fireEvent.keyDown(window, { code, ...mehr }); };
const hoch = (code: string): void => { fireEvent.keyUp(window, { code }); };
const hinweise = (): string[] => [...document.querySelectorAll('.skj-hinweis')].map((e) => e.textContent ?? '');

beforeEach(() => { getan = []; gewaehlt = []; gesetzt = 0; gehuepft = []; localStorage.clear(); vergissVibration(); setzeSprachwahl('de'); vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Mensch', () => {
  it('zeigt Uhr, Leben, Tasche, Hände, Knöpfe, Glas und wer raus ist', () => {
    zeige('mensch');
    expect(screen.getByRole('timer').textContent).toBe('3:35');
    for (const name of ['Noch 3 Leben', 'Hände frei', '4 Knöpfe', 'Draußen: 0 von 2']) screen.getByRole('img', { name });
    screen.getByRole('img', { name: /^Im Glas: Ole, / });
    expect(within(screen.getByRole('list', { name: 'Tasche' })).getAllByRole('listitem').map((e) => e.getAttribute('aria-label'))).toEqual(['Schnur', 'Klebeband', 'leer', 'leer']);
  });
  it('sind mehr entkommen als nötig, zeigt der Zähler trotzdem nie mehr als gebraucht', () => {
    zeige('mensch');
    for (const [entkommen, brauchen, steht] of [[1, 1, '1/1'], [2, 1, '1/1'], [3, 2, '2/2'], [1, 2, '1/2']] as const) {
      spaeter((s) => { s.entkommen = entkommen; s.muessenEntkommen = brauchen; });
      expect(screen.getByRole('img', { name: `Draußen: ${steht.replace('/', ' von ')}` }).textContent).toBe(steht);
    }
  });
  it('Tun: drücken hält, loslassen lässt los, und das genau einmal', () => {
    zeige('klappe');
    druecke(/Öffnen/); lass(/Öffnen/); fireEvent.lostPointerCapture(knopf(/Öffnen/));
    expect(getan).toEqual([{ art: 'tun', an: true }, { art: 'tun', an: false }]);
  });
  it('mit E und Leertaste geht dasselbe; festgehalten zählt einmal, Fensterwechsel lässt los', () => {
    zeige('klappe');
    taste('KeyE'); taste('KeyE', { repeat: true }); fireEvent.blur(window); hoch('KeyE');
    expect(getan).toEqual([{ art: 'tun', an: true }, { art: 'tun', an: false }]);
    taste('Space'); hoch('Space');
    expect(gehuepft).toEqual([true, false]);
  });
  it('in der Hand gibt es nur einen Knopf, und jeder Druck zappelt', () => {
    zeige('hand');
    expect(da(/^Springen/)).toBe(false); expect(da(/Bauen/)).toBe(false);
    druecke(/Zappeln/); lass(/Zappeln/); druecke(/Zappeln/); taste('Space');
    expect(getan).toEqual([{ art: 'zappeln' }, { art: 'zappeln' }, { art: 'zappeln' }]);
  });
  it('wer draußen ist, hat keine Knöpfe mehr', () => {
    zeige('frei');
    expect(screen.getAllByRole('button')).toHaveLength(1);
    taste('KeyE'); taste('KeyB');
    expect(getan).toEqual([]); expect(da(/^Zu ?B$/)).toBe(false);
  });
});

describe('Baurad', () => {
  const karten = (): HTMLElement[] => within(screen.getByRole('group', { name: 'Was willst du bauen?' })).getAllByRole('button').slice(0, 7);
  it('B öffnet und schließt; Baubares ist hell und steht vorn; die Knöpfe weichen', () => {
    zeige('baurad');
    taste('KeyB');
    expect(karten().map((k) => k.hasAttribute('data-baubar'))).toEqual([true, true, false, false, false, false, false]);
    expect(karten()[0]!.getAttribute('aria-label')).toBe('Leiter: Eine Ebene hoch. Brett 2 von 2, Schnur 1 von 1');
    expect(da(/^Springen/)).toBe(false);
    taste('KeyB');
    expect(da(/^Springen/)).toBe(true);
  });
  it('ein Tipp wählt, auch wenn noch etwas fehlt; dann steht das Geistbild und Tun stellt hin', () => {
    zeige('baurad');
    druecke(/^Bauen/); druecke(/^Rampe/);
    expect(gewaehlt).toEqual(['rampe']);
    druecke(/Hinstellen/);
    expect(gesetzt).toBe(1); expect(getan).toEqual([]);
    druecke('Zurück');
    expect(gewaehlt).toEqual(['rampe', null]);
  });
  it.each([1, 2, 3, 4, 5, 6, 7])('Taste %i wählt das Bauwerk mit dieser Ziffer', (n) => {
    zeige('baurad');
    taste('KeyB');
    const name = karten().find((k) => k.querySelector('kbd')!.textContent === String(n))!.querySelector('b')!.textContent!;
    taste(`Digit${n}`);
    expect(gewaehlt).toEqual([['leiter', 'hakenseil', 'sprungfeder', 'rampe', 'ballonkorb', 'blinklampe', 'pappdach'][n - 1]]);
    expect(name.toLowerCase()).toBe(gewaehlt[0]);
  });
  it('die Karten rücken nicht nach, solange das Rad offen ist', () => {
    zeige('baurad');
    taste('KeyB');
    const namen = (): (string | null)[] => karten().map((k) => k.querySelector('b')!.textContent), vorher = namen();
    spaeter((s) => { s.teile = []; s.menschen.find((m) => m.id === 0)!.geheim!.tasche = []; });
    expect(karten()[0]!.hasAttribute('data-baubar')).toBe(false);
    expect(namen()).toEqual(vorher);
  });
  it('wer gepackt wird, verliert Rad und Auswahl', () => {
    zeige('baurad');
    taste('KeyB'); taste('Digit1');
    expect(da(/Hinstellen/)).toBe(true);
    spaeter((s) => { s.menschen.find((m) => m.id === 0)!.zustand = 'zappelt'; });
    expect(gewaehlt.at(-1)).toBeNull(); expect(da(/Zappeln/)).toBe(true);
  });
  it('eine Auswahl übersteht den Moment vor der ersten Sicht', () => {
    jetzt = null;
    render(<Spiel geist={{ bauwerk: 'leiter', passt: true }} />);
    expect(gewaehlt).toEqual([]);
  });
});

describe('Automat', () => {
  it('drei Angebote; ein Tipp oder die Ziffer kauft', () => {
    zeige('automat');
    druecke(/Brett/); taste('Digit3');
    expect(getan).toEqual([{ art: 'kaufen', teil: 'brett' }, { art: 'kaufen', teil: 'batterie' }]);
  });
  it('ohne genug Knöpfe geht nichts, und es steht da, wie viele fehlen', () => {
    zeige('automatArm');
    expect(knopf(/Haken/).hasAttribute('disabled')).toBe(true); screen.getByText('Dir fehlen 2 Knöpfe');
    taste('Digit1');
    expect(getan).toEqual([]);
  });
});

describe('Zeichen und Menü', () => {
  it('Q öffnet acht Zeichen, eine Ziffer schickt eins, und das Feld geht zu', () => {
    zeige('mensch');
    taste('KeyQ');
    expect(within(screen.getByRole('group', { name: 'Zeichen' })).getAllByRole('button')).toHaveLength(8);
    taste('Digit3');
    expect(getan).toEqual([{ art: 'zeichen', zeichen: 'hilfe' }]);
    expect(screen.queryByRole('group', { name: 'Zeichen' })).toBeNull();
  });
  it('immer nur ein Feld offen: Baurad verdrängt Zeichen, Escape räumt erst auf und öffnet dann das Menü', () => {
    zeige('mensch');
    taste('KeyQ'); taste('KeyB');
    expect(screen.queryByRole('group', { name: 'Zeichen' })).toBeNull(); expect(da(/^Zu ?B$/)).toBe(true);
    taste('Escape');
    expect(da(/^Zu ?B$/)).toBe(false); expect(screen.queryByRole('dialog')).toBeNull();
    taste('Escape');
    screen.getByRole('dialog');
  });
});

describe('Hinweise', () => {
  it('nie zwei zugleich, in keinem Bild und keiner Sprache, und nirgends ein roher Schlüssel', () => {
    for (const sprache of ['de', 'en'] as const) for (const name of Object.keys(SPIELBILDER) as Bildname[]) {
      setzeSprachwahl(sprache);
      zeige(name);
      expect(hinweise().length, name).toBeLessThanOrEqual(1);
      const alles = document.body.innerHTML;
      expect(alles, name).not.toContain('schuhkarton.'); expect(alles, name).not.toMatch(/\{[a-z]+\}/);
      cleanup();
    }
  });
  it('das Alien muss weg: Ruf, groß „Es ist weg! Los!“, Rückkehr', () => {
    zeige('mensch');
    spaeter((s) => pflicht(s, 'ruf')); expect(hinweise()).toEqual(['Das Alien muss gleich weg!']);
    spaeter((s) => pflicht(s, 'geht')); expect(hinweise()).toEqual(['Es ist weg! Los!']);
    expect(document.querySelector('.skj-hinweis')!.getAttribute('data-ton')).toBe('gross');
    spaeter((s) => pflicht(s, 'weg')); spaeter((s) => { s.zeit += 3; }); expect(hinweise()).toEqual([]);
    spaeter((s) => pflicht(s, 'kommt')); expect(hinweise()).toEqual(['Es kommt zurück!']);
  });
  it('ohne Verbindung steht nur das da', () => {
    zeige('voll', undefined, { verbunden: false });
    expect(hinweise()).toHaveLength(1); expect(hinweise()[0]).toMatch(/Verbindung/);
  });
});

it('hochkant bittet die Anzeige, das Handy zu drehen', () => { zeige('alien'); expect(document.querySelector('.sk-quer')!.textContent).toBe('Dreh dein Handy quer.'); });

describe('Alien', () => {
  it('klopft und schüttelt mit Finger oder 1 und 2, aber nicht in der Pause', () => {
    zeige('alien');
    druecke(/^Klopfen, noch 4/); taste('Digit1');
    expect(getan).toEqual([]);
    druecke(/^Schütteln, bereit/); taste('Digit2');
    expect(getan).toEqual([{ art: 'schuetteln' }, { art: 'schuetteln' }]);
  });
  it('schüttelt nicht mehr, sobald es gerufen wird', () => {
    zeige('alienRuf');
    taste('Digit2'); taste('Digit1');
    expect(getan).toEqual([{ art: 'klopfen' }]);
  });
  it('im Minispiel bleiben nur Uhr und Gläser', () => {
    zeige('alienWeg');
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('timer').textContent).toBe('3:35');
    expect(screen.getAllByRole('img').map((e) => e.getAttribute('aria-label'))).toEqual(['Im Glas: 1 von 3']);
    taste('Digit1');
    expect(getan).toEqual([]); expect(hinweise()).toEqual([]);
  });
});
