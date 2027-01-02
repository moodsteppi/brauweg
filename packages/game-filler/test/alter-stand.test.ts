import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  type FillerPartie,
  type GesehenerStand,
  erlaubteZuege,
  erstellePartie,
  fuehreAus,
  moeglicheBarrieren,
} from '../src/partie.js';
import { DEFAULT_REGELN } from '../src/regeln.js';

/*
 * Ein Zug kann den Stand mitbringen, auf dem er getippt wurde. Kommt er erst
 * an, wenn derselbe Sitz schon wieder dran ist, zaehlt er nicht mehr.
 */

const stand = (partie: FillerPartie): GesehenerStand => ({
  zug: partie.zug,
  mauern: partie.mauernDiesenZug,
});

const faerbe = (partie: FillerPartie): FillerPartie =>
  fuehreAus(partie, partie.dran, erlaubteZuege(partie, partie.dran)[0]!);

describe('Zug mit dem gesehenen Stand', () => {
  it('ein Farbzug zaehlt nicht mehr, wenn die Partie weiter ist', () => {
    const start = erstellePartie({ ...DEFAULT_REGELN, variante: 'klar' }, [0, 1], 1);
    const sitz = start.dran;
    const weiter = faerbe(faerbe(start));
    assert.equal(weiter.dran, sitz);

    const zug = erlaubteZuege(weiter, sitz)[0]!;
    assert.equal(zug.typ, 'faerben');
    if (zug.typ !== 'faerben') return;
    assert.throws(
      () => fuehreAus(weiter, sitz, { ...zug, stand: stand(start) }),
      /anderen Stand/,
    );
    const frisch = fuehreAus(weiter, sitz, { ...zug, stand: stand(weiter) });
    assert.equal(frisch.zug, weiter.zug + 1);
    // Bots und aeltere Apps schicken keinen Stand mit.
    assert.deepEqual(fuehreAus(weiter, sitz, zug), frisch);
  });

  it('eine zweite Mauer zaehlt nur, wenn man die erste gesehen hat', () => {
    let partie = erstellePartie({ ...DEFAULT_REGELN, variante: 'extreme' }, [0, 1], 1);
    for (let i = 0; i < 40 && moeglicheBarrieren(partie, partie.dran).length < 2; i++) {
      partie = faerbe(partie);
    }
    const sitz = partie.dran;
    const [von, nach] = moeglicheBarrieren(partie, sitz)[0]!;
    const eine = fuehreAus(partie, sitz, { typ: 'barriere', von, nach, stand: stand(partie) });
    assert.equal(eine.dran, sitz);

    const [a, b] = moeglicheBarrieren(eine, sitz)[0]!;
    const zweite = { typ: 'barriere', von: a, nach: b } as const;
    assert.throws(
      () => fuehreAus(eine, sitz, { ...zweite, stand: stand(partie) }),
      /anderen Stand/,
    );
    assert.equal(fuehreAus(eine, sitz, { ...zweite, stand: stand(eine) }).mauernDiesenZug, 2);

    // Die Farbe danach gilt auch, wenn die Antwort auf die Mauer verloren ging.
    const farbe = erlaubteZuege(eine, sitz)[0]!;
    assert.equal(farbe.typ, 'faerben');
    if (farbe.typ !== 'faerben') return;
    assert.equal(fuehreAus(eine, sitz, { ...farbe, stand: stand(partie) }).zug, eine.zug + 1);
  });
});
