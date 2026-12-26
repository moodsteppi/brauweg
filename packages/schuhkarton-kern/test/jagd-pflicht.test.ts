import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HANDSTART, INNEN, istFrei } from '../src/jagd/arena.js';
import { neueLauffigur } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import { EREIGNIS_FUER, istWeg } from '../src/jagd/sicht.js';
import type { Aktion, EreignisInhalt, Kontext, Sicht } from '../src/jagd/typen.js';
import { entkommen, versetze } from '../src/jagd/welt.js';
import { DT, RUNDE, WEG } from '../src/jagd/werte.js';
import { runde, takte } from './jagd-hilfe.js';
import { bis, eigen, spieler, stufe } from './jagd-spiele-hilfe.js';

const nah = (a: number, b: number, text = ''): void => assert.ok(Math.abs(a - b) < DT / 2, `${text} ${a} statt ${b}`);
/** Der Kontext eines Regelteils, um wie einer zu melden. */
const kontext = (r: Runde): Kontext => (r as unknown as { nach: { k: Kontext }[] }).nach[0]!.k;
type Wechsel = { zeit: number; stufe: string | null; spiel: string | undefined };

function verlauf(r: Runde, jeTakt: () => void = () => {}): Wechsel[] {
  const w: Wechsel[] = [];
  while (!r.vorbei) {
    const vorher = stufe(r);
    r.schritt();
    jeTakt();
    if (stufe(r) !== vorher) w.push({ zeit: r.welt.zeit, stufe: stufe(r), spiel: r.welt.alien.pflicht?.spiel });
  }
  return w;
}

test('eine ganze Runde: Stufen, Dauern, Abstände, Ereignisse, kein Ruf in den letzten 40 s', () => {
  let rufe = 0;
  for (let s = 1; s <= 24; s++) {
    const r = runde(2, s), da: { art: string; um: number }[] = [];
    let nr = 0;
    const lies = (): void => { da.push(...r.sichtFuer(1, nr).ereignisse); nr = r.letztesEreignis; };
    const w = verlauf(r, () => { if (r.welt.takt % 200 === 0) lies(); });
    lies();
    assert.equal(w.length % 5, 0);
    let rueckkehr = 0, spiel: string | undefined;
    for (let i = 0; i < w.length; i += 5) {
      const [ruf, geht, weg, kommt, zurueck] = w.slice(i, i + 5) as [Wechsel, Wechsel, Wechsel, Wechsel, Wechsel];
      assert.deepEqual([ruf, geht, weg, kommt, zurueck].map((x) => x.stufe), ['ruf', 'geht', 'weg', 'kommt', null]);
      const grenze = i === 0 ? WEG.ersterRuf : WEG.naechsterRuf, pause = ruf.zeit - rueckkehr;
      assert.ok(pause >= grenze.von - DT && pause <= grenze.bis + DT, `Pause ${pause}`);
      nah(geht.zeit - ruf.zeit, 4, 'ruf'); nah(weg.zeit - geht.zeit, 2, 'geht'); nah(kommt.zeit - weg.zeit, 16, 'weg'); nah(zurueck.zeit - kommt.zeit, 2.5, 'kommt');
      assert.ok(ruf.zeit <= RUNDE.dauer - WEG.keinRufVorEnde, `Ruf bei ${ruf.zeit}`);
      assert.notEqual(ruf.spiel, spiel, 'nie zweimal hintereinander dasselbe');
      spiel = ruf.spiel;
      rueckkehr = zurueck.zeit;
      rufe++;
    }
    assert.deepEqual(da.filter((e) => e.art.startsWith('alien')).map((e) => [e.art, e.um]),
      w.filter((x) => x.stufe !== 'weg').map((x) => [{ ruf: 'alienRuf', geht: 'alienGeht', kommt: 'alienKommt' }[x.stufe!] ?? 'alienDa', x.zeit]));
  }
  assert.ok(rufe >= 24 * 2, `${rufe} Rufe`);
});

test('im Ruf ist es noch da: greifen und klopfen gehen', () => {
  const r = bis(runde(), (x) => stufe(x) === 'ruf');
  r.welt.alien.klopfPause = 0;
  assert.equal(r.handeln(0, { art: 'hand', x: 3, z: 14, greift: true }), true);
  assert.ok(r.welt.alien.greift);
  assert.equal(r.handeln(0, { art: 'klopfen' }), true);
});

test('mit geht ist die Hand leer: getragener Mensch frei, Anlauf und Klopfen brechen ab', () => {
  const r = bis(runde(), (x) => stufe(x) === 'ruf'), { alien, menschen: [f] } = r.welt;
  takte(r, WEG.dauer.ruf / DT - 1);
  versetze(f!, { x: 14.5, y: 2.1, z: 6 });
  f!.zustand = 'zappelt'; f!.zappeln = 0.4;
  alien.traegt = { id: 0, seit: r.welt.zeit };
  assert.equal(stufe(r), 'ruf');
  r.schritt();
  assert.equal(stufe(r), 'geht');
  assert.equal(alien.traegt, null);
  assert.equal(f!.zappeln, 0);
  const e = r.sichtFuer(1).ereignisse.find((x) => x.art === 'entwischt');
  assert.ok(e?.art === 'entwischt' && e.grund === 'losgelassen' && e.mensch === 0 && e.y > 2, 'gemeldet wird, wo er losgelassen wurde');
  r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false });
  const x0 = f!.x;
  takte(r, 60);
  assert.ok(f!.amBoden && f!.y === 0 && f!.x > x0, 'er fällt und läuft weiter');

  const q = bis(runde(), (x) => stufe(x) === 'ruf'), a = q.welt.alien;
  takte(q, WEG.dauer.ruf / DT - 1);
  q.handeln(0, { art: 'hand', x: 5, z: 13, greift: true });
  a.anlauf = { x: 1, y: 1, z: 13, seit: q.welt.zeit, dauer: 0.45 };
  a.klopft = { x: 1, y: 1, z: 13, seit: q.welt.zeit };
  bis(q, () => stufe(q) === 'geht');
  assert.deepEqual([a.traegt, a.anlauf, a.klopft, a.greift], [null, null, null, false]);
  assert.ok(a.handZiel.z > INNEN.z1 + 3, 'die Hand ist aus dem Haus');
  bis(q, () => stufe(q) === null);
  assert.deepEqual(a.handZiel, { x: HANDSTART.x, z: HANDSTART.z }, 'zurück im Startraum');
});

test('ruft es, während die Hand über Wand oder Tisch ist: Der Getragene landet frei im Haus und kann laufen', () => {
  for (const [x, z] of [[0.05, 6], [8, 18.4], [12, 7], [6, 21], [17, 1], [20, -0.5]] as const) {
    const r = bis(runde(), (s) => stufe(s) === 'ruf'), { alien, menschen: [f] } = r.welt;
    takte(r, WEG.dauer.ruf / DT - 1);
    versetze(f!, { x, y: 3.7, z });
    f!.zustand = 'zappelt';
    alien.traegt = { id: 0, seit: r.welt.zeit };
    r.schritt();
    assert.equal(stufe(r), 'geht');
    // Schon im ersten Takt: Am gemeldeten Ort zeichnet das Gerät die Wolke, und die läge sonst in der Wand oder auf dem Tisch.
    const e = r.sichtFuer(1).ereignisse.find((s) => s.art === 'entwischt');
    assert.ok(e?.art === 'entwischt' && e.x > INNEN.x0 && e.x < INNEN.x1 && e.z > INNEN.z0 && e.z < INNEN.z1 && istFrei(e.x, e.y, e.z), `${x} ${z}: gemeldet wird ${JSON.stringify(e)}`);
    takte(r, 60);
    assert.ok(f!.amBoden && istFrei(f!.x, f!.y, f!.z), `${x} ${z}: steckt bei ${f!.x} ${f!.y} ${f!.z}`);
    const vorher = { x: f!.x, z: f!.z };
    const weg = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => {
      versetze(f!, { ...vorher, y: f!.y });
      r.handeln(1, { art: 'laufen', x: dx!, z: dz!, springen: false });
      takte(r, 10);
      return Math.hypot(f!.x - vorher.x, f!.z - vorher.z);
    });
    assert.ok(Math.max(...weg) > 0.3, `${x} ${z}: kommt nicht weg`);
  }
});

test('solange es weg ist, tun Hand und Klopfen nichts', () => {
  const r = bis(runde(), (x) => stufe(x) === 'geht');
  for (const h of (r as unknown as { handelnde: { teil: { handeln: () => boolean; name: string } }[] }).handelnde) if (h.teil.name !== 'pflicht') h.teil.handeln = () => assert.fail(`${h.teil.name} gefragt`);
  const versuche: Aktion[] = [{ art: 'hand', x: 1, z: 1, greift: true }, { art: 'klopfen' }];
  while (istWeg(r.welt)) {
    const ziel = { ...r.welt.alien.handZiel };
    for (const a of versuche) assert.equal(r.handeln(0, a), false, `${a.art} in ${stufe(r)}`);
    assert.deepEqual([r.welt.alien.handZiel, r.welt.alien.greift], [ziel, false]);
    r.schritt();
  }
  assert.equal(r.handeln(0, versuche[0]!), true, 'danach wieder');
});

test('nach 16 s ist Schluss, vor 5 s geht es nie zurück, unter 8 s ist die Klopfpause weg', () => {
  /** Löst das Spiel `nach` so vielen Sekunden (oder gar nicht) und misst. */
  const messe = (nach: number | null): { weg: number; pause: number; schnell: boolean[] } => {
    const r = bis(runde(1, 5), (x) => stufe(x) === 'weg'), seit = r.welt.zeit, p = r.welt.alien.pflicht!;
    r.welt.alien.klopfPause = 9;
    if (nach !== null) {
      takte(r, Math.round(nach / DT));
      // Bis auf den letzten Schritt gelöst; die fünf Spiele selbst prüft jagd-spiele.test.ts.
      p.spiel = 'suppe';
      p.aufgabe = { art: 'suppe', gedreht: 5.9, hast: 0, hastUm: 0, winkel: 0 };
      assert.ok(r.handeln(0, { art: 'spiel', nr: 1, zug: { spiel: 'suppe', winkel: 1 } }));
    }
    const pause = r.welt.alien.klopfPause;
    bis(r, () => stufe(r) !== 'weg');
    return { weg: r.welt.zeit - seit, pause, schnell: r.sichtFuer(0).ereignisse.flatMap((e) => (e.art === 'spielFertig' ? [e.schnell] : [])) };
  };
  const fertig = (nach: number | null, weg: number, pause: number, schnell: boolean[]): void => {
    const m = messe(nach);
    nah(m.weg, weg, `fertig nach ${nach}:`);
    assert.deepEqual([m.pause, m.schnell], [pause, schnell]);
  };
  fertig(null, 16, 9, []);
  fertig(2, 5, 0, [true]);
  fertig(7.95, 8, 0, [true]);
  fertig(8, 8.05, 9, [false]);
  fertig(12, 12.05, 9, [false]);
});

// ---------------------------------------------------------------- Was das Alien so lange erfährt

/** Bringt Leben ins Haus: Menschen laufen, Ausgänge gehen auf, Gläser füllen sich, und jedes Ereignis kommt der Reihe nach. */
function trubel(r: Runde): () => void {
  const { welt } = r, k = kontext(r), arten = Object.keys(EREIGNIS_FUER) as EreignisInhalt['art'][];
  const eigene = new Set<string>(['alienRuf', 'alienGeht', 'alienKommt', 'alienDa', 'spielZug', 'spielFertig', 'entkommen', 'endspurt', 'ende']);
  let i = 0;
  return () => {
    i++;
    for (const [n, f] of welt.menschen.entries()) if (f.ort !== 'frei') Object.assign(f, neueLauffigur({ x: 13.123 + n * 0.6, y: 0, z: 5.127 + (i % 50) * 0.071 }));
    Object.assign(welt.glaeser[0]!, { insassen: i % 2 ? [1] : [], fortschritt: 0.123 });
    // Einer, der ohnehin klemmt: Was versperrt ist, wissen alle, das ist kein Geheimnis.
    welt.durchgaenge.find((d) => d.zustand !== 'zu' && d.nr >= 3)!.fortschritt = 0.123;
    welt.alien.hand = { x: 14.5, y: 1.123 + (i % 7), z: 5 };
    const art = arten[i % arten.length]!;
    if (!eigene.has(art)) k.melde({ art, x: 13.123, y: 0, z: 5.127, mensch: 0, glas: 0, von: [], durchgang: 3, rueck: false, quelle: 'schritte', faenge: 1, dauer: 1, hoehe: 0, grund: 'losgelassen' } as EreignisInhalt);
  };
}
const VERRAETER = ['.123', '.127', '"schritte"', '"mensch":0', '"durchgang":3'];
const verraten = (s: Sicht): string[] => { const { zeit: _z, uhr: _u, sitze: _s, ...rest } = s, text = JSON.stringify(rest); return VERRAETER.filter((v) => text.includes(v)); };

test('während es weg ist, steht in seiner Sicht nichts aus dem Haus; die Gegenprobe ohne Sperre findet alles', () => {
  const r = bis(runde(3), (x) => stufe(x) === 'ruf'), leben = trubel(r), stand = { nr: r.letztesEreignis };
  const gefunden = new Set<string>(), arten = new Set<string>();
  let wegTakte = 0;
  const pruefe = (): void => {
    const s = r.sichtFuer(0, stand.nr);
    stand.nr = r.letztesEreignis;
    if (!istWeg(r.welt)) return;
    wegTakte++;
    const e = eigen(r);
    // Der Kessel nennt eigene Zahlen; der Vergleich der Texte gilt dem Haus.
    if (s.alien.pflicht!.eigen) s.alien.pflicht!.eigen = { ...e!, seit: 0, aufgabe: null };
    assert.deepEqual(verraten(s), [], stufe(r)!);
    assert.deepEqual([s.menschen, s.zusatz], [[], {}]);
    assert.ok(s.durchgaenge.every((d) => d.fortschritt === 0) && s.glaeser.every((g) => g.insassen.length === 0));
    for (const x of s.ereignisse) assert.ok(!('x' in x) && !('glas' in x), x.art);
    // Gegenprobe: dieselbe Welt, nur sitzt das Alien wieder da.
    const { pflicht } = r.welt.alien;
    r.welt.alien.pflicht = null;
    const offen = r.sichtFuer(0, 0);
    for (const v of verraten(offen)) gefunden.add(v);
    for (const x of offen.ereignisse) arten.add(x.art);
    r.welt.alien.pflicht = pflicht;
  };
  // Die Zeiten merkt sich der Test: Bei so viel Trubel ist `alienGeht` am Ende schon aus dem Puffer gefallen.
  let geht = 0;
  while (stufe(r) !== null) { leben(); pruefe(); r.schritt(); if (!geht && istWeg(r.welt)) geht = r.welt.zeit; }
  const da = r.welt.zeit;
  assert.ok(wegTakte > 400);
  assert.deepEqual([...gefunden].sort(), [...VERRAETER].sort(), 'ohne die Sperre stünde all das darin');
  // Wieder da: Es sieht das Haus, aber nichts, was in der Zwischenzeit geschah, kommt nach.
  const danach = r.sichtFuer(0, 0);
  assert.ok(danach.menschen.length > 0);
  for (const e of danach.ereignisse) if (e.um > geht && e.um < da) assert.ok(e.art.startsWith('alien') || e.art.startsWith('spiel'), `${e.art} kommt nach`);
});

test('zwei Runden, in denen die Menschen Verschiedenes tun: Das Alien bekommt, solange es weg ist, Zeichen für Zeichen dasselbe', () => {
  const still = bis(runde(3, 9), (x) => stufe(x) === 'geht'), wild = bis(runde(3, 9), (x) => stufe(x) === 'geht'), leben = trubel(wild);
  let a = still.letztesEreignis, b = wild.letztesEreignis, verschieden = 0;
  while (istWeg(still.welt)) {
    leben();
    const x = JSON.stringify(still.sichtFuer(0, a)), y = JSON.stringify(wild.sichtFuer(0, b));
    assert.equal(x, y);
    if (JSON.stringify(still.sichtFuer(1, a)) !== JSON.stringify(wild.sichtFuer(1, b))) verschieden++;
    a = still.letztesEreignis; b = wild.letztesEreignis;
    still.schritt(); wild.schritt();
  }
  assert.ok(verschieden > 400, 'die Runden unterscheiden sich gar nicht, der Test prüft nichts');
});

test('wer entkommt, meldet sich sofort; alles andere im Stand bleibt wie beim Weggehen', () => {
  const r = bis(runde(3), (x) => stufe(x) === 'weg'), [f, g] = r.welt.menschen, nr = r.letztesEreignis;
  g!.faenge = 2; g!.imGlas = 1;
  entkommen(kontext(r), f!);
  const s = r.sichtFuer(0, nr);
  assert.deepEqual(s.stand, [{ id: 0, lage: 'frei', faenge: 0 }, { id: 1, lage: 'haus', faenge: 0 }, { id: 2, lage: 'haus', faenge: 0 }]);
  assert.deepEqual(s.ereignisse.map((e) => e.art), ['entkommen']);
  assert.deepEqual(r.sichtFuer(1).stand[1], { id: 1, lage: 'glas', faenge: 2 });
});

test('die Menschen erfahren die Stufe, aber nicht, wie es im Minispiel steht', () => {
  // Zweimal dieselbe Runde; nur in der einen löst das Alien sein Spiel.
  const faul = runde(2, 3), fleissig = runde(2, 3), spiele = spieler(fleissig);
  let a = 0, b = 0, gleiche = 0;
  const stufen = new Set<string>();
  while (!(stufe(fleissig) === 'kommt')) {
    faul.schritt(); fleissig.schritt();
    if (stufe(fleissig) === 'kommt') break;
    spiele();
    const s = faul.sichtFuer(1, a);
    assert.equal(JSON.stringify(s), JSON.stringify(fleissig.sichtFuer(1, b)));
    a = faul.letztesEreignis; b = fleissig.letztesEreignis;
    if (s.alien.pflicht) { stufen.add(s.alien.pflicht.stufe); assert.deepEqual(Object.keys(s.alien.pflicht).sort(), ['spiel', 'stufe']); }
    if (stufe(faul) === 'weg') { gleiche++; assert.equal(s.alien.geste, 'weg'); }
  }
  assert.deepEqual([...stufen], ['ruf', 'geht', 'weg']);
  assert.ok(gleiche >= 100 && stufe(faul) === 'weg', `${gleiche} Takte verglichen, der eine ist noch weg`);
  assert.ok(fleissig.sichtFuer(0).ereignisse.some((e) => e.art === 'spielFertig'));
  for (const e of fleissig.sichtFuer(1).ereignisse) assert.notEqual(EREIGNIS_FUER[e.art], 'alien');
});
