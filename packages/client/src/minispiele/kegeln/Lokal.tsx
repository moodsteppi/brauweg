/**
 * Pinguin-Kegeln an einem Gerät: allein, gegen Bots oder mit Freunden, die
 * sich das Handy weiterreichen. Die Partie läuft mit denselben Regeln wie am
 * Server (game-kegeln/partie.ts); gerechnet wird hier auf dem Gerät.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WurfEingabe } from '@brauweg/game-kegeln/bahn';
import { botWurf, type BotStufe } from '@brauweg/game-kegeln/bot';
import { erstellen, rangliste, sichtFuer, werfen, type Partie } from '@brauweg/game-kegeln/partie';
import { frischerSatz, type Durchgaenge } from '@brauweg/game-kegeln/wertung';
import type { BuehnenWurf } from './Buehne';
import { FARBEN, Spielansicht } from './Spielansicht';
import { Endstand } from './Endstand';

export interface Mitspieler { name: string; bot: BotStufe | null }

const STUFEN: { id: BotStufe; name: string }[] = [
  { id: 'anfaenger', name: 'Anfänger' }, { id: 'standard', name: 'Normal' }, { id: 'experte', name: 'Profi' }, { id: 'genie', name: 'Meister' },
];
const BOT_NAMEN = ['Kegel-Kurt', 'Strike-Susi', 'Rinnen-Rudi', 'Pin-Paula', 'Bowling-Bodo'];
const BESTLEISTUNG = 'brauweg.kegeln.best';

function bestleistung(d: Durchgaenge): number | null {
  try { const o = JSON.parse(localStorage.getItem(BESTLEISTUNG) ?? '{}') as Record<string, number>; return typeof o[d] === 'number' ? o[d]! : null; } catch { return null; }
}
function merkeBest(d: Durchgaenge, punkte: number): boolean {
  try {
    const o = JSON.parse(localStorage.getItem(BESTLEISTUNG) ?? '{}') as Record<string, number>;
    if ((o[d] ?? -1) >= punkte) return false;
    o[d] = punkte; localStorage.setItem(BESTLEISTUNG, JSON.stringify(o)); return true;
  } catch { return false; }
}

export function KegelnLokal({ onBack, name = 'Du', start }: { onBack: () => void; name?: string; start?: { spieler: Mitspieler[]; durchgaenge: Durchgaenge } }): React.JSX.Element {
  const [aufbau, setAufbau] = useState<{ spieler: Mitspieler[]; durchgaenge: Durchgaenge } | null>(start ?? null);
  // Eigene Rundennummer als Schlüssel: Ein gleicher Aufbau ergäbe denselben Schlüssel, und „Nochmal“ hätte nichts zurückgesetzt.
  const [runde, setRunde] = useState(0);
  if (!aufbau) return <Einstellen name={name} onBack={onBack} onStart={(a) => { setAufbau(a); setRunde((r) => r + 1); }} />;
  return <LokalePartie key={runde} {...aufbau} onBack={onBack} onNochmal={() => setRunde((r) => r + 1)} onNeu={() => setAufbau(null)} />;
}

function Einstellen({ name, onBack, onStart }: { name: string; onBack: () => void; onStart: (a: { spieler: Mitspieler[]; durchgaenge: Durchgaenge }) => void }) {
  const [spieler, setSpieler] = useState<Mitspieler[]>([{ name, bot: null }, { name: BOT_NAMEN[0]!, bot: 'standard' }]);
  const [durchgaenge, setDurchgaenge] = useState<Durchgaenge>(10);
  const setze = (i: number, teil: Partial<Mitspieler>) => setSpieler((l) => l.map((s, k) => (k === i ? { ...s, ...teil } : s)));
  const best = bestleistung(durchgaenge);
  return (
    <main className="kg kg-menue">
      <header className="kg-menue-kopf"><button className="kg-zurueck" onClick={onBack} aria-label="Zurück"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></button><div><small>AN EINEM GERÄT</small><h1>Pinguin-Kegeln</h1></div></header>
      <section className="kg-karte">
        <h2>Wer kegelt mit?</h2>
        <ul className="kg-spielerliste">
          {spieler.map((s, i) => (
            <li key={i}>
              <i style={{ background: FARBEN[i] }} />
              <input aria-label={`Name von Spieler ${i + 1}`} value={s.name} maxLength={14} onChange={(e) => setze(i, { name: e.target.value })} />
              <select aria-label={`Art von Spieler ${i + 1}`} value={s.bot ?? 'mensch'} onChange={(e) => setze(i, { bot: e.target.value === 'mensch' ? null : (e.target.value as BotStufe) })}>
                <option value="mensch">Mensch</option>
                {STUFEN.map((st) => <option key={st.id} value={st.id}>Bot · {st.name}</option>)}
              </select>
              {spieler.length > 1 && <button className="kg-weg" aria-label={`${s.name} entfernen`} onClick={() => setSpieler((l) => l.filter((_, k) => k !== i))}>×</button>}
            </li>
          ))}
        </ul>
        <div className="kg-zeile">
          <button className="kg-zweit" disabled={spieler.length >= 6} onClick={() => setSpieler((l) => [...l, { name: `Spieler ${l.length + 1}`, bot: null }])}>+ Mensch</button>
          <button className="kg-zweit" disabled={spieler.length >= 6} onClick={() => setSpieler((l) => [...l, { name: BOT_NAMEN[l.length % BOT_NAMEN.length]!, bot: 'standard' }])}>+ Bot</button>
        </div>
        <small>Mehrere Menschen reichen das Handy weiter, wenn sie dran sind.</small>
      </section>
      <section className="kg-karte">
        <h2>Wie lang?</h2>
        <div className="kg-wahl" role="group" aria-label="Durchgänge">
          <button aria-pressed={durchgaenge === 5} onClick={() => setDurchgaenge(5)}><b>Kurz</b><small>5 Durchgänge</small></button>
          <button aria-pressed={durchgaenge === 10} onClick={() => setDurchgaenge(10)}><b>Klassisch</b><small>10 Durchgänge</small></button>
        </div>
        {best !== null && <small>Deine Bestleistung hier: {best} Punkte</small>}
      </section>
      <button className="kg-gold" onClick={() => onStart({ spieler: spieler.map((s, i) => ({ ...s, name: s.name.trim() || `Spieler ${i + 1}` })), durchgaenge })}>Los geht’s</button>
    </main>
  );
}

function LokalePartie({ spieler, durchgaenge, onBack, onNochmal, onNeu }: { spieler: Mitspieler[]; durchgaenge: Durchgaenge; onBack: () => void; onNochmal: () => void; onNeu: () => void }) {
  const [partie, setPartie] = useState<Partie>(() => erstellen(spieler.length, { durchgaenge }));
  const [wurf, setWurf] = useState<(BuehnenWurf & { sitz: number }) | null>(null);
  const [weiterreichen, setWeiterreichen] = useState<number | null>(null);
  const [rekord, setRekord] = useState(false);
  /** Physik fehlt dauerhaft: Bots und Würfe ruhen, die Ansicht bietet Neuladen an. */
  const [angehalten, setAngehalten] = useState(false);
  const zaehler = useRef(0);
  const letzterMensch = useRef<number | null>(null);
  const sicht = sichtFuer(partie, null);
  const dran = partie.fertig ? null : partie.amZug;
  const menschen = spieler.filter((s) => !s.bot).length;

  const starte = useCallback((sitz: number, eingabe: WurfEingabe) => {
    const b = sicht.boegen[sitz]!;
    setWurf({ id: ++zaehler.current, sitz, eingabe, vorher: partie.stehend, ballFarbe: FARBEN[sitz]!, ersterWurf: frischerSatz(b, durchgaenge) });
  }, [partie.stehend, sicht.boegen, durchgaenge]);

  // Bots werfen nach einer kurzen Denkpause
  useEffect(() => {
    if (dran === null || wurf || angehalten) return;
    const st = spieler[dran]!;
    if (!st.bot) return;
    const t = setTimeout(() => starte(dran, botWurf(partie.stehend, partie.protokoll.length, dran, st.bot!)), 900);
    return () => clearTimeout(t);
  }, [dran, wurf, partie, spieler, starte, angehalten]);

  // Handy weiterreichen, wenn ein anderer Mensch dran ist
  useEffect(() => {
    if (dran === null || wurf || spieler[dran]!.bot || menschen < 2) return;
    if (letzterMensch.current !== null && letzterMensch.current !== dran) setWeiterreichen(dran);
    letzterMensch.current = dran;
  }, [dran, wurf, spieler, menschen]);

  // Über eine Ref statt im Updater von setWurf: StrictMode ruft Updater doppelt auf, und ein
  // verschachteltes setPartie zählte den Wurf dann zweimal.
  const wurfRef = useRef(wurf); wurfRef.current = wurf;
  const ende = useCallback((id: number, gefallen: number) => {
    const w = wurfRef.current;
    if (!w || w.id !== id) return;
    wurfRef.current = null;
    setWurf(null);
    setPartie((p) => werfen(p, w.sitz, w.eingabe, () => gefallen, !!spieler[w.sitz]!.bot));
  }, [spieler]);
  const gemerkt = useRef(false);
  useEffect(() => {
    if (!partie.fertig || gemerkt.current || menschen !== 1) return;
    gemerkt.current = true;
    const ich = spieler.findIndex((s) => !s.bot);
    setRekord(merkeBest(durchgaenge, sichtFuer(partie, null).boegen[ich]!.gesamt));
  }, [partie, menschen, spieler, durchgaenge]);

  const namen = spieler.map((s) => s.name);
  const lage = {
    namen, farben: FARBEN, boegen: sicht.boegen, durchgaenge, amZug: dran, stehend: partie.stehend, fertig: partie.fertig,
    ichDarf: dran !== null && !spieler[dran]!.bot && weiterreichen === null && !angehalten,
    hinweis: dran !== null && spieler[dran]!.bot ? `${namen[dran]} überlegt …` : null,
  };
  const platz = rangliste(partie).sort((a, b) => a.platz - b.platz);
  return (
    <Spielansicht
      lage={lage}
      wurf={wurf}
      onWerfen={(e) => { if (dran !== null) starte(dran, e); }}
      onWurfEnde={ende}
      onWurfAbbruch={(id) => { if (wurfRef.current?.id === id) { wurfRef.current = null; setWurf(null); setAngehalten(true); } }}
      onBack={onBack}
      schluss={
        <>
          {weiterreichen !== null && (
            <div className="kg-weiterreichen" role="dialog" aria-label="Handy weiterreichen">
              <i style={{ background: FARBEN[weiterreichen] }} />
              <p>Reich das Handy weiter an</p>
              <h2>{namen[weiterreichen]}</h2>
              <button className="kg-gold" onClick={() => setWeiterreichen(null)}>Ich bin {namen[weiterreichen]}</button>
            </div>
          )}
          {partie.fertig && !wurf && (
            <Endstand
              titel={spieler.length === 1 ? `${sicht.boegen[0]!.gesamt} Punkte!` : platz.filter((p) => p.platz === 1).length === 1 ? `${namen[platz[0]!.sitz]} gewinnt!` : 'Unentschieden!'}
              untertitel={spieler.length === 1 ? (durchgaenge === 5 ? 'Kurze Runde' : 'Klassische Runde') : undefined}
              hinweis={rekord ? 'Neue Bestleistung auf diesem Gerät!' : null}
              feiern={rekord || platz.filter((p) => p.platz === 1).length === 1}
              plaetze={platz.map((p) => ({ sitz: p.sitz, name: namen[p.sitz]!, farbe: FARBEN[p.sitz]!, punkte: p.punkte, platz: p.platz }))}
              boegen={sicht.boegen} durchgaenge={durchgaenge} namen={namen} farben={FARBEN}
              kinder={<><button className="kg-gold" onClick={onNochmal}>Nochmal</button><button className="kg-zweit" onClick={onNeu}>Andere Runde</button><button className="kg-zweit" onClick={onBack}>Zurück</button></>}
            />
          )}
        </>
      }
    />
  );
}
