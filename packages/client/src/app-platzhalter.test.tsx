import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TastenbelegungAbschnitt } from './eingabe/Tastenbelegung';
import { MehrSeite } from './minispiele/mememory/MehrSeite';

/**
 * Was die App weglässt, weil es dort nur angekündigt wäre: Apple lehnt
 * Platzhalter und „kommt bald“ ab (App Review Guideline 2.1). Auf der
 * Webseite bleiben sie stehen. Die Clantruhe prüfen ClanChat.test.tsx (App)
 * und ClanLaden.test.tsx (Webseite).
 */

const ort = vi.hoisted(() => ({ app: false }));

vi.mock('./laufzeit', async () => {
  const echt = await vi.importActual<typeof import('./laufzeit')>('./laufzeit');
  return {
    ...echt,
    get inApp() {
      return ort.app;
    },
  };
});

afterEach(() => {
  cleanup();
  ort.app = false;
});

describe('Platzhalter', () => {
  it('Mememory, „Mehr“: auf der Webseite mit Baustelle und Freunden', () => {
    render(<MehrSeite wartende={0} onKasten={vi.fn()} />);
    expect(screen.getByText('Im Bau')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Freunde/ })).toBeDisabled();
  });

  it('Mememory, „Mehr“: in der App nur der Vorschlagskasten', () => {
    ort.app = true;
    render(<MehrSeite wartende={0} onKasten={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Vorschlagskasten/ })).toBeEnabled();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByText('Im Bau')).not.toBeInTheDocument();
  });

  it('Tastenbelegung: nur auf der Webseite', () => {
    const { container, unmount } = render(<TastenbelegungAbschnitt />);
    expect(screen.getByRole('heading', { name: 'Tastenbelegung' })).toBeInTheDocument();
    expect(container).not.toBeEmptyDOMElement();
    unmount();
    ort.app = true;
    const app = render(<TastenbelegungAbschnitt />);
    expect(app.container).toBeEmptyDOMElement();
  });
});
