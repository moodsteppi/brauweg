import type { IncomingMessage } from 'node:http';

/**
 * Darf eine Live-Verbindung (WebSocket) mit dieser Herkunft an?
 *
 * Die Pruefung schuetzt vor fremden Seiten, die im Browser eines
 * angemeldeten Spielers eine Verbindung aufbauen (das Cookie ginge mit).
 * Bis zum 06.12.2026 stand dafuer nur `PUBLIC_URL` plus die App in der
 * Liste — die Seite laeuft aber unter mehreren Domains (brauweg-spielen.de
 * und broweggames.de, jeweils mit und ohne www). Wer ueber broweggames.de
 * kam, auch ueber den Flyer-Link, bekam jede Verbindung sofort und ohne
 * Meldung geschlossen: keine Online-Suche, kein Tisch.
 *
 * Deshalb gilt zusaetzlich „gleicher Host": Kommt die Seite vom selben Host,
 * an den die Verbindung geht, ist sie unsere — egal unter welcher Domain.
 * Eine fremde Seite kann den Host-Kopf eines Browser-WebSockets nicht
 * setzen, der Schutz bleibt also derselbe. Eine neue Domain braucht damit
 * keinen Eintrag mehr.
 *
 * Leere Liste = keine Pruefung (Entwicklung, Tests), wie bisher.
 */
export function herkunftErlaubt(
  herkunft: string | undefined,
  anfrage: Pick<IncomingMessage, 'headers'>,
  liste: readonly string[],
): boolean {
  if (liste.length === 0) return true;
  if (!herkunft) return false;
  if (liste.includes(herkunft)) return true;
  return gleicherHost(herkunft, anfrage);
}

function gleicherHost(herkunft: string, anfrage: Pick<IncomingMessage, 'headers'>): boolean {
  let host: string;
  try {
    const url = new URL(herkunft);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    host = url.host.toLowerCase();
  } catch {
    return false;
  }
  const kandidaten = [anfrage.headers.host, anfrage.headers['x-forwarded-host']]
    .flatMap((wert) => (Array.isArray(wert) ? wert : [wert]))
    .flatMap((wert) => (wert ? wert.split(',') : []))
    .map((wert) => wert.trim().toLowerCase())
    .filter(Boolean);
  return kandidaten.includes(host);
}
