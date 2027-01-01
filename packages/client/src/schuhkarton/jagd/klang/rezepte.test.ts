/**
 * Die Klänge der Fangjagd als Zahlen: saubere Rezepte, richtige Lautheit, Spitze unter dem Begrenzer, und nichts
 * außer der Hand steigt lange an. Wie es wirklich klingt, sagt kein Test; anhören geht mit probe.ts.
 */
import { DINGE, DURCHGAENGE, LEITER, springtAb, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { KRACHMACHER } from '@brauweg/schuhkarton-kern/jagd/krach';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { EREIGNIS_FUER, istVerborgen } from '@brauweg/schuhkarton-kern/jagd/sicht';
import type { DingArt, KartonwegArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, DACH, DINGWERTE, DURCHGANG, SCHLAG, SPIELE, STREICH, WEG } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';
import { instrumentRezept } from '../../klang/musik';
import { handy, lautheit, wahreSpitze } from '../../klang/messen';
import { STIMMEN_MUSIK } from '../../klang/pult';
import { dbFaktor, gleichzeitig, laenge, zufallAus, type Bahn, type Rezept } from '../../klang/schicht';
import { glasklaenge } from '../modelle/glaslage';
import { MARKEN } from '../modelle/sabotage/ablauf';
import { VORFAELLE } from './beispiele';
import { BILDNAMEN } from './bildklaenge';
import { WILDNAMEN } from './wildklaenge';
import { WURMLOCHNAMEN } from './wurmlochklaenge';
import { FILTERNAMEN } from './filterklaenge';
import { WURMNAMEN } from './wurmklaenge';
import { GARTENNAMEN } from './gartenklaenge';
import { KLANG_DB, MUSIK_DB, SPITZE_HOECHSTENS, ZIEL } from './aussteuerung';
import { noten } from './krachklang';
import { JAGD_AB, MUSIKSTUFEN, RUHE_NACH, RUHE_UNTER, Stufenwahl, takt, TAKTE, TEMPO } from './musik';
import { rechne } from './rechnen';
import { ANLAUF_S, KLAENGE, KLANGNAMEN, STUFEN, WICHTIG_ANLAUF, type Klangname } from './rezepte';
import { UNTERGRUENDE } from './schritte';
import { antwortAuf, ebenSabotiert, EREIGNISARTEN, klaengeZu } from './zuordnung';

const SAATEN = Array.from({ length: 25 }, (_, i) => i + 1);
const stimmenVon = (r: Rezept): number => gleichzeitig(r.map((s) => ({ von: s.ab, bis: s.ab + s.dauer })));

function fehlerIn(r: Rezept): string[] {
  const f: string[] = r.length ? [] : ['leer'];
  r.forEach((s, nr) => {
    const melde = (was: string): void => { f.push(`Schicht ${nr}: ${was}`); };
    const bahn = (name: string, b: Bahn): void => b.forEach(([t, w], i) => {
      if (!Number.isFinite(t) || !Number.isFinite(w)) melde(`${name} keine Zahl`);
      if (i > 0 && t < b[i - 1]![0]) melde(`${name} läuft rückwärts bei ${t}`);
      if (t > s.dauer * 1.06 + 1e-9) melde(`${name} länger als die Schicht`);
    });
    if (!(s.dauer > 0) || !(s.ab >= 0)) melde('Zeit');
    bahn('Hülle', s.huelle);
    const [anfang, ende] = [s.huelle[0]!, s.huelle.at(-1)!];
    // Beginnt oder endet eine Hülle nicht bei 0, knackt es.
    if (anfang[0] !== 0 || anfang[1] !== 0) melde('Hülle beginnt nicht bei 0');
    if (ende[1] !== 0 || Math.abs(ende[0] - s.dauer) > 1e-6) melde('Hülle endet nicht bei 0 am Schluss');
    if (s.huelle.some(([, w]) => w > 1)) melde('Hülle über 1');
    if (s.quelle !== 'rauschen' && !s.hoehe) melde('Ton ohne Höhe');
    if (s.hoehe) bahn('Höhe', s.hoehe);
    if (s.filter) bahn('Filter', s.filter.bahn);
    if (s.hoehe?.some(([, hz]) => hz <= 20)) melde('Höhe unter 20 Hz');
    if (s.filter?.bahn.some(([, hz]) => hz <= 20 || hz >= 20000)) melde('Filter außerhalb des Hörbaren');
  });
  return f;
}

/** Mittlere Lautheit und höchste Spitze über drei Streuungen, wie probe.ts. Zwei gleiche Kanäle wie am Ausgang. */
function miss(name: Klangname): { lautheit: number; spitze: number; handy: number } {
  const k = [1, 2, 3].map((saat) => rechne(KLAENGE[name].baue(zufallAus(saat)), dbFaktor(KLANG_DB[name]!), saat));
  const mittel = (f: (x: Float32Array) => number): number => k.reduce((s, x) => s + f(x), 0) / k.length;
  return { lautheit: mittel((x) => lautheit([x, x])), spitze: Math.max(...k.map((x) => wahreSpitze([x]))), handy: mittel((x) => { const h = handy(x); return lautheit([h, h]); }) };
}

describe('Rezepte', () => {
  it.each(KLANGNAMEN)('%s: sauber bei jeder Streuung', (name) => {
    for (const saat of SAATEN) {
      const r = KLAENGE[name].baue(zufallAus(saat));
      expect(fehlerIn(r)).toEqual([]);
      expect(stimmenVon(r)).toBeLessThanOrEqual(4);
      // Nur das Dach brummt länger: so lange, wie seine Klappen fahren.
      expect(laenge(r)).toBeLessThanOrEqual(name === 'dach_faehrt' ? DACH.dauer + 0.4 : 4);
    }
  });

  it.each(KLANGNAMEN)('%s: trifft Lautheit und Spitze, auch am Handy', (name) => {
    const m = miss(name);
    const ziel = ZIEL[KLAENGE[name].stufe];
    // 1,5 dB Luft: Hier fehlen der Hall des Kartons und der genaue Zufall des Browsers.
    expect(Math.abs(m.lautheit - ziel), `${m.lautheit.toFixed(1)} statt ${ziel} LUFS`).toBeLessThan(1.5);
    expect(m.spitze).toBeLessThan(SPITZE_HOECHSTENS + 1);
    expect(m.lautheit - m.handy).toBeLessThan(6);
  });

  it('die Stufen halten Abstand', () => {
    for (let i = 1; i < STUFEN.length; i += 1) expect(ZIEL[STUFEN[i]!] - ZIEL[STUFEN[i - 1]!]).toBeGreaterThanOrEqual(5);
  });

  it('Dauerklänge reihen sich ohne Lücke aneinander', () => {
    for (const n of ['nesteln', 'zappeln', 'netz_summt', 'wasser_blubbert', 'kessel_pfeift', 'fernseher_laeuft', 'motor_laeuft', 'flitzer_faehrt', 'flug_wind'] as const) {
      expect(KLAENGE[n].pause - laenge(KLAENGE[n].baue(zufallAus(1))), n).toBeLessThan(0.15);
    }
  });
});

describe('Anlauf der Hand', () => {
  it('dauert genau so lange wie der Griff und steigt ohne Pause', () => {
    expect(ANLAUF_S).toBe(ALIEN.anlauf);
    for (const d of [undefined, ALIEN.anlauf, 0.45, ALIEN.anlaufKlettern]) {
      const r = KLAENGE.griff_anlauf.baue(zufallAus(1), d);
      expect(laenge(r)).toBeCloseTo(d ?? ANLAUF_S, 6);
      expect(fehlerIn(r)).toEqual([]);
      for (const s of r) for (const b of [s.hoehe, s.filter?.bahn]) if (b) expect(b.at(-1)![1]).toBeGreaterThan(b[0]![1] * 2);
    }
  });

  it('ist nach 10 ms da: Wer erst am Ende gewarnt wird, weicht nicht mehr aus', () => {
    for (const d of [ALIEN.anlauf, ALIEN.anlaufKlettern]) {
      const k = rechne(KLAENGE.griff_anlauf.baue(zufallAus(1), d), 1);
      const hoechst = (von: number, bis: number): number => Math.max(...k.slice(Math.round(von * 48000), Math.round(bis * 48000)).map(Math.abs));
      expect(hoechst(0.01, 0.04), `${d} s`).toBeGreaterThan(hoechst(d - 0.1, d) * 0.6);
    }
  });

  it('übertönt schon in seinen ersten 100 ms jeden anderen Klang, auch am Handy', () => {
    const anfang = (n: Klangname): number => { const k = handy(rechne(KLAENGE[n].baue(zufallAus(1)), dbFaktor(KLANG_DB[n]!))).slice(0, 4800); return 10 * Math.log10(k.reduce((s, w) => s + w * w, 0) / k.length + 1e-12); };
    const hand = anfang('griff_anlauf');
    for (const n of KLANGNAMEN) if (n !== 'griff_anlauf') expect(hand - anfang(n), n).toBeGreaterThan(3);
  });

  it('ist lauter und wichtiger als alles andere', () => {
    for (const n of KLANGNAMEN) if (n !== 'griff_anlauf') expect(KLAENGE[n].wichtig, n).toBeLessThan(WICHTIG_ANLAUF);
    expect(KLAENGE.griff_anlauf.stufe).toBe('vorn');
  });

  it('nichts anderes steigt so lang wie er, seit er nur noch 0,2 s hat', () => {
    for (const n of KLANGNAMEN) {
      if (n === 'griff_anlauf') continue;
      for (const s of KLAENGE[n].baue(zufallAus(1))) {
        if (!s.hoehe || s.dauer < ALIEN.anlauf * 0.75) continue;
        expect(s.hoehe.at(-1)![1] / s.hoehe[0]![1], n).toBeLessThan(1.7);
      }
    }
  });
});

/** Alles, was ein Gerät von einem Vorfall hören kann: Vorfall und Seite. */
const FAELLE = VORFAELLE.flatMap((e) => (['mensch', 'alien'] as const).map((rolle) => ({ e, u: { rolle }, name: [e.art, e.art === 'ende' && (e.ergebnis?.sieger ?? 'niemand')].filter(Boolean).join(' ') })));

describe('Zuordnung', () => {
  it('kennt genau die Ereignisse des Kerns', () => {
    expect([...EREIGNISARTEN].sort()).toEqual(Object.keys(EREIGNIS_FUER).sort());
  });

  it('jeder Vorfall klingt oder steht mit Grund als bewusst stumm da', () => {
    const stumm = new Set<string>();
    for (const { e, u, name } of FAELLE) {
      const a = antwortAuf(e, u);
      if (typeof a === 'object' && 'stumm' in a) { stumm.add(name); expect(a.stumm.length, name).toBeGreaterThan(20); expect(klaengeZu(e, u)).toEqual([]); }
      else expect(klaengeZu(e, u).length, name).toBeGreaterThan(0);
    }
    // Wer hier etwas ergänzt, hat entschieden, dass es still bleibt.
    expect([...stumm].sort()).toEqual(['behalten', 'behoben', 'dach', 'ende niemand', 'flitzerHoch', 'flitzerWurf', 'krach', 'ritt', 'streich']);
  });

  it('drückt ein Mensch den Dachknopf, hört das Alien nichts, auch wenn es zusieht; seinen eigenen Druck hört es', () => {
    const druck = (mensch: 0 | null) => ({ art: 'dach', auf: true, mensch, x: 0, y: 0, z: 0 }) as const;
    expect(klaengeZu(druck(0), { rolle: 'alien' })).toEqual([]);
    for (const [mensch, rolle] of [[null, 'alien'], [null, 'mensch'], [0, 'mensch']] as const) expect(klaengeZu(druck(mensch), { rolle }).length, `${mensch} ${rolle}`).toBeGreaterThan(0);
    // Es brummt so lange, wie die Klappen fahren.
    expect(Math.abs(laenge(KLAENGE.dach_faehrt.baue(zufallAus(1))) - DACH.dauer)).toBeLessThan(0.4);
  });

  it('jeder Klang wird gebraucht: von einem Vorfall oder einem Zustand', () => {
    // Schritte, Griffe und Türen meldet die Szene (bildklang.ts) und die drei Wege im Wildgarten (fluchtorte.ts) und den Filter samt Wasserbeutel (filterklaenge.ts) und das Wurmloch (wurmklaenge.ts), ebenso jeden Aufschlag im Film (`MARKEN`), am Einmachglas und auf den Krachmachern.
    const film = Object.values(MARKEN).flat().flatMap((m) => m.klang ?? []), glas = Array.from({ length: 400 }, (_, i) => glasklaenge(0, i / 60, (i + 1) / 60)).flat(), krach = KRACHMACHER.flatMap((k) => (k.art === 'klavier' ? ['klavier_taste'] : noten(k.art).map((n) => n.name)));
    const da = new Set<string>(['nesteln', 'zappeln', 'netz_summt', 'wasser_blubbert', 'kessel_pfeift', 'fernseher_laeuft', 'motor_laeuft', 'flitzer_faehrt', 'flug_wind', 'alien_schritt', 'alien_geist', 'alien_schritt_selbst', ...UNTERGRUENDE.map((u) => `schritt_${u}`), ...BILDNAMEN, ...GARTENNAMEN, ...WILDNAMEN, ...FILTERNAMEN, ...WURMLOCHNAMEN, ...WURMNAMEN, 'schwimmzug', ...film, ...glas, ...krach, 'klirren', ...FAELLE.flatMap(({ e, u }) => klaengeZu(e, u))]);
    expect(KLANGNAMEN.filter((n) => !da.has(n))).toEqual([]);
  });

  it('das Ende klingt je Seite anders', () => {
    const klang = (sieger: 'menschen' | 'alien', rolle: 'mensch' | 'alien') => klaengeZu({ art: 'ende', ergebnis: { sieger, grund: 'zeitUm' } }, { rolle });
    expect([klang('menschen', 'mensch'), klang('alien', 'mensch'), klang('alien', 'alien'), klang('menschen', 'alien')].flat())
      .toEqual(['sieg_mensch', 'niederlage_mensch', 'sieg_alien', 'niederlage_alien']);
    // Unentschieden ist es für beide, also hören auch beide dasselbe.
    for (const rolle of ['mensch', 'alien'] as const) expect(klaengeZu({ art: 'ende', ergebnis: { sieger: 'unentschieden', grund: 'geteilt' } }, { rolle })).toEqual(['unentschieden']);
  });

  it('das Horchen und sein Echo haben einen Ort, das Scheppern nicht: Wo es war, muss das Alien erhorchen', () => {
    expect(klaengeZu({ art: 'horchen', x: 1, y: 1, z: 1 }, { rolle: 'mensch' })).toEqual(['horchen']);
    expect([KLAENGE.horchen.mitte, KLAENGE.echo.mitte, KLAENGE.scheppern.mitte]).toEqual([undefined, undefined, true]);
    // Der Ton der Welle fällt: Ansteigen gehört der Hand.
    for (const s of KLAENGE.horchen.baue(zufallAus(1))) if (s.hoehe) expect(s.hoehe.at(-1)![1]).toBeLessThan(s.hoehe[0]![1]);
  });

  it('der letzte fehlende Schlüssel klingt festlicher, Pappe anders als Holz', () => {
    const zu = (e: Parameters<typeof klaengeZu>[0]) => klaengeZu(e, { rolle: 'mensch' })[0];
    const o = { x: 0, y: 0, z: 0 }, ding = (art: DingArt): number => DINGE.find((d) => d.art === art)!.nr;
    const schluessel = [2, 1, 0].map((fehlen) => zu({ art: 'schluessel', mensch: 0, kasten: 0, fehlen, ...o }));
    expect(schluessel).toEqual(['schluessel', 'schluessel', 'schluessel_alle']);
    expect((['hocker', 'karton'] as const).map((a) => zu({ art: 'dingHin', ding: ding(a), ...o }))).toEqual(['moebel_hin', 'karton_hin']);
  });

  it('der Schlüssel klingt erst nach dem Knackspiel: Der letzte gute Zug ist verklungen, ehe die Bläser einsetzen', () => {
    for (const name of ['schluessel', 'schluessel_alle'] as const) {
      const r = KLAENGE[name].baue(zufallAus(1)), hell = r.filter((s) => s.hoehe && s.hoehe[0]![1] > 400).map((s) => s.ab);
      expect(Math.min(...r.map((s) => s.ab)), name).toBeGreaterThan(laenge(KLAENGE.knack_gut.baue(zufallAus(1))));
      expect(Math.max(...hell), name).toBeGreaterThan(0.8);
    }
  });

  it('jede Panne klingt anders, und beide Seiten hören sie', () => {
    const pannen = (rolle: 'mensch' | 'alien') => VORFAELLE.filter((e) => e.art === 'panne').flatMap((e) => klaengeZu(e, { rolle }));
    expect(new Set(pannen('mensch')).size).toBe(SPIELE.length);
    expect(pannen('alien')).toEqual(pannen('mensch'));
  });

  it('jede Waffe des Alien hört man warmlaufen und schießen, und das Zumachen hören beide Seiten gleich', () => {
    const o = { x: 20, y: 0, z: 20, durchgang: 18 };
    for (const rolle of ['mensch', 'alien'] as const) {
      expect(klaengeZu({ art: 'zumachen', ...o }, { rolle })).toEqual(['waffe_summt']);
      expect(klaengeZu({ art: 'ausgangZu', ...o }, { rolle })).toEqual(['ausgang_zu']);
    }
    expect(klaengeZu({ art: 'spielZug', gut: true, waffe: true }, { rolle: 'alien' })).toEqual(['waffe_schuss', 'spiel_gut']);
    expect(klaengeZu({ art: 'spielZug', gut: true }, { rolle: 'alien' })).toEqual(['spiel_gut']);
  });

  it('hat eine Sabotage sie ausgelöst, schweigt der Alarm bei den Menschen, denn den Einschlag hören sie im Film; das Alien hört ihn', () => {
    for (const { nr, spiel } of STREICHE) {
      // Die Dominosteine lösen keine Panne aus.
      if (!spiel) continue;
      const r = new Runde({ startwert: 3, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
      r.schritt();
      // Der Kern selbst lässt sie zu Ende laufen und meldet die Panne.
      r.welt.streiche.push({ nr, stufe: 'laeuft', seit: r.welt.zeit, mensch: 0 });
      let gehoert: Record<'mensch' | 'alien', readonly string[]> | null = null;
      for (let i = 0; i < 400 && !gehoert; i += 1) {
        const vor = r.letztesEreignis;
        r.schritt();
        const s = [r.sichtFuer(1, vor), r.sichtFuer(0, vor)] as const, [m, a] = s.map((x) => x.ereignisse.find((e) => e.art === 'panne' && e.spiel === spiel));
        if (m && a) gehoert = { mensch: klaengeZu(m, { rolle: 'mensch', sabotiert: ebenSabotiert(s[0]) }), alien: klaengeZu(a, { rolle: 'alien', sabotiert: ebenSabotiert(s[1]) }) };
      }
      expect(gehoert, spiel).toEqual({ mensch: [], alien: [`panne_${spiel}`] });
    }
    const jetzt = (nach: number, stufe: 'laeuft' | 'vorbei' = 'vorbei') => ebenSabotiert({ zeit: 50, streiche: [{ nr: 0, stufe, seit: 50 - STREICH.ablauf[0]!.trifft - nach }] });
    // Später im Spiel geht dasselbe noch einmal von allein kaputt: Dann klingt der Alarm wieder für alle.
    expect([jetzt(0), jetzt(0.4), jetzt(0.6), jetzt(-1, 'laeuft'), ebenSabotiert({})]).toEqual([STREICHE[0]!.spiel, STREICHE[0]!.spiel, null, null, null]);
  });

  it('der Faustschlag klingt nach dem, was er trifft, aber nie nach mehr als zweierlei zugleich', () => {
    const nr = (art: DingArt): number => DINGE.find((d) => d.art === art)!.nr;
    const schlag = (arten: readonly DingArt[]) => klaengeZu({ art: 'schlag', dinge: arten.map(nr), x: 0, y: 0, z: 0 }, { rolle: 'mensch' });
    expect(schlag([])).toEqual(['einschlag']);
    expect(schlag(['hocker'])).toEqual(['einschlag', 'holz_bricht']);
    expect(schlag(['topf'])).toEqual(['einschlag', 'blech_beult']);
    expect(schlag(['tasse'])).toEqual(['einschlag', 'tasse_zerspringt']);
    expect(schlag(['bank', 'hocker', 'karton'])).toEqual(['einschlag', 'holz_bricht', 'pappe_reisst']);
    expect(schlag(['kissen', 'tasse', 'hocker', 'karton'])).toHaveLength(3);
  });

  it('wer geschleudert wird, schlägt ein; wer springt, kommt auf; wer nur umfällt, klingt allein im Bild', () => {
    const landet = (wucht?: number) => klaengeZu({ art: 'landung', mensch: 0, hoehe: 1, x: 0, y: 0, z: 0, wucht }, { rolle: 'mensch' });
    expect([landet(), landet(7.5), landet(15)]).toEqual([['landung'], [], ['einschlag']]);
  });

  it('in den Schuhkarton plumpst man, und nur wenn ein neuer Weg gilt, ratscht danach das Klebeband', () => {
    const rein = (zugeklebt: boolean) => klaengeZu({ art: 'imKarton', mensch: 0, faenge: 1, zugeklebt }, { rolle: 'mensch' });
    expect([rein(false), rein(true)]).toEqual([['karton_rein'], ['karton_rein', 'klebeband']]);
    // Erst der Plumps, dann das Band: Zugleich wäre es nur ein Geräusch.
    expect(Math.min(...KLAENGE.klebeband.baue(zufallAus(1)).map((s) => s.ab))).toBeGreaterThan(0.3);
  });

  it('jeder Weg aus dem Karton klingt anders und dauert so lange, wie man unterwegs ist, längstens bis zum Absprung', () => {
    const weg = (art: KartonwegArt) => klaengeZu({ art: 'durchgang', mensch: 0, durchgang: DURCHGAENGE.find((d) => d.art === art)!.nr, rueck: false, x: 0, y: 0, z: 0 }, { rolle: 'mensch' })[0]!;
    const arten = ['bodenloch', 'wandloch', 'seil'] as const;
    expect(arten.map(weg)).toEqual(['rolle_rutscht', 'pappe_schlupf', 'seil']);
    // Die Leiter knarrt einmal beim Aufsteigen; danach klingt jeder Zug für sich.
    const leiter = klaengeZu({ art: 'durchgang', mensch: 0, durchgang: LEITER.nr, rueck: false, x: 0, y: 0, z: 0 }, { rolle: 'mensch' });
    expect(leiter).toHaveLength(1); expect(arten.map(weg)).not.toContain(leiter[0]);
    for (const art of arten) {
      const d = DURCHGAENGE.find((e) => e.art === art)!, dauer = DURCHGANG.dauer[art];
      let um = 0;
      while (um < dauer && !springtAb({ nr: d.nr, rueck: false, von: d.a, dauer, rest: dauer - um, zug: null })) um += 0.02;
      expect(Math.abs(laenge(KLAENGE[weg(art)].baue(zufallAus(1))) - um), art).toBeLessThan(0.35);
    }
  });

  it('Neues aus einem neueren Server bleibt still, statt zu werfen', () => {
    for (const e of [{ art: 'gibtsnicht' }, { art: 'toString' }, { art: 'panne', spiel: 'neu' }, { art: 'durchgang', durchgang: 99 }, { art: 'schlupf', ding: 999 }]) expect(klaengeZu(e as never, { rolle: 'mensch' })).toEqual([]);
  });

  it('solange das Alien weg ist, hört es genau das, was auch der Kern ihm noch schickt', () => {
    const { welt } = new Runde({ startwert: 1, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
    welt.alien.pflicht = { stufe: 'weg', spiel: 'kessel', seit: 0, aufgabe: null, nr: 0, zugUm: 0, gesperrtBis: 0, fertigUm: null, stand: [], startloch: false };
    for (const { e, u, name } of FAELLE) for (const k of klaengeZu(e, u)) expect(KLAENGE[k].imHaus ?? false, `${name}: ${k}`).toBe(!istVerborgen(welt, e));
  });
});

describe('Klänge zum Bild und zum Spiel', () => {
  it('ein Klick ist vorbei, ehe der nächste kommt, und kein guter Zug bleibt stumm', () => {
    const { baue, pause } = KLAENGE.knack_gut;
    expect(laenge(baue(zufallAus(1)))).toBeLessThan(0.1);
    // Schneller als zehnmal je Sekunde tippt niemand, auch nicht mit zwei Daumen auf die Latten.
    expect(pause).toBeLessThanOrEqual(0.1);
  });
  it('was wegweht, raschelt so lange, wie es fliegt, und landet dann', () => {
    const r = KLAENGE.weggeweht.baue(zufallAus(1));
    expect(r.filter((s) => s.ab === DINGWERTE.flug).length).toBeGreaterThan(0);
    expect(Math.max(...r.filter((s) => s.ab < DINGWERTE.flug).map((s) => s.ab + s.dauer))).toBeCloseTo(DINGWERTE.flug, 6);
  });
  it('die Faust holt genau so lange aus wie in den Regeln, und dabei steigt kein Ton: Das gehört dem Griff', () => {
    const r = KLAENGE.schlag_anlauf.baue(zufallAus(1));
    expect(laenge(r)).toBeCloseTo(SCHLAG.anlauf, 6);
    for (const s of r) for (const b of [s.hoehe, s.filter?.bahn]) if (b) expect(b.at(-1)![1]).toBeLessThan(b[0]![1]);
  });
});

describe('Schritte des Alien', () => {
  const miss = (name: Klangname): { lautheit: number; hell: number } => {
    const x = rechne(KLAENGE[name].baue(zufallAus(1)), dbFaktor(KLANG_DB[name]!)), h = handy(x);
    return { lautheit: lautheit([x, x], 0.4), hell: lautheit([h, h], 0.4) };
  };
  it('die eigenen Füße sind viel leiser und dumpfer als die, vor denen man wegläuft', () => {
    const fremd = miss('alien_schritt'), selbst = miss('alien_schritt_selbst');
    expect(selbst.lautheit).toBeLessThan(fremd.lautheit - 4);
    expect(selbst.lautheit - selbst.hell).toBeGreaterThan(fremd.lautheit - fremd.hell);
  });
  it('sind dumpf, auch auf dem Handy noch zu hören; der Geist in der Wand heult länger und viel heller', () => {
    const schritt = miss('alien_schritt'), da = miss('alien_da');
    expect(schritt.lautheit - schritt.hell).toBeGreaterThan(da.lautheit - da.hell);
    expect(schritt.hell).toBeGreaterThan(-34);
    const geist = miss('alien_geist');
    expect(geist.lautheit - geist.hell).toBeLessThan(schritt.lautheit - schritt.hell);
    expect(laenge(KLAENGE.alien_geist.baue(zufallAus(1)))).toBeGreaterThan(2 * laenge(KLAENGE.alien_schritt.baue(zufallAus(1))));
  });
  it('reihen sich auch im Lauf, ohne dass einer fehlt', () => {
    for (const n of ['alien_schritt', 'alien_schritt_selbst'] as const) expect(KLAENGE[n].pause).toBeLessThan(0.2);
  });
  it('was sein Gehen und Kommen ankündigt, ist vorbei, ehe die nächste Stufe beginnt', () => {
    expect(laenge(KLAENGE.alien_geht.baue(zufallAus(1)))).toBeLessThan(WEG.dauer.geht);
    expect(laenge(KLAENGE.alien_kommt.baue(zufallAus(1)))).toBeLessThan(WEG.dauer.kommt);
  });
});

describe('Musik', () => {
  it.each(MUSIKSTUFEN)('%s: Noten im Takt, sauber, ausgesteuert, in ihren Stimmen', (stufe) => {
    const schlagS = 60 / TEMPO[stufe];
    const strecken: { von: number; bis: number }[] = [];
    for (let t = 0; t < TAKTE * 2; t += 1) for (const n of takt(stufe, t, t)) {
      expect(n.schlag).toBeGreaterThanOrEqual(0);
      expect(n.schlag).toBeLessThan(4);
      const r = instrumentRezept(n, schlagS);
      expect(fehlerIn(r)).toEqual([]);
      for (const q of r) strecken.push({ von: (t * 4 + n.schlag) * schlagS + q.ab, bis: (t * 4 + n.schlag) * schlagS + q.ab + q.dauer });
    }
    expect(gleichzeitig(strecken)).toBeLessThanOrEqual(STIMMEN_MUSIK);
    expect(MUSIK_DB[stufe]).toBeTypeOf('number');
  });

  it('die Stufe folgt der Lage, ohne an der Grenze zu flattern', () => {
    const w = new Stufenwahl();
    expect(w.waehle(0, false, false, 0)).toBe('ruhig');
    expect(w.waehle(JAGD_AB, false, false, 1)).toBe('jagd');
    expect(w.waehle((JAGD_AB + RUHE_UNTER) / 2, false, false, 60)).toBe('jagd');
    expect(w.waehle(0, false, false, 60 + RUHE_NACH - 0.1)).toBe('jagd');
    expect(w.waehle(0, false, false, 60 + RUHE_NACH)).toBe('ruhig');
    expect(w.waehle(0, true, false, 70)).toBe('jagd');
    expect(w.waehle(0, false, true, 71)).toBe('endspurt');
    expect(w.waehle(0, false, false, 72)).toBe('ruhig');
  });
});
