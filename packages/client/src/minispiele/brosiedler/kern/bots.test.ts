// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { WAREN } from './katalog';
import { befehl, neuesSpiel, sichtFuer, takt } from './index';
import { fairerAnteil } from './bots';
import { kontorplatzAufFreierInsel } from './testhilfe';
import botQuelle from './bots.ts?raw';

describe('Bot-Siedler', () => {
  it('baut in 30 Spielminuten eine Siedlung mit Bürgern', () => {
    const s = neuesSpiel({ saat: 7, bots: 1, staerke: 'mittel', kampf: false });
    takt(s, 30 * 60);
    const sicht = sichtFuer(s, 1);
    expect(sicht.eigen.bewohner.buerger).toBeGreaterThan(0);
    expect(sicht.eigen.bewohnerGesamt).toBeGreaterThanOrEqual(30);
    const arten = new Set(s.gebaeude.filter((g) => g.besitzer === 1).map((g) => g.art));
    for (const a of ['marktplatz', 'kapelle', 'fischer', 'mosterei', 'holzfaeller', 'saegewerk']) expect(arten.has(a as never)).toBe(true);
    // Alles, was er baut, hängt am Netz.
    for (const g of sicht.gebaeude.filter((x) => x.besitzer === 1 && !x.haus)) expect(g.angeschlossen).toBe(true);
  });

  it('alle drei Stärken und drei Bots gleichzeitig: jeder wächst, kein Lager wird negativ', () => {
    for (const staerke of ['leicht', 'mittel', 'schwer'] as const) {
      const s = neuesSpiel({ saat: 13, bots: 3, staerke, kampf: true });
      for (let m = 0; m < 25; m++) {
        takt(s, 60);
        for (const insel of s.inseln) for (const w of WAREN) expect(insel.lager[w]).toBeGreaterThanOrEqual(0);
      }
      for (let p = 1; p <= 3; p++) expect(sichtFuer(s, p).eigen.bewohnerGesamt).toBeGreaterThan(10);
    }
  });

  it('Eroberungen sind gedämpft, und der Mensch bleibt vor Stufe 3 unbehelligt', () => {
    const s = neuesSpiel({ saat: 13, bots: 3, staerke: 'schwer', kampf: true });
    const kolonie = kontorplatzAufFreierInsel(s, 0);
    expect(befehl(s, 0, { art: 'bauen', gebaeude: 'kontor', x: kolonie.x, y: kolonie.y }).ok).toBe(true);
    takt(s, 120 * 60);
    const eroberungen = s.ereignisse.filter((e) => e.art === 'insel_erobert');
    expect(eroberungen.length).toBeLessThanOrEqual(4);
    expect(s.inseln[kolonie.insel].besitzer).toBe(0);
    // Kein Bot hält mehr als seinen fairen Anteil, und jede Kettenfrucht, die
    // der Mensch nicht hat, liegt noch auf einer freien Insel.
    for (let p = 1; p <= 3; p++) expect(s.inseln.filter((i) => i.besitzer === p).length).toBeLessThanOrEqual(fairerAnteil(s));
    for (const f of ['obst', 'hopfen', 'wein', 'gold', 'erz'] as const) {
      if (s.inseln.some((i) => i.besitzer === 0 && i.fruchtbarkeiten.includes(f))) continue;
      expect(s.inseln.some((i) => i.besitzer < 0 && i.fruchtbarkeiten.includes(f)), f).toBe(true);
    }
    // Keine Insel wechselt binnen einer Stunde zweimal den Besitzer.
    const jeInsel = new Map<number, number[]>();
    for (const e of eroberungen) jeInsel.set(Number(e.daten.insel), [...(jeInsel.get(Number(e.daten.insel)) ?? []), e.takt]);
    for (const takte of jeInsel.values()) for (let i = 1; i < takte.length; i++) expect(takte[i] - takte[i - 1]).toBeGreaterThanOrEqual(3600);
  }, 120000);

  it('Hopfen und Trauben fahren mit Vorrang, Überschuss geht per Auftrag an den Händler', () => {
    const s = neuesSpiel({ saat: 7, bots: 1, staerke: 'mittel', kampf: false });
    let vorrang = false;
    for (let m = 0; m < 110 && !vorrang; m++) {
      takt(s, 60);
      for (const sch of s.schiffe.filter((x) => x.besitzer === 1 && x.route)) {
        for (const h of sch.route!.halte) {
          const waren = h.laden.map((l) => l.ware);
          const erste = waren.findIndex((w) => w === 'hopfen' || w === 'trauben');
          if (erste < 0) continue;
          // Die Vorrangware steht vor allen anderen Ladungen der Kolonie.
          expect(waren.slice(0, erste).every((w) => w === 'hopfen' || w === 'trauben')).toBe(true);
          vorrang = true;
        }
      }
    }
    expect(vorrang).toBe(true);
    expect(s.spieler[1].handelsauftraege.some((a) => a.richtung === 'verkaufen')).toBe(true);
  }, 60000);

  it('spielt nur über `befehl`', () => {
    // Keine Sonderrechte (Plan, Abschnitt 5): Der Bot ruft keine der inneren
    // Funktionen, die ohne Prüfung bauen, zahlen oder Taler buchen.
    expect(botQuelle).toContain("from './befehle'");
    expect(botQuelle).not.toMatch(/neuesGebaeude|bezahle\(|\.taler\s*[-+]?=[^=]|\.lager\[[^\]]+\]\s*[-+]?=[^=]|\.besitzer\s*=[^=]/);
  });
});
