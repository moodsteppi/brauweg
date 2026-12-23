import assert from 'node:assert/strict';
import test from 'node:test';
import type { Runde } from '../src/runde.js';
import { stelleMoebel } from '../src/welt.js';
import type { Sicht } from '../src/typen.js';
import { ALIEN, BLICK, TAKT, ZEITEN } from '../src/werte.js';
import { zufallAus } from '../src/zufall.js';
import { ALIEN_SITZ, druecken, finde, stelle, zielen } from './alien-hilfe.js';
import { runde, takte } from './hilfe.js';

const sieht = (r: Runde, id: number): Sicht['menschen'][number] | undefined => r.sichtFuer(ALIEN_SITZ).menschen.find((f) => f.id === id);
/** Blick auf einen Ort, die Hand weit weg, damit sie nichts verdeckt. */
function blicke(r: Runde, x: number, z: number): void {
  r.handeln(ALIEN_SITZ, { art: 'hand', x: -10, y: 7, z: 15, greift: false });
  r.handeln(ALIEN_SITZ, { art: 'blick', x, z });
  takte(r, 60);
}
/** Zimmer 2 und 3 offen und leer. */
function weit(): Runde {
  const r = runde();
  r.welt.moebel = [];
  r.schritt();
  r.welt.zimmer = 3;
  stelle(r, 0, 2, 2.5); stelle(r, 1, 9, 2.5);
  return r;
}

test('Scharf nur im hellen Bereich: Wer still außerhalb steht, fehlt ganz, Möbel bleiben sichtbar', () => {
  const r = weit();
  const tisch = stelleMoebel(r.welt, 'tisch', 2, 4);
  blicke(r, 9, 2.5);
  assert.equal(sieht(r, 1)?.unscharf, false);
  assert.equal(sieht(r, 0), undefined);
  assert.ok(r.sichtFuer(ALIEN_SITZ).moebel.some((m) => m.id === tisch.id));
  assert.equal(r.sichtFuer(1).menschen.length, 2, 'die Menschen sehen einander immer');
});

test('Bewegung außerhalb ist ein Fleck auf ganze Meter und verschwindet nach dem Stehenbleiben', () => {
  const r = weit();
  blicke(r, 12, 2.5);
  r.handeln(1, { art: 'laufen', x: 0, z: 1 });
  takte(r, 10);
  const fleck = sieht(r, 0)!;
  assert.deepEqual([fleck.unscharf, Number.isInteger(fleck.x), Number.isInteger(fleck.z), fleck.zustand, fleck.tempo], [true, true, true, 'steht', 0]);
  r.handeln(1, { art: 'laufen', x: 0, z: 0 });
  takte(r, 5);
  assert.ok(sieht(r, 0), 'einen Augenblick bleibt er noch');
  takte(r, BLICK.fleckNachhall * TAKT);
  assert.equal(sieht(r, 0), undefined);
});

test('Die eigene Hand verdeckt, was aus Sicht des Alien unter ihr liegt', () => {
  const r = weit();
  r.welt.zimmer = 1;
  stelle(r, 0, 3, 2.5); stelle(r, 1, 5, 4.5);
  blicke(r, 3, 2.5);
  assert.ok(sieht(r, 0));
  // Geschlossen und tief, zwischen Auge und Figur; loslassen und wegziehen gibt sie wieder frei.
  r.welt.alien.gehobenHeute = [0, 1];
  r.handeln(ALIEN_SITZ, { art: 'hand', x: 3, y: 0.9, z: 2.6, greift: true });
  takte(r, 50);
  assert.equal(sieht(r, 0), undefined);
  assert.ok(r.sichtFuer(1).menschen.some((f) => f.id === 0));
  blicke(r, 3, 2.5);
  assert.ok(sieht(r, 0));
});

test('Schrank: verdeckt je nach Drehung des Hauses, eine abgehobene Wand hilft', () => {
  const r = weit();
  r.welt.zimmer = 1;
  // Der Schrank steht frei im Zimmer, die Figur dicht dahinter (von vorn gesehen).
  stelleMoebel(r.welt, 'schrank', 3, 2.5);
  stelle(r, 0, 3, 1.9); stelle(r, 1, 5.5, 4.5);
  blicke(r, 3, 2);
  assert.equal(sieht(r, 0), undefined, 'hinter dem Schrank');
  r.handeln(ALIEN_SITZ, { art: 'drehen', winkel: Math.PI });
  r.schritt();
  assert.ok(sieht(r, 0), 'von hinten zu sehen');
  r.handeln(ALIEN_SITZ, { art: 'drehen', winkel: 0 });
  r.schritt();
  assert.equal(sieht(r, 0), undefined);
  r.handeln(ALIEN_SITZ, { art: 'wand', wand: 'links', hoch: true });
  takte(r, 60);
  assert.ok(sieht(r, 0), 'durch die offene Seite');
});

test('Vorhang und Decke versperren die Sicht', () => {
  const r = weit();
  stelleMoebel(r.welt, 'vorhang', 9.8, 0.2);
  stelle(r, 0, 9.8, 0.25); stelle(r, 1, 9.8, 0.8);
  blicke(r, 9.8, 1);
  assert.equal(sieht(r, 0), undefined, 'im Vorhang');
  assert.ok(sieht(r, 1), 'davor');

  const q = weit();
  const tisch = stelleMoebel(q.welt, 'tisch', 9, 2.5);
  stelle(q, 1, 9, 1.8);
  blicke(q, 9, 2);
  assert.ok(sieht(q, 1), 'hinter dem bloßen Tisch');
  const decke = stelleMoebel(q.welt, 'decke', 9, 2.5);
  decke.y = 0.75; tisch.verdecktVon = decke.id; tisch.zustand = 'verdeckt';
  stelle(q, 1, 9, 1.95);
  q.schritt();
  assert.equal(sieht(q, 1), undefined, 'unter dem Überhang der Decke');
});

test('Nachts geweckt: kleiner Kegel, außerhalb auch keine Flecken', () => {
  const r = weit();
  takte(r, ZEITEN.tag * TAKT - r.welt.takt + 5);
  assert.equal(r.welt.uhr.phase, 'nacht');
  r.welt.zimmer = 3;
  r.welt.alien.wachBis = r.welt.zeit + 60;
  stelle(r, 0, 2, 2.5); stelle(r, 1, 9, 2.5);
  blicke(r, 9, 2.5);
  assert.equal(r.welt.alien.scharfRadius, ALIEN.scharfLampe);
  assert.ok(sieht(r, 1));
  r.handeln(1, { art: 'laufen', x: 0, z: 1 });
  takte(r, 5);
  assert.equal(sieht(r, 0), undefined);
});

test('Greifen und Halten verkleinern den scharfen Bereich', () => {
  const r = runde();
  const stuhl = finde(r, 'stuhl');
  zielen(r, stuhl.x, stuhl.z);
  assert.equal(r.welt.alien.scharfRadius, ALIEN.scharfTag);
  druecken(r, stuhl.x, stuhl.z);
  takte(r, 3);
  assert.equal(r.welt.alien.scharfRadius, ALIEN.scharfTag * BLICK.beimGreifen);
  takte(r, 20);
  assert.equal(stuhl.inDerHand, true);
  assert.equal(r.welt.alien.scharfRadius, ALIEN.scharfTag * BLICK.beimHalten);
});

test('Pappfigur: Unter den Gestalten ist sie von einem Menschen nicht zu unterscheiden', () => {
  const gestalten = (mitPappe: boolean): unknown => {
    const r = weit();
    stelle(r, 1, 0.3, 0.3);
    if (mitPappe) { stelle(r, 0, 0.3, 4.7); stelleMoebel(r.welt, 'pappfigur', 9, 2.5); } else { stelle(r, 0, 9, 2.5); r.welt.menschen[0]!.winkel = 0; }
    blicke(r, 9, 2.5);
    return r.sichtFuer(ALIEN_SITZ).teile['alien-blick'];
  };
  assert.deepEqual(gestalten(true), { gestalten: [{ x: 9, z: 2.5, winkel: 0 }] });
  assert.deepEqual(gestalten(true), gestalten(false));
  const r = weit();
  r.schritt();
  assert.equal(r.sichtFuer(1).teile['alien-blick'], undefined, 'nur für das Alien');
});

/** Steht irgendwo in der Sicht, egal in welchem Feld, dieser Ort auf den Zentimeter genau? */
function nenntOrt(wert: unknown, ort: { x: number; z: number }): boolean {
  if (!wert || typeof wert !== 'object') return false;
  const o = wert as { x?: unknown; z?: unknown };
  if (typeof o.x === 'number' && typeof o.z === 'number' && Math.hypot(o.x - ort.x, o.z - ort.z) < 0.02) return true;
  return Object.values(wert).some((w) => nenntOrt(w, ort));
}

test('sichtFuer verrät dem Alien nichts Verdecktes: 300 zufällige Lagen', () => {
  const zufall = zufallAus(99);
  let geprueft = 0;
  for (let n = 0; n < 300; n++) {
    const r = runde(3, n);
    r.schritt();
    r.welt.zimmer = 3;
    const verstecke = r.welt.moebel.filter((m) => m.art === 'bett' || m.art === 'schrank');
    for (const f of r.welt.menschen) {
      Object.assign(f, { x: 0.4 + zufall() * 17.2, z: 0.4 + zufall() * 4.2 });
      // Krumme Werte, die in keiner erlaubten Angabe vorkommen: Tauchen sie auf, ist etwas durchgesickert.
      if (zufall() < 0.3) Object.assign(f, { versteckIn: verstecke[Math.floor(zufall() * verstecke.length)]!.id, zustand: 'versteckt' });
      f.material = ['loeffel'];
    }
    r.handeln(ALIEN_SITZ, { art: 'drehen', winkel: (zufall() - 0.5) * 6 });
    r.handeln(ALIEN_SITZ, { art: 'blick', x: zufall() * 18, z: zufall() * 5 });
    r.handeln(ALIEN_SITZ, { art: 'hand', x: zufall() * 18, y: 0.9, z: zufall() * 5, greift: zufall() < 0.5 });
    if (zufall() < 0.3) r.handeln(1, { art: 'laufen', x: zufall() - 0.5, z: zufall() - 0.5 });
    takte(r, 1 + Math.floor(zufall() * 30));
    const s = r.sichtFuer(ALIEN_SITZ), text = JSON.stringify(s), a = r.welt.alien;
    for (const wort of ['versteckIn', 'verdeckt"', 'loeffel', 'geheim', '"ziel"']) assert.ok(!text.includes(wort), wort);
    for (const f of r.welt.menschen) {
      const scharf = Math.hypot(f.x - a.blick.x, f.z - a.blick.z) <= a.scharfRadius;
      const da = s.menschen.find((m) => m.id === f.id);
      if (f.verdeckt || f.versteckIn !== null) assert.equal(da, undefined, `Lage ${n}: Figur ${f.id} dürfte nicht da sein`);
      if (da && !scharf) assert.equal(da.unscharf, true);
      if (!da || da.unscharf) {
        // Der Anlauf nennt den Ort, an dem die gemeinte Figur beim Zugreifen zu sehen WAR; dort steht
        // jetzt die Hand und verdeckt sie.
        const gemeint = a.anlauf?.art === 'mensch' && a.anlauf.id === f.id;
        const ohneHand = gemeint ? { ...s, alien: { ...s.alien, hand: null }, teile: { ...s.teile, 'alien-hand': null } } : s;
        // Wer versteckt ist, sitzt genau in der Mitte seines Möbels (moebel.ts), und Möbel sieht das Alien immer. Dieses
        // eine Möbel nennt den Ort also zu Recht; ob jemand darin sitzt, darf weder dort noch sonst irgendwo stehen.
        const rest = f.versteckIn === null ? ohneHand : { ...ohneHand, moebel: ohneHand.moebel.filter((m) => m.id !== f.versteckIn) };
        assert.ok(!nenntOrt(rest, f), `Lage ${n}: genauer Ort von Figur ${f.id} steht in der Sicht`);
        geprueft++;
      }
    }
  }
  assert.ok(geprueft > 200, `nur ${geprueft} verborgene Figuren geprüft`);
});

test('Der Anlauf auf einen Menschen verrät nicht, wohin er ausweicht', () => {
  const r = runde();
  stelle(r, 0, 3, 2.3); stelle(r, 1, 0.4, 4.6);
  zielen(r, 3, 2.3); druecken(r, 3, 2.3);
  takte(r, 4);
  r.handeln(1, { art: 'laufen', x: 1, z: 0 });
  takte(r, 5);
  assert.ok(r.welt.menschen[0]!.x > 3.5);
  const s = r.sichtFuer(ALIEN_SITZ);
  const anlauf = s.teile['alien-hand']!.anlauf as { x: number; z: number };
  assert.deepEqual([anlauf.x, anlauf.z], [3, 2.3]);
  assert.ok(!('ziel' in s.teile['alien-hand']!));
  assert.equal(r.sichtFuer(1).teile['alien-hand']!.ziel, 0);
});

test('Nach einem Griff ins Leere verrät nichts, dass dort jemand unsichtbar steht', () => {
  const r = weit();
  r.welt.zimmer = 1;
  stelleMoebel(r.welt, 'schrank', 3, 2.5);
  stelle(r, 0, 3, 1.9); stelle(r, 1, 5.5, 4.5);
  zielen(r, 3, 1.9);
  druecken(r, 3, 1.9);
  takte(r, 25);
  assert.deepEqual([r.welt.alien.haelt, r.welt.alien.anlauf ?? null], [null, null]);
});

/**
 * Zweimal dieselbe Runde. Am selben Fleck steht einmal Mensch 0, einmal eine Pappfigur; der andere Mensch 0 ist dann
 * im Bett versteckt. Verglichen wird die GANZE Sicht des Alien, Takt für Takt: Kein Zeichen darf anders sein.
 */
function mitUndOhnePappe(ablauf: (r: Runde, schiebe: (dx: number) => void, merke: () => void) => void): [string[], string[], Runde] {
  const lauf = (pappe: boolean): [string[], Runde] => {
    const r = weit(), bilder: string[] = [];
    const bett = stelleMoebel(r.welt, 'bett', 16, 1.2), figur = r.welt.menschen[0]!;
    // Auch im Vergleichsbild gibt es die Pappfigur, damit die Kennungen gleich sind. Dort trägt sie die Versteckte weg.
    const p = stelleMoebel(r.welt, 'pappfigur', 9, 2.5);
    stelle(r, 1, 0.4, 4.6);
    if (pappe) Object.assign(figur, { x: bett.x, z: bett.z, versteckIn: bett.id, zustand: 'versteckt' });
    else { r.welt.moebel = r.welt.moebel.filter((m) => m !== p); stelle(r, 0, 9, 2.5); figur.winkel = 0; }
    ablauf(r, (dx) => { (pappe ? p : figur).x += dx; }, () => bilder.push(JSON.stringify(r.sichtFuer(ALIEN_SITZ))));
    return [bilder, r];
  };
  const [mit, r] = lauf(true);
  return [mit, lauf(false)[0], r];
}
const anzahl = (bild: string): number => (JSON.parse(bild) as Sicht).menschen.filter((m) => m.id === 0).length;

test('Pappfigur: In der ganzen Sicht des Alien ist sie ein Mensch, scharf, unscharf, still, nachts und beim Schmollen', () => {
  const [mit, ohne] = mitUndOhnePappe((r, schiebe, merke) => {
    blicke(r, 9, 2.5); merke();
    for (let i = 0; i < 10; i++) { schiebe(0.05); r.schritt(); merke(); }
    r.handeln(ALIEN_SITZ, { art: 'drehen', winkel: 2 }); r.schritt(); merke();
    // Weggeschaut: erst fort, dann beim Verschieben ein Fleck.
    blicke(r, 2, 2.5); takte(r, 40); merke();
    for (let i = 0; i < 10; i++) { schiebe(0.05); r.schritt(); merke(); }
    // Vergeblich geprüft: Alle schmollen, auch sie.
    const tisch = stelleMoebel(r.welt, 'tisch', 7, 2);
    zielen(r, tisch.x, tisch.z);
    assert.ok(r.handeln(ALIEN_SITZ, { art: 'pruefen', moebel: tisch.id }));
    r.handeln(ALIEN_SITZ, { art: 'blick', x: 10, z: 2.5 });
    for (let i = 0; i < 160; i++) { r.schritt(); merke(); }
    Object.assign(r.welt.uhr, { seit: r.welt.uhr.dauer }); r.schritt(); merke();
    r.welt.alien.wachBis = r.welt.zeit + 60;
    blicke(r, 9, 2.5); merke();
  });
  assert.deepEqual(mit, ohne);
  assert.equal(anzahl(mit[0]!), 1);
  assert.equal(anzahl(mit[12]!), 0, 'still im Unscharfen fehlt auch sie');
  assert.ok(mit.some((b) => b.includes('"unscharf":true')) && mit.some((b) => b.includes('beleidigt')), 'beides kam vor');
  assert.equal(anzahl(mit.at(-1)!), 1);
});

test('Pappfigur: Bis die Hand zu ist, sieht der Griff aus wie einer nach einem Menschen; danach hält sie Pappe', () => {
  const [mit, ohne, r] = mitUndOhnePappe((r, _schiebe, merke) => {
    zielen(r, 9, 2.5); merke();
    druecken(r, 9, 2.5);
    r.schritt(); merke();
    for (let i = 0; i < 40 && r.welt.alien.anlauf; i++) { merke(); r.schritt(); }
  });
  assert.deepEqual(mit, ohne);
  assert.ok(mit.at(-1)!.includes('"anlauf":{"art":"mensch"'));
  assert.equal(r.welt.alien.haelt?.art, 'moebel');
  const s = r.sichtFuer(ALIEN_SITZ);
  assert.ok(s.moebel.some((m) => m.art === 'pappfigur' && m.inDerHand), 'in der Hand erkennt man sie');
  assert.equal(s.menschen.length, 0);
});

test('Pappfigur: Unscharf oder verdeckt lässt sie sich weder greifen noch prüfen, und Menschen sehen sie als Möbel', () => {
  const r = weit(), p = stelleMoebel(r.welt, 'pappfigur', 15, 2.5);
  zielen(r, 9.2, 4);
  assert.ok(!JSON.stringify(r.sichtFuer(ALIEN_SITZ)).includes('pappfigur'), 'auch nicht unter den Möbeln');
  assert.ok(r.sichtFuer(1).moebel.some((m) => m.id === p.id));
  assert.equal(r.sichtFuer(1).menschen.length, 2);
  zielen(r, 15, 2.5);
  assert.equal(r.handeln(ALIEN_SITZ, { art: 'pruefen', moebel: p.id }), false, 'Menschen prüft man nicht');
  stelleMoebel(r.welt, 'schrank', 15, 3.1);
  r.schritt();
  druecken(r, 15, 2.3);
  takte(r, 3);
  assert.notEqual(r.welt.alien.anlauf?.id, p.id, 'hinter dem Schrank meint die Hand sie nicht');
});
