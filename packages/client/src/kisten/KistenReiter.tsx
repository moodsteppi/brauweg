import { useEffect, useState } from 'react';

import { ApiError, api, type BoostArt, type KistenFund, type KistenUebersicht } from '../api';
import { t, zahl } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { mitEdelsteinen } from '../laufzeit';
import { KistenOeffnung } from './KistenOeffnung';
import { BOOST_REIHE, boostBild, boostName, boostText, kistenBild, kistenName, restText } from './kisten';

import './kisten-reiter.css';

/**
 * Reiter „Kisten" der Aufgabenseite (Kisten-Rework: „Reiter Truhen wird
 * Kisten"). Oben die Tageskiste (ab 5 von 8 Aufgaben), darunter die
 * Stufenkisten auf dem Regalbrett wie bisher die Stufentruhen, zuletzt das
 * Boost-Fach. Die Sieges-Kisten stehen nicht hier, sondern im Regal auf der
 * Startseite — dort werden sie aufgeschlossen.
 *
 * Gestaltet mit den Klassen der Aufgabenseite (`ag-…`), damit der Reiter
 * aussieht wie sein Nachbar und nicht wie ein angeklebter Bildschirm.
 */
export function KistenReiter({
  daten,
  onNeu,
  onGuthaben,
}: {
  daten: KistenUebersicht;
  /** Nach jeder Änderung die Übersicht neu holen. */
  onNeu: () => void;
  onGuthaben: () => void;
}): React.JSX.Element {
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fund, setFund] = useState<KistenFund | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [jetzt, setJetzt] = useState(() => Date.now());

  useEffect(() => {
    const takt = window.setInterval(() => setJetzt(Date.now()), 30_000);
    return () => window.clearInterval(takt);
  }, []);
  // Neue Daten vom Server: die Uhr gleich mitstellen. Sonst rechnet die
  // Restzeit eines frisch eingesetzten Boosts gegen eine bis zu 30 s alte
  // Uhr und zeigt „noch 31 Min" für eine Karte, die 30 Minuten wirkt.
  useEffect(() => setJetzt(Date.now()), [daten]);

  const melde = (err: unknown): void => setFehler(err instanceof ApiError ? t(err.messageKey) : t('kisten.fehler'));

  const oeffnen = (schluessel: string, anfrage: () => Promise<KistenFund>): void => {
    if (laeuft) return;
    setLaeuft(schluessel);
    setFehler(null);
    void anfrage()
      .then((f) => {
        setFund(f);
        onGuthaben();
      })
      .catch(melde)
      .finally(() => setLaeuft(null));
  };

  const einsetzen = (art: BoostArt): void => {
    if (laeuft) return;
    setLaeuft(`boost-${art}`);
    setFehler(null);
    void api
      .boostEinsetzen(art)
      .then((r) => {
        // Der Manufaktur-Ertrag wirkt sofort und steht nie in „aktiv" — er
        // meldet, was die Stunde gebracht hat.
        setHinweis(
          r.ertrag
            ? tf('kisten.boosts.ertrag', { n: zahl(r.ertrag.taler) })
            : tf('kisten.boosts.eingesetzt', { boost: boostName(art) }),
        );
        onNeu();
        onGuthaben();
      })
      .catch(melde)
      .finally(() => setLaeuft(null));
  };

  // In der App gibt es keine Edelsteine zu sehen: Dort steht der Kistenname auf dem Schild.
  const steine = mitEdelsteinen();
  const tag = daten.tag;
  const tagBereit = !tag.geholt && tag.erfuellt >= tag.noetig;
  const aktiv = new Map((daten.aktiv ?? []).map((a) => [a.art, a.bis]));
  const boosts = BOOST_REIHE.filter((b) => (daten.boosts[b] ?? 0) > 0 || aktiv.has(b));

  return (
    <>
      {fehler && <p className="ag-zettel">{fehler}</p>}
      {hinweis && !fehler && (
        <p className="ag-zettel kr-ok" role="status">
          {hinweis}
        </p>
      )}

      <section className="ag-tag" data-stand={tagBereit ? 'offen' : tag.geholt ? 'geholt' : 'zu'}>
        <img className="ag-tag-bild" src={kistenBild('tag')} alt="" />
        <span className="ag-tag-text">
          <strong>{t('kisten.tag.titel')}</strong>
          <small>{tf('kisten.tag.fortschritt', { erfuellt: Math.min(tag.erfuellt, tag.noetig), noetig: tag.noetig })}</small>
          <span className="kr-tag-balken" aria-hidden="true">
            <i style={{ width: `${Math.min(100, Math.round((tag.erfuellt / Math.max(1, tag.noetig)) * 100))}%` }} />
          </span>
          {tagBereit ? (
            <button
              type="button"
              className="ag-gold ag-gross"
              disabled={laeuft === 'tag'}
              onClick={() => oeffnen('tag', () => api.tagesKisteOeffnen())}
            >
              {t('kisten.tag.oeffnen')}
            </button>
          ) : (
            <small className="kr-tag-zeile">{tag.geholt ? t('kisten.tag.geholt') : tf('kisten.tag.zu', { noetig: tag.noetig })}</small>
          )}
        </span>
      </section>

      <section className="ag-regal" aria-label={t('kisten.stufen')}>
        <h2 className="ag-schild">{t('kisten.stufen')}</h2>
        <div className="ag-truhen kr-stufen">
          {daten.stufen.map((s) => {
            const zu = !s.offen && !s.geholt;
            const titel = tf('kisten.stufe', { stufe: s.stufe });
            return (
              <button
                key={s.stufe}
                type="button"
                className="ag-truhe"
                data-stand={s.offen ? 'offen' : s.geholt ? 'geholt' : 'zu'}
                disabled={!s.offen || laeuft !== null}
                onClick={() => oeffnen(`stufe-${s.stufe}`, () => api.stufenKisteOeffnen(s.stufe))}
                aria-label={tf('kisten.stufe.aria', { titel, kiste: kistenName(s.art) })}
              >
                <span className="ag-truhe-bild">
                  <img src={kistenBild(s.art)} alt="" />
                </span>
                <span className="ag-truhe-schild">
                  <b>{titel}</b>
                  <small>
                    {zu
                      ? tn('kisten.stufe.fehlt', s.fehltStufen)
                      : s.geholt
                        ? t('kisten.stufe.geholt')
                        : steine && s.edelsteine > 0
                          ? tf('kisten.stufe.edelsteine', { n: s.edelsteine })
                          : kistenName(s.art)}
                  </small>
                </span>
                {s.offen && <span className="ag-gold ag-klein">{t('kisten.tag.oeffnen')}</span>}
              </button>
            );
          })}
        </div>
      </section>

      <section className="ag-regal kr-fach-boosts" aria-label={t('kisten.boosts.titel')}>
        <h2 className="ag-schild">{t('kisten.boosts.titel')}</h2>
        {boosts.length === 0 ? (
          <p className="ag-leise">{t('kisten.boosts.leer')}</p>
        ) : (
          <div className="kr-boosts">
            {boosts.map((b) => {
              const anzahl = daten.boosts[b] ?? 0;
              const istAktiv = aktiv.has(b);
              const bis = aktiv.get(b);
              return (
                <div key={b} className="kr-boost" data-aktiv={istAktiv || undefined}>
                  <img src={boostBild(b)} alt="" />
                  <span className="kr-boost-text">
                    <strong>{boostName(b)}</strong>
                    <small>{boostText(b)}</small>
                    {istAktiv && (
                      <em>
                        {bis ? tf('kisten.boosts.aktiv', { zeit: restText(Date.parse(bis) - jetzt) }) : t('kisten.boosts.bereit')}
                      </em>
                    )}
                  </span>
                  {anzahl > 0 && <b className="kr-boost-zahl">{tf('kisten.boosts.anzahl', { n: zahl(anzahl) })}</b>}
                  {anzahl > 0 && !istAktiv && (
                    <button
                      type="button"
                      className="ag-gold ag-klein"
                      disabled={laeuft !== null}
                      onClick={() => einsetzen(b)}
                      aria-label={tf('kisten.boosts.einsetzenAria', { boost: boostName(b) })}
                    >
                      {t('kisten.boosts.einsetzen')}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <p className="ag-leise">{t('kisten.hinweis')}</p>

      {fund && (
        <KistenOeffnung
          fund={fund}
          sammlung={daten.sammlung}
          onFertig={() => {
            setFund(null);
            onNeu();
          }}
        />
      )}
    </>
  );
}
