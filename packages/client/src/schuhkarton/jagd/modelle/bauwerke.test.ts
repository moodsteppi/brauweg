// @vitest-environment node
/**
 * Wacht über die Bauwerke: Rezept und Höhe wie im Regelwerk, jede Lage ohne Löcher und Sprünge, Kosten je Stück
 * und dass sich Bauwerke derselben Art nicht gegenseitig die Form wegnehmen.
 */
import { Box3, Mesh, Vector3, type BufferGeometry, type Material, type SkinnedMesh } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BAUMASS, EBENE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { BauwerkArt, TeilArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BAUWERK, BAUWERKE, KLETTERN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { KLETTERABSTAND, SPROSSE } from '../../modelle/mensch/klettern';
import type { Guete } from '../../modelle/schnittstellen';
import { griffversatz } from '../figuren';
import { baueBauwerk, BAUWERKLAGEN, ZERFALLDAUER, zerfalldauer, type Bauangaben, type Bauwerkmodell } from './bauwerke';

const GUETEN: Guete[] = ['hoch', 'niedrig'];
const DREIECKE: Record<Guete, number> = { hoch: 4500, niedrig: 2600 };
const AN_DER_KANTE: BauwerkArt[] = ['leiter', 'hakenseil', 'rampe'];

const offen: Bauwerkmodell[] = [];
const baue = (art: BauwerkArt, guete: Guete = 'niedrig', mehr: { hoehe?: number } = {}): Bauwerkmodell => { const m = baueBauwerk(art, { guete, ...mehr }); offen.push(m); return m; };
afterEach(() => { for (const m of offen.splice(0)) m.entsorgen(); });

const netze = (m: Bauwerkmodell): SkinnedMesh[] => {
  const aus: SkinnedMesh[] = [];
  m.gruppe.traverseVisible((o) => { if (o instanceof Mesh) aus.push(o as SkinnedMesh); });
  return aus;
};
const laufe = (m: Bauwerkmodell, sekunden: number): void => { for (let k = 0; k < Math.round(sekunden * 60); k++) m.aktualisieren(1 / 60); };
/** Ecken der Farbflächen in Weltmaßen; versteckte Stücke liegen tief unter dem Boden und zählen nicht. */
function ecken(m: Bauwerkmodell, nur: SkinnedMesh[] = netze(m)): Vector3[] {
  m.gruppe.updateMatrixWorld(true);
  return nur.flatMap((n) => {
    const index = n.geometry.getIndex()!, da = new Set<number>();
    n.skeleton.update();
    for (let k = 0; k < (n.geometry.userData.flaeche as number); k++) da.add(index.getX(k));
    return [...da].map((e) => n.getVertexPosition(e, new Vector3()).applyMatrix4(n.matrixWorld)).filter((p) => p.y > -100);
  });
}
/** Der Knoten bei dieser Höhe: die Ecken, die weiter von der Seilachse weg sind als das Seil. */
function dickste(p: Vector3[], y: number): Vector3[] {
  const nah = p.filter((q) => Math.abs(q.y - y) < 0.105), achse = new Box3().setFromPoints(nah).getCenter(new Vector3());
  return nah.filter((q) => Math.hypot(q.x - achse.x, q.z - achse.z) > 0.07);
}
const kasten = (m: Bauwerkmodell): Box3 => new Box3().setFromPoints(ecken(m));
const deckend = (m: Bauwerkmodell): SkinnedMesh[] => netze(m).filter((n) => !(n.material as Material).transparent);
const geister = (m: Bauwerkmodell): SkinnedMesh[] => netze(m).filter((n) => (n.material as Material).transparent);
const fertig = (art: BauwerkArt, guete?: Guete): Bauwerkmodell => { const m = baue(art, guete); m.zustand('fertig'); return m; };

describe.each(GUETEN)('Bauwerke in Güte %s', (guete) => {
  it.each(BAUWERKE)('%s: Zahlen, Kosten und Grundfläche stimmen', (art) => {
    const m = fertig(art, guete), g = netze(m)[0]!.geometry as BufferGeometry;
    expect(netze(m)).toHaveLength(1);
    for (const name of ['position', 'normal', 'color', 'aLinie']) expect([...g.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
    expect(g.getIndex()!.count / 3).toBeLessThan(DREIECKE[guete]);
    const { min, max } = kasten(m);
    // Schräg angelehnte Bretter stecken mit der unteren Kante ein paar Zentimeter in der Pappe, sonst sähe man einen Spalt.
    expect(min.y).toBeGreaterThan(AN_DER_KANTE.includes(art) ? -0.1 : -0.05);
    // Was an der Kante lehnt, steht davor; nur Haken und Holmenden greifen ein Stück darüber.
    if (AN_DER_KANTE.includes(art)) { expect(min.z).toBeGreaterThan(-0.5); expect(max.z).toBeLessThan(m.masse.t + 0.25); }
  });
});

describe('Regelwerk', () => {
  it.each(BAUWERKE)('%s verlangt genau die Teile des Rezepts', (art) => {
    const zahl: Partial<Record<TeilArt, number>> = {};
    for (const t of baue(art).teile) zahl[t] = (zahl[t] ?? 0) + 1;
    expect(zahl).toEqual(BAUWERK[art].teile);
  });

  it.each([['leiter', 2.5], ['hakenseil', 2.5], ['hakenseil', 5], ['rampe', 2.5]] as const)('%s reicht vom Boden bis auf %s m', (art, hoehe) => {
    const m = baue(art, 'niedrig', { hoehe });
    m.zustand('fertig');
    const { min, max } = kasten(m);
    expect(min.y).toBeLessThan(0.15);
    expect(max.y).toBeGreaterThan(hoehe - 0.02);
    expect(max.y).toBeLessThan(hoehe + 0.6);
  });

  it('die Rampe schließt oben eben ab, statt eine Stufe zu lassen', () => {
    const m = fertig('rampe'), oben = ecken(m).filter((p) => p.z < 0.1 && Math.abs(p.x) < 0.5).map((p) => p.y);
    expect(Math.max(...oben)).toBeGreaterThan(2.45);
    expect(Math.max(...oben)).toBeLessThan(2.62);
  });

  it('die Lauffläche der Rampe beginnt und endet mit der Fläche im Kern', () => {
    for (const guete of GUETEN) {
      const mitte = ecken(fertig('rampe', guete)).filter((p) => Math.abs(p.x) < 0.15), oben = mitte.reduce((a, p) => (p.y > a.y ? p : a)), unten = mitte.reduce((a, p) => (p.z > a.z ? p : a));
      expect(Math.hypot(oben.y - EBENE.e1, oben.z), guete).toBeLessThan(0.05);
      expect(Math.hypot(unten.y, unten.z - BAUMASS.rampe.laengs), guete).toBeLessThan(0.05);
    }
  });

  // Dort halten die Hände: Der Kern stellt die Figur davor, das Bild rückt sie zurück, und das Modell greift nach vorn.
  const griff = KLETTERN.abstand - griffversatz(0).z - KLETTERABSTAND;
  it.each([['leiter', 2.5, 8], ['leiter', 5, 16], ['hakenseil', 2.5, 6], ['hakenseil', 5, 14]] as const)('%s bis %s m hat auf jedem Griff eine Sprosse oder einen Knoten', (art, hoehe, zahl) => {
    for (const guete of GUETEN) {
      const m = baue(art, guete, { hoehe });
      m.zustand('fertig');
      // Sprossen stehen seitlich über die Holme, Knoten sind dicker als das Seil.
      const enden = ecken(m).filter((p) => (art === 'leiter' ? Math.abs(p.x) > 0.43 : p.y > 0.05 && p.y < hoehe - 0.4)), haufen: Vector3[][] = [];
      if (art === 'leiter') for (const q of enden.sort((a, b) => a.y - b.y)) { const l = haufen.at(-1); if (l && q.y - l.at(-1)!.y < 0.06) l.push(q); else haufen.push([q]); }
      else for (let i = 1; i <= zahl; i++) haufen.push(dickste(enden, i * SPROSSE));
      expect(haufen, guete).toHaveLength(zahl);
      const orte = haufen.map((l) => new Box3().setFromPoints(l).getCenter(new Vector3()));
      for (const [i, o] of orte.entries()) {
        expect(Math.abs(o.y - (i + 1) * SPROSSE), `${guete} ${i + 1}`).toBeLessThan(0.02);
        if (art === 'leiter') expect(Math.abs(o.z - griff), `${guete} ${i + 1} vor der Hand`).toBeLessThan(0.08);
        if (i) expect(Math.abs(o.y - orte[i - 1]!.y - SPROSSE), `${guete} Abstand ${i}`).toBeLessThan(0.02);
      }
      if (art === 'hakenseil') {
        // Die untere Schnur trägt die halbe Zahl der Knoten; der dicke darüber verbindet sie mit der oberen. Der oberste
        // Knoten zählt nicht mit: Auf seiner Höhe liegt die Öse des Hakens, und die ist breiter als jeder Knoten.
        const breite = haufen.slice(0, -1).map((l) => new Box3().setFromPoints(l).getSize(new Vector3()).x);
        expect(breite.indexOf(Math.max(...breite)), `${guete} Naht`).toBe(zahl / 2);
      }
    }
  });

  /**
   * Was im Bild mit Absicht vom Körper im Kern abweicht, in Metern je Seite: Die Leiter hat breitere Sprossen und lehnt steiler, als der
   * Kern Platz freihält; der Haken hängt schräg; die Körbe und Klammern ragen als Zierde vor. Größer soll es nicht werden.
   */
  const VOR: Record<BauwerkArt, number> = { leiter: 0.05, hakenseil: 0.2, sprungfeder: 0.03, rampe: 0.57, ballonkorb: 0.6, blinklampe: 0.14, pappdach: 0.04 };
  it.each(BAUWERKE)('%s bleibt bis auf die benannte Zierde in seinem Grundriss', (art) => {
    const { min, max } = kasten(fertig(art)), mass = BAUMASS[art], vorn = AN_DER_KANTE.includes(art) ? mass.laengs : mass.laengs / 2;
    expect(Math.max(-min.x, max.x) - mass.quer / 2).toBeLessThan(VOR[art]);
    expect(max.z - vorn).toBeLessThan(VOR[art]);
  });

  it('unter dem Pappdach steht eine 1,1 m hohe Figur, auch wenn es geknickt ist', () => {
    const m = fertig('pappdach'), unter = (): number => Math.min(...ecken(m).filter((p) => Math.hypot(p.x, p.z) < 0.5 && p.y > 0.3).map((p) => p.y));
    expect(unter()).toBeGreaterThan(1.4);
    m.benutzen(99);
    expect(unter()).toBeGreaterThan(1.05);
  });
});

describe('Lagen', () => {
  it.each(BAUWERKE)('%s: jede Lage hält Zahlen, und nichts taucht in den Boden', (art) => {
    for (const lage of BAUWERKLAGEN) {
      const m = fertig(art);
      laufe(m, 0.1);
      m.zustand(lage, { fortschritt: 0.5 });
      for (let k = 0; k < 9; k++) {
        laufe(m, 0.15);
        const da = ecken(m);
        if (!da.length) continue;
        const { min, max } = new Box3().setFromPoints(da);
        expect(Number.isFinite(min.lengthSq() + max.lengthSq()), lage).toBe(true);
        expect(min.y, `${lage} nach ${k}`).toBeGreaterThan(-0.14);
      }
    }
  });

  it.each(BAUWERKE)('%s: das Geistbild deckt sich mit dem fertigen Bauwerk', (art) => {
    const m = baue(art);
    for (const lage of ['geist_passt', 'geist_passt_nicht'] as const) {
      m.zustand(lage);
      expect([deckend(m).length, geister(m).length], lage).toEqual([0, 1]);
      const g = kasten(m);
      m.zustand('fertig');
      const f = kasten(m);
      // Der Korb schwebt fertig ein paar Zentimeter, sonst muss es stimmen.
      expect(g.min.distanceTo(f.min), lage).toBeLessThan(0.12);
      expect(g.max.distanceTo(f.max), lage).toBeLessThan(0.12);
    }
  });

  it.each(BAUWERKE)('%s: jedes eingelegte Teil wandert vom Geist ins Feste', (art) => {
    const m = baue(art), eingelegt: Partial<Record<TeilArt, number>> = {};
    // Gezählt werden sichtbare Knochen: versteckte liegen bei −500.
    const stuecke = (n: SkinnedMesh | undefined): number => n?.skeleton.bones.filter((b) => b.position.y > -100).length ?? 0;
    const stand = (): [number, number] => { m.zustand('baustelle', { eingelegt }); laufe(m, 0.6); return [stuecke(deckend(m)[0]), stuecke(geister(m)[0])]; };
    let [fest, geist] = stand();
    for (const [k, teil] of m.teile.entries()) {
      eingelegt[teil] = (eingelegt[teil] ?? 0) + 1;
      const [f, g] = stand();
      expect(f, teil).toBeGreaterThan(fest);
      expect(g, teil).toBeLessThan(geist);
      expect(geister(m)).toHaveLength(k + 1 < m.teile.length ? 1 : 0);
      [fest, geist] = [f, g];
    }
  });

  it.each(BAUWERKE)('%s: im Bau wächst es ohne Sprung bis zur fertigen Gestalt', (art) => {
    const m = baue(art);
    const eckzahl = (f: number): number => { m.zustand('im_bau', { fortschritt: f }); return ecken(m).length; };
    let vorher = eckzahl(0);
    for (let f = 0.05; f <= 1; f += 0.05) { const jetzt = eckzahl(f); expect(jetzt, `bei ${f}`).toBeGreaterThanOrEqual(vorher * (f > 0.99 ? 0.8 : 1)); vorher = jetzt; }
    m.zustand('im_bau', { fortschritt: 1 });
    const fast = ecken(m);
    m.zustand('fertig');
    m.gruppe.children[0]!.scale.setScalar(1); // der kleine Satz beim Fertigwerden gehört nicht zur Gestalt
    const ganz = ecken(m);
    expect(ganz).toHaveLength(fast.length);
    expect(Math.max(...ganz.map((p, k) => p.distanceTo(fast[k]!)))).toBeLessThan(1e-6);
  });

  it.each(BAUWERKE)('%s: zerbricht zu einem flachen Haufen und ist dann weg', (art) => {
    const m = fertig(art);
    laufe(m, 0.5);
    m.zustand('zerbricht');
    laufe(m, ZERFALLDAUER * 0.7);
    // Liegt am Boden: Höher als eine halbe Figur ragt nichts mehr auf, damit man wieder durchsieht.
    expect(kasten(m).max.y).toBeLessThan(0.9);
    expect(kasten(m).min.y).toBeGreaterThan(-0.02);
    // Hinter der Kante steht die Wand; dahinter wäre ein Bruchstück einfach verschluckt.
    if (AN_DER_KANTE.includes(art)) expect(kasten(m).min.z).toBeGreaterThan(-0.02);
    laufe(m, ZERFALLDAUER * 0.31);
    expect(netze(m)).toHaveLength(0);
  });

  it.each([2.5, 7.5])('ein Ballonkorb in %s m Höhe fällt in Stücken bis auf den Boden darunter', (tiefe) => {
    const m = fertig('ballonkorb'), dauer = zerfalldauer(tiefe);
    laufe(m, 0.5);
    m.zustand('zerbricht', { tiefe });
    laufe(m, 1 / 60);
    expect(kasten(m).max.y).toBeGreaterThan(1);
    for (let t = 0; t < dauer - 0.45; t += 0.1) {
      laufe(m, 0.1);
      // Läge ein Stück außerhalb, verschwände der ganze Haufen, sobald der Korb oben aus dem Bild ist.
      const { boundingSphere } = netze(m)[0]!;
      expect(ecken(m).every((p) => boundingSphere!.containsPoint(p)), `nach ${t.toFixed(1)} s`).toBe(true);
    }
    expect(kasten(m).max.y).toBeLessThan(0.9 - tiefe);
    expect(kasten(m).min.y).toBeGreaterThan(-0.02 - tiefe);
    laufe(m, 0.5);
    expect(netze(m)).toHaveLength(0);
  });

  it('zerfällt auf jedem Gerät gleich', () => {
    const [a, b] = [fertig('leiter'), fertig('leiter')];
    for (const m of [a, b]) { m.zustand('zerbricht'); laufe(m, 0.6); }
    expect(ecken(a)).toEqual(ecken(b));
  });

  it('wackelt umso stärker, je weiter der Abriss ist, und findet danach zurück', () => {
    const m = fertig('leiter'), ruhe = ecken(m);
    const ausschlag = (angaben: Bauangaben): number => {
      let groesster = 0;
      m.zustand('wackelt', angaben);
      for (let k = 0; k < 40; k++) { m.aktualisieren(1 / 60); ecken(m).forEach((p, e) => { groesster = Math.max(groesster, p.distanceTo(ruhe[e]!)); }); }
      return groesster;
    };
    const sacht = ausschlag({ fortschritt: 0 }), arg = ausschlag({ fortschritt: 1 });
    expect(sacht).toBeGreaterThan(0.02);
    expect(arg).toBeGreaterThan(sacht * 1.5);
    m.zustand('fertig');
    expect(Math.max(...ecken(m).map((p, e) => p.distanceTo(ruhe[e]!)))).toBeLessThan(1e-6);
  });
});

describe('Benutzen', () => {
  it('die Sprungfeder schnellt hoch, sackt zusammen und ist nach der Pause von 1,5 s wieder bereit', () => {
    const m = fertig('sprungfeder'), oben = (): number => kasten(m).max.y, ruhe = oben();
    m.benutzen();
    let hoechste = 0;
    for (let k = 0; k < 12; k++) { m.aktualisieren(1 / 60); hoechste = Math.max(hoechste, oben()); }
    expect(hoechste).toBeGreaterThan(ruhe + 0.25);
    laufe(m, 0.7);
    expect(oben()).toBeLessThan(ruhe - 0.1);
    laufe(m, 0.7);
    expect(Math.abs(oben() - ruhe)).toBeLessThan(0.05);
  });

  it('die Blinklampe blitzt höchstens dreimal je Sekunde und bleibt danach dunkel', () => {
    const m = fertig('blinklampe'), breit = (): number => { const { min, max } = kasten(m); return max.x - min.x; };
    m.benutzen();
    let blitze = 0, hell = false;
    for (let k = 0; k < 60; k++) { m.aktualisieren(1 / 60); const jetzt = breit() > 1.6; if (jetzt && !hell) blitze++; hell = jetzt; }
    expect(blitze).toBeGreaterThanOrEqual(1);
    expect(blitze).toBeLessThanOrEqual(3);
    expect(breit()).toBeLessThan(1);
  });

  it('das Pappdach knickt beim Treffer und bleibt geknickt', () => {
    const m = fertig('pappdach'), first = (): number => Math.max(...ecken(m).filter((p) => Math.abs(p.x) < 0.05).map((p) => p.y)), vorher = first();
    m.benutzen();
    laufe(m, 0.6);
    expect(first()).toBeLessThan(vorher - 0.4);
    laufe(m, 5);
    expect(first()).toBeLessThan(vorher - 0.4);
  });

  it('der Ballonkorb wirft beim Losfahren das Haltetau ab und schwankt', () => {
    const m = fertig('ballonkorb'), rechts = (): number => Math.max(...ecken(m).filter((p) => p.y < 0.3).map((p) => p.x)), vorher = rechts();
    m.benutzen();
    laufe(m, 1);
    expect(rechts()).toBeLessThan(vorher - 0.15);
    const lagen = Array.from({ length: 30 }, () => { laufe(m, 0.1); return kasten(m).max.x; });
    expect(Math.max(...lagen) - Math.min(...lagen)).toBeGreaterThan(0.05);
  });

  it('wer später dazukommt, sieht sofort das Ergebnis', () => {
    const [frueh, spaet] = [fertig('pappdach'), fertig('pappdach')];
    frueh.benutzen();
    laufe(frueh, 4);
    spaet.benutzen(4);
    expect(kasten(spaet).max.y).toBeCloseTo(kasten(frueh).max.y, 3);
  });
});

describe('Speicher', () => {
  it('teilt die Form je Art und Maß und gibt sie erst mit dem letzten Bauwerk frei, auch bei doppeltem Entsorgen', () => {
    const a = baueBauwerk('leiter', { guete: 'hoch' }), b = baueBauwerk('leiter', { guete: 'hoch', hoehe: 2.5 }), hoch = baueBauwerk('leiter', { guete: 'hoch', hoehe: 5 });
    const g = netze(a)[0]!.geometry, frei = vi.fn();
    expect(netze(b)[0]!.geometry).toBe(g);
    expect(netze(hoch)[0]!.geometry).not.toBe(g);
    g.addEventListener('dispose', frei);
    a.entsorgen();
    a.entsorgen();
    expect(frei).not.toHaveBeenCalled();
    b.entsorgen();
    expect(frei).toHaveBeenCalledTimes(1);
    hoch.entsorgen();
  });
});
