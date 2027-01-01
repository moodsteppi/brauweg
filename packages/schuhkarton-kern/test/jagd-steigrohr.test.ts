/** Das Steigrohr in der Garage, die beiden Bretter unter dem Dach und der harte Aufprall aus großer Höhe. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEST, STEIGWEG } from '../src/jagd/arena.js';
import { menschSchritt, neueLauffigur } from '../src/jagd/bewegung.js';
import { ausserReichweite } from '../src/jagd/fliegerlage.js';
import { BRETTER, DECKENRING, FLUGBRETT, KANONENPLATZ, STEIGBRETT, STEIGROHR } from '../src/jagd/fliegerplatz.js';
import { ortIn, winkelIn } from '../src/jagd/garagenplan.js';
import { inGarage } from '../src/jagd/grund.js';
import type { Eingabe } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { BRETT, DT, MENSCH, STURZ, WURF } from '../src/jagd/werte.js';
import { druecke, kaefigAuf, lenke } from './jagd-flieger-hilfe.js';
import { gemeldet, greife, handUeber, rundeMitAlien, schlage, takte } from './jagd-hilfe.js';

const nah = (a: number, b: number, um: number, was: string): void => assert.ok(Math.abs(a - b) <= um, `${was}: ${a} statt ${b}`);

test('Ins Steigrohr läuft man unten hinein und kommt nach ein paar Sekunden oben auf dem Brett heraus; oben geht es wieder hinunter', () => {
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!;
  handUeber(r, { x: 5, z: 5 });
  versetze(f, { ...STEIGROHR.unten, x: STEIGROHR.unten.x - 1.2 });
  const ab = r.welt.zeit;
  for (let i = 0; i < 200 && !(f.amBoden && f.y > 10); i++) { lenke(r, f, f.gang ? {} : { x: 1 }); r.schritt(); if (f.gang) assert.equal(ausserReichweite(f), true); }
  assert.ok(f.amBoden && f.y === STEIGBRETT.y, `${f.y}`);
  const dauer = r.welt.zeit - ab;
  assert.ok(dauer > 3.5 && dauer < 6.5, `${dauer} s`);
  assert.equal(gemeldet(r, 'durchgang').at(-1)!.durchgang, STEIGWEG.nr);
  lenke(r, f, {}); takte(r, 5);
  assert.equal(f.gang, null, 'wer nur dasteht, bleibt oben');
  for (let i = 0; i < 100 && !(f.amBoden && f.y < 1); i++) { lenke(r, f, f.gang ? {} : { x: 1 }); r.schritt(); }
  assert.deepEqual([f.y, f.liegt], [0, 0], 'gerutscht, nicht gefallen');
});

test('Im Steigrohr kann man umkehren, so oft man will, und steht nie plötzlich woanders', () => {
  let f = neueLauffigur({ ...STEIGROHR.unten });
  const geh = (e: Partial<Eingabe>, n: number): void => { for (let i = 0; i < n; i++) { const vor = f.y; f = menschSchritt(f, { x: 0, z: 0, springen: false, ...e }, DT, FEST).figur; assert.ok(Math.abs(f.y - vor) < 0.7, `Sprung von ${vor} auf ${f.y}`); } };
  geh({ x: 1 }, 2);
  assert.equal(f.gang?.nr, STEIGWEG.nr);
  geh({}, 40);
  const hoch = f.y;
  assert.ok(hoch > 2, String(hoch));
  geh({ springen: true }, 1); geh({}, 6);
  assert.ok(f.y < hoch - 0.5, 'es geht hinunter');
  geh({ springen: true }, 1); geh({}, 20);
  assert.ok(f.y > 1, 'und wieder hinauf');
  geh({}, 90);
  assert.ok(f.amBoden && f.y === STEIGBRETT.y);
});

test('Oben greift und schlägt einen das Alien nicht, aber es sieht einen', () => {
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!;
  versetze(f, { x: STEIGBRETT.x, y: STEIGBRETT.y, z: STEIGBRETT.z });
  handUeber(r, f);
  greife(r, f); takte(r, 40);
  assert.notEqual(f.zustand, 'zappelt');
  schlage(r); takte(r, 40);
  assert.deepEqual([f.liegt, f.y], [0, STEIGBRETT.y]);
  assert.ok(r.sichtFuer(r.welt.alien.sitz).menschen.some((m) => m.id === f.id));
});

test('Horchen findet einen auch dort oben: am Seil immer, auf dem Brett, sobald man sich rührt', () => {
  const horche = (vorher: (r: ReturnType<typeof kaefigAuf>['r'], f: ReturnType<typeof kaefigAuf>['f']) => void, jeTakt: (r: ReturnType<typeof kaefigAuf>['r'], f: ReturnType<typeof kaefigAuf>['f'], i: number) => void): number => {
    const { r, f } = kaefigAuf();
    vorher(r, f); takte(r, 20);
    r.welt.alien.horchPause = 0;
    assert.ok(r.handeln(r.welt.alien.sitz, { art: 'horchen' }));
    for (let i = 0; i < 90; i++) { jeTakt(r, f, i); r.schritt(); }
    return gemeldet(r, 'echo').filter((e) => e.mensch === f.id).length;
  };
  const oben = (_r: unknown, f: ReturnType<typeof kaefigAuf>['f']): void => versetze(f, { x: STEIGBRETT.x, y: STEIGBRETT.y, z: STEIGBRETT.z });
  assert.equal(horche(oben, () => undefined), 0, 'wer stillsitzt, den hört es nirgends');
  assert.equal(horche(oben, (r, f, i) => lenke(r, f, { z: i % 12 < 6 ? -1 : 1 })), 1, 'auf dem Brett');
  assert.equal(horche((r, f) => { r.welt.flieger.seil = 0; versetze(f, { x: DECKENRING.x, y: 0, z: DECKENRING.z }); druecke(r, f); }, () => undefined), 1, 'am Seil');
});

test('Vom kleinen Brett reicht kein Sprung zum Flugzeug und keiner ans Seil: auch nicht mit Anlauf, in keinem Winkel', () => {
  let weitester = 0;
  for (let i = -20; i <= 20; i++) for (const ab of [0, 0.05, 0.1, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45]) {
    const w = winkelIn(-Math.PI / 2) + (i * Math.PI) / 80;
    let f = neueLauffigur({ x: STEIGBRETT.x, y: STEIGBRETT.y, z: STEIGBRETT.z - STEIGBRETT.t / 2 + MENSCH.radius });
    for (let s = 0; s < 4; s += DT) {
      f = menschSchritt(f, { x: Math.sin(w), z: Math.cos(w), springen: s >= ab - 1e-6 && s < ab + 0.2 }, DT, FEST).figur;
      if (f.y > 0.5) weitester = Math.max(weitester, f.z - STEIGBRETT.z - STEIGBRETT.t / 2);
      if (f.amBoden && s > 1) break;
    }
    assert.ok(f.y < 6, `landet unten, nicht drüben: ${f.y}`);
  }
  assert.ok(weitester > 3, `er springt wirklich: ${weitester}`);
  for (const [was, z] of [['Brett', FLUGBRETT.z - FLUGBRETT.t / 2], ['Seil', DECKENRING.z - 1.1]] as const) {
    const luecke = z - STEIGBRETT.z - STEIGBRETT.t / 2;
    assert.ok(luecke > 1.8 * weitester, `${was}: ${luecke.toFixed(1)} m Luft, weitester Sprung ${weitester.toFixed(1)} m`);
  }
});

test('Durch das Loch in der Wand kommt zu Fuß niemand, auch nicht mit einem Sprung vom Brett', () => {
  for (let i = 0; i < 24; i++) {
    let f = neueLauffigur({ x: STEIGBRETT.x - 1, y: STEIGBRETT.y, z: STEIGBRETT.z });
    const w = winkelIn(Math.PI / 2) + (i / 23) * (Math.PI / 2);
    for (let s = 0; s < 3; s += DT) f = menschSchritt(f, { x: Math.sin(w), z: Math.cos(w), springen: s > 0.1 }, DT, FEST).figur;
    assert.ok(inGarage(f), `Richtung ${i}`);
  }
});

test('Wer aus großer Höhe springt, schlägt auf wie geschleudert, es kracht, und er tippt sich auf die Beine', () => {
  const { r, f } = kaefigAuf();
  versetze(f, { x: STEIGBRETT.x, y: STEIGBRETT.y, z: STEIGBRETT.z });
  for (let i = 0; i < 100 && !(f.amBoden && f.y < 6); i++) { lenke(r, f, { z: 1 }); r.schritt(); }
  const e = gemeldet(r, 'landung').at(-1)!;
  assert.ok(e.hoehe > STURZ.ab && e.wucht! > 10, JSON.stringify(e));
  r.schritt();
  assert.equal(f.zustand, 'geworfen');
  assert.equal(gemeldet(r, 'laerm').length, 1);
  const ab = r.welt.zeit;
  while (f.liegt > 0) { r.handeln(f.sitz, { art: 'zappeln', um: r.welt.zeit }); takte(r, 2); }
  nah(r.welt.zeit - ab, STURZ.schnellstens, 0.35, 'mit schnellem Drücken');
  assert.ok(STURZ.liegen < WURF.liegen, 'kürzer als nach dem Wurf');
});

test('Ohne zu tippen liegt er länger, und wer das Seil hoch oben loslässt, fällt genauso', () => {
  const { r, f } = kaefigAuf();
  r.welt.flieger.seil = r.welt.zeit;
  versetze(f, { x: DECKENRING.x, y: 0, z: DECKENRING.z });
  druecke(r, f);
  f.y = 9;
  lenke(r, f, { springen: true }); r.schritt(); lenke(r, f, {});
  for (let i = 0; i < 60 && !f.amBoden; i++) r.schritt();
  assert.ok(gemeldet(r, 'landung').at(-1)!.wucht! > 10);
  const ab = r.welt.zeit;
  while (f.liegt > 0) r.schritt();
  nah(r.welt.zeit - ab, STURZ.liegen, 0.15, 'ohne Drücken');
});

test('Vom Regal und von der Werkbank steht man unten einfach da', () => {
  for (const y of [3.2, 4.7, 6.5]) {
    const { r, f } = kaefigAuf();
    versetze(f, ortIn({ x: 56, y, z: 50 }));
    f.amBoden = false; f.absprungY = f.kanteBis = y;
    for (let i = 0; i < 100 && !f.amBoden; i++) { lenke(r, f, {}); r.schritt(); }
    assert.equal(f.liegt, 0);
    assert.equal(gemeldet(r, 'landung').at(-1)?.wucht, undefined);
  }
});

test('Wer oben sitzen bleibt, den kippt das Brett hinunter, und vorher knarrt es', () => {
  for (const b of BRETTER) {
    const { r, f } = kaefigAuf(), ab = r.welt.zeit;
    versetze(f, { x: b.x, y: b.y, z: b.z });
    while (gemeldet(r, 'knarrt').length === 0) { r.welt.uhr.rest = 200; r.schritt(); }
    nah(r.welt.zeit - ab, BRETT.geduld[b.nr]! - BRETT.knarrt, 0.2, `${b.name} knarrt`);
    assert.ok(f.amBoden && f.y === b.y);
    assert.notEqual(r.sichtFuer(f.sitz).flieger.bretter[b.nr]!.knarrt, null);
    while (gemeldet(r, 'kippt').length === 0) r.schritt();
    nah(r.welt.zeit - ab, BRETT.geduld[b.nr]!, 0.2, `${b.name} kippt`);
    for (let i = 0; i < 60 && !(f.amBoden && f.y < 6); i++) r.schritt();
    assert.ok(f.y < 6 && f.liegt > 1, `liegt unten: ${f.y} ${f.liegt}`);
    takte(r, Math.ceil(BRETT.schief / DT));
    assert.deepEqual(r.welt.flieger.bretter[b.nr], { knarrt: null, kippt: null }, 'danach ist es wieder gerade');
  }
});

test('Wer rechtzeitig geht, dem knarrt nichts hinterher', () => {
  const { r, f } = kaefigAuf(), b = BRETTER[1]!;
  versetze(f, { x: b.x, y: b.y, z: b.z });
  while (gemeldet(r, 'knarrt').length === 0) r.schritt();
  versetze(f, KANONENPLATZ);
  takte(r, 200);
  assert.equal(gemeldet(r, 'kippt').length, 0);
  assert.equal(r.welt.flieger.bretter[1]!.knarrt, null);
});
