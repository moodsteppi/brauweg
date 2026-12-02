/**
 * Die 3D-Bühne von Pinguin-Kegeln: Halle, eigene Bahn, Werfer, Publikum,
 * Kamera und das Abspielen eines Wurfs.
 *
 * Wer die Bühne benutzt (allein, Online-Tisch, BroRemote-Fernseher), gibt
 * nur an, welche Kegel stehen, was gezielt wird und welcher Wurf läuft. Die
 * Bühne rechnet den Wurf selbst (Rapier, game-kegeln/physik.ts) in
 * Häppchen voraus, spielt ihn mit Anlauf, Zeitlupe und Abräumen ab und
 * meldet am Ende, welche Kegel gefallen sind. Ein vom Server bestätigtes
 * Ergebnis (`erzwungen`) gewinnt; weicht es ab, kippt ein Kegel eben noch
 * um bzw. wird beim Abräumen wieder aufgestellt.
 *
 * Alles, was sich im Bildtakt bewegt, läuft über Refs und useFrame — React
 * rendert die Bühne nur neu, wenn sich die Lage ändert (neuer Wurf, Ziel).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ACESFilmicToneMapping, AnimationMixer, Color, Fog, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type MeshStandardMaterial, Object3D,
  type PerspectiveCamera, Quaternion, SphereGeometry, SRGBColorSpace, Vector3, type AnimationAction, LoopRepeat, MathUtils, type Texture, type Material,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ballBahn, BAHN_LAENGE, DT, KEGEL, KUGEL_R, startwerte, type WurfEingabe } from '@brauweg/game-kegeln/bahn';
import { BILD_LAENGE, physikLaden, Wurf } from '@brauweg/game-kegeln/physik';
import { ABRAEUMEN, ANLAUF, ansage, BILD_DAUER, buehnenZeit, phaseZu, physikZeit, STAUNEN, zwischenbild, type Phase, type Zeitplan } from './abspiel';
import { bandSetzen, baueHalle, baueKegel, BAHN_ABSTAND, KEHRER_Z, kugelNetz, kugelTextur, laden, schattenScheibe, schattenTextur, vorschauBand } from './szene';
import { atmosphaere, fanfare, klack, publikum, quietsch, rollen, tonAus } from './ton';

export interface BuehnenWurf {
  /** Wechselt mit jedem Wurf; daran startet die Bühne. */
  readonly id: number;
  readonly eingabe: WurfEingabe;
  readonly vorher: number;
  /** Vom Server bestätigte gefallene Kegel (online); darf später nachkommen. */
  readonly erzwungen?: number | null;
  readonly ballFarbe: string;
  readonly ersterWurf: boolean;
}

export interface Ansage { text: string; art: 'strike' | 'spare' | 'zahl' | 'pech' }

export interface BuehneProps {
  stehend: number;
  wurf: BuehnenWurf | null;
  vorschau: WurfEingabe | null;
  ballFarbe: string;
  /** Wo die Kugel vor dem Wurf liegt (mm), wenn noch nicht gezielt wird. */
  startX?: number;
  ansicht?: 'handy' | 'fernseher';
  /** Zeilen auf der Anzeigetafel über dem Anlauf. */
  tafel?: { titel: string; zeilen: string[] };
  /** Schneller abspielen (Tippen zum Vorspulen). */
  eilig?: boolean;
  onWurfEnde: (id: number, gefallen: number) => void;
  onAnsage?: (a: Ansage) => void;
  onBereit?: () => void;
  onPhase?: (p: Phase) => void;
  onPanne?: (grund: string) => void;
}

const WERFER_URL = '/golf/neu/modelle/golf-pinguin.glb';
/** Der Golf-Zuschauer, mit Blender auf 900 Dreiecke verkleinert (art/kegeln/zuschauer_klein.py): ~30 Stück im Publikum. */
const ZUSCHAUER_URL = '/kegeln/zuschauer-klein.glb';
const WERFER_GROESSE = 0.95;
const ARM = 0.42;
const SCHULTER_HOCH = KUGEL_R + ARM;
/** Vor dem Wurf hält der Pinguin die Kugel vor der Brust. */
const BRUST_Y = 0.46;
/** So weit (m) reicht die Zielvorschau. */
const VORSCHAU_BIS = 8.5;

// ---------------------------------------------------------------------------
// Leinwand
// ---------------------------------------------------------------------------

export function Buehne(props: BuehneProps): React.JSX.Element {
  const [panne, setPanne] = useState<string | null>(null);
  const onPanne = useRef(props.onPanne); onPanne.current = props.onPanne;
  useEffect(() => { if (panne) onPanne.current?.(panne); }, [panne]);
  // Hallen-Atmosphäre, solange die Bühne steht.
  useEffect(() => { atmosphaere(true); return () => { atmosphaere(false); tonAus(); }; }, []);
  if (panne) return <div className="kg-panne" role="alert">Die 3D-Halle ließ sich auf diesem Gerät nicht öffnen ({panne}).</div>;
  return (
    <Canvas
      className="kg-leinwand"
      // Höchstens 1,5-fache Pixeldichte: Handys mit 3-fach-Bildschirm rechneten sonst die vierfache
      // Pixelzahl; die Halle ist durch die Pixelarbeit begrenzt (gemessen, docs/KEGELN.md).
      dpr={[1, 1.5]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 55, near: 0.05, far: 60, position: [0, 1.4, 3.6] }}
      onCreated={({ gl, scene, camera }) => {
        gl.toneMapping = ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.outputColorSpace = SRGBColorSpace;
        scene.background = new Color(0x0d0716);
        scene.fog = new Fog(0x0d0716, 14, 46);
        // Nur im Dev-Server: Zeichenaufrufe und Dreiecke für die Leistungsprüfung (docs/KEGELN.md).
        if (import.meta.env.DEV) Object.assign(window as object, { __kegelnGl: gl, __kegelnSzene: scene, __kegelnKamera: camera });
        gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setPanne('Grafikkontext verloren'); });
        // Erst ein resize am Fenster lässt R3F die echte Größe messen (CLAUDE.md).
        setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
      }}
    >
      <Szene {...props} />
    </Canvas>
  );
}

// ---------------------------------------------------------------------------
// Szene
// ---------------------------------------------------------------------------

interface Lauf {
  wurf: Wurf | null;
  roh: BuehnenWurf;
  plan: Zeitplan;
  t0: number;
  ende: number | null;
  gefallen: number | null;
  rinne: number;
  getroffen: boolean[];
  angesagt: boolean;
  gemeldet: boolean;
  letztePhase: Phase | null;
  /** Kegelstand am Ende der Physik (für Staunen und Abräumen). */
  schluss: Float32Array | null;
}

const tmp = { v: new Vector3(), w: new Vector3(), q: new Quaternion(), q2: new Quaternion(), m: new Matrix4(), ziel: new Vector3(), blick: new Vector3(), o: new Object3D() };
const ACHSE_X = new Vector3(1, 0, 0);

function Szene(p: BuehneProps): React.JSX.Element {
  const { camera, size } = useThree();
  const [physikBereit, setPhysikBereit] = useState(false);
  const [texturen, setTexturen] = useState<{ kegel: Texture | null; wand: Texture | null } | null>(null);
  const props = useRef(p); props.current = p;

  useEffect(() => {
    let aus = false;
    void physikLaden().then(() => { if (!aus) { setPhysikBereit(true); } }).catch(() => props.current.onPanne?.('Physik ließ sich nicht laden'));
    void Promise.all([laden('/kegeln/kegel.webp'), laden('/kegeln/wand.webp')]).then(([kegel, wand]) => { if (!aus) setTexturen({ kegel, wand }); else { kegel?.dispose(); wand?.dispose(); } });
    return () => { aus = true; };
  }, []);
  useEffect(() => { if (physikBereit && texturen) props.current.onBereit?.(); }, [physikBereit, texturen]);

  // Halle, Kegel, Kugel — einmal, sobald die Texturen da sind
  const welt = useMemo(() => {
    if (!texturen) return null;
    const { geo, stoff } = baueKegel(texturen.kegel);
    const halle = baueHalle(geo, stoff, texturen.wand);
    const schatten = schattenTextur();
    const kegel = KEGEL.map(() => { const m = new Mesh(geo, stoff); m.castShadow = false; return m; });
    const kegelSchatten = KEGEL.map(() => schattenScheibe(schatten, 0.085));
    const ballTex = kugelTextur(p.ballFarbe);
    const kugel = kugelNetz(ballTex);
    const kugelSchatten = schattenScheibe(schatten, 0.16);
    const punkte = vorschauBand();
    return { halle, geo, stoff, kegel, kegelSchatten, kugel, kugelSchatten, ballTex, punkte, schatten };
    // Die Kugelfarbe wird unten getauscht, nicht hier neu gebaut.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texturen]);
  useEffect(() => () => {
    if (!welt) return;
    welt.halle.entsorgen(); welt.geo.dispose(); welt.stoff.dispose(); welt.ballTex.dispose(); welt.schatten.dispose();
    (welt.kugel.material as MeshStandardMaterial).map?.dispose();
    (welt.kugel.material as MeshStandardMaterial).dispose(); welt.kugel.geometry.dispose(); welt.punkte.geometry.dispose(); (welt.punkte.material as Material).dispose();
  }, [welt]);

  // Kugelfarbe tauschen
  const farbe = p.wurf?.ballFarbe ?? p.ballFarbe;
  useEffect(() => {
    if (!welt) return;
    const neu = kugelTextur(farbe);
    const stoff = welt.kugel.material as MeshStandardMaterial;
    const alt = stoff.map; stoff.map = neu; stoff.needsUpdate = true; alt?.dispose();
  }, [welt, farbe]);

  // Figuren: Werfer (Golf-Pinguin mit Skelett) und Zuschauer
  const figuren = useFiguren();

  // Anzeigetafel
  const tafelText = p.tafel ? `${p.tafel.titel}\n${p.tafel.zeilen.join('\n')}` : '';
  useEffect(() => {
    if (!welt) return;
    const c = welt.halle.tafel.leinwand.getContext('2d')!;
    c.fillStyle = '#0b0614'; c.fillRect(0, 0, 1024, 256);
    const g = c.createLinearGradient(0, 0, 1024, 0); g.addColorStop(0, '#ff4fb3'); g.addColorStop(1, '#41f3e6');
    c.fillStyle = g; c.fillRect(0, 0, 1024, 6); c.fillRect(0, 250, 1024, 6);
    const [titel, ...zeilen] = tafelText.split('\n');
    c.textAlign = 'center'; c.fillStyle = '#ffe27a'; c.font = 'bold 64px Nunito Variable, system-ui, sans-serif';
    c.fillText(titel || 'PINGUIN-KEGELN', 512, 84);
    c.fillStyle = '#e9e4ff'; c.font = 'bold 44px Nunito Variable, system-ui, sans-serif';
    zeilen.slice(0, 3).forEach((z, i) => c.fillText(z, 512, 146 + i * 50));
    welt.halle.tafel.textur.needsUpdate = true;
  }, [welt, tafelText]);

  // Wurf: starten, sobald eine neue id kommt
  const lauf = useRef<Lauf | null>(null);
  const uhr = useRef(0);
  const angezeigt = useRef(p.stehend);
  const einblenden = useRef<{ maske: number; t0: number } | null>(null);
  const jubel = useRef<{ art: 'jubel' | 'raunen'; t0: number } | null>(null);
  const funken = useRef<{ x: number; y: number; z: number; t0: number }[]>([]);
  const zielX = useRef(0);

  useEffect(() => {
    const w = p.wurf;
    if (!w) { if (lauf.current) { lauf.current.wurf?.verwerfen(); lauf.current = null; } return; }
    if (lauf.current?.roh.id === w.id) { lauf.current.roh = w; return; }
    if (!physikBereit) return;
    lauf.current?.wurf?.verwerfen();
    const ank = ankunftsZeit(w.eingabe);
    let neuerWurf: Wurf;
    try { neuerWurf = new Wurf(w.eingabe, w.vorher); } catch { props.current.onPanne?.('Physikfehler'); return; }
    lauf.current = {
      wurf: neuerWurf, roh: w, plan: { start: ANLAUF, ankunft: ank }, t0: uhr.current, ende: null,
      gefallen: null, rinne: -1, getroffen: Array(10).fill(false), angesagt: false, gemeldet: false, letztePhase: null, schluss: null,
    };
  }, [p.wurf, physikBereit]);


  const zwischen = useMemo(() => new Float32Array(BILD_LAENGE), []);
  const bahnCache = useRef<{ schluessel: string; bahn: ReturnType<typeof ballBahn> }>({ schluessel: '', bahn: [] });
  // Beim Verlassen einen noch rechnenden Wurf freigeben (das WebAssembly hält sonst die Welt).
  useEffect(() => () => { lauf.current?.wurf?.verwerfen(); lauf.current = null; }, []);
  // Funken-Pool (kleine helle Rauten, die auseinanderfliegen)
  const funkenNetz = useMemo(() => funkenPool(), []);
  useEffect(() => () => { funkenNetz.netz.geometry.dispose(); (funkenNetz.netz.material as Material).dispose(); funkenNetz.netz.dispose(); }, [funkenNetz]);

  useFrame((state, delta) => {
    if (!welt) return;
    const pr = props.current;
    const dt = Math.min(delta, 0.1) * (pr.eilig ? 2.6 : 1);
    uhr.current += dt;
    const t = uhr.current;
    const { kegel, kegelSchatten, kugel, kugelSchatten, halle, punkte } = welt;
    const L = lauf.current;
    const fern = pr.ansicht === 'fernseher';

    // --- Physik voraus rechnen (Zeitbudget je Bild, damit das Handy nicht stockt)
    if (L?.wurf && !L.wurf.fertig) {
      const start = performance.now();
      try {
        while (!L.wurf.fertig && performance.now() - start < 5) L.wurf.rechne(12);
      } catch {
        // Physik gescheitert: melden, die Ansicht beendet den Wurf ohne Bild.
        L.wurf.verwerfen(); lauf.current = null; pr.onPanne?.('Physikfehler'); return;
      }
      if (L.wurf.fertig) {
        const a = L.wurf.aufnahme();
        L.ende = (a.anzahl - 1) * BILD_DAUER;
        L.plan = { ...L.plan, ankunft: a.ankunft * BILD_DAUER };
        L.gefallen = a.gefallen; L.rinne = a.rinne;
        L.schluss = a.bilder.slice((a.anzahl - 1) * BILD_LAENGE, a.anzahl * BILD_LAENGE);
      }
    }

    let phase: Phase = 'fertig';
    // Vor dem Wurf hält der Werfer die Kugel in der Flosse (Stand am Anfang des Anlaufs).
    let ballX = (pr.vorschau?.x ?? pr.startX ?? 0) / 1000, ballY = BRUST_Y, ballZ = anlaufZ(0) - 0.1;
    let werferT = -1;
    if (L) {
      const lt = t - L.t0;
      werferT = lt;
      const bereit = L.wurf ? L.wurf.bereit : 0;
      const ende = L.ende ?? Infinity;
      phase = phaseZu(lt, L.plan, ende);
      // Fehlt noch ein Bild, wartet die Uhr (selten: nur auf sehr langsamen Geräten).
      let pz = Math.min(physikZeit(lt, L.plan), ende);
      if (L.ende === null && pz > (bereit - 2) * BILD_DAUER) {
        pz = Math.max(0, (bereit - 2) * BILD_DAUER);
        L.t0 += dt; // Bühnenzeit anhalten
      }
      if (phase !== L.letztePhase) { L.letztePhase = phase; pr.onPhase?.(phase); }

      const st = startwerte(L.roh.eingabe);
      if (phase === 'anlauf') {
        // Die Kugel pendelt in der Flosse; beim Loslassen liegt sie genau am Physikstart.
        // Aus der Brusthaltung in den Pendelschwung; beim Loslassen liegt die Kugel genau am Physikstart.
        const s = schwung(lt);
        const b = Math.min(1, lt / 0.3);
        ballX = st.x;
        ballY = MathUtils.lerp(BRUST_Y, SCHULTER_HOCH - Math.cos(s) * ARM, b);
        ballZ = MathUtils.lerp(anlaufZ(0) - 0.1, anlaufZ(lt) - Math.sin(s) * ARM, b);
        rollen(0);
      } else if (L.wurf) {
        const quelle = L.schluss && pz >= (L.ende ?? 0) ? L.schluss : null;
        if (quelle) zwischen.set(quelle);
        else zwischenbild(L.wurf.roh, Math.max(1, bereit), pz, zwischen);
        ballX = zwischen[0]!; ballY = zwischen[1]!; ballZ = zwischen[2]!;
        // Treffer: Funken, Klack, Quietschen
        const bild = pz / BILD_DAUER;
        const aufn = L.wurf.fertig ? L.wurf.aufnahme() : null;
        for (let i = 0; i < 10; i++) {
          if (L.getroffen[i] || !(L.roh.vorher & (1 << i))) continue;
          const g = aufn ? aufn.getroffen[i]! : -1;
          if (g >= 0 && bild >= g) {
            L.getroffen[i] = true;
            const o = 3 + i * 7;
            funken.current.push({ x: zwischen[o]!, y: zwischen[o + 1]! + 0.25, z: zwischen[o + 2]!, t0: t });
            klack(0.8, Math.random() * 0.03);
            if (Math.random() < 0.6) quietsch(0.9 + Math.random() * 0.5, 0.04 + Math.random() * 0.1);
          }
        }
        const v = phase === 'rollen' || phase === 'einschlag' ? Math.min(1, startwerte(L.roh.eingabe).vz * -0.1) : 0;
        rollen(ballZ > -BAHN_LAENGE - 0.5 && ballY > -0.05 ? v : 0);
      }
      // Ansage am Beginn des Staunens
      if ((phase === 'staunen' || phase === 'abraeumen' || phase === 'fertig') && !L.angesagt && L.gefallen !== null) {
        L.angesagt = true;
        const gef = (L.roh.erzwungen ?? L.gefallen) & L.roh.vorher;
        const a = ansage(L.roh.vorher, gef, L.roh.ersterWurf, L.rinne >= 0);
        pr.onAnsage?.(a);
        if (a.art === 'strike' || a.art === 'spare') { jubel.current = { art: 'jubel', t0: t }; publikum('jubel'); fanfare(a.art); }
        else if (a.art === 'pech') { jubel.current = { art: 'raunen', t0: t }; publikum('raunen'); }
      }
      if (phase === 'fertig' && !L.gemeldet && L.gefallen !== null) {
        L.gemeldet = true;
        const gef = (L.roh.erzwungen ?? L.gefallen) & L.roh.vorher;
        const nach = L.roh.vorher & ~gef;
        angezeigt.current = nach;
        lauf.current = null;
        L.wurf = null;
        pr.onWurfEnde(L.roh.id, gef);
      }
    }

    // --- Im Leerlauf zeigt die Bahn immer den bestätigten Stand. Neu aufgestellte Kegel
    // fallen von oben auf ihren Platz; weicht ein bestätigtes Ergebnis vom eigenen
    // Abspielen ab, gleicht das hier aus (auch wenn die Zahl der Prop gleich blieb).
    if (!L && angezeigt.current !== pr.stehend) {
      const neu = pr.stehend & ~angezeigt.current;
      if (neu) einblenden.current = { maske: neu, t0: t };
      angezeigt.current = pr.stehend;
    }

    // --- Kegel
    const lt = L ? t - L.t0 : 0;
    const abr = L && L.ende !== null ? lt - buehnenZeit(L.ende, L.plan) - STAUNEN : -1;
    const staunT = L && L.ende !== null ? lt - buehnenZeit(L.ende, L.plan) : -1;
    const gefEnd = L ? ((L.roh.erzwungen ?? L.gefallen ?? 0) & L.roh.vorher) : 0;
    for (let i = 0; i < 10; i++) {
      const k = kegel[i]!, sch = kegelSchatten[i]!;
      const ziel = KEGEL[i]!;
      if (L && L.roh.vorher & (1 << i) && phase !== 'anlauf') {
        const o = 3 + i * 7;
        k.visible = true;
        k.position.set(zwischen[o]!, zwischen[o + 1]!, zwischen[o + 2]!);
        k.quaternion.set(zwischen[o + 3]!, zwischen[o + 4]!, zwischen[o + 5]!, zwischen[o + 6]!);
        const steht = !(gefEnd & (1 << i));
        // Abweichung vom bestätigten Ergebnis: Ein Kegel, der laut Server fiel, kippt im Staunen noch um.
        if (!steht && staunT > 0 && L.gefallen !== null && !(L.gefallen & (1 << i))) {
          const w = Math.min(1, staunT / 0.5) * (Math.PI / 2);
          k.quaternion.multiply(tmp.q.setFromAxisAngle(ACHSE_X, -w));
        }
        if (abr > 0) {
          if (steht) {
            // Aufsteller hebt die Stehenden an, richtet sie auf und setzt sie zurück.
            const hoch = abr < 0.5 ? abr / 0.5 : abr < 1.1 ? 1 : Math.max(0, 1 - (abr - 1.1) / 0.45);
            const w = Math.min(1, abr / 0.5);
            k.position.lerp(tmp.v.set(ziel.x, 0, ziel.z), w);
            k.position.y += hoch * 0.22 + (abr > 1.55 ? Math.sin((abr - 1.55) * 30) * 0.004 : 0);
            k.quaternion.slerp(tmp.q.identity(), w);
          } else {
            // Gefallene rutschen auf dem Bauch in die Grube (der Kehrbalken schiebt).
            const s = Math.max(0, (abr - 0.45) / 0.8);
            k.position.z -= s * 1.6;
            k.position.y -= Math.max(0, s - 0.35) * 0.6;
            k.visible = s < 1;
          }
        } else if ((phase === 'rollen' || phase === 'einschlag') && !L.getroffen[i]) {
          // Zittern, wenn die Kugel naht (nur Anzeige, die Physik weiß nichts davon)
          const nah = Math.max(0, 1 - Math.abs(ballZ - ziel.z) / 5);
          if (nah > 0) k.quaternion.multiply(tmp.q.setFromAxisAngle(ACHSE_X, Math.sin(t * 38 + i) * 0.04 * nah * nah));
        }
      } else {
        const steht = !!(angezeigt.current & (1 << i)) && !(L && phase === 'anlauf' && !(L.roh.vorher & (1 << i)));
        k.visible = L ? !!(L.roh.vorher & (1 << i)) : steht;
        k.position.set(ziel.x, 0, ziel.z);
        k.quaternion.identity();
        const e = einblenden.current;
        if (!L && e && e.maske & (1 << i)) {
          const s = (t - e.t0) / 0.7;
          if (s < 1) { k.position.y = (1 - easeOutBounce(s)) * 0.9; } else e.maske &= ~(1 << i);
        }
        if (!L && k.visible) k.quaternion.setFromAxisAngle(ACHSE_X, Math.sin(t * 1.7 + i * 1.3) * 0.012);
      }
      sch.visible = k.visible && k.position.y > -0.05;
      sch.position.set(k.position.x, 0.002, k.position.z);
      const hoehe = Math.max(0, k.position.y);
      sch.scale.setScalar(1 + hoehe * 2);
      (sch.material as MeshStandardMaterial).opacity = Math.max(0.15, 0.85 - hoehe * 1.5);
    }

    // --- Kugel
    kugel.visible = !L || phase !== 'fertig';
    kugel.position.set(ballX, ballY, ballZ);
    // Rollen als Drehung um die Querachse (die Physik hält die Kugel drehfest)
    kugel.rotation.x = -ballZ / KUGEL_R;
    kugel.rotation.z = (L ? (L.roh.eingabe.drall / 1000) : 0) * 0.6;
    kugelSchatten.visible = kugel.visible && ballY > -0.03;
    kugelSchatten.position.set(ballX, 0.003, ballZ);

    // --- Aufsteller und Kehrbalken
    const ab = Math.max(0, abr);
    const runter = abr <= 0 ? 0 : abr < 0.45 ? abr / 0.45 : abr < 1.25 ? 1 : Math.max(0, 1 - (abr - 1.25) / 0.4);
    halle.aufsteller.position.y = 1.4 - runter * 0.78;
    halle.kehrer.position.y = 1.4 - runter * 1.24;
    halle.kehrer.position.z = KEHRER_Z - Math.max(0, Math.min(1, (ab - 0.45) / 0.8)) * 1.4;

    // --- Vorschau
    if (pr.vorschau && !L) {
      punkte.visible = true;
      // Die Bahn nur neu rechnen, wenn sich das Ziel ändert; das Lauflicht läuft trotzdem jedes Bild.
      const v = pr.vorschau, schluessel = `${v.x}|${v.richtung}|${v.kraft}|${v.drall}`;
      // Nur bis etwa zur Bahnmitte (Robin: „die Linie ist sehr lang“): Man sieht, wo die Kurve
      // beginnt, zielt bis zu den Kegeln aber selbst.
      if (bahnCache.current.schluessel !== schluessel) bahnCache.current = { schluessel, bahn: ballBahn(v, 2).filter((p) => p.z > -VORSCHAU_BIS) };
      bandSetzen(punkte, bahnCache.current.bahn, t);
    } else punkte.visible = false;

    // --- Lichterpunkte funkeln beim Jubel
    const j = jubel.current;
    const jubelt = j && t - j.t0 < 2.2 ? (j.art === 'jubel' ? 1 : -1) : 0;
    for (const n of halle.neon) n.color.setHSL(n === halle.neon[0] ? 0.48 : 0.9, 0.9, 0.55 + (jubelt > 0 ? Math.sin(t * 18) * 0.25 : 0));

    // --- Werfer und Publikum
    figuren.bewege(t, dt, werferT, L ? startwerte(L.roh.eingabe).x : ballX, phase, jubelt, !!pr.vorschau);

    // --- Funken
    funkenNetz.bewege(t, funken.current);

    // --- Kamera
    zielX.current = MathUtils.damp(zielX.current, pr.vorschau ? pr.vorschau.x / 1000 : ballX, 4, dt);
    kamera(camera as PerspectiveCamera, size.width / Math.max(1, size.height), phase, ballX, ballZ, zielX.current, lt, dt, fern);
  });

  if (!welt) return <></>;
  return (
    <>
      <hemisphereLight args={[0x9c8cff, 0x3a1d22, 0.75]} />
      <directionalLight position={[2.5, 5, 6]} intensity={1.4} color={0xffe8cc} />
      {/* Licht im Kegelbett unter der Blende (ein Punktlicht: ein Spot braucht ein Ziel in der Szene) */}
      <pointLight position={[0, 0.7, -18.2]} intensity={6} distance={3.2} decay={1.2} color={0xfff1d8} />
      <pointLight position={[0, 0.65, -16.8]} intensity={3} distance={3} decay={1.4} color={0xffe2b8} />
      <pointLight position={[0, 2.6, -5]} intensity={7} distance={12} decay={1.4} color={0xffc98a} />
      <pointLight position={[0, 2.6, -11.5]} intensity={7} distance={12} decay={1.4} color={0xffc98a} />
      <primitive object={welt.halle.gruppe} />
      {welt.kegel.map((k, i) => <primitive key={`k${i}`} object={k} />)}
      {welt.kegelSchatten.map((k, i) => <primitive key={`s${i}`} object={k} />)}
      <primitive object={welt.kugel} />
      <primitive object={welt.kugelSchatten} />
      <primitive object={welt.punkte} />
      <primitive object={funkenNetz.netz} />
      {figuren.knoten}
    </>
  );
}

// ---------------------------------------------------------------------------
// Zeit und Bewegung
// ---------------------------------------------------------------------------

/** Physikzeit bis die Kugel die Kegel erreicht, aus derselben Formel wie die Vorschau. */
function ankunftsZeit(e: WurfEingabe): number {
  const st = startwerte(e);
  const v = -st.vz;
  // Konstante Bremsung 0,12 m/s²: s = v t − ½ a t²
  const s = BAHN_LAENGE - 0.4, a = 0.12;
  const t = (v - Math.sqrt(Math.max(0, v * v - 2 * a * s))) / a;
  return Math.round(t / DT) * DT;
}

/** Wo der Werfer im Anlauf steht (z der Schulter). */
function anlaufZ(lt: number): number {
  const s = MathUtils.clamp(lt / (ANLAUF - 0.1), 0, 1);
  return MathUtils.lerp(2.1, 0, 1 - (1 - s) * (1 - s));
}
/** Armwinkel: 0 hängt, negativ hinten, positiv vorn. Beim Loslassen (ANLAUF) genau 0. */
function schwung(lt: number): number {
  if (lt < 0.5) return -Math.sin((lt / 0.5) * Math.PI / 2) * 1.15;
  if (lt < ANLAUF) { const s = (lt - 0.5) / (ANLAUF - 0.5); return -1.15 * Math.cos(s * Math.PI / 2); }
  return Math.min(1.1, (lt - ANLAUF) * 3.2);
}
function easeOutBounce(x: number): number {
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
}

const kamZiel = new Vector3(), kamBlick = new Vector3(), kamBlickJetzt = new Vector3(0, 0.2, -12);
let kamInit = false;
function kamera(cam: PerspectiveCamera, seiten: number, phase: Phase, bx: number, bz: number, zx: number, lt: number, dt: number, fern: boolean): void {
  const hoch = seiten < 1;
  // Je Einstellung eine eigene Brennweite: weit beim Zielen, Tele am Kegelbett.
  const nah = phase === 'einschlag' || phase === 'nachlauf' || phase === 'staunen' || phase === 'abraeumen';
  const fov = nah ? (hoch ? 40 : 30) : fern ? 44 : hoch ? 62 : 46;
  if (Math.abs(cam.fov - fov) > 0.1) { cam.fov = MathUtils.damp(cam.fov, fov, nah ? 5 : 3, dt); cam.updateProjectionMatrix(); }
  let rate = 3.2;
  switch (phase) {
    case 'anlauf':
    case 'fertig':
      // Schräg hinter dem Werfer, über der Kugel: Der Pinguin steht links unten im Bild.
      kamZiel.set(zx * 0.6 + 0.3, hoch ? 1.62 : 1.6, hoch ? 4.35 : 4.9);
      kamBlick.set(zx * 0.25, 0.0, hoch ? -9.5 : -11.5);
      if (phase === 'anlauf') rate = 2.2;
      break;
    case 'rollen': {
      const z = Math.max(bz + 2.4, -9.5);
      kamZiel.set(bx * 0.7, bz < -9 ? 0.95 : 1.1, z);
      kamBlick.set(bx * 0.4, 0.12, Math.min(bz - 4, -18.5 + 0.0 * lt));
      rate = 4.5;
      break;
    }
    case 'einschlag':
    case 'nachlauf':
      // Hochkant von etwas oben: Sonst füllt das Wandbild über dem Bett das halbe Bild.
      kamZiel.set(0.7, hoch ? 0.95 : 0.42, hoch ? -15.0 : -15.3);
      kamBlick.set(0, hoch ? 0.0 : 0.13, -18.7);
      rate = 3.5;
      break;
    case 'staunen':
    case 'abraeumen':
      kamZiel.set(-0.35, hoch ? 1.0 : 0.55, hoch ? -15.2 : -15.6);
      kamBlick.set(0, hoch ? 0.0 : 0.14, -18.75);
      rate = 1.6;
      break;
  }
  if (!kamInit) { cam.position.copy(kamZiel); kamBlickJetzt.copy(kamBlick); kamInit = true; }
  cam.position.x = MathUtils.damp(cam.position.x, kamZiel.x, rate, dt);
  cam.position.y = MathUtils.damp(cam.position.y, kamZiel.y, rate, dt);
  cam.position.z = MathUtils.damp(cam.position.z, kamZiel.z, rate, dt);
  kamBlickJetzt.x = MathUtils.damp(kamBlickJetzt.x, kamBlick.x, rate * 1.3, dt);
  kamBlickJetzt.y = MathUtils.damp(kamBlickJetzt.y, kamBlick.y, rate * 1.3, dt);
  kamBlickJetzt.z = MathUtils.damp(kamBlickJetzt.z, kamBlick.z, rate * 1.3, dt);
  cam.lookAt(kamBlickJetzt);
}

// ---------------------------------------------------------------------------
// Funken
// ---------------------------------------------------------------------------

function funkenPool() {
  const n = 120;
  // Kleine Rauten aus einer Kugel mit 4 Segmenten: billig und funkelnd.
  const netz = new InstancedMesh(new SphereGeometry(0.018, 4, 2), new MeshBasicMaterial({ color: 0xfff1a8, toneMapped: false }), n);
  netz.count = 0;
  netz.frustumCulled = false;
  const richtung: [number, number, number][] = Array.from({ length: n }, (_, i) => {
    const a = (i * 2.399) % (Math.PI * 2), h = 0.4 + ((i * 7) % 10) / 10;
    return [Math.cos(a) * 1.4, h * 2.2, Math.sin(a) * 1.4];
  });
  const m = new Matrix4();
  return {
    netz,
    bewege(t: number, liste: { x: number; y: number; z: number; t0: number }[]) {
      let k = 0;
      for (let i = liste.length - 1; i >= 0; i--) if (t - liste[i]!.t0 > 0.9) liste.splice(i, 1);
      for (const f of liste) {
        const a = t - f.t0;
        for (let j = 0; j < 12 && k < n; j++, k++) {
          const r = richtung[(j * 9 + Math.floor(f.t0 * 100)) % n]!;
          const s = Math.max(0.01, 1 - a / 0.9);
          m.makeScale(s, s, s);
          m.setPosition(f.x + r[0] * a * 0.5, f.y + r[1] * a * 0.5 - 2.4 * a * a, f.z + r[2] * a * 0.5);
          netz.setMatrixAt(k, m);
        }
      }
      netz.count = k;
      netz.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------------------
// Figuren
// ---------------------------------------------------------------------------

interface Figuren {
  knoten: React.JSX.Element | null;
  bewege: (t: number, dt: number, werferT: number, x0: number, phase: Phase, jubelt: number, zielt: boolean) => void;
}

function useFiguren(): Figuren {
  const [werfer, setWerfer] = useState<{ wurzel: Group; mixer: AnimationMixer; stand: AnimationAction | null; lauf: AnimationAction | null; flosse: Object3D | null; ruhe: Quaternion | null } | null>(null);
  const [publikum, setPublikum] = useState<{ netz: InstancedMesh; quelle: Object3D; plaetze: { x: number; y: number; z: number; dreh: number; phase: number }[] } | null>(null);

  useEffect(() => {
    let aus = false;
    const lader = new GLTFLoader();
    lader.load(WERFER_URL, (gltf) => {
      if (aus) { entsorge(gltf.scene); return; }
      const figur = gltf.scene;
      figur.traverse((o) => { if (o instanceof Mesh) o.frustumCulled = false; });
      const wurzel = new Group();
      const skal = WERFER_GROESSE / 1.8;
      figur.scale.setScalar(skal);
      figur.rotation.y = Math.PI; // Modell schaut nach +z, geworfen wird nach −z
      wurzel.add(figur);
      const mixer = new AnimationMixer(figur);
      const clip = (n: string) => gltf.animations.find((a) => a.name === n) ?? null;
      const stand = clip('stand') ? mixer.clipAction(clip('stand')!) : null;
      const lauf = clip('lauf') ? mixer.clipAction(clip('lauf')!) : null;
      stand?.setLoop(LoopRepeat, Infinity).play();
      lauf?.setLoop(LoopRepeat, Infinity);
      const flosse = figur.getObjectByName('flipperR') ?? figur.getObjectByName('flipper.R') ?? null;
      setWerfer({ wurzel, mixer, stand, lauf, flosse, ruhe: flosse ? flosse.quaternion.clone() : null });
    }, undefined, () => {});
    lader.load(ZUSCHAUER_URL, (gltf) => {
      let quelle: Mesh | null = null;
      gltf.scene.traverse((o) => { if (!quelle && o instanceof Mesh) quelle = o; });
      if (aus || !quelle) { entsorge(gltf.scene); return; }
      const q = quelle as Mesh;
      const plaetze: { x: number; y: number; z: number; dreh: number; phase: number }[] = [];
      for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) {
        if ((k + r * 3 + (s > 0 ? 1 : 0)) % 4 === 3) continue; // Lücken: nicht jede Bank ist voll
        plaetze.push({ x: s * (5.55 + r * 0.8), y: 0.36 * (r + 1), z: -11 + k * 1.7 + r * 0.4, dreh: -s * Math.PI / 2, phase: (k * 1.7 + r) % 6.28 });
      }
      const netz = new InstancedMesh(q.geometry, q.material as Material, plaetze.length);
      const farben = [0xffffff, 0xf3e6ff, 0xe6f6ff, 0xfff0e0, 0xe8ffe8];
      plaetze.forEach((_, i) => netz.setColorAt(i, new Color(farben[i % farben.length]!)));
      netz.frustumCulled = false;
      setPublikum({ netz, quelle: gltf.scene, plaetze });
    }, undefined, () => {});
    return () => { aus = true; };
  }, []);
  useEffect(() => () => { if (werfer) entsorge(werfer.wurzel); }, [werfer]);
  useEffect(() => () => { if (publikum) { publikum.netz.dispose(); entsorge(publikum.quelle); } }, [publikum]);

  const laufAktiv = useRef(false);
  const o = useMemo(() => new Object3D(), []);
  return {
    knoten: <>{werfer && <primitive object={werfer.wurzel} />}{publikum && <primitive object={publikum.netz} />}</>,
    bewege(t, dt, werferT, x0, phase, jubelt, zielt) {
      if (werfer) {
        const w = werfer.wurzel;
        // Die Kugel hängt rechts vom Pinguin (+x), die Schulter liegt über ihr.
        const imAnlauf = werferT >= 0 && werferT < ANLAUF + 0.6;
        const z = werferT >= 0 ? anlaufZ(Math.min(werferT, ANLAUF)) + 0.12 : 2.2;
        // Nach dem Loslassen tritt der Werfer zur Seite und ist weg, bevor die Kamera der
        // Kugel nachfährt: Sonst flog sie mitten durch ihn, und die Mütze füllte kurz das
        // Bild (Robin, 30.11.2026, Video von Emil; beim Vorspulen besonders sichtbar).
        const nachWurf = werferT >= 0 ? Math.max(0, werferT - ANLAUF) : 0;
        const beiseite = Math.min(1, nachWurf / 0.5);
        w.position.set(x0 - 0.15 - beiseite * 0.55, 0, z);
        w.visible = phase === 'anlauf' || phase === 'fertig' || (phase === 'rollen' && nachWurf < 0.45);
        const soll = imAnlauf && werferT < ANLAUF - 0.05;
        if (soll !== laufAktiv.current && werfer.lauf && werfer.stand) {
          laufAktiv.current = soll;
          if (soll) { werfer.lauf.reset().fadeIn(0.15).play(); werfer.lauf.timeScale = 1.5; werfer.stand.fadeOut(0.15); }
          else { werfer.stand.reset().fadeIn(0.25).play(); werfer.lauf.fadeOut(0.25); }
        }
        if (werfer.flosse && werfer.ruhe) werfer.flosse.quaternion.copy(werfer.ruhe);
        werfer.mixer.update(dt);
        // Armschwung um die Querachse der Welt (nach dem Mischer, siehe GolfPinguin.tsx)
        if (werfer.flosse && imAnlauf) {
          const fl = werfer.flosse;
          if (werfer.ruhe) werfer.ruhe.copy(fl.quaternion);
          const a = schwung(werferT);
          fl.parent!.getWorldQuaternion(tmp.q2);
          tmp.q.setFromAxisAngle(ACHSE_X, a);
          // lokal' = Eltern⁻¹ · Drehung · Eltern · lokal
          const eltern = tmp.q2.clone();
          fl.quaternion.premultiply(eltern).premultiply(tmp.q).premultiply(eltern.invert());
        }
        // Vorbeugen beim Loslassen, Jubelsprung beim Strike
        const beuge = imAnlauf ? Math.max(0, 1 - Math.abs(werferT - ANLAUF) / 0.45) * 0.35 : 0;
        w.rotation.x = -beuge;
        w.position.y = jubelt > 0 && phase === 'fertig' ? Math.abs(Math.sin(t * 9)) * 0.12 : 0;
      }
      if (publikum) {
        const { netz, plaetze } = publikum;
        plaetze.forEach((pl, i) => {
          const hops = jubelt > 0 ? Math.abs(Math.sin(t * 9 + pl.phase)) * 0.22 : Math.abs(Math.sin(t * 1.6 + pl.phase)) * 0.015;
          o.position.set(pl.x, pl.y + hops, pl.z);
          o.rotation.set(jubelt < 0 ? 0.25 : 0, pl.dreh + Math.sin(t * 0.7 + pl.phase) * 0.15, 0);
          o.scale.setScalar(0.78 * (jubelt > 0 ? 1 + Math.sin(t * 9 + pl.phase) * 0.04 : 1));
          o.updateMatrix();
          netz.setMatrixAt(i, o.matrix);
        });
        netz.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

function entsorge(wurzel: Object3D): void {
  wurzel.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      const st = Array.isArray(o.material) ? o.material : [o.material];
      for (const s of st) { for (const v of Object.values(s)) if (v && typeof v === 'object' && 'isTexture' in v) (v as Texture).dispose(); s.dispose(); }
    }
  });
}

export { BAHN_ABSTAND };
