import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { KistenFund, KistenUebersicht } from '../api';
import type { PartyMessage } from '../protocol';
import { setzeUmfang } from '../umfang';
import { ChancenBlatt } from './ChancenBlatt';
import { KistenOeffnung, kartenVon, rausFilm } from './KistenOeffnung';
import { SiegesKistenHinweis } from './SiegesKistenHinweis';
import { bereiteTruhen, kistenNeu, prozent, restText } from './kisten';

/**
 * Kisten im Client (Kisten-Rework, Teil 2/3): Der Client zeichnet nur, was
 * der Server liefert — diese Proben halten fest, dass aus einem Fund die
 * richtigen Karten werden, dass die Chancen vollständig dastehen und dass
 * ein Sieg den Hinweis bekommt, auch wenn das Regal voll ist.
 */

const fund = (teil: Partial<KistenFund['inhalt']> = {}, rest: Partial<KistenFund> = {}): KistenFund => ({
  kisteId: 'k1',
  art: 'gold',
  quelle: 'sieg',
  inhalt: { muenzen: 60, edelsteine: 0, teile: [], joker: [], boosts: [], tischware: null, skin: null, uebrigeTeile: 0, ...teil },
  extraEdelsteine: 0,
  fertig: [],
  stand: { coins: 100, gems: 5, broJetons: 0 },
  ...rest,
});

beforeEach(() => setzeUmfang(null));
afterEach(() => setzeUmfang(null));

describe('Weiche neu/alt', () => {
  it('neu nur mit Umfang kisten, ?kisten=alt holt das Alte zurück', () => {
    setzeUmfang(['kisten']);
    expect(kistenNeu('')).toBe(true);
    expect(kistenNeu('?kisten=alt')).toBe(false);
    setzeUmfang(['shop']);
    expect(kistenNeu('')).toBe(false);
  });

  it('die Zahl am Start ist mit Kisten die des Servers, ohne die alte', () => {
    setzeUmfang(['kisten']);
    expect(bereiteTruhen({ truhen: 1, kisten: 3 })).toBe(3);
    // Ein älterer Server ohne das Feld: lieber die alte Zahl als null.
    expect(bereiteTruhen({ truhen: 1 })).toBe(1);
    setzeUmfang([]);
    expect(bereiteTruhen({ truhen: 1, kisten: 3 })).toBe(1);
  });

  it('Restzeit und Prozente', () => {
    expect(restText(161 * 60_000)).toBe('2 Std 41');
    expect(restText(30_000)).toBe('1 Min');
    expect(restText(6 * 3_600_000)).toBe('6 Std');
    expect(prozent(0.005)).toBe('0,5 %');
    expect(prozent(0.25)).toBe('25 %');
  });
});

describe('Karten aus einem Fund', () => {
  it('Münzen, Edelsteine (mit festen obendrauf), Teile mit Stand, Joker, Boosts, Freigeschaltetes', () => {
    const karten = kartenVon(
      fund(
        {
          edelsteine: 3,
          teile: [{ ziel: 'skin-astronaut', art: 'skin', anzahl: 2 }],
          joker: [{ stufe: 'episch', anzahl: 1 }],
          boosts: ['xp'],
        },
        { extraEdelsteine: 4, fertig: ['skin-astronaut'] },
      ),
      [{ id: 'skin-astronaut', art: 'skin', stufe: 'episch', hat: 18, benoetigt: 20, besitzt: false, auffuellenPreis: 9 }],
    );
    expect(karten.map((k) => k.art)).toEqual(['muenzen', 'edelsteine', 'teil', 'joker', 'boost', 'fertig']);
    expect(karten[1]!.wert).toBe('×7');
    expect(karten[2]!.balken).toEqual({ hat: 20, benoetigt: 20 });
    expect(karten[2]!.stufe).toBe('episch');
  });

  it('ein ganzer Skin bekommt seine Karte nur einmal, nicht noch als „freigeschaltet"', () => {
    const karten = kartenVon(fund({ skin: 'skin-weihnacht' }, { fertig: ['skin-weihnacht'] }), []);
    expect(karten.filter((k) => k.schluessel.includes('skin-weihnacht'))).toHaveLength(1);
  });

  it('Öffnen: Kiste tippen, Karten nacheinander, am Ende Fertig', () => {
    const fertig = vi.fn();
    render(<KistenOeffnung fund={fund({ edelsteine: 2 })} onFertig={fertig} />);
    fireEvent.click(screen.getByRole('button', { name: 'Kiste öffnen' }));
    // Nach dem Truhenfilm kommt die erste Karte.
    return waitFor(() => expect(screen.getByText('1 von 2')).toBeTruthy(), { timeout: 3500 }).then(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
      expect(screen.getByText('2 von 2')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
      expect(screen.getByText('Alles erhalten', { selector: 'h3' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
      expect(fertig).toHaveBeenCalledOnce();
    });
  }, 6000);

  it('Gold-Truhe: aufplatzen ohne Münzregen, dann je Fund sein eigener Raus-Film, Zähler oben', () => {
    const { container } = render(<KistenOeffnung fund={fund({ edelsteine: 2 })} onFertig={() => {}} />);
    const filme = (): (string | null)[] =>
      [...container.ownerDocument.querySelectorAll('.ko-film video')].map((v) => v.getAttribute('src'));
    // Die ersten beiden Raus-Filme laden schon vor dem Tipp vor.
    expect(filme()).toEqual([
      '/truhe/truhe-gold-landen.mp4',
      '/truhe/truhe-gold-warten.mp4',
      '/truhe/truhe-gold-leer.mp4',
      '/truhe/truhe-gold-raus-muenzen.mp4',
      '/truhe/truhe-gold-raus-edelsteine.mp4',
    ]);
    // Oben steht, wie viele Funde drin sind; nach dem ersten noch einer.
    expect(screen.getByLabelText('noch 2 Funde in der Kiste')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Kiste öffnen' }));
    expect(container.ownerDocument.querySelector('.ko-film')?.getAttribute('data-bild')).toBe('auf');
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(screen.getByText('1 von 2')).toBeTruthy();
    expect(screen.getByLabelText('noch 1 Fund in der Kiste')).toBeTruthy();
    // Keine Karte mehr: Der Münzen-Film läuft, darunter nur die Schrift.
    expect(container.ownerDocument.querySelector('.ko-film')?.getAttribute('data-bild')).toBe('raus');
    expect(container.ownerDocument.querySelector('.truhe-film-raus[data-aktiv="true"]')?.getAttribute('src')).toBe(
      '/truhe/truhe-gold-raus-muenzen.mp4',
    );
    expect(container.ownerDocument.querySelector('.ko-karte')).toBeNull();
    expect(container.ownerDocument.querySelector('.ko-fund')?.getAttribute('data-film')).toBe('muenzen');
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(container.ownerDocument.querySelector('.truhe-film-raus[data-aktiv="true"]')?.getAttribute('src')).toBe(
      '/truhe/truhe-gold-raus-edelsteine.mp4',
    );
    expect(screen.queryByLabelText(/in der Kiste/)).toBeNull();
  });

  it('die Tageskiste hat jetzt auch ihre Filme', () => {
    const { container } = render(<KistenOeffnung fund={fund({ edelsteine: 2 }, { art: 'tag' })} onFertig={() => {}} />);
    expect(container.ownerDocument.querySelector('.ko-film video')?.getAttribute('src')).toBe('/truhe/truhe-tag-landen.mp4');
  });

  it('Raus-Film je Fund: feste Dinge in 3D, alles mit eigenem Bild als Lichtkugel', () => {
    expect(rausFilm({ art: 'muenzen', stufe: 'muenzen' })).toBe('muenzen');
    expect(rausFilm({ art: 'edelsteine', stufe: 'edelsteine' })).toBe('edelsteine');
    expect(rausFilm({ art: 'joker', stufe: 'legendaer' })).toBe('joker-legendaer');
    expect(rausFilm({ art: 'teil', stufe: 'episch' })).toBe('teil-episch');
    // Ein Teil ohne bekannte Stufe (Sammlung fehlt) fällt auf selten zurück.
    expect(rausFilm({ art: 'teil', stufe: undefined })).toBe('teil-selten');
    for (const art of ['boost', 'skin', 'tischware', 'fertig'] as const) expect(rausFilm({ art })).toBe('bild');
  });
});

describe('Chancen-Blatt', () => {
  it('zeigt je Kiste Münzen, Teile und die seltenen Funde mit Prozent', () => {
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
    render(<ChancenBlatt chancen={chancen} onClose={() => undefined} />);
    for (const zeile of [
      '50–90 Münzen',
      '4 Skin-Teile',
      'davon mindestens 1 episch',
      'Teile: 60 % selten · 30 % episch · 10 % legendär',
      '30 % auf einen Joker',
      '25 % auf 2–5 Edelsteine',
      '0,5 % auf einen ganzen Skin',
      'Aufschließen: 12 Std',
    ]) {
      expect(screen.getByText(zeile)).toBeTruthy();
    }
    // Was es in dieser Kiste nicht gibt, steht nicht da.
    expect(screen.queryByText(/Tisch-Kosmetik/)).toBeNull();
  });
});

describe('Hinweis nach dem Sieg', () => {
  const party = (kisten: PartyMessage['kisten']): PartyMessage => ({
    v: 1,
    game: 'doppelkopf',
    type: 'party',
    tableId: `t-${Math.random()}`,
    standings: [],
    seats: [
      { seat: 0, displayName: 'Ich', accountId: 'ich', isBot: false, avatarUrl: null },
      { seat: 1, displayName: 'Bot', accountId: null, isBot: true, avatarUrl: null },
    ] as PartyMessage['seats'],
    kisten,
  });

  it('meldet die eigene Kiste und das volle Regal, aber keine fremde', () => {
    setzeUmfang(['kisten']);
    render(<SiegesKistenHinweis accountId="ich" />);
    act(() => {
      window.dispatchEvent(new CustomEvent('brauweg:siegeskisten', { detail: party([{ seat: 1, art: 'gold' }]) }));
    });
    expect(screen.queryByRole('status')).toBeNull();
    act(() => {
      window.dispatchEvent(new CustomEvent('brauweg:siegeskisten', { detail: party([{ seat: 0, art: 'silber' }]) }));
    });
    expect(screen.getByRole('status').textContent).toContain('Silberkiste gewonnen');
    act(() => {
      window.dispatchEvent(new CustomEvent('brauweg:siegeskisten', { detail: party([{ seat: 0, voll: true }]) }));
    });
    expect(screen.getByRole('status').textContent).toContain('Regal ist voll');
  });
});
