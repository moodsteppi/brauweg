import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, type Shop, type Truhen } from '../../api';
import { probeKonto } from '../probe-konto';
import { probeTagesmarkt } from '../probe-tagesmarkt';
import { setzeNichtHier } from '../../umfang';
import { ShopNeu, type ShopZiel } from './ShopNeu';

vi.mock('../Aufgaben', () => ({ FundBlatt: ({ fund }: { fund: { coins: number } }) => <div role="dialog" aria-label="Truhenfund">{fund.coins} Münzen</div> }));
vi.mock('../../spind/StueckBild', () => ({ StueckBild: () => <span /> }));
const umgebung = vi.hoisted(() => ({ steine: true }));
vi.mock('../../laufzeit', async () => ({ ...(await vi.importActual<object>('../../laufzeit')), mitEdelsteinen: () => umgebung.steine }));

const SHOP: Shop = {
  paesse: [],
  muenzpakete: [{ id: 'muenzen-mittel', nameKey: 'shop.muenzen-mittel', gibt: { waehrung: 'coins', betrag: 1500 }, cents: null, gems: 100, coins: null, bonus: 5, kaufbar: true }],
  edelsteinpakete: [{ id: 'edelsteine-klein', nameKey: 'shop.edelsteine-klein', gibt: { waehrung: 'gems', betrag: 50 }, cents: 299, gems: null, coins: null, bonus: null, kaufbar: false }],
  jetonpakete: [{ id: 'brojetons-klein', nameKey: 'shop.brojetons-klein', gibt: { waehrung: 'broJetons', betrag: 500 }, cents: null, gems: null, coins: 40, bonus: null, kaufbar: true }],
  truhen: [{ id: 'truhe-gold', grad: 'gold', nameKey: 'truhe.gold', gems: 60, von: 650, bis: 1150 }],
  kurs: 15,
  regale: [{ slot: 'skin', stuecke: [
    { id: 'skin-lea', slot: 'skin', nameKey: 'kosmetik.skin-lea', seltenheit: 'selten', preis: { coins: 3750, gems: 250 }, besessen: false, geschenk: false },
    { id: 'skin-tom', slot: 'skin', nameKey: 'kosmetik.skin-tom', seltenheit: 'episch', preis: { coins: 6750, gems: 450 }, besessen: false, geschenk: false },
  ] }],
  tischware: [{ id: 'blatt-rubin', art: 'blatt', wert: 'rubin', nameKey: 'deck.rubin', seltenheit: 'episch', preis: { coins: 1200, gems: 80 }, besessen: false }],
  angebote: {
    pakete: [
      { id: 'paket-winter', art: 'saison', nameKey: 'angebot.paket-winter', waehrung: 'gems', stuecke: [{ id: 'aura-schneeflocken', besessen: false }], muenzen: 500, wert: 192, preis: 129, gekauft: false, endetAm: '2027-01-06T23:00:00.000Z' },
      { id: 'woche-kaminabend', art: 'woche', nameKey: 'angebot.woche-kaminabend', waehrung: 'coins', stuecke: [{ id: 'szene-kaminzimmer', besessen: false }], muenzen: 0, wert: 1065, preis: 799, gekauft: false, endetAm: '2026-12-13T23:00:00.000Z' },
    ],
    deal: { itemId: 'skin-tom', slot: 'skin', seltenheit: 'episch', normalpreis: 450, preis: 338, rabatt: 25, besessen: false, endetAm: '2026-12-10T23:00:00.000Z' },
    startgeschenk: { betrag: 50, geholt: false },
  },
};
const TRUHEN: Truhen = { tag: { id: 'tag', art: 'tag', grad: 'holz', von: 1, bis: 3, offen: true, geholt: false, coins: null, abStufe: null, fehltStufen: null }, stufen: [] };
const STAND = { coins: 5000, gems: 400, broJetons: 0 };

beforeEach(() => {
  umgebung.steine = true;
  vi.spyOn(api, 'tagesmarkt').mockImplementation(async () => probeTagesmarkt());
  vi.spyOn(api, 'shop').mockImplementation(async () => structuredClone(SHOP));
  vi.spyOn(api, 'chests').mockImplementation(async () => structuredClone(TRUHEN));
  vi.spyOn(api, 'buyItem').mockResolvedValue({ itemId: 'skin-lea', bezahlt: 250, waehrung: 'gems', stand: 150 });
  vi.spyOn(api, 'buyAngebot').mockResolvedValue({ angebotId: 'paket-winter', waehrung: 'gems', bezahlt: 129, stuecke: [], muenzen: 500, stand: STAND });
  vi.spyOn(api, 'startgeschenk').mockResolvedValue({ gems: 50, stand: STAND });
});
afterEach(() => { cleanup(); setzeNichtHier(null); vi.restoreAllMocks(); });
const zeige = (ziel: ShopZiel = { spiel: 'alle' }) =>
  render(<ShopNeu me={probeKonto({ coins: 5000, gems: 400 })} ziel={ziel} onGuthaben={vi.fn()} onSammlung={vi.fn()} />);

describe('Gemeinsame Angebotsseite', () => {
  it('öffnet mit Angeboten: Startgeschenk, Pakete, Sonderangebote und Deal', async () => {
    zeige();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Winterpaket' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Kaminabend' })).toBeInTheDocument();
    expect(screen.getByText('50 Edelsteine geschenkt')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Angebot aufdecken/ })).toHaveLength(3);
    expect(screen.getByRole('heading', { name: /^Edelstein-Deal des Tages/ })).toBeInTheDocument();
  });

  it('nennt den Preis des Deals nur auf dem Knopf', async () => {
    zeige();
    const deal = (await screen.findByRole('heading', { name: /^Edelstein-Deal des Tages/ })).closest('section')!;
    expect(within(deal).getAllByText('338')).toHaveLength(1);
    expect(within(deal).getByRole('button', { name: '338' })).toBeInTheDocument();
    expect(within(deal).getByText('450').tagName).toBe('DEL');
  });

  it('zeigt einen gekauften Deal als gekauft und bietet ihn nicht mehr an', async () => {
    const shop = structuredClone(SHOP);
    shop.angebote!.deal!.besessen = true;
    vi.mocked(api.shop).mockResolvedValue(shop);
    zeige();
    const deal = (await screen.findByRole('heading', { name: /^Edelstein-Deal des Tages/ })).closest('section')!;
    expect(within(deal).getByText('✓ Gekauft')).toBeInTheDocument();
    expect(within(deal).queryByRole('button', { name: '338' })).toBeNull();
  });

  it('zeigt beim Ladefehler einen Satz mit Knopf und lädt auf Tippen neu', async () => {
    vi.mocked(api.tagesmarkt).mockRejectedValueOnce(new Error('Funkloch'));
    vi.mocked(api.shop).mockRejectedValueOnce(new Error('Funkloch'));
    zeige();
    const meldung = await screen.findByRole('alert');
    fireEvent.click(within(meldung).getByRole('button', { name: 'Erneut versuchen' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Winterpaket' })).toBeInTheDocument();
  });

  it('kauft ein Paket erst nach der Rückfrage', async () => {
    zeige();
    const paket = (await screen.findByRole('heading', { name: 'Winterpaket' })).closest('article')!;
    fireEvent.click(within(paket as HTMLElement).getByRole('button', { name: '129' }));
    expect(api.buyAngebot).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '129 Edelsteine zahlen' }));
    await waitFor(() => expect(api.buyAngebot).toHaveBeenCalledExactlyOnceWith('paket-winter'));
  });

  it('zeigt sechs Tagesartikel mit bestätigtem Kauf zum Münzpreis', async () => {
    zeige();
    const auswahl = await screen.findByRole('region', { name: 'Heute für Münzen' });
    const karten = within(auswahl).getAllByRole('article');
    expect(karten).toHaveLength(6);
    const m = probeTagesmarkt();
    const angebot = m.angebote.find(a => !a.stufe && a.artikel && !a.besessen)!;
    fireEvent.click(within(document.getElementById(`markt-${angebot.id}`)!).getByRole('button'));
    fireEvent.click(screen.getByRole('button', { name: `${angebot.preis} Münzen zahlen` }));
    await waitFor(() => expect(api.buyItem).toHaveBeenCalledExactlyOnceWith(angebot.artikel!.id, 'coins', m.tag));
  });

  it('zeigt BroJetons nur, wo es Poker gibt', async () => {
    zeige();
    expect(await screen.findByRole('heading', { name: /BroJetons/ })).toBeInTheDocument();
    cleanup();

    // Der (ältere) Server schickt die Pakete weiter mit, der Laden zeigt sie trotzdem nicht.
    setzeNichtHier(['easypoker']);
    zeige();
    expect(await screen.findByRole('heading', { name: 'Kaminabend' })).toBeInTheDocument();
    expect(screen.queryByText(/BroJetons|Pokertisch/)).toBeNull();
  });

  it('zeigt in der App keine Edelsteine: kein Geschenk, kein Edelsteinpaket, kein Regal', async () => {
    umgebung.steine = false;
    zeige();
    expect(await screen.findByRole('heading', { name: 'Kaminabend' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Winterpaket' })).toBeNull();
    expect(screen.queryByText('50 Edelsteine geschenkt')).toBeNull();
    expect(screen.queryByRole('heading', { name: /Edelstein-Deal/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: /Alles für den Pinguin/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: /^Truhen/ })).toBeNull();
    expect(screen.getByRole('heading', { name: /^BroJetons/ })).toBeInTheDocument();
  });
});
