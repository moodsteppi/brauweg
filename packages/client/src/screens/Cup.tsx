import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type Me } from '../api';
import { t, zahl } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { CupPokal } from '../cup/CupPokal';
import { CupKopfbild } from '../cup/CupKopfbild';
import { CupSpielkarte } from '../cup/CupSpielkarte';
import { CupVerlauf } from '../cup/CupVerlauf';
import { berlinerTag, cupDatum } from '../cup/datum';
import { CUP_START_MS, type CupSpielHeute, type CupStand, type CupZeile } from '../cup/sicht';
import { figurVonSkin } from '../spind/skin';
import { portraitVon } from '../startseite/lobby';
import { Fehler, Laedt, Leer } from './Zustand';
import './cup.css';

/**
 * Reiter „Cup": der Neujahrscup vom 1. bis 7.1.2027 (Tom, 27.12.2026;
 * verschoben vom 24.–31.12., weil er zum 24.12. nicht in der Produktion war).
 *
 * Gezeigt wird nur, was der Server liefert (`GET /api/cup`, src/cup-dienst.ts):
 * Tagesstand je Spiel, Rangliste, eigener Platz, Boost-Plan, Verlauf. Die
 * Pokal-Formel steht allein im Server (src/cup.ts); hier stehen nur ihre Worte.
 *
 * Gestaltung „Drachenparade" (Tom, 27.12.2026), eigene Zeichnungen statt
 * Emojis. Die eigene Zeile klebt unten, damit man sich nie suchen muss.
 */

function Portrait({ skin, groesse }: { skin: string | null; groesse: number }): React.JSX.Element {
  return (
    <img
      className="cup-portrait"
      src={portraitVon(figurVonSkin(skin))}
      alt=""
      width={groesse}
      height={groesse}
      draggable={false}
    />
  );
}

function Pokale({ n, gross = false }: { n: number; gross?: boolean }): React.JSX.Element {
  return (
    <span className={`cup-zahl${gross ? ' is-gross' : ''}`}>
      <CupPokal groesse={gross ? 26 : 20} />
      {zahl(n)}
    </span>
  );
}

/** Restzeit bis zum Start als „3 T · 14 Std · 05 Min". */
function useCountdown(ziel: number, an: boolean): string {
  const [jetzt, setJetzt] = useState(() => Date.now());
  useEffect(() => {
    if (!an) return;
    const id = window.setInterval(() => setJetzt(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [an]);
  const rest = Math.max(0, ziel - jetzt);
  const tage = Math.floor(rest / 86_400_000);
  const std = Math.floor((rest % 86_400_000) / 3_600_000);
  const min = Math.floor((rest % 3_600_000) / 60_000);
  return tf('cup.countdown', { t: tage, h: std, m: String(min).padStart(2, '0') });
}

/** Ohne Stand (Laden, Fehler) bleibt der Titel stehen: Man soll sehen, wo man ist. */
function Kopf({ stand, aktiv }: { stand: CupStand | null; aktiv: boolean }): React.JSX.Element {
  const tagNr = stand ? stand.plan.findIndex((p) => p.tag === stand.heute) + 1 : 0;
  const rest = stand ? stand.plan.length - tagNr : 0;
  const countdown = useCountdown(CUP_START_MS, stand?.phase === 'vorher' && !stand.probeTag);
  return (
    <header className="cup-kopf">
      <CupKopfbild aktiv={aktiv} />
      <div className="cup-held">
        <h1 className="cup-titel">
          {t('cup.titel')} <span className="cup-jahr">2027</span>
        </h1>
        <p className="cup-unterzeile">{t('cup.unterzeile')}</p>
      </div>
      {stand && <div className={`cup-status${stand.phase === 'vorbei' || stand.phase === 'aus' ? ' is-allein' : ''}`}>
        {stand.phase === 'vorher' && (
          <>
            <span className="cup-oberzeile">{t('cup.phase.vorher')}</span>
            <strong className="cup-uhr">{countdown}</strong>
          </>
        )}
        {stand.phase === 'laeuft' && (
          <>
            <span className="cup-oberzeile">{tf('cup.phase.laeuft', { tag: tagNr, von: stand.plan.length })}</span>
            <span className="cup-tage" aria-hidden="true">
              {stand.plan.map((p, i) => (
                <i key={p.tag} className={i + 1 === tagNr ? 'is-heute' : i + 1 < tagNr ? 'is-vorbei' : undefined} />
              ))}
            </span>
            <strong className="cup-uhr">{rest > 0 ? tn('cup.phase.restTage', rest) : t('cup.phase.letzterTag')}</strong>
          </>
        )}
        {(stand.phase === 'vorbei' || stand.phase === 'aus') && (
          <strong className="cup-uhr">{t('cup.phase.vorbei')}</strong>
        )}
      </div>}
      {stand?.probeTag && <p className="cup-probe">{tf('cup.probe', { tag: cupDatum(stand.probeTag) })}</p>}
    </header>
  );
}

function Podest({ top, meId }: { top: readonly CupZeile[]; meId: string }): React.JSX.Element {
  // Platz 2 links, 1 in der Mitte, 3 rechts — wie auf jedem Siegertreppchen.
  const reihe = [top[1], top[0], top[2]];
  const stufe = ['is-zwei', 'is-eins', 'is-drei'];
  return (
    <ol className="cup-podest" aria-label={t('cup.rangliste.titel')}>
      {reihe.map((z, i) =>
        z ? (
          <li
            key={z.accountId}
            className={`cup-stufe ${stufe[i]}${z.accountId === meId ? ' is-du' : ''}`}
            aria-label={tf('cup.rangliste.aria', { platz: z.platz, name: z.name, pokale: z.pokale })}
          >
            {i === 1 && <CupPokal groesse={44} className="cup-krone" />}
            <Portrait skin={z.skin} groesse={i === 1 ? 70 : 56} />
            <span className="cup-stufe-name">{z.accountId === meId ? t('cup.du') : z.name}</span>
            <Pokale n={z.pokale} />
            <span className="cup-sockel">
              <span className="cup-sockel-zahl">{z.platz}</span>
            </span>
          </li>
        ) : (
          <li key={`leer-${i}`} className={`cup-stufe ${stufe[i]} is-leer`} aria-hidden="true">
            <span className="cup-sockel" />
          </li>
        ),
      )}
    </ol>
  );
}

function Zeile({ z, du }: { z: CupZeile; du: boolean }): React.JSX.Element {
  return (
    <li className={`cup-zeile${du ? ' is-du' : ''}`} aria-label={tf('cup.rangliste.aria', { platz: z.platz, name: z.name, pokale: z.pokale })}>
      <span className="cup-rang">{z.platz}</span>
      <Portrait skin={z.skin} groesse={36} />
      <span className="cup-name">{z.name}</span>
      {/* Eigenes Feld: Hinter dem Namen fiel „Du" bei langen Namen mit dem Rest weg. */}
      {du && <span className="cup-du">{t('cup.du')}</span>}
      <Pokale n={z.pokale} />
    </li>
  );
}

export function Cup({
  me,
  aktiv,
  onPick,
  onSichern,
  laden: ladenVon,
}: {
  me: Me;
  /** Nur der Dev-Bereich (`/dev/cup`): lädt einen anderen Stand als `GET /api/cup`. */
  laden?: () => Promise<CupStand>;
  /** Der Reiter ist offen: dann frisch laden (er bleibt im Hub gerendert). */
  aktiv: boolean;
  onPick: (gameId: string) => void;
  /** Gast: Konto anlegen. Das Blatt hängt GameSelect über den Rahmen — im Track läge es unter dessen transform. */
  onSichern: () => void;
}): React.JSX.Element {
  const [stand, setStand] = useState<CupStand | null>(null);
  const [fehler, setFehler] = useState(false);

  /** Nur die jüngste Anfrage darf schreiben: Sonst überschreibt eine späte Antwort „Gast" den Stand nach dem Sichern. */
  const lauf = useRef(0);

  const laden = useCallback(() => {
    const nr = ++lauf.current;
    setFehler(false);
    void (ladenVon ?? api.cup)()
      .then((s) => nr === lauf.current && setStand(s))
      .catch(() => nr === lauf.current && setFehler(true));
  }, [ladenVon]);

  // `me.gast`: Wer hier sein Konto sichert, soll sofort in der Rangliste stehen — so verspricht es der Hinweis.
  useEffect(() => {
    if (aktiv) laden();
  }, [aktiv, laden, me.gast]);

  useEffect(() => {
    if (!aktiv) return;
    const sichtbar = (): void => {
      if (document.visibilityState === 'visible') laden();
    };
    document.addEventListener('visibilitychange', sichtbar);
    return () => document.removeEventListener('visibilitychange', sichtbar);
  }, [aktiv, laden]);

  // Über Mitternacht offen: neue Boosts, neuer Tagesstand, und am 1.1. der Start.
  // Geladen wird nur bei anderem Tag; am Probetag steht `heute` fest und wiche immer ab.
  // Und nach einem Fehler: Nach dem Aufwecken steht das Netz oft noch nicht, dann bliebe der alte Stand ohne Hinweis stehen.
  const heute = stand && !stand.probeTag ? stand.heute : null;
  useEffect(() => {
    if (!aktiv || heute === null) return;
    const id = window.setInterval(() => {
      if (fehler || berlinerTag() !== heute) laden();
    }, 60_000);
    return () => window.clearInterval(id);
  }, [aktiv, laden, heute, fehler]);

  if (!stand) {
    return (
      <div className="cup">
        <Kopf stand={null} aktiv={aktiv} />
        {fehler ? <Fehler text={t('cup.fehler')} knopf={t('cup.nochmal')} onKnopf={laden} /> : <Laedt text={t('cup.laedt')} />}
      </div>
    );
  }

  const ich = stand.ich;
  const heuteIdx = stand.plan.findIndex((p) => p.tag === stand.heute);
  // Vor dem Start zeigt die Boost-Karte den ersten Tag, danach den heutigen.
  const boostTag = stand.phase === 'vorher' ? stand.plan[0] : stand.plan[heuteIdx];
  const meine = stand.rangliste.find((z) => z.accountId === me.id);
  const top = stand.rangliste.slice(0, 3);
  const rest = stand.rangliste.slice(3);
  // Ein älterer Server kennt die Liste noch nicht; dann fehlt nur der Abschnitt.
  const cupSpiele = stand.cupSpiele ?? [];
  const voll = (s: CupSpielHeute): boolean => s.runden >= stand.rundenJeSpiel;
  // Wo noch Runden offen sind, steht vorn; sonst bleibt die Reihenfolge des Servers.
  const alle = stand.phase === 'laeuft' && !ich.gast ? [...cupSpiele.filter((s) => !voll(s)), ...cupSpiele.filter(voll)] : cupSpiele;
  /** Böller nur am laufenden Tag und nur mit Konto: Vorher und für Gäste gibt es keinen Stand zu zeigen. */
  const tagesstand = (spiel: string): CupSpielHeute | undefined =>
    stand.phase === 'laeuft' && !ich.gast ? cupSpiele.find((s) => s.spiel === spiel) : undefined;

  return (
    <div className="cup">
      {/* Nur auf staging und nicht im Dev-Bereich selbst: der Weg in den
          Probe-Cup (/dev/cup), um das Turnier vor dem 1.1. zu spielen.
          Kein i18n-Text, weil er nie vor Spielern steht. */}
      {me.stage === 'staging' && !ladenVon && (
        <a className="cup-dev-knopf" href="/dev/cup">
          {stand.probeTag ? `Dev-Modus · Probe-Cup ${stand.probeTag.slice(8, 10)}.${stand.probeTag.slice(5, 7)}. an` : 'Dev-Modus'}
        </a>
      )}
      <Kopf stand={stand} aktiv={aktiv} />

      {ich.gast && (
        <section className="cup-karte cup-gast">
          <h2>{t('cup.gast.titel')}</h2>
          <p>{t('cup.gast.text')}</p>
          {ich.pokale > 0 && <p className="cup-gast-zahl">{t('cup.gast.gesammelt')} <Pokale n={ich.pokale} /></p>}
          <button type="button" className="hb-kn is-gold is-haupt is-breit" onClick={onSichern}>
            {t('cup.gast.knopf')}
          </button>
        </section>
      )}

      {boostTag && boostTag.boosts.length > 0 && stand.phase !== 'vorbei' && stand.phase !== 'aus' && (
        <section className="cup-abschnitt">
          <h2 className="cup-h2">{stand.phase === 'vorher' ? t('cup.boost.start') : t('cup.boost.heute')}</h2>
          <div className="cup-boosts">
            {boostTag.boosts.map((b) => (
              <CupSpielkarte key={b.spiel} spiel={b.spiel} faktor={b.faktor} stand={tagesstand(b.spiel)} jeSpiel={stand.rundenJeSpiel} zeile={t('cup.boost.spielen')} onPick={onPick} />
            ))}
          </div>
        </section>
      )}

      <section className="cup-abschnitt">
        <div className="cup-h2-zeile">
          <h2 className="cup-h2">{t('cup.rangliste.titel')}</h2>
          {stand.teilnehmer > 0 && <span className="cup-leise">{tn('cup.rangliste.teilnehmer', stand.teilnehmer)}</span>}
        </div>
        {stand.rangliste.length === 0 ? (
          <Leer text={stand.phase === 'vorher' ? t('cup.rangliste.leerVorher') : t('cup.rangliste.leer')} />
        ) : (
          <>
            <img className="cup-flug is-l" src="/hub/cup-drache/27-rosa.webp" alt="" draggable={false} />
            <img className="cup-flug is-r" src="/hub/cup-drache/27-minze.webp" alt="" draggable={false} />
            <Podest top={top} meId={me.id} />
            {rest.length > 0 && (
              <ol className="cup-liste" start={4}>
                {rest.map((z) => (
                  <Zeile key={z.accountId} z={z} du={z.accountId === me.id} />
                ))}
              </ol>
            )}
          </>
        )}
      </section>

      {alle.length > 0 && (
        <section className="cup-abschnitt">
          <h2 className="cup-h2">{t('cup.alle.titel')}</h2>
          <div className="cup-alle">
            {alle.map((s) => (
              <CupSpielkarte key={s.spiel} klein spiel={s.spiel} faktor={s.boost} stand={tagesstand(s.spiel)} platz={s.platz} von={s.von} jeSpiel={stand.rundenJeSpiel} onPick={onPick} />
            ))}
          </div>
        </section>
      )}

      <section className="cup-abschnitt">
        <h2 className="cup-h2">{t('cup.boost.plan')}</h2>
        <ol className="cup-plan">
          {stand.plan.map((p, i) => {
            const marke =
              i === heuteIdx ? t('cup.boost.heuteMarke') : heuteIdx >= 0 && i === heuteIdx + 1 ? t('cup.boost.morgen') : heuteIdx >= 0 && i < heuteIdx ? t('cup.boost.vorbei') : null;
            return (
              <li key={p.tag} className={`cup-plantag${i === heuteIdx ? ' is-heute' : ''}${heuteIdx >= 0 && i < heuteIdx ? ' is-vorbei' : ''}`}>
                <span className="cup-plantag-datum">
                  {cupDatum(p.tag)}
                  {marke && <em>{marke}</em>}
                </span>
                <span className="cup-plantag-spiele">
                  {p.boosts.map((b) => (
                    <span key={b.spiel} className={`cup-chip${b.faktor >= 2 ? ' is-doppelt' : ''}`}>
                      {t(`game.${b.spiel}`)} <b>{tf('cup.boost.faktor', { f: zahl(b.faktor) })}</b>
                    </span>
                  ))}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="cup-abschnitt">
        <h2 className="cup-h2">
          {t('cup.regeln.titel')} <CupPokal groesse={24} />
        </h2>
        <ol className="cup-karte cup-regeln">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            // Der Spielname kommt aus dem Woerterbuch: In der App heisst Filler
            // „Farbduell“ (APP_NAMEN), und die Regel soll nennen, was man findet.
            <li key={n}>{tf(`cup.regeln.${n}`, { filler: t('game.filler') })}</li>
          ))}
        </ol>
      </section>

      {(!ich.gast || ich.runden > 0) && stand.phase !== 'vorher' && <CupVerlauf stand={stand} />}

      {/* Die eigene Zeile, immer sichtbar (Tom: „die eigene Zeile immer sichtbar"). */}
      {!ich.gast && (
        <div className="cup-ich-huelle">
          <div className="cup-ich" role="status">
            <span className="cup-rang">{ich.platz ?? '–'}</span>
            <Portrait skin={me.avatar.skin ?? null} groesse={40} />
            <span className="cup-ich-text">
              <strong>{meine ? meine.name : me.displayName}</strong>
              <span>
                {ich.platz
                  ? `${tf('cup.dein.platz', { platz: ich.platz })} · ${tn('cup.runden', ich.runden)}`
                  : stand.phase === 'vorher'
                    ? t('cup.dein.vorher')
                    : stand.phase === 'laeuft'
                      ? t('cup.dein.losgehts')
                      : t('cup.vorbei')}
              </span>
            </span>
            <span className="cup-ich-zahlen">
              <Pokale n={ich.pokale} gross />
              {ich.heute > 0 && <small>{tf('cup.dein.heute', { n: zahl(ich.heute) })}</small>}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
