/**
 * Meldungen der App-Hülle über das lokale Netz: Die Kennung (`grund`) entscheidet, der deutsche Satz der Hülle
 * (`text`) ist nur der Rückfall für Kennungen, die dieser Client nicht kennt, und für ältere Apps ganz ohne Kennung.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setzeSprachwahl, type Sprache } from '../i18n';
import { lanGastgeber, netzKanal } from './transport';

const SAETZE: Record<string, Record<Sprache, string>> = {
  keinWlan: {
    de: 'Verbinde dieses Gerät mit einem WLAN oder aktiviere deinen persönlichen Hotspot.',
    en: 'Connect this device to Wi-Fi or turn on your personal hotspot.',
  },
  netzGesperrt: {
    de: 'Lokales Netzwerk nicht verfügbar. Prüfe die WLAN-Verbindung und die Freigabe in den iOS-Einstellungen.',
    en: 'The local network is not available. Check your Wi-Fi connection and the permission in iOS Settings.',
  },
  startGescheitert: { de: 'Die lokale Lobby konnte nicht gestartet werden.', en: 'The local lobby could not be started.' },
  adresseUngueltig: { de: 'Ungültige lokale Verbindung.', en: 'Invalid local connection.' },
  wartetNetz: {
    de: 'Warte auf das lokale Netzwerk. Prüfe WLAN und Netzwerkfreigabe.',
    en: 'Waiting for the local network. Check Wi-Fi and the local network permission.',
  },
};
const FAELLE = (['de', 'en'] as const).flatMap(s => Object.keys(SAETZE).map(k => [s, k] as const));

const bruecke = vi.fn<(d: Record<string, unknown>) => void>();
const funken = (detail: Record<string, unknown>): void => { window.dispatchEvent(new CustomEvent('brauweg:broremote', { detail })); };

/** Was der Gastgeber nach einem `fehler` der Hülle liest. */
function gastgeberLiest(meldung: Record<string, unknown>): unknown {
  const fehler = vi.fn();
  lanGastgeber({ nachricht: vi.fn(), status: vi.fn(), fehler, merken: vi.fn() }, vi.fn());
  funken({ art: 'fehler', ...meldung });
  expect(fehler).toHaveBeenCalledTimes(1);
  return fehler.mock.calls[0]![0];
}
/** Was ein Mitspieler nach einem `wartet` der Hülle liest. */
function spielerLiest(meldung: Record<string, unknown>): unknown {
  const fehler = vi.fn();
  const kanal = netzKanal('ws://192.168.1.4:3000/broremote', true, { offen: vi.fn(), nachricht: vi.fn(), zu: vi.fn(), fehler });
  funken({ art: 'wartet', id: bruecke.mock.calls.at(-1)![0].id, ...meldung });
  kanal.schliessen();
  expect(fehler).toHaveBeenCalledTimes(1);
  return fehler.mock.calls[0]![0];
}

beforeEach(() => { (window as { BroRemoteNativ?: unknown }).BroRemoteNativ = bruecke; });
afterEach(() => { delete (window as { BroRemoteNativ?: unknown }).BroRemoteNativ; bruecke.mockClear(); setzeSprachwahl('de'); });

describe('Meldungen der App-Hülle', () => {
  it.each(FAELLE)('%s: %s wird zum Satz in der Gerätesprache', (sprache, grund) => {
    setzeSprachwahl(sprache);
    const erwartet = SAETZE[grund]![sprache];
    expect(gastgeberLiest({ grund, text: 'Satz der Hülle' })).toBe(erwartet);
    expect(spielerLiest({ grund, text: 'Satz der Hülle' })).toBe(erwartet);
    expect(erwartet).not.toMatch(/\u2014|\u2013/);
  });

  it.each(['de', 'en'] as const)('%s: unbekannte oder fehlende Kennung zeigt den Satz der Hülle', sprache => {
    setzeSprachwahl(sprache);
    for (const meldung of [{ grund: 'gibtEsNochNicht', text: 'Satz der Hülle' }, { text: 'Satz der Hülle' }]) {
      expect(gastgeberLiest(meldung)).toBe('Satz der Hülle');
      expect(spielerLiest(meldung)).toBe('Satz der Hülle');
    }
  });

  it('ohne Kennung und ohne Satz bleibt der allgemeine Hinweis', () => {
    setzeSprachwahl('en');
    expect(gastgeberLiest({})).toBe('The local lobby is not available.');
    expect(spielerLiest({})).toBe('Waiting for the local network.');
  });
});
