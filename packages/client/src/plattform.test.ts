import { afterEach, describe, expect, it, vi } from 'vitest';

import { FUNKTIONEN, kann, stufe, type Funktion, type Plattform, type Stufe } from './plattform';

/*
 * Die Plattform-Liste (05.12.2026, Spur B des Android-Auftrags).
 *
 * Drei Proben:
 * 1. Die Tabelle bildet das Verhalten vom 05.12.2026 ab — Zeile für Zeile
 *    hier noch einmal ausgeschrieben. Wer einen Wert in plattform.ts ändert,
 *    ändert hier mit und trifft damit bewusst eine Produktentscheidung.
 * 2. Die Plattform kommt aus `BRAUWEG_APP.plattform`, alte iOS-Hüllen ohne
 *    das Feld sind `ios`.
 * 3. Neue `inApp`-Weichen fallen auf: Nur die Technik der Hülle darf es noch
 *    lesen. Eine neue Funktion gehört in die Tabelle.
 */

const SOLL: Record<Funktion, Readonly<Record<Plattform, Stufe>>> = {
  wuerfelglanz: { web: 'aus', ios: 'an', android: 'an' },
  partykiste: { web: 'an', ios: 'aus', android: 'aus' },
  shop: { web: 'an', ios: 'aus', android: 'aus' },
  edelsteine: { web: 'an', ios: 'aus', android: 'aus' },
  codeEinloesen: { web: 'an', ios: 'aus', android: 'aus' },
  appleAnmelden: { web: 'an', ios: 'an', android: 'aus' },
  googleAnmelden: { web: 'an', ios: 'aus', android: 'vorschau' },
  anbieterImBrowser: { web: 'an', ios: 'aus', android: 'aus' },
  mitteilungen: { web: 'aus', ios: 'an', android: 'an' },
  profilbildHochladen: { web: 'an', ios: 'aus', android: 'aus' },
  geburtstag: { web: 'an', ios: 'aus', android: 'aus' },
  clankrieg: { web: 'an', ios: 'aus', android: 'aus' },
  flyingbro: { web: 'an', ios: 'aus', android: 'aus' },
  prosubway: { web: 'an', ios: 'aus', android: 'aus' },
  vorschauBlock: { web: 'an', ios: 'aus', android: 'aus' },
  kommtBaldListe: { web: 'aus', ios: 'an', android: 'an' },
  appTexte: { web: 'aus', ios: 'an', android: 'an' },
  helleKopfzeile: { web: 'aus', ios: 'an', android: 'an' },
  rechtstexteNeuerTab: { web: 'an', ios: 'aus', android: 'aus' },
};

describe('die Tabelle', () => {
  it('hat genau die erwarteten Funktionen und Werte', () => {
    expect(FUNKTIONEN).toEqual(SOLL);
  });

  it('Android ist iOS — bis auf die Anmeldung (Teamentscheid 04.12.2026)', () => {
    const anders = (Object.keys(FUNKTIONEN) as Funktion[]).filter((f) => FUNKTIONEN[f].ios !== FUNKTIONEN[f].android);
    expect(anders.sort()).toEqual(['appleAnmelden', 'googleAnmelden']);
  });

  it('eine Vorschau zählt für kann() als nicht da', () => {
    expect(stufe('googleAnmelden', 'android')).toBe('vorschau');
    expect(kann('googleAnmelden', 'android')).toBe(false);
    expect(kann('googleAnmelden', 'web')).toBe(true);
  });
});

describe('welche Plattform', () => {
  afterEach(() => {
    delete window.BRAUWEG_APP;
    vi.resetModules();
  });

  async function lade(huelle?: NonNullable<Window['BRAUWEG_APP']>) {
    vi.resetModules();
    if (huelle) window.BRAUWEG_APP = huelle;
    else delete window.BRAUWEG_APP;
    return import('./plattform');
  }

  it('ohne Hülle die Webseite', async () => {
    const p = await lade();
    expect(p.plattform()).toBe('web');
    expect(p.kann('shop')).toBe(true);
  });

  it('eine alte iOS-Hülle ohne Plattform-Feld ist iOS', async () => {
    const p = await lade({ apiBase: 'https://www.brauweg-spielen.de' });
    expect(p.plattform()).toBe('ios');
    expect(p.kann('shop')).toBe(false);
    expect(p.kann('appleAnmelden')).toBe(true);
  });

  it('die Android-Hülle sagt es selbst', async () => {
    const p = await lade({ apiBase: 'https://www.brauweg-spielen.de', plattform: 'android' });
    expect(p.plattform()).toBe('android');
    expect(p.kann('mitteilungen')).toBe(true);
    expect(p.kann('appleAnmelden')).toBe(false);
    expect(p.stufe('googleAnmelden')).toBe('vorschau');
  });
});

/**
 * Wer `inApp` noch lesen darf: die Technik der Hülle, nicht ein Bildschirm.
 * Token statt Cookie (api.ts, bock/api.ts, aufzeichnung.ts), Ereignisse an
 * die Hülle (useTable.ts), und die beiden Dateien, die die Frage beantworten.
 */
const ERLAUBT = new Set([
  'laufzeit.ts',
  'plattform.ts',
  'api.ts',
  'bock/api.ts',
  'aufzeichnung.ts',
  'useTable.ts',
]);

const QUELLEN = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

describe('keine neuen inApp-Weichen', () => {
  it('nur die Technik der Hülle importiert inApp', () => {
    const fremd = Object.entries(QUELLEN)
      .filter(([, text]) => /import\s*\{[^}]*\binApp\b[^}]*\}\s*from\s*['"][./]+laufzeit['"]/.test(text))
      .map(([pfad]) => pfad.replace(/^\.\//, ''))
      .filter((pfad) => !ERLAUBT.has(pfad));
    // Eine neue Funktion je Plattform gehört in FUNKTIONEN (plattform.ts),
    // und der Bildschirm fragt kann('…').
    expect(fremd).toEqual([]);
  });

  it('die Proben sehen überhaupt Quelltext', () => {
    expect(Object.keys(QUELLEN).length).toBeGreaterThan(100);
    expect(QUELLEN['./api.ts']).toMatch(/\binApp\b/);
  });
});
