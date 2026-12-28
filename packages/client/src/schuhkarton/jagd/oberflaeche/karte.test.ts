/** Karte und Wegpunkt der Menschen und die Echos am Rand ohne Browser: was darauf steht und wo das Zeichen am Schirm sitzt. */
import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { describe, expect, it } from 'vitest';

import { alleSchluessel, frischeSicht, ich, insGlas, istFrei } from '../proben/spielbilder';
import { echoPlatz } from './Horchpfeile';
import { kartenlage } from './Minikarte';
import { platzAmSchirm } from './Wegpunkt';

describe('Karte', () => {
  it('Norden ist oben: Der eigene Pfeil dreht sich mit dem Blick, nicht die Karte', () => {
    const s = frischeSicht('mensch'), grad = (gier: number): number => (kartenlage(s, gier)!.ich.grad + 360) % 360;
    // gier π schaut nach −z, und das ist auf der Karte oben.
    expect([grad(Math.PI), grad(Math.PI / 2), grad(0), grad(-Math.PI / 2)]).toEqual([0, 90, 180, 270]);
  });
  it('zeigt die Mitspieler, wer im Glas sitzt, was noch zu holen ist, und wer draußen ist, nicht mehr', () => {
    const s = frischeSicht('mensch'); insGlas(s, 1, 0); istFrei(s, 2);
    s.kaesten.forEach((k, i) => { k.zustand = i === 1 ? 'zu' : 'leer'; });
    const k = kartenlage(s, 0)!;
    expect(k.andere).toEqual([expect.objectContaining({ id: 1, glas: true })]);
    expect([k.ich.id, k.kaesten, k.alle]).toEqual([ich(s).id, [1], false]);
    alleSchluessel(s); expect(kartenlage(s, 0)!.alle).toBe(true);
  });
  it('steht ein Ausgang offen, sieht man das; wer selbst draußen ist, braucht keine Karte', () => {
    const s = frischeSicht('mensch'), raus = DURCHGAENGE.find((d) => d.hinaus)!;
    s.durchgaenge[raus.nr]!.zustand = 'offen';
    expect(kartenlage(s, 0)!.ausgaenge).toContainEqual({ nr: raus.nr, offen: true });
    istFrei(s, ich(s).id); expect(kartenlage(s, 0)).toBeNull();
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
