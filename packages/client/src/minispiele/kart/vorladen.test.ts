/**
 * Vorladen fürs Kartrennen (vorladen.ts): Was in der Ladeliste steht, muss es
 * geben, und was jede Strecke braucht, kommt zuerst — auch ohne Strecke.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import LADELISTE from './ladeliste.json';
import { gemeinsameDateien, streckenDateien, vorladeliste } from './vorladen';

// Wie App.pakete.test.ts: vitest läuft im Paketordner.
const PUBLIC = resolve(process.cwd(), 'public');
const STRECKEN = ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk', 'burgnacht', 'sofie', 'weihnachtsmarkt', 'eisberg', 'goettingen'];

afterEach(() => localStorage.removeItem('brauweg.kart.ladeliste'));

describe('ladeliste.json', () => {
  it('kennt jede Strecke des Moduls in beiden Stufen', () => {
    for (const s of STRECKEN) {
      const eintrag = (LADELISTE as Record<string, { normal?: string[]; hd?: string[] }>)[s];
      expect(eintrag?.normal?.length, s).toBeGreaterThan(20);
      expect(eintrag?.hd?.length, s).toBeGreaterThan(20);
    }
  });

  // Wird ein Modell umbenannt oder gelöscht, liefe das Vorladen sonst still in 404 — und die Bühne lüde den Ersatz erst am Start.
  it('nennt nur Dateien, die es unter public/ gibt', () => {
    const fehlt = Object.values(LADELISTE as Record<string, Record<string, string[]>>)
      .flatMap((stufen) => Object.values(stufen).flat())
      .filter((url) => !existsSync(join(PUBLIC, url)));
    expect(fehlt).toEqual([]);
  });

  it('Handy lädt keine HD-Fassung, ultra lädt sie', () => {
    for (const s of STRECKEN) {
      expect(streckenDateien(s, 'normal').filter((u) => u.endsWith('_hd.glb')), s).toEqual([]);
      expect(streckenDateien(s, 'hd').some((u) => u.endsWith('_hd.glb')), s).toBe(true);
    }
  });
});

describe('vorladeliste', () => {
  it('ohne Strecke nur das Gemeinsame: Kart, Fahrer, Items — keine Welt', () => {
    const gemeinsam = gemeinsameDateien('normal');
    expect(gemeinsam).toContain('/kart/kart.glb');
    expect(gemeinsam).toContain('/kart/fahrer/basis.glb');
    expect(gemeinsam).toContain('/kart/items/modelle/qualle.glb');
    expect(gemeinsam.some((u) => u.startsWith('/kart/wolke/') || u.startsWith('/kart/bucht/') || u.startsWith('/kart/berg/'))).toBe(false);
    expect(vorladeliste(null, 'normal')).toEqual(gemeinsam);
  });

  it('mit Strecke: erst das Gemeinsame, dann die Welt, jede Datei einmal', () => {
    const liste = vorladeliste('bergwerk', 'normal');
    const gemeinsam = gemeinsameDateien('normal');
    expect(liste.slice(0, gemeinsam.length)).toEqual(gemeinsam);
    expect(liste).toContain('/kart/berg/modelle/felsnadel.glb');
    expect(new Set(liste).size).toBe(liste.length);
  });

  it('nimmt dazu, was die Bühne im Gerät mitgeschnitten hat (neue Modelle vor dem nächsten Listenstand)', () => {
    localStorage.setItem('brauweg.kart.ladeliste', JSON.stringify({ 'bergwerk|normal': ['/kart/berg/modelle/neu.glb', 'kaputt', '/kart/kart.glb'] }));
    const liste = vorladeliste('bergwerk', 'normal');
    expect(liste).toContain('/kart/berg/modelle/neu.glb');
    expect(liste).not.toContain('kaputt');
    expect(liste.filter((u) => u === '/kart/kart.glb')).toHaveLength(1);
  });

  it('übersteht einen kaputten Gerätespeicher', () => {
    localStorage.setItem('brauweg.kart.ladeliste', '{kaputt');
    expect(vorladeliste('burghof', 'normal').length).toBeGreaterThan(20);
  });
});
