import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Das HTML des Kleiderschranks, festgehalten als Snapshot.
 *
 * Die Snapshots sind am 24.12.2026 mit der Datei entstanden, in der noch die
 * alte Fassung hinter dem Schalter `neu` stand. Dass sie nach dem Löschen
 * unverändert grün sind, belegt: An der gezeigten Fassung hat sich nichts
 * geändert. Ändert jemand den Spind mit Absicht, gehört der Snapshot im
 * selben Zug erneuert (`npx vitest run src/screens/Kleiderschrank.test.tsx -u`).
 *
 * Der Pinguin steht nur als Marke mit seinen Eingaben da: Sonst fiele dieser
 * Test bei jeder neuen Zeichnung eines Huts um, die den Schrank nichts angeht.
 */

const ort = vi.hoisted(() => ({ app: false }));

vi.mock('../laufzeit', async () => {
  const echt = await vi.importActual<typeof import('../laufzeit')>('../laufzeit');
  return {
    ...echt,
    get inApp() {
      return ort.app;
    },
    mitEdelsteinen: () => !ort.app,
  };
});

vi.mock('../pinguin', () => {
  const marke = (name: string) => (eingaben: object) => <i data-figur={name} data-eingaben={JSON.stringify(eingaben)} />;
  return { Pinguin: marke('Pinguin'), StueckAllein: marke('StueckAllein'), StueckBild: marke('StueckBild') };
});

const aufrufe = vi.hoisted(() => ({
  wear: vi.fn(() => Promise.resolve({ ok: true })),
  buyItem: vi.fn(() => Promise.resolve({ ok: true })),
}));

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  const stueck = (id: string, slot: string, teil: object) => ({
    id,
    slot,
    nameKey: `item.${id}`,
    seltenheit: 'selten',
    preis: { coins: 300, gems: 20 },
    besessen: false,
    geschenk: false,
    ...teil,
  });
  return {
    ...echt,
    api: {
      ...echt.api,
      ...aufrufe,
      shop: () =>
        Promise.resolve({
          regale: [
            {
              slot: 'hut',
              stuecke: [
                stueck('hut-getragen', 'hut', { besessen: true }),
                stueck('hut-besitz', 'hut', { besessen: true, seltenheit: 'gewoehnlich' }),
                stueck('hut-kaufbar', 'hut', { seltenheit: 'episch' }),
                stueck('hut-eine-muenze', 'hut', { preis: { coins: 1, gems: 1 } }),
                stueck('hut-geschenk', 'hut', { geschenk: true, preis: { coins: 0, gems: 0 }, seltenheit: 'legendaer' }),
              ],
            },
            { slot: 'oberteil', stuecke: [stueck('oberteil-kaufbar', 'oberteil', {})] },
          ],
        }),
    },
  };
});

import { Kleiderschrank } from './Kleiderschrank';

/** Der Schalter der heutigen Fassung; fällt mit der alten weg. */
const HEUTIG = { neu: true };

async function zeige(onShop?: (artikel: string) => void): Promise<HTMLElement> {
  const nichts = (): void => undefined;
  // `.hb` ist die Wurzel, an die sich das Kaufblatt hängt (ImHub).
  const { container } = render(
    <div className="hb">
      <Kleiderschrank
        {...HEUTIG}
        getragen={{ hut: 'hut-getragen' }}
        onShop={onShop}
        onClose={nichts}
        onGetragen={nichts}
        onGuthaben={nichts}
      />
    </div>,
  );
  await act(async () => undefined);
  return container;
}

const fach = (id: string): HTMLElement => screen.getByRole('button', { name: new RegExp(`item\\.${id}`) });

describe.each([
  ['Web', false],
  ['App', true],
])('Kleiderschrank (%s)', (_name, app) => {
  beforeEach(() => {
    ort.app = app;
    vi.clearAllMocks();
  });

  it('Regal: getragen, im Besitz, kaufbar mit Schloss, Geschenk', async () => {
    expect(await zeige()).toMatchSnapshot();
  });

  it('Platz ohne Kleidung', async () => {
    const wurzel = await zeige();
    fireEvent.click(screen.getByRole('button', { name: 'Oberteil' }));
    expect(wurzel).toMatchSnapshot();
  });

  it('Geschenk wird nur anprobiert', async () => {
    const wurzel = await zeige();
    fireEvent.click(fach('hut-geschenk'));
    expect(wurzel).toMatchSnapshot();
    expect(aufrufe.buyItem).not.toHaveBeenCalled();
  });

  it('offenes Kaufblatt', async () => {
    await zeige();
    fireEvent.click(fach('hut-kaufbar'));
    expect(screen.getByRole('dialog', { name: 'Kauf bestätigen' })).toBeInTheDocument();
    expect(document.body).toMatchSnapshot();
  });

  it('mit Shop führt ein fremdes Stück dorthin statt ins Kaufblatt', async () => {
    const onShop = vi.fn();
    await zeige(onShop);
    fireEvent.click(fach('hut-kaufbar'));
    expect(onShop).toHaveBeenCalledWith('hut-kaufbar');
    expect(document.body).toMatchSnapshot();
  });
});
