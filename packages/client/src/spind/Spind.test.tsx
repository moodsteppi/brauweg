import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { api, type RegalStueck, type Shop } from '../api';
import { setzeSprachwahl } from '../i18n';
import { probeKonto } from '../screens/probe-konto';
import { Spind } from './Spind';

/*
 * Der Spind gegen eine nachgestellte Schnittstelle: Was er an den Server
 * schickt, ist dasselbe, was `packages/server/test/skins.test.ts` über die
 * Leitung prüft — Kauf in Edelsteinen, danach Anziehen auf Platz `skin`.
 */

vi.mock('../laufzeit', async (original) => ({
  ...(await original<typeof import('../laufzeit')>()),
  mitEdelsteinen: () => true,
}));

const skin = (id: string, gems: number, besessen: boolean, seltenheit: RegalStueck['seltenheit'] = 'selten'): RegalStueck => ({
  id,
  slot: 'skin',
  nameKey: `kosmetik.${id}`,
  seltenheit,
  preis: { coins: gems * 15, gems },
  besessen,
  geschenk: false,
});

const SHOP = {
  regale: [
    { slot: 'skin', stuecke: [skin('skin-basis', 0, true, 'gewoehnlich'), skin('skin-mia', 300, false), skin('skin-robin', 300, true)] },
    { slot: 'hut', stuecke: [{ id: 'hut-strohhut', slot: 'hut', nameKey: 'kosmetik.hut-strohhut', seltenheit: 'gewoehnlich', preis: { coins: 120, gems: 8 }, besessen: false, geschenk: false }] },
    { slot: 'brille', stuecke: [] },
  ],
  tischware: [
    { id: 'lobbyemote-schneeball', art: 'lobbyemote', wert: 'schneeball', nameKey: 'lobbyemote.schneeball', seltenheit: 'selten', preis: { coins: 1800, gems: 120 }, besessen: false },
  ],
} as unknown as Shop;

// Diese Proben halten den Ablauf ohne Kisten-Rework fest (Truhen statt
// Kisten). Der Umfang ist im Test „alles an", also schaltet die Weiche
// `?kisten=alt` hier zurück; die Kisten-Bildschirme prüft src/kisten/.
beforeEach(() => {
  window.history.replaceState(null, '', '/?kisten=alt');
  vi.spyOn(api, 'shop').mockResolvedValue(SHOP);
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
  cleanup();
  setzeSprachwahl('de');
  vi.restoreAllMocks();
  window.localStorage.clear();
});

function zeige(gems = 500): { onGeaendert: ReturnType<typeof vi.fn> } {
  const onGeaendert = vi.fn();
  render(<Spind me={probeKonto({ gems, avatar: {} })} onClose={vi.fn()} onGeaendert={onGeaendert} />);
  return { onGeaendert };
}

it('kauft einen Skin erst nach Rückfrage in Edelsteinen und zieht ihn gleich an', async () => {
  const kauf = vi.spyOn(api, 'buyItem').mockResolvedValue({ itemId: 'skin-mia', bezahlt: 300, waehrung: 'gems', stand: 200 });
  const an = vi.spyOn(api, 'wear').mockResolvedValue({ ok: true, avatar: { skin: 'skin-mia' } });
  const { onGeaendert } = zeige();

  fireEvent.click(await screen.findByRole('button', { name: /Anne, 300 Edelsteine/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Kaufen' }));
  // Ein Tipp bucht nichts ab — erst die Rückfrage.
  expect(kauf).not.toHaveBeenCalled();
  const frage = screen.getByRole('alertdialog', { name: /kaufen/ });
  expect(frage.textContent).toContain('300');
  fireEvent.click(screen.getAllByRole('button', { name: 'Kaufen' }).at(-1)!);

  await waitFor(() => expect(onGeaendert).toHaveBeenCalled());
  expect(kauf).toHaveBeenCalledWith('skin-mia', 'gems');
  expect(an).toHaveBeenCalledWith('skin', 'skin-mia');
});

it('ohne genug Edelsteine bleibt der Kaufknopf der Rückfrage gesperrt', async () => {
  const kauf = vi.spyOn(api, 'buyItem');
  zeige(35);
  fireEvent.click(await screen.findByRole('button', { name: /Anne, 300 Edelsteine/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Kaufen' }));
  expect(screen.getByText('Dafür reicht es noch nicht.')).toBeTruthy();
  const knopf = screen.getAllByRole('button', { name: 'Kaufen' }).at(-1)! as HTMLButtonElement;
  expect(knopf.disabled).toBe(true);
  expect(kauf).not.toHaveBeenCalled();
});

it('zieht einen schon gekauften Skin ohne Kauf an', async () => {
  const kauf = vi.spyOn(api, 'buyItem');
  const an = vi.spyOn(api, 'wear').mockResolvedValue({ ok: true, avatar: { skin: 'skin-robin' } });
  zeige();
  fireEvent.click(await screen.findByRole('button', { name: /Fiete, gekauft/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Anziehen' }));
  await waitFor(() => expect(an).toHaveBeenCalledWith('skin', 'skin-robin'));
  expect(kauf).not.toHaveBeenCalled();
});

it('der Start-Pinguin gehört allen und ist ohne Skin angezogen', async () => {
  zeige();
  expect(await screen.findByRole('button', { name: 'Bro, angezogen' })).toBeTruthy();
});

it('hat nur noch die Reiter Skins und Emotes', async () => {
  // Seit dem 05.12.2026 (Robin): Hüte, Brillen und Oberteile sind raus, auch
  // wenn der Shop sie noch als Regal schickt.
  zeige();
  await screen.findByRole('button', { name: /Anne/ });
  const reiter = screen.getByRole('navigation', { name: 'Fächer' });
  expect([...reiter.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Skins', 'Emotes']);
});

it('merkt sich das Öffnen, damit das Fähnchen „Neu“ im Profil verschwindet', async () => {
  zeige();
  await screen.findByRole('button', { name: /Anne/ });
  expect(window.localStorage.getItem('brauweg.spind.gesehen')).toBe('1');
});

it('kauft ein Lobby-Emote in Edelsteinen, ohne es anzuziehen', async () => {
  const kauf = vi.spyOn(api, 'buyItem').mockResolvedValue({ itemId: 'lobbyemote-schneeball', bezahlt: 120, waehrung: 'gems', stand: 380 });
  const an = vi.spyOn(api, 'wear');
  const { onGeaendert } = zeige();
  fireEvent.click(screen.getByRole('button', { name: 'Emotes' }));
  fireEvent.click(await screen.findByRole('button', { name: /Schneeball, 120 Edelsteine/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Kaufen' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Kaufen' }).at(-1)!);
  await waitFor(() => expect(onGeaendert).toHaveBeenCalled());
  expect(kauf).toHaveBeenCalledWith('lobbyemote-schneeball', 'gems');
  // Ein Emote spielt man ab, man trägt es nicht.
  expect(an).not.toHaveBeenCalled();
});

it('freie Emotes führt man ohne Kauf vor', async () => {
  const kauf = vi.spyOn(api, 'buyItem');
  zeige();
  fireEvent.click(screen.getByRole('button', { name: 'Emotes' }));
  // „Winken“ heißt auch die Bühnenfigur; gemeint ist die Kachel.
  fireEvent.click((await screen.findAllByRole('button', { name: 'Winken' })).find((b) => b.classList.contains('sp-kachel'))!);
  expect(screen.getByRole('button', { name: 'Vorführen' })).toBeTruthy();
  expect(kauf).not.toHaveBeenCalled();
});

it.each([
  ['de', 'Spind', /^Anne, 300 Edelsteine$/, 'Kaufen', 'Kostet 300 Edelsteine — du hast 500.'],
  ['en', 'Locker', /^Anne, 300 gems$/, 'Buy', 'Costs 300 gems — you have 500.'],
] as const)('auf %s heißt er „%s", und die Rückfrage ist ein ganzer Satz', async (sprache, titel, kachel, kaufen, satz) => {
  setzeSprachwahl(sprache);
  zeige();
  expect(screen.getByRole('heading', { name: titel })).toBeTruthy();
  fireEvent.click(await screen.findByRole('button', { name: kachel }));
  fireEvent.click(screen.getByRole('button', { name: kaufen }));
  // Der Preis steht fett dazwischen (`split('{preis}')`): Leerzeichen dürfen dabei nicht verloren gehen.
  expect(screen.getByRole('alertdialog').textContent).toContain(satz);
});
