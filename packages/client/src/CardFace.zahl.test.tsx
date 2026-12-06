import { cleanup, fireEvent, render } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, expect, it } from 'vitest';

import { CardFront } from './CardFace';
import { DECKS, deckById } from './decks';

afterEach(cleanup);

/*
 * Kein Bildblatt bringt Sieben und Acht mit (nur Neun bis Ass). In Schwimmen,
 * Skat, Bauernskat und Mau-Mau lag dort bis zum 06.12.2026 eine nackte
 * Textkarte in der Bildhand (Tom: „die 7 ist verbuggt“). Jetzt eine gezeichnete
 * Zahlkarte im selben Format — für jedes Bildblatt und alle 32 Karten.
 */
it('jede der 32 Karten hat in jedem Bildblatt ein Bild oder eine gezeichnete Zahlkarte, nie die nackte Textkarte', () => {
  const farben = ['C', 'S', 'H', 'D'] as const;
  const werte = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
  for (const deck of DECKS.filter((d) => d.dir && (!d.games || d.games.includes('skat')))) {
    for (const suit of farben) {
      for (const rank of werte) {
        const { container } = render(<CardFront card={{ suit, rank, id: 0 }} deck={deck} />);
        // Wie im Browser: Nur eine Datei, die es nicht gibt, löst `error` aus.
        const img = container.querySelector('img');
        const pfad = img?.getAttribute('src');
        if (img && pfad && !existsSync(join(__dirname, '..', 'public', pfad))) fireEvent.error(img);
        const nackt = container.querySelector('.pc-text:not(.pc-zahl)');
        expect(nackt, `${deck.id} ${suit}${rank}`).toBeNull();
        cleanup();
      }
    }
  }
});

it('die Zahlkarte zeigt sieben bzw. acht Augen', () => {
  const { container } = render(<CardFront card={{ suit: 'C', rank: '7', id: 0 }} deck={deckById('pinguin')} />);
  const img = container.querySelector('img');
  if (img) fireEvent.error(img);
  expect(container.querySelector('.pc-zahl')).not.toBeNull();
  expect(container.querySelectorAll('.pc-zahl text').length).toBe(2 + 7 + 2);
});
