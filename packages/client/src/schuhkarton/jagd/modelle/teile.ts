/**
 * Die neun Teile, aus denen gebaut wird: Geschirr und Kram aus der Schublade, für die Menschen riesig.
 *
 *   const t = baueTeile({ guete });          alles, was lose in der Arena liegt
 *   szene.add(t.gruppe);
 *   t.zustand(sicht.teile);                  bei jedem Stand vom Server, auch in jedem Bild erlaubt
 *   t.aktualisieren(dt);
 *
 *   baueTeil('brett', { guete })             ein einzelnes: in der Hand, auf dem Zugwagen, im Automaten
 *   teilsymbol('brett')                      dasselbe als kleines Bild für die Anzeige
 *
 * Kosten: ein Zeichenaufruf je vorhandener Art, egal wie viele daliegen, und einer für alle Lichtflecken.
 */
import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3,
} from 'three';

import type { Bauart, Guete, Modell } from '../../modelle/schnittstellen';
import { FARBE as F } from '../../modelle/werkbank/farben';
import { kugel, platte, oval, quader, schlauch, walze, type Punkt } from '../../modelle/werkbank/netz';
import { Werkbank } from '../../modelle/werkbank/werkbank';
import { ballonform, hakenform, klammer, plus, reif, rundbatterie, spirale, stiel, stielton, TEILFARBE, gestellt, type Lege } from './basteln/formen';
import { gibBastelstoff, nimmBastelstoff } from './basteln/stoff';

export { TEILFARBE };
export { teilsymbol, teilsymbolAdresse } from './basteln/symbole';

/** Dieselben Namen wie im Regelkern (jagd/typen.ts). */
export type TeilArt = 'brett' | 'schnur' | 'klammer' | 'feder' | 'haken' | 'klebeband' | 'batterie' | 'ballon' | 'knopf';
export const TEILARTEN: readonly TeilArt[] = ['brett', 'schnur', 'klammer', 'feder', 'haken', 'klebeband', 'batterie', 'ballon', 'knopf'];

/** Ein loses Teil. x, y, z ist der Punkt, auf dem es liegt; y steigt mit der Ebene. */
export interface Teillage {
  id: number;
  art: TeilArt;
  x: number;
  y: number;
  z: number;
  /** Sekunden, bis es verschwindet. Fehlt die Angabe, blinkt es nie. */
  rest?: number;
}
export interface Teilemodell extends Modell {
  gruppe: Group;
  /** Alle losen Teile auf einmal. Wer fehlt, wurde aufgehoben oder ist weg. */
  zustand: (teile: readonly Teillage[]) => void;
}
export interface Teilmodell extends Modell {
  gruppe: Group;
  masse: { b: number; t: number; h: number };
  /** `blinkt`, kurz bevor es verschwindet. */
  zustand: (name: 'liegt' | 'blinkt') => void;
}

/** So lange vor dem Verschwinden blinkt ein Teil. */
export const BLINKDAUER = 8;

// ------------------------------------------------------------------ Formen

/** Alle Teile sind um ihre Mitte gebaut, damit sie sich beim Schweben um sich selbst drehen. */
const PLAENE: Record<TeilArt, (lege: Lege, n: (hoch: number) => number, fein: boolean) => void> = {
  brett: (lege, n) => {
    const l = 1.3;
    lege(stiel(0.34, l, 0.075, n(4) > 5 ? 4 : 3), stielton(l), [0, -0.0375, 0]);
    for (const [x, z, lang] of [[-0.06, 0.1, 0.5], [0.07, 0.24, 0.34]] as const) lege(quader(0.016, 0.004, lang, 0.001), F.holzHell, [x, 0.037, z], { linie: 0 });
  },
  schnur: (lege, n) => {
    lege(kugel(0.225, 0.21, 0.225, n(16)), TEILFARBE.schnur, [0, 0, 0]);
    // Drei Wicklungen in Hell und Dunkel: Aus der Höhe ist es sonst ein Ball.
    for (const [r, drehung, ton, dick] of [[0.222, [0.5, 0, 0.35], F.creme, 0.03], [0.226, [-0.75, 0, 0.5], F.terrakottaTief, 0.026], [0.222, [0.2, 0, -1.05], F.creme, 0.028]] as const) {
      const kreis = Array.from({ length: 10 }, (_, k): Punkt => [Math.sin((k / 10) * Math.PI * 2) * r, 0, Math.cos((k / 10) * Math.PI * 2) * r]);
      lege(schlauch(kreis, dick, n(6), n(20), true), ton, [0, 0, 0], { dreh: drehung, linie: 0 });
    }
    lege(schlauch([[0.14, -0.15, 0.08], [0.27, -0.2, 0.14], [0.36, -0.15, 0.02], [0.46, -0.2, 0.1]], 0.028, n(6), n(10)), TEILFARBE.schnur, [0, 0, 0]);
  },
  klammer: (lege, n) => klammer(gestellt(lege, [0, 0, 0], [0, 0, Math.PI / 2], 0.72), n),
  feder: (lege, n) => { lege(spirale(0.17, 0.52, 0.036, 3.5, n(7), n(14)), TEILFARBE.feder, [0, -0.26, 0]); },
  haken: (lege, n) => hakenform(gestellt(lege, [-0.12, -0.3, 0], [0, 0, 0], 0.62), n),
  klebeband: (lege, n) => {
    lege(reif(0.15, 0.275, 0.17, n(22), 0.016), TEILFARBE.klebeband, [0, -0.085, 0]);
    lege(reif(0.125, 0.158, 0.176, n(16), 0.006), F.pappe, [0, -0.088, 0], { linie: 0.5 });
    // Abstehendes Ende, sonst ist es ein Armreif.
    lege(quader(0.3, 0.165, 0.022, 0.006), '#f3cc62', [0.13, -0.0825, 0.268], { dreh: [0, -0.12, 0] });
  },
  batterie: (lege, n) => { const g = gestellt(lege, [0, -0.29, 0]); rundbatterie(g, n, 0.155, 0.54); plus(g, 0.155, 0.54); },
  ballon: (lege, n) => {
    ballonform(gestellt(lege, [0, 0.42, 0]), n, 0.33);
    lege(schlauch([[0, 0.42, 0], [0.05, 0.26, 0.03], [-0.04, 0.1, -0.02], [0, -0.1, 0]], 0.014, 5, n(9)), F.creme, [0, 0, 0]);
    // Ein Stein am Band hält ihn; ohne ihn schwebte der Ballon ohne Grund am Fleck.
    lege(kugel(0.1, 0.075, 0.09, n(9), 5), F.metallTief, [0, -0.13, 0]);
  },
  knopf: (lege, n, fein) => {
    // Knöpfe liegen zu Dutzenden herum und sind am Handy kaum größer als ein Fingernagel.
    const ecken = fein ? n(20) : 9;
    lege(platte(oval(0.165, 0.165, ecken), 0.05, 0.012), TEILFARBE.knopf, [0, -0.03, 0], fein ? {} : { linie: 0 });
    lege(reif(0.145, 0.205, 0.08, ecken, 0.02), TEILFARBE.knopf, [0, -0.04, 0]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) lege(walze(0.03, 0.01, 6), F.tinte, [x * 0.055, 0.016, z * 0.055], { linie: 0 });
    // Zwei Fäden im Kreuz, von unten sieht man sie auch
    lege(quader(0.16, 0.012, 0.02, 0.003), F.creme, [0, 0.022, 0], { dreh: [0, Math.PI / 4, 0], linie: 0 });
  },
};

/** Wie es über dem Fleck steht: Höhe der Mitte, Neigung zum Betrachter und Umdrehungen. */
interface Schwebe { hoch: number; neigung: Punkt; dreh: number; wippt: number; licht: number; blick?: number }
const SCHWEBE: Record<TeilArt, Schwebe> = {
  // Große Teile liegen. Nur was klein ist, schwebt und dreht sich.
  brett: { hoch: 0.1, neigung: [0.05, 0, 0.04], dreh: 0, wippt: 0, licht: 0.85 },
  // Der Ballon dreht sich nicht, sein Glanzfleck soll dem Betrachter zugewandt bleiben.
  ballon: { hoch: 0.205, neigung: [0, 0, 0], dreh: 0, wippt: 0.09, licht: 0.58, blick: 0 },
  schnur: { hoch: 0.34, neigung: [0.1, 0, 0], dreh: 0.7, wippt: 0, licht: 0.52 },
  klammer: { hoch: 0.36, neigung: [0.55, 0, 0], dreh: 0.8, wippt: 0, licht: 0.52 },
  feder: { hoch: 0.4, neigung: [0.75, 0, 0], dreh: 0.8, wippt: 0, licht: 0.5 },
  haken: { hoch: 0.4, neigung: [-0.75, 0, 0], dreh: 0.8, wippt: 0, licht: 0.52 },
  klebeband: { hoch: 0.36, neigung: [0.5, 0, 0], dreh: 0.8, wippt: 0, licht: 0.52 },
  batterie: { hoch: 0.38, neigung: [0.7, 0, 0], dreh: 0.8, wippt: 0, licht: 0.5 },
  knopf: { hoch: 0.24, neigung: [0.6, 0, 0], dreh: 1.1, wippt: 0, licht: 0.4 },
};

// ------------------------------------------------------------------ geteilte Geometrie

interface Muster { geometrie: BufferGeometry; nutzer: number }
const lager = new Map<string, Muster>();
function nimmMuster(art: TeilArt, guete: Guete): BufferGeometry {
  const name = `${art}|${guete}`;
  let m = lager.get(name);
  if (!m) {
    const w = new Werkbank(guete === 'hoch');
    PLAENE[art]((form, ton, ort, rest) => { w.lege(form, ton, ort, rest); }, (hoch) => (w.fein ? hoch : Math.max(5, Math.round(hoch * 0.62))), w.fein);
    lager.set(name, (m = { geometrie: w.netz.geometrie(false), nutzer: 0 }));
  }
  m.nutzer++;
  return m.geometrie;
}
function gibMuster(art: TeilArt, guete: Guete): void {
  const name = `${art}|${guete}`, m = lager.get(name);
  if (!m || --m.nutzer > 0) return;
  m.geometrie.dispose();
  lager.delete(name);
}

/** Runder Lichtfleck mit Halbmesser 1: in der Mitte hell, dann ein farbiger Ring, außen verlaufend. */
function lichtfleck(ecken: number): BufferGeometry {
  const ringe: [r: number, hell: number, deckung: number][] = [[0, 1, 0.62], [0.55, 1, 0.5], [0.68, 0, 0.72], [0.8, 0, 0.72], [1, 0, 0]];
  const p: number[] = [], c: number[] = [], i: number[] = [];
  for (const [r, hell, deckung] of ringe) for (let k = 0; k < ecken; k++) {
    const w = (k / ecken) * Math.PI * 2;
    p.push(Math.sin(w) * r, 0, Math.cos(w) * r);
    // Werte über 1 bleichen die Farbe des Teils aus; so genügt eine Farbe je Fleck.
    const f = 1 + hell * 1.6;
    c.push(f, f, f, deckung);
  }
  for (let r = 0; r + 1 < ringe.length; r++) for (let k = 0; k < ecken; k++) {
    const a = r * ecken + k, b = r * ecken + ((k + 1) % ecken);
    if (r > 0) i.push(a, a + ecken, b);
    i.push(b, a + ecken, b + ecken);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(c), 4));
  g.setIndex(i);
  return g;
}

// ------------------------------------------------------------------ alle losen Teile

interface Loses extends Teillage { alter: number; weg: number; takt: number }
/** So schnell ploppt ein Teil auf, und so lange fliegt es beim Aufheben noch hoch. */
const AUFGEHEN = 0.28, ABHEBEN = 0.16;

/** Blinktakt: Beginnt mit gut einem Mal je Sekunde und wird bis zum Ende viermal so schnell. */
const blinktempo = (rest: number): number => 1.2 + 3.2 * (1 - Math.max(0, rest) / BLINKDAUER);

/** Federt über das Ziel hinaus und kommt zurück. */
const plopp = (s: number): number => { const u = Math.min(1, s) - 1; return 1 + 2.6 * u * u * u + 1.6 * u * u; };

export function baueTeile({ guete }: Bauart): Teilemodell {
  const gruppe = new Group(), stoff = nimmBastelstoff();
  gruppe.name = 'teile';
  const fleckform = lichtfleck(guete === 'hoch' ? 32 : 12);
  const fleckstoff = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  const reihe = (geometrie: BufferGeometry, material: InstancedMesh['material'], platz: number): InstancedMesh => {
    const n = new InstancedMesh(geometrie, material, platz);
    n.instanceMatrix.setUsage(DynamicDrawUsage);
    n.count = 0;
    n.visible = false;
    // Die Hülle eines InstancedMesh rechnet three nur einmal aus; danach fielen verschobene Teile am Bildrand weg.
    n.frustumCulled = false;
    gruppe.add(n);
    return n;
  };
  const teilreihe = (art: TeilArt, geometrie: BufferGeometry, platz: number): InstancedMesh => {
    const n = reihe(geometrie, stoff.farbe, platz);
    n.name = `teile-${art}`;
    n.castShadow = n.receiveShadow = true;
    n.customDepthMaterial = stoff.schatten;
    return n;
  };
  const fleckreihe = (platz: number): InstancedMesh => {
    const n = reihe(fleckform, fleckstoff, platz);
    n.name = 'teile-licht';
    n.renderOrder = 1;
    return n;
  };
  const reihen = new Map(TEILARTEN.map((art) => [art, teilreihe(art, nimmMuster(art, guete), 12)]));
  let flecken = fleckreihe(40);
  const farben = Object.fromEntries(TEILARTEN.map((a) => [a, new Color(TEILFARBE[a])])) as Record<TeilArt, Color>;
  // Die Batterie ist fast schwarz; ihr Licht nimmt die Farbe der Kappe, sonst läge ein Schatten statt eines Lichts da.
  farben.batterie.set('#e08a3c');
  farben.haken.set('#b0558a');

  const da = new Map<number, Loses>(), gesehen = new Set<number>();
  const m = new Matrix4(), ort = new Vector3(), mass = new Vector3(), q = new Quaternion(), kipp = new Quaternion(), e = new Euler();
  let zeit = 0, weg = false, erster = true;

  function setze(): void {
    const zahl = Object.fromEntries(TEILARTEN.map((a) => [a, 0])) as Record<TeilArt, number>;
    for (const t of da.values()) zahl[t.art]++;
    for (const [art, alt] of reihen) if (zahl[art] > alt.instanceMatrix.count) {
      reihen.set(art, teilreihe(art, alt.geometry, zahl[art] * 2));
      alt.removeFromParent();
      alt.dispose();
    }
    if (da.size > flecken.instanceMatrix.count) {
      flecken.removeFromParent();
      flecken.dispose();
      flecken = fleckreihe(da.size * 2);
    }

    const nr = Object.fromEntries(TEILARTEN.map((a) => [a, 0])) as Record<TeilArt, number>;
    let f = 0;
    for (const t of da.values()) {
      const s = SCHWEBE[t.art], phase = t.id * 2.399;
      const auf = plopp(t.alter / AUFGEHEN), ab = Math.min(1, t.weg / ABHEBEN);
      const blinkt = t.rest !== undefined && t.rest < BLINKDAUER, aus = blinkt && t.takt % 1 > 0.62;
      // Beim Blinken schrumpft das Teil auf einen Rest, statt ganz zu fehlen: Sonst greift man daneben.
      const gross = Math.max(0.001, auf * (1 - ab) * (aus ? 0.35 : 1));
      const hub = s.dreh > 0 && s.wippt === 0 ? Math.sin(zeit * 2.1 + phase) * 0.045 : 0;
      e.set(...s.neigung);
      kipp.setFromEuler(e);
      e.set(Math.sin(zeit * 1.3 + phase) * s.wippt, (s.blick ?? phase) + zeit * s.dreh, Math.cos(zeit * 1.1 + phase) * s.wippt);
      q.setFromEuler(e).multiply(kipp);
      ort.set(t.x, t.y + s.hoch * Math.min(1, auf) + hub + ab * 0.7, t.z);
      const n = reihen.get(t.art)!;
      n.setMatrixAt(nr[t.art]++, m.compose(ort, q, mass.setScalar(gross)));

      const puls = 1 + 0.07 * Math.sin(zeit * 3 + phase);
      ort.set(t.x, t.y + 0.02, t.z);
      flecken.setMatrixAt(f, m.compose(ort, q.identity(), mass.setScalar(Math.max(0.001, s.licht * puls * Math.min(1, auf) * (1 - ab) * (aus ? 0.7 : 1)))));
      flecken.setColorAt(f++, farben[t.art]);
    }
    for (const [art, n] of reihen) {
      n.count = nr[art];
      n.visible = n.count > 0;
      n.instanceMatrix.needsUpdate = true;
    }
    flecken.count = f;
    flecken.visible = f > 0;
    flecken.instanceMatrix.needsUpdate = true;
    if (flecken.instanceColor) flecken.instanceColor.needsUpdate = true;
  }

  return {
    gruppe,
    zustand(teile) {
      if (weg) return;
      gesehen.clear();
      for (const t of teile) {
        gesehen.add(t.id);
        const alt = da.get(t.id);
        // Kommt eine Kennung mit anderer Art zurück, ist es ein neues Teil.
        if (alt && alt.art === t.art && alt.weg === 0) { alt.x = t.x; alt.y = t.y; alt.z = t.z; alt.rest = t.rest; }
        // Was beim ersten Stand schon liegt, liegt einfach da: Wer wiederkommt, soll keinen Regen aus Teilen sehen.
        else da.set(t.id, { id: t.id, art: t.art, x: t.x, y: t.y, z: t.z, rest: t.rest, alter: erster ? 9 : 0, weg: 0, takt: 0 });
      }
      erster = false;
      for (const t of da.values()) if (!gesehen.has(t.id) && t.weg === 0) t.weg = 1e-4;
      setze();
    },
    aktualisieren(dt) {
      if (weg || !(dt > 0)) return;
      zeit += dt;
      for (const t of da.values()) {
        t.alter += dt;
        if (t.weg > 0 && (t.weg += dt) >= ABHEBEN) { da.delete(t.id); continue; }
        if (t.rest === undefined) continue;
        t.rest = Math.max(0, t.rest - dt);
        t.takt = t.rest < BLINKDAUER ? t.takt + Math.min(dt, 0.1) * blinktempo(t.rest) : 0;
      }
      setze();
    },
    entsorgen() {
      if (weg) return;
      weg = true;
      for (const [art, n] of reihen) { n.dispose(); gibMuster(art, guete); }
      flecken.dispose();
      fleckform.dispose();
      fleckstoff.dispose();
      gibBastelstoff();
      gruppe.clear();
    },
  };
}

/** Ein einzelnes Teil ohne Lichtfleck und ohne Schweben. Ursprung ist die Mitte der Unterkante. */
export function baueTeil(art: TeilArt, { guete }: Bauart): Teilmodell {
  const gruppe = new Group(), stoff = nimmBastelstoff(), geometrie = nimmMuster(art, guete), netz = new Mesh(geometrie, stoff.farbe);
  gruppe.name = `teil-${art}`;
  geometrie.computeBoundingBox();
  const { min, max } = geometrie.boundingBox!;
  netz.position.y = -min.y;
  netz.castShadow = netz.receiveShadow = true;
  netz.customDepthMaterial = stoff.schatten;
  gruppe.add(netz);
  let blinkt = false, takt = 0, weg = false;
  return {
    gruppe,
    masse: { b: max.x - min.x, t: max.z - min.z, h: max.y - min.y },
    zustand(name) { if (blinkt !== (name === 'blinkt')) { blinkt = !blinkt; takt = 0; netz.visible = true; } },
    aktualisieren(dt) {
      if (weg || !blinkt || !(dt > 0)) return;
      takt += dt * 3;
      netz.visible = takt % 1 < 0.62;
    },
    entsorgen() {
      if (weg) return;
      weg = true;
      gibMuster(art, guete);
      gibBastelstoff();
    },
  };
}
