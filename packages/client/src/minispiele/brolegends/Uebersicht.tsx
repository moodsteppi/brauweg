/**
 * BroLegends: die Übersicht auf Tab (Tom, 14.12.2026). Solange Tab gehalten wird (am Handy: der Knopf „Übersicht"),
 * stehen beide Seiten gegenüber: links du (und dein Team), rechts der Gegner — Werte, Elemente, die vier Fähigkeiten
 * als große Karten und das Inventar. In der Mitte der Vergleich: Kills, Vasallen, verdiente Münzen, Lager, Drachen,
 * Türme. Unten öffnet sich, hervorgehoben, der Draft, sobald ein Platz frei wird — gewählt wird, wann man will.
 * Ersetzt die alte Fähigkeitenkarte (P) und die Infokarte.
 */

import React from 'react';

import { PLATZ_TASTE, PLATZ_ULT, RANG_MAX, beschreibe, faehigkeit, rangAb, reichweiteWort, wirkzeitWort } from './kern/faehigkeiten';
import { ELEMENTE, elementVon } from './kern/elemente';
import { GEGENSTAENDE, WERT_INFO, WERT_REIHE, gegenstandWerte, meisterPlaetze } from './kern/laden';
import { type Held, type Welt, heldMagieresistenz, heldRuestung, heldSchaden, heldTempo, heldWerte, teamKills } from './kern/welt';
import { Draftkarten, Elementzaehler } from './Auswahl';
import { Siegel } from './Siegel';
import { Zeichen } from './Zeichen';
import { TEAMFARBE } from './zielhilfe';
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
        <Elementzaehler kit={h.kit} tasche={h.tasche} klein />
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
export function Vergleichstafel({ welt: w, team }: { welt: Welt; team: number }): React.JSX.Element {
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
    <div className={stil.mitte} style={{ '--links': TEAMFARBE[team as 0 | 1], '--rechts': TEAMFARBE[(1 - team) as 0 | 1] } as React.CSSProperties}>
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
  const team = ich.team;
  const meine = w.helden.filter((x) => x.team === team);
  const gegner = w.helden.filter((x) => x.team !== team);
  return (
    <div className={stil.grund} role="dialog" aria-label="Übersicht" data-gehalten={gehalten ? '' : undefined}>
      <div className={stil.tafel}>
        <header className={stil.kopf}>
          <h2>Übersicht</h2>
          <span>{breit ? (gehalten ? 'Tab loslassen schließt · Shift + Q, E, F, R setzt einen Punkt' : 'Tab oder Esc schließt') : 'Beide Seiten im Vergleich'}</span>
          {!gehalten && (
            <button type="button" className={stil.zu} onClick={onZu} aria-label="Übersicht schließen">
              ✕
            </button>
          )}
        </header>

        <div className={stil.spalten}>
          <div className={stil.seiten}>
            {meine.map((x) => (
              <Seite key={x.sitz} h={x} du={x === ich} breit={breit} {...(x === ich ? { lernbar, onLerne } : {})} />
            ))}
          </div>

          <Vergleichstafel welt={w} team={team} />

          <div className={stil.seiten}>
            {gegner.map((x) => (
              <Seite key={x.sitz} h={x} du={false} breit={breit} />
            ))}
          </div>
        </div>

        {draftPlatz >= 0 && (
          <section className={stil.draft}>
            <h3>
              {draftPlatz === PLATZ_ULT ? 'Wähle deine Ult' : `Neue Fähigkeit auf ${PLATZ_TASTE[draftPlatz]}`}
              <span>{breit ? '1 · 2 · 3 oder klicken' : 'antippen zum Wählen'}</span>
            </h3>
            <Draftkarten held={ich} saat={w.saat} platz={draftPlatz} breit={breit} onWaehle={(id) => onWaehle(draftPlatz, id)} />
          </section>
        )}
      </div>
    </div>
  );
}
