import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { handSchritt } from '../src/jagd/alien-hand.js';
import { EBENE, SIMS, obersteFlaeche } from '../src/jagd/arena.js';
import type { Runde } from '../src/jagd/runde.js';
import type { BauOrt, Bauwerk, BauwerkArt, Ereignis, Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { beweglicheFlaechen, legeTeil, versetze } from '../src/jagd/welt.js';
import { ALIEN, BAUWERK, DT, KLOPFEN, MENSCH, SCHUETTELN, SPIELE, TAKT, WEG, WIRKUNG } from '../src/jagd/werte.js';
import { runde, takte } from './jagd-hilfe.js';

const ALIENSITZ = 0;
/** Freier Boden vor der Insel, weit weg von Gläsern, Möbeln und Gleis. */
const FREI: Punkt3 = { x: 12, y: 0, z: 10.8 };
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
  const a = r.welt.alien, f = obersteFlaeche(p.x, p.z, beweglicheFlaechen(r.welt));
  a.hand = { x: p.x, y: (f?.y ?? 0) + ALIEN.schweben, z: p.z };
  r.handeln(ALIENSITZ, { art: 'hand', x: p.x, z: p.z, greift });
}
const hand = (r: Runde, p: Punkt, greift: boolean): boolean => r.handeln(ALIENSITZ, { art: 'hand', x: p.x, z: p.z, greift });
function baue(r: Runde, art: BauwerkArt, ort: Partial<BauOrt> & Punkt3): Bauwerk {
  const b: Bauwerk = { id: r.welt.naechsteId++, art, ort: { viertel: 0, hoehe: 0, ...ort }, seit: 0, wackelt: 0, pauseBis: 0, hub: 0 };
  r.welt.bauwerke.push(b);
  return b;
}
let folge = 0;
const laufe = (r: Runde, sitz: number, x: number, z: number): void => { r.handeln(sitz, { art: 'laufen', folge: ++folge, x, z, springen: false }); };
const haltAn = (r: Runde): void => { r.welt.nachschub.zug.bis = Infinity; };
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
    const r = runde();
    handUeber(r, FREI);
    // Vom Boden über die Insel und den Steg auf E2, zum Sims, auf den Schreibtisch und zurück.
    for (const ziel of [{ x: 12, z: 6.5 }, { x: 12, z: 1.2 }, { x: 2, z: 4 }, { x: 0.3, z: 11 }, { x: -6, z: 15 }, { x: 22, z: 1.5 }, FREI]) {
      hand(r, ziel, false);
      for (let i = 0; i < 80; i++) {
        const vorher = r.welt.alien.hand;
        r.schritt();
        const h = r.welt.alien.hand, f = obersteFlaeche(h.x, h.z, beweglicheFlaechen(r.welt));
        assert.ok(h.y >= (f?.y ?? 0) + ALIEN.luft - 1e-6, `zu tief bei ${h.x} ${h.y} ${h.z}`);
        assert.ok(Math.hypot(h.x - vorher.x, h.z - vorher.z) <= ALIEN.handTempo * DT + 1e-6);
        assert.ok(Math.abs(h.y - vorher.y) <= ALIEN.handTempo * DT + 1e-6, 'springt in der Höhe');
      }
      const h = r.welt.alien.hand, f = obersteFlaeche(ziel.x, ziel.z, beweglicheFlaechen(r.welt));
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
    assert.deepEqual(r.welt.alien.traegt, { art: 'mensch', id: f.id, seit: r.welt.zeit });
    assert.equal(f.zustand, 'zappelt');
    const [gegriffen] = gemeldet(r, 'gegriffen');
    assert.ok(Math.abs(gegriffen!.um - anlauf.um - 0.45) < 1e-6);
  });

  it('wer beim Anlauf quer losrennt, entkommt, in jede Richtung', () => {
    for (const [x, z] of [[1, 0], [-1, 0], [0.7, 0.7], [-0.7, -0.7]] as const) {
      const r = runde();
      haltAn(r);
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
    assert.equal(r.welt.alien.traegt?.art, 'mensch');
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
      r.welt.nachschub.zug.bis = Infinity;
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
    handUeber(r, { x: 6.5, z: 10.8 }, false);
    hand(r, { x: 18, z: 10.8 }, true);
    takte(r, 12);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 0);
  });

  it('folgt der Finger einem Rennenden, beginnt der Griff trotzdem, auch wenn das Gerät nur jeden dritten Takt sendet', () => {
    for (const alle of [1, 3]) {
      const r = runde();
      handUeber(r, { x: 4, z: 6.5 }, false);
      for (let i = 0; i < 20; i++) { if (i % alle === 0) hand(r, { x: 4 + i * MENSCH.tempo * DT, z: 6.5 }, i >= 10); r.schritt(); }
      assert.equal(gemeldet(r, 'griffAnlauf').length, 1, `alle ${alle} Takte`);
    }
  });

  it('am besetzten Glas dauert der Anlauf 0,9 s, am leeren nicht', () => {
    for (const besetzt of [true, false]) {
      const r = runde(3), nah = { x: 6.5, y: 0, z: 10.8 };
      if (besetzt) besetzeGlas(r, 0, 1);
      handUeber(r, nah, true);
      r.schritt();
      assert.equal(r.welt.alien.anlauf!.dauer, besetzt ? 0.9 : 0.45);
    }
    const weit = runde(3);
    besetzeGlas(weit, 0, 1);
    handUeber(weit, { x: 7.2, z: 10.8 }, true);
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
    assert.equal(r.welt.alien.traegt?.art, 'mensch');
  });

  it('auf dem Schreibtisch neben dem Karton wird nicht gegriffen', () => {
    const r = runde();
    handUeber(r, { x: 12, z: 15 }, true);
    takte(r, 30);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 0);
  });
});

describe('Ebenen', () => {
  it('unter dem Steg und unter der Insel ist man sicher', () => {
    for (const ort of [{ x: 7, y: 0, z: 1.3 }, { x: 12, y: 0, z: 6.4 }, { x: 2, y: 0, z: 7.5 }, { x: 2.5, y: EBENE.e1, z: 1.5 }]) {
      const r = runde();
      const f = stelle(r, 0, ort);
      handUeber(r, ort, true);
      takte(r, 1 + in_(ALIEN.anlauf));
      assert.equal(r.welt.alien.traegt, null, `gegriffen unter ${JSON.stringify(ort)}`);
      assert.equal(f.y, ort.y);
      assert.equal(gemeldet(r, 'fehlgriff').length, 1);
    }
  });

  it('steht einer auf dem Steg und einer darunter, bekommt sie den oberen', () => {
    const r = runde(), oben = stelle(r, 0, { x: 7, y: EBENE.e1, z: 1.3 });
    stelle(r, 1, { x: 7, y: 0, z: 1.3 });
    handUeber(r, oben, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.deepEqual(r.welt.alien.traegt, { art: 'mensch', id: oben.id, seit: r.welt.zeit });
  });

  it('neben der Kante der Insel hindurch bekommt sie niemanden, der darunter steht', () => {
    // Die Insel endet bei z 8,5: Die Hand ist davor, die Figur 20 cm unter der Platte.
    const r = runde(), unten = { x: 10.5, y: 0, z: 8.3 };
    haltAn(r);
    stelle(r, 0, unten);
    handUeber(r, { x: 10.5, z: 8.65 }, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt?.art === 'mensch', false);
  });

  it('auf dem Sims und an der Leiter hängend ist man zu greifen', () => {
    const sims = SIMS.find((s) => s.id === 'rand-vorn')!;
    const r = runde(), f = stelle(r, 0, { x: 12, y: sims.y, z: sims.z });
    handUeber(r, f, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt?.art, 'mensch');

    const r2 = runde(), g = stelle(r2, 0, { x: 3.35, y: 1.2, z: 6 });
    Object.assign(g, { klettertAn: 'leiter-links', zustand: 'klettert', amBoden: false });
    r2.schritt();
    assert.equal(g.klettertAn, 'leiter-links', 'die Figur muss für diese Prüfung hängen');
    handUeber(r2, g, true);
    takte(r2, 1 + in_(ALIEN.anlauf));
    assert.equal(r2.welt.alien.traegt?.art, 'mensch');
    assert.equal(g.klettertAn, null);
  });
});

describe('Bauwerke und Wagen', () => {
  const FEDER = { x: 12, y: 0, z: 10.8 };

  it('reißt ein Bauwerk in seiner Zeit ab und lässt die Hälfte der Teile liegen', () => {
    for (const [art, zahl] of [['sprungfeder', 1], ['pappdach', 1]] as const) {
      const r = runde(), b = baue(r, art, FEDER);
      handUeber(r, FEDER, true);
      takte(r, 1 + in_(ALIEN.anlauf));
      assert.deepEqual(r.welt.alien.reisst, { bauwerk: b.id, seit: r.welt.zeit }, art);
      const dauer = in_(BAUWERK[art].abreissen);
      takte(r, Math.floor(dauer / 2));
      assert.ok(b.wackelt > 0.3 && b.wackelt < 0.7, `${art} wackelt ${b.wackelt}`);
      takte(r, dauer - Math.floor(dauer / 2) - 1);
      assert.equal(r.welt.bauwerke.length, 1, `${art} zu früh weg`);
      r.schritt();
      assert.equal(r.welt.bauwerke.length, 0, art);
      assert.equal(r.welt.alien.reisst, null);
      assert.equal(gemeldet(r, 'bauwerkAbgerissen').length, 1);
      assert.equal(gemeldet(r, 'bauwerkWackelt').length, 1);
      assert.equal(gemeldet(r, 'teilAbgelegt').length, zahl);
    }
  });

  it('eine Rampe gibt drei von fünf Teilen zurück, die sichtbar nebeneinander liegen', () => {
    const r = runde();
    haltAn(r);
    baue(r, 'rampe', { x: 14, y: 0, z: 10.8, viertel: 1, hoehe: 2.5 });
    handUeber(r, { x: 12.2, z: 10.8 }, true);
    takte(r, 1 + in_(ALIEN.anlauf) + in_(BAUWERK.rampe.abreissen));
    const teile = gemeldet(r, 'teilAbgelegt').flatMap((t) => (t.art === 'teilAbgelegt' ? [t] : []));
    assert.equal(r.welt.bauwerke.length, 0);
    assert.equal(teile.length, 3);
    assert.equal(new Set(teile.map((t) => t.x.toFixed(2))).size, 3);
    assert.ok(teile.some((t) => t.teil === 'brett') && teile.some((t) => t.teil === 'klammer'));
    for (const t of teile) assert.ok(r.welt.teile.some((l) => l.art === t.teil && Math.hypot(l.x - t.x, l.z - t.z) < 0.01), 'liegt auch wirklich da');
  });

  it('Loslassen bricht das Abreißen ab, und es beginnt von vorn', () => {
    const r = runde(), b = baue(r, 'sprungfeder', FEDER);
    handUeber(r, FEDER, true);
    takte(r, 1 + in_(ALIEN.anlauf) + in_(BAUWERK.sprungfeder.abreissen) - 2);
    assert.ok(b.wackelt > 0.8);
    hand(r, FEDER, false);
    r.schritt();
    assert.equal(b.wackelt, 0);
    assert.equal(r.welt.alien.reisst, null);
    takte(r, 40);
    assert.deepEqual(r.welt.bauwerke, [b]);
    hand(r, FEDER, true);
    takte(r, 1 + in_(ALIEN.anlauf) + in_(BAUWERK.sprungfeder.abreissen) - 2);
    assert.equal(r.welt.bauwerke.length, 1);
  });

  it('steht ein Mensch daneben, geht er vor', () => {
    const r = runde();
    baue(r, 'sprungfeder', FEDER);
    // Dicht am Rand der Feder, und der Finger zielt auf ihre Mitte.
    const f = stelle(r, 0, { x: FEDER.x + 0.75, y: 0, z: FEDER.z });
    handUeber(r, FEDER, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.deepEqual(r.welt.alien.traegt, { art: 'mensch', id: f.id, seit: r.welt.zeit });
    assert.equal(r.welt.alien.reisst, null);
  });

  it('unter einer Plattform kommt sie an kein Bauwerk, auch nicht an ein hohes', () => {
    for (const art of ['sprungfeder', 'pappdach'] as const) {
      const r = runde();
      baue(r, art, { x: 7, y: 0, z: 1.3 });
      handUeber(r, { x: 7, z: 1.3 }, true);
      takte(r, 1 + in_(ALIEN.anlauf));
      assert.equal(r.welt.alien.reisst, null, art);
      assert.equal(gemeldet(r, 'fehlgriff').length, 1);
    }
  });

  it('eine Leiter an der Kante ist zu greifen, obwohl ihr Fuß unter der Kante steht', () => {
    const r = runde(), b = baue(r, 'leiter', { x: 7, y: 0, z: 2.7, viertel: 2, hoehe: 2.5 });
    haltAn(r);
    handUeber(r, { x: 7, z: 3 }, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.reisst?.bauwerk, b.id);
  });

  it('hebt einen Wagen und setzt ihn beim Loslassen ab', () => {
    const r = runde();
    haltAn(r);
    const wagen = r.welt.nachschub.zug.wagen;
    handUeber(r, { x: 12, z: 9 }, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.deepEqual(r.welt.alien.traegt, { art: 'wagen', nr: 0, seit: r.welt.zeit });
    assert.deepEqual(wagen.map((w) => w.gehoben), [true, false, false]);
    takte(r, 5);
    hand(r, { x: 12, z: 9 }, false);
    r.schritt();
    assert.equal(r.welt.alien.traegt, null);
    assert.ok(wagen.every((w) => !w.gehoben));
  });

  it('die Ladung eines gehobenen Wagens hängt genau an der Hand, auch in Bewegung', () => {
    const r = runde();
    haltAn(r);
    const wagen = r.welt.nachschub.zug.wagen[0]!;
    if (wagen.teil === null) wagen.teil = legeTeil(r.welt, 'schnur', { x: 12, y: 0, z: 9 }, 0).id;
    const { teil } = wagen;
    handUeber(r, { x: 12, z: 9 }, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt?.art, 'wagen');
    hand(r, { x: 16, z: 10.8 }, true);
    for (let i = 0; i < 10; i++) {
      const vorher = r.welt.alien.hand;
      r.schritt();
      const h = r.welt.alien.hand, t = r.welt.teile.find((e) => e.id === teil)!;
      assert.notDeepEqual(h, vorher, 'die Hand muss für diese Prüfung unterwegs sein');
      assert.deepEqual([t.x, t.y, t.z], [h.x, h.y, h.z], `Takt ${i}`);
    }
  });

  it('unter dem heilen Pappdach ist man sicher, bis es abgerissen ist', () => {
    const r = runde();
    haltAn(r);
    baue(r, 'pappdach', { x: 12, y: 0, z: 10.7 });
    stelle(r, 0, { x: 12, y: 0, z: 10.7 });
    handUeber(r, { x: 12, z: 10.7 }, true);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt, null);
    assert.ok(r.welt.alien.reisst);
    takte(r, in_(BAUWERK.pappdach.abreissen));
    assert.equal(r.welt.bauwerke.length, 0);
    hand(r, FREI, false); r.schritt();
    hand(r, { x: 12, z: 10.7 }, true); takte(r, 2 + in_(ALIEN.anlauf));
    assert.equal(gemeldet(r, 'gegriffen').length, 1);
  });
});

describe('Klopfen', () => {
  const STEG = { x: 7, z: 1.3 };
  const klopfe = (r: Runde): boolean => r.handeln(ALIENSITZ, { art: 'klopfen' });

  it('trifft nach 0,3 s alle auf der Fläche und direkt darunter, für 1 s', () => {
    const r = runde(), oben = stelle(r, 0, { x: 8, y: EBENE.e1, z: 1.3 }), unten = stelle(r, 1, { x: 6, y: 0, z: 1.3 });
    handUeber(r, STEG);
    assert.equal(klopfe(r), true);
    takte(r, in_(KLOPFEN.anlauf) - 1);
    assert.equal(oben.benommen + unten.benommen, 0);
    r.schritt();
    assert.equal(gemeldet(r, 'geklopft').length, 1);
    for (const f of [oben, unten]) assert.equal(f.zustand, 'benommen');
    takte(r, in_(KLOPFEN.benommen) - 1);
    assert.ok(oben.benommen > 0);
    takte(r, 2);
    assert.equal(oben.benommen, 0);
    assert.notEqual(oben.zustand, 'benommen');
  });

  it('von E2 aus bleibt der Boden zwei Ebenen tiefer ruhig, und außerhalb von 2,5 m auch', () => {
    const r = runde(3), e1 = stelle(r, 0, { x: 2.5, y: EBENE.e1, z: 1.5 }), e0 = stelle(r, 1, { x: 2.5, y: 0, z: 1.5 });
    handUeber(r, { x: 2.5, z: 1.5 });
    klopfe(r);
    takte(r, in_(KLOPFEN.anlauf));
    assert.ok(e1.benommen > 0);
    assert.equal(e0.benommen, 0);

    const r2 = runde(), nah = stelle(r2, 0, { ...FREI, x: 10 }), fern = stelle(r2, 1, { ...FREI, x: 14 });
    handUeber(r2, { x: 11.45, z: FREI.z });
    klopfe(r2);
    takte(r2, in_(KLOPFEN.anlauf));
    assert.ok(nah.benommen > 0);
    assert.equal(fern.benommen, 0, `${fern.x}`);
  });

  it('wer klettert, fällt, unten wie oben an der Leiter und ob der Schlag ihren Fuß oder ihre Kante trifft', () => {
    for (const y of [1.2, 2.2]) for (const schlag of [{ x: 4.4, z: 6.6 }, { x: 1.8, z: 6.6 }]) {
      const r = runde(), f = stelle(r, 0, { x: 3.35, y, z: 6 });
      Object.assign(f, { klettertAn: 'leiter-links', zustand: 'klettert', amBoden: false });
      handUeber(r, schlag);
      klopfe(r);
      takte(r, in_(KLOPFEN.anlauf) - 1);
      assert.equal(f.klettertAn, 'leiter-links');
      r.schritt();
      assert.equal(f.klettertAn, null, `Höhe ${y}, Schlag bei ${schlag.x}`);
      takte(r, 12);
      assert.equal(f.y, 0);
    }
  });

  it('die Pause von 9 s hält auch bei hektischem Drücken', () => {
    const r = runde();
    handUeber(r, FREI);
    for (let i = 0; i < 20 * TAKT; i++) { klopfe(r); r.schritt(); }
    const um = gemeldet(r, 'geklopft').map((e) => e.um);
    assert.equal(um.length, 3);
    um.slice(1).forEach((t, i) => assert.ok(t - um[i]! >= KLOPFEN.pause - 1e-6, `${t - um[i]!}`));
  });

  it('die Pause steht, solange das Alien weg ist, und läuft danach weiter', () => {
    const r = runde(), a = r.welt.alien;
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
    const r = runde();
    stelle(r, 0, FREI);
    handUeber(r, FREI, true);
    r.schritt();
    assert.equal(klopfe(r), false, 'im Anlauf');
    takte(r, in_(ALIEN.anlauf));
    assert.equal(r.welt.alien.traegt?.art, 'mensch');
    assert.equal(klopfe(r), false, 'mit einem Menschen');

    const r2 = runde();
    handUeber(r2, FREI);
    klopfe(r2);
    hand(r2, FREI, true);
    takte(r2, in_(KLOPFEN.anlauf) - 1);
    assert.equal(r2.welt.alien.anlauf, null);
  });

  it('ein Pappdach hält einen Schlag aus und ist dann weg', () => {
    const r = runde(), f = stelle(r, 0, { x: 12, y: 0, z: 10.7 }), daneben = stelle(r, 1, { x: 14, y: 0, z: 10.7 });
    haltAn(r);
    baue(r, 'pappdach', { x: 12, y: 0, z: 10.7 });
    handUeber(r, { x: 13, z: 10.7 });
    klopfe(r);
    takte(r, in_(KLOPFEN.anlauf));
    assert.equal(f.benommen, 0);
    assert.ok(daneben.benommen > 0);
    assert.equal(r.welt.bauwerke.length, 0);
    assert.equal(gemeldet(r, 'bauwerkAbgerissen').length, 1);
  });
});

describe('Schütteln', () => {
  it('kündigt sich 1,5 s an, wirkt 2 s und geht einmal je 60 s', () => {
    const r = runde();
    handUeber(r, FREI);
    const druecke = (n: number): void => { for (let i = 0; i < n; i++) { r.handeln(ALIENSITZ, { art: 'schuetteln' }); r.schritt(); } };
    druecke(in_(SCHUETTELN.pause));
    const angesagt = gemeldet(r, 'schuettelnAngekuendigt'), los = gemeldet(r, 'geschuettelt');
    assert.deepEqual([angesagt.length, los.length], [1, 1]);
    assert.ok(Math.abs(los[0]!.um - angesagt[0]!.um - SCHUETTELN.ankuendigung) < 1e-6);
    assert.equal(r.welt.alien.schuettelt, null);
    assert.equal(r.welt.alien.schuettelPause, 0, 'jetzt wieder');
    // Ruft gerade etwas im Haus, geht es erst danach.
    druecke(in_(40));
    assert.equal(gemeldet(r, 'schuettelnAngekuendigt').length, 2);
  });

  it('wer klettert, fällt erst nach der Ankündigung, und niemand springt', () => {
    const r = runde(), f = stelle(r, 0, { x: 3.35, y: 1.5, z: 6 }), g = stelle(r, 1, { ...FREI, x: 10.5 });
    Object.assign(f, { klettertAn: 'leiter-links', zustand: 'klettert', amBoden: false });
    handUeber(r, { x: 18, z: 10.8 });
    r.handeln(ALIENSITZ, { art: 'schuetteln' });
    takte(r, in_(SCHUETTELN.ankuendigung) - 1);
    assert.equal(f.klettertAn, 'leiter-links');
    takte(r, 2);
    assert.equal(f.klettertAn, null);
    let hoechst = 0;
    const springe = (): void => { r.handeln(2, { art: 'laufen', folge: ++folge, x: 0, z: 0, springen: true }); r.schritt(); hoechst = Math.max(hoechst, g.y); };
    for (let i = 0; i < in_(SCHUETTELN.dauer) - 3; i++) springe();
    assert.equal(hoechst, 0);
    assert.equal(r.welt.alien.schuettelt?.stufe, 'laeuft');
    r.handeln(2, { art: 'laufen', folge: ++folge, x: 0, z: 0, springen: false });
    takte(r, 6);
    assert.equal(r.welt.alien.schuettelt, null);
    for (let i = 0; i < 10; i++) springe();
    assert.ok(hoechst > 0.5, 'danach geht es wieder');
  });
});

describe('Geblendet', () => {
  const blende = (r: Runde): void => { r.welt.alien.geblendetBis = r.welt.zeit + WIRKUNG.blinklampe.dauer; };

  it('lässt Bauwerk, Wagen und Menschen los', () => {
    const r = runde(), b = baue(r, 'sprungfeder', FREI);
    handUeber(r, FREI, true);
    takte(r, 1 + in_(ALIEN.anlauf) + 5);
    assert.ok(b.wackelt > 0);
    blende(r);
    r.schritt();
    assert.equal(b.wackelt, 0);
    assert.equal(r.welt.alien.reisst, null);

    const r2 = runde();
    haltAn(r2);
    handUeber(r2, { x: 12, z: 9 }, true);
    takte(r2, 2 + in_(ALIEN.anlauf));
    assert.equal(r2.welt.alien.traegt?.art, 'wagen');
    blende(r2);
    r2.schritt();
    assert.equal(r2.welt.alien.traegt, null);
    assert.ok(r2.welt.nachschub.zug.wagen.every((w) => !w.gehoben));

    const r3 = runde();
    stelle(r3, 0, FREI);
    handUeber(r3, FREI, true);
    takte(r3, 2 + in_(ALIEN.anlauf));
    assert.equal(r3.welt.alien.traegt?.art, 'mensch');
    blende(r3);
    r3.schritt();
    assert.equal(r3.welt.alien.traegt, null);
  });

  it('tut 2,5 s nichts, und danach braucht es einen neuen Druck', () => {
    const r = runde();
    handUeber(r, FREI, true);
    takte(r, 3);
    r.handeln(ALIENSITZ, { art: 'hand', x: 12, z: 5, greift: true });
    blende(r);
    const { x, z } = r.welt.alien.hand;
    let steht: Punkt = { x, z };
    for (let i = 0; i < in_(WIRKUNG.blinklampe.dauer) - 1; i++) {
      r.schritt();
      assert.equal(r.welt.alien.anlauf, null);
      assert.equal(r.handeln(ALIENSITZ, { art: 'klopfen' }), false);
      assert.equal(r.handeln(ALIENSITZ, { art: 'schuetteln' }), false);
      if (i > 5) assert.ok(Math.hypot(r.welt.alien.hand.x - steht.x, r.welt.alien.hand.z - steht.z) < 0.01, 'sucht weiter');
      steht = r.welt.alien.hand;
    }
    takte(r, 40);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 1, 'der alte Druck zählt nicht mehr');
    hand(r, FREI, false); r.schritt();
    hand(r, FREI, true); takte(r, 30);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 2);
  });

  it('bricht Klopfen und Schütteln ab', () => {
    const r = runde(), f = stelle(r, 0, { x: 13, y: 0, z: 10.8 });
    handUeber(r, FREI);
    r.handeln(ALIENSITZ, { art: 'klopfen' });
    takte(r, 2);
    blende(r);
    takte(r, 10);
    assert.equal(f.benommen, 0);
    const r2 = runde();
    r2.handeln(ALIENSITZ, { art: 'schuetteln' });
    takte(r2, 5);
    blende(r2);
    takte(r2, 40);
    assert.equal(gemeldet(r2, 'geschuettelt').length, 0);
    assert.equal(r2.welt.alien.schuettelt, null);
  });
});

it('ein Griff im Verborgenen verrät niemanden: Das Zielen springt nicht zu Verdeckten', () => {
  const r = runde();
  // 30 cm neben der Hand, aber unter der Insel.
  stelle(r, 0, { x: 11.9, y: 0, z: 8.3 });
  haltAn(r);
  handUeber(r, { x: 12, z: 7.7 }, true);
  r.schritt();
  const a = r.welt.alien.anlauf!;
  assert.deepEqual([a.x, a.z], [12, 7.7]);
});
