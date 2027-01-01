import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, DURCHGAENGE, gangDauer, imKarton, istFrei, KARTON, KARTONWEGE, LEITER, MOEBEL, PAPPE, raumBei, STARTLOCH, type Ding } from '../src/jagd/arena.js';
import { GARTENTORE, GRUND, torBei, tormitte } from '../src/jagd/grund.js';
import { Runde } from '../src/jagd/runde.js';
import type { EreignisInhalt, EreignisSicht, Kontext, Mensch, Menschenzahl, MenschId } from '../src/jagd/typen.js';
import { entkommen, imGarten, loesen, versetze, wirfUm } from '../src/jagd/welt.js';
import { wurfplatz, zappeltakt } from '../src/jagd/tun.js';
import { ALIEN, DT, GARTENWERTE, JE_ZAHL, KARTONWERTE, KNACKEN, MENSCH, RUNDE, SCHLAG, TAKT, TRAGEN, WURF } from '../src/jagd/werte.js';
import { TITEL, type Auszeichnung } from '../src/jagd/wertung.js';
import { zufallAus } from '../src/zufall.js';
import { STAERKEN, type Staerke } from '../src/jagd/bots/werte.js';
import { knackzug, neueKnackhand } from '../src/jagd/bots/knacker.js';
import { mit } from './jagd-bots-hilfe.js';
import { GEUEBT, IM_KARTON, gemeldet, greife, gruenAb, handUeber, knackSicht, knackeBis, laufHinein, raeumeAus, ruesteAus, rundeMitAlien, steuereHinein, taktAb, takte, type Griff } from './jagd-hilfe.js';

// ---------------------------------------------------------------- Handgriffe
// Die Tests stellen die Hand selbst hin und packen nach dem Vertrag von alien-hand.ts zu. Sie steht dabei immer dort, wohin
// der Spieler zeigt, und in Schwebehöhe: So gilt alles hier auch, wenn die echte Hand mitläuft.

/** Das Alien ist da, und kein Tisch steht im Weg: Hier geht es nur um Hand und Schuhkarton. */
function runde(menschen: Menschenzahl = 2, startwert = 7): Runde {
  const r = rundeMitAlien(menschen, startwert);
  raeumeAus(r);
  // Am Anfang sitzen alle im Schuhkarton; wer hier gebraucht wird, steht schon draußen.
  r.welt.menschen.forEach((f, i) => versetze(f, { x: 24 + i, y: 0, z: 9 }));
  return r;
}
const kontext = (r: Runde): Kontext => (r as unknown as { nach: { k: Kontext }[] }).nach[0]!.k;
const mensch = (r: Runde, id: MenschId): Mensch => r.welt.menschen[id]!;
const sekunden = (s: number): number => Math.round(s * TAKT);

const handNach = (r: Runde, x: number, z: number): void => handUeber(r, { x, z });
/** Greift gerade die echte Hand? Die Prüfungen einer Datei laufen nacheinander, darum genügt ein Merker. */
let echteHand = false;
/**
 * Jede Prüfung zweimal: zugepackt nach dem Vertrag, und zugepackt von alien-hand.ts, mit Tipp, Anlauf und Pause wie im Spiel.
 * Drei Prüfungen brauchen den Griff auf den Takt genau oder an jeder Stelle, die gibt es nur nach dem Vertrag; ganze Runden mit
 * der echten Hand spielt jagd-ganze-runde.
 */
const beide = (name: string, pruefe: () => void): void => {
  for (const echt of [false, true]) test(`${name}${echt ? ' (echte Hand)' : ''}`, () => { echteHand = echt; pruefe(); });
};
const nachVertrag = (name: string, pruefe: () => void): void => { test(name, () => { echteHand = false; pruefe(); }); };
function packeEcht(r: Runde, id: MenschId): void {
  const f = mensch(r, id), a = r.welt.alien;
  for (let i = 0; i < 200 && a.traegt === null; i++) {
    if (!a.anlauf && !a.griff && a.griffPause === 0 && r.welt.zeit >= f.unangreifbarBis) { handNach(r, f.x, f.z); greife(r, f); }
    r.schritt();
  }
  assert.deepEqual([a.traegt?.id, f.zustand], [id, 'zappelt'], 'die Hand bekam ihn nicht');
}
function packe(r: Runde, id: MenschId): void {
  if (echteHand) { packeEcht(r, id); return; }
  const f = mensch(r, id);
  handNach(r, f.x, f.z);
  loesen(f);
  f.zustand = 'zappelt';
  r.welt.alien.traegt = { id, seit: r.welt.zeit };
  kontext(r).melde({ art: 'gegriffen', mensch: id, x: f.x, y: f.y, z: f.z });
}
const SOFA = MOEBEL.find((m) => m.art === 'riesensofa')!;
/** Offener Boden, wenn die Dinge ausgeräumt sind. */
const FELD = { x: 43, y: 0, z: 9 };
/** Mit voller Hand heißt Tippen loslassen. */
const lasse = (r: Runde): void => { greife(r, r.welt.alien.hand); };
/** Packen, einen Takt tragen, über den Schuhkarton: Dort lässt sie von allein los. */
function inKarton(r: Runde, id: MenschId): void {
  versetze(mensch(r, id), FELD);
  packe(r, id);
  r.schritt();
  handNach(r, IM_KARTON.x, IM_KARTON.z);
  r.schritt();
}
const drin = (r: Runde, id: MenschId): boolean => imKarton(mensch(r, id));
/** Dieser Weg gilt gerade. */
function weg(r: Runde, nr: number): void {
  for (const d of KARTONWEGE) r.welt.durchgaenge[d.nr]!.zustand = d.nr === nr ? 'offen' : 'zu';
}
const WANDLOCH = KARTONWEGE.find((d) => d.art === 'wandloch')!;
/** Er klettert aus dem Schuhkarton. */
function hinaus(r: Runde, id: MenschId): void {
  weg(r, WANDLOCH.nr);
  versetze(mensch(r, id), WANDLOCH.a);
  takte(r, sekunden(gangDauer(WANDLOCH)) + 2);
  assert.ok(!drin(r, id));
}
/** Vor die Klappe in der Haustür; sie ist offen, wenn der Test nichts anderes sagt. */
const KLAPPE = DURCHGAENGE.find((d) => d.art === 'klappe')!, HINDURCH = gangDauer(KLAPPE);
function vorKlappe(r: Runde, id: MenschId): void {
  versetze(mensch(r, id), KLAPPE.a);
  r.welt.durchgaenge[KLAPPE.nr]!.zustand = 'offen';
}
const tun = (r: Runde, id: MenschId): boolean => r.handeln(mensch(r, id).sitz, { art: 'tun' });
/** Macht sich an der verriegelten Klappe zu schaffen; Schlüssel und Werkzeug sind da. */
function anKlappe(r: Runde, id: MenschId): void {
  vorKlappe(r, id);
  ruesteAus(r);
  r.welt.durchgaenge[KLAPPE.nr]!.zustand = 'verriegelt';
  assert.ok(tun(r, id));
}
const laufe = (r: Runde, id: MenschId, x = 1, springen = false): boolean => r.handeln(mensch(r, id).sitz, { art: 'laufen', x, z: 0, springen });
const zappeln = (r: Runde, id: MenschId): boolean => r.handeln(mensch(r, id).sitz, { art: 'zappeln', um: r.welt.zeit });
const ereignisse = <A extends EreignisInhalt['art']>(r: Runde, art: A): Extract<EreignisSicht, { art: A }>[] => r.sichtFuer(1, 0).ereignisse.filter((e) => e.art === art) as never;
/** Takte, bis die Bedingung gilt. */
function bis(r: Runde, bedingung: () => boolean, hoechstens = 1000): number {
  for (let n = 0; n <= hoechstens; n++) { if (bedingung()) return n; r.schritt(); }
  throw new Error(`nach ${hoechstens} Takten noch nicht so weit`);
}
/** Einen Schritt vor einem Gartentor. */
const VOR_TOR = { x: GRUND.x0 + 0.9, y: 0, z: tormitte(GARTENTORE[0]!).z };
/** Durch die Klappe in den Garten und durch das Tor; mit dem letzten Takt ist er frei. */
function fliehe(r: Runde, ...ids: MenschId[]): void {
  for (const id of ids) { vorKlappe(r, id); assert.ok(laufHinein(r, mensch(r, id), KLAPPE.nr)); }
  takte(r, sekunden(HINDURCH));
  for (const id of ids) { assert.ok(imGarten(mensch(r, id))); versetze(mensch(r, id), VOR_TOR); laufe(r, id, -1); }
  bis(r, () => ids.every((id) => mensch(r, id).ort === 'frei'), 5);
}

// ---------------------------------------------------------------- In der Hand

beide('wer in der Hand ist, hängt an ihr und bricht ab, woran er war', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  assert.equal(tun(r, 0), false, 'aus der Hand drückt niemand einen Knopf');
  handNach(r, 41, 8);
  r.schritt();
  assert.deepEqual([f.x, f.z, f.zustand], [r.welt.alien.hand.x, r.welt.alien.hand.z, 'zappelt']);
  assert.ok(f.y > 0 && f.y + MENSCH.hoehe <= r.welt.alien.hand.y + 1e-9, 'unter der Hand, über dem Boden');
});

/** Von da an, wo die Hand zupackt: wie lange sie ihn hat, wenn `druecken` in jedem Takt gefragt wird, und welcher Griff das war. */
function inDerHand(druecken: (r: Runde, seit: number) => void): { dauer: number; stand: number[]; griff: Griff } {
  const r = runde(), stand: number[] = [];
  versetze(mensch(r, 0), FELD);
  packe(r, 0);
  const griff = { ...r.welt.alien.traegt! }, { seit } = griff;
  while (r.welt.alien.traegt && r.welt.zeit - seit < 20) { druecken(r, r.welt.zeit - seit); stand.push(mensch(r, 0).zappeln); r.schritt(); }
  assert.deepEqual(ereignisse(r, 'entwischt').map((e) => [e.mensch, e.grund]), [[0, 'gezappelt']]);
  assert.deepEqual([mensch(r, 0).faenge, mensch(r, 0).zappeln], [0, 0]);
  return { dauer: r.welt.zeit - seit, stand: [...new Set(stand)], griff };
}
const sitzt = (r: Runde): boolean => zappeltakt(r.welt.alien.traegt!, r.welt.zeit).druck === 'sitzt';

beide('wer jeden Takt trifft, ist nach ein paar Malen los, und schneller geht es nicht; wer gar nichts tut, erst wenn die Hand ermüdet', () => {
  const { dauer, stand, griff } = inDerHand((r) => { if (sitzt(r)) zappeln(r, 0); }), frueh = gruenAb(griff, TRAGEN.treffer - 1);
  assert.ok(dauer >= frueh - 1e-9 && dauer <= frueh + 2 * DT + 1e-9, `${dauer} statt ${frueh}`);
  assert.deepEqual(stand, Array.from({ length: TRAGEN.treffer + 1 }, (_, i) => i / TRAGEN.treffer));
  assert.ok(Math.abs(inDerHand(() => {}).dauer - TRAGEN.hoechstens) < 1e-9);
});

beide('Hämmern bringt nichts: Je Takt zählt nur der erste Druck, und der ist zu früh; ein verpatzter kostet genau einen Takt', () => {
  const gehaemmert = inDerHand((r) => { for (let i = 0; i < 5; i++) zappeln(r, 0); });
  assert.deepEqual([gehaemmert.stand, Math.round(gehaemmert.dauer * 100) / 100], [[0], TRAGEN.hoechstens]);
  // Im zweiten Takt drückt er zu früh: Der fehlt ihm, und ein Takt mehr macht ihn frei.
  const einmal = inDerHand((r) => { const { nr, druck } = zappeltakt(r.welt.alien.traegt!, r.welt.zeit); if (druck === (nr === 1 ? 'daneben' : 'sitzt')) zappeln(r, 0); }), frueh = gruenAb(einmal.griff, TRAGEN.treffer);
  assert.ok(einmal.dauer >= frueh - 1e-9 && einmal.dauer <= frueh + 2 * DT + 1e-9, `${einmal.dauer} statt ${frueh}`);
});

beide('knapp zu spät verdirbt den nächsten Takt nicht, und über eine langsame Leitung zählt, was man sah', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD); packe(r, 0);
  const griff = { ...r.welt.alien.traegt! }, bisSeit = (s: number): void => { while (r.welt.zeit - griff.seit < s - 1e-9) r.schritt(); };
  bisSeit(taktAb(griff, 1) + DT);
  assert.equal(r.handeln(f.sitz, { art: 'zappeln', um: r.welt.zeit }), false);
  // Gedrückt kurz vor dem Ende des ersten Takts, angekommen erst jetzt.
  assert.ok(r.handeln(f.sitz, { art: 'zappeln', um: r.welt.zeit - 0.15 })); assert.equal(f.zappeln, 1 / TRAGEN.treffer);
  assert.equal(r.handeln(f.sitz, { art: 'zappeln', um: r.welt.zeit - 0.15 }), false, 'derselbe Takt noch einmal');
  bisSeit(taktAb(griff, 2) - 0.1);
  // Weiter zurück als die langsamste Leitung glaubt es keiner, und in die Zukunft auch nicht.
  assert.ok(r.handeln(f.sitz, { art: 'zappeln', um: r.welt.zeit + 50 })); assert.equal(f.zappeln, 2 / TRAGEN.treffer);
  bisSeit(taktAb(griff, 3) + 0.46 * (taktAb(griff, 4) - taktAb(griff, 3)) + KNACKEN.leitung);
  assert.ok(r.handeln(f.sitz, { art: 'zappeln', um: 0 })); assert.equal(f.zappeln, 2 / TRAGEN.treffer);
});

beide('entwischt fällt man von dort, wo die Hand gerade ist', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  handNach(r, SOFA.x, SOFA.z);
  bis(r, () => r.welt.alien.traegt === null);
  assert.deepEqual([f.x, f.z, f.zustand], [SOFA.x, SOFA.z, 'faellt']);
  assert.ok(f.y > SOFA.y);
  bis(r, () => f.amBoden);
  assert.equal(f.y, SOFA.y, 'auf dem Sofa gelandet');
  assert.ok(r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }));
  takte(r, 5);
  assert.ok(f.x > SOFA.x);
});

beide('daneben losgelassen ist man frei, über dem Schuhkarton fällt man hinein', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  handNach(r, KARTON.x0 - 0.8, IM_KARTON.z);
  lasse(r);
  r.schritt();
  assert.deepEqual([drin(r, 0), f.faenge, r.welt.alien.traegt], [false, 0, null]);
  assert.equal(ereignisse(r, 'entwischt')[0]!.grund, 'losgelassen');
  bis(r, () => f.amBoden);
  inKarton(r, 0);
  assert.deepEqual([drin(r, 0), f.y, f.zustand, f.faenge], [true, 0, 'steht', 1]);
  assert.deepEqual(ereignisse(r, 'imKarton').map((e) => [e.mensch, e.faenge]), [[0, 1]]);
  assert.equal(r.sichtFuer(0).stand[0]!.lage, 'karton');
  // Drinnen läuft und springt man, hinaus kommt man so nicht.
  for (let i = 0; i < 100; i++) { laufe(r, 0, i < 50 ? 1 : -1, i % 7 === 0); r.schritt(); assert.ok(drin(r, 0)); }
});

beide('auch wer sich über dem Schuhkarton loszappelt, fällt hinein', () => {
  const r = runde();
  versetze(mensch(r, 0), FELD);
  packe(r, 0);
  r.schritt();
  r.welt.alien.traegt!.seit = r.welt.zeit - TRAGEN.hoechstens;
  handNach(r, IM_KARTON.x, IM_KARTON.z);
  r.schritt();
  assert.deepEqual([drin(r, 0), mensch(r, 0).faenge, ereignisse(r, 'entwischt').length], [true, 1, 0]);
});

beide('leert ein anderer Regelteil die Hand, bleibt niemand in der Luft hängen', () => {
  const r = runde(), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  r.schritt();
  r.welt.alien.traegt = null;
  r.schritt();
  assert.equal(f.zustand, 'faellt');
  assert.equal(ereignisse(r, 'entwischt').length, 1);
});

beide('losgelassen über Wand, Möbel, Pappe oder draußen: Man landet frei im Haus oder im Garten, nie auf einer Wand, und kann laufen', () => {
  for (const [x, z] of [[-11, -8], [79, 61], [20, 60], [0, 15], [19.9, 34], [25, 30.4], [12, 34], [9, 37], [13.8, 36], [12, 25.6], [6, 5], [34, 12], [57.6, 1.7], [67.2, 26], [28.6, 5], [53, 35.6], [48.3, 10.6], [50, 0.2]] as const) {
    const r = runde(), f = mensch(r, 0);
    versetze(f, FELD);
    packe(r, 0);
    r.schritt();
    handNach(r, x, z);
    lasse(r);
    // Über einem Schrank oder vor dem Haus lässt sie nicht los, sie nimmt die nächste Stelle, an die sie kommt.
    // Südlich vom Haus ist neben der Garage nichts, und dort schleicht sie wie in einer Wand.
    bis(r, () => r.welt.alien.traegt === null, 75);
    assert.ok(!imKarton(f), `${x} ${z}`);
    assert.ok(istFrei(f.x, f.y, f.z, kontext(r).fest), `${x} ${z}: fällt schon in etwas los`);
    bis(r, () => f.amBoden, 100);
    assert.ok(istFrei(f.x, f.y, f.z, kontext(r).fest) && f.y <= 6 && (raumBei(f.x, f.z) || imGarten(f)), `${x} ${z}: steckt bei ${f.x} ${f.y} ${f.z}`);
  }
});

// ---------------------------------------------------------------- Schuhkarton (mehr davon in jagd-karton.test.ts)

/** Gepackt und lange genug gehalten, um zu werfen. */
function haelt(menschen: Menschenzahl = 2): { r: Runde; f: Mensch; g: Mensch } {
  const r = runde(menschen), f = mensch(r, 0);
  versetze(f, FELD); packe(r, 0); takte(r, sekunden(WURF.fruehestens) + 1);
  return { r, f, g: mensch(r, 1) };
}
const wirf = (r: Runde): boolean => r.handeln(r.welt.alien.sitz, { art: 'werfen' });

beide('geschleudert fliegt er auf den Nächsten zu und reißt ihn um; beide liegen, er selbst länger, und danach laufen beide wieder', () => {
  const { r, f, g } = haelt(), { hand } = r.welt.alien;
  versetze(g, { x: hand.x - 6, y: 0, z: hand.z + 2 });
  assert.ok(wirf(r));
  assert.deepEqual([r.welt.alien.traegt, f.zustand], [null, 'geworfen']);
  let trifft = 0, gLag = 0, fLag = 0;
  for (let i = 0; i < sekunden(WURF.liegen + 0.5); i++) {
    r.schritt();
    if (g.zustand === 'geworfen') { gLag += DT; trifft ||= r.welt.zeit; }
    if (f.zustand === 'geworfen') fLag += DT;
  }
  assert.ok(trifft > 0, 'er flog an ihm vorbei');
  assert.deepEqual([gemeldet(r, 'geschleudert').map((e) => e.mensch), gemeldet(r, 'geworfen').map((e) => e.mensch)], [[0], [1]]);
  assert.ok(Math.abs(fLag - WURF.liegen) < 0.15 && Math.abs(gLag - SCHLAG.liegen) < 0.15, `${fLag} und ${gLag}`);
  assert.deepEqual([f.zustand, g.zustand], ['steht', 'steht']);
});

beide('ohne Ziel fliegt er dorthin, wohin die Hand will, landet frei im Haus und ist dort sofort wieder zu packen', () => {
  const { r, f, g } = haelt();
  versetze(g, { x: 5, y: 0, z: 40 });
  const { hand, handZiel } = r.welt.alien; Object.assign(handZiel, { x: hand.x - 8, z: hand.z });
  const { x } = hand;
  assert.ok(wirf(r));
  bis(r, () => f.amBoden && Math.hypot(f.vx, f.vz) < 0.1);
  assert.ok(x - f.x > 5 && x - f.x < 14, `${x - f.x} m weit`);
  assert.ok(istFrei(f.x, f.y, f.z, kontext(r).fest)); assert.equal(f.zustand, 'geworfen'); assert.ok(r.welt.zeit >= f.unangreifbarBis);
});

beide('wie hart er aufkommt, steht in der Meldung: am Boden einmal, an einer Wand vorher noch einmal, und wohin sie schaut', () => {
  const fliege = (dx: number, dz: number) => {
    const { r, f } = haelt(1), { hand, handZiel } = r.welt.alien;
    Object.assign(handZiel, { x: hand.x + dx, z: hand.z + dz });
    assert.ok(wirf(r));
    bis(r, () => f.amBoden && Math.hypot(f.vx, f.vz) < 0.1);
    return gemeldet(r, 'landung').filter((e) => e.wucht !== undefined);
  };
  const frei = fliege(-8, 0);
  assert.equal(frei.length, 1);
  assert.ok(frei[0]!.wucht! > WURF.tempo && frei[0]!.wucht! < 25 && !frei[0]!.wand, JSON.stringify(frei));
  // Die Außenwand ist drei Meter entfernt: Er stößt im Flug dagegen und fällt davor herunter.
  const [wand, boden, mehr] = fliege(0, -8);
  assert.ok(wand?.wand && wand.wand.z > 0.95 && wand.wucht! > WURF.tempo - 1 && wand.y > 0.5, JSON.stringify(wand));
  assert.ok(boden && !boden.wand && boden.wucht! < frei[0]!.wucht! && !mehr);
});

/** Die Hand steht bei `ort`, hält jemanden und will nach `hin`. */
function haeltBei(ort: { x: number; z: number }, hin: { x: number; z: number }, menschen: Menschenzahl = 2): ReturnType<typeof haelt> {
  const h = haelt(menschen), a = h.r.welt.alien;
  Object.assign(a.hand, ort); Object.assign(a.handZiel, hin);
  versetze(h.g, { x: 60, y: 0, z: 5 });
  return h;
}
const KARTONRAND = [
  { wo: 'von links', ort: { x: KARTON.x0 - 5, z: 34.5 } }, { wo: 'von hinten, dicht davor', ort: { x: 25, z: KARTON.z0 - 0.9 } }, { wo: 'von hinten', ort: { x: 24, z: KARTON.z0 - 6 } },
  { wo: 'über die Ecke', ort: { x: KARTON.x0 - 4, z: KARTON.z0 - 4 } }, { wo: 'von vorn', ort: { x: 26, z: KARTON.z1 + 4 } },
];

beide('nah am Schuhkarton in seine Richtung geworfen fliegt er über den Rand hinein und zählt dort genau wie abgelegt', () => {
  for (const { wo, ort } of KARTONRAND) {
    const { r, f } = haeltBei(ort, { x: 25, z: 34.5 });
    let hoechstens = 0, ueber = Infinity;
    assert.ok(wirf(r), wo);
    for (let i = 0; i < sekunden(3) && f.zustand === 'geworfen'; i++) {
      r.schritt();
      hoechstens = Math.max(hoechstens, f.y);
      const amRand = f.x > KARTON.x0 - 0.3 && f.x < KARTON.x1 + 0.3 && f.z > KARTON.z0 - 0.3 && f.z < KARTON.z1 + 0.3 && !imKarton(f);
      if (amRand) ueber = Math.min(ueber, f.y);
    }
    assert.ok(imKarton(f) && f.y === 0 && f.faenge === 1 && f.zustand === 'steht', `${wo}: ${JSON.stringify([f.x, f.y, f.z, f.faenge, f.zustand])}`);
    assert.ok(ueber > PAPPE.hoehe && hoechstens < 12, `${wo}: ${ueber} m über dem Rand, ${hoechstens} m hoch`);
    assert.deepEqual([gemeldet(r, 'geschleudert').length, gemeldet(r, 'imKarton').map((e) => [e.mensch, e.faenge])], [1, [[0, 1]]], wo);
  }
});

beide('auf den Schuhkarton zu geht vor: Steht daneben jemand, fliegt er trotzdem hinein; am Karton vorbei gilt wieder der Nächste', () => {
  const wurf = (hin: { x: number; z: number }): [boolean, string] => {
    const { r, f, g } = haeltBei({ x: 25, z: KARTON.z0 - 4 }, hin);
    versetze(g, { x: 21, y: 0, z: KARTON.z0 - 4.5 });
    assert.ok(wirf(r));
    let getroffen = 'nicht';
    bis(r, () => { if (g.zustand === 'geworfen') getroffen = 'umgerissen'; return f.amBoden && Math.hypot(f.vx, f.vz) < 0.1; });
    return [imKarton(f), getroffen];
  };
  assert.deepEqual(wurf({ x: 25, z: 34 }), [true, 'nicht']);
  assert.deepEqual(wurf({ x: 32, z: KARTON.z0 - 5 }), [false, 'umgerissen']);
});

beide('zu weit weg oder hinter einer Mauer landet er nicht im Schuhkarton', () => {
  for (const [ort, hin] of [[{ x: KARTON.x0 - WURF.karton.weite - 1.5, z: 34 }, { x: 25, z: 34 }], [{ x: 36.5, z: 41.5 }, { x: 25, z: 34 }]] as const) {
    const { r, f } = haeltBei(ort, hin);
    const l = Math.hypot(hin.x - ort.x, hin.z - ort.z);
    assert.equal(wurfplatz(f, { x: (hin.x - ort.x) / l, z: (hin.z - ort.z) / l }), null);
    assert.ok(wirf(r));
    bis(r, () => f.amBoden && Math.hypot(f.vx, f.vz) < 0.1);
    assert.ok(!imKarton(f) && f.faenge === 0, JSON.stringify(ort));
  }
});

beide('beim letzten Leben ist auch der Hineingeworfene raus', () => {
  const { r, f } = haeltBei({ x: KARTON.x0 - 4, z: 34 }, { x: 25, z: 34 }, 3);
  f.faenge = KARTONWERTE.leben - 1;
  assert.ok(wirf(r));
  bis(r, () => f.ort === 'raus');
  assert.deepEqual([gemeldet(r, 'behalten').map((e) => e.mensch), r.welt.alien.traegt], [[0], null]);
});

beide('steht die Hand still, wirft sie dorthin, wohin sie zuletzt lief', () => {
  const { r, f, g } = haelt(), a = r.welt.alien;
  versetze(g, { x: 5, y: 0, z: 40 });
  a.handZiel = { x: a.hand.x + 6, z: a.hand.z };
  takte(r, sekunden(1.5));
  assert.ok(Math.abs(a.hand.x - a.handZiel.x) < 0.3, 'sie steht');
  const { x, z } = a.hand;
  assert.ok(wirf(r));
  bis(r, () => f.amBoden && Math.hypot(f.vx, f.vz) < 0.1);
  assert.ok(f.x - x > 5 && Math.abs(f.z - z) < 1, `${f.x - x} nach rechts, ${f.z - z} nach vorn`);
});

/** Schleudert ihn und zählt, wie lange er liegt, während er `jeSekunde` Mal drückt, gleichmäßig und nach der Uhr seines Geräts. */
function liegezeit(jeSekunde: number, dazu: (r: Runde, f: Mensch, lag: number) => void = () => undefined): number {
  const { r, f } = haelt(1);
  assert.ok(wirf(r));
  const ab = r.welt.zeit;
  let lag = 0, naechster = jeSekunde > 0 ? ab + 1e-6 : Infinity;
  while (f.zustand === 'geworfen' && lag < 20) {
    for (; naechster <= r.welt.zeit + DT; naechster += 1 / jeSekunde) r.handeln(f.sitz, { art: 'zappeln', um: naechster });
    dazu(r, f, lag);
    r.schritt();
    lag += DT;
  }
  return lag;
}
beide('wer geschleudert wurde und nichts tut, liegt sieben Sekunden; wer schnell drückt, steht nach vier, und früher geht es nicht', () => {
  const { schnellstens } = WURF.aufrappeln, fast = (ist: number, soll: number, was: string): void => assert.ok(Math.abs(ist - soll) < DT / 2, `${was}: ${ist} statt ${soll} s`);
  assert.deepEqual([WURF.liegen, schnellstens], [7, 4]);
  fast(liegezeit(0), 7, 'nichts tun');
  for (const jeSekunde of [4, 6, 9, 14, 30, 200]) fast(liegezeit(jeSekunde), 4, `${jeSekunde} je Sekunde`);
  const halb = liegezeit(2);
  assert.ok(halb > 4.7 && halb < 5.3, `halb so schnell: ${halb} s`);
  // Jeder Druck hilft, und zwar gleich viel.
  const langsam = [0.5, 1, 1.5, 2, 2.5, 3].map((n) => liegezeit(n));
  assert.ok(langsam.every((d, i) => i === 0 || d < langsam[i - 1]!), langsam.join(' '));
});

nachVertrag('zwei Drücke auf einmal zählen als einer, was die Leitung bündelt aber jeder für sich, auch wenn die Uhr des Geräts zurückspringt', () => {
  const drueckt = (...nach: number[]): number => {
    const { r, f } = haelt(1);
    assert.ok(wirf(r));
    takte(r, 20);
    const vorher = f.liegt;
    for (const n of nach) r.handeln(f.sitz, { art: 'zappeln', um: r.welt.zeit - 1 + n });
    return Math.round((vorher - f.liegt) / WURF.aufrappeln.je);
  };
  assert.deepEqual([drueckt(0), drueckt(0, 0, 0.05), drueckt(0, 0.2, 0.4, 0.6), drueckt(300, 0.4, 0.42, 0.6)], [1, 1, 4, 3]);
});

beide('Drücken hilft nur dem, den das Alien geworfen hat: nicht nach dem Faustschlag, nicht dem Mitgerissenen, und in der Hand zappelt man wieder im Takt', () => {
  const { r, f, g } = haelt(), { hand } = r.welt.alien;
  versetze(g, { x: hand.x - 6, y: 0, z: hand.z + 2 });
  assert.ok(wirf(r));
  bis(r, () => g.zustand === 'geworfen');
  const { liegt } = g;
  assert.equal(r.handeln(g.sitz, { art: 'zappeln', um: r.welt.zeit }), false);
  assert.deepEqual([g.liegt, g.aufrappeln], [liegt, null]);
  assert.ok(f.aufrappeln);
  bis(r, () => f.amBoden);
  packe(r, 0); r.schritt();
  assert.equal(f.zappeln, 0);
  if (echteHand) assert.deepEqual([f.liegt, f.aufrappeln], [0, null]);
});

nachVertrag('ein Faustschlag auf den, der schon daliegt, hilft ihm nicht auf', () => {
  const lag = liegezeit(0, (_r, f, t) => { if (Math.abs(t - 2) < DT / 2) wirfUm(f, { x: f.x + 1, z: f.z }, 0.5); });
  assert.ok(Math.abs(lag - WURF.liegen) < DT / 2, `${lag} s`);
  // Kurz vor dem Aufstehen wirft er ihn um wie jeden anderen.
  const spaet = liegezeit(0, (_r, f, t) => { if (Math.abs(t - 6.5) < DT / 2) wirfUm(f, { x: f.x + 1, z: f.z }, 0.5); });
  assert.ok(Math.abs(spaet - 6.5 - SCHLAG.liegen) < 2 * DT, `${spaet} s`);
});

test('die Computergegner drücken so gut, wie sie spielen: keiner liegt die volle Zeit, und nur die starken sind fast so schnell, wie es geht', () => {
  const lag = (staerke: Staerke): number[] => Array.from({ length: 18 }, (_, i) => {
    const r = mit(new Runde({ startwert: 100 + i, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: true }] }), 'mittel', staerke);
    while (r.welt.alien.pflicht) r.schritt();
    raeumeAus(r);
    const f = mensch(r, 0);
    versetze(f, FELD); packe(r, 0); takte(r, sekunden(WURF.fruehestens) + 1);
    if (f.zustand !== 'zappelt' || !wirf(r)) return NaN;
    const ab = r.welt.zeit;
    bis(r, () => f.zustand !== 'geworfen');
    return r.welt.zeit - ab;
  }).filter((d) => !Number.isNaN(d));
  const mittel = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length, [leicht, normal, schwer] = STAERKEN.map(lag);
  for (const l of [leicht!, normal!, schwer!]) {
    assert.ok(l.length >= 10 && l.every((d) => d > WURF.aufrappeln.schnellstens && d < WURF.liegen - 0.5), l.join(' '));
    assert.ok(new Set(l.map((d) => d.toFixed(2))).size > 3, `alle gleich: ${l.join(' ')}`);
  }
  const m = [mittel(leicht!), mittel(normal!), mittel(schwer!)];
  assert.ok(m[0]! > m[1]! + 0.15 && m[1]! > m[2]! + 0.15, m.join(' '));
});

test('wer selbst springt, kommt ohne Wucht auf', () => {
  const r = runde(1), f = mensch(r, 0);
  versetze(f, FELD);
  laufe(r, 0, 1, true);
  takte(r, sekunden(1.2));
  assert.deepEqual(gemeldet(r, 'landung').map((e) => ['wucht' in e, 'wand' in e]), [[false, false]]);
});

beide('gleich nach dem Zupacken, mit leerer Hand oder mit einem Ding darin wirft es nicht', () => {
  const r = runde(), f = mensch(r, 0);
  assert.equal(wirf(r), false);
  versetze(f, FELD); packe(r, 0); r.schritt();
  assert.equal(wirf(r), false);
  assert.equal(f.zustand, 'zappelt');
});

beide('wer nach einem Wurf gleich wieder gepackt wird, zappelt weiter, wo er war; später fängt er von vorn an', () => {
  for (const [warten, stand] of [[1, 2], [WURF.merkt + 1, 0]] as const) {
    const { r, f } = haelt(1);
    f.zappeln = 2 / TRAGEN.treffer;
    assert.ok(wirf(r));
    takte(r, sekunden(warten)); versetze(f, FELD); packe(r, 0); r.schritt();
    assert.equal(f.zappeln, stand / TRAGEN.treffer, `nach ${warten} s`);
  }
});

beide('steckt das Alien jemanden hinein, klebt es den Weg zu, und ein anderer gilt; sitzt noch jemand darin, bleibt er', () => {
  const r = runde(3);
  weg(r, WANDLOCH.nr);
  inKarton(r, 0);
  assert.deepEqual(ereignisse(r, 'imKarton').map((e) => e.zugeklebt), [true]);
  const gilt = (): number[] => KARTONWEGE.filter((d) => r.welt.durchgaenge[d.nr]!.zustand !== 'zu').map((d) => d.nr), neu = gilt();
  assert.ok(neu.length === 1 && neu[0] !== WANDLOCH.nr);
  inKarton(r, 1);
  assert.deepEqual(ereignisse(r, 'imKarton').map((e) => e.zugeklebt), [true, false]);
  assert.deepEqual(gilt(), neu);
});

nachVertrag('Weglaufen, Springen und ein Griff brechen die Arbeit ab, ein zweiter Druck nicht; was schon ab ist, bleibt ab', () => {
  const abbruch: Record<string, (r: Runde) => void> = {
    laufen: (r) => { laufe(r, 1, -1); },
    springen: (r) => { laufe(r, 1, 0, true); },
    griff: (r) => { packe(r, 1); },
  };
  const angefangen = (): Runde => {
    const r = runde();
    anKlappe(r, 1);
    knackeBis(r, [2], () => r.welt.durchgaenge[KLAPPE.nr]!.fortschritt > 0.3);
    assert.equal(mensch(r, 1).zustand, 'knackt');
    return r;
  };
  for (const [name, brich] of Object.entries(abbruch)) {
    const r = angefangen(), { fortschritt } = r.welt.durchgaenge[KLAPPE.nr]!;
    brich(r);
    takte(r, 5);
    assert.deepEqual([r.welt.durchgaenge[KLAPPE.nr]!.fortschritt, r.welt.durchgaenge[KLAPPE.nr]!.knackt, mensch(r, 1).tutAn], [fortschritt, [], null], name);
    assert.notEqual(mensch(r, 1).zustand, 'knackt', name);
  }
  const r = angefangen();
  tun(r, 1);
  assert.ok(knackeBis(r, [2], () => r.welt.durchgaenge[KLAPPE.nr]!.auf === 1) < sekunden(5));
});

// ---------------------------------------------------------------- Sieg

beide('die Menschen gewinnen im selben Takt, in dem der Letzte draußen ist', () => {
  for (const zahl of [1, 2, 3] as const) {
    const r = runde(zahl);
    for (let id = 0; id < zahl; id++) { assert.ok(!r.vorbei); fliehe(r, id as MenschId); }
    assert.ok(r.vorbei);
    assert.deepEqual(r.welt.ergebnis, { sieger: 'menschen', grund: 'entkommen' });
    assert.equal(ereignisse(r, 'ende').length, 1);
  }
});

/** Der dritte Fang: Danach ist er raus. */
function letzterFang(r: Runde, id: MenschId): void { mensch(r, id).faenge = KARTONWERTE.leben - 1; inKarton(r, id); }

beide('das Alien gewinnt erst, wenn es alle behalten hat', () => {
  for (const zahl of [1, 2, 3] as const) {
    const r = runde(zahl);
    // Alle zugleich im Schuhkarton reicht nicht.
    for (let id = 0; id < zahl; id++) inKarton(r, id as MenschId);
    assert.equal(r.welt.ergebnis, null);
    for (let id = 0; id < zahl; id++) { assert.ok(!r.vorbei); letzterFang(r, id as MenschId); }
    assert.deepEqual(r.welt.ergebnis, { sieger: 'alien', grund: 'dreimalGefangen' });
    assert.equal(ereignisse(r, 'behalten').length, zahl);
  }
});

beide('wer zum dritten Mal gefangen wird, ist allein raus: Er tut nichts mehr, der Schuhkarton bleibt leer, die anderen spielen weiter', () => {
  const r = runde(3), f = mensch(r, 0);
  weg(r, WANDLOCH.nr);
  letzterFang(r, 0);
  assert.deepEqual([f.ort, f.faenge, r.welt.alien.traegt, r.vorbei], ['raus', KARTONWERTE.leben, null, false]);
  assert.deepEqual([ereignisse(r, 'imKarton').map((e) => [e.mensch, e.faenge, e.zugeklebt]), ereignisse(r, 'behalten').map((e) => e.mensch)], [[[0, 3, false]], [0]]);
  // Alle sehen, was aus ihm wurde; auf dem Feld steht er für niemanden mehr, auch nicht für sich selbst.
  for (const s of r.sitze) {
    const sicht = r.sichtFuer(s.nr);
    assert.deepEqual(sicht.stand[0], { id: 0, lage: 'raus', faenge: KARTONWERTE.leben });
    assert.ok(sicht.menschen.every((m) => m.id !== 0));
  }
  assert.equal(r.sichtFuer(f.sitz).ich.figur, null);
  const ort = { x: f.x, z: f.z };
  for (const a of [{ art: 'laufen', x: 1, z: 0, springen: true }, { art: 'tun' }, { art: 'zappeln', um: 1 }] as const) assert.equal(r.handeln(f.sitz, a), false, a.art);
  r.setzeBot(f.sitz, true);
  takte(r, sekunden(3));
  assert.deepEqual([{ x: f.x, z: f.z }, f.ort, r.vorbei], [ort, 'raus', false]);
  // Der Nächste kommt wie immer hinein und wieder heraus.
  inKarton(r, 1);
  assert.ok(drin(r, 1));
  hinaus(r, 1);
});

beide('die Mehrheit entscheidet, gleich in welcher Reihenfolge; bei Gleichstand ist es unentschieden', () => {
  for (const [zahl, behaelt, sieger] of [[2, [0], 'unentschieden'], [2, [1], 'unentschieden'], [3, [0], 'menschen'], [3, [1, 2], 'alien'], [4, [0], 'menschen'], [4, [0, 3], 'unentschieden'], [4, [0, 1, 2], 'alien'], [5, [1, 4], 'menschen'], [5, [0, 2, 3], 'alien']] as const) for (const erstFlucht of [true, false]) {
    const r = runde(zahl), frei = ([0, 1, 2, 3, 4] as MenschId[]).slice(0, zahl).filter((id) => !(behaelt as readonly number[]).includes(id));
    const flucht = (): void => { for (const id of frei) { assert.ok(!r.vorbei); fliehe(r, id); } }, fang = (): void => { for (const id of behaelt) { assert.ok(!r.vorbei); letzterFang(r, id); } };
    if (erstFlucht) { flucht(); fang(); } else { fang(); flucht(); }
    assert.deepEqual(r.welt.ergebnis, { sieger, grund: 'geteilt' }, `${zahl} Menschen, behalten: ${behaelt.join(', ')}`);
    for (const s of r.sitze) assert.deepEqual(r.sichtFuer(s.nr).ergebnis, { sieger, grund: 'geteilt' });
  }
});

beide('ist jemand raus, brauchen die anderen nur so viele Schlüssel, wie zu so wenigen nötig sind; geholte bleiben geholt', () => {
  const r = runde(3), s = r.welt.schluessel;
  assert.equal(s.noetig, JE_ZAHL[3].schluessel);
  letzterFang(r, 0);
  assert.equal(s.noetig, JE_ZAHL[2].schluessel);
  s.da = JE_ZAHL[1].schluessel + 1;
  letzterFang(r, 1);
  assert.deepEqual(s, { da: JE_ZAHL[1].schluessel + 1, noetig: JE_ZAHL[1].schluessel + 1 });
  // Mehr als vorher werden es nie.
  const q = runde(2);
  q.welt.schluessel.da = JE_ZAHL[2].schluessel + 1;
  letzterFang(q, 0);
  assert.equal(q.welt.schluessel.noetig, JE_ZAHL[2].schluessel);
});

/** Einer hängt über dem Schuhkarton und wird im selben Takt fallen gelassen, in dem der andere durchs Gartentor läuft. */
function gleichzeitig(r: Runde, gefangen: MenschId, flieht: MenschId): void {
  mensch(r, gefangen).faenge = KARTONWERTE.leben - 1;
  versetze(mensch(r, gefangen), FELD);
  packe(r, gefangen);
  versetze(mensch(r, flieht), VOR_TOR);
  while (torBei({ x: mensch(r, flieht).x - MENSCH.tempo * DT, z: VOR_TOR.z }) === null) { laufe(r, flieht, -1); r.schritt(); }
  handNach(r, IM_KARTON.x, IM_KARTON.z);
  r.schritt();
  assert.deepEqual([mensch(r, gefangen).faenge, mensch(r, flieht).ort], [KARTONWERTE.leben, 'frei']);
}
beide('der letzte Fang und die letzte Flucht im selben Takt: unentschieden', () => {
  const r = runde(2);
  gleichzeitig(r, 0, 1);
  assert.deepEqual(r.welt.ergebnis, { sieger: 'unentschieden', grund: 'geteilt' });
});

const GANZ = RUNDE.dauer + RUNDE.verlaengerung;
/** Einen Takt vor dem Ende der Spielzeit. */
const kurzDavor = (r: Runde): void => { takte(r, RUNDE.dauer * TAKT - 1 - r.welt.takt); assert.equal(r.welt.uhr.phase, 'endspurt'); };

beide('Verlängerung: Wer bei ihrem Beginn im Schuhkarton sitzt oder in der Hand hängt, ist sofort raus, auch beim ersten Mal; wer frei ist, spielt weiter', () => {
  const r = runde(4), [inDerHand, imKartonDrin, nieDraussen, frei] = r.welt.menschen as [Mensch, Mensch, Mensch, Mensch];
  kurzDavor(r);
  // Alle noch einmal zurechtgestellt: So lange steht niemand unbehelligt herum.
  for (const f of r.welt.menschen) Object.assign(f, { faenge: 0, ort: 'haus' });
  versetze(frei, FELD);
  versetze(nieDraussen, IM_KARTON);
  versetze(imKartonDrin, { ...IM_KARTON, x: IM_KARTON.x + 1 });
  imKartonDrin.faenge = 1;
  versetze(inDerHand, { x: 24, y: 0, z: 9 });
  Object.assign(inDerHand, { zustand: 'zappelt' });
  r.welt.alien.traegt = { id: inDerHand.id, seit: r.welt.zeit };
  const noetig = r.welt.schluessel.noetig;
  r.schritt();
  assert.equal(r.welt.uhr.phase, 'verlaengerung');
  assert.deepEqual(r.welt.menschen.map((f) => [f.ort, f.faenge]), [['raus', 1], ['raus', 1], ['raus', 0], ['haus', 0]]);
  assert.equal(r.welt.alien.traegt, null);
  assert.deepEqual(ereignisse(r, 'behalten').map((e) => e.mensch), [0, 1, 2]);
  // Nur der aus der Hand ist ein neuer Fang.
  assert.deepEqual(ereignisse(r, 'imKarton').filter((e) => e.um === r.welt.zeit).map((e) => e.mensch), [0]);
  assert.ok(r.welt.schluessel.noetig <= noetig);
  takte(r, 20);
  assert.ok(!r.vorbei);
  fliehe(r, frei.id);
  bis(r, () => r.vorbei);
  assert.deepEqual(r.welt.ergebnis, { sieger: 'alien', grund: 'geteilt' });
});

beide('Verlängerung: Der erste Fang ist der letzte, so viele Leben er auch noch hätte; loszappeln darf er sich vorher', () => {
  const r = runde(2), f = mensch(r, 0);
  kurzDavor(r);
  for (const x of r.welt.menschen) versetze(x, { ...FELD, z: FELD.z + x.id });
  takte(r, 2);
  assert.deepEqual([r.welt.uhr.phase, f.ort, f.faenge], ['verlaengerung', 'haus', 0]);
  packe(r, 0);
  r.schritt();
  assert.equal(f.ort, 'haus');
  handNach(r, IM_KARTON.x, IM_KARTON.z);
  r.schritt();
  assert.deepEqual([f.ort, f.faenge, r.vorbei], ['raus', 1, false]);
  assert.equal(ereignisse(r, 'behalten').length, 1);
});

beide('Zeit um: Wer schon im Ausgang steckt oder im Garten ist, hat noch einen Augenblick bis zum Tor, wer davor steht, nicht', () => {
  for (const [wo, rennt, sieger] of [['im Ausgang', true, 'menschen'], ['im Garten', true, 'menschen'], ['im Garten', false, 'alien'], ['davor', true, 'alien']] as const) {
    const r = runde(1), f = mensch(r, 0);
    takte(r, GANZ * TAKT - 6 - r.welt.takt);
    vorKlappe(r, 0);
    if (wo === 'im Garten') versetze(f, { ...VOR_TOR, x: VOR_TOR.x + 4 });
    if (wo === 'im Ausgang') assert.ok(laufHinein(r, f, KLAPPE.nr));
    takte(r, GANZ * TAKT - r.welt.takt);
    assert.deepEqual([r.vorbei, r.welt.uhr.rest], [wo === 'davor', 0]);
    if (wo === 'im Ausgang') { takte(r, sekunden(HINDURCH)); versetze(f, VOR_TOR); }
    if (rennt) laufe(r, 0, -1);
    bis(r, () => r.vorbei, sekunden(GARTENWERTE.nachspiel) + 2);
    if (!rennt) assert.ok(Math.abs(r.welt.zeit - GANZ - GARTENWERTE.nachspiel) < 2 * DT);
    assert.deepEqual(r.welt.ergebnis, { sieger, grund: sieger === 'alien' ? 'zeitUm' : 'entkommen' }, wo);
  }
});

beide('Zeit um: Wer noch drin ist, bleibt beim Alien, und die Mehrheit entscheidet', () => {
  for (const [zahl, fliehen, sieger] of [[2, 1, 'unentschieden'], [3, 1, 'alien'], [3, 2, 'menschen'], [5, 2, 'alien']] as const) {
    const r = runde(zahl);
    for (let id = 0; id < fliehen; id++) fliehe(r, id as MenschId);
    assert.ok(!r.vorbei);
    versetze(mensch(r, fliehen as MenschId), FELD);
    takte(r, GANZ * TAKT - r.welt.takt + 1);
    assert.deepEqual(r.welt.ergebnis, { sieger, grund: 'zeitUm' });
  }
});

beide('ein Bot übernimmt einen Gefangenen, in der Hand und im Schuhkarton: Der Weg hinaus bleibt derselbe', () => {
  const r = runde(2), f = mensch(r, 0);
  versetze(f, FELD);
  packe(r, 0);
  const griff = { ...r.welt.alien.traegt! };
  takte(r, 10);
  r.setzeBot(1, true);
  const n = bis(r, () => r.welt.alien.traegt === null);
  assert.ok(n + 10 <= sekunden(TRAGEN.hoechstens) && n + 10 >= sekunden(gruenAb(griff, TRAGEN.treffer - 1)));
  r.setzeBot(1, false);
  bis(r, () => f.amBoden);
  inKarton(r, 0);
  r.setzeBot(1, true);
  assert.deepEqual([drin(r, 0), f.faenge], [true, 1]);
  anKlappe(r, 1);
  knackeBis(r, [2], () => r.welt.durchgaenge[KLAPPE.nr]!.fortschritt > 0.3);
  // Auch wer gerade knackt, darf den Platz wechseln; seine Hand ist dann vom Schloss, niemand hängt halb am Knopf.
  r.setzeBot(2, true);
  r.setzeBot(2, false);
  r.schritt();
  assert.equal(mensch(r, 1).zustand, 'steht');
  bis(r, () => !drin(r, 0));
});

nachVertrag('niemand hängt je ohne Ausweg fest: 18 wilde Runden, jede Figur, jeder Takt', () => {
  let faenge = 0, ausgebrochen = 0, frei = 0, dreimal = 0;
  for (let nr = 0; nr < 18; nr++) {
    const zahl = ((nr % 3) + 1) as 1 | 2 | 3, r = runde(zahl, nr), zufall = zufallAus(1000 + nr), inHand = [0, 0, 0], haende = [0, 1, 2].map(() => neueKnackhand());
    // In der Hälfte der Runden steht das Haus offen, sonst käme in dem Durcheinander niemand hinaus.
    if (nr % 2) for (const d of r.welt.durchgaenge) if (!DURCHGAENGE[d.nr]!.karton) d.zustand = 'offen';
    while (!r.vorbei) {
      const w = r.welt, { fest } = kontext(r);
      for (const f of w.menschen) {
        if (f.ort !== 'haus') continue;
        const p = zufall(), los = !imKarton(f) && f.zustand !== 'zappelt' && !f.gang, ausweg = [...KARTONWEGE, STARTLOCH, LEITER].find((d) => w.durchgaenge[d.nr]!.zustand !== 'zu')!;
        if (f.knack && f.tutAn && p < 0.3) { const zug = knackzug(haende[f.id]!, knackSicht(f)!, w.zeit, GEUEBT, zufall); if (zug) r.handeln(f.sitz, { art: 'knack', nr: f.knack.nr + 1, zug }); }
        else if (p < 0.1 && imKarton(f) && !f.gang && f.zustand !== 'knackt') { versetze(f, ausweg.a); laufe(r, f.id, 0); if (!steuereHinein(r, f, ausweg.nr)) tun(r, f.id); }
        else if (p < 0.02) tun(r, f.id);
        else if (p < 0.05) zappeln(r, f.id);
        else if (p < 0.06) r.handeln(f.sitz, { art: 'laufen', x: zufall() * 2 - 1, z: zufall() * 2 - 1, springen: zufall() < 0.5 });
        else if (p < 0.0608 && los) { const d = DURCHGAENGE[Math.floor(zufall() * KARTONWEGE[0]!.nr)]!; if (w.durchgaenge[d.nr]!.zustand !== 'offen' && nr % 2) continue; versetze(f, d.a); laufe(r, f.id, 0); if (w.durchgaenge[d.nr]!.zustand !== 'offen' || !steuereHinein(r, f, d.nr)) tun(r, f.id); }
        else if (p < 0.2 && los && imGarten(f)) { versetze(f, VOR_TOR); laufe(r, f.id, -1); }
        else if (p < 0.064 && los) { versetze(f, ausweg.b); laufe(r, f.id, 0); tun(r, f.id); }
      }
      const greifbar = w.menschen.filter((f) => f.ort === 'haus' && !imKarton(f) && f.y > -0.5 && w.zeit >= f.unangreifbarBis);
      if (!w.alien.traegt && greifbar.length && zufall() < 0.004) packe(r, greifbar[Math.floor(zufall() * greifbar.length)]!.id);
      else if (w.alien.traegt && zufall() < 0.05) { handNach(r, zufall() < 0.7 ? IM_KARTON.x : zufall() * 80 - 6, IM_KARTON.z); if (zufall() < 0.7) lasse(r); }
      if (zufall() < 0.001) r.setzeBot(1, !r.sitze[1]!.bot);
      const verlaengert = w.uhr.phase === 'verlaengerung';
      r.schritt();
      for (const f of w.menschen) {
        inHand[f.id] = f.zustand === 'zappelt' ? inHand[f.id]! + 1 : 0;
        assert.ok(inHand[f.id]! <= sekunden(TRAGEN.hoechstens), `Runde ${nr}: ${f.id} hängt in der Hand`);
        // In der Verlängerung behält das Alien jeden, den es fängt, auch beim ersten Mal.
        if (f.faenge >= KARTONWERTE.leben || !verlaengert) assert.equal(f.faenge >= KARTONWERTE.leben, f.ort === 'raus');
        if (f.ort === 'haus' && f.amBoden && !f.gang && inHand[f.id] === 0) assert.ok(istFrei(f.x, f.y, f.z, fest) || istFrei(f.x, f.y + MENSCH.stufe, f.z, fest), `Runde ${nr}: ${f.id} steckt in etwas bei ${f.x} ${f.y} ${f.z}, ${f.zustand}`);
      }
    }
    faenge += ereignisse(r, 'imKarton').length;
    ausgebrochen += ereignisse(r, 'durchgang').filter((e) => DURCHGAENGE[e.durchgang]!.karton).length;
    frei += ereignisse(r, 'entkommen').length;
    dreimal += ereignisse(r, 'behalten').length;
  }
  assert.ok(faenge > 30 && ausgebrochen > 10 && frei > 2 && dreimal > 3, `prüft zu wenig: ${faenge} ${ausgebrochen} ${frei} ${dreimal}`);
});

// ---------------------------------------------------------------- Auszeichnungen

const auszeichnungen = (r: Runde): Auszeichnung[] => (r.sichtFuer(0).zusatz.wertung?.auszeichnungen ?? []) as unknown as Auszeichnung[];
const kurz = (r: Runde): [number, string][] => auszeichnungen(r).map((a) => [a.sitz, a.art]);
const abpfeifen = (r: Runde): void => { r.welt.ergebnis = { sieger: 'alien', grund: 'zeitUm' }; r.schritt(); };

beide('am Ende steht da, wer zuerst draußen war und wer danach, vorher nicht', () => {
  const r = runde(3), draussen = (): unknown => r.sichtFuer(0).zusatz.wertung?.entkommen;
  handNach(r, 60, 40);
  for (const id of [2, 0] as MenschId[]) { entkommen(kontext(r), mensch(r, id), 0); takte(r, 2); }
  assert.equal(draussen(), undefined);
  abpfeifen(r);
  assert.deepEqual(draussen(), [2, 0]);
});
beide('über die Leiter ist kein schneller Ausbruch: Die Auszeichnung gibt es nur fürs Springen', () => {
  const r = runde(2), f = mensch(r, 0 as MenschId);
  handNach(r, 60, 40);
  versetze(f, LEITER.a);
  assert.ok(laufHinein(r, f, LEITER.nr));
  takte(r, sekunden(gangDauer(LEITER)) + 1);
  assert.ok(!imKarton(f) && f.gang === null);
  abpfeifen(r);
  assert.ok(auszeichnungen(r).every((a) => a.art !== 'schnellsterAusbruch'), JSON.stringify(kurz(r)));
});
beide('Auszeichnungen erst am Ende, je Person höchstens eine, alle verschieden', () => {
  const r = runde(3), k = kontext(r);
  // Sucht die Hand woanders, ist niemand im Versteck.
  handNach(r, 60, 40);
  // Zwei waren gleich schnell aus dem Schuhkarton.
  for (const id of [0, 1] as MenschId[]) versetze(mensch(r, id), IM_KARTON);
  takte(r, 2 * TAKT);
  weg(r, WANDLOCH.nr);
  for (const id of [0, 1] as MenschId[]) { versetze(mensch(r, id), WANDLOCH.a); }
  takte(r, sekunden(gangDauer(WANDLOCH)) + 2);
  // Einer davon knackt noch eine Sekunde an der Klappe.
  anKlappe(r, 0);
  takte(r, TAKT);
  assert.deepEqual(auszeichnungen(r), []);
  abpfeifen(r);
  // Zwei Ausbrüche gleichauf: 0 bekommt den Türöffner, damit 1 nicht leer ausgeht. Niemand wurde gefangen: Das bleibt für 2.
  assert.deepEqual(kurz(r), [[1, 'tueroeffner'], [2, 'schnellsterAusbruch'], [3, 'laengsteUngefangen']]);
  const { wert, ...tuer } = auszeichnungen(r)[0]!;
  assert.deepEqual(tuer, { art: 'tueroeffner', sitz: 1, titel: TITEL.tueroeffner });
  assert.ok(Math.abs(wert - 1) < 0.11, `${wert}`);
});

beide('knappste Flucht, bestes Versteck und längste Zeit ungefangen', () => {
  const r = runde(1);
  vorKlappe(r, 0);
  assert.ok(laufHinein(r, mensch(r, 0), KLAPPE.nr));
  handNach(r, KLAPPE.a.x + 1, KLAPPE.a.z);
  takte(r, sekunden(HINDURCH));
  versetze(mensch(r, 0), VOR_TOR);
  laufe(r, 0, -1);
  bis(r, () => r.vorbei, 5);
  const flucht = auszeichnungen(r).find((a) => a.art === 'knappsteFlucht')!;
  assert.equal(flucht.sitz, 1);
  assert.ok(flucht.wert >= 1 && flucht.wert <= ALIEN.knapp);

  // Beide unter einem Tisch, aber nur über einem sucht die Hand.
  const s = rundeMitAlien(2), [hier, dort] = DINGE.filter((d) => d.art === 'bank') as [Ding, Ding];
  versetze(mensch(s, 0), { x: hier.x, y: 0, z: hier.z });
  versetze(mensch(s, 1), { x: dort.x, y: 0, z: dort.z });
  handNach(s, hier.x, hier.z);
  takte(s, 60 + sekunden(MENSCH.untertauchen));
  abpfeifen(s);
  const versteck = auszeichnungen(s).find((a) => a.art === 'bestesVersteck')!;
  assert.equal(versteck.sitz, 1);
  assert.ok(versteck.wert >= 2.9);

  const t = runde(2);
  versetze(mensch(t, 1), { x: 24.5, y: 0, z: 17.5 });
  takte(t, 20);
  inKarton(t, 0);
  takte(t, 20);
  abpfeifen(t);
  assert.deepEqual(auszeichnungen(t).filter((a) => a.art === 'laengsteUngefangen').map((a) => a.sitz), [2]);
});

beide('das Alien: ein Fang ist der schnellste, mehrere sind die meisten', () => {
  const alien = (faenge: number): string[] => {
    const r = runde(1);
    for (let i = 0; i < faenge; i++) { inKarton(r, 0); if (i + 1 < faenge) { hinaus(r, 0); takte(r, sekunden(MENSCH.unangreifbar)); } }
    abpfeifen(r);
    const seine = auszeichnungen(r).filter((a) => a.sitz === 0);
    if (seine[0]?.art === 'schnellsterFang') assert.ok(Math.abs(seine[0].wert - 2 * DT) < 1e-9);
    return seine.map((a) => a.art);
  };
  assert.deepEqual(alien(0), []);
  assert.deepEqual(alien(1), ['schnellsterFang']);
  assert.deepEqual(alien(2), ['meisteFaenge']);
});

beide('jeder Titel steht in beiden Sprachen, ohne Anrede', () => {
  for (const t of Object.values(TITEL) as { de: string; en: string }[]) {
    assert.ok(t.de && t.en && t.de !== t.en);
    assert.ok(!/\b(du|dein\w*|sie|ihr\w*|you|your)\b/i.test(`${t.de} ${t.en}`));
  }
});
