// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { BERG, HUEGEL, WASSER, WIESE } from './katalog';
import { befehl, neuesSpiel, pruefeBauen, pruefeStrasse, reichweiteVon, sichtFuer, takt } from './index';
import { imEinfluss, mitte } from './abgeleitet';
import { baueMitStrasse, erstbesterPlatz, kontorplatzAufFreierInsel } from './testhilfe';
import type { Spielstand } from './typen';

function spiel(): Spielstand {
  return neuesSpiel({ saat: 11, bots: 1, kampf: true });
}

/** Ein Platz im eigenen Einfluss, an dem `pruef` für die Grundfläche n × n gilt. */
function sucheFeld(s: Spielstand, n: number, pruef: (x: number, y: number) => boolean): [number, number] {
  const insel = s.inseln[s.spieler[0].heimat];
  const k = s.karte;
  for (let y = insel.y0; y <= insel.y1; y++) {
    for (let x = insel.x0; x <= insel.x1; x++) {
      let frei = true;
      for (let dy = 0; dy < n && frei; dy++) {
        for (let dx = 0; dx < n && frei; dx++) {
          const i = (y + dy) * k.breite + x + dx;
          if (k.insel[i] !== insel.id || k.boden[i] !== WIESE || k.belegt[i] || k.strasse[i] || !imEinfluss(s, 0, i)) frei = false;
        }
      }
      if (frei && pruef(x, y)) return [x, y];
    }
  }
  throw new Error('kein Feld gefunden');
}

describe('Lageregeln', () => {
  it('Fischer nur am Ufer', () => {
    const s = spiel();
    const k = s.karte;
    const [x, y] = sucheFeld(s, 2, (x, y) => {
      for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 2; dx++) if (k.boden[(y + dy) * k.breite + x + dx] === WASSER) return false;
      return true;
    });
    expect(pruefeBauen(s, 0, 'fischer', x, y)).toEqual({ ok: false, grund: 'kein_ufer' });
    const ufer = erstbesterPlatz(s, 0, 'fischer', s.spieler[0].heimat);
    expect(ufer).not.toBeNull();
  });

  it('Bauen nur im Einflussgebiet', () => {
    const s = spiel();
    const insel = s.inseln[s.spieler[0].heimat];
    const k = s.karte;
    let draussen: [number, number] | null = null;
    for (let y = insel.y0; y <= insel.y1 && !draussen; y++) {
      for (let x = insel.x0; x <= insel.x1 && !draussen; x++) {
        const i = y * k.breite + x;
        if (k.insel[i] === insel.id && k.boden[i] === WIESE && !k.baum[i] && !imEinfluss(s, 0, i)) draussen = [x, y];
      }
    }
    expect(draussen).not.toBeNull();
    expect(pruefeBauen(s, 0, 'huette', draussen![0], draussen![1])).toEqual({ ok: false, grund: 'einfluss' });
  });

  it('Lagerhaus und Marktplatz dürfen hinaus, wenn ihr Kreis ans Gebiet anschließt', () => {
    // Robin, Testrunde 05.12.2026: „kann man auch außerhalb der aktuellen Reichweite platzieren, um groß zu erweitern“.
    const s = spiel();
    const insel = s.inseln[s.spieler[0].heimat];
    const k = s.karte;
    const frei = (x: number, y: number, n: number): boolean => {
      for (let dy = 0; dy < n; dy++) {
        for (let dx = 0; dx < n; dx++) {
          const i = (y + dy) * k.breite + x + dx;
          if (k.insel[i] !== insel.id || k.boden[i] !== WIESE || k.belegt[i] || k.strasse[i] || k.baum[i] || imEinfluss(s, 0, i)) return false;
        }
      }
      return true;
    };
    let nah: [number, number] | null = null;
    for (let y = insel.y0; y <= insel.y1 && !nah; y++) {
      for (let x = insel.x0; x <= insel.x1 && !nah; x++) {
        if (frei(x, y, 2) && pruefeBauen(s, 0, 'lagerhaus', x, y, false).ok) nah = [x, y];
      }
    }
    expect(nah).not.toBeNull();
    // Eine Hütte bleibt drinnen.
    expect(pruefeBauen(s, 0, 'huette', nah![0], nah![1], false)).toEqual({ ok: false, grund: 'einfluss' });
    // Ganz ohne Anschluss (kein Einfluss im eigenen Kreis) geht es nicht.
    const fern = Array.from({ length: k.breite * k.hoehe }, (_, i) => i).find((i) => {
      const x = i % k.breite;
      const y = Math.floor(i / k.breite);
      if (!frei(x, y, 2)) return false;
      for (let yy = Math.max(0, y - 20); yy <= Math.min(k.hoehe - 1, y + 21); yy++) {
        for (let xx = Math.max(0, x - 20); xx <= Math.min(k.breite - 1, x + 21); xx++) {
          if (imEinfluss(s, 0, yy * k.breite + xx)) return false;
        }
      }
      return true;
    });
    if (fern !== undefined) {
      expect(pruefeBauen(s, 0, 'lagerhaus', fern % k.breite, Math.floor(fern / k.breite), false).ok).toBe(false);
    }
  });

  it('Fruchtbarkeit: kein Hopfen auf der Startinsel, Obst schon', () => {
    const s = spiel();
    s.spieler[0].hoechsteStufe = 1;
    const [x, y] = sucheFeld(s, 2, () => true);
    expect(pruefeBauen(s, 0, 'hopfengarten', x, y)).toEqual({ ok: false, grund: 'fruchtbarkeit' });
    expect(pruefeBauen(s, 0, 'obstgarten', x, y).ok).toBe(true);
  });

  it('Stufe: Brauerei erst mit Bürgern, Wachturm erst mit Kaufleuten und nur mit Kampf', () => {
    const s = spiel();
    const [x, y] = sucheFeld(s, 2, () => true);
    expect(pruefeBauen(s, 0, 'brauerei', x, y)).toEqual({ ok: false, grund: 'stufe_fehlt' });
    s.spieler[0].hoechsteStufe = 2;
    const ohneKampf = neuesSpiel({ saat: 11, bots: 1, kampf: false });
    ohneKampf.spieler[0].hoechsteStufe = 2;
    expect(pruefeBauen(ohneKampf, 0, 'wachturm', x, y)).toEqual({ ok: false, grund: 'kampf_aus' });
  });

  it('Minen brauchen einen Berg, Holzfäller Wald, Sandgruben Strand', () => {
    const s = spiel();
    s.spieler[0].hoechsteStufe = 2;
    const k = s.karte;
    const [x, y] = sucheFeld(s, 2, (x, y) => {
      const r = pruefeBauen(s, 0, 'holzfaeller', x, y);
      return !r.ok && r.grund === 'kein_wald';
    });
    // Erst die Fruchtbarkeit, dann der Berg: Die Startinsel hat kein Erz.
    expect(pruefeBauen(s, 0, 'erzmine', x, y)).toEqual({ ok: false, grund: 'fruchtbarkeit' });
    expect(pruefeBauen(s, 0, 'holzfaeller', x, y)).toEqual({ ok: false, grund: 'kein_wald' });
    expect(pruefeBauen(s, 0, 'sandgrube', x, y)).toEqual({ ok: false, grund: 'kein_strand' });
    // Auf einer Erzinsel ohne Bergnachbarn: kein Berg.
    const erz = s.inseln.find((i) => i.fruchtbarkeiten.includes('erz'))!;
    s.inseln[erz.id].besitzer = 0;
    let ohneBerg: [number, number] | null = null;
    for (let yy = erz.y0; yy <= erz.y1 && !ohneBerg; yy++) {
      for (let xx = erz.x0; xx <= erz.x1 && !ohneBerg; xx++) {
        let ok = true;
        for (let dy = -1; dy <= 2 && ok; dy++) {
          for (let dx = -1; dx <= 2 && ok; dx++) {
            const i = (yy + dy) * k.breite + xx + dx;
            const innen = dx >= 0 && dx < 2 && dy >= 0 && dy < 2;
            if (innen && (k.insel[i] !== erz.id || k.boden[i] !== WIESE || k.belegt[i])) ok = false;
            if (!innen && k.boden[i] === BERG) ok = false;
          }
        }
        if (ok) ohneBerg = [xx, yy];
      }
    }
    // Einfluss dort künstlich, damit nur der Berg fehlt.
    const feld = s.abgeleitet.einfluss[0];
    for (let i = 0; i < feld.length; i++) if (k.insel[i] === erz.id) feld[i] = 1;
    expect(pruefeBauen(s, 0, 'erzmine', ohneBerg![0], ohneBerg![1])).toEqual({ ok: false, grund: 'kein_berg' });
    expect(erstbesterPlatz(s, 0, 'erzmine', erz.id)).not.toBeNull();
  });

  it('Hügel und Belegtes sind kein Bauplatz, Wasser ist kein Land', () => {
    const s = spiel();
    const kontor = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === 0)!;
    expect(pruefeBauen(s, 0, 'huette', kontor.x, kontor.y)).toEqual({ ok: false, grund: 'belegt' });
    const hafen = kontor.hafen;
    expect(pruefeBauen(s, 0, 'huette', hafen % 256, Math.floor(hafen / 256))).toEqual({ ok: false, grund: 'kein_land' });
    const k = s.karte;
    const fremd = s.inseln.find((i) => i.besitzer === 1)!;
    const fremdesFeld = (() => {
      for (let i = 0; i < k.boden.length; i++) if (k.insel[i] === fremd.id && k.boden[i] === WIESE && !k.belegt[i]) return i;
      return -1;
    })();
    expect(pruefeBauen(s, 0, 'huette', fremdesFeld % 256, Math.floor(fremdesFeld / 256))).toEqual({ ok: false, grund: 'fremde_insel' });
    const huegel = s.inseln.find((i) => !i.startinsel && i.besitzer < 0)!;
    for (let i = 0; i < k.boden.length; i++) {
      if (k.insel[i] === huegel.id && k.boden[i] === HUEGEL) {
        expect(pruefeBauen(s, 0, 'huette', i % 256, Math.floor(i / 256)).ok).toBe(false);
        break;
      }
    }
  });

  it('Kontor auf neuer Insel: braucht ein Schiff, kostet aus der Heimat, nimmt die Insel', () => {
    const s = spiel();
    const ziel = kontorplatzAufFreierInsel(s, 0);
    const taler = s.spieler[0].taler;
    const holz = s.inseln[s.spieler[0].heimat].lager.holz;
    const r = befehl(s, 0, { art: 'bauen', gebaeude: 'kontor', x: ziel.x, y: ziel.y });
    expect(r.ok).toBe(true);
    expect(s.inseln[ziel.insel].besitzer).toBe(0);
    expect(s.spieler[0].taler).toBe(taler - 300);
    expect(s.inseln[s.spieler[0].heimat].lager.holz).toBe(holz - 6);
    // Ohne Schiff geht es nicht.
    const t = spiel();
    t.schiffe = t.schiffe.filter((sch) => sch.besitzer !== 0);
    const z2 = kontorplatzAufFreierInsel(s, 0);
    expect(pruefeBauen(t, 0, 'kontor', z2.x, z2.y)).toEqual({ ok: false, grund: 'kein_schiff' });
  });
});

describe('Straßen, Abreißen, Stilllegen', () => {
  it('Straße kostet je neuem Feld, Abreißen gibt die Hälfte der Baustoffe', () => {
    const s = spiel();
    const insel = s.inseln[s.spieler[0].heimat];
    const kontor = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === 0)!;
    const [kx, ky] = mitte(kontor);
    const k = s.karte;
    const felder: [number, number][] = [];
    for (let r = 4; r < 12 && felder.length < 3; r++) {
      for (const [dx, dy] of [
        [r, 0],
        [-r, 0],
        [0, r],
        [0, -r],
      ]) {
        const x = Math.floor(kx + dx);
        const y = Math.floor(ky + dy);
        const i = y * k.breite + x;
        if (k.insel[i] === insel.id && k.boden[i] === WIESE && !k.belegt[i] && !k.strasse[i] && imEinfluss(s, 0, i) && felder.length < 3) felder.push([x, y]);
      }
    }
    const taler = s.spieler[0].taler;
    const version = s.kartenVersion;
    const r = befehl(s, 0, { art: 'strasse', felder });
    expect(r).toEqual({ ok: true, id: felder.length });
    expect(s.spieler[0].taler).toBe(taler - felder.length * 2);
    expect(s.kartenVersion).toBeGreaterThan(version);
    const sicht = sichtFuer(s, 0, version);
    expect(sicht.kartenAenderungen).toEqual(expect.arrayContaining(felder.map(([x, y]) => y * 256 + x)));
    // Zweimal dieselben Felder: nichts mehr zu tun.
    expect(befehl(s, 0, { art: 'strasse', felder })).toEqual({ ok: false, grund: 'keine_strasse' });

    const id = baueMitStrasse(s, 0, 'saegewerk');
    const holz = insel.lager.holz;
    expect(befehl(s, 0, { art: 'abreissen', id })).toEqual({ ok: true });
    expect(insel.lager.holz).toBe(holz + 2);
    expect(befehl(s, 0, { art: 'abreissen', id })).toEqual({ ok: false, grund: 'nicht_gefunden' });
    expect(befehl(s, 0, { art: 'abreissen', id: kontor.id })).toEqual({ ok: false, grund: 'kontor_letztes' });
  });

  it('Stilllegen hält den Betrieb an und halbiert den Unterhalt', () => {
    const s = spiel();
    const id = baueMitStrasse(s, 0, 'holzfaeller');
    expect(befehl(s, 0, { art: 'stilllegen', id, still: true })).toEqual({ ok: true });
    const holz = s.inseln[s.spieler[0].heimat].lager.holz;
    s.spieler[1].bot = null; // Der Bot soll hier nichts verändern.
    takt(s, 60);
    const sicht = sichtFuer(s, 0);
    expect(sicht.gebaeude.find((g) => g.id === id)!.stillgelegt).toBe(true);
    expect(s.inseln[s.spieler[0].heimat].lager.holz).toBe(holz);
    const kontor = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === 0)!;
    expect(befehl(s, 0, { art: 'stilllegen', id: kontor.id, still: true })).toEqual({ ok: false, grund: 'kein_betrieb' });
    expect(befehl(s, 1, { art: 'stilllegen', id, still: false })).toEqual({ ok: false, grund: 'nicht_eigen' });
  });

  it('pruefeStrasse sagt dasselbe wie der Befehl, nur ohne Wirkung', () => {
    const s = spiel();
    const insel = s.inseln[s.spieler[0].heimat];
    const kontor = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === 0)!;
    const k = s.karte;
    // Ein Zug über freie Wiese und quer durch das Kontor: Das Kontor zählt als gesperrt.
    const [fx, fy] = sucheFeld(s, 1, () => true);
    const felder: [number, number][] = [[fx, fy], [kontor.x, kontor.y], [kontor.x + 1, kontor.y]];
    const p = pruefeStrasse(s, 0, felder);
    expect(p.neu).toEqual([fy * k.breite + fx]);
    expect(p.gesperrt.length).toBe(2);
    expect(p.preis).toBe(2);
    expect(p.grund).toBeNull();
    const taler = s.spieler[0].taler;
    const version = s.kartenVersion;
    expect(pruefeStrasse(s, 0, felder)).toEqual(p);
    expect(s.spieler[0].taler).toBe(taler);
    expect(s.kartenVersion).toBe(version);
    expect(befehl(s, 0, { art: 'strasse', felder })).toEqual({ ok: true, id: 1 });
    // Jetzt liegt dort Straße: nichts mehr zu tun, und liegende Straße gilt nicht als gesperrt.
    const nochmal = pruefeStrasse(s, 0, [[fx, fy]]);
    expect(nochmal).toEqual({ neu: [], gesperrt: [], preis: 0, grund: 'keine_strasse' });
    s.spieler[0].taler = 1;
    const [gx, gy] = sucheFeld(s, 1, (x, y) => x !== fx || y !== fy);
    expect(pruefeStrasse(s, 0, [[gx, gy]]).grund).toBe('taler');
    expect(insel.lager).toBeDefined();
  });

  it('reichweiteVon nennt die Zahlen, mit denen der Kern rechnet', () => {
    expect(reichweiteVon('marktplatz')).toBe(12);
    expect(reichweiteVon('kapelle')).toBe(10);
    expect(reichweiteVon('foerster')).toBe(5);
    expect(reichweiteVon('holzfaeller')).toBe(5);
    expect(reichweiteVon('wachturm')).toBe(6);
    expect(reichweiteVon('huette')).toBeNull();
    expect(reichweiteVon('kontor')).toBeNull();
  });

  it('unbekannte Befehle und Spieler werden sauber abgelehnt', () => {
    const s = spiel();
    expect(befehl(s, 7, { art: 'abreissen', id: 1 })).toEqual({ ok: false, grund: 'unbekannter_spieler' });
    expect(befehl(s, 0, { art: 'zaubern' } as never)).toEqual({ ok: false, grund: 'unbekannter_befehl' });
    expect(befehl(s, 0, { art: 'bauen', gebaeude: 'schloss' as never, x: 1, y: 1 })).toEqual({ ok: false, grund: 'unbekanntes_gebaeude' });
    expect(befehl(s, 0, { art: 'bauen', gebaeude: 'fachwerkhaus', x: 1, y: 1 })).toEqual({ ok: false, grund: 'nur_durch_aufstieg' });
  });
});
