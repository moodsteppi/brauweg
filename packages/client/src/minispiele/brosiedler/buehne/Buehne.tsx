/**
 * Brosiedler-Bühne: die 3D-Welt des Aufbauspiels als eine React-Komponente.
 *
 * Eingang ist allein `WeltDaten` (siehe `welt.ts`) plus Tageszeit, Wetter und
 * Qualität. Die Bühne liest Gebäude, Schiffe und Leute in jedem Bild neu und
 * baut Gelände, Splat und Bäume nur, wenn `welt.version` hochzählt. Gesten
 * (1 Finger schiebt, 2 Finger zoomen/drehen, Maus, WASD/QE) bewegt sie
 * selbst; nach außen meldet sie nur Tippen, Ziehen und Zeiger.
 *
 * Fallen aus CLAUDE.md: Nach dem Aufbau ein `resize` feuern, Texturen über
 * `TextureLoader` in Effekten, nie `clone()` je Instanz.
 */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import { Gebaeude } from './gebaeude';
import { hoeheAn, hoechsteHoehe, hoehenAbgleich, strahlAufGelaende } from './gelaende';
import { Gesten, type Gestenfolge } from './gesten';
import { Himmel } from './himmel';
import { FOV, Kamerafuehrung, type Blick } from './kamera';
import { Leben } from './leben';
import { Markierung } from './markierung';
import { Nachbearbeitung } from './nachbearbeitung';
import { Schiffe } from './schiffe';
import { Stadtdeko } from './stadtdeko';
import { erzeugeGemeinsam, type Gemeinsam } from './shader';
import { Boden } from './boden';
import type { Bild, Teil } from './typen';
import { Vegetation } from './vegetation';
import { Warenzeichen } from './warenzeichen';
import { Wasser } from './wasser';
import { Wetterlage } from './wetter';
import type { Auswahl, Bauvorschau, Feldmarkierung, Qualitaet, Reichweite, StrassenVorschau, WeltDaten, Wetter } from './welt';

export type QualitaetWahl = Qualitaet | 'auto';

export interface Tippen {
  /** Feld unter dem Finger. */
  x: number;
  y: number;
  /** Gebäude auf diesem Feld, sonst null. */
  gebaeude: number | null;
  maus: boolean;
}

export interface BuehnenHandle {
  /** Kamera weich zu einem Weltpunkt (Feldkoordinaten, stetig) fliegen lassen. */
  fliegeZu(x: number, z: number, abstand?: number): void;
  /** Feld unter einem Bildschirmpunkt (clientX/Y), oder null über dem Himmel. */
  feldUnter(cx: number, cy: number): [number, number] | null;
  /** Gebäude (per Strahl auf die Hüllquader) und Feld unter einem Bildschirmpunkt. */
  treffer(cx: number, cy: number): { feld: [number, number] | null; gebaeude: number | null };
  blick(): Blick;
}

export interface BuehnenProps {
  welt: WeltDaten;
  /** 0..1, 0 = Mitternacht, 0,5 = Mittag. */
  tageszeit: number;
  wetter: Wetter;
  qualitaet: QualitaetWahl;
  /** fps, Draw Calls und Dreiecke oben links. */
  messanzeige?: boolean;
  auswahl?: Auswahl | null;
  vorschau?: Bauvorschau | null;
  /** 1 Finger zieht nicht die Karte, sondern meldet Felder (Straßen ziehen). */
  ziehModus?: boolean;
  /** Straße beim Ziehen: Felder halbtransparent, grün/rot. */
  strassenVorschau?: StrassenVorschau | null;
  /** Reichweitenkreis (Förster, Dienste). */
  reichweite?: Reichweite | null;
  /** Eingefärbte Felder (Einflussgebiet …). */
  feldmarkierung?: Feldmarkierung | null;
  startBlick?: Blick;
  onTippen?: (t: Tippen) => void;
  /** Maus ohne Taste über einem Feld (für den Geist am PC). */
  onZeiger?: (feld: [number, number] | null) => void;
  onZiehen?: (phase: 'start' | 'zug' | 'ende', feld: [number, number]) => void;
  /**
   * Der laufende Zug ist verworfen (zweiter Finger, vom System abgebrochener Touch):
   * Vorschau weg, nichts bauen. Danach kommt für diesen Zug kein 'ende' mehr.
   * Eigenes Ereignis statt einer vierten Phase, damit Aufrufer, die jede andere
   * Phase als 'zug' behandeln, nicht versehentlich eine Vorschau stehen lassen.
   */
  onZiehAbbruch?: () => void;
  /** Meldet die tatsächlich gewählte Stufe (bei „auto“ nach der Messung). */
  onQualitaet?: (q: Qualitaet) => void;
  className?: string;
}

interface Messwerte {
  fps: number;
  aufrufe: number;
  dreiecke: number;
  ms: number;
  /** Nur in der Entwicklung: Zusatzwerte zum Nachmessen (data-Attribut). */
  diagnose?: Record<string, unknown>;
}

const DPR: Record<Qualitaet, number> = { hoch: 2, mittel: 1.5, niedrig: 1 };
/** So weit (Welteinheiten) reicht die Sichtprüfung über den Bildrand hinaus — für Schattenwerfer. */
const SCHATTEN_RAND = 6;

/** Gebäude auf einem Feld. */
function gebaeudeAuf(w: WeltDaten, x: number, y: number): number | null {
  for (const g of w.gebaeude) if (x >= g.x && x < g.x + g.groesse && y >= g.y && y < g.y + g.groesse) return g.id;
  return null;
}

export const Brosiedlerbuehne = forwardRef<BuehnenHandle, BuehnenProps>(function Brosiedlerbuehne(props, ref) {
  const { welt, qualitaet, messanzeige = false } = props;
  const flaeche = useRef<HTMLDivElement>(null);
  const fuehrung = useRef<Kamerafuehrung>(
    new Kamerafuehrung(props.startBlick ?? { x: welt.breite / 2, z: welt.hoehe / 2, dreh: 0.5, abstand: 40 }, welt.breite, welt.hoehe),
  );
  const kameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const [autoStufe, setAutoStufe] = useState<Qualitaet>('hoch');
  const stufe: Qualitaet = qualitaet === 'auto' ? autoStufe : qualitaet;
  const [anzeige, setAnzeige] = useState<Messwerte>({ fps: 0, aufrufe: 0, dreiecke: 0, ms: 0 });
  const messung = useRef<Messwerte>({ fps: 0, aufrufe: 0, dreiecke: 0, ms: 0 });
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    fuehrung.current.breite = welt.breite;
    fuehrung.current.hoehe = welt.hoehe;
  }, [welt.breite, welt.hoehe]);

  // CLAUDE.md: Nach dem Aufbau einmal `resize` feuern, sonst bleibt die Leinwand beim ersten Öffnen leer.
  useEffect(() => {
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!messanzeige) return;
    const uhr = window.setInterval(() => setAnzeige({ ...messung.current }), 500);
    return () => window.clearInterval(uhr);
  }, [messanzeige]);

  // Automatische Qualität: nach dem Anlaufen fortlaufend messen. Bei Einbruch sofort eine Stufe
  // herunter, hinauf erst nach langer guter Strecke (Hysterese). Vorher endete die Messung nach dem
  // ersten guten Fenster, und spätere Einbrüche (Regen, volle Stadt, warmes Handy) blieben stehen.
  const autoStufeRef = useRef<Qualitaet>('hoch');
  const neueAutoMessung = () => ({ anlauf: 0, bilder: 0, zeit: 0, lang: 0, gute: 0, rueckfaelle: 0, hochgestuft: false });
  const autoMessung = useRef(neueAutoMessung());
  const meldeBild = useCallback(
    (dt: number) => {
      if (qualitaet !== 'auto') return;
      const a = autoMessung.current;
      // Im Hintergrund zählt nichts (siehe `visibilitychange` unten).
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      // Anlaufen (Shader übersetzen, Kacheln bauen) nicht mitzählen: erst nach 3 s ruhigem Lauf.
      if (a.anlauf < 3) {
        a.anlauf = dt > 0.25 ? 0 : a.anlauf + dt;
        return;
      }
      // Hänger zählen mit — gerade sie sieht man. Gedeckelt nur gegen Debugger-Pausen.
      a.bilder++;
      a.zeit += Math.min(dt, 2);
      if (dt > 0.25) a.lang++;
      if (a.zeit < 3) return;
      const fps = a.bilder / a.zeit;
      const lang = a.lang;
      const bilder = a.bilder;
      a.bilder = 0;
      a.zeit = 0;
      a.lang = 0;
      // Gedrosselt statt langsam: Eine versteckte Vorschau oder ein Fenster ohne Fokus bekommt
      // requestAnimationFrame nur noch selten, obwohl `visibilityState` „visible“ meldet. So fiel
      // die Stufe beim Anspielen in der versteckten Vorschau auf „niedrig“, und es standen nur noch
      // Ersatzhäuser da. Langsame Fenster ohne Fokus und Fenster, in denen ein Drittel der Bilder
      // über 250 ms lag, regeln darum nicht herunter (echte Hänger dieser Länge kommen in Serie
      // nur bei gedrosseltem Takt vor). Hinaufregeln bleibt erlaubt.
      const ohneFokus = typeof document !== 'undefined' && typeof document.hasFocus === 'function' && !document.hasFocus();
      const gedrosselt = lang * 3 >= bilder || (ohneFokus && fps < 46);
      if (gedrosselt) {
        a.gute = 0;
        return;
      }
      // Messzustand hier ändern, nicht im State-Updater: Der muss rein bleiben (StrictMode ruft ihn doppelt).
      const s = autoStufeRef.current;
      let neu = s;
      if (fps < 46) {
        a.gute = 0;
        if (s !== 'niedrig') {
          neu = s === 'hoch' ? 'mittel' : 'niedrig';
          if (a.hochgestuft) a.rueckfaelle++;
          a.hochgestuft = false;
        }
      } else if (fps >= 58 && s !== 'hoch') {
        // Nach jedem Rückfall doppelt so lange warten, damit die Stufe nicht hin- und herspringt.
        if (++a.gute >= 4 * 2 ** Math.min(a.rueckfaelle, 4)) {
          neu = s === 'niedrig' ? 'mittel' : 'hoch';
          a.gute = 0;
          a.hochgestuft = true;
        }
      } else a.gute = 0;
      if (neu !== s) {
        autoStufeRef.current = neu;
        a.anlauf = 0;
        setAutoStufe(neu);
      }
    },
    [qualitaet],
  );
  useEffect(() => {
    autoMessung.current = neueAutoMessung();
  }, [qualitaet]);
  useEffect(() => {
    // Zurück aus dem Hintergrund: Das erste Bild trägt die ganze Pause als dt — neu anlaufen lassen.
    const sicht = () => {
      const a = autoMessung.current;
      a.anlauf = 0;
      a.bilder = 0;
      a.zeit = 0;
    };
    document.addEventListener('visibilitychange', sicht);
    return () => document.removeEventListener('visibilitychange', sicht);
  }, []);
  useEffect(() => {
    props.onQualitaet?.(stufe);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stufe]);

  // --- Auswahl per Strahl ---------------------------------------------------
  /** Höchste Eckhöhe je Kartenstand: Oberkante der Weltbox für den Strahl, nicht bei jedem Zeigerereignis neu. */
  const obenCache = useRef<{ welt: WeltDaten | null; version: number; oben: number }>({ welt: null, version: -1, oben: 0 });
  const oben = useCallback((): number => {
    const c = obenCache.current;
    if (c.welt !== welt || c.version !== welt.version) {
      c.welt = welt;
      c.version = welt.version;
      c.oben = hoechsteHoehe(welt);
    }
    return c.oben;
  }, [welt]);

  const feldUnter = useCallback(
    (cx: number, cy: number): [number, number] | null => {
      const kamera = kameraRef.current;
      const el = flaeche.current;
      if (!kamera || !el) return null;
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      const strahl = new THREE.Raycaster();
      strahl.setFromCamera(ndc, kamera);
      const o = strahl.ray.origin;
      const d = strahl.ray.direction;
      const p = strahlAufGelaende(welt, [o.x, o.y, o.z], [d.x, d.y, d.z], undefined, oben());
      if (!p) return null;
      const fx = Math.floor(p[0]);
      const fy = Math.floor(p[2]);
      if (fx < 0 || fy < 0 || fx >= welt.breite || fy >= welt.hoehe) return null;
      return [fx, fy];
    },
    [welt, oben],
  );

  const gebaeudeHuelle = useRef<((id: number) => THREE.Box3 | null) | null>(null);

  /**
   * Was liegt unter dem Finger? Erst die Gebäude (Hüllquader je Gebäude,
   * so wie es gerade gezeichnet wird), dann das Gelände. Wer aufs Dach tippt,
   * trifft das Haus und nicht das Feld dahinter.
   */
  const treffer = useCallback(
    (cx: number, cy: number): { feld: [number, number] | null; gebaeude: number | null } => {
      const kamera = kameraRef.current;
      const el = flaeche.current;
      if (!kamera || !el) return { feld: null, gebaeude: null };
      const r = el.getBoundingClientRect();
      const strahl = new THREE.Raycaster();
      strahl.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), kamera);
      const o = strahl.ray.origin;
      const d = strahl.ray.direction;
      const p = strahlAufGelaende(welt, [o.x, o.y, o.z], [d.x, d.y, d.z], undefined, oben());
      const bodenT = p ? Math.hypot(p[0] - o.x, p[1] - o.y, p[2] - o.z) : Infinity;
      let bestT = bodenT;
      let bestId: number | null = null;
      const kasten = new THREE.Box3();
      const hit = new THREE.Vector3();
      const huelle = gebaeudeHuelle.current;
      for (const g of welt.gebaeude) {
        const gezeichnet = huelle?.(g.id);
        if (gezeichnet) kasten.copy(gezeichnet);
        else {
          // Nicht im letzten Bild (oder noch kein Bild): flacher Kasten über der Grundfläche.
          const y0 = hoeheAn(welt, g.x + g.groesse / 2, g.y + g.groesse / 2);
          kasten.min.set(g.x + 0.05, y0 - 0.1, g.y + 0.05);
          kasten.max.set(g.x + g.groesse - 0.05, y0 + 0.8, g.y + g.groesse - 0.05);
        }
        if (!strahl.ray.intersectBox(kasten, hit)) continue;
        const t = hit.distanceTo(o);
        if (t < bestT) {
          bestT = t;
          bestId = g.id;
        }
      }
      let feld: [number, number] | null = null;
      if (p) {
        const fx = Math.floor(p[0]);
        const fy = Math.floor(p[2]);
        if (fx >= 0 && fy >= 0 && fx < welt.breite && fy < welt.hoehe) feld = [fx, fy];
      }
      if (bestId === null && feld) bestId = gebaeudeAuf(welt, feld[0], feld[1]);
      return { feld, gebaeude: bestId };
    },
    [welt, oben],
  );

  const bodenpunkt = useCallback(
    (cx: number, cy: number): { x: number; z: number } | undefined => {
      const f = feldUnter(cx, cy);
      return f ? { x: f[0] + 0.5, z: f[1] + 0.5 } : undefined;
    },
    [feldUnter],
  );

  useImperativeHandle(
    ref,
    () => ({
      fliegeZu: (x, z, abstand) => fuehrung.current.fliegeZu(x, z, abstand),
      feldUnter,
      treffer,
      blick: () => ({ ...fuehrung.current.glatt }),
    }),
    [feldUnter, treffer],
  );

  // --- Gesten ---------------------------------------------------------------
  const gesten = useRef(new Gesten());

  /** Meldet, was die Gestenlogik entschieden hat (Zug, Abbruch, Tippen). */
  const melde = (folge: Gestenfolge, cx: number, cy: number) => {
    const p = propsRef.current;
    if (folge.zugAbbruch) p.onZiehAbbruch?.();
    if (folge.zugStart) p.onZiehen?.('start', folge.zugStart);
    if (folge.zug) p.onZiehen?.('zug', folge.zug);
    if (folge.zugEnde) p.onZiehen?.('ende', folge.zugEnde);
    if (folge.tippen) {
      const tr = treffer(cx, cy);
      // Ein getroffenes Gebäude meldet sein eigenes Feld (Mitte), nicht das Gelände dahinter.
      const geb = tr.gebaeude != null ? welt.gebaeude.find((g) => g.id === tr.gebaeude) : undefined;
      const feld: [number, number] | null = geb ? [geb.x + Math.floor((geb.groesse - 1) / 2), geb.y + Math.floor((geb.groesse - 1) / 2)] : tr.feld;
      if (feld) p.onTippen?.({ x: feld[0], y: feld[1], gebaeude: tr.gebaeude, maus: folge.tippen.maus });
    }
  };

  const beiRunter = (e: React.PointerEvent) => {
    // Wirft, wenn der Zeiger schon wieder weg ist (schnelles Tippen, Stift): Dann eben ohne Fang.
    try {
      (e.target as Element).setPointerCapture?.(e.pointerId);
    } catch {
      /* nichts */
    }
    const folge = gesten.current.runter(e.pointerId, e.clientX, e.clientY, e.pointerType === 'mouse', e.button, !!propsRef.current.ziehModus, () => feldUnter(e.clientX, e.clientY));
    melde(folge, e.clientX, e.clientY);
  };

  const beiBewegung = (e: React.PointerEvent) => {
    const ge = gesten.current;
    const hoehe = flaeche.current?.clientHeight ?? 800;
    const schritt = ge.bewege(e.pointerId, e.clientX, e.clientY, () => feldUnter(e.clientX, e.clientY));
    if (!schritt) {
      if (e.pointerType === 'mouse') propsRef.current.onZeiger?.(feldUnter(e.clientX, e.clientY));
      return;
    }
    const { vorher: z, zeiger: jetzt } = schritt;
    melde(schritt.folge, e.clientX, e.clientY);
    const dx = e.clientX - z.x;
    const dy = e.clientY - z.y;
    const f = fuehrung.current;
    if (ge.zeiger.size === 2) {
      const [a, b] = [...ge.zeiger.entries()];
      const anderer = a[0] === e.pointerId ? b[1] : a[1];
      const vorAbstand = Math.hypot(z.x - anderer.x, z.y - anderer.y);
      const nachAbstand = Math.hypot(e.clientX - anderer.x, e.clientY - anderer.y);
      const vorWinkel = Math.atan2(z.y - anderer.y, z.x - anderer.x);
      const nachWinkel = Math.atan2(e.clientY - anderer.y, e.clientX - anderer.x);
      const mitte = bodenpunkt((e.clientX + anderer.x) / 2, (e.clientY + anderer.y) / 2);
      f.zoome(vorAbstand / Math.max(1, nachAbstand), mitte);
      let dw = nachWinkel - vorWinkel;
      if (dw > Math.PI) dw -= Math.PI * 2;
      if (dw < -Math.PI) dw += Math.PI * 2;
      f.drehe(-dw);
      f.verschiebe(dx / 2, dy / 2, hoehe);
    } else if (ge.zeiger.size === 1 && !ge.zieht) {
      if (jetzt.maus && (jetzt.knopf === 2 || e.shiftKey)) f.drehe(-dx * 0.008);
      else f.verschiebe(dx, dy, hoehe);
    }
  };

  /** Nur reguläres Loslassen übernimmt einen Zug oder tippt. */
  const beiHoch = (e: React.PointerEvent) => {
    melde(
      gesten.current.hoch(e.pointerId, () => feldUnter(e.clientX, e.clientY)),
      e.clientX,
      e.clientY,
    );
  };

  /** `pointercancel` und verlorener Fang: Zug verwerfen, nichts bauen, nicht tippen. */
  const beiAbbruch = (e: React.PointerEvent) => {
    melde(gesten.current.abbruch(e.pointerId), e.clientX, e.clientY);
  };

  const beiRad = (e: React.WheelEvent) => {
    const f = Math.exp(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) * 0.0022);
    fuehrung.current.zoome(f, bodenpunkt(e.clientX, e.clientY));
  };

  useEffect(() => {
    const tasten = new Set<string>();
    const runter = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      tasten.add(e.key.toLowerCase());
    };
    const hoch = (e: KeyboardEvent) => tasten.delete(e.key.toLowerCase());
    let lauf = 0;
    let vorher = performance.now();
    const schritt = (jetzt: number) => {
      const dt = Math.min(0.05, (jetzt - vorher) / 1000);
      vorher = jetzt;
      const f = fuehrung.current;
      const s = 900 * dt;
      const h = flaeche.current?.clientHeight ?? 800;
      if (tasten.has('w') || tasten.has('arrowup')) f.verschiebe(0, s, h);
      if (tasten.has('s') || tasten.has('arrowdown')) f.verschiebe(0, -s, h);
      if (tasten.has('a') || tasten.has('arrowleft')) f.verschiebe(s, 0, h);
      if (tasten.has('d') || tasten.has('arrowright')) f.verschiebe(-s, 0, h);
      if (tasten.has('q')) f.drehe(1.6 * dt);
      if (tasten.has('e')) f.drehe(-1.6 * dt);
      if (tasten.has('+') || tasten.has('=')) f.zoome(1 - dt * 1.5);
      if (tasten.has('-')) f.zoome(1 + dt * 1.5);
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
  }, []);

  const dpr = Math.min(DPR[stufe], typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);

  return (
    <div
      ref={flaeche}
      className={props.className}
      style={{ position: 'relative', width: '100%', height: '100%', touchAction: 'none', overflow: 'hidden', background: '#9ec9e2' }}
      onPointerDown={beiRunter}
      onPointerMove={beiBewegung}
      onPointerUp={beiHoch}
      onPointerCancel={beiAbbruch}
      // Kommt auch nach jedem `pointerup` — dann ist der Zeiger schon weg, und es passiert nichts.
      onLostPointerCapture={beiAbbruch}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && !gesten.current.zeiger.size) propsRef.current.onZeiger?.(null);
      }}
      onWheel={beiRad}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas
        shadows="percentage"
        dpr={dpr}
        camera={{ fov: FOV, near: 0.3, far: 1600, position: [128, 40, 160] }}
        gl={{ antialias: stufe === 'niedrig', powerPreference: 'high-performance', stencil: false }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NeutralToneMapping;
          gl.toneMappingExposure = 1.0;
          gl.info.autoReset = false;
        }}
      >
        <Szene
          welt={welt}
          stufe={stufe}
          propsRef={propsRef}
          fuehrung={fuehrung}
          kameraRef={kameraRef}
          messung={messung}
          meldeBild={meldeBild}
          gebaeudeHuelle={gebaeudeHuelle}
        />
      </Canvas>
      {messanzeige && (
        <div
          style={{
            position: 'absolute',
            left: 8,
            top: 8,
            padding: '3px 8px',
            borderRadius: 8,
            background: 'rgba(20,16,12,0.62)',
            color: '#f4ead6',
            font: '600 11px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          {anzeige.fps} fps · {anzeige.ms.toFixed(1)} ms · {anzeige.aufrufe} DC · {Math.round(anzeige.dreiecke / 1000)}k △ · {stufe}
          {qualitaet === 'auto' ? ' (auto)' : ''}
          {import.meta.env.DEV && <span hidden data-brosiedler-diagnose={JSON.stringify({ ...anzeige, stufe })} />}
        </div>
      )}
    </div>
  );
});

// ---------------------------------------------------------------------------
// Szene (in der Leinwand)
// ---------------------------------------------------------------------------

interface Teile {
  g: Gemeinsam;
  himmel: Himmel;
  boden: Boden;
  wasser: Wasser;
  vegetation: Vegetation;
  gebaeude: Gebaeude;
  stadtdeko: Stadtdeko;
  leben: Leben;
  schiffe: Schiffe;
  wetter: Wetterlage;
  markierung: Markierung;
  warenzeichen: Warenzeichen;
  alle: Teil[];
}

function Szene({
  welt,
  stufe,
  propsRef,
  fuehrung,
  kameraRef,
  messung,
  meldeBild,
  gebaeudeHuelle,
}: {
  gebaeudeHuelle: React.MutableRefObject<((id: number) => THREE.Box3 | null) | null>;
  welt: WeltDaten;
  stufe: Qualitaet;
  propsRef: React.MutableRefObject<BuehnenProps>;
  fuehrung: React.MutableRefObject<Kamerafuehrung>;
  kameraRef: React.MutableRefObject<THREE.PerspectiveCamera | null>;
  messung: React.MutableRefObject<Messwerte>;
  meldeBild: (dt: number) => void;
}): null {
  const { gl, scene, camera, size, viewport } = useThree();
  const teile = useRef<Teile | null>(null);
  const post = useRef<Nachbearbeitung | null>(null);
  const uhr = useRef({ zeit: 0, bilder: 0, summe: 0, msSumme: 0 });
  const frustum = useRef(new THREE.Frustum());
  const karte = useRef({ version: -1, hoehen: new Float32Array(0) });
  const ziel = useRef(new THREE.Vector3());
  const pm = useRef(new THREE.Matrix4());
  /** Zählt hoch, wenn sich die Kartengröße im selben Weltobjekt ändert: Dann baut der Effekt alles neu. */
  const [neubau, setNeubau] = useState(0);

  // Teile einmal je Welt aufbauen (im Effekt, damit StrictMode sauber abbaut).
  useEffect(() => {
    const g = erzeugeGemeinsam();
    const himmel = new Himmel(g);
    // Ein Neuaufbau bei gleicher Stufe löst den Qualitätseffekt unten nicht aus: Stufe gleich mitgeben.
    himmel.setzeQualitaet(stufe);
    const boden = new Boden(welt, g, stufe);
    const wasser = new Wasser(welt, g);
    const vegetation = new Vegetation(welt, g);
    const gebaeude = new Gebaeude(g);
    const stadtdeko = new Stadtdeko(g);
    const leben = new Leben(g);
    const schiffe = new Schiffe(g);
    const wetter = new Wetterlage(g);
    const markierung = new Markierung(g);
    // Nach den Gebäuden: Das Schild sitzt auf dem Hüllquader, den `gebaeude` im selben Bild gerechnet hat.
    const warenzeichen = new Warenzeichen(g);
    warenzeichen.huelle = (id) => gebaeude.huelle(id);
    const alle: Teil[] = [himmel, boden, wasser, vegetation, gebaeude, stadtdeko, warenzeichen, leben, schiffe, wetter, markierung];
    for (const t of alle) scene.add(t.objekt);
    scene.fog = himmel.nebel;
    scene.background = null;
    markierung.modellFuer = (art) => gebaeude.modellFuer(art);
    gebaeudeHuelle.current = (id) => gebaeude.huelle(id);
    // Höhenabgleich auf den Stand dieser Welt setzen, aus dem die Teile eben gebaut wurden. Blieb die
    // Kopie der vorigen Welt stehen (gleiche Version, gleiche Größe), übersah der Vergleich Änderungen.
    karte.current = { version: welt.version, hoehen: welt.hoehen.slice() };
    if (welt.aenderungen !== undefined) welt.aenderungen = [];
    teile.current = { g, himmel, boden, wasser, vegetation, gebaeude, stadtdeko, leben, schiffe, wetter, markierung, warenzeichen, alle };
    // Zum Nachmessen in der Entwicklung (Konsole): window.__brosiedlerBuehne
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__brosiedlerBuehne = { teile: teile.current, gl, scene, camera, fuehrung: fuehrung.current };
    return () => {
      for (const t of alle) {
        scene.remove(t.objekt);
        t.entsorge();
      }
      scene.fog = null;
      teile.current = null;
      gebaeudeHuelle.current = null;
    };
    // Die Stufe wird unten nachgezogen; neu aufbauen nur bei neuer Welt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [welt, scene, neubau]);

  // Qualität: Schatten, Beulen, Nachbearbeitung.
  useEffect(() => {
    const t = teile.current;
    if (t) {
      t.himmel.setzeQualitaet(stufe);
      t.boden.setzeQualitaet(stufe);
    }
    gl.shadowMap.enabled = stufe !== 'niedrig';
    post.current?.entsorge();
    post.current = stufe === 'niedrig' ? null : new Nachbearbeitung(gl, scene, camera, stufe);
    post.current?.groesse(size.width, size.height, viewport.dpr);
    return () => {
      post.current?.entsorge();
      post.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stufe, gl, scene, camera]);

  useEffect(() => {
    post.current?.groesse(size.width, size.height, viewport.dpr);
  }, [size.width, size.height, viewport.dpr]);

  useFrame((_, rohDt) => {
    const t = teile.current;
    if (!t) return;
    const anfang = performance.now();
    const dt = Math.min(0.1, rohDt);
    const p = propsRef.current;
    const w = p.welt;
    const kamera = camera as THREE.PerspectiveCamera;
    kameraRef.current = kamera;
    uhr.current.zeit += dt;
    t.g.uZeit.value = uhr.current.zeit;

    // Karte geändert? Dann nur die betroffenen Teile neu (siehe WeltDaten.aenderungen).
    if (w.version !== karte.current.version) {
      const k = karte.current;
      k.version = w.version;
      if (k.hoehen.length !== w.hoehen.length) {
        // Andere Kartengröße im selben Weltobjekt: Alle Teile neu aufbauen (Wassergitter, Kacheln,
        // Weltgröße im Shader hängen an den Maßen); der Aufbau setzt auch den Abgleich neu. Vorher
        // wurde hier nur die Kopie getauscht, und die Teile blieben auf der alten Karte stehen.
        fuehrung.current.breite = w.breite;
        fuehrung.current.hoehe = w.hoehe;
        setNeubau((n) => n + 1);
      } else {
        const liste = Array.isArray(w.aenderungen) ? w.aenderungen : null;
        // Auch ein abgeholtes „alles neu“ (null) zurücksetzen: Sonst bliebe es stehen, und
        // jede spätere Änderung baute wieder die ganze Karte.
        if (w.aenderungen !== undefined) w.aenderungen = [];
        const hoehen = hoehenAbgleich(w, k.hoehen, liste);
        if (!liste || liste.length) for (const teil of t.alle) teil.karteGeaendert?.(w, liste, hoehen);
      }
    }

    fuehrung.current.anwenden(kamera, dt, (x, z) => hoeheAn(w, x, z));
    pm.current.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse);
    frustum.current.setFromProjectionMatrix(pm.current);
    // Leicht weiten (siehe `Bild.frustum`): Was knapp außerhalb steht, wirft seinen Schatten ins Bild.
    // Ohne den Rand fielen Gebäude und Bäume am Bildrand aus dem Instanzpuffer und ihr Schatten mit.
    for (const ebene of frustum.current.planes) ebene.constant += SCHATTEN_RAND;
    const gl0 = fuehrung.current.glatt;
    const bild: Bild = {
      zeit: uhr.current.zeit,
      dt,
      kamera,
      frustum: frustum.current,
      kameraPos: kamera.position,
      ziel: ziel.current.set(gl0.x, fuehrung.current.bodenHoehe, gl0.z),
      abstand: gl0.abstand,
      qualitaet: stufe,
      welt: w,
    };
    t.himmel.tageszeit = p.tageszeit;
    t.himmel.wetter = p.wetter;
    t.markierung.setze(p.auswahl ?? null, p.vorschau ?? null, p.strassenVorschau ?? null, p.reichweite ?? null, p.feldmarkierung ?? null);
    // Bäume auf der Stellfläche der Bauvorschau verschwinden, damit Modell und Fläche lesbar bleiben.
    t.vegetation.ausblenden(p.vorschau ?? null);
    for (const teil of t.alle) teil.aktualisiere(bild);
    const trueb = Math.max(t.himmel.regen * 0.75, t.himmel.nebelStaerke * 0.55);
    t.wasser.setzeLicht(t.himmel.licht, 0.5 + t.himmel.regen * 0.35);
    t.gebaeude.setzeRauchLicht(t.himmel.licht);
    t.wetter.setze(t.himmel.regen, t.himmel.nebelStaerke);
    t.g.uWind.value.set(0.9 + t.himmel.regen * 0.8, 0.35 + t.himmel.regen * 0.3);

    gl.info.reset();
    if (post.current) {
      // Tilt-Shift nur nah spürbar (Modell auf dem Tisch), in der normalen Spielhöhe kaum noch: Die
      // ganze sichtbare Stadt soll scharf bleiben. Vorher lag er bei Abstand 35 noch bei 0,9.
      const tilt = 0.2 + 0.6 * THREE.MathUtils.clamp((30 - gl0.abstand) / 22, 0, 1);
      post.current.stimmung(t.g.uNacht.value, trueb, tilt);
      post.current.zeichne(dt);
    } else {
      gl.render(scene, kamera);
    }

    const m = messung.current;
    const u = uhr.current;
    u.bilder++;
    u.summe += rohDt;
    u.msSumme += performance.now() - anfang;
    if (u.summe >= 0.5) {
      m.fps = Math.round(u.bilder / u.summe);
      m.ms = u.msSumme / u.bilder;
      u.bilder = 0;
      u.summe = 0;
      u.msSumme = 0;
    }
    m.aufrufe = gl.info.render.calls;
    m.dreiecke = gl.info.render.triangles;
    if (import.meta.env.DEV && u.bilder === 0) {
      const s = t.himmel.sonne;
      m.diagnose = {
        schatten: { an: gl.shadowMap.enabled, wirft: s.castShadow, karte: !!s.shadow.map, groesse: s.shadow.mapSize.x, halb: s.shadow.camera.right },
        sonne: [s.position.x - s.target.position.x, s.position.y - s.target.position.y, s.position.z - s.target.position.z].map((v) => Math.round(v)),
        licht: [Math.round(s.intensity * 100) / 100, Math.round(t.himmel.hemi.intensity * 100) / 100],
        kamera: [kamera.position.x, kamera.position.y, kamera.position.z].map((v) => Math.round(v * 10) / 10),
        blick: { ...fuehrung.current.glatt },
        stufen: t.gebaeude.stufenZahlen(),
        objekte: t.alle.map((x) => {
          let n = 0;
          let d = 0;
          x.objekt.traverse((o) => {
            const im = o as THREE.InstancedMesh;
            if (o.visible && im.isInstancedMesh) {
              n++;
              const pos = im.geometry.index ? im.geometry.index.count / 3 : im.geometry.getAttribute('position').count / 3;
              d += pos * im.count;
            }
          });
          return `${x.objekt.name}:${n}/${Math.round(d / 1000)}k`;
        }),
      };
    }
    meldeBild(rohDt);
  }, 1);

  return null;
}
