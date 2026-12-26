/**
 * Was die Webseite im PC-Client (apps/windows) zusätzlich tut — und nur dort.
 *
 * 1. **Kartstrecken still vorladen.** Die Hülle gibt Chromiums Plattencache
 *    4 GB (haupt.cjs). Hier wird er gefüllt: Kurz nach dem Start holt der
 *    Client die HD-Dateien aller Strecken (`ladeliste.json`, Stufe `hd` —
 *    am PC fährt man „ultra“, qualitaet.ts), langsam und nacheinander. Das
 *    nächste Rennen fragt dann je Datei nur noch „unverändert?“ (der Server
 *    schickt `.glb` mit `no-cache`) und lädt nichts mehr herunter. Einmal am
 *    Tag reicht; neue Modelle kommen so spätestens am nächsten Tag mit.
 * 2. **Update-Hinweis.** Die Hülle lädt Updates selbst und spielt sie beim
 *    Beenden ein; wer den Client tagelang offen lässt, bekommt hier einen
 *    Knopf „Jetzt neu starten“.
 *
 * Kein React: Beides hängt an keinem Bildschirm, und so muss App.tsx davon
 * nichts wissen. Im Browser und in den Handy-Apps tut diese Datei nichts.
 */

import { t } from './i18n';
import { tf } from './i18n/einsetzen';
import { inApp, pcClient } from './laufzeit';
import { istTestAdresse } from './testumgebung';

/**
 * Fester Link auf den Installer (.github/workflows/pc-client.yml): Release
 * `pc-aktuell`, auf staging die Staging-Fassung aus `pc-staging` — die
 * Produktion kann die PC-Anmeldung erst ab dem nächsten Update-Tag, und wer
 * auf staging testet, braucht eine Hülle, die staging lädt. dev bekommt
 * dieselbe: Eine eigene Hülle für dev gibt es nicht, sie lädt also staging.
 */
export function pcDownloadAdresse(host: string): string {
  return istTestAdresse(host) || host === 'localhost'
    ? 'https://github.com/moodsteppi/brauweg/releases/download/pc-staging/BroweGGames-Staging-Setup.exe'
    : 'https://github.com/moodsteppi/brauweg/releases/download/pc-aktuell/BroweGGames-Setup.exe';
}
export const PC_DOWNLOAD = pcDownloadAdresse(typeof location === 'undefined' ? '' : location.hostname);

/**
 * Den Installer anbieten: nur im Browser unter Windows — nicht im Client
 * selbst und nicht in den Handy-Apps. Steht an zwei Stellen (Leiste oben im
 * Querformat, Einstellungen), deshalb hier und nicht im Bildschirm.
 */
export const pcDownloadAnbieten: boolean =
  !pcClient && !inApp && typeof navigator !== 'undefined' && /Windows/.test(navigator.userAgent);

const VORRAT_SCHLUESSEL = 'brauweg.pc.vorrat';
/** Erst wenn der Start durch ist und niemand mehr auf die Startseite wartet. */
const VORRAT_NACH_MS = 45_000;
/** Zwei gleichzeitig: Die Leitung bleibt frei fürs Spielen nebenher. */
const GLEICHZEITIG = 2;

type Ladeliste = Record<string, { hd?: readonly string[] }>;

/** Alle HD-Dateien aller Strecken, jede einmal. Rein, für den Test. */
export function vorratsliste(liste: Ladeliste): string[] {
  const alle = new Set<string>();
  for (const strecke of Object.values(liste)) for (const url of strecke.hd ?? []) alle.add(url);
  return [...alle].filter((url) => url.startsWith('/') && !url.startsWith('//'));
}

function heute(): string {
  return new Date().toISOString().slice(0, 10);
}

async function holen(url: string): Promise<void> {
  try {
    const antwort = await fetch(url, { priority: 'low' } as RequestInit);
    // Ganz lesen, sonst landet die Datei nicht vollständig im Plattencache.
    await antwort.arrayBuffer();
  } catch {
    // Offline oder abgebrochen: Beim nächsten Start ist wieder ein Tag.
  }
}

async function vorratAnlegen(): Promise<void> {
  if (localStorage.getItem(VORRAT_SCHLUESSEL) === heute()) return;
  const { default: liste } = await import('./minispiele/kart/ladeliste.json');
  const schlange = vorratsliste(liste as Ladeliste);
  const arbeiter = Array.from({ length: GLEICHZEITIG }, async () => {
    for (let url = schlange.shift(); url; url = schlange.shift()) await holen(url);
  });
  await Promise.all(arbeiter);
  localStorage.setItem(VORRAT_SCHLUESSEL, heute());
}

function updateHinweis(version: string): void {
  if (document.getElementById('pc-update')) return;
  const leiste = document.createElement('div');
  leiste.id = 'pc-update';
  leiste.setAttribute('role', 'status');
  leiste.style.cssText =
    'position:fixed;right:16px;bottom:16px;z-index:9999;display:flex;gap:12px;align-items:center;' +
    'padding:10px 14px;border-radius:12px;background:#14291f;border:1.5px solid #c8902c;color:#f3ead7;' +
    'font:700 14px system-ui,sans-serif;box-shadow:0 6px 18px #0008';
  const text = document.createElement('span');
  text.textContent = tf('pc-client.updateBereit', { version });
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.textContent = t('pc-client.updateJetzt');
  knopf.style.cssText =
    'padding:7px 14px;border-radius:8px;border:0;background:#f5c02e;color:#2a1a00;font:800 14px system-ui,sans-serif;cursor:pointer';
  knopf.addEventListener('click', () => void pcClient?.updateEinspielen());
  leiste.append(text, knopf);
  document.body.append(leiste);
}

/** Einmal beim Start aufrufen (main.tsx). Außerhalb des PC-Clients ohne Wirkung. */
export function pcClientEinrichten(): void {
  if (!pcClient) return;
  document.documentElement.classList.add('pc-client');
  pcClient.beiUpdate(updateHinweis);
  window.setTimeout(() => void vorratAnlegen().catch(() => undefined), VORRAT_NACH_MS);
}
