/** Die Fluchtfilme, nachgerechnet: Jeder Ausgang hat einen, man sieht den Entkommenen in jeder Einstellung, hochkant wie quer, und nichts steckt im Boden oder in der Wand. */
import { AUSGAENGE, DINGE, DINGMASS, FEST, FLIEGERWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import { LOCH } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { GARTENTORE, HINDERNISSE, KRONE, UMRISS } from '@brauweg/schuhkarton-kern/jagd/grund';
import { RITTAUSGAENGE } from '@brauweg/schuhkarton-kern/jagd/ritt';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { Euler, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { GRIFFHOEHE } from '../../../modelle/mensch/fluchthaltungen';
import { ABSPANN } from '../../abspann';
import { richtungAus, type Kameralage } from '../../kamera';
import { filmende, filmlage, FLUCHTFILM } from '../../sabotagefilm';
import { bodenhoehe } from '../umgebung';
import { amLagerfeuer, FILTERWEG, FLUCHTEN, fluchtmarken, fluchtweg, type Fluchtbild } from './ablauf';
import { BEUTEL, BEUTELZEITEN, SCHLAUCH } from './beutel';
import { FILTER_MIT_MOMO, MOMOWEGE, momoweg } from './momo';
import { TORZEIT } from './tor';
import { STUDIO } from './wild';
import { STRUDEL, WURMWEG } from './wurm';

/** Wer entkommt, geht durch eines der Gartentore. Dort fängt sein Film an, deshalb hat jeder Ausgang je Tor einen; nur aus dem Wildgarten geht es an einer Stelle hinaus. */
const WILD = ['eichhorn', 'maeher', 'papierboot', 'filter', 'wurmloch'];
/** Wer fliegt, kommt nicht am Käfig heraus, wo der Weg anfängt, sondern oben aus dem Loch im Rolltor. */
const WEGE = [...AUSGAENGE.filter((d) => d.art !== 'filter' && d.nr !== WURMWEG).flatMap((d) => (WILD.includes(d.art) ? [d] : GARTENTORE.map((t) => ({ ...d, art: `${d.art}, Tor ${t.nr}`, nr: fluchtweg(d.nr, t.nr) })))), AUSGAENGE.find((d) => d.art === 'klappe')!, { ...FLIEGERWEG, a: { x: LOCH.x, y: LOCH.y, z: LOCH.z + 1 }, b: { x: LOCH.x, y: LOCH.y, z: LOCH.z - 1 } }, ...MOMOWEGE,
  // Durch den Filter: Der Film fängt draußen am Schlauch an, mit und ohne die Kreatur.
  ...[{ art: 'filter', nr: FILTERWEG }, { art: 'momo filter', nr: FILTER_MIT_MOMO }].map((d) => { const [x, y, z] = SCHLAUCH[0]!; return { ...d, a: { x, y, z: z - 1 }, b: { x, y, z: z + 1 } }; }),
  // Durch das Wurmloch: Er verschwindet im Glas, und weiter geht es in der eigenen Kulisse.
  { ...FLIEGERWEG, art: 'wurmloch', nr: WURMWEG, a: STRUDEL, b: STRUDEL }];
const QUER = 844 / 390, HOCHKANT = 390 / 844, TAKT = 1 / 30;
/** Oben und unten liegt der schwarze Balken (schuhkarton.css, .sk-film): Dahinter sieht man nichts. */
const FREI = 1 - 2 * 0.09;
const zeiten = (nr: number): number[] => Array.from({ length: Math.floor(FLUCHTEN[nr]!.dauer / TAKT) }, (_, i) => i * TAKT);
const boden = ({ x, z }: { x: number; z: number }): number => Math.max(0, bodenhoehe(x, z));
const weit = (a: Punkt3, b: Punkt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Wo ein Punkt im Bild ist: -1 bis 1 in beiden Richtungen, und wie weit weg. */
function imBild(l: Kameralage, seiten: number, p: Punkt3): { x: number; y: number; tief: number } {
  const r = richtungAus(l.gier, l.neigung), d = { x: p.x - l.ort.x, y: p.y - l.ort.y, z: p.z - l.ort.z }, s = Math.sin(l.neigung), tief = d.x * r.x + d.y * r.y + d.z * r.z, h = Math.tan((l.oeffnung * Math.PI) / 360) * tief;
  return { x: (-d.x * Math.cos(l.gier) + d.z * Math.sin(l.gier)) / h / seiten, y: (d.x * Math.sin(l.gier) * s + d.y * Math.cos(l.neigung) + d.z * Math.cos(l.gier) * s) / h, tief };
}
/** Wo man hinschauen soll: der Entkommene. Solange er noch im Haus oder unter der Erde ist, dorthin, wo er gleich herauskommt: Ausgang, Gully, Erdhügel oder der Laubhaufen, in dem er verschwand. */
function held(nr: number, b: Fluchtbild): Punkt3 {
  const f = b.figur, imHaus = f && f.x > UMRISS.x0 && f.x < UMRISS.x1 && f.z > UMRISS.z0 && f.z < UMRISS.z1, { a, b: raus } = WEGE.find((d) => d.nr === nr)!;
  if (f && imHaus) return { x: (a.x + raus.x) / 2, y: f.y + 0.6, z: (a.z + raus.z) / 2 };
  const da = f && f.y > -0.9 ? f : b.teile.huegel0 ?? b.teile.laub ?? b.teile.gully ?? b.teile.schaufel!;
  return { x: da.x, y: da.y + (da === f ? 0.6 : 0.3), z: da.z };
}
/** Nur in einem Loch darf er tiefer stehen als der Boden; am Tor steckt dort schon die Schaufel. */
const imLoch = (b: Fluchtbild, p: Punkt3): boolean => (['gully', 'huegel0', 'laub', 'schaufel'] as const).some((r) => { const l = b.teile[r]; return l !== undefined && Math.hypot(l.x - p.x, l.z - p.z) < 1; });
/** Steckt dieser Punkt im Haus oder in etwas aus dem Garten? Auch die Sträucher zählen, in denen man sich versteckt: In einem davon stand einmal eine Kamera. */
function steckt({ x, y, z }: Punkt3, rand = 0.2): string | null {
  for (const f of FEST) if (Math.abs(x - f.x) < f.b / 2 + rand && Math.abs(z - f.z) < f.t / 2 + rand && y < f.y + rand && y > f.y - (f.dicke ?? f.y) - rand) return f.id;
  for (const d of DINGE) { const m = DINGMASS[d.art]; if (Math.hypot(x - d.x, z - d.z) < Math.max(m.b, m.t) / 2 + 0.1 + rand && y < m.h + 0.1 + rand) return `${d.art} ${d.x}/${d.z}`; }
  for (const h of HINDERNISSE) {
    if (Math.abs(x - h.x) < h.b / 2 + rand && Math.abs(z - h.z) < h.t / 2 + rand && y < h.y + rand) return h.art;
    if (h.art === 'baum' && Math.hypot(x - h.x, z - h.z) < KRONE.radius && y > KRONE.unten && y < KRONE.oben) return 'Baumkrone';
  }
  return null;
}

it('jeder Ausgang hat seinen eigenen Film, und keiner dauert länger, als das Ergebnis auf ihn wartet', () => {
  expect(Object.keys(FLUCHTEN).map(Number).sort()).toEqual(WEGE.map((d) => d.nr).sort());
  expect(new Set(Object.values(FLUCHTEN)).size).toBe(WEGE.length);
  for (const d of WEGE) {
    expect(filmende(FLUCHTFILM + d.nr)).toBe(FLUCHTEN[d.nr]!.dauer);
    expect(FLUCHTEN[d.nr]!.dauer * 1000).toBeLessThan(ABSPANN.hoechstens - 1000);
  }
});

describe.each(WEGE.map((d) => [d.art, d.nr] as const))('Die Flucht durch %s', (_, nr) => {
  const f = FLUCHTEN[nr]!, anfaenge = [0, ...f.schnitte], einstellung = (t: number): number => anfaenge.filter((a) => a <= t).length - 1;

  it('Einstellungen, stehende Bilder und Marken liegen dort, wo sie hingehören', () => {
    expect(f.steht).toHaveLength(anfaenge.length);
    f.steht.forEach((s, i) => { expect(einstellung(f.stuetzen[s]!.t)).toBe(i); });
    expect([...f.stuetzen].sort((a, b) => a.t - b.t)).toEqual(f.stuetzen);
    for (const a of anfaenge) expect(f.stuetzen.filter((s) => einstellung(s.t) === einstellung(a)).length).toBeGreaterThan(1);
    for (const m of f.marken) { expect(m.um).toBeGreaterThan(0); expect(m.um).toBeLessThan(f.dauer); }
    expect(f.marken.some((m) => m.klang === 'entkommen')).toBe(true);
    // Bild für Bild kommt jede genau einmal, und wer lange weg war, holt nichts nach.
    const gehoert = [...zeiten(nr), f.dauer].flatMap((t, i, l) => fluchtmarken(nr, i ? l[i - 1]! : -1e-6, t));
    expect(gehoert).toHaveLength(f.marken.length);
    expect(fluchtmarken(nr, 0, f.dauer)).toEqual([]);
  });

  it('niemand und nichts sinkt in den Boden, auch die Kamera nicht', () => {
    for (const t of zeiten(nr)) {
      const b = f.bild(t), { ort } = filmlage(FLUCHTFILM + nr, t, QUER);
      if (b.figur && !imLoch(b, b.figur)) expect(b.figur.y - boden(b.figur), `Figur bei ${t.toFixed(2)}`).toBeGreaterThan(-0.05);
      if (b.flitzer) expect(b.flitzer.y - boden(b.flitzer), `Auto bei ${t.toFixed(2)}`).toBeGreaterThan(-0.05);
      expect(ort.y - boden(ort), `Kamera bei ${t.toFixed(2)}`).toBeGreaterThan(0.5);
    }
  });

  it('die Kamera steckt weder im Haus noch im Garten', () => {
    for (const t of zeiten(nr)) expect(steckt(filmlage(FLUCHTFILM + nr, t, QUER).ort), `bei ${t.toFixed(2)}`).toBeNull();
    for (const a of anfaenge) expect(steckt(filmlage(FLUCHTFILM + nr, a, QUER, true).ort)).toBeNull();
  });

  it('sobald er draußen ist, steht nichts aus dem Garten zwischen ihm und der Kamera', () => {
    for (const t of zeiten(nr)) {
      const p = f.bild(t).figur;
      if (!p || p.y < -0.05 || (p.x > UMRISS.x0 - 1 && p.x < UMRISS.x1 + 1 && p.z > UMRISS.z0 - 1 && p.z < UMRISS.z1 + 1)) continue;
      const { ort } = filmlage(FLUCHTFILM + nr, t, QUER), kopf = { x: p.x, y: p.y + 0.8, z: p.z };
      expect(steckt(kopf, 0), `Figur bei ${t.toFixed(2)}`).toBeNull();
      for (let u = 0.05; u < 0.95; u += 0.05) expect(steckt({ x: ort.x + (kopf.x - ort.x) * u, y: ort.y + (kopf.y - ort.y) * u, z: ort.z + (kopf.z - ort.z) * u }, 0), `Blick bei ${t.toFixed(2)}`).toBeNull();
    }
  });

  it('gesprungen wird nur an den Schnitten', () => {
    for (const t of zeiten(nr).slice(1)) {
      if (einstellung(t) !== einstellung(t - TAKT)) continue;
      const a = f.bild(t - TAKT), b = f.bild(t), k = filmlage(FLUCHTFILM + nr, t - TAKT, QUER), l = filmlage(FLUCHTFILM + nr, t, QUER);
      // Schneller als 30 m/s ist hier nichts.
      if (a.figur && b.figur) expect(weit(a.figur, b.figur), `Figur bei ${t.toFixed(2)}`).toBeLessThan(30 * TAKT);
      expect(weit(k.ort, l.ort), `Kamera bei ${t.toFixed(2)}`).toBeLessThan(30 * TAKT);
      expect(Math.abs(Math.atan2(Math.sin(l.gier - k.gier), Math.cos(l.gier - k.gier))), `Drehung bei ${t.toFixed(2)}`).toBeLessThan(0.16);
    }
  });

  it.each([['quer', QUER], ['hochkant', HOCHKANT]])('%s sieht man immer, um wen es geht, und in jeder Einstellung einmal groß', (_name, seiten) => {
    const groesste = anfaenge.map(() => 0);
    for (const t of zeiten(nr)) {
      const b = f.bild(t), l = filmlage(FLUCHTFILM + nr, t, seiten), { x, y, tief } = imBild(l, seiten, held(nr, b)), wo = `bei ${t.toFixed(2)}`;
      expect(tief, wo).toBeGreaterThan(1);
      expect(Math.abs(x), `seitlich ${wo}`).toBeLessThan(0.8);
      expect(Math.abs(y), `Höhe ${wo}`).toBeLessThan(FREI - 0.1);
      const e = einstellung(t);
      if (b.figur) groesste[e] = Math.max(groesste[e]!, 1.2 / (2 * tief * Math.tan((l.oeffnung * Math.PI) / 360)));
    }
    for (const [i, g] of groesste.entries()) expect(g, `Einstellung ${i + 1}`).toBeGreaterThan(seiten > 1 ? 0.18 : 0.115);
  });

  it('mit weniger Bewegung stehen die Bilder, und auf jedem ist er zu sehen', () => {
    anfaenge.forEach((a, i) => {
      const t = f.stuetzen[f.steht[i]!]!.t, b = f.bild(t);
      expect(b.figur, `Einstellung ${i + 1}`).not.toBeNull();
      expect(filmlage(FLUCHTFILM + nr, a, QUER, true)).toEqual(filmlage(FLUCHTFILM + nr, t, QUER, true));
      for (const seiten of [QUER, HOCHKANT]) { const { x, y, tief } = imBild(filmlage(FLUCHTFILM + nr, t, seiten, true), seiten, held(nr, b)); expect(tief).toBeGreaterThan(1); expect(Math.abs(x)).toBeLessThan(0.8); expect(Math.abs(y)).toBeLessThan(FREI - 0.1); }
    });
  });
});

it.each([['mauerloch', 'maus'], ['fenster', 'gans0'], ['abfluss', 'boot'], ['flieger', 'flieger']] as const)('durch %s: wer auf oder in etwas sitzt, geht jede Bewegung mit (%s)', (art, was) => {
  const d = [...AUSGAENGE, { ...FLIEGERWEG }].find((w) => w.art === art)!, nr = fluchtweg(d.nr, 1), f = FLUCHTEN[nr]!, abstand: number[] = [];
  for (let t = TORZEIT + 0.1; t < 4.5; t += TAKT) {
    const { figur, teile } = f.bild(t), m = teile[was]!, p = figur!, k = 0.55;
    // Die Figur dreht sich um die Hüfte (figuren.ts), das Tier um seinen Ort: Gemessen wird von dem einen zum anderen.
    const fuss = new Vector3(0, -k, 0).applyEuler(new Euler(p.neigt ?? 0, p.gier, 0, 'YXZ')).add(new Vector3(p.x, p.y + k, p.z));
    abstand.push(fuss.distanceTo(new Vector3(m.x, m.y, m.z)));
    expect(p.neigt).toBe(m.neigt);
  }
  expect(Math.max(...abstand) - Math.min(...abstand)).toBeLessThan(0.02);
});

it('auf der Kreatur sitzt er im Nacken wie angewachsen, auch kopfüber, und am Ende steht er neben ihr', () => {
  for (const { nr } of MOMOWEGE) {
    for (let t = 0; t < 6.3; t += TAKT) {
      const { figur: p, momo: m } = FLUCHTEN[nr]!.bild(t), k = 0.55, dreh = new Euler(p!.neigt ?? 0, p!.gier, p!.rollt ?? 0, 'YXZ');
      // Von ihr aus gemessen sind seine Füße immer an derselben Stelle.
      const fuss = new Vector3(0, -k, 0).applyEuler(dreh).add(new Vector3(p!.x, p!.y + k, p!.z)).sub(new Vector3(m!.x, m!.y, m!.z)).applyQuaternion(new Quaternion().setFromEuler(dreh).invert());
      expect(fuss.distanceTo(new Vector3(0, 0.6, -0.3)), `bei ${t.toFixed(2)}`).toBeLessThan(0.01);
    }
    const { figur, momo } = FLUCHTEN[nr]!.bild(7.8), d = weit(figur!, momo!);
    expect(d).toBeGreaterThan(0.5);
    expect(d).toBeLessThan(0.8);
  }
});

it('auf der Kreatur richtet sich der Anfang nach dem Ausgang, und das Ende ist für alle gleich', () => {
  const arten = ['fenster', 'torloch', 'mauerloch', 'oberlicht', 'abfluss'], ort = (art: string | undefined, t: number): Punkt3 => FLUCHTEN[momoweg(art)]!.bild(t).figur!;
  expect(new Set(arten.map(momoweg)).size).toBe(arten.length);
  // Wo man auf ihr hinauskommt, gibt es in jedem Fall einen Film.
  for (const { art } of RITTAUSGAENGE) expect(FLUCHTEN[momoweg(art)]).toBeDefined();
  for (const art of ['toilette', 'luke', 'klappe', undefined]) expect(momoweg(art)).toBe(momoweg('tor1'));
  for (const art of arten) for (const t of [2.5, 4.3, 7.8]) expect(ort(art, t)).toEqual(ort(undefined, t));
});

it.each(['eichhorn', 'maeher', 'papierboot'] as const)('durch %s: wer aufgesessen ist, bleibt sitzen, durch jeden Sprung und jede Welle', (art) => {
  const f = FLUCHTEN[WEGE.find((d) => d.art === art)!.nr]!, abstand: number[] = [];
  // Am Ende steht der eine auf und der andere springt ab; bis dahin wird geritten.
  for (let t = 1; t < 5.7; t += TAKT) {
    const { figur: p, wild } = f.bild(t), ort = wild?.eichhorn?.ort ?? wild?.maeher?.ort ?? wild?.boot;
    // Nicht jede Einstellung zeigt den, der reitet; dann ist auch sein Reittier weit weg.
    if (!p || !ort) continue;
    abstand.push(Math.hypot(p.x - STUDIO.x - ort.x, p.y - STUDIO.y - ort.y, p.z - STUDIO.z - ort.z));
  }
  expect(abstand.length).toBeGreaterThan(100);
  expect(Math.max(...abstand), 'höchstens eine Handbreit vor und zurück').toBeLessThan(Math.min(...abstand) + 0.45);
});

it('am Kleiderbügel bleiben die Hände an der Stange, wie weit es auch schwingt', () => {
  const nr = fluchtweg(AUSGAENGE.find((d) => d.art === 'oberlicht')!.nr, 1);
  for (let t = TORZEIT + 0.1; t < 4.4; t += TAKT) {
    const { figur: p, teile } = FLUCHTEN[nr]!.bild(t), b = teile.buegel!, k = 0.55;
    const griff = new Vector3(0, GRIFFHOEHE - k, 0).applyEuler(new Euler(p!.neigt ?? 0, p!.gier, 0, 'YXZ')).add(new Vector3(p!.x, p!.y + k, p!.z));
    const stange = new Vector3(0, -0.6, 0).applyEuler(new Euler(b.neigt ?? 0, b.gier ?? 0, 0, 'YXZ')).add(new Vector3(b.x, b.y, b.z));
    expect(griff.distanceTo(stange), `bei ${t.toFixed(2)}`).toBeLessThan(0.03);
  }
});

it('am Lagerfeuer sitzt jeder auf seinem Platz, mit dem Gesicht zum Feuer', () => {
  const plaetze = ([0, 1, 2, 3, 4, 5] as const).map(amLagerfeuer);
  for (const [i, p] of plaetze.entries()) for (const q of plaetze.slice(i + 1)) expect(weit(p, q)).toBeGreaterThan(1.2);
  for (const p of plaetze) expect(p.y).toBeCloseTo(boden(p));
});

it('im Wasserbeutel bleibt alles drin, bis er platzt: er, der Fisch, und keiner der beiden steckt im anderen', () => {
  for (let t = BEUTELZEITEN.drin + 0.5; t < BEUTELZEITEN.platzt; t += TAKT) {
    const { figur: p, beutel } = FLUCHTEN[FILTERWEG]!.bild(t), b = beutel!.beutel!, f = beutel!.fisch, r = BEUTEL.r * b.gross;
    for (const [name, o] of [['Kopf', { x: p!.x, y: p!.y + 1.15, z: p!.z }], ['Füße', p!], ['Fisch', f]] as const) expect(Math.hypot((o.x - b.x) * Math.sqrt(b.platt), (o.y - b.y) / b.platt, (o.z - b.z) * Math.sqrt(b.platt)), `${name} bei ${t.toFixed(2)}`).toBeLessThan(r);
    expect(Math.hypot(f.x - p!.x, f.z - p!.z), `Fisch bei ${t.toFixed(2)}`).toBeGreaterThan(0.35);
  }
  expect(FLUCHTEN[FILTERWEG]!.bild(BEUTELZEITEN.platzt + 0.01).beutel!.beutel).toBeNull();
});

it('auf der Straße geht es knapp aus: Kein Auto berührt den Beutel, und der Eiswagen ist ihm näher als einen Schritt', () => {
  let nah = Infinity;
  for (let t = BEUTELZEITEN.strasse; t < BEUTELZEITEN.platsch; t += TAKT / 4) {
    const { wagen, beutel } = FLUCHTEN[FILTERWEG]!.bild(t), b = beutel!.beutel!, r = BEUTEL.r / Math.sqrt(b.platt);
    for (const [name, o, lang, breit] of [['Nachbar', wagen!, 3.7, 1.75], ['Eiswagen', beutel!.laster!, 2.9, 1.3]] as const) {
      const weit = Math.hypot(Math.max(0, Math.abs(b.x - o.x) - lang), Math.max(0, Math.abs(b.z - o.z) - breit)) - r;
      expect(weit, `${name} bei ${t.toFixed(2)}`).toBeGreaterThan(0);
      if (name === 'Eiswagen') nah = Math.min(nah, weit);
    }
  }
  expect(nah).toBeLessThan(0.6);
});
