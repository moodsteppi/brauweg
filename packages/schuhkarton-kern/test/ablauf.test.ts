/** Phasen, Wünsche, Geschenke und Wertung zusammen: nichts Verdecktes ans Alien, gleicher Startwert, gleicher Verlauf. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { stehendePappe, stelleMoebel } from '../src/welt.js';
import { ALIEN_SITZ, drehbuch } from './ablauf-hilfe.js';
import { runde } from './hilfe.js';

/** Sammelt alle Schlüssel und Zeichenketten einer Sicht. */
function worte(w: unknown, in_: Set<string> = new Set()): Set<string> {
  if (typeof w === 'string') in_.add(w);
  else if (Array.isArray(w)) for (const e of w) worte(e, in_);
  else if (w && typeof w === 'object') for (const [s, e] of Object.entries(w)) { in_.add(s); worte(e, in_); }
  return in_;
}

test('Eine ganze Runde lang verrät die Sicht des Alien nichts Verdecktes', () => {
  for (const menschen of [1, 2, 3] as const) {
    const r = runde(menschen, 21), tu = drehbuch(r, { startwert: 21, pause: 3 });
    const verboten = ['angebot', 'stimmen', 'geheim', 'material', 'seil', 'feder', 'loeffel', 'versteckIn', 'kraftBis', 'insasse', 'graebt'];
    let vorDerWahl = 0, blind = 0;
    while (!r.vorbei) {
      tu();
      r.schritt();
      const f = r.welt.menschen[0]!, { uhr } = r.welt;
      // Dazu alles, was andere Regelteile an Geheimem anlegen: Material, Versteck, ein heimlicher Tunnel.
      if (uhr.frisch && uhr.phase === 'nacht') {
        f.material.push('loeffel');
        f.versteckIn = r.welt.moebel[0]!.id;
        r.welt.wege.tunnel.push({ id: uhr.tag, x: 1, z: 1, gegraben: 5, fertig: false, verdecktVon: null, entdeckt: false, zu: false });
      }
      if (uhr.frisch && uhr.phase === 'tag' && uhr.tag === 3) f.versteckIn = null;
      // Jede vierte Sicht, um die Laufzeit klein zu halten; frische Phasen immer.
      if (r.welt.takt % 4 !== 0 && !uhr.frisch) continue;
      const s = r.sichtFuer(ALIEN_SITZ);
      // Der Turm ist für alle zu sehen, und sein Feld heißt wie das Material: `seil`. Er zählt hier nicht mit.
      const da = worte({ ...s, wege: { ...s.wege, turm: null } });
      for (const w of verboten) assert.ok(!da.has(w), `${w} bei ${uhr.phase} ${uhr.tag}`);
      assert.deepEqual(s.wege.tunnel, []);
      // Eine stehende Pappfigur kommt mit derselben Nummer. Alles andere unter dieser Nummer wäre die Versteckte selbst.
      const ausPappe = (m: { x: number; z: number }): boolean => stehendePappe(r.welt).some((p) => Math.hypot(p.x - m.x, p.z - m.z) < 0.5);
      assert.ok(f.versteckIn === null || !s.menschen.some((m) => m.id === f.id && !ausPappe(m)));
      if (r.vorbei) continue;
      assert.ok(!('auszeichnungen' in s.teile.wertung!), 'Auszeichnungen erst am Ende');
      if (s.blind) { blind++; assert.deepEqual([s.menschen, s.moebel, s.wege.turm], [[], [], null]); }
      if (uhr.phase === 'tag' && r.welt.wuensche.gewaehlt.length === 0) {
        vorDerWahl++;
        // Ereignisse von gestern dürfen den alten Wunsch noch nennen, der heutige Stand nicht.
        const jetzt = worte({ ...s, ereignisse: r.sichtFuer(ALIEN_SITZ, r.letztesEreignis).ereignisse });
        for (const w of r.welt.wuensche.angebot) assert.ok(!jetzt.has(w), `Wunsch ${w} vor der Wahl`);
      }
    }
    assert.ok(vorDerWahl > 50 && blind > 100, 'beide Fälle kamen wirklich vor');
  }
});

test('Die Sicht des Alien ist gleich, ob jemand Geheimes hat oder nicht', () => {
  const spiele = (heimlich: boolean): string => {
    const r = runde(2, 8), tu = drehbuch(r, { startwert: 8 });
    const spur: string[] = [];
    while (!r.vorbei) {
      tu(); r.schritt();
      if (heimlich && r.welt.uhr.frisch) { r.welt.menschen[1]!.material.push('seil'); r.welt.menschen[1]!.kraftBis = r.welt.zeit; }
      if (r.welt.takt % 20 === 0) spur.push(JSON.stringify(r.sichtFuer(ALIEN_SITZ)));
    }
    return spur.join('\n');
  };
  assert.equal(spiele(true), spiele(false));
});

test('Derselbe Startwert gibt denselben Verlauf, ein anderer einen anderen', () => {
  const spiele = (startwert: number): string => {
    const r = runde(3, startwert), tu = drehbuch(r, { startwert: 99 });
    const spur: string[] = [];
    while (!r.vorbei) { tu(); r.schritt(); if (r.welt.takt % 50 === 0 || r.vorbei) spur.push(JSON.stringify(r.welt), JSON.stringify(r.sichtFuer(1))); }
    return spur.join('\n');
  };
  assert.equal(spiele(42), spiele(42));
  assert.notEqual(spiele(42), spiele(43));
});

test('Ein weiteres Möbel im Haus verschiebt den Zufall der Wünsche nicht', () => {
  const wuensche = (mehr: boolean): string => {
    const r = runde(2, 17), alle: string[][] = [];
    if (mehr) stelleMoebel(r.welt, 'hocker', 5, 4);
    while (!r.vorbei) { r.schritt(); if (r.welt.uhr.frisch) alle.push([...r.welt.wuensche.angebot]); }
    return JSON.stringify(alle);
  };
  assert.equal(wuensche(true), wuensche(false));
});
