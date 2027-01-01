// @vitest-environment node
/** Was am Terrarium nur gerechnet wird: die Führung mit Finger und Tasten, die Kamera davor, wo die Kreatur im Bild ist, und dass alles hineinpasst. */
import { BODEN, FEST, TERRARIUM } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GLASHAUS, KLAPPE, VERSATZ, inHoehle } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Punkt3, Sicht, TerrariumArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, KREATUR, TERRARIUMSPIELE } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it, vi } from 'vitest';

import { davor } from '../freiblick';
import type { Kameralage } from '../kamera';
import { freierArm } from '../kameraarm';
import { Biosphaerenklang } from '../klang/biosphaerenklang';
import { Kreaturfuehrung } from '../kreaturfuehrung';
import type { Ablaufbild } from '../spielablauf';
import { endlage } from '../werkfeld/lage';
import { Fuehrung } from './griff';
import { NAHBLICK, Nahblick } from './nahblick';

/** Ein Ort im eigenen Maß des großen Terrariums. */
const hier = (x: number, y: number, z: number): Punkt3 => ({ x: x + VERSATZ.x, y: y + VERSATZ.y, z: z + VERSATZ.z });
const SPIEL: Kameralage = { ort: hier(7.6, 2, 20), gier: Math.PI, neigung: 0.3, oeffnung: 55 };

describe('Die Führung', () => {
  it('der Finger führt wie auf einem Tastfeld: Es zählt, wie weit er geht, nicht wo er liegt', () => {
    const f = new Fuehrung([100, 50]);
    f.finger.runter!({ x: 300, y: 200 }, false); f.finger.zieht!({ x: 310, y: 195 }, false);
    expect(f.ort).toEqual([110, 45]); expect(f.haelt).toBe(true);
    f.finger.hoch!({ x: 310, y: 195 });
    f.finger.zieht!({ x: 0, y: 0 }, false);
    expect(f.ort).toEqual([110, 45]); expect(f.haelt).toBe(false);
  });
  it('nach einem Fehler muss er neu aufsetzen', () => {
    const f = new Fuehrung([0, 0]);
    f.finger.runter!({ x: 0, y: 0 }, false); f.setze([5, 5]); f.finger.zieht!({ x: 90, y: 0 }, false);
    expect(f.ort).toEqual([5, 5]);
  });
  it('eine Taste kommt weich auf Tempo und hält an, was sie nicht darf', () => {
    const f = new Fuehrung([0, 0], ([x, y]) => [Math.min(x, 20), y]);
    f.fahre({ x: 1, y: 0 }, 60, 1 / 60);
    expect(f.ort[0]).toBeLessThan(0.3);
    for (let i = 0; i < 120; i++) f.fahre({ x: 1, y: 0 }, 60, 1 / 60);
    expect(f.ort).toEqual([20, 0]);
  });
});

describe('Die Kamera an den Aufgaben', () => {
  it.each(TERRARIUMSPIELE.flatMap((art) => [0.46, 0.75, 1.78, 2.16].map((seiten) => [art, seiten] as const)))('%s, Bild %f: steckt in keinem Fels', (art, seiten) => {
    const { ort } = endlage(art, seiten), drin = FEST.find((f) => f.id !== BODEN.id && !f.id.startsWith('bio-netz') && !f.id.startsWith('bio-deckel') && Math.abs(ort.x - f.x) < f.b / 2 && Math.abs(ort.z - f.z) < f.t / 2 && ort.y < f.y && ort.y > f.y - f.dicke);
    expect(drin?.id, JSON.stringify(ort)).toBeUndefined();
    expect(ort.y).toBeGreaterThan(0.3);
  });
  it('fährt heran, von einer zur nächsten und wieder zurück, ohne Sprung', () => {
    const n = new Nahblick(), dt = 1 / 60;
    let alt = SPIEL;
    const lauf = (art: TerrariumArt | null, sekunden: number): void => { for (let t = 0; t < sekunden; t += dt) { const l = n.bild(dt, art, SPIEL, 1.8) ?? SPIEL; expect(Math.hypot(l.ort.x - alt.ort.x, l.ort.y - alt.ort.y, l.ort.z - alt.ort.z)).toBeLessThan(0.5); alt = l; } };
    lauf('schnitt', NAHBLICK.hin + 0.1);
    expect(n.nah).toBe(true); expect(alt.ort).toEqual(endlage('schnitt', 1.8).ort);
    lauf('gloeckchen', NAHBLICK.weiter + 0.1);
    expect(alt.ort).toEqual(endlage('gloeckchen', 1.8).ort);
    lauf(null, NAHBLICK.zurueck + 0.1);
    expect(n.nah).toBe(false); expect(alt).toBe(SPIEL);
  });
  it('wer weniger Bewegung will, bekommt eine Blende statt einer Fahrt', () => {
    const n = new Nahblick(true);
    expect(n.blendet('schnitt')).toBe(true);
    expect(n.bild(1 / 60, 'schnitt', SPIEL, 1.8)!.ort).toEqual(endlage('schnitt', 1.8).ort);
    expect(n.blendet('schnitt')).toBe(false);
  });
});

describe('Im großen Terrarium', () => {
  const HOEHLE = hier(7.6, 0, 17);
  it('Glas hält die Kamera nicht auf, der Fels schon', () => {
    expect(freierArm(hier(11.5, 1, 18.5), hier(14, 2, 21.6))).toBeGreaterThan(0.95);
    expect(freierArm(hier(12, 0.6, 17), hier(7, 1.4, 17))).toBeLessThan(0.5);
  });
  it('das Dach der Höhle verschwindet nur für den, der darunter ist', () => {
    const namen = (kamera: object, fuss: object): string[] => davor(kamera as never, fuss as never).map((k) => k.name);
    expect(inHoehle(HOEHLE)).toBe(true);
    expect(namen(hier(7.6, 4.5, 20), HOEHLE)).toContain('hoehlendach');
    // Steht sie selbst darin, soll das Dach zu sehen sein.
    expect(namen(hier(7.6, 1.5, 18), HOEHLE)).not.toContain('hoehlendach');
    // Hochkant steht sie bei den Aufgaben am Glas vor dem Felsen.
    expect(namen(hier(7.6, 1.4, 20.4), HOEHLE)).toContain('hoehlendach');
    expect(namen(hier(7.6, 4.5, 24), hier(12.5, 0, 17))).not.toContain('hoehlendach');
  });
  it('die Geräuschkulisse ist nur in der Nähe zu hören, und leise', () => {
    const klinge = vi.fn(), k = new Biosphaerenklang(klinge);
    const lauf = (x: number | null): number => { klinge.mockClear(); for (let t = 100; t < 112; t += 1 / 30) k.stelle(t, x === null ? null : hier(x, 0, 17)); return klinge.mock.calls.length; };
    expect(lauf(13)).toBeGreaterThan(30);
    expect(new Set(klinge.mock.calls.map(([n]) => n as string))).toEqual(new Set(['schritt_wasser', 'versteck_laub']));
    for (const [, , staerke] of klinge.mock.calls) expect(staerke).toBeLessThan(0.45);
    expect(lauf(GLASHAUS.x1 + 8)).toBe(0); expect(lauf(null)).toBe(0);
  });
});

describe('Die Kreatur im Bild', () => {
  const r = new Runde({ startwert: 5, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  const sicht = (sitz = 1): Sicht => structuredClone(r.sichtFuer(sitz));
  function film(sitz: number, sekunden: number, jeBild: (l: ReturnType<Kreaturfuehrung['bild']>, k: Kreaturfuehrung) => void, k = new Kreaturfuehrung()): Kreaturfuehrung {
    let von = sicht(sitz), frisch = true;
    for (let i = 0; i < sekunden / DT; i++) {
      r.schritt();
      const bis = sicht(sitz);
      for (const t of [0.25, 0.5, 0.75, 1]) { jeBild(k.bild({ von, bis, neu: bis, t, eigen: null, hand: null, danach: null, fort: false, frisch } as Ablaufbild, DT / 4, () => ({ ...bis.alien.hand, y: 0 }), FEST, false), k); frisch = false; }
      von = bis;
    }
    return k;
  }

  it('zu Hause bleibt sie in ihrem Glaskasten, schläft und hängt am Ast; Deckel und Klappe sind zu', () => {
    const haltungen = new Set<string>();
    film(1, 27, ({ kreatur, deckel, klappe }) => {
      haltungen.add(kreatur!.haltung);
      expect(Math.abs(kreatur!.x - TERRARIUM.x)).toBeLessThan(TERRARIUM.b / 2); expect(Math.abs(kreatur!.z - TERRARIUM.z)).toBeLessThan(TERRARIUM.t / 2);
      expect([deckel, klappe]).toEqual([0, 0]);
    });
    expect([...haltungen].sort()).toEqual(['fliegt', 'haengt', 'liegt', 'steht']);
  });
  it('befreit springt sie nirgends hin: Deckel auf, über den Fels, die große Klappe auf und hinaus; am Ende fällt sie wieder zu', () => {
    const k = r.welt.kreatur;
    r.welt.terrarium.auf = 3;
    Object.assign(k, { lage: 'raus', seit: r.welt.zeit, von: { x: k.x, y: k.y, z: k.z }, dauer: KREATUR.raus });
    let alt: { x: number; y: number; z: number } | null = null, weitest = 0, hoechster = 0, draussen = false;
    const f = film(1, KREATUR.raus + 2, ({ kreatur: p, deckel, klappe }) => {
      if (alt) weitest = Math.max(weitest, Math.hypot(p!.x - alt.x, p!.y - alt.y, p!.z - alt.z));
      alt = { x: p!.x, y: p!.y, z: p!.z }; hoechster = Math.max(hoechster, deckel);
      if (!draussen && p!.x > GLASHAUS.x1) { draussen = true; expect(klappe).toBeGreaterThan(0.9); expect(p!.z).toBeGreaterThan(KLAPPE.z0); expect(p!.z).toBeLessThan(KLAPPE.z1); }
    });
    expect(weitest).toBeLessThan(0.45); expect(hoechster).toBeGreaterThan(0.95); expect(draussen).toBe(true);
    Object.assign(r.welt.kreatur, { lage: 'drin', x: TERRARIUM.x, y: 0.3, z: TERRARIUM.z }); r.welt.terrarium.offen = false;
    let zu = 9;
    film(1, 3, ({ klappe }) => { zu = klappe; }, f);
    expect(zu).toBeLessThan(0.02);
  });
  it('in der Hand hängt sie an der Hand', () => {
    r.welt.kreatur.lage = 'hand'; r.welt.alien.kreatur = { seit: r.welt.zeit }; r.welt.kreatur.seit = r.welt.zeit;
    const k = film(0, 0.6, () => undefined), { hand } = sicht(0).alien;
    expect(k.pose!.haltung).toBe('zappelt');
    expect(Math.hypot(k.pose!.x - hand.x, k.pose!.z - hand.z)).toBeLessThan(0.5);
    // Und zwar über dem Boden: Unter dem Teppich sähe sie niemand zappeln.
    expect(k.pose!.y).toBeGreaterThan(1.5);
  });
});
