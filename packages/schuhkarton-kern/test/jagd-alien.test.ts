import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { handSchritt } from '../src/jagd/alien-hand.js';
import { DURCHGAENGE, MOEBEL, obersteFlaeche } from '../src/jagd/arena.js';
import { beginneGang } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Ereignis, Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, DURCHGANG, KLOPFEN, MENSCH, SPIELE, TAKT, WEG } from '../src/jagd/werte.js';
import { runde, takte } from './jagd-hilfe.js';

const ALIENSITZ = 0;
/** Freier Boden im Flur, weit weg von Gläsern und Möbeln. */
const FREI: Punkt3 = { x: 14.5, y: 0, z: 6 };
const in_ = (sekunden: number): number => Math.round(sekunden * TAKT);

/** Aus dem Kern statt aus einer Sicht: Eine Sicht verschweigt, was dieser Sitz nicht wissen darf. */
const gemeldet = (r: Runde, art: Ereignis['art']): Ereignis[] =>
  (r as unknown as { gemerkt: { ereignis: Ereignis }[] }).gemerkt.map((g) => g.ereignis).filter((e) => e.art === art);

function stelle(r: Runde, nr: number, ort: Punkt3): Mensch {
  const f = r.welt.menschen[nr]!;
  versetze(f, ort);
  return f;
}
/** Die Hand steht schon still über der Stelle. */
function handUeber(r: Runde, p: Punkt, greift = false): void {
  const a = r.welt.alien, f = obersteFlaeche(p.x, p.z);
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
    // Über Wände und Möbel in jeden Raum, auf den Schreibtisch und zurück.
    for (const ziel of [{ x: 12, z: 6 }, { x: 8.2, z: 5 }, { x: 6.6, z: 13.2 }, { x: 0.3, z: 11 }, { x: -6, z: 15 }, { x: 23.4, z: 0.7 }, { x: 29, z: 13.8 }, FREI]) {
      const r = runde();
      handUeber(r, ab);
      hand(r, ziel, false);
      ab = ziel;
      for (let i = 0; i < 100; i++) {
        const vorher = r.welt.alien.hand;
        r.schritt();
        const h = r.welt.alien.hand, f = obersteFlaeche(h.x, h.z);
        assert.ok(h.y >= (f?.y ?? 0) + ALIEN.luft - 1e-6, `zu tief bei ${h.x} ${h.y} ${h.z}`);
        assert.ok(Math.hypot(h.x - vorher.x, h.z - vorher.z) <= ALIEN.handTempo * DT + 1e-6);
        assert.ok(Math.abs(h.y - vorher.y) <= ALIEN.handTempo * DT + 1e-6, 'springt in der Höhe');
      }
      const h = r.welt.alien.hand, f = obersteFlaeche(ziel.x, ziel.z);
      assert.ok(Math.hypot(h.x - ziel.x, h.z - ziel.z) < 1e-6, `nicht angekommen: ${h.x} ${h.z}`);
      assert.ok(Math.abs(h.y - (f?.y ?? 0) - ALIEN.schweben) < 1e-6, `Höhe ${h.y}`);
    }
  });
});

describe('Greifen', () => {
  it('wer stehen bleibt, wird nach genau 0,45 s gepackt', () => {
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
    assert.ok(Math.abs(gegriffen!.um - anlauf.um - 0.45) < 1e-6);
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

  it('reicht 0,55 m weit, Mitte zu Mitte', () => {
    for (const [abstand, gepackt] of [[0.5, true], [0.6, false]] as const) {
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
      assert.deepEqual(gemeldet(r, 'entwischt').map((e) => e.art === 'entwischt' && e.grund), [grund]);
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
    handUeber(r, { x: 14.5, z: 2 }, false);
    hand(r, { x: 14.5, z: 14 }, true);
    takte(r, 12);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 0);
  });

  it('folgt der Finger einem Rennenden, beginnt der Griff trotzdem, auch wenn das Gerät nur jeden dritten Takt sendet', () => {
    for (const alle of [1, 3]) {
      const r = runde();
      handUeber(r, { x: 14.5, z: 5 }, false);
      for (let i = 0; i < 20; i++) { if (i % alle === 0) hand(r, { x: 14.5, z: 5 + i * MENSCH.tempo * DT }, i >= 10); r.schritt(); }
      assert.equal(gemeldet(r, 'griffAnlauf').length, 1, `alle ${alle} Takte`);
    }
  });

  it('am besetzten Glas dauert der Anlauf 0,9 s, am leeren nicht', () => {
    for (const besetzt of [true, false]) {
      const r = runde(3), nah = { x: 4.4, y: 0, z: 11.6 };
      if (besetzt) besetzeGlas(r, 0, 1);
      handUeber(r, nah, true);
      r.schritt();
      assert.equal(r.welt.alien.anlauf!.dauer, besetzt ? 0.9 : 0.45);
    }
    const weit = runde(3);
    besetzeGlas(weit, 0, 1);
    handUeber(weit, { x: 5.4, z: 11.6 }, true);
    weit.schritt();
    assert.equal(weit.welt.alien.anlauf!.dauer, 0.45, '3,2 m entfernt');
  });

  it('frisch befreit ist man 2 s unangreifbar', () => {
    const r = runde(), f = stelle(r, 0, FREI);
    f.unangreifbarBis = MENSCH.unangreifbar;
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
    handUeber(r, { x: 14.5, z: 20 }, true);
    takte(r, 30);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 0);
  });
});

const TISCH = MOEBEL[0]!;

describe('Möbel und Wände', () => {
  it('unter Tisch, Bett und Bank ist man sicher, und wer darauf steht, nicht', () => {
    for (const m of MOEBEL.filter((x) => x.deckt)) for (const y of [0, m.y]) {
      const r = runde(), f = stelle(r, 0, { x: m.x, y, z: m.z });
      handUeber(r, m, true);
      takte(r, 1 + in_(ALIEN.anlauf));
      assert.equal(r.welt.alien.traegt?.id ?? null, y ? f.id : null, `${m.id} auf ${y}`);
      assert.equal(gemeldet(r, 'fehlgriff').length, y ? 0 : 1);
    }
  });

  it('steht einer auf dem Tisch und einer darunter, bekommt sie den oberen', () => {
    const r = runde(), oben = stelle(r, 0, { x: TISCH.x, y: TISCH.y, z: TISCH.z });
    stelle(r, 1, { x: TISCH.x, y: 0, z: TISCH.z });
    handUeber(r, oben, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.deepEqual(r.welt.alien.traegt, { id: oben.id, seit: r.welt.zeit });
  });

  it('neben der Kante hindurch bekommt sie niemanden, der darunter steht', () => {
    const kante = TISCH.z + TISCH.t / 2, r = runde();
    stelle(r, 0, { x: TISCH.x, y: 0, z: kante - 0.2 });
    handUeber(r, { x: TISCH.x, z: kante + 0.15 }, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt, null);
  });

  it('durch eine Wand greift sie nicht, auch wenn dahinter jemand dicht daran steht', () => {
    const r = runde();
    stelle(r, 0, { x: 12.5, y: 0, z: 8 });
    handUeber(r, { x: 11.95, z: 8 }, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt, null);
    assert.equal(gemeldet(r, 'fehlgriff').length, 1);
  });

  it('im Türspalt ist man noch zu packen, unter dem Boden nicht mehr', () => {
    for (const [nr, takteVorher, gepackt] of [[0, 2, true], [2, in_(DURCHGANG.dauer.brett * 0.3), false]] as const) {
      const weg = DURCHGAENGE[nr]!, r = runde(), f = stelle(r, 0, weg.a);
      beginneGang(f, nr, false);
      takte(r, takteVorher);
      assert.ok(f.gang && f.verdeckt === !gepackt);
      handUeber(r, f, true);
      r.welt.alien.anlauf = { x: f.x, y: 0, z: f.z, seit: -1, dauer: ALIEN.anlauf };
      r.schritt();
      assert.equal(r.welt.alien.traegt?.id ?? null, gepackt ? f.id : null, weg.art);
      assert.equal(f.gang === null, gepackt);
    }
  });

  it('ein Griff im Verborgenen verrät niemanden: Das Zielen springt nicht zu Verdeckten', () => {
    const r = runde(), rand = TISCH.x - TISCH.b / 2;
    // 40 cm neben der Hand, aber unter dem Tisch.
    stelle(r, 0, { x: rand + 0.3, y: 0, z: TISCH.z });
    handUeber(r, { x: rand - 0.1, z: TISCH.z }, true);
    r.schritt();
    const a = r.welt.alien.anlauf!;
    assert.deepEqual([a.x, a.z], [rand - 0.1, TISCH.z]);
  });
});

describe('Klopfen', () => {
  /** Eine Runde nach dem Schutz am Anfang. */
  const bereit = (menschen?: 1 | 2 | 3): Runde => { const r = runde(menschen); r.welt.alien.klopfPause = 0; return r; };
  const klopfe = (r: Runde): boolean => r.handeln(ALIENSITZ, { art: 'klopfen' });

  it('zu Beginn ist der Tisch sicher: 24 s lang, also bis zum ersten Ruf', () => {
    const r = runde();
    assert.equal(klopfe(r), false);
    takte(r, in_(WEG.ersterRuf.von) - 1);
    assert.equal(klopfe(r), false);
    assert.ok(KLOPFEN.anfangs > WEG.ersterRuf.bis, 'auch wenn der erste Ruf spät kommt');
  });

  it('trifft nach 0,3 s alle im Umkreis, auch unter dem Tisch, für 0,7 s', () => {
    const r = bereit(), offen = stelle(r, 0, { x: 9.3, y: 0, z: 13.2 }), darunter = stelle(r, 1, { x: 7.4, y: 0, z: 13.2 });
    handUeber(r, { x: 8, z: 13.2 });
    assert.equal(klopfe(r), true);
    takte(r, in_(KLOPFEN.anlauf) - 1);
    assert.equal(offen.benommen + darunter.benommen, 0);
    r.schritt();
    assert.equal(gemeldet(r, 'geklopft').length, 1);
    for (const f of [offen, darunter]) assert.equal(f.zustand, 'benommen');
    takte(r, in_(KLOPFEN.benommen) - 1);
    assert.ok(offen.benommen > 0);
    takte(r, 2);
    assert.equal(offen.benommen, 0);
    assert.notEqual(offen.zustand, 'benommen');
  });

  it('aufgescheucht ist man auch unter dem Tisch zu sehen und zu greifen, aber nur kurz', () => {
    const r = bereit(1), f = stelle(r, 0, { x: TISCH.x, y: 0, z: TISCH.z });
    handUeber(r, TISCH);
    r.schritt();
    assert.equal(r.sichtFuer(ALIENSITZ).menschen.length, 0);
    klopfe(r);
    takte(r, in_(KLOPFEN.anlauf) + 1);
    assert.equal(r.sichtFuer(ALIENSITZ).menschen.length, 1);
    hand(r, TISCH, true);
    takte(r, 2 + in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt?.id, f.id);

    const r2 = bereit(1);
    stelle(r2, 0, { x: TISCH.x, y: 0, z: TISCH.z });
    handUeber(r2, TISCH);
    klopfe(r2);
    takte(r2, in_(KLOPFEN.anlauf + KLOPFEN.aufgescheucht) + 1);
    assert.equal(r2.sichtFuer(ALIENSITZ).menschen.length, 0);
    hand(r2, TISCH, true);
    takte(r2, 2 + in_(ALIEN.anlauf));
    assert.equal(r2.welt.alien.traegt, null);
  });

  it('weiter weg, im Raum nebenan, unter dem Boden und im Durchgang spürt man nichts', () => {
    const r = bereit(3), fern = stelle(r, 0, { x: 14.5, y: 0, z: 9.2 }), nebenan = stelle(r, 1, { x: 11.2, y: 0, z: 6 }), imGang = stelle(r, 2, DURCHGAENGE[0]!.b);
    handUeber(r, { x: 12.9, z: 6 });
    klopfe(r);
    takte(r, in_(KLOPFEN.anlauf));
    assert.equal(fern.benommen, 0);
    assert.equal(nebenan.benommen, 0, 'die Wand hält den Schlag ab');
    takte(r, in_(KLOPFEN.pause));
    beginneGang(imGang, 0, true);
    handUeber(r, DURCHGAENGE[0]!.b);
    assert.equal(klopfe(r), true);
    takte(r, in_(KLOPFEN.anlauf));
    assert.equal(imGang.benommen, 0);
    assert.ok(imGang.gang);
  });

  it('die Pause von 7 s hält auch bei hektischem Drücken', () => {
    const r = bereit();
    handUeber(r, FREI);
    for (let i = 0; i < 20 * TAKT; i++) { klopfe(r); r.schritt(); }
    const um = gemeldet(r, 'geklopft').map((e) => e.um);
    assert.equal(um.length, 3);
    um.slice(1).forEach((t, i) => assert.ok(t - um[i]! >= KLOPFEN.pause - 1e-6, `${t - um[i]!}`));
  });

  it('die Pause steht, solange das Alien weg ist, und läuft danach weiter', () => {
    const r = bereit(), a = r.welt.alien;
    handUeber(r, FREI);
    assert.equal(klopfe(r), true);
    takte(r, in_(2));
    const rest = a.klopfPause;
    assert.ok(Math.abs(rest - (KLOPFEN.pause - 2)) < 1e-6, `${rest}`);
    a.pflicht = { stufe: 'geht', spiel: SPIELE[0]!, seit: r.welt.zeit, aufgabe: null, nr: 0, zugUm: r.welt.zeit, gesperrtBis: 0, fertigUm: null, stand: [] };
    takte(r, in_(WEG.dauer.geht) - 1);
    assert.equal(a.klopfPause, rest, 'läuft im Haus weiter');
    a.pflicht = null;
    takte(r, in_(1));
    assert.ok(Math.abs(a.klopfPause - (rest - 1)) < 1e-6, `${a.klopfPause}`);
  });

  it('geht nicht, solange die Hand etwas hält oder greift, und während des Schlags greift sie nicht', () => {
    const r = bereit();
    stelle(r, 0, FREI);
    handUeber(r, FREI, true);
    r.schritt();
    assert.equal(klopfe(r), false, 'im Anlauf');
    takte(r, in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt?.id, 0);
    assert.equal(klopfe(r), false, 'mit einem Menschen');

    const r2 = bereit();
    handUeber(r2, FREI);
    klopfe(r2);
    hand(r2, FREI, true);
    takte(r2, in_(KLOPFEN.anlauf) - 1);
    assert.equal(r2.welt.alien.anlauf, null);
  });

  it('über dem Schreibtisch geht der Schlag nicht los und kostet keine Pause', () => {
    const r = bereit();
    handUeber(r, { x: -4, z: 5 });
    assert.equal(klopfe(r), false);
    assert.equal(r.welt.alien.klopfPause, 0);
  });
});
