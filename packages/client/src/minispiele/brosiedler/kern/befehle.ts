/**
 * Brosiedler-Kern: der eine Eingang für alle Befehle.
 *
 * Spieler und Bots gehen durch dieselbe Tür (Plan, Abschnitt 5: keine
 * Sonderrechte). Jeder Befehl prüft vollständig und ändert erst danach den
 * Stand; ein abgelehnter Befehl hinterlässt nichts. Die Gründe sind feste
 * Kennungen (`GRUENDE` im Katalog), die Oberfläche übersetzt sie.
 */

import { SCHIFFE, STUFEN, WAREN, WASSER, istGebaeudeId } from './katalog';
import { gebaeudeMit, sicher } from './abgeleitet';
import { abreissen, bauen, bezahle, kannBezahlen, stilllegen, strasse, strasseEntfernen } from './bauen';
import { feldVon, handel, pruefeAngriff, pruefeRoute, schiffMit, setzeKurs, weg } from './schiffe';
import { aufforsten } from './wald';
import type { Befehl, Ergebnis, Spielstand } from './typen';

const ganz = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

export function befehl(stand: Spielstand, spieler: number, b: Befehl): Ergebnis {
  if (!ganz(spieler) || !stand.spieler[spieler]) return { ok: false, grund: 'unbekannter_spieler' };
  if (!b || typeof b !== 'object') return { ok: false, grund: 'unbekannter_befehl' };
  sicher(stand);
  switch (b.art) {
    case 'bauen':
      // `in` ließe geerbte Namen wie „constructor“ durch, und der Bau scheiterte
      // dann mit einem falschen Grund statt mit „unbekanntes Gebäude“.
      if (!istGebaeudeId(b.gebaeude)) return { ok: false, grund: 'unbekanntes_gebaeude' };
      return bauen(stand, spieler, b.gebaeude, b.x, b.y, b.drehung ?? 0);
    case 'abreissen':
      return abreissen(stand, spieler, b.id);
    case 'strasse':
      return strasse(stand, spieler, b.felder);
    case 'strasseEntfernen':
      return strasseEntfernen(stand, spieler, b.felder);
    case 'stilllegen':
      return stilllegen(stand, spieler, b.id, b.still);
    case 'aufstiegSperre': {
      const idx = STUFEN.indexOf(b.stufe);
      if (idx < 1) return { ok: false, grund: 'ungueltig' };
      stand.spieler[spieler].aufstiegSperre[idx] = !!b.gesperrt;
      return { ok: true };
    }
    case 'schiffBauen': {
      const werft = ganz(b.werft) ? gebaeudeMit(stand, b.werft) : undefined;
      if (!werft || werft.art !== 'werft') return { ok: false, grund: 'keine_werft' };
      if (werft.besitzer !== spieler) return { ok: false, grund: 'nicht_eigen' };
      if (werft.bau) return { ok: false, grund: 'werft_belegt' };
      const def = typeof b.schiff === 'string' && Object.hasOwn(SCHIFFE, b.schiff) ? SCHIFFE[b.schiff] : undefined;
      if (!def || !def.baubar) return { ok: false, grund: 'ungueltig' };
      if (def.kampf && !stand.einstellungen.kampf) return { ok: false, grund: 'kampf_aus' };
      if (STUFEN.indexOf(def.stufe) > stand.spieler[spieler].hoechsteStufe) return { ok: false, grund: 'stufe_fehlt' };
      const grund = kannBezahlen(stand, spieler, werft.insel, def.kosten);
      if (grund) return { ok: false, grund };
      bezahle(stand, spieler, werft.insel, def.kosten);
      werft.bau = { art: b.schiff, rest: def.bauzeit };
      return { ok: true };
    }
    case 'route': {
      const s = ganz(b.schiff) ? schiffMit(stand, b.schiff) : undefined;
      if (!s) return { ok: false, grund: 'nicht_gefunden' };
      if (s.besitzer !== spieler) return { ok: false, grund: 'nicht_eigen' };
      if (s.art !== 'handelsschiff') return { ok: false, grund: 'kein_handelsschiff' };
      if (b.route === null) {
        s.route = null;
        s.halt = 0;
        return { ok: true };
      }
      const grund = pruefeRoute(stand, spieler, b.route);
      if (grund) return { ok: false, grund };
      // Bleiben die Inseln dieselben, ändern sich nur die Mengen: Dann fährt
      // das Schiff weiter, wohin es gerade fährt. Sonst schickte jedes
      // Nachjustieren einer Menge die ganze Flotte zurück an den ersten Halt.
      const gleicheInseln =
        !!s.route &&
        s.route.halte.length === b.route.halte.length &&
        s.route.halte.every((h, i) => h.insel === b.route!.halte[i].insel);
      // Eine Kopie, damit die Oberfläche ihr Objekt weiter bearbeiten kann, ohne die Fahrt zu ändern.
      s.route = {
        halte: b.route.halte.map((h) => ({
          insel: h.insel,
          laden: h.laden.map((l) => ({ ware: l.ware, menge: l.menge })),
          entladen: [...h.entladen],
        })),
      };
      if (gleicheInseln) return { ok: true };
      s.halt = 0;
      if (s.zustand === 'faehrt') {
        s.weg = [];
        s.zustand = 'liegt';
      }
      s.ziel = -1;
      return { ok: true };
    }
    case 'fahren': {
      const s = ganz(b.schiff) ? schiffMit(stand, b.schiff) : undefined;
      if (!s) return { ok: false, grund: 'nicht_gefunden' };
      if (s.besitzer !== spieler) return { ok: false, grund: 'nicht_eigen' };
      const k = stand.karte;
      if (!ganz(b.x) || !ganz(b.y) || b.x < 0 || b.y < 0 || b.x >= k.breite || b.y >= k.hoehe) return { ok: false, grund: 'ausserhalb' };
      const ziel = b.y * k.breite + b.x;
      if (k.boden[ziel] !== WASSER) return { ok: false, grund: 'kein_wasser' };
      // Erst den Weg suchen, dann umstellen: Ein abgelehnter Befehl darf
      // Route und Angriff nicht schon gelöscht haben (Kopf dieser Datei).
      if (!weg(stand, feldVon(stand, s), ziel)) return { ok: false, grund: 'kein_wasser' };
      s.route = null;
      s.angriff = -1;
      setzeKurs(stand, s, ziel);
      s.ziel = ziel;
      return { ok: true };
    }
    case 'handel':
      if (!(WAREN as readonly string[]).includes(b.ware)) return { ok: false, grund: 'ungueltig' };
      return handel(stand, spieler, b.insel, b.ware, b.menge);
    case 'aufforsten':
      return aufforsten(stand, spieler, b.felder);
    case 'handelsauftraege': {
      if (!Array.isArray(b.auftraege) || b.auftraege.length > 50) return { ok: false, grund: 'auftrag_ungueltig' };
      const gesehen = new Set<string>();
      for (const a of b.auftraege) {
        if (!a || !(WAREN as readonly string[]).includes(a.ware)) return { ok: false, grund: 'auftrag_ungueltig' };
        if (a.richtung !== 'kaufen' && a.richtung !== 'verkaufen') return { ok: false, grund: 'auftrag_ungueltig' };
        if (!ganz(a.grenze) || a.grenze < 0 || a.grenze > 10000) return { ok: false, grund: 'auftrag_ungueltig' };
        const schluessel = `${a.ware}:${a.richtung}`;
        if (gesehen.has(schluessel)) return { ok: false, grund: 'auftrag_ungueltig' };
        gesehen.add(schluessel);
      }
      stand.spieler[spieler].handelsauftraege = b.auftraege.map((a) => ({ ware: a.ware, richtung: a.richtung, grenze: a.grenze }));
      return { ok: true };
    }
    case 'angriff': {
      const s = ganz(b.schiff) ? schiffMit(stand, b.schiff) : undefined;
      if (!s) return { ok: false, grund: 'nicht_gefunden' };
      if (s.besitzer !== spieler) return { ok: false, grund: 'nicht_eigen' };
      if (b.ziel === null) {
        s.angriff = -1;
        return { ok: true };
      }
      if (!ganz(b.ziel)) return { ok: false, grund: 'ungueltig' };
      const grund = pruefeAngriff(stand, spieler, s, b.ziel);
      if (grund) return { ok: false, grund };
      s.angriff = b.ziel;
      s.route = null;
      s.ziel = -1;
      s.weg = [];
      s.zustand = 'liegt';
      return { ok: true };
    }
    default:
      return { ok: false, grund: 'unbekannter_befehl' };
  }
}
