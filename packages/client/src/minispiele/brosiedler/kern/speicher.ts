/**
 * Brosiedler-Kern: Speichern und Laden.
 *
 * Gespeichert wird nur, was sich nicht aus der Saat ergibt. Das Gelände
 * (Boden, Höhe, Inselnummer) erzeugt `laden` neu aus der Saat — 65 536 Felder
 * je dreimal ins JSON zu schreiben hieße bei jedem Speichern (alle 30 s)
 * ein halbes Megabyte. Bäume und Straßen ändern sich im Spiel und kommen als
 * Bitfeld in Base64 mit (je 8 KB roh). Alles Abgeleitete (Einfluss, Netz,
 * Belegung) baut `laden` aus den Gebäuden neu auf.
 *
 * Die Versionsnummer steht vorn. Ein Stand mit fremder Version wird
 * abgelehnt statt halb gelesen: Ein still falsch geladener Spielstand ist
 * schlimmer als eine klare Meldung.
 */

import { neuAbleiten } from './abgeleitet';
import { SPIELSTAND_VERSION } from './spiel';
import type { Spielstand } from './typen';
import { erzeugeWelt } from './welt';

const ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Bitfeld (0/1 je Eintrag) → Base64. Ohne `btoa`, das es nicht überall gibt. */
export function bitsNachText(feld: Uint8Array): string {
  const bytes = new Uint8Array(Math.ceil(feld.length / 8));
  for (let i = 0; i < feld.length; i++) if (feld[i]) bytes[i >> 3] |= 1 << (i & 7);
  let r = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    r += ZEICHEN[(n >> 18) & 63] + ZEICHEN[(n >> 12) & 63];
    r += i + 1 < bytes.length ? ZEICHEN[(n >> 6) & 63] : '=';
    r += i + 2 < bytes.length ? ZEICHEN[n & 63] : '=';
  }
  return r;
}

export function textNachBits(text: string, laenge: number): Uint8Array {
  const werte = new Int16Array(128).fill(-1);
  for (let i = 0; i < ZEICHEN.length; i++) werte[ZEICHEN.charCodeAt(i)] = i;
  const bytes = new Uint8Array(Math.ceil(laenge / 8));
  const wert = (i: number) => {
    const v = i < text.length ? werte[text.charCodeAt(i) & 127] : -1;
    return v >= 0 ? v : 0;
  };
  let b = 0;
  for (let i = 0; i < text.length && b < bytes.length; i += 4) {
    const n = (wert(i) << 18) | (wert(i + 1) << 12) | (wert(i + 2) << 6) | wert(i + 3);
    for (const teil of [(n >> 16) & 255, (n >> 8) & 255, n & 255]) if (b < bytes.length) bytes[b++] = teil;
  }
  const feld = new Uint8Array(laenge);
  for (let i = 0; i < laenge; i++) feld[i] = (bytes[i >> 3] >> (i & 7)) & 1;
  return feld;
}

export function speichern(stand: Spielstand): string {
  return JSON.stringify({
    version: stand.version,
    saat: stand.saat,
    takt: stand.takt,
    zufall: stand.zufall,
    einstellungen: stand.einstellungen,
    inseln: stand.inseln,
    spieler: stand.spieler,
    gebaeude: stand.gebaeude,
    schiffe: stand.schiffe,
    naechsteId: stand.naechsteId,
    haendler: stand.haendler,
    naechsterPirat: stand.naechsterPirat,
    ereignisse: stand.ereignisse,
    naechsteEreignisNr: stand.naechsteEreignisNr,
    kartenVersion: stand.kartenVersion,
    gebaeudeVersion: stand.gebaeudeVersion,
    baum: bitsNachText(stand.karte.baum),
    strasse: bitsNachText(stand.karte.strasse),
  });
}

export function laden(text: string): Spielstand {
  const d = JSON.parse(text);
  if (!d || typeof d !== 'object') throw new Error('brosiedler: kein Spielstand');
  if (d.version !== SPIELSTAND_VERSION) throw new Error(`brosiedler: Spielstand-Version ${d.version} passt nicht zu ${SPIELSTAND_VERSION}`);
  const welt = erzeugeWelt(d.saat);
  const n = welt.karte.breite * welt.karte.hoehe;
  welt.karte.baum = textNachBits(d.baum, n);
  welt.karte.strasse = textNachBits(d.strasse, n);
  const stand: Spielstand = {
    version: d.version,
    saat: d.saat,
    takt: d.takt,
    zufall: d.zufall,
    einstellungen: d.einstellungen,
    karte: welt.karte,
    inseln: d.inseln,
    spieler: d.spieler,
    gebaeude: d.gebaeude,
    schiffe: d.schiffe,
    naechsteId: d.naechsteId,
    haendler: d.haendler,
    naechsterPirat: d.naechsterPirat,
    ereignisse: d.ereignisse,
    naechsteEreignisNr: d.naechsteEreignisNr,
    kartenVersion: d.kartenVersion,
    gebaeudeVersion: d.gebaeudeVersion,
    abgeleitet: null as never,
  };
  neuAbleiten(stand);
  return stand;
}
