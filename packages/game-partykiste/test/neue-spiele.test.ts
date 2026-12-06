/**
 * Die Neuerungen vom 06.12.2026 (Robins Entscheidung): Wellenlaenge,
 * Zeitstrahl, „Kenn ich nicht", die Themen von Wer bin ich und das Finale,
 * das doppelt zaehlt. Die Schwierigkeitskurve der Wissensspiele steht in
 * stufen.test.ts neben der Haerte, zu der sie gehoert.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_REGELN,
  FINALE_FAKTOR,
  IDENTITAETEN,
  KENN_ICH_NICHT_MAX,
  PUNKTE,
  SCHLUECKE,
  WER_BIN_ICH_THEMEN,
  ZEITSTRAHL,
  amZug,
  erzeugePartie,
  partykiste,
  richtigeFolge,
  sichtFuer,
  themenAuswahl,
  verarbeite,
  type Identitaet,
  type MinispielId,
  type PartykistePartie,
  type PartykisteRegeln,
  type WellenlaengeRunde,
  type ZeitstrahlRunde,
} from '../src/index.js';

function partie(minispiele: MinispielId[], sitze = 4, runden = 3, extra: Partial<PartykisteRegeln> = {}, botSitze: number[] = []): PartykistePartie {
  return erzeugePartie({ regeln: { ...DEFAULT_REGELN, minispiele, ...extra }, saat: 77, sitze, runden, botSitze, gastSitze: [] });
}

function spieleMitBots(p: PartykistePartie, grenze = 5000): PartykistePartie {
  let stand = p;
  for (let zug = 0; zug < grenze && !stand.fertig; zug++) {
    const sitz = amZug(stand);
    if (sitz === null) break;
    stand = verarbeite(stand, sitz, partykiste.botAction(sichtFuer(stand, sitz), stand.botStufe));
  }
  return stand;
}

function welle(p: PartykistePartie): WellenlaengeRunde {
  if (p.runde.art !== 'wellenlaenge') throw new Error(`falsches Minispiel: ${p.runde.art}`);
  return p.runde;
}

function strahl(p: PartykistePartie): ZeitstrahlRunde {
  if (p.runde.art !== 'zeitstrahl') throw new Error(`falsches Minispiel: ${p.runde.art}`);
  return p.runde;
}

// ---------------------------------------------------------------------------
// Wellenlaenge
// ---------------------------------------------------------------------------

test('Wellenlaenge: das Ziel steht nur in der Sicht des Gebers — bis zur Abrechnung', () => {
  let p = partie(['wellenlaenge'], 5);
  const runde = welle(p);
  assert.ok(runde.ziel >= 5 && runde.ziel <= 95, `Ziel ${runde.ziel}`);
  const pruefe = (stand: PartykistePartie): void => {
    for (let sitz = -1; sitz < stand.sitze; sitz++) {
      const sicht = sichtFuer(stand, sitz);
      if (sicht.daten.art !== 'wellenlaenge') return assert.fail('falsche Sicht');
      const roh = JSON.stringify(sicht);
      if (sitz === runde.geber) {
        assert.equal(sicht.daten.ziel, runde.ziel, 'der Geber sieht sein Ziel');
      } else {
        assert.equal(sicht.daten.ziel, null, `Sitz ${sitz} sieht das Ziel`);
        assert.equal(/"ziel":\d/.test(roh), false, `Sitz ${sitz}: das Ziel reist mit`);
      }
    }
  };
  pruefe(p);
  assert.deepEqual(partykiste.legalActions(p, runde.geber), [{ art: 'hinweisGesagt' }]);
  assert.throws(() => verarbeite(p, (runde.geber + 1) % 5, { art: 'hinweisGesagt' }), /Hinweisgeber/);
  p = verarbeite(p, runde.geber, { art: 'hinweisGesagt' });
  assert.equal(welle(p).schritt, 'raten');
  pruefe(p);
  /* Raten ist nicht aufzaehlbar — leer wie beim Schaetzen. */
  const rater = amZug(p)!;
  assert.notEqual(rater, runde.geber);
  assert.deepEqual(partykiste.legalActions(p, rater), []);
  assert.throws(() => verarbeite(p, runde.geber, { art: 'zeiger', wert: 50 }), /Hinweisgeber/);
  assert.throws(() => verarbeite(p, rater, { art: 'zeiger', wert: 101 }), /0 und 100/);
  const ende = spieleMitBots(p);
  assert.ok(ende.protokoll.length >= 1);
});

test('Wellenlaenge: der Geber ist ein Mensch, solange einer am Tisch sitzt — reihum', () => {
  /* Sitze 0, 1, 3 sind Bots — es gibt nur einen Menschen. */
  const p = partie(['wellenlaenge'], 4, 3, {}, [0, 1, 3]);
  assert.equal(welle(p).geber, 2);
  /* Zwei Menschen: Sie wechseln sich ab. */
  let q = partie(['wellenlaenge'], 4, 3, {}, [0, 1]);
  const geber: number[] = [];
  for (let i = 0; i < 3 && !q.fertig; i++) {
    geber.push(welle(q).geber);
    q = spieleBisRunde(q, i + 1);
  }
  assert.deepEqual(new Set(geber), new Set([2, 3]));
});

function spieleBisRunde(p: PartykistePartie, nr: number): PartykistePartie {
  let stand = p;
  for (let zug = 0; zug < 2000 && !stand.fertig && stand.rundeNr < nr; zug++) {
    const sitz = amZug(stand);
    if (sitz === null) break;
    stand = verarbeite(stand, sitz, partykiste.botAction(sichtFuer(stand, sitz), stand.botStufe));
  }
  return stand;
}

test('Wellenlaenge: Punkte nach Abstand, der Geber bekommt den gerundeten Schnitt, der Weiteste trinkt', () => {
  let p = partie(['wellenlaenge'], 4, 3);
  const r = welle(p);
  p = verarbeite(p, r.geber, { art: 'hinweisGesagt' });
  const rater = [0, 1, 2, 3].filter((s) => s !== r.geber);
  const weit = r.ziel > 50 ? 0 : 100;
  const nah = r.ziel > 50 ? r.ziel - 4 : r.ziel + 4;
  const mittel = r.ziel > 50 ? r.ziel - 10 : r.ziel + 10;
  p = verarbeite(p, rater[0]!, { art: 'zeiger', wert: nah });
  p = verarbeite(p, rater[1]!, { art: 'zeiger', wert: mittel });
  p = verarbeite(p, rater[2]!, { art: 'zeiger', wert: weit });
  assert.equal(p.runde.phase, 'ergebnis');
  const { punkte, schlucke } = p.runde;
  assert.equal(punkte[rater[0]!], PUNKTE.wellenNah);
  assert.equal(punkte[rater[1]!], PUNKTE.wellenMittel);
  assert.equal(punkte[rater[2]!], 0);
  assert.equal(punkte[r.geber], Math.round((PUNKTE.wellenNah + PUNKTE.wellenMittel) / 3));
  assert.equal(schlucke[rater[2]!], SCHLUECKE.wellenWeitester);
  assert.equal(schlucke[r.geber], 0, 'zwei lagen nah dran — der Hinweis war gut');
  /* Jetzt sieht jeder das Ziel und alle Zeiger. */
  const sicht = sichtFuer(p, rater[0]!);
  if (sicht.daten.art !== 'wellenlaenge') return assert.fail('falsche Sicht');
  assert.equal(sicht.daten.ziel, r.ziel);
  assert.equal(sicht.daten.zeiger?.[rater[2]!], weit);
});

test('Wellenlaenge: liegt niemand innerhalb von 20, trinkt auch der Geber', () => {
  let p = partie(['wellenlaenge'], 4, 3);
  const r = welle(p);
  p = verarbeite(p, r.geber, { art: 'hinweisGesagt' });
  const weit = r.ziel > 50 ? 0 : 100;
  for (const s of [0, 1, 2, 3].filter((x) => x !== r.geber)) p = verarbeite(p, s, { art: 'zeiger', wert: weit });
  assert.equal(p.runde.phase, 'ergebnis');
  assert.equal(p.runde.schlucke[r.geber], SCHLUECKE.wellenGeberDaneben);
  assert.equal(p.runde.punkte[r.geber], 0);
});

// ---------------------------------------------------------------------------
// Zeitstrahl
// ---------------------------------------------------------------------------

test('Zeitstrahl: vier Ereignisse mit verschiedenen Jahren, die Jahre erst in der Abrechnung', () => {
  let p = partie(['zeitstrahl'], 4);
  const r = strahl(p);
  assert.equal(r.ereignisse.length, 4);
  assert.equal(new Set(r.ereignisse.map((e) => e.jahr)).size, 4, 'zwei Ereignisse im selben Jahr');
  for (let sitz = -1; sitz < 4; sitz++) {
    const roh = JSON.stringify(sichtFuer(p, sitz));
    assert.equal(roh.includes('"jahr"'), false, `Sitz ${sitz}: ein Jahr reist mit`);
  }
  assert.deepEqual(partykiste.legalActions(p, amZug(p)!), []);
  const ids = r.ereignisse.map((e) => e.id);
  assert.throws(() => verarbeite(p, 0, { art: 'zeitfolge', folge: [ids[0]!, ids[0]!, ids[1]!, ids[2]!] }), /genau einmal/);
  assert.throws(() => verarbeite(p, 0, { art: 'zeitfolge', folge: ids.slice(0, 3) }), /genau einmal/);
  p = spieleMitBots(p, 50);
  const sicht = sichtFuer(spieleBisErgebnis(partie(['zeitstrahl'], 4)), 0);
  if (sicht.daten.art !== 'zeitstrahl') return assert.fail('falsche Sicht');
  assert.ok(sicht.daten.richtig?.every((e, i, alle) => i === 0 || alle[i - 1]!.jahr < e.jahr), 'aufsteigend nach Jahr');
});

function spieleBisErgebnis(p: PartykistePartie): PartykistePartie {
  let stand = p;
  for (let zug = 0; zug < 200 && stand.runde.phase !== 'ergebnis'; zug++) {
    const sitz = amZug(stand);
    if (sitz === null) break;
    stand = verarbeite(stand, sitz, partykiste.botAction(sichtFuer(stand, sitz), stand.botStufe));
  }
  return stand;
}

test('Zeitstrahl: alle vier +3, zwei oder drei +1, einer ein Schluck, keiner zwei', () => {
  let p = partie(['zeitstrahl'], 4);
  const richtig = richtigeFolge(strahl(p).ereignisse).map((e) => e.id);
  const [a, b, c, d] = richtig as [string, string, string, string];
  p = verarbeite(p, 0, { art: 'zeitfolge', folge: [a, b, c, d] });
  p = verarbeite(p, 1, { art: 'zeitfolge', folge: [b, a, c, d] });
  p = verarbeite(p, 2, { art: 'zeitfolge', folge: [b, c, a, d] });
  p = verarbeite(p, 3, { art: 'zeitfolge', folge: [d, c, b, a] });
  assert.equal(p.runde.phase, 'ergebnis');
  assert.deepEqual([...p.runde.punkte], [PUNKTE.zeitstrahlAlle, PUNKTE.zeitstrahlTeil, 0, 0]);
  assert.deepEqual([...p.runde.schlucke], [0, 0, SCHLUECKE.zeitstrahlEins, SCHLUECKE.zeitstrahlNull]);
  const sicht = sichtFuer(p, 2);
  if (sicht.daten.art !== 'zeitstrahl') return assert.fail('falsche Sicht');
  assert.deepEqual(sicht.daten.treffer, [4, 2, 1, 0]);
});

test('Zeitstrahl: ein starker Bot sortiert oefter richtig als ein schwacher', () => {
  const richtig = (stufe: 'anfaenger' | 'genie'): number => {
    let n = 0;
    for (let saat = 1; saat <= 30; saat++) {
      const p = erzeugePartie({ regeln: { ...DEFAULT_REGELN, minispiele: ['zeitstrahl'] }, saat, sitze: 4, runden: 3, botSitze: [0, 1, 2, 3], botStufe: stufe, gastSitze: [] });
      /* Ein Tisch nur aus Bots laeuft ohne Halt durch — gezaehlt wird im Protokoll; ab drei Punkten (im Finale sechs) war alles richtig. */
      const e = spieleMitBots(p);
      n += e.protokoll.flatMap((r) => [...r.punkte]).filter((x) => x >= PUNKTE.zeitstrahlAlle).length;
    }
    return n;
  };
  assert.ok(richtig('genie') > richtig('anfaenger'));
});

test('Wellenlaenge und Zeitstrahl laufen mit Bots durch — auch an einem Tisch ohne Menschen', () => {
  for (const sitze of [4, 12]) {
    const p = erzeugePartie({
      regeln: { ...DEFAULT_REGELN, minispiele: ['wellenlaenge', 'zeitstrahl'] },
      saat: sitze,
      sitze,
      runden: 6,
      botSitze: Array.from({ length: sitze }, (_, i) => i),
      gastSitze: [],
    });
    const ende = spieleMitBots(p);
    assert.equal(ende.fertig, true);
    assert.deepEqual(new Set(ende.protokoll.map((r) => r.art)), new Set(['wellenlaenge', 'zeitstrahl']));
  }
});

// ---------------------------------------------------------------------------
// Kenn ich nicht
// ---------------------------------------------------------------------------

test('Kenn ich nicht: tauscht den Namen sofort, hoechstens dreimal, nie den eigenen', () => {
  let p = partie(['werbinich'], 5, 3);
  if (p.runde.art !== 'werbinich') return assert.fail('falsches Minispiel');
  const vorher = [...p.runde.namen];
  /* Nicht in legalActions — Bots nutzen es nie. */
  for (let s = 0; s < 5; s++) {
    assert.ok(partykiste.legalActions(p, s).every((a) => a.art !== 'kennIchNicht'));
  }
  assert.throws(() => verarbeite(p, 2, { art: 'kennIchNicht', sitz: 2 }), /eigenen/);
  const gesehen = new Set(vorher);
  for (let i = 0; i < KENN_ICH_NICHT_MAX; i++) {
    p = verarbeite(p, (i % 4) + 1 === 2 ? 0 : (i % 4) + 1, { art: 'kennIchNicht', sitz: 2 });
    if (p.runde.art !== 'werbinich') return assert.fail('falsches Minispiel');
    const neu = p.runde.namen[2]!;
    assert.equal(gesehen.has(neu), false, `Tausch ${i + 1}: ${neu} war schon da`);
    gesehen.add(neu);
    assert.equal(p.runde.getauscht?.[2], i + 1);
    /* Die anderen Namen bleiben. */
    for (const s of [0, 1, 3, 4]) assert.equal(p.runde.namen[s], vorher[s]);
  }
  assert.throws(() => verarbeite(p, 0, { art: 'kennIchNicht', sitz: 2 }), /hoechstens/);
  /* Der eigene Name bleibt unsichtbar, auch der neue. */
  if (p.runde.art !== 'werbinich') return assert.fail('falsches Minispiel');
  const neuerName = p.runde.namen[2]!;
  const eigene = sichtFuer(p, 2);
  if (eigene.daten.art !== 'werbinich') return assert.fail('falsche Sicht');
  assert.equal(eigene.daten.namen[2], null);
  assert.equal(JSON.stringify(eigene).includes(neuerName), false, 'der neue eigene Name reist mit');
  assert.equal(JSON.stringify(sichtFuer(p, -1)).includes(neuerName), false, 'der Zuschauer sieht ihn');
  /* Die Sicht sagt, wen ich tauschen darf: nicht mich, nicht den Ausgereizten. */
  const sicht0 = sichtFuer(p, 0);
  if (sicht0.daten.art !== 'werbinich') return assert.fail('falsche Sicht');
  assert.deepEqual([...sicht0.daten.tauschbar], [1, 3, 4]);
  const zuschauer = sichtFuer(p, -1);
  if (zuschauer.daten.art !== 'werbinich') return assert.fail('falsche Sicht');
  assert.deepEqual([...zuschauer.daten.tauschbar], [], 'der Zuschauer tauscht nichts');
});

test('Kenn ich nicht: nicht mehr, wenn der Name erraten ist, und nicht in anderen Minispielen', () => {
  let p = partie(['werbinich'], 4, 3);
  if (p.runde.art !== 'werbinich') return assert.fail('falsches Minispiel');
  const dran = p.runde.amZug;
  p = verarbeite(p, dran, { art: 'geraten', erfolg: true });
  assert.throws(() => verarbeite(p, (dran + 1) % 4, { art: 'kennIchNicht', sitz: dran }), /erraten/);
  const q = partie(['quiz'], 4, 3);
  assert.throws(() => verarbeite(q, 0, { art: 'kennIchNicht', sitz: 1 }), /nur bei Wer bin ich/);
});

test('Kenn ich nicht: der Ersatz kommt spaeter am Abend nicht noch einmal', () => {
  let p = partie(['werbinich'], 6, 5);
  const getauscht: string[] = [];
  const alle: string[] = [];
  for (let zug = 0; zug < 5000 && !p.fertig; zug++) {
    if (p.runde.art === 'werbinich' && p.runde.phase === 'spiel' && (p.runde.getauscht?.[1] ?? 0) === 0 && p.runde.erfolg[1] === -1) {
      p = verarbeite(p, 0, { art: 'kennIchNicht', sitz: 1 });
      if (p.runde.art === 'werbinich') getauscht.push(p.runde.identitaeten[1]!);
    }
    if (p.runde.art === 'werbinich' && p.runde.phase === 'ergebnis' && !alle.includes(`${p.rundeNr}`)) {
      alle.push(`${p.rundeNr}`);
      alle.push(...p.runde.identitaeten);
    }
    const sitz = amZug(p);
    if (sitz === null) break;
    p = verarbeite(p, sitz, partykiste.botAction(sichtFuer(p, sitz), p.botStufe));
  }
  const namen = alle.filter((x) => x.startsWith('p'));
  assert.equal(new Set(namen).size, namen.length, 'ein Name kam zweimal');
  assert.equal(getauscht.length, 5);
});

// ---------------------------------------------------------------------------
// Themen
// ---------------------------------------------------------------------------

test('Themen: validateConfig nimmt null, nichts und bekannte Listen — und meldet Unsinn', () => {
  for (const werBinIchThemen of [undefined, null, ['sport'], ['sport', 'musik']]) {
    assert.deepEqual(partykiste.validateConfig({ ...DEFAULT_REGELN, werBinIchThemen }, 6, 6), [], JSON.stringify(werBinIchThemen));
  }
  for (const unsinn of [[], ['comics'], ['sport', 'sport'], 'sport', 3]) {
    const probleme = partykiste.validateConfig({ ...DEFAULT_REGELN, werBinIchThemen: unsinn }, 6, 6);
    assert.ok(
      probleme.some((x) => x.path === 'werBinIchThemen' && x.messageKey === 'ruleset.partykiste.werBinIchThemen'),
      `${JSON.stringify(unsinn)} ging durch`,
    );
  }
  /* createParty spielt trotzdem — mit dem, was gueltig ist, sonst mit allen. */
  const p = partykiste.createParty({ config: { ...DEFAULT_REGELN, werBinIchThemen: ['comics', 'sport'] } as never, seats: 4, rounds: 3, seed: 1, gastSeats: [] });
  assert.deepEqual(p.regeln.werBinIchThemen, ['sport']);
  assert.deepEqual(sichtFuer(p, 0).werBinIchThemen, ['sport']);
  const q = partykiste.createParty({ config: { ...DEFAULT_REGELN, werBinIchThemen: ['comics'] } as never, seats: 4, rounds: 3, seed: 1, gastSeats: [] });
  assert.equal(q.regeln.werBinIchThemen, null);
  assert.equal(sichtFuer(q, 0).werBinIchThemen, null);
});

test('Themen: erst nur das Thema, dann mit den Namen ohne Thema, dann alle — wie beim Paket', () => {
  const k = (n: number, thema: Identitaet['thema'], start: number): Identitaet[] =>
    Array.from({ length: n }, (_, i) => ({ id: `p${String(start + i).padStart(3, '0')}`, name: `N${start + i}`, ...(thema ? { thema } : {}) }));
  const katalog = [...k(12, 'sport', 1), ...k(5, undefined, 13), ...k(8, 'musik', 18)];
  assert.equal(themenAuswahl(katalog, null, 1, 10).length, 25, 'null = alle');
  assert.deepEqual(themenAuswahl(katalog, ['sport'], 1, 10).map((e) => e.thema), Array(12).fill('sport'), 'genug im Thema');
  const mitOhne = themenAuswahl(katalog, ['musik'], 1, 10);
  assert.equal(mitOhne.length, 13, 'Musik allein reicht nicht: dazu die ohne Thema');
  assert.ok(mitOhne.every((e) => e.thema === 'musik' || e.thema === undefined));
  assert.equal(themenAuswahl(katalog, ['musik'], 1, 20).length, 25, 'reicht auch das nicht: alle');
  /* Die Reihenfolge bleibt die des Katalogs. */
  assert.deepEqual(mitOhne.map((e) => e.id), katalog.filter((e) => e.thema !== 'sport').map((e) => e.id));
});

test('Themen: eine Partie mit Themenwahl spielt — heute ohne eingeordnete Namen weich mit allen', () => {
  assert.equal(WER_BIN_ICH_THEMEN.length, 10);
  const p = partie(['werbinich'], 6, 3, { werBinIchThemen: ['kindheit', 'games'] });
  const ende = spieleMitBots(p);
  assert.equal(ende.fertig, true);
  if (p.runde.art !== 'werbinich') return assert.fail('falsches Minispiel');
  const ids = new Set(IDENTITAETEN.map((e) => e.id));
  assert.ok(p.runde.identitaeten.every((id) => ids.has(id)));
});

// ---------------------------------------------------------------------------
// Finale
// ---------------------------------------------------------------------------

test('Finale: die letzte Runde zaehlt doppelte Punkte, nicht doppelte Schluecke — und die Sicht sagt es', () => {
  let p = partie(['quiz'], 4, 3);
  const finaleSicht: boolean[] = [];
  for (let zug = 0; zug < 500 && !p.fertig; zug++) {
    if (p.runde.phase === 'spiel' && finaleSicht.length === p.rundeNr) finaleSicht.push(sichtFuer(p, 0).finale);
    const sitz = amZug(p);
    if (sitz === null) break;
    p = verarbeite(p, sitz, partykiste.botAction(sichtFuer(p, sitz), p.botStufe));
  }
  assert.deepEqual(finaleSicht, [false, false, true]);
  assert.equal(sichtFuer(p, 0).finale, false, 'nach dem Turnier ist kein Finale mehr');
  for (const runde of p.protokoll) {
    const faktor = runde.nr === 2 ? FINALE_FAKTOR : 1;
    for (const punkte of runde.punkte) assert.ok(punkte === 0 || punkte === PUNKTE.quizRichtig * faktor, `Runde ${runde.nr}: ${punkte}`);
    for (const schlucke of runde.schlucke) assert.ok(schlucke === 0 || schlucke === SCHLUECKE.quizFalsch, `Runde ${runde.nr}: ${schlucke}`);
  }
  /* Der Turnierstand ist die Summe des Protokolls — die doppelten Punkte stehen ueberall gleich. */
  const summe = [0, 1, 2, 3].map((s) => p.protokoll.reduce((n, r) => n + (r.punkte[s] ?? 0), 0));
  assert.deepEqual([...p.punkte], summe);
});
