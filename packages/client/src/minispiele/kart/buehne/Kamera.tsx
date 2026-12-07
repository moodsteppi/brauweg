/**
 * Kamera und Takt der Kart-Bühne.
 *
 * Die Kamera hängt hinter dem eigenen Kart (Robin, 06.12.2026: nur von
 * hinten) und folgt jetzt auch der Höhe — Wendel, Wehrgang, Gleitflug.
 * Recherche (06.12.): am Handy lieber etwas höher und weiter weg und kaum
 * mitschwenken, sonst verliert man die Orientierung.
 */

import { MASS } from './abend';
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { type PerspectiveCamera, Vector3 } from 'three';

import { stufe, winkelDiff } from '../physik';
import { lageAuf, randVon } from '../strecke';
import { type Rennen, rennenSchritt } from '../rennen';
import { type Anzeigestand, type Steuerung, TAKT } from './gemeinsam';
import { kameraStoss } from './Effekte';
import { type Anzeigeort, anzeigeOrt } from './Karts';

const NAH = import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('nah');
const VORNE = new Vector3();
const KAMERA_ZIEL = new Vector3();
const BLICK = new Vector3();

export function Kamera({
  rennen,
  laeuft,
  fahrer,
  kamera: eigene,
}: {
  rennen: React.RefObject<Rennen>;
  laeuft: boolean;
  /** Geteilter Bildschirm: welchem Fahrer diese Kamera folgt (sonst dem eigenen Kart). */
  fahrer?: number;
  /** Geteilter Bildschirm: eigene Kamera je Ausschnitt statt der Standardkamera. */
  kamera?: PerspectiveCamera;
}): null {
  const standard = useThree((s) => s.camera) as PerspectiveCamera;
  const kamera = eigene ?? standard;
  const groesse = useThree((s) => s.size);
  const blick = useRef<Vector3 | null>(null);
  const ort = useMemo<Anzeigeort>(() => ({ x: 0, y: 0, z: 0, rich: 0, rettung: -1 }), []);
  /** Gleitflug-Anteil 0–1, weich — die Kamera fährt beim Öffnen des Schirms zurück. */
  const flug = useRef(0);
  /** Abtastung, an der die Kamera zuletzt lag — Hinweis für die Suche im nächsten Bild. */
  const hinweis = useRef(-1);
  const warZurueck = useRef(false);
  useFrame(({ clock }, dtRoh) => {
    const dt = Math.min(dtRoh, 0.05);
    const f = rennen.current.fahrer[fahrer ?? rennen.current.ich]!;
    const k = f.kart;
    anzeigeOrt(k, ort);
    if (!laeuft && rennen.current.zeit < 0) {
      // Vor dem Start kreist die Kamera um das eigene Kart wie in einer Garage. Der Blick zielt unter
      // das Kart, damit es in der oberen Hälfte steht — unten liegt das Startblatt.
      const w = clock.elapsedTime * 0.35;
      if (NAH) {
        // Nur in der Entwicklung (`?nah`): dicht an den Fahrer, um Skin-Teile zu prüfen.
        kamera.position.set(k.x + Math.cos(w) * 3, k.y + 2.1, k.z + Math.sin(w) * 3);
        kamera.lookAt(k.x - 0.2, k.y + 1.5, k.z);
      } else {
        kamera.position.set(k.x + Math.cos(w) * 7, k.y + 2.8, k.z + Math.sin(w) * 7);
        kamera.lookAt(k.x, k.y - 1.2, k.z);
      }
      blick.current = null;
      return;
    }
    // Hochformat: weiter Blickwinkel, sonst sieht man am Handy nur einen Streifen Strecke.
    const hoch = eigene ? eigene.aspect < 1 : groesse.height > groesse.width;
    const grund = hoch ? 78 : 60;
    const fov = grund + (k.boost > 0 ? 9 : 0);
    if (Math.abs(kamera.fov - fov) > 0.05) {
      kamera.fov += (fov - kamera.fov) * Math.min(1, dt * 4);
      kamera.updateProjectionMatrix();
    }
    flug.current += ((k.gleiter || ort.rettung >= 0 ? 1 : 0) - flug.current) * Math.min(1, dt * 2.5);
    // Die Kamera folgt der Fahrt und nur zu einem Viertel der Nase: Im Drift zeigt die Nase in die Kurve,
    // und eine Kamera, die mitschwenkt, nimmt einem am Handy die Orientierung.
    const sicht = ort.rettung >= 0 ? ort.rich : k.fahrt + winkelDiff(k.rich, k.fahrt) * 0.25;
    // Zurückblicken: Die Kamera springt vor das Kart und schaut nach hinten — gespiegelt, wie ein Blick
    // über die Schulter. Gleiten würde sie quer durchs Kart schwenken, darum ohne Übergang (unten `springt`).
    const zurueck = f.blickZurueck && ort.rettung < 0;
    const springt = zurueck !== warZurueck.current;
    warZurueck.current = zurueck;
    VORNE.set(Math.cos(sicht), 0, Math.sin(sicht));
    if (zurueck) VORNE.multiplyScalar(-1);
    const abstand = (hoch ? 7.4 : 7.8) * MASS + flug.current * 3.5;
    // Im Flug über den Schirm hinweg (Schirmkante bei +2,9).
    const ueber = 3.4 * MASS + flug.current * 3.2;
    KAMERA_ZIEL.set(ort.x - VORNE.x * abstand, ort.y + ueber, ort.z - VORNE.z * abstand);
    // Auf einer Abkürzung (Nebenweg) nicht: Dort zöge die Hauptstrecke die Kamera quer über die Wiese zu sich.
    korridor(rennen.current.strecke, KAMERA_ZIEL, ort.y, hinweis, flug.current > 0.05 || k.luft || k.neben >= 0);
    // Im Gleitflug ein Stück nach unten blicken: Man soll sehen, wo man landet.
    BLICK.set(ort.x + VORNE.x * 5 * MASS, ort.y + 1.1 * MASS - flug.current * 1.6, ort.z + VORNE.z * 5 * MASS);
    if (!blick.current || springt) {
      kamera.position.copy(KAMERA_ZIEL);
      blick.current = BLICK.clone();
    }
    const zug = 1 - Math.exp(-dt * 7);
    kamera.position.lerp(KAMERA_ZIEL, zug);
    blick.current.lerp(BLICK, 1 - Math.exp(-dt * 10));
    kamera.lookAt(blick.current);
    // Kamerastoß (Landen, Treffer): kurz um Blick- und Querachse zittern, nicht verschieben —
    // ein Versatz ließe das eigene Kart im Bild springen.
    const st = kameraStoss.staerke;
    if (st > 0.002) {
      const z = clock.elapsedTime;
      kamera.rotateZ(Math.sin(z * 53) * 0.022 * st);
      kamera.rotateX(Math.sin(z * 41 + 1.3) * 0.018 * st);
      kameraStoss.staerke = st * Math.exp(-dt * 7);
    }
  });
  return null;
}

export function Takt({
  rennen,
  steuerung,
  onStand,
  laeuft,
}: {
  rennen: React.RefObject<Rennen>;
  steuerung: React.RefObject<Steuerung>;
  onStand: (s: Anzeigestand) => void;
  laeuft: boolean;
}): null {
  const rest = useRef(0);
  const meldung = useRef(0);
  useFrame((_, dt) => {
    // Vor dem Start (Startblatt) steht alles; die Bühne zeigt nur die Aufstellung.
    if (!laeuft) return;
    rest.current += Math.min(dt, 0.1);
    let n = 0;
    while (rest.current >= TAKT && n < 6) {
      const st = steuerung.current;
      rennenSchritt(rennen.current, { lenken: st.lenken, drift: st.drift, bremse: st.bremse, zurueck: st.zurueck }, st.zuenden, TAKT);
      st.zuenden = false;
      // Geteilter Bildschirm: Jeder Item-Druck gilt genau einen Takt, wie `st.zuenden` oben.
      for (const h of rennen.current.eingaben ?? []) if (h) h.zuenden = false;
      rest.current -= TAKT;
      n += 1;
    }
    if (n === 6) rest.current = 0;
    meldung.current += dt;
    if (meldung.current > 0.12) {
      meldung.current = 0;
      const ich = rennen.current.fahrer[rennen.current.ich]!;
      const k = ich.kart;
      onStand({
        zeit: rennen.current.zeit,
        tempo: k.tempo,
        boost: k.boost > 0,
        driftStufe: k.drift !== 0 ? stufe(k.ladung) : -1,
        ansage: ich.ansageUhr > 0 ? ich.ansage : '',
      });
    }
  });
  return null;
}

/**
 * Hält die Kamera zwischen den Wänden (Robin, 07.12.2026: in Knicken der Gasse, am Wehrgang und in
 * der Thronhalle hing sie in Hauswänden, Türmen und Säulen). Sie hängt starr 7,8 hinter dem Kart;
 * in einer Kurve liegt dieser Punkt außerhalb der Fahrbahn — dort, wo die Häuser stehen. Liegt er
 * in einem Abschnitt mit Wand zu weit außen, rückt er quer zurück in den Korridor. Offene Abschnitte
 * (Wiese, Luft, Regenbogen) bleiben frei: Dort verdeckt nichts, und das Mitschieben würde die Sicht
 * auf den Abgrund nehmen.
 */
function korridor(strecke: Rennen['strecke'], ziel: Vector3, boden: number, hinweis: React.RefObject<number>, frei: boolean): void {
  if (frei) {
    hinweis.current = -1;
    return;
  }
  const l = lageAuf(strecke, ziel.x, ziel.z, hinweis.current, boden);
  hinweis.current = l.index;
  const rand = randVon(l.art);
  if (rand.faellt || rand.wand > 3) return;
  // Bis 0,8 vor die Wand (Gasse 1,2 → halb + 0,4; Mauer 0,35 → halb − 0,45).
  const grenze = l.halb + rand.wand - 0.8;
  const zuviel = Math.abs(l.quer) - grenze;
  if (zuviel <= 0) return;
  // Rechts = Normale (−tz, tx), wie in lageAusProbe.
  const zurueck = -Math.sign(l.quer) * zuviel;
  ziel.x += -l.tz * zurueck;
  ziel.z += l.tx * zurueck;
}
