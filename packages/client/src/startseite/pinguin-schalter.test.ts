import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { liesPinguinSchalter } from './pinguin-schalter';

/*
 * Probe-Weiche fuer den neuen Grundpinguin: aus ohne Parameter, ?pinguin=neu
 * schaltet ein und merkt sich, ?pinguin=alt nimmt es zurueck.
 */

function oeffne(suche: string): void {
  window.history.replaceState(null, '', `/${suche}`);
}

describe('Schalter ?pinguin=neu', () => {
  beforeEach(() => {
    localStorage.clear();
    oeffne('');
  });
  afterEach(() => {
    localStorage.clear();
    oeffne('');
  });

  it('steht ohne Parameter auf dem bisherigen Pinguin', () => {
    expect(liesPinguinSchalter()).toBe(false);
  });

  it('?pinguin=neu schaltet ein und merkt es sich, ?pinguin=alt nimmt es zurueck', () => {
    oeffne('?pinguin=neu');
    expect(liesPinguinSchalter()).toBe(true);
    oeffne('');
    expect(liesPinguinSchalter()).toBe(true);
    oeffne('?pinguin=alt');
    expect(liesPinguinSchalter()).toBe(false);
    oeffne('');
    expect(liesPinguinSchalter()).toBe(false);
  });
});
