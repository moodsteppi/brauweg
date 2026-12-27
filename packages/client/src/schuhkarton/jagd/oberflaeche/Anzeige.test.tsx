/** Die Anzeige bedient wie ein Mensch: Finger, Tasten, Vorlesename. Feste Sichten kommen aus derselben Quelle wie die Probeseite. */
import type { Aktion, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import de from '../../../i18n/de/schuhkarton-jagd';
import en from '../../../i18n/en/schuhkarton-jagd';
import { vergissVibration } from '../../oberflaeche/fuehlbar';
import { SPIELBILDER, alleSchluessel, bildsicht, insGlas, istFrei, pflicht, vor, type Bildname } from '../proben/spielbilder';
import { Anzeige } from './Anzeige';
import { LAUT_MS } from './Horchpfeile';
import type { Laut, Spielquelle } from './lage';

let getan: Aktion[], gehuepft: boolean[], jetzt: Sicht | null, laute: Laut[], uebersicht: boolean, imBild: boolean;

function Spiel({ verbunden = true, knackt }: { verbunden?: boolean; knackt?: boolean }): ReactNode {
  const [quelle] = useState<Spielquelle>(() => ({ sicht: () => jetzt, blick: () => ({ gier: Math.PI, uebersicht }), laute: () => laute, imBild: () => imBild }));
  return <Anzeige quelle={quelle} verbunden={verbunden} knackt={knackt} tu={(a) => getan.push(a)} springen={(an) => gehuepft.push(an)} onUebersicht={(an) => { uebersicht = an; }} onVerlassen={() => undefined} />;
}
function zeige(name: Bildname, mehr: { verbunden?: boolean; knackt?: boolean } = {}): void {
  jetzt = bildsicht(name);
  render(<Spiel {...mehr} />);
}
/** Neue Sicht vom Server, dann einen Blick der Anzeige später. */
const spaeter = (aendere: (s: Sicht) => void = () => undefined, ms = 60): void => { act(() => { jetzt = structuredClone(jetzt!); aendere(jetzt); vi.advanceTimersByTime(ms); }); };
const knopf = (name: RegExp | string): HTMLElement => screen.getByRole('button', { name });
const druecke = (name: RegExp | string): void => { fireEvent.pointerDown(knopf(name), { button: 0, pointerId: 1 }); };
const lass = (name: RegExp | string): void => { fireEvent.pointerUp(knopf(name), { pointerId: 1 }); };
const taste = (code: string, mehr = {}): void => { fireEvent.keyDown(window, { code, ...mehr }); };
const hoch = (code: string): void => { fireEvent.keyUp(window, { code }); };
const hinweise = (): string[] => [...document.querySelectorAll('.skj-hinweis')].map((e) => e.textContent ?? '');
const knoepfe = (): (string | null)[] => [...document.querySelectorAll('.skj-knoepfe button')].map((e) => e.getAttribute('aria-label') ?? e.querySelector('b')!.textContent);

beforeEach(() => {
  getan = []; gehuepft = []; laute = []; uebersicht = false; imBild = true;
  localStorage.clear(); vergissVibration(); setzeSprachwahl('de'); vi.useFakeTimers();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Wenig auf dem Schirm', () => {
  it('ein Mensch, der nur läuft, sieht das Schild, den Pfeil zum nächsten Kästchen und den Sprungknopf, sonst nichts', () => {
    zeige('mensch');
    spaeter((s) => { s.zeit = 30; });
    expect(screen.getByRole('timer').textContent).toBe('3:35');
    expect(screen.getAllByRole('button').map((e) => e.getAttribute('aria-label'))).toEqual(['Noch 3:35, Noch 3 Leben, 0 von 8 Schlüsseln. Menü', 'Springen']);
    expect(hinweise()).toEqual([]);
    expect(screen.getAllByRole('img').map((e) => e.getAttribute('aria-label'))).toEqual([expect.stringMatching(/^Zum nächsten Kästchen: /)]);
  });
  it('in keinem Bild mehr als zwei Knöpfe unter dem Daumen und nie zwei Sätze, in keiner Sprache ein roher Schlüssel', () => {
    for (const sprache of ['de', 'en'] as const) for (const name of Object.keys(SPIELBILDER) as Bildname[]) {
      setzeSprachwahl(sprache);
      zeige(name);
      expect(knoepfe().length, name).toBeLessThanOrEqual(2);
      expect(hinweise().length, name).toBeLessThanOrEqual(1);
      const alles = document.body.innerHTML;
      expect(alles, name).not.toContain('schuhkarton.'); expect(alles, name).not.toMatch(/\{[a-z]+\}/);
      cleanup();
    }
  });
  it('jedes Knopfwort passt in den runden Knopf: höchstens acht Zeichen, gemessen im Browser', () => {
    const zuLang = [de, en].flatMap((texte) => Object.entries(texte).filter(([k, v]) => /^schuhkarton\.jagd\.tat\./.test(k) && v.length > 8));
    expect(zuLang).toEqual([]);
  });
});

describe('Mensch', () => {
  it.each<[Bildname, string[]]>([
    ['mensch', ['Springen']], ['zu', ['Springen']], ['schluesselFehlen', ['Springen']], ['kasten', ['Knacken', 'Springen']], ['riegel', ['Knacken', 'Springen']], ['brett', ['Runter', 'Springen']],
    ['klappe', ['Raus!', 'Springen']], ['fenster', ['Raus!', 'Springen']], ['luke', ['Raus!', 'Springen']], ['gitter', ['Raus!', 'Springen']],
    ['befreien', ['Befreien', 'Springen']], ['hand', ['Zappeln']], ['hilfe', ['Helfen']], ['imGlas', []], ['unterwegs', []], ['frei', []],
  ])('%s: %j', (name, soll) => { zeige(name); expect(knoepfe()).toEqual(soll); });

  it('ein Druck genügt, mit Finger wie mit E, und Festhalten zählt nicht noch einmal', () => {
    zeige('kasten');
    druecke(/Knacken/); lass(/Knacken/);
    expect(getan).toEqual([{ art: 'tun' }]);
    taste('KeyE'); taste('KeyE', { repeat: true }); hoch('KeyE');
    expect(getan).toEqual([{ art: 'tun' }, { art: 'tun' }]);
  });
  it('Springen zählt, solange es gedrückt ist; ein Fensterwechsel lässt los', () => {
    zeige('mensch');
    taste('Space'); hoch('Space'); taste('Space'); fireEvent.blur(window);
    expect(gehuepft).toEqual([true, false, true, false]);
  });
  it('am Knopf steht, wie weit die Schlösser schon sind', () => {
    zeige('riegel');
    expect(Number(document.querySelector<SVGElement>('.skj-ring-stand')!.style.strokeDashoffset)).toBeCloseTo(1 - 1.5 / 4, 1);
  });
  it('beim Knacken gehört der Platz unter dem Daumen der Karte', () => {
    zeige('schloss', { knackt: true });
    expect(knoepfe()).toEqual([]); expect(hinweise()).toEqual([]);
  });
  it('sagt, wenn das Alien einen nicht sieht', () => {
    zeige('versteckt');
    expect(document.querySelector('.skj-versteckt')!.textContent).toBe('Versteckt');
    spaeter((s) => { s.menschen[0]!.geheim = { verdeckt: false }; });
    expect(document.querySelector('.skj-versteckt')).toBeNull();
  });
  it('der Schlüsselzähler wird grün, wenn es reicht, und zählt nicht darüber hinaus', () => {
    zeige('mensch');
    expect(document.querySelector('.skj-schluessel')!.textContent).toBe('0/8');
    spaeter((s) => { alleSchluessel(s); s.schluessel.da++; });
    expect(document.querySelector('.skj-schluessel')!.textContent).toBe('8/8'); expect(document.querySelector('.skj-schluessel')!.hasAttribute('data-alle')).toBe(true);
  });
  it('in der Hand gibt es nur einen Knopf, und jeder Druck zappelt', () => {
    zeige('hand');
    druecke(/Zappeln/); lass(/Zappeln/); druecke(/Zappeln/); taste('Space');
    expect(getan).toEqual([{ art: 'zappeln' }, { art: 'zappeln' }, { art: 'zappeln' }]); expect(gehuepft).toEqual([]);
  });
  it('wer draußen ist, hat nur noch das Schild', () => {
    zeige('frei');
    taste('KeyE');
    expect(getan).toEqual([]); expect(screen.getAllByRole('button')).toHaveLength(1);
  });
  it('rechts oben steht unter dem Pfeil nur, wer im Glas sitzt oder draußen ist', () => {
    zeige('mensch');
    expect(document.querySelectorAll('.skj-andere p')).toHaveLength(1);
    spaeter((s) => { insGlas(s, 1, 0); istFrei(s, 2); });
    screen.getByRole('img', { name: /^Ole sitzt im Glas, (vor|hinter) dir|^Ole sitzt im Glas, (rechts|links)/ }); screen.getByRole('img', { name: 'Fritzi ist draußen' });
  });
});

describe('Hinweise', () => {
  it('erst die Schlüssel, dann der Ausgang; dazwischen ist Ruhe', () => {
    zeige('mensch');
    expect(hinweise()).toEqual(['Sucht 8 Schlüssel! Folge dem Pfeil.']);
    spaeter((s) => { s.zeit = 12; }); expect(hinweise()).toEqual([]);
    spaeter((s) => { s.zeit = 60; alleSchluessel(s); }); expect(hinweise()).toEqual(['Alle Schlüssel da! Knackt einen Ausgang.']);
    spaeter((s) => { s.zeit = 70; }); expect(hinweise()).toEqual([]);
  });
  it('das Alien muss weg: Ruf, groß „Es ist weg! Los!“, Rückkehr', () => {
    zeige('mensch');
    spaeter((s) => { s.zeit = 30; pflicht(s, 'ruf'); }); expect(hinweise()).toEqual(['Das Alien muss gleich weg!']);
    spaeter((s) => pflicht(s, 'geht')); expect(hinweise()).toEqual(['Es ist weg! Los!']);
    expect(document.querySelector('.skj-hinweis')!.getAttribute('data-ton')).toBe('gross');
    spaeter((s) => pflicht(s, 'weg')); spaeter((s) => { s.zeit += 3; }); expect(hinweise()).toEqual([]);
    spaeter((s) => pflicht(s, 'kommt')); expect(hinweise()).toEqual(['Es kommt zurück! Versteck dich!']);
  });
  it('ohne Verbindung steht nur das da', () => {
    zeige('voll', { verbunden: false });
    expect(hinweise()).toHaveLength(1); expect(hinweise()[0]).toMatch(/Verbindung/);
  });
});

describe('Menü', () => {
  it('das Schild und Escape öffnen es und schließen es wieder', () => {
    zeige('mensch');
    druecke(/Menü/); screen.getByRole('dialog', { name: 'Menü' });
    taste('Escape'); expect(screen.queryByRole('dialog')).toBeNull();
    taste('Escape'); fireEvent.click(knopf('Weiterspielen')); expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Alien', () => {
  it('schaltet das ganze Haus an und wieder aus, mit Knopf oder 1', () => {
    zeige('alien');
    druecke('Ganzes Haus'); spaeter();
    expect(uebersicht).toBe(true); expect(knopf('Ganzes Haus').getAttribute('aria-pressed')).toBe('true');
    taste('Digit1');
    expect(uebersicht).toBe(false);
  });
  it('im Minispiel gehört der Schirm dem Minispiel', () => {
    zeige('alienWeg');
    expect(screen.queryAllByRole('button')).toEqual([]); expect(hinweise()).toEqual([]);
    taste('Digit1'); taste('Digit2');
    expect(getan).toEqual([]); expect(uebersicht).toBe(false);
  });
  it('beim Ruf läuft eine Uhr mit', () => {
    zeige('alienRuf');
    expect(hinweise()).toEqual(['Die Waschmaschine ist fertig! Du musst kurz weg.']);
    expect(document.querySelector<HTMLElement>('.skj-rufuhr')!.style.animationDuration).toBe('4s');
  });
  it('was es hört, aber nicht sieht, zeigt ein Pfeil; er vergeht wieder', () => {
    zeige('alien');
    const { hand } = jetzt!.alien;
    imBild = false;
    laute = [{ x: hand.x + 9, z: hand.z, um: performance.now() }, { x: hand.x + 9, z: hand.z + 0.5, um: performance.now() }, { x: hand.x, z: hand.z - 9, um: performance.now() }];
    spaeter(undefined, 100);
    expect(screen.getAllByRole('img', { name: 'Dort war etwas zu hören' })).toHaveLength(2);
    imBild = true; spaeter(undefined, 100);
    expect(screen.queryAllByRole('img', { name: 'Dort war etwas zu hören' })).toHaveLength(0);
    imBild = false; spaeter(undefined, LAUT_MS);
    expect(screen.queryAllByRole('img', { name: 'Dort war etwas zu hören' })).toHaveLength(0);
  });
});

it('vor der ersten Sicht steht nichts da, und Tasten tun nichts', () => {
  jetzt = null;
  const { container } = render(<Spiel />);
  taste('KeyE'); taste('Digit1');
  expect(container.childElementCount).toBe(0); expect(getan).toEqual([]);
});
it('nach dem Ende bleibt nur das Schild', () => {
  zeige('riegel');
  spaeter((s) => { vor(s, 'klappe', 'offen'); s.uhr = { ...s.uhr, phase: 'ende' }; });
  expect(knoepfe()).toEqual([]);
});
