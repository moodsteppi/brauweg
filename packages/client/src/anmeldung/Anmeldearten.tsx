import { useCallback, useEffect, useState } from 'react';

import { ApiError, api } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { kann } from '../plattform';
import { kannAppleNativ } from './apple-nativ';
import { AnbieterKnoepfe, type AnbieterErgebnis } from './AnbieterKnoepfe';
import { ladeAnbieterConfig, type Anbieter } from './anbieter';

type Stand = Awaited<ReturnType<typeof api.anmeldearten>>;

const NAME: Record<Anbieter, string> = { apple: 'Apple', google: 'Google' };

/**
 * Einstellungen, Abschnitt "Anmeldung": womit man in dieses Konto kommt.
 *
 * Verknuepfen und Trennen je Anbieter. Die letzte Anmeldeart laesst sich nicht
 * trennen — der Knopf ist dann gar nicht erst da, und der Server lehnt es
 * ohnehin ab (auth/anbieter.ts). Fuer einen Gast ist das Verknuepfen zugleich
 * das Sichern: Danach kommt er nach dem Abmelden wieder hinein.
 *
 * Nachgeladen (Einstellungen.tsx): Die Einstellungen haengen am Startbildschirm
 * und damit im Sofort-Paket, dieser Abschnitt braucht dort niemand.
 *
 * Bietet die Ausgabe keinen Anbieter an und ist keiner verknuepft, erscheint
 * gar nichts — ein Abschnitt, in dem nur "Passwort: ja" stuende, waere keine
 * Einstellung.
 */
export function Anmeldearten(): React.JSX.Element | null {
  const [stand, setStand] = useState<Stand | null>(null);
  const [angeboten, setAngeboten] = useState<Anbieter[]>([]);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [geburtstag, setGeburtstag] = useState('');

  const laden = useCallback(async () => {
    // In der App kennt nur die Huelle den Weg: Apple ueber den Systemdialog,
    // Google gar nicht (AnbieterKnoepfe). Die Web-Konfiguration gilt dort nicht.
    const [arten, config] = await Promise.all([
      api.anmeldearten(),
      kann('anbieterImBrowser') ? ladeAnbieterConfig() : Promise.resolve(null),
    ]);
    setStand(arten);
    setAngeboten(
      config
        ? (['apple', 'google'] as const).filter((a) => (a === 'apple' ? config.apple : config.google))
        : kannAppleNativ()
          ? ['apple']
          : [],
    );
  }, []);

  useEffect(() => {
    if (!kann('anbieterImBrowser') && !kannAppleNativ()) return;
    laden().catch(() => setStand(null));
  }, [laden]);

  const zeigeFehler = (err: unknown): void => {
    setMeldung(null);
    setFehler(err instanceof ApiError ? t(err.messageKey) : t('anmeldung.verbindungFehlgeschlagen'));
  };

  const verknuepft = (ergebnis: AnbieterErgebnis): void => {
    setFehler(null);
    setMeldung(
      ergebnis.gesichert
        ? tf('anmeldung.arten.gesichert', { anbieter: NAME[ergebnis.anbieter] })
        : tf('anmeldung.arten.verknuepft', { anbieter: NAME[ergebnis.anbieter] }),
    );
    void laden();
  };

  const trennen = async (anbieter: Anbieter): Promise<void> => {
    setBusy(true);
    setFehler(null);
    setMeldung(null);
    try {
      await api.trenneAnbieter(anbieter);
      setMeldung(tf('anmeldung.arten.getrennt', { anbieter: NAME[anbieter] }));
      await laden();
    } catch (err) {
      zeigeFehler(err);
    } finally {
      setBusy(false);
    }
  };

  if (!stand) return null;
  const verbunden = new Set(stand.anbieter.map((a) => a.anbieter));
  const offen = angeboten.filter((a) => !verbunden.has(a));
  if (stand.anbieter.length === 0 && offen.length === 0) return null;

  // Wie viele Wege hinein es gibt — einer allein darf nicht gehen.
  const wege = stand.anbieter.length + (stand.passwort ? 1 : 0);

  return (
    <section className="anbieter-arten" aria-label={t('anmeldung.arten.titel')}>
      <h3>{t('anmeldung.arten.titel')}</h3>

      {stand.gast ? (
        <>
          <p className="muted">{t('anmeldung.arten.gast')}</p>
          {/* Aus dem Gast wird ein richtiges Konto — dieselbe Altersgrenze wie
              beim Registrieren. Erst fragen, dann den Anbieter-Dialog: Die
              Antwort des Anbieters laesst sich nur einmal einloesen. */}
          <label>
            {t('anmeldung.geburtstag')}
            <input
              type="date"
              value={geburtstag}
              onChange={(e) => setGeburtstag(e.target.value)}
              max={new Date().toISOString().slice(0, 10)}
            />
            <span className="muted">{t('anmeldung.mindestalter')}</span>
          </label>
        </>
      ) : (
        <div className="anbieter-arten-zeile">
          <div>
            <strong>{t('anmeldung.arten.mailPasswort')}</strong>
            <span className="muted">
              {stand.passwort
                ? stand.email
                : t('anmeldung.arten.keinPasswort')}
            </span>
          </div>
        </div>
      )}

      {stand.anbieter.map((bindung) => (
        <div className="anbieter-arten-zeile" key={bindung.anbieter}>
          <div>
            <strong>{NAME[bindung.anbieter]}</strong>
            {bindung.email && <span className="muted">{bindung.email}</span>}
          </div>
          {wege > 1 && (
            <button
              type="button"
              className="hub-knopf"
              disabled={busy}
              onClick={() => void trennen(bindung.anbieter)}
            >
              {t('anmeldung.arten.trennen')}
            </button>
          )}
        </div>
      ))}

      {offen.length > 0 && (
        <AnbieterKnoepfe
          zweck="verknuepfen"
          nur={offen}
          gesperrt={busy || (stand.gast && !geburtstag)}
          geburtstag={stand.gast ? geburtstag : undefined}
          onErfolg={verknuepft}
          onFehler={zeigeFehler}
        />
      )}

      {meldung && <p className="muted">{meldung}</p>}
      {fehler && <p className="error">{fehler}</p>}
    </section>
  );
}
