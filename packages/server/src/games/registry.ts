/**
 * Spielregistrierung.
 *
 * DIESE DATEI IST DIE EINZIGE STELLE IM SERVER, DIE EIN KONKRETES SPIEL KENNT.
 *
 * Alles andere — Lobby, Tische, WebSocket, Ranglisten — arbeitet ausschliesslich
 * gegen GameModule aus @brauweg/game-api. Wird irgendwo sonst ein Spielpaket
 * importiert, ist die Trennung gebrochen und das zweite Kartenspiel wird teuer.
 *
 * Ein neues Spiel hinzufuegen heisst: eine Zeile in MODULES, ein Eintrag in
 * PREVIEW entfernt. Kein weiterer Eingriff.
 */

import type {
  AnyGameModule,
  GameId,
  GameMeta,
  GameRegistry,
} from '@brauweg/game-api';
import { wuerfelglanz } from '@brauweg/game-wuerfelglanz';
import { brochess } from '@brauweg/game-brochess';
import { brocooked } from '@brauweg/game-brocooked';
import { cambio } from '@brauweg/game-cambio';
import { doppelkopf } from '@brauweg/game-doppelkopf';
import { brobluff } from '@brauweg/game-brobluff';
import { bauernskat } from '@brauweg/game-bauernskat';
import { maumau } from '@brauweg/game-maumau';
import { schwimmen } from '@brauweg/game-schwimmen';
import { tabro } from '@brauweg/game-tabro';
import { kegeln } from '@brauweg/game-kegeln';
import { kart } from '@brauweg/game-kart';
import { brolegends } from '@brauweg/game-brolegends';
import { dreckbro } from '@brauweg/game-dreckbro';
import { easypoker } from '@brauweg/game-easypoker';
import { eiland } from '@brauweg/game-eiland';
import { feldherr } from '@brauweg/game-feldherr';
import { filler } from '@brauweg/game-filler';
import { golf } from '@brauweg/game-golf';
import { mememory } from '@brauweg/game-mememory';
import { partykiste } from '@brauweg/game-partykiste';
import { skat } from '@brauweg/game-skat';
import { tafelrunde } from '@brauweg/game-tafelrunde';
import { wizard } from '@brauweg/game-wizard';
import { notFound } from '../errors.js';
import { ALLES, imUmfang, type Umfang } from '../umfang.js';
import { kalenderGilt, tuerZustand } from '../kalender.js';

const MODULES: readonly AnyGameModule[] = [
  doppelkopf as unknown as AnyGameModule,
  wizard as unknown as AnyGameModule,
  cambio as unknown as AnyGameModule,
  feldherr as unknown as AnyGameModule,
  skat as unknown as AnyGameModule,
  mememory as unknown as AnyGameModule,
  easypoker as unknown as AnyGameModule,
  filler as unknown as AnyGameModule,
  eiland as unknown as AnyGameModule,
  tafelrunde as unknown as AnyGameModule,
  golf as unknown as AnyGameModule,
  partykiste as unknown as AnyGameModule,
  brocooked as unknown as AnyGameModule,
  brochess as unknown as AnyGameModule,
  brobluff as unknown as AnyGameModule,
  kegeln as unknown as AnyGameModule,
  kart as unknown as AnyGameModule,
  brolegends as unknown as AnyGameModule,
  dreckbro as unknown as AnyGameModule,
  wuerfelglanz as unknown as AnyGameModule,
  bauernskat as unknown as AnyGameModule,
  maumau as unknown as AnyGameModule,
  schwimmen as unknown as AnyGameModule,
  tabro as unknown as AnyGameModule,
];

/**
 * Spiele ohne Modul. Sie erscheinen in der Spielauswahl, lassen sich aber nicht
 * starten, und man kann fuer sie abstimmen. Das ist der guenstigste
 * Marktforschungsmoment, den es gibt: Die Reihenfolge der naechsten Monate
 * bestimmen die Leute, die tatsaechlich spielen.
 */
const PREVIEW: readonly GameMeta[] = (
  [
    ['schafkopf', [4]],
    ['romme', [2, 3, 4, 5, 6]],
    // `maumau` stand hier bis zum 05.12.2026 — jetzt ein Modul (Tom).
    ['backgammon', [2]],
    // `bauernskat` stand hier bis zum 04.12.2026 — jetzt ein Modul (Tuerchen 23).
    // Party-Runde mit Rollen und Nachtphase. Braucht freien Text zwischen
    // Sitzen (Diskussion, Abstimmung) - das ist ein Moderationsfall
    // (Plan M8) und deshalb erst nach der Beta spielbar, nicht nur Vorschau.
    ['werwolf', [5, 6, 7, 8, 9, 10]],
    ['phase10', [2, 3, 4, 5, 6]],
    // `drecksau` stand hier bis zum 04.11.2026 — jetzt das Modul `dreckbro`
    // (eigene Regeln, Pinguine statt Schweine).
  ] as const
).map(([id, seatCounts]) => ({
  id: id as GameId,
  nameKey: `game.${id}`,
  availability: 'preview' as const,
  seatCounts,
  rotationSize: (seats: number) => seats,
  suggestedRounds: () => [],
}));

const byId = new Map<GameId, AnyGameModule>(
  MODULES.map((m) => [m.meta.id, m]),
);

/**
 * Angekündigte Modi bleiben außerhalb der Tisch-Registry: Sie haben kein Spielmodul.
 *
 * Pro-Subway nur in der App: Auf der Webseite läuft der Runner schon
 * (`/api/runner/lauf` sperrt nur die App), dort gibt es nichts abzustimmen.
 *
 * Der Mehrkampf stand hier bis zum 28.11.2026 auf beiden Plattformen zur
 * Abstimmung. Seitdem ist er spielbar — als BroweG-Bock (src/bock/), eine
 * Serie echter Tische ohne eigenes Modul — und steht deshalb weder hier
 * noch in der Spielliste; den Einstieg macht der Hub selbst. Seine Kennung
 * im Umfang bleibt (`umfangKennungen`): Sie schaltet den Bock frei.
 */
export function abstimmModiFuer(plattform: Plattform, umfang: Umfang = ALLES): (Omit<GameMeta, 'id'> & { id: string })[] {
  if (!imUmfang(umfang, 'abstimmung')) return [];
  // Mit Kalender ist in der App alles Kommende eine Ueberraschung (src/kalender.ts).
  if (kalenderGilt(umfang.kalender, plattform)) return [];
  return [
    { id: 'prosubway', nameKey: 'modus.prosubway', seatCounts: [1] },
  ]
    // Jeder Modus braucht seine eigene Kennung im Umfang, wie jedes
    // Vorschau-Spiel auch: Bis zum 27.10.2026 kam der Mehrkampf allein mit
    // `abstimmung` mit — und `UMFANG=…,mehrkampf` meldete der Start als
    // unbekannt, obwohl die Zeile genau das Gewollte sagte.
    .filter(m => imUmfang(umfang, m.id) && plattform !== 'web')
    .map(m => ({
      ...m, availability: 'preview' as const,
      rotationSize: (sitze: number) => sitze, suggestedRounds: () => [],
    }));
}

/**
 * Alle Kennungen, die `UMFANG` ausser den Funktionen versteht: die Spiele
 * der Registry samt Vorschau und die angekuendigten Modi. Fuer die Meldung
 * unbekannter Namen beim Start (index.ts) — wer hier einen Modus vergisst,
 * bekommt eine Warnung fuer eine Zeile, die stimmt.
 */
export function umfangKennungen(): string[] {
  return [
    ...registry.all().map((meta) => meta.id as string),
    ...abstimmModiFuer('app').map((modus) => modus.id),
    // Der BroweG-Bock (src/bock/) — kein Modul, kein angekündigter Modus mehr,
    // aber weiter eine Kennung, die der Umfang freischaltet.
    'mehrkampf',
  ];
}

export const registry: GameRegistry = {
  all: () => [...MODULES.map((m) => m.meta), ...PREVIEW],
  get: (id) => byId.get(id),
};

/**
 * Wirft, statt undefined zurueckzugeben. Fuer Aufrufer, die ein Modul
 * brauchen.
 *
 * Bewusst ein AppError und kein blanker Error: Ein Vorschau-Spiel anzufragen
 * ist eine gewoehnliche Fehlbedienung und ergab frueher einen 500 samt
 * Eintrag im Fehlerprotokoll.
 */
export function requireModule(id: GameId): AnyGameModule {
  const module = byId.get(id);
  if (!module) throw notFound('gameNotPlayable');
  return module;
}

export function isPlayable(id: GameId): boolean {
  return byId.has(id);
}

// ---------------------------------------------------------------------------
// Freigabe je Plattform: Webseite und App
// ---------------------------------------------------------------------------

/**
 * Wo eine Anfrage herkommt. Die App erkennt der Server an ihrer Herkunft
 * (`APP_ORIGINS` in http/app.ts), alles andere ist die Webseite.
 */
/** Historisches `app` bezeichnet iOS; Android bleibt bei seinen bisherigen App-Freigaben. */
export type Plattform = 'web' | 'app' | 'android';

/**
 * Was ein Spiel auf einer Plattform ist.
 *
 * - `spielbar` — wie heute.
 * - `bald` — steht in der Auswahl mit „Bald"-Marke, laesst sich aber nicht
 *   starten. Dieselbe Darstellung wie ein Vorschau-Spiel ohne Modul, samt
 *   Abstimmung: `spieleFuer` macht jedes sichtbare `bald`-Spiel abstimmbar,
 *   sofern `UMFANG` die Funktion `abstimmung` enthaelt.
 * - `aus` — gar nicht zu sehen. Nur fuer die App: Auf der Webseite zeigt
 *   Brauweg nach DESIGN.md auch, was es noch nicht gibt. Ausnahme: Was
 *   nicht im Umfang der Ausgabe steht (`UMFANG`, src/umfang.ts), ist auf
 *   beiden Plattformen `aus` — das ist nicht „noch nicht", sondern „nicht
 *   in diesem Release".
 */
export type Freigabe = 'spielbar' | 'bald' | 'aus';

export interface SpielFreigabe {
  readonly web: Freigabe;
  readonly app: Freigabe;
}

/**
 * DIE Liste. Stand: Robins Entscheidung vom 23.09.2026 — in der App zuerst
 * Doppelkopf, Skat und die Partykiste, alle anderen stehen dort auf „Bald";
 * auf der Webseite bleibt alles spielbar. Seine Leitidee: „am besten kriegen
 * wir alle fertig, aber Schritt fuer Schritt und die dann richtig". Ein Spiel
 * wechselt also mit EINER Zeile hier in die App, sobald es dort taugt.
 *
 * Serverseitig und nicht im Client, weil eine App im Store ist und dort
 * bleibt: Ein Wert, der im gebauten Paket steht, liesse sich nur mit einem
 * neuen Build und einer neuen Pruefung bei Apple aendern. Hier genuegt ein
 * Deploy — und die gerade installierten Apps richten sich beim naechsten
 * Oeffnen danach.
 *
 * Jedes Modul steht ausdruecklich drin (`test/spielfreigabe.test.ts`
 * prueft das): Ein neues Spiel soll bei der Aufnahme entscheiden, ob es in
 * die App gehoert, statt still durchzurutschen. Vorschau-Spiele ohne Modul
 * duerfen stehen, um sie in der App auf `aus` zu setzen; `spielbar` hat bei
 * ihnen keine Wirkung, es gibt ja nichts zu spielen.
 */
export const FREIGABE: Readonly<Partial<Record<GameId, SpielFreigabe>>> = {
  doppelkopf: { web: 'spielbar', app: 'spielbar' },
  skat: { web: 'spielbar', app: 'spielbar' },
  /* In der App seit dem 21.10.2026 „Kommt bald" (Emile): Die erste
     iOS-Fassung geht ohne Trinkspiele an den Start. Vorher lief sie dort wie
     auf der Webseite mit Trinkmodus (Robins Entscheidung, Risiko Apple
     1.4.3). Zurueck in die App ist es diese eine Zeile; fuer eine Fassung
     ohne Trinkmodus stehen APP_PARTYKISTE_TRINKMODUS und
     APP_PARTYKISTE_HAERTE_MAX bereit (appInhaltAusUmgebung, weiter unten in
     dieser Datei). */
  partykiste: { web: 'spielbar', app: 'bald' },
  /* Seit dem 04.12.2026 in der App spielbar: Zauberer ist Tuerchen 8 des
     Adventskalenders (08.12.) und kommt mit dem Update am 07.12. Bis dahin
     haette es dort nur das offene Tuerchen freigeschaltet — und nach dem
     Kalender stuende es wieder auf „Bald". Wie Cambio und Tafelrunde steht
     es in der App trotzdem erst hinter seinem Tuerchen (UMFANG_KALENDER). */
  wizard: { web: 'spielbar', app: 'spielbar' },
  /* Seit dem 01.12.2026 in der App spielbar (Emile: „Cambio ist soweit fertig") —
     dort ab seinem Kalender-Tuerchen (UMFANG_KALENDER, src/kalender.ts). */
  cambio: { web: 'spielbar', app: 'spielbar' },
  easypoker: { web: 'spielbar', app: 'bald' },
  mememory: { web: 'spielbar', app: 'bald' },
  /* In der App unter dem Namen „Farbduell" (APP_NAMEN in client/src/i18n/index.ts, Emile,
     13.10.2026) — die erste iOS-Fassung: Doppelkopf, Skat,
     Farbduell und BroChess. */
  filler: { web: 'spielbar', app: 'spielbar' },
  eiland: { web: 'spielbar', app: 'bald' },
  feldherr: { web: 'spielbar', app: 'bald' },
  /* Seit dem 03.12.2026 in der App spielbar (Robin: „In der App freischalten",
     fuer das Update am 07.12.). Solange der Dezember-Kalender laeuft, steht
     es dort trotzdem erst hinter seinem Tuerchen (UMFANG_KALENDER,
     src/kalender.ts) — welches, legt das Team fest. */
  tafelrunde: { web: 'spielbar', app: 'spielbar' },
  /* Seit dem 04.12.2026 in der App spielbar: Golf (das neue, 3D) oeffnet am
     12.12. als Tuerchen 12 und muss dafuer im App-Build 1.3 stecken. Bis
     dahin haelt der Kalender es in der App verborgen (UMFANG_KALENDER,
     src/kalender.ts) — das offene Tuerchen hoebe ein „Bald" zwar auch auf,
     aber die Zeile soll sagen, was gemeint ist. */
  golf: { web: 'spielbar', app: 'spielbar' },
  brocooked: { web: 'spielbar', app: 'bald' },
  /* Seit dem 25.09.2026 im Code. Auf der Webseite erst „Bald", bis es
     jemand gespielt hat (Robin, 26.09.2026, vor dem Release). In der App
     schon spielbar: Es gehoert zur ersten iOS-Fassung (Emile, 13.10.2026).
     Seit dem 23.10.2026 auch auf der Webseite spielbar — Web und App sollen
     dasselbe anbieten (docs/release/ios-web-abgleich.md); fuer die Produktion
     bleibt UMFANG die Obergrenze. */
  brochess: { web: 'spielbar', app: 'spielbar' },
  /* Seit dem 04.11.2026 im Code, auf beiden Plattformen spielbar: Der Auftrag
     war ausdruecklich, es in der iOS-App zu haben. Loest die Vorschau
     `drecksau` ab — fuer die Produktion bleibt UMFANG die Obergrenze, dort
     muss `dreckbro` statt `drecksau` stehen. */
  brobluff: { web: 'spielbar', app: 'spielbar' },
  dreckbro: { web: 'spielbar', app: 'spielbar' },
  /* Seit dem 04.12.2026 im Code, fuer Tuerchen 23 des Adventskalenders
     (Robin). Im Dezember sperrt der Kalender es ohnehin bis zu seiner Tuer;
     danach entscheidet UMFANG, in dem `bauernskat` seit der Vorschau steht. */
  bauernskat: { web: 'spielbar', app: 'spielbar' },
  /* Seit dem 05.12.2026 (Tom: „Mau vorbereiten“, Adventskalender). Im
     Dezember sperrt der Kalender es bis zu seiner Tuer; danach entscheidet
     UMFANG, in dem `maumau` seit der Vorschau steht. */
  maumau: { web: 'spielbar', app: 'spielbar' },
  /* Seit dem 05.12.2026 auch am Tisch mit mehreren Geräten (Tom: „schwimmen
     geht aktuell nicht Multiplayer“). Das Spiel auf einem Gerät bleibt im Client. */
  schwimmen: { web: 'spielbar', app: 'spielbar' },
  /* Tabro (27.12.2026, docs/TABRO.md): Begriffe umschreiben, jugendfrei, fuer
     das App-Update 1.4. In der Produktion braucht es ein offenes Tuerchen in
     UMFANG_KALENDER: Solange die Variable gesetzt ist, ist ohne Tuerchen alles
     `aus` (freigabeAuf unten), im Web mit UMFANG_KALENDER_WEB ebenso — auch im
     Januar. UMFANG allein genuegt erst, wenn es keinen Kalender mehr gibt. */
  tabro: { web: 'spielbar', app: 'spielbar' },
  wuerfelglanz: { web: 'spielbar', app: 'spielbar' },
  /* Pinguin-Kegeln, seit dem 30.11.2026 (docs/KEGELN.md). Seit dem 02.12.2026
     auch in der App spielbar (Robin: „Kegeln fertig machen“ fuer das Update am
     07.12., docs/release/2026-12-07-update.md). In der Produktion schaltet es
     erst `kegeln` im UMFANG frei, das kommt am Update-Tag zusammen mit der App. */
  kegeln: { web: 'spielbar', app: 'spielbar' },
  /* Pinguin-Kartrennen, seit dem 06.12.2026 online (docs/KART-PLAN.md,
     Schnitt 6). Auf der Webseite spielbar, fuer die Produktion bleibt UMFANG
     die Obergrenze (dort steht es noch nicht). In der App erst „Bald“: Die
     Buehne ist eine grosse WebGL-Strecke, und ob sie am echten iPhone mit
     60 Bildern laeuft, ist noch nicht gemessen (Schnitt 9). */
  kart: { web: 'spielbar', app: 'bald' },
  /* BroLegends, erster Wurf vom 08.12.2026 (docs/BROLEGENDS.md): auf der
     Webseite spielbar, fuer die Produktion bleibt UMFANG die Obergrenze (dort
     steht es nicht). In der App „Bald“, bis die Buehne am echten iPhone
     gemessen ist — dieselbe Vorsicht wie beim Kartrennen. */
  brolegends: { web: 'spielbar', app: 'bald' },
  /* Vorschau-Spiel mit Moderationsbedarf (freier Text zwischen Sitzen, siehe
     PREVIEW) — in der App gar nicht erst ankuendigen. */
  werwolf: { web: 'bald', app: 'aus' },
};

// `nurIos` heißt seit dem 05.12.2026 „nur in den Apps": Würfelglanz darf auch
// in die Android-Hülle (Teamentscheid vom 04.12. zum Play-Store-Start). Der
// Name bleibt, bis die Plattform-Liste ihn ablöst — ein Umbenennen gehört
// nicht in das laufende Release. Der Würfelglanz-Webtest ist nur auf staging
// und dev freigegeben (Gegenstück im Client: app-sichtbar.ts). Beides sind die
// Namen der Railway-Umgebungen, nicht `STAGE` — das steht auf dev auf `staging`.
const WEBTEST_UMGEBUNGEN: ReadonlySet<string | undefined> = new Set(['staging', 'dev']);

export function plattformErlaubt(id: GameId, plattform: Plattform): boolean {
  if (!byId.get(id)?.meta.nurIos || plattform === 'app' || plattform === 'android') return true;
  return id === 'wuerfelglanz' && plattform === 'web' && WEBTEST_UMGEBUNGEN.has(process.env.RAILWAY_ENVIRONMENT_NAME);
}

/**
 * Was ein Spiel auf dieser Plattform ist (siehe `Freigabe`).
 *
 * `umfang` ist die Obergrenze der Ausgabe (`UMFANG`, src/umfang.ts): Was
 * dort nicht steht, ist `aus` — auch auf der Webseite, die sonst nur
 * `spielbar` und `bald` kennt. Die Vorgabe `ALLES` laesst `FREIGABE` allein
 * entscheiden, wie vor dem Schalter.
 */
export function freigabeAuf(id: GameId, plattform: Plattform, umfang: Umfang = ALLES): Freigabe {
  // Der Dezember-Kalender (src/kalender.ts) gilt nur in der App, und streng
  // (Tom, 01.12.2026): Spielbar ist dort nur, was hinter einem offenen
  // Tuerchen steht — alles andere ist `aus`, als Ueberraschung. Das offene
  // Tuerchen IST die Freigabe, auch ueber `UMFANG` und ein „Bald" hinweg.
  // `aus` in FREIGABE und `nurIos` bleiben.
  const kalenderHier = kalenderGilt(umfang.kalender, plattform);
  const tuer = kalenderHier ? tuerZustand(umfang.kalender, id) : null;
  if (kalenderHier && tuer !== 'offen') return 'aus';
  if (tuer !== 'offen' && !imUmfang(umfang, id)) return 'aus';
  if (!plattformErlaubt(id, plattform)) return 'aus';
  if (plattform === 'android') plattform = 'app';
  const eintrag = FREIGABE[id];
  if (tuer === 'offen' && byId.has(id) && eintrag?.[plattform] === 'bald') return 'spielbar';
  if (!byId.has(id)) {
    // Ohne Modul bleibt es Vorschau; nur die App darf es ganz ausblenden.
    return plattform === 'app' && eintrag?.app === 'aus' ? 'aus' : 'bald';
  }
  return eintrag?.[plattform] ?? 'spielbar';
}

/** Laesst sich das Spiel auf dieser Plattform starten und betreten? */
export function spielbarAuf(id: GameId, plattform: Plattform, umfang: Umfang = ALLES): boolean {
  return byId.has(id) && freigabeAuf(id, plattform, umfang) === 'spielbar';
}

/**
 * Wirft wie `requireModule`, wenn das Spiel auf dieser Plattform nicht
 * spielbar ist — derselbe Fehler, damit der Client nichts Neues lernen muss.
 *
 * Gebraucht an JEDEM Einstieg (Tisch anlegen, Tischliste, Beitritt per
 * Kennung und per Code, Mitspielersuche). Eine Sperre nur in der Auswahl
 * waere keine: Ueber einen Einladungslink oder einen alten Lesezeichen-
 * Aufruf kaeme man sonst doch an den Tisch.
 */
export function requireSpielbar(id: GameId, plattform: Plattform, umfang: Umfang = ALLES): void {
  if (!spielbarAuf(id, plattform, umfang)) throw notFound('gameNotPlayable');
}

/**
 * Die Spielauswahl, wie sie diese Plattform sieht.
 *
 * `bald` wird zur Vorschau (`availability: 'preview'`), `aus` faellt heraus.
 * Jedes sichtbare `bald`-Spiel ist abstimmbar. Entscheidend ist die Freigabe
 * dieser Plattform, auch wenn es auf einer anderen schon spielbar ist.
 */
export function spieleFuer(
  plattform: Plattform,
  umfang: Umfang = ALLES,
): { meta: GameMeta; availability: GameMeta['availability']; abstimmbar: boolean }[] {
  return registry.all().flatMap((meta) => {
    const freigabe = freigabeAuf(meta.id, plattform, umfang);
    if (freigabe === 'aus') return [];
    return [
      {
        meta,
        availability: freigabe === 'spielbar' ? ('playable' as const) : ('preview' as const),
        abstimmbar: freigabe === 'bald',
      },
    ];
  });
}

// ---------------------------------------------------------------------------
// Quick-Play (Startseiten-Umbau, 28.11.2026)
// ---------------------------------------------------------------------------

/**
 * Tischspiele, die Quick-Play nie nimmt, obwohl sie mehr als einen Sitz haben
 * und spielbar sind (src/schnellspiel.ts). Hier und nicht dort, weil diese
 * Datei die einzige im Server ist, die konkrete Spiele kennt.
 *
 * - `feldherr`: Sein Bot gibt nur auf. Findet die Suche in 30 Sekunden
 *   niemanden, saesse der Quick-Play-Spieler vor einem geschenkten Sieg
 *   (docs/STARTSEITE-UMBAU-PLAN.md, „Selbst entschieden").
 * - `tafelrunde`: Tom, 03.12.2026: in der App freigegeben, aber nicht fuers
 *   Schnellspiel. Eine Partie dauert bis einer uebrig ist (~7 min) und gehoert
 *   nicht in eine Zufallssuche.
 * - `tabro`: Man muss miteinander reden. Mit Fremden an verschiedenen Orten
 *   und mit Bots, die nicht raten koennen, gibt es nichts zu spielen.
 */
export const OHNE_SCHNELLSPIEL: ReadonlySet<GameId> = new Set<GameId>(['feldherr', 'tafelrunde', 'tabro']);

// ---------------------------------------------------------------------------
// Rueckweg fuer die App: Partykiste ohne Trinkmodus, ohne neuen Build
// ---------------------------------------------------------------------------

/**
 * Wie zahm Inhalte in der App sein muessen.
 *
 * Robin hat am 23.09.2026 entschieden: Die Partykiste laeuft in der App wie
 * auf der Webseite, MIT Trinkmodus — das Risiko bei Apple (Richtlinie 1.4.3,
 * "Foerderung uebermaessigen Alkoholkonsums") kennt er. Lehnt Apple deshalb
 * ab, soll die Antwort ein Deploy sein und kein neuer Build samt neuer
 * Pruefung. Dafuer steht dieser Schalter bereit, VORGABE AUS (App = Web):
 *
 * - `APP_PARTYKISTE_TRINKMODUS=aus` — Tische, die aus der App angelegt oder
 *   umgestellt werden, zaehlen Strafpunkte statt Schlucke. Das Modul kennt
 *   das schon (`trinkmodus: false`: kein Glas, kein Schluck-Text, derselbe
 *   Ablauf).
 * - `APP_PARTYKISTE_HAERTE_MAX=2` bzw. `=1` — Obergrenze der Textschaerfe.
 *   `2` ist pikant; `1` (harmlos) nimmt auch alle 16 Kiffer-Eintraege
 *   heraus, denn die stehen alle auf pikant (niemals n101–n110,
 *   wereher w101–w108). Ein eigener Filter NUR fuer diese Eintraege
 *   braeuchte eine Marke am Inhalt und eine Aenderung im Modul — das ist
 *   hier bewusst nicht geschehen (docs/APP-RELEASE.md, offene Punkte).
 *
 * Und in die andere Richtung: An einen Tisch, der diese Grenzen
 * ueberschreitet (auf der Webseite angelegt, mit Trinkmodus), kommt aus der
 * App niemand dazu. Sonst saesse der App-Nutzer doch wieder vor den
 * Schlucken.
 */
export interface AppInhalt {
  readonly trinkmodusAus: boolean;
  readonly haerteMax: 1 | 2 | 3;
}

/** Vorgabe: Die App sieht dasselbe wie die Webseite. */
export const APP_INHALT_WIE_WEB: AppInhalt = { trinkmodusAus: false, haerteMax: 3 };

export function appInhaltAusUmgebung(env: NodeJS.ProcessEnv = process.env): AppInhalt {
  const haerte = Number(env.APP_PARTYKISTE_HAERTE_MAX);
  return {
    trinkmodusAus: (env.APP_PARTYKISTE_TRINKMODUS ?? '').trim().toLowerCase() === 'aus',
    haerteMax: haerte === 1 || haerte === 2 ? haerte : 3,
  };
}

type Regelsatz = Record<string, unknown>;

/**
 * Je Spiel: was an einem Regelsatz fuer die App gezaehmt wird. Steht hier,
 * weil diese Datei die einzige im Server ist, die konkrete Spiele kennt —
 * die Feldnamen sind die aus `PartykisteRegeln` (game-partykiste/regeln.ts).
 */
const APP_ZAEHMUNG: Readonly<Partial<Record<GameId, (r: Regelsatz, s: AppInhalt) => Regelsatz>>> = {
  partykiste: (r, s) => {
    const neu: Regelsatz = { ...r };
    if (s.trinkmodusAus) neu.trinkmodus = false;
    // Fehlt die Stufe (Tische von vor dem 22.09.2026), gilt im Modul die
    // Vorgabe 1 — die liegt unter jeder Grenze.
    if (typeof r.inhaltsHaerte === 'number' && r.inhaltsHaerte > s.haerteMax) {
      neu.inhaltsHaerte = s.haerteMax;
    }
    return neu;
  },
};

const istRegelsatz = (x: unknown): x is Regelsatz =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * Der Regelsatz, mit dem ein Tisch aus der App angelegt oder umgestellt
 * wird. Ohne Schalter oder fuer ein anderes Spiel: unveraendert, auch ein
 * fehlender Regelsatz bleibt fehlend (dann gilt die Vorgabe des Moduls).
 */
export function appRegeln(gameId: GameId, config: unknown, s: AppInhalt): unknown {
  const zaehmung = APP_ZAEHMUNG[gameId];
  if (!zaehmung || (!s.trinkmodusAus && s.haerteMax === 3)) return config;
  const basis = istRegelsatz(config)
    ? config
    : (requireModule(gameId).defaultConfig() as Regelsatz);
  return zaehmung(basis, s);
}

/** Darf ein App-Nutzer an einen Tisch mit diesem Regelsatz? */
export function taugtFuerApp(gameId: GameId, config: unknown, s: AppInhalt): boolean {
  if (!istRegelsatz(config)) return true;
  const gezaehmt = appRegeln(gameId, config, s);
  return JSON.stringify(gezaehmt) === JSON.stringify(config);
}
