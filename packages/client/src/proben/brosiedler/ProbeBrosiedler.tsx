/**
 * Probe `/probe/brosiedler` — die ersten Proben des Aufbauspiels
 * (docs/BROSIEDLER-PLAN.md, Abschnitt 10), ohne Server und ohne Anmeldung.
 *
 * `?fall=insel` (Vorgabe) — spielbare Insel: Kamera, Straßen, Gebäude, Leute.
 * `?fall=gebaeude` — die sechs Gebäude als Weg A (gemalt) und Weg B (gebaut).
 * `?fall=wirtschaft` — die Stufen 1–2 als Simulation.
 * `?fall=bilder` — die Zielbilder und die gemalten Gebäude einzeln.
 * `?fall=buehne` — die echte 3D-Bühne (Gelände, Wasser, Licht, Kino-Look) an einer Testwelt.
 * `?fall=spiel` — das ganze Spiel (Startmenü, Kern, Bühne, Oberfläche),
 *   ohne die Reiter der Probe darüber. Noch nicht in der Spieleliste.
 *   Zum Anspielen: `&zeitraffer=20` (Zeit ×20, nur hier).
 *
 * Die Texte stehen fest auf Deutsch: Das ist eine Probe, noch keine
 * Oberfläche.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import { BAUHOEHE, Buehne, feldAn, type Geist, type Weg } from './insel/Buehne';
import {
  BREITE,
  GEBAEUDE,
  baue,
  darfBauen,
  erzeugeInsel,
  index,
  legeStrasse,
  reisseAb,
  startdorf,
  strassenweg,
  type Gebaeude,
  type GebaeudeArt,
  type Karte,
} from './insel/karte';
import stil from './brosiedler.module.css';

const ProbeWirtschaft = lazy(() => import('./wirtschaft/ProbeWirtschaft').then((m) => ({ default: m.ProbeWirtschaft })));
/* `lazy`: Kern, Bühne und Oberfläche des Spiels gehören nicht in das Stück der Proben. */
const Brosiedler = lazy(() => import('../../minispiele/brosiedler/Brosiedler').then((m) => ({ default: m.Brosiedler })));
const Buehnenvorfuehrung = lazy(() => import('../../minispiele/brosiedler/buehne/Vorfuehrung').then((m) => ({ default: m.Vorfuehrung })));

type Fall = 'spiel' | 'insel' | 'gebaeude' | 'wirtschaft' | 'bilder' | 'buehne';
const FAELLE: [Fall, string][] = [
  ['spiel', 'Spiel'],
  ['insel', 'Insel'],
  ['gebaeude', 'Gebäude'],
  ['wirtschaft', 'Wirtschaft'],
  ['bilder', 'Bilder'],
  ['buehne', 'Bühne'],
];

export function ProbeBrosiedler(): React.JSX.Element {
  const fall = useMemo<Fall>(() => {
    const f = new URLSearchParams(window.location.search).get('fall');
    return FAELLE.some(([k]) => k === f) ? (f as Fall) : 'insel';
  }, []);
  // Nur hier, nur zum Anspielen: `?zeitraffer=20` lässt die Zeit zwanzigmal schneller laufen
  // (höchstens 60). Im Spiel selbst gibt es diesen Hebel nicht.
  const zeitraffer = useMemo(() => {
    const z = Number(new URLSearchParams(window.location.search).get('zeitraffer'));
    return Number.isFinite(z) && z > 1 ? Math.min(60, z) : 1;
  }, []);
  // Das Spiel füllt den ganzen Schirm selbst; die Reiter der Probe lägen über seiner Kopfleiste.
  if (fall === 'spiel') {
    return (
      <Suspense fallback={<div className={stil.seite} />}>
        <Brosiedler zeitraffer={zeitraffer} />
      </Suspense>
    );
  }
  return (
    <div className={stil.seite}>
      <nav className={stil.reiter}>
        {FAELLE.map(([k, name]) => (
          <a key={k} href={`?fall=${k}`} data-aktiv={k === fall || undefined}>
            {name}
          </a>
        ))}
      </nav>
      {fall === 'insel' && <Inselansicht schau={false} />}
      {fall === 'gebaeude' && <Inselansicht schau />}
      {fall === 'wirtschaft' && (
        <div className={stil.blatt}>
          <Suspense fallback={<p className={stil.leise}>Lädt …</p>}>
            <ProbeWirtschaft />
          </Suspense>
        </div>
      )}
      {fall === 'bilder' && <Bilder />}
      {fall === 'buehne' && (
        <Suspense fallback={<p className={stil.leise}>Lädt …</p>}>
          <Buehnenvorfuehrung />
        </Suspense>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Kamera
// ---------------------------------------------------------------------------

interface Blick {
  x: number;
  z: number;
  /** Drehung um die Hochachse; π/4 = Blick über die Ecke des Rasters. */
  dreh: number;
  /** Abstand zum Ziel. */
  abstand: number;
}

const ABSTAND_MIN = 7;
const ABSTAND_MAX = 75;
const FOV = 32;
/** Gemalte Gebäude sind aus etwa 35° gemalt; die Kamera muss dazu passen. */
const NEIGUNG_A = (38 * Math.PI) / 180;

function neigungB(abstand: number): number {
  // Nah flacher, fern steiler — nah will man die Häuser sehen, fern die Karte.
  const t = (abstand - ABSTAND_MIN) / (ABSTAND_MAX - ABSTAND_MIN);
  return ((40 + t * 22) * Math.PI) / 180;
}

function begrenze(b: Blick): Blick {
  const rand = BREITE / 2 - 4;
  return {
    x: Math.max(-rand, Math.min(rand, b.x)),
    z: Math.max(-rand, Math.min(rand, b.z)),
    dreh: b.dreh,
    abstand: Math.max(ABSTAND_MIN, Math.min(ABSTAND_MAX, b.abstand)),
  };
}

interface Kamerawissen {
  kamera: THREE.PerspectiveCamera | null;
  hoehe: number;
}

function Kamerafuehrung({ blick, gesperrt, wissen }: { blick: React.MutableRefObject<Blick>; gesperrt: boolean; wissen: React.MutableRefObject<Kamerawissen> }): null {
  const { camera, size } = useThree();
  const glatt = useRef<Blick>({ ...blick.current });
  useFrame((_, d) => {
    const z = blick.current;
    const g = glatt.current;
    // Weich nachziehen — am Handy wirkt eine Kamera, die dem Finger hart folgt, zittrig.
    const k = 1 - Math.exp(-d * 14);
    g.x += (z.x - g.x) * k;
    g.z += (z.z - g.z) * k;
    g.dreh += (z.dreh - g.dreh) * k;
    g.abstand += (z.abstand - g.abstand) * k;
    const neigung = gesperrt ? NEIGUNG_A : neigungB(g.abstand);
    camera.position.set(
      g.x + Math.sin(g.dreh) * Math.cos(neigung) * g.abstand,
      BAUHOEHE + Math.sin(neigung) * g.abstand,
      g.z + Math.cos(g.dreh) * Math.cos(neigung) * g.abstand,
    );
    camera.lookAt(g.x, BAUHOEHE, g.z);
    wissen.current.kamera = camera as THREE.PerspectiveCamera;
    wissen.current.hoehe = size.height;
  });
  return null;
}

/** Bildpunkte, Leistung und Draw Calls — die Zahlen, an denen die Probe gemessen wird. */
function Messung({ ausgabe }: { ausgabe: React.MutableRefObject<{ fps: number; aufrufe: number; dreiecke: number }> }): null {
  const { gl } = useThree();
  const bilder = useRef({ n: 0, t: 0 });
  useFrame((_, d) => {
    bilder.current.n++;
    bilder.current.t += d;
    ausgabe.current.aufrufe = gl.info.render.calls;
    ausgabe.current.dreiecke = gl.info.render.triangles;
    if (bilder.current.t >= 0.5) {
      ausgabe.current.fps = Math.round(bilder.current.n / bilder.current.t);
      bilder.current = { n: 0, t: 0 };
    }
  });
  return null;
}

// ---------------------------------------------------------------------------
// Die Insel
// ---------------------------------------------------------------------------

type Werkzeug = 'ansehen' | 'strasse' | 'abriss' | GebaeudeArt;

const BAULEISTE: { w: Werkzeug; name: string; bild?: GebaeudeArt; zeichen?: string }[] = [
  { w: 'ansehen', name: 'Ansehen', zeichen: '✋' },
  { w: 'strasse', name: 'Straße', zeichen: '〰' },
  { w: 'huette', name: 'Hütte', bild: 'huette' },
  { w: 'buergerhaus', name: 'Fachwerk', bild: 'buergerhaus' },
  { w: 'holzfaeller', name: 'Holzfäller', bild: 'holzfaeller' },
  { w: 'fischer', name: 'Fischer', bild: 'fischer' },
  { w: 'muehle', name: 'Mühle', bild: 'muehle' },
  { w: 'kontor', name: 'Kontor', bild: 'kontor' },
  { w: 'abriss', name: 'Abriss', zeichen: '⛏' },
];

const BEWOHNER: Partial<Record<GebaeudeArt, number>> = { huette: 2, buergerhaus: 6 };

/**
 * Die Schaufläche der Gebäude-Probe: je Typ ein Paar, links gebaut (B),
 * rechts gemalt (A). Die Paare stehen hintereinander in Blickrichtung, damit
 * sie am Handy im Hochformat untereinander erscheinen.
 */
function schaukarte(): { karte: Karte; gemalt: Set<number> } {
  const k = erzeugeInsel(7);
  for (let i = 0; i < k.boden.length; i++) {
    const x = i % BREITE;
    const y = Math.floor(i / BREITE);
    const rand = Math.min(x, y, BREITE - 1 - x, BREITE - 1 - y);
    k.boden[i] = rand < 6 ? 'wasser' : rand < 8 ? 'strand' : 'wiese';
    k.stufe[i] = 0;
    k.baum[i] = rand >= 8 && rand < 11 && (x * 7 + y * 3) % 4 === 0;
  }
  const gemalt = new Set<number>();
  // Ohne Lageprüfung gesetzt: Der Fischer steht hier nicht am Ufer, und das soll er auch nicht.
  const setze = (art: GebaeudeArt, x: number, y: number) => {
    const n = GEBAEUDE[art].groesse;
    const g = { id: k.naechsteId++, art, x, y, drehung: 0 };
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) k.belegt[index(x + dx, y + dy)] = g.id;
    k.gebaeude.push(g);
    return g.id;
  };
  const reihe: GebaeudeArt[] = ['kontor', 'muehle', 'fischer', 'holzfaeller', 'buergerhaus', 'huette'];
  reihe.forEach((art, i) => {
    const m = 30 - i * 3;
    setze(art, m - 3, m + 2 - (GEBAEUDE[art].groesse - 1));
    gemalt.add(setze(art, m + 2 - (GEBAEUDE[art].groesse - 1), m - 3));
  });
  legeStrasse(k, strassenweg([13, 13], [32, 32]));
  return { karte: k, gemalt };
}

function Inselansicht({ schau }: { schau: boolean }): React.JSX.Element {
  const { karte, gemalt } = useMemo(() => {
    if (schau) return schaukarte();
    const k = erzeugeInsel(7);
    startdorf(k);
    return { karte: k, gemalt: new Set<number>() };
  }, [schau]);
  const [stand, setStand] = useState(0);
  const [weg, setWeg] = useState<Weg>('B');
  const [werkzeug, setWerkzeug] = useState<Werkzeug>('ansehen');
  const [geist, setGeist] = useState<Geist | null>(null);
  const [drehung, setDrehung] = useState(0);
  const [leute, setLeute] = useState(40);
  const [anzeige, setAnzeige] = useState({ fps: 0, aufrufe: 0, dreiecke: 0 });
  const messung = useRef({ fps: 0, aufrufe: 0, dreiecke: 0 });
  const blick = useRef<Blick>(schau ? { x: -0.5, z: -0.5, dreh: Math.PI / 4, abstand: 40 } : { x: 0, z: 0, dreh: Math.PI / 4, abstand: 36 });
  const wissen = useRef<Kamerawissen>({ kamera: null, hoehe: 1 });
  const flaeche = useRef<HTMLDivElement>(null);
  const gesperrt = weg === 'A' || schau;

  // In der Gebäude-Probe steht links Weg B, rechts Weg A.
  const wegFuer = useCallback((g: Gebaeude): Weg => (schau ? (gemalt.has(g.id) ? 'A' : 'B') : weg), [schau, weg, gemalt]);

  useEffect(() => {
    const uhr = window.setInterval(() => setAnzeige({ ...messung.current }), 500);
    return () => window.clearInterval(uhr);
  }, []);

  // CLAUDE.md: Nach dem Aufbau einmal `resize` feuern, sonst bleibt die Leinwand beim ersten Öffnen leer.
  useEffect(() => {
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (gesperrt) blick.current = { ...blick.current, dreh: Math.PI / 4 };
  }, [gesperrt]);

  const neu = useCallback(() => setStand((s) => s + 1), []);

  /** Bildschirmpunkt → Feld, über einen Strahl auf die Bauhöhe. */
  const feldUnter = useCallback((cx: number, cy: number): [number, number] | null => {
    const kamera = wissen.current.kamera;
    const el = flaeche.current;
    if (!kamera || !el) return null;
    const r = el.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    const strahl = new THREE.Raycaster();
    strahl.setFromCamera(ndc, kamera);
    const p = new THREE.Vector3();
    if (!strahl.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -BAUHOEHE), p)) return null;
    return feldAn(p.x, p.z);
  }, []);

  const geistAn = useCallback(
    (art: GebaeudeArt, fx: number, fy: number): Geist => {
      const n = GEBAEUDE[art].groesse;
      const x = fx - Math.floor((n - 1) / 2);
      const y = fy - Math.floor((n - 1) / 2);
      return { art, x, y, drehung, erlaubt: darfBauen(karte, art, x, y) };
    },
    [karte, drehung],
  );

  const setze = useCallback(
    (g: Geist) => {
      if (baue(karte, g.art, g.x, g.y, g.drehung)) {
        setGeist(null);
        neu();
      }
    },
    [karte, neu],
  );

  const tippe = useCallback(
    (cx: number, cy: number, maus: boolean) => {
      const f = feldUnter(cx, cy);
      if (!f) return;
      if (werkzeug === 'abriss') {
        if (reisseAb(karte, f[0], f[1])) neu();
        return;
      }
      if (werkzeug === 'strasse') {
        if (legeStrasse(karte, [f])) neu();
        return;
      }
      if (werkzeug === 'ansehen') return;
      const g = geistAn(werkzeug, f[0], f[1]);
      // Maus: sofort bauen. Finger: erst Geist zeigen, zweiter Tipp aufs selbe Feld baut —
      // so baut niemand aus Versehen, nur weil er die Karte antippt.
      const n = GEBAEUDE[werkzeug].groesse;
      const aufGeist = geist && f[0] >= geist.x && f[0] < geist.x + n && f[1] >= geist.y && f[1] < geist.y + n;
      if ((maus || aufGeist) && g.erlaubt) setze(maus ? g : geist!);
      else setGeist(g);
    },
    [feldUnter, werkzeug, karte, neu, geistAn, geist, setze],
  );

  // --- Gesten -------------------------------------------------------------
  const zeiger = useRef(new Map<number, { x: number; y: number; sx: number; sy: number; maus: boolean; knopf: number }>());
  const strassenStart = useRef<[number, number] | null>(null);
  const bewegt = useRef(false);

  const verschiebe = (dx: number, dy: number) => {
    const b = blick.current;
    const k = (b.abstand * 2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, wissen.current.hoehe);
    const neigung = gesperrt ? NEIGUNG_A : neigungB(b.abstand);
    const rx = Math.cos(b.dreh);
    const rz = -Math.sin(b.dreh);
    const fx = -Math.sin(b.dreh);
    const fz = -Math.cos(b.dreh);
    const ky = k / Math.sin(neigung);
    blick.current = begrenze({ ...b, x: b.x - rx * dx * k + fx * dy * ky, z: b.z - rz * dx * k + fz * dy * ky });
  };

  const beiRunter = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    zeiger.current.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, maus: e.pointerType === 'mouse', knopf: e.button });
    bewegt.current = false;
    if (zeiger.current.size === 1 && werkzeug === 'strasse' && e.button === 0) {
      strassenStart.current = feldUnter(e.clientX, e.clientY);
    } else {
      strassenStart.current = null;
    }
  };

  const beiBewegung = (e: React.PointerEvent) => {
    const z = zeiger.current.get(e.pointerId);
    if (!z) {
      // Maus ohne Taste: Der Geist folgt dem Zeiger, wie man es vom PC kennt.
      if (e.pointerType === 'mouse' && werkzeug !== 'ansehen' && werkzeug !== 'strasse' && werkzeug !== 'abriss') {
        const f = feldUnter(e.clientX, e.clientY);
        if (f) setGeist((alt) => (alt && alt.x === geistAn(werkzeug, f[0], f[1]).x && alt.y === geistAn(werkzeug, f[0], f[1]).y && alt.drehung === drehung ? alt : geistAn(werkzeug, f[0], f[1])));
      }
      return;
    }
    const dx = e.clientX - z.x;
    const dy = e.clientY - z.y;
    if (Math.hypot(e.clientX - z.sx, e.clientY - z.sy) > 8) bewegt.current = true;
    if (zeiger.current.size === 2) {
      const [a, b] = [...zeiger.current.entries()];
      const anderer = a[0] === e.pointerId ? b[1] : a[1];
      const vorAbstand = Math.hypot(z.x - anderer.x, z.y - anderer.y);
      const nachAbstand = Math.hypot(e.clientX - anderer.x, e.clientY - anderer.y);
      const vorWinkel = Math.atan2(z.y - anderer.y, z.x - anderer.x);
      const nachWinkel = Math.atan2(e.clientY - anderer.y, e.clientX - anderer.x);
      const bl = blick.current;
      blick.current = begrenze({
        ...bl,
        abstand: bl.abstand * (vorAbstand / Math.max(1, nachAbstand)),
        dreh: gesperrt ? bl.dreh : bl.dreh - (nachWinkel - vorWinkel),
      });
      verschiebe(dx / 2, dy / 2);
    } else if (zeiger.current.size === 1) {
      if (strassenStart.current) {
        const f = feldUnter(e.clientX, e.clientY);
        if (f && (f[0] !== strassenStart.current[0] || f[1] !== strassenStart.current[1])) {
          if (legeStrasse(karte, strassenweg(strassenStart.current, f))) neu();
          strassenStart.current = f;
        }
      } else if (z.maus && (z.knopf === 2 || e.shiftKey) && !gesperrt) {
        blick.current = { ...blick.current, dreh: blick.current.dreh - dx * 0.008 };
      } else {
        verschiebe(dx, dy);
      }
    }
    z.x = e.clientX;
    z.y = e.clientY;
  };

  const beiHoch = (e: React.PointerEvent) => {
    const z = zeiger.current.get(e.pointerId);
    zeiger.current.delete(e.pointerId);
    if (!z || zeiger.current.size > 0) return;
    if (!bewegt.current && z.knopf === 0) tippe(e.clientX, e.clientY, z.maus);
    strassenStart.current = null;
  };

  const beiRad = (e: React.WheelEvent) => {
    blick.current = begrenze({ ...blick.current, abstand: blick.current.abstand * Math.exp(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) * 0.0025) });
  };

  useEffect(() => {
    const tasten = new Set<string>();
    const runter = (e: KeyboardEvent) => {
      const t = e.key.toLowerCase();
      tasten.add(t);
      if (t === 'escape') {
        setGeist(null);
        setWerkzeug('ansehen');
      }
      if (t === 'r') setDrehung((d) => (d + 1) % 4);
    };
    const hoch = (e: KeyboardEvent) => tasten.delete(e.key.toLowerCase());
    let lauf = 0;
    const schritt = () => {
      const s = 7;
      if (tasten.has('w') || tasten.has('arrowup')) verschiebe(0, s);
      if (tasten.has('s') || tasten.has('arrowdown')) verschiebe(0, -s);
      if (tasten.has('a') || tasten.has('arrowleft')) verschiebe(s, 0);
      if (tasten.has('d') || tasten.has('arrowright')) verschiebe(-s, 0);
      if (!gesperrt && tasten.has('q')) blick.current = { ...blick.current, dreh: blick.current.dreh + 0.03 };
      if (!gesperrt && tasten.has('e')) blick.current = { ...blick.current, dreh: blick.current.dreh - 0.03 };
      lauf = requestAnimationFrame(schritt);
    };
    lauf = requestAnimationFrame(schritt);
    window.addEventListener('keydown', runter);
    window.addEventListener('keyup', hoch);
    return () => {
      cancelAnimationFrame(lauf);
      window.removeEventListener('keydown', runter);
      window.removeEventListener('keyup', hoch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gesperrt]);

  useEffect(() => {
    setGeist((g) => (g ? { ...g, drehung, erlaubt: darfBauen(karte, g.art, g.x, g.y) } : g));
  }, [drehung, karte]);

  const bewohner = karte.gebaeude.reduce((s, g) => s + (BEWOHNER[g.art] ?? 0), 0);

  return (
    <div className={stil.insel}>
      <div
        ref={flaeche}
        className={stil.leinwand}
        onPointerDown={beiRunter}
        onPointerMove={beiBewegung}
        onPointerUp={beiHoch}
        onPointerCancel={beiHoch}
        onWheel={beiRad}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ fov: FOV, near: 0.5, far: 300, position: [20, 20, 20] }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <Kamerafuehrung blick={blick} gesperrt={gesperrt} wissen={wissen} />
          <Messung ausgabe={messung} />
          <Buehne karte={karte} stand={stand} weg={wegFuer} geist={geist} leute={schau ? 0 : leute} />
        </Canvas>
      </div>

      <header className={stil.kopf}>
        {schau ? (
          <span className={stil.tafel}>links B gebaut · rechts A gemalt</span>
        ) : (
          <>
            <span className={stil.tafel}>👤 {bewohner}</span>
            <span className={stil.tafel}>🏠 {karte.gebaeude.length}</span>
            <div className={stil.umschalter} role="group" aria-label="Gebäude-Stil">
              <button type="button" data-aktiv={weg === 'A' || undefined} onClick={() => setWeg('A')}>
                A gemalt
              </button>
              <button type="button" data-aktiv={weg === 'B' || undefined} onClick={() => setWeg('B')}>
                B gebaut
              </button>
            </div>
          </>
        )}
        <span className={stil.messung}>
          {anzeige.fps} fps · {anzeige.aufrufe} DC · {Math.round(anzeige.dreiecke / 1000)}k △
        </span>
      </header>

      {!schau && (
        <footer className={stil.fuss}>
          {geist && werkzeug !== 'ansehen' && werkzeug !== 'strasse' && werkzeug !== 'abriss' && (
            <div className={stil.geistknoepfe}>
              <button type="button" onClick={() => setDrehung((d) => (d + 1) % 4)} aria-label="Drehen">
                ⟳
              </button>
              <button type="button" disabled={!geist.erlaubt} onClick={() => setze(geist)} aria-label="Bauen" data-art="ja">
                ✓
              </button>
              <button type="button" onClick={() => setGeist(null)} aria-label="Abbrechen">
                ✕
              </button>
            </div>
          )}
          <div className={stil.bauleiste}>
            {BAULEISTE.map((b) => (
              <button
                key={b.w}
                type="button"
                data-aktiv={werkzeug === b.w || undefined}
                onClick={() => {
                  setWerkzeug(b.w);
                  setGeist(null);
                }}
              >
                {b.bild ? <img src={`/brosiedler/probe/geb/${b.bild}.webp`} alt="" /> : <span className={stil.zeichen}>{b.zeichen}</span>}
                <small>{b.name}</small>
              </button>
            ))}
          </div>
          <label className={stil.leuteregler}>
            Leute {leute}
            <input type="range" min={0} max={300} step={20} value={leute} onChange={(e) => setLeute(Number(e.target.value))} />
          </label>
        </footer>
      )}
    </div>
  );

}

// ---------------------------------------------------------------------------
// Bilder
// ---------------------------------------------------------------------------

function Bilder(): React.JSX.Element {
  return (
    <div className={stil.blatt}>
      <h2>Zielbilder</h2>
      <p className={stil.leise}>So soll eine Siedlung früh und spät im Spiel aussehen. Gemalt mit Codex.</p>
      <img className={stil.zielbild} src="/brosiedler/probe/zielbild-frueh.webp" alt="Siedlung am Anfang" />
      <img className={stil.zielbild} src="/brosiedler/probe/zielbild-spaet.webp" alt="Stadt spät im Spiel" />
      <h2>Gemalte Gebäude (Weg A)</h2>
      <div className={stil.gebaeudegitter}>
        {(Object.keys(GEBAEUDE) as GebaeudeArt[]).map((art) => (
          <figure key={art}>
            <img src={`/brosiedler/probe/geb/${art}.webp`} alt="" />
            <figcaption>
              {GEBAEUDE[art].name} · {GEBAEUDE[art].groesse}×{GEBAEUDE[art].groesse}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
