/**
 * Die Bahnauswahl der Golf-Lobby: Zufall, Kurs, Filter oder Einzelauswahl
 * (Robins Entscheidung vom 22.09.2026: alles davon).
 *
 * Ein reines Bauteil — gesteuert, ohne eigenen Server: Die Wahl kommt herein
 * und geht über `onWahl` hinaus. Wer sie wohin schickt, entscheidet der
 * Bildschirm (Bot-Tisch: in den Regelsatz beim Anlegen; Gruppe: `setRules`,
 * siehe `useBahnwahl.ts`). Welche Bahnen daraus werden, entscheidet das Modul
 * beim Start; hier wird nichts gezogen.
 *
 * Die Miniaturen zeichnet der echte Zeichner der Partie (`zeichnen.ts`) —
 * dieselbe Bahn, dieselben Farben, nur ohne Bälle. Kein `<img>`: Für vierzig
 * Bahnen gibt es keine Bilder, und eines auf eine Datei, die es nicht gibt,
 * ist der Fehler aus der CLAUDE.md.
 */

import { useEffect, useRef, useState } from 'react';

import { AuswahlFilter, AuswahlRaster, type AuswahlEintrag, passtZurSuche } from '../../hub';
import { t } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';
import { useBestmarken } from './Bahnrekord';
import {
  EIGENE_MAX,
  type Bahnwahl,
  type Lobbydaten,
  ZUFALL,
  beschreibeWahl,
  kursName,
  kursText,
  themaName,
  wahlUnfertig,
} from './bahnwahl';
import { weltMasse } from './kamera';
import type { Karte } from './karte';
import { neuePartie } from './physik';
import { Zeichner } from './zeichnen';
import { zahl } from './zahl';

/* --------------------------------------------------------------------------
 * Miniatur
 * ----------------------------------------------------------------------- */

/*
 * Immer nur EINE Miniatur auf einmal malen. Der Zeichner baut je Bahn eine
 * Nebenleinwand von bis zu 2048 px Kante (gut 10 MB); vierzig davon auf
 * einmal kosteten ein schwaches Handy den Grafikspeicher. Nacheinander ist
 * jede nach dem Malen wieder frei — gezeichnet steht nur das kleine Bild.
 */
let malkette: Promise<void> = Promise.resolve();

function naechstesBild(): Promise<void> {
  return new Promise((fertig) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => fertig());
    else setTimeout(fertig, 0);
  });
}

function male(leinwand: HTMLCanvasElement, karte: Karte): void {
  const zeichner = new Zeichner(leinwand);
  if (!zeichner.bereit) return;
  zeichner.messe();
  const welt = weltMasse(karte);
  const verhaeltnis = zeichner.seitenverhaeltnis;
  // Die ganze Bahn samt Rahmen, je nachdem, ob Breite oder Höhe drückt.
  const breite = Math.max(welt.breite, verhaeltnis > 0 ? welt.hoehe / verhaeltnis : welt.breite);
  // Null Sitze: eine Bahn ohne Bälle, nur Zonen, Wände, Loch und Fahne.
  const zustand = neuePartie({ saat: 1, sitze: 0, botSitze: [], loecher: 1, karten: [karte] });
  zeichner.zeichne({
    karte,
    zustand,
    vorher: zustand,
    anteil: 0,
    blick: { mx: welt.mx, my: welt.my, breite },
    eigenerSitz: -1,
    ziel: null,
    uhrMs: 0,
    uebersicht: true,
  });
}

/** Eine Bahn als Standbild, gemalt, sobald sie ins Bild kommt. */
export function Bahnminiatur({ karte }: { karte: Karte }): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const leinwand = ref.current;
    if (leinwand === null) return;
    let lebt = true;
    const auftrag = (): void => {
      malkette = malkette
        .then(naechstesBild)
        .then(() => {
          if (lebt && leinwand.isConnected) male(leinwand, karte);
        })
        .catch(() => {
          /* Ein Bild weniger — die Kachel hat ihren Namen trotzdem. */
        });
    };
    // Erst malen, wenn sie zu sehen ist: Vierzig Bahnen in einer Liste, von
    // denen am Handy vier im Bild sind.
    if (typeof IntersectionObserver !== 'function') {
      auftrag();
      return () => {
        lebt = false;
      };
    }
    const wache = new IntersectionObserver((eintraege) => {
      if (eintraege.some((e) => e.isIntersecting)) {
        wache.disconnect();
        auftrag();
      }
    });
    wache.observe(leinwand);
    return () => {
      lebt = false;
      wache.disconnect();
    };
  }, [karte]);

  return <canvas ref={ref} className="gf-bw-miniatur" data-golf-miniatur={karte.id} />;
}

/* --------------------------------------------------------------------------
 * Bahnauswahl
 * ----------------------------------------------------------------------- */

type Modus = Bahnwahl['art'];

const MODI: readonly { art: Modus; text: string }[] = [
  // Schlüssel, nicht Text: übersetzt wird beim Zeichnen, sonst sprang die Sprache nicht um.
  { art: 'zufall', text: 'golf.bahnen.modus.zufall' },
  { art: 'kurs', text: 'golf.bahnen.modus.kurs' },
  { art: 'filter', text: 'golf.bahnen.modus.filter' },
  { art: 'eigene', text: 'golf.bahnen.modus.eigene' },
];

const STUFEN = [1, 2, 3, 4, 5] as const;

/** „… · dein Bestes: 3" hinter den Untertitel, wenn es eine eigene Bestmarke gibt. */
function mitBestmarke(text: string, marke: number | undefined): string {
  return marke === undefined ? text : `${text} · ${t('golf.rekord.eigenes')}: ${marke}`;
}

/** Die Themen einer Bahn als Wörter, z. B. „Sand, Eis". */
function themenText(id: string, daten: Lobbydaten): string {
  const namen = (daten.bahnThemen[id] ?? []).flatMap((k) => {
    const thema = daten.themen.find((x) => x.kennung === k);
    return thema ? [themaName(thema)] : [];
  });
  return namen.length > 0 ? namen.join(', ') : t('golf.bahnen.ohneZonen');
}

/** Der Wechsel in einen Modus: mit einer sinnvollen ersten Wahl statt leer. */
function ersteWahl(art: Modus, daten: Lobbydaten): Bahnwahl {
  switch (art) {
    case 'zufall':
      return ZUFALL;
    case 'kurs':
      return { art: 'kurs', kurs: daten.kurse[0]?.kennung ?? '' };
    case 'filter':
      return { art: 'filter', schwierigkeit: [], thema: null };
    case 'eigene':
      return { art: 'eigene', bahnen: [] };
  }
}

export function Bahnauswahl({
  daten,
  wahl,
  onWahl,
  karten,
  kursSperre,
}: {
  /** `null`: Der Server liefert keine Lobbydaten — dann steht hier nichts, und es gilt Zufall. */
  daten: Lobbydaten | null;
  wahl: Bahnwahl;
  onWahl: (wahl: Bahnwahl) => void;
  karten: readonly Karte[];
  /**
   * Warum ein Kurs gesperrt ist (Zusatzpaket, das nicht gehoert) — oder
   * `undefined`. Kommt fertig vom Bildschirm (`useInhaltsSperren`); was
   * kostet, entscheidet der Server, nicht dieses Bauteil.
   */
  kursSperre?: (kurs: string) => string | undefined;
}): React.JSX.Element | null {
  const [suche, setSuche] = useState('');
  const [themaChip, setThemaChip] = useState<string | null>(null);
  // Eigene Bestmarke je Bahn auf der Kachel (Bahnrekord.tsx), nur in der Einzelauswahl.
  const bestmarken = useBestmarken(wahl.art === 'eigene');
  if (daten === null) return null;

  const nachId = new Map(karten.map((k) => [k.id, k]));

  return (
    <section className="gf-bw" aria-label={t('golf.bahnen.titel')} data-golf-bahnauswahl="">
      <h2 className="gf-bw-titel">{t('golf.bahnen.titel')}</h2>
      <div className="gf-stufen gf-bw-modus" role="group" aria-label={t('golf.bahnen.auswahl')}>
        {MODI.map((m) => (
          <button
            key={m.art}
            type="button"
            data-an={wahl.art === m.art ? '' : undefined}
            aria-pressed={wahl.art === m.art}
            onClick={() => {
              if (wahl.art !== m.art) onWahl(ersteWahl(m.art, daten));
            }}
          >
            {t(m.text)}
          </button>
        ))}
      </div>

      {wahl.art === 'zufall' && (
        <p className="gf-bw-hinweis">{tf('golf.bahnen.zufallHinweis', { n: zahl(karten.length) })}</p>
      )}

      {wahl.art === 'kurs' && (
        <>
          <AuswahlRaster
            label={t('golf.bahnen.modus.kurs')}
            className="gf-bw-raster"
            spalten={2}
            eintraege={daten.kurse.map((kurs): AuswahlEintrag => {
              const bahnen = kurs.bahnen.map((id) => nachId.get(id));
              const fehlt = bahnen.some((b) => b === undefined);
              const finale = bahnen[bahnen.length - 1];
              return {
                kennung: kurs.kennung,
                titel: kursName(kurs),
                untertitel: `${tn('golf.anzahl.loecher', kurs.bahnen.length, { n: zahl(kurs.bahnen.length) })} · ${kursText(kurs)}`,
                badge: Math.max(0, ...bahnen.map((b) => b?.schwierigkeit ?? 0)),
                vorschau: finale ? <Bahnminiatur karte={finale} /> : undefined,
                deaktiviert: fehlt ? t('golf.bahnen.neuLaden') : kursSperre?.(kurs.kennung),
              };
            })}
            gewaehlt={wahl.kurs}
            onWahl={(kennung) => onWahl({ art: 'kurs', kurs: kennung })}
          />
          {kursSperre !== undefined && daten.kurse.some((k) => kursSperre(k.kennung) !== undefined) && (
            <p className="gf-bw-hinweis" data-golf-kurssperre="">
              {t('golf.bahnen.kurssperre')}
            </p>
          )}
          <Folge ids={daten.kurse.find((k) => k.kennung === wahl.kurs)?.bahnen ?? []} karten={nachId} />
        </>
      )}

      {wahl.art === 'filter' && (
        <FilterWahl wahl={wahl} daten={daten} karten={karten} onWahl={onWahl} />
      )}

      {wahl.art === 'eigene' && (
        <>
          <AuswahlFilter
            suchtext={suche}
            onSuchtext={setSuche}
            platzhalter={t('golf.bahnen.suchen')}
            label={t('golf.bahnen.durchsuchen')}
            chips={daten.themen.map((thema) => ({ kennung: thema.kennung, text: themaName(thema) }))}
            chip={themaChip}
            onChip={(k) => setThemaChip((alt) => (alt === k ? null : k))}
          />
          <div className="gf-bw-folgekopf">
            <span>{tf('golf.bahnen.folge', { n: zahl(wahl.bahnen.length), max: zahl(EIGENE_MAX) })}</span>
            {wahl.bahnen.length > 0 && (
              <button type="button" className="gf-bw-leeren" onClick={() => onWahl({ art: 'eigene', bahnen: [] })}>
                {t('golf.bahnen.leeren')}
              </button>
            )}
          </div>
          <Folge ids={wahl.bahnen} karten={nachId} />
          {wahlUnfertig(wahl) !== null && <p className="gf-bw-hinweis">{wahlUnfertig(wahl)}</p>}
          <AuswahlRaster
            label={t('golf.bahnen.titel')}
            className="gf-bw-raster"
            spalten={2}
            mehrfach
            eintraege={karten
              .map((karte): AuswahlEintrag => {
                const platz = wahl.bahnen.indexOf(karte.id);
                return {
                  kennung: karte.id,
                  titel: karte.name,
                  untertitel: mitBestmarke(
                    platz >= 0 ? tf('golf.bahnen.loch', { n: zahl(platz + 1) }) : themenText(karte.id, daten),
                    bestmarken.get(karte.id),
                  ),
                  badge: karte.schwierigkeit,
                  vorschau: <Bahnminiatur karte={karte} />,
                  deaktiviert:
                    platz < 0 && wahl.bahnen.length >= EIGENE_MAX
                      ? tf('golf.bahnen.hoechstens', { n: zahl(EIGENE_MAX) })
                      : undefined,
                };
              })
              .filter((e) => passtZurSuche(e, suche))
              .filter((e) => themaChip === null || (daten.bahnThemen[e.kennung] ?? []).includes(themaChip))}
            gewaehlt={wahl.bahnen}
            onWahl={(_kennung, auswahl) => onWahl({ art: 'eigene', bahnen: auswahl })}
            leer={t('golf.bahnen.keineTreffer')}
          />
        </>
      )}
    </section>
  );
}

function FilterWahl({
  wahl,
  daten,
  karten,
  onWahl,
}: {
  wahl: Extract<Bahnwahl, { art: 'filter' }>;
  daten: Lobbydaten;
  karten: readonly Karte[];
  onWahl: (wahl: Bahnwahl) => void;
}): React.JSX.Element {
  /*
   * Nur eine Zählung für den Hinweis — gezogen wird im Modul. Ein Filter ohne
   * Treffer ist dort erlaubt und zieht aus allen; das sagt der Satz darunter.
   */
  const treffer = karten.filter(
    (k) =>
      (wahl.schwierigkeit.length === 0 || wahl.schwierigkeit.includes(k.schwierigkeit)) &&
      (wahl.thema === null || (daten.bahnThemen[k.id] ?? []).includes(wahl.thema)),
  ).length;
  const leer = wahl.schwierigkeit.length === 0 && wahl.thema === null;
  return (
    <div className="gf-bw-filter">
      <span className="gf-bw-zeilentitel">{t('golf.bahnen.schwierigkeit')}</span>
      <div className="aw-chips" role="group" aria-label={t('golf.bahnen.schwierigkeit')}>
        {STUFEN.map((s) => {
          const an = wahl.schwierigkeit.includes(s);
          return (
            <button
              key={s}
              type="button"
              className="aw-chip"
              aria-pressed={an}
              onClick={() =>
                onWahl({
                  ...wahl,
                  schwierigkeit: an ? wahl.schwierigkeit.filter((x) => x !== s) : [...wahl.schwierigkeit, s],
                })
              }
            >
              {tf('golf.bahnen.stufe', { n: zahl(s) })}
            </button>
          );
        })}
      </div>
      <span className="gf-bw-zeilentitel">{t('golf.bahnen.thema')}</span>
      <div className="aw-chips" role="group" aria-label={t('golf.bahnen.thema')}>
        {daten.themen.map((thema) => (
          <button
            key={thema.kennung}
            type="button"
            className="aw-chip"
            aria-pressed={wahl.thema === thema.kennung}
            onClick={() => onWahl({ ...wahl, thema: wahl.thema === thema.kennung ? null : thema.kennung })}
          >
            {themaName(thema)}
          </button>
        ))}
      </div>
      <p className="gf-bw-hinweis" data-golf-treffer={treffer}>
        {leer
          ? t('golf.bahnen.ohneFilter')
          : treffer === 0
            ? t('golf.bahnen.keinFilterTreffer')
            : tn('golf.bahnen.treffer', treffer, { n: zahl(treffer) })}
      </p>
    </div>
  );
}

/** Eine Bahnfolge als nummerierte Namen. */
function Folge({ ids, karten }: { ids: readonly string[]; karten: ReadonlyMap<string, Karte> }): React.JSX.Element | null {
  if (ids.length === 0) return null;
  return (
    <ol className="gf-bw-folge">
      {ids.map((id) => (
        <li key={id}>{karten.get(id)?.name ?? t('golf.bahnen.neueBahn')}</li>
      ))}
    </ol>
  );
}

/**
 * Was alle anderen in der Gruppe sehen: die Wahl in einem Satz, bei Kurs und
 * Einzelauswahl dazu die Folge.
 */
export function BahnauswahlAnzeige({
  daten,
  wahl,
  karten,
}: {
  daten: Lobbydaten | null;
  wahl: Bahnwahl;
  karten: readonly Karte[];
}): React.JSX.Element {
  const nachId = new Map(karten.map((k) => [k.id, k]));
  const ids =
    wahl.art === 'eigene'
      ? wahl.bahnen
      : wahl.art === 'kurs'
        ? (daten?.kurse.find((k) => k.kennung === wahl.kurs)?.bahnen ?? [])
        : [];
  return (
    <div className="gf-bw gf-bw-anzeige" data-golf-bahnanzeige="">
      <p className="gf-bw-hinweis">
        <strong>{t('golf.bahnen.anzeige')}</strong> {beschreibeWahl(wahl, daten)}
      </p>
      <Folge ids={ids} karten={nachId} />
    </div>
  );
}
