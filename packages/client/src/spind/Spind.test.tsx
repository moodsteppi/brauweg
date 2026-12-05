import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { api, type RegalStueck, type Shop } from '../api';
import { probeKonto } from '../screens/probe-konto';
import { Spind } from './Spind';

/*
 * Der Spind mit Sets (Robin, 05.12.2026) gegen eine nachgestellte
 * Schnittstelle. Was er an den Server schickt, ist dasselbe, was
 * `packages/server/test/sets.test.ts` über die Leitung prüft: Kauf in
 * Edelsteinen, danach `skin-basis` und je Platz das Teil.
 */

vi.mock('../laufzeit', async (original) => ({
  ...(await original<typeof import('../laufzeit')>()),
  mitEdelsteinen: () => true,
}));

const stueck = (
  id: string,
  slot: string,
  gems: number,
  besessen: boolean,
  set?: string,
  seltenheit: RegalStueck['seltenheit'] = 'selten',
): RegalStueck =>
  ({
    id,
    slot,
    nameKey: `kosmetik.${id}`,
    seltenheit,
    preis: { coins: gems * 15, gems },
    besessen,
    geschenk: false,
    ...(set ? { set } : {}),
  }) as RegalStueck;

const SHOP = {
  regale: [
    {
      slot: 'skin',
      stuecke: [stueck('skin-basis', 'skin', 0, true, undefined, 'gewoehnlich'), stueck('skin-mia', 'skin', 300, false), stueck('skin-tom', 'skin', 450, true)],
    },
    {
      slot: 'hut',
      stuecke: [
        stueck('hut-bg-kappe', 'hut', 0, true, undefined, 'gewoehnlich'),
        // Ein altes gezeichnetes Extra: steht im Regal, aber nicht mehr im Spind.
        stueck('hut-strohhut', 'hut', 8, false, undefined, 'gewoehnlich'),
        stueck('hut-mia-bluete', 'hut', 160, false, 'skin-mia'),
        stueck('hut-tom-fliegerhaube', 'hut', 320, true, 'skin-tom'),
      ],
    },
    { slot: 'hals', stuecke: [stueck('hals-mia-schal', 'hals', 220, false, 'skin-mia'), stueck('hals-tom-schal', 'hals', 220, true, 'skin-tom')] },
    { slot: 'brille', stuecke: [stueck('brille-bg-rund', 'brille', 0, true, undefined, 'gewoehnlich')] },
    { slot: 'oberteil', stuecke: [stueck('oberteil-bg-muenze', 'oberteil', 0, true, undefined, 'gewoehnlich')] },
  ],
  tischware: [
    { id: 'lobbyemote-schneeball', art: 'lobbyemote', wert: 'schneeball', nameKey: 'lobbyemote.schneeball', seltenheit: 'selten', preis: { coins: 1800, gems: 120 }, besessen: false },
  ],
} as unknown as Shop;

beforeEach(() => {
  vi.spyOn(api, 'shop').mockResolvedValue(SHOP);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

function zeige(gems = 500): { onGeaendert: ReturnType<typeof vi.fn> } {
  const onGeaendert = vi.fn();
  // Ohne `teile` (frisches Konto) zeigt der Pinguin das Set „Bro“.
  render(<Spind me={probeKonto({ gems, avatar: {} })} onClose={vi.fn()} onGeaendert={onGeaendert} />);
  return { onGeaendert };
}

const tragen = () => vi.spyOn(api, 'wear').mockResolvedValue({ ok: true, avatar: {} });
const reiter = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};

it('kauft ein Set erst nach Rückfrage und zieht den ganzen Look an', async () => {
  const kauf = vi.spyOn(api, 'buyItem').mockResolvedValue({ itemId: 'skin-mia', bezahlt: 300, waehrung: 'gems', stand: 200 });
  const an = tragen();
  const { onGeaendert } = zeige();

  fireEvent.click(await screen.findByRole('button', { name: /Anne, 300 Edelsteine/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Set kaufen · 300' }));
  // Ein Tipp bucht nichts ab — erst die Rückfrage.
  expect(kauf).not.toHaveBeenCalled();
  expect(screen.getByRole('alertdialog', { name: /kaufen/ }).textContent).toContain('300');
  fireEvent.click(screen.getAllByRole('button', { name: 'Kaufen' }).at(-1)!);

  await waitFor(() => expect(onGeaendert).toHaveBeenCalled());
  expect(kauf).toHaveBeenCalledWith('skin-mia', 'gems');
  // Der Look ersetzt den alten ganz: Blüte und Schal; Brille und Münze von
  // „Bro“ waren nur gezeigt, nie gespeichert — also bleibt dort nichts stehen.
  expect(an.mock.calls).toEqual([
    ['skin', 'skin-basis'],
    ['hut', 'hut-mia-bluete'],
    ['hals', 'hals-mia-schal'],
  ]);
});

it('ohne genug Edelsteine bleibt der Kaufknopf der Rückfrage gesperrt', async () => {
  const kauf = vi.spyOn(api, 'buyItem');
  zeige(35);
  fireEvent.click(await screen.findByRole('button', { name: /Anne, 300 Edelsteine/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Set kaufen · 300' }));
  expect(screen.getByText('Dafür reicht es noch nicht.')).toBeTruthy();
  const knopf = screen.getAllByRole('button', { name: 'Kaufen' }).at(-1)! as HTMLButtonElement;
  expect(knopf.disabled).toBe(true);
  expect(kauf).not.toHaveBeenCalled();
});

it('zieht ein schon gekauftes Set ohne Kauf an', async () => {
  const kauf = vi.spyOn(api, 'buyItem');
  const an = tragen();
  zeige();
  fireEvent.click(await screen.findByRole('button', { name: /Tom, gekauft/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Set anziehen' }));
  await waitFor(() => expect(an).toHaveBeenCalledWith('hals', 'hals-tom-schal'));
  expect(an).toHaveBeenCalledWith('hut', 'hut-tom-fliegerhaube');
  expect(kauf).not.toHaveBeenCalled();
});

it('ein frisches Konto trägt das Set „Bro“', async () => {
  zeige();
  expect(await screen.findByRole('button', { name: 'Bro, angezogen' })).toBeTruthy();
});

it('mischt Teile aus verschiedenen Sets — und schreibt dabei den gezeigten Look fest', async () => {
  const an = tragen();
  zeige();
  reiter('Kopf');
  fireEvent.click(await screen.findByRole('button', { name: /Fliegerhaube \(Set Tom\), gekauft/ }));
  // Die alten gezeichneten Extras stehen nicht mehr im Spind.
  expect(screen.queryByRole('button', { name: /Strohhut/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Anziehen' }));
  await waitFor(() => expect(an).toHaveBeenCalledWith('hut', 'hut-tom-fliegerhaube'));
  // Brille und Münze waren nur gezeigt (kein Eintrag am Server) — jetzt stehen sie dort.
  expect(an).toHaveBeenCalledWith('brille', 'brille-bg-rund');
  expect(an).toHaveBeenCalledWith('oberteil', 'oberteil-bg-muenze');
});

it('ein Teil gibt es einzeln, mit Hinweis auf das ganze Set', async () => {
  const kauf = vi.spyOn(api, 'buyItem').mockResolvedValue({ itemId: 'hut-mia-bluete', bezahlt: 160, waehrung: 'gems', stand: 340 });
  tragen();
  zeige();
  reiter('Kopf');
  fireEvent.click(await screen.findByRole('button', { name: /Blüte \(Set Anne\), 160 Edelsteine/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Kaufen · 160' }));
  expect(screen.getByRole('alertdialog').textContent).toContain('Oder das ganze Set Anne für 300');
  fireEvent.click(screen.getAllByRole('button', { name: 'Kaufen' }).at(-1)!);
  await waitFor(() => expect(kauf).toHaveBeenCalledWith('hut-mia-bluete', 'gems'));
});

it('Hut ab und wieder auf, bevor das Profil nachlädt: beide Male geht es an den Server', async () => {
  const an = tragen();
  // Gespeichert ist der Look mit Kappe; `onGeaendert` lädt hier nichts nach,
  // `me` bleibt also der alte Stand mit Hut.
  const avatar = { skin: 'skin-basis', hut: 'hut-bg-kappe', brille: 'brille-bg-rund', oberteil: 'oberteil-bg-muenze' };
  const teile = ['hut-bg-kappe', 'brille-bg-rund', 'oberteil-bg-muenze'];
  render(<Spind me={probeKonto({ gems: 500, avatar, teile })} onClose={vi.fn()} onGeaendert={vi.fn()} />);
  reiter('Kopf');
  fireEvent.click(await screen.findByRole('button', { name: /BG-Kappe \(Set Bro\), angezogen/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Ablegen' }));
  await waitFor(() => expect(an).toHaveBeenCalledWith('hut', null));
  fireEvent.click(await screen.findByRole('button', { name: /BG-Kappe \(Set Bro\), gehört dir/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Anziehen' }));
  // Mit dem alten `me` verglichen sähe es aus, als sei die Kappe noch auf.
  await waitFor(() => expect(an).toHaveBeenLastCalledWith('hut', 'hut-bg-kappe'));
  expect(an).toHaveBeenCalledTimes(2);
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
  reiter('Emotes');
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
  reiter('Emotes');
  // „Winken“ heißt auch die Bühnenfigur; gemeint ist die Kachel.
  fireEvent.click((await screen.findAllByRole('button', { name: 'Winken' })).find((b) => b.classList.contains('sp-kachel'))!);
  expect(screen.getByRole('button', { name: 'Vorführen' })).toBeTruthy();
  expect(kauf).not.toHaveBeenCalled();
});
