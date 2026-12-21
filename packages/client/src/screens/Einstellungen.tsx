import { PROBE_TAGE, probeErlaubt, probeTag, setzeProbeTag } from '../startseite/kalender-probe';
import { Suspense, lazy, useState, useSyncExternalStore } from 'react';

import { api } from '../api';
import { SPRACHEN, setzeSprachwahl, t, type Sprachwahl } from '../i18n';
import { useSprachwahl } from '../i18n/useSprache';
import {
  abonniere,
  holeEinstellungen,
  setzeEinstellungen,
  spiele,
  type Einstellungen,
} from '../klang';
import { inApp } from '../laufzeit';
import { PC_DOWNLOAD, pcDownloadAnbieten } from '../pc-client';
import { HbBlatt } from './HbBlatt';
import { TastenbelegungAbschnitt } from '../eingabe/Tastenbelegung';
import { TarnnameAbschnitt } from './TarnnameAbschnitt';

/**
 * Anmeldearten (Apple, Google) — nachgeladen: Dieses Blatt haengt am
 * Startbildschirm und damit im Sofort-Paket, der Abschnitt nicht.
 */
const Anmeldearten = lazy(() =>
  import('../anmeldung/Anmeldearten').then((m) => ({ default: m.Anmeldearten })),
);

/**
 * Mitteilungen (Push) — nur in der App und nachgeladen. Auf der Webseite gibt
 * es keine Mitteilungen, also auch den Abschnitt nicht (docs/PUSH.md).
 */
const Mitteilungen = lazy(() =>
  import('../push/Mitteilungen').then((m) => ({ default: m.Mitteilungen })),
);

/** Münz-Code einlösen — nur Webseite, nachgeladen wie die Abschnitte oben. */
const CodeEinloesenLazy = lazy(() =>
  import('../anmeldung/CodeEinloesen').then((m) => ({ default: m.CodeEinloesen })),
);

/**
 * Einstellungen — wie laut, und womit man sich anmeldet.
 *
 * Ein eigenes Blatt statt eines weiteren Abschnitts im Profil: Der Profil-Tab
 * ist schon lang (Pinguin, Geburtstag, Statistik, Freunde), und Einstellungen
 * wären dort ganz unten gelandet — also da, wo niemand sie sucht. Als Blatt
 * hat es außerdem Platz für das, was später dazukommt: Sprache,
 * Benachrichtigungen, Kartensortierung.
 *
 * **Was man hört, steht hier nicht — das ist die Klanghalle.** Zwei Regler
 * sind eine Einstellung, die Auswahl unter gekaufter Musik ist Besitz. Beides
 * in dasselbe Blatt zu legen hieße, dass eine wachsende Sammlung eine
 * Lautstärkeeinstellung immer weiter nach unten schiebt.
 */
/**
 * Nur die Mitteilungen, als eigenes Blatt — für „Benachrichtigungen" im
 * Profil (bis zum 13.10.2026 dort eine „Bald"-Zeile). Dieselbe Komponente wie
 * unten in den Einstellungen, nur ohne Ton und Anmeldearten drumherum.
 */
export function MitteilungenBlatt({
  onClose,
  neu = false,
}: {
  onClose: () => void;
  /** Neues Hub: Blatt in Nachtblau & Gold (bis zum 22.10.2026 Holzkarte mit fremden Schaltern). */
  neu?: boolean;
}): React.JSX.Element {
  if (neu) {
    return (
      <HbBlatt titel={t('einstellungen.benachrichtigungen')} onClose={onClose}>
        <Suspense fallback={<p className="hb-klein">{t('einstellungen.einenMoment')}</p>}>
          <Mitteilungen neu />
        </Suspense>
      </HbBlatt>
    );
  }
  return (
    <div className="doko-sheet" onClick={onClose}>
      <div className="doko-sheet-card einstellungen" onClick={(event) => event.stopPropagation()}>
        <h2>{t('einstellungen.benachrichtigungen')}</h2>
        <Suspense fallback={null}>
          <Mitteilungen />
        </Suspense>
        <div className="hub-knopfreihe hub-knopfreihe--a">
          <button className="hub-knopf hub-knopf--a" onClick={onClose}>
            {t('einstellungen.fertig')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EinstellungenBlatt({
  onClose,
  neu = false,
  onGuthaben,
}: {
  onClose: () => void;
  /** Neues Hub: dieselben Regler und Abschnitte als Hub-Blatt. */
  neu?: boolean;
  /** Nach einem eingelösten Münz-Code: Stand in der Kopfzeile neu laden. */
  onGuthaben?: () => void;
}): React.JSX.Element {
  const werte = useKlang();

  if (neu) {
    return (
      <HbBlatt titel={t('einstellungen.titel')} onClose={onClose}>
        <div className="hb-einst">
          <section className="hb-blk">
            <h2 className="hb-ab">{t('einstellungen.ton')}</h2>
            <div className="hb-karte hb-einst-karte">
              <ReglerNeu
                symbol="/hub/icon-einstellung-sounds.webp"
                name={t('einstellungen.sounds')}
                hinweis={t('einstellungen.sounds.hinweis')}
                wert={werte.sounds}
                onChange={(sounds) => setzeEinstellungen({ sounds })}
                onFertig={() => spiele('karte-legen')}
              />
              <ReglerNeu
                symbol="/hub/icon-einstellung-musik.webp"
                name={t('einstellungen.musik')}
                hinweis={t('einstellungen.musik.hinweis')}
                wert={werte.musik}
                onChange={(musik) => setzeEinstellungen({ musik })}
              />
            </div>
            {/* Beide Sätze dieselben Schlüssel wie in der alten Fassung, Begründung dort. */}
            <p className="hb-klein hb-ohne-rand">
              {t('einstellungen.klanghalleHinweis')}
            </p>
            <p className="hb-klein hb-ohne-rand">
              {t('einstellungen.klingelschalter')}
            </p>
          </section>

          <section className="hb-blk">
            <h2 className="hb-ab hb-einst-sprachetitel"><img src="/hub/zierwerk/sprache.webp" alt="" />{t('sprache.titel')}</h2>
            <div className="hb-karte hb-einst-karte">
              <SprachWahl neu />
            </div>
          </section>

          {/* Tom, 10.12.2026: nur gegen Staging — welches Türchen „heute" ist. */}
          {probeErlaubt() && <KalenderProbe />}

          {/* Robin, 07.12.2026: Tasten und Controller je Spiel umbelegen (eingabe/). */}
          <TastenbelegungAbschnitt />

          {/* Robin, 10.12.2026: nur Admins — am Tisch wie ein Bot heißen (Server: tarnname.ts). */}
          <TarnnameAbschnitt />

          {/* Robin, 09.12.2026: Am PC soll der Installer auffindbar sein,
              auch ohne Querformat (dort steht er zusätzlich oben in der
              Leiste). Nur im Browser unter Windows, siehe pc-client.ts. */}
          {pcDownloadAnbieten && (
            <section className="hb-blk">
              <h2 className="hb-ab">{t('pc-client.einst.titel')}</h2>
              <div className="hb-karte hb-einst-karte">
                <p className="hb-klein hb-ohne-rand">{t('pc-client.einst.text')}</p>
                <div className="hb-knopfreihe">
                  <a className="hb-kn is-gold is-haupt" href={PC_DOWNLOAD}>
                    {t('pc-client.einst.knopf')}
                  </a>
                </div>
              </div>
            </section>
          )}

          {inApp && (
            <Suspense fallback={null}>
              <Mitteilungen neu />
            </Suspense>
          )}

          {/* In der App nur Apple, nativ — Anmeldearten entscheidet selbst
              und zeigt nichts, wenn die Hülle den Dialog nicht kann. */}
          <Suspense fallback={null}>
            <Anmeldearten />
          </Suspense>

          {/* Nur auf der Webseite (Apple 3.1.1, CodeEinloesen.tsx). */}
          {!inApp && (
            <Suspense fallback={null}>
              <CodeEinloesenLazy onEingeloest={onGuthaben} />
            </Suspense>
          )}
        </div>
      </HbBlatt>
    );
  }

  return (
    <div className="doko-sheet" onClick={onClose}>
      <div
        className="doko-sheet-card einstellungen"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>{t('einstellungen.titel')}</h2>

        <Regler
          symbol="/hub/icon-einstellung-sounds.webp"
          name={t('einstellungen.sounds')}
          hinweis={t('einstellungen.sounds.hinweis')}
          wert={werte.sounds}
          onChange={(sounds) => setzeEinstellungen({ sounds })}
          // Erst beim Loslassen ein Beispiel: Beim Ziehen feuert `change`
          // dutzendfach, und dann klickt es wie eine Nähmaschine.
          onFertig={() => spiele('karte-legen')}
        />

        <Regler
          symbol="/hub/icon-einstellung-musik.webp"
          name={t('einstellungen.musik')}
          hinweis={t('einstellungen.musik.hinweis')}
          wert={werte.musik}
          onChange={(musik) => setzeEinstellungen({ musik })}
        />

        <p className="einstellungen-fussnote muted">
          {t('einstellungen.klanghalleHinweis')}
        </p>

        {/*
          Der Satz zum Klingelschalter steht hier, weil sonst genau eine
          Fehlermeldung entsteht: "Ich habe alles aufgedreht und höre nichts."
          Wir melden den Ton bewusst als "ambient" an, damit Musik aus anderen
          Apps weiterläuft — der Preis ist, dass der stumme Klingelschalter
          uns mit stummschaltet.
        */}
        <p className="einstellungen-fussnote muted">
          {t('einstellungen.klingelschalter')}
        </p>

        <h3>{t('sprache.titel')}</h3>
        <SprachWahl />

        {inApp && (
          <Suspense fallback={null}>
            <Mitteilungen />
          </Suspense>
        )}

        <Suspense fallback={null}>
          <Anmeldearten />
        </Suspense>

        <div className="hub-knopfreihe hub-knopfreihe--a">
          <button className="hub-knopf hub-knopf--a" onClick={onClose}>
            {t('einstellungen.fertig')}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Sprache: Automatisch oder eine feste aus `SPRACHEN`.
 *
 * Die Knöpfe entstehen aus der Liste — eine neue Sprache braucht hier keine
 * Zeile. Umgestellt wird sofort und ohne Neuladen (`setzeSprachwahl`, die
 * Wurzel zeichnet neu); gespeichert am Konto danach. Scheitert das, bleibt
 * die Wahl an diesem Gerät stehen und ein Satz sagt, dass sie am Konto fehlt
 * — still verwerfen hieße, dass das zweite Gerät wieder Deutsch zeigt, ohne
 * dass jemand weiß, warum.
 */
/**
 * Probetag des Adventskalenders (startseite/kalender-probe.ts). Nach der Wahl
 * lädt die App neu: Kalender, Spielliste und Freigaben hängen alle am Tag, und
 * jede davon einzeln nachzuladen hieße, eine zu vergessen.
 */
function KalenderProbe(): React.JSX.Element {
  const tag = probeTag();
  const setze = (neu: number | null): void => {
    setzeProbeTag(neu);
    window.location.reload();
  };
  return (
    <section className="hb-blk">
      <h2 className="hb-ab">Entwicklung: Adventskalender</h2>
      <div className="hb-karte hb-einst-karte">
        <p className="hb-klein hb-ohne-rand">
          {tag === null ? 'Heute gilt das echte Datum.' : `Heute ist Türchen ${tag}.`} Nur auf diesem Gerät und nur auf Staging. Das Türchen des Tages geht danach neu auf.
        </p>
        <label className="hb-klein hb-ohne-rand" htmlFor="kalender-probe">Welches Türchen ist heute?</label>
        <select
          id="kalender-probe"
          style={{ width: '100%', minHeight: 44, fontSize: '1rem' }}
          value={tag ?? ''}
          onChange={(e) => setze(e.target.value === '' ? null : Number(e.target.value))}
        >
          <option value="">Echtes Datum</option>
          {Array.from({ length: PROBE_TAGE }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>Türchen {n}</option>
          ))}
        </select>
        <div className="hb-knopfreihe">
          <button type="button" className="hb-kn" disabled={tag === null || tag <= 1} onClick={() => setze((tag ?? 2) - 1)}>← Tag zurück</button>
          <button type="button" className="hb-kn is-gold" disabled={tag !== null && tag >= PROBE_TAGE} onClick={() => setze((tag ?? 0) + 1)}>Tag weiter →</button>
        </div>
      </div>
    </section>
  );
}

function SprachWahl({ neu = false }: { neu?: boolean }): React.JSX.Element {
  const wahl = useSprachwahl();
  const [fehlgeschlagen, setFehlgeschlagen] = useState(false);
  const optionen: Sprachwahl[] = ['auto', ...SPRACHEN];

  const waehle = (neueWahl: Sprachwahl): void => {
    if (neueWahl === wahl) return;
    spiele('tipp');
    setzeSprachwahl(neueWahl);
    setFehlgeschlagen(false);
    api.setSprache(neueWahl === 'auto' ? null : neueWahl).catch(() => setFehlgeschlagen(true));
  };

  const name = (o: Sprachwahl): string => (o === 'auto' ? t('sprache.auto') : t(`sprache.name.${o}`));

  return (
    <div className={neu ? 'hb-sprache' : 'einstellungen-sprache'}>
      <div
        className={neu ? 'hb-sprachwahl' : 'hub-knopfreihe hub-knopfreihe--a'}
        role="radiogroup"
        aria-label={t('sprache.titel')}
      >
        {optionen.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={o === wahl}
            // Sprachname in seiner eigenen Sprache auszeichnen: Ein Vorleser
            // auf Englisch spräche „Deutsch" sonst englisch aus.
            lang={o === 'auto' ? undefined : o}
            className={
              neu
                ? `hb-kn is-klein ${o === wahl ? 'is-gold' : 'is-zweit'}`
                : `hub-knopf hub-knopf--a${o === wahl ? ' is-gewaehlt' : ''}`
            }
            onClick={() => waehle(o)}
          >
            {neu && <span className="hb-sprachmarke" aria-hidden="true">{o === 'auto' ? <img src="/hub/zierwerk/sprache.webp" alt="" /> : o.toUpperCase()}</span>}
            <span>{name(o)}</span>
            {neu && o === wahl && <span className="hb-sprachhaken" aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
      <p className={neu ? 'hb-klein hb-ohne-rand' : 'einstellungen-fussnote muted'}>
        {fehlgeschlagen ? t('sprache.speichernFehlgeschlagen') : t('sprache.hinweis')}
      </p>
    </div>
  );
}

/**
 * Ein Regler von 0 bis 100.
 *
 * Die Zahl steht daneben, nicht nur der Balken: "ungefähr in der Mitte" ist
 * keine Einstellung, die man am nächsten Tag wiederfindet.
 */
function Regler({
  symbol,
  name,
  hinweis,
  wert,
  onChange,
  onFertig,
}: {
  /** Gemaltes Symbol vor dem Namen — Lautsprecher bzw. Note. */
  symbol?: string;
  name: string;
  hinweis: string;
  wert: number;
  onChange: (wert: number) => void;
  onFertig?: () => void;
}): React.JSX.Element {
  return (
    <div className="einstellungen-zeile">
      {symbol && (
        <img className="einstellungen-symbol" src={symbol} alt="" aria-hidden="true" />
      )}
      <div className="einstellungen-text">
        <strong>{name}</strong>
        <span className="muted">{hinweis}</span>
      </div>
      <div className="einstellungen-regler">
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={wert}
          aria-label={name}
          onChange={(event) => onChange(Number(event.target.value))}
          onPointerUp={onFertig}
          onKeyUp={onFertig}
        />
        <span className="einstellungen-wert">{wert}</span>
      </div>
    </div>
  );
}

/** Neues Hub: derselbe Regler, Schiene in Gold, Zahl rechts. */
function ReglerNeu({
  symbol,
  name,
  hinweis,
  wert,
  onChange,
  onFertig,
}: {
  symbol?: string;
  name: string;
  hinweis: string;
  wert: number;
  onChange: (wert: number) => void;
  onFertig?: () => void;
}): React.JSX.Element {
  return (
    <div className="hb-regler">
      <div className="hb-regler-kopf">
        {symbol && <img src={symbol} alt="" aria-hidden="true" />}
        <span className="hb-regler-text">
          <strong>{name}</strong>
          <small>{hinweis}</small>
        </span>
        <span className="hb-regler-wert">{wert}</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={wert}
        aria-label={name}
        style={{ '--hb-regler-anteil': `${wert}%` } as React.CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerUp={onFertig}
        onKeyUp={onFertig}
      />
    </div>
  );
}

/**
 * Die Klangeinstellungen als React-Zustand.
 *
 * `useSyncExternalStore` statt eines Effekts mit `useState`: Die Werte leben
 * außerhalb von React — der Spieltisch ändert sie nicht, aber er liest sie
 * bei jedem Klang. Ein zweiter Ort für dieselbe Wahrheit wäre genau die Art
 * Doppelung, die irgendwann auseinanderläuft.
 */
export function useKlang(): Einstellungen {
  return useSyncExternalStore(abonniere, holeEinstellungen, holeEinstellungen);
}
