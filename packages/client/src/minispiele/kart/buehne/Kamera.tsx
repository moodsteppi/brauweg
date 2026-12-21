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
import { type Abschnittsart, lageAuf, ortAufWeg, randVon, type Strecke } from '../strecke';
import { type Rennen, rennenSchritt } from '../rennen';
import { hupen } from '../hupe';
import { type Anzeigestand, type Steuerung, TAKT } from './gemeinsam';
import { kameraStoss } from './Effekte';
import { type Anzeigeort, anzeigeOrt } from './Karts';

/**
 * Start-Kameraflug (Robin, 07.12.2026, nach Mario Kart: vor dem Rennen fliegt die Kamera über die Strecke, unten
 * stehen Cup und Streckenname). Drei Einstellungen mit harten Schnitten: Überblick, Tiefflug an einem offenen
 * Stück entlang, Anfahrt auf die Startaufstellung, die in die Garagenkamera übergeht. So lange in Sekunden.
 */
export const START_FLUG = 8.5;
const SCHNITT_A = 3.2;
const SCHNITT_B = 6.2;
/** Wo der Tiefflug nicht hin darf: unter Dächer und in Hallen, die Kamera säße in der Decke. */
const ZU: ReadonlySet<Abschnittsart> = new Set<Abschnittsart>(['tunnel', 'scheune', 'burg', 'kanone', 'luecke', 'gleiter']);

interface Flugrahmen {
  mx: number;
  my: number;
  mz: number;
  /** Höchster Punkt der Fahrbahn: Der Überblick fliegt darüber (im Bergwerk verdeckte sonst ein Fels alles). */
  oben: number;
  /** Abstand der Überblickskamera von der Mitte. */
  weit: number;
  /** Erster Blickwinkel des Überblicks: von der Seite gegenüber dem Start, damit die Aufstellung im Bild liegt. */
  winkel: number;
  /** Beginn des Tiefflugs (Weg). */
  tief: number;
}

function flugrahmen(strecke: Strecke): Flugrahmen {
  const p = strecke.proben;
  let mx = 0;
  let my = 0;
  let mz = 0;
  for (const q of p) {
    mx += q.x;
    my += q.y;
    mz += q.z;
  }
  mx /= p.length;
  my /= p.length;
  mz /= p.length;
  let r = 0;
  let oben = -Infinity;
  for (const q of p) {
    r = Math.max(r, Math.hypot(q.x - mx, q.z - mz));
    oben = Math.max(oben, q.y);
  }
  const start = p[0]!;
  // Tiefflug: ab einem Drittel der Strecke das erste offene Stück von 80 m.
  const schritt = p.length > 1 ? Math.max(1e-3, p[1]!.s - p[0]!.s) : 1;
  const fenster = Math.ceil(80 / schritt);
  let tief = strecke.laenge * 0.3;
  for (let i = Math.floor(p.length * 0.3); i < p.length - fenster; i += 1) {
    let frei = true;
    for (let j = i; j < i + fenster && frei; j += 1) if (ZU.has(p[j]!.art)) frei = false;
    if (frei) {
      tief = p[i]!.s;
      break;
    }
  }
  // Nicht weiter als der Dunst erlaubt (Landluft bis ~760, Nacht bis 400): sonst sieht man Nebel statt Strecke.
  return { mx, my, mz, oben, weit: Math.min(230, Math.max(90, r * 0.8)), winkel: Math.atan2(start.z - mz, start.x - mx) + Math.PI * 0.75, tief };
}

const FLUG_A = new Vector3();
const FLUG_B = new Vector3();
const FLUG_C = new Vector3();
const FLUG_D = new Vector3();
const glatt = (p: number): number => p * p * (3 - 2 * p);

/** Die Kamera im Start-Kameraflug zur Zeit `t` (Sekunden ab Beginn). `ende` = Garagenkamera, in die er mündet. */
function startflug(kamera: PerspectiveCamera, strecke: Strecke, rahmen: Flugrahmen, t: number, endePos: Vector3, endeBlick: Vector3): void {
  if (t < SCHNITT_A) {
    // Überblick: hoch über der Strecke, langsam herum.
    const w = rahmen.winkel + (t / SCHNITT_A) * 0.55;
    // Steil von oben statt flach von der Seite: Im Bergwerk stand sonst ein Fels zwischen Kamera und Strecke.
    kamera.position.set(rahmen.mx + Math.cos(w) * rahmen.weit * 0.6, Math.max(rahmen.my + rahmen.weit * 0.55, rahmen.oben + 60), rahmen.mz + Math.sin(w) * rahmen.weit * 0.6);
    kamera.lookAt(rahmen.mx, rahmen.my, rahmen.mz);
    return;
  }
  if (t < SCHNITT_B) {
    // Tiefflug: über der Fahrbahnmitte mitfliegen und nach vorn schauen, wie ein Kart, das voraus ist. Seitlich
    // versetzt (erster Versuch) stand die Kamera im Bergdorf in einer Hauswand; über der Mitte ist immer Luft.
    const s = rahmen.tief + (t - SCHNITT_A) * 24;
    const o = ortAufWeg(strecke, s, 0);
    kamera.position.set(o.x, o.y + 5.5, o.z);
    const v = ortAufWeg(strecke, s + 24, 0);
    kamera.lookAt(v.x, v.y + 1, v.z);
    return;
  }
  // Anfahrt: von hoch über der Aufstellung herab hinter das eigene Kart in die Garagenkamera. Von vorn flach
  // (erster Versuch) stand die Kamera im Burghof mitten im Torturm; so hoch steht dort nichts.
  const p = glatt(Math.min(1, (t - SCHNITT_B) / (START_FLUG - SCHNITT_B - 0.4)));
  const s0 = ortAufWeg(strecke, 0, 0);
  FLUG_A.set(endeBlick.x - s0.tx * 16, endeBlick.y + 28, endeBlick.z - s0.tz * 16);
  FLUG_B.set(s0.x + s0.tx * 6, s0.y, s0.z + s0.tz * 6);
  FLUG_C.copy(FLUG_A).lerp(endePos, p);
  FLUG_D.copy(FLUG_B).lerp(endeBlick, p);
  kamera.position.copy(FLUG_C);
  kamera.lookAt(FLUG_D);
}

const NAH = import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('nah');
const VORNE = new Vector3();
const KAMERA_ZIEL = new Vector3();
const BLICK = new Vector3();

export function Kamera({
  rennen,
  laeuft,
  vorspann = false,
  losfliegen = true,
  fahrer,
  kamera: eigene,
}: {
  rennen: React.RefObject<Rennen>;
  laeuft: boolean;
  /** Vor dem Start erst der Kameraflug über die Strecke (nur mit einer Kamera, nicht im geteilten Bild). */
  vorspann?: boolean;
  /** Die Bühne ist geladen (`Geladen` in Buehne.tsx): erst dann beginnt die Uhr des Flugs, bis dahin steht der Überblick. */
  losfliegen?: boolean;
  /** Geteilter Bildschirm: welchem Fahrer diese Kamera folgt (sonst dem eigenen Kart). */
  fahrer?: number;
  /** Geteilter Bildschirm: eigene Kamera je Ausschnitt statt der Standardkamera. */
  kamera?: PerspectiveCamera;
}): null {
  const standard = useThree((s) => s.camera) as PerspectiveCamera;
  const kamera = eigene ?? standard;
  const groesse = useThree((s) => s.size);
  // Nur im Dev-Server: Szene und Kamera für Prüfskripte (Raycast „was ist das da?“).
  const szene = useThree((s) => s.scene);
  if (import.meta.env.DEV) Object.assign(window, { __szene: szene, __kamera: standard });
  const blick = useRef<Vector3 | null>(null);
  const ort = useMemo<Anzeigeort>(() => ({ x: 0, y: 0, z: 0, rich: 0, rettung: -1 }), []);
  /** Gleitflug-Anteil 0–1, weich — die Kamera fährt beim Öffnen des Schirms zurück. */
  const flug = useRef(0);
  /** Abtastung, an der die Kamera zuletzt lag — Hinweis für die Suche im nächsten Bild. */
  const hinweis = useRef(-1);
  const warZurueck = useRef(false);
  const rahmen = useMemo(() => flugrahmen(rennen.current.strecke), [rennen]);
  const flugBeginn = useRef(-1);
  /** Bilder seit dem Aufbau: Der Flug beginnt beim zehnten, wie `Geladen` in Buehne.tsx — vorher kompiliert die
   *  Bühne noch, und eine Uhr ab dem ersten Bild war beim ersten Versuch schon im zweiten Schnitt, als man etwas sah. */
  const bilder = useRef(0);
  const endePos = useMemo(() => new Vector3(), []);
  const endeBlick = useMemo(() => new Vector3(), []);
  useFrame(({ clock }, dtRoh) => {
    const dt = Math.min(dtRoh, 0.05);
    const f = rennen.current.fahrer[fahrer ?? rennen.current.ich]!;
    const k = f.kart;
    anzeigeOrt(k, ort);
    if (!laeuft && rennen.current.zeit < 0) {
      // Vor dem Start kreist die Kamera um das eigene Kart wie in einer Garage. Der Blick zielt unter
      // das Kart, damit es in der oberen Hälfte steht — unten liegt das Startblatt.
      const w = clock.elapsedTime * 0.35;
      if (vorspann && !eigene && !NAH) {
        bilder.current += 1;
        if (flugBeginn.current < 0 && bilder.current >= 10 && losfliegen) flugBeginn.current = clock.elapsedTime;
        // Die Garagenkamera, in die der Flug mündet — sie kreist schon weiter, damit der Übergang nicht ruckt.
        endePos.set(k.x + Math.cos(w) * 7, k.y + 2.8, k.z + Math.sin(w) * 7);
        endeBlick.set(k.x, k.y - 1.2, k.z);
        startflug(kamera, rennen.current.strecke, rahmen, flugBeginn.current < 0 ? 0 : clock.elapsedTime - flugBeginn.current, endePos, endeBlick);
        blick.current = null;
        return;
      }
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
    // Nur im Dev-Server: freie Kamera für Prüfbilder (`window.__blick = { pos: [x,y,z], ziel: [x,y,z] }`).
    const frei = import.meta.env.DEV ? (window as { __blick?: { pos: number[]; ziel: number[] } }).__blick : undefined;
    if (frei) {
      kamera.position.set(frei.pos[0]!, frei.pos[1]!, frei.pos[2]!);
      kamera.lookAt(frei.ziel[0]!, frei.ziel[1]!, frei.ziel[2]!);
      return;
    }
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
    // Hupen: einmal je Druck, auch am geteilten Bildschirm (BroRemote) je Fahrer.
    const r = rennen.current;
    if (steuerung.current.hupen) {
      steuerung.current.hupen = false;
      hupen(r, r.ich);
    }
    r.eingaben?.forEach((h, i) => {
      if (h?.hupen) {
        h.hupen = false;
        hupen(r, i);
      }
    });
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
