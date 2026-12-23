import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { spiele } from '../../klang';
import {
  anzeigePosition,
  anzeigeReihenfolge,
  beweglicheFelder,
  feldAnPunkt,
  feldName,
  vorabZug,
  zielfelder,
  zuegeNach,
} from './auswahl';
import stil from './BroChess.module.css';
import { type Figurensatz, pinguinBild } from './figurensatz';
import { koenigsschlag, markierungen } from './geheim';
import type { BroChessSicht, BroChessZug, Farbe, Umwandlung } from './sicht';
import { Zeichenebene } from './Zeichenebene';
import {
  LEERE_ZEICHNUNG,
  type Pfeil,
  type Tasten,
  type Zeichnung,
  farbeAus,
  istLeer,
  schalteFeld,
  schaltePfeil,
} from './zeichnung';
import { pcZoom, rechteckImLayout } from '../../pc-gross';

/**
 * Das Schachbrett: zeigt die Stellung aus der Sicht und laesst einen Zug
 * aus `zuege` auswaehlen — tippen ODER mit dem Finger ziehen.
 *
 * Es prueft NICHTS selbst. Anklickbar ist eine Figur nur, wenn der Server
 * fuer sie einen Zug anbietet, hervorgehoben sind genau dessen Zielfelder,
 * und abgeschickt wird der Eintrag aus der Liste, nicht ein selbst gebauter.
 *
 * Seit dem 22.10.2026 (Emile: „flüssiger"):
 *
 * - **Ziehen.** Die Figur folgt dem Finger und landet, wo er loslaesst.
 *   Tippen geht weiterhin; was von beidem gemeint war, entscheidet die
 *   Strecke (unter 6 px ist es ein Tipp).
 * - **Gleiten.** Jeder Zug — auch der des Gegners — gleitet vom Ausgangs-
 *   aufs Zielfeld, statt zu springen. Wer selbst gezogen hat, sieht die
 *   Figur schon dort liegen; fuer ihn gleitet nichts mehr.
 * - **Vorab-Zug.** Solange der Gegner ueberlegt, laesst sich der eigene
 *   naechste Zug vormerken. Die Ziele dafuer kommen aus der Sicht (`vorab`,
 *   die Gangart rechnet das Modul); ob der Zug dann geht, entscheidet im
 *   Moment des eigenen Zuges `legalActions` — sonst verfaellt er still.
 *
 * Seit dem 04.11.2026 (Secret Dame): Waehrend der Wahl der geheimen Dame
 * ist das Brett ein Wahlbrett — antippbar sind genau die Felder, die der
 * Server als Wahl anbietet (`wahl.felder`), gezogen wird nichts. Bestaetigt
 * wird ausserhalb des Bretts (BroChessTable), damit ein Fehltipp nicht schon
 * die Partie bestimmt. Danach traegt das Brett Kronen-Marken (geheim.ts):
 * die eigene verdeckte Dame (nur in der eigenen Sicht vorhanden), die
 * aufgedeckten, und das Feld, auf dem eine verdeckte Dame geschlagen wurde
 * oder einen König schlug.
 *
 * Seit dem 12.12.2026 (Tom: „wie bei chess.com"): Mit der rechten Maustaste
 * malt man sich Notizen aufs Brett — ein Klick faerbt das Feld, Ziehen malt
 * einen Pfeil, dieselbe Geste noch einmal nimmt ihn weg, Shift/Strg/Alt
 * waehlen die Farbe, und ein Linksklick aufs Brett raeumt alles ab
 * (zeichnung.ts). Das bleibt auf dem eigenen Bildschirm: Der Server erfaehrt
 * davon nichts, und eine Regel steckt nicht darin. Am Handy gibt es die
 * rechte Taste nicht, dort aendert sich nichts.
 */

/** Figur in FEN-Schreibweise → Schriftzeichen. Die gefuellte Form fuer beide
 *  Farben: Die hohle ist auf dunklen Feldern kaum zu erkennen, die Farbe
 *  kommt aus dem Stil. Das angehaengte U+FE0E verlangt die Textform — der
 *  Bauer (U+265F) hat eine Emoji-Form, und die liesse sich nicht einfaerben. */
export const ZEICHEN: Record<string, string> = {
  k: '♚︎',
  q: '♛︎',
  r: '♜︎',
  b: '♝︎',
  n: '♞︎',
  p: '♟︎',
};

/** Schlichter Figurenname in der aktiven Sprache („Springer", „knight"). */
const figurName = (art: string): string => t(`brochess.figur.${art.toLowerCase()}`);

/** Ab dieser Strecke ist ein Druck ein Ziehen und kein Tipp. */
const ZIEH_SCHWELLE = 6;
const GLEIT_MS = 170;

function farbeDer(figur: string): Farbe {
  return figur === figur.toUpperCase() ? 'w' : 'b';
}

interface Ziehen {
  readonly von: string;
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  /** War die Figur beim Druck schon gewaehlt? Dann hebt ein Tipp die Wahl auf. */
  readonly warGewaehlt: boolean;
  x: number;
  y: number;
  aktiv: boolean;
}

export function Brett({
  sicht,
  zuege,
  onZug,
  figurensatz = 'klassisch',
  wahl,
}: {
  sicht: BroChessSicht;
  /** `legalActions` des Servers; leer, wenn man nicht am Zug ist. */
  zuege: readonly BroChessZug[];
  onZug: (zug: BroChessZug) => void;
  /** Aussehen der Figuren (figurensatz.ts); die Regeln kennen es nicht. */
  figurensatz?: Figurensatz;
  /**
   * Secret Dame, solange man seine geheime Dame noch waehlt: die Felder aus
   * `legalActions` (Typ 'wahl'), die vorgemerkte Figur und was ein Tipp tut.
   */
  wahl?: { felder: readonly string[]; vorgemerkt: string | null; onTipp: (feld: string) => void };
}): React.JSX.Element {
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  /** Offene Umwandlung: die vier (oder weniger) angebotenen Zuege. */
  const [umwandlung, setUmwandlung] = useState<BroChessZug[] | null>(null);
  /** Vorgemerkter Zug, solange der Gegner am Zug ist. */
  const [vorab, setVorab] = useState<{ von: string; nach: string } | null>(null);
  /** Figur, die gerade unter dem Finger haengt (fuer die Darstellung). */
  const [schwebt, setSchwebt] = useState<{ von: string; x: number; y: number } | null>(null);
  /** Gleitender Zug: Zielfeld und Abstand zum Ausgangsfeld in Feldern. */
  const [gleiten, setGleiten] = useState<{ nach: string; dx: number; dy: number; laeuft: boolean } | null>(
    null,
  );

  /*
   * Der eigene Zug, bis der Server ihn bestaetigt: Die Figur steht sofort
   * auf dem Zielfeld. Sonst spraenge sie nach dem Loslassen fuer die Dauer
   * einer Leitung zurueck aufs Ausgangsfeld und tauchte dann ohne Bewegung
   * am Ziel auf — genau das „ruckelig", das weg sollte. Rochadeturm und
   * En-passant-Bauer zieht erst die Antwort nach; das sind Augenblicke.
   */
  const [unterwegs, setUnterwegs] = useState<{ von: string; nach: string; figur: string } | null>(null);
  /** Eigene Pfeile und Feldmarkierungen (zeichnung.ts) — nur auf diesem Bildschirm. */
  const [zeichnung, setZeichnung] = useState<Zeichnung>(LEERE_ZEICHNUNG);
  /** Pfeil, der gerade mit der rechten Taste gezogen wird. */
  const [entwurf, setEntwurf] = useState<Pfeil | null>(null);

  const brettRef = useRef<HTMLDivElement>(null);
  const ziehen = useRef<Ziehen | null>(null);
  /** Laufende Rechtsklick-Geste: Ausgangsfeld und die Tasten beim Druck. */
  const zeichnen = useRef<{ von: string; pointerId: number; tasten: Tasten } | null>(null);
  /** Zielfeld des eigenen gezogenen Zuges: Dort liegt die Figur schon. */
  const abgelegtAuf = useRef<string | null>(null);
  const ersteStellung = useRef(true);

  const amZug = zuege.length > 0;
  const unten = sicht.meineFarbe ?? 'w';
  // Waehrend der Wahl der geheimen Dame gibt es weder Zuege noch Vorab-Zuege.
  const waehlt = sicht.secretDame?.wahlLaeuft === true;
  const wahlFelder = new Set(wahl?.felder ?? []);
  const beweglich = waehlt
    ? new Set<string>()
    : amZug
      ? beweglicheFelder(zuege)
      : new Set(Object.keys(sicht.vorab ?? {}));
  const zieleVon = (von: string | null): Set<string> =>
    waehlt ? new Set() : amZug ? zielfelder(zuege, von) : new Set(von ? (sicht.vorab?.[von] ?? []) : []);
  const marken = markierungen(sicht);
  // König des Hügels: Die Felder nennt das Modul, der Bildschirm hebt sie nur hervor.
  const huegel = new Set(sicht.huegel?.felder ?? []);
  // Nebelschach: Welche Felder verdeckt sind, sagt das Modul; auf ihnen steht nie eine Figur.
  const nebel = new Set(sicht.nebel?.verborgen ?? []);
  const ziele = zieleVon(gewaehlt);

  /*
   * Jede neue Stellung: Auswahl verwerfen, den Zug gleiten lassen, klingen
   * — und einen vorgemerkten Zug ausfuehren, wenn man jetzt dran ist. Am
   * Schluessel `fen` und nicht an der Sicht: Die kommt bei jedem Serverfunk
   * als neues Objekt (CLAUDE.md, „React-Effekte an einen Schluessel haengen").
   */
  useLayoutEffect(() => {
    setGewaehlt(null);
    setUmwandlung(null);
    setUnterwegs(null);
    if (ersteStellung.current) {
      ersteStellung.current = false;
      return;
    }
    const zug = sicht.letzterZug;
    if (!zug) return;
    const letzter = sicht.verlauf?.at(-1) ?? '';
    spiele(letzter.includes('x') ? 'stich-ein' : 'karte-legen');
    if (abgelegtAuf.current === zug.nach) {
      abgelegtAuf.current = null;
      return;
    }
    abgelegtAuf.current = null;
    const a = anzeigePosition(zug.von, unten);
    const b = anzeigePosition(zug.nach, unten);
    setGleiten({ nach: zug.nach, dx: a.spalte - b.spalte, dy: a.zeile - b.zeile, laeuft: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sicht.fen]);

  // Zwei Frames: erst die Figur aufs Ausgangsfeld setzen, dann losgleiten.
  useEffect(() => {
    if (!gleiten || gleiten.laeuft) return;
    let zweiter = 0;
    const erster = requestAnimationFrame(() => {
      zweiter = requestAnimationFrame(() => setGleiten((g) => (g ? { ...g, laeuft: true } : g)));
    });
    const ende = setTimeout(() => setGleiten(null), GLEIT_MS + 60);
    return () => {
      cancelAnimationFrame(erster);
      cancelAnimationFrame(zweiter);
      clearTimeout(ende);
    };
  }, [gleiten]);

  // Der vorgemerkte Zug, sobald man dran ist — oder er verfaellt.
  useEffect(() => {
    if (!vorab || !amZug) return;
    const zug = vorabZug(zuege, vorab.von, vorab.nach);
    setVorab(null);
    if (zug) schicke(zug, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sicht.fen, amZug]);

  // Kommt keine Antwort (abgewiesen, Leitung weg), steht die Figur nach
  // vier Sekunden wieder, wo der Server sie sieht.
  useEffect(() => {
    if (!unterwegs) return;
    const id = setTimeout(() => setUnterwegs(null), 4000);
    return () => clearTimeout(id);
  }, [unterwegs]);

  // Partie vorbei: Vorgemerktes hat keinen Sinn mehr.
  useEffect(() => {
    if (sicht.ende) setVorab(null);
  }, [sicht.ende]);

  /**
   * Einen Zug aus der Liste abschicken und sofort zeigen. Gezogen liegt die
   * Figur schon am Ziel; getippt gleitet sie jetzt hin — und wenn die
   * Bestaetigung kommt, gleitet nichts ein zweites Mal (`abgelegtAuf`).
   */
  const schicke = (zug: BroChessZug, gezogen: boolean): void => {
    const vonIndex = feldIndexVon(zug.von);
    const figur = sicht.brett[vonIndex] ?? '';
    // Chess960-Rochade („König auf den eigenen Turm"): Das Zielfeld ist nicht die
    // Landung, also nichts vorwegnehmen — die Antwort des Servers zeigt sie und gleitet.
    if (istRochade960(sicht, zug.von, zug.nach)) {
      setGewaehlt(null);
      onZug(zug);
      return;
    }
    const neu = zug.umwandlung ? (farbeDer(figur) === 'w' ? zug.umwandlung.toUpperCase() : zug.umwandlung) : figur;
    setUnterwegs({ von: zug.von, nach: zug.nach, figur: neu });
    abgelegtAuf.current = zug.nach;
    if (!gezogen) {
      const a = anzeigePosition(zug.von, unten);
      const b = anzeigePosition(zug.nach, unten);
      setGleiten({ nach: zug.nach, dx: a.spalte - b.spalte, dy: a.zeile - b.zeile, laeuft: false });
    }
    onZug(zug);
  };

  const ausfuehren = (von: string, nach: string, gezogen: boolean): void => {
    setGewaehlt(null);
    if (!amZug) {
      setVorab({ von, nach });
      spiele('tipp');
      return;
    }
    const passend = zuegeNach(zuege, von, nach);
    if (passend.length > 1) {
      setUmwandlung(passend);
      return;
    }
    const [zug] = passend;
    if (zug) schicke(zug, gezogen);
  };

  /** Der Tipp-Weg (auch Tastatur): wie bisher, nur mit Vorab-Zug. */
  const tippe = (name: string): void => {
    if (waehlt) {
      if (wahlFelder.has(name)) wahl?.onTipp(name);
      return;
    }
    if (gewaehlt && ziele.has(name)) {
      ausfuehren(gewaehlt, name, false);
      return;
    }
    if (vorab && !beweglich.has(name)) setVorab(null);
    setGewaehlt(beweglich.has(name) && gewaehlt !== name ? name : null);
  };

  const punkt = (e: React.PointerEvent): { x: number; y: number; seite: number } => {
    // Alles in Layout-Pixeln: Die schwebende Figur wird im (am PC gezoomten)
    // Brett gesetzt (pc-gross.ts).
    const rahmen = rechteckImLayout(brettRef.current!);
    const z = pcZoom();
    return { x: e.clientX / z - rahmen.left, y: e.clientY / z - rahmen.top, seite: rahmen.width };
  };

  const druck = (e: React.PointerEvent): void => {
    if (umwandlung || !brettRef.current) return;
    const { x, y, seite } = punkt(e);
    const name = feldAnPunkt(x, y, seite, unten);
    // Rechte Taste: zeichnen statt ziehen. Was es wird — Feld oder Pfeil —,
    // entscheidet sich erst beim Loslassen.
    if (e.button === 2) {
      if (!name) return;
      brettRef.current.setPointerCapture?.(e.pointerId);
      zeichnen.current = {
        von: name,
        pointerId: e.pointerId,
        tasten: { shift: e.shiftKey, strg: e.ctrlKey || e.metaKey, alt: e.altKey },
      };
      return;
    }
    if (e.button !== 0) return;
    // Ein Linksklick aufs Brett raeumt die Zeichnung ab, egal wohin er geht —
    // wer zieht, ist mit dem Nachdenken fertig.
    if (!istLeer(zeichnung)) setZeichnung(LEERE_ZEICHNUNG);
    if (!name) return;
    if (waehlt) {
      if (wahlFelder.has(name)) wahl?.onTipp(name);
      return;
    }
    if (gewaehlt && ziele.has(name)) {
      ausfuehren(gewaehlt, name, false);
      return;
    }
    if (!beweglich.has(name)) {
      setGewaehlt(null);
      if (vorab) setVorab(null);
      return;
    }
    brettRef.current.setPointerCapture?.(e.pointerId);
    ziehen.current = {
      von: name,
      pointerId: e.pointerId,
      startX: x,
      startY: y,
      warGewaehlt: gewaehlt === name,
      x,
      y,
      aktiv: false,
    };
    setGewaehlt(name);
  };

  const bewegung = (e: React.PointerEvent): void => {
    const m = zeichnen.current;
    if (m && m.pointerId === e.pointerId) {
      const p = punkt(e);
      const ziel = feldAnPunkt(p.x, p.y, p.seite, unten);
      const nach = ziel && ziel !== m.von ? ziel : null;
      // Nur beim Feldwechsel neu zeichnen, nicht bei jedem Pixel.
      setEntwurf((alt) =>
        (alt?.nach ?? null) === nach ? alt : nach ? { von: m.von, nach, farbe: farbeAus(m.tasten, 'pfeil') } : null,
      );
      return;
    }
    const z = ziehen.current;
    if (!z || z.pointerId !== e.pointerId) return;
    // Rechte Taste mitten im Ziehen: Die Figur geht zurueck, ohne zu ziehen.
    // Eine zweite Maustaste meldet der Browser nicht als Druck, sondern als
    // Bewegung mit geaendertem `buttons`.
    if ((e.buttons & 2) !== 0) {
      abbrechen();
      setGewaehlt(null);
      return;
    }
    const { x, y } = punkt(e);
    z.x = x;
    z.y = y;
    if (!z.aktiv && Math.hypot(x - z.startX, y - z.startY) >= ZIEH_SCHWELLE) z.aktiv = true;
    if (z.aktiv) setSchwebt({ von: z.von, x, y });
  };

  const loslassen = (e: React.PointerEvent): void => {
    const m = zeichnen.current;
    if (m && m.pointerId === e.pointerId) {
      zeichnen.current = null;
      setEntwurf(null);
      const p = punkt(e);
      const ziel = feldAnPunkt(p.x, p.y, p.seite, unten);
      // Neben dem Brett losgelassen: Die Geste war ein Versehen.
      if (!ziel) return;
      setZeichnung((alt) =>
        ziel === m.von
          ? schalteFeld(alt, ziel, farbeAus(m.tasten, 'feld'))
          : schaltePfeil(alt, m.von, ziel, farbeAus(m.tasten, 'pfeil')),
      );
      return;
    }
    const z = ziehen.current;
    if (!z || z.pointerId !== e.pointerId) return;
    ziehen.current = null;
    setSchwebt(null);
    if (!z.aktiv) {
      if (z.warGewaehlt) setGewaehlt(null);
      return;
    }
    const { seite } = punkt(e);
    const ziel = feldAnPunkt(z.x, z.y, seite, unten);
    if (ziel && zieleVon(z.von).has(ziel)) ausfuehren(z.von, ziel, true);
  };

  const abbrechen = (): void => {
    ziehen.current = null;
    setSchwebt(null);
    zeichnen.current = null;
    setEntwurf(null);
  };

  const koenigImSchach = sicht.schach
    ? sicht.brett.findIndex((f) => f === (sicht.amZug === 'w' ? 'K' : 'k'))
    : -1;

  const figurInhalt = (figur: string): React.JSX.Element =>
    figurensatz === 'pinguin' ? (
      <img className={stil.figurBild} src={pinguinBild(figur)} alt="" draggable={false} />
    ) : (
      <span className={`${stil.figur} ${farbeDer(figur) === 'w' ? stil.figurWeiss : stil.figurSchwarz}`}>
        {ZEICHEN[figur.toLowerCase()]}
      </span>
    );

  const angezeigt = [...sicht.brett];
  if (unterwegs) {
    angezeigt[feldIndexVon(unterwegs.von)] = '';
    angezeigt[feldIndexVon(unterwegs.nach)] = unterwegs.figur;
  }

  const seite = brettRef.current ? rechteckImLayout(brettRef.current).width : 0;
  const schwebendeFigur = schwebt ? angezeigt[feldIndexVon(schwebt.von)] ?? '' : '';

  return (
    <div
      ref={brettRef}
      className={stil.brett}
      role="group"
      aria-label={t('brochess.brett')}
      onPointerDown={druck}
      onPointerMove={bewegung}
      onPointerUp={loslassen}
      onPointerCancel={abbrechen}
      // Die rechte Taste zeichnet; das Menue des Browsers laege sonst ueber
      // dem Brett. (Firefox zeigt es mit Shift trotzdem — das laesst sich von
      // einer Seite aus nicht abstellen.)
      onContextMenu={(e) => e.preventDefault()}
    >
      {anzeigeReihenfolge(unten).map((index, position) => {
        const name = feldName(index);
        const figur = angezeigt[index] ?? '';
        const hell = (Math.floor(index / 8) + (index % 8)) % 2 === 1;
        const feldMarken = marken[name] ?? [];
        const klassen = [
          stil.feld,
          hell ? stil.hell : stil.dunkel,
          beweglich.has(name) || ziele.has(name) || (waehlt && wahlFelder.has(name)) ? stil.klickbar : '',
          waehlt && wahlFelder.has(name) ? stil.wahlbar : '',
          waehlt && wahl?.vorgemerkt === name ? stil.wahlVorgemerkt : '',
          gewaehlt === name ? stil.gewaehlt : '',
          sicht.letzterZug && (sicht.letzterZug.von === name || sicht.letzterZug.nach === name)
            ? stil.zuletzt
            : '',
          vorab && (vorab.von === name || vorab.nach === name) ? stil.vorab : '',
          index === koenigImSchach ? stil.koenigImSchach : '',
          feldMarken.includes('koenigGeschlagen') ? stil.koenigFaellt : '',
          huegel.has(name) ? stil.huegel : '',
          nebel.has(name) ? stil.nebel : '',
          ziele.has(name)
            ? figur
              ? gewaehlt && istRochade960(sicht, gewaehlt, name)
                ? stil.zielRochade
                : stil.zielSchlag
              : stil.ziel
            : '',
          ziele.has(name) && !amZug ? stil.zielVorab : '',
          zeichnung.felder[name] ? (stil[`markiert_${zeichnung.felder[name]}`] ?? '') : '',
        ].filter(Boolean);
        const beschriftung = [
          nebel.has(name)
            ? `${name}, ${t('brochess.nebel.feld')}`
            : figur
            ? tf(`brochess.figurAufFeld.${farbeDer(figur)}.${figur.toLowerCase()}`, { feld: name })
            : name,
          ...feldMarken.map((m) => t(`brochess.marke.${m}`)),
          ...(huegel.has(name) ? [t('brochess.huegel.feld')] : []),
        ].join(', ');
        const gleitet = gleiten?.nach === name;
        return (
          <button
            key={name}
            type="button"
            className={klassen.join(' ')}
            data-feld={name}
            aria-label={beschriftung}
            // Maus und Finger gehen ueber die Zeigerereignisse am Brett; ein
            // Klick ohne Zeiger (Tastatur, Vorlesehilfe, Test) hat detail 0.
            onClick={(e) => {
              if (e.detail === 0) tippe(name);
            }}
          >
            {figur && (
              <span
                className={`${stil.figurHalter}${schwebt?.von === name ? ` ${stil.figurAngehoben}` : ''}${
                  gleitet ? ` ${stil.figurGleitet}` : ''
                }`}
                style={
                  gleitet
                    ? {
                        transform: gleiten.laeuft
                          ? 'translate(0, 0)'
                          : `translate(${gleiten.dx * 100}%, ${gleiten.dy * 100}%)`,
                        transition: gleiten.laeuft ? `transform ${GLEIT_MS}ms cubic-bezier(.2,.7,.3,1)` : 'none',
                      }
                    : undefined
                }
              >
                {figurInhalt(figur)}
              </span>
            )}
            {feldMarken.map((m) => (
              <span key={m} className={`${stil.marke} ${stil[`marke_${m}`] ?? ''}`} aria-hidden="true">
                {m === 'koenigGeschlagen' ? '✕' : '♛︎'}
              </span>
            ))}
            {/* Koordinaten am linken und unteren Rand, von der eigenen Seite aus. */}
            {position % 8 === 0 && (
              <span className={`${stil.koordinate} ${stil.koordinateZeile}`}>{name[1]}</span>
            )}
            {position >= 56 && (
              <span className={`${stil.koordinate} ${stil.koordinateLinie}`}>{name[0]}</span>
            )}
          </button>
        );
      })}

      <Zeichenebene pfeile={zeichnung.pfeile} entwurf={entwurf} unten={unten} />

      {schwebt && schwebendeFigur && seite > 0 && (
        <span
          className={stil.schwebend}
          style={{ left: schwebt.x, top: schwebt.y, width: seite / 8, height: seite / 8 }}
          aria-hidden="true"
        >
          {figurInhalt(schwebendeFigur)}
        </span>
      )}

      {umwandlung && (
        <div
          className={stil.umwandlung}
          role="dialog"
          aria-label={t('brochess.umwandlung.aria')}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <strong>{t('brochess.umwandlung.titel')}</strong>
          <div className={stil.umwandlungWahl}>
            {umwandlung.map((zug) => {
              const art: Umwandlung = zug.umwandlung ?? 'q';
              return (
                <button
                  key={art}
                  type="button"
                  aria-label={figurName(art)}
                  className={sicht.amZug === 'w' ? stil.figurWeiss : stil.figurSchwarz}
                  onClick={() => {
                    setUmwandlung(null);
                    setGewaehlt(null);
                    schicke(zug, false);
                  }}
                >
                  {figurensatz === 'pinguin' ? (
                    <img
                      className={stil.figurBild}
                      src={pinguinBild(sicht.amZug === 'w' ? art.toUpperCase() : art)}
                      alt=""
                      draggable={false}
                    />
                  ) : (
                    ZEICHEN[art]
                  )}
                </button>
              );
            })}
          </div>
          <button type="button" className="hb-leise-knopf" onClick={() => setUmwandlung(null)}>
            {t('brochess.abbrechen')}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Meint dieses Ziel die Chess960-Rochade („König auf den eigenen Turm")? Nur
 * dort ist ein Feld mit eigener Figur kein Schlag. In jedem Modus koennen
 * Vorab-Ziele auf eigenen Figuren liegen (Zurueckschlagen vormerken) — die
 * behalten den Schlag-Ring, auch im Chess960 (Läufer auf eigenen Bauern).
 */
function istRochade960(sicht: BroChessSicht, von: string, nach: string): boolean {
  if (!sicht.chess960) return false;
  const figur = sicht.brett[feldIndexVon(von)];
  const ziel = sicht.brett[feldIndexVon(nach)];
  return (figur === 'K' && ziel === 'R') || (figur === 'k' && ziel === 'r');
}

function feldIndexVon(name: string): number {
  return (Number(name[1]) - 1) * 8 + 'abcdefgh'.indexOf(name[0]!);
}

/** Remisgrund und Siegesgrund je Ausgang; unbekannte Ausgänge bleiben ohne Nachsatz. */
const REMIS_AUSGAENGE = ['patt', 'fuenfzigZuege', 'wiederholung', 'material', 'zeit'];
const GRUND_AUSGAENGE = ['matt', 'zeit', 'aufgabe', 'dreiSchach', 'huegel', 'koenigGeschlagen'];
const remisGrund = (ausgang: string): string =>
  REMIS_AUSGAENGE.includes(ausgang) ? t(`brochess.remis.${ausgang}`) : '';
const siegGrund = (ausgang: string): string =>
  GRUND_AUSGAENGE.includes(ausgang) ? t(`brochess.grund.${ausgang}`) : '';

/**
 * Das Ergebnis in zwei Zeilen: wer gewonnen hat und warum. Liest nur, was
 * die Sicht sagt — ob Matt, Patt oder Zeit, entscheidet der Server.
 */
export function ergebnis(
  sicht: BroChessSicht,
  nameVon: (farbe: Farbe) => string,
): { titel: string; grund: string; art: 'sieg' | 'niederlage' | 'remis' } | null {
  if (!sicht.ende) return null;
  if (sicht.ende.sieger === null) {
    return { titel: t('brochess.remis'), grund: remisGrund(sicht.ende.ausgang), art: 'remis' };
  }
  const siegerFarbe: Farbe = sicht.ende.sieger === sicht.weissSitz ? 'w' : 'b';
  // Secret Dame, Regel A: Das Modul meldet den Königsschlag als 'matt'
  // (Entscheidung 03.11.2026) und legt ein Ereignis daneben. „Durch
  // Schachmatt" stimmte dann nicht — es gab ja kein angesagtes Schach.
  const schlag = sicht.ende.ausgang === 'matt' ? koenigsschlag(sicht.secretDame) : null;
  const grund = schlag ? t('brochess.grund.koenigsschlag') : siegGrund(sicht.ende.ausgang);
  if (sicht.meineFarbe === null) return { titel: tf('brochess.gewinnt', { name: nameVon(siegerFarbe) }), grund, art: 'sieg' };
  return sicht.meineFarbe === siegerFarbe
    ? { titel: t('brochess.duGewinnst'), grund, art: 'sieg' }
    : { titel: tf('brochess.gewinnt', { name: nameVon(siegerFarbe) }), grund, art: 'niederlage' };
}

/**
 * Die Statuszeile: wer am Zug ist, Schach, und wie die Partie endete.
 * Liest nur, was die Sicht sagt — ob Matt oder Patt ist, entscheidet der
 * Server, nicht diese Zeile.
 */
export function statusText(
  sicht: BroChessSicht,
  nameVon: (farbe: Farbe) => string,
): { text: string; art: 'normal' | 'schach' | 'ende' } {
  const aus = ergebnis(sicht, nameVon);
  if (aus) return { text: aus.grund ? tf('brochess.titelGrund', { titel: aus.titel, grund: aus.grund }) : aus.titel, art: 'ende' };
  const du = sicht.meineFarbe === sicht.amZug;
  const wer = du ? t('brochess.duAmZug') : tf('brochess.amZug', { name: nameVon(sicht.amZug) });
  if (!sicht.schach) return { text: wer, art: 'normal' };
  // Drei-Schach: Jedes Schach zaehlt — die Zeile sagt, das wievielte es war.
  const drei = sicht.dreiSchach;
  if (drei) {
    const n = drei.gegeben[sicht.amZug === 'w' ? 'b' : 'w'];
    return { text: tf('brochess.dreiSchach.schach', { n, ziel: drei.ziel, zug: wer }), art: 'schach' };
  }
  return { text: tf('brochess.schach', { zug: wer }), art: 'schach' };
}
