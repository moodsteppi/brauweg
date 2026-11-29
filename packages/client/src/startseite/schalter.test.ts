import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { liesStartseitenSchalter } from './schalter';

/*
 * Der Schalter der neuen Startseite. Seit dem 29.11.2026 ist sie Standard;
 * die alte bleibt über `?startseite=alt` erreichbar und merkt sich.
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

  it('steht ohne Parameter auf NEU (seit dem 29.11.2026 Standard)', () => {
    expect(liesStartseitenSchalter()).toBe(true);
  });

  it('?startseite=alt schaltet zurück, merkt es sich, ?startseite=neu nimmt es zurück', () => {
    oeffne('?startseite=alt');
    expect(liesStartseitenSchalter()).toBe(false);
    oeffne('');
    expect(liesStartseitenSchalter()).toBe(false);
    oeffne('?startseite=neu');
    expect(liesStartseitenSchalter()).toBe(true);
    oeffne('');
    expect(liesStartseitenSchalter()).toBe(true);
  });
});
