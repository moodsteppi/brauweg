import { describe, expect, it } from 'vitest';

import { stageAusApp } from './FeedbackWidget';

describe('Marienkäfer in der App', () => {
  it('erscheint, wenn die App mit staging spricht (TestFlight), nie gegen www (Store)', () => {
    expect(stageAusApp('https://staging.brauweg-spielen.de')).toBe('staging');
    expect(stageAusApp('https://dev.brauweg-spielen.de')).toBe('staging');
    expect(stageAusApp('https://www.brauweg-spielen.de')).toBeNull();
    expect(stageAusApp('https://dev.beispiel.de')).toBeNull();
    expect(stageAusApp('http://localhost:3000')).toBeNull();
    expect(stageAusApp(undefined)).toBeNull();
    expect(stageAusApp('kaputt')).toBeNull();
  });
});
