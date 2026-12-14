/**
 * BroLegends: Fähigkeitenkarte und Händler (Tom, 08.12.2026: „ein cleaner, magischer Shop … Fantasy … nicht so
 * plain Graphic User Interfaces, sondern thematisch zum Spiel, so wie es in BroweGGames sonst auch ist").
 *
 * - **Fähigkeitenkarte:** die vier Plätze Q, E, F, R mit der Fähigkeit, die man im Draft gewählt hat (Tom,
 *   14.12.2026), jede mit Text, Reichweite, Abklingzeit und dem Knopf zum Ausbauen; ein leerer Platz öffnet den
 *   Draft. Darunter die Elemente: wie viele man hat und was jede Stufe bringt.
 * - **Händler** (Tom, 14.12.2026: „links eine Sidebar mit den Grundgegenständen … rechts die großen
 *   Spezial-Gegenstände"): links die Grundteile, rechts die Meisterstücke als große Karten, daneben (am Handy
 *   darunter) die Einzelansicht mit Rezept, Wirkung und Kaufen. Oben die Tasche mit sechs Plätzen und der
 *   Wachposten. Teile, die schon in der Tasche liegen, zieht der Händler vom Preis ab.
 *
 * Keine Emojis (docs/BROLEGENDS.md): Bilder kommen aus `Siegel` (gemalt oder aus `Zeichen.tsx`).
 */

import { useState } from 'react';

import { PLATZ_NAMEN, PLATZ_TASTE, PLATZ_ULT, RANG_MAX, beschreibe, faehigkeit, rangAb, reichweiteWort } from './kern/faehigkeiten';
import { ELEMENTE, ELEMENT_REIHE, type Element, HOECHSTENS, STUFEN, bonusText, elementVon, elementZeichen, taschenElemente, zaehle } from './kern/elemente';
import { GEGENSTAENDE, type Gegenstand, MEISTER_MAX, POSTEN, POSTEN_WOZU, VERKAUF_ANTEIL, WERT_INFO, WERT_REIHE, gegenstandNr, gegenstandWerte, kaufPlan, taschenWerte, wertText, wirdZu } from './kern/laden';
import { BAU } from './kern/bot';
import type { Held } from './kern/welt';
import { klang } from './klang';
import { Elementzaehler } from './Auswahl';
import { Siegel } from './Siegel';
import { Zeichen } from './Zeichen';
import { Zustandsmarke } from './Zustandsmarke';
import stil from './magie.module.css';
import ls from './laden.module.css';

const ROEMISCH = ['', 'I', 'II', 'III', 'IV'] as const;
/** 120 s als „2 min", 90 s als „90 s". */
const abklingWort = (s: number): string => (s % 60 === 0 ? `${s / 60} min` : `${s} s`);
const GOLD = '#ffe9a8';

function Kopf({ titel, unter, rechts, onZu }: { titel: string; unter: React.ReactNode; rechts?: React.ReactNode; onZu: () => void }): React.JSX.Element {
  return (
    <header className={stil.kopf}>
      <div>
        <h2>{titel}</h2>
        <p>{unter}</p>
      </div>
      {rechts}
      <button type="button" className={stil.zu} onClick={onZu} aria-label={`${titel} schließen`}>
        ✕
      </button>
    </header>
  );
}

/** Das Element mit den meisten Fähigkeiten im Kit (bei Gleichstand das erste in der Reihe), oder keins. */
export function hauptelement(kit: readonly string[]): Element | null {
  const z = zaehle(kit);
  let best: Element | null = null;
  for (const e of ELEMENT_REIHE) if (z[e] > 0 && (!best || z[e] > z[best])) best = e;
  return best;
}

/** Die Farbe eines Gegenstands: die seines Elements, sonst Gold. */
const farbeVon = (g: Gegenstand | null): string => (g?.element ? ELEMENTE[g.element].farbe : GOLD);

// ---------------------------------------------------------------------------
// Fähigkeitenkarte
// ---------------------------------------------------------------------------

const ZIELWORT = { richtung: 'Richtung', einheit: 'Gegner wählen', punkt: 'Ort wählen', sofort: 'sofort' } as const;
const PLAETZE = [0, 1, 2, 3] as const;

/** Die Elemente mit ihren Stufen: was man hat und was als Nächstes käme. Meisterstücke mit Element zählen mit. */
function Elementtafel({ kit, tasche }: { kit: readonly string[]; tasche: readonly number[] }): React.JSX.Element {
  const z = zaehle(kit, tasche);
  const steine = taschenElemente(tasche);
  return (
    <div className={ls.elemente}>
      {ELEMENT_REIHE.map((e) => {
        const n = z[e];
        const el = ELEMENTE[e];
        return (
          <section key={e} className={ls.element} data-da={n > 0 ? '' : undefined} style={{ '--farbe': el.farbe } as React.CSSProperties}>
            <header>
              <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={el.farbe} groesse={30} lebendig={n >= 2} matt={n === 0} />
              <b>{el.name}</b>
              {steine.includes(e) && <small className={ls.mitstein}>+1 Meisterstück</small>}
              <span className={ls.anzahl}>{n} / 4</span>
            </header>
            <ol>
              {STUFEN.map((s) => (
                <li key={s} data-an={n >= s ? '' : undefined}>
                  <i>{s}</i>
                  <span>{bonusText(e, s)}</span>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

/**
 * Die Fähigkeiten des Pinguins. Am Rechner als Tafel in der Mitte mit zwei Spalten, am Handy als Blatt von unten
 * mit einer — der Inhalt ist derselbe.
 */
export function Magierkarte({ held, onLerne, onWahl, onZu, breit }: { held: Held; onLerne: (platz: number) => void; onWahl: (platz: number) => void; onZu: () => void; breit?: boolean }): React.JSX.Element {
  return (
    <div className={`${stil.blatt} ${stil.kit} ${breit ? stil.breit : ''}`} role="dialog" aria-label="Deine Magie">
      <Kopf
        titel="Deine Magie"
        unter={held.punkte > 0 ? <b>{held.punkte === 1 ? '1 Punkt zu setzen' : `${held.punkte} Punkte zu setzen`}</b> : 'Vier Plätze, fünf Elemente'}
        rechts={breit ? <span className={stil.tastenhilfe}>P schließt · Shift + Q/E/F/R baut aus</span> : undefined}
        onZu={onZu}
      />
      <p className={stil.vorspann}>
        <Elementzaehler kit={held.kit} tasche={held.tasche} />
        <span>Der erste Punkt auf einen Platz öffnet die Auswahl: drei Fähigkeiten aus verschiedenen Elementen. Gleiche Elemente verstärken sich ab 2, richtig stark mit 3 und 4. Meisterstücke mit Element zählen wie eine Fähigkeit mit.</span>
      </p>
      <div className={stil.faehigkeiten}>
        {PLAETZE.map((platz) => {
          const f = faehigkeit(held, platz);
          const rang = held.rang[platz]!;
          const ab = rangAb(platz, rang);
          const voll = rang >= RANG_MAX;
          const zuFrueh = !voll && held.stufe < ab;
          const geht = !voll && !zuFrueh && held.punkte > 0;
          if (!f) {
            return (
              <article key={platz} className={stil.zeile} data-frei={geht ? '' : undefined} data-zu={zuFrueh ? '' : undefined}>
                <span className={stil.siegel}>
                  <b className={ls.platzbuchstabe}>{PLATZ_TASTE[platz]}</b>
                  {geht && <i className={stil.fahne}>+</i>}
                </span>
                <div>
                  <h4>
                    {breit && <kbd>{PLATZ_TASTE[platz]}</kbd>}
                    {platz === PLATZ_ULT ? 'Ult' : `${PLATZ_NAMEN[platz]} Fähigkeit`}
                    <small>{zuFrueh ? `frei ab Stufe ${ab}` : 'noch nicht gewählt'}</small>
                  </h4>
                  <p>Drei Angebote aus verschiedenen Elementen warten — oft passt eins zu dem, was du schon hast, manchmal gibt es nur Neues.</p>
                </div>
                <button
                  type="button"
                  className={stil.tat}
                  disabled={!geht}
                  onClick={() => {
                    klang.tipp();
                    onWahl(platz);
                  }}
                >
                  {geht ? 'Wählen' : zuFrueh ? `Ab Stufe ${ab}` : 'Kein Punkt'}
                </button>
              </article>
            );
          }
          const e = elementVon(f.id);
          const farbe = e ? ELEMENTE[e].farbe : f.farbe;
          // Gezeigt werden die Zahlen des Rangs, den der nächste Punkt bringt — sonst die des jetzigen.
          const zeig = Math.min(RANG_MAX, rang + (geht ? 1 : 0)) || 1;
          return (
            <article key={f.id} className={stil.zeile} data-mein="" data-frei={geht ? '' : undefined} style={{ '--farbe': farbe } as React.CSSProperties}>
              <span className={ls.siegelplatz}>
                <Siegel gruppe="faehigkeiten" name={f.id} farbe={farbe} groesse={46} />
                <i className={stil.fahne}>{geht ? '+' : ROEMISCH[rang]}</i>
              </span>
              <div>
                <h4>
                  {breit && <kbd>{PLATZ_TASTE[platz]}</kbd>}
                  {f.name}
                  <small>
                    {e ? `${ELEMENTE[e].name} · ` : ''}
                    {platz === PLATZ_ULT ? 'Ult · ' : ''}Rang {ROEMISCH[rang]} von {ROEMISCH[RANG_MAX]}
                  </small>
                </h4>
                <p>{beschreibe(f, zeig)}</p>
                <p className={stil.werte}>
                  <span>
                    <Zeichen name="weite" /> {reichweiteWort(f)}
                  </span>
                  <span>{String(f.abkling[zeig - 1]).replace('.', ',')} s</span>
                  <span>{ZIELWORT[f.zielart]}</span>
                  {f.setzt.map((z) => (
                    <Zustandsmarke key={z} z={z} />
                  ))}
                </p>
              </div>
              <button
                type="button"
                className={stil.tat}
                disabled={!geht}
                onClick={() => {
                  klang.tipp();
                  onLerne(platz);
                }}
              >
                {geht ? `Rang ${ROEMISCH[rang + 1]}` : voll ? 'Ausgebaut' : zuFrueh ? `Ab Stufe ${ab}` : 'Kein Punkt'}
              </button>
            </article>
          );
        })}
      </div>
      <h3 className={stil.gruppe}>
        Elemente <small>ab 2 gleichen ein Bonus · die Stufen 3 und 4 bringen die starken</small>
      </h3>
      <Elementtafel kit={held.kit} tasche={held.tasche} />
    </div>
  );
}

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

const GRUNDTEILE = GEGENSTAENDE.map((g, nr) => ({ g, nr })).filter((x) => x.g.aus.length === 0);
const MEISTERSTUECKE = GEGENSTAENDE.map((g, nr) => ({ g, nr })).filter((x) => x.g.aus.length > 0);

export function Haendler({ held, offen, onKaufe, onVerkaufe, onPosten, onZu, breit }: HaendlerProps): React.JSX.Element {
  const haupt = hauptelement(held.kit);
  const tipps = haupt ? BAU[haupt].map(gegenstandNr) : [];
  // Vorgewählt: das Nächste aus der Empfehlung, das noch nicht in der Tasche liegt — sonst das erste Meisterstück.
  const [wahl, setWahl] = useState<Wahl>(() => ({ nr: tipps.find((nr) => !held.tasche.includes(nr)) ?? MEISTERSTUECKE[0]!.nr, platz: -1 }));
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
    const vorher = zaehle(held.kit, held.tasche)[e];
    const nachher = ausTasche ? vorher : zaehle(held.kit, [...held.tasche, wahl.nr])[e];
    let text: string;
    if (ausTasche) text = `Zählt für ${el.name} mit: du hast ${el.name} ${vorher}.${vorher >= 2 ? ` ${bonusText(e, vorher)}.` : ''}`;
    else if (nachher > vorher) text = `${el.name} ${vorher} auf ${nachher}.${nachher >= 2 ? ` ${bonusText(e, nachher)}.` : ' Ab 2 gibt es den ersten Bonus.'}`;
    else if (vorher >= HOECHSTENS) text = `Dein ${el.name} ist schon voll (4).`;
    else text = `Du hast schon ein ${el.name}-Meisterstück, je Element zählt eins.`;
    return (
      <p className={ls.elementzeile}>
        <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={el.farbe} groesse={22} form="rund" lebendig={nachher > vorher} />
        <span>
          <b>Zählt als eine {el.name}-Fähigkeit.</b> {text}
        </span>
      </p>
    );
  })();

  return (
    <div className={`${stil.blatt} ${ls.blatt} ${breit ? stil.breit : ''}`} role="dialog" aria-label="Händler">
      <Kopf
        titel="Händler"
        unter={offen ? (breit ? 'Der Stand ist offen. Münzen gibt es für Vasallen, Monster, Türme und Kills.' : 'Der Stand ist offen.') : <b className={stil.geschlossen}>{breit ? 'Kaufen geht nur am eigenen Stützpunkt — oder solange du liegst.' : 'Nur am Stützpunkt — oder solange du liegst.'}</b>}
        rechts={
          <>
            {breit && <span className={stil.tastenhilfe}>B schließt · Doppelklick kauft</span>}
            <span className={stil.beutel} aria-label={`${muenzen} Münzen`}>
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
              aria-label={ding ? `Tasche, Platz ${platz + 1}: ${ding.name}` : `Tasche, Platz ${platz + 1}: leer`}
              onClick={() => zeige(nr, platz)}
            >
              {ding && <Siegel gruppe="gegenstaende" name={ding.id} farbe={farbeVon(ding)} groesse={breit ? 44 : 38} />}
            </button>
          );
        })}
        <button type="button" className={ls.posten} data-an={wahl.nr === WACHPOSTEN ? '' : undefined} onClick={() => zeige(WACHPOSTEN)} aria-label={`Wachposten, ${POSTEN.preis} Münzen, ${held.posten} in der Tasche`}>
          <Siegel gruppe="gegenstaende" name="wachposten" zeichen="auge" groesse={breit ? 34 : 30} form="rund" />
          <small>
            {held.posten}/{POSTEN.tasche}
          </small>
        </button>
      </div>
      {WERT_REIHE.some((k) => summe[k] > 0) && (
        <p className={`${stil.werte} ${ls.summe}`}>
          {WERT_REIHE.filter((k) => summe[k] > 0).map((k) => (
            <span key={k} title={WERT_INFO[k].text}>
              {wertText(k, summe[k])}
            </span>
          ))}
        </p>
      )}

      <div className={ls.markt}>
        {/* Links die Grundteile, schmal wie eine Seitenleiste. */}
        <nav className={ls.grundteile} aria-label="Grundteile">
          <h3 className={stil.gruppe}>Grundteile</h3>
          {GRUNDTEILE.map(({ g: ding, nr }) => {
            const p = kaufPlan(held.tasche, nr);
            return (
              <button
                key={ding.id}
                type="button"
                className={ls.grundteil}
                data-an={!ausTasche && wahl.nr === nr ? '' : undefined}
                data-kaufbar={leistbar(nr) ? '' : undefined}
                aria-label={`${ding.name}, ${p ? p.preis : ding.preis} Münzen`}
                onClick={() => zeige(nr)}
                onDoubleClick={() => {
                  if (leistbar(nr)) onKaufe(nr);
                }}
              >
                <Siegel gruppe="gegenstaende" name={ding.id} farbe={GOLD} groesse={breit ? 40 : 34} matt={!leistbar(nr)} />
                <span className={ls.grundtext}>
                  <b>{ding.name}</b>
                  <small>{gegenstandWerte(ding)[0]}</small>
                </span>
                <span className={ls.preis}>{p ? p.preis : ding.preis}</span>
                {habe(nr) > 0 && <i className={ls.hab}>{habe(nr)}</i>}
              </button>
            );
          })}
        </nav>

        {/* Rechts die Meisterstücke: große Karten, teuer nach Stärke. */}
        <section className={ls.meister} aria-label="Meisterstücke">
          <h3 className={stil.gruppe}>
            Meisterstücke <small>{haupt ? `die Ecke markiert Tipps für ${ELEMENTE[haupt].name}` : 'aus Grundteilen gebaut'}</small>
          </h3>
          <div className={ls.karten}>
            {MEISTERSTUECKE.map(({ g: ding, nr }) => {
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
                  data-tipp={tipps.includes(nr) ? '' : undefined}
                  style={{ '--farbe': f } as React.CSSProperties}
                  aria-label={`${ding.name}, ${preis} Münzen${habe(nr) > 0 ? ', in der Tasche' : ''}`}
                  onClick={() => zeige(nr)}
                  onDoubleClick={() => {
                    if (leistbar(nr)) onKaufe(nr);
                  }}
                >
                  <Siegel gruppe="gegenstaende" name={ding.id} farbe={f} groesse={breit ? 64 : 54} lebendig={an} />
                  <span className={ls.kartentext}>
                    <b>{ding.name}</b>
                    {ding.passiv && <em>{ding.aktiv ? `${ding.passiv.name} · ${ding.aktiv.name}` : ding.passiv.name}</em>}
                    <small>{gegenstandWerte(ding).slice(0, 2).join(' · ')}</small>
                  </span>
                  <span className={ls.kartenpreis}>
                    <Zeichen name="muenze" /> {preis}
                    {preis < ding.preis && <s>{ding.preis}</s>}
                  </span>
                  {ding.element && (
                    <span className={ls.elementecke} title={`Zählt als eine ${ELEMENTE[ding.element].name}-Fähigkeit`}>
                      <Siegel gruppe="elemente" name={ding.element} zeichen={elementZeichen(ding.element)} farbe={f} groesse={18} form="rund" />
                    </span>
                  )}
                  {habe(nr) > 0 && <i className={ls.hab}>{habe(nr)}</i>}
                </button>
              );
            })}
          </div>
        </section>

        {/* Die Einzelansicht: Wirkung, Rezept, Kaufen oder Verkaufen. */}
        <section className={ls.detail} style={{ '--farbe': farbe } as React.CSSProperties}>
          {/* Am Handy scrollt nur dieser Teil; der Knopf darunter bleibt stehen. */}
          <div className={ls.detailinhalt}>
            <div className={ls.detailkopf}>
              <Siegel gruppe="gegenstaende" name={g ? g.id : 'wachposten'} zeichen={g ? g.id : 'auge'} farbe={farbe} groesse={breit ? 76 : 60} lebendig />
              <div>
                <h3>{g ? g.name : 'Wachposten'}</h3>
                <small>
                  {g
                    ? `${g.aus.length > 0 ? 'Meisterstück' : 'Grundteil'}${g.element ? ` · ${ELEMENTE[g.element].name}` : ''}${ausTasche ? ' · in deiner Tasche' : tipps.includes(wahl.nr) && haupt ? ` · Tipp für ${ELEMENTE[haupt].name}` : ''}`
                    : `${held.posten} von ${POSTEN.tasche} in der Tasche`}
                </small>
                {g && (
                  <p className={stil.werte}>
                    {gegenstandWerte(g).map((t) => (
                      <span key={t} data-neu="">
                        {t}
                      </span>
                    ))}
                  </p>
                )}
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
                <b>
                  {g.aktiv.name} · auslösen, alle {abklingWort(g.aktiv.abkling)}
                </b>{' '}
                {g.aktiv.text}
              </p>
            )}
            {elementZeile}
            <p className={ls.wozu}>{g ? g.wozu : POSTEN_WOZU}</p>
            {teile.length > 0 && (
              <div className={ls.rezept}>
                {teile.map((nr, i) => {
                  const ding = GEGENSTAENDE[nr]!;
                  return (
                    <span key={`${nr}-${i}`} className={ls.zutat}>
                      {i > 0 && <i>+</i>}
                      <button type="button" data-da={teilDa[i] ? '' : undefined} onClick={() => zeige(nr)} aria-label={`${ding.name}${teilDa[i] ? ', in der Tasche' : ''}`}>
                        <Siegel gruppe="gegenstaende" name={ding.id} farbe={GOLD} groesse={30} matt={!teilDa[i]} />
                      </button>
                    </span>
                  );
                })}
                <small>{teilDa.some(Boolean) ? 'Teile aus deiner Tasche werden verbaut und abgezogen.' : `Voller Preis ${g!.preis} — wer Teile schon hat, zahlt nur den Rest.`}</small>
              </div>
            )}
            {ausbau.length > 0 && (
              <div className={ls.rezept}>
                <b>Wird zu</b>
                {ausbau.map((ziel) => (
                  <button key={ziel.id} type="button" onClick={() => zeige(gegenstandNr(ziel.id))} aria-label={ziel.name}>
                    <Siegel gruppe="gegenstaende" name={ziel.id} farbe={farbeVon(ziel)} groesse={30} />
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
              Verkaufen · <Zeichen name="muenze" /> +{erloes}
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
                  `Schon ${MEISTER_MAX} Meisterstücke`
                ) : plan && !plan.platz ? (
                  'Tasche voll'
                ) : (
                  <>
                    Kaufen · <Zeichen name="muenze" /> {plan ? plan.preis : g.preis}
                  </>
                )
              ) : postenVoll ? (
                'Tasche voll'
              ) : (
                <>
                  Kaufen · <Zeichen name="muenze" /> {POSTEN.preis}
                </>
              )}
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
