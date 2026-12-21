/**
 * Team-Auswertung von Trichter und Wegen (11.12.2026, docs/TRACKING.md).
 *
 * Nur fuer die Aufsicht (`me.entitlements.staff`), erreichbar ueber
 * `/?analyse`. Der Server prueft selbst noch einmal (`requireAufsicht`); diese
 * Ansicht blendet nur aus, was ohnehin 403 bekaeme.
 *
 * Texte bewusst ohne Uebersetzung: Das Team liest Deutsch, und ein Schirm,
 * den keine Spielerin je sieht, braucht keine zwei Woerterbuecher.
 *
 * Oben Stufe 1 (alle Besuche, nur Summen), darunter Stufe 2 (nur wer
 * zugestimmt hat — deshalb weniger Sitzungen als Besuche, und das ist richtig).
 */

import { useEffect, useState } from 'react';

import { type AnalyseSitzungKurz, type AnalyseUebersichtAntwort, api } from '../api';
import './analyse-uebersicht.css';

const TRICHTER: readonly [string, string][] = [
  ['anmeldung_gezeigt', 'Anmeldung gesehen'],
  ['gast_gewaehlt', '„Ohne Konto“ getippt'],
  ['registrieren_gewaehlt', 'Registrieren geöffnet'],
  ['registriert', 'Registriert'],
  ['anbieter_nachfrage', 'Apple/Google: Geburtsdatum gefragt'],
  ['anbieter_gewaehlt', 'Apple/Google angemeldet'],
  ['hub_erreicht', 'Im Hub angekommen'],
  ['spiel_geoeffnet', 'Erstes Spiel geöffnet'],
  ['am_tisch', 'Am Tisch gesessen'],
];

function summe(werte: Record<string, number> | undefined): number {
  return Object.values(werte ?? {}).reduce((a, b) => a + b, 0);
}

function sortiert(werte: Record<string, number> | undefined): [string, number][] {
  return Object.entries(werte ?? {}).sort((a, b) => b[1] - a[1]);
}

function Tabelle({ titel, zeilen }: { titel: string; zeilen: [string, number][] }): React.JSX.Element {
  return (
    <section className="ana-block">
      <h3>{titel}</h3>
      {zeilen.length === 0 ? (
        <p className="ana-leer">Noch nichts gezählt.</p>
      ) : (
        <table>
          <tbody>
            {zeilen.map(([name, wert]) => (
              <tr key={name}>
                <td>{name || '—'}</td>
                <td className="ana-zahl">{wert}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Sitzung({ kurz }: { kurz: AnalyseSitzungKurz }): React.JSX.Element {
  const [offen, setOffen] = useState(false);
  const [ereignisse, setEreignisse] = useState<{ zeit: string; art: string; name: string }[] | null>(null);
  const beginn = new Date(kurz.beginn);
  const umschalten = (): void => {
    setOffen(!offen);
    if (!ereignisse) {
      api
        .analyseSitzung(kurz.sitzung)
        .then((a) => setEreignisse(a.ereignisse))
        .catch(() => setEreignisse([]));
    }
  };
  return (
    <li className="ana-sitzung">
      <button type="button" onClick={umschalten}>
        {beginn.toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} · {kurz.plattform}
        {kurz.quelle ? ` · ${kurz.quelle}` : ''} · {kurz.klicks} Klicks
        {kurz.klicksBisSpiel !== null ? ` · Spiel nach ${kurz.klicksBisSpiel} Klicks/${kurz.sekundenBisSpiel} s` : ' · kein Spiel'}
      </button>
      {offen && (
        <ol>
          {ereignisse === null ? (
            <li>lädt …</li>
          ) : (
            ereignisse.map((e, i) => (
              <li key={i}>
                <span className="ana-zeit">
                  +{Math.round((new Date(e.zeit).getTime() - beginn.getTime()) / 1000)} s
                </span>{' '}
                <span className={`ana-art ana-art-${e.art}`}>{e.art}</span> {e.name}
              </li>
            ))
          )}
        </ol>
      )}
    </li>
  );
}

export function AnalyseUebersicht({ onClose }: { onClose: () => void }): React.JSX.Element {
  const [tage, setTage] = useState(7);
  const [daten, setDaten] = useState<AnalyseUebersichtAntwort | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    let lebt = true;
    setDaten(null);
    api
      .analyseUebersicht(tage)
      .then((d) => lebt && setDaten(d))
      .catch((e: unknown) => lebt && setFehler(String(e)));
    return () => {
      lebt = false;
    };
  }, [tage]);

  const w = daten?.stufe1.werte;
  const besuche = summe(w?.besuch);
  const s2 = daten?.stufe2;

  return (
    <main className="ana" data-analyse-aus>
      <header className="ana-kopf">
        <button type="button" onClick={onClose} aria-label="Zurück">
          ‹
        </button>
        <h2>Trichter & Wege</h2>
        <select value={tage} onChange={(e) => setTage(Number(e.target.value))}>
          {[1, 7, 30, 90].map((n) => (
            <option key={n} value={n}>
              {n === 1 ? 'heute' : `${n} Tage`}
            </option>
          ))}
        </select>
      </header>

      {fehler && <p className="ana-fehler">{fehler}</p>}
      {!daten && !fehler && <p className="ana-leer">lädt …</p>}

      {daten && (
        <>
          <section className="ana-block">
            <h3>Stufe 1 · alle Besuche (ohne Kennung)</h3>
            <p className="ana-hinweis">
              Je Seitenaufruf zählt jeder Schritt einmal. Neuladen zählt neu — die Zahlen sind
              Aufrufe, keine Menschen.
            </p>
            <table>
              <tbody>
                <tr>
                  <td>Besuche</td>
                  <td className="ana-zahl">{besuche}</td>
                  <td />
                </tr>
                {TRICHTER.map(([schluessel, text]) => {
                  const n = w?.trichter?.[schluessel] ?? 0;
                  return (
                    <tr key={schluessel}>
                      <td>{text}</td>
                      <td className="ana-zahl">{n}</td>
                      <td className="ana-anteil">{besuche ? `${Math.round((n / besuche) * 100)} %` : ''}</td>
                    </tr>
                  );
                })}
                <tr>
                  <td>Mail bestätigt</td>
                  <td className="ana-zahl">{summe(w?.mail_bestaetigt)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </section>
          <section className="ana-block">
            <h3>App-Downloads (erster Start)</h3>
            <p className="ana-hinweis">
              Sofort gezählt, sobald eine frisch installierte App das erste Mal aufgeht — wer nur
              lädt und nie öffnet, fehlt. Neuinstallation zählt wieder.
            </p>
            <table>
              <tbody>
                <tr>
                  <td>iPhone</td>
                  <td className="ana-zahl">{w?.app_installiert?.ios ?? 0}</td>
                </tr>
                <tr>
                  <td>Android</td>
                  <td className="ana-zahl">{w?.app_installiert?.android ?? 0}</td>
                </tr>
                <tr>
                  <td>zusammen</td>
                  <td className="ana-zahl">{summe(w?.app_installiert)}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <Tabelle titel="Besuche nach Plattform" zeilen={sortiert(w?.besuch_plattform)} />
          <Tabelle titel="Herkunft" zeilen={sortiert(w?.besuch)} />
          <Tabelle titel="Klicks bis zum ersten Spiel" zeilen={sortiert(w?.weg_bis_spiel)} />
          <Tabelle titel="Zeit bis zum ersten Spiel" zeilen={sortiert(w?.weg_bis_spiel_zeit)} />
          <Tabelle titel="Abgelehnte Anmeldungen (Vorgang · Code)" zeilen={sortiert(w?.anmelde_huerde)} />
          <Tabelle titel="Geöffnete Spiele" zeilen={sortiert(w?.spiel_geoeffnet)} />

          {s2 && (
            <>
              <section className="ana-block">
                <h3>Stufe 2 · mit Einwilligung</h3>
                <table>
                  <tbody>
                    <tr>
                      <td>Sitzungen / Geräte</td>
                      <td className="ana-zahl">
                        {s2.sitzungen} / {s2.geraete}
                      </td>
                    </tr>
                    <tr>
                      <td>davon mit Spiel</td>
                      <td className="ana-zahl">{s2.mitSpiel}</td>
                    </tr>
                    <tr>
                      <td>Klicks bis Spiel (Median)</td>
                      <td className="ana-zahl">{s2.klicksBisSpielMedian ?? '—'}</td>
                    </tr>
                    <tr>
                      <td>Sekunden bis Spiel (Median)</td>
                      <td className="ana-zahl">{s2.sekundenBisSpielMedian ?? '—'}</td>
                    </tr>
                  </tbody>
                </table>
              </section>
              <Tabelle titel="Meistgedrückte Knöpfe" zeilen={s2.knoepfe.map((k) => [k.name, k.anzahl])} />
              <Tabelle titel="Ansichten" zeilen={s2.ansichten.map((k) => [k.name, k.anzahl])} />
              <section className="ana-block">
                <h3>Letzte Sitzungen</h3>
                <ul className="ana-sitzungen">
                  {s2.letzte.map((k) => (
                    <Sitzung key={k.sitzung} kurz={k} />
                  ))}
                </ul>
              </section>
            </>
          )}
        </>
      )}
    </main>
  );
}
