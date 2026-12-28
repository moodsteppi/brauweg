/**
 * BroLegends: der Spielbildschirm (Tom, 08.12.2026) — Bühne, Steuerung und
 * Anzeigen in einem.
 *
 * Hochkant, wie Tom es beschrieben hat: unten links der Stick, rechts auf
 * halber Höhe die vier Fähigkeiten aus dem Draft mit Abklingzeit, unten rechts der
 * Angriff. Eine Fähigkeit antippen öffnet die Zielhilfe: Der Ring um den
 * Pinguin zeigt die Reichweite, antippbare Gegner leuchten, und ein Tipp ins
 * Feld wählt Gegner, Ort oder Richtung. Wer es eilig hat, zieht den Knopf
 * wie einen zweiten Stick und lässt los.
 *
 * Der Bildschirm rechnet nichts: Er schreibt `held.eingabe`, ruft die
 * `Steuerung` (allein der Kern, online der Funk) und liest die Welt zehnmal
 * je Sekunde für die Anzeigen.
 */

import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { zahl } from '../../i18n/format';
import { type Faehigkeit, PLATZ_TASTE, RANG_MAX, ULT_AB, beschreibe, faehigkeit, rangAb, wirkzeitWort } from './kern/faehigkeiten';
import { sieht } from './kern/blick';
import { buschBei } from './kern/karte';
import { GEGENSTAENDE, POSTEN, kaufPlan, meisterPlaetze } from './kern/laden';
import { abstand } from './kern/karte';
import { freierPunkt, naechsterSchritt } from './kern/pfad';
import { BILD_X, BILD_Z, bildU, bildV, maleKarte } from './kern/kartenbild';
import { autoVon, taktWort, weiteWort } from './kern/autoangriff';
import { ELEMENTE, type Element, angebot, elementVon } from './kern/elemente';
import { E, type Einheit, type Held, type Welt, type Zielangabe, START_WAHL, STUFE_MAX, abklingFuer, einheit, heldReichweite, heldSchaden, teamKills, weite, istBau, istHeld, istMauer, istMonster, ladenOffen, wurfBereit, xpBis, ziele, zustaende, zustandUhr } from './kern/welt';
import { hatPassiv } from './kern/laden';
import { Auswahl, Elementzaehler } from './Auswahl';
import { klang, klangWecken } from './klang';
import { Haendler } from './Magie';
import { Uebersicht } from './Uebersicht';
import { useRechner } from './rechner';
import { Siegel } from './Siegel';
import { Startwahl } from './Startwahl';
import autoStil from './startwahl.module.css';
import { Zeichen } from './Zeichen';
import { Zustandsmarke } from './Zustandsmarke';
import { TEAMFARBE, type Mausbefehl, type Zielhilfe, leereZielhilfe, leererMausbefehl } from './zielhilfe';
import stil from './brolegends.module.css';

const Buehne = lazy(() => import('./Buehne').then((m) => ({ default: m.Buehne })));

/** Was der Bildschirm auslösen kann. Allein führt es der Kern aus, online als Gast der Funk. */
export interface Steuerung {
  /** Einmal je Bild: die Welt weiterrechnen (oder spiegeln). */
  takt(dt: number): void;
  wirke(platz: number, ziel: Zielangabe): void;
  /** Einen Punkt auf einen Platz setzen (0–3). */
  lerne(platz: number): void;
  /** Draft: diese Fähigkeit auf den leeren Platz (kostet den Punkt). */
  waehle(platz: number, id: string): void;
  /** Einen Gegenstand kaufen (Nummer in `GEGENSTAENDE`). */
  kaufe(gegenstand: number): void;
  /** Den Gegenstand auf einem Taschenplatz verkaufen. */
  verkaufe(platz: number): void;
  kaufePosten(): void;
  stellePosten(x: number, z: number): void;
  /** Ein Meisterstück auf Platz 1 bis 4 (als 0 bis 3) auslösen — auch den Engel im Fenster nach dem tödlichen Treffer. */
  nutze(nr: number): void;
  /** Startwahl: diesen Auto-Angriff nehmen (kern/autoangriff.ts). */
  waehleAuto(element: Element): void;
}

const STICK_RADIUS = 56;
/** Ab so vielen Pixeln gilt ein Druck auf eine Fähigkeit als Ziehen statt Tippen. */
const ZIEH_AB = 14;
const ZIEH_VOLL = 78;

/** Unter einer Sekunde zählt das Zehntel, und es steht immer da: „0,5" im Deutschen, „0.5" im Englischen. */
const zehntel = (s: number): string => zahl(s, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const zeit = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Bildschirmrichtung → Weltrichtung: Team 0 schaut nach +z, Team 1 nach −z (Buehne.tsx, Kamera). */
function zuWelt(team: number, dx: number, dy: number): [number, number] {
  return team === 0 ? [-dx, -dy] : [dx, dy];
}

/** Platz 4 in der Zielhilfe ist kein Fähigkeitsplatz, sondern der Wachposten (0–3 sind Q, E, F und die Ult). */
const PLATZ_POSTEN = 4;
/** Von der Ult abwärts: So stehen die Knöpfe am Handy von oben nach unten, am Rechner von rechts nach links. */
const KNOPF_REIHE = [3, 2, 1, 0] as const;
const ALLE_PLAETZE = [0, 1, 2, 3] as const;

/**
 * Den Mausbefehl in Laufrichtung umsetzen: zum Ort laufen oder dem Ziel nachsetzen, bis es in Reichweite steht.
 * Der Kern kennt nur `eingabe` — so geht dasselbe allein, als Gastgeber und als Gast.
 */
function folgeMaus(w: Welt, h: Held, b: Mausbefehl, dt: number): void {
  const e = h.eingabe;
  const halt = (): void => {
    e.bx = 0;
    e.bz = 0;
  };
  const ende = (): void => {
    b.art = 'kein';
    halt();
  };
  if (h.tot) return ende();
  let zx = b.x;
  let zz = b.z;
  if (b.art === 'ziel') {
    const ziel = einheit(w, b.id);
    if (!ziel || ziel.tot || ziel.team === h.team || !sieht(w, h.team, ziel)) {
      e.zielId = -1;
      return ende();
    }
    e.zielId = b.id;
    const d = weite(h.x, h.z, ziel);
    // Erst ein Stück in die Reichweite hinein, dann stehen bleiben, bis das Ziel sie wirklich verlässt.
    if (d <= heldReichweite(h) - (b.steht ? 0 : 0.6)) {
      b.steht = true;
      b.fest = 0;
      return halt();
    }
    b.steht = false;
    zx = ziel.x;
    zz = ziel.z;
  } else if (abstand(h.x, h.z, zx, zz) < 0.35) return ende();
  // Geht es nicht mehr voran (Klick in einen Felsen, hinter einen Turm)? Dann nach gut einer Sekunde aufgeben.
  b.fest += dt;
  if (abstand(h.x, h.z, b.lx, b.lz) > 0.25) {
    b.lx = h.x;
    b.lz = h.z;
    b.fest = 0;
  } else if (b.fest > 1.4 && b.art === 'ort') return ende();
  const s = naechsterSchritt(h.x, h.z, zx, zz, true);
  const d = Math.hypot(s.x - h.x, s.z - h.z);
  if (d < 1e-3) return halt();
  e.bx = (s.x - h.x) / d;
  e.bz = (s.z - h.z) / d;
}

interface Ansage {
  nr: number;
  /** Erst beim Zeichnen nachgeschlagen: Wechselt die Sprache, zieht auch eine Ansage mit, die schon dasteht. */
  text: () => string;
  farbe: string;
}

export function Spielbild({
  welt,
  ich,
  laeuft,
  steuer,
  onGeladen,
  children,
}: {
  welt: React.RefObject<Welt>;
  ich: number;
  /** Läuft das Duell? Vorher steht die Bühne, aber nichts bewegt sich und nichts lässt sich drücken. */
  laeuft: boolean;
  steuer: Steuerung;
  onGeladen?: () => void;
  /** Blätter über dem Spiel: Startblatt, Endstand, Verlassen-Knopf. */
  children?: React.ReactNode;
}): React.JSX.Element {
  const [, setBild] = useState(0);
  const [laden, setLaden] = useState(false);
  /**
   * Die Übersicht (Tom, 14.12.2026): am Rechner, solange Tab gehalten wird; ein Klick auf den Knopf, den
   * Stufenruf oder die Gegnerleiste öffnet sie, bis man sie schließt. Ersetzt Fähigkeitenkarte und Infokarte.
   */
  const [ueber, setUeber] = useState<'zu' | 'tab' | 'klick'>('zu');
  const ueberRef = useRef(ueber);
  ueberRef.current = ueber;
  /** Der offene Draft: welcher Platz gerade gewählt wird, −1 = keiner. */
  const [wahl, setWahl] = useState(-1);
  const wahlRef = useRef(-1);
  wahlRef.current = wahl;
  /** Plätze, deren Draft man mit „Später" weggelegt hat: Die öffnen nicht mehr von selbst (nur die erste Wahl tut das). */
  const spaeter = useRef(new Set<number>());
  /** Plätze, für die schon gewählt ist — als Gast, bis der Funk es bestätigt: In der Übersicht steht ihr Draft nicht mehr. */
  const gewaehlt = useRef(new Set<number>());
  const draftRef = useRef(-1);
  const [ansagen, setAnsagen] = useState<Ansage[]>([]);
  const zielhilfe = useRef<Zielhilfe>(leereZielhilfe());
  const maus = useRef<Mausbefehl>(leererMausbefehl());
  /** Rechte Maustaste gehalten: Der Pinguin läuft dem Zeiger hinterher. */
  const rechtsUnten = useRef(false);
  const rechner = useRechner();
  const [zielPlatz, setZielPlatz] = useState(-1);
  const stick = useRef<{ id: number; x0: number; y0: number } | null>(null);
  const [stickBild, setStickBild] = useState<{ x0: number; y0: number; dx: number; dy: number } | null>(null);
  const tasten = useRef(new Set<string>());
  const steuerRef = useRef(steuer);
  steuerRef.current = steuer;
  const laeuftRef = useRef(laeuft);
  laeuftRef.current = laeuft;
  const gelesen = useRef(0);
  // Ziehen am Fähigkeitsknopf: wie ein zweiter Stick, Loslassen wirft.
  const zug = useRef<{ platz: number; x0: number; y0: number; gezogen: boolean } | null>(null);
  const naechsterGegnerRef = useRef<(f: Faehigkeit, umX?: number, umZ?: number) => Einheit | null>(() => null);
  const pfadGezeigt = useRef(false);

  /** Team = Sitz % 2: im 2 gegen 2 spielen die Sitze 0 und 2 gegen 1 und 3. */
  const team = ich % 2;
  const held = (): Held => welt.current.helden[ich]!;

  // ---- Takt: Welt weiterrechnen, Tastatur lesen -----------------------------------------------------------
  useEffect(() => {
    let rahmen = 0;
    let zuletzt = performance.now();
    const lauf = (jetzt: number): void => {
      const dt = Math.min(0.1, (jetzt - zuletzt) / 1000);
      zuletzt = jetzt;
      if (laeuftRef.current) {
        const gedrueckt = tasten.current;
        if (!stick.current) {
          const dx = (gedrueckt.has('d') || gedrueckt.has('arrowright') ? 1 : 0) - (gedrueckt.has('a') || gedrueckt.has('arrowleft') ? 1 : 0);
          const dy = (gedrueckt.has('s') || gedrueckt.has('arrowdown') ? 1 : 0) - (gedrueckt.has('w') || gedrueckt.has('arrowup') ? 1 : 0);
          const hh = welt.current.helden[ich]!;
          const e = hh.eingabe;
          const m = maus.current;
          if (dx !== 0 || dy !== 0) {
            // WASD übernimmt: Der Mausbefehl ist damit abgebrochen.
            if (m.art === 'ziel') e.zielId = -1;
            m.art = 'kein';
            const [bx, bz] = zuWelt(team, dx, dy);
            const n = Math.hypot(bx, bz) || 1;
            e.bx = bx / n;
            e.bz = bz / n;
          } else if (m.art !== 'kein') {
            if (rechtsUnten.current && m.art === 'ort' && m.da) {
              const frei = freierPunkt(m.mx, m.mz);
              m.x = frei.x;
              m.z = frei.z;
            }
            folgeMaus(welt.current, hh, m, dt);
          } else {
            e.bx = 0;
            e.bz = 0;
          }
        }
        // Zielen mit der Maus: Die Zielhilfe folgt dem Zeiger.
        const zh = zielhilfe.current;
        const m = maus.current;
        if (zh.aktiv && m.da && !zug.current) {
          zh.x = m.mx;
          zh.z = m.mz;
          zh.gezielt = true;
          if (zh.zielart === 'einheit') {
            const f = faehigkeit(welt.current.helden[ich]!, zh.platz);
            zh.ziel = (f ? naechsterGegnerRef.current(f, m.mx, m.mz) : null)?.id ?? -1;
          }
        }
        steuerRef.current.takt(dt);
      }
      rahmen = requestAnimationFrame(lauf);
    };
    rahmen = requestAnimationFrame(lauf);
    return () => cancelAnimationFrame(rahmen);
  }, [ich, welt]);

  // ---- Anzeige: zehnmal je Sekunde neu, dazu die Ansagen aus den Ereignissen --------------------------------
  useEffect(() => {
    const uhr = setInterval(() => {
      const w = welt.current;
      const neu: Ansage[] = [];
      for (const e of w.ereignisse) {
        if (e.nr <= gelesen.current) continue;
        gelesen.current = e.nr;
        const sage = (text: () => string, farbe = '#ffffff'): void => void neu.push({ nr: e.nr, text, farbe });
        if (e.art === E.heldTod) {
          const opfer = w.helden[e.a]!;
          if (e.a === ich) sage(() => (e.b === 1 ? t('brolegends.ansage.erwischt') : t('brolegends.ansage.duGefallen')), '#ff8a7a');
          else if (opfer.team === team) sage(() => tf('brolegends.ansage.gefallen', { name: opfer.name }), '#ff8a7a');
          else sage(() => (e.b === 1 ? tf('brolegends.ansage.erledigt', { name: opfer.name }) : tf('brolegends.ansage.gefallen', { name: opfer.name })), '#ffe27a');
        } else if (e.art === E.turmFall) sage(() => (e.b === team ? t('brolegends.ansage.turmWeg') : t('brolegends.ansage.turmZerstoert')), e.b === team ? '#ff8a7a' : '#ffe27a');
        else if (e.art === E.drache) sage(() => t('brolegends.ansage.drache'), '#c9b8ff');
        else if (e.art === E.monsterTod && e.a === 4) sage(() => (e.b === team ? t('brolegends.ansage.drachenfeuer') : t('brolegends.ansage.drachenfeuerGegner')), e.b === team ? '#ffe27a' : '#ff8a7a');
        else if (e.art === E.geblockt) sage(() => (e.a === ich ? t('brolegends.ansage.abgeprallt') : t('brolegends.ansage.abgepralltAnderer')), w.helden[e.a]?.team === team ? '#e8f7ff' : '#ff8a7a');
        else if (e.art === E.engel && e.a === ich) sage(() => (e.b === 0 ? t('brolegends.ansage.engel') : t('brolegends.ansage.wiederDa')), '#fff1b8');
        else if (e.art === E.engel && e.b === 0) sage(() => tf('brolegends.ansage.engelAnderer', { name: w.helden[e.a]!.name }), '#fff1b8');
        else if (e.art === E.stufe && e.a === ich && e.b > 0) sage(() => (e.b === ULT_AB[0] ? tf('brolegends.ansage.ultFrei', { n: e.b }) : e.b === ULT_AB[1] || e.b === ULT_AB[2] ? tf('brolegends.ansage.ultAusbaubar', { n: e.b }) : tf('brolegends.stufe', { n: e.b })), '#ffe27a');
      }
      if (neu.length > 0) setAnsagen((a) => [...a, ...neu].slice(-3));
      setBild((x) => x + 1);
    }, 100);
    return () => clearInterval(uhr);
  }, [ich, welt]);
  useEffect(() => {
    if (ansagen.length === 0) return;
    const uhr = setTimeout(() => setAnsagen((a) => a.slice(1)), 2600);
    return () => clearTimeout(uhr);
  }, [ansagen]);

  // Zum Start öffnet der Draft für Q von selbst (der Effekt darunter); dazu ein Satz, wohin es geht — vom Brunnen
  // aus sieht man weder Lane noch Gegner.
  // Seit dem 19.12.2026 beginnt man auf Stufe 0: erst der Satz, wohin es geht, sobald die Startwahl vorbei ist.
  const kampfLaeuft = laeuft && welt.current.startUhr <= 0;
  useEffect(() => {
    if (kampfLaeuft && !pfadGezeigt.current && held().rang.every((r) => r === 0)) {
      pfadGezeigt.current = true;
      const hatPunkt = held().punkte > 0;
      setAnsagen((x) => [...x, { nr: -1, text: () => (hatPunkt ? t('brolegends.ansage.ersteWahl') : t('brolegends.ansage.losLane')), farbe: '#ffe27a' }]);
      if (rechner) setAnsagen((x) => [...x, { nr: -2, text: () => t('brolegends.ansage.tasten'), farbe: '#e8f7ff' }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kampfLaeuft]);

  // Der Draft öffnet nicht mehr von selbst mitten im Kampf (Tom, 14.12.2026): Ein Stufenruf oben links sagt, dass ein
  // Platz frei ist, gewählt wird in der Übersicht (Tab) oder über den Knopf. Nur die allererste Wahl am Brunnen
  // öffnet von selbst. Wählt der Gastgeber, schließt das Blatt.
  useEffect(() => {
    if (!laeuft || welt.current.ausgang) return;
    const h = held();
    if (wahl >= 0) {
      if (h.kit[wahl] !== '' || h.punkte <= 0) setWahl(-1);
      return;
    }
    if (laden || ueber !== 'zu' || h.tot || h.rang.some((r) => r > 0)) return;
    // Die erste Wahl kommt jetzt auf der Lane (Stufe 1), nicht mehr am Brunnen: Sie öffnet nur von selbst, wenn
    // gerade kein gegnerischer Pinguin in der Nähe zu sehen ist — sonst ruft der Stufenruf, wie bei jeder späteren.
    const bedroht = welt.current.helden.some((g) => g.team !== team && !g.tot && sieht(welt.current, team as 0 | 1, g) && abstand(h.x, h.z, g.x, g.z) < 16);
    if (h.kit[0] === '' && lernbar(h, 0) && !bedroht && !spaeter.current.has(0) && !gewaehlt.current.has(0)) setWahl(0);
  });

  // ---- Zielen ------------------------------------------------------------------------------------------------
  const zielEnde = useCallback(() => {
    zielhilfe.current.aktiv = false;
    setZielPlatz(-1);
  }, []);

  /** Der Gegner, den eine Fähigkeit von selbst nähme: der Pinguin in Reichweite, sonst der Nächste. */
  const naechsterGegner = (f: Faehigkeit, umX?: number, umZ?: number): Einheit | null => {
    const h = held();
    let best: Einheit | null = null;
    let bestD = Infinity;
    for (const e of ziele(welt.current, team as 0 | 1, false)) {
      if (istBau(e) || istMauer(e)) continue;
      if (abstand(h.x, h.z, e.x, e.z) > f.reichweite + e.r + 1) continue;
      // Ein Monster, das friedlich in seinem Lager sitzt, ist kein Vorschlag: Sonst flog der Blitz von der Lane
      // aus quer in den Dschungel zum Yeti. Angeschlagen oder nah dran zählt es.
      if (umX === undefined && istMonster(e) && e.hp >= e.maxHp && abstand(h.x, h.z, e.x, e.z) > 7) continue;
      const d = umX === undefined ? abstand(h.x, h.z, e.x, e.z) - (istHeld(e) ? 100 : 0) : abstand(umX, umZ!, e.x, e.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  };

  naechsterGegnerRef.current = naechsterGegner;

  const wirf = (platz: number, ziel: Zielangabe): void => {
    if (platz === PLATZ_POSTEN) steuerRef.current.stellePosten(ziel.x, ziel.z);
    else steuerRef.current.wirke(platz, ziel);
    zielEnde();
  };

  /** Zielhilfe für einen Platz öffnen, mit einem sinnvollen Vorschlag (nächster Gegner, sonst Blickrichtung). */
  const zielAuf = (platz: number): Faehigkeit | null => {
    const h = held();
    const f = faehigkeit(h, platz);
    if (!f || !wurfBereit(h, platz)) return null;
    const vorschlag = naechsterGegner(f);
    const z = zielhilfe.current;
    z.aktiv = true;
    z.platz = platz;
    z.zielart = f.zielart;
    z.reichweite = f.reichweite;
    z.radius = f.radius;
    z.id = f.id;
    z.ziel = vorschlag?.id ?? -1;
    z.x = vorschlag ? vorschlag.x : h.x + Math.sin(h.rich) * f.reichweite * 0.7;
    z.z = vorschlag ? vorschlag.z : h.z + Math.cos(h.rich) * f.reichweite * 0.7;
    z.gezielt = true;
    // Mit der Maus zielt der Zeiger: Der Vorschlag gilt nur, solange die Maus noch nicht über dem Feld war.
    const m = maus.current;
    if (m.da) {
      z.x = m.mx;
      z.z = m.mz;
      if (f.zielart === 'einheit') z.ziel = naechsterGegner(f, m.mx, m.mz)?.id ?? -1;
    }
    setZielPlatz(platz);
    return f;
  };

  /**
   * Einen Wachposten stellen. Am Handy ein paar Meter voraus, wohin der Pinguin schaut; mit der Maus öffnet sich
   * die Zielhilfe, und der Linksklick stellt ihn hin (ein zweiter Druck auf die Taste stellt ihn unter den Zeiger).
   */
  const stellePosten = (): void => {
    const h = held();
    if (!laeuftRef.current || h.tot || h.posten <= 0) return;
    klang.tipp();
    const m = maus.current;
    const z = zielhilfe.current;
    if (!m.da) {
      steuerRef.current.stellePosten(h.x + Math.sin(h.rich) * 4, h.z + Math.cos(h.rich) * 4);
      return;
    }
    if (z.aktiv && z.platz === PLATZ_POSTEN) {
      wirf(PLATZ_POSTEN, { x: m.mx, z: m.mz, id: -1 });
      return;
    }
    z.aktiv = true;
    z.platz = PLATZ_POSTEN;
    z.zielart = 'punkt';
    z.reichweite = POSTEN.weite;
    z.radius = 1;
    z.id = 'posten';
    z.ziel = -1;
    z.x = m.mx;
    z.z = m.mz;
    z.gezielt = true;
    setZielPlatz(PLATZ_POSTEN);
  };

  /** Darf auf diesen Platz gerade ein Punkt? (Die Ult erst ab Stufe 5, ihre Ränge 2 und 3 ab 7 und 9.) */
  const lernbar = (h: Held, platz: number): boolean => h.punkte > 0 && h.rang[platz]! < RANG_MAX && h.stufe >= rangAb(platz, h.rang[platz]!);

  /** Draft: die Wahl abschicken. Der Platz öffnet danach nicht noch einmal von selbst (der Gast wartet auf den Funk). */
  const waehle = (platz: number, id: string): void => {
    klang.tipp();
    gewaehlt.current.add(platz);
    steuerRef.current.waehle(platz, id);
    setWahl(-1);
  };
  const legeWeg = (): void => {
    if (wahlRef.current >= 0) spaeter.current.add(wahlRef.current);
    setWahl(-1);
  };

  /** Shift + Taste (oder das Plus am Knopf): einen Punkt auf diesen Platz setzen — auf einen leeren öffnet der Draft. */
  const lerneTaste = (platz: number): void => {
    const h = held();
    if (!laeuftRef.current || !lernbar(h, platz)) return;
    klang.tipp();
    if (h.kit[platz] === '') {
      setWahl(platz);
      return;
    }
    // Vor `lerne` gelesen: Wer die Welt selbst rechnet, hat danach schon den neuen Rang — die Ansage nannte sonst einen zu viel.
    const neuerRang = h.rang[platz]! + 1;
    steuerRef.current.lerne(platz);
    const f = faehigkeit(h, platz);
    if (f) setAnsagen((x) => [...x, { nr: -100 - Math.round(performance.now()), text: () => tf('brolegends.ansage.rang', { name: f.name, n: neuerRang }), farbe: '#ffe27a' }].slice(-3));
  };

  /** Taste 1 bis 4 oder ein Tipp auf die Leiste: das Meisterstück auf diesem Platz auslösen. */
  const nutzeTaste = (nr: number): void => {
    const h = held();
    if (!laeuftRef.current) return;
    const platz = meisterPlaetze(h.tasche)[nr];
    const a = platz === undefined ? undefined : GEGENSTAENDE[h.tasche[platz]!]?.aktiv;
    if (!a || platz === undefined) return;
    // Der Engel geht nur im Fenster nach dem tödlichen Treffer, alles andere nur, wer steht.
    if (a.art === 'engel' ? h.engelUhr <= 0 : h.tot || h.engelUhr > 0 || (h.aktivAbkling[platz] ?? 0) > 0) return;
    klang.tipp();
    steuerRef.current.nutze(nr);
  };

  const knopfTipp = (platz: number): void => {
    const h = held();
    if (!laeuft || h.tot) return;
    klang.tipp();
    // Noch nicht gewählt: Der Tipp öffnet den Draft, wenn ein Punkt da ist.
    if (h.rang[platz]! === 0) {
      if (lernbar(h, platz)) {
        if (h.kit[platz] === '') setWahl(platz);
        else steuerRef.current.lerne(platz);
      }
      return;
    }
    const z = zielhilfe.current;
    // Zweiter Tipp auf denselben Knopf: mit dem Vorschlag werfen.
    if (z.aktiv && z.platz === platz) {
      if (z.zielart === 'einheit' && z.ziel < 0) zielEnde();
      else wirf(platz, { x: z.x, z: z.z, id: z.ziel });
      return;
    }
    // Rutscht schon: Der Knopf lässt aufstehen.
    if (faehigkeit(h, platz)?.id === 'rutscher' && h.rutschUhr > 0) {
      wirf(platz, { x: h.x, z: h.z, id: -1 });
      return;
    }
    // Eisloch schon offen: Der Knopf springt zurück, ohne Zielhilfe.
    if (faehigkeit(h, platz)?.id === 'eisloch' && h.ankerUhr > 0 && wurfBereit(h, platz)) {
      wirf(platz, { x: h.x, z: h.z, id: -1 });
      return;
    }
    const f = zielAuf(platz);
    if (f?.zielart === 'sofort') wirf(platz, { x: h.x, z: h.z, id: -1 });
  };

  /** Rechtsklick (oder Tipp) auf die Minikarte: dorthin laufen, auch weit außerhalb des Bildes (Tom, 14.12.2026). */
  const laufeNach = useCallback(
    (x: number, z: number) => {
      const h = welt.current.helden[ich]!;
      if (!laeuftRef.current || h.tot) return;
      klangWecken();
      zielEnde();
      const m = maus.current;
      const frei = freierPunkt(x, z);
      m.art = 'ort';
      m.x = frei.x;
      m.z = frei.z;
      m.nr += 1;
      m.fest = 0;
      m.steht = false;
      m.lx = h.x;
      m.lz = h.z;
      h.eingabe.zielId = -1;
      rechtsUnten.current = false;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ich, welt],
  );

  /**
   * Ein Tipp ins Feld: mit offener Zielhilfe wird geworfen, sonst ein Gegner fürs Angreifen vorgemerkt.
   * Mit der Maus (Tom, 09.12.2026): Linksklick visiert Vasallen und Gegner an — der Pinguin setzt nach und bleibt
   * dran —, Rechtsklick schickt ihn an den Ort; ein Rechtsklick auf einen Gegner greift ihn ebenfalls an.
   */
  const bodenTipp = useCallback(
    (x: number, z: number, taste = 0, mitMaus = false) => {
      const w = welt.current;
      const h = w.helden[ich]!;
      if (!laeuftRef.current || h.tot) return;
      klangWecken();
      const zh = zielhilfe.current;
      const m = maus.current;
      if (mitMaus && taste !== 0 && taste !== 2) return;
      if (mitMaus && taste === 2) {
        // Rechtsklick beim Zielen bricht das Zielen ab, sonst nichts.
        if (zh.aktiv) {
          zielEnde();
          return;
        }
        let nah: Einheit | null = null;
        let nahD = 0.9;
        for (const e of ziele(w, team as 0 | 1, true)) {
          const d = abstand(x, z, e.x, e.z) - e.r;
          if (d < nahD) {
            nahD = d;
            nah = e;
          }
        }
        m.nr += 1;
        m.fest = 0;
        m.steht = false;
        m.lx = h.x;
        m.lz = h.z;
        if (nah) {
          m.art = 'ziel';
          m.id = nah.id;
        } else {
          const frei = freierPunkt(x, z);
          m.art = 'ort';
          m.x = frei.x;
          m.z = frei.z;
          h.eingabe.zielId = -1;
          rechtsUnten.current = true;
        }
        return;
      }
      if (zh.aktiv) {
        if (zh.platz === PLATZ_POSTEN) {
          wirf(PLATZ_POSTEN, { x, z, id: -1 });
          return;
        }
        if (zh.zielart === 'einheit') {
          const f = faehigkeit(h, zh.platz);
          const e = f ? naechsterGegner(f, x, z) : null;
          // Nur ein Tipp nahe an einem leuchtenden Gegner zählt; daneben getippt bleibt die Zielhilfe offen.
          if (e && abstand(x, z, e.x, e.z) < e.r + 2.5) wirf(zh.platz, { x: e.x, z: e.z, id: e.id });
          return;
        }
        wirf(zh.platz, { x, z, id: -1 });
        return;
      }
      let best: Einheit | null = null;
      let bestD = mitMaus ? 1.6 : 2.8;
      for (const e of ziele(w, team as 0 | 1, true)) {
        const d = abstand(x, z, e.x, e.z) - e.r;
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
      if (mitMaus) {
        // Daneben geklickt: Das alte Ziel bleibt.
        if (!best) return;
        m.art = 'ziel';
        m.id = best.id;
        m.nr += 1;
        m.fest = 0;
        m.steht = false;
        h.eingabe.zielId = best.id;
        return;
      }
      h.eingabe.zielId = best?.id ?? -1;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ich, welt],
  );

  const knopfRunter = (platz: number, e: React.PointerEvent): void => {
    klangWecken();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    zug.current = { platz, x0: e.clientX, y0: e.clientY, gezogen: false };
  };
  const knopfZug = (e: React.PointerEvent): void => {
    const g = zug.current;
    if (!g) return;
    const dx = e.clientX - g.x0;
    const dy = e.clientY - g.y0;
    const d = Math.hypot(dx, dy);
    if (!g.gezogen) {
      if (d < ZIEH_AB) return;
      // Mit offenem Eisloch gibt es nichts zu zielen: Loslassen springt zurück (knopfTipp).
      const hh = held();
      if (faehigkeit(hh, g.platz)?.id === 'eisloch' && hh.ankerUhr > 0) return;
      if (hh.rutschUhr > 0) return;
      const f = zielAuf(g.platz);
      if (!f || f.zielart === 'sofort') {
        zug.current = null;
        if (f) zielEnde();
        return;
      }
      g.gezogen = true;
    }
    const h = held();
    const z = zielhilfe.current;
    const [wx, wz] = zuWelt(team, dx / (d || 1), dy / (d || 1));
    const weit = Math.min(1, d / ZIEH_VOLL) * z.reichweite;
    z.x = h.x + wx * weit;
    z.z = h.z + wz * weit;
    if (z.zielart === 'einheit') {
      const f = faehigkeit(h, g.platz);
      z.ziel = (f ? naechsterGegner(f, z.x, z.z) : null)?.id ?? -1;
    }
  };
  const knopfHoch = (platz: number): void => {
    const g = zug.current;
    zug.current = null;
    if (!g || !g.gezogen) {
      knopfTipp(platz);
      return;
    }
    const z = zielhilfe.current;
    if (z.zielart === 'einheit' && z.ziel < 0) zielEnde();
    else wirf(platz, { x: z.x, z: z.z, id: z.ziel });
  };

  // ---- Stick -------------------------------------------------------------------------------------------------
  const stickRunter = (e: React.PointerEvent): void => {
    klangWecken();
    if (stick.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    stick.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
    setStickBild({ x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 });
  };
  const stickZug = (e: React.PointerEvent): void => {
    const s = stick.current;
    if (!s || s.id !== e.pointerId) return;
    let dx = e.clientX - s.x0;
    let dy = e.clientY - s.y0;
    const d = Math.hypot(dx, dy);
    if (d > STICK_RADIUS) {
      dx = (dx / d) * STICK_RADIUS;
      dy = (dy / d) * STICK_RADIUS;
    }
    const [bx, bz] = zuWelt(team, dx / STICK_RADIUS, dy / STICK_RADIUS);
    const ein = held().eingabe;
    ein.bx = bx;
    ein.bz = bz;
    // Wer losläuft, gibt das vorgemerkte Ziel auf.
    if (d > 20) ein.zielId = -1;
    setStickBild({ x0: s.x0, y0: s.y0, dx, dy });
  };
  const stickHoch = (e: React.PointerEvent): void => {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null;
    const ein = held().eingabe;
    ein.bx = 0;
    ein.bz = 0;
    setStickBild(null);
  };

  // ---- Tastatur (Rechner): WASD läuft, Q/E/F/R machen eine Fähigkeit bereit, Shift + Q/E/F/R setzt einen Punkt,
  // 1–4 lösen ein Meisterstück aus, 5 Wachposten, B Händler, Tab (gehalten) die Übersicht ---
  useEffect(() => {
    const runter = (e: KeyboardEvent): void => {
      const k = e.key.toLowerCase();
      // Tab gehört dem Spiel, sonst springt der Fokus durch die Knöpfe.
      if (k === 'tab') {
        e.preventDefault();
        if (e.repeat) return;
        if (ueberRef.current === 'zu') setUeber('tab');
        else if (ueberRef.current === 'klick') setUeber('zu');
        return;
      }
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      tasten.current.add(k);
      if (k === ' ') {
        e.preventDefault();
        held().eingabe.angriff = true;
      }
      // Offener Draft: 1, 2, 3 wählen, Esc legt ihn weg. Laufen geht weiter, Fähigkeiten nicht.
      if (wahlRef.current >= 0) {
        const p = wahlRef.current;
        const i = k === '1' ? 0 : k === '2' ? 1 : k === '3' ? 2 : -1;
        const h = held();
        const id = i >= 0 ? angebot(welt.current.saat, h.sitz, p, h.kit)[i] : undefined;
        if (id) waehle(p, id);
        if (k === 'escape') legeWeg();
        return;
      }
      // Shift mit der Taste: einen Punkt setzen (ausbauen) — Shift + Taste liefert manchmal den Großbuchstaben.
      const platz = k === 'q' ? 0 : k === 'e' ? 1 : k === 'f' ? 2 : k === 'r' ? 3 : -1;
      if (platz >= 0) {
        if (e.shiftKey) lerneTaste(platz);
        else if (ueberRef.current === 'zu') knopfTipp(platz);
      }
      // Übersicht offen mit freiem Platz: 1, 2, 3 wählen im Draft unten.
      const nr = k === '1' ? 0 : k === '2' ? 1 : k === '3' ? 2 : k === '4' ? 3 : -1;
      if (ueberRef.current !== 'zu' && draftRef.current >= 0) {
        const p = draftRef.current;
        const h = held();
        const id = nr >= 0 && nr < 3 ? angebot(welt.current.saat, h.sitz, p, h.kit)[nr] : undefined;
        if (id) waehle(p, id);
      } else if (nr >= 0) nutzeTaste(nr);
      if (k === 'b') setLaden((x) => !x);
      if (k === '5') stellePosten();
      if (k === 'i' || k === 'p') setUeber((x) => (x === 'zu' ? 'klick' : 'zu'));
      if (k === 'escape') {
        zielEnde();
        setWahl(-1);
        setLaden(false);
        setUeber('zu');
      }
    };
    const hoch = (e: KeyboardEvent): void => {
      const k = e.key.toLowerCase();
      tasten.current.delete(k);
      if (k === ' ') held().eingabe.angriff = false;
      if (k === 'tab' && ueberRef.current === 'tab') setUeber('zu');
    };
    // Fenster verliert den Blick (Alt-Tab): Sonst läuft der Pinguin mit „klebender" Taste weiter.
    const los = (): void => {
      tasten.current.clear();
      rechtsUnten.current = false;
      held().eingabe.angriff = false;
      if (ueberRef.current === 'tab') setUeber('zu');
    };
    const mausHoch = (e: PointerEvent): void => {
      if (e.button === 2) rechtsUnten.current = false;
    };
    window.addEventListener('keydown', runter);
    window.addEventListener('keyup', hoch);
    window.addEventListener('blur', los);
    window.addEventListener('pointerup', mausHoch);
    return () => {
      window.removeEventListener('keydown', runter);
      window.removeEventListener('keyup', hoch);
      window.removeEventListener('blur', los);
      window.removeEventListener('pointerup', mausHoch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laeuft]);

  // ---- Bild --------------------------------------------------------------------------------------------------
  const w = welt.current;
  const h = held();
  const gegnerListe = w.helden.filter((x) => x.team !== team);
  const zuViert = w.helden.length > 2;
  const offen = ladenOffen(h);
  // Der Laden funkelt, sobald das Geld für irgendeinen Gegenstand reicht (Bauteile in der Tasche zählen mit).
  const kaufbar =
    offen &&
    GEGENSTAENDE.some((_, nr) => {
      const plan = kaufPlan(h.tasche, nr);
      return !!plan && plan.platz && h.muenzen >= plan.preis;
    });
  // Im Busch und von keinem Gegner gesehen: Das soll man wissen.
  const versteckt = !h.tot && buschBei(h.x, h.z) >= 0 && !w.gesehen[1 - team]!.has(h.id);
  const meine = zustaende(h);
  const kannLernen = (platz: number): boolean => lernbar(h, platz);
  const engel = hatPassiv(h.tasche, 'zweitesLeben');
  // Die Meisterstücke auf 1 bis 4 (Tom, 14.12.2026), in der Reihenfolge der Tasche.
  const stuecke = meisterPlaetze(h.tasche).map((platz, nr) => ({ platz, nr, g: GEGENSTAENDE[h.tasche[platz]!]! }));
  const engelNr = stuecke.find((x) => x.g.aktiv?.art === 'engel')?.nr ?? -1;
  // Ein freier Platz mit Punkt: Er wartet in der Übersicht auf die Wahl, oben links ruft es danach.
  const draftPlatz = h.tot && !laeuft ? -1 : (ALLE_PLAETZE.find((p) => h.kit[p] === '' && kannLernen(p) && !gewaehlt.current.has(p)) ?? -1);
  draftRef.current = draftPlatz;
  const ausbaubar = ALLE_PLAETZE.some((p) => h.kit[p] !== '' && kannLernen(p));
  const auto = autoVon(h);
  // Startwahl: Solange sie läuft, steht die Welt. Die Frist zählt nur, wenn jemand wartet (online) — allein steht sie.
  const startwahl = laeuft && !w.ausgang && w.startUhr > 0;

  return (
    <div className={stil.spiel} data-rechner={rechner ? '' : undefined} data-zielt={zielPlatz >= 0 ? '' : undefined} onContextMenu={(e) => e.preventDefault()}>
      <Suspense fallback={null}>
        <Buehne welt={welt} ich={ich} zielhilfe={zielhilfe} maus={maus} onBoden={bodenTipp} {...(onGeladen ? { onGeladen } : {})} />
      </Suspense>

      {/* Kopf: Kills, Zeit, Stufen */}
      <div className={stil.kopf}>
        <span className={stil.seite} style={{ color: TEAMFARBE[team as 0 | 1] }}>
          <b>{teamKills(w, team)}</b>
          <small>{tf('brolegends.spiel.stufe', { name: zuViert ? t('brolegends.team.dein') : h.name, n: h.stufe })}</small>
        </span>
        <span className={stil.uhr}>
          {zeit(w.zeit)}
          <small>{tf('brolegends.spiel.bis', { n: w.killZiel })}</small>
        </span>
        <span className={stil.seite} style={{ color: TEAMFARBE[(1 - team) as 0 | 1] }}>
          <b>{teamKills(w, 1 - team)}</b>
          <small>{zuViert ? t('brolegends.gegner') : tf('brolegends.spiel.stufe', { name: gegnerListe[0]!.name, n: gegnerListe[0]!.stufe })}</small>
        </span>
      </div>

      {/* Infokarte: immer zu sehen, was der Gegner hat (Tom, 08.12.2026): Elemente, Fähigkeiten, Tasche. Antippen zeigt alles im Ganzen. */}
      <button type="button" className={stil.gegner} data-vier={zuViert ? '' : undefined} onClick={() => setUeber('klick')} aria-label={t('brolegends.spiel.gegnerkarte')}>
        {gegnerListe.map((gegner) => (
          <span key={gegner.sitz} className={stil.gegnerblock} data-tot={gegner.tot ? '' : undefined}>
            <span className={stil.gegnerlp}>
              <i style={{ width: `${(Math.max(0, gegner.hp) / gegner.maxHp) * 100}%` }} />
            </span>
            <span className={stil.gegnerzeile}>
              {zuViert && (
                <small>
                  {gegner.name} {gegner.stufe}
                </small>
              )}
              <Elementzaehler kit={gegner.kit} tasche={gegner.tasche} auto={gegner.auto} klein />
              {ALLE_PLAETZE.map((platz) => {
                const f = faehigkeit(gegner, platz);
                const rang = gegner.rang[platz]!;
                if (!f) return null;
                return (
                  <em key={platz} data-leer={rang > 0 ? undefined : ''} data-ab={rang > 0 && gegner.abkling[platz]! > 0 ? '' : undefined}>
                    <Zeichen name={f.id} farbe={f.farbe} />
                    {rang > 0 && <sub>{rang}</sub>}
                  </em>
                );
              })}
              <u />
              {gegner.tasche.map((nr, i) => {
                const g = GEGENSTAENDE[nr];
                return g ? (
                  <em key={i} title={g.name}>
                    <Zeichen name={g.id} />
                  </em>
                ) : null;
              })}
              {!zuViert && gegner.tasche.every((x) => x < 0) && <small>{t('brolegends.spiel.nichtsGekauft')}</small>}
              {!gegner.tot && zustaende(gegner).map((z) => <Zustandsmarke key={z} z={z} dauer={zustandUhr(gegner, z)} />)}
            </span>
          </span>
        ))}
      </button>

      <Minikarte welt={welt} team={team} ich={ich} gross={rechner} maus={maus} onZiel={laufeNach} />

      {/* Stufenruf (Tom, 14.12.2026): Ein Punkt ist frei — gewählt wird, wann man will. */}
      {laeuft && !w.ausgang && h.punkte > 0 && (draftPlatz >= 0 || ausbaubar) && ueber === 'zu' && (
        <button type="button" className={stil.stufenruf} data-neu={draftPlatz >= 0 ? '' : undefined} onClick={() => setUeber('klick')}>
          <b>{draftPlatz >= 0 ? (draftPlatz === 3 ? t('brolegends.ruf.ult') : t('brolegends.ruf.neu')) : t('brolegends.ruf.punkt')}</b>
          <small>{rechner ? (draftPlatz >= 0 ? t('brolegends.ruf.tab') : t('brolegends.ruf.shift')) : t('brolegends.ruf.antippen')}</small>
        </button>
      )}

      <div className={stil.ansagen} aria-live="polite">
        {ansagen.map((a) => (
          <p key={a.nr} style={{ color: a.farbe }}>
            {a.text()}
          </p>
        ))}
      </div>

      {laeuft && !w.ausgang && (
        <>
          {/* Stickfläche: die linke untere Ecke; der Stick entsteht, wo der Daumen aufsetzt. */}
          <div className={stil.stickfeld} data-ziel={zielPlatz >= 0 ? '' : undefined} onPointerDown={stickRunter} onPointerMove={stickZug} onPointerUp={stickHoch} onPointerCancel={stickHoch}>
            {!stickBild && <span className={stil.stickruhe} />}
          </div>
          {stickBild && (
            <div className={stil.stick} style={{ left: stickBild.x0, top: stickBild.y0 }}>
              <span style={{ transform: `translate(${stickBild.dx}px, ${stickBild.dy}px)` }} />
            </div>
          )}

          {/* Die vier Fähigkeiten rechts auf halber Höhe, die Ult oben. Ein leerer Platz öffnet den Draft. */}
          <div className={stil.plaetze}>
            {KNOPF_REIHE.map((platz) => {
              const f = faehigkeit(h, platz);
              if (!f) {
                const zu = h.stufe < rangAb(platz, 0);
                const geht = kannLernen(platz);
                return (
                  <div key={platz} className={stil.platz} data-platz={platz}>
                    <button
                      type="button"
                      className={stil.knopf}
                      data-platz={platz}
                      data-leer=""
                      data-wahl={geht ? '' : undefined}
                      aria-label={geht ? tf('brolegends.platz.waehlen', { taste: PLATZ_TASTE[platz]! }) : tf('brolegends.platz.frei', { taste: PLATZ_TASTE[platz]! })}
                      title={rechner ? (zu ? tf('brolegends.platz.freiAb', { taste: PLATZ_TASTE[platz]!, n: rangAb(platz, 0) }) : tf('brolegends.platz.freiPunkt', { taste: PLATZ_TASTE[platz]! })) : undefined}
                      onClick={() => {
                        if (!geht) return;
                        klang.tipp();
                        setWahl(platz);
                      }}
                    >
                      {rechner && <kbd className={stil.taste}>{PLATZ_TASTE[platz]}</kbd>}
                      <span className={stil.zeichen}>
                        <b className={stil.leerbuchstabe}>{geht ? '+' : PLATZ_TASTE[platz]}</b>
                      </span>
                      {zu && <span className={stil.schloss}>{tf('brolegends.spiel.stufeKurz', { n: rangAb(platz, 0) })}</span>}
                    </button>
                  </div>
                );
              }
              const element = elementVon(f.id);
              const rang = h.rang[platz]!;
              const gelernt = rang > 0;
              const zu = !gelernt && h.stufe < rangAb(platz, 0);
              const ab = h.abkling[platz]!;
              // Fähigkeitstempo aus dem Laden kürzt die Abklingzeit: Der Kreis muss mit derselben Länge rechnen.
              const gesamt = abklingFuer(h, platz, f.abkling[Math.max(0, rang - 1)]!);
              return (
                <div key={platz} className={stil.platz} data-platz={platz}>
                  <button
                    type="button"
                    className={stil.knopf}
                    data-platz={platz}
                    data-an={zielPlatz === platz ? '' : undefined}
                    data-leer={gelernt ? undefined : ''}
                    data-bereit={gelernt && ab <= 0 && !h.tot ? '' : undefined}
                    data-wirkt={h.wirkPlatz === platz && !h.tot ? '' : undefined}
                    aria-label={gelernt ? f.name : tf('brolegends.platz.nichtGelernt', { name: f.name })}
                    title={rechner ? tf('brolegends.platz.tipp', { name: f.name, taste: PLATZ_TASTE[platz]!, text: beschreibe(f, Math.max(1, rang)), zeit: wirkzeitWort(f) }) : undefined}
                    style={{ '--farbe': element ? ELEMENTE[element].farbe : f.farbe } as React.CSSProperties}
                    onPointerDown={(e) => knopfRunter(platz, e)}
                    onPointerMove={knopfZug}
                    onPointerUp={() => knopfHoch(platz)}
                    onPointerCancel={() => {
                      zug.current = null;
                      zielEnde();
                    }}
                  >
                    {rechner && <kbd className={stil.taste}>{PLATZ_TASTE[platz]}</kbd>}
                    <span className={stil.zeichen}>
                      <Zeichen name={f.id} farbe={f.farbe} />
                    </span>
                    {gelernt && ab > 0 && (
                      <span className={stil.abkling} style={{ background: `conic-gradient(rgba(6,14,26,0.78) ${(ab / gesamt) * 360}deg, transparent 0)` }}>
                        {ab >= 1 ? Math.ceil(ab) : zehntel(ab)}
                      </span>
                    )}
                    {f.id === 'eisloch' && h.ankerUhr > 0 && ab <= 0 && <span className={stil.zurueckmarke}><Zeichen name="zurueck" /> {Math.ceil(h.ankerUhr)}</span>}
                    {zu ? (
                      <span className={stil.schloss}>{tf('brolegends.spiel.stufeKurz', { n: rangAb(platz, 0) })}</span>
                    ) : (
                      <span className={stil.rang}>
                        {Array.from({ length: RANG_MAX }, (_, i) => (
                          <i key={i} data-an={i < rang ? '' : undefined} />
                        ))}
                      </span>
                    )}
                  </button>
                  {kannLernen(platz) && (
                    <button
                      type="button"
                      className={stil.plus}
                      aria-label={gelernt ? tf('brolegends.platz.ausbauen', { name: f.name }) : tf('brolegends.platz.lernen', { name: f.name })}
                      onClick={() => lerneTaste(platz)}
                    >
                      +
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Angriff unten rechts: halten = angreifen */}
          <button
            type="button"
            className={stil.angriff}
            aria-label={auto ? tf('brolegends.spiel.angreifenAuto', { name: auto.name, kurz: auto.kurz }) : t('brolegends.spiel.angreifen')}
            style={auto ? { borderColor: ELEMENTE[auto.element].farbe } : undefined}
            onPointerDown={(e) => {
              klangWecken();
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              h.eingabe.angriff = true;
            }}
            onPointerUp={() => (h.eingabe.angriff = false)}
            onPointerCancel={() => (h.eingabe.angriff = false)}
          >
            {auto ? (
              <span className={autoStil.imknopf}>
                <Siegel gruppe="faehigkeiten" name={auto.id} farbe={ELEMENTE[auto.element].farbe} groesse={52} form="rund" />
              </span>
            ) : (
              <Zeichen name="schwerter" />
            )}
            <small>{t('brolegends.spiel.halten')}</small>
          </button>
          {/* Am Rechner gibt es keinen Angriffsknopf: Dort zeigt eine kleine Marke über der Leiste den Auto-Angriff. */}
          {rechner && auto && (
            <span className={autoStil.marke} style={{ '--farbe': ELEMENTE[auto.element].farbe } as React.CSSProperties} title={tf('brolegends.spiel.autoTipp', { name: auto.name, el: ELEMENTE[auto.element].name, text: auto.text, schaden: Math.round(heldSchaden(h)), takt: taktWort(auto), weite: weiteWort(auto) })}>
              <Siegel gruppe="faehigkeiten" name={auto.id} farbe={ELEMENTE[auto.element].farbe} groesse={30} form="rund" />
              <span>
                {auto.name}
                <small>{tf('brolegends.spiel.auto', { el: ELEMENTE[auto.element].name })}</small>
              </span>
            </span>
          )}

          <button type="button" className={stil.pfadknopf} data-punkte={h.punkte > 0 && (draftPlatz >= 0 || ausbaubar) ? '' : undefined} onClick={() => setUeber((x) => (x === 'zu' ? 'klick' : 'zu'))}>
            {rechner && <kbd className={stil.taste}>Tab</kbd>}
            {!rechner && draftPlatz >= 0 ? t('brolegends.spiel.neueFaehigkeit') : t('brolegends.uebersicht')}
          </button>
          {/* Wachposten: stellt einen ein paar Meter voraus. Nur zu sehen, wenn einer in der Tasche ist. */}
          {h.posten > 0 && (
            <button type="button" className={stil.postenknopf} data-an={zielPlatz === PLATZ_POSTEN ? '' : undefined} onClick={stellePosten} aria-label={tf('brolegends.spiel.posten', { n: h.posten })}>
              {rechner && <kbd className={stil.taste}>5</kbd>}
              <Zeichen name="auge" />
              <small>{h.posten}</small>
            </button>
          )}
          <button type="button" className={stil.ladenknopf} data-kaufbar={kaufbar ? '' : undefined} data-offen={offen ? '' : undefined} onClick={() => setLaden(true)} aria-label={tf('brolegends.spiel.laden', { n: Math.floor(h.muenzen) })}>
            {rechner && <kbd className={stil.taste}>B</kbd>}
            <Zeichen name="muenze" /> {Math.floor(h.muenzen)}
          </button>

          {/* Die Mitte unten: Rückkehr, Engelruf, Abbrechen, Meisterstücke und Leben. Der Rahmen zählt nur am Handy im Querformat —
              dort stapelt er sie, statt dass jedes für sich in eine Höhe greift, die es dort nicht gibt. Sonst ist
              er `display: contents`, und jedes Teil steht wie eh und je an seinem eigenen Ort. */}
          <div className={stil.mitte} data-ruf={h.engelUhr > 0 && engelNr >= 0 ? 'engel' : zielPlatz >= 0 ? 'ziel' : undefined}>
            {h.tot && (
              <div className={stil.tot}>
                <b>{Math.ceil(h.wiederUhr)}</b>
                {t('brolegends.spiel.tot')}
              </div>
            )}

            {/* Das Inventar (Tom, 14.12.2026): am Rechner unten links immer alle sechs Fächer in der Reihenfolge der Tasche,
                die Meisterstücke tragen ihre Taste 1 bis 4. Am Handy nur die Meisterstücke über der Lebensleiste.
                Tippen löst aus; ohne Auslöser (etwa Glutfoliant) steht das Stück nur da. */}
            {(stuecke.length > 0 || rechner) && (
              <div className={stil.stuecke}>
                {h.tasche.map((tnr, platz) => {
                  const g = GEGENSTAENDE[tnr];
                  const nr = stuecke.findIndex((x) => x.platz === platz);
                  if (!g || nr < 0) {
                    return (
                      <span key={platz} className={stil.stueck} data-grund="" data-leer={g ? undefined : ''} title={rechner && g ? g.name : undefined}>
                        {g && <Siegel gruppe="gegenstaende" name={g.id} groesse={rechner ? 38 : 30} />}
                      </span>
                    );
                  }
                  const a = g.aktiv;
                  const ab = h.aktivAbkling[platz] ?? 0;
                  const engelZu = a?.art === 'engel' && h.engelAbkling > 0;
                  const rest = a?.art === 'engel' ? h.engelAbkling : ab;
                  const bereit = !!a && rest <= 0 && !h.tot && (a.art !== 'engel' || h.engelUhr > 0);
                  return (
                    <button
                      key={platz}
                      type="button"
                      className={stil.stueck}
                      data-aktiv={a ? '' : undefined}
                      data-bereit={bereit ? '' : undefined}
                      data-wartet={a?.art === 'engel' && h.engelUhr <= 0 && !engelZu ? '' : undefined}
                      aria-label={a ? tf('brolegends.wertMit', { name: g.name, wert: a.name }) : g.name}
                      title={rechner ? (a ? tf('brolegends.stueck.tipp', { name: g.name, taste: nr + 1, aktiv: a.name, text: a.text }) : tf('brolegends.stueck.passiv', { name: g.name })) : undefined}
                      onClick={() => nutzeTaste(nr)}
                    >
                      {rechner && <kbd className={stil.taste}>{nr + 1}</kbd>}
                      <Siegel gruppe="gegenstaende" name={g.id} groesse={rechner ? 40 : 34} matt={!a} />
                      {a && rest > 0 && (
                        <span className={stil.abkling} style={{ background: `conic-gradient(rgba(6,14,26,0.78) ${(rest / a.abkling) * 360}deg, transparent 0)` }}>
                          {Math.ceil(rest)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Vom Engel aufgefangen: drei Sekunden, um ihn zu rufen (Tom, 14.12.2026). */}
            {h.engelUhr > 0 && engelNr >= 0 && (
              <button type="button" className={stil.engelruf} onClick={() => nutzeTaste(engelNr)}>
                <Siegel gruppe="gegenstaende" name="engel" groesse={54} lebendig />
                <span>
                  {rechner ? tf('brolegends.engel.rufenTaste', { taste: engelNr + 1 }) : t('brolegends.engel.rufen')}
                  <small>{tf('brolegends.kern.sekunden', { n: zehntel(h.engelUhr) })}</small>
                </span>
              </button>
            )}

            {zielPlatz >= 0 && (
              <button type="button" className={stil.abbruch} onClick={zielEnde}>
                ✕ {rechner ? t('brolegends.spiel.abbrechenEsc') : t('brolegends.spiel.abbrechen')}
              </button>
            )}

            {/* Leben, Erfahrung, Stärkungen */}
            <div className={stil.leben}>
              <span className={stil.stufe}>{h.stufe}</span>
              <div>
                <div className={stil.lp}>
                  <i style={{ width: `${(Math.max(0, h.hp) / h.maxHp) * 100}%` }} />
                  {h.schild > 0 && <u style={{ width: `${Math.min(100, (h.schild / h.maxHp) * 100)}%` }} />}
                  <span>
                    {Math.max(0, Math.round(h.hp))} / {h.maxHp}
                  </span>
                </div>
                <div className={stil.xp}>
                  <i style={{ width: `${h.stufe >= STUFE_MAX ? 100 : (h.xp / xpBis(h.stufe)) * 100}%` }} />
                </div>
              </div>
              {/* Die Reihenfolge ist die Wichtigkeit: Auf kurzen Handys kappt das CSS, was hinten steht. „Versteckt" steht
                  sonst nirgends, der Elementzähler auch in der Übersicht. */}
              <span className={stil.staerkung}>
                {versteckt && (
                  <em className={stil.versteckt}>
                    <Zeichen name="blatt" /> {t('brolegends.spiel.versteckt')}
                  </em>
                )}
                {h.drache > 0 && (
                  <em title={t('brolegends.kraft.drache')}>
                    <Zeichen name="drache" farbe="#c9b8ff" /> {h.drache}
                  </em>
                )}
                {h.yetiUhr > 0 && (
                  <em title={t('brolegends.kraft.yeti')}>
                    <Zeichen name="kraft" /> {Math.ceil(h.yetiUhr)}
                  </em>
                )}
                {h.kaiserUhr > 0 && (
                  <em title={t('brolegends.kraft.kaiser')}>
                    <Zeichen name="kaiser" farbe="#ffe27a" /> {Math.ceil(h.kaiserUhr)}
                  </em>
                )}
                {engel && (
                  <em title={t('brolegends.kraft.engel')} data-bereit={h.engelAbkling <= 0 ? '' : undefined}>
                    <Zeichen name="engel" farbe="#fff1b8" /> {h.engelUhr > 0 ? Math.ceil(h.engelUhr) : h.engelAbkling > 0 ? Math.ceil(h.engelAbkling) : t('brolegends.istBereit')}
                  </em>
                )}
                {!h.tot && meine.map((z) => <Zustandsmarke key={z} z={z} dauer={zustandUhr(h, z)} />)}
                <Elementzaehler kit={h.kit} tasche={h.tasche} auto={h.auto} klein />
              </span>
            </div>
          </div>
        </>
      )}

      {laden && laeuft && !w.ausgang && <Haendler breit={rechner} held={h} offen={offen} onKaufe={(nr) => steuer.kaufe(nr)} onVerkaufe={(platz) => steuer.verkaufe(platz)} onPosten={() => steuer.kaufePosten()} onZu={() => setLaden(false)} />}
      {ueber !== 'zu' && laeuft && !w.ausgang && (
        <Uebersicht
          welt={w}
          ich={h}
          breit={rechner}
          gehalten={ueber === 'tab'}
          draftPlatz={draftPlatz}
          lernbar={kannLernen}
          onWaehle={waehle}
          onLerne={lerneTaste}
          onZu={() => setUeber('zu')}
        />
      )}
      {wahl >= 0 && laeuft && !w.ausgang && h.kit[wahl] === '' && <Auswahl held={h} saat={w.saat} platz={wahl} breit={rechner} onWaehle={(id) => waehle(wahl, id)} onSpaeter={legeWeg} />}
      {startwahl && (
        <Startwahl
          gewaehlt={h.auto}
          rest={w.startUhr < START_WAHL - 0.05 ? w.startUhr : null}
          offen={w.helden.filter((x) => x !== h && x.auto === null).length}
          breit={rechner}
          onWaehle={(element) => steuer.waehleAuto(element)}
        />
      )}

      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Minikarte
// ---------------------------------------------------------------------------

/**
 * Die Karte hat das Seitenverhältnis des Kartenbilds (3:4, seit das Feld mit dem Außendschungel 84 m breit ist;
 * vorher 1:2 bei 92 und 150 px Breite). Am Handy klein oben rechts, am Rechner groß unten rechts (Tom,
 * 14.12.2026). Die Breiten sind so gewählt, dass sie so viel Bildschirm bedeckt wie vorher — breiter, dafür
 * niedriger. Wer `MINI_B` ändert, ändert auch den Platz, den Kopf, Ansagen und Gegnerkarte ihr im CSS lassen
 * (`MINI_B` + 8). Am Handy im Querformat schrumpft das CSS sie, wenn darunter der Platz für die Knöpfe fehlt; der
 * Tipp rechnet mit der gezeigten Größe und trifft trotzdem.
 */
const MINI_B = 114;
const MINI_B_GROSS = 186;

function Minikarte({
  welt,
  team,
  ich,
  gross,
  maus,
  onZiel,
}: {
  welt: React.RefObject<Welt>;
  team: number;
  ich: number;
  gross: boolean;
  maus: React.RefObject<Mausbefehl>;
  onZiel: (x: number, z: number) => void;
}): React.JSX.Element {
  const leinwand = useRef<HTMLCanvasElement>(null);
  const breit = gross ? MINI_B_GROSS : MINI_B;
  const hoch = Math.round((breit * BILD_Z) / BILD_X);
  const grund = useMemo(() => {
    const c = document.createElement('canvas');
    maleKarte(c, breit * 2, hoch * 2);
    return c;
  }, [breit, hoch]);
  useEffect(() => {
    const male = (): void => {
      const c = leinwand.current;
      const g = c?.getContext('2d');
      if (!c || !g) return;
      const w = welt.current;
      const b = c.width;
      const hh = c.height;
      const s = b / (MINI_B * 2);
      g.clearRect(0, 0, b, hh);
      g.drawImage(grund, 0, 0, b, hh);
      const X = (x: number): number => bildU(x) * b;
      const Z = (z: number): number => bildV(z) * hh;
      const punkt = (x: number, z: number, r: number, f: string, rand = false): void => {
        g.beginPath();
        g.arc(X(x), Z(z), r * s, 0, Math.PI * 2);
        g.fillStyle = f;
        g.fill();
        if (rand) {
          g.lineWidth = 2 * s;
          g.strokeStyle = '#ffffff';
          g.stroke();
        }
      };
      for (const turm of w.tuerme) {
        if (turm.tot) continue;
        const k = 5 * s;
        g.fillStyle = TEAMFARBE[turm.team as 0 | 1];
        g.fillRect(X(turm.x) - k, Z(turm.z) - k, 2 * k, 2 * k);
        g.strokeStyle = '#0b1a2a';
        g.lineWidth = 1.5 * s;
        g.strokeRect(X(turm.x) - k, Z(turm.z) - k, 2 * k, 2 * k);
      }
      for (const n of w.nexus) if (!n.tot) punkt(n.x, n.z, 9, TEAMFARBE[n.team as 0 | 1], true);
      for (const m of w.monster) if (!m.tot) punkt(m.x, m.z, m.typ === 'drache' ? 7 : 4, m.typ === 'drache' ? '#a37bff' : '#f2c94c');
      for (const p of w.posten) if (sieht(w, team, p)) punkt(p.x, p.z, 3.4, '#ffe27a', true);
      for (const v of w.vasallen) if (sieht(w, team, v)) punkt(v.x, v.z, 2.6, TEAMFARBE[v.team as 0 | 1]);
      // Wohin der eigene Pinguin gerade läuft: eine goldene Linie bis zum Ring.
      const m = maus.current;
      const h = w.helden[ich];
      if (m.art === 'ort' && h && !h.tot) {
        const linie = (breite: number, farbe: string, strich: number[]): void => {
          g.setLineDash(strich);
          g.lineWidth = breite;
          g.strokeStyle = farbe;
          g.beginPath();
          g.moveTo(X(h.x), Z(h.z));
          g.lineTo(X(m.x), Z(m.z));
          g.stroke();
          g.beginPath();
          g.arc(X(m.x), Z(m.z), 6 * s, 0, Math.PI * 2);
          g.stroke();
        };
        // Dunkel unterlegt, damit Gold auf dem hellen Eis zu sehen ist.
        linie(4.5 * s, 'rgba(20, 12, 40, 0.75)', []);
        linie(2.5 * s, '#ffd34d', [5 * s, 3 * s]);
        g.setLineDash([]);
      }
      for (const x of w.helden) if (!x.tot && sieht(w, team, x)) punkt(x.x, x.z, x === h ? 8 : 7, TEAMFARBE[x.team as 0 | 1], true);
    };
    male();
    const uhr = setInterval(male, 150);
    return () => clearInterval(uhr);
  }, [grund, team, welt, ich, maus]);
  // Klick auf die Karte: Rechts- oder Linksklick (am Handy ein Tipp) schickt den Pinguin dorthin.
  const runter = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    let u = (e.clientX - r.left) / r.width;
    let v = (e.clientY - r.top) / r.height;
    // Team 0 sieht die Karte gedreht (siehe unten).
    if (team === 0) {
      u = 1 - u;
      v = 1 - v;
    }
    onZiel(u * 2 * BILD_X - BILD_X, v * 2 * BILD_Z - BILD_Z);
  };
  // Team 0 sieht die Welt von der anderen Seite (Kamera): die Karte dreht sich mit, damit „oben" der Gegner ist.
  return (
    <canvas
      ref={leinwand}
      className={stil.mini}
      data-gross={gross ? '' : undefined}
      width={breit * 2}
      height={hoch * 2}
      style={{ width: breit, height: hoch, transform: team === 0 ? 'rotate(180deg)' : undefined }}
      onPointerDown={runter}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={t('brolegends.minikarte')}
      data-welt={`${BILD_X}x${BILD_Z}`}
    />
  );
}
