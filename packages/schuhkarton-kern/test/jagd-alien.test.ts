import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { handSchritt } from '../src/jagd/alien-hand.js';
import { DINGE, DINGMASS, DURCHGAENGE, GLAESER, STARTPLAETZE, dingFlaeche, gangDauer, obersteFlaeche } from '../src/jagd/arena.js';
import { beginneGang } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, MENSCH, TAKT } from '../src/jagd/werte.js';
import { HAUS, gemeldet, raeumeAus, rundeMitAlien, takte } from './jagd-hilfe.js';

const ALIENSITZ = 0;
/** Freier Boden, weit weg von Gläsern und Möbeln, sobald die Dinge ausgeräumt sind. */
const FREI: Punkt3 = { x: 25.5, y: 0, z: 7 };
const in_ = (sekunden: number): number => Math.round(sekunden * TAKT);

/** Das Alien ist da, und kein Ding steht im Weg oder unter dem Finger. */
function runde(menschen: 1 | 2 | 3 = 2): Runde { const r = rundeMitAlien(menschen); raeumeAus(r); return r; }
function stelle(r: Runde, nr: number, ort: Punkt3): Mensch {
  const f = r.welt.menschen[nr]!;
  versetze(f, ort);
  return f;
}
/** Die Hand steht schon still über der Stelle. */
function handUeber(r: Runde, p: Punkt, greift = false): void {
  const a = r.welt.alien, f = obersteFlaeche(p.x, p.z, HAUS);
  a.hand = { x: p.x, y: (f?.y ?? 0) + ALIEN.schweben, z: p.z };
  r.handeln(ALIENSITZ, { art: 'hand', x: p.x, z: p.z, greift });
}
const hand = (r: Runde, p: Punkt, greift: boolean): boolean => r.handeln(ALIENSITZ, { art: 'hand', x: p.x, z: p.z, greift });
let folge = 0;
const laufe = (r: Runde, sitz: number, x: number, z: number): void => { r.handeln(sitz, { art: 'laufen', folge: ++folge, x, z, springen: false }); };
function besetzeGlas(r: Runde, nr: 0 | 1, mensch: number): void {
  const f = r.welt.menschen[mensch]!, g = r.welt.glaeser[nr]!;
  versetze(f, { x: g.x, y: 0, z: g.z });
  f.zustand = 'im_glas';
  f.imGlas = nr;
  f.imGlasSeit = r.welt.zeit;
  g.insassen.push(f.id);
}

describe('Die Hand folgt', () => {
  it('wird nie schneller als erlaubt und kommt genau an, ohne darüber hinauszuschwingen', () => {
    let s = { ort: { x: 0, z: 0 }, v: { x: 0, z: 0 } };
    const ziel = { x: 9, z: 4 }, laenge = Math.hypot(9, 4);
    let weitest = 0, schnellst = 0;
    for (let i = 0; i < 40; i++) {
      const n = handSchritt(s.ort, s.v, ziel, DT);
      schnellst = Math.max(schnellst, Math.hypot(n.ort.x - s.ort.x, n.ort.z - s.ort.z) / DT);
      weitest = Math.max(weitest, Math.hypot(n.ort.x, n.ort.z));
      s = n;
    }
    assert.ok(schnellst <= ALIEN.handTempo + 1e-6 && schnellst > ALIEN.handTempo * 0.95, `${schnellst}`);
    assert.ok(weitest <= laenge + 1e-3, `${weitest}`);
    assert.deepEqual(s, { ort: ziel, v: { x: 0, z: 0 } });
  });

  it('schwebt über der obersten Fläche und kommt auf dem Weg keiner zu nah', () => {
    let ab: Punkt = FREI;
    // Über Tische, Gläser und die Wände des Schuhkartons, auf den Schreibtisch und zurück.
    for (const ziel of [{ x: 16.2, z: 12.4 }, { x: 9, z: 23 }, { x: 0.9, z: 24.4 }, { x: 0.3, z: 20 }, { x: -6, z: 15 }, { x: 32, z: 0.7 }, { x: 47.2, z: 19 }, { x: 38.8, z: 24.6 }, FREI]) {
      const r = rundeMitAlien();
      handUeber(r, ab);
      hand(r, ziel, false);
      ab = ziel;
      for (let i = 0; i < 140; i++) {
        const vorher = r.welt.alien.hand;
        r.schritt();
        const h = r.welt.alien.hand, f = obersteFlaeche(h.x, h.z, HAUS);
        assert.ok(h.y >= (f?.y ?? 0) + ALIEN.luft - 1e-6, `zu tief bei ${h.x} ${h.y} ${h.z}`);
        assert.ok(Math.hypot(h.x - vorher.x, h.z - vorher.z) <= ALIEN.handTempo * DT + 1e-6);
        assert.ok(Math.abs(h.y - vorher.y) <= ALIEN.handTempo * DT + 1e-6, 'springt in der Höhe');
      }
      const h = r.welt.alien.hand, f = obersteFlaeche(ziel.x, ziel.z, HAUS);
      assert.ok(Math.hypot(h.x - ziel.x, h.z - ziel.z) < 1e-6, `nicht angekommen: ${h.x} ${h.z}`);
      assert.ok(Math.abs(h.y - (f?.y ?? 0) - ALIEN.schweben) < 1e-6, `Höhe ${h.y}`);
    }
  });
});

describe('Greifen', () => {
  it('wer stehen bleibt, wird nach genau 0,4 s gepackt', () => {
    const r = runde(), f = stelle(r, 0, FREI);
    handUeber(r, FREI, true);
    r.schritt();
    const [anlauf] = gemeldet(r, 'griffAnlauf');
    assert.ok(anlauf && r.welt.alien.anlauf);
    takte(r, in_(ALIEN.anlauf) - 1);
    assert.equal(r.welt.alien.traegt, null);
    r.schritt();
    assert.deepEqual(r.welt.alien.traegt, { id: f.id, seit: r.welt.zeit });
    assert.equal(f.zustand, 'zappelt');
    const [gegriffen] = gemeldet(r, 'gegriffen');
    assert.ok(Math.abs(gegriffen!.um - anlauf.um - 0.4) < 1e-6);
  });

  it('wer beim Anlauf quer losrennt, entkommt, in jede Richtung', () => {
    for (const [x, z] of [[1, 0], [-1, 0], [0.7, 0.7], [-0.7, -0.7]] as const) {
      const r = runde();
      const f = stelle(r, 0, FREI);
      handUeber(r, FREI, true);
      r.schritt();
      for (let i = 0; i < in_(ALIEN.anlauf) + 1; i++) { laufe(r, 1, x, z); r.schritt(); }
      assert.equal(r.welt.alien.traegt, null, `gepackt bei ${x} ${z}`);
      assert.equal(gemeldet(r, 'fehlgriff').length, 1);
      assert.equal(f.zustand, 'laeuft');
    }
  });

  it('wer erst 0,1 s vor dem Zupacken losläuft, entkommt nicht', () => {
    const r = runde();
    stelle(r, 0, FREI);
    handUeber(r, FREI, true);
    r.schritt();
    takte(r, in_(ALIEN.anlauf) - 2);
    for (let i = 0; i < 2; i++) { laufe(r, 1, 1, 0); r.schritt(); }
    assert.equal(r.welt.alien.traegt?.id, 0);
  });

  it('reicht 0,7 m weit, Mitte zu Mitte', () => {
    for (const [abstand, gepackt] of [[0.65, true], [0.75, false]] as const) {
      const r = runde(), f = stelle(r, 0, FREI);
      handUeber(r, FREI, true);
      r.schritt();
      // Erst im Anlauf beiseite: Vorher zöge das Zielen die Hand zur Figur.
      versetze(f, { ...FREI, x: FREI.x + abstand });
      takte(r, in_(ALIEN.anlauf));
      assert.equal(r.welt.alien.traegt !== null, gepackt, `${abstand}`);
    }
  });

  it('Loslassen im Anlauf bricht ab und kostet nichts als die angefangene Zeit', () => {
    const r = runde();
    stelle(r, 0, FREI);
    handUeber(r, FREI, true);
    takte(r, 3);
    hand(r, FREI, false);
    takte(r, 20);
    assert.equal(r.welt.alien.anlauf, null);
    assert.equal(gemeldet(r, 'gegriffen').length + gemeldet(r, 'fehlgriff').length, 0);
  });

  it('ein Fehlgriff kostet 1,2 s und wird gemeldet; ein gehaltener Finger greift nicht von selbst nach', () => {
    const r = runde();
    handUeber(r, FREI, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(gemeldet(r, 'fehlgriff').length, 1);
    assert.ok(Math.abs(r.welt.alien.fehlgriffBis - r.welt.zeit - 1.2) < 1e-6);
    takte(r, 60);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 1, 'greift von selbst weiter');
  });

  it('entwischt ihr jemand, packt sie frühestens nach 1,2 s Pause und einem neuen Anlauf wieder zu', () => {
    for (const grund of ['losgelassen', 'gezappelt'] as const) {
      const r = runde(1), f = stelle(r, 0, FREI);
      handUeber(r, f, true);
      while (!r.welt.alien.traegt) r.schritt();
      if (grund === 'losgelassen') { takte(r, 5); hand(r, FREI, false); }
      while (r.welt.alien.traegt) r.schritt();
      assert.deepEqual(gemeldet(r, 'entwischt').map((e) => e.grund), [grund]);
      const um = r.welt.zeit;
      // Der Finger tippt, so schnell es geht, immer auf den, der eben entwischt ist und stehen bleibt.
      for (let i = 0; i < 80 && !r.welt.alien.traegt; i++) { hand(r, f, r.welt.alien.anlauf !== null || i % 2 === 1); r.schritt(); }
      assert.ok(r.welt.alien.traegt, grund);
      const [, zweiter] = gemeldet(r, 'griffAnlauf');
      assert.ok(zweiter!.um - um >= ALIEN.entwischtPause - 1e-6 && zweiter!.um - um <= ALIEN.entwischtPause + 3 * DT, `${grund}: Anlauf nach ${zweiter!.um - um}`);
    }
  });

  it('die Pause hält auch, wenn jemand hektisch drückt', () => {
    const r = runde();
    handUeber(r, FREI);
    for (let i = 0; i < 400; i++) { hand(r, FREI, i % 2 === 0); r.schritt(); }
    assert.equal(gemeldet(r, 'fehlgriff').length, 0, 'jeder Druck war zu kurz für einen Griff');
    const kurz = gemeldet(r, 'griffAnlauf').map((e) => e.um);
    kurz.slice(1).forEach((um, i) => assert.ok(um - kurz[i]! >= ALIEN.anlauf - 1e-6, `Anlauf nach ${um - kurz[i]!} s`));

    const r2 = runde();
    handUeber(r2, FREI);
    // Lang genug gedrückt für einen Griff, sofort wieder.
    for (let i = 0; i < 400; i++) { hand(r2, FREI, i % 12 !== 0); r2.schritt(); }
    const daneben = gemeldet(r2, 'fehlgriff').map((e) => e.um);
    assert.ok(daneben.length >= 5, `${daneben.length}`);
    const anlaeufe = gemeldet(r2, 'griffAnlauf').map((e) => e.um);
    for (const um of daneben) assert.ok(!anlaeufe.some((a) => a > um && a < um + ALIEN.fehlgriffPause - 1e-6), 'Anlauf in der Pause');
  });

  it('auf dem Weg zum Ziel greift sie nicht', () => {
    const r = runde();
    stelle(r, 0, FREI);
    handUeber(r, { x: FREI.x, z: 1 }, false);
    hand(r, { x: FREI.x, z: 13 }, true);
    takte(r, 12);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 0);
  });

  it('folgt der Finger einem Rennenden, beginnt der Griff trotzdem, auch wenn das Gerät nur jeden dritten Takt sendet', () => {
    for (const alle of [1, 3]) {
      const r = runde();
      handUeber(r, { x: FREI.x, z: 5 }, false);
      for (let i = 0; i < 20; i++) { if (i % alle === 0) hand(r, { x: FREI.x, z: 5 + i * MENSCH.tempo * DT }, i >= 10); r.schritt(); }
      assert.equal(gemeldet(r, 'griffAnlauf').length, 1, `alle ${alle} Takte`);
    }
  });

  it('am besetzten Glas dauert der Anlauf 0,9 s, am leeren nicht', () => {
    for (const besetzt of [true, false]) {
      const r = runde(3), nah = { x: GLAESER[0]!.x + 1.2, y: 0, z: GLAESER[0]!.z };
      if (besetzt) besetzeGlas(r, 0, 1);
      handUeber(r, nah, true);
      r.schritt();
      assert.equal(r.welt.alien.anlauf!.dauer, besetzt ? 0.9 : 0.4);
    }
    const weit = runde(3);
    besetzeGlas(weit, 0, 1);
    handUeber(weit, { x: GLAESER[0]!.x + 3.2, z: GLAESER[0]!.z }, true);
    weit.schritt();
    assert.equal(weit.welt.alien.anlauf!.dauer, 0.4, '3,2 m entfernt');
  });

  it('frisch befreit ist man 2 s unangreifbar', () => {
    const r = runde(), f = stelle(r, 0, FREI);
    f.unangreifbarBis = r.welt.zeit + MENSCH.unangreifbar;
    handUeber(r, FREI, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(gemeldet(r, 'fehlgriff').length, 1);
    takte(r, in_(MENSCH.unangreifbar));
    hand(r, FREI, false); r.schritt();
    hand(r, FREI, true); takte(r, 2 + in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt?.id, 0);
  });

  it('auf dem Schreibtisch neben dem Haus wird nicht gegriffen', () => {
    const r = runde();
    handUeber(r, { x: 24, z: 33 }, true);
    takte(r, 30);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 0);
  });
});

const TISCH = DINGE.find((d) => d.art === 'tisch')!, PLATTE = dingFlaeche(TISCH.nr, TISCH);

describe('Verstecke', () => {
  /** Jemand hockt hier schon so lange, dass ihn nichts mehr verrät. */
  function verstecke(r: Runde, nr: number, ort: Punkt): Mensch {
    const f = stelle(r, nr, { x: ort.x, y: 0, z: ort.z });
    takte(r, in_(MENSCH.untertauchen) + 1);
    assert.ok(f.verdeckt);
    return f;
  }

  it('wer darin oder darunter sitzt, ist sicher: Der Griff gilt dem Ding. Wer obendrauf steht, ist es nicht', () => {
    for (const d of DINGE) {
      const r = rundeMitAlien(), f = verstecke(r, 0, d);
      handUeber(r, d, true);
      takte(r, 1 + in_(ALIEN.anlauf));
      assert.deepEqual([r.welt.alien.traegt, r.welt.dinge[d.nr]!.lage === 'steht'], [null, false], `${d.nr} ${d.art}`);
      assert.equal(gemeldet(r, 'fehlgriff').length, 0);
      if (!DINGMASS[d.art].beine) continue;
      const q = rundeMitAlien(), oben = stelle(q, 0, { x: d.x, y: DINGMASS[d.art].h, z: d.z });
      handUeber(q, d, true);
      takte(q, 1 + in_(ALIEN.anlauf));
      assert.deepEqual([q.welt.alien.traegt?.id, q.welt.dinge[d.nr]!.lage], [oben.id, 'steht'], `auf ${d.nr} ${d.art}`);
      assert.equal(f.id, oben.id);
    }
  });

  it('steht einer auf dem Tisch und einer darunter, bekommt sie den oberen', () => {
    const r = rundeMitAlien();
    verstecke(r, 1, TISCH);
    const oben = stelle(r, 0, { x: TISCH.x, y: PLATTE.y, z: TISCH.z });
    handUeber(r, oben, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.deepEqual(r.welt.alien.traegt, { id: oben.id, seit: r.welt.zeit });
  });

  it('neben der Kante hindurch bekommt sie niemanden, der darunter sitzt', () => {
    const kante = TISCH.z + PLATTE.t / 2, r = rundeMitAlien();
    verstecke(r, 0, { x: TISCH.x, z: kante - 0.2 });
    // Weiter weg, als der Tisch noch als gemeint gilt, aber in Griffweite.
    handUeber(r, { x: TISCH.x, z: kante + 0.4 }, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt, null);
    assert.equal(gemeldet(r, 'fehlgriff').length, 1);
  });

  it('der Schuhkarton schützt vor nichts: Er ist oben offen', () => {
    const r = runde(), f = stelle(r, 0, STARTPLAETZE[0]!);
    handUeber(r, f, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt?.id, f.id);
  });

  it('im Gitter ist man noch zu packen, unter dem Boden nicht mehr', () => {
    const gitter = DURCHGAENGE.find((d) => d.art === 'gitter')!, brett = DURCHGAENGE[1]!;
    for (const [weg, takteVorher, gepackt] of [[gitter, 2, true], [brett, in_(gangDauer(brett) * 0.3), false]] as const) {
      const r = runde(), f = stelle(r, 0, weg.a);
      beginneGang(f, weg.nr, false);
      takte(r, takteVorher);
      assert.ok(f.gang && f.verdeckt === !gepackt);
      handUeber(r, f, true);
      r.welt.alien.anlauf = { x: f.x, y: 0, z: f.z, seit: -1, dauer: ALIEN.anlauf, ding: null };
      r.schritt();
      assert.equal(r.welt.alien.traegt?.id ?? null, gepackt ? f.id : null, weg.art);
      assert.equal(f.gang === null, gepackt);
    }
  });

  it('ein Griff im Verborgenen verrät niemanden: Er geht genau dorthin, wohin er auch ohne ihn ginge', () => {
    const rand = TISCH.x - PLATTE.b / 2, anlauf = (hockt: boolean, x: number): object => {
      const r = rundeMitAlien(1);
      // Knapp unter der Platte, näher an der Hand als alles andere.
      if (hockt) verstecke(r, 0, { x: rand + 0.3, z: TISCH.z }); else takte(r, in_(MENSCH.untertauchen) + 1);
      handUeber(r, { x, z: TISCH.z }, true);
      r.schritt();
      return { ...r.welt.alien.anlauf! };
    };
    // Einmal neben dem Tisch auf den Boden, einmal auf den Tisch.
    for (const x of [rand - 0.4, rand - 0.1]) assert.deepEqual(anlauf(true, x), anlauf(false, x));
    assert.equal((anlauf(true, rand - 0.1) as { ding: number }).ding, TISCH.nr);
  });
});
