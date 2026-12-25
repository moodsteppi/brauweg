/** Die Bahnauswahl vom Minigolf auf Englisch: Kurse, Themen und der Satz für die anderen am Tisch, ohne deutsche Reste. */
import { golf } from '@brauweg/game-golf';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../i18n';

vi.mock('../../api', async (echt) => {
  const modul = await echt<typeof import('../../api')>();
  return { ...modul, api: { ...modul.api, eigeneBestleistungen: () => Promise.reject(new Error('ohne Server')) } };
});

import { Bahnauswahl, BahnauswahlAnzeige } from './Bahnauswahl';
import { type Bahnwahl, beschreibeWahl, kursName, kursText, liesLobbydaten, regelnAusWahl, themaName } from './bahnwahl';
import { KARTEN } from './karten';

const daten = liesLobbydaten(JSON.parse(JSON.stringify(golf.lobbyDaten!())))!;
/** Bahnnamen sind Eigennamen und bleiben deutsch. Hier stehen Nummern, damit sie nicht als deutscher Rest zählen. */
const BAHNEN = KARTEN.map((karte, i) => ({ ...karte, name: `Hole no. ${i + 1}` }));

const DEUTSCH =
  /[äöüß„]|\b(du|dein|deine|der|das|ein|eine|und|oder|mit|auf|ist|nicht|nur|bitte|bahn|bahnen|kurs|kurse|stufe|thema|eis|wasser|portale|strudel|sprungfelder|drehkreuze|beschleuniger|loch|löcher|zufall|alle|ohne|eigene|auswahl)\b/i;

/** Alles, was ein Mensch auf der Seite lesen oder vorgelesen bekommen kann. */
function sichtbares(): string {
  const teile: string[] = [];
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    for (const name of ['aria-label', 'title', 'placeholder', 'alt']) teile.push(el.getAttribute(name) ?? '');
    for (const k of Array.from(el.childNodes)) if (k.nodeType === Node.TEXT_NODE) teile.push(k.textContent ?? '');
  }
  return teile.filter((s) => s.trim()).join(' | ');
}
function istEnglisch(...enthaelt: string[]): void {
  const text = sichtbares();
  for (const satz of enthaelt) expect(text).toContain(satz);
  expect(text).not.toMatch(DEUTSCH);
  // Ein Schlüssel ohne Text stünde roh auf der Seite.
  expect(text).not.toMatch(/\b(golf|spielart|auswahl)\.\w/);
}
async function zeige(wahl: Bahnwahl): Promise<void> {
  render(<Bahnauswahl daten={daten} wahl={wahl} onWahl={() => {}} karten={BAHNEN} />);
  await act(async () => {
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
  });
}

beforeEach(() => setzeSprachwahl('en'));
afterEach(() => {
  cleanup();
  setzeSprachwahl('de');
});

describe('Bahnauswahl auf Englisch', () => {
  it('zeigt die Kurse mit Namen und Satz', async () => {
    await zeige({ art: 'kurs', kurs: 'eiszeit' });
    expect(screen.getByRole('button', { name: 'Ice age' })).toBeInTheDocument();
    istEnglisch('Beginner round', 'Little friction, long paths');
  });

  it('zeigt die Themen im Filter', async () => {
    await zeige({ art: 'filter', schwierigkeit: [3], thema: 'eis' });
    expect(screen.getByRole('button', { name: 'Ice' })).toHaveAttribute('aria-pressed', 'true');
    istEnglisch('Portals', 'Whirlpools', 'Jump pads', 'Turnstiles', 'Boosters', 'Level 3');
  });

  it('zeigt die Themen an den einzelnen Bahnen', async () => {
    await zeige({ art: 'eigene', bahnen: [] });
    istEnglisch('Water', 'Bumpers', 'no zones');
  });

  it('sagt den anderen am Tisch in ihrer Sprache, was gilt', () => {
    render(<BahnauswahlAnzeige daten={daten} wahl={{ art: 'kurs', kurs: 'nachtkurs' }} karten={BAHNEN} />);
    istEnglisch('Night course');
  });
});

describe('Der Satz zur Wahl', () => {
  const FAELLE: [Bahnwahl, string, string][] = [
    [{ art: 'zufall' }, 'Zufällige Bahnen aus allen, leicht bis schwer', 'Random holes from all, easy to hard'],
    [{ art: 'kurs', kurs: 'eiszeit' }, 'Eiszeit', 'Ice age'],
    [{ art: 'eigene', bahnen: ['k01-der-erste-schlag', 'k02-der-sandkasten'] }, 'Eigene Bahnwahl', 'Custom selection'],
    [{ art: 'filter', schwierigkeit: [], thema: null }, 'Zufällige Bahnen: alle', 'Random holes: all'],
    [{ art: 'filter', schwierigkeit: [], thema: 'portal' }, 'Zufällige Bahnen: Nur Portale', 'Random holes: Portals only'],
    [{ art: 'filter', schwierigkeit: [2], thema: null }, 'Zufällige Bahnen: Stufe 2', 'Random holes: Level 2'],
    [{ art: 'filter', schwierigkeit: [5, 3, 4], thema: 'eis' }, 'Zufällige Bahnen: Eis · Stufe 3-5', 'Random holes: Ice · Levels 3-5'],
    // Für die Tischliste zu lang (dort „Gefilterte Auswahl"), im Satz steht es trotzdem ganz.
    [
      { art: 'filter', schwierigkeit: [1, 3, 5], thema: 'beschleuniger' },
      'Zufällige Bahnen: Beschleuniger · Stufe 1, 3, 5',
      'Random holes: Boosters · Levels 1, 3, 5',
    ],
  ];

  it('steht in der Sprache des Geräts', () => {
    for (const [wahl, , englisch] of FAELLE) expect(beschreibeWahl(wahl, daten)).toBe(englisch);
    setzeSprachwahl('de');
    for (const [wahl, deutsch] of FAELLE) expect(beschreibeWahl(wahl, daten)).toBe(deutsch);
  });

  it('der Regelwert am Tisch bleibt in jeder Sprache derselbe', () => {
    expect(regelnAusWahl({ art: 'kurs', kurs: 'eiszeit' }, {}, daten).variante).toBe('Eiszeit');
    expect(regelnAusWahl({ art: 'filter', schwierigkeit: [3, 4], thema: 'eis' }, {}, daten).variante).toBe('Eis · Stufe 3-4');
  });

  it('nennt einen Kurs, den dieser Client noch nicht kennt, mit den Worten des Servers', () => {
    const neu = { kennung: 'gibt-es-noch-nicht', name: 'Neuer Kurs', beschreibung: 'Ganz neu.', bahnen: [] };
    expect(kursName(neu)).toBe('Neuer Kurs');
    expect(kursText(neu)).toBe('Ganz neu.');
    expect(themaName({ kennung: 'gibt-es-noch-nicht', name: 'Neues Thema' })).toBe('Neues Thema');
  });
});
