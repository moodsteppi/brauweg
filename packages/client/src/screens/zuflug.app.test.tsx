import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useZuflug } from './Zuflug';

/**
 * Edelsteine werden auch in der App gutgeschrieben (Stufenkisten), im Kopf
 * stehen sie dort aber nicht. Der Zuflug legte trotzdem sein „+10" mit
 * Edelstein an und räumte es erst wieder ab, wenn er sein Ziel nicht fand.
 */

const umgebung = vi.hoisted(() => ({ steine: true }));
vi.mock('../laufzeit', async () => ({ ...(await vi.importActual<object>('../laufzeit')), mitEdelsteinen: () => umgebung.steine }));

const bilder: string[] = [];
let waechter: MutationObserver;

beforeEach(() => {
  // jsdom kennt kein `animate`; ohne es spränge die Zahl, statt zu fliegen.
  Element.prototype.animate = vi.fn(() => ({ cancel: vi.fn() }) as unknown as Animation);
  localStorage.setItem('brauweg.kopfstand.k1', JSON.stringify({ trophaeen: 5, muenzen: 100, edelsteine: 3 }));
  bilder.length = 0;
  // Mitschreiben statt am Ende nachsehen: Das Schild war nur für einen Augenblick da.
  waechter = new MutationObserver((liste) => {
    for (const m of liste)
      for (const k of m.addedNodes) if (k instanceof Element) k.querySelectorAll('img').forEach((b) => bilder.push(b.getAttribute('src') ?? ''));
  });
  waechter.observe(document.body, { childList: true, subtree: true });
});

afterEach(() => {
  waechter.disconnect();
  cleanup();
  localStorage.clear();
  delete (Element.prototype as Partial<Element>).animate;
});

function Kopf(): React.JSX.Element {
  const { ebene } = useZuflug({ trophaeen: 5, muenzen: 100, edelsteine: 13 }, true, 'k1');
  return <>{ebene}</>;
}

it.each([
  ['in der App ohne', false, []],
  ['auf der Webseite mit', true, ['/hub/symbol-edelstein.webp']],
])('Zuflug %s Edelstein', async (_name, steine, erwartet) => {
  umgebung.steine = steine;
  render(<Kopf />);
  await act(async () => {});
  expect(bilder).toEqual(erwartet);
  // Der Stand ist in beiden Fällen gemerkt, sonst käme der Flug später nach.
  expect(JSON.parse(localStorage.getItem('brauweg.kopfstand.k1')!).edelsteine).toBe(13);
});
