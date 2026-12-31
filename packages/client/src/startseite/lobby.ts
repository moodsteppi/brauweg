/**
 * Die Daten der Klick-Probe „Startseite mit Gruppe“ (Robin, 29.11.2026):
 * Figuren, Emotes, Spielmodi und die Beispiel-Freunde.
 *
 * **Eine Probe, kein Server.** Gruppe, Einladungen und Online-Stand sind hier
 * nachgestellt, damit man den Ablauf am Handy anfassen und mit der heutigen
 * Startseite vergleichen kann (`?startseite=neu|alt`). Echt wird das erst,
 * wenn die Probe abgenommen ist — dann kommen Gruppe und Einladungen in den
 * Server (die Freundschaften liegen dort schon in `friendship`).
 *
 * **Die Figuren** sind eigene 3D-Pinguine (codex-Konzept → TripoSG → Rig mit
 * `riggen-lobby.py` → Bildfolgen mit `bildfolgen-rendern.mjs --satz lobby`).
 * Das Raster unten ist eine Abschrift von `LOBBY_BEWEGUNGEN` dort; wer die
 * Bildzahlen ändert, ändert beide (der Test `lobby.test.ts` hält die Summen
 * gegen die Blattgröße).
 */

import { pinguinNeu } from './pinguin-schalter';
import type { Gruppenziel, RaidTeamgroesse } from '../api';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';

export type Emote = 'stand' | 'winken' | 'tanzen' | 'jubeln' | 'lachen' | 'verbeugen' | 'daumen' | 'schneeball';

export interface Bewegungsraster {
  readonly name: Emote;
  readonly bilder: number;
  readonly schleife: boolean;
  /** Breite einer Zelle als Vielfaches der Zellhöhe. */
  readonly weite: number;
  /** Länge der Bewegung in Sekunden (wie in `riggen-lobby.py`). */
  readonly sekunden: number;
  /** Erste Zeile im Blatt. */
  readonly zeile: number;
}

const ROH: readonly Omit<Bewegungsraster, 'zeile'>[] = [
  { name: 'stand', bilder: 6, schleife: true, weite: 1, sekunden: 1.6 },
  { name: 'winken', bilder: 8, schleife: false, weite: 1, sekunden: 1.2 },
  { name: 'tanzen', bilder: 10, schleife: true, weite: 1.2, sekunden: 1.6 },
  { name: 'jubeln', bilder: 8, schleife: false, weite: 1.2, sekunden: 1.0 },
  { name: 'lachen', bilder: 8, schleife: false, weite: 1, sekunden: 1.2 },
  { name: 'verbeugen', bilder: 8, schleife: false, weite: 1, sekunden: 1.4 },
  { name: 'daumen', bilder: 6, schleife: false, weite: 1, sekunden: 1.0 },
  { name: 'schneeball', bilder: 8, schleife: false, weite: 1.2, sekunden: 0.9 },
];

/** Jede Bewegung steht in genau einer Zeile (kein Umbruch im Lobby-Satz). */
export const RASTER: readonly Bewegungsraster[] = ROH.map((b, i) => ({ ...b, zeile: i }));

/** Spalten des Blatts in Zellhöhen: die breiteste Zeile. */
export const BLATT_SPALTEN = Math.max(...ROH.map((b) => b.bilder * b.weite));
export const BLATT_ZEILEN = ROH.length;

/** Wo die Füße im Bild stehen (Anteil der Zellhöhe, vom Renderer gemessen: „Fusspunkt“). */
export const FUSS = 0.928;
/**
 * Dasselbe für die Tripo-Bros (07.12.2026): Helmkuppel und Zipfelmütze weiten
 * den Ausschnitt, und die Kamera steht seit dem Abend fast auf Augenhöhe
 * (`--grad 4`), daher tiefer als bei den alten Figuren.
 */
export const FUSS_BRO = 0.951;

export function fussVon(figur: Figur): number {
  return BRO_3D.has(figur) ? FUSS_BRO : FUSS;
}

export function rasterVon(emote: Emote): Bewegungsraster {
  return RASTER.find((b) => b.name === emote) ?? RASTER[0]!;
}

/**
 * Die Figuren. Seit dem 07.12.2026 (Robin: „base Skin und dann die beiden als
 * 3 Skins, die bisherigen können raus“) gibt es genau drei Skins, alle in
 * derselben Form (Tripo-Bro „V2“, wie bei Fall Guys variiert nur das Design):
 * `basis` (der Standard-Bro, den jeder hat), `lebkuchen` und `astronaut`.
 * Am selben Abend kamen `rennfahrer` (Rennbrille), `kuh` (Hörner + Ohren)
 * und `weihnacht` (Zipfelmütze) dazu — je mit einem 3D-Teil aus Tripo.
 * Sie stehen in echtem 3D auf der Bühne (Rig + 8 Emotes aus
 * `riggen-lobby.py`), nicht mehr als gemalte 2D-Posen.
 *
 * Die alten Figuren (eisvogel … jonas) bleiben im Typ, weil Kartentisch,
 * Kart, Schwimmen und die Proben sie noch als Bot-Figuren mit eigenen Bildern
 * zeigen. Kaufen oder tragen kann man sie nicht mehr: Ein alter Skin am Konto
 * wird über `figurVonSkin` zum Standard-Bro.
 */
export type Figur = 'basis' | 'lebkuchen' | 'astronaut' | 'rennfahrer' | 'kuh' | 'weihnacht' | 'eisvogel' | 'robin' | 'mia' | 'tom' | 'lea' | 'jonas';
export const FIGUREN: readonly Figur[] = ['basis', 'lebkuchen', 'astronaut', 'rennfahrer', 'kuh', 'weihnacht'];

/** Die Tripo-Bros: Blätter unter `bro` (Standard), sonst unter ihrer Kennung. */
const BRO_3D: ReadonlySet<Figur> = new Set<Figur>(FIGUREN);

/**
 * Datei einer Figur. `basis` hat unter `?pinguin=neu` die neue Fassung
 * (`basis-neu`, pinguin-schalter.ts) — Blatt UND Portraet, damit Kopf oben
 * links und Figur auf der Buehne zusammenpassen.
 */
function datei(figur: Figur): string {
  if (BRO_3D.has(figur)) return figur === 'basis' ? 'bro' : figur;
  return pinguinNeu && NEU_FASSUNG.has(figur) ? `${figur}-neu` : figur;
}

/**
 * Figuren, die hinter `?pinguin=neu` eine neue Fassung haben — seit dem
 * 30.11.2026 alle: betonte Linie zwischen Weiß und Dunkel
 * (`figuren3d/lokal/kanten-betonen.py`) und das scharfe Bühnenblatt
 * (Robin: „schärfer, auch alle Skins“). `basis` ist dort außerdem nackt —
 * Kappe, Brille und Münze werden Teile zum An- und Ablegen.
 */
const NEU_FASSUNG: ReadonlySet<Figur> = new Set<Figur>(['eisvogel', 'robin', 'mia', 'tom', 'lea', 'jonas']);

/** Kantenlänge einer Zelle im normalen Blatt und im Bühnenblatt (Pixel). */
export const BLATT_KANTE = 384;
export const BUEHNE_KANTE = 768;

/**
 * Das scharfe Bühnenblatt einer Bewegung — oder `null`, wenn es keins gibt.
 *
 * Robin (30.11.2026, iPhone): „so richtig scharf wirkt er teils noch nicht“.
 * Allein auf der Bühne ist die Figur dort rund 900 Gerätepixel hoch, die
 * Zelle im Blatt hat 384 — das Bild wird mehr als doppelt hochgezogen. Ein
 * ganzes Blatt in 768 wäre 9216 × 6144 Pixel; das will Safari nicht
 * dekodieren. Deshalb eine Datei je Bewegung (eine Zeile, höchstens 9216 × 768),
 * nachgeladen erst, wenn die Figur wirklich so groß steht (`LobbyFigur.tsx`).
 * Nur für die neuen Fassungen — kein Bild auf eine Datei, die es nicht gibt.
 */
export function buehnenBlattVon(figur: Figur, emote: Emote): string | null {
  if (BRO_3D.has(figur)) return `/start/gruppe/buehne/${datei(figur)}/${emote}.webp`;
  if (!pinguinNeu || !NEU_FASSUNG.has(figur)) return null;
  return `/start/gruppe/buehne/${datei(figur)}/${emote}.webp`;
}

export function blattVon(figur: Figur): string {
  return `/start/gruppe/figuren/${datei(figur)}.webp`;
}

/**
 * Ganzkörper-Vorschau von vorn für die Skin-Kachel im Spind. Robin
 * (07.12.2026): „skin voll zeigen von vorne“ — das Porträt schnitt am Hals ab,
 * und gerade Lebkuchenknöpfe und Raumanzug sitzen am Bauch. Geschnitten aus
 * dem ersten `stand`-Bild der Bühne (seit dem Abend des 07.12. ohnehin gerade
 * von vorn), mit einem gemeinsamen Rahmen für alle Bros. Die alten Figuren
 * haben keine; dort bleibt das Porträt.
 */
export function vorschauVon(figur: Figur): string {
  return BRO_3D.has(figur) ? `/start/spind/vorschau/${datei(figur)}.webp` : portraitVon(figur);
}

export function portraitVon(figur: Figur): string {
  return `/start/gruppe/portraits/${datei(figur)}.webp`;
}

/**
 * Teile des Grundpinguins zum An- und Ablegen (Robin, 30.11.2026: „Wie lege
 * ich Mütze etc. ab?“). Unter `?pinguin=neu` ist `basis` nackt; Kappe, Brille
 * und BG-Münze sind eigene Blätter mit derselben Bewegung, gerendert aus dem
 * Modell mit Zubehör (`bildfolgen-rendern.mjs --ebene`, der Körper verdeckt
 * dort, was hinter ihm liegt). Sie passen nur auf den Grundpinguin — die
 * Köpfe der Skins sind anders geformt.
 */
export type Teil = 'kappe' | 'brille' | 'muenze';
export const TEILE: readonly Teil[] = ['kappe', 'brille', 'muenze'];

/** Katalogkennung je Teil (`packages/server/src/kosmetik.ts`). */
export const TEIL_STUECK: Readonly<Record<Teil, string>> = {
  kappe: 'hut-bg-kappe',
  brille: 'brille-bg-rund',
  muenze: 'oberteil-bg-muenze',
};

/** Hat die Figur Teile zum Ablegen? Nur der neue Grundpinguin. */
export function hatTeile(_figur: Figur): boolean {
  // Der Tripo-Bro hat einen anderen Kopf; Kappe, Brille und Münze passen nicht mehr (07.12.2026).
  return false;
}

export function teilBlattVon(teil: Teil): string {
  return `/start/gruppe/figuren/basis-${teil}.webp`;
}

export function teilBuehnenBlattVon(teil: Teil, emote: Emote): string {
  return `/start/gruppe/buehne/basis-${teil}/${emote}.webp`;
}

/** Kachelbild im Spind: das Teil allein, aus dem Stand geschnitten. */
export function teilBildVon(teil: Teil): string {
  return `/start/gruppe/teile/${teil}.webp`;
}

/** Emotes fürs Rad. `preis` in Edelsteinen heißt: im Shop zu kaufen (Probe: noch gesperrt). */
export interface EmoteEintrag {
  readonly emote: Emote;
  readonly name: string;
  readonly preis?: number;
}

/** Namen als Getter: Beim Laden gelesen, bliebe die Sprache vom App-Start stehen. */
export const EMOTES: readonly EmoteEintrag[] = [
  { emote: 'winken', get name() { return t('sg.emote.winken'); } },
  { emote: 'tanzen', get name() { return t('sg.emote.tanzen'); } },
  { emote: 'jubeln', get name() { return t('sg.emote.jubeln'); } },
  { emote: 'lachen', get name() { return t('sg.emote.lachen'); } },
  { emote: 'daumen', get name() { return t('sg.emote.daumen'); } },
  { emote: 'verbeugen', get name() { return t('sg.emote.verbeugen'); } },
  { emote: 'schneeball', get name() { return t('sg.emote.schneeball'); }, preis: 120 },
];

export type Status = 'hub' | 'spielt' | 'gruppe' | 'offline';

export interface Freund {
  readonly id: string;
  readonly name: string;
  readonly figur: Figur;
  readonly stufe: number;
  readonly status: Status;
  /** Zweite Zeile in Listen: „Spielt Golf · Loch 4“, „vor 2 Std.“ … */
  readonly zeile: string;
}

/** Beispiel-Freunde der Probe — keine echten Konten. */
export const BEISPIEL_FREUNDE: readonly Freund[] = [
  { id: 'robin', name: 'Fiete', figur: 'lebkuchen', stufe: 12, status: 'hub', get zeile() { return t('sg.freund.online'); } },
  { id: 'anne', name: 'Anne', figur: 'astronaut', stufe: 9, status: 'hub', get zeile() { return t('sg.freund.online'); } },
  { id: 'tom', name: 'Kalle', figur: 'basis', stufe: 15, status: 'gruppe', get zeile() { return t('sg.beispiel.gruppe'); } },
  { id: 'luisa', name: 'Luisa', figur: 'lebkuchen', stufe: 8, status: 'spielt', get zeile() { return t('sg.beispiel.golf'); } },
  { id: 'jonas', name: 'Jonas', figur: 'astronaut', stufe: 21, status: 'hub', get zeile() { return t('sg.freund.online'); } },
  { id: 'ben', name: 'Ben', figur: 'basis', stufe: 5, status: 'offline', get zeile() { return t('sg.beispiel.vorStunden'); } },
  { id: 'nele', name: 'Nele', figur: 'astronaut', stufe: 17, status: 'offline', get zeile() { return t('sg.beispiel.gestern'); } },
];

/** Größte Gruppe der Probe: so viele, wie an einem Golftisch Platz haben. */
export const GRUPPE_MAX = 12;

export interface Modus {
  readonly spiel: string;
  readonly name: string;
  readonly kategorie: 'karten' | 'echtzeit' | 'party' | 'denken' | 'solo' | 'arena' | 'remote';
  readonly ziel?: string;
  readonly bild?: string;
  readonly min: number;
  readonly max: number;
  /** Unterwahl (Golf: Kurs). */
  readonly arten?: readonly { id: string; name: string }[];
}

/**
 * Teamgrößen des Göttingen Raids (Robin, 20.12.2026: „Solo Duo Trio Squads … so wie sonst
 * einstellen“). Sie stehen als Spielarten am Raid-Eintrag, werden im Modus-Blatt aber als
 * Chips an der Stelle von Bots/Online gewählt — der Raid füllt ohnehin mit Bots und sucht online.
 */
export const RAID_TEAMS: readonly { id: RaidTeamgroesse; name: string }[] = [
  { id: 'solo', get name() { return t('sg.team.solo'); } },
  { id: 'duo', get name() { return t('sg.team.duo'); } },
  { id: 'trio', get name() { return t('sg.team.trio'); } },
  { id: 'squad', get name() { return t('sg.team.squad'); } },
];

/**
 * Spiele mit eigener Seite (`ziel`), die die ganze Gruppe öffnen kann. Ein Spiel mit eigener Seite für mehr als
 * einen gehört hierher (und in `GRUPPENZIELE` beim Server): Sonst erfährt die Gruppe von der Wahl nichts, zeigt
 * weiter den Modus davor und startet ihn auch — so blieb sie bei Schuhkarton auf Golf (26.12.2026).
 */
export function gruppenziel(spiel: string): Gruppenziel | null {
  return spiel === 'raid' || spiel === 'schuhkarton' ? spiel : null;
}

/** Gültige Teamgröße oder die Vorgabe Squad (vier je Team, wie vor dem 20.12.2026). */
export function raidTeam(art: string | null | undefined): RaidTeamgroesse {
  return RAID_TEAMS.find((t) => t.id === art)?.id ?? 'squad';
}

/** Namen als Getter: Die Liste entsteht einmal beim Laden, die Sprache kann danach wechseln. */
export const MODI: readonly Modus[] = [
  { spiel: 'doppelkopf', get name() { return t('game.doppelkopf'); }, kategorie: 'karten', min: 4, max: 5 },
  { spiel: 'skat', get name() { return t('game.skat'); }, kategorie: 'karten', min: 3, max: 3 },
  {
    spiel: 'golf',
    get name() { return t('game.golf'); },
    kategorie: 'echtzeit',
    min: 1,
    max: 8,
    arten: [
      { id: 'burghof', get name() { return t('spielart.golf.burghof.name'); } },
      { id: 'piratenbucht', get name() { return t('spielart.golf.piratenbucht.name'); } },
      { id: 'eisberg', get name() { return t('spielart.golf.eisberg.name'); } },
      { id: 'wolkeninseln', get name() { return t('spielart.golf.wolkeninseln.name'); } },
      { id: 'vulkangipfel', get name() { return t('spielart.golf.vulkangipfel.name'); } },
    ],
  },
  { spiel: 'partykiste', get name() { return t('game.partykiste'); }, kategorie: 'party', min: 2, max: 12 },
  { spiel: 'tabro', get name() { return t('game.tabro'); }, kategorie: 'party', min: 4, max: 12 },
  { spiel: 'tafelrunde', get name() { return t('game.tafelrunde'); }, kategorie: 'denken', min: 4, max: 4 },
  { spiel: 'wizard', get name() { return t('game.wizard'); }, kategorie: 'karten', min: 3, max: 6 },
  { spiel: 'brocooked', get name() { return t('game.brocooked'); }, kategorie: 'echtzeit', min: 1, max: 4 },
  { spiel: 'brochess', get name() { return t('game.brochess'); }, kategorie: 'denken', min: 2, max: 2 },
  // Seit 01.12.2026 auch in der App (Emile) — im Modus-Menü, sobald ihr Kalender-Türchen offen ist.
  { spiel: 'cambio', get name() { return t('game.cambio'); }, kategorie: 'karten', min: 2, max: 6 },
  { spiel: 'wuerfelglanz', get name() { return t('game.wuerfelglanz'); }, bild: '/hub/banner-wuerfelglanz.webp', kategorie: 'denken', min: 1, max: 6 },
  { spiel: 'dreckbro', get name() { return t('game.dreckbro'); }, kategorie: 'karten', min: 2, max: 5 },
  { spiel: 'bauernskat', get name() { return t('game.bauernskat'); }, kategorie: 'karten', min: 2, max: 2 },
  { spiel: 'schwimmen', get name() { return t('game.schwimmen'); }, kategorie: 'karten', min: 2, max: 9, bild: '/kartentisch/schwimmen/abend-am-see.webp' },
  { spiel: 'maumau', get name() { return t('game.maumau'); }, kategorie: 'karten', min: 2, max: 5 },
  // Seit 06.12.2026 (Schnitt 6): online gegeneinander, Bots fährt das Gerät mit dem kleinsten Sitz.
  { spiel: 'kart', get name() { return t('game.kart'); }, kategorie: 'echtzeit', min: 1, max: 8 },
  // Seit 08.12.2026: Pinguin-Duell auf zwei Lanes, 1 gegen 1 oder 2 gegen 2 (docs/BROLEGENDS.md). Freie Plätze füllen Bots, die das Gerät des Gastgebers spielt.
  { spiel: 'brolegends', get name() { return t('game.brolegends'); }, bild: '/hub/banner-brolegends.webp', kategorie: 'echtzeit', min: 2, max: 4 },
  {
    spiel: 'kegeln',
    get name() { return t('game.kegeln'); },
    kategorie: 'echtzeit',
    min: 1,
    max: 8,
    arten: [
      { id: 'kurz', get name() { return t('sg.art.kegelnKurz'); } },
      { id: 'klassisch', get name() { return t('sg.art.kegelnKlassisch'); } },
    ],
  },
];

/** Was die Kachel über die Gruppengröße sagt: passt, Bots füllen auf, zu viele. */
export function passtZu(modus: Modus, gruppe: number): { art: 'passt' | 'bots' | 'zuviel'; text: string } {
  if (gruppe > modus.max) return { art: 'zuviel', text: tn('sg.passt.zuViele', modus.max) };
  if (modus.ziel) {
    // Echtzeit mit eigenem Ziel ist Göttingen Raid (/raid/): online in einer Runde des Servers — „Auf diesem Gerät“
    // hätte nach Solo geklungen. Keine Bot-Zahl auf der Kachel (Robin, 06.12.2026; StartGruppe.test.tsx).
    const text = modus.kategorie === 'remote' ? t('sg.passt.controller') : modus.kategorie === 'arena' ? t('sg.passt.schnell') : modus.kategorie === 'echtzeit' ? tf('sg.passt.onlineBis', { n: modus.max }) : t('sg.passt.geraet');
    return {art: 'passt', text};
  }
  if (gruppe < modus.min) {
    const fehlen = modus.min - gruppe;
    return { art: 'bots', text: tn('sg.passt.botsFuellen', fehlen) };
  }
  return { art: 'passt', text: modus.min === modus.max ? tf('sg.passt.genau', { n: modus.max }) : tf('sg.passt.spanne', { min: modus.min, max: modus.max }) };
}

/**
 * Wie groß die Figuren auf der Bühne stehen: Allein groß in der Mitte, ab
 * fünf rücken sie in zwei Reihen und werden kleiner (Robin: „Gruppen können
 * auch größer als 4 sein, dann werden sie immer kleiner und immer mehr
 * Platz“). Zurück kommen Plätze in Bühnenbreite (0–1) und eine Höhe relativ
 * zur Bühnenhöhe; die hintere Reihe steht höher und etwas kleiner.
 */
export interface Platz {
  readonly x: number;
  /** Fußlinie, 0 oben, 1 unten (Anteil der Bühnenhöhe). */
  readonly fuss: number;
  /** Figurenhöhe als Anteil der Bühnenhöhe. */
  readonly hoehe: number;
  readonly hinten: boolean;
}

/**
 * Wie groß die Pinguine auf der Bühne stehen, relativ zur früheren Größe.
 * Tom, 01.12.2026: „ein bisschen kleiner, … halb so groß oder auch hinhauen" —
 * die scharfen 2D-Figuren füllten die Bühne fast ganz.
 */
export const BUEHNEN_MASS = 0.6;

export function plaetzeFuer(anzahl: number): Platz[] {
  return plaetzeRoh(anzahl).map((p) => ({ ...p, hoehe: p.hoehe * BUEHNEN_MASS }));
}

function plaetzeRoh(anzahl: number): Platz[] {
  const n = Math.max(1, Math.min(GRUPPE_MAX, anzahl));
  // Allein größer: Ohne Schild und Leiste gehört die Bühne dem eigenen Pinguin.
  if (n === 1) return [{ x: 0.5, fuss: 0.9, hoehe: 0.72, hinten: false }];
  if (n <= 4) {
    const hoehe = [0, 0, 0.5, 0.46, 0.42][n]!;
    const breite = [0, 0, 0.42, 0.58, 0.7][n]!;
    return Array.from({ length: n }, (_, i) => ({
      x: 0.5 - breite / 2 + (breite * i) / (n - 1),
      // Die Mitte steht einen Hauch weiter vorn, der Rand weiter hinten: ein Bogen statt einer Linie.
      fuss: 0.88 - Math.abs(i - (n - 1) / 2) * 0.02,
      hoehe,
      hinten: false,
    }));
  }
  const vorn = Math.ceil(n / 2);
  const hinten = n - vorn;
  const reihe = (anzahlReihe: number, fuss: number, hoehe: number, breite: number, istHinten: boolean): Platz[] =>
    Array.from({ length: anzahlReihe }, (_, i) => ({
      x: anzahlReihe === 1 ? 0.5 : 0.5 - breite / 2 + (breite * i) / (anzahlReihe - 1),
      fuss,
      hoehe,
      hinten: istHinten,
    }));
  const klein = n <= 6 ? 1 : 0.9;
  return [...reihe(hinten, 0.69, 0.28 * klein, 0.7, true), ...reihe(vorn, 0.93, 0.34 * klein, 0.84, false)];
}

// ---------------------------------------------------------------------------
// Podest über dem Kistenregal (Robin, 07.12.2026)
// ---------------------------------------------------------------------------

/**
 * „Der Pinguin ist viel zu groß … das Podest könnte ein Stück runter, bis zum
 * Kistendeckel … nach oben ist massig Platz, der Kopf kann bis Höhe unteres
 * Ende Aufgabenschild“ (Robin, 07.12.2026). Das Podest ist ins Bild gemalt;
 * kistenregal.css schiebt den oberen Bildteil um `--podest-senkung` nach unten.
 * Weil das Bild in voller Breite unten bündig steht, hängt die Lage des
 * Podests an der BREITE, die freie Höhe darüber aber an der Bühnenhöhe —
 * feste Anteile der Bühnenhöhe (`plaetzeFuer`) stünden darum je nach Handy
 * neben dem Podest. Hier wird in Pixeln gerechnet und als Anteil zurückgegeben.
 */
export const PODEST = {
  /** Fußlinie vorn-Mitte auf der Podestfläche: so weit über der Bühnen-Unterkante, als Anteil der Breite. */
  fuss: 0.075,
  /** Der Kopf der größten Figur endet so weit (px) unter der Bühnen-Oberkante — am unteren Ende des Aufgaben-Schilds. */
  kopf: 56,
  /**
   * Allein steht der Pinguin so groß (Anteil der größten Figur): Bis ans
   * Aufgaben-Schild war Robin „doch etwas groß“; mit 80 % passt es auf dem
   * Handy (07.12.2026).
   */
  allein: 0.8,
  /**
   * Höchstens so groß (Anteil der Bühnenbreite): Im hohen PC-Fenster bleibt
   * die Bühne 30rem schmal wie ein Handy, die freie Höhe darüber wächst aber
   * weiter — ohne Deckel stand dort ein Pinguin breiter als die Bühne (Robin
   * am PC: „zu riesig“, am Handy „gute Größe“). 1,45 ist ungefähr das, was ein
   * Handy hochkant von sich aus ergibt, dort ändert der Deckel also nichts.
   */
  hoechstens: 1.45,
} as const;

// Maße im Figurenblatt (eine quadratische Kachel je Bild), gemessen am
// Grundpinguin: Der Kopf beginnt bei 28,6 % der Kachel, die Kachel ragt 4,9 %
// unter ihren Rahmen (negativer Rand in LobbyFigur), und die Füße stehen 3,5 %
// über der Oberkante des Namensschilds. Sichtbar ist damit 63 % der Kachel.
const KOPF_ANTEIL = 0.286;
const FUSS_ANTEIL = 0.035;
const SICHTBAR = 1 - 0.049 - KOPF_ANTEIL - FUSS_ANTEIL;
const NAMENSCHILD_PX = 17;

/** Die Plätze auf dem Podest; `breite` und `hoehe` sind die der Bühne in px. */
export function podestPlaetze(anzahl: number, breite: number, hoehe: number): Platz[] {
  const n = Math.max(1, Math.min(GRUPPE_MAX, anzahl));
  const fuss = hoehe - PODEST.fuss * breite;
  const gross = Math.max(40, Math.min((fuss - PODEST.kopf) / SICHTBAR, PODEST.hoechstens * breite));
  // `fuss` des Platzes ist die Unterkante des Knopfs, also unter dem Namensschild.
  const platz = (x: number, fussPx: number, figur: number, hinten: boolean): Platz => ({
    x,
    fuss: (fussPx + FUSS_ANTEIL * figur + NAMENSCHILD_PX) / hoehe,
    hoehe: figur / hoehe,
    hinten,
  });
  if (n === 1) return [platz(0.5, fuss, gross * PODEST.allein, false)];
  // In der Gruppe kleiner, aber enger beieinander als früher — sie dürfen sich fast berühren.
  if (n <= 4) {
    const mass = [0, 0, 0.62, 0.52, 0.43][n]!;
    const spanne = [0, 0, 0.36, 0.52, 0.66][n]!;
    return Array.from({ length: n }, (_, i) =>
      // Der Rand steht einen Hauch weiter hinten: ein Bogen statt einer Linie.
      platz(0.5 - spanne / 2 + (spanne * i) / (n - 1), fuss - Math.abs(i - (n - 1) / 2) * 0.012 * breite, gross * mass, false),
    );
  }
  const vorn = Math.ceil(n / 2);
  const hinten = n - vorn;
  const klein = n <= 6 ? 1 : 0.88;
  const reihe = (anzahlReihe: number, fussPx: number, figur: number, spanne: number, istHinten: boolean): Platz[] =>
    Array.from({ length: anzahlReihe }, (_, i) =>
      platz(anzahlReihe === 1 ? 0.5 : 0.5 - spanne / 2 + (spanne * i) / (anzahlReihe - 1), fussPx, figur, istHinten),
    );
  return [
    // Die hintere Reihe deutlich höher, sonst verschwinden ihre Namensschilder hinter der vorderen.
    ...reihe(hinten, fuss - 0.17 * breite, gross * 0.33 * klein, 0.58, true),
    ...reihe(vorn, fuss + 0.015 * breite, gross * 0.39 * klein, 0.74, false),
  ];
}

/** Allein: die zwei „Einladen“-Plätze an den Enden des Podests, neben dem großen Pinguin. */
export function podestPlus(breite: number, hoehe: number): Platz[] {
  const fuss = (hoehe - PODEST.fuss * breite + 0.02 * breite) / hoehe;
  return [0.1, 0.9].map((x) => ({ x, fuss, hoehe: 0.3, hinten: false }));
}

// ---------------------------------------------------------------------------
// 2D statt 3D (Tom, 01.12.2026, docs/ASSETS-LOBBY-PINGUIN-2D.md)
// ---------------------------------------------------------------------------

/**
 * Welche gemalten 2D-Posen geliefert sind — je Figur. Seit dem 06.12.2026
 * haben alle Skins alle acht (codex-Bilder nach der Vorlage `stand` des Skins
 * und der Pose des Grundpinguins, `D:/Claude/entwuerfe/skin-emotes/`): Bis
 * dahin hatten sie nur Stand, Winken und Jubeln, und Tanzen, Lachen & Co.
 * zeigten mit Skin nur den stehenden Pinguin (Robin: „Emotes zum Teil kaputt“). Leer heißt: diese Figur
 * steht weiter als 3D-Blatt auf der Bühne. Eintragen erst, wenn die Datei
 * unter `public/start/gruppe/2d/<figur>/<pose>.webp` liegt (kein Bild auf
 * eine Datei, die es nicht gibt — CLAUDE.md).
 */
export const PINGUIN_2D: Readonly<Partial<Record<Figur, readonly Emote[]>>> = {'eisvogel':['stand','winken','tanzen','jubeln','lachen','verbeugen','daumen','schneeball'],'robin':['stand','winken','tanzen','jubeln','lachen','verbeugen','daumen','schneeball'],'mia':['stand','winken','tanzen','jubeln','lachen','verbeugen','daumen','schneeball'],'tom':['stand','winken','tanzen','jubeln','lachen','verbeugen','daumen','schneeball'],'lea':['stand','winken','tanzen','jubeln','lachen','verbeugen','daumen','schneeball'],'jonas':['stand','winken','tanzen','jubeln','lachen','verbeugen','daumen','schneeball']};

/** Teile-Ebenen in 2D (`public/start/gruppe/2d/teile/<teil>.webp`), sobald geliefert. */
export const TEILE_2D: readonly Teil[] = ['kappe','brille','muenze'];

/**
 * ChatGPT-Fassung (docs/ASSETS-LOBBY-PINGUIN-2D-CHATGPT.md): Kappe, Brille und
 * Münze sind fest im Bild des Grundpinguins, es gibt keine Teile-Ebenen. Dann
 * zeigt die Bühne keine Ebenen darüber — sonst säße die Kappe doppelt.
 * Setzt pinguin-2d-einbauen.mjs.
 */
export const TEILE_IM_BILD_2D = false;

/** Leinwand der 2D-Bilder: 1200 × 1500, Füße bei 94 % (Bestellung, Regel 1 und 2). */
export const LEINWAND_2D = { breite: 1200, hoehe: 1500, fuss: 0.94 } as const;

/** Die 2D-Pose einer Figur — oder `null`, wenn diese Figur (noch) kein 2D hat. Fehlende Posen → `stand`. */
export function pose2D(figur: Figur, emote: Emote): Emote | null {
  const posen = PINGUIN_2D[figur];
  if (!posen || !posen.includes('stand')) return null;
  return posen.includes(emote) ? emote : 'stand';
}

export function bild2D(figur: Figur, pose: Emote): string {
  return `/start/gruppe/2d/${figur}/${pose}.webp`;
}

export function teilBild2D(teil: Teil): string {
  return `/start/gruppe/2d/teile/${teil}.webp`;
}
