/**
 * Jemanden melden oder blockieren (seit dem 23.09.2026, Apple 1.2).
 *
 * Ein Blatt fuer beides, weil es am Tisch dieselbe Frage ist: „Mit dem will
 * ich nichts zu tun haben." Blockieren wirkt sofort und nur fuer einen
 * selbst (keine gemeinsamen oeffentlichen Tische, keine Freundschaft);
 * Melden schickt es an die Aufsicht, die sich den Fall ansieht. Beides steht
 * im Server in `http/melden-routen.ts`.
 *
 * Erreichbar vom fremden Profil (am Tisch fuehrt ein Tipp auf den Namen
 * dorthin) und aus dem Wartesaal der Partykiste, wo es keine Profil-Links
 * gibt (`MitspielerMelden`).
 */

import { useState } from 'react';

import { ApiError, api, type Meldegrund } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { HbBlatt } from '../screens/HbBlatt';

/** Reihenfolge im Blatt; der Text steht als `melden.grund.<wert>` im Wörterbuch. */
const GRUENDE: readonly Meldegrund[] = ['beleidigung', 'unangemessen', 'betrug', 'spam', 'anderes'];

export function MeldenBlatt({
  accountId,
  name,
  blockiert,
  onBlockiert,
  onClose,
  neu = false,
}: {
  accountId: string;
  name: string;
  /** Neues Hub: Blatt in Nachtblau & Gold statt der alten Holzkarte. */
  neu?: boolean;
  /** Hat man ihn schon blockiert? Dann bietet das Blatt das Aufheben an. */
  blockiert: boolean;
  onBlockiert?: (blockiert: boolean) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [grund, setGrund] = useState<Meldegrund | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [istBlockiert, setIstBlockiert] = useState(blockiert);

  const fang = (err: unknown): void =>
    setFehler(err instanceof ApiError ? t(err.messageKey) : t('melden.verbindung'));

  const melden = (event: React.FormEvent): void => {
    event.preventDefault();
    if (!grund || busy) return;
    setBusy(true);
    setFehler(null);
    void api
      .melden(accountId, grund, text.trim() || undefined)
      .then(() => setMeldung(t('melden.danke')))
      .catch(fang)
      .finally(() => setBusy(false));
  };

  const blockUmschalten = (): void => {
    if (busy) return;
    setBusy(true);
    setFehler(null);
    const neu = !istBlockiert;
    void (neu ? api.blockieren(accountId) : api.entblocken(accountId))
      .then(() => {
        setIstBlockiert(neu);
        onBlockiert?.(neu);
      })
      .catch(fang)
      .finally(() => setBusy(false));
  };

  const hinweis = istBlockiert
    ? t('melden.hinweis.blockiert')
    : t('melden.hinweis.offen');

  if (neu) {
    return (
      <HbBlatt titel={name} label={tf('melden.aria', { name })} onClose={onClose}>
        <form className="hb-melden" onSubmit={melden}>
          <p className="hb-klein">{hinweis}</p>
          <button type="button" className="hb-kn is-zweit is-breit" onClick={blockUmschalten} disabled={busy}>
            {t(istBlockiert ? 'melden.aufheben' : 'melden.blockieren')}
          </button>

          {meldung ? (
            <p className="hb-melden-danke" role="status">
              {meldung}
            </p>
          ) : (
            <fieldset className="hb-melden-gruende">
              <legend className="hb-ab">{t('melden.titel')}</legend>
              {GRUENDE.map((g) => (
                <label key={g} className={`hb-melden-grund${grund === g ? ' is-an' : ''}`}>
                  <input
                    type="radio"
                    name="meldegrund"
                    value={g}
                    checked={grund === g}
                    onChange={() => setGrund(g)}
                  />
                  <span>{t(`melden.grund.${g}`)}</span>
                </label>
              ))}
              <label className="hb-melden-text">
                <span className="hb-klein">{t('melden.wasPassiert')}</span>
                <textarea className="hb-feld" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
              </label>
            </fieldset>
          )}

          {fehler && <span className="hb-fehler">{fehler}</span>}

          {!meldung && (
            <button type="submit" className="hb-kn is-haupt is-breit is-gefahr" disabled={busy || !grund}>
              {t('melden.titel')}
            </button>
          )}
        </form>
      </HbBlatt>
    );
  }

  return (
    <div className="doko-sheet" onClick={onClose} role="presentation">
      <form
        className="doko-sheet-card melden-blatt"
        onClick={(event) => event.stopPropagation()}
        onSubmit={melden}
        role="dialog"
        aria-label={tf('melden.aria', { name })}
      >
        <h2>{name}</h2>

        <p className="muted">{hinweis}</p>
        <button type="button" className="hub-knopf hub-knopf--a" onClick={blockUmschalten} disabled={busy}>
          {t(istBlockiert ? 'melden.aufheben' : 'melden.blockieren')}
        </button>

        {meldung ? (
          <p role="status">{meldung}</p>
        ) : (
          <fieldset className="melden-gruende">
            <legend>{t('melden.titel')}</legend>
            {GRUENDE.map((g) => (
              <label key={g}>
                <input
                  type="radio"
                  name="meldegrund"
                  value={g}
                  checked={grund === g}
                  onChange={() => setGrund(g)}
                />
                {t(`melden.grund.${g}`)}
              </label>
            ))}
            <label>
              {t('melden.wasPassiert')}
              <textarea value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
            </label>
          </fieldset>
        )}

        {fehler && <p className="error">{fehler}</p>}

        <div className="hub-knopfreihe hub-knopfreihe--a">
          <button type="button" className="hub-knopf hub-knopf--a" onClick={onClose}>
            {t('melden.schliessen')}
          </button>
          {!meldung && (
            <button type="submit" className="hub-knopf hub-knopf--a-raus" disabled={busy || !grund}>
              {t('melden.titel')}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

/**
 * Die Mitspieler eines Wartesaals, jeder mit dem Weg zum Blatt. Fuer
 * Bildschirme ohne Profil-Links (Partykiste). Bots und freie Plaetze und man
 * selbst stehen nicht darin.
 */
export function MitspielerMelden({
  sitze,
  ich,
}: {
  sitze: readonly { accountId: string | null; displayName: string | null; isBot: boolean }[];
  ich: string | null;
}): React.JSX.Element | null {
  const [offen, setOffen] = useState(false);
  const [wahl, setWahl] = useState<{ accountId: string; name: string } | null>(null);
  const andere = sitze.filter(
    (s): s is typeof s & { accountId: string } => s.accountId !== null && !s.isBot && s.accountId !== ich,
  );
  if (andere.length === 0) return null;

  return (
    <div className="melden-leiste">
      <button type="button" className="melden-knopf" onClick={() => setOffen(!offen)} aria-expanded={offen}>
        {t('melden.jemanden')}
      </button>
      {offen && (
        <ul className="melden-liste">
          {andere.map((s) => (
            <li key={s.accountId}>
              <button type="button" onClick={() => setWahl({ accountId: s.accountId, name: s.displayName ?? t('melden.spieler') })}>
                {s.displayName ?? t('melden.spieler')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {wahl && (
        <MeldenBlatt
          accountId={wahl.accountId}
          name={wahl.name}
          blockiert={false}
          onClose={() => setWahl(null)}
        />
      )}
    </div>
  );
}
