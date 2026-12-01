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
import type { Figur } from '../../startseite/lobby';
import { angebotFuer, spielbar, zugFuer } from './auswahl';
import { KartenMotiv, KartenRuecken, PinguinBild } from './Bilder';
import './bucht.css';
import stil from './DreckBro.module.css';
import type { DreckBroSicht, DreckBroZug, KartenArt, LetzterZug, Ziel } from './sicht';

export const KARTE: Record<KartenArt, { name: string; text: string; sorte: 'dreck' | 'angriff' | 'schutz' }> = {
  pfuetze: { name: 'Pfütze', text: 'Ein eigener Pinguin wird eine Stufe dreckiger.', sorte: 'dreck' },
  schlammrutsche: { name: 'Schlammrutsche', text: 'Alle deine blitzblanken Pinguine werden fleckig.', sorte: 'dreck' },
  schneeball: { name: 'Schneeball', text: 'Ein fremder Pinguin wird eine Stufe sauberer.', sorte: 'angriff' },
  eisregen: { name: 'Eisregen', text: 'Alle Pinguine ohne Iglu werden eine Stufe sauberer, auch deine.', sorte: 'angriff' },
  iglu: { name: 'Iglu', text: 'Hält Eisregen ab. Hier kannst du eine Tür einbauen.', sorte: 'schutz' },
  iglutuer: { name: 'Iglu-Tür', text: 'Verschließt ein eigenes Iglu. Stoppt Schneeball, Robbenklau und Tauwetter.', sorte: 'schutz' },
  eisblitz: { name: 'Eisblitz', text: 'Zerstört ein fremdes Iglu samt Tür. Ein Blitzableiter schützt davor.', sorte: 'angriff' },
  ableiter: { name: 'Blitzableiter', text: 'Setze ihn auf dein Iglu. Er hält jeden Eisblitz ab.', sorte: 'schutz' },
  tauwetter: { name: 'Tauwetter', text: 'Schmilzt ein fremdes Iglu ohne Tür.', sorte: 'angriff' },
  robbenklau: { name: 'Robbenklau', text: 'Tausche einen eigenen Pinguin gegen einen dreckigeren.', sorte: 'angriff' },
};

export const STUFE = ['blitzblank', 'fleckig', 'DreckBro'] as const;

/** Ein Satz zum letzten Zug, fuer die Mitte des Tisches. */
export function zugText(zug: LetzterZug | null, name: (sitz: number) => string): string {
  if (!zug) return 'Drei voll eingesaut? Dein Platz ist sicher, die anderen spielen weiter.';
  const wer = name(zug.sitz);
  if (zug.art === 'abwerfen') return `${wer} hat ${zug.abgeworfen ? KARTE[zug.abgeworfen].name : 'eine Karte'} abgeworfen.`;
  const karte = KARTE[zug.art].name;
  if (zug.art === 'robbenklau' && zug.ziel) return `${wer} klaut mit der Robbe einen Pinguin von ${name(zug.ziel.sitz)}.`;
  if (zug.ziel) return `${wer} spielt ${karte} auf einen Pinguin von ${name(zug.ziel.sitz)}.`;
  return `${wer} spielt ${karte}.`;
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
                aria-label={`Pinguin ${i + 1} von ${name(sitz)}: ${STUFE[p.dreck] ?? p.dreck}${p.tuer ? ', im verschlossenen Iglu' : p.iglu ? ', im Iglu' : ''}${p.ableiter ? ', mit Blitzableiter' : ''}`}
              >
                <DreckFigur dreck={p.dreck} iglu={p.iglu} tuer={p.tuer} ableiter={p.ableiter} />
                <span className="db-stufe">{STUFE[p.dreck]}</span>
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
              aria-label={`Pinguin ${i + 1} von ${name(sitz)}: ${STUFE[p.dreck] ?? p.dreck}${p.tuer ? ', im verschlossenen Iglu' : p.iglu ? ', im Iglu' : ''}${p.ableiter ? ', mit Blitzableiter' : ''}`}
            >
              <PinguinBild dreck={p.dreck} iglu={p.iglu} tuer={p.tuer} ableiter={p.ableiter} />
              <span className={stil.stufe}>{STUFE[p.dreck]}</span>
            </button>
          );
        })}
      </div>
    );
  };

  let hinweis: string;
  if (sicht.ende) hinweis = '';
  else if (!dran) hinweis = sicht.amZug !== null ? `${name(sicht.amZug)} ist am Zug …` : '';
  else if (karte === null) hinweis = 'Du bist dran: Wähle eine Karte.';
  else if (angebot?.ohneZiel) hinweis = 'Ausspielen oder abwerfen?';
  else if (angebot?.zweiZiele && eigen === null && angebot.eigen.length > 0) hinweis = 'Welchen deiner Pinguine gibst du her?';
  else if (angebot?.zweiZiele && eigen !== null) hinweis = 'Und welchen Pinguin klaut die Robbe?';
  else if (angebot && angebot.eigen.length > 0) hinweis = 'Tippe einen deiner Pinguine an.';
  else if (angebot && angebot.fremd.length > 0) hinweis = 'Tippe einen fremden Pinguin an.';
  else hinweis = 'Diese Karte passt gerade nirgends – wirf sie ab.';

  const platzText = (sitz: number) => {
    const rang = sicht.imZiel?.indexOf(sitz) ?? -1;
    return rang < 0 ? '' : `Platz ${rang + 1} gesichert · `;
  };
  if (ich !== null && platzText(ich) && !sicht.ende) hinweis = platzText(ich) + 'Du schaust den übrigen Spielern zu.';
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
          z.art === 'iglutuer' ? `→ Das Iglu von Pinguin ${wer.pinguin + 1} ist verschlossen.` : z.art === 'ableiter' ? '→ Dieses Iglu ist vor Eisblitzen geschützt.' : z.art === 'iglu'
            ? `→ Pinguin ${wer.pinguin + 1} sitzt jetzt im Iglu.`
            : (z.art === 'tauwetter' || z.art === 'eisblitz')
              ? `→ Pinguin ${wer.pinguin + 1} hat kein Iglu mehr.`
              : `→ Pinguin ${wer.pinguin + 1} ist jetzt ${STUFE[p.dreck]}.`;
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
                      {platzText(sitz)}{amZug ? 'ist am Zug · ' : ''}
                      {sicht.handAnzahl[sitz] ?? 0} Karten · {voll(sitz)}/3 voll
                    </span>
                  </span>
                </div>
                <div className="db-scholle">{reihe(sitz, false)}</div>
              </section>
            );
          })}
        </div>

        <div className="db-mitte">
          <span className="db-stapel" aria-label={`${sicht.stapel} Karten im Stapel`}>
            <span className="db-ruecken">
              <KartenRuecken />
            </span>
            <b>{sicht.stapel}</b>
          </span>
          <span className="db-ablage">
            {sicht.ablage ? (
              <KarteAnsicht art={sicht.ablage} klein key={`${sicht.zuege}-${sicht.ablage}`} />
            ) : (
              <span className="db-ablage-leer">Ablage</span>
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
                <span>{platzText(ich)}{voll(ich)}/3 voll</span>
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
                  Ausspielen
                </button>
              )}
              {angebot?.abwerfen && (
                <button type="button" className="hb-kn" onClick={() => onZug(angebot.abwerfen!)}>
                  Abwerfen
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
              <span>{platzText(sitz)}{sicht.handAnzahl[sitz] ?? 0} Karten</span>
            </div>
            {reihe(sitz, false)}
          </div>
        ))}
      </div>

      <div className={stil.mitteFeld}>
        <span className={stil.stapel} aria-label={`${sicht.stapel} Karten im Stapel`}>
          <span className={stil.ruecken}>
            <KartenRuecken />
          </span>
          <b>{sicht.stapel}</b>
        </span>
        {sicht.ablage ? <KarteAnsicht art={sicht.ablage} klein /> : <span className={stil.ablageLeer}>Ablage</span>}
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
                Ausspielen
              </button>
            )}
            {angebot?.abwerfen && (
              <button type="button" className="hb-kn" onClick={() => onZug(angebot.abwerfen!)}>
                Abwerfen
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
