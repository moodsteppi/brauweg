import { describe, expect, it } from 'vitest';

import { nimmLochAuf, type ReplayEingabe } from '../replay';
import { GOLF_NEU_KARTEN } from './bahnkatalog';

/*
 * „Loch nochmal ansehen" zeigte in Golf neu nach jedem Loch und im Abschluss
 * nur „nicht verfügbar": Das Replay löste die Bahnkennungen gegen den ALTEN
 * Katalog auf, in dem keine neue Bahn steht. GolfNeu gibt deshalb
 * `GOLF_NEU_KARTEN` mit — und genau damit muss die Aufzeichnung gelingen.
 */
describe('Replay mit den Bahnen von Golf neu', () => {
  const neue = GOLF_NEU_KARTEN.filter((k) => k.id.startsWith('neu-')).slice(0, 2).map((k) => k.id);
  const eingabe: ReplayEingabe = {
    saat: 7,
    sitze: 2,
    loecher: neue.length,
    botSitze: [1],
    botStufe: 'standard',
    bahnen: neue,
    modus: 'fun',
    ereignisse: [],
  };

  it('findet die neuen Bahnen im Katalog von Golf neu', () => {
    expect(neue.length).toBe(2);
    const aufzeichnung = nimmLochAuf(eingabe, 0, GOLF_NEU_KARTEN);
    expect(aufzeichnung).not.toBeNull();
    expect(aufzeichnung!.karte.id).toBe(neue[0]);
  });

  it('der alte Katalog kennt sie nicht (der Fehler von vorher)', () => {
    expect(nimmLochAuf(eingabe, 0)).toBeNull();
  });
});
