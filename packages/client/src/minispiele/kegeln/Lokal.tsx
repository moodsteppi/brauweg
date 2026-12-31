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
import { t } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';
import type { BuehnenWurf } from './Buehne';
import { FARBEN, Spielansicht } from './Spielansicht';
import { Endstand } from './Endstand';

export interface Mitspieler { name: string; bot: BotStufe | null }

/** Namen dazu: `kegeln.stufe.<id>`. */
const STUFEN: readonly BotStufe[] = ['anfaenger', 'standard', 'experte', 'genie'];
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

export function KegelnLokal({ onBack, name = t('tisch.online.du'), start }: { onBack: () => void; name?: string; start?: { spieler: Mitspieler[]; durchgaenge: Durchgaenge } }): React.JSX.Element {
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
      <header className="kg-menue-kopf"><button className="kg-zurueck" onClick={onBack} aria-label={t('tisch.zurueck')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></button><div><small>{t('kegeln.geraet.kopf')}</small><h1>{t('game.kegeln')}</h1></div></header>
      <section className="kg-karte">
        <h2>{t('kegeln.geraet.wer')}</h2>
        <ul className="kg-spielerliste">
          {spieler.map((s, i) => (
            <li key={i}>
              <i style={{ background: FARBEN[i] }} />
              <input aria-label={tf('kegeln.geraet.name', { n: i + 1 })} value={s.name} maxLength={14} onChange={(e) => setze(i, { name: e.target.value })} />
              <select aria-label={tf('kegeln.geraet.art', { n: i + 1 })} value={s.bot ?? 'mensch'} onChange={(e) => setze(i, { bot: e.target.value === 'mensch' ? null : (e.target.value as BotStufe) })}>
                <option value="mensch">{t('kegeln.geraet.mensch')}</option>
                {STUFEN.map((st) => <option key={st} value={st}>Bot · {t(`kegeln.stufe.${st}`)}</option>)}
              </select>
              {spieler.length > 1 && <button className="kg-weg" aria-label={tf('kegeln.geraet.entfernen', { name: s.name })} onClick={() => setSpieler((l) => l.filter((_, k) => k !== i))}>×</button>}
            </li>
          ))}
        </ul>
        <div className="kg-zeile">
          <button className="kg-zweit" disabled={spieler.length >= 6} onClick={() => setSpieler((l) => [...l, { name: tf('tisch.online.spieler', { n: l.length + 1 }), bot: null }])}>+ {t('kegeln.geraet.mensch')}</button>
          <button className="kg-zweit" disabled={spieler.length >= 6} onClick={() => setSpieler((l) => [...l, { name: BOT_NAMEN[l.length % BOT_NAMEN.length]!, bot: 'standard' }])}>+ Bot</button>
        </div>
        <small>{t('kegeln.geraet.mehrere')}</small>
      </section>
      <section className="kg-karte">
        <h2>{t('kegeln.geraet.wieLang')}</h2>
        <div className="kg-wahl" role="group" aria-label={t('kegeln.geraet.durchgaenge')}>
          <button aria-pressed={durchgaenge === 5} onClick={() => setDurchgaenge(5)}><b>{t('kegeln.kurz')}</b><small>{tf('kegeln.geraet.anzahl', { n: 5 })}</small></button>
          <button aria-pressed={durchgaenge === 10} onClick={() => setDurchgaenge(10)}><b>{t('kegeln.klassisch')}</b><small>{tf('kegeln.geraet.anzahl', { n: 10 })}</small></button>
        </div>
        {best !== null && <small>{tn('kegeln.geraet.best', best)}</small>}
      </section>
      <button className="kg-gold" onClick={() => onStart({ spieler: spieler.map((s, i) => ({ ...s, name: s.name.trim() || tf('tisch.online.spieler', { n: i + 1 }) })), durchgaenge })}>{t('kegeln.geraet.los')}</button>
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
    hinweis: dran !== null && spieler[dran]!.bot ? tf('kegeln.geraet.ueberlegt', { name: namen[dran]! }) : null,
  };
  const platz = rangliste(partie).sort((a, b) => a.platz - b.platz);
  const sieger = platz.filter((p) => p.platz === 1).map((p) => namen[p.sitz]!);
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
            <div className="kg-weiterreichen" role="dialog" aria-label={t('kegeln.geraet.weiterreichen')}>
              <i style={{ background: FARBEN[weiterreichen] }} />
              <p>{t('kegeln.geraet.weiterAn')}</p>
              <h2>{namen[weiterreichen]}</h2>
              <button className="kg-gold" onClick={() => setWeiterreichen(null)}>{tf('kegeln.geraet.ichBin', { name: namen[weiterreichen]! })}</button>
            </div>
          )}
          {partie.fertig && !wurf && (
            <Endstand
              titel={spieler.length === 1 ? tn('kegeln.ende.punkte', sicht.boegen[0]!.gesamt) : sieger.length > 1 ? t('kegeln.ende.unentschieden') : sieger[0] === t('tisch.online.du') ? t('kegeln.ende.du') : tf('kegeln.ende.andere', { name: sieger[0]! })}
              untertitel={spieler.length === 1 ? t(durchgaenge === 5 ? 'kegeln.ende.kurz' : 'kegeln.ende.klassisch') : undefined}
              hinweis={rekord ? t('kegeln.ende.neueBestGeraet') : null}
              feiern={rekord || sieger.length === 1}
              plaetze={platz.map((p) => ({ sitz: p.sitz, name: namen[p.sitz]!, farbe: FARBEN[p.sitz]!, punkte: p.punkte, platz: p.platz }))}
              boegen={sicht.boegen} durchgaenge={durchgaenge} namen={namen} farben={FARBEN}
              kinder={<><button className="kg-gold" onClick={onNochmal}>{t('kegeln.nochmal')}</button><button className="kg-zweit" onClick={onNeu}>{t('kegeln.geraet.andere')}</button><button className="kg-zweit" onClick={onBack}>{t('tisch.zurueck')}</button></>}
            />
          )}
        </>
      }
    />
  );
}
