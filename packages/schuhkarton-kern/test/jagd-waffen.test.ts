/** Womit das Alien offene Ausgänge wieder zumacht: wo die Waffen liegen, wer sie trägt, wann es passt, und was danach mit dem Ausgang ist. Die Spiele selbst prüft jagd-waffenspiele. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AUSGAENGE, FLIEGERWEG, GARAGE, GRABUNG, INNEN, STATIONEN, WAFFENPLAETZE, WAFFE_FUER, WERKZEUG_FUER, ausgangOrt, bisKarton, drinnen, imKarton, istFrei, raumBei } from '../src/jagd/arena.js';
import { neuerWaffenplan } from '../src/jagd/bots/waffen.js';
import { WAFFENBOT } from '../src/jagd/bots/werte.js';
import { beginneGang } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import { TERRARIENRAUM } from '../src/jagd/terrarienraum.js';
import { imWildgarten } from '../src/jagd/wildgarten.js';
import { vorOffenem, waffePasst } from '../src/jagd/tun.js';
import type { Alien, AusgangArt, Punkt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, TAKT, WAFFE, WAFFENSPIELE, WEG } from '../src/jagd/werte.js';
import { HAUS, IM_KARTON, ausgang, gemeldet, greife, handUeber, knackeBis, laufHinein, raeumeAus, ruesteAus, runde, rundeMitAlien, takte, zeige } from './jagd-hilfe.js';
import { mit } from './jagd-bots-hilfe.js';
import { bis, spieler, stufe } from './jagd-spiele-hilfe.js';
import { ZU, bewaffne, istZu, oeffne, type Zumachbar } from './jagd-waffen-hilfe.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const zumachen = (r: Runde): boolean => r.handeln(r.welt.alien.sitz, { art: 'zumachen' });
/** Hebt sie dort auf, wo sie liegt, wie es ein Finger täte. */
function hebeAuf(r: Runde, nr: number): void {
  const w = r.welt.waffen.find((e) => e.durchgang === nr)!;
  handUeber(r, w);
  assert.ok(greife(r, w));
  for (let i = 0; i < TAKT && !r.welt.alien.waffe; i++) r.schritt();
  assert.equal(r.welt.alien.waffe?.art, w.art);
}
/** Macht ihn ganz zu, mit einem geübten Spieler. */
function machZu(r: Runde, nr: number): void {
  bewaffne(r, nr);
  assert.ok(zumachen(r));
  const spiele = spieler(r);
  bis(r, () => istZu(r, nr), spiele);
}

describe('Wo sie liegt', () => {
  it('gegenüber: jeder Platz ist frei, im Haus, am anderen Ende und ihr eigener', () => {
    assert.deepEqual(ZU.map(([, waffe]) => waffe).sort(), [...WAFFENSPIELE].sort(), 'jeder Ausgang eine andere');
    const frei: Punkt[] = [];
    for (let x = INNEN.x0 + 1; x < GARAGE.x1; x++) for (let z = INNEN.z0 + 1; z < TERRARIENRAUM.z1; z++) if (raumBei(x, z) && !imWildgarten({ x, z }) && istFrei(x, 0, z, HAUS, 1.1) && !imKarton({ x, y: 0, z })) frei.push({ x, z });
    for (const [art, waffe] of ZU) {
      const p = WAFFENPLAETZE[waffe], ort = ausgangOrt(ausgang(art)), hoechstens = Math.max(...frei.map((q) => weit(q, ort)));
      assert.ok(istFrei(p.x, 0, p.z, HAUS, 1) && raumBei(p.x, p.z) && bisKarton(p) > 2, `${waffe} liegt nicht frei`);
      assert.ok(weit(p, ort) >= 40 && weit(p, ort) >= 0.85 * hoechstens, `${waffe}: ${weit(p, ort).toFixed(0)} von ${hoechstens.toFixed(0)} m`);
      for (const [, andere] of ZU) assert.ok(andere === waffe || weit(p, WAFFENPLAETZE[andere]) > 3, `${waffe} neben ${andere}`);
    }
  });

  it('von jedem Ausgang kommt die Hand hin und hebt sie auf', () => {
    for (const [art] of ZU) {
      const r = rundeMitAlien(1);
      raeumeAus(r);
      r.welt.alien.griffPause = 0;
      const nr = oeffne(r, art), w = r.welt.waffen[0]!;
      handUeber(r, STATIONEN[w.art]);
      zeige(r, w);
      takte(r, 16 * TAKT);
      assert.ok(weit(r.welt.alien.hand, w) < 0.1, `${art}: ${JSON.stringify(r.welt.alien.hand)}`);
      hebeAuf(r, nr);
    }
  });

  it('erscheint, sobald ihr Ausgang aufgeht, je offenem einer eine, und nur das Alien hört davon', () => {
    const r = rundeMitAlien(2);
    assert.equal(r.welt.waffen.length, 0);
    oeffne(r, 'klappe'); oeffne(r, 'luke');
    takte(r, 3);
    assert.deepEqual(r.welt.waffen.map((w) => [w.art, w.lage, w.x, w.z]), (['magnet', 'nagler'] as const).map((w) => [w, 'liegt', WAFFENPLAETZE[w].x, WAFFENPLAETZE[w].z]));
    const hoert = (sitz: number): string[] => r.sichtFuer(sitz, 0).ereignisse.map((e) => e.art);
    assert.equal(hoert(0).filter((a) => a === 'waffeDa').length, 2);
    assert.ok(!hoert(1).includes('waffeDa'));
  });

  it('für einen Ausgang ohne Waffe gibt es keine: Der bleibt offen', () => {
    const tafel = WAFFE_FUER as Partial<Record<AusgangArt, string>>, sonst = tafel.klappe;
    delete tafel.klappe;
    try {
      const r = rundeMitAlien(1), nr = oeffne(r, 'klappe');
      takte(r, 5);
      assert.deepEqual([r.welt.waffen, r.welt.durchgaenge[nr]!.zustand], [[], 'offen']);
      assert.equal(vorOffenem({ hand: ausgangOrt(nr), ...r.welt }), null);
    } finally { Object.assign(tafel, { klappe: sonst }); }
  });
});

describe('In der Hand', () => {
  const FREI = { x: 43, z: 10 };
  it('fängt es niemanden: Tippen legt sie ab, auch auf einen Menschen, und dann greift es nach ihm', () => {
    const r = rundeMitAlien(2), nr = oeffne(r, 'klappe'), f = r.welt.menschen[0]!;
    raeumeAus(r);
    hebeAuf(r, nr);
    handUeber(r, FREI);
    takte(r, 3);
    versetze(f, { ...FREI, y: 0 });
    takte(r, 5);
    assert.deepEqual([r.welt.alien.traegt, r.welt.alien.waffe?.art], [null, 'magnet'], 'von selbst packt sie nicht zu');
    assert.ok(greife(r, f));
    takte(r, 1);
    assert.equal(r.welt.alien.waffe, null);
    assert.equal(r.welt.waffen[0]!.lage, 'liegt');
    takte(r, TAKT);
    assert.equal(r.welt.alien.traegt?.id, f.id);
  });

  it('geht es langsamer, aber überallhin, und sie fällt nie in den Schuhkarton oder in ein Möbel', () => {
    const r = rundeMitAlien(1), nr = oeffne(r, 'klappe');
    raeumeAus(r);
    hebeAuf(r, nr);
    handUeber(r, { x: 40, z: 10 });
    zeige(r, { x: 64, z: 10 });
    takte(r, 20);
    const vorher = r.welt.alien.hand.x;
    takte(r, 20);
    assert.ok(Math.abs((r.welt.alien.hand.x - vorher) / (20 * DT) - ALIEN.handTempo * WAFFE.tempo) < 0.3, `${r.welt.alien.hand.x - vorher} m je Sekunde`);
    for (const p of [IM_KARTON, { x: 27, z: 42 }, { x: 12, z: 12 }, { x: 60, z: 10.5 }, { x: 74, z: 14 }]) {
      handUeber(r, p);
      assert.ok(greife(r, p));
      takte(r, 4);
      const w = r.welt.waffen[0]!;
      assert.equal(w.lage, 'liegt', JSON.stringify(p));
      assert.ok(istFrei(w.x, 0, w.z, HAUS, 0.6) && !imKarton({ ...w, y: 0 }) && weit(w, p) < 9, `${JSON.stringify(p)} → ${w.x} ${w.z}`);
      r.welt.alien.griffPause = 0;
      hebeAuf(r, nr);
    }
    assert.equal(drinnen(WAFFENPLAETZE.magnet), true);
  });

  it('jede trägt nur eines, und wer zu spät kommt, greift ins Leere', () => {
    const r = runde(4, 7, false, 2);
    while (r.welt.aliens.some((a) => a.pflicht)) r.schritt();
    raeumeAus(r);
    const [a, b] = r.welt.aliens as [Alien, Alien], nr = oeffne(r, 'fenster'), w = r.welt.waffen[0]!;
    for (const [i, x] of [a, b].entries()) { x.hand = { x: w.x + i, y: ALIEN.schweben, z: w.z }; x.handZiel = { x: w.x + i, z: w.z }; r.handeln(x.sitz, { art: 'greifen', x: w.x, z: w.z }); }
    takte(r, TAKT);
    assert.equal([a, b].filter((x) => x.waffe).length, 1);
    assert.equal(r.welt.waffen.filter((e) => e.durchgang === nr).length, 1);
  });

  it('eine Panne kann es damit nicht reparieren, ohne sie abzulegen', () => {
    const r = rundeMitAlien(1), nr = oeffne(r, 'klappe');
    hebeAuf(r, nr);
    r.welt.pannen.push({ spiel: 'suppe', seit: r.welt.zeit });
    handUeber(r, STATIONEN.suppe);
    assert.ok(r.handeln(0, { art: 'reparieren', spiel: 'suppe' }));
    assert.deepEqual([r.welt.alien.waffe, r.welt.waffen[0]!.lage], [null, 'liegt']);
  });
});

describe('Zumachen', () => {
  it('geht nur mit der passenden Waffe vor ihrem offenen Ausgang', () => {
    const r = rundeMitAlien(1), klappe = oeffne(r, 'klappe'), luke = oeffne(r, 'luke');
    handUeber(r, STATIONEN.magnet);
    assert.ok(!zumachen(r), 'ohne Waffe');
    bewaffne(r, klappe);
    handUeber(r, STATIONEN.nagler);
    assert.equal(vorOffenem({ hand: r.welt.alien.hand, ...r.welt }), luke);
    assert.deepEqual([waffePasst('magnet', luke), zumachen(r)], [false, false], 'am falschen');
    handUeber(r, { x: 43, z: 10 });
    assert.ok(!zumachen(r), 'zu weit weg');
    handUeber(r, STATIONEN.magnet);
    assert.ok(zumachen(r));
    assert.deepEqual([stufe(r), r.welt.alien.waffe?.art], ['geht', 'magnet'], 'sie bleibt in der Hand');
  });

  it('danach ist er zu und die Waffe weg, aber Schlüssel, Werkzeug und was man über ihn weiß bleiben, und er geht genauso wieder auf', () => {
    for (const [art] of ZU) {
      // Beim Weg durch die Luft bleibt der Käfig offen: siehe jagd-flieger.test.
      if (art === 'flieger') continue;
      const r = rundeMitAlien(2), f = r.welt.menschen[0]!;
      ruesteAus(r);
      const nr = oeffne(r, art), s = r.welt.durchgaenge[nr]!, vorher = { schluessel: { ...r.welt.schluessel }, werkzeuge: structuredClone(r.welt.werkzeuge), riegel: s.riegel, farbe: s.farbe };
      machZu(r, nr);
      assert.deepEqual([s.zustand, s.auf, s.fortschritt, s.drin, s.entdeckt, s.farbe], ['verriegelt', 0, 0, false, true, vorher.farbe], art);
      assert.equal(s.riegel, Math.max(1, vorher.riegel - WAFFE.morsch), 'beim zweiten Mal etwas schneller');
      assert.deepEqual([r.welt.schluessel, r.welt.werkzeuge], [vorher.schluessel, vorher.werkzeuge], art);
      assert.deepEqual([r.welt.waffen, r.welt.alien.waffe], [[], null], art);
      assert.deepEqual(gemeldet(r, 'ausgangZu').map((e) => e.durchgang), [nr]);
      assert.equal(r.sichtFuer(1).durchgaenge[nr]!.zustand, 'verriegelt', 'kein Fragezeichen');
      bis(r, () => stufe(r) === null);
      if (nr === GRABUNG.nr) continue;
      // Ihre Spur klebt daran. Vom anderen Ende des Hauses sieht das Alien nicht, ob er schon wieder offen ist, und die Spur verrät es auch nicht.
      assert.equal(r.sichtFuer(1).durchgaenge[nr]!.geflickt, true, art);
      const fern = WAFFENPLAETZE[WAFFE_FUER[art]!];
      r.welt.alien.hand = { ...fern, y: ALIEN.schweben }; zeige(r, r.welt.alien.hand); takte(r, 2);
      const zu = r.sichtFuer(0).durchgaenge[nr];
      s.zustand = 'offen';
      assert.deepEqual([r.sichtFuer(0).durchgaenge[nr], zu!.geflickt], [zu, true], art);
      s.zustand = 'verriegelt';
      // Derselbe Weg wie beim ersten Mal, ohne etwas zu suchen.
      r.welt.alien.hand = { x: 43, y: ALIEN.schweben, z: 30 }; zeige(r, r.welt.alien.hand);
      raeumeAus(r);
      const innen = AUSGAENGE.find((d) => d.nr === nr)!.a;
      versetze(f, innen);
      takte(r, 2);
      assert.ok(r.handeln(1, { art: 'tun' }), `${art}: mit ${WERKZEUG_FUER[art]} noch einmal ansetzen`);
      if (s.zustand === 'verriegelt' && !f.knack) { takte(r, 1); r.handeln(1, { art: 'tun' }); }
      knackeBis(r, [1], () => s.zustand === 'offen', 3000);
      assert.equal(s.zustand, 'offen', art);
    }
  });

  it('wer schon darin steckt, kommt hinaus und wer im Garten ist, weiter; hinein kommt danach keiner mehr', () => {
    const r = rundeMitAlien(3), [f, g, h] = r.welt.menschen;
    ruesteAus(r);
    const nr = oeffne(r, 'klappe'), innen = AUSGAENGE.find((d) => d.nr === nr)!, spiele = spieler(r);
    versetze(g!, { x: innen.b.x + 6, y: 0, z: innen.b.z - 1 });
    bewaffne(r, nr);
    assert.ok(zumachen(r));
    bis(r, () => r.welt.alien.pflicht!.fertigUm !== null, spiele);
    if (r.welt.durchgaenge[nr]!.zustand === 'offen') { versetze(f!, innen.a); beginneGang(f!, nr, false); }
    versetze(h!, innen.a);
    bis(r, () => r.welt.durchgaenge[nr]!.zustand === 'verriegelt', spiele);
    if (!f!.gang) { versetze(f!, innen.a); beginneGang(f!, nr, false); }
    assert.ok(f!.gang, 'steckt gerade darin');
    takte(r, 3 * TAKT);
    assert.ok(!f!.gang && !drinnen(f!), 'ist draußen');
    assert.ok(!drinnen(g!) && g!.ort === 'haus', 'läuft weiter durch den Garten');
    assert.ok(!laufHinein(r, h!, nr));
    assert.ok(!h!.gang && drinnen(h!), 'steht vor einem verschlossenen');
  });

  it('nach kurzer Pause gibt es für denselben Ausgang wieder eine', () => {
    const r = rundeMitAlien(1), nr = oeffne(r, 'gitter');
    machZu(r, nr);
    const um = r.welt.zeit;
    oeffne(r, 'gitter');
    assert.equal(r.welt.waffen.length, 0);
    bis(r, () => r.welt.waffen.length > 0);
    assert.ok(Math.abs(r.welt.zeit - um - WAFFE.wieder) < 2 * DT, `${r.welt.zeit - um} s`);
    assert.deepEqual([r.welt.waffen[0]!.x, r.welt.waffen[0]!.lage], [WAFFENPLAETZE.schweiss.x, 'liegt']);
  });

  it('bricht es ab, ist er noch offen und die Waffe noch in der Hand, und das darf es sofort', () => {
    const r = rundeMitAlien(1), nr = oeffne(r, 'abfluss');
    bewaffne(r, nr);
    assert.ok(zumachen(r));
    bis(r, () => stufe(r) === 'weg');
    r.schritt();
    assert.ok(r.handeln(0, { art: 'aufhoeren' }));
    bis(r, () => stufe(r) === null);
    assert.deepEqual([r.welt.durchgaenge[nr]!.zustand, r.welt.alien.waffe?.art, r.welt.waffen[0]!.lage], ['offen', 'pfropfen', 'hand']);
    assert.ok(zumachen(r), 'und gleich noch einmal');
  });

  it('verschiebt nicht, wann als Nächstes etwas kaputtgeht', () => {
    const wann = (mit: boolean): number => {
      const r = rundeMitAlien(1, 11), nr = oeffne(r, 'klappe');
      if (mit) machZu(r, nr);
      return bis(r, () => r.welt.pannen.length > 0).welt.zeit;
    };
    assert.ok(Math.abs(wann(true) - wann(false)) < WEG.dauer.geht + WAFFE.hoechstens + WEG.dauer.kommt + 2);
  });
});

describe('Wer was sieht', () => {
  it('ein Mensch nur, was in seinem Zimmer liegt oder in einer Hand ist; das Alien jede, bis es sich umdreht', () => {
    const r = rundeMitAlien(2), nr = oeffne(r, 'klappe'), [f, g] = r.welt.menschen, p = WAFFENPLAETZE.magnet;
    raeumeAus(r);
    versetze(f!, { x: p.x + 6, y: 0, z: p.z }); versetze(g!, { x: 43, y: 0, z: 10 });
    const sieht = (sitz: number): string[] => r.sichtFuer(sitz).waffen.map((w) => w.art);
    assert.deepEqual([sieht(0), sieht(1), sieht(2)], [['magnet'], ['magnet'], []]);
    hebeAuf(r, nr);
    assert.deepEqual([sieht(0), sieht(1), sieht(2)], [['magnet'], ['magnet'], ['magnet']]);
    assert.equal(r.sichtFuer(2).alien.waffe?.art, 'magnet');
    handUeber(r, STATIONEN.magnet);
    assert.ok(zumachen(r));
    const s = r.sichtFuer(0);
    assert.deepEqual([s.waffen, s.alien.waffe?.art, s.durchgaenge[nr]!.zustand], [[], 'magnet', 'offen'], 'nur den Ausgang vor sich');
  });

  it('das Alien weiß von einem offenen Ausgang, sobald seine Waffe daliegt, und erfährt sonst nichts Neues', () => {
    const r = rundeMitAlien(1);
    handUeber(r, { x: 6, z: 42 });
    takte(r, 2);
    const nr = ausgang('klappe'), s = r.welt.durchgaenge[nr]!;
    Object.assign(s, { zustand: 'verriegelt', auf: 0, fortschritt: 0.5, drin: true });
    assert.deepEqual([r.sichtFuer(0).durchgaenge[nr]!.fortschritt, r.sichtFuer(0).durchgaenge[nr]!.drin], [0, false], 'was dort geschieht, sieht es von hier nicht');
    oeffne(r, 'klappe');
    assert.equal(r.sichtFuer(0).durchgaenge[nr]!.zustand, 'offen');
  });
});

describe('Der Bot', () => {
  /** Ein Alien-Bot allein im Haus: alle Menschen im Schuhkarton, dieser Ausgang ist offen. */
  function allein(art: Zumachbar, startwert: number, nutzt: boolean): { r: Runde; nr: number } {
    const r = runde(2, startwert, true);
    mit(r, 'mittel');
    while (r.welt.alien.pflicht) r.schritt();
    for (const s of r.sitze) if (s.rolle === 'mensch') r.setzeBot(s.nr, false);
    for (const f of r.welt.menschen) versetze(f, IM_KARTON);
    const probe = neuerWaffenplan();
    assert.equal(probe.lohnt.size, 0);
    const chance = WAFFENBOT.nutzt as Record<string, number>, sonst = chance.mittel;
    chance.mittel = nutzt ? 1 : 0;
    try { const nr = oeffne(r, art); bis(r, () => istZu(r, nr) || r.welt.zeit > 150); return { r, nr }; } finally { chance.mittel = sonst!; }
  }
  it('holt die Waffe und macht jeden Ausgang zu, wenn er will, und lässt es sonst bleiben', () => {
    for (const [i, [art]] of ZU.entries()) {
      const { r, nr } = allein(art, 20 + i, true);
      assert.ok(istZu(r, nr), `${art} nach ${r.welt.zeit.toFixed(0)} s`);
    }
    const { r, nr } = allein('klappe', 5, false);
    assert.deepEqual([r.welt.durchgaenge[nr]!.zustand, r.welt.waffen[0]!.lage], ['offen', 'liegt']);
  });
});
