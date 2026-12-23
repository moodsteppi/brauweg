import assert from 'node:assert/strict';
import test from 'node:test';
/** Alle Wege zusammen: mischen, nichts verraten, derselbe Verlauf. */
import type { Runde } from '../src/runde.js';
import type { Aktion } from '../src/typen.js';
import { stelleMoebel } from '../src/welt.js';
import { runde, takte } from './hilfe.js';
import { baueTurm, figur, setze, springe, zahl } from './wege-hilfe.js';

test('Drei Menschen nehmen in derselben Runde drei verschiedene Wege', () => {
  const r = runde(3);
  takte(r, 1);
  const [a, b, c] = [figur(r), figur(r, 1), figur(r, 2)];
  baueTurm(r, a);
  const kiste = stelleMoebel(r.welt, 'kiste', 4.5, 3.9, { geschenktAm: 1 });
  b.material = ['loeffel'];
  for (const tag of [1, 2] as const) {
    springe(r, 'nacht', tag);
    setze(b, 1.7, 1.4);
    r.handeln(b.sitz, { art: 'halten', an: true });
    takte(r, 39 * 20);
    r.handeln(b.sitz, { art: 'halten', an: false });
    if (tag === 1) { springe(r, 'tag', 2); if (!r.welt.moebel.includes(kiste)) assert.fail('zu früh abgeholt'); }
  }
  // Die Kiste der ersten Nacht ist fort; eine neue kommt am dritten Tag.
  springe(r, 'tag', 3);
  const neue = stelleMoebel(r.welt, 'kiste', 4.5, 1.7, { geschenktAm: 3 });
  takte(r, 1);
  assert.ok(r.welt.wege.tunnel[0]!.fertig && r.welt.wege.turm.fertig);
  setze(a, 1, 3.8);
  assert.ok(r.handeln(a.sitz, { art: 'halten', an: true }));
  assert.ok(r.handeln(b.sitz, { art: 'benutzen' }));
  if (r.welt.wege.paket.kiste !== neue.id) r.welt.wege.paket.abholungUm = r.welt.zeit;
  takte(r, 2);
  const k = r.welt.wege.paket;
  assert.equal(k.kiste, neue.id);
  setze(c, 4.5, 2.5);
  assert.ok(r.handeln(c.sitz, { art: 'benutzen' }));
  k.abholungUm = r.welt.zeit + 3;
  takte(r, 70);
  assert.deepEqual([a, b, c].map((f) => [f.ort, f.weg?.art]), [['tisch', 'turm'], ['tisch', 'tunnel'], ['tisch', 'paket']]);
});

/** Jede Zeichenkette und jeder Schlüssel einer Sicht. */
const flach = (r: Runde): string => JSON.stringify(r.sichtFuer(0));

test('sichtFuer verrät dem Alien nichts Verdecktes: Ein geheimer Zug ändert seine Sicht um kein Zeichen', () => {
  const bild = (geheim: boolean, wach: boolean): string => {
    const r = runde(2);
    takte(r, 1);
    const [f, g] = [figur(r), figur(r, 1)];
    stelleMoebel(r.welt, 'kiste', 4.5, 3.9, { geschenktAm: 1 });
    if (geheim) {
      // Fertiger Tunnel unter dem Bett, Werkzeug in der Tasche, jemand ist damit schon einmal hinausgekommen.
      r.welt.wege.tunnel.push({ id: 0, x: 1, z: 1.4, gegraben: 45, fertig: true, verdecktVon: 1, entdeckt: false, zu: false });
      f.material = ['loeffel', 'seil'];
      f.weg = { art: 'tunnel', tunnel: 0 };
      g.material = ['feder'];
    }
    setze(f, 4.5, 3); setze(g, 1.7, 1.4);
    takte(r, 1);
    if (!wach) springe(r, 'nacht', 1);
    // In der Kiste sitzt jemand; im Vergleichsbild ist dieselbe Figur anderswo versteckt.
    if (geheim) r.handeln(1, { art: 'benutzen' }); else Object.assign(f, { versteckIn: 2, zustand: 'versteckt' });
    takte(r, 1);
    const sicht = flach(r);
    assert.ok(!sicht.includes('"insasse"') && !sicht.includes('"weg"') && !sicht.includes('gegraben":45') && !sicht.includes('"material"'));
    return sicht;
  };
  for (const wach of [true, false]) assert.equal(bild(true, wach), bild(false, wach), wach ? 'wach' : 'schlafend');
});

test('Das schlafende Alien erfährt weder vom Klettern noch vom Graben etwas, außer Lärm', () => {
  const r = runde(2);
  baueTurm(r);
  springe(r, 'nacht', 1);
  setze(figur(r), 1, 3.8);
  setze(figur(r, 1), 1.7, 1.4).material = ['feder'];
  r.handeln(1, { art: 'halten', an: true });
  r.handeln(2, { art: 'halten', an: true });
  // Der Lärm der beiden weckt es nach wenigen Sekunden auf (laerm.ts), so soll es sein. Hier geht es um das schlafende
  // Alien, darum schläft es nach jedem Takt sofort weiter.
  for (let i = 0; i < 100; i++) { takte(r, 1); r.welt.alien.wachBis = 0; }
  const s = r.sichtFuer(0);
  assert.equal(figur(r).ort, 'tisch');
  assert.equal(r.welt.wege.tunnel.length, 1);
  assert.equal(s.wege.turm, null);
  assert.deepEqual(s.wege.tunnel, []);
  assert.deepEqual(s.menschen, []);
  assert.equal(s.teile['turm'], undefined);
  assert.equal(s.teile['tunnel'], undefined);
  assert.equal(s.teile['tischflucht'], undefined);
  assert.equal(zahl(r, 'draussen', 0) + zahl(r, 'gegraben', 0) + zahl(r, 'geraeusch', 0), 0);
  assert.ok(s.laerm.grob.length > 0);
});

test('Derselbe Startwert und dieselben Aktionen geben über alle Wege denselben Verlauf', () => {
  const spiele = (): string => {
    const r = runde(3, 99);
    takte(r, 1);
    baueTurm(r, figur(r));
    stelleMoebel(r.welt, 'kiste', 4.5, 3.9, { geschenktAm: 1 });
    figur(r, 1).material = ['loeffel'];
    // Ein eigener kleiner Zähler statt Math.random, damit beide Läufe dieselben Knöpfe drücken.
    let z = 12345;
    const w = (n: number): number => (z = (z * 48271) % 2147483647) % n;
    const spur: string[] = [];
    for (let i = 0; i < 130 * 20 && !r.vorbei; i++) {
      const mensch: Aktion[] = [
        { art: 'laufen', x: w(3) - 1, z: w(3) - 1 }, { art: 'halten', an: w(3) > 0 }, { art: 'benutzen' }, { art: 'zeichen', zeichen: 'hierher' },
      ];
      if (i % 5 === 0) r.handeln(1 + w(3), mensch[w(4)]!);
      if (i % 11 === 0) r.handeln(0, { art: 'becher', x: w(30) - 10, z: w(20) - 7, unten: w(2) === 0 });
      r.schritt();
      if (i % 100 === 0) spur.push(JSON.stringify(r.welt), JSON.stringify(r.sichtFuer(0)));
    }
    return spur.join('\n');
  };
  assert.equal(spiele(), spiele());
});
