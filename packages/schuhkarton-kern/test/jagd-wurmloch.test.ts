/** Das Wurmloch am kleinen Planeten: hinauf auf den Tisch, den Sternring ansetzen und stellen, hinein und frei; und solange eine Inkursion läuft, geht gar nichts. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { STREICHE, WURMLOCH as LOCH, freieSicht, STATIONEN } from '../src/jagd/arena.js';
import { knackzug, neueKnackhand } from '../src/jagd/bots/knacker.js';
import { MENSCHEN } from '../src/jagd/bots/werte.js';
import { MARKENTREFFER, daneben, kurzum, marken, sternwinkel } from '../src/jagd/knack/marken.js';
import { leseAktion } from '../src/jagd/protokoll.js';
import { Runde } from '../src/jagd/runde.js';
import { PLANETARIUM, WURMLOCHRING } from '../src/jagd/terrarienraum.js';
import { lageVon } from '../src/jagd/fliegerlage.js';
import { istRing, kannKnacken, vorDurchgang, vorStreich, wirkungVonTun, type TunLage } from '../src/jagd/tun.js';
import type { KnackSicht, MarkenAufgabe, Mensch, Pannenart } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, KNACK, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { gemeldet, knackeBis, laufHinein, rundeMitAlien, ruesteAus, takte } from './jagd-hilfe.js';

const Z = KNACK.marken;
function davor(menschen: 1 | 2 = 2): { r: Runde; f: Mensch; stand: Runde['welt']['durchgaenge'][number] } {
  const r = rundeMitAlien(menschen), f = r.welt.menschen[0]!, stand = r.welt.durchgaenge[LOCH.nr]!;
  ruesteAus(r);
  Object.assign(r.welt.alien.hand, { x: 5, z: 5 });
  versetze(f, LOCH.a); r.schritt();
  return { r, f, stand };
}
const inkursion = (r: Runde, an: boolean): void => { r.welt.pannen = an ? [{ spiel: 'planet' as Pannenart, seit: r.welt.zeit }] : []; };

describe('Der Weg hinein', () => {
  it('der Ring sitzt ganz in der Scheibe, und wer davorsteht, steht am Ausgang und nicht am Hebel', () => {
    const { x, y, z, r } = WURMLOCHRING, P = PLANETARIUM;
    assert.ok(Math.abs(x - P.x) + r < P.glas && y - r > P.boden && y + r < P.hoehe && Math.abs(z - (P.z - P.glas)) < 1e-9);
    const { f } = davor();
    assert.equal(vorDurchgang(f)?.nr, LOCH.nr);
    assert.equal(vorStreich(f), null);
    assert.ok(Math.hypot(P.hebel.x - LOCH.a.x, P.hebel.z - LOCH.a.z) > 1.3);
  });
  it('erst der Ring, dann die Schlösser, zuletzt das Stellen; offen läuft man hinein und ist frei', () => {
    const { r, f, stand } = davor(), ring = r.welt.werkzeuge.find((w) => w.art === 'sternring')!;
    stand.drin = false; r.welt.werkzeuge = r.welt.werkzeuge.filter((w) => w !== ring);
    assert.ok(r.handeln(f.sitz, { art: 'tun' }));
    knackeBis(r, [f.sitz], () => stand.auf === stand.riegel - 1);
    takte(r, 3);
    assert.ok(istRing(stand) && !kannKnacken(stand, r.welt) && f.zustand !== 'knackt', 'Ohne Ring bleibt das letzte Schloss zu.');
    r.welt.werkzeuge.push(ring);
    assert.ok(r.handeln(f.sitz, { art: 'tun' }) && stand.drin);
    r.schritt();
    assert.ok(r.handeln(f.sitz, { art: 'tun' }));
    takte(r, 2);
    assert.equal(f.knack?.aufgabe.art, 'marken');
    knackeBis(r, [f.sitz], () => stand.zustand === 'offen');
    takte(r, 3 * TAKT);
    assert.ok(!r.welt.menschen.includes(f) || f.ort === 'frei', 'Er ist frei, ohne Gartentor.');
    const g = r.welt.menschen.find((m) => m !== f && m.ort === 'haus')!;
    versetze(g, LOCH.a); r.schritt();
    assert.ok(laufHinein(r, g, LOCH.nr), 'Der Nächste läuft einfach hinein.');
    takte(r, 3 * TAKT);
    assert.equal(gemeldet(r, 'entkommen').length, 2);
    assert.deepEqual(gemeldet(r, 'ausbruch').map((e) => e.durchgang), [LOCH.nr, LOCH.nr], 'Daran erkennt das Gerät, welcher Film läuft, und jeder nur einmal.');
  });
  it('das Alien steht mit dem Faden davor, und nichts ist dazwischen', () => {
    assert.ok(freieSicht(STATIONEN.faden, { ...LOCH.a }) && Math.hypot(STATIONEN.faden.x - LOCH.a.x, STATIONEN.faden.z - LOCH.a.z) < 4);
  });
});

describe('Ring und Hebel nebeneinander', () => {
  const HEBEL = STREICHE.find((s) => s.spiel === 'planet')!;
  /** Was ein Druck hier täte, bei Ring in der Tasche und allen Schlüsseln. */
  const tat = (r: Runde, f: Mensch, ort: { x: number; y: number; z: number }) => {
    versetze(f, ort); r.schritt();
    return wirkungVonTun({ figur: f, kreatur: null, fisch: null, kaesten: r.welt.kaesten, durchgaenge: r.welt.durchgaenge, schluessel: r.sichtFuer(f.sitz).schluessel, werkzeuge: r.welt.werkzeuge, streiche: STREICHE.map(() => ({ bereit: true })), terrarium: { bereit: false, besetzt: false }, flitzer: null, dach: false, eimer: false, durstig: false, flieger: lageVon(r.sichtFuer(f.sitz).flieger, r.welt.zeit) } as unknown as TunLage);
  };
  it('am Hebel zieht man den Hebel, vor dem Ring setzt man den Ring an', () => {
    const { r, f, stand } = davor();
    for (const zustand of ['verriegelt', 'offen'] as const) {
      stand.zustand = zustand; stand.drin = zustand === 'offen';
      assert.deepEqual(tat(r, f, HEBEL), { art: 'streich', nr: HEBEL.nr }, `am Hebel, ${zustand}`);
    }
    stand.zustand = 'verriegelt'; stand.drin = false;
    assert.equal(tat(r, f, LOCH.a)?.art, 'ansetzen');
  });
});

describe('Während der Inkursion', () => {
  it('lässt sich nichts ansetzen und nichts knacken, wer daran ist, hört auf, und danach geht es weiter, wo man war', () => {
    const { r, f, stand } = davor();
    assert.ok(r.handeln(f.sitz, { art: 'tun' }));
    knackeBis(r, [f.sitz], () => stand.auf === 1);
    inkursion(r, true); takte(r, 2);
    assert.deepEqual([f.zustand, stand.gesperrt, r.sichtFuer(1).durchgaenge[LOCH.nr]!.gesperrt, stand.auf], ['steht', true, true, 1]);
    assert.ok(!r.handeln(f.sitz, { art: 'tun' }));
    stand.drin = false;
    assert.ok(!r.handeln(f.sitz, { art: 'tun' }), 'Auch der Ring hält nicht.');
    inkursion(r, false); takte(r, 2);
    assert.deepEqual([stand.gesperrt, r.sichtFuer(1).durchgaenge[LOCH.nr]!.gesperrt], [undefined, undefined]);
    assert.ok(r.handeln(f.sitz, { art: 'tun' }) && stand.drin);
  });
  it('kommt auch niemand hindurch, wenn er schon offen ist', () => {
    const { r, f, stand } = davor();
    stand.zustand = 'offen';
    inkursion(r, true); takte(r, 2);
    for (let i = 0; i < 20; i++) { r.handeln(f.sitz, { art: 'laufen', x: 0, z: 1, springen: false }); r.schritt(); }
    const drin = (): number | undefined => f.gang?.nr;
    assert.equal(drin(), undefined);
    inkursion(r, false);
    for (let i = 0; i < 20 && drin() === undefined; i++) { r.handeln(f.sitz, { art: 'laufen', x: 0, z: 1, springen: false }); r.schritt(); }
    assert.equal(drin(), LOCH.nr);
  });
  it('alle anderen Ausgänge kümmert das nicht', () => {
    const { r } = davor();
    inkursion(r, true); takte(r, 2);
    assert.deepEqual(r.welt.durchgaenge.filter((d) => d.gesperrt).map((d) => d.nr), [LOCH.nr]);
    assert.ok(STREICHE.length > 0);
  });
});

describe('Den Sternring stellen', () => {
  const neu = (s: number): MarkenAufgabe => marken.neu(zufallAus(s), 5);
  it('es gibt je Blick nur eine Stellung: Keine andere Drehung bringt alle drei Marken auf einen Stern', () => {
    for (let w = 0.4; w < 2 * Math.PI - 0.4; w += 0.01) assert.ok(Z.bild.some((m) => Math.min(...Z.bild.map((s) => Math.abs(kurzum(m + w - s)))) > Z.genau), w.toFixed(2));
  });
  it('dreimal richtig losgelassen sitzt er; die Sterne laufen dabei ohne Sprung weiter, andersherum und schneller', () => {
    for (let s = 1; s <= 20; s++) {
      const a = neu(s);
      let um = 6;
      for (let i = 0; i < MARKENTREFFER; i++) {
        const tempo = a.tempo, vorher = sternwinkel(a, um);
        assert.ok(Math.abs(marken.anteil(a) - i / MARKENTREFFER) < 1e-9);
        assert.equal(marken.zug(a, { spiel: 'marken', um, winkel: kurzum(vorher + 0.9 * Z.genau) }, um), 'gut');
        assert.ok(Math.abs(kurzum(sternwinkel(a, um) - vorher)) < 1e-9);
        if (i < MARKENTREFFER - 1) assert.ok(Math.sign(a.tempo) === -Math.sign(tempo) && Math.abs(a.tempo) > Math.abs(tempo));
        assert.equal(marken.zug(a, { spiel: 'marken', um, winkel: 0 }, um + 0.1), 'nichts', 'gleich danach zählt noch nichts');
        um += 1;
      }
      assert.equal(marken.anteil(a), 1);
    }
  });
  it('daneben summt er: Das Alien hört es, verloren ist nichts, und gesperrt wird auch nicht', () => {
    const { r, f, stand } = davor();
    Object.assign(stand, { auf: stand.riegel - 1 });
    assert.ok(r.handeln(f.sitz, { art: 'tun' })); takte(r, 2);
    const a = f.knack!.aufgabe as MarkenAufgabe, { gesperrtBis } = f.knack!;
    Object.assign(r.welt.alien.hand, { x: LOCH.a.x, z: LOCH.a.z - ALIEN.schweben });
    const um = r.welt.zeit, winkel = kurzum(sternwinkel(a, um) + 1);
    assert.ok(daneben(a, winkel, um) > Z.genau);
    assert.ok(r.handeln(f.sitz, { art: 'knack', nr: f.knack!.nr + 1, zug: { spiel: 'marken', um, winkel } }));
    assert.deepEqual([a.treffer, a.summtUm !== null, f.lautBis > r.welt.zeit, f.knack!.gesperrtBis], [0, true, true, gesperrtBis]);
  });
  it('das Protokoll nimmt den Zug an und keinen Unsinn', () => {
    const lies = (zug: unknown): unknown => leseAktion({ art: 'knack', nr: 1, zug });
    assert.ok(lies({ spiel: 'marken', winkel: -3, um: 4 }));
    for (const winkel of [4, NaN, 'x', undefined]) assert.equal(lies({ spiel: 'marken', winkel, um: 4 }), null);
  });
  it('Bots schaffen es in jeder Stärke, mal mit einem Summen dazwischen', () => {
    for (const st of Object.values(MENSCHEN)) {
      let summt = 0;
      for (let s = 1; s <= 40; s++) {
        const zufall = zufallAus(s), a = marken.neu(zufall, 0), h = neueKnackhand(), sicht: KnackSicht = { ziel: { art: 'ausgang', nr: LOCH.nr }, aufgabe: a, nr: 0, gesperrtBis: 0 };
        let t = 0;
        for (; t < 20 && marken.anteil(a) < 1; t += 1 / TAKT) { const z = knackzug(h, sicht, t, st, zufall); if (z?.spiel === 'marken' && marken.zug(a, z, t) === 'laut') summt++; }
        assert.ok(marken.anteil(a) === 1 && t > 1, `${t}`);
      }
      assert.ok(summt < 60);
    }
  });
});

describe('Computergegner am Wurmloch', () => {
  it('warten nicht vor der gesperrten Scheibe und gehen hinein, sobald die Zeit zurück ist', () => {
    const r = new Runde({ startwert: 3, sitze: [{ rolle: 'alien', name: 'Alien', bot: false }, { rolle: 'mensch', name: 'Bot', bot: true }] });
    const f = r.welt.menschen[0]!, stand = r.welt.durchgaenge[LOCH.nr]!;
    ruesteAus(r);
    for (const d of r.welt.durchgaenge) if (d !== stand && d.zustand !== 'zu') d.zustand = 'zu';
    Object.assign(stand, { zustand: 'offen', drin: true });
    Object.assign(r.welt.alien.hand, { x: 5, z: 5 });
    versetze(f, { ...LOCH.a, z: LOCH.a.z - 0.4 });
    const halte = (sekunden: number): void => { for (let i = 0; i < sekunden * TAKT; i++) { inkursion(r, true); r.welt.alien.pflicht = null; r.schritt(); } };
    // Nach wenigen Sekunden wäre er noch auf dem Weg: Ohne die Sperre im Kopf steht er erst dann wieder davor.
    halte(12);
    assert.ok(f.gang === null && Math.hypot(f.x - LOCH.a.x, f.z - LOCH.a.z) > 0.8, `steht noch davor: ${f.x} ${f.z}`);
    inkursion(r, false);
    for (let i = 0; i < 90 * TAKT && f.ort === 'haus' && r.welt.menschen.includes(f); i++) r.schritt();
    assert.ok(gemeldet(r, 'entkommen').length === 1, `noch im Haus bei ${f.x} ${f.y} ${f.z}`);
  });
});
