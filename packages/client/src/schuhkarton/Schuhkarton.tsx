/** Einstieg /schuhkarton: Eingang, Lobby, Runde. Den Raum hält netz.ts, hier steht nur, was man sieht. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { GRUPPE_MUSTER, NAME_LAENGE, PLAETZE_VORGABE } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import type { Aktion, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { api } from '../api';
import { t } from '../i18n';
import { apiBase } from '../laufzeit';
import { imUmfang } from '../umfang';
import { ersteGuete } from './guete';
import { useGeraete } from './jagd/eingabe/geraete';
import { bereiteVor } from './jagd/modelle/vorrat';
import { Anleitung, anleitungAus } from './jagd/oberflaeche/Anleitung';
import { Ergebnis } from './jagd/oberflaeche/Ergebnis';
import { Kartenschau } from './jagd/oberflaeche/Kartenschau';
import { useAbspann } from './jagd/abspann';
import { Spielflaeche } from './jagd/Spielflaeche';
import { ladeZugang, Netz } from './netz';
import { Eingang, saubererCode } from './oberflaeche/rahmen/Eingang';
import { AlienBild } from './oberflaeche/rahmen/Figuren';
import { naechsteAliens, type Rollenwahl } from './oberflaeche/rahmen/rollen';
import { Warteraum } from './oberflaeche/rahmen/Warteraum';
import { grundText } from './text';
import './schuhkarton.css';
import './oberflaeche/rahmen/rahmen.css';

/** So lange darf der Aufbau einer Runde dauern; danach zeigt die Seite wieder, wo man wirklich steht. */
const AUFBAU_MS = 8000;
const codeAusAdresse = (): string => saubererCode(new URLSearchParams(location.search).get('raum') ?? '');
/** Start der Gruppe von der Startseite (startseite/StartGruppe.tsx, `schuhkartonAdresse`). */
function gruppeAusAdresse(): { gruppe: string; chef: boolean } | null {
  const q = new URLSearchParams(location.search), gruppe = q.get('gruppe') ?? '';
  return GRUPPE_MUSTER.test(gruppe) ? { gruppe, chef: q.get('chef') === '1' } : null;
}
function setzeAdresse(code: string | null): void {
  const u = new URL(location.href);
  // Die Gruppe führt genau einmal hinein; danach steht der eigene Platz in der Adresse.
  u.searchParams.delete('gruppe');
  u.searchParams.delete('chef');
  if (code) u.searchParams.set('raum', code); else u.searchParams.delete('raum');
  history.replaceState(history.state, '', u);
}

export default function Schuhkarton(): ReactNode {
  useGeraete();
  const [netz] = useState(() => new Netz());
  const stand = useSyncExternalStore(netz.abonnieren, netz.holeStand);
  /** Aus dem Konto, sonst „Gast“; null, bis die Antwort da ist. Hier im Spiel wählt man keinen eigenen. */
  const [name, setName] = useState<string | null>(null);
  const [gesperrt, setGesperrt] = useState(false);
  const [code, setCode] = useState(codeAusAdresse);
  /** Mit der Gruppe unterwegs in ihren Raum: gesetzt, bis man dort ist oder abgewiesen wurde. */
  const [gruppe, setGruppe] = useState(gruppeAusAdresse);
  /** Ein vergessener alter Platz ist keine Meldung wert, wenn niemand darum gebeten hat. */
  const vonSelbst = useRef(false);
  /** Räumt den Vorrat an Modellen auf, solange ihn keine Szene genommen hat. */
  const vorrat = useRef<(() => void) | null>(null);

  useEffect(() => {
    let da = true;
    void api.me().then(
      (ich) => { if (!da) return; setName(ich.displayName.slice(0, NAME_LAENGE)); setGesperrt(!imUmfang('schuhkarton')); },
      // Ohne Konto spielt man als Gast. Ist der Server ganz weg, meldet das der erste Versuch zu verbinden.
      () => { if (da) setName(''); },
    );
    // Neu geladen: zurück auf den eigenen Platz, außer der Link führt in einen anderen Raum.
    const alt = ladeZugang(), ziel = codeAusAdresse();
    if (alt && !gruppe && (!ziel || ziel === alt.code)) { vonSelbst.current = true; netz.weiterspielen(); }
    return () => { da = false; netz.schliessen(); };
  }, [netz]);

  useEffect(() => {
    if (gruppe && name !== null && !gesperrt) netz.mitGruppe(name.trim() || t('schuhkarton.gast'), gruppe.gruppe, gruppe.chef);
  }, [gesperrt, gruppe, name, netz]);
  useEffect(() => {
    if (!stand.lobby && !stand.grund) return;
    setGruppe(null);
    // War nur das Netz weg, hilft neu laden; dafür bleibt die Gruppe in der Adresse.
    if (gruppe && stand.grund && stand.grund !== 'unerreichbar') setzeAdresse(null);
  }, [gruppe, stand.grund, stand.lobby]);

  const raum = stand.lobby?.code ?? null;
  useEffect(() => { if (raum) setzeAdresse(raum); }, [raum]);

  // Modelle schon im Warteraum bauen: Beim Rundenstart soll nichts mehr stocken.
  const wartet = raum !== null && stand.kopf === null;
  useEffect(() => (raum ? () => vorrat.current?.() : undefined), [raum]);
  const [gebaut, setGebaut] = useState(0);
  useEffect(() => { if (wartet) { setGebaut(0); vorrat.current = bereiteVor(ersteGuete(), setGebaut); } }, [wartet]);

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
    // Der Raum entsteht schon hinter dem Ladeschirm; los geht es erst, wenn man ihn wegtippt.
    if (!lobby || !rolle || aufbau === null) return;
    sofortAls.current = null;
    if (rolle !== 'zufall') netz.senden({ t: 'aliens', wer: [rolle === 'alien' ? lobby.ich : 'bot'] });
    netz.senden({ t: 'start' });
  }, [aufbau, lobby, netz]);
  useEffect(() => {
    if (aufbau === null) return;
    if (spielt || stand.grund || absage > aufbau) { sofortAls.current = null; setAufbau(null); return; }
    const uhr = setTimeout(() => setAufbau(null), AUFBAU_MS);
    return () => clearTimeout(uhr);
  }, [absage, aufbau, spielt, stand.grund]);

  // ------------------------------------------------------------ Anleitung

  /** `laden`: als Ladeschirm, mit der Rolle, in der es danach gleich losgeht, oder null für den Weg in den Raum. */
  const [anleitung, setAnleitung] = useState<{ rolle: Rolle; laden?: { sofort: Rollenwahl | null } } | null>(null), [karte, setKarte] = useState(false);
  const imWarteraum = lobby !== null && !kopf && !laeuft && aufbau === null;
  /** In diesen Raum ist man schon hineingegangen; nach einer Runde kommt der Ladeschirm nicht noch einmal. */
  const betreten = useRef<string | null>(null);
  useEffect(() => {
    if (kopf) { setAnleitung(null); betreten.current = raum; return; }
    if (!imWarteraum || betreten.current === raum) return;
    betreten.current = raum;
    // Neu geladen: Wer eben noch hier war, will zurück und nicht wieder lesen.
    if (!anleitung && !vonSelbst.current && !anleitungAus()) setAnleitung({ rolle: 'mensch', laden: { sofort: null } });
  }, [imWarteraum, kopf === null, raum]); // eslint-disable-line react-hooks/exhaustive-deps
  // Der Raum ging nicht auf: Dann steht am Eingang, warum.
  useEffect(() => { if (stand.grund) { sofortAls.current = null; setAnleitung((a) => (a?.laden ? null : a)); } }, [stand.grund]);

  const sicht = netz.ablauf.sicht, abgespannt = useAbspann(kopf?.phase === 'ende', netz.ablauf);
  if (kopf) {
    return (
      <div className="sk">
        <Spielflaeche rolle={kopf.rolle} verbunden={stand.lage === 'offen'} ablauf={netz.ablauf} tu={tu} onVerlassen={verlassen} />
        {abgespannt && lobby && sicht && (
          <Ergebnis sicht={sicht} gastgeber={lobby.gastgeber === lobby.ich ? null : lobby.leute.find((l) => l.id === lobby.gastgeber)?.name ?? ''} onVerlassen={verlassen}
            onNochmal={() => {
              setAufbau(absage);
              netz.senden({ t: 'nochmal' });
              netz.senden({ t: 'aliens', wer: naechsteAliens(lobby, sicht.sitze, sicht.ich.sitz) });
              netz.senden({ t: 'start' });
            }} />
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
    if (anleitungAus()) setAufbau(absage); else setAnleitung({ rolle: rolle === 'alien' ? 'alien' : 'mensch', laden: { sofort: rolle } });
    netz.raumAufmachen(n, PLAETZE_VORGABE);
  });
  const grund = stand.grund && !(vonSelbst.current && stand.grund === 'platzWeg') ? stand.grund : null;
  return (
    <div className="sk sk-voll">
      <div className="sk-rahmen">
      {anleitung ? (
        <Anleitung rolle={anleitung.rolle} onFertig={() => { setAnleitung(null); if (anleitung.laden?.sofort) setAufbau(absage); }}
          laden={anleitung.laden ? { anteil: lobby ? gebaut : 0, fest: anleitung.laden.sofort !== null && anleitung.laden.sofort !== 'zufall', sofort: anleitung.laden.sofort !== null } : null} />
      ) : karte ? (
        <Kartenschau onZu={() => setKarte(false)} />
      ) : aufbau !== null ? (
        <div className="sk-aufbau" role="status"><AlienBild laune="froh" className="sk-atmet" />{t('schuhkarton.aufbau')}</div>
      ) : lobby ? (
        <Warteraum lobby={lobby} hinweis={stand.hinweis} getrennt={stand.lage !== 'offen'} senden={(n) => netz.senden(n)} onVerlassen={verlassen} />
      ) : gesperrt ? (
        <div className="sk-aufbau" role="status">{t('schuhkarton.nichtHier')}<a href={`${apiBase}/`}>{t('schuhkarton.startseite')}</a></div>
      ) : gruppe ? (
        <div className="sk-aufbau" role="status">{t('schuhkarton.verbinde')}</div>
      ) : (
        <Eingang code={code} setCode={setCode} beschaeftigt={name === null || stand.lage !== 'aus'} meldung={grund && grundText(grund)}
          onZurueckZumPlatz={grund === 'unerreichbar' && ladeZugang() ? () => { netz.weiterspielen(); } : null}
          onSofort={sofort} onKarte={() => setKarte(true)}
          onAnlegen={() => los((n) => netz.raumAufmachen(n, PLAETZE_VORGABE))} onBeitreten={() => los((n) => netz.beitreten(n, code))}
          onAnleitung={(r) => setAnleitung({ rolle: r === 'alien' ? 'alien' : 'mensch' })} />
      )}
      </div>
    </div>
  );
}
