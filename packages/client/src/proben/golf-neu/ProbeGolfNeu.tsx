/**
 * Probe `/probe/golf-neu` — die 3D-Bühne von „Golf neu" zum Ansehen
 * (docs/GOLF-NEU-PLAN.md, docs/GOLF-NEU-UMSETZUNG.md Paket B), ohne Server
 * und ohne Anmeldung.
 *
 * Eine Bahn in der 3D-Bühne, mit der echten Physik, zwei Bots als
 * Mitspieler und der neuen Steuerung: Die Kamera steht beim Zielen hinter
 * dem Ball, seitlich ziehen dreht, nach unten ziehen holt aus, loslassen
 * schlägt.
 *
 * Was die Adresse einstellt:
 *  - `?bahn=burgtor|hoehe|zonen` — die Bahn (probe-bahnen.ts): die flache
 *    Bahn der abgenommenen Stilprobe, jedes Höhenteil mit Kisten, alle neun
 *    Zonenarten.
 *  - `&kurs=burghof|piratenbucht|eisberg|wolkeninseln|vulkangipfel|weihnachtsmarkt` — Kacheln, Licht und Kulisse eines
 *    anderen Kurses über dieselbe Bahn.
 *  - `&fall=zielen|rollen|uebersicht|jubel|eis|rueckfall` — ein fester
 *    Augenblick: ausgeholt; Ball unterwegs (`&kraft=0.85` für einen festen
 *    Schlag, an `hoehe` fliegt er damit von der Stufe); ganze Bahn; der
 *    eigene Ball fällt ins Loch; der eigene Ball im Eisblock; die Draufsicht
 *    ohne WebGL.
 *  - `&effekt=wind|regen|riesenball|miniball|gummiwaende|zeitlupe|schwerelos`
 *    — der Loch-Effekt des Fun-Modus.
 *  - `&faehigkeit=turbo|magnet|geist|schild|bombe|eisblock` — der eigene Ball
 *    hält sie von Anfang an (nur an einer Bahn mit Kisten); der Knopf unten
 *    setzt sie ein.
 *
 * Die Probe schreibt für diese Augenblicke in den Zustand des örtlichen
 * Laufs (Ball ans Loch, Fähigkeit in die Hand). Das ist ihr Vorrecht als
 * Probe — am Tisch tut das niemand.
 *
 * Die Texte stehen hier fest auf Deutsch: Das ist eine Probe, keine
 * Oberfläche. Am Tisch kommen sie aus `i18n/`.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { type Faehigkeit, FAEHIGKEITEN, inDerHand, mitFaehigkeiten } from '../../minispiele/golf/faehigkeit';
import { bodenhoehe } from '../../minispiele/golf/hoehe';
import type { Karte } from '../../minispiele/golf/karte';
import { OHNE_MODIFIKATOR, ROULETTE, type Rouletteart, festerModifikator } from '../../minispiele/golf/modifikator';
import { Buehne, type Rueckfallgrund, type Zielwissen } from '../../minispiele/golf/neu/Buehne';
import { istSchlag, winkelZum, zielAus } from '../../minispiele/golf/neu/kamera3d';
import { Lauf } from '../../minispiele/golf/neu/lauf';
import stil from '../../minispiele/golf/neu/neu.module.css';
import { probebahn } from '../../minispiele/golf/neu/probe-bahnen';
import { lochName } from '../../minispiele/golf/par';
import { kraftfarbe } from '../../minispiele/golf/zeichnen';

const SITZ = 0;
const SAAT = 4711;
const FARBEN = ['#ffc933', '#e2574c', '#4c8fe2'];
const NAMEN = ['Du', 'Tom', 'Emil'];

interface Anzeige {
  schlaege: number[];
  eingelocht: boolean;
  darf: boolean;
  fertig: boolean;
  hand: string | null;
  darfEinsetzen: boolean;
}

interface Wunsch {
  karte: Karte;
  blick: [number, number];
  fall: string | null;
  kraft: number;
  effekt: Rouletteart | null;
  faehigkeit: Faehigkeit | null;
  fun: boolean;
}

/** Liest die Adresse einmal: welche Bahn, welcher Kurs, welcher Augenblick. */
function wunschAus(suche: string): Wunsch {
  const p = new URLSearchParams(suche);
  const bahn = probebahn(p.get('bahn'));
  const kurs = p.get('kurs');
  const karte = kurs ? { ...bahn.karte, kurs } : bahn.karte;
  const effekt = (ROULETTE as readonly string[]).includes(p.get('effekt') ?? '') ? (p.get('effekt') as Rouletteart) : null;
  const faehigkeit = (FAEHIGKEITEN as readonly string[]).includes(p.get('faehigkeit') ?? '') ? (p.get('faehigkeit') as Faehigkeit) : null;
  const kraft = Number(p.get('kraft'));
  const hatKisten = (karte.kisten?.length ?? 0) > 0;
  return {
    karte,
    blick: bahn.blick ?? karte.loch,
    fall: p.get('fall'),
    kraft: kraft > 0 && kraft <= 1 ? kraft : 0.5,
    effekt,
    faehigkeit,
    // Fun nur, wo es etwas zu zeigen gibt: Die Bahn der Stilprobe bleibt ohne Zutaten, wie sie abgenommen wurde.
    fun: p.get('modus') === 'fun' || (p.get('modus') !== 'klassisch' && (hatKisten || effekt !== null)),
  };
}

export function ProbeGolfNeu(): React.JSX.Element {
  const wunsch = useMemo(() => wunschAus(window.location.search), []);
  const { karte } = wunsch;
  const lauf = useMemo(
    () => new Lauf(karte, { saat: SAAT, sitze: 3, botSitze: [1, 2], botStufe: 'standard', modus: wunsch.fun ? 'fun' : 'klassisch' }),
    [karte, wunsch.fun],
  );
  const ersterWinkel = (): number => winkelZum(karte.abschlaege[0][0], karte.abschlaege[0][1], wunsch.blick[0], wunsch.blick[1]);
  const ziel = useRef<Zielwissen>({ winkel: ersterWinkel(), kraft: 0, zieht: false, schlagUm: 0, uebersicht: false });
  const zug = useRef<{ x: number; y: number; winkel: number; zeiger: number } | null>(null);
  const [kraft, setKraft] = useState(0);
  const [zieht, setZieht] = useState(false);
  const [beruehrt, setBeruehrt] = useState(false);
  const [draufsicht, setDraufsicht] = useState<Rueckfallgrund | null>(null);
  const [anzeige, setAnzeige] = useState<Anzeige>({ schlaege: [0, 0, 0], eingelocht: false, darf: true, fertig: false, hand: null, darfEinsetzen: false });

  /**
   * Stellt ein, was die Adresse für dieses Loch verlangt: den Loch-Effekt
   * (im Fun-Modus zöge das Roulette sonst irgendeinen) und die Fähigkeit in
   * der Hand. Nach jedem Neustart wieder.
   */
  const richteEin = (): void => {
    const z = lauf.z;
    if (wunsch.fun) z.aktuell.mod = wunsch.effekt ? festerModifikator(wunsch.effekt, SAAT, 0) : OHNE_MODIFIKATOR;
    const eigen = z.baelle[SITZ];
    if (eigen && wunsch.faehigkeit && mitFaehigkeiten(z)) eigen.hand = wunsch.faehigkeit;
    if (eigen && wunsch.fall === 'eis') eigen.eingefroren = true;
  };

  // Die Anzeige liest den Zustand fünfmal je Sekunde — die Bühne selbst läuft ohne React-Zustand.
  useEffect(() => {
    const uhr = window.setInterval(() => {
      const z = lauf.z;
      const eigen = z.baelle[SITZ];
      const neu: Anzeige = {
        schlaege: z.baelle.map((b) => b.schlaege),
        eingelocht: eigen?.eingelocht ?? false,
        darf: lauf.darfSchlagen(SITZ),
        fertig: z.fertig || z.aktuell.endeTakt >= 0,
        hand: eigen ? inDerHand(eigen) : null,
        darfEinsetzen: lauf.darfEinsetzen(SITZ),
      };
      setAnzeige((alt) =>
        alt.eingelocht === neu.eingelocht &&
        alt.darf === neu.darf &&
        alt.fertig === neu.fertig &&
        alt.hand === neu.hand &&
        alt.darfEinsetzen === neu.darfEinsetzen &&
        alt.schlaege.join() === neu.schlaege.join()
          ? alt
          : neu,
      );
    }, 200);
    return () => window.clearInterval(uhr);
  }, [lauf]);

  // Feste Augenblicke für die Sichtprobe.
  useEffect(() => {
    const wissen = ziel.current;
    richteEin();
    if (wunsch.fall === 'zielen') {
      wissen.zieht = true;
      wissen.kraft = 0.62;
      setZieht(true);
      setKraft(0.62);
      setBeruehrt(true);
    } else if (wunsch.fall === 'rollen') {
      lauf.schlage(SITZ, Math.cos(wissen.winkel), Math.sin(wissen.winkel), wunsch.kraft);
      wissen.schlagUm = performance.now();
      setBeruehrt(true);
    } else if (wunsch.fall === 'uebersicht') {
      wissen.uebersicht = true;
      setBeruehrt(true);
    } else if (wunsch.fall === 'jubel') {
      // Der eigene Ball liegt gut eine Einheit vor dem Loch und wird sacht hineingeschoben.
      const eigen = lauf.z.baelle[SITZ];
      if (eigen) {
        eigen.x = karte.loch[0];
        eigen.y = karte.loch[1] + 1.4;
        eigen.letzteRuheX = eigen.x;
        eigen.letzteRuheY = eigen.y;
        if (eigen.z !== undefined) eigen.z = bodenhoehe(karte.hoehen, eigen.x, eigen.y);
        wissen.winkel = -Math.PI / 2;
        lauf.schlage(SITZ, 0, -1, 0.13);
        wissen.schlagUm = performance.now();
      }
      setBeruehrt(true);
    }
    // Die Probe liest die Adresse einmal; `richteEin` hängt nur an ihr und am Lauf.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lauf, wunsch]);

  function unten(e: React.PointerEvent<HTMLDivElement>): void {
    if (zug.current || !lauf.darfSchlagen(SITZ)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    zug.current = { x: e.clientX, y: e.clientY, winkel: ziel.current.winkel, zeiger: e.pointerId };
    ziel.current.zieht = true;
    ziel.current.kraft = 0;
    setZieht(true);
    setKraft(0);
    setBeruehrt(true);
  }

  function bewegt(e: React.PointerEvent<HTMLDivElement>): void {
    const z = zug.current;
    if (!z || z.zeiger !== e.pointerId) return;
    const stand = zielAus(z.winkel, e.clientX - z.x, e.clientY - z.y);
    ziel.current.winkel = stand.winkel;
    ziel.current.kraft = stand.kraft;
    setKraft(stand.kraft);
  }

  function los(e: React.PointerEvent<HTMLDivElement>, abbruch: boolean): void {
    const z = zug.current;
    if (!z || z.zeiger !== e.pointerId) return;
    zug.current = null;
    const wissen = ziel.current;
    if (!abbruch && istSchlag(wissen.kraft)) {
      if (lauf.schlage(SITZ, Math.cos(wissen.winkel), Math.sin(wissen.winkel), wissen.kraft)) {
        wissen.schlagUm = performance.now();
      }
    }
    wissen.zieht = false;
    wissen.kraft = 0;
    setZieht(false);
    setKraft(0);
  }

  /* Die Übersicht gehört dem Finger, der sie aufgemacht hat: Ein zweiter
     Finger, der kommt und geht, darf sie nicht schließen. */
  const uebersichtZeiger = useRef<number | null>(null);
  function uebersichtAn(e: React.PointerEvent<HTMLButtonElement>): void {
    if (uebersichtZeiger.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    uebersichtZeiger.current = e.pointerId;
    ziel.current.uebersicht = true;
  }
  function uebersichtAus(e: React.PointerEvent<HTMLButtonElement>): void {
    if (uebersichtZeiger.current !== e.pointerId) return;
    uebersichtZeiger.current = null;
    ziel.current.uebersicht = false;
  }

  const eigeneSchlaege = anzeige.schlaege[SITZ] ?? 0;

  return (
    <div className={stil.seite}>
      <div
        className={stil.leinwand}
        onPointerDown={unten}
        onPointerMove={bewegt}
        onPointerUp={(e) => los(e, false)}
        onPointerCancel={(e) => los(e, true)}
        /* Geht der Zeiger verloren, ohne dass ein `pointerup` kommt (Anruf,
           Systemgeste), bliebe der Zug sonst hängen und sperrte den nächsten. */
        onLostPointerCapture={(e) => los(e, true)}
      >
        {/* Die Bühne bringt ihre Leinwand selbst mit — und die Draufsicht, wenn es kein WebGL gibt. */}
        <Buehne quelle={lauf} karte={karte} sitz={SITZ} farben={FARBEN} namen={NAMEN} ziel={ziel} flach={wunsch.fall === 'rueckfall'} onRueckfall={setDraufsicht} />
      </div>

      <div className={stil.kopf}>
        <div className={stil.plakette}>
          <strong>Loch 1 · Par {karte.par}</strong>
          <small>
            {karte.kurs ?? 'burghof'} · {karte.name}
            {draufsicht ? ' · Draufsicht' : ''}
          </small>
        </div>
        <div className={stil.spieler}>
          {NAMEN.map((name, s) => (
            <div key={name} className={stil.spielerzeile} data-ich={s === SITZ ? 'ja' : 'nein'}>
              <i style={{ background: FARBEN[s] }} />
              {name}
              <b>{anzeige.schlaege[s] ?? 0}</b>
            </div>
          ))}
        </div>
      </div>

      <div className={stil.kraftzahl} data-an={zieht && kraft > 0 ? 'ja' : 'nein'}>
        {Math.round(kraft * 100)}
      </div>
      <div className={stil.kraft} data-an={zieht ? 'ja' : 'nein'} aria-hidden="true">
        <div className={stil.kraftfuellung} style={{ height: `${kraft * 100}%`, background: kraftfarbe(kraft) }} />
        <div className={stil.kraftmarke} style={{ bottom: '33.3%' }} />
        <div className={stil.kraftmarke} style={{ bottom: '66.6%' }} />
      </div>

      <div className={stil.hinweis} data-an={(!beruehrt && anzeige.darf) || anzeige.hand !== null ? 'ja' : 'nein'}>
        {anzeige.hand !== null ? `In der Hand: ${anzeige.hand}` : 'Seitlich ziehen: zielen · nach unten ziehen: ausholen'}
      </div>

      {anzeige.eingelocht && (
        <div className={stil.jubel}>
          <strong>{lochName(eigeneSchlaege, karte.par, true)}!</strong>
          <small>
            {eigeneSchlaege} {eigeneSchlaege === 1 ? 'Schlag' : 'Schläge'}
          </small>
        </div>
      )}

      <div className={stil.unten}>
        <button
          type="button"
          className={stil.rundknopf}
          aria-label="Noch einmal von vorn"
          onClick={() => {
            lauf.neu();
            richteEin();
            ziel.current.winkel = ersterWinkel();
            ziel.current.schlagUm = 0;
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12a8 8 0 1 0 2.6-5.9" />
            <path d="M4 4v5h5" />
          </svg>
        </button>
        {anzeige.hand !== null && (
          <button
            type="button"
            className={stil.rundknopf}
            aria-label={`Fähigkeit einsetzen: ${anzeige.hand}`}
            disabled={!anzeige.darfEinsetzen}
            style={{ opacity: anzeige.darfEinsetzen ? 1 : 0.45 }}
            onClick={() => {
              // Gezielt wird in Blickrichtung, eine halbe Reichweite weit; ungezielte Fähigkeiten achten nicht darauf.
              lauf.setzeEin(SITZ, Math.cos(ziel.current.winkel), Math.sin(ziel.current.winkel), 0.4);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M13 2 5 14h6l-1 8 9-13h-6z" />
            </svg>
          </button>
        )}
        <button
          type="button"
          className={stil.rundknopf}
          aria-label="Ganze Bahn zeigen (halten)"
          onPointerDown={uebersichtAn}
          onPointerUp={uebersichtAus}
          onPointerCancel={uebersichtAus}
          onLostPointerCapture={uebersichtAus}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
            <path d="M9 4v14M15 6v14" />
          </svg>
        </button>
      </div>
    </div>
  );
}
