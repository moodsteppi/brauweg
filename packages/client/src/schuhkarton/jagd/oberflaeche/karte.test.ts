/** Karte und Wegpunkt der Menschen und die Echos am Rand ohne Browser: was darauf steht und wo das Zeichen am Schirm sitzt. */
import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { ROHREBENE } from '@brauweg/schuhkarton-kern/jagd/rohre';
import type { SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { alleSchluessel, frischeSicht, ich, insKarton, istFrei, kenntAusgaenge, stelle, werkzeug } from '../proben/spielbilder';
import { auswegRaender, ausweichen } from './Auswege';
import { echoPlatz } from './Horchpfeile';
import { kartenlage } from './Minikarte';
import { platzAmSchirm } from './Wegpunkt';

describe('Karte', () => {
  it('Norden ist oben: Der eigene Pfeil dreht sich mit dem Blick, nicht die Karte', () => {
    const s = frischeSicht('mensch'), grad = (gier: number): number => (kartenlage(s, gier)!.ich.grad + 360) % 360;
    // gier π schaut nach −z, und das ist auf der Karte oben.
    expect([grad(Math.PI), grad(Math.PI / 2), grad(0), grad(-Math.PI / 2)]).toEqual([0, 90, 180, 270]);
  });
  it('zeigt die Mitspieler, wer im Schuhkarton sitzt, was noch zu holen ist, und wer draußen ist, nicht mehr', () => {
    const s = frischeSicht('mensch'); insKarton(s, 1); istFrei(s, 2);
    s.kaesten.forEach((k, i) => { k.zustand = i === 1 ? 'zu' : 'leer'; });
    const k = kartenlage(s, 0)!;
    expect(k.andere).toEqual([expect.objectContaining({ id: 1, karton: true })]);
    Object.assign(s.menschen.find((m) => m.id === 1)!, { x: 12, z: 34 }); expect(kartenlage(s, 0)!.andere).toEqual([{ id: 1, skin: 1, x: 12, z: 34, karton: false }]);
    expect([k.ich.skin, k.kaesten, k.alle]).toEqual([0, [1], false]);
    // Wer eine andere Figur trägt, hat auch auf der Karte deren Farbe.
    for (const x of s.sitze) if (x.mensch !== null) x.skin = (5 - x.mensch) as SkinId;
    expect([kartenlage(s, 0)!.ich.skin, kartenlage(s, 0)!.andere[0]!.skin]).toEqual([5, 4]);
    alleSchluessel(s); expect(kartenlage(s, 0)!.alle).toBe(true);
  });
  it('zeigt an jedem Ausgang, was man über ihn weiß; wer selbst draußen ist, braucht keine Karte', () => {
    const s = frischeSicht('mensch'), raus = DURCHGAENGE.find((d) => d.art === 'klappe')!, stand = (): string[] => kartenlage(s, 0)!.ausgaenge.map((a) => a.stand), wo = (): string => kartenlage(s, 0)!.ausgaenge.find((a) => a.nr === raus.nr)!.stand;
    expect(stand()).toEqual(Array.from({ length: 8 }, () => 'frage'));
    kenntAusgaenge(s, 'klappe', 'luke', 'abfluss'); expect(stand().sort()).toEqual(['nichts', 'nichts', 'nichts', 'nichts', 'nichts', 'zu', 'zu', 'zu']);
    expect(kartenlage(s, 0)!.ausgaenge.map((a) => a.farbe)).toEqual([0, null, 2, null, null, null, 0, null]);
    alleSchluessel(s); expect(wo()).toBe('zu');
    werkzeug(s, 'klappe'); expect(wo()).toBe('bereit');
    s.durchgaenge[raus.nr]!.zustand = 'offen'; expect(wo()).toBe('offen');
    istFrei(s, ich(s).id); expect(kartenlage(s, 0)).toBeNull();
  });
  it('ein Werkzeug steht darauf, solange es daliegt', () => {
    const s = frischeSicht('mensch');
    werkzeug(s, 'luke', 3); expect(kartenlage(s, 0)!.werkzeuge).toEqual([expect.objectContaining({ art: 'bolzenschneider', farbe: 2 })]);
    werkzeug(s, 'luke'); expect(kartenlage(s, 0)!.werkzeuge).toEqual([]);
  });
  it('unter der Erde zeigt sie die Gänge, im Garten rückt sie weg, bis der Zaun darauf ist', () => {
    const s = frischeSicht('mensch'), wo = (): string => { const k = kartenlage(s, 0)!; return ['unten', 'rohr', 'draussen'].filter((n) => k[n as 'unten' | 'rohr' | 'draussen']).join(' '); };
    expect(wo()).toBe('');
    stelle(s, { x: 14, y: -2.2, z: 17 }); expect(wo()).toBe('unten');
    stelle(s, { x: 30, y: 0, z: -4 }); expect(wo()).toBe('draussen');
    // Die Rohre in den Außenwänden zählen nicht als draußen: Die Karte bleibt beim Haus.
    stelle(s, { x: -0.6, y: ROHREBENE, z: 12 }); expect(wo()).toBe('rohr');
  });
  it('verrät nichts über das Alien', () => {
    const s = frischeSicht('mensch'), vorher = JSON.stringify(kartenlage(s, 0));
    s.alien.hand.x += 10; s.alien.hand.z += 5; s.alien.geste = 'greifen';
    expect(JSON.stringify(kartenlage(s, 0))).toBe(vorher);
  });
});

describe('Wegpunkt', () => {
  const hoch = { b: 390, h: 844 }, quer = { b: 844, h: 390 };
  it('schwebt über der Stelle, wenn sie im Bild ist, und seine Spitze zeigt hinunter', () => {
    const p = platzAmSchirm({ x: 0.5, y: 0.5 }, 0, hoch);
    expect(p).toMatchObject({ x: 195, rand: false, dreh: 180 }); expect(p.y).toBeLessThan(422);
  });
  it('sonst klebt er am Rand und zeigt dorthin, nie unter Uhr, Karte oder Knöpfe', () => {
    for (const r of [hoch, quer]) for (let grad = 0; grad < 360; grad += 15) {
      const p = platzAmSchirm(null, grad, r);
      expect(p.rand).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(39); expect(p.x).toBeLessThanOrEqual(r.b - 39);
      expect(p.y).toBeGreaterThanOrEqual(80); expect(p.y).toBeLessThanOrEqual(r.h - Math.min(170, r.h * 0.3) + 1);
    }
    expect(platzAmSchirm(null, 90, hoch)).toMatchObject({ x: 350, dreh: 90 });
    expect(platzAmSchirm(null, 270, hoch).x).toBe(40);
    // Vor einem, aber außerhalb des Bildes: Die Stelle selbst sagt, auf welcher Seite.
    expect(platzAmSchirm({ x: 1.8, y: 0.5 }, 0, hoch).x).toBe(350);
  });
  it('nichts wird unendlich, auch nicht genau in der Mitte oder ohne Fläche', () => {
    for (const p of [platzAmSchirm(null, 0, { b: 0, h: 0 }), platzAmSchirm({ x: 0.5, y: 5 }, 0, hoch), platzAmSchirm({ x: -40, y: -40 }, 0, quer)]) for (const w of [p.x, p.y, p.dreh]) expect(w).not.toBeNaN();
  });
});

describe('Echo am Rand', () => {
  it('liegt in jeder Richtung ganz im Bild und nie unter den Knöpfen', () => {
    for (const f of [{ b: 390, h: 844, knoepfe: { x: 190, y: 650 } }, { b: 320, h: 568, knoepfe: { x: 120, y: 374 } }, { b: 740, h: 360, knoepfe: { x: 540, y: 166 } }]) for (let grad = 0; grad < 360; grad += 5) {
      const { x, y } = echoPlatz(grad, f);
      expect(x).toBeGreaterThanOrEqual(56); expect(x).toBeLessThanOrEqual(f.b - 56);
      expect(y).toBeGreaterThanOrEqual(50); expect(y).toBeLessThanOrEqual(f.h - 56);
      expect(x <= f.knoepfe.x - 56 || y <= f.knoepfe.y - 56, `${f.b}x${f.h} ${grad}°`).toBe(true);
    }
  });
});

describe('Pfeile zu den Ausgängen', () => {
  const SCHIRME = [{ b: 390, h: 844 }, { b: 320, h: 568 }, { b: 844, h: 390 }, { b: 640, h: 300 }], knopfecke = ({ b, h }: { b: number; h: number }) => ({ x: b - 170, y: h - 160 });
  it('kleben ganz am Rand, nie auf den Knöpfen und nie zwei übereinander', () => {
    for (const r of SCHIRME) for (const rolle of ['mensch', 'alien'] as const) for (let dreh = 0; dreh < 360; dreh += 10) {
      const raender = auswegRaender(r, rolle), k = knopfecke(r), belegt: { x: number; y: number; weg: number }[] = [];
      // Alle vier fast in derselben Richtung: So liegen sie, wenn man in der Ecke steht.
      for (const grad of [dreh, dreh + 8, dreh + 16, dreh + 100]) {
        const p = ausweichen(platzAmSchirm(null, grad, r, raender, 0), raender, k, belegt), wo = `${r.b}x${r.h} ${rolle} ${grad}`;
        expect(p.x > k.x - 20 && p.y > k.y - 20, wo).toBe(false);
        for (const a of belegt) expect(Math.hypot(a.x - p.x, a.y - p.y), wo).toBeGreaterThanOrEqual(35.9);
        expect(p.x, wo).toBeGreaterThanOrEqual(20); expect(p.x, wo).toBeLessThanOrEqual(r.b - 20); expect(p.y, wo).toBeLessThanOrEqual(r.h - 20);
        belegt.push({ x: p.x, y: p.y, weg: 36 });
      }
    }
  });
  it('beim Alien rutscht kein Ausgang auf das Gesicht am Rand', () => {
    for (const r of SCHIRME) for (let dreh = 0; dreh < 360; dreh += 5) {
      const raender = auswegRaender(r, 'alien'), k = knopfecke(r), belegt = [dreh, dreh + 90].map((g) => ({ ...echoPlatz(g % 360, { ...r, knoepfe: k }), weg: 62 }));
      for (const grad of [dreh, dreh + 8, dreh + 90, dreh + 180]) {
        const p = ausweichen(platzAmSchirm(null, grad, r, raender, 0), raender, k, belegt);
        for (const a of belegt) expect(Math.hypot(a.x - p.x, a.y - p.y), `${r.b}x${r.h} ${dreh} ${grad}`).toBeGreaterThanOrEqual(a.weg - 0.1);
        belegt.push({ x: p.x, y: p.y, weg: 36 });
      }
    }
  });
  it('was im Bild ist, bekommt sein Schild dort, wo es ist; unter den Knöpfen rückt es daneben', () => {
    const r = SCHIRME[0]!, raender = auswegRaender(r, 'mensch'), k = knopfecke(r), bei = (x: number, y: number) => ausweichen(platzAmSchirm({ x, y }, 0, r, raender, 0), raender, k, []);
    expect(bei(0.5, 0.5)).toMatchObject({ x: 195, y: 422, rand: false });
    expect(bei(0.8, 0.9)).toMatchObject({ x: k.x - 27, rand: true, dreh: 90 });
  });
});
