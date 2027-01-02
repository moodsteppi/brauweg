/**
 * Die Gruppe der neuen Startseite (Robin, 29.11.2026): Man steht schon im
 * Homescreen mit Freunden zusammen — wie die Lobby großer Spiele, aber
 * hochkant. Wer führt (Krone), wählt den Modus; alle landen am selben Tisch
 * und bleiben danach als Gruppe für das nächste Spiel zusammen.
 *
 * **Bereit (Tom, 27.12.2026).** Ab zwei Leuten ist niemand von selbst bereit,
 * auch wer führt nicht. Sind alle bereit, läuft der Countdown von selbst. Ein
 * Start-Aufruf von der Führung zählt als deren Bereitschaft — so kommt die App
 * 1.3, die nur „Spielen“ kennt, weiter an ihren Tisch. Wechselt die Wahl oder
 * geht jemand, verfallen alle Zusagen. Allein startet „Spielen“ wie bisher.
 *
 * **Vorschläge.** Wer nicht führt, kann ein Spiel samt Einstellungen
 * vorschlagen; gewählt ist es erst, wenn die Führung es übernimmt.
 *
 * **Im Speicher, nicht in der Datenbank.** Eine Gruppe lebt so lange wie die
 * Leute im Hub sind — wie eine Party. Nach einem Neustart des Servers ist man
 * wieder allein, und genau das wäre auch richtig, wenn alle offline waren.
 * Was bleiben muss (Freundschaften, Tische, Trophäen), liegt weiter in der
 * Datenbank; hier steht nur, wer gerade mit wem zusammensteht.
 *
 * **Abgefragt, nicht geschoben** — wie Suche und Bock-Lobby: Der Client fragt
 * im Takt nach (`abruf`), und dieses Nachfragen ist zugleich das
 * Lebenszeichen, aus dem „online“ entsteht. Wer `ABGANG_MS` lang nichts
 * gefragt hat, fällt still aus der Gruppe — AUSSER er sitzt gerade am Tisch,
 * den die Gruppe gestartet hat (`SPIEL_SCHONFRIST_MS`): Am Tisch läuft die
 * Startseite nicht, und die Gruppe soll nach der Partie noch da sein.
 *
 * **Wer kommt rein?** Freunde per Einladung; alle anderen per Link oder Code
 * (Robin: „nicht alle, mit denen ich spielen will, sind gleich Freunde“) —
 * das ersetzt den Tisch-Code der alten Startseite.
 *
 * Durchgesehen von codex (29.11.2026, 13 Befunde): ein Start zur Zeit je
 * Gruppe mit festgeschriebener Besetzung, Tisch nur an die, die wirklich
 * sitzen, Fristen vor jedem Nachschlagen, Einladungen nur, solange der
 * Absender in der Gruppe ist und befreundet bleibt.
 */

import { randomInt, randomUUID } from 'node:crypto';

import { and, eq, inArray } from 'drizzle-orm';
import type { GameId } from '@brauweg/game-api';

import * as s from '../db/schema.js';
import type { Db } from '../db/types.js';
import { badRequest, conflict, forbidden, notFound, RuleSetInvalidError } from '../errors.js';
import { requireModule, type Plattform } from '../games/registry.js';
import type { PartyRuntime } from '../runtime/party.js';
import { rundenFuer, rundenWahl, zielSitze, type Vermittlung } from '../suche/vermittlung.js';
import { listFriendships, relationshipBetween } from '../social/service.js';
import { CODE_ZEICHEN, createTable, joinTable } from '../tables/service.js';

/** So viele stehen höchstens zusammen — so viele, wie an einen Golftisch passen. */

/** Wer freie Plätze füllt: Bots, die Mitspielersuche — oder niemand („Nur wir“, nur Freunde am Tisch). */
export type Auffuellen = 'bots' | 'online' | 'keine';
/** Teamgröße im Göttingen Raid — dieselben Kennungen wie `modus` in packages/raid-kern (protokoll.ts). */
export type Teamgroesse = 'solo' | 'duo' | 'trio' | 'squad';
/**
 * Spiele mit eigener Seite statt Tisch, die eine Gruppe gemeinsam öffnet. Was hier fehlt, kann die Gruppe
 * nicht wählen: Sie zeigt dann weiter den Modus dahinter, und der startet auch. So blieb sie bis zum
 * 26.12.2026 bei der Wahl von Schuhkarton auf Golf stehen.
 */
export const GRUPPENZIELE = ['raid', 'schuhkarton'] as const;
export type Gruppenziel = (typeof GRUPPENZIELE)[number];
/** Mehr passen dort nicht zusammen; beim Raid teilt sich eine große Gruppe auf mehrere Teams auf. */
const ZIEL_MAX: Partial<Record<Gruppenziel, number>> = { schuhkarton: 8 };
export const GRUPPE_MAX = 12;
/** Gilt als online, wer so lange zuletzt nachgefragt hat. */
export const ONLINE_MS = 15_000;
/**
 * Wer so lange nicht nachgefragt hat, fällt aus der Gruppe.
 *
 * Bis zum 06.12.2026 war das eine Minute. Robin: „wurden direkt beim
 * Joinen in die Memory-Gruppe gekickt“. Nachgefragt wird nur vom Start-Reiter
 * aus — wer den Link per WhatsApp verschickt, ins Mememory-Menü geht oder
 * die App kurz in den Hintergrund legt, schweigt. Nach einer Minute flog der
 * Einladende raus, sobald der Erste beitrat (dessen Abruf räumt auf), und
 * mit nur noch einem Mitglied löste sich die Gruppe auf. Fünf Minuten decken
 * das Teilen über eine andere App ab; „online“ zeigt weiter `ONLINE_MS`.
 */
export const ABGANG_MS = 5 * 60_000;
/** So lange bleibt in der Gruppe, wer am gemeinsam gestarteten Tisch sitzt. */
export const SPIEL_SCHONFRIST_MS = 90 * 60_000;
/** Eine Einladung verfällt nach dieser Zeit. */
export const EINLADUNG_MS = 120_000;
const CODE_LAENGE_GRUPPE = 5;

export type Emote = 'winken' | 'tanzen' | 'jubeln' | 'lachen' | 'verbeugen' | 'daumen' | 'schneeball';
export const EMOTES: readonly Emote[] = ['winken', 'tanzen', 'jubeln', 'lachen', 'verbeugen', 'daumen', 'schneeball'];

/** Was ein Mitglied, das nicht führt, gern spielen würde. */
export interface VorschlagWunsch {
  /** Spiel der Registry, Arena oder Spiel mit eigener Seite. */
  readonly spiel: string;
  readonly art: string | null;
  readonly config?: unknown;
  readonly auffuellen?: Auffuellen;
  readonly sitze?: number;
  readonly runden?: number;
  readonly teamgroesse?: Teamgroesse;
}
/** Warum eine Übernahme nicht ging — die Sprechblase sagt es. */
export type VorschlagHindernis = 'gruppeZuGross' | 'spielGesperrt' | 'einstellungen';
export type Vorschlag = VorschlagWunsch & { readonly nr: number; readonly hindernis?: VorschlagHindernis };
/** So lange sieht das Mitglied, dass sein Vorschlag abgelehnt wurde. */
export const ABGELEHNT_MS = 20_000;
export const HEIM_ARENEN: readonly HeimArena[] = ['ice-clash', 'tanks-online'];

interface Mitglied {
  readonly kontoId: string;
  name: string;
  bereit: boolean;
  /** Ein Vorschlag je Mitglied, ein neuer ersetzt den alten. */
  vorschlag?: Vorschlag;
  abgelehnt?: { nr: number; am: number };
  /** Das letzte Emote mit laufender Nummer — der Client spielt jede neue Nummer einmal ab. */
  emote: { art: Emote; nr: number } | null;
}

interface Tisch {
  readonly id: string;
  readonly gameId: GameId;
  readonly nr: number;
  /** Wer dort wirklich einen Sitz hat — nur die schickt der Client hin. */
  readonly teilnehmer: readonly string[];
  readonly am: number;
}

export type HeimArena = 'ice-clash' | 'tanks-online';
export type ArenaSitz = { code: string; token: string };
export type ArenaReservieren = (arena: HeimArena, namen: string[], online: boolean) => ArenaSitz[];
interface Gruppe {
  readonly id: string;
  readonly code: string;
  fuehrt: string;
  mitglieder: Mitglied[];
  /**
   * `sitze`: gewünschte Tischgröße, wenn Bots auffüllen (Tom, 05.12.2026:
   * „bei den Einstellungen auswählen, wie viele Bots man mit dabei haben
   * möchte“). Ohne Angabe wie bisher: Suchgröße oder kleinster passender Tisch.
   */
  modus: { spiel: GameId; art: string | null; config: unknown; auffuellen?: Auffuellen; sitze?: number;
    /** Gewünschte Rundenzahl (Tom, 05.12.2026); nur wenn sie in `rundenWahl` steht, sonst die Vorgabe. */
    runden?: number };
  /** Der zuletzt gestartete Tisch — die Clients der Teilnehmer gehen von selbst hin. */
  tisch: Tisch | null;
  /**
   * Spiel mit eigener Seite statt Tisch (Göttingen Raid, Schuhkarton): gewählt
   * (`ziel`) und gestartet (`ausflug`) — die Clients aller Mitglieder gehen
   * dann mit der Gruppenkennung dorthin und landen im selben Team oder Raum (12.12.2026).
   */
  ziel?: Gruppenziel;
  /** Teamgröße des Raids (Robin, 20.12.2026: Solo/Duo/Trio/Squad im Modus-Blatt, nicht im Raid selbst). */
  teamgroesse?: Teamgroesse;
  /** `teilnehmer`: wer beim Start dabei war und jetzt auf der Spielseite ist, siehe `amGruppentisch`. */
  ausflug?: { ziel: Gruppenziel; nr: number; am: number; teilnehmer: readonly string[]; teamgroesse?: Teamgroesse };
  arena?: HeimArena;
  arenaSucheSeit?: number;
  arenaStart?: { spiel: HeimArena; am: number; sitze: Map<string, ArenaSitz> };
  zaehler: number;
  /** Ein Start läuft: ein zweiter (Doppeltipp, zweites Gerät) wird abgewiesen. */
  startet: boolean;
  countdown?: { bis: number; auffuellen: Auffuellen; name: string };
  /** Die Führung hat schon „Start“ gesagt, es fehlen noch Zusagen: so wird dann gestartet. */
  startWunsch?: { auffuellen: Auffuellen; name: string };
  startFehler?: string;
  /**
   * Die Gruppe sucht gerade gemeinsam Mitspieler (freie Plätze online
   * auffüllen). Steht der Tisch, wird daraus `tisch`.
   */
  suche: { readonly id: string; gameId: GameId; seit: number; teilnehmer: string[] } | null;
}

interface Einladung {
  readonly id: string;
  readonly an: string;
  readonly von: string;
  readonly vonName: string;
  readonly gruppeId: string;
  readonly am: number;
}

export interface GruppenSicht {
  readonly id: string;
  readonly code: string;
  readonly fuehrt: string;
  readonly ich: string;
  readonly mitglieder: readonly {
    id: string;
    name: string;
    bereit: boolean;
    online: boolean;
    emote: { art: Emote; nr: number } | null;
    /** `skin-<figur>` oder null (Start-Pinguin) — der Client macht daraus die Figur. */
    skin: string | null;
    /** Getragenes Zubehör (Hut, Brille, Oberteil) — siehe `ZUBEHOER_PLAETZE`. */
    zubehoer: readonly string[];
    vorschlag?: Vorschlag;
  }[];
  /** Nur beim Betroffenen: Die Führung hat den Vorschlag mit dieser Nummer abgelehnt. */
  readonly vorschlagAbgelehnt?: number;
  readonly modus: Gruppe['modus'];
  readonly arena?: HeimArena;
  readonly arenaSitz?: ArenaSitz & { spiel: HeimArena };
  readonly countdownRest: number | null;
  readonly startFehler?: string;
  readonly tisch: { id: string; gameId: GameId; nr: number; teilnehmer: readonly string[] } | null;
  /** Gewähltes Spiel mit eigener Seite (statt `modus`), und der Start dorthin (`nr` neu = alle gehen hin). */
  readonly ziel?: Gruppenziel;
  readonly teamgroesse?: Teamgroesse;
  readonly ausflug?: { ziel: Gruppenziel; nr: number; teamgroesse?: Teamgroesse };
  /** Läuft eine gemeinsame Suche: wie lange noch, wie viele (mit Fremden) im Fenster. */
  /** `config`: der Regelsatz des Suchfensters (Suchstand in schlange.ts) — das Kartrennen lädt daraus die Strecke vor. */
  readonly suche: { gameId: GameId | HeimArena; restMs: number; suchende: number; config?: unknown } | null;
}

export interface FreundStand {
  readonly id: string;
  readonly name: string;
  readonly online: boolean;
  readonly inGruppe: boolean;
  readonly gruppengroesse: number;
  readonly mitMir: boolean;
  /** Der getragene Skin (`skin-<figur>`) oder null — damit die Freundesliste dieselben Pinguine zeigt wie die Bühne. */
  readonly skin: string | null;
  /** Getragenes Zubehör wie bei den Gruppenmitgliedern. */
  readonly zubehoer: readonly string[];
}

/**
 * Plätze, deren Stück auf dem Lobby-Pinguin zu sehen ist (Robin, 30.11.2026:
 * Kappe, Brille und BG-Münze des Grundpinguins sind ablegbar, und Freunde
 * sollen ihn so sehen, wie er sich angezogen hat). `brille-keine` ist ein
 * Stück, aber nichts zum Zeigen.
 */
export const ZUBEHOER_PLAETZE = ['hut', 'brille', 'oberteil'] as const;

/**
 * Wie viele in eine Gruppe passen. Bis zum 05.12.2026 war das die Sitzzahl des
 * gewaehlten Spiels — wer allein ein Einzelspiel eingestellt hatte, konnte
 * niemanden einladen, und Robin und ein Freund dachten deshalb, sie koennten
 * gar nicht zusammen spielen. Jetzt passt immer eine ganze Gruppe hinein;
 * ist sie fuer das Spiel zu gross, muss die Fuehrung vor dem Start ein anderes
 * waehlen (Client: `passtZu` → „zuviel“ oeffnet die Modusauswahl). Die Arena
 * bleibt bei vier, weil sie ein fester Online-Tisch ist.
 */
function gruppenGrenze(gruppe: { arena?: unknown }): number {
  return gruppe.arena ? 4 : GRUPPE_MAX;
}

/** Aus den Avatar-Zeilen eines Kontos: Skin und gezeigtes Zubehör. */
export function aussehenAus(zeilen: readonly { slot: string | null; itemId: string | null }[]): { skin: string | null; zubehoer: string[] } {
  let skin: string | null = null;
  const zubehoer: string[] = [];
  for (const z of zeilen) {
    if (!z.slot || !z.itemId) continue;
    if (z.slot === 'skin') skin = z.itemId;
    else if ((ZUBEHOER_PLAETZE as readonly string[]).includes(z.slot) && z.itemId !== 'brille-keine') zubehoer.push(z.itemId);
  }
  return { skin, zubehoer: zubehoer.sort() };
}

export interface Abruf {
  readonly gruppe: GruppenSicht | null;
  readonly einladungen: readonly { id: string; von: { id: string; name: string; skin: string | null }; groesse: number; modus: GameId | HeimArena | Gruppenziel }[];
  readonly freunde: readonly FreundStand[];
  /**
   * Die Mitglieder des eigenen Clans, die (noch) keine Freunde sind — Robin,
   * 29.11.2026: Anfangs ist die Freundesliste oft leer, im Clan sind alle schon
   * beisammen. Einladen darf man sie wie Freunde. `null` ohne Clan.
   */
  readonly clan: { readonly name: string; readonly mitglieder: readonly FreundStand[] } | null;
}

/** Wie lange die Clan-Liste eines Kontos gilt — der Abruf läuft im 2-Sekunden-Takt, ein Clan ändert sich selten. */
const CLAN_MERKEN_MS = 30_000;

export interface GruppenOptionen {
  readonly arenaReservieren?: ArenaReservieren;
  readonly jetzt?: () => number;
  /** Die Mitspielersuche — ohne sie gibt es nur „freie Plätze: Bots“. */
  readonly vermittlung?: Vermittlung;
  /**
   * Der Regelsatz, mit dem diese Gruppe wirklich startet — gefragt mit allen
   * Konten, weil in einer Gruppe App und Webseite zusammen sitzen und die App
   * jugendfrei ist. Wirft, wenn das Spiel fuer eines der Konten nicht geht.
   */
  readonly regelnFuer?: (spiel: GameId, config: unknown, kontoIds: readonly string[]) => unknown;
}

export class GruppenDienst {
  private readonly gruppen = new Map<string, Gruppe>();
  private readonly gruppeVon = new Map<string, string>();
  private readonly lebenszeichen = new Map<string, number>();
  /**
   * Der getragene Skin je Konto (`skin-<figur>`, Platz `skin` im Kosmetik-Katalog),
   * null für den Start-Pinguin. Jeder bringt ihn mit jeder eigenen Anfrage mit
   * (`merkeSkin`, gruppe-routen.ts) — so kostet die Bühne keine Abfrage je
   * Mitglied und Takt, steht schon beim Beitreten richtig da, und ein frisch
   * gekaufter Skin ist nach höchstens einem Takt bei allen zu sehen.
   */
  private readonly skins = new Map<string, string | null>();
  /** Plattform je Konto — für die Frage, ob ein vorgeschlagenes Spiel bei allen läuft. */
  private readonly plattformen = new Map<string, Plattform>();
  /** Getragenes Zubehör je Konto, gemerkt wie `skins` (`merkeSkin`). */
  private readonly zubehoer = new Map<string, readonly string[]>();
  private einladungen: Einladung[] = [];
  private readonly jetzt: () => number;
  private readonly vermittlung: Vermittlung | undefined;

  constructor(
    private readonly db: Db,
    private readonly runtime: PartyRuntime,
    private readonly optionen: GruppenOptionen = {},
  ) {
    this.jetzt = optionen.jetzt ?? (() => Date.now());
    this.vermittlung = optionen.vermittlung;
  }

  /** Stand für die Startseite — zugleich Lebenszeichen. */
  async abruf(kontoId: string, name: string): Promise<Abruf> {
    this.lebt(kontoId);
    this.aufraeumen();
    const gruppe = this.gruppeVonKonto(kontoId);
    const mitglied = gruppe?.mitglieder.find((m) => m.kontoId === kontoId);
    if (mitglied) mitglied.name = name;
    if (gruppe) await this.countdownWeiter(gruppe);
    if (gruppe?.arena && gruppe.arenaSucheSeit !== undefined) this.arenaWeiter(gruppe.arena);
    if (gruppe?.suche) await this.sucheWeiter(gruppe, kontoId);

    const listen = await listFriendships(this.db, kontoId);
    const freundIds = new Set(listen.friends.map((f) => f.id));
    const clan = await this.clanVon(kontoId);
    // Namen der anderen frisch vom Konto: Ein Admin mit Tarnname (tarnname.ts) tauscht seinen Namen am Konto,
    // und die Lobby seiner Freunde soll ihn sofort tragen (Robin, 12.12.2026). Gemerkt waren sonst der Name beim
    // Beitritt (bis er selbst wieder abfragt), der in der Einladung und 30 s lang die Clan-Liste.
    const einladend = this.einladungen.filter((e) => e.an === kontoId).map((e) => e.von);
    const frisch = await this.namenVon([...(gruppe?.mitglieder.map((m) => m.kontoId) ?? []), ...einladend, ...(clan?.mitglieder.map((m) => m.id) ?? [])]);
    for (const m of gruppe?.mitglieder ?? []) m.name = frisch.get(m.kontoId) ?? m.name;
    const clanFremde = (clan?.mitglieder ?? []).filter((m) => !freundIds.has(m.id)).map((m) => ({ id: m.id, name: frisch.get(m.id) ?? m.name }));
    const aussehenVon = await this.aussehenAusDb([...freundIds, ...clanFremde.map((m) => m.id)]);
    const stand = (p: { id: string; name: string }): FreundStand => {
      const ihre = this.gruppeVonKonto(p.id);
      return {
        id: p.id,
        name: p.name,
        online: this.online(p.id),
        inGruppe: (ihre?.mitglieder.length ?? 0) > 1,
        gruppengroesse: ihre?.mitglieder.length ?? 1,
        mitMir: !!gruppe && ihre?.id === gruppe.id,
        skin: aussehenVon.get(p.id)?.skin ?? null,
        zubehoer: aussehenVon.get(p.id)?.zubehoer ?? [],
      };
    };
    const ordne = (a: FreundStand, b: FreundStand): number => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name, 'de');
    const freunde = listen.friends.map((f) => stand({ id: f.id, name: f.displayName })).sort(ordne);

    const einladungen = this.einladungen
      .filter((e) => e.an === kontoId && this.gruppen.has(e.gruppeId) && e.gruppeId !== gruppe?.id)
      .map((e) => {
        const g = this.gruppen.get(e.gruppeId)!;
        return { id: e.id, von: { id: e.von, name: frisch.get(e.von) ?? e.vonName, skin: this.skins.get(e.von) ?? null }, groesse: g.mitglieder.length, modus: g.ziel ?? g.arena ?? g.modus.spiel };
      });

    return {
      gruppe: gruppe ? this.sicht(gruppe, kontoId) : null,
      einladungen,
      freunde,
      clan: clan ? { name: clan.name, mitglieder: clanFremde.map(stand).sort(ordne) } : null,
    };
  }

  /**
   * Mitgliederliste je Clan, kurz gemerkt (siehe `CLAN_MERKEN_MS`). Gemerkt wird
   * je Clan und nicht je Konto: Die eigene Mitgliedschaft wird bei jedem Abruf
   * frisch gelesen — wer austritt, sieht die alte Liste keinen Takt länger (codex).
   */
  private readonly clanMerker = new Map<string, { bis: number; mitglieder: { id: string; name: string }[] }>();

  /** Anzeigenamen je Konto, wie sie gerade am Konto stehen (also auch ein eingeschalteter Tarnname). */
  private async namenVon(ids: readonly string[]): Promise<Map<string, string>> {
    const eindeutig = [...new Set(ids)];
    if (eindeutig.length === 0) return new Map();
    const zeilen = await this.db.select({ id: s.account.id, name: s.account.displayName }).from(s.account).where(inArray(s.account.id, eindeutig));
    return new Map(zeilen.map((z) => [z.id, z.name]));
  }

  /** Der (erste) Clan eines Kontos mit allen anderen Mitgliedern — oder null. */
  private async clanVon(kontoId: string): Promise<{ name: string; mitglieder: { id: string; name: string }[] } | null> {
    const [meiner] = await this.db
      .select({ id: s.club.id, name: s.club.name })
      .from(s.clubMember)
      .innerJoin(s.club, eq(s.club.id, s.clubMember.clubId))
      .where(eq(s.clubMember.accountId, kontoId))
      .orderBy(s.clubMember.joinedAt)
      .limit(1);
    if (!meiner) return null;
    let gemerkt = this.clanMerker.get(meiner.id);
    if (!gemerkt || gemerkt.bis <= this.jetzt()) {
      const zeilen = await this.db
        .select({ id: s.account.id, name: s.account.displayName })
        .from(s.clubMember)
        .innerJoin(s.account, eq(s.account.id, s.clubMember.accountId))
        .where(eq(s.clubMember.clubId, meiner.id));
      gemerkt = { bis: this.jetzt() + CLAN_MERKEN_MS, mitglieder: zeilen };
      this.clanMerker.set(meiner.id, gemerkt);
    }
    return { name: meiner.name, mitglieder: gemerkt.mitglieder.filter((z) => z.id !== kontoId) };
  }

  /** Einladen dürfen sich Freunde und Mitglieder desselben Clans. */
  private async darfEinladen(von: string, an: string): Promise<boolean> {
    if ((await relationshipBetween(this.db, von, an)) === 'friends') return true;
    const [gemeinsam] = await this.db
      .select({ clubId: s.clubMember.clubId })
      .from(s.clubMember)
      .where(and(eq(s.clubMember.accountId, an), inArray(s.clubMember.clubId, this.db.select({ id: s.clubMember.clubId }).from(s.clubMember).where(eq(s.clubMember.accountId, von)))))
      .limit(1);
    return !!gemeinsam;
  }

  /** Einen Freund einladen. Wer allein steht, macht dafür eine Gruppe auf und führt sie. */
  async einladen(kontoId: string, name: string, anKonto: string): Promise<Abruf> {
    this.lebt(kontoId);
    if (anKonto === kontoId) throw badRequest('selbst');
    if (!(await this.darfEinladen(kontoId, anKonto))) throw forbidden('keinFreund');
    this.aufraeumen();
    const gruppe = this.eigeneOderNeue(kontoId, name);
    if (gruppe.mitglieder.length >= gruppenGrenze(gruppe)) throw conflict('gruppeVoll');
    if (gruppe.mitglieder.some((m) => m.kontoId === anKonto)) return this.abruf(kontoId, name);
    // Eine offene Einladung derselben Gruppe an denselben ersetzt die alte.
    this.einladungen = this.einladungen.filter((e) => !(e.an === anKonto && e.gruppeId === gruppe.id));
    this.einladungen.push({ id: randomUUID(), an: anKonto, von: kontoId, vonName: name, gruppeId: gruppe.id, am: this.jetzt() });
    return this.abruf(kontoId, name);
  }

  /** Den Code der eigenen Gruppe (für Link und Code) — macht sie bei Bedarf auf. */
  code(kontoId: string, name: string): { code: string } {
    this.lebt(kontoId);
    this.aufraeumen();
    return { code: this.eigeneOderNeue(kontoId, name).code };
  }

  async annehmen(kontoId: string, name: string, einladungId: string): Promise<Abruf> {
    this.lebt(kontoId);
    this.aufraeumen();
    const e = this.einladungen.find((x) => x.id === einladungId && x.an === kontoId);
    if (!e) throw notFound('einladungWeg');
    const gruppe = this.gruppen.get(e.gruppeId);
    // Gilt nur, solange der Absender noch in der Gruppe ist und Freund oder Clan-Mitglied bleibt.
    const giltNoch = !!gruppe && gruppe.mitglieder.some((m) => m.kontoId === e.von) && (await this.darfEinladen(e.von, kontoId));
    if (!gruppe || !giltNoch) {
      this.einladungen = this.einladungen.filter((x) => x.id !== einladungId);
      throw notFound('einladungWeg');
    }
    this.tritt(gruppe, kontoId, name);
    // Erst nach dem Beitritt verbrauchen — scheitert er (voll), bleibt die Einladung stehen.
    this.einladungen = this.einladungen.filter((x) => x.id !== einladungId);
    return this.abruf(kontoId, name);
  }

  ablehnen(kontoId: string, einladungId: string): void {
    this.einladungen = this.einladungen.filter((x) => !(x.id === einladungId && x.an === kontoId));
  }

  async beitreten(kontoId: string, name: string, codeEingabe: string): Promise<Abruf> {
    this.lebt(kontoId);
    // Erst aufräumen, dann nachschlagen: Eine Gruppe, deren Leute längst weg sind, gibt es nicht mehr.
    this.aufraeumen();
    const code = codeEingabe.trim().toUpperCase();
    const gruppe = [...this.gruppen.values()].find((g) => g.code === code);
    if (!gruppe) throw notFound('codeUnbekannt');
    this.tritt(gruppe, kontoId, name);
    return this.abruf(kontoId, name);
  }

  verlassen(kontoId: string): void {
    const gruppe = this.gruppeVonKonto(kontoId);
    if (gruppe) this.entferne(gruppe, kontoId);
  }

  async bereit(kontoId: string, bereit: boolean): Promise<GruppenSicht> {
    this.lebt(kontoId);
    const gruppe = this.pflicht(kontoId);
    // Ein abgelaufener Countdown startet zuerst — ein spätes „doch nicht“ hält nichts mehr auf.
    await this.countdownWeiter(gruppe);
    const m = gruppe.mitglieder.find((x) => x.kontoId === kontoId)!;
    m.bereit = bereit;
    if (!bereit) {
      // Wer zurücknimmt, hält den Countdown an; die anderen bleiben bereit.
      delete gruppe.countdown;
      if (gruppe.fuehrt === kontoId) delete gruppe.startWunsch;
    } else this.startWennAlleBereit(gruppe);
    return this.sicht(gruppe, kontoId);
  }

  private alleBereit(gruppe: Gruppe): boolean {
    return gruppe.mitglieder.every((m) => m.bereit);
  }

  /** Alle zugesagt: Der Countdown läuft von selbst an, abbrechbar. */
  private startWennAlleBereit(gruppe: Gruppe): void {
    if (gruppe.mitglieder.length < 2 || !this.alleBereit(gruppe)) return;
    if (gruppe.countdown || gruppe.startet || gruppe.suche || gruppe.arenaSucheSeit !== undefined) return;
    const fuehrung = gruppe.mitglieder.find((m) => m.kontoId === gruppe.fuehrt)!;
    const wunsch = gruppe.startWunsch ?? { auffuellen: gruppe.modus.auffuellen ?? 'online', name: fuehrung.name };
    // Seit der Wahl kann die Gruppe gewachsen sein: Trägt der Regelsatz den größeren Tisch nicht,
    // kommt die Meldung jetzt und nicht erst nach dem Countdown.
    const { spiel, config, sitze } = gruppe.modus;
    if (!gruppe.arena && !gruppe.ziel && config != null) {
      try {
        this.pruefeRegelsatz(spiel, config, gruppe.mitglieder.length, wunsch.auffuellen, sitze);
      } catch {
        this.startGescheitert(gruppe);
        return;
      }
    }
    this.countdownStarten(gruppe, wunsch);
  }

  private countdownStarten(gruppe: Gruppe, wunsch: { auffuellen: Auffuellen; name: string }): void {
    const countdown = { bis: this.jetzt() + 5000, ...wunsch };
    gruppe.countdown = countdown;
    delete gruppe.startFehler;
    setTimeout(() => {
      if (gruppe.countdown === countdown) void this.countdownWeiter(gruppe);
    }, 5000).unref();
  }

  private startGescheitert(gruppe: Gruppe): void {
    this.verwerfeBereitschaft(gruppe);
    gruppe.startFehler = 'Der Tisch konnte mit diesen Einstellungen nicht starten.';
  }

  /** Alle Zusagen verfallen — nach einem Wechsel, wenn jemand geht und nach dem Start. */
  private verwerfeBereitschaft(gruppe: Gruppe): void {
    for (const m of gruppe.mitglieder) m.bereit = false;
    delete gruppe.startWunsch;
    delete gruppe.countdown;
  }

  /** Die Runde ist unterwegs: Zusagen und Vorschläge haben sich erledigt. */
  private rundeGestartet(gruppe: Gruppe): void {
    this.verwerfeBereitschaft(gruppe);
    for (const m of gruppe.mitglieder) {
      delete m.vorschlag;
      delete m.abgelehnt;
    }
  }

  /** Was gerade gewählt ist, als Zeichenkette — ändert es sich, verfallen die Zusagen. */
  private wahlVon(gruppe: Gruppe): string {
    if (gruppe.ziel) return stabil([gruppe.ziel, gruppe.teamgroesse]);
    if (gruppe.arena) return stabil([gruppe.arena, gruppe.modus.auffuellen]);
    return stabil(gruppe.modus);
  }

  // Vorschläge -------------------------------------------------------------

  vorschlagen(kontoId: string, wunsch: VorschlagWunsch): GruppenSicht {
    this.lebt(kontoId);
    const gruppe = this.pflicht(kontoId);
    // Wer führt, wählt direkt — ein eigener Vorschlag wäre nur ein Umweg.
    if (gruppe.fuehrt === kontoId) throw badRequest('fuehrungWaehltSelbst');
    if (!(GRUPPENZIELE as readonly string[]).includes(wunsch.spiel) && !(HEIM_ARENEN as readonly string[]).includes(wunsch.spiel)) requireModule(wunsch.spiel as GameId);
    const m = gruppe.mitglieder.find((x) => x.kontoId === kontoId)!;
    gruppe.zaehler += 1;
    m.vorschlag = { ...wunsch, nr: gruppe.zaehler };
    delete m.abgelehnt;
    return this.sicht(gruppe, kontoId);
  }

  vorschlagZuruecknehmen(kontoId: string): GruppenSicht {
    this.lebt(kontoId);
    const gruppe = this.pflicht(kontoId);
    delete gruppe.mitglieder.find((x) => x.kontoId === kontoId)!.vorschlag;
    return this.sicht(gruppe, kontoId);
  }

  vorschlagAblehnen(kontoId: string, von: string, nr: number): GruppenSicht {
    const { gruppe, m } = this.offenerVorschlag(kontoId, von, nr);
    delete m.vorschlag;
    m.abgelehnt = { nr, am: this.jetzt() };
    return this.sicht(gruppe, kontoId);
  }

  /**
   * Die Führung übernimmt — über dieselben Wege wie ihre eigene Wahl, mit
   * denselben Prüfungen. `kann` sagt je Mitglied, ob das Spiel auf seiner
   * Plattform läuft; geht es nicht, bleibt der Vorschlag mit Begründung stehen.
   */
  vorschlagUebernehmen(kontoId: string, name: string, von: string, nr: number, kann: (spiel: string, plattform: Plattform) => boolean): GruppenSicht {
    const { gruppe, m, v } = this.offenerVorschlag(kontoId, von, nr);
    if (gruppe.countdown || gruppe.startet || gruppe.suche || gruppe.arenaSucheSeit !== undefined) throw conflict('startLaeuft');
    const scheitert = (hindernis: VorschlagHindernis): GruppenSicht => {
      m.vorschlag = { ...v, hindernis };
      return this.sicht(gruppe, kontoId);
    };
    if (!gruppe.mitglieder.every((x) => kann(v.spiel, this.plattformen.get(x.kontoId) ?? 'web'))) return scheitert('spielGesperrt');
    try {
      if ((GRUPPENZIELE as readonly string[]).includes(v.spiel)) this.zielWaehlen(kontoId, name, v.spiel as Gruppenziel, false, v.teamgroesse);
      else if ((HEIM_ARENEN as readonly string[]).includes(v.spiel)) this.arenaWaehlen(kontoId, name, v.spiel as HeimArena, v.auffuellen === 'online' ? 'online' : 'bots');
      else this.modus(kontoId, name, v.spiel as GameId, v.art, v.config, v.auffuellen, v.sitze, v.runden);
    } catch (fehler) {
      return scheitert((fehler as { code?: string }).code === 'gruppeZuGross' ? 'gruppeZuGross' : 'einstellungen');
    }
    delete m.vorschlag;
    // Auch wenn es dasselbe ist wie vorher: Übernommen heißt neu zusagen.
    this.verwerfeBereitschaft(gruppe);
    return this.sicht(gruppe, kontoId);
  }

  private offenerVorschlag(kontoId: string, von: string, nr: number): { gruppe: Gruppe; m: Mitglied; v: Vorschlag } {
    this.lebt(kontoId);
    const gruppe = this.pflicht(kontoId);
    if (gruppe.fuehrt !== kontoId) throw forbidden('nichtFuehrend');
    const m = gruppe.mitglieder.find((x) => x.kontoId === von);
    // Die Nummer schützt davor, einen inzwischen ersetzten Vorschlag zu erwischen.
    if (!m?.vorschlag || m.vorschlag.nr !== nr) throw notFound('vorschlagWeg');
    return { gruppe, m, v: m.vorschlag };
  }

  emote(kontoId: string, art: Emote): GruppenSicht {
    this.lebt(kontoId);
    const gruppe = this.pflicht(kontoId);
    const m = gruppe.mitglieder.find((x) => x.kontoId === kontoId)!;
    gruppe.zaehler += 1;
    m.emote = { art, nr: gruppe.zaehler };
    return this.sicht(gruppe, kontoId);
  }

  modus(kontoId: string, name: string, spiel: GameId, art: string | null, config: unknown, auffuellen?: Auffuellen, sitze?: number, runden?: number): GruppenSicht {
    this.lebt(kontoId);
    const modul = requireModule(spiel);
    const gruppe = this.eigeneOderNeue(kontoId, name);
    if (gruppe.fuehrt !== kontoId) throw forbidden('nichtFuehrend');
    // Eine Sonderzahl (Farbduell zu viert, `sitzeNurMitRegelsatz`) zaehlt nur, wenn sie gewaehlt ist.
    const sonder = sonderSitze(modul.meta, sitze);
    if (gruppe.mitglieder.length > Math.max(...modul.meta.seatCounts, sonder ?? 0)) throw badRequest('gruppeZuGross');
    if (gruppe.startet || gruppe.suche || gruppe.arenaSucheSeit !== undefined || gruppe.countdown) throw conflict('startLaeuft');
    if (config != null) {
      this.pruefeRegelsatz(spiel, config, gruppe.mitglieder.length, auffuellen, sitze);
    }
    const vorher = this.wahlVon(gruppe);
    delete gruppe.arena;
    delete gruppe.arenaStart;
    delete gruppe.ziel;
    gruppe.modus = { spiel, art, config, auffuellen, ...(sitze ? { sitze } : {}), ...(runden ? { runden } : {}) };
    if (this.wahlVon(gruppe) !== vorher) this.verwerfeBereitschaft(gruppe);
    return this.sicht(gruppe, kontoId);
  }

  /**
   * Den Regelsatz mit der Tischgröße prüfen, die der Start gleich baut. Mit der
   * kleinsten erlaubten ging „Mau-Mau, sieben Startkarten“ durch und scheiterte
   * erst nach dem Countdown am Vierertisch (02.01.2027).
   */
  private pruefeRegelsatz(spiel: GameId, config: unknown, anzahl: number, auffuellen: Auffuellen | undefined, gewuenscht: number | undefined): void {
    const modul = requireModule(spiel);
    const sitze = startSitze(spiel, anzahl, auffuellen, gewuenscht, !!this.vermittlung);
    // Passt die Gruppe nicht an den Tisch, meldet das der Start mit seinem eigenen Grund.
    if (sitze === undefined) return;
    const fehler = modul.validateConfig(config, sitze, rundenFuer(spiel, sitze, config)).filter((p) => p.severity === 'error');
    if (fehler.length) throw new RuleSetInvalidError(fehler);
  }

  /**
   * Wer führt, startet: ein Tisch für alle, freie Plätze spielen Bots. Die
   * Sitzzahl ist die kleinste, die das Spiel anbietet und in die die Gruppe
   * passt; ist die Gruppe größer als das Spiel, gibt es einen Fehler statt
   * eines halben Tisches.
   *
   * Kommt der Modus mit (`wahl`), gilt er in DIESEM Aufruf — so kann kein
   * früheres Modus-Update zwischen Wahl und Start dazwischenfunken. Modus
   * und Besetzung werden zu Beginn festgeschrieben; ein zweiter Start
   * während des ersten wird abgewiesen.
   */
  /**
   * Spiel mit eigener Seite wählen (`los` = gleich starten): Wer führt, wählt;
   * mit `los` gehen alle Mitglieder hin (Sicht `ausflug`, 60 s gültig).
   */
  zielWaehlen(kontoId: string, name: string, ziel: Gruppenziel | null, los: boolean, teamgroesse?: Teamgroesse, mitCountdown = false): GruppenSicht {
    this.lebt(kontoId);
    const gruppe = this.eigeneOderNeue(kontoId, name);
    if (gruppe.fuehrt !== kontoId) throw forbidden('nichtFuehrend');
    if (gruppe.countdown || gruppe.startet || gruppe.suche || gruppe.arenaSucheSeit !== undefined) throw conflict('startLaeuft');
    const vorher = this.wahlVon(gruppe);
    if (ziel) {
      // Einladen geht immer bis zur vollen Gruppe, darum zählt die Größe auch beim Start noch einmal.
      if (gruppe.mitglieder.length > (ZIEL_MAX[ziel] ?? GRUPPE_MAX)) throw badRequest('gruppeZuGross');
      gruppe.ziel = ziel;
      // Teams gibt es nur im Raid. Ohne Angabe bleibt die zuletzt gewählte Größe (ein älterer Client schickt keine mit).
      if (ziel !== 'raid') delete gruppe.teamgroesse;
      else if (teamgroesse) gruppe.teamgroesse = teamgroesse;
      delete gruppe.arena;
      delete gruppe.arenaStart;
    } else delete gruppe.ziel;
    if (this.wahlVon(gruppe) !== vorher) this.verwerfeBereitschaft(gruppe);
    if (ziel && los) {
      const wunsch = { auffuellen: gruppe.modus.auffuellen ?? ('online' as const), name };
      // `los` von der Führung ist ihre Zusage; fehlen noch welche, wartet der Start auf sie.
      if (gruppe.mitglieder.length > 1) {
        gruppe.mitglieder.find((m) => m.kontoId === kontoId)!.bereit = true;
        if (!this.alleBereit(gruppe)) {
          gruppe.startWunsch = wunsch;
          return this.sicht(gruppe, kontoId);
        }
        if (mitCountdown) {
          this.countdownStarten(gruppe, wunsch);
          return this.sicht(gruppe, kontoId);
        }
      }
      this.ausflugStarten(gruppe, ziel);
    }
    return this.sicht(gruppe, kontoId);
  }

  private ausflugStarten(gruppe: Gruppe, ziel: Gruppenziel): void {
    if (gruppe.mitglieder.length > (ZIEL_MAX[ziel] ?? GRUPPE_MAX)) throw badRequest('gruppeZuGross');
    gruppe.zaehler += 1;
    gruppe.ausflug = { ziel, nr: gruppe.zaehler, am: this.jetzt(), teilnehmer: gruppe.mitglieder.map((m) => m.kontoId), ...(gruppe.teamgroesse ? { teamgroesse: gruppe.teamgroesse } : {}) };
    this.rundeGestartet(gruppe);
  }

  arenaWaehlen(kontoId: string, name: string, spiel: HeimArena, auffuellen: 'bots' | 'online'): GruppenSicht {
    this.lebt(kontoId);
    const gruppe = this.eigeneOderNeue(kontoId, name);
    if (gruppe.fuehrt !== kontoId) throw forbidden('nichtFuehrend');
    if (gruppe.countdown || gruppe.startet || gruppe.suche || gruppe.arenaSucheSeit !== undefined) throw conflict('startLaeuft');
    if (gruppe.mitglieder.length > 4) throw badRequest('gruppeZuGross');
    const vorher = this.wahlVon(gruppe);
    delete gruppe.arenaStart;
    delete gruppe.ziel;
    gruppe.arena = spiel;
    gruppe.modus.auffuellen = auffuellen;
    if (this.wahlVon(gruppe) !== vorher) this.verwerfeBereitschaft(gruppe);
    return this.sicht(gruppe, kontoId);
  }

  async starten(
    kontoId: string,
    name: string,
    wahl?: { spiel: GameId; art: string | null; config: unknown; sitze?: number; runden?: number },
    auffuellen: Auffuellen = 'bots',
    mitCountdown = false,
  ): Promise<GruppenSicht> {
    this.lebt(kontoId);
    this.aufraeumen();
    const gruppe = this.eigeneOderNeue(kontoId, name);
    if (gruppe.fuehrt !== kontoId) throw forbidden('nichtFuehrend');
    if (gruppe.startet || gruppe.countdown) throw conflict('startLaeuft');
    const sucheLief = !!gruppe.suche || gruppe.arenaSucheSeit !== undefined;
    // Läuft eine Suche: Ein zweiter Online-Start ist ein Doppeltipp; ein Bot-Start
    // ist „Sofort mit Bots“ — die Suche endet in DIESEM Aufruf, ohne Lücke für ein zweites Gerät.
    // Zusagen braucht es dafür keine mehr, beim Suchstart hatten alle zugesagt.
    if (sucheLief && auffuellen === 'online') throw conflict('sucheLaeuft');
    // Vor dem Countdown und bevor sich etwas ändert: Seit der Wahl kann jemand dazugekommen sein oder das Auffüllen gewechselt haben.
    const geplant = wahl ?? (gruppe.arena || gruppe.ziel ? undefined : gruppe.modus);
    if (geplant?.config != null) this.pruefeRegelsatz(geplant.spiel, geplant.config, gruppe.mitglieder.length, auffuellen, geplant.sitze);
    if (sucheLief) {
      this.sucheBeenden(gruppe);
    }
    if (wahl) {
      requireModule(wahl.spiel);
      const vorher = this.wahlVon(gruppe);
      const wechsel = !!gruppe.arena || !!gruppe.ziel || anderesSpiel(gruppe.modus, wahl);
      delete gruppe.arena;
      delete gruppe.ziel;
      gruppe.modus = { ...wahl, auffuellen };
      // Gemessen am Wechsel, nicht an `vorher`: Der Client ergänzt beim Start
      // oft den Regelsatz der Spielart, den der Gruppenstand noch nicht kannte.
      if (wechsel && this.wahlVon(gruppe) !== vorher) this.verwerfeBereitschaft(gruppe);
    }
    // Vor dem Warten auf die anderen gefragt, damit ein Spiel, das für jemanden nicht geht, beim Drücken
    // abgelehnt wird und nicht erst, wenn der Countdown abläuft.
    if (!gruppe.arena) this.optionen.regelnFuer?.(gruppe.modus.spiel, gruppe.modus.config, gruppe.mitglieder.map((m) => m.kontoId));
    const wunsch = { auffuellen, name };
    if (!sucheLief && gruppe.mitglieder.length > 1) {
      // Der Start-Aufruf der Führung ist ihre Zusage (App 1.3 kennt keine andere).
      gruppe.mitglieder.find((m) => m.kontoId === kontoId)!.bereit = true;
      if (!this.alleBereit(gruppe)) {
        gruppe.startWunsch = wunsch;
        // Ohne den alten Tisch: Ein Client, der nur auf `tisch` schaut, ginge
        // sonst zurück an die Runde von vorhin.
        return { ...this.sicht(gruppe, kontoId), tisch: null };
      }
    }
    if (mitCountdown) {
      this.countdownStarten(gruppe, wunsch);
      return this.sicht(gruppe, kontoId);
    }
    return this.ausfuehren(gruppe, kontoId, auffuellen);
  }

  /** Der eigentliche Start — die Zusagen sind geprüft. */
  private async ausfuehren(gruppe: Gruppe, kontoId: string, auffuellen: Auffuellen): Promise<GruppenSicht> {
    const modus = { ...gruppe.modus };
    const besetzung = gruppe.mitglieder.map((m) => m.kontoId);
    if (!gruppe.arena && this.optionen.regelnFuer) {
      modus.config = this.optionen.regelnFuer(modus.spiel, modus.config, besetzung);
    }
    if (gruppe.arena) {
      if (!this.optionen.arenaReservieren) throw conflict('arenaNichtVerfuegbar');
      delete gruppe.arenaStart;
      if (auffuellen === 'online' && besetzung.length < 4) {
        gruppe.arenaSucheSeit = this.jetzt();
        this.arenaWeiter(gruppe.arena);
      } else {
        this.arenaZuteilen(gruppe.arena, [gruppe]);
      }
      this.rundeGestartet(gruppe);
      return this.sicht(gruppe, kontoId);
    }
    const modul = requireModule(modus.spiel);
    /*
     * „Nur wir“ (Tom, 05.12.2026: „Bei Poker muss auch möglich sein nur mit
     * Freunden zu spielen, auch mit 2-6 Freunden ohne Bots"): Der Tisch hat
     * genau so viele Plätze wie die Gruppe, also bleibt keiner für einen Bot.
     * Gibt es diese Tischgröße beim Spiel nicht (Skat zu zweit), wird nicht
     * stillschweigend aufgefüllt, sondern abgelehnt — sonst säße doch ein Bot da.
     */
    const gewuenscht = modus.sitze;
    /*
     * Farbduell zu viert (06.12.2026) ist Extreme mit vier Sitzen — eine Zahl,
     * die nicht in `seatCounts` steht, sondern in `sitzeNurMitRegelsatz`. Sie
     * gilt hier, wenn sie ausdruecklich gewaehlt ist; ob der Regelsatz sie
     * traegt, prueft beim Tischbau `validateConfig` (SITZE_JE_SPIELART).
     */
    const sonder = sonderSitze(modul.meta, gewuenscht);
    if (auffuellen === 'keine' && !modul.meta.seatCounts.includes(besetzung.length) && sonder !== besetzung.length) {
      throw badRequest('gruppePasstNicht');
    }
    const sitze = tischSitze(modul.meta, besetzung.length, auffuellen, gewuenscht);
    if (sitze === undefined) throw badRequest('gruppeZuGross');
    // Dieselbe Regel wie die Suche: erst die Rundenzahl der Spielart (Golf: alle Bahnen des Kurses).
    // Eine gewählte Rundenzahl gilt, wenn das Spiel sie für diese Tischgröße anbietet
    // (am Freundes- und Bot-Tisch; die Suche weiter unten bleibt bei der Vorgabe).
    const runden = modus.runden !== undefined && rundenWahl(modus.spiel, sitze).includes(modus.runden)
      ? modus.runden
      : rundenFuer(modus.spiel, sitze, modus.config ?? null);

    /*
     * Freie Plätze online auffüllen: Die ganze Gruppe tritt gemeinsam in die
     * Mitspielersuche (ein Fenster, ein Tisch). Den Tisch übernimmt dann
     * `sucheWeiter`, sobald ihn die Vermittlung gebaut hat. Hat das Spiel nur
     * genau so viele Plätze wie die Gruppe, gibt es nichts aufzufüllen.
     */
    if (auffuellen === 'online' && this.vermittlung && Math.max(...modul.meta.seatCounts, sitze) > besetzung.length) {
      // Vor dem ersten await reservieren: Ein Abbruch während des Einreihens trifft genau diese Suche.
      const suche = { id: randomUUID(), gameId: modus.spiel, seit: this.jetzt(), teilnehmer: [...besetzung] };
      gruppe.suche = suche;
      gruppe.startet = true;
      try {
        await this.vermittlung.betrittGruppe(modus.spiel, besetzung, modus.config ?? null, sonder ?? null);
      } catch (fehler) {
        if (gruppe.suche === suche) gruppe.suche = null;
        throw fehler;
      } finally {
        gruppe.startet = false;
      }
      // Wurde während des Einreihens abgebrochen, stehen die Konten jetzt doch in der Schlange: wieder heraus.
      if (gruppe.suche !== suche) for (const id of besetzung) this.vermittlung.verlaesst(modus.spiel, id);
      this.rundeGestartet(gruppe);
      return this.sicht(gruppe, kontoId);
    }

    gruppe.startet = true;
    try {
      const tisch = await createTable(this.db, {
        accountId: kontoId,
        gameId: modus.spiel,
        name: 'Gruppe',
        ...(modus.config !== undefined && modus.config !== null ? { config: modus.config } : {}),
        seats: sitze,
        rounds: runden,
        visibility: 'on_request',
        fillWithBots: true,
        // „Gegen Bots" (auch „Sofort mit Bots" aus der Suche) ist ein
        // Bot-Tisch: keine Trophäen, schlechtere Kisten (Robin, 07.12.2026).
        // Nur wenn wirklich ein Bot dazukommt. Vier Freunde an vier Plätzen
        // spielen eine gewertete Partie, auch wenn der Knopf „Bots" hieß.
        botTisch: auffuellen === 'bots' && sitze > besetzung.length,
      });
      const teilnehmer = [kontoId];
      for (const id of besetzung) {
        if (id === kontoId) continue;
        try {
          await joinTable(this.db, tisch.id, id);
          teilnehmer.push(id);
        } catch {
          // Wer nicht an den Tisch kommt, bleibt in der Gruppe — er wird nur nicht hingeschickt.
        }
      }
      await this.runtime.start(tisch.id);
      this.runtime.notify(tisch.id);
      gruppe.zaehler += 1;
      gruppe.tisch = { id: tisch.id, gameId: modus.spiel, nr: gruppe.zaehler, teilnehmer, am: this.jetzt() };
      this.rundeGestartet(gruppe);
      return this.sicht(gruppe, kontoId);
    } finally {
      gruppe.startet = false;
    }
  }

  private async countdownWeiter(gruppe: Gruppe): Promise<void> {
    const start = gruppe.countdown;
    if (!start || this.jetzt() < start.bis) return;
    delete gruppe.countdown;
    try {
      if (gruppe.ziel) this.ausflugStarten(gruppe, gruppe.ziel);
      else await this.ausfuehren(gruppe, gruppe.fuehrt, start.auffuellen);
    } catch {
      this.startGescheitert(gruppe);
    }
  }

  countdownAbbrechen(kontoId: string): GruppenSicht {
    const gruppe = this.gruppeVonKonto(kontoId);
    if (!gruppe || gruppe.fuehrt !== kontoId) throw forbidden('nichtFuehrend');
    if (!gruppe.countdown || this.jetzt() >= gruppe.countdown.bis) throw conflict('startLaeuft');
    delete gruppe.countdown;
    delete gruppe.startWunsch;
    // Wer abbricht, ist nicht mehr bereit — sonst stünden alle auf „bereit“ und nichts liefe.
    gruppe.mitglieder.find((m) => m.kontoId === kontoId)!.bereit = false;
    return this.sicht(gruppe, kontoId);
  }

  /** Ganze Freundesgruppen bleiben zusammen. Das älteste Suchfenster bestimmt die Frist. */
  private arenaFenster(arena: HeimArena): Gruppe[][] {
    const wartende = [...this.gruppen.values()].filter(g => g.arena === arena && g.arenaSucheSeit !== undefined)
      .sort((a, b) => a.arenaSucheSeit! - b.arenaSucheSeit!);
    const fenster: Gruppe[][] = [];
    for (const gruppe of wartende) {
      const passt = fenster.find(f => f.reduce((n, g) => n + g.mitglieder.length, gruppe.mitglieder.length) <= 4);
      if (passt) passt.push(gruppe);
      else fenster.push([gruppe]);
    }
    return fenster;
  }

  private arenaWeiter(arena: HeimArena): void {
    for (const gruppen of this.arenaFenster(arena)) {
      const anzahl = gruppen.reduce((n, g) => n + g.mitglieder.length, 0);
      if (anzahl < 4 && this.jetzt() - gruppen[0]!.arenaSucheSeit! < 30_000) continue;
      try {
        this.arenaZuteilen(arena, gruppen);
      } catch {
        for (const gruppe of gruppen) {
          delete gruppe.arenaSucheSeit;
          gruppe.startFehler = 'Die Arena ist gerade voll. Bitte erneut suchen.';
        }
      }
    }
  }

  private arenaZuteilen(arena: HeimArena, gruppen: Gruppe[]): void {
    const mitglieder = gruppen.flatMap(g => g.mitglieder);
    // Die Suche ist bereits abgeschlossen. Die Arena startet beim Verbinden mit den freien Bot-Sitzen.
    const sitze = this.optionen.arenaReservieren!(arena, mitglieder.map(m => m.name), false);
    let i = 0;
    for (const gruppe of gruppen) {
      delete gruppe.arenaSucheSeit;
      gruppe.tisch = null;
      gruppe.arenaStart = { spiel:arena, am:this.jetzt(), sitze:new Map(gruppe.mitglieder.map(m => [m.kontoId, sitze[i++]!])) };
    }
  }

  /** Wer führt, bricht die gemeinsame Suche ab — für alle. */
  sucheAbbrechen(kontoId: string): GruppenSicht {
    this.lebt(kontoId);
    const gruppe = this.pflicht(kontoId);
    if (gruppe.fuehrt !== kontoId) throw forbidden('nichtFuehrend');
    this.sucheBeenden(gruppe);
    return this.sicht(gruppe, kontoId);
  }

  /** Die gemeinsame Suche beenden: alle Teilnehmer aus der Schlange, die Gruppe sucht nicht mehr. */
  private sucheBeenden(gruppe: Gruppe): void {
    delete gruppe.arenaSucheSeit;
    const suche = gruppe.suche;
    if (!suche) return;
    gruppe.suche = null;
    if (this.vermittlung) for (const id of suche.teilnehmer) this.vermittlung.verlaesst(suche.gameId, id);
  }

  /**
   * Die gemeinsame Suche weitertragen: Wer nachfragt, gibt der Suche sein
   * Lebenszeichen (sonst würfe ihn die Schlange nach acht Sekunden hinaus —
   * auf der Startseite fragt jedes Mitglied ohnehin im Takt). Steht der
   * Tisch, wird er zum Gruppentisch, mit genau denen als Teilnehmern, die
   * die Vermittlung auch hingesetzt hat.
   */
  private async sucheWeiter(gruppe: Gruppe, kontoId: string): Promise<void> {
    const suche = gruppe.suche;
    if (!suche || !this.vermittlung) return;
    if (suche.teilnehmer.includes(kontoId)) await this.vermittlung.abruf(suche.gameId, kontoId);
    // Während des Wartens abgebrochen, ersetzt oder schon von einem anderen Abruf übernommen: nichts schreiben.
    if (gruppe.suche !== suche) return;
    const staende = suche.teilnehmer.map((id) => ({ id, stand: this.vermittlung!.stand(suche.gameId, id) }));
    const tischId = staende.find((x) => x.stand.tischId)?.stand.tischId ?? null;
    if (tischId) {
      gruppe.zaehler += 1;
      gruppe.tisch = {
        id: tischId,
        gameId: suche.gameId,
        nr: gruppe.zaehler,
        teilnehmer: staende.filter((x) => x.stand.tischId === tischId).map((x) => x.id),
        am: this.jetzt(),
      };
      gruppe.suche = null;
      return;
    }
    // Niemand sucht mehr und keiner hat einen Tisch: Die Suche ist ohne Ergebnis zu Ende.
    if (staende.every((x) => !x.stand.sucht)) gruppe.suche = null;
  }

  // -------------------------------------------------------------------------

  /** Jede Handlung zählt als Lebenszeichen — sonst fiele, wer gerade per Code eine Gruppe aufmacht, beim nächsten Aufräumen sofort wieder heraus. */
  /**
   * Skin und Zubehör der Freunde in EINER Abfrage — auch der Offline-Freunde,
   * die keinen eigenen Abruf schicken und deshalb nicht in `skins` stehen.
   */
  private async aussehenAusDb(ids: readonly string[]): Promise<Map<string, { skin: string | null; zubehoer: string[] }>> {
    if (ids.length === 0) return new Map();
    const zeilen = await this.db
      .select({ id: s.accountAvatar.accountId, slot: s.accountAvatar.slot, itemId: s.accountAvatar.itemId })
      .from(s.accountAvatar)
      .where(and(inArray(s.accountAvatar.accountId, [...ids]), inArray(s.accountAvatar.slot, ['skin', ...ZUBEHOER_PLAETZE])));
    const je = new Map<string, { slot: string; itemId: string }[]>();
    for (const z of zeilen) je.set(z.id, [...(je.get(z.id) ?? []), z]);
    return new Map([...je].map(([id, liste]) => [id, aussehenAus(liste)]));
  }

  /** Skin und Zubehör eines Kontos merken — die Route ruft das bei jeder Anfrage. */
  merkeSkin(kontoId: string, skin: string | null, zubehoer: readonly string[] = []): void {
    this.skins.set(kontoId, skin);
    this.zubehoer.set(kontoId, zubehoer);
  }

  merkePlattform(kontoId: string, plattform: Plattform): void {
    this.plattformen.set(kontoId, plattform);
  }

  private lebt(kontoId: string): void {
    this.lebenszeichen.set(kontoId, this.jetzt());
  }

  private online(kontoId: string): boolean {
    return this.jetzt() - (this.lebenszeichen.get(kontoId) ?? 0) <= ONLINE_MS;
  }

  /** Das Spiel, das die Gruppe dieses Kontos gerade gewählt hat (für die Freigabe beim Start). */
  modusVon(kontoId: string): string | undefined {
    const gruppe = this.gruppeVonKonto(kontoId);
    return gruppe?.arena ? undefined : gruppe?.modus.spiel;
  }

  /**
   * Das Spiel, das eine Zusage betrifft — keins bei Arena oder Ziel (Schuhkarton, Raid). `modus` behält
   * dort das Spiel von vorher; danach geprüft, könnte ein Mitglied in der App nie zusagen, wenn vor dem
   * Schuhkarton Poker gewählt war. Gefahrlos, weil der Countdown bei gesetztem Ziel den Ausflug startet
   * und keinen Tisch baut und jeder Wechsel der Wahl die Zusagen verwirft.
   *
   * Nicht mit `modusVon` zusammenlegen: `starten` ohne mitgeschicktes Spiel baut auch bei gesetztem Ziel
   * einen Tisch für das alte Spiel. Dort muss die Freigabe es weiter sehen, sonst käme man an ihr vorbei.
   */
  spielDerZusage(kontoId: string): string | undefined {
    return this.gruppeVonKonto(kontoId)?.ziel ? undefined : this.modusVon(kontoId);
  }

  private gruppeVonKonto(kontoId: string): Gruppe | undefined {
    const id = this.gruppeVon.get(kontoId);
    return id ? this.gruppen.get(id) : undefined;
  }

  private pflicht(kontoId: string): Gruppe {
    const g = this.gruppeVonKonto(kontoId);
    if (!g) throw notFound('keineGruppe');
    return g;
  }

  private eigeneOderNeue(kontoId: string, name: string): Gruppe {
    const vorhanden = this.gruppeVonKonto(kontoId);
    if (vorhanden) return vorhanden;
    const gruppe: Gruppe = {
      id: randomUUID(),
      code: this.freierCode(),
      fuehrt: kontoId,
      mitglieder: [{ kontoId, name, bereit: false, emote: null }],
      modus: { spiel: 'golf' as GameId, art: null, config: undefined },
      tisch: null,
      zaehler: 0,
      startet: false,
      suche: null,
    };
    this.gruppen.set(gruppe.id, gruppe);
    this.gruppeVon.set(kontoId, gruppe.id);
    return gruppe;
  }

  private tritt(gruppe: Gruppe, kontoId: string, name: string): void {
    if (gruppe.mitglieder.some((m) => m.kontoId === kontoId)) return;
    if (gruppe.mitglieder.length >= gruppenGrenze(gruppe)) throw conflict('gruppeVoll');
    // Auch während der Online-Suche der Gruppe (06.12.2026): Wer dort hineinkam, stand nicht in
    // `suche.teilnehmer`, blieb beim fertigen Tisch zurück und sah die anderen ohne ihn losziehen.
    if (gruppe.countdown || gruppe.startet || gruppe.arenaSucheSeit !== undefined || gruppe.suche) throw conflict('startLaeuft');
    const alte = this.gruppeVonKonto(kontoId);
    if (alte) this.entferne(alte, kontoId);
    gruppe.mitglieder.push({ kontoId, name, bereit: false, emote: null });
    this.gruppeVon.set(kontoId, gruppe.id);
    this.lebt(kontoId);
  }

  /** Geht einer, führt der Nächste; wer allein übrig bleibt, steht wieder ohne Gruppe da. */
  private entferne(gruppe: Gruppe, kontoId: string): void {
    delete gruppe.arenaSucheSeit;
    gruppe.mitglieder = gruppe.mitglieder.filter((m) => m.kontoId !== kontoId);
    // Die Runde, der alle zugesagt hatten, war eine mit ihm — neu fragen statt loslaufen.
    this.verwerfeBereitschaft(gruppe);
    // Wer geht, sucht nicht weiter für diese Gruppe — sonst säße er an ihrem Tisch, obwohl er schon woanders ist.
    if (gruppe.suche?.teilnehmer.includes(kontoId)) {
      gruppe.suche.teilnehmer = gruppe.suche.teilnehmer.filter((id) => id !== kontoId);
      this.vermittlung?.verlaesst(gruppe.suche.gameId, kontoId);
    }
    this.gruppeVon.delete(kontoId);
    // Was er verschickt hat, gilt nicht mehr — sonst käme jemand über einen Absender herein, der gar nicht mehr da ist.
    this.einladungen = this.einladungen.filter((e) => !(e.von === kontoId && e.gruppeId === gruppe.id));
    if (gruppe.mitglieder.length <= 1) {
      this.sucheBeenden(gruppe);
      for (const m of gruppe.mitglieder) this.gruppeVon.delete(m.kontoId);
      this.gruppen.delete(gruppe.id);
      this.einladungen = this.einladungen.filter((e) => e.gruppeId !== gruppe.id);
      return;
    }
    if (gruppe.fuehrt === kontoId) {
      gruppe.fuehrt = gruppe.mitglieder[0]!.kontoId;
      delete gruppe.mitglieder[0]!.vorschlag;
    }
  }

  /** Sitzt er am Tisch oder ist er auf der Spielseite, wohin die Gruppe gestartet ist, und die Partie ist jung genug? */
  private amGruppentisch(gruppe: Gruppe, kontoId: string, jetzt: number): boolean {
    if (gruppe.arenaStart?.sitze.has(kontoId) && jetzt - gruppe.arenaStart.am <= SPIEL_SCHONFRIST_MS) return true;
    // Auf /raid/ und /schuhkarton fragt niemand nach der Gruppe; ohne das löste sie sich mitten in der Runde auf.
    return [gruppe.tisch, gruppe.ausflug].some((t) => !!t && t.teilnehmer.includes(kontoId) && jetzt - t.am <= SPIEL_SCHONFRIST_MS);
  }

  private aufraeumen(): void {
    const jetzt = this.jetzt();
    this.einladungen = this.einladungen.filter((e) => jetzt - e.am <= EINLADUNG_MS);
    for (const gruppe of [...this.gruppen.values()]) {
      for (const m of [...gruppe.mitglieder]) {
        const still = jetzt - (this.lebenszeichen.get(m.kontoId) ?? 0) > ABGANG_MS;
        if (still && !this.amGruppentisch(gruppe, m.kontoId, jetzt)) this.entferne(gruppe, m.kontoId);
      }
    }
    for (const [clubId, eintrag] of this.clanMerker) if (eintrag.bis <= jetzt) this.clanMerker.delete(clubId);
    // Lebenszeichen von Konten ohne Gruppe, die längst still sind, behält niemand.
    for (const [kontoId, zuletzt] of this.lebenszeichen) {
      if (jetzt - zuletzt > ABGANG_MS && !this.gruppeVon.has(kontoId)) {
        this.lebenszeichen.delete(kontoId);
        this.skins.delete(kontoId);
        this.zubehoer.delete(kontoId);
        this.plattformen.delete(kontoId);
      }
    }
  }

  private freierCode(): string {
    const belegt = new Set([...this.gruppen.values()].map((g) => g.code));
    for (;;) {
      let code = '';
      for (let i = 0; i < CODE_LAENGE_GRUPPE; i += 1) code += CODE_ZEICHEN[randomInt(CODE_ZEICHEN.length)];
      if (!belegt.has(code)) return code;
    }
  }

  private sicht(gruppe: Gruppe, kontoId: string): GruppenSicht {
    const fenster = gruppe.arena && gruppe.arenaSucheSeit !== undefined
      ? this.arenaFenster(gruppe.arena).find(f => f.includes(gruppe)) : null;
    return {
      id: gruppe.id,
      code: gruppe.code,
      fuehrt: gruppe.fuehrt,
      ich: kontoId,
      mitglieder: gruppe.mitglieder.map((m) => ({
        id: m.kontoId,
        name: m.name,
        bereit: m.bereit,
        online: this.online(m.kontoId),
        emote: m.emote,
        skin: this.skins.get(m.kontoId) ?? null,
        zubehoer: this.zubehoer.get(m.kontoId) ?? [],
        ...(m.vorschlag ? { vorschlag: m.vorschlag } : {}),
      })),
      ...(gruppe.mitglieder.some((m) => m.kontoId === kontoId && m.abgelehnt && this.jetzt() - m.abgelehnt.am < ABGELEHNT_MS)
        ? { vorschlagAbgelehnt: gruppe.mitglieder.find((m) => m.kontoId === kontoId)!.abgelehnt!.nr } : {}),
      modus: { ...gruppe.modus },
      arena: gruppe.arena,
      ...(gruppe.arenaStart?.sitze.has(kontoId) && this.jetzt() - gruppe.arenaStart.am < 60000
        ? { arenaSitz: { ...gruppe.arenaStart.sitze.get(kontoId)!, spiel: gruppe.arenaStart.spiel } } : {}),
      countdownRest: gruppe.countdown ? Math.max(0, gruppe.countdown.bis - this.jetzt()) : null,
      startFehler: gruppe.startFehler,
      tisch: gruppe.tisch ? { id: gruppe.tisch.id, gameId: gruppe.tisch.gameId, nr: gruppe.tisch.nr, teilnehmer: gruppe.tisch.teilnehmer } : null,
      ...(gruppe.ziel ? { ziel: gruppe.ziel, ...(gruppe.teamgroesse ? { teamgroesse: gruppe.teamgroesse } : {}) } : {}),
      ...(gruppe.ausflug && this.jetzt() - gruppe.ausflug.am < 60_000
        ? { ausflug: { ziel: gruppe.ausflug.ziel, nr: gruppe.ausflug.nr, ...(gruppe.ausflug.teamgroesse ? { teamgroesse: gruppe.ausflug.teamgroesse } : {}) } } : {}),
      suche: fenster && gruppe.arena ? {
        gameId: gruppe.arena, restMs: Math.max(0, fenster[0]!.arenaSucheSeit! + 30_000 - this.jetzt()),
        suchende: fenster.reduce((n, g) => n + g.mitglieder.length, 0),
      } : gruppe.suche ? this.suchSicht(gruppe.suche, kontoId) : null,
    };
  }

  private suchSicht(suche: NonNullable<Gruppe['suche']>, kontoId: string): GruppenSicht['suche'] {
    const fragender = suche.teilnehmer.includes(kontoId) ? kontoId : suche.teilnehmer[0]!;
    const stand = this.vermittlung?.stand(suche.gameId, fragender);
    return {
      gameId: suche.gameId,
      restMs: stand?.restMs ?? 0,
      suchende: stand?.suchende ?? suche.teilnehmer.length,
      ...(stand?.config !== undefined ? { config: stand.config } : {}),
    };
  }
}

/**
 * Eine gewaehlte Sitzzahl, die das Spiel nur mit passendem Regelsatz anbietet
 * (`sitzeNurMitRegelsatz`, Farbduell zu viert) — sonst undefined. Zahlen aus
 * `seatCounts` laufen weiter ueber die gewohnten Wege.
 */
function sonderSitze(
  meta: { seatCounts: readonly number[]; sitzeNurMitRegelsatz?: readonly number[] },
  sitze: number | undefined,
): number | undefined {
  if (sitze === undefined || meta.seatCounts.includes(sitze)) return undefined;
  return (meta.sitzeNurMitRegelsatz ?? []).includes(sitze) ? sitze : undefined;
}

/**
 * Plätze des Tisches, den die Gruppe selbst baut; undefined, wenn sie in keinen passt.
 *
 * Hat das Spiel eine Suchgröße (Tafelrunde: vier), gilt sie auch mit Bots.
 * Sonst bekam man allein den kleinsten Tisch, bei Tafelrunde also einen
 * einzigen Gegner (Robin, 04.12.2026). Ohne Suchgröße bleibt es beim
 * kleinsten Tisch, in den die Gruppe passt (Schach zu zweit usw.).
 */
function tischSitze(
  meta: { seatCounts: readonly number[]; suchSitze?: number; sitzeNurMitRegelsatz?: readonly number[] },
  anzahl: number,
  auffuellen: Auffuellen,
  gewuenscht: number | undefined,
): number | undefined {
  if (auffuellen === 'keine') return anzahl;
  const sonder = sonderSitze(meta, gewuenscht);
  if (sonder !== undefined && sonder >= anzahl) return sonder;
  if (auffuellen === 'bots' && gewuenscht !== undefined && meta.seatCounts.includes(gewuenscht) && gewuenscht >= anzahl) return gewuenscht;
  const such = meta.suchSitze;
  if (such !== undefined && meta.seatCounts.includes(such) && such >= anzahl) return such;
  return kleinsterTisch(meta, anzahl);
}

function kleinsterTisch(meta: { seatCounts: readonly number[] }, anzahl: number): number | undefined {
  return [...meta.seatCounts].sort((a, b) => a - b).find((n) => n >= anzahl);
}

/**
 * Plätze, mit denen ein Start jetzt endete — ob die Gruppe den Tisch selbst
 * baut oder die Mitspielersuche (`betrittGruppe` in suche/vermittlung.ts).
 */
function startSitze(spiel: GameId, anzahl: number, auffuellen: Auffuellen | undefined, gewuenscht: number | undefined, mitSuche: boolean): number | undefined {
  const { meta } = requireModule(spiel);
  const sonder = sonderSitze(meta, gewuenscht);
  // Ältere Clients sagen erst beim Start, wer auffüllt; bis dahin zählt der kleinste Tisch.
  if (auffuellen === undefined) return sonder ?? kleinsterTisch(meta, anzahl);
  // „Nur wir“ in einer Größe, die es nicht gibt, lehnt der Start ab (`gruppePasstNicht`) — bis dahin kann noch jemand dazukommen.
  if (auffuellen === 'keine' && !meta.seatCounts.includes(anzahl) && sonder !== anzahl) return sonder ?? kleinsterTisch(meta, anzahl);
  if (auffuellen === 'online' && mitSuche && sonder === undefined && Math.max(...meta.seatCounts) > anzahl && zielSitze(spiel) >= anzahl) return zielSitze(spiel);
  return tischSitze(meta, anzahl, auffuellen, gewuenscht);
}

/** JSON mit sortierten Schlüsseln — zwei gleiche Regelsätze sollen gleich aussehen. */
function stabil(wert: unknown): string {
  return JSON.stringify(wert, (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v,
  ) ?? '';
}

/** Ist es eine andere Wahl? Was eine der Seiten nicht nennt, zählt nicht als Wechsel. */
function anderesSpiel(
  alt: Gruppe['modus'],
  neu: { spiel: GameId; art: string | null; config: unknown; sitze?: number; runden?: number },
): boolean {
  if (alt.spiel !== neu.spiel || alt.art !== neu.art) return true;
  const anders = (a: unknown, b: unknown): boolean => a != null && b != null && stabil(a) !== stabil(b);
  return anders(alt.config, neu.config) || anders(alt.sitze, neu.sitze) || anders(alt.runden, neu.runden);
}
