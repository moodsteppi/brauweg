// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { WERTE } from './katalog';
import { befehl, neuesSpiel, sichtFuer, takt } from './index';
import { mitte } from './abgeleitet';
import { baumfaehig, baeumeBei, pruefeAufforsten } from './wald';
import { baueMitStrasse } from './testhilfe';
import type { Spielstand } from './typen';

function allein(): Spielstand {
  return neuesSpiel({ saat: 21, bots: 0, kampf: false });
}

function baeumeGesamt(s: Spielstand): number {
  let n = 0;
  for (let i = 0; i < s.karte.baum.length; i++) n += s.karte.baum[i];
  return n;
}

describe('Wald', () => {
  it('der Holzfäller fällt je Holz einen Baum, und die Bühne erfährt es', () => {
    const s = allein();
    const id = baueMitStrasse(s, 0, 'holzfaeller');
    const hf = s.gebaeude.find((g) => g.id === id)!;
    const vorher = baeumeBei(s, hf, WERTE.waldReichweite);
    const lager = s.inseln[s.spieler[0].heimat].lager;
    // Der Startvorrat füllt das Kontor schon bis zur Grenze; dann ruht der Holzfäller.
    lager.holz = 0;
    const holz = lager.holz;
    const version = s.kartenVersion;
    // Das Nachwachsen ausschalten, damit die Rechnung aufgeht.
    const proben = WERTE.wald.nachwuchsProben;
    WERTE.wald.nachwuchsProben = 0;
    try {
      takt(s, 3 * 60);
    } finally {
      WERTE.wald.nachwuchsProben = proben;
    }
    const geholt = lager.holz - holz;
    expect(geholt).toBeGreaterThan(0);
    expect(baeumeBei(s, hf, WERTE.waldReichweite)).toBe(vorher - geholt);
    const aenderungen = sichtFuer(s, 0, version).kartenAenderungen!;
    expect(aenderungen.length).toBeGreaterThanOrEqual(geholt);
    for (const f of aenderungen) expect(s.karte.baum[f]).toBe(0);
  });

  it('ohne Wald steht der Holzfäller still, im lichten Wald arbeitet er langsamer', () => {
    const s = allein();
    const id = baueMitStrasse(s, 0, 'holzfaeller');
    const hf = s.gebaeude.find((g) => g.id === id)!;
    const [cx, cy] = mitte(hf);
    const k = s.karte;
    // Alles bis auf drei Bäume roden.
    let rest = 3;
    for (let y = Math.floor(cy - 6); y <= cy + 6; y++) {
      for (let x = Math.floor(cx - 6); x <= cx + 6; x++) {
        const i = y * k.breite + x;
        if (!k.baum[i]) continue;
        if (rest > 0 && (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= 16) rest -= 1;
        else k.baum[i] = 0;
      }
    }
    const proben = WERTE.wald.nachwuchsProben;
    WERTE.wald.nachwuchsProben = 0;
    const lager = s.inseln[s.spieler[0].heimat].lager;
    lager.holz = 0;
    try {
      const holz = lager.holz;
      // Vor dem ersten Holz (15 s ÷ 0,3 = 50 s) stehen noch alle drei Bäume.
      takt(s, 40);
      expect(sichtFuer(s, 0).gebaeude.find((g) => g.id === id)!.waldTempo).toBeCloseTo(0.3, 5);
      // 50 + 75 + 150 Sekunden: Je lichter der Wald, desto langsamer.
      takt(s, 7 * 60);
      // Drei Bäume, drei Holz — dann ist Schluss.
      expect(lager.holz - holz).toBe(3);
      expect(baeumeBei(s, hf, WERTE.waldReichweite)).toBe(0);
      const danach = lager.holz;
      takt(s, 3 * 60);
      expect(lager.holz).toBe(danach);
      expect(sichtFuer(s, 0).gebaeude.find((g) => g.id === id)!.arbeitet).toBe(false);
    } finally {
      WERTE.wald.nachwuchsProben = proben;
    }
  });

  it('Wald wächst von selbst nach, nur am Waldrand und nicht auf Straßen oder Gebäuden', () => {
    const s = allein();
    const vorher = baeumeGesamt(s);
    const version = s.kartenVersion;
    takt(s, 10 * 60);
    expect(baeumeGesamt(s)).toBeGreaterThan(vorher);
    const neu = sichtFuer(s, 0, version).kartenAenderungen!;
    expect(neu.length).toBeGreaterThan(0);
    const k = s.karte;
    for (const i of neu) {
      expect(k.strasse[i]).toBe(0);
      expect(k.belegt[i]).toBe(0);
    }
  });

  it('der Förster pflanzt in seinem Umkreis', () => {
    const s = allein();
    const id = baueMitStrasse(s, 0, 'foerster');
    const f = s.gebaeude.find((g) => g.id === id)!;
    const proben = WERTE.wald.nachwuchsProben;
    WERTE.wald.nachwuchsProben = 0;
    try {
      const vorher = baeumeBei(s, f, 5);
      takt(s, 5 * 60);
      // 20 Pflanzungen in 5 Minuten, ein paar Würfe gehen daneben.
      expect(baeumeBei(s, f, 5) - vorher).toBeGreaterThanOrEqual(12);
    } finally {
      WERTE.wald.nachwuchsProben = proben;
    }
  });

  it('`aufforsten` setzt Bäume in Reichweite eines Försters, gegen Taler', () => {
    const s = allein();
    const k = s.karte;
    const ohne = (() => {
      for (let i = 0; i < k.baum.length; i++) if (k.insel[i] === s.spieler[0].heimat && baumfaehig(s, i) && s.abgeleitet.einfluss[0][i]) return i;
      return -1;
    })();
    expect(befehl(s, 0, { art: 'aufforsten', felder: [[ohne % 256, Math.floor(ohne / 256)]] })).toEqual({ ok: false, grund: 'kein_foerster' });
    const id = baueMitStrasse(s, 0, 'foerster');
    const [cx, cy] = mitte(s.gebaeude.find((g) => g.id === id)!);
    const felder: [number, number][] = [];
    for (let y = Math.floor(cy - 4); y <= cy + 4; y++) {
      for (let x = Math.floor(cx - 4); x <= cx + 4; x++) {
        const i = y * k.breite + x;
        if (baumfaehig(s, i) && s.abgeleitet.einfluss[0][i] && (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= 25) felder.push([x, y]);
      }
    }
    expect(felder.length).toBeGreaterThan(3);
    const taler = s.spieler[0].taler;
    const version = s.kartenVersion;
    const r = befehl(s, 0, { art: 'aufforsten', felder: felder.slice(0, 4) });
    expect(r).toEqual({ ok: true, id: 4 });
    expect(s.spieler[0].taler).toBe(taler - 4 * WERTE.wald.pflanzKosten);
    for (const [x, y] of felder.slice(0, 4)) expect(k.baum[y * k.breite + x]).toBe(1);
    expect(sichtFuer(s, 0, version).kartenAenderungen).toEqual(felder.slice(0, 4).map(([x, y]) => y * 256 + x).sort((a, b) => a - b));
  });
  it('pruefeAufforsten nennt Felder und Preis, ohne zu pflanzen', () => {
    const s = allein();
    const id = baueMitStrasse(s, 0, 'foerster');
    const f = s.gebaeude.find((g) => g.id === id)!;
    const [cx, cy] = mitte(f);
    const felder: [number, number][] = [];
    for (let y = Math.floor(cy - 3); y <= cy + 3; y++) for (let x = Math.floor(cx - 3); x <= cx + 3; x++) felder.push([x, y]);
    const baeume = baeumeGesamt(s);
    const p = pruefeAufforsten(s, 0, felder);
    expect(p.grund).toBeNull();
    expect(p.neu.length).toBeGreaterThan(0);
    for (const i of p.neu) expect(baumfaehig(s, i)).toBe(true);
    expect(p.preis).toBe(p.neu.length * WERTE.wald.pflanzKosten);
    expect(baeumeGesamt(s)).toBe(baeume);
    expect(befehl(s, 0, { art: 'aufforsten', felder })).toEqual({ ok: true, id: p.neu.length });
    expect(baeumeGesamt(s)).toBe(baeume + p.neu.length);
    // Weit weg vom Förster pflanzt niemand.
    expect(pruefeAufforsten(s, 0, [[2, 2]]).grund).toBe('kein_foerster');
  });
});
