import { beforeEach, expect, it, vi } from 'vitest';
import { BauBuch, bauOffeneNachmelden, chronikLesen, chronikSchreiben, type BauEintrag } from './chronik';
import { api, ApiError } from '../../api';
import type { BauErgebnis } from '@brauweg/building-kern';
vi.mock('../../api', async original => ({ ApiError: (await original<typeof import('../../api')>()).ApiError, api: { bauStart: vi.fn(), bauErgebnis: vi.fn(), me: vi.fn() } }));
const ergebnis: BauErgebnis = { modus: 'rennen', hoehe: 17, gebaut: 14, verloren: 1, leben: 3, platz: 1, gewonnen: true, aufgegeben: false, dauer: 40, spielerzahl: 2 };
beforeEach(() => { localStorage.clear(); vi.resetAllMocks(); });
it('Gast speichert lokal ohne erfundene Kontomünzen, dieselbe Runde bleibt einmalig', async () => {
  vi.mocked(api.bauStart).mockRejectedValue(new Error('Nicht angemeldet'));
  const buch = new BauBuch('runde-gast', 'rennen');
  expect(await buch.speichern(ergebnis, 'Anna')).toContain('Auf diesem Gerät');
  await buch.speichern(ergebnis, 'Anna');
  expect(chronikLesen()).toHaveLength(1); expect(chronikLesen()[0].muenzen).toBeUndefined(); expect(api.bauErgebnis).not.toHaveBeenCalled();
});
it('Kontobelohnung stammt aus der Serverantwort, fehlgeschlagene Übertragung bleibt nachmeldbar', async () => {
  vi.mocked(api.bauStart).mockResolvedValue({ konto: 'a', partie: 'runde-online' });
  vi.mocked(api.bauErgebnis).mockRejectedValueOnce(new Error('Offline')).mockResolvedValue({ muenzen: 7, abzeichen: [], wiederholt: false });
  const buch = new BauBuch('runde-online', 'rennen');
  expect(await buch.speichern(ergebnis, 'Anna')).toContain('Dein Konto war gerade nicht erreichbar'); expect(chronikLesen()[0].konto).toBe('a');
  expect(await buch.speichern(ergebnis, 'Anna')).toContain('+7 Münzen'); expect(chronikLesen()[0].muenzen).toBe(7);
});

const STUNDE = 3600_000;
const gebucht = { muenzen: 7, abzeichen: [], wiederholt: false };
const offen = (partie: string, mehr: Partial<BauEintrag> = {}): BauEintrag => ({ partie, am: new Date().toISOString(), name: 'Anna', ergebnis, konto: 'a', ...mehr });
const eintrag = (partie: string): BauEintrag | undefined => chronikLesen().find(e => e.partie === partie);
const gemeldet = (): string[] => vi.mocked(api.bauErgebnis).mock.calls.map(c => c[0]);
/** Lässt alles Angestoßene auslaufen, damit „kein Ruf“ nicht nur „noch kein Ruf“ heißt. */
const ruhe = (): Promise<void> => new Promise(r => { setTimeout(r, 20); });
const starten = (partie: string, konto = 'a'): BauBuch => { vi.mocked(api.bauStart).mockResolvedValue({ konto, partie }); return new BauBuch(partie, 'rennen'); };

it('Der nächste Rundenstart meldet eine gescheiterte Runde nach', async () => {
  vi.mocked(api.bauErgebnis).mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(gebucht);
  await starten('runde-1').speichern(ergebnis, 'Anna');
  expect(eintrag('runde-1')?.muenzen).toBeUndefined();
  starten('runde-2');
  await vi.waitFor(() => expect(eintrag('runde-1')?.muenzen).toBe(7));
  expect(gemeldet()).toEqual(['runde-1', 'runde-1']);
});
it('Fremdes Konto, ohne Konto, zu alt, schon gebucht, abgelehnt und die laufende Runde bleiben unberührt', async () => {
  vi.mocked(api.bauErgebnis).mockResolvedValue(gebucht);
  [offen('fremd', { konto: 'b' }), offen('ohne', { konto: undefined }), offen('alt', { am: new Date(Date.now() - 25 * STUNDE).toISOString() }),
    // Ende vor weniger, START vor mehr als 24 Stunden: Der Server zählt ab dem Start.
    offen('knapp', { am: new Date(Date.now() - 24 * STUNDE + 20_000).toISOString() }),
    offen('gebucht', { muenzen: 0 }), offen('abgelehnt', { abgelehnt: true }), offen('laufend')].forEach(chronikSchreiben);
  const vorher = chronikLesen();
  starten('laufend'); await ruhe();
  expect(api.bauErgebnis).not.toHaveBeenCalled(); expect(chronikLesen()).toEqual(vorher);
});
it.each([['buildingKeinStart', 409], ['invalidInput', 400]])('Endgültige Ablehnung %s wird vermerkt und nicht noch einmal gefragt', async (code, status) => {
  chronikSchreiben(offen('runde-1')); vi.mocked(api.bauErgebnis).mockRejectedValue(new ApiError(code, `error.${code}`, status));
  starten('runde-2'); await ruhe(); starten('runde-3'); await ruhe();
  expect(gemeldet()).toEqual(['runde-1']); expect(eintrag('runde-1')?.abgelehnt).toBe(true); expect(eintrag('runde-1')?.muenzen).toBeUndefined();
});
it.each([['unauthorized', 401], ['tooManyRequests', 429], ['internal', 500]])('Vorübergehende Antwort %s lässt den Eintrag offen', async (code, status) => {
  chronikSchreiben(offen('runde-1')); vi.mocked(api.bauErgebnis).mockRejectedValueOnce(new ApiError(code, `error.${code}`, status)).mockResolvedValue(gebucht);
  starten('runde-2'); await ruhe(); expect(eintrag('runde-1')).toEqual(expect.not.objectContaining({ abgelehnt: true }));
  starten('runde-3'); await ruhe(); expect(eintrag('runde-1')?.muenzen).toBe(7);
});
it('Meldet nacheinander und lässt die Reihenfolge der Chronik stehen; die laufende Runde wartet nicht darauf', async () => {
  chronikSchreiben(offen('runde-1')); chronikSchreiben(offen('runde-2'));
  let scheitern = (): void => undefined;
  vi.mocked(api.bauErgebnis).mockImplementation(p => p === 'runde-2' ? new Promise((_, nein) => { scheitern = () => nein(new ApiError('internal', 'error.internal', 500)); }) : Promise.resolve(gebucht));
  const buch = starten('runde-3'); await ruhe();
  expect(gemeldet()).toEqual(['runde-2']);
  expect(await buch.speichern(ergebnis, 'Anna')).toContain('+7 Münzen');
  // Ein 5xx an einer Runde sperrt die übrigen nicht.
  scheitern(); await ruhe();
  expect(gemeldet()).toEqual(['runde-2', 'runde-3', 'runde-1']);
  expect(chronikLesen().map(e => [e.partie, e.muenzen])).toEqual([['runde-3', 7], ['runde-2', undefined], ['runde-1', 7]]);
});
it('Ohne Netz bleibt es bei einem Versuch, und die laufende Runde wird normal gebucht', async () => {
  chronikSchreiben(offen('runde-1')); chronikSchreiben(offen('runde-2'));
  vi.mocked(api.bauErgebnis).mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(gebucht);
  const buch = starten('runde-3'); await ruhe();
  expect(gemeldet()).toEqual(['runde-2']); expect(eintrag('runde-2')?.abgelehnt).toBeUndefined();
  expect(await buch.speichern(ergebnis, 'Anna')).toContain('+7 Münzen');
});
it('Beim Öffnen von Building Battle wird für das angemeldete Konto nachgemeldet, ohne Offenes gar nicht gefragt', async () => {
  await bauOffeneNachmelden(); expect(api.me).not.toHaveBeenCalled();
  chronikSchreiben(offen('runde-1')); chronikSchreiben(offen('fremd', { konto: 'b' }));
  vi.mocked(api.me).mockRejectedValueOnce(new ApiError('unauthorized', 'error.unauthorized', 401)).mockResolvedValue({ id: 'a' } as Awaited<ReturnType<typeof api.me>>);
  vi.mocked(api.bauErgebnis).mockResolvedValue(gebucht);
  await bauOffeneNachmelden(); expect(api.bauErgebnis).not.toHaveBeenCalled();
  await bauOffeneNachmelden(); expect(gemeldet()).toEqual(['runde-1']); expect(eintrag('runde-1')?.muenzen).toBe(7);
});
