/**
 * Das Regelwerk von BroLegends (Tom, 19.12.2026: „so ein Hilfe-Tab-Regelwerk … alle Fähigkeiten, Elemente,
 * Auto-Attacks, Item-Shops … wo man so eine Übersicht hat, bevor man queued").
 *
 * Eine eigene Seite über dem Startbild, mit Reitern: So geht's, Elemente, Fähigkeiten, Auto-Angriffe, Händler,
 * Karte, Wirkungen. Jede Zahl und jeder Satz kommt aus dem Kern (`kern/elemente.ts`, `kern/faehigkeiten.ts`,
 * `kern/autoangriff.ts`, `kern/laden.ts`, `kern/welt.ts`) — das Regelwerk sagt deshalb nie etwas anderes als das
 * Spiel, und eine neue Fähigkeit steht von selbst drin. Keine Emojis: Zeichen kommen aus `Zeichen.tsx` und `Siegel`.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Regeln } from './Allein';
import { Siegel } from './Siegel';
import { Tippschicht, Wertmarke, Wirkmarke, Wirkmarken } from './Tipp';
import { Zeichen } from './Zeichen';
import { STEINE_HOECHSTENS, STUFEN_REIHE, stufenText } from './elementstand';
import { faehigkeitWerte, gegenstandMarken } from './karteninfo';
import { AUTOANGRIFFE, taktWort, weiteWort } from './kern/autoangriff';
import { ELEMENTE, ELEMENT_REIHE, type Element, VORRAT, elementZeichen } from './kern/elemente';
import { PLATZ_AB, PLATZ_NAMEN, PLATZ_TASTE, PLATZ_ULT, RANG_MAX, ULT_AB, beschreibe, faehigkeitPer } from './kern/faehigkeiten';
import { LAGER } from './kern/karte';
import { GEGENSTAENDE, type Gegenstand, LADEN_RADIUS, LOHN, MEISTER_MAX, POSTEN, POSTEN_WOZU, TASCHE, VERKAUF_ANTEIL, gegenstandNr } from './kern/laden';
import { DRACHE_AB, KILL_ZIEL, MONSTER, STUFE_MAX } from './kern/welt';
import { WIRKARTEN, WIRKART_REIHE, faehigkeitWirkarten, gegenstandWirkarten } from './kern/wirkarten';
import stil from './regelwerk.module.css';

/** Die Reiter in der Reihenfolge, in der man sie liest. Exportiert für den Test. */
export const REITER = [
  { id: 'start', name: 'So geht’s', zeichen: 'pokal' },
  { id: 'elemente', name: 'Elemente', zeichen: 'funken' },
  { id: 'faehigkeiten', name: 'Fähigkeiten', zeichen: 'zauberbuch' },
  { id: 'auto', name: 'Auto-Angriffe', zeichen: 'schwerter' },
  { id: 'haendler', name: 'Händler', zeichen: 'muenze' },
  { id: 'karte', name: 'Karte', zeichen: 'drache' },
  { id: 'wirkungen', name: 'Wirkungen', zeichen: 'sanduhr' },
] as const;
export type Reiter = (typeof REITER)[number]['id'];

const GOLD = '#ffe27a';
const farbe = (e: Element): React.CSSProperties => ({ '--farbe': ELEMENTE[e].farbe }) as React.CSSProperties;
const komma = (x: number): string => String(x).replace('.', ',');

/** Alle Fähigkeiten eines Elements, je Platz (Q, E, F, R). Exportiert für den Test. */
export const faehigkeitenVon = (e: Element): { platz: number; ids: readonly string[] }[] => VORRAT[e].map((ids, platz) => ({ platz, ids }));

const GRUNDTEILE = GEGENSTAENDE.filter((g) => g.aus.length === 0).sort((a, b) => a.preis - b.preis);
const MEISTER = GEGENSTAENDE.filter((g) => g.aus.length > 0).sort((a, b) => a.preis - b.preis);
/** Meisterstücke nach Element, die ohne Element zuletzt. */
const MEISTER_GRUPPEN: { element: Element | null; liste: Gegenstand[] }[] = [
  ...ELEMENT_REIHE.map((e) => ({ element: e as Element | null, liste: MEISTER.filter((g) => g.element === e) })),
  { element: null, liste: MEISTER.filter((g) => !g.element) },
].filter((gr) => gr.liste.length > 0);

const MONSTER_TEXT = {
  robbe: { name: 'Robbe', text: 'Heilt dich sofort um 15 % deines Lebens.' },
  yeti: { name: 'Yeti', text: '45 Sekunden lang treffen deine Auto-Angriffe 20 % härter.' },
  drache: { name: 'Eisdrache', text: 'Drachenfeuer für dein ganzes Team: je Drache 10 % mehr Schaden und Leben, bis zu dreimal, bis zum Ende.' },
} as const;

function Abschnitt({ titel, unter, children }: { titel: string; unter?: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <section className={stil.abschnitt}>
      <h3>
        {titel}
        {unter && <small>{unter}</small>}
      </h3>
      {children}
    </section>
  );
}

function Start(): React.JSX.Element {
  return (
    <>
      <Abschnitt titel="Das Spiel in einer Minute">
        <Regeln />
      </Abschnitt>
      <Abschnitt titel="Stufen und Ränge">
        <ul className={stil.fakten}>
          <li>
            Du startest auf Stufe 0 und wählst zuerst deinen Auto-Angriff. Er hat ein Element und zählt dafür mit wie eine Fähigkeit.
          </li>
          <li>
            Bis Stufe {STUFE_MAX}. Jede Stufe bringt einen Punkt: für einen freien Platz eine neue Fähigkeit (drei zur Wahl), sonst einen Rang mehr.
          </li>
          <li>
            Vier Plätze: {PLATZ_TASTE.slice(0, PLATZ_ULT).join(', ')} ab Stufe {PLATZ_AB[0]}, die Ult auf {PLATZ_TASTE[PLATZ_ULT]} ab Stufe {PLATZ_AB[PLATZ_ULT]}. Jede Fähigkeit hat {RANG_MAX} Ränge; die Ult steigt auf Stufe {ULT_AB.join(', ')}.
          </li>
          <li>
            Gewonnen hat, wer zuerst {KILL_ZIEL} Kills hat oder den gegnerischen Nexus zerstört.
          </li>
        </ul>
      </Abschnitt>
    </>
  );
}

function Elemente({ onZeige }: { onZeige: (e: Element) => void }): React.JSX.Element {
  return (
    <>
      <p className={stil.vorwort}>
        Sechs Elemente. Je mehr Steine eines Elements du hast, desto stärker sein Bonus: Fähigkeiten, dein Auto-Angriff und ein Meisterstück des Elements zählen je einen Stein, höchstens {STEINE_HOECHSTENS}.
      </p>
      <div className={stil.elemente}>
        {ELEMENT_REIHE.map((e) => (
          <article key={e} className={stil.element} style={farbe(e)}>
            <header>
              <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={ELEMENTE[e].farbe} groesse={46} form="rund" lebendig />
              <div>
                <h4>{ELEMENTE[e].name}</h4>
                <p>{ELEMENTE[e].kurz}</p>
              </div>
            </header>
            <ol className={stil.stufen}>
              {STUFEN_REIHE.map((n) => (
                <li key={n}>
                  <b>{n}</b>
                  <span>
                    {stufenText(e, n)
                      .split(' · ')
                      .map((teil) => (
                        <span key={teil}>{teil}</span>
                      ))}
                  </span>
                </li>
              ))}
            </ol>
            <button type="button" className={stil.weiter} onClick={() => onZeige(e)}>
              {VORRAT[e].reduce((s, l) => s + l.length, 0)} Fähigkeiten ansehen
            </button>
          </article>
        ))}
      </div>
    </>
  );
}

function Faehigkeiten({ element, onElement }: { element: Element; onElement: (e: Element) => void }): React.JSX.Element {
  const [rang, setRang] = useState(1);
  return (
    <>
      <div className={stil.filter}>
        <div className={stil.chips} role="group" aria-label="Element">
          {ELEMENT_REIHE.map((e) => (
            <button key={e} type="button" className={stil.chip} style={farbe(e)} aria-pressed={e === element} onClick={() => onElement(e)}>
              <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={ELEMENTE[e].farbe} groesse={26} form="rund" />
              {ELEMENTE[e].name}
            </button>
          ))}
        </div>
        <div className={stil.raenge} role="group" aria-label="Rang">
          <span>Rang</span>
          {Array.from({ length: RANG_MAX }, (_, i) => i + 1).map((r) => (
            <button key={r} type="button" aria-pressed={r === rang} onClick={() => setRang(r)}>
              {r}
            </button>
          ))}
        </div>
      </div>
      {faehigkeitenVon(element).map(({ platz, ids }) => (
        <Abschnitt key={platz} titel={`${PLATZ_TASTE[platz]} · ${PLATZ_NAMEN[platz]}${platz === PLATZ_ULT ? '' : ' Fähigkeit'}`} unter={`ab Stufe ${PLATZ_AB[platz]}`}>
          <div className={stil.karten}>
            {ids.map((id) => {
              const f = faehigkeitPer(id);
              if (!f) return null;
              return (
                <article key={id} className={stil.karte} style={farbe(element)}>
                  <Siegel gruppe="faehigkeiten" name={f.id} farbe={ELEMENTE[element].farbe} groesse={52} />
                  <div>
                    <h4>{f.name}</h4>
                    <p>{beschreibe(f, rang)}</p>
                    <div className={stil.marken}>
                      {faehigkeitWerte(f, rang).map((m) => (
                        <Wertmarke key={m.name} {...m} />
                      ))}
                      <Wirkmarken arten={faehigkeitWirkarten(f)} wort />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </Abschnitt>
      ))}
    </>
  );
}

function Auto(): React.JSX.Element {
  return (
    <>
      <p className={stil.vorwort}>
        Dein Auto-Angriff ist die erste Wahl des Spiels, noch auf Stufe 0. Er trifft von selbst, was in Reichweite ist, hat eine eigene Wirkung und zählt als Stein für sein Element.
      </p>
      <div className={stil.karten}>
        {ELEMENT_REIHE.map((e) => {
          const a = AUTOANGRIFFE[e];
          return (
            <article key={e} className={stil.karte} style={farbe(e)}>
              <Siegel gruppe="faehigkeiten" name={a.id} farbe={ELEMENTE[e].farbe} groesse={52} />
              <div>
                <h4>
                  {a.name} <small>{ELEMENTE[e].name}</small>
                </h4>
                <p>{a.text}</p>
                <div className={stil.marken}>
                  <Wertmarke zeichen="funken" wert={String(a.schaden)} name="Schaden je Treffer" text={`+${komma(a.schadenJeStufe)} je Stufe ab Stufe 2`} farbe="#ffb37a" />
                  <Wertmarke zeichen="sanduhr" wert={taktWort(a)} name="Zeit zwischen zwei Angriffen" />
                  <Wertmarke zeichen="weite" wert={weiteWort(a)} name="Reichweite" farbe="#b6f08a" />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}

function Ding({ g }: { g: Gegenstand }): React.JSX.Element {
  const f = g.element ? ELEMENTE[g.element].farbe : GOLD;
  return (
    <article className={stil.karte} style={{ '--farbe': f } as React.CSSProperties}>
      <Siegel gruppe="gegenstaende" name={g.id} farbe={f} groesse={52} />
      <div>
        <h4>
          {g.name}
          <small className={stil.preis}>
            <Zeichen name="muenze" /> {g.preis}
          </small>
        </h4>
        <p>{g.wozu}</p>
        {g.passiv && (
          <p className={stil.wirkung}>
            <b>{g.passiv.name}:</b> {g.passiv.text}
          </p>
        )}
        {g.aktiv && (
          <p className={stil.wirkung}>
            <b>{g.aktiv.name}</b> (auslösen, alle {komma(g.aktiv.abkling)} s): {g.aktiv.text}
          </p>
        )}
        {g.aus.length > 0 && <p className={stil.teile}>Gebaut aus: {g.aus.map((id) => GEGENSTAENDE[gegenstandNr(id)]?.name ?? id).join(' + ')}</p>}
        <div className={stil.marken}>
          {gegenstandMarken(g).map((m) => (
            <Wertmarke key={m.name} {...m} />
          ))}
          <Wirkmarken arten={gegenstandWirkarten(g)} wort />
        </div>
      </div>
    </article>
  );
}

function Haendler(): React.JSX.Element {
  return (
    <>
      <Abschnitt titel="So kaufst du ein">
        <ul className={stil.fakten}>
          <li>Der Händler hat offen, solange du nah am eigenen Brunnen stehst (bis {LADEN_RADIUS} m, innerhalb der goldenen Linie).</li>
          <li>
            Du startest mit {LOHN.start} Münzen und bekommst jede Sekunde {LOHN.jeSekunde} dazu. Vasallen geben {LOHN.fern} bis {LOHN.belagerer}, ein Turm {LOHN.turm}, ein Kill {LOHN.kill}.
          </li>
          <li>
            Die Tasche hat {TASCHE} Plätze. Grundteile geben Werte; aus zwei oder drei Grundteilen baust du ein Meisterstück mit eigener Wirkung. Höchstens {MEISTER_MAX} Meisterstücke.
          </li>
          <li>Was du schon hast, wird beim Bauen verrechnet. Verkaufen bringt {Math.round(VERKAUF_ANTEIL * 100)} % des Preises zurück.</li>
          <li>Ein Meisterstück mit Elementzeichen zählt als Stein für dieses Element.</li>
        </ul>
      </Abschnitt>
      <Abschnitt titel="Wachposten" unter={`${POSTEN.preis} Münzen`}>
        <p className={stil.vorwort}>
          {POSTEN_WOZU} Bis zu {POSTEN.tasche} trägst du bei dir, {POSTEN.gestellt} dürfen gleichzeitig stehen.
        </p>
      </Abschnitt>
      <Abschnitt titel="Grundteile" unter={`${GRUNDTEILE.length} Stück`}>
        <div className={stil.karten}>
          {GRUNDTEILE.map((g) => (
            <Ding key={g.id} g={g} />
          ))}
        </div>
      </Abschnitt>
      {MEISTER_GRUPPEN.map(({ element, liste }) => (
        <Abschnitt key={element ?? 'frei'} titel={element ? `Meisterstücke · ${ELEMENTE[element].name}` : 'Meisterstücke · für alle'} unter={`${liste.length} Stück`}>
          <div className={stil.karten}>
            {liste.map((g) => (
              <Ding key={g.id} g={g} />
            ))}
          </div>
        </Abschnitt>
      ))}
    </>
  );
}

function Karte(): React.JSX.Element {
  const lager = (typ: keyof typeof MONSTER): number => LAGER.filter((l) => l.typ === typ).length;
  return (
    <>
      <Abschnitt titel="Lanes, Türme, Nexus">
        <ul className={stil.fakten}>
          <li>Zwei Lanes führen von deinem Nexus zum gegnerischen. Auf jeder stehen Türme; erst wenn sie gefallen sind, ist der Nexus dran.</li>
          <li>Vasallen laufen in Wellen beide Lanes hinunter. Geh mit deiner Welle vor: Türme schießen zuerst auf Vasallen.</li>
          <li>Im hohen Gras bist du unsichtbar, bis jemand mit hineinläuft oder ein Wachposten daneben steht.</li>
          <li>Am eigenen Brunnen heilst du und kaufst ein.</li>
        </ul>
      </Abschnitt>
      <Abschnitt titel="Dschungel" unter="zwischen den Lanes und außen daneben">
        <div className={stil.karten}>
          {(Object.keys(MONSTER) as (keyof typeof MONSTER)[]).map((typ) => (
            <article key={typ} className={stil.karte} style={{ '--farbe': GOLD } as React.CSSProperties}>
              <span className={stil.rund}>
                <Zeichen name={typ === 'drache' ? 'drache' : 'kraft'} farbe={GOLD} />
              </span>
              <div>
                <h4>
                  {MONSTER_TEXT[typ].name} <small>{lager(typ) === 1 ? 'in der Mitte' : `${lager(typ)} Lager`}</small>
                </h4>
                <p>{MONSTER_TEXT[typ].text}</p>
                <p className={stil.teile}>
                  {MONSTER[typ].hp} Leben · {LOHN[typ]} Münzen · {MONSTER[typ].xp} Erfahrung · kommt nach {MONSTER[typ].wieder} s wieder
                  {typ === 'drache' ? ` · erscheint zum ersten Mal nach ${DRACHE_AB} s` : ''}
                </p>
              </div>
            </article>
          ))}
        </div>
      </Abschnitt>
    </>
  );
}

function Wirkungen(): React.JSX.Element {
  return (
    <>
      <p className={stil.vorwort}>Diese Marken stehen an Fähigkeiten und Meisterstücken. Dieselben Wörter erscheinen im Spiel über dem Pinguin, solange die Wirkung anhält.</p>
      <ul className={stil.wirkarten}>
        {WIRKART_REIHE.map((w) => (
          <li key={w}>
            <Wirkmarke art={w} wort />
            <span>{WIRKARTEN[w].text}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Regelwerk({ onZu, start = 'start', element: zuerst = 'eis' }: { onZu: () => void; start?: Reiter; element?: Element }): React.JSX.Element {
  const [reiter, setReiter] = useState<Reiter>(start);
  const [element, setElement] = useState<Element>(zuerst);
  const blatt = useRef<HTMLDivElement>(null);
  const inhalt = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const taste = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onZu();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onZu]);
  const zeige = (r: Reiter): void => {
    setReiter(r);
    if (inhalt.current) inhalt.current.scrollTop = 0;
  };
  // Am Handy passt die Reiterleiste nicht in eine Zeile: Der gewählte Reiter rückt ins Bild.
  useEffect(() => {
    const knopf = blatt.current?.querySelector(`[data-reiter="${reiter}"]`);
    if (knopf && typeof knopf.scrollIntoView === 'function') knopf.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [reiter]);
  // Per Portal an <body>: Das Blatt vor dem Duell liegt in der Bühne, und dort bezöge sich `position: fixed` auf sie.
  return createPortal(
    <div className={stil.schleier} role="dialog" aria-modal="true" aria-label="Regelwerk" data-regelwerk="" onClick={onZu}>
      <div ref={blatt} className={stil.blatt} onClick={(e) => e.stopPropagation()}>
        <header className={stil.kopf}>
          <h2>
            <Zeichen name="zauberbuch" farbe={GOLD} /> Regelwerk
          </h2>
          <button type="button" className={stil.zu} onClick={onZu}>
            Schließen
          </button>
        </header>
        <nav className={stil.reiter} aria-label="Kapitel">
          {REITER.map((r) => (
            <button key={r.id} type="button" aria-pressed={r.id === reiter} data-reiter={r.id} onClick={() => zeige(r.id)}>
              <Zeichen name={r.zeichen} />
              {r.name}
            </button>
          ))}
        </nav>
        <div ref={inhalt} className={stil.inhalt}>
          {reiter === 'start' && <Start />}
          {reiter === 'elemente' && (
            <Elemente
              onZeige={(e) => {
                setElement(e);
                zeige('faehigkeiten');
              }}
            />
          )}
          {reiter === 'faehigkeiten' && <Faehigkeiten element={element} onElement={setElement} />}
          {reiter === 'auto' && <Auto />}
          {reiter === 'haendler' && <Haendler />}
          {reiter === 'karte' && <Karte />}
          {reiter === 'wirkungen' && <Wirkungen />}
        </div>
        <Tippschicht wurzel={blatt} />
      </div>
    </div>,
    document.body,
  );
}

/** Der Knopf, der das Regelwerk öffnet — fürs Startbild und fürs Blatt vor dem Duell. */
export function RegelwerkKnopf({ klein }: { klein?: boolean }): React.JSX.Element {
  const [offen, setOffen] = useState(false);
  return (
    <>
      <button type="button" className={stil.knopf} data-klein={klein ? '' : undefined} data-regelwerk-knopf="" onClick={() => setOffen(true)}>
        <Zeichen name="zauberbuch" />
        <span>
          <b>Regelwerk</b>
          {!klein && <small>Elemente, Fähigkeiten, Auto-Angriffe, Händler</small>}
        </span>
      </button>
      {offen && <Regelwerk onZu={() => setOffen(false)} />}
    </>
  );
}
