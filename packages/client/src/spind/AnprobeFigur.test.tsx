import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { AnprobeFigur } from './AnprobeFigur';

/*
 * Seit dem 05.12.2026 zeigt die Anprobe nur den ganzen Skin — keine gemalten
 * Hüte und Brillen mehr darüber (die saßen auf den Skins nie sauber).
 */

afterEach(cleanup);

it('zeigt die Figur ohne Ebenen darüber', () => {
  const { container } = render(<AnprobeFigur figur="lea" hoehe="100px" />);
  expect(container.querySelector('.sp-anprobe')).toBeTruthy();
  expect(container.querySelector('.sp-anprobe-ebenen')).toBeNull();
});
