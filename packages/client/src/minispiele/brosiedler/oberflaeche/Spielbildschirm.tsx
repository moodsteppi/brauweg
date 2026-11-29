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
 * SPEICHERN alle 30 s, beim Verstecken der Seite und beim Verlassen.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { Brosiedlerbuehne, type BuehnenHandle, type Tippen } from '../buehne/Buehne';
import type { Bauvorschau } from '../buehne/welt';
import { Weltadapter } from '../adapter';
import {
  BREITE,
  GEBAEUDE,
  WERTE,
  HOEHE,
  STUFEN,
  befehl as kernBefehl,
  nachrechnen,
  pruefeBauen,
  sichtFuer,
  speichern,
  strassenweg,
  takt as kernTakt,
  type Befehl,
  type Ergebnis,
  type GebaeudeId,
  type Nachrechnung,
  type Sicht,
  type Spielstand,
  type Ware,
} from '../kern';
import { gebaeudeNahe } from './auswahl';
import { Bauleiste, STRASSENKOSTEN, type Werkzeug } from './Bauleiste';
import { Buehnenschutz } from './Buehnenschutz';
import { GebaeudeTafel } from './GebaeudeTafel';
import { HaendlerTafel } from './HaendlerTafel';
import { Hinweis } from './Hinweis';
import { aktuellerHinweis, erledigteHinweise } from './hinweise';
import { Kopfleiste } from './Kopfleiste';
import { LagerTafel } from './LagerTafel';
import { Meldungen, useMeldungen } from './Meldungen';
import { SchiffeTafel } from './SchiffeTafel';
import { EinstellungenBlatt, WegBlatt } from './Startmenue';
import { speichere, type Einstellungen } from './speicher';
import { tageszeit, wetter } from './stimmung';
import { Taktgeber, type Tempo } from './taktgeber';
import { ereignisText, ereignisTon, gebaeudeName, grundText } from './texte';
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
/** Straßen beim Ziehen höchstens so oft übernehmen: Jede Übernahme baut die Geländekacheln der Bühne neu. */
const STRASSE_TAKT_MS = 280;
/** Taler je gepflanztem Baum — aus dem Katalog, damit der Hinweis dieselbe Zahl nennt, die der Kern abbucht. */
const BAUMKOSTEN = WERTE.wald.pflanzKosten;

type Tafel =
  | { art: 'gebaeude'; id: number }
  | { art: 'lager'; ware?: Ware }
  | { art: 'schiffe' }
  | { art: 'haendler' }
  | { art: 'ziele' }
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

function geistAuf(art: GebaeudeId, fx: number, fy: number, drehung: number): Geist {
  const n = GEBAEUDE[art].groesse;
  // Das getippte Feld liegt in der Mitte der Grundfläche, nicht an ihrer Ecke.
  return { art, x: fx - Math.floor((n - 1) / 2), y: fy - Math.floor((n - 1) / 2), drehung };
}

function imGeist(g: Geist, x: number, y: number): boolean {
  const n = GEBAEUDE[g.art].groesse;
  return x >= g.x && x < g.x + n && y >= g.y && y < g.y + n;
}

export function Spielbildschirm({ start, einstellungen, onEinstellungen, onVerlassen }: Props): React.JSX.Element {
  const stand = useRef(start.stand).current;
  const adapter = useMemo(() => new Weltadapter(BREITE, HOEHE), []);
  const [sicht, setSicht] = useState<Sicht>(() => {
    const s = sichtFuer(stand, ICH);
    adapter.aktualisiere(s);
    return s;
  });
  const sichtRef = useRef(sicht);
  sichtRef.current = sicht;
  const buehne = useRef<BuehnenHandle>(null);
  const taktgeber = useRef(new Taktgeber());
  const [tempo, setTempoZustand] = useState<Tempo>(1);
  const [werkzeug, setWerkzeug] = useState<Werkzeug>({ art: 'ansehen' });
  const [geist, setGeist] = useState<Geist | null>(null);
  const [tafel, setTafel] = useState<Tafel | null>(start.weg && start.weg.abwesend >= ZUSAMMENFASSUNG_AB ? { art: 'weg', ...start.weg } : null);
  const [abrissZiel, setAbrissZiel] = useState<number | null>(null);
  const [talerFehlen, setTalerFehlen] = useState(0);
  const [aktiveInsel, setAktiveInsel] = useState(sicht.eigen.heimat);
  const { meldungen, melde, weg: meldungWeg } = useMeldungen();
  const gesehenBis = useRef(sicht.ereignisse.reduce((m, e) => Math.max(m, e.nr), 0));
  const fingerModus = useRef(true);
  // Dasselbe als Zustand, nur für den Hinweistext: Maus klickt, Finger schiebt die Karte.
  const [mausModus, setMausModus] = useState(false);
  const [leisteOffen, setLeisteOffen] = useState(false);
  // Der rote Punkt am Zielknopf: neue Meilensteine seit dem letzten Blick in die Tafel.
  const [zieleGesehen, setZieleGesehen] = useState(() => sicht.ziele.filter((z) => z.erreicht !== null).length);

  // ---------------------------------------------------------------------------
  // Sicht auffrischen, Ereignisse melden
  // ---------------------------------------------------------------------------

  const auffrischen = useCallback(() => {
    const s = sichtFuer(stand, ICH);
    adapter.aktualisiere(s);
    setSicht(s);
    for (const e of s.ereignisse) {
      if (e.nr <= gesehenBis.current) continue;
      gesehenBis.current = e.nr;
      const ton = ereignisTon(e);
      const zeichen = e.art === 'piraten_gesichtet' || e.art === 'piraten_ueberfall' ? '🏴‍☠️' : e.art === 'ziel_erreicht' ? '🏆' : e.art === 'haus_aufgestiegen' || e.art === 'stufe_erreicht' ? '⬆️' : ton === 'schlecht' ? '⚠️' : undefined;
      melde(ereignisText(e, s), ton, zeichen);
    }
  }, [stand, adapter, melde]);

  const fuehreAus = useCallback(
    (b: Befehl, still = false): Ergebnis => {
      const e = kernBefehl(stand, ICH, b);
      if (e.ok) auffrischen();
      else if (!still) {
        melde(grundText(e.grund), 'schlecht');
        if (e.grund === 'taler') setTalerFehlen((n) => n + 1);
      }
      return e;
    },
    [stand, auffrischen, melde],
  );

  // ---------------------------------------------------------------------------
  // Speichern
  // ---------------------------------------------------------------------------

  const sichern = useCallback((): boolean => {
    const s = sichtRef.current;
    let text: string;
    try {
      text = speichern(stand);
    } catch {
      return false;
    }
    const ok = speichere(start.platz, text, {
      name: s.spieler[ICH]?.name ?? '',
      takt: stand.takt,
      gespeichert: Date.now(),
      bewohner: s.eigen.bewohnerGesamt,
      stufe: STUFEN.indexOf(s.eigen.hoechsteStufe),
      saat: stand.saat,
    });
    if (!ok) melde(t('brosiedler.speichern.fehler'), 'schlecht', '💾');
    return ok;
  }, [stand, start.platz, melde]);

  useEffect(() => {
    const uhr = window.setInterval(sichern, SICHERN_ALLE_MS);
    let versteckt = 0;
    const sichtbarkeit = () => {
      if (document.visibilityState === 'hidden') {
        versteckt = Date.now();
        sichern();
        return;
      }
      if (!versteckt) return;
      // Zurück aus dem Hintergrund: Die Schleife stand, die Zeit nicht. Nachrechnen wie beim Laden.
      const abwesend = (Date.now() - versteckt) / 1000;
      versteckt = 0;
      if (abwesend < NACHRECHNEN_AB) return;
      const weg = nachrechnen(stand, abwesend);
      taktgeber.current.zuruecksetzen();
      auffrischen();
      if (abwesend >= ZUSAMMENFASSUNG_AB) setTafel({ art: 'weg', weg, abwesend });
    };
    window.addEventListener('pagehide', sichern);
    document.addEventListener('visibilitychange', sichtbarkeit);
    return () => {
      window.clearInterval(uhr);
      window.removeEventListener('pagehide', sichern);
      document.removeEventListener('visibilitychange', sichtbarkeit);
      // Beim Verlassen des Bildschirms (Menü, Navigation) ein letztes Mal.
      sichern();
    };
  }, [sichern, stand, auffrischen]);

  // ---------------------------------------------------------------------------
  // Spielschleife
  // ---------------------------------------------------------------------------

  // Während „Während du weg warst“ oder das Pausenmenü offen ist, steht die Zeit.
  const angehalten = tempo === 0 || tafel?.art === 'pause' || tafel?.art === 'weg';
  useEffect(() => {
    taktgeber.current.tempo = angehalten ? 0 : tempo;
  }, [tempo, angehalten]);

  const geistRef = useRef(geist);
  geistRef.current = geist;
  const werkzeugRef = useRef(werkzeug);
  werkzeugRef.current = werkzeug;

  useEffect(() => {
    let lauf = 0;
    let vorher = performance.now();
    let mitteSeit = 0;
    let inselSeit = 0;
    const schritt = (jetzt: number) => {
      const dt = (jetzt - vorher) / 1000;
      vorher = jetzt;
      const n = taktgeber.current.bild(dt);
      if (n > 0) {
        kernTakt(stand, n);
        auffrischen();
      }
      adapter.bewege(taktgeber.current.anteil);

      // Am Handy steht der Geist in der Bildmitte; wer die Karte zieht, schiebt den Bauplatz darunter durch.
      mitteSeit += dt;
      const w = werkzeugRef.current;
      if (w.art === 'bauen' && fingerModus.current && mitteSeit > 0.08) {
        mitteSeit = 0;
        const f = buehne.current?.feldUnter(window.innerWidth / 2, window.innerHeight * 0.46);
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
      }
      lauf = requestAnimationFrame(schritt);
    };
    lauf = requestAnimationFrame(schritt);
    return () => cancelAnimationFrame(lauf);
  }, [stand, adapter, auffrischen]);

  // ---------------------------------------------------------------------------
  // Bauen
  // ---------------------------------------------------------------------------

  const pruefung = useMemo(() => (geist ? pruefeBauen(stand, ICH, geist.art, geist.x, geist.y) : null), [geist, stand, sicht.takt, sicht.eigen.taler]);
  const vorschau: Bauvorschau | null = geist
    ? { art: geist.art, x: geist.x, y: geist.y, groesse: GEBAEUDE[geist.art].groesse, drehung: geist.drehung, erlaubt: !!pruefung?.ok }
    : null;

  const waehleWerkzeug = useCallback(
    (w: Werkzeug) => {
      setWerkzeug(w);
      setAbrissZiel(null);
      if (w.art !== 'bauen') {
        setGeist(null);
        return;
      }
      setTafel(null);
      // Der Geist erscheint sofort in der Bildmitte; die Schleife hält ihn dort.
      const f = buehne.current?.feldUnter(window.innerWidth / 2, window.innerHeight * 0.46);
      setGeist((alt) => (f ? geistAuf(w.gebaeude, f[0], f[1], alt?.drehung ?? 0) : null));
    },
    [],
  );

  const setze = useCallback(
    (g: Geist) => {
      const e = fuehreAus({ art: 'bauen', gebaeude: g.art, x: g.x, y: g.y, drehung: g.drehung });
      if (e.ok) melde(tf('brosiedler.bau.gebaut', { name: gebaeudeName(g.art) }), 'gut', '🔨');
      // Häuser setzt man in Reihen; Betriebe meist einzeln. Nach einem Betrieb also zurück zum Ansehen.
      if (e.ok && GEBAEUDE[g.art].gruppe !== 'wohnen') waehleWerkzeug({ art: 'ansehen' });
    },
    [fuehreAus, melde, waehleWerkzeug],
  );

  const drehe = useCallback(() => setGeist((g) => (g ? { ...g, drehung: (g.drehung + 1) % 4 } : g)), []);

  const abbrechen = useCallback(() => waehleWerkzeug({ art: 'ansehen' }), [waehleWerkzeug]);

  // Tasten am PC: R dreht, Esc bricht ab, Leertaste hält an.
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (k === 'r') drehe();
      else if (k === 'escape') abbrechen();
      else if (k === ' ') {
        e.preventDefault();
        setTempoZustand((tp) => (tp === 0 ? 1 : 0));
      } else if (k === '1' || k === '2' || k === '3') setTempoZustand(Number(k) as Tempo);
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
      setMausModus(tp.maus);
      const w = werkzeugRef.current;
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
      if (w.art === 'strasse') {
        fuehreAus({ art: 'strasse', felder: [[tp.x, tp.y]] });
        return;
      }
      if (w.art === 'aufforsten') {
        fuehreAus({ art: 'aufforsten', felder: [[tp.x, tp.y]] });
        return;
      }
      const gebaeude = gebaeudeNahe(sichtRef.current, tp.x, tp.y, tp.gebaeude);
      if (w.art === 'abriss') {
        if (gebaeude !== null) setAbrissZiel(gebaeude);
        else if (sichtRef.current.karte.strasse[tp.y * sichtRef.current.karte.breite + tp.x]) fuehreAus({ art: 'strasseEntfernen', felder: [[tp.x, tp.y]] });
        return;
      }
      if (gebaeude !== null) setTafel({ art: 'gebaeude', id: gebaeude });
      else setTafel((alt) => (alt?.art === 'gebaeude' ? null : alt));
    },
    [fuehreAus, setze],
  );

  const zeiger = useCallback((feld: [number, number] | null) => {
    const w = werkzeugRef.current;
    fingerModus.current = false;
    setMausModus(true);
    if (w.art !== 'bauen' || !feld) return;
    setGeist((alt) => {
      const neu = geistAuf(w.gebaeude, feld[0], feld[1], alt?.drehung ?? 0);
      return alt && alt.x === neu.x && alt.y === neu.y && alt.art === neu.art ? alt : neu;
    });
  }, []);

  // Straße ziehen und Aufforsten: Felder unter dem Finger sammeln, in kurzen Abständen übernehmen.
  const zug = useRef<{ letztes: [number, number]; offen: [number, number][]; zuletzt: number; fehler: boolean } | null>(null);
  const uebernimmStrasse = useCallback(() => {
    const z = zug.current;
    if (!z || z.offen.length === 0) return;
    const pflanzen = werkzeugRef.current.art === 'aufforsten';
    const e = fuehreAus(pflanzen ? { art: 'aufforsten', felder: z.offen } : { art: 'strasse', felder: z.offen }, true);
    // „Keine Straße“ heißt beim Ziehen meist: Dort liegt schon eine. „Kein Förster“ beim Pflanzen:
    // Der Finger streifte ein Feld außer Reichweite oder einen schon stehenden Baum. Beides ist kein Fehler.
    if (!e.ok && e.grund !== 'keine_strasse' && e.grund !== 'kein_foerster' && !z.fehler) {
      z.fehler = true;
      melde(grundText(e.grund), 'schlecht');
      if (e.grund === 'taler') setTalerFehlen((n) => n + 1);
    }
    z.offen = [];
    z.zuletzt = performance.now();
  }, [fuehreAus, melde]);

  const ziehen = useCallback(
    (phase: 'start' | 'zug' | 'ende', feld: [number, number]) => {
      if (phase === 'start') {
        zug.current = { letztes: feld, offen: [feld], zuletzt: performance.now(), fehler: false };
        return;
      }
      const z = zug.current;
      if (!z) return;
      if (feld[0] !== z.letztes[0] || feld[1] !== z.letztes[1]) {
        z.offen.push(...strassenweg(z.letztes, feld).slice(1));
        z.letztes = feld;
      }
      if (phase === 'ende' || performance.now() - z.zuletzt > STRASSE_TAKT_MS) uebernimmStrasse();
      if (phase === 'ende') zug.current = null;
    },
    [uebernimmStrasse],
  );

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

  const bauhinweis =
    werkzeug.art === 'bauen'
      ? pruefung && !pruefung.ok
        ? { text: grundText(pruefung.grund), ton: 'schlecht' as const }
        : { text: mausModus ? t('brosiedler.bau.hinweisGeistMaus') : t('brosiedler.bau.hinweisGeist'), ton: undefined }
      : werkzeug.art === 'strasse'
        ? { text: `${t('brosiedler.bau.hinweisStrasse')} · ${tf('brosiedler.bau.strasseKosten', { n: STRASSENKOSTEN })}`, ton: undefined }
        : werkzeug.art === 'abriss'
          ? { text: t('brosiedler.bau.hinweisAbriss'), ton: undefined }
          : werkzeug.art === 'aufforsten'
            ? { text: `${t('brosiedler.bau.hinweisAufforsten')} · ${tf('brosiedler.bau.baumKosten', { n: BAUMKOSTEN })}`, ton: undefined }
            : null;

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
          ziehModus={werkzeug.art === 'strasse' || werkzeug.art === 'aufforsten'}
          startBlick={startBlick}
          onTippen={tippen}
          onZeiger={zeiger}
          onZiehen={ziehen}
        />
        </Buehnenschutz>
      </div>

      <div className={stil.ebene}>
        <header className={stil.oben}>
          <Kopfleiste key={talerFehlen} eigen={sicht.eigen} talerFehlen={talerFehlen > 0} onLager={(ware) => setTafel({ art: 'lager', ware })} />
          <div className={stil.rundknoepfe}>
            <button type="button" className={stil.rundknopf} onClick={() => setTafel({ art: 'pause' })} aria-label={t('brosiedler.knopf.menue')}>
              ☰
            </button>
          </div>
        </header>

        <div className={stil.tempo} role="group" aria-label={t('brosiedler.tempo.titel')}>
          {([0, 1, 2, 3] as Tempo[]).map((tp) => (
            <button key={tp} type="button" data-aktiv={tempo === tp || undefined} onClick={() => setTempoZustand(tp)} aria-label={tp === 0 ? t('brosiedler.tempo.pause') : tf('brosiedler.tempo.mal', { n: tp })}>
              {tp === 0 ? '❚❚' : tf('brosiedler.tempo.mal', { n: tp })}
            </button>
          ))}
        </div>

        <div className={stil.seitenknoepfe}>
          <button type="button" className={stil.rundknopf} data-punkt={zieleErreicht > zieleGesehen ? '' : undefined}
            onClick={() => {
              setZieleGesehen(zieleErreicht);
              setTafel({ art: 'ziele' });
            }}
          >
            🏆<small>{t('brosiedler.knopf.ziele')}</small>
          </button>
          <button type="button" className={stil.rundknopf} onClick={() => setTafel({ art: 'lager' })}>
            📦<small>{t('brosiedler.knopf.lager')}</small>
          </button>
          <button type="button" className={stil.rundknopf} onClick={() => setTafel({ art: 'schiffe' })}>
            ⛵<small>{t('brosiedler.knopf.schiffe')}</small>
          </button>
          <button type="button" className={stil.rundknopf} onClick={() => setTafel({ art: 'haendler' })}>
            ⚖️<small>{t('brosiedler.knopf.haendler')}</small>
          </button>
        </div>

        {tempo === 0 && !tafel && <div className={stil.angehalten}>{t('brosiedler.tempo.angehalten')}</div>}

        <Meldungen meldungen={meldungen} weg={meldungWeg} />

        {hinweis && (
          <Hinweis
            id={hinweis}
            onGesehen={() => onEinstellungen({ ...einstellungen, hinweiseGesehen: [...einstellungen.hinweiseGesehen, hinweis] })}
            onAlleAus={() => onEinstellungen({ ...einstellungen, hinweiseAus: true })}
          />
        )}

        <footer className={stil.unten}>
          {bauhinweis && (
            <div className={stil.baumodus}>
              <div className={stil.bauhinweis} data-ton={bauhinweis.ton}>
                {bauhinweis.text}
              </div>
              {werkzeug.art === 'bauen' && geist && (
                <div className={stil.geistknoepfe}>
                  <button type="button" onClick={abbrechen} aria-label={t('brosiedler.bau.abbrechen')}>
                    ✕
                  </button>
                  <button type="button" data-art="ja" disabled={!pruefung?.ok} onClick={() => setze(geist)} aria-label={t('brosiedler.bau.setzen')}>
                    ✓
                  </button>
                  <button type="button" onClick={drehe} aria-label={t('brosiedler.bau.drehen')}>
                    ⟳
                  </button>
                </div>
              )}
              {werkzeug.art === 'abriss' && abrissGebaeude && (
                <div className={stil.geistknoepfe}>
                  <button type="button" onClick={() => setAbrissZiel(null)} aria-label={t('brosiedler.bau.abbrechen')}>
                    ✕
                  </button>
                  <button
                    type="button"
                    data-art="ja"
                    onClick={() => {
                      if (fuehreAus({ art: 'abreissen', id: abrissGebaeude.id }).ok) setAbrissZiel(null);
                    }}
                    aria-label={`${t('brosiedler.tafel.abreissen')}: ${gebaeudeName(abrissGebaeude.art)}`}
                  >
                    ⛏
                  </button>
                </div>
              )}
              {(werkzeug.art === 'strasse' || werkzeug.art === 'abriss' || werkzeug.art === 'aufforsten') && (
                <button type="button" className={stil.zweitknopf} onClick={abbrechen}>
                  ✓ {t('brosiedler.bau.fertig')}
                </button>
              )}
            </div>
          )}
          <Bauleiste sicht={sicht} lager={lager} werkzeug={werkzeug} onWerkzeug={waehleWerkzeug} onOffen={setLeisteOffen} />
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
          onSchliessen={() => setTafel(null)}
        />
      )}
      {tafel?.art === 'haendler' && <HaendlerTafel sicht={sicht} inselStart={aktiveInsel} onBefehl={fuehreAus} onMeldung={(text) => melde(text, 'gut', '⚖️')} onSchliessen={() => setTafel(null)} />}
      {tafel?.art === 'ziele' && <ZieleTafel sicht={sicht} onSchliessen={() => setTafel(null)} />}
      {tafel?.art === 'einstellungen' && <EinstellungenBlatt einstellungen={einstellungen} onAendern={onEinstellungen} onSchliessen={() => setTafel({ art: 'pause' })} />}
      {tafel?.art === 'weg' && <WegBlatt weg={tafel.weg} abwesend={tafel.abwesend} sicht={sicht} onWeiter={() => setTafel(null)} />}
      {tafel?.art === 'pause' && (
        <Pausenmenue
          onWeiter={() => setTafel(null)}
          onSpeichern={() => {
            if (sichern()) melde(t('brosiedler.speichern.ok'), 'gut', '💾');
          }}
          onEinstellungen={() => setTafel({ art: 'einstellungen' })}
          onVerlassen={() => {
            sichern();
            onVerlassen();
          }}
        />
      )}
    </div>
  );
}

function Pausenmenue({ onWeiter, onSpeichern, onEinstellungen, onVerlassen }: { onWeiter: () => void; onSpeichern: () => void; onEinstellungen: () => void; onVerlassen: () => void }): React.JSX.Element {
  return (
    <Blatt titel={t('brosiedler.pause.titel')} bild={<span className={stil.symbol} style={{ '--bs-symbol': '44px' } as React.CSSProperties}>⚓</span>} onSchliessen={onWeiter}>
      <div className={stil.liste}>
        <button type="button" className={stil.hauptknopf} onClick={onWeiter}>
          ▶ {t('brosiedler.pause.weiter')}
        </button>
        <button type="button" className={stil.zweitknopf} onClick={onSpeichern}>
          💾 {t('brosiedler.pause.speichern')}
        </button>
        <button type="button" className={stil.zweitknopf} onClick={onEinstellungen}>
          ⚙ {t('brosiedler.menue.einstellungen')}
        </button>
        <button type="button" className={stil.zweitknopf} onClick={onVerlassen}>
          ⌂ {t('brosiedler.pause.verlassen')}
        </button>
      </div>
    </Blatt>
  );
}
