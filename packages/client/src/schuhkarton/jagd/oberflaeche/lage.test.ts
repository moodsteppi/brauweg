/** Was die Anzeige zeigt, ohne Bildschirm geprüft: Beschriftung von Tun, Richtungen, Baurad, Nachschub und der eine Hinweis. */
import { AUTOMAT, EBENE, GLAESER, GLASMASS, KLAPPEN, RAND, grundriss } from '@brauweg/schuhkarton-kern/jagd/arena';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { legeTeil, versetze } from '@brauweg/schuhkarton-kern/jagd/welt';
import { BAUEN, BAUWERK, BAUWERKE, GLASWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';
import { afterEach, describe, expect, it } from 'vitest';

import { setzeSprachwahl, t } from '../../../i18n';
import { SPIELBILDER, baustelle, frischeSicht, habe, ich, insGlas, lege, pflicht, stelle, type Bildname } from '../proben/spielbilder';
import { KURZ } from './hinweis';
import { bauplaene, baureihenfolge, lageAus, merke, weiser, type Lage } from './lage';
import { hinweisSatz, richtungSatz, tatName } from './texte';

const bild = (name: Bildname): Sicht => { const b = SPIELBILDER[name], s = frischeSicht(b.rolle); b.aendere(s); return s; };
const lage = (s: Sicht, alt = merke(null, s)): Lage => lageAus(s, merke(alt, s), 0);
const vonBild = (name: Bildname): Lage => { const b = SPIELBILDER[name], s = bild(name); return lageAus(s, merke(null, s), b.gier, 'geist' in b ? b.geist : null); };
const E1 = { x: 6, y: EBENE.e1, z: 1.6 };

afterEach(() => setzeSprachwahl('de'));

describe('Tun sagt, was es tut', () => {
  it.each([
    ['mensch', 'Tun'], ['baurad', 'Brett ablegen'], ['geist', 'Hinstellen'], ['geistPasstNicht', 'Kein Platz'], ['baustelle', 'Brett einlegen'],
    ['baustelleFertig', 'Hämmern'], ['klappe', 'Öffnen'], ['automat', 'Zumachen'], ['befreien', 'Befreien'], ['hand', 'Zappeln'],
    ['imGlas', 'Warten'], ['hilfe', 'Mithelfen'], ['endgueltig', 'Warten'], ['sims', 'Raus!'],
  ] as const)('%s: %s', (name, wort) => { setzeSprachwahl('de'); expect(tatName(vonBild(name).mensch!.tat)).toBe(wort); });

  it('hebt ein großes Teil nur mit freien Händen auf und nennt es beim Namen', () => {
    const s = frischeSicht('mensch'); stelle(s, E1); habe(s, []); lege(s, 'ballon', { ...E1, x: 6.4 });
    setzeSprachwahl('en');
    expect(tatName(lage(s).mensch!.tat)).toBe('Take balloon');
    habe(s, [], 0, 'brett');
    expect(tatName(lage(s).mensch!.tat)).toBe('Drop board');
  });

  it('nennt die Zahl, wenn ein Druck mehrere Teile einlegt, und sagt halten, wenn danach nichts mehr fehlt', () => {
    const s = frischeSicht('mensch'); stelle(s, E1); habe(s, ['schnur', 'batterie'], 0, 'brett');
    baustelle(s, 'leiter', { ...E1, x: 7 }, {});
    expect(lage(s).mensch!.tat).toMatchObject({ art: 'einlegen', zahl: 2, halten: false });
    expect(tatName(lage(s).mensch!.tat)).toBe('2 Teile einlegen');
    setzeSprachwahl('en');
    expect(tatName(lage(s).mensch!.tat)).toBe('Add 2 parts');
    s.baustellen[0]!.drin = { brett: 1 };
    expect(lage(s).mensch!.tat).toMatchObject({ art: 'einlegen', zahl: 2, halten: true });
  });

  /** Dieselben Bedingungen wie im Kern, nicht nur dieselbe Reihenfolge: Sonst verspricht der Knopf etwas, und nichts geschieht. */
  describe('nur, wo es auch geht', () => {
    const was = (s: Sicht): string => lage(s).mensch!.tat.art;
    const FERTIG = { brett: 2, schnur: 1 };

    it('Baustelle: gemessen wird zum Grundriss, nicht zum Fußpunkt', () => {
      const s = frischeSicht('mensch'), ort = { x: 10, y: 0, z: 5, viertel: 2, hoehe: EBENE.e1 } as const, r = grundriss('rampe', ort);
      baustelle(s, 'rampe', ort, BAUWERK.rampe.teile);
      const neben = r.x + r.b / 2 + BAUEN.reichweite;
      for (const z of [r.z - r.t / 2, r.z, r.z + r.t / 2]) { stelle(s, { x: neben - 0.05, y: 0, z }); expect(was(s)).toBe('bauen'); }
      stelle(s, { x: neben + 0.05, y: 0, z: r.z });
      expect(was(s)).not.toBe('bauen');
    });
    it('Baustelle: von zweien zählt die, deren Rand näher ist', () => {
      const s = frischeSicht('mensch'), ort = { x: 10, y: 0, z: 5, viertel: 2, hoehe: EBENE.e1 } as const, r = grundriss('rampe', ort), x = r.x + r.b / 2 + 0.4;
      baustelle(s, 'leiter', { x: x + 1.2, y: 0, z: r.z }, FERTIG, 0.2); baustelle(s, 'rampe', ort, BAUWERK.rampe.teile, 0.7);
      stelle(s, { x, y: 0, z: r.z });
      expect(lage(s).mensch!.tat).toMatchObject({ art: 'bauen', stand: 0.7 });
    });
    it('Baustelle: nicht im Sprung', () => {
      const s = bild('baustelleFertig');
      Object.assign(ich(s), { amBoden: false, zustand: 'springt' });
      expect(was(s)).toBe('nichts');
    });
    it('Klappe und Aufheben: nicht mit beiden Händen an der Leiter', () => {
      const s = bild('klappe');
      Object.assign(ich(s), { amBoden: false, zustand: 'klettert', klettertAn: 'leiter-links' });
      expect(was(s)).toBe('nichts');
      s.nachschub.klappen[0]!.zustand = 'zu'; lege(s, 'brett', ich(s));
      expect(was(s)).toBe('nichts');
      Object.assign(ich(s), { zustand: 'zieht_hoch', klettertAn: null });
      expect(was(s)).toBe('nichts');
      Object.assign(ich(s), { amBoden: true, zustand: 'steht' });
      expect(was(s)).toBe('nehmen');
    });
    it('Raus: erst auf dem Sims, nicht schon im Ballonkorb davor', () => {
      const s = frischeSicht('mensch');
      stelle(s, { x: 12, y: RAND.y, z: RAND.breite + 0.5 });
      expect(was(s)).toBe('nichts');
      stelle(s, { x: 12, y: RAND.y, z: RAND.breite });
      expect(was(s)).toBe('aussteigen');
    });
  });

  /** Drei Stellen im Zusammenhang, mit der ganzen Anzeige. Jede Möglichkeit einzeln und ganze Runden: tun.test.ts. */
  describe('wie im echten Kern', () => {
    const runde = (): { r: Runde; f: Runde['welt']['menschen'][number]; was: () => string } => {
      const r = new Runde({ startwert: 5, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }, { rolle: 'mensch', name: 'N', bot: false }] });
      r.schritt();
      return { r, f: r.welt.menschen[0]!, was: () => lage(structuredClone(r.sichtFuer(1))).mensch!.tat.art };
    };
    const am = (r: Runde, ort: { x: number; y: number; z: number }): void => { versetze(r.welt.menschen[0]!, ort); r.welt.teile.length = 0; };
    const tippe = (r: Runde): void => { r.handeln(1, { art: 'tun', an: true }); r.schritt(); };

    it('Automat: auf und wieder zu, und ein Brett davor geht vor', () => {
      const { r, f, was } = runde();
      am(r, { x: AUTOMAT.x - 1, y: AUTOMAT.y, z: AUTOMAT.z });
      expect(was()).toBe('automat');
      tippe(r); r.handeln(1, { art: 'tun', an: false });
      expect(r.sichtFuer(1).zusatz.automat!.offen).toEqual([0]); expect(was()).toBe('automatZu');
      tippe(r); r.handeln(1, { art: 'tun', an: false });
      expect(r.sichtFuer(1).zusatz.automat!.offen).toEqual([]);
      const brett = legeTeil(r.welt, 'brett', { x: AUTOMAT.x - 1, y: AUTOMAT.y, z: AUTOMAT.z });
      for (let i = 0; i < 20 && !brett.liegt; i++) r.schritt();
      expect([brett.liegt, was()]).toEqual([true, 'nehmen']);
      tippe(r);
      expect([f.haende, r.sichtFuer(1).zusatz.automat!.offen]).toEqual(['brett', []]);
    });
    it('Glas: befreien, solange jemand drinsitzt', () => {
      const { r, f, was } = runde(), g = GLAESER[0]!, drin = r.welt.menschen[1]!;
      am(r, { x: g.x + GLASMASS.radius + 0.5, y: 0, z: g.z });
      expect(was()).toBe('nichts');
      drin.imGlas = 0; drin.zustand = 'im_glas'; r.welt.glaeser[0]!.insassen.push(drin.id);
      expect(was()).toBe('befreien');
      tippe(r);
      expect(f.tutAn).toEqual({ art: 'glas', nr: 0 });
    });
    it('Sims: raus', () => {
      const { r, f, was } = runde();
      am(r, { x: 12, y: RAND.y, z: 0.3 }); r.schritt();
      expect([f.amBoden, was()]).toEqual([true, 'aussteigen']);
      tippe(r);
      expect(f.tutAn).toEqual({ art: 'rand' });
    });
  });
});

describe('Richtungen', () => {
  const hier = { x: 10, y: 0, z: 6 };
  it('0 Grad ist geradeaus, im Uhrzeigersinn', () => {
    // Blick nach −z (wie von vorn in den Karton): rechts liegt größeres x.
    expect(weiser(hier, { x: 10, y: 0, z: 0 }, Math.PI).grad).toBe(0);
    expect(weiser(hier, { x: 20, y: 0, z: 6 }, Math.PI).grad).toBe(90);
    expect(weiser(hier, { x: 10, y: 0, z: 12 }, Math.PI).grad).toBe(180);
    expect(weiser(hier, { x: 0, y: 0, z: 6 }, Math.PI).grad).toBe(270);
  });
  it('dreht sich mit der Kamera mit', () => {
    expect(weiser(hier, { x: 20, y: 0, z: 6 }, Math.PI / 2).grad).toBe(0);
  });
  it('sagt höher und tiefer erst ab einer anderen Ebene', () => {
    expect(weiser(hier, { x: 10, y: 1, z: 0 }, 0).hoehe).toBe(0);
    expect(weiser(hier, { x: 10, y: EBENE.e1, z: 0 }, 0).hoehe).toBe(1);
    expect(weiser({ ...hier, y: EBENE.e2 }, { x: 10, y: 0, z: 0 }, 0).hoehe).toBe(-1);
    expect(richtungSatz(weiser(hier, { x: 20, y: EBENE.e1, z: 6 }, Math.PI))).toBe('rechts, weiter oben');
  });
  it('zeigt auf das Glas, in dem jemand sitzt, aber nicht auf das eigene', () => {
    const s = frischeSicht('mensch'); stelle(s, { x: 12, y: 0, z: GLAESER[0]!.z }); insGlas(s, 1, 0);
    expect(lageAus(s, merke(null, s), Math.PI).glaeser).toMatchObject([{ nr: 0, insassen: [1], weiser: { grad: 270 } }]);
    expect(vonBild('imGlas').glaeser[0]!.weiser).toBeNull();
  });
});

describe('Nachschub', () => {
  it('zählt eine angekündigte Klappe herunter, seit das Gerät sie kennt', () => {
    const s = frischeSicht('mensch'); stelle(s, E1); s.nachschub.zug.zustand = 'weg' as never;
    s.nachschub.klappen[2]!.zustand = 'angekuendigt';
    const m = merke(null, s), erst = lageAus(s, m, 0).nachschub!;
    expect(erst.weg).toBe('klappe');
    s.zeit += 2;
    expect(erst.in - lageAus(s, merke(m, s), 0).nachschub!.in).toBe(2);
  });
  it('was da ist, geht vor, und davon das nächste', () => {
    const s = frischeSicht('mensch'); s.nachschub.klappen.forEach((k, i) => { k.zustand = i === 0 || i === 3 ? 'voll' : 'angekuendigt'; });
    const k = KLAPPEN[3]!; stelle(s, { x: k.x, y: k.y, z: k.z + 0.5 });
    expect(lageAus(s, merke(null, s), Math.PI).nachschub).toMatchObject({ weg: 'klappe', in: 0, weiser: { grad: 0 } });
  });
});

describe('Baurad', () => {
  it('hat immer sieben Karten mit festen Ziffern; Baubares steht vorn, dann das, dem am wenigsten fehlt', () => {
    const s = bild('baurad'), p = bauplaene(s, ich(s)), fehlt = (a: string): number => p.find((x) => x.art === a)!.teile.reduce((n, x) => n + x.soll - x.da, 0);
    expect(p.map((x) => [x.ziffer, x.art])).toEqual(BAUWERKE.map((a, i) => [i + 1, a]));
    const reihe = baureihenfolge(p);
    expect(reihe.slice(0, 2)).toEqual(['leiter', 'pappdach']);
    expect(p.filter((x) => x.baubar).map((x) => x.art)).toEqual(['leiter', 'pappdach']);
    expect(reihe.map(fehlt)).toEqual(reihe.map(fehlt).sort((a, b) => a - b));
  });
  it('zählt Teile in der Nähe mit, aber nicht von einer anderen Ebene', () => {
    const s = frischeSicht('mensch'); stelle(s, E1); habe(s, ['schnur'], 0, 'brett');
    const bretter = (): number => bauplaene(s, ich(s))[0]!.teile.find((x) => x.art === 'brett')!.da;
    expect(bretter()).toBe(1);
    lege(s, 'brett', { ...E1, y: 0 });
    expect(bretter()).toBe(1);
    lege(s, 'brett', { ...E1, x: 8 });
    expect(bretter()).toBe(2);
  });
  it.each(['de', 'en'] as const)('jede Wirkung hat drei bis fünf Wörter (%s)', (sprache) => {
    setzeSprachwahl(sprache);
    for (const a of BAUWERKE) {
      const n = t(`schuhkarton.jagd.wirkung.${a}`).split(/\s+/).length;
      expect(n, a).toBeGreaterThanOrEqual(3); expect(n, a).toBeLessThanOrEqual(5);
    }
  });
});

describe('Über der Baustelle steht nur, was fehlt', () => {
  it('Teil für Teil, und am Ende der Hammer', () => {
    const s = frischeSicht('mensch'); stelle(s, E1); habe(s, []);
    baustelle(s, 'leiter', { ...E1, x: 7 }, { brett: 1 }); baustelle(s, 'leiter', { ...E1, x: 8 }, { brett: 2, schnur: 1 }, 0.5); baustelle(s, 'leiter', { ...E1, x: 23 }, {});
    expect(lage(s).mensch!.schilder.map((x) => [x.fehlt, x.stand])).toEqual([[[{ art: 'brett', n: 1 }, { art: 'schnur', n: 1 }], 0], [[], 0.5]]);
  });
});

describe('Der eine Hinweis', () => {
  const text = (l: Lage): string | null => l.hinweis?.text ?? null;
  it('das Alien muss weg: Ruf, weg, Rückkehr, und dazwischen nichts über die Zeit', () => {
    expect(KURZ.istWeg).toBeLessThanOrEqual(3);
    const s = bild('mensch'); let m = merke(null, s);
    const zu = (stufe: 'ruf' | 'geht' | 'weg' | 'kommt' | null, dt: number): string | null => {
      s.zeit += dt;
      if (stufe) pflicht(s, stufe); else s.alien.pflicht = null;
      m = merke(m, s);
      const h = lageAus(s, m, 0).hinweis;
      if (h) expect(hinweisSatz(h)).not.toMatch(/\d/);
      return h?.text ?? null;
    };
    expect(zu('ruf', 0)).toBe('gleichWeg');
    expect(zu('geht', 3)).toBe('istWeg');
    expect(zu('weg', 1)).toBe('istWeg');
    expect(zu('weg', KURZ.istWeg + 0.1)).toBeNull();
    expect(zu('weg', 8)).toBeNull();
    expect(zu('kommt', 1)).toBe('kommt');
    expect(zu(null, 2)).toBeNull();
  });
  it('wer in der Hand steckt, liest nur das', () => {
    const s = bild('hand'); pflicht(s, 'ruf'); s.alien.schuettelt = { stufe: 'laeuft', seit: s.zeit };
    expect(text(lage(s))).toBe('inHand');
  });
  it('Schütteln geht vor, stört aber niemanden im Glas', () => {
    expect(text(vonBild('voll'))).toBe('schuettelnGleich');
    const s = bild('imGlas'); s.alien.schuettelt = { stufe: 'ankuendigung', seit: s.zeit };
    expect(lage(s).hinweis).toEqual({ text: 'imGlas', ton: 'ruhig', n: 17 });
  });
  it('im Glas: mittippen, solange es etwas bringt, danach nur noch warten', () => {
    const s = bild('hilfe');
    expect(text(lage(s))).toBe('wirdBefreit');
    ich(s).zappeln = 1;
    expect([lage(s).mensch!.tat.art, text(lage(s))]).toEqual(['warten', 'hilfeDa']);
  });
  it('wer nicht mehr herauskommt, hilft beim Öffnen trotzdem mit', () => {
    const s = bild('endgueltig');
    expect(text(lage(s))).toBe('endgueltig');
    insGlas(s, 1, ich(s).imGlas!); s.glaeser[ich(s).imGlas!]!.fortschritt = 0.4;
    expect(lage(s)).toMatchObject({ mensch: { tat: { art: 'helfen', stand: 0.4 } }, hinweis: { text: 'hilfMit' } });
    ich(s).zappeln = 1;
    expect([lage(s).mensch!.tat.art, text(lage(s))]).toEqual(['warten', 'endgueltig']);
  });
  it('„dein dritter Fang“ stimmt nur, solange es drei Leben gibt', () => {
    expect(GLASWERTE.leben).toBe(3);
    expect(hinweisSatz({ text: 'endgueltig', ton: 'ruhig' })).toContain('dritter Fang');
  });
  it('das Alien erfährt beim Ruf, was los ist, mit Bild', () => {
    for (const spiel of ['kessel', 'fliege', 'suppe', 'kabel', 'socken'] as const) {
      const s = bild('alien'); pflicht(s, 'ruf', spiel);
      expect(lage(s).hinweis).toEqual({ text: spiel, ton: 'ruf', spiel });
      expect(hinweisSatz(lage(s).hinweis!)).not.toContain('schuhkarton.');
    }
  });
  it('nach der Runde ist Ruhe', () => {
    const s = bild('voll'); s.uhr.phase = 'ende';
    expect(lage(s).hinweis).toBeNull();
  });
});

describe('Das Alien im Minispiel', () => {
  it('sieht keinen Nachschub, keinen Hinweis und zählt die Gläser trotzdem', () => {
    const l = vonBild('alienWeg');
    expect(l).toMatchObject({ hinweis: null, nachschub: null, imGlas: 1, menschen: 3, alien: { weg: true } });
  });
  it('der Pausenring füllt sich', () => {
    const l = vonBild('alienGeblendet').alien!;
    expect([l.klopfen, l.schuetteln]).toEqual([{ rest: 9, stand: 0 }, { rest: 60, stand: 0 }]);
    expect(vonBild('alien').alien!.schuetteln).toEqual({ rest: 0, stand: 1 });
  });
});
