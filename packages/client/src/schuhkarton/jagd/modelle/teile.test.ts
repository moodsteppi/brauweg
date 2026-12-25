// @vitest-environment node
/**
 * Wacht über das, was man den Teilen im Bild erst spät ansieht: Kosten, ein Aufruf je Art, Blinken und
 * Verschwinden, und dass nichts im Speicher liegen bleibt.
 */
import { Color, InstancedMesh, Matrix4, Mesh, Quaternion, ShaderLib, Vector3, type BufferGeometry, type Material, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TEILE } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Guete, Modell } from '../../modelle/schnittstellen';
import { baueGeist, baueGlasstoff, gibBastelstoff, nimmBastelstoff } from './basteln/stoff';
import { baueTeil, baueTeile, BLINKDAUER, TEILFARBE, teilsymbol, teilsymbolAdresse, type Teilemodell, type Teillage } from './teile';

const GUETEN: Guete[] = ['hoch', 'niedrig'];
/** 32 Teile zugleich sollen am Handy höchstens ein Fünftel der 120.000 Dreiecke kosten. */
const DREIECKE: Record<Guete, number> = { hoch: 1600, niedrig: 800 };

const offen: Modell[] = [];
const merke = <T extends Modell>(m: T): T => { offen.push(m); return m; };
afterEach(() => { for (const m of offen.splice(0)) m.entsorgen(); });

const laufe = (m: Modell, sekunden: number): void => { for (let k = 0; k < Math.round(sekunden * 60); k++) m.aktualisieren(1 / 60); };
const lage = (id: number, art: Teillage['art'], rest?: number): Teillage => ({ id, art, x: id, y: 0, z: 0, ...(rest === undefined ? {} : { rest }) });
const reihen = (m: Teilemodell): InstancedMesh[] => {
  const aus: InstancedMesh[] = [];
  m.gruppe.traverseVisible((o) => { if (o instanceof InstancedMesh) aus.push(o); });
  return aus;
};
const reihe = (m: Teilemodell, name: string): InstancedMesh | undefined => reihen(m).find((n) => n.name === `teile-${name}`);
const groesse = (n: InstancedMesh, nr = 0): number => {
  const matrix = new Matrix4(), s = new Vector3();
  n.getMatrixAt(nr, matrix);
  matrix.decompose(new Vector3(), new Quaternion(), s);
  return s.x;
};

describe.each(GUETEN)('Teile in Güte %s', (guete) => {
  it.each(TEILE)('%s: Zahlen, Maß und Kosten stimmen', (art) => {
    const t = merke(baueTeil(art, { guete })), g = (t.gruppe.children[0] as Mesh).geometry as BufferGeometry;
    for (const name of ['position', 'normal', 'color', 'aLinie']) expect([...g.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
    expect(g.getIndex()!.count / 3).toBeLessThan(DREIECKE[guete]);
    // Kleiner wäre es am Handy keine zehn Pixel groß, größer hielte man es für ein Möbel. Nur der Ballon überragt die Figur.
    expect(Math.max(t.masse.b, t.masse.t, t.masse.h)).toBeGreaterThan(0.4);
    expect(Math.max(t.masse.b, t.masse.t, t.masse.h)).toBeLessThan(art === 'ballon' ? 1.45 : 1.35);
  });

  it('volle Arena: ein Aufruf je Art und einer für das Licht', () => {
    const m = merke(baueTeile({ guete }));
    m.zustand(Array.from({ length: 32 }, (_, k) => lage(k + 1, k < 24 ? TEILE[k % 8]! : 'knopf')));
    expect(reihen(m)).toHaveLength(TEILE.length + 1);
    expect(reihe(m, 'knopf')!.count).toBe(8);
    expect(reihe(m, 'licht')!.count).toBe(32);
  });
});

describe('Lose Teile', () => {
  it('haben je Art eine eigene Farbe', () => {
    const farben = TEILE.map((a) => { const c = new Color(TEILFARBE[a]).convertLinearToSRGB(); return [c.r, c.g, c.b]; });
    farben.forEach((a, i) => farben.slice(i + 1).forEach((b, j) => {
      expect(Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!), `${TEILE[i]} gegen ${TEILE[i + 1 + j]}`).toBeGreaterThan(0.12);
    }));
  });

  it('leere Arten kosten nichts', () => {
    const m = merke(baueTeile({ guete: 'niedrig' }));
    expect(reihen(m)).toHaveLength(0);
    m.zustand([lage(1, 'brett')]);
    expect(reihen(m).map((n) => n.name).sort()).toEqual(['teile-brett', 'teile-licht']);
  });

  it('gehen beim Aufheben nach kurzem Hochhüpfen weg', () => {
    const m = merke(baueTeile({ guete: 'niedrig' }));
    m.zustand([lage(1, 'brett'), lage(2, 'brett')]);
    m.zustand([lage(2, 'brett')]);
    expect(reihe(m, 'brett')!.count).toBe(2);
    laufe(m, 0.3);
    expect(reihe(m, 'brett')!.count).toBe(1);
    expect(new Vector3().setFromMatrixPosition(((n) => { const x = new Matrix4(); n.getMatrixAt(0, x); return x; })(reihe(m, 'brett')!)).x).toBeCloseTo(2);
    m.zustand([]);
    laufe(m, 0.3);
    expect(reihen(m)).toHaveLength(0);
  });

  it('blinken erst kurz vor dem Verschwinden und dann immer schneller', () => {
    const wechsel = (rest: number | undefined, sekunden: number): number => {
      const m = merke(baueTeile({ guete: 'niedrig' }));
      m.zustand([lage(1, 'feder', rest)]);
      let zahl = 0, klein = false;
      for (let k = 0; k < sekunden * 60; k++) {
        m.aktualisieren(1 / 60);
        const jetzt = groesse(reihe(m, 'feder')!) < 0.6;
        if (jetzt !== klein) zahl++;
        klein = jetzt;
      }
      return zahl;
    };
    expect(wechsel(undefined, 5)).toBe(0);
    expect(wechsel(BLINKDAUER + 3, 2.5)).toBe(0);
    const frueh = wechsel(BLINKDAUER, 2), spaet = wechsel(2, 2);
    expect(frueh).toBeGreaterThanOrEqual(3);
    expect(spaet).toBeGreaterThan(frueh * 1.8);
  });

  it('blinken weiter, wenn der Stand in jedem Bild neu gemeldet wird', () => {
    const m = merke(baueTeile({ guete: 'niedrig' })), gesehen = new Set<boolean>();
    for (let k = 0; k < 120; k++) { m.zustand([lage(1, 'feder', 5)]); m.aktualisieren(1 / 60); gesehen.add(groesse(reihe(m, 'feder')!) < 0.6); }
    expect(gesehen.size).toBe(2);
  });

  it('wachsen über den Vorrat hinaus, ohne eines zu verlieren', () => {
    const m = merke(baueTeile({ guete: 'niedrig' }));
    m.zustand(Array.from({ length: 90 }, (_, k) => lage(k + 1, 'schnur')));
    expect(reihe(m, 'schnur')!.count).toBe(90);
    expect(reihe(m, 'licht')!.count).toBe(90);
    expect(reihen(m)).toHaveLength(2);
  });

  it('was beim ersten Stand schon liegt, liegt sofort in voller Größe da; Neues ploppt auf', () => {
    const m = merke(baueTeile({ guete: 'niedrig' }));
    m.zustand([lage(1, 'haken')]);
    expect(groesse(reihe(m, 'haken')!)).toBeCloseTo(1);
    m.zustand([lage(1, 'haken'), lage(2, 'haken')]);
    expect(groesse(reihe(m, 'haken')!, 1)).toBeLessThan(0.1);
    laufe(m, 0.5);
    expect(groesse(reihe(m, 'haken')!, 1)).toBeCloseTo(1);
  });
});

describe('Speicher', () => {
  it('teilt die Form und gibt sie erst mit dem letzten Teil frei, auch wenn einer zweimal entsorgt', () => {
    const a = baueTeil('knopf', { guete: 'hoch' }), b = baueTeil('knopf', { guete: 'hoch' }), g = (a.gruppe.children[0] as Mesh).geometry;
    expect((b.gruppe.children[0] as Mesh).geometry).toBe(g);
    const frei = vi.fn();
    g.addEventListener('dispose', frei);
    a.entsorgen();
    a.entsorgen();
    expect(frei).not.toHaveBeenCalled();
    b.entsorgen();
    expect(frei).toHaveBeenCalledTimes(1);
  });
});

describe('Farbstoffe', () => {
  /** Die Änderungen sind Textersetzungen. Findet eine ihre Stelle nicht mehr, meldet niemand etwas, der Strich fehlt einfach. */
  const uebersetze = (m: Material, vorlage: { vertexShader: string; fragmentShader: string }): { vertexShader: string; fragmentShader: string } => {
    const s = { vertexShader: vorlage.vertexShader, fragmentShader: vorlage.fragmentShader, uniforms: {} };
    m.onBeforeCompile(s as unknown as WebGLProgramParametersWithUniforms, null as unknown as WebGLRenderer);
    return s;
  };

  it('Bastelstoff rechnet die Strichdicke mit der Lage des einzelnen Stücks', () => {
    const s = uebersetze(nimmBastelstoff().farbe, ShaderLib.toon);
    gibBastelstoff();
    expect(s.vertexShader).toContain('platz = instanceMatrix * platz;');
    expect(s.fragmentShader).toContain('!gl_FrontFacing) discard;');
  });

  it('Geist und Glas greifen und laufen in einem einzigen Durchgang', () => {
    const geist = baueGeist(), glas = baueGlasstoff(), g = uebersetze(geist.stoff, ShaderLib.toon), k = uebersetze(glas, ShaderLib.basic);
    expect(g.fragmentShader).toContain('uniform vec4 uGeist;');
    expect(g.fragmentShader).toContain('diffuseColor.a = uGeist.y');
    expect(k.vertexShader).toContain('vRichtung = normalMatrix');
    expect(k.fragmentShader).toContain('float rand = smoothstep');
    // Sonst zeichnet three beide Seiten einzeln: doppelte Aufrufe, und die Umrisslinie verschwindet.
    expect([geist.stoff.forceSinglePass, glas.forceSinglePass]).toEqual([true, true]);
    geist.entsorgen();
    glas.dispose();
  });
});

describe('Symbole', () => {
  it('gibt es für jede Art, jedes sieht anders aus und ist gültig verschachtelt', () => {
    const alle = TEILE.map(teilsymbol);
    expect(new Set(alle).size).toBe(TEILE.length);
    for (const s of alle) {
      expect(s).not.toMatch(/undefined|NaN/);
      const stapel: string[] = [];
      for (const [, zu, name, rest] of s.matchAll(/<(\/?)([a-z]+)([^>]*)>/g)) {
        if (zu) expect(stapel.pop()).toBe(name);
        else if (!rest!.endsWith('/')) stapel.push(name!);
      }
      expect(stapel).toEqual([]);
    }
    expect(decodeURIComponent(teilsymbolAdresse('haken').split(',').slice(1).join(','))).toBe(teilsymbol('haken'));
  });
});
