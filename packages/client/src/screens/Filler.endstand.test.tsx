import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { FillerSicht } from '../minispiele/filler/sicht';

/*
 * Der Abschluss muss zum Sieger passen: Zusatzpunkte stehen dabei, Build
 * zaehlt Punkte, und zu viert liest nur „Unentschieden", wer Platz eins teilt.
 */

vi.mock('../api', () => ({
  spielartenApi: { liste: () => Promise.reject(new Error('ohne Spielarten')) },
  api: {
    sucheAbbrechen: vi.fn(() => Promise.resolve({ ok: true })),
    leaveTable: vi.fn(() => Promise.resolve({ ok: true })),
    aktiveSpieler: () => Promise.resolve({ aktiv: 3 }),
    defaults: vi.fn(() => new Promise(() => {})),
  },
}));

import { Brett } from './Filler';

function ende(teil: Partial<FillerSicht>): FillerSicht {
  const plaetze = 8 * 7;
  return {
    ich: 0,
    variante: 'klar',
    spalten: 8,
    zeilen: 7,
    farbzahl: 6,
    feld: Array.from({ length: plaetze }, (_, i) => (i < 28 ? 1 : 0)),
    grau: Array.from({ length: plaetze }, () => 0),
    besitzer: Array.from({ length: plaetze }, (_, i) => (i < 28 ? 1 : 0)),
    farbe: { 0: 0, 1: 1 },
    punkte: { 0: 28, 1: 28 },
    dran: 1,
    zug: 30,
    fertig: true,
    sieger: null,
    leftSeats: [],
    zuschauer: false,
    barrieren: [],
    barrierenUebrig: { 0: 0, 1: 0 },
    sterne: [],
    mauerSperre: 0,
    mauernJeZug: 0,
    mauernDiesenZug: 0,
    mauerPause: [],
    aufgegeben: null,
    ...teil,
  };
}

const SITZE = ['Robin', 'Mara', 'Alex', 'Kim'].map((displayName, seat) => ({
  seat,
  displayName,
  avatarUrl: null,
  isBot: false,
}));

function zeige(sicht: FillerSicht, eigenerSitz = 0): HTMLElement {
  return render(
    <Brett
      sicht={sicht}
      eigenerSitz={eigenerSitz}
      sitze={SITZE.slice(0, Object.keys(sicht.punkte).length)}
      binDran={false}
      gegenBot={false}
      getippt={null}
      onWaehle={() => {}}
      onBarriere={() => {}}
      onZurueck={() => {}}
      frist={null}
      onAufgeben={() => {}}
    />,
  ).container;
}

const ueberschrift = (container: HTMLElement): string =>
  container.querySelector('.fl-abschluss h2')?.textContent ?? '';
const nameVon = (container: HTMLElement, sitz: number): string =>
  container.querySelector(`.fl-spieler[data-sitz="${sitz}"] .fl-name`)?.textContent ?? '';

describe('Filler: Zusatzpunkte in Normal', () => {
  it('erklaert, warum 28 zu 28 verloren ist', () => {
    const c = zeige(ende({ sieger: 1, punkteZuschlagSitz1: 2, nachziehender: 1 }));
    expect(ueberschrift(c)).toBe('Verloren');
    expect(screen.getByText('28 zu 28 Feldern')).toBeTruthy();
    expect(
      screen.getByText(
        'Mit Zuschlag 28 zu 30: Dein Gegner hat 2 Punkte dazubekommen, weil du angefangen hast.',
      ),
    ).toBeTruthy();
    expect(nameVon(c, 1)).toBe('+2 · Mara');
    expect(nameVon(c, 0)).toBe('Robin');
  });

  it('und umgekehrt, warum es gewonnen ist — auch auf Sitz 0', () => {
    const c = zeige(ende({ sieger: 0, punkteZuschlagSitz1: 2, nachziehender: 0 }));
    expect(ueberschrift(c)).toBe('Gewonnen!');
    expect(
      screen.getByText(
        'Mit Zuschlag 30 zu 28: Du hast 2 Punkte dazubekommen, weil dein Gegner angefangen hat.',
      ),
    ).toBeTruthy();
    expect(nameVon(c, 0)).toBe('+2 · Robin');
  });

  it('schweigt nach einer Aufgabe, ohne Zuschlag und bei einem Server von vorher', () => {
    for (const teil of [
      { sieger: 0, aufgegeben: 1, punkteZuschlagSitz1: 2, nachziehender: 1 },
      { punkteZuschlagSitz1: 0, nachziehender: 1 },
      {},
    ] satisfies Partial<FillerSicht>[]) {
      const c = zeige(ende(teil));
      expect(c.querySelector('.fl-abschluss')).not.toBeNull();
      expect(c.querySelector('.fl-zuschlag')).toBeNull();
      expect(nameVon(c, 1)).toBe('Mara');
    }
  });
});

describe('Filler: Abschluss', () => {
  it('zaehlt in Build Punkte, weil der Startstern zwei bringt', () => {
    zeige(ende({ variante: 'build', punkte: { 0: 28, 1: 29 }, sieger: 1 }));
    expect(screen.getByText('28 zu 29 Punkten')).toBeTruthy();
  });

  const vier = (teil: Partial<FillerSicht>): FillerSicht =>
    ende({
      variante: 'extreme',
      farbe: { 0: 0, 1: 1, 2: 2, 3: 3 },
      barrierenUebrig: { 0: 0, 1: 0, 2: 0, 3: 0 },
      ...teil,
    });

  it('zu viert ist der Bestwert nie der eines Ausgeschiedenen', () => {
    const c = zeige(
      vier({ punkte: { 0: 30, 1: 20, 2: 40, 3: 10 }, ausgeschieden: [2], sieger: 0 }),
    );
    expect(ueberschrift(c)).toBe('Gewonnen!');
    expect(screen.getByText('Du 30 · Bestwert 30 Punkte')).toBeTruthy();
  });

  it('zu viert ist ein geteilter erster Platz nur fuer die Ersten unentschieden', () => {
    const geteilt = vier({ punkte: { 0: 30, 1: 30, 2: 20, 3: 5 }, sieger: null });
    expect(ueberschrift(zeige(geteilt, 1))).toBe('Unentschieden');
    expect(ueberschrift(zeige({ ...geteilt, ich: 2 }, 2))).toBe('Verloren');
  });

  it('nennt Zuschauern den Sieger und spricht sie nicht als Spieler an', () => {
    const zuZweit = ende({ zuschauer: true, sieger: 1, aufgegeben: 0 });
    const c = zeige(zuZweit, -1);
    expect(ueberschrift(c)).toBe('Mara gewinnt');
    expect(c.querySelector('.fl-abschluss p')?.textContent).toBe('Robin hat aufgegeben.');

    const punkte = { 0: 30, 1: 30, 2: 20, 3: 5 };
    const geteilt = zeige(vier({ zuschauer: true, punkte, sieger: null }), -1);
    expect(ueberschrift(geteilt)).toBe('Unentschieden');
    expect(geteilt.querySelector('.fl-abschluss p')).toBeNull();
  });
});
