import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KARTEN, beendeZug, erzeugePartie, karte, korrigiere, menschenIm, punkte, revanche, tabro, verarbeite, type TabroPartie } from '../src/index.js';

const neu = (seats = 6, rounds = 2, botSeats: number[] = [], seed = 7): TabroPartie =>
  tabro.createParty({ config: {}, seats, rounds, seed, botSeats });

const los = (p: TabroPartie): TabroPartie => tabro.act(p, tabro.currentActor(p)!, { art: 'los' });
/** Bis der erste Erklärer spricht. */
const imZug = (p = neu()): TabroPartie => los(los(p));
const waechter = (p: TabroPartie): number => p.teams.findIndex((t) => t !== p.amTeam);
const rater = (p: TabroPartie): number => p.teams.findIndex((t, s) => t === p.amTeam && s !== p.erklaerer);

test('Teams: Menschen gleichmäßig verteilt, Bots füllen auf, Mischen ändert die Aufteilung', () => {
  const p = neu(8, 2, [4, 5, 6, 7]);
  assert.deepEqual([menschenIm(p, 0).length, menschenIm(p, 1).length], [2, 2]);
  assert.equal(p.teams.filter((t) => t === 0).length, 4);
  let q = p;
  const gesehen = new Set([q.teams.join('')]);
  for (let i = 0; i < 6; i++) { q = tabro.act(q, 0, { art: 'mischen' }); gesehen.add(q.teams.join('')); }
  assert.ok(gesehen.size > 1);
});

test('Aufstellung: jeder wechselt selbst, fremde Plätze nur der Tischöffner, kein Team wird leer', () => {
  let p = neu(4);
  const vorher = p.teams[2];
  p = tabro.act(p, 2, { art: 'wechsel', sitz: 2 });
  assert.notEqual(p.teams[2], vorher);
  assert.throws(() => tabro.act(p, 2, { art: 'wechsel', sitz: 3 }));
  assert.throws(() => tabro.act(p, 2, { art: 'los' }));
  const allein = p.teams.findIndex((t) => p.teams.filter((x) => x === t).length === 1);
  assert.ok(allein >= 0);
  assert.throws(() => tabro.act(p, 0, { art: 'wechsel', sitz: allein }));
});

test('Punkte: erraten +1, dreimal weiter frei, danach −1, Summer −1', () => {
  let p = imZug();
  const e = p.erklaerer!;
  p = tabro.act(p, e, { art: 'erraten', karte: p.karteNr });
  assert.equal(tabro.viewFor(p, e).zugPunkte, 1);
  for (let i = 0; i < 3; i++) p = tabro.act(p, e, { art: 'weiter', karte: p.karteNr });
  assert.equal(tabro.viewFor(p, e).zugPunkte, 1);
  assert.equal(tabro.viewFor(p, e).weiterFrei, 0);
  p = tabro.act(p, e, { art: 'weiter', karte: p.karteNr });
  assert.equal(tabro.viewFor(p, e).zugPunkte, 0);
  p = tabro.act(p, waechter(p), { art: 'verboten', karte: p.karteNr });
  assert.equal(tabro.viewFor(p, e).zugPunkte, -1);
  assert.equal(tabro.viewFor(p, e).punkte[p.amTeam], -1);
});

test('ein verspäteter Tipp trifft nicht die nächste Karte', () => {
  const p = imZug();
  const danach = tabro.act(p, waechter(p), { art: 'verboten', karte: p.karteNr });
  assert.equal(tabro.act(danach, p.erklaerer!, { art: 'erraten', karte: p.karteNr }), danach);
});

test('Ratende und Bots dürfen weder punkten noch summen', () => {
  const p = imZug();
  assert.throws(() => tabro.act(p, rater(p), { art: 'erraten', karte: p.karteNr }));
  assert.throws(() => tabro.act(p, rater(p), { art: 'verboten', karte: p.karteNr }));
  assert.deepEqual(tabro.legalActions(p, rater(p)), []);
  const q = imZug(neu(8, 2, [4, 5, 6, 7]));
  for (const bot of [4, 5, 6, 7]) {
    assert.deepEqual(tabro.legalActions(q, bot), []);
    assert.throws(() => tabro.act(q, bot, { art: 'verboten', karte: q.karteNr }));
  }
});

test('das ratende Team und Zuschauer bekommen die Karte nie — über eine ganze Partie', () => {
  /* Geprüft wird der verschickte Text, nicht das Feld `karte`: Ein zweites
     Feld, das den Begriff mitträgt, fiele sonst nicht auf. */
  let p = neu(6, 3);
  let geprueft = 0;
  const pruefe = (): void => {
    if (p.phase !== 'erklaeren') return;
    const offen = karte(p);
    const heikel = [offen.begriff, ...p.zugKarten.map((k) => k.begriff)];
    const blind = p.teams.flatMap((t, s) => (t === p.amTeam && s !== p.erklaerer ? [tabro.viewFor(p, s)] : []));
    for (const sicht of [...blind, tabro.spectatorView(p)]) {
      assert.equal(sicht.karte, null);
      const text = JSON.stringify(sicht);
      for (const begriff of heikel) assert.ok(!text.includes(JSON.stringify(begriff)), begriff);
      assert.ok(!text.includes(JSON.stringify(offen.verboten).slice(1, -1)));
      assert.ok(!text.includes('stapel') && !text.includes('saat'));
      geprueft++;
    }
    for (const s of [p.erklaerer!, waechter(p)]) assert.equal(tabro.viewFor(p, s).karte?.begriff, offen.begriff);
  };
  while (!tabro.isFinished(p)) {
    if (p.phase !== 'erklaeren') { p = los(p); pruefe(); continue; }
    for (const art of ['erraten', 'weiter', 'verboten', 'erraten'] as const) {
      p = tabro.act(p, art === 'verboten' ? waechter(p) : p.erklaerer!, { art, karte: p.karteNr });
      pruefe();
    }
    p = tabro.advanceInterlude!(p);
  }
  assert.ok(geprueft >= 6 * 5 * 3, `nur ${geprueft} Sichten geprüft`);
});

test('reihum: Bei drei gegen drei erklärt in drei Runden jeder genau einmal, keine Karte kommt doppelt', () => {
  let p = neu(6, 3);
  while (!tabro.isFinished(p)) p = p.phase === 'erklaeren' ? tabro.advanceInterlude!(p) : los(p);
  assert.deepEqual(p.verlauf.map((z) => z.erklaerer).sort(), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(p.verlauf.map((z) => z.runde), [1, 1, 2, 2, 3, 3]);
  const begriffe = p.verlauf.flatMap((z) => z.karten.map((k) => k.begriff));
  assert.equal(new Set(begriffe).size, begriffe.length);
  assert.ok(KARTEN.length > begriffe.length);
});

test('Endstand: das ganze Siegerteam auf Platz 1, das andere dahinter; Gleichstand teilt', () => {
  let p = imZug(neu(6, 1));
  const sieger = p.amTeam;
  p = tabro.act(p, p.erklaerer!, { art: 'erraten', karte: p.karteNr });
  p = tabro.advanceInterlude!(p);
  p = tabro.advanceInterlude!(los(p));
  assert.ok(tabro.isFinished(p));
  assert.equal(tabro.viewFor(p, 0).sieger, sieger);
  for (const s of tabro.standings(p)) assert.equal(s.place, p.teams[s.seat] === sieger ? 1 : 4);
  let gleich = neu(6, 1);
  while (!tabro.isFinished(gleich)) gleich = gleich.phase === 'erklaeren' ? tabro.advanceInterlude!(gleich) : los(gleich);
  assert.ok(tabro.standings(gleich).every((s) => s.place === 1));
});

test('Endstand: Gegangene stehen hinter allen, egal in welchem Team, und nie auf Platz 1', () => {
  const ende = (weg: (p: TabroPartie) => number[]): { p: TabroPartie; plaetze: (sieger: boolean) => number[]; hinten: number[] } => {
    let p = imZug(neu(6, 1));
    const sieger = p.amTeam;
    p = tabro.act(p, p.erklaerer!, { art: 'erraten', karte: p.karteNr });
    p = tabro.advanceInterlude!(p);
    p = tabro.advanceInterlude!(los(p));
    for (const sitz of weg(p)) p = tabro.markLeft(p, sitz);
    const stand = tabro.standings(p);
    assert.ok(stand.every((s) => s.left === p.ausgestiegen.includes(s.seat)));
    return {
      p,
      plaetze: (gewonnen) => stand.filter((s) => !s.left && (p.teams[s.seat] === sieger) === gewonnen).map((s) => s.place),
      hinten: stand.filter((s) => s.left).map((s) => s.place),
    };
  };
  const erster = (p: TabroPartie): number => p.verlauf[0]!.team;

  const imSieger = ende((p) => [p.teams.findIndex((t) => t === erster(p))]);
  assert.deepEqual([imSieger.plaetze(true), imSieger.plaetze(false), imSieger.hinten], [[1, 1], [3, 3, 3], [6]]);
  const imVerlierer = ende((p) => [p.teams.findIndex((t) => t !== erster(p))]);
  assert.deepEqual([imVerlierer.plaetze(true), imVerlierer.plaetze(false), imVerlierer.hinten], [[1, 1, 1], [4, 4], [6]]);
  const alleSieger = ende((p) => p.teams.flatMap((t, s) => (t === erster(p) ? [s] : [])));
  assert.deepEqual([alleSieger.plaetze(false), alleSieger.hinten], [[2, 2, 2], [4, 4, 4]]);
  const alle = ende((p) => p.teams.map((_, s) => s));
  assert.deepEqual(alle.hinten, [2, 2, 2, 2, 2, 2]);
});

test('wer allein gegen Bots durchtippt, gewinnt nichts', () => {
  let p = imZug(neu(4, 2, [1, 2, 3]));
  while (!tabro.isFinished(p)) {
    if (p.phase === 'bereit') { p = los(p); continue; }
    p = tabro.act(p, 0, { art: 'erraten', karte: p.karteNr });
    p = tabro.advanceInterlude!(p);
  }
  assert.ok(p.verlauf.every((z) => z.erklaerer === 0));
  assert.equal(tabro.viewFor(p, 0).sieger, null);
  assert.ok(tabro.standings(p).every((s) => s.place === 1));
});

test('wer „Los" verpasst oder abgibt, wird vom Nächsten aus dem Team vertreten', () => {
  const p = los(neu());
  const erster = p.erklaerer!;
  const q = tabro.advancePhase!(p);
  assert.equal(q.phase, 'bereit');
  assert.notEqual(q.erklaerer, erster);
  assert.equal(q.teams[q.erklaerer!], p.amTeam);
  assert.notEqual(tabro.phaseKey!(p), tabro.phaseKey!(q));
});

test('steigt der Erklärer mitten im Zug aus, zählt der Zug und es geht weiter', () => {
  let p = imZug();
  const weg = p.erklaerer!;
  p = tabro.act(p, weg, { art: 'erraten', karte: p.karteNr });
  p = tabro.markLeft(p, weg);
  assert.equal(p.verlauf[0]!.punkte, 1);
  assert.equal(p.phase, 'bereit');
  assert.deepEqual(tabro.legalActions(p, weg), []);
  while (!tabro.isFinished(p)) p = p.phase === 'erklaeren' ? tabro.advanceInterlude!(p) : los(p);
  assert.ok(p.verlauf.slice(1).every((z) => z.erklaerer !== weg));
});

test('ein Handy: feste Teams, ein Platz je Team genügt', () => {
  let p = erzeugePartie({ saat: 'a', sitze: 2, runden: 1, botSitze: [], teams: [0, 1] });
  assert.deepEqual(p.teams, [0, 1]);
  p = verarbeite(p, 0, { art: 'los' });
  assert.equal(p.teams[p.erklaerer!], p.amTeam);
});

test('Korrektur: der Zug wird neu gerechnet, auch welches „Weiter" kostet', () => {
  let p = imZug(neu(6, 1));
  const team = p.amTeam;
  for (const art of ['weiter', 'weiter', 'weiter', 'weiter', 'erraten'] as const) p = tabro.act(p, p.erklaerer!, { art, karte: p.karteNr });
  assert.equal(korrigiere(p, 0, 'erraten'), p, 'im laufenden Zug gibt es nichts zu korrigieren');
  p = beendeZug(p);
  assert.deepEqual(p.verlauf.at(-1)!.karten.map((k) => k.wert), [0, 0, 0, -1, 1, 0]);
  p = korrigiere(p, 0, 'erraten');
  assert.deepEqual(p.verlauf.at(-1)!.karten.map((k) => k.wert), [1, 0, 0, 0, 1, 0]);
  assert.equal(punkte(p)[team], 2);
  // Die letzte Karte: gerade noch erraten, und wieder zurück.
  p = korrigiere(p, 5, 'erraten');
  assert.equal(punkte(p)[team], 3);
  p = korrigiere(p, 5, 'offen');
  assert.equal(punkte(p)[team], 2);
  assert.equal(korrigiere(p, 0, 'offen'), p);
  assert.equal(korrigiere(p, 9, 'erraten'), p);
});

test('Revanche: gleiche Teams, das andere Team beginnt, erst die ungesehenen Karten', () => {
  let p = imZug(neu(6, 1));
  p = tabro.act(p, p.erklaerer!, { art: 'erraten', karte: p.karteNr });
  p = beendeZug(p);
  const q = revanche(p, 'neu');
  assert.deepEqual([q.phase, q.verlauf.length, q.karteNr], ['aufstellung', 0, 0]);
  assert.deepEqual(q.teams, p.teams);
  assert.notEqual(q.startTeam, p.startTeam);
  assert.equal(karte(q), karte(p));
  assert.equal(new Set(q.stapel).size, KARTEN.length);
});

test('„Jemand anders soll erklären" steht nur zur Wahl, solange im Team noch jemand übernehmen kann', () => {
  let p = los(neu(4));
  const erster = p.erklaerer!;
  assert.deepEqual(tabro.legalActions(p, erster), [{ art: 'los' }, { art: 'auslassen' }]);
  p = tabro.act(p, erster, { art: 'auslassen' });
  const zweiter = p.erklaerer!;
  assert.equal(p.teams[zweiter], p.teams[erster]);
  assert.deepEqual(tabro.legalActions(p, zweiter), [{ art: 'los' }], 'der Erste hat schon abgegeben');
  assert.deepEqual(tabro.legalActions(p, erster), []);
  // Ältere Apps zeigen den Knopf immer, und der Bot schickt es für vertretene Sitze.
  assert.deepEqual(tabro.botAction(tabro.viewFor(p, zweiter)), { art: 'auslassen' });
  const danach = tabro.act(p, zweiter, { art: 'auslassen' });
  assert.notEqual(danach.amTeam, p.amTeam);
});

test('Abgeben: Bots und Ausgestiegene zählen nicht als jemand, der übernimmt', () => {
  const mitBots = los(neu(4, 2, [2, 3]));
  assert.deepEqual(tabro.legalActions(mitBots, mitBots.erklaerer!), [{ art: 'los' }]);
  const p = los(neu(4));
  const ohne = tabro.markLeft(p, rater(p));
  assert.deepEqual(tabro.legalActions(ohne, ohne.erklaerer!), [{ art: 'los' }]);
});

test('nach einem Ausstieg geht es weiter, solange beide Teams zu zweit sind', () => {
  const weiter = tabro.meta.weiterNachAusstieg!;
  const p = los(neu(6));
  const [a, b, c] = menschenIm(p, 0) as [number, number, number];
  assert.equal(weiter(tabro.markLeft(p, a)), true);
  assert.equal(weiter(tabro.markLeft(tabro.markLeft(p, a), b)), false);
  assert.equal(weiter(tabro.markLeft(tabro.markLeft(p, c), menschenIm(p, 1)[0]!)), true);
  assert.equal(weiter(tabro.markLeft(neu(4), 1)), false);
});

test('nur abgegeben heißt: nichts gespielt; ein einziger erklärter Zug genügt', () => {
  let p = los(neu(4, 1));
  while (!tabro.isFinished(p)) p = tabro.act(p, p.erklaerer!, { art: 'auslassen' });
  assert.equal(tabro.nichtGespielt!(p), true);
  assert.equal(tabro.nichtGespielt!(beendeZug(imZug())), false);
});
