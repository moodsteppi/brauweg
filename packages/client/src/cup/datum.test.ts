import { afterEach, describe, expect, it, vi } from 'vitest';
import { berlinerTag } from './datum';

describe('berlinerTag', () => {
  afterEach(() => vi.restoreAllMocks());

  it('wechselt um Mitternacht in Berlin, mit führenden Nullen', () => {
    expect(berlinerTag(new Date('2026-12-31T22:59:59Z'))).toBe('2026-12-31');
    expect(berlinerTag(new Date('2026-12-31T23:00:00Z'))).toBe('2027-01-01');
  });

  it('hängt nicht daran, wie der Browser ein ganzes Datum schreibt', () => {
    // So schreiben Chromium 110 und Firefox 110/111 auch bei `en-CA`.
    // `format` ist im Browser ein Getter, in den TypeScript-Typen aber eine Methode, und die lehnt `spyOn` hier ab.
    const art = Intl.DateTimeFormat.prototype as unknown as { format: unknown };
    vi.spyOn(art, 'format', 'get').mockReturnValue(() => '1/3/2027');
    expect(berlinerTag(new Date('2027-01-03T11:00:00Z'))).toBe('2027-01-03');
  });
});
