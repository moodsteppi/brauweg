import '@fontsource/lilita-one';
import '@fontsource-variable/nunito';
import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { t } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';
import { ladeVor, spiele } from '../../klang';
import { RegelBlattTisch, RegelKnopf } from '../../tisch-regeln/TischRegeln';
import { useZuruecktaste } from '../../zuruecktaste';
import { useTischwache } from '../partykiste/useTischwache';
import { KartenBild, Pokal, Stand, teamName, vorzeichen } from './Brett';
import {
  gemerkt, gibAb, halteAn, kannAbgeben, korrigiere, LEUTE_MAX, los, machWeiter, merke, NAME_MAX, revanche, RUNDEN_MAX,
  schliesseAb, sichtAmGeraet, starte, stelleUhr, tippe, ZEITEN, type Aufbau, type Lauf,
} from './geraet-partie';
import { TabroRegelwerk } from './Regelwerk';
import type { GespielteKarte, KartenArt, TabroSicht, Team } from './sicht';

const neueSaat = (): string => `${Date.now()}-${Math.random()}`;
/** In den letzten Sekunden tickt es. */
const TICKEN_AB = 5;
/** Kommt der Takt so lange nicht, hat das Gerät geschlafen — dann zählt die Zeit nicht. */
const AUSSETZER_MS = 2000;

/**
 * „Ein Handy für alle": Das Gerät geht reihum, geredet wird im Raum. Läuft
 * ohne Anmeldung und ohne Netz; was gerechnet wird, steht in geraet-partie.ts.
 */
export function TabroGeraet({ onZurueck }: { onZurueck: () => void }): React.JSX.Element {
  const [anfang] = useState(gemerkt);
  const [aufbau, setAufbau] = useState<Aufbau>(anfang.aufbau);
  const [lauf, setLauf] = useState<Lauf | null>(anfang.lauf);
  const [regeln, setRegeln] = useState(false);
  const [abbrechen, setAbbrechen] = useState(false);
  const aendere = useCallback((f: (l: Lauf) => Lauf) => setLauf((l) => l && f(l)), []);

  useEffect(() => { merke({ aufbau, lauf }); }, [aufbau, lauf]);
  const phase = lauf?.partie.phase;
  useTischwache({ aktiv: lauf !== null && phase !== 'ende', dranSchluessel: null });

  /*
   * Immer `true`: Bei `false` geht die Android-Hülle selbst im Verlauf zurück
   * (MainActivity.kt) und wirft mitten im Zug auf den Anmeldeschirm.
   */
  useZuruecktaste(() => {
    if (regeln) setRegeln(false);
    else if (!lauf || (phase === 'ende' && !lauf.abschluss)) onZurueck();
    return true;
  });

  const v = lauf && sichtAmGeraet(lauf);
  const teams = (lauf?.aufbau ?? aufbau).teams;
  const team = (nr: Team): string => teams[nr] || teamName(nr);
  const zurAufstellung = (): void => { setAbbrechen(false); setLauf(null); };

  return (
    <main className="tab-tisch">
      <header className="tab-kopf">
        <button type="button" onClick={() => { aendere((l) => halteAn(l)); onZurueck(); }} aria-label={t('tisch.zurueck')}>‹</button>
        <div>
          <h1>{t('game.tabro')}</h1>
          <small>{v ? tf('tabro.runde', { runde: lauf!.abschluss ? v.letzterZug!.runde : v.runde, runden: v.runden }) : t('tabro.weg.geraet')}</small>
        </div>
        {lauf?.laeuft
          ? <button type="button" className="tab-pause" onClick={() => aendere((l) => halteAn(l))} aria-label={t('tabro.geraet.pause')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg></button>
          : <RegelKnopf onClick={() => setRegeln(true)} />}
      </header>

      {!lauf || !v ? (
        <Aufstellung aufbau={aufbau} setAufbau={setAufbau} onStart={(a) => { ladeVor(); setLauf(starte(a, neueSaat())); }} />
      ) : (
        <div className="tab-brett" data-team={phase === 'ende' && !lauf.abschluss ? undefined : lauf.abschluss ? v.letzterZug!.team : v.amTeam}>
          <Stand v={lauf.abschluss ? { ...v, fertig: true } : v} team={team} />
          {lauf.abschluss ? <Abschluss lauf={lauf} v={v} team={team} aendere={aendere} />
            : phase === 'bereit' ? <Uebergabe lauf={lauf} v={v} team={team} aendere={aendere} />
              : phase === 'erklaeren' ? (lauf.laeuft
                ? <Zug lauf={lauf} v={v} team={team} aendere={aendere} />
                : <Pause lauf={lauf} v={v} team={team} aendere={aendere} />)
                : <Ende v={v} team={team} onRevanche={() => aendere((l) => revanche(l, neueSaat()))} onNeu={zurAufstellung} />}
          {!lauf.laeuft && phase !== 'ende' && !lauf.abschluss && (abbrechen ? (
            <div className="tab-abbruch" role="group" aria-label={t('tabro.geraet.abbrechen')}>
              <button type="button" className="tab-knopf" onClick={() => setAbbrechen(false)}>{t('tabro.geraet.weiterspielen')}</button>
              <button type="button" className="tab-knopf ist-rot" onClick={zurAufstellung}>{t('tabro.geraet.abbrechenJa')}</button>
            </div>
          ) : <button type="button" className="tab-link" onClick={() => setAbbrechen(true)}>{t('tabro.geraet.abbrechen')}</button>)}
        </div>
      )}
      {regeln && <RegelBlattTisch titel={t('game.tabro')} onClose={() => setRegeln(false)}><TabroRegelwerk /></RegelBlattTisch>}
    </main>
  );
}

function Aufstellung({ aufbau, setAufbau, onStart }: {
  aufbau: Aufbau;
  setAufbau: (a: Aufbau) => void;
  onStart: (a: Aufbau) => void;
}): React.JSX.Element {
  const paar = <T,>(alt: readonly [T, T], nr: Team, neu: T): [T, T] => (nr === 0 ? [neu, alt[1]] : [alt[0], neu]);
  return (
    <div className="tab-brett">
      <h2 className="tab-frage">{t('tabro.aufstellung')}</h2>
      <p className="tab-leise">{t('tabro.geraet.aufstellung')}</p>
      <div className="tab-teams">
        {([0, 1] as const).map((nr) => (
          <section key={nr} data-team={nr}>
            <input
              className="tab-teamname" aria-label={tf('tabro.geraet.teamname', { n: nr + 1 })} value={aufbau.teams[nr]} placeholder={teamName(nr)}
              maxLength={NAME_MAX} onChange={(e) => setAufbau({ ...aufbau, teams: paar(aufbau.teams, nr, e.target.value) })}
              onBlur={(e) => setAufbau({ ...aufbau, teams: paar(aufbau.teams, nr, e.target.value.trim()) })}
            />
            <Leute namen={aufbau.leute[nr]} team={aufbau.teams[nr] || teamName(nr)} onNamen={(l) => setAufbau({ ...aufbau, leute: paar(aufbau.leute, nr, l) })} />
          </section>
        ))}
      </div>
      <section className="tab-wahl" role="group" aria-label={t('tabro.geraet.zeit')}>
        <h3>{t('tabro.geraet.zeit')}</h3>
        <div>
          {ZEITEN.map((s) => <button type="button" key={s} aria-pressed={aufbau.sekunden === s} onClick={() => setAufbau({ ...aufbau, sekunden: s })}>{tf('tabro.geraet.sekunden', { n: s })}</button>)}
        </div>
      </section>
      <section className="tab-wahl" role="group" aria-label={t('tabro.geraet.runden')}>
        <h3>{t('tabro.geraet.runden')} <small>{t('tabro.geraet.rundenText')}</small></h3>
        <div className="ist-zaehler">
          <button type="button" disabled={aufbau.runden <= 1} aria-label={t('tabro.geraet.rundeWeniger')} onClick={() => setAufbau({ ...aufbau, runden: aufbau.runden - 1 })}>−</button>
          <b aria-live="polite">{aufbau.runden}</b>
          <button type="button" disabled={aufbau.runden >= RUNDEN_MAX} aria-label={t('tabro.geraet.rundeMehr')} onClick={() => setAufbau({ ...aufbau, runden: aufbau.runden + 1 })}>+</button>
        </div>
      </section>
      <p className="tab-klein">{t('tabro.geraet.ohneWertung')}</p>
      <div className="tab-fuss">
        <button type="button" className="tab-knopf ist-gold" onClick={() => onStart(aufbau)}>{t('tabro.spielStarten')}</button>
      </div>
    </div>
  );
}

function Leute({ namen, team, onNamen }: { namen: readonly string[]; team: string; onNamen: (n: string[]) => void }): React.JSX.Element {
  const [neu, setNeu] = useState('');
  const dazu = (): void => {
    const name = neu.trim();
    setNeu('');
    if (name) onNamen([...namen, name]);
  };
  return (
    <>
      <ul>
        {namen.map((name, i) => (
          <li key={i}>
            <button type="button" aria-label={tf('tabro.geraet.entfernen', { name })} onClick={() => onNamen(namen.filter((_, k) => k !== i))}>
              <span>{name}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </li>
        ))}
      </ul>
      {namen.length < LEUTE_MAX && (
        <form className="tab-dazu" onSubmit={(e) => { e.preventDefault(); dazu(); }}>
          {/* Beim Verlassen übernehmen: Wer den Namen tippt und gleich „Spiel starten" drückt, spielte sonst ohne ihn. */}
          <input aria-label={tf('tabro.geraet.name', { team })} placeholder={t('tabro.geraet.nameLeer')} value={neu} maxLength={NAME_MAX} enterKeyHint="done" autoComplete="off" onChange={(e) => setNeu(e.target.value)} onBlur={dazu} />
          <button type="submit" aria-label={tf('tabro.geraet.dazu', { team })} onPointerDown={(e) => e.preventDefault()}>+</button>
        </form>
      )}
    </>
  );
}

interface Teil { lauf: Lauf; v: TabroSicht; team: (nr: Team) => string; aendere: (f: (l: Lauf) => Lauf) => void }
const anderes = (nr: Team): Team => (nr === 0 ? 1 : 0);

function Uebergabe({ lauf, v, team, aendere }: Teil): React.JSX.Element {
  const name = lauf.namen[v.erklaerer!];
  return (
    <>
      <section className="tab-naechster">
        <Handy />
        <h2 className="tab-frage">{name ? tf('tabro.geraet.gebtAn', { name, team: team(v.amTeam) }) : tf('tabro.geraet.gebtAnTeam', { team: team(v.amTeam) })}</h2>
        <p className="tab-leise">{tf('tabro.geraet.aufpasser', { team: team(anderes(v.amTeam)) })}</p>
        <p className="tab-leise">{tf('tabro.geraet.bereit', { n: lauf.aufbau.sekunden })}</p>
      </section>
      <div className="tab-fuss">
        <button type="button" className="tab-knopf ist-gold ist-los" onClick={() => { ladeVor(); aendere(los); }}>{t('tabro.los')}</button>
        {kannAbgeben(lauf) && <button type="button" className="tab-knopf" onClick={() => aendere(gibAb)}>{t('tabro.abgeben')}</button>}
      </div>
    </>
  );
}

const KLANG: Record<KartenArt, Parameters<typeof spiele>[0]> = { erraten: 'stich-ein', weiter: 'karte-legen', verboten: 'fehler' };

function Zug({ lauf, v, team, aendere }: Teil): React.JSX.Element {
  const rest = useRef(lauf.restMs);
  /** Ein Doppeltipp soll nicht die nächste Karte treffen, die noch niemand gelesen hat — auch der auf „Los!" und „Weiterspielen" nicht, darum ab jetzt. */
  const letzterTipp = useRef(Date.now());
  useEffect(() => {
    let vorher = Date.now();
    let sekunde = Math.ceil(rest.current / 1000);
    const uhr = window.setInterval(() => {
      const jetzt = Date.now();
      const schritt = jetzt - vorher;
      vorher = jetzt;
      if (schritt < 0 || schritt > AUSSETZER_MS) { aendere((l) => halteAn(l, rest.current)); return; }
      rest.current -= schritt;
      const neu = Math.max(0, Math.ceil(rest.current / 1000));
      if (neu === sekunde) return;
      sekunde = neu;
      if (neu === 0) {
        window.clearInterval(uhr);
        spiele('runde-ende');
        try { navigator.vibrate?.([200, 80, 200]); } catch { /* kann nicht jeder Browser */ }
      } else if (neu <= TICKEN_AB) spiele('dran');
      const stand = rest.current;
      aendere((l) => stelleUhr(l, stand));
    }, 100);
    // Anruf, Bildschirmsperre, andere App: Uhr anhalten und Karte zudecken — sofort, denn danach zeichnet das Gerät vielleicht nichts mehr.
    const weg = (): void => { if (document.visibilityState === 'hidden') flushSync(() => aendere((l) => halteAn(l, rest.current))); };
    document.addEventListener('visibilitychange', weg);
    return () => { window.clearInterval(uhr); document.removeEventListener('visibilitychange', weg); };
  }, [aendere]);

  const tipp = (art: KartenArt): void => {
    const jetzt = Date.now();
    if (jetzt - letzterTipp.current < 350) return;
    letzterTipp.current = jetzt;
    spiele(KLANG[art]);
    aendere((l) => tippe(l, art));
  };
  const sekunden = Math.ceil(lauf.restMs / 1000);
  const name = lauf.namen[v.erklaerer!];
  return (
    <>
      <div className="tab-uhr" data-knapp={sekunden <= 10 ? '' : undefined} role="timer">
        <b>{sekunden}</b>
        <span>{tn('tabro.zugPunkte', Math.abs(v.zugPunkte), { punkte: vorzeichen(v.zugPunkte) })}</span>
      </div>
      <p className="tab-rolle">{tf('tabro.geraet.erklaert', { name: name ?? team(v.amTeam) })}</p>
      {v.karte && <KartenBild karte={v.karte} key={v.karteNr} />}
      <div className="tab-fuss ist-drei">
        <button type="button" className="tab-knopf ist-erraten" onClick={() => tipp('erraten')}>{t('tabro.knopf.erraten')}</button>
        <button type="button" className="tab-knopf ist-weiter" onClick={() => tipp('weiter')}>{t('tabro.knopf.weiter')}<small>{v.weiterFrei > 0 ? tf('tabro.weiterFrei', { n: v.weiterFrei }) : t('tabro.weiterKostet')}</small></button>
        <button type="button" className="tab-knopf ist-wort" onClick={() => tipp('verboten')}>{t('tabro.art.verboten')}<small>{t('tabro.geraet.verbotenUnter')}</small></button>
      </div>
    </>
  );
}

function Pause({ lauf, v, team, aendere }: Teil): React.JSX.Element {
  return (
    <>
      <section className="tab-naechster">
        <h2 className="tab-frage">{t('tabro.geraet.angehalten')}</h2>
        <p className="tab-leise">{tf('tabro.geraet.angehalten.text', { n: Math.ceil(lauf.restMs / 1000), name: lauf.namen[v.erklaerer!] ?? team(v.amTeam) })}</p>
      </section>
      <div className="tab-fuss">
        <button type="button" className="tab-knopf ist-gold ist-los" onClick={() => aendere(machWeiter)}>{t('tabro.geraet.weiterspielen')}</button>
      </div>
    </>
  );
}

const ARTEN: readonly GespielteKarte['art'][] = ['erraten', 'weiter', 'verboten', 'offen'];

function Abschluss({ lauf, v, team, aendere }: Teil): React.JSX.Element {
  const zug = v.letzterZug!;
  /** Eben stand hier noch „Erraten": Ein Tipp in der letzten Sekunde soll den Abschluss nicht wegdrücken. */
  const [seit] = useState(() => Date.now());
  return (
    <>
      <h2 className="tab-frage">{t('tabro.art.offen')}</h2>
      <p className="tab-leise">{t('tabro.geraet.korrigieren')}</p>
      <section className="tab-rueckblick ist-lang" data-team={zug.team}>
        <h3><span>{lauf.namen[zug.erklaerer] ? tf('tabro.hatErklaert', { name: lauf.namen[zug.erklaerer]! }) : tf('tabro.geraet.teamHat', { team: team(zug.team) })}</span><b>{vorzeichen(zug.punkte)}</b></h3>
        <ul>
          {zug.karten.map((k, i) => (
            <li key={i} data-art={k.art}>
              <span lang="de">{k.begriff}</span>
              <select value={k.art} aria-label={tf('tabro.geraet.ergebnis', { begriff: k.begriff })} onChange={(e) => aendere((l) => korrigiere(l, i, e.target.value as GespielteKarte['art']))}>
                {ARTEN.filter((a) => a !== 'offen' || i === zug.karten.length - 1).map((a) => <option key={a} value={a}>{t(`tabro.art.${a}`)}</option>)}
              </select>
              <b>{k.art === 'offen' ? '' : vorzeichen(k.wert)}</b>
            </li>
          ))}
        </ul>
      </section>
      <div className="tab-fuss">
        <button type="button" className="tab-knopf ist-gold" onClick={() => { if (Date.now() - seit > 700) aendere(schliesseAb); }}>{t(v.fertig ? 'tabro.geraet.zumEnde' : 'tabro.geraet.weitergeben')}</button>
      </div>
    </>
  );
}

function Ende({ v, team, onRevanche, onNeu }: { v: TabroSicht; team: (nr: Team) => string; onRevanche: () => void; onNeu: () => void }): React.JSX.Element {
  useEffect(() => { spiele('sieg'); }, []);
  return (
    <>
      <section className="tab-sieg ist-mitte" data-team={v.sieger ?? undefined}>
        <Pokal />
        <h2>{v.sieger === null ? t('tabro.unentschieden') : tf('tabro.gewinnt', { team: team(v.sieger) })}</h2>
        <p className="tab-leise">{t('tabro.geraet.ende')}</p>
      </section>
      <div className="tab-fuss">
        <button type="button" className="tab-knopf ist-gold" onClick={onRevanche}>{t('tabro.geraet.revanche')}</button>
        <button type="button" className="tab-knopf" onClick={onNeu}>{t('tabro.geraet.neueTeams')}</button>
      </div>
    </>
  );
}

const Handy = (): React.JSX.Element => (
  <svg className="tab-handy" viewBox="0 0 96 80" aria-hidden="true"><path d="M34 8h28a6 6 0 0 1 6 6v52a6 6 0 0 1-6 6H34a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6zM44 63h8M76 28l12 12-12 12M20 28L8 40l12 12" /></svg>
);
