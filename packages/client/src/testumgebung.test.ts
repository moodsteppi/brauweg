// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { istTestAdresse, istTestumgebung } from './testumgebung';

const LIVE = ['brauweg-spielen.de', 'www.brauweg-spielen.de', 'broweggames.de', 'www.broweggames.de'];
// Seitenherkunft der beiden Apps: Dort entscheidet `apiBase`, nie der Host der Seite.
const APP = ['app', 'appassets.androidplatform.net'];
const FREMD = [
  '',
  'dev.beispiel.de',
  'staging.beispiel.de',
  'dev.broweggames.de',
  'dev.brauweg-spielen.de.boese.de',
  'xdev.brauweg-spielen.de',
  'irgendwas.up.railway.app',
];

describe('Testumgebung', () => {
  it.each(['staging.brauweg-spielen.de', 'dev.brauweg-spielen.de', 'DEV.Brauweg-Spielen.de'])('%s: ja', (host) => {
    expect(istTestAdresse(host)).toBe(true);
    expect(istTestumgebung(host)).toBe(true);
  });

  it.each([...LIVE, ...APP, ...FREMD])('"%s": nein', (host) => {
    expect(istTestAdresse(host)).toBe(false);
    expect(istTestumgebung(host)).toBe(false);
  });

  it.each(['localhost', '127.0.0.1'])('%s: eigener Rechner, aber keine Adresse im Netz', (host) => {
    expect(istTestumgebung(host)).toBe(true);
    expect(istTestAdresse(host)).toBe(false);
  });
});
