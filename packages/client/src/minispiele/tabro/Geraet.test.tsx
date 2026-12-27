import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('../../klang', () => ({ spiele: vi.fn(), ladeVor: vi.fn() }));

import { punkte } from '@brauweg/game-tabro';

import { spiele } from '../../klang';
import { ZURUECK_EREIGNIS } from '../../zuruecktaste';
import { TabroGeraet } from './Geraet';
import { gemerkt, gibAb, kannAbgeben, korrigiere, los, merke, STANDARD_AUFBAU, starte, stelleUhr, tippe } from './geraet-partie';

/* Tabro an einem Handy: Ablauf, verdeckte Karte, Uhr, Korrektur, Speichern. */

beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

const knopf = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const vor = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };
const klick = (name: string | RegExp): void => { vor(400); fireEvent.click(knopf(name)); };
/** Der Begriff, der gerade offen zu lesen ist, oder null. */
const offeneKarte = (): string | null => document.querySelector('.tab-karte h2')?.textContent ?? null;
function verbirg(zustand: 'hidden' | 'visible'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => zustand });
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
}

it('eine ganze Partie: Übergabe, Zug, Korrektur, Endstand, Revanche', () => {
  render(<TabroGeraet onZurueck={() => undefined} />);
  expect(screen.getByText(/keine Cup-Punkte, Trophäen oder Münzen/)).toBeInTheDocument();
  fireEvent.click(knopf('Eine Runde weniger'));
  fireEvent.click(knopf('Eine Runde weniger'));
  fireEvent.click(knopf('Spiel starten'));

  for (let zug = 0; zug < 2; zug++) {
    // Vor „Los!" steht keine Karte da.
    expect(screen.getByRole('heading', { name: /^Gebt das Handy an Team (Blau|Orange)$/ })).toBeInTheDocument();
    expect(screen.getByText(/schaut mit auf die Karte/)).toBeInTheDocument();
    expect(offeneKarte()).toBeNull();
    const vorLos = document.body.innerHTML;
    klick('Los!');
    const erste = offeneKarte();
    expect(erste).not.toBeNull();
    expect(vorLos).not.toContain(erste); // auch nicht irgendwo versteckt im Dokument
    klick('Erraten');
    expect(offeneKarte()).not.toBe(erste);
    if (zug === 0) klick('Erraten');
    klick(/^Verbotenes Wort/);
    vor(60_000);
    expect(screen.getByRole('heading', { name: 'Zeit um' })).toBeInTheDocument();
    expect(offeneKarte()).toBeNull();
    // Fehltipp: Das verbotene Wort war doch erraten.
    const wahl = screen.getAllByRole('combobox').find((s) => (s as HTMLSelectElement).value === 'verboten')!;
    fireEvent.change(wahl, { target: { value: 'erraten' } });
    klick(zug === 0 ? 'Handy weitergeben' : 'Zum Endstand'); // zu früh: noch der Schwung vom Zug
    klick(zug === 0 ? 'Handy weitergeben' : 'Zum Endstand');
  }
  expect(screen.getByRole('heading', { name: /gewinnt!$/ })).toBeInTheDocument();
  expect([...document.querySelectorAll('.tab-stand b')].map((b) => b.textContent).sort()).toEqual(['2', '3']);
  klick('Revanche');
  expect(screen.getByRole('heading', { name: /^Gebt das Handy an/ })).toBeInTheDocument();
  expect([...document.querySelectorAll('.tab-stand b')].map((b) => b.textContent)).toEqual(['0', '0']);
});

it('mit Namen sagt das Handy, wer dran ist, und Teams heißen, wie sie wollen', () => {
  render(<TabroGeraet onZurueck={() => undefined} />);
  for (const [nr, team, name] of [[1, 'Füchse', 'Mia'], [2, 'Eulen', 'Ole']] as const) {
    fireEvent.change(screen.getByLabelText(`Name von Team ${nr}`), { target: { value: team } });
    const feld = screen.getByLabelText(`Neuer Name für ${team}`);
    fireEvent.change(feld, { target: { value: name } });
    fireEvent.blur(feld); // ohne „+" gleich weiter
  }
  fireEvent.click(knopf('Spiel starten'));
  expect(screen.getByRole('heading', { name: /^Gebt das Handy an (Mia aus Füchse|Ole aus Eulen)$/ })).toBeInTheDocument();
  // Nur einer im Team: Abgeben fiele auf niemanden.
  expect(screen.queryByRole('button', { name: 'Jemand anders soll erklären' })).toBeNull();
});

it('im Hintergrund steht die Uhr und die Karte ist verdeckt, auch nach dem Neuladen', () => {
  const { unmount } = render(<TabroGeraet onZurueck={() => undefined} />);
  fireEvent.click(knopf('Spiel starten'));
  klick('Los!');
  const karte = offeneKarte();
  vor(10_000);
  verbirg('hidden');
  expect(offeneKarte()).toBeNull();
  vor(300_000);
  verbirg('visible');
  expect(screen.getByRole('heading', { name: 'Angehalten' })).toBeInTheDocument();
  expect(screen.getByText(/^Noch 50 Sekunden/)).toBeInTheDocument();
  unmount();

  render(<TabroGeraet onZurueck={() => undefined} />);
  expect(offeneKarte()).toBeNull();
  klick('Weiterspielen');
  expect(offeneKarte()).toBe(karte);
  expect(screen.getByRole('timer')).toHaveTextContent('50');
});

it('Neuladen mitten im Zug, ohne dass das Gerät es ankündigt: angehalten und verdeckt', () => {
  const { unmount } = render(<TabroGeraet onZurueck={() => undefined} />);
  fireEvent.click(knopf('Spiel starten'));
  klick('Los!');
  vor(5_000);
  unmount();
  expect(gemerkt().lauf?.laeuft).toBe(false);
  render(<TabroGeraet onZurueck={() => undefined} />);
  expect(offeneKarte()).toBeNull();
  expect(knopf('Weiterspielen')).toBeInTheDocument();
});

it('ein Doppeltipp zählt einmal, und nur die letzten Sekunden ticken', () => {
  render(<TabroGeraet onZurueck={() => undefined} />);
  fireEvent.click(knopf('Spiel starten'));
  klick('Los!');
  klick('Erraten');
  fireEvent.click(knopf('Erraten'));
  expect(screen.getByRole('timer')).toHaveTextContent('+1 Punkt');
  const ticks = (): number => vi.mocked(spiele).mock.calls.filter(([k]) => k === 'dran').length;
  vor(50_000);
  expect(ticks()).toBe(0);
  vor(10_000);
  expect(ticks()).toBe(5);
  expect(spiele).toHaveBeenCalledWith('runde-ende');
});

it('auch der erste Tipp nach „Los!" und „Weiterspielen" ist kurz gesperrt', () => {
  render(<TabroGeraet onZurueck={() => undefined} />);
  fireEvent.click(knopf('Spiel starten'));
  klick('Los!');
  const karte = offeneKarte();
  fireEvent.click(knopf('Erraten'));
  expect(offeneKarte()).toBe(karte);
  fireEvent.click(knopf('Anhalten'));
  klick('Weiterspielen');
  fireEvent.click(knopf('Erraten'));
  expect(offeneKarte()).toBe(karte);
  klick('Erraten');
  expect(offeneKarte()).not.toBe(karte);
});

it('Partie abbrechen fragt nach und führt zur Aufstellung mit denselben Namen', () => {
  render(<TabroGeraet onZurueck={() => undefined} />);
  fireEvent.change(screen.getByLabelText('Name von Team 1'), { target: { value: 'Füchse' } });
  fireEvent.click(knopf('Spiel starten'));
  fireEvent.click(knopf('Partie abbrechen'));
  fireEvent.click(knopf('Ja, abbrechen'));
  expect(screen.getByLabelText('Name von Team 1')).toHaveValue('Füchse');
});

it('rechnet mit dem Modul: Korrektur ändert den Stand, Abgeben wechselt die Person', () => {
  let l = starte({ ...STANDARD_AUFBAU, leute: [['A', 'B'], ['C', 'D']], runden: 1 }, 'x');
  expect(kannAbgeben(l)).toBe(true);
  const vorher = l.partie.erklaerer;
  l = gibAb(l);
  expect(l.partie.erklaerer).not.toBe(vorher);
  expect(l.partie.teams[l.partie.erklaerer!]).toBe(l.partie.teams[vorher!]);
  expect(kannAbgeben(l)).toBe(false);
  l = stelleUhr(tippe(los(l), 'verboten'), 0);
  const team = l.partie.verlauf[0]!.team;
  expect(punkte(l.partie)[team]).toBe(-1);
  expect(punkte(korrigiere(l, 0, 'erraten').partie)[team]).toBe(1);
});

it('ein unlesbarer Stand auf dem Gerät führt zur Aufstellung statt zu einem Fehler', () => {
  localStorage.setItem('brauweg.tabro.geraet', JSON.stringify({ fassung: 1, aufbau: STANDARD_AUFBAU, lauf: { partie: {} } }));
  expect(gemerkt().lauf).toBeNull();
  localStorage.setItem('brauweg.tabro.geraet', '{');
  expect(gemerkt().lauf).toBeNull();
  merke({ aufbau: STANDARD_AUFBAU, lauf: null });
  expect(gemerkt().aufbau).toEqual(STANDARD_AUFBAU);
});

/** Drückt Zurück wie die Android-Hülle; `false` hieße, sie geht selbst im Verlauf zurück. */
function zurueck(): boolean {
  let verarbeitet = false;
  act(() => { verarbeitet = !window.dispatchEvent(new Event(ZURUECK_EREIGNIS, { cancelable: true })); });
  return verarbeitet;
}

it('Android-Zurück ohne die App dahinter: vor dem Start hinaus, in der Partie bleibt alles stehen', () => {
  const onZurueck = vi.fn();
  render(<TabroGeraet onZurueck={onZurueck} />);
  expect(zurueck()).toBe(true);
  expect(onZurueck).toHaveBeenCalledTimes(1);

  fireEvent.click(knopf('Spiel starten'));
  expect(zurueck()).toBe(true);
  expect(knopf('Los!')).toBeInTheDocument();
  klick('Los!');
  const karte = offeneKarte();
  expect(zurueck()).toBe(true);
  expect(offeneKarte()).toBe(karte);
  expect(screen.getByRole('timer')).toBeInTheDocument();
  expect(onZurueck).toHaveBeenCalledTimes(1);
});

it('Android-Zurück schließt zuerst das Regelblatt', () => {
  const onZurueck = vi.fn();
  render(<TabroGeraet onZurueck={onZurueck} />);
  fireEvent.click(document.querySelector('.tr-knopf')!);
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(zurueck()).toBe(true);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(onZurueck).not.toHaveBeenCalled();
});

it('Android-Zurück führt aus dem Endbild hinaus, aber nicht aus der letzten Korrektur', () => {
  const onZurueck = vi.fn();
  render(<TabroGeraet onZurueck={onZurueck} />);
  fireEvent.click(knopf('Eine Runde weniger'));
  fireEvent.click(knopf('Eine Runde weniger'));
  fireEvent.click(knopf('Spiel starten'));
  for (const weiter of ['Handy weitergeben', 'Zum Endstand']) {
    klick('Los!');
    vor(60_000);
    vor(800);
    expect(zurueck()).toBe(true);
    klick(weiter);
  }
  expect(onZurueck).not.toHaveBeenCalled();
  expect(knopf('Revanche')).toBeInTheDocument();
  expect(zurueck()).toBe(true);
  expect(onZurueck).toHaveBeenCalledOnce();
});
