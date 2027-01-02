/**
 * Die 3D-Bühne von Pinguin-Kegeln: Halle, eigene Bahn, Publikum, Kamera
 * und das Abspielen eines Wurfs. Einen Werfer gibt es seit dem 02.12.2026
 * nicht mehr (Robin: „reicht eigentlich, wenn man nur die Kugel sieht“);
 * die Kugel liegt an der Foullinie, bis gewischt wird.
 *
 * Zwischensequenzen (Robin, 02.12.2026: Spielstart und je Ergebnis): eine
 * Kamerafahrt vom Kegelbett zur Kugel, während die Kegel einfallen, und am
 * Ende eines Wurfs eine eigene Einstellung: Strike schwenkt auf die linke
 * Tribüne, die springt; Spare kurz auf die rechte; bei der Rinne fährt die
 * Kamera seitlich neben der Kugel her, danach hüpfen die stehenden Kegel.
 *
 * Wer die Bühne benutzt (allein, Online-Tisch, BroRemote-Fernseher), gibt
 * nur an, welche Kegel stehen, was gezielt wird und welcher Wurf läuft. Die
 * Bühne rechnet den Wurf selbst (Rapier, game-kegeln/physik.ts) in
 * Häppchen voraus, spielt ihn mit Zeitlupe und Abräumen ab und
 * meldet am Ende, welche Kegel gefallen sind. Ein vom Server bestätigtes
 * Ergebnis (`erzwungen`) gewinnt; weicht es ab, kippt ein Kegel eben noch
 * um bzw. wird beim Abräumen wieder aufgestellt.
 *
 * Alles, was sich im Bildtakt bewegt, läuft über Refs und useFrame — React
 * rendert die Bühne nur neu, wenn sich die Lage ändert (neuer Wurf, Ziel).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ACESFilmicToneMapping, Color, Fog, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type MeshStandardMaterial, Object3D,
  type PerspectiveCamera, Quaternion, SphereGeometry, SRGBColorSpace, Vector3, MathUtils, type Texture, type Material,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BAHN_LAENGE, DT, KEGEL, KUGEL_R, startwerte, type WurfEingabe } from '@brauweg/game-kegeln/bahn';
import { BILD_LAENGE, physikLaden, Wurf } from '@brauweg/game-kegeln/physik';
import { ABRAEUMEN, ANLAUF, ansage, BILD_DAUER, buehnenZeit, phaseZu, physikZeit, STAUNEN, zwischenbild, type Phase, type Zeitplan } from './abspiel';
import { VORSPUL_TEMPO } from './aufholen';
import { baueHalle, baueKegel, BAHN_ABSTAND, KEHRER_Z, kugelNetz, kugelTextur, laden, schattenScheibe, schattenTextur } from './szene';
import { useZeitgeber } from '../../zeitgeber';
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
  /** Schneller abspielen (Tippen zum Vorspulen, Aufholen am Online-Tisch). */
  eilig?: boolean;
  onWurfEnde: (id: number, gefallen: number) => void;
  onAnsage?: (a: Ansage) => void;
  onBereit?: () => void;
  onPhase?: (p: Phase) => void;
  onPanne?: (grund: string) => void;
}

/** Der Golf-Zuschauer, mit Blender auf 900 Dreiecke verkleinert (art/kegeln/zuschauer_klein.py): ~30 Stück im Publikum. */
const ZUSCHAUER_URL = '/kegeln/zuschauer-klein.glb';
/** Dauer der Eröffnungsfahrt (s): vom Kegelbett zurück zur Kugel. */
const INTRO = 3.4;

/** Gründe für eine Panne; als Funktion, damit die Sprache beim Auftreten zählt. */
const PANNE = {
  grafik: () => t('kegeln.panne.grafik'),
  physik: () => t('kegeln.panne.physik'),
  physikLaden: () => t('kegeln.panne.physikLaden'),
};

type Ergebnis = 'strike' | 'spare' | 'rinne' | 'sonst';

// ---------------------------------------------------------------------------
// Leinwand
// ---------------------------------------------------------------------------

export function Buehne(props: BuehneProps): React.JSX.Element {
  const [panne, setPanne] = useState<string | null>(null);
  const { starte } = useZeitgeber();
  const onPanne = useRef(props.onPanne); onPanne.current = props.onPanne;
  useEffect(() => { if (panne) onPanne.current?.(panne); }, [panne]);
  // Hallen-Atmosphäre, solange die Bühne steht.
  useEffect(() => { atmosphaere(true); return () => { atmosphaere(false); tonAus(); }; }, []);
  if (panne) return <div className="kg-panne" role="alert">{tf('kegeln.panne.zu', { grund: panne })}</div>;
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
        gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setPanne(PANNE.grafik()); });
        // Erst ein resize am Fenster lässt R3F die echte Größe messen (CLAUDE.md).
        starte('groesse', 60, () => window.dispatchEvent(new Event('resize')));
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
  /** Wo die Kugel vor dem Wurf lag (für das kurze Hinrollen zum Startpunkt). */
  vonX: number;
  /** Was der Wurf ergibt, sobald die Physik fertig ist (für die Kamera). */
  ergebnis: Ergebnis | null;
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
    void physikLaden().then(() => { if (!aus) { setPhysikBereit(true); } }).catch(() => props.current.onPanne?.(PANNE.physikLaden()));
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
    return { halle, geo, stoff, kegel, kegelSchatten, kugel, kugelSchatten, ballTex, schatten };
    // Die Kugelfarbe wird unten getauscht, nicht hier neu gebaut.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texturen]);
  useEffect(() => () => {
    if (!welt) return;
    welt.halle.entsorgen(); welt.geo.dispose(); welt.stoff.dispose(); welt.ballTex.dispose(); welt.schatten.dispose();
    (welt.kugel.material as MeshStandardMaterial).map?.dispose();
    (welt.kugel.material as MeshStandardMaterial).dispose(); welt.kugel.geometry.dispose();
  }, [welt]);

  // Kugelfarbe tauschen
  const farbe = p.wurf?.ballFarbe ?? p.ballFarbe;
  useEffect(() => {
    if (!welt) return;
    const neu = kugelTextur(farbe);
    const stoff = welt.kugel.material as MeshStandardMaterial;
    const alt = stoff.map; stoff.map = neu; stoff.needsUpdate = true; alt?.dispose();
  }, [welt, farbe]);

  // Publikum auf den Tribünen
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
    c.fillText(titel || t('game.kegeln').toUpperCase(), 512, 84);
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
  const ruheX = useRef(0);
  // Eröffnungsfahrt: beginnt, sobald Halle und Physik bereit sind; ein Wurf beendet sie.
  const intro = useRef<number | null>(null);
  // Eine Stelle für Fahrt und Kegel-Einfall, egal ob zuerst ein Bild oder ein Wurf kommt (codex-Befund).
  const introStarten = (t: number) => {
    if (intro.current !== null) return;
    intro.current = t;
    einblenden.current = { maske: props.current.stehend, t0: t + 0.5 };
  };
  // Kamerazustand je Bühne, nicht im Modul (zwei Bühnen störten sich sonst).
  const kam = useRef<KameraZustand>({ blick: new Vector3(0, 0.2, -12), init: false });

  useEffect(() => {
    const w = p.wurf;
    if (!w) { if (lauf.current) { lauf.current.wurf?.verwerfen(); lauf.current = null; } return; }
    if (lauf.current?.roh.id === w.id) { lauf.current.roh = w; return; }
    if (!physikBereit) return;
    lauf.current?.wurf?.verwerfen();
    const ank = ankunftsZeit(w.eingabe);
    let neuerWurf: Wurf;
    try { neuerWurf = new Wurf(w.eingabe, w.vorher); } catch { props.current.onPanne?.(PANNE.physik()); return; }
    // Während der Eröffnungsfahrt wartet der Wurf (auch der eines Bots), bis sie vorbei ist.
    introStarten(uhr.current);
    const los = Math.max(uhr.current, (intro.current ?? uhr.current) + INTRO);
    lauf.current = {
      wurf: neuerWurf, roh: w, plan: { start: ANLAUF, ankunft: ank }, t0: los, ende: null,
      gefallen: null, rinne: -1, getroffen: Array(10).fill(false), angesagt: false, gemeldet: false, letztePhase: null, schluss: null,
      vonX: ruheX.current, ergebnis: null,
    };
  }, [p.wurf, physikBereit]);


  const zwischen = useMemo(() => new Float32Array(BILD_LAENGE), []);
  // Beim Verlassen einen noch rechnenden Wurf freigeben (das WebAssembly hält sonst die Welt).
  useEffect(() => () => { lauf.current?.wurf?.verwerfen(); lauf.current = null; }, []);
  // Funken-Pool (kleine helle Rauten, die auseinanderfliegen)
  const funkenNetz = useMemo(() => funkenPool(), []);
  useEffect(() => () => { funkenNetz.netz.geometry.dispose(); (funkenNetz.netz.material as Material).dispose(); funkenNetz.netz.dispose(); }, [funkenNetz]);

  useFrame((state, delta) => {
    if (!welt) return;
    const pr = props.current;
    const dt = Math.min(delta, 0.1) * (pr.eilig ? VORSPUL_TEMPO : 1);
    uhr.current += dt;
    const t = uhr.current;
    const { kegel, kegelSchatten, kugel, kugelSchatten, halle } = welt;
    // Eröffnungsfahrt starten, sobald die Physik da ist; die Kegel fallen dabei von oben ein.
    if (physikBereit) introStarten(t);
    const introS = intro.current === null ? 0 : (t - intro.current) / INTRO;
    // Ein Wurf, der noch auf das Ende der Eröffnung wartet, rechnet schon voraus,
    // zählt für Bild, Kegel und Kamera aber erst ab seiner Startzeit.
    const L0 = lauf.current;
    const L = L0 && t >= L0.t0 ? L0 : null;
    const fern = pr.ansicht === 'fernseher';

    // --- Physik voraus rechnen (Zeitbudget je Bild, damit das Handy nicht stockt)
    if (L0?.wurf && !L0.wurf.fertig) {
      const start = performance.now();
      try {
        while (!L0.wurf.fertig && performance.now() - start < 5) L0.wurf.rechne(12);
      } catch {
        // Physik gescheitert: melden, die Ansicht beendet den Wurf ohne Bild.
        L0.wurf.verwerfen(); lauf.current = null; pr.onPanne?.(PANNE.physik()); return;
      }
      if (L0.wurf.fertig) {
        const a = L0.wurf.aufnahme();
        L0.ende = (a.anzahl - 1) * BILD_DAUER;
        L0.plan = { ...L0.plan, ankunft: a.ankunft * BILD_DAUER };
        L0.gefallen = a.gefallen; L0.rinne = a.rinne;
        L0.schluss = a.bilder.slice((a.anzahl - 1) * BILD_LAENGE, a.anzahl * BILD_LAENGE);
        const gef = (L0.roh.erzwungen ?? a.gefallen) & L0.roh.vorher;
        const art = ansage(L0.roh.vorher, gef, L0.roh.ersterWurf, a.rinne >= 0).art;
        L0.ergebnis = art === 'strike' || art === 'spare' ? art : a.rinne >= 0 && gef === 0 ? 'rinne' : 'sonst';
      }
    }

    let phase: Phase = 'fertig';
    // Vor dem Wurf liegt die Kugel an der Foullinie; beim Aufsetzen des Fingers rutscht sie mit.
    const ruhZiel = (pr.vorschau?.x ?? pr.startX ?? 0) / 1000;
    ruheX.current = MathUtils.damp(ruheX.current, ruhZiel, 14, dt);
    let ballX = ruheX.current, ballY = KUGEL_R, ballZ = 0;
    if (L) {
      const lt = t - L.t0;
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
        // Kurzes Ausholen ohne Werfer: Die Kugel rutscht an ihren Startpunkt, nimmt etwas
        // Anlauf zurück und liegt beim Start der Physik genau dort, wo die Physik beginnt.
        const s = MathUtils.clamp(lt / ANLAUF, 0, 1);
        ballX = MathUtils.lerp(L.vonX, st.x, 1 - (1 - s) * (1 - s));
        ballY = KUGEL_R;
        ballZ = Math.sin(s * Math.PI) * 0.22;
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
    if (!L0 && angezeigt.current !== pr.stehend) {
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
        } else if (L.ergebnis === 'rinne' && staunT > 0) {
          // Nach einer Rinne hüpfen die Pinguin-Kegel hämisch auf der Stelle.
          const h = Math.abs(Math.sin(staunT * 9 + i * 0.8));
          k.position.y += h * 0.07;
          k.quaternion.multiply(tmp.q.setFromAxisAngle(ACHSE_X, Math.sin(staunT * 9 + i * 0.8) * 0.08));
        } else if ((phase === 'rollen' || phase === 'einschlag') && !L.getroffen[i]) {
          // Zittern, wenn die Kugel naht (nur Anzeige, die Physik weiß nichts davon)
          const nah = Math.max(0, 1 - Math.abs(ballZ - ziel.z) / 5);
          if (nah > 0) k.quaternion.multiply(tmp.q.setFromAxisAngle(ACHSE_X, Math.sin(t * 38 + i) * 0.04 * nah * nah));
        }
      } else {
        const steht = !!(angezeigt.current & (1 << i));
        k.visible = L ? !!(L.roh.vorher & (1 << i)) : steht;
        k.position.set(ziel.x, 0, ziel.z);
        k.quaternion.identity();
        const e = einblenden.current;
        if (!L && e && e.maske & (1 << i)) {
          // Bei der Eröffnung fallen sie nacheinander ein (Kegel 1 zuerst), sonst alle zugleich.
          const s = (t - e.t0 - (introS < 1 ? i * 0.07 : 0)) / 0.7;
          if (s < 0) k.visible = false;
          else if (s < 1) { k.position.y = (1 - easeOutBounce(s)) * 0.9; } else e.maske &= ~(1 << i);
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

    // --- Lichterpunkte funkeln beim Jubel
    const j = jubel.current;
    const jubelt = j && t - j.t0 < 2.2 ? (j.art === 'jubel' ? 1 : -1) : 0;
    for (const n of halle.neon) n.color.setHSL(n === halle.neon[0] ? 0.48 : 0.9, 0.9, 0.55 + (jubelt > 0 ? Math.sin(t * 18) * 0.25 : 0));

    // --- Publikum
    figuren.bewege(t, jubelt);

    // --- Funken
    funkenNetz.bewege(t, funken.current);

    // --- Kamera
    zielX.current = MathUtils.damp(zielX.current, ballX, 4, dt);
    const inRinne = !!L && L.rinne >= 0 && physikZeit(lt, L.plan) >= L.rinne * BILD_DAUER && (phase === 'rollen' || phase === 'einschlag');
    kamera(camera as PerspectiveCamera, kam.current, size.width / Math.max(1, size.height), L ? phase : 'fertig', ballX, ballZ, zielX.current, dt, fern, {
      intro: introS, ergebnis: L?.ergebnis ?? null, staunT, inRinne,
    });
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

function easeOutBounce(x: number): number {
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
}

// Nur Rechenhilfen; der Zustand der Kamera liegt je Bühne in `KameraZustand`.
const kamZiel = new Vector3(), kamBlick = new Vector3();
interface KameraZustand { blick: Vector3; init: boolean }
const glatt = (x: number) => { const s = MathUtils.clamp(x, 0, 1); return s * s * (3 - 2 * s); };

interface Regie {
  /** Eröffnungsfahrt 0..1 (1 = vorbei). */
  intro: number;
  ergebnis: Ergebnis | null;
  /** Sekunden seit Beginn des Staunens (−1 davor). */
  staunT: number;
  /** Die Kugel liegt schon in der Rinne. */
  inRinne: boolean;
}

/** Ruhe-Einstellung hinter der Kugel an der Foullinie (ohne Werfer tiefer und näher). */
function ruhePosition(zx: number, hoch: boolean): { x: number; y: number; z: number; bx: number; bz: number } {
  return { x: zx * 0.55, y: hoch ? 1.05 : 1.0, z: hoch ? 2.55 : 2.9, bx: zx * 0.2, bz: hoch ? -10 : -12 };
}

function kamera(cam: PerspectiveCamera, k: KameraZustand, seiten: number, phase: Phase, bx: number, bz: number, zx: number, dt: number, fern: boolean, r: Regie): void {
  const hoch = seiten < 1;
  const nah = phase === 'einschlag' || phase === 'nachlauf' || phase === 'staunen' || phase === 'abraeumen';
  const weit = fern ? 44 : hoch ? 62 : 46;
  let fov = nah ? (hoch ? 40 : 30) : weit;
  let rate = 3.2;
  let sofort = false;
  const ru = ruhePosition(zx, hoch);
  if (r.intro < 1 && (phase === 'fertig' || phase === 'anlauf')) {
    // Eröffnung: vom Kegelbett (die Kegel fallen ein) über die Bahn zurück zur Kugel.
    const s = Math.max(0, r.intro);
    const nahFov = hoch ? 44 : 34;
    if (s < 0.42) {
      const u = glatt(s / 0.42);
      // Wie die Einschlag-Einstellung: von etwas oben, sonst füllt das Wandbild das Bild.
      kamZiel.set(MathUtils.lerp(0.9, 0.4, u), hoch ? 0.95 : 0.5, MathUtils.lerp(-15.3, -14.6, u));
      kamBlick.set(0, hoch ? 0.0 : 0.13, -18.7);
      fov = nahFov;
    } else {
      const u = glatt((s - 0.42) / 0.58);
      // Über die Bahn zurück, in der Mitte etwas höher (Bogen statt Gerade).
      kamZiel.set(MathUtils.lerp(0.4, ru.x, u), MathUtils.lerp(hoch ? 0.95 : 0.5, ru.y, u) + Math.sin(u * Math.PI) * 1.4, MathUtils.lerp(-14.6, ru.z, u));
      kamBlick.set(MathUtils.lerp(0, ru.bx, u), MathUtils.lerp(hoch ? 0.0 : 0.13, 0, u), MathUtils.lerp(-18.7, ru.bz, u));
      fov = MathUtils.lerp(nahFov, weit, u);
    }
    sofort = true;
  } else if (r.inRinne && (phase === 'rollen' || phase === 'einschlag')) {
    // Rinne: seitlich und tief neben der Kugel her, damit man sieht, wie sie vorbeirollt (auch im Einschlag).
    kamZiel.set(bx + (bx < 0 ? 0.9 : -0.9), 0.45, bz + 1.4);
    kamBlick.set(bx, 0.05, bz - 4);
    rate = 3.5;
  } else {
    switch (phase) {
      case 'anlauf':
      case 'fertig':
        kamZiel.set(ru.x, ru.y, ru.z);
        kamBlick.set(ru.bx, 0, ru.bz);
        if (phase === 'anlauf') rate = 2.2;
        break;
      case 'rollen': {
        const z = Math.max(bz + 2.4, -9.5);
        kamZiel.set(bx * 0.7, bz < -9 ? 0.95 : 1.1, z);
        kamBlick.set(bx * 0.4, 0.12, Math.min(bz - 4, -18.5));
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
      case 'abraeumen': {
        const st = Math.max(0, r.staunT);
        if (r.ergebnis === 'strike' && st > 0.7) {
          // Strike: Schwenk auf die linke Tribüne, die springt; langsam an ihr entlang.
          const u = glatt((st - 0.7) / 2.4);
          kamZiel.set(0.8, hoch ? 1.7 : 1.5, -10.8 + u * 1.6);
          kamBlick.set(-6, 0.9, MathUtils.lerp(-8.5, -4.5, u));
          rate = 2.4;
          fov = hoch ? 54 : 40;
        } else if (r.ergebnis === 'spare' && st > 0.5) {
          // Spare: kürzer, die rechte Tribüne von etwas weiter unten.
          kamZiel.set(-0.7, hoch ? 1.25 : 1.1, -11.5);
          kamBlick.set(6, 0.8, -7);
          rate = 2.8;
          fov = hoch ? 54 : 40;
        } else if (r.ergebnis === 'rinne') {
          // Rinne: tief und frontal auf die Kegel, die alle noch stehen und sich freuen.
          const u = glatt(st / 1.8);
          kamZiel.set(0, hoch ? 0.5 : 0.36, MathUtils.lerp(-15.2, -16.0, u));
          kamBlick.set(0, 0.24, -18.6);
          rate = 2.4;
          fov = hoch ? 40 : 30;
        } else {
          kamZiel.set(-0.35, hoch ? 1.0 : 0.55, hoch ? -15.2 : -15.6);
          kamBlick.set(0, hoch ? 0.0 : 0.14, -18.75);
          rate = 1.6;
        }
        break;
      }
    }
  }
  if (Math.abs(cam.fov - fov) > 0.1) { cam.fov = sofort ? fov : MathUtils.damp(cam.fov, fov, nah ? 5 : 3, dt); cam.updateProjectionMatrix(); }
  if (!k.init || sofort) { cam.position.copy(kamZiel); k.blick.copy(kamBlick); k.init = true; cam.lookAt(k.blick); return; }
  cam.position.x = MathUtils.damp(cam.position.x, kamZiel.x, rate, dt);
  cam.position.y = MathUtils.damp(cam.position.y, kamZiel.y, rate, dt);
  cam.position.z = MathUtils.damp(cam.position.z, kamZiel.z, rate, dt);
  k.blick.x = MathUtils.damp(k.blick.x, kamBlick.x, rate * 1.3, dt);
  k.blick.y = MathUtils.damp(k.blick.y, kamBlick.y, rate * 1.3, dt);
  k.blick.z = MathUtils.damp(k.blick.z, kamBlick.z, rate * 1.3, dt);
  cam.lookAt(k.blick);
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
  bewege: (t: number, jubelt: number) => void;
}

function useFiguren(): Figuren {
  const [publikum, setPublikum] = useState<{ netz: InstancedMesh; quelle: Object3D; plaetze: { x: number; y: number; z: number; dreh: number; phase: number }[] } | null>(null);

  useEffect(() => {
    let aus = false;
    new GLTFLoader().load(ZUSCHAUER_URL, (gltf) => {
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
  useEffect(() => () => { if (publikum) { publikum.netz.dispose(); entsorge(publikum.quelle); } }, [publikum]);

  const o = useMemo(() => new Object3D(), []);
  return {
    knoten: publikum ? <primitive object={publikum.netz} /> : null,
    bewege(t, jubelt) {
      if (!publikum) return;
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
