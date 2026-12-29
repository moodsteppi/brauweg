/**
 * Das Marmeladenglas, in dem die Gefangenen sitzen.
 *
 *   const g = baueGlas({ guete });
 *   g.zustand('leer');  g.zustand('besetzt');
 *   g.zustand('aufschrauben', { fortschritt: 0.4 });
 *   g.zustand('springt_auf');                          klappt weg und bleibt offen, wie `leer`
 *   g.zustand('besetzt', { risse: 0.5 });              so viele Sprünge hat der Gefangene schon hineingeschlagen
 *
 * Ursprung ist die Mitte der Unterkante, vorn ist +z: Dorthin schaut das Alien, der Deckel klappt nach hinten.
 * Die Figur stellt die Szene selbst hinein: auf `GLASINNEN.boden`, am besten auf einen der `GLASPLAETZE`.
 *
 * Kosten: zwei Zeichenaufrufe, einer für Glas und Folie, einer für alles Feste; keiner, solange die Kamera es nicht sieht.
 */
import { Bone, Group, Matrix4, Skeleton, SkinnedMesh, Sphere, Vector3, type BufferGeometry, type Material } from 'three';

import { FARBE as F } from '../../modelle/werkbank/farben';
import { dreh, quader, walze, type Form, type Punkt } from '../../modelle/werkbank/netz';
import { Werkbank } from '../../modelle/werkbank/werkbank';
import type { Bauart, Guete, Modell } from '../../modelle/schnittstellen';
import { federnd, gestellt, KLEBEBAND, reif, weich, type Lege } from './glasform';
import { baueGlasstoff, gibRandstoff, nimmRandstoff } from './glasstoff';
import { Blickfeld, Sichtgruppe } from './raumblick';

export type Glaslage = 'leer' | 'besetzt' | 'aufschrauben' | 'springt_auf';
export const GLASLAGEN: readonly Glaslage[] = ['leer', 'besetzt', 'aufschrauben', 'springt_auf'];
export interface Glasmodell extends Modell {
  gruppe: Group;
  /** Darf in jedem Bild gerufen werden; `fortschritt` 0 bis 1 zählt nur beim Aufschrauben. */
  zustand: (lage: Glaslage, angaben?: { fortschritt?: number; /** 0 bis 1 */ risse?: number }) => void;
}
/** Wo die Figur stehen darf. */
export const GLASINNEN = { boden: 0.07, radius: 0.5 } as const;
/**
 * Plätze für einen bis fünf Gefangene. Alle stehen möglichst hinter der Mitte: Das Alien schaut steil von vorn
 * herab, und nur dort sieht es sie durch die Folie statt hinter dem Deckelring. Zu viert und fünft stehen sie auf Lücke.
 */
export const GLASPLAETZE: readonly (readonly (readonly [x: number, z: number])[])[] = [
  [], [[0, -0.2]], [[-0.27, -0.2], [0.27, -0.2]], [[-0.32, -0.05], [0.32, -0.05], [0, -0.42]],
  [[-0.42, 0.04], [0.42, 0.04], [-0.245, -0.42], [0.245, -0.42]],
  [[-0.43, -0.08], [0.43, -0.08], [-0.247, 0.38], [0.247, 0.38], [0, -0.42]],
];

// So niedrig, wie es über einer 1,1 m hohen Figur mit Mütze geht: Jeder Zentimeter mehr schiebt den Ring vor ihr Gesicht.
const HALS = 1.24, DECKEL: Punkt = [0, HALS + 0.03, 0], ANGEL: Punkt = [0, HALS + 0.05, -0.78], OFFEN = 1.85;

// ------------------------------------------------------------------ Formen

/** Nimmt die Kappen weg, die ein Drehkörper oben und unten bekommt: Ein Glas ist oben offen. */
function offen(f: Form): Form {
  const pol = f.p.length - 2, i: number[] = [];
  for (let k = 0; k < f.i.length; k += 3) if (f.i[k]! < pol && f.i[k + 1]! < pol && f.i[k + 2]! < pol) i.push(f.i[k]!, f.i[k + 1]!, f.i[k + 2]!);
  return { p: f.p, n: f.n, i };
}
const PROFIL: readonly (readonly [r: number, y: number])[] = [[0.72, 0.03], [0.79, 0.12], [0.8, 0.45], [0.8, 0.85], [0.785, 1.02], [0.735, 1.15], [0.72, HALS], [0.72, HALS + 0.1]];
const weite = (y: number): number => {
  const k = Math.max(1, PROFIL.findIndex(([, h]) => h >= y)), [r0, y0] = PROFIL[k - 1]!, [r1, y1] = PROFIL[k]!;
  return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
};
/** Aufgemaltes Glanzlicht auf der Glaswand, an den Enden schmal. */
function glanz(winkel: number, breit: number, von: number, bis: number, lagen: number): Form {
  const p: Vector3[] = [], n: Vector3[] = [], i: number[] = [];
  for (let k = 0; k <= lagen; k++) {
    const s = k / lagen, y = von + (bis - von) * s, r = weite(y) + 0.006, b = breit * Math.sin(Math.PI * (0.12 + 0.76 * s)) ** 0.5;
    for (const e of [-1, 1]) {
      const w = winkel + e * b, v = new Vector3(Math.sin(w), 0, Math.cos(w));
      n.push(v);
      p.push(v.clone().multiplyScalar(r).setY(y));
    }
    if (k < lagen) i.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
  }
  return { p, n, i };
}
/** Leicht gewölbte Folie. Nur eine Lage: Zwei übereinander trübten den Blick auf die Figur. */
function folie(r: number, ecken: number): Form {
  const p = [new Vector3(0, 0.05, 0)], n = [new Vector3(0, 1, 0)], i: number[] = [];
  for (let k = 0; k < ecken; k++) {
    const w = (k / ecken) * Math.PI * 2;
    p.push(new Vector3(Math.sin(w) * r, 0, Math.cos(w) * r));
    n.push(new Vector3(Math.sin(w) * 0.25, 1, Math.cos(w) * 0.25).normalize());
    i.push(0, k + 1, ((k + 1) % ecken) + 1);
  }
  return { p, n, i };
}

/** So viele Sprünge gibt es; jeder hängt an einem eigenen Knochen und ist da, sobald der groß wird: So kosten sie keinen Zeichenaufruf. */
const SPRUENGE = 6;
/** Ein Sprung auf der Glaswand: Von einer Stelle laufen gezackte Strahlen weg. Immer derselbe zu derselben Nummer. */
function sprung(nr: number): Form {
  const p: Vector3[] = [], n: Vector3[] = [], i: number[] = [], mitte = (nr * 2.4 + 0.35) % (2 * Math.PI), hoch = 0.42 + ((nr * 0.37) % 0.5);
  const punkt = (w: number, y: number): number => {
    const v = new Vector3(Math.sin(w), 0, Math.cos(w));
    n.push(v);
    p.push(v.clone().multiplyScalar(weite(y) + 0.012).setY(y));
    return p.length - 1;
  };
  for (let s = 0; s < 6; s++) {
    const richtung = (s / 6) * 2 * Math.PI + nr, lang = 0.2 + ((s * 7 + nr * 3) % 5) * 0.045;
    let a: [number, number] | null = null;
    for (let k = 0; k <= 3; k++) {
      const t = k / 3, knick = k === 1 ? 0.35 : k === 2 ? -0.3 : 0, r = richtung + (s % 2 ? knick : -knick), dick = 0.022 * (1 - t) + 0.002;
      const w = mitte + (Math.cos(r) * lang * t) / 0.8, y = Math.min(HALS, Math.max(0.1, hoch + Math.sin(r) * lang * t)), dw = (-Math.sin(r) * dick) / 0.8, dy = Math.cos(r) * dick;
      const b: [number, number] = [punkt(w - dw, y - dy), punkt(w + dw, y + dy)];
      if (a) i.push(a[0], b[0], a[1], a[1], b[0], b[1]);
      a = b;
    }
  }
  return { p, n, i };
}

function baue(guete: Guete): { fest: BufferGeometry; klar: BufferGeometry } {
  const f = new Werkbank(guete === 'hoch'), k = new Werkbank(guete === 'hoch');
  const n = (hoch: number): number => (f.fein ? hoch : Math.max(6, Math.round(hoch * 0.62)));
  // Schlicht heißt ohne gebrochene Kanten: An den Rippen sind sie einen Zentimeter breit und kosteten ein Drittel des ganzen Glases.
  const auf = (w: Werkbank, knochen: number, schlicht = false): Lege => (form, ton, ort, rest) => {
    const e = schlicht ? form.knapp?.() : undefined;
    if (e) w.netz.lege(e.flaeche, ton, { ort, ...rest, knochen }, e.huelle); else w.lege(form, ton, ort, { ...rest, knochen });
  };
  const glas = auf(f, 0), deckel = gestellt(auf(f, 1), DECKEL), rippe = gestellt(auf(f, 1, true), DECKEL);

  // Heller Boden: Davor hebt sich die Figur auch auf dunkler Pappe ab.
  glas(walze(0.77, 0.065, n(24)), F.creme, [0, 0, 0]);
  glas(reif(0.71, 0.75, 0.04, n(24), 0.008), F.creme, [0, HALS - 0.01, 0], { linie: 0.7 });
  // Ein Streifen Klebeband hält den Deckel, wenn er offen steht.
  glas(quader(0.24, 0.16, 0.03, 0.008), KLEBEBAND, [0, HALS - 0.05, -0.745]);

  deckel(reif(0.685, 0.79, 0.15, n(24), 0.018), F.terrakotta, [0, 0, 0]);
  // Rippen am Rand: An ihnen sieht man, dass sich der Deckel dreht. Eine ist breit und gelb, sie zählt die Umdrehung.
  const rippen = f.fein ? 12 : 8;
  for (let j = 0; j < rippen; j++) {
    const w = (j / rippen) * Math.PI * 2;
    rippe(quader(j ? 0.075 : 0.2, 0.1, 0.05, 0.012), j ? F.creme : KLEBEBAND, [Math.sin(w) * 0.785, 0.025, Math.cos(w) * 0.785], { dreh: [0, w, 0], linie: 0.6 });
    // Von oben zählt nur, was auf der Oberseite liegt.
    rippe(quader(j ? 0.05 : 0.16, 0.008, 0.085, 0.002), j ? F.creme : KLEBEBAND, [Math.sin(w) * 0.738, 0.148, Math.cos(w) * 0.738], { dreh: [0, w, 0], linie: 0 });
  }

  const wand = auf(k, 0), haut = gestellt(auf(k, 1), DECKEL);
  wand(offen(dreh(PROFIL, n(24))), '#cfe6ea', [0, 0, 0], { linie: 0 });
  wand(glanz(-0.72, 0.09, 0.25, 1.02, n(7)), '#ffffff', [0, 0, 0], { linie: 0, licht: 0.72 });
  wand(glanz(-0.47, 0.035, 0.5, 0.96, n(6)), '#ffffff', [0, 0, 0], { linie: 0, licht: 0.6 });
  wand(glanz(0.95, 0.045, 0.24, 0.72, n(6)), '#ffffff', [0, 0, 0], { linie: 0, licht: 0.45 });
  for (let j = 0; j < SPRUENGE; j++) auf(k, 2 + j)(sprung(j), F.creme, [0, 0, 0], { linie: 0, licht: 0.9 });
  haut(folie(0.695, n(24)), '#dcebee', [0, 0.09, 0], { linie: 0 });
  // Luftlöcher; am Rand entlang, damit keines vor dem Gesicht liegt.
  for (let j = 0; j < 6; j++) {
    const w = (j / 6) * Math.PI * 2 + 0.5;
    haut(folie(0.05, n(9)), F.tinte, [Math.sin(w) * 0.56, 0.105, Math.cos(w) * 0.56], { linie: 0, licht: 0.7 });
  }
  return { fest: f.netz.geometrie(true), klar: k.netz.geometrie(true) };
}

const lager = new Map<Guete, { fest: BufferGeometry; klar: BufferGeometry; stoff: Material; nutzer: number }>();
function nimmMuster(guete: Guete): { fest: BufferGeometry; klar: BufferGeometry; stoff: Material } {
  let m = lager.get(guete);
  if (!m) lager.set(guete, (m = { ...baue(guete), stoff: baueGlasstoff(), nutzer: 0 }));
  m.nutzer++;
  return m;
}
function gibMuster(guete: Guete): void {
  const m = lager.get(guete);
  if (!m || --m.nutzer > 0) return;
  m.fest.dispose();
  m.klar.dispose();
  m.stoff.dispose();
  lager.delete(guete);
}

// ------------------------------------------------------------------ Verhalten

const ZUKLAPPEN = 0.38;
/** Der offene Deckel steht so hoch wie die Kamera eines Menschen. Fährt sie hinein, ist das Bild sonst ein roter Balken. */
const IM_GESICHT = { ort: new Vector3(0, 1.9, -0.9), weit: 3 } as const;

export function baueGlas({ guete }: Bauart): Glasmodell {
  const muster = nimmMuster(guete), stoff = nimmRandstoff();
  const gruppe = new Group(), traeger = new Group(), rumpf = new Bone(), deckel = new Bone(), spruenge = Array.from({ length: SPRUENGE }, () => new Bone()), feld = new Blickfeld(), kugel = new Sphere(undefined, 2.6), nase = new Vector3();
  const sicht = new Sichtgruppe((kamera) => {
    kugel.center.set(0, 1.4, 0).applyMatrix4(gruppe.matrixWorld);
    feld.setze(kamera);
    const { x, z } = kugel.center;
    return feld.blick.intersectsSphere(kugel) && feld.frei({ x, z, weit: kugel.radius, oben: 3 }) && nase.copy(IM_GESICHT.ort).applyMatrix4(gruppe.matrixWorld).distanceTo(kamera.position) > IM_GESICHT.weit;
  });
  gruppe.name = 'glas';
  gruppe.add(sicht);
  sicht.inhalt.add(traeger);
  traeger.add(rumpf, deckel, ...spruenge);
  const skelett = new Skeleton([rumpf, deckel, ...spruenge], [new Matrix4(), new Matrix4().makeTranslation(-DECKEL[0], -DECKEL[1], -DECKEL[2]), ...spruenge.map(() => new Matrix4())]);
  /** Auf Null geschrumpft liegt ein Sprung als Punkt in der Mitte und ist nicht zu sehen. */
  const zeigeSpruenge = (risse: number): void => spruenge.forEach((b, j) => b.scale.setScalar(risse > 0 && risse * SPRUENGE >= j + (j ? 0 : -1) + 0.5 ? 1 : 0));
  zeigeSpruenge(0);
  for (const [geometrie, material] of [[muster.fest, stoff.farbe], [muster.klar, muster.stoff]] as const) {
    const netz = new SkinnedMesh(geometrie, material);
    netz.bind(skelett, new Matrix4());
    netz.boundingSphere = new Sphere(new Vector3(0, 1.4, 0), 2.6);
    if (geometrie === muster.fest) netz.receiveShadow = true;
    // Den Schatten wirft das Glas selbst: dieselbe Form wie das Feste, aber ein Achtel der Dreiecke. Gezeichnet wird es nach den Figuren,
    // damit alles darin und dahinter zu sehen ist.
    else { netz.castShadow = true; netz.customDepthMaterial = stoff.schatten; netz.renderOrder = 3; }
    traeger.add(netz);
  }

  let lage: Glaslage = 'leer', ziel = 0, gedreht = 0, zeit = 0, seit = 9, zuklappen = false, erstes = true, weg = false;
  const arm = new Vector3(), achse = new Vector3(1, 0, 0);
  function stelle(): void {
    let klapp = lage === 'leer' ? 1 : 0, hub = 0, wackeln = 0, stauch = 0;
    if (lage === 'besetzt') {
      if (zuklappen) klapp = 1 - weich(0, ZUKLAPPEN, seit) ** 2;
      const t = seit - ZUKLAPPEN;
      if (zuklappen && t > 0 && t < 0.6) stauch = Math.exp(-7 * t) * Math.cos(22 * t);
      // Alle vier Sekunden rüttelt jemand von innen: So sieht man aus der Ferne, dass das Glas besetzt ist.
      const r = zeit % 4;
      if (r < 0.7) wackeln = Math.sin(r * 27) * Math.sin((r / 0.7) * Math.PI) * 0.035;
    } else if (lage === 'aufschrauben') {
      hub = gedreht * 0.17;
      wackeln = ziel > gedreht + 1e-3 ? Math.sin(zeit * 19) * 0.007 : 0;
    } else if (lage === 'springt_auf') {
      const t = Math.min(1, seit / 0.75);
      hub = 0.17 * (1 - t) + 4 * 0.55 * Math.max(0, 0.7 - t) * Math.min(t, 0.7) / 0.49;
      klapp = federnd(Math.max(0, seit - 0.12) / 0.8);
      stauch = -Math.exp(-6 * seit) * Math.cos(20 * seit);
    }
    const w = klapp * OFFEN;
    // Um die Angel hinten klappen, nicht um die eigene Mitte.
    arm.set(DECKEL[0] - ANGEL[0], DECKEL[1] - ANGEL[1], DECKEL[2] - ANGEL[2]).applyAxisAngle(achse, -w);
    deckel.position.set(ANGEL[0] + arm.x, ANGEL[1] + arm.y + hub, ANGEL[2] + arm.z);
    deckel.rotation.set(-w, lage === 'aufschrauben' ? -gedreht * Math.PI * 3 : 0, 0);
    traeger.rotation.set(wackeln * 0.5, 0, wackeln);
    traeger.scale.set(1 + stauch * 0.03, 1 - stauch * 0.05, 1 + stauch * 0.03);
  }
  stelle();

  return {
    gruppe,
    zustand(neu, { fortschritt = 0, risse = 0 } = {}) {
      if (weg) return;
      zeigeSpruenge(neu === 'leer' ? 0 : risse);
      if (neu !== lage || erstes) {
        zuklappen = neu === 'besetzt' && !erstes && (lage === 'leer' || lage === 'springt_auf');
        // Wer dazukommt, während das Glas längst offen ist, sieht keinen Deckel fliegen.
        seit = erstes ? 9 : 0;
        if (lage !== 'aufschrauben') gedreht = erstes ? fortschritt : 0;
        lage = neu;
        erstes = false;
      }
      ziel = Math.min(1, Math.max(0, fortschritt));
      stelle();
    },
    aktualisieren(dt) {
      if (weg || !(dt > 0)) return;
      zeit += dt;
      seit += dt;
      // Der Server meldet den Fortschritt in Sprüngen, gedreht wird fließend.
      if (lage === 'aufschrauben') gedreht += (ziel - gedreht) * (1 - Math.exp(-14 * dt));
      stelle();
    },
    entsorgen() {
      if (weg) return;
      weg = true;
      skelett.dispose();
      gibMuster(guete);
      gibRandstoff();
    },
  };
}
