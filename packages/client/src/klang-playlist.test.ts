import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  vi.resetModules();
});

it('spielt fünf verschiedene Stücke im Kreis und behält beim Stummschalten die Position', async () => {
  let player: TestAudio | undefined;
  class TestAudio extends EventTarget {
    src = '';
    paused = true;
    constructor() { super(); player = this; }
    async play() { this.paused = false; }
    pause() { this.paused = true; }
  }
  vi.stubGlobal('Audio', TestAudio);
  const klang = await import('./klang');
  klang.musikAn(true);
  const musik = player!;
  const erstes = musik.src;
  const titel = new Set([erstes]);
  for (let i = 0; i < 4; i++) {
    musik.dispatchEvent(new Event('ended'));
    titel.add(musik.src);
  }
  expect(titel.size).toBe(5);
  const letztes = musik.src;
  klang.setzeEinstellungen({ musik: 0 });
  expect(musik.paused).toBe(true);
  klang.setzeEinstellungen({ musik: 40 });
  expect(musik.paused).toBe(false);
  expect(musik.src).toBe(letztes);
  musik.dispatchEvent(new Event('ended'));
  expect(musik.src).toBe(erstes);
});
