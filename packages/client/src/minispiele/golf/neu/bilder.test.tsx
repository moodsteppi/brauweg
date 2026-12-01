import { act, render } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { GemaltesBild, TITELBILD, kursbild } from './bilder';

/*
 * Gemalte Bilder erst zeigen, wenn sie geladen haben (CLAUDE.md, „Kein
 * `<img>` auf eine Datei, die es noch nicht gibt"): Bis dahin — und wenn die
 * Datei fehlt — steht der Ersatz, nie ein leerer Kasten.
 *
 * jsdom lädt keine Bilder. Deshalb steht hier ein nachgestelltes `Image`,
 * das je nach Pfad lädt oder scheitert, sobald der Test es sagt.
 */

type Hoerer = (() => void) | null;

class Probebild {
  static offen: Probebild[] = [];
  onload: Hoerer = null;
  onerror: Hoerer = null;
  naturalWidth = 0;
  src = '';

  constructor() {
    Probebild.offen.push(this);
  }

  /** Lässt alle wartenden Bilder laden — außer denen, deren Pfad „fehlt" enthält. */
  static async entscheide(): Promise<void> {
    await act(async () => {
      for (const bild of Probebild.offen.splice(0)) {
        if (bild.src.includes('fehlt')) bild.onerror?.();
        else {
          bild.naturalWidth = 256;
          bild.onload?.();
        }
      }
      await Promise.resolve();
      await Promise.resolve();
    });
  }
}

describe('GemaltesBild', () => {
  const echtesImage = globalThis.Image;
  beforeAll(() => {
    globalThis.Image = Probebild as unknown as typeof Image;
  });
  afterAll(() => {
    globalThis.Image = echtesImage;
  });

  it('zeigt den Ersatz, bis das Bild geladen hat — dann das Bild', async () => {
    const pfad = '/golf/neu/probe-da.webp';
    const { container } = render(<GemaltesBild pfad={pfad} ersatz={<span data-ersatz="">Miniatur</span>} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[data-ersatz]')).not.toBeNull();

    await Probebild.entscheide();
    const bild = container.querySelector('img');
    expect(bild).toHaveAttribute('src', pfad);
    // Schmückend: Was es zeigt, steht daneben als Text.
    expect(bild).toHaveAttribute('alt', '');
    expect(container.querySelector('[data-ersatz]')).toBeNull();
  });

  it('bleibt beim Ersatz, wenn es die Datei nicht gibt', async () => {
    const { container } = render(<GemaltesBild pfad="/golf/neu/fehlt.webp" ersatz={<span data-ersatz="">Miniatur</span>} />);
    await Probebild.entscheide();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[data-ersatz]')).not.toBeNull();
  });

  it('zeigt ohne Ersatz gar nichts statt eines leeren Kastens', async () => {
    const { container } = render(<GemaltesBild pfad="/golf/neu/fehlt-auch.webp" />);
    expect(container).toBeEmptyDOMElement();
    await Probebild.entscheide();
    expect(container).toBeEmptyDOMElement();
  });

  it('fragt je Bild nur einmal: Ein zweiter Einbau zeigt es sofort', async () => {
    const pfad = '/golf/neu/probe-einmal.webp';
    const erster = render(<GemaltesBild pfad={pfad} />);
    await Probebild.entscheide();
    expect(erster.container.querySelector('img')).not.toBeNull();
    erster.unmount();

    const vorher = Probebild.offen.length;
    const zweiter = render(<GemaltesBild pfad={pfad} />);
    expect(zweiter.container.querySelector('img')).not.toBeNull();
    expect(Probebild.offen.length).toBe(vorher);
  });

  it('kennt die Pfade von Titelbild und Kursbildern', () => {
    expect(TITELBILD).toBe('/golf/neu/titel.webp');
    expect(kursbild('eisberg')).toBe('/golf/neu/kurs-eisberg.webp');
  });
});
