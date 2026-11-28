/**
 * Probe `/probe/golf-neu` — die Stilprobe von „Golf neu"
 * (docs/GOLF-NEU-PLAN.md, Schritt 1), ohne Server und ohne Anmeldung.
 *
 * Eine Bahn (Burghof 1, „Das Burgtor") in der 3D-Bühne, mit der echten
 * Physik, zwei Bots als Mitspieler und der neuen Steuerung: Die Kamera
 * steht beim Zielen hinter dem Ball, seitlich ziehen dreht, nach unten
 * ziehen holt aus, loslassen schlägt.
 *
 * `?fall=zielen|rollen|uebersicht` stellt für die Sichtprobe einen festen
 * Augenblick ein (ausgeholt, Ball unterwegs, ganze Bahn).
 *
 * Die Texte stehen hier fest auf Deutsch: Das ist eine Probe, noch keine
 * Oberfläche. Am Tisch kommen sie aus `i18n/`.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';

import { Buehne, type Zielwissen } from '../../minispiele/golf/neu/Buehne';
import { istSchlag, winkelZum, zielAus } from '../../minispiele/golf/neu/kamera3d';
import { Lauf } from '../../minispiele/golf/neu/lauf';
import stil from '../../minispiele/golf/neu/neu.module.css';
import { BURGTOR, BURGTOR_KULISSE, BURGTOR_TUERME } from '../../minispiele/golf/neu/probe-bahn';
import { lochName } from '../../minispiele/golf/par';
import { kraftfarbe } from '../../minispiele/golf/zeichnen';

const SITZ = 0;
const FARBEN = ['#ffc933', '#e2574c', '#4c8fe2'];
const NAMEN = ['Du', 'Tom', 'Emil'];

interface Anzeige {
  schlaege: number[];
  eingelocht: boolean;
  darf: boolean;
  fertig: boolean;
}

export function ProbeGolfNeu(): React.JSX.Element {
  const fall = useMemo(() => new URLSearchParams(window.location.search).get('fall'), []);
  const lauf = useMemo(() => new Lauf(BURGTOR, { saat: 4711, sitze: 3, botSitze: [1, 2], botStufe: 'standard' }), []);
  const ziel = useRef<Zielwissen>({
    winkel: winkelZum(BURGTOR.abschlaege[0][0], BURGTOR.abschlaege[0][1], 6, 11.5),
    kraft: 0,
    zieht: false,
    schlagUm: 0,
    uebersicht: false,
  });
  const zug = useRef<{ x: number; y: number; winkel: number; zeiger: number } | null>(null);
  const [kraft, setKraft] = useState(0);
  const [zieht, setZieht] = useState(false);
  const [beruehrt, setBeruehrt] = useState(false);
  const [anzeige, setAnzeige] = useState<Anzeige>({ schlaege: [0, 0, 0], eingelocht: false, darf: true, fertig: false });

  // Die Anzeige liest den Zustand fünfmal je Sekunde — die Bühne selbst läuft ohne React-Zustand.
  useEffect(() => {
    const uhr = window.setInterval(() => {
      const z = lauf.z;
      const neu: Anzeige = {
        schlaege: z.baelle.map((b) => b.schlaege),
        eingelocht: z.baelle[SITZ]?.eingelocht ?? false,
        darf: lauf.darfSchlagen(SITZ),
        fertig: z.fertig || z.aktuell.endeTakt >= 0,
      };
      setAnzeige((alt) =>
        alt.eingelocht === neu.eingelocht &&
        alt.darf === neu.darf &&
        alt.fertig === neu.fertig &&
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
    if (fall === 'zielen') {
      wissen.zieht = true;
      wissen.kraft = 0.62;
      setZieht(true);
      setKraft(0.62);
      setBeruehrt(true);
    } else if (fall === 'rollen') {
      lauf.schlage(SITZ, Math.cos(wissen.winkel), Math.sin(wissen.winkel), 0.5);
      wissen.schlagUm = performance.now();
      setBeruehrt(true);
    } else if (fall === 'uebersicht') {
      wissen.uebersicht = true;
      setBeruehrt(true);
    }
  }, [fall, lauf]);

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
        <Canvas shadows dpr={[1, 2]} camera={{ fov: 68, near: 0.1, far: 260, position: [6, 9, 30] }}>
          <Buehne
            quelle={lauf}
            karte={BURGTOR}
            kulisse={BURGTOR_KULISSE}
            tuerme={BURGTOR_TUERME}
            sitz={SITZ}
            farben={FARBEN}
            namen={NAMEN}
            ziel={ziel}
          />
        </Canvas>
      </div>

      <div className={stil.kopf}>
        <div className={stil.plakette}>
          <strong>Loch 1 · Par {BURGTOR.par}</strong>
          <small>Burghof · {BURGTOR.name}</small>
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

      <div className={stil.hinweis} data-an={!beruehrt && anzeige.darf ? 'ja' : 'nein'}>
        Seitlich ziehen: zielen · nach unten ziehen: ausholen
      </div>

      {anzeige.eingelocht && (
        <div className={stil.jubel}>
          <strong>{lochName(eigeneSchlaege, BURGTOR.par, true)}!</strong>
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
            ziel.current.winkel = winkelZum(BURGTOR.abschlaege[0][0], BURGTOR.abschlaege[0][1], 6, 11.5);
            ziel.current.schlagUm = 0;
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12a8 8 0 1 0 2.6-5.9" />
            <path d="M4 4v5h5" />
          </svg>
        </button>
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
