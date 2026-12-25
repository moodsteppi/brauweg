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

import { Regeln } from './Regeln';
import { Siegel } from './Siegel';
import { Tippschicht, Wertmarke, Wirkmarke, Wirkmarken } from './Tipp';
import { Zeichen } from './Zeichen';
import { STEINE_HOECHSTENS, STUFEN_REIHE, stufenText } from './elementstand';
import { faehigkeitWerte, gegenstandMarken } from './karteninfo';
import { AUTOANGRIFFE, taktWort, weiteWort } from './kern/autoangriff';
import { ELEMENTE, ELEMENT_REIHE, type Element, VORRAT, elementZeichen } from './kern/elemente';
import { PLATZ_AB, PLATZ_NAMEN, PLATZ_TASTE, PLATZ_ULT, RANG_MAX, ULT_AB, beschreibe, faehigkeitPer } from './kern/faehigkeiten';
import { LAGER } from './kern/karte';
import { GEGENSTAENDE, type Gegenstand, LADEN_RADIUS, LOHN, MEISTER_MAX, POSTEN, TASCHE, VERKAUF_ANTEIL, gegenstandNr, postenWozu } from './kern/laden';
import { DRACHE_AB, KILL_ZIEL, MONSTER, STUFE_MAX } from './kern/welt';
import { WIRKARTEN, WIRKART_REIHE, faehigkeitWirkarten, gegenstandWirkarten } from './kern/wirkarten';
import { prozent, ziffern } from './kern/texte';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import stil from './regelwerk.module.css';

/** Die Reiter in der Reihenfolge, in der man sie liest; der Name steht unter `brolegends.reiter.<id>`. Exportiert für den Test. */
export const REITER = [
  { id: 'start', zeichen: 'pokal' },
  { id: 'elemente', zeichen: 'funken' },
  { id: 'faehigkeiten', zeichen: 'zauberbuch' },
  { id: 'auto', zeichen: 'schwerter' },
  { id: 'haendler', zeichen: 'muenze' },
  { id: 'karte', zeichen: 'drache' },
  { id: 'wirkungen', zeichen: 'sanduhr' },
] as const;
export type Reiter = (typeof REITER)[number]['id'];

const GOLD = '#ffe27a';
const farbe = (e: Element): React.CSSProperties => ({ '--farbe': ELEMENTE[e].farbe }) as React.CSSProperties;

/** Alle Fähigkeiten eines Elements, je Platz (Q, E, F, R). Exportiert für den Test. */
export const faehigkeitenVon = (e: Element): { platz: number; ids: readonly string[] }[] => VORRAT[e].map((ids, platz) => ({ platz, ids }));

const GRUNDTEILE = GEGENSTAENDE.filter((g) => g.aus.length === 0).sort((a, b) => a.preis - b.preis);
const MEISTER = GEGENSTAENDE.filter((g) => g.aus.length > 0).sort((a, b) => a.preis - b.preis);
/** Meisterstücke nach Element, die ohne Element zuletzt. */
const MEISTER_GRUPPEN: { element: Element | null; liste: Gegenstand[] }[] = [
  ...ELEMENT_REIHE.map((e) => ({ element: e as Element | null, liste: MEISTER.filter((g) => g.element === e) })),
  { element: null, liste: MEISTER.filter((g) => !g.element) },
].filter((gr) => gr.liste.length > 0);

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
      <Abschnitt titel={t('brolegends.buch.minute')}>
        <Regeln />
      </Abschnitt>
      <Abschnitt titel={t('brolegends.buch.stufen')}>
        <ul className={stil.fakten}>
          <li>
            {t('brolegends.buch.stufe0')}
          </li>
          <li>
            {tf('brolegends.buch.punkte', { n: STUFE_MAX })}
          </li>
          <li>
            {tf('brolegends.buch.plaetze', { tasten: PLATZ_TASTE.slice(0, PLATZ_ULT).join(', '), ab: PLATZ_AB[0]!, ult: PLATZ_TASTE[PLATZ_ULT]!, ultAb: PLATZ_AB[PLATZ_ULT]!, raenge: RANG_MAX, stufen: ULT_AB.join(', ') })}
          </li>
          <li>
            {tf('brolegends.buch.sieg', { n: KILL_ZIEL })}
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
        {tf('brolegends.buch.elemente', { n: STEINE_HOECHSTENS })}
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
                      .map((teil, i) => (
                        <span key={i}>{teil}</span>
                      ))}
                  </span>
                </li>
              ))}
            </ol>
            <button type="button" className={stil.weiter} onClick={() => onZeige(e)}>
              {tf('brolegends.buch.ansehen', { n: VORRAT[e].reduce((s, l) => s + l.length, 0) })}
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
        <div className={stil.chips} role="group" aria-label={t('brolegends.element')}>
          {ELEMENT_REIHE.map((e) => (
            <button key={e} type="button" className={stil.chip} style={farbe(e)} aria-pressed={e === element} onClick={() => onElement(e)}>
              <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={ELEMENTE[e].farbe} groesse={26} form="rund" />
              {ELEMENTE[e].name}
            </button>
          ))}
        </div>
        <div className={stil.raenge} role="group" aria-label={t('brolegends.rang')}>
          <span>{t('brolegends.rang')}</span>
          {Array.from({ length: RANG_MAX }, (_, i) => i + 1).map((r) => (
            <button key={r} type="button" aria-pressed={r === rang} onClick={() => setRang(r)}>
              {r}
            </button>
          ))}
        </div>
      </div>
      {faehigkeitenVon(element).map(({ platz, ids }) => (
        <Abschnitt key={platz} titel={platz === PLATZ_ULT ? `${PLATZ_TASTE[platz]} · ${PLATZ_NAMEN[platz]}` : tf('brolegends.buch.platz', { taste: PLATZ_TASTE[platz]!, platz: PLATZ_NAMEN[platz]! })} unter={tf('brolegends.buch.abStufe', { n: PLATZ_AB[platz]! })}>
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
        {t('brolegends.buch.auto')}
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
                  <Wertmarke zeichen="funken" wert={String(a.schaden)} name={t('brolegends.buch.schaden')} text={tf('brolegends.buch.jeStufe', { n: ziffern(a.schadenJeStufe) })} farbe="#ffb37a" />
                  <Wertmarke zeichen="sanduhr" wert={taktWort(a)} name={t('brolegends.buch.takt')} />
                  <Wertmarke zeichen="weite" wert={weiteWort(a)} name={t('brolegends.reichweite')} farbe="#b6f08a" />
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
            <b>{g.aktiv.name}</b> {tf('brolegends.buch.ausloesen', { n: ziffern(g.aktiv.abkling) })}: {g.aktiv.text}
          </p>
        )}
        {g.aus.length > 0 && <p className={stil.teile}>{tf('brolegends.buch.gebaut', { teile: g.aus.map((id) => GEGENSTAENDE[gegenstandNr(id)]?.name ?? id).join(' + ') })}</p>}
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
      <Abschnitt titel={t('brolegends.buch.einkauf')}>
        <ul className={stil.fakten}>
          <li>{tf('brolegends.buch.offen', { n: LADEN_RADIUS })}</li>
          <li>
            {tf('brolegends.buch.lohn', { start: LOHN.start, je: LOHN.jeSekunde, von: LOHN.fern, bis: LOHN.belagerer, turm: LOHN.turm, kill: LOHN.kill })}
          </li>
          <li>
            {tf('brolegends.buch.tasche', { n: TASCHE, max: MEISTER_MAX })}
          </li>
          <li>{tf('brolegends.buch.verkauf', { n: prozent(VERKAUF_ANTEIL) })}</li>
          <li>{t('brolegends.buch.stein')}</li>
        </ul>
      </Abschnitt>
      <Abschnitt titel={t('brolegends.posten')} unter={tf('brolegends.muenzen', { n: POSTEN.preis })}>
        <p className={stil.vorwort}>
          {tf('brolegends.buch.posten', { wozu: postenWozu(), n: POSTEN.tasche, m: POSTEN.gestellt })}
        </p>
      </Abschnitt>
      <Abschnitt titel={t('brolegends.grundteile')} unter={tf('brolegends.buch.stueck', { n: GRUNDTEILE.length })}>
        <div className={stil.karten}>
          {GRUNDTEILE.map((g) => (
            <Ding key={g.id} g={g} />
          ))}
        </div>
      </Abschnitt>
      {MEISTER_GRUPPEN.map(({ element, liste }) => (
        <Abschnitt key={element ?? 'frei'} titel={element ? tf('brolegends.buch.meister', { el: ELEMENTE[element].name }) : t('brolegends.buch.meisterAlle')} unter={tf('brolegends.buch.stueck', { n: liste.length })}>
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
      <Abschnitt titel={t('brolegends.buch.lanes')}>
        <ul className={stil.fakten}>
          <li>{t('brolegends.buch.lanes.weg')}</li>
          <li>{t('brolegends.buch.lanes.vasallen')}</li>
          <li>{t('brolegends.buch.lanes.gras')}</li>
          <li>{t('brolegends.buch.lanes.brunnen')}</li>
        </ul>
      </Abschnitt>
      <Abschnitt titel={t('brolegends.buch.dschungel')} unter={t('brolegends.buch.dschungel.wo')}>
        <div className={stil.karten}>
          {(Object.keys(MONSTER) as (keyof typeof MONSTER)[]).map((typ) => (
            <article key={typ} className={stil.karte} style={{ '--farbe': GOLD } as React.CSSProperties}>
              <span className={stil.rund}>
                <Zeichen name={typ === 'drache' ? 'drache' : 'kraft'} farbe={GOLD} />
              </span>
              <div>
                <h4>
                  {t(`brolegends.monster.${typ}`)} <small>{lager(typ) === 1 ? t('brolegends.buch.mitte') : tf('brolegends.buch.lager', { n: lager(typ) })}</small>
                </h4>
                <p>{t(`brolegends.monster.${typ}.text`)}</p>
                <p className={stil.teile}>
                  {tf(typ === 'drache' ? 'brolegends.buch.monster.erst' : 'brolegends.buch.monster', { hp: MONSTER[typ].hp, muenzen: LOHN[typ], xp: MONSTER[typ].xp, s: MONSTER[typ].wieder, ab: DRACHE_AB })}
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
      <p className={stil.vorwort}>{t('brolegends.buch.wirkungen')}</p>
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
    <div className={stil.schleier} role="dialog" aria-modal="true" aria-label={t('brolegends.regelwerk')} data-regelwerk="" onClick={onZu}>
      <div ref={blatt} className={stil.blatt} onClick={(e) => e.stopPropagation()}>
        <header className={stil.kopf}>
          <h2>
            <Zeichen name="zauberbuch" farbe={GOLD} /> {t('brolegends.regelwerk')}
          </h2>
          <button type="button" className={stil.zu} onClick={onZu}>
            {t('brolegends.regelwerk.schliessen')}
          </button>
        </header>
        <nav className={stil.reiter} aria-label={t('brolegends.regelwerk.kapitel')}>
          {REITER.map((r) => (
            <button key={r.id} type="button" aria-pressed={r.id === reiter} data-reiter={r.id} onClick={() => zeige(r.id)}>
              <Zeichen name={r.zeichen} />
              {t(`brolegends.reiter.${r.id}`)}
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
          <b>{t('brolegends.regelwerk')}</b>
          {!klein && <small>{t('brolegends.regelwerk.inhalt')}</small>}
        </span>
      </button>
      {offen && <Regelwerk onZu={() => setOffen(false)} />}
    </>
  );
}
