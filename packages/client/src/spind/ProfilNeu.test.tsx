import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { probeKonto } from '../screens/probe-konto';
import { ProfilNeu } from './ProfilNeu';

afterEach(cleanup);

function skinName(avatar: { skin?: string }): string | null | undefined {
  const { container } = render(
    <ProfilNeu me={probeKonto({ avatar })} onZurueck={vi.fn()} onSpind={vi.fn()} onStufen={vi.fn()} onKlanghalle={vi.fn()} konto={null} />,
  );
  return container.querySelector('.sp-platz-unter')?.textContent;
}

it('nennt den Skin, den man sieht', () => {
  expect(skinName({ skin: 'skin-kuh' })).toBe('Kuh-Bro');
});

it('zu einem alten Skin steht der Bro dabei, denn der ist zu sehen', () => {
  expect(skinName({ skin: 'skin-jonas' })).toBe('Bro');
});

it('ohne Skin ist es der Bro', () => {
  expect(skinName({})).toBe('Bro');
});
