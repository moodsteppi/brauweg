import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { ApiError, api, type Aufgabe, type Aufgaben, type Fund, type KistenUebersicht, type Truhe, type Truhen } from '../api';
import { KistenReiter } from '../kisten/KistenReiter';
import { kistenNeu } from '../kisten/kisten';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { inApp } from '../laufzeit';
import { FundBlatt } from '../screens/Aufgaben';
import { Pfeil } from '../spind/ProfilNeu';
import { truhenBild } from '../truhenbild';
import { imUmfang } from '../umfang';

import './aufgaben.css';

/**
 * Die Aufgabenseite der neuen Startseite (Robin, 02.12.2026: „hat noch so
 * diesen KI-Charakter und hat nicht so wie Freunde ein Remodel bekommen“).
 * Hinter demselben Schalter wie Startseite und Profil (`startseiteNeu`);
 * die alte Startseite behält das Blatt „Heute“ (`HeuteNeu.tsx`).
 *
 * Aufbau wie die Freundesseite: ganze Seite über dem Hub, Zurück links,
 * Titel auf der Planke, darunter zwei Reiter. Jede Fläche ist gemalt — die
 * Zeilen tragen die Holzleiste, die Truhen stehen auf dem Regalbrett in der
 * Filztafel, Abholen und Öffnen sind die Goldplatte.
 *
 * **Die Logik ist die von „Heute“, Zeile für Zeile:** dieselben drei Aufrufe
 * (`chests`, `quests`, `claimQuest`/`openChest`), dieselbe Reihenfolge
 * (Abholbares, Laufendes, Erledigtes) und das Fundblatt nach dem Öffnen. Ob
 * eine Aufgabe fertig, eine Truhe offen ist und was drin war, sagt allein der
 * Server; hier wird nur gezeichnet.
 */

const gradName = (grad: Truhe['grad']): string => t(`heute.grad.${grad}`);

type Reiter = 'aufgaben' | 'truhen';

/**
 * Der Server nennt die Aufgaben zu Pro-Subway auch dort, wo es den Lauf nicht
 * gibt (App, oder nicht im Umfang). Niemand kann sie dort schaffen, also fehlen
 * sie. Eine schon geschaffte bleibt: Ihre Belohnung wartet noch.
 */
const machbar = (a: Aufgabe): boolean =>
  a.fertig || !a.id.startsWith('pro-subway-') || (!inApp && imUmfang('prosubway'));

export function AufgabenSeite({
  bereich = 'aufgaben',
  onClose,
  onGuthaben,
  onRangliste,
}: {
  bereich?: Reiter;
  onClose: () => void;
  onGuthaben: () => void;
  onRangliste: () => void;
}): React.JSX.Element {
  const [reiter, setReiter] = useState<Reiter>(bereich);
  const [truhen, setTruhen] = useState<Truhen | null>(null);
  const [aufgaben, setAufgaben] = useState<Aufgaben | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fund, setFund] = useState<Fund | null>(null);
  // Kisten-Rework: Der zweite Reiter zeigt die neuen Kisten statt der Truhen
  // (`?kisten=alt` holt die Truhen zurück). Einmal je Öffnen der Seite gefragt.
  const [neu] = useState(kistenNeu);
  const [kisten, setKisten] = useState<KistenUebersicht | null>(null);
  const rolle = useRef<HTMLDivElement>(null);

  const laden = (): void => {
    void Promise.all([neu ? api.kisten() : api.chests(), api.quests()])
      .then(([tr, q]) => {
        if (neu) setKisten(tr as KistenUebersicht);
        else setTruhen(tr as Truhen);
        setAufgaben({ ...q, aufgaben: q.aufgaben.filter(machbar) });
      })
      .catch(() => setFehler(t('heute.fehler.laden')));
  };
  useEffect(laden, []);

  useEffect(() => {
    const taste = (e: KeyboardEvent): void => {
      // Das Fundblatt liegt darüber und schließt sich selbst.
      if (e.key === 'Escape' && !fund) onClose();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onClose, fund]);

  const meldung = (err: unknown, ersatz: string): void => {
    setFehler(err instanceof ApiError ? t(err.messageKey) : ersatz);
  };
  const oeffnen = (truhe: Truhe): void => {
    if (laeuft || !truhe.offen || truhe.geholt) return;
    setLaeuft(truhe.id);
    setFehler(null);
    void api
      .openChest(truhe.id)
      .then((ergebnis) => {
        setFund(ergebnis);
        laden();
        onGuthaben();
      })
      .catch((err: unknown) => meldung(err, t('heute.fehler.oeffnen')))
      .finally(() => setLaeuft(null));
  };
  const abholen = (aufgabe: Aufgabe): void => {
    if (laeuft) return;
    setLaeuft(aufgabe.id);
    setFehler(null);
    void api
      .claimQuest(aufgabe.id)
      .then(() => {
        laden();
        onGuthaben();
      })
      .catch((err: unknown) => meldung(err, t('heute.fehler.holen')))
      .finally(() => setLaeuft(null));
  };

  const wechseln = (r: Reiter): void => {
    setReiter(r);
    rolle.current?.scrollTo?.({ top: 0 });
  };

  // Abholbares zuerst, dann was noch läuft, zuletzt das Erledigte.
  const reihe = (a: Aufgabe): number => (a.fertig && !a.abgeholt ? 0 : a.abgeholt ? 2 : 1);
  const liste = aufgaben ? [...aufgaben.aufgaben].sort((a, b) => reihe(a) - reihe(b)) : [];
  const summe = aufgaben?.aufgaben.reduce((s, a) => s + a.belohnung.betrag, 0) ?? 0;
  const geschafft = aufgaben?.aufgaben.filter((a) => a.fertig).length ?? 0;
  const aufgabenBereit = aufgaben?.aufgaben.filter((a) => a.fertig && !a.abgeholt).length ?? 0;
  const alleTruhen = truhen ? [truhen.tag, ...truhen.stufen] : [];
  const truhenBereit = kisten
    ? kisten.stufen.filter((s) => s.offen).length + (!kisten.tag.geholt && kisten.tag.erfuellt >= kisten.tag.noetig ? 1 : 0)
    : alleTruhen.filter((tr) => tr.offen && !tr.geholt).length;

  return createPortal(
    <div className="ag ag-seite" role="dialog" aria-modal="true" aria-label={t('aufgabenseite.aria')}>
      <header className="ag-kopf">
        <button type="button" className="ag-rund" onClick={onClose} aria-label={t('aufgabenseite.zurueck')}>
          <Pfeil />
        </button>
        <h1 className="ag-titel">{t('aufgabenseite.titel')}</h1>
      </header>

      <div className="ag-reiter" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={reiter === 'aufgaben'}
          data-an={reiter === 'aufgaben' || undefined}
          onClick={() => wechseln('aufgaben')}
        >
          <img src="/hub/icon-aufgaben.webp" alt="" />
          {t('aufgabenseite.reiter.aufgaben')}
          {aufgabenBereit > 0 && <b className="ag-zahl">{aufgabenBereit}</b>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={reiter === 'truhen'}
          data-an={reiter === 'truhen' || undefined}
          onClick={() => wechseln('truhen')}
        >
          <img src="/hub/icon-truhe.webp" alt="" />
          {neu ? t('kisten.reiter') : t('aufgabenseite.reiter.truhen')}
          {truhenBereit > 0 && <b className="ag-zahl">{truhenBereit}</b>}
        </button>
      </div>

      <div className="ag-inhalt" ref={rolle}>
        {fehler && <p className="ag-zettel">{fehler}</p>}
        {!truhen && !kisten && !aufgaben && !fehler && <p className="ag-leise">{t('heute.laden')}</p>}

        {reiter === 'aufgaben' && aufgaben && (
          <>
            <div className="ag-banner">
              <span>
                <strong>{tf('aufgabenseite.stand', { fertig: geschafft, anzahl: aufgaben.aufgaben.length })}</strong>
                <small>{tf('aufgabenseite.standText', { summe })}</small>
              </span>
              <span className="ag-siegel" aria-hidden="true">
                {geschafft}/{aufgaben.aufgaben.length}
              </span>
            </div>

            <div className="ag-liste">
              {liste.map((a) => {
                const bereit = a.fertig && !a.abgeholt;
                const anteil = Math.min(100, Math.round((a.fortschritt / Math.max(1, a.ziel)) * 100));
                return (
                  <div className="ag-auf" key={a.id} data-stand={bereit ? 'bereit' : a.abgeholt ? 'geholt' : 'laeuft'}>
                    <span className="ag-auf-marke" aria-hidden="true">
                      {a.abgeholt ? <Haken /> : <img src="/hub/symbol-muenze.webp" alt="" />}
                    </span>
                    <span className="ag-auf-text">
                      <strong>{t(a.nameKey)}</strong>
                      <small>{t(a.hinweisKey)}</small>
                      <span className="ag-auf-stand">
                        <span className="ag-balken" aria-hidden="true">
                          <i style={{ width: `${anteil}%` }} />
                        </span>
                        <em>
                          {Math.min(a.fortschritt, a.ziel)} / {a.ziel}
                        </em>
                      </span>
                    </span>
                    {bereit ? (
                      <button
                        type="button"
                        className="ag-gold"
                        disabled={laeuft === a.id}
                        onClick={() => abholen(a)}
                        aria-label={tf('heute.aufgabe.abholen', { aufgabe: t(a.nameKey), betrag: a.belohnung.betrag })}
                      >
                        <img src="/hub/symbol-muenze.webp" alt="" />+{a.belohnung.betrag}
                      </button>
                    ) : a.abgeholt ? (
                      <span className="ag-geholt">{t('heute.aufgabe.geholt')}</span>
                    ) : (
                      <span className="ag-lohn">
                        <img src="/hub/symbol-muenze.webp" alt="" />
                        {a.belohnung.betrag}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="ag-leise">{t('heute.aufgaben.zaehlt')}</p>
          </>
        )}

        {reiter === 'truhen' && kisten && <KistenReiter daten={kisten} onNeu={laden} onGuthaben={onGuthaben} />}

        {reiter === 'truhen' && truhen && (
          <>
            <TagesTruhe truhe={truhen.tag} laeuft={laeuft === truhen.tag.id} onOeffnen={() => oeffnen(truhen.tag)} />
            <section className="ag-regal" aria-label={t('aufgabenseite.stufentruhen')}>
              <h2 className="ag-schild">{t('aufgabenseite.stufentruhen')}</h2>
              <div className="ag-truhen">
                {truhen.stufen.map((tr) => (
                  <StufenTruhe key={tr.id} truhe={tr} laeuft={laeuft === tr.id} onOeffnen={() => oeffnen(tr)} />
                ))}
              </div>
            </section>
            <p className="ag-leise">
              {t('heute.truhen.zusatz')} · {t('heute.truhen.hinweis')}
            </p>
          </>
        )}

        <button type="button" className="ag-zeile" onClick={onRangliste}>
          <img src="/hub/icon-trophaeen.webp" alt="" />
          <span>
            <strong>{t('heute.rangliste.titel')}</strong>
            <small>{t('heute.rangliste.text')}</small>
          </span>
          <b aria-hidden="true">›</b>
        </button>
      </div>
      {fund && <FundBlatt fund={fund} onClose={() => setFund(null)} />}
    </div>,
    document.body,
  );
}

/** Die Tagestruhe groß auf der Filztafel — sie ist die eine, die jeden Tag wiederkommt. */
function TagesTruhe({ truhe, laeuft, onOeffnen }: { truhe: Truhe; laeuft: boolean; onOeffnen: () => void }): React.JSX.Element {
  const offen = truhe.offen && !truhe.geholt;
  const titel = t('heute.truhe.tag');
  const werte = { titel, grad: gradName(truhe.grad), von: truhe.von, bis: truhe.bis };
  return (
    <section className="ag-tag" data-stand={offen ? 'offen' : truhe.geholt ? 'geholt' : 'zu'}>
      <img className="ag-tag-bild" src={truhenBild(truhe.grad)} alt="" />
      <span className="ag-tag-text">
        <strong>{titel}</strong>
        <small>
          {gradName(truhe.grad)} · {tf('aufgabenseite.spanne', { von: truhe.von, bis: truhe.bis })}
        </small>
        {offen ? (
          <button
            type="button"
            className="ag-gold ag-gross"
            disabled={laeuft}
            onClick={onOeffnen}
            aria-label={tf('heute.truhe.ariaOeffnen', werte)}
          >
            {t('heute.truhe.oeffnen')}
          </button>
        ) : truhe.geholt ? (
          <span className="ag-tag-geholt" aria-label={tf('heute.truhe.ariaGeholt', werte)}>
            <Haken /> {truhe.coins ?? ''} <img src="/hub/symbol-muenze.webp" alt="" />
            <small>{t('aufgabenseite.morgenWieder')}</small>
          </span>
        ) : (
          <span className="ag-tag-geholt" aria-label={tf('heute.truhe.aria', werte)}>
            <Schloss />
          </span>
        )}
      </span>
    </section>
  );
}

/** Eine Stufentruhe auf dem Regalbrett: Truhe oben, Planke mit Stufe darunter. */
function StufenTruhe({ truhe, laeuft, onOeffnen }: { truhe: Truhe; laeuft: boolean; onOeffnen: () => void }): React.JSX.Element {
  const offen = truhe.offen && !truhe.geholt;
  const zu = !truhe.offen && !truhe.geholt;
  const titel = tf('heute.truhe.stufe', { stufe: truhe.abStufe ?? '' });
  const werte = { titel, grad: gradName(truhe.grad), von: truhe.von, bis: truhe.bis };
  return (
    <button
      type="button"
      className="ag-truhe"
      data-stand={offen ? 'offen' : truhe.geholt ? 'geholt' : 'zu'}
      disabled={!offen || laeuft}
      onClick={onOeffnen}
      aria-label={tf(offen ? 'heute.truhe.ariaOeffnen' : truhe.geholt ? 'heute.truhe.ariaGeholt' : 'heute.truhe.aria', werte)}
    >
      <span className="ag-truhe-bild">
        <img src={truhenBild(truhe.grad)} alt="" />
        {zu && (
          <span className="ag-truhe-schloss">
            <Schloss />
          </span>
        )}
        {truhe.geholt && (
          <span className="ag-truhe-haken">
            <Haken />
          </span>
        )}
      </span>
      <span className="ag-truhe-schild">
        <b>{titel}</b>
        <small>
          {zu && truhe.fehltStufen !== null
            ? tn('heute.truhe.fehlt', truhe.fehltStufen)
            : truhe.geholt
              ? tf('aufgabenseite.drin', { coins: truhe.coins ?? 0 })
              : `${truhe.von}–${truhe.bis}`}
        </small>
      </span>
      {offen && <span className="ag-gold ag-klein">{t('heute.truhe.oeffnen')}</span>}
    </button>
  );
}

function Haken(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

function Schloss(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
