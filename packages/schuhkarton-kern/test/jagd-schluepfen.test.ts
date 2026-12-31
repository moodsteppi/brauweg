/** Hinein in ein Versteck und wieder heraus: ein Satz von zwei Zehntelsekunden, bei dem niemand hängen bleibt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, dingBeine, dingFlaeche, festmacher, istFrei, liegtUeber } from '../src/jagd/arena.js';
import { KIESELREIHEN } from '../src/jagd/autostrecke.js';
import { imGlashaus } from '../src/jagd/biosphaere.js';
import { menschSchritt, neueLauffigur, type Vorfall } from '../src/jagd/bewegung.js';
import { ansatz } from '../src/jagd/schluepfen.js';
import type { DingArt, DingStand, Lauffigur, Punkt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, MENSCH, SCHLUPF, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, fehlerhaft, gemeldet, greife, handUeber, rundeMitAlien, takte } from './jagd-hilfe.js';

/** Alle Dinge an ihrem Platz, auch die Briefe, die sonst erst mit der Post kommen. */
const dinge = (): DingStand[] => rundeMitAlien(1).welt.dinge.map((d) => ({ ...d, lage: 'steht' }));
const erstes = (art: DingArt): number => DINGE.find((d) => d.art === art)!.nr;
/** Ob der gerade Weg von a nach b (längs einer Achse) durch das Rechteck führt. */
const ueberschneidet = (k: Punkt & { b: number; t: number }, a: Punkt, b: Punkt): boolean =>
  Math.min(a.x, b.x) < k.x + k.b / 2 && Math.max(a.x, b.x) > k.x - k.b / 2 && Math.min(a.z, b.z) < k.z + k.t / 2 && Math.max(a.z, b.z) > k.z - k.t / 2;
const LANG = Math.round(SCHLUPF.dauer / DT);

interface Lauf { f: Lauffigur; verlauf: Lauffigur[]; vorfaelle: Vorfall[] }
function laufe(start: Punkt | Lauffigur, eingabe: Punkt, n: number, stand: DingStand[], jeTakt?: (f: Lauffigur, i: number) => void): Lauf {
  let f = 'zustand' in start ? start : neueLauffigur({ ...start, y: 0 });
  const verlauf: Lauffigur[] = [], vorfaelle: Vorfall[] = [], fest = festmacher();
  for (let i = 0; i < n; i++) {
    jeTakt?.(f, i);
    const hart = fest({ dinge: stand }), s = menschSchritt(f, E(eingabe.x, eingabe.z), DT, hart, stand);
    f = s.figur;
    assert.equal(fehlerhaft(f, [], hart), null);
    verlauf.push(f);
    vorfaelle.push(...s.vorfaelle);
  }
  return { f, verlauf, vorfaelle };
}
const SEITEN = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

test('jedes Versteck, von jeder Seite: hinein in einem Satz, drinnen stehen bleiben, auf der anderen Seite wieder hinaus', () => {
  const stand = dinge(), hart = festmacher()({ dinge: stand });
  let saetze = 0, versuche = 0;
  for (const d of DINGE) for (const [x, z] of SEITEN) {
    const f = dingFlaeche(d.nr, d), halb = (x ? f.b : f.t) / 2, vorn = { x: d.x - x * (halb + 0.75), z: d.z - z * (halb + 0.75) };
    // Dicht am Terrarium stünde man hinter der Scheibe, nicht vor dem Ding.
    if (imGlashaus(vorn) || !istFrei(vorn.x, 0, vorn.z, hart) || stand.some((e) => liegtUeber(dingFlaeche(e.nr, e), vorn.x, vorn.z))) continue;
    // Läuft dicht am Ding eine Kieselreihe der Autostrecke entlang, trennt sie die Spur vom Ding: Da hüpft man erst hinüber.
    if (KIESELREIHEN.some((k) => ueberschneidet(k, vorn, d))) continue;
    versuche++;
    let drin = 0;
    const rein = laufe(vorn, { x, z }, 40, stand, (g) => { if (g.drin === d.nr) drin++; });
    const an = rein.verlauf.findIndex((g) => g.drin === d.nr);
    assert.ok(an >= 0, `${f.id} (${d.art}) von ${x},${z}: nicht hineingekommen`);
    if (!rein.vorfaelle.some((v) => v.art === 'schlupf' && v.ding === d.nr && !v.raus)) continue;
    saetze++;
    const satz = rein.verlauf.filter((g) => g.schlupf?.ding === d.nr && !g.schlupf.raus);
    // Der letzte Takt kommt schon an.
    assert.equal(satz.length, LANG - 1);
    assert.ok(satz.every((g) => g.zustand === 'schluepft' && g.y === 0 && g.amBoden));
    const ziel = rein.verlauf[an]!;
    assert.ok(liegtUeber({ ...f, b: f.b - 0.7, t: f.t - 0.7 }, ziel.x, ziel.z), `${f.id}: kommt nur am Rand an`);
    // Wer loslässt, bleibt, wo er ist.
    const steht = laufe(ziel, { x: 0, z: 0 }, 6, stand).f;
    assert.equal(steht.drin, d.nr);
    assert.equal(steht.zustand, 'steht');
    const raus = rein.verlauf.slice(an).find((g) => g.schlupf?.raus && g.schlupf.ding === d.nr);
    if (raus) assert.ok(!liegtUeber(f, raus.schlupf!.nach.x, raus.schlupf!.nach.z));
  }
  assert.ok(versuche > 100, `nur ${versuche} Versuche`);
  assert.ok(saetze > versuche * 0.85, `${saetze} von ${versuche}`);
});

test('unterwegs springt nichts: Kein Takt trägt sie weiter als ein guter halber Meter, und nach hinten geht es nie', () => {
  const stand = dinge();
  for (const art of ['schuh', 'busch', 'karton', 'tasse', 'kissen', 'papier', 'zeitung', 'stiefel', 'tablett', 'bank', 'hocker'] as const) {
    const d = DINGE[erstes(art)]!, f = dingFlaeche(d.nr, d);
    const { verlauf } = laufe({ x: d.x - f.b / 2 - 0.6, z: d.z }, { x: 1, z: 0 }, 60, stand);
    for (let i = 1; i < verlauf.length; i++) {
      const weit = verlauf[i]!.x - verlauf[i - 1]!.x;
      assert.ok(weit > -1e-9 && weit < 0.55, `${art}: ${weit}`);
    }
  }
});

test('eine Ecke streifen kostet nichts, und durch ein Tischbein führt kein Satz', () => {
  const stand = dinge(), d = DINGE[erstes('schuh')]!, f = dingFlaeche(d.nr, d);
  // Knapp an der Ecke vorbei, schräg.
  const ecke = { x: d.x - f.b / 2, z: d.z - f.t / 2 }, r = Math.SQRT1_2;
  const l = laufe({ x: ecke.x - 0.8 + 0.12, z: ecke.z + 0.8 }, { x: r, z: -r }, 20, stand);
  assert.deepEqual(l.vorfaelle.filter((v) => v.art === 'schlupf'), []);
  // Auf ein Bein zu: Sie bleibt davor stehen, statt hindurchzuspringen.
  const t = DINGE[erstes('tablett')]!, tf = dingFlaeche(t.nr, t), hart = festmacher()({ dinge: stand });
  const bein = hart.find((h) => h.rund && Math.abs(h.x - t.x) < tf.b / 2 && Math.abs(h.z - t.z) < tf.t / 2)!;
  const vor = laufe({ x: bein.x, z: t.z + Math.sign(bein.z - t.z) * (tf.t / 2 + 0.7) }, { x: 0, z: -Math.sign(bein.z - t.z) }, 30, stand);
  assert.ok(vor.verlauf.every((g) => istFrei(g.x, g.y, g.z, hart)));
});

test('leise bleibt leise, und wer im Sprung hineinkommt oder etwas übergestülpt bekommt, braucht keinen Satz', () => {
  const stand = dinge(), d = DINGE[erstes('busch')]!, f = dingFlaeche(d.nr, d), vorn = { x: d.x - f.b / 2 - 0.6, z: d.z };
  const leise = laufe(vorn, { x: 0.5, z: 0 }, 30, stand);
  assert.ok(leise.vorfaelle.some((v) => v.art === 'schlupf'));
  assert.ok(leise.verlauf.every((g) => g.tempo <= MENSCH.leise), 'Angeschlichen findet einen die Schallwelle nicht.');
  const luft = laufe({ ...neueLauffigur({ x: d.x, y: 0.4, z: d.z }), amBoden: false }, { x: 0, z: 0 }, 10, stand);
  assert.equal(luft.f.drin, d.nr);
  assert.deepEqual(luft.vorfaelle.filter((v) => v.art === 'schlupf'), []);
});

test('nimmt das Alien das Versteck mitten im Satz weg, steht sie da, wo sie ist, und kann gleich weiter', () => {
  const stand = dinge(), d = DINGE[erstes('karton')]!, f = dingFlaeche(d.nr, d);
  const l = laufe({ x: d.x - f.b / 2 - 0.4, z: d.z }, { x: 1, z: 0 }, 8, stand, (g) => { if (g.schlupf) stand[d.nr]!.lage = 'gehoben'; });
  assert.equal(l.f.drin, null);
  assert.equal(l.f.zustand, 'laeuft');
  assert.ok(l.verlauf.filter((g) => g.schlupf).length <= 1);
});

/** Eine Runde, in der ein Mensch vor diesem Ding steht und die Hand darüber hängt. */
function vorDing(art: DingArt): { r: ReturnType<typeof rundeMitAlien>; nr: number } {
  const r = rundeMitAlien(1), nr = erstes(art), d = r.welt.dinge[nr]!, f = dingFlaeche(nr, d);
  versetze(r.welt.menschen[0]!, { x: d.x - f.b / 2 - 0.4, y: 0, z: d.z });
  handUeber(r, d);
  return { r, nr };
}
const lauf = (r: ReturnType<typeof rundeMitAlien>, x: number, bis: () => boolean): number => {
  for (let i = 1; i < 60; i++) { r.handeln(1, { art: 'laufen', x, z: 0, springen: false }); r.schritt(); if (bis()) return i; }
  throw new Error('So weit kam sie nicht.');
};

test('das Alien sieht den Satz hinein; versteckt ist man wie bisher erst nach dem Untertauchen, und beim Herausklettern sofort zu sehen', () => {
  const { r, nr } = vorDing('busch'), f = r.welt.menschen[0]!;
  lauf(r, 1, () => f.schlupf !== null);
  assert.deepEqual(r.sichtFuer(0).menschen[0]!.schlupf, { ding: nr, raus: false });
  assert.equal(r.sichtFuer(0).menschen[0]!.zustand, 'schluepft');
  assert.deepEqual(gemeldet(r, 'schlupf').map((e) => [e.ding, e.raus]), [[nr, false]]);
  // Vom ersten Takt unter dem Laub an gerechnet, wie früher.
  const ab = r.welt.zeit;
  lauf(r, 0, () => f.verdeckt);
  assert.ok(r.welt.zeit - ab <= MENSCH.untertauchen + SCHLUPF.dauer && r.welt.zeit - ab >= MENSCH.untertauchen - DT, `${r.welt.zeit - ab}`);
  assert.deepEqual(r.sichtFuer(0).menschen, []);
  assert.ok(!JSON.stringify(r.sichtFuer(0)).includes('"schlupf":{'));
  lauf(r, 1, () => f.schlupf !== null);
  assert.equal(f.verdeckt, false);
  assert.deepEqual(r.sichtFuer(0).menschen[0]!.schlupf, { ding: nr, raus: true });
  takte(r, LANG);
  assert.equal(f.schlupf, null);
  assert.equal(f.drin, null);
});

test('mitten im Satz kann das Alien zugreifen, und tun kann man so lange nichts', () => {
  const { r } = vorDing('schuh'), f = r.welt.menschen[0]!;
  lauf(r, 1, () => f.schlupf !== null);
  assert.equal(r.handeln(1, { art: 'tun' }), false);
  handUeber(r, f);
  greife(r, f);
  for (let i = 0; i < TAKT && f.zustand !== 'zappelt'; i++) r.schritt();
  assert.equal(f.zustand, 'zappelt');
  assert.equal(f.schlupf, null);
});

test('streift der erste Takt ein Tischbein, gibt es keinen Satz und keine Meldung, sie läuft einfach weiter', () => {
  // Zwischen zwei Prüfpunkten des Wegs steht das Bein wenige Millimeter im Weg: Der Satz scheint möglich und hängt dann doch. So kam es in einer Runde mit
  // Computergegnern vor; hier werden solche Stellen gesucht.
  const stand = dinge(), hart = festmacher()({ dinge: stand }), zufall = zufallAus(3);
  let gefunden = 0;
  for (const d of stand) for (const bein of dingBeine(d.nr, d)) for (let i = 0; i < 3000; i++) {
    // Dicht am Bein, in irgendeine Richtung los.
    const um = zufall() * 2 * Math.PI, w = zufall() * 2 * Math.PI, weit = bein.b / 2 + MENSCH.radius + zufall() * 0.05, weg = MENSCH.tempo * DT, r = { x: Math.sin(w), z: Math.cos(w) };
    const start = { ...neueLauffigur({ x: bein.x + Math.sin(um) * weit, y: 0, z: bein.z + Math.cos(um) * weit }), drin: d.nr };
    if (!liegtUeber(dingFlaeche(d.nr, d), start.x, start.z) || !istFrei(start.x, 0, start.z, hart) || !ansatz(start, { x: r.x * weg, z: r.z * weg }, stand, hart)) continue;
    const { figur, vorfaelle } = menschSchritt(start, E(r.x, r.z), DT, hart, stand);
    if (figur.schlupf) continue;
    gefunden++;
    assert.deepEqual(vorfaelle, [], `${start.x} ${start.z} nach ${w}`);
    assert.ok(Math.hypot(figur.x - start.x, figur.z - start.z) > 0.02);
  }
  assert.ok(gefunden >= 5, 'keine solche Stelle gefunden, der Test prüft nichts');
});

test('gemeldet wird nur ein Satz, der auch beginnt: aus jeder Richtung, auch wenn das Alien etwas dicht danebengestellt hat', () => {
  let saat = 5, saetze = 0;
  const wuerfel = (): number => { saat = (saat * 48271) % 2147483647; return saat / 2147483647; };
  for (let runde = 0; runde < 120; runde++) {
    const stand = dinge();
    // Ein paar Dinge stehen dicht beieinander, so wie nach einer halben Runde.
    for (let i = 0; i < 12; i++) { const a = stand[Math.floor(wuerfel() * stand.length)]!, b = stand[Math.floor(wuerfel() * stand.length)]!; if (a !== b) Object.assign(a, { x: b.x + (wuerfel() - 0.5) * 7, z: b.z + (wuerfel() - 0.5) * 7 }); }
    const hart = festmacher()({ dinge: stand });
    for (const d of stand) for (let i = 0; i < 12; i++) {
      const w = wuerfel() * Math.PI * 2, weit = wuerfel() * 5, p = { x: d.x + Math.cos(w) * weit, z: d.z + Math.sin(w) * weit }, r = wuerfel() * Math.PI * 2;
      if (!istFrei(p.x, 0, p.z, hart)) continue;
      const drin = stand.find((e) => liegtUeber(dingFlaeche(e.nr, e), p.x, p.z))?.nr ?? null;
      const { figur, vorfaelle } = menschSchritt({ ...neueLauffigur({ ...p, y: 0 }), drin }, E(Math.cos(r), Math.sin(r)), DT, hart, stand), satz = vorfaelle.some((v) => v.art === 'schlupf');
      assert.equal(satz, figur.schlupf !== null, `Runde ${runde}, Ding ${d.nr}, von ${p.x.toFixed(3)}/${p.z.toFixed(3)} nach ${r.toFixed(3)}`);
      if (satz) saetze++;
    }
  }
  assert.ok(saetze > 300, `${saetze}`);
});
