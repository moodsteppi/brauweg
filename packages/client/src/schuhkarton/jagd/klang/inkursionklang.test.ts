import { describe, expect, it } from 'vitest';

import { inkursionsklaenge, MARKEN } from './inkursionklang';

describe('Klänge der Inkursion', () => {
  it('beginnt mit dem Riss und hat genau einen Zusammenstoß', () => {
    expect(MARKEN[0]![1]).toBe('riss');
    expect(MARKEN.filter(([, art]) => art === 'stoss')).toHaveLength(1);
  });
  it('läuft vorwärts und beim Zurückdrehen rückwärts', () => {
    expect(inkursionsklaenge(0, 0.04)).toEqual(['ink_riss']);
    expect(inkursionsklaenge(0.04, 0)).toEqual(['ink_riss_rueck']);
  });
  it('holt für Späte nichts nach und bringt jede Art höchstens einmal', () => {
    expect(inkursionsklaenge(null, 1)).toEqual([]);
    expect(inkursionsklaenge(0, 1)).toHaveLength(4);
  });
});
