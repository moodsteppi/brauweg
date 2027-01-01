/**
 * Kommt jede Figur an jeder Lücke vorbei, ohne einen Faden zu berühren? Gemessen werden die Ecken, die auch gezeichnet würden, gegen dieselben Fäden, die das Bild zeigt (netzform.ts), über die
 * ganze Dauer der Bewegung und bis sie wieder steht, in beide Richtungen und auf der Schräge des Gangs.
 */
import { ebeneX, netzweg, platzX } from '@brauweg/schuhkarton-kern/jagd/lasernetz';
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import { NETZ } from '@brauweg/schuhkarton-kern/jagd/werte';
import { SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { baueMensch } from '../modelle/mensch';
import { netzhaltung, netzseite } from './netzbild';
import { bauscht, bisWand, faeden, fadenabstand, fadenlinie, LUECKEN } from './netzform';
import { gangboden } from './modelle/gangbogen';

const HALB = 0.85, BILD = 1 / 60;
/** So dick (m) ist die Scheibe um eine Ebene, in der gemessen wird. */
const SCHEIBE = 0.03;
/** Fäden, die sich eben an Wand und Boden gelegt haben, hängen niemandem im Weg. */
const ANLIEGT = 0.09;

/** Der kleinste Abstand (m) zu einem Faden irgendeiner Ebene, und was ihn hatte. `bis`: So lange (in Teilen der Dauer) wird gemessen. */
function engste(skin: (typeof SKINS)[number], nr: number, hin: 1 | -1, folge: number, bis = 1.3): { abstand: number; wo: string } {
  const m = baueMensch({ farbe: skin, guete: 'niedrig' }), netz = m.gruppe.children.find((k): k is SkinnedMesh => k instanceof SkinnedMesh)!, ort = netz.geometry.getAttribute('position'), v = new Vector3();
  const platz = hin > 0 ? nr : nr + 1, dauer = NETZ.hindurch / (1 + NETZ.flotter * folge);
  let abstand = Infinity, wo = '';
  const stelle = (u: number): void => { const x = platzX(platz) + hin * NETZ.abstand * netzweg(Math.min(1, u)); m.gruppe.position.set(x, gangboden(x), 0); m.gruppe.rotation.y = (hin * Math.PI) / 2; };
  const zeige = (lage: 'steht' | 'huscht', seit: number): void => { const { name, tempo } = netzhaltung({ platz, hin, lage, dauer, folge: 0, seit }); m.zustand(name, tempo); m.aktualisieren(BILD); };
  stelle(0);
  for (let i = 0; i < 30; i++) zeige('steht', 0.4);
  for (let t = 0; t <= dauer * bis; t += BILD) {
    const u = t / dauer;
    stelle(u);
    zeige(u <= 1 ? 'huscht' : 'steht', u <= 1 ? t : 0);
    m.gruppe.updateMatrixWorld(true);
    netz.skeleton.update();
    // Seine Ebene steht offen, die nächste ist noch zu, die anderen ruhen.
    const ebenen = LUECKEN.map((_, e) => faeden(e).map((f) => fadenlinie(e, f, e === nr ? 1 : e === nr + hin ? 0 : 0.66, bauscht((e - nr) * hin, u))));
    for (let i = 0; i < ort.count; i++) {
      netz.applyBoneTransform(i, v.fromBufferAttribute(ort, i)).applyMatrix4(netz.matrixWorld);
      const e = Math.round((v.x - ebeneX(0)) / NETZ.abstand), y = v.y - gangboden(ebeneX(e));
      if (e < 0 || e >= NETZ.ebenen || Math.abs(v.x - ebeneX(e)) > SCHEIBE || y < ANLIEGT || bisWand(v.z, y, 0, 1) < ANLIEGT || HALB - Math.abs(v.z) < ANLIEGT) continue;
      const d = fadenabstand(ebenen[e]!, v.z, y);
      if (d < abstand) { abstand = d; wo = `Ebene ${e} bei ${u.toFixed(2)}: ${v.z.toFixed(2)} ${y.toFixed(2)}`; }
    }
  }
  m.entsorgen();
  return { abstand, wo };
}

describe('durch das Lasernetz, ohne einen Faden zu berühren', () => {
  for (const nr of LUECKEN.keys()) it(`Ebene ${nr + 1}: alle Figuren, hin und zurück`, () => {
    for (const skin of SKINS) for (const hin of [1, -1] as const) {
      const { abstand, wo } = engste(skin, nr, hin, 0);
      // Halb so dick ist ein Faden samt Hof in der Mitte.
      expect(abstand, `Figur ${skin}, ${hin > 0 ? 'hin' : 'zurück'}, ${wo}`).toBeGreaterThan(0.012);
    }
  }, 60_000);

  it('wer davor wartet, steht weder in der nächsten Ebene noch in der, aus der er kam', () => {
    for (const skin of SKINS) for (const hin of [1, -1] as const) {
      const m = baueMensch({ farbe: skin, guete: 'niedrig' }), netz = m.gruppe.children.find((k): k is SkinnedMesh => k instanceof SkinnedMesh)!, ort = netz.geometry.getAttribute('position'), v = new Vector3(), x = platzX(2);
      m.gruppe.position.set(x, gangboden(x), 0); m.gruppe.rotation.y = (hin * Math.PI) / 2;
      for (let t = 0; t < 1.6; t += BILD) {
        const { name, tempo } = netzhaltung({ platz: 2, hin, lage: 'steht', dauer: 0, folge: 0, seit: t });
        m.zustand(name, tempo); m.aktualisieren(BILD);
        if (t < 0.3) continue;
        m.gruppe.updateMatrixWorld(true); netz.skeleton.update();
        for (let i = 0; i < ort.count; i += 3) {
          netz.applyBoneTransform(i, v.fromBufferAttribute(ort, i)).applyMatrix4(netz.matrixWorld);
          expect(Math.abs(v.x - x), `Figur ${skin}, ${hin > 0 ? 'hin' : 'zurück'}, ${v.x > x === hin > 0 ? 'vorn' : 'hinten'}`).toBeLessThan(NETZ.abstand / 2 - 0.01);
        }
      }
      m.entsorgen();
    }
  }, 60_000);

  it('auch nach vielen Treffern, wenn alles schneller geht', () => {
    for (const [nr, skin] of [[0, 2], [1, 13], [2, 6], [3, 0], [4, 7]] as const) { const { abstand, wo } = engste(skin, nr, 1, NETZ.folge); expect(abstand, `Ebene ${nr + 1}, Figur ${skin}, ${wo}`).toBeGreaterThan(0.005); }
  }, 30_000);

  it('die Messung merkt es, wenn jemand einfach geradeaus hindurchliefe', () => {
    const m = baueMensch({ farbe: 0, guete: 'niedrig' }), netz = m.gruppe.children.find((k): k is SkinnedMesh => k instanceof SkinnedMesh)!, ort = netz.geometry.getAttribute('position'), v = new Vector3();
    m.zustand('steht'); for (let i = 0; i < 30; i++) m.aktualisieren(BILD);
    m.gruppe.updateMatrixWorld(true); netz.skeleton.update();
    for (const nr of LUECKEN.keys()) {
      const linien = faeden(nr).map((f) => fadenlinie(nr, f, 1));
      let nah = Infinity;
      for (let i = 0; i < ort.count; i++) { netz.applyBoneTransform(i, v.fromBufferAttribute(ort, i)); if (Math.abs(v.z) < SCHEIBE) nah = Math.min(nah, fadenabstand(linien, v.x, v.y)); }
      expect(nah, `Ebene ${nr + 1}`).toBeLessThan(0.02);
    }
    m.entsorgen();
  });
});

it('jede Lücke ist eine andere: zwei oben, zwei unten, eine an der Seite, und die späteren sind enger', () => {
  const [a, b, c, d, e] = LUECKEN as readonly [typeof LUECKEN[0], typeof LUECKEN[0], typeof LUECKEN[0], typeof LUECKEN[0], typeof LUECKEN[0]], oben = (f: typeof a): number => f.y + f.hoch, unten = (f: typeof a): number => f.y - f.hoch;
  for (const f of [a, d]) expect(unten(f)).toBeGreaterThan(0.55);
  for (const f of [b, e]) expect(oben(f)).toBeLessThan(1);
  expect(oben(e)).toBeLessThan(oben(b) - 0.1);
  expect(d.breit).toBeLessThan(a.breit - 0.1);
  expect(c.q - c.breit).toBeGreaterThan(-0.05);
  // Von drüben liegt dieselbe Lücke auf der anderen Hand.
  expect(netzseite(1)).toBe(-netzseite(-1));
});
