/** Anleitung, Übung und Ergebnis, dazu zwei Maße, die sonst nur das Auge prüft: Kontrast und Trefferfläche. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { siegerVon } from '@brauweg/schuhkarton-kern/jagd/wertung';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { frischeSicht, insKarton, istFrei } from '../proben/spielbilder';
import { holeSteuerung, setzeSteuerung, vergissSteuerung } from '../eingabe/steuerung';
import { Anleitung } from './Anleitung';
import { Ergebnis, auszeichnungen } from './Ergebnis';
import { Uebung } from './Uebung';
import { UEBUNGSZEIT } from './uebungslauf';

beforeEach(() => { localStorage.clear(); vergissSteuerung(); setzeSprachwahl('de'); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Anleitung', () => {
  it.each([['mensch', 'de'], ['mensch', 'en'], ['alien', 'de'], ['alien', 'en']] as const)('%s auf %s: drei Bildfolgen zu vier Bildern, je ein Titel und ein kurzer Satz', (rolle, sprache) => {
    setzeSprachwahl(sprache);
    render(<Anleitung rolle={rolle} onFertig={() => undefined} />);
    const bilder = screen.getAllByRole('listitem');
    expect(bilder).toHaveLength(3);
    for (const b of bilder) {
      const blaetter = [...b.querySelectorAll('.skj-folge-bild')];
      // Vier verschiedene Bilder: Ein doppeltes sähe aus, als hinge die Folge.
      expect(new Set(blaetter.map((x) => x.innerHTML)).size).toBe(4);
      const titel = b.querySelector('h3')!.textContent!;
      expect(titel).not.toContain('schuhkarton.'); expect(titel.split(/\s+/).length, titel).toBeLessThanOrEqual(5);
      const satz = b.querySelector('p')!.textContent!;
      expect(satz).not.toContain('schuhkarton.'); expect(satz.split(/\s+/).length, satz).toBeLessThanOrEqual(12);
    }
    // Zuletzt, worauf es ankommt: der Weg hinaus, für das Alien der Weg durch die Mauern davor.
    expect(bilder.at(-1)!.textContent).toMatch(rolle === 'mensch' ? /Sabotage.*Ausgang.*Gartentor|Sabotage.*exit.*gate/i : /Mauern.*Tor|wall.*gate/i);
  });
  it('ohne Bewegung liegen alle vier Bilder einer Folge nebeneinander', () => {
    const css = readFileSync(resolve('src/schuhkarton/jagd/oberflaeche/rahmen.css'), 'utf8'), ruhig = css.slice(css.indexOf('prefers-reduced-motion'));
    expect(ruhig).toMatch(/\.skj-folge-bild \{ visibility: visible; transform:/);
    for (const nr of [1, 2, 3, 4]) expect(css).toContain(`@keyframes skj-bild-${nr} `);
  });
  it('wechselt die Rolle, Escape schließt, „Kurz üben“ öffnet die Übung dieser Rolle', () => {
    const fertig = vi.fn();
    render(<Anleitung rolle="mensch" onFertig={fertig} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Alien' }));
    screen.getByText('Fang die Mehrheit!');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(fertig).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Kurz üben' }));
    expect(screen.getByRole('dialog', { name: 'Übung' }).getAttribute('data-rolle')).toBe('alien');
  });
});

describe('Übung', () => {
  it.each(['mensch', 'alien'] as const)('%s: dauert höchstens 90 s, auch wenn niemand etwas tut, und immer nur ein Hinweis', (rolle) => {
    expect(UEBUNGSZEIT).toBeLessThanOrEqual(90);
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
    render(<Uebung rolle={rolle} onFertig={() => undefined} />);
    expect(document.querySelectorAll('.skj-hinweis')).toHaveLength(1);
    act(() => { vi.advanceTimersByTime((UEBUNGSZEIT - 2) * 1000); });
    expect(screen.queryByText('Das reicht zum Üben.')).toBeNull();
    act(() => { vi.advanceTimersByTime(4000); });
    screen.getByText('Das reicht zum Üben.');
    expect(document.querySelectorAll('.skj-hinweis')).toHaveLength(0);
  }, 30_000);

  it('Alien: die Hand folgt dem Finger, und nur ein kurzer Tipp greift', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
    render(<Uebung rolle="alien" onFertig={() => undefined} />);
    const ebene = document.querySelector('[data-aufgabe]')!, dran = (): string | null => ebene.getAttribute('data-aufgabe');
    const bilder = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };
    expect(dran()).toBe('horchen');
    expect([...document.querySelectorAll('.skj-knoepfe button b')].map((e) => e.textContent)).toEqual(['Horchen', 'Schlag', 'Greifen']);
    // Wen es nicht gehört hat, den sieht es nicht: Vorher greift es ins Leere.
    fireEvent.pointerDown(screen.getByRole('button', { name: /Greifen/ }), { button: 0, pointerId: 4 }); bilder(1500);
    expect(dran()).toBe('horchen');
    fireEvent.pointerDown(screen.getByRole('button', { name: /Horchen/ }), { button: 0, pointerId: 4 }); bilder(1200);
    expect(dran()).toBe('greifen');
    fireEvent.pointerDown(screen.getByRole('button', { name: /Greifen/ }), { button: 0, pointerId: 4 }); bilder(1500);
    expect(dran()).toBe('karton');
  });
  it('ein zweiter Finger auf Springen lässt den Stick des ersten stehen', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    render(<Uebung rolle="mensch" onFertig={() => undefined} />);
    const buehne = document.querySelector('.skj-buehne')!, griff = (): string => (document.querySelector('.skj-stick > i') as HTMLElement).style.transform;
    const bild = (): void => { act(() => { vi.advanceTimersByTime(40); }); };
    const finger = (art: string, ort: Element, pointerId: number, clientX: number): void => { fireEvent(ort, new PointerEvent(art, { bubbles: true, cancelable: true, pointerId, clientX, clientY: 200 })); };
    finger('pointerdown', buehne, 1, 100); finger('pointermove', buehne, 1, 140); bild();
    const gezogen = griff();
    expect(gezogen).not.toBe('translate(0px, 0px)');
    const springen = screen.getByRole('button', { name: /Springen/ });
    finger('pointerdown', springen, 2, 700); finger('pointerup', springen, 2, 700); finger('pointerup', buehne, 2, 700); bild();
    expect(griff()).toBe(gezogen);
    finger('pointerup', buehne, 1, 140); bild();
    expect(griff()).toBe('translate(0px, 0px)');
  });
});

describe('Steuerung in Anleitung und Übung', () => {
  const uhr = (): void => { vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] }); };
  const bilder = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };
  const finger = (art: string, clientX: number, clientY: number): void => { fireEvent(document.querySelector('.skj-buehne')!, new PointerEvent(art, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', clientX, clientY })); };

  it('die Anleitung stellt immer die Rolle um, die man gerade liest', () => {
    render(<Anleitung rolle="mensch" onFertig={() => undefined} />);
    const an = (): string => screen.getByRole('radiogroup', { name: 'Steuerung' }).querySelector('[aria-checked="true"]')!.textContent!;
    expect(an()).toBe('Stick');
    fireEvent.click(screen.getByRole('radio', { name: 'Alien' })); expect(an()).toBe('Finger');
    fireEvent.click(screen.getByRole('radio', { name: 'Stick' })); expect(an()).toBe('Stick');
    expect([holeSteuerung('mensch'), holeSteuerung('alien')]).toEqual(['stick', 'stick']);
  });
  it('Mensch: Mit dem Finger läuft die Figur in der Übung zu ihm hin, und der gemalte Stick ist weg', () => {
    setzeSteuerung('mensch', 'finger'); uhr();
    render(<Uebung rolle="mensch" onFertig={() => undefined} />);
    expect(document.querySelector('.skj-stick')).toBeNull();
    // Der Schatten unter der Figur hängt an ihr.
    const ort = (): number => Number(/translate\(([-\d.]+)/.exec(document.querySelector('.skj-buehne ellipse[rx="30"][ry="9"]')!.parentElement!.getAttribute('transform')!)![1]);
    bilder(100); const vorher = ort();
    // Ohne Maße rechnet die Bühne mit zwei mal eins; ganz rechts ist damit weit vor ihr. Gezogen, sonst wäre es ein Tipp, und sie liefe weiter.
    finger('pointerdown', 1.9, 0.6); finger('pointermove', 30, 0.6); bilder(700); const weiter = ort(); expect(weiter).toBeGreaterThan(vorher + 40);
    // Am Würfel ist Schluss, bis man springt. Zurück geht es, solange der Finger zieht, und keinen Schritt weiter.
    finger('pointermove', -30, 0.6); bilder(120); finger('pointerup', -30, 0.6); bilder(400); const steht = ort(); expect(steht).toBeLessThan(weiter - 20); expect(steht).toBeGreaterThan(40);
    bilder(400); expect(ort()).toBeCloseTo(steht, 0);
  });
  it('Alien: Mit dem Stick schieben auch die Tasten die Hand', () => {
    setzeSteuerung('alien', 'stick'); uhr();
    render(<Uebung rolle="alien" onFertig={() => undefined} />);
    const bild = (): string => document.querySelector('.skj-buehne svg')!.innerHTML;
    bilder(300); const vorher = bild(); bilder(100);
    fireEvent.keyDown(window, { code: 'KeyD', key: 'd' }); bilder(300); fireEvent.keyUp(window, { code: 'KeyD', key: 'd' });
    expect(bild()).not.toBe(vorher); expect(document.querySelector('.skj-buehne')!.getAttribute('data-steuerung')).toBe('stick');
  });
});

describe('Ergebnis', () => {
  const ende = (sieger: 'menschen' | 'alien', rolle: 'mensch' | 'alien' = 'mensch'): Sicht => {
    const s = frischeSicht(rolle);
    s.uhr.phase = 'ende';
    s.ergebnis = { sieger, grund: sieger === 'alien' ? 'zeitUm' : 'entkommen' };
    const lage = (id: number, wo: 'frei' | 'raus' | 'haus'): void => { s.stand.find((x) => x.id === id)!.lage = wo; };
    if (sieger === 'menschen') { istFrei(s, 0); istFrei(s, 1); istFrei(s, 2); }
    else { lage(0, 'raus'); lage(1, 'haus'); insKarton(s, 2); }
    s.zusatz.wertung = { auszeichnungen: [{ sitz: 1, titel: { de: 'Türöffner', en: 'Door opener' } }, { sitz: 'x' }, null, { sitz: 2 }] } as never;
    return s;
  };
  it('sagt, wer gewonnen hat, wer entkommen ist und wer was bekommt', () => {
    const nochmal = vi.fn();
    render(<Ergebnis sicht={ende('menschen')} gastgeber={null} onNochmal={nochmal} onVerlassen={() => undefined} />);
    screen.getByRole('heading', { name: 'Die Menschen gewinnen!' }); screen.getByText('Gewonnen'); screen.getByText('Alle sind entkommen.');
    const leute = screen.getAllByRole('listitem').map((e) => e.textContent);
    expect(leute.slice(0, 4)).toEqual(['KarlaAlien', 'Miaentkommen', 'Oleentkommen', 'Fritzientkommen']);
    expect(within(screen.getByRole('list', { name: 'Auszeichnungen' })).getAllByRole('listitem').map((e) => e.textContent)).toEqual(['TüröffnerMia']);
    fireEvent.click(screen.getByRole('button', { name: 'Noch mal' }));
    expect(nochmal).toHaveBeenCalledTimes(1);
  });
  it('gewinnt das Alien, steht bei jedem, wo er zuletzt war', () => {
    render(<Ergebnis sicht={ende('alien')} gastgeber={null} onNochmal={() => undefined} onVerlassen={() => undefined} />);
    screen.getByText('Verloren'); screen.getByText('Die Zeit ist um.');
    expect(screen.getAllByRole('listitem').map((e) => e.textContent).slice(0, 4)).toEqual(['KarlaAlien', 'MiaHaustier', 'Olenoch im Haus', 'Fritziim Schuhkarton']);
  });
  it('ging es nicht für alle gleich aus, steht die Zahl da; die Mehrheit gewinnt, auch für den, der es nicht geschafft hat', () => {
    for (const [frei, von, grund, rolle, titel, wie, satz] of [
      [3, 5, 'geteilt', 'mensch', 'Die Menschen gewinnen!', 'Gewonnen', 'Entkommen: 3 von 5.'], [3, 5, 'geteilt', 'alien', 'Die Menschen gewinnen!', 'Verloren', 'Entkommen: 3 von 5.'],
      [1, 3, 'geteilt', 'mensch', 'Das Alien gewinnt!', 'Verloren', 'Entkommen: 1 von 3.'], [1, 3, 'zeitUm', 'alien', 'Das Alien gewinnt!', 'Gewonnen', 'Die Zeit ist um. Entkommen: 1 von 3.'],
      [1, 2, 'geteilt', 'mensch', 'Unentschieden!', null, 'Genau die Hälfte ist entkommen.'], [2, 4, 'zeitUm', 'alien', 'Unentschieden!', null, 'Genau die Hälfte ist entkommen.'],
    ] as const) {
      const s = frischeSicht(rolle, von);
      // Mensch 0 bin ich, und ausgerechnet der blieb beim Alien.
      for (const x of s.stand) x.lage = x.id >= von - frei ? 'frei' : 'raus';
      s.uhr.phase = 'ende'; s.ergebnis = { sieger: siegerVon(s.stand.map((x) => ({ ort: x.lage === 'frei' ? 'frei' : 'raus' }))), grund };
      render(<Ergebnis sicht={s} gastgeber={null} onNochmal={() => undefined} onVerlassen={() => undefined} />);
      screen.getByRole('heading', { name: titel }); screen.getByText(satz);
      for (const wort of ['Gewonnen', 'Verloren']) expect(screen.queryByText(wort) !== null, `${frei} von ${von}, ${rolle}: ${wort}`).toBe(wort === wie);
      cleanup();
    }
  });
  it('für das Alien ist derselbe Ausgang verloren, und Gäste warten auf den Gastgeber', () => {
    render(<Ergebnis sicht={ende('menschen', 'alien')} gastgeber="Mia" onNochmal={() => undefined} onVerlassen={() => undefined} />);
    screen.getByText('Verloren');
    expect(screen.queryByRole('button', { name: 'Noch mal' })).toBeNull(); expect(screen.getByRole('status').textContent).toContain('Mia');
  });
  it('kaputte Auszeichnungen fallen weg, die Sprache stimmt', () => {
    setzeSprachwahl('en');
    expect(auszeichnungen(ende('alien').zusatz)).toEqual([{ sitz: 1, titel: 'Door opener' }]);
    expect(auszeichnungen({})).toEqual([]);
  });
});

describe('Lesbar und zu treffen', () => {
  const css = (p: string): string => readFileSync(resolve(process.cwd(), 'src/schuhkarton', p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const grund = css('schuhkarton.css'), jagd = css('jagd/oberflaeche/jagd.css') + css('jagd/oberflaeche/rahmen.css') + css('oberflaeche/rahmen/figurenwahl.css');
  const farben = Object.fromEntries([...grund.matchAll(/--([a-z]+):\s*(#[0-9a-f]{3,6})\b/gi)].map((m) => [m[1]!, m[2]!]));
  const hex = (wert: string): string => { 
    const v = /var\(--([a-z]+)/.exec(wert), h = v ? farben[v[1]!]! : wert.trim();
    if (h.length === 4) return `#${[...h.slice(1)].map((c) => c + c).join('')}`;
    if (h.length < 9) return h;
    // Durchscheinend: Schlimmstenfalls liegt etwas Weißes darunter.
    const deckt = parseInt(h.slice(7), 16) / 255;
    return `#${[1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * deckt + 255 * (1 - deckt)).toString(16).padStart(2, '0')).join('')}`;
  };
  const hell = (h: string): number => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const kontrast = (a: string, b: string): number => { const [x, y] = [hell(hex(a)), hell(hex(b))].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };

  it('jede Regel, die Schrift und Grund selbst setzt, hat mindestens 4,5 zu 1', () => {
    const regeln = [...jagd.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, wo, was]) => {
      const farbe = /(?:^|;|\s)color:\s*(var\(--[a-z]+\)|#[0-9a-f]{3,8})\s*;/i.exec(was!), flaeche = /background:\s*(var\(--[a-z]+\)|#[0-9a-f]{3,8})\s*;/i.exec(was!);
      return farbe && flaeche ? [{ wo: wo!.trim(), wert: kontrast(farbe[1]!, flaeche[1]!) }] : [];
    });
    expect(regeln.length).toBeGreaterThan(5);
    for (const r of regeln) expect(r.wert, r.wo).toBeGreaterThanOrEqual(4.5);
  });
  it.each([
    ['#2d2a32', 'var(--senf)'], ['#2d2a32', 'var(--creme)'], ['#2d2a32', 'var(--papier)'], ['#2d2a32', 'var(--blattgruen)'], ['#2d2a32', '#e3d6b8'],
    ['#8f3526', 'var(--papier)'], ['#3a6322', 'var(--papier)'], ['var(--pflaume)', 'var(--creme)'],
  ])('%s auf %s', (schrift, flaeche) => expect(kontrast(schrift, flaeche)).toBeGreaterThanOrEqual(4.5));
  it('die Steuerung sieht klein aus und ist trotzdem 56 px hoch zu treffen', () => {
    const hoch = Number(/\.sk \.skj-steuer \.skj-wahl button \{[^}]*min-height: (\d+)px/.exec(jagd)![1]), dazu = Number(/\.skj-steuer \.skj-wahl button::after \{[^}]*inset: -(\d+)px 0/.exec(jagd)![1]);
    expect(hoch).toBeLessThanOrEqual(40); expect(hoch + 2 * dazu).toBeGreaterThanOrEqual(56);
  });
  it('kein Knopf wird irgendwo kleiner als 56 px gemacht', () => {
    for (const [, wo, was] of jagd.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/button|skj-(?:klein|gross|tun|springen|schlag|uebersicht)\b(?!.*(?:svg|\.skj-bild| b| i| small|::))/.test(wo!)) continue;
      // Was im Knopf steht oder an ihm klebt, ist nicht seine Tippfläche.
      if (/button[^,]*(?: \S|::)/.test(wo!.trim())) continue;
      // Der Schalter für die Steuerung ist mit Absicht klein gemalt; treffen kann man ihn auch darüber und darunter.
      if (wo!.includes('.skj-steuer .skj-wahl button')) continue;
      for (const [, px] of was!.matchAll(/(?:^|;|\s)(?:min-)?(?:height|width):\s*(\d+)px/g)) expect(Number(px), wo!.trim()).toBeGreaterThanOrEqual(56);
    }
  });
});
