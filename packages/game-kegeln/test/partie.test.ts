import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kegeln, erstellen, werfen, verlassen, sichtFuer, botWurf, wurfRechnen, ankunft, richtungFuer, VOLL, anzahl, KEGEL, type Partie } from '../src/index.js';

const feste = (ns: number[]) => { let i = 0; return (_e: unknown, stehend: number) => { const n = ns[i++ % ns.length]!; let m = 0, k = 0; for (let b = 0; b < 10 && k < n; b++) if (stehend & (1 << b)) { m |= 1 << b; k++; } return m; }; };
const E = { x: 0, richtung: 0, kraft: 500, drall: 0 };

test('reihum: ein Durchgang je Spieler, zweiter Wurf auf die übrigen Kegel', () => {
  let p = erstellen(2, { durchgaenge: 5 });
  p = werfen(p, 0, E, feste([7]));
  assert.equal(p.amZug, 0);
  assert.equal(anzahl(p.stehend), 3);
  assert.throws(() => werfen(p, 1, E, feste([1])));
  p = werfen(p, 0, E, feste([2]));
  assert.equal(p.amZug, 1);
  assert.equal(p.stehend, VOLL);
  p = werfen(p, 1, E, feste([10]));
  assert.equal(p.amZug, 0, 'Strike beendet den Durchgang');
  assert.deepEqual(p.wuerfe, [[7, 2], [10]]);
});

test('Gefallene werden auf die stehenden beschnitten', () => {
  let p = erstellen(1, { durchgaenge: 5 });
  p = werfen(p, 0, E, () => 0b11);
  p = werfen(p, 0, E, () => VOLL);
  assert.deepEqual(p.wuerfe[0], [2, 8]);
});

test('ungültige Eingaben werden abgewiesen', () => {
  const p = erstellen(1);
  for (const e of [null, {}, { ...E, x: 5000 }, { ...E, kraft: -1 }, { ...E, drall: 0.5 }, { ...E, richtung: '0' }]) assert.throws(() => werfen(p, 0, e, feste([1])));
});

test('letzter Durchgang mit drei Würfen, dann Ende', () => {
  let p = erstellen(1, { durchgaenge: 5 });
  for (let i = 0; i < 7; i++) p = werfen(p, 0, E, feste([10]));
  assert.equal(p.fertig, true);
  assert.equal(sichtFuer(p, 0).boegen[0]!.gesamt, 150);
});

test('wer geht, wird übersprungen; geht der Letzte, endet die Partie', () => {
  let p = erstellen(3, { durchgaenge: 5 });
  p = verlassen(p, 1);
  p = werfen(p, 0, E, feste([10]));
  assert.equal(p.amZug, 2);
  p = verlassen(p, 2);
  assert.equal(p.amZug, 0);
  p = verlassen(p, 0);
  assert.equal(p.fertig, true);
});

test('Sicht liefert nur den Zuwachs ab dem Cursor', () => {
  let p = erstellen(1, { durchgaenge: 5 });
  p = werfen(p, 0, E, feste([3]));
  p = werfen(p, 0, E, feste([3]));
  const s = sichtFuer(p, 0, 1);
  assert.equal(s.abIndex, 1);
  assert.equal(s.protokoll.length, 1);
  assert.equal(s.wurfNr, 2);
});

test('Physik: bitgleich wiederholbar, Rinne erkannt, Treffer in die Tasche räumt ab', () => {
  const e = { x: 240, richtung: richtungFuer(240, 560, -520, 0.065), kraft: 560, drall: -520 };
  const a = wurfRechnen(e), b = wurfRechnen(e);
  assert.deepEqual([...a.bilder], [...b.bilder]);
  assert.ok(anzahl(a.gefallen) >= 8, `Tasche: ${anzahl(a.gefallen)} Kegel`);
  const rinne = wurfRechnen({ x: 400, richtung: 300, kraft: 500, drall: 0 });
  assert.ok(rinne.rinne >= 0);
  assert.equal(rinne.gefallen, 0);
  // Vorschau und Physik laufen bis zu den Kegeln gleich.
  const ziel = ankunft(e)!;
  const bild = a.ankunft;
  assert.ok(Math.abs(a.bilder[bild * 73]! - ziel) < 0.03, `Vorschau ${ziel} gegen Physik ${a.bilder[bild * 73]}`);
});

test('Spare: nur die stehenden Kegel stehen in der Welt', () => {
  const nur10 = 1 << 9;
  const a = wurfRechnen({ x: -200, richtung: 340, kraft: 800, drall: 0 }, nur10);
  assert.equal(a.vorher, nur10);
  assert.equal(a.gefallen & ~nur10, 0);
  assert.ok(KEGEL[9]!.x > 0);
});

test('Modul: ganze Botpartie zu viert, deterministisch und mit Rangliste', () => {
  const spiele = (): Partie => {
    let p = kegeln.createParty({ config: { durchgaenge: 5 }, seats: 4, rounds: 1, seed: 7 } as never);
    let n = 0;
    while (!kegeln.isFinished(p) && n++ < 200) {
      const s = kegeln.currentActor(p)!;
      p = kegeln.act(p, s, kegeln.botAction(kegeln.viewFor(p, s), 'standard'));
    }
    return p;
  };
  const p = spiele();
  assert.equal(kegeln.isFinished(p), true);
  const st = kegeln.standings(p);
  assert.equal(st.length, 4);
  assert.ok(st.some(x => x.place === 1));
  assert.deepEqual(spiele().wuerfe, p.wuerfe);
  // Ein Bot-Durchschnitt zwischen schwach und Profi.
  const schnitt = st.reduce((s, x) => s + x.points, 0) / 4;
  assert.ok(schnitt > 40 && schnitt < 150, `Schnitt ${schnitt}`);
  const json = JSON.parse(JSON.stringify(kegeln.serialize(p)));
  assert.deepEqual(kegeln.deserialize(json), p);
});

test('Modul: Gerät kann sich nicht als Bot ausgeben, Bot-Stufen streuen verschieden', () => {
  const a = kegeln.vomGeraet!({ art: 'wurf', eingabe: E, bot: true });
  assert.deepEqual(a, { art: 'wurf', eingabe: E });
  const g = botWurf(VOLL, 3, 0, 'genie'), f = botWurf(VOLL, 3, 0, 'anfaenger');
  assert.notDeepEqual(g, f);
  assert.deepEqual(kegeln.validateConfig({ durchgaenge: 7 }, 2, 1).length, 1);
  assert.deepEqual(kegeln.validateConfig({ durchgaenge: 5 }, 2, 1), []);
});

test('Wurfnummer bindet den Wurf an den Stand: verspätete oder doppelte Würfe zählen nicht', () => {
  let p = erstellen(1, { durchgaenge: 5 });
  p = werfen(p, 0, E, feste([3]), false, 1);
  assert.throws(() => werfen(p, 0, E, feste([3]), false, 1), /älteren Stand/);
  p = werfen(p, 0, E, feste([3]), false, 2);
  assert.equal(p.protokoll.length, 2);
});

test('frischer Satz: nach einer Null ist „alle zehn“ ein Spare, im letzten Durchgang X – / und – / X', () => {
  let p = erstellen(1, { durchgaenge: 5 });
  p = werfen(p, 0, E, feste([0]));
  assert.equal(p.protokoll[0]!.frisch, true);
  assert.equal(sichtFuer(p, 0).frisch, false, 'zweiter Wurf auf zehn stehende ist kein frischer Satz');
  p = werfen(p, 0, E, feste([10]));
  assert.equal(p.protokoll[1]!.frisch, false);
  // Bis zum letzten Durchgang auffüllen
  for (let i = 0; i < 3; i++) p = werfen(p, 0, E, feste([10]));
  // Letzter Durchgang: X – /
  p = werfen(p, 0, E, feste([10]));
  assert.equal(sichtFuer(p, 0).frisch, true, 'nach X frisch');
  p = werfen(p, 0, E, feste([0]));
  assert.equal(sichtFuer(p, 0).frisch, false, 'nach X – nicht frisch');
  p = werfen(p, 0, E, feste([10]));
  assert.equal(p.fertig, true);
  assert.deepEqual(sichtFuer(p, 0).boegen[0]!.durchgaenge[4]!.zeichen, ['X', '-', '/']);
  let q = erstellen(1, { durchgaenge: 5 });
  for (let i = 0; i < 8; i++) q = werfen(q, 0, E, feste([0]));
  q = werfen(q, 0, E, feste([0]));
  q = werfen(q, 0, E, feste([10]));
  assert.equal(sichtFuer(q, 0).frisch, true, 'nach – / frisch');
  q = werfen(q, 0, E, feste([10]));
  assert.deepEqual(sichtFuer(q, 0).boegen[0]!.durchgaenge[4]!.zeichen, ['-', '/', 'X']);
});

test('Sicht trägt die Rangliste des Moduls (Gleichstand teilt den Platz, wer ging steht hinten)', () => {
  let p = erstellen(3, { durchgaenge: 5 });
  p = verlassen(p, 2);
  const s = sichtFuer(p, null);
  assert.deepEqual(s.rangliste.map((r) => r.platz), [1, 1, 3]);
  assert.equal(s.rangliste[2]!.verlassen, true);
});

test('Modul: online ist die Wurfnummer Pflicht, die Anfrage-ID steht im Protokoll (nur bei Menschen)', () => {
  let p = kegeln.createParty({ config: { durchgaenge: 5 }, seats: 2, rounds: 1, seed: 1 } as never);
  assert.throws(() => kegeln.act(p, 0, { art: 'wurf', eingabe: E }), /Wurfnummer/);
  p = kegeln.act(p, 0, kegeln.vomGeraet!({ art: 'wurf', eingabe: E, nr: 1, anfrage: 'abc-1', bot: true } as never));
  assert.equal(p.protokoll[0]!.anfrage, 'abc-1');
  assert.equal(p.protokoll[0]!.bot, undefined);
  assert.throws(() => kegeln.act(p, 0, { art: 'wurf', eingabe: E, nr: 1 }), /älteren Stand/);
  const s = kegeln.viewFor(p, p.amZug);
  const b = kegeln.act(p, p.amZug, kegeln.botAction(s, 'standard'));
  assert.equal(b.protokoll[1]!.bot, true);
  assert.equal(b.protokoll[1]!.anfrage, undefined);
  // Unsinnige Kennungen werden nicht übernommen
  const q = kegeln.act(kegeln.createParty({ config: { durchgaenge: 5 }, seats: 1, rounds: 1, seed: 1 } as never), 0, { art: 'wurf', eingabe: E, nr: 1, anfrage: '<script>' });
  assert.equal(q.protokoll[0]!.anfrage, undefined);
});

test('Modul: fertiger Bogen meldet Bestleistung je Länge, Gegangene nicht', () => {
  let p = kegeln.createParty({ config: { durchgaenge: 5 }, seats: 2, rounds: 1, seed: 3 } as never);
  p = kegeln.markLeft(p, 1);
  let n = 0;
  while (!kegeln.isFinished(p) && n++ < 50) {
    const s = kegeln.currentActor(p)!;
    p = kegeln.act(p, s, kegeln.botAction(kegeln.viewFor(p, s), 'genie'));
  }
  const st = kegeln.standings(p) as (ReturnType<typeof kegeln.standings>[number] & { bestleistungen?: { inhaltId: string; wert: number; richtung: string }[] })[];
  assert.deepEqual(st[0]!.bestleistungen, [{ inhaltId: 'kurz', wert: st[0]!.points, richtung: 'hoch' }]);
  assert.equal(st[1]!.bestleistungen, undefined);
  const laufend = kegeln.standings(kegeln.createParty({ config: { durchgaenge: 10 }, seats: 1, rounds: 1, seed: 1 } as never)) as { bestleistungen?: unknown }[];
  assert.equal(laufend[0]!.bestleistungen, undefined);
});
