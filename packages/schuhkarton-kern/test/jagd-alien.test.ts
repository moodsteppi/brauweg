import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { handSchritt } from '../src/jagd/alien-hand.js';
import { DINGE, DINGMASS, DURCHGAENGE, GLAESER, GRUND, MAUER, MAUERN, STARTPLAETZE, dingFlaeche, gangDauer, kreisGegen, obersteFlaeche } from '../src/jagd/arena.js';
import { HANDWAENDE } from '../src/jagd/grund.js';
import { beginneGang } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze, wirfUm } from '../src/jagd/welt.js';
import { ALIEN, DT, MENSCH, PANNE, SCHLAG, TAKT } from '../src/jagd/werte.js';
import { HAUS, gemeldet, greife, handUeber, raeumeAus, rundeMitAlien, takte, zeige } from './jagd-hilfe.js';

/** Freier Boden mitten in der Werkstatt, sobald die Dinge ausgeräumt sind. */
const FREI: Punkt3 = { x: 43, y: 0, z: 10 };
const in_ = (sekunden: number): number => Math.round(sekunden * TAKT);

/** Das Alien ist da, und kein Ding steht im Weg oder unter dem Finger. */
function runde(menschen: 1 | 2 | 3 = 2): Runde { const r = rundeMitAlien(menschen); raeumeAus(r); return r; }
function stelle(r: Runde, nr: number, ort: Punkt3): Mensch {
  const f = r.welt.menschen[nr]!;
  versetze(f, ort);
  return f;
}
/** Die Hand steht schon über der Stelle und wird genau hier zum Greifen geschickt. */
function tippe(r: Runde, p: Punkt): void { handUeber(r, p); assert.ok(greife(r, p)); }
/** Bis dieser Griff vorbei ist: gepackt, daneben oder ein Ding bewegt. */
function warte(r: Runde): void { for (let i = 0; i < 80 && (r.welt.alien.griff || r.welt.alien.anlauf); i++) r.schritt(); }
let folge = 0;
const laufe = (r: Runde, sitz: number, x: number, z: number): void => { r.handeln(sitz, { art: 'laufen', folge: ++folge, x, z, springen: false }); };
function besetzeGlas(r: Runde, nr: 0 | 1 | 2 | 3, mensch: number): void {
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

  it('schwebt über der obersten Fläche und kommt auf dem Weg keiner zu nah, auch durch die Türen in ein anderes Zimmer', () => {
    let ab: Punkt = FREI;
    // Quer durchs Haus: über Tische und Gläser, ins kleine Haus, auf Sofa und Bett.
    for (const ziel of [{ x: 49.4, z: 10.6 }, { x: 25, z: 12 }, { x: 6, z: 5 }, { x: 12, z: 26 }, { x: 10.6, z: 40.2 }, { x: 21, z: 36 }, { x: 28, z: 42 }, { x: 55.6, z: 33.5 }, { x: 62, z: 27 }, FREI]) {
      const r = rundeMitAlien();
      handUeber(r, ab);
      zeige(r, ziel);
      ab = ziel;
      for (let i = 0; i < 160; i++) {
        const vorher = r.welt.alien.hand;
        r.schritt();
        const h = r.welt.alien.hand, f = obersteFlaeche(h.x, h.z, HAUS);
        assert.ok(h.y >= (f?.y ?? 0) + ALIEN.luft - 1e-6, `zu tief bei ${h.x} ${h.y} ${h.z}`);
        assert.ok(Math.hypot(h.x - vorher.x, h.z - vorher.z) <= ALIEN.handTempo * DT + 1e-6);
        assert.ok(Math.abs(h.y - vorher.y) <= ALIEN.handTempo * DT + 1e-6, 'springt in der Höhe');
      }
      const h = r.welt.alien.hand, f = obersteFlaeche(ziel.x, ziel.z, HAUS);
      assert.ok(Math.hypot(h.x - ziel.x, h.z - ziel.z) < 1e-6, `nicht angekommen: ${h.x} ${h.z} statt ${ziel.x} ${ziel.z}`);
      assert.ok(Math.abs(h.y - (f?.y ?? 0) - ALIEN.schweben) < 1e-6, `Höhe ${h.y}`);
    }
  });

  it('geht über die Mauern hinweg, hält aber nie darin, und bleibt diesseits des Zauns, wohin der Finger auch zeigt', () => {
    const r = runde();
    handUeber(r, FREI);
    for (const ziel of [{ x: -20, z: -9 }, { x: 90, z: 60 }, { x: 40.4, z: 1.5 }, { x: MAUER.x, z: 20 }, { x: 65.8, z: 36 }]) {
      zeige(r, ziel);
      for (let i = 0; i < 160; i++) { r.schritt(); const { x, z } = r.welt.alien.hand; assert.ok(x > GRUND.x0 && x < GRUND.x1 && z > GRUND.z0 && z < GRUND.z1, `${x} ${z}`); }
      const { x, z } = r.welt.alien.hand;
      assert.ok([...MAUERN, ...HANDWAENDE].every((w) => kreisGegen(x, z, 0.1, { id: '', y: 0, dicke: 0, ...w }) === null) && !(x > 36.7 && x < 44.1 && z > 0 && z < 2.9), `${x} ${z}`);
    }
  });
});

describe('Greifen', () => {
  it('ein Tipp genügt: Wer stehen bleibt, wird nach dem Anlauf gepackt', () => {
    const r = runde(), f = stelle(r, 0, FREI);
    tippe(r, FREI);
    r.schritt();
    const [anlauf] = gemeldet(r, 'griffAnlauf');
    assert.ok(anlauf && r.welt.alien.anlauf);
    takte(r, in_(ALIEN.anlauf) - 1);
    assert.equal(r.welt.alien.traegt, null);
    r.schritt();
    assert.deepEqual(r.welt.alien.traegt, { id: f.id, seit: r.welt.zeit });
    assert.equal(f.zustand, 'zappelt');
    const [gegriffen] = gemeldet(r, 'gegriffen');
    assert.ok(Math.abs(gegriffen!.um - anlauf.um - ALIEN.anlauf) < 1e-6);
  });

  it('knapp daneben getippt gilt trotzdem dem Menschen, weit daneben nicht', () => {
    for (const [abstand, gepackt] of [[1.2, true], [ALIEN.umkreis + MENSCH.radius - 0.05, true], [2.4, false]] as const) {
      const r = runde();
      stelle(r, 0, FREI);
      tippe(r, { x: FREI.x + abstand, z: FREI.z });
      warte(r);
      assert.equal(r.welt.alien.traegt?.id === 0, gepackt, `${abstand}`);
      assert.equal(gemeldet(r, 'fehlgriff').length, gepackt ? 0 : 1);
    }
  });

  it('auch aus der Entfernung: Sie schießt hin, ohne dass jemand den Finger führen muss', () => {
    const r = runde();
    stelle(r, 0, FREI);
    handUeber(r, { x: FREI.x + 7, z: FREI.z });
    greife(r, FREI);
    const vorher = r.welt.zeit;
    warte(r);
    assert.equal(r.welt.alien.traegt?.id, 0);
    assert.ok(r.welt.zeit - vorher < ALIEN.anlauf + 0.6, `${r.welt.zeit - vorher}`);
  });

  it('wer geradeaus rennt, hängt in der Hand, in jede Richtung: Sie zielt dorthin, wo er gleich ist', () => {
    for (let i = 0; i < 8; i++) {
      const w = (i / 8) * 2 * Math.PI, x = Math.sin(w), z = Math.cos(w), r = runde(), f = stelle(r, 0, FREI);
      for (let n = 0; n < 6; n++) { laufe(r, 1, x, z); r.schritt(); }
      tippe(r, f);
      for (let n = 0; n < 40 && !r.welt.alien.traegt; n++) { laufe(r, 1, x, z); r.schritt(); }
      assert.equal(r.welt.alien.traegt?.id, 0, `Richtung ${x.toFixed(1)} ${z.toFixed(1)}`);
    }
  });

  it('entkommen kann, wer beim Schatten einen Haken schlägt', () => {
    for (const [x, z] of [[0, 1], [0, -1], [-1, 0]] as const) {
      const r = runde(), f = stelle(r, 0, FREI);
      for (let n = 0; n < 6; n++) { laufe(r, 1, 1, 0); r.schritt(); }
      tippe(r, f);
      r.schritt();
      assert.ok(r.welt.alien.anlauf);
      for (let n = 0; n < in_(ALIEN.anlauf) + 1; n++) { laufe(r, 1, x, z); r.schritt(); }
      assert.equal(r.welt.alien.traegt, null, `gepackt bei ${x} ${z}`);
      assert.equal(gemeldet(r, 'fehlgriff').length, 1);
    }
  });

  it('wer erst 0,1 s vor dem Zupacken ausbricht, entkommt nicht', () => {
    const r = runde();
    stelle(r, 0, FREI);
    tippe(r, FREI);
    r.schritt();
    takte(r, in_(ALIEN.anlauf) - 2);
    for (let i = 0; i < 2; i++) { laufe(r, 1, 1, 0); r.schritt(); }
    assert.equal(r.welt.alien.traegt?.id, 0);
  });

  it('wer umgeworfen ist, läuft nicht mehr weg und wird genau dort gepackt, wo er liegt', () => {
    const r = runde(), f = stelle(r, 0, FREI);
    wirfUm(f, { x: FREI.x - 1, z: FREI.z }, 1);
    takte(r, in_(SCHLAG.liegen * 0.5));
    tippe(r, f);
    warte(r);
    assert.equal(r.welt.alien.traegt?.id, 0);
    assert.equal(f.liegt, 0, 'in der Hand liegt niemand mehr benommen herum');
  });

  it('ein Tipp ist ein Griff: Danach greift sie nicht von selbst weiter', () => {
    const r = runde();
    tippe(r, FREI);
    takte(r, 1 + in_(ALIEN.anlauf));
    assert.equal(gemeldet(r, 'fehlgriff').length, 1);
    assert.ok(Math.abs(r.welt.alien.fehlgriffBis - r.welt.zeit - ALIEN.fehlgriffPause) < 1e-6);
    takte(r, 60);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 1);
  });

  it('entwischt ihr jemand, packt sie frühestens nach der Pause und einem neuen Anlauf wieder zu', () => {
    for (const grund of ['losgelassen', 'gezappelt'] as const) {
      const r = runde(1), f = stelle(r, 0, FREI);
      tippe(r, f);
      while (!r.welt.alien.traegt) r.schritt();
      if (grund === 'losgelassen') { takte(r, 5); greife(r, r.welt.alien.hand); }
      while (r.welt.alien.traegt) r.schritt();
      assert.deepEqual(gemeldet(r, 'entwischt').map((e) => e.grund), [grund]);
      const um = r.welt.zeit;
      // Der Finger tippt in jedem Takt auf den, der eben entwischt ist und stehen bleibt.
      for (let i = 0; i < 80 && !r.welt.alien.traegt; i++) { greife(r, f); r.schritt(); }
      assert.ok(r.welt.alien.traegt, grund);
      const [, zweiter] = gemeldet(r, 'griffAnlauf');
      assert.ok(zweiter!.um - um >= ALIEN.entwischtPause - 1e-6 && zweiter!.um - um <= ALIEN.entwischtPause + 3 * DT, `${grund}: Anlauf nach ${zweiter!.um - um}`);
    }
  });

  it('hektisches Tippen bringt nichts: Während des Anlaufs zählt es nicht, und die Pause hält', () => {
    const r = runde();
    handUeber(r, FREI);
    for (let i = 0; i < 400; i++) { greife(r, FREI); r.schritt(); }
    const anlaeufe = gemeldet(r, 'griffAnlauf').map((e) => e.um), daneben = gemeldet(r, 'fehlgriff').map((e) => e.um);
    assert.ok(daneben.length >= 10, `${daneben.length}`);
    for (const um of daneben) assert.ok(!anlaeufe.some((a) => a > um && a < um + ALIEN.fehlgriffPause - 1e-6), 'Anlauf in der Pause');
  });

  it('ein Tipp in der Pause geht nicht verloren: Sie greift, sobald sie darf', () => {
    const r = runde();
    tippe(r, FREI);
    warte(r);
    stelle(r, 0, FREI);
    takte(r, 6);
    assert.ok(r.welt.alien.griffPause > 0 && greife(r, FREI));
    for (let i = 0; i < 60 && !r.welt.alien.traegt; i++) r.schritt();
    assert.equal(r.welt.alien.traegt?.id, 0);
  });

  it('führen allein greift nie, auch nicht über jemanden hinweg', () => {
    const r = runde();
    stelle(r, 0, FREI);
    handUeber(r, { x: FREI.x, z: 5 });
    zeige(r, FREI);
    takte(r, 40);
    assert.equal(gemeldet(r, 'griffAnlauf').length, 0);
  });

  it('am besetzten Glas dauert der Anlauf länger, am leeren nicht', () => {
    for (const besetzt of [true, false]) {
      const r = runde(3), nah = { x: GLAESER[3]!.x + 1.2, y: 0, z: GLAESER[3]!.z };
      if (besetzt) besetzeGlas(r, 3, 1);
      tippe(r, nah);
      r.schritt();
      assert.equal(r.welt.alien.anlauf!.dauer, besetzt ? ALIEN.anlaufLauern : ALIEN.anlauf);
    }
    const weit = runde(3);
    besetzeGlas(weit, 3, 1);
    tippe(weit, { x: GLAESER[3]!.x + ALIEN.lauerNaehe + 0.2, z: GLAESER[3]!.z });
    weit.schritt();
    assert.equal(weit.welt.alien.anlauf!.dauer, ALIEN.anlauf);
  });

  it('frisch befreit ist man kurz unangreifbar', () => {
    const r = runde(), f = stelle(r, 0, FREI);
    f.unangreifbarBis = r.welt.zeit + MENSCH.unangreifbar;
    tippe(r, FREI);
    warte(r);
    assert.equal(gemeldet(r, 'fehlgriff').length, 1);
    takte(r, in_(MENSCH.unangreifbar));
    tippe(r, FREI);
    warte(r);
    assert.equal(r.welt.alien.traegt?.id, 0);
  });

  it('durch die Mauer greift sie nicht: Wer dahinter steht, ist nicht gemeint', () => {
    const r = runde();
    stelle(r, 0, { x: MAUER.x + 1, y: 0, z: 27 });
    tippe(r, { x: MAUER.x - 1.4, z: 27 });
    assert.equal(r.welt.alien.griff!.mensch, null);
    warte(r);
    assert.equal(r.welt.alien.traegt, null);
  });
});

describe('Mit voller Hand', () => {
  it('ein Tipp auf das Glas trägt ihn hin, und dort lässt sie von allein los', () => {
    const r = runde(), f = stelle(r, 0, FREI);
    tippe(r, FREI);
    warte(r);
    greife(r, GLAESER[3]!);
    for (let i = 0; i < 60 && r.welt.alien.traegt; i++) r.schritt();
    assert.deepEqual([f.imGlas, f.faenge], [3, 1]);
  });

  it('darüberziehen genügt auch', () => {
    const r = runde(), f = stelle(r, 0, FREI);
    tippe(r, FREI);
    warte(r);
    zeige(r, GLAESER[3]!);
    for (let i = 0; i < 60 && r.welt.alien.traegt; i++) r.schritt();
    assert.equal(f.imGlas, 3);
  });

  it('daneben getippt lässt sie ihn dort los', () => {
    const r = runde(), f = stelle(r, 0, FREI), hin = { x: FREI.x - 4, z: FREI.z + 3 };
    tippe(r, FREI);
    warte(r);
    greife(r, hin);
    for (let i = 0; i < 60 && r.welt.alien.traegt; i++) r.schritt();
    assert.equal(f.imGlas, null);
    assert.ok(Math.hypot(f.x - hin.x, f.z - hin.z) <= ALIEN.ablegen + 1e-6);
  });
});

const TISCH = DINGE.find((d) => d.art === 'tisch' && d.x > MAUER.x)!, PLATTE = dingFlaeche(TISCH.nr, TISCH);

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
      const r = rundeMitAlien(1), f = verstecke(r, 0, d);
      tippe(r, d);
      warte(r);
      assert.deepEqual([r.welt.alien.traegt, r.welt.dinge[d.nr]!.lage === 'steht'], [null, false], `${d.nr} ${d.art}`);
      assert.equal(gemeldet(r, 'fehlgriff').length, 0);
      if (!DINGMASS[d.art].beine) continue;
      const q = rundeMitAlien(1), oben = stelle(q, 0, { x: d.x, y: DINGMASS[d.art].h, z: d.z });
      tippe(q, d);
      warte(q);
      assert.deepEqual([q.welt.alien.traegt?.id, q.welt.dinge[d.nr]!.lage], [oben.id, 'steht'], `auf ${d.nr} ${d.art}`);
      assert.equal(f.id, oben.id);
    }
  });

  it('steht einer auf dem Tisch und einer darunter, bekommt sie den oberen', () => {
    const r = rundeMitAlien();
    verstecke(r, 1, TISCH);
    const oben = stelle(r, 0, { x: TISCH.x, y: PLATTE.y, z: TISCH.z });
    tippe(r, oben);
    warte(r);
    assert.equal(r.welt.alien.traegt?.id, oben.id);
  });

  it('schlüpft der Gemeinte im letzten Moment darunter, nimmt sie den Tisch', () => {
    const r = rundeMitAlien(1), f = verstecke(r, 0, TISCH);
    handUeber(r, { x: TISCH.x, z: TISCH.z + 5 });
    // Der Tipp galt noch ihm, und dort sah man ihn zuletzt.
    r.welt.alien.griff = { x: TISCH.x, z: TISCH.z + 0.4, mensch: f.id, seit: r.welt.zeit };
    warte(r);
    assert.deepEqual([r.welt.alien.traegt, r.welt.alien.haelt?.nr], [null, TISCH.nr]);
  });

  it('das kleine Haus schützt vor nichts: Es ist oben offen', () => {
    const r = runde(), f = stelle(r, 0, STARTPLAETZE[0]!);
    tippe(r, f);
    warte(r);
    assert.equal(r.welt.alien.traegt?.id, f.id);
  });

  it('im Mauseloch ist niemand zu packen, davor schon', () => {
    for (const [z, gepackt] of [[MAUER.dicke, true], [0, false]] as const) {
      const r = runde();
      stelle(r, 0, { x: MAUER.x + z, y: 0, z: 43 });
      takte(r, in_(MENSCH.untertauchen) + 1);
      tippe(r, { x: MAUER.x + 1.6, z: 43 });
      warte(r);
      assert.equal(r.welt.alien.traegt !== null, gepackt, `${z}`);
    }
  });

  it('im Gitter ist man noch zu packen, unter dem Boden nicht mehr', () => {
    const gitter = DURCHGAENGE.find((d) => d.art === 'gitter')!, brett = DURCHGAENGE[2]!;
    for (const [weg, takteVorher, gepackt] of [[gitter, 2, true], [brett, in_(gangDauer(brett) * 0.7), false]] as const) {
      const r = runde(), f = stelle(r, 0, weg.a);
      beginneGang(f, weg.nr, false);
      takte(r, takteVorher);
      assert.ok(f.gang && f.verdeckt === !gepackt);
      handUeber(r, f);
      r.welt.alien.anlauf = { x: f.x, y: 0, z: f.z, seit: -1, dauer: ALIEN.anlauf, ding: null, mensch: null };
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
      tippe(r, { x, z: TISCH.z });
      r.schritt();
      return { ...r.welt.alien.anlauf! };
    };
    // Einmal neben dem Tisch auf den Boden, einmal auf den Tisch.
    for (const x of [rand - 0.6, rand - 0.1]) assert.deepEqual(anlauf(true, x), anlauf(false, x));
    assert.equal((anlauf(true, rand - 0.1) as { ding: number }).ding, TISCH.nr);
  });
});

describe('Pannen bremsen die Hand', () => {
  it('die Fliege verlängert jede Pause, nasse Socken machen langsam', () => {
    const r = runde();
    r.welt.alien.pannen.push({ spiel: 'fliege', seit: r.welt.zeit });
    tippe(r, FREI);
    while (!gemeldet(r, 'fehlgriff').length) r.schritt();
    assert.ok(Math.abs(r.welt.alien.griffPause - ALIEN.fehlgriffPause * PANNE.zaeh) < 1e-6);
    const weg = (nass: boolean): number => {
      const q = runde();
      if (nass) q.welt.alien.pannen.push({ spiel: 'socken', seit: q.welt.zeit });
      handUeber(q, FREI);
      zeige(q, { x: 60, z: 10 });
      takte(q, 20);
      return q.welt.alien.hand.x - FREI.x;
    };
    assert.ok(Math.abs(weg(true) / weg(false) - PANNE.langsam) < 0.05);
  });
});
