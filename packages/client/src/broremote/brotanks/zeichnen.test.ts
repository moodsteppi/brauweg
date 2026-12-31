import { afterEach, expect, it } from 'vitest';
import { setzeSprachwahl } from '../../i18n';
import { windtext } from './zeichnen';

afterEach(() => setzeSprachwahl('de'));

it('das Windschild spricht die Sprache des Spielers', () => {
  expect(windtext(0)).toBe('WINDSTILL');
  setzeSprachwahl('en');
  expect(windtext(0)).toBe('NO WIND');
  expect(windtext(-3)).toBe('WIND ◀ 3 ');
  expect(windtext(7)).toBe('WIND  7 ▶');
});
