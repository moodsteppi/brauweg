import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INNEN, STATIONEN, istFrei } from '../src/jagd/arena.js';
import { neueLauffigur } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import { EREIGNIS_FUER, istWeg } from '../src/jagd/sicht.js';
import type { Aktion, EreignisInhalt, Kontext, Sicht, Pannenart } from '../src/jagd/typen.js';
import { entkommen, versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, PANNE, RUNDE, SPIELE, STOERT, VON_ALLEIN, WEG, lichtWeite } from '../src/jagd/werte.js';
import { HAUS, ausgang, gemeldet, greife, handUeber, raeumeAus, repariere, runde, rundeMitAlien, schlage, takte, zeige } from './jagd-hilfe.js';
import { bis, eigen, spieler, stufe } from './jagd-spiele-hilfe.js';

const nah = (a: number, b: number, text = ''): void => assert.ok(Math.abs(a - b) < DT / 2, `${text} ${a} statt ${b}`);
/** Der Kontext eines Regelteils, um wie einer zu melden. */
const kontext = (r: Runde): Kontext => (r as unknown as { nach: { k: Kontext }[] }).nach[0]!.k;
/** Macht genau das kaputt; der Zufall kommt so bald nicht dazwischen. */
function stoere(r: Runde, ...spiele: Pannenart[]): void { for (const spiel of spiele) r.welt.pannen.push({ spiel, seit: r.welt.zeit }); }
/** Das Alien ist da, und dieses ist kaputt. */
function mitPanne(spiel: Pannenart = 'kabel', menschen: 1 | 2 | 3 = 2): Runde { const r = rundeMitAlien(menschen); stoere(r, spiel); return r; }
/** Löst sein Spiel mit einem Zug: Bis auf den letzten Schritt ist es fertig. Die Spiele selbst prüft jagd-spiele. */
function loese(r: Runde): void {
  // Vor WEG.schnellstens gilt keines als geschafft.
  while (r.welt.zeit - r.welt.alien.pflicht!.seit < WEG.schnellstens) r.schritt();
  // Einem, das niemand spielt, fällt inzwischen vielleicht gerade ein Teller herunter; hier zählt nur, dass es fertig wird.
  Object.assign(r.welt.alien.pflicht!, { aufgabe: { art: 'suppe', gedreht: 5.9, hast: 0, hastUm: 0, winkel: 0 }, gesperrtBis: 0 });
  assert.ok(r.handeln(0, { art: 'spiel', nr: r.welt.alien.pflicht!.nr + 1, zug: { spiel: 'suppe', winkel: 1 } }));
}

// ---------------------------------------------------------------- Wann etwas kaputtgeht

test('beim Anpfiff geht es gleich an die erste Reparatur, ohne dass etwas stört, und steht danach genau dort im Haus', () => {
  for (let s = 1; s <= 12; s++) {
    const r = runde(2, s), { alien } = r.welt, { spiel } = alien.pflicht!;
    // Auch hier erst das Hinhocken: So lange fliegt seine Kamera von oben zu dem, was es repariert. Dort ist es aber schon, und niemand hört es gehen.
    assert.deepEqual([stufe(r), r.welt.pannen, alien.hand.x, alien.hand.z, gemeldet(r, 'alienGeht').length], ['geht', [], STATIONEN[spiel].x, STATIONEN[spiel].z, 0]);
    bis(r, () => stufe(r) !== 'geht');
    nah(r.welt.zeit, WEG.dauer.geht);
    assert.equal(stufe(r), 'weg');
    bis(r, () => stufe(r) !== 'weg');
    nah(r.welt.zeit, WEG.dauer.geht + WEG.vorsprungHoechstens);
    bis(r, () => stufe(r) === null);
    nah(r.welt.zeit, WEG.dauer.geht + WEG.vorsprungHoechstens + WEG.dauer.kommt);
    assert.deepEqual([alien.hand.x, alien.hand.z], [STATIONEN[spiel].x, STATIONEN[spiel].z]);
    assert.deepEqual(gemeldet(r, 'alienDa').length, 1);
  }
});

test('Pannen kommen mit Abstand: nie zwei zugleich, die nächste erst lange nach der Rückkehr, keine am Ende, und das Licht ist früh dran', () => {
  const gesehen = new Set<Pannenart>();
  let alle = 0, lichtZuerst = 0;
  const runden = 24;
  for (let s = 1; s <= runden; s++) {
    const r = runde(2, s), { alien } = r.welt, beginn = alien.pflicht!.spiel as Pannenart, zeiten: { spiel: Pannenart; ruhe: number }[] = [];
    // Hier sitzen alle im Schuhkarton: Der Anpfiff der Verlängerung wäre das Ende, und zwar mitten in einem Minispiel.
    r.welt.uhr.verlaengerung = 0;
    bis(r, () => stufe(r) === null);
    let da = r.welt.zeit, vorher = 0;
    while (!r.vorbei) {
      r.schritt();
      assert.ok(r.welt.pannen.length <= 1, 'nie zwei zugleich');
      if (r.welt.pannen.length > vorher) {
        zeiten.push({ spiel: r.welt.pannen[0]!.spiel, ruhe: r.welt.zeit - da });
        assert.ok(r.welt.zeit <= RUNDE.dauer - PANNE.keineVorEnde + DT);
        // Es geht sofort hin und ist so schnell fertig, wie es darf: Mehr Pannen kann es in einer Runde nicht geben.
        repariere(r, r.welt.pannen[0]!.spiel);
        bis(r, () => stufe(r) === 'weg');
        loese(r);
        bis(r, () => stufe(r) === null);
        da = r.welt.zeit;
      }
      vorher = r.welt.pannen.length;
    }
    for (const [i, { ruhe }] of zeiten.entries()) { const { von, bis: hoechstens } = i === 0 ? PANNE.erste : PANNE.naechste; assert.ok(ruhe >= von - DT && ruhe <= hoechstens + 2 * DT, `${i}: ${ruhe}`); }
    assert.ok(zeiten.length >= 1 && zeiten.length <= 4, `${zeiten.length} Pannen in einer Runde`);
    if (zeiten[1]) assert.ok(zeiten.slice(0, 2).some((z) => STOERT[z.spiel] === 'dunkel'), 'das Licht geht als Erstes oder Zweites aus');
    if (STOERT[zeiten[0]!.spiel] === 'dunkel') lichtZuerst++;
    const folge = [beginn, ...zeiten.map((z) => z.spiel)];
    folge.forEach((spiel) => gesehen.add(spiel));
    assert.equal(new Set(folge).size, folge.length, `${folge}`);
    alle += zeiten.length;
  }
  assert.ok(alle <= runden * 3.5 && lichtZuerst > runden / 4, `${alle} ${lichtZuerst}`);
  assert.deepEqual([...gesehen].sort(), [...VON_ALLEIN].sort(), 'jedes kommt vor, nur Schalter und Fernseher nie von allein');
});

test('was kaputt ist, bleibt es, bis das Alien hingeht: Dableiben darf es, solange es will', () => {
  const r = mitPanne('kabel');
  takte(r, 200);
  assert.equal(stufe(r), null);
  assert.ok(r.welt.pannen.some((p) => p.spiel === 'kabel'));
  assert.ok(gemeldet(r, 'alienGeht').length === 0, 'geschickt wird es nie');
});

test('reparieren geht nur, was gerade kaputt ist, und nicht zweimal auf einmal', () => {
  const r = mitPanne('suppe');
  assert.equal(repariere(r, 'kabel'), false);
  assert.equal(r.handeln(1, { art: 'reparieren', spiel: 'suppe' }), false, 'das ist Sache des Alien');
  assert.equal(repariere(r, 'suppe'), true);
  assert.equal(stufe(r), 'geht');
  stoere(r, 'kabel');
  assert.equal(repariere(r, 'kabel'), false);
});

test('repariert wird nur vor Ort: aus der Ferne und durch die Mauer geht es nicht, hinlaufen muss es selbst', () => {
  const r = mitPanne('kessel'), ort = STATIONEN.kessel, versuch = (): boolean => r.handeln(0, { art: 'reparieren', spiel: 'kessel' });
  for (const p of [{ x: 20, z: 12 }, { x: ort.x - WEG.reichweite - 0.1, z: ort.z }]) { handUeber(r, p); assert.equal(versuch(), false, `${p.x} ${p.z}`); }
  handUeber(r, { x: 45, z: 40 });
  for (let n = 0; n < 8 / DT && !versuch(); n++) { zeige(r, ort); r.schritt(); }
  assert.equal(stufe(r), 'geht');
  // Die Socken liegen im Schlafzimmer, keine drei Meter von der Mauer zum Flur; von drüben kommt niemand heran.
  const q = mitPanne('schalter');
  handUeber(q, { x: 34.9, z: STATIONEN.schalter.z + 3 });
  assert.equal(q.handeln(0, { art: 'reparieren', spiel: 'schalter' }), false);
});

test('mittendrin aufhören: Es dreht sich um und ist wieder da, kaputt bleibt es; beim Vorsprung geht das nicht', () => {
  const r = mitPanne('suppe'), auf = (x: Runde): boolean => x.handeln(0, { art: 'aufhoeren' });
  assert.equal(auf(r), false, 'es tut gerade gar nichts');
  repariere(r, 'suppe');
  assert.equal(auf(r), false, 'es hockt sich erst hin');
  bis(r, () => stufe(r) === 'weg');
  assert.equal(auf(r), false, 'nicht im selben Augenblick');
  takte(r, Math.round(WEG.aufhoeren / DT));
  assert.equal(r.handeln(1, { art: 'aufhoeren' }), false, 'das ist Sache des Alien');
  assert.equal(auf(r), true);
  assert.equal(stufe(r), 'kommt');
  takte(r, Math.round(WEG.dauer.kommt / DT) + 1);
  assert.equal(stufe(r), null);
  assert.deepEqual([r.welt.pannen.some((p) => p.spiel === 'suppe'), gemeldet(r, 'behoben').length], [true, 0]);
  assert.ok(repariere(r, 'suppe'), 'und gleich noch einmal');

  const q = runde(2);
  takte(q, 100);
  assert.deepEqual([stufe(q), auf(q)], ['weg', false]);
});

test('der Weg: kurz hinhocken, das Spiel, heil, umdrehen, und die Hand ist dort, wo es repariert hat', () => {
  for (const spiel of SPIELE) {
    const r = mitPanne(spiel), { alien } = r.welt, ab = r.welt.zeit;
    repariere(r, spiel);
    bis(r, () => stufe(r) === 'weg');
    nah(r.welt.zeit - ab, WEG.dauer.geht);
    assert.equal(alien.pflicht!.spiel, spiel);
    takte(r, 100);
    assert.ok(r.welt.pannen.some((p) => p.spiel === spiel), 'noch nicht heil');
    loese(r);
    assert.ok(!r.welt.pannen.some((p) => p.spiel === spiel));
    assert.deepEqual(gemeldet(r, 'behoben').map((e) => e.spiel), [spiel]);
    const fertig = r.welt.zeit;
    bis(r, () => stufe(r) === null);
    // Ist der Fernseher aus, bleibt es noch einen Augenblick davor stehen.
    assert.ok(r.welt.zeit - fertig <= WEG.dauer.kommt + (spiel === 'fernseher' ? WEG.knopf : 0) + 2 * DT);
    assert.deepEqual([alien.hand.x, alien.hand.z], [STATIONEN[spiel].x, STATIONEN[spiel].z]);
    assert.deepEqual(gemeldet(r, 'alienGeht').concat(gemeldet(r, 'alienKommt') as never).length, 3, 'einmal gehen, zweimal kommen');
  }
});

test('wird es mit dem Spiel nicht fertig, gilt es nach 12 s als geschafft: Die Panne ist behoben, aber schnell war es nicht', () => {
  assert.equal(WEG.hoechstens, 12);
  const r = mitPanne('fliege');
  repariere(r, 'fliege');
  bis(r, () => stufe(r) === 'weg');
  const ab = r.welt.zeit;
  bis(r, () => stufe(r) === 'kommt');
  nah(r.welt.zeit - ab, WEG.hoechstens);
  bis(r, () => stufe(r) === null);
  assert.deepEqual(r.welt.pannen, []);
  assert.deepEqual([gemeldet(r, 'behoben').map((e) => e.spiel), gemeldet(r, 'spielFertig').at(-1)!.schnell], [['fliege'], false]);
});

test('auch nach dem Reparieren eines Streichs hat es so lange Ruhe wie nach einer eigenen Panne', () => {
  for (let s = 1; s <= 6; s++) {
    const r = rundeMitAlien(2, s), { alien } = r.welt;
    stoere(r, 'schalter');
    repariere(r, 'schalter');
    bis(r, () => stufe(r) === 'weg');
    loese(r);
    bis(r, () => stufe(r) === null);
    const da = r.welt.zeit;
    bis(r, () => r.welt.pannen.length > 0);
    assert.ok(r.welt.zeit - da >= PANNE.naechste.von - DT, `${r.welt.zeit - da}`);
  }
});

test('lässt es etwas kaputt, kommt nichts Neues dazu', () => {
  const r = rundeMitAlien(2), { alien } = r.welt;
  bis(r, () => r.welt.pannen.length > 0);
  const erste = r.welt.pannen[0]!;
  while (!r.vorbei) { r.schritt(); assert.deepEqual(r.welt.pannen, [erste]); }
});

// ---------------------------------------------------------------- Was eine Panne kostet

test('Licht aus: Das Alien sieht nur noch halb so weit, die Menschen sehen alles wie immer', () => {
  const sicht = (kaputt: Pannenart[], weit: number): boolean => {
    const r = rundeMitAlien(2);
    raeumeAus(r);
    stoere(r, ...kaputt);
    handUeber(r, { x: 43, z: 10 });
    versetze(r.welt.menschen[0]!, { x: 43 + weit, y: 0, z: 10 });
    r.schritt();
    assert.equal(r.sichtFuer(1).menschen.length, 2, 'die Menschen sehen einander');
    assert.equal(r.sichtFuer(2).menschen.length, 2);
    return r.sichtFuer(0).menschen.some((m) => m.id === 0);
  };
  assert.deepEqual([sicht([], 9), sicht(['kabel'], 9), sicht(['kabel'], 4.5), sicht(['suppe'], 9), sicht(['suppe'], 6.5), sicht(['suppe', 'kabel'], 4.5), sicht(['socken', 'fliege'], 9)], [true, false, true, false, true, false, true]);
  assert.ok(Math.abs(lichtWeite([{ spiel: 'kabel' }]) - ALIEN.licht * PANNE.dunkel) < 1e-9);
});

test('Rauch und Wasser verdecken Spuren; klirrt oder pfeift es, geht Horchen nicht; klemmt die Faust, geht kein Schlag; alles andere bleibt', () => {
  const lage = (spiel: Pannenart): Runde => {
    const r = rundeMitAlien(2);
    stoere(r, spiel);
    handUeber(r, { x: 43, z: 10 });
    r.welt.spuren[0] = { x: 44, z: 10, winkel: 0, links: true, wer: 1, satt: false, um: r.welt.zeit };
    r.welt.alien.horchPause = 0;
    r.schritt();
    return r;
  };
  for (const spiel of SPIELE) {
    const wie = STOERT[spiel];
    assert.equal(lage(spiel).sichtFuer(0).spuren.filter(Boolean).length, wie === 'spurlos' ? 0 : 1, spiel);
    assert.equal(lage(spiel).handeln(0, { art: 'horchen' }), wie !== 'taub', spiel);
    assert.equal(schlage(lage(spiel)), wie !== 'faustlos', spiel);
  }
  assert.equal(new Set(Object.values(STOERT)).size, 6);
});

// ---------------------------------------------------------------- Die Hand, wenn es geht

test('mit geht ist die Hand leer: Anlauf und Schlag brechen ab; mit jemandem in der Hand fängt es gar nicht erst an', () => {
  const r = mitPanne(), { alien, menschen: [f] } = r.welt;
  versetze(f!, { x: 43, y: 2.1, z: 10 });
  f!.zustand = 'zappelt';
  alien.traegt = { id: 0, seit: r.welt.zeit };
  assert.equal(repariere(r, 'kabel'), false);
  assert.deepEqual([stufe(r), alien.traegt?.id], [null, 0]);

  for (const vorhaben of [(q: Runde) => greife(q, { x: 45, z: 10 }), (q: Runde) => schlage(q)]) {
    const q = mitPanne(), a = q.welt.alien;
    raeumeAus(q);
    handUeber(q, { x: 45, z: 10 });
    vorhaben(q);
    takte(q, 3);
    assert.ok(a.anlauf || a.schlag);
    repariere(q, 'kabel');
    assert.deepEqual([a.traegt, a.anlauf, a.haelt, a.schlag, a.griff, a.ablage], [null, null, null, null, null, null]);
    takte(q, 20);
    assert.equal(gemeldet(q, 'schlag').length + gemeldet(q, 'fehlgriff').length, 0);
  }
});

test('solange es weg ist, tut die Hand nichts', () => {
  const r = mitPanne();
  repariere(r, 'kabel');
  for (const h of (r as unknown as { handelnde: { teil: { handeln: () => boolean; name: string } }[] }).handelnde) if (h.teil.name !== 'pflicht') h.teil.handeln = () => assert.fail(`${h.teil.name} gefragt`);
  const versuche: Aktion[] = [{ art: 'hand', x: 1, z: 1 }, { art: 'greifen', x: 20, z: 9 }, { art: 'schlag' }, { art: 'reparieren', spiel: 'kabel' }];
  while (istWeg(r.welt)) {
    const ziel = { ...r.welt.alien.handZiel };
    for (const a of versuche) assert.equal(r.handeln(0, a), false, `${a.art} in ${stufe(r)}`);
    assert.deepEqual([r.welt.alien.handZiel, r.welt.alien.griff, r.welt.alien.schlag], [ziel, null, null]);
    r.schritt();
  }
  assert.equal(r.handeln(0, versuche[0]!), true, 'danach wieder');
});

test('nach 15 s ist Schluss, vor 4 s geht es nie zurück, beim Anpfiff nicht vor 8 s; unter 8 s fertig hört es danach ein Flüstern', () => {
  /** Löst das Spiel `nach` so vielen Sekunden (oder gar nicht) und misst. */
  const messe = (nach: number | null, erstes: boolean): { weg: number; schnell: boolean[]; horcht: boolean } => {
    const r = erstes ? runde(3, 5) : mitPanne('suppe', 3);
    raeumeAus(r);
    if (!erstes) repariere(r, 'suppe');
    bis(r, (x) => stufe(x) === 'weg');
    const seit = r.welt.zeit, ab = r.letztesEreignis;
    const ort = STATIONEN[r.welt.alien.pflicht!.spiel], fern = ort.x > 34 ? 28 : 40;
    r.welt.menschen.forEach((f, i) => versetze(f, { x: fern, y: 0, z: 14 + 2 * i }));
    r.welt.alien.horchPause = 5;
    if (nach !== null) { takte(r, Math.round(nach / DT)); loese(r); }
    bis(r, () => stufe(r) !== 'weg');
    const weg = r.welt.zeit - seit;
    bis(r, () => stufe(r) === null);
    r.schritt();
    const e = r.sichtFuer(0, ab).ereignisse;
    return { weg, schnell: e.flatMap((x) => (x.art === 'spielFertig' ? [x.schnell] : [])), horcht: r.handeln(0, { art: 'horchen' }) };
  };
  const fertig = (nach: number | null, erstes: boolean, weg: number, schnell: boolean[]): void => {
    const m = messe(nach, erstes);
    nah(m.weg, weg, `fertig nach ${nach}, ${erstes ? 'beim Anpfiff' : 'später'}:`);
    assert.deepEqual([m.schnell, m.horcht], [schnell, schnell[0] ?? false], 'War es schnell, darf es sofort horchen.');
  };
  fertig(null, false, WEG.hoechstens, [false]);
  fertig(2, false, WEG.mindestens, [true]);
  fertig(7.95, false, 8, [true]);
  fertig(8, false, 8.05, [false]);
  fertig(11, false, 11.05, [false]);
  fertig(null, true, WEG.vorsprungHoechstens, [false]);
  fertig(2, true, WEG.vorsprung, [true]);
  fertig(11, true, 11.05, [false]);
});

// ---------------------------------------------------------------- Was das Alien so lange erfährt

const KLAPPE = ausgang('klappe');
/** Eine Runde, in der die Klappe nicht vernagelt ist, und das Alien ist da. */
function mitKlappe(menschen: 1 | 2 | 3): Runde { for (let s = 7; ; s++) { const r = rundeMitAlien(menschen, s); if (r.welt.durchgaenge[KLAPPE]!.zustand === 'verriegelt' && r.welt.kaesten[2]!.zustand !== 'leer') return r; } }
/** Es geht das Licht reparieren. */
function gehe(r: Runde): Runde { stoere(r, 'kabel'); assert.ok(repariere(r, 'kabel')); return r; }
/** Bringt Leben ins Haus: Menschen laufen und hinterlassen Spuren, Riegel gehen auf, und jedes Ereignis kommt der Reihe nach. */
function trubel(r: Runde): () => void {
  const { welt } = r, k = kontext(r), arten = Object.keys(EREIGNIS_FUER) as EreignisInhalt['art'][];
  const eigene = new Set<string>(['panne', 'behoben', 'zumachen', 'ausgangZu', 'alienGeht', 'alienKommt', 'alienDa', 'spielZug', 'spielFertig', 'fehlstart', 'loch', 'abflug', 'ausbruch', 'entkommen', 'endspurt', 'verlaengerung', 'ende',
    // Dass seine Kreatur los ist und wie das ausgeht, erfährt es überall. Einen Menschen nennt keines davon.
    'kreaturLos', 'kreaturGefangen']);
  let i = 0;
  return () => {
    i++;
    for (const [n, f] of welt.menschen.entries()) if (f.ort === 'haus') Object.assign(f, neueLauffigur({ x: 25.123 + n * 0.6, y: 0, z: 9.127 + (i % 50) * 0.071 }));
    // Einer, der ohnehin verriegelt ist: Was vernagelt ist, wissen alle, das ist kein Geheimnis.
    Object.assign(welt.durchgaenge[KLAPPE]!, { auf: 1, fortschritt: 0.123 });
    Object.assign(welt.kaesten[2]!, { zustand: i % 40 < 20 ? 'zu' : 'offen', auf: 1, fortschritt: 0.127 });
    welt.spuren[i % welt.spuren.length] = { x: 25.77, z: 10.1, winkel: 0, links: true, wer: 2, satt: false, um: welt.zeit };
    // Mal hier, mal vor der Klappe: Den Stand eines Riegels sieht es nur aus der Nähe.
    welt.alien.hand = i % 2 ? { x: 25, y: 1.123 + (i % 7), z: 9 } : { x: 50, y: 1.123, z: 3 };
    const art = arten[i % arten.length]!;
    if (!eigene.has(art)) k.melde({ art, x: 25.123, y: 0, z: 9.127, mensch: 0, drin: [0], helfer: [], zugeklebt: false, durchgang: KLAPPE, rueck: false, faenge: 1, dauer: 1, hoehe: 0, grund: 'losgelassen', gut: false, rest: 1, kasten: 2, fehlen: 1, farbe: 2, ding: 3, dinge: [3], menschen: [], liegtBis: 1 } as EreignisInhalt);
  };
}
const VERRAETER = ['.123', '.127', '25.77', '"mensch":0', `"durchgang":${KLAPPE}`, '"kasten":2', '"ding":3', '"auf":1'];
const verraten = (s: Sicht): string[] => { const { zeit: _z, uhr: _u, sitze: _s, ...rest } = s, text = JSON.stringify(rest); return VERRAETER.filter((v) => text.includes(v)); };

test('während es weg ist, steht in seiner Sicht nichts aus dem Haus; die Gegenprobe ohne Sperre findet alles', () => {
  const r = mitKlappe(3), leben = trubel(r);
  // Schon vorher ist etwas los: Auch das darf nicht nachkommen.
  for (let i = 0; i < 80; i++) { leben(); r.schritt(); }
  r.welt.pannen = [];
  gehe(r);
  const stand = { nr: r.letztesEreignis };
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
    assert.ok(s.durchgaenge.every((d) => d.fortschritt === 0));
    assert.ok(s.kaesten.every((x) => x.auf === 0 && x.zustand !== 'offen') && s.spuren.every((x) => x === null));
    for (const x of s.ereignisse) assert.ok(!('x' in x) && !('drin' in x), x.art);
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
  assert.ok(wegTakte > 250);
  assert.deepEqual([...gefunden].sort(), [...VERRAETER].sort(), 'ohne die Sperre stünde all das darin');
  // Wieder da: Es sieht das Haus, aber nichts, was in der Zwischenzeit geschah, kommt nach. Dass die Zeit um ist und die Panne damit behoben, weiß es selbst.
  r.welt.pannen = [];
  handUeber(r, { x: 25, z: 9 });
  const danach = r.sichtFuer(0, 0);
  assert.ok(danach.menschen.length > 0);
  for (const e of danach.ereignisse) if (e.um > geht && e.um < da) assert.ok(e.art.startsWith('alien') || e.art.startsWith('spiel') || ['panne', 'behoben'].includes(e.art), `${e.art} kommt nach`);
});

test('zwei Runden, in denen die Menschen Verschiedenes tun: Das Alien bekommt, solange es weg ist, Zeichen für Zeichen dasselbe', () => {
  const still = gehe(mitKlappe(3)), wild = gehe(mitKlappe(3)), leben = trubel(wild);
  let a = still.letztesEreignis, b = wild.letztesEreignis, verschieden = 0;
  while (istWeg(still.welt)) {
    leben();
    const x = JSON.stringify(still.sichtFuer(0, a)), y = JSON.stringify(wild.sichtFuer(0, b));
    assert.equal(x, y);
    if (JSON.stringify(still.sichtFuer(1, a)) !== JSON.stringify(wild.sichtFuer(1, b))) verschieden++;
    a = still.letztesEreignis; b = wild.letztesEreignis;
    still.schritt(); wild.schritt();
  }
  assert.ok(verschieden > 250, 'die Runden unterscheiden sich gar nicht, der Test prüft nichts');
});

test('wer entkommt, meldet sich sofort; alles andere im Stand bleibt wie beim Weggehen', () => {
  const r = runde(3), [f, g] = r.welt.menschen;
  r.welt.menschen.forEach((m, i) => versetze(m, { x: 24, y: 0, z: 10 + i * 2 }));
  bis(r, (x) => stufe(x) === 'weg');
  const nr = r.letztesEreignis;
  g!.faenge = 2;
  entkommen(kontext(r), f!, 0);
  const s = r.sichtFuer(0, nr);
  // Als es ging, saßen noch alle im Schuhkarton.
  assert.deepEqual(s.stand, [{ id: 0, lage: 'frei', faenge: 0 }, { id: 1, lage: 'karton', faenge: 0 }, { id: 2, lage: 'karton', faenge: 0 }]);
  assert.deepEqual(s.ereignisse.map((e) => e.art), ['entkommen']);
  assert.deepEqual(r.sichtFuer(1).stand[1], { id: 1, lage: 'haus', faenge: 2 });
});

test('die Menschen erfahren die Stufe und was heil ist, aber nicht, wie es im Minispiel steht', () => {
  // Zweimal dieselbe Runde; nur in der einen löst das Alien sein Spiel.
  const faul = rundeMitAlien(2, 3), fleissig = rundeMitAlien(2, 3), spiele = spieler(fleissig);
  let a = 0, b = 0, gleiche = 0;
  const stufen = new Set<string>();
  for (const q of [faul, fleissig]) { stoere(q, 'suppe'); repariere(q, 'suppe'); }
  a = b = faul.letztesEreignis;
  while (fleissig.welt.pannen.length) {
    faul.schritt(); fleissig.schritt();
    spiele();
    if (!fleissig.welt.pannen.length) break;
    const s = faul.sichtFuer(1, a);
    assert.equal(JSON.stringify(s), JSON.stringify(fleissig.sichtFuer(1, b)));
    a = faul.letztesEreignis; b = fleissig.letztesEreignis;
    if (s.alien.pflicht) { stufen.add(s.alien.pflicht.stufe); assert.deepEqual(Object.keys(s.alien.pflicht).sort(), ['spiel', 'stufe']); }
    if (stufe(faul) === 'weg') { gleiche++; assert.equal(s.alien.geste, 'weg'); }
  }
  assert.deepEqual([...stufen], ['geht', 'weg']);
  assert.ok(gleiche >= 80 && stufe(faul) === 'weg', `${gleiche} Takte verglichen, der eine ist noch weg`);
  assert.ok(fleissig.sichtFuer(0).ereignisse.some((e) => e.art === 'spielFertig'));
  assert.ok(fleissig.sichtFuer(1).ereignisse.some((e) => e.art === 'behoben'), 'dass das Licht wieder angeht, sieht jeder');
  for (const e of fleissig.sichtFuer(1).ereignisse) assert.notEqual(EREIGNIS_FUER[e.art], 'alien');
});
