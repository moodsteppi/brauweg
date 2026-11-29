// @vitest-environment node
/**
 * Brosiedler-Kern: je ein Test für die Befunde der Code-Prüfung vom
 * 29.11.2026 (Nummern wie in der Prüfung) und für die Balance derselben
 * Nacht. Jeder Test schlägt mit dem alten Code fehl.
 */
import { describe, expect, it } from 'vitest';

import { BAUSTOFFE, FRUCHTBARKEITEN, GEBAEUDE, SCHIFFE, STRAND, WASSER, WERTE, kaufpreis, verkaufpreis } from './katalog';
import { sicher } from './abgeleitet';
import { pruefeBauen, pruefeStrasse } from './bauen';
import { bedarf, fairerAnteil, findeBauplatz, laesstMenschenPlatz, lage, leistung, pflegeRouten, setze } from './bots';
import { befehl, laden, nachrechnen, neuesSpiel, sichtFuer, speichern, takt } from './index';
import { strassenweg, wasserweg } from './raster';
import { neuesSchiff, schiffeTakt } from './schiffe';
import { baueMitStrasse, kontorplatzAufFreierInsel } from './testhilfe';
import type { Spielstand } from './typen';
import { bauplaetze, erzeugeWelt } from './welt';
import { steigeAuf } from './wirtschaft';

function allein(saat = 21): Spielstand {
  return neuesSpiel({ saat, bots: 0, kampf: false });
}

describe('Befund 1: Laden prüft den Stand', () => {
  const text = speichern(neuesSpiel({ saat: 5, bots: 1 }));
  const mit = (aendern: (d: Record<string, unknown> & { gebaeude: Record<string, unknown>[] }) => void) => {
    const d = JSON.parse(text);
    aendern(d);
    return JSON.stringify(d);
  };

  it('lehnt leere und verstümmelte Bitfelder ab, statt still ohne Straßen zu laden', () => {
    expect(() => laden(mit((d) => (d.strasse = '')))).toThrow(/Bitfeld/);
    expect(() => laden(mit((d) => (d.strasse = '!' + (d.strasse as string).slice(1))))).toThrow(/Bitfeld/);
    expect(() => laden(mit((d) => (d.baum = (d.baum as string).slice(4))))).toThrow(/Bitfeld/);
  });

  it('lehnt unbekannte Gebäude, Überlappung und doppelte Ids mit klarer Meldung ab', () => {
    expect(() => laden(mit((d) => (d.gebaeude[0].art = 'constructor')))).toThrow(/beschädigt/);
    expect(() => laden(mit((d) => d.gebaeude.push({ ...d.gebaeude[0], id: 99999 })))).toThrow(/beschädigt/);
    expect(() => laden(mit((d) => d.gebaeude.push({ ...d.gebaeude[0] })))).toThrow(/beschädigt/);
    expect(() => laden(mit((d) => (d.gebaeude[0].x = 1.5)))).toThrow(/beschädigt/);
  });

  it('lädt einen heilen Stand und einen der Version 2 weiter', () => {
    expect(speichern(laden(text))).toBe(text);
    const alt = laden(mit((d) => (d.version = 2)));
    expect(alt.version).toBe(2);
    expect(Array.from(alt.karte.boden)).toEqual(Array.from(erzeugeWelt(5, true).karte.boden));
  });
});

describe('Befund 2: abgelehntes `fahren` ändert nichts', () => {
  it('behält Route und Angriff, wenn das Ziel nicht erreichbar ist', () => {
    const s = allein(31);
    const schiff = s.schiffe.find((x) => x.besitzer === 0)!;
    const heimat = s.spieler[0].heimat;
    const kolonie = kontorplatzAufFreierInsel(s, 0);
    expect(befehl(s, 0, { art: 'bauen', gebaeude: 'kontor', x: kolonie.x, y: kolonie.y }).ok).toBe(true);
    const route = { halte: [{ insel: heimat, laden: [], entladen: [] }, { insel: kolonie.insel, laden: [], entladen: [] }] };
    expect(befehl(s, 0, { art: 'route', schiff: schiff.id, route }).ok).toBe(true);
    // Ein Wasserfeld mitten im Meer, ringsum künstlich Land: unerreichbar.
    const k = s.karte;
    let ziel = -1;
    for (let i = 10 * k.breite + 10; i < k.boden.length && ziel < 0; i++) {
      const x = i % k.breite;
      if (x < 2 || x > k.breite - 3) continue;
      let frei = true;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (k.boden[i + dy * k.breite + dx] !== WASSER) frei = false;
      if (frei) ziel = i;
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) k.boden[ziel + dy * k.breite + dx] = STRAND;
    const r = befehl(s, 0, { art: 'fahren', schiff: schiff.id, x: ziel % k.breite, y: Math.floor(ziel / k.breite) });
    expect(r).toEqual({ ok: false, grund: 'kein_wasser' });
    expect(schiff.route).not.toBeNull();
  });
});

describe('Befund 3: Ablieferung nur in freien Platz', () => {
  it('zwei Betriebe am letzten freien Platz und ein Lager mit 39,5 von 40 laufen nicht über', () => {
    const s = allein();
    const insel = s.spieler[0].heimat;
    const lager = s.inseln[insel].lager;
    baueMitStrasse(s, 0, 'weizenfeld');
    baueMitStrasse(s, 0, 'weizenfeld');
    sicher(s);
    const max = s.abgeleitet.lagerMax[insel];
    lager.weizen = max - 1;
    takt(s, 3 * 60);
    expect(lager.weizen).toBeLessThanOrEqual(max);
    lager.weizen = max - 0.5;
    takt(s, 3 * 60);
    expect(lager.weizen).toBeLessThanOrEqual(max);
    // Das fertige Stück wartet im Betrieb, bis Platz ist.
    const wartend = s.gebaeude.filter((g) => g.art === 'weizenfeld' && g.laeuft);
    expect(wartend.length).toBeGreaterThan(0);
    lager.weizen = 0;
    takt(s, 1);
    expect(lager.weizen).toBeGreaterThanOrEqual(1);
  });
});

describe('Befund 4: Bot prüft Straße und Bau zusammen', () => {
  it('zahlt keine Straße, wenn danach der Bau nicht mehr reicht', () => {
    const s = neuesSpiel({ saat: 7, bots: 1, kampf: false });
    const heimat = s.spieler[1].heimat;
    // Ein Platz mit möglichst viel neuer Straße.
    const platz = findeBauplatz(s, 1, 'weizenfeld', heimat, (_x, _y, _n, neu) => -neu)!;
    expect(platz.pfad.length).toBeGreaterThan(0);
    const preis = pruefeStrasse(s, 1, platz.pfad).preis;
    s.spieler[1].taler = GEBAEUDE.weizenfeld.kosten.taler + preis - 1;
    expect(setze(s, 1, 'weizenfeld', platz)).toBe(false);
    expect(s.spieler[1].taler).toBe(GEBAEUDE.weizenfeld.kosten.taler + preis - 1);
    for (const [x, y] of platz.pfad) expect(s.karte.strasse[y * s.karte.breite + x]).toBe(0);
    s.spieler[1].taler += 1;
    expect(setze(s, 1, 'weizenfeld', platz)).toBe(true);
    expect(s.spieler[1].taler).toBe(0);
  });
});

describe('Befund 5: Bot zählt nur arbeitende Betriebe', () => {
  it('ein abgehängtes Sägewerk liefert nichts und hat keinen Holzhunger', () => {
    const s = neuesSpiel({ saat: 7, bots: 1, kampf: false });
    const id = baueMitStrasse(s, 1, 'saegewerk');
    sicher(s);
    expect(bedarf(lage(s, 1), 'holz').betriebe).toBeGreaterThan(0);
    const vorher = leistung(lage(s, 1), 'bretter');
    s.abgeleitet.anschluss.set(id, -1);
    expect(bedarf(lage(s, 1), 'holz').betriebe).toBe(0);
    expect(leistung(lage(s, 1), 'bretter')).toBeLessThan(vorher);
  });
});

/** Heimat und zwei Kolonien des Spielers, das erste Schiff fährt Fisch von daheim zur zweiten Kolonie über die erste. */
function routeUeberZweiKolonien(): { s: Spielstand; a: number; b: number } {
  const s = allein(31);
  const heimat = s.spieler[0].heimat;
  const k1 = kontorplatzAufFreierInsel(s, 0);
  expect(befehl(s, 0, { art: 'bauen', gebaeude: 'kontor', x: k1.x, y: k1.y }).ok).toBe(true);
  s.spieler[0].taler += 1000;
  s.inseln[heimat].lager.holz += 10;
  s.inseln[heimat].lager.bretter += 10;
  const k2 = kontorplatzAufFreierInsel(s, 0);
  expect(befehl(s, 0, { art: 'bauen', gebaeude: 'kontor', x: k2.x, y: k2.y }).ok).toBe(true);
  s.inseln[heimat].lager.fisch = 40;
  const schiff = s.schiffe.find((x) => x.besitzer === 0)!;
  const r = befehl(s, 0, {
    art: 'route',
    schiff: schiff.id,
    route: {
      halte: [
        { insel: heimat, laden: [{ ware: 'fisch', menge: 10 }], entladen: [] },
        { insel: k1.insel, laden: [], entladen: [] },
        { insel: k2.insel, laden: [], entladen: ['fisch'] },
      ],
    },
  });
  expect(r.ok).toBe(true);
  return { s, a: k1.insel, b: k2.insel };
}

describe('Befunde 6, 7, 12: Nachrechnen', () => {
  it('6: ein verlorener Zwischenhalt legt offline nicht den ganzen Umlauf still', () => {
    const { s, a, b } = routeUeberZweiKolonien();
    // Verloren wie nach einer Eroberung: Insel und Kontor gehören nicht mehr dem Reeder.
    s.inseln[a].besitzer = -1;
    for (const g of s.gebaeude) if (g.insel === a) g.besitzer = -1;
    nachrechnen(s, 3600);
    expect(s.inseln[b].lager.fisch).toBeGreaterThan(0);
  });

  it('7: angefangene Umläufe zählen über mehrere kurze Nachrechnungen weiter', () => {
    const { s, b } = routeUeberZweiKolonien();
    const kopie = laden(speichern(s));
    nachrechnen(s, 3600);
    for (let i = 0; i < 60; i++) nachrechnen(kopie, 60);
    expect(kopie.inseln[b].lager.fisch).toBeGreaterThan(0);
    expect(kopie.inseln[b].lager.fisch).toBe(s.inseln[b].lager.fisch);
  });

  it('12: null Sekunden ändern nichts, und der Händler füllt nur auf, was in der Zeit nachwächst', () => {
    const s = allein();
    s.haendler.vorrat.fisch = 0;
    s.spieler[0].ziele = {};
    const vorher = speichern(s);
    nachrechnen(s, 0);
    expect(speichern(s)).toBe(vorher);
    nachrechnen(s, 60);
    expect(s.haendler.vorrat.fisch).toBe(60 / WERTE.haendler.nachfuellen);
  });
});

describe('Befunde 8 und 9: Eroberung nach dem Takt', () => {
  function belagerung(): { s: Spielstand; kontor: number } {
    const s = neuesSpiel({ saat: 13, bots: 2, kampf: true });
    const ziel = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === 0)!;
    for (const sp of [2, 1]) {
      const k = neuesSchiff(s, sp, 'kriegsschiff', ziel.hafen);
      k.angriff = ziel.id;
    }
    ziel.beschuss = WERTE.kampf.kontorWiderstand - 1;
    return { s, kontor: ziel.id };
  }

  it('8: der Sieger hängt nicht am Platz in der Schiffsliste', () => {
    const a = belagerung();
    const b = belagerung();
    b.s.schiffe.reverse();
    schiffeTakt(a.s);
    schiffeTakt(b.s);
    const besitzerA = a.s.gebaeude.find((g) => g.id === a.kontor)!.besitzer;
    const besitzerB = b.s.gebaeude.find((g) => g.id === b.kontor)!.besitzer;
    // Gleich viele Treffer: die kleinere Spieler-Id.
    expect(besitzerA).toBe(1);
    expect(besitzerB).toBe(1);
  });

  it('9: zwei laufende Bot-Angriffe erobern nicht im selben Atemzug', () => {
    const s = neuesSpiel({ saat: 13, bots: 2, kampf: true });
    const ziele = s.gebaeude.filter((g) => g.art === 'kontor' && (g.besitzer === 0 || g.besitzer === 2));
    for (const z of ziele) {
      const k = neuesSchiff(s, 1, 'kriegsschiff', z.hafen);
      k.angriff = z.id;
      z.beschuss = WERTE.kampf.kontorWiderstand - 1;
    }
    schiffeTakt(s);
    expect(ziele.filter((z) => z.besitzer === 1)).toHaveLength(1);
    expect(s.letzteBotEroberung).toBe(s.takt);
    const rest = ziele.find((z) => z.besitzer !== 1)!;
    s.takt += WERTE.kampf.botAbstand;
    const k = neuesSchiff(s, 1, 'kriegsschiff', rest.hafen);
    k.angriff = rest.id;
    schiffeTakt(s);
    expect(rest.besitzer).toBe(1);
  });
});

describe('Befund 11: Bot teilt den Frachtraum über den ganzen Umlauf', () => {
  it('alle Ladeaufträge zusammen passen in ein Schiff, und dieselbe Ware zählt über die Halte weiter', () => {
    const s = neuesSpiel({ saat: 7, bots: 1, kampf: false });
    const heimat = s.spieler[1].heimat;
    s.spieler[1].taler = 5000;
    const kolonien: number[] = [];
    for (let n = 0; n < 2; n++) {
      s.inseln[heimat].lager.holz = 40;
      s.inseln[heimat].lager.bretter = 40;
      const k = kontorplatzAufFreierInsel(s, 1);
      expect(befehl(s, 1, { art: 'bauen', gebaeude: 'kontor', x: k.x, y: k.y }).ok).toBe(true);
      s.inseln[k.insel].lager.holz = 30;
      s.inseln[k.insel].lager.bretter = 30;
      kolonien.push(k.insel);
    }
    baueMitStrasse(s, 1, 'weizenfeld', kolonien[0]);
    baueMitStrasse(s, 1, 'weizenfeld', kolonien[1]);
    baueMitStrasse(s, 1, 'schaffarm', kolonien[1]);
    sicher(s);
    pflegeRouten(s, 1, lage(s, 1));
    const route = s.schiffe.find((x) => x.besitzer === 1 && x.route)!.route!;
    const hoechste = new Map<string, number>();
    for (const h of route.halte) for (const l of h.laden) hoechste.set(l.ware, Math.max(hoechste.get(l.ware) ?? 0, l.menge));
    let summe = 0;
    for (const m of hoechste.values()) summe += m;
    expect(summe).toBeLessThanOrEqual(SCHIFFE.handelsschiff.laderaum);
    const weizen = route.halte.filter((h) => h.insel !== heimat).map((h) => h.laden.find((l) => l.ware === 'weizen')?.menge ?? 0);
    expect(weizen[1]).toBeGreaterThan(weizen[0]);
    // Volle Kolonien bekommen keine Baustoffe.
    for (const h of route.halte.slice(1)) expect(h.entladen.filter((w) => (BAUSTOFFE as readonly string[]).includes(w))).toEqual([]);
  });
});

describe('Befunde 13, 14, 17: Eingänge von außen und Wegsuche', () => {
  it('13: strassenweg lehnt Bruchzahlen und Riesenwege ab, statt endlos zu laufen', () => {
    expect(strassenweg([0, 0], [1.5, 0])).toEqual([]);
    expect(strassenweg([0, 0], [Infinity, 0])).toEqual([]);
    expect(strassenweg([0, 0], [5000, 0])).toEqual([]);
    expect(strassenweg([0, 0], [3, 1])).toHaveLength(5);
  });

  it('14: geerbte Namen sind keine Gebäude', () => {
    const s = allein();
    const k = s.gebaeude[0];
    expect(befehl(s, 0, { art: 'bauen', gebaeude: 'constructor' as never, x: k.x, y: k.y })).toEqual({ ok: false, grund: 'unbekanntes_gebaeude' });
    expect(befehl(s, 0, { art: 'bauen' } as never)).toEqual({ ok: false, grund: 'unbekanntes_gebaeude' });
    expect(pruefeBauen(s, 0, 'toString' as never, k.x, k.y)).toEqual({ ok: false, grund: 'unbekanntes_gebaeude' });
  });

  it('17: wiederverwendete Arbeitsfelder liefern dieselben Wege wie frische', () => {
    const s = allein(31);
    const a = s.gebaeude.find((g) => g.art === 'kontor')!.hafen;
    const kolonie = kontorplatzAufFreierInsel(s, 0);
    befehl(s, 0, { art: 'bauen', gebaeude: 'kontor', x: kolonie.x, y: kolonie.y });
    const c = s.gebaeude.find((g) => g.art === 'kontor' && g.insel === kolonie.insel)!.hafen;
    const erst = wasserweg(s.karte, a, c);
    expect(erst).not.toBeNull();
    wasserweg(s.karte, c, a);
    expect(wasserweg(s.karte, a, c)).toEqual(erst);
  });
});

describe('Befund 15: Warten auf Platz nur, solange allein der Platz fehlt', () => {
  it('ein Haus ohne Versorgung wartet nicht mehr auf Platz', () => {
    const s = allein();
    const id = baueMitStrasse(s, 0, 'huette');
    const h = s.gebaeude.find((g) => g.id === id)!;
    h.haus!.wartetAufPlatz = true;
    h.haus!.zaehler = 0;
    takt(s, 1);
    expect(h.haus!.wartetAufPlatz).toBe(false);
    expect(sichtFuer(s, 0).gebaeude.find((g) => g.id === id)!.haus!.wartetAufPlatz).toBe(false);
  });
});

describe('Befund 16: Kartendelta gehört zum Stand', () => {
  it('nach einem Laden kommt „alles neu“, auch bei gleicher Version', () => {
    const s = allein();
    const a = sichtFuer(s, 0);
    const cursor = { kennung: a.kartenKennung, version: a.kartenVersion };
    expect(sichtFuer(s, 0, cursor).kartenAenderungen).toEqual([]);
    const geladen = laden(speichern(s));
    expect(geladen.kartenVersion).toBe(s.kartenVersion);
    expect(sichtFuer(geladen, 0, cursor).kartenAenderungen).toBeNull();
    expect(sichtFuer(s, 0, s.kartenVersion + 5).kartenAenderungen).toBeNull();
  });
});

describe('Befund 10 und Balance: Fruchtbarkeiten und Inseln', () => {
  for (const saat of [1, 7, 13, 21, 99, 2026, 123456]) {
    it(`Saat ${saat}: jede Kettenfrucht auf zwei freien Inseln mit Kontor- und Betriebsplatz`, () => {
      const w = erzeugeWelt(saat);
      for (const f of FRUCHTBARKEITEN.filter((x) => x !== 'lehm')) {
        const passend = w.inseln.filter((i) => {
          if (i.startinsel || !i.fruchtbarkeiten.includes(f)) return false;
          const p = bauplaetze(w.karte.boden, w.karte.insel, i);
          return p.kontor && (f === 'gold' || f === 'erz' ? p.mine : p.flach);
        });
        expect(passend.length, f).toBeGreaterThanOrEqual(2);
      }
    });
  }

  it('Bots lassen dem Menschen je fehlender Frucht eine freie Insel', () => {
    const s = neuesSpiel({ saat: 13, bots: 1, kampf: false });
    const hopfen = s.inseln.filter((i) => i.besitzer < 0 && i.fruchtbarkeiten.includes('hopfen'));
    expect(hopfen.length).toBeGreaterThanOrEqual(2);
    for (const i of hopfen.slice(1)) i.besitzer = 1;
    expect(laesstMenschenPlatz(s, hopfen[0].id)).toBe(false);
    // Hat der Mensch selbst Hopfen, darf der Bot die letzte nehmen.
    hopfen[1].besitzer = 0;
    expect(laesstMenschenPlatz(s, hopfen[0].id)).toBe(true);
    expect(fairerAnteil(s)).toBe(Math.ceil(s.inseln.length / 2));
  });

  it('spielt auf Platz 0 ein Bot (Beispielstand), bleibt es der Platz des Menschen', () => {
    // Am 29.11.2026 galt dort niemand als Mensch, und die anderen Bots nahmen
    // beide Wein- und beide Erzinseln — der Platz blieb bei den Bürgern stehen.
    const s = neuesSpiel({ saat: 21, bots: 2, kampf: false });
    s.spieler[0].bot = { staerke: 'schwer', naechsteHandlung: 1, naechsterAngriff: Number.MAX_SAFE_INTEGER };
    const wein = s.inseln.filter((i) => i.besitzer < 0 && i.fruchtbarkeiten.includes('wein'));
    expect(wein.length).toBeGreaterThanOrEqual(2);
    for (const i of wein.slice(1)) i.besitzer = 1;
    expect(laesstMenschenPlatz(s, wein[0].id, 2)).toBe(false);
    // Der Platz selbst darf die freigehaltene Insel nehmen.
    expect(laesstMenschenPlatz(s, wein[0].id, 0)).toBe(true);
  });
});

describe('Balance: Geld hat späte Verwendung', () => {
  it('Aufstieg zu Kaufleuten kostet Taler und wartet, bis sie da sind', () => {
    const s = allein();
    const id = baueMitStrasse(s, 0, 'huette');
    const h = s.gebaeude.find((g) => g.id === id)!;
    h.art = 'fachwerkhaus';
    h.haus!.stufe = 'buerger';
    const lager = s.inseln[h.insel].lager;
    Object.assign(lager, { bretter: 10, ziegel: 10, werkzeug: 10 });
    const stufen = () => s.spieler.map(() => [0, 0, 0, 0]);
    s.spieler[0].taler = 400;
    steigeAuf(s, h, stufen());
    expect(h.haus!.stufe).toBe('buerger');
    s.spieler[0].taler = 600;
    steigeAuf(s, h, stufen());
    expect(h.haus!.stufe).toBe('kaufleute');
    expect(s.spieler[0].taler).toBe(100);
  });

  it('knappe Luxuswaren sind beim Händler teurer, der Verkaufserlös bleibt', () => {
    expect(kaufpreis('wein')).toBe(Math.ceil(22 * WERTE.haendler.luxusKaufAufschlag));
    expect(kaufpreis('fisch')).toBe(Math.ceil(6 * WERTE.haendler.kaufAufschlag));
    expect(verkaufpreis('wein')).toBe(Math.floor(22 * WERTE.haendler.verkaufAbschlag));
  });
});
