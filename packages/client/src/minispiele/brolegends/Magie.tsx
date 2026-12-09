/**
 * BroLegends: Magierkarte und Händler (Tom, 08.12.2026: „ein cleaner, magischer Shop … Fantasy … nicht so plain
 * Graphic User Interfaces, sondern thematisch zum Spiel, so wie es in BroweGGames sonst auch ist").
 *
 * - **Magierkarte:** das Leveln der Fähigkeiten als kleine Karte. Drei Wege (Normal, Mittel, Ult), auf jedem
 *   Kreise mit einer Fahne darunter. Die Fahne zeigt den Rang; wo man einen Punkt setzen kann, weht sie golden.
 *   Antippen zeigt unten die Einzelheiten und den Knopf zum Wählen oder Ausbauen.
 * - **Händler:** die Ausrüstung in den goldenen Rahmen des Spinds (`/start/spind/kachel-*.webp`) — je höher die
 *   Stufe, desto edler der Rahmen. Antippen zeigt unten, was die nächste Stufe bringt, und den Kaufknopf.
 *
 * Keine Emojis (docs/BROLEGENDS.md): Alle Bildchen kommen aus `Zeichen.tsx`.
 */

import { useState } from 'react';

import { PLATZ_AB, PLATZ_NAMEN, RANG_MAX, beschreibe, optionen, reichweiteWort } from './kern/faehigkeiten';
import { POSTEN, POSTEN_WOZU, WAREN, WAREN_STUFEN, warenPreis, warenText } from './kern/laden';
import type { Held } from './kern/welt';
import { klang } from './klang';
import { Zeichen } from './Zeichen';
import { Zustandsmarke } from './Zustandsmarke';
import stil from './magie.module.css';

const ROEMISCH = ['', 'I', 'II', 'III', 'IV'] as const;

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

// ---------------------------------------------------------------------------
// Magierkarte
// ---------------------------------------------------------------------------

const ZIELWORT = { richtung: 'Richtung', einheit: 'Gegner anklicken', punkt: 'Ort wählen', sofort: 'sofort' } as const;
const TASTE = ['Q', 'E', 'R'] as const;

/**
 * Die Magierkarte am Rechner: alle fünfzehn Fähigkeiten auf einen Blick, drei Spalten (Q, E, R), jede mit Text,
 * Reichweite und Abklingzeit — und der Knopf zum Wählen oder Ausbauen gleich daneben.
 */
function MagierkarteBreit({ held, onLerne, onZu }: { held: Held; onLerne: (platz: number, option: number) => void; onZu: () => void }): React.JSX.Element {
  return (
    <div className={`${stil.blatt} ${stil.breit}`} role="dialog" aria-label="Magierkarte">
      <Kopf
        titel="Magierkarte"
        unter={held.punkte > 0 ? <b>{held.punkte === 1 ? '1 Punkt zu setzen' : `${held.punkte} Punkte zu setzen`}</b> : 'Jede Stufe bringt einen Punkt. Je Weg wählst du eine Fähigkeit und baust sie bis Rang III aus.'}
        rechts={<span className={stil.tastenhilfe}>P schließt · Shift + Q/E/R baut aus</span>}
        onZu={onZu}
      />
      <div className={stil.spalten}>
        {[0, 1, 2].map((platz) => {
          const gesperrt = held.stufe < PLATZ_AB[platz as 0 | 1 | 2];
          const meine = held.wahl[platz]!;
          return (
            <section key={platz} className={stil.spalte} data-zu={gesperrt ? '' : undefined}>
              <h3>
                <kbd>{TASTE[platz]}</kbd>
                {PLATZ_NAMEN[platz]}
                <small>{gesperrt ? `ab Stufe ${PLATZ_AB[platz as 0 | 1 | 2]}` : meine === -1 ? 'wähle eine' : `Rang ${ROEMISCH[held.rang[platz]!]} von ${ROEMISCH[RANG_MAX]}`}</small>
              </h3>
              {optionen(platz).map((f, option) => {
                const mein = meine === option;
                const weg = meine !== -1 && !mein;
                const r = mein ? held.rang[platz]! : 0;
                const geht = !gesperrt && !weg && held.punkte > 0 && r < RANG_MAX;
                const zeig = Math.min(RANG_MAX, r + (geht ? 1 : 0)) || 1;
                return (
                  <article key={f.id} className={stil.zeile} data-mein={mein ? '' : undefined} data-weg={weg ? '' : undefined} style={{ '--farbe': f.farbe } as React.CSSProperties}>
                    <span className={stil.siegel}>
                      <Zeichen name={f.id} farbe={f.farbe} />
                      {mein && <i className={stil.fahne}>{ROEMISCH[r]}</i>}
                    </span>
                    <div>
                      <h4>{f.name}</h4>
                      <p>{beschreibe(f, zeig)}</p>
                      <p className={stil.werte}>
                        <span>
                          <Zeichen name="weite" /> {reichweiteWort(f)}
                        </span>
                        <span>{f.abkling[zeig - 1]} s</span>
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
                        onLerne(platz, option);
                      }}
                    >
                      {geht ? (mein ? `Rang ${ROEMISCH[r + 1]}` : 'Wählen') : r >= RANG_MAX ? 'Ausgebaut' : weg ? 'Vergeben' : gesperrt ? 'Gesperrt' : mein ? `Rang ${ROEMISCH[r]}` : 'Kein Punkt'}
                    </button>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function Magierkarte(p: { held: Held; onLerne: (platz: number, option: number) => void; onZu: () => void; breit?: boolean }): React.JSX.Element {
  return p.breit ? <MagierkarteBreit {...p} /> : <MagierkarteSchmal {...p} />;
}

function MagierkarteSchmal({ held, onLerne, onZu }: { held: Held; onLerne: (platz: number, option: number) => void; onZu: () => void }): React.JSX.Element {
  // Vorgewählt: der erste Weg, auf dem ein Punkt gesetzt werden kann — dort die gewählte Fähigkeit, sonst die erste.
  const [wahl, setWahl] = useState<{ platz: number; option: number }>(() => {
    const platz = [0, 1, 2].find((p) => held.stufe >= PLATZ_AB[p as 0 | 1 | 2] && held.rang[p]! < RANG_MAX) ?? 0;
    return { platz, option: Math.max(0, held.wahl[platz]!) };
  });
  const f = optionen(wahl.platz)[wahl.option]!;
  const zu = held.stufe < PLATZ_AB[wahl.platz as 0 | 1 | 2];
  const gewaehlt = held.wahl[wahl.platz]!;
  const meins = gewaehlt === wahl.option;
  const fremd = gewaehlt !== -1 && !meins;
  const rang = meins ? held.rang[wahl.platz]! : 0;
  const geht = !zu && !fremd && held.punkte > 0 && rang < RANG_MAX;
  const zeigRang = Math.min(RANG_MAX, rang + (geht ? 1 : 0)) || 1;
  return (
    <div className={stil.blatt} role="dialog" aria-label="Magierkarte">
      <Kopf
        titel="Magierkarte"
        unter={held.punkte > 0 ? <b>{held.punkte === 1 ? '1 Punkt zu setzen' : `${held.punkte} Punkte zu setzen`}</b> : 'Jede Stufe bringt einen Punkt.'}
        onZu={onZu}
      />
      <div className={stil.karte}>
        {[0, 1, 2].map((platz) => {
          const gesperrt = held.stufe < PLATZ_AB[platz as 0 | 1 | 2];
          const meine = held.wahl[platz]!;
          return (
            <div key={platz} className={stil.weg} data-zu={gesperrt ? '' : undefined}>
              <span className={stil.wegname}>
                {PLATZ_NAMEN[platz]}
                <small>{gesperrt ? `ab Stufe ${PLATZ_AB[platz as 0 | 1 | 2]}` : meine === -1 ? 'wähle' : `Rang ${ROEMISCH[held.rang[platz]!]}`}</small>
              </span>
              <div className={stil.kreise}>
                {optionen(platz).map((o, option) => {
                  const mein = meine === option;
                  const weg = meine !== -1 && !mein;
                  const r = mein ? held.rang[platz]! : 0;
                  const frei = !gesperrt && !weg && held.punkte > 0 && r < RANG_MAX;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      className={stil.kreis}
                      data-an={wahl.platz === platz && wahl.option === option ? '' : undefined}
                      data-mein={mein ? '' : undefined}
                      data-weg={weg ? '' : undefined}
                      data-frei={frei ? '' : undefined}
                      style={{ '--farbe': o.farbe } as React.CSSProperties}
                      aria-label={`${o.name}${mein ? `, Rang ${r}` : ''}`}
                      onClick={() => {
                        klang.tipp();
                        setWahl({ platz, option });
                      }}
                    >
                      <Zeichen name={o.id} farbe={o.farbe} />
                      {/* Die Fahne: Rang in römischen Ziffern, golden und wehend, wo ein Punkt hinkann. */}
                      {(mein || frei) && <i className={stil.fahne}>{mein ? ROEMISCH[r] : '+'}</i>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <section className={stil.detail} style={{ '--farbe': f.farbe } as React.CSSProperties}>
        <span className={stil.siegel}>
          <Zeichen name={f.id} farbe={f.farbe} />
        </span>
        <div>
          <h3>
            {f.name}
            <small>
              {PLATZ_NAMEN[wahl.platz]} · {meins ? `Rang ${ROEMISCH[rang]} von ${ROEMISCH[RANG_MAX]}` : fremd ? 'anderer Weg gewählt' : zu ? `ab Stufe ${PLATZ_AB[wahl.platz as 0 | 1 | 2]}` : 'noch nicht gewählt'}
            </small>
          </h3>
          <p>{beschreibe(f, zeigRang)}</p>
          <p className={stil.werte}>
            <span>
              <Zeichen name="weite" /> {reichweiteWort(f)}
            </span>
            <span>{f.abkling[zeigRang - 1]} s Abklingzeit</span>
            <span>{f.zielart === 'richtung' ? 'Richtung' : f.zielart === 'einheit' ? 'Gegner antippen' : f.zielart === 'punkt' ? 'Ort wählen' : 'sofort'}</span>
          </p>
          {f.setzt.length > 0 && (
            <p className={stil.zustaende}>
              {f.setzt.map((z) => (
                <Zustandsmarke key={z} z={z} />
              ))}
            </p>
          )}
        </div>
        <button
          type="button"
          className={stil.tat}
          disabled={!geht}
          onClick={() => {
            klang.tipp();
            onLerne(wahl.platz, wahl.option);
          }}
        >
          {geht ? (meins ? `Ausbauen auf ${ROEMISCH[rang + 1]}` : 'Wählen') : rang >= RANG_MAX ? 'Ausgebaut' : fremd ? 'Vergeben' : zu ? 'Gesperrt' : 'Kein Punkt'}
        </button>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Händler
// ---------------------------------------------------------------------------

const RAHMEN = ['gewoehnlich', 'gewoehnlich', 'selten', 'episch', 'legendaer'] as const;

interface HaendlerProps {
  held: Held;
  offen: boolean;
  onKaufe: (ware: number) => void;
  onPosten: () => void;
  onZu: () => void;
  breit?: boolean;
}

/**
 * Der Händler am Rechner: jede Ware eine Karte mit Bild, Erklärung, dem Wert jetzt und dem der nächsten Stufe —
 * und dem Kaufknopf gleich darauf. Kein Auswählen, kein Umweg.
 */
function HaendlerBreit({ held, offen, onKaufe, onPosten, onZu }: HaendlerProps): React.JSX.Element {
  const karten = [
    ...WAREN.map((w, i) => {
      const stufe = held.waren[i]!;
      return { id: w.id, name: w.name, wozu: w.wozu, stufe, von: WAREN_STUFEN, voll: stufe >= WAREN_STUFEN, preis: warenPreis(stufe), rahmen: RAHMEN[stufe]!, jetzt: stufe > 0 ? warenText(w, stufe) : '', dann: stufe < WAREN_STUFEN ? warenText(w, stufe + 1) : '', kauf: () => onKaufe(i) };
    }),
    { id: 'auge', name: 'Wachposten', wozu: POSTEN_WOZU, stufe: held.posten, von: POSTEN.tasche, voll: held.posten >= POSTEN.tasche, preis: POSTEN.preis, rahmen: 'selten' as const, jetzt: `${held.posten} von ${POSTEN.tasche} in der Tasche`, dann: `Taste 4, dann Linksklick · sieht ${POSTEN.weite} m weit`, kauf: onPosten },
  ];
  return (
    <div className={`${stil.blatt} ${stil.breit}`} role="dialog" aria-label="Händler">
      <Kopf
        titel="Händler"
        unter={offen ? 'Der Stand ist offen. Münzen gibt es für Vasallen, Monster, Türme und Kills.' : <b className={stil.geschlossen}>Kaufen geht nur am eigenen Stützpunkt — oder solange du liegst.</b>}
        rechts={
          <>
            <span className={stil.tastenhilfe}>B schließt</span>
            <span className={stil.beutel} aria-label={`${Math.floor(held.muenzen)} Münzen`}>
              <Zeichen name="muenze" /> {Math.floor(held.muenzen)}
            </span>
          </>
        }
        onZu={onZu}
      />
      <div className={stil.theke}>
        {karten.map((k) => {
          const geht = offen && !k.voll && held.muenzen >= k.preis;
          return (
            <article key={k.id} className={stil.ware} data-kaufbar={geht ? '' : undefined}>
              <span className={stil.bild} style={{ backgroundImage: `url(/start/spind/kachel-${k.rahmen}.webp)` }}>
                <Zeichen name={k.id} farbe="#fff4cf" />
              </span>
              <div>
                <h4>
                  {k.name}
                  <span className={stil.pips}>
                    {Array.from({ length: k.von }, (_, i) => (
                      <i key={i} data-an={i < k.stufe ? '' : undefined} />
                    ))}
                  </span>
                </h4>
                <p>{k.wozu}</p>
                <p className={stil.werte}>
                  {k.jetzt && <span>Jetzt: {k.jetzt}</span>}
                  {k.dann && <span data-neu="">{k.id === 'auge' ? k.dann : `Nächste Stufe: ${k.dann}`}</span>}
                  {k.voll && k.id !== 'auge' && <span>Ganz ausgebaut</span>}
                </p>
              </div>
              <button
                type="button"
                className={stil.tat}
                disabled={!geht}
                onClick={() => {
                  klang.tipp();
                  k.kauf();
                }}
              >
                {k.voll ? (
                  k.id === 'auge' ? 'Tasche voll' : 'Ausgebaut'
                ) : (
                  <>
                    <Zeichen name="muenze" /> {k.preis}
                  </>
                )}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function Haendler(p: HaendlerProps): React.JSX.Element {
  return p.breit ? <HaendlerBreit {...p} /> : <HaendlerSchmal {...p} />;
}

function HaendlerSchmal({ held, offen, onKaufe, onPosten, onZu }: HaendlerProps): React.JSX.Element {
  /** Gewählte Ware; `WAREN.length` ist der Wachposten. */
  const [wahl, setWahl] = useState(0);
  const posten = wahl === WAREN.length;
  const ware = WAREN[wahl];
  const stufe = ware ? held.waren[wahl]! : held.posten;
  const voll = ware ? stufe >= WAREN_STUFEN : held.posten >= POSTEN.tasche;
  const preis = ware ? warenPreis(stufe) : POSTEN.preis;
  const geht = offen && !voll && held.muenzen >= preis;
  return (
    <div className={stil.blatt} role="dialog" aria-label="Händler">
      <Kopf
        titel="Händler"
        unter={offen ? 'Der Stand ist offen.' : <b className={stil.geschlossen}>Nur am eigenen Stützpunkt — oder solange du liegst.</b>}
        rechts={
          <span className={stil.beutel} aria-label={`${Math.floor(held.muenzen)} Münzen`}>
            <Zeichen name="muenze" /> {Math.floor(held.muenzen)}
          </span>
        }
        onZu={onZu}
      />
      <div className={stil.regal}>
        {[...WAREN.map((w, i) => ({ id: w.id, name: w.name, stufe: held.waren[i]!, preis: warenPreis(held.waren[i]!), voll: held.waren[i]! >= WAREN_STUFEN, rahmen: RAHMEN[held.waren[i]!]! })), { id: 'auge', name: 'Wachposten', stufe: held.posten, preis: POSTEN.preis, voll: held.posten >= POSTEN.tasche, rahmen: 'selten' as const }].map((w, i) => (
          <button
            key={w.id}
            type="button"
            className={stil.fach}
            data-an={wahl === i ? '' : undefined}
            data-kaufbar={offen && !w.voll && held.muenzen >= w.preis ? '' : undefined}
            style={{ backgroundImage: `url(/start/spind/kachel-${w.rahmen}.webp)` }}
            aria-label={`${w.name}, Stufe ${w.stufe}`}
            onClick={() => {
              klang.tipp();
              setWahl(i);
            }}
          >
            <Zeichen name={w.id} farbe="#fff4cf" />
            <span className={stil.stufen}>
              {Array.from({ length: i === WAREN.length ? POSTEN.tasche : WAREN_STUFEN }, (_, k) => (
                <i key={k} data-an={k < w.stufe ? '' : undefined} />
              ))}
            </span>
          </button>
        ))}
      </div>
      <section className={stil.detail}>
        <span className={stil.siegel}>
          <Zeichen name={ware ? ware.id : 'auge'} farbe="#ffe9a8" />
        </span>
        <div>
          <h3>
            {ware ? ware.name : 'Wachposten'}
            <small>{posten ? `${held.posten} von ${POSTEN.tasche} in der Tasche` : stufe === 0 ? 'noch nicht gekauft' : `Stufe ${ROEMISCH[stufe]} von ${ROEMISCH[WAREN_STUFEN]}`}</small>
          </h3>
          {ware ? (
            <p>
              {stufe > 0 && <>Jetzt: {warenText(ware, stufe)}. </>}
              {voll ? 'Ganz ausgebaut.' : <>Nächste Stufe: {warenText(ware, stufe + 1)}.</>}
            </p>
          ) : (
            <p>{POSTEN_WOZU}</p>
          )}
        </div>
        <button
          type="button"
          className={stil.tat}
          disabled={!geht}
          onClick={() => {
            klang.tipp();
            if (posten) onPosten();
            else onKaufe(wahl);
          }}
        >
          {voll ? (
            posten ? 'Tasche voll' : 'Ausgebaut'
          ) : (
            <>
              <Zeichen name="muenze" /> {preis}
            </>
          )}
        </button>
      </section>
    </div>
  );
}
