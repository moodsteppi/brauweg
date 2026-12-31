/** Der große Farbeimer in der Garage: hinauf durch das Rohr, kippen, wen er trifft, der Klecks und die bunten Spuren, die Winde und die Computergegner. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FARBWEG, FEST, ROHRGAENGE, festmacher, flaecheUnter, istFrei } from '../src/jagd/arena.js';
import { menschSchritt, neueLauffigur } from '../src/jagd/bewegung.js';
import { EIMER, EIMERBRETT, EIMERFARBEN, EIMERKNALL, EIMERROHR, KIPPPLATZ, KLECKS, KNALLUM, LOSUM, WINDE, aufEimerbrett, eimerfarbe, eimerlage, inFarbe, klecksBei } from '../src/jagd/eimerplatz.js';
import { eimerPause } from '../src/jagd/eimer.js';
import { ausserReichweite } from '../src/jagd/fliegerlage.js';
import { inGarage } from '../src/jagd/grund.js';
import { ROHRLOECHER, imRohr } from '../src/jagd/rohre.js';
import type { Runde } from '../src/jagd/runde.js';
import { Runde as NeueRunde } from '../src/jagd/runde.js';
import type { EimerStand, Eingabe, Lauffigur, Mensch } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, FARBEIMER, STURZ } from '../src/jagd/werte.js';
import { druecke, lenke } from './jagd-flieger-hilfe.js';
import { gemeldet, greife, handUeber, rundeMitAlien, sitze, takte } from './jagd-hilfe.js';

const NR = ROHRLOECHER.findIndex((l) => l.x === EIMERROHR.x && l.nz === 1), HIER = ROHRGAENGE[NR]!;
const gangNr = (f: Lauffigur): number | null => f.gang?.nr ?? null;
/** Einer steht hinter dem Eimer, die Hand ist weit weg. */
function oben(menschen: 1 | 2 | 3 = 2): { r: Runde; f: Mensch; g: Mensch } {
  const r = rundeMitAlien(menschen), [f, g] = r.welt.menschen;
  handUeber(r, { x: 5, z: 5 });
  versetze(f!, KIPPPLATZ);
  lenke(r, f!, {});
  return { r, f: f!, g: g ?? f! };
}
/** Er drückt, und die Runde läuft, bis der Eimer unten ist. */
function kippe(r: Runde, f: Mensch): void {
  assert.equal(druecke(r, f), true, 'er lässt sich kippen');
  takte(r, Math.ceil(KNALLUM / DT) + 1);
  assert.equal(r.welt.eimer.lage, 'liegt');
}

// ---------------------------------------------------------------- Hinauf und hinunter

test('In der Garage zweigt das Rohr nach oben ab: hinein, einfach weiterlaufen, und man steht auf dem Brett', () => {
  assert.ok(inGarage(HIER.a), 'die Öffnung in der Garage');
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!, ab = r.welt.zeit;
  handUeber(r, { x: 5, z: 5 });
  versetze(f, { ...HIER.a, z: HIER.a.z + 0.6 });
  let zuvor = { x: f.x, y: f.y, z: f.z };
  for (let i = 0; i < 260 && !(aufEimerbrett(f) && !f.gang); i++) {
    lenke(r, f, f.gang?.nr === FARBWEG.nr ? {} : { z: -1 });
    r.schritt();
    // Im Haus geht es ohne Sprung hinauf; nur beim Wechsel aus der Ebene der Rohre zählt die Höhe anders.
    if (!imRohr(f.y) && !imRohr(zuvor.y)) assert.ok(Math.hypot(f.x - zuvor.x, f.y - zuvor.y, f.z - zuvor.z) < 0.6, `Sprung bei ${f.y}`);
    if (f.gang?.nr === FARBWEG.nr) assert.equal(ausserReichweite(f), true, 'im Rohr greift einen niemand');
    zuvor = { x: f.x, y: f.y, z: f.z };
  }
  takte(r, 2);
  assert.ok(aufEimerbrett(f) && f.amBoden && f.gang === null, `${f.x} ${f.y} ${f.z}`);
  const dauer = r.welt.zeit - ab;
  assert.ok(dauer < 6, `${dauer} s`);
  // Mittlere Höhe: rund vier bis fünf Meter.
  assert.ok(f.y > 4 && f.y < 5);
});

test('Das Rohr behält seinen Weg: Wer sich nach links oder rechts wendet, kommt an der Abzweigung vorbei', () => {
  for (const x of [-1, 1]) {
    let f: Lauffigur = neueLauffigur({ ...EIMERROHR.innen, x: EIMERROHR.x - 1.5 * x });
    for (let i = 0; i < 12; i++) f = menschSchritt(f, { x, z: 0, springen: false }, DT, FEST).figur;
    assert.ok(f.gang === null && imRohr(f.y) && (f.x - EIMERROHR.x) * x > 1, `${x}: ${f.x}`);
  }
  // Eben hereingekommen, hält man den Stick noch einen Augenblick nach vorn: Das allein schickt niemanden hinauf.
  let f: Lauffigur = neueLauffigur({ ...EIMERROHR.innen });
  const geh = (e: Partial<Eingabe>, n: number): void => { for (let i = 0; i < n; i++) f = menschSchritt(f, { x: 0, z: 0, springen: false, ...e }, DT, FEST).figur; };
  geh({ z: -1 }, 4); geh({ x: -1 }, 10);
  assert.ok(f.gang === null && f.x < EIMERROHR.x - 1.5);
});

test('Oben geht es unter der Haube wieder hinunter ins Rohr, und mittendrin kann man umkehren', () => {
  let f: Lauffigur = neueLauffigur({ ...EIMERROHR.oben });
  const geh = (e: Partial<Eingabe>, n: number): void => { for (let i = 0; i < n; i++) f = menschSchritt(f, { x: 0, z: 0, springen: false, ...e }, DT, FEST).figur; };
  geh({}, 10);
  assert.ok(!f.gang, 'wer nur dasteht, bleibt oben');
  geh({ x: -1 }, 2);
  assert.equal(gangNr(f), FARBWEG.nr);
  geh({}, 60);
  assert.ok(imRohr(f.y) && f.gang === null && Math.hypot(f.x - EIMERROHR.innen.x, f.z - EIMERROHR.innen.z) < 0.05, `${f.x} ${f.y} ${f.z}`);
  geh({ z: -1 }, Math.ceil(FARBEIMER.drang / DT) + 1);
  assert.equal(gangNr(f), FARBWEG.nr, 'wieder hinauf');
  geh({}, 30);
  geh({ springen: true }, 1); geh({}, 60);
  assert.ok(imRohr(f.y) && f.gang === null, 'umgekehrt');
});

test('Vom Brett springt man hinunter, ohne sich wehzutun, und unter dem Rohr läuft man wie bisher in die Öffnung', () => {
  assert.ok(EIMERBRETT.y < STURZ.ab);
  let f: Lauffigur = neueLauffigur({ ...KIPPPLATZ, x: EIMERBRETT.x - 0.4 });
  for (let i = 0; i < 60; i++) f = menschSchritt(f, { x: 0, z: 1, springen: false }, DT, FEST).figur;
  assert.deepEqual([f.y, f.liegt, f.amBoden], [0, 0, true]);
  for (const z of [47.6, 48, 48.6]) assert.ok(istFrei(EIMERROHR.x, 0, z, FEST), `unter dem Rohr bei z ${z}`);
  const haus = festmacher()(rundeMitAlien(1).welt);
  for (const [was, p] of [['Platz', KIPPPLATZ], ['Haube', EIMERROHR.oben]] as const) assert.ok(istFrei(p.x, p.y, p.z, haus) && flaecheUnter(p.x, p.z, p.y, haus)?.id === 'eimerbrett', was);
  assert.ok(!istFrei(EIMER.x, EIMERBRETT.y, EIMER.z, haus), 'der Eimer steht im Weg');
});

// ---------------------------------------------------------------- Kippen

test('Er kippt über die Kante, fällt und knallt auf; das Alien hört, woher es kam', () => {
  const { r, f } = oben();
  kippe(r, f);
  const knall = gemeldet(r, 'eimerKnallt').at(-1)!, kippt = gemeldet(r, 'eimerKippt').at(-1)!;
  assert.deepEqual([knall.x, knall.y, knall.z, knall.mensch, knall.hand, knall.menschen], [EIMERKNALL.x, 0, EIMERKNALL.z, f.id, false, []]);
  assert.ok(Math.abs(knall.um - kippt.um - KNALLUM) <= DT + 1e-9);
  assert.equal(gemeldet(r, 'laerm').filter((e) => e.um === knall.um).length, 1);
  assert.equal(f.zustand, 'sabotiert', 'er steht an der Kante und schaut ihm nach');
  assert.ok(aufEimerbrett(f) && f.z > EIMER.z);
  takte(r, Math.ceil(FARBEIMER.staunt / DT) + 1);
  assert.equal(f.zustand, 'steht', 'danach ist er wieder frei');
  assert.equal(druecke(r, f), false, 'ein zweites Mal geht es nicht gleich');
});

test('Wird er gepackt, ehe der Eimer über die Kante geht, war nichts', () => {
  const { r, f } = oben();
  assert.equal(druecke(r, f), true);
  takte(r, 3);
  f.zustand = 'steht';
  takte(r, 60);
  assert.deepEqual([r.welt.eimer.lage, gemeldet(r, 'eimerKnallt').length], ['steht', 0]);
  assert.equal(r.welt.eimer.mal, 0);
});

test('Ist der Eimer erst über die Kante, knallt er auch auf, wenn die Hand den holt, der ihn gekippt hat', () => {
  const { r, f } = oben();
  druecke(r, f);
  takte(r, Math.ceil(LOSUM / DT) + 2);
  f.zustand = 'steht';
  versetze(f, { x: 40, y: 0, z: 60 });
  takte(r, Math.ceil((KNALLUM - LOSUM) / DT));
  assert.equal(gemeldet(r, 'eimerKnallt').at(-1)!.mensch, f.id);
  assert.deepEqual([f.zustand, f.x], ['steht', 40], 'niemand zieht ihn wieder hinauf');
});

test('Trifft er die Hand, lässt sie ihren Fang los, tut kurz nichts, und ihr Alien hat Farbe am Rand der Augen', () => {
  const { r, f, g } = oben(), a = r.welt.alien;
  versetze(g, { x: 60, y: 0, z: 58 });
  handUeber(r, g); greife(r, g); takte(r, 30);
  assert.equal(a.traegt?.id, g.id);
  assert.equal(druecke(r, f), true);
  // Jetzt trägt sie ihn genau darunter vorbei.
  for (let i = 0; i < Math.ceil(KNALLUM / DT) + 1; i++) { handUeber(r, { x: EIMERKNALL.x + 0.8, z: EIMERKNALL.z + 0.8 }); r.schritt(); }
  assert.equal(gemeldet(r, 'eimerKnallt').at(-1)!.hand, true);
  takte(r, 2);
  assert.equal(a.traegt, null);
  assert.equal(gemeldet(r, 'entwischt').at(-1)!.mensch, g.id);
  assert.ok(a.griffPause > 1 && a.schlagPause > 1);
  versetze(g, { x: a.hand.x + 0.3, y: 0, z: a.hand.z });
  greife(r, g); takte(r, 20);
  assert.equal(a.traegt, null, 'benommen greift sie nicht');
  const eigen = r.sichtFuer(a.sitz).alien.eigen;
  assert.equal(eigen?.bekleckst?.farbe, eimerfarbe(0));
  assert.equal(r.sichtFuer(f.sitz).alien.eigen, undefined);
  versetze(g, { x: 60, y: 0, z: 58 });
  takte(r, Math.ceil(FARBEIMER.geblendet / DT));
  assert.equal(r.sichtFuer(a.sitz).alien.eigen?.bekleckst, undefined, 'nach gut zwei Sekunden ist es vorbei');
  assert.equal(a.griffPause, 0);
});

test('Trifft er einen Menschen, haut es den um, und er ist eine Weile bunt; wer weiter weg steht, bekommt nichts ab', () => {
  const { r, f, g } = oben(3), h = r.welt.menschen[2]!;
  versetze(g, { x: EIMERKNALL.x - 0.7, y: 0, z: EIMERKNALL.z + 0.9 });
  versetze(h, { x: EIMERKNALL.x, y: 0, z: EIMERKNALL.z + 4 });
  kippe(r, f);
  assert.deepEqual(gemeldet(r, 'eimerKnallt').at(-1)!.menschen, [g.id]);
  assert.ok(g.liegt > 0 && h.liegt === 0);
  const bunt = (): number | undefined => r.sichtFuer(f.sitz).menschen.find((m) => m.id === g.id)!.bunt;
  assert.equal(bunt(), eimerfarbe(0));
  assert.equal(r.sichtFuer(f.sitz).menschen.find((m) => m.id === h.id)!.bunt, undefined);
  takte(r, Math.ceil(FARBEIMER.bunt / DT) + 1);
  assert.equal(bunt(), undefined);
  assert.equal(g.liegt, 0);
});

// ---------------------------------------------------------------- Farbe auf dem Boden

test('Wer durch die Farbe läuft, hinterlässt bunte Tritte, die immer weniger werden; nach einer Weile ist sie trocken', () => {
  const { r, f, g } = oben();
  versetze(g, { x: KLECKS.x + 0.4, y: 0, z: KLECKS.z + 5 });
  kippe(r, f);
  const vorher = r.welt.spuren.length, laeuft = (z: number, n: number): void => { for (let i = 0; i < n; i++) { lenke(r, g, { z }); r.schritt(); } };
  laeuft(-1, 26);
  assert.ok(inFarbe(g, r.welt.eimer, r.welt.zeit) !== null, `${g.x} ${g.z}`);
  assert.equal(r.welt.spuren.slice(vorher).some((p) => p?.bunt), false, 'in der Farbe selbst sieht man keine');
  laeuft(1, 60);
  const bunte = r.sichtFuer(f.sitz).spuren.filter((p) => p?.bunt === eimerfarbe(0));
  assert.ok(bunte.length >= 4, `${bunte.length}`);
  assert.ok(g.farbtritte < FARBEIMER.tritte);
  assert.ok(klecksBei(r.welt.eimer, r.welt.zeit)!.frisch < 1);
  takte(r, Math.ceil(FARBEIMER.klecks / DT));
  assert.equal(inFarbe({ x: KLECKS.x, y: 0, z: KLECKS.z }, r.welt.eimer, r.welt.zeit), null);
});

test('In der Farbe rutscht man: Der Schwung geht erst nach einem Augenblick in die neue Richtung, und stehen bleibt man auch nicht sofort', () => {
  const weit = (glatt: boolean): number => {
    let f: Lauffigur = neueLauffigur({ x: 48, y: 0, z: 14 });
    const geh = (x: number, n: number): void => { for (let i = 0; i < n; i++) { if (glatt) f.glatt = FARBEIMER.glatt; f = menschSchritt(f, { x, z: 0, springen: false }, DT, FEST).figur; } };
    geh(1, 20);
    const ab = f.x;
    geh(0, 20);
    return f.x - ab;
  };
  assert.ok(weit(false) < 0.05, 'sonst steht man gleich');
  assert.ok(weit(true) > 0.5 && weit(true) < 2.5, `${weit(true)} m`);
});

// ---------------------------------------------------------------- Der nächste

test('Die Winde zieht einen neuen in der nächsten Farbe hinauf, und bis dahin weiß jeder, wie lange es noch dauert', () => {
  const { r, f } = oben(), farben = new Set<number>();
  for (let n = 0; n < EIMERFARBEN; n++) {
    versetze(f, KIPPPLATZ);
    farben.add(eimerlage(r.welt.eimer, r.welt.zeit).farbe);
    kippe(r, f);
    const { zeit } = r.welt, um = eimerPause(r.sichtFuer(f.sitz).eimer, zeit)!;
    assert.ok(um - zeit > FARBEIMER.pause - KNALLUM - 0.3 && um - zeit < FARBEIMER.pause);
    const lagen = new Set<string>();
    while (r.welt.eimer.lage !== 'steht') { r.schritt(); lagen.add(r.welt.eimer.lage); }
    assert.ok(Math.abs(r.welt.zeit - um) <= DT + 1e-6, `${r.welt.zeit} statt ${um}`);
    assert.deepEqual([...lagen], ['liegt', 'winde', 'steht']);
    assert.equal(eimerPause(r.sichtFuer(f.sitz).eimer, r.welt.zeit), null);
  }
  assert.equal(farben.size, EIMERFARBEN);
  assert.equal(gemeldet(r, 'eimerWinde').filter((e) => e.oben).length > 0, true);
});

test('Der Eimer bewegt sich ohne Sprung, bleibt über dem Boden und hängt nie über der Schiene', () => {
  const stand: EimerStand = { lage: 'kippt', seit: 10, mal: 1 };
  let vor = eimerlage(stand, 10);
  for (let t = 10; t < 10 + FARBEIMER.pause + 1; t += 1 / 120) {
    const e = eimerlage(stand, t), weg = Math.hypot(e.mitte.y - vor.mitte.y, e.mitte.z - vor.mitte.z);
    assert.ok(weg < 0.14, `springt ${weg.toFixed(2)} m bei ${(t - 10).toFixed(2)} s (${vor.phase} → ${e.phase})`);
    assert.ok(Math.abs(e.neigung - vor.neigung) < 0.12, `dreht sich ruckartig bei ${(t - 10).toFixed(2)} s`);
    const tief = e.mitte.y - (EIMER.h / 2) * Math.abs(Math.cos(e.neigung)) - EIMER.rand * Math.abs(Math.sin(e.neigung));
    assert.ok(tief > -0.02, `im Boden bei ${(t - 10).toFixed(2)} s: ${tief}`);
    assert.ok(e.haken.y < WINDE.y - 0.2, `Haken bei ${(t - 10).toFixed(2)} s: ${e.haken.y}`);
    // Neben der Brettkante hindurch, nicht durch das Brett.
    if (e.phase === 'winde' && Math.abs(e.mitte.y - EIMERBRETT.y) < EIMER.h / 2 && e.mitte.y - EIMER.h / 2 < EIMERBRETT.y) assert.ok(e.mitte.z - EIMER.rand > EIMERBRETT.vorn, `durch das Brett bei ${(t - 10).toFixed(2)} s`);
    vor = e;
  }
  assert.ok(eimerlage(stand, 10 + LOSUM - 0.01).mitte.z > EIMERBRETT.vorn);
});

// ---------------------------------------------------------------- Computergegner

test('Computergegner: Sucht die Hand in der Garage, geht einer hinauf, kippt ihn und hängt danach nirgends fest', () => {
  // Ob einer hinaufgeht, hängt daran, was sonst gerade zu tun ist: ungefähr in jeder zweiten Runde.
  let gekippt = 0;
  for (const startwert of [1, 3, 7, 8]) {
    const r = new NeueRunde({ startwert, sitze: sitze(3).map((v) => (v.rolle === 'mensch' ? { ...v, bot: true } : v)) });
    while (r.welt.alien.pflicht) r.schritt();
    for (const [i, f] of r.welt.menschen.entries()) versetze(f, { x: 48 + 3 * i, y: 0, z: 42 });
    const steht = new Map<number, { seit: number; bei: string }>();
    for (let i = 0; i < 100 / DT; i++) {
      // Sie streicht unten in der Garage hin und her und greift nie zu.
      const w = r.welt.zeit * 0.5;
      handUeber(r, { x: 51 + Math.sin(w) * 5, z: 54 + Math.cos(w * 0.7) * 3 });
      r.schritt();
      for (const f of r.welt.menschen) {
        const bei = aufEimerbrett(f) || f.gang?.nr === FARBWEG.nr ? 'oben' : 'unten', zuvor = steht.get(f.id);
        if (zuvor?.bei !== bei) steht.set(f.id, { seit: r.welt.zeit, bei });
        else assert.ok(bei === 'unten' || r.welt.zeit - zuvor.seit < 28, `Startwert ${startwert}: hängt oben fest`);
      }
    }
    gekippt += Math.min(1, r.welt.eimer.mal);
  }
  assert.ok(gekippt > 0, 'Niemand hat ihn gekippt.');
});
