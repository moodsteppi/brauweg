import { useEffect, useState, type ReactNode } from 'react';

import { t } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';
import { useCountdown } from '../../useTable';
import type { KartenArt, TabroSicht, TabroZug, Team, ZugErgebnis } from './sicht';
import './tabro.css';

/** +2, 0, −1 — mit echtem Minuszeichen, sonst liest sich „-1" als Strich. */
export const vorzeichen = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const teamName = (team: Team): string => t(team === 0 ? 'tabro.team.0' : 'tabro.team.1');

/** So lange nach einer neuen Karte oder Phase zählt kein Tipp: Er galt noch dem, was vorher an derselben Stelle lag. */
export const TIPPSPERRE_MS = 700;

/**
 * Sperrt nach jedem Wechsel von `schluessel`, nicht beim ersten Zeichnen.
 * Gesetzt wird beim Zeichnen und nicht in einem Effekt: Sonst stünden die
 * Knöpfe der neuen Karte einen Moment lang offen da.
 */
function useTippsperre(schluessel: string): boolean {
  const [stand, setStand] = useState({ schluessel, gesperrt: false });
  if (stand.schluessel !== schluessel) setStand({ schluessel, gesperrt: true });
  useEffect(() => {
    if (!stand.gesperrt) return;
    const uhr = window.setTimeout(() => setStand({ schluessel: stand.schluessel, gesperrt: false }), TIPPSPERRE_MS);
    return () => window.clearTimeout(uhr);
  }, [stand]);
  return stand.gesperrt;
}

/**
 * Das Spielfeld von Tabro ohne Netz: Sicht, erlaubte Züge und Frist kommen
 * herein, Züge gehen hinaus. So zeigt die Probe (`/probe/tabro`) dasselbe
 * Brett wie der Tisch.
 *
 * Jeder Knopf steht nur da, wenn `zuege` ihn nennt. Ob jemand die Karte sieht,
 * entscheidet der Server: Ist `karte` null, gibt es hier nichts zu verstecken.
 */
export function TabroBrett({ sicht: v, zuege, frist, abgebrochen = false, name, onZug, trophaeen, onEnde }: {
  sicht: TabroSicht;
  zuege: readonly TabroZug[];
  /** Ende der laufenden Uhr (Serverzeit), null ohne Uhr. */
  frist: number | null;
  /** Der Server hat die Partie beendet, bevor das Modul fertig war (jemand ist gegangen). */
  abgebrochen?: boolean;
  name: (sitz: number) => string;
  onZug: (zug: TabroZug) => void;
  /** Gebuchte Trophäen je Sitz am Ende, null ohne Wertung. */
  trophaeen?: (sitz: number) => number | null;
  onEnde: () => void;
}): React.JSX.Element {
  const rest = useCountdown(frist);
  const kann = (art: TabroZug['art']): TabroZug | undefined => zuege.find((z) => z.art === art);
  const erklaerer = v.erklaerer === null ? '' : name(v.erklaerer);
  const gesperrt = useTippsperre(`${v.phase}:${v.karteNr}:${abgebrochen}`);
  /** `aria-disabled` statt `disabled`: Das nähme dem gedrückten Knopf den Fokus, und der Controller landete auf dem „‹" (PadNavigation.tsx). Sperren muss darum der Klick selbst. */
  const sperre = (tu: () => void) => ({ 'aria-disabled': gesperrt || undefined, onClick: () => { if (!gesperrt) tu(); } });

  // Eigenes Endbild statt `fertig`: Das Modul nennt hier keinen Sieger, und null hieße dort „Unentschieden". Der Server bucht trotzdem Sieg und Trophäen, darum stehen sie an den Teams.
  if (abgebrochen) {
    return (
      <div className="tab-brett">
        <Stand v={{ ...v, fertig: true }} />
        <section className="tab-sieg ist-mitte" role="status">
          <h2>{t('tabro.abgebrochen')}</h2>
        </section>
        <Teams v={v} name={name} zuege={[]} onZug={onZug} trophaeen={trophaeen} />
        <div className="tab-fuss">
          <button type="button" className="tab-knopf ist-gold" {...sperre(onEnde)}>{t('tisch.ende.zurLobby')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="tab-brett" data-team={v.phase === 'aufstellung' || v.fertig ? undefined : v.amTeam}>
      {v.phase !== 'aufstellung' && <Stand v={v} />}

      {v.phase === 'aufstellung' && (
        <>
          <h2 className="tab-frage">{t('tabro.aufstellung')}</h2>
          <p className="tab-leise">{t(v.rolle === 'zuschauer' ? 'tabro.gleich.zuschauer' : kann('los') ? 'tabro.aufstellung.leiter' : 'tabro.aufstellung.text')}</p>
          <Teams v={v} name={name} zuege={zuege} onZug={onZug} />
          <Mangel v={v} />
          <div className="tab-fuss">
            {kann('los') ? (
              <>
                <button type="button" className="tab-knopf ist-gold" onClick={() => onZug({ art: 'los' })}>{t('tabro.spielStarten')}</button>
                <button type="button" className="tab-knopf" onClick={() => onZug({ art: 'mischen' })}>{t('tabro.mischen')}</button>
              </>
            ) : <p className="tab-leise">{tf('tabro.wartetAuf', { name: name(v.leiter) })}</p>}
          </div>
        </>
      )}

      {v.phase === 'bereit' && (
        <>
          {v.letzterZug && <Rueckblick zug={v.letzterZug} name={name} />}
          <section className="tab-naechster">
            <small>{tf('tabro.istDran', { team: teamName(v.amTeam) })}</small>
            <h2 className="tab-frage">{v.rolle === 'erklaerer' ? t('tabro.duErklaerst') : tf('tabro.erklaertGleich', { name: erklaerer })}</h2>
            <p className="tab-leise">{t(`tabro.gleich.${v.rolle}`)}</p>
          </section>
          <Mangel v={v} />
          <div className="tab-fuss">
            {kann('los') ? (
              <>
                <button type="button" className="tab-knopf ist-gold" {...sperre(() => onZug({ art: 'los' }))}>{t('tabro.los')}</button>
                {kann('auslassen') && <button type="button" className="tab-knopf" {...sperre(() => onZug({ art: 'auslassen' }))}>{t('tabro.abgeben')}</button>}
              </>
            ) : <p className="tab-leise">{tf('tabro.wartetAuf', { name: erklaerer })}</p>}
            {rest !== null && <p className="tab-leise">{tf('tabro.sonstNaechster', { n: rest })}</p>}
          </div>
        </>
      )}

      {v.phase === 'erklaeren' && (
        <>
          <div className="tab-uhr" data-knapp={rest !== null && rest <= 10 ? '' : undefined} role="timer">
            <b>{rest ?? '–'}</b>
            <span>{tn('tabro.zugPunkte', Math.abs(v.zugPunkte), { punkte: vorzeichen(v.zugPunkte) })}</span>
          </div>
          <p className="tab-rolle">{v.rolle === 'erklaerer' ? t('tabro.rolle.erklaerer') : tf(`tabro.rolle.${v.rolle}`, { name: erklaerer })}</p>
          {v.karte ? (
            <KartenBild karte={v.karte} key={v.karteNr} />
          ) : (
            <div className="tab-raten"><Sprechblase /><strong>{t(v.rolle === 'rater' ? 'tabro.rateLaut' : 'tabro.zuschauen')}</strong></div>
          )}
          <Meldung v={v} />
          <div className="tab-fuss">
            {(['erraten', 'weiter', 'verboten'] as const).map((art) => {
              const zug = kann(art);
              return zug && <KartenKnopf key={art} art={art} v={v} tippen={sperre(() => onZug(zug))} />;
            })}
          </div>
        </>
      )}

      {v.fertig && (
        <>
          <section className="tab-sieg" data-team={v.sieger ?? undefined}>
            <Pokal />
            <h2>{v.sieger === null ? t('tabro.unentschieden') : tf('tabro.gewinnt', { team: teamName(v.sieger) })}</h2>
            <p className="tab-leise">{t('tabro.ende')}</p>
          </section>
          <Teams v={v} name={name} zuege={[]} onZug={onZug} trophaeen={trophaeen} />
          {v.letzterZug && <Rueckblick zug={v.letzterZug} name={name} />}
          <div className="tab-fuss">
            <button type="button" className="tab-knopf ist-gold" {...sperre(onEnde)}>{t('tisch.ende.zurLobby')}</button>
          </div>
        </>
      )}
    </div>
  );
}

export function KartenBild({ karte }: { karte: NonNullable<TabroSicht['karte']> }): React.JSX.Element {
  return (
    <article className="tab-karte">
      <h2 lang="de">{karte.begriff}</h2>
      <p>{t('tabro.nichtSagen')}</p>
      <ul lang="de">{karte.verboten.map((wort) => <li key={wort}>{wort}</li>)}</ul>
    </article>
  );
}

/** Der Punktestand. `team` benennt die Teams um (an einem Handy geben sie sich eigene Namen, und „Dein Team" gibt es dort nicht). */
export function Stand({ v, team: eigen }: { v: TabroSicht; team?: (team: Team) => string }): React.JSX.Element {
  return (
    <div className="tab-stand">
      {([0, 1] as const).map((team) => (
        <div key={team} data-team={team} data-dran={!v.fertig && v.amTeam === team ? '' : undefined}>
          <span>{(eigen ?? teamName)(team)}{!eigen && v.ich !== null && v.teams[v.ich] === team && <em>{t('tabro.deinTeam')}</em>}</span>
          <b>{vorzeichen(v.punkte[team]).replace('+', '')}</b>
        </div>
      ))}
    </div>
  );
}

function Teams({ v, name, zuege, onZug, trophaeen }: {
  v: TabroSicht;
  name: (sitz: number) => string;
  zuege: readonly TabroZug[];
  onZug: (zug: TabroZug) => void;
  trophaeen?: (sitz: number) => number | null;
}): React.JSX.Element {
  const inhalt = (sitz: number): ReactNode => {
    const zahl = trophaeen?.(sitz) ?? null;
    return (
      <>
        <span>{sitz === v.ich ? t('tisch.online.du') : name(sitz)}</span>
        {v.botSitze.includes(sitz) && <em>{t('tisch.bot')}</em>}
        {v.ausgestiegen.includes(sitz) && <em>{t('tisch.ausgestiegen')}</em>}
        {zahl !== null && <em>{vorzeichen(zahl)} {t('tisch.ende.trophaeen')}</em>}
      </>
    );
  };
  return (
    <div className="tab-teams">
      {([0, 1] as const).map((team) => (
        <section key={team} data-team={team}>
          <h3>{teamName(team)}</h3>
          <ul>
            {v.teams.map((t2, sitz) => t2 === team && (
              <li key={sitz}>
                {zuege.some((z) => z.art === 'wechsel' && z.sitz === sitz) ? (
                  <button type="button" onClick={() => onZug({ art: 'wechsel', sitz })} aria-label={tf('tabro.wechseln', { name: name(sitz) })}>
                    {inhalt(sitz)}<Tausch />
                  </button>
                ) : <div>{inhalt(sitz)}</div>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Bots können nicht reden: Fehlt einem Team der zweite Mensch, steht das da, bevor es jemand merkt. */
function Mangel({ v }: { v: TabroSicht }): React.JSX.Element | null {
  const teams = ([0, 1] as const).filter((team) => v.zuWenige[team]);
  if (teams.length === 0) return null;
  return <p className="tab-mangel">{teams.length === 2 ? t('tabro.zuWenige.beide') : tf('tabro.zuWenige', { team: teamName(teams[0]!) })}</p>;
}

function Rueckblick({ zug, name }: { zug: ZugErgebnis; name: (sitz: number) => string }): React.JSX.Element {
  return (
    <section className="tab-rueckblick" data-team={zug.team}>
      <h3><span>{tf('tabro.hatErklaert', { name: name(zug.erklaerer) })}</span><b>{vorzeichen(zug.punkte)}</b></h3>
      <ul>
        {zug.karten.map((k, i) => (
          <li key={i} data-art={k.art}>
            <span lang="de">{k.begriff}</span><small>{t(`tabro.art.${k.art}`)}</small><b>{k.art === 'offen' ? '' : vorzeichen(k.wert)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Was gerade mit der vorigen Karte geschah: kurz da, dann weg. Schlüssel ist die Karte, nicht die Sicht. */
function Meldung({ v }: { v: TabroSicht }): React.JSX.Element {
  const [offen, setOffen] = useState(false);
  const art = v.letzte?.art;
  useEffect(() => {
    if (!art) return;
    setOffen(true);
    const uhr = window.setTimeout(() => setOffen(false), 1600);
    return () => window.clearTimeout(uhr);
  }, [v.karteNr, art]);
  return (
    <p className="tab-meldung" role="status" data-art={art} data-offen={offen && v.letzte ? '' : undefined}>
      {offen && v.letzte ? `${t(`tabro.art.${v.letzte.art}`)} ${vorzeichen(v.letzte.wert)}` : ''}
    </p>
  );
}

function KartenKnopf({ art, v, tippen }: { art: KartenArt; v: TabroSicht; tippen: { 'aria-disabled': true | undefined; onClick: () => void } }): React.JSX.Element {
  const unter = art === 'weiter' ? (v.weiterFrei > 0 ? tf('tabro.weiterFrei', { n: v.weiterFrei }) : t('tabro.weiterKostet')) : art === 'verboten' ? t('tabro.summer.unter') : null;
  return (
    <button type="button" className={`tab-knopf ist-${art}`} {...tippen}>
      {t(`tabro.knopf.${art}`)}{unter && <small>{unter}</small>}
    </button>
  );
}

const Tausch = (): React.JSX.Element => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h14l-4-4M20 16H6l4 4" /></svg>
);
export const Pokal = (): React.JSX.Element => (
  <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M18 8h28v14a14 14 0 0 1-28 0zM18 12H8c0 10 4 14 11 15M46 12h10c0 10-4 14-11 15M32 36v10M20 54h24M24 54c0-5 4-8 8-8s8 3 8 8" /></svg>
);
const Sprechblase = (): React.JSX.Element => (
  <svg viewBox="0 0 96 80" aria-hidden="true"><path d="M12 6h72a8 8 0 0 1 8 8v36a8 8 0 0 1-8 8H44L26 74V58H12a8 8 0 0 1-8-8V14a8 8 0 0 1 8-8z" /><path d="M38 24c0-6 4-9 10-9s10 4 10 9c0 7-9 7-9 14M49 46v1" /></svg>
);
