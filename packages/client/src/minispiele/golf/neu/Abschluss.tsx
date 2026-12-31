/**
 * Der Abschluss von „Golf neu": Podest, Trophäen, die Lochwerte aller, und
 * „Noch einmal" (docs/GOLF-NEU-PLAN.md, Abschnitt 6).
 *
 * **Die Rangfolge rechnet allein der Kern.** `daten.platz` ist das Ergebnis
 * von `platzierungen` (über abschluss.ts), schon sortiert und mit geteilten
 * Plätzen. Podest und Liste zeigen es nur — wer hier selbst sortierte, hätte
 * beim ersten geänderten Gleichstandskriterium eine andere Reihenfolge als
 * der Server (CLAUDE.md, „Die Platzierung"). „Zu Par" ist die Schlagsumme
 * minus einer Konstanten (par.ts) und verschiebt die Rangfolge nie.
 *
 * **Sobald der Server den Ausgang kennt, gelten SEINE Plätze**
 * (`mitServerPlaetzen`): die Rangfolge der Partienachricht
 * (`party.standings`, gerechnet von `platzierungen` im Modul) und die
 * bestätigten Schlagsummen aus `sicht.ausgang`. Die eigene Rechnung steht nur
 * so lange, bis er geantwortet hat — sonst zeigte ein Gerät, das sich
 * verrechnet hat, oder ein strittiger Ausgang (alle teilen sich Platz 1)
 * ein Podest, das der Server nie vergeben hat.
 *
 * **Die Trophäen** kommen aus dem Partie-Rundruf des Servers
 * (`party.trophies`) und erst nach der Bestätigung. Fehlen sie noch, steht
 * kein „+0" da, sondern gar nichts — eine Null sähe aus wie ein Ergebnis.
 * Sitzt ein Gast am Tisch, zählt die Partie für niemanden; dann steht
 * derselbe Satz wie im Wartesaal (`tisch.gast`).
 *
 * Das Podest stellt die ersten drei Zeilen als Zweiter, Erster, Dritter
 * nebeneinander. Bei Gleichstand tragen zwei Stufen dieselbe Zahl und sind
 * gleich hoch — die Höhe hängt am Platz, nicht an der Stelle in der Liste.
 */

import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import type { Abschlussdaten } from '../abschluss';
import { ZuPar } from '../ParAnzeige';
import { zuParSumme } from '../par';
import type { GolfAusgang } from '../sicht';
import stil from './neu.module.css';
import { imUmfang } from '../../../umfang';

/** Das Minuszeichen (U+2212) — neben einem „+" ist der Bindestrich sichtbar kürzer. */
const MINUS = String.fromCharCode(0x2212);

export function trophaeenText(delta: number): string {
  return tf('golf.neu.abschluss.trophaeen', { n: `${delta >= 0 ? '+' : MINUS}${Math.abs(delta)}` });
}

/**
 * Die Endtafel mit den Plätzen des Servers, sobald er den Ausgang kennt.
 *
 * `standings` ist die Rangfolge der Partienachricht — `null`, solange keine
 * da ist, die schon zum Ausgang gehört (screens/GolfNeu.tsx). Dann bleibt die
 * eigene Rechnung stehen. Die Schlagsumme je Sitz ist die bestätigte aus dem
 * Ausgang; ein strittiger hält keine fest (alle 0), dann die eigene. Sortiert
 * wird nur zum Anzeigen nach dem gelieferten Platz, nichts neu gerechnet.
 */
export function mitServerPlaetzen(
  daten: Abschlussdaten,
  ausgang: GolfAusgang | null,
  standings: readonly { seat: number; place: number }[] | null,
): Abschlussdaten {
  if (ausgang === null || standings === null || standings.length === 0) return daten;
  const platz = standings
    .map((stand) => ({
      sitz: stand.seat,
      platz: stand.place,
      schlaege: ausgang.strittig
        ? (daten.gesamt[stand.seat] ?? 0)
        : (ausgang.schlaege[stand.seat] ?? daten.gesamt[stand.seat] ?? 0),
    }))
    .sort((a, b) => a.platz - b.platz || a.sitz - b.sitz);
  return { ...daten, platz };
}

export function Abschluss({
  daten,
  bestaetigt,
  strittig,
  eigenerSitz,
  namen,
  farben,
  trophaeen,
  gastAmTisch,
  onNochmal,
  onZurueck,
  onReplay,
}: {
  daten: Abschlussdaten;
  /** Der Server hat das Ergebnis bestätigt (`sicht.ausgang` liegt vor). */
  bestaetigt: boolean;
  /** Die Geräte kamen auf verschiedene Ergebnisse — dann stehen alle auf Platz 1. */
  strittig: boolean;
  eigenerSitz: number;
  namen: readonly string[];
  farben: readonly string[];
  /** Gebuchte Trophäen des eigenen Sitzes, `null` solange keine da sind. */
  trophaeen: number | null;
  gastAmTisch: boolean;
  onNochmal: () => void;
  onZurueck: () => void;
  /** Replay eines Lochs öffnen; fehlt, wenn es nichts nachzurechnen gibt. */
  onReplay?: (loch: number) => void;
}): React.JSX.Element {
  const eigen = daten.platz.find((zeile) => zeile.sitz === eigenerSitz) ?? null;
  const gewonnen = eigen !== null && eigen.platz === 1 && !strittig;
  const stufen = daten.platz.slice(0, 3);
  // Zweiter links, Erster in der Mitte, Dritter rechts — wie auf jedem Siegerpodest.
  const podest = [stufen[1], stufen[0], stufen[2]].filter((zeile): zeile is NonNullable<typeof zeile> => zeile !== undefined);
  const loecher = daten.ergebnis.length;

  return (
    <main className={stil.abschluss} data-golf-abschluss="" data-sieg={gewonnen ? '' : undefined}>
      <header className={stil.abschlussKopf}>
        <p>{`${t('game.golf')} · ${tn('golf.anzahl.loecher', loecher, { n: loecher })}`}</p>
        <h1>
          {eigen === null
            ? t('golf.ergebnis.titel')
            : gewonnen
              ? t('golf.neu.abschluss.gewonnen')
              : tf('golf.neu.abschluss.platz', { platz: eigen.platz, von: daten.platz.length })}
        </h1>
        {trophaeen !== null && (
          <p className={stil.trophaeen} data-golf-trophaeen={trophaeen} data-plus={trophaeen >= 0 ? '' : undefined}>
            {trophaeenText(trophaeen)}
          </p>
        )}
        {/* Mit Umfang `kisten` zählen Gäste wieder; der Hinweis wäre dann falsch. */}
        {gastAmTisch && !imUmfang('kisten') && (
          <p className={stil.abschlussHinweis} data-gast-hinweis="">
            {t('tisch.gast')}
          </p>
        )}
        {!bestaetigt && <p className={stil.abschlussHinweis}>{t('golf.ergebnis.bestaetigen')}</p>}
        {strittig && (
          <p className={stil.fehler} role="alert">
            {t('golf.ergebnis.strittig')}
          </p>
        )}
      </header>

      <ol className={stil.podest} aria-label={t('golf.neu.abschluss.podest')}>
        {podest.map((zeile) => (
          <li key={zeile.sitz} className={stil.podestPlatz} data-golf-podest={zeile.sitz} data-platz={zeile.platz}>
            <i className={stil.podestBall} style={{ background: farben[zeile.sitz] ?? '#ffffff' }} aria-hidden="true" />
            <span className={stil.podestName}>{namen[zeile.sitz] ?? ''}</span>
            <div className={stil.podestStufe}>
              <strong>{zeile.platz}</strong>
              <span>{tn('golf.neu.abschluss.schlaege', zeile.schlaege, { n: zeile.schlaege })}</span>
            </div>
          </li>
        ))}
      </ol>

      <section className={stil.endtafel} aria-label={t('golf.neu.abschluss.tafel')}>
        <div className={stil.endtafelRolle}>
          <table>
            <thead>
              <tr>
                <th scope="col" aria-label={t('golf.neu.abschluss.spalte.platz')} />
                <th scope="col" className={stil.endName}>
                  {t('golf.lobby.spielerTitel')}
                </th>
                {daten.par.map((par, loch) => (
                  <th scope="col" key={loch} className={stil.endLoch}>
                    {loch + 1}
                    <small>{par}</small>
                  </th>
                ))}
                <th scope="col">{t('golf.par.summe')}</th>
                <th scope="col">{t('golf.par.spalte')}</th>
              </tr>
            </thead>
            <tbody>
              {daten.platz.map((zeile) => (
                <tr
                  key={zeile.sitz}
                  data-golf-rang={zeile.sitz}
                  data-ich={zeile.sitz === eigenerSitz ? '' : undefined}
                  data-sieger={zeile.platz === 1 && !strittig ? '' : undefined}
                >
                  <td className={stil.endPlatz}>{zeile.platz}</td>
                  <th scope="row" className={stil.endName}>
                    <i className={stil.ball} style={{ background: farben[zeile.sitz] ?? '#ffffff' }} aria-hidden="true" />
                    <span>{namen[zeile.sitz] ?? ''}</span>
                  </th>
                  {daten.ergebnis.map((reihe, loch) => (
                    <td key={loch} className={stil.endLoch}>
                      {reihe[zeile.sitz] ?? '-'}
                    </td>
                  ))}
                  <td className={stil.endSumme}>{zeile.schlaege}</td>
                  <td>
                    <ZuPar wert={zuParSumme(daten.ergebnis, daten.par, zeile.sitz)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {onReplay && loecher > 0 && (
        <nav className={stil.replayReihe} aria-label={t('golf.replay.loecher')}>
          <h2>{t('golf.replay.loecher')}</h2>
          <div>
            {daten.ergebnis.map((_reihe, loch) => (
              <button
                key={loch}
                type="button"
                className={stil.lochknopf}
                onClick={() => onReplay(loch)}
                aria-label={`${t('golf.replay.knopf')}: ${t('golf.replay.loch')} ${loch + 1}`}
              >
                {loch + 1}
              </button>
            ))}
          </div>
        </nav>
      )}

      <footer className={stil.abschlussFuss}>
        <button type="button" className={stil.hauptknopf} data-golf-nochmal="" onClick={onNochmal}>
          {t('golf.neu.abschluss.nochmal')}
        </button>
        <button type="button" className={stil.zweitknopf} onClick={onZurueck}>
          {t('golf.ergebnis.zurueck')}
        </button>
      </footer>
    </main>
  );
}
