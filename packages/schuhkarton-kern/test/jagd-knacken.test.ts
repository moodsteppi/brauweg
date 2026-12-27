/** Die vier kurzen Spiele am Riegel. Gespielt wird über handeln(), wie ein Gerät es täte. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KAESTEN, KASTENMASS, istFrei } from '../src/jagd/arena.js';
import { RICHTUNGEN, drehung, knackSchritt, knackZug, neueKnackaufgabe, zeigerOrt } from '../src/jagd/knackspiele.js';
import type { Runde } from '../src/jagd/runde.js';
import type { KnackArt, Knackaufgabe, KnackZug, Mensch, Punkt3, SchlossAufgabe, SchraubenAufgabe } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, DURCHGANG, KASTEN, KNACK, KNACKEN, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { HAUS, falscherZug, gemeldet, guterZug, knackeBis, runde, takte } from './jagd-hilfe.js';

const ARTEN: readonly KnackArt[] = ['schloss', 'pfeile', 'schraube', 'hebel'];
/** Eine freie Stelle vor diesem Kästchen. */
const davor = (nr: number): Punkt3 => {
  const k = KAESTEN[nr]!, orte = [{ x: k.x, y: 0, z: k.z + KASTENMASS.t / 2 + 0.5 }, { x: k.x, y: 0, z: k.z - KASTENMASS.t / 2 - 0.5 }, { x: k.x + KASTENMASS.b / 2 + 0.5, y: 0, z: k.z }];
  return orte.find((o) => istFrei(o.x, 0, o.z, HAUS))!;
};
interface Lage { r: Runde; f: Mensch[]; stand: Runde['welt']['kaesten'][number]; /** Schickt einen Zug mit der nächsten Nummer. */ zug(z: KnackZug, wer?: number): boolean }
/** Vor einem Kästchen, dessen erster Riegel dieses Spiel ist. Das Alien ist noch weg und stört nicht. */
function am(art: KnackArt, menschen: 1 | 2 | 3 = 1): Lage {
  const nr = KASTEN.spiele.indexOf(art), r = runde(menschen), stand = r.welt.kaesten[nr]!, f = r.welt.menschen;
  stand.zustand = 'zu';
  for (const m of f) { versetze(m, davor(nr)); assert.ok(r.handeln(m.sitz, { art: 'tun' })); }
  r.schritt();
  for (const m of f) assert.equal(m.knack?.aufgabe.art, art);
  return { r, f, stand, zug: (z, wer = 0) => r.handeln(f[wer]!.sitz, { art: 'knack', nr: f[wer]!.knack!.nr + 1, zug: z }) };
}
const zuege = (r: Runde): boolean[] => gemeldet(r, 'knackZug').map((e) => e.gut);

// ---------------------------------------------------------------- Richtig und falsch

for (const art of ARTEN) test(`${art}: ${KNACK[art].schritte} richtige Züge öffnen den Riegel, und der nächste ist ein anderes Spiel`, () => {
  const { r, f: [f], stand } = am(art);
  const dauer = knackeBis(r, [1], () => stand.auf === 1);
  assert.deepEqual(zuege(r), Array.from({ length: KNACK[art].schritte }, () => true));
  assert.deepEqual(gemeldet(r, 'riegel').map((e) => [e.mensch, e.rest]), [[0, stand.riegel - 1]]);
  assert.equal(stand.fortschritt, 0);
  // Auch wer jeden Zug sofort trifft, braucht einen Moment, und niemand muss lange auf seine Gelegenheit warten.
  assert.ok(dauer * DT > 0.35 && dauer * DT < 6, `${dauer * DT} s`);
  r.schritt();
  assert.equal(f!.knack!.aufgabe.art, KASTEN.spiele[(ARTEN.indexOf(art) + 1) % 4]);
});

for (const art of ARTEN) test(`${art}: Ein Fehler zählt nichts, scheppert und sperrt genau ${KNACKEN.sperre} s`, () => {
  const { r, f: [f], stand, zug } = am(art);
  // Erst ein guter Zug, damit man sieht, dass er stehen bleibt.
  knackeBis(r, [1], () => stand.fortschritt > 0);
  const bisher = stand.fortschritt, guteBisher = zuege(r).length;
  if (art === 'schraube') { assert.ok(zug({ spiel: 'schraube', haelt: true, um: r.welt.zeit })); takte(r, 3); }
  if (art === 'schloss') {
    // Einen Augenblick, in dem der Zeiger sicher draußen ist, und der Abstand zum letzten Zug auch.
    takte(r, 6);
    for (;;) { const a = f!.knack!.aufgabe as SchlossAufgabe, z = zeigerOrt(a, r.welt.zeit), v = zeigerOrt(a, r.welt.zeit - DT); if ((z < a.von || z > a.bis) && (v < a.von || v > a.bis)) break; r.schritt(); }
  } else takte(r, 2);
  assert.ok(zug(falscherZug(f!.knack!.aufgabe, r.welt.zeit)), 'gewertet, wenn auch als Fehler');
  assert.deepEqual([stand.fortschritt, zuege(r).slice(guteBisher)], [bisher, [false]]);
  assert.ok(gemeldet(r, 'knackZug').at(-1)!.gut === false);
  const ab = r.welt.zeit;
  while (r.welt.zeit - ab < KNACKEN.sperre - 1e-6) {
    const g = guterZug(f!.knack!.aufgabe, r.welt.zeit);
    if (g) assert.equal(zug(g), false, `nach ${r.welt.zeit - ab} s`);
    r.schritt();
  }
  assert.equal(stand.fortschritt, bisher);
  knackeBis(r, [1], () => stand.fortschritt > bisher || stand.auf > 0, 80);
  assert.equal(zuege(r).filter((g) => !g).length, 1, 'Gesperrt gedrückt ist kein zweiter Fehler.');
});

test('schloss: Zu schnell noch einmal getippt zählt nicht, ist aber auch kein Fehler', () => {
  const { r, f: [f], stand, zug } = am('schloss');
  knackeBis(r, [1], () => stand.fortschritt > 0);
  const bisher = stand.fortschritt, ab = r.welt.zeit - DT;
  for (; r.welt.zeit - ab < KNACK.schloss.abstand - 1e-6; r.schritt()) assert.equal(zug({ spiel: 'schloss', um: r.welt.zeit }), false, `nach ${r.welt.zeit - ab} s`);
  assert.ok(stand.fortschritt === bisher && f!.knack!.gesperrtBis === 0);
  assert.ok(zuege(r).every((g) => g));
});

test('hebel und pfeile: Was auf der Leitung zusammenrutscht, zählt trotzdem; Dauerfeuer nicht, und bestraft wird es nicht', () => {
  for (const art of ['hebel', 'pfeile'] as const) {
    const { r, f: [f], stand, zug } = am(art), { abstand, puffer, schritte } = KNACK[art], gut = (): boolean => zug(guterZug(f!.knack!.aufgabe, r.welt.zeit)!);
    // Zwei schnelle Tipper kommen im selben Takt an. Fiele der zweite weg, passte der dritte nicht mehr.
    assert.deepEqual([gut(), gut()], [true, true], art);
    // Danach ist der Puffer bald leer: Mehr als das hier schickt nur ein verändertes Gerät auf einmal.
    const hoechstens = Math.floor(puffer / abstand + 1e-6) + 1;
    let zahl = 2;
    while (gut()) assert.ok(++zahl <= hoechstens, `${art}: ${zahl} Züge auf einmal`);
    assert.equal(zahl, hoechstens);
    assert.ok(hoechstens < schritte, 'Ein ganzer Riegel geht so nie in einem Takt auf.');
    for (let i = 0; i < 5; i++) assert.equal(gut(), false);
    assert.ok(Math.abs(stand.fortschritt - zahl / schritte) < 1e-9 && f!.knack!.gesperrtBis === 0);
    assert.deepEqual(zuege(r), Array.from({ length: zahl }, () => true), 'kein Fehler gemeldet');
    // Auf Dauer bleibt es bei einem Zug je `abstand`, so oft das Gerät auch sendet.
    const ab = r.welt.zeit;
    for (let i = 0; stand.auf === 0; i++) { assert.ok(i < 40); r.schritt(); while (stand.auf === 0 && gut()); }
    assert.ok(r.welt.zeit - ab >= (schritte - 1) * abstand - puffer - 1e-6, `${art}: ${r.welt.zeit - ab} s`);
    assert.ok(zuege(r).every((g) => g));
  }
});

test('verbrauchte Nummern, Züge für ein anderes Spiel und Züge ohne Schloss bewirken nichts', () => {
  const { r, f: [f], stand, zug } = am('hebel');
  assert.ok(zug({ spiel: 'hebel', seite: 'links' }));
  r.schritt();
  assert.equal(r.handeln(1, { art: 'knack', nr: 1, zug: { spiel: 'hebel', seite: 'rechts' } }), false, 'Nummer 1 ist verbraucht');
  assert.equal(zug({ spiel: 'pfeile', richtung: 'hoch' }), false, 'Nachzügler vom letzten Spiel');
  assert.deepEqual([zuege(r), stand.fortschritt], [[true], 1 / KNACK.hebel.schritte]);
  assert.equal(r.handeln(0, { art: 'knack', nr: 9, zug: { spiel: 'hebel', seite: 'rechts' } }), false, 'Das Alien knackt nicht.');
  r.handeln(1, { art: 'laufen', x: 0, z: 1, springen: false });
  takte(r, 2);
  assert.equal(f!.knack, null);
  assert.equal(r.handeln(1, { art: 'knack', nr: 99, zug: { spiel: 'hebel', seite: 'rechts' } }), false);
});

// ---------------------------------------------------------------- Die Leitung

test('gewertet wird, was auf dem Bildschirm stand, aber höchstens eine Leitung zurück und nie im Voraus', () => {
  /** Der Zeiger läuft in einer Sekunde hinüber und ist von 0,2 bis 0,4 s nach `seit` im Grünen. */
  const tippe = (jetzt: number, um: number): boolean => {
    const { r, f: [f], zug } = am('schloss');
    takte(r, 20 - r.welt.takt);
    const seit = r.welt.zeit;
    Object.assign(f!.knack!.aufgabe, { seit, tempo: 1, von: 0.2, bis: 0.4 });
    takte(r, Math.round(jetzt * TAKT));
    assert.ok(zug({ spiel: 'schloss', um: seit + um }));
    return zuege(r)[0]!;
  };
  assert.equal(tippe(0.3, 0.3), true);
  assert.equal(tippe(0.6, 0.3), true, 'kam mit 0,3 s Verspätung an');
  assert.equal(tippe(0.6, 0.6), false);
  assert.equal(tippe(0.9, 0.3), false, 'so alt ist kein Bild');
  assert.equal(tippe(0.05, 0.3), false, 'aus der Zukunft');
  assert.equal(tippe(0.45, 0.45), true, 'Der Server rundet auf seinen Takt; einer zählt noch.');
  assert.equal(tippe(0.5, 0.5), false);
});

test('Schraube: Halten dreht, zu früh oder zu spät losgelassen rutscht sie ab, überdreht auch ohne Loslassen', () => {
  const dreh = (dauer: number): boolean[] => {
    const { r, f: [f], stand, zug } = am('schraube');
    Object.assign(f!.knack!.aufgabe, { tempo: 1, von: 0.6, bis: 0.8 });
    assert.ok(zug({ spiel: 'schraube', haelt: true, um: r.welt.zeit }));
    assert.equal(zug({ spiel: 'schraube', haelt: true, um: r.welt.zeit }), false, 'schon gedrückt');
    takte(r, Math.round(dauer * TAKT));
    if ((f!.knack!.aufgabe as SchraubenAufgabe).haeltSeit !== null) assert.ok(zug({ spiel: 'schraube', haelt: false, um: r.welt.zeit }));
    else assert.equal(zug({ spiel: 'schraube', haelt: false, um: r.welt.zeit }), false, 'Das Loslassen nach dem Überdrehen ist nicht noch ein Fehler.');
    assert.equal(stand.fortschritt, zuege(r).filter((g) => g).length / KNACK.schraube.schritte);
    return zuege(r);
  };
  assert.deepEqual(dreh(0.7), [true]);
  assert.deepEqual(dreh(0.4), [false]);
  assert.deepEqual(dreh(0.95), [false]);
  assert.deepEqual(dreh(1.5), [false]);
});

// ---------------------------------------------------------------- Allein und zusammen

test('zu mehreren hat jeder seine eigene Aufgabe, und alle Züge zählen zusammen', () => {
  const { r, f, stand, zug } = am('hebel', 3);
  for (const i of [0, 1, 2]) assert.ok(zug({ spiel: 'hebel', seite: 'links' }, i));
  assert.ok(Math.abs(stand.fortschritt - 3 / KNACK.hebel.schritte) < 1e-9);
  const schloesser = am('schloss', 3).f.map((m) => (m.knack!.aufgabe as SchlossAufgabe).von);
  assert.equal(new Set(schloesser).size, 3);
  // Zu dritt geht es rund dreimal so schnell.
  const allein = am('hebel');
  const einer = knackeBis(allein.r, [1], () => allein.stand.auf === 1), drei = knackeBis(r, [1, 2, 3], () => stand.auf === 1);
  assert.ok(drei <= einer / 2, `${drei} statt ${einer} Takte`);
  // Springt der Riegel auf, bekommen alle den nächsten, auch wer gerade nichts getan hat. Die Nummern zählen weiter.
  const nummern = f.map((m) => m.knack!.nr);
  r.schritt();
  for (const [i, m] of f.entries()) assert.ok(m.knack!.riegel === 1 && m.knack!.aufgabe.art !== 'hebel' && m.knack!.nr === nummern[i] && nummern[i]! > 0);
});

test('Loslaufen bricht das Spiel ab, der Riegel bleibt, wie weit er war, und wer wiederkommt, bekommt eine neue Aufgabe', () => {
  const { r, f: [f], stand } = am('pfeile');
  knackeBis(r, [1], () => stand.fortschritt >= 3 / KNACK.pfeile.schritte - 1e-9);
  const alt = f!.knack!.aufgabe;
  r.handeln(1, { art: 'laufen', x: 0, z: 1, springen: false });
  takte(r, 2);
  assert.deepEqual([f!.knack, f!.tutAn, stand.knackt], [null, null, []]);
  r.handeln(1, { art: 'laufen', x: 0, z: 0, springen: false });
  takte(r, 40);
  assert.ok(Math.abs(stand.fortschritt - 3 / KNACK.pfeile.schritte) < 1e-9);
  versetze(f!, davor(1));
  assert.ok(r.handeln(1, { art: 'tun' }));
  r.schritt();
  assert.notEqual(f!.knack!.aufgabe, alt);
  // Zwei fehlen noch.
  knackeBis(r, [1], () => stand.auf === 1);
  assert.equal(zuege(r).length, KNACK.pfeile.schritte);
});

// ---------------------------------------------------------------- Die Aufgaben selbst

test('jede Aufgabe ist lösbar: Das Grüne liegt im Feld, vor dem Überdrehen, und ist lange genug grün für einen Daumen', () => {
  const zufall = zufallAus(5);
  const gruen = (a: SchlossAufgabe | SchraubenAufgabe): number => (a.bis - a.von) / a.tempo;
  for (let i = 0; i < 2000; i++) {
    const a = neueKnackaufgabe('schloss', zufall, i) as SchlossAufgabe, b = neueKnackaufgabe('schraube', zufall, i) as SchraubenAufgabe;
    assert.ok(a.von >= 0 && a.bis <= 1 && gruen(a) >= 0.15, `${gruen(a)} s im Grünen`);
    assert.ok(b.von > 0.4 && b.bis < 0.97 && gruen(b) >= 0.15, `${gruen(b)} s im Grünen`);
    // Nach einem Treffer liegt das Feld woanders: Ein zweiter Tipper gleich danach träfe nicht wieder.
    const vorher = a.von;
    assert.equal(knackZug(a, { spiel: 'schloss', um: i + (a.von + a.bis) / 2 / a.tempo }, i + (a.von + a.bis) / 2 / a.tempo, zufall), 'gut');
    assert.ok(Math.abs(a.von - vorher) >= KNACK.schloss.breite && a.von >= 0 && a.bis <= 1 + 1e-9, `${vorher} → ${a.von}`);
  }
});

test('Pfeile: Auch mit einem festen „Zufall“ kommt die Folge zu Ende, und nie dreimal dasselbe hintereinander', () => {
  // Das Gerät rechnet Züge mit konstantem Zufall voraus. Würfelte `folge` neu, bis es passt, hinge es hier ewig.
  for (const wert of [0, 0.25, 0.5, 0.75, 1 - Number.EPSILON]) {
    const fest = (): number => wert, a = neueKnackaufgabe('pfeile', fest, 0);
    assert.ok(a.art === 'pfeile');
    // Die erste Folge und die nächste, die nach dem letzten Pfeil gezogen wird.
    for (let runde = 0; runde < 2; runde++) {
      assert.equal(a.folge.length, KNACK.pfeile.schritte);
      a.folge.forEach((r, n) => assert.ok(RICHTUNGEN.includes(r) && (n < 2 || r !== a.folge[n - 1] || r !== a.folge[n - 2]), `${wert}: ${a.folge}`));
      for (const richtung of [...a.folge]) assert.equal(knackZug(a, { spiel: 'pfeile', richtung }, 0, fest), 'gut');
      assert.equal(a.stelle, 0);
    }
  }
});

test('Pfeile: alle vier kommen vor, und nie dreimal derselbe hintereinander', () => {
  const zufall = zufallAus(6), gesehen = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const a = neueKnackaufgabe('pfeile', zufall, 0) as Extract<Knackaufgabe, { art: 'pfeile' }>;
    assert.equal(a.folge.length, KNACK.pfeile.schritte);
    a.folge.forEach((r, n) => { gesehen.add(r); assert.ok(n < 2 || r !== a.folge[n - 1] || r !== a.folge[n - 2]); });
  }
  assert.deepEqual([...gesehen].sort(), [...RICHTUNGEN].sort());
});

test('Zeiger und Schraube: Beide gehen gleichmäßig, der Zeiger kehrt am Rand um', () => {
  const a: SchlossAufgabe = { art: 'schloss', seit: 10, tempo: 0.5, von: 0, bis: 0.2 }, b: SchraubenAufgabe = { art: 'schraube', von: 0.6, bis: 0.8, tempo: 0.8, haeltSeit: null };
  assert.deepEqual([9, 10, 11, 12, 13, 14, 15].map((t) => zeigerOrt(a, t)), [0, 0, 0.5, 1, 0.5, 0, 0.5]);
  assert.equal(drehung(b, 5), 0);
  b.haeltSeit = 5;
  assert.ok(Math.abs(drehung(b, 6) - 0.8) < 1e-9 && drehung(b, 4) === 0);
  assert.deepEqual([knackSchritt(b, 6.4, 0.35), b.haeltSeit], ['nichts', 5], 'Vielleicht ist das Loslassen noch unterwegs.');
  assert.deepEqual([knackSchritt(b, 6.7, 0.35), b.haeltSeit], ['falsch', null]);
});

test('an jedem Ausgang kommt jedes Spiel vor, und jeder beginnt mit einem anderen', () => {
  const { brett: _immerOffen, ...hinaus } = DURCHGANG.spiele;
  for (const spiele of Object.values(hinaus)) assert.deepEqual([...spiele].sort(), [...ARTEN].sort());
  assert.equal(new Set(Object.values(hinaus).map((s) => s[0])).size, 4);
});
