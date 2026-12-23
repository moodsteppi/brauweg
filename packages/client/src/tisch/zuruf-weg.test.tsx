import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';

import { ZurufHinweis } from './emote';
import { zurufTextApp } from './zuruf-weg';

/** Gegenstück zu `zuruf-weg.app.test.tsx`: Auf der Webseite gilt der Text des Tisches. */
it('lässt auf der Webseite den Shop-Text des Tisches stehen', () => {
  expect(zurufTextApp()).toBeNull();
  const { container } = render(<ZurufHinweis titel="Zurufe" text="Gibt es im Shop." knopf="Gut" onClose={() => undefined} />);
  expect(container.textContent).toContain('Gibt es im Shop.');
});

/*
 * Doppelkopf und Skat lassen sich ohne vollständige Partie nicht rendern;
 * hier genügt, dass alle vier Tische das gemeinsame Blatt benutzen — nur
 * darin sitzt die Weiche.
 */
it.each(['Table', 'SkatTable', 'WizardTable', 'CambioTable'])('%s zeichnet den Hinweis über ZurufHinweis', (name) => {
  const quelle = readFileSync(join(process.cwd(), 'src/screens', `${name}.tsx`), 'utf8');
  expect(quelle).toMatch(/zeigeEmoteHinweis && \(\s*<ZurufHinweis/);
});
