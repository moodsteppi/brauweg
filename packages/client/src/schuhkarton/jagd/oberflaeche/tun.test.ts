/**
 * Hält der Knopf, was er verspricht? Die Beschriftung kommt aus der Sicht, gedrückt wird in einer echten Runde, und was dabei
 * geschah, steht danach in ihrer Welt.
 */
import { DACHPULT, DURCHGAENGE, FEST, KAESTEN, KARTONWEGE, KASTENMASS, LEITER, PAPPE, STREICHE, umkehrbar, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { beginneGang, menschSchritt } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { KIPPPLATZ } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { FENSTERBANK, GIESSKANNE } from '@brauweg/schuhkarton-kern/jagd/fensterplatz';
import { DECKENRING, FLUGZEUGPLATZ } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { AusgangArt, DurchgangArt, DurchgangZustand, Mensch, MenschSicht, Punkt3, Sicht, Pannenart } from '@brauweg/schuhkarton-kern/jagd/typen';
import { zappeltakt } from '@brauweg/schuhkarton-kern/jagd/tun';
import { versetze } from '@brauweg/schuhkarton-kern/jagd/welt';
import { DACH, DT, PANNE, STREICH as STREICHABLAUF, TAKT, TRAGEN, WURF } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { zufallAus } from '../../klang/schicht';
import { hatKnopf, wasFehlt, wasTutTun, wirktGehalten, type TatArt } from './tun';

const neueRunde = (menschen: number, startwert: number, bot: boolean): Runde => new Runde({
  startwert, sitze: [{ rolle: 'alien', name: 'A', bot }, ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `M${i}`, bot }))],
});
const blick = (r: Runde, f: Mensch): { sicht: Sicht; ich: MenschSicht } => {
  const sicht = r.sichtFuer(f.sitz);
  return { sicht, ich: sicht.menschen.find((m) => m.id === f.id)! };
};
const tatVon = (r: Runde, f: Mensch) => { const { sicht, ich } = blick(r, f); return wasTutTun(sicht, ich); };
const sagt = (r: Runde, f: Mensch): TatArt => tatVon(r, f).art;

const STREICHTAT: readonly TatArt[] = ['auto', 'domino', 'laser', 'fernseher', 'motor', 'hahn', 'heizung'];
/** Drückt einmal und liest ab, was dabei geschehen ist, in denselben Worten wie der Knopf. */
function druecke(r: Runde, f: Mensch): TatArt {
  const drin = (): number => r.welt.durchgaenge.filter((d) => d.drin).length, vorher = { gang: f.gang, zustand: f.zustand, unten: untenDrin(f.y), drin: drin(), dach: r.welt.dach, eimer: r.welt.eimer.mal, fisch: f.taucht?.fisch ?? null };
  r.handeln(f.sitz, { art: 'tun' });
  if ((f.taucht?.fisch ?? null) !== vorher.fisch) return 'festhalten';
  if (drin() > vorher.drin) return 'ansetzen';
  if (f.gang && f.gang !== vorher.gang) return vorher.unten && !DURCHGAENGE[f.gang.nr]!.hinaus ? 'hinauf' : DURCHGAENGE[f.gang.nr]!.art as TatArt;
  if (r.welt.eimer.mal !== vorher.eimer) return 'kippen';
  if (f.zustand === 'sabotiert' && vorher.zustand !== 'sabotiert') return STREICHTAT[r.welt.streiche.at(-1)!.nr]!;
  if (r.welt.dach !== vorher.dach) return 'dach';
  if (f.zustand === vorher.zustand) return 'nichts';
  if (f.luftweg) return f.luftweg.art === 'zielt' ? 'zielen' : f.luftweg.art === 'seil' ? 'hangeln' : 'abheben';
  if (f.zustand === 'faehrt') return 'einsteigen';
  if (vorher.zustand === 'faehrt') return 'aussteigen';
  return f.zustand !== 'knackt' ? 'nichts' : f.tutAn?.art === 'pflanze' ? 'giessen' : f.tutAn?.art === 'terrarium' ? 'terrarium' : 'knacken';
}

/** Zwischen Kanne und Kante. */
const AN_DER_KANNE: Punkt3 = { x: 1.9, y: FENSTERBANK.y, z: GIESSKANNE.z };
const FREI: Punkt3 = { x: 24, y: 0, z: 20 };

/** Eine Runde ohne Computergegner. Gedrückt wird vom ersten Menschen, die anderen stehen abseits; aus dem Schuhkarton ist jeder schon heraus. */
function szene() {
  const r = neueRunde(3, 5, false);
  r.schritt();
  // Er steht jedes Mal woanders: hier in der Ecke, wo er keinem in die Quere kommt.
  Object.assign(r.welt.flitzer!, { x: 66, z: 44 });
  const { welt } = r, [f, g, h] = welt.menschen as [Mensch, Mensch, Mensch];
  versetze(f, FREI); versetze(g, { x: 26, y: 0, z: 20 }); versetze(h, { x: 27, y: 0, z: 20 });
  return {
    r, welt, f, g, h,
    vor: (art: DurchgangArt, zustand: DurchgangZustand, ende: 'a' | 'b' = 'a'): void => {
      const d = DURCHGAENGE.find((x) => x.art === art)!;
      versetze(f, d[ende]); Object.assign(welt.durchgaenge[d.nr]!, { zustand, entdeckt: true });
    },
    inDieTasche: (fuer: AusgangArt): void => { welt.werkzeuge = [{ art: WERKZEUG_FUER[fuer], farbe: 2, x: 0, y: 0, z: 0, gesehen: true, da: true }]; },
    steckt: (art: AusgangArt): void => { welt.durchgaenge[DURCHGAENGE.find((d) => d.art === art)!.nr]!.drin = true; },
    vorKasten: (zustand: 'leer' | 'zu' | 'offen'): void => {
      const k = KAESTEN[2]!;
      versetze(f, { x: k.x, y: 0, z: k.z + KASTENMASS.t / 2 + 0.4 }); welt.kaesten[2]!.zustand = zustand;
    },
    alleSchluessel: (): void => { welt.schluessel.da = welt.schluessel.noetig; },
    /** Der Flitzer steht zwischen den beiden ersten. */
    amFlitzer: (): void => { Object.assign(welt.flitzer!, { x: 25, y: 0, z: 20, winkel: 0, lage: 'steht', fahrer: null }); },
    /** Vor diesem Weg aus dem Schuhkarton, oben oder schon draußen; offen ist nur einer. */
    amKartonweg: (nr: number, offen: number, ende: 'a' | 'b' = 'a'): void => {
      for (const d of KARTONWEGE) welt.durchgaenge[d.nr]!.zustand = d.nr === offen ? 'offen' : 'zu';
      versetze(f, DURCHGAENGE[nr]![ende]);
    },
  };
}
type Szene = ReturnType<typeof szene>;

describe('Ein Druck tut, was auf dem Knopf steht', () => {
  it.each<[TatArt, string, (s: Szene) => void]>([
    ['nichts', 'mitten im Zimmer', () => undefined],
    ['knacken', 'Kästchen', (s) => s.vorKasten('zu')],
    ['nichts', 'leeres Kästchen', (s) => s.vorKasten('leer')],
    ['hinauf', 'von unten aus dem Geheimgang heraus: Das geht auch, ohne gegen die Erde zu laufen', (s) => s.vor('brett', 'offen', 'b')],
    ['nichts', 'zugenagelt', (s) => s.vor('brett', 'zu')],
    ...Object.keys(WERKZEUG_FUER).map((a): [TatArt, string, (s: Szene) => void] => ['ansetzen', `${a}, Schlüssel und Werkzeug da: erst das Werkzeug`, (s) => { s.alleSchluessel(); s.inDieTasche(a as AusgangArt); s.vor(a as AusgangArt, 'verriegelt'); }]),
    ['knacken', 'Haustür, das Werkzeug steckt schon', (s) => { s.alleSchluessel(); s.vor('klappe', 'verriegelt'); s.steckt('klappe'); }],
    ['ansetzen', 'Haustür, es fehlen noch Schlüssel', (s) => { s.inDieTasche('klappe'); s.vor('klappe', 'verriegelt'); }],
    ['knacken', 'Haustür, es fehlt noch der Schraubenzieher', (s) => { s.alleSchluessel(); s.inDieTasche('fenster'); s.vor('klappe', 'verriegelt'); }],
    ['nichts', 'Haustür, der Schraubenzieher steckt, es fehlen Schlüssel', (s) => { s.vor('klappe', 'verriegelt'); s.steckt('klappe'); }],
    ['nichts', 'Haustür, es fehlt beides', (s) => s.vor('klappe', 'verriegelt')],
    ...(['brett', 'klappe', 'fenster', 'luke', 'gitter', 'mauerloch', 'oberlicht', 'abfluss', 'grabung', 'toilette', 'bretterloch', 'rutsche', 'schiffsluke', 'kippfenster', 'eichhorn', 'maeher', 'papierboot'] as const).map((a): [TatArt, string, (s: Szene) => void] => ['nichts', `${a} steht offen: Da läuft man hinein, ein Knopf hielte nur auf`, (s) => s.vor(a, 'offen')]),
    ...KARTONWEGE.flatMap(({ nr, art }): [TatArt, string, (s: Szene) => void][] => [
      ['nichts', `${art}, Weg ${nr}: Da läuft man hinein, ein Knopf hielte nur auf`, (s) => s.amKartonweg(nr, nr)],
      ['nichts', `Weg ${nr} ist zugeklebt`, (s) => s.amKartonweg(nr, KARTONWEGE.find((d) => d.nr !== nr)!.nr)],
      ['nichts', `Weg ${nr} führt nicht wieder hinein`, (s) => s.amKartonweg(nr, nr, 'b')],
    ]),
    ['nichts', 'auch zur Leiter läuft man einfach hin', (s) => { s.amKartonweg(KARTONWEGE[0]!.nr, KARTONWEGE[0]!.nr); versetze(s.f, LEITER.a); }],
    ['nichts', 'von außen führt sie nicht hinein', (s) => versetze(s.f, LEITER.b)],
    ...(['auto', 'domino', 'laser', 'fernseher', 'motor', 'hahn', 'heizung'] as const).flatMap((tat, nr): [TatArt, string, (s: Szene) => void][] => {
      const am = (s: Szene): void => { versetze(s.f, STREICHE[nr]!); s.welt.alien.pflicht = null; s.welt.zeit = 2 * PANNE.ruhe; };
      return [
        [tat, 'eine Sabotage', am],
        ['nichts', `${tat}, aber das lief eben schon`, (s) => { am(s); const { spiel } = STREICHE[nr]!; if (spiel) s.welt.pannen.push({ spiel, seit: 0 }); else s.welt.streiche.push({ nr, stufe: 'vorbei', seit: s.welt.zeit - 9, mensch: 1 }); }],
      ];
    }),
    ['dach', 'am Pult in der Garage', (s) => versetze(s.f, { x: DACHPULT.x, y: 0, z: DACHPULT.z - 1 })],
    ['dach', 'offen, und wieder zu', (s) => { versetze(s.f, { x: DACHPULT.x, y: 0, z: DACHPULT.z - 1 }); druecke(s.r, s.f); s.welt.zeit += DACH.dauer + DACH.sperre; }],
    ['nichts', 'am Pult, aber die Klappen bewegen sich noch', (s) => { versetze(s.f, { x: DACHPULT.x, y: 0, z: DACHPULT.z - 1 }); druecke(s.r, s.f); s.welt.zeit += DACH.dauer; }],
    ['kippen', 'oben neben dem Farbeimer', (s) => versetze(s.f, KIPPPLATZ)],
    ['nichts', 'unter dem Brett', (s) => versetze(s.f, { ...KIPPPLATZ, y: 0 })],
    ['nichts', 'oben, aber der Eimer liegt schon unten', (s) => { s.welt.zeit = 50; s.welt.eimer = { lage: 'liegt', seit: 45, mal: 1 }; versetze(s.f, KIPPPLATZ); }],
    ['giessen', 'auf der Fensterbank neben der Kanne', (s) => versetze(s.f, AN_DER_KANNE)],
    ['nichts', 'unter der Fensterbank', (s) => versetze(s.f, { ...AN_DER_KANNE, x: AN_DER_KANNE.x + 1.6, y: 0 })],
    ['nichts', 'die Pflanze hat schon genug', (s) => { s.welt.pflanze.stufe = 'gewachsen'; versetze(s.f, AN_DER_KANNE); }],
    ['zielen', 'vor dem offenen Käfig an der Hakenkanone', (s) => s.vor('flieger', 'offen')],
    ['nichts', 'dort, aber das Seil hängt schon', (s) => { s.vor('flieger', 'offen'); s.welt.flieger.seil = 0; }],
    ['knacken', 'vor dem Käfig, alle Schlüssel da', (s) => { s.alleSchluessel(); s.vor('flieger', 'verriegelt'); }],
    ['hangeln', 'unter dem Ring, wenn das Seil hängt', (s) => { s.welt.flieger.seil = 0; versetze(s.f, { x: DECKENRING.x, y: 0, z: DECKENRING.z }); }],
    ['abheben', 'oben neben dem Papierflugzeug', (s) => { s.welt.flieger.seil = 0; versetze(s.f, FLUGZEUGPLATZ); }],
    ['nichts', 'oben, aber es ist eben erst eines weggeflogen', (s) => { s.welt.flieger.flugzeug = 99; versetze(s.f, FLUGZEUGPLATZ); }],
    ['einsteigen', 'neben dem Flitzer', (s) => s.amFlitzer()],
    ['nichts', 'neben dem Flitzer, aber darin sitzt schon jemand', (s) => { s.amFlitzer(); druecke(s.r, s.g); }],
    ['nichts', 'der Flitzer rollt noch', (s) => { s.amFlitzer(); s.welt.flitzer!.lage = 'rollt'; }],
    ['aussteigen', 'darin', (s) => { s.amFlitzer(); druecke(s.r, s.f); }],
    ['aussteigen', 'darin, neben einem Kästchen: Der Knopf gilt nur dem Auto', (s) => { s.amFlitzer(); druecke(s.r, s.f); s.vorKasten('zu'); s.f.fahrt = { tempo: 0 }; s.f.zustand = 'faehrt'; }],
  ])('%s %s', (soll, _wo, baue) => {
    const s = szene();
    baue(s);
    expect(sagt(s.r, s.f)).toBe(soll);
    expect(druecke(s.r, s.f)).toBe(soll);
  });
  it('vor einer Sabotage, die Pause hat, steht, wann sie wieder geht; und bei der Null geht sie', () => {
    const s = szene(), pause = (nr: number) => { versetze(s.f, STREICHE[nr]!); const t = tatVon(s.r, s.f); expect(t.art).toBe('nichts'); return t.pause; };
    // Nach dem Anpfiff ruht erst einmal alles außer den Dominosteinen.
    s.welt.alien.pflicht = null;
    for (const [nr, art] of [[0, 'auto'], [2, 'laser'], [3, 'fernseher'], [4, 'motor']] as const) expect(pause(nr)).toMatchObject({ art, lage: 'zaehlt', rest: PANNE.ruhe });
    versetze(s.f, STREICHE[1]!); expect(sagt(s.r, s.f)).toBe('domino'); expect(druecke(s.r, s.f)).toBe('domino');
    // Erst lässt er los.
    while (s.f.zustand === 'sabotiert') s.r.schritt();
    const erst = pause(1)!;
    expect(erst).toMatchObject({ art: 'domino', lage: 'zaehlt' }); expect(erst.rest).toBeGreaterThan(25);
    let vorher = erst.rest, stand = erst.stand!;
    while (tatVon(s.r, s.f).art !== 'domino') {
      const jetzt = tatVon(s.r, s.f).pause;
      if (jetzt) { expect(jetzt.rest).toBeGreaterThanOrEqual(1); expect(vorher - jetzt.rest).toBeLessThanOrEqual(1); expect(vorher).toBeGreaterThanOrEqual(jetzt.rest); expect(jetzt.stand).toBeGreaterThanOrEqual(stand - 1e-6); vorher = jetzt.rest; stand = jetzt.stand!; }
      s.welt.pannen = []; s.r.schritt();
    }
    expect(vorher).toBe(1); expect(druecke(s.r, s.f)).toBe('domino');
    versetze(s.f, FREI); expect(tatVon(s.r, s.f).pause).toBeUndefined();
  });
  it('solange das Alien beschäftigt ist, heißt es „später“; was nur einmal geht, ist danach „vorbei“', () => {
    const s = szene(), lage = (nr: number) => { versetze(s.f, STREICHE[nr]!); return tatVon(s.r, s.f).pause?.lage; };
    s.welt.zeit = 2 * PANNE.ruhe;
    s.welt.pannen = [{ spiel: 'kessel', seit: s.welt.zeit }];
    expect([0, 1, 2, 3].map(lage)).toEqual(['spaeter', undefined, 'spaeter', 'spaeter']);
    s.welt.streiche = [{ nr: 0, stufe: 'vorbei', seit: s.welt.zeit - 9, mensch: 1 }];
    expect([0, 2].map(lage)).toEqual(['vorbei', 'spaeter']);
  });
  it('unterwegs und mitten im Sprung gibt es keinen Knopf', () => {
    const s = szene();
    s.vor('klappe', 'offen'); beginneGang(s.f, 2, false); expect(hatKnopf(sagt(s.r, s.f))).toBe(false);
    s.vor('klappe', 'offen'); s.f.y = 0.9; s.f.amBoden = false; expect(sagt(s.r, s.f)).toBe('nichts');
  });
  it('mit beiden Händen an der Maschine gibt es keinen Knopf, bis sie losgeht', () => {
    const s = szene(), e = STREICHE[0]!;
    versetze(s.f, { x: e.x, y: 0, z: e.z }); s.welt.alien.pflicht = null; s.welt.zeit = 2 * PANNE.ruhe; druecke(s.r, s.f);
    expect(sagt(s.r, s.f)).toBe('unterwegs');
    for (let i = 0; i <= STREICHABLAUF.ablauf[0]!.los * TAKT; i++) s.r.schritt();
    expect([s.f.zustand, sagt(s.r, s.f)]).toEqual(['steht', 'nichts']);
  });
  it('auf der Leiter zieht man wie an einer Hecke, bis man oben ist; danach gibt es nichts mehr zu drücken', () => {
    const s = szene(), arten: string[] = [];
    versetze(s.f, LEITER.a); beginneGang(s.f, LEITER.nr, false); s.r.schritt();
    while (s.f.gang) {
      const { art } = tatVon(s.r, s.f);
      if (arten.at(-1) !== art) arten.push(art);
      if (art === 'ziehen') expect(s.f.gang.zug).not.toBeNull();
      s.r.schritt();
    }
    expect(arten).toEqual(['ziehen', 'unterwegs']);
    expect(s.f.x).toBeLessThan(LEITER.a.x - PAPPE.dicke);
  });
  it('wer schon knackt, bricht mit einem zweiten Druck nichts ab', () => {
    const s = szene();
    s.vorKasten('zu');
    druecke(s.r, s.f); s.r.schritt(); druecke(s.r, s.f);
    for (let i = 0; i < 10; i++) s.r.schritt();
    const { sicht, ich } = blick(s.r, s.f);
    expect(wasTutTun(sicht, ich)).toEqual({ art: 'knacken', stand: 0, laeuft: true }); expect(sicht.ich.knack).not.toBeNull();
  });
  it('sagt vor einem Ausgang, was noch fehlt: erst das Werkzeug, dann die Schlüssel, und nur dort; geht noch etwas, steht da der Knopf', () => {
    const s = szene(), fehlt = (): ReturnType<typeof wasFehlt> => { const { sicht, ich } = blick(s.r, s.f); return wasFehlt(sicht, ich); };
    expect(fehlt()).toBeNull();
    s.vor('klappe', 'verriegelt'); expect(fehlt()).toBe('schraubenzieher');
    s.inDieTasche('klappe'); expect(fehlt()).toBeNull();
    s.steckt('klappe'); expect(fehlt()).toBe('schluessel');
    s.alleSchluessel(); expect(fehlt()).toBeNull();
    const klappe = s.welt.durchgaenge[DURCHGAENGE.find((d) => d.art === 'klappe')!.nr]!; Object.assign(klappe, { drin: false, auf: klappe.riegel }); s.welt.werkzeuge = [];
    expect(fehlt(), 'alle Schlösser offen, es fehlt nur noch das Werkzeug').toBe('schraubenzieher');
    s.vor('fenster', 'zu'); expect(fehlt()).toBeNull();
  });
  it('beim Ansetzen zeigt der Knopf das Werkzeug und die Farbe des Ausgangs', () => {
    const s = szene(); s.inDieTasche('mauerloch'); s.vor('mauerloch', 'verriegelt'); s.welt.durchgaenge[DURCHGAENGE.find((d) => d.art === 'mauerloch')!.nr]!.farbe = 2;
    expect(tatVon(s.r, s.f)).toEqual({ art: 'ansetzen', stand: null, laeuft: false, werkzeug: 'spitzhacke', farbe: 2 });
  });
});

/** So weit kann die Sicht danebenliegen: Sie rundet die Figur auf Millimeter. */
const RUNDUNG = [0, -0.002, 0.002];

/**
 * Eine Prüfung je Runde, und alle paar Takte kommt der Prozess zu Wort: Vitest wartet höchstens 60 Sekunden auf eine Meldung.
 * Am Stück rechneten die vier Runden in der CI 139 Sekunden (31.12.2026), über diese Frist und über die der Prüfung.
 */
const RUNDEN = [[1, 301], [2, 302], [3, 303], [3, 304]] as const;
const durchatmen = (): Promise<void> => new Promise((weiter) => { setTimeout(weiter, 0); });

describe('ganze Runden: Beschriftung und Wirkung stimmen immer überein', () => {
  const gesehen = new Map<string, number>();
  let gerundet = 0, versuche = 0, gespielt = 0;

  it.each(RUNDEN)('%i Menschen, Startwert %i', async (menschen, startwert) => {
    const r = neueRunde(menschen, startwert, true), zufall = zufallAus(startwert);
    for (r.schritt(); !r.vorbei; r.schritt()) {
      if (r.welt.takt % 200 === 0) await durchatmen();
      const f = r.welt.menschen[Math.floor(zufall() * menschen)]!;
      if (zufall() > 0.06 || f.ort !== 'haus') continue;
      // Der Computergegner lässt für diesen einen Druck los und spielt danach weiter.
      r.setzeBot(f.sitz, false);
      const { sicht, ich } = blick(r, f), tat = wasTutTun(sicht, ich), getan = druecke(r, f), wo = `Startwert ${startwert}, Takt ${r.welt.takt}, Mensch ${f.id}`;
      versuche++;
      gesehen.set(tat.art, (gesehen.get(tat.art) ?? 0) + 1);
      if (tat.art === 'zappeln' || tat.art === 'unterwegs' || tat.art === 'klebt') {
        // Hier ist der Knopf zum Zappeln da oder gar nicht: „tun“ darf nichts bewirken, Zappeln genau dann, wenn er es anbietet und der Druck sitzt.
        expect(getan, wo).toBe('nichts');
        const { traegt } = r.welt.alien, vorher = f.zappeln, zeit = r.welt.zeit, ging = r.handeln(f.sitz, { art: 'zappeln', um: zeit });
        if (tat.art !== 'zappeln') expect(ging, wo).toBe(false);
        else {
          expect(tat.stand, wo).toBeCloseTo(vorher, 2);
          expect(Math.round((f.zappeln - vorher) * TRAGEN.treffer), wo).toBe(ging && zappeltakt(traegt!, zeit).druck === 'sitzt' ? 1 : 0);
        }
      } else if (tat.art === 'aufstehen') {
        // Geschleudert: Der Druck zählt, solange noch etwas zu sparen ist und er nicht auf den letzten eines anderen fällt.
        expect(getan, wo).toBe('nichts');
        const { rest, um } = f.aufrappeln!, { liegt } = f, zeit = r.welt.zeit, zaehlt = rest > 1e-6 && zeit - um > WURF.aufrappeln.abstand;
        expect(r.handeln(f.sitz, { art: 'zappeln', um: zeit }), wo).toBe(zaehlt);
        expect(f.liegt < liegt, wo).toBe(zaehlt);
      } else if (tat.art === 'ziehen' || tat.art === 'schiessen' || tat.art === 'seiltakt' || tat.art === 'umkehren' || tat.art === 'winden') {
        // An der Hecke, im Wasser, auf der Leiter, im Lasernetz, an der Kanone, am Seil und in den beiden Rohren hinauf reist der Druck mit der Eingabe zum Laufen; „tun“ schickt der Knopf dort nie.
        expect(getan, wo).toBe('nichts');
        expect(f.klettert ?? f.schwimmt ?? f.netz ?? f.luftweg ?? f.gang?.zug ?? ((f.gang && umkehrbar(f.gang.nr)) || null), wo).toBeTruthy();
      } else if (wirktGehalten(tat.art)) {
        // Im Aquarium wirkt der Knopf, solange er unten ist, und auch das reist mit der Eingabe. Gehalten geht es nie tiefer als losgelassen, am Fisch wie ohne.
        expect(getan, wo).toBe('nichts');
        expect(f.taucht?.fisch != null, wo).toBe(tat.art === 'abstossen');
        const nach = (springen: boolean): number => menschSchritt(f, { x: 0, z: 0, springen }, DT, FEST).figur.y;
        expect(f.taucht, wo).toBeTruthy();
        expect(nach(true), wo).toBeGreaterThanOrEqual(nach(false));
      } else if (tat.laeuft) expect(['nichts', tat.art], wo).toContain(getan);
      else if (tat.art !== getan) {
        const daneben = RUNDUNG.some((x) => RUNDUNG.some((z) => wasTutTun(sicht, { ...ich, x: ich.x + x, z: ich.z + z }).art === getan));
        expect(daneben, `${wo}: Der Knopf sagt „${tat.art}“, geschehen ist „${getan}“`).toBe(true);
        gerundet++;
      }
      r.setzeBot(f.sitz, true);
    }
    gespielt++;
  }, 120_000);

  it('über alle Runden kommen genug verschiedene Knöpfe vor, und kaum einer hängt an der Rundung', () => {
    expect(gespielt, 'zählt nur, wenn alle Runden vorher durchgelaufen sind').toBe(RUNDEN.length);
    expect(gesehen.size, `nur ${[...gesehen.keys()].join(', ')} kamen vor`).toBeGreaterThanOrEqual(6);
    expect(gerundet, `${gerundet} von ${versuche} hingen an der Rundung`).toBeLessThanOrEqual(versuche / 100);
  });
});
