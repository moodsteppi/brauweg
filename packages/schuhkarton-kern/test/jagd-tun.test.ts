/** Sagt wirkungVonTun() vorher, was ein Druck auf den großen Knopf bewirkt? Gedrückt wird über handeln(), abgelesen an der Welt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DACHPULT, DURCHGAENGE, FLIEGERWEG, KAESTEN, KASTENMASS, STEIGWEG, STREICHE, TERRARIUMPLATZ, TIEFE } from '../src/jagd/arena.js';
import { wirdGefuehrt } from '../src/jagd/bewegung.js';
import { KIPPPLATZ } from '../src/jagd/eimerplatz.js';
import { GIESSKANNE } from '../src/jagd/fensterplatz.js';
import { lageVon } from '../src/jagd/fliegerlage.js';
import { DECKENRING, FLUGZEUGPLATZ } from '../src/jagd/fliegerplatz.js';
import type { Runde } from '../src/jagd/runde.js';
import { dachFrei, OHNE_KNOPF, streicheAus, wirkungVonTun, type TunWirkung } from '../src/jagd/tun.js';
import type { DurchgangZustand, KastenZustand, Mensch, Punkt3, Welt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DACH, DURCHGANG, KASTEN, PANNE, TUNNELWERTE, WEG, zahlenFuer } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { IM_KARTON, ausgang, gemeldet, ruesteAus, runde } from './jagd-hilfe.js';

const vorhersage = (r: Runde, f: Mensch, { welt }: { welt: Welt } = r): TunWirkung | null => wirkungVonTun({
  figur: f, kaesten: welt.kaesten, durchgaenge: welt.durchgaenge, schluessel: welt.schluessel, werkzeuge: welt.werkzeuge, streiche: streicheAus(r.sichtFuer(f.sitz)), dach: dachFrei(welt.dach, welt.zeit), eimer: welt.eimer.lage === 'steht', durstig: welt.pflanze.stufe === 'trocken', terrarium: { bereit: r.sichtFuer(f.sitz).terrarium.bereit, besetzt: r.welt.menschen.some((m) => m !== f && m.tutAn?.art === 'terrarium') }, flitzer: welt.flitzer, kreatur: welt.kreatur, flieger: lageVon(welt.flieger, welt.zeit),
});

/** Drückt einmal und liest ab, was dabei geschehen ist. */
function druecke(r: Runde, f: Mensch): TunWirkung | null {
  const ab = r.letztesEreignis, ging = r.handeln(f.sitz, { art: 'tun' });
  const streich = gemeldet(r, 'streich').find((e) => e.nr > ab), angesetzt = gemeldet(r, 'angesetzt').find((e) => e.nr > ab);
  const klappt = gemeldet(r, 'dach').some((e) => e.nr > ab), gekippt = gemeldet(r, 'eimerKippt').some((e) => e.nr > ab), auto = [...gemeldet(r, 'einsteigen'), ...gemeldet(r, 'aussteigen')].find((e) => e.nr > ab);
  const wirkung: TunWirkung | null = f.luftweg ? { art: ({ zielt: 'zielen', seil: 'hangeln', flug: 'abheben' } as const)[f.luftweg.art] } : klappt ? { art: 'dach' } : gekippt ? { art: 'kippen' } : auto ? { art: auto.art } : streich ? { art: 'streich', nr: streich.stelle } : angesetzt ? { art: 'ansetzen', nr: angesetzt.durchgang } : f.gang ? { art: 'hindurch', nr: f.gang.nr, rueck: f.gang.rueck }
    : !f.tutAn ? null : f.tutAn.art === 'pflanze' ? { art: 'giessen' } : f.tutAn.art === 'terrarium' ? { art: 'terrarium' } : { art: f.tutAn.art === 'kasten' ? 'kasten' : 'knacken', nr: f.tutAn.nr };
  assert.equal(ging, wirkung !== null, `handeln() liefert ${ging}, geschehen ist ${JSON.stringify(wirkung)}`);
  return wirkung;
}

// ---------------------------------------------------------------- Jede Möglichkeit einzeln

/** Weit weg von allem, womit man etwas tun kann. */
const FREI = { x: 45.5, y: 0, z: 14 };
/** Gerade noch nah genug am ersten Kästchen. */
const AM_KASTEN = { ...KAESTEN[0]!, z: KAESTEN[0]!.z + KASTENMASS.t / 2 + KASTEN.reichweite - 0.01 };
interface Szene { r: Runde; f: Mensch; stelle(ort: Punkt3): void; zustand(nr: number, z: DurchgangZustand): void; kasten(nr: number, z: KastenZustand): void; schluessel(da: number): void; werkzeug(): void; stand(nr: number, was: { drin?: boolean; auf?: number }): void; /** Eben hat jemand den Knopf für das Dach gedrückt. */ dach(): void; /** Das Seil hängt. */ seil(): void }
function szene(): Szene {
  const r = runde(2);
  // Bis auch die Streiche bereit sind; das ist kurz vor der ersten Panne.
  while (!streicheAus(r.sichtFuer(1)).every((s) => s.bereit)) { assert.ok(r.welt.zeit < WEG.vorsprungHoechstens + PANNE.erste.von); r.schritt(); }
  const { welt } = r, f = welt.menschen[0]!, g = welt.menschen[1]!;
  versetze(g, { x: 45.5, y: 0, z: 16 });
  return {
    r, f,
    stelle: (ort) => versetze(f, ort),
    zustand: (nr, z) => { welt.durchgaenge[nr]!.zustand = z; },
    kasten: (nr, z) => { welt.kaesten[nr]!.zustand = z; },
    schluessel: (da) => { welt.schluessel.da = da; },
    werkzeug: () => { const { da } = welt.schluessel; ruesteAus(r); welt.schluessel.da = da; for (const d of welt.durchgaenge) d.drin = false; },
    stand: (nr, was) => { Object.assign(welt.durchgaenge[nr]!, was); },
    seil: () => { welt.flieger.seil = 0; },
    dach: () => { welt.dach = { auf: true, seit: welt.zeit }; },
  };
}
const AN_DER_KANNE = { x: GIESSKANNE.x + GIESSKANNE.b / 2 + 0.5, y: GIESSKANNE.unten, z: GIESSKANNE.z };
const FAELLE: [string, (s: Szene & { r: Runde }) => void, TunWirkung | null][] = [
  ['weit weg von allem', (s) => s.stelle(FREI), null],
  ['mitten im Schuhkarton', (s) => s.stelle(IM_KARTON), null],
  ...DURCHGAENGE.flatMap((d): typeof FAELLE => [
    [`vor ${d.art} ${d.nr}, offen`, (s) => { s.stelle(d.a); s.zustand(d.nr, 'offen'); }, (d.karton && d.art !== 'leiter') || OHNE_KNOPF.has(d.art) ? null : d === FLIEGERWEG ? { art: 'zielen' } : { art: 'hindurch', nr: d.nr, rueck: false }],
    [`vor ${d.art} ${d.nr}, vernagelt`, (s) => { s.stelle(d.a); s.zustand(d.nr, 'zu'); s.schluessel(99); }, null],
    ...(d.hinaus
      ? [
        [`vor ${d.art}, verriegelt, alle Schlüssel und sein Werkzeug da`, (s: Szene) => { s.stelle(d.a); s.zustand(d.nr, 'verriegelt'); s.schluessel(99); s.werkzeug(); }, { art: 'ansetzen', nr: d.nr }] as (typeof FAELLE)[number],
        [`vor ${d.art}, verriegelt, sein Werkzeug da, aber kein Schlüssel`, (s: Szene) => { s.stelle(d.a); s.zustand(d.nr, 'verriegelt'); s.schluessel(0); s.werkzeug(); }, { art: 'ansetzen', nr: d.nr }] as (typeof FAELLE)[number],
        [`vor ${d.art}, verriegelt, alle Schlüssel, aber kein Werkzeug`, (s: Szene) => { s.stelle(d.a); s.zustand(d.nr, 'verriegelt'); s.schluessel(99); }, { art: 'knacken', nr: d.nr }] as (typeof FAELLE)[number],
        [`vor ${d.art}, das Werkzeug steckt, alle Schlüssel da`, (s: Szene) => { s.stelle(d.a); s.zustand(d.nr, 'verriegelt'); s.schluessel(99); s.werkzeug(); s.stand(d.nr, { drin: true }); }, { art: 'knacken', nr: d.nr }] as (typeof FAELLE)[number],
        [`vor ${d.art}, das Werkzeug steckt, Schlüssel fehlen`, (s: Szene) => { s.stelle(d.a); s.zustand(d.nr, 'verriegelt'); s.schluessel(0); s.werkzeug(); s.stand(d.nr, { drin: true }); }, null] as (typeof FAELLE)[number],
        [`vor ${d.art}, die Schlösser sind auf, das Werkzeug fehlt`, (s: Szene) => { s.stelle(d.a); s.zustand(d.nr, 'verriegelt'); s.schluessel(99); s.stand(d.nr, { auf: 9 }); }, null] as (typeof FAELLE)[number],
        [`vor ${d.art}, verriegelt, einer fehlt noch`, (s: Szene) => { s.stelle(d.a); s.zustand(d.nr, 'verriegelt'); s.schluessel(zahlenFuer(2).schluessel - 1); }, null] as (typeof FAELLE)[number],
      ]
      : d.karton
      ? [
        // Hinein geht es nie, und vom Boden darunter kommt man nicht hin.
        [`von außen an ${d.art} ${d.nr}, offen`, (s: Szene) => { s.stelle(d.b); s.zustand(d.nr, 'offen'); }, null] as (typeof FAELLE)[number],
        [`mitten im Schuhkarton, während ${d.art} ${d.nr} offen ist`, (s: Szene) => { s.stelle(IM_KARTON); s.zustand(d.nr, 'offen'); }, null] as (typeof FAELLE)[number],
      ]
      // Wer oben aus dem Rohr steigt, steht schon hinter dem Farbeimer.
      : [[`hinter ${d.art} ${d.nr}, offen`, (s: Szene) => { s.stelle(d.b); s.zustand(d.nr, 'offen'); }, d.art === 'farbrohr' ? { art: 'kippen' } : OHNE_KNOPF.has(d.art) || d.art === 'rutsche' ? null : { art: 'hindurch', nr: d.nr, rueck: true }] as (typeof FAELLE)[number]]),
  ]),
  ['am Seil, das ein anderer hinaufgeschossen hat', (s) => { s.stelle({ ...DECKENRING, y: 0 }); s.seil(); }, { art: 'hangeln' }],
  ['unter dem Ring, das Seil hängt noch nicht', (s) => s.stelle({ ...DECKENRING, y: 0 }), null],
  ['am Papierflugzeug', (s) => { s.stelle(FLUGZEUGPLATZ); s.seil(); }, { art: 'abheben' }],
  ['am Käfig, aber geschossen hat schon jemand', (s) => { s.stelle(FLIEGERWEG.a); s.zustand(FLIEGERWEG.nr, 'offen'); s.seil(); }, null],
  ['am Kästchen, noch zu', (s) => { s.stelle(AM_KASTEN); s.kasten(0, 'zu'); }, { art: 'kasten', nr: 0 }],
  ['auf dem Kästchen', (s) => { s.stelle({ ...KAESTEN[0]!, y: KAESTEN[0]!.y + KASTENMASS.h }); s.kasten(0, 'zu'); }, { art: 'kasten', nr: 0 }],
  ...(['offen', 'leer'] as const).map((z): (typeof FAELLE)[number] => [`am Kästchen, ${z}`, (s) => { s.stelle(AM_KASTEN); s.kasten(0, z); }, null]),
  ['knapp außer Reichweite des Kästchens', (s) => { s.stelle({ ...AM_KASTEN, z: AM_KASTEN.z + 0.02 }); s.kasten(0, 'zu'); }, null],
  ['knapp in Reichweite', (s) => { const { a } = DURCHGAENGE[1]!; s.stelle({ ...a, z: a.z + DURCHGANG.reichweite - 0.01 }); }, { art: 'hindurch', nr: 1, rueck: false }],
  ['knapp außer Reichweite', (s) => { const { a } = DURCHGAENGE[1]!; s.stelle({ ...a, z: a.z + DURCHGANG.loch.reichweite + 0.01 }); }, null],
  ['im Tunnel fast schon am Loch vorbei', (s) => { const { b } = DURCHGAENGE[1]!; s.stelle({ ...b, z: b.z + TUNNELWERTE.reichweite - 0.01 }); }, { art: 'hindurch', nr: 1, rueck: true }],
  ['im Tunnel zwischen zwei Löchern', (s) => s.stelle({ ...DURCHGAENGE[1]!.b, z: DURCHGAENGE[1]!.b.z + TUNNELWERTE.reichweite + 0.01 }), null],
  ['im Tunnel unter einem Kästchen', (s) => { s.stelle({ x: KAESTEN[0]!.x, y: -TIEFE, z: KAESTEN[0]!.z }); s.kasten(0, 'zu'); }, null],
  ['im Sprung über dem Brett', (s) => { s.stelle(DURCHGAENGE[1]!.a); Object.assign(s.f, { amBoden: false, zustand: 'springt' }); }, null],
  ...STREICHE.map(({ nr, x, y, z }): (typeof FAELLE)[number] => [`an der Stelle für Streich ${nr}`, (s) => s.stelle({ x, y, z }), { art: 'streich', nr }]),
  ['am Pult für das Dach', (s) => s.stelle({ x: DACHPULT.x, y: 0, z: DACHPULT.z - DACH.reichweite + 0.01 }), { art: 'dach' }],
  ['einen Schritt vom Pult weg', (s) => s.stelle({ x: DACHPULT.x, y: 0, z: DACHPULT.z - DACH.reichweite - 0.01 }), null],
  ['hinter dem Farbeimer', (s) => s.stelle(KIPPPLATZ), { art: 'kippen' }],
  ['hinter dem Farbeimer, aber der nächste hängt noch an der Winde', (s) => { s.stelle(KIPPPLATZ); s.r.welt.eimer = { lage: 'winde', seit: s.r.welt.zeit - 30, mal: 1 }; }, null],
  ['am Pult, während die Klappen noch gehen', (s) => { s.stelle({ x: DACHPULT.x, y: 0, z: DACHPULT.z - 1 }); s.dach(); }, null],
  ['auf der Fensterbank an der Gießkanne', (s) => s.stelle(AN_DER_KANNE), { art: 'giessen' }],
  ['an der Gießkanne, wenn die Pflanze schon gewachsen ist', (s) => { s.stelle(AN_DER_KANNE); s.r.welt.pflanze.stufe = 'gewachsen'; }, null],
  ['auf dem Boden unter der Gießkanne', (s) => s.stelle({ ...AN_DER_KANNE, y: 0 }), null],
  ['vor dem Terrarium', (s) => s.stelle(TERRARIUMPLATZ), { art: 'terrarium' }],
  ['auf dem Boden vor dem Terrarium', (s) => s.stelle({ ...TERRARIUMPLATZ, y: 0, z: TERRARIUMPLATZ.z + 1.65 }), null],
  ['vor dem Terrarium, solange die Kreatur draußen ist', (s) => { s.stelle(TERRARIUMPLATZ); s.r.welt.kreatur.lage = 'frei'; }, null],
  ['vor dem Terrarium, an dem schon jemand sitzt', (s) => { s.stelle(TERRARIUMPLATZ); const g = s.r.welt.menschen[1]!; versetze(g, TERRARIUMPLATZ); s.r.handeln(g.sitz, { art: 'tun' }); s.r.schritt(); }, null],
  ['unten vor der Kommode, das Fenster ist oben', (s) => { s.stelle({ x: 66, y: 0, z: 26 }); s.zustand(ausgang('fenster'), 'verriegelt'); s.schluessel(99); }, null],
];
for (const [name, baue, soll] of FAELLE) test(`Tun ${name}: ${soll ? soll.art : 'nichts'}`, () => {
  const s = szene();
  baue(s);
  assert.deepEqual(vorhersage(s.r, s.f), soll, 'vorhergesagt');
  assert.deepEqual(druecke(s.r, s.f), soll, 'geschehen');
});

// ---------------------------------------------------------------- Ganze Runden

test('Ganze Runden: Vorhersage und Wirkung stimmen immer überein', (t) => {
  // In den Flitzer steigt nur selten einer: Kommt ein Zufallszug dazu, braucht es vielleicht andere Startwerte, damit alle sieben Arten vorkommen.
  const gesehen = new Map<string, number>();
  for (const menschen of [1, 2, 3] as const) for (const startwert of [205, 206]) {
    const r = runde(menschen, startwert, true), zufall = zufallAus(startwert * 31 + menschen);
    for (r.schritt(); !r.vorbei; r.schritt()) {
      // Unterwegs nimmt runde.ts keinen Druck an, und die Anzeige bietet dann auch keinen Knopf an.
      const frei = r.welt.menschen.filter((f) => f.ort === 'haus' && !wirdGefuehrt(f) && !f.gang && !f.schlupf && !f.luftweg && f.liegt <= 0).map((f) => ({ f, sagt: vorhersage(r, f) }));
      // An einem Ausgang steht ein Bot nur einen Takt lang und nur ein, zwei Mal je Runde: Das zählt immer. Am Kästchen nur selten,
      // denn der Druck bricht ab, was er dort gerade tut: Sonst käme er nie zu einem Schlüssel.
      const selten = frei.find(({ sagt }) => sagt?.art === 'ansetzen' || sagt?.art === 'knacken'), wahl = selten ?? frei[Math.floor(zufall() * frei.length)];
      if (!wahl || (!selten && zufall() > (wahl.sagt?.art === 'kasten' || wahl.sagt?.art === 'terrarium' ? 0.01 : wahl.sagt ? 0.5 : 0.05))) continue;
      const { f, sagt } = wahl;
      // Der Bot lässt für diesen einen Druck los und spielt danach weiter.
      r.setzeBot(f.sitz, false);
      assert.deepEqual(druecke(r, f), sagt, `${menschen} Menschen, Startwert ${startwert}, Takt ${r.welt.takt}, Mensch ${f.id} bei ${f.x} ${f.y} ${f.z}`);
      r.setzeBot(f.sitz, true);
      const art = sagt?.art ?? 'nichts';
      gesehen.set(art, (gesehen.get(art) ?? 0) + 1);
    }
  }
  t.diagnostic(JSON.stringify(Object.fromEntries(gesehen)));
  // Am Flitzer kommt ein Bot nur zufällig vorbei (er fährt ihn nicht), die Pflanze gießt nicht jede Runde einer, und zur Hakenkanone
  // und ans Terrarium will kaum einer: Das alles prüfen die Lagen oben. Ohne diese sechs aber wäre keine Runde gespielt worden.
  for (const art of ['nichts', 'hindurch', 'streich', 'kasten', 'ansetzen', 'knacken']) assert.ok(gesehen.has(art), `nur ${[...gesehen.keys()].join(', ')} kamen vor`);
});
