/** Die Inkursion: vorwärts jeder Ton an seinem Einsatz, rückwärts derselbe umgedreht und so schnell wie gedreht wird, am Ende „wieder heil“. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const regler = vi.hoisted(() => ({ sounds: 70, musik: 50 }));
vi.mock('../../../klang', () => ({ holeEinstellungen: () => regler }));

import { STIMMEN_REST, type Lauf, type Pult, type Spielweise, type Spur } from '../../klang/pult';
import { lautheit } from '../../klang/messen';
import { gleichzeitig, laenge, zufallAus, type Rezept } from '../../klang/schicht';
import { Inkursionsklang, schliesse, umgedreht, type Inkursionsbaender, type Zeitrichtung } from './inkursionsklang';
import { ANSAUGEN, grollstaerke, INKURSIONSBAU, INKURSIONSPLAN, INKURSIONSTOENE, RAKETENFLUG, RAKETENSTARTS, ZUSAMMENSTOSS, type Inkursionston } from './inkursionstoene';
import { rechne } from './rechnen';
import { OHR_MITTE } from './richtung';

class Param { value = 1; setTargetAtTime(v: number): void { this.value = v; } setValueAtTime(v: number): void { this.value = v; } }
const knoten = () => { const k = { gain: new Param(), frequency: new Param(), Q: new Param(), positionX: new Param(), positionY: new Param(), positionZ: new Param(), connect: (n: unknown) => n, disconnect: () => undefined }; return k; };
interface Gespielt { ton: Inkursionston; rueck: boolean; um: number; ab: number; laut: number; lauf: Lauf; tempo: Param; regler: Param }
let ktx: { currentTime: number }, gespielt: Gespielt[], voll: boolean, klang: Inkursionsklang, baender: Inkursionsbaender;
const spur = (duration: number): Spur => ({ puffer: { duration } as AudioBuffer, versatz: 0 });

beforeEach(() => {
  gespielt = []; voll = false;
  baender = Object.fromEntries(INKURSIONSTOENE.map((n) => [n, { vor: spur(INKURSIONSBAU[n].lang), zurueck: INKURSIONSBAU[n].zurueck ? spur(INKURSIONSBAU[n].zurueck) : null }])) as Inkursionsbaender;
  ktx = { currentTime: 10, createGain: knoten, createPanner: knoten, createBiquadFilter: knoten } as never;
  const pult = {
    ktx,
    spiele: (r: Rezept, w: Spielweise): Lauf | null => {
      if (voll) return null;
      const ton = INKURSIONSTOENE.find((n) => baender[n].vor === w.spur || baender[n].zurueck === w.spur)!, tempo = new Param(); tempo.value = r[0]!.tempo ?? 1;
      const lauf = { gruppe: w.gruppe, wichtig: w.wichtig, von: w.um, bis: w.um + laenge(r), stuecke: [{ quelle: { playbackRate: tempo }, von: w.um, bis: w.um + laenge(r) }], ausgang: {} } as unknown as Lauf;
      gespielt.push({ ton, rueck: baender[ton].zurueck === w.spur, um: w.um, ab: r[0]!.stueck![0], laut: w.laut, lauf, tempo, regler: (w.ziel as GainNode).gain as unknown as Param });
      return lauf;
    },
    beende: (welche: (l: Lauf) => boolean, um: number, dauer: number): void => { for (const g of gespielt) if (welche(g.lauf) && g.lauf.bis > um) g.lauf.bis = um + dauer; },
  } as unknown as Pult;
  klang = new Inkursionsklang(pult, knoten() as never, () => baender);
});
const ruf = (u: number | null, richtung: Zeitrichtung, dt = 1 / 60): void => { ktx.currentTime += dt; klang.stelle(u, richtung, undefined, OHR_MITTE); };
/** Lässt `u` in `dauer` Sekunden von a nach b laufen. */
const laufe = (a: number, b: number, dauer: number, jeSekunde = 60): void => { const n = Math.round(dauer * jeSekunde); for (let i = 0; i <= n; i += 1) ruf(a + ((b - a) * i) / n, b > a ? 1 : -1, 1 / jeSekunde); };
const toene = (rueck: boolean): Inkursionston[] => gespielt.filter((g) => g.rueck === rueck && g.ton !== 'grollen' && g.ton !== 'heil').map((g) => g.ton);
const offen = (): Gespielt[] => gespielt.filter((g) => g.lauf.bis > ktx.currentTime + 0.6);

describe('Der Plan', () => {
  it('erst der Riss, dann die Raketen, deren Einschläge immer schwerer werden, und ab 0,7 der Zusammenstoß', () => {
    const plan = [...INKURSIONSPLAN].sort((a, b) => a.um - b.um), einschlaege = plan.filter((e) => e.ton.startsWith('einschlag'));
    expect(plan[0]!.ton).toBe('riss'); expect(plan[0]!.um + plan[0]!.spanne).toBeLessThan(0.15);
    expect(RAKETENSTARTS[0]).toBeGreaterThanOrEqual(0.15); expect(RAKETENSTARTS.at(-1)! + RAKETENFLUG).toBeLessThan(ZUSAMMENSTOSS); expect(plan.at(-1)).toMatchObject({ ton: 'zusammenstoss', um: 0.7 });
    expect(einschlaege.map((e) => e.ton)).toEqual([...einschlaege.map((e) => e.ton)].sort()); expect(new Set(einschlaege.map((e) => e.ton)).size).toBe(3); expect(new Set(plan.filter((e) => e.ton.startsWith('rakete')).map((e) => e.ton)).size).toBe(3);
  });
  it('das Grollen kommt mit dem Riss, wächst und geht nicht von selbst', () => {
    expect(grollstaerke(0)).toBe(0); let vorher = 0;
    for (let u = 0.01; u <= 1.001; u += 0.01) { const g = grollstaerke(u); expect(g).toBeGreaterThanOrEqual(vorher); vorher = g; }
    expect(vorher).toBe(1);
  });
});

describe('Die Töne', () => {
  // So viel vom Anfang genügt, um sie zu vergleichen.
  const wucht = (n: Inkursionston, saat = 3): Float32Array => rechne(INKURSIONSBAU[n].baue(zufallAus(saat)), 1, saat);
  it('die drei Einschläge werden schwerer, tiefer und länger, der Zusammenstoß ist das Schwerste', () => {
    const laut = (['einschlag1', 'einschlag2', 'einschlag3', 'zusammenstoss'] as const).map((n) => lautheit([wucht(n)]));
    for (let i = 1; i < 4; i += 1) expect(laut[i]!).toBeGreaterThan(laut[i - 1]! + 1);
    const lang = (['einschlag1', 'einschlag2', 'einschlag3', 'zusammenstoss'] as const).map((n) => INKURSIONSBAU[n].lang); expect(lang).toEqual([...lang].sort((a, b) => a - b)); expect(lang[3]).toBeGreaterThan(6);
  });
  it('jeder passt mit seinem Nachhall in seinen Puffer', () => {
    for (const n of INKURSIONSTOENE) { const { baue, lang, zurueck } = INKURSIONSBAU[n]; if (n !== 'grollen') expect(laenge(baue(zufallAus(1))), n).toBeLessThanOrEqual(lang); expect(zurueck).toBeLessThanOrEqual(lang); }
  });
  it('umgedreht ist es derselbe Ton von hinten, und er springt nicht an', () => {
    const d = Float32Array.from({ length: 100 }, (_, i) => i + 1), r = umgedreht(d, 80);
    expect(r).toHaveLength(80); expect(r[0]).toBe(0); expect(r[79]).toBe(1); expect(r[40]).toBe(40);
    for (let i = 1; i < 80 * ANSAUGEN; i += 1) expect(r[i]!).toBeGreaterThan(r[i - 1]!);
  });
  it('die Schleife hat keine Naht: Ihr Anfang setzt fort, was an ihrem Ende steht', () => {
    const d = Float32Array.from({ length: 120 }, (_, i) => Math.sin(i / 9)), s = schliesse(d, 100);
    expect(s).toHaveLength(100); expect(s[0]).toBeCloseTo(d[100]!, 5);
  });
});

describe('Vorwärts', () => {
  it.each([[14, 60], [14, 20], [40, 60], [6, 30]])('in %i s mit %i Rufen je Sekunde klingt jeder Ton genau einmal, an seinem Einsatz und in seinem eigenen Tempo', (dauer, rate) => {
    const t0 = ktx.currentTime; laufe(0, 1, dauer, rate);
    expect(toene(false)).toEqual([...INKURSIONSPLAN].sort((a, b) => a.um - b.um).map((e) => e.ton)); expect(toene(true)).toEqual([]);
    for (const g of gespielt) expect(g.tempo.value).toBe(1);
    const stoss = gespielt.find((g) => g.ton === 'zusammenstoss')!; expect(Math.abs(stoss.um - t0 - 0.7 * dauer)).toBeLessThan(2.5 / rate);
  });
  it('wer erst mittendrin dazukommt, hört nicht alles Vergangene auf einmal', () => {
    laufe(0.62, 0.66, 0.5); expect(toene(false).length).toBeLessThanOrEqual(1);
    klang.still(0); gespielt = []; ruf(0.75, 1); const s = gespielt.find((g) => g.ton === 'zusammenstoss')!; expect(s.ab).toBeCloseTo((0.05 / 0.3) * INKURSIONSBAU.zusammenstoss.lang, 2);
  });
  it('mit u = 0 lädt es nur', () => { ruf(0, 0); ruf(0, 1); expect(gespielt).toEqual([]); });
});

describe('Zurückgedreht', () => {
  it('kommen alle Töne noch einmal, von hinten und umgedreht, und jeder hört dort auf, wo er angefangen hat', () => {
    laufe(0, 1, 14); gespielt.length = 0; laufe(1, 0, 8);
    expect([...new Set(toene(true))]).toEqual([...new Set([...INKURSIONSPLAN].sort((a, b) => b.um + b.spanne - a.um - a.spanne).map((e) => e.ton))]); expect(toene(false)).toEqual([]);
    expect(gespielt.filter((g) => g.ton === 'heil')).toHaveLength(1); ktx.currentTime += 1; expect(offen()).toEqual([]);
  });
  it('das Tempo folgt dem Drehen, und wer anhält, hört nichts mehr', () => {
    const beim = (dauer: number): number => { klang.still(0); gespielt.length = 0; laufe(0.98, 0.8, dauer * 0.18); return gespielt.find((g) => g.ton === 'zusammenstoss')!.tempo.value; };
    const langsam = beim(24), schnell = beim(8); expect(schnell).toBeGreaterThan(langsam * 2);
    const g = gespielt.find((x) => x.ton === 'zusammenstoss')!; expect(g.regler.value).toBeGreaterThan(0.9);
    for (let i = 0; i < 60; i += 1) ruf(0.8, 0); expect(g.regler.value).toBeLessThan(0.02);
    laufe(0.8, 0.75, 0.6); expect(gespielt.filter((x) => x.ton === 'zusammenstoss').at(-1)!.regler.value).toBeGreaterThan(0.2);
  });
  it('lässt man los und es läuft wieder vorwärts, klingt es wieder vorwärts', () => {
    laufe(0, 0.5, 7); laufe(0.5, 0.3, 2); gespielt.length = 0; laufe(0.3, 0.5, 2.8);
    expect(toene(true)).toEqual([]); expect(toene(false)).toContain('einschlag2');
  });
  it('„wieder heil“ gibt es nur, wenn etwas kaputt war, nur einmal, und auch, wenn das letzte Stück bis 0 fehlt', () => {
    const heil = (): number => gespielt.filter((g) => g.ton === 'heil').length;
    laufe(0.01, 0, 0.3); expect(heil()).toBe(0);
    laufe(0, 0.4, 5); laufe(0.4, 0, 3); ruf(0, -1); ruf(null, 0); expect(heil()).toBe(1);
    laufe(0, 0.4, 5); laufe(0.4, 0.03, 3); ruf(null, 0); expect(heil()).toBe(2);
    // Zu Ende gegangen statt geheilt: kein Glück.
    laufe(0, 1, 9); ruf(null, 0); expect(heil()).toBe(2); ktx.currentTime += 1; expect(offen()).toEqual([]);
  });
});

describe('Am Pult', () => {
  // Zehn hat das Pult neben der Musik; für Schritte und die Hand bleiben damit immer welche, und die Raketen weichen zuerst.
  it('lässt immer zwei Stimmen frei, und ist alles voll, wirft nichts', () => {
    laufe(0, 1, 9); laufe(1, 0, 6); expect(gleichzeitig(gespielt.map(({ lauf: { von, bis } }) => ({ von, bis })))).toBeLessThanOrEqual(STIMMEN_REST - 2);
    voll = true; expect(() => { laufe(0, 1, 3); laufe(1, 0, 3); ruf(null, 0); }).not.toThrow();
  });
  it('ruft niemand mehr, hört auch das Grollen auf', () => {
    laufe(0, 0.5, 5); expect(offen().some((g) => g.ton === 'grollen')).toBe(true); ktx.currentTime += 1.2; klang.wache(); ktx.currentTime += 0.1; expect(offen()).toEqual([]);
  });
});
