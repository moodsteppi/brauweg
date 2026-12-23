/** Einstieg /schuhkarton: Eingang, Lobby, Runde. Den Raum hält netz.ts, hier steht nur, was man sieht. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { NAME_LAENGE } from '@brauweg/schuhkarton-kern/protokoll';
import type { Aktion, Rolle } from '@brauweg/schuhkarton-kern/typen';

import { api, ApiError } from '../api';
import { t } from '../i18n';
import { apiBase } from '../laufzeit';
import { imUmfang } from '../umfang';
import { ersteGuete } from './guete';
import { verbindeKlang } from './klanganschluss';
import { bereiteVor } from './modelle/vorrat';
import { ladeZugang, Netz } from './netz';
import { Anleitung, anleitungGesehen, merkeAnleitung } from './oberflaeche/rahmen/Anleitung';
import { Eingang, saubererCode } from './oberflaeche/rahmen/Eingang';
import { Ergebnis } from './oberflaeche/rahmen/Ergebnis';
import { AlienBild } from './oberflaeche/rahmen/Figuren';
import { naechstesAlien, type Rollenwahl } from './oberflaeche/rahmen/rollen';
import { Chronik } from './oberflaeche/rahmen/verlauf';
import { Warteraum } from './oberflaeche/rahmen/Warteraum';
import { Spielflaeche } from './oberflaeche/spiel/Spielflaeche';
import { grundText } from './text';
import './schuhkarton.css';
import './oberflaeche/rahmen/rahmen.css';

/** So lange darf der Aufbau einer Runde dauern; danach zeigt die Seite wieder, wo man wirklich steht. */
const AUFBAU_MS = 8000;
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
  /** Räumt den Vorrat an Modellen auf, solange ihn keine Szene genommen hat. */
  const vorrat = useRef<(() => void) | null>(null);

  useEffect(() => {
    let da = true;
    void api.me().then(
      (ich) => { if (!da) return; setName((n) => n ?? ich.displayName.slice(0, NAME_LAENGE)); setGesperrt(!imUmfang('schuhkarton')); },
      // Ohne Konto spielt man als Gast. Ist der Server ganz weg, meldet das der erste Versuch zu verbinden.
      (fehler: unknown) => { if (da) setName((n) => n ?? (fehler instanceof ApiError && fehler.status === 401 ? t('schuhkarton.gast') : '')); },
    );
    // Neu geladen: zurück auf den eigenen Platz, außer der Link führt in einen anderen Raum.
    const alt = ladeZugang(), ziel = codeAusAdresse();
    if (alt && (!ziel || ziel === alt.code)) { vonSelbst.current = true; netz.weiterspielen(); }
    return () => { da = false; netz.schliessen(); };
  }, [netz]);

  const raum = stand.lobby?.code ?? null;
  useEffect(() => { if (raum) setzeAdresse(raum); }, [raum]);

  // Modelle schon im Warteraum bauen: Beim Rundenstart und beim ersten Geschenk soll nichts mehr stocken.
  const wartet = raum !== null && stand.kopf === null;
  useEffect(() => (raum ? () => vorrat.current?.() : undefined), [raum]);
  useEffect(() => { if (wartet) vorrat.current = bereiteVor(ersteGuete()); }, [wartet]);

  const rolle = stand.kopf?.rolle;
  useEffect(() => (rolle ? verbindeKlang(netz, rolle) : undefined), [netz, rolle]);

  const tu = useCallback((a: Aktion) => netz.senden({ t: 'tun', a }), [netz]);
  const verlassen = useCallback(() => { netz.verlassen(); setzeAdresse(null); setCode(''); }, [netz]);

  // ------------------------------------------------------------ Aufbau: ohne Umweg über den Warteraum ins Spiel

  /** Nummer der letzten Absage, als der Aufbau begann; null = es wird nichts aufgebaut. */
  const [aufbau, setAufbau] = useState<number | null>(null);
  const sofortAls = useRef<Rollenwahl | null>(null);
  const { lobby, kopf } = stand, laeuft = lobby?.laeuft ?? false, absage = stand.hinweis?.nr ?? 0;
  const spielt = kopf !== null && kopf.phase !== 'ende';
  useEffect(() => {
    const rolle = sofortAls.current;
    if (!lobby || !rolle) return;
    sofortAls.current = null;
    if (rolle !== 'zufall') netz.senden({ t: 'alien', wer: rolle === 'alien' ? lobby.ich : 'bot' });
    netz.senden({ t: 'start' });
  }, [lobby, netz]);
  useEffect(() => {
    if (aufbau === null) return;
    if (spielt || stand.grund || absage > aufbau) { sofortAls.current = null; setAufbau(null); return; }
    const uhr = setTimeout(() => setAufbau(null), AUFBAU_MS);
    return () => clearTimeout(uhr);
  }, [absage, aufbau, spielt, stand.grund]);

  // ------------------------------------------------------------ Verlauf der Tage für das Ergebnis

  const [chronik] = useState(() => new Chronik());
  useEffect(() => netz.beiEreignis((e) => {
    const s = netz.ablauf.sicht, code = netz.stand.lobby?.code;
    if (s && code) chronik.schreibe(code, s, e);
  }), [chronik, netz]);
  useEffect(() => {
    const s = netz.ablauf.sicht;
    if (s && raum && spielt) chronik.schreibe(raum, s);
  }, [chronik, kopf?.tag, netz, raum, spielt]);
  useEffect(() => { if (!laeuft) chronik.schliesse(); }, [chronik, laeuft]);

  // ------------------------------------------------------------ Anleitung

  const [anleitung, setAnleitung] = useState<{ rolle: Rolle; danach: (() => void) | null } | null>(null);
  const imWarteraum = lobby !== null && !kopf && !laeuft && aufbau === null;
  useEffect(() => {
    if (kopf) setAnleitung(null);
    else if (imWarteraum && !anleitungGesehen()) setAnleitung({ rolle: 'mensch', danach: null });
  }, [imWarteraum, kopf === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const sicht = netz.ablauf.sicht;
  if (kopf) {
    return (
      <div className="sk">
        <Spielflaeche kopf={kopf} lage={stand.lage} ablauf={netz.ablauf} tu={tu} onVerlassen={verlassen} />
        {kopf.phase === 'ende' && lobby && sicht && (
          <div className="sk-voll"><Ergebnis kopf={kopf} sitze={sicht.sitze} teile={sicht.teile} verlauf={chronik.hole(lobby.code, sicht.zeit)} lobby={lobby} onVerlassen={verlassen}
            onWarteraum={() => netz.senden({ t: 'nochmal' })}
            onTauschen={() => {
              setAufbau(absage);
              netz.senden({ t: 'nochmal' });
              netz.senden({ t: 'alien', wer: naechstesAlien(lobby, sicht.sitze, kopf.rolle) });
              netz.senden({ t: 'start' });
            }} /></div>
        )}
      </div>
    );
  }

  const los = (f: (name: string) => void): void => {
    vonSelbst.current = false;
    f((name ?? '').trim() || t('schuhkarton.gast'));
  };
  const sofort = (rolle: Rollenwahl): void => los((n) => {
    sofortAls.current = rolle;
    setAufbau(absage);
    netz.raumAufmachen(n, 3);
  });
  const grund = stand.grund && !(vonSelbst.current && stand.grund === 'platzWeg') ? stand.grund : null;
  return (
    <div className="sk sk-voll">
      <div className="sk-rahmen">
      {anleitung ? (
        <Anleitung rolle={anleitung.rolle} danachSpiel={anleitung.danach !== null}
          onFertig={() => { merkeAnleitung(); setAnleitung(null); anleitung.danach?.(); }} />
      ) : aufbau !== null ? (
        <div className="sk-aufbau" role="status"><AlienBild laune="froh" className="sk-atmet" />{t('schuhkarton.aufbau')}</div>
      ) : lobby ? (
        <Warteraum lobby={lobby} hinweis={stand.hinweis} getrennt={stand.lage !== 'offen'} senden={(n) => netz.senden(n)} onVerlassen={verlassen}
          onAnleitung={() => setAnleitung({ rolle: 'mensch', danach: null })} />
      ) : gesperrt ? (
        <div className="sk-aufbau" role="status">{t('schuhkarton.nichtHier')}<a href={`${apiBase}/`}>{t('schuhkarton.startseite')}</a></div>
      ) : (
        <Eingang name={name} setName={setName} code={code} setCode={setCode} beschaeftigt={stand.lage !== 'aus'} meldung={grund && grundText(grund)}
          onZurueckZumPlatz={grund === 'unerreichbar' && ladeZugang() ? () => { netz.weiterspielen(); } : null}
          onSofort={(r) => { if (anleitungGesehen()) sofort(r); else setAnleitung({ rolle: r === 'alien' ? 'alien' : 'mensch', danach: () => sofort(r) }); }}
          onAnlegen={() => los((n) => netz.raumAufmachen(n, 3))} onBeitreten={() => los((n) => netz.beitreten(n, code))}
          onAnleitung={(r) => setAnleitung({ rolle: r === 'alien' ? 'alien' : 'mensch', danach: null })} />
      )}
      </div>
    </div>
  );
}
