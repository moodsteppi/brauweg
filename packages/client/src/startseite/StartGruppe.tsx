import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { api, ApiError, gruppeApi, spielartenApi, type GruppenFreund, type GruppenSicht, type GruppenVorschlag, type Gruppenziel, type Me, type RaidTeamgroesse } from '../api';
import { heimspiele, spielName } from './heimspiele';
import { einzelVon, einzelKennung, einzelName, EINZELSPIELE } from '../minispiele/partykiste/einzelspiele';
import { bekannteSpielarten, spielartName, spielartText } from '../spielarten/SpielartKarten';
import type { GameDefaults, GameSummary, Spielart } from '../api';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { useZeitgeber } from '../zeitgeber';
import { codeAusLink, linkFuer, useEchteGruppe } from './echteGruppe';
import { aktuelleSaison } from './saison';
import { bannerFuer } from '../screens/StartNeu';
import { inselVon, Sterne, useKurse } from './golfkurse';
import { spielartBild } from '../spielarten/bilder';
import { PokerModusWahl } from './PokerModusWahl';
import { MauEinstellungen } from '../minispiele/maumau/Einstellungen';
import { begrenzeStartKarten } from '../minispiele/maumau/tischgroesse';
import { MINISPIEL_ZEICHEN } from '../minispiele/partykiste/wahl';
import { CupStern } from '../cup/CupStern';
import { useCupBoost } from '../cup/useCupBoost';
import { istNeueSpielart } from '../minispiele/golf/neu/filter';
import { Abschnitt, artZeichen, Chipwahl, Kachelwahl, Regelkacheln } from './Einstellungsteile';
import { liesGedaechtnis, merkeRegeln, zuletzt } from './regelgedaechtnis';
import { KartStreckenWahl } from './KartStreckenWahl';
import { kartVorladenAnstossen, streckeAus } from '../minispiele/kart/streckewunsch';
import { SchachModusWahl } from './SchachModusWahl';
import { Vorschaubrett } from '../minispiele/filler/Vorschaubrett';
import { Adventskalender, KALENDER_SOLO, KalenderKnopf, TagesTuer, useKalender } from './Adventskalender';
import { kalenderGesehen } from './kalender-gesehen';
import { eigeneFigur, figurVonSkin, teileAus, teileVon } from '../spind/skin';
import { LobbyFigur } from './LobbyFigur';
import type { Teil } from './lobby';
import { inApp, mitEdelsteinen } from '../laufzeit';
import { gibtEsHier, imUmfang } from '../umfang';
import { lernTitel, type LernSpiel, hatLernpfad } from '../lernen/spiele';
import { BEISPIEL_FREUNDE, EMOTES, GRUPPE_MAX, MODI, RAID_TEAMS, gruppenziel, raidTeam, passtZu, plaetzeFuer, podestPlaetze, podestPlus, portraitVon, type Emote, type Figur, type Freund, type Modus } from './lobby';

import './startgruppe.css';
import './bereit.css';
import { Kopfmeldung, Sprechblase, type MeldungsArt } from './Meldungen';
import { BereitAbzeichen, Haken } from './BereitZeichen';
import { VorschlagFenster, type Vorschlagsbild } from './Vorschlag';
import { schalteRegel } from '../regelschalter';
import { regelListe } from './regelListe';
import { Freundescode, GruppencodeFeld } from './Codekaesten';
import { fuehlen } from '../fuehlen';
import { spiele as klang } from '../klang';
import './kistenregal.css';
import { KistenRegal, useMeldeEbene } from './KistenRegal';
import { type Kulisse, kulissenBild, kulissenMedaillon, useForm, useKulisse, zeichen } from './kulisse';
import './kulisse.css';
import { Kulissenleben } from './Kulissenleben';
import { bereiteTruhen, kistenNeu } from '../kisten/kisten';
import { MememoryBotStaerke } from './MememoryBotStaerke';

const GolfBahnVorschau = lazy(() => import('./GolfBahnVorschau'));

/**
 * Die neue Startseite mit Gruppe — KLICK-PROBE (Robin, 29.11.2026, hinter
 * `?startseite=neu`).
 *
 * Wie die Lobby großer Spiele, aber hochkant: Man steht schon in einer
 * Gruppe. Der eigene Pinguin in der Mitte, daneben Plätze mit „+“. Freunde,
 * die beitreten, stehen als ihre Pinguine daneben und können emoten. Wer die
 * Gruppe führt (Krone), drückt „Spielen“, wählt den Modus, und alle spielen
 * zusammen — danach bleibt die Gruppe für das nächste Spiel zusammen.
 *
 * Allein steht der Pinguin groß in der Mitte, daneben nur zwei schlichte „+“
 * (Robin, 29.11.2026: kein Schild „Gruppe“, kein Rahmen ums Plus, keine
 * Leiste „Freunde online“ — die Freunde hat das Freundesmenü oben rechts).
 * Ab dem ersten Beitritt stehen alle
 * nebeneinander, ab fünf in zwei Reihen und kleiner (`plaetzeFuer`).
 *
 * **Alles mit Freunden ist hier nachgestellt** (lobby.ts): Einladen,
 * Beitreten, Online-Stand. Was echt ist: der Weg in die Spiele (`onPick`),
 * Aufgaben und Belohnungen. Der kleine Knopf „Probe“ oben rechts schaltet
 * Zustände um, die man sonst erst mit echten Freunden sähe.
 */

interface Mitglied {
  readonly id: string;
  readonly name: string;
  readonly figur: Figur;
  /** Getragene Teile (Kappe, Brille, Münze) — der neue Grundpinguin ist ohne sie nackt. Mitspieler bringen sie seit #504 als `zubehoer` mit. */
  readonly teile?: readonly Teil[];
  readonly ich: boolean;
  readonly bereit: boolean;
  readonly vorschlag?: GruppenVorschlag;
}

/**
 * `config` geht beim Start als Regelsatz an den Server, und der schreibt ihn
 * UNVERAENDERT als Regeln des Tisches fest (CLAUDE.md, „Was das Modul weiss,
 * schreibt der Client nicht ab"). Deshalb steht hier nur, was eine Spielart
 * vorgibt oder was jemand selbst eingestellt hat (`eigeneRegeln`) — nie eine
 * blosse Kopie der Modulvorgabe. Bis zum 05.12.2026 landete genau diese Kopie
 * im Geraet und in der Gruppe: Tafelrunde lief nach der Umstellung auf vier
 * Ladenplaetze bei Robin weiter mit fuenf, weil seine Kopie von vorher stammte.
 */
export type StartWahl = { spiel: string; art?: string; reise?: boolean; config?: Record<string, unknown>; eigeneRegeln?: boolean;
  /** Gewünschte Tischgröße, wenn Bots auffüllen (Mau-Mau, Tom 05.12.2026). */
  sitze?: number;
  /** Gewünschte Rundenzahl am Freundes- und Bot-Tisch (Tom, 05.12.2026). */
  runden?: number };

/**
 * Farbduell zu viert (Niklas, 06.12.2026: „eigener fünfter Knopf, kein
 * Umschalter"). Im Modul gibt es dafür keine Spielart — es ist Extreme mit
 * vier Sitzen, und ob vier Sitze gehen, prüft weiter der Server
 * (`SITZE_JE_SPIELART` in packages/game-filler/src/regeln.ts). Der Client
 * kennt nur den Knopf: `knopf` ist seine Kennung im Wörterbuch
 * (`spielart.filler.vier.*`), gestartet wird `art` mit `sitze`.
 */
export const FILLER_VIER = { knopf: 'vier', art: 'extreme', sitze: 4 } as const;

export function fillerVierWahl(): StartWahl {
  return { spiel: 'filler', art: FILLER_VIER.art, sitze: FILLER_VIER.sitze };
}

/** Steht diese Wahl auf dem Knopf „Zu viert"? */
export function istFillerVier(wahl: { spiel: string; art?: string | null; sitze?: number }): boolean {
  return wahl.spiel === 'filler' && wahl.art === FILLER_VIER.art && wahl.sitze === FILLER_VIER.sitze;
}

/**
 * Eine gemerkte Wahl ohne Spielart und ohne eigene Regeln traegt hoechstens
 * eine alte Kopie der Modulvorgabe (siehe `StartWahl`) — die faellt weg, dann
 * gilt die aktuelle Vorgabe des Moduls.
 */
export function ohneAlteVorgabe(wahl: StartWahl): StartWahl {
  if (!wahl.config || wahl.art || wahl.eigeneRegeln) return wahl;
  const { config: _alt, ...rest } = wahl;
  return rest;
}

type Blatt = 'modus' | 'einladen' | 'emote' | 'freunde' | 'probe' | null;

interface Meldung {
  readonly nr: number;
  readonly text: string;
  /** Um wen es geht: Dann kommt die Blase aus seinem Pinguin, sonst steht sie oben. */
  readonly bei?: { readonly wer: string; readonly art: MeldungsArt; readonly name: string };
  /** Auch zu sehen, wenn gerade ein anderer Reiter offen ist. */
  readonly ueberall?: boolean;
}

/** Gezeichnete Symbole statt Schriftzeichen: ‹ und × sitzen je nach Schrift nie genau mittig. */
export function Pfeil(): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

/** Zwei goldene Pfeile im Kreis — „Modus wechseln“ auf dem gemalten Holzknopf. */
function Wechselpfeile(): React.JSX.Element {
  return (
    <svg className="sg-wechselpfeile" viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="sg-gold-pfeil" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff0a8" />
          <stop offset="0.5" stopColor="#f5c02e" />
          <stop offset="1" stopColor="#c27a0e" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#sg-gold-pfeil)" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M25.5 13A10 10 0 0 0 8 9.5" />
        <path d="M6.5 19A10 10 0 0 0 24 22.5" />
      </g>
      <g fill="url(#sg-gold-pfeil)">
        <path d="M5 5.5 11.5 6 7.5 12.2Z" />
        <path d="M27 26.5 20.5 26 24.5 19.8Z" />
      </g>
    </svg>
  );
}

/** Die Lupe im Suchfeld — gezeichnet, damit sie nicht vom Emoji-Satz des Geräts abhängt. */
function Lupe(): React.JSX.Element {
  return (
    <svg className="sg-lupe" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.6" />
      <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Kreuz(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

/**
 * Spiele, deren Regel-Blatt auch die Karte wählt: Golf den Kurs, Kartrennen die
 * Strecke. Dort heißt der Knopf „Regeln/Map“ (Robin, 06.12.2026): Wer nicht
 * weiß, dass die Karte unter den Regeln steckt, findet sie sonst nicht, und
 * ohne „auswählen“ passt der Name in die halbe Breite.
 */
const MIT_MAP: ReadonlySet<string> = new Set(['golf', 'kart']);

/** Bild eines Modus: Golf zeigt schon das neue Titelbild (Golf neu), sonst das Banner des Spiels. */
export function modusBild(spiel: string): string {
  return spiel === 'golf' ? '/golf/neu/titel.webp' : bannerFuer(spiel);
}

/** Die Spielarten, die man heute wählen kann: Golf nur mit den neuen Kursen, sonst alles, was dieser Client kennt. */
async function waehlbareArten(spiel: string): Promise<readonly Spielart[]> {
  const { spielarten } = await spielartenApi.liste(spiel);
  return spiel === 'golf' ? spielarten.filter(istNeueSpielart) : bekannteSpielarten(spiel, spielarten);
}

/** Wie lange ein Beispiel-Freund braucht, um eine Einladung anzunehmen. */
const BEITRITT_MS = [1400, 2600] as const;

export function StartGruppe({
  me,
  onPick,
  onHeute,
  onBelohnungen,
  onShop,
  onResume,
  onSolo,
  onBock,
  onLernen,
  onGuthaben,
  onEbene,
  vorwahl = null,
  onVorwahlDa,
  weggeschoben = false,
  verdeckt = false,
}: {
  me: Me;
  /** Im Hub ist gerade ein anderer Reiter offen. Der Start läuft daneben weiter, ist aber weder zu sehen noch zu hören. */
  weggeschoben?: boolean;
  /** Der Hub hat etwas über den Start gelegt (Aufgaben, Trophäenweg, Browort). Zu sehen ist er dann nicht, vorgelesen wird er noch. */
  verdeckt?: boolean;
  /**
   * Ein Spiel, das schon eingestellt sein soll, wenn die Lobby aufgeht (Karten
   * im Cup-Reiter, Tom, 27.12.2026). Gestartet wird es nicht: Man lädt noch
   * Freunde ein oder tippt selbst auf „Spielen".
   */
  vorwahl?: string | null;
  /** Die Vorwahl ist angekommen (oder abgelehnt) und soll nicht noch einmal gelten. */
  onVorwahlDa?: () => void;
  /** Nach Öffnen oder Abkürzen einer Kiste: `/api/me` neu laden (Guthaben, Zahlen). */
  onGuthaben?: () => void;
  /**
   * Liegt hier gerade etwas über der Startseite (Blatt, Kalender, Tagestür,
   * Kiste)? Solange wartet die Frage „Zurück an den Tisch?“ (StartAblauf.tsx):
   * Die Blätter hängen am <body> über ihr, sie zöge unsichtbar den Fokus weg.
   */
  onEbene?: (offen: boolean) => void;
  /**
   * Das Tutorial (Lernpfad) eines Spiels — nur gesetzt, wenn der Lernpfad im
   * Umfang steht. Seit der neuen Startseite war er sonst nirgends mehr zu
   * erreichen (Robin, 06.12.2026).
   */
  onLernen?: (spiel: LernSpiel) => void;
  /** Solo-Teile ohne Tisch (Browort, Kartenmanufaktur …) — für Türchen, die keins der Registry-Spiele sind. */
  onBock?: () => void | Promise<void>;
  onSolo?: (id: string, wahl?: StartWahl) => void;
  /** Der echte Weg in ein Spiel (dessen Einstieg). */
  onPick: (gameId: string) => void;
  /** An einen laufenden Tisch — so landet die ganze Gruppe nach dem Start am selben Tisch. */
  onResume?: (gameId: string, tableId: string) => void;
  onHeute: () => void;
  onBelohnungen: () => void;
  onShop: () => void;
}): React.JSX.Element {
  // Der eigene Pinguin kommt aus `me` statt aus dem Gruppenabruf: Wer im Spind
  // den Skin wechselt, sieht ihn sofort, nicht erst nach dem nächsten Takt.
  const eigene = eigeneFigur(me);
  // Seit #502 sind Kappe, Brille und Münze freie Stücke. Ohne diese Liste stünde
  // der eigene Pinguin auf der Bühne nackt da, obwohl Spind und Profil sie zeigen.
  const eigeneTeile = useMemo(() => teileVon(me.avatar), [me.avatar.hut, me.avatar.brille, me.avatar.oberteil]);
  // Als eigener Wert, damit der Name beim Umstellen der Sprache mitgeht (Schlüssel in der Liste unten).
  const du = t('sg.du');
  const ich: Mitglied = useMemo(
    () => ({
      id: 'ich',
      name: me.displayName || du,
      figur: eigene,
      teile: eigeneTeile,
      ich: true,
      // Niemand ist von selbst bereit, auch wer führt nicht (Tom, 27.12.2026).
      bereit: false,
    }),
    [me.displayName, du, eigene, eigeneTeile],
  );
  const [gruppe, setGruppe] = useState<Mitglied[]>([ich]);
  const [fuehrt, setFuehrt] = useState('ich');
  const [emotes, setEmotes] = useState<Record<string, Emote>>({});
  const [eingeladen, setEingeladen] = useState<ReadonlySet<string>>(new Set());
  const [blatt, setBlatt] = useState<Blatt>(null);
  // Der Dezember-Kalender (UMFANG_KALENDER im Server) — nur, wo der Server ihn
  // fuer diese Plattform meldet, also in der App.
  const [kalender, setKalender] = useKalender();
  const [kalenderOffen, setKalenderOffen] = useState(false);
  // Freie Plätze: Bots oder Online — gewählt im Modus-Menü (Tom, 30.11.2026: „Spielen ist nur
  // noch Bereit oder Starten, eingestellt wird alles im Modus wählen“). Ohne eigene Wahl
  // immer online, auch allein (Robin, 04.12.2026: „standardmäßig online spielen“). Findet
  // sich niemand, füllen nach der Wartezeit Bots mit Namen auf (server/src/botnamen.ts).
  const [auffuellenWahl, setAuffuellenWahl] = useState<Auffuellen | null>(() => liesAuffuellen());
  // Beim ersten Öffnen am Tag: die Tür von heute, solange sie zu ist — einmal je App-Start.
  // Entschieden wird EINMAL, wenn der Kalender da ist: Die Startseite rendert im
  // Gruppentakt neu, und nach dem Öffnen ist das Türchen „gesehen" — eine
  // laufende Prüfung nähme die Tür weg, bevor man „Jetzt spielen" tippen kann.
  // Nur ein Türchen mit Spiel geht beim App-Start auf — Tage ohne Eintrag (Überraschung der 24er-Wand) nicht.
  const heuteTuer = kalender?.tueren.find((tuer) => tuer.zustand === 'heute' && !!tuer.spiel);
  const [tagestuer, setTagestuer] = useState<'offen' | 'weg' | null>(null);
  useEffect(() => {
    if (tagestuer === null && heuteTuer) setTagestuer(kalenderGesehen() < heuteTuer.tag ? 'offen' : 'weg');
  }, [heuteTuer?.tag, tagestuer]);
  const zeigeTagestuer = tagestuer === 'offen' && !kalenderOffen;
  const [kisteOffen, setKisteOffen] = useState(false);
  const setTagestuerWeg = (_: true) => setTagestuer('weg');
  const kalenderSpielen = (spiel: string) => {
    setKalenderOffen(false);
    setTagestuerWeg(true);
    // Tür 10 und 20 (06.12.2026): Arena und BroRemote haben eigene Seiten.
    if (spiel === 'ice-clash') window.location.assign('/ice-clash?schnell=1');
    else if (spiel === 'building') window.location.assign('/broremote?spiel=building');
    else if (KALENDER_SOLO[spiel]) onSolo?.(spiel);
    else kalenderStart.current(spiel);
  };
  // Der Start selbst steht weiter unten (braucht Gruppe und Katalog) — hier nur der Griff dorthin.
  const kalenderStart = useRef<(spiel: string) => void>(onPick);
  const [spieleliste, setSpieleliste] = useState<GameSummary[] | null>(null);
  /** Die Liste ist beantwortet, auch mit einem Fehler — vorher weiß niemand, ob ein Spiel in die Lobby gehört. */
  const [listeDa, setListeDa] = useState(false);
  useEffect(() => {
    let aktiv = true;
    api.games().then(liste => { if (aktiv) setSpieleliste(liste); }).catch(() => undefined).finally(() => { if (aktiv) setListeDa(true); });
    return () => { aktiv = false; };
  }, []);
  const katalog = heimspiele(spieleliste, !!onBock);
  const [wahlFehler, setWahlFehler] = useState('');
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  /** „Bereit“ ist geschickt, die Antwort steht noch aus. */
  const [bereitWartet, setBereitWartet] = useState(false);
  /** Wofür der Server die Zusage von diesem Gerät angenommen hat (`zusageFuer`). */
  const [angenommenFuer, setAngenommenFuer] = useState<string | null>(null);
  const wahlSchluessel = 'brauweg.heimspiel.' + me.id;
  // Je Spiel und Spielart die Regeln, wie zuletzt gespielt (regelgedaechtnis.ts).
  const [gedaechtnis, setGedaechtnis] = useState(() => liesGedaechtnis(me.id));
  const [modus, setModus] = useState<StartWahl>(() => {
    try {
      const letzte = JSON.parse(localStorage.getItem(wahlSchluessel) ?? 'null');
      if (letzte && typeof letzte.spiel === 'string') return ohneAlteVorgabe(letzte);
    } catch { /* Der Speicher ist im privaten Modus optional. */ }
    return { spiel: 'golf', art: 'burghof' };
  });
  const [meldungen, setMeldungen] = useState<Meldung[]>([]);
  const [einladung, setEinladung] = useState<Freund | null>(null);
  const zaehler = useRef(0);
  const { starte } = useZeitgeber();
  const spaeterNr = useRef(0);
  // Hier laufen mehrere Uhren nebeneinander (je Meldung, je Emote) — darum ein eigener Zweck je Aufruf.
  // Eine Serverantwort nach dem Schließen startet keine mehr, das fängt der Hook.
  const spaeter = useCallback((ms: number, f: () => void) => starte(`spaeter-${(spaeterNr.current += 1)}`, ms, f), [starte]);

  const weg = useCallback((nr: number) => setMeldungen((alt) => alt.filter((m) => m.nr !== nr)), []);
  const melde = useCallback(
    (text: string, bei?: Meldung['bei'], { dauer = 3200, ueberall }: { dauer?: number; ueberall?: boolean } = {}) => {
      zaehler.current += 1;
      const nr = zaehler.current;
      // Je Pinguin höchstens eine Blase: Die neue ersetzt die alte. Oben stehen höchstens drei.
      setMeldungen((alt) => [...(bei ? alt.filter((m) => m.bei?.wer !== bei.wer) : [...alt.filter((m) => m.bei), ...alt.filter((m) => !m.bei).slice(-2)]), { nr, text, bei, ueberall }]);
      // Blasen kommen nacheinander; ihre Uhr läuft erst, wenn sie zu sehen sind (unten).
      if (!bei) spaeter(dauer, () => weg(nr));
    },
    [spaeter, weg],
  );

  /*
   * Echt oder Probe: Kennt der Server die Gruppe, kommt alles mit Freunden
   * von dort (echteGruppe.ts); sonst bleiben die Beispiel-Freunde.
   */
  const echt = useEchteGruppe(true);
  const istEcht = echt.art === 'echt';
  /*
   * Die App zeigt nie Beispiele: Bis zur ersten Antwort (und solange sie
   * ausbleibt) blitzten dort sonst „Probe“ und erfundene Freunde auf. Eine
   * leere Liste stimmt, und Code und Suche gehen gleich an den Server.
   */
  const ohneBeispiele = istEcht || inApp;
  /*
   * Die App läuft bis zum Update-Tag gegen die alte Produktion. Deren Lobby
   * kennt „Alle melden sich bereit“ nicht: Die Führung gilt dort immer als
   * bereit (hier zählt sie erst ab ihrem Start als bereit), starten kann nur
   * sie selbst, und Vorschläge gibt es keine. Das
   * Merkmal ist dasselbe wie beim Cup-Reiter — nur der neue Server schickt es.
   */
  const alterServer = istEcht && me.cup !== true;
  const g = istEcht ? (echt.abruf?.gruppe ?? null) : null;
  const ichId = istEcht ? (g?.ich ?? me.id) : 'ich';
  const mitglieder: Mitglied[] = istEcht
    ? g
      ? g.mitglieder.map((m) => ({ id: m.id, name: m.name, figur: m.id === g.ich ? eigene : figurVonSkin(m.skin), teile: m.id === g.ich ? eigeneTeile : teileAus(m.zubehoer), ich: m.id === g.ich, bereit: alterServer && m.id === g.fuehrt ? g.countdownRest != null : m.bereit, vorschlag: m.vorschlag }))
      : [{ ...ich, id: me.id }]
    : gruppe;
  const fuehrend = istEcht ? (g?.fuehrt ?? me.id) : fuehrt;
  const alsFreund = (f: GruppenFreund): Freund => ({
    id: f.id,
    name: f.name,
    figur: figurVonSkin(f.skin),
    stufe: 0,
    status: (f.online ? (f.inGruppe && !f.mitMir ? 'gruppe' : 'hub') : 'offline') as Freund['status'],
    zeile: f.online ? (f.inGruppe && !f.mitMir ? tn('sg.freund.inGruppe', f.gruppengroesse) : t('sg.freund.online')) : t('sg.freund.offline'),
  });
  const freundeListe: readonly Freund[] = ohneBeispiele ? (echt.abruf?.freunde ?? []).map(alsFreund) : BEISPIEL_FREUNDE;
  // Der Clan im Einladen (Robin, 29.11.2026): Anfangs ist die Freundesliste oft leer, im Clan sind alle schon da.
  const clan: { name: string; mitglieder: readonly Freund[] } | null = ohneBeispiele
    ? echt.abruf?.clan
      ? { name: echt.abruf.clan.name, mitglieder: echt.abruf.clan.mitglieder.map(alsFreund) }
      : null
    : {
        // Probe: zwei Clan-Kameraden, die keine Freunde sind.
        name: 'Eisbrecher',
        mitglieder: [
          { id: 'clan-kai', name: 'Kai', figur: 'lebkuchen', stufe: 7, status: 'hub', zeile: t('sg.freund.online') },
          { id: 'clan-ida', name: 'Ida', figur: 'astronaut', stufe: 4, status: 'offline', zeile: t('sg.freund.offline') },
        ],
      };
  const echteEinladung = istEcht ? (echt.abruf?.einladungen[0] ?? null) : null;
  const einladungsSpiel = katalog.find((m) => m.spiel === echteEinladung?.modus)?.name;
  const [code, setCode] = useState<string | null>(null);
  // Wessen Vorschlagsfenster offen ist. Verschwindet der Vorschlag, geht es von selbst zu.
  const [vorschlagVon, setVorschlagVon] = useState<string | null>(null);

  const spiele = useCallback((id: string, emote: Emote) => setEmotes((alt) => ({ ...alt, [id]: emote })), []);
  const zurueckAufStand = useCallback((id: string) => setEmotes((alt) => ({ ...alt, [id]: 'stand' })), []);

  // Emotes der anderen: jede neue Nummer einmal abspielen. Beim ersten Stand nur merken.
  const gesehen = useRef<Record<string, number> | null>(null);
  /** Tische, zu denen schon gegangen wurde (oder die beim ersten Stand schon liefen). */
  const tischeGesehen = useRef<Set<string> | null>(null);
  const gruppeGesehen = useRef<string | null>(null);
  const zumTisch = useCallback(
    (tisch: { id: string; gameId: string; teilnehmer: readonly string[] }, ich: string) => {
      const set = tischeGesehen.current ?? new Set<string>();
      tischeGesehen.current = set;
      if (set.has(tisch.id)) return;
      set.add(tisch.id);
      // Wer beim Start keinen Sitz bekam (später beigetreten, Beitritt fehlgeschlagen), bleibt hier.
      if (!tisch.teilnehmer.includes(ich)) return;
      // Ein alter Server setzt die ganze Gruppe an den Tisch, auch wenn es das Spiel in der App nicht gibt (Poker).
      // Den Platz gibt die App nicht selbst auf: Verlassen kostet Trophäen, und im Web lässt sich weiterspielen.
      // Wer dort nicht auftaucht, zahlt nach einigen Minuten dasselbe. Darum warnt der Knopf vorher (`fehltHier`).
      if (gibtEsHier(tisch.gameId)) onResume?.(tisch.gameId, tisch.id);
      else melde(t('error.gameNotPlayable'));
    },
    [onResume, melde],
  );
  useEffect(() => {
    if (!istEcht) return;
    const erstes = gesehen.current === null;
    const alt = gesehen.current ?? {};
    const neu: Record<string, number> = {};
    for (const m of g?.mitglieder ?? []) {
      const nr = m.emote?.nr ?? 0;
      neu[m.id] = nr;
      if (!erstes && m.id !== ichId && m.emote && nr > (alt[m.id] ?? 0)) spiele(m.id, m.emote.art);
    }
    gesehen.current = neu;
    // Ein neuer Gruppentisch: alle Teilnehmer gehen hin — auch wer ihn nicht gestartet hat.
    // Was beim ersten Stand (oder nach einem Gruppenwechsel) schon lief, ist alt.
    const t = g?.tisch ?? null;
    const neueGruppe = (g?.id ?? null) !== gruppeGesehen.current;
    gruppeGesehen.current = g?.id ?? null;
    if (tischeGesehen.current === null || neueGruppe) {
      tischeGesehen.current = new Set(t ? [t.id] : []);
      if (neueGruppe) setEingeladen(new Set());
    } else if (t) zumTisch(t, ichId);
  }, [istEcht, g, ichId, spiele, zumTisch]);

  useEffect(() => {
    const sitz = g?.arenaSitz;
    if (!sitz) return;
    const speicher = sitz.spiel === 'ice-clash' ? 'ice-zugang' : 'tanks-online';
    if (sessionStorage.getItem('heim-arena-zuletzt') === sitz.token) return;
    sessionStorage.setItem(speicher, JSON.stringify({code: sitz.code, token: sitz.token}));
    sessionStorage.setItem('heim-arena-zuletzt', sitz.token);
    window.location.assign('/' + sitz.spiel + '?heim=1');
  }, [g?.arenaSitz?.token]);

  // Einladungslink: einmal nach dem ersten echten Stand beitreten.
  const linkGeprueft = useRef(false);
  useEffect(() => {
    if (!istEcht || linkGeprueft.current) return;
    linkGeprueft.current = true;
    const ausLink = codeAusLink();
    if (ausLink)
      gruppeApi
        .beitreten(ausLink)
        .then(echt.setze)
        .catch((f: unknown) => melde(beitrittsFehler(f, t('sg.meldung.linkGruppeWeg'))));
  }, [istEcht, echt.setze, melde]);

  const tritBei = useCallback(
    (f: Freund) => {
      setGruppe((alt) =>
        alt.some((m) => m.id === f.id) || alt.length >= GRUPPE_MAX
          ? alt
          : [
              ...alt,
              {
                id: f.id,
                name: f.name,
                figur: f.figur,
                ich: false,
                bereit: false,
              },
            ],
      );
      setEingeladen((alt) => {
        const neu = new Set(alt);
        neu.delete(f.id);
        return neu;
      });
      melde(t('sg.blase.beigetreten'), { wer: f.id, art: 'beigetreten', name: f.name });
      spiele(f.id, 'winken');
      // Nach einem Moment meldet sich der Neue bereit.
      spaeter(1800, () => setGruppe((alt) => alt.map((m) => (m.id === f.id ? { ...m, bereit: true } : m))));
    },
    [melde, spiele, spaeter],
  );

  const lade = useCallback(
    (f: Freund) => {
      if (f.status === 'offline' || eingeladen.has(f.id)) return;
      setEingeladen((alt) => new Set(alt).add(f.id));
      if (istEcht) {
        gruppeApi
          .einladen(f.id)
          .then((a) => {
            echt.setze(a);
            melde(tf('sg.meldung.eingeladen', { name: f.name }));
          })
          .catch(() => {
            setEingeladen((alt) => {
              const neu = new Set(alt);
              neu.delete(f.id);
              return neu;
            });
            melde(tf('sg.meldung.nichtEingeladen', { name: f.name }));
          });
        return;
      }
      const ms = BEITRITT_MS[0] + Math.random() * (BEITRITT_MS[1] - BEITRITT_MS[0]);
      // In der Probe nimmt jeder an, der gerade im Hub ist; wer spielt, später.
      spaeter(f.status === 'hub' ? ms : ms + 2500, () => tritBei(f));
    },
    [eingeladen, spaeter, tritBei, istEcht, echt, melde],
  );

  const emote = useCallback(
    (e: Emote) => {
      spiele(ichId, e);
      setBlatt(null);
      if (istEcht) {
        if (g && e !== 'stand') void gruppeApi.emote(e).catch(() => undefined);
        return;
      }
      // Die anderen reagieren manchmal — damit man sieht, dass alle dieselbe Bühne sehen.
      gruppe
        .filter((m) => !m.ich)
        .forEach((m, i) => {
          if (Math.random() < 0.55) {
            const antwort: Emote = (['lachen', 'jubeln', 'winken', 'daumen'] as const)[Math.floor(Math.random() * 4)]!;
            spaeter(500 + i * 260, () => spiele(m.id, antwort));
          }
        });
    },
    [gruppe, spiele, spaeter, istEcht, g, ichId],
  );

  const ichFuehre = fuehrend === ichId;
  const ichBereit = mitglieder.find((m) => m.ich)?.bereit ?? false;
  const bereitJetzt = useRef(ichBereit);
  bereitJetzt.current = ichBereit;
  const fuehrerName = mitglieder.find((m) => m.id === fuehrend)?.name ?? t('sg.gruppe.wort');
  const allein = mitglieder.length === 1;
  // In der echten Gruppe gilt der bestätigte Gruppenmodus — für alle, auch für den, der gerade die Führung übernommen hat.
  const reise = allein && ichFuehre && modus.spiel === 'golf' && modus.reise === true;
  // Läuft schon eine Suche (etwa im Web begonnen), zählt deren Spiel, nicht das hier zuletzt gewählte.
  const eigenerEinstieg = !g?.suche && (reise || allein && ichFuehre && katalog.some(m => m.spiel === modus.spiel && m.ziel && m.kategorie !== 'arena'));
  // Ein Spiel mit eigener Seite als Gruppenwahl (g.ziel) gilt für alle in der Gruppe (12.12.2026), beim Raid samt Teamgröße (20.12.2026).
  const gewuenscht = istEcht && g && g.ziel ? { spiel: g.ziel, art: g.ziel === 'raid' ? g.teamgroesse ?? (modus.spiel === 'raid' ? modus.art : undefined) : undefined } : istEcht && g && !eigenerEinstieg ? { spiel: g.arena ?? g.modus.spiel, art: g.arena ? undefined : g.modus.art ?? undefined, config: g.arena ? undefined : g.modus.config, sitze: g.arena ? undefined : g.modus.sitze, runden: g.arena ? undefined : g.modus.runden } : modus;
  // Dezember-Kalender (App): Ein Modus, dessen Türchen noch zu ist, gibt es nicht —
  // dann der erste, den es gibt (am 1.12. Doppelkopf). Der Server sperrt den Start sonst.
  const gewaehlt = katalog.find(m => m.spiel === gewuenscht.spiel) ?? katalog[0] ?? MODI[0]!;
  // Führt jemand im Web und wählt Poker, ist `gewaehlt` in der App nur ein Ersatz, den niemand gewählt hat.
  // Während einer Suche gilt das für alle: Eine im Web begonnene Pokersuche läuft weiter, wenn die Führung geht
  // oder jemand allein vom Web in die App wechselt.
  // Ebenso der Raid in der App: Seine Seite fehlt dort im Bündel, der Server nähme die Zusage aber an.
  const raidFehlt = inApp && g?.ziel === 'raid' && !allein && !ichFuehre;
  // Und der Schuhkarton hinter geschlossenem Türchen: Beim Start stünde man vor „Schuhkarton gibt es hier noch nicht“.
  const kartonWahl = g?.ziel === 'schuhkarton' && !allein && !ichFuehre;
  const kartonFehlt = kartonWahl && !imUmfang('schuhkarton');
  // Ob die Tür zu ist, sagt nur der letzte Abruf von /api/me, und der kann veraltet sein (App über Mitternacht offen).
  // Die Schuhkarton-Seite fragt selbst frisch nach, darum hier auch: einmal, sobald die Tür zu scheint, und beim Tippen.
  const kartonWahlJetzt = useRef(kartonWahl);
  kartonWahlJetzt.current = kartonWahl;
  const tuerAbruf = useRef<Promise<void> | null>(null);
  const [, setTuerStand] = useState(0);
  const [tuerTipp, setTuerTipp] = useState(false);
  const frageTuer = (): Promise<void> =>
    (tuerAbruf.current ??= api.me(true).then(() => {}, () => {}).then(() => {
      tuerAbruf.current = null;
      // Umfang und Kalender setzt api.me() außerhalb von React; neu zeichnen muss man selbst.
      setTuerStand((n) => n + 1);
    }));
  useEffect(() => {
    if (kartonFehlt) void frageTuer();
  }, [kartonFehlt]);
  const gesperrtHier = raidFehlt || kartonFehlt || (((!allein && !ichFuehre) || !!g?.suche) && !gibtEsHier(gewuenscht.spiel));
  // Die Vorgabe des Servers für neue Gruppen (siehe „Eine neue Gruppe“ unten) hat niemand gewählt: Steht Golf hier
  // nicht im Katalog, startet die Führung ihr Ersatzspiel, und das sehen auch die anderen.
  const serverVorgabe = !!g && !g.arena && !g.ziel && g.modus.spiel === 'golf' && g.modus.art === null && g.modus.config === undefined;
  // Was sonst nicht im Katalog steht („bald“, Türchen noch zu), fehlt nur nach Stand dieses Geräts. Die Liste kann
  // veraltet sein (App über Mitternacht offen), darum sagt man trotzdem zu, und der Server entscheidet. Bei Arenen
  // sperrt der Client nichts; Spiele mit eigener Seite sperrt schon `gesperrtHier`.
  const serverEntscheidet = !alterServer && !!g && !allein && !ichFuehre && !g.arena && !g.ziel && !serverVorgabe;
  const imKatalog = katalog.some((m) => m.spiel === gewuenscht.spiel);
  const fehltHier = gesperrtHier || (serverEntscheidet && spieleliste !== null && !imKatalog);
  // Hat der Server die Zusage von diesem Gerät angenommen, war nur die Liste veraltet. Eine Zusage aus dem Web zählt
  // nicht: Wer danach in die App wechselt, scheitert hier erst am Start und soll es vorher lesen.
  const zusage = zusageFuer(g);
  const wahl = g ? wahlVon(g) : null;
  useEffect(() => setAngenommenFuer((alt) => (alt === zusage ? alt : null)), [wahl, zusage]);
  const angenommen = !gesperrtHier && zusage !== null && angenommenFuer === zusage;
  // `gewaehlt` steht nur für ein Spiel, das hier nicht im Katalog ist: Name, Bild und Look kommen dann nicht von ihm.
  // Das gilt auch, wo man ohne Hinweis zusagt (Arena, Liste noch nicht da), und für jede laufende Suche.
  const ersatz = fehltHier || (!imKatalog && !!g && (!!g.suche || (!allein && !ichFuehre && !alterServer && !serverVorgabe)));
  const wahlName = ersatz ? spielName(g?.suche?.gameId ?? gewuenscht.spiel) ?? t('sg.wahl.ohneName') : gewaehlt.name;
  const spielZeile = gesperrtHier || (fehltHier && !angenommen && !g?.suche) ? t('sg.wahl.fehltHier') : wahlName;
  // Kistenregal (Robin, 07.12.2026 abgenommen): nur mit Umfang `kisten`, und
  // `?kisten=alt` zeigt die Startseite von vorher (siehe kisten/kisten.ts).
  const regalAn = kistenNeu();
  // Die Startseite im Look des gewählten Spiels (kulisse.ts). Ohne Regal fehlt die Bühne dafür, und ein
  // Ersatzspiel, das niemand gewählt hat, bestimmt auch keinen Look.
  const regalbuehne = useRef<HTMLDivElement>(null);
  const form = useForm(regalbuehne, regalAn);
  const kulisse = useKulisse(ersatz ? '' : gewaehlt.spiel, form, eigene);
  const sichtModusRoh = gewaehlt.spiel === gewuenscht.spiel ? gewuenscht : {spiel: gewaehlt.spiel, art: gewaehlt.arten?.[0]?.id};
  // Raid ohne gültige Teamgröße heißt Squad, nicht die erste Art (Solo).
  const sichtModus = sichtModusRoh.spiel === 'raid' ? { ...sichtModusRoh, art: raidTeam(sichtModusRoh.art) } : sichtModusRoh;
  /*
   * Wie viele Spielarten das Spiel beim Server hat. Der Katalog kennt sie nur
   * fuer wenige Spiele; die Art im Knopf kommt sonst aus dem Gedaechtnis —
   * bei Eiland stand dort „Klar", obwohl es seit dem 06.12.2026 nur noch die
   * eine Spielart gibt und „Eiland · Klar" nach einem Modus aussah.
   */
  const [artZahl, setArtZahl] = useState<{ spiel: string; zahl: number } | null>(null);
  const cupBoost = useCupBoost(gewaehlt.spiel, me.cup === true);
  const artSpiel = gewaehlt.ziel ? null : gewaehlt.spiel;
  useEffect(() => {
    if (!artSpiel) return;
    let lebt = true;
    spielartenApi.liste(artSpiel)
      .then((a) => lebt && setArtZahl({ spiel: artSpiel, zahl: bekannteSpielarten(artSpiel, a.spielarten).length }))
      .catch(() => {});
    return () => { lebt = false; };
  }, [artSpiel]);
  const einzigeArt = artZahl?.spiel === gewaehlt.spiel && artZahl.zahl <= 1;
  /*
   * Eine neue Gruppe (erste Einladung, Code geteilt) legt der Server mit Golf an —
   * er kennt die Wahl nicht, die bis dahin nur auf dem Gerät stand. Ohne das hier
   * war der erste Modus für alle Golf statt der Wahl des Chefs (Robin, 11.12.2026).
   * Einmal je Gruppe, und nur solange der Server noch seine Vorgabe hat
   * (Golf ohne Spielart): eine echte Wahl überschreibt das nicht.
   */
  const uebertragenFuer = useRef<string | null>(null);
  const gruppenId = g?.id ?? null;
  useEffect(() => {
    if (!istEcht || !gruppenId || !ichFuehre || !serverVorgabe || uebertragenFuer.current === gruppenId) return;
    uebertragenFuer.current = gruppenId;
    const option = katalog.find((k) => k.spiel === modus.spiel);
    const ziel = gruppenziel(modus.spiel);
    // Andere eigene Einstiege (Browort, Reise …) sind für einen allein; dann bleibt es bei der Vorgabe.
    if (!option || (option.ziel && option.kategorie !== 'arena' && !ziel)) return;
    const fuellen = auffuellenWahl ?? undefined;
    const senden = ziel ? gruppeApi.ziel(ziel, false, zielTeam(ziel, modus.art)) : option.kategorie === 'arena'
      ? gruppeApi.arena(modus.spiel, fuellen === 'keine' || fuellen === undefined ? 'bots' : fuellen)
      : gruppeApi.modus(modus.spiel, modus.art ?? null, begrenzeStartKarten(modus.spiel, modus.config, fuellen ?? 'online', mitglieder.length, modus.sitze), fuellen, modus.sitze, modus.runden);
    senden.then((stand) => { if (echt.abruf) echt.setze({ ...echt.abruf, gruppe: stand }); }).catch(() => undefined);
  }, [istEcht, gruppenId, ichFuehre, serverVorgabe]);
  const kapazitaet = ersatz ? (g?.arena ? 4 : GRUPPE_MAX) : Math.min(GRUPPE_MAX, gewaehlt.max);
  /*
   * Spiel mit eigener Seite für die Gruppe (Göttingen Raid 12.12.2026, Schuhkarton
   * 26.12.2026): Startet, wer führt, kommt mit der Sicht ein neuer `ausflug` — jedes
   * Mitglied geht mit der Gruppenkennung auf die Seite und landet dort im selben Team
   * oder Raum. Jede Nummer nur einmal (zurück in der Lobby soll es nicht gleich wieder
   * losgehen).
   */
  const ausflugZiel = istEcht && g?.ausflug ? gruppenziel(g.ausflug.ziel) : null;
  const ausflugNr = ausflugZiel ? g!.ausflug!.nr : null;
  // Die Größe gilt, mit der gestartet wurde — nicht, was danach im Blatt steht.
  const ausflugTeam = raidTeam(g?.ausflug?.teamgroesse ?? g?.teamgroesse);
  const meinName = mitglieder.find((m) => m.ich)?.name;
  const meineFigur = mitglieder.find((m) => m.ich)?.figur;
  useEffect(() => {
    if (ausflugNr == null || !ausflugZiel || !gruppenId) return;
    const schluessel = `${ausflugZiel}-ausflug:${gruppenId}:${ausflugNr}`;
    try {
      if (sessionStorage.getItem(schluessel)) return;
      sessionStorage.setItem(schluessel, '1');
    } catch { /* ohne Speicher trotzdem los */ }
    // Den App-Bündeln fehlt der Raid absichtlich (web-uebernehmen.mjs, web-einbauen.sh), die App lüde dort nur
    // sich selbst neu. Der PC-Client lädt die Webseite und gilt nicht als `inApp`: Er geht mit.
    if (inApp && ausflugZiel === 'raid') {
      // Wer gerade im Shop, beim Clan oder in den Aufgaben ist, sähe die Zeile auf dem Start nie, und sie kommt nur einmal.
      melde(t('sg.meldung.raidNichtInApp'), undefined, { dauer: 6000, ueberall: true });
      return;
    }
    window.location.assign(ausflugZiel === 'raid'
      ? raidAdresse(gruppenId, meinName, meineFigur, ausflugTeam)
      : schuhkartonAdresse(gruppenId, ausflugNr, ichFuehre));
    // Teamgröße und Führung zählen nur beim Aufbruch, deshalb nicht in den Abhängigkeiten
  }, [ausflugZiel, ausflugNr, gruppenId, meinName, meineFigur, melde]);
  // Einladen geht immer bis zur vollen Gruppe, auch wenn das gewählte Spiel
  // weniger Plätze hat (Robin, 05.12.2026: „müsste trotzdem einladen können,
  // nur dann das Spiel ändern müssen“) — `passt.art === 'zuviel'` öffnet vor
  // dem Start die Auswahl. Wie der Server (`gruppenGrenze`): Arena vier.
  const einladbar = g?.arena || gewaehlt.kategorie === 'arena' ? 4 : GRUPPE_MAX;
  const passt = passtZu(istFillerVier(sichtModus) ? { ...gewaehlt, min: FILLER_VIER.sitze, max: FILLER_VIER.sitze } : gewaehlt, mitglieder.length);
  const alleBereit = mitglieder.every((m) => m.bereit);
  const bereitZahl = mitglieder.filter((m) => m.bereit).length;
  // Auf wen die Gruppe noch wartet; gestartet wird erst, wenn alle zugesagt haben.
  const nichtBereit = mitglieder.filter((m) => !m.ich && !m.bereit);
  const wartetAuf = nichtBereit.length === 0 ? null : nichtBereit.length === 1 ? nichtBereit[0]!.name : tn('sg.spieler', nichtBereit.length);
  const auffuellenRoh: Auffuellen = g?.modus.auffuellen ?? auffuellenWahl ?? 'online';
  // „Nur wir“ geht erst zu zweit — allein gäbe es keinen Tisch. Dann wie gewohnt online.
  const auffuellen: Auffuellen = auffuellenRoh === 'keine' && mitglieder.length < 2 ? 'online' : auffuellenRoh;

  // Der Server startet nur, was jedes Gerät in der Gruppe spielen kann (Poker nicht, sobald jemand in der App sitzt).
  const nichtUeberall = (e: unknown): boolean => !allein && e instanceof ApiError && e.messageKey === 'error.gameNotPlayable';

  /** Wer führt: Modus an den Server, ein Tisch für alle, und selbst gleich hin. */
  const starteGruppe = async (spiel: string, art: string | null, auffuellen: Auffuellen = 'online', countdown = true): Promise<void> => {
    if (beschaeftigt) return;
    setBeschaeftigt(true);
    try {
      let config: unknown = sichtModus.spiel === spiel && sichtModus.art === (art ?? undefined) ? sichtModus.config : undefined;
      const einzel = spiel === 'partykiste' && art ? einzelVon(art) : null;
      if (einzel) {
        config = { ...(await api.defaults(spiel)).config as object, modus: 'turnier', minispiele: [einzel] };
      } else if (art && !config) {
        const liste = await spielartenApi.liste(spiel);
        const gewaehlt = liste.spielarten.find(x => x.id === art);
        if (!gewaehlt) throw new Error('Unbekannte Spielart');
        config = gewaehlt.config;
      }
      // Wahl und Start in einem Aufruf: Kein früheres Modus-Update kann dazwischenfunken.
      // Mit der Gruppe zuerst online suchen (Robin: „mit mehreren soll er online zuerst vorschlagen“).
      if (gewaehlt.kategorie === 'arena' && g?.arena !== spiel) await gruppeApi.arena(spiel, auffuellen === 'keine' ? 'bots' : auffuellen);
      const sitze = sichtModus.spiel === spiel ? sichtModus.sitze : undefined;
      const runden = sichtModus.spiel === spiel ? sichtModus.runden : undefined;
      // Seit der Wahl kann die Gruppe gewachsen oder das Auffüllen gewechselt sein („Sofort mit Bots“).
      config = begrenzeStartKarten(spiel, config, auffuellen, mitglieder.length, sitze);
      const sicht = await gruppeApi.start(gewaehlt.kategorie === 'arena' ? undefined : spiel, art, config, auffuellen, countdown, sitze, runden);
      if (echt.abruf) echt.setze({ ...echt.abruf, gruppe: sicht });
      else echt.neu();
      if (sicht.tisch && !sicht.suche && sicht.countdownRest == null) zumTisch(sicht.tisch, sicht.ich);
    } catch (e) {
      melde(t(nichtUeberall(e) ? 'sg.vorschlag.hindernis.spielGesperrt' : 'sg.meldung.tischArt'));
    } finally {
      setBeschaeftigt(false);
    }
  };

  /*
   * „Jetzt spielen" hinter einem Türchen (Tom, 10.12.2026): derselbe Weg wie
   * der große „Spielen"-Knopf — Modus setzen, über die Gruppe starten, also in
   * die normale Suche mit Auffüllen. Bis dahin ging es über `onPick` in die
   * alte Kartenlobby des Spiels: ein anderer Tisch, keine Suche, und für die
   * Gruppe gar nichts. Die Spielart ist die zuletzt gespielte, sonst die erste,
   * wie im Blatt „Modus wählen".
   */
  kalenderStart.current = (spiel: string): void => {
    const option = katalog.find((k) => k.spiel === spiel);
    // Ohne Gruppe vom Server oder mit eigenem Einstieg bleibt der alte Weg.
    // Wer in der Gruppe nicht führt, macht daraus einen Vorschlag, auch für Spiele mit eigener Seite.
    const vorschlagen = istEcht && !allein && !ichFuehre;
    if (vorschlagen && alterServer) return melde(t('error.nichtFuehrend'));
    if (!istEcht || !option || (option.ziel && !(vorschlagen && (gruppenziel(spiel) || option.kategorie === 'arena')))) return onPick(spiel);
    // Wie am großen Knopf: Der alte Server zöge sonst auch die mit, die noch nicht zugesagt haben.
    if (alterServer && !allein && wartetAuf) return melde(t(g?.suche ? 'error.sucheLaeuft' : 'error.nichtAlleBereit'));
    if (beschaeftigt) return;
    setBeschaeftigt(true);
    void (async () => {
      try {
        // Spiele mit eigener Seite kennen keine Spielarten beim Server.
        const arten = option.ziel && option.kategorie !== 'arena' ? [] : await waehlbareArten(spiel);
        const gemerkt = zuletzt(gedaechtnis, spiel, undefined, arten.map((a) => a.id));
        const art = arten.find((a) => a.id === gemerkt?.art) ?? arten[0];
        const wahl: StartWahl = gemerkt && gemerkt.art === art?.id ? gemerkt : { spiel, art: art?.id };
        try { localStorage.setItem(wahlSchluessel, JSON.stringify(wahl)); } catch { /* Sitzung bleibt spielbar. */ }
        setModus(wahl);
        const config = begrenzeStartKarten(spiel, wahl.config ?? art?.config, auffuellen, mitglieder.length, wahl.sitze);
        if (vorschlagen) {
          uebernimm(await gruppeApi.vorschlag({ spiel, art: art?.id ?? null, config, auffuellen, sitze: wahl.sitze, runden: wahl.runden }));
          melde(t('sg.meldung.vorgeschlagen'));
          return;
        }
        const sicht = await gruppeApi.start(spiel, art?.id ?? null, config, auffuellen, true, wahl.sitze, wahl.runden);
        if (echt.abruf) echt.setze({ ...echt.abruf, gruppe: sicht });
        else echt.neu();
        if (sicht.tisch && !sicht.suche && sicht.countdownRest == null) zumTisch(sicht.tisch, sicht.ich);
      } catch (e) {
        if (nichtUeberall(e)) melde(t('sg.vorschlag.hindernis.spielGesperrt'));
        else melde(e instanceof ApiError ? t(e.problems?.[0]?.messageKey ?? e.messageKey) : t('sg.meldung.tischVerbindung'));
      } finally {
        setBeschaeftigt(false);
      }
    })();
  };

  /*
   * Vorwahl aus dem Cup-Reiter: das Spiel mit der ersten Spielart des Moduls
   * und Online-Suche, also dort, wo die meisten warten. Anders als beim
   * Türchen zählen gemerkte Hausregeln hier nicht — mit ihnen sucht man lange.
   * Der Regelsatz bleibt offen; beim Start holt ihn `starteGruppe` vom Server.
   */
  useEffect(() => {
    if (!vorwahl || !listeDa || echt.art === 'pruefe' || beschaeftigt) return;
    onVorwahlDa?.();
    const option = katalog.find((k) => k.spiel === vorwahl);
    if (!option || option.ziel) return onPick(vorwahl);
    setBeschaeftigt(true);
    void (async () => {
      try {
        const art = (await waehlbareArten(vorwahl))[0]?.id;
        // Mitglieder wählen nicht für die Gruppe, sie schlagen es vor.
        if (istEcht && !allein && !ichFuehre) {
          uebernimm(await gruppeApi.vorschlag({ spiel: vorwahl, art: art ?? null, auffuellen: 'online' }));
          melde(t('sg.meldung.vorgeschlagen'));
          return;
        }
        if (istEcht) {
          const stand = await gruppeApi.modus(vorwahl, art ?? null, undefined, 'online');
          if (echt.abruf) echt.setze({ ...echt.abruf, gruppe: stand });
          else echt.neu();
        }
        const wahl: StartWahl = { spiel: vorwahl, art };
        try { localStorage.setItem(wahlSchluessel, JSON.stringify(wahl)); } catch { /* Sitzung bleibt spielbar. */ }
        setModus(wahl);
        setAuffuellenWahl('online');
      } catch (e) {
        melde(e instanceof ApiError ? t(e.problems?.[0]?.messageKey ?? e.messageKey) : t('sg.meldung.wahlNichtGespeichert'));
      } finally {
        setBeschaeftigt(false);
      }
    })();
    // Nur eine neue Vorwahl oder das Ende des Ladens löst aus; Gruppe und Katalog kommen im Takt neu.
  }, [vorwahl, listeDa, echt.art, beschaeftigt]);

  /** Eine Antwort des Servers gleich zeigen, statt auf den nächsten Takt zu warten. */
  const uebernimm = (stand: NonNullable<typeof g>): void => {
    if (echt.abruf) echt.setze({ ...echt.abruf, gruppe: stand });
    else echt.neu();
  };
  const fehlerText = (e: unknown, sonst: string): string => (e instanceof ApiError ? t(e.problems?.[0]?.messageKey ?? e.messageKey) : sonst);

  /** Zusagen oder zurücknehmen. Die Führung sagt beim Zusagen mit dem Start-Aufruf zu (unten), alle anderen hierüber. */
  const setzeBereit = (an: boolean): void => {
    // Solange die Antwort aussteht, zählt ein zweiter Tipp nicht: Er schickte dasselbe noch einmal. Der Knopf ist dann
    // grau, aber nicht `disabled`: Sonst verlöre er den Fokus, und das nächste Enter (zurücknehmen, Countdown
    // anhalten) ginge ins Leere.
    if (beschaeftigt || bereitWartet) return;
    if (an) {
      klang('schalter');
      fuehlen('bereit');
    }
    if (!istEcht) {
      setGruppe((alt) => alt.map((m) => (m.ich ? { ...m, bereit: an } : m)));
      return;
    }
    setBereitWartet(true);
    // Schon beim Abschicken: Geht nur die Antwort verloren, zeigt die nächste Abfrage die Zusage trotzdem als unsere.
    if (an) setAngenommenFuer(wahl);
    void gruppeApi
      .bereit(an)
      .then((stand) => {
        setAngenommenFuer(an ? zusageFuer(stand) : null);
        uebernimm(stand);
      })
      .catch((e) => {
        if (an && e instanceof ApiError) setAngenommenFuer(null);
        // Ging nur die Antwort verloren, hat die Abfrage den neuen Stand vielleicht schon gebracht. „Bitte versuch es
        // noch einmal“ wäre dann falsch: Der nächste Tipp nähme die Zusage wieder zurück.
        if (an && serverEntscheidet && e instanceof ApiError && e.messageKey === 'error.gameNotPlayable') melde(t('sg.meldung.fehltHier'));
        else if (e instanceof ApiError || bereitJetzt.current !== an) melde(fehlerText(e, t('sg.meldung.verbindung')));
        echt.neu();
      })
      .finally(() => setBereitWartet(false));
  };

  const spielen = (): void => {
    // Ab zwei Leuten ist der große Knopf für alle „Bereit?“; wer schon zugesagt hat, nimmt zurück.
    if (!allein && (ichBereit || !ichFuehre)) {
      if (kartonFehlt && !ichBereit) {
        if (tuerTipp) return;
        setTuerTipp(true);
        // Nicht von selbst zusagen: `bereit` nennt kein Spiel, und die Führung kann inzwischen etwas anderes gewählt haben.
        void frageTuer().then(() => {
          setTuerTipp(false);
          if (kartonWahlJetzt.current && !imUmfang('schuhkarton')) melde(t('sg.meldung.fehltHier'), undefined, { dauer: 6000 });
        });
        return;
      }
      // Für ein Spiel, das es hier nicht gibt, sagt niemand zu: Der Start setzte einen an einen Tisch, den man nicht sieht.
      // Zurücknehmen geht, hilft am alten Server aber nicht: Der startet auch ohne Zusagen. Darum steht der Ausweg immer da.
      if (gesperrtHier) melde(t(raidFehlt ? 'sg.meldung.raidFehltGruppe' : 'sg.meldung.fehltHier'), undefined, { dauer: 6000 });
      if (ichBereit || !gesperrtHier) setzeBereit(!ichBereit);
      return;
    }
    if (passt.art === 'zuviel') {
      melde(tn('sg.meldung.zuViele', gewaehlt.max, { spiel: gewaehlt.name }));
      setBlatt('modus');
      return;
    }
    // Der alte Server startet auf Zuruf der Führung sofort und fragt nicht, ob die anderen so weit sind.
    if (alterServer && !allein && wartetAuf) {
      melde(t('error.nichtAlleBereit'));
      return;
    }
    // Spiel mit eigener Seite und Gruppe: der Server schickt alle Mitglieder hin (Sicht `ausflug`), siehe Effekt oben.
    const ziel = gruppenziel(gewaehlt.spiel);
    if (!allein) {
      klang('schalter');
      fuehlen('bereit');
      if (!istEcht) {
        setGruppe((alt) => alt.map((m) => (m.ich ? { ...m, bereit: true } : m)));
        return;
      }
    }
    if (istEcht && g && ziel && !allein) {
      setBeschaeftigt(true);
      void gruppeApi.ziel(ziel, true, zielTeam(ziel, sichtModus.art), true)
        .then((stand) => { if (echt.abruf) echt.setze({ ...echt.abruf, gruppe: stand }); })
        .catch((e) => melde(e instanceof ApiError ? t(e.problems?.[0]?.messageKey ?? e.messageKey) : tf('sg.meldung.zielStart', { spiel: gewaehlt.name })))
        .finally(() => setBeschaeftigt(false));
      return;
    }
    // Spielen heißt starten — Spiel, Spielart/Kurs und freie Plätze stehen schon im Modus.
    // Auch allein über die Gruppe: Sie baut den Tisch mit Bots oder reiht online ein.
    if (istEcht && !reise && (!gewaehlt.ziel || gewaehlt.kategorie === 'arena')) {
      void starteGruppe(sichtModus.spiel, sichtModus.art ?? null, auffuellen);
      return;
    }
    // Die App zeigt den Knopf schon, bevor der Server geantwortet hat. Der Countdown endete dann ohne Tisch, denn den gibt
    // es nur vom Server. Von selbst startet danach nichts: Mit der Antwort kommen Spielart, Bots oder eine laufende Partie,
    // die beim Tippen noch niemand sah. Die Golf-Reise braucht die Gruppe nicht und darf warten.
    if (inApp && !istEcht && !gewaehlt.ziel && !(reise && echt.art === 'pruefe')) {
      melde(t(echt.art === 'pruefe' ? 'sg.meldung.verbindet' : 'sg.meldung.verbindung'));
      return;
    }
    setJetzt(Date.now());
    setLokalBis(Date.now() + 5000);
  };

  const [lokalBis, setLokalBis] = useState<number | null>(null);
  const [serverBis, setServerBis] = useState<number | null>(null);
  const [jetzt, setJetzt] = useState(Date.now);
  useEffect(() => {
    setServerBis(g?.countdownRest == null ? null : Date.now() + g.countdownRest);
    setJetzt(Date.now());
  }, [g]);
  useEffect(() => {
    if (g?.startFehler) melde(g.startFehler);
  }, [g?.startFehler, melde]);
  // Ohne Server läuft der Countdown hier an, sobald alle Beispiel-Freunde und man selbst zugesagt haben.
  useEffect(() => {
    if (istEcht || allein) return;
    setLokalBis(alleBereit ? Date.now() + 5000 : null);
    setJetzt(Date.now());
  }, [istEcht, allein, alleBereit]);
  const bis = lokalBis ?? serverBis;
  useEffect(() => {
    if (bis == null) return;
    const uhr = window.setInterval(() => setJetzt(Date.now()), 100);
    return () => window.clearInterval(uhr);
  }, [bis]);
  const sekunden = bis == null ? null : Math.max(0, Math.min(5, Math.ceil((bis - jetzt) / 1000)));
  const laeuftCountdown = sekunden != null;
  // Am alten Server hält nur die Führung den Countdown an; die anderen kommen mit „Verlassen“ heraus.
  const nurZusehen = alterServer && !allein && !ichFuehre && sekunden != null;
  /*
   * Wer neu zugesagt hat, hüpft kurz; stehen alle, klingt es. Am Text der
   * Zusagen, nicht an der Liste — die kommt mit jedem Takt neu (CLAUDE.md).
   */
  const zugesagt = allein ? '' : mitglieder.filter((m) => m.bereit).map((m) => m.id).join(' ');
  const zugesagtVorher = useRef<string | null>(null);
  useEffect(() => {
    const vorher = zugesagtVorher.current;
    zugesagtVorher.current = zugesagt;
    if (vorher === null) return;
    const ruhig = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    for (const id of zugesagt.split(' ')) {
      if (!id || vorher.split(' ').includes(id)) continue;
      if (!ruhig) spiele(id, 'jubeln');
      const wer = mitglieder.find((m) => m.id === id);
      // Sind alle bereit, sagt das schon das Band über der Bühne.
      if (wer && !wer.ich && !mitglieder.every((m) => m.bereit)) melde(t('sg.blase.bereit'), { wer: id, art: 'bereit', name: wer.name });
    }
  }, [zugesagt, spiele, melde]);

  // Wer in der echten Gruppe dazukommt oder geht. Am Text der Kennungen, nicht an der Liste (die kommt mit jedem Takt neu).
  const dabei = istEcht && g ? `${g.id} ${g.mitglieder.map((m) => `${m.id}:${encodeURIComponent(m.name)}`).join(' ')}` : null;
  const dabeiVorher = useRef<string | null>(null);
  useEffect(() => {
    const vorher = dabeiVorher.current?.split(' ');
    dabeiVorher.current = dabei;
    const jetzt = dabei?.split(' ');
    // Eine andere Gruppe heißt: Man selbst ist gewechselt, nicht die anderen.
    if (!vorher || !jetzt || vorher[0] !== jetzt[0]) return;
    const kennung = (eintrag: string): string => eintrag.slice(0, eintrag.indexOf(':'));
    const name = (eintrag: string): string => decodeURIComponent(eintrag.slice(eintrag.indexOf(':') + 1));
    const [alt, neu] = [vorher.slice(1), jetzt.slice(1)];
    for (const e of neu) if (!alt.some((a) => kennung(a) === kennung(e))) melde(t('sg.blase.beigetreten'), { wer: kennung(e), art: 'beigetreten', name: name(e) });
    for (const e of alt) if (!neu.some((n) => kennung(n) === kennung(e))) melde(tf('sg.meldung.gegangen', { name: name(e) }));
  }, [dabei, melde]);

  // Die nächste Blase, deren Pinguin noch da ist.
  const blase = meldungen.find((m) => m.bei && mitglieder.some((x) => x.id === m.bei!.wer));
  useEffect(() => {
    if (blase) spaeter(3200, () => weg(blase.nr));
  }, [blase?.nr, spaeter, weg]);
  useEffect(() => {
    if (laeuftCountdown && !allein) klang('dran');
  }, [laeuftCountdown]);

  // Wechselt die Wahl, sagt eine Zeile, wer was gewählt hat — die Zusagen sind dann weg.
  const gruppenWahl = g && !allein ? `${g.id} ${g.ziel ?? g.arena ?? g.modus.spiel}` : null;
  const wahlVorher = useRef<string | null>(null);
  useEffect(() => {
    const vorher = wahlVorher.current;
    wahlVorher.current = gruppenWahl;
    if (!vorher || !gruppenWahl || ichFuehre) return;
    const [gruppeVorher] = vorher.split(' ');
    if (gruppeVorher !== g?.id || vorher === gruppenWahl) return;
    const sage = (fehlt: boolean): void => melde(fehlt ? t('sg.blase.fehltHier') : tf('sg.blase.gewaehlt', { spiel: wahlName }), { wer: fuehrend, art: 'hinweis', name: fuehrerName });
    // Dass die Tür zu ist, kann veraltet sein: erst die Antwort abwarten, sonst widerspräche die Blase gleich dem Knopf.
    if (kartonFehlt) void frageTuer().then(() => { if (kartonWahlJetzt.current) sage(!imUmfang('schuhkarton')); });
    else sage(fehltHier);
  }, [gruppenWahl]);
  useEffect(() => {
    if (g?.vorschlagAbgelehnt) melde(t('sg.blase.abgelehnt'), { wer: fuehrend, art: 'hinweis', name: fuehrerName });
  }, [g?.vorschlagAbgelehnt]);
  // Die Suche zählt hoch statt herunter: Wie lange sie dauert, weiß niemand genau (Robin, 06.12.2026:
  // geschätzt statt heruntergezählt). Am booleschen Schlüssel, nicht am Suchobjekt — das kommt mit
  // jedem Serverfunk neu und setzte die Uhr sonst immer wieder auf null.
  const sucht = istEcht && !!g?.suche;
  const [sucheSeit, setSucheSeit] = useState<number | null>(null);
  useEffect(() => {
    if (!sucht) {
      setSucheSeit(null);
      return;
    }
    setSucheSeit(Date.now());
    setJetzt(Date.now());
    const uhr = window.setInterval(() => setJetzt(Date.now()), 1000);
    return () => window.clearInterval(uhr);
  }, [sucht]);
  const suchDauer = sucht && sucheSeit != null ? Math.max(0, Math.floor((jetzt - sucheSeit) / 1000)) : 0;
  /*
   * Kartrennen: Ab „Bereit“, Countdown oder Suche lädt das Gerät die Strecke
   * vor (Robin, 08.12.2026: „praktisch schon fertig geladen auf die Map
   * joinen“), damit niemand mit schwachem Netz am Tisch alle warten lässt.
   * Die Strecke: aus dem Suchfenster, sobald es eins gibt (dort ist auch
   * „Zufall“ schon entschieden), sonst aus dem Gruppenmodus. Steht sie noch
   * nicht fest, wenigstens Kart, Fahrer und Items. Am Wert, nicht am Objekt:
   * Die Sicht kommt jede Sekunde neu (CLAUDE.md).
   */
  const kartLaden = sichtModus.spiel === 'kart' && (ichBereit || sekunden != null || sucht);
  const kartStrecke = kartLaden
    ? (streckeAus(g?.suche?.config) ?? streckeAus('config' in sichtModus ? sichtModus.config : undefined, sichtModus.art ?? null))
    : null;
  useEffect(() => {
    if (kartLaden) kartVorladenAnstossen(kartStrecke);
  }, [kartLaden, kartStrecke]);
  useEffect(() => {
    if (!lokalBis) return;
    if ((allein && !ichFuehre) || passt.art === 'zuviel') { setLokalBis(null); return; }
    if (jetzt < lokalBis) return;
    setLokalBis(null);
    if (reise && istEcht && onResume && sichtModus.config) {
      setBeschaeftigt(true);
      void api.createTable({gameId:'golf', seats:4, rounds:6, visibility:'on_request', fillWithBots:true, botLevel:'experte', config:sichtModus.config})
        .then(tisch => onResume('golf', tisch.id))
        .catch(() => melde(t('sg.meldung.golfStart')))
        .finally(() => setBeschaeftigt(false));
    } else if (!gewaehlt.ziel) melde(t('sg.meldung.serverFehlt'));
    else if (gewaehlt.spiel === 'raid' && g) window.location.assign(raidAdresse(g.id, mitglieder.find((m) => m.ich)?.name, mitglieder.find((m) => m.ich)?.figur, raidTeam(sichtModus.art)));
    else if (gewaehlt.spiel === 'raid') window.location.assign(`${gewaehlt.ziel}?modus=${raidTeam(sichtModus.art)}`);
    else if (gewaehlt.ziel !== 'solo') window.location.assign(gewaehlt.ziel);
    else if (gewaehlt.spiel === 'mehrkampf') {
      setBeschaeftigt(true);
      void Promise.resolve(onBock?.())
        .catch(() => melde(t('sg.meldung.mehrkampfStart')))
        .finally(() => setBeschaeftigt(false));
    }
    else onSolo?.(gewaehlt.spiel, sichtModus);
  }, [lokalBis, jetzt, ichFuehre, passt.art, gewaehlt.spiel, gewaehlt.ziel, sichtModus, melde, onSolo, onBock, reise, istEcht, onResume]);
  const abbrechen = async () => {
    // Zurücknehmen hält den Countdown an — das darf jede und jeder.
    if (!allein && (!ichFuehre || !istEcht)) { setzeBereit(false); return; }
    if (lokalBis) { setLokalBis(null); return; }
    try {
      const stand = await gruppeApi.countdownAbbrechen();
      if (echt.abruf) echt.setze({ ...echt.abruf, gruppe: stand });
    } catch (e) {
      // Beide heißen hier nur, dass kein Countdown mehr läuft: Jemand hat zurückgenommen (`startLaeuft`), oder die
      // Gruppe ist weg, weil der letzte Mitspieler gegangen ist (`nichtFuehrend`). Ihre Sätze wären falsch.
      if (!(e instanceof ApiError && ['startLaeuft', 'nichtFuehrend'].includes(e.code))) melde(fehlerText(e, t('sg.meldung.verbindung')));
      echt.neu();
    }
  };

  const nimmEinladungAn = (): void => {
    if (!einladung) return;
    const tom = BEISPIEL_FREUNDE.find((f) => f.id === 'tom')!;
    setGruppe([
      {
        id: einladung.id,
        name: einladung.name,
        figur: einladung.figur,
        ich: false,
        bereit: true,
      },
      ich,
      {
        id: tom.id,
        name: tom.name,
        figur: tom.figur,
        ich: false,
        bereit: true,
      },
    ]);
    setFuehrt(einladung.id);
    setModus({ spiel: 'golf', art: 'piratenbucht' });
    melde(tf('sg.meldung.inGruppeVon', { name: einladung.name }));
    spiele(einladung.id, 'jubeln');
    setEinladung(null);
  };

  const verlasse = (): void => {
    if (istEcht) {
      void gruppeApi
        .verlassen()
        .then(() => {
          setEingeladen(new Set());
          echt.neu();
          melde(t('sg.meldung.verlassen'));
        })
        // Wer noch drin ist, muss es wissen: Der nächste Start zöge ihn sonst ungefragt an den Tisch.
        .catch((e: unknown) => melde(fehlerText(e, t('sg.meldung.verbindung'))));
      return;
    }
    setGruppe([ich]);
    setFuehrt('ich');
    setEmotes({});
    setEingeladen(new Set());
    melde(t('sg.meldung.wiederAllein'));
  };

  const { aufgaben } = me.bereit;
  const truhen = bereiteTruhen(me.bereit);

  /** Link (oder nur den Code) der Gruppe teilen — vom Einladen-Blatt und vom Banner der Freundesseite. */
  const teilen = async (nurCode: boolean): Promise<void> => {
    if (!ohneBeispiele) {
      melde(nurCode ? t('sg.meldung.codeKopiert') : t('sg.meldung.linkKopiert'));
      return;
    }
    let c = g?.code;
    // Den muss man abschreiben, darum steht er länger.
    const zeigeCode = (bekannt: string): void =>
      melde(nurCode ? tf('sg.meldung.deinCode', { code: bekannt }) : tf('sg.meldung.deinLink', { link: linkFuer(bekannt) }), undefined, { dauer: 12_000 });
    try {
      c ??= (await gruppeApi.code()).code;
      setCode(c);
      echt.neu();
      const text = nurCode ? c : linkFuer(c);
      if (!nurCode && navigator.share) {
        await navigator.share({ title: 'BroweGGames', text: t('sg.teilen.text'), url: text });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        melde(nurCode ? tf('sg.meldung.codeKopiertMit', { code: c }) : t('sg.meldung.linkKopiert'));
      } else {
        // Weder Teilen noch Zwischenablage (alte Browser): dann wenigstens zeigen, statt „kopiert“ zu behaupten (codex).
        zeigeCode(c);
      }
    } catch (e) {
      // Den Teilen-Dialog zu schließen ist kein Fehler. Alles andere (Browser lehnt ab, Server weg) schon.
      if ((e as { name?: string } | null)?.name === 'AbortError') return;
      if (c) zeigeCode(c);
      else melde(fehlerText(e, t('sg.meldung.verbindung')));
    }
  };

  // Die Mitspielersuche läuft im Spielen-Knopf unten statt in einem Balken oben auf der Bühne
  // (Robin, 07.12.2026): Wer gerade „Spielen“ gedrückt hat, schaut genau dorthin, und der Knopf
  // stand während der Suche sonst nur ausgegraut mit „Los!“ herum.
  const sucheAbbrechen = (): void =>
    void gruppeApi
      .sucheAbbrechen()
      .then(() => echt.neu())
      .catch((e: unknown) => {
        melde(fehlerText(e, t('sg.meldung.verbindung')));
        // Vielleicht steht der Tisch schon oder die Suche ist doch zu Ende: den echten Stand holen.
        echt.neu();
      });
  const mitBotsStarten = (): void => {
    if (!g) return;
    void starteGruppe(g.arena ?? g.modus.spiel, g.arena ? null : g.modus.art, 'bots', false);
  };

  const vorschlagsbild = (spiel: string): Vorschlagsbild => {
    const eintrag = katalog.find((k) => k.spiel === spiel);
    return { name: eintrag?.name ?? spielName(spiel) ?? t('sg.wahl.ohneName'), bild: eintrag?.bild ?? modusBild(spiel) };
  };
  const offenerVorschlag = mitglieder.find((m) => m.id === vorschlagVon && m.vorschlag);
  // Alles, was sich hier über die Startseite legt. Ein neues Fenster gehört mit hinein, sonst springt
  // die Frage „Zurück an den Tisch?“ darunter auf und nimmt ihm Eingabetaste und Escape weg.
  const ebeneOffen =
    blatt !== null || !!offenerVorschlag || (!!kalender && kalenderOffen) || (zeigeTagestuer && !!heuteTuer) || kisteOffen;
  useMeldeEbene(ebeneOffen, onEbene);
  const beantworte = (antwort: Promise<NonNullable<typeof g>>): void => {
    setVorschlagVon(null);
    void antwort.then(uebernimm).catch((e) => melde(fehlerText(e, t('sg.meldung.wahlNichtGespeichert'))));
  };
  const buehne = (
    <Buehne
      suchBalken={null}
      kapazitaet={kapazitaet}
      einladbar={einladbar}
      gruppe={mitglieder}
      fuehrt={fuehrend}
      emotes={emotes}
      onFertig={zurueckAufStand}
      onPlus={() => sekunden == null && setBlatt('einladen')}
      onIch={() => setBlatt('emote')}
      podest={regalAn}
      kulisse={kulisse}
      countdown={!allein && laeuftCountdown && alleBereit}
      spielbild={vorschlagsbild}
      meldung={blase}
      onBlase={setVorschlagVon}
    />
  );
  const kopfzeilen = meldungen.filter((m) => !m.bei);
  const ueberall = meldungen.some((m) => m.ueberall);
  const meldungenDarueber = !!blatt || (ueberall && (weggeschoben || verdeckt || ebeneOffen));
  return (
    <div className="sg" data-startseite="neu" data-regal={regalAn || undefined} data-kulisse={kulisse ?? undefined} data-form={(kulisse && form) || undefined}>
      <div className="sg-oben">
        {/* Aufgaben und Belohnungen öffnen dasselbe Blatt (Tom, 30.11.2026: „ist das
            Gleiche") — darum EIN Knopf mit beiden Zahlen. Liegt nur eine Truhe bereit,
            springt er gleich zu den Belohnungen. Der frei gewordene Platz gehört dem
            Adventskalender, solange der Server ihn meldet. */}
        <button
          type="button"
          className="sg-pille"
          onClick={aufgaben === 0 && truhen > 0 ? onBelohnungen : onHeute}
          aria-label={aufgaben + truhen > 0 ? tf('sg.aufgaben.ariaBereit', { n: aufgaben + truhen }) : t('sg.aufgaben.aria')}
        >
          <img src={zeichen(kulisse, 'aufgaben', '/hub/icon-aufgaben.webp')} alt="" />
          <span>{t('sg.aufgaben')}</span>
          {aufgaben + truhen > 0 && <b className="sg-zahl">{aufgaben + truhen}</b>}
        </button>
        {kalender && <KalenderKnopf sicht={kalender} onOeffne={() => setKalenderOffen(true)} />}
        <span className="sg-luft" />
        <button type="button" className="sg-rund" onClick={() => setBlatt('freunde')} aria-label={t('sg.freunde')}>
          <img src={zeichen(kulisse, 'freunde', '/hub/icon-freunde.webp')} alt="" />
          {freundeListe.some((f) => f.status !== 'offline') && <b className="sg-online">{freundeListe.filter((f) => f.status !== 'offline').length}</b>}
        </button>
        {!ohneBeispiele && (
          <button type="button" className="sg-probe" onClick={() => setBlatt('probe')}>
            {t('sg.probe')}
          </button>
        )}
      </div>

      {kalender && kalenderOffen && (
        <Adventskalender
          sicht={kalender}
          onZu={() => setKalenderOffen(false)}
          onSpielen={kalenderSpielen}
          onNeu={setKalender}
        />
      )}
      {zeigeTagestuer && heuteTuer && (
        <TagesTuer
          tuer={heuteTuer}
          onZu={() => setTagestuerWeg(true)}
          onSpielen={kalenderSpielen}
          onKalender={() => {
            setTagestuerWeg(true);
            setKalenderOffen(true);
          }}
        />
      )}

      {/* Mit Regal liegt EIN Bild unter Bühne und Regal (buehne-regal.webp, oben
          pixelgleich die alte Bühne, darunter das gemalte Brett). Zwei Bilder in
          zwei Kästen lägen bei jeder Bildschirmbreite anders übereinander, und
          die Kisten schwebten neben dem Brett statt darauf zu stehen. */}
      {regalAn ? (
        <div ref={regalbuehne} className="sg-regalbuehne" data-saison={(!kulisse && aktuelleSaison()) || undefined}>
          {/* Die Welt des gewählten Spiels (kulisse.ts). Ein eigenes Element statt `::before`: Es reicht hinter Spielen bis an die Reiter. */}
          {kulisse && <div key={kulisse} className="sg-kulisse" aria-hidden="true" style={{ backgroundImage: `url(${kulissenBild(kulisse, form ?? 'hoch')})` }} />}
          {kulisse && <Kulissenleben key={`${kulisse}-leben`} kulisse={kulisse} />}
          {buehne}
          <KistenRegal gems={me.gems} onGuthaben={() => onGuthaben?.()} onEbene={setKisteOffen} />
        </div>
      ) : (
        buehne
      )}

      {!allein && (
        <div className="sg-status">
          <span>
            {tf('sg.gruppe.stand', { n: mitglieder.length, max: kapazitaet })}
          </span>
          <span>·</span>
          <span aria-live="polite">{alleBereit ? t('sg.gruppe.alleBereit') : tf('sg.gruppe.bereitVon', { n: bereitZahl, max: mitglieder.length })}</span>
          <button type="button" onClick={verlasse}>
            {t('sg.gruppe.verlassen')}
          </button>
        </div>
      )}

      {/* Entwurf C (Robin, 29.11.2026): Der Modus steckt im Spielen-Knopf — rundes Spielbild links,
          daneben ein kleiner Holzknopf zum Wechseln. Kein eigener Kasten mit Doppelrahmen mehr. */}
      <div className="sg-unten">
        <div className="sg-knoepfe">
          {cupBoost > 1 && !ersatz && (
            <p className="sg-cupboost">
              {t('cup.lobby.boost')} <CupStern faktor={cupBoost} />
            </p>
          )}
          <button
            type="button"
            className="sg-spielen"
            data-pad-haupt
            onClick={sucht ? sucheAbbrechen : sekunden == null ? spielen : abbrechen}
            data-countdown={(!sucht && sekunden != null) || undefined}
            data-suche={sucht || undefined}
            disabled={beschaeftigt || (sucht ? !ichFuehre : !!g?.suche || sekunden === 0 || nurZusehen)}
            data-fuehrt={ichFuehre || undefined}
            data-bereit={(!allein && ichBereit && !sucht && sekunden == null) || undefined}
            data-wartet={bereitWartet || (tuerTipp && kartonFehlt && !ichBereit) || undefined}
            aria-disabled={bereitWartet || (tuerTipp && kartonFehlt && !ichBereit) || undefined}
            aria-label={sucht ? (ichFuehre ? t('sg.suche.abbrechen') : t('sg.suche.laeuft')) : sekunden != null ? t(nurZusehen ? 'sg.countdown.startet' : 'sg.countdown.abbrechen') : tf(allein ? 'sg.spielen.aria' : ichBereit ? 'sg.bereit.aria' : 'sg.bereit.meldenAria', { spiel: spielZeile })}
          >
            <span className="sg-medaillon" aria-hidden="true">
              <i style={ersatz ? undefined : { backgroundImage: `url(${kulissenMedaillon(kulisse, sichtModus.art) ?? gewaehlt.bild ?? modusBild(gewaehlt.spiel)})` }} />
              <img src={zeichen(kulisse, 'ring', '/start/gruppe/ring.webp')} alt="" />
            </span>
            {sucht ? (
              <span className="sg-spielen-text">
                <strong>
                  {t('sg.suche.wort')} <span className="sg-suchuhr" role="timer">{uhrzeit(suchDauer)}</span>
                </strong>
                <small>{gesperrtHier ? spielZeile : tf('sg.suche.schaetzung', { spiel: spielZeile })}</small>
                {ichFuehre && <em>{t('sg.suche.tippen')}</em>}
              </span>
            ) : (
            <span className="sg-spielen-text">
              <strong aria-live="polite">{sekunden != null ? (sekunden || t('sg.countdown.los')) : allein ? t('sg.spielen') : ichBereit ? <>{t('sg.bereit')}<Haken kennung="knopf" /></> : t('sg.bereit.frage')}</strong>
              <small>
                {sekunden != null ? (sekunden > 0 && !nurZusehen ? t('sg.suche.tippen') : spielZeile) : !allein && ichBereit && (!fehltHier || angenommen) ? (wartetAuf ? tf('sg.bereit.zuruecknehmenWarte', { name: wartetAuf }) : t('sg.bereit.zuruecknehmen')) : ichFuehre ? (reise ? tf('sg.golfReise.kurs', { kurs: spielartName('golf', sichtModus.art ?? 'burghof') }) : modusZeile(gewaehlt, istFillerVier(sichtModus) ? FILLER_VIER.knopf : einzigeArt ? undefined : sichtModus.art, !gewaehlt.ziel && mitglieder.length < kapazitaet || gewaehlt.kategorie === 'arena' ? auffuellen : null)) : spielZeile}
              </small>
              {/* „N Bots füllen auf“ steht nicht mehr da (Robin, 06.12.2026): Die erste Zeile sagt schon „mit Bots“. */}
              {sekunden == null && !ersatz && (passt.art === 'zuviel' || (passt.art === 'bots' && auffuellen === 'online')) && <em data-art={passt.art}>{passt.art === 'bots' ? t('sg.mitspielersuche') : passt.text}</em>}
            </span>
            )}
          </button>
          {/* Während der Suche wird aus dem Wechselknopf der Ausweg „mit Bots“ — Modus wechseln ginge
              dann ohnehin nicht. Der Knopf ist die bewusste Wahl, deshalb darf er „Bots“ heißen. */}
          {/* Mit Kistenregal (Robin, 07.12.2026): rechts neben Spielen ein Holzknopf mit
              „Spielmodus / wählen“ in zwei Zeilen statt des Pfeils. Der Modusname bleibt im
              Spielen-Knopf. Während der Suche wird er zum grünen Ausweg „Gegen Bots“. */}
          {regalAn ? (
            sucht && ichFuehre ? (
              <button type="button" className="sg-moduswahl" data-bots onClick={mitBotsStarten} disabled={beschaeftigt || fehltHier} aria-label={t('sg.gegenBots')}>
                <span>{t('sg.gegenBots.oben')}</span>
                <span>{t('sg.gegenBots.unten')}</span>
              </button>
            ) : (
              <button type="button" className="sg-moduswahl" disabled={(!ichFuehre && (!istEcht || alterServer)) || sekunden != null || beschaeftigt || !!g?.suche}
                onClick={() => {setWahlFehler(''); setBlatt('modus');}} aria-label={t('sg.modus.aendern')}>
                <span>{t('sg.modus.knopfOben')}</span>
                <span>{t('sg.modus.knopfUnten')}</span>
              </button>
            )
          ) : sucht && ichFuehre ? (
            <button type="button" className="sg-gold sg-botknopf" onClick={mitBotsStarten} disabled={beschaeftigt || fehltHier} aria-label={t('sg.gegenBots')}>
              <small>{t('sg.mitBots.oben')}</small>
              <strong>{t('sg.mitBots.unten')}</strong>
            </button>
          ) : (
          <button
            type="button"
            className="sg-rund sg-wechseln"
            disabled={(!ichFuehre && (!istEcht || alterServer)) || sekunden != null || beschaeftigt || !!g?.suche}
            onClick={() => {setWahlFehler(''); setBlatt('modus');}}
            aria-label={t('sg.modus.aendern')}
          >
            <Wechselpfeile />
          </button>
          )}
        </div>
      </div>

      {/* Immer da, damit Vorleser die neue Zeile bemerken. */}
      <div className="sg-meldungen" aria-live="polite" data-verdeckt={meldungenDarueber || undefined}>
        {kopfzeilen.map((m) => <Kopfmeldung key={m.nr} text={m.text} />)}
      </div>
      {/* Einladen- und Freundesseite decken die Lobby ab, für die Zeilen mit `ueberall` zählt auch jede andere
          Ebene. Darüber liegt nur ein Abbild: Zöge der Behälter selbst an `<body>` um, wäre er für Vorleser neu
          und die Zeile bliebe ungelesen. Ist ein anderer Reiter offen, ist der Behälter mit dem ganzen Start
          stumm; dann liest das Abbild selbst vor.
          Zeilen mit `ueberall` bekommen ein eigenes, höheres Abbild: Sie kommen nur einmal und müssen auch über
          Kistenöffnung, Kalendertür und Schwimmen liegen. Jedes hält den Platz der anderen Zeilen unsichtbar
          frei, sonst lägen beide aufeinander. */}
      {meldungenDarueber && [false, true].map((hoch) => kopfzeilen.some((m) => !!m.ueberall === hoch) && (
        <Ueberlage key={String(hoch)}>
          <div className="sg-meldungen" data-ueberall={hoch || undefined} {...(ueberall && weggeschoben ? { role: 'alert' } : { 'aria-hidden': true })}>
            {kopfzeilen.map((m) => <Kopfmeldung key={m.nr} text={m.text} platzhalter={!!m.ueberall !== hoch} />)}
          </div>
        </Ueberlage>
      ))}

      {echteEinladung && (
        <div className="sg-einladung" role="dialog" aria-label={t('sg.einladung')}>
          <img src={portraitVon(figurVonSkin(echteEinladung.von.skin))} alt="" />
          <div>
            <strong>{tf('sg.einladung.titel', { name: echteEinladung.von.name })}</strong>
            <small>
              {/* Ein Spiel, das es hier nicht gibt, steht nicht im Katalog. Seine Kennung sagt niemandem etwas. */}
              {einladungsSpiel ? tf('sg.einladung.unter', { n: echteEinladung.groesse, spiel: einladungsSpiel }) : tn('sg.freund.inGruppe', echteEinladung.groesse)}
            </small>
            <div className="sg-einladung-knoepfe">
              <button
                type="button"
                className="sg-gold"
                onClick={() =>
                  void gruppeApi
                    .annehmen(echteEinladung.id)
                    .then((a) => {
                      echt.setze(a);
                      melde(tf('sg.meldung.inGruppeVon', { name: echteEinladung.von.name }));
                    })
                    .catch((f: unknown) => melde(beitrittsFehler(f, t('sg.meldung.gruppeWeg'))))
                }
              >
                {t('sg.beitreten')}
              </button>
              <button type="button" className="sg-holz" onClick={() => void gruppeApi.ablehnen(echteEinladung.id).then(() => echt.neu())}>
                {t('sg.ablehnen')}
              </button>
            </div>
          </div>
        </div>
      )}
      {!echteEinladung && einladung && (
        <div className="sg-einladung" role="dialog" aria-label={t('sg.einladung')}>
          <img src={portraitVon(einladung.figur)} alt="" />
          <div>
            <strong>{tf('sg.einladung.titel', { name: einladung.name })}</strong>
            <small>{t('sg.einladung.probe')}</small>
            <div className="sg-einladung-knoepfe">
              <button type="button" className="sg-gold" onClick={nimmEinladungAn}>
                {t('sg.beitreten')}
              </button>
              <button type="button" className="sg-holz" onClick={() => setEinladung(null)}>
                {t('sg.ablehnen')}
              </button>
            </div>
          </div>
        </div>
      )}

      {blatt === 'modus' && (
        <ModusBlatt
          fehler={wahlFehler}
          katalog={katalog}
          gruppe={mitglieder.length}
          modus={sichtModus}
          gedaechtnis={gedaechtnis}
          auffuellen={auffuellen}
          vorschlagen={!ichFuehre}
          // Das Blatt geht zu, sonst läge es über dem Lernpfad.
          onLernen={onLernen && ((spiel) => { setBlatt(null); onLernen(spiel); })}
          onWahl={async (m, fuellen) => {
            if (beschaeftigt) return;
            setBeschaeftigt(true);
            try {
              const option = katalog.find(k => k.spiel === m.spiel);
              if (!ichFuehre) {
                const arena = option?.kategorie === 'arena';
                uebernimm(await gruppeApi.vorschlag({
                  spiel: m.spiel, art: m.spiel === 'raid' ? null : m.art ?? null, config: m.config,
                  auffuellen: arena && fuellen === 'keine' ? 'bots' : fuellen, sitze: m.sitze, runden: m.runden,
                  ...(m.spiel === 'raid' ? { teamgroesse: raidTeam(m.art) } : {}),
                }));
                setGedaechtnis(merkeRegeln(me.id, m));
                setBlatt(null);
                return;
              }
              // Spiel mit eigener Seite als Gruppenwahl beim Server merken (sieht dann jeder in der Gruppe); eine andere Wahl hebt sie auf.
              const ziel = gruppenziel(m.spiel);
              if (istEcht && ziel) {
                const stand = await gruppeApi.ziel(ziel, false, zielTeam(ziel, m.art));
                if (echt.abruf) echt.setze({...echt.abruf, gruppe: stand});
              } else if (istEcht && g?.ziel && option?.ziel && option.kategorie !== 'arena') {
                const stand = await gruppeApi.ziel(null);
                if (echt.abruf) echt.setze({...echt.abruf, gruppe: stand});
              }
              if (istEcht && (!option?.ziel || option.kategorie === 'arena')) {
                const stand = option?.kategorie === 'arena' ? await gruppeApi.arena(m.spiel, fuellen === 'keine' ? 'bots' : fuellen) : await gruppeApi.modus(m.spiel, m.art ?? null, m.config, fuellen, m.sitze, m.runden);
                if (echt.abruf) echt.setze({...echt.abruf, gruppe: stand});
              }
              try { localStorage.setItem(wahlSchluessel, JSON.stringify(m)); } catch { /* Sitzung bleibt spielbar. */ }
              setGedaechtnis(merkeRegeln(me.id, m));
              setModus(m);
              setAuffuellenWahl(fuellen);
              merkeAuffuellen(fuellen);
              setBlatt(null);
            } catch (e) {
              setWahlFehler(e instanceof ApiError ? t(e.problems?.[0]?.messageKey ?? e.messageKey) : t('sg.meldung.wahlNichtGespeichert'));
            } finally { setBeschaeftigt(false); }
          }}
          onZu={() => setBlatt(null)}
        />
      )}
      {offenerVorschlag?.vorschlag && (
        <Ueberlage>
          <VorschlagFenster
            von={offenerVorschlag.name}
            vorschlag={offenerVorschlag.vorschlag}
            spiel={vorschlagsbild(offenerVorschlag.vorschlag.spiel)}
            ichFuehre={ichFuehre}
            meiner={offenerVorschlag.ich}
            onUebernehmen={() => beantworte(gruppeApi.vorschlagUebernehmen(offenerVorschlag.id, offenerVorschlag.vorschlag!.nr).then((stand) => {
              // Ging es nicht, bleibt das Fenster offen und sagt warum.
              if (stand.mitglieder.find((m) => m.id === offenerVorschlag.id)?.vorschlag?.hindernis) setVorschlagVon(offenerVorschlag.id);
              return stand;
            }))}
            onAblehnen={() => beantworte(gruppeApi.vorschlagAblehnen(offenerVorschlag.id, offenerVorschlag.vorschlag!.nr))}
            onZurueck={() => beantworte(gruppeApi.vorschlagZuruecknehmen())}
            onZu={() => setVorschlagVon(null)}
          />
        </Ueberlage>
      )}
      {blatt === 'einladen' && (
        <EinladenBlatt
          freunde={freundeListe.filter((f) => !mitglieder.some((m) => m.id === f.id))}
          clan={clan ? { name: clan.name, mitglieder: clan.mitglieder.filter((f) => !mitglieder.some((m) => m.id === f.id)) } : null}
          eingeladen={eingeladen}
          voll={mitglieder.length >= einladbar}
          inGruppe={mitglieder.length > 1}
          onLaden={lade}
          code={ohneBeispiele ? (g?.code ?? code) : 'K7P2Q'}
          onCode={async (eingabe) => {
            if (!ohneBeispiele) {
              melde(t('sg.meldung.probeKeineCodes'));
              return;
            }
            try {
              echt.setze(await gruppeApi.beitreten(eingabe));
              setBlatt(null);
              melde(t('sg.meldung.inDerGruppe'));
            } catch (fehler) {
              const unbekannt = fehler instanceof ApiError && fehler.code === 'codeUnbekannt';
              melde(beitrittsFehler(fehler, unbekannt ? t('sg.meldung.codeUnbekannt') : fehlerText(fehler, t('sg.meldung.verbindung'))));
            }
          }}
          onTeilen={teilen}
          onZu={() => setBlatt(null)}
        />
      )}
      {blatt === 'emote' && <EmoteRad figur={eigene} teile={eigeneTeile} echt={istEcht} onEmote={emote} onShop={onShop} onZu={() => setBlatt(null)} />}
      {blatt === 'freunde' && (
        <FreundeSeite
          freunde={freundeListe}
          echt={ohneBeispiele}
          verbunden={istEcht}
          inGruppe={new Set(mitglieder.map((m) => m.id))}
          eingeladen={eingeladen}
          onLaden={lade}
          onBeitreten={(f) => {
            setBlatt(null);
            setEinladung(f);
          }}
          onLink={() => void teilen(false)}
          onZu={() => setBlatt(null)}
        />
      )}
      {blatt === 'probe' && (
        <ProbeBlatt
          onEinladung={() => {
            setBlatt(null);
            setEinladung(BEISPIEL_FREUNDE.find((f) => f.id === 'robin')!);
          }}
          onAuffuellen={(n) => {
            setBlatt(null);
            setGruppe((alt) => {
              const neue = [...alt];
              const vorrat = [...BEISPIEL_FREUNDE];
              let i = 0;
              while (neue.length < n && i < vorrat.length * 2) {
                const f = vorrat[i % vorrat.length]!;
                const id = i < vorrat.length ? f.id : `${f.id}-${i}`;
                if (!neue.some((m) => m.id === id))
                  neue.push({
                    id,
                    name: i < vorrat.length ? f.name : `${f.name} ${2}`,
                    figur: f.figur,
                    ich: false,
                    bereit: true,
                  });
                i += 1;
              }
              return neue.slice(0, n);
            });
          }}
          onAllein={() => {
            setBlatt(null);
            verlasse();
          }}
          onZu={() => setBlatt(null)}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------ */

/**
 * Was beim Beitreten schiefging, in Worten (06.12.2026). Bis dahin hieß jeder
 * 409 „Die Gruppe ist voll“ und jeder Fehler beim Link „gibt es nicht mehr“ —
 * auch wenn die Gruppe nur gerade startete oder online suchte. Das sah aus wie
 * ein Rauswurf, dabei hilft es, es gleich noch einmal zu versuchen.
 */
function beitrittsFehler(fehler: unknown, sonst: string): string {
  const code = fehler instanceof ApiError ? fehler.code : (fehler as { code?: string } | null)?.code;
  if (code === 'startLaeuft') return t('sg.meldung.gruppeStartet');
  if (code === 'gruppeVoll') return t('sg.meldung.gruppeVoll');
  return sonst;
}

/** Laufzeit der Suche als m:ss — „0:07“, „1:12“. */
export function uhrzeit(sekunden: number): string {
  const m = Math.floor(sekunden / 60);
  const r = sekunden % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

/**
 * Die gemessene Höhe eines Elements. Bewusst gemessen statt mit
 * Container-Einheiten: In Chrome 156 (Pixel-Emulation) rechnete die
 * Höheneinheit auf der Bühne mit 0 — die Pinguine waren unsichtbar.
 */
export function useHoehe<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const [ref, hoehe] = useMasse<T>();
  return [ref, hoehe];
}

/** Höhe und Breite eines Elements, nachgeführt bei jeder Größenänderung. */
export function useMasse<T extends HTMLElement>(): [React.RefObject<T | null>, number, number] {
  const ref = useRef<T | null>(null);
  const [masse, setMasse] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const messen = (): void =>
      setMasse((alt) => (alt[0] === el.clientHeight && alt[1] === el.clientWidth ? alt : [el.clientHeight, el.clientWidth]));
    messen();
    if (typeof ResizeObserver === 'undefined') return;
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(el);
    return () => beobachter.disconnect();
  }, []);
  return [ref, masse[0], masse[1]];
}

function Buehne({
  suchBalken,
  kapazitaet,
  einladbar,
  gruppe,
  fuehrt,
  emotes,
  onFertig,
  onPlus,
  onIch,
  podest = false,
  kulisse = null,
  countdown = false,
  meldung,
  spielbild,
  onBlase,
}: {
  /** Alle haben zugesagt, der Countdown läuft. */
  countdown?: boolean;
  /** Die Sprechblase, die gerade dran ist. */
  meldung?: Meldung;
  spielbild: (spiel: string) => Vorschlagsbild;
  onBlase: (id: string) => void;
  suchBalken: React.ReactNode;
  kapazitaet: number;
  /** Wie groß die Gruppe werden darf — fürs Plus, unabhängig vom gewählten Spiel. */
  einladbar: number;
  gruppe: readonly Mitglied[];
  fuehrt: string;
  emotes: Readonly<Record<string, Emote>>;
  onFertig: (id: string) => void;
  onPlus: () => void;
  onIch: () => void;
  /** Über dem Kistenregal: Plätze auf dem gemalten Podest (`podestPlaetze`). */
  podest?: boolean;
  /** Die Welt des gewählten Spiels; ohne sie Taverne und Jahreszeit. */
  kulisse?: Kulisse | null;
}): React.JSX.Element {
  const allein = gruppe.length === 1;
  const [ref, h, w] = useMasse<HTMLElement>();
  const aufPodest = podest && w > 0 && h > 0;
  // Allein: die eigene Figur groß in der Mitte, links und rechts ein Platz mit „+“.
  // In der Gruppe: bis vier nebeneinander (plus ein freier Platz), ab fünf zwei Reihen.
  const zeigePlus = !allein && gruppe.length < einladbar;
  const anzahlPlaetze = zeigePlus ? gruppe.length + 1 : gruppe.length;
  const plaetze = useMemo(
    () => (aufPodest ? podestPlaetze(anzahlPlaetze, w, h) : plaetzeFuer(anzahlPlaetze)),
    [aufPodest, anzahlPlaetze, w, h],
  );
  const plusAllein = aufPodest ? podestPlus(w, h) : [{ x: 0.15, fuss: 0.8, hoehe: 0.34 }, { x: 0.85, fuss: 0.8, hoehe: 0.34 }];
  // Die eigene Figur steht in der Mitte der vorderen Reihe; die anderen drumherum.
  const reihenfolge = useMemo(() => {
    if (allein) return [...gruppe];
    const ichIndex = gruppe.findIndex((m) => m.ich);
    const andere = gruppe.filter((_, i) => i !== ichIndex);
    // Der eigene Platz: vorn, so nah an der Mitte wie möglich.
    let mitte = 0;
    plaetze.slice(0, gruppe.length).forEach((p, i) => {
      const best = plaetze[mitte]!;
      if (!p.hinten && (best.hinten || Math.abs(p.x - 0.5) < Math.abs(best.x - 0.5))) mitte = i;
    });
    const ergebnis = [...andere];
    if (ichIndex >= 0) ergebnis.splice(Math.min(mitte, ergebnis.length), 0, gruppe[ichIndex]!);
    return ergebnis;
  }, [gruppe, allein, plaetze]);
  // Hintere Reihe zuerst zeichnen, damit die vordere davor steht.
  const belegung = reihenfolge.map((m, i) => ({ m, p: plaetze[i]! }));
  const sortiert = [...belegung].sort((a, b) => Number(b.p.hinten) - Number(a.p.hinten));
  const px = (anteil: number): string => `${Math.round(anteil * h)}px`;
  const plusBild = zeichen(kulisse, 'plus', '/start/gruppe/plus.webp');
  // Wo eine Sprechblase aufsetzt: Das Figurenblatt ist oben gut ein Fünftel leer, der Kopf beginnt erst darunter.
  const kopfOben = (p: { fuss: number; hoehe: number }): string => `max(110px, calc(${p.fuss * 100}% - ${px(p.hoehe * 0.8)}))`;
  /*
   * Die Meldung steht über allen Köpfen. Vorschlagsblasen haben Vorrang: Sie
   * bleiben, die Meldung rückt darüber — wird es oben zu eng, steht sie ganz
   * oben ohne Spitze.
   */
  const sprech = (): React.JSX.Element | null => {
    const platz = meldung && sortiert.find(({ m }) => m.id === meldung.bei!.wer);
    if (!platz) return null;
    const { p } = platz;
    const breite = Math.min(300, (w || 343) - 16);
    const mitte = p.x * (w || 343);
    const links = Math.max(8, Math.min(mitte - breite / 2, (w || 343) - breite - 8));
    const heben = !allein && gruppe.some((m) => m.vorschlag) ? 56 : 14;
    // `top` ist die Unterkante der Meldung (sie ist um ihre Höhe nach oben versetzt); unter 96 px verschwände sie oben.
    const unterkante = Math.max(110, p.fuss * h - p.hoehe * 0.8 * h) - heben;
    const eng = h > 0 && unterkante < 96;
    return (
      <Sprechblase
        key={meldung!.nr}
        art={meldung!.bei!.art}
        name={meldung!.bei!.name}
        text={meldung!.text}
        eng={eng}
        stil={{
          left: links,
          width: breite,
          top: eng ? 96 : h > 0 ? unterkante : kopfOben(p),
          ['--spitze' as string]: `${Math.max(26, Math.min(mitte - links, breite - 26))}px`,
        }}
      />
    );
  };
  // So breit darf ein Namensschild sein: bis zum Nachbarn in derselben Reihe.
  const namebreite = (p: { x: number; hinten?: boolean }): string => {
    const nachbarn = plaetze.filter((q) => q !== p && !!q.hinten === !!p.hinten).map((q) => Math.abs(q.x - p.x));
    return `${Math.round(Math.max(96, Math.min(200, (nachbarn.length ? Math.min(...nachbarn) : 0.5) * w - 6)))}px`;
  };

  return (
    <section ref={ref} className="sg-buehne" data-allebereit={countdown || undefined} data-saison={(!kulisse && aktuelleSaison()) || undefined} aria-label={tf('sg.gruppe.standAria', { n: gruppe.length, max: kapazitaet })}>
      {suchBalken ?? (!allein && <div className="sg-buehne-schild">{gruppe.length > kapazitaet ? tf('sg.gruppe.spielWechseln', { n: gruppe.length }) : tf('sg.gruppe.stand', { n: gruppe.length, max: kapazitaet })}</div>)}
      {allein && (
        <>
          {plusAllein.map((p) => (
            <PlusPlatz key={p.x} x={p.x} fuss={p.fuss} hoehe={px(p.hoehe)} bild={plusBild} onClick={onPlus} />
          ))}
        </>
      )}
      {sortiert.map(({ m, p }) => (
        <button
          key={m.id}
          type="button"
          className="sg-platz"
          data-hinten={p.hinten || undefined}
          data-bereit={(!allein && m.bereit) || undefined}
          data-vorschlag={(!allein && !!m.vorschlag) || undefined}
          style={{
            left: `${p.x * 100}%`,
            top: `${p.fuss * 100}%`,
            ['--h' as string]: px(p.hoehe),
            ['--namebreite' as string]: w ? namebreite(p) : undefined,
          }}
          onClick={m.ich ? onIch : undefined}
          aria-label={m.ich ? t('sg.figur.ich') : m.name}
        >
          <LobbyFigur figur={m.figur} teile={m.teile} emote={emotes[m.id] ?? 'stand'} hoehe={px(p.hoehe)} kulisse={kulisse} onFertig={() => onFertig(m.id)} />
          {!allein && <BereitAbzeichen bereit={m.bereit} kennung={m.id} text={`${m.name}: ${m.bereit ? t('sg.figur.bereit') : t('sg.figur.nichtBereit')}`} />}
          <span className="sg-name" data-ich={m.ich || undefined}>
            {m.id === fuehrt && <img className="sg-krone" src="/hub/krone.png" alt={t('sg.figur.fuehrt')} />}
            {/* Eigene Spanne, damit ein langer Name mit … endet statt mitten im Buchstaben. */}
            <span className="sg-name-text">{m.name}</span>
          </span>
        </button>
      ))}
      {/* Geschwister der Plätze, nicht darin: Ein Knopf im Knopf ist keiner. */}
      {!allein && sortiert.map(({ m, p }) => m.vorschlag && (
        <button
          key={`blase-${m.id}-${m.vorschlag.nr}`}
          type="button"
          className="sg-blase"
          data-hindernis={m.vorschlag.hindernis}
          style={{ left: `${p.x * 100}%`, top: kopfOben(p) }}
          onClick={() => onBlase(m.id)}
          aria-label={tf('sg.vorschlag.blase', { name: m.name, spiel: spielbild(m.vorschlag.spiel).name })}
        >
          <img src={spielbild(m.vorschlag.spiel).bild} alt="" />
        </button>
      ))}
      <div aria-live="polite">{sprech()}</div>
      {countdown && <div className="sg-allebereit" role="status">{t('sg.gruppe.alleBereitRuf')}</div>}
      {zeigePlus && plaetze[gruppe.length] && (
        <PlusPlatz x={plaetze[gruppe.length]!.x} fuss={plaetze[gruppe.length]!.fuss} hoehe={px(plaetze[gruppe.length]!.hoehe)} bild={plusBild} onClick={onPlus} />
      )}
    </section>
  );
}

function PlusPlatz({ x, fuss, hoehe, bild, onClick }: { x: number; fuss: number; hoehe: string; bild: string; onClick: () => void }): React.JSX.Element {
  return (
    <button
      type="button"
      className="sg-plus"
      style={{
        left: `${x * 100}%`,
        top: `${fuss * 100}%`,
        ['--h' as string]: hoehe,
      }}
      onClick={onClick}
      aria-label={t('sg.figur.plus')}
    >
      {/* Nur das gemalte Plus und ein kleines Schild — Robin: ein Rahmen drumherum zieht den Blick vom eigenen Pinguin weg. */}
      <img className="sg-plus-bild" src={bild} alt="" />
      <span className="sg-name">{t('sg.einladen')}</span>
    </button>
  );
}

/* ------------------------------------------------------------------------ */

/**
 * Pop-ups an `<body>`: Der Hub schiebt seine Reiter mit `transform`, und
 * darin ist `position: fixed` an den Reiter gebunden statt an den Bildschirm —
 * das Emote-Rad stand 745 px links neben dem Handy. Die Hülle trägt `sg`,
 * damit die eigenen Regeln greifen, ist selbst aber unsichtbar
 * (`display: contents`).
 */
export function Ueberlage({ children }: { children: React.ReactNode }): React.JSX.Element {
  return createPortal(<div className="sg sg-portal">{children}</div>, document.body);
}

export function Unterblatt({
  titel,
  unter,
  onZu,
  children,
  fuss,
}: {
  titel: string;
  unter?: string;
  onZu: () => void;
  children: React.ReactNode;
  fuss?: React.ReactNode;
}): React.JSX.Element {
  return (
    <Ueberlage>
      <div className="sg-schleier" onClick={onZu} role="presentation">
        <div className="sg-blatt" role="dialog" aria-label={titel} onClick={(e) => e.stopPropagation()}>
          <span className="sg-griff" aria-hidden="true" />
          <header className="sg-blatt-kopf">
            <h2>{titel}</h2>
            {unter && <small>{unter}</small>}
            <button type="button" className="sg-zu" onClick={onZu} aria-label={t('sg.schliessen')}>
              <Kreuz />
            </button>
          </header>
          <div className="sg-blatt-inhalt">{children}</div>
          {fuss && <footer className="sg-blatt-fuss">{fuss}</footer>}
        </div>
      </div>
    </Ueberlage>
  );
}

/** Nur die Kennungen: Der Name kommt beim Zeichnen aus `sg.wahl.kategorie.<id>`, sonst fröre die Sprache beim Laden ein. */
const KATEGORIEN = [
  { id: 'alle' },
  { id: 'solo' },
  { id: 'arena' },
  { id: 'remote' },
  { id: 'karten' },
  { id: 'echtzeit' },
  { id: 'party' },
  { id: 'denken' },
] as const;

/** Steht unter „Alle“ ganz oben im Abschnitt „Neu“ statt in der Liste (Niklas, 31.12.2026). */
const NEUES_SPIEL = 'schuhkarton';

function Spieloptionen({ name, onZu, children }: { name: string; onZu: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
    return () => { if (dialog.open) dialog.close?.(); };
  }, []);
  return <dialog ref={ref} className="sg-optionen" aria-label={tf('sg.regeln.aria', { spiel: name })}
    onCancel={e => { e.preventDefault(); onZu(); }}
    onClick={e => { if (e.target === e.currentTarget) onZu(); }}>
    <div className="sg-optionen-innen">
      <header><img src="/hub/icon-einstellungen.webp" alt="" /><h2>{name}</h2></header>
      <div className="sg-optionen-inhalt">{children}</div>
      <button type="button" className="sg-gold" onClick={onZu}>{t('sg.fertig')}</button>
    </div>
  </dialog>;
}

export function ModusBlatt({
  fehler,
  katalog,
  gruppe,
  modus,
  gedaechtnis,
  auffuellen,
  onWahl,
  onZu,
  onLernen,
  vorschlagen = false,
}: {
  /** Wer nicht führt, stellt ebenso ein — am Ende steht „Vorschlagen“ statt „Auswählen“. */
  vorschlagen?: boolean;
  fehler: string;
  katalog: readonly Modus[];
  gruppe: number;
  modus: StartWahl;
  /** Wie jedes Spiel zuletzt eingestellt war — beim Wechsel kommt das zurück, nicht die Vorgabe. */
  gedaechtnis: Readonly<Record<string, StartWahl>>;
  auffuellen: Auffuellen;
  onWahl: (m: StartWahl, auffuellen: Auffuellen) => void;
  onZu: () => void;
  /** Das Tutorial des gewählten Spiels; der Knopf fehlt, wo es keins gibt. */
  onLernen?: (spiel: LernSpiel) => void;
}): React.JSX.Element {
  const [kat, setKat] = useState<(typeof KATEGORIEN)[number]['id']>('alle');
  const [wahl, setWahl] = useState(modus);
  const [optionenOffen, setOptionenOffen] = useState(false);
  const zahnrad = useRef<HTMLButtonElement>(null);
  const [fuellen, setFuellen] = useState(auffuellen);
  // Kegeln steht nur, wo es freigegeben ist (staging; in der Produktion fehlt es im UMFANG).
  // Mit Kalender (App) nur, was hinter offenen Türchen steht — der Rest ist Überraschung.
  const [suche,setSuche] = useState('');
  const liste = katalog.filter(m => (kat === 'alle' || m.kategorie === kat) && m.name.toLowerCase().includes(suche.trim().toLowerCase()));
  // Beim Suchen und in einer Kategorie zählt die Liste selbst, dort steht es an seinem Platz.
  const neu = kat === 'alle' && !suche.trim() ? liste.filter(m => m.spiel === NEUES_SPIEL) : [];
  const kategorien = KATEGORIEN.filter(k => k.id === 'alle' || katalog.some(m => m.kategorie === k.id));
  const kandidat = katalog.find(m => m.spiel === wahl.spiel);
  const [details, setDetails] = useState<{ spiel: string; arten: readonly Spielart[]; vorgabe?: Record<string, unknown>; standard?: GameDefaults } | null>(null);
  useEffect(() => {
    let aktiv = true;
    if (kandidat && !kandidat.ziel) spielartenApi.liste(kandidat.spiel).then(async a => {
      // Die Vorgabe des Moduls trägt auch die wählbaren Rundenzahlen — darum immer holen.
      const standard = await api.defaults(kandidat.spiel).catch(() => undefined);
      const vorgabe = a.spielarten.length ? undefined : standard?.config;
      // Golf nur mit den neuen Kursen (Robin, 06.12.2026: die alten Maps brauchen wir nicht mehr).
      // Unbekannte Spielarten (Server neuer als der Client der App) blendet bekannteSpielarten aus.
      const arten = kandidat.spiel === 'golf' ? a.spielarten.filter(istNeueSpielart) : bekannteSpielarten(kandidat.spiel, a.spielarten);
      if (aktiv) setDetails({spiel: kandidat.spiel, arten, vorgabe, standard});
    }).catch(() => undefined);
    return () => { aktiv = false; };
  }, [kandidat?.spiel, kandidat?.ziel]);
  const arten = details && details.spiel === wahl.spiel ? details.arten.map(a => ({id:a.id,name:spielartName(wahl.spiel,a.id)})) : kandidat?.arten;
  const kurse = useKurse(wahl.spiel === 'golf');
  const sterne = kurse.reduce((summe, kurs) => summe + kurs.sterne, 0);
  const reise = gruppe === 1 && wahl.spiel === 'golf' && wahl.reise === true;
  const varianten = kandidat?.spiel === 'partykiste' ? [...arten ?? [], ...EINZELSPIELE.map(id => ({id:einzelKennung(id),name:einzelName(id)}))] : reise ? arten?.filter(a => kurse.some(k => k.id === a.id)) : arten;
  const gewaehlt = kandidat && {...kandidat, arten: varianten};
  const art = wahl.spiel === 'raid' ? raidTeam(wahl.art) : varianten?.find(a => a.id === wahl.art)?.id ?? varianten?.[0]?.id;
  const basis = details?.spiel === wahl.spiel ? details.arten.find(a => a.id === art)?.config ?? details.vorgabe : null;
  const config = wahl.config ?? (basis && typeof basis === 'object' ? basis as Record<string, unknown> : undefined);
  // Nichts eingestellt, keine Spielart: Dann ist `config` nur die Modulvorgabe zum Anzeigen.
  const nurVorgabe = !wahl.config && !art && details?.spiel === wahl.spiel && details.vorgabe !== undefined;
  /*
   * Farbduell zu viert ist KEINE eigene Spielart des Moduls, sondern Extreme
   * mit vier Sitzen (`sitzeNurMitRegelsatz`). Der fünfte Knopf setzt deshalb
   * `art: 'extreme'` und `sitze: 4`; welcher Knopf leuchtet, folgt daraus.
   */
  const fillerVier = istFillerVier({ spiel: wahl.spiel, art, sitze: wahl.sitze });
  const artKnopf = fillerVier ? FILLER_VIER.knopf : art;
  /*
   * Das Mini-Brett je Farbduell-Kachel (Niklas, 06.12.2026: statt Wolke, Sonne,
   * Ziegel). Jede Kachel zeichnet mit dem Regelsatz IHRER Spielart, nicht mit
   * dem der gewählten — sonst trüge Normal die Farbzahl von Extreme, sobald
   * Extreme gewählt ist. Nur die gewählte nimmt `config`, damit eigene Regeln
   * (z. B. eine feste Farbzahl) auf ihrem Bild zu sehen sind.
   */
  const fillerBrett = (id: string, vier: boolean): React.ReactNode => {
    if (wahl.spiel !== 'filler' || (id !== 'nebel' && id !== 'klar' && id !== 'build' && id !== 'extreme')) return undefined;
    const gewaehltDiese = id === art && vier === fillerVier;
    const eigene = details?.spiel === 'filler' ? details.arten.find(a => a.id === id)?.config ?? details.vorgabe : null;
    const vorgabe = gewaehltDiese ? config ?? null : eigene && typeof eigene === 'object' ? eigene as Record<string, unknown> : null;
    return <Vorschaubrett variante={id} vorgabe={vorgabe} vier={vier}/>;
  };
  const kurs = kurse.find(k => k.id === art);
  const artName = gewaehlt && art && (gewaehlt.arten?.length ?? 0) > 1 ? (fillerVier ? spielartName('filler', FILLER_VIER.knopf) : varianten?.find(a => a.id === art)?.name) : undefined;
  const bild = art && (wahl.spiel === 'golf' && kurs ? inselVon(kurs.id) : spielartBild(wahl.spiel, art));
  const mitVorschau = ['easypoker','filler','eiland','brochess','kegeln','golf'].includes(wahl.spiel);
  /** Eine Spielart wählen: so, wie sie zuletzt gespielt wurde, sonst mit ihrer Vorgabe. */
  function artWaehlen(spiel: string, id: string) {
    /*
     * „Zu viert" und Extreme sind im Modul dieselbe Spielart; das Gedächtnis
     * führt beide unter `filler:extreme` (es merkt nach `art`). Die Kachel
     * entscheidet deshalb allein über `sitze` — sonst holte ein Tipp auf
     * Extreme nach einer Partie zu viert wieder vier Sitze zurück, und die
     * falsche Kachel leuchtete.
     */
    if (spiel === 'filler' && (id === FILLER_VIER.knopf || id === FILLER_VIER.art)) {
      const { sitze: _sitze, ...gemerkt } = zuletzt(gedaechtnis, spiel, FILLER_VIER.art) ?? { spiel, art: FILLER_VIER.art };
      setWahl(id === FILLER_VIER.knopf ? { ...gemerkt, sitze: FILLER_VIER.sitze } : gemerkt);
      return;
    }
    setWahl(zuletzt(gedaechtnis, spiel, id) ?? { spiel, art: id });
  }
  function kursWaehlen(id: string) {
    const vorgabe = details?.spiel === 'golf' ? details.arten.find(a => a.id === id)?.config : undefined;
    const modus = wahl.config?.modus;
    const config = !reise && vorgabe && typeof vorgabe === 'object' && (modus === 'fun' || modus === 'klassisch')
      ? { ...vorgabe, modus }
      : undefined;
    setWahl({ spiel: 'golf', art: id, reise, config });
  }
  const regeln = regelListe(wahl.spiel, config);
  // Freie Plätze gibt es, sobald das Spiel mehr Sitze hat als die Gruppe — sonst ist die Wahl ohne Wirkung.
  const freiePlaetze = !!gewaehlt && (fillerVier ? FILLER_VIER.sitze : gewaehlt.max) > gruppe;
  // Ob es einen Tisch genau in Gruppengröße gibt, entscheidet der Server (`seatCounts`); hier
  // nur die Spanne aus dem Katalog, damit der Knopf nicht allein oder zu klein erscheint.
  const nurWirMoeglich = !!gewaehlt && gruppe >= 2 && (fillerVier ? gruppe === FILLER_VIER.sitze : gruppe >= gewaehlt.min && gruppe <= gewaehlt.max) && gewaehlt.kategorie !== 'arena';
  const fuellenWirksam = fuellen === 'keine' && !nurWirMoeglich ? 'online' : fuellen;
  // Rundenzahl (Tom, 05.12.2026): was das Spiel für die Tischgröße anbietet, die der
  // Server gleich bauen wird — dieselbe Reihenfolge wie in gruppe/dienst.ts (`starten`).
  const standard = details?.spiel === wahl.spiel ? details.standard : undefined;
  const tischSitze = (() => {
    if (!standard) return undefined;
    if (fuellenWirksam === 'keine') return gruppe;
    if (wahl.sitze && standard.seatCounts.includes(wahl.sitze) && wahl.sitze >= gruppe) return wahl.sitze;
    const such = standard.suchSitze ?? undefined;
    if (such !== undefined && standard.seatCounts.includes(such) && such >= gruppe) return such;
    return [...standard.seatCounts].sort((a, b) => a - b).find((n) => n >= gruppe);
  })();
  const rundenListe = tischSitze !== undefined && fuellenWirksam !== 'online' ? standard?.rundenWahl?.[tischSitze] ?? [] : [];
  const rundenVorgabe = tischSitze !== undefined ? standard?.rundenStandard?.[tischSitze] : undefined;
  // Eine einzige Spielart ist keine Wahl (Eiland seit dem 06.12.2026, nur noch die
  // offene Karte): Dann zeigt der Knopf ein Blatt mit einem schon gedrückten Chip.
  // Er bleibt, wenn es Runden zu wählen gibt.
  const istRaid = wahl.spiel === 'raid';
  const mitRegeln = !istRaid && ((varianten?.length ?? 0) > 1 || (varianten?.length === 1 && rundenListe.length > 0) || wahl.spiel === 'schwimmen' || !!config && (regeln.length > 0 || wahl.spiel === 'mememory'));
  const mitFuellen = !istRaid && freiePlaetze && !reise && (!gewaehlt?.ziel || gewaehlt.kategorie === 'arena');
  const raidArt = raidTeam(wahl.art);
  const kachel = (m: Modus): React.JSX.Element => {
    const p = passtZu(m, gruppe);
    const an = wahl.spiel === m.spiel;
    return (
      <div key={m.spiel} className="sg-modus-zelle" data-an={an || undefined}>
        <button
          type="button"
          className="sg-modus-kachel"
          data-passt={p.art}
          onClick={() => setWahl(m.spiel === modus.spiel ? modus : zuletzt(gedaechtnis, m.spiel, undefined, m.arten?.map((a) => a.id)) ?? { spiel: m.spiel, art: m.arten?.[0]?.id })}
        >
          <span className="sg-modus-kachel-bild" style={{ backgroundImage: `url(${m.bild ?? modusBild(m.spiel)})` }} />
          <strong data-langer-name={hatLangesWort(m.name) || undefined}>{m.name}</strong>
          {/* Ohne „N Bots füllen auf“ (Robin, 06.12.2026: kann weg) — aufgefüllt wird ohnehin, wie unten eingestellt. */}
          {p.art !== 'bots' && <em data-art={p.art}>{p.text}</em>}
        </button>
      </div>
    );
  };
  // Tutorial nur, wo es einen Lernpfad gibt (lernen/spiele.ts) — sonst fehlt der Knopf.
  const lernSpiel = gewaehlt && hatLernpfad(gewaehlt.spiel) ? gewaehlt.spiel : undefined;
  return (
    <Unterblatt
      titel={t('sg.wahl.titel')}
      unter={gruppe === 1 ? t('sg.wahl.allein') : tf('sg.wahl.gruppe', { n: gruppe })}
      onZu={onZu}
      fuss={
        <>
          {/* Robin, 06.12.2026: zwei Spalten wie ein 2×2 — oben der Name, darunter
              Regeln neben Bots/Online und das Tutorial neben „Auswählen“. Fehlt in
              einer Zeile ein Knopf (kein Tutorial, keine freien Plätze), nimmt der
              andere die ganze Breite, statt neben einem Loch zu stehen. */}
          <div className="sg-wahlleiste">
            {/* Name und gewählte Spielart untereinander, nie mitten im Wort umbrochen (Robin,
                06.12.2026: in der Gruppe brach „Nur wir“ den Namen buchstabenweise). */}
            <div className="sg-modus-name">
              <strong>{gewaehlt?.name}</strong>
              {artName && <small>{artName}</small>}
            </div>
            {mitRegeln &&
              <button ref={zahnrad} type="button" className="sg-optionen-knopf" data-allein={!mitFuellen || undefined} aria-haspopup="dialog"
                onClick={() => setOptionenOffen(true)}>
                <img src="/hub/icon-einstellungen.webp" alt="" />
                {gewaehlt && MIT_MAP.has(gewaehlt.spiel) ? t('sg.wahl.regelnMap') : t('sg.wahl.regeln')}
              </button>}
            {mitFuellen && (
              <div className="sg-chips" data-allein={!mitRegeln || undefined} role="radiogroup" aria-label={t('sg.wahl.freiePlaetze')}>
                <button type="button" role="radio" aria-checked={fuellenWirksam === 'bots'} data-an={fuellenWirksam === 'bots' || undefined} onClick={() => setFuellen('bots')} aria-label={t('sg.wahl.botsAria')}>
                  {t('sg.wahl.bots')}
                </button>
                <button type="button" role="radio" aria-checked={fuellenWirksam === 'online'} data-an={fuellenWirksam === 'online' || undefined} onClick={() => setFuellen('online')} aria-label={t('sg.wahl.onlineAria')}>
                  {t('sg.wahl.online')}
                </button>
                {/* Nur Freunde am Tisch (Tom, 05.12.2026) — wenn das Spiel genau eure Größe hat. */}
                {nurWirMoeglich && <button type="button" role="radio" aria-checked={fuellen === 'keine'} data-an={fuellen === 'keine' || undefined} onClick={() => setFuellen('keine')} aria-label={t('sg.wahl.nurWirAria')}>
                  {t('sg.wahl.nurWir')}
                </button>}
              </div>
            )}
            {/* Raid: Teamgröße an der Stelle von Bots/Online (Robin, 20.12.2026) — Bots füllen dort immer auf. */}
            {istRaid && (
              <div className="sg-chips sg-chips-team" data-allein role="radiogroup" aria-label={t('sg.wahl.teamgroesse')}>
                {RAID_TEAMS.map((tg) => (
                  <button key={tg.id} type="button" role="radio" aria-checked={raidArt === tg.id} data-an={raidArt === tg.id || undefined}
                    onClick={() => setWahl({ spiel: 'raid', art: tg.id })} aria-label={tf('sg.wahl.teamSpielen', { team: tg.name })}>
                    {tg.name}
                  </button>
                ))}
              </div>
            )}
            {lernSpiel && onLernen && (
              <button type="button" className="sg-optionen-knopf sg-lern-knopf" onClick={() => onLernen(lernSpiel)}
                aria-label={lernTitel(lernSpiel)}>
                <span aria-hidden="true">🎓</span>
                {t('sg.wahl.tutorial')}
              </button>
            )}
            <button
              type="button"
              className="sg-gold sg-breit"
              data-allein={!(lernSpiel && onLernen) || undefined}
              /* Die blosse Modulvorgabe geht nicht mit — sonst friert sie beim
                 Server als Regelsatz ein (`StartWahl`). Sie dient hier nur zum
                 Anzeigen der Schalter. */
              onClick={() => onWahl({spiel:wahl.spiel,art,config:nurVorgabe ? undefined : begrenzeStartKarten(wahl.spiel, config, fuellenWirksam, gruppe, wahl.sitze),reise,...(wahl.eigeneRegeln ? {eigeneRegeln:true} : {}),...(wahl.sitze ? {sitze:wahl.sitze} : {}),...(wahl.runden ? {runden:wahl.runden} : {})}, reise ? 'bots' : fuellenWirksam)}
              // Allein-Spiele (Browort …) kann man keiner Gruppe vorschlagen.
              disabled={!gewaehlt || (vorschlagen && !!gewaehlt.ziel && !gruppenziel(gewaehlt.spiel) && gewaehlt.kategorie !== 'arena') || (reise && (!config || !kurs || kurs.ab > sterne)) || passtZu(fillerVier ? { ...gewaehlt, min: FILLER_VIER.sitze, max: FILLER_VIER.sitze } : gewaehlt, gruppe).art === 'zuviel'}
            >
              {t(vorschlagen ? 'sg.wahl.vorschlagen' : 'sg.wahl.auswaehlen')}
            </button>
          </div>
          {fehler && <p role="alert">{fehler}</p>}
        </>
      }
    >
      {optionenOffen && gewaehlt && <Spieloptionen name={gewaehlt.name} onZu={() => {
        setOptionenOffen(false);
        requestAnimationFrame(() => zahnrad.current?.focus({preventScroll:true}));
      }}>
          {/* Robin, 06.12.2026: jede Einstellung als Abschnitt mit Zeichen — Kacheln für
              Spielart, Kurs und Regeln, Chips für Zahlen (Einstellungsteile.tsx). */}
          {gewaehlt.spiel === 'golf' && gruppe === 1 && <Abschnitt zeichen="🧭" titel={t('sg.regeln.spielweise')}>
            <Chipwahl label={t('sg.regeln.golfSpielweise')} wert={reise ? 'reise' : 'frei'}
              werte={[{wert:'frei', name:t('sg.regeln.golfFrei')}, {wert:'reise', name:t('sg.golfReise')}]}
              onWahl={w => w === 'reise'
                ? setWahl({spiel:'golf', reise:true, art:kurs && kurs.ab <= sterne ? kurs.id : 'burghof'})
                : setWahl({...wahl, reise:false})}/>
          </Abschnitt>}
          {gewaehlt.arten && gewaehlt.arten.length > 0 && (gewaehlt.spiel === 'easypoker' ? (
            <PokerModusWahl art={art} verfuegbar={gewaehlt.arten.map(a => a.id)} onWahl={id => artWaehlen('easypoker', id)}/>
          ) : gewaehlt.spiel === 'brochess' ? (
            <SchachModusWahl art={art} verfuegbar={gewaehlt.arten.map(a => a.id)} onWahl={id => artWaehlen('brochess', id)}/>
          ) : gewaehlt.spiel === 'kart' ? (
            <KartStreckenWahl art={art} arten={details?.spiel === 'kart' ? details.arten : gewaehlt.arten.map(a => ({ id: a.id, config: {} }))} onWahl={id => artWaehlen('kart', id)}/>
          ) : gewaehlt.spiel === 'golf' ? (
            <Abschnitt zeichen="⛳" titel={t('sg.kurs')} rechts={reise ? `${sterne} ★` : undefined}>
              <Kachelwahl label={t('sg.kurs')} gewaehlt={art} onWahl={kursWaehlen} kacheln={gewaehlt.arten.map(a => {
                const k = kurse.find(x => x.id === a.id);
                const schwelle = reise ? k?.ab ?? 0 : 0;
                return {id:a.id, name:a.name, bild:k ? inselVon(k.id) : null, zeichen:'⛳', gesperrt:schwelle > sterne,
                  unter: schwelle > sterne ? tf('sg.regeln.abSterne', { n: schwelle }) : k ? <Sterne n={k.sterne}/> : undefined};
              })}/>
            </Abschnitt>
          ) : (
            <Abschnitt zeichen="🎲" titel={t('sg.spielart')} ohneKopf={gewaehlt.spiel === 'filler'}>
              <Kachelwahl label={t('sg.spielart')} gewaehlt={artKnopf} onWahl={id => artWaehlen(gewaehlt.spiel, id)}
                kacheln={[...gewaehlt.arten.map(a => {
                  const einzel = einzelVon(a.id);
                  return {id:a.id, name:a.name, bild:spielartBild(gewaehlt.spiel, a.id), zeichen:einzel ? MINISPIEL_ZEICHEN[einzel] ?? '🎲' : artZeichen(a.id),
                    vorschau:fillerBrett(a.id, false)};
                }),
                // Farbduell zu viert als eigene fünfte Kachel (Niklas, 06.12.2026) — siehe `fillerVier`.
                ...(gewaehlt.spiel === 'filler' && gewaehlt.arten.some(a => a.id === FILLER_VIER.art)
                  ? [{id:FILLER_VIER.knopf, name:spielartName('filler', FILLER_VIER.knopf), zeichen:'👥', vorschau:fillerBrett(FILLER_VIER.art, true)}]
                  : [])]}/>
            </Abschnitt>
          ))}
          {art && mitVorschau && wahl.spiel !== 'easypoker' && wahl.spiel !== 'brochess' && wahl.spiel !== 'kart' && <div className="sg-artvorschau" aria-live="polite">
            {/* Farbduell zeigt sein Brett seit dem 06.12.2026 in jeder Kachel darüber
                (`fillerBrett`). Ein zweites, kaum größeres Brett hier wäre nur dieselbe
                Zeichnung noch einmal und schöbe den Erklärtext in eine schmale Spalte —
                deshalb steht für Farbduell nur der Satz, über die volle Breite. */}
            {wahl.spiel === 'filler' ? null
              : bild ? <img src={bild} alt=""/>
              : wahl.spiel === 'golf' && <Suspense fallback={null}><GolfBahnVorschau kurs={art}/></Suspense>}
            {/* Der Name steht schon auf der gewählten Kachel darüber — hier nur der Satz
                (Niklas, 06.12.2026: „Modusname nicht doppelt"). Golf behält ihn: Dort
                trägt die Vorschau Par und Sterne des Kurses, und der Name gehört dazu. */}
            <div>{wahl.spiel === 'golf' && <strong>{varianten?.find(a => a.id === art)?.name}</strong>}
              <p>{spielartText(wahl.spiel, artKnopf ?? art)}</p>
              {wahl.spiel === 'golf' && kurs && <small>{tf('sg.regeln.par', { n: kurs.par })} · <Sterne n={kurs.sterne}/>{reise && <> · {t('sg.regeln.expertenbots')} · {tf('sg.regeln.sternAb', { n: kurs.ziele[0] })}</>}</small>}
            </div>
          </div>}
          {/* „Modus“ statt des Wörterbuch-Titels „Spielart“ — der Kurs steht schon darüber. */}
          {wahl.spiel === 'golf' && config && !reise && <Abschnitt zeichen="🎉" titel={t('sg.modus')}>
            <Chipwahl label={t('golf.fun.modus')} wert={config.modus === 'fun' ? 'fun' : 'klassisch'}
              werte={(['klassisch', 'fun'] as const).map(m => ({wert:m, name:t(`golf.fun.${m}`)}))}
              onWahl={modus => setWahl({...wahl, art, eigeneRegeln: true, config:{...config, modus}})}/>
            <p className="sg-einst-text">{t(config.modus === 'fun' ? 'golf.fun.funText' : 'golf.fun.klassischText')}</p>
          </Abschnitt>}
          {/* Schwimmen am Tisch (seit dem 05.12.2026, auch mit mehreren Geräten): Plätze
              mit Bots und die Hausregeln des Moduls (game-schwimmen, `Regeln`). */}
          {gewaehlt.spiel === 'schwimmen' && config && <>
            {fuellenWirksam === 'bots' && (() => {
              const sitze = wahl.sitze ?? Math.max(4, gruppe);
              const bots = sitze - gruppe;
              return <Abschnitt zeichen="🛶" titel={t('sg.regeln.boot')} rechts={bots === 0 ? t('sg.regeln.keineBots') : tn('sg.regeln.bots', bots)}>
                <Chipwahl label={t('sg.regeln.boot')} wert={sitze}
                  werte={Array.from({length:8},(_,i) => i+2).filter(n => n >= Math.max(2, gruppe)).map(n => ({wert:n, name:String(n)}))}
                  onWahl={n => setWahl({...wahl, art, sitze:n})}/>
              </Abschnitt>;
            })()}
            <Abschnitt zeichen="🂡" titel={t('sg.regeln.dreiAsse')}>
              <Chipwahl label={t('sg.regeln.dreiAsse')} wert={String(config.asse ?? 'feuer')}
                werte={[{wert:'feuer', name:t('sg.regeln.dreiAsse.feuer')}, {wert:'verlust', name:t('sg.regeln.dreiAsse.verlust')}, {wert:'drilling', name:t('sg.regeln.dreiAsse.drilling')}]}
                onWahl={asse => setWahl({...wahl, art, eigeneRegeln: true, config:{...config, asse}})}/>
            </Abschnitt>
          </>}
          {rundenListe.length > 0 && (
            <Abschnitt zeichen="🔁" titel={t('sg.regeln.runden')}>
              <Chipwahl label={t('sg.regeln.runden')}
                wert={wahl.runden && rundenListe.includes(wahl.runden) ? wahl.runden : rundenVorgabe ?? rundenListe[0]!}
                werte={rundenListe.map(n => ({wert:n, name:String(n)}))}
                onWahl={runden => setWahl({ ...wahl, art, runden })}/>
            </Abschnitt>
          )}
          {wahl.spiel === 'mememory' && config && <MememoryBotStaerke config={config} onConfig={(neu) => setWahl({ ...wahl, art, eigeneRegeln: true, config: neu })}/>}
          {wahl.spiel === 'maumau' && config && (
            <MauEinstellungen
              config={config}
              gruppe={gruppe}
              sitze={wahl.sitze}
              auffuellen={fuellenWirksam}
              onConfig={(neu) => setWahl({ ...wahl, art, eigeneRegeln: true, config: neu })}
              onSitze={(sitze) => setWahl({ ...wahl, art, sitze })}
            />
          )}
          {config && !gewaehlt.ziel && regeln.length > 0 && (
            <Abschnitt zeichen="📜" titel={t('sg.regeln.hausregeln')} rechts={tf('sg.regeln.hausregelnAn', { an: regeln.filter(r => r.an).length, alle: regeln.length })}>
              <Regelkacheln regeln={regeln} onUmschalten={(key, an) => setWahl({...wahl, art, eigeneRegeln: true,
                config: key === 'scharf' ? {...config, deck: an ? 'without9' : 'with9'} : schalteRegel(config, key, an)})}/>
            </Abschnitt>
          )}
      </Spieloptionen>}
      <input className="sg-spielsuche" type="search" aria-label={t('sg.wahl.spielSuchen')} placeholder={t('sg.wahl.spielSuchen')} value={suche} onChange={e => setSuche(e.target.value)}/>
      <div className="sg-chips">
        {kategorien.map((k) => (
          <button key={k.id} type="button" data-an={kat === k.id || undefined} onClick={() => setKat(k.id)}>
            {t(`sg.wahl.kategorie.${k.id}`)}
          </button>
        ))}
      </div>
      {/* Ohne Treffer stand hier eine leere grüne Fläche — jetzt ein Satz und der Weg zurück. */}
      {liste.length === 0 && (
        <div className="sg-zettel sg-modi-leer" role="status">
          <strong>{t('lobby.modus.keinTreffer')}</strong>
          <button type="button" className="sg-gold sg-klein" onClick={() => { setSuche(''); setKat('alle'); }}>
            {t('lobby.modus.sucheLeeren')}
          </button>
        </div>
      )}
      {neu.length > 0 && (
        <section className="sg-neu" aria-label={t('spielwahl.neu')}>
          <h3 className="sg-listen-titel">{t('spielwahl.neu')}</h3>
          <div className="sg-modi">{neu.map(kachel)}</div>
        </section>
      )}
      {/* Ohne diese Zeile sähe die Liste darunter aus, als wäre sie auch neu. */}
      {neu.length > 0 && <h3 className="sg-listen-titel">{t('sg.wahl.alleSpiele')}</h3>}
      <div className="sg-modi" hidden={liste.length === 0}>
        {liste.filter(m => !neu.includes(m)).map(kachel)}
      </div>
    </Unterblatt>
  );
}

/** Die kleine Zeile im Spielen-Knopf: Spiel, Spielart, wie aufgefüllt wird. */
function modusZeile(modus: Modus, art: string | undefined, auffuellen: Auffuellen | null): string {
  const teile = [modus.name];
  const einzel = art ? einzelVon(art) : null;
  const artName = einzel ? einzelName(einzel) : modus.arten?.find(a => a.id === art)?.name ?? (art ? spielartName(modus.spiel,art) : undefined);
  if (artName) teile.push(artName);
  if (auffuellen) teile.push(auffuellen === 'bots' ? t('sg.fuellen.mitBots') : auffuellen === 'keine' ? t('sg.fuellen.nurIhr') : t('sg.fuellen.online'));
  return teile.join(' · ');
}

// Neuer Schlüssel seit dem 04.12.2026: Mit dem Wechsel auf „online“ als Vorgabe startet jeder
// einmal online, auch wer früher „Bots“ gewählt hatte; die eigene Wahl gilt danach wieder.
/**
 * Kleinere Schrift bekommt ein Kacheltitel nur, wenn ein einzelnes WORT nicht in die Kachel
 * passt („Kartenmanufaktur“). Mehrere Wörter brechen um — nach der ganzen Länge gezählt
 * schrumpften auch „Göttingen Raid“ und „BroTanks Online“ ohne Not. Am Bindestrich bricht
 * der Browser ebenfalls um, darum zählt „Pinguin-Kartrennen“ als zwei Wörter.
 */
export function hatLangesWort(name: string): boolean {
  return name.split(/[\s-]+/).some((wort) => wort.length > 13);
}

/** Wer freie Plätze füllt; `keine` = „Nur wir“, nur Freunde am Tisch. */
type Auffuellen = 'bots' | 'online' | 'keine';
const AUFFUELLEN_SCHLUESSEL = 'brauweg.start.auffuellen.v2';
function liesAuffuellen(): Auffuellen | null {
  try {
    const wert = window.localStorage.getItem(AUFFUELLEN_SCHLUESSEL);
    return wert === 'bots' || wert === 'online' || wert === 'keine' ? wert : null;
  } catch {
    return null;
  }
}
function merkeAuffuellen(wert: Auffuellen): void {
  try {
    window.localStorage.setItem(AUFFUELLEN_SCHLUESSEL, wert);
  } catch {
    /* ohne Speicher gilt die Wahl bis zum Neuladen */
  }
}

function FreundZeile({
  f,
  rechts,
  marke,
  umbruch,
}: {
  f: Freund;
  rechts: React.ReactNode;
  marke?: 'freund' | 'clan';
  /** Knöpfe in eine eigene Zeile unter Name und Satz — zwei Knöpfe daneben quetschten „möchte dein Freund sein“ auf vier Zeilen. */
  umbruch?: boolean;
}): React.JSX.Element {
  return (
    <div className="sg-freund" data-status={f.status} data-umbruch={umbruch || undefined}>
      <span className="sg-freund-bild">
        <img src={portraitVon(f.figur)} alt="" />
        <i className="sg-punkt" data-status={f.status} />
        {/* Woher man jemanden kennt — als kleine Marke am Bild statt als eigene Überschrift (Robin, 29.11.2026). */}
        {marke && (
          <img
            className="sg-marke"
            src={marke === 'clan' ? '/hub/tab-clan.webp' : '/hub/icon-freunde.webp'}
            alt={marke === 'clan' ? t('sg.marke.clan') : t('sg.marke.freund')}
            title={marke === 'clan' ? t('sg.marke.clanLang') : t('sg.marke.freund')}
          />
        )}
      </span>
      <span className="sg-freund-text">
        {/* Der Name in einer eigenen Spanne: Als bloßer Text im Flex-`strong` ließ er sich nicht
            kürzen, und ein Name ohne Leerzeichen lief über den Kartenrand und in den Knopf daneben. */}
        <strong>
          <span className="sg-freund-name" title={f.name}>
            {f.name}
          </span>
          {f.stufe > 0 && <b className="sg-stufe">{f.stufe}</b>}
        </strong>
        <small>{f.zeile}</small>
      </span>
      {rechts}
    </div>
  );
}

const wahlVon = (g: GruppenSicht): string => `${g.id} ${g.ziel ?? g.arena ?? g.modus.spiel}`;
/** Gruppe und Spiel, für die man in dieser Sicht zugesagt hat; sonst null. */
const zusageFuer = (g: GruppenSicht | null | undefined): string | null =>
  g?.mitglieder.find((m) => m.id === g.ich)?.bereit ? wahlVon(g) : null;

/** Nur der Raid kennt Teams. */
const zielTeam = (ziel: Gruppenziel, art: string | undefined): RaidTeamgroesse | undefined => (ziel === 'raid' ? raidTeam(art) : undefined);

/** Schuhkarton für eine Gruppe: gleiche Kennung = gleicher Raum; `chef` wird dort Gastgeber. Den Namen kennt die Seite selbst. */
const schuhkartonAdresse = (gruppe: string, nr: number, chef: boolean): string => `/schuhkarton?gruppe=${gruppe}.${nr}${chef ? '&chef=1' : ''}`;

/** Figuren, die der Raid als Modell hat (packages/client/public/raid/modelle); andere spielen als Kuh. */
const RAID_FIGUREN: readonly string[] = ['kuh', 'basis', 'astronaut', 'lebkuchen', 'rennfahrer', 'weihnacht'];

/** Adresse des Raids für eine Gruppe: gleiche Kennung = gleiches Team, Name und Figur aus der Lobby. */
function raidAdresse(gruppe: string, name?: string, figur?: string, teamgroesse?: string): string {
  const q = new URLSearchParams({ gruppe });
  // Teamgröße aus dem Modus-Blatt (Robin, 20.12.2026: „so wie sonst einstellen“) — der Raid fragt dann nicht mehr.
  q.set('modus', raidTeam(teamgroesse));
  if (name) q.set('name', name.slice(0, 20));
  if (figur && RAID_FIGUREN.includes(figur)) q.set('skin', figur);
  return `/raid/?${q.toString()}`;
}

function EinladenBlatt({
  freunde,
  clan,
  eingeladen,
  voll,
  inGruppe,
  onLaden,
  code,
  onTeilen,
  onCode,
  onZu,
}: {
  freunde: readonly Freund[];
  /** Mitglieder des eigenen Clans, die (noch) keine Freunde sind — einladen darf man sie wie Freunde. */
  clan: { name: string; mitglieder: readonly Freund[] } | null;
  eingeladen: ReadonlySet<string>;
  voll: boolean;
  /** Schon mit anderen zusammen — dann fragt das Codefeld vor dem Wechsel. */
  inGruppe: boolean;
  onLaden: (f: Freund) => void;
  /** Code der Gruppe — `null`, solange es keine gibt (dann macht „Teilen“ eine auf). */
  code: string | null;
  onTeilen: (nurCode: boolean) => void;
  /** Einen Code eingeben, den jemand anderes geteilt hat. */
  onCode: (code: string) => void;
  onZu: () => void;
}): React.JSX.Element {
  // EINE Liste statt Abschnitten (Robin, 29.11.2026): Freunde online, Clan online, Freunde offline,
  // Clan offline. Woher man jemanden kennt, zeigt die Marke am Bild.
  const an = (f: Freund): boolean => f.status !== 'offline';
  const clanLeute = clan?.mitglieder ?? [];
  const liste: { f: Freund; marke: 'freund' | 'clan' }[] = [
    ...freunde.filter(an).map((f) => ({ f, marke: 'freund' as const })),
    ...clanLeute.filter(an).map((f) => ({ f, marke: 'clan' as const })),
    ...freunde.filter((f) => !an(f)).map((f) => ({ f, marke: 'freund' as const })),
    ...clanLeute.filter((f) => !an(f)).map((f) => ({ f, marke: 'clan' as const })),
  ];
  // Offline: rechts nichts — „Offline“ steht schon in der Zeile unter dem Namen, ein zweites Mal war doppelt.
  const knopf = (f: Freund): React.ReactNode =>
    eingeladen.has(f.id) ? (
      <span className="sg-eingeladen">{t('sg.laden.eingeladen')}</span>
    ) : f.status === 'offline' ? null : (
      <button type="button" className="sg-gold sg-klein" onClick={() => onLaden(f)} disabled={voll}>
        {t('sg.einladen')}
      </button>
    );
  return (
    <Ueberlage>
      <div className="sg-seite" role="dialog" aria-label={t('sg.laden.aria')}>
        <header className="sg-seite-kopf">
          <button type="button" className="sg-zurueck" onClick={onZu} aria-label={t('sg.zurueck')}>
            <Pfeil />
          </button>
          <h2>{t('sg.einladen')}</h2>
        </header>
        <div className="sg-seite-inhalt">
          {voll && <p className="sg-zettel">{t('sg.laden.voll')}</p>}
          {/* Wie auf der Freundesseite: ein Banner für Link und Code (für alle, die keine Freunde sind). */}
          <div className="sg-banner">
            <span>
              <strong>{t('sg.freunde.einladen')}</strong>
              <small>{t('sg.laden.perLinkOderCode')}</small>
            </span>
            <span className="sg-banner-knoepfe">
              <button type="button" className="sg-gold sg-klein" onClick={() => onTeilen(false)}>
                {t('sg.teilen')}
              </button>
              <button type="button" className="sg-holz sg-klein" onClick={() => onTeilen(true)}>
                {code ? tf('sg.code.mit', { code }) : t('sg.code')}
              </button>
            </span>
          </div>
          {/* Direkt unter „Dein Code“: Ganz unten fand ihn niemand, bei 25 Clan-Mitgliedern (Tom, 27.12.2026). */}
          <GruppencodeFeld inGruppe={inGruppe} onCode={onCode} />
          {liste.length === 0 && (
            <p className="sg-zettel">
              {clan ? t('sg.laden.niemandClan') : t('sg.laden.niemand')}
            </p>
          )}
          {liste.map(({ f, marke }) => (
            <FreundZeile key={`${marke}-${f.id}`} f={f} marke={clan ? marke : undefined} rechts={knopf(f)} />
          ))}
        </div>
        <img className="sg-seite-szene" src="/start/gruppe/postbote.webp" alt="" />
      </div>
    </Ueberlage>
  );
}

function EmoteRad({
  figur,
  teile,
  echt,
  onEmote,
  onShop,
  onZu,
}: {
  /** Der eigene Pinguin — das Rad zeigt jedes Emote an ihm. */
  figur: Figur;
  /** Was er trägt, damit das Rad ihn so zeigt wie die Bühne. */
  teile: readonly Teil[];
  /** Echt: Besitz und Kauf gehen an den Server (Katalog `lobbyemote`); Probe: nur ansehen. */
  echt: boolean;
  onEmote: (e: Emote) => void;
  onShop: () => void;
  onZu: () => void;
}): React.JSX.Element {
  const [gesperrt, setGesperrt] = useState<(typeof EMOTES)[number] | null>(null);
  const [besessen, setBesessen] = useState<ReadonlySet<string>>(new Set());
  const [kauft, setKauft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  // Eine Kaufantwort nach dem Schließen spielt kein Emote mehr ab (codex: sonst flöge der Schneeball später ungefragt).
  const offen = useRef(true);
  useEffect(
    () => () => {
      offen.current = false;
    },
    [],
  );
  // Welche Kauf-Emotes schon gehören: einmal beim Öffnen, nicht im Takt — das Rad ist selten offen.
  useEffect(() => {
    if (!echt) return;
    let lebt = true;
    api
      .shop()
      .then((laden) => lebt && setBesessen(new Set(laden.tischware.filter((w) => w.art === 'lobbyemote' && w.besessen).map((w) => w.wert))))
      .catch(() => undefined);
    return () => {
      lebt = false;
    };
  }, [echt]);
  const kaufen = (e: (typeof EMOTES)[number]): void => {
    setKauft(true);
    setFehler(null);
    api
      .buyItem(`lobbyemote-${e.emote}`, 'gems')
      .then(() => {
        if (!offen.current) return;
        setBesessen((alt) => new Set(alt).add(e.emote));
        setGesperrt(null);
        onEmote(e.emote);
      })
      .catch((f: unknown) => offen.current && setFehler(f instanceof ApiError ? t(f.messageKey) : t('sg.emote.fehler')))
      .finally(() => offen.current && setKauft(false));
  };
  // Kommt der Besitz erst nach dem Antippen an, ist das Schild „Kaufen“ hinfällig.
  const kaufSchild = gesperrt && !besessen.has(gesperrt.emote) ? gesperrt : null;
  return (
    <Ueberlage>
      <div className="sg-schleier sg-rad-schleier" onClick={onZu} role="presentation">
        <div className="sg-rad" role="dialog" aria-label={t('sg.emote.waehlen')} onClick={(e) => e.stopPropagation()}>
          {EMOTES.map((e, i) => {
            // Acht gemalte Felder (emote-rad.webp), das erste beginnt oben rechts von der Trennlinie.
            const winkel = -90 + 22.5 + i * 45;
            const zu = e.preis !== undefined && !besessen.has(e.emote);
            // Ohne Edelsteine (App) ist es hier nicht zu kaufen: Das gemalte Feld bleibt leer, wie das von „Mehr“.
            if (zu && !mitEdelsteinen()) return null;
            return (
              <button
                key={e.emote}
                type="button"
                className="sg-rad-feld"
                data-preis={zu || undefined}
                style={{ ['--w' as string]: `${winkel}deg` }}
                onClick={() => (zu ? setGesperrt(e) : onEmote(e.emote))}
              >
                <LobbyFigur figur={figur} teile={teile} emote={e.emote} hoehe="54px" standbild={0.45} />
                <span>{e.name}</span>
                {zu && (
                  <em>
                    <img src="/hub/symbol-edelstein.webp" alt="" /> {e.preis}
                  </em>
                )}
              </button>
            );
          })}
          {/* „Mehr“ führt in den Shop, darum wie der Knopf darunter nicht in der App. */}
          {!inApp && (
            <button type="button" className="sg-rad-feld sg-rad-mehr" style={{ ['--w' as string]: `${-90 + 22.5 + EMOTES.length * 45}deg` }} onClick={onShop}>
              <img src="/hub/symbol-edelstein.webp" alt="" />
              <span>{t('sg.emote.mehr')}</span>
            </button>
          )}
          <div className="sg-rad-mitte">{t('sg.emote.mitte')}</div>
        </div>
        <div className="sg-rad-fuss" onClick={(e) => e.stopPropagation()}>
          {kaufSchild ? (
            <div className="sg-zettel sg-rad-kauf">
              <strong>{kaufSchild.name}</strong>
              {fehler && <span>{fehler}</span>}
              {echt ? (
                <button type="button" className="sg-gold sg-klein" disabled={kauft} onClick={() => kaufen(kaufSchild)}>
                  {kauft ? t('sg.emote.kauft') : t('sg.emote.kaufen')} <img src="/hub/symbol-edelstein.webp" alt="" /> {kaufSchild.preis}
                </button>
              ) : (
                <span>{t('sg.emote.probe')}</span>
              )}
            </div>
          ) : (
            // Nicht in der App: Ihr Shop verkauft keine Emotes, der Knopf führte ins Leere (Apple Guideline 2.1).
            !inApp && (
              <button type="button" className="sg-gold" onClick={onShop}>
                {t('sg.emote.imShop')}
              </button>
            )
          )}
        </div>
      </div>
    </Ueberlage>
  );
}

function FreundeSeite({
  freunde,
  echt,
  verbunden,
  inGruppe,
  eingeladen,
  onLaden,
  onBeitreten,
  onLink,
  onZu,
}: {
  freunde: readonly Freund[];
  /** Zum Blatt „Einladen“ mit Link und Code — für alle, die (noch) keine Freunde sind. */
  onLink: () => void;
  /** Echt: Anfragen und Suche gehen an den Server; Probe: Beispiele. */
  echt: boolean;
  /** Der Server hat geantwortet. In der App ist die Seite schon vorher echt und lädt dann noch einmal. */
  verbunden: boolean;
  inGruppe: ReadonlySet<string>;
  eingeladen: ReadonlySet<string>;
  onLaden: (f: Freund) => void;
  onBeitreten: (f: Freund) => void;
  onZu: () => void;
}): React.JSX.Element {
  const [reiter, setReiter] = useState<'freunde' | 'anfragen' | 'neu'>('freunde');
  const [anfragen, setAnfragen] = useState<readonly { id: string; displayName: string }[]>([]);
  const [suche, setSuche] = useState('');
  const [treffer, setTreffer] = useState<readonly { id: string; displayName: string }[] | null>(null);
  const [suchFehler, setSuchFehler] = useState<string | null>(null);
  const [gesendet, setGesendet] = useState<ReadonlySet<string>>(new Set());
  const [hinweis, setHinweis] = useState<string | null>(null);

  const ladeAnfragen = useCallback(() => {
    if (!echt) {
      setAnfragen(
        (['jonas', 'luisa'] as const).map((id) => {
          const f = BEISPIEL_FREUNDE.find((x) => x.id === id)!;
          return { id: f.id, displayName: f.name };
        }),
      );
      return undefined;
    }
    // Lädt die Seite noch einmal, zählt die Antwort auf die erste Frage nicht mehr.
    let gilt = true;
    api
      .friends()
      .then((l) => gilt && setAnfragen(l.incoming))
      .catch(() => gilt && setAnfragen([]));
    return () => { gilt = false; };
  }, [echt, verbunden]);
  useEffect(ladeAnfragen, [ladeAnfragen]);

  // Namenssuche mit kurzer Pause, damit nicht jeder Buchstabe eine Anfrage wird.
  useEffect(() => {
    const q = suche.trim();
    setSuchFehler(null);
    if (!echt || q.length < 2) {
      setTreffer(null);
      return;
    }
    let gilt = true;
    const uhr = window.setTimeout(() => {
      api
        .searchPlayers(q)
        // Eine Antwort zu einem alten Suchwort kommt nicht mehr an.
        .then((t) => gilt && setTreffer(t))
        .catch((e: unknown) => {
          if (!gilt) return;
          setTreffer(null);
          setSuchFehler(e instanceof ApiError ? t(e.messageKey) : t('sg.meldung.verbindung'));
        });
    }, 300);
    return () => {
      gilt = false;
      window.clearTimeout(uhr);
    };
  }, [suche, echt, verbunden]);

  const sortiert = [...freunde].sort((a, b) => Number(a.status === 'offline') - Number(b.status === 'offline'));
  const knopf = (f: Freund): React.ReactNode => {
    if (inGruppe.has(f.id)) return <span className="sg-eingeladen">{t('sg.freunde.inGruppe')}</span>;
    if (f.status === 'offline') return null;
    if (f.status === 'gruppe' && !echt)
      return (
        <button type="button" className="sg-gruen sg-klein" onClick={() => onBeitreten({ ...f, name: f.name })}>
          {t('sg.beitreten')}
        </button>
      );
    if (f.status === 'spielt')
      return (
        <button type="button" className="sg-gruen sg-klein" disabled>
          {t('sg.freunde.spieltGerade')}
        </button>
      );
    if (eingeladen.has(f.id)) return <span className="sg-eingeladen">{t('sg.laden.eingeladen')}</span>;
    return (
      <button type="button" className="sg-gold sg-klein" onClick={() => onLaden(f)}>
        {t('sg.einladen')}
      </button>
    );
  };
  const alsFreund = (p: { id: string; displayName: string }, zeile: string): Freund => ({
    id: p.id,
    name: p.displayName,
    // Wer schon Freund ist, steht mit seinem Skin da; Fremde zeigen den Start-Pinguin (die Suche liefert keinen Skin).
    figur: freunde.find((f) => f.id === p.id)?.figur ?? 'basis',
    stufe: 0,
    status: 'hub',
    zeile,
  });

  return (
    <Ueberlage>
      <div className="sg-seite" role="dialog" aria-label={t('sg.freunde')}>
        <header className="sg-seite-kopf">
          <button type="button" className="sg-zurueck" onClick={onZu} aria-label={t('sg.zurueck')}>
            <Pfeil />
          </button>
          <h2>{t('sg.freunde')}</h2>
        </header>
        <div className="sg-chips sg-reiter">
          <button type="button" data-an={reiter === 'freunde' || undefined} onClick={() => setReiter('freunde')}>
            {tf('sg.freunde.reiter', { n: freunde.length })}
          </button>
          <button type="button" data-an={reiter === 'anfragen' || undefined} onClick={() => setReiter('anfragen')}>
            {t('sg.freunde.reiterAnfragen')} {anfragen.length > 0 && <b className="sg-zahl">{anfragen.length}</b>}
          </button>
          <button type="button" data-an={reiter === 'neu' || undefined} onClick={() => setReiter('neu')}>
            {t('sg.freunde.reiterNeu')}
          </button>
        </div>
        {/* Robin, 29.11.2026: keine leeren Flächen — wie im Entwurf füllen Banner, gemalte Zeilen und der Postbote unten die Seite, auch wenn sie leer ist. */}
        <div className="sg-seite-inhalt">
          {hinweis && <p className="sg-zettel">{hinweis}</p>}
          {reiter === 'freunde' && (
            <>
              <button type="button" className="sg-banner" onClick={onLink}>
                <span>
                  <strong>{t('sg.freunde.einladen')}</strong>
                  <small>{t('sg.freunde.perLink')}</small>
                </span>
                <b className="sg-gold sg-klein">{t('sg.teilen')}</b>
              </button>
              {sortiert.length === 0 && (
                <div className="sg-zettel">
                  <strong>{t('sg.freunde.keine')}</strong>
                  <span>{t('sg.freunde.keineText')}</span>
                  <button type="button" className="sg-gold sg-klein" onClick={() => setReiter('neu')}>
                    {t('sg.freunde.finden')}
                  </button>
                </div>
              )}
              {sortiert.map((f) => (
                <FreundZeile key={f.id} f={f} rechts={knopf(f)} />
              ))}
            </>
          )}
          {reiter === 'anfragen' && (
            <>
              {anfragen.length === 0 && (
                <div className="sg-zettel">
                  <strong>{t('sg.anfragen.keine')}</strong>
                  <span>{t('sg.anfragen.keineText')}</span>
                </div>
              )}
              {anfragen.map((p) => (
                <FreundZeile
                  key={p.id}
                  f={alsFreund(p, t('sg.anfragen.moechte'))}
                  umbruch
                  rechts={
                    <span className="sg-zwei-klein">
                      <button
                        type="button"
                        className="sg-gold sg-klein"
                        onClick={() =>
                          void (echt ? api.acceptFriend(p.id) : Promise.resolve()).then(() => {
                            setHinweis(tf('sg.anfragen.angenommen', { name: p.displayName }));
                            setAnfragen((alt) => alt.filter((x) => x.id !== p.id));
                          })
                        }
                      >
                        {t('sg.anfragen.annehmen')}
                      </button>
                      <button
                        type="button"
                        className="sg-holz sg-klein"
                        aria-label={t('sg.ablehnen')}
                        onClick={() =>
                          void (echt ? api.removeFriend(p.id) : Promise.resolve()).then(() => setAnfragen((alt) => alt.filter((x) => x.id !== p.id)))
                        }
                      >
                        <Kreuz />
                      </button>
                    </span>
                  }
                />
              ))}
            </>
          )}
          {reiter === 'neu' && (
            <div className="sg-neu">
              <Freundescode echt={echt} verbunden={verbunden} />
              <label className="sg-suchfeld">
                <Lupe />
                <input placeholder={t('sg.neu.nameSuchen')} value={suche} maxLength={60} onChange={(e) => setSuche(e.target.value)} aria-label={t('sg.neu.nameSuchen')} />
              </label>
              {!echt && <p className="sg-zettel">{t('sg.neu.probe')}</p>}
              {suchFehler && <p className="sg-zettel">{suchFehler}</p>}
              {treffer?.length === 0 && <p className="sg-zettel">{t('sg.neu.niemand')}</p>}
              {treffer?.map((p) => (
                <FreundZeile
                  key={p.id}
                  f={alsFreund(p, gesendet.has(p.id) ? t('sg.neu.gesendet') : t('sg.neu.spieler'))}
                  rechts={
                    freunde.some((f) => f.id === p.id) ? (
                      <span className="sg-eingeladen">{t('sg.neu.schonFreund')}</span>
                    ) : gesendet.has(p.id) ? (
                      <span className="sg-eingeladen">{t('sg.neu.gesendetKurz')}</span>
                    ) : (
                      <button
                        type="button"
                        className="sg-gold sg-klein"
                        onClick={() =>
                          void api
                            .requestFriend(p.id)
                            .then(() => setGesendet((alt) => new Set(alt).add(p.id)))
                            .catch(() => setHinweis(t('sg.neu.fehler')))
                        }
                      >
                        {t('sg.neu.anfragen')}
                      </button>
                    )
                  }
                />
              ))}
              <button type="button" className="sg-banner" onClick={onLink}>
                <span>
                  <strong>{t('sg.neu.nichtGefunden')}</strong>
                  <small>{t('sg.neu.schickLink')}</small>
                </span>
                <b className="sg-gold sg-klein">{t('sg.teilen')}</b>
              </button>
            </div>
          )}
        </div>
        <img className="sg-seite-szene" src="/start/gruppe/postbote.webp" alt="" />
      </div>
    </Ueberlage>
  );
}

function ProbeBlatt({
  onEinladung,
  onAuffuellen,
  onAllein,
  onZu,
}: {
  onEinladung: () => void;
  onAuffuellen: (n: number) => void;
  onAllein: () => void;
  onZu: () => void;
}): React.JSX.Element {
  // Die Adresse steht als <code> mitten im Satz — wo genau, entscheidet die Sprache über den Platzhalter.
  const alteSeite = t('sg.probe.alteSeite').split('{adresse}');
  return (
    <Unterblatt titel={t('sg.probe')} unter={t('sg.probe.unter')} onZu={onZu}>
      <div className="sg-probe-liste">
        <button type="button" className="sg-holz sg-breit" onClick={onEinladung}>
          {t('sg.probe.einladung')}
        </button>
        {[2, 4, 6, 8].map((n) => (
          <button key={n} type="button" className="sg-holz sg-breit" onClick={() => onAuffuellen(n)}>
            {tf('sg.probe.gruppe', { n })}
          </button>
        ))}
        <button type="button" className="sg-holz sg-breit" onClick={onAllein}>
          {t('sg.probe.allein')}
        </button>
        <p className="sg-leise">
          {alteSeite[0]}
          <code>?startseite=alt</code>
          {alteSeite[1]}
        </p>
      </div>
    </Unterblatt>
  );
}
