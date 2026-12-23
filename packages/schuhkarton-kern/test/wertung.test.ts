import assert from 'node:assert/strict';
import test from 'node:test';
import type { Runde } from '../src/runde.js';
import type { EreignisInhalt, Kontext } from '../src/typen.js';
import { entkommen, stelleMoebel } from '../src/welt.js';
import { AUSZEICHNUNG, TAKT, zahlenFuer, ZEITEN } from '../src/werte.js';
import { wertung, zwischenstand, type Auszeichnung } from '../src/wertung.js';
import { ALIEN_SITZ, drehbuch, sek, springe } from './ablauf-hilfe.js';
import { runde, takte } from './hilfe.js';

const kontext = (r: Runde, melde: (e: EreignisInhalt) => void = () => {}): Kontext =>
  ({ welt: r.welt, zahlen: r.zahlen, sitze: r.sitze, zufall: () => 0, melde, geraeusch() {} });
const flucht = (r: Runde, i: number): void => entkommen(kontext(r), r.welt.menschen[i]!);
/** Bis zum Ende vorspulen, mit so vielen Herzen. */
function ende(r: Runde, herzen: number): Runde {
  springe(r, 'tag', 4);
  r.welt.herzen = herzen;
  r.welt.uhr.seit = ZEITEN.tag;
  takte(r, 2);
  assert.equal(r.vorbei, true);
  return r;
}

test('So viele müssen entkommen: 1, 1, 2 bei 1, 2, 3 Menschen; dann endet die Runde sofort', () => {
  for (const [menschen, noetig] of [[1, 1], [2, 1], [3, 2]] as const) {
    assert.equal(zahlenFuer(menschen).muessenEntkommen, noetig);
    for (const phase of ['tag', 'nacht'] as const) {
      const r = runde(menschen);
      springe(r, phase, 2);
      r.welt.herzen = 8;
      for (let i = 0; i < noetig; i++) {
        assert.equal(r.welt.ergebnis, null);
        flucht(r, i);
        takte(r, 1);
      }
      assert.deepEqual(r.welt.ergebnis, { sieger: 'menschen', grund: 'entkommen' });
      takte(r, 1);
      assert.equal(r.vorbei, true, `${menschen} Menschen, ${phase}`);
    }
  }
});

test('Nach vier Tagen: unter sechs Herzen gewinnen die Menschen, ab sechs das Alien', () => {
  for (const [herzen, sieger, grund] of [[0, 'menschen', 'zuWenigHerzen'], [5, 'menschen', 'zuWenigHerzen'], [6, 'alien', 'alleVersorgt'], [8, 'alien', 'alleVersorgt']] as const) {
    for (const menschen of [1, 2, 3] as const) assert.deepEqual(ende(runde(menschen), herzen).welt.ergebnis, { sieger, grund });
  }
});

test('Einer von drei draußen reicht nicht; vorher entscheidet sich nichts', () => {
  const r = runde(3);
  springe(r, 'tag', 3);
  r.welt.herzen = 8;
  flucht(r, 0);
  takte(r, 10);
  assert.equal(r.welt.ergebnis, null);
  assert.deepEqual(ende(r, 6).welt.ergebnis, { sieger: 'alien', grund: 'alleVersorgt' });
});

test('In der letzten Sekunde der Tischflucht zählt die Kante noch', () => {
  const r = runde(1);
  springe(r, 'tag', 4);
  r.welt.herzen = 8;
  r.welt.menschen[0]!.ort = 'tisch';
  r.welt.uhr.seit = ZEITEN.tag;
  takte(r, 1);
  assert.equal(r.welt.uhr.phase, 'tischflucht');
  takte(r, sek(ZEITEN.tischflucht) - 1);
  flucht(r, 0);
  takte(r, 1);
  assert.deepEqual(r.welt.ergebnis, { sieger: 'menschen', grund: 'entkommen' });
});

test('Zwischenstand rechnet nur mit dem, was alle wissen', () => {
  const r = runde(3);
  takte(r, 1);
  assert.deepEqual(zwischenstand(r.welt, r.zahlen), { herzenFehlen: 6, herzenMoeglich: 8, entkommenFehlen: 2 });
  springe(r, 'tag', 3);
  r.welt.herzen = 3;
  Object.assign(r.welt.wuensche, { gewaehlt: ['warm', 'weich'], erfuellt: [true, false] });
  assert.deepEqual(zwischenstand(r.welt, r.zahlen), { herzenFehlen: 3, herzenMoeglich: 3, entkommenFehlen: 2 });
  assert.deepEqual(r.sichtFuer(ALIEN_SITZ).teile.wertung, r.sichtFuer(1).teile.wertung);
  springe(r, 'nacht', 3);
  assert.equal(zwischenstand(r.welt, r.zahlen).herzenMoeglich, 2);
});

/** Spielt die Wertung allein, mit genau den Ereignissen, die der Test vorgibt. */
function gezaehlt(menschen: 1 | 2 | 3, ablauf: (r: Runde, tick: (n: number, ...e: EreignisInhalt[]) => void) => void): Auszeichnung[] {
  const r = runde(menschen), teil = wertung();
  let nr = 0, gemeldet: (EreignisInhalt & { nr: number; um: number })[] = [];
  const k: Kontext = { ...kontext(r), ereignisseSeit: (seit) => gemeldet.filter((e) => e.nr > seit) };
  teil.start(k);
  ablauf(r, (n, ...neu) => {
    gemeldet = [...gemeldet, ...neu.map((e) => ({ ...e, nr: ++nr, um: r.welt.zeit }))];
    for (let i = 0; i < n; i++) { r.welt.zeit += 1 / TAKT; teil.schritt(k, 1 / TAKT); }
  });
  assert.deepEqual(Object.keys(teil.sicht(k)!.alle!), ['stand'], 'vor dem Ende kein Wort davon');
  r.welt.uhr.phase = 'ende';
  teil.schritt(k, 1 / TAKT);
  return teil.sicht(k)!.alle!.auszeichnungen as unknown as Auszeichnung[];
}
const fuer = (liste: Auszeichnung[], art: Auszeichnung['art']): Auszeichnung | undefined => liste.find((a) => a.art === art);
const sitzeFuer = (liste: Auszeichnung[], art: Auszeichnung['art']): number[] => liste.filter((a) => a.art === art).map((a) => a.sitz);
/** Genau eine, für genau diesen Sitz, mit dem Titel, den die Ergebnisseite zeigt. */
const allein = (liste: Auszeichnung[], art: Auszeichnung['art'], sitz: number, wert: number): void =>
  assert.deepEqual(liste.filter((a) => a.art === art), [{ art, sitz, titel: AUSZEICHNUNG.titel[art], wert }]);

test('Wo nichts geschah, gibt es keine Auszeichnung', () => {
  assert.deepEqual(gezaehlt(3, (_r, tick) => tick(100)), []);
});

test('Leisester Gräber: am wenigsten Lärm je Sekunde am Loch, nur wer wirklich grub', () => {
  const liste = gezaehlt(3, (r, tick) => {
    const [a, b, c] = r.welt.menschen;
    let id = 1;
    const laut = (von: 0 | 1 | 2, staerke: number): void => { r.welt.laerm.geraeusche.push({ id: id++, art: 'graben', x: 0, z: 0, staerke, um: r.welt.zeit, von }); };
    a!.zustand = b!.zustand = 'graebt';
    for (let s = 0; s < 10; s++) { laut(0, 0.5); laut(1, 0.2); tick(TAKT); }
    a!.zustand = b!.zustand = 'steht';
    c!.zustand = 'graebt';
    tick(sek(AUSZEICHNUNG.grabenAb) - 2);
    c!.zustand = 'steht';
  });
  allein(liste, 'leisesterGraeber', 2, 0.2);
});

test('Bester Bluff: vergebliche Prüfungen, die beim Anheben daneben standen; Funde gehen ans Alien', () => {
  const liste = gezaehlt(3, (r, tick) => {
    const bett = r.welt.moebel.find((m) => m.art === 'bett')!, [a, b, c] = r.welt.menschen;
    const pruefe = (gefunden: boolean, waehrend: () => void = () => {}): void => {
      r.welt.alien.prueft = { moebel: bett.id, seit: r.welt.zeit };
      tick(5);
      waehrend();
      r.welt.alien.prueft = null;
      tick(1, { art: 'geprueft', moebel: bett.id, gefunden });
    };
    Object.assign(a!, { x: bett.x + 1, z: bett.z });
    Object.assign(b!, { x: 5.5, z: 4.5 });
    Object.assign(c!, { x: bett.x, z: bett.z, versteckIn: bett.id });
    pruefe(false, () => { a!.x = 5; });
    a!.x = bett.x + 1;
    pruefe(false);
    pruefe(true);
  });
  allein(liste, 'besterBluff', 1, 2);
  allein(liste, 'spuernase', 0, 1);
});

test('Versteck, Schleppen und Kante; bei Gleichstand bekommen es alle', () => {
  const liste = gezaehlt(3, (r, tick) => {
    const [a, b, c] = r.welt.menschen;
    a!.versteckIn = b!.versteckIn = 1;
    c!.zieht = 2; c!.tempo = 1;
    tick(sek(8));
    tick(1, { art: 'entkommen', mensch: 2 });
    tick(20, { art: 'entkommen', mensch: 0 });
  });
  assert.deepEqual(sitzeFuer(liste, 'bestesVersteck'), [1, 2]);
  assert.deepEqual(sitzeFuer(liste, 'fleissigsterSchlepper'), [3]);
  assert.deepEqual(sitzeFuer(liste, 'ersterUeberDerKante'), [3]);
});

test('Großzügig ist das Alien erst ab genug erfüllten Wünschen', () => {
  const erfuellt = (n: number) => gezaehlt(1, (_r, tick) => { for (let i = 0; i < n; i++) tick(1, { art: 'wunschErfuellt', wunsch: 'warm', ding: 'suppe' }); });
  assert.deepEqual(erfuellt(AUSZEICHNUNG.grosszuegigAb - 1), []);
  const liste = erfuellt(AUSZEICHNUNG.grosszuegigAb);
  assert.equal(liste.length, 1);
  allein(liste, 'grosszuegigesAlien', 0, AUSZEICHNUNG.grosszuegigAb);
});

test('In einer ganzen Runde stimmen Auszeichnung und gemeldete Ereignisse überein, für beide Seiten gleich', () => {
  const r = runde(2, 3), tu = drehbuch(r, { startwert: 3, pause: 3 });
  let erfuellt = 0, gelesen = 0;
  while (!r.vorbei) {
    tu(); r.schritt();
    erfuellt += r.sichtFuer(1, gelesen).ereignisse.filter((e) => e.art === 'wunschErfuellt').length;
    gelesen = r.letztesEreignis;
  }
  const ehrung = (sitz: number) => r.sichtFuer(sitz).teile.wertung!.auszeichnungen as unknown as Auszeichnung[];
  assert.ok(erfuellt >= AUSZEICHNUNG.grosszuegigAb);
  assert.equal(fuer(ehrung(1), 'grosszuegigesAlien')!.wert, erfuellt);
  assert.deepEqual(ehrung(0), ehrung(1));
  // So liest es die Ergebnisseite: ein Sitz, den es gibt, und ein Titel in jeder Sprache.
  for (const { sitz, titel } of ehrung(1)) assert.ok(r.sitze.some((s) => s.nr === sitz) && titel.de && titel.en);
});

test('Ein Möbel, das nach der Prüfung verschwindet, bringt die Wertung nicht durcheinander', () => {
  const liste = gezaehlt(1, (r, tick) => {
    const m = stelleMoebel(r.welt, 'kiste', 3, 2);
    r.welt.moebel.pop();
    tick(1, { art: 'kisteGeschuettelt', moebel: m.id, gefunden: false });
  });
  assert.deepEqual(liste, []);
});
