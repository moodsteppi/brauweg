import { useCallback, useEffect, useRef, useState } from 'react';

import { api, type Suchstand } from '../api';
import { Einladung } from '../minispiele/partykiste/Einladung';
import { AnfragenLeiste } from '../tisch/Anfragen';
import { AuswahlRaster } from '../hub';
import { useSpielarten } from '../spielarten/useSpielarten';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { FARBEN, GRAUTOENE, farbeVon, farbzahlAus } from '../minispiele/filler/farben';
import type { FillerAufgabe, FillerSicht, Variante } from '../minispiele/filler/sicht';
import { useAutoEndeAbspiel, zurueckgespult } from '../minispiele/filler/abspiel';
import { useSpielVorgabe } from '../spiel-vorgabe';
import { useTable } from '../useTable';
import { serverAdresse } from '../laufzeit';
import { HelleKopfzeile } from '../kopfzeile';
import { TurnClock } from '../tisch';
import { GastHinweis } from '../tisch/GastHinweis';
import { mitFett } from './ClanTeile';
import { HbBlatt, useRueckfrage } from './HbBlatt';
import { SpielAbschnitt, SpielRahmen, SpielWahl } from './SpielEinstieg';
import './spiel-einstieg-mini.css';

/**
 * Die Farbe von Filler im Hub: das Blau des Bretts (FARBEN[3]) — der
 * alte Suchknopf trug es schon. Es toent die gewaehlte Spielart und den Kopf;
 * der Hauptknopf bleibt gold (DESIGN.md, „Spieleinstieg").
 */
const AKZENT = '#35b4f0';

/**
 * Filler — Flaechenduell zu zweit, im Nebel.
 *
 * Ein Bildschirm mit zwei Gesichtern, wie bei Mememory: ohne Tisch das
 * Hauptmenue mit der Match-Suche, mit Tisch das Brett. Der Tisch wird HIER
 * gehalten und nicht ueber App.tsx geroutet — die Suche reicht ihre
 * Tischkennung mitten im Bildschirm nach, und ein Wechsel ueber zwei
 * Bildschirmzustaende hinweg waere ein Flackern.
 *
 * Arbeitsteilung mit dem Spielmodul: Der Bildschirm bildet KEINE Regel nach.
 * Welche Farben waehlbar sind, steht nicht hier, sondern kommt als
 * `sicht.farbe` vom Server — und was ein Feld traegt, weiss er nur, wenn die
 * Sicht es hergibt. Ein `null` in `sicht.feld` ist Nebel und wird grau
 * gezeichnet; der Client kennt die Farbe dahinter gar nicht.
 */

/*
 * Die Sicht des Moduls steht seit dem 06.09.2026 in
 * minispiele/filler/sicht.ts — zusammen mit der Spielart. Grund: Der Vertrag
 * unter src/vertrag/ haelt sie gegen die echte Modulsicht, und ein Import aus
 * DIESEM Bildschirm zoege React samt aller Bauteile in einen Test, der nur
 * Typen vergleicht.
 */

/*
 * HIER STAND BIS ZUM 07.09.2026 EIN REGELSATZ, wortgleich abgeschrieben von
 * DEFAULT_REGELN aus packages/game-filler/src/regeln.ts. Er ging als `config`
 * an `createTable` und an `sucheStarten` — und weil der Server eine
 * mitgeschickte `config` unveraendert als Regelsatz des Tisches festschreibt,
 * UEBERSTIMMTE die Abschrift das Modul. Als die Barrieren am 06.09.2026 von
 * fuenf auf zehn gingen, haette eine vergessene Zeile hier jeden echten Tisch
 * still mit fuenf laufen lassen; rot geworden waere nichts.
 *
 * Weg ist die Abschrift trotzdem nicht einfach so: Filler legt die gewaehlte
 * Spielart obendrauf und braucht deshalb den Rest des Regelsatzes. Der kommt
 * jetzt ueber `useSpielVorgabe('filler')` vom Server, vorab geholt beim
 * Aufbau des Menues. Warum vorab und warum ohne Ersatzzahl: siehe
 * src/spiel-vorgabe.ts.
 */

/**
 * Takt, in dem der Stand der Suche abgefragt wird.
 *
 * Eine Sekunde, weil daneben ein Countdown laeuft: Bei einem traegeren Takt
 * springt die Zahl. Der Abruf ist zugleich das Lebenszeichen an den Server —
 * hoert er auf, faellt man von selbst aus der Schlange (siehe
 * packages/server/src/suche/schlange.ts).
 */
const SUCH_TAKT_MS = 1000;

/**
 * Die vier Spielarten — EINE Quelle fuer die Reihenfolge.
 *
 * Bis zum 22.09.2026 stand die Liste viermal in dieser Datei (Schalter,
 * Wischfolge, Typwaechter, zwei Woerterbuecher). Eine fuenfte Spielart haette
 * an vier Stellen nachgetragen werden muessen, und die vergessene waere im
 * Schalter unsichtbar geblieben, obwohl sie sich wischen liesse. Alles
 * andere hier leitet ab; die Typpruefung darunter meldet, wenn `Variante`
 * aus sicht.ts eine Spielart kennt, die hier fehlt.
 *
 * Name und Beschreibung stehen seit der Uebersetzung (Projekt „BroweGGames
 * Language") im Woerterbuch, Bereich `filler`: `filler.spielart.<kennung>`
 * und `….text`. Der Schluessel haengt an der Kennung, also bleibt es bei
 * EINER Liste. Weil er zusammengesetzt ist, sieht ihn die Schluesselprobe
 * nicht — dafuer prueft `Filler.sprache.test.tsx` jede Spielart.
 */
const SPIELARTEN = [
  { kennung: 'nebel' },
  { kennung: 'klar' },
  { kennung: 'build' },
  { kennung: 'extreme' },
] as const satisfies readonly { kennung: Variante }[];
// Fehlt eine Spielart in der Liste, ist dieser Typ nicht `never` und die Zeile uebersetzt nicht.
const _alleSpielartenErfasst: Exclude<Variante, (typeof SPIELARTEN)[number]['kennung']> extends never
  ? true
  : never = true;
void _alleSpielartenErfasst;

/** Die Reihenfolge der Spielarten — dieselbe wie im Raster, fuers Wischen. */
const SPIELART_FOLGE: readonly Variante[] = SPIELARTEN.map((s) => s.kennung);
/*
 * Name und Satz einer Spielart. Funktionen und keine Tabellen wie bis zur
 * Uebersetzung: Eine Tabelle waere beim Laden der Datei in der Sprache von
 * damals ausgefuellt und schaltete beim Sprachwechsel nicht mit um.
 */
function varianteName(v: Variante): string {
  return t(`filler.spielart.${v}`);
}
function varianteText(v: Variante): string {
  return t(`filler.spielart.${v}.text`);
}

/** Spielarten mit Mauern. Muss zu mitBarrieren in regeln.ts passen. */
function mitMauern(v: Variante): boolean {
  return v === 'build' || v === 'extreme';
}

/*
 * HIER STAND BIS ZUM 23.09.2026 `farbenFuer`: Der Bildschirm setzte in Extreme
 * selbst `farben: 7` in den Regelsatz, weil die Vorgabe des Moduls nur EINE
 * Farbzahl fuer alle Spielarten kannte. Jetzt leitet das Modul sie aus der
 * Spielart ab (`farbzahl` in packages/game-filler/src/regeln.ts), und hier
 * wird sie nur noch gelesen (`farbzahlAus`).
 */

/**
 * Die zuletzt gewaehlte Spielart ueberlebt das Schliessen.
 *
 * Wer einmal offen spielen wollte, will es beim naechsten Mal meistens wieder
 * — und muesste den Schalter sonst jedes Mal neu suchen. Im Browser des
 * Spielers, nicht auf dem Server: Es ist eine Bequemlichkeit und kein Besitz.
 */
const VARIANTE_SCHLUESSEL = 'filler.variante';

function istVariante(wert: unknown): wert is Variante {
  return SPIELART_FOLGE.includes(wert as Variante);
}

function gelesenevariante(): Variante {
  try {
    const wert = localStorage.getItem(VARIANTE_SCHLUESSEL);
    return istVariante(wert) ? wert : 'nebel';
  } catch {
    // Privates Fenster, gesperrte Seitendaten: Dann eben die Vorgabe.
    return 'nebel';
  }
}

type Wischrichtung = 'links' | 'rechts';

/** Die Wahl merken. Im Browser des Spielers, nicht auf dem Server: Bequemlichkeit, kein Besitz. */
function merkeVariante(v: Variante): void {
  try {
    localStorage.setItem(VARIANTE_SCHLUESSEL, v);
  } catch {
    /* Gesperrte Seitendaten. Die Wahl gilt trotzdem — nur eben nicht morgen. */
  }
}

/**
 * Die Besetzung eines Extreme-Tisches: 1v1 oder 1v1v1v1 (Wunsch Niklas,
 * 21.11.2026). Nur eine VORWAHL fuer den naechsten Tisch, wie die Spielart —
 * ob ein Tisch zu viert spielt, steht danach in der Sicht (`sicht.punkte`
 * hat dann vier Eintraege), nicht hier.
 *
 * Ob eine Spielart vier Sitze ueberhaupt kann, entscheidet das Modul
 * (`SITZE_JE_SPIELART` in packages/game-filler/src/regeln.ts) und prueft es
 * beim Tischbau. Der Bildschirm bietet die Wahl nur in Extreme an und faellt
 * sonst auf zwei zurueck — wer im Nebel einen Vierertisch bestellte, bekaeme
 * vom Server nur einen Fehler.
 */
type Besetzung = 2 | 4;
const BESETZUNG_SCHLUESSEL = 'filler.besetzung';

function gelesenebesetzung(): Besetzung {
  try {
    return localStorage.getItem(BESETZUNG_SCHLUESSEL) === '4' ? 4 : 2;
  } catch {
    return 2;
  }
}

function merkeBesetzung(b: Besetzung): void {
  try {
    localStorage.setItem(BESETZUNG_SCHLUESSEL, String(b));
  } catch {
    /* Gesperrte Seitendaten: Die Wahl gilt trotzdem, nur nicht morgen. */
  }
}

/** Sitze des naechsten Tisches: vier nur in Extreme, sonst zwei. */
function sitzzahlFuer(variante: Variante, besetzung: Besetzung): Besetzung {
  return variante === 'extreme' ? besetzung : 2;
}

/**
 * Wischen nach links oder rechts ueber einer Flaeche, wie im Heim von
 * Mememory — nur dass hier keine Seite faehrt, sondern die Spielart
 * wechselt. Eigene Fingerrechnung statt Rollflaeche, weil das Menue
 * senkrecht rollen koennen muss und die Knoepfe darauf klickbar bleiben.
 *
 * Erkannt wird ein Wisch, sobald der Finger 40 px zur Seite gegangen ist und
 * dabei deutlich mehr zur Seite als nach oben oder unten — sonst faengt
 * jedes Rollen des Menues eine Spielart mit. Ausgeloest wird EINMAL je
 * Fingerauflage; der Klick, der am Ende eines Wischs auf einem Knopf
 * landen wuerde, wird in der Fangphase geschluckt (`onClickCapture`), sonst
 * oeffnete ein Wisch ueber "Online Match suchen" die Suche.
 *
 * `touch-action: pan-y` an der Flaeche (styles.css) sorgt dafuer, dass der
 * Browser senkrechtes Rollen behaelt und waagerechte Bewegungen als
 * Zeigerereignisse durchreicht, statt sie mit `pointercancel` abzubrechen.
 */
function useWischen(onWisch: (richtung: Wischrichtung) => void): {
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: (e: React.PointerEvent) => void;
  onPointerCancel: (e: React.PointerEvent) => void;
  onClickCapture: (e: React.MouseEvent) => void;
} {
  const beiWischRef = useRef(onWisch);
  beiWischRef.current = onWisch;
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const gewischt = useRef(false);

  const onPointerDown = useCallback((e: React.PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    gewischt.current = false;
  }, []);
  const onPointerMove = useCallback((e: React.PointerEvent): void => {
    const s = start.current;
    if (!s || s.id !== e.pointerId || gewischt.current) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    gewischt.current = true;
    beiWischRef.current(dx < 0 ? 'links' : 'rechts');
  }, []);
  const ende = useCallback((e: React.PointerEvent): void => {
    if (start.current?.id === e.pointerId) start.current = null;
  }, []);
  const onClickCapture = useCallback((e: React.MouseEvent): void => {
    if (!gewischt.current) return;
    gewischt.current = false;
    e.preventDefault();
    e.stopPropagation();
  }, []);
  return { onPointerDown, onPointerMove, onPointerUp: ende, onPointerCancel: ende, onClickCapture };
}

/*
 * FARBEN, GRAUTOENE und farbeVon liegen seit dem 04.09.2026 in
 * minispiele/filler/farben.ts, weil das bewegte Banner der Spielauswahl
 * dieselben Werte braucht — ein zweiter Satz liefe auseinander.
 */

/**
 * Farben, auf denen weisse Schrift nicht mehr lesbar ist.
 *
 * Ausgezaehlt und nicht gerechnet: Es sind sechs feste Werte, und eine
 * Helligkeitsformel im Client waere eine Zeile, die bei jedem Rendern dasselbe
 * Ergebnis ausrechnet.
 */
const DUNKLE_SCHRIFT = new Set([1, 2]);

/** Kantenschluessel wie im Modul: kleinerer Platz zuerst. */
function kante(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/** Die vier Seiten eines Feldes, in der Reihenfolge oben, rechts, unten, links. */
const SEITEN = ['oben', 'rechts', 'unten', 'links'] as const;
type Seite = (typeof SEITEN)[number];

function nachbarAn(
  platz: number,
  seite: Seite,
  spalten: number,
  zeilen: number,
): number | null {
  const x = platz % spalten;
  const y = Math.floor(platz / spalten);
  if (seite === 'oben') return y > 0 ? platz - spalten : null;
  if (seite === 'unten') return y < zeilen - 1 ? platz + spalten : null;
  if (seite === 'links') return x > 0 ? platz - 1 : null;
  return x < spalten - 1 ? platz + 1 : null;
}

/** Die Innenschatten-Kante fuer eine Seite. Dicke in Pixeln. */
const KANTENSCHATTEN: Record<Seite, (dick: number, farbe: string) => string> = {
  oben: (d, f) => `inset 0 ${d}px 0 ${f}`,
  unten: (d, f) => `inset 0 -${d}px 0 ${f}`,
  links: (d, f) => `inset ${d}px 0 0 ${f}`,
  rechts: (d, f) => `inset -${d}px 0 0 ${f}`,
};

/**
 * Spiegelung des Bretts je Sitz, damit die eigene Startecke unten links liegt
 * (siehe `platzVon` im Brett). Die Ecken selbst stehen in startEcke im
 * Modul; hier steht nur, wie man sie nach unten links BEWEGT. Sitz 0 und
 * Zuschauer (-1) bleiben, wie sie sind.
 */
const SPIEGEL_JE_SITZ: Record<number, { x: boolean; y: boolean }> = {
  1: { x: true, y: true },
  2: { x: false, y: true },
  3: { x: true, y: false },
};

export function Filler({
  startTisch,
  onBack,
}: {
  /** Tisch aus dem "Weiterspielen" des Hubs. Sonst faengt alles im Menue an. */
  startTisch?: string | null;
  onBack: () => void;
}): React.JSX.Element {
  const [tischId, setTischId] = useState<string | null>(startTisch ?? null);
  /** Stand der Mitspielersuche. `null` heisst: es wird nicht gesucht. */
  const [suchstand, setSuchstand] = useState<Suchstand | null>(null);
  /** Ein Knopf ist gedrueckt, die Antwort steht noch aus. */
  const [sucht, setSucht] = useState(false);
  const [aktiv, setAktiv] = useState<number | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [regelnOffen, setRegelnOffen] = useState(false);
  /**
   * Die Spielart, mit der gesucht bzw. der Bot-Tisch aufgemacht wird.
   *
   * Sie ist eine Vorwahl fuer den naechsten Tisch und NICHT der Zustand des
   * laufenden: Was am Tisch gilt, steht in `sicht.variante` und kommt vom
   * Server. Wer das verwechselt, baut einen Schalter, der mitten in der Partie
   * den Nebel abzuschalten scheint und nichts tut.
   *
   * Seit dem 06.09.2026 abends gilt sie wieder fuer BEIDE Knoepfe: Die
   * Suchschlange fuehrt je Spielart einen Topf. Deshalb steht der Schalter
   * wieder ueber beiden.
   */
  const [variante, setVariante] = useState<Variante>(gelesenevariante);
  /** 1v1 oder 1v1v1v1 — siehe `Besetzung`. Gilt nur in Extreme. */
  const [besetzung, setBesetzung] = useState<Besetzung>(gelesenebesetzung);
  const waehleBesetzung = useCallback((b: Besetzung): void => {
    merkeBesetzung(b);
    setBesetzung(b);
  }, []);
  const sitzzahl = sitzzahlFuer(variante, besetzung);
  /**
   * Aus welcher Richtung die neue Spielart hereinkommt — fuer die kurze
   * Bewegung der Beschreibung unter dem Raster. Null beim ersten Aufbau: Da soll
   * nichts fahren.
   */
  const [wischRichtung, setWischRichtung] = useState<Wischrichtung | null>(null);
  // Als Ref, damit waehleVariante stabil bleibt und trotzdem den aktuellen
  // Stand kennt — ohne Nebenwirkungen in einem State-Updater.
  const varianteRef = useRef(variante);
  varianteRef.current = variante;
  const waehleVariante = useCallback((ziel: Variante): void => {
    const alt = varianteRef.current;
    if (ziel === alt) return;
    setWischRichtung(SPIELART_FOLGE.indexOf(ziel) > SPIELART_FOLGE.indexOf(alt) ? 'links' : 'rechts');
    merkeVariante(ziel);
    setVariante(ziel);
  }, []);
  const wischen = useWischen((richtung) => {
    const nr = SPIELART_FOLGE.indexOf(variante);
    // Kein Umlauf: Am Rand bleibt es stehen, wie eine Rollflaeche auch.
    const ziel = SPIELART_FOLGE[richtung === 'links' ? nr + 1 : nr - 1];
    if (ziel) waehleVariante(ziel);
  });

  /*
   * Der Regelsatz des Moduls, vorab beim Server geholt. Die gewaehlte
   * Spielart legt sich darauf; abgeschrieben wird nichts mehr.
   */
  const { holen: holeVorgabe, vorgabe } = useSpielVorgabe('filler');

  /*
   * Seit dem 28.11.2026 stehen die vier Spielarten auch als
   * `GameMeta.spielarten` im Modul. Der Regelsatz einer Spielart kommt dann
   * fertig von dort; die Vorgabe mit `variante` darauf bleibt der Rueckfall,
   * solange die Antwort fehlt — dasselbe Ergebnis, nur selbst gelegt.
   * Gezeichnet wird weiter das Vorschaubrett, Reihenfolge und Wischen bleiben
   * an `SPIELARTEN` hier (vertrag/spielarten.test.ts haelt beide gleich).
   */
  const { spielarten } = useSpielarten('filler');
  const regelsatzFuer = useCallback(
    async (v: Variante): Promise<Record<string, unknown>> =>
      spielarten?.find((art) => art.id === v)?.config ?? { ...(await holeVorgabe()), variante: v },
    [spielarten, holeVorgabe],
  );

  const tisch = useTable<FillerSicht>(tischId, 'filler');
  const sicht = tisch.view?.view ?? null;
  /**
   * Der eigene Sitz — als Zuschauer bewusst -1 und nicht 0.
   *
   * Ein Zuschauer sitzt nirgends. Mit 0 bekaeme er "Du bist dran" angezeigt
   * und saehe eine Farbauswahl, die der Server ihm ohnehin abwiese.
   */
  const eigenerSitz = sicht?.zuschauer ? -1 : (sicht?.ich ?? tisch.view?.seat ?? 0);

  // -------------------------------------------------------------------------
  // Match-Suche
  // -------------------------------------------------------------------------

  /**
   * Einen Gegner finden — seit dem 06.09.2026 ueber die Suchschlange des
   * Servers und nicht mehr ueber die Tischliste.
   *
   * Der alte Weg (offenen Tisch suchen, sonst selbst einen aufmachen, und ein
   * Wettrennen zweier gleichzeitig aufgemachter Tische per Kennungsvergleich
   * im 2,5-Sekunden-Takt aufloesen) ist damit weg. Er konnte zwei Menschen in
   * zwei getrennten Tischen festsetzen, und vor allem hatte er kein Ende: Wer
   * als Einziger suchte, wartete bis zum Verfall seines Tisches. Jetzt sammelt
   * der Server 30 Sekunden lang, setzt danach alle Gefundenen an EINEN Tisch
   * und fuellt den Rest mit Bots — bei zwei Sitzen also hoechstens einen.
   *
   * Seit dem 23.11.2026 mit der Sitzzahl: Zu viert (Extreme) steht man in
   * einem eigenen Topf, getrennt von der Suche zu zweit, und nach Ablauf
   * fuellen bis zu drei Bots auf. Ob die Zahl geht, prueft der Server.
   */
  const starteSuche = useCallback(async (): Promise<void> => {
    setFehler(null);
    setSucht(true);
    try {
      const stand = await api.sucheStarten('filler', await regelsatzFuer(variante), sitzzahl);
      if (stand.tischId) setTischId(stand.tischId);
      else setSuchstand(stand);
    } catch {
      setFehler(t('filler.fehler.suche'));
    } finally {
      setSucht(false);
    }
  }, [regelsatzFuer, variante, sitzzahl]);

  /**
   * Nachfragen, solange gesucht wird.
   *
   * Abhaengig ist der Effekt vom SCHLUESSEL `suchstand !== null` und nicht vom
   * Objekt: Er setzt bei jedem Takt einen neuen Stand, und mit dem Objekt in
   * der Liste raeumte er dabei jedes Mal seinen eigenen Zeitgeber ab (siehe
   * CLAUDE.md).
   */
  const suchtGerade = suchstand !== null;
  useEffect(() => {
    if (!suchtGerade) return;
    let lebt = true;
    const frage = (): void => {
      void api
        .sucheStand('filler')
        .then((stand) => {
          if (!lebt) return;
          if (stand.tischId) {
            // Ohne Rueckfrage hinueber: Wer 30 Sekunden gewartet hat, will
            // spielen und keinen zweiten Knopf.
            setSuchstand(null);
            setTischId(stand.tischId);
            return;
          }
          if (!stand.sucht) {
            // Die Schlange kennt uns nicht mehr — etwa nach einem Neustart des
            // Servers. Lieber ehrlich melden als stumm weiterdrehen.
            setSuchstand(null);
            setFehler(t('filler.fehler.sucheBeendet'));
            return;
          }
          setSuchstand(stand);
        })
        .catch(() => {
          /* Ein einzelner Fehlversuch ist kein Abbruch: Der Server wirft uns
             erst nach mehreren stillen Sekunden aus der Schlange. */
        });
    };
    const takt = window.setInterval(frage, SUCH_TAKT_MS);
    return () => {
      lebt = false;
      window.clearInterval(takt);
    };
  }, [suchtGerade]);

  /**
   * Den Bildschirm verlassen heisst die Suche verlassen.
   *
   * Ohne das stuende man nach dem Weggehen noch bis zu acht Sekunden in der
   * Schlange und wuerde womoeglich an einen Tisch gesetzt, den niemand mehr
   * ansieht.
   */
  const suchtRef = useRef(false);
  suchtRef.current = suchtGerade;
  useEffect(
    () => () => {
      if (suchtRef.current) void api.sucheAbbrechen('filler').catch(() => {});
    },
    [],
  );

  const brichSucheAb = useCallback((): void => {
    setSuchstand(null);
    void api.sucheAbbrechen('filler').catch(() => {});
  }, []);

  /**
   * Einen Tisch gegen den Computer aufmachen — zu viert ein Mensch und drei
   * Bots.
   *
   * `fillWithBots` besetzt die freien Plaetze; `on_request` haelt den Tisch
   * aus der Lobbyliste heraus. Beides wie bei Mememory und Easy Poker, und aus
   * demselben Grund: Ein Bot-Tisch in der oeffentlichen Liste faengt genau die
   * Leute ab, die gerade einen Menschen suchen.
   *
   * Mit `bots: false` ist es der Freunde-Tisch (nur zu viert): dieselbe
   * Abschottung, aber die Plaetze bleiben frei. Wer dazukommt, kommt ueber die
   * Einladung (Code, Link, QR); was danach noch frei ist, fuellt man im
   * Wartebereich mit Bots. Los geht es, wie an jedem Tisch der Plattform, von
   * selbst, sobald der letzte Platz besetzt ist — mit weniger als vier
   * beginnt keine Partie, weil `validateConfig` drei Sitze abweist.
   */
  const starteTisch = useCallback(
    async (bots: boolean): Promise<void> => {
      setFehler(null);
      setSucht(true);
      try {
        const { id } = await api.createTable({
          gameId: 'filler',
          config: await regelsatzFuer(variante),
          seats: bots ? sitzzahl : 4,
          rounds: 1,
          visibility: 'on_request',
          fillWithBots: bots,
        });
        setTischId(id);
      } catch {
        setFehler(t('filler.fehler.tisch'));
      } finally {
        setSucht(false);
      }
    },
    [regelsatzFuer, variante, sitzzahl],
  );
  const starteBot = useCallback((): Promise<void> => starteTisch(true), [starteTisch]);
  const starteFreunde = useCallback((): Promise<void> => starteTisch(false), [starteTisch]);

  const brichAb = useCallback((): void => {
    const id = tischId;
    setSucht(false);
    setTischId(null);
    if (id) void api.leaveTable(id).catch(() => {});
  }, [tischId]);

  /**
   * Zurueck zur Spielauswahl — und dem Server sagen, dass man weg ist.
   *
   * Kein `await`: Zurueck geht es sofort. Ob der Tisch dabei geschlossen wird,
   * entscheidet der Server und nicht der Client.
   */
  const verlasseUndZurueck = useCallback((): void => {
    const id = tischId;
    if (id) void api.leaveTable(id).catch(() => {});
    onBack();
  }, [tischId, onBack]);

  // Auch im Wartebereich weiterzaehlen: Dort steht die Zahl noch einmal, und
  // eine eingefrorene Null waehrend der Suche sieht aus, als suchte man allein.
  useEffect(() => {
    if (sicht) return;
    let lebt = true;
    const hole = (): void => {
      void api
        .aktiveSpieler('filler')
        .then((antwort) => {
          if (lebt) setAktiv(antwort.aktiv);
        })
        .catch(() => {
          /* Die Zahl ist Beiwerk. Ein Fehlversuch darf das Menue nicht stoeren. */
        });
    };
    hole();
    const takt = window.setInterval(hole, 5000);
    return () => {
      lebt = false;
      window.clearInterval(takt);
    };
  }, [sicht !== null]);

  /*
   * Die eigene Kontokennung — nur, um im Vierer-Wartebereich den eigenen
   * Platz mit „Du" zu beschriften. Die Tischnachricht nennt Konten, aber
   * nicht, welches davon man selbst ist; die Sicht, die es wuesste, gibt es
   * vor dem Start noch nicht. Am Schluessel `tischId` und nicht an der
   * Tischnachricht, sonst fragte jeder Serverfunk neu. Nur, solange ein
   * Vierertisch wartet: Zu zweit braucht es die Kennung nicht, und eine
   * Anfrage je Partie, deren Antwort niemand liest, ist bloss Last.
   */
  const viererWartet =
    !sicht && tisch.table?.status === 'waiting' && (tisch.table?.seats.length ?? 0) > 2;
  const [ichKennung, setIchKennung] = useState<string | null>(null);
  useEffect(() => {
    if (!tischId || !viererWartet) return;
    let lebt = true;
    void api
      .me()
      .then((m) => {
        if (lebt) setIchKennung(m.id);
      })
      .catch(() => {
        /* Ohne Kennung steht am eigenen Platz eben der Name. */
      });
    return () => {
      lebt = false;
    };
  }, [tischId, viererWartet]);

  // -------------------------------------------------------------------------
  // Ziehen
  // -------------------------------------------------------------------------

  /**
   * Die Farbe, die ich gerade angetippt habe — samt der Revision, die dabei
   * galt.
   *
   * Sie sperrt die Auswahl, bis der Server geantwortet hat. Ohne diese Sperre
   * setzt ein zweiter Tipp im selben Moment einen zweiten Zug ab, den der
   * Server als "nicht am Zug" abweist — und der Spieler sieht einen Fehler
   * fuer etwas, das er richtig gemacht hat.
   */
  const [getippt, setGetippt] = useState<{ farbe: number; revision: number } | null>(null);
  const revision = tisch.view?.revision ?? -1;
  useEffect(() => {
    setGetippt((alt) => (alt && revision > alt.revision ? null : alt));
  }, [revision]);

  const binDran = sicht !== null && !sicht.fertig && sicht.dran === eigenerSitz && eigenerSitz >= 0;

  const waehle = useCallback(
    (farbe: number): void => {
      if (!binDran || getippt) return;
      setGetippt({ farbe, revision });
      tisch.send({ typ: 'faerben', farbe });
    },
    [binDran, getippt, revision, tisch],
  );

  /**
   * Eine Mauer setzen.
   *
   * Dieselbe Sperre wie beim Faerben: Bis der Server geantwortet hat, geht
   * kein zweiter Zug raus. `getippt` traegt dafuer die -1 — es gibt keine
   * Farbe mit dieser Nummer, also kann die Palette sie nie hervorheben, und
   * die Sperre gilt trotzdem.
   */
  const setzeBarriere = useCallback(
    (von: number, nach: number): void => {
      if (!binDran || getippt) return;
      setGetippt({ farbe: -1, revision });
      tisch.send({ typ: 'barriere', von, nach });
    },
    [binDran, getippt, revision, tisch],
  );

  // -------------------------------------------------------------------------
  // Mitspieler suchen
  // -------------------------------------------------------------------------

  /** Unter den Knoepfen im Fuss: wie viele gerade spielen. */
  const spiel = t('game.filler');
  const spielerZeile = (
    <p className="hb-klein">
      {aktiv === null
        ? tf('filler.spielerGerade.mehr', { n: '…', spiel })
        : tn('filler.spielerGerade', aktiv, { spiel })}
    </p>
  );

  if (!tischId && suchstand) {
    const sekunden = Math.ceil(suchstand.restMs / 1000);
    const gefunden = suchstand.suchende;
    return (
      <SpielRahmen
        gameId="filler"
        titel={t('filler.suche.titel')}
        unter={tf(sitzzahl === 4 ? 'filler.menue.unterVier' : 'filler.menue.unter', {
          spielart: varianteName(variante),
        })}
        akzent={AKZENT}
        onBack={brichSucheAb}
        zurueckText={t('filler.suche.abbrechen')}
        fuss={
          <>
            <button type="button" className="hb-kn is-blau is-breit" onClick={brichSucheAb}>
              {t('filler.abbrechen')}
            </button>
            {spielerZeile}
          </>
        }
      >
        <div className="spe-warten">
          <p className="spe-countdown" aria-live="polite">
            {sekunden}
          </p>
          <p className="spe-text">
            {gefunden === 1
              ? t(sitzzahl === 4 ? 'filler.suche.alleinVier' : 'filler.suche.allein')
              : tn('filler.suche.gefunden', gefunden)}
          </p>
          <div className="spe-lauf" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      </SpielRahmen>
    );
  }

  // -------------------------------------------------------------------------
  // Menue
  // -------------------------------------------------------------------------

  if (!tischId) {
    /*
     * Der Spieleinstieg-Baukasten. Die Spielart steht ueber beiden Knoepfen, weil sie fuer beide gilt
     * (siehe `variante`); beide liegen deshalb im Fuss, die Suche in Gold.
     * Gewischt wird ueber dem ganzen Inhalt.
     */
    return (
      <SpielRahmen
        gameId="filler"
        titel={spiel}
        unter={tf(sitzzahl === 4 ? 'filler.menue.unterVier' : 'filler.menue.unter', {
          spielart: varianteName(variante),
        })}
        akzent={AKZENT}
        onBack={onBack}
        zurueckText={t('filler.zurueckZurSpielseite')}
        uebersicht="filler"
        fuss={
          sitzzahl === 4 ? (
            /*
             * Zu viert dieselbe Suche in Gold wie zu zweit (eigener Topf fuer
             * vier, siehe `schluessel` in packages/server/src/suche/
             * schlange.ts), darunter Freunde-Tisch und Bot-Tisch.
             */
            <>
              <button
                type="button"
                className="hb-kn is-gold is-haupt is-breit"
                onClick={() => void starteSuche()}
                disabled={sucht}
              >
                {t('filler.menue.suchen')}
              </button>
              <button
                type="button"
                className="hb-kn is-blau is-breit"
                onClick={() => void starteFreunde()}
                disabled={sucht}
              >
                {t('filler.menue.freunde')}
              </button>
              <button
                type="button"
                className="hb-kn is-blau is-breit"
                onClick={() => void starteBot()}
                disabled={sucht}
              >
                {t('filler.menue.bots')}
              </button>
              {spielerZeile}
            </>
          ) : (
            <>
              <button
                type="button"
                className="hb-kn is-gold is-haupt is-breit"
                onClick={() => void starteSuche()}
                disabled={sucht}
              >
                {t('filler.menue.suchen')}
              </button>
              <button
                type="button"
                className="hb-kn is-blau is-breit"
                onClick={() => void starteBot()}
                disabled={sucht}
              >
                {t('filler.menue.bot')}
              </button>
              {spielerZeile}
            </>
          )
        }
      >
        <div className="spe-wisch" data-wischbar="" {...wischen}>
          <p className="spe-text">{t('filler.menue.text')}</p>
          <div className="fl-probe spe-motiv" aria-hidden="true">
            {FARBEN.slice(0, farbzahlAus(vorgabe, variante)).map((farbe, i) => (
              <span key={i} style={{ background: farbe }} />
            ))}
          </div>
          {fehler && <p className="hb-fehler">{fehler}</p>}
          <SpielAbschnitt titel={t('filler.menue.spielart')}>
            <Spielartwahl
              wert={variante}
              onWahl={waehleVariante}
              richtung={wischRichtung}
              vorgabe={vorgabe}
            />
          </SpielAbschnitt>
          {variante === 'extreme' && (
            <SpielAbschnitt titel={t('filler.menue.besetzung')}>
              <SpielWahl<Besetzung>
                name={t('filler.menue.besetzung')}
                wert={besetzung}
                onWahl={waehleBesetzung}
                werte={[
                  { wert: 2, text: t('filler.besetzung.zwei'), unter: t('filler.besetzung.zwei.unter') },
                  { wert: 4, text: t('filler.besetzung.vier'), unter: t('filler.besetzung.vier.unter') },
                ]}
              />
              {besetzung === 4 && <p className="spe-text fl-vier-hinweis">{t('filler.menue.vierSuche')}</p>}
            </SpielAbschnitt>
          )}
          <SpielAbschnitt titel={t('filler.menue.anleitung')}>
            <div className="hb-liste">
              <button type="button" className="spe-zeile" onClick={() => setRegelnOffen(true)}>
                <span>
                  <strong>{tf('filler.menue.soSpieltMan', { spiel })}</strong>
                  <small>{t('filler.menue.anleitungUnter')}</small>
                </span>
                <span className="hb-pf" aria-hidden="true">
                  ›
                </span>
              </button>
            </div>
          </SpielAbschnitt>
        </div>
        {regelnOffen && (
          <HbBlatt titel={tf('filler.menue.soSpieltMan', { spiel })} onClose={() => setRegelnOffen(false)}>
            <div className="spe-regeltext">
              <Regeltext />
            </div>
          </HbBlatt>
        )}
      </SpielRahmen>
    );
  }

  // -------------------------------------------------------------------------
  // Tisch wird aufgebaut
  // -------------------------------------------------------------------------

  /*
   * Der Vierertisch wartet: Plaetze zeigen, Einladung, Bots setzen. Am
   * Zweiertisch braucht es das nicht — der Bot-Tisch ist sofort voll, und der
   * Tisch aus der Suche fuellt der Server selbst auf.
   */
  if (viererWartet && tisch.table) {
    const tabelle = tisch.table;
    return (
      <ViererWarten
        tischId={tabelle.tableId}
        sitze={tabelle.seats}
        ichKennung={ichKennung}
        onBot={tisch.addBot}
        onBotWeg={tisch.removeBot}
        onAuffuellen={() => {
          for (const platz of tabelle.seats) {
            if (!platz.accountId && !platz.isBot) tisch.addBot(platz.seat);
          }
        }}
        onAbbrechen={brichAb}
      />
    );
  }

  if (!sicht) {
    const besetzt = (tisch.table?.seats ?? []).filter((platz) => platz.accountId).length;
    // Ohne Spielart im Kopf: Der Tisch aus der Schlange traegt den Regelsatz
    // des Moduls, nicht den Schalter aus dem Menue — die Zeile haette dort
    // schlicht gelogen. Was gilt, steht am Brett (`sicht.variante`).
    return (
      <SpielRahmen
        gameId="filler"
        titel={t('filler.aufbau.titel')}
        unter={spiel}
        akzent={AKZENT}
        onBack={brichAb}
        zurueckText={t('filler.abbrechen')}
        fuss={
          <>
            <button type="button" className="hb-kn is-blau is-breit" onClick={brichAb}>
              {t('filler.abbrechen')}
            </button>
            {spielerZeile}
          </>
        }
      >
        <div className="spe-warten">
          <p className="spe-text">
            {tisch.status === 'open'
              ? tf('filler.aufbau.besetzt', { besetzt, sitze: tisch.table?.seats.length ?? 2 })
              : t('filler.aufbau.verbindung')}
          </p>
          <div className="spe-lauf" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <GastHinweis sitze={tisch.table?.seats ?? []} className="spe-text" />
        </div>
      </SpielRahmen>
    );
  }

  // -------------------------------------------------------------------------
  // Brett
  // -------------------------------------------------------------------------

  return (
    <Brett
      sicht={sicht}
      eigenerSitz={eigenerSitz}
      sitze={tisch.table?.seats ?? tisch.party?.seats ?? []}
      binDran={binDran}
      // Ob der Sitz AM ZUG ein Bot ist — zu viert sitzen Menschen und Bots
      // gemischt, und „Bot ist am Zug" waehrend ein Freund ueberlegt, waere
      // falsch. Zu zweit kommt dasselbe heraus wie frueher.
      gegenBot={(tisch.table?.seats ?? []).some((platz) => platz.isBot && platz.seat === sicht.dran)}
      getippt={getippt?.farbe ?? null}
      onWaehle={waehle}
      onBarriere={setzeBarriere}
      onZurueck={verlasseUndZurueck}
      // Die Frist kommt vom Server (Zugzeit des Moduls, `meta.zugzeitMs`);
      // gezeigt wird sie nur am eigenen Zug — die des Gegners ist keine
      // Auskunft, nach der jemand handeln koennte.
      frist={binDran ? (tisch.view?.turnDeadline ?? null) : null}
      onAufgeben={() => tisch.send({ typ: 'aufgeben' } satisfies FillerAufgabe)}
    />
  );
}

// ---------------------------------------------------------------------------
// Der Vierertisch wartet
// ---------------------------------------------------------------------------

/** Ein Platz am wartenden Tisch, wie ihn die Tischnachricht liefert. */
interface WartePlatz {
  seat: number;
  displayName: string | null;
  accountId: string | null;
  isBot: boolean;
  avatarUrl: string | null;
  /** Gastkonto — fuer den Hinweis, dass die Partie nicht gewertet wird. */
  gast?: boolean;
}

/**
 * Wartebereich eines Vierertisches (Extreme 1v1v1v1, seit dem 23.11.2026).
 *
 * Im Spieleinstieg und nicht im Kartentisch-Wartebereich (tisch/index.tsx),
 * weil der Rest von Filler auch dort steht — sonst sprang der Bildschirm
 * zwischen Menue und Brett einmal in ein ganz anderes Aussehen. Die Bausteine
 * sind trotzdem dieselben: `Einladung` (Code, Link, QR) und `AnfragenLeiste`.
 *
 * Bots setzt man je Platz oder alle auf einmal, so viele man will — auch
 * drei, dann ist es ein Bot-Tisch mit Einladung. Los geht es von selbst,
 * sobald der vierte Platz besetzt ist; einen Startknopf fuer weniger gibt es
 * nicht, weil das Modul zu dritt nicht spielt (SITZE_JE_SPIELART).
 */
export function ViererWarten({
  tischId,
  sitze,
  ichKennung,
  onBot,
  onBotWeg,
  onAuffuellen,
  onAbbrechen,
}: {
  tischId: string;
  sitze: readonly WartePlatz[];
  /** Eigene Kontokennung, fuer das „Du" — null, solange sie nicht da ist. */
  ichKennung: string | null;
  onBot: (sitz: number) => void;
  onBotWeg: (sitz: number) => void;
  onAuffuellen: () => void;
  onAbbrechen: () => void;
}): React.JSX.Element {
  /*
   * Plaetze, auf deren Bot-Knopf der Tisch noch nicht geantwortet hat. Bis die
   * neue Tischnachricht kommt, ist der Knopf gesperrt — sonst tippt man
   * doppelt, und der zweite Tipp landet als Fehler.
   */
  const [wartend, setWartend] = useState<ReadonlySet<number>>(new Set());
  const stand = sitze.map((p) => `${p.seat}:${p.isBot ? 'b' : p.accountId ? 'm' : '-'}`).join(',');
  useEffect(() => {
    setWartend(new Set());
  }, [stand]);
  const merke = (sitz: number): void => setWartend((alt) => new Set(alt).add(sitz));

  const frei = sitze.filter((p) => !p.accountId && !p.isBot);
  const besetzt = sitze.length - frei.length;
  const spiel = t('game.filler');
  return (
    <SpielRahmen
      gameId="filler"
      titel={t('filler.vierer.titel')}
      unter={`${spiel} · ${varianteName('extreme')}`}
      akzent={AKZENT}
      onBack={onAbbrechen}
      zurueckText={t('filler.abbrechen')}
      fuss={
        <>
          {frei.length > 0 && (
            <button
              type="button"
              className="hb-kn is-gold is-haupt is-breit"
              onClick={() => {
                for (const p of frei) merke(p.seat);
                onAuffuellen();
              }}
            >
              {t('filler.vierer.auffuellen')}
            </button>
          )}
          <button type="button" className="hb-kn is-blau is-breit" onClick={onAbbrechen}>
            {t('filler.abbrechen')}
          </button>
        </>
      }
    >
      <AnfragenLeiste tableId={tischId} />
      <Einladung spiel="filler" tischId={tischId} neu />
      <SpielAbschnitt
        titel={t('filler.vierer.plaetze')}
        zusatz={tf('filler.aufbau.besetzt', { besetzt, sitze: sitze.length })}
      >
        <ul className="fl-vierer-plaetze">
          {sitze.map((p) => {
            const ich = ichKennung !== null && p.accountId === ichKennung;
            const name = ich
              ? t('filler.vierer.du')
              : (p.displayName ?? (p.isBot ? t('filler.vierer.bot') : t('filler.vierer.frei')));
            const leer = !p.accountId && !p.isBot;
            return (
              <li key={p.seat} className="fl-vierer-platz" data-frei={leer ? '' : undefined} data-bot={p.isBot ? '' : undefined}>
                <span className="fl-avatar">
                  {p.avatarUrl ? (
                    <img src={serverAdresse(p.avatarUrl)} alt="" draggable={false} />
                  ) : (
                    <strong>{leer ? p.seat + 1 : (name[0] ?? '?').toUpperCase()}</strong>
                  )}
                </span>
                <span className="fl-vierer-name">{name}</span>
                {leer && (
                  <button
                    type="button"
                    className="fl-vierer-knopf"
                    disabled={wartend.has(p.seat)}
                    onClick={() => {
                      merke(p.seat);
                      onBot(p.seat);
                    }}
                  >
                    {t('filler.vierer.botSetzen')}
                  </button>
                )}
                {p.isBot && (
                  <button
                    type="button"
                    className="fl-vierer-knopf"
                    data-weg=""
                    disabled={wartend.has(p.seat)}
                    onClick={() => {
                      merke(p.seat);
                      onBotWeg(p.seat);
                    }}
                  >
                    {t('filler.vierer.botEntfernen')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="spe-text fl-vier-hinweis">{t('filler.vierer.start')}</p>
        <GastHinweis sitze={sitze} className="spe-text" />
      </SpielAbschnitt>
    </SpielRahmen>
  );
}

// ---------------------------------------------------------------------------
// Das Brett
// ---------------------------------------------------------------------------

interface SitzZeile {
  seat: number;
  displayName: string | null;
  avatarUrl: string | null;
  isBot: boolean;
}

export function Brett({
  sicht: gesendet,
  eigenerSitz,
  sitze,
  binDran,
  gegenBot,
  getippt,
  onWaehle,
  onBarriere,
  onZurueck,
  frist,
  onAufgeben,
}: {
  sicht: FillerSicht;
  eigenerSitz: number;
  sitze: readonly SitzZeile[];
  binDran: boolean;
  /** Am Tisch sitzt ein Bot. Der Wartetext heisst dann anders. */
  gegenBot: boolean;
  getippt: number | null;
  onWaehle: (farbe: number) => void;
  onBarriere: (von: number, nach: number) => void;
  onZurueck: () => void;
  /** Frist des eigenen Zugs, sonst null — dann steht keine Restzeit da. */
  frist: number | null;
  onAufgeben: () => void;
}): React.JSX.Element {
  /*
   * Das automatische Ende als Welle (seit dem 23.11.2026): Solange sie
   * laeuft, zeichnet das Brett die Sicht ZURUECKGESPULT auf die Felder, die
   * schon dran waren — Brett und Zaehler oben laufen so gemeinsam mit, und
   * alles darunter liest weiter einfach `sicht`. Was abgespielt wird, steht
   * allein in der Liste des Servers (minispiele/filler/abspiel.ts).
   */
  const abspiel = useAutoEndeAbspiel(gesendet.autoEnde);
  const sicht = abspiel === null ? gesendet : zurueckgespult(gesendet, abspiel);
  /** Platz -> Stelle in der Abspielliste, fuer das Aufleuchten. */
  const abspielStelle = new Map((gesendet.autoEnde ?? []).map((e, nr) => [e.platz, nr]));
  const [frage, rueckfrage] = useRueckfrage();
  /*
   * Aufgeben fragt nach, wie bei BroChess: Der Knopf liegt am Brettkopf, und
   * ein verirrter Daumen soll keine Partie beenden. Kein Zuschauer und keine
   * fertige Partie — dort gibt es nichts aufzugeben, und der Server wiese es
   * ohnehin ab.
   */
  /*
   * Zu viert scheidet aus, wer aufgibt, und die Partie laeuft weiter (seit
   * dem 26.11.2026). Wer schon draussen ist, sieht nur noch zu — ein zweites
   * Aufgeben gaebe es nicht, der Server wiese es ab.
   */
  const ausgeschieden = sicht.ausgeschieden ?? [];
  const binAusgeschieden = ausgeschieden.includes(eigenerSitz);
  const kannAufgeben = !sicht.fertig && eigenerSitz >= 0 && !sicht.zuschauer && !binAusgeschieden;
  const aufgeben = (): void =>
    frage(
      {
        titel: t('filler.aufgeben.frage'),
        // Zu viert verliert man nicht die Partie der anderen, man steigt aus.
        text: t(Object.keys(sicht.punkte).length > 2 ? 'filler.aufgeben.textVier' : 'filler.aufgeben.text'),
        ja: t('filler.aufgeben'),
        gefahr: true,
      },
      onAufgeben,
    );
  /**
   * Der Bau-Knopf ist gedrueckt: Die Setzflaechen liegen ueber dem Brett.
   *
   * Ein Zustand und kein Dauerzustand — nach dem Setzen faellt er von selbst
   * zurueck (siehe unten). Ohne diesen Schalter laegen 97 Schaltflaechen
   * dauerhaft ueber dem Brett, und ein Daumen, der eine Farbe waehlen will,
   * traefe staendig eine Kante.
   */
  const [baut, setBaut] = useState(false);
  const meineBarrieren = sicht.barrierenUebrig[eigenerSitz] ?? 0;
  /**
   * Darf ich JETZT mauern?
   *
   * Die Antwort steht in der Sicht und wird hier nicht nachgerechnet: Ob noch
   * eine Kante frei ist, ob der Vorrat reicht und ob ich in diesem Zug schon
   * gebaut habe, entscheidet das Modul (`barrierenMoeglich`). Der Client
   * kennt die Regel nicht — er liest ab, ob es Ziele gibt.
   */
  const kannMauern = (sicht.barrierenMoeglich?.length ?? 0) > 0;
  const sterne = new Set(sicht.sterne ?? []);
  const mauerSperre = sicht.mauerSperre ?? 0;
  /*
   * Die Doppelmauer (Extreme seit dem 05.11.2026): bis zu `mauernJeZug`
   * Mauern in einem Zug, wer die volle Zahl baut, setzt im naechsten eigenen
   * Zug aus. Alle drei Zahlen kommen aus der Sicht; OB gebaut werden darf,
   * sagt weiterhin allein `barrierenMoeglich`. Die Pause wird hier nur
   * BENANNT — sonst steht der Knopf blass da, und niemand weiss, warum.
   * Die Rueckfallwerte gelten fuer einen Server von vor der Doppelmauer.
   */
  const mauernJeZug = sicht.mauernJeZug ?? 1;
  const mauernDiesenZug = sicht.mauernDiesenZug ?? 0;
  const inMauerPause = mauerSperre === 0 && (sicht.mauerPause ?? []).includes(eigenerSitz);
  /** Nach der ersten von zwei Mauern: Es geht noch eine — oder gleich die Farbe. */
  const nochEineMauer = kannMauern && mauernDiesenZug > 0;
  /**
   * Das grosse Brett (Extreme, 12 x 11). Daran haengen breiteres Brett,
   * groessere Sterne und die Rauten als Trefferflaechen. Am Brett und nicht an
   * der Spielart: Klein sind die FELDER, und ein Extreme-Tisch von vor dem
   * 05.11.2026 spielt weiter auf 8 x 7 — der soll aussehen wie bisher.
   */
  const grossesBrett = sicht.spalten > 8 || sicht.zeilen > 8;
  /*
   * Der Bau-Zustand faellt von selbst zurueck, sobald es nichts zu setzen
   * gibt — nach der gesetzten Mauer, am Ende des Zuges, beim leeren Vorrat.
   * Ohne das stuende der Knopf beim naechsten eigenen Zug wieder gedrueckt
   * da, ohne dass ihn jemand gedrueckt haette.
   */
  useEffect(() => {
    if (!kannMauern) setBaut(false);
  }, [kannMauern]);

  const plaetze = sicht.spalten * sicht.zeilen;
  /**
   * Wer spielt, sitzt unten links.
   *
   * Sitz 1 startet in der Ecke oben rechts, zu viert Sitz 2 oben links und
   * Sitz 3 unten rechts (startEcke im Modul). Statt das Brett fuer sie anders
   * zu bauen — was eine Regel im Client waere —, wird es nur GESPIEGELT:
   * Sitz 1 an beiden Achsen (die Drehung um 180 Grad von frueher), Sitz 2
   * oben gegen unten, Sitz 3 links gegen rechts. Jede dieser Spiegelungen
   * bildet die eigene Ecke auf unten links ab und laesst alle
   * Nachbarschaften stehen; Waende und Kanten folgen ueber `anzeigeIndex`.
   */
  const spiegel = SPIEGEL_JE_SITZ[eigenerSitz] ?? { x: false, y: false };
  const spiegle = (n: number): number => {
    const x = n % sicht.spalten;
    const y = Math.floor(n / sicht.spalten);
    const sx = spiegel.x ? sicht.spalten - 1 - x : x;
    const sy = spiegel.y ? sicht.zeilen - 1 - y : y;
    return sy * sicht.spalten + sx;
  };
  const platzVon = spiegle;
  /**
   * Umkehrung: Wo auf dem Bildschirm liegt Platz n?
   *
   * Eine Spiegelung ist ihre eigene Umkehrung, also dieselbe Rechnung. Sie
   * steht trotzdem unter eigenem Namen da: Die Waende brauchen die Richtung
   * Platz -> Bildschirm, und `platzVon` an dieser Stelle zu lesen hiesse,
   * sich jedes Mal neu zu ueberlegen, warum das gutgeht.
   */
  const anzeigeIndex = spiegle;
  /** Setzflaechen zeigen, solange der Bau-Knopf gedrueckt ist. */
  const bautGerade = baut && kannMauern;

  /*
   * Alle Sitze dieser Partie, aus der Sicht und nicht aus der Tischgroesse:
   * `punkte` fuehrt jeden Sitz, zu zweit zwei, zu viert vier.
   */
  const alleSitze = Object.keys(sicht.punkte)
    .map(Number)
    .sort((a, b) => a - b);
  const zuViert = alleSitze.length > 2;
  const gegner = alleSitze.filter((s) => s !== eigenerSitz);
  const gegnerSitz = gegner[0] ?? (eigenerSitz === 0 ? 1 : 0);
  /** Reihenfolge im Kopf: man selbst vorn, dann die anderen nach Sitz. */
  const kopfSitze = eigenerSitz >= 0 ? [eigenerSitz, ...gegner] : alleSitze;

  // Aus der Sicht: Ein Ausgeschiedener gibt seine Farbe frei, das rechnet das
  // Modul. Ohne das Feld (Server von vorher) gilt jede Gebietsfarbe.
  const gesperrt = new Set(sicht.gesperrt ?? Object.values(sicht.farbe));

  const zeile = (sitz: number): SitzZeile | undefined => sitze.find((s) => s.seat === sitz);

  /**
   * Die weisse Kontur um das gegnerische Gebiet — nur im Nebel.
   *
   * In der offenen Spielart braucht sie niemand: Dort sieht man das ganze
   * Brett und damit auch, wo der Gegner steht. Im Nebel dagegen taucht sein
   * Gebiet nur stueckweise auf, sobald man an es heranwaechst — und ein
   * aufgedecktes Feld sieht genauso aus wie jedes andere farbige Feld.
   *
   * Weiss wird eine Kante, an der sich der Besitz AENDERT: Auf der einen
   * Seite der Gegner, auf der anderen nicht. Das zeichnet einen Umriss statt
   * eines Gitters — wuerde jede Kante eines Gegnerfeldes weiss, laege ueber
   * seinem Gebiet ein Raster, und man saehe die Form nicht mehr.
   *
   * `null` auf einer Seite heisst "weiss ich nicht" und faerbt nichts: Was
   * hinter dem Nebel liegt, darf der Bildschirm nicht erraten.
   */
  const gegnerKante = (platz: number, seite: Seite): boolean => {
    if (sicht.variante !== 'nebel') return false;
    const n = nachbarAn(platz, seite, sicht.spalten, sicht.zeilen);
    if (n === null) return false;
    const hier = sicht.besitzer[platz] ?? null;
    const dort = sicht.besitzer[n] ?? null;
    const hierFremd = hier !== null && hier !== eigenerSitz;
    const dortFremd = dort !== null && dort !== eigenerSitz;
    return hierFremd !== dortFremd;
  };

  /**
   * Der komplette Innenschatten eines Feldes.
   *
   * Er wird HIER zusammengesetzt und nicht im Stylesheet, weil `box-shadow`
   * sich nicht stapeln laesst: Zwei Regeln fuer dasselbe Feld ueberschreiben
   * einander, statt sich zu ergaenzen. Der Ring um das eigene Gebiet und die
   * weissen Gegnerkanten muessen deshalb in EINER Zeichenkette stehen.
   */
  const schattenFuer = (platz: number): string | undefined => {
    const teile: string[] = [];
    const besitzer = sicht.besitzer[platz] ?? null;
    if (besitzer === eigenerSitz) teile.push('inset 0 0 0 1px rgba(255, 255, 255, 0.55)');
    else if (besitzer !== null) teile.push('inset 0 0 0 1px rgba(0, 0, 0, 0.28)');
    for (const seite of SEITEN) {
      if (gegnerKante(platz, seite)) teile.push(KANTENSCHATTEN[seite](3, '#ffffff'));
    }
    return teile.length > 0 ? teile.join(', ') : undefined;
  };

  /**
   * Wo eine Kante auf dem Brett liegt, in Prozent des Rasters.
   *
   * Prozent und nicht Pixel: Das Brett skaliert mit der Bildschirmbreite
   * (`min(90vw, 520px)`), und eine in Pixeln gerechnete Wand saesse auf einem
   * schmalen Handy neben ihrer Kante. Gerechnet wird auf der GEDREHTEN
   * Ansicht — sonst laege die Wand bei Sitz 1 spiegelverkehrt.
   *
   * `raute` ist die Trefferflaeche auf dem grossen Brett: ein Kasten von
   * genau einer Feldgroesse, mittig auf der Kante, per `clip-path` zur Raute
   * beschnitten (styles.css). Die Rauten aller Kanten pflastern das Brett
   * lueckenlos — jeder Punkt gehoert der Kante, die ihm am naechsten liegt.
   * Auf 8 x 7 reicht der 22-px-Griff; auf 12 x 11 sind die Felder am Handy
   * keine 30 px breit, und dort trafen sich die Griffe zweier Nachbarkanten
   * an jeder Ecke, waehrend die Feldmitte ins Leere ging.
   */
  const kantenLage = (
    a: number,
    b: number,
  ): { stil: React.CSSProperties; raute: React.CSSProperties; quer: boolean } | null => {
    const ia = anzeigeIndex(a);
    const ib = anzeigeIndex(b);
    const links = Math.min(ia, ib);
    const rechts = Math.max(ia, ib);
    const sp = sicht.spalten;
    const breite = 100 / sp;
    const hoehe = 100 / sicht.zeilen;
    if (rechts - links === 1 && Math.floor(links / sp) === Math.floor(rechts / sp)) {
      // Senkrechte Wand zwischen zwei Nachbarn derselben Zeile.
      const x = (links % sp) * breite + breite;
      const y = Math.floor(links / sp) * hoehe;
      return {
        stil: { left: `${x}%`, top: `${y}%`, height: `${hoehe}%` },
        raute: { left: `${x - breite / 2}%`, top: `${y}%`, width: `${breite}%`, height: `${hoehe}%` },
        quer: false,
      };
    }
    if (rechts - links === sp) {
      // Waagerechte Wand zwischen zwei Zeilen.
      const x = (links % sp) * breite;
      const y = Math.floor(links / sp) * hoehe + hoehe;
      return {
        stil: { left: `${x}%`, top: `${y}%`, width: `${breite}%` },
        raute: { left: `${x}%`, top: `${y - hoehe / 2}%`, width: `${breite}%`, height: `${hoehe}%` },
        quer: true,
      };
    }
    // Keine Nachbarschaft: nichts zeichnen statt irgendwo einen Strich.
    return null;
  };

  return (
    <main className="fl-seite fl-tisch">
      <HelleKopfzeile />
      <div className="fl-kopf">
        <button className="fl-zurueck fl-zurueck-tisch" type="button" onClick={onZurueck} aria-label={t('filler.zurueck')}>
          ←
        </button>
        {zuViert ? (
          /*
           * Zu viert: alle vier in einer Reihe, jeder mit Bild, Zahl in
           * seiner Gebietsfarbe und Namen darunter. Ohne Spiegelung wie zu
           * zweit — „Zahlen zur Mitte" gibt es bei vier nicht, und eine
           * gleichmaessige Reihe laesst sich am schnellsten ablesen.
           */
          <div className="fl-stand" data-vier="">
            {kopfSitze.map((sitz) => (
              <Spielerstand
                key={sitz}
                sitz={sitz}
                zeile={zeile(sitz)}
                punkte={sicht.punkte[sitz] ?? 0}
                farbe={sicht.farbe[sitz] ?? 0}
                eigen={sitz === eigenerSitz}
                aktiv={!sicht.fertig && sicht.dran === sitz}
                weg={(sicht.leftSeats ?? []).includes(sitz)}
                raus={ausgeschieden.includes(sitz)}
              />
            ))}
          </div>
        ) : (
          <div className="fl-stand">
            <Spielerstand
              sitz={eigenerSitz}
              zeile={zeile(eigenerSitz)}
              punkte={sicht.punkte[eigenerSitz] ?? 0}
              farbe={sicht.farbe[eigenerSitz] ?? 0}
              eigen
              aktiv={!sicht.fertig && sicht.dran === eigenerSitz}
            />
            <Spielerstand
              sitz={gegnerSitz}
              zeile={zeile(gegnerSitz)}
              punkte={sicht.punkte[gegnerSitz] ?? 0}
              farbe={sicht.farbe[gegnerSitz] ?? 0}
              aktiv={!sicht.fertig && sicht.dran === gegnerSitz}
            />
          </div>
        )}
        {/*
          * Woran man spielt, steht am Tisch und nicht nur im Menue: Nach einem
          * Neuladen ist die Vorwahl von vorhin keine Auskunft mehr ueber
          * DIESEN Tisch. Die Spielart kommt deshalb aus der Sicht.
          *
          * Unter der Punktereihe und nicht in der Ecke: Oben rechts sitzt das
          * Bild des Gegners, und die Marke lag genau darauf.
          */}
        <span className="fl-art" data-klar={sicht.variante === 'klar' ? '' : undefined}>
          {varianteName(istVariante(sicht.variante) ? sicht.variante : 'nebel')}
        </span>
        {/*
          * Aufgeben oben am Kopf und nicht im Fuss: Dort liegen Farbwahl und
          * Bau-Knopf, und ein leiser Knopf daneben waere genau der, den man
          * beim schnellen Tippen erwischt. Rechts auf der Hoehe der Spielart,
          * wo sonst nichts steht. Jederzeit, auch am Zug des Gegners.
          */}
        {kannAufgeben && (
          <button className="fl-aufgeben" type="button" onClick={aufgeben}>
            {t('filler.aufgeben')}
          </button>
        )}
        {/* An derselben Stelle wie der Knopf: Wer ausgeschieden ist, soll
            sehen, warum er nicht mehr drankommt, und dass er nur zusieht. */}
        {!sicht.fertig && binAusgeschieden && (
          <span className="fl-aufgeben fl-ausgeschieden">{t('filler.ausgeschieden')}</span>
        )}
      </div>

      <div className="fl-brett-huelle" data-gross={grossesBrett ? '' : undefined}>
        <div
          className="fl-brett"
          data-baut={bautGerade ? '' : undefined}
          data-gross={grossesBrett ? '' : undefined}
          style={
            {
              gridTemplateColumns: `repeat(${sicht.spalten}, 1fr)`,
              // Fuer die Hoehengrenze in styles.css: Das grosse Brett ist
              // 12 : 11 und nicht 8 : 7 wie das kleine.
              '--fl-seiten': `${sicht.spalten} / ${sicht.zeilen}`,
            } as React.CSSProperties
          }
        >
          {Array.from({ length: plaetze }, (_, i) => {
            const platz = platzVon(i);
            const farbe = sicht.feld[platz];
            const besitzer = sicht.besitzer[platz];
            /*
             * `null` heisst Nebel und wird grau gezeichnet. Der Client kennt
             * die Farbe dahinter GAR NICHT — es gibt hier nichts auszublenden,
             * und genau deshalb hilft die Entwicklerkonsole niemandem.
             */
            const imNebel = farbe === null || farbe === undefined;
            const stelle = abspielStelle.get(platz);
            // Nur waehrend der Welle: Das Attribut kommt in dem Takt, in dem
            // das Feld dran ist, und startet damit genau einmal sein
            // Aufleuchten. Danach faellt es weg, ohne erneut anzuspringen.
            const geholt = abspiel !== null && stelle !== undefined && stelle < abspiel;
            return (
              <span
                key={platz}
                className="fl-feld"
                data-geholt={geholt ? '' : undefined}
                data-nebel={imNebel ? '' : undefined}
                data-eigen={besitzer === eigenerSitz ? '' : undefined}
                data-fremd={besitzer !== null && besitzer !== eigenerSitz ? '' : undefined}
                style={{
                  background: imNebel
                    ? (GRAUTOENE[sicht.grau[platz] ?? 0] ?? GRAUTOENE[0])
                    : farbeVon(farbe),
                  boxShadow: schattenFuer(platz),
                }}
              >
                {/* Der Stern ist Zeichnung: Was er bringt, rechnet das Modul. */}
                {sterne.has(platz) && <i className="fl-stern" />}
              </span>
            );
          })}

          {/*
            * Waende und Setzflaechen liegen als eigene Schicht ueber dem
            * Raster und nicht als Rand an den Feldern.
            *
            * Der Grund ist die Fuge: Eine Wand steht ZWISCHEN zwei Feldern,
            * also genau auf dem Millimeter, der beiden gehoert. Als Rand
            * gezeichnet saesse sie in einem der beiden Felder und waere je
            * nach Blickrichtung um eine halbe Fuge versetzt. Als eigene
            * Schicht liegt sie mittig auf der Kante — und ueberdeckt dabei
            * kein Feld, weil sie nur ein paar Pixel dick ist.
            */}
          {sicht.barrieren.map(([a, b]) => {
            const lage = kantenLage(a, b);
            if (!lage) return null;
            return (
              <span
                key={kante(a, b)}
                className="fl-wand"
                data-quer={lage.quer ? '' : undefined}
                style={lage.stil}
              />
            );
          })}

          {bautGerade &&
            (sicht.barrierenMoeglich ?? []).map(([a, b]) => {
              const lage = kantenLage(a, b);
              if (!lage) return null;
              return (
                <button
                  key={kante(a, b)}
                  type="button"
                  className="fl-kantenziel"
                  data-quer={lage.quer ? '' : undefined}
                  data-raute={grossesBrett ? '' : undefined}
                  style={grossesBrett ? lage.raute : lage.stil}
                  onClick={() => onBarriere(a, b)}
                  aria-label={tf('filler.mauer.zwischen', { a: a + 1, b: b + 1 })}
                />
              );
            })}
        </div>
      </div>

      <div className="fl-fuss">
        {sicht.fertig && abspiel !== null ? (
          // Erst die Welle, dann das Ergebnis: Stuende es schon da, laese
          // man den Endstand unten, waehrend oben noch verteilt wird.
          <p className="fl-hinweis fl-autoende" role="status">
            {t('filler.hinweis.autoEnde')}
          </p>
        ) : sicht.fertig ? (
          <Abschluss
            sicht={sicht}
            eigenerSitz={eigenerSitz}
            gegnerSitz={gegnerSitz}
            zuViert={zuViert}
            nameVon={(sitz) => spielerName(zeile(sitz), sitz === eigenerSitz)}
            onZurueck={onZurueck}
          />
        ) : binDran ? (
          <>
            {/*
              * Der Bau-Knopf steht seit dem 06.09.2026 UEBER der Farbwahl,
              * groesser und mit Bild: Er war neben den Farben zu leicht zu
              * uebersehen, und wer ihn nicht sieht, spielt Build wie Normal.
              * Er gehoert zum Zug davor — erst bauen, dann faerben —, und in
              * dieser Reihenfolge steht er jetzt auch da.
              */}
            {mitMauern(sicht.variante) && (
              <button
                className="fl-bauknopf"
                type="button"
                data-an={bautGerade ? '' : undefined}
                data-gesperrt={mauerSperre > 0 ? '' : undefined}
                data-pause={inMauerPause ? '' : undefined}
                disabled={!kannMauern || getippt !== null}
                onClick={() => setBaut((an) => !an)}
                aria-label={
                  mauerSperre > 0
                    ? tn('filler.mauer.gesperrt', mauerSperre)
                    : inMauerPause
                      ? tf('filler.mauer.pauseVorlesen', { rest: meineBarrieren })
                      : mauernJeZug > 1
                        ? tf('filler.mauer.bauenDoppel', {
                            rest: meineBarrieren,
                            zug: Math.max(0, mauernJeZug - mauernDiesenZug),
                          })
                        : tf('filler.mauer.bauen', { rest: meineBarrieren })
                }
              >
                {/*
                  * In der Eroeffnung liegt eine Kette ueber dem Knopf und ein
                  * Schloss zaehlt die Zuege herunter — die Zahl kommt aus der
                  * Sicht (`mauerSperre`), der Client rechnet sie nicht nach.
                  */}
                {mauerSperre > 0 ? <Schlossicon zahl={mauerSperre} /> : <Mauericon />}
                <span>{inMauerPause ? t('filler.mauer.pause') : t('filler.mauer')}</span>
                <em>{meineBarrieren}</em>
                {/*
                  * Die Mauern DIESES Zuges als Punkte: voll = noch zu setzen,
                  * hohl = schon gesetzt. Nur wo es mehr als eine je Zug gibt
                  * und gerade gebaut werden darf — in der Pause und in der
                  * Eroeffnung waeren volle Punkte eine falsche Zusage.
                  */}
                {mauernJeZug > 1 && mauerSperre === 0 && !inMauerPause && (
                  <span className="fl-zugmauern" aria-hidden="true">
                    {Array.from({ length: mauernJeZug }, (_, nr) => (
                      <i key={nr} data-gesetzt={nr < mauernDiesenZug ? '' : undefined} />
                    ))}
                  </span>
                )}
              </button>
            )}
            {/*
              * Nach der ersten von zwei Mauern ruht die Farbwahl NICHT mehr:
              * Der naechste Tipp ist entweder die zweite Kante oder die Farbe,
              * und beides soll ohne Umweg ueber den Bau-Knopf gehen.
              */}
            <div
              className="fl-palette"
              data-ruht={bautGerade && !nochEineMauer ? '' : undefined}
              data-viele={sicht.farbzahl > 6 ? '' : undefined}
            >
              {Array.from({ length: sicht.farbzahl }, (_, nr) => (
                <button
                  key={nr}
                  type="button"
                  className="fl-farbe"
                  // Gesperrt sind die beiden Gebietsfarben. Die Regel steht
                  // NICHT hier — sie kommt als `sicht.farbe` vom Server, der
                  // sie beim Zug ohnehin ein zweites Mal prueft.
                  data-gesperrt={gesperrt.has(nr) ? '' : undefined}
                  data-getippt={getippt === nr ? '' : undefined}
                  disabled={gesperrt.has(nr) || getippt !== null}
                  style={{ background: farbeVon(nr) }}
                  onClick={() => onWaehle(nr)}
                  aria-label={tf('filler.farbe', { n: nr + 1 })}
                />
              ))}
            </div>
            <p className="fl-hinweis" data-pause={inMauerPause ? '' : undefined}>
              {inMauerPause
                ? t('filler.hinweis.pause')
                : nochEineMauer
                  ? bautGerade
                    ? t('filler.hinweis.zweiteMauer')
                    : t('filler.hinweis.nochEineMauer')
                  : bautGerade
                    ? t('filler.hinweis.kante')
                    : t('filler.hinweis.farbe')}
              {/*
                * Die Restzeit hinter dem Hinweis, also dort, wohin man am Zug
                * ohnehin schaut. Dieselbe Anzeige wie an den Kartentischen;
                * in den letzten 15 Sekunden wird sie rot (styles.css), damit
                * niemand vom Bot-Zug ueberrascht wird.
                */}
              {frist !== null && (
                <>
                  {' · '}
                  <TurnClock deadline={frist} knappAb={15} />
                </>
              )}
            </p>
          </>
        ) : (
          <Warteband
            gegenBot={gegenBot}
            farbzahl={sicht.farbzahl}
            mitMauern={mitMauern(sicht.variante)}
          />
        )}
      </div>
      {/*
        * Wurzel fuer die Rueckfrage. Das Blatt haengt sich an `.spe` bzw.
        * `.hb` (ImHub in HbBlatt.tsx), und nur darunter greifen seine Stile —
        * der Filler-Tisch ist aber keines von beiden. Ohne diese Wurzel stand
        * das Blatt ungestylt mitten im Fuss. Leer ist sie unsichtbar
        * (styles.css, `.fl-frage:empty`), sonst laege eine Flaeche ueber dem
        * Brett, die jeden Tipp schluckt.
        */}
      <div className="spe fl-frage">{rueckfrage}</div>
    </main>
  );
}

/**
 * Der Wartezustand: der Gegner ist am Zug.
 *
 * **Warum die Punkte laufen muessen.** Wer nicht am Zug ist, sieht ein Brett,
 * an dem sich nichts bewegt, und eine Farbauswahl, die nicht reagiert — das
 * ist von einem haengenden Bildschirm nicht zu unterscheiden. Am Handy, wo die
 * Leitung beim Wegschauen ohnehin gerne stirbt (siehe useTable.ts), ist das
 * der Moment, in dem Leute die App schliessen. Die drei laufenden Punkte sind
 * deshalb keine Zierde, sondern die Auskunft "es lebt".
 *
 * Die Palette bleibt darunter stehen, nur blass: Sie verschwinden zu lassen
 * hiesse, den Fuss um 60 px schrumpfen zu lassen, und dann huepft das Brett
 * bei jedem Zugwechsel.
 */
function Warteband({
  gegenBot,
  farbzahl,
  mitMauern,
}: {
  gegenBot: boolean;
  farbzahl: number;
  /** Am Tisch gibt es Mauern: Dann steht hier ein unsichtbarer Bau-Knopf. */
  mitMauern: boolean;
}): React.JSX.Element {
  return (
    <>
      {/*
        * Derselbe Knopf wie beim eigenen Zug, nur unsichtbar: Er haelt die
        * Hoehe. Ohne ihn waere der Fuss beim Gegnerzug um eine Knopfhoehe
        * kuerzer, und das Brett spraenge bei jedem Zugwechsel (Handy, 06.09.).
        * Ein <button> und kein <div>, weil ein div mit denselben Klassen zwei
        * Pixel niedriger ausfiel — gemessen, nicht geraten.
        */}
      {mitMauern && (
        <button className="fl-bauknopf" type="button" data-platz="" aria-hidden="true" disabled tabIndex={-1}>
          <Mauericon />
          <span>{t('filler.mauer')}</span>
          <em>0</em>
        </button>
      )}
      <div
        className="fl-palette fl-palette-ruht"
        data-viele={farbzahl > 6 ? '' : undefined}
        aria-hidden="true"
      >
        {Array.from({ length: farbzahl }, (_, nr) => (
          <span key={nr} className="fl-farbe" style={{ background: farbeVon(nr) }} />
        ))}
      </div>
      {/*
        * `aria-live` und ein vollstaendiger Text fuer Vorlesegeraete: Drei
        * huepfende Punkte sind fuer sie nichts, und "Auf anderen Spieler
        * warten" ohne Hinweis auf das Warten waere eine Halbaussage.
        */}
      <p className="fl-hinweis fl-wartet" aria-live="polite">
        <span>{gegenBot ? t('filler.warten.bot') : t('filler.warten.mensch')}</span>
        <span className="fl-lauf" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="fl-nur-vorlesen">{t('filler.warten.vorlesen')}</span>
      </p>
    </>
  );
}

/**
 * Die Wahl der Spielart: vier Kacheln, jede mit ihrem eigenen Vorschaubrett.
 *
 * Bis zum 22.09.2026 standen hier vier Textknoepfe in einer Rinne und EIN
 * grosses Vorschaubrett weiter unten im Menue, das nur die gewaehlte Spielart
 * zeigte. Man sah den Unterschied also erst nach dem Tippen. Jetzt liegen alle
 * vier Bretter nebeneinander — der erste Filler-Nutzer des gemeinsamen
 * Auswahl-Bauteils (hub.tsx), und Vorbild fuer Golf und Partykiste.
 *
 * Zwei Spalten fest und nicht die Haltepunkte des Rasters: Das Menue ist nie
 * breiter als 420px, und vier Kacheln in drei Spalten liessen eine allein
 * stehen.
 */
function Spielartwahl({
  wert,
  onWahl,
  richtung,
  vorgabe,
}: {
  wert: Variante;
  /** Merkt sich die Wahl selbst (merkeVariante) — das Raster nicht. */
  onWahl: (v: Variante) => void;
  /** Woher die Beschreibung hereinfaehrt; null = ohne Bewegung. */
  richtung?: Wischrichtung | null;
  /** Regelsatz des Moduls, sobald er da ist — fuer die Farbzahl der Bretter. */
  vorgabe: Record<string, unknown> | null;
}): React.JSX.Element {
  return (
    <div className="fl-spielart">
      <AuswahlRaster
        label={t('filler.menue.spielart')}
        // Vier in einer Reihe (28.11.2026 abends): Zu zweit standen die Bretter
        // in zwei Zeilen und schoben den Einstieg über den Bildschirm hinaus.
        spalten={4}
        gewaehlt={wert}
        eintraege={SPIELARTEN.map((s) => ({
          kennung: s.kennung,
          titel: varianteName(s.kennung),
          vorschau: <Vorschaubrett variante={s.kennung} vorgabe={vorgabe} />,
        }))}
        onWahl={(kennung) => {
          if (istVariante(kennung)) onWahl(kennung);
        }}
      />
      {/* Die Beschreibung bleibt EINE Zeile unter dem Raster und steht nicht in
          jeder Kachel: vier lange Saetze machten die Kacheln ungleich hoch.
          `key` erzwingt ein neues Element je Spielart: So laeuft die
          Einwisch-Bewegung bei jedem Wechsel neu, nicht nur beim ersten. */}
      <p className="fl-spielart-text" key={wert} data-richtung={richtung ?? undefined}>
        {varianteText(wert)}
        {/* Nur am Finger sichtbar (styles.css): Mit der Maus wischt niemand. */}
        <span className="fl-wischhinweis">{t('filler.spielart.wischen')}</span>
      </p>
    </div>
  );
}

/**
 * Punktestand eines Sitzes: Bild, Zahl, Farbe.
 *
 * Die Zahl steht in der GEBIETSFARBE des Spielers — so wie im Vorbild. Das
 * ist keine Deko: Es ist die einzige Stelle, an der man die eigene Farbe
 * sieht, wenn das eigene Gebiet gerade vom Daumen verdeckt wird.
 */
/** Wie ein Sitz heisst: „Du", sein Name, sonst „KI" bzw. „Gegner". */
function spielerName(zeile: SitzZeile | undefined, eigen: boolean): string {
  if (eigen) return t('filler.spieler.du');
  return zeile?.displayName ?? (zeile?.isBot ? t('filler.spieler.ki') : t('filler.spieler.gegner'));
}

function Spielerstand({
  zeile,
  punkte,
  farbe,
  eigen,
  aktiv,
  weg,
  raus,
}: {
  sitz: number;
  zeile: SitzZeile | undefined;
  punkte: number;
  farbe: number;
  eigen?: boolean;
  aktiv: boolean;
  /** Hat den Tisch verlassen; der Server laesst einen Bot weiterspielen. */
  weg?: boolean;
  /** Hat zu viert aufgegeben und ist ausgeschieden: Bild durchgestrichen. */
  raus?: boolean;
}): React.JSX.Element {
  const name = spielerName(zeile, !!eigen);
  return (
    <div
      className="fl-spieler"
      data-eigen={eigen ? '' : undefined}
      data-aktiv={aktiv ? '' : undefined}
      data-weg={weg ? '' : undefined}
      data-raus={raus ? '' : undefined}
    >
      <span className="fl-avatar">
        {/* Kein <img> auf eine Datei, die es nicht gibt: Ohne Bild steht der
            Anfangsbuchstabe da. Ein weisser Kasten saehe nach Fehler aus. */}
        {zeile?.avatarUrl ? (
          <img src={serverAdresse(zeile.avatarUrl)} alt="" draggable={false} />
        ) : (
          <strong>{(name[0] ?? '?').toUpperCase()}</strong>
        )}
      </span>
      <span
        className="fl-punkte"
        style={{
          background: farbeVon(farbe),
          color: DUNKLE_SCHRIFT.has(farbe) ? '#1d1d1d' : '#ffffff',
        }}
      >
        {punkte}
      </span>
      <span className="fl-name">{name}</span>
    </div>
  );
}

function Abschluss({
  sicht,
  eigenerSitz,
  gegnerSitz,
  zuViert,
  nameVon,
  onZurueck,
}: {
  sicht: FillerSicht;
  eigenerSitz: number;
  gegnerSitz: number;
  /** Vier Sitze: kein „X zu Y", sondern die eigene Zahl neben dem Bestwert. */
  zuViert: boolean;
  nameVon: (sitz: number) => string;
  onZurueck: () => void;
}): React.JSX.Element {
  const meine = sicht.punkte[eigenerSitz] ?? 0;
  const seine = sicht.punkte[gegnerSitz] ?? 0;
  /*
   * Zu viert gibt es kein „seine": Die Punkte aller stehen ohnehin oben im
   * Kopf. Hier steht die eigene Zahl neben der besten. Wer gewonnen hat,
   * sagt das Modul (`sicht.sieger`), nicht dieser Vergleich — der Bestwert
   * ist nur die Auskunft, wie weit man weg war.
   */
  if (zuViert) {
    const beste = Math.max(...Object.values(sicht.punkte));
    const aufgegeben = sicht.aufgegeben ?? null;
    const wortVier =
      sicht.sieger === null
        ? t('filler.ende.unentschieden')
        : sicht.sieger === eigenerSitz
          ? t('filler.ende.gewonnen')
          : t('filler.ende.verloren');
    return (
      <div className="fl-abschluss">
        <h2 data-sieg={sicht.sieger === eigenerSitz ? '' : undefined}>{wortVier}</h2>
        <p>
          {aufgegeben !== null &&
            (aufgegeben === eigenerSitz
              ? t('filler.ende.selbstAufgegeben')
              : tf('filler.ende.andererAufgegeben', { name: nameVon(aufgegeben) }))}
          {tf('filler.ende.vier', { meine, beste })}
        </p>
        <button className="fl-suchen" type="button" onClick={onZurueck}>
          {t('filler.zurueck')}
        </button>
      </div>
    );
  }
  const wort =
    sicht.sieger === null
      ? t('filler.ende.unentschieden')
      : sicht.sieger === eigenerSitz
        ? t('filler.ende.gewonnen')
        : t('filler.ende.verloren');
  return (
    <div className="fl-abschluss">
      <h2 data-sieg={sicht.sieger === eigenerSitz ? '' : undefined}>{wort}</h2>
      <p>
        {/* `?? null`: Ein Server von vor dem 06.11.2026 kennt das Feld nicht. */}
        {(sicht.aufgegeben ?? null) !== null &&
          (sicht.aufgegeben === eigenerSitz
            ? t('filler.ende.selbstAufgegeben')
            : t('filler.ende.gegnerAufgegeben'))}
        {tf(sicht.variante === 'extreme' ? 'filler.ende.punkte' : 'filler.ende.felder', { meine, seine })}
      </p>
      <button className="fl-suchen" type="button" onClick={onZurueck}>
        {t('filler.zurueck')}
      </button>
    </div>
  );
}


/**
 * Kette mit Vorhaengeschloss und Zahl: die Mauer-Sperre der Eroeffnung.
 *
 * Die Kettenglieder laufen links und rechts vom Schloss weg und enden am
 * Knopfrand; das Schloss traegt die Zahl der noch gesperrten Zuege. Alles
 * aus `currentColor`, wie das Ziegelbild.
 */
function Schlossicon({ zahl }: { zahl: number }): React.JSX.Element {
  const glied = (x: number): React.JSX.Element => (
    <rect key={x} x={x} y="11" width="9" height="6" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
  );
  return (
    <svg className="fl-schlossicon" viewBox="0 0 84 30" width="84" height="30" aria-hidden="true">
      {[0, 7, 14].map(glied)}
      {[61, 68, 75].map(glied)}
      {/* Buegel */}
      <path d="M32 13 V9 a10 10 0 0 1 20 0 V13" fill="none" stroke="currentColor" strokeWidth="3" />
      {/* Koerper */}
      <rect x="27" y="12" width="30" height="18" rx="4" fill="currentColor" />
      <text x="42" y="26.5" textAnchor="middle" fontSize="15" fontWeight="900" fontFamily="system-ui" className="fl-schlosszahl">
        {zahl}
      </text>
    </svg>
  );
}

/** Drei Reihen Ziegel. Fuellt sich aus `currentColor`, passt also zu jedem Zustand des Knopfs. */
function Mauericon(): React.JSX.Element {
  return (
    <svg className="fl-mauericon" viewBox="0 0 24 16" width="22" height="15" aria-hidden="true">
      <rect x="0" y="0" width="7" height="4.4" rx="0.8" />
      <rect x="8.5" y="0" width="7" height="4.4" rx="0.8" />
      <rect x="17" y="0" width="7" height="4.4" rx="0.8" />
      <rect x="0" y="5.8" width="3" height="4.4" rx="0.8" />
      <rect x="4.5" y="5.8" width="7" height="4.4" rx="0.8" />
      <rect x="13" y="5.8" width="7" height="4.4" rx="0.8" />
      <rect x="21.5" y="5.8" width="2.5" height="4.4" rx="0.8" />
      <rect x="0" y="11.6" width="7" height="4.4" rx="0.8" />
      <rect x="8.5" y="11.6" width="7" height="4.4" rx="0.8" />
      <rect x="17" y="11.6" width="7" height="4.4" rx="0.8" />
    </svg>
  );
}

/**
 * Die Vorschau im Menue: ein kleines Brett je Spielart, im Slot ihrer Kachel.
 *
 * Kein Screenshot und keine Simulation, sondern ein festes Muster, das je
 * Spielart anders gezeichnet wird — Nebel grau bis auf den eigenen Rand,
 * Build voller Waende, Extreme mit sieben Farben und drei Sternen. Wer
 * die Spielarten zum ersten Mal sieht, soll am Bild erkennen, was der
 * Schalter tut, bevor er einen Tisch aufmacht.
 */
const VORSCHAU_SPALTEN = 8;
const VORSCHAU_ZEILEN = 5;
/** Farbmuster: kein Feld traegt die Farbe seines linken oder oberen Nachbarn. */
function vorschauFarbe(platz: number, farbzahl: number): number {
  const x = platz % VORSCHAU_SPALTEN;
  const y = Math.floor(platz / VORSCHAU_SPALTEN);
  return (x * 3 + y * 5 + Math.floor(x / 3)) % farbzahl;
}
/** Das eigene Gebiet unten links: drei Felder, wie nach dem ersten Zug. */
const VORSCHAU_EIGEN = new Set([32, 33, 24]);
const VORSCHAU_FREMD = new Set([7, 6, 15]);
const VORSCHAU_STERNE = [12, 27, 21];
/** Build zeigt VIELE Waende — das ist die Spielart; Extreme nur drei, damit die Sterne zu sehen bleiben. */
const VORSCHAU_WAENDE_BUILD: [number, number][] = [
  [1, 2],
  [9, 10],
  [10, 18],
  [18, 19],
  [26, 27],
  [4, 12],
  [12, 13],
  [13, 21],
  [21, 29],
  [29, 30],
  [30, 31],
  [25, 33],
  [5, 6],
  [14, 22],
];
const VORSCHAU_WAENDE_EXTREME: [number, number][] = [
  [25, 26],
  [18, 26],
  [13, 14],
];

function Vorschaubrett({
  variante,
  vorgabe,
}: {
  variante: Variante;
  /** Regelsatz des Moduls, sobald er da ist — fuer die Farbzahl. */
  vorgabe: Record<string, unknown> | null;
}): React.JSX.Element {
  const farbzahl = farbzahlAus(vorgabe, variante);
  const nebel = variante === 'nebel';
  const mauern = variante === 'build' || variante === 'extreme';
  const sterne = variante === 'extreme' ? new Set(VORSCHAU_STERNE) : new Set<number>();
  /* Im Nebel sichtbar: das eigene Gebiet und dessen Nachbarn. */
  const sichtbar = new Set<number>();
  for (const p of VORSCHAU_EIGEN) {
    sichtbar.add(p);
    const n = nachbarAn(p, 'oben', VORSCHAU_SPALTEN, VORSCHAU_ZEILEN);
    const r = nachbarAn(p, 'rechts', VORSCHAU_SPALTEN, VORSCHAU_ZEILEN);
    const l = nachbarAn(p, 'links', VORSCHAU_SPALTEN, VORSCHAU_ZEILEN);
    const u = nachbarAn(p, 'unten', VORSCHAU_SPALTEN, VORSCHAU_ZEILEN);
    for (const x of [n, r, l, u]) if (x !== null) sichtbar.add(x);
  }
  const breite = 100 / VORSCHAU_SPALTEN;
  const hoehe = 100 / VORSCHAU_ZEILEN;
  // Kein aria-hidden hier: Das setzt der Kachel-Slot, und der Name der
  // Kachel ist ihr Titel — ein Brett aus 40 Feldern gibt nichts vorzulesen.
  return (
    <div
      className="fl-vorschau-brett"
      data-variante={variante}
      style={{ gridTemplateColumns: `repeat(${VORSCHAU_SPALTEN}, 1fr)` }}
    >
        {Array.from({ length: VORSCHAU_SPALTEN * VORSCHAU_ZEILEN }, (_, platz) => {
          const eigen = VORSCHAU_EIGEN.has(platz);
          const fremd = VORSCHAU_FREMD.has(platz);
          const verdeckt = nebel && !sichtbar.has(platz);
          const farbe = eigen ? 0 : fremd ? 3 : vorschauFarbe(platz, farbzahl);
          return (
            <span
              key={platz}
              className="fl-vorschau-feld"
              data-eigen={eigen ? '' : undefined}
              data-fremd={fremd && !verdeckt ? '' : undefined}
              style={{
                background: verdeckt
                  ? (GRAUTOENE[(platz * 7) % GRAUTOENE.length] ?? GRAUTOENE[0])
                  : farbeVon(farbe),
              }}
            >
              {sterne.has(platz) && <i className="fl-stern" />}
            </span>
          );
        })}
        {mauern &&
          (variante === 'build' ? VORSCHAU_WAENDE_BUILD : VORSCHAU_WAENDE_EXTREME).map(([a, b]) => {
            const quer = b - a === VORSCHAU_SPALTEN;
            const links = a % VORSCHAU_SPALTEN;
            const oben = Math.floor(a / VORSCHAU_SPALTEN);
            const stil = quer
              ? { left: `${links * breite}%`, top: `${oben * hoehe + hoehe}%`, width: `${breite}%` }
              : { left: `${links * breite + breite}%`, top: `${oben * hoehe}%`, height: `${hoehe}%` };
            return <span key={`${a}:${b}`} className="fl-wand" data-quer={quer ? '' : undefined} style={stil} />;
          })}
    </div>
  );
}

/**
 * Der Wortlaut der Anleitung im Regelblatt.
 *
 * Fett gesetzte Woerter stehen als `<b>…</b>` im Woerterbuch (`mitFett`),
 * damit jeder Absatz EIN Schluessel bleibt — ein in Stuecke zerlegter Satz
 * zwaenge jeder Sprache die deutsche Wortstellung auf.
 */
function Regeltext(): React.JSX.Element {
  return (
    <>
      <h3>{t('filler.regel.titel')}</h3>
      <ol>
        <li>{t('filler.regel.eckfeld')}</li>
        <li>{t('filler.regel.faerben')}</li>
        <li>{t('filler.regel.gegnerfarbe')}</li>
        <li>{t('filler.regel.ende')}</li>
      </ol>
      <h3>{t('filler.regel.spielarten')}</h3>
      <p>{mitFett(t('filler.regel.klar'), 'strong')}</p>
      <p>{mitFett(t('filler.regel.nebel'), 'strong')}</p>
      <p>{mitFett(t('filler.regel.build'), 'strong')}</p>
      <p>{mitFett(t('filler.regel.extreme'), 'strong')}</p>
      <h3>{t('filler.regel.ziel')}</h3>
      <p>{t('filler.regel.zielText')}</p>
    </>
  );
}
