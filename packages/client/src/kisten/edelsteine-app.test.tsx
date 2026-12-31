import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { KistenFund, KistenUebersicht } from '../api';
import { ChancenBlatt } from './ChancenBlatt';
import { KistenOeffnung, kartenVon } from './KistenOeffnung';
import { KistenReiter } from './KistenReiter';

/**
 * Kisten ohne Edelsteine in der App (laufzeit.ts, `mitEdelsteinen`): Wer nur
 * dort spielt, sieht die Währung nirgends und kann sie nicht ausgeben — dann
 * darf auch keine Kiste sie versprechen. Gutgeschrieben wird sie trotzdem;
 * das macht der Server, und auf der Webseite steht sie da.
 *
 * Jeder Fall einmal App, einmal Webseite: Nur das Paar zeigt, dass die Weiche
 * greift und nicht einfach überall etwas fehlt.
 */

const umgebung = vi.hoisted(() => ({ steine: true }));
vi.mock('../laufzeit', async () => ({ ...(await vi.importActual<object>('../laufzeit')), mitEdelsteinen: () => umgebung.steine }));

afterEach(() => {
  umgebung.steine = true;
});

const fund: KistenFund = {
  kisteId: 'k1',
  art: 'gold',
  quelle: 'stufe',
  inhalt: { muenzen: 60, edelsteine: 3, teile: [], joker: [], boosts: ['xp'], tischware: null, skin: null, uebrigeTeile: 0 },
  extraEdelsteine: 10,
  fertig: [],
  stand: { coins: 100, gems: 18, broJetons: 0 },
};

const chancen: KistenUebersicht['chancen'] = [
  {
    art: 'gold',
    muenzen: [50, 90],
    teile: { anzahl: 4, chance: 1, mindestEpisch: 1 },
    stufen: { selten: 0.6, episch: 0.3, legendaer: 0.1 },
    joker: 0.3,
    boost: 0.6,
    emote: 0.15,
    tischware: 0,
    edelsteine: { chance: 0.25, von: 2, bis: 5 },
    skin: 0.005,
    aufschliessenMs: 12 * 3_600_000,
    preisEdelsteine: 60,
  },
];

const daten: KistenUebersicht = {
  regal: [null, null, null, null],
  tag: { geholt: false, erfuellt: 2, noetig: 5 },
  stufen: [{ stufe: 20, art: 'gold', edelsteine: 10, offen: true, geholt: false, fehltStufen: 0 }],
  sammlung: [],
  joker: { selten: 0, episch: 0, legendaer: 0 },
  boosts: {},
  aktiv: [],
  kauf: [],
  chancen,
};

const alles = (): string => document.body.textContent ?? '';

describe('in der App', () => {
  beforeEach(() => {
    umgebung.steine = false;
  });

  it('Schild der Stufenkiste: der Kistenname wie bei Stufen ohne Edelsteine', () => {
    render(<KistenReiter daten={daten} onNeu={vi.fn()} onGuthaben={vi.fn()} />);
    expect(screen.getByText('Goldkiste')).toBeTruthy();
    expect(alles()).not.toMatch(/Edelstein/);
  });

  it('Öffnen: keine Edelstein-Karte, kein Film, und der Zähler zählt sie nicht mit', () => {
    expect(kartenVon(fund, []).map((k) => k.art)).toEqual(['muenzen', 'boost']);
    render(<KistenOeffnung fund={fund} onFertig={vi.fn()} />);
    expect(screen.getByLabelText('noch 2 Funde in der Kiste')).toBeTruthy();
    expect(document.querySelector('[src*="edelstein"]')).toBeNull();
    // Durchtippen bis zum Schluss: Auch „Alles erhalten" verrät nichts.
    fireEvent.click(screen.getByRole('button', { name: 'Kiste öffnen' }));
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(screen.getByText('Alles erhalten', { selector: 'h3' })).toBeTruthy();
    expect(document.querySelectorAll('.ko-alles li')).toHaveLength(2);
    expect(document.querySelector('[src*="edelstein"]')).toBeNull();
    expect(alles()).not.toMatch(/Edelstein/);
  });

  it('Chancen-Blatt: keine Zeile über Edelsteine, der Rest bleibt', () => {
    render(<ChancenBlatt chancen={chancen} onClose={vi.fn()} />);
    expect(alles()).not.toMatch(/Edelstein/);
    expect(screen.getByText('30 % auf einen Joker')).toBeTruthy();
    expect(screen.getByText('0,5 % auf einen ganzen Skin')).toBeTruthy();
  });
});

describe('auf der Webseite', () => {
  it('Schild der Stufenkiste nennt die Edelsteine', () => {
    render(<KistenReiter daten={daten} onNeu={vi.fn()} onGuthaben={vi.fn()} />);
    expect(screen.getByText('+10 Edelsteine')).toBeTruthy();
  });

  it('Öffnen: Edelstein-Karte mit Wurf und festen obendrauf', () => {
    const karten = kartenVon(fund, []);
    expect(karten.map((k) => k.art)).toEqual(['muenzen', 'edelsteine', 'boost']);
    expect(karten[1]!.wert).toBe('×13');
  });

  it('Chancen-Blatt nennt die Chance auf Edelsteine', () => {
    render(<ChancenBlatt chancen={chancen} onClose={vi.fn()} />);
    expect(screen.getByText('25 % auf 2–5 Edelsteine')).toBeTruthy();
  });
});
