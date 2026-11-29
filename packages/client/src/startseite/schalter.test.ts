import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { liesStartseitenSchalter } from './schalter';

/*
 * Der Schalter der neuen Startseite. Die Zusage: OHNE Schalter bleibt die
 * heutige Startseite. Also vor allem der Normalfall — und dass sich die Wahl
 * merkt und zurücknehmen lässt.
 */

function oeffne(suche: string): void {
  window.history.replaceState(null, '', `/${suche}`);
}

describe('Schalter ?startseite=neu', () => {
  beforeEach(() => {
    localStorage.clear();
    oeffne('');
  });
  afterEach(() => {
    localStorage.clear();
    oeffne('');
  });

  it('steht ohne Parameter auf ALT', () => {
    expect(liesStartseitenSchalter()).toBe(false);
  });

  it('?startseite=neu schaltet ein, merkt es sich, ?startseite=alt nimmt es zurück', () => {
    oeffne('?startseite=neu');
    expect(liesStartseitenSchalter()).toBe(true);
    oeffne('');
    expect(liesStartseitenSchalter()).toBe(true);
    oeffne('?startseite=alt');
    expect(liesStartseitenSchalter()).toBe(false);
    oeffne('');
    expect(liesStartseitenSchalter()).toBe(false);
  });
});
