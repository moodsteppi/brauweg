/** Bots in ganzen Runden: Sie finden hinaus, stehen nicht herum, kosten wenig und spielen jede Runde gleich, wenn sie gleich beginnt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ABLAGEN, AUSGAENGE, DURCHGAENGE, WERKZEUG_FUER, imKarton, raumBei } from '../src/jagd/arena.js';
import { FLUCHT, STAERKEN, WESEN, type Staerke } from '../src/jagd/bots/werte.js';
import { wellenankunft } from '../src/jagd/horchen.js';
import type { Runde } from '../src/jagd/runde.js';
import type { AusgangArt, Menschenzahl } from '../src/jagd/typen.js';
import { ALIEN, DT, RUNDE } from '../src/jagd/werte.js';
import { botsVon, lausche, mit } from './jagd-bots-hilfe.js';
import { versetze } from '../src/jagd/welt.js';
import { BESETZUNGEN, runde, takte } from './jagd-hilfe.js';

/** Eine Runde ohne Hand, bis alle draußen sind oder die Zeit um ist. */
function ohneAlien(menschen: Menschenzahl, startwert: number, staerke: Staerke, vorher: (r: Runde) => void = () => {}): Runde {
  const r = runde(menschen, startwert, true);
  r.setzeBot(0, false);
  mit(r, 'mittel', staerke);
  vorher(r);
  while (!r.vorbei) {
    // Neben dem Haus: Wo ihr Licht liegt, bleiben sie sonst im Versteck.
    if (r.welt.alien.pflicht === null) r.welt.alien.hand = { x: -30, y: ALIEN.schweben, z: 60 };
    r.schritt();
  }
  return r;
}

test('ohne Alien finden sie allein hinaus: Schlüssel holen, einen Ausgang aufbrechen, hindurch, in jeder Runde', () => {
  for (const [staerke, menschen] of [['leicht', 1], ['leicht', 3], ['mittel', 2], ['mittel', 3], ['schwer', 1]] as const) {
    const r = ohneAlien(menschen, 10 * menschen + 2, staerke);
    assert.equal(r.welt.ergebnis!.sieger, 'menschen', `${staerke}, ${menschen} Menschen`);
    assert.ok(r.welt.zeit < RUNDE.dauer - RUNDE.endspurt, `${staerke}, ${menschen} Menschen: ${r.welt.zeit} s`);
  }
});

test('auch wenn nur ein Ausgang nicht vernagelt ist, findet er ihn und sein Werkzeug, gleich welcher', () => {
  for (const { nr, art, a } of AUSGAENGE) {
    // Wie im Spiel liegt das Werkzeug in einem anderen Zimmer.
    const { x, y, z } = ABLAGEN.filter((p) => raumBei(p.x, p.z) !== raumBei(a.x, a.z))[nr % 12]!;
    const r = ohneAlien(1, 5, 'mittel', ({ welt }) => {
      for (const d of AUSGAENGE) Object.assign(welt.durchgaenge[d.nr]!, d.nr === nr ? { zustand: 'verriegelt', farbe: 0 } : { zustand: 'zu', farbe: null });
      welt.werkzeuge = [{ art: WERKZEUG_FUER[art as AusgangArt], farbe: 0, x, y, z, gesehen: false, da: false }];
    });
    assert.deepEqual([r.welt.ergebnis!.sieger, r.welt.durchgaenge[nr]!.zustand], ['menschen', 'offen'], art);
  }
});

test('den Sternring holt er auch, wenn ein anderes Werkzeug etwas näher liegt, aber nicht um jeden Preis', () => {
  const zuerst = (naeher: { x: number; z: number }): string => {
    const r = runde(1, 5, true), { welt } = r, [f] = welt.menschen;
    r.setzeBot(0, false);
    versetze(f!, { x: 37, y: 0, z: 13 });
    welt.schluessel.da = welt.schluessel.noetig;
    const klappe = AUSGAENGE.find((d) => d.art === 'klappe')!, loch = AUSGAENGE.find((d) => d.art === 'wurmloch')!;
    for (const d of AUSGAENGE) Object.assign(welt.durchgaenge[d.nr]!, d === klappe || d === loch ? { zustand: 'verriegelt', farbe: d === loch ? 1 : 0, entdeckt: true } : { zustand: 'zu', farbe: null, entdeckt: true });
    welt.werkzeuge = [{ art: WERKZEUG_FUER.wurmloch, farbe: 1, x: 35.6, y: 0, z: 1.4, gesehen: true, da: false }, { art: WERKZEUG_FUER.klappe, farbe: 0, ...naeher, y: 0, gesehen: true, da: false }];
    for (let i = 0; i < 40 * 20 && welt.werkzeuge.every((w) => !w.da); i++) { welt.alien.hand = { x: -30, y: ALIEN.schweben, z: 60 }; r.schritt(); }
    return welt.werkzeuge.find((w) => w.da)?.art ?? 'keines';
  };
  assert.equal(zuerst({ x: 35.8, z: 21.4 }), WERKZEUG_FUER.wurmloch);
  // Darüber stolpert er: Liegenlassen wäre dumm.
  assert.equal(zuerst({ x: 36.6, z: 11 }), WERKZEUG_FUER.klappe);
});

// ---------------------------------------------------------------- Ganze Runden

/** Rechenzeit in Millisekunden, nicht die Uhr: Auf einem vollen Rechner wartet der Prozess. */
function rechenzeit(tu: () => void): number { const t = process.cpuUsage(); tu(); const { user, system } = process.cpuUsage(t); return (user + system) / 1000; }
/** Mit eigenen Zahlen und ohne eine Zeile aus dem Spiel: Sonst wüchse das Maß mit dem Haus oder mit einem langsameren Bot einfach mit. */
const punkte = (anzahl: number): { x: number; z: number; b: number; t: number }[] => Array.from({ length: anzahl }, (_, i) => ({ x: (i * 37) % 97, z: (i * 53) % 89, b: 1 + (i % 5), t: 1 + (i % 3) }));
const KURZ = punkte(500), LANG = punkte(40_000);
/** Eine feste Arbeit von der Art, wie die Bots sie tun: kurze und lange Listen durchgehen, Abstände rechnen. Der beste von drei Versuchen; die Messung springt unter Windows in Stufen von 16 ms, darum dauert einer ein paar hundert. */
function rechenmass(): number {
  let bester = Infinity, summe = 0;
  for (let versuch = 0; versuch < 3; versuch++) bester = Math.min(bester, rechenzeit(() => {
    for (let i = 0; i < 30_000; i++) { const x = (i * 7) % 97, z = (i * 11) % 89; summe += KURZ.filter((f) => Math.abs(f.x - x) < f.b / 2 + 1 && Math.abs(f.z - z) < f.t / 2 + 1).length; }
    for (let i = 0; i < 150; i++) for (const p of LANG) { const d = Math.hypot(p.x - (i % 97), p.z - (i % 89)); if (d < 5) summe += d; }
  }));
  assert.ok(summe > 0);
  return bester;
}

for (const [menschen, aliens] of BESETZUNGEN) test(`${menschen} gegen ${aliens === 1 ? 'das Alien' : 'zwei Aliens'}, ganze Runden: Niemand steht grundlos länger als 6 s, und kein Takt dauert zu lange`, () => {
  let ms = 0, schritte = 0, mass = rechenmass(), faenge = 0;
  for (let s = 1; s <= 2; s++) {
    const r = runde(menschen, s, true, aliens), neu = lausche(r), steht = r.welt.menschen.map((f) => ({ x: f.x, y: f.y, z: f.z, ohne: 0, hand: 0 }));
    for (const { teil } of botsVon(r)) {
      const echt = teil.schritt.bind(teil);
      teil.schritt = (k, dt) => { ms += rechenzeit(() => echt(k, dt)); };
    }
    while (!r.vorbei) {
      r.schritt();
      faenge += neu().filter((e) => e.art === 'imKarton').length;
      r.welt.menschen.forEach((f, i) => {
        const a = steht[i]!;
        if (Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z) > 0.3 || f.ort !== 'haus' || imKarton(f) || f.zustand === 'zappelt') { steht[i] = { x: f.x, y: f.y, z: f.z, ohne: 0, hand: a.hand }; return; }
        // Grund ist: Er knackt oder reißt auf, er liegt noch vom Wurf, eine Schallwelle ist unterwegs und er hält still, oder das Licht ist bei ihm (oder war es eben) und er hält sich versteckt. Der Ängstlichste tut das schon einen Meter früher.
        if (r.welt.aliens.some(({ pflicht, hand }) => pflicht === null && Math.hypot(hand.x - f.x, hand.z - f.z) < ALIEN.licht + FLUCHT.vorsicht + WESEN.vorsicht)) a.hand = r.welt.zeit;
        // Wer an der Hakenkanone zielt, tut auch etwas: Das dauert seine Zeit, bis er trifft.
        if (!f.tutAn && f.luftweg?.art !== 'zielt' && f.liegt <= 0 && r.welt.zeit - a.hand > 2 && r.welt.aliens.every(({ horcht }) => !horcht || r.welt.zeit > wellenankunft(horcht, f) + 1)) a.ohne += DT;
        assert.ok(a.ohne <= 6, `Startwert ${s}, ${f.id} steht bei ${f.x} ${f.y} ${f.z}, Zeit ${r.welt.zeit}`);
      });
    }
    schritte += r.welt.takt * (menschen + aliens);
    mass = Math.min(mass, rechenmass());
  }
  // Als Vielfaches der festen Arbeit, nicht in Millisekunden: Die Rechner der CI sind verschieden schnell, und die alte Grenze von 0,8 ms wurde auf den langsamen rot, obwohl niemand etwas
  // geändert hatte. Je tausend Takte und Bot, über beide Runden zusammen: Ein einzelner langer Aussetzer soll zählen. Gemessen am 02.01.2027, je nach Besetzung: 1,2 bis 1,6 auf einem Linux-Rechner
  // (das Maß: 255 bis 259 ms), 2,0 bis 2,8 auf einem vollen Windows-Rechner (297 bis 405 ms). Vor dem Beschleunigen waren es 1,6 bis 2,3 und 2,8 bis 4,1. Die Rechner liegen also weiter auseinander
  // als vorher und nachher: Ein Drittel mehr fällt hier nicht auf, das soll niemand von dieser Grenze erwarten. Auffallen soll, was aus dem Ruder läuft. Bei vier gegen zwei waren es mit anderen Runden
  // schon 12,6, weil ein Bot bis zu 89 s am Stück nach einem Weg hinunter suchte (hinunter in mensch.ts).
  const kosten = (1000 * ms) / schritte / mass;
  assert.ok(kosten <= 5, `${kosten.toFixed(2)}-mal das Maß je tausend Takte und Bot (${(ms / schritte).toFixed(3)} ms je Takt und Bot, das Maß dauert hier ${mass.toFixed(0)} ms)`);
  assert.ok(faenge > 0, 'kein einziger Fang');
});

test('gleicher Startwert, gleiche Stärke: dieselbe Runde; anderer Startwert: eine andere', () => {
  const lauf = (s: number, staerke: Staerke): string => { const r = mit(runde(3, s, true), staerke, staerke); takte(r, 600); return JSON.stringify(r.welt); };
  const [leicht, mittel, schwer] = STAERKEN.map((staerke) => { const a = lauf(5, staerke); assert.equal(lauf(5, staerke), a); return a; });
  assert.notEqual(lauf(6, 'mittel'), mittel);
  assert.notEqual(leicht, schwer);
});
