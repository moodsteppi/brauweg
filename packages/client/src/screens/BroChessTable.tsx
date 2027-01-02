import { useEffect, useRef, useState } from 'react';

import { aktiveSprache, t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { spiele } from '../klang';
import { szeneBild } from '../szenen';
import { Ladekreis } from '../Ladekreis';
import { Brett, ZEICHEN, ergebnis, statusText } from '../minispiele/brochess/Brett';
import { figurensatzAus } from '../minispiele/brochess/figurensatz';
import { Kronen } from '../minispiele/brochess/Kronen';
import { figurName, frischesEreignis, meldung, regelText, trenneAktionen, wahlHinweis } from '../minispiele/brochess/geheim';
import stil from '../minispiele/brochess/BroChess.module.css';
import type { BroChessAufgabe, BroChessSicht, BroChessWahl, Farbe } from '../minispiele/brochess/sicht';
import { Uhr } from '../minispiele/brochess/Uhr';
import { ARTNAME, ZEITKONTROLLEN, zeitText } from '../minispiele/brochess/zeit';
import { TurnClock, Wartebereich } from '../tisch';
import { useTable } from '../useTable';
import { useRueckfrage } from './HbBlatt';
import './hub-neu.css';
import './spiel-einstieg.css';

/** SAN-Buchstabe → Figurenzeichen, wie in jeder Zugliste mit Figurinen. */
const FIGURINE: Record<string, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };

function mitFigurinen(san: string): string {
  return san.startsWith('O-O') ? san : san.replace(/[KQRBN]/g, (b) => FIGURINE[b] ?? b);
}

/** Wie lange eine Meldung zur geheimen Dame stehen bleibt. */
const MELDUNG_MS = 5000;

/** „10 min · Rapid" aus der Uhr der Sicht; Unbekanntes in Minuten. */
function zeitTitel(uhr: BroChessSicht['uhr']): string | null {
  if (!uhr) return null;
  const z = ZEITKONTROLLEN.find(
    (k) => Math.round(k.minuten * 60_000) === uhr.bedenkzeitMs && k.zuschlagS * 1000 === uhr.zuschlagMs,
  );
  if (z) return tf('brochess.zeit.titelArt', { zeit: zeitText(z), art: ARTNAME[z.art] });
  const zahl = (n: number): string => n.toLocaleString(aktiveSprache());
  const min = zahl(Math.round(uhr.bedenkzeitMs / 60_000));
  return uhr.zuschlagMs > 0 ? `${min} + ${zahl(uhr.zuschlagMs / 1000)}` : tf('brochess.zeit.min', { n: min });
}

/**
 * Der BroChess-Tisch: klassisches Schach zu zweit.
 *
 * Er kommt ueber die gewoehnliche Lobby wie die Kartenspiele (Tisch anlegen,
 * beitreten, warten) und verzweigt in App.tsx ueber `TISCHE`. Alles
 * Spielabhaengige liegt im Brett; hier stehen die Spieler mit ihren Uhren,
 * die Zugliste und das Ergebnis.
 *
 * Seit dem 22.10.2026 im Stil des neuen Hubs (Nachtblau & Gold) statt der
 * alten Holzzeilen, mit Schachuhr, geschlagenen Figuren, Zugliste und
 * Aufgeben.
 *
 * Der Tisch bildet keine Regel nach: Die Zuege kommen als `legalActions`,
 * Schach, Matt, Patt, Zeit und Material kommen fertig in der Sicht.
 *
 * Secret Dame (04.11.2026): Vor dem ersten Zug waehlt jeder seine geheime
 * Dame — antippen auf dem Brett, bestaetigen hier im Fuss. Was danach mit
 * ihr geschieht (aufgedeckt, verdeckt geschlagen, Königsschlag), meldet die
 * Sicht als Ereignis; der Tisch zeigt das juengste kurz als Meldung ueber
 * dem Brett, das Brett markiert das Feld (geheim.ts).
 */
export function BroChessTable({
  tableId,
  onShowProfile,
  onLeave,
  figurensatz,
  szene = 'stube',
}: {
  tableId: string;
  onShowProfile: (accountId: string) => void;
  onLeave: () => void;
  /** Gespeichertes Aussehen (`themes.brochess.cardDeck`), siehe figurensatz.ts. */
  figurensatz?: string;
  /** Persönlicher Tischhintergrund aus der Sammlung. Das Brett bleibt gut lesbar. */
  szene?: string;
}): React.JSX.Element {
  const { view, table, error, connected, send, addBot, removeBot, setBotLevel } =
    useTable<BroChessSicht>(tableId, 'brochess');
  const [frage, rueckfrage] = useRueckfrage();
  const zugliste = useRef<HTMLOListElement>(null);
  /** Vorgemerkte Figur fuer die geheime Dame, bis sie bestaetigt ist. */
  const [vorgemerkt, setVorgemerkt] = useState<string | null>(null);
  /** Schluessel der gerade gezeigten Meldung; null, wenn sie abgelaufen ist. */
  const [meldungAus, setMeldungAus] = useState<string | null>(null);

  const verlaufLaenge = view?.view.verlauf?.length ?? 0;
  // Der neueste Zug bleibt sichtbar — die Liste rollt nach rechts mit (am PC
  // steht sie als Spalte neben dem Brett und rollt nach unten).
  useEffect(() => {
    const liste = zugliste.current;
    if (!liste) return;
    liste.scrollLeft = liste.scrollWidth;
    liste.scrollTop = liste.scrollHeight;
  }, [verlaufLaenge]);

  // Am Ende einmal Sieg- oder Niederlagenklang, am Schluessel und nicht an der Sicht.
  const endeSchluessel = view?.view.ende ? `${view.view.ende.ausgang}:${view.view.ende.sieger}` : null;
  useEffect(() => {
    if (!endeSchluessel || !view) return;
    const aus = ergebnis(view.view, () => '');
    if (aus?.art === 'sieg' && view.view.meineFarbe !== null) spiele('sieg');
    else if (aus?.art === 'niederlage') spiele('niederlage');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endeSchluessel]);

  // Eine neue Meldung steht MELDUNG_MS lang — am Schluessel, nicht an der Sicht.
  const frisch = view ? frischesEreignis(view.view) : null;
  const meldungSchluessel = frisch ? `${frisch.art}:${frisch.halbzug}:${frisch.feld}` : null;
  useEffect(() => {
    if (!meldungSchluessel) return;
    setMeldungAus(null);
    const id = setTimeout(() => setMeldungAus(meldungSchluessel), MELDUNG_MS);
    return () => clearTimeout(id);
  }, [meldungSchluessel]);

  const spielerName = (text: string, accountId: string | null | undefined): React.JSX.Element =>
    accountId ? (
      <button className="spielername" onClick={() => onShowProfile(accountId)}>
        {text}
      </button>
    ) : (
      <span>{text}</span>
    );

  if (!view && table && table.status === 'waiting') {
    return (
      <Wartebereich
        tableId={tableId}
        table={table}
        error={error}
        spielerName={spielerName}
        addBot={addBot}
        removeBot={removeBot}
        setBotLevel={setBotLevel}
        onLeave={onLeave}
      />
    );
  }

  if (!view) {
    return (
      <div className={`spe ${stil.tisch}`} style={{ backgroundImage: `linear-gradient(#09152cd9,#09152ce8),url(${szeneBild(szene)})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
        <div className={stil.laedt}>
          <Ladekreis text={error ?? t('brochess.verbinde')} />
        </div>
      </div>
    );
  }

  const sicht = view.view;
  const sitzVon = (farbe: Farbe): number => (farbe === 'w' ? sicht.weissSitz : 1 - sicht.weissSitz);
  const platz = (farbe: Farbe) => table?.seats.find((s) => s.seat === sitzVon(farbe));
  // Ein Botplatz hat keinen Namen; „Weiß gewinnt" las sich dann, als sei
  // die Farbe ein Spieler.
  const nameVon = (farbe: Farbe): string =>
    platz(farbe)?.displayName ??
    (view.botSeats.includes(sitzVon(farbe)) ? t('brochess.bot') : t(`brochess.farbe.${farbe}`));

  const oben: Farbe = sicht.meineFarbe === 'b' ? 'w' : 'b';
  const unten: Farbe = oben === 'w' ? 'b' : 'w';
  const status = statusText(sicht, nameVon);
  const aus = ergebnis(sicht, nameVon);
  const titel = zeitTitel(sicht.uhr);
  const sd = sicht.secretDame;
  const { zuege, wahl } = trenneAktionen(view.legalActions);
  // Bietet der Server keine Wahl mehr an (gewaehlt, Partie aus), gilt keine Vormerkung mehr.
  const vorgemerktGilt = vorgemerkt !== null && wahl.includes(vorgemerkt) ? vorgemerkt : null;
  const hinweis = wahlHinweis(sicht, nameVon);
  const zeigeMeldung = frisch && meldungSchluessel !== meldungAus ? frisch : null;
  const bestaetigen = (): void => {
    if (!vorgemerktGilt) return;
    send({ type: 'wahl', feld: vorgemerktGilt } satisfies BroChessWahl);
    setVorgemerkt(null);
  };

  const spielerLeiste = (farbe: Farbe, platzAmBrett: 'oben' | 'unten'): React.JSX.Element => {
    const sitz = sitzVon(farbe);
    // Nicht `sicht.amZug`: Während beide ihre geheime Dame wählen, läuft am Server die Uhr
    // des Sitzes aus `currentActor`, `amZug` steht dagegen schon fest auf Weiß.
    const dran = !sicht.ende && view.currentActor === sitz;
    const ich = sicht.meineFarbe === farbe;
    const istBot = view.botSeats.includes(sitz) && !platz(farbe)?.accountId;
    // Wer Weiss spielt, hat schwarze Figuren geschlagen — und umgekehrt.
    const gefangen = farbe === 'w' ? sicht.geschlagen.b : sicht.geschlagen.w;
    const vorn = farbe === 'w' ? sicht.vorsprung : -sicht.vorsprung;
    return (
      <div className={`${stil.leiste}${dran ? ` ${stil.leisteDran}` : ''}`} data-platz={platzAmBrett}>
        <span className={`${stil.leisteBild} ${farbe === 'w' ? stil.leisteBildWeiss : stil.leisteBildSchwarz}`}>
          <img src="/hub/pinguin/pinguin-basis.webp" alt="" />
        </span>
        <span className={stil.leisteText}>
          <strong>
            {spielerName(nameVon(farbe), platz(farbe)?.accountId)}
            {ich && <small> {t('brochess.du')}</small>}
            {istBot && <small> · {t(`brochess.farbe.${farbe}`)}</small>}
            {view.leftSeats.includes(sitz) && <small> · {t('brochess.weg')}</small>}
            {sicht.dreiSchach && <Kronen drei={sicht.dreiSchach} farbe={farbe} />}
          </strong>
          <span className={stil.gefangen} aria-label={tn('brochess.geschlagenAria', gefangen.length)}>
            {gefangen.map((art, i) => (
              <span key={i} className={farbe === 'w' ? stil.figurSchwarz : stil.figurWeiss}>
                {ZEICHEN[art]}
              </span>
            ))}
            {vorn > 0 && <b>+{vorn}</b>}
          </span>
        </span>
        {sicht.uhr ? (
          <Uhr
            name={nameVon(farbe)}
            restMs={sicht.uhr.restMs[sitz] ?? 0}
            laeuftBis={dran ? view.turnDeadline : null}
          />
        ) : (
          dran && <TurnClock deadline={view.turnDeadline} />
        )}
      </div>
    );
  };

  const paare: [number, string, string | undefined][] = [];
  for (let i = 0; i < sicht.verlauf.length; i += 2) {
    paare.push([i / 2 + 1, sicht.verlauf[i]!, sicht.verlauf[i + 1]]);
  }

  const aufgeben = (): void =>
    frage(
      {
        titel: t('brochess.aufgeben.titel'),
        text: t('brochess.aufgeben.text'),
        ja: t('brochess.aufgeben'),
        gefahr: true,
      },
      () => send({ type: 'aufgeben' } satisfies BroChessAufgabe),
    );

  return (
    <div className={`spe ${stil.tisch}`} style={{ backgroundImage: `linear-gradient(#09152cd9,#09152ce8),url(${szeneBild(szene)})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
      <header className={stil.kopf}>
        <button type="button" className="hb-rund" onClick={onLeave} aria-label={t('brochess.zurueck')}>
          <svg viewBox="0 0 24 24" className="hb-ic" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <div className={stil.kopfTitel}>
          <h1>BroChess</h1>
          {titel && <span>{titel}</span>}
          {sicht.dreiSchach && (
            <span className={stil.kopfModus}>
              {tf('brochess.kopfModus', { modus: t('brochess.dreiSchach'), regel: t('brochess.dreiSchach.kopf') })}
            </span>
          )}
          {sicht.nebel && (
            <span className={stil.kopfModus} title={t('brochess.modi.nebel.satz')}>
              {tf('brochess.kopfModus', { modus: t('brochess.nebel'), regel: t('brochess.nebel.kopf') })}
            </span>
          )}
          {sicht.huegel && (
            <span className={stil.kopfModus}>
              {tf('brochess.kopfModus', { modus: t('brochess.huegel'), regel: t('brochess.huegel.kopf') })}
            </span>
          )}
          {sicht.chess960 && (
            <>
              <span className={stil.kopfModus}>
                {tf('brochess.kopfModus', {
                  modus: t('brochess.chess960'),
                  regel: tf('brochess.chess960.kopf', { nummer: sicht.chess960.nummer }),
                })}
              </span>
              {/* Ausgeschrieben statt als title: Am Handy gibt es kein Darueberfahren. */}
              <span className={stil.kopfRegel}>{t('brochess.chess960.rochade')}</span>
            </>
          )}
          {sd && (
            <span className={stil.kopfModus} title={regelText(sd.regel).satz}>
              {tf('brochess.kopfModus', { modus: t('brochess.secretDame'), regel: regelText(sd.regel).kurz })}
            </span>
          )}
        </div>
      </header>

      <div className={stil.mitte}>
        {zeigeMeldung && (
          <p
            className={`${stil.meldung} ${zeigeMeldung.art === 'koenigGeschlagen' || zeigeMeldung.art === 'verdecktGeschlagen' ? stil.meldungRot : ''}`}
            role="status"
            onClick={() => setMeldungAus(meldungSchluessel)}
          >
            {meldung(zeigeMeldung, sicht.meineFarbe, nameVon)}
          </p>
        )}
        {spielerLeiste(oben, 'oben')}
        <Brett
          sicht={sicht}
          zuege={zuege}
          onZug={(zug) => send(zug)}
          figurensatz={figurensatzAus(figurensatz)}
          wahl={
            wahl.length > 0
              ? { felder: wahl, vorgemerkt: vorgemerktGilt, onTipp: (feld) => setVorgemerkt(feld) }
              : undefined
          }
        />
        {spielerLeiste(unten, 'unten')}

        <ol className={stil.zugliste} ref={zugliste} aria-label={t('brochess.zugliste')}>
          {paare.length === 0 && <li className={stil.zuglisteLeer}>{t('brochess.keinZug')}</li>}
          {paare.map(([nr, weiss, schwarz], i) => {
            const letzte = i === paare.length - 1;
            return (
              <li key={nr}>
                <span className={stil.zugNr}>{nr}.</span>
                <span className={letzte && schwarz === undefined ? stil.zugLetzter : undefined}>
                  {mitFigurinen(weiss)}
                </span>
                {schwarz !== undefined && (
                  <span className={letzte ? stil.zugLetzter : undefined}>{mitFigurinen(schwarz)}</span>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <footer className={stil.fuss}>
        {aus ? (
          <div className={`${stil.ergebnis} ${stil[`ergebnis_${aus.art}`] ?? ''}`} role="status">
            <strong>{aus.titel}</strong>
            {aus.grund && <span>{aus.grund}</span>}
          </div>
        ) : (
          <p
            className={`${stil.status} ${status.art === 'schach' ? stil.statusSchach : ''}`}
            role="status"
          >
            {hinweis ?? status.text}
          </p>
        )}
        {!connected && <p className="hb-fehler">{t('brochess.verbindungWeg')}</p>}
        {error && connected && <p className="hb-fehler">{error}</p>}
        {view.finished || aus ? (
          <button type="button" className="hb-kn is-gold is-haupt is-breit" onClick={onLeave}>
            {t('brochess.zurAuswahl')}
          </button>
        ) : wahl.length > 0 ? (
          // Die eigene Wahl steht noch aus: Bestaetigen statt Aufgeben, damit
          // der Fuss nicht waechst und das Brett nicht schrumpft.
          <button
            type="button"
            className="hb-kn is-gold is-haupt is-breit"
            disabled={!vorgemerktGilt}
            onClick={bestaetigen}
          >
            {vorgemerktGilt ? (
              <>
                <span className={stil.wahlKrone} aria-hidden="true">♛︎ </span>
                {tf('brochess.wahl.bestaetigen', {
                  figur: figurName(sicht.brett[feldIndex(vorgemerktGilt)] ?? ''),
                  feld: vorgemerktGilt,
                })}
              </>
            ) : (
              t('brochess.wahl.erstAntippen')
            )}
          </button>
        ) : (
          sicht.meineFarbe !== null && (
            <button type="button" className="hb-leise-knopf" onClick={aufgeben}>
              {t('brochess.aufgeben')}
            </button>
          )
        )}
      </footer>
      {rueckfrage}
    </div>
  );
}

/** „b1" → 1: Feldnummer wie im `brett` der Sicht (a1 zuerst). */
function feldIndex(name: string): number {
  return (Number(name[1]) - 1) * 8 + 'abcdefgh'.indexOf(name[0]!);
}
