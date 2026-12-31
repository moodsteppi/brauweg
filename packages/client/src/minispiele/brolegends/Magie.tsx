/**
 * BroLegends: der Händler (Tom, 08.12.2026: „ein cleaner, magischer Shop … Fantasy … nicht so
 * plain Graphic User Interfaces, sondern thematisch zum Spiel, so wie es in BroweGGames sonst auch ist").
 * Die Fähigkeitenkarte, die hier stand, ist in der Übersicht auf Tab aufgegangen (`Uebersicht.tsx`, 14.12.2026).
 *
 * - **Händler** (Tom, 14.12.2026: „links eine Sidebar mit den Grundgegenständen … rechts die großen
 *   Spezial-Gegenstände"): links die Grundteile, rechts die Meisterstücke als große Karten, daneben (am Handy
 *   darunter) die Einzelansicht mit Rezept, Wirkung und Kaufen. Oben die Tasche mit sechs Plätzen und der
 *   Wachposten. Teile, die schon in der Tasche liegen, zieht der Händler vom Preis ab.
 *
 * Keine Emojis (docs/BROLEGENDS.md): Bilder kommen aus `Siegel` (gemalt oder aus `Zeichen.tsx`).
 */

import { useRef, useState } from 'react';

import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { ELEMENTE, type Element, bonusText, elementZeichen } from './kern/elemente';
import { GEGENSTAENDE, type Gegenstand, MEISTER_MAX, POSTEN, VERKAUF_ANTEIL, WERT_INFO, WERT_REIHE, gegenstandNr, kaufPlan, plusWert, taschenWerte, wirdZu, postenWozu } from './kern/laden';
import { BAU } from './kern/bot';
import type { Held } from './kern/welt';
import { gegenstandWirkarten } from './kern/wirkarten';
import { STEINE_HOECHSTENS, STUFEN_REIHE, elementStand, hauptelement as hauptelementVon } from './elementstand';
import { gegenstandMarken, gegenstandTipp } from './karteninfo';
import { ziffern } from './kern/texte';
import { trennbar } from './trennung';
import { klang } from './klang';
import { Siegel } from './Siegel';
import { Tippschicht, Wertmarke, Wirkmarken, tipp } from './Tipp';
import { Zeichen } from './Zeichen';
import stil from './magie.module.css';
import ls from './laden.module.css';

/** 120 s als „2 min", 90 s als „90 s". */
const abklingWort = (s: number): string => (s % 60 === 0 ? tf('brolegends.minuten', { n: ziffern(s / 60) }) : tf('brolegends.kern.sekunden', { n: ziffern(s) }));
const GOLD = '#ffe9a8';

function Kopf({ titel, unter, rechts, onZu }: { titel: string; unter: React.ReactNode; rechts?: React.ReactNode; onZu: () => void }): React.JSX.Element {
  return (
    <header className={stil.kopf}>
      <div>
        <h2>{titel}</h2>
        <p>{unter}</p>
      </div>
      {rechts}
      <button type="button" className={stil.zu} onClick={onZu} aria-label={tf('brolegends.schliessen', { name: titel })}>
        ✕
      </button>
    </header>
  );
}

/** Das Element mit den meisten Fähigkeiten im Kit (bei Gleichstand das erste in der Reihe), oder keins. */
export function hauptelement(kit: readonly string[]): Element | null {
  // Nur das Kit: Die Kaufempfehlung richtet sich nach den Fähigkeiten, nicht nach dem, was schon gekauft ist.
  return hauptelementVon({ kit, tasche: [] });
}

/** Die Farbe eines Gegenstands: die seines Elements, sonst Gold. */
const farbeVon = (g: Gegenstand | null): string => (g?.element ? ELEMENTE[g.element].farbe : GOLD);

// ---------------------------------------------------------------------------
// Händler
// ---------------------------------------------------------------------------

interface HaendlerProps {
  held: Held;
  offen: boolean;
  onKaufe: (gegenstand: number) => void;
  onVerkaufe: (platz: number) => void;
  onPosten: () => void;
  onZu: () => void;
  breit?: boolean;
}

/** In der Auswahl steht der Wachposten unter dieser Nummer — er ist kein Gegenstand und hat seine eigene Tasche. */
const WACHPOSTEN = -1;

/** Was gerade angesehen wird: ein Gegenstand aus dem Regal (`platz` −1) oder einer aus der Tasche (sein Platz). */
interface Wahl {
  nr: number;
  platz: number;
}

/**
 * Das Regal geordnet (Tom, 14.12.2026: „Die Items müssen 'n bisschen organisiert sein"): Grundteile und
 * Meisterstücke stehen nach Art — Angriff, Magie, Abwehr, Stiefel —, innerhalb der Art nach Preis.
 * Die Art kommt vom ersten Wert eines Gegenstands.
 */
type Art = 'angriff' | 'magie' | 'abwehr' | 'stiefel';
const ARTEN: readonly Art[] = ['angriff', 'magie', 'abwehr', 'stiefel'];
const ART_VON: Record<string, Art> = {
  angriff: 'angriff',
  angriffstempo: 'angriff',
  lebensraub: 'angriff',
  zauberstaerke: 'magie',
  faehigkeitstempo: 'magie',
  leben: 'abwehr',
  ruestung: 'abwehr',
  magieresistenz: 'abwehr',
  tempo: 'stiefel',
};
const artVon = (g: Gegenstand): Art => ART_VON[Object.keys(g.werte)[0] ?? ''] ?? 'abwehr';
const geordnet = (meister: boolean): { art: Art; liste: { g: Gegenstand; nr: number }[] }[] => {
  const alle = GEGENSTAENDE.map((g, nr) => ({ g, nr })).filter((x) => x.g.aus.length > 0 === meister);
  return ARTEN.map((art) => ({ art, liste: alle.filter((x) => artVon(x.g) === art).sort((x, y) => x.g.preis - y.g.preis || x.nr - y.nr) })).filter((a) => a.liste.length > 0);
};
// Nur Arten und Nummern, keine Namen: Die Überschrift kommt beim Zeichnen, in der Sprache von dann.
const GRUNDTEILE = geordnet(false);
const MEISTERSTUECKE = geordnet(true);

export function Haendler({ held, offen, onKaufe, onVerkaufe, onPosten, onZu, breit }: HaendlerProps): React.JSX.Element {
  const blatt = useRef<HTMLDivElement>(null);
  const haupt = hauptelementVon({ kit: held.kit, tasche: [], auto: held.auto });
  const tipps = haupt ? BAU[haupt].map(gegenstandNr) : [];
  // Vorgewählt: das Nächste aus der Empfehlung, das noch nicht in der Tasche liegt — sonst das erste Meisterstück.
  const [wahl, setWahl] = useState<Wahl>(() => ({ nr: tipps.find((nr) => !held.tasche.includes(nr)) ?? MEISTERSTUECKE[0]!.liste[0]!.nr, platz: -1 }));
  const muenzen = Math.floor(held.muenzen);
  const zeige = (nr: number, platz = -1): void => {
    klang.tipp();
    setWahl({ nr, platz });
  };

  // Liegt auf dem gewählten Taschenplatz inzwischen etwas anderes (verkauft, verbaut), gilt die Wahl fürs Regal.
  const ausTasche = wahl.platz >= 0 && held.tasche[wahl.platz] === wahl.nr;
  const g = wahl.nr === WACHPOSTEN ? null : (GEGENSTAENDE[wahl.nr] ?? GEGENSTAENDE[0]!);
  const plan = g ? kaufPlan(held.tasche, wahl.nr) : null;
  const habe = (nr: number): number => held.tasche.filter((x) => x === nr).length;
  const summe = taschenWerte(held.tasche);
  const leistbar = (nr: number): boolean => {
    const p = kaufPlan(held.tasche, nr);
    return offen && !!p && p.platz && muenzen >= p.preis;
  };

  const postenVoll = held.posten >= POSTEN.tasche;
  const kannKaufen = g ? offen && !!plan && plan.platz && muenzen >= plan.preis : offen && !postenVoll && muenzen >= POSTEN.preis;
  const erloes = g ? Math.floor(g.preis * VERKAUF_ANTEIL) : 0;
  const teile = g ? g.aus.map(gegenstandNr) : [];
  // Welche Bauteile die Tasche schon hergibt: jedes höchstens einmal, in der Reihenfolge von `aus`.
  const teilDa = ((): boolean[] => {
    const frei = [...held.tasche];
    return teile.map((nr) => {
      const i = frei.indexOf(nr);
      if (i < 0) return false;
      frei[i] = -1;
      return true;
    });
  })();
  const ausbau = g && g.aus.length === 0 ? wirdZu(wahl.nr) : [];
  const farbe = farbeVon(g);
  // Meisterstück mit Element: zählt wie eine Fähigkeit dieses Elements (je Element eins, höchstens 4).
  const elementZeile = ((): React.ReactNode => {
    const e = g?.element;
    if (!e) return null;
    const el = ELEMENTE[e];
    const vorher = elementStand(held)[e];
    const nachher = ausTasche ? vorher : elementStand({ kit: held.kit, tasche: [...held.tasche, wahl.nr], auto: held.auto })[e];
    const erste = STUFEN_REIHE[0] ?? 0;
    let text: string;
    if (ausTasche) text = `${tf('brolegends.ware.zaehltMit', { el: el.name, n: vorher })}${vorher >= erste ? ` ${bonusText(e, vorher)}.` : ''}`;
    else if (nachher > vorher) text = `${tf('brolegends.ware.sprung', { el: el.name, vorher, nachher })} ${nachher >= erste ? `${bonusText(e, nachher)}.` : tf('brolegends.ware.ersterBonus', { n: erste })}`;
    else if (vorher >= STEINE_HOECHSTENS) text = tf('brolegends.ware.voll', { el: el.name, n: STEINE_HOECHSTENS });
    else text = tf('brolegends.ware.schonEins', { el: el.name });
    return (
      <p className={ls.elementzeile}>
        <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={el.farbe} groesse={36} form="rund" lebendig={nachher > vorher} />
        <span>
          <b>{tf('brolegends.ware.zaehlt', { el: el.name })}</b> {text}
        </span>
      </p>
    );
  })();

  return (
    <div ref={blatt} className={`${stil.blatt} ${ls.blatt} ${breit ? stil.breit : ''}`} role="dialog" aria-label={t('brolegends.haendler')}>
      <Kopf
        titel={t('brolegends.haendler')}
        unter={offen ? (breit ? t('brolegends.haendler.offenLang') : t('brolegends.haendler.offen')) : <b className={stil.geschlossen}>{breit ? t('brolegends.haendler.zuLang') : t('brolegends.haendler.zu')}</b>}
        rechts={
          <>
            {breit && <span className={stil.tastenhilfe}>{t('brolegends.haendler.tasten')}</span>}
            <span className={stil.beutel} aria-label={tf('brolegends.muenzen', { n: muenzen })}>
              <Zeichen name="muenze" /> {muenzen}
            </span>
          </>
        }
        onZu={onZu}
      />

      {/* Die Tasche: sechs Plätze, daneben der Wachposten. */}
      <div className={ls.tasche}>
        {held.tasche.map((nr, platz) => {
          const ding = GEGENSTAENDE[nr];
          return (
            <button
              key={platz}
              type="button"
              className={ls.taschenplatz}
              data-leer={ding ? undefined : ''}
              data-an={ausTasche && wahl.platz === platz ? '' : undefined}
              disabled={!ding}
              aria-label={ding ? tf('brolegends.tasche.platz', { n: platz + 1, name: ding.name }) : tf('brolegends.tasche.leer', { n: platz + 1 })}
              onClick={() => zeige(nr, platz)}
            >
              {ding && <Siegel gruppe="gegenstaende" name={ding.id} farbe={farbeVon(ding)} groesse={breit ? 52 : 40} />}
            </button>
          );
        })}
        <button type="button" className={ls.posten} data-an={wahl.nr === WACHPOSTEN ? '' : undefined} onClick={() => zeige(WACHPOSTEN)} aria-label={tf('brolegends.posten.aria', { preis: POSTEN.preis, n: held.posten })}>
          <Siegel gruppe="gegenstaende" name="wachposten" zeichen="auge" groesse={breit ? 40 : 34} form="rund" />
          <small>
            {held.posten}/{POSTEN.tasche}
          </small>
        </button>
      </div>
      {WERT_REIHE.some((k) => summe[k] > 0) && (
        <p className={ls.summe}>
          {WERT_REIHE.filter((k) => summe[k] > 0).map((k) => (
            <Wertmarke key={k} zeichen={WERT_INFO[k].zeichen} wert={plusWert(k, ziffern(summe[k]))} name={tf('brolegends.tasche.wert', { name: WERT_INFO[k].name })} text={WERT_INFO[k].text} />
          ))}
        </p>
      )}

      <div className={ls.markt}>
        {/* Links die Grundteile, schmal wie eine Seitenleiste. */}
        <nav className={ls.grundteile} aria-label={t('brolegends.grundteile')}>
          <h3 className={stil.gruppe}>{t('brolegends.grundteile')}</h3>
          {GRUNDTEILE.flatMap(({ art, liste }) => [
            <h4 key={art} className={ls.art}>
              {t(`brolegends.ware.${art}`)}
            </h4>,
            ...liste.map(({ g: ding, nr }) => {
            const p = kaufPlan(held.tasche, nr);
            return (
              <button
                key={ding.id}
                type="button"
                className={ls.grundteil}
                data-tipp-maus=""
                {...tipp(ding.name, `${gegenstandTipp(ding)}\n\n${ding.wozu}`)}
                data-an={!ausTasche && wahl.nr === nr ? '' : undefined}
                data-kaufbar={leistbar(nr) ? '' : undefined}
                aria-label={tf('brolegends.ware.preis', { name: ding.name, n: p ? p.preis : ding.preis })}
                onClick={() => zeige(nr)}
                onDoubleClick={() => {
                  if (leistbar(nr)) onKaufe(nr);
                }}
              >
                <Siegel gruppe="gegenstaende" name={ding.id} farbe={GOLD} groesse={breit ? 52 : 46} matt={!leistbar(nr)} />
                <span className={ls.grundtext}>
                  <b>{trennbar(ding.name)}</b>
                  <span className={ls.marken}>
                    {gegenstandMarken(ding).map((m) => (
                      <Wertmarke key={m.name} {...m} />
                    ))}
                  </span>
                </span>
                <span className={ls.preis}>{p ? p.preis : ding.preis}</span>
                {habe(nr) > 0 && <i className={ls.hab}>{habe(nr)}</i>}
              </button>
            );
            }),
          ])}
        </nav>

        {/* Rechts die Meisterstücke: große Karten, teuer nach Stärke. */}
        <section className={ls.meister} aria-label={t('brolegends.meisterstuecke')}>
          <h3 className={stil.gruppe}>
            {t('brolegends.meisterstuecke')} <small>{haupt ? tf('brolegends.haendler.ecke', { el: ELEMENTE[haupt].name }) : t('brolegends.haendler.gebaut')}</small>
          </h3>
          <div className={ls.karten}>
            {MEISTERSTUECKE.flatMap(({ art, liste }) => [
              <h4 key={art} className={ls.art}>
                {t(`brolegends.ware.${art}`)}
              </h4>,
              ...liste.map(({ g: ding, nr }) => {
              const p = kaufPlan(held.tasche, nr);
              const preis = p ? p.preis : ding.preis;
              const f = farbeVon(ding);
              const an = !ausTasche && wahl.nr === nr;
              return (
                <button
                  key={ding.id}
                  type="button"
                  className={ls.karte}
                  data-an={an ? '' : undefined}
                  data-kaufbar={leistbar(nr) ? '' : undefined}
                  data-empfohlen={tipps.includes(nr) ? '' : undefined}
                  data-tipp-maus=""
                  {...tipp(ding.name, `${gegenstandTipp(ding)}\n\n${ding.wozu}`, { farbe: f, arten: gegenstandWirkarten(ding) })}
                  style={{ '--farbe': f } as React.CSSProperties}
                  aria-label={tf(habe(nr) > 0 ? 'brolegends.ware.preisDa' : 'brolegends.ware.preis', { name: ding.name, n: preis })}
                  onClick={() => zeige(nr)}
                  onDoubleClick={() => {
                    if (leistbar(nr)) onKaufe(nr);
                  }}
                >
                  <Siegel gruppe="gegenstaende" name={ding.id} farbe={f} groesse={breit ? 88 : 68} lebendig={an} />
                  <span className={ls.kartentext}>
                    <b>{trennbar(ding.name)}</b>
                  </span>
                  {/* Auf einen Blick: Werte als Zeichen und Zahl, Wirkarten als Zeichen. Der Satz steht in der Einzelansicht. */}
                  <span className={ls.kartenmarken}>
                    {gegenstandMarken(ding).map((m) => (
                      <Wertmarke key={m.name} {...m} />
                    ))}
                    <Wirkmarken arten={gegenstandWirkarten(ding)} />
                  </span>
                  <span className={ls.kartenpreis}>
                    <Zeichen name="muenze" /> {preis}
                    {preis < ding.preis && <s>{ding.preis}</s>}
                  </span>
                  {ding.element && (
                    <span className={ls.elementecke} {...tipp(ELEMENTE[ding.element].name, tf('brolegends.ware.ecke', { el: ELEMENTE[ding.element].name }), { farbe: f })}>
                      <Siegel gruppe="elemente" name={ding.element} zeichen={elementZeichen(ding.element)} farbe={f} groesse={breit ? 34 : 30} form="rund" />
                    </span>
                  )}
                  {habe(nr) > 0 && <i className={ls.hab}>{habe(nr)}</i>}
                </button>
              );
              }),
            ])}
          </div>
        </section>

        {/* Die Einzelansicht: Wirkung, Rezept, Kaufen oder Verkaufen. */}
        <section className={ls.detail} style={{ '--farbe': farbe } as React.CSSProperties}>
          {/* Am Handy scrollt nur dieser Teil; der Knopf darunter bleibt stehen. */}
          <div className={ls.detailinhalt}>
            <div className={ls.detailkopf}>
              <Siegel gruppe="gegenstaende" name={g ? g.id : 'wachposten'} zeichen={g ? g.id : 'auge'} farbe={farbe} groesse={breit ? 96 : 72} lebendig />
              <div>
                <h3>{g ? g.name : t('brolegends.posten')}</h3>
                <small>
                  {g
                    ? `${g.aus.length > 0 ? t('brolegends.meisterstueck') : t('brolegends.grundteil')}${g.element ? ` · ${ELEMENTE[g.element].name}` : ''}${ausTasche ? ` · ${t('brolegends.ware.inTasche')}` : tipps.includes(wahl.nr) && haupt ? ` · ${tf('brolegends.ware.tipp', { el: ELEMENTE[haupt].name })}` : ''}`
                    : tf('brolegends.posten.tasche', { n: held.posten, m: POSTEN.tasche })}
                </small>
                {g && (
                  <p className={ls.marken}>
                    {gegenstandMarken(g).map((m) => (
                      <Wertmarke key={m.name} {...m} />
                    ))}
                  </p>
                )}
                {g && <Wirkmarken arten={gegenstandWirkarten(g)} wort />}
              </div>
            </div>
            {g?.passiv && (
              <p className={ls.passiv}>
                <b>{g.passiv.name}</b> {g.passiv.text}
              </p>
            )}
            {/* Zum Auslösen auf 1 bis 4 (Tom, 14.12.2026). */}
            {g?.aktiv && (
              <p className={ls.passiv} data-aktiv="">
                <b>{tf('brolegends.ware.ausloesen', { name: g.aktiv.name, dauer: abklingWort(g.aktiv.abkling) })}</b>{' '}
                {g.aktiv.text}
              </p>
            )}
            {elementZeile}
            <p className={ls.wozu}>{g ? g.wozu : postenWozu()}</p>
            {/* Die Bauteile, jedes gleich hier zu kaufen, ohne umzuklicken (Tom, 14.12.2026). */}
            {teile.length > 0 && (
              <div className={ls.bauteile}>
                <b>{t('brolegends.ware.bauteile')}</b>
                {teile.map((nr, i) => {
                  const ding = GEGENSTAENDE[nr]!;
                  const kann = !teilDa[i] && leistbar(nr);
                  return (
                    <div key={`${nr}-${i}`} className={ls.bauteil} data-da={teilDa[i] ? '' : undefined}>
                      <button type="button" className={ls.bauteilbild} onClick={() => zeige(nr)} aria-label={tf('brolegends.ware.ansehen', { name: ding.name })}>
                        <Siegel gruppe="gegenstaende" name={ding.id} farbe={GOLD} groesse={40} matt={!teilDa[i]} />
                      </button>
                      <span>
                        <b>{trennbar(ding.name)}</b>
                        <span className={ls.marken}>
                          {gegenstandMarken(ding).map((m) => (
                            <Wertmarke key={m.name} {...m} />
                          ))}
                        </span>
                      </span>
                      {teilDa[i] ? (
                        <em>{t('brolegends.ware.da')}</em>
                      ) : (
                        <button
                          type="button"
                          className={ls.teilkauf}
                          disabled={!kann}
                          aria-label={tf('brolegends.ware.kaufen', { name: ding.name, n: ding.preis })}
                          onClick={() => {
                            klang.tipp();
                            onKaufe(nr);
                          }}
                        >
                          <Zeichen name="muenze" /> {ding.preis}
                        </button>
                      )}
                    </div>
                  );
                })}
                <small>{teilDa.some(Boolean) ? t('brolegends.ware.verbaut') : tf('brolegends.ware.vollerPreis', { n: g!.preis })}</small>
              </div>
            )}
            {ausbau.length > 0 && (
              <div className={ls.rezept}>
                <b>{t('brolegends.ware.wirdZu')}</b>
                {ausbau.map((ziel) => (
                  <button key={ziel.id} type="button" onClick={() => zeige(gegenstandNr(ziel.id))} aria-label={ziel.name}>
                    <Siegel gruppe="gegenstaende" name={ziel.id} farbe={farbeVon(ziel)} groesse={40} />
                  </button>
                ))}
              </div>
            )}
          </div>
          {ausTasche ? (
            <button
              type="button"
              className={`${stil.tat} ${stil.verkauf}`}
              disabled={!offen}
              onClick={() => {
                klang.tipp();
                onVerkaufe(wahl.platz);
              }}
            >
              {t('brolegends.ware.verkauf')} <Zeichen name="muenze" /> +{erloes}
            </button>
          ) : (
            <button
              type="button"
              className={stil.tat}
              disabled={!kannKaufen}
              onClick={() => {
                klang.tipp();
                if (g) onKaufe(wahl.nr);
                else onPosten();
              }}
            >
              {g ? (
                plan && !plan.meister ? (
                  tf('brolegends.ware.zuViele', { n: MEISTER_MAX })
                ) : plan && !plan.platz ? (
                  t('brolegends.ware.taschevoll')
                ) : (
                  <>
                    {t('brolegends.ware.kauf')} <Zeichen name="muenze" /> {plan ? plan.preis : g.preis}
                  </>
                )
              ) : postenVoll ? (
                t('brolegends.ware.taschevoll')
              ) : (
                <>
                  {t('brolegends.ware.kauf')} <Zeichen name="muenze" /> {POSTEN.preis}
                </>
              )}
            </button>
          )}
        </section>
      </div>
      <Tippschicht wurzel={blatt} />
    </div>
  );
}
