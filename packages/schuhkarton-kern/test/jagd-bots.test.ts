/**
 * Bots: Sie spielen, was ein Mensch spielen könnte, und wissen nicht mehr als er.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { stoert } from '../src/jagd/alien-hand.js';
import { DINGE, DURCHGAENGE, INNEN, KARTONWEGE, MAUER, MOEBEL, STARTLOCH, STARTPLAETZE, STATIONEN, bisKarton, drinnen, freieSicht, imKarton } from '../src/jagd/arena.js';
import { hinterGlas } from '../src/jagd/biosphaere.js';
import { lagemacher, netz, sucheWege, wegNach, weit } from '../src/jagd/bots/gemeinsam.js';
import { JAGD, MENSCHEN, STAERKEN, type Staerke } from '../src/jagd/bots/werte.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Aktion, Ereignis, Mensch, MenschId, Punkt, Sicht } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, SPIELE, WEG, WURF, lichtWeite } from '../src/jagd/werte.js';
import { wellenankunft } from '../src/jagd/horchen.js';
import { zufallAus } from '../src/zufall.js';
import { botsVon, lausche, mit, mitschrift } from './jagd-bots-hilfe.js';
import { IM_KARTON, handUeber, raeumeAus, repariere, runde, rundeMitAlien, takte, zeige } from './jagd-hilfe.js';
import { bis, stufe } from './jagd-spiele-hilfe.js';

/** Wo am Anfang der Runde was steht. */
const LAGE = lagemacher()(runde().welt);
/** Nicht im Terrarium: Durch dessen Scheiben greift keine Hand, dort hat keiner Grund zu fliehen. */
const OFFEN = netz().knoten.filter((n) => n.y === 0 && drinnen(n) && !hinterGlas(n) && !LAGE.zu[n.nr] && !LAGE.deckt[n.nr]);
/** Unter dem Boden bei diesem Loch: Dort findet ihn niemand, was das Alien auch hochhebt. Nur horchen darf es hier nicht, das verriete ihn. */
function unterDemBoden(r: Runde, f: Mensch, nr = 1): void {
  versetze(f, DURCHGAENGE[nr]!.b);
  r.welt.alien.horchPause = 9;
}

// ---------------------------------------------------------------- Nur die Sicht

test('Bots kommen an nichts als die Sicht: kein Import der Welt, der Runde oder eines Regelteils', () => {
  // Die Spiele, tun, krach, horchen, fensterplatz, das Bad, die Blätter der Liane, das Reiten und die Wege der Kreatur rechnen nur: Damit weiß ein Gerät, wo der Zeiger steht, was der Knopf gerade bewirkt, wo etwas quietscht, wann die Welle da ist ob oben ein Papierflugzeug hängt und wann ein Blatt umkehrt.
  // gruen, biosphaere, wildgarten, garagenplan, terrarienraum und einstieg sind wie grund nur Landkarte: wo Gras, Busch, Heckengang, Terrarium und Baum liegen und von wo man in einen Durchgang läuft, nicht wer darin ist.
  const erlaubt = /^(\.\/(gemeinsam|werte|wesen|knacker|knacker-mehr|waffen|wasser|flieger|blatthand|netzhand|ritt|schwimmer)|\.\.\/(\.\.\/zufall|typen|werte|arena|deckung|grund|gruen|tunnel|einstieg|rohre|stadt|stadtnetz|karton|bewegung|fensterplatz|horchen|krach|lasernetz|aquarium|beckenleben|beckenkoerper|tun|fliegerlage|fliegerplatz|garagenplan|terrarienraum|eimerplatz|badezimmer|badmoebel|wildgarten|wildflaechen|biosphaere|wanne|blattsprung|ritt|kreaturwege|knack\/[a-z]+|spiele\/(motor|heizung|rohr|teller|schalter|waffen\/[a-z]+)))\.js$/;
  for (const datei of ['mensch', 'alien', 'knacker', 'knacker-mehr', 'flieger', 'blatthand', 'netzhand', 'ritt', 'schwimmer', 'gemeinsam', 'waffen', 'werte', 'wesen']) {
    const text = readFileSync(new URL(`../../src/jagd/bots/${datei}.ts`, import.meta.url), 'utf8');
    for (const [, woher] of text.matchAll(/from '([^']+)'/g)) assert.match(woher!, erlaubt, `${datei}.ts`);
  }
});

test('der Alien-Bot weiß nicht, wo Versteckte sind: Bis er jemanden sieht, tut er in jeder Runde dasselbe', () => {
  let gemeinsam = 0;
  for (const startwert of [3, 11, 29]) {
    const laeufe = [3, 15, 26, 48].map((ding) => {
      const r = rundeMitAlien(1, startwert), f = r.welt.menschen[0]!, { x, z } = DINGE[ding]!;
      for (let i = 0; i < 20; i++) { versetze(f, { x, y: 0, z }); r.schritt(); }
      // Sein Abdruck dort zeigte dem Alien den Weg.
      r.welt.spuren.fill(null);
      r.setzeBot(0, true);
      const zeilen = mitschrift(r, 0);
      // Hebt er zufällig genau dieses Ding, sieht er ihn, und das darf er. Bis dahin gilt der Vergleich.
      while (stufe(r) === null && r.sichtFuer(0, r.letztesEreignis).menschen.length === 0) { versetze(f, { x, y: 0, z }); r.schritt(); }
      return { zeilen, bis: r.welt.zeit };
    });
    const ende = Math.min(...laeufe.map((l) => l.bis)), [a, ...rest] = laeufe.map((l) => l.zeilen.filter((z) => z.um < ende));
    for (const b of rest) assert.deepEqual(b, a);
    gemeinsam += a!.length;
  }
  assert.ok(gemeinsam > 200, `nur ${gemeinsam} Handgriffe verglichen`);
});

test('auch unter dem Boden nicht: 60 s lang dieselben Handgriffe, gleich in welchem Tunnel jemand steckt, solange es nicht horcht', () => {
  for (const startwert of [3, 11]) {
    const tat = [1, 5, 12].map((nr) => {
      const r = runde(1, startwert), zeilen = mitschrift(r, 0);
      r.setzeBot(0, true);
      for (let i = 0; i < 60 / DT; i++) { unterDemBoden(r, r.welt.menschen[0]!, nr); r.schritt(); }
      return zeilen;
    });
    assert.ok(tat[0]!.length > 300);
    for (const andere of tat.slice(1)) assert.deepEqual(andere, tat[0]);
  }
});

test('wen es geschleudert hat, lässt es liegen, bis er wieder steht: Es jagt die anderen und wartet nicht über ihm', () => {
  let danach = 0;
  for (const startwert of [2, 5, 9, 14, 23, 31]) {
    const r = rundeMitAlien(2, startwert), [f, g] = r.welt.menschen as [Mensch, Mensch], { alien } = r.welt, liegt = (): boolean => f.zustand === 'geworfen';
    // Einen hat es in der Hand, der andere rennt durch den Vorgarten.
    versetze(f, { x: 24, y: 0, z: -5 }); versetze(g, { x: 30, y: 0, z: -5 });
    handUeber(r, { x: 24, z: -5 }); f.zustand = 'zappelt'; alien.traegt = { id: f.id, seit: r.welt.zeit - 1 };
    r.setzeBot(0, true);
    bis(r, liegt);
    let darueber = 0, lag = 0;
    for (; liegt(); lag++) {
      // Der andere steht nicht mehr in der Nähe, sonst hätte es zu tun.
      if (lag === 5) versetze(g, { x: 60, y: 0, z: 40 });
      r.schritt();
      assert.notEqual(alien.traegt?.id, f.id, `Startwert ${startwert}: gepackt, solange er lag`);
      if (f.amBoden && weit(alien.hand, f) < 1) darueber++;
    }
    assert.ok(Math.abs(lag * DT - WURF.liegen) < 0.2, `${lag * DT} s`);
    assert.ok(darueber * DT < 1.5, `Startwert ${startwert}: ${darueber * DT} s über ihm`);
    // Steht er wieder und bleibt da stehen, ist er dran wie jeder andere.
    for (let i = 0; i < 40 / DT && alien.traegt?.id !== f.id && !alien.pflicht; i++) { r.welt.zeit = Math.min(r.welt.zeit, 200); r.schritt(); }
    if (alien.traegt?.id === f.id) danach++;
  }
  assert.ok(danach > 0, 'danach bekam es ihn nie wieder');
});

test('nach der Rückkehr fängt es von vorn an: dort, wo es repariert hat, und wen es vorher sah, hat es vergessen', () => {
  /** Steht vor dem Weggehen offen im Licht, an `vorher`, und ist danach unter dem Boden. */
  const lauf = (startwert: number, vorher: Punkt): { um: number; aktion: Aktion }[] => {
    const r = rundeMitAlien(1, startwert), f = r.welt.menschen[0]!;
    raeumeAus(r);
    handUeber(r, vorher);
    for (let i = 0; i < 20; i++) { versetze(f, { ...vorher, y: 0 }); r.schritt(); }
    assert.equal(r.sichtFuer(0).menschen.length, 1);
    r.welt.pannen = [{ spiel: 'suppe', seit: r.welt.zeit }];
    assert.ok(repariere(r, 'suppe'));
    r.setzeBot(0, true);
    bis(r, () => stufe(r) === null, () => unterDemBoden(r, f));
    const zeilen = mitschrift(r, 0), { hand } = r.welt.alien;
    assert.ok(weit(hand, STATIONEN.suppe) < 3);
    for (let i = 0; i < 6 / DT; i++) { unterDemBoden(r, f); r.schritt(); }
    return zeilen;
  };
  for (let s = 1; s <= 4; s++) {
    const a = lauf(s, { x: 24, z: 12 });
    assert.ok(a.length > 50);
    assert.deepEqual(lauf(s, { x: 45.5, z: 12 }), a);
  }
});

test('es sucht das Haus ab: Sieht und hört es niemanden, war sein Licht nach zweieinhalb Minuten in fast jeder Ecke der vier Zimmer', () => {
  const punkte: Punkt[] = [];
  for (let x = INNEN.x0 + 1; x < INNEN.x1; x += 2) for (let z = INNEN.z0 + 1; z < INNEN.z1; z += 2) punkte.push({ x, z });
  let gehoben = 0, geschaut = 0;
  for (let s = 1; s <= 5; s++) {
    const r = rundeMitAlien(1, s), f = r.welt.menschen[0]!, war = new Set<Punkt>();
    r.setzeBot(0, true);
    // Unter einen Tisch sieht es, indem es ihn hebt, hinter einen Busch, indem es ihn wegweht. Was davon kommt, hängt am Weg.
    let nachgesehen = 0;
    // Seit es die Garage gibt, ist es davon eine Weile dort. In einer Minute allein kam es je nach Weg auf 0,67 bis 0,88 der vier Zimmer.
    // Mit dem Bad dazu sind es nach 75 Sekunden 0,68 bis 0,85, nach 90 dann 0,84 bis 0,89.
    // Mit dem Wildgarten, in dem es davon 5 bis 31 Sekunden ist: nach 90 Sekunden 0,65 bis 0,89, nach 105 dann 0,80 bis 0,90.
    // Seit die Garage auf der anderen Seite des Hauses liegt und an ihrer alten Stelle die Terrarien sind: nach 105 Sekunden 0,62 bis 0,91, nach 150 dann 0,80 bis 0,95.
    // Mit den Tischen bei den Terrarien und der Hand im Aquarium: nach 150 Sekunden 0,73 bis 0,94 über zehn Startwerte, im Mittel 0,87 statt 0,90.
    for (let da = 0; da < 150;) {
      // Es geht nur ums Suchen: Kaputt ist hier nie etwas.
      r.welt.pannen = [];
      unterDemBoden(r, f);
      r.schritt();
      if (r.vorbei) break;
      if (stufe(r) !== null) continue;
      da += DT;
      if (r.welt.alien.haelt?.seit === r.welt.zeit) { gehoben++; nachgesehen++; }
      nachgesehen += r.welt.dinge.filter((d) => d.lage === 'fliegt' && d.seit === r.welt.zeit).length;
      const { alien: { hand }, pannen } = r.welt;
      for (const p of punkte) if (weit(p, hand) < lichtWeite(pannen) && freieSicht(p, hand)) war.add(p);
    }
    assert.ok(war.size > punkte.length * 0.7, `Startwert ${s}: nur ${war.size} von ${punkte.length}`);
    assert.ok(nachgesehen >= 1, `Startwert ${s}: sieht nirgends nach`);
    geschaut += nachgesehen;
  }
  // Eine einzelne Runde schwankt zwischen 2 und 10, im Mittel sind es sechs bis sieben.
  assert.ok(geschaut >= 5 * 4, `sieht in fünf Runden nur ${geschaut}-mal irgendwo nach`);
  assert.ok(gehoben >= 10, `hebt in fünf Runden nur ${gehoben}-mal etwas hoch`);
});

test('es geht einem Echo und einer frischen Spur nach, bevor es weitersucht', () => {
  for (const was of ['echo', 'spur'] as const) {
    let dort = 0;
    for (let s = 1; s <= 30; s++) {
      const r = rundeMitAlien(1, s), f = r.welt.menschen[0]!, { k } = (r as unknown as { nach: { k: { melde(e: object): void } }[] }).nach[0]!;
      r.setzeBot(0, true);
      for (let i = 0; i < 40; i++) { unterDemBoden(r, f); r.schritt(); }
      const { hand } = r.welt.alien, laut = was === 'echo' ? (s % 2 ? { x: 14, z: 16 } : { x: 45.5, z: 12 }) : { x: hand.x + (hand.x % MAUER.x < MAUER.x / 2 ? 5 : -5), z: hand.z };
      if (was === 'echo') k.melde({ art: 'echo', mensch: 0, unten: false, y: 0, ...laut });
      else r.welt.spuren[0] = { ...laut, winkel: 0, links: true, wer: 0, satt: false, um: r.welt.zeit };
      // Zur Zimmermitte hin, damit sie nicht unter einem Schrank liegt. Die Spur zeigt weiter: Dorthin will es, nicht zum Abdruck selbst.
      const ziel = was === 'echo' ? laut : { x: laut.x, z: laut.z + 2 };
      let nah = Infinity;
      // Der Weg zum Echo kann durch eine Wand führen, und darin ist die Hand langsamer; und seit es die Garage gibt, sucht es öfter ganz hinten im Haus.
      for (let i = 0; i < (was === 'echo' ? 7 : 5) / DT; i++) { unterDemBoden(r, f); r.schritt(); nah = Math.min(nah, weit(r.welt.alien.hand, ziel)); }
      if (nah < 1.2) dort++;
    }
    // Einem Abdruck geht es erst nach, wenn es dort fertig ist, wo es gerade sucht. Beim Echo sind es über 180 Runden 94 %; die Grenze liegt darunter, sonst fiele der Test bei jedem anderen Zufallslauf.
    assert.ok(dort >= (was === 'echo' ? 24 : 21), `${was}: nur ${dort} von 30`);
  }
});

test('verschwindet vor seinen Augen jemand unter einem Tisch, hebt es ihn meistens hoch', () => {
  let dort = 0;
  for (let s = 1; s <= 36; s++) {
    const r = rundeMitAlien(1, s), f = r.welt.menschen[0]!, tisch = DINGE[26]!;
    handUeber(r, { x: tisch.x, z: tisch.z - 4 });
    // Erst offen neben dem Tisch, während die Hand Pause hat, dann darunter.
    r.setzeBot(0, true);
    for (let i = 0; i < 20; i++) { versetze(f, { x: tisch.x, y: 0, z: tisch.z - 2.4 }); r.welt.alien.griffPause = 1; r.schritt(); }
    let gehoben = false;
    for (let i = 0; i < 6 / DT && !gehoben; i++) { versetze(f, { x: tisch.x, y: 0, z: tisch.z }); f.deckungSeit = 0; f.verdeckt = true; r.schritt(); gehoben = r.welt.alien.haelt !== null; }
    if (gehoben) dort++;
  }
  assert.ok(dort >= 22, `nur ${dort} von 36`);
});

test('von zweien gleich weit weg jagt es den, der gerade an etwas arbeitet', () => {
  for (const wer of [0, 1] as const) for (let s = 1; s <= 5; s++) {
    const r = rundeMitAlien(2, s), { hand } = r.welt.alien, orte = [-2.5, 2.5].map((dx) => ({ x: hand.x + dx, y: 0, z: hand.z }));
    raeumeAus(r);
    r.setzeBot(0, true);
    const zeilen = mitschrift(r, 0);
    for (let i = 0; i < 20; i++) { orte.forEach((o, j) => { const f = r.welt.menschen[j]!; versetze(f, o); if (j === wer) f.zustand = 'knackt'; }); r.schritt(); }
    const ziele = zeilen.flatMap(({ aktion: a }) => (a.art === 'hand' || a.art === 'greifen' ? [weit(a, orte[wer]!) < weit(a, orte[1 - wer]!)] : []));
    assert.ok(ziele.length > 5 && ziele.every(Boolean), `Startwert ${s}, ${wer} arbeitet: ${ziele}`);
  }
});

test('es bewacht den vollen Schuhkarton nicht: höchstens ein paar Sekunden am Stück ist es in der Nähe', () => {
  for (let s = 1; s <= 5; s++) {
    const r = rundeMitAlien(2, s), [f, g] = r.welt.menschen;
    r.setzeBot(0, true);
    f!.faenge = 1;
    let nah = 0, laengste = 0;
    while (r.welt.zeit < 70) {
      versetze(f!, IM_KARTON);
      unterDemBoden(r, g!);
      r.schritt();
      nah = stufe(r) === null && bisKarton(r.welt.alien.hand) < JAGD.kartonnah ? nah + DT : 0;
      laengste = Math.max(laengste, nah);
    }
    assert.ok(laengste < JAGD.bewachen + 2, `Startwert ${s}: ${laengste} s`);
  }
});

test('während es weg ist, führt der Alien-Bot keine Hand', () => {
  const r = runde(1, 4);
  r.setzeBot(0, true);
  bis(r, () => stufe(r) === 'weg');
  const zeilen = mitschrift(r, 0);
  bis(r, () => stufe(r) !== 'weg');
  assert.ok(zeilen.length > 2);
  assert.deepEqual([...new Set(zeilen.map((z) => z.aktion.art))], ['spiel']);
});

// ---------------------------------------------------------------- Minispiele

/** Der Fernseher ist kein Rätsel, da drückt jeder gleich auf den Knopf. */
const KNOBELN = SPIELE.filter((s) => s !== 'fernseher');
test('Minispiele: jede Stärke schafft alle zwölf in 5,5 bis 13 s, stärkere weniger, und manchmal geht etwas daneben', () => {
  const mittel: number[] = [], arten = new Set<string>();
  for (const staerke of STAERKEN) {
    const dauern: number[] = [];
    let fehler = 0, begonnen = 0, seit = 0;
    for (let s = 1, i = 0; s <= 3; s++) {
      const r = runde(1, s);
      mit(r, staerke);
      let gesperrt = false, vorher = stufe(r), gelesen = r.letztesEreignis;
      while (!r.vorbei) {
        // Es geht nur um die Spiele; dazwischen ruht der Bot.
        r.setzeBot(0, stufe(r) === 'geht' || stufe(r) === 'weg');
        if (stufe(r) === null) { const spiel = KNOBELN[i++ % KNOBELN.length]!; r.welt.pannen = [{ spiel, seit: r.welt.zeit }]; repariere(r, spiel); }
        const { pflicht } = r.welt.alien;
        r.schritt();
        if (stufe(r) === 'kommt' && vorher === 'weg') begonnen++;
        vorher = stufe(r);
        for (const e of r.sichtFuer(0, gelesen).ereignisse) if (e.art === 'spielFertig') { arten.add(pflicht!.spiel); dauern.push(e.um - seit); }
        gelesen = r.letztesEreignis;
        const eigen = stufe(r) === 'weg' ? r.sichtFuer(0, gelesen).alien.pflicht!.eigen! : null;
        if (eigen) seit = eigen.seit;
        if (eigen && eigen.sperre > 0 && !gesperrt) fehler++;
        gesperrt = (eigen?.sperre ?? 0) > 0;
      }
    }
    assert.equal(dauern.length, begonnen, `${staerke}: nicht jedes Spiel geschafft`);
    assert.ok(Math.min(...dauern) >= 5.5 && Math.max(...dauern) <= 13, `${staerke}: ${Math.min(...dauern)} bis ${Math.max(...dauern)} s`);
    assert.ok(fehler > 0 && fehler < dauern.length, `${staerke}: ${fehler} Fehler in ${dauern.length} Spielen`);
    mittel.push(dauern.reduce((a, b) => a + b, 0) / dauern.length);
  }
  assert.equal(arten.size, KNOBELN.length, `nur ${[...arten]}`);
  assert.ok(mittel[0]! > mittel[1]! && mittel[1]! > mittel[2]!, `Mittel ${mittel}`);
});

// ---------------------------------------------------------------- Wege

const suche = (start: number, zu: number[] = []): ReturnType<typeof sucheWege> => sucheWege(netz(), { start, zu: new Set(zu), gesperrt: new Set(), haende: [], lage: LAGE });

test('das Wegenetz: Vom Start kommt man überallhin und zu jedem Ausgang, auch ohne die losen Bretter', () => {
  const n = netz(), start = n.knoten.findIndex((k) => k.y === 0 && weit(k, STARTPLAETZE[0]!) < 0.6);
  for (const zu of [[], DURCHGAENGE.filter((d) => d.art === 'brett').map((d) => d.nr)]) {
    const karte = suche(start, zu), unten = n.knoten.filter((k) => k.y === 0 && drinnen(k) && !LAGE.zu[k.nr]);
    const da = unten.filter((k) => Number.isFinite(karte.dauer[k.nr]!)).length / unten.length;
    assert.ok(da > 0.99, `${zu} versperrt: nur ${da}`);
    for (const d of DURCHGAENGE.filter((x) => x.hinaus)) {
      const vor = n.knoten.filter((k) => Math.abs(k.y - d.a.y) < 0.3 && weit(k, d.a) < 0.6);
      assert.ok(vor.some((k) => Number.isFinite(karte.dauer[k.nr]!)), `${zu} versperrt: ${d.art} nicht erreichbar`);
    }
  }
});

test('das Wegenetz kennt auch die Möbel: Auf jedes, das eine Fläche hat, führt ein Sprung', () => {
  const n = netz(), start = n.knoten.findIndex((k) => k.y === 0 && weit(k, STARTPLAETZE[0]!) < 0.6), karte = suche(start);
  const fenster = DURCHGAENGE.find((d) => d.art === 'fenster')!;
  const oben = n.knoten.find((k) => Math.abs(k.y - fenster.a.y) < 0.01 && weit(k, fenster.a) < 0.6)!;
  assert.ok(wegNach(karte, oben.nr).some((w) => w.kante.art === 'springen'), 'ans Fenster geht es nur über einen Sprung');
  for (const m of MOEBEL.filter((x) => x.y <= 1.6 && x.b > 1.2 && x.t > 1.2)) {
    assert.ok(n.knoten.some((k) => k.y === m.y && weit(k, m) < 1.5 && Number.isFinite(karte.dauer[k.nr]!)), `${m.art} bei ${m.x} ${m.z}`);
  }
});

// ---------------------------------------------------------------- Menschen

test('gilt ihm der Schatten, rennt er nach 0,25 bis 0,5 s los; übersieht er ihn, höchstens doppelt so spät', () => {
  const AB = 1;
  /** Was er tut; mit Schatten holt das Alien ab AB über ihm aus. Nur seine Augen sehen das, die Welt bleibt, wie sie ist. */
  const lauf = (staerke: Staerke, s: number, schatten: boolean): { aktionen: string[]; offen: boolean } => {
    const r = runde(1, s, true), f = r.welt.menschen[0]!, aktionen: string[] = [];
    mit(r, 'mittel', staerke);
    r.setzeBot(0, false);
    const b = botsVon(r).find((x) => x.teil.name === 'bot-mensch')!, { k } = b;
    let offen = true, jetzt: string[] = [], wurf = 0;
    b.k = {
      get takt() { return k.takt; }, get zeit() { return k.zeit; }, zahlen: k.zahlen, botSitze: k.botSitze,
      // Jeder Takt würfelt für sich: Sonst verschöbe die gezogene Reaktionszeit alle späteren Würfe, und beide liefen deshalb auseinander.
      zufall: () => zufallAus(s * 100_003 + k.takt * 31 + wurf++)(),
      sichtFuer: (sitz) => {
        const sicht = k.sichtFuer(sitz);
        if (!schatten || sicht.zeit < AB) return sicht;
        return { ...sicht, alien: { ...sicht.alien, anlauf: { x: f.x + 0.3, y: f.y, z: f.z, seit: AB, dauer: 9, ding: null, mensch: null } } } satisfies Sicht;
      },
      handeln: (sitz, a) => { jetzt.push(JSON.stringify(a)); return k.handeln(sitz, a); },
    };
    versetze(f, OFFEN[(s * 53) % OFFEN.length]!);
    while (r.welt.zeit < AB + 1.2) {
      jetzt = [];
      wurf = 0;
      r.schritt();
      if (r.welt.zeit >= AB && (f.verdeckt || !f.amBoden || f.gang)) offen = false;
      aktionen.push(jetzt.join());
    }
    return { aktionen, offen };
  };
  for (const staerke of STAERKEN) {
    const { reaktion, uebersieht } = MENSCHEN[staerke];
    let spaet = 0, n = 0, zufaellig = 0;
    for (let s = 1; s <= 40; s++) {
      const mitSchatten = lauf(staerke, s, true), ohne = lauf(staerke, s, false);
      if (!ohne.offen) continue;
      const anders = mitSchatten.aktionen.findIndex((a, i) => a !== ohne.aktionen[i]), nach = (anders + 1) * DT - AB;
      // Würfelt er in dem Takt, in dem er erschrickt, noch etwas anderes aus, fällt auch das anders aus. Das hat mit dem Schatten nichts zu tun.
      if (anders >= 0 && nach < reaktion[0] - 1e-6) { zufaellig++; continue; }
      n++;
      assert.ok(anders >= 0 && nach >= 0.25 - 1e-6 && nach <= 2 * reaktion[1] + 2 * DT, `${staerke}, Startwert ${s}: ${nach} s`);
      if (nach > reaktion[1] + 2 * DT) spaet++;
    }
    assert.ok(n >= 15 && zufaellig <= 2, `${staerke}: nur ${n} im Offenen, ${zufaellig} zu früh`);
    assert.ok(spaet / n <= uebersieht + 0.2, `${staerke}: ${spaet} von ${n} zu spät`);
  }
});

test('sitzt er am Schloss und die Schallwelle kommt, lässt er meistens los, einen halben Schritt weit, und macht danach dort weiter', () => {
  let still = 0, runden = 0, weiter = 0;
  for (let startwert = 1; startwert <= 25; startwert++) {
    const r = mit(rundeMitAlien(1, startwert), 'mittel', 'schwer'), f = r.welt.menschen[0]!;
    raeumeAus(r);
    // Draußen: Am Schuhkarton arbeitete er sonst zuerst, und durch dessen Loch schlüpft er danach.
    versetze(f, { x: 43, y: 0, z: 10 });
    r.setzeBot(1, true);
    // Weit weg und dunkel: Er soll nur mit der Welle zu tun haben.
    const fern = (): Punkt => ({ x: f.x < 34 ? 64 : 4, z: f.z < 20 ? 40 : 4 });
    for (let i = 0; i < 60 / DT && f.zustand !== 'knackt'; i++) { handUeber(r, fern()); r.welt.alien.horchPause = 9; r.schritt(); }
    // Hat er unterwegs den Motor angeworfen, hört das Alien gerade gar nichts.
    // Und geht mitten in der Welle das Terrarium auf, läuft er mit der Kreatur davon: Es geht hier um Schlösser.
    if (f.zustand !== 'knackt' || f.tutAn?.art === 'terrarium' || stoert(r.welt, 'taub')) continue;
    const ort = { x: f.x, z: f.z }, ab = r.letztesEreignis;
    r.welt.alien.horchPause = 0;
    assert.ok(r.handeln(0, { art: 'horchen' }));
    let liess = false, blieb = true;
    // Bis sie eine Sekunde an ihm vorbei ist. Danach läuft sie noch bis ans Ende vom Wildgarten, und so lange darf er längst fertig und woanders sein.
    const vorbei = wellenankunft(r.welt.alien.horcht!, ort) + 1;
    while (r.welt.zeit < vorbei) { r.schritt(); liess ||= f.zustand !== 'knackt'; blieb &&= weit(f, ort) < 0.5; }
    const gehoert = r.sichtFuer(0, ab).ereignisse.some((e) => e.art === 'echo');
    runden++;
    if (!gehoert) { assert.ok(liess); still++; }
    for (let i = 0; i < 2 / DT && f.zustand !== 'knackt'; i++) r.schritt();
    if (blieb && f.zustand === 'knackt') weiter++;
  }
  assert.ok(runden >= 15 && still >= runden * 0.7, `${still} von ${runden} still`);
  // Manchmal nimmt er sich danach etwas anderes vor. Über 110 Startwerte blieben 95 von 100 dabei, vor dem Wildgarten 91.
  assert.ok(weiter >= runden * 0.8, `${weiter} von ${runden} machen dort weiter`);
});

test('aus dem Schuhkarton klettern sie von selbst heraus, gleich welcher Weg es ist, und brauchen dafür so lange wie ein geübter Mensch', () => {
  for (const weg of KARTONWEGE) {
    const r = runde(3, 5), draussen = new Map<number, number>();
    // Ohne das Loch vom Anfang: So ist es nach jedem Fang.
    for (const d of [...KARTONWEGE, STARTLOCH]) r.welt.durchgaenge[d.nr]!.zustand = d === weg ? 'offen' : 'zu';
    for (const sitz of [1, 2, 3]) r.setzeBot(sitz, true);
    while (draussen.size < 3 && r.welt.zeit < 25) { r.schritt(); for (const f of r.welt.menschen) if (!imKarton(f) && !draussen.has(f.id)) draussen.set(f.id, r.welt.zeit); }
    const zeiten = [...draussen.values()];
    assert.ok(zeiten.length === 3 && Math.min(...zeiten) > 4 && Math.max(...zeiten) < 20, `${weg.art} ${weg.nr}: ${zeiten}`);
  }
});

test('kommt das Licht, verschwinden sie: in ein Versteck, unter den Boden oder ins Dunkle', () => {
  let weg = 0, n = 0;
  for (let s = 1; s <= 48; s++) {
    const r = rundeMitAlien(1, s), f = r.welt.menschen[0]!, ort = OFFEN[(s * 997) % OFFEN.length]!, w = s * 1.3;
    const hand = { x: ort.x + Math.sin(w) * 5, z: ort.z + Math.cos(w) * 5 };
    versetze(f, ort);
    r.setzeBot(1, true);
    zeige(r, hand);
    takte(r, 5 / DT);
    n++;
    if (f.verdeckt || f.gang || weit(f, hand) > ALIEN.licht || !freieSicht(f, hand)) weg++;
  }
  // Über 200 Runden sind es 83 %. Bei 48 schwankt das um gut 5: Die Grenze liegt darunter, sonst fiele der Test bei jeder Änderung an der Karte.
  assert.ok(weg / n > 0.7, `nur ${weg} von ${n}`);
});

test('das Alien fängt, wer im Offenen steht, und am Anfang haben alle Vorsprung', () => {
  // Wo es zuerst sucht, ist Zufall. Im Mittel sind es 50 Sekunden, einzelne Runden dauern doppelt so lange.
  for (const staerke of STAERKEN) {
    let gefangen = 0;
    for (let s = 9; s < 14; s++) {
      const r = runde(1, s), f = r.welt.menschen[0]!, neu = lausche(r);
      r.setzeBot(0, true);
      mit(r, staerke);
      versetze(f, { x: 45.5, y: 0, z: 12 });
      while (f.faenge === 0 && r.welt.zeit < 110) r.schritt();
      assert.ok(r.welt.zeit > WEG.vorsprung + 4, `${staerke}: ${r.welt.zeit}`);
      assert.equal(neu().some((e) => e.art === 'imKarton'), f.faenge > 0);
      gefangen += f.faenge;
    }
    assert.ok(gefangen >= 3, `${staerke}: nur in ${gefangen} von 5 Runden`);
  }
});

test('ein Bot übernimmt mitten in der Runde und gibt wieder ab, ohne dass die Figur weiterläuft', () => {
  const r = runde(2, 12);
  takte(r, 400);
  for (let i = 0; i < 6; i++) {
    for (const sitz of [0, 1, 2]) r.setzeBot(sitz, i % 2 === 0);
    takte(r, 100);
    if (i % 2 === 0) continue;
    const vorher = r.welt.menschen.map((f) => [f.x, f.z]);
    takte(r, 40);
    assert.deepEqual(r.welt.menschen.map((f) => [f.x, f.z]), vorher);
  }
});
