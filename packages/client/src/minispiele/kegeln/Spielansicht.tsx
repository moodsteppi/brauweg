/**
 * Was man während einer Partie sieht — gleich für allein, Handy weiterreichen
 * und Online-Tisch: Halle, Kopfzeile mit Stand, große Ansage, Wurfgeste und
 * auf Wunsch der ganze Zettel. Wer die Partie führt (lokal oder Server),
 * entscheidet der Aufrufer; diese Ansicht wirft nur und meldet zurück.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WurfEingabe } from '@brauweg/game-kegeln/bahn';
import type { Bogen, Durchgaenge } from '@brauweg/game-kegeln/wertung';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { Buehne, type Ansage, type BuehnenWurf } from './Buehne';
import { VORGABE, Zielen } from './Zielen';
import { FARBEN } from './farben';
import { physikGeladen, wurfRechnen } from '@brauweg/game-kegeln/physik';
import { Zettel } from './Zettel';
import type { Phase } from './abspiel';
import { DranSchild, GleichDran, Kopfband, useWechselbanner, Wechselbanner, Zeitbalken } from './Kopfband';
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
  /** Profilbild je Sitz (online), sonst der Anfangsbuchstabe. */
  bilder?: readonly (string | null)[];
  /** Eigener Sitz am Online-Tisch — dort steht „Du“ statt des eigenen Namens. */
  ich?: number | null;
  /** Ende der Zugzeit (online): Medaille oben, Balken unten. */
  frist?: number | null;
  /** Online: So viele Würfe stehen aus, dass sie im Schnelllauf kommen (aufholen.ts). */
  aufholen?: boolean;
  /** Online: Ende der eigenen Zugzeit, solange noch Würfe nachgespielt werden. */
  gleichIch?: number | null;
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
  // Im Schnelllauf beginnt der nächste Wurf, bevor die Ansage abgelaufen ist: Sie gehört nur zu ihrem Wurf.
  const wurfId = wurf?.id;
  useEffect(() => { if (wurfId !== undefined) setAnsage(null); }, [wurfId]);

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
  // An einem Gerät gibt es keinen eigenen Sitz; dort heißt der Gast selbst „Du“.
  const binIch = (sitz: number) => (lage.ich != null ? sitz === lage.ich : lage.namen[sitz] === t('tisch.online.du'));
  const ichDran = binIch(dran);
  const status = lage.hinweis ?? (lage.ichDarf && !wurf ? t(ichDran ? 'kegeln.dran.du' : 'kegeln.dran.andere') : t(ichDran ? 'kegeln.wirft.du' : 'kegeln.wirft.andere'));
  // Banner beim Wechsel: erst, wenn keine Ansage und kein Wurf mehr läuft und die Bahn steht.
  const banner = useWechselbanner(lage.fertig || lage.amZug === null ? null : `${dran}:${durchgang}`, bereit && !ansage && !wurf);
  const mehrere = lage.namen.length > 1;
  // Angetippt oder beim Aufholen: Noch einmal Tippen änderte nichts.
  const schnell = eilig || lage.aufholen === true;
  const tafel = { titel: lage.fertig ? t('kegeln.ende.kopf') : tf('kegeln.tafel', { name: name.toUpperCase(), n: durchgang }), zeilen: lage.boegen.slice(0, 3).map((x, i) => `${lage.namen[i]}  ${x.gesamt}`) };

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
          eilig={schnell}
          onWurfEnde={onWurfEnde}
          onAnsage={(a) => setAnsage({ ...a, n: ++zaehler.current })}
          onBereit={() => setBereit(true)}
          onPhase={setPhase}
          onPanne={setPanne}
        />}
        {panne && !ohnePhysik && <div className="kg-panne" role="alert">{tf('kegeln.panne', { grund: panne })}</div>}
        {!bereit && !panne && <div className="kg-laden" role="status"><span className="kg-laden-kegel" aria-hidden="true" />{t('kegeln.laden')}</div>}
      </div>

      <header className="kg-kopf">
        <Kopfband namen={lage.namen} farben={lage.farben} gesamt={lage.boegen.map((x) => x.gesamt)} amZug={lage.amZug} ich={lage.ich ?? null}
          fertig={lage.fertig} durchgang={durchgang} durchgaenge={lage.durchgaenge} wurfImDurchgang={b?.wurfImDurchgang ?? 0}
          frist={lage.frist ?? null} standOffen={zettelOffen} onStand={() => setZettelOffen((o) => !o)} onBack={onBack} zusatz={kopfZusatz} />
        {!lage.fertig && mehrere && <DranSchild name={name} bild={lage.bilder?.[dran]} farbe={lage.farben[dran] ?? FARBEN[0]!} ichDran={ichDran} status={status} />}
        {!lage.fertig && !mehrere && lage.hinweis && <div className="kg-dran kg-dran-hinweis" role="status"><span className="kg-dran-text"><small>{lage.hinweis}</small></span></div>}
      </header>
      {banner && !lage.fertig && (
        <Wechselbanner key={`wechsel-${banner.n}`}
          titel={banner.neuerDurchgang ? (banner.durchgang === lage.durchgaenge ? t('kegeln.banner.letzter') : tf('kegeln.durchgang', { n: banner.durchgang })) : null}
          name={lage.namen[banner.sitz] ?? ''} bild={lage.bilder?.[banner.sitz]} farbe={lage.farben[banner.sitz] ?? FARBEN[0]!}
          zeile={mehrere ? (binIch(banner.sitz) ? t('kegeln.banner.du') : tf('kegeln.banner.andere', { name: lage.namen[banner.sitz] ?? '' })) : null} />
      )}
      {zettelOffen && <div className="kg-zettel-blatt" onClick={() => setZettelOffen(false)}><div className="kg-zettel-scroll"><Zettel namen={lage.namen} farben={lage.farben} boegen={lage.boegen} durchgaenge={lage.durchgaenge} amZug={lage.amZug} /></div></div>}
      {ansage && <div key={`ansage-${ansage.n}`} className={`kg-ansage ist-${ansage.art}`} aria-live="assertive">{ansage.text}</div>}
      {lage.gleichIch != null
        ? <GleichDran frist={lage.gleichIch} tippbar={!schnell} />
        : wurf && phase !== 'fertig' && !schnell && <p className="kg-vorspulen">{t('kegeln.vorspulen')}</p>}
      {ansicht === 'handy' && <Zielen aktiv={darf} vorgabe={vorgabe} onAendern={aendern} onWerfen={werfen} />}
      {!lage.fertig && <Zeitbalken frist={lage.frist ?? null} />}
      {schluss}
      {ohnePhysik && (
        // Ohne Physik kann diese Runde nicht weiter: kontrolliert anhalten statt denselben Zug endlos zu wiederholen.
        <div className="kg-ergebnis" role="alertdialog" aria-label={t('kegeln.halt')}>
          <small>{t('kegeln.halt.kopf')}</small>
          <h2>{t('kegeln.halt.titel')}</h2>
          <p>{t(ansicht === 'fernseher' ? 'kegeln.halt.weiter' : 'kegeln.halt.vonVorn')}</p>
          <div className="kg-zeile"><button className="kg-gold" onClick={() => window.location.reload()}>{t('kegeln.neuLaden')}</button><button className="kg-zweit" onClick={onBack}>{t('tisch.zurueck')}</button></div>
        </div>
      )}
    </main>
  );
}
