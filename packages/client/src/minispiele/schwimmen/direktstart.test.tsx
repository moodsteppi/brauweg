import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import Schwimmen from './Schwimmen';

afterEach(cleanup);

it('öffnet bei gespeicherter Home-Wahl sofort Runde eins am Bootstisch', () => {
  render(<Schwimmen name="Eisvogel" direkt={{plaetze: 5, menschen: 2, asse: 'drilling', geberwahl: true}} schliessen={() => {}} />);
  expect(screen.getByText('Runde 1')).toBeTruthy();
  expect(screen.queryByRole('button', {name:'Partie starten'})).toBeNull();
});
