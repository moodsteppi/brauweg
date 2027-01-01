// @vitest-environment node
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { FEST } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BLAETTER, blattdruck, LIANENZIEL } from '@brauweg/schuhkarton-kern/jagd/blattsprung';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { Eingabe, Lauffigur } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BLATT, DT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { baueMensch, type Menschfigur } from '../modelle/mensch';
import { FIGUREN, type FigurNummer } from '../modelle/mensch/figuren';
import { blatthaltung, blattzug, Lianenkamera, lianenhoehe } from './blattbild';
import { haltungAus } from './figuren';

const E = (mehr: Partial<Eingabe> = {}): Eingabe => ({ x: 0, z: 0, springen: false, zieht: false, ...mehr });
/** Springt ins unterste Blatt und drückt immer, wenn `drueckt` es will. Alle Takte hintereinander. */
function lauf(drueckt: (f: Lauffigur) => boolean, takte: number): Lauffigur[] {
  let f = neueLauffigur({ x: BLAETTER[0]!.x + 0.8, y: 0, z: BLAETTER[0]!.z + 0.3 });
  return Array.from({ length: takte }, (_, i) => (f = menschSchritt(f, E({ springen: i === 0, zieht: i > 0 && drueckt(f) }), DT, FEST).figur));
}
const imGruenen = (f: Lauffigur): boolean => blattzug(f, 0)?.sitzt === true;

describe('Von Blatt zu Blatt im Bild', () => {
  it('ist der Knopf grün, trifft der Druck: So kommt man ohne einen Fehler ganz hinauf', () => {
    const alle = lauf(imGruenen, 240), oben = alle.find((f) => f.amBoden);
    expect(alle.every((f) => (f.blatt?.patzer ?? 0) === 0)).toBe(true);
    expect(oben && [oben.x, oben.y, oben.z]).toEqual([LIANENZIEL.x, LIANENZIEL.y, LIANENZIEL.z]);
  });
  it('der Ring kommt schon vor der Landung näher, liegt im Streifen, solange der Druck gilt, und läuft nie zurück', () => {
    let vorher = -Infinity, kam = false, gruen = 0;
    for (const f of lauf(() => false, 60)) {
      const z = blattzug(f, 0), b = f.blatt;
      if (!z || !b || z.schon) { vorher = -Infinity; continue; }
      expect(z.seit).toBeGreaterThan(vorher);
      vorher = z.seit;
      if (z.seit < 0) { kam = true; expect(b.lage).toBe('fliegt'); expect(z.sitzt).toBe(false); }
      // Auch einen Takt früher träfe der Druck schon: So viel darf der Server die Figur zurückrücken.
      if (b.lage === 'federt') expect(z.sitzt, `${b.seit}`).toBe([b.seit, b.seit + DT].every((t) => ['gut', 'genau'].includes(blattdruck(b, t))));
      gruen += z.sitzt ? 1 : 0;
    }
    expect(kam).toBe(true);
    expect(gruen * DT).toBeGreaterThanOrEqual(0.15);
  });
  it('wer steht, sinkt und geworfen wird, steht im Bild in der Haltung dazu, und danach nicht mehr', () => {
    const namen = lauf(imGruenen, 240).map((f) => haltungAus({ zustand: f.zustand, tempo: f.tempo, amBoden: f.amBoden, blatt: f.blatt && { ...f.blatt, fuesse: f.y } }).name);
    const wechsel = namen.filter((n, i) => n !== namen[i - 1]).slice(0, 7);
    expect(wechsel).toEqual(['schnellt', 'federt', 'stoesst', 'schnellt', 'federt', 'stoesst', 'schnellt']);
    expect(namen.at(-1)).toBe('steht');
  });
  it('je tiefer das Blatt, desto tiefer die Hocke, und beim Strecken geht es zurück', () => {
    const y = BLAETTER[2]!.y, stand = (lage: 'federt' | 'schnellt', tief: number) => blatthaltung({ nr: 2, lage, dauer: 0.1 }, y - tief).tempo;
    expect([stand('federt', 0), stand('schnellt', 0)]).toEqual([0, 1]);
    expect(stand('federt', 0.4)).toBeGreaterThan(stand('federt', 0.2));
    expect(stand('schnellt', 0.4)).toBeLessThan(stand('schnellt', 0.2));
  });
  it('die Kamera fährt mit hinauf, ohne zu wippen und ohne einen Satz', () => {
    const kamera = new Lianenkamera();
    let war: { x: number; y: number; z: number } | null = null, hoch = 0;
    for (const f of lauf(imGruenen, 240)) {
      const k = kamera.bild(DT, f, f.blatt ? f : null);
      if (war) { expect(Math.hypot(k.x - war.x, k.z - war.z)).toBeLessThan(0.45); expect(k.y).toBeGreaterThanOrEqual(war.y - 1e-6); }
      if (f.blatt) hoch = Math.max(hoch, lianenhoehe(f));
      war = { ...k };
    }
    expect(hoch).toBeGreaterThan(BLAETTER[BLATT.anzahl - 1]!.y);
  });
});

describe('Alle Figuren in den Blättern', () => {
  /** Zehen und Ferse beider Schuhe über der Stelle, an der die Figur steht. */
  const sohlen = (m: Menschfigur, nummer: FigurNummer): number[] => {
    m.gruppe.updateMatrixWorld(true);
    const [, hoch, lang] = FIGUREN[nummer].schuh;
    return ['schuhL', 'schuhR'].map((name) => Math.min(...[lang * 0.85, -lang * 0.45].map((z) => new Vector3(0, -hoch * 1.25, z).applyMatrix4(m.gruppe.getObjectByName(name)!.matrixWorld).y)));
  };
  const BILD = 1 / 60;
  it('kein Fuß schwebt über dem Blatt und keiner steckt darin, in der Hocke so wenig wie beim Strecken', () => {
    for (const farbe of SKINS) {
      const m = baueMensch({ farbe, guete: 'niedrig' });
      // Sinken, unten umkehren, ausschwingen und ruhen: Das Tempo ist die Tiefe.
      for (let t = 0; t < 2.5; t += BILD) {
        m.zustand('federt', Math.max(0, 0.18 + Math.exp(-1.2 * t) * (1.1 * Math.sin(3.4 * t) - 0.18 * Math.cos(3.4 * t))));
        m.aktualisieren(BILD);
        if (t > 0.1) for (const y of sohlen(m, farbe)) expect(Math.abs(y), `Figur ${farbe} bei ${t.toFixed(2)} s`).toBeLessThan(0.03);
      }
      for (let t = 0; t <= 0.1; t += BILD) {
        m.zustand('stoesst', t / 0.1);
        m.aktualisieren(BILD);
        for (const y of sohlen(m, farbe)) expect(Math.abs(y), `Figur ${farbe} beim Strecken`).toBeLessThan(0.05);
      }
      m.entsorgen();
    }
  });
  it('im Flug zieht sie die Füße an und streckt sie zum Landen wieder nach unten', () => {
    for (const farbe of SKINS) {
      const m = baueMensch({ farbe, guete: 'niedrig' }), hoch: number[] = [];
      for (let t = 0; t < 0.5; t += BILD) { m.zustand('schnellt', 0.51); m.aktualisieren(BILD); hoch.push(Math.min(...sohlen(m, farbe))); }
      const oben = Math.max(...hoch), wann = hoch.indexOf(oben) / hoch.length;
      expect(oben, `Figur ${farbe}`).toBeGreaterThan(FIGUREN[farbe].bein * 0.22);
      expect(wann).toBeGreaterThan(0.3); expect(wann).toBeLessThan(0.8);
      expect(hoch.at(-1)!).toBeLessThan(oben * 0.5);
      m.entsorgen();
    }
  });
});
