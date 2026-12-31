/** Bro Building Battle am großen Bildschirm auf Englisch: Bühne, Zeichenfläche, Pause, Ergebnis und Lohn einmal zeigen und nach deutschen Resten absuchen. */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Aktion, Privat, Spieler } from '@brauweg/broremote-kern';
import type { BauErgebnis } from '@brauweg/building-kern';
import { setzeSprachwahl } from '../../i18n';

/** Physik gibt es hier keine: Die Bühne zeigt den Stand, den der Test vorgibt. Die Sätze der echten Partie prüft items.test.ts. */
const buehne = vi.hoisted(() => ({ sicht: null as unknown, kaputt: false, aufgegeben: [] as string[] }));
vi.mock('./partie', async (echt) => ({
  ...(await echt<typeof import('./partie')>()),
  ladeBauphysik: () => (buehne.kaputt ? Promise.reject(new Error('offline')) : Promise.resolve({})),
  BauPartie: class {
    sicht(): unknown { return buehne.sicht; }
    schritt(): void {}
    eingabe(): void {}
    neutralisieren(): void {}
    freigeben(): void {}
    aufgeben(id: string): void { buehne.aufgegeben.push(id); }
  },
}));
vi.mock('../../api', async original => ({ ApiError: (await original<typeof import('../../api')>()).ApiError, api: { bauStart: vi.fn(), bauErgebnis: vi.fn() } }));
import { api } from '../../api';
import BauArena from './BauArena';
import { BauWertung } from './BauWertung';
import { bauAbzeichen } from './chronik';
import type { BahnSicht, BauSicht } from './partie';
import { abzeichenText, hoeheText } from './texte';
import { zeichneBahn } from './zeichnen';

const DEUTSCH = /[äöüß„]|\b(du|dein|deine|deinen|euer|eure|euren|der|das|den|ein|eine|einen|und|oder|mit|auf|ist|noch|nicht|nur|bitte|warte|bereit|verbindung|spiel|spieler|runde|platz|ziel|zielhaltung|leben|teil|teile|bauteil|bauteile|turm|meter hoher|nachschub|verbaut|weiterbauen|baupause|stelle|belegt|platzieren|konto|gespeichert|handy|handys|weg|halten|halte|bremse|kreisel|zieleinlauf|raus|dabei|taste|keine|kein|los|links|rechts|drehen|fallen|bewegen)\b/i;
/** Alles, was ein Mensch auf der Seite lesen oder vorgelesen bekommen kann. */
function sichtbares(): string {
  const teile: string[] = [];
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    for (const name of ['aria-label', 'title', 'placeholder', 'alt']) teile.push(el.getAttribute(name) ?? '');
    for (const k of Array.from(el.childNodes)) if (k.nodeType === Node.TEXT_NODE) teile.push(k.textContent ?? '');
  }
  return teile.filter((s) => s.trim()).join(' | ');
}
function istEnglisch(...enthaelt: string[]): void {
  const text = sichtbares();
  for (const satz of enthaelt) expect(text).toContain(satz);
  expect(text).not.toMatch(DEUTSCH);
  // Ein Schlüssel ohne Text stünde roh auf der Seite.
  expect(text).not.toMatch(/\b(broremote|kart)\.\w/);
}
const knopf = (name: string): HTMLElement => screen.getByRole('button', { name });

const bahn = (x: Partial<BahnSicht> = {}): BahnSicht => ({
  id: 'anna', name: 'Anna', farbe: '#80e5cd', steine: [], naechster: 'quadrat', hoehe: 4.2, leben: 3, gebaut: 5, verbraucht: 6, verloren: 0, halten: 0,
  fertig: false, aufgegeben: false, platz: 1, anker: 0, itemIn: 12, itemBereit: false, plattformen: [], ziele: [], schwereWartet: false, eisWartet: false,
  steinWartet: false, zauberHinweis: '', effekt: 0, ...x,
});
const BERT = { id: 'bert', name: 'Bert', platz: 2, hoehe: 3 };
const sicht = (bahnen: BahnSicht[], x: Partial<BauSicht> = {}): BauSicht => ({ phase: 'spiel', countdown: 0, restzeit: 125, modus: 'rennen', bahnen, gewinner: [], grund: '', dauer: 55, ...x });
const bro = (id: string, name: string, verbunden = true): Spieler => ({ id, name, farbe: '#80e5cd', verbunden, bereit: true });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
  setzeSprachwahl('en');
  buehne.kaputt = false;
  buehne.aufgegeben = [];
  vi.mocked(api.bauStart).mockResolvedValue({ konto: 'k1', partie: 'p1' });
  vi.mocked(api.bauErgebnis).mockResolvedValue({ muenzen: 15, abzeichen: [], wiederholt: false });
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); setzeSprachwahl('de'); });
const laufen = async (ms: number): Promise<void> => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };

async function aufbauen(anfang: BauSicht, x: { training?: boolean; spieler?: Spieler[] } = {}) {
  buehne.sicht = anfang;
  const privat = vi.fn<(id: string, p: Privat) => void>(), eingaben = { current: null as ((id: string, a: Aktion) => void) | null };
  const el = (s: Spieler[], verbunden: boolean): React.JSX.Element => <BauArena id="insel" seed={7} modus={anfang.modus} spieler={s} training={x.training} verbunden={verbunden} eingaben={eingaben} privat={privat} zurLobby={() => undefined} />;
  const spieler = x.spieler ?? anfang.bahnen.map((b) => bro(b.id, b.name));
  const r = render(el(spieler, true));
  const laedt = sichtbares();
  await laufen(600);
  return {
    laedt, privat,
    neu: async (s: Spieler[], verbunden = true) => { r.rerender(el(s, verbunden)); await laufen(300); },
    zeige: async (s: BauSicht) => { buehne.sicht = s; await laufen(600); },
  };
}

describe('Bühne', () => {
  it('Laden, Countdown und Bauen im Höhenrennen', async () => {
    const { laedt, zeige, privat } = await aufbauen(sicht([bahn(), bahn(BERT)], { phase: 'countdown', countdown: 3 }));
    expect(laedt).toBe('The building world is taking shape. | Setting up your stage.');
    istEnglisch('Bro Building Battle stage', 'Height Race', 'Time left', 'Reach 16 m · Hold for 3 seconds · New pieces until time runs out', 'GET READY', 'Everyone gets the same pieces. Build your tallest tower!', 'Phones are the controllers. This screen shows your towers.');
    await zeige(sicht([
      bahn({ item: { art: 'anker', nummer: 1 }, effekt: 1, zauberHinweis: 'Picked up Tower Anchor!' }),
      bahn({ ...BERT, verloren: 1, hoehe: 16.4, halten: 1.25 }),
    ]));
    istEnglisch('Place 2', '4.2 / 16 m', 'Use your item to keep building', 'Anna: tower 4.2 meters high', '∞ supply · 5 placed', '4.2 m',
      'GOAL REACHED', 'Bert, hold your tower!', '1.3 / 3 s', 'Keep building! More on the way.');
    // Der Schutzring um den Turm nimmt seinen Text aus dem Attribut, das Stylesheet kennt keine Sprache.
    expect(document.querySelector('.bb-geschuetzt')).toBeNull();
    await zeige(sicht([bahn({ anker: 3 }), bahn(BERT)]));
    expect(Array.from(document.querySelectorAll('.bb-geschuetzt'), (el) => el.getAttribute('data-schutz'))).toEqual(['Tower Anchor']);
    // Der Handy-Stand trägt keine Sätze mehr: Jedes Handy spricht seine eigene Sprache.
    expect(privat).toHaveBeenCalled();
    for (const [, p] of privat.mock.calls) expect(p).not.toHaveProperty('hinweis');
  });

  it('Standfest zeigt Leben, Ausscheiden und fertige Türme', async () => {
    await aufbauen(sicht([
      bahn({ verloren: 1, leben: 2 }), bahn({ ...BERT, leben: 0, fertig: true }),
      bahn({ id: 'cleo', name: 'Cleo', platz: 3, fertig: true }), bahn({ id: 'dora', name: 'Dora', platz: 4, fertig: true, aufgegeben: true }),
    ], { modus: 'standfest' }));
    istEnglisch('Stand Firm', '3 lives · Every piece that falls off costs a life · 30 pieces', '−1 life', '6 / 30 pieces', 'Knocked out', 'Done building', 'Left the round');
  });

  it('Pause, Ton, große Bühne, Abbruchfrage und fehlende Spieler', async () => {
    const zwei = [bro('anna', 'Anna'), bro('bert', 'Bert')];
    const { neu } = await aufbauen(sicht([bahn(), bahn(BERT)]));
    fireEvent.click(knopf('Pause the game'));
    istEnglisch('BUILDING BREAK', 'Take a breather.', 'A short building break.', 'Turn sound on');
    fireEvent.click(screen.getAllByRole('button', { name: 'Resume' })[0]);
    fireEvent.click(knopf('Open the big stage'));
    istEnglisch('Close the big stage');
    fireEvent.click(knopf('Back to the lobby'));
    expect(within(screen.getByRole('dialog', { name: 'Cancel this round?' })).getByRole('button', { name: 'Back to the lobby' })).toBeInTheDocument();
    istEnglisch();
    await neu(zwei, false);
    istEnglisch('Reconnecting to the host.');
    await neu([zwei[0], { ...zwei[1], verbunden: false }]);
    istEnglisch('Waiting for Bert.');
    fireEvent.click(knopf('Continue without the missing players'));
    expect(buehne.aufgegeben).toEqual(['bert']);
  });

  it('das Ergebnis nennt einen, mehrere oder keinen Sieger', async () => {
    const zwei = [bahn({ hoehe: 16.4 }), bahn(BERT)];
    const { zeige } = await aufbauen(sicht(zwei, { phase: 'ende', gewinner: ['anna'], grund: 'Goal height held!' }));
    istEnglisch('ROUND COMPLETE', 'Anna wins!', 'Goal height held!', 'Set up a rematch');
    expect(screen.getByRole('list').textContent).toBe('1. Anna16.4 m2. Bert3.0 m');
    await zeige(sicht(zwei, { phase: 'ende', gewinner: ['anna', 'bert'] }));
    istEnglisch('Anna & Bert win!');
    await zeige(sicht(zwei, { phase: 'ende' }));
    istEnglisch('Ready for another try?');
  });

  it('das Solotraining zeigt Tasten, Steuerung und Lohn', async () => {
    const { zeige } = await aufbauen(sicht([bahn()]), { training: true });
    istEnglisch('SOLO TRAINING', '← → Move · R Rotate · Space Drop · E Item');
    await zeige(sicht([bahn({ hoehe: 16.4 })], { phase: 'ende', gewinner: ['anna'] }));
    istEnglisch('One more round', 'Saved to your account. +15 coins.');
  });

  it('lädt die Welt nicht, bietet die Bühne einen neuen Versuch', async () => {
    buehne.kaputt = true;
    await aufbauen(sicht([bahn()]));
    istEnglisch("The building world couldn't be loaded. Please try again.", 'Back to the lobby');
    buehne.kaputt = false;
    fireEvent.click(knopf('Reload'));
    await laufen(600);
    istEnglisch('Bro Building Battle stage');
  });
});

it('die Zeichenfläche beschriftet Ziel, Nachschub und Steg auf Englisch', () => {
  const geschrieben: string[] = [];
  const stift = new Proxy({}, {
    get: (_, name) => (name === 'fillText' ? (s: string) => { geschrieben.push(s); } : String(name).startsWith('create') ? () => ({ addColorStop: () => undefined }) : () => undefined),
    set: () => true,
  });
  HTMLCanvasElement.prototype.getContext = (() => stift) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  const flaeche = document.createElement('canvas');
  Object.defineProperties(flaeche, { clientWidth: { value: 300 }, clientHeight: { value: 500 } });
  zeichneBahn(flaeche, bahn({ platzierung: { x: 0, y: 1, gueltig: true, rest: 6 } }), true);
  zeichneBahn(flaeche, bahn({ platzierung: { x: 0, y: 1, gueltig: false, rest: 6 } }), true);
  // Das neue Teil steht über dem Bildrand, bis die Kamera nachgezogen hat.
  zeichneBahn(flaeche, bahn({ steine: [{ nummer: 1, form: 'quadrat', x: 0, y: 40, winkel: 0, aktiv: true, schwer: false, eis: false, stein: false }] }), true);
  for (const satz of ['GOAL · 16 m', 'Place · 6 s', 'Spot taken', '↓ Incoming']) expect(geschrieben).toContain(satz);
  expect(geschrieben.join(' | ')).not.toMatch(DEUTSCH);
});

describe('Lohn', () => {
  const ALLES: BauErgebnis = { modus: 'standfest', hoehe: 17, gebaut: 30, verloren: 0, leben: 3, platz: 1, gewonnen: true, aufgegeben: false, dauer: 90, spielerzahl: 2 };
  const zeigen = async (): Promise<void> => { render(<BauWertung partie="p1" modus="standfest" name="Anna" ergebnis={ALLES} />); await laufen(0); };

  it('jedes Abzeichen des Spielkerns hat in beiden Sprachen einen Namen', () => {
    const alle = bauAbzeichen(ALLES);
    expect(alle).toHaveLength(4);
    expect(alle.map(abzeichenText)).toEqual(['Master Builder', 'Tower King', 'Skyscraper', 'Unshakable']);
    setzeSprachwahl('de');
    expect(alle.map(abzeichenText)).toEqual(alle);
    expect(abzeichenText('Neu im Spielkern')).toBe('Neu im Spielkern');
  });

  it('Höhen stehen mit einer Stelle hinter dem Komma der jeweiligen Sprache', () => {
    expect([hoeheText(3), hoeheText(16.44)]).toEqual(['3.0', '16.4']);
    setzeSprachwahl('de');
    expect([hoeheText(3), hoeheText(16.44)]).toEqual(['3,0', '16,4']);
  });

  it('sagt, wo das Ergebnis liegt und was es gebracht hat', async () => {
    render(<BauWertung partie="p1" modus="standfest" name="Anna" ergebnis={ALLES} />);
    istEnglisch('Saving your result…');
    await laufen(0);
    istEnglisch('Saved to your account. +15 coins.');
    cleanup();
    vi.mocked(api.bauErgebnis).mockResolvedValue({ muenzen: 0, abzeichen: [], wiederholt: false });
    await zeigen();
    istEnglisch('Saved to your account. +0 coins (daily limit reached or round not counted).');
    cleanup();
    vi.mocked(api.bauErgebnis).mockRejectedValue(new Error('offline'));
    await zeigen();
    istEnglisch("Saved on this device. Your account couldn't be reached just now.");
    cleanup();
    vi.mocked(api.bauStart).mockRejectedValue(new Error('offline'));
    await zeigen();
    istEnglisch('Saved on this device. To earn coins, be signed in and online when the round starts.');
    cleanup();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('voll'); } });
    try { await zeigen(); } finally { vi.unstubAllGlobals(); }
    istEnglisch("Your device doesn't allow saving right now.");
  });
});
