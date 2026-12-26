// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/protokoll.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Nachrichten zwischen Client und Server (JSON, später binär).
import type { Absicht } from './bewegung.js';
import type { DingZeile, InventarSicht } from './kampf.js';
import type { Ausgang } from './runde.js';
import type { FahrzeugZeile } from './fahrzeuge.js';
import type { Flug } from './flug.js';
import type { PingZeile } from './pings.js';

export type Modus = 'solo' | 'duo' | 'trio' | 'squad';
export const TEAMGROESSE: Record<Modus, number> = { solo: 1, duo: 2, trio: 3, squad: 4 };
export const PLAETZE = 24;
export const TAKT = 30; // Simulationsschritte je Sekunde
export const SKINS = ['kuh', 'basis', 'astronaut', 'lebkuchen', 'rennfahrer', 'weihnacht'] as const;

export interface Eingabe extends Absicht {
  seq: number; zielen?: boolean; schuss?: boolean;
  /** Fadenkreuz-Strahl (nur Menschen, beim Zielen/Schießen): Höhe über den Füßen an der Figur in m und Steigung je m waagerecht – für Kopftreffer */
  zielA?: number; zielS?: number;
  /** 20.12.: Schussrichtung (rad) zum Ziel unter dem Fadenkreuz – die Schulterkamera sitzt seitlich, der Blick allein schoss 1,55 m daneben */
  zielG?: number;
  /** 22.12.: Steigung der Kugel (m je m) von der Waffe zum Punkt unter dem Fadenkreuz; −1 bei zielSeite = Kamera über der linken Schulter */
  zielK?: number; zielSeite?: number;
  /** 20.12. (Robin: „Spieler treffen gefühlt nicht möglich durch die Verzögerung“): Server-Takt, den der Client für andere Spieler gerade
   *  zeigt (Interpolation) – der Server wertet Schüsse auf Spieler gegen deren Lage zu diesem Takt (höchstens 400 ms zurück) */
  sicht?: number;
  /** 20.12.: dasselbe für die Zombies (die zeigt der Client mit eigenem Verzug von 110 ms) */
  zsicht?: number;
  nutzen?: boolean; wechseln?: boolean; nachladen?: boolean; heilen?: boolean; werfen?: boolean; /** 19.12.: 1 = Molotow statt Granate werfen */ wurfArt?: number;
  /** Hotbar-Platz (13.12.), solange gedrückt: 1 Nahkampf, 2 Fernwaffe, 3 Verband, 4 Erste Hilfe, 5 Bretter */
  platz?: number;
  /** 21.12. (Robin: „bei E sammelt man auf, das Versteck braucht eine eigene Taste“): Versteck wählen, Barrikade bauen, einlagern (X) */
  versteck?: boolean;
  /** Versteck: alles aus dem Lager holen */
  lager?: boolean;
  /** Versteck-Ausbau Nr. (1-basiert), solange die Taste gedrückt ist */
  bauen?: number;
  /** Ablegen: laufende Nr. (jede neue Nr. = einmal ablegen), Art-Nr., Anzahl, bei Sachen aus der Leiste der Platz (1–5) */
  ablegen?: [number, number, number, number?];
  /** Plätze tauschen: laufende Nr., von, nach (1–5) */
  umsetzen?: [number, number, number];
  /** 22.12.: umlagern im Versteck: laufende Nr., 1 = holen / 0 = einlagern, Art-Nr., Anzahl, Feld im Fach (−1 = Beute), Platz der Leiste (1–5) */
  lagern?: [number, number, number, number, number, number?];
}

/**
 * Nur in brauweg (23.12.2026): Fassung des Netzprotokolls, hochzählen bei jeder Änderung, die ein älterer Client nicht lesen kann.
 * Seit 2 schickt der Server Zombies, Spieler und Autos nur noch als Änderung; ein alter Client ohne dieses Feld liefe sonst
 * ohne Zombies weiter. Das Gateway lässt ihn stattdessen neu laden (raid.ts, `veraltet`).
 * Seit 3 hat welt/grundrisse.grk andere Wände (Bauformen): Beide Seiten rechnen damit Kollision und die Nummern der umfahrbaren
 * Gegenstände. Ein Tab von vor dem Deploy hätte die alte Welt im Speicher, liefe gegen andere Wände und fände kacheln2 nicht mehr.
 * Seit 4 hat welt/grundrisse.grk wieder andere Wände (Barfüßerstraße, Theaterstraße, Carré), und die Kacheln heißen kacheln5.
 */
export const NETZ_FASSUNG = 4;

export type AnServer =
  /** gruppe: Kennung der Broweg-Gruppe (Lobby) – alle mit derselben Kennung kommen ins selbe Team (12.12.) */
  | { t: 'hallo'; /** NETZ_FASSUNG des Clients */ fassung?: number; name: string; skin: string; modus: Modus; gruppe?: string;
      /** 21.12.: geheime Kennung dieses Browser-Tabs – wer nach einem Abbruch damit zurückkommt, bekommt seine Figur wieder (Raum.wiederkommen) */ platz?: string }
  /** 21.12.: bewusst gegangen (Zur Lobby) – Figur nicht aufheben */
  | { t: 'tschuess' }
  | { t: 'ein'; e: Eingabe[] }
  /** 20.12.: Welt geladen, Ladebildschirm weg – verlängert die Warte-Lobby (Raum.geladenMelden) */
  | { t: 'geladen' }
  /** 23.12.: Ping setzen (x, y, z, art aus PING_ARTEN) oder einen eigenen wegnehmen (weg = Ping-Id); der Server prüft alles (pings.ts) */
  | { t: 'ping'; x?: number; y?: number; z?: number; art?: string; weg?: number }
  /** nur lokale Proben (Server mit GR_PROBE=1): Figur an einen Punkt setzen */
  | { t: 'probe'; x: number; y: number; /** 20.12.: Ding geben (nur Proben); 23.12. auch 'zombies', 'spieler', 'messung' (Antwort zprobe, sprobe, messung) */ gib?: string; n?: number }
  /** 23.12.: Empfänger hat eine Meldung verpasst – nächster Stand bitte mit allen Zombies (ZOMBIE_VOLL) */
  | { t: 'zvoll' }
  /** 23.12.: dasselbe für die Spielerzeilen (SPIELER_VOLL, spielerdaten.ts) */
  | { t: 'svoll' };

/** Spieler im Schnappschuss: id, x, y, z, blick, vx, vy, vz, zustand-bits, leben.
 *  Bits: 1 am Boden, 2 zielt, 4 heilt, 8 lädt nach, 16 tot; Waffe in der Hand = (bits >> 8) & 255 (Art-Nr.); 1<<16 trägt Schutzweste (20.12.);
 *  (bits >> 17) & 255 = Fernwaffe auf dem Rücken (20.12., Art-Nr., 0 = keine) */
/*  20.12.: optionales 11. Feld = Seltenheit der Waffe in der Hand (fehlt bei 0 und bei alten Servern) */
export type SpielerZeile = [number, number, number, number, number, number, number, number, number, number, ...number[]];
/** Zombie im Schnappschuss: id, x, y, z, blick, tempo, zustand */
/** id, x, y, z, blick, tempo, zustand, art (Index in ZOMBIE_ARTEN, 12.12.) */
/** id, x, y, z, blick, tempo, zustand, art, merkmale (19.12., Bits: 1 brennt, 2 lauert, 4 rennt (Koloss-Ansturm), 8 benommen; fehlt = 0) */
export type ZombieZeile = [number, number, number, number, number, number, number, number, number?];

export interface Steckbrief { id: number; name: string; skin: string; team: number; bot: boolean; /** erledigte Spieler dieser Runde */ kills?: number }

/** Spielerteil von „stand“ und „zw“ (23.12., SpielerSender → SpielerEmpfang in spielerdaten.ts). Fehlt sb, ist s der ganze Stand.
 *  Sonst baut die Meldung auf der des Takts sb (= Takt davor, „stand“ und „zw“ abwechselnd) auf: s neue oder anders geformte Zeilen ganz,
 *  sd Differenzen [id, dx, dy, dz, dblick, dvx, dvy, dvz, dbits, dleben, …] in ganzen Zahlen (Lage 1e-4, Tempo 1e-3, Rest 1), hinten
 *  fehlende Felder = 0, ungeänderte Spieler fehlen ganz; sr weggefallene Nummern. */
export interface SpielerTeil { s?: SpielerZeile[]; sd?: number[][]; sr?: number[]; sb?: number }
/** Zombieteil von „stand“ (23.12., Horde.zeilenNeu → ZombieEmpfang in zombies.ts): z ganze Zeilen, zd Differenzen, zr weggefallene Nummern,
 *  zb Takt der Meldung, auf der zd/zr aufbauen – fehlt zb, ist z der ganze Stand */
export interface ZombieTeil { z: ZombieZeile[]; zd?: number[][]; zr?: number[]; zb?: number }

export type AnClient =
  | { t: 'willkommen'; id: number; team: number; modus: Modus; spieler: Steckbrief[]; dinge: DingZeile[]; runde?: RundeInfo | null; umgerissen?: number[] }
  | { t: 'dazu'; s: Steckbrief }
  /** 20.12.: zwischen zwei Ständen nur die Spielerzeilen (Server schickt so Spielerlagen mit 30/s statt 15/s) */
  | ({ t: 'zw'; tick: number } & SpielerTeil)
  | { t: 'weg'; id: number }
  /** 23.12.: alle Pings des eigenen Teams (nur an dieses Team, bei jeder Änderung und alle 2 s, solange es welche gibt) */
  | { t: 'pings'; p: PingZeile[] }
  | ({ t: 'stand'; tick: number; ack: number; ereignisse?: unknown[]; inv?: InventarSicht; r?: (number | string)[]; v?: VersteckZeile[]; b?: BarrikadeZeile[]; /** fahrbare Autos (12.12.) */ f?: FahrzeugZeile[] } & SpielerTeil & ZombieTeil)
  /** nur Proben (GR_PROBE=1): ganze Zombiezeilen dieser Verbindung, Spielerzeilen des zuletzt gesendeten Takts, Rechenzeit der Sendestelle */
  | { t: 'zprobe'; tick: number; z: ZombieZeile[] }
  | { t: 'sprobe'; tick: number; s: SpielerZeile[] }
  | { t: 'messung'; ms: number; /** davon Spielerzeilen samt Differenz */ spieler: number; takte: number };

/** Barrikade: haus, hp, team; Fenster eines Verstecks (22.12.) zusätzlich: Nr. ab 1, x, y, nx, ny (nach innen), hp-max – auch mit hp 0 (aufgebrochen) */
export type BarrikadeZeile = [number, number, number, ...number[]];
/** Versteck: team, haus, barrikade-hp, hp-max, dinge im lager, wert im lager, ausbau-bits */
export type VersteckZeile = [number, number, number, number, number, number, number];

/** riese (19.12. Abend): Platz des Bosses für die Karte, fehlt = keiner */
export interface RundeInfo { tempo: number;
  /** alle möglichen Ausgänge; welcher es wird, steht ab Nacht 2 in der Rundenzeile */
  ausgaenge: Ausgang[];
  /** 22.12.: Szenario der Zone in Worten */
  lage: { name: string; text: string };
  /** wann sich der Kreis bewegt: von, bis (Rundenzeit) */
  wechsel: [number, number][]; riese?: [number, number];
  /** 20.12. Nacht: Abwürfe, die gerade fallen (für Spieler, die später dazukommen): x, y, z, Falldauer, schon vergangen, Drehung */
  abwuerfe?: [number, number, number, number, number, number][];
  /** 21.12.: Linie des Fliegers (für Bild und Karte), fehlt ohne Absprung */
  flug?: Flug;
  /** 21.12.: Runde schon vorbei (Beitritt in der Wartezeit bis zur nächsten) – die Wertung, damit der Client sie gleich zeigt */
  ende?: { team: number; punkte: number; gerettet: number; namen: string[] }[] }

export const BIT = { BODEN: 1, ZIELT: 2, HEILT: 4, LAEDT: 8, TOT: 16, RAUS: 32, FALL: 64, GLEIT: 128, WESTE: 1 << 16, FLUG: 1 << 25, /** 22.12.: umgehauen, kriecht – Team kann ihn hochholen; Leben = Restkraft, 12. Feld = Fortschritt der Hilfe in % */ UNTEN: 1 << 26 } as const;
/** Koerper.luft aus den Zustandsbits */
export const luftAus = (bits: number) => bits & BIT.FLUG ? 4 : (bits & (BIT.FALL | BIT.GLEIT)) === (BIT.FALL | BIT.GLEIT) ? 3 : bits & BIT.FALL ? 1 : bits & BIT.GLEIT ? 2 : 0;
