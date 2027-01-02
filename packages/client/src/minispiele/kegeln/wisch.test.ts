// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { GRENZE } from '@brauweg/game-kegeln/bahn';
import { startAus, wischAuswerten, type Punkt } from './wisch';

const B = 360, H = 400;
/** Ein Wisch von (x0, y0) um dy nach oben in `ms`, mit seitlichem Versatz dx(s) für s = 0..1. */
function wisch(x0: number, y0: number, dy: number, ms: number, dx: (s: number) => number = () => 0, n = 16): Punkt[] {
  return Array.from({ length: n + 1 }, (_, i) => { const s = i / n; return { x: x0 + dx(s), y: y0 - dy * s, t: ms * s }; });
}

describe('Wischgeste', () => {
  it('wirft gerade nach oben ohne Richtung und Drall', () => {
    const r = wischAuswerten(wisch(B / 2, 350, 260, 160), B, H);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.eingabe.richtung).toBe(0);
    expect(r.eingabe.drall).toBe(0);
    expect(r.eingabe.x).toBe(0);
    expect(r.eingabe.kraft).toBeGreaterThan(0);
  });

  it('wirft schneller, je schneller gewischt wird', () => {
    const lang = wischAuswerten(wisch(B / 2, 350, 260, 400), B, H);
    const schnell = wischAuswerten(wisch(B / 2, 350, 260, 110), B, H);
    expect(lang.ok && schnell.ok).toBe(true);
    if (!lang.ok || !schnell.ok) return;
    expect(schnell.eingabe.kraft).toBeGreaterThan(lang.eingabe.kraft);
    expect(schnell.eingabe.kraft).toBeLessThanOrEqual(GRENZE.kraft);
  });

  it('zielt mit der Schräge, in der Mitte gestaucht', () => {
    const leicht = wischAuswerten(wisch(B / 2, 350, 260, 160, (s) => s * 8), B, H);
    const stark = wischAuswerten(wisch(B / 2, 350, 260, 160, (s) => s * 80), B, H);
    const links = wischAuswerten(wisch(B / 2, 350, 260, 160, (s) => -s * 80), B, H);
    if (!leicht.ok || !stark.ok || !links.ok) throw new Error('kein Wurf');
    expect(leicht.eingabe.richtung).toBeGreaterThan(0);
    expect(leicht.eingabe.richtung).toBeLessThan(40);
    expect(stark.eingabe.richtung).toBeGreaterThan(leicht.eingabe.richtung * 5);
    expect(links.eingabe.richtung).toBe(-stark.eingabe.richtung);
  });

  it('gibt Drall aus dem Bogen: Bogen nach rechts am Ende = Kurve nach rechts', () => {
    const rechts = wischAuswerten(wisch(B / 2, 350, 260, 160, (s) => 70 * s * s), B, H);
    const links = wischAuswerten(wisch(B / 2, 350, 260, 160, (s) => -70 * s * s), B, H);
    if (!rechts.ok || !links.ok) throw new Error('kein Wurf');
    expect(rechts.eingabe.drall).toBeGreaterThan(200);
    expect(links.eingabe.drall).toBeLessThan(-200);
  });

  it('setzt den Startpunkt dort, wo der Finger aufsetzt', () => {
    expect(startAus(B / 2, B)).toBe(0);
    expect(startAus(0, B)).toBe(-GRENZE.x);
    expect(startAus(B, B)).toBe(GRENZE.x);
    const r = wischAuswerten(wisch(B * 0.75, 350, 260, 160), B, H);
    expect(r.ok && r.eingabe.x > 150).toBe(true);
  });

  it('wirft nicht bei zu kurz, zu langsam oder nach unten', () => {
    expect(wischAuswerten(wisch(B / 2, 350, 20, 100), B, H)).toEqual({ ok: false, grund: 'kurz' });
    expect(wischAuswerten(wisch(B / 2, 350, 200, 3000), B, H)).toEqual({ ok: false, grund: 'langsam' });
    expect(wischAuswerten(wisch(B / 2, 100, -200, 150), B, H)).toEqual({ ok: false, grund: 'runter' });
  });

  it('gibt ohne Zwischenpunkte keinen Drall, auch schräg (codex-Befund)', () => {
    const r = wischAuswerten([{ x: B / 2, y: 350, t: 0 }, { x: B / 2 + 90, y: 90, t: 120 }], B, H);
    expect(r.ok && r.eingabe.drall).toBe(0);
  });

  it('wirft nicht, wenn der Finger oben stillhält und erst dann loslässt', () => {
    const p = wisch(B / 2, 350, 260, 150);
    const z = p[p.length - 1]!;
    p.push({ x: z.x, y: z.y, t: z.t + 400 });
    expect(wischAuswerten(p, B, H)).toEqual({ ok: false, grund: 'langsam' });
  });

  it('wirft nicht bei unbrauchbaren Maßen', () => {
    expect(wischAuswerten(wisch(B / 2, 350, 260, 150), 0, H).ok).toBe(false);
    expect(startAus(10, 0)).toBe(0);
  });

  it('liefert nur ganze Zahlen in den Grenzen (der Server prüft genau das)', () => {
    for (let k = 0; k < 200; k++) {
      const r = wischAuswerten(wisch(Math.random() * B, 390, 50 + Math.random() * 340, 40 + Math.random() * 400, (s) => (Math.random() - 0.5) * 300 * s * s), B, H);
      if (!r.ok) continue;
      for (const [f, g] of [['x', GRENZE.x], ['richtung', GRENZE.richtung], ['drall', GRENZE.drall]] as const) {
        expect(Number.isInteger(r.eingabe[f])).toBe(true);
        expect(Math.abs(r.eingabe[f])).toBeLessThanOrEqual(g);
      }
      expect(r.eingabe.kraft).toBeGreaterThanOrEqual(0);
      expect(r.eingabe.kraft).toBeLessThanOrEqual(GRENZE.kraft);
    }
  });
});
