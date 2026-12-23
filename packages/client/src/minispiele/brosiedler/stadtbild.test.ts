// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { laden, sichtFuer } from './kern';
import { BELAG, MAUER_AB, stadtplan, type StadtGebaeude, type StadtKarte } from './stadtbild';

/** Eine flache Wieseninsel B × H mit Wasserrand von zwei Feldern. */
function insel(B = 60, H = 60): StadtKarte & { strasse: Uint8Array; boden: Uint8Array } {
  const boden = new Uint8Array(B * H);
  const insel = new Int16Array(B * H).fill(-1);
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < B - 2; x++) {
      boden[y * B + x] = 2;
      insel[y * B + x] = 0;
    }
  }
  return { breite: B, hoehe: H, boden, strasse: new Uint8Array(B * H), baum: new Uint8Array(B * H), insel };
}

/** Wohnblöcke wie bei den Bots (`MASCHE` = 5): Straßenraster alle 5 Felder, Häuser an den Ecken der Blöcke. */
function stadt(k: ReturnType<typeof insel>, x0: number, y0: number, bloecke: number): StadtGebaeude[] {
  const B = k.breite;
  const geb: StadtGebaeude[] = [];
  let id = 1;
  const span = bloecke * 5;
  for (let y = y0; y <= y0 + span; y++) for (let x = x0; x <= x0 + span; x++) if ((x - x0) % 5 === 0 || (y - y0) % 5 === 0) k.strasse[y * B + x] = 1;
  for (let by = 0; by < bloecke; by++) {
    for (let bx = 0; bx < bloecke; bx++) {
      const ox = x0 + bx * 5;
      const oy = y0 + by * 5;
      if (bx === 1 && by === 1) {
        geb.push({ id: id++, art: 'marktplatz', x: ox + 1, y: oy + 1, groesse: 3, besitzer: 0 });
        continue;
      }
      for (const [dx, dy] of [
        [1, 1],
        [4, 1],
        [1, 4],
        [4, 4],
      ]) {
        geb.push({ id: id++, art: by === 1 ? 'buergerhaus' : 'huette', x: ox + dx, y: oy + dy, groesse: 1, besitzer: 0 });
      }
    }
  }
  return geb;
}

describe('Stadtbild', () => {
  it('pflastert den Platz am Markt und gibt den Häusern Höfe und Gärten', () => {
    const k = insel();
    const geb = stadt(k, 10, 10, 3);
    const p = stadtplan(k, geb);
    const markt = geb.find((g) => g.art === 'marktplatz')!;
    const B = k.breite;
    // Der Markt füllt seinen Block; der äußere Ring jenseits der Straße ist Platz, wo kein Haus steht.
    expect(p.belag[(markt.y - 2) * B + markt.x + 1]).toBe(BELAG.platz);
    let hoefe = 0;
    for (const b of p.belag) if (b === BELAG.hof || b === BELAG.garten) hoefe++;
    expect(hoefe).toBeGreaterThan(20);
    expect(p.staedte).toBe(1);
    expect(p.deko.dinge.some((d) => d.art === 'stadtbrunnen')).toBe(true);
  });

  it('legt nie Belag auf Gebäude, Straße oder Wasser', () => {
    const k = insel();
    const geb = stadt(k, 10, 10, 4);
    const p = stadtplan(k, geb);
    const B = k.breite;
    const belegt = new Set<number>();
    for (const g of geb) for (let y = g.y; y < g.y + g.groesse; y++) for (let x = g.x; x < g.x + g.groesse; x++) belegt.add(y * B + x);
    for (let i = 0; i < p.belag.length; i++) {
      if (!p.belag[i]) continue;
      expect(belegt.has(i)).toBe(false);
      expect(k.strasse[i]).toBe(0);
      expect(k.boden[i]).not.toBe(0);
    }
  });

  it('dreht Häuser mit der Tür zur Straße', () => {
    const k = insel();
    const geb = stadt(k, 10, 10, 3);
    const p = stadtplan(k, geb);
    // Haus an Blockecke (1,1): Straße liegt links (x−1) und oben (y−1) → Drehung 3 (−X) oder 2 (−Z).
    const haus = geb.find((g) => g.x === 11 && g.y === 11)!;
    expect([2, 3]).toContain(p.drehung.get(haus.id));
    const unten = geb.find((g) => g.x === 14 && g.y === 14)!;
    expect(k.strasse[15 * k.breite + 14]).toBe(1);
    expect([0, 1]).toContain(p.drehung.get(unten.id));
  });

  it('macht Häuser am Markt höher als am Rand und Hütten flach', () => {
    const k = insel();
    const geb = stadt(k, 10, 10, 3);
    const p = stadtplan(k, geb);
    const buerger = geb.filter((g) => g.art === 'buergerhaus').map((g) => p.hoehe.get(g.id)!);
    const huetten = geb.filter((g) => g.art === 'huette').map((g) => p.hoehe.get(g.id)!);
    expect(Math.min(...buerger)).toBeGreaterThan(Math.max(...huetten));
    expect(Math.max(...huetten)).toBeLessThan(1);
  });

  it('baut ab genug Häusern eine geschlossene Mauer mit Toren an den Straßen', () => {
    const k = insel(80, 80);
    const geb = stadt(k, 12, 12, 5);
    expect(geb.filter((g) => g.art !== 'marktplatz').length).toBeGreaterThanOrEqual(MAUER_AB);
    // Straßen nach draußen: die mittlere Querstraße bis zum Rand verlängern.
    const B = k.breite;
    for (let x = 3; x < 12; x++) k.strasse[(12 + 10) * B + x] = 1;
    const p = stadtplan(k, geb);
    expect(p.deko.mauern.length).toBeGreaterThan(3);
    expect(p.deko.tore.length).toBeGreaterThan(0);
    expect(p.deko.tuerme.length).toBeGreaterThanOrEqual(4);
    // Geschlossen: Jede Mauerecke kommt in einer geraden Zahl von Stück-Enden vor (Tore als Stück gezählt).
    const enden = new Map<string, number>();
    const zaehle = (x: number, z: number) => enden.set(`${x},${z}`, (enden.get(`${x},${z}`) ?? 0) + 1);
    for (const m of p.deko.mauern) {
      zaehle(m.x0, m.z0);
      zaehle(m.x1, m.z1);
    }
    for (const t of p.deko.tore) {
      if (t.dreh === 0) {
        zaehle(t.x - 0.5, t.z);
        zaehle(t.x + 0.5, t.z);
      } else {
        zaehle(t.x, t.z - 0.5);
        zaehle(t.x, t.z + 0.5);
      }
    }
    for (const [ecke, zahl] of enden) expect(zahl % 2, ecke).toBe(0);
    // Felder liegen draußen: kein Acker innerhalb des Mauerrahmens der Häuser.
    let acker = 0;
    for (let i = 0; i < p.belag.length; i++) {
      if (p.belag[i] !== BELAG.acker) continue;
      acker++;
      const x = i % B;
      const y = Math.floor(i / B);
      expect(x < 12 || x > 37 || y < 12 || y > 37).toBe(true);
    }
    expect(acker).toBeGreaterThan(20);
  });

  it('meldet Feldring-Felder, auf denen nur ein Baum über den Acker entscheidet', () => {
    const k = insel(80, 80);
    const geb = stadt(k, 12, 12, 5);
    const ohne = stadtplan(k, geb);
    const i = ohne.belag.findIndex((b, j) => b === BELAG.acker && ohne.feldring[j] === 1);
    expect(i).toBeGreaterThanOrEqual(0);
    (k.baum as Uint8Array)[i] = 1;
    const mit = stadtplan(k, geb);
    // Der Adapter plant neu, wenn sich dort ein Baum ändert — dafür muss das Feld markiert bleiben.
    expect(mit.belag[i]).toBe(BELAG.keiner);
    expect(mit.feldring[i]).toBe(1);
  });

  it('kleine Siedlungen bleiben ohne Mauer, ganz kleine auch ohne Feldring', () => {
    const k = insel();
    const p = stadtplan(k, stadt(k, 10, 10, 2));
    expect(p.deko.mauern.length).toBe(0);
    const k2 = insel();
    const p2 = stadtplan(k2, stadt(k2, 10, 10, 1));
    expect(p2.belag.some((b) => b === BELAG.acker)).toBe(false);
  });

  it('gibt dem Kontor am Ufer einen Steg mit Booten', () => {
    const k = insel();
    const B = k.breite;
    // Kontor am Westufer: x = 2..4, Wasser bei x = 0..1 — dazu eine Bucht davor, damit der Steg Platz hat.
    for (let y = 20; y < 23; y++) for (let x = 0; x < 2; x++) k.boden[y * B + x] = 0;
    const geb: StadtGebaeude[] = [{ id: 1, art: 'kontor', x: 2, y: 20, groesse: 3, besitzer: 0 }];
    const p = stadtplan(k, geb);
    expect(p.deko.stege).toHaveLength(1);
    expect(p.deko.stege[0].dreh).toBe(3);
    expect(p.deko.boote.length).toBe(2);
  });

  it('ist bei gleicher Eingabe gleich', () => {
    const k = insel(80, 80);
    const geb = stadt(k, 12, 12, 5);
    const a = stadtplan(k, geb);
    const b = stadtplan(k, geb);
    expect(Buffer.from(a.belag).equals(Buffer.from(b.belag))).toBe(true);
    expect(a.deko).toEqual(b.deko);
  });

  it('rechnet den Beispielstand schnell genug für jede Gebäudeänderung', () => {
    const text = readFileSync(fileURLToPath(new URL('../../../public/brosiedler/demo/stand.json', import.meta.url)), 'utf8');
    const stand = laden((JSON.parse(text) as { text: string }).text);
    const s = sichtFuer(stand, 0);
    const karte = { breite: s.karte.breite, hoehe: s.karte.hoehe, boden: s.karte.boden, strasse: s.karte.strasse, baum: s.karte.baum, insel: s.karte.insel };
    stadtplan(karte, s.gebaeude);
    /*
     * Gewertet wird der SCHNELLSTE von fuenf Laeufen, nicht der Schnitt
     * (23.12.2026). Im Schnitt steckte jede Millisekunde, in der das
     * Betriebssystem einem anderen Prozess den Kern gab: Auf einem
     * ausgelasteten Mac kamen 108 ms heraus, in der CI sind es 30 ms. Wird der
     * Stadtplan selbst langsamer, ist es jeder Lauf, auch der schnellste — die
     * Grenze von 60 ms faengt das weiter. Die Prozess-Rechenzeit
     * (process.cpuUsage) taugt dafuer nicht: Sie zaehlt die GC-Threads mit und
     * lag unter Last bei 122 ms, waehrend die Wanduhr 42 ms zeigte.
     */
    const runden = 5;
    const zeiten: number[] = [];
    let p = stadtplan(karte, s.gebaeude);
    for (let r = 0; r < runden; r++) {
      const t0 = performance.now();
      p = stadtplan(karte, s.gebaeude);
      zeiten.push(performance.now() - t0);
    }
    const ms = Math.min(...zeiten);
    const schnitt = zeiten.reduce((a, b) => a + b, 0) / runden;
    const zahl = (b: number) => p.belag.reduce((a, v) => a + (v === b ? 1 : 0), 0);
    console.log(
      `Stadtplan Beispielstand: ${ms.toFixed(1)} ms (Schnitt ${schnitt.toFixed(1)} ms), ${p.staedte} Städte, Platz ${zahl(BELAG.platz)}, Hof ${zahl(BELAG.hof)}, Garten ${zahl(BELAG.garten)}, Acker ${zahl(BELAG.acker)}, ` +
        `${p.deko.mauern.length} Mauerstücke, ${p.deko.tuerme.length} Türme, ${p.deko.tore.length} Tore, ${p.deko.stege.length} Stege, ${p.deko.dinge.length} Dinge, ${p.drehung.size} gedrehte Häuser`,
    );
    expect(p.staedte).toBeGreaterThan(0);
    expect(ms).toBeLessThan(60);
  });
});
