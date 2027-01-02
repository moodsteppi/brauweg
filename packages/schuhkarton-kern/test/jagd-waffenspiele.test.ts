/** Die zehn Spiele beim Zumachen: Jedes lässt sich lösen, keines zu schnell, und nach zwölf Sekunden ist Schluss. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Runde } from '../src/jagd/runde.js';
import { leseAktion } from '../src/jagd/protokoll.js';
import { drift, getroffen, sporenziel } from '../src/jagd/spiele/waffen/algen.js';
import { klafft } from '../src/jagd/spiele/waffen/harpune.js';
import { fadenort, hakenort, vorhalt } from '../src/jagd/spiele/waffen/netz.js';
import { entfernt } from '../src/jagd/spiele/waffen/gemeinsam.js';
import { blasdauer, blase } from '../src/jagd/spiele/waffen/kaugummi.js';
import { nahthoehe } from '../src/jagd/spiele/waffen/schweiss.js';
import { neueAufgabe, spielFertig, spielSchritt, spielZug } from '../src/jagd/spiele/index.js';
import type { WaffenArt, Waffenaufgabe } from '../src/jagd/typen.js';
import { DT, SPIEL, TAKT, WAFFE, WAFFENSPIELE, WEG } from '../src/jagd/werte.js';
import { zugMitWaffe } from '../src/jagd/bots/waffen.js';
import { WAFFENBOT } from '../src/jagd/bots/werte.js';
import { zufallAus } from '../src/zufall.js';
import { gemeldet, rundeMitAlien } from './jagd-hilfe.js';
import { bis, eigen, spieler, stufe } from './jagd-spiele-hilfe.js';
import { ZU, bewaffne, istZu, oeffne, waffenzug, type Zumachbar } from './jagd-waffen-hilfe.js';

/** Das Alien hat eben angelegt, und das Spiel beginnt. */
function vor(art: Zumachbar, ab = 1): { r: Runde; nr: number } {
  const r = rundeMitAlien(1, ab), nr = oeffne(r, art);
  bewaffne(r, nr);
  assert.ok(r.handeln(0, { art: 'zumachen' }));
  bis(r, () => stufe(r) === 'weg');
  return { r, nr };
}
/** Sekunden vom ersten Bild, bis der Ausgang zu ist. */
function dauer({ r, nr }: { r: Runde; nr: number }, jeTakt: () => void): number {
  const ab = r.welt.zeit;
  bis(r, () => istZu(r, nr), jeTakt);
  return r.welt.zeit - ab;
}
const neu = (art: WaffenArt, startwert: number): Waffenaufgabe => neueAufgabe(art, zufallAus(startwert * 31), 0) as Waffenaufgabe;

it('die Naht ist nie nur auf dem Bildschirm fertig: Was gerundet wie das Ende aussieht, ist es auch', () => {
  // In diesen Schritten ergeben fünfzig Stück genau 1, nur nicht im Rechner.
  for (const schritt of [1 / 15, 0.05, 0.0171, 0.033, 0.0667]) {
    const a = neu('schweiss', 3);
    assert.ok(a.art === 'schweiss');
    for (let zeit = 1; zeit < 9 && !spielFertig(a); zeit += schritt) {
      spielZug(a, { spiel: 'schweiss', x: a.weit, y: nahthoehe(a, a.weit), um: zeit }, zeit);
      assert.equal(spielFertig({ ...a, weit: Math.round(a.weit * 1000) / 1000 }), spielFertig(a), `Schritt ${schritt}: ${a.weit}`);
    }
    assert.ok(spielFertig(a));
  }
});

describe('Jede der zehn', () => {
  for (const [art, waffe] of ZU) {
    it(`${waffe}: gut gespielt in ein paar Sekunden, auch über eine langsame Leitung`, (t) => {
      const zeiten: number[] = [];
      for (let s = 1; s <= 4; s++) for (const leitung of [0, 3]) { const lage = vor(art, s); zeiten.push(dauer(lage, spieler(lage.r, { leitung }))); }
      t.diagnostic(`${waffe}: ${zeiten.map((z) => z.toFixed(1)).join(' ')} s`);
      assert.ok(zeiten.every((z) => z >= WAFFE.mindestens - DT && z <= 6.5), zeiten.join(' '));
    });
    it(`${waffe}: auch wer in jedem Takt perfekt schießt, ist nicht schneller als erlaubt`, () => {
      const lage = vor(art, 9), { r } = lage;
      let nr = 0;
      const schnell = dauer(lage, () => { const a = eigen(r)?.aufgabe as Waffenaufgabe | undefined, zug = a && waffenzug(a, r.welt.zeit, 99); if (zug) r.handeln(0, { art: 'spiel', nr: ++nr, zug }); });
      assert.ok(schnell >= WAFFE.mindestens - DT, `${schnell} s`);
    });
    it(`${waffe}: wer gar nichts tut, hat nach ${WAFFE.hoechstens} s getroffen`, () => {
      const lage = vor(art, 3), z = dauer(lage, () => {});
      assert.ok(Math.abs(z - WAFFE.hoechstens) <= 2 * DT, `${z} s`);
      assert.deepEqual(gemeldet(lage.r, 'spielFertig').at(-1)!.schnell, false, 'und bekommt nichts extra dafür');
      const um = lage.r.welt.zeit;
      bis(lage.r, () => stufe(lage.r) === null);
      assert.ok(Math.abs(lage.r.welt.zeit - um - WAFFE.danach - WEG.dauer.kommt) <= 2 * DT, 'sieht noch zu und dreht sich um');
    });
    it(`${waffe}: Bots brauchen so lange wie Menschen, und Schüsse ins Blaue lösen es nicht`, () => {
      const zufall = zufallAus(77);
      for (const [staerke, [von, hoechstens]] of Object.entries(WAFFENBOT.spiel)) for (let s = 1; s <= 6; s++) {
        const a = neu(waffe, s), sp = { ab: 0.8, dauer: (von + hoechstens) / 2, zuletzt: 0 };
        let zeit = 0;
        while (!spielFertig(a) && zeit < WAFFE.hoechstens) {
          zeit += 2 * DT;
          spielSchritt(a, zeit);
          const zug = zeit > sp.ab ? zugMitWaffe(a, sp, zeit, false, zufall) : null;
          if (zug) { spielZug(a, zug, zeit); sp.zuletzt = zeit; }
        }
        assert.ok(spielFertig(a) && zeit > von * 0.7 && zeit < hoechstens + 3, `${staerke}, Startwert ${s}: ${zeit.toFixed(1)} s`);
      }
      const a = neu(waffe, 5);
      for (let zeit = 0.5; zeit < 6; zeit += Math.max(0.5, SPIEL[waffe].abstand)) spielZug(a, { spiel: waffe, x: zufall(), y: zufall(), um: zeit }, zeit);
      assert.ok(!spielFertig(a));
    });
    it(`${waffe}: Auch ein Bot, der viel zu schnell ist, kommt nach dem letzten Treffer nicht ins Stolpern`, () => {
      // Ist der letzte Schuss noch unterwegs, gibt es kein Ziel mehr. Fragte er trotzdem danach, riss das die ganze Runde mit.
      const zufall = zufallAus(5), a = neu(waffe, 2), sp = { ab: 0, dauer: 0.01, zuletzt: -9 };
      for (let zeit = DT; zeit < WAFFE.hoechstens && !spielFertig(a); zeit += DT) {
        spielSchritt(a, zeit);
        zugMitWaffe(a, sp, zeit, true, zufall);
        const zug = zugMitWaffe(a, sp, zeit, false, zufall);
        if (zug) spielZug(a, zug, zeit);
      }
    });
  }
});

describe('Einzelheiten', () => {
  it('daneben sperrt kurz, und danach geht es weiter', () => {
    const { r } = vor('klappe', 2);
    const a = eigen(r)!.aufgabe as Extract<Waffenaufgabe, { art: 'magnet' }>;
    assert.equal(a.art, 'magnet');
    r.schritt(); r.schritt(); r.schritt(); r.schritt(); r.schritt(); r.schritt(); r.schritt();
    const gut = waffenzug(a, r.welt.zeit, 99)!;
    assert.ok(r.handeln(0, { art: 'spiel', nr: 1, zug: { ...gut, x: gut.x > 0.5 ? gut.x - 0.4 : gut.x + 0.4 } }));
    assert.ok(eigen(r)!.sperre > 0);
    assert.ok(!r.handeln(0, { art: 'spiel', nr: 2, zug: gut }), 'gesperrt');
    for (let i = 0; i < WEG.sperre * TAKT + 1; i++) r.schritt();
    assert.ok(r.handeln(0, { art: 'spiel', nr: 3, zug: waffenzug(a, r.welt.zeit, 99)! }));
    assert.equal((eigen(r)!.aufgabe as typeof a).treffer, 1);
  });
  it('Netzwerfer: Jeder Haken lässt sich treffen, und geradeaus gezielt fast keiner', () => {
    for (let s = 1; s <= 20; s++) {
      const a = neu('netz', s) as Extract<Waffenaufgabe, { art: 'netz' }>;
      assert.deepEqual([[0, 2], [1, 3]].map((p) => p.every((h) => Math.floor(a.reihe.indexOf(h) / 2) === Math.floor(a.reihe.indexOf(p[0]!) / 2))), [true, true], 'zwei Fäden über Kreuz');
      for (const h of a.reihe) {
        const ziel = vorhalt(a, hakenort(h));
        assert.ok(ziel.x >= 0 && ziel.x <= 1 && ziel.y >= 0 && ziel.y <= 1 && entfernt(fadenort(a, ziel, 1), hakenort(h)) < 0.01, `Haken ${h}: ${JSON.stringify(ziel)}`);
        if (h < 2) assert.ok(entfernt(fadenort(a, hakenort(h), 1), hakenort(h)) > SPIEL.netz.trifft, 'die oberen verlangen Vorhalt');
      }
    }
  });
  it('Froststrahler: Was zuerst fror, taut zuerst wieder', () => {
    const a = neu('frost', 1) as Extract<Waffenaufgabe, { art: 'frost' }>;
    spielZug(a, { spiel: 'frost', x: 0.1, y: 0.125, um: 1 }, 1);
    assert.equal(a.eis[0], 1);
    spielSchritt(a, 1 + SPIEL.frost.taut + 0.1);
    assert.equal(a.eis[0], null);
  });
  it('Schwerkraftkanone: Woanders losgelassen, schwebt der Brocken zurück', () => {
    const a = neu('schwerkraft', 1) as Extract<Waffenaufgabe, { art: 'schwerkraft' }>;
    spielZug(a, waffenzug(a, 1, 99)!, 1);
    assert.ok(a.haelt);
    spielZug(a, { spiel: 'schwerkraft', x: 0.1, y: 0.9, um: 2 }, 2);
    assert.deepEqual([a.haelt, a.weg.some(Boolean)], [null, false]);
  });
  it('Pömpelharpune: Zu ist zu spät. Es haftet, wer im Fallen schießt, und mit jedem Saugnapf fliegt der Deckel niedriger', () => {
    for (let s = 1; s <= 20; s++) {
      const a = neu('harpune', s) as Extract<Waffenaufgabe, { art: 'harpune' }>, luft = a.takte[0]!, stelle = a.stellen[0]!, { flug, liegt, trifft } = SPIEL.harpune, zu = a.ab + luft;
      const haftet = (zeit: number, ort = stelle): boolean => spielZug(structuredClone(a), { spiel: 'harpune', ...ort, um: zeit }, zeit) === 'gut';
      assert.deepEqual([haftet(zu - flug / 2), haftet(zu + liegt - flug / 2), haftet(zu - luft / 2 - 0.05)], [true, false, false], `Startwert ${s}`);
      assert.ok(!haftet(zu - flug / 2, { x: stelle.x > 0.5 ? stelle.x - 1.5 * trifft : stelle.x + 1.5 * trifft, y: stelle.y }), 'daneben');
      for (let i = 1; i < 3; i++) assert.ok(entfernt(a.stellen[i]!, a.stellen[i - 1]!) > 2 * trifft, 'nicht zweimal auf dieselbe Stelle');
      const hoch = (fest: number): number => klafft({ ...a, fest }, a.ab + luft / 2);
      assert.ok(hoch(0) > hoch(1) && hoch(1) > hoch(2) && hoch(2) > SPIEL.harpune.drueckt, 'und bleibt doch ein Hindernis');
    }
  });
  it('Kaugummikanone: So groß wie das Loch sitzt sie, kleiner fällt sie hindurch, größer platzt sie, und wer nicht loslässt, dem platzt sie auch', () => {
    const { passt, platzt, beginnt, gross, trifft } = SPIEL.kaugummi;
    for (let s = 1; s <= 20; s++) {
      const a = neu('kaugummi', s) as Extract<Waffenaufgabe, { art: 'kaugummi' }>;
      assert.deepEqual(a.loecher.map((l) => gross.findIndex((g) => l.r >= g.von && l.r <= g.bis)).sort(), [0, 1, 2], 'jede Größe einmal');
      for (const [nr, loch] of a.loecher.entries()) {
        const blaest = (r: number, ort = loch): string => {
          const b = structuredClone(a), ab = 1, um = ab + blasdauer(r);
          assert.equal(spielZug(b, { spiel: 'kaugummi', x: 0.5, y: 0.5, um: ab }, ab), 'weiter', 'zielen darf man noch beim Blasen');
          assert.ok(Math.abs(blase(b, um) - r) < 1e-9);
          const urteil = spielZug(b, { spiel: 'kaugummi', x: ort.x, y: ort.y, um }, um);
          assert.deepEqual([urteil === 'gut', b.voll[nr]], [b.letzte!.wie === 'sitzt', b.letzte!.wie === 'sitzt']);
          return b.letzte!.wie;
        };
        assert.deepEqual([blaest(loch.r), blaest(loch.r - passt * 0.9), blaest(loch.r + passt * 0.9)], ['sitzt', 'sitzt', 'sitzt'], `Startwert ${s}`);
        assert.deepEqual([blaest(Math.max(beginnt, loch.r - passt * 1.2)), blaest(loch.r + passt * 1.2)], ['durch', 'platzt'], `Startwert ${s}`);
        assert.equal(blaest(loch.r, { x: loch.x, y: loch.y - 1.1 * trifft, r: 0 }), 'daneben');
      }
      // Dieselbe Größe passt nie in zwei Löcher.
      const r = a.loecher.map((l) => l.r).sort((p, q) => p - q);
      assert.ok(r[1]! - r[0]! > passt / 2 && r[2]! - r[1]! > passt / 2);
      spielZug(a, { spiel: 'kaugummi', x: 0.5, y: 0.5, um: 1 }, 1);
      assert.equal(spielSchritt(a, 1 + blasdauer(platzt) - 0.05), 'nichts');
      assert.equal(spielSchritt(a, 1 + blasdauer(platzt)), 'falsch');
      assert.deepEqual([a.seit, a.geplatzt, a.voll], [null, 1, [false, false, false]]);
    }
  });
  it('Algenwerfer: Nur eine Blase nimmt die Spore mit, am Schlitz und ohne Vorhalten gegen die Strömung geht sie daneben', () => {
    const { schlitze, oben, drift: weit, trifft, flug, steigt, stromtakt } = SPIEL.algen;
    for (let s = 1; s <= 20; s++) {
      const a = neu('algen', s) as Extract<Waffenaufgabe, { art: 'algen' }>;
      let laengste = 0, war = a.ab, stark = 0;
      for (let t = a.ab; t < a.ab + 2 * stromtakt; t += DT) {
        for (const [nr, x] of schlitze.entries()) assert.equal(getroffen(a, { x: x - drift(a, t + flug), y: oben }, t), null, `Schlitz ${nr}`);
        const p = sporenziel(a, t);
        if (!p) { laengste = Math.max(laengste, t - war); continue; }
        war = t; assert.notEqual(getroffen(a, p, t), null, `Startwert ${s} bei ${t}`);
        assert.ok(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1, 'das Ziel liegt im Feld');
        const d = Math.abs(drift(a, t + flug)); stark = Math.max(stark, d);
        if (d > trifft) assert.notEqual(getroffen(a, { x: p.x + drift(a, t + flug), y: p.y }, t), getroffen(a, p, t), 'genau auf die Blase gezielt treibt es sie daran vorbei, höchstens in die daneben');
      }
      assert.ok(laengste < 1, `höchstens eine Sekunde ohne Blase: ${laengste}`); assert.ok(stark > 0.9 * weit);
      // Zu ist er erst, wenn die letzte Spore oben ist.
      let t = a.ab;
      while (a.zu.includes(false)) { const p = sporenziel(a, t); if (p) assert.equal(spielZug(a, { spiel: 'algen', ...p, um: t }, t), 'gut'); t += SPIEL.algen.abstand; }
      const um = a.landet!; assert.ok(um > t - SPIEL.algen.abstand + flug + steigt - 1e-6); assert.equal(spielFertig(a), false); spielSchritt(a, um); assert.equal(spielFertig(a), true);
    }
  });
  it('das Protokoll nimmt ihre Züge an und keinen Unsinn', () => {
    const lies = (zug: unknown): unknown => leseAktion({ art: 'spiel', nr: 1, zug });
    for (const spiel of WAFFENSPIELE) {
      assert.ok(lies({ spiel, x: 0.5, y: 0, um: 3 }), spiel);
      for (const schlecht of [{ x: 1.2 }, { y: -0.1 }, { um: 'jetzt' }, { x: NaN }]) assert.equal(lies({ spiel, x: 0.5, y: 0.5, um: 3, ...schlecht }), null, `${spiel} ${JSON.stringify(schlecht)}`);
    }
  });
});
