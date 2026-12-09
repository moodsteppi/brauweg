import { describe, expect, it } from 'vitest';

import { lesePcAnmeldung } from './pc-anmeldung';

const ort = (pathname: string, search = '', hash = '') => ({ pathname, search, hash });
const C = 'a'.repeat(43);

describe('lesePcAnmeldung', () => {
  it('liest im Browser den Prüfwert', () => {
    expect(lesePcAnmeldung(ort('/pc-anmeldung', `?c=${C}`))).toEqual({ art: 'freigeben', c: C, schema: 'broweggames' });
    expect(lesePcAnmeldung(ort('/pc-anmeldung/', `?c=${C}`))).toEqual({ art: 'freigeben', c: C, schema: 'broweggames' });
    // Die Staging-Hülle will ihren Rückweg über ihr eigenes Schema; alles andere ist das normale.
    expect(lesePcAnmeldung(ort('/pc-anmeldung', `?c=${C}&k=staging`))).toEqual({ art: 'freigeben', c: C, schema: 'broweggames-staging' });
    expect(lesePcAnmeldung(ort('/pc-anmeldung', `?c=${C}&k=javascript`))).toEqual({ art: 'freigeben', c: C, schema: 'broweggames' });
  });

  it('liest im Client Code und Geheimnis aus dem Fragment, nie aus der Suche', () => {
    const code = 'b'.repeat(32);
    const v = 'c'.repeat(43);
    expect(lesePcAnmeldung(ort('/pc-anmeldung', '', `#code=${code}&v=${v}`))).toEqual({ art: 'einloesen', code, v });
    // In der Suche stünden beide im Serverprotokoll — das gilt nicht.
    expect(lesePcAnmeldung(ort('/pc-anmeldung', `?code=${code}&v=${v}`))).toBeNull();
  });

  it('ignoriert andere Pfade und kaputte Werte', () => {
    expect(lesePcAnmeldung(ort('/', `?c=${C}`))).toBeNull();
    expect(lesePcAnmeldung(ort('/pc-anmeldung', '?c=kurz'))).toBeNull();
    expect(lesePcAnmeldung(ort('/pc-anmeldung', `?c=${C}<script>`))).toBeNull();
    expect(lesePcAnmeldung(ort('/pc-anmeldung'))).toBeNull();
  });
});
