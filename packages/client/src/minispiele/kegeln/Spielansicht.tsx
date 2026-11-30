/**
 * Was man während einer Partie sieht — gleich für allein, Handy weiterreichen
 * und Online-Tisch: Halle, Kopfzeile mit Stand, große Ansage, Wurfgeste und
 * auf Wunsch der ganze Zettel. Wer die Partie führt (lokal oder Server),
 * entscheidet der Aufrufer; diese Ansicht wirft nur und meldet zurück.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WurfEingabe } from '@brauweg/game-kegeln/bahn';
import type { Bogen, Durchgaenge } from '@brauweg/game-kegeln/wertung';
import { Buehne, type Ansage, type BuehnenWurf } from './Buehne';
import { VORGABE, Zielen } from './Zielen';
import { FARBEN } from './farben';
import { physikGeladen, wurfRechnen } from '@brauweg/game-kegeln/physik';
import { Zettel } from './Zettel';
import type { Phase } from './abspiel';
import './kegeln.css';

export interface Lage {
  namen: readonly string[];
  farben: readonly string[];
  boegen: readonly Bogen[];
  durchgaenge: Durchgaenge;
  amZug: number | null;
  stehend: number;
  fertig: boolean;
  /** Darf an diesem Gerät gerade geworfen werden? */
  ichDarf: boolean;
  hinweis?: string | null;
}

export { FARBEN } from './farben';

export function Spielansicht({ lage, wurf, onWerfen, onWurfEnde, onWurfAbbruch, ergebnisVomServer = false, onBack, kopfZusatz, schluss, ansicht = 'handy', fremdeVorschau = null }: {
  lage: Lage;
  wurf: BuehnenWurf | null;
  onWerfen: (e: WurfEingabe) => void;
  onWurfEnde: (id: number, gefallen: number) => void;
  /** Wurf ohne Ergebnis abbrechen (Physik fehlt): Die Partie bleibt, wie sie war, und hält an. */
  onWurfAbbruch?: (id: number) => void;
  /** Online: Das Ergebnis kommt vom Server; die Ansicht muss den Wurf nur beenden. */
  ergebnisVomServer?: boolean;
  onBack: () => void;
  kopfZusatz?: React.ReactNode;
  /** Ergebnisblatt am Ende (über der Halle). */
  schluss?: React.ReactNode;
  ansicht?: 'handy' | 'fernseher';
  /** BroRemote: was das Handy gerade zielt, als Vorschau auf dem Fernseher. */
  fremdeVorschau?: WurfEingabe | null;
}): React.JSX.Element {
  const [bereit, setBereit] = useState(false);
  const [ansage, setAnsage] = useState<(Ansage & { n: number }) | null>(null);
  const [zettelOffen, setZettelOffen] = useState(false);
  const [eilig, setEilig] = useState(false);
  const [phase, setPhase] = useState<Phase>('fertig');
  const [panne, setPanne] = useState<string | null>(null);
  // Jeder Spieler behält seine Einstellung zwischen den Würfen.
  const einstellung = useRef<WurfEingabe[]>([]);
  const [vorschau, setVorschau] = useState<WurfEingabe | null>(null);
  const zaehler = useRef(0);

  const dran = lage.amZug ?? 0;
  const vorgabe = einstellung.current[dran] ?? VORGABE;
  const darf = lage.ichDarf && !wurf && bereit && !lage.fertig;
  useEffect(() => { if (!darf) setVorschau(null); }, [darf]);
  useEffect(() => { if (!wurf) setEilig(false); }, [wurf]);
  // Fällt die 3D-Bühne aus (Grafikkontext verloren), läuft die Partie trotzdem weiter:
  // Ergebnis vom Server oder aus der Physik ohne Bild (codex-Befund: sonst hing die Runde).
  // Ohne Physik wird kein Ergebnis erfunden: Dann wartet der Wurf auf die Bestätigung
  // des Servers (online) bzw. die Ansicht meldet den Fehler (lokal, Fernseher).
  const [ohnePhysik, setOhnePhysik] = useState(false);
  useEffect(() => { if (panne) setBereit(true); }, [panne]);
  useEffect(() => {
    if (!panne || !wurf) return;
    let gef = wurf.erzwungen ?? null;
    if (gef == null && physikGeladen()) { try { gef = wurfRechnen(wurf.eingabe, wurf.vorher, false).gefallen; } catch { gef = null; } }
    if (gef == null) {
      // Online geht es ohne Bild weiter (der Server wertet); nur sonst ist das ein Halt.
      if (!ergebnisVomServer) setOhnePhysik(true);
      // Online zählt ohnehin der Server: Die Anzeige ist zu Ende, das Protokoll führt weiter.
      // Lokal und am Fernseher wird nichts erfunden, der Wurf wird abgebrochen.
      const t = setTimeout(() => (ergebnisVomServer ? onWurfEnde(wurf.id, 0) : onWurfAbbruch?.(wurf.id)), 700);
      return () => clearTimeout(t);
    }
    setOhnePhysik(false);
    const g = gef;
    const t = setTimeout(() => onWurfEnde(wurf.id, g & wurf.vorher), 700);
    return () => clearTimeout(t);
  }, [panne, wurf, onWurfEnde, onWurfAbbruch, ergebnisVomServer]);
  useEffect(() => {
    if (!ansage) return;
    const t = setTimeout(() => setAnsage(null), ansage.art === 'strike' ? 2300 : 1700);
    return () => clearTimeout(t);
  }, [ansage]);

  const werfen = useCallback((e: WurfEingabe) => {
    if (!darf) return;
    einstellung.current[dran] = e;
    setVorschau(null);
    onWerfen(e);
  }, [darf, dran, onWerfen]);
  const aendern = useCallback((e: WurfEingabe) => { if (darf) { einstellung.current[dran] = e; setVorschau(e); } }, [darf, dran]);

  const b = lage.boegen[dran];
  const durchgang = b ? Math.min(lage.durchgaenge, b.laufend + 1) : 1;
  const name = lage.namen[dran] ?? '';
  const tafel = { titel: lage.fertig ? 'SPIEL VORBEI' : `${name.toUpperCase()} · DURCHGANG ${durchgang}`, zeilen: lage.boegen.slice(0, 3).map((x, i) => `${lage.namen[i]}  ${x.gesamt}`) };

  return (
    <main className={`kg kg-spiel${ansicht === 'fernseher' ? ' ist-fernseher' : ''}`}>
      <div className="kg-halle" onPointerDown={() => { if (wurf) setEilig(true); }}>
        {!panne && <Buehne
          stehend={lage.stehend}
          wurf={wurf}
          vorschau={ansicht === 'fernseher' ? (!wurf ? fremdeVorschau : null) : darf ? vorschau ?? vorgabe : null}
          startX={ansicht === 'fernseher' ? fremdeVorschau?.x ?? 0 : vorgabe.x}
          ballFarbe={lage.farben[dran] ?? FARBEN[0]!}
          ansicht={ansicht}
          tafel={tafel}
          eilig={eilig}
          onWurfEnde={onWurfEnde}
          onAnsage={(a) => setAnsage({ ...a, n: ++zaehler.current })}
          onBereit={() => setBereit(true)}
          onPhase={setPhase}
          onPanne={setPanne}
        />}
        {panne && !ohnePhysik && <div className="kg-panne" role="alert">{`Die 3D-Halle ist ausgefallen (${panne}). Es geht ohne Bild weiter; neu laden holt sie zurück.`}</div>}
        {!bereit && !panne && <div className="kg-laden" role="status"><span className="kg-laden-kegel" aria-hidden="true" />Die Bahn wird geölt …</div>}
      </div>

      <header className="kg-kopf">
        <button className="kg-zurueck" onClick={onBack} aria-label="Zurück"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></button>
        <button className="kg-stand" onClick={() => setZettelOffen((o) => !o)} aria-expanded={zettelOffen} aria-label="Spielstand anzeigen">
          {lage.boegen.map((x, i) => (
            <span key={i} className={i === lage.amZug && !lage.fertig ? 'ist-dran' : ''}><i style={{ background: lage.farben[i] }} />{lage.namen[i]}<b>{x.gesamt}</b></span>
          ))}
        </button>
        {kopfZusatz}
      </header>
      {!lage.fertig && (
        <div className="kg-wer" role="status" aria-live="polite">
          <i style={{ background: lage.farben[dran] }} />
          <span>{lage.hinweis ?? (name === 'Du' ? (lage.ichDarf && !wurf ? 'Du bist dran' : 'Du wirfst') : lage.ichDarf && !wurf ? `${name} ist dran` : `${name} wirft`)}</span>
          <b>Durchgang {durchgang}/{lage.durchgaenge}{b && b.wurfImDurchgang > 0 ? ` · Wurf ${b.wurfImDurchgang + 1}` : ''}</b>
        </div>
      )}
      {zettelOffen && <div className="kg-zettel-blatt" onClick={() => setZettelOffen(false)}><div className="kg-zettel-scroll"><Zettel namen={lage.namen} farben={lage.farben} boegen={lage.boegen} durchgaenge={lage.durchgaenge} amZug={lage.amZug} /></div></div>}
      {ansage && <div key={ansage.n} className={`kg-ansage ist-${ansage.art}`} aria-live="assertive">{ansage.text}</div>}
      {wurf && phase !== 'fertig' && <p className="kg-vorspulen">Tippen zum Vorspulen</p>}
      {ansicht === 'handy' && <Zielen aktiv={darf} vorgabe={vorgabe} onAendern={aendern} onWerfen={werfen} />}
      {schluss}
      {ohnePhysik && (
        // Ohne Physik kann diese Runde nicht weiter: kontrolliert anhalten statt denselben Zug endlos zu wiederholen.
        <div className="kg-ergebnis" role="alertdialog" aria-label="Runde angehalten">
          <small>RUNDE ANGEHALTEN</small>
          <h2>Die Kegelphysik fehlt</h2>
          <p>Sie ließ sich auf diesem Gerät nicht laden. Gewertet wurde nichts Falsches. {ansicht === 'fernseher' ? 'Nach dem Neuladen geht die Runde weiter.' : 'Neu laden beginnt die Runde von vorn.'}</p>
          <div className="kg-zeile"><button className="kg-gold" onClick={() => window.location.reload()}>Neu laden</button><button className="kg-zweit" onClick={onBack}>Zurück</button></div>
        </div>
      )}
    </main>
  );
}
