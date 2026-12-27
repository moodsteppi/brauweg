import { useCallback, useEffect, useState } from 'react';
import { api, type Me } from '../api';
import { t, zahl } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { CupPokal } from '../cup/CupPokal';
import { CUP_START_MS, type CupStand, type CupZeile } from '../cup/sicht';
import { figurVonSkin } from '../spind/skin';
import { portraitVon } from '../startseite/lobby';
import { bannerFuer } from './StartNeu';
import { Fehler, Laedt, Leer } from './Zustand';
import './cup.css';

/**
 * Reiter „Cup": der Neujahrscup vom 1. bis 7.1.2027 (Tom, 27.12.2026;
 * verschoben vom 24.–31.12., weil er zum 24.12. nicht in der Produktion war).
 *
 * Gezeigt wird nur, was der Server liefert (`GET /api/cup`, src/cup-dienst.ts):
 * heute zählende Runden, Rangliste, eigener Platz, Platz je Spiel, Boost-Plan. Die Pokal-Formel
 * steht allein im Server (src/cup.ts); hier stehen nur ihre Worte.
 *
 * Gestaltung nach DESIGN.md („Nachtblau & Gold"), weihnachtlich über eigene
 * Zeichnungen (Pokal mit Stechpalme, Schnee, Girlande) statt Emojis. Die
 * eigene Zeile klebt unten, damit man sich nie suchen muss. Der Schmuck
 * stammt noch vom Weihnachtsturnier und ist beim Verschieben geblieben.
 */

function datum(tag: string): string {
  const [j, m, d] = tag.split('-').map(Number) as [number, number, number];
  const wt = new Date(Date.UTC(j, m - 1, d)).getUTCDay();
  return tf('cup.datum', { wt: t(`cup.tag.${wt}`), d, m });
}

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
      <CupPokal groesse={gross ? 22 : 16} />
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
function Kopf({ stand }: { stand: CupStand | null }): React.JSX.Element {
  const tagNr = stand ? stand.plan.findIndex((p) => p.tag === stand.heute) + 1 : 0;
  const rest = stand ? stand.plan.length - tagNr : 0;
  const countdown = useCountdown(CUP_START_MS, stand?.phase === 'vorher' && !stand.probeTag);
  return (
    <header className="cup-kopf">
      <div className="cup-schnee" aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.9) % 7}s`, animationDuration: `${7 + (i % 5)}s` }} />
        ))}
      </div>
      <svg className="cup-girlande" viewBox="0 0 390 28" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 4 Q 49 26 98 6 T 195 6 T 292 6 T 390 4" fill="none" stroke="#2e8b57" strokeWidth="6" strokeLinecap="round" />
        <path d="M0 4 Q 49 26 98 6 T 195 6 T 292 6 T 390 4" fill="none" stroke="#14532d" strokeWidth="2" strokeDasharray="2 7" />
        {[40, 98, 150, 195, 245, 292, 345].map((x, i) => (
          <circle key={x} cx={x} cy={i % 2 ? 7 : 14} r="4" fill={i % 3 === 0 ? '#f5c02e' : '#d94b55'} stroke="#3b0a0a" strokeWidth="1" />
        ))}
      </svg>
      <div className="cup-held">
        <CupPokal groesse={72} className="cup-held-pokal" />
        <div>
          <h1 className="cup-titel">{t('cup.titel')}</h1>
          <p className="cup-unterzeile">{t('cup.unterzeile')}</p>
        </div>
      </div>
      {stand && <div className="cup-status">
        {stand.phase === 'vorher' && (
          <>
            <span className="cup-oberzeile">{t('cup.phase.vorher')}</span>
            <strong className="cup-uhr">{countdown}</strong>
          </>
        )}
        {stand.phase === 'laeuft' && (
          <>
            <span className="cup-oberzeile">{tf('cup.phase.laeuft', { tag: tagNr, von: stand.plan.length })}</span>
            <strong className="cup-uhr">{rest > 0 ? tn('cup.phase.restTage', rest) : t('cup.phase.letzterTag')}</strong>
          </>
        )}
        {(stand.phase === 'vorbei' || stand.phase === 'aus') && (
          <strong className="cup-uhr">{t('cup.phase.vorbei')}</strong>
        )}
      </div>}
      {stand?.probeTag && <p className="cup-probe">{tf('cup.probe', { tag: datum(stand.probeTag) })}</p>}
    </header>
  );
}

/**
 * Was heute zählt: je gespieltem Spiel so viele Plätze, wie Runden gewertet
 * werden. Leere Plätze bleiben sichtbar — daran sieht man, wo noch Pokale
 * zu holen sind. Auswahl und Summen kommen fertig vom Server.
 */
function Heute({ stand, onPick }: { stand: CupStand; onPick: (gameId: string) => void }): React.JSX.Element {
  const max = stand.rundenJeSpiel;
  return (
    <section className="cup-abschnitt cup-heute">
      <h2 className="cup-h2">{t('cup.heute.titel')}</h2>
      {stand.ich.heuteSpiele.length === 0 ? (
        <Leer text={t('cup.heute.leer')} />
      ) : (
        <ul className="cup-heute-liste">
          {stand.ich.heuteSpiele.map((sp) => (
            <li key={sp.spiel} className="cup-karte cup-heute-spiel">
              <button type="button" className="cup-heute-kopf" onClick={() => onPick(sp.spiel)}>
                <span className="cup-heute-name">{t(`game.${sp.spiel}`)}</span>
                <span className="cup-heute-summe">
                  <Pokale n={sp.pokale} />
                </span>
              </button>
              <ol className="cup-heute-plaetze">
                {Array.from({ length: max }, (_, i) => {
                  const r = sp.runden[i];
                  return (
                    <li key={i} className={`cup-heute-platz${r ? '' : ' is-leer'}`}>
                      {r ? zahl(r.pokale) : '–'}
                    </li>
                  );
                })}
              </ol>
              <span className="cup-leise cup-heute-stand">
                {tf('cup.heute.gezaehlt', { n: sp.runden.length, von: max })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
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
            {i === 1 && <CupPokal groesse={34} className="cup-krone" />}
            <Portrait skin={z.skin} groesse={i === 1 ? 76 : 60} />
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

  const laden = useCallback(() => {
    setFehler(false);
    void (ladenVon ?? api.cup)()
      .then(setStand)
      .catch(() => setFehler(true));
  }, [ladenVon]);

  useEffect(() => {
    if (aktiv) laden();
  }, [aktiv, laden]);

  if (!stand) {
    return (
      <div className="cup">
        <Kopf stand={null} />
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
      <Kopf stand={stand} />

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
            {boostTag.boosts.map((b) => {
              // Nur am laufenden Tag: Vor dem Start stehen hier die Boosts von morgen.
              const meins = stand.phase === 'laeuft' ? stand.cupSpiele.find((s) => s.spiel === b.spiel) : undefined;
              return (
              <button type="button" key={b.spiel} className={`cup-boost${b.faktor >= 2 ? ' is-doppelt' : ''}`} onClick={() => onPick(b.spiel)}>
                <img src={bannerFuer(b.spiel)} alt="" draggable={false} />
                <span className="cup-boost-faktor">{tf('cup.boost.faktor', { f: zahl(b.faktor) })}</span>
                <span className="cup-boost-name">{t(`game.${b.spiel}`)}</span>
                {meins && <span className="cup-boost-stand">{tf('cup.heute.kurz', { n: meins.runden, von: stand.rundenJeSpiel })}</span>}
                <span className="cup-boost-los">{t('cup.boost.spielen')}</span>
              </button>
              );
            })}
          </div>
        </section>
      )}

      {stand.phase === 'laeuft' && <Heute stand={stand} onPick={onPick} />}

      <section className="cup-abschnitt">
        <div className="cup-h2-zeile">
          <h2 className="cup-h2">{t('cup.rangliste.titel')}</h2>
          {stand.teilnehmer > 0 && <span className="cup-leise">{tn('cup.rangliste.teilnehmer', stand.teilnehmer)}</span>}
        </div>
        {stand.rangliste.length === 0 ? (
          <Leer text={stand.phase === 'vorher' ? t('cup.rangliste.leerVorher') : t('cup.rangliste.leer')} />
        ) : (
          <>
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

      {!ich.gast && (
        <section className="cup-abschnitt">
          <h2 className="cup-h2">{t('cup.spiele.titel')}</h2>
          {ich.spiele.length === 0 ? (
            <Leer text={t('cup.spiele.leer')} />
          ) : (
            <ul className="cup-spiele">
              {ich.spiele.map((sp) => (
                <li key={sp.spiel} className={`cup-spiel${sp.platz <= 3 ? ' is-vorn' : ''}`}>
                  <img src={bannerFuer(sp.spiel)} alt="" draggable={false} />
                  <span className="cup-spiel-text">
                    <strong>{t(`game.${sp.spiel}`)}</strong>
                    <span>{tf('cup.spiele.platz', { platz: sp.platz, von: sp.von })}</span>
                  </span>
                  <Pokale n={sp.pokale} />
                </li>
              ))}
            </ul>
          )}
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
                  {datum(p.tag)}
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
        <h2 className="cup-h2">{t('cup.regeln.titel')}</h2>
        <ol className="cup-karte cup-regeln">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <li key={n}>{t(`cup.regeln.${n}`)}</li>
          ))}
        </ol>
      </section>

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
                    : t('cup.dein.losgehts')}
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
