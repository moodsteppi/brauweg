'use strict';

/**
 * Die Entscheidungen der Hülle als reine Funktionen — ohne Electron, damit
 * `node --test` sie prüfen kann.
 *
 * Die Hülle lädt die echte Webseite, statt den Client einzupacken wie die
 * iOS-App (Robin, 09.12.2026: „nicht extra pflegen müssen"). Apple prüft jede
 * App-Version, Windows nicht — darum braucht der PC keinen eigenen Stand, und
 * jeder Deploy ist sofort auch hier. Gepflegt wird nur diese Hülle.
 */

const PRODUKTION = 'https://www.brauweg-spielen.de';
const STAGING = 'https://staging.brauweg-spielen.de';

/**
 * Welche Seite die Hülle lädt. `--staging` für Tests gegen staging,
 * `--ziel=<adresse>` für den eigenen Dev-Server (`npm run lokal`).
 * Eine Umgebungsvariable gibt es bewusst nicht: Ein vergessenes
 * BROWEG_ZIEL auf einem Spielerrechner wäre unsichtbar.
 */
function zielAdresse(argv) {
  for (const arg of argv) {
    if (arg === '--staging') return STAGING;
    if (arg.startsWith('--ziel=')) {
      const wert = arg.slice('--ziel='.length);
      try {
        const url = new URL(wert);
        if (url.protocol === 'http:' || url.protocol === 'https:') return url.origin;
      } catch {
        // Unlesbar: lieber die Produktion als ein weißes Fenster.
      }
    }
  }
  return PRODUKTION;
}

/**
 * Bleibt eine Adresse in der Hülle? Nur die eigene Herkunft. Alles andere
 * (Impressum-Links, Discord, Anbieter-Seiten) gehört in den richtigen
 * Browser: Dort ist der Nutzer angemeldet, und eine fremde Seite bekäme in
 * der Hülle sonst die Brücke `BRAUWEG_PC` mit.
 */
function bleibtInHuelle(adresse, ziel) {
  try {
    return new URL(adresse).origin === new URL(ziel).origin;
  } catch {
    return false;
  }
}

/** Darf eine Adresse überhaupt nach draußen gegeben werden? Nur Web und Mail. */
function darfNachDraussen(adresse) {
  try {
    const p = new URL(adresse).protocol;
    return p === 'https:' || p === 'http:' || p === 'mailto:';
  } catch {
    return false;
  }
}

/**
 * Taste für Vollbild: F11 wie im Browser, Alt+Enter wie in Spielen.
 * `eingabe` ist Electrons `Input` aus `before-input-event`.
 */
function istVollbildTaste(eingabe) {
  if (eingabe.type !== 'keyDown') return false;
  if (eingabe.key === 'F11') return true;
  return eingabe.key === 'Enter' && eingabe.alt && !eingabe.control && !eingabe.shift;
}

/**
 * Ein Link `broweggames://beitritt/ABC123` (Einladung aus dem Chat) wird
 * zur Seite `/beitritt/ABC123`. Nur bekannte Pfade — der Link kommt von
 * außen, und ein beliebiger Pfad wäre ein offenes Tor in die eigene Seite.
 */
const LINK_PFADE = [/^\/beitritt\/[A-Za-z0-9_-]{1,32}$/, /^\/broremote$/, /^\/pc-anmeldung$/];

function pfadAusLink(link) {
  if (typeof link !== 'string' || !link.startsWith('broweggames://')) return null;
  // Punktpfade löst URL still auf (`beitritt/../../api` → `/beitritt/api`);
  // ein Link mit so etwas ist nie ein echter Einladungslink.
  if (/\.\.|%2e/i.test(link)) return null;
  let url;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  // Bei broweggames://beitritt/ABC ist „beitritt" der Host.
  const pfad = '/' + [url.host, url.pathname.replace(/^\/+/, '')].filter(Boolean).join('/');
  const sauber = pfad.replace(/\/+$/, '');
  if (!LINK_PFADE.some((m) => m.test(sauber))) return null;
  return sauber + (url.search.length <= 200 ? url.search : '');
}

/**
 * Fenstergröße aus der letzten Sitzung, aber nur, wenn sie noch auf einen
 * Bildschirm passt (Monitor abgesteckt). Sonst 1600 × 900, die Größe der
 * Entwürfe; kleiner als 1280 × 720 wird das Fenster nie.
 */
const MIN_BREITE = 1280;
const MIN_HOEHE = 720;

function fensterRahmen(gemerkt, arbeitsflaechen) {
  const vorgabe = { width: 1600, height: 900 };
  if (!gemerkt || typeof gemerkt !== 'object') return vorgabe;
  const { x, y, width, height } = gemerkt;
  if (![x, y, width, height].every((z) => Number.isFinite(z))) return vorgabe;
  const passt = arbeitsflaechen.some(
    (f) => x >= f.x - 8 && y >= f.y - 8 && x + Math.min(width, 200) <= f.x + f.width && y + 40 <= f.y + f.height,
  );
  if (!passt) return vorgabe;
  return { x, y, width: Math.max(MIN_BREITE, width), height: Math.max(MIN_HOEHE, height), maximiert: gemerkt.maximiert === true };
}

module.exports = {
  PRODUKTION,
  STAGING,
  MIN_BREITE,
  MIN_HOEHE,
  zielAdresse,
  bleibtInHuelle,
  darfNachDraussen,
  istVollbildTaste,
  pfadAusLink,
  fensterRahmen,
};
