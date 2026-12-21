import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * „Mit Google anmelden" in der iOS-App (seit dem 21.12.2026).
 *
 * Die Zusagen:
 *
 *   1. Google gibt es in der App nur, wenn die Huelle das Systemfenster meldet
 *      (`BRAUWEG_APP.google`) UND der Server eine iOS-Client-ID nennt. Fehlt
 *      eins, bleibt es bei Apple allein, wie bisher.
 *   2. Googles Web-Bibliothek (GIS) wird in der App nie geladen.
 *   3. Das Fenster bekommt die iOS-Client-ID und die Nonce des Servers, und
 *      das Token geht denselben Weg wie im Web (`/api/auth/google`).
 *   4. Abbrechen ist kein Fehler; ein Fehlschlag der Huelle schon.
 *
 * `inApp` steht beim Laden von laufzeit.ts fest, deshalb hier ersetzt.
 */

vi.mock('../laufzeit', async () => {
  const echt = await vi.importActual<typeof import('../laufzeit')>('../laufzeit');
  return { ...echt, inApp: true };
});

const googleConfig = vi.fn();
const appleConfig = vi.fn();
const anbieterNonce = vi.fn();
const googleLogin = vi.fn();

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...echt,
    api: {
      ...echt.api,
      googleConfig: () => googleConfig(),
      appleConfig: () => appleConfig(),
      anbieterNonce: () => anbieterNonce(),
      googleLogin: (credential: string) => googleLogin(credential),
    },
  };
});

const ladeGoogle = vi.fn();
vi.mock('./anbieter', async () => {
  const echt = await vi.importActual<typeof import('./anbieter')>('./anbieter');
  return { ...echt, ladeGoogle: () => ladeGoogle() };
});

import { AnbieterKnoepfe } from './AnbieterKnoepfe';
import { GOOGLE_EREIGNIS } from './google-nativ';

const IOS_ID = '1234-ios.apps.googleusercontent.com';

/** Die Huelle mit Apple und (wahlweise) Google-Fenster. */
function huelle(mitGoogle = true) {
  const googleAnmelden = vi.fn();
  const appleAnmelden = vi.fn();
  window.BRAUWEG_APP = { apiBase: 'https://www.brauweg-spielen.de', plattform: 'ios', apple: true, google: mitGoogle };
  window.BrauwegNativ = mitGoogle ? { appleAnmelden, googleAnmelden } : { appleAnmelden };
  return {
    googleAnmelden,
    antworten(detail: unknown) {
      act(() => {
        window.dispatchEvent(new CustomEvent(GOOGLE_EREIGNIS, { detail }));
      });
    },
  };
}

async function leerlaufen(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

describe('Google in der iOS-App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete window.BRAUWEG_APP;
    delete window.BrauwegNativ;
    anbieterNonce.mockResolvedValue({ nonce: 'nonce-g' });
    googleConfig.mockResolvedValue({ clientId: 'web.apps.googleusercontent.com', iosClientId: IOS_ID });
  });

  it('alte Huelle ohne Fenster: nur Apple, der Server wird nicht gefragt', async () => {
    huelle(false);
    const { container } = render(
      <AnbieterKnoepfe zweck="anmelden" form="kacheln" onErfolg={() => {}} onFehler={() => {}} />,
    );
    await leerlaufen();
    expect(screen.getByRole('button', { name: 'Mit Apple anmelden' })).toBeTruthy();
    expect(container.querySelector('[data-anbieter="google"]')).toBeNull();
    expect(googleConfig).not.toHaveBeenCalled();
  });

  it('Server ohne iOS-Client-ID: kein Google-Knopf', async () => {
    huelle();
    googleConfig.mockResolvedValue({ clientId: 'web.apps.googleusercontent.com', iosClientId: null });
    const { container } = render(
      <AnbieterKnoepfe zweck="anmelden" form="kacheln" onErfolg={() => {}} onFehler={() => {}} />,
    );
    await leerlaufen();
    expect(googleConfig).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-anbieter="google"]')).toBeNull();
  });

  it('Fenster mit iOS-ID und Nonce, das Token geht an den Server; GIS wird nie geladen', async () => {
    const h = huelle();
    googleLogin.mockResolvedValue({ ok: true, neu: false });
    const onErfolg = vi.fn();
    render(<AnbieterKnoepfe zweck="anmelden" form="kacheln" onErfolg={onErfolg} onFehler={() => {}} />);

    const knopf = await screen.findByRole('button', { name: 'Mit Google anmelden' });
    fireEvent.click(knopf);
    await leerlaufen();
    expect(h.googleAnmelden).toHaveBeenCalledWith(IOS_ID, 'nonce-g');

    h.antworten({ idToken: 'google-id-token' });
    await leerlaufen();
    expect(googleLogin).toHaveBeenCalledWith('google-id-token');
    await waitFor(() => expect(onErfolg).toHaveBeenCalledWith({ anbieter: 'google', neu: false }));
    expect(ladeGoogle).not.toHaveBeenCalled();
    expect(appleConfig).not.toHaveBeenCalled();
  });

  it('auch in der Listenform: eigener Knopf mit Text', async () => {
    huelle();
    render(<AnbieterKnoepfe zweck="anmelden" onErfolg={() => {}} onFehler={() => {}} />);
    const knopf = await screen.findByRole('button', { name: /Mit Google anmelden/ });
    expect(knopf.className).toBe('anbieter-google-nativ');
  });

  it('abgebrochen ist kein Fehler, ein Fehlschlag der Huelle schon', async () => {
    const h = huelle();
    const onFehler = vi.fn();
    render(<AnbieterKnoepfe zweck="anmelden" form="kacheln" onErfolg={() => {}} onFehler={onFehler} />);
    const knopf = await screen.findByRole('button', { name: 'Mit Google anmelden' });

    fireEvent.click(knopf);
    await leerlaufen();
    h.antworten({ fehler: 'abgebrochen' });
    await leerlaufen();
    expect(onFehler).not.toHaveBeenCalled();
    expect(googleLogin).not.toHaveBeenCalled();

    await waitFor(() => expect(knopf).not.toBeDisabled());
    fireEvent.click(knopf);
    await leerlaufen();
    h.antworten({ fehler: 'fehlgeschlagen' });
    await leerlaufen();
    expect(onFehler).toHaveBeenCalledTimes(1);
    expect(googleLogin).not.toHaveBeenCalled();
  });
});
