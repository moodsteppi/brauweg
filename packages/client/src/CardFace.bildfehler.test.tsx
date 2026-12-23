import { cleanup, fireEvent, render } from '@testing-library/react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';

import { CardFront } from './CardFace';
import { cardImage, deckForGame } from './decks';

const deck = deckForGame('wizard', 'zauberwald');
const zauberer = { id: 1, suit: 'Z', rank: '1' };
const koenig = { id: 2, suit: 'H', rank: '13' };

let wurzel: Root | null = null;
afterEach(() => {
  wurzel?.unmount();
  wurzel = null;
  document.body.replaceChildren();
  cleanup();
  vi.unstubAllGlobals();
});

/*
 * Ohne `act`, mit Absicht: `act` holt die Effekte sofort nach, und genau die
 * Lücke davor ist der Fall. Ein fehlendes Bild kann seinen Fehler melden,
 * bevor React die Effekte nachgeholt hat. Bis zum 23.12.2026 setzte ein Effekt
 * den Fehler dann wieder zurück, und die Karte blieb ein kaputtes Bild —
 * SpieleNeu.vorschau.test.tsx war deshalb im vollen Lauf manchmal rot.
 */
it('behält einen Bildfehler, der vor den Effekten kommt', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
  const el = document.body.appendChild(document.createElement('div'));
  const gezeichnet = new Promise<void>((fertig) => {
    new MutationObserver((_, beobachter) => {
      beobachter.disconnect();
      fertig();
    }).observe(el, { childList: true });
  });
  wurzel = createRoot(el);
  wurzel.render(<CardFront card={zauberer} deck={deck} />);
  await gezeichnet;
  el.querySelector('img')!.dispatchEvent(new Event('error'));
  await vi.waitFor(() => expect(el.querySelector('.pc-text--z')).toBeInTheDocument());
});

it('versucht es bei der nächsten Karte wieder mit dem Bild', () => {
  const { container, rerender } = render(<CardFront card={zauberer} deck={deck} />);
  fireEvent.error(container.querySelector('img')!);
  expect(container.querySelector('img')).toBeNull();
  rerender(<CardFront card={koenig} deck={deck} />);
  expect(container.querySelector('img')).toHaveAttribute('src', cardImage(deck, koenig));
});
