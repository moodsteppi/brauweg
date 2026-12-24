import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Die Knoepfe "Mit Apple anmelden" / "Mit Google anmelden".
 *
 * Drei Zusagen, die sonst erst im Betrieb auffielen:
 *
 *   1. Ein Knopf erscheint NUR, wenn der Server fuer seinen Anbieter eine
 *      Client-ID nennt — und ohne Knopf laedt die Seite auch nichts von dort
 *      (kein Skript von Google oder Apple ohne Einrichtung).
 *   2. Auch MIT Knopf laedt nichts von dort, bevor jemand darauf tippt, und
 *      dann nur das Skript dieses einen Anbieters (Datenschutzerklaerung).
 *   3. Apples Dialog geht mit der Nonce des Servers auf, im Popup-Modus, mit
 *      Name und Mail, und der Vorname aus der allerersten Antwort geht an den
 *      Server — danach liefert Apple ihn nie wieder.
 *
 * Die Anbieter-Skripte selbst sind ersetzt: Sie kaemen aus dem Netz.
 */

const googleConfig = vi.fn();
const appleConfig = vi.fn();
const anbieterNonce = vi.fn();
const appleLogin = vi.fn();
const anbieterAbschliessen = vi.fn();

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...echt,
    api: {
      ...echt.api,
      googleConfig: () => googleConfig(),
      appleConfig: () => appleConfig(),
      anbieterNonce: () => anbieterNonce(),
      appleLogin: (idToken: string, vorname?: string) => appleLogin(idToken, vorname),
      anbieterAbschliessen: (schein: string, birthday: string, displayName?: string) =>
        anbieterAbschliessen(schein, birthday, displayName),
    },
  };
});

const ladeApple = vi.fn();
const ladeGoogle = vi.fn();
vi.mock('./anbieter', async () => {
  const echt = await vi.importActual<typeof import('./anbieter')>('./anbieter');
  return { ...echt, ladeApple: () => ladeApple(), ladeGoogle: () => ladeGoogle() };
});

const meldeSchritt = vi.fn();
vi.mock('../statistik-ereignis', () => ({ meldeSchritt: (s: string) => meldeSchritt(s) }));

import { ApiError } from '../api';
import { vergissAnbieterConfig } from './anbieter';
import { AnbieterKnoepfe } from './AnbieterKnoepfe';

function appleSdk(antwort: unknown) {
  const sdk = {
    auth: {
      init: vi.fn(),
      signIn: vi.fn(() => Promise.resolve(antwort)),
    },
  };
  window.AppleID = sdk as never;
  ladeApple.mockResolvedValue(sdk);
  return sdk;
}

function googleGis() {
  const gis = { accounts: { id: { initialize: vi.fn(), renderButton: vi.fn() } } };
  window.google = gis as never;
  ladeGoogle.mockResolvedValue(gis);
  return gis;
}

/** Googles Kachel bzw. Knopf vor dem ersten Tipp. */
const googleKnopf = () => screen.findByRole('button', { name: 'Mit Google anmelden' });

const NUR_APPLE = () => {
  googleConfig.mockResolvedValue({ clientId: null });
  appleConfig.mockResolvedValue({ clientId: 'de.brauweg-spielen.web', redirectUri: 'https://x/r' });
};
const NUR_GOOGLE = () => {
  googleConfig.mockResolvedValue({ clientId: 'id.apps.googleusercontent.com' });
  appleConfig.mockResolvedValue({ clientId: null, redirectUri: null });
};

/** Einmal leerlaufen lassen: Konfiguration, Skript und Nonce kommen asynchron. */
async function leerlaufen(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

describe('AnbieterKnoepfe', () => {
  let nonceZaehler = 0;

  beforeEach(() => {
    vergissAnbieterConfig();
    vi.clearAllMocks();
    delete window.AppleID;
    delete window.google;
    nonceZaehler = 0;
    anbieterNonce.mockImplementation(() => Promise.resolve({ nonce: `nonce-${++nonceZaehler}` }));
  });

  it('ohne Client-ID: kein Knopf und kein Skript von Google oder Apple', async () => {
    googleConfig.mockResolvedValue({ clientId: null });
    appleConfig.mockResolvedValue({ clientId: null, redirectUri: null });

    const { container } = render(
      <AnbieterKnoepfe zweck="anmelden" onErfolg={() => {}} onFehler={() => {}} />,
    );
    await leerlaufen();

    expect(container.innerHTML).toBe('');
    expect(screen.queryByRole('button', { name: /Apple/ })).toBeNull();
    expect(ladeApple).not.toHaveBeenCalled();
    expect(ladeGoogle).not.toHaveBeenCalled();
    expect(anbieterNonce).not.toHaveBeenCalled();
  });

  it('nur Apple eingerichtet: nur der Apple-Knopf, im Popup-Modus mit der Nonce des Servers', async () => {
    googleConfig.mockResolvedValue({ clientId: null });
    appleConfig.mockResolvedValue({
      clientId: 'de.brauweg-spielen.web',
      redirectUri: 'https://www.brauweg-spielen.de/api/auth/apple/rueckweg',
    });
    const sdk = appleSdk(null);

    const { container } = render(
      <AnbieterKnoepfe zweck="anmelden" onErfolg={() => {}} onFehler={() => {}} />,
    );
    await leerlaufen();

    const knopf = await screen.findByRole('button', { name: 'Mit Apple anmelden' });
    expect(container.querySelector('[data-anbieter="google"]')).toBeNull();
    fireEvent.click(knopf);
    await leerlaufen();
    expect(ladeGoogle).not.toHaveBeenCalled();
    expect(sdk.auth.init).toHaveBeenCalledWith({
      clientId: 'de.brauweg-spielen.web',
      scope: 'name email',
      redirectURI: 'https://www.brauweg-spielen.de/api/auth/apple/rueckweg',
      nonce: 'nonce-1',
      usePopup: true,
    });
  });

  it.each(['breit', 'kacheln'] as const)('%s: ohne Tippen kein Skript, keine Nonce', async (form) => {
    googleConfig.mockResolvedValue({ clientId: 'id.apps.googleusercontent.com' });
    appleConfig.mockResolvedValue({ clientId: 'de.brauweg-spielen.web', redirectUri: 'https://x/r' });
    googleGis();
    appleSdk(null);

    render(<AnbieterKnoepfe zweck="anmelden" form={form} onErfolg={() => {}} onFehler={() => {}} />);
    expect(await googleKnopf()).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Mit Apple anmelden' })).toBeEnabled();
    await leerlaufen();
    expect(ladeGoogle).not.toHaveBeenCalled();
    expect(ladeApple).not.toHaveBeenCalled();
    expect(anbieterNonce).not.toHaveBeenCalled();

    // Der Tipp auf Google laedt Google — und nur Google.
    fireEvent.click(await googleKnopf());
    await leerlaufen();
    expect(ladeGoogle).toHaveBeenCalledTimes(1);
    expect(ladeApple).not.toHaveBeenCalled();
    // Unser Knopf macht Googles eigenem Platz, der Hinweis sagt, wie es weitergeht.
    expect(screen.queryByRole('button', { name: 'Mit Google anmelden' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Google ist bereit');
  });

  it('Googles Skript scheitert: Meldung, und der naechste Tipp versucht es neu', async () => {
    NUR_GOOGLE();
    const gis = googleGis();
    ladeGoogle.mockRejectedValueOnce(new Error('nicht erreichbar'));
    const onFehler = vi.fn();
    render(<AnbieterKnoepfe zweck="anmelden" onErfolg={() => {}} onFehler={onFehler} />);

    fireEvent.click(await googleKnopf());
    await leerlaufen();
    expect(onFehler).toHaveBeenCalledTimes(1);
    expect(await googleKnopf()).toBeEnabled();

    fireEvent.click(await googleKnopf());
    await leerlaufen();
    expect(gis.accounts.id.renderButton).toHaveBeenCalledTimes(1);
    expect(onFehler).toHaveBeenCalledTimes(1);
  });

  it('Apples Skript scheitert: Meldung, und der naechste Tipp versucht es neu', async () => {
    NUR_APPLE();
    const sdk = appleSdk(null);
    ladeApple.mockRejectedValueOnce(new Error('nicht erreichbar'));
    const onFehler = vi.fn();
    render(<AnbieterKnoepfe zweck="anmelden" onErfolg={() => {}} onFehler={onFehler} />);

    const knopf = await screen.findByRole('button', { name: 'Mit Apple anmelden' });
    fireEvent.click(knopf);
    await leerlaufen();
    expect(onFehler).toHaveBeenCalledTimes(1);
    expect(sdk.auth.signIn).not.toHaveBeenCalled();

    fireEvent.click(knopf);
    await leerlaufen();
    expect(sdk.auth.signIn).toHaveBeenCalledTimes(1);
  });

  it('Browser blockiert Apples Fenster: kein Fehler, der zweite Tipp oeffnet sofort', async () => {
    NUR_APPLE();
    const sdk = appleSdk(null);
    sdk.auth.signIn.mockImplementationOnce(() => Promise.reject({ error: 'popup_blocked_by_browser' }));
    const onFehler = vi.fn();
    render(<AnbieterKnoepfe zweck="anmelden" onErfolg={() => {}} onFehler={onFehler} />);

    const knopf = await screen.findByRole('button', { name: 'Mit Apple anmelden' });
    fireEvent.click(knopf);
    await leerlaufen();
    expect(onFehler).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Apple ist bereit');

    fireEvent.click(knopf);
    // Ohne Warten: noch im Klick, sonst blockiert der Browser wieder.
    expect(sdk.auth.signIn).toHaveBeenCalledTimes(2);
    expect(ladeApple).toHaveBeenCalledTimes(1);
    await leerlaufen();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('Klick beim Laden verfallen: Apples Fenster wird gar nicht erst versucht', async () => {
    NUR_APPLE();
    const sdk = appleSdk(null);
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { isActive: false } });
    try {
      render(<AnbieterKnoepfe zweck="anmelden" onErfolg={() => {}} onFehler={() => {}} />);
      const knopf = await screen.findByRole('button', { name: 'Mit Apple anmelden' });
      fireEvent.click(knopf);
      await leerlaufen();
      expect(sdk.auth.signIn).not.toHaveBeenCalled();
      expect(screen.getByRole('status')).toHaveTextContent('Apple ist bereit');
      fireEvent.click(knopf);
      expect(sdk.auth.signIn).toHaveBeenCalledTimes(1);
      await leerlaufen();
    } finally {
      Reflect.deleteProperty(navigator, 'userActivation');
    }
  });

  it('nur Google eingerichtet: nach dem Tippen Googles eigener Knopf, kein Apple', async () => {
    googleConfig.mockResolvedValue({ clientId: 'id.apps.googleusercontent.com' });
    appleConfig.mockResolvedValue({ clientId: null, redirectUri: null });
    const gis = googleGis();

    const { container } = render(
      <AnbieterKnoepfe zweck="anmelden" onErfolg={() => {}} onFehler={() => {}} />,
    );
    fireEvent.click(await googleKnopf());

    await waitFor(() => expect(gis.accounts.id.renderButton).toHaveBeenCalled());
    expect(container.querySelector('.anbieter-google')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Apple/ })).toBeNull();
    expect(ladeApple).not.toHaveBeenCalled();
    const einrichtung = gis.accounts.id.initialize.mock.calls[0]![0] as {
      client_id: string;
      nonce: string;
    };
    expect(einrichtung.client_id).toBe('id.apps.googleusercontent.com');
    expect(einrichtung.nonce).toBe('nonce-1');
    expect(gis.accounts.id.renderButton.mock.calls[0]![1]).toMatchObject({ text: 'signin_with' });
  });

  it('der Vorname aus Apples erster Antwort geht an den Server, danach eine frische Nonce', async () => {
    googleConfig.mockResolvedValue({ clientId: null });
    appleConfig.mockResolvedValue({ clientId: 'de.brauweg-spielen.web', redirectUri: 'https://x/r' });
    const sdk = appleSdk({
      authorization: { id_token: 'id-token-1', code: 'c' },
      user: { email: 'anna@example.org', name: { firstName: 'Anna', lastName: 'Apfel' } },
    });
    appleLogin.mockResolvedValue({ ok: true, neu: true });
    const onErfolg = vi.fn();

    render(<AnbieterKnoepfe zweck="anmelden" onErfolg={onErfolg} onFehler={() => {}} />);
    const knopf = await screen.findByRole('button', { name: 'Mit Apple anmelden' });
    await waitFor(() => expect(knopf).not.toBeDisabled());

    fireEvent.click(knopf);
    await leerlaufen();

    expect(sdk.auth.signIn).toHaveBeenCalledTimes(1);
    expect(appleLogin).toHaveBeenCalledWith('id-token-1', 'Anna');
    expect(onErfolg).toHaveBeenCalledWith({ anbieter: 'apple', neu: true });
    await waitFor(() => expect(sdk.auth.init).toHaveBeenCalledTimes(2));
    expect(sdk.auth.init.mock.calls[1]![0]).toMatchObject({ nonce: 'nonce-2' });
  });

  it('im Popup abgebrochen ist kein Fehler', async () => {
    googleConfig.mockResolvedValue({ clientId: null });
    appleConfig.mockResolvedValue({ clientId: 'de.brauweg-spielen.web', redirectUri: 'https://x/r' });
    const sdk = appleSdk(null);
    sdk.auth.signIn.mockImplementation(() => Promise.reject({ error: 'popup_closed_by_user' }));
    const onFehler = vi.fn();

    render(<AnbieterKnoepfe zweck="anmelden" onErfolg={() => {}} onFehler={onFehler} />);
    const knopf = await screen.findByRole('button', { name: 'Mit Apple anmelden' });
    await waitFor(() => expect(knopf).not.toBeDisabled());
    fireEvent.click(knopf);
    await leerlaufen();

    expect(onFehler).not.toHaveBeenCalled();
    expect(appleLogin).not.toHaveBeenCalled();
  });

  /*
   * Neues Konto ueber Apple: Erst das Geburtsdatum — dieselbe Frage wie beim
   * Registrieren —, und angemeldet ist man erst danach.
   */
  it('ein neues Konto fragt erst nach Spielername und Geburtsdatum, der Vorschlag steht schon drin', async () => {
    googleConfig.mockResolvedValue({ clientId: null });
    appleConfig.mockResolvedValue({ clientId: 'de.brauweg-spielen.web', redirectUri: 'https://x/r' });
    appleSdk({ authorization: { id_token: 'id-token-neu', code: 'c' } });
    appleLogin.mockResolvedValue({ geburtstagNoetig: true, schein: 'schein-1', namensvorschlag: 'Anna' });
    anbieterAbschliessen.mockResolvedValue({ ok: true, neu: true });
    const onErfolg = vi.fn();

    render(<AnbieterKnoepfe zweck="anmelden" onErfolg={onErfolg} onFehler={() => {}} />);
    const knopf = await screen.findByRole('button', { name: 'Mit Apple anmelden' });
    await waitFor(() => expect(knopf).not.toBeDisabled());
    fireEvent.click(knopf);
    await leerlaufen();

    expect(onErfolg).not.toHaveBeenCalled();
    // Ein eigenes Blatt ueber allem (14.12.2026: der Kasten lag am Handy
    // unter dem Rand), und der Trichter zaehlt den Schritt.
    expect(screen.getByRole('dialog', { name: 'Spielername und Geburtsdatum' })).toBeInTheDocument();
    expect(meldeSchritt).toHaveBeenCalledWith('anbieter_nachfrage');
    const name = screen.getByRole('textbox', { name: /^Spielername/ }) as HTMLInputElement;
    expect(name.value).toBe('Anna');
    // Der Name steht schon da — der Blick geht aufs Datum.
    expect(document.activeElement).toBe(screen.getByLabelText(/^Geburtstag/));
    fireEvent.change(name, { target: { value: ' Herzdame ' } });
    const feld = screen.getByLabelText(/^Geburtstag/);
    expect(screen.getByText(/Mindestens 18 Jahre/)).toBeInTheDocument();
    fireEvent.change(feld, { target: { value: '1990-06-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Konto anlegen' }));
    await leerlaufen();

    expect(anbieterAbschliessen).toHaveBeenCalledWith('schein-1', '1990-06-15', 'Herzdame');
    expect(onErfolg).toHaveBeenCalledWith({ anbieter: 'apple', neu: true });
    expect(screen.queryByRole('dialog', { name: 'Spielername und Geburtsdatum' })).toBeNull();
  });

  it('unter 18: Absage, und zurueck zu den Knoepfen', async () => {
    googleConfig.mockResolvedValue({ clientId: null });
    appleConfig.mockResolvedValue({ clientId: 'de.brauweg-spielen.web', redirectUri: 'https://x/r' });
    appleSdk({ authorization: { id_token: 'id-token-jung', code: 'c' } });
    appleLogin.mockResolvedValue({ geburtstagNoetig: true, schein: 'schein-2', namensvorschlag: 'Spieler' });
    anbieterAbschliessen.mockRejectedValue(new ApiError('birthdayTooYoung', 'error.birthdayTooYoung', 400));
    const onErfolg = vi.fn();
    const onFehler = vi.fn();

    render(<AnbieterKnoepfe zweck="anmelden" onErfolg={onErfolg} onFehler={onFehler} />);
    const knopf = await screen.findByRole('button', { name: 'Mit Apple anmelden' });
    await waitFor(() => expect(knopf).not.toBeDisabled());
    fireEvent.click(knopf);
    await leerlaufen();
    fireEvent.change(screen.getByLabelText(/^Geburtstag/), { target: { value: '2015-01-01' } });
    // „Spieler" ist kein Vorschlag: Feld leer, Knopf gesperrt, bis ein Name dasteht.
    const name = screen.getByRole('textbox', { name: /^Spielername/ }) as HTMLInputElement;
    expect(name.value).toBe('');
    expect(screen.getByRole('button', { name: 'Konto anlegen' })).toBeDisabled();
    fireEvent.change(name, { target: { value: 'Jung' } });
    fireEvent.click(screen.getByRole('button', { name: 'Konto anlegen' }));
    await leerlaufen();

    expect(onErfolg).not.toHaveBeenCalled();
    expect((onFehler.mock.calls[0]![0] as ApiError).code).toBe('birthdayTooYoung');
    expect(screen.queryByRole('dialog', { name: 'Spielername und Geburtsdatum' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Mit Apple anmelden' })).toBeVisible();
  });
});
