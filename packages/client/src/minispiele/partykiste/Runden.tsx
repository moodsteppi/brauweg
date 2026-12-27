/**
 * Die sechs Minispiel-Ansichten der Partykiste.
 *
 * Alle sechs sehen absichtlich gleich aus: eine Buehne in der Mitte, darunter
 * die Schaltflaechen. Was auf der Buehne steht, ist das ganze Spiel — beim
 * Imposter EIN Wort, beim Quiz eine Frage, beim Bus drei Karten. Es gibt hier
 * keine Spielbretter, keine Animation und keine zweite Ebene: Der Abend findet
 * am Tisch statt, der Bildschirm nimmt nur die Entscheidung entgegen.
 *
 * Diese Datei bildet KEINE Regel nach. Ob eine Schaltflaeche erlaubt ist, sagt
 * die Sicht (`phase`, `amZug`, `gehandelt`); was eine Runde ergeben hat, sagt
 * die Sicht (`rundenPunkte`, `stimmen`, `richtig`). Eine zweite Fassung
 * derselben Regel laeuft beim ersten geaenderten Zaehler auseinander — siehe
 * CLAUDE.md, Tafelrunde.
 */

import { useState } from 'react';

import type { SeatInfo } from '../../protocol';
import {
  FARBZEICHEN,
  istRoteKarte,
  rangName,
  zaehlerWort,
  type BusSicht,
  type EntwederSicht,
  type ImposterSicht,
  type NiemalsSicht,
  type PartyAktion,
  type PartyKarte,
  type PartykisteSicht,
  type QuizSicht,
  type SchaetzSicht,
  type WahrheitPflichtSicht,
  type WerBinIchSicht,
  type WerEherSicht,
} from './sicht';
import { Buslinie } from './Buslinie';
import { SitzGesicht } from './Gesicht';
import { tz, tzAnzahl, zahl } from './text';
import { KategorienRunde, MehrheitRunde, RegelkartenRunde } from './RundenOhneUhr';
import { BombeRunde, KoenigsbecherRunde, ZehnSekundenRunde } from './RundenZeitdruck';
import { KennIchNichtKnopf } from './KennIchNicht';
import { WellenlaengeRunde } from './Wellenlaenge';
import { ZeitstrahlRunde } from './Zeitstrahl';

export interface RundenProps {
  sicht: PartykisteSicht;
  sitze: SeatInfo[];
  sende: (aktion: PartyAktion) => void;
  /**
   * Die Phasenfrist, die der SERVER mitschickt (`phaseDeadline`), oder null —
   * nur zum Anzeigen (10 Sekunden, RundenZeitdruck.tsx). Geschaltet wird auf
   * dem Server; bei der Bombe schickt er sie absichtlich nicht.
   */
  frist?: number | null;
  /**
   * Nur auf staging (seit 06.12.2026): meldet einen Namen bei „Kenn ich nicht"
   * still als unbekannt (`api.partykisteMelden`). Fehlt sie, wird nur getauscht.
   */
  meldeUnbekannt?: (name: string) => void;
}

/* --------------------------------------------------------------------------
 * Gemeinsame Bausteine
 * ----------------------------------------------------------------------- */

export function namenFuer(sitze: SeatInfo[], sitz: number): string {
  const eintrag = sitze.find((s) => s.seat === sitz);
  if (!eintrag) return tz('platz', { n: sitz + 1 });
  if (eintrag.isBot) return eintrag.displayName ?? tz('bot', { n: sitz + 1 });
  return eintrag.displayName ?? tz('platz', { n: sitz + 1 });
}

/** Die Buehne: eine Karte, auf der das Wesentliche steht. */
export function Buehne({
  oben,
  gross,
  unten,
  ton,
}: {
  oben?: string;
  gross: React.ReactNode;
  unten?: React.ReactNode;
  ton?: 'gut' | 'schlecht' | 'geheim';
}): React.JSX.Element {
  return (
    <div className="pk-buehne" data-ton={ton ?? undefined}>
      {oben ? <p className="pk-buehne-oben">{oben}</p> : null}
      <div className="pk-buehne-gross">{gross}</div>
      {unten ? <div className="pk-buehne-unten">{unten}</div> : null}
    </div>
  );
}

/** Eine Reihe grosser Schaltflaechen — die einzige Eingabe, die es hier gibt. */
export function Wahl({
  weit,
  children,
}: {
  weit?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="pk-wahl" data-weit={weit ? '' : undefined}>
      {children}
    </div>
  );
}

/**
 * Wer beim „Weiter" aller noch fehlt — mit Namen, auf jedem Bildschirm, auch
 * bei dem, der schon getippt hat. Die Liste kommt fertig aus der Sicht
 * (`weiterFehlen`); steht dort null, wartet der Tisch gerade nicht auf ein
 * „Weiter", und es steht nichts da.
 */
export function FehlenNoch({ sicht, sitze }: { sicht: PartykisteSicht; sitze: SeatInfo[] }): React.JSX.Element | null {
  /* `?? null`: Ein Server von vor dem 07.10.2026 schickt das Feld nicht. */
  const fehlen = sicht.weiterFehlen ?? null;
  if (!fehlen || fehlen.length === 0) return null;
  return (
    <p className="pk-wartet pk-fehlen" aria-live="polite" data-pk-fehlen="">
      {tz('fehlenNoch')}{' '}
      {fehlen.map((s, i) => (
        <span key={s}>
          {i > 0 ? ', ' : null}
          <strong data-ich={s === sicht.sitz ? '' : undefined}>{s === sicht.sitz ? tz('du') : namenFuer(sitze, s)}</strong>
        </span>
      ))}
    </p>
  );
}

/** Warten auf die anderen — mit Zahl, damit man weiss, ob es hakt. */
export function Wartet({ sicht, sitze }: { sicht: PartykisteSicht; sitze?: SeatInfo[] }): React.JSX.Element {
  /* An den drei „Weiter"-Stellen nennt die Sicht die Fehlenden selbst — dann
     stehen hier Namen statt einer Zahl. */
  const fehlen = sicht.weiterFehlen ?? null;
  if (sitze && fehlen !== null) {
    return fehlen.length > 0 ? (
      <FehlenNoch sicht={sicht} sitze={sitze} />
    ) : (
      <p className="pk-wartet">{tz('gleichWeiter')}</p>
    );
  }
  /* In der Abrechnung tippen Bots kein "Weiter" — sie zaehlen als fertig,
     sonst stuende hier "Noch 3 Leute", die es nie gibt. */
  const bots = sicht.phase === 'ergebnis' ? sicht.botSitze.filter((b) => !sicht.gehandelt.includes(b)).length : 0;
  const offen = sicht.sitze - sicht.ausgestiegen.length - sicht.gehandelt.length - bots;
  return (
    <p className="pk-wartet">
      {offen > 0 ? tzAnzahl('nochOffen', offen) : tz('gleichWeiter')}
    </p>
  );
}

/** Eine Spielkarte. Gezeichnet und nicht geladen — vier Zeichen reichen. */
export function Karte({ karte, zu }: { karte?: PartyKarte; zu?: boolean }): React.JSX.Element {
  if (zu || !karte) return <div className="pk-karte is-zu" aria-label={tz('verdeckteKarte')} />;
  const rot = istRoteKarte(karte);
  return (
    <div className="pk-karte" data-rot={rot ? '' : undefined}>
      <span className="pk-karte-rang">{rangName(karte.rang)}</span>
      <span className="pk-karte-farbe">{FARBZEICHEN[karte.farbe] ?? '♠'}</span>
    </div>
  );
}

/** Schaltflaechen mit den Namen der Mitspieler — zum Zeigen und Verdaechtigen. */
export function Leute({
  sicht,
  sitze,
  gewaehlt,
  gesperrt,
  beiWahl,
}: {
  sicht: PartykisteSicht;
  sitze: SeatInfo[];
  gewaehlt: number;
  gesperrt: boolean;
  beiWahl: (ziel: number) => void;
}): React.JSX.Element {
  const ziele: number[] = [];
  for (let s = 0; s < sicht.sitze; s++) {
    if (s !== sicht.sitz && !sicht.ausgestiegen.includes(s)) ziele.push(s);
  }
  return (
    <div className="pk-leute">
      {ziele.map((ziel) => (
        <button
          key={ziel}
          type="button"
          className="pk-person"
          data-gewaehlt={gewaehlt === ziel ? '' : undefined}
          disabled={gesperrt}
          onClick={() => beiWahl(ziel)}
        >
          {/* Seit 06.12.2026 als kleines Schild mit Gesicht (tisch-neu.css).
              Das Gesicht ist aria-hidden: Der Knopf heisst weiter wie der Mensch. */}
          <SitzGesicht sitze={sitze} sitz={ziel} name={namenFuer(sitze, ziel)} />
          <span className="pk-person-name">{namenFuer(sitze, ziel)}</span>
        </button>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------------------
 * Imposter
 * ----------------------------------------------------------------------- */

function ImposterRunde({ sicht, sitze, sende }: RundenProps): React.JSX.Element {
  const daten = sicht.daten as ImposterSicht;

  /*
   * Der Imposter sieht, dass er es ist, und bekommt statt des Wortes nur den
   * Hinweis. Bis zum 19.09.2026 bekam er ein Nachbarwort und merkte es erst
   * spaet — das war fuer die Ehrlichen lustig und fuer ihn nur verwirrend.
   */
  const karte = daten.binImposter ? (
    <>
      <span className="pk-wort">IMPOSTER</span>
      <span className="pk-hinweis">{tz('imposter.hinweis', { hinweis: daten.hinweis ?? '-' })}</span>
    </>
  ) : (
    <span className="pk-wort">{daten.meinWort ?? '-'}</span>
  );
  const reihe = (
    <ol className="pk-reihe" aria-label={tz('imposter.reihenfolge')}>
      {daten.reihenfolge.map((s) => (
        <li key={s} data-ich={s === sicht.sitz ? '' : undefined}>
          {namenFuer(sitze, s)}
        </li>
      ))}
    </ol>
  );

  if (sicht.phase === 'sehen') {
    const gesehen = sicht.gehandelt.includes(sicht.sitz);
    return (
      <>
        <Buehne
          oben={daten.binImposter ? tz('imposter.duBistEs') : tz('imposter.deinWortGeheim')}
          gross={<span className="pk-karte-inhalt">{karte}</span>}
          ton={daten.binImposter ? 'schlecht' : 'geheim'}
        />
        <p className="pk-ansage">{tz('imposter.reiheAnsage')}</p>
        {reihe}
        {gesehen ? (
          <Wartet sicht={sicht} sitze={sitze} />
        ) : (
          <>
            <Wahl>
              <button type="button" className="pk-knopf is-gross" onClick={() => sende({ art: 'bereit' })}>
                {tz('imposter.gesehen')}
              </button>
            </Wahl>
            <FehlenNoch sicht={sicht} sitze={sitze} />
          </>
        )}
      </>
    );
  }

  if (sicht.phase === 'spiel') {
    const abgestimmt = sicht.gehandelt.includes(sicht.sitz);
    return (
      <>
        <Buehne
          oben={daten.binImposter ? tz('imposter.duBistImposter') : tz('imposter.deinWort')}
          gross={
            <span className="pk-wort is-klein">
              {daten.binImposter ? tz('imposter.hinweis', { hinweis: daten.hinweis ?? '-' }) : (daten.meinWort ?? '-')}
            </span>
          }
          unten={
            <span>
              {daten.redeRunde > 1 ? tz('imposter.rederunde', { n: daten.redeRunde }) : ''}
              {tz('imposter.reihum')}
            </span>
          }
        />
        {reihe}
        <Leute
          sicht={sicht}
          sitze={sitze}
          gewaehlt={-1}
          gesperrt={abgestimmt}
          beiWahl={(ziel) => sende({ art: 'stimme', ziel })}
        />
        {/*
          Statt zu stimmen: noch eine Rederunde verlangen. Mehr als die Haelfte
          der Anwesenden muss das wollen, dann faellt jede bisherige Stimme und
          die Reihenfolge rueckt um einen Platz. Der Zaehler zeigt, wie nah es
          ist — sonst tippt einer und wundert sich, dass nichts passiert.
        */}
        {daten.nochmalMoeglich ? (
          <button
            type="button"
            className="pk-knopf is-neben"
            disabled={abgestimmt}
            data-gewaehlt={daten.nochmal.includes(sicht.sitz) ? '' : undefined}
            onClick={() => sende({ art: 'nochmal' })}
          >
            {tz('imposter.nochmal')}
            <small className="pk-zaehler">
              {tz('imposter.noetig', {
                ist: daten.nochmal.length,
                soll: Math.floor((sicht.sitze - sicht.ausgestiegen.length) / 2) + 1,
              })}
            </small>
          </button>
        ) : null}
        {abgestimmt ? <Wartet sicht={sicht} /> : null}
      </>
    );
  }

  const taeter = daten.imposter ?? -1;
  const ertappt = daten.ertappt === true;
  return (
    <>
      <Buehne
        oben={ertappt ? tz('imposter.ertappt') : tz('imposter.durchgekommen')}
        gross={
          <span className="pk-wort is-klein">
            {taeter === sicht.sitz ? tz('imposter.duWarstEs') : tz('imposter.warEs', { name: namenFuer(sitze, taeter) })}
          </span>
        }
        unten={
          <span>
            {tz('imposter.wortDerRunde')} <strong>{daten.echtesWort}</strong>
          </span>
        }
        ton={ertappt ? 'gut' : 'schlecht'}
      />
      <ul className="pk-liste">
        {(daten.stimmen ?? []).map((ziel, sitz) =>
          ziel < 0 ? null : (
            <li key={sitz}>
              <span>{namenFuer(sitze, sitz)}</span>
              <span className="muted">{tz('imposter.zeigteAuf', { name: namenFuer(sitze, ziel) })}</span>
            </li>
          ),
        )}
      </ul>
    </>
  );
}

/* --------------------------------------------------------------------------
 * Allgemeinwissen
 * ----------------------------------------------------------------------- */

function QuizRunde({ sicht, sitze, sende }: RundenProps): React.JSX.Element {
  const daten = sicht.daten as QuizSicht;
  const auf = daten.richtig !== null;
  const gewaehlt = daten.meineWahl;

  return (
    <>
      <Buehne gross={<span className="pk-frage">{daten.frage}</span>} />
      <Wahl weit>
        {daten.antworten.map((antwort, i) => (
          <button
            key={i}
            type="button"
            className="pk-knopf is-antwort"
            data-richtig={auf && daten.richtig === i ? '' : undefined}
            data-daneben={auf && gewaehlt === i && daten.richtig !== i ? '' : undefined}
            data-gewaehlt={!auf && gewaehlt === i ? '' : undefined}
            disabled={auf || gewaehlt >= 0}
            onClick={() => sende({ art: 'antwort', wahl: i })}
          >
            {antwort}
          </button>
        ))}
      </Wahl>
      {!auf && gewaehlt >= 0 ? <Wartet sicht={sicht} /> : null}
      {auf ? (
        <ul className="pk-liste">
          {(daten.wahl ?? []).map((wahl, sitz) =>
            sicht.ausgestiegen.includes(sitz) ? null : (
              <li key={sitz} data-gut={wahl === daten.richtig ? '' : undefined}>
                <span>{namenFuer(sitze, sitz)}</span>
                <span className="muted">
                  {wahl < 0 ? tz('quiz.keineAntwort') : (daten.antworten[wahl] ?? '-')}
                </span>
              </li>
            ),
          )}
        </ul>
      ) : null}
    </>
  );
}

/* --------------------------------------------------------------------------
 * Wer bin ich
 * ----------------------------------------------------------------------- */

function WerBinIchRunde({ sicht, sitze, sende, meldeUnbekannt }: RundenProps): React.JSX.Element {
  const daten = sicht.daten as WerBinIchSicht;
  const binDran = sicht.amZug === sicht.sitz;
  const auf = sicht.phase === 'ergebnis';

  return (
    <>
      <Buehne
        oben={binDran ? tz('duBistDran') : tz('istDran', { name: namenFuer(sitze, daten.amZug) })}
        gross={
          <span className="pk-wort is-klein">
            {binDran ? tz('werbinich.fragAus') : (daten.namen[daten.amZug] ?? '?')}
          </span>
        }
        unten={
          binDran ? (
            <span>{tz('werbinich.nurJaNein')}</span>
          ) : (
            <span>{tz('werbinich.antwortet')}</span>
          )
        }
        ton={binDran ? 'geheim' : undefined}
      />
      <div className="pk-stirnen">
        {daten.namen.map((name, sitz) =>
          sicht.ausgestiegen.includes(sitz) ? null : (
            <div
              key={sitz}
              className="pk-stirn"
              data-ich={sitz === sicht.sitz ? '' : undefined}
              data-dran={sitz === daten.amZug ? '' : undefined}
              data-fertig={daten.erfolg[sitz] === 1 ? 'gut' : daten.erfolg[sitz] === 0 ? 'weg' : undefined}
            >
              <span className="pk-stirn-name">{name ?? '? ? ?'}</span>
              <span className="pk-stirn-wer">{namenFuer(sitze, sitz)}</span>
              {/* Seit 06.12.2026: an jedem fremden Namen, den die Sicht als tauschbar nennt. */}
              <KennIchNichtKnopf sicht={sicht} sitz={sitz} wer={namenFuer(sitze, sitz)} sende={sende} melde={meldeUnbekannt} />
            </div>
          ),
        )}
      </div>
      {binDran && !auf ? (
        <Wahl>
          <button type="button" className="pk-knopf is-gut" onClick={() => sende({ art: 'geraten', erfolg: true })}>
            {tz('werbinich.erraten')}
          </button>
          <button type="button" className="pk-knopf is-weg" onClick={() => sende({ art: 'geraten', erfolg: false })}>
            {tz('werbinich.aufgeben')}
          </button>
        </Wahl>
      ) : null}
    </>
  );
}

/* --------------------------------------------------------------------------
 * Ich hab noch nie
 * ----------------------------------------------------------------------- */

function NiemalsRunde({ sicht, sitze, sende }: RundenProps): React.JSX.Element {
  const daten = sicht.daten as NiemalsSicht;
  const auf = daten.gestanden !== null;

  return (
    <>
      <Buehne gross={<span className="pk-frage">{daten.text}</span>} />
      {auf ? (
        <ul className="pk-liste">
          {(daten.gestanden ?? []).map((wert, sitz) =>
            sicht.ausgestiegen.includes(sitz) ? null : (
              <li key={sitz} data-gut={wert !== 1 ? '' : undefined}>
                <span>{namenFuer(sitze, sitz)}</span>
                <span className="muted">{wert === 1 ? tz('niemals.getan') : tz('niemals.nochNie')}</span>
              </li>
            ),
          )}
        </ul>
      ) : (
        <>
          <Wahl>
            <button
              type="button"
              className="pk-knopf is-weg"
              data-gewaehlt={daten.meine === 1 ? '' : undefined}
              disabled={daten.meine >= 0}
              onClick={() => sende({ art: 'gestehen', ja: true })}
            >
              {tz('niemals.habIch')}
            </button>
            <button
              type="button"
              className="pk-knopf is-gut"
              data-gewaehlt={daten.meine === 0 ? '' : undefined}
              disabled={daten.meine >= 0}
              onClick={() => sende({ art: 'gestehen', ja: false })}
            >
              {tz('niemals.nochNieKnopf')}
            </button>
          </Wahl>
          {daten.meine >= 0 ? <Wartet sicht={sicht} /> : null}
        </>
      )}
    </>
  );
}

/* --------------------------------------------------------------------------
 * Wer wuerde eher
 * ----------------------------------------------------------------------- */

function WerEherRunde({ sicht, sitze, sende }: RundenProps): React.JSX.Element {
  const daten = sicht.daten as WerEherSicht;
  const auf = daten.stimmen !== null;

  if (auf) {
    const zaehler = new Array<number>(sicht.sitze).fill(0);
    for (const ziel of daten.stimmen ?? []) if (ziel >= 0) zaehler[ziel] = (zaehler[ziel] ?? 0) + 1;
    const meiste = Math.max(1, ...zaehler);
    return (
      <>
        <Buehne gross={<span className="pk-frage">{daten.text}</span>} />
        <div className="pk-balken">
          {zaehler.map((zahl, sitz) =>
            sicht.ausgestiegen.includes(sitz) ? null : (
              <div key={sitz} className="pk-balken-zeile">
                <span className="pk-balken-name">{namenFuer(sitze, sitz)}</span>
                <span className="pk-balken-spur">
                  <span className="pk-balken-fuellung" style={{ width: `${(zahl / meiste) * 100}%` }} />
                </span>
                <span className="pk-balken-zahl">{zahl}</span>
              </div>
            ),
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <Buehne gross={<span className="pk-frage">{daten.text}</span>} />
      <Leute
        sicht={sicht}
        sitze={sitze}
        gewaehlt={daten.meineStimme}
        gesperrt={daten.meineStimme >= 0}
        beiWahl={(ziel) => sende({ art: 'stimme', ziel })}
      />
      {daten.meineStimme >= 0 ? <Wartet sicht={sicht} /> : null}
    </>
  );
}

/* --------------------------------------------------------------------------
 * Bus fahren
 * ----------------------------------------------------------------------- */

/* Frage und die beiden Knoepfe je Stufe. Funktionen statt Listen, damit die
   Woerter beim Zeichnen in der aktiven Sprache nachgeschlagen werden. */
function busFrage(stufe: number): string {
  return tz(`bus.frage.${stufe}`);
}
function busWahl(stufe: number, wahl: number): string | undefined {
  return stufe >= 0 && stufe <= 2 && (wahl === 0 || wahl === 1) ? tz(`bus.wahl.${stufe}.${wahl}`) : undefined;
}

function BusRunde({ sicht, sitze, sende }: RundenProps): React.JSX.Element {
  const daten = sicht.daten as BusSicht;
  const binDran = sicht.amZug === sicht.sitz;
  const auf = sicht.phase === 'ergebnis';
  const stufe = Math.min(2, Math.max(0, daten.stufe));
  // Am Ende der Runde steht der Bus dort, wo die letzte Fahrt aufhörte.
  const station = auf && daten.letzter ? (daten.letzter.richtig ? 3 : daten.letzter.stufe) : daten.stufe;
  const panne = daten.letzter !== null && !daten.letzter.richtig && (auf || daten.letzter.sitz === daten.amZug);

  return (
    <>
      <Buehne
        oben={auf ? tz('bus.ausgefahren') : binDran ? tz('bus.duFaehrst') : tz('bus.faehrt', { name: namenFuer(sitze, daten.amZug) })}
        gross={
          <div className="pk-busfahrt">
            {/* Die Strecke: Station = richtige Tipps der laufenden Fahrt;
                nach dem Ende der Runde das Ergebnis der letzten Fahrt. */}
            <Buslinie station={station} panne={panne} />
            <div className="pk-kartenreihe">
              <Karte karte={daten.offen[0]} zu={daten.offen.length < 1} />
              <Karte karte={daten.offen[1]} zu={daten.offen.length < 2} />
              <Karte karte={daten.offen[2]} zu={daten.offen.length < 3} />
            </div>
          </div>
        }
        unten={
          daten.letzter ? (
            <span className="pk-letzter-tipp" data-gut={daten.letzter.richtig ? '' : undefined}>
              {/* Die Karte, die den Tipp entschieden hat. Nach einem Fehlgriff
                  ist die Fahrt vorbei und die Reihe oben wieder leer — ohne
                  sie sähe niemand, was eigentlich gekommen ist. */}
              <span className="pk-mini-karte">
                <Karte karte={daten.letzter.karte} />
              </span>
              {namenFuer(sitze, daten.letzter.sitz)}:{' '}
              {busWahl(daten.letzter.stufe, daten.letzter.wahl) ?? '?'} -{' '}
              {daten.letzter.richtig ? tz('bus.richtig') : tz('bus.daneben', { wort: zaehlerWort(sicht.trinkmodus, 1) })}
            </span>
          ) : (
            <span>{tz('bus.dreiTipps')}</span>
          )
        }
      />
      {binDran && !auf ? (
        <>
          <p className="pk-busfrage">{busFrage(stufe)}</p>
          <Wahl>
            <button type="button" className="pk-knopf is-gross" onClick={() => sende({ art: 'tipp', wahl: 0 })}>
              {busWahl(stufe, 0)}
            </button>
            <button type="button" className="pk-knopf is-gross" onClick={() => sende({ art: 'tipp', wahl: 1 })}>
              {busWahl(stufe, 1)}
            </button>
          </Wahl>
        </>
      ) : null}
      <ul className="pk-liste">
        {daten.treffer.map((treffer, sitz) =>
          sicht.ausgestiegen.includes(sitz) || treffer < 0 ? null : (
            <li key={sitz} data-gut={treffer === 3 ? '' : undefined}>
              <span>{namenFuer(sitze, sitz)}</span>
              <span className="muted">{tz('bus.treffer', { n: treffer })}</span>
            </li>
          ),
        )}
      </ul>
    </>
  );
}

/* --------------------------------------------------------------------------
 * Schaetzen
 * ----------------------------------------------------------------------- */

function SchaetzRunde({ sicht, sitze, sende }: RundenProps): React.JSX.Element {
  const daten = sicht.daten as SchaetzSicht;
  const auf = daten.antwort !== null;
  const [eingabe, setEingabe] = useState('');
  const abgegeben = daten.meine !== null;
  const wert = Number(eingabe.replace(',', '.'));
  const gueltig = eingabe.trim() !== '' && Number.isFinite(wert);

  if (auf) {
    const antwort = daten.antwort ?? 0;
    const reihen = (daten.schaetzung ?? [])
      .map((s, sitz) => ({ sitz, s }))
      .filter(({ sitz }) => !sicht.ausgestiegen.includes(sitz))
      .sort((x, y) => {
        const dx = x.s === null ? Infinity : Math.abs(x.s - antwort);
        const dy = y.s === null ? Infinity : Math.abs(y.s - antwort);
        return dx - dy;
      });
    return (
      <>
        <Buehne
          oben={tz('schaetzen.antwort')}
          gross={
            <span className="pk-wort is-klein">
              {zahl(antwort)} {daten.einheit}
            </span>
          }
          unten={<span>{daten.frage}</span>}
          ton="gut"
        />
        <ul className="pk-liste">
          {reihen.map(({ sitz, s }, i) => (
            <li key={sitz} data-gut={i === 0 && s !== null ? '' : undefined}>
              <span>{namenFuer(sitze, sitz)}</span>
              <span className="muted">{s === null ? tz('schaetzen.keine') : `${zahl(s)} ${daten.einheit}`}</span>
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <>
      <Buehne gross={<span className="pk-frage">{daten.frage}</span>} unten={<span>{tz('schaetzen.antwortIn', { einheit: daten.einheit })}</span>} />
      {abgegeben ? (
        <>
          <p className="pk-busfrage">
            {tz('schaetzen.deine')} {daten.meine === null ? '' : zahl(daten.meine)} {daten.einheit}
          </p>
          <Wartet sicht={sicht} />
        </>
      ) : (
        <form
          className="pk-wahl"
          onSubmit={(e) => {
            e.preventDefault();
            if (gueltig) sende({ art: 'schaetzung', wert });
          }}
        >
          <input
            className="pk-zahl"
            type="text"
            inputMode="decimal"
            placeholder={tz('schaetzen.zahl')}
            value={eingabe}
            onChange={(e) => setEingabe(e.target.value)}
            aria-label={tz('schaetzen.schaetzungIn', { einheit: daten.einheit })}
          />
          <button type="submit" className="pk-knopf is-haupt" disabled={!gueltig}>
            {tz('schaetzen.tippen')}
          </button>
        </form>
      )}
    </>
  );
}

/* --------------------------------------------------------------------------
 * Entweder – oder
 * ----------------------------------------------------------------------- */

function EntwederRunde({ sicht, sitze, sende }: RundenProps): React.JSX.Element {
  const daten = sicht.daten as EntwederSicht;
  const auf = daten.seite !== null;
  const zaehlA = (daten.seite ?? []).filter((s, i) => s === 0 && !sicht.ausgestiegen.includes(i)).length;
  const zaehlB = (daten.seite ?? []).filter((s, i) => s === 1 && !sicht.ausgestiegen.includes(i)).length;

  return (
    <>
      <Buehne
        gross={
          <span className="pk-frage">
            {daten.a} <span className="muted">{tz('entweder.oder')}</span> {daten.b}?
          </span>
        }
        unten={auf ? <span>{tz(`entweder.${zaehlA === zaehlB ? 'gleichstand' : 'minderheit'}${sicht.trinkmodus ? '' : 'Ohne'}`)}</span> : undefined}
      />
      <Wahl>
        <button
          type="button"
          className="pk-knopf is-gross"
          data-gewaehlt={daten.meine === 0 ? '' : undefined}
          data-richtig={auf && zaehlA > zaehlB ? '' : undefined}
          disabled={auf || daten.meine >= 0}
          onClick={() => sende({ art: 'seite', wahl: 0 })}
        >
          {daten.a}
          {auf ? <small className="pk-zaehler">{zaehlA}</small> : null}
        </button>
        <button
          type="button"
          className="pk-knopf is-gross"
          data-gewaehlt={daten.meine === 1 ? '' : undefined}
          data-richtig={auf && zaehlB > zaehlA ? '' : undefined}
          disabled={auf || daten.meine >= 0}
          onClick={() => sende({ art: 'seite', wahl: 1 })}
        >
          {daten.b}
          {auf ? <small className="pk-zaehler">{zaehlB}</small> : null}
        </button>
      </Wahl>
      {!auf && daten.meine >= 0 ? <Wartet sicht={sicht} /> : null}
      {auf ? (
        <ul className="pk-liste">
          {(daten.seite ?? []).map((s, sitz) =>
            sicht.ausgestiegen.includes(sitz) ? null : (
              <li key={sitz}>
                <span>{namenFuer(sitze, sitz)}</span>
                <span className="muted">{s === 0 ? daten.a : s === 1 ? daten.b : tz('entweder.keineWahl')}</span>
              </li>
            ),
          )}
        </ul>
      ) : null}
    </>
  );
}

/* --------------------------------------------------------------------------
 * Wahrheit oder Pflicht
 * ----------------------------------------------------------------------- */

function WahrheitPflichtRunde({ sicht, sitze, sende }: RundenProps): React.JSX.Element {
  const daten = sicht.daten as WahrheitPflichtSicht;
  const binDran = sicht.amZug === sicht.sitz;
  const auf = sicht.phase === 'ergebnis';
  const wahl = daten.gewaehlt[daten.amZug] ?? -1;
  const text = daten.text[daten.amZug] ?? '';
  const wer = binDran ? tz('duBistDran') : tz('istDran', { name: namenFuer(sitze, daten.amZug) });

  return (
    <>
      {wahl < 0 ? (
        <Buehne
          oben={auf ? tz('wp.vorbei') : wer}
          gross={<span className="pk-wort is-klein">{auf ? tz('wp.alleDurch') : tz('wp.frage')}</span>}
          ton={binDran && !auf ? 'geheim' : undefined}
        />
      ) : (
        <Buehne
          oben={`${wer} · ${wahl === 1 ? tz('wp.pflicht') : tz('wp.wahrheit')}`}
          gross={<span className="pk-frage">{text}</span>}
          unten={binDran ? <span>{tz('wp.machEs')}</span> : <span>{tz('wp.zuschauen')}</span>}
          ton={binDran ? 'geheim' : undefined}
        />
      )}
      {binDran && !auf ? (
        wahl < 0 ? (
          <Wahl>
            <button type="button" className="pk-knopf is-gross" onClick={() => sende({ art: 'wahl', pflicht: false })}>
              {tz('wp.wahrheit')}
            </button>
            <button type="button" className="pk-knopf is-gross" onClick={() => sende({ art: 'wahl', pflicht: true })}>
              {tz('wp.pflicht')}
            </button>
          </Wahl>
        ) : (
          <Wahl>
            <button type="button" className="pk-knopf is-gut" onClick={() => sende({ art: 'erledigt', ja: true })}>
              {tz('wp.gemacht')}
            </button>
            <button type="button" className="pk-knopf is-weg" onClick={() => sende({ art: 'erledigt', ja: false })}>
              {tz('wp.gekniffen')}
            </button>
          </Wahl>
        )
      ) : null}
      <ul className="pk-liste">
        {daten.erfolg.map((e, sitz) =>
          sicht.ausgestiegen.includes(sitz) || e < 0 ? null : (
            <li key={sitz} data-gut={e === 1 ? '' : undefined}>
              <span>
                {namenFuer(sitze, sitz)} <span className="muted">· {daten.gewaehlt[sitz] === 1 ? tz('wp.pflicht') : tz('wp.wahrheit')}</span>
              </span>
              <span className="muted">{e === 1 ? tz('wp.gemachtKlein') : tz('wp.gekniffenKlein')}</span>
            </li>
          ),
        )}
      </ul>
    </>
  );
}

/* --------------------------------------------------------------------------
 * Die Weiche
 * ----------------------------------------------------------------------- */

export function Runde(props: RundenProps): React.JSX.Element {
  switch (props.sicht.daten.art) {
    case 'imposter':
      return <ImposterRunde {...props} />;
    case 'quiz':
      return <QuizRunde {...props} />;
    case 'werbinich':
      return <WerBinIchRunde {...props} />;
    case 'niemals':
      return <NiemalsRunde {...props} />;
    case 'wereher':
      return <WerEherRunde {...props} />;
    case 'busfahrer':
      return <BusRunde {...props} />;
    case 'schaetzen':
      return <SchaetzRunde {...props} />;
    case 'entweder':
      return <EntwederRunde {...props} />;
    case 'wahrheitpflicht':
      return <WahrheitPflichtRunde {...props} />;
    /* Die drei ohne Uhr (RundenOhneUhr.tsx). Mehrheitsraten merkt sich die
       eigene Antwort im Zustand — der Schluessel wirft ihn je Runde weg. */
    case 'kategorien':
      return <KategorienRunde {...props} />;
    case 'mehrheit':
      return <MehrheitRunde key={props.sicht.rundeNr} {...props} />;
    case 'regelkarte':
      return <RegelkartenRunde {...props} />;
    /* Die drei mit Uhr (RundenZeitdruck.tsx) — die Uhr selbst laeuft auf dem Server. */
    case 'bombe':
      return <BombeRunde {...props} />;
    case 'zehnsekunden':
      return <ZehnSekundenRunde {...props} />;
    case 'koenigsbecher':
      return <KoenigsbecherRunde {...props} />;
    /* Die zwei vom 06.12.2026 — der Schluessel wirft Regler und Antippen je Runde weg. */
    case 'wellenlaenge':
      return <WellenlaengeRunde key={props.sicht.rundeNr} {...props} />;
    case 'zeitstrahl':
      return <ZeitstrahlRunde key={props.sicht.rundeNr} {...props} />;
  }
}
