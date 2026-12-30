import assert from 'node:assert/strict';
import test from 'node:test';

import { ABLAGEN, ankunft, BODEN, DURCHGAENGE, FEST, gangDauer, gangOrt, istFrei, KAESTEN, STREICHE } from '../src/jagd/arena.js';
import { beginneGang, menschSchritt, neueLauffigur } from '../src/jagd/bewegung.js';
import { aufKrach, KRACHMACHER } from '../src/jagd/krach.js';
import { vorDurchgang } from '../src/jagd/tun.js';
import { lochBei, LOECHER, TIEFE, untenDrin } from '../src/jagd/tunnel.js';
import type { Lauffigur, Punkt } from '../src/jagd/typen.js';
import { DURCHGANG, KASTEN, MENSCH, STREICH, TAKT } from '../src/jagd/werte.js';
import { versetze } from '../src/jagd/welt.js';
import { gemeldet, runde, takte } from './jagd-hilfe.js';

const { loch: L } = DURCHGANG, DT = 1 / TAKT, RUND = Array.from({ length: 16 }, (_, i) => ({ x: Math.sin((i * Math.PI) / 8), z: Math.cos((i * Math.PI) / 8) }));
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z), steh = { x: 0, z: 0, springen: false };
const BRETTER = DURCHGAENGE.filter((d) => d.art === 'brett');

test('ein Loch hat keinen Boden: Wer darauf zuläuft, läuft am Rand vorbei, kommt drüben an und verliert dabei kaum Zeit', () => {
  const l = LOECHER[2]!;
  for (const r of RUND) for (const quer of [0, 0.05, -0.4, 0.7]) {
    const start = { x: l.x - r.x * 2 + r.z * quer, y: 0, z: l.z - r.z * 2 - r.x * quer };
    let f: Lauffigur = neueLauffigur(start), takte = 0;
    const hin = { x: l.x + r.x * 2, z: l.z + r.z * 2 };
    for (; weit(f, hin) > 0.3 && takte < 60; takte++) {
      const d = weit(f, hin);
      f = menschSchritt(f, { x: (hin.x - f.x) / d, z: (hin.z - f.z) / d, springen: false }, DT, [BODEN]).figur;
      assert.ok(weit(f, l) >= L.rand - 0.03, `steht ${weit(f, l).toFixed(2)} m neben der Mitte`);
    }
    assert.ok(takte * DT < (4 / MENSCH.tempo) * 1.5, `${takte} Takte`);
  }
});

test('umgeworfen rutscht man nicht über dem Loch herum, sondern zum Rand hinaus, ohne Sprung', () => {
  for (const l of LOECHER) for (const r of [{ x: 0, z: 0 }, ...RUND.map((p) => ({ x: p.x * 0.4, z: p.z * 0.4 }))]) {
    let f: Lauffigur = { ...neueLauffigur({ x: l.x + r.x, y: 0, z: l.z + r.z }), liegt: 1 };
    for (let i = 0; i < 12; i++) { const vor = f; f = menschSchritt(f, steh, DT, FEST).figur; assert.ok(weit(vor, f) < 0.2); }
    assert.ok(f.amBoden && weit(f, l) >= L.rand - 0.1, `${l.x} ${l.z}: ${weit(f, l).toFixed(2)}`);
  }
});

test('hinein geht es mit einem Satz über den Rand, heraus landet man daneben, auf festem Boden und nicht im Krach', () => {
  for (const d of BRETTER) {
    const daneben = ankunft(d, true);
    assert.ok(Math.abs(weit(daneben, d.a) - L.daneben) < 1e-9 && istFrei(daneben.x, 0, daneben.z, FEST), `Loch ${d.nr}`);
    for (const k of KRACHMACHER) assert.ok(!aufKrach(k, daneben.x, daneben.z, MENSCH.radius), `Loch ${d.nr}`);
    for (const [rueck, von] of [[false, daneben], [true, { ...d.b, x: d.b.x + 0.6 }]] as const) {
      const f = neueLauffigur(von); beginneGang(f, d.nr, rueck);
      const bahn = Array.from({ length: 121 }, (_, i) => gangOrt({ ...f.gang!, rest: gangDauer(d) * (1 - i / 120) }));
      // Durch den Boden geht es nur im Loch.
      for (const [i, p] of bahn.entries()) if (i > 0 && (p.y < 0) !== (bahn[i - 1]!.y < 0)) assert.ok(weit(p, d.a) < 0.55, `Loch ${d.nr}: ${weit(p, d.a).toFixed(2)} m neben der Mitte durch den Boden`);
      const oben = Math.max(...bahn.map((p) => p.y));
      assert.ok(oben > L.satz * 0.9 && oben < L.satz + 0.01);
      let g = f; for (let i = 0; g.gang && i < 40; i++) g = menschSchritt(g, steh, DT, FEST).figur;
      assert.deepEqual([g.x, g.y, g.z], rueck ? [daneben.x, 0, daneben.z] : [d.b.x, -TIEFE, d.b.z]);
      assert.equal(lochBei(g.x, g.z) !== null, !rueck);
    }
  }
});

test('ringsum am Rand reicht der Druck zum Hineinspringen, und niemand greift dabei aus Versehen nach etwas anderem', () => {
  for (const d of BRETTER) {
    for (const r of RUND) assert.deepEqual(vorDurchgang({ x: d.a.x + r.x * L.rand, y: 0, z: d.a.z + r.z * L.rand, amBoden: true }), { nr: d.nr, rueck: false });
    for (const k of KAESTEN) if (k.y < 1) assert.ok(weit(k, d.a) > L.rand + KASTEN.reichweite, `Loch ${d.nr}: Kästchen ${k.nr}`);
    for (const s of STREICHE) assert.ok(weit(s, d.a) > L.rand + STREICH.reichweite, `Loch ${d.nr}: Streich ${s.nr}`);
    for (const a of ABLAGEN) if (a.y < 1) assert.ok(weit(a, d.a) > L.rand, `Loch ${d.nr}: Ablage`);
  }
});

test('wer im Sprung darüber herunterkommt, fällt ohne Halt hindurch bis in den Tunnel; wer umgeworfen ist, bleibt oben', () => {
  const l = LOECHER[1]!;
  for (const [hoch, dx] of [[0.3, 0], [1, 0.4], [3, 0.6], [5.5, -0.3]] as const) {
    let f: Lauffigur = { ...neueLauffigur({ x: l.x + dx, y: hoch, z: l.z }), amBoden: false };
    const arten: string[] = [];
    for (let i = 0; i < 60 && !f.amBoden; i++) {
      const s = menschSchritt(f, steh, DT, FEST), vor = f.y;
      f = s.figur; arten.push(...s.vorfaelle.map((v) => v.art));
      assert.ok(f.y < vor || f.amBoden, `aus ${hoch} m: hält bei ${f.y} inne`);
    }
    assert.deepEqual([f.x, f.y, f.z], [l.x, -TIEFE, l.z]);
    assert.deepEqual(arten, ['hinein', 'durch']);
  }
  let liegt: Lauffigur = { ...neueLauffigur({ x: l.x, y: 1, z: l.z }), amBoden: false, liegt: 2 };
  for (let i = 0; i < 40; i++) liegt = menschSchritt(liegt, steh, DT, FEST).figur;
  assert.ok(liegt.amBoden && liegt.y === 0 && weit(liegt, l) >= L.rand - 0.1);
});

test('auch in der Runde: Der Sprung in ein Loch wird gemeldet wie jeder Durchgang', () => {
  const r = runde(1), f = r.welt.menschen[0]!, l = LOECHER[1]!;
  versetze(f, { x: l.x - 1.6, y: 0, z: l.z });
  for (let i = 0; i < 40 && f.y > -1; i++) { r.handeln(1, { art: 'laufen', x: 0.5, z: 0, springen: i === 0 }); r.schritt(); }
  takte(r, 10);
  assert.ok(untenDrin(f.y) && f.verdeckt);
  assert.deepEqual(gemeldet(r, 'durchgang').map((e) => [e.durchgang, e.rueck]), [[1, false]]);
});
