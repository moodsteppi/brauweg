// @vitest-environment node
/**
 * Erzeugt den Beispiel-Spielstand für staging (`public/brosiedler/demo/stand.json`).
 * Läuft nur auf Wunsch:
 *
 *   BROSIEDLER_DEMO=1 npx vitest run src/minispiele/brosiedler/kern/demostand
 *
 * Robin wollte am 29.11.2026 „einen Spielstand, der etwas weiter ist“, um
 * das späte Spiel anzusehen, ohne Stunden zu bauen. Dafür spielt ein Bot den
 * Platz des Menschen: Er baut nur über `befehl` (bots.ts), der Stand ist also
 * einer, den ein Mensch genauso hätte erreichen können. Am Ende bekommt der
 * Platz seinen Menschen zurück (`bot = null`).
 */
import { writeFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { laden, neuesSpiel, sichtFuer, speichern, takt } from './index';

const AN = typeof process !== 'undefined' && process.env.BROSIEDLER_DEMO === '1';
// Fünf Stunden: Nach vier stand der Platz seit dem Umbau ganz bei den Kaufleuten, der Adel kam erst
// danach — und um das späte Spiel geht es (Messung im Kopf von katalog.ts).
const MINUTEN = Number(process.env.BROSIEDLER_DEMO_MINUTEN ?? 300);
const SAAT = Number(process.env.BROSIEDLER_DEMO_SAAT ?? 21);

describe.runIf(AN)('Beispiel-Spielstand', () => {
  it(`spielt ${MINUTEN} Minuten mit einem Bot auf dem Platz des Menschen`, () => {
    const s = neuesSpiel({ saat: SAAT, bots: 2, staerke: 'mittel', kampf: true, spielerName: 'Robin' });
    s.spieler[0].bot = { staerke: 'schwer', naechsteHandlung: 1, naechsterAngriff: Number.MAX_SAFE_INTEGER };
    for (let m = 1; m <= MINUTEN; m++) {
      takt(s, 60);
      if (m % 30 === 0) {
        const e = sichtFuer(s, 0).eigen;
        console.log(`min ${m}: ${Math.round(e.taler)} Taler, ${e.bewohnerGesamt} Bewohner (${e.bewohner.bauern}/${e.bewohner.buerger}/${e.bewohner.kaufleute}/${e.bewohner.adel}), ${s.inseln.filter((i) => i.besitzer === 0).length} Inseln, ${s.gebaeude.filter((g) => g.besitzer === 0).length} Gebäude`);
      }
    }
    s.spieler[0].bot = null;
    // Bis zum Bot-Umbau vom 29.11.2026 häufte der Bot ab drei Stunden Taler an, ohne sie auszugeben
    // (180 000 nach vier, 477 000 nach sechs Stunden, Adel nie erreicht; Ursache im Kopf von
    // katalog.ts). Jetzt liegen nach fünf Stunden knapp 60 000 in der Kasse. Die Kappung bleibt als
    // Netz: Mit sehr viel Geld gäbe es nichts mehr zu entscheiden — der Beispielstand soll das späte
    // Spiel zeigen, nicht ein gelöstes.
    s.spieler[0].taler = Math.min(s.spieler[0].taler, 50_000);
    const text = speichern(s);
    // Muss sich laden lassen, sonst steht im Menü ein kaputter Platz.
    expect(laden(text).takt).toBe(s.takt);
    const e = sichtFuer(s, 0).eigen;
    writeFileSync(
      'public/brosiedler/demo/stand.json',
      JSON.stringify({ kopf: { name: 'Robin', takt: s.takt, bewohner: e.bewohnerGesamt, stufe: ['bauern', 'buerger', 'kaufleute', 'adel'].indexOf(e.hoechsteStufe), saat: s.saat }, text }),
    );
    console.log(`geschrieben: ${text.length} Zeichen`);
  }, 1_800_000);
});
