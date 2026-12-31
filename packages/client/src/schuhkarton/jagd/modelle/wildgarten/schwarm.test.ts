/** Kommt beim Schwarm wirklich heraus, was echte Ameisen können? Straße, Abkürzung, verwaiste Straße, lebende Brücke, Alarm, gemeinsames Tragen, und überall dasselbe. */
import { describe, expect, it } from 'vitest';

import { ameisenwelt, KOPFZAHL, Schwarmuhr } from './ameisenwelt';
import { LAGE, richtung, Schwarm, SCHRITT, TRAEGER, type Quelle, type Schwarmwelt } from './schwarm';

const ZELLE = 0.1;
/** Aus einer Zeichnung wird eine Welt: `#` Wand, `:` Lücke, N Nest; jede Ziffer ist ein Ort. Ein Zeichen ist 2 × 2 Zellen groß. */
function karte(zeilen: readonly string[], mehr: Partial<Schwarmwelt> = {}): Schwarmwelt & { ort: (z: string) => { x: number; z: number } } {
  const n = Math.max(zeilen.length, ...zeilen.map((z) => z.length)) * 2 + 2, frei = new Uint8Array(n * n), orte = new Map<string, { x: number; z: number }>();
  zeilen.forEach((zeile, k) => [...zeile].forEach((c, i) => {
    if (c !== '#' && c !== ' ') for (const [a, b] of [[1, 1], [2, 1], [1, 2], [2, 2]] as const) frei[(k * 2 + b) * n + i * 2 + a] = c === ':' ? 2 : 1;
    if (/[N0-9]/.test(c)) orte.set(c, { x: (i * 2 + 2) * ZELLE, z: (k * 2 + 2) * ZELLE });
  }));
  const ort = (z: string): { x: number; z: number } => orte.get(z)!;
  return { n, zelle: ZELLE, ab: 0, frei, ziele: { nest: { ...ort('N'), r: 0.45 } }, nest: 'nest', ort, ...mehr };
}
const laufe = (s: Schwarm, sekunden: number, je?: () => void): void => { for (let i = 0; i < sekunden / SCHRITT; i++) { s.tick(); je?.(); } };
const duft = (s: Schwarm, p: { x: number; z: number }, r = 2): number => { const c = s.zelleBei(p.x, p.z), n = s.welt.n; let m = 0; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) m = Math.max(m, s.futter[c + a + b * n]!); return m; };
const quelle = (p: { x: number; z: number }, menge = 1e6, schwer = false): Quelle => ({ ...p, menge, schwer });

const SAAL = karte([
  '####################', '#..................#', '#..................#', '#..N...............#', '#..................#', '#...............1..#', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '####################',
]);
/** Zwei Wege vom Nest zum Futter: 1 liegt auf dem kurzen, 2 auf dem langen. */
const GABEL = karte([
  '########################', '#..........2...........#', '#.####################.#', '#.####################.#', '#.####################.#', '#.####################.#', '#.####################.#', '#.####################.#', '#...N..............3...#', '#......................#', '########################',
]);

describe('Duftspuren', () => {
  it('Erst sucht jede für sich, dann wird daraus eine Straße', () => {
    const s = new Schwarm(SAAL, 5, 90), q = quelle(SAAL.ort('1')); s.lege(q);
    laufe(s, 25); const am = s.ertrag.futter;
    laufe(s, 60); const spaeter = s.ertrag.futter - am;
    expect(spaeter).toBeGreaterThan(40);
    // Die Mitte zwischen Nest und Futter duftet, die Ecke abseits kaum.
    const a = SAAL.ort('N'), b = SAAL.ort('1');
    expect(duft(s, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, 3)).toBeGreaterThan(0.25);
    expect(duft(s, { x: 0.45, z: 2.25 }, 1)).toBeLessThan(0.1);
  });
  it('Versiegt die Quelle, verwaist die Straße nach und nach', () => {
    const s = new Schwarm(SAAL, 5, 90), q = quelle(SAAL.ort('1')), mitte = { x: (SAAL.ort('N').x + SAAL.ort('1').x) / 2, z: (SAAL.ort('N').z + SAAL.ort('1').z) / 2 }; s.lege(q);
    laufe(s, 80); const voll = duft(s, mitte, 3);
    s.nimmWeg(q); laufe(s, 20); const halb = duft(s, mitte, 3); laufe(s, 130);
    expect(halb).toBeGreaterThan(0.1 * voll); expect(halb).toBeLessThan(voll); expect(duft(s, mitte, 3)).toBeLessThan(0.06);
  });
  it('Von zwei Wegen gewinnt der kürzere', () => {
    let kurz = 0;
    for (const wurf of [1, 2, 3, 4, 5, 6, 7]) {
      const s = new Schwarm(GABEL, wurf, 90); s.lege(quelle(GABEL.ort('3')));
      let unten = 0, oben = 0;
      laufe(s, 60);
      laufe(s, 60, () => { for (let i = 0; i < s.zahl; i++) if (s.last[i]) { if (s.z[i]! > 1.6) unten++; else if (s.z[i]! < 0.7) oben++; } });
      if (unten > oben * 3) kurz++;
    }
    expect(kurz).toBeGreaterThanOrEqual(6);
  });
});

describe('Die lebende Brücke', () => {
  // Der kurze Weg geht über die Lücke, der lange außen herum.
  const l = { x: 2.2, b: 0.36, z0: 1.3, z1: 2.1 };
  const FLUSS = karte([
    '######################', '#....................#', '#....................#', '#.........N..........#', '#....................#', '#....................#', '#.#########::#######.#', '#.#########::#######.#', '#.#########::#######.#', '#.#########::#######.#', '#....................#', '#..........1.........#', '#....................#', '######################',
  ]);
  FLUSS.luecke = { ...l, x: 2.4, z0: 1.3, z1: 2.1 }; FLUSS.kundschaft = ['nest'];
  it('entsteht, wenn viele hinüberwollen, und löst sich, wenn niemand mehr kommt', () => {
    const s = new Schwarm(FLUSS, 11, 110), q = quelle(FLUSS.ort('1')); s.lege(q);
    let stand = 0, hinueber = 0;
    laufe(s, 120, () => { if (s.bruecke_steht) { stand++; for (let i = 0; i < s.zahl; i++) if (s.lage[i] === LAGE.boden && s.z[i]! > 1.4 && s.z[i]! < 2 && Math.abs(s.x[i]! - 2.4) < 0.25) hinueber++; } else for (let i = 0; i < s.zahl; i++) if (s.lage[i] === LAGE.boden && !s.kehrtUm(i)) expect(s.welt.frei[s.zelleBei(s.x[i]!, s.z[i]!)]).not.toBe(2); });
    expect(stand * SCHRITT).toBeGreaterThan(20); expect(hinueber).toBeGreaterThan(50);
    // Jede, die darin hängt, hängt nur an einer Stelle.
    const drin = [...s.bruecke].filter((i) => i >= 0); expect(new Set(drin).size).toBe(drin.length);
    s.nimmWeg(q); let weg = false; laufe(s, 150, () => { if (![...s.bruecke].some((i) => i >= 0)) weg = true; });
    expect(weg).toBe(true);
  });
});

describe('Die ganze Stadt', () => {
  const stand = (s: Schwarm): string => { let h = 0; for (const f of [s.x, s.z, s.t]) for (const w of f) h = (Math.imul(h, 31) + Math.round(w * 1e5)) | 0; for (const f of [s.w, s.beruf, s.last, s.lage]) for (const w of f) h = (Math.imul(h, 31) + w) | 0; return `${h} ${JSON.stringify(s.ertrag)}`; };
  it('Gleicher Startwert, gleiches Bild, auch wenn einer später dazukommt; anderer Startwert, anderes', () => {
    const immerda = new Schwarmuhr(77), spaeter = new Schwarmuhr(77), anders = new Schwarmuhr(78);
    for (let t = 0; t < 40; t += 0.35) immerda.bis(t, 1e6); immerda.bis(40, 1e6);
    while (!spaeter.bis(40, 1e6)); while (!anders.bis(40, 1e6));
    expect(stand(spaeter.schwarm)).toBe(stand(immerda.schwarm)); expect(stand(anders.schwarm)).not.toBe(stand(immerda.schwarm));
  });
  it('Niemand steckt in einer Wand, und jeder Beruf hat Arbeit', () => {
    const s = new Schwarm(ameisenwelt(), 7, KOPFZAHL);
    laufe(s, 150, () => { if (s.takt % 24) return; for (let i = 0; i < s.zahl; i++) if (s.lage[i] === LAGE.boden && !s.kehrtUm(i)) expect(s.welt.frei[s.zelleBei(s.x[i]!, s.z[i]!)], `${i} bei ${s.x[i]},${s.z[i]}`).toBeGreaterThan(0); });
    expect(Math.min(...s.koepfe)).toBeGreaterThan(8);
    for (const was of ['futter', 'erde', 'muell', 'blueten'] as const) expect(s.ertrag[was], was).toBeGreaterThan(5);
  });
  it('Der Alarm läuft als Welle, die Larven kommen in Sicherheit und danach zurück ins Nest', () => {
    const s = new Schwarm(ameisenwelt(), 7, KOPFZAHL); laufe(s, 60);
    s.schrecke(0, -1); const nah = new Set<number>(), fern = new Set<number>(); let gerettet = 0, hoechste = 0;
    laufe(s, 1, () => { for (let i = 0; i < s.zahl; i++) if (s.alarm[i]! > 0.5 && s.lage[i] === LAGE.boden) (Math.hypot(s.x[i]!, s.z[i]! + 1) < 2.6 ? nah : fern).add(i); });
    const zuerst = [nah.size, fern.size];
    laufe(s, 14, () => { hoechste = Math.max(hoechste, s.unruhe); gerettet = Math.max(gerettet, s.larven.filter((l) => l.ort === 2).length); });
    expect(zuerst[0]!).toBeGreaterThan(20); expect(zuerst[1]!).toBeLessThan(zuerst[0]! / 4);
    expect(hoechste).toBeGreaterThan(0.5); expect(gerettet).toBeGreaterThan(5);
    laufe(s, 80); expect(s.unruhe).toBeLessThan(0.02); expect(s.larven.filter((l) => l.ort === 0).length).toBeGreaterThan(s.larven.length * 0.8);
  });
  it('Ein schweres Stück bewegt sich erst, wenn genug daran ziehen', () => {
    const s = new Schwarm(ameisenwelt(), 3, KOPFZAHL); laufe(s, 20); const q = quelle({ x: 1.2, z: -1.2 }, 1, true); s.lege(q);
    let war = { ...s.brocken! }, geschafft = false;
    laufe(s, 120, () => { const b = s.brocken; if (!b) { geschafft = true; return; } if (geschafft) return; if (b.traeger.length < TRAEGER) expect(Math.hypot(b.x - war.x, b.z - war.z)).toBeLessThan(0.02); war = { ...b }; });
    expect(geschafft).toBe(true);
  });
  it('Ein Schritt kostet weit unter einer Millisekunde', () => {
    const s = new Schwarm(ameisenwelt(), 7, KOPFZAHL); laufe(s, 30);
    const ab = performance.now(); laufe(s, 60); const je = (performance.now() - ab) / (60 / SCHRITT);
    if (process.env.ZAHLEN) console.log(`${je.toFixed(3)} ms je Schritt, je Bild bei 60 Hz ein Fünftel davon`);
    expect(je).toBeLessThan(1);
  });
  it('Richtungen stimmen auf ein halbes Grad', () => {
    for (let i = 0; i < 360; i += 7) { const w = (i / 180) * Math.PI, d = (richtung(Math.sin(w), Math.cos(w)) / 1024) * 360; expect(Math.abs(((d - i + 540) % 360) - 180)).toBeLessThan(0.6); }
  });
});
