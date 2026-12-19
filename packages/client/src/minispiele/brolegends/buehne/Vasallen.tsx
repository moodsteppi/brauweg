/**
 * BroLegends, Bühne: die Vasallen — kleine Pinguinritter (Tom, 08.12.2026: „die vom alten Icon", und am
 * 09.12.: „richtige Pinguine … richtige Ritter, noch viel besser animiert").
 *
 * Jeder Ritter ist ein richtiger Pinguin: Rumpf und Kopf in der Farbe seines Teams, weißer Bauch, weißes Gesicht
 * mit Augen und Schnabel, zwei Flossen, zwei Füße. Darüber die Rüstung: Stahlhelm mit Nasenschutz und Helmbusch,
 * ein Umhang in Teamfarbe. Nahkämpfer führen Schwert und Rundschild, Fernkämpfer eine Lanze mit Wimpel,
 * Belagerer tragen ein Kanonenrohr auf der Schulter.
 *
 * Bewegt wird alles von Hand, ohne Skelett: Beim Gehen watschelt der Körper von Fuß zu Fuß, die Füße setzen
 * abwechselnd vor (im Takt der wirklich gelaufenen Strecke, nicht der Uhr), die Flossen schwingen gegenläufig,
 * Umhang und Helmbusch wehen nach. Im Stand atmet er und schaut sich um. Der Nahkämpfer holt aus und schlägt
 * zu, der Fernkämpfer stößt die Lanze vor, der Belagerer fängt den Rückstoß ab. Neue Ritter wachsen aus dem
 * Boden, gefallene kippen nach hinten um.
 *
 * Seit dem 19.12.2026 (Tom: „Vasallen aufwerten") tragen sie das gemalte Wappen ihres Teams — auf dem Umhang und,
 * beim Nahkämpfer, auf dem Schild — und der Helm ist aus bereiftem, genietetem Stahl
 * (`bilder/effekte/wappen-blau`, `wappen-rot`, `stahl`).
 *
 * Alles in Instanznetzen: dreizehn Zeichenaufrufe für die ganze Schar, egal wie viele Ritter stehen.
 */

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, Euler, type InstancedMesh, Matrix4, Quaternion, SRGBColorSpace, type Texture, TextureLoader, Vector3 } from 'three';

import { effektUrl } from '../bilder';
import { istBegleiterTyp } from '../kern/begleiter';
import type { Wellentyp, Welt } from '../kern/welt';
import { TEAMFARBE } from '../zielhilfe';
import { flughoehe } from './huepfer';
import { zeige } from './sichtbar';

type WeltRef = React.RefObject<Welt>;

const MAX = 72;
/** Körperfarben wie die Pinguine im alten Brauweg-Icon: kräftig Blau gegen Rot, je Typ leicht abgesetzt. */
const KOERPER = [
  { nah: '#2f6fe0', fern: '#19a7b8', belagerer: '#5a3fd0' },
  { nah: '#f04a2e', fern: '#f08a1c', belagerer: '#c0283c' },
] as const;
const GROSS: Record<Wellentyp, number> = { nah: 0.95, fern: 0.86, belagerer: 1.32 };
const STURZ_DAUER = 0.75;
/** Der Schild steht schräg nach vorn außen: so weit ist er um die Hochachse gedreht, und dorthin zeigt seine Vorderseite. */
const SCHILD_DREH = 0.5;
const SCHILD_VOR = { x: -Math.cos(SCHILD_DREH), z: Math.sin(SCHILD_DREH) };

/** Ein Effektbild als Textur; `null`, wenn es fehlt — dann bleibt die Stelle einfarbig. */
function ladeBild(name: string): Texture | null {
  const url = effektUrl(name);
  if (!url) return null;
  const t = new TextureLoader().load(url);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const WEISS = new Color('#ffffff');
const STAHL = new Color('#cfd8e2');
const GOLD = new Color('#f2c55c');
const HOLZ = new Color('#8a5a2b');
const EISEN = new Color('#39424d');
/** Das Stahlbild ist mittelgrau gemalt; auf dem Helm wird es auf das Doppelte aufgehellt, sonst steht er dunkel im Schnee. */
const STAHL_HELL = new Color().setRGB(2.3, 2.3, 2.4);

/** Was die Bühne sich je Ritter merkt: Schrittfolge, Tempo, Alter — und nach dem Tod der Sturz. */
interface Gang {
  x: number;
  z: number;
  rich: number;
  team: 0 | 1;
  typ: Wellentyp;
  schritt: number;
  lauf: number;
  alter: number;
  sturz: number;
  bild: number;
}

const EINS = new Matrix4();
const basis = new Matrix4();
const glied = new Matrix4();
const lokal = new Matrix4();
const aus = new Matrix4();
const ort = new Vector3();
const mass = new Vector3();
const dreh = new Quaternion();
const winkel = new Euler();

/** Eine Matrix aus Ort, Drehung (erst um Z, dann X, dann Y) und Maß — relativ zu `eltern`. */
function setze(ziel: Matrix4, eltern: Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number): Matrix4 {
  lokal.compose(ort.set(x, y, z), dreh.setFromEuler(winkel.set(rx, ry, rz, 'YXZ')), mass.set(sx, sy, sz));
  return ziel.multiplyMatrices(eltern, lokal);
}

const weich = (t: number): number => t * t * (3 - 2 * t);
const zwischen = (t: number, a: number, b: number): number => Math.max(0, Math.min(1, (t - a) / (b - a)));

/** Schwerthieb über die Dauer des Schlags (0…1): ausholen, durchziehen, zurück in die Grundhaltung. */
function hieb(a: number): number {
  const ruhe = -0.85;
  if (a < 0) return ruhe;
  if (a < 0.3) return ruhe - 1.6 * weich(a / 0.3);
  if (a < 0.55) return -2.45 + 2.75 * weich(zwischen(a, 0.3, 0.55));
  return 0.3 + (ruhe - 0.3) * weich(zwischen(a, 0.55, 1));
}

export function Vasallen({ welt }: { welt: WeltRef }): React.JSX.Element {
  const rund = useRef<InstancedMesh>(null);
  const hell = useRef<InstancedMesh>(null);
  const auge = useRef<InstancedMesh>(null);
  const orange = useRef<InstancedMesh>(null);
  const helm = useRef<InstancedMesh>(null);
  const kiste = useRef<InstancedMesh>(null);
  const scheibe = useRef<InstancedMesh>(null);
  const rohr = useRef<InstancedMesh>(null);
  const schatten = useRef<InstancedMesh>(null);
  const tuchWappen = useRef<(InstancedMesh | null)[]>([null, null]);
  const schildWappen = useRef<(InstancedMesh | null)[]>([null, null]);
  const wappen = useMemo(() => [ladeBild('wappen-blau'), ladeBild('wappen-rot')], []);
  const stahl = useMemo(() => ladeBild('stahl'), []);
  const farben = useMemo(() => KOERPER.map((k) => ({ nah: new Color(k.nah), fern: new Color(k.fern), belagerer: new Color(k.belagerer) })), []);
  const dunkel = useMemo(() => KOERPER.map((k) => ({ nah: new Color(k.nah).multiplyScalar(0.62), fern: new Color(k.fern).multiplyScalar(0.62), belagerer: new Color(k.belagerer).multiplyScalar(0.62) })), []);
  const teamFarben = useMemo(() => TEAMFARBE.map((f) => new Color(f)), []);
  const tuch = useMemo(() => TEAMFARBE.map((f) => new Color(f).multiplyScalar(0.8)), []);
  const gaenge = useRef(new Map<number, Gang>());
  const lebend = useRef(new Set<number>());
  const bild = useRef(0);

  useFrame((s, dtRoh) => {
    const mRund = rund.current;
    const mHell = hell.current;
    const mAuge = auge.current;
    const mOrange = orange.current;
    const mHelm = helm.current;
    const mKiste = kiste.current;
    const mScheibe = scheibe.current;
    const mRohr = rohr.current;
    const mSchatten = schatten.current;
    if (!mRund || !mHell || !mAuge || !mOrange || !mHelm || !mKiste || !mScheibe || !mRohr || !mSchatten) return;
    const dt = Math.min(dtRoh, 0.05);
    const zeit = s.clock.elapsedTime;
    const w = welt.current;
    bild.current += 1;
    let nRund = 0;
    let nHell = 0;
    let nAuge = 0;
    let nOrange = 0;
    let nHelm = 0;
    let nKiste = 0;
    let nScheibe = 0;
    let nRohr = 0;
    let nSchatten = 0;
    const nTuch = [0, 0];
    const nSchild = [0, 0];
    const box = (m: Matrix4, f: Color): void => {
      if (nKiste >= MAX * 8) return;
      mKiste.setMatrixAt(nKiste, m);
      mKiste.setColorAt(nKiste, f);
      nKiste += 1;
    };
    const kugel = (m: Matrix4, f: Color): void => {
      mRund.setMatrixAt(nRund, m);
      mRund.setColorAt(nRund, f);
      nRund += 1;
    };

    const male = (g: Gang, id: number, schlag: number, treffer: boolean): void => {
      const { typ, team } = g;
      const gross = GROSS[typ];
      const lauf = g.lauf;
      const sc = Math.sin(g.schritt);
      const co = Math.cos(g.schritt);
      const fall = weich(Math.min(1, g.sturz / 0.55));
      // Aus dem Boden wachsen (mit einem kleinen Überschwinger) und am Ende des Sturzes versinken.
      const wuchs = Math.min(1, g.alter / 0.32);
      const mass0 = gross * (0.35 + 0.65 * (wuchs + Math.sin(wuchs * Math.PI) * 0.18)) * (1 - zwischen(g.sturz, 0.7, 1));
      const a = schlag > 0 ? 1 - schlag / 0.25 : -1;
      const stoss = a >= 0 ? Math.sin(a * Math.PI) : 0;
      const atmen = Math.sin(zeit * 2.2 + id) * 0.018 * (1 - lauf);
      const vor = stoss * (typ === 'nah' ? 0.32 : typ === 'fern' ? 0.14 : -0.3);
      const sx = Math.sin(g.rich);
      const cx = Math.cos(g.rich);
      const neigung = lauf * 0.1 + stoss * (typ === 'nah' ? 0.3 : typ === 'fern' ? 0.16 : -0.2) - fall * 1.5 - (treffer ? 0.12 : 0);
      setze(basis, EINS, g.x + sx * vor, Math.abs(sc) * 0.07 * lauf * gross + fall * 0.25 + flughoehe(id, zeit), g.z + cx * vor, neigung, g.rich, sc * 0.17 * lauf, mass0, mass0, mass0);
      const haut = treffer ? WEISS : farben[team]![typ];
      const flosse = treffer ? WEISS : dunkel[team]![typ];

      // Schatten: hält den Ritter am Boden.
      if (nSchatten < MAX) {
        lokal.compose(ort.set(g.x, 0.06, g.z), dreh.setFromEuler(winkel.set(-Math.PI / 2, 0, 0)), mass.setScalar(gross * 0.62 * (1 - fall * 0.4)));
        mSchatten.setMatrixAt(nSchatten, lokal);
        nSchatten += 1;
      }

      // Rumpf und Bauch
      kugel(setze(aus, basis, 0, 0.58, 0, 0, 0, 0, 0.86, 1.0 + atmen, 0.8), haut);
      mHell.setMatrixAt(nHell++, setze(aus, basis, 0, 0.53, 0.13, 0, 0, 0, 0.66, 0.84 + atmen, 0.62));

      // Füße: setzen abwechselnd vor und heben dabei ab.
      for (const seite of [-1, 1] as const) {
        const takt = seite * sc;
        mOrange.setMatrixAt(nOrange++, setze(aus, basis, seite * 0.2, 0.06 + Math.max(0, seite * co) * 0.11 * lauf, 0.1 + takt * 0.2 * lauf, -Math.max(0, seite * co) * 0.5 * lauf, seite * 0.25, 0, 0.27, 0.11, 0.42));
      }

      // Umhang: hängt am Rücken, weht beim Laufen nach hinten aus.
      setze(glied, basis, 0, 0.98, -0.3, 0.2 + lauf * 0.42 + Math.sin(g.schritt * 2 + 1) * 0.07 * lauf + stoss * 0.3, 0, 0, 1, 1, 1);
      box(setze(aus, glied, 0, -0.36, -0.02, 0, 0, 0, 0.62, 0.74, 0.04), tuch[team]!);
      // Das Wappen des Teams auf dem Umhang: eine Bildtafel dicht hinter dem Tuch, sie weht mit.
      const mTuch = tuchWappen.current[team];
      if (mTuch && nTuch[team]! < MAX) {
        mTuch.setMatrixAt(nTuch[team]!, setze(aus, glied, 0, -0.33, -0.046, 0, Math.PI, 0, 0.56, 0.56, 1));
        nTuch[team]! += 1;
      }

      // Kopf: schaut sich im Stand um, nickt beim Laufen mit.
      const umschau = Math.sin(zeit * 0.9 + id * 1.3) * 0.38 * (1 - lauf) * (a >= 0 ? 0 : 1);
      setze(glied, basis, 0, 1.13, 0.03, sc * 0.05 * lauf - stoss * 0.15, umschau, 0, 1, 1, 1);
      kugel(setze(aus, glied, 0, 0, 0, 0, 0, 0, 0.68, 0.66, 0.66), haut);
      mHell.setMatrixAt(nHell++, setze(aus, glied, 0, -0.03, 0.1, 0, 0, 0, 0.52, 0.5, 0.5));
      for (const seite of [-1, 1] as const) mAuge.setMatrixAt(nAuge++, setze(aus, glied, seite * 0.105, 0.035, 0.315, 0, 0, 0, 1, 1.25, 1));
      mOrange.setMatrixAt(nOrange++, setze(aus, glied, 0, -0.07, 0.36, 0.12, 0, 0, 0.17, 0.11, 0.27));
      mHelm.setMatrixAt(nHelm++, setze(aus, glied, 0, 0.09, -0.02, -0.16, 0, 0, 1, 1, 1));
      // Nasenschutz und Helmbusch
      box(setze(aus, glied, 0, 0.13, 0.34, -0.1, 0, 0, 0.05, 0.2, 0.035), STAHL);
      box(setze(aus, glied, 0, 0.44, -0.08, -0.35 - lauf * 0.3 + Math.sin(g.schritt * 2) * 0.08 * lauf, 0, 0, 0.07, 0.2, 0.36), teamFarben[team]!);

      // Linke Flosse — beim Nahkämpfer hält sie den Schild vor den Bauch.
      const schwung = sc * 0.55 * lauf;
      const links = typ === 'nah' ? -0.75 - stoss * 0.2 : typ === 'belagerer' ? -1.25 : -schwung;
      setze(glied, basis, -0.4, 0.84, 0, links, 0, -0.3 - (typ === 'nah' ? 0 : Math.abs(sc) * 0.12 * lauf), 1, 1, 1);
      kugel(setze(aus, glied, 0, -0.24, 0, 0, 0, 0, 0.15, 0.52, 0.3), flosse);
      if (typ === 'nah' && nScheibe < MAX * 2 - 1) {
        // Rundschild: Scheibe mit goldenem Rand, leicht nach außen gedreht; vorn das Wappen des Teams (fehlt das
        // Bild, bleibt der goldene Buckel).
        const schildY = 0.6 + Math.abs(sc) * 0.03 * lauf;
        setze(aus, basis, -0.46, schildY, 0.3, 0, SCHILD_DREH, Math.PI / 2, 1, 1, 1);
        mScheibe.setMatrixAt(nScheibe, aus);
        mScheibe.setColorAt(nScheibe++, treffer ? WEISS : GOLD);
        const mSchild = schildWappen.current[team];
        if (mSchild && wappen[team] && nSchild[team]! < MAX) {
          mSchild.setMatrixAt(nSchild[team]!, setze(aus, basis, -0.46 + SCHILD_VOR.x * 0.04, schildY, 0.3 + SCHILD_VOR.z * 0.04, 0, SCHILD_DREH - Math.PI / 2, 0, 0.64, 0.64, 1));
          nSchild[team]! += 1;
        } else {
          setze(aus, basis, -0.49, schildY, 0.33, 0, SCHILD_DREH, Math.PI / 2, 0.34, 1.5, 0.34);
          mScheibe.setMatrixAt(nScheibe, aus);
          mScheibe.setColorAt(nScheibe++, teamFarben[team]!);
        }
      }

      // Rechte Flosse mit der Waffe.
      if (typ === 'nah') {
        setze(glied, basis, 0.4, 0.84, 0, hieb(a) + schwung * 0.35, 0, 0.3, 1, 1, 1);
        kugel(setze(aus, glied, 0, -0.24, 0, 0, 0, 0, 0.15, 0.52, 0.3), flosse);
        box(setze(aus, glied, 0.02, -0.46, 0.46, 0, 0, 0, 0.055, 0.1, 0.78), STAHL);
        box(setze(aus, glied, 0.02, -0.46, 0.08, 0, 0, 0, 0.3, 0.07, 0.06), GOLD);
      } else if (typ === 'fern') {
        const wurf = a >= 0 ? weich(zwischen(a, 0, 0.4)) * (1 - weich(zwischen(a, 0.5, 1))) : 0;
        setze(glied, basis, 0.4, 0.84, 0, -0.55 - wurf * 0.9 + schwung * 0.25, 0, 0.3, 1, 1, 1);
        kugel(setze(aus, glied, 0, -0.24, 0, 0, 0, 0, 0.15, 0.52, 0.3), flosse);
        // Lanze: steht schräg, stößt beim Angriff nach vorn; oben Spitze und Wimpel.
        setze(glied, basis, 0.5, 0.62, 0.22 + wurf * 0.35, 0.22 + wurf * 1.05, 0, 0.06, 1, 1, 1);
        box(setze(aus, glied, 0, 0.42, 0, 0, 0, 0, 0.05, 1.75, 0.05), HOLZ);
        box(setze(aus, glied, 0, 1.36, 0, 0, Math.PI / 4, 0, 0.09, 0.24, 0.09), STAHL);
        box(setze(aus, glied, 0, 1.08, -0.2, 0, Math.sin(zeit * 7 + id) * 0.35, 0, 0.02, 0.2, 0.38), teamFarben[team]!);
      } else {
        setze(glied, basis, 0.4, 0.84, 0, -1.25, 0, 0.3, 1, 1, 1);
        kugel(setze(aus, glied, 0, -0.24, 0, 0, 0, 0, 0.15, 0.52, 0.3), flosse);
        // Kanonenrohr auf der Schulter, mit goldenem Mündungsring; der Rückstoß schiebt es zurück.
        if (nRohr < MAX - 1) {
          setze(glied, basis, 0.46, 1.08, 0.05 - stoss * 0.3, Math.PI / 2 - 0.3 - stoss * 0.14, 0, 0, 1, 1, 1);
          mRohr.setMatrixAt(nRohr, setze(aus, glied, 0, 0, 0, 0, 0, 0, 1, 1, 1));
          mRohr.setColorAt(nRohr++, EISEN);
          mRohr.setMatrixAt(nRohr, setze(aus, glied, 0, 0.57, 0, 0, 0, 0, 1.14, 0.1, 1.14));
          mRohr.setColorAt(nRohr++, GOLD);
        }
      }
    };

    const merk = gaenge.current;
    const da = lebend.current;
    da.clear();
    let gezeigt = 0;
    for (const v of w.vasallen) {
      // Begleiter zeichnet buehne/Begleiter.tsx.
      if (istBegleiterTyp(v.typ)) continue;
      da.add(v.id);
      if (gezeigt >= MAX || !zeige(w, v)) continue;
      let g = merk.get(v.id);
      if (!g) {
        g = { x: v.x, z: v.z, rich: v.rich, team: v.team as 0 | 1, typ: v.typ, schritt: v.id * 1.7, lauf: 0, alter: 0, sturz: 0, bild: 0 };
        merk.set(v.id, g);
      }
      // War er eine Weile außer Sicht, zählt der Sprung nicht als gelaufene Strecke.
      const weg = g.bild === bild.current - 1 ? Math.hypot(v.x - g.x, v.z - g.z) : 0;
      g.x = v.x;
      g.z = v.z;
      g.rich = v.rich;
      g.bild = bild.current;
      g.alter += dt;
      g.lauf += (Math.min(1, weg / Math.max(dt, 1e-3) / 2.4) - g.lauf) * Math.min(1, dt * 9);
      g.schritt += Math.min(weg, 0.4) * 7.2;
      male(g, v.id, v.schlag, v.treffer > 0);
      gezeigt += 1;
    }
    // Gefallene: kippen um, wo sie zuletzt zu sehen waren. Wer außer Sicht starb, verschwindet einfach.
    for (const [id, g] of merk) {
      if (da.has(id)) continue;
      if (g.sturz === 0 && g.bild < bild.current - 1) {
        merk.delete(id);
        continue;
      }
      g.sturz += dt / STURZ_DAUER;
      g.lauf *= 0.8;
      if (g.sturz >= 1 || gezeigt >= MAX) merk.delete(id);
      else {
        male(g, id, 0, false);
        gezeigt += 1;
      }
    }

    mRund.count = nRund;
    mHell.count = nHell;
    mAuge.count = nAuge;
    mOrange.count = nOrange;
    mHelm.count = nHelm;
    mKiste.count = nKiste;
    mScheibe.count = nScheibe;
    mRohr.count = nRohr;
    mSchatten.count = nSchatten;
    for (const m of [mRund, mHell, mAuge, mOrange, mHelm, mKiste, mScheibe, mRohr, mSchatten]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    for (const team of [0, 1] as const) {
      for (const [m, n] of [[tuchWappen.current[team], nTuch[team]!], [schildWappen.current[team], nSchild[team]!]] as const) {
        if (!m) continue;
        m.count = n;
        m.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <>
      <instancedMesh ref={schatten} args={[undefined, undefined, MAX]} frustumCulled={false} renderOrder={2}>
        <circleGeometry args={[1, 20]} />
        <meshBasicMaterial color="#06121f" transparent opacity={0.28} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={rund} args={[undefined, undefined, MAX * 4]} frustumCulled={false}>
        <sphereGeometry args={[0.5, 16, 12]} />
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={hell} args={[undefined, undefined, MAX * 2]} frustumCulled={false}>
        <sphereGeometry args={[0.5, 14, 10]} />
        <meshLambertMaterial color="#fffdf5" />
      </instancedMesh>
      <instancedMesh ref={auge} args={[undefined, undefined, MAX * 2]} frustumCulled={false}>
        <sphereGeometry args={[0.042, 8, 6]} />
        <meshBasicMaterial color="#10141c" />
      </instancedMesh>
      <instancedMesh ref={orange} args={[undefined, undefined, MAX * 3]} frustumCulled={false}>
        <sphereGeometry args={[0.5, 10, 8]} />
        <meshLambertMaterial color="#ff8a1c" />
      </instancedMesh>
      <instancedMesh ref={helm} args={[undefined, undefined, MAX]} frustumCulled={false}>
        <sphereGeometry args={[0.365, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        {stahl ? <meshLambertMaterial map={stahl} color={STAHL_HELL} /> : <meshStandardMaterial color="#cfd8e2" metalness={0.65} roughness={0.3} />}
      </instancedMesh>
      <instancedMesh ref={kiste} args={[undefined, undefined, MAX * 8]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={scheibe} args={[undefined, undefined, MAX * 2]} frustumCulled={false}>
        <cylinderGeometry args={[0.36, 0.36, 0.07, 16]} />
        <meshStandardMaterial metalness={0.35} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={rohr} args={[undefined, undefined, MAX]} frustumCulled={false}>
        <cylinderGeometry args={[0.15, 0.19, 1.2, 12]} />
        <meshStandardMaterial metalness={0.5} roughness={0.5} />
      </instancedMesh>
      {([0, 1] as const).map((team) =>
        wappen[team] ? (
          <instancedMesh
            key={`tuch${team}`}
            ref={(m) => {
              tuchWappen.current[team] = m;
            }}
            args={[undefined, undefined, MAX]}
            frustumCulled={false}
          >
            <planeGeometry args={[1, 1]} />
            <meshLambertMaterial map={wappen[team]} />
          </instancedMesh>
        ) : null,
      )}
      {([0, 1] as const).map((team) =>
        wappen[team] ? (
          <instancedMesh
            key={`schild${team}`}
            ref={(m) => {
              schildWappen.current[team] = m;
            }}
            args={[undefined, undefined, MAX]}
            frustumCulled={false}
          >
            <circleGeometry args={[0.5, 20]} />
            <meshLambertMaterial map={wappen[team]} />
          </instancedMesh>
        ) : null,
      )}
    </>
  );
}
