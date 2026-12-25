import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/*
 * Die Kegelbühne stößt 60 ms nach dem Aufbau ein `resize` an, damit die Leinwand ihre Größe misst. Wer die Bahn in
 * diesen 60 ms verlässt, bekam das Ereignis trotzdem — in der CI hieß das „window is not defined". Die Leinwand ist
 * hier ein Platzhalter, der nur `onCreated` meldet: jsdom hat kein WebGL.
 */
vi.mock('@react-three/fiber', async (echt) => {
  const { useEffect } = await import('react');
  return {
    ...(await echt<typeof import('@react-three/fiber')>()),
    Canvas: ({ onCreated }: { onCreated: (s: unknown) => void }) => {
      useEffect(() => onCreated({ gl: { domElement: document.createElement('canvas') }, scene: {}, camera: {} }), []);
      return null;
    },
  };
});
vi.mock('./ton', async (echt) => ({ ...(await echt<typeof import('./ton')>()), atmosphaere: () => undefined, tonAus: () => undefined }));

import { Buehne } from './Buehne';

const gemessen = vi.fn();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  gemessen.mockClear();
  window.addEventListener('resize', gemessen);
});
afterEach(() => {
  cleanup();
  window.removeEventListener('resize', gemessen);
  vi.useRealTimers();
});
const bild = <Buehne stehend={1023} wurf={null} vorschau={null} ballFarbe="#c00" onWurfEnde={() => undefined} />;

it('stößt nach 60 ms das Messen an', () => {
  render(bild);
  vi.advanceTimersByTime(60);
  expect(gemessen).toHaveBeenCalledTimes(1);
});

it('nach dem Verlassen nicht mehr', () => {
  const { unmount } = render(bild);
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
