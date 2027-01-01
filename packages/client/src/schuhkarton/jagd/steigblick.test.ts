/** Über Absätze zu den Kästchen hinauf: Die Wege folgen aus dem Haus, die Kamera zeigt immer den nächsten Absatz, und wer hinabwill, den lässt sie. */
import { BADETUCH, SCHIFF } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { FEST, KAESTEN, MOEBEL } from '@brauweg/schuhkarton-kern/jagd/arena';
import { imWasser } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { winkelIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KANTE } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { insBild, tiefe } from './ebene';
import { kurz, Menschkamera, richtungAus, type Blickziel, type Kameralage } from './kamera';
import { freierArm } from './kameraarm';
import { absaetze, Steigblick, type Absatz, type Steiger } from './steigblick';

const DT = 1 / 60, QUER = 844 / 390, HOCHKANT = 390 / 844, ZU = (): boolean => true, LEER = (): boolean => false;
const art = (a: Absatz): string => (a.teile[0] as { art?: string }).art ?? a.teile[0]!.id;
const mitte = (a: Absatz): Punkt3 => ({ x: a.teile[0]!.x, y: a.y, z: a.teile[0]!.z });
const gierZu = (a: Punkt, b: Punkt): number => Math.atan2(b.x - a.x, b.z - a.z);
const steht = (p: Punkt3, winkel = 0, tempo = 0): Steiger => ({ ...p, winkel, tempo });
/** Von oben nach unten gezählt und dann umgedreht: So kommt man hinauf. */
const wegZu = (kasten: number): Absatz[] => { const oben = absaetze().find((a) => a.kasten === kasten)!, weg = [oben]; for (let a: Absatz | undefined = oben; a;) { a = absaetze().find((b) => b.weiter === a); if (a) weg.unshift(a); } return weg; };
const GARAGE = 11, TISCH = 3, WANNE = 12;
const bretter = wegZu(GARAGE), tuch = wegZu(TISCH);
function imBild(b: Kameralage, seiten: number, p: Punkt3): { x: number; y: number; tief: number } {
  const r = richtungAus(b.gier, b.neigung), d = { x: p.x - b.ort.x, y: p.y - b.ort.y, z: p.z - b.ort.z }, s = Math.sin(b.neigung), tief = d.x * r.x + d.y * r.y + d.z * r.z, h = Math.tan((b.oeffnung * Math.PI) / 360) * tief;
  return { x: (-d.x * Math.cos(b.gier) + d.z * Math.sin(b.gier)) / h / seiten, y: (d.x * Math.sin(b.gier) * s + d.y * Math.cos(b.neigung) + d.z * Math.cos(b.gier) * s) / h, tief };
}
/** Die Garage liegt im Bild tiefer als nach den Regeln: So reicht die Szene ihn der Kamera. */
const sicht = (f: Steiger): Steiger => ({ x: f.x, y: insBild(f).y, z: f.z, winkel: f.winkel, tempo: f.tempo });
/** So lange steht er da, mit dem Blick, den die Szene ihm gäbe. */
const stehe = (k: Menschkamera, s: Steigblick, sekunden: number, f: Steiger, seiten = QUER, zu = ZU): Kameralage => { let b = k.bild(0, sicht(f), seiten, false, null, s.ziel(0, f, zu)); for (let t = 0; t < sekunden; t += DT) b = k.bild(DT, sicht(f), seiten, false, null, s.ziel(DT, f, zu)); return b; };

describe('Die Wege folgen aus dem Haus', () => {
  it('in der Garage geht es von der Werkzeugkiste über die Regalbretter, in der Küche vom Stuhl das Tischtuch hinauf, im Bad vom Rand aufs Schiff', () => {
    expect(bretter.map(art)).toEqual(['werkzeugkiste', 'regalbrett', 'regalbrett', 'regalbrett']);
    expect(tuch.map((a) => a.y)).toEqual([3.4, 6]); expect(tuch[0]!.halt.map((h) => h.id)).toEqual(['tischtuch']);
    const rand = wegZu(WANNE); expect(rand.at(-1)!.y).toBe(SCHIFF.deck); expect(rand[0]).toMatchObject({ breit: true, rang: 1 });
  });

  it('jedes Kästchen, das auf einem Möbel steht, hat seinen Absatz; das im Raumschiff nicht, denn dorthin springt niemand', () => {
    const da = absaetze().flatMap((a) => a.kasten ?? []).sort((a, b) => a - b), oben = KAESTEN.filter((k) => k.y > 0.3).map((k) => k.nr);
    // Das auf dem Riff steht unter Wasser: Dorthin schwimmt man.
    expect(oben.filter((nr) => !da.includes(nr) && !imWasser(KAESTEN[nr]!))).toEqual([10]);
  });

  it('jeder Schritt führt höher, und keiner durch eine Wand oder in den Schuhkarton', () => {
    for (const a of absaetze()) { if (a.weiter) { expect(a.weiter.y, art(a)).toBeGreaterThan(a.y); expect(a.weiter.rang).toBe(a.rang - 1); expect(a.halt.length).toBeGreaterThan(0); } }
  });
});

describe('Der Blick die Regalbretter hinauf', () => {
  it.each([['quer', QUER], ['hochkant', HOCHKANT]])('auf jedem Absatz liegt der nächste nach gut einer Sekunde im Bild, und die Kamera steckt in nichts: %s', (_, seiten) => {
    // Wo man klettert, genügt das Stück, nach dem man zuerst greift.
    for (const a of [...bretter, tuch[0]!]) if (a.weiter) for (let gier = -3; gier < 3.1; gier += 1.1) {
      const k = new Menschkamera(), s = new Steigblick(), f = steht(mitte(a), gier); k.neu(gier);
      const b = stehe(k, s, 1.3, f, seiten), ziel = { ...a.blick, y: Math.min(a.weiter.y, a.y + KANTE.hoehe) }, q = imBild(b, seiten, insBild(ziel)), auge = { x: f.x, y: f.y + 1.1, z: f.z }, arm = Math.hypot(b.ort.x - f.x, b.ort.y + tiefe(f) - auge.y, b.ort.z - f.z), wo = `${art(a)} ${a.y}, Blick von ${gier.toFixed(1)}`;
      expect(Math.abs(kurz(k.gier - gierZu(f, ziel))), wo).toBeLessThan(0.05);
      expect(q.tief, wo).toBeGreaterThan(1); expect(Math.abs(q.x), wo).toBeLessThan(0.2); expect(Math.abs(q.y), wo).toBeLessThan(0.85);
      // Näher als ihr kleinster Abstand rückt sie nirgends heran; sonst ist zwischen ihr und ihm alles frei.
      if (arm > (seiten > 1 ? 2.15 : 2.65)) expect(freierArm(auge, { ...b.ort, y: b.ort.y + tiefe(f) }), wo).toBe(1);
    }
  });

  it.each([['Garage', GARAGE], ['Küche', TISCH]])('wer nur dorthin läuft, wohin die Kamera zeigt, und dabei springt, kommt oben an, und nichts reißt: %s', (_, kasten) => {
    const weg = wegZu(kasten), k = new Menschkamera(), s = new Steigblick(), f0 = neueLauffigur(mitte(weg[0]!), 0), oben = weg.at(-1)!;
    k.neu(2); let war = 2, t = 0, f = f0;
    for (; t < 25 && !(f.amBoden && Math.abs(f.y - oben.y) < 0.03); t += DT) {
      const sprung = s.ziel(DT, f, ZU); k.bild(DT, sicht(f), QUER, false, null, sprung);
      expect(Math.abs(kurz(k.gier - war)), `nach ${t.toFixed(1)} s`).toBeLessThan(0.07); war = k.gier;
      // Erst schauen, dann laufen; gesprungen wird vor der Kante.
      const auf = weg.find((a) => f.amBoden && Math.abs(a.y - f.y) < 0.03 && a.weiter), gedreht = auf ? Math.abs(kurz(k.gier - gierZu(f, auf.blick))) < 0.1 : true;
      const am = auf?.teile[0], rand = am ? Math.min(...[[am.x, am.b, f.x, Math.sin(k.gier)], [am.z, am.t, f.z, Math.cos(k.gier)]].map(([m, b, p, r]) => (Math.abs(r!) < 0.3 ? 9 : (m! + Math.sign(r!) * b! / 2 - p!) * Math.sign(r!)))) : 9;
      f = menschSchritt(f, { x: gedreht ? Math.sin(k.gier) : 0, z: gedreht ? Math.cos(k.gier) : 0, springen: f.amBoden && gedreht && rand < 0.25 }, DT, FEST).figur;
    }
    expect(f.y).toBeCloseTo(oben.y, 1); expect(t).toBeLessThan(20);
  });

  it('im Sprung gilt das Ziel von eben, und dasselbe Ziel ist immer derselbe Gegenstand', () => {
    const s = new Steigblick(), a = bretter[1]!, z = s.ziel(DT, steht(mitte(a)), ZU);
    expect(z).toBe(a.blick); expect(s.ziel(DT, steht({ ...mitte(a), x: mitte(a).x + 0.4 }), ZU)).toBe(z);
    expect(s.ziel(DT, steht({ ...mitte(a), y: a.y + 0.7 }), ZU)).toBe('flug');
  });

  it('wer selbst wischt, behält den Blick, solange der Finger liegt', () => {
    const k = new Menschkamera(), s = new Steigblick(), f = steht(mitte(bretter[1]!)); k.neu(0); stehe(k, s, 1.5, f);
    k.halte(true); k.drehe(200, 0); const mein = k.gier; stehe(k, s, 3, f); expect(k.gier).toBeCloseTo(mein, 3);
  });
});

describe('Und wann sie Ruhe gibt', () => {
  const [kiste, unten, dann] = bretter as [Absatz, Absatz, Absatz];

  it('wer davonläuft oder hinabspringt, den dreht sie nicht herum, bis er wieder hinschaut', () => {
    const s = new Steigblick(), hin = winkelIn(Math.PI / 2), fort = winkelIn(-Math.PI / 2), lauf = (a: Absatz, w: number, zeit = 1): Blickziel | 'flug' | null => { let z: Blickziel | 'flug' | null = null; for (let t = 0; t < zeit; t += DT) z = s.ziel(DT, steht(mitte(a), w, 4), ZU); return z; };
    expect(lauf(dann, hin)).toBe(dann.blick); expect(lauf(dann, fort)).toBeNull();
    // Hinab aufs Brett darunter: Dort schaut er weiter hinab, auch wenn er stehen bleibt.
    expect(s.ziel(DT, steht({ ...mitte(unten), y: 3.6 }, fort, 4), ZU)).toBeNull();
    expect(lauf(unten, fort)).toBeNull(); expect(s.ziel(DT, steht(mitte(unten), fort), ZU)).toBeNull();
    expect(lauf(unten, hin)).toBe(unten.blick);
  });

  it('wer von einem anderen Weg herüberkommt, ist nicht hinabgestiegen', () => {
    const s = new Steigblick(), laden = absaetze().filter((a) => art(a) === 'lade').sort((a, b) => a.y - b.y);
    expect(laden).toHaveLength(2); s.ziel(DT, steht(mitte(dann)), ZU);
    expect(s.ziel(DT, steht(mitte(laden[0]!), 2), ZU)).toBe(laden[0]!.blick);
  });

  it('gleich nach der Landung zählt der Schwung noch nicht als Umkehr', () => {
    const s = new Steigblick(); s.ziel(DT, steht(mitte(kiste)), ZU);
    for (let t = 0; t < 0.5; t += DT) expect(s.ziel(DT, steht(mitte(unten), winkelIn(-Math.PI / 2), 4), ZU)).toBe(unten.blick);
  });

  it('am Boden fängt sie erst dicht davor an, und nur, wenn er hinschaut', () => {
    const { x, z } = kiste.teile[0]!, vor = (weit: number, w = 0): Steiger => steht({ x, y: 0, z: z - 0.7 - weit }, w, 4), s = new Steigblick();
    expect(s.ziel(DT, vor(1), ZU)).toMatchObject({ steiler: 0.06 }); expect(s.ziel(DT, { ...vor(0.5), y: 0.6 }, ZU)).toBe('flug');
    expect(s.ziel(DT, vor(2.5), ZU)).toBeNull(); expect(s.ziel(DT, vor(1, Math.PI), ZU)).toBeNull(); expect(s.ziel(DT, vor(1, Math.PI / 2), ZU)).toBeNull();
    // Im Tunnel darunter liegt alles das über ihm.
    expect(s.ziel(DT, { ...vor(1), y: -3 }, ZU)).toBeNull();
  });

  it('oben schaut sie einmal zum Kästchen, und steckt darin kein Schlüssel mehr, gar nicht', () => {
    const platte = tuch[1]!, rand = steht({ x: 51, y: 6, z: 41 }), s = new Steigblick();
    expect(s.ziel(DT, rand, ZU)).toBe(platte.blick); for (let t = 0; t < 1.2; t += DT) s.ziel(DT, rand, ZU);
    expect(s.ziel(DT, rand, ZU)).toBeNull();
    expect(new Steigblick().ziel(DT, rand, LEER)).toBeNull();
    // Der Weg hinauf bleibt derselbe, ob noch einer darin ist oder nicht.
    expect(new Steigblick().ziel(DT, steht(mitte(tuch[0]!)), LEER)).toBe(tuch[0]!.blick);
  });

  it('auf dem Wannenrand zieht sie nur, wer zum Schiff schaut; am Hahn und auf dem Sofa ist Ruhe', () => {
    const rand = { x: BADETUCH.aussen.x - 1.5, y: 4.2, z: 58.2 }, s = new Steigblick();
    expect(s.ziel(DT, steht(rand, -Math.PI / 2, 4), ZU)).toBeNull(); expect(s.ziel(DT, steht(rand, 0), ZU)).not.toBeNull();
    for (let t = 0; t < 1; t += DT) s.ziel(DT, steht(rand, -Math.PI / 2, 4), ZU);
    expect(s.ziel(DT, steht(rand, -Math.PI / 2, 4), ZU)).toBeNull();
    const sofa = MOEBEL.find((m) => m.art === 'riesensofa')!; expect(new Steigblick().ziel(DT, steht(sofa), ZU)).toBeNull();
  });
});
