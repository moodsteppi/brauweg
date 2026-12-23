/**
 * Wer Proben (`/probe/…`) und Entwickler-Werkzeuge (`?dev=…`) oeffnen darf.
 *
 * Sie laufen ohne Anmeldung und fragen den Umfang nicht. In der Produktion
 * waren damit Teile erreichbar, die dort nicht freigegeben sind — der
 * Runner, die Tafelrunde-Oberflaeche (Release-Pruefung 27.10.2026). Deshalb
 * gibt es sie nur im Dev-Server, auf staging und auf dem eigenen Rechner.
 *
 * **Eine Liste des Erlaubten, nicht des Verbotenen:** Die Produktion hat
 * mehrere Adressen (brauweg-spielen.de und broweggames.de, je mit und ohne
 * www, dazu die Herkuenfte der beiden Apps). Wer sie aufzaehlt, vergisst eine
 * — und die naechste neue Domain stuende wieder offen.
 *
 * **Warum nicht `me.stage`:** Das kommt erst mit `/api/me`; entschieden wird
 * hier vor dem ersten Bild und ohne Netz. Eine Build-Variable ginge auch,
 * muesste aber in Railway und in beiden App-Bauten richtig stehen.
 *
 * **In der Produktion bleibt nichts davon frei.** Nachgesehen am 23.12.2026:
 * Gebraucht wird dort kein Werkzeug; die Store-Bilder
 * (`werkzeug/store/screenshots.mjs`, `/probe/manufaktur`) entstehen gegen
 * staging.
 */
import { apiBase } from './laufzeit';

/** Der Teil von `window.location`, der hier zaehlt — in Tests nachgestellt. */
export type Ort = Pick<Location, 'hostname' | 'pathname' | 'search' | 'hash'>;

function testHost(host: string): boolean {
  return host === 'staging.brauweg-spielen.de' || host === 'localhost' || host === '127.0.0.1';
}

/**
 * Zuerst zaehlt, woher die SEITE kommt, erst danach der Server der App:
 * `screenshots.mjs` laedt die Seite von staging, nennt ihr als `apiBase` aber
 * die Produktion, damit im QR-Code die echte Adresse steht. Umgekehrt kommt
 * die Seite in einer App immer aus dem Paket (`brauweg://app`,
 * `appassets.androidplatform.net`) — dort unterscheidet nur `apiBase` den
 * TestFlight-Bau gegen staging von der Store-App.
 */
export function werkzeugeErlaubt(ort: Ort = window.location): boolean {
  if (import.meta.env.DEV) return true;
  if (testHost(ort.hostname.toLowerCase())) return true;
  if (!apiBase) return false;
  try {
    return testHost(new URL(apiBase).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** Ist das Werkzeug `?dev=<name>` gefragt — und auf dieser Ausgabe erlaubt? */
export function isDevFlag(name: string, ort: Ort = window.location): boolean {
  if (!werkzeugeErlaubt(ort)) return false;
  const { search, hash, pathname } = ort;
  const params = new URLSearchParams(search);
  if (params.get('dev') === name) return true;
  // Manche Browser/Embeds liefern faelschlich ?dev%3D… — das fangen wir ab.
  if (params.has(`dev=${name}`)) return true;
  const decoded = decodeURIComponent(search);
  if (new RegExp(`(?:^|[?&])dev=${name}(?:&|$)`).test(decoded)) return true;
  if (pathname === `/dev/${name}` || pathname.endsWith(`/dev/${name}`)) return true;
  if (hash === `#${name}` || hash === `#/dev/${name}` || hash.includes(`dev=${name}`)) return true;
  return false;
}

/** Ist die Probe `/probe/<name>` gefragt — und auf dieser Ausgabe erlaubt? */
export function istProbe(name: string, ort: Ort = window.location): boolean {
  if (!werkzeugeErlaubt(ort)) return false;
  const { pathname, hash, search } = ort;
  if (pathname === `/probe/${name}`) return true;
  if (hash === `#/probe/${name}`) return true;
  return new URLSearchParams(search).get('probe') === name;
}
