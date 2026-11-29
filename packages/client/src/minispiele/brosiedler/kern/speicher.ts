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
import { GEBAEUDE, SCHIFFSARTEN, WAREN, istGebaeudeId } from './katalog';
import { SPIELSTAND_VERSION } from './spiel';
import type { Karte, Spielstand } from './typen';
import { erzeugeWelt } from './welt';

const ganz = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const zahl = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Prüft einen gelesenen Stand, bevor daraus etwas aufgebaut wird: Typen,
 * Ids, Verweise, Katalogschlüssel und Grundflächen. Ein unbekanntes
 * Gebäude ließ `neuAbleiten` sonst mitten im Aufbau abstürzen, zwei
 * überlappende Gebäude zerschrieben still die Belegung.
 */
function pruefeStand(d: Record<string, unknown>, karte: Karte, inselZahl: number): void {
  const kaputt = (was: string): never => {
    throw new Error(`brosiedler: Spielstand beschädigt (${was})`);
  };
  for (const f of ['takt', 'zufall', 'naechsteId', 'naechsterPirat', 'naechsteEreignisNr', 'kartenVersion', 'gebaeudeVersion'] as const) {
    if (!ganz(d[f]) || (d[f] as number) < 0) kaputt(f);
  }
  if (d.letzteBotEroberung !== undefined && d.letzteBotEroberung !== null && !ganz(d.letzteBotEroberung)) kaputt('letzteBotEroberung');
  if (!obj(d.einstellungen)) kaputt('einstellungen');
  const lagerOk = (l: unknown) => obj(l) && WAREN.every((w) => zahl(l[w]) && (l[w] as number) >= 0);
  if (!obj(d.haendler) || !lagerOk(d.haendler.vorrat) || !lagerOk(d.haendler.nachfrage)) kaputt('haendler');
  if (!Array.isArray(d.ereignisse)) kaputt('ereignisse');

  const spieler = d.spieler;
  if (!Array.isArray(spieler) || spieler.length < 1 || spieler.length > 4) kaputt('spieler');
  const spielerZahl = (spieler as unknown[]).length;
  (spieler as unknown[]).forEach((s, i) => {
    if (!obj(s) || s.id !== i || !zahl(s.taler) || !ganz(s.heimat) || s.heimat < -1 || s.heimat >= inselZahl) kaputt(`spieler ${i}`);
    const sp = s as Record<string, unknown>;
    if (!ganz(sp.hoechsteStufe) || !Array.isArray(sp.aufstiegSperre) || !Array.isArray(sp.handelsauftraege) || !obj(sp.ziele)) kaputt(`spieler ${i}`);
  });
  const besitzerOk = (b: unknown) => ganz(b) && b >= -1 && b < spielerZahl;

  const inseln = d.inseln;
  if (!Array.isArray(inseln) || inseln.length !== inselZahl) kaputt('inseln');
  (inseln as unknown[]).forEach((i, nr) => {
    if (!obj(i) || i.id !== nr || !besitzerOk(i.besitzer) || !lagerOk(i.lager) || !Array.isArray(i.fruchtbarkeiten)) kaputt(`insel ${nr}`);
  });

  const gebaeude = d.gebaeude;
  if (!Array.isArray(gebaeude)) kaputt('gebaeude');
  const ids = new Set<number>();
  const belegt = new Uint8Array(karte.breite * karte.hoehe);
  for (const roh of gebaeude as unknown[]) {
    if (!obj(roh) || !ganz(roh.id) || roh.id <= 0 || ids.has(roh.id)) kaputt('gebaeude-id');
    const g = roh as Record<string, unknown> & { id: number };
    ids.add(g.id);
    if (!istGebaeudeId(g.art)) kaputt(`gebaeude ${g.id}: art`);
    const n = GEBAEUDE[g.art as keyof typeof GEBAEUDE].groesse;
    if (!ganz(g.x) || !ganz(g.y) || g.x < 0 || g.y < 0 || g.x + n > karte.breite || g.y + n > karte.hoehe) kaputt(`gebaeude ${g.id}: lage`);
    if (!ganz(g.insel) || g.insel < 0 || g.insel >= inselZahl || !besitzerOk(g.besitzer)) kaputt(`gebaeude ${g.id}: insel`);
    if (!ganz(g.hafen) || g.hafen < -1 || g.hafen >= belegt.length) kaputt(`gebaeude ${g.id}: hafen`);
    for (let dy = 0; dy < n; dy++) {
      for (let dx = 0; dx < n; dx++) {
        const f = ((g.y as number) + dy) * karte.breite + (g.x as number) + dx;
        if (belegt[f] || karte.insel[f] !== g.insel) kaputt(`gebaeude ${g.id}: grundflaeche`);
        belegt[f] = 1;
      }
    }
  }

  const schiffe = d.schiffe;
  if (!Array.isArray(schiffe)) kaputt('schiffe');
  for (const roh of schiffe as unknown[]) {
    if (!obj(roh) || !ganz(roh.id) || roh.id <= 0 || ids.has(roh.id)) kaputt('schiff-id');
    const s = roh as Record<string, unknown> & { id: number };
    ids.add(s.id);
    if (!(SCHIFFSARTEN as readonly unknown[]).includes(s.art)) kaputt(`schiff ${s.id}: art`);
    if (!zahl(s.x) || !zahl(s.y) || !Array.isArray(s.weg) || !ganz(s.wegIndex) || !obj(s.ladung)) kaputt(`schiff ${s.id}`);
    if (!ganz(s.besitzer) || s.besitzer < -2 || s.besitzer >= spielerZahl) kaputt(`schiff ${s.id}: besitzer`);
    if ((s.weg as unknown[]).some((f) => !ganz(f) || f < 0 || f >= belegt.length)) kaputt(`schiff ${s.id}: weg`);
    if (s.route !== null) {
      const r = s.route;
      if (!obj(r) || !Array.isArray(r.halte) || r.halte.some((h: unknown) => !obj(h) || !ganz(h.insel) || h.insel < 0 || h.insel >= inselZahl)) {
        kaputt(`schiff ${s.id}: route`);
      }
    }
  }
  if ((d.naechsteId as number) <= Math.max(0, ...ids)) kaputt('naechsteId');
}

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

/**
 * Base64 → Bitfeld. Streng: Der Text muss genau die Länge haben, die
 * `bitsNachText` für `laenge` Bits schreibt, nur aus dem Alphabet bestehen
 * und richtig aufgefüllt sein. Vorher las ein leerer oder verstümmelter Text
 * still als „keine Straßen“ — ein Spielstand ohne Wege statt einer Meldung.
 */
export function textNachBits(text: string, laenge: number): Uint8Array {
  const zahlBytes = Math.ceil(laenge / 8);
  if (typeof text !== 'string' || text.length !== Math.ceil(zahlBytes / 3) * 4) throw new Error('brosiedler: Bitfeld hat die falsche Länge');
  const rest = zahlBytes % 3;
  const polster = rest === 0 ? 0 : 3 - rest;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (i >= text.length - polster ? c !== '=' : !ZEICHEN.includes(c)) throw new Error('brosiedler: Bitfeld enthält ungültige Zeichen');
  }
  const werte = new Int16Array(128).fill(-1);
  for (let i = 0; i < ZEICHEN.length; i++) werte[ZEICHEN.charCodeAt(i)] = i;
  const bytes = new Uint8Array(zahlBytes);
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
    letzteBotEroberung: stand.letzteBotEroberung,
    baum: bitsNachText(stand.karte.baum),
    strasse: bitsNachText(stand.karte.strasse),
  });
}

export function laden(text: string): Spielstand {
  const d = JSON.parse(text);
  if (!d || typeof d !== 'object') throw new Error('brosiedler: kein Spielstand');
  // Version 2 unterscheidet sich nur darin, dass ihre Welt nie neu gewürfelt
  // wurde: Ihre Gebäude stehen auf dem Gelände des ersten Wurfs. Alle neuen
  // Felder sind dort optional und fehlen einfach.
  if (d.version !== SPIELSTAND_VERSION && d.version !== 2) {
    throw new Error(`brosiedler: Spielstand-Version ${d.version} passt nicht zu ${SPIELSTAND_VERSION}`);
  }
  if (!Number.isSafeInteger(d.saat) || d.saat < 0) throw new Error('brosiedler: Spielstand ohne gültige Saat');
  const welt = erzeugeWelt(d.saat, d.version === 2);
  const n = welt.karte.breite * welt.karte.hoehe;
  welt.karte.baum = textNachBits(d.baum, n);
  welt.karte.strasse = textNachBits(d.strasse, n);
  pruefeStand(d, welt.karte, welt.inseln.length);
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
    ...(ganz(d.letzteBotEroberung) ? { letzteBotEroberung: d.letzteBotEroberung } : {}),
    abgeleitet: null as never,
  };
  neuAbleiten(stand);
  return stand;
}
