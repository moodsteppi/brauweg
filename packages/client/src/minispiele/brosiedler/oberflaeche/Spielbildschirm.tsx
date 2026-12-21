/**
 * Brosiedler-Oberfläche: der Spielbildschirm — Bühne, Spielschleife und
 * alles, was darüber liegt.
 *
 * DATENFLUSS: Der Spielstand liegt in einer Ref und wird nur vom Kern
 * geändert (`takt`, `befehl`, `nachrechnen`). Nach jeder Änderung holt sich
 * der Bildschirm eine frische `sichtFuer` — daraus lesen alle Leisten und
 * Tafeln —, und der Adapter übersetzt dieselbe Sicht für die Bühne.
 * React rendert also einmal je Takt (×1: einmal je Sekunde), nicht in jedem
 * Bild. Was sich in jedem Bild bewegt (Schiffe zwischen zwei Takten,
 * Gerüste), schiebt der Adapter direkt in die `WeltDaten`, die die Bühne
 * ohnehin jedes Bild liest.
 *
 * SPIELSCHLEIFE: `requestAnimationFrame` mit festem Zeitschritt
 * (`taktgeber.ts`). Im Hintergrund läuft kein Bild, also auch kein Takt; wer
 * zurückkommt, bekommt die verpasste Zeit vom groben Nachrechnen des Kerns
 * (wie beim Öffnen eines Spielstands).
 *
 * SPEICHERN alle 30 s, beim Verstecken der Seite und beim Verlassen. Der
 * Zeitpunkt in der Kopfzeile ist der, bis zu dem die Zeit im Stand steckt
 * (`zeitkonto.ts`) — nicht der Moment des Schreibens.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { wirkendeBoosts } from '../../../kisten/kisten';
import { Brosiedlerbuehne, type BuehnenHandle, type Tippen } from '../buehne/Buehne';
import type { Bauvorschau, Feldmarkierung, Reichweite, StrassenVorschau } from '../buehne/welt';
import { Weltadapter } from '../adapter';
import {
  BAUSTOFFE,
  BREITE,
  GEBAEUDE,
  WERTE,
  HOEHE,
  STUFEN,
  befehl as kernBefehl,
  nachrechnen,
  pruefeAufforsten,
  pruefeBauen,
  pruefeStrasse,
  reichweiteVon,
  sichtFuer,
  speichern,
  strassenweg,
  takt as kernTakt,
  type Befehl,
  type Ereignis,
  type Ergebnis,
  type GebaeudeId,
  type Gruppe,
  type Nachrechnung,
  type Sicht,
  type Spielstand,
  type Ware,
} from '../kern';
import { Bauleiste, STRASSENKOSTEN, type Werkzeug } from './Bauleiste';
import { fehlmengen, naechsterPlatz, zahlInselFuer } from './bauplatz';
import { Buehnenschutz } from './Buehnenschutz';
import { GebaeudeTafel } from './GebaeudeTafel';
import { HaendlerTafel } from './HaendlerTafel';
import { Hinweis } from './Hinweis';
import { aktuellerHinweis, empfohleneInsel, erledigteHinweise, hinweisSprung, hinweisZiel } from './hinweise';
import { behebe, type Sprung } from './spruenge';
import { AktionSymbol, Muenze, WarenSymbol, type Aktion } from './symbole';
import { EngpassTafel, SeefahrtTafel, Sprungknoepfe } from './Uebersicht';
import { InselListe, InselTafel } from './InselTafel';
import { Kopfleiste } from './Kopfleiste';
import { LagerTafel } from './LagerTafel';
import { Meldungen, useMeldungen, type MeldungsSymbol } from './Meldungen';
import { SchiffeTafel } from './SchiffeTafel';
import { EinstellungenBlatt, WegBlatt } from './Startmenue';
import { type Einstellungen } from './speicher';
import { sichere } from './wolke';
import { befehlsTon, klinge, wichtigsterTon } from './klaenge';
import { tageszeit, wetter } from './stimmung';
import { Taktgeber, type Tempo } from './taktgeber';
import { spielkuerzel } from './tasten';
import { Zeitkonto } from './zeitkonto';
import { ereignisText, ereignisTon, gebaeudeName, grundText, wareName, type Ton } from './texte';
import { taler } from './format';
import { ZieleTafel } from './ZieleTafel';
import { Blatt } from './Blatt';
import stil from './oberflaeche.module.css';

/** Der Spieler am Gerät ist immer Siedler 0 (Kern: `neuesSpiel` legt ihn zuerst an). */
const ICH = 0;
/** Alle 30 s sichern (Plan, Abschnitt 8). */
const SICHERN_ALLE_MS = 30_000;
/** Wer länger als so viele Sekunden weg war (Seite im Hintergrund), bekommt nachgerechnet. */
const NACHRECHNEN_AB = 20;
/** Ab hier lohnt die Zusammenfassung „Während du weg warst …“. */
const ZUSAMMENFASSUNG_AB = 120;
/** Taler je gepflanztem Baum — aus dem Katalog, damit der Hinweis dieselbe Zahl nennt, die der Kern abbucht. */
const BAUMKOSTEN = WERTE.wald.pflanzKosten;

type Tafel =
  | { art: 'gebaeude'; id: number }
  | { art: 'lager'; ware?: Ware }
  | { art: 'schiffe' }
  /** `ware`: von einem Engpass aus — diese Ware steht aufgeklappt. */
  | { art: 'haendler'; ware?: Ware }
  | { art: 'ziele' }
  | { art: 'engpass' }
  | { art: 'seefahrt' }
  /** `feld`: das angetippte Feld — von dort aus sucht „Kontor bauen“ den Platz auf genau dieser Insel. */
  | { art: 'insel'; id: number; feld: [number, number] }
  /** `empfohlen`: über die Aufgabe „zweite Insel“ geöffnet — dann steht die passende freie Insel markiert oben. */
  | { art: 'inseln'; empfohlen?: boolean }
  | { art: 'pause' }
  | { art: 'einstellungen' }
  | { art: 'weg'; weg: Nachrechnung; abwesend: number };

export interface SpielStart {
  stand: Spielstand;
  platz: number;
  /** Ergebnis des Nachrechnens beim Laden, falls Zeit verstrichen war. */
  weg?: { weg: Nachrechnung; abwesend: number };
}

interface Props {
  start: SpielStart;
  einstellungen: Einstellungen;
  /** Nur aus der Probe (`?zeitraffer=20`): Zeit so viel schneller. */
  zeitraffer?: number;
  onEinstellungen: (e: Einstellungen) => void;
  onVerlassen: () => void;
}

interface Geist {
  art: GebaeudeId;
  /** Linke obere Ecke der Grundfläche. */
  x: number;
  y: number;
  drehung: number;
}

/**
 * Das gemalte Symbol vor einer Ereignismeldung. Fehlt eine Ware, zeigt die
 * Meldung die Ware selbst — das sagt mehr als ein Warnzeichen.
 */
function ereignisSymbol(e: Ereignis, ton: Ton): MeldungsSymbol | undefined {
  if (e.art === 'piraten_gesichtet' || e.art === 'piraten_ueberfall') return { aktion: 'angriff' };
  if (e.art === 'ziel_erreicht') return { aktion: 'ziele' };
  if (e.art === 'haus_aufgestiegen' || e.art === 'stufe_erreicht') return { aktion: 'wohnen' };
  if (e.art === 'haendler_besuch') return { aktion: 'haendler' };
  if (typeof e.daten.ware === 'string') return { ware: e.daten.ware as Ware };
  return ton === 'schlecht' ? { aktion: 'abbrechen' } : undefined;
}

function geistAuf(art: GebaeudeId, fx: number, fy: number, drehung: number): Geist {
  const n = GEBAEUDE[art].groesse;
  // Das getippte Feld liegt in der Mitte der Grundfläche, nicht an ihrer Ecke.
  return { art, x: fx - Math.floor((n - 1) / 2), y: fy - Math.floor((n - 1) / 2), drehung };
}

function imGeist(g: Geist, x: number, y: number): boolean {
  const n = GEBAEUDE[g.art].groesse;
  return x >= g.x && x < g.x + n && y >= g.y && y < g.y + n;
}

/** Farben der Kreise und Felder auf der Karte. */
const FARBE_REICHWEITE = '#f2c14e';
const FARBE_WACHTURM = '#ff7a5c';
const FARBE_EINFLUSS = '#7fc8ff';
const FARBE_ZIEL = '#ff5a4a';
/** Der Bauplatz, den die Aufgabe vorschlägt. */
const FARBE_VORSCHLAG = '#ffd76a';

/**
 * Maus und Tastatur oder Finger? Am Gerät festgemacht, nicht am letzten
 * Ereignis: Bis zum 29.11.2026 hing der Hinweistext am letzten Zeiger, und
 * ein Handy, an dem einmal ein Mausereignis ankam, zeigte „R dreht · Esc
 * bricht ab“ (Prüfer, Mangel 2). Tastaturhinweise gehören zur Desktop-Eingabe.
 */
function hatTastatur(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
}

/** Gestenhinweise beim ersten Einsatz — gemerkt wie die Aufgaben in `hinweiseGesehen`. */
const GESTE_KARTE = 'geste.karte';
const GESTE_BAUEN = 'geste.bauen';
const GESTE_STRASSE = 'geste.strasse';

/** Zwei Felder nebeneinander (auch schräg)? Dann setzt ein neuer Zug den Straßenentwurf fort. */
function nahe(a: [number, number], b: [number, number]): boolean {
  return Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1;
}

export function Spielbildschirm({ start, einstellungen, zeitraffer = 1, onEinstellungen, onVerlassen }: Props): React.JSX.Element {
  const stand = useRef(start.stand).current;
  // Adapter und erste Sicht in EINEM Anfangswert: Im StrictMode ruft React Anfangswerte doppelt auf und
  // behält je einen. Getrennt (useMemo + useState) bekam die Bühne beim Anspielen einen Adapter, den
  // nie jemand gefüllt hatte — bis zum ersten Takt stand dort nur Sand, und wer pausiert lud, sah nichts.
  const [anfang] = useState(() => {
    const a = new Weltadapter(BREITE, HOEHE);
    const s = sichtFuer(stand, ICH);
    a.aktualisiere(s);
    return { adapter: a, sicht: s };
  });
  const adapter = anfang.adapter;
  const [sicht, setSicht] = useState<Sicht>(anfang.sicht);
  /**
   * Boost-Karte „Siedler-Eile": Bis zu dieser Wanduhrzeit bauen die eigenen
   * Werften doppelt so schnell. Der Server kennt keine Bauzeit (er verwahrt
   * nur Spielstände), also fragt der Bildschirm einmal die Minute nach.
   */
  const eileBis = useRef(0);
  useEffect(() => {
    const holen = (): void => {
      void wirkendeBoosts().then((liste) => {
        const bis = liste.find((b) => b.art === 'siedler-eile')?.bis;
        eileBis.current = bis ? Date.parse(bis) : 0;
      });
    };
    holen();
    const uhr = window.setInterval(holen, 60_000);
    return () => window.clearInterval(uhr);
  }, []);
  const sichtRef = useRef(sicht);
  sichtRef.current = sicht;
  const buehne = useRef<BuehnenHandle>(null);
  /**
   * Das Feld unter dem Blickziel der Kamera — dort steht am Handy der Geist.
   * Früher ein Strahl durch einen festen Bildschirmpunkt (46 % der Höhe); der
   * traf nach `fliegeZu` ein Feld daneben, und der Geist stand nie dort, wohin
   * die Kamera ihn gerade gebracht hatte.
   */
  const mittenfeld = useCallback((): [number, number] | null => {
    const b = buehne.current?.blick();
    if (!b) return null;
    const fx = Math.floor(b.x);
    const fy = Math.floor(b.z);
    return fx >= 0 && fy >= 0 && fx < BREITE && fy < HOEHE ? [fx, fy] : null;
  }, []);
  const taktgeber = useRef(new Taktgeber());
  const zeitkonto = useRef(new Zeitkonto());
  // Für das Pausenmenü: Schlug die letzte Sicherung fehl, steht es dort — und „Verlassen“ fragt nach.
  const [speicherFehler, setSpeicherFehler] = useState(false);
  taktgeber.current.raffer = zeitraffer;
  const [tempo, setTempoZustand] = useState<Tempo>(1);
  const [werkzeug, setWerkzeug] = useState<Werkzeug>({ art: 'ansehen' });
  const [geist, setGeist] = useState<Geist | null>(null);
  const [tafel, setTafel] = useState<Tafel | null>(start.weg && start.weg.abwesend >= ZUSAMMENFASSUNG_AB ? { art: 'weg', ...start.weg } : null);
  const [abrissZiel, setAbrissZiel] = useState<number | null>(null);
  const [talerFehlen, setTalerFehlen] = useState(0);
  const [aktiveInsel, setAktiveInsel] = useState(sicht.eigen.heimat);
  const { meldungen, melde, weg: meldungWeg } = useMeldungen();
  // Blätter klingen beim Auf- und Zuklappen; ein Wechsel von Blatt zu Blatt bleibt still.
  const tafelOffen = tafel !== null;
  const tafelVorher = useRef(tafelOffen);
  useEffect(() => {
    if (tafelVorher.current === tafelOffen) return;
    tafelVorher.current = tafelOffen;
    klinge({ name: tafelOffen ? 'blatt-auf' : 'blatt-zu', lautstaerke: 0.4, rang: 0 });
  }, [tafelOffen]);
  const gesehenBis = useRef(sicht.ereignisse.reduce((m, e) => Math.max(m, e.nr), 0));
  const fingerModus = useRef(true);
  const [leisteOffen, setLeisteOffen] = useState(false);
  // Der rote Punkt am Zielknopf: neue Meilensteine seit dem letzten Blick in die Tafel.
  const [zieleGesehen, setZieleGesehen] = useState(() => sicht.ziele.filter((z) => z.erreicht !== null).length);
  const [tastatur, setTastatur] = useState(hatTastatur);
  // Ein Tablet mit angesteckter Maus wechselt mitten im Spiel: Dann wechseln auch die Hinweise.
  useEffect(() => {
    const m = window.matchMedia?.('(hover: hover) and (pointer: fine)');
    if (!m) return;
    const neu = () => setTastatur(m.matches);
    m.addEventListener?.('change', neu);
    return () => m.removeEventListener?.('change', neu);
  }, []);
  // Für Rückrufe aus der Spielschleife: immer die neuesten Einstellungen, sonst überschreibt ein alter Stand neue Häkchen.
  const einstellungenRef = useRef(einstellungen);
  einstellungenRef.current = einstellungen;
  const gesehen = (k: string) => einstellungen.hinweiseAus || einstellungen.hinweiseGesehen.includes(k);
  const merke = useCallback(
    (k: string) => {
      const e = einstellungenRef.current;
      if (!e.hinweiseGesehen.includes(k)) onEinstellungen({ ...e, hinweiseGesehen: [...e.hinweiseGesehen, k] });
    },
    [onEinstellungen],
  );
  const merkeRef = useRef(merke);
  merkeRef.current = merke;
  // Die Namen der Seitenknöpfe: nur bis zum ersten Tipp auf einen davon oder 15 s nach dem Start.
  // Bewusst nicht an „Keine Hinweise mehr“ gekoppelt — die Namen sind Beschriftung, kein Hinweis.
  const seitenNamen = !einstellungen.hinweiseGesehen.includes('seitennamen');
  const merkeSeitenNamen = useCallback(() => merkeRef.current('seitennamen'), []);
  useEffect(() => {
    if (!seitenNamen) return;
    const uhr = window.setTimeout(merkeSeitenNamen, 15000);
    return () => window.clearTimeout(uhr);
  }, [seitenNamen, merkeSeitenNamen]);
  /** „Zeig mir“ aus der Aufgabe: Die Bauleiste klappt diesen Reiter auf. */
  const [oeffnen, setOeffnen] = useState<{ reiter: Gruppe; nr: number } | null>(null);
  /** Der Bauplatz, den die laufende Aufgabe markiert (unten gerechnet, hier für `waehleWerkzeug`). */
  const hinweisPlatzRef = useRef<{ art: GebaeudeId; insel: number; feld: [number, number] } | null>(null);

  // ---------------------------------------------------------------------------
  // Sicht auffrischen, Ereignisse melden
  // ---------------------------------------------------------------------------

  const auffrischen = useCallback(() => {
    // Mit dem Stand des Adapters: Dann nennt der Kern nur die Felder seither, und die Bühne baut nur diese neu.
    const s = sichtFuer(stand, ICH, adapter.kartenStand);
    adapter.aktualisiere(s);
    setSicht(s);
    const neu: typeof s.ereignisse = [];
    for (const e of s.ereignisse) {
      if (e.nr <= gesehenBis.current) continue;
      gesehenBis.current = e.nr;
      // Ein Händlerbesuch ohne Handel ist keine Nachricht — beim Anspielen stand „0 gekauft, 0 verkauft“ alle paar Minuten da.
      if (e.art === 'haendler_besuch' && !e.daten.gekauft && !e.daten.verkauft) continue;
      neu.push(e);
      const ton = ereignisTon(e);
      melde(ereignisText(e, s), ton, ereignisSymbol(e, ton));
    }
    // Ein Ton je Auffrischen, der wichtigste gewinnt (klaenge.ts).
    klinge(wichtigsterTon(neu));
  }, [stand, adapter, melde]);

  const fuehreAus = useCallback(
    (b: Befehl, still = false): Ergebnis => {
      const e = kernBefehl(stand, ICH, b);
      if (!still) klinge(befehlsTon(b, e));
      if (e.ok) auffrischen();
      else if (!still) {
        melde(grundText(e.grund), 'schlecht');
        if (e.grund === 'taler') setTalerFehlen((n) => n + 1);
      }
      return e;
    },
    [stand, auffrischen, melde],
  );

  // Zum Nachsehen in der Entwicklung (Konsole), wie `__brosiedlerBuehne`: Stand, Sicht und Befehle.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const fenster = window as unknown as Record<string, unknown>;
    // `zeige(id)` öffnet die Tafel eines Gebäudes und fliegt hin — für Sichtproben, die ein bestimmtes Haus brauchen.
    fenster.__brosiedler = {
      stand,
      sicht: () => sichtRef.current,
      befehl: fuehreAus,
      zeige: (id: number) => {
        const g = sichtRef.current.gebaeude.find((x) => x.id === id);
        if (!g) return false;
        buehne.current?.fliegeZu(g.x + g.groesse / 2, g.y + g.groesse / 2, 30);
        setTafel({ art: 'gebaeude', id });
        return true;
      },
      tafel: (t: Tafel | null) => setTafel(t),
    };
    return () => {
      delete fenster.__brosiedler;
    };
  }, [stand, fuehreAus]);

  // ---------------------------------------------------------------------------
  // Speichern
  // ---------------------------------------------------------------------------

  const sichern = useCallback((): boolean => {
    const s = sichtRef.current;
    let ok: boolean;
    try {
      ok = sichere(start.platz, speichern(stand), {
        name: s.spieler[ICH]?.name ?? '',
        takt: stand.takt,
        gespeichert: zeitkonto.current.abgerechnetBis(Date.now()),
        bewohner: s.eigen.bewohnerGesamt,
        stufe: STUFEN.indexOf(s.eigen.hoechsteStufe),
        saat: stand.saat,
      });
    } catch {
      // Auch ein Stand, der sich nicht in Text fassen lässt, ist ein Fehlschlag, den man sehen muss.
      ok = false;
    }
    if (!ok) melde(t('brosiedler.speichern.fehler'), 'schlecht', { aktion: 'abbrechen' });
    setSpeicherFehler(!ok);
    return ok;
  }, [stand, start.platz, melde]);

  useEffect(() => {
    const uhr = window.setInterval(sichern, SICHERN_ALLE_MS);
    const verstecken = () => {
      // Lief die Zeit in diesem Moment? Bei Pause oder offenem Menü steht sie, dann gibt es nichts nachzurechnen.
      zeitkonto.current.verstecke(Date.now(), taktgeber.current.tempo > 0);
      sichern();
    };
    const sichtbarkeit = () => {
      if (document.visibilityState === 'hidden') {
        verstecken();
        return;
      }
      // Zurück aus dem Hintergrund: Die Schleife stand, die Zeit nicht. Nachrechnen wie beim Laden.
      const abwesend = zeitkonto.current.zeige(Date.now());
      if (abwesend < NACHRECHNEN_AB) return;
      const weg = nachrechnen(stand, abwesend);
      taktgeber.current.zuruecksetzen();
      auffrischen();
      // Gleich festschreiben: Stürzte die Seite vor der nächsten regulären Sicherung ab, rechnete das
      // Laden dieselbe Zeit sonst noch einmal nach.
      sichern();
      if (abwesend >= ZUSAMMENFASSUNG_AB) setTafel({ art: 'weg', weg, abwesend });
    };
    window.addEventListener('pagehide', verstecken);
    document.addEventListener('visibilitychange', sichtbarkeit);
    return () => {
      window.clearInterval(uhr);
      window.removeEventListener('pagehide', verstecken);
      document.removeEventListener('visibilitychange', sichtbarkeit);
      // Beim Verlassen des Bildschirms (Menü, Navigation) ein letztes Mal.
      sichern();
    };
  }, [sichern, stand, auffrischen]);

  // ---------------------------------------------------------------------------
  // Spielschleife
  // ---------------------------------------------------------------------------

  // Während „Während du weg warst“, das Pausenmenü oder die Einstellungen daraus offen sind, steht die
  // Zeit. Die Einstellungen fehlten hier: Der Weg Pause → Einstellungen ließ das Spiel wieder laufen.
  const angehalten = tempo === 0 || tafel?.art === 'pause' || tafel?.art === 'einstellungen' || tafel?.art === 'weg';
  useEffect(() => {
    taktgeber.current.tempo = angehalten ? 0 : tempo;
  }, [tempo, angehalten]);

  const geistRef = useRef(geist);
  geistRef.current = geist;
  const werkzeugRef = useRef(werkzeug);
  werkzeugRef.current = werkzeug;

  // Die Kartengeste gilt als gelernt, sobald die Kamera sich spürbar bewegt hat.
  const kartenGesteOffen = useRef(!tastatur && !einstellungen.hinweiseAus && !einstellungen.hinweiseGesehen.includes(GESTE_KARTE));
  useEffect(() => {
    let lauf = 0;
    let vorher = performance.now();
    let mitteSeit = 0;
    let inselSeit = 0;
    let blickStart: { x: number; z: number } | null = null;
    const schritt = (jetzt: number) => {
      const dt = (jetzt - vorher) / 1000;
      vorher = jetzt;
      const n = taktgeber.current.bild(dt);
      if (n > 0) {
        kernTakt(stand, n, Date.now() < eileBis.current ? ICH : undefined);
        auffrischen();
      }
      adapter.bewege(taktgeber.current.anteil);

      // Am Handy steht der Geist in der Bildmitte; wer die Karte zieht, schiebt den Bauplatz darunter durch.
      mitteSeit += dt;
      const w = werkzeugRef.current;
      if (w.art === 'bauen' && fingerModus.current && mitteSeit > 0.08) {
        mitteSeit = 0;
        const f = mittenfeld();
        const g = geistRef.current;
        if (f) {
          const neu = geistAuf(w.gebaeude, f[0], f[1], g?.drehung ?? 0);
          if (!g || g.x !== neu.x || g.y !== neu.y || g.art !== neu.art) setGeist(neu);
        }
      }
      // Die Insel unter dem Blick bestimmt, aus welchem Lager die Bauleiste „nicht genug“ rechnet.
      inselSeit += dt;
      if (inselSeit > 0.5 && buehne.current) {
        inselSeit = 0;
        const b = buehne.current.blick();
        const fx = Math.floor(b.x);
        const fy = Math.floor(b.z);
        const s = sichtRef.current;
        if (fx >= 0 && fy >= 0 && fx < s.karte.breite && fy < s.karte.hoehe) {
          const insel = s.karte.insel[fy * s.karte.breite + fx];
          if (insel >= 0 && s.inseln[insel]?.besitzer === ICH) setAktiveInsel((alt) => (alt === insel ? alt : insel));
        }
        if (kartenGesteOffen.current) {
          if (!blickStart) blickStart = { x: b.x, z: b.z };
          else if (Math.hypot(b.x - blickStart.x, b.z - blickStart.z) > 2) {
            kartenGesteOffen.current = false;
            merkeRef.current(GESTE_KARTE);
          }
        }
      }
      lauf = requestAnimationFrame(schritt);
    };
    lauf = requestAnimationFrame(schritt);
    return () => cancelAnimationFrame(lauf);
  }, [stand, adapter, auffrischen]);

  // ---------------------------------------------------------------------------
  // Bauen
  // ---------------------------------------------------------------------------

  // An der ganzen Sicht: Jeder Takt und jeder erfolgreiche Befehl bringt eine neue. Vorher hing die Prüfung an
  // Takt und Kasse — ein Befehl, der im selben Takt nur Lager oder Karte änderte, ließ sie veraltet stehen.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pruefung = useMemo(() => (geist ? pruefeBauen(stand, ICH, geist.art, geist.x, geist.y) : null), [geist, stand, sicht]);
  const vorschau: Bauvorschau | null = geist
    ? {
        art: geist.art,
        x: geist.x,
        y: geist.y,
        groesse: GEBAEUDE[geist.art].groesse,
        drehung: geist.drehung,
        erlaubt: !!pruefung?.ok,
        // Kontor und Lagerhaus SIND das Lager — ein Anschlusszeichen davor hiesse „hier fehlt eine Straße“,
        // obwohl nichts fehlt. Fuer alle anderen sucht die Bühne das Anschlussfeld selbst.
        ...(geist.art === 'kontor' || geist.art === 'lagerhaus' ? { anschluss: null } : {}),
      }
    : null;

  /**
   * Der Geist springt zum nächsten freien Platz um die Bildmitte, die Kamera fliegt mit. Mit `ziel`
   * (Inseltafel: „Kontor bauen“) zählt nur diese Insel, gesucht wird vom angetippten Feld aus.
   */
  const zumPlatz = useCallback(
    (art: GebaeudeId, weite: number, ziel?: { insel: number; feld: [number, number] }) => {
      const mitte = mittenfeld();
      const f = ziel?.feld ?? mitte;
      if (!f) return;
      // Ein Kontor ohne Zielinsel: auf der Insel unter der Bildmitte, falls dort eine ist.
      const k = stand.karte;
      const insel = ziel?.insel ?? (art === 'kontor' ? k.insel[f[1] * k.breite + f[0]] : -1);
      // Was ans Ufer, an den Strand oder an den Berg muss, sucht weiter: Die Küste nahe der Mitte ist bald bebaut.
      const lage = GEBAEUDE[art].lage;
      const platz = naechsterPlatz(stand, ICH, art, f[0], f[1], art === 'kontor' ? 48 : lage.ufer || lage.strand || lage.berg ? Math.max(weite, 32) : weite, insel);
      const hin = platz ?? f;
      if (!mitte || hin[0] !== mitte[0] || hin[1] !== mitte[1]) buehne.current?.fliegeZu(hin[0] + 0.5, hin[1] + 0.5);
      setGeist((alt) => geistAuf(art, hin[0], hin[1], alt?.drehung ?? 0));
    },
    [stand, mittenfeld],
  );

  const waehleWerkzeug = useCallback(
    (w: Werkzeug, ziel?: { insel: number; feld: [number, number] }) => {
      setWerkzeug(w);
      setAbrissZiel(null);
      if (w.art !== 'bauen') {
        setGeist(null);
        return;
      }
      setTafel(null);
      // Der Geist erscheint in der Bildmitte, oder am nächsten Platz, wo es geht; die Schleife hält ihn dort.
      // Hat die Aufgabe für genau dieses Gebäude einen Platz markiert, beginnt er dort.
      const vorschlag = hinweisPlatzRef.current;
      zumPlatz(w.gebaeude, 14, ziel ?? (vorschlag && vorschlag.art === w.gebaeude ? { insel: vorschlag.insel, feld: vorschlag.feld } : undefined));
    },
    [zumPlatz],
  );

  const setze = useCallback(
    (g: Geist) => {
      const s = sichtRef.current;
      const inselVorher = s.karte.insel[g.y * s.karte.breite + g.x];
      const neueInsel = inselVorher >= 0 && (s.inseln[inselVorher]?.besitzer ?? -1) < 0;
      const e = fuehreAus({ art: 'bauen', gebaeude: g.art, x: g.x, y: g.y, drehung: g.drehung });
      // Keine Meldung für Hütten (man setzt sie in Reihen, das Gerüst sagt genug) und keine doppelte für
      // ein Kontor auf neuer Insel — dort meldet der Kern schon „Neues Kontor auf …“.
      if (e.ok && GEBAEUDE[g.art].gruppe !== 'wohnen' && !neueInsel) melde(tf('brosiedler.bau.gebaut', { name: gebaeudeName(g.art) }), 'gut', { aktion: 'bauen' });
      // Einmal am Finger gebaut: Dann ist die Geste gelernt, und der Text über den Knöpfen entfällt.
      if (e.ok) merke(GESTE_BAUEN);
      // Häuser setzt man in Reihen; Betriebe meist einzeln. Nach einem Betrieb also zurück zum Ansehen,
      // nach einer Hütte gleich zum nächsten freien Platz daneben (am Handy; die Maus zeigt selbst).
      if (e.ok && GEBAEUDE[g.art].gruppe !== 'wohnen') waehleWerkzeug({ art: 'ansehen' });
      else if (e.ok && fingerModus.current) zumPlatz(g.art, 8);
    },
    [fuehreAus, melde, waehleWerkzeug, zumPlatz, merke],
  );

  const drehe = useCallback(() => setGeist((g) => (g ? { ...g, drehung: (g.drehung + 1) % 4 } : g)), []);

  const abbrechen = useCallback(() => waehleWerkzeug({ art: 'ansehen' }), [waehleWerkzeug]);

  // Tasten am PC: R dreht, Esc bricht ab, Leertaste hält an — aber nie auf Kosten eines Knopfs oder Felds (tasten.ts).
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      const k = spielkuerzel(e.key, e.target instanceof Element ? (e.target as HTMLElement) : null);
      if (k === 'drehen') drehe();
      else if (k === 'abbrechen') abbrechen();
      else if (k === 'pause') {
        e.preventDefault();
        setTempoZustand((tp) => (tp === 0 ? 1 : 0));
      } else if (k !== null) setTempoZustand(k);
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [drehe, abbrechen]);

  // ---------------------------------------------------------------------------
  // Eingaben von der Bühne
  // ---------------------------------------------------------------------------

  const tippen = useCallback(
    (tp: Tippen) => {
      fingerModus.current = !tp.maus;
      const w = werkzeugRef.current;
      const s = sichtRef.current;
      if (w.art === 'bauen') {
        const g = geistRef.current;
        if (tp.maus) {
          const neu = geistAuf(w.gebaeude, tp.x, tp.y, g?.drehung ?? 0);
          setGeist(neu);
          setze(neu);
        } else if (g && imGeist(g, tp.x, tp.y)) {
          setze(g);
        } else {
          // Antippen daneben: dorthin schauen — der Geist folgt der Bildmitte.
          buehne.current?.fliegeZu(tp.x + 0.5, tp.y + 0.5);
        }
        return;
      }
      // Straße und Aufforsten: Ein Tipp ist ein Zug über ein Feld, den `ziehen` schon gebaut hat.
      if (w.art === 'strasse' || w.art === 'aufforsten') return;
      if (w.art === 'schiffsziel') {
        const e =
          w.modus === 'fahren'
            ? fuehreAus({ art: 'fahren', schiff: w.schiff, x: tp.x, y: tp.y })
            : tp.gebaeude !== null
              ? fuehreAus({ art: 'angriff', schiff: w.schiff, ziel: tp.gebaeude })
              : ({ ok: false, grund: 'kein_ziel' } as const);
        if (!e.ok && tp.gebaeude === null && w.modus === 'angriff') melde(grundText('kein_ziel'), 'schlecht');
        if (e.ok) {
          melde(t(w.modus === 'fahren' ? 'brosiedler.schiffsziel.kursGesetzt' : 'brosiedler.schiffsziel.angriffGesetzt'), 'gut', { aktion: w.modus === 'fahren' ? 'fahren' : 'angriff' });
          setWerkzeug({ art: 'ansehen' });
        }
        return;
      }
      // Die Bühne trifft Gebäude selbst (Hüllquader je Modell): Wer aufs Dach tippt, meint das Haus.
      const gebaeude = tp.gebaeude;
      if (w.art === 'abriss') {
        if (gebaeude !== null) setAbrissZiel(gebaeude);
        else if (s.karte.strasse[tp.y * s.karte.breite + tp.x]) fuehreAus({ art: 'strasseEntfernen', felder: [[tp.x, tp.y]] });
        return;
      }
      if (gebaeude !== null) {
        setTafel({ art: 'gebaeude', id: gebaeude });
        return;
      }
      // Fremdes oder freies Land: Was ist das für eine Insel? (Eigenes Land: Tafel zu.)
      const insel = s.karte.insel[tp.y * s.karte.breite + tp.x];
      if (insel >= 0 && s.inseln[insel]?.besitzer !== ICH) setTafel({ art: 'insel', id: insel, feld: [tp.x, tp.y] });
      else setTafel((alt) => (alt?.art === 'gebaeude' || alt?.art === 'insel' ? null : alt));
    },
    [fuehreAus, setze, melde],
  );

  const zeiger = useCallback((feld: [number, number] | null) => {
    const w = werkzeugRef.current;
    fingerModus.current = false;
    if (w.art !== 'bauen' || !feld) return;
    setGeist((alt) => {
      const neu = geistAuf(w.gebaeude, feld[0], feld[1], alt?.drehung ?? 0);
      return alt && alt.x === neu.x && alt.y === neu.y && alt.art === neu.art ? alt : neu;
    });
  }, []);

  /**
   * Straße ziehen und Aufforsten: Die Felder unter dem Finger sammeln sich zu
   * einem Weg, der als Vorschau auf der Karte liegt (grün, oder rot, wenn
   * Taler fehlen). Gebaut wird erst beim Loslassen, in einem Befehl —
   * vorher baute der Zug alle 280 ms ein Stück, und ein Weg, der am Ende doch
   * nicht passte, lag schon halb da.
   */
  const [zugFelder, setZugFelder] = useState<[number, number][] | null>(null);
  const zug = useRef<{ letztes: [number, number]; felder: [number, number][] } | null>(null);
  /**
   * Am Finger baut das Loslassen nicht sofort (seit 29.11.2026): Der Weg
   * bleibt als Entwurf liegen, und erst „5 Felder bauen · 10 Taler“ über der
   * Bauleiste bestätigt ihn. Ein Daumen, der ein Feld zu weit rutscht, kostete
   * sonst Taler für ein Stück, das niemand wollte — und die Kosten sah man erst
   * hinterher. Ein neuer Zug, der am Ende des Entwurfs ansetzt, verlängert ihn.
   * Mit der Maus bleibt es beim Bauen beim Loslassen: Dort zielt man genau.
   */
  const entwurf = useRef<[number, number][] | null>(null);
  const [entwurfDa, setEntwurfDa] = useState(false);
  const baueZug = useCallback(
    (felder: [number, number][], pflanzen: boolean) => {
      const e = fuehreAus(pflanzen ? { art: 'aufforsten', felder } : { art: 'strasse', felder }, true);
      // „Keine Straße“ heißt beim Ziehen meist: Dort liegt schon eine. „Kein Förster“ beim Pflanzen:
      // Der Finger streifte nur Felder außer Reichweite oder schon stehende Bäume. Beides ist kein Fehler.
      if (!e.ok && e.grund !== 'keine_strasse' && e.grund !== 'kein_foerster') {
        melde(grundText(e.grund), 'schlecht');
        if (e.grund === 'taler') setTalerFehlen((n) => n + 1);
      }
      if (e.ok) merke(GESTE_STRASSE);
      return e.ok;
    },
    [fuehreAus, melde, merke],
  );
  const verwerfen = useCallback(() => {
    entwurf.current = null;
    setEntwurfDa(false);
    zug.current = null;
    setZugFelder(null);
  }, []);
  const bestaetigen = useCallback(() => {
    const felder = entwurf.current;
    const w = werkzeugRef.current;
    if (!felder) return;
    if (baueZug(felder, w.art === 'aufforsten')) verwerfen();
  }, [baueZug, verwerfen]);
  const ziehen = useCallback(
    (phase: 'start' | 'zug' | 'ende', feld: [number, number]) => {
      const w = werkzeugRef.current;
      if (w.art !== 'strasse' && w.art !== 'aufforsten') return;
      if (phase === 'start' || !zug.current) {
        const alt = entwurf.current;
        const ende = alt?.[alt.length - 1];
        if (alt && ende && nahe(ende, feld)) {
          zug.current = { letztes: ende, felder: alt.slice() };
          if (feld[0] !== ende[0] || feld[1] !== ende[1]) zug.current.felder.push(...strassenweg(ende, feld).slice(1));
          zug.current.letztes = feld;
        } else {
          zug.current = { letztes: feld, felder: [feld] };
        }
      } else if (feld[0] !== zug.current.letztes[0] || feld[1] !== zug.current.letztes[1]) {
        zug.current.felder.push(...strassenweg(zug.current.letztes, feld).slice(1));
        zug.current.letztes = feld;
      }
      if (phase !== 'ende') {
        setZugFelder(zug.current.felder.slice());
        return;
      }
      const felder = zug.current.felder;
      zug.current = null;
      if (!tastatur) {
        entwurf.current = felder;
        setEntwurfDa(true);
        setZugFelder(felder.slice());
        return;
      }
      setZugFelder(null);
      baueZug(felder, w.art === 'aufforsten');
    },
    [baueZug, tastatur],
  );

  /**
   * Abgebrochener Zug (Anruf, zweiter Finger, verlorener Zeiger): Die Bühne
   * baut dann nichts, und hier verschwindet die Vorschau — sonst lag sie bis
   * zum nächsten Zug als grüner Weg auf der Karte, der nie gebaut wird. Ein
   * Entwurf von vorher bleibt stehen.
   */
  const zugAbbrechen = useCallback(() => {
    zug.current = null;
    setZugFelder(entwurf.current ? entwurf.current.slice() : null);
  }, []);

  // ---------------------------------------------------------------------------
  // Einstiegshinweise
  // ---------------------------------------------------------------------------

  const erledigt = erledigteHinweise(sicht, einstellungen.hinweiseGesehen);
  const erledigtSchluessel = erledigt.join(',');
  useEffect(() => {
    if (!erledigtSchluessel) return;
    onEinstellungen({ ...einstellungen, hinweiseGesehen: [...einstellungen.hinweiseGesehen, ...erledigtSchluessel.split(',')] });
    // Am Schlüssel der erledigten Hinweise, nicht an den Objekten (CLAUDE.md).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [erledigtSchluessel]);
  const hinweis = werkzeug.art === 'ansehen' && !tafel && !leisteOffen ? aktuellerHinweis(sicht, einstellungen.hinweiseGesehen, einstellungen.hinweiseAus) : null;
  // Die Bauleiste zeigt, wohin der Hinweis meint — auch wenn er gerade unter den offenen Karten weicht.
  const offenerHinweis = werkzeug.art === 'ansehen' && !tafel ? aktuellerHinweis(sicht, einstellungen.hinweiseGesehen, einstellungen.hinweiseAus) : null;
  const hervor = offenerHinweis ? hinweisZiel(offenerHinweis, sicht) : null;

  /**
   * Der Bauplatz zur Aufgabe: nahe dem Heimatkontor, gesucht wie beim Bauen
   * selbst (`naechsterPlatz`). Er leuchtet auf der Karte, „Zeig mir“ fliegt
   * hin, und wählt man das Gebäude, steht der Geist schon dort. Gerechnet nur,
   * wenn sich Gebäude ändern — die Suche prüft viele Plätze.
   */
  const vorschlagArt = werkzeug.art === 'ansehen' && !tafel ? hervor?.gebaeude : undefined;
  const hinweisPlatz = useMemo(() => {
    if (!vorschlagArt) return null;
    const heimat = sicht.eigen.heimat;
    const kontor = sicht.gebaeude.find((g) => g.besitzer === ICH && g.art === 'kontor' && g.insel === heimat);
    if (!kontor) return null;
    const lage = GEBAEUDE[vorschlagArt].lage;
    const weite = lage.ufer || lage.strand || lage.berg || lage.wald ? 32 : 14;
    const p = naechsterPlatz(stand, ICH, vorschlagArt, kontor.x + 1, kontor.y + 1, weite, heimat);
    return p ? { art: vorschlagArt, insel: heimat, feld: p } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vorschlagArt, sicht.gebaeudeVersion, stand]);
  if (hinweisPlatz) hinweisPlatzRef.current = hinweisPlatz;
  else if (werkzeug.art === 'ansehen') hinweisPlatzRef.current = null;

  /** „Zeig mir“: die Kategorie aufklappen und zum Platz fliegen, die Tafel öffnen oder das Werkzeug wählen. */
  const hinweisZeigen = (() => {
    if (!hinweis) return undefined;
    const sprung = hinweisSprung(hinweis);
    if (sprung === 'inseln') return () => setTafel({ art: 'inseln', empfohlen: true });
    if (sprung === 'schiffe') return () => setTafel({ art: 'schiffe' });
    const ziel = hinweisZiel(hinweis, sicht);
    if (!ziel) return undefined;
    if (ziel.reiter === 'strasse') return () => waehleWerkzeug({ art: 'strasse' });
    const reiter = ziel.reiter;
    return () => {
      setOeffnen((o) => ({ reiter, nr: (o?.nr ?? 0) + 1 }));
      if (hinweisPlatz) buehne.current?.fliegeZu(hinweisPlatz.feld[0] + 0.5, hinweisPlatz.feld[1] + 0.5);
    };
  })();

  /** Ein Sprung aus einer Ursache (Engpass, fehlender Baustoff): bauen, Straße oder Händler. */
  const springe = useCallback(
    (s: Sprung) => {
      if (s.art === 'bauen') {
        if (sichtRef.current.eigen.freigeschaltet.includes(s.gebaeude)) waehleWerkzeug({ art: 'bauen', gebaeude: s.gebaeude });
        return;
      }
      if (s.art === 'strasse') {
        setTafel(null);
        waehleWerkzeug({ art: 'strasse' });
        return;
      }
      setGeist(null);
      setWerkzeug({ art: 'ansehen' });
      setTafel({ art: 'haendler', ware: s.ware });
    },
    [waehleWerkzeug],
  );

  // ---------------------------------------------------------------------------
  // Darstellung
  // ---------------------------------------------------------------------------

  const startBlick = useMemo(() => {
    const kontor = sicht.gebaeude.find((g) => g.besitzer === ICH && g.art === 'kontor');
    const x = kontor ? kontor.x + 1.5 : (sicht.inseln[sicht.eigen.heimat]?.mitteX ?? BREITE / 2);
    const z = kontor ? kontor.y + 1.5 : (sicht.inseln[sicht.eigen.heimat]?.mitteY ?? HOEHE / 2);
    return { x, z, dreh: 0.55, abstand: 34 };
    // Nur beim Öffnen; danach führt der Spieler die Kamera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lager = sicht.inseln[aktiveInsel]?.besitzer === ICH ? sicht.inseln[aktiveInsel].lager : (sicht.inseln[sicht.eigen.heimat]?.lager ?? null);
  const gewaehlt = tafel?.art === 'gebaeude' ? sicht.gebaeude.find((g) => g.id === tafel.id) : undefined;
  const auswahl = gewaehlt
    ? { gebaeude: gewaehlt.id }
    : abrissZiel !== null
      ? { gebaeude: abrissZiel }
      : werkzeug.art === 'aufforsten'
        ? { gebaeude: werkzeug.foerster }
        : null;
  const abrissGebaeude = abrissZiel !== null ? sicht.gebaeude.find((g) => g.id === abrissZiel) : undefined;
  const zieleErreicht = sicht.ziele.filter((z) => z.erreicht !== null).length;

  // Wechselt das Werkzeug mitten im Zug (zweiter Finger, Knopf), bleibt keine Vorschau liegen.
  useEffect(() => {
    zug.current = null;
    entwurf.current = null;
    setEntwurfDa(false);
    setZugFelder(null);
  }, [werkzeug.art]);

  const zugPruefung = useMemo(() => {
    if (!zugFelder) return null;
    if (werkzeug.art === 'aufforsten') {
      const p = pruefeAufforsten(stand, ICH, zugFelder);
      return { felder: p.neu, preis: p.preis, gesperrt: 0, grund: p.grund };
    }
    const p = pruefeStrasse(stand, ICH, zugFelder);
    return { felder: p.neu, preis: p.preis, gesperrt: p.gesperrt.length, grund: p.grund };
    // An der ganzen Sicht, wie `pruefung`: Der Preis kann mitten im Zug unbezahlbar werden, und ein Befehl
    // im selben Takt (Abriss, Bau) kann Felder sperren oder freigeben, ohne dass sich die Kasse rührt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zugFelder, werkzeug.art, stand, sicht]);
  const strassenVorschau: StrassenVorschau | null = zugPruefung && zugPruefung.felder.length ? { felder: zugPruefung.felder, erlaubt: zugPruefung.grund === null } : null;

  // Reichweite: beim Bauen um den Geist, beim Antippen um das gewählte Gebäude (Förster, Dienste, Holzfäller, Wachturm).
  const reichweite: Reichweite | null = (() => {
    const kreis = (art: GebaeudeId, x: number, y: number, n: number): Reichweite | null => {
      const r = reichweiteVon(art);
      return r ? { x: x + n / 2, y: y + n / 2, radius: r, farbe: art === 'wachturm' ? FARBE_WACHTURM : FARBE_REICHWEITE } : null;
    };
    if (werkzeug.art === 'bauen' && geist) return kreis(geist.art, geist.x, geist.y, GEBAEUDE[geist.art].groesse);
    if (gewaehlt) return kreis(gewaehlt.art, gewaehlt.x, gewaehlt.y, gewaehlt.groesse);
    if (werkzeug.art === 'aufforsten') {
      const f = sicht.gebaeude.find((g) => g.id === werkzeug.foerster);
      if (f) return kreis(f.art, f.x, f.y, f.groesse);
    }
    return null;
  })();

  // Einflussgebiet beim Bauen und Straßenziehen: Nur dort darf etwas hin. Neu gerechnet nur, wenn sich Gebäude ändern.
  const zeigeEinfluss = werkzeug.art === 'bauen' || werkzeug.art === 'strasse';
  const einflussFelder = useMemo(() => {
    if (!zeigeEinfluss || !sicht.einfluss) return null;
    const felder: number[] = [];
    const e = sicht.einfluss;
    for (let i = 0; i < e.length; i++) if (e[i] > 0) felder.push(i);
    return felder;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zeigeEinfluss, sicht.gebaeudeVersion]);
  // Beim Angriff leuchten die fremden Kontore: Nur sie sind ein Ziel.
  const zielFelder = useMemo(() => {
    if (werkzeug.art !== 'schiffsziel' || werkzeug.modus !== 'angriff') return null;
    const felder: number[] = [];
    for (const g of sicht.gebaeude) {
      if (g.art !== 'kontor' || g.besitzer === ICH || g.besitzer < 0) continue;
      for (let dy = 0; dy < g.groesse; dy++) for (let dx = 0; dx < g.groesse; dx++) felder.push((g.y + dy) * sicht.karte.breite + g.x + dx);
    }
    return felder;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [werkzeug, sicht.gebaeudeVersion]);
  // Sonst: Eigene Betriebe, die stillstehen müssen (kein Weg zum Lager, Holzfäller ohne Wald), stehen
  // rot da. Beim Anspielen standen Obstgarten, Sägewerk und ein kahler Holzfäller minutenlang still,
  // und nur wer sie antippte, erfuhr es.
  const ohneWegFelder = useMemo(() => {
    if (werkzeug.art !== 'ansehen') return null;
    const felder: number[] = [];
    for (const g of sicht.gebaeude) {
      if (g.besitzer !== ICH || g.haus || g.art === 'kontor' || g.art === 'lagerhaus') continue;
      // Ohne Weg, oder ein Holzfäller ohne einen Baum im Umkreis: Beides steht still.
      if (g.angeschlossen && !(GEBAEUDE[g.art].lage.wald && g.wald === 0)) continue;
      for (let dy = 0; dy < g.groesse; dy++) for (let dx = 0; dx < g.groesse; dx++) felder.push((g.y + dy) * sicht.karte.breite + g.x + dx);
    }
    return felder.length ? felder : null;
    // An der Gebäude- und Kartenversion: Eine neue Straße schließt an, ohne dass ein Gebäude dazukommt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [werkzeug.art, sicht.gebaeudeVersion, sicht.kartenVersion]);
  const vorschlagFelder = useMemo(() => {
    if (!hinweisPlatz) return null;
    const g = geistAuf(hinweisPlatz.art, hinweisPlatz.feld[0], hinweisPlatz.feld[1], 0);
    const n = GEBAEUDE[g.art].groesse;
    const felder: number[] = [];
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) felder.push((g.y + dy) * sicht.karte.breite + g.x + dx);
    return felder;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hinweisPlatz]);
  const feldmarkierung: Feldmarkierung | null = zielFelder
    ? { felder: zielFelder, farbe: FARBE_ZIEL }
    : einflussFelder
      ? { felder: einflussFelder, farbe: FARBE_EINFLUSS }
      : ohneWegFelder
        ? { felder: ohneWegFelder, farbe: FARBE_ZIEL }
        : vorschlagFelder
          ? { felder: vorschlagFelder, farbe: FARBE_VORSCHLAG }
          : null;
  const zielSchiff = werkzeug.art === 'schiffsziel' ? sicht.schiffe.find((x) => x.id === werkzeug.schiff) : undefined;

  // Fehlt es am Geld oder an Baustoffen, sagt der Hinweis wie viel — „es fehlen Baustoffe“ allein ließ raten, welche.
  // Gerechnet mit dem Lager, aus dem der Kern am Bauplatz des Geistes bezahlen würde — nicht mit dem der
  // Insel unter der Kamera (die Bauleiste darf das, der Hinweis zum Geist nicht). Seit dem 29.11.2026 als
  // Zeilen „Bretter 0/5“ mit dem Weg dorthin: Sägewerk bauen oder beim Händler kaufen.
  const fehlt = (() => {
    if (werkzeug.art !== 'bauen' || !geist || !pruefung || pruefung.ok || (pruefung.grund !== 'baustoffe' && pruefung.grund !== 'taler')) return null;
    const zahlInsel = zahlInselFuer(stand, ICH, geist.art, geist.x, geist.y);
    const kosten = GEBAEUDE[geist.art].kosten;
    const lagerHier = sicht.inseln[zahlInsel]?.lager;
    const f = fehlmengen(kosten, sicht.eigen.taler, lagerHier);
    const stoffe = BAUSTOFFE.filter((b) => f.baustoffe.some(([x]) => x === b)).map((b) => ({ ware: b, hat: Math.floor(lagerHier?.[b] ?? 0), soll: kosten[b] ?? 0 }));
    const talerFehlt = pruefung.grund === 'taler' && f.taler > 0 ? { hat: Math.floor(sicht.eigen.taler), soll: kosten.taler } : null;
    return stoffe.length || talerFehlt ? { stoffe, taler: talerFehlt } : null;
  })();
  const zugArt = werkzeug.art === 'strasse' || werkzeug.art === 'aufforsten';
  // Der Text über den Knöpfen. Am Finger ist er die Geste beim ersten Einsatz und entfällt, sobald sie
  // einmal geklappt hat; an Maus und Tastatur nennt er die Tasten.
  const bauhinweis: { text: string; ton?: 'schlecht' } | null =
    werkzeug.art === 'bauen'
      ? pruefung && !pruefung.ok
        ? fehlt
          ? null
          : { text: grundText(pruefung.grund), ton: 'schlecht' }
        : tastatur
          ? { text: t('brosiedler.bau.hinweisGeistMaus') }
          : !gesehen(GESTE_BAUEN)
            ? { text: t('brosiedler.bau.hinweisGeist') }
            : null
      : zugArt && zugPruefung && !entwurfDa
        ? zugPruefung.felder.length === 0
          ? { text: werkzeug.art === 'strasse' ? t('brosiedler.bau.zugNichts') : t('brosiedler.bau.zugKeinBaum'), ton: 'schlecht' }
          : {
              text: `${tf(werkzeug.art === 'strasse' ? 'brosiedler.bau.zugStrasse' : 'brosiedler.bau.zugBaeume', { n: zugPruefung.felder.length, taler: zugPruefung.preis })}${zugPruefung.grund === 'taler' ? ` · ${grundText('taler')}` : zugPruefung.gesperrt > 0 ? ` · ${tf('brosiedler.bau.zugGesperrt', { n: zugPruefung.gesperrt })}` : ''}`,
              ton: zugPruefung.grund === 'taler' ? 'schlecht' : undefined,
            }
        : zugArt && entwurfDa && zugPruefung
          ? zugPruefung.grund === 'taler'
            ? { text: grundText('taler'), ton: 'schlecht' }
            : zugPruefung.gesperrt > 0
              ? { text: tf('brosiedler.bau.zugGesperrt', { n: zugPruefung.gesperrt }), ton: 'schlecht' }
              : null
          : werkzeug.art === 'strasse'
            ? {
                text: tastatur
                  ? `${t('brosiedler.bau.hinweisStrasseMaus')} · ${tf('brosiedler.bau.strasseKosten', { n: STRASSENKOSTEN })}`
                  : !gesehen(GESTE_STRASSE)
                    ? `${t('brosiedler.bau.hinweisStrasse')} · ${tf('brosiedler.bau.strasseKosten', { n: STRASSENKOSTEN })}`
                    : tf('brosiedler.bau.strasseKosten', { n: STRASSENKOSTEN }),
              }
            : werkzeug.art === 'abriss'
              ? { text: t('brosiedler.bau.hinweisAbriss') }
              : werkzeug.art === 'aufforsten'
                ? { text: `${t('brosiedler.bau.hinweisAufforsten')} · ${tf('brosiedler.bau.baumKosten', { n: BAUMKOSTEN })}` }
                : werkzeug.art === 'schiffsziel'
                  ? { text: tf(werkzeug.modus === 'fahren' ? 'brosiedler.schiffsziel.fahren' : 'brosiedler.schiffsziel.angriff', { schiff: zielSchiff?.name ?? '' }) }
                  : null;
  // Der Gestenhinweis zur Karte: nur am Finger, nur bis die Kamera sich einmal bewegt hat, nie über einer Tafel.
  const kartenGeste = !tastatur && !gesehen(GESTE_KARTE) && !tafel && werkzeug.art === 'ansehen';

  return (
    <div className={stil.wurzel}>
      <div className={stil.buehnenflaeche}>
        <Buehnenschutz>
        <Brosiedlerbuehne
          ref={buehne}
          welt={adapter.welt}
          tageszeit={tageszeit(sicht.takt)}
          wetter={wetter(sicht.takt, stand.saat)}
          qualitaet={einstellungen.qualitaet}
          auswahl={auswahl}
          vorschau={vorschau}
          strassenVorschau={strassenVorschau}
          reichweite={reichweite}
          feldmarkierung={feldmarkierung}
          ziehModus={werkzeug.art === 'strasse' || werkzeug.art === 'aufforsten'}
          startBlick={startBlick}
          onTippen={tippen}
          onZeiger={zeiger}
          onZiehen={ziehen}
          onZiehAbbruch={zugAbbrechen}
        />
        </Buehnenschutz>
      </div>

      <div className={stil.ebene}>
        <header className={stil.oben}>
          <Kopfleiste key={talerFehlen} eigen={sicht.eigen} talerFehlen={talerFehlen > 0} onEngpass={() => setTafel({ art: 'engpass' })} />
          <div className={stil.rundknoepfe}>
            <button type="button" className={stil.rundknopf} onClick={() => setTafel({ art: 'pause' })} aria-label={t('brosiedler.knopf.menue')}>
              <AktionSymbol name="menue" groesse={26} />
            </button>
          </div>
        </header>

        {/* „Angehalten“ steht klein in der Tempoleiste selbst — vorher lag es groß über der Karte und
            verdeckte die Trasse, die man im Stillstand gerade prüfen wollte (Prüfer, Mangel 2). */}
        <div className={stil.tempo} role="group" aria-label={t('brosiedler.tempo.titel')} data-angehalten={tempo === 0 || undefined}>
          {([0, 1, 2, 3] as Tempo[]).map((tp) => (
            <button key={tp} type="button" data-aktiv={tempo === tp || undefined} onClick={() => setTempoZustand(tp)} aria-label={tp === 0 ? t('brosiedler.tempo.pause') : tf('brosiedler.tempo.mal', { n: tp })}>
              {tp === 0 ? <AktionSymbol name="pause" groesse={20} /> : tf('brosiedler.tempo.mal', { n: tp })}
            </button>
          ))}
          {tempo === 0 && <span className={stil.angehalten}>{t('brosiedler.tempo.angehalten')}</span>}
        </div>

        {/* Drei Ziele statt fünf: Inseln, Schiffe und Händler stehen gebündelt unter „Seefahrt“.
            Beschriftet nur beim ersten Start (bis zum ersten Tipp oder 15 s) und per Langdruck. */}
        <div className={stil.seitenknoepfe} data-namen={seitenNamen || undefined}>
          <Seitenknopf
            name="ziele"
            titel={t('brosiedler.knopf.ziele')}
            punkt={zieleErreicht > zieleGesehen}
            onClick={() => {
              merkeSeitenNamen();
              setZieleGesehen(zieleErreicht);
              setTafel({ art: 'ziele' });
            }}
          />
          <Seitenknopf
            name="lager"
            titel={t('brosiedler.knopf.lager')}
            onClick={() => {
              merkeSeitenNamen();
              setTafel({ art: 'lager' });
            }}
          />
          <Seitenknopf
            name="seefahrt"
            titel={t('brosiedler.knopf.seefahrt')}
            onClick={() => {
              merkeSeitenNamen();
              setTafel({ art: 'seefahrt' });
            }}
          />
        </div>

        <Meldungen meldungen={meldungen} weg={meldungWeg} />

        {kartenGeste && (
          <div className={stil.geste} aria-hidden="true">
            <span className={stil.gesteFinger} />
            {t('brosiedler.geste.karte')}
          </div>
        )}

        {hinweis && (
          <Hinweis
            id={hinweis}
            onZeigen={hinweisZeigen}
            onGesehen={() => onEinstellungen({ ...einstellungen, hinweiseGesehen: [...einstellungen.hinweiseGesehen, hinweis] })}
            onAlleAus={() => onEinstellungen({ ...einstellungen, hinweiseAus: true })}
          />
        )}

        <footer className={stil.unten}>
          {werkzeug.art !== 'ansehen' && (
            <div className={stil.baumodus}>
              {fehlt && (
                <div className={stil.fehltKarte} role="status">
                  <small>{t('brosiedler.bau.fehltTitel')}</small>
                  {fehlt.taler && (
                    <div className={stil.fehltZeile}>
                      <Muenze groesse={22} />
                      <b>
                        {t('brosiedler.kopf.taler')} {taler(fehlt.taler.hat)}/{taler(fehlt.taler.soll)}
                      </b>
                    </div>
                  )}
                  {fehlt.stoffe.map((f) => (
                    <div key={f.ware} className={stil.fehltZeile}>
                      <WarenSymbol ware={f.ware} groesse={24} nackt />
                      <b>
                        {wareName(f.ware)} {f.hat}/{f.soll}
                      </b>
                      {/* Der Weg dorthin: der Betrieb, der es herstellt (wenn frei), oder der Händler. */}
                      <Sprungknoepfe spruenge={behebe({ art: 'ware', id: f.ware, grund: 'nicht_hergestellt' }, sicht)} onSprung={springe} />
                    </div>
                  ))}
                </div>
              )}
              {bauhinweis && (
                <div className={stil.bauhinweis} data-ton={bauhinweis.ton}>
                  {bauhinweis.text}
                </div>
              )}
              {werkzeug.art === 'bauen' && geist && (
                <div className={stil.geistknoepfe}>
                  <button type="button" onClick={abbrechen}>
                    <AktionSymbol name="abbrechen" groesse={24} />
                    <small>{t('brosiedler.bau.abbrechen')}</small>
                  </button>
                  <button type="button" data-art="ja" disabled={!pruefung?.ok} onClick={() => setze(geist)}>
                    <AktionSymbol name="bauen" groesse={30} />
                    <small>{t('brosiedler.bau.setzen')}</small>
                  </button>
                  <button type="button" onClick={drehe}>
                    <AktionSymbol name="drehen" groesse={24} />
                    <small>{t('brosiedler.bau.drehen')}</small>
                  </button>
                </div>
              )}
              {werkzeug.art === 'abriss' && abrissGebaeude && (
                <div className={stil.geistknoepfe}>
                  <button type="button" onClick={() => setAbrissZiel(null)}>
                    <AktionSymbol name="abbrechen" groesse={24} />
                    <small>{t('brosiedler.bau.abbrechen')}</small>
                  </button>
                  <button
                    type="button"
                    data-art="gefahr"
                    onClick={() => {
                      if (fuehreAus({ art: 'abreissen', id: abrissGebaeude.id }).ok) setAbrissZiel(null);
                    }}
                    aria-label={`${t('brosiedler.tafel.abreissen')}: ${gebaeudeName(abrissGebaeude.art)}`}
                  >
                    <AktionSymbol name="abriss" groesse={30} />
                    <small>{t('brosiedler.tafel.abreissen')}</small>
                  </button>
                </div>
              )}
              {zugArt && entwurfDa && zugPruefung && (
                <div className={stil.entwurfKnoepfe}>
                  <button type="button" className={stil.zweitknopf} onClick={verwerfen}>
                    {t('brosiedler.bau.verwerfen')}
                  </button>
                  <button type="button" className={stil.hauptknopf} disabled={zugPruefung.felder.length === 0 || zugPruefung.grund !== null} onClick={bestaetigen}>
                    <AktionSymbol name={werkzeug.art === 'strasse' ? 'strasse' : 'bauen'} groesse={24} />
                    {tf(werkzeug.art === 'strasse' ? 'brosiedler.bau.strasseBauen' : 'brosiedler.bau.baeumeSetzen', { n: zugPruefung.felder.length, taler: zugPruefung.preis })}
                  </button>
                </div>
              )}
              {(werkzeug.art === 'strasse' || werkzeug.art === 'abriss' || werkzeug.art === 'aufforsten') && !entwurfDa && (
                <button type="button" className={stil.zweitknopf} onClick={abbrechen}>
                  ✓ {t('brosiedler.bau.fertig')}
                </button>
              )}
              {werkzeug.art === 'schiffsziel' && (
                <button type="button" className={stil.zweitknopf} onClick={abbrechen}>
                  <AktionSymbol name="abbrechen" groesse={20} /> {t('brosiedler.bau.abbrechen')}
                </button>
              )}
            </div>
          )}
          <Bauleiste sicht={sicht} lager={lager} werkzeug={werkzeug} onWerkzeug={waehleWerkzeug} onOffen={setLeisteOffen} hervor={hervor} oeffnen={oeffnen} />
        </footer>
      </div>

      {tafel?.art === 'gebaeude' && gewaehlt && (
        <GebaeudeTafel
          key={gewaehlt.id}
          g={gewaehlt}
          sicht={sicht}
          onBefehl={fuehreAus}
          onAufforsten={() => {
            setTafel(null);
            waehleWerkzeug({ art: 'aufforsten', foerster: gewaehlt.id });
          }}
          onSprung={springe}
          onSchliessen={() => setTafel(null)}
        />
      )}
      {tafel?.art === 'lager' && <LagerTafel sicht={sicht} inselStart={aktiveInsel} ware={tafel.ware} onSchliessen={() => setTafel(null)} />}
      {tafel?.art === 'schiffe' && (
        <SchiffeTafel
          sicht={sicht}
          onBefehl={fuehreAus}
          onZeige={(x, y) => {
            buehne.current?.fliegeZu(x + 0.5, y + 0.5, 30);
            setTafel(null);
          }}
          onZiel={(schiff, modus) => {
            setTafel(null);
            setGeist(null);
            setWerkzeug({ art: 'schiffsziel', schiff: schiff.id, modus });
            // Fahren: über das Schiff, weit heraus, damit Wasser ringsum im Bild ist. Angreifen: gleich zum
            // nächsten fremden Kontor — die liegen auf anderen Inseln, und am Handy sucht man sie sonst lange.
            const ziele = modus === 'angriff' ? sicht.gebaeude.filter((g) => g.art === 'kontor' && g.besitzer !== ICH && g.besitzer >= 0) : [];
            const naechstes = ziele.sort((a, b) => Math.hypot(a.x - schiff.x, a.y - schiff.y) - Math.hypot(b.x - schiff.x, b.y - schiff.y))[0];
            if (naechstes) buehne.current?.fliegeZu(naechstes.x + naechstes.groesse / 2, naechstes.y + naechstes.groesse / 2, 50);
            else buehne.current?.fliegeZu(schiff.x + 0.5, schiff.y + 0.5, 60);
          }}
          onSchliessen={() => setTafel(null)}
        />
      )}
      {tafel?.art === 'inseln' && (
        <InselListe
          sicht={sicht}
          empfohlen={tafel.empfohlen ? empfohleneInsel(sicht) : null}
          onZeige={(i) => {
            setTafel(null);
            // Eigene (und fremde) Inseln: zum Kontor, dort ist die Stadt — die Inselmitte war beim Anspielen
            // oft Wald, und der nächste Bau fand von dort keinen Platz im Einflussgebiet. Freie: Überblick,
            // und gleich die Tafel der Insel mit „Kontor bauen“ — der nächste Schritt der Aufgabe.
            const kontor = sicht.gebaeude.find((g) => g.art === 'kontor' && g.insel === i.id);
            if (kontor) buehne.current?.fliegeZu(kontor.x + kontor.groesse / 2, kontor.y + kontor.groesse / 2, 36);
            else {
              buehne.current?.fliegeZu(i.mitteX + 0.5, i.mitteY + 0.5, 70);
              if (i.besitzer < 0) setTafel({ art: 'insel', id: i.id, feld: [Math.floor(i.mitteX), Math.floor(i.mitteY)] });
            }
          }}
          onSchliessen={() => setTafel(null)}
        />
      )}
      {tafel?.art === 'insel' && sicht.inseln[tafel.id] && (
        <InselTafel
          insel={sicht.inseln[tafel.id]}
          sicht={sicht}
          onKontor={() => waehleWerkzeug({ art: 'bauen', gebaeude: 'kontor' }, { insel: tafel.id, feld: tafel.feld })}
          onSchliessen={() => setTafel(null)}
        />
      )}
      {tafel?.art === 'haendler' && <HaendlerTafel sicht={sicht} inselStart={aktiveInsel} startWare={tafel.ware} onBefehl={fuehreAus} onMeldung={(text) => melde(text, 'gut', { aktion: 'haendler' })} onSchliessen={() => setTafel(null)} />}
      {tafel?.art === 'ziele' && <ZieleTafel sicht={sicht} onSchliessen={() => setTafel(null)} />}
      {tafel?.art === 'engpass' && <EngpassTafel sicht={sicht} onSprung={springe} onLager={(ware) => setTafel({ art: 'lager', ware })} onSchliessen={() => setTafel(null)} />}
      {tafel?.art === 'seefahrt' && (
        <SeefahrtTafel
          sicht={sicht}
          onInseln={() => setTafel({ art: 'inseln' })}
          onSchiffe={() => setTafel({ art: 'schiffe' })}
          onHaendler={() => setTafel({ art: 'haendler' })}
          onSchliessen={() => setTafel(null)}
        />
      )}
      {tafel?.art === 'einstellungen' && <EinstellungenBlatt einstellungen={einstellungen} onAendern={onEinstellungen} onSchliessen={() => setTafel({ art: 'pause' })} />}
      {tafel?.art === 'weg' && <WegBlatt weg={tafel.weg} abwesend={tafel.abwesend} sicht={sicht} onWeiter={() => setTafel(null)} />}
      {tafel?.art === 'pause' && (
        <Pausenmenue
          speicherFehler={speicherFehler}
          onWeiter={() => setTafel(null)}
          onSpeichern={() => {
            if (sichern()) melde(t('brosiedler.speichern.ok'), 'gut', { aktion: 'lager' });
          }}
          onEinstellungen={() => setTafel({ art: 'einstellungen' })}
          onVerlassen={() => {
            // Nur nach geglückter Sicherung ins Menü — sonst schlösse das Spiel mitsamt der Fehlermeldung,
            // und die Siedlung stünde beim nächsten Mal auf einem alten Stand. Stand der Fehler schon da,
            // heißt der Knopf „Ohne Speichern“: Dann geht es auf ausdrücklichen Wunsch trotzdem.
            const schonGewarnt = speicherFehler;
            if (sichern() || schonGewarnt) onVerlassen();
          }}
        />
      )}
    </div>
  );
}

function Pausenmenue({
  speicherFehler,
  onWeiter,
  onSpeichern,
  onEinstellungen,
  onVerlassen,
}: {
  speicherFehler: boolean;
  onWeiter: () => void;
  onSpeichern: () => void;
  onEinstellungen: () => void;
  onVerlassen: () => void;
}): React.JSX.Element {
  return (
    <Blatt titel={t('brosiedler.pause.titel')} bild={<AktionSymbol name="menue" groesse={44} />} onSchliessen={onWeiter}>
      {/* Im Blatt selbst: Die Meldungsleiste liegt unter dem Blatt und wäre hier nicht sicher zu sehen. */}
      {speicherFehler && <p className={stil.warnung}>{t('brosiedler.speichern.fehler')}</p>}
      <div className={stil.liste}>
        <button type="button" className={stil.hauptknopf} onClick={onWeiter}>
          <AktionSymbol name="tempo" groesse={22} /> {t('brosiedler.pause.weiter')}
        </button>
        <button type="button" className={stil.zweitknopf} onClick={onSpeichern}>
          <AktionSymbol name="lager" groesse={22} /> {t('brosiedler.pause.speichern')}
        </button>
        <button type="button" className={stil.zweitknopf} onClick={onEinstellungen}>
          <AktionSymbol name="menue" groesse={22} /> {t('brosiedler.menue.einstellungen')}
        </button>
        <button type="button" className={stil.zweitknopf} onClick={onVerlassen}>
          <AktionSymbol name="wohnen" groesse={22} /> {speicherFehler ? t('brosiedler.pause.ohneSpeichern') : t('brosiedler.pause.verlassen')}
        </button>
      </div>
    </Blatt>
  );
}

/**
 * Ein runder Knopf der rechten Spalte (seit 29.11.2026 44 px und ohne
 * Dauerbeschriftung): Die drei Namen standen vorher immer unter den 46-px-
 * Knöpfen und nahmen im Hochformat einen Streifen Karte (Prüfer, Mangel 3).
 * Jetzt erscheint der Name links neben dem Knopf — beim ersten Start für
 * alle (`data-namen` an der Spalte), sonst nur, solange man den Knopf lange
 * drückt. Ein Langdruck löst den Knopf nicht aus: Wer nachsehen will, was
 * er tut, soll nicht gleich die Tafel öffnen. Am PC nennt `title` den Namen.
 */
const LANGDRUCK_MS = 420;

function Seitenknopf({ name, titel, punkt, onClick }: { name: Aktion; titel: string; punkt?: boolean; onClick: () => void }): React.JSX.Element {
  const [halten, setHalten] = useState(false);
  const uhr = useRef(0);
  const lang = useRef(false);
  useEffect(() => () => window.clearTimeout(uhr.current), []);
  const los = () => {
    window.clearTimeout(uhr.current);
    // Den Namen noch kurz stehen lassen, damit man ihn nach dem Loslassen lesen kann. Auch am
    // `halten` selbst: Ein spätes pointerleave (nach dem Klick) räumte sonst die Uhr ab, und der
    // Name blieb stehen.
    if (lang.current || halten) uhr.current = window.setTimeout(() => setHalten(false), 1200);
  };
  return (
    <button
      type="button"
      className={stil.rundknopf}
      aria-label={titel}
      title={titel}
      data-punkt={punkt ? '' : undefined}
      data-halten={halten || undefined}
      onPointerDown={() => {
        lang.current = false;
        window.clearTimeout(uhr.current);
        uhr.current = window.setTimeout(() => {
          lang.current = true;
          setHalten(true);
        }, LANGDRUCK_MS);
      }}
      onPointerUp={los}
      onPointerLeave={los}
      onPointerCancel={los}
      // Das Kontextmenü des Browsers (lange gedrückt am Handy) gehört hier nicht hin.
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (lang.current) {
          lang.current = false;
          return;
        }
        onClick();
      }}
    >
      <AktionSymbol name={name} groesse={27} />
      <small>{titel}</small>
    </button>
  );
}
