import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { probeKonto } from '../screens/probe-konto';
import { StartGruppe, ohneAlteVorgabe } from './StartGruppe';

/*
 * Die Klick-Probe der Startseite mit Gruppe: allein, einladen, beitreten,
 * Spielen. Die Freunde sind Beispiele (lobby.ts) — geprüft wird der Ablauf.
 */

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function zeige(): { onPick: ReturnType<typeof vi.fn> } {
  const onPick = vi.fn();
  render(<StartGruppe me={probeKonto({ displayName: 'Eisvogel' })} onPick={onPick} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} />);
  return { onPick };
}

it('steht allein mit zwei Plätzen zum Einladen da', () => {
  zeige();
  expect(screen.getAllByRole('button', { name: 'Freund einladen' })).toHaveLength(2);
  expect(screen.getByRole('button', { name: /Dein Pinguin/ })).toBeTruthy();
});

it('ein eingeladener Freund tritt bei und steht dann auf der Bühne', () => {
  zeige();
  fireEvent.click(screen.getAllByRole('button', { name: 'Freund einladen' })[0]!);
  expect(screen.getByRole('dialog', { name: 'In Gruppe einladen' })).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: 'Einladen' })[0]!);
  act(() => {
    vi.advanceTimersByTime(4000);
  });
  // Die Zusage kommt kurz nach dem Beitritt und ersetzt dessen Blase: je Pinguin nur eine.
  expect(document.querySelector('.sg-sprech')).toHaveTextContent(/Fiete (ist bereit|ist der Gruppe beigetreten)!/);
  expect(screen.getByRole('region', { name: /Gruppe 2 von 8/ })).toBeTruthy();
});

it('Spielen startet direkt — Kurs und freie Plätze stehen im Modus-Menü (Tom, 30.11.2026)', () => {
  const { onPick } = zeige();
  // Kein Zwischenschritt mehr: Spielen startet den gewählten Modus (Probe: der Einstieg des Spiels).
  fireEvent.click(screen.getByRole('button', { name: /Spielen/ }));
  expect(onPick).not.toHaveBeenCalled();
  const countdown = screen.getByRole('button', {name:'Countdown abbrechen'});
  expect(countdown.textContent).toContain('5');
  act(() => vi.advanceTimersByTime(2000));
  expect(countdown.textContent).toContain('3');
  fireEvent.click(countdown);
  expect(screen.getByRole('button', {name:/Spielen/})).toBeTruthy();
  expect(screen.queryByRole('region', { name: 'Karte der Kurse' })).toBeNull();
  // Eingestellt wird im Modus-Menü: Kurs und, wo Plätze frei sind, Bots oder Online.
  fireEvent.click(screen.getByRole('button', { name: 'Modus ändern' }));
  expect(screen.queryByRole('radiogroup', { name: 'Kurs' })).toBeNull();
  expect(screen.getByRole('radio', { name: 'Mit Bots auffüllen' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name:'Regeln/Map'}));
  fireEvent.click(screen.getByRole('radio', { name: 'Eisberg' }));
  expect(screen.getByText('Eisberg', {selector:'.sg-artvorschau strong'})).toBeTruthy();
  // Die Reise wird im selben Blatt eingestellt und startet später über Home.
  fireEvent.click(screen.getByRole('radio', { name: 'Golf-Reise' }));
  expect(screen.getByRole('dialog', { name: 'Einstellungen für Golf' })).toBeTruthy();
  expect(screen.queryByRole('radio', { name: 'Online-Spieler suchen' })).toBeNull();
  expect(screen.getByText(/Gegen drei Expertenbots/)).toBeTruthy();
  fireEvent.click(screen.getByRole('radio', { name: 'Freies Spiel' }));
  expect(screen.getByRole('radiogroup', { name: 'Kurs' })).toBeTruthy();
});

it('Aufgaben und Belohnungen sind ein Knopf (Tom, 30.11.2026)', () => {
  zeige();
  expect(screen.getAllByRole('button', { name: /^Aufgaben und Belohnungen/ })).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Belohnungen' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Tagesaufgaben' })).toBeNull();
});

it('zeigt den gespeicherten Golfkurs und die Online-Wahl auch allein im Spielen-Knopf', async () => {
  const keys = ['brauweg.heimspiel.' + probeKonto().id, 'brauweg.start.auffuellen.v2'];
  const vorher = keys.map(key => localStorage.getItem(key));
  try {
    zeige();
    fireEvent.click(screen.getByRole('button', {name:'Modus ändern'}));
    fireEvent.click(screen.getByRole('button', {name:'Regeln/Map'}));
    fireEvent.click(screen.getByRole('radio', {name:'Piratenbucht'}));
    fireEvent.click(screen.getByRole('button', {name:'Fertig'}));
    fireEvent.click(screen.getByRole('radio', {name:'Online-Spieler suchen'}));
    await act(async () => { fireEvent.click(screen.getByRole('button', {name:'Auswählen'})); });
    expect(screen.getByRole('button', {name:'Spielen · Golf'})).toHaveTextContent('Golf · Piratenbucht · online');
  } finally {
    keys.forEach((key, index) => {
      const wert = vorher[index];
      if (wert == null) localStorage.removeItem(key);
      else localStorage.setItem(key, wert);
    });
  }
});

/*
 * Robin, Testrunde 05.12.2026: Tafelrunde lief nach der Umstellung auf vier
 * Ladenplaetze weiter mit fuenf — die gemerkte Wahl trug eine alte Kopie der
 * Modulvorgabe, und der Server schreibt eine mitgeschickte `config` als
 * Regelsatz fest.
 */
it('eine gemerkte Wahl verliert die alte Kopie der Modulvorgabe, eigene Regeln und Spielarten bleiben', () => {
  expect(ohneAlteVorgabe({ spiel: 'tafelrunde', config: { ladenPlaetze: 5 } })).toEqual({ spiel: 'tafelrunde' });
  const eigene = { spiel: 'schwimmen', config: { start: 3 }, eigeneRegeln: true };
  expect(ohneAlteVorgabe(eigene)).toBe(eigene);
  const art = { spiel: 'golf', art: 'burghof', config: { modus: 'fun' } };
  expect(ohneAlteVorgabe(art)).toBe(art);
});

it('Tutorial-Knopf im Modus-Blatt nur bei Spielen mit Lernpfad (Robin, 06.12.2026)', () => {
  const onLernen = vi.fn();
  render(<StartGruppe me={probeKonto({ displayName: 'Eisvogel' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} onLernen={onLernen} />);
  fireEvent.click(screen.getByRole('button', { name: 'Modus ändern' }));
  // Robin, 06.12.2026: „N Bots füllen auf“ steht auf keiner Kachel mehr.
  expect(screen.queryByText(/Bots? füll/)).toBeNull();
  // Golf hat seit dem 06.12.2026 ein Tutorial; Partykiste hat keins: kein Knopf, „Auswählen“ nimmt die ganze Zeile.
  expect(screen.getByRole('button', { name: 'Golf lernen' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /^Partykiste/ }));
  expect(screen.queryByRole('button', { name: /lernen$/ })).toBeNull();
  expect(screen.getByRole('button', { name: 'Auswählen' }).hasAttribute('data-allein')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /^Doppelkopf/ }));
  const tutorial = screen.getByRole('button', { name: 'Doppelkopf lernen' });
  expect(tutorial.textContent).toContain('Tutorial');
  expect(screen.getByRole('button', { name: 'Auswählen' }).hasAttribute('data-allein')).toBe(false);
  fireEvent.click(tutorial);
  expect(onLernen).toHaveBeenCalledWith('doppelkopf');
  // Das Blatt geht dabei zu, sonst läge es über dem Lernpfad.
  expect(screen.queryByRole('button', { name: 'Auswählen' })).toBeNull();
});
