import { TischVerbindet } from '../tisch/TischVerbindet';
import { useZeitgeber } from '../zeitgeber';
import { Vorschaubrett } from '../minispiele/filler/Vorschaubrett';
import { type Seite } from '../minispiele/filler/nachbarn';
import { kopfReihenfolge, spiegelFuer, spiegle as spiegleAuf, weisseKanten } from '../minispiele/filler/brettlage';
import { fuehlen, rumpeln } from '../fuehlen';
import { figurVonSkin } from '../spind/skin';
import { portraitVon } from '../startseite/lobby';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { api, type Suchstand } from '../api';
import { Einladung } from '../minispiele/partykiste/Einladung';
import { AnfragenLeiste } from '../tisch/Anfragen';
import { AuswahlRaster } from '../hub';
import { useSpielarten } from '../spielarten/useSpielarten';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { FARBEN, GRAUTOENE, farbeVon, farbzahlAus } from '../minispiele/filler/farben';
import type { FillerAufgabe, FillerSicht, FillerZug, Variante } from '../minispiele/filler/sicht';
import { abspielbar, abstandJeFeld, useAutoEndeAbspiel, useWellenTakt, welleVonMir, zurueckgespult } from '../minispiele/filler/abspiel';
import { abstandJeRing, farbwelle, zurueckgefaerbt } from '../minispiele/filler/farbwelle';
import { useSpielVorgabe } from '../spiel-vorgabe';
import { AbbruchEnde, partieEnde } from '../tisch';
import { useTable } from '../useTable';
import { serverAdresse } from '../laufzeit';
import { HelleKopfzeile } from '../kopfzeile';
import { TurnClock } from '../tisch';
import { GastHinweis } from '../tisch/GastHinweis';
import { pcZoom, rechteckImLayout } from '../pc-gross';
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
 * Antwortet der Server so lange nicht auf einen abgeschickten Zug, fragt der
 * Tisch nach: neu verbinden und den Stand holen. Nicht kuerzer als die Frist,
 * in der useTable einen verwahrten Zug noch nachreicht (6000 ms) — sonst kaeme
 * er erst nach der Nachfrage an.
 */
const NACHFRAGE_MS = 6000;

/** Der Stand, auf dem getippt wird. Auf einem anderen nimmt der Server den Zug nicht an. */
const gesehenerStand = (sicht: FillerSicht): NonNullable<FillerZug['stand']> => ({
  zug: sicht.zug,
  mauern: sicht.mauernDiesenZug,
});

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
 * Farben, auf denen weisse Schrift nicht mehr lesbar ist: Gruen, Gelb und
 * (seit dem 06.12.2026) Pink.
 *
 * Ausgezaehlt und nicht gerechnet: Es sind neun feste Werte, und eine
 * Helligkeitsformel im Client waere eine Zeile, die bei jedem Rendern dasselbe
 * Ergebnis ausrechnet.
 */
const DUNKLE_SCHRIFT = new Set([1, 2, 8]);

/** Kantenschluessel wie im Modul: kleinerer Platz zuerst. */
function kante(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/** Die Innenschatten-Kante fuer eine Seite. Dicke in Pixeln. */
const KANTENSCHATTEN: Record<Seite, (dick: number, farbe: string) => string> = {
  oben: (d, f) => `inset 0 ${d}px 0 ${f}`,
  unten: (d, f) => `inset 0 -${d}px 0 ${f}`,
  links: (d, f) => `inset ${d}px 0 0 ${f}`,
  rechts: (d, f) => `inset -${d}px 0 0 ${f}`,
};

/*
 * Die Spiegelung je Sitz steht seit dem 06.12.2026 in
 * minispiele/filler/brettlage.ts, zusammen mit den weissen Gegnerkanten —
 * dort ist sie ohne React pruefbar (brettlage.test.ts).
 */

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

  /*
   * Zwei Faelle, in denen sich die Sperre (`getippt`, unten) ohne neue
   * Revision loest: Nach einer Nachfrage zeigt die erste Sicht den wahren
   * Stand, auch wenn der Zug nie ankam. Und lehnt der Server einen Zug ab,
   * kommt gar keine Sicht.
   */
  const tisch = useTable<FillerSicht>(
    tischId,
    'filler',
    undefined,
    () => setGetippt((alt) => (alt?.nachgefragt ? null : alt)),
    () => setGetippt(null),
  );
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
    if (startTisch) onBack();
  }, [tischId, startTisch, onBack]);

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
  const [getippt, setGetippt] = useState<{
    farbe: number;
    revision: number;
    /** Es kam keine Antwort, der Stand ist neu angefordert. */
    nachgefragt?: boolean;
  } | null>(null);
  const revision = tisch.view?.revision ?? -1;
  useEffect(() => {
    setGetippt((alt) => (alt && revision > alt.revision ? null : alt));
  }, [revision]);

  /*
   * Die Notbremse zur Sperre: Geht der Zug unterwegs verloren, kommt weder
   * eine neue Revision noch eine Absage. Ohne diesen Wecker blieben alle
   * Farben tot, bis die Zugzeit abgelaufen ist und der Server selbst zieht.
   *
   * Der Wecker gibt die Farben NICHT selbst frei: Vielleicht kam der Zug an,
   * und nur die Antwort ging verloren. Auf dem alten Brett noch einmal zu
   * tippen brachte dann nur eine Absage. Frei wird erst mit dem frischen Stand.
   */
  const { reconnect } = tisch;
  useEffect(() => {
    if (!getippt || getippt.nachgefragt) return;
    const wecker = window.setTimeout(() => {
      setGetippt((alt) => alt && { ...alt, nachgefragt: true });
      reconnect();
    }, NACHFRAGE_MS);
    return () => window.clearTimeout(wecker);
  }, [getippt, reconnect]);

  const binDran = sicht !== null && !sicht.fertig && sicht.dran === eigenerSitz && eigenerSitz >= 0;

  const waehle = useCallback(
    (farbe: number): void => {
      if (!sicht || !binDran || getippt) return;
      setGetippt({ farbe, revision });
      tisch.send({ typ: 'faerben', farbe, stand: gesehenerStand(sicht) } satisfies FillerZug);
    },
    [binDran, getippt, revision, sicht, tisch],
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
      if (!sicht || !binDran || getippt) return;
      setGetippt({ farbe: -1, revision });
      tisch.send({ typ: 'barriere', von, nach, stand: gesehenerStand(sicht) } satisfies FillerZug);
    },
    [binDran, getippt, revision, sicht, tisch],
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
          {/* Geschätzt statt heruntergezählt (Robin, 06.12.2026): Die Suche endet nach 10–20 s, gezeigt werden „~30 s“ — eine Schätzung, kein Wecker. */}
          <p className="spe-countdown" aria-label={t('einstieg.suche.schaetzungLang')}>
            {t('einstieg.suche.schaetzung')}
          </p>
          <p className="spe-text">
            {/* Keine Zahl, keine Bots (Robin, 06.12.2026) — siehe SuchWarten. */}
            {t('einstieg.suche.laeuft')}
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
    if (tisch.table?.status !== 'waiting') {
      return <TischVerbindet fehler={tisch.error} erneut={tisch.reconnect} zurueck={brichAb} />;
    }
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

  // Die Plattform hat abgebrochen, das Modul weiss davon nichts: kein Sieger,
  // und jeder weitere Zug wuerde abgelehnt.
  const ende = partieEnde(tisch.view, sicht.fertig, tisch.table);
  if (ende.abgebrochen && tisch.view) {
    return (
      <AbbruchEnde
        view={tisch.view}
        party={tisch.party}
        table={tisch.table}
        grund={ende.grund}
        onLeave={verlasseUndZurueck}
      />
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
  /**
   * Getragener Skin (`skin-<figur>`) oder null fuer den Grundpinguin.
   * Fehlt das Feld ganz, ist es ein Server von vorher — dann der Buchstabe.
   */
  skin?: string | null;
}

/** So weit ueber dem Finger schwebt die gezogene Mauer — und dort wird die Kante gesucht. */
const HEBEN_PX = 36;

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
  // Seit dem 06.12.2026 von MEINEM Gebiet aus nach aussen — nur umsortiert,
  // welche Felder an wen gehen, steht weiter allein in der Liste.
  const welle =
    gesendet.autoEnde && abspielbar(gesendet.autoEnde)
      ? welleVonMir(gesendet.autoEnde, gesendet.besitzer, eigenerSitz, gesendet.spalten, gesendet.zeilen)
      : gesendet.autoEnde;
  const abspiel = useAutoEndeAbspiel(welle);
  /*
   * Der Farbwechsel als Welle von der Startecke (06.12.2026, farbwelle.ts):
   * Die Sicht des VORIGEN Zugs merkt sich ein Ref — beim ersten Bild eines
   * neuen Zugs rückt das bisherige nach `davor`. Weitere Funksprüche im
   * selben Zug (eine Mauer) ersetzen nur das aktuelle Bild, die Welle bleibt.
   * Beim automatischen Ende läuft dessen eigene Welle, nicht diese.
   */
  const zuege = useRef<{ zug: number; jetzt: FillerSicht; davor: FillerSicht | null } | null>(null);
  if (zuege.current === null || zuege.current.zug !== gesendet.zug) {
    zuege.current = { zug: gesendet.zug, jetzt: gesendet, davor: zuege.current?.jetzt ?? null };
  } else {
    zuege.current.jetzt = gesendet;
  }
  const davor = zuege.current.davor;
  const farbWelle = useMemo(
    () => (davor && davor.zug < gesendet.zug && !abspielbar(gesendet.autoEnde) ? farbwelle(davor, gesendet) : null),
    // Am Zug, nicht an der Sicht (CLAUDE.md): Ein Funk im selben Zug startet nichts neu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gesendet.zug, davor],
  );
  const farbTakt = useWellenTakt(
    farbWelle ? `${gesendet.zug}` : '',
    farbWelle?.ringe ?? 0,
    abstandJeRing(farbWelle?.ringe ?? 0),
    0,
  );
  const gefaerbt = farbWelle && davor && farbTakt !== null ? zurueckgefaerbt(gesendet, davor, farbWelle, farbTakt) : gesendet;
  const sicht = abspiel === null ? gefaerbt : zurueckgespult({ ...gesendet, autoEnde: welle }, abspiel);
  /** Platz -> Stelle in der Abspielliste, fuer das Aufleuchten. */
  const abspielStelle = new Map((welle ?? []).map((e, nr) => [e.platz, nr]));
  /*
   * Felder, die beim entschiedenen Ende niemandem zufallen, weil sie noch
   * umkaempft waren (Punkt 24, Modul seit dem 06.12.2026). Sie stehen grau
   * da, sobald die Welle durch ist. Gelesen ohne festen Typ: Das Feld kommt
   * mit Paket A (`autoEndeNeutral` in packages/game-filler), und der Vertrag
   * unter src/vertrag/ liesse ein Feld, das das Modul noch nicht liefert,
   * gar nicht erst in `FillerSicht`. Fehlt es, bleibt alles wie bisher.
   */
  const neutralListe = (gesendet as FillerSicht & { autoEndeNeutral?: readonly number[] }).autoEndeNeutral;
  const neutral = new Set(gesendet.fertig && abspiel === null ? (neutralListe ?? []) : []);

  /*
   * Haptik am Ende (Punkte 17 und 23) — am SCHLUESSEL des Endes, nicht an der
   * Sicht (CLAUDE.md): Jeder Serverfunk braechte sonst ein neues Beben.
   * Gewonnen: mit Welle ein anschwellendes Rumpeln ueber ihre Dauer, ohne
   * Welle das kurze Siegmuster. Verloren: nichts.
   */
  const endeSchluessel = gesendet.fertig ? `${gesendet.sieger}:${gesendet.zug}` : null;
  const gewonnen = gesendet.fertig && gesendet.sieger === eigenerSitz && eigenerSitz >= 0;
  useEffect(() => {
    if (!endeSchluessel || !gewonnen) return;
    if (welle && welle.length > 0 && abspiel !== null) {
      rumpeln(Math.round(abstandJeFeld(welle.length) * welle.length) + 200, 0.9);
    } else {
      fuehlen('sieg');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endeSchluessel]);

  /*
   * „Du bist dran" als kurzer Schlag, nur im Vordergrund (fuehlen.ts) — am
   * Zug als Schluessel, damit ein Serverfunk im selben Zug nicht nachsummt.
   */
  const dranSchluessel = !gesendet.fertig && gesendet.dran === eigenerSitz && eigenerSitz >= 0 ? gesendet.zug : null;
  const ersterDran = useRef(true);
  useEffect(() => {
    // Nicht beim Oeffnen des Tisches: Da schaut man ohnehin hin.
    if (ersterDran.current) {
      ersterDran.current = false;
      return;
    }
    if (dranSchluessel !== null) fuehlen('dran');
  }, [dranSchluessel]);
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
  /**
   * Gesperrte Kante angetippt (Punkt 20a): ein Zaehler statt eines Schalters,
   * damit jeder Fehltipp das Kreuz am Bau-Knopf neu abspielt. Bewusst KEIN
   * Text am Brett (Niklas, 06.12.2026) — der Knopf leuchtet kurz rot, dazu
   * ein Doppel-Tick.
   */
  /*
   * Der Zaehler gehoert zu EINEM Zug (`zug` aus der Sicht). Der Knopf am Zug
   * wird beim Gegnerzug abgebaut und danach neu aufgebaut — mit einem
   * Zaehler aus dem Zug davor stand das Kreuz dann sofort wieder da, und zu
   * Beginn des eigenen Zuges blinkte "gesperrt", ohne dass man etwas getippt
   * hatte (Niklas, 07.12.2026). Ein Zuruecksetzen per Effekt kaeme einen
   * Frame zu spaet; deshalb zaehlt nur, was in diesem Zug getippt wurde.
   */
  const [abgelehntStand, setAbgelehntStand] = useState<{ zug: number; n: number }>({ zug: -1, n: 0 });
  const abgelehnt = abgelehntStand.zug === gesendet.zug ? abgelehntStand.n : 0;
  const lehneAb = useCallback((): void => {
    setAbgelehntStand((alt) => ({ zug: gesendet.zug, n: (alt.zug === gesendet.zug ? alt.n : 0) + 1 }));
    fuehlen('gesperrt');
  }, [gesendet.zug]);
  const brettRef = useRef<HTMLDivElement>(null);
  const kopfRef = useRef<HTMLDivElement>(null);
  const knopfRef = useRef<HTMLButtonElement>(null);
  const schwebeRef = useRef<HTMLSpanElement>(null);

  /*
   * Mauern, die seit dem Oeffnen des Tisches dazukamen (Punkt 18): Nur sie
   * wachsen ein. Der erste Stand wird einmal gemerkt; was danach auftaucht —
   * eigene wie gegnerische Mauern —, bekommt `data-neu`.
   */
  const ersteMauern = useRef<ReadonlySet<string> | null>(null);
  const mauernJetzt = gesendet.barrieren.map(([a, b]) => kante(a, b));
  if (ersteMauern.current === null) ersteMauern.current = new Set(mauernJetzt);
  const neueMauern = new Set(mauernJetzt.filter((k) => !ersteMauern.current!.has(k)));

  /**
   * Eine Mauer per Ziehen setzen (Punkt 15, seit dem 06.12.2026) — zusaetzlich
   * zum Antippen. Finger auf den Bau-Knopf, ziehen: Die erlaubten Kanten
   * erscheinen, eine Mauer schwebt ueber dem Finger und rastet an der Kante
   * ein, ueber deren Raute sie gerade steht. Loslassen setzt sie, Loslassen
   * ohne Kante bricht ab.
   *
   * Welche Kante getroffen ist, sagt allein das Element unter dem Punkt —
   * dieselben `fl-kantenziel`-Rauten wie beim Antippen, die nur fuer
   * `barrierenMoeglich` entstehen. Eine zweite Erlaubt-Rechnung gibt es nicht.
   * Abgefragt wird ein Stueck UEBER dem Finger (`HEBEN_PX`): Dort schwebt die
   * Mauer, und dort soll man sehen, wo sie hinkommt — unter dem Daumen saehe
   * man nichts.
   */
  const [zug, setZug] = useState<{ ziel: [number, number] | null; zurueck?: boolean } | null>(null);
  const zugRef = useRef<{ id: number; x0: number; y0: number; aktiv: boolean; ziel: [number, number] | null } | null>(
    null,
  );
  const klickSchlucken = useRef(false);
  // Die Lage steht im Ref und nicht im Zustand: Ein Neuzeichnen je
  // Fingerbewegung waere 60-mal in der Sekunde das ganze Brett. Beim ersten
  // Zeichnen liest das Element sie aus dem Ref, danach wird direkt gesetzt.
  const schwebeLage = useRef('');
  const schwebeAn = (x: number, y: number): void => {
    // x/y kommen in Bildschirmpixeln (Zeiger, Rechteck); gesetzt wird im
    // am PC gezoomten Baum (pc-gross.ts).
    const z = pcZoom();
    schwebeLage.current = `translate(${x / z}px, ${y / z}px) translate(-50%, -50%)`;
    const el = schwebeRef.current;
    if (el) el.style.transform = schwebeLage.current;
  };
  const ziehen = {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>): void => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      zugRef.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, aktiv: false, ziel: null };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* Ohne Capture endet der Zug eben am Knopfrand. */
      }
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>): void => {
      const z = zugRef.current;
      if (!z || z.id !== e.pointerId) return;
      if (!z.aktiv) {
        // Erst ab zehn Pixeln ist es ein Ziehen — darunter ein Tipp.
        if (Math.hypot(e.clientX - z.x0, e.clientY - z.y0) < 10) return;
        z.aktiv = true;
        setBaut(true);
        setZug({ ziel: null });
      }
      const x = e.clientX;
      const y = e.clientY - HEBEN_PX;
      schwebeAn(x, y);
      const treffer = (document.elementsFromPoint?.(x, y) ?? []).find((el) =>
        el.classList.contains('fl-kantenziel'),
      ) as HTMLElement | undefined;
      const ziel: [number, number] | null = treffer
        ? [Number(treffer.dataset['von']), Number(treffer.dataset['nach'])]
        : null;
      if (ziel?.[0] === z.ziel?.[0] && ziel?.[1] === z.ziel?.[1]) return;
      z.ziel = ziel;
      setZug({ ziel });
      if (ziel) fuehlen('einrasten');
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>): void => {
      const z = zugRef.current;
      zugRef.current = null;
      if (!z || z.id !== e.pointerId || !z.aktiv) return;
      // Der Klick nach dem Loslassen gehoert zum Ziehen, nicht zum Umschalten.
      klickSchlucken.current = true;
      if (z.ziel) {
        setZug(null);
        fuehlen('gesetzt');
        onBarriere(z.ziel[0], z.ziel[1]);
        return;
      }
      const brett = brettRef.current?.getBoundingClientRect();
      const y = e.clientY - HEBEN_PX;
      if (brett && e.clientX >= brett.left && e.clientX <= brett.right && y >= brett.top && y <= brett.bottom) {
        // Ueber dem Brett, aber an keiner erlaubten Kante: gesperrt (20a).
        lehneAb();
      }
      brichZugAb();
    },
    onPointerCancel: (): void => {
      if (zugRef.current?.aktiv) brichZugAb();
      zugRef.current = null;
    },
  };
  const { starte } = useZeitgeber();
  /** Abbruch: Die Mauer federt zum Knopf zurueck, dann ist der Zug vorbei. */
  const brichZugAb = (): void => {
    const knopf = knopfRef.current?.getBoundingClientRect();
    if (knopf) schwebeAn(knopf.left + knopf.width / 2, knopf.top + knopf.height / 2);
    setZug({ ziel: null, zurueck: true });
    starte('zurueck', 260, () => setZug((alt) => (alt?.zurueck ? null : alt)));
  };

  /*
   * Ein geschluckter Stern bringt eine Mauer (Punkt 12): Ein Mauersymbol
   * fliegt vom Sternfeld zum Bau-Knopf bzw. zum Namensschild des Gegners,
   * dort „+1", das Ziel pulsiert. Ausgeloest durch den Vergleich zweier
   * Sichten — ein Sternfeld wechselt den Besitzer UND dessen Vorrat waechst.
   * Was ein Stern bringt, rechnet weiter allein das Modul.
   */
  const sternStand = useRef<{ besitz: (number | null)[]; uebrig: Record<number, number> } | null>(null);
  const sternSchluessel = (gesendet.sterne ?? []).map((p) => gesendet.besitzer[p] ?? '-').join(',');
  useEffect(() => {
    const vorher = sternStand.current;
    const jetzt = {
      besitz: (gesendet.sterne ?? []).map((p) => gesendet.besitzer[p] ?? null),
      uebrig: { ...gesendet.barrierenUebrig },
    };
    sternStand.current = jetzt;
    if (!vorher || gesendet.fertig) return;
    (gesendet.sterne ?? []).forEach((platz, nr) => {
      const neu = jetzt.besitz[nr];
      if (neu === null || neu === undefined || vorher.besitz[nr] === neu) return;
      if ((jetzt.uebrig[neu] ?? 0) <= (vorher.uebrig[neu] ?? 0)) return;
      if (neu === eigenerSitz) fuehlen('stern');
      fliegeMauer(platz, neu);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sternSchluessel]);
  const fliegeMauer = (platz: number, sitz: number): void => {
    const start = brettRef.current?.querySelector(`[data-platz="${platz}"]`);
    const ziel =
      sitz === eigenerSitz && knopfRef.current
        ? knopfRef.current
        : kopfRef.current?.querySelector(`.fl-spieler[data-sitz="${sitz}"] .fl-name`);
    if (!start || !ziel || typeof (ziel as HTMLElement).animate !== 'function') return;
    // Layout-Pixel: Der Flieger haengt im (am PC gezoomten) Body.
    const a = rechteckImLayout(start);
    const b = rechteckImLayout(ziel);
    const flieger = document.createElement('span');
    flieger.className = 'fl-flugmauer';
    flieger.setAttribute('aria-hidden', 'true');
    flieger.textContent = '+1';
    document.body.appendChild(flieger);
    const von = `translate(${a.left + a.width / 2}px, ${a.top + a.height / 2}px) translate(-50%, -50%)`;
    const nach = `translate(${b.left + b.width / 2}px, ${b.top + b.height / 2}px) translate(-50%, -50%)`;
    const ruhig = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const flug = ruhig
      ? flieger.animate([{ transform: nach, opacity: 0 }, { transform: nach, opacity: 1 }, { transform: nach, opacity: 0 }], {
          duration: 700,
        })
      : flieger.animate(
          [
            { transform: `${von} scale(0.6)`, opacity: 0 },
            { transform: `${von} scale(1.15)`, opacity: 1, offset: 0.18 },
            { transform: `${nach} scale(0.9)`, opacity: 1, offset: 0.85 },
            { transform: `${nach} scale(0.6)`, opacity: 0 },
          ],
          { duration: 720, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
        );
    flug.onfinish = () => flieger.remove();
    if (!ruhig) {
      (ziel as HTMLElement).animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }],
        { duration: 320, delay: 600, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
      );
    }
  };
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
  const spiegel = spiegelFuer(eigenerSitz);
  const spiegle = (n: number): number => spiegleAuf(n, spiegel, sicht.spalten, sicht.zeilen);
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
  /** Reihenfolge im Kopf = Zugfolge, von mir aus im Kreis (brettlage.ts). */
  const kopfSitze = kopfReihenfolge(alleSitze, eigenerSitz);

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
   * Welche Kanten weiss werden, und auf welcher BILDSCHIRM-Seite, rechnet
   * `weisseKanten` (brettlage.ts) — bis zum 06.12.2026 stand die Seite hier
   * in Modul-Koordinaten, und bei gespiegeltem Brett sass die Linie falsch.
   */
  const gegnerKanten =
    sicht.variante === 'nebel' ? weisseKanten(sicht, eigenerSitz) : new Map<number, Seite[]>();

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
    for (const seite of gegnerKanten.get(platz) ?? []) teile.push(KANTENSCHATTEN[seite](3, '#ffffff'));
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
        {/*
          * Ein Aufbau fuer zwei und vier (seit dem 06.12.2026): je Spieler
          * Bild und Zahl, der Name darunter. Zu zweit fiel der Name unter
          * 420 px weg — man sah also nie, gegen wen man spielt. Zu zweit
          * steht der Gegner gespiegelt (Zahl innen, Bild aussen), damit
          * beide Zahlen zur Mitte zeigen; zu viert ist es eine gleichmaessige
          * Reihe in Zugfolge (`kopfReihenfolge`).
          */}
        <div
          ref={kopfRef}
          className="fl-stand"
          data-vier={zuViert ? '' : undefined}
          data-laeuft={sicht.fertig ? undefined : ''}
        >
          {kopfSitze.map((sitz, nr) => (
            <Spielerstand
              key={sitz}
              sitz={sitz}
              zeile={zeile(sitz)}
              punkte={sicht.punkte[sitz] ?? 0}
              zuschlag={zuschlagFuer(sicht, sitz)}
              farbe={sicht.farbe[sitz] ?? 0}
              eigen={sitz === eigenerSitz}
              gespiegelt={!zuViert && nr > 0}
              aktiv={!sicht.fertig && sicht.dran === sitz}
              weg={(sicht.leftSeats ?? []).includes(sitz)}
              raus={ausgeschieden.includes(sitz)}
            />
          ))}
        </div>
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

      {/* Das Brett bebt gedaempft, solange die Welle laeuft (Punkt 23). */}
      <div
        className="fl-brett-huelle"
        data-gross={grossesBrett ? '' : undefined}
        data-beben={abspiel !== null && gewonnen ? '' : undefined}
      >
        <div
          ref={brettRef}
          className="fl-brett"
          // Im Bau-Zustand ist jeder Tipp, der keine erlaubte Kante trifft, ein
          // Tipp auf eine gesperrte: Welche Kanten erlaubt sind, sagt allein
          // `barrierenMoeglich` — eine zweite Rechnung gibt es hier nicht.
          onClick={(e) => {
            if (bautGerade && !(e.target as HTMLElement).closest('.fl-kantenziel')) lehneAb();
          }}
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
                data-platz={platz}
                data-neutral={neutral.has(platz) ? '' : undefined}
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
                // Nur Mauern, die seit dem Oeffnen des Tisches dazukamen,
                // wachsen ein — beim Laden stuende sonst das ganze Brett
                // auf einmal in Bewegung (Punkt 18).
                data-neu={neueMauern.has(kante(a, b)) ? '' : undefined}
                style={lage.stil}
              />
            );
          })}
          {/* Halbtransparente Vorschau-Mauer an der Einrast-Kante beim Ziehen (Punkt 15). */}
          {zug?.ziel &&
            (() => {
              const lage = kantenLage(zug.ziel[0], zug.ziel[1]);
              return lage ? (
                <span
                  key={`vorschau-${kante(zug.ziel[0], zug.ziel[1])}`}
                  className="fl-wand fl-wand-vorschau"
                  data-quer={lage.quer ? '' : undefined}
                  style={lage.stil}
                />
              ) : null;
            })()}

          {bautGerade &&
            (sicht.barrierenMoeglich ?? []).map(([a, b]) => {
              const lage = kantenLage(a, b);
              if (!lage) return null;
              return (
                <button
                  key={kante(a, b)}
                  type="button"
                  className="fl-kantenziel"
                  data-von={a}
                  data-nach={b}
                  data-quer={lage.quer ? '' : undefined}
                  // Beim Ziehen auch auf dem kleinen Brett die Rauten: Sie
                  // pflastern das Brett, und die Mauer rastet ein, sobald sie
                  // ueber einer erlaubten Kante schwebt — nicht erst, wenn der
                  // Punkt einen 22-px-Streifen trifft.
                  data-raute={grossesBrett || zug !== null ? '' : undefined}
                  data-rastet={zug?.ziel?.[0] === a && zug.ziel[1] === b ? '' : undefined}
                  style={grossesBrett || zug !== null ? lage.raute : lage.stil}
                  onClick={() => {
                    fuehlen('gesetzt');
                    onBarriere(a, b);
                  }}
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
              <Bauknopf
                rest={meineBarrieren}
                mauerSperre={mauerSperre}
                inMauerPause={inMauerPause}
                mauernJeZug={mauernJeZug}
                mauernDiesenZug={mauernDiesenZug}
                an={bautGerade}
                abgelehnt={abgelehnt}
                vorlaeufig={zug !== null && !zug.zurueck}
                disabled={!kannMauern || getippt !== null}
                knopfRef={knopfRef}
                ziehen={ziehen}
                onClick={() => {
                  if (klickSchlucken.current) {
                    klickSchlucken.current = false;
                    return;
                  }
                  setBaut((an) => !an);
                }}
              />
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
              data-neun={sicht.farbzahl > 7 ? '' : undefined}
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
            bauknopf={
              mitMauern(sicht.variante) && eigenerSitz >= 0 && !binAusgeschieden ? (
                <Bauknopf
                  rest={meineBarrieren}
                  mauerSperre={mauerSperre}
                  // Die Pause gilt fuer den NAECHSTEN eigenen Zug — genau den,
                  // auf den man hier wartet. Deshalb steht sie schon da.
                  inMauerPause={inMauerPause}
                  mauernJeZug={mauernJeZug}
                  mauernDiesenZug={0}
                  an={false}
                  wartet
                  disabled
                />
              ) : null
            }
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
      {zug && (
        <span
          ref={schwebeRef}
          style={{ transform: schwebeLage.current }}
          className="fl-schwebemauer"
          data-rastet={zug.ziel ? '' : undefined}
          data-zurueck={zug.zurueck ? '' : undefined}
          aria-hidden="true"
        />
      )}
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
  bauknopf,
}: {
  gegenBot: boolean;
  farbzahl: number;
  /**
   * Der Bau-Knopf im Wartezustand — gedimmt, nicht klickbar, mit der echten
   * Zahl (seit dem 06.12.2026). Bis dahin stand hier ein UNSICHTBARER Knopf
   * mit „0", nur um die Hoehe zu halten; man sah beim Gegnerzug also nicht,
   * wie viele Mauern man noch hat. Derselbe Knopf haelt weiter die Hoehe:
   * Ohne ihn waere der Fuss beim Gegnerzug kuerzer, und das Brett spraenge
   * bei jedem Zugwechsel (Handy, 06.09.).
   */
  bauknopf: React.ReactNode;
}): React.JSX.Element {
  return (
    <>
      {bauknopf}
      <div
        className="fl-palette fl-palette-ruht"
        data-viele={farbzahl > 6 ? '' : undefined}
        data-neun={farbzahl > 7 ? '' : undefined}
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
 * Wie ein Sitz heisst: sein Kontoname, sonst „KI" bzw. „Gegner".
 *
 * Auch der eigene Platz traegt seit dem 06.12.2026 den eigenen Namen und
 * nicht mehr „Du" (Niklas): Unter dem eigenen Bild steht, wer man ist — die
 * Ergebnissaetze („Du 31 · …") sagen weiter „Du". Nur wenn die Tischnachricht
 * noch keinen Namen kennt, steht dort „Du".
 */
/**
 * Was ein Sitz in der Wertung ueber sein Brett hinaus bekommt (Normal: zwei
 * Punkte fuer den, der nicht angefangen hat). Die Zahl kommt vom Modul, hier
 * wird sie nur gezeigt. Keine nach einer Aufgabe: Dann entscheidet nicht der
 * Punktestand. Ein Server von vorher schickt die Felder nicht.
 */
function zuschlagFuer(sicht: FillerSicht, sitz: number): number {
  if (sicht.nachziehender !== sitz || (sicht.aufgegeben ?? null) !== null) return 0;
  // Zu viert gibt es keinen Zuschlag.
  return Object.keys(sicht.punkte).length === 2 ? (sicht.punkteZuschlagSitz1 ?? 0) : 0;
}

function spielerName(zeile: SitzZeile | undefined, eigen: boolean): string {
  if (zeile?.displayName) return zeile.displayName;
  if (eigen) return t('filler.spieler.du');
  return zeile?.isBot ? t('filler.spieler.ki') : t('filler.spieler.gegner');
}

/**
 * Das Bild eines Sitzes: das Portraet seines Pinguins.
 *
 * Wie an den Kartentischen (BroBluff, DreckBro): Menschen tragen ihren Skin,
 * Bots den Grundpinguin (Niklas, 06.12.2026). Bis dahin stand hier der erste
 * Buchstabe des ANGEZEIGTEN Namens — fuer sich selbst also „D" wie „Du", fuer
 * jeden Bot „K". Nur wenn die Tischnachricht gar kein Skin-Feld traegt (ein
 * Server von vorher), bleibt der Buchstabe — dann der des echten Kontonamens.
 */
function bildVon(zeile: SitzZeile | undefined): { portrait: string } | { buchstabe: string } {
  if (zeile?.isBot) return { portrait: portraitVon('basis') };
  if (zeile && zeile.skin !== undefined) return { portrait: portraitVon(figurVonSkin(zeile.skin)) };
  return { buchstabe: ((zeile?.displayName ?? '?')[0] ?? '?').toUpperCase() };
}

/**
 * Punktestand eines Sitzes: Bild, Zahl in der Gebietsfarbe, Name darunter.
 *
 * Die Zahl steht in der GEBIETSFARBE des Spielers — so wie im Vorbild. Das
 * ist keine Deko: Es ist die einzige Stelle, an der man die eigene Farbe
 * sieht, wenn das eigene Gebiet gerade vom Daumen verdeckt wird.
 *
 * Wer am Zug ist, traegt einen Goldring ums Bild und einen Balken unter dem
 * Namen; alle anderen treten leicht zurueck (styles.css, `data-aktiv`). Bis
 * zum 06.12.2026 wuchs nur die Zahl um neun Prozent — zu viert sah man nicht,
 * wer dran ist.
 */
function Spielerstand({
  sitz,
  zeile,
  punkte,
  zuschlag,
  farbe,
  eigen,
  gespiegelt,
  aktiv,
  weg,
  raus,
}: {
  sitz: number;
  zeile: SitzZeile | undefined;
  punkte: number;
  /** Kommt am Ende dazu (`zuschlagFuer`), steht deshalb nicht in der Zahl. */
  zuschlag: number;
  farbe: number;
  eigen?: boolean;
  /** Zu zweit der Gegner: Zahl innen, Bild aussen. */
  gespiegelt?: boolean;
  aktiv: boolean;
  /** Hat den Tisch verlassen; der Server laesst einen Bot weiterspielen. */
  weg?: boolean;
  /** Hat zu viert aufgegeben und ist ausgeschieden: Bild dunkel mit Kreuz. */
  raus?: boolean;
}): React.JSX.Element {
  const name = spielerName(zeile, !!eigen);
  const bild = bildVon(zeile);
  return (
    <div
      className="fl-spieler"
      data-sitz={sitz}
      data-eigen={eigen ? '' : undefined}
      data-gespiegelt={gespiegelt ? '' : undefined}
      data-aktiv={aktiv ? '' : undefined}
      data-weg={weg ? '' : undefined}
      data-raus={raus ? '' : undefined}
    >
      <span className="fl-avatar">
        {/* Kein <img> auf eine Datei, die es nicht gibt: Ohne Skin-Feld steht
            der Anfangsbuchstabe da. Ein weisser Kasten saehe nach Fehler aus. */}
        {'portrait' in bild ? (
          <img src={bild.portrait} alt="" draggable={false} />
        ) : (
          <strong>{bild.buchstabe}</strong>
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
      <span className="fl-name">{zuschlag > 0 ? `+${zuschlag} · ${name}` : name}</span>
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
   * ist nur die Auskunft, wie weit man weg war. Wer ausgeschieden ist, steht
   * in der Wertung hinter allen anderen und zaehlt deshalb nicht als
   * Bestwert. Ohne Sieger teilen sich mehrere den ersten Platz, und nur fuer
   * sie ist es ein Unentschieden.
   */
  const aufgegeben = sicht.aufgegeben ?? null;
  if (eigenerSitz < 0) {
    // Zuschauer haben weder gewonnen noch verloren. Die Punkte stehen im Kopf.
    return (
      <div className="fl-abschluss">
        <h2>
          {sicht.sieger === null
            ? t('filler.ende.unentschieden')
            : tf('filler.ende.gewinnt', { name: nameVon(sicht.sieger) })}
        </h2>
        {aufgegeben !== null && (
          <p>{tf('filler.ende.aufgegeben', { name: nameVon(aufgegeben) })}</p>
        )}
        <button className="fl-suchen" type="button" onClick={onZurueck}>
          {t('filler.zurueck')}
        </button>
      </div>
    );
  }
  if (zuViert) {
    const draussen = sicht.ausgeschieden ?? [];
    const beste = Math.max(
      ...Object.entries(sicht.punkte).flatMap(([sitz, punkte]) =>
        draussen.includes(Number(sitz)) ? [] : [punkte],
      ),
    );
    const teiltPlatzEins =
      sicht.sieger === null && !draussen.includes(eigenerSitz) && meine === beste;
    const wortVier =
      teiltPlatzEins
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
  const meinZuschlag = zuschlagFuer(sicht, eigenerSitz);
  const seinZuschlag = zuschlagFuer(sicht, gegnerSitz);
  const stand = { meine: meine + meinZuschlag, seine: seine + seinZuschlag };
  return (
    <div className="fl-abschluss">
      <h2 data-sieg={sicht.sieger === eigenerSitz ? '' : undefined}>{wort}</h2>
      <p>
        {/* `?? null`: Ein Server von vor dem 06.11.2026 kennt das Feld nicht. */}
        {aufgegeben !== null &&
          (aufgegeben === eigenerSitz
            ? t('filler.ende.selbstAufgegeben')
            : t('filler.ende.gegnerAufgegeben'))}
        {tf(
          // Wo es Sterne gibt, zaehlt ein Feld auch einmal zwei.
          sicht.variante === 'extreme' || sicht.variante === 'build'
            ? 'filler.ende.punkte'
            : 'filler.ende.felder',
          { meine, seine },
        )}
      </p>
      {meinZuschlag > 0 && (
        <p className="fl-zuschlag">{tf('filler.ende.zuschlagIch', { ...stand, n: meinZuschlag })}</p>
      )}
      {seinZuschlag > 0 && (
        <p className="fl-zuschlag">{tf('filler.ende.zuschlagGegner', { ...stand, n: seinZuschlag })}</p>
      )}
      <button className="fl-suchen" type="button" onClick={onZurueck}>
        {t('filler.zurueck')}
      </button>
    </div>
  );
}


/**
 * Der Bau-Knopf: im eigenen Zug zum Antippen (und seit dem 06.12.2026 zum
 * Ziehen, siehe `ziehen`), im Wartezustand derselbe Knopf gedimmt.
 *
 * Eine Komponente fuer beide Zustaende, damit sie gleich hoch bleiben — der
 * Fuss darf beim Zugwechsel nicht springen (siehe Warteband).
 */
function Bauknopf({
  rest,
  mauerSperre,
  inMauerPause,
  mauernJeZug,
  mauernDiesenZug,
  an,
  wartet = false,
  abgelehnt = 0,
  vorlaeufig = false,
  disabled,
  onClick,
  ziehen,
  knopfRef,
}: {
  rest: number;
  mauerSperre: number;
  inMauerPause: boolean;
  mauernJeZug: number;
  mauernDiesenZug: number;
  an: boolean;
  /** Der Gegner ist am Zug: gedimmt, nichts zu tippen. */
  wartet?: boolean;
  /**
   * Zaehler gesperrter Tipps (Punkt 20a): Jede Erhoehung laesst den Knopf
   * einmal rot aufleuchten — als `key` am Kreuz, damit die Bewegung bei
   * jedem Fehltipp neu startet und nicht nur beim ersten.
   */
  abgelehnt?: number;
  /** Beim Ziehen: Die Mauer ist schon „in der Hand", die Zahl zeigt eins weniger. */
  vorlaeufig?: boolean;
  disabled: boolean;
  onClick?: () => void;
  ziehen?: Pick<
    React.DOMAttributes<HTMLButtonElement>,
    'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'
  >;
  knopfRef?: React.Ref<HTMLButtonElement>;
}): React.JSX.Element {
  const zahl = vorlaeufig ? Math.max(0, rest - 1) : rest;
  return (
    <button
      ref={knopfRef}
      className="fl-bauknopf"
      type="button"
      data-an={an ? '' : undefined}
      data-wartet={wartet ? '' : undefined}
      data-gesperrt={mauerSperre > 0 ? '' : undefined}
      data-pause={inMauerPause ? '' : undefined}
      data-abgelehnt={abgelehnt > 0 ? '' : undefined}
      disabled={disabled}
      onClick={onClick}
      {...ziehen}
      aria-label={
        mauerSperre > 0
          ? tn('filler.mauer.gesperrt', mauerSperre)
          : inMauerPause
            ? tf('filler.mauer.pauseVorlesen', { rest })
            : mauernJeZug > 1
              ? tf('filler.mauer.bauenDoppel', {
                  rest,
                  zug: Math.max(0, mauernJeZug - mauernDiesenZug),
                })
              : tf('filler.mauer.bauen', { rest })
      }
    >
      {/*
        * In der Eroeffnung liegt eine Kette ueber dem Knopf und ein
        * Schloss zaehlt die Zuege herunter — die Zahl kommt aus der
        * Sicht (`mauerSperre`), der Client rechnet sie nicht nach.
        */}
      {mauerSperre > 0 ? <Schlossicon zahl={mauerSperre} /> : <Mauericon />}
      <span>{inMauerPause ? t('filler.mauer.pause') : t('filler.mauer')}</span>
      <em key={zahl} data-neu="">{zahl}</em>
      {/*
        * Die Mauern DIESES Zuges als Punkte: voll = noch zu setzen,
        * hohl = schon gesetzt. Nur wo es mehr als eine je Zug gibt
        * und gerade gebaut werden darf — in der Pause, in der
        * Eroeffnung und beim Warten waeren volle Punkte eine falsche Zusage.
        */}
      {mauernJeZug > 1 && mauerSperre === 0 && !inMauerPause && !wartet && (
        <span className="fl-zugmauern" aria-hidden="true">
          {Array.from({ length: mauernJeZug }, (_, nr) => (
            <i key={nr} data-gesetzt={nr < mauernDiesenZug ? '' : undefined} />
          ))}
        </span>
      )}
      {/* Gesperrte Kante (20a): kein Text am Brett, nur ein kurzes Kreuz. */}
      {abgelehnt > 0 && <i key={abgelehnt} className="fl-bauknopf-nein" aria-hidden="true" />}
    </button>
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
