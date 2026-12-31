/** Die Anzeige bedient wie ein Mensch: Finger, Tasten, Vorlesename. Feste Sichten kommen aus derselben Quelle wie die Probeseite. */
import { STATIONEN, STEIGWEG, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { zappellaengen, zappeltakt } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { Aktion, MenschZustand, Pannenart, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KLETTERN, TRAGEN } from '@brauweg/schuhkarton-kern/jagd/werte';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import de from '../../../i18n/de/schuhkarton-jagd';
import en from '../../../i18n/en/schuhkarton-jagd';
import { vergissVibration } from '../../oberflaeche/fuehlbar';
import { holeTempo, TEMPO, vergissTempo } from '../eingabe/empfindlichkeit';
import { setzeGeraet, vergissGeraet } from '../eingabe/geraet';
import { Probepad } from '../eingabe/padprobe';
import { horchePads } from '../eingabe/padquelle';
import { holeSteuerung, vergissSteuerung } from '../eingabe/steuerung';
import { SPIELBILDER, alleSchluessel, bildsicht, frischeSicht, insKarton, istFrei, kaputt, kenntAusgaenge, pflicht, stelle, vor, werkzeug, type Bildname } from '../proben/spielbilder';
import { AUSGANGFARBEN } from '../modelle/formen';
import { Anzeige } from './Anzeige';
import { GLASENDE } from '../sabotagefilm';
import { KURZ, STILLE, type Gehoert } from './hinweis';
import { ECHO_S } from './Horchpfeile';
import { LAERM_S } from './Laermbogen';
import type { Zug } from '../vorhersage';
import { zugweite } from './Knoepfe';
import type { Blick, Spielquelle } from './lage';

/** Ein Zug, bei dem noch nichts danebenging. */
const HEIL = { patzer: 0, spaet: false };
let getan: Aktion[], hand: string[], gehuepft: boolean[], gezogen: number, zug: Zug | null, jetzt: Sicht | null, gehoert: Gehoert, uebersicht: boolean, imBild: boolean, blick: NonNullable<Blick['zuschauer']>, geschaut: unknown[], gerappelt: number | null, hinein: boolean;

function Spiel({ verbunden = true, knackt }: { verbunden?: boolean; knackt?: boolean }): ReactNode {
  const [quelle] = useState<Spielquelle>(() => ({ sicht: () => jetzt, blick: () => ({ gier: Math.PI, uebersicht, zuschauer: blick, hinein }), gehoert: () => gehoert, imBild: () => (imBild ? { x: 0.5, y: 0.5 } : null), zug: () => zug, gerappelt: () => gerappelt }));
  return <Anzeige quelle={quelle} verbunden={verbunden} knackt={knackt} tu={(a) => getan.push(a)} springen={(an) => gehuepft.push(an)} onZiehen={() => { gezogen++; }}
    onGreifen={() => hand.push('greifen')} onSchlag={() => hand.push('schlag')} onHorchen={() => hand.push('horchen')} onReparieren={(spiel: Pannenart) => hand.push(spiel)} onUebersicht={(an) => { uebersicht = an; }} onZuschauen={(was) => geschaut.push(was)} onVerlassen={() => undefined} />;
}
function zeige(name: Bildname, mehr: { verbunden?: boolean; knackt?: boolean } = {}): void {
  jetzt = bildsicht(name);
  render(<Spiel {...mehr} />);
}
/** Aus dem Schuhkarton heraus, mitten ins Wohnzimmer, und die Hand ist weit weg. */
const heraus = (s: Sicht): void => { stelle(s, { x: 12, y: 0, z: 34 }); for (const x of s.stand) x.lage = 'haus'; };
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
  hinein = false; getan = []; hand = []; gehuepft = []; gezogen = 0; zug = null; gehoert = STILLE; uebersicht = false; imBild = true; blick = { art: 'haus', ziel: null, filmt: false }; geschaut = []; gerappelt = null;
  localStorage.clear(); vergissVibration(); setzeSprachwahl('de'); vi.useFakeTimers();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Wenig auf dem Schirm', () => {
  it('ein Mensch, der nur läuft, sieht das Schild, die Karte, den Wegpunkt zum nächsten Kästchen und den Sprungknopf, sonst nichts', () => {
    zeige('mensch');
    spaeter(heraus); spaeter((s) => { s.zeit = 30; });
    expect(screen.getByRole('timer').textContent).toBe('3:35');
    expect(screen.getAllByRole('button').map((e) => e.getAttribute('aria-label'))).toEqual([`Noch 3:35, Noch 3 Leben, 0 von ${jetzt!.schluessel.noetig} Schlüsseln. Menü`, 'Karte', 'Springen']);
    expect(hinweise()).toEqual([]);
    expect(screen.getAllByRole('img').map((e) => e.getAttribute('aria-label'))).toEqual([expect.stringMatching(/^Zum nächsten Kästchen: .*, noch \d+\u00a0m$/)]);
  });
  it('im Schuhkarton nur die Karte, der Sprungknopf und ein Zeichen zum Weg hinaus; oben am Weg läuft man ohne Knopf hinein, und nur vor der Leiter wird aus dem Sprung die Leiter', () => {
    zeige('imKarton');
    spaeter((s) => { s.zeit = 40; });
    expect(knoepfe()).toEqual(['Springen']); expect(hinweise()).toEqual([]);
    expect(screen.getAllByRole('img').map((e) => e.getAttribute('aria-label'))).toEqual([expect.stringMatching(/^Zum (Loch|Seil).*: .*, noch \d+\u00a0m/)]);
    cleanup();
    zeige('kartonseil');
    expect(knoepfe()).toEqual(['Springen']); expect(hinweise()).toEqual(['Einfach weiterlaufen!']);
    cleanup();
    zeige('kartonleiter');
    expect(knoepfe()).toEqual(['Leiter']); expect(document.querySelector('.skj-ring-stand')).toBeNull();
    druecke(/Leiter/); expect(getan).toEqual([{ art: 'tun' }]);
    cleanup();
    // Auf der Leiter zieht man im Takt, mit demselben Ring wie an der Hecke.
    zug = { ...HEIL, seit: 0.5, folge: 0, sitzt: true };
    zeige('aufLeiter');
    expect(document.querySelector('.skj-zugring')).not.toBeNull(); druecke(/Ziehen/); expect([getan.length, gezogen]).toEqual([1, 1]);
  });
  it('beim Menschen nie mehr als ein Knopf unter dem Daumen, beim Alien vier und nie zwei Sätze, in keiner Sprache ein roher Schlüssel', () => {
    for (const sprache of ['de', 'en'] as const) for (const name of Object.keys(SPIELBILDER) as Bildname[]) {
      setzeSprachwahl(sprache);
      zeige(name);
      expect(knoepfe().length, name).toBeLessThanOrEqual(name.startsWith('alien') ? 4 : name === 'frei' ? 2 : 1);
      expect(hinweise().length, name).toBeLessThanOrEqual(1);
      const alles = document.body.innerHTML;
      expect(alles, name).not.toContain('schuhkarton.'); expect(alles, name).not.toMatch(/\{[a-z]+\}/);
      cleanup();
    }
  });
  it('jedes Knopfwort passt in den runden Knopf: höchstens acht Zeichen, im größeren zum Aufstehen neun, gemessen im Browser', () => {
    // Ein i, l, t oder Leerzeichen ist nur halb so breit wie die anderen.
    const breit = (v: string): number => [...v].reduce((n, z) => n + (/[ilt! ]/.test(z) ? 0.5 : 1), 0);
    const zuLang = [de, en].flatMap((texte) => Object.entries(texte).filter(([k, v]) => /^schuhkarton\.jagd\.tat\./.test(k) && breit(v) > (k.endsWith('.aufstehen') ? 9 : 8)));
    expect(zuLang).toEqual([]);
  });
});

describe('Mensch', () => {
  it.each<[Bildname, string[]]>([
    ['mensch', ['Springen']], ['zu', ['Springen']], ['schluesselFehlen', ['Springen']], ['werkzeugFehlt', ['Springen']], ['ansetzen', ['Ansetzen']], ['vernagelt', ['Springen']], ['kasten', ['Knacken']], ['riegel', ['Knacken']], ['brett', ['Runter']], ['unterLoch', ['Hoch']], ['tunnel', ['Springen']], ['garten', ['Springen']],
    ['klappe', ['Raus!']], ['fenster', ['Raus!']], ['luke', ['Raus!']], ['gitter', ['Raus!']], ['mauerloch', ['Raus!']], ['oberlicht', ['Raus!']], ['abfluss', ['Raus!']], ['grabung', ['Raus!']], ['toilette', ['Raus!']],
    ['imKarton', ['Springen']], ['kartonrolle', ['Springen']], ['kartonloch', ['Springen']], ['kartonseil', ['Springen']], ['kartonleiter', ['Leiter']], ['aufLeiter', ['Ziehen']], ['hand', ['Zappeln']], ['klettert', ['Ziehen']], ['unterwegs', []], ['liegt', []], ['geschleudert', ['Aufstehen']], ['frei', ['Fliegen', 'Folgen']],
  ])('%s: %j', (name, soll) => { zeige(name); expect(knoepfe()).toEqual(soll); });

  it('nur der Churro hat daneben einen Knopf zum Tanzen: Er schaut dabei in die Kamera, im Laufen wartet der Knopf', () => {
    const churro = (s: Sicht): void => { for (const x of s.sitze) if (x.mensch === s.ich.mensch) x.skin = 13; }, ich = (s: Sicht) => s.menschen.find((f) => f.id === s.ich.mensch)!;
    const knopf = (): HTMLElement => screen.getByRole('button', { name: /^Tanzen/ });
    zeige('mensch'); spaeter(heraus);
    expect(knoepfe()).toEqual(['Springen']); taste('KeyQ'); expect(getan).toEqual([]);
    spaeter((s) => { churro(s); Object.assign(ich(s), { zustand: 'laeuft', tempo: 4 }); });
    expect(knopf().getAttribute('aria-disabled')).toBe('true'); druecke(/^Tanzen/); expect(getan).toEqual([]);
    spaeter((s) => { churro(s); Object.assign(ich(s), { zustand: 'steht', tempo: 0 }); });
    expect(knopf().getAttribute('aria-pressed')).toBe('false'); druecke(/^Tanzen/); taste('KeyQ');
    expect(getan).toEqual([{ art: 'tanzen', winkel: 2 * Math.PI }, { art: 'tanzen', winkel: 2 * Math.PI }]);
    spaeter((s) => { churro(s); Object.assign(ich(s), { zustand: 'steht', tempo: 0, tanzt: s.zeit }); });
    expect(knopf().getAttribute('aria-pressed')).toBe('true');
  });
  it('ein Druck genügt, mit Finger wie mit E, und Festhalten zählt nicht noch einmal', () => {
    zeige('kasten');
    druecke(/Knacken/); lass(/Knacken/);
    expect(getan).toEqual([{ art: 'tun' }]);
    taste('KeyE'); taste('KeyE', { repeat: true }); hoch('KeyE');
    expect(getan).toEqual([{ art: 'tun' }, { art: 'tun' }]);
  });
  it('im Schuhkarton stehen groß EASY und HARD da, und das Zeichen daneben führt nur von Sache zu Sache', () => {
    zeige('imKarton');
    expect([...document.querySelectorAll('.skj-auswege b')].map((b) => b.textContent)).toEqual(['EASY', 'HARD']);
    expect(document.querySelector<HTMLElement>('.skj-wegpunkt')!.dataset.schritt).toBe('weiter');
  });
  it('am Seil zieht der große Knopf im Takt, und daneben lässt einer los; an der Kanone schießt er, und im Steigrohr dreht er um', () => {
    const ist = (zustand: MenschZustand, gang: number | null = null) => (s: Sicht): void => { const f = s.menschen.find((m) => m.id === s.ich.mensch)!; Object.assign(f, { zustand, gang, y: gang === null ? 4 : 5 }); };
    zug = { ...HEIL, seit: 0.5, folge: 0, sitzt: true };
    zeige('mensch'); spaeter(heraus); spaeter(ist('hangelt'));
    expect(knoepfe()).toEqual(['Los!', 'Ziehen']); expect(document.querySelector('.skj-zugring')).not.toBeNull();
    druecke(/Ziehen/); lass(/Ziehen/); expect([gezogen, gehuepft, getan]).toEqual([1, [], []]);
    druecke(/Los!/); lass(/Los!/); expect([gezogen, gehuepft]).toEqual([1, [true, false]]);
    spaeter(ist('zielt'));
    druecke(/Feuer!/); lass(/Feuer!/); expect([gezogen, gehuepft, getan]).toEqual([2, [true, false], []]);
    spaeter(ist('laeuft', STEIGWEG.nr)); expect(knoepfe()).toEqual(['Zurück']);
    druecke(/Zurück/); lass(/Zurück/); expect([gezogen, gehuepft, getan]).toEqual([2, [true, false, true, false], []]);
  });
  it('an der Hecke zieht jeder Druck; der Ring läuft auf den Knopf zu, und sitzt der Zug, wird der Knopf grün', () => {
    zug = { ...HEIL, seit: 0.1, folge: 0, sitzt: false };
    zeige('klettert');
    const ring = (): number => Number(/scale\((.*)\)/.exec(document.querySelector<HTMLElement>('.skj-zugring')!.style.transform)![1]);
    const weit = ring();
    expect(knopf(/Ziehen/).hasAttribute('data-sitzt')).toBe(false);
    druecke(/Ziehen/); lass(/Ziehen/); taste('KeyE'); taste('KeyE', { repeat: true });
    expect([gezogen, getan]).toEqual([2, []]);
    zug = { ...HEIL, seit: 0.5, folge: 0, sitzt: true }; spaeter();
    expect(knopf(/Ziehen/).hasAttribute('data-sitzt')).toBe(true);
    expect(ring()).toBeLessThan(weit); expect(ring()).toBeLessThan(zugweite(KLETTERN.zug.takt.von)); expect(ring()).toBeGreaterThan(1);
    zug = { ...HEIL, seit: 0.9, folge: 0, sitzt: false }; spaeter();
    expect(document.querySelector<HTMLElement>('.skj-zugring')!.style.opacity).toBe('0');
    // Die Leertaste ist derselbe Knopf. Loslassen geht hier nur, indem man zurückläuft …
    taste('Space'); hoch('Space'); expect([gezogen, gehuepft]).toEqual([3, []]);
    // … oder wenn die Hand schon ausholt: Dann springt er wieder.
    spaeter((s) => { const ich = s.menschen.find((m) => m.id === (s.ich as { mensch: number }).mensch)!; s.alien.anlauf = { x: ich.x, y: 0, z: ich.z, seit: s.zeit, dauer: 0.4, ding: null, mensch: null }; });
    expect(knoepfe()).toEqual(['Springen']);
    druecke('Springen'); lass('Springen'); expect([gezogen, gehuepft]).toEqual([3, [true, false]]);
  });
  it('vor den Dominosteinen steht auf dem Knopf, wann sie wieder gehen, und Springen geht dabei weiter; was für die Runde vorbei ist, sagt er auch', () => {
    const setzt = (nr: number, wieder: number | null, vorbei: boolean) => (s: Sicht): void => {
      s.zeit = 60; stelle(s, STREICHE[nr]!); for (const x of s.stand) x.lage = 'haus';
      s.zusatz.streich = { bereit: STREICHE.map(() => false), vorbei: STREICHE.map((e) => e.nr === nr && vorbei), wieder: STREICHE.map((e) => (e.nr === nr ? wieder : null)) };
    };
    zeige('mensch'); spaeter(heraus);
    spaeter(setzt(1, 78.4, false));
    expect(knoepfe()).toEqual(['in 19\u00a0s, Springen']); expect(knopf(/Springen/).textContent).toBe('in 19\u00a0s'); expect(hinweise()).toEqual([]);
    druecke(/Springen/); lass(/Springen/); expect(gehuepft).toEqual([true, false]);
    spaeter((s) => { s.zeit = 70; }); expect(knopf(/Springen/).textContent).toBe('in 9\u00a0s');
    spaeter(setzt(0, null, true)); expect(knopf(/Springen/).textContent).toBe('Benutzt'); expect(hinweise()).toEqual([de['schuhkarton.jagd.hinweis.pauseVorbei']]);
    spaeter(setzt(3, null, false)); expect(knopf(/Springen/).textContent).toBe('Später'); expect(hinweise()).toEqual([de['schuhkarton.jagd.hinweis.pauseSpaeter']]);
    spaeter(heraus); expect(knoepfe()).toEqual(['Springen']);
  });
  it('Springen zählt, solange es gedrückt ist; ein Fensterwechsel lässt los', () => {
    zeige('mensch');
    taste('Space'); hoch('Space'); taste('Space'); fireEvent.blur(window);
    expect(gehuepft).toEqual([true, false, true, false]);
  });
  it('was in Reichweite kommt, übernimmt denselben Knopf: Der Finger liegt weiter darauf, und erst der nächste Druck tut es', () => {
    zeige('mensch');
    const vorher = knopf('Springen'), da = bildsicht('brett');
    druecke('Springen'); expect(gehuepft).toEqual([true]);
    spaeter((s) => { Object.assign(s, structuredClone(da), { zeit: s.zeit }); });
    expect(knoepfe()).toEqual(['Runter']); expect(knopf(/Runter/)).toBe(vorher);
    lass(/Runter/); expect([gehuepft, getan]).toEqual([[true, false], []]);
    druecke(/Runter/); lass(/Runter/); taste('Space'); hoch('Space');
    expect([gehuepft, getan]).toEqual([[true, false], [{ art: 'tun' }, { art: 'tun' }]]);
  });
  it('am Knopf steht, wie weit die Schlösser schon sind', () => {
    zeige('riegel');
    const { riegel } = jetzt!.durchgaenge.find((d) => d.zustand === 'verriegelt' && d.auf === 1)!;
    expect(Number(document.querySelector<SVGElement>('.skj-ring-stand')!.style.strokeDashoffset)).toBeCloseTo(1 - 1.5 / riegel, 1);
  });
  it('beim Knacken gehört der Platz unter dem Daumen der Karte', () => {
    zeige('schloss', { knackt: true });
    expect(knoepfe()).toEqual([]); expect(hinweise()).toEqual([]);
  });
  it('sagt, wenn das Alien einen nicht sieht', () => {
    zeige('versteckt');
    expect(document.querySelector('.skj-versteckt')!.textContent).toBe('Versteckt');
    spaeter((s) => { s.menschen[0]!.geheim = { verdeckt: false, gedeckt: false }; });
    expect(document.querySelector('.skj-versteckt')).toBeNull();
  });
  it('sagt auch, wenn ihn nur ein Möbel verdeckt, mit demselben Zeichen', () => {
    zeige('gedeckt');
    const da = document.querySelector('.skj-versteckt')!;
    expect(da.textContent).toBe('In Deckung'); expect(da.querySelector('svg')).not.toBeNull();
    spaeter((s) => { s.menschen[0]!.geheim = { verdeckt: true, gedeckt: true }; });
    expect(document.querySelector('.skj-versteckt')!.textContent).toBe('Versteckt');
  });
  it('der Schlüsselzähler wird grün, wenn es reicht, und zählt nicht darüber hinaus', () => {
    zeige('mensch');
    const n = jetzt!.schluessel.noetig;
    expect(document.querySelector('.skj-schluessel')!.textContent).toBe(`0/${n}`);
    spaeter((s) => { alleSchluessel(s); s.schluessel.da++; });
    expect(document.querySelector('.skj-schluessel')!.textContent).toBe(`${n}/${n}`); expect(document.querySelector('.skj-schluessel')!.hasAttribute('data-alle')).toBe(true);
  });
  it('welche Werkzeuge man braucht, steht als Bilder da, und wer nichts sieht, hört es', () => {
    zeige('mensch'); expect(document.querySelector('.skj-taschen')).toBeNull(); cleanup();
    zeige('taschen');
    expect([...document.querySelectorAll('.skj-taschen i')].map((i) => i.getAttribute('data-stand'))).toEqual(['drin', 'liegt', 'da']);
    expect([...document.querySelectorAll<HTMLElement>('.skj-taschen i')].map((i) => i.style.getPropertyValue('--ausgang'))).toEqual(AUSGANGFARBEN.slice(0, 3));
    expect(document.querySelectorAll('.skj-taschen .skj-haken')).toHaveLength(1);
    screen.getByRole('img', { name: 'Ihr habt: Schraubenzieher, Bolzenschneider. Es fehlt: Spitzhacke' });
  });
  it('in der Hand gibt es nur einen Knopf: Der Ring läuft auf ihn zu, gedrückt wird mit Finger, E oder Leertaste, und jedes Mal, das saß, füllt ein Stück am Rand', () => {
    const voll = (): number => document.querySelectorAll('.skj-stuecke [data-voll]').length, ring = (): HTMLElement => document.querySelector<HTMLElement>('.skj-zugring')!;
    zug = { ...HEIL, seit: 0.2, lang: 0.8, folge: 0, sitzt: false, schon: null };
    zeige('hand');
    expect(document.querySelectorAll('.skj-stuecke circle')).toHaveLength(TRAGEN.treffer); expect(voll()).toBe(0);
    druecke(/Zappeln/); lass(/Zappeln/); taste('KeyE'); taste('Space');
    expect([gezogen, getan, gehuepft]).toEqual([3, [], []]);
    zug = { ...HEIL, seit: 0.7, lang: 0.8, folge: 0, sitzt: true, schon: null }; spaeter();
    expect(knopf(/Zappeln/).hasAttribute('data-sitzt')).toBe(true); expect(ring().style.opacity).toBe('1');
    zug = { ...HEIL, seit: 0.75, lang: 0.8, folge: 1, sitzt: false, schon: 'gut' }; spaeter((s) => { s.menschen.find((m) => m.id === s.ich.mensch)!.zappeln = 1 / TRAGEN.treffer; });
    // Bis zum nächsten Takt gibt es nichts zu treffen, also auch keinen Ring.
    expect([knopf(/Zappeln/).hasAttribute('data-sitzt'), knopf(/Zappeln/).hasAttribute('data-daneben'), ring().style.opacity, voll()]).toEqual([false, false, '0', 1]);
    const ruf = (): string | null => document.querySelector('.skj-patzer')!.textContent;
    expect(ruf()).toBe('');
    zug = { ...HEIL, seit: 0.4, lang: 0.8, folge: 1, sitzt: false, schon: 'daneben', patzer: 1 }; spaeter();
    expect([knopf(/Zappeln/).hasAttribute('data-daneben'), voll(), ruf()]).toEqual([true, 1, 'Zu früh!']);
    zug = { ...HEIL, seit: 0.1, lang: 0.5, folge: 1, sitzt: false, schon: null, patzer: 2, spaet: true }; spaeter();
    expect(ruf()).toBe('Zu spät!');
  });
  it('in der Hand ist der Ring in jedem Takt, ob kurz oder lang, genau dann im grünen Streifen, wenn ein Druck im Kern sitzt', () => {
    const weite = (e: string): number => Number(document.querySelector<HTMLElement>(e)!.style.transform.slice(6, -1)), griff = { id: 0, seit: 61.3 } as const, naechster = zappellaengen(griff), laengen: number[] = [];
    zug = { ...HEIL, seit: 0, lang: 1, folge: 0, sitzt: false, schon: null }; zeige('hand');
    const streifen = weite('.skj-zugstreifen');
    for (let ab: number = griff.seit; laengen.length < 9; ab += laengen.at(-1)!) {
      const lang = naechster(); laengen.push(lang);
      for (const teil of [0.05, 0.3, 0.5, 0.59, 0.61, 0.8, 0.99]) {
        const { im, lang: kern, druck } = zappeltakt(griff, ab + teil * lang), wo = `${lang.toFixed(2)} s, ${teil}`;
        zug = { ...HEIL, seit: im, lang: kern, folge: 0, sitzt: druck === 'sitzt', schon: null }; spaeter();
        expect(kern, wo).toBeCloseTo(lang, 9);
        expect([weite('.skj-zugring') <= streifen, weite('.skj-zugring') >= 1, knopf(/Zappeln/).hasAttribute('data-sitzt')], wo).toEqual([druck === 'sitzt', true, druck === 'sitzt']);
        expect(weite('.skj-zugstreifen')).toBe(streifen);
      }
    }
    expect(Math.min(...laengen)).toBeLessThan(TRAGEN.takt.schnell.bis); expect(Math.max(...laengen)).toBeGreaterThan(0.9);
  });
  it('geschleudert gibt es nur „Aufstehen“: Jeder Druck mit Finger, E oder Leertaste zählt, der Ring zeigt sofort, wie weit er ist, und beim ersten Mal steht da, was zu tun ist', () => {
    const ring = (): number => Number(document.querySelector<SVGCircleElement>('.skj-drueckring .skj-ring-stand')!.style.strokeDashoffset);
    gerappelt = 0;
    zeige('geschleudert');
    expect(knoepfe()).toEqual(['Aufstehen']); expect(hinweise()).toEqual([de['schuhkarton.jagd.hinweis.aufstehen']]); expect(ring()).toBe(1);
    druecke(/Aufstehen/); lass(/Aufstehen/); taste('KeyE'); taste('Space'); hoch('Space');
    // Eine gehaltene Taste ist ein Druck, nicht viele.
    taste('Space', { repeat: true });
    expect([gezogen, getan, gehuepft]).toEqual([3, [], []]);
    const zuckt = vi.fn(); knopf(/Aufstehen/).animate = zuckt;
    // Der Server hat noch nichts gesagt, der Ring füllt sich trotzdem.
    gerappelt = 0.4; act(() => { vi.advanceTimersByTime(20); });
    expect(ring()).toBeCloseTo(0.6); expect(zuckt).toHaveBeenCalledTimes(1); expect(knopf(/Aufstehen/).hasAttribute('data-voll')).toBe(false);
    act(() => { vi.advanceTimersByTime(200); }); expect(zuckt).toHaveBeenCalledTimes(1);
    gerappelt = 1; act(() => { vi.advanceTimersByTime(20); });
    expect([ring(), knopf(/Aufstehen/).hasAttribute('data-voll')]).toEqual([0, true]);
    gerappelt = null; spaeter((s) => { s.menschen.find((m) => m.id === s.ich.mensch)!.zustand = 'steht'; s.ich.figur!.aufrappeln = null; });
    expect(document.querySelector('.skj-drueckring')).toBeNull();
  });
  it('auch mit der Maus und dem Controller zählt jeder Druck zum Aufstehen einmal, und am Knopf steht, was man in der Hand hat', () => {
    const zeichen = (): string | null => document.querySelector('.skj-tun kbd')?.textContent ?? null, bild = (): void => { act(() => { vi.advanceTimersByTime(20); }); };
    const pad = new Probepad(), enden = [pad.steck(), horchePads()];
    gerappelt = 0;
    zeige('geschleudert'); bild();
    expect(zeichen()).toBeNull();
    act(() => setzeGeraet('tasten')); expect(zeichen()).toBe('Leertaste');
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => document.body });
    for (let i = 0; i < 3; i++) { fireEvent.mouseDown(document.body, { button: 0 }); fireEvent.mouseUp(document.body, { button: 0 }); }
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => null });
    expect(gezogen).toBe(3);
    for (const k of ['ja', 'rt', 'ja'] as const) { pad.knopf(k); bild(); bild(); pad.knopf(k, false); bild(); }
    expect([gezogen, zeichen()]).toEqual([6, 'A']);
    expect([getan, gehuepft]).toEqual([[], []]);
    for (const f of enden) f();
    vergissGeraet();
  });
  it('liegt der Schuhkarton in Wurfrichtung, heißt der Knopf „Rein!“ statt „Werfen“', () => {
    const wurf = (): (string | undefined)[] => ['werfen', 'hinein'].map((art) => document.querySelector(`.skj-${art}`)?.textContent ?? undefined);
    zeige('alienTraegt'); expect(wurf()).toEqual([de['schuhkarton.jagd.werfen'], undefined]);
    hinein = true; spaeter(() => undefined); expect(wurf()).toEqual([undefined, de['schuhkarton.jagd.hinein']]);
    fireEvent.pointerDown(document.querySelector('.skj-hinein')!); expect(hand).toEqual(['schlag']);
    // Mit leerer Hand schlägt derselbe Knopf.
    spaeter((s) => { s.alien.traegt = null; }); expect(wurf()).toEqual([undefined, undefined]);
  });
  it('hat das Alien den leeren Flitzer, wirft derselbe Knopf ihn, und der Hinweis sagt es', () => {
    zeige('alienFlitzer'); expect(hinweise()).toEqual([de['schuhkarton.jagd.hinweis.flitzerHand']]);
    fireEvent.pointerDown(document.querySelector('.skj-werfen')!); expect(hand).toEqual(['schlag']);
    // Ein Ding wirft sie nicht: Das stellt sie nur ab.
    cleanup(); zeige('alienHaelt'); expect(document.querySelector('.skj-werfen')).toBeNull();
  });
  it('das Alien sieht am Knopf dasselbe: wie weit sich der in seiner Hand schon losgezappelt hat; ab der Hälfte warnt es der Hinweis', () => {
    const voll = (): number => document.querySelectorAll('.skj-greifen .skj-stuecke [data-voll]').length;
    zeige('alienTraegt'); jetzt!.menschen.find((m) => m.id === jetzt!.alien.traegt!.id)!.zappeln = 0; expect(voll()).toBe(0); expect(hinweise()).toEqual([de['schuhkarton.jagd.hinweis.inKarton']]);
    for (let mal = 1; mal < TRAGEN.treffer; mal++) {
      const satz = mal / TRAGEN.treffer < 0.5 ? 'inKarton' : 'reisstSichLos';
      spaeter((s) => { s.menschen.find((m) => m.id === s.alien.traegt!.id)!.zappeln = mal / TRAGEN.treffer; });
      expect(voll()).toBe(mal); expect(hinweise()).toEqual([de[`schuhkarton.jagd.hinweis.${satz}`]]);
    }
    cleanup(); zeige('alien'); expect(document.querySelector('.skj-stuecke')).toBeNull();
  });
  it('die Karte wird auf Tipp oder M groß und wieder klein; vom Alien steht nichts darauf', () => {
    zeige('mensch');
    const karte = (): HTMLElement => knopf('Karte');
    expect(karte().getAttribute('aria-expanded')).toBe('false'); expect(karte().querySelectorAll('[data-ich]')).toHaveLength(1);
    const klein = karte().innerHTML.length;
    druecke('Karte'); expect(karte().getAttribute('aria-expanded')).toBe('true');
    // Und das Kreuz in der Ecke: Wer darauf tippt, wird sie wieder los.
    expect(karte().querySelectorAll('[data-kreuz]')).toHaveLength(1);
    // Groß stehen auch die Gänge unter dem Boden darauf.
    expect(karte().innerHTML.length).toBeGreaterThan(klein);
    taste('KeyM'); expect(karte().getAttribute('aria-expanded')).toBe('false'); expect(karte().querySelector('[data-kreuz]')).toBeNull();
    const vorher = karte().innerHTML;
    spaeter((s) => { s.alien.hand.x += 8; s.alien.hand.z -= 5; }, 200); expect(karte().innerHTML).toBe(vorher);
    expect(getan).toEqual([]);
  });
  it('wer draußen ist, spielt nicht mehr mit: das Schild, ein Gesicht für jeden, dem er folgen kann, und zwei Knöpfe', () => {
    zeige('frei');
    expect(screen.getAllByRole('button').map((e) => e.getAttribute('aria-label') ?? e.textContent)).toEqual([expect.stringMatching(/Menü$/), 'Dem Alien folgen', 'Ole folgen', 'Fritzi folgen', 'Fliegen', 'Folgen']);
    expect(hinweise()).toEqual(['Du bist frei! Schau dich um.']); expect(document.querySelector('.skj-leben')).toBeNull();
    druecke('Fliegen'); druecke('Folgen'); druecke('Ole folgen'); druecke('Dem Alien folgen');
    expect(geschaut).toEqual(['haus', 'naechster', { folge: 1 }, { folge: 'alien' }]);
    taste('KeyE'); taste('KeyM'); taste('Digit1'); taste('Space'); hoch('Space'); taste('KeyQ');
    expect(geschaut.slice(4)).toEqual(['naechster', 'haus']);
    expect([getan, gehuepft, hand]).toEqual([[], [], []]);
  });
  it('beim Zuschauen führt der erste Knopf immer dorthin, wo man nicht ist, und das Gesicht, dem man folgt, ist gedrückt; der Satz geht von selbst', () => {
    zeige('frei');
    blick = { art: 'folgen', ziel: 2, filmt: false };
    spaeter((s) => { s.zeit += 20; });
    expect(knoepfe()).toEqual(['Ganzes Haus', 'Folgen']); expect(hinweise()).toEqual([]);
    expect(knopf('Fritzi folgen').getAttribute('aria-pressed')).toBe('true'); expect(knopf('Dem Alien folgen').getAttribute('aria-pressed')).toBe('false');
    // Wer gelöst hat, folgt niemandem mehr, auch wenn sich die Kamera noch merkt, wem.
    blick = { art: 'frei', ziel: 2, filmt: false }; spaeter();
    expect(knopf('Fritzi folgen').getAttribute('aria-pressed')).toBe('false');
    // Wer hinaus ist, hat kein Gesicht mehr zum Folgen, sondern sein Schildchen; im Schuhkarton bleibt eines.
    spaeter((s) => { istFrei(s, 2); insKarton(s, 1); });
    expect(screen.queryByRole('button', { name: 'Fritzi folgen' })).toBeNull(); screen.getByRole('img', { name: 'Fritzi ist draußen' });
    knopf('Ole folgen'); expect(screen.queryByRole('img', { name: 'Ole sitzt im Schuhkarton' })).toBeNull();
  });
  it('wer raus ist, sieht erst den Film ins Glas: So lange gibt es nichts zu drücken und nichts zu lesen, danach alles, und der Satz lange genug', () => {
    zeige('frei');
    blick = { art: 'haus', ziel: null, filmt: true };
    spaeter((s) => { Object.assign(s.stand.find((x) => x.id === s.ich.mensch)!, { lage: 'raus', faenge: 3 }); });
    expect([knoepfe(), hinweise(), screen.queryByRole('button', { name: 'Dem Alien folgen' })]).toEqual([[], [], null]);
    taste('KeyE'); taste('KeyM');
    expect(geschaut).toEqual([]);
    blick = { ...blick, filmt: false }; spaeter((s) => { s.zeit += GLASENDE; });
    expect([knoepfe(), hinweise()]).toEqual([['Fliegen', 'Folgen'], ['Deckel zu! Schau jetzt den anderen zu.']]);
    spaeter((s) => { s.zeit += KURZ.zuschauen - 1; }); expect(hinweise()).toHaveLength(1);
    spaeter((s) => { s.zeit += 2; }); expect(hinweise()).toEqual([]);
  });
  it('unter der Uhr steht nur, wer im Schuhkarton sitzt oder draußen ist', () => {
    zeige('mensch'); spaeter(heraus);
    expect(document.querySelectorAll('.skj-andere p')).toHaveLength(0);
    spaeter((s) => { insKarton(s, 1); istFrei(s, 2); });
    screen.getByRole('img', { name: 'Ole sitzt im Schuhkarton' }); screen.getByRole('img', { name: 'Fritzi ist draußen' });
  });
});

describe('Hinweise', () => {
  it('erst aus dem Schuhkarton, dann die Schlüssel, dann der Ausgang; dazwischen ist Ruhe', () => {
    zeige('mensch');
    expect(hinweise()).toEqual([de['schuhkarton.jagd.hinweis.karton.startloch']]);
    spaeter((s) => { s.zeit = 5; heraus(s); }); expect(hinweise()).toEqual([`Sucht ${jetzt!.schluessel.noetig} Schlüssel! Folge dem Zeichen.`]);
    spaeter((s) => { s.zeit = 12; }); expect(hinweise()).toEqual([de['schuhkarton.jagd.hinweis.erkunden']]);
    spaeter((s) => { s.zeit = 20; }); expect(hinweise()).toEqual([]);
    spaeter((s) => { kenntAusgaenge(s, 'klappe'); werkzeug(s, 'klappe'); }); spaeter((s) => { s.zeit = 60; alleSchluessel(s); }); expect(hinweise()).toEqual(['Alle Schlüssel da! Knackt einen Ausgang.']);
    spaeter((s) => { s.zeit = 70; }); expect(hinweise()).toEqual([]);
  });
  it('eine Panne beim Alien: erst was los ist, dann groß „Es repariert, lauf!“, dann die Rückkehr', () => {
    zeige('mensch');
    spaeter(heraus); spaeter((s) => { s.zeit = 30; kaputt(s, 'kabel'); }); expect(hinweise()).toEqual([de['schuhkarton.jagd.hinweis.panne.kabel']]);
    expect(document.querySelector('.skj-hinweis svg')).not.toBeNull();
    spaeter((s) => pflicht(s, 'geht')); expect(hinweise()).toEqual(['Es repariert, lauf!']);
    expect(document.querySelector('.skj-hinweis')!.getAttribute('data-ton')).toBe('gross');
    spaeter((s) => pflicht(s, 'weg')); spaeter((s) => { s.zeit += 5; }); expect(hinweise()).toEqual([]);
    spaeter((s) => pflicht(s, 'kommt')); expect(hinweise()).toEqual(['Es kommt wieder! Versteck dich!']);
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
  it('stellt ein, wie schnell sich die Kamera dreht, auch wenn mit dem Finger gespielt wird; das Alien dreht seine nicht', () => {
    vergissTempo(); zeige('mensch'); taste('Escape');
    const regler = screen.getByRole('slider', { name: 'Kamera drehen' }) as HTMLInputElement;
    expect(regler.value).toBe(String(TEMPO.vorgabe));
    fireEvent.change(regler, { target: { value: '8' } });
    expect([holeTempo(), localStorage.getItem('schuhkarton-kameratempo')]).toEqual([8, '8']);
    cleanup(); vergissTempo(); zeige('alien'); taste('Escape');
    expect(screen.queryByRole('slider', { name: 'Kamera drehen' })).toBeNull();
  });
  it.each([['mensch', 'Stick', 'Finger', /läufst dem Finger nach/], ['alien', 'Finger', 'Stick', /Daumen schiebt die Hand/]] as const)('stellt die Steuerung der eigenen Rolle um: %s', (rolle, vorher, nachher, satz) => {
    localStorage.clear(); vergissSteuerung();
    zeige(rolle); taste('Escape');
    const wahl = (name: string): HTMLElement => screen.getByRole('radio', { name });
    expect(wahl(vorher).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(wahl(nachher));
    expect(wahl(nachher).getAttribute('aria-checked')).toBe('true'); expect(wahl(vorher).getAttribute('aria-checked')).toBe('false'); screen.getByText(satz);
    expect([holeSteuerung('mensch'), holeSteuerung('alien')]).toEqual(rolle === 'mensch' ? ['finger', 'finger'] : ['stick', 'stick']);
    // Pfeile auf dem Schalter schieben nicht auch noch die Figur.
    const gehoert = vi.fn(); window.addEventListener('keydown', gehoert);
    fireEvent.keyDown(wahl(nachher), { key: 'ArrowRight', code: 'ArrowRight' }); expect(gehoert).not.toHaveBeenCalled();
    window.removeEventListener('keydown', gehoert);
    localStorage.clear(); vergissSteuerung();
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
    taste('Digit1'); taste('Digit2'); taste('KeyE'); taste('Space');
    expect(getan).toEqual([]); expect(hand).toEqual([]); expect(uebersicht).toBe(false);
  });
  it('greift, schlägt und horcht mit Knopf oder Taste, je Druck einmal', () => {
    zeige('alien');
    expect(knoepfe()).toEqual(['Ganzes Haus', 'Horchen', 'Schlag', 'Greifen']);
    druecke(/Greifen/); lass(/Greifen/); taste('KeyE'); taste('KeyE', { repeat: true });
    druecke(/Schlag/); lass(/Schlag/); taste('Space'); hoch('Space');
    druecke(/Horchen/); lass(/Horchen/); taste('KeyQ'); taste('KeyQ', { repeat: true });
    expect(hand).toEqual(['greifen', 'greifen', 'schlag', 'schlag', 'horchen', 'horchen']); expect(gehuepft).toEqual([]);
  });
  it('mit jemandem in der Hand wirft derselbe Knopf, der sonst zuschlägt, auch nach einem Schlag', () => {
    zeige('alienTraegt');
    expect(knoepfe()).toEqual(['Ganzes Haus', 'Horchen', 'Werfen', 'Abstellen']);
    spaeter((s) => { s.alien.eigen!.schlagPause = 5; });
    druecke(/Werfen/); lass(/Werfen/); taste('Space'); hoch('Space'); druecke(/Abstellen/);
    expect(hand).toEqual(['schlag', 'schlag', 'greifen']); expect(knopf(/Werfen/).getAttribute('aria-disabled')).toBe('false');
  });
  it('mit einem Ding in der Hand heißt der große Knopf Abstellen, und die Faust ruht', () => {
    zeige('alienHaelt');
    expect(knoepfe()).toEqual(['Ganzes Haus', 'Horchen', 'Schlag', 'Abstellen']);
    druecke(/Schlag/); taste('Space'); druecke(/Abstellen/);
    expect(hand).toEqual(['greifen']); expect(knopf(/Schlag/).getAttribute('aria-disabled')).toBe('true');
  });
  it('vor dem passenden Ausgang macht der große Knopf ihn zu, und abgelegt wird mit dem kleinen daneben', () => {
    zeige('alienWaffeHand');
    expect(knoepfe()).toEqual(['Ganzes Haus', 'Horchen', 'Schlag', 'Abstellen']);
    druecke(/Abstellen/); expect([getan, hand]).toEqual([[], ['greifen']]);
    cleanup(); hand = [];
    zeige('alienWaffeDavor');
    expect(knoepfe()).toEqual(['Ganzes Haus', 'Horchen', 'Ablegen', 'Zumachen']);
    druecke(/Zumachen/); expect([getan, hand]).toEqual([[{ art: 'zumachen' }], []]);
    druecke(/Ablegen/); expect(hand).toEqual(['greifen']);
  });
  it('am falschen Ausgang sagt der Knopf es und tut nichts', () => {
    zeige('alienWaffeFalsch');
    expect(knoepfe()).toEqual(['Ganzes Haus', 'Horchen', 'Ablegen', 'Falsch']);
    druecke(/Falsch/); taste('KeyE');
    expect([getan, hand]).toEqual([[], []]);
    expect(knopf(/Falsch/).getAttribute('aria-disabled')).toBe('true');
  });
  it('solange es jemanden trägt, führt ein Zeichen zum Schuhkarton und keins mehr zu den Ausgängen', () => {
    zeige('alien');
    const zeichen = (art: string): number => document.querySelectorAll(`.skj-auswege [data-art="${art}"]`).length;
    // Drei geloste, die Grabung und der Käfig mit der Hakenkanone.
    expect([zeichen('karton'), zeichen('ausgang')]).toEqual([0, 5]);
    spaeter((s) => { s.alien.traegt = { id: 0, seit: s.zeit } as never; });
    expect([zeichen('karton'), zeichen('ausgang')]).toEqual([1, 0]); expect(hinweise()).toEqual([de['schuhkarton.jagd.hinweis.inKarton']]);
    spaeter((s) => { s.alien.traegt = null; }); expect([zeichen('karton'), zeichen('ausgang')]).toEqual([0, 5]);
  });
  it('nach dem Schlag läuft ein Ring, und so lange tut der Knopf nichts', () => {
    zeige('alienFaust');
    const ring = (): number => Number(document.querySelector<SVGElement>('.skj-schlag .skj-ring-stand')!.style.strokeDashoffset);
    expect(ring()).toBe(1);
    druecke(/Schlag/); expect(hand).toEqual([]);
    spaeter((s) => { s.zeit += 4; s.alien.eigen!.schlagPause /= 2; }); expect(ring()).toBeCloseTo(0.5);
    spaeter((s) => { s.alien.eigen!.schlagPause = 0; }); expect(document.querySelector('.skj-schlag .skj-ring')).toBeNull();
    druecke(/Schlag/); expect(hand).toEqual(['schlag']);
  });
  it('zu allem Kaputten führt ein Zeichen; erst davor heißt der große Knopf Reparieren, mit voller Hand nie', () => {
    zeige('alienPannen');
    const zeichen = (mehr = ''): number => document.querySelectorAll(`.skj-auswege [data-art="panne"]${mehr}`).length;
    expect([zeichen(), zeichen('[data-davor]')]).toEqual([2, 0]);
    expect(knoepfe().at(-1)).toBe('Greifen');
    taste('KeyE'); expect(hand).toEqual(['greifen']);
    spaeter((s) => { Object.assign(s.alien.hand, STATIONEN.socken); });
    expect([knoepfe().at(-1), zeichen('[data-davor]')]).toEqual(['Reparieren', 1]);
    druecke(/Reparieren/); taste('KeyE');
    expect(hand).toEqual(['greifen', 'socken', 'socken']);
    spaeter((s) => { s.alien.traegt = { id: 0, seit: s.zeit } as never; }); expect(knoepfe().at(-1)).toBe('Abstellen');
    spaeter((s) => { s.alien.traegt = null; pflicht(s, 'geht', 'socken'); }); expect(zeichen()).toBe(0);
  });
  it('hat es gekracht, leuchtet der Rand dort eine Weile, und beim ersten Mal steht dabei, was das heißt', () => {
    zeige('alien');
    spaeter((s) => { s.zeit = 60; });
    // Richtung 2 ist +x: im Bild des Alien rechts.
    gehoert = { ...STILLE, laerm: [{ um: jetzt!.zeit, richtung: 2 }] };
    spaeter(undefined, 100);
    const bogen = document.querySelector<HTMLElement>('.skj-laerm > div')!;
    expect(bogen.style.getPropertyValue('--grad')).toBe('90deg');
    expect(screen.getByRole('status').textContent).toContain('gekracht');
    spaeter((s) => { s.zeit += LAERM_S + 0.1; }, 100);
    expect(document.querySelector('.skj-laerm > div')).toBeNull();
  });
  it('was kaputt ist, sperrt den Knopf, dem es fehlt, und nur den', () => {
    zeige('alien');
    spaeter((s) => { s.alien.pannen = [{ spiel: 'teller', seit: s.zeit }]; });
    druecke(/^Horchen/); taste('KeyQ'); druecke(/^Schlag/); expect(hand).toEqual(['schlag']);
    spaeter((s) => { s.alien.pannen = [{ spiel: 'buecher', seit: s.zeit }]; });
    druecke(/^Schlag/); taste('Space'); druecke(/^Horchen/); expect(hand).toEqual(['schlag', 'horchen']);
    spaeter((s) => { s.alien.pannen = []; s.alien.eigen!.horchPause = 5; });
    druecke(/^Horchen/); expect(hand).toEqual(['schlag', 'horchen']);
  });
  it('wen das Horchen verraten hat, der bekommt einen Pfeil, solange er nicht im Bild ist; er vergeht wieder', () => {
    zeige('alien');
    const { alien, zeit } = jetzt!, pfeile = (): number => screen.queryAllByRole('img', { name: 'Hier ist jemand' }).length;
    imBild = false;
    gehoert = { echos: [{ mensch: 0, x: alien.hand.x + 9, z: alien.hand.z, um: zeit }, { mensch: 0, x: alien.hand.x + 9, z: alien.hand.z + 1, um: zeit }, { mensch: 2, x: alien.hand.x, z: alien.hand.z - 9, um: zeit }], gescheppert: null, laerm: [], krach: [], tier: null };
    spaeter(undefined, 100); expect(pfeile()).toBe(2);
    imBild = true; spaeter(undefined, 100); expect(pfeile()).toBe(0);
    imBild = false; spaeter((s) => { s.zeit += ECHO_S; }, 100); expect(pfeile()).toBe(0);
  });
  it('wer ausbricht, dessen Gesicht steht da, solange der Server seinen Ort schickt: am Rand mit den Metern, im Bild über ihm; wer nur im Garten ist, bekommt keines', () => {
    zeige('alien');
    const { alien, zeit } = jetzt!, bricht = (): HTMLElement[] => screen.queryAllByRole('img', { name: 'Hier bricht jemand aus' });
    imBild = false;
    spaeter((s) => { s.menschen = [{ ...frischeSicht('mensch').menschen[0]!, x: 30, y: 0, z: -6 }]; }, 100); expect(bricht()).toHaveLength(0);
    spaeter((s) => { s.ausbrecher = [{ mensch: 0, x: alien.hand.x + 12, y: 0, z: alien.hand.z, seit: zeit }]; }, 100);
    expect(bricht().map((e) => e.textContent)).toEqual([expect.stringContaining('12 m')]);
    imBild = true; spaeter(undefined, 100); expect(bricht()).toHaveLength(1); expect(bricht()[0]!.textContent).not.toContain(' m');
    spaeter((s) => { s.ausbrecher = []; }, 100); expect(bricht()).toHaveLength(0);
    imBild = false; spaeter(undefined, 100); expect(bricht()).toHaveLength(0);
  });
  it('ist die Kreatur los, führt nur noch ein Pfeil zu ihr, mit den Metern, und kein Mensch steht mehr am Rand', () => {
    zeige('alien');
    const { alien, zeit } = jetzt!;
    imBild = false;
    gehoert = { ...STILLE, echos: [{ mensch: 0, x: alien.hand.x + 9, z: alien.hand.z, um: zeit }], tier: { x: alien.hand.x - 12, z: alien.hand.z, um: zeit } };
    spaeter((s) => { s.nurKreatur = true; }, 100);
    expect(screen.queryAllByRole('img', { name: 'Hier ist jemand' })).toHaveLength(0);
    const pfeil = screen.getByRole('img', { name: 'Hier läuft dein Tierchen' });
    expect(pfeil.dataset.tier).toBeDefined(); expect(pfeil.textContent).toContain('12');
    // Kaum hat es sie wieder, gilt das alte Bild.
    spaeter((s) => { s.nurKreatur = false; }, 100);
    expect(screen.queryAllByRole('img', { name: 'Hier läuft dein Tierchen' })).toHaveLength(0); expect(screen.queryAllByRole('img', { name: 'Hier ist jemand' })).toHaveLength(1);
  });
});

it('vor der ersten Sicht steht nichts da, und Tasten tun nichts', () => {
  jetzt = null;
  const { container } = render(<Spiel />);
  taste('KeyE'); taste('Digit1');
  expect(container.childElementCount).toBe(0); expect(getan).toEqual([]);
});
it('in der Verlängerung zählt die Uhr rot von vorn herunter, und der Rand leuchtet, auch beim Zuschauen; im Endspurt und nach dem Ende nicht', () => {
  zeige('endspurt');
  const stand = (): HTMLElement => document.querySelector('.skj-stand')!, rand = (): Element | null => document.querySelector('.skj-rotrand');
  expect([stand().dataset.verlaengerung, rand()]).toEqual([undefined, null]);
  spaeter((s) => { s.uhr = { ...s.uhr, phase: 'verlaengerung', rest: 178.2 }; });
  expect([stand().dataset.verlaengerung, stand().querySelector('b')!.textContent, stand().getAttribute('aria-label')]).toEqual(['true', '+2:59', expect.stringContaining('Verlängerung')]);
  expect(rand()).not.toBeNull(); expect(stand().dataset.endspurt).toBeUndefined();
  spaeter((s) => { s.menschen = s.menschen.filter((m) => m.id !== s.ich.mensch); s.stand.find((x) => x.id === s.ich.mensch)!.lage = 'raus'; });
  expect(rand()).not.toBeNull();
  spaeter((s) => { s.uhr = { ...s.uhr, phase: 'ende' }; });
  expect(rand()).toBeNull();
});
it('nach dem Ende bleibt nur das Schild', () => {
  zeige('riegel');
  spaeter((s) => { vor(s, 'klappe', 'offen'); s.uhr = { ...s.uhr, phase: 'ende' }; });
  expect(knoepfe()).toEqual([]);
});
