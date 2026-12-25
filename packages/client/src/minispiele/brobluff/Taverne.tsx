/**
 * BroBluff im neuen Look: die Pfahlbau-Taverne (Kartentisch-Baukasten).
 *
 * Gleiche Regeln, gleiche Zuege wie `Brett.tsx` — nur die Buehne ist neu:
 * Die Mitspieler stehen als Pinguin-Skin hinter der fernen Tischkante, vor
 * ihnen ihre verdeckten Karten und ein Holzschild mit Name und den drei
 * Halterungen ihres Stuhls. Wer zum dritten Mal danebenliegt, plumpst ins
 * Wasser (Rettungsring statt Karten). In der Mitte steht das Motiv der Runde
 * und die letzte Behauptung; beim Aufdecken liegen die Karten offen.
 *
 * Bilder: public/kartentisch/brobluff/ (docs/ASSETS-KARTENTISCH.md).
 */

import { useEffect, useState } from 'react';
import type { Aktion, Karte, Sicht } from '@brauweg/game-brobluff';

import { t } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';
import { KtEigenesBild, KtFigur, KtTisch } from '../../kartentisch/Kartentisch';
import { haltungVon, useSitzHaltungen, type SitzSignal } from '../../kartentisch/haltung';
import { mitFett } from '../../screens/ClanTeile';
import type { Figur } from '../../startseite/lobby';
import { slotFor } from '../../tisch';
import './taverne.css';

const ORDNER = '/kartentisch/brobluff';

function Motiv({ motiv, klasse = 'tv-motiv' }: { motiv: Karte['motiv'] | 'ruecken'; klasse?: string }): React.JSX.Element {
  return <img className={klasse} src={`${ORDNER}/motiv-${motiv}.webp`} alt="" draggable={false} />;
}

/** Eine offene Karte: Motiv gross, klein in der Ecke, Name unten. */
function TvKarte({ karte }: { karte: Karte }): React.JSX.Element {
  return (
    <span className={`tv-karte tv-karte--${karte.motiv}`}>
      <Motiv motiv={karte.motiv} klasse="tv-karte-ecke" />
      <Motiv motiv={karte.motiv} />
      <small>{t(`sammlung.brobluff.${karte.motiv}`)}</small>
    </span>
  );
}

function Rueckseite(): React.JSX.Element {
  return (
    <span className="tv-ruecken" aria-hidden="true">
      <Motiv motiv="ruecken" />
    </span>
  );
}

/** Die drei Halterungen eines Stuhls; gebrochene haengen schief. */
function Halter({ fehler }: { fehler: number }): React.JSX.Element {
  return (
    <span className="tv-halter" aria-label={tn('brobluff.halterungen', Math.max(0, 3 - fehler))}>
      {[0, 1, 2].map((i) => (
        <i key={i} className={i < 3 - fehler ? '' : 'is-gebrochen'} />
      ))}
    </span>
  );
}

export function Taverne({
  sicht: s,
  legal,
  name,
  onZug,
  verbunden = true,
  fehler,
  onNeu,
  figurVon,
  onHilfe,
}: {
  sicht: Sicht;
  legal: readonly Aktion[];
  name: (s: number) => string;
  onZug: (a: Aktion) => void;
  verbunden?: boolean;
  fehler?: string | null;
  onNeu?: () => void;
  figurVon: (sitz: number) => Figur;
  onHilfe: () => void;
}): React.JSX.Element {
  const [auswahl, setAuswahl] = useState<number[]>([]);
  const [gesendet, setGesendet] = useState(false);
  useEffect(() => {
    setAuswahl([]);
    setGesendet(false);
  }, [s.zug, s.meinSitz, fehler, verbunden]);

  const ich = s.meinSitz;
  const basis = ich ?? 0;
  const andere = Array.from({ length: s.sitze - 1 }, (_, i) => (basis + 1 + i) % s.sitze);
  const auf = s.aufdeckung;
  const zeigen = s.phase !== 'legen' && auf;
  const letzte = s.letzterZug;
  const motiv = t(`sammlung.brobluff.${s.motiv}`);
  const aktiv = ich !== null && s.amZug === ich && s.phase === 'legen';
  const legen = legal.find(
    (a) => a.type === 'legen' && a.karten.length === auswahl.length && a.karten.every((id) => auswahl.includes(id)),
  );
  const darfLegen = legal.some((a) => a.type === 'legen');
  const darfBluff = legal.some((a) => a.type === 'bluff');
  const senden = (a: Aktion): void => {
    if (gesendet || !verbunden) return;
    setGesendet(true);
    onZug(a);
  };
  const raus = (sitz: number): boolean => (s.fehler[sitz] ?? 0) >= 3;

  // Haltungen: Daumen bei einer Behauptung, Lachen fuer den, der beim
  // Aufdecken recht behielt, Jubel fuer den Sieger.
  const signale = new Map<number, SitzSignal>();
  for (let sitz = 0; sitz < s.sitze; sitz++) {
    const gewinntAufdeckung =
      !!auf && (auf.spieler === sitz || auf.zweifler === sitz) && auf.bestraft !== sitz && s.phase !== 'legen';
    signale.set(sitz, {
      ansagen: letzte?.sitz === sitz ? s.zug : 0,
      stiche: gewinntAufdeckung ? auf.nummer : 0,
      zuruf: null,
      sieger: s.sieger === sitz,
    });
  }
  const haltungen = useSitzHaltungen(signale);

  // codex-Pruefung: „Du bist dran" als eigene Zeile, darunter was zu tun ist.
  let hinweis: React.ReactNode;
  if (!verbunden) hinweis = t('tisch.verbindung.stellt');
  else if (s.phase === 'aufdecken') hinweis = t('brobluff.folgt');
  else if (aktiv)
    hinweis = (
      <>
        <b>{t('brobluff.dran.du')}</b>
        <span>
          {t(
            darfLegen
              ? letzte
                ? 'brobluff.dran.glauben'
                : 'brobluff.dran.beginnen'
              : 'brobluff.dran.letzter',
          )}
        </span>
      </>
    );
  else hinweis = s.amZug !== null ? tf('brobluff.dran.andere', { name: name(s.amZug) }) : '';

  return (
    <div className="tv">
      <div className="tv-zeile">
        <span>{tf('brobluff.austeilung', { n: s.runde })}</span>
        <button type="button" onClick={onHilfe}>
          {t('brobluff.sogehts')}
        </button>
      </div>

      <div className={`doko-felt seats-${s.sitze} tv-felt`}>
        <KtTisch spiel="brobluff" szene="stube" filz={`${ORDNER}/filz.webp`} />
        {andere.map((sitz) => {
          const h = haltungVon(haltungen, sitz);
          return (
            <KtFigur
              key={`fig-${sitz}`}
              slot={slotFor(sitz, basis, s.sitze)}
              figur={figurVon(sitz)}
              haltung={h.haltung}
              anlass={h.anlass}
              zustand={{
                aktiv: s.amZug === sitz && s.phase === 'legen',
                partei: null,
                weg: raus(sitz),
                sieger: s.sieger === sitz,
              }}
            />
          );
        })}
        {andere.map((sitz) => {
          const slot = slotFor(sitz, basis, s.sitze);
          const amZug = s.amZug === sitz && s.phase === 'legen';
          const behauptet = s.phase === 'legen' && letzte?.sitz === sitz;
          const bestraft = !!zeigen && auf.bestraft === sitz;
          return (
            <div
              key={sitz}
              className={`kt-platz kt-at-${slot} tv-platz${amZug ? ' is-aktiv' : ''}${raus(sitz) ? ' is-weg is-nass' : ''}${
                bestraft ? ' is-bestraft' : ''
              }`}
            >
              {raus(sitz) ? (
                <img className="tv-ring" src={`${ORDNER}/rettungsring.webp`} alt="" draggable={false} />
              ) : (
                <span className="tv-faecher" aria-hidden="true">
                  {Array.from({ length: s.handAnzahl[sitz] ?? 0 }, (_, i) => (
                    <span key={i} style={{ transform: `rotate(${(i - ((s.handAnzahl[sitz] ?? 1) - 1) / 2) * 10}deg)` }}>
                      <Rueckseite />
                    </span>
                  ))}
                  {(s.handAnzahl[sitz] ?? 0) > 0 && <b className="kt-faecher-zahl tv-faecher-zahl">{s.handAnzahl[sitz]}</b>}
                </span>
              )}
              <div className="kt-schild">
                <span className="kt-schild-name">{name(sitz)}</span>
                <span className="kt-schild-zeile">
                  <Halter fehler={s.fehler[sitz] ?? 0} />
                  {raus(sitz) && <b className="tv-zahl">{t('brobluff.imWasser')}</b>}
                </span>
              </div>
              {amZug && (
                <span className="kt-schild-marken">
                  <em className="kt-amzug">{t('tisch.amZug')}</em>
                </span>
              )}
              {behauptet && (
                <span className="doko-blase kt-blase tv-blase" key={s.zug}>
                  {letzte.anzahl} × {motiv}!
                </span>
              )}
            </div>
          );
        })}

        <div className="tv-mitte">
          {zeigen ? (
            <section className={`tv-aufdeckung${auf.gelogen ? ' is-bluff' : ''}`} key={auf.nummer} aria-live="polite">
              <span className="tv-kicker">{t(auf.gelogen ? 'brobluff.erwischt' : 'brobluff.wahrheit')}</span>
              <div className="tv-aufkarten">
                {auf.karten.map((k, i) => (
                  <span key={k.id} className="tv-aufkarte" style={{ animationDelay: `${i * 120}ms` }}>
                    <TvKarte karte={k} />
                  </span>
                ))}
              </div>
              {/* Die Folge als eigene, gleich grosse Zeile (codex-Pruefung). */}
              <p className="tv-folge">
                {mitFett(
                  tf(`brobluff.${raus(auf.bestraft) ? 'raus' : 'verlust'}.${auf.bestraft === ich ? 'du' : 'andere'}`, {
                    name: name(auf.bestraft),
                    n: 3 - (s.fehler[auf.bestraft] ?? 0),
                  }),
                  'b',
                )}
              </p>
            </section>
          ) : (
            <>
              <div className="tv-trumpf">
                <span>{t('brobluff.zaehlt')}</span>
                <Motiv motiv={s.motiv} />
                <b>{motiv}</b>
              </div>
              {letzte && s.phase === 'legen' ? (
                <div className="tv-behauptung" key={s.zug}>
                  <span className="tv-stapel" data-von={letzte.sitz === basis ? 'bottom' : slotFor(letzte.sitz, basis, s.sitze)} aria-label={tn('brobluff.verdeckt', letzte.anzahl)}>
                    {Array.from({ length: letzte.anzahl }, (_, i) => (
                      <span key={i} style={{ animationDelay: `${i * 70}ms`, transform: `rotate(${(i - (letzte.anzahl - 1) / 2) * 12}deg)` }}>
                        <Rueckseite />
                      </span>
                    ))}
                  </span>
                  <p>
                    {mitFett(
                      letzte.sitz === ich ? t('brobluff.behauptet.du') : tf('brobluff.behauptet.andere', { name: name(letzte.sitz) }),
                      'b',
                    )}
                    <br />
                    {letzte.anzahl} × {motiv}
                  </p>
                </div>
              ) : (
                <p className="tv-leer">{s.phase === 'legen' ? t('brobluff.ersteBehauptung') : ''}</p>
              )}
            </>
          )}
        </div>
      </div>

      {s.phase === 'ende' && s.sieger !== null ? (
        <section className="tv-ende" role="status">
          <KtEigenesBild figur={figurVon(s.sieger)} aktiv />
          <h2>
            {s.sieger === ich ? t('brobluff.sieg.du') : tf('brobluff.sieg.andere', { name: name(s.sieger) })}
          </h2>
          <p>{t('brobluff.sieg.text')}</p>
          {onNeu && (
            <button type="button" className="tv-haupt" onClick={onNeu}>
              {t('brobluff.neuePartie')}
            </button>
          )}
        </section>
      ) : (
        <div className="tv-unten">
          <div className={`doko-me tv-ich${aktiv ? ' is-aktiv' : ''}`}>
            {ich !== null && <KtEigenesBild figur={figurVon(ich)} aktiv={aktiv} />}
            {ich !== null && (
              <span className="tv-ich-text">
                <b>{name(ich)}</b>
                <span>
                  <Halter fehler={s.fehler[ich] ?? 0} />
                  {raus(ich) ? ` ${t('brobluff.imWasser')}` : ''}
                </span>
              </span>
            )}
            <p className={`tv-hinweis${aktiv ? ' is-dran' : ''}`} aria-live="polite">
              {hinweis}
            </p>
          </div>
          {/* Auch beim Aufdecken stehen: sonst sprang der Tisch jedes Mal um die Hand. */}
          {
            <div className="tv-hand" aria-label={t('brobluff.hand')}>
              {s.hand.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  aria-label={tf('brobluff.handkarte', { motiv: t(`sammlung.brobluff.${k.motiv}`), n: k.id + 1 })}
                  aria-pressed={auswahl.includes(k.id)}
                  disabled={
                    s.phase !== 'legen' ||
                    !darfLegen ||
                    !verbunden ||
                    gesendet ||
                    (auswahl.length === 3 && !auswahl.includes(k.id))
                  }
                  className={`tv-handkarte${auswahl.includes(k.id) ? ' is-gewaehlt' : ''}`}
                  onClick={() => setAuswahl((a) => (a.includes(k.id) ? a.filter((id) => id !== k.id) : [...a, k.id]))}
                >
                  <TvKarte karte={k} />
                </button>
              ))}
              {ich === null && <p className="tv-leer">{t('brobluff.zuschauer')}</p>}
              {ich !== null && s.hand.length === 0 && (
                <p className="tv-leer">
                  {t(raus(ich) ? 'brobluff.raus.hinweis' : 'brobluff.leer.hinweis')}
                </p>
              )}
            </div>
          }
          <div className="tv-aktionen">
            {darfBluff && (
              <button type="button" className="tv-bluff" disabled={gesendet || !verbunden} onClick={() => senden({ type: 'bluff' })}>
                {t('brobluff.bluff')}
              </button>
            )}
            {darfLegen && (
              <button
                type="button"
                className="tv-haupt"
                disabled={!legen || gesendet || !verbunden}
                onClick={() => legen && senden(legen)}
              >
                {auswahl.length ? tn('brobluff.legen', auswahl.length, { motiv }) : t('brobluff.auswaehlen')}
              </button>
            )}
          </div>
        </div>
      )}
      {fehler && (
        <p className="bf-fehler tv-fehler" role="alert">
          {fehler}
        </p>
      )}
    </div>
  );
}
