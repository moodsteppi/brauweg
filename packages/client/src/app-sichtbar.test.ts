import { afterEach, expect, it, vi } from 'vitest';

/*
 * Die App ist jugendfrei (Tom, 27.12.2026): Was der Server als `nichtHier`
 * meldet (Poker), taucht nirgends auf — auch nicht hinter einem offenen
 * Türchen. Die Partykiste ist in der App zu sehen.
 */
afterEach(() => {
  vi.doUnmock('./laufzeit');
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('was der Server hier ausschließt, ist weg; der Rest bleibt', async () => {
  const umfang = await import('./umfang');
  const { inAppSichtbar } = await import('./app-sichtbar');
  umfang.setzeKalenderFrei(['easypoker', 'partykiste', 'skat']);
  expect(inAppSichtbar('easypoker')).toBe(true);
  umfang.setzeNichtHier(['easypoker']);
  expect(inAppSichtbar('easypoker')).toBe(false);
  expect(umfang.imKalender('easypoker')).toBe(false);
  expect(umfang.imUmfang('easypoker')).toBe(false);
  expect(inAppSichtbar('partykiste')).toBe(true);
  // Ein älterer Server schickt das Feld nicht: Auf der Webseite fehlt dann nichts.
  umfang.setzeNichtHier(undefined);
  expect(inAppSichtbar('easypoker')).toBe(true);
});

/*
 * Apple prüft die neue App gegen die alte Produktion, und die kennt weder
 * `nichtHier` noch die Zähmung der Partykiste.
 */
it('App gegen einen alten Server: kein Poker, Partykiste jugendfrei', async () => {
  vi.doMock('./laufzeit', async (echt) => ({ ...(await echt<typeof import('./laufzeit')>()), inApp: true }));
  const umfang = await import('./umfang');
  const { inAppSichtbar } = await import('./app-sichtbar');
  const { jugendfrei, spielartErlaubt } = await import('./app-inhalt');
  // Schon vor /api/me …
  expect(inAppSichtbar('easypoker')).toBe(false);
  // … und wenn die Antwort das Feld nicht hat.
  umfang.setzeNichtHier(undefined);
  expect(umfang.imUmfang('easypoker')).toBe(false);
  expect(inAppSichtbar('partykiste')).toBe(true);
  // Nennt der Server eine Liste, gilt die.
  umfang.setzeNichtHier([]);
  expect(inAppSichtbar('easypoker')).toBe(true);

  expect(jugendfrei('partykiste', { trinkmodus: true, inhaltsHaerte: 3, modus: 'eskalation', schluckFaktor: 2 })).toEqual({
    trinkmodus: false, inhaltsHaerte: 1, modus: 'turnier', variante: 'turnier', schluckFaktor: 2,
  });
  expect(spielartErlaubt('partykiste', 'eskalation')).toBe(false);
  const doko = { trinkmodus: true };
  expect(jugendfrei('doppelkopf', doko)).toBe(doko);
});

/*
 * Der Schuhkarton lässt nur Geräte mit genau der Fassung des Servers herein,
 * und die App bringt ihre fest eingebaut mit. Der Server nennt ihn der App
 * deshalb immer in `nichtHier` und dazu seine Fassung: Eine App mit derselben
 * zeigt ihn trotzdem, jede ältere (1.4 kennt das Feld nicht) lässt ihn weg.
 */
it('Schuhkarton in der App: nur mit derselben Fassung wie der Server', async () => {
  const umfang = await import('./umfang');
  const { PROTOKOLL } = await import('@brauweg/schuhkarton-kern/jagd/protokoll');
  umfang.setzeUmfang(['schuhkarton']);
  umfang.setzeKalenderFrei(['schuhkarton', 'easypoker']);

  umfang.setzeNichtHier(['easypoker', 'schuhkarton'], PROTOKOLL);
  expect(umfang.imUmfang('schuhkarton')).toBe(true);
  // Die Fassung hebt nur den Schuhkarton auf, sonst nichts.
  expect(umfang.gibtEsHier('easypoker')).toBe(false);

  for (const andere of [PROTOKOLL + 1, PROTOKOLL - 1, undefined]) {
    umfang.setzeNichtHier(['easypoker', 'schuhkarton'], andere);
    expect(umfang.imUmfang('schuhkarton')).toBe(false);
  }

  // Passt die Fassung, gelten Umfang und Türchen trotzdem weiter.
  umfang.setzeNichtHier(['schuhkarton'], PROTOKOLL);
  umfang.setzeKalenderFrei(['easypoker']);
  expect(umfang.imUmfang('schuhkarton')).toBe(false);
});

it('/api/me: Die Fassung des Servers kommt bei der Sperre an', async () => {
  const { PROTOKOLL } = await import('@brauweg/schuhkarton-kern/jagd/protokoll');
  const antwort = { nichtHier: ['schuhkarton'], schuhkartonFassung: PROTOKOLL };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => antwort })));
  const { gibtEsHier } = await import('./umfang');
  const { api } = await import('./api');
  await api.me();
  expect(gibtEsHier('schuhkarton')).toBe(true);
  antwort.schuhkartonFassung = PROTOKOLL + 1;
  await api.me();
  expect(gibtEsHier('schuhkarton')).toBe(false);
});

/*
 * Türchen 9 ist in der alten Produktion offen und führt dort zu Poker. Der neue
 * Server schickt der App dafür selbst ein Türchen ohne Spiel.
 */
it('App gegen einen alten Server: Im Kalender steht statt Poker eine Überraschung', async () => {
  vi.doMock('./laufzeit', async (echt) => ({ ...(await echt<typeof import('./laufzeit')>()), inApp: true }));
  const tueren = [
    { tag: 3, zustand: 'offen', spiel: 'skat' },
    { tag: 9, zustand: 'offen', spiel: 'easypoker' },
    { tag: 27, zustand: 'heute' },
  ];
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ aktiv: true, tag: 27, jahr: 2026, tueren }) })));
  // Zuerst umfang.ts: Laedt api.ts es ueber das echte laufzeit.ts, sieht es `inApp` noch als falsch.
  const { setzeNichtHier } = await import('./umfang');
  const { api } = await import('./api');
  const ohnePoker = [tueren[0], { tag: 9, zustand: 'offen' }, tueren[2]];
  expect((await api.kalender()).tueren).toEqual(ohnePoker);
  expect((await api.kalenderBelohnung('skat')).tueren).toEqual(ohnePoker);
  // Nennt der Server eine Liste, gilt die: Auf der Webseite bleibt Poker im Kalender.
  setzeNichtHier([]);
  expect((await api.kalender()).tueren).toEqual(tueren);
});
