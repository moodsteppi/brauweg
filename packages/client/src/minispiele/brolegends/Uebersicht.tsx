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

import { sieht } from './kern/blick';
import { PLATZ_NAMEN, PLATZ_TASTE, PLATZ_ULT, RANG_MAX, ZUSTAENDE, beschreibe, faehigkeit, rangAb, reichweiteWort, wirkzeitWort } from './kern/faehigkeiten';
import { ELEMENTE, ELEMENT_REIHE, type Element, elementVon, elementZeichen } from './kern/elemente';
import { BILD_X, BILD_Z, bildU, bildV, maleKarte } from './kern/kartenbild';
import { GEGENSTAENDE, WERT_INFO, WERT_REIHE, gegenstandWerte, meisterPlaetze } from './kern/laden';
import { type Held, type Welt, abklingFuer, heldMagieresistenz, heldReichweite, heldRuestung, heldSchaden, heldTakt, heldTempo, heldWerte, teamKills, xpBis, zustaende, zustandUhr } from './kern/welt';
import { faehigkeitWirkarten, gegenstandWirkarten } from './kern/wirkarten';
import { Draftkarten, Elementzaehler } from './Auswahl';
import { HOECHSTSTUFE, STEINE_HOECHSTENS, STUFEN_REIHE, elementQuellen, elementStand, grundangriff, naechsteStufe, stufeBei, stufenText } from './elementstand';
import { faehigkeitTipp, faehigkeitWerte, gegenstandTipp } from './karteninfo';
import { Siegel } from './Siegel';
import { Tippschicht, Wertmarke, Wirkmarken, tipp } from './Tipp';
import { Zeichen } from './Zeichen';
import { TEAMFARBE } from './zielhilfe';
import glas from './ansicht.module.css';
import stil from './uebersicht.module.css';

const PLAETZE = [0, 1, 2, 3] as const;

/** Die Werte eines Pinguins: Abwehr samt Grundwert, der Rest nur, wenn Tasche oder Elemente etwas bringen. */
function wertzeilen(h: Held): { name: string; zeichen: string; wert: string; text: string }[] {
  const w = heldWerte(h);
  const zeile = (k: (typeof WERT_REIHE)[number], v: number): { name: string; zeichen: string; wert: string; text: string } => ({
    name: WERT_INFO[k].name,
    zeichen: WERT_INFO[k].zeichen,
    wert: `${Math.round(v)}${WERT_INFO[k].prozent ? ' %' : ''}`,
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
          <h3>{du ? `${h.name} (du)` : h.name}</h3>
          <small>
            {h.kills} Kills · {h.tode} Tode · <Zeichen name="muenze" /> {Math.floor(h.muenzen)}
          </small>
        </div>
        <Elementzaehler kit={h.kit} tasche={h.tasche} auto={h.auto} klein />
      </header>
      <div className={stil.lp}>
        <i style={{ width: `${(Math.max(0, h.hp) / h.maxHp) * 100}%` }} />
        <span>{h.tot ? `liegt · ${Math.ceil(h.wiederUhr)} s` : `${Math.max(0, Math.round(h.hp))} / ${h.maxHp}`}</span>
      </div>
      <p className={stil.werte}>
        <span title="Angriff">
          <Zeichen name="klinge" /> {Math.round(heldSchaden(h))}
        </span>
        <span title="Tempo">
          <Zeichen name="schuhe" /> {heldTempo(h).toFixed(1).replace('.', ',')}
        </span>
        {wertzeilen(h).map((z) => (
          <span key={z.name} title={`${z.name}: ${z.text}`}>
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
                <p>{h.stufe < rangAb(platz, 0) ? `frei ab Stufe ${rangAb(platz, 0)}` : du && lernbar?.(platz) ? 'Neue Fähigkeit — unten wählen' : 'noch nicht gewählt'}</p>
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
                  <span className={stil.pips} aria-label={`Rang ${rang} von ${RANG_MAX}`}>
                    {Array.from({ length: RANG_MAX }, (_, i) => (
                      <i key={i} data-an={i < rang ? '' : undefined} />
                    ))}
                  </span>
                </h4>
                <p>{beschreibe(f, Math.max(1, rang))}</p>
                <small>
                  {element ? `${ELEMENTE[element].name} · ` : ''}
                  {reichweiteWort(f)} · {wirkzeitWort(f)} · {String(f.abkling[Math.max(0, rang - 1)]).replace('.', ',')} s Abklingzeit{platz === PLATZ_ULT ? ' · Ult' : ''}
                </small>
              </div>
              {kannPunkt && (
                <button type="button" className={stil.punkt} onClick={() => onLerne?.(platz)}>
                  Rang {rang + 1}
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
            <span key={i} className={stil.fach} data-leer={g ? undefined : ''} title={g ? `${g.name}: ${gegenstandWerte(g).join(', ')}` : 'leer'}>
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
  const tuerme = (t: number): { id: number; tot: boolean }[] =>
    w.tuerme
      .filter((x) => x.team === t)
      .slice()
      .sort((x, y) => x.lane - y.lane || x.stufe - y.stufe)
      .map((x) => ({ id: x.id, tot: x.tot }));
  const meineTuerme = tuerme(team);
  const gegnerTuerme = tuerme(1 - team);
  return (
    <div className={stil.mitte} data-glas={imGlas ? '' : undefined} style={{ '--links': TEAMFARBE[team as 0 | 1], '--rechts': TEAMFARBE[(1 - team) as 0 | 1] } as React.CSSProperties}>
      <div className={stil.teams}>
        <b style={{ color: TEAMFARBE[team as 0 | 1] }}>{meine.length > 1 ? 'Dein Team' : 'Du'}</b>
        <span>gegen</span>
        <b style={{ color: TEAMFARBE[(1 - team) as 0 | 1] }}>{gegner.length > 1 ? 'Gegner' : gegner[0]?.name}</b>
      </div>
      <Vergleich name="Kills" zeichen="schwerter" a={teamKills(w, team)} b={teamKills(w, 1 - team)} />
      <Vergleich name="Vasallen" zeichen="klinge" a={summe(meine, 'vasallen')} b={summe(gegner, 'vasallen')} />
      <Vergleich name="Verdient" zeichen="muenze" a={summe(meine, 'verdient')} b={summe(gegner, 'verdient')} />
      <Vergleich name="Lager" zeichen="kraft" a={summe(meine, 'lager')} b={summe(gegner, 'lager')} />
      <Vergleich name="Drachen" zeichen="drache" a={summe(meine, 'drachen')} b={summe(gegner, 'drachen')} />
      <Vergleich name="Türme" zeichen="turm" a={gegnerTuerme.filter((t) => t.tot).length} b={meineTuerme.filter((t) => t.tot).length} />
      <div className={stil.turmreihen}>
        {[
          { t: team, liste: meineTuerme },
          { t: 1 - team, liste: gegnerTuerme },
        ].map(({ t, liste }) => (
          <p key={t} style={{ '--team': TEAMFARBE[t as 0 | 1] } as React.CSSProperties}>
            <small>{t === team ? 'deine Türme' : 'ihre Türme'}</small>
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
const komma = (x: number, stellen = 1): string => x.toFixed(stellen).replace('.', ',');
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
        return { k, wert: komma(heldTempo(h)), leer: false, text: `${info.text}\nSo viele Meter läufst du gerade je Sekunde. Aus der Tasche: +${Math.round(w.tempo)} %.` };
      case 'angriffstempo':
        return { k, wert: `${Math.round(w[k])} %`, leer: w[k] <= 0, text: `${info.text}\nGerade ein Angriff alle ${komma(heldTakt(h), 2)} s.` };
      default:
        return { k, wert: `${Math.round(w[k])}${info.prozent ? ' %' : ''}`, leer: w[k] <= 0, text: info.text };
    }
  });
}

/** Die Rangpunkte einer Fähigkeit. */
function Pips({ rang }: { rang: number }): React.JSX.Element {
  return (
    <span className={glas.pips} aria-label={`Rang ${rang} von ${RANG_MAX}`}>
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

/** Das Heldenblatt: der eigene Pinguin mit allem. */
function Heldenblatt({ h, breit, lernbar, onLerne }: { h: Held; breit: boolean; lernbar: (platz: number) => boolean; onLerne: (platz: number) => void }): React.JSX.Element {
  const meister = meisterPlaetze(h.tasche);
  const angriff = grundangriff(h);
  const da = zustaende(h);
  const bis = xpBis(h.stufe);
  return (
    <section className={`${glas.feld} ${glas.ich}`} style={{ '--team': TEAMFARBE[h.team as 0 | 1] } as React.CSSProperties}>
      <header className={glas.heldkopf}>
        <span className={glas.stufe} {...tipp(`Stufe ${h.stufe}`, bis > 0 ? `Erfahrung: ${Math.floor(h.xp)} von ${bis} bis zur nächsten Stufe.` : 'Höchste Stufe erreicht.')}>
          {h.stufe}
        </span>
        <div className={glas.heldname}>
          <b>{h.name}</b>
          <small>
            <span {...tipp('Kills und Tode', 'So oft hast du einen Pinguin besiegt und so oft lagst du selbst. Vorlagen zählt das Spiel noch nicht.')}>
              <Zeichen name="schwerter" /> {h.kills} / {h.tode}
            </span>
            <span {...tipp('Münzen', `Im Beutel: ${Math.floor(h.muenzen)}\nIn dieser Partie verdient: ${Math.floor(h.verdient)}`)}>
              <Zeichen name="muenze" /> {Math.floor(h.muenzen)}
            </span>
            <span {...tipp('Vasallen · Lager · Drachen', 'So viele Vasallen und Lager hast du geholt, so viele Drachen besiegt.')}>
              <Zeichen name="klinge" /> {h.vasallen} · <Zeichen name="kraft" /> {h.lager} · <Zeichen name="drache" /> {h.drachen}
            </span>
          </small>
        </div>
      </header>
      <div className={glas.lp} {...tipp('Leben', h.tot ? `Du liegst noch ${Math.ceil(h.wiederUhr)} s.` : `${Math.max(0, Math.round(h.hp))} von ${h.maxHp}${h.schild > 0 ? `\nSchild: ${Math.round(h.schild)}` : ''}`)}>
        <i style={{ width: `${(Math.max(0, h.hp) / h.maxHp) * 100}%` }} />
        <span>{h.tot ? `liegt · ${Math.ceil(h.wiederUhr)} s` : `${Math.max(0, Math.round(h.hp))} / ${h.maxHp}`}</span>
      </div>

      <div className={glas.wertgitter}>
        {alleWerte(h).map((z) => (
          <span key={z.k} className={glas.wertzelle} data-leer={z.leer ? '' : undefined} {...tipp(`${WERT_INFO[z.k].name}: ${z.wert}`, z.text)}>
            <Zeichen name={WERT_INFO[z.k].zeichen} />
            <b>{z.wert}</b>
            <small>{trennbar(WERT_INFO[z.k].name)}</small>
          </span>
        ))}
      </div>

      {/* >>> PLATZ FÜR DEN AUTO-ANGRIFF <<< Name, Zeichen und Element kommen aus `grundangriff` (elementstand.ts). */}
      <div className={glas.angriff} data-platz="auto-angriff" {...tipp(angriff?.name ?? 'Grundangriff', `Dein Angriff ohne Fähigkeit: ${Math.round(heldSchaden(h))} Schaden, alle ${komma(heldTakt(h), 2)} s, auf ${komma(heldReichweite(h))} m.${angriff ? `\nZählt als ein Stein ${ELEMENTE[angriff.element].name}.` : '\nHat noch kein Element.'}`)}>
        <span className={glas.angriffbild}>
          <Zeichen name={angriff?.zeichen ?? 'schwert'} />
        </span>
        <b>{angriff?.name ?? 'Grundangriff'}</b>
        <span className={glas.marken}>
          <Wertmarke zeichen="funken" wert={String(Math.round(heldSchaden(h)))} name="Schaden" farbe="#ffb37a" />
          <Wertmarke zeichen="sanduhr" wert={`${komma(heldTakt(h), 2)} s`} name="Takt" text="So lange dauert es von einem Angriff zum nächsten." farbe="#9fd0ff" />
          <Wertmarke zeichen="weite" wert={`${komma(heldReichweite(h))} m`} name="Reichweite" farbe="#b6f08a" />
        </span>
        {angriff ? <Elementbild e={angriff.element} groesse={30} /> : <i className={glas.ohneElement} aria-label="ohne Element" />}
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
                <p>{h.stufe < rangAb(platz, 0) ? `${PLATZ_NAMEN[platz]}: frei ab Stufe ${rangAb(platz, 0)}` : lernbar(platz) ? 'Neue Fähigkeit — oben wählen' : 'noch nicht gewählt'}</p>
              </article>
            );
          }
          const element = elementVon(f.id);
          const farbe = element ? ELEMENTE[element].farbe : f.farbe;
          const arten = faehigkeitWirkarten(f);
          return (
            <article key={platz} className={glas.zauber} data-zu={rang === 0 ? '' : undefined} data-punkt={kannPunkt ? '' : undefined} style={{ '--farbe': farbe } as React.CSSProperties}>
              <span className={glas.zauberbild} {...tipp(`${f.name} · Rang ${rang} von ${RANG_MAX}`, faehigkeitTipp(f, rang), { farbe, arten })}>
                <Siegel gruppe="faehigkeiten" name={f.id} farbe={farbe} groesse={breit ? 58 : 54} />
                <b className={glas.taste}>{PLATZ_TASTE[platz]}</b>
              </span>
              <div className={glas.zaubertext}>
                <h4>
                  <span {...tipp(`${f.name} · Rang ${rang} von ${RANG_MAX}`, faehigkeitTipp(f, rang), { farbe, arten })}>{f.name}</span>
                  <Pips rang={rang} />
                  {element && (
                    <span className={glas.zauberelement} {...tipp(ELEMENTE[element].name, `Zählt als ein Stein ${ELEMENTE[element].name}.`, { farbe })}>
                      <Elementbild e={element} groesse={26} />
                    </span>
                  )}
                  {kannPunkt && (
                    <button type="button" className={glas.punkt} onClick={() => onLerne(platz)}>
                      Rang {rang + 1}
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
          if (!g) return <span key={i} className={glas.fach} data-leer="" {...tipp('Leerer Platz', 'Beim Händler am Brunnen füllst du ihn (B).')} />;
          const bereit = g.aktiv ? (h.aktivAbkling[i] ?? 0) : 0;
          return (
            <span key={i} className={glas.fach} {...tipp(g.name, `${gegenstandTipp(g)}${g.aktiv && taste >= 0 ? `\n\nTaste ${taste + 1}${bereit > 0 ? ` · bereit in ${Math.ceil(bereit)} s` : ' · bereit'}` : ''}`, { farbe: g.element ? ELEMENTE[g.element].farbe : undefined, arten: gegenstandWirkarten(g) })}>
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
        <span className={glas.fach} data-posten="" data-leer={h.posten > 0 ? undefined : ''} {...tipp(`Wachposten: ${h.posten}`, 'Gekauft und noch nicht gestellt. Ein Wachposten deckt alles in seiner Nähe auf.')}>
          <Zeichen name="auge" />
          <b className={glas.taste}>{h.posten}</b>
        </span>
      </div>

      <div className={glas.zustaende}>
        <small>Zustände</small>
        {da.length === 0 && h.schild <= 0 && h.drache <= 0 && <span className={glas.keine}>keine</span>}
        {da.map((z) => (
          <em key={z} className={glas.zustand} style={{ '--farbe': ZUSTAENDE[z].farbe } as React.CSSProperties} {...tipp(ZUSTAENDE[z].wort, `${ZUSTAENDE[z].text}\nNoch ${komma(zustandUhr(h, z))} s.`, { farbe: ZUSTAENDE[z].farbe })}>
            {ZUSTAENDE[z].wort} {Math.ceil(zustandUhr(h, z))}
          </em>
        ))}
        {h.schild > 0 && (
          <em className={glas.zustand} style={{ '--farbe': '#e8f7ff' } as React.CSSProperties} {...tipp('Schild', `Fängt noch ${Math.round(h.schild)} Schaden ab.`)}>
            Schild {Math.round(h.schild)}
          </em>
        )}
        {h.drache > 0 && (
          <em className={glas.zustand} style={{ '--farbe': '#a37bff' } as React.CSSProperties} {...tipp(`Drachenkraft × ${h.drache}`, `Je besiegtem Drachen 10 % mehr Schaden deiner Fähigkeiten: gerade +${h.drache * 10} %.`)}>
            Drachenkraft {h.drache}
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
        Elemente
        <small>
          Stufen bei {STUFEN_REIHE.join(', ')} Steinen · höchstens {STEINE_HOECHSTENS}
        </small>
      </h3>
      {/* >>> PLATZ FÜR DEN AUTO-ANGRIFF <<< Sobald `grundangriff` (elementstand.ts) ein Element liefert, steht es hier. */}
      <p className={glas.angriffzeile} data-platz="auto-angriff" data-leer={angriff ? undefined : ''} {...tipp('Grundangriff', angriff ? `${angriff.name} zählt als ein Stein ${ELEMENTE[angriff.element].name}.` : 'Dein Grundangriff hat noch kein Element. Steine kommen aus deinen Fähigkeiten und aus einem Meisterstück je Element.')}>
        <Zeichen name={angriff?.zeichen ?? 'schwert'} />
        <span>{angriff ? `${angriff.name}: ${ELEMENTE[angriff.element].name}` : 'Grundangriff: ohne Element'}</span>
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
              <span className={glas.steine} aria-label={`${n} von ${STEINE_HOECHSTENS} Steinen`}>
                {Array.from({ length: STEINE_HOECHSTENS }, (_, i) => (
                  <i key={i} data-an={i < n ? '' : undefined} data-stufe={STUFEN_REIHE.includes(i + 1) ? '' : undefined} />
                ))}
              </span>
              <b className={glas.anzahl} {...tipp(`${info.name}: ${n} von ${STEINE_HOECHSTENS} Steinen`, `${jetzt ? `Jetzt Stufe ${jetzt}: ${stufenText(e, jetzt)}` : 'Noch keine Stufe.'}\n\n${naechste ? `Nächste Stufe ${naechste} (noch ${naechste - n}): ${stufenText(e, naechste)}` : 'Höchste Stufe erreicht.'}\n\nHöchste Stufe: ${HOECHSTSTUFE}`, { farbe: info.farbe })}>
                {n}
                <small> / {STEINE_HOECHSTENS}</small>
              </b>
            </button>
            <div className={glas.elementstand} hidden={!offen}>
              <span data-art="jetzt" {...tipp(`${info.name}: jetzt`, jetzt ? stufenText(e, jetzt) : `Noch keine Stufe. Die erste gibt es bei ${STUFEN_REIHE[0]} Steinen.`, { farbe: info.farbe })}>
                <small>Jetzt</small>
                <b>{jetzt ? `Stufe ${jetzt}` : 'keine'}</b>
              </span>
              <span data-art="naechste" {...tipp(`${info.name}: nächste Stufe`, naechste ? `Stufe ${naechste} — noch ${naechste - n} ${naechste - n === 1 ? 'Stein' : 'Steine'}:\n${stufenText(e, naechste)}` : 'Du hast die höchste Stufe.', { farbe: info.farbe })}>
                <small>Nächste</small>
                <b>{naechste ? `Stufe ${naechste} · noch ${naechste - n}` : 'erreicht'}</b>
              </span>
              <span data-art="hoechste" {...tipp(`${info.name}: höchste Stufe`, `Stufe ${HOECHSTSTUFE}:\n${stufenText(e, HOECHSTSTUFE)}`, { farbe: info.farbe })}>
                <small>Höchste</small>
                <b>Stufe {HOECHSTSTUFE}</b>
              </span>
              {quellen.length > 0 && (
                <span className={glas.quellen}>
                  {quellen.map((q) => (
                    <i key={`${q.art}-${q.id}`} {...tipp(q.name, q.art === 'faehigkeit' ? `Fähigkeit: ein Stein ${info.name}.` : q.art === 'gegenstand' ? `Meisterstück: ein Stein ${info.name}. Je Element zählt nur eines.` : `Grundangriff: ein Stein ${info.name}.`, { farbe: info.farbe })}>
                      {q.art === 'angriff' ? <Zeichen name={q.id} /> : <Siegel gruppe={q.art === 'faehigkeit' ? 'faehigkeiten' : 'gegenstaende'} name={q.id} farbe={info.farbe} groesse={30} />}
                    </i>
                  ))}
                </span>
              )}
            </div>
            {offen && (
              <ol className={glas.stufen}>
                {STUFEN_REIHE.map((s) => (
                  <li key={s} data-an={n >= s ? '' : undefined} data-naechste={s === naechste ? '' : undefined} {...tipp(`${info.name} · Stufe ${s}`, `${stufenText(e, s)}\n\n${n >= s ? 'Erreicht.' : `Noch ${s - n} ${s - n === 1 ? 'Stein' : 'Steine'}.`}`, { farbe: info.farbe })}>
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
        <span className={glas.stufe} data-klein="" {...tipp(`Stufe ${h.stufe}`)}>
          {h.stufe}
        </span>
        <b className={glas.name}>
          {h.name}
          {du && <i>du</i>}
        </b>
        <span {...tipp('Kills / Tode', 'Vorlagen zählt das Spiel noch nicht.')}>
          <Zeichen name="schwerter" /> {h.kills} / {h.tode}
        </span>
        <span {...tipp('Münzen', `Im Beutel: ${Math.floor(h.muenzen)}\nVerdient: ${Math.floor(h.verdient)}`)}>
          <Zeichen name="muenze" /> {Math.floor(h.muenzen)}
        </span>
      </header>
      <div className={glas.lp} data-schmal="" {...tipp('Leben', h.tot ? `Liegt noch ${Math.ceil(h.wiederUhr)} s.` : `${Math.max(0, Math.round(h.hp))} von ${h.maxHp}`)}>
        <i style={{ width: `${(Math.max(0, h.hp) / h.maxHp) * 100}%` }} />
        <span>{h.tot ? `liegt · ${Math.ceil(h.wiederUhr)} s` : `${Math.max(0, Math.round(h.hp))} / ${h.maxHp}`}</span>
      </div>
      <div className={glas.kacheln}>
        {PLAETZE.map((platz) => {
          const f = faehigkeit(h, platz);
          if (!f) return <span key={platz} className={glas.kachel} data-leer="" style={{ '--kante': `${kante}px` } as React.CSSProperties} {...tipp(`${PLATZ_NAMEN[platz]} (${PLATZ_TASTE[platz]})`, h.stufe < rangAb(platz, 0) ? `Frei ab Stufe ${rangAb(platz, 0)}.` : 'Noch nicht gewählt.')} />;
          const rang = h.rang[platz]!;
          const farbe = farbeVon(f.id, f.farbe);
          return (
            <span key={platz} className={glas.kachel} data-zu={rang === 0 ? '' : undefined} style={{ '--kante': `${kante}px`, '--farbe': farbe } as React.CSSProperties} {...tipp(`${f.name} · Rang ${rang} von ${RANG_MAX}`, faehigkeitTipp(f, rang), { farbe, arten: faehigkeitWirkarten(f) })}>
              <Siegel gruppe="faehigkeiten" name={f.id} farbe={farbe} groesse={kante} />
              <Pips rang={rang} />
            </span>
          );
        })}
        <span className={glas.zeilenelemente}>
          {ELEMENT_REIHE.filter((e) => stand[e] > 0).map((e) => (
            <span key={e} className={glas.elchip} style={{ '--farbe': ELEMENTE[e].farbe } as React.CSSProperties} {...tipp(`${ELEMENTE[e].name}: ${stand[e]} von ${STEINE_HOECHSTENS}`, stufeBei(stand[e]) ? `Stufe ${stufeBei(stand[e])}: ${stufenText(e, stufeBei(stand[e]))}` : `Noch keine Stufe. Die erste gibt es bei ${STUFEN_REIHE[0]} Steinen.`, { farbe: ELEMENTE[e].farbe })}>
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
    for (const t of w.tuerme) {
      if (t.tot) continue;
      const k = 5 * s;
      g.fillStyle = TEAMFARBE[t.team as 0 | 1];
      g.fillRect(X(t.x) - k, Z(t.z) - k, 2 * k, 2 * k);
      g.strokeStyle = '#0b1a2a';
      g.lineWidth = 1.5 * s;
      g.strokeRect(X(t.x) - k, Z(t.z) - k, 2 * k, 2 * k);
    }
    for (const n of w.nexus) if (!n.tot) punkt(n.x, n.z, 9, TEAMFARBE[n.team as 0 | 1], true);
    for (const m of w.monster) if (!m.tot) punkt(m.x, m.z, m.typ === 'drache' ? 7 : 4, m.typ === 'drache' ? '#a37bff' : '#f2c94c');
    for (const p of w.posten) if (sieht(w, team, p)) punkt(p.x, p.z, 3.4, '#ffe27a', true);
    for (const v of w.vasallen) if (sieht(w, team, v)) punkt(v.x, v.z, 2.6, TEAMFARBE[v.team as 0 | 1]);
    for (const x of w.helden) if (!x.tot && sieht(w, team, x)) punkt(x.x, x.z, x === ich ? 8.5 : 7, x === ich ? '#ffe27a' : TEAMFARBE[x.team as 0 | 1], true);
  });
  const zeichen: { name: string; farbe: string; form: 'rund' | 'eck'; text: string }[] = [
    { name: 'Du', farbe: '#ffe27a', form: 'rund', text: 'Dein Pinguin.' },
    { name: 'Dein Team', farbe: TEAMFARBE[team as 0 | 1], form: 'rund', text: 'Pinguine, Vasallen und der Nexus deines Teams.' },
    { name: 'Gegner', farbe: TEAMFARBE[(1 - team) as 0 | 1], form: 'rund', text: 'Nur, was dein Team gerade sieht.' },
    { name: 'Turm', farbe: '#c9d6e8', form: 'eck', text: 'Stehende Türme, in der Farbe ihres Teams.' },
    { name: 'Lager', farbe: '#f2c94c', form: 'rund', text: 'Monster im Dschungel: Münzen und Erfahrung.' },
    { name: 'Drache', farbe: '#a37bff', form: 'rund', text: 'Wer ihn besiegt, wirkt stärker.' },
  ];
  return (
    <section className={`${glas.feld} ${glas.karte}`}>
      <h3>Karte</h3>
      <div className={glas.kartenrahmen}>
        <canvas ref={leinwand} width={KARTE_B * 2} height={KARTE_H * 2} style={{ transform: team === 0 ? 'rotate(180deg)' : undefined }} aria-label="Karte" data-welt={`${BILD_X}x${BILD_Z}`} />
        <ul className={glas.legende}>
          {zeichen.map((z) => (
            <li key={z.name} {...tipp(z.name, z.text, { farbe: z.farbe })}>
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
  const gefallen = (t: number): number => w.tuerme.filter((x) => x.team === t && x.tot).length;
  return (
    <div ref={blatt} className={glas.grund} role="dialog" aria-label="Übersicht" data-gehalten={gehalten ? '' : undefined} data-breit={breit ? '' : undefined}>
      <header className={glas.kopf}>
        <h2>Übersicht</h2>
        <div className={glas.stand}>
          <span {...tipp('Spielzeit', 'So lange läuft die Partie.')}>
            <Zeichen name="uhr" /> <b>{uhrzeit(w.zeit)}</b>
          </span>
          <span {...tipp('Kills', `Dein Team gegen den Gegner. Wer zuerst ${w.killZiel} hat oder den Nexus zerstört, gewinnt.`)}>
            <Zeichen name="schwerter" />{' '}
            <b>
              <u style={{ color: TEAMFARBE[team as 0 | 1] }}>{teamKills(w, team)}</u> : <u style={{ color: TEAMFARBE[(1 - team) as 0 | 1] }}>{teamKills(w, 1 - team)}</u>
            </b>
            <small>bis {w.killZiel}</small>
          </span>
          <span {...tipp('Gefallene Türme', 'Links: Türme des Gegners, die ihr umgeworfen habt. Rechts: eure, die gefallen sind.')}>
            <Zeichen name="turm" />{' '}
            <b>
              <u style={{ color: TEAMFARBE[team as 0 | 1] }}>{gefallen(1 - team)}</u> : <u style={{ color: TEAMFARBE[(1 - team) as 0 | 1] }}>{gefallen(team)}</u>
            </b>
          </span>
        </div>
        <span className={glas.hilfe}>{breit ? (gehalten ? 'Tab loslassen schließt · Shift + Q, E, F, R setzt einen Punkt · zeig auf alles' : 'Tab oder Esc schließt · zeig auf alles') : 'Tipp auf ein Bild oder eine Zahl erklärt sie'}</span>
        {!gehalten && (
          <button type="button" className={glas.zu} onClick={onZu} aria-label="Übersicht schließen">
            ✕
          </button>
        )}
      </header>

      {draftPlatz >= 0 && (
        <section className={glas.draft}>
          <h3>
            {draftPlatz === PLATZ_ULT ? 'Wähle deine Ult' : `Neue Fähigkeit auf ${PLATZ_TASTE[draftPlatz]}`}
            <span>{breit ? '1 · 2 · 3 oder klicken' : 'antippen zum Wählen'}</span>
          </h3>
          <Draftkarten held={ich} saat={w.saat} platz={draftPlatz} breit={breit} onWaehle={(id) => onWaehle(draftPlatz, id)} />
        </section>
      )}

      <div className={glas.raster}>
        <Heldenblatt h={ich} breit={breit} lernbar={lernbar} onLerne={onLerne} />
        <Elementtafel h={ich} breit={breit} />
        <section className={`${glas.feld} ${glas.teams}`}>
          <h3>
            {meine.length > 1 ? 'Dein Team' : 'Du'}
            <small>{teamKills(w, team)} Kills</small>
          </h3>
          {meine.map((x) => (
            <Heldenzeile key={x.sitz} h={x} du={x === ich} breit={breit} />
          ))}
          <h3>
            {gegner.length > 1 ? 'Gegner' : 'Gegner'}
            <small>{teamKills(w, 1 - team)} Kills</small>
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
