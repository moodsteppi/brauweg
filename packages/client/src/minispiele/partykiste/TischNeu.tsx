/**
 * Der Tisch der Partykiste im neuen Look (Robin, 06.12.2026): Kopfband,
 * Rundenintro, Siegertreppchen — wie Tafelrunde neu, Pinguin-Kegeln und Golf
 * mit den gemalten Messing- und Holzteilen aus `/tafelrunde/neu/ui/`.
 *
 * Die Teile hängen als CSS-Hintergrund (`tisch-neu.css`), kein `<img>` auf
 * eine Datei, die fehlen könnte (CLAUDE.md). Nur das Profilbild ist ein
 * `<img>` — und fällt beim Fehler auf den Anfangsbuchstaben zurück.
 *
 * Gerechnet wird hier nichts: Wer dran ist, wer abgegeben hat und wer beim
 * „Weiter" fehlt, steht fertig in der Sicht (`daten.amZug`, `gehandelt`,
 * `weiterFehlen`); die Rangfolge kommt als `tabelle` mit `platz`.
 */
import '@fontsource/lilita-one';
import '@fontsource-variable/nunito';
import './tisch-neu.css';

import { useEffect, useState } from 'react';

import type { SeatInfo } from '../../protocol';
import { SitzGesicht } from './Gesicht';
import { namenFuer } from './Runden';
import { MINISPIEL_NAME, ansageFuer, zaehlerWort, type PartykisteSicht } from './sicht';
import { tz, tzAnzahl } from './text';

/** So lange steht das Rundenintro — kurz genug, dass niemand darauf wartet. */
export const INTRO_MS = 2000;

/** Zwischen zwei Stufen des Treppchens (Platz 3, dann 2, dann 1). */
export const TREPPCHEN_TAKT_MS = 800;

/**
 * Finale der Partie: letzte Runde, Punkte zählen doppelt. Das Feld ergänzt
 * das Modul (parallel, 06.12.2026); bis es in `PartykisteSicht` steht, wird
 * es hier vorsichtig gelesen — ein Server ohne das Feld zeigt kein Finale.
 */
export function istFinale(sicht: PartykisteSicht): boolean {
  return (sicht as { finale?: boolean }).finale === true;
}

/** Wer in einem Reihum-Spiel gerade dran ist — sonst null (alle gleichzeitig). */
function reihumDran(sicht: PartykisteSicht): number | null {
  if (sicht.phase !== 'spiel') return null;
  const daten = sicht.daten as { amZug?: unknown };
  return typeof daten.amZug === 'number' ? daten.amZug : null;
}

const PFEIL_ZURUECK = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m15 5-7 7 7 7" />
  </svg>
);
const ZEICHEN_STAND = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
    <path d="M7 20V11M12 20V5M17 20v-6" />
  </svg>
);
const ZEICHEN_ZU = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

/**
 * Kopfband am Tisch: runder Messingknopf zurück, Plakette mit Runde und
 * Minispiel, Knopf für den Stand — darunter die Spielerschilder.
 *
 * Bis zwölf Leute ohne Überlauf: höchstens vier Spalten (bei bis zu sechs
 * drei), der Name kürzt sich, die Punktzahl nie — wie bei Kegeln und Golf.
 */
export function Kopfband({
  sicht,
  sitze,
  titel,
  unter,
  tafel,
  onTafel,
  onVerlassen,
  frist,
}: {
  sicht: PartykisteSicht;
  sitze: readonly SeatInfo[];
  /** Statt des Minispielnamens (Endstand). */
  titel?: string;
  /** Statt „Runde 4/12". */
  unter?: string;
  tafel?: boolean;
  onTafel?: () => void;
  onVerlassen?: () => void;
  /** Phasenfrist vom Server (`phaseDeadline`) — nur für den Zeitbalken. */
  frist?: number | null;
}): React.JSX.Element {
  const finale = istFinale(sicht) && !sicht.fertig;
  const dran = sicht.fertig ? null : reihumDran(sicht);
  const fehlen = sicht.weiterFehlen ?? null;
  const zahl = sicht.sitze;
  const spalten = zahl <= 4 ? zahl : zahl <= 6 ? 3 : 4;
  const sitzListe = Array.from({ length: zahl }, (_, i) => i);

  return (
    <header className="pkn-kopf" data-finale={finale ? '' : undefined}>
      <div className="pkn-kopfzeile">
        {onVerlassen ? (
          <button className="pkn-rund" type="button" onClick={onVerlassen} aria-label={tz('verlassen')}>
            {PFEIL_ZURUECK}
          </button>
        ) : null}
        <div className="pkn-plakette">
          <strong className="pk-spielname">{titel ?? MINISPIEL_NAME[sicht.art]}</strong>
          <small className="pk-rundenzahl">
            {unter ?? tz('tisch.runde', { n: sicht.rundeNr + 1, von: sicht.runden })}
          </small>
        </div>
        {onTafel ? (
          <button
            className="pkn-rund pk-tafelknopf"
            type="button"
            aria-pressed={tafel === true}
            aria-label={tafel ? tz('tisch.zurRunde') : tz('tisch.stand')}
            onClick={onTafel}
          >
            {tafel ? ZEICHEN_ZU : ZEICHEN_STAND}
          </button>
        ) : null}
      </div>
      {finale ? <p className="pkn-finale">{tz('tisch.finale')}</p> : null}
      <ul className="pkn-schilder" style={{ '--pkn-spalten': spalten } as React.CSSProperties} aria-label={tz('tisch.spieler')}>
        {sitzListe.map((sitz) => {
          const name = namenFuer([...sitze], sitz);
          const ich = sitz === sicht.sitz;
          const weg = sicht.ausgestiegen.includes(sitz);
          const istDran = dran === sitz;
          const wartet = !weg && fehlen !== null && fehlen.includes(sitz);
          /* Abgegeben zählt nur, wo alle gleichzeitig handeln — reihum heißt
             `gehandelt` etwas anderes, und dort zeigt das Leuchten, wer dran ist. */
          const fertig = !weg && !wartet && dran === null && !sicht.fertig && sicht.gehandelt.includes(sitz);
          const punkte = sicht.punkte[sitz] ?? 0;
          const zustand = weg
            ? tz('tisch.weg', { name })
            : istDran
              ? tz('tisch.dran', { name })
              : wartet
                ? tz('tisch.wartet', { name })
                : fertig
                  ? tz('tisch.fertig', { name })
                  : name;
          return (
            <li
              key={sitz}
              className="pkn-schild"
              data-pk-schild={sitz}
              data-ich={ich ? '' : undefined}
              data-dran={istDran ? '' : undefined}
              data-fertig={fertig ? '' : undefined}
              data-wartet={wartet ? '' : undefined}
              data-weg={weg ? '' : undefined}
              data-lager={sicht.lager ? sicht.lager[sitz] : undefined}
              aria-label={`${zustand}, ${tzAnzahl('tisch.punkte', punkte)}`}
            >
              <SitzGesicht sitze={sitze} sitz={sitz} name={name} />
              <span className="pkn-schild-name" aria-hidden="true">
                {ich ? tz('tisch.schildDu') : name}
              </span>
              <b aria-hidden="true">{punkte}</b>
            </li>
          );
        })}
      </ul>
      <Zeitbalken frist={sicht.fertig ? null : (frist ?? null)} />
    </header>
  );
}

/**
 * Der dünne Zeitbalken ganz unten, von voll nach leer bis zur Phasenfrist des
 * Servers (10 Sekunden, „Hand hoch"). Voll ist, was beim ersten Blick übrig
 * war — die Sicht nennt nur die Frist (wie Kegeln und Tafelrunde). Der Effekt
 * hängt an der Zahl `frist`, nicht an der Sicht (CLAUDE.md).
 */
function Zeitbalken({ frist }: { frist: number | null }): React.JSX.Element | null {
  const [anteil, setAnteil] = useState<number | null>(null);
  useEffect(() => {
    if (frist === null) {
      setAnteil(null);
      return;
    }
    const gesamt = Math.max(1, frist - Date.now());
    const tick = (): void => setAnteil(Math.max(0, Math.min(1, (frist - Date.now()) / gesamt)));
    tick();
    const uhr = window.setInterval(tick, 250);
    return () => window.clearInterval(uhr);
  }, [frist]);
  if (anteil === null) return null;
  return (
    <div className="pkn-zeitbalken" aria-hidden="true">
      <span style={{ transform: `scaleX(${anteil})` }} data-knapp={anteil < 0.25 ? '' : undefined} />
    </div>
  );
}

/**
 * Welche Runde gerade angesagt wird — jede neue einmal, für INTRO_MS.
 *
 * Der Schlüssel ist die Rundennummer, nicht die Sicht: Jeder Serverfunk
 * bringt ein neues Sicht-Objekt, und ein Effekt daran räumte seinen Timer ab
 * (CLAUDE.md, „React-Effekte an einen Schlüssel hängen").
 */
export function useRundenIntro(rundeNr: number | null): number | null {
  const [zeige, setZeige] = useState<number | null>(null);
  useEffect(() => {
    if (rundeNr === null) return;
    setZeige(rundeNr);
    const uhr = window.setTimeout(() => setZeige(null), INTRO_MS);
    return () => window.clearTimeout(uhr);
  }, [rundeNr]);
  return zeige !== null && zeige === rundeNr ? zeige : null;
}

/** Das Banner „Runde 5 · Imposter" mit der Einzeiler-Regel, wie das Wechselbanner bei Kegeln. */
export function RundenIntro({ sicht, fest }: { sicht: PartykisteSicht; fest?: boolean }): React.JSX.Element {
  const finale = istFinale(sicht);
  return (
    <div
      className="pkn-intro"
      data-fest={fest ? '' : undefined}
      data-finale={finale ? '' : undefined}
      data-pk-intro={sicht.rundeNr}
      role="status"
    >
      <small>{finale ? tz('tisch.finale') : tz('tisch.runde', { n: sicht.rundeNr + 1, von: sicht.runden })}</small>
      <strong>{MINISPIEL_NAME[sicht.art]}</strong>
      <p>{ansageFuer(sicht.art, sicht.trinkmodus)}</p>
    </div>
  );
}

/**
 * Das Siegertreppchen im Endstand: Platz 3, dann 2, dann 1, je TREPPCHEN_TAKT_MS
 * — bei „weniger Bewegung" sofort alle drei. Die Plätze kommen aus der Sicht
 * (`tabelle`, schon nach `platz` geordnet), hier wird nur die Reihenfolge des
 * Aufdeckens bestimmt.
 */
export function Siegertreppchen({
  sicht,
  sitze,
  sofort,
}: {
  sicht: PartykisteSicht;
  sitze: readonly SeatInfo[];
  /** Ohne Aufdecken (Schaukasten, Tests). */
  sofort?: boolean;
}): React.JSX.Element {
  const reihen = [...sicht.tabelle].sort((a, b) => a.platz - b.platz || a.sitz - b.sitz).slice(0, 3);
  const ruhig =
    sofort === true ||
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [stufe, setStufe] = useState(ruhig ? 3 : 0);
  /* Ein Schritt je Takt, am Schlüssel `stufe` — der erste kommt schneller,
     damit der Endstand nicht leer dasteht. */
  useEffect(() => {
    if (ruhig || stufe >= 3) return;
    const uhr = window.setTimeout(() => setStufe((s) => Math.min(3, s + 1)), stufe === 0 ? TREPPCHEN_TAKT_MS / 2 : TREPPCHEN_TAKT_MS);
    return () => window.clearTimeout(uhr);
  }, [stufe, ruhig]);

  /* Links Platz 2, Mitte Platz 1, rechts Platz 3 — aufgedeckt von 3 nach 1. */
  const anordnung = [1, 0, 2];
  return (
    <ol className="pkn-treppchen" aria-label={tz('tisch.treppchen')}>
      {anordnung.map((index) => {
        const zeile = reihen[index];
        if (!zeile) return <li key={index} className="pkn-stufe" data-leer="" aria-hidden="true" />;
        const sichtbar = stufe >= 3 - index;
        const name = namenFuer([...sitze], zeile.sitz);
        return (
          <li
            key={index}
            className="pkn-stufe"
            data-rang={index + 1}
            data-ich={zeile.sitz === sicht.sitz ? '' : undefined}
            data-auf={sichtbar ? '' : undefined}
            data-pk-treppchen={index + 1}
          >
            <div className="pkn-stufe-person" aria-hidden={sichtbar ? undefined : true}>
              {index === 0 ? <span className="pkn-krone" aria-hidden="true" /> : null}
              <SitzGesicht sitze={sitze} sitz={zeile.sitz} name={name} klasse="pkn-gesicht is-gross" />
              <strong>{zeile.sitz === sicht.sitz ? tz('tisch.schildDu') : name}</strong>
              <span className="pkn-plakette-klein">{tzAnzahl('tisch.punkte', zeile.punkte)}</span>
              {zeile.schlucke > 0 ? (
                <small>
                  {zeile.schlucke} {zaehlerWort(sicht.trinkmodus, zeile.schlucke)}
                </small>
              ) : null}
            </div>
            <div className="pkn-sockel" aria-hidden="true">
              {zeile.platz}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
