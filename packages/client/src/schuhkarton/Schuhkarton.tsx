/** Einstieg /schuhkarton: Eingang, Lobby, Runde. Den Raum hält netz.ts, hier steht nur, was man sieht. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';

import { CODE_LAENGE, CODE_MUSTER, CODE_ZEICHEN, NAME_LAENGE, type AlienWahl, type Lobby, type Plaetze } from '@brauweg/schuhkarton-kern/protokoll';
import type { Aktion } from '@brauweg/schuhkarton-kern/typen';

import { api, ApiError } from '../api';
import { apiBase } from '../laufzeit';
import { imUmfang } from '../umfang';
import { verbindeKlang } from './klanganschluss';
import { ladeZugang, Netz } from './netz';
import { Spielflaeche } from './oberflaeche/Spielflaeche';
import { grundText, wort } from './text';
import './schuhkarton.css';

/** Kleinschreibung und Leerzeichen verzeihen; was in keinem Code vorkommt, fällt weg. */
export const saubererCode = (roh: string): string =>
  [...roh.toUpperCase()].filter((c) => CODE_ZEICHEN.includes(c)).join('').slice(0, CODE_LAENGE);
const codeAusAdresse = (): string => saubererCode(new URLSearchParams(location.search).get('raum') ?? '');
function setzeAdresse(code: string | null): void {
  const u = new URL(location.href);
  if (code) u.searchParams.set('raum', code); else u.searchParams.delete('raum');
  history.replaceState(history.state, '', u);
}

export default function Schuhkarton(): ReactNode {
  const [netz] = useState(() => new Netz());
  const stand = useSyncExternalStore(netz.abonnieren, netz.holeStand);
  const [name, setName] = useState<string | null>(null);
  const [gesperrt, setGesperrt] = useState(false);
  const [code, setCode] = useState(codeAusAdresse);
  /** Ein vergessener alter Platz ist keine Meldung wert, wenn niemand darum gebeten hat. */
  const vonSelbst = useRef(false);

  useEffect(() => {
    let da = true;
    void api.me().then(
      (ich) => { if (!da) return; setName((n) => n ?? ich.displayName.slice(0, NAME_LAENGE)); setGesperrt(!imUmfang('schuhkarton')); },
      // Ohne Konto spielt man als Gast. Ist der Server ganz weg, meldet das der erste Versuch zu verbinden.
      (fehler: unknown) => { if (da) setName((n) => n ?? (fehler instanceof ApiError && fehler.status === 401 ? wort('Gast', 'Guest') : '')); },
    );
    // Neu geladen: zurück auf den eigenen Platz, außer der Link führt in einen anderen Raum.
    const alt = ladeZugang(), ziel = codeAusAdresse();
    if (alt && (!ziel || ziel === alt.code)) { vonSelbst.current = true; netz.weiterspielen(); }
    return () => { da = false; netz.schliessen(); };
  }, [netz]);

  const raum = stand.lobby?.code ?? null;
  useEffect(() => { if (raum) setzeAdresse(raum); }, [raum]);

  const rolle = stand.kopf?.rolle;
  useEffect(() => (rolle ? verbindeKlang(netz, rolle) : undefined), [netz, rolle]);

  const tu = useCallback((a: Aktion) => netz.senden({ t: 'tun', a }), [netz]);
  const verlassen = useCallback(() => { netz.verlassen(); setzeAdresse(null); setCode(''); }, [netz]);

  if (stand.kopf) {
    const { kopf, lobby } = stand;
    return (
      <div className="sk">
        <Spielflaeche kopf={kopf} lage={stand.lage} ablauf={netz.ablauf} tu={tu} onVerlassen={verlassen} />
        {kopf.phase === 'ende' && lobby && (
          <Ende kopf={kopf} gastgeber={lobby.gastgeber === lobby.ich} onNochmal={() => netz.senden({ t: 'nochmal' })} onVerlassen={verlassen} />
        )}
      </div>
    );
  }

  const beschaeftigt = stand.lage !== 'aus' && !stand.lobby;
  const los = (f: (name: string) => void) => (e?: FormEvent): void => {
    e?.preventDefault();
    vonSelbst.current = false;
    f((name ?? '').trim() || wort('Gast', 'Guest'));
  };
  const grund = stand.grund && !(vonSelbst.current && stand.grund === 'platzWeg') ? stand.grund : null;
  return (
    <div className="sk sk-seite">
      <div className="sk-blatt">
        <header className="sk-titel">
          <a href={`${apiBase}/`} className="sk-zurueck" aria-label={wort('Zurück zur Startseite', 'Back to the home page')}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </a>
          <h1>{wort('Schuhkarton', 'Shoebox')}</h1>
        </header>
        {stand.lobby ? (
          <Raum lobby={stand.lobby} hinweis={stand.hinweis} getrennt={stand.lage !== 'offen'} netz={netz} onVerlassen={verlassen} />
        ) : gesperrt ? (
          <p className="sk-hinweis" role="status">{wort('Schuhkarton gibt es hier noch nicht.', 'Shoebox is not available here yet.')}</p>
        ) : (
          <>
            <p className="sk-vorrede">{wort(
              'Ein riesiges Alien hält kleine Menschen im Puppenhaus und meint es gut. Einer spielt das Alien, die anderen wollen raus.',
              'A giant alien keeps tiny humans in a dollhouse and means well. One plays the alien, the others want out.')}</p>
            {grund && <p className="sk-hinweis" role="alert">{grundText(grund)}</p>}
            {grund === 'unerreichbar' && ladeZugang() && (
              <button type="button" className="sk-haupt" onClick={() => netz.weiterspielen()}>{wort('Noch einmal versuchen', 'Try again')}</button>
            )}
            <label className="sk-feld">{wort('Dein Name', 'Your name')}
              <input value={name ?? ''} maxLength={NAME_LAENGE} autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
            </label>
            <form className="sk-reihe" onSubmit={los((n) => netz.beitreten(n, code))}>
              <label className="sk-feld">{wort('Code vom Raum', 'Room code')}
                <input value={code} inputMode="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} className="sk-code-feld"
                  onChange={(e) => setCode(saubererCode(e.target.value))} />
              </label>
              <button type="submit" className={CODE_MUSTER.test(code) ? 'sk-haupt' : ''} disabled={beschaeftigt || !CODE_MUSTER.test(code)}>{wort('Mitspielen', 'Join')}</button>
            </form>
            <button type="button" className={CODE_MUSTER.test(code) ? '' : 'sk-haupt'} disabled={beschaeftigt} onClick={() => los((n) => netz.raumAufmachen(n, 2))()}>
              {wort('Eigenen Raum aufmachen', 'Open your own room')}
            </button>
            {beschaeftigt && <p className="sk-hinweis" role="status">{wort('Verbinde …', 'Connecting …')}</p>}
          </>
        )}
      </div>
    </div>
  );
}

function Raum({ lobby, hinweis, getrennt, netz, onVerlassen }: {
  lobby: Lobby; hinweis: Netz['stand']['hinweis']; getrennt: boolean; netz: Netz; onVerlassen: () => void;
}): ReactNode {
  const chef = lobby.gastgeber === lobby.ich;
  const [kopiert, setKopiert] = useState(false);
  const link = `${apiBase || location.origin}/schuhkarton?raum=${lobby.code}`;
  const teilen = async (): Promise<void> => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ url: link });
      else { await navigator.clipboard.writeText(link); setKopiert(true); }
    } catch { /* Teilen abgebrochen oder verboten; der Code steht ja groß da. */ }
  };
  useEffect(() => {
    if (!kopiert) return;
    const t = setTimeout(() => setKopiert(false), 2000);
    return () => clearTimeout(t);
  }, [kopiert]);
  const waehle = (wer: AlienWahl): void => netz.senden({ t: 'alien', wer });
  const frei = lobby.plaetze - lobby.leute.length;
  const alienKnopf = (wer: AlienWahl, text: string): ReactNode => (
    <button key={wer} type="button" role="radio" aria-checked={lobby.alien === wer} disabled={!chef} onClick={() => waehle(wer)}>{text}</button>
  );
  return (
    <>
      <div className="sk-code">
        <small>{wort('Code vom Raum', 'Room code')}</small>
        <strong>{lobby.code}</strong>
        <button type="button" onClick={() => void teilen()}>{kopiert ? wort('Kopiert', 'Copied') : wort('Link teilen', 'Share link')}</button>
      </div>
      <section>
        <h2>{wort('Wer spielt mit?', 'Who is playing?')}</h2>
        <ul className="sk-leute">
          {lobby.leute.map((p) => (
            <li key={p.id} data-weg={!p.da || undefined}>
              <span>{p.name}{p.id === lobby.ich && <small> {wort('(du)', '(you)')}</small>}</span>
              {!p.da && <small>{wort('gerade weg', 'away')}</small>}
            </li>
          ))}
          {Array.from({ length: frei }, (_, i) => <li key={`bot${i}`} className="sk-bot"><span>{wort('Bot', 'Bot')}</span><small>{wort('bis jemand kommt', 'until someone joins')}</small></li>)}
        </ul>
      </section>
      <section>
        <h2 id="sk-plaetze">{wort('Plätze', 'Seats')}</h2>
        <div className="sk-wahl" role="radiogroup" aria-labelledby="sk-plaetze">
          {([2, 3, 4] as Plaetze[]).map((n) => (
            <button key={n} type="button" role="radio" aria-checked={lobby.plaetze === n} disabled={!chef || n < lobby.leute.length} onClick={() => netz.senden({ t: 'plaetze', plaetze: n })}>{n}</button>
          ))}
        </div>
      </section>
      <section>
        <h2 id="sk-alien">{wort('Wer ist das Alien?', 'Who is the alien?')}</h2>
        <div className="sk-wahl" role="radiogroup" aria-labelledby="sk-alien">
          {alienKnopf('zufall', wort('Zufall', 'Random'))}
          {lobby.leute.map((p) => alienKnopf(p.id, p.name))}
          {frei > 0 && alienKnopf('bot', 'Bot')}
        </div>
      </section>
      {hinweis && <p key={hinweis.nr} className="sk-hinweis" role="alert">{grundText(hinweis.grund)}</p>}
      {getrennt && <p className="sk-hinweis" role="status">{wort('Verbindung weg. Ich hole dich zurück …', 'Connection lost. Bringing you back …')}</p>}
      <div className="sk-reihe sk-fuss">
        <button type="button" onClick={onVerlassen}>{wort('Verlassen', 'Leave')}</button>
        {chef
          ? <button type="button" className="sk-haupt" disabled={getrennt} onClick={() => netz.senden({ t: 'start' })}>{wort('Los gehts', 'Start')}</button>
          : <p className="sk-hinweis" role="status">{wort('Gleich geht es los.', 'Starting soon.')}</p>}
      </div>
    </>
  );
}

function Ende({ kopf, gastgeber, onNochmal, onVerlassen }: {
  kopf: NonNullable<Netz['stand']['kopf']>; gastgeber: boolean; onNochmal: () => void; onVerlassen: () => void;
}): ReactNode {
  const sieger = kopf.ergebnis?.sieger;
  const gewonnen = sieger === (kopf.rolle === 'alien' ? 'alien' : 'menschen');
  return (
    <div className="sk-ende" role="dialog" aria-label={wort('Runde zu Ende', 'Round over')}>
      <h2>{!sieger ? wort('Runde zu Ende', 'Round over') : gewonnen ? wort('Gewonnen!', 'You won!') : wort('Verloren', 'You lost')}</h2>
      <p>{wort(
        `Entkommen: ${kopf.entkommen} von ${kopf.muessenEntkommen}. Herzen: ${kopf.herzen} von ${kopf.brauchtHerzen}.`,
        `Escaped: ${kopf.entkommen} of ${kopf.muessenEntkommen}. Hearts: ${kopf.herzen} of ${kopf.brauchtHerzen}.`)}</p>
      <div className="sk-reihe">
        <button type="button" onClick={onVerlassen}>{wort('Verlassen', 'Leave')}</button>
        {gastgeber
          ? <button type="button" className="sk-haupt" onClick={onNochmal}>{wort('Nochmal', 'Play again')}</button>
          : <p className="sk-hinweis">{wort('Nochmal startet, wer den Raum aufgemacht hat.', 'The host can start another round.')}</p>}
      </div>
    </div>
  );
}
