/**
 * Die Partie von „Golf neu": die 3D-Bühne mit allem, was über ihr liegt —
 * Kopfband, Zielen, Kraftanzeige, Fähigkeitsknopf, Ansagen, Scorekarte.
 *
 * **Wer rechnet.** Niemand hier. Die Bühne zeichnet, was die `Tischquelle`
 * ihr zeigt; die Quelle fragt den Kern (`Golfnetz`), und der Kern rechnet
 * mit der Wanduhr des Tisches. Dieses Bauteil liest den Zustand nur ab — in
 * einem Zeitgeber, nicht je Bild: Die Bühne läuft ohne React-Zustand, und
 * ein `setState` je Bild zeichnete Kopfband und Scorekarte sechzigmal je
 * Sekunde neu. Was sich je Bild ändert (Richtung, Kraft, Kamera), liegt in
 * einem Ref (`Zielwissen`), das die Bühne selbst liest.
 *
 * **Der Zeitgeber hält die Partie auch wach** (`halteWach`): Im verdeckten
 * Tab kommen keine Bilder, die Bühne ruft die Quelle also nicht. Ohne ihn
 * bliebe der Zustand stehen, und wer am Ende gerade in einer anderen App
 * war, meldete sein Ergebnis nie.
 *
 * **Die Bühne wird nachgeladen** (`lazy`): Sie zieht `three` nach. Bis sie
 * da ist, steht das Ladebild; die Partie läuft derweil schon — Golf wartet
 * auf niemanden.
 *
 * **Fähigkeiten** laufen über EINE Stelle (faehigkeit-anbindung.ts). Eine
 * gezielte Fähigkeit nutzt dasselbe Zielen wie der Schlag: Der Knopf stellt
 * um, und das nächste Loslassen setzt ein, statt zu schlagen.
 */

import { Component, type ReactNode, Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { spielartName } from '../../../spielarten/SpielartKarten';
import { Bahnrekord, useBahnrekord } from '../Bahnrekord';
import type { Golfnetz } from '../netz';
import type { Partiezustand } from '../physik';
import { ANZEIGE_LEER, type Anzeige, anzeigeSchluessel, baueAnzeige } from './anzeige';
import { Rueckfrage } from './Blatt';
import type { Zielwissen } from './Buehne';
import { setzeFaehigkeitEin, standSchluessel } from './faehigkeit-anbindung';
import { Faehigkeitsknopf } from './Faehigkeitsknopf';
import { istNeuerKurs } from './filter';
import { type Sitzzeile, sitzNamen } from './helfer';
import { winkelZum } from './kamera3d';
import { Kopfband } from './Kopfband';
import { Kraftanzeige } from './Kraftanzeige';
import { Ladebild } from './Ladebild';
import { Lochansage, Lochruf } from './Lochansage';
import stil from './neu.module.css';
import { Regelblatt } from './Regelblatt';
import { Scorekarte } from './Scorekarte';
import { Tischquelle } from './tischquelle';
import { Zielflaeche, useUebersichtHalten } from './Zielflaeche';
import { naechsterZuschauSitz, zuschaubare, zuschauSitz } from './zustandslese';
import { imUmfang } from '../../../umfang';

/*
 * `memo`, weil diese Datei oft zeichnet: beim Zielen mit jedem Prozent Kraft
 * (`beiStand`), dazu mit jeder Sekunde der Lochuhr. Ohne `memo` lief jedes
 * dieser Male die ganze 3D-Szene durch React — Leinwand, Gelände, Mauern,
 * Bälle —, gemessen rund viereinhalbmal je Sekunde schon ohne Finger auf dem
 * Glas, am Handy genau dann, wenn es flüssig sein soll. Die Bühne braucht das
 * nicht: Was sich je Bild ändert, liest sie selbst aus der Quelle und aus
 * `ziel`. Alle Props sind darum stabil (Quelle und Rückrufe gemerkt, `ziel`
 * ein Ref, `namen` gemerkt, `farben` vom Bildschirm gemerkt).
 */
const Buehnenrahmen = memo(lazy(() => import('./Buehnenrahmen')));

/** So oft liest die Oberfläche den Zustand ab. Fein genug für die Uhr, grob genug für React. */
export const ABLESE_MS = 150;

/**
 * So lange wartet das Ladebild höchstens auf die Bühne. Meldet sie sich bis
 * dahin nicht (`onBereit`), geht es trotzdem weg: Ein Ladebild, das für
 * immer steht, sperrt eine Partie, die dahinter längst läuft — so hing
 * Tafelrunde einmal bei „12 von 12 Dateien".
 */
export const LADEFRIST_MS = 8000;

/**
 * Fängt einen Absturz der Bühne ab (kein WebGL, verlorener Kontext) und
 * zeigt einen Satz statt einer weißen Seite. Kopfband und Verlassen bleiben
 * bedienbar; die Partie rechnet weiter und meldet am Ende ihr Ergebnis.
 */
class Buehnenschutz extends Component<{ children: ReactNode }, { kaputt: boolean }> {
  state = { kaputt: false };

  static getDerivedStateFromError(): { kaputt: boolean } {
    return { kaputt: true };
  }

  render(): ReactNode {
    if (!this.state.kaputt) return this.props.children;
    return (
      <p className={stil.buehneFehler} role="alert" data-golf-buehne-fehler="">
        {t('golf.neu.buehne.fehler')}
      </p>
    );
  }
}

export function Partie({
  netz,
  eigenerSitz,
  sitze,
  farben,
  hinweis,
  gastAmTisch,
  onFertig,
  onVerlassen,
  onReplay,
}: {
  netz: Golfnetz;
  eigenerSitz: number;
  sitze: readonly Sitzzeile[];
  /** Ballfarbe je Sitz, schon doppelfrei. */
  farben: readonly string[];
  /** Ein Hinweis der Netzbrücke (abgewiesener Schlag …). */
  hinweis: string | null;
  /** Sitzt ein Gast am Tisch? Dann zählt nichts für Rangliste und Bahnrekord. */
  gastAmTisch: boolean;
  onFertig: (zustand: Partiezustand) => void;
  /** Bestätigt verlassen: aufgeben und gehen. */
  onVerlassen: () => void;
  /** Replay eines abgeschlossenen Lochs öffnen. */
  onReplay?: (loch: number) => void;
}): React.JSX.Element {
  const quelle = useMemo(() => Tischquelle.fuer(netz), [netz]);
  // Wer nur zusieht, schaut dem ersten Sitz über die Schulter; schlagen darf er nie.
  const sichtSitz = eigenerSitz >= 0 ? eigenerSitz : 0;

  const ziel = useRef<Zielwissen>({ winkel: -Math.PI / 2, kraft: 0, zieht: false, schlagUm: 0, uebersicht: false });
  const [kraft, setKraft] = useState(0);
  const [zieht, setZieht] = useState(false);
  const [beruehrt, setBeruehrt] = useState(false);
  const [frage, setFrage] = useState(false);
  const [regeln, setRegeln] = useState(false);
  /** Die Bühne hat gemeldet, dass ihre Modelle stehen — oder die Ladefrist ist um. */
  const [buehneBereit, setBuehneBereit] = useState(false);
  /** Die Bühne zeigt die Draufsicht statt 3D (kein WebGL, Kontext verloren). */
  const [draufsicht, setDraufsicht] = useState(false);
  const meldeBereit = useCallback((): void => setBuehneBereit(true), []);
  // `null` heißt: 3D ist zurück (Neuversuch nach verlorenem Kontext, Buehne.tsx).
  const meldeRueckfall = useCallback((grund: string | null): void => setDraufsicht(grund !== null), []);
  useEffect(() => {
    const uhr = window.setTimeout(() => setBuehneBereit(true), LADEFRIST_MS);
    return () => window.clearTimeout(uhr);
  }, []);
  /** Das nächste Ziehen zielt die Fähigkeit statt eines Schlags. */
  const [zielt, setZielt] = useState(false);
  /** Wem man nach dem Einlochen zuschauen möchte; die Bühne liest es aus `ziel`. */
  const [zuschauWunsch, setZuschauWunsch] = useState<number | null>(null);
  const zieltRef = useRef(false);
  const stelleZielen = useCallback((an: boolean): void => {
    zieltRef.current = an;
    setZielt(an);
    /* Auch die Bühne muss es wissen: Sonst zeigt sie beim Zielen der Bombe
       die Bahn eines Schlags, der gar nicht kommt, statt des Zielkreises.
       `anzeigeRef` steht weiter unten, ist beim ersten Aufruf aber längst gesetzt. */
    ziel.current.zieltFaehigkeit = an ? (anzeigeRef.current.faehigkeit?.art ?? null) : null;
  }, []);

  const onFertigRef = useRef(onFertig);
  onFertigRef.current = onFertig;
  const fertigRef = useRef(false);
  const schluesselRef = useRef('');

  const lies = useCallback((): Anzeige | null => {
    if (quelle === null) return null;
    const z = quelle.zustand();
    const karte = quelle.karten[z.aktuell.karte];
    return karte === undefined ? null : baueAnzeige(z, karte, eigenerSitz);
  }, [quelle, eigenerSitz]);

  const [anzeige, setAnzeige] = useState<Anzeige>(() => lies() ?? ANZEIGE_LEER);
  const anzeigeRef = useRef(anzeige);
  anzeigeRef.current = anzeige;

  /* Ablesen und wach halten — an Quelle und Sitz gehängt, nicht an der Anzeige. */
  useEffect(() => {
    if (quelle === null) return;
    const lauf = (): void => {
      quelle.halteWach();
      const z = quelle.zustand();
      if (z.fertig && !fertigRef.current) {
        fertigRef.current = true;
        onFertigRef.current(z);
        return;
      }
      const neu = lies();
      if (neu === null) return;
      const schluessel = anzeigeSchluessel(neu);
      if (schluessel !== schluesselRef.current) {
        schluesselRef.current = schluessel;
        setAnzeige(neu);
      }
    };
    lauf();
    const uhr = window.setInterval(lauf, ABLESE_MS);
    return () => window.clearInterval(uhr);
  }, [quelle, lies]);

  /*
   * Am Lochbeginn schaut man zum Loch. Die Bühne übernimmt am Abschlag den
   * Winkel, den sie hier vorfindet, und richtet ihn erst nach dem ersten
   * Schlag selbst aus. Am Schlüssel aus Loch und Bahn, nicht an der Anzeige.
   */
  const lochSchluessel = `${anzeige.loch}:${anzeige.bahnId}`;
  useEffect(() => {
    if (quelle === null) return;
    const z = quelle.zustand();
    const karte = quelle.karten[z.aktuell.karte];
    const ball = z.baelle[sichtSitz];
    if (karte === undefined || ball === undefined) return;
    ziel.current.winkel = winkelZum(ball.x, ball.y, karte.loch[0], karte.loch[1]);
    ziel.current.schlagUm = 0;
  }, [quelle, sichtSitz, lochSchluessel]);

  /* Hält der Ball nichts Einsetzbares mehr (eingesetzt, Loch vorbei), ist das Zielen der Fähigkeit vorbei. */
  const faehigkeit = anzeige.faehigkeit;
  const faehigkeitSchluessel = standSchluessel(faehigkeit);
  const zielbar = faehigkeit !== null && faehigkeit.einsatz === 'zielen' && faehigkeit.frei;
  useEffect(() => {
    if (!zielbar) stelleZielen(false);
  }, [zielbar, faehigkeitSchluessel, stelleZielen]);

  const bahnrekord = useBahnrekord(anzeige.bahnId === '' ? null : anzeige.bahnId);
  const uebersicht = useUebersichtHalten(ziel);

  const namen = useMemo(() => sitzNamen(sitze, Math.max(farben.length, anzeige.schlaege.length)), [sitze, farben.length, anzeige.schlaege.length]);

  // Zuschauen nach dem Einlochen: dieselbe Regel wie in der Bühne (zuschauSitz).
  const zuschau = eigenerSitz >= 0 ? zuschauSitz(anzeige.dabei, anzeige.eingelocht, eigenerSitz, zuschauWunsch) : null;
  const mehrereZuschaubar = eigenerSitz >= 0 && zuschaubare(anzeige.dabei, anzeige.eingelocht, eigenerSitz) > 1;
  const wechsleZuschau = (schritt: 1 | -1): void => {
    if (zuschau === null) return;
    const neu = naechsterZuschauSitz(anzeige.dabei, anzeige.eingelocht, eigenerSitz, zuschau, schritt);
    if (neu === null) return;
    ziel.current.zuschauWunsch = neu;
    setZuschauWunsch(neu);
  };
  // Neues Loch: wieder dem nächsten Sitz zuschauen, nicht dem Wunsch von vorhin.
  useEffect(() => {
    ziel.current.zuschauWunsch = null;
    setZuschauWunsch(null);
  }, [anzeige.loch]);

  const darf = useCallback((): boolean => {
    if (quelle === null || eigenerSitz < 0) return false;
    if (zieltRef.current) return anzeigeRef.current.faehigkeit?.frei === true;
    return quelle.darfSchlagen(eigenerSitz);
  }, [quelle, eigenerSitz]);

  const beiLos = useCallback(
    (winkel: number, staerke: number): boolean => {
      if (quelle === null || eigenerSitz < 0) return false;
      // Der Zug gehört zu dem Loch, auf dem er begann (Zielflaeche, `loch`).
      // Hat der Kern schon weitergeschaltet, die Anzeige aber noch nicht
      // abgelesen (bis zu ABLESE_MS), wäre es sonst ein Schlag auf der neuen Bahn.
      if (quelle.zustand().aktuell.loch !== anzeigeRef.current.loch) return false;
      // Die Richtung als Einheitsvektor; gerundet wird im Netz, damit auf
      // jedem Gerät dieselbe Zahl ankommt.
      const rx = Math.cos(winkel);
      const ry = Math.sin(winkel);
      if (zieltRef.current) {
        setzeFaehigkeitEin(netz, anzeigeRef.current.faehigkeit, eigenerSitz, { rx, ry, kraft: staerke });
        stelleZielen(false);
        return false;
      }
      return quelle.schlage(eigenerSitz, rx, ry, staerke);
    },
    [quelle, netz, eigenerSitz, stelleZielen],
  );

  const beiStand = useCallback((k: number, z: boolean): void => {
    // Auf ganze Prozent: Feiner zeigt die Anzeige nicht, und jede Pixelbewegung zeichnete sonst neu.
    setKraft(Math.round(k * 100) / 100);
    setZieht(z);
    if (z) setBeruehrt(true);
  }, []);

  const tippeFaehigkeit = (): void => {
    if (faehigkeit === null || !faehigkeit.frei) return;
    if (faehigkeit.einsatz === 'zielen') {
      stelleZielen(!zieltRef.current);
      return;
    }
    setzeFaehigkeitEin(netz, faehigkeit, eigenerSitz);
  };

  if (quelle === null) return <Ladebild onAbbrechen={onVerlassen} />;

  const karte = quelle.karten[anzeige.karte];
  const kursName = istNeuerKurs(anzeige.kurs) ? spielartName('golf', anzeige.kurs) : null;
  const eigenEingelocht = anzeige.eingelocht[eigenerSitz] ?? false;

  return (
    <main className={stil.seite} data-golf-partie="" data-golf-loch={anzeige.loch} data-golf-bereit={anzeige.darf ? '1' : '0'}>
      <Zielflaeche ziel={ziel} darf={darf} onLos={beiLos} onStand={beiStand} loch={anzeige.loch} klasse={stil.leinwand}>
        {karte !== undefined && (
          <Buehnenschutz>
            <Suspense fallback={<Ladebild ueberBuehne zeile={t('golf.neu.laden.buehne')} />}>
              <Buehnenrahmen
                quelle={quelle}
                karte={karte}
                loch={anzeige.loch}
                sitz={sichtSitz}
                farben={farben}
                namen={namen}
                ziel={ziel}
                onBereit={meldeBereit}
                onRueckfall={meldeRueckfall}
              />
            </Suspense>
          </Buehnenschutz>
        )}
        {/* Die Leinwand steht schon, Kacheln und Modelle des Kurses laden noch. */}
        {karte !== undefined && !buehneBereit && <Ladebild ueberBuehne zeile={t('golf.neu.laden.buehne')} />}
      </Zielflaeche>

      <div className={stil.oben}>
        <Kopfband
          anzeige={anzeige}
          namen={namen}
          farben={farben}
          eigenerSitz={eigenerSitz}
          kursName={kursName}
          onVerlassen={() => setFrage(true)}
          onRegeln={() => setRegeln(true)}
        />

        <div className={stil.meldungen}>
          <Lochansage
            loch={anzeige.loch}
            effekt={anzeige.effekt}
            windGrad={anzeige.windGrad}
            windStufe={anzeige.windStufe}
            pause={anzeige.pause}
          />
          {eigenerSitz >= 0 && (
            <Lochruf
              loch={anzeige.loch}
              eingelocht={eigenEingelocht}
              schlaege={anzeige.schlaege[eigenerSitz] ?? 0}
              par={anzeige.par}
            />
          )}
          {anzeige.binTroedler && anzeige.troedel > 0 && (
            <p className={stil.troedel} data-golf-troedel="" aria-live="polite">
              {tf('golf.spiel.troedel', { n: anzeige.troedel })}
            </p>
          )}
          {anzeige.eingefroren && (
            <p className={stil.zielhinweis} data-golf-eingefroren="" aria-live="polite">
              {t('golf.neu.faehigkeit.eingefroren')}
            </p>
          )}
          {zielt && (
            <p className={stil.zielhinweis} data-golf-zielt="" aria-live="polite">
              {t('golf.neu.faehigkeit.zielband')}
            </p>
          )}
          {/* Ein Tisch aus der Suche hat keinen Wartesaal: Dass mit einem Gast
              nichts für die Rangliste zählt, steht deshalb auch hier — am
              ersten Loch, bis man zum ersten Mal zielt. */}
          {gastAmTisch && !imUmfang('kisten') && anzeige.loch === 0 && !beruehrt && !anzeige.pause && (
            <p className={stil.netzhinweis} data-gast-hinweis="">
              {t('tisch.gast')}
            </p>
          )}
          {draufsicht && (
            <p className={stil.netzhinweis} data-golf-draufsicht="">
              {t('golf.neu.buehne.draufsicht')}
            </p>
          )}
          {hinweis && <p className={stil.netzhinweis}>{hinweis}</p>}
        </div>
      </div>

      <Kraftanzeige kraft={kraft} zieht={zieht} />

      {zuschau !== null && !anzeige.pause && (
        <div className={stil.zuschauen} data-golf-zuschauen="" role="status">
          {mehrereZuschaubar && (
            <button
              type="button"
              className={stil.zuschauKnopf}
              aria-label={t('golf.neu.zuschauen.vorher')}
              onClick={() => wechsleZuschau(-1)}
            >
              ‹
            </button>
          )}
          <span>{tf('golf.neu.zuschauen.text', { name: namen[zuschau] ?? '' })}</span>
          {mehrereZuschaubar && (
            <button
              type="button"
              className={stil.zuschauKnopf}
              aria-label={t('golf.neu.zuschauen.weiter')}
              onClick={() => wechsleZuschau(1)}
            >
              ›
            </button>
          )}
        </div>
      )}

      {/* Die Zielhilfe steht mittig über der Fußleiste; zeigt der Fähigkeitsknopf
          seine Texte, wächst er von rechts genau dorthin und würde verdeckt. */}
      <div
        className={stil.hinweis}
        data-an={
          !beruehrt && anzeige.darf && !anzeige.pause && faehigkeit === null && !anzeige.wirkung && !anzeige.scharf
            ? 'ja'
            : 'nein'
        }
      >
        {t('golf.neu.spiel.zielhilfe')}
      </div>

      <div className={stil.unten}>
        <button
          type="button"
          className={stil.rundknopf}
          data-golf-uebersicht=""
          aria-label={t('golf.neu.spiel.uebersicht')}
          {...uebersicht}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
            <path d="M9 4v14M15 6v14" />
          </svg>
        </button>
        <Faehigkeitsknopf
          stand={faehigkeit}
          wirkung={anzeige.wirkung}
          scharf={anzeige.scharf}
          zielt={zielt}
          onTippen={tippeFaehigkeit}
        />
      </div>

      {anzeige.pause && (
        <div className={stil.scoreGrund}>
          <Scorekarte
            anzeige={anzeige}
            namen={namen}
            farben={farben}
            eigenerSitz={eigenerSitz}
            rekord={
              <Bahnrekord
                stand={bahnrekord}
                schlaege={eigenEingelocht ? (anzeige.schlaege[eigenerSitz] ?? null) : null}
                zaehlt={!gastAmTisch}
              />
            }
            onReplay={onReplay ? () => onReplay(anzeige.loch) : undefined}
          />
        </div>
      )}

      {regeln && <Regelblatt imSpiel onSchliessen={() => setRegeln(false)} />}
      {frage && (
        <Rueckfrage
          titel={t('golf.neu.verlassen.titel')}
          text={t('golf.neu.verlassen.text')}
          ja={t('golf.neu.verlassen.ja')}
          nein={t('golf.neu.verlassen.nein')}
          onJa={() => {
            setFrage(false);
            onVerlassen();
          }}
          onNein={() => setFrage(false)}
        />
      )}
    </main>
  );
}
