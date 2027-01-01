/** Auf der Kreatur reiten: aufsitzen, rennen, Wände, Kanten, segeln, die Ausgänge für Reiter, und was Hand und Faust daraus machen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUSGAENGE, DINGE, DURCHGAENGE, GARAGE, INNEN, KREATURNETZ, imKarton, raumBei } from '../src/jagd/arena.js';
import { hinterGlas } from '../src/jagd/biosphaere.js';
import { menschSchritt, neueLauffigur, type Vorfall } from '../src/jagd/bewegung.js';
import { LOCH } from '../src/jagd/fliegerplatz.js';
import { ortIn } from '../src/jagd/garagenplan.js';
import { GARAGENTIEFE, GARAGENTOR } from '../src/jagd/grund.js';
import { RITTAUSGAENGE, neuerRitt, rittFrei, rittTor, rittausgangVon, rittkoerper } from '../src/jagd/ritt.js';
import type { Runde } from '../src/jagd/runde.js';
import { wirkungBeimReiten } from '../src/jagd/tun.js';
import type { DingStand, Eingabe, Lauffigur, Mensch, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, FLITZER, KREATUR, MENSCH, RITT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { HAUS, gemeldet, greife, handUeber, raeumeAus, runde, rundeMitAlien, schlage, takte } from './jagd-hilfe.js';

const DINGSTAND: DingStand[] = DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: 'steht', von: { x: d.x, z: d.z }, seit: 0 }));
/** Sitzt schon oben und steht hier. */
function reiter(x: number, z: number, y = 0): Lauffigur { const f = neueLauffigur({ x, y, z }); f.ritt = { ...neuerRitt(f, f), lage: 'boden', rest: 0, von: null, nach: null }; f.zustand = 'reitet'; return f; }
function reiteLos(f: Lauffigur, n: number, ein: (takt: number, f: Lauffigur) => Partial<Eingabe>, dinge: DingStand[] = []): { f: Lauffigur; was: string[]; verlauf: Lauffigur[] } {
  const was: string[] = [], verlauf = [f];
  for (let i = 0; i < n; i++) {
    const s = menschSchritt(f, { x: 0, z: 0, springen: false, ...ein(i, f) }, DT, HAUS, dinge);
    f = s.figur;
    verlauf.push(f);
    for (const v of s.vorfaelle as Vorfall[]) if (v.art === 'ritt') was.push(v.was);
  }
  return { f, was, verlauf };
}

// ---------------------------------------------------------------- Die Bewegung

test('Am Boden ist sie viel schneller als ein Mensch und langsamer als die Hand', () => {
  const { f, verlauf } = reiteLos(reiter(45.5, 19.5), 30, () => ({ x: 1 }));
  assert.ok(verlauf.some((v) => Math.abs(v.tempo - RITT.tempo) < 0.01) && f.x > 50);
  assert.ok(RITT.tempo > MENSCH.tempo * 1.4 && RITT.tempo < ALIEN.handTempo && RITT.tempo < FLITZER.tempo);
});

test('Über Niedriges springt sie, an Hohem klettert sie ohne Knopf hinauf, oben geht es weiter', () => {
  // Der Würfel im Wohnzimmer (1,4 hoch): Im Bogen hinüber.
  const huepft = reiteLos(reiter(18.2, 41.5), 30, () => ({ z: -1 }));
  assert.ok(huepft.was.includes('springt') && !huepft.was.includes('wand') && huepft.f.z < 37.5, `${huepft.was} ${huepft.f.z}`);
  // Die Küchenzeile (5,5): hinauf, über die Kante, und dahinter die Wand weiter.
  const klettert = reiteLos(reiter(61.4, 35), 60, () => ({ x: 1 }));
  assert.ok(klettert.was.includes('wand') && klettert.was.includes('kante'), klettert.was.join());
  assert.ok(klettert.f.y > 6 && klettert.f.ritt!.lage === 'wand' && klettert.f.ritt!.nx === -1, `${klettert.f.y}`);
  const wand = klettert.verlauf.filter((v) => v.ritt!.lage === 'wand' && v.tempo > 0);
  assert.ok(Math.max(...wand.map((v) => v.tempo)) > MENSCH.tempo, 'Sie klettert schneller, als ein Mensch rennt.');
});

test('An der Wand geht es hoch, runter und zur Seite, um Innen- und Außenecken, und nie höher als die Decke', () => {
  // Die Mauer zwischen Schlafzimmer und Flur, südlich der Tür.
  const hoch = reiteLos(reiter(32, 19), 200, () => ({ x: 1 }));
  assert.equal(hoch.f.ritt!.lage, 'wand');
  assert.equal(hoch.f.y, RITT.decke);
  const runter = reiteLos(hoch.f, 60, () => ({ x: -1 }));
  assert.ok(runter.f.y === 0 && runter.was.includes('landet') && runter.f.ritt!.lage === 'boden');
  // Nach Norden um den Türrahmen und auf der anderen Seite im Flur wieder heraus.
  let f = reiteLos(reiter(32, 17.5), 20, () => ({ x: 1 })).f;
  const seiten = new Set<string>();
  for (let i = 0; i < 90 && raumBei(f.x, f.z) !== 'kueche'; i++) {
    const { nx, nz } = f.ritt!;
    f = reiteLos(f, 1, () => ({ x: nz * -1, z: nx })).f;
    if (f.ritt!.lage === 'wand') seiten.add(`${Math.round(f.ritt!.nx)},${Math.round(f.ritt!.nz)}`);
    assert.ok(f.ritt!.lage === 'wand' || f.ritt!.lage === 'kante');
  }
  assert.ok(seiten.has('-1,0') && seiten.has('0,-1') && seiten.has('1,0'), [...seiten].join(' '));
  assert.equal(raumBei(f.x, f.z), 'flur');
});

test('Unter der Fensterbank läuft sie kopfüber nach vorn und an der Kante weiter hinauf, bis ans Fenster', () => {
  const { f, verlauf } = reiteLos(reiter(4, 35.6), 80, () => ({ x: -1 }));
  assert.ok(verlauf.some((v) => v.y > 2.5 && v.x > 2.6) && f.y > 5 && f.ritt!.lage === 'wand', `${f.x} ${f.y} ${f.ritt!.lage}`);
});

test('Loslassen an der Wand: Sie segelt hinunter, langsam und lenkbar, und niemand stolpert', () => {
  const { f } = reiteLos(reiter(32, 19), 60, () => ({ x: 1 })), y = f.y;
  assert.ok(y > 8);
  const segelt = reiteLos(f, 100, (i) => (i === 0 ? { springen: true } : { x: i < 45 ? -1 : 0 }));
  assert.ok(segelt.was.includes('segelt') && segelt.was.includes('landet'));
  const luft = segelt.verlauf.filter((v) => v.ritt!.lage === 'segelt');
  assert.ok(Math.min(...luft.map((v) => v.vy)) >= -RITT.sinkt - 1e-6);
  assert.ok(segelt.verlauf.every((v) => v.liegt === 0 && v.zustand === 'reitet'));
  assert.ok(luft.length > 40 && f.x - luft.at(-1)!.x > 6, 'Unterwegs kommt sie weit.');
});

test('Vom Schrank: gemächlich über die Kante zurück an die Wand, im Lauf darüber hinaus mit offenen Flügeln', () => {
  const oben = reiter(65, 12, 5.5);
  const langsam = reiteLos(oben, 40, () => ({ x: -0.6 }));
  assert.ok(langsam.was.includes('kante') && !langsam.was.includes('segelt'), langsam.was.join());
  const schnell = reiteLos(oben, 40, () => ({ x: -1 }));
  assert.ok(schnell.was.includes('segelt') && !schnell.was.includes('kante'), schnell.was.join());
});

test('Durch die Tür des Alien in die Garage und zurück: über die Schwelle, und der tiefere Boden zählt richtig', () => {
  const z = (GARAGENTOR.von + GARAGENTOR.bis) / 2, hin = reiteLos(reiter(66, z), 60, () => ({ x: 1 }));
  assert.equal(raumBei(hin.f.x, hin.f.z), 'garage');
  for (const [i, v] of hin.verlauf.entries()) {
    const davor = hin.verlauf[i - 1];
    if (!davor) continue;
    const bild = (p: Punkt3): number => p.y - (p.x >= GARAGE.x0 ? GARAGENTIEFE : 0);
    assert.ok(Math.abs(bild(v) - bild(davor)) < 0.75, 'Im Bild springt nichts.');
  }
  const zurueck = reiteLos(reiter(GARAGE.x0 + 4.4, z), 60, () => ({ x: -1 }));
  assert.equal(raumBei(zurueck.f.x, zurueck.f.z), 'kueche');
  const bad = reiteLos(reiter(20.5, 45), 40, () => ({ z: 1 }));
  assert.equal(raumBei(bad.f.x, bad.f.z), 'badezimmer');
});

test('Wild umhergeritten steckt sie nie in etwas, ist nie außerhalb der Welt, im Schuhkarton oder im Terrarium, auf keiner Höhe', () => {
  let geritten = 0;
  const lagen = new Set<string>();
  for (let s = 0; geritten < 120; s++) {
    const z = zufallAus(s * 7 + 1), start = reiter(3 + z() * 62, 3 + z() * 58);
    let f = start, x = 0, dz = 0, bis = 0;
    if (!raumBei(f.x, f.z) || !rittFrei(f, rittkoerper(HAUS, DINGSTAND, f))) continue;
    geritten++;
    for (let i = 0; i < 600; i++) {
      let springen = false;
      if (i >= bis) { const w = z() * 6.283, g = z() < 0.15 ? 0 : z() < 0.3 ? 0.6 : 1; x = Math.sin(w) * g; dz = Math.cos(w) * g; bis = i + 5 + z() * 50; springen = z() < 0.12; }
      const alt = f;
      f = menschSchritt(f, { x, z: dz, springen }, DT, HAUS, DINGSTAND).figur;
      lagen.add(f.ritt!.lage);
      const wo = `${s}/${i} ${alt.ritt!.lage}→${f.ritt!.lage} ${f.x.toFixed(2)} ${f.y.toFixed(2)} ${f.z.toFixed(2)}`;
      assert.ok(Number.isFinite(f.x + f.y + f.z) && f.y >= 0 && f.y <= RITT.decke + GARAGENTIEFE, wo);
      assert.ok(raumBei(f.x, f.z) !== null && !imKarton(f) && !hinterGlas(f), wo);
      assert.ok(Math.hypot(f.x - alt.x, f.z - alt.z) < 0.85, wo);
      // Mitten über einer Kante ragt sie hinein, das sind drei Zehntel.
      if (f.ritt!.lage !== 'kante') assert.ok(rittFrei(f, rittkoerper(HAUS, DINGSTAND, f), RITT.stufe), wo);
    }
  }
  assert.deepEqual([...lagen].sort(), ['boden', 'kante', 'segelt', 'springt', 'wand']);
});

// ---------------------------------------------------------------- In der Runde

const HIER = KREATURNETZ.punkte[0]!;
/** Sie ist frei und steht hier, das Alien weit weg. */
function mitTier(menschen: 1 | 2 | 3 = 2, r = rundeMitAlien(menschen)): { r: Runde; f: Mensch } {
  raeumeAus(r);
  r.welt.pannen.length = 0;
  Object.assign(r.welt.kreatur, { ...HIER, y: 0, lage: 'wartet', seit: r.welt.zeit - 5, dauer: 0.01 });
  handUeber(r, { x: 60, z: 40 });
  r.schritt();
  assert.equal(r.welt.kreatur.lage, 'frei');
  for (const [i, m] of r.welt.menschen.entries()) versetze(m, { x: HIER.x + 1.5, y: 0, z: HIER.z + (i ? -1 : 0.6) * i });
  return { r, f: r.welt.menschen[0]! };
}
const tun = (r: Runde, f: Mensch): boolean => r.handeln(f.sitz, { art: 'tun' });
const lenke = (r: Runde, f: Mensch, x: number, z: number, springen = false): boolean => r.handeln(f.sitz, { art: 'laufen', x, z, springen });
function sitztAuf(r: Runde, f: Mensch): void { assert.ok(tun(r, f), 'Er kommt nicht hinauf.'); for (let i = 0; f.ritt?.lage !== 'boden'; i++) { assert.ok(i < 40); r.schritt(); } }
/** Setzt beide zusammen woandershin. */
function stelle(r: Runde, f: Mensch, ort: Punkt3, wand?: { nx: number; nz: number }): void {
  Object.assign(f, ort, { absprungY: ort.y });
  Object.assign(f.ritt!, { lage: wand ? 'wand' : 'boden', nx: wand?.nx ?? 0, nz: wand?.nz ?? 0, tempo: 0 });
  Object.assign(r.welt.kreatur, ort);
}

test('Kommt ihr ein Mensch nahe, setzt sie sich und schaut ihn an, aber nicht für immer; vor der Hand rennt sie', () => {
  const { r, f } = mitTier(1), c = r.welt.kreatur;
  let sass = 0;
  for (let i = 0; i < 60; i++) { r.schritt(); versetze(f, { x: c.x + 1.2, y: 0, z: c.z }); if (c.tempo === 0) { sass++; assert.ok(Math.abs(c.winkel - Math.PI / 2) < 0.4); } }
  assert.ok(sass > 30, `${sass}`);
  // Ihr erster Weg führt noch nah an ihm vorbei.
  takte(r, 100);
  assert.ok(Math.hypot(c.x - f.x, c.z - f.z) > 4, 'Irgendwann hat sie genug geschaut.');
  const b = mitTier(1);
  handUeber(b.r, { x: HIER.x + 2.5, z: HIER.z });
  takte(b.r, 3);
  assert.ok(b.r.welt.kreatur.flitzt);
});

test('Aufspringen, reiten, absitzen: Sie ist immer dort, wo er ist, bleibt laut, und danach läuft sie allein weiter', () => {
  const { r, f } = mitTier(2), c = r.welt.kreatur, alien = r.welt.alien.sitz;
  assert.deepEqual(wirkungBeimReiten({ figur: f, kreatur: c }), { art: 'reiten' });
  sitztAuf(r, f);
  assert.equal(c.reiter, f.id);
  const ab = r.letztesEreignis;
  for (let i = 0; i < 60; i++) { lenke(r, f, 0.6, 0.8); r.schritt(); assert.deepEqual([c.x, c.y, c.z], [f.x, f.y, f.z]); assert.equal(f.zustand, 'reitet'); }
  assert.ok(gemeldet(r, 'kreaturLaut').filter((e) => e.nr > ab).length >= 2 && r.sichtFuer(alien).nurKreatur);
  lenke(r, f, 0, 0);
  for (let i = 0; f.ritt!.lage !== 'boden' || f.tempo > 0; i++) { assert.ok(i < 80); if (f.ritt!.lage === 'wand') lenke(r, f, f.ritt!.nx, f.ritt!.nz); else lenke(r, f, 0, 0); r.schritt(); }
  assert.ok(tun(r, f) && f.ritt === null && c.reiter === null && c.lage === 'frei');
  const ort = { x: c.x, z: c.z };
  takte(r, 60);
  assert.ok(Math.hypot(c.x - ort.x, c.z - ort.z) > 2 && c.lage === 'frei' && f.liegt === 0);
});

test('Zwei wollen zugleich hinauf: Nur der erste sitzt, und der andere kommt auch danach nicht dazu', () => {
  const { r, f } = mitTier(2), g = r.welt.menschen[1]!;
  assert.ok(tun(r, f));
  assert.ok(!tun(r, g) && g.ritt === null && r.welt.kreatur.reiter === f.id);
  takte(r, 20);
  assert.ok(!tun(r, g) && g.ritt === null);
});

test('Wer reitet, kommt an nichts anderes heran: keine Kästchen, kein Flitzer, kein Versteck, kein Loch im Boden', () => {
  const { r, f } = mitTier(1);
  sitztAuf(r, f);
  const loch = DURCHGAENGE.find((d) => d.art === 'brett')!;
  stelle(r, f, { ...loch.a });
  r.schritt();
  assert.ok(f.y >= 0 && f.gang === null);
  assert.ok(!r.handeln(f.sitz, { art: 'tanzen', winkel: 0 }));
  assert.ok(tun(r, f), 'Der Knopf gilt dem Absitzen.');
  assert.ok(f.ritt === null && f.gang === null && f.tutAn === null);
});

test('Trennung mitten an der Wand: Er bleibt hängen, wo er ist, und kommt später weiter', () => {
  const { r, f } = mitTier(1);
  sitztAuf(r, f);
  stelle(r, f, { x: 34 - 0.6 - RITT.radius, y: 4, z: 19 }, { nx: -1, nz: 0 });
  lenke(r, f, 1, 0);
  takte(r, 4);
  const y = f.y;
  assert.ok(y > 4);
  r.ruhen(f.sitz);
  takte(r, 100);
  assert.ok(Math.abs(f.y - y) < 0.4 && f.ritt?.lage === 'wand' && f.liegt === 0);
  lenke(r, f, 1, 0);
  takte(r, 10);
  assert.ok(f.y > y + 1);
});

/** Die Hand packt zu, wenn sie so weit neben ihm in der Luft steht. */
function pack(r: Runde, f: Mensch, daneben: number): void {
  const a = r.welt.alien;
  handUeber(r, { x: f.x - daneben, z: f.z });
  a.hand.y = f.y + ALIEN.schweben;
  a.griffPause = 0;
  assert.ok(greife(r, { x: f.x - daneben, z: f.z }));
  for (let i = 0; r.welt.kreatur.lage === 'frei' && !a.traegt && i < 40; i++) r.schritt();
}

test('Die Hand: Genau auf den Reiter ist er gefangen und sie läuft weiter; daneben hat sie das Tier, und er fliegt herunter', () => {
  for (const hoehe of [0, 6]) {
    const oben = (r: Runde, f: Mensch): void => { sitztAuf(r, f); if (hoehe) stelle(r, f, { x: 34 - 0.6 - RITT.radius, y: hoehe, z: 19 }, { nx: -1, nz: 0 }); };
    const a = mitTier(1);
    oben(a.r, a.f);
    pack(a.r, a.f, 0.2);
    assert.equal(a.r.welt.alien.traegt?.id, a.f.id, `Höhe ${hoehe}`);
    assert.ok(a.f.ritt === null && a.f.zustand === 'zappelt');
    takte(a.r, 2);
    assert.ok(a.r.welt.kreatur.lage === 'frei' && a.r.welt.kreatur.reiter === null);
    // Von der Wand kommt sie allein wieder auf den Boden und auf ihre Wege zurück.
    takte(a.r, 120);
    assert.ok(a.r.welt.kreatur.y < 0.05);

    const b = mitTier(1);
    oben(b.r, b.f);
    pack(b.r, b.f, 1.5);
    assert.equal(b.r.welt.kreatur.lage, 'hand', `Höhe ${hoehe}`);
    assert.ok(b.r.welt.alien.traegt === null && b.f.ritt === null && b.f.zustand === 'geworfen');
    assert.ok(gemeldet(b.r, 'ritt').some((e) => e.was === 'wirft') && gemeldet(b.r, 'kreaturGefangen').length === 1);
    takte(b.r, 45);
    assert.equal(b.f.liegt, 0, 'Nach zwei Sekunden steht er wieder.');
    takte(b.r, 160);
    assert.equal(b.r.welt.kreatur.lage, 'drin');
  }
});

test('Das Alien sieht den Reiter an der Wand in seinem Licht, sonst nicht, und deckt ihn die Pflanze nicht', () => {
  const { r, f } = mitTier(1), alien = r.welt.alien.sitz;
  sitztAuf(r, f);
  stelle(r, f, { x: 34 - 0.6 - RITT.radius, y: 7, z: 19 }, { nx: -1, nz: 0 });
  r.schritt();
  assert.equal(r.sichtFuer(alien).menschen.length, 0);
  handUeber(r, { x: 28, z: 18 });
  r.schritt();
  const s = r.sichtFuer(alien);
  assert.equal(s.menschen[0]?.ritt?.lage, 'wand');
  assert.equal(s.kreatur?.reiter, f.id);
  Object.assign(r.welt.pflanze, { stufe: 'gewachsen', seit: 0 });
  stelle(r, f, { x: 1.7, y: 3.6, z: 34.3 });
  takte(r, 30);
  assert.ok(!f.verdeckt);
});

test('Ein Faustschlag daneben wirft ihn ab, auch von der Wand, und sie rennt davon', () => {
  const { r, f } = mitTier(1);
  sitztAuf(r, f);
  stelle(r, f, { x: 34 - 0.6 - RITT.radius, y: 5, z: 19 }, { nx: -1, nz: 0 });
  handUeber(r, { x: 30, z: 18 });
  r.welt.alien.schlagPause = r.welt.alien.griffPause = 0;
  assert.ok(schlage(r));
  takte(r, 12);
  assert.ok(f.ritt === null && f.zustand === 'geworfen' && r.welt.kreatur.reiter === null && r.welt.kreatur.lage === 'frei');
  assert.ok(r.welt.kreatur.flitzt);
});

test('Zwei Aliens: Hat das eine den Reiter, darf das andere sie fangen, und jedes hält nur eines', () => {
  const r = runde(4, 7, false, 2);
  while (r.welt.aliens.some((a) => a.pflicht)) r.schritt();
  raeumeAus(r);
  r.welt.pannen.length = 0;
  Object.assign(r.welt.kreatur, { ...HIER, y: 0, lage: 'wartet', seit: r.welt.zeit - 5, dauer: 0.01 });
  const [a, b] = r.welt.aliens as [typeof r.welt.alien, typeof r.welt.alien], weg = (x: typeof a): void => { Object.assign(x.hand, { x: 60, z: 40 }); x.handZiel = { x: 60, z: 40 }; };
  weg(a); weg(b);
  r.schritt();
  const f = r.welt.menschen[0]!;
  versetze(f, { x: HIER.x + 1.5, y: 0, z: HIER.z });
  sitztAuf(r, f);
  for (const [x, daneben] of [[a, 0.2], [b, 0.3]] as const) {
    const c = r.welt.kreatur;
    Object.assign(x.hand, { x: c.x - daneben, y: ALIEN.schweben, z: c.z });
    x.griffPause = 0;
    r.handeln(x.sitz, { art: 'greifen', x: c.x - daneben, z: c.z });
  }
  takte(r, 12);
  assert.ok([a, b].filter((x) => x.traegt).length === 1 && f.ritt === null);
  assert.ok(![a, b].some((x) => x.traegt && x.kreatur));
  takte(r, 60);
  assert.ok(r.welt.kreatur.reiter === null);
});

// ---------------------------------------------------------------- Hinaus

/** Hier steht oder hängt sie vor der Öffnung. */
const DAVOR: Readonly<Record<(typeof RITTAUSGAENGE)[number]['art'], readonly [Punkt3, { nx: number; nz: number } | undefined]>> = {
  fenster: [{ x: INNEN.x1 - RITT.radius, y: 6.5, z: AUSGAENGE.find((a) => a.art === 'fenster')!.a.z }, { nx: -1, nz: 0 }], torloch: [{ x: LOCH.x, y: 7, z: GARAGE.z0 + RITT.radius }, { nx: 0, nz: 1 }],
  mauerloch: [{ x: 14, y: 0, z: 1 }, undefined], oberlicht: [{ x: 61.9, y: 4.5, z: INNEN.z0 + RITT.radius }, { nx: 0, nz: 1 }],
};
function vorOeffnung(art: keyof typeof DAVOR): { r: Runde; f: Mensch; nr: number } {
  const { r, f } = mitTier(1);
  sitztAuf(r, f);
  stelle(r, f, ...DAVOR[art]);
  handUeber(r, { x: 25, z: 28 });
  r.schritt();
  return { r, f, nr: RITTAUSGAENGE.find((a) => a.art === art)!.nr };
}

/** Der Ausgang ist offen, wie nach Schlüsseln und Werkzeug; beim Rolltor ist das Loch da. */
function oeffne(r: Runde, art: keyof typeof DAVOR): void {
  if (art === 'torloch') r.welt.flieger.loch = r.welt.zeit;
  else Object.assign(r.welt.durchgaenge[RITTAUSGAENGE.find((a) => a.art === art)!.durchgang]!, { zustand: 'offen', entdeckt: true });
}
/** Hält mit dem Stick auf die Öffnung zu. */
const haeltDrauf = (r: Runde, f: Mensch, nr: number): boolean => { const { n } = RITTAUSGAENGE[nr]!; return lenke(r, f, -n.x, -n.z); };

test('Auf ihr kommt man durch keinen Ausgang, der noch zu ist: Aufmachen kann sie keinen', () => {
  for (const { art } of RITTAUSGAENGE) {
    const { r, f, nr } = vorOeffnung(art);
    for (let i = 0; i < 20; i++) { haeltDrauf(r, f, nr); r.schritt(); }
    assert.notEqual(f.ritt?.lage, 'hinaus', art);
    stelle(r, f, ...DAVOR[art]);
    tun(r, f);
    takte(r, 80);
    assert.equal(f.ort, 'haus', art);
    assert.equal(gemeldet(r, 'entkommen').length, 0);
  }
});

test('Durch jeden offenen Ausgang springt sie sofort mit einem hinaus; danach fliegt sie allein heim, und das Alien hört wieder alles', () => {
  for (const { art } of RITTAUSGAENGE) {
    const { r, f, nr } = vorOeffnung(art);
    oeffne(r, art);
    // Wer nur davor steht oder daran vorbeiläuft, bleibt im Haus.
    takte(r, 3);
    assert.equal(f.ort, 'haus', art);
    stelle(r, f, ...DAVOR[art]);
    haeltDrauf(r, f, nr);
    const seit = r.welt.zeit;
    for (let i = 0; f.ort === 'haus'; i++) { assert.ok(i < 80, art); r.schritt(); }
    assert.ok(r.welt.zeit - seit < 0.15, art);
    assert.equal(f.ort, 'frei');
    const e = gemeldet(r, 'entkommen')[0]!;
    assert.equal(e.tor, rittTor(nr));
    assert.equal(rittausgangVon(e.tor)?.art, art);
    assert.ok(r.welt.kreatur.lage === 'heim' && r.welt.kreatur.flattert && r.welt.kreatur.reiter === null);
    assert.ok(!r.sichtFuer(r.welt.alien.sitz).nurKreatur);
  }
  assert.equal(rittausgangVon(-1), null);
  assert.equal(rittausgangVon(1), null);
});

test('Was das Alien mit einer Waffe zugemacht hat, ist auch für Reiter zu; geht es wieder auf, sind sie gleich hindurch', () => {
  for (const art of ['fenster', 'mauerloch', 'oberlicht'] as const) {
    const { r, f, nr } = vorOeffnung(art), s = r.welt.durchgaenge[RITTAUSGAENGE[nr]!.durchgang]!;
    Object.assign(s, { zustand: 'verriegelt', geflickt: true, entdeckt: true });
    haeltDrauf(r, f, nr); r.schritt();
    assert.equal(f.ort, 'haus');
    s.zustand = 'offen';
    stelle(r, f, ...DAVOR[art]);
    haeltDrauf(r, f, nr); takte(r, 2);
    assert.equal(f.ort, 'frei', art);
  }
  const { r, f, nr } = vorOeffnung('torloch');
  Object.assign(r.welt.flieger, { loch: 1, gummi: 2 });
  haeltDrauf(r, f, nr);
  takte(r, 3);
  assert.equal(f.ort, 'haus');
});

test('Die Runde endet mitten beim Reiten: Er war noch im Haus, und nichts bleibt hängen', () => {
  const { r, f } = mitTier(1);
  sitztAuf(r, f);
  stelle(r, f, { x: 34 - 0.6 - RITT.radius, y: 5, z: 19 }, { nx: -1, nz: 0 });
  r.welt.zeit = 300 + 180 - 0.2;
  takte(r, 20);
  assert.ok(r.vorbei && r.welt.ergebnis?.sieger === 'alien');
  assert.equal(r.sichtFuer(f.sitz).menschen[0]?.zustand, 'reitet');
});

test('Allein findet sie aus Garage, Bad, Terrarienraum und von jedem Schrank zu ihren Wegen zurück', () => {
  for (const ort of [ortIn({ x: 63, y: 3.2, z: 57 }), ortIn({ x: 40, y: 0, z: 62 }), { x: 47, y: 0, z: 58 }, { x: 62, y: 0, z: 48.4 }, { x: 26, y: 0, z: 56 }, { x: 65, y: 5.5, z: 12 }, { x: 21, y: 9, z: 4 }, { x: 11, y: 3, z: 32 }, { x: 25, y: 0, z: 41 }]) {
    const { r, f } = mitTier(1), c = r.welt.kreatur;
    sitztAuf(r, f);
    assert.ok(raumBei(ort.x, ort.z));
    stelle(r, f, ort);
    r.schritt();
    assert.ok(tun(r, f), JSON.stringify(ort));
    let da = false;
    for (let i = 0; i < 400 && !da; i++) {
      r.schritt();
      assert.ok(!imKarton(c) && raumBei(c.x, c.z) !== null && c.y >= 0);
      da = KREATURNETZ.punkte.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 0.3) && c.y < 0.05;
    }
    assert.ok(da, `${JSON.stringify(ort)} → ${c.x.toFixed(1)} ${c.y.toFixed(1)} ${c.z.toFixed(1)}`);
    assert.ok(c.tempo <= KREATUR.rennt);
  }
});
