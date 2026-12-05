/**
 * Sicherung der Spielstände am Server (wolke.ts): packen, hochladen, abgleichen.
 * Der Server ist hier ein Ersatz mit derselben Regel wie die Route: Der neuere
 * Stand gewinnt, Löschen bleibt als Grabstein.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type Ablage, type Kopfzeile, ladePlatz, speichere } from './speicher';
import { abgleichen, entpacke, kannPacken, type Leitung, leere, loescheUeberall, packe, setzeLeitung, sichere, wartet } from './wolke';

function ablage(): Ablage {
  const daten = new Map<string, string>();
  return { getItem: (k) => daten.get(k) ?? null, setItem: (k, v) => void daten.set(k, v), removeItem: (k) => void daten.delete(k) };
}

const kopf = (gespeichert: number, bewohner = 5): Kopfzeile => ({ name: 'Robin', takt: 60, gespeichert, bewohner, stufe: 0, saat: 7 });

function server() {
  const zeilen = new Map<number, { kopf: Kopfzeile | null; daten: string | null; gespeichert: number }>();
  const leitung: Leitung = {
    plaetze: async () => ({ plaetze: [...zeilen].map(([platz, z]) => ({ platz, kopf: z.kopf, gespeichert: z.gespeichert })) }),
    platz: async (p) => {
      const z = zeilen.get(p);
      if (!z?.kopf || !z.daten) throw new Error('404');
      return { kopf: z.kopf, daten: z.daten, gespeichert: z.gespeichert };
    },
    sichern: async (p, k, d) => {
      const alt = zeilen.get(p);
      if (alt && alt.gespeichert > Math.floor(k.gespeichert)) return { ok: false };
      zeilen.set(p, { kopf: k, daten: d, gespeichert: Math.floor(k.gespeichert) });
      return { ok: true };
    },
    loeschen: async (p, g) => {
      zeilen.set(p, { kopf: null, daten: null, gespeichert: Math.floor(g) });
      return { ok: true };
    },
  };
  return { zeilen, leitung };
}

afterEach(() => {
  setzeLeitung(null);
  vi.useRealTimers();
});

describe.runIf(kannPacken())('Brosiedler-Sicherung am Server', () => {
  it('packt und entpackt verlustfrei, auch große Stände mit Umlauten', async () => {
    const text = JSON.stringify({ name: 'Grüner Hügel', felder: Array.from({ length: 50_000 }, (_, i) => i % 7) });
    const gepackt = await packe(text);
    expect(gepackt).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(gepackt.length).toBeLessThan(text.length / 4);
    expect(await entpacke(gepackt)).toBe(text);
  });

  it('sichert erst nach der Wartezeit, dann mit dem gepackten Stand', async () => {
    vi.useFakeTimers();
    const s = server();
    setzeLeitung(s.leitung);
    const a = ablage();
    expect(sichere(0, '{"a":1}', kopf(1000.5), a)).toBe(true);
    expect(ladePlatz(0, a).art).toBe('belegt');
    expect(wartet()).toBe(true);
    expect(s.zeilen.size).toBe(0);
    await leere();
    expect(wartet()).toBe(false);
    expect(await entpacke(s.zeilen.get(0)!.daten!)).toBe('{"a":1}');
  });

  it('ein neues Gerät holt die Siedlung, ein altes überschreibt sie nicht', async () => {
    const s = server();
    setzeLeitung(s.leitung);
    const tablet = ablage();
    sichere(1, '{"neu":true}', kopf(5000, 50), tablet);
    await leere();

    // Neues Handy: leer → bekommt den Stand.
    const handy = ablage();
    expect(await abgleichen(handy)).toBe(true);
    const geholt = ladePlatz(1, handy);
    expect(geholt.art === 'belegt' && geholt.text).toBe('{"neu":true}');

    // Altes Handy mit einem älteren Stand: wird ersetzt, lädt nichts hoch.
    const alt = ablage();
    speichere(1, '{"alt":true}', kopf(3000, 10), alt);
    expect(await abgleichen(alt)).toBe(true);
    const ersetzt = ladePlatz(1, alt);
    expect(ersetzt.art === 'belegt' && ersetzt.text).toBe('{"neu":true}');
    expect(s.zeilen.get(1)!.kopf!.bewohner).toBe(50);
  });

  it('ein Stand, der nur im Gerät liegt, geht beim Abgleich hoch; gleich alte wandern nicht hin und her', async () => {
    const s = server();
    setzeLeitung(s.leitung);
    const a = ablage();
    speichere(2, '{"x":2}', kopf(800.9), a);
    expect(await abgleichen(a)).toBe(false);
    expect(s.zeilen.get(2)!.gespeichert).toBe(800);
    const sichern = vi.spyOn(s.leitung, 'sichern');
    expect(await abgleichen(a)).toBe(false);
    expect(sichern).not.toHaveBeenCalled();
  });

  it('auf einem Gerät gelöscht → beim Abgleich auch auf dem anderen weg', async () => {
    const s = server();
    setzeLeitung(s.leitung);
    const eins = ablage();
    const zwei = ablage();
    sichere(0, '{"s":1}', kopf(1000), eins);
    await leere();
    await abgleichen(zwei);
    expect(ladePlatz(0, zwei).art).toBe('belegt');
    loescheUeberall(0, eins, 2000);
    await Promise.resolve();
    expect(await abgleichen(zwei)).toBe(true);
    expect(ladePlatz(0, zwei).art).toBe('leer');
  });

  it('ohne Netz oder Anmeldung bleibt alles im Gerät, nichts wirft', async () => {
    const kaputt: Leitung = {
      plaetze: () => Promise.reject(new Error('401')),
      platz: () => Promise.reject(new Error('401')),
      sichern: () => Promise.reject(new Error('offline')),
      loeschen: () => Promise.reject(new Error('offline')),
    };
    setzeLeitung(kaputt);
    const a = ablage();
    expect(sichere(0, '{}', kopf(1), a)).toBe(true);
    await expect(leere()).resolves.toBeUndefined();
    await expect(abgleichen(a)).resolves.toBe(false);
    loescheUeberall(0, a);
    expect(ladePlatz(0, a).art).toBe('leer');
  });
});
