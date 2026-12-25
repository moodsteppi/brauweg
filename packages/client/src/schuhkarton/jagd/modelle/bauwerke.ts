/**
 * Die sieben Bauwerke der Fangjagd, gebaut aus denselben Teilen, die vorher am Boden lagen.
 *
 *   const b = baueBauwerk('leiter', { guete, hoehe: 2.5 });
 *   szene.add(b.gruppe);                               Ort und Drehung der Gruppe gehören der Szene
 *   b.zustand('geist_passt');                          Geistbild unter dem Finger
 *   b.zustand('baustelle', { eingelegt: { brett: 1 } });   was fehlt, steht durchscheinend an seinem Platz
 *   b.zustand('im_bau', { fortschritt: 0.4 });
 *   b.zustand('fertig');  b.benutzen();                Feder schnellt, Lampe blitzt, Pappdach knickt
 *   b.zustand('wackelt', { fortschritt: 0.5 });        das Alien reißt gerade ab
 *   b.zustand('zerbricht', { tiefe: 4 });              hing es 4 m hoch; nach zerfalldauer(4) ist nichts mehr zu sehen
 *
 * Ursprung: Leiter, Hakenseil und Rampe am Boden genau unter der Kante, das Bauwerk steht davor bei +z.
 * Alle anderen in der Mitte ihrer Grundfläche.
 *
 * Kosten: ein Zeichenaufruf; nur solange auf einer Baustelle etwas fehlt, zwei.
 */
import { Bone, Box3, Euler, Group, Matrix4, Quaternion, Skeleton, SkinnedMesh, Sphere, Vector3, type BufferGeometry, type Material } from 'three';

import { BAUMASS, EBENE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { BauwerkArt, TeilArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Bauart, Guete, Modell } from '../../modelle/schnittstellen';
import { Bauplatz, federnd, nullPose, weich, type Bauplan, type Leben, type Mass, type Plan, type Pose, type Stueck } from './basteln/bauplatz';
import * as plaene from './basteln/plaene';
import { baueGeist, gibBastelstoff, nimmBastelstoff, type Geist } from './basteln/stoff';

export type Bauwerklage = 'geist_passt' | 'geist_passt_nicht' | 'baustelle' | 'im_bau' | 'fertig' | 'wackelt' | 'zerbricht';
export const BAUWERKLAGEN: readonly Bauwerklage[] = ['geist_passt', 'geist_passt_nicht', 'baustelle', 'im_bau', 'fertig', 'wackelt', 'zerbricht'];

export interface Bauangaben {
  /** Nur Baustelle: was schon eingelegt ist. Ohne Angabe fehlt alles. */
  eingelegt?: Partial<Record<TeilArt, number>>;
  /** Im Bau 0 bis 1; beim Wackeln, wie weit der Abriss ist. */
  fortschritt?: number;
  /** Nur beim Zerbrechen: So weit unter dem Bauwerk liegt der Boden. Ohne Angabe steht es darauf. */
  tiefe?: number;
}
export interface Bauwerkmodell extends Modell {
  gruppe: Group;
  masse: { b: number; t: number; h: number };
  /** Was eingelegt werden muss, in der Reihenfolge, in der gleiche Teile ihren Platz füllen. */
  teile: readonly TeilArt[];
  /** Darf in jedem Bild gerufen werden; nur ein Wechsel löst etwas aus. */
  zustand: (lage: Bauwerklage, angaben?: Bauangaben) => void;
  /**
   * Das fertige Bauwerk tut, wofür es da ist. `vorSekunden` für alle, die später dazukommen: Mit 99 ist die Lampe
   * schon ausgebrannt und das Dach schon geknickt.
   */
  benutzen: (vorSekunden?: number) => void;
}
export interface Bauwerkwunsch extends Bauart {
  /** Höhe der Ebene darüber. Nur Leiter, Hakenseil und Rampe richten sich danach. */
  hoehe?: number;
}

const FALL = 9.5;
/** So lange dauert es, bis ein zerbrochenes Bauwerk verschwunden ist, das am Boden stand. */
export const ZERFALLDAUER = 1.5;
/** Dasselbe für eines, das so hoch hing: Es fällt länger und bleibt danach genauso lange liegen. Dann darf die Szene es entsorgen. */
export const zerfalldauer = (tiefe = 0): number => ZERFALLDAUER + Math.sqrt((2 * tiefe) / FALL);
const PLAENE: Record<BauwerkArt, Bauplan> = plaene;
const AN_DER_KANTE = new Set<BauwerkArt>(['leiter', 'hakenseil', 'rampe']);

// ------------------------------------------------------------------ geteilte Geometrie

interface Muster {
  geometrie: BufferGeometry;
  plan: Plan;
  stuecke: readonly Stueck[];
  /** Je Stück, damit Trümmer flach auf dem Boden liegen und nicht darin stecken. */
  liegen: readonly Liegend[];
  nutzer: number;
}
/** Mitte eines Stücks, seine äußersten Punkte von dort aus und die Richtung, in der es am dünnsten ist. */
interface Liegend { mitte: Vector3; punkte: readonly Vector3[]; duenn: Vector3 }
const lager = new Map<string, Muster>();

/** Dreizehn Achsen durch einen Würfel: Kanten, Flächen, Ecken. Genau genug für alles, was hier verbaut ist. */
const ACHSEN = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((k) => new Vector3((k % 3) - 1, (Math.floor(k / 3) % 3) - 1, Math.floor(k / 9) - 1).normalize());

function vermesse(g: BufferGeometry, zahl: number): Liegend[] {
  const ecken = Array.from({ length: zahl }, (): Vector3[] => []), p = g.getAttribute('position'), k = g.getAttribute('skinIndex');
  for (let e = 0; e < p.count; e++) ecken[k.getX(e)]!.push(new Vector3().fromBufferAttribute(p, e));
  return ecken.map((alle) => {
    let schmal = Infinity, duenn = ACHSEN[0]!;
    const punkte = new Set<Vector3>();
    for (const achse of ACHSEN) {
      let min = alle[0]!, max = min;
      for (const v of alle) { if (v.dot(achse) < min.dot(achse)) min = v; if (v.dot(achse) > max.dot(achse)) max = v; }
      punkte.add(min).add(max);
      const breit = max.dot(achse) - min.dot(achse);
      // Bei gleicher Dicke gewinnt die erste Achse; ein Hauch Abstand hält das auf allen Geräten gleich.
      if (breit < schmal - 1e-4) { schmal = breit; duenn = achse; }
    }
    const mitte = new Box3().setFromPoints([...punkte]).getCenter(new Vector3());
    // Der kürzere Weg: Was schon halb auf dem Bauch liegt, dreht sich nicht erst auf den Rücken.
    return { mitte, punkte: [...punkte].map((v) => v.clone().sub(mitte)), duenn: duenn.clone().multiplyScalar(duenn.y < 0 ? -1 : 1) };
  });
}

function nimmMuster(name: string, art: BauwerkArt, guete: Guete, mass: Mass): Muster {
  let m = lager.get(name);
  if (!m) {
    const platz = new Bauplatz(guete === 'hoch'), plan = PLAENE[art](platz, mass);
    platz.verteile();
    const geometrie = platz.w.netz.geometrie(true);
    m = { geometrie, plan, stuecke: platz.stuecke, liegen: vermesse(geometrie, platz.stuecke.length), nutzer: 0 };
    lager.set(name, m);
  }
  m.nutzer++;
  return m;
}
function gibMuster(name: string): void {
  const m = lager.get(name);
  if (!m || --m.nutzer > 0) return;
  m.geometrie.dispose();
  lager.delete(name);
}

// ------------------------------------------------------------------ ein Bauwerk

/** Fester Zufall je Stück: Alle Geräte sehen denselben Trümmerhaufen. */
const wurf = (k: number, art: number): number => { const s = Math.sin(k * 127.1 + art * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Höhe über dem Boden nach `t` Sekunden: Wurf mit einem Aufprall, dann liegt es. */
function fallhoehe(ab: number, boden: number, tempo: number, t: number): number {
  const auf = (tempo + Math.sqrt(tempo * tempo + 2 * FALL * Math.max(0, ab - boden))) / FALL;
  if (t < auf) return ab + tempo * t - (FALL / 2) * t * t;
  const zweit = Math.min(1.6, (FALL * auf - tempo) * 0.24), u = t - auf;
  return boden + Math.max(0, zweit * u - (FALL / 2) * u * u);
}

export function baueBauwerk(art: BauwerkArt, { guete, hoehe = EBENE.e1 }: Bauwerkwunsch): Bauwerkmodell {
  const h = AN_DER_KANTE.has(art) ? Math.round(hoehe * 100) / 100 : EBENE.e1;
  const mass: Mass = { hoehe: h, lauf: art === 'rampe' ? BAUMASS.rampe.laengs : 0 };
  const name = `${art}|${guete}|${mass.hoehe}|${mass.lauf}`;
  const { geometrie, plan, stuecke, liegen } = nimmMuster(name, art, guete, mass);
  const stoff = nimmBastelstoff();
  const gruppe = new Group(), traeger = new Group();
  gruppe.name = `bauwerk-${art}`;
  gruppe.add(traeger);

  /** Vorbelegt und großzügig: three rechnete sie sonst einmal in der ersten Lage aus, und die Trümmer fielen am Bildrand weg. */
  const umfang = (tiefe: number): Sphere =>
    new Sphere(new Vector3(0, (plan.masse.h - tiefe) / 2, plan.masse.t / 2), Math.hypot(plan.masse.h, plan.masse.b, plan.masse.t) / 2 + 2 + tiefe / 2);
  interface Koerper { netz: SkinnedMesh; knochen: Bone[]; skelett: Skeleton }
  const koerper = (material: Material): Koerper => {
    const netz = new SkinnedMesh(geometrie, material), knochen = stuecke.map(() => new Bone());
    netz.add(...knochen);
    const skelett = new Skeleton(knochen, stuecke.map(({ ort: [x, y, z] }) => new Matrix4().makeTranslation(-x, -y, -z)));
    netz.bind(skelett, new Matrix4());
    netz.boundingSphere = umfang(0);
    traeger.add(netz);
    return { netz, knochen, skelett };
  };
  const fest = koerper(stoff.farbe);
  fest.netz.castShadow = fest.netz.receiveShadow = true;
  fest.netz.customDepthMaterial = stoff.schatten;
  let geist: (Koerper & { stoff: Geist }) | null = null;
  const nimmGeist = (): Koerper & { stoff: Geist } => {
    if (!geist) { const g = baueGeist(); geist = { ...koerper(g.stoff), stoff: g }; geist.netz.renderOrder = 2; }
    return geist;
  };

  // Der wievielte Vertreter seiner Art ist Teil Nummer t? Danach richtet sich, welcher Platz sich zuerst füllt.
  const folge = plan.teile.map((a, t) => plan.teile.slice(0, t).filter((x) => x === a).length);
  /** Sekunden seit dem Einlegen, −1 = fehlt. */
  const liegt = plan.teile.map(() => -1);

  let lage: Bauwerklage = 'fertig', fortschritt = 0, zeit = 0, seitWechsel = 9, seit = Infinity, weg = false, erstes = true;
  /** Beim Zerbrechen: wie tief die Stücke fallen und wann sie weg sind. */
  let absturz = 0, dauer = ZERFALLDAUER;
  const leben: Leben = { zeit: 0, seit: Infinity };
  const pose: Pose = nullPose();
  const e = new Euler(), q = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion(), ort = new Vector3(), arm = new Vector3(), ecke = new Vector3(), OBEN = new Vector3(0, 1, 0);

  const versteckt = (k: Bone): void => {
    // Auf null geschrumpft bliebe die Umrisslinie als schwarzer Punkt stehen, deshalb zusätzlich weit weg.
    k.position.set(0, -500, 0);
    k.scale.setScalar(1e-4);
  };
  const setze = (k: Bone, s: Stueck, gross = 1): void => {
    if (gross < 0.01 || pose.b < 0.01) { versteckt(k); return; }
    k.position.set(s.ort[0] + pose.x, s.ort[1] + pose.y, s.ort[2] + pose.z);
    k.rotation.set(pose.rx, pose.ry, pose.rz);
    k.scale.set(pose.b * gross, pose.h * gross, pose.b * gross);
  };
  const ruhe = (): void => { pose.x = pose.y = pose.z = pose.rx = pose.ry = pose.rz = 0; pose.b = pose.h = 1; };
  const lose = (s: Stueck, wie: number): void => {
    const [schub, dreh] = s.lose;
    pose.x += schub[0] * wie; pose.y += schub[1] * wie; pose.z += schub[2] * wie;
    pose.rx += dreh[0] * wie; pose.ry += dreh[1] * wie; pose.rz += dreh[2] * wie;
  };

  function truemmer(s: Stueck, k: number, t: number): number {
    if (s.nur === 'wirkung') return 0;
    if (s.platzt) { pose.b *= 1 + t * 3; pose.h *= 1 + t * 3; return t < 0.1 ? 1 : 0; }
    e.set(pose.rx, pose.ry, pose.rz);
    q.setFromEuler(e);
    ort.set(s.ort[0] + pose.x, s.ort[1] + pose.y, s.ort[2] + pose.z);
    const { mitte: kern, punkte, duenn } = liegen[k]!;
    arm.set(...s.ort).subVectors(kern, arm);
    const mitte = ort.add(arm.clone().applyQuaternion(q));
    const [a, b, c] = [wurf(k, 1), wurf(k, 2), wurf(k, 3)];
    if (!s.legtSich) q.premultiply(q2.setFromEuler(e.set((a - 0.5) * 9 * Math.min(t, 0.7), (b - 0.5) * 6 * Math.min(t, 0.7), (c - 0.5) * 9 * Math.min(t, 0.7))));
    // Landet auf der flachen Seite: Auf der Spitze stehen bliebe nichts.
    if (s.legtSich) q2.setFromEuler(e.set(...s.legtSich));
    else q2.setFromUnitVectors(duenn, OBEN).premultiply(q3.setFromAxisAngle(OBEN, (c - 0.5) * 2.4));
    q.slerp(q2, weich(0, 0.55, t));
    const rest = 1 - weich(dauer - 0.45 + a * 0.15, dauer - 0.08, t);
    let tief = 0, wand = 0;
    for (const p of punkte) { ecke.copy(p).applyQuaternion(q); tief = Math.max(tief, -ecke.y * rest); wand = Math.max(wand, -ecke.z * rest); }
    // Nach außen, nie durch die Wand hinter der Kante.
    const zug = Math.min(t, 0.75) * (0.5 + a), hinten = AN_DER_KANTE.has(art) ? 0.55 + b : mitte.z * 0.8 + (b - 0.5);
    mitte.x += (mitte.x * 0.8 + (c - 0.5) * 1.2) * zug;
    mitte.z += hinten * zug;
    if (AN_DER_KANTE.has(art)) mitte.z = Math.max(mitte.z, (wand + 0.02) * weich(0, 0.4, t) + mitte.z * (1 - weich(0, 0.4, t)));
    const boden = tief + 0.01 - absturz;
    mitte.y = Math.max(boden, fallhoehe(mitte.y, boden, 0.6 + b * 1.6, t));
    mitte.sub(arm.applyQuaternion(q).multiplyScalar(rest));
    pose.x = mitte.x - s.ort[0]; pose.y = mitte.y - s.ort[1]; pose.z = mitte.z - s.ort[2];
    e.setFromQuaternion(q);
    pose.rx = e.x; pose.ry = e.y; pose.rz = e.z;
    return rest;
  }

  function stelle(): void {
    leben.zeit = zeit;
    leben.seit = seit;
    const istGeist = lage === 'geist_passt' || lage === 'geist_passt_nicht';
    const fehlt = lage === 'baustelle' && liegt.some((t) => t < 0);
    fest.netz.visible = !istGeist && !(lage === 'zerbricht' && seitWechsel >= dauer);
    const g = istGeist || fehlt ? nimmGeist() : geist;
    if (g) g.netz.visible = istGeist || fehlt;
    if (g && g.netz.visible) {
      g.stoff.art(lage === 'geist_passt' ? 'passt' : lage === 'geist_passt_nicht' ? 'passt_nicht' : 'fehlt');
      g.stoff.puls(istGeist ? 0.2 + 0.2 * Math.sin(zeit * 5) : 0.5 + 0.5 * Math.sin(zeit * 3.2));
      stuecke.forEach((s, k) => {
        ruhe();
        const da = !s.nur && (istGeist || (s.teil >= 0 && liegt[s.teil]! < 0));
        if (da) setze(g.knochen[k]!, s); else versteckt(g.knochen[k]!);
      });
    }

    const f = lage === 'im_bau' ? fortschritt : 1;
    // Hammerschläge: ein harter Ruck mit Pause, kein Zittern.
    const schlag = lage === 'im_bau' && f < 1 ? Math.exp(-((zeit * 2.6) % 1) * 9) : 0;
    const zerrt = lage === 'wackelt' ? 0.35 + 0.65 * fortschritt : 0;
    const landung = lage === 'fertig' && seitWechsel < 0.5 ? Math.exp(-7 * seitWechsel) * Math.cos(20 * seitWechsel) : 0;
    const nachgeben = !plan.regung && seit < 1 ? Math.exp(-6 * seit) * Math.sin(26 * seit) * 0.012 : 0;
    // Um die Tiefe wird kaum gekippt: Hinter Leiter und Rampe steht die Wand.
    const kippt = AN_DER_KANTE.has(art) ? 0.035 : 0.075;
    traeger.rotation.set(Math.sin(zeit * 17) * 0.4 * kippt * zerrt + nachgeben, 0, Math.sin(zeit * 21) * kippt * zerrt + schlag * 0.014);
    traeger.position.set(Math.sin(zeit * 27) * 0.03 * zerrt, 0, 0);
    traeger.scale.set(1 + landung * 0.035, 1 - landung * 0.06, 1 + landung * 0.035);
    if (!fest.netz.visible) return;

    stuecke.forEach((s, k) => {
      ruhe();
      let gross = 1;
      if (s.nur === 'baustelle') gross = lage === 'baustelle' || (lage === 'im_bau' && f < 1) ? 1 : 0;
      else if (lage === 'baustelle') {
        const t = s.teil < 0 ? -1 : liegt[s.teil]!;
        gross = !s.nur && s.haupt && t >= 0 ? federnd(t / 0.4) : 0;
        lose(s, 1);
        // Es fällt das letzte Stück herunter, statt aus dem Nichts zu erscheinen.
        pose.y += 0.5 * (1 - Math.min(1, t / 0.18));
      } else if (lage === 'im_bau' && f < 1) {
        if (s.nur) gross = 0;
        else if (s.haupt) { lose(s, 1 - weich(0.02, 0.35, f)); pose.y += schlag * 0.012; }
        else gross = federnd((f - s.ab) / Math.min(0.12, 1 - s.ab));
      } else {
        plan.regung?.(s, pose, leben);
        if (zerrt > 0) {
          // Je weiter der Abriss, desto mehr lösen sich die Stücke voneinander.
          if (s.haupt) lose(s, 0.45 * fortschritt);
          const w = zeit * 23 + wurf(k, 4) * 6.3;
          pose.x += Math.sin(w) * 0.022 * zerrt; pose.y += Math.sin(w * 1.3) * 0.012 * zerrt; pose.rz += Math.cos(w) * 0.03 * zerrt;
        }
        if (lage === 'zerbricht') gross = truemmer(s, k, seitWechsel);
      }
      setze(fest.knochen[k]!, s, gross);
    });
  }
  stelle();

  return {
    gruppe,
    masse: { ...plan.masse },
    teile: plan.teile,
    zustand(neu, { eingelegt, fortschritt: anteil, tiefe = 0 } = {}) {
      if (weg) return;
      if (neu !== lage || erstes) {
        // Den kleinen Satz macht nur, wer gerade fertig geworden ist, nicht wer beim Dazukommen schon dasteht.
        seitWechsel = neu === 'zerbricht' || (neu === 'fertig' && lage === 'im_bau' && !erstes) ? 0 : 9;
        if (neu === 'baustelle' || neu === 'im_bau' || neu.startsWith('geist')) seit = Infinity;
        absturz = neu === 'zerbricht' ? tiefe : 0;
        dauer = zerfalldauer(absturz);
        fest.netz.boundingSphere = umfang(absturz);
        lage = neu;
        erstes = false;
      }
      fortschritt = Math.min(1, Math.max(0, anteil ?? (neu === 'wackelt' ? 0.5 : 0)));
      plan.teile.forEach((a, t) => {
        const da = lage !== 'baustelle' || folge[t]! < (eingelegt?.[a] ?? 0);
        if (!da) liegt[t] = -1; else if (liegt[t]! < 0) liegt[t] = lage === 'baustelle' ? 0 : 9;
      });
      stelle();
    },
    benutzen(vorSekunden = 0) {
      if (weg || (lage !== 'fertig' && lage !== 'wackelt')) return;
      seit = vorSekunden;
      stelle();
    },
    aktualisieren(dt) {
      if (weg || !(dt > 0)) return;
      zeit += dt;
      seitWechsel += dt;
      seit += dt;
      for (let t = 0; t < liegt.length; t++) if (liegt[t]! >= 0) liegt[t]! += dt;
      stelle();
    },
    entsorgen() {
      // Zweimal entsorgen nähme anderen Bauwerken derselben Art die Geometrie weg.
      if (weg) return;
      weg = true;
      fest.skelett.dispose();
      geist?.skelett.dispose();
      geist?.stoff.entsorgen();
      gibMuster(name);
      gibBastelstoff();
    },
  };
}
