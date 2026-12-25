/**
 * Das Spielfeld von DreckBro: Gegner oben, Stapel in der Mitte, die eigenen
 * Pinguine und die Hand unten.
 *
 * Ohne Server-Anbindung, damit die Probeseite (/probe/dreckbro) es mit
 * festen Staenden zeigen kann. Was spielbar ist, kommt allein aus `zuege`
 * (= `legalActions`); hier wird nur angetippt und zurueckgeschickt.
 */

import { useEffect, useRef, useState } from 'react';

import { KtEigenesBild } from '../../kartentisch/Kartentisch';
import { t } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';
import type { Figur } from '../../startseite/lobby';
import { angebotFuer, spielbar, zugFuer } from './auswahl';
import { KartenMotiv, KartenRuecken, PinguinBild } from './Bilder';
import './bucht.css';
import stil from './DreckBro.module.css';
import type { DreckBroSicht, DreckBroZug, KartenArt, LetzterZug, Pinguin, Ziel } from './sicht';

type Sorte = 'dreck' | 'angriff' | 'schutz';

/** Name und Text sind Getter: Als feste Zeichenketten froere die Sprache beim Laden ein. */
const eintrag = (art: KartenArt, sorte: Sorte) => ({
  sorte,
  get name(): string {
    return t(`dreckbro.karte.${art}`);
  },
  get text(): string {
    return t(`dreckbro.karte.${art}.text`);
  },
});

export const KARTE: Record<KartenArt, { readonly name: string; readonly text: string; sorte: Sorte }> = {
  pfuetze: eintrag('pfuetze', 'dreck'),
  schlammrutsche: eintrag('schlammrutsche', 'dreck'),
  schneeball: eintrag('schneeball', 'angriff'),
  eisregen: eintrag('eisregen', 'angriff'),
  iglu: eintrag('iglu', 'schutz'),
  iglutuer: eintrag('iglutuer', 'schutz'),
  eisblitz: eintrag('eisblitz', 'angriff'),
  ableiter: eintrag('ableiter', 'schutz'),
  tauwetter: eintrag('tauwetter', 'angriff'),
  robbenklau: eintrag('robbenklau', 'angriff'),
};

const STUFEN = ['blitzblank', 'fleckig', 'dreckbro'] as const;

/** Wie dreckig ein Pinguin ist, als Wort. */
function stufe(dreck: number): string {
  const wort = STUFEN[dreck];
  return wort ? t(`dreckbro.stufe.${wort}`) : String(dreck);
}

/** Ein Pinguin fuer Vorleser: wessen, wie dreckig, womit geschuetzt. */
function ansage(p: Pinguin, nummer: number, wer: string): string {
  const teile = [tf('dreckbro.brett.pinguin', { n: nummer, name: wer, stufe: stufe(p.dreck) })];
  if (p.tuer) teile.push(t('dreckbro.brett.imIgluZu'));
  else if (p.iglu) teile.push(t('dreckbro.brett.imIglu'));
  if (p.ableiter) teile.push(t('dreckbro.brett.mitAbleiter'));
  return teile.join(', ');
}

/** Ein Satz zum letzten Zug, fuer die Mitte des Tisches. */
export function zugText(zug: LetzterZug | null, name: (sitz: number) => string): string {
  if (!zug) return t('dreckbro.zug.start');
  const wer = name(zug.sitz);
  if (zug.art === 'abwerfen') {
    return zug.abgeworfen
      ? tf('dreckbro.zug.abgeworfen', { name: wer, karte: KARTE[zug.abgeworfen].name })
      : tf('dreckbro.zug.abgeworfenOhne', { name: wer });
  }
  if (zug.art === 'robbenklau' && zug.ziel) return tf('dreckbro.zug.robbe', { name: wer, ziel: name(zug.ziel.sitz) });
  const karte = KARTE[zug.art].name;
  if (zug.ziel) return tf('dreckbro.zug.aufZiel', { name: wer, karte, ziel: name(zug.ziel.sitz) });
  return tf('dreckbro.zug.gespielt', { name: wer, karte });
}

export function KarteAnsicht({
  art,
  klein = false,
}: {
  art: KartenArt;
  klein?: boolean;
}): React.JSX.Element {
  const k = KARTE[art];
  return (
    <span
      className={`${stil.karte} ${stil[`sorte_${k.sorte}`] ?? ''}${klein ? ` ${stil.karteKlein}` : ''} db-karte db-sorte-${k.sorte}${klein ? ' is-klein' : ''}`}
    >
      <span className={`${stil.karteName} db-karte-name`}>{k.name}</span>
      <span className={`${stil.karteMotiv} db-karte-motiv`}>
        <KartenMotiv art={art} />
      </span>
      {!klein && <span className={`${stil.karteText} db-karte-text`}>{k.text}</span>}
    </span>
  );
}

const gleich = (a: Ziel | null, sitz: number, pinguin: number): boolean =>
  a !== null && a.sitz === sitz && a.pinguin === pinguin;

/**
 * Neuer Tisch: ein Spielpinguin, der sichtbar reagiert. Wird er dreckiger,
 * spritzt Schlamm; wird er sauberer, staubt Schnee; bekommt er ein Iglu,
 * waechst der Bogen hoch. Verglichen wird mit dem letzten Stand dieses
 * Pinguins — beim ersten Zeichnen passiert nichts.
 */
function DreckFigur({ dreck, iglu, tuer, ableiter }: { dreck: number; iglu: boolean; tuer?: boolean; ableiter?: boolean }): React.JSX.Element {
  const vorher = useRef<{ dreck: number; iglu: boolean } | null>(null);
  const [anlass, setAnlass] = useState<{ art: 'platsch' | 'schnee' | 'iglu' | null; nr: number }>({
    art: null,
    nr: 0,
  });
  useEffect(() => {
    const v = vorher.current;
    vorher.current = { dreck, iglu };
    if (!v) return;
    const art = dreck > v.dreck ? 'platsch' : dreck < v.dreck ? 'schnee' : iglu && !v.iglu ? 'iglu' : null;
    if (art) setAnlass((a) => ({ art, nr: a.nr + 1 }));
  }, [dreck, iglu]);
  return (
    <span className="db-wackel" key={anlass.nr} data-anlass={anlass.art ?? undefined}>
      <PinguinBild dreck={dreck} iglu={iglu} tuer={tuer} ableiter={ableiter} />
      {anlass.art === 'platsch' && <span className="db-spritzer" aria-hidden="true" />}
      {anlass.art === 'schnee' && <span className="db-schneestaub" aria-hidden="true" />}
    </span>
  );
}

export function Brett({
  sicht,
  zuege,
  name,
  onZug,
  neu = false,
  figurVon,
}: {
  sicht: DreckBroSicht;
  zuege: readonly DreckBroZug[];
  /** Anzeigename eines Sitzes. */
  name: (sitz: number) => string;
  onZug: (zug: DreckBroZug) => void;
  /** Neuer Tisch (`kartentischNeu`): die Schlammbucht mit Eisschollen. */
  neu?: boolean;
  /** Neuer Tisch: der Skin-Pinguin des Spielers am Namensschild. */
  figurVon?: (sitz: number) => Figur;
}): React.JSX.Element {
  const [karte, setKarte] = useState<number | null>(null);
  const [eigen, setEigen] = useState<number | null>(null);

  // Nach jedem Zug neu waehlen — am Schluessel, nicht an der Sicht (CLAUDE.md).
  useEffect(() => {
    setKarte(null);
    setEigen(null);
  }, [sicht.zuege]);

  const ich = sicht.meinSitz;
  const dran = ich !== null && sicht.amZug === ich && !sicht.ende;
  const angebot = karte !== null ? angebotFuer(zuege, karte, eigen) : null;

  const andere: number[] = [];
  for (let i = 1; i < sicht.sitze; i++) andere.push(((ich ?? -1) + i + sicht.sitze) % sicht.sitze);
  if (ich === null) andere.unshift(sicht.sitze - 1);

  const tippeEigen = (index: number): void => {
    if (karte === null || !angebot || !angebot.eigen.includes(index)) return;
    if (angebot.zweiZiele) {
      setEigen(index);
      return;
    }
    const zug = zugFuer(zuege, karte, index, null);
    if (zug) onZug(zug);
  };

  const tippeFremd = (ziel: Ziel): void => {
    if (karte === null || !angebot || !angebot.fremd.some((f) => gleich(f, ziel.sitz, ziel.pinguin))) return;
    const zug = zugFuer(zuege, karte, angebot.zweiZiele ? eigen : null, ziel);
    if (zug) onZug(zug);
  };

  const reihe = (sitz: number, gross: boolean): React.JSX.Element => {
    const pinguine = sicht.pinguine[sitz] ?? [];
    if (neu) {
      return (
        <div className={`db-reihe${gross ? ' is-gross' : ''}`}>
          {pinguine.map((p, i) => {
            const istEigen = sitz === ich;
            const waehlbar =
              !!angebot &&
              (istEigen
                ? angebot.eigen.includes(i) && (!angebot.zweiZiele || eigen === null)
                : angebot.fremd.some((f) => gleich(f, sitz, i)));
            const gewaehlt = istEigen && eigen === i;
            return (
              <button
                key={i}
                type="button"
                className={`db-pinguin${waehlbar ? ' is-waehlbar' : ''}${gewaehlt ? ' is-gewaehlt' : ''}`}
                data-dreck={p.dreck}
                disabled={!waehlbar}
                onClick={() => (istEigen ? tippeEigen(i) : tippeFremd({ sitz, pinguin: i }))}
                aria-label={ansage(p, i + 1, name(sitz))}
              >
                <DreckFigur dreck={p.dreck} iglu={p.iglu} tuer={p.tuer} ableiter={p.ableiter} />
                <span className="db-stufe">{stufe(p.dreck)}</span>
                {/* Das Iglu bekommt zusaetzlich eine Marke am Pinguin: Der Bogen
                    allein lag bei drei Pinguinen auf einer Scholle auch hinter
                    dem Nachbarn. */}
                {p.iglu && (
                  <img className="db-iglumarke" src={`/kartentisch/dreckbro/karte-${p.ableiter ? 'ableiter' : 'iglu'}.webp`} alt="" draggable={false} />
                )}
              </button>
            );
          })}
        </div>
      );
    }
    return (
      <div className={`${stil.pinguine}${gross ? ` ${stil.pinguineGross}` : ''}`}>
        {pinguine.map((p, i) => {
          const istEigen = sitz === ich;
          const waehlbar =
            !!angebot && (istEigen ? angebot.eigen.includes(i) && (!angebot.zweiZiele || eigen === null) : angebot.fremd.some((f) => gleich(f, sitz, i)));
          const gewaehlt = istEigen && eigen === i;
          return (
            <button
              key={i}
              type="button"
              className={`${stil.pinguin}${waehlbar ? ` ${stil.waehlbar}` : ''}${gewaehlt ? ` ${stil.gewaehlt}` : ''}${p.dreck >= 2 ? ` ${stil.voll}` : ''}`}
              disabled={!waehlbar}
              onClick={() => (istEigen ? tippeEigen(i) : tippeFremd({ sitz, pinguin: i }))}
              aria-label={ansage(p, i + 1, name(sitz))}
            >
              <PinguinBild dreck={p.dreck} iglu={p.iglu} tuer={p.tuer} ableiter={p.ableiter} />
              <span className={stil.stufe}>{stufe(p.dreck)}</span>
            </button>
          );
        })}
      </div>
    );
  };

  let hinweis: string;
  if (sicht.ende) hinweis = '';
  else if (!dran) hinweis = sicht.amZug !== null ? tf('dreckbro.hinweis.anderer', { name: name(sicht.amZug) }) : '';
  else if (karte === null) hinweis = t('dreckbro.hinweis.waehlen');
  else if (angebot?.ohneZiel) hinweis = t('dreckbro.hinweis.ohneZiel');
  else if (angebot?.zweiZiele && eigen === null && angebot.eigen.length > 0) hinweis = t('dreckbro.hinweis.hergeben');
  else if (angebot?.zweiZiele && eigen !== null) hinweis = t('dreckbro.hinweis.klauen');
  else if (angebot && angebot.eigen.length > 0) hinweis = t('dreckbro.hinweis.eigen');
  else if (angebot && angebot.fremd.length > 0) hinweis = t('dreckbro.hinweis.fremd');
  else hinweis = t('dreckbro.hinweis.passtNicht');

  const platzText = (sitz: number) => {
    const rang = sicht.imZiel?.indexOf(sitz) ?? -1;
    return rang < 0 ? '' : `${tf('dreckbro.brett.platzSicher', { n: rang + 1 })} · `;
  };
  if (ich !== null && platzText(ich) && !sicht.ende) hinweis = platzText(ich) + t('dreckbro.hinweis.zuschauen');
  if (neu) {
    const voll = (sitz: number): number => (sicht.pinguine[sitz] ?? []).filter((p) => p.dreck >= 2).length;
    /* codex-Pruefung: „Bot 4 spielt Pfuetze" liess offen, was daraus wurde.
       Der Stand steht in der Sicht — hier nur abgelesen, keine Regel. */
    let folge: string | null = null;
    const z = sicht.letzterZug;
    if (z && z.art !== 'abwerfen') {
      const wer = z.ziel ?? (z.eigen !== undefined ? { sitz: z.sitz, pinguin: z.eigen } : null);
      const p = wer ? sicht.pinguine[wer.sitz]?.[wer.pinguin] : undefined;
      if (wer && p && z.art !== 'robbenklau') {
        folge =
          z.art === 'iglutuer' ? tf('dreckbro.folge.tuer', { n: wer.pinguin + 1 }) : z.art === 'ableiter' ? t('dreckbro.folge.ableiter') : z.art === 'iglu'
            ? tf('dreckbro.folge.iglu', { n: wer.pinguin + 1 })
            : (z.art === 'tauwetter' || z.art === 'eisblitz')
              ? tf('dreckbro.folge.ohneIglu', { n: wer.pinguin + 1 })
              : tf('dreckbro.folge.stufe', { n: wer.pinguin + 1, stufe: stufe(p.dreck) });
      }
    }
    return (
      <div
        className={`db-brett${angebot ? ' is-zielwahl' : ''}${sicht.ende ? ' is-ende' : ''}`}
        data-gegner={andere.length}
      >
        <div className="db-gegner">
          {andere.map((sitz) => {
            const amZug = sicht.amZug === sitz && !sicht.ende;
            return (
              <section
                key={sitz}
                className={`db-platz${amZug ? ' is-dran' : ''}${sicht.ende?.sieger === sitz ? ' is-sieger' : ''}`}
              >
                <div className="db-schild">
                  {figurVon && <KtEigenesBild figur={figurVon(sitz)} aktiv={amZug} klein />}
                  <span className="db-schild-text">
                    <b>{name(sitz)}</b>
                    <span>
                      {platzText(sitz)}{amZug ? `${t('dreckbro.brett.amZug')} · ` : ''}
                      {tn('dreckbro.brett.karten', sicht.handAnzahl[sitz] ?? 0)} · {tf('dreckbro.brett.voll', { n: voll(sitz) })}
                    </span>
                  </span>
                </div>
                <div className="db-scholle">{reihe(sitz, false)}</div>
              </section>
            );
          })}
        </div>

        <div className="db-mitte">
          <span className="db-stapel" aria-label={tn('dreckbro.brett.stapel', sicht.stapel)}>
            <span className="db-ruecken">
              <KartenRuecken />
            </span>
            <b>{sicht.stapel}</b>
          </span>
          <span className="db-ablage">
            {sicht.ablage ? (
              <KarteAnsicht art={sicht.ablage} klein key={`${sicht.zuege}-${sicht.ablage}`} />
            ) : (
              <span className="db-ablage-leer">{t('dreckbro.brett.ablage')}</span>
            )}
          </span>
          <p className="db-letzter" role="status">
            {zugText(sicht.letzterZug, name)}
            {folge && <b className="db-folge"> {folge}</b>}
          </p>
        </div>

        {ich !== null && (
          <section
            className={`db-meine${dran ? ' is-dran' : ''}${sicht.ende && sicht.ende.sieger === ich ? ' is-sieger' : ''}`}
          >
            <div className="db-scholle is-gross">{reihe(ich, true)}</div>
            <div className="db-schild is-ich">
              {figurVon && <KtEigenesBild figur={figurVon(ich)} aktiv={dran} klein />}
              <span className="db-schild-text">
                <b>{name(ich)}</b>
                <span>{platzText(ich)}{tf('dreckbro.brett.voll', { n: voll(ich) })}</span>
              </span>
            </div>
          </section>
        )}

        {ich !== null && (
          <div className="db-unten">
            <p className={`db-hinweis${dran ? ' is-dran' : ''}`}>{hinweis}</p>
            <div className={`db-hand${dran ? '' : ' is-gesperrt'}`}>
              {sicht.hand.map((k) => {
                const geht = spielbar(zuege, k.id);
                return (
                  <button
                    key={k.id}
                    type="button"
                    className={`db-handkarte${karte === k.id ? ' is-gewaehlt' : ''}${dran && !geht ? ' is-matt' : ''}`}
                    disabled={!dran}
                    onClick={() => {
                      setKarte(karte === k.id ? null : k.id);
                      setEigen(null);
                    }}
                  >
                    <KarteAnsicht art={k.art} />
                  </button>
                );
              })}
            </div>
            <div className="db-knoepfe db-zugleiste">
              {angebot?.ohneZiel && (
                <button type="button" className="hb-kn is-gold" onClick={() => onZug(angebot.ohneZiel!)}>
                  {t('dreckbro.brett.ausspielen')}
                </button>
              )}
              {angebot?.abwerfen && (
                <button type="button" className="hb-kn" onClick={() => onZug(angebot.abwerfen!)}>
                  {t('dreckbro.brett.abwerfen')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={stil.brett}>
      <div className={stil.gegner}>
        {andere.map((sitz) => (
          <div key={sitz} className={`${stil.gegnerZeile}${sicht.amZug === sitz && !sicht.ende ? ` ${stil.dran}` : ''}`}>
            <div className={stil.gegnerKopf}>
              <strong>{name(sitz)}</strong>
              <span>{platzText(sitz)}{tn('dreckbro.brett.karten', sicht.handAnzahl[sitz] ?? 0)}</span>
            </div>
            {reihe(sitz, false)}
          </div>
        ))}
      </div>

      <div className={stil.mitteFeld}>
        <span className={stil.stapel} aria-label={tn('dreckbro.brett.stapel', sicht.stapel)}>
          <span className={stil.ruecken}>
            <KartenRuecken />
          </span>
          <b>{sicht.stapel}</b>
        </span>
        {sicht.ablage ? <KarteAnsicht art={sicht.ablage} klein /> : <span className={stil.ablageLeer}>{t('dreckbro.brett.ablage')}</span>}
        <p className={stil.letzter} role="status">
          {zugText(sicht.letzterZug, name)}
        </p>
      </div>

      {ich !== null && (
        <div className={`${stil.meine}${dran ? ` ${stil.dran}` : ''}`}>
          {reihe(ich, true)}
        </div>
      )}

      {ich !== null && (
        <>
          <p className={stil.hinweis}>{hinweis}</p>
          <div className={stil.hand}>
            {sicht.hand.map((k) => {
              const geht = spielbar(zuege, k.id);
              return (
                <button
                  key={k.id}
                  type="button"
                  className={`${stil.handKarte}${karte === k.id ? ` ${stil.handGewaehlt}` : ''}${dran && !geht ? ` ${stil.handMatt}` : ''}`}
                  disabled={!dran}
                  onClick={() => {
                    setKarte(karte === k.id ? null : k.id);
                    setEigen(null);
                  }}
                >
                  <KarteAnsicht art={k.art} />
                </button>
              );
            })}
          </div>
          <div className={`${stil.knoepfe} db-zugleiste`}>
            {angebot?.ohneZiel && (
              <button type="button" className="hb-kn is-gold" onClick={() => onZug(angebot.ohneZiel!)}>
                {t('dreckbro.brett.ausspielen')}
              </button>
            )}
            {angebot?.abwerfen && (
              <button type="button" className="hb-kn" onClick={() => onZug(angebot.abwerfen!)}>
                {t('dreckbro.brett.abwerfen')}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
