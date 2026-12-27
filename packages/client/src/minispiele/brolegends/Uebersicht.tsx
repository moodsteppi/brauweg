/**
 * BroLegends: die Übersicht auf Tab. Seit dem 19.12.2026 im Vollbild und aus Glas (Tom: „Wenn ich Tab drücke,
 * soll mein ganzer Bildschirm voller Informationen sein. Mit ein bisschen Spiel im Hintergrund, dezent im
 * Glas-Look, aber wirklich viel Info. Und alles soll hoverbar sein."):
 *
 * - **Heldenblatt** (du): alle Werte, der Grundangriff, die vier Fähigkeiten mit Rang, Zahlen und Wirkarten, die
 *   Tasche, die Zustände. Ein freier Punkt lässt sich gleich hier setzen.
 * - **Elementtafel**: je Element, wie viele Steine du hast und woher, die Stufe jetzt, die nächste, die höchste —
 *   und alle Stufen mit ihrem Text. Gezählt wird nur in `elementstand.ts`.
 * - **Teams**: jeder Pinguin beider Seiten mit Stufe, Kills und Toden, Münzen, Fähigkeiten, Tasche, Elementen.
 * - **Lage**: der Vergleich (Kills, Vasallen, Münzen, Lager, Drachen, Türme), oben Zeit und Stand.
 * - **Karte**: die große Karte mit allem, was dein Team sieht.
 *
 * Jedes Bild, jede Zahl, jede Stufe hat einen Hinweis: am Rechner beim Draufzeigen, am Handy beim Antippen
 * (`Tipp.tsx`). Der Draft öffnet sich oben, sobald ein Platz frei wird. `Seite` und `Vergleichstafel` nutzt auch
 * das Endbild (`Bildschirme.tsx`).
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';

import { t } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';
import { zahl } from '../../i18n/format';
import { sieht } from './kern/blick';
import { PLATZ_NAMEN, PLATZ_TASTE, PLATZ_ULT, RANG_MAX, ZUSTAENDE, beschreibe, faehigkeit, rangAb, reichweiteWort, wirkzeitWort } from './kern/faehigkeiten';
import { ELEMENTE, ELEMENT_REIHE, type Element, elementVon, elementZeichen } from './kern/elemente';
import { BILD_X, BILD_Z, bildU, bildV, maleKarte } from './kern/kartenbild';
import { GEGENSTAENDE, WERT_INFO, WERT_REIHE, gegenstandWerte, meisterPlaetze } from './kern/laden';
import { type Held, type Welt, abklingFuer, heldMagieresistenz, heldReichweite, heldRuestung, heldSchaden, heldTakt, heldTempo, heldWerte, teamKills, xpBis, zustaende, zustandUhr } from './kern/welt';
import { ziffern } from './kern/texte';
import { faehigkeitWirkarten, gegenstandWirkarten } from './kern/wirkarten';
import { Draftkarten, Elementzaehler } from './Auswahl';
import { HOECHSTSTUFE, STEINE_HOECHSTENS, STUFEN_REIHE, elementQuellen, elementStand, grundangriff, naechsteStufe, stufeBei, stufenText } from './elementstand';
import { drachenkraftText, faehigkeitTipp, faehigkeitWerte, gegenstandTipp } from './karteninfo';
import { Siegel } from './Siegel';
import { Tippschicht, Wertmarke, Wirkmarken, tipp } from './Tipp';
import { Zeichen } from './Zeichen';
import { TEAMFARBE } from './zielhilfe';
import glas from './ansicht.module.css';
import stil from './uebersicht.module.css';

const PLAETZE = [0, 1, 2, 3] as const;

/** Ein Wert mit oder ohne Prozentzeichen, so wie die Sprache es setzt. */
const wertText = (k: (typeof WERT_REIHE)[number], v: number): string => (WERT_INFO[k].prozent ? tf('brolegends.prozent', { n: Math.round(v) }) : String(Math.round(v)));

/** Die Werte eines Pinguins: Abwehr samt Grundwert, der Rest nur, wenn Tasche oder Elemente etwas bringen. */
function wertzeilen(h: Held): { k: string; name: string; zeichen: string; wert: string; text: string }[] {
  const w = heldWerte(h);
  const zeile = (k: (typeof WERT_REIHE)[number], v: number): { k: string; name: string; zeichen: string; wert: string; text: string } => ({
    k,
    name: WERT_INFO[k].name,
    zeichen: WERT_INFO[k].zeichen,
    wert: wertText(k, v),
    text: WERT_INFO[k].text,
  });
  return [
    zeile('ruestung', heldRuestung(h)),
    zeile('magieresistenz', heldMagieresistenz(h)),
    ...WERT_REIHE.filter((k) => k !== 'leben' && k !== 'angriff' && k !== 'ruestung' && k !== 'magieresistenz' && k !== 'tempo' && w[k] > 0).map((k) => zeile(k, w[k])),
  ];
}

/** Eine Seite: ein Pinguin mit allem, was er hat. Beim eigenen lässt sich ein freier Punkt gleich setzen. */
export function Seite({ h, du, breit, lernbar, onLerne }: { h: Held; du: boolean; breit: boolean; lernbar?: (platz: number) => boolean; onLerne?: (platz: number) => void }): React.JSX.Element {
  const meister = meisterPlaetze(h.tasche);
  return (
    <section className={stil.seite} style={{ '--team': TEAMFARBE[h.team as 0 | 1] } as React.CSSProperties}>
      <header className={stil.seitenkopf}>
        <span className={stil.stufe}>{h.stufe}</span>
        <div>
          <h3>{du ? tf('brolegends.nameDu', { name: h.name }) : h.name}</h3>
          <small>
            {tn('brolegends.kills', h.kills)} · {tn('brolegends.tode', h.tode)} · <Zeichen name="muenze" /> {Math.floor(h.muenzen)}
          </small>
        </div>
        <Elementzaehler kit={h.kit} tasche={h.tasche} auto={h.auto} klein />
      </header>
      <div className={stil.lp}>
        <i style={{ width: `${(Math.max(0, h.hp) / h.maxHp) * 100}%` }} />
        <span>{h.tot ? tf('brolegends.liegt', { n: Math.ceil(h.wiederUhr) }) : `${Math.max(0, Math.round(h.hp))} / ${h.maxHp}`}</span>
      </div>
      <p className={stil.werte}>
        <span title={t('brolegends.angriff')}>
          <Zeichen name="klinge" /> {Math.round(heldSchaden(h))}
        </span>
        <span title={t('brolegends.tempo')}>
          <Zeichen name="schuhe" /> {komma(heldTempo(h))}
        </span>
        {wertzeilen(h).map((z) => (
          <span key={z.k} title={tf('brolegends.wertMit', { name: z.name, wert: z.text })}>
            <Zeichen name={z.zeichen} /> {z.wert}
          </span>
        ))}
      </p>

      <div className={stil.faehigkeiten}>
        {PLAETZE.map((platz) => {
          const f = faehigkeit(h, platz);
          const rang = h.rang[platz]!;
          const kannPunkt = du && !!f && !!lernbar?.(platz);
          if (!f) {
            return (
              <article key={platz} className={stil.karte} data-leer="">
                <span className={stil.taste}>{PLATZ_TASTE[platz]}</span>
                <p>{h.stufe < rangAb(platz, 0) ? tf('brolegends.freiAb', { n: rangAb(platz, 0) }) : du && lernbar?.(platz) ? t('brolegends.neu.unten') : t('brolegends.nichtGewaehlt')}</p>
              </article>
            );
          }
          const element = elementVon(f.id);
          const farbe = element ? ELEMENTE[element].farbe : f.farbe;
          return (
            <article key={platz} className={stil.karte} data-zu={rang === 0 ? '' : undefined} data-punkt={kannPunkt ? '' : undefined} style={{ '--farbe': farbe } as React.CSSProperties}>
              <span className={stil.bild}>
                <Siegel gruppe="faehigkeiten" name={f.id} farbe={farbe} groesse={breit ? 52 : 44} />
                <b className={stil.taste}>{PLATZ_TASTE[platz]}</b>
              </span>
              <div>
                <h4>
                  {f.name}
                  <span className={stil.pips} aria-label={tf('brolegends.rang.von', { n: rang, m: RANG_MAX })}>
                    {Array.from({ length: RANG_MAX }, (_, i) => (
                      <i key={i} data-an={i < rang ? '' : undefined} />
                    ))}
                  </span>
                </h4>
                <p>{beschreibe(f, Math.max(1, rang))}</p>
                <small>
                  {element ? `${ELEMENTE[element].name} · ` : ''}
                  {reichweiteWort(f)} · {wirkzeitWort(f)} · {tf('brolegends.abklingzeit', { n: ziffern(f.abkling[Math.max(0, rang - 1)]!) })}{platz === PLATZ_ULT ? ` · ${t('brolegends.ult')}` : ''}
                </small>
              </div>
              {kannPunkt && (
                <button type="button" className={stil.punkt} onClick={() => onLerne?.(platz)}>
                  {tf('brolegends.rang.knopf', { n: rang + 1 })}
                  {breit && <kbd>⇧ {PLATZ_TASTE[platz]}</kbd>}
                </button>
              )}
            </article>
          );
        })}
      </div>

      <div className={stil.inventar}>
        {h.tasche.map((nr, i) => {
          const g = GEGENSTAENDE[nr];
          const taste = meister.indexOf(i);
          return (
            <span key={i} className={stil.fach} data-leer={g ? undefined : ''} title={g ? tf('brolegends.wertMit', { name: g.name, wert: gegenstandWerte(g).join(', ') }) : t('brolegends.leer')}>
              {g && <Siegel gruppe="gegenstaende" name={g.id} groesse={breit ? 36 : 32} />}
              {g && taste >= 0 && <b className={stil.fachtaste}>{taste + 1}</b>}
              {g && <small>{g.name}</small>}
            </span>
          );
        })}
      </div>
    </section>
  );
}

/** Eine Zeile im Vergleich: links die eigene Zahl, rechts die des Gegners, dazwischen ein geteilter Balken. */
function Vergleich({ name, a, b, zeichen }: { name: string; a: number; b: number; zeichen: string }): React.JSX.Element {
  const summe = a + b;
  const anteil = summe > 0 ? a / summe : 0.5;
  return (
    <div className={stil.vergleich}>
      <b data-vorn={a > b ? '' : undefined}>{a}</b>
      <span>
        <Zeichen name={zeichen} /> {name}
        <i className={stil.balken}>
          <u style={{ width: `${anteil * 100}%` }} />
        </i>
      </span>
      <b data-vorn={b > a ? '' : undefined}>{b}</b>
    </div>
  );
}

/** Die Mitte: wer wie weit ist — Kills, Vasallen, verdiente Münzen, Lager, Drachen, Türme. Auch im Endbild. */
export function Vergleichstafel({ welt: w, team, glas: imGlas }: { welt: Welt; team: number; glas?: boolean }): React.JSX.Element {
  const meine = w.helden.filter((x) => x.team === team);
  const gegner = w.helden.filter((x) => x.team !== team);
  const summe = (liste: readonly Held[], k: 'vasallen' | 'lager' | 'drachen' | 'verdient'): number => Math.floor(liste.reduce((s, x) => s + x[k], 0));
  // Türme: Wer mehr gegnerische umgeworfen hat, und welche noch stehen — je Lane von außen nach innen.
  const tuerme = (seite: number): { id: number; tot: boolean }[] =>
    w.tuerme
      .filter((x) => x.team === seite)
      .slice()
      .sort((x, y) => x.lane - y.lane || x.stufe - y.stufe)
      .map((x) => ({ id: x.id, tot: x.tot }));
  const meineTuerme = tuerme(team);
  const gegnerTuerme = tuerme(1 - team);
  return (
    <div className={stil.mitte} data-glas={imGlas ? '' : undefined} style={{ '--links': TEAMFARBE[team as 0 | 1], '--rechts': TEAMFARBE[(1 - team) as 0 | 1] } as React.CSSProperties}>
      <div className={stil.teams}>
        <b style={{ color: TEAMFARBE[team as 0 | 1] }}>{meine.length > 1 ? t('brolegends.team.dein') : t('brolegends.du')}</b>
        <span>{t('brolegends.team.gegen')}</span>
        <b style={{ color: TEAMFARBE[(1 - team) as 0 | 1] }}>{gegner.length > 1 ? t('brolegends.gegner') : gegner[0]?.name}</b>
      </div>
      <Vergleich name={t('brolegends.kills')} zeichen="schwerter" a={teamKills(w, team)} b={teamKills(w, 1 - team)} />
      <Vergleich name={t('brolegends.vergleich.vasallen')} zeichen="klinge" a={summe(meine, 'vasallen')} b={summe(gegner, 'vasallen')} />
      <Vergleich name={t('brolegends.vergleich.verdient')} zeichen="muenze" a={summe(meine, 'verdient')} b={summe(gegner, 'verdient')} />
      <Vergleich name={t('brolegends.vergleich.lager')} zeichen="kraft" a={summe(meine, 'lager')} b={summe(gegner, 'lager')} />
      <Vergleich name={t('brolegends.vergleich.drachen')} zeichen="drache" a={summe(meine, 'drachen')} b={summe(gegner, 'drachen')} />
      <Vergleich name={t('brolegends.vergleich.tuerme')} zeichen="turm" a={gegnerTuerme.filter((x) => x.tot).length} b={meineTuerme.filter((x) => x.tot).length} />
      <div className={stil.turmreihen}>
        {[
          { seite: team, liste: meineTuerme },
          { seite: 1 - team, liste: gegnerTuerme },
        ].map(({ seite, liste }) => (
          <p key={seite} style={{ '--team': TEAMFARBE[seite as 0 | 1] } as React.CSSProperties}>
            <small>{seite === team ? t('brolegends.vergleich.deineTuerme') : t('brolegends.vergleich.ihreTuerme')}</small>
            {liste.map((x) => (
              <i key={x.id} data-tot={x.tot ? '' : undefined} />
            ))}
          </p>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Die Übersicht im Vollbild (Tom, 19.12.2026)
// ---------------------------------------------------------------------------

const uhrzeit = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Feste Nachkommastellen in der aktiven Sprache. Gerundet wird mit `toFixed`: `Intl` rundet Grenzfälle anders. */
const komma = (x: number, stellen = 1): string => zahl(Number(x.toFixed(stellen)), { minimumFractionDigits: stellen, maximumFractionDigits: stellen, useGrouping: false });
const farbeVon = (id: string, sonst: string): string => {
  const e = elementVon(id);
  return e ? ELEMENTE[e].farbe : sonst;
};

/** Lange Wertnamen (Fähigkeitstempo, Magieresistenz) dürfen an der Fuge umbrechen, statt abgeschnitten zu werden. */
const trennbar = (name: string): string => name.replace(/(.)(tempo|resistenz|stärke|raub)$/, '$1\u00AD$2');

/** Alle Werte aus `WERT_INFO`, wie sie für diesen Pinguin gerade gelten — auch die, die noch null sind. */
function alleWerte(h: Held): { k: (typeof WERT_REIHE)[number]; wert: string; leer: boolean; text: string }[] {
  const w = heldWerte(h);
  return WERT_REIHE.map((k) => {
    const info = WERT_INFO[k];
    switch (k) {
      case 'leben':
        return { k, wert: String(h.maxHp), leer: false, text: info.text };
      case 'angriff':
        return { k, wert: String(Math.round(heldSchaden(h))), leer: false, text: info.text };
      case 'ruestung':
        return { k, wert: String(Math.round(heldRuestung(h))), leer: false, text: info.text };
      case 'magieresistenz':
        return { k, wert: String(Math.round(heldMagieresistenz(h))), leer: false, text: info.text };
      case 'tempo':
        return { k, wert: komma(heldTempo(h)), leer: false, text: `${info.text}\n${tf('brolegends.wert.tempo', { n: Math.round(w.tempo) })}` };
      case 'angriffstempo':
        return { k, wert: wertText(k, w[k]), leer: w[k] <= 0, text: `${info.text}\n${tf('brolegends.wert.takt', { n: komma(heldTakt(h), 2) })}` };
      default:
        return { k, wert: wertText(k, w[k]), leer: w[k] <= 0, text: info.text };
    }
  });
}

/** Die Rangpunkte einer Fähigkeit. */
function Pips({ rang }: { rang: number }): React.JSX.Element {
  return (
    <span className={glas.pips} aria-label={tf('brolegends.rang.von', { n: rang, m: RANG_MAX })}>
      {Array.from({ length: RANG_MAX }, (_, i) => (
        <i key={i} data-an={i < rang ? '' : undefined} />
      ))}
    </span>
  );
}

/** Ein Element als Bild in der Größe, in der man es erkennt. */
function Elementbild({ e, groesse, matt }: { e: Element; groesse: number; matt?: boolean }): React.JSX.Element {
  return <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={ELEMENTE[e].farbe} groesse={groesse} {...(matt ? { matt } : {})} />;
}

/** Die Zustände eines Pinguins, jeder mit Restzeit und Hinweis. */
function Zustandsmarken({ h }: { h: Held }): React.JSX.Element {
  return (
    <>
      {zustaende(h).map((z) => (
        <em key={z} className={glas.zustand} style={{ '--farbe': ZUSTAENDE[z].farbe } as React.CSSProperties} {...tipp(ZUSTAENDE[z].wort, `${ZUSTAENDE[z].text}\n${tf('brolegends.zustaende.noch', { n: komma(zustandUhr(h, z)) })}`, { farbe: ZUSTAENDE[z].farbe })}>
          {ZUSTAENDE[z].wort} {Math.ceil(zustandUhr(h, z))}
        </em>
      ))}
    </>
  );
}

/** Das Heldenblatt: der eigene Pinguin mit allem. */
function Heldenblatt({ h, breit, lernbar, onLerne }: { h: Held; breit: boolean; lernbar: (platz: number) => boolean; onLerne: (platz: number) => void }): React.JSX.Element {
  const meister = meisterPlaetze(h.tasche);
  const angriff = grundangriff(h);
  const bis = xpBis(h.stufe);
  return (
    <section className={`${glas.feld} ${glas.ich}`} style={{ '--team': TEAMFARBE[h.team as 0 | 1] } as React.CSSProperties}>
      <header className={glas.heldkopf}>
        <span className={glas.stufe} {...tipp(tf('brolegends.stufe', { n: h.stufe }), bis > 0 ? tf('brolegends.blatt.erfahrung', { n: Math.floor(h.xp), m: bis }) : t('brolegends.blatt.stufeVoll'))}>
          {h.stufe}
        </span>
        <div className={glas.heldname}>
          <b>{h.name}</b>
          <small>
            <span {...tipp(t('brolegends.blatt.kills'), t('brolegends.blatt.kills.text'))}>
              <Zeichen name="schwerter" /> {h.kills} / {h.tode}
            </span>
            <span {...tipp(t('brolegends.blatt.muenzen'), tf('brolegends.blatt.muenzen.text', { n: Math.floor(h.muenzen), m: Math.floor(h.verdient) }))}>
              <Zeichen name="muenze" /> {Math.floor(h.muenzen)}
            </span>
            <span {...tipp(t('brolegends.blatt.beute'), t('brolegends.blatt.beute.text'))}>
              <Zeichen name="klinge" /> {h.vasallen} · <Zeichen name="kraft" /> {h.lager} · <Zeichen name="drache" /> {h.drachen}
            </span>
          </small>
        </div>
      </header>
      <div className={glas.lp} {...tipp(t('brolegends.leben'), h.tot ? tf('brolegends.leben.duLiegst', { n: Math.ceil(h.wiederUhr) }) : `${tf('brolegends.leben.von', { n: Math.max(0, Math.round(h.hp)), m: h.maxHp })}${h.schild > 0 ? `\n${tf('brolegends.leben.schild', { n: Math.round(h.schild) })}` : ''}`)}>
        <i style={{ width: `${(Math.max(0, h.hp) / h.maxHp) * 100}%` }} />
        <span>{h.tot ? tf('brolegends.liegt', { n: Math.ceil(h.wiederUhr) }) : `${Math.max(0, Math.round(h.hp))} / ${h.maxHp}`}</span>
      </div>

      <div className={glas.wertgitter}>
        {alleWerte(h).map((z) => (
          <span key={z.k} className={glas.wertzelle} data-leer={z.leer ? '' : undefined} {...tipp(tf('brolegends.wertMit', { name: WERT_INFO[z.k].name, wert: z.wert }), z.text)}>
            <Zeichen name={WERT_INFO[z.k].zeichen} />
            <b>{z.wert}</b>
            <small>{trennbar(WERT_INFO[z.k].name)}</small>
          </span>
        ))}
      </div>

      {/* >>> PLATZ FÜR DEN AUTO-ANGRIFF <<< Name, Zeichen und Element kommen aus `grundangriff` (elementstand.ts). */}
      <div className={glas.angriff} data-platz="auto-angriff" {...tipp(angriff?.name ?? t('brolegends.grundangriff'), `${tf('brolegends.grundangriff.text', { schaden: Math.round(heldSchaden(h)), takt: komma(heldTakt(h), 2), weite: komma(heldReichweite(h)) })}\n${angriff ? tf('brolegends.grundangriff.stein', { el: ELEMENTE[angriff.element].name }) : t('brolegends.grundangriff.keinElement')}`)}>
        <span className={glas.angriffbild}>
          <Zeichen name={angriff?.zeichen ?? 'schwert'} />
        </span>
        <b>{angriff?.name ?? t('brolegends.grundangriff')}</b>
        <span className={glas.marken}>
          <Wertmarke zeichen="funken" wert={String(Math.round(heldSchaden(h)))} name={t('brolegends.schaden')} farbe="#ffb37a" />
          <Wertmarke zeichen="sanduhr" wert={tf('brolegends.kern.sekunden', { n: komma(heldTakt(h), 2) })} name={t('brolegends.takt')} text={t('brolegends.grundangriff.takt')} farbe="#9fd0ff" />
          <Wertmarke zeichen="weite" wert={tf('brolegends.kern.meter', { n: komma(heldReichweite(h)) })} name={t('brolegends.reichweite')} farbe="#b6f08a" />
        </span>
        {angriff ? <Elementbild e={angriff.element} groesse={30} /> : <i className={glas.ohneElement} aria-label={t('brolegends.ohneElement')} />}
      </div>

      <div className={glas.faehigkeiten}>
        {PLAETZE.map((platz) => {
          const f = faehigkeit(h, platz);
          const rang = h.rang[platz]!;
          const kannPunkt = !!f && lernbar(platz);
          if (!f) {
            return (
              <article key={platz} className={glas.zauber} data-leer="">
                <span className={glas.leerbild}>
                  <b className={glas.taste}>{PLATZ_TASTE[platz]}</b>
                </span>
                <p>{h.stufe < rangAb(platz, 0) ? tf('brolegends.freiAb.platz', { platz: PLATZ_NAMEN[platz]!, n: rangAb(platz, 0) }) : lernbar(platz) ? t('brolegends.neu.oben') : t('brolegends.nichtGewaehlt')}</p>
              </article>
            );
          }
          const element = elementVon(f.id);
          const farbe = element ? ELEMENTE[element].farbe : f.farbe;
          const arten = faehigkeitWirkarten(f);
          return (
            <article key={platz} className={glas.zauber} data-zu={rang === 0 ? '' : undefined} data-punkt={kannPunkt ? '' : undefined} style={{ '--farbe': farbe } as React.CSSProperties}>
              <span className={glas.zauberbild} {...tipp(tf('brolegends.rang.name', { name: f.name, n: rang, m: RANG_MAX }), faehigkeitTipp(f, rang), { farbe, arten })}>
                <Siegel gruppe="faehigkeiten" name={f.id} farbe={farbe} groesse={breit ? 58 : 54} />
                <b className={glas.taste}>{PLATZ_TASTE[platz]}</b>
              </span>
              <div className={glas.zaubertext}>
                <h4>
                  <span {...tipp(tf('brolegends.rang.name', { name: f.name, n: rang, m: RANG_MAX }), faehigkeitTipp(f, rang), { farbe, arten })}>{f.name}</span>
                  <Pips rang={rang} />
                  {element && (
                    <span className={glas.zauberelement} {...tipp(ELEMENTE[element].name, tf('brolegends.grundangriff.stein', { el: ELEMENTE[element].name }), { farbe })}>
                      <Elementbild e={element} groesse={26} />
                    </span>
                  )}
                  {kannPunkt && (
                    <button type="button" className={glas.punkt} onClick={() => onLerne(platz)}>
                      {tf('brolegends.rang.knopf', { n: rang + 1 })}
                      {breit && <kbd>⇧ {PLATZ_TASTE[platz]}</kbd>}
                    </button>
                  )}
                </h4>
                <span className={glas.marken}>
                  {faehigkeitWerte(f, rang, abklingFuer(h, platz, f.abkling[Math.max(0, rang - 1)]!)).map((m) => (
                    <Wertmarke key={m.name} {...m} />
                  ))}
                </span>
                <Wirkmarken arten={arten} wort />
              </div>
            </article>
          );
        })}
      </div>

      <div className={glas.tasche}>
        {h.tasche.map((nr, i) => {
          const g = GEGENSTAENDE[nr];
          const taste = meister.indexOf(i);
          if (!g) return <span key={i} className={glas.fach} data-leer="" {...tipp(t('brolegends.tasche.leererPlatz'), t('brolegends.tasche.leererPlatz.text'))} />;
          const bereit = g.aktiv ? (h.aktivAbkling[i] ?? 0) : 0;
          return (
            <span key={i} className={glas.fach} {...tipp(g.name, `${gegenstandTipp(g)}${g.aktiv && taste >= 0 ? `\n\n${bereit > 0 ? tf('brolegends.tasche.tasteIn', { n: taste + 1, s: Math.ceil(bereit) }) : tf('brolegends.tasche.taste', { n: taste + 1 })}` : ''}`, { farbe: g.element ? ELEMENTE[g.element].farbe : undefined, arten: gegenstandWirkarten(g) })}>
              <Siegel gruppe="gegenstaende" name={g.id} groesse={breit ? 46 : 44} />
              {taste >= 0 && g.aktiv && <b className={glas.taste}>{taste + 1}</b>}
              {g.element && (
                <i className={glas.fachelement}>
                  <Elementbild e={g.element} groesse={20} />
                </i>
              )}
            </span>
          );
        })}
        <span className={glas.fach} data-posten="" data-leer={h.posten > 0 ? undefined : ''} {...tipp(tf('brolegends.posten.zahl', { n: h.posten }), t('brolegends.posten.text'))}>
          <Zeichen name="auge" />
          <b className={glas.taste}>{h.posten}</b>
        </span>
      </div>

      <div className={glas.zustaende}>
        <small>{t('brolegends.zustaende')}</small>
        {zustaende(h).length === 0 && h.schild <= 0 && h.drache <= 0 && <span className={glas.keine}>{t('brolegends.zustaende.keine')}</span>}
        <Zustandsmarken h={h} />
        {h.schild > 0 && (
          <em className={glas.zustand} style={{ '--farbe': '#e8f7ff' } as React.CSSProperties} {...tipp(t('brolegends.schild'), tf('brolegends.schild.text', { n: Math.round(h.schild) }))}>
            {tf('brolegends.schild.zahl', { n: Math.round(h.schild) })}
          </em>
        )}
        {h.drache > 0 && (
          <em className={glas.zustand} style={{ '--farbe': '#a37bff' } as React.CSSProperties} {...tipp(tf('brolegends.drachenkraft.mal', { n: h.drache }), drachenkraftText(h.drache))}>
            {tf('brolegends.drachenkraft', { n: h.drache })}
          </em>
        )}
      </div>
    </section>
  );
}

/** Die Elementtafel: je Element der Stand, woher er kommt, und alle Stufen — gezeichnet aus `STUFEN` und `bonusText`. */
function Elementtafel({ h, breit }: { h: Held; breit: boolean }): React.JSX.Element {
  const stand = elementStand(h);
  const angriff = grundangriff(h);
  // Was man hat, steht offen da; den Rest klappt ein Tipp auf.
  const [auf, setAuf] = useState<Partial<Record<Element, boolean>>>({});
  return (
    <section className={`${glas.feld} ${glas.elemente}`}>
      <h3>
        {t('brolegends.tafel')}
        <small>{tf('brolegends.tafel.stufen', { liste: STUFEN_REIHE.join(', '), n: STEINE_HOECHSTENS })}</small>
      </h3>
      {/* >>> PLATZ FÜR DEN AUTO-ANGRIFF <<< Sobald `grundangriff` (elementstand.ts) ein Element liefert, steht es hier. */}
      <p className={glas.angriffzeile} data-platz="auto-angriff" data-leer={angriff ? undefined : ''} {...tipp(t('brolegends.grundangriff'), angriff ? tf('brolegends.tafel.auto', { name: angriff.name, el: ELEMENTE[angriff.element].name }) : t('brolegends.tafel.autoLeer'))}>
        <Zeichen name={angriff?.zeichen ?? 'schwert'} />
        <span>{angriff ? tf('brolegends.wertMit', { name: angriff.name, wert: ELEMENTE[angriff.element].name }) : t('brolegends.tafel.autoOhne')}</span>
        {angriff && <Elementbild e={angriff.element} groesse={22} />}
      </p>
      {ELEMENT_REIHE.map((e) => {
        const n = stand[e];
        const info = ELEMENTE[e];
        const jetzt = stufeBei(n);
        const naechste = naechsteStufe(n);
        const quellen = elementQuellen(h, e);
        const offen = auf[e] ?? n > 0;
        return (
          <article key={e} className={glas.element} data-fehlt={n === 0 ? '' : undefined} data-offen={offen ? '' : undefined} style={{ '--farbe': info.farbe } as React.CSSProperties}>
            <button type="button" className={glas.elementkopf} aria-expanded={offen} onClick={() => setAuf((alt) => ({ ...alt, [e]: !offen }))}>
              <Elementbild e={e} groesse={breit ? 48 : 46} matt={n === 0} />
              <span className={glas.elementname}>
                <b>{info.name}</b>
                <small>{info.kurz}</small>
              </span>
              <span className={glas.steine} aria-label={tf('brolegends.tafel.steine', { n, m: STEINE_HOECHSTENS })}>
                {Array.from({ length: STEINE_HOECHSTENS }, (_, i) => (
                  <i key={i} data-an={i < n ? '' : undefined} data-stufe={STUFEN_REIHE.includes(i + 1) ? '' : undefined} />
                ))}
              </span>
              <b className={glas.anzahl} {...tipp(tf('brolegends.tafel.steineName', { el: info.name, n, m: STEINE_HOECHSTENS }), `${jetzt ? tf('brolegends.tafel.jetztStufe', { n: jetzt, bonus: stufenText(e, jetzt) }) : t('brolegends.tafel.keineStufe')}\n\n${naechste ? tf('brolegends.tafel.naechsteStufe', { n: naechste, x: naechste - n, bonus: stufenText(e, naechste) }) : t('brolegends.tafel.voll')}\n\n${tf('brolegends.tafel.hoechsteStufe', { n: HOECHSTSTUFE })}`, { farbe: info.farbe })}>
                {n}
                <small> / {STEINE_HOECHSTENS}</small>
              </b>
            </button>
            <div className={glas.elementstand} hidden={!offen}>
              <span data-art="jetzt" {...tipp(tf('brolegends.tafel.titelJetzt', { el: info.name }), jetzt ? stufenText(e, jetzt) : tf('brolegends.tafel.keineStufeAb', { n: STUFEN_REIHE[0]! }), { farbe: info.farbe })}>
                <small>{t('brolegends.tafel.jetzt')}</small>
                <b>{jetzt ? tf('brolegends.tafel.stufe', { n: jetzt }) : t('brolegends.tafel.keine')}</b>
              </span>
              <span data-art="naechste" {...tipp(tf('brolegends.tafel.titelNaechste', { el: info.name }), naechste ? tn('brolegends.tafel.bisNaechste', naechste - n, { stufe: naechste, bonus: stufenText(e, naechste) }) : t('brolegends.tafel.duHastAlles'), { farbe: info.farbe })}>
                <small>{t('brolegends.tafel.naechste')}</small>
                <b>{naechste ? tf('brolegends.tafel.stufeNoch', { n: naechste, x: naechste - n }) : t('brolegends.tafel.erreicht')}</b>
              </span>
              <span data-art="hoechste" {...tipp(tf('brolegends.tafel.titelHoechste', { el: info.name }), tf('brolegends.tafel.stufeText', { n: HOECHSTSTUFE, bonus: stufenText(e, HOECHSTSTUFE) }), { farbe: info.farbe })}>
                <small>{t('brolegends.tafel.hoechste')}</small>
                <b>{tf('brolegends.tafel.stufe', { n: HOECHSTSTUFE })}</b>
              </span>
              {quellen.length > 0 && (
                <span className={glas.quellen}>
                  {quellen.map((q) => (
                    <i key={`${q.art}-${q.id}`} {...tipp(q.name, tf(`brolegends.tafel.quelle.${q.art}`, { el: info.name }), { farbe: info.farbe })}>
                      {q.art === 'angriff' ? <Zeichen name={q.id} /> : <Siegel gruppe={q.art === 'faehigkeit' ? 'faehigkeiten' : 'gegenstaende'} name={q.id} farbe={info.farbe} groesse={30} />}
                    </i>
                  ))}
                </span>
              )}
            </div>
            {offen && (
              <ol className={glas.stufen}>
                {STUFEN_REIHE.map((s) => (
                  <li key={s} data-an={n >= s ? '' : undefined} data-naechste={s === naechste ? '' : undefined} {...tipp(tf('brolegends.tafel.stufeName', { el: info.name, n: s }), `${stufenText(e, s)}\n\n${n >= s ? t('brolegends.tafel.erreicht.satz') : tn('brolegends.tafel.noch', s - n)}`, { farbe: info.farbe })}>
                    <b>{s}</b>
                    <span>{stufenText(e, s)}</span>
                  </li>
                ))}
              </ol>
            )}
          </article>
        );
      })}
    </section>
  );
}

/** Ein Pinguin in der Teamliste: knapp, aber mit allem — jedes Bild hat seinen Hinweis. */
function Heldenzeile({ h, du, breit }: { h: Held; du: boolean; breit: boolean }): React.JSX.Element {
  const stand = elementStand(h);
  const meister = meisterPlaetze(h.tasche);
  const kante = breit ? 42 : 44;
  return (
    <article className={glas.zeile} data-du={du ? '' : undefined} data-tot={h.tot ? '' : undefined} style={{ '--team': TEAMFARBE[h.team as 0 | 1] } as React.CSSProperties}>
      <header>
        <span className={glas.stufe} data-klein="" {...tipp(tf('brolegends.stufe', { n: h.stufe }))}>
          {h.stufe}
        </span>
        <b className={glas.name}>
          {h.name}
          {du && <i>{t('brolegends.zeile.du')}</i>}
        </b>
        <span {...tipp(t('brolegends.zeile.kills'), t('brolegends.zeile.kills.text'))}>
          <Zeichen name="schwerter" /> {h.kills} / {h.tode}
        </span>
        <span {...tipp(t('brolegends.blatt.muenzen'), tf('brolegends.zeile.muenzen.text', { n: Math.floor(h.muenzen), m: Math.floor(h.verdient) }))}>
          <Zeichen name="muenze" /> {Math.floor(h.muenzen)}
        </span>
      </header>
      <div className={glas.lp} data-schmal="" {...tipp(t('brolegends.leben'), h.tot ? tf('brolegends.leben.liegt', { n: Math.ceil(h.wiederUhr) }) : tf('brolegends.leben.von', { n: Math.max(0, Math.round(h.hp)), m: h.maxHp }))}>
        <i style={{ width: `${(Math.max(0, h.hp) / h.maxHp) * 100}%` }} />
        <span>{h.tot ? tf('brolegends.liegt', { n: Math.ceil(h.wiederUhr) }) : `${Math.max(0, Math.round(h.hp))} / ${h.maxHp}`}</span>
      </div>
      {/* Die eigenen stehen im Heldenblatt. Auf kurzen Handys nennt nur diese Zeile, wie lange ein Gegner noch betäubt oder geschützt ist. */}
      {!du && !h.tot && zustaende(h).length > 0 && (
        <div className={glas.zustaende}>
          <Zustandsmarken h={h} />
        </div>
      )}
      <div className={glas.kacheln}>
        {PLAETZE.map((platz) => {
          const f = faehigkeit(h, platz);
          if (!f) return <span key={platz} className={glas.kachel} data-leer="" style={{ '--kante': `${kante}px` } as React.CSSProperties} {...tipp(tf('brolegends.zeile.platz', { platz: PLATZ_NAMEN[platz]!, taste: PLATZ_TASTE[platz]! }), h.stufe < rangAb(platz, 0) ? tf('brolegends.freiAb.satz', { n: rangAb(platz, 0) }) : t('brolegends.nichtGewaehlt.satz'))} />;
          const rang = h.rang[platz]!;
          const farbe = farbeVon(f.id, f.farbe);
          return (
            <span key={platz} className={glas.kachel} data-zu={rang === 0 ? '' : undefined} style={{ '--kante': `${kante}px`, '--farbe': farbe } as React.CSSProperties} {...tipp(tf('brolegends.rang.name', { name: f.name, n: rang, m: RANG_MAX }), faehigkeitTipp(f, rang), { farbe, arten: faehigkeitWirkarten(f) })}>
              <Siegel gruppe="faehigkeiten" name={f.id} farbe={farbe} groesse={kante} />
              <Pips rang={rang} />
            </span>
          );
        })}
        <span className={glas.zeilenelemente}>
          {ELEMENT_REIHE.filter((e) => stand[e] > 0).map((e) => (
            <span key={e} className={glas.elchip} style={{ '--farbe': ELEMENTE[e].farbe } as React.CSSProperties} {...tipp(tf('brolegends.tafel.steineKurz', { el: ELEMENTE[e].name, n: stand[e], m: STEINE_HOECHSTENS }), stufeBei(stand[e]) ? tf('brolegends.wertMit', { name: tf('brolegends.tafel.stufe', { n: stufeBei(stand[e]) }), wert: stufenText(e, stufeBei(stand[e])) }) : tf('brolegends.tafel.keineStufeAb', { n: STUFEN_REIHE[0]! }), { farbe: ELEMENTE[e].farbe })}>
              <Elementbild e={e} groesse={30} />
              <b>{stand[e]}</b>
            </span>
          ))}
        </span>
      </div>
      <div className={glas.kacheln}>
        {h.tasche.map((nr, i) => {
          const g = GEGENSTAENDE[nr];
          if (!g) return <span key={i} className={glas.kachel} data-leer="" data-ding="" style={{ '--kante': `${kante}px` } as React.CSSProperties} />;
          return (
            <span key={i} className={glas.kachel} data-ding="" style={{ '--kante': `${kante}px` } as React.CSSProperties} {...tipp(g.name, gegenstandTipp(g), { farbe: g.element ? ELEMENTE[g.element].farbe : undefined, arten: gegenstandWirkarten(g) })}>
              <Siegel gruppe="gegenstaende" name={g.id} groesse={kante} />
              {meister.includes(i) && g.aktiv && <b className={glas.taste}>{meister.indexOf(i) + 1}</b>}
            </span>
          );
        })}
      </div>
    </article>
  );
}

/** Breite der großen Karte in CSS-Pixeln; die Höhe folgt dem Kartenbild (3:4, seit das Feld mit dem Außendschungel 84 m breit ist). */
const KARTE_B = 240;
const KARTE_H = Math.round((KARTE_B * BILD_Z) / BILD_X);

/** Die große Karte: alles, was das eigene Team sieht. Team 0 sieht sie gedreht — oben ist immer der Gegner. */
function Grosskarte({ welt: w, team, ich }: { welt: Welt; team: number; ich: Held }): React.JSX.Element {
  const leinwand = useRef<HTMLCanvasElement>(null);
  const grund = useMemo(() => {
    const c = document.createElement('canvas');
    maleKarte(c, KARTE_B * 2, KARTE_H * 2);
    return c;
  }, []);
  // Nach jedem Zeichnen der Übersicht neu: Die Welt ist dieselbe, nur weiter.
  useEffect(() => {
    const c = leinwand.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const b = c.width;
    const hh = c.height;
    const s = b / 200;
    g.clearRect(0, 0, b, hh);
    g.drawImage(grund, 0, 0, b, hh);
    const X = (x: number): number => bildU(x) * b;
    const Z = (z: number): number => bildV(z) * hh;
    const punkt = (x: number, z: number, r: number, f: string, rand = false): void => {
      g.beginPath();
      g.arc(X(x), Z(z), r * s, 0, Math.PI * 2);
      g.fillStyle = f;
      g.fill();
      if (rand) {
        g.lineWidth = 2 * s;
        g.strokeStyle = '#ffffff';
        g.stroke();
      }
    };
    for (const turm of w.tuerme) {
      if (turm.tot) continue;
      const k = 5 * s;
      g.fillStyle = TEAMFARBE[turm.team as 0 | 1];
      g.fillRect(X(turm.x) - k, Z(turm.z) - k, 2 * k, 2 * k);
      g.strokeStyle = '#0b1a2a';
      g.lineWidth = 1.5 * s;
      g.strokeRect(X(turm.x) - k, Z(turm.z) - k, 2 * k, 2 * k);
    }
    for (const n of w.nexus) if (!n.tot) punkt(n.x, n.z, 9, TEAMFARBE[n.team as 0 | 1], true);
    for (const m of w.monster) if (!m.tot) punkt(m.x, m.z, m.typ === 'drache' ? 7 : 4, m.typ === 'drache' ? '#a37bff' : '#f2c94c');
    for (const p of w.posten) if (sieht(w, team, p)) punkt(p.x, p.z, 3.4, '#ffe27a', true);
    for (const v of w.vasallen) if (sieht(w, team, v)) punkt(v.x, v.z, 2.6, TEAMFARBE[v.team as 0 | 1]);
    for (const x of w.helden) if (!x.tot && sieht(w, team, x)) punkt(x.x, x.z, x === ich ? 8.5 : 7, x === ich ? '#ffe27a' : TEAMFARBE[x.team as 0 | 1], true);
  });
  const zeichen: { id: string; name: string; farbe: string; form: 'rund' | 'eck'; text: string }[] = [
    { id: 'du', name: t('brolegends.du'), farbe: '#ffe27a', form: 'rund', text: t('brolegends.karte.du') },
    { id: 'team', name: t('brolegends.team.dein'), farbe: TEAMFARBE[team as 0 | 1], form: 'rund', text: t('brolegends.karte.team') },
    { id: 'gegner', name: t('brolegends.gegner'), farbe: TEAMFARBE[(1 - team) as 0 | 1], form: 'rund', text: t('brolegends.karte.gegner') },
    { id: 'turm', name: t('brolegends.karte.turm'), farbe: '#c9d6e8', form: 'eck', text: t('brolegends.karte.turm.text') },
    { id: 'lager', name: t('brolegends.karte.lager'), farbe: '#f2c94c', form: 'rund', text: t('brolegends.karte.lager.text') },
    { id: 'drache', name: t('brolegends.karte.drache'), farbe: '#a37bff', form: 'rund', text: t('brolegends.karte.drache.text') },
  ];
  return (
    <section className={`${glas.feld} ${glas.karte}`}>
      <h3>{t('brolegends.karte')}</h3>
      <div className={glas.kartenrahmen}>
        <canvas ref={leinwand} width={KARTE_B * 2} height={KARTE_H * 2} style={{ transform: team === 0 ? 'rotate(180deg)' : undefined }} aria-label={t('brolegends.karte')} data-welt={`${BILD_X}x${BILD_Z}`} />
        <ul className={glas.legende}>
          {zeichen.map((z) => (
            <li key={z.id} {...tipp(z.name, z.text, { farbe: z.farbe })}>
              <i data-form={z.form} style={{ background: z.farbe }} />
              {z.name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export interface UebersichtProps {
  welt: Welt;
  ich: Held;
  breit: boolean;
  /** Per Tab gehalten: schließt beim Loslassen, sonst gibt es ein Kreuz. */
  gehalten: boolean;
  /** Der Platz, für den gerade eine neue Fähigkeit zu wählen ist (−1 = keiner). */
  draftPlatz: number;
  lernbar: (platz: number) => boolean;
  onWaehle: (platz: number, id: string) => void;
  onLerne: (platz: number) => void;
  onZu: () => void;
}

export function Uebersicht({ welt: w, ich, breit, gehalten, draftPlatz, lernbar, onWaehle, onLerne, onZu }: UebersichtProps): React.JSX.Element {
  const blatt = useRef<HTMLDivElement>(null);
  const team = ich.team;
  const meine = w.helden.filter((x) => x.team === team);
  const gegner = w.helden.filter((x) => x.team !== team);
  const gefallen = (seite: number): number => w.tuerme.filter((x) => x.team === seite && x.tot).length;
  return (
    <div ref={blatt} className={glas.grund} role="dialog" aria-label={t('brolegends.uebersicht')} data-gehalten={gehalten ? '' : undefined} data-breit={breit ? '' : undefined}>
      <header className={glas.kopf}>
        <h2>{t('brolegends.uebersicht')}</h2>
        <div className={glas.stand}>
          <span {...tipp(t('brolegends.uebersicht.zeit'), t('brolegends.uebersicht.zeit.text'))}>
            <Zeichen name="uhr" /> <b>{uhrzeit(w.zeit)}</b>
          </span>
          <span {...tipp(t('brolegends.kills'), tf('brolegends.uebersicht.kills.text', { n: w.killZiel }))}>
            <Zeichen name="schwerter" />{' '}
            <b>
              <u style={{ color: TEAMFARBE[team as 0 | 1] }}>{teamKills(w, team)}</u> : <u style={{ color: TEAMFARBE[(1 - team) as 0 | 1] }}>{teamKills(w, 1 - team)}</u>
            </b>
            <small>{tf('brolegends.uebersicht.bis', { n: w.killZiel })}</small>
          </span>
          <span {...tipp(t('brolegends.uebersicht.tuerme'), t('brolegends.uebersicht.tuerme.text'))}>
            <Zeichen name="turm" />{' '}
            <b>
              <u style={{ color: TEAMFARBE[team as 0 | 1] }}>{gefallen(1 - team)}</u> : <u style={{ color: TEAMFARBE[(1 - team) as 0 | 1] }}>{gefallen(team)}</u>
            </b>
          </span>
        </div>
        <span className={glas.hilfe}>{breit ? (gehalten ? t('brolegends.uebersicht.hilfe.gehalten') : t('brolegends.uebersicht.hilfe.offen')) : t('brolegends.uebersicht.hilfe.hand')}</span>
        {!gehalten && (
          <button type="button" className={glas.zu} onClick={onZu} aria-label={t('brolegends.uebersicht.schliessen')}>
            ✕
          </button>
        )}
      </header>

      {draftPlatz >= 0 && (
        <section className={glas.draft}>
          <h3>
            {draftPlatz === PLATZ_ULT ? t('brolegends.draft.ult') : tf('brolegends.draft.neuAuf', { taste: PLATZ_TASTE[draftPlatz]! })}
            <span>{breit ? t('brolegends.draft.klicken') : t('brolegends.draft.antippen')}</span>
          </h3>
          <Draftkarten held={ich} saat={w.saat} platz={draftPlatz} breit={breit} onWaehle={(id) => onWaehle(draftPlatz, id)} />
        </section>
      )}

      <div className={glas.raster}>
        <Heldenblatt h={ich} breit={breit} lernbar={lernbar} onLerne={onLerne} />
        <Elementtafel h={ich} breit={breit} />
        <section className={`${glas.feld} ${glas.teams}`}>
          <h3>
            {meine.length > 1 ? t('brolegends.team.dein') : t('brolegends.du')}
            <small>{tn('brolegends.kills', teamKills(w, team))}</small>
          </h3>
          {meine.map((x) => (
            <Heldenzeile key={x.sitz} h={x} du={x === ich} breit={breit} />
          ))}
          <h3>
            {gegner.length > 1 ? t('brolegends.gegner') : t('brolegends.ende.gegnerEiner')}
            <small>{tn('brolegends.kills', teamKills(w, 1 - team))}</small>
          </h3>
          {gegner.map((x) => (
            <Heldenzeile key={x.sitz} h={x} du={false} breit={breit} />
          ))}
        </section>
        <div className={glas.lage}>
          <Vergleichstafel welt={w} team={team} glas />
        </div>
        <Grosskarte welt={w} team={team} ich={ich} />
      </div>
      <Tippschicht wurzel={blatt} />
    </div>
  );
}
