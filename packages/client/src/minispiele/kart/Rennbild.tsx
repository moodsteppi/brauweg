/**
 * Das Rennbild des Pinguin-Kartrennens: Bühne, Anzeige oben (Platz, Runde,
 * Zeit, Item-Fach), Mini-Karte, Ampel und die Steuerung unten. Probe
 * (`ProbeKart.tsx`) und Online-Rennen (`screens/Kartrennen.tsx`) teilen es;
 * was davor und danach kommt (Startblatt, Ergebnis), legen sie selbst darüber.
 *
 * Gelenkt wird am Handy standardmäßig mit einem Joystick (Robin, 08.12.2026),
 * wahlweise durch Neigen (Gyro) oder mit zwei Pfeiltasten; am
 * Rechner mit den Pfeiltasten, Leertaste = Drift, E = Item. Neigen braucht auf
 * iOS eine Erlaubnis, und die darf nur aus einem Tippen heraus gefragt werden
 * — darum fragt erst der Knopf „Neigen" (`Lenkwahl`).
 *
 * **Nur quer** (Robin, 06.12.2026): Man sieht mehr Strecke, links wird
 * gelenkt, rechts gedriftet. Hochkant hält das Rennen an und bittet ums
 * Drehen.
 */

import { aktionZuTaste, controllerFrei } from '../../eingabe/belegung';
import { useTouchGeraet } from '../../eingabe/geraet';
import { kartVomPad, usePadFamilie, usePadSchleife, type KartPad } from '../../eingabe/pads';
import { useCallback, useEffect, useRef, useState } from 'react';

import { figurVonSkin } from '../../spind/skin';
import { portraitVon } from '../../startseite/lobby';
import { abrufstand, type Anzeigestand, KartBuehne, type Steuerung } from './Buehne';
import { START_FLUG } from './buehne/Kamera';
import { ItemBild } from './ItemBild';
import { ITEM_NAME, ITEMS } from './items';
import { MiniKarte } from './MiniKarte';
import { PcSteuerung } from './PcSteuerung';
import { rundeVon } from './physik';
import { fertig, plaetze, WIND_VOLL, type Rennen } from './rennen';
import stil from './kart.module.css';

export type Lenkart = 'joystick' | 'tasten' | 'neigen';

/**
 * Bremspedal als gezeichnetes Symbol statt ⏪: Das Emoji ist je Gerät ein blaues Kästchen,
 * passte nicht zu den hellen Knöpfen und saß nicht mittig (Robin, 06.12.2026).
 */
function Bremspedal({ gross }: { gross: number }): React.JSX.Element {
  return (
    <svg viewBox="0 0 32 32" width={gross} height={gross} aria-hidden="true" style={{ display: 'block' }}>
      <path d="M16 23v4.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="16" cy="28" r="2.2" fill="#fff" />
      <rect x="8.5" y="4" width="15" height="19" rx="4" fill="#fff" />
      <path d="M12 9.5h8M12 13.5h8M12 17.5h8" stroke="#8c2a1a" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Neuer Schlüssel seit dem Joystick (08.12.2026): Unter dem alten stand bei fast allen „tasten“ — der frühere
 * Standard, den man mit einem Tippen im Startblatt bestätigt hatte. Wer damals Neigen gewählt hat, behält es; alle
 * anderen fahren ab jetzt mit dem Joystick und können die Pfeile im Startblatt zurückholen.
 */
const SCHLUESSEL = 'brauweg.kart.lenkart';
const ALT = 'brauweg.kart.lenken';

export function lenkartLaden(): Lenkart {
  const wahl = localStorage.getItem(SCHLUESSEL);
  if (wahl === 'joystick' || wahl === 'tasten' || wahl === 'neigen') return wahl;
  return localStorage.getItem(ALT) === 'neigen' ? 'neigen' : 'joystick';
}

interface Orientierungsfrage {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

/** Fragt (auf iOS) die Erlaubnis fürs Neigen; ohne sie bleibt es beim Joystick. Aus einem Tippen heraus aufrufen. */
export async function lenkartWaehlen(art: Lenkart): Promise<Lenkart> {
  if (art === 'neigen') {
    const frage = (window.DeviceOrientationEvent as unknown as Orientierungsfrage | undefined)?.requestPermission;
    if (frage) {
      try {
        if ((await frage()) !== 'granted') art = 'joystick';
      } catch {
        art = 'joystick';
      }
    }
  }
  localStorage.setItem(SCHLUESSEL, art);
  return art;
}

export function zeitText(s: number): string {
  const t = Math.max(0, s);
  const m = Math.floor(t / 60);
  const rest = t - m * 60;
  return `${m}:${rest.toFixed(2).padStart(5, '0')}`;
}

/** Steht das Gerät hochkant? (Dann hält das Rennen an.) */
export function useHochkant(): boolean {
  const frage = '(orientation: portrait)';
  const [hoch, setHoch] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(frage).matches);
  useEffect(() => {
    const m = window.matchMedia?.(frage);
    if (!m) return;
    const bei = (): void => setHoch(m.matches);
    m.addEventListener('change', bei);
    return () => m.removeEventListener('change', bei);
  }, []);
  return hoch;
}

/** Querformat festhalten, wo das Gerät es erlaubt (Android im Vollbild); iOS lehnt still ab. */
export function querFesthalten(): void {
  const o = screen.orientation as ScreenOrientation & { lock?: (art: string) => Promise<void> };
  o?.lock?.('landscape').catch(() => undefined);
}

/**
 * Joystick zum Lenken: nur die Querachse zählt, ein voller Ausschlag ist der halbe Durchmesser. Der Knauf folgt dem
 * Finger auch außerhalb des Rings (Zeiger eingefangen), damit ein weiter Daumen nicht plötzlich geradeaus fährt.
 */
export function Lenkknauf({ onWert, gross = 132 }: { onWert: (x: number) => void; gross?: number }): React.JSX.Element {
  const mitte = useRef<number | null>(null);
  const [x, setX] = useState(0);
  const weit = gross / 2 - 14;
  const setze = (dx: number): void => {
    const k = Math.max(-weit, Math.min(weit, dx));
    setX(k);
    // Kleine tote Zone: Ein ruhender Daumen zittert, das Kart soll dann geradeaus fahren.
    const w = k / weit;
    onWert(Math.abs(w) < 0.08 ? 0 : Math.sign(w) * Math.min(1, (Math.abs(w) - 0.08) / 0.84));
  };
  const los = (): void => {
    mitte.current = null;
    setze(0);
  };
  return (
    <div
      className={stil.knaufRing}
      style={{ width: gross, height: gross }}
      role="slider"
      aria-label="Lenken"
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={Math.round((x / weit) * 100) / 100}
      onPointerDown={(e) => {
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        mitte.current = r.left + r.width / 2;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setze(e.clientX - mitte.current);
      }}
      onPointerMove={(e) => {
        if (mitte.current !== null) setze(e.clientX - mitte.current);
      }}
      onPointerUp={los}
      onPointerCancel={los}
    >
      <span className={stil.knaufSpur} />
      <span className={stil.knauf} style={{ transform: `translate(calc(-50% + ${x}px), -50%)` }} />
    </div>
  );
}

const LENKARTEN: readonly { art: Lenkart; text: string }[] = [
  { art: 'joystick', text: '🕹️ Joystick' },
  { art: 'tasten', text: '◀ ▶ Pfeile' },
  { art: 'neigen', text: '📱 Neigen' },
];

/**
 * Die Steuerung im Startblatt. Am Handy die Wahl zwischen Joystick, Pfeilen und Neigen; am Rechner und überall, wo
 * ein Controller steckt (auch der Fernseher bei BroRemote), stattdessen Tastatur / Controller mit den Tasten des
 * Geräts (Robin, 08.12.2026: „am PC ergibt die Handy-Lenkwahl keinen Sinn“).
 */
export function Lenkwahl({ lenkart, onWahl }: { lenkart: Lenkart; onWahl: (a: Lenkart) => void }): React.JSX.Element {
  const touch = useTouchGeraet();
  const familie = usePadFamilie();
  if (familie || !touch) return <PcSteuerung familie={familie} />;
  return (
    <>
      <p className={stil.frage}>Wie willst du lenken?</p>
      <div className={stil.wahl} style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        {LENKARTEN.map((l) => (
          <button key={l.art} type="button" data-an={lenkart === l.art ? '' : undefined} onClick={() => void lenkartWaehlen(l.art).then(onWahl)}>
            {l.text}
          </button>
        ))}
      </div>
    </>
  );
}

/** Die kurze Anleitung fürs Startblatt. */
export function Tipps(): React.JSX.Element {
  return (
    <ul className={stil.tipps}>
      <li>
        <b>Drift</b> halten und in die Kurve lenken: Funken werden blau, orange, lila. Gegenlenken macht den Drift weit, loslassen = Schub.
        Antippen ist ein kleiner <b>Hüpfer</b> — an einer Schanze gibt er Schub.
      </li>
      <li>
        <b>Raketenstart:</b> Drift drücken, kurz bevor die Ampel auf LOS springt. <b>Trick:</b> Drift antippen in der Luft.
      </li>
      <li>
        Die <b>Bremse</b> (Pedal unten links) bremst und fährt rückwärts — raus aus jeder Ecke.
      </li>
      <li>
        <b>Eiswürfel</b> geben ein Item — wer hinten liegt, bekommt Stärkeres. Der Item-Knopf zündet; <b>Bremse dabei halten</b> wirft nach
        hinten.
      </li>
      <li>Orange Pfeile auf der Straße geben Turbo.</li>
    </ul>
  );
}

export interface Ergebniszeile {
  name: string;
  figur: string;
  farbe: string;
  platz: number;
  zeit: number | null;
  ich: boolean;
}

/** Die Ergebnisliste mit Porträts. */
/** Ansagen nach einem Treffer oder Fehler: rotes Band statt goldenem. */
const ANSAGE_SCHLECHT = new Set([
  'Schneeball!',
  'Ausgerutscht!',
  'Qualle!',
  'Regen!',
  'Weggewirbelt!',
  'Umgerutscht!',
  'Geklaut!',
  'Zu früh!',
  'Fallgitter!',
  'Rums!',
  'Muh!',
  'Fass!',
  'Heuwagen!',
]);

export function Ergebnisliste({ zeilen }: { zeilen: readonly Ergebniszeile[] }): React.JSX.Element {
  return (
    <ol className={stil.ergebnis}>
      {[...zeilen]
        .sort((a, b) => a.platz - b.platz)
        .map((z, n) => (
          <li key={`${z.platz}-${z.name}`} data-ich={z.ich ? '' : undefined} data-platz={Math.min(z.platz, 4)} style={{ '--i': n } as React.CSSProperties}>
            <span>{z.platz}</span>
            {/* Das Porträt des Skins, der Rand in Kartfarbe — so erkennt man sich wieder. */}
            <img className={stil.gesicht} src={portraitVon(figurVonSkin(`skin-${z.figur}`))} style={{ borderColor: z.farbe }} alt="" draggable={false} />
            <b>{z.name}</b>
            <em>{z.zeit !== null ? zeitText(z.zeit) : '…'}</em>
          </li>
        ))}
    </ol>
  );
}

/** Die Zeilen der Ergebnisliste aus dem laufenden Rennen (Plätze, wie die Strecke sie gerade sieht). */
export function zeilenAusRennen(r: Rennen): Ergebniszeile[] {
  const p = plaetze(r);
  return r.fahrer.map((f, i) => ({ name: f.name, figur: f.figur, farbe: f.farbe, platz: p[i]!, zeit: f.kart.ziel, ich: i === r.ich }));
}

/**
 * Gemalte Ladebilder je Strecke (codex, entwuerfe/kartrennen/roh/laden-*.png, 09.12.2026). Eine Liste statt einer
 * Vermutung: Ohne Bild (Probering, neue Strecken) zeigt der Ladebildschirm nur den Farbverlauf.
 */
const LADEBILDER = new Set(['burghof', 'burgnacht', 'wolkeninsel', 'piratenbucht', 'bergwerk', 'sofie', 'weihnachtsmarkt', 'eisberg', 'goettingen']);

/**
 * Ladebildschirm vor dem Start-Kameraflug: Robin fand den braunen Schleier „blöd“ (09.12.2026). Das gemalte
 * Streckenbild zoomt langsam, darauf liegen Streckenname und ein Balken, der die wirklich geladenen Modelle und Bilder
 * zählt. Ist die Bühne fertig, blendet er aus, und der Flug zeigt die volle Strecke.
 */
function Ladebild({ kennung, name, ober, fertig }: { kennung: string; name: string; ober?: string; fertig: boolean }): React.JSX.Element {
  const balken = useRef<HTMLDivElement>(null);
  const istFertig = useRef(fertig);
  istFertig.current = fertig;
  useEffect(() => {
    // Gezählt wird ab jetzt; davor Begonnenes (Lobby, letzte Bühne) zählt nicht mit.
    const null0 = abrufstand();
    let anzeige = 0;
    let rahmen = 0;
    const schritt = (): void => {
      const { begonnen, beendet } = abrufstand();
      const offen = begonnen - null0.begonnen;
      // Der Balken eilt nie voraus und erreicht das Ende erst, wenn die Bühne fertig meldet.
      const ziel = istFertig.current ? 1 : offen > 0 ? Math.min(0.95, (beendet - null0.beendet) / offen) : 0.05;
      anzeige += (Math.max(anzeige, ziel) - anzeige) * 0.12;
      if (balken.current) balken.current.style.transform = `scaleX(${anzeige.toFixed(3)})`;
      rahmen = requestAnimationFrame(schritt);
    };
    rahmen = requestAnimationFrame(schritt);
    return () => cancelAnimationFrame(rahmen);
  }, []);
  return (
    <div className={`${stil.ladebild} ${fertig ? stil.ladebildWeg : ''}`} aria-hidden="true">
      {LADEBILDER.has(kennung) && <img src={`/kart/laden/${kennung}.webp`} alt="" />}
      <div className={stil.ladetitel}>
        {ober && <small>{ober}</small>}
        <strong>{name}</strong>
        <div className={stil.ladebalken}>
          <div ref={balken} />
        </div>
      </div>
    </div>
  );
}

export function Rennbild({
  rennen,
  lauf,
  laeuft,
  zeigen,
  lenkart,
  auto = false,
  online = false,
  onZiel,
  onGeladen,
  vorspann,
  onVorspannEnde,
  children,
}: {
  rennen: React.RefObject<Rennen>;
  /** Neuer Wert = neue Bühne (Nochmal). */
  lauf: number;
  /** Läuft die Uhr? Vorher zeigt die Bühne nur die Aufstellung. */
  laeuft: boolean;
  /** Anzeige und Steuerung zeigen (sonst nur die Bühne, etwa hinter dem Startblatt). */
  zeigen: boolean;
  lenkart: Lenkart;
  /** Ohne Hände (Probe `?auto`): Hochkant hält dann nicht an. */
  auto?: boolean;
  /**
   * Online hält nichts an: Die anderen fahren weiter, auch wenn dieses Handy
   * hochkant steht. Es zeigt dann nur die Bitte ums Drehen über dem Rennen.
   */
  online?: boolean;
  /** Das eigene Kart ist im Ziel. */
  onZiel?: () => void;
  /** Die Bühne zeichnet (Online: erst dann darf man „Bereit!“ melden). */
  onGeladen?: () => void;
  /**
   * Start-Kameraflug vor dem Rennen (wie bei Mario Kart): Die Kamera fliegt über die Strecke, unten links stehen
   * Cup und Streckenname. `ober` ist die kleine Zeile darüber (Cup, „Rennen 2 von 4“), `bild` das Cup-Wappen.
   * Nicht überspringbar; das Startblatt kommt danach (`onVorspannEnde`). Ohne Angabe gibt es keinen Flug.
   */
  vorspann?: { ober?: string; bild?: string | null };
  onVorspannEnde?: () => void;
  children?: React.ReactNode;
}): React.JSX.Element {
  const [stand, setStand] = useState<Anzeigestand>({ zeit: -3, tempo: 0, boost: false, driftStufe: -1, ansage: '' });
  // Der Flug gilt je Bühne (`lauf`): Läuft das Rennen schon (Nochmal, Wiederverbinden), gibt es keinen.
  const [flugLauf, setFlugLauf] = useState<number | null>(vorspann && !laeuft ? lauf : null);
  const flugAn = flugLauf === lauf && !laeuft;
  const vorspannEnde = useRef(onVorspannEnde);
  vorspannEnde.current = onVorspannEnde;
  useEffect(() => {
    setFlugLauf(vorspann && !laeuft ? lauf : null);
    if (!vorspann || laeuft) vorspannEnde.current?.();
    // Nur beim Bühnenwechsel neu entscheiden — ein späterer Wechsel von `laeuft` beendet den Flug über `flugAn`.
  }, [lauf]);
  // Bis die Bühne fertig geladen hat, liegt beim Flug ein Schleier darüber: Sonst sah man im Überblick die kahle Karte,
  // in die erst nach und nach Bäume und Tiere wuchsen (09.12.2026).
  const [bildDa, setBildDa] = useState<number | null>(null);
  const geladen = useCallback(() => {
    setBildDa(lauf);
    onGeladen?.();
    // Ab dem ersten Bild läuft der Flug; das Startblatt kommt, wenn er gelandet ist.
    setTimeout(() => {
      setFlugLauf(null);
      vorspannEnde.current?.();
    }, START_FLUG * 1000);
  }, [onGeladen, lauf]);
  const hochkant = useHochkant();
  // Am Rechner (Maus/Tastatur) und mit Controller fährt niemand mit dem Finger: Joystick, Pfeile, Pedal, Drift- und
  // Item-Knopf verdeckten dort nur die Strecke (Robin, 08.12.2026). Das Item steht weiter oben rechts im Fach.
  const touch = useTouchGeraet();
  const padFamilie = usePadFamilie();
  const fingerKnoepfe = touch && !padFamilie;
  const steuerung = useRef<Steuerung>({ lenken: 0, drift: false, bremse: false, zurueck: false, zuenden: false });
  const tasten = useRef({ links: false, rechts: false });
  const neigung = useRef(0);
  const knauf = useRef(0);
  useEffect(() => {
    steuerung.current = { lenken: 0, drift: false, bremse: false, zurueck: false, zuenden: false };
  }, [lauf]);

  /** Was der Controller zuletzt meldete — nur Wechsel werden übernommen, sonst überschriebe er Tastatur und Finger. */
  /** Startpunkt (clientY) einer Berührung auf dem Item-Knopf; null = kein Finger drauf. */
  const wisch = useRef<number | null>(null);
  const pad = useRef<KartPad>({ lenken: 0, drift: false, bremse: false, item: false, zurueck: false });

  const lenkenAus = useCallback(() => {
    const t = tasten.current;
    const taste = (t.rechts ? 1 : 0) - (t.links ? 1 : 0);
    steuerung.current.lenken = taste !== 0 ? taste : pad.current.lenken !== 0 ? pad.current.lenken : lenkart === 'neigen' ? neigung.current : lenkart === 'joystick' ? knauf.current : 0;
  }, [lenkart]);

  // Neigen: gamma ist das Kippen nach links/rechts im Hochformat; ±28° ist voller Einschlag.
  useEffect(() => {
    if (lenkart !== 'neigen') return;
    const bei = (e: DeviceOrientationEvent): void => {
      const quer = window.matchMedia?.('(orientation: landscape)').matches;
      // Quer gehalten kippt man wie ein Lenkrad um beta; liegt die Ladebuchse links (Winkel 270), dreht sich das Vorzeichen.
      const winkelLage = screen.orientation?.angle ?? 90;
      const winkel = (quer ? (winkelLage === 270 ? -1 : 1) * (e.beta ?? 0) : e.gamma) ?? 0;
      const tot = Math.abs(winkel) < 3 ? 0 : winkel - Math.sign(winkel) * 3;
      neigung.current = Math.max(-1, Math.min(1, tot / 25));
      lenkenAus();
    };
    window.addEventListener('deviceorientation', bei);
    return () => window.removeEventListener('deviceorientation', bei);
  }, [lenkart, lenkenAus]);

  // Tastatur am Rechner, nach der Tastenbelegung (Einstellungen → Tastenbelegung).
  useEffect(() => {
    const runter = (e: KeyboardEvent, an: boolean): void => {
      const aktion = aktionZuTaste('kart', e.key);
      if (aktion === 'links') tasten.current.links = an;
      else if (aktion === 'rechts') tasten.current.rechts = an;
      else if (aktion === 'drift') steuerung.current.drift = an;
      else if (aktion === 'bremse') steuerung.current.bremse = an;
      else if (aktion === 'item' && an) steuerung.current.zuenden = true;
      else if (aktion === 'zurueck') steuerung.current.zurueck = an;
      else if (aktion === 'hupe') {
        // Gehalten wiederholt der Browser keydown: nur der erste Druck hupt.
        if (an && !e.repeat) steuerung.current.hupen = true;
      } else return;
      e.preventDefault();
      lenkenAus();
    };
    const a = (e: KeyboardEvent): void => runter(e, true);
    const b = (e: KeyboardEvent): void => runter(e, false);
    window.addEventListener('keydown', a);
    window.addEventListener('keyup', b);
    return () => {
      window.removeEventListener('keydown', a);
      window.removeEventListener('keyup', b);
    };
  }, [lenkenAus]);

  // Controller (Xbox, PlayStation …): alle verbundenen lenken dasselbe Kart, der stärkste Ausschlag zählt.
  usePadSchleife(controllerFrei(), (pads) => {
    const neu: KartPad = { lenken: 0, drift: false, bremse: false, item: false, zurueck: false };
    for (const p of pads) {
      const k = kartVomPad(p);
      if (Math.abs(k.lenken) > Math.abs(neu.lenken)) neu.lenken = k.lenken;
      neu.drift ||= k.drift;
      neu.bremse ||= k.bremse;
      neu.item ||= k.item;
      neu.zurueck ||= k.zurueck;
      neu.hupe ||= !!k.hupe;
    }
    const alt = pad.current;
    if (neu.drift !== alt.drift) steuerung.current.drift = neu.drift;
    if (neu.bremse !== alt.bremse) steuerung.current.bremse = neu.bremse;
    if (neu.zurueck !== alt.zurueck) steuerung.current.zurueck = neu.zurueck;
    // Das Item zündet an der Flanke: Gehalten bliebe es sonst jedes Bild aufs Neue scharf.
    if (neu.item && !alt.item) steuerung.current.zuenden = true;
    if (neu.hupe && !alt.hupe) steuerung.current.hupen = true;
    pad.current = neu;
    if (neu.lenken !== alt.lenken) lenkenAus();
  });

  const r = rennen.current;
  const strecke = r.strecke;
  const ich = r.fahrer[r.ich]!;
  const platz = plaetze(r)[r.ich] ?? r.fahrer.length;
  const imZiel = fertig(r);
  const onZielRef = useRef(onZiel);
  onZielRef.current = onZiel;
  useEffect(() => {
    if (imZiel) onZielRef.current?.();
  }, [imZiel, stand]);

  const halte = (seite: 'links' | 'rechts', an: boolean) => (e: React.PointerEvent): void => {
    e.preventDefault();
    tasten.current[seite] = an;
    lenkenAus();
  };
  const drift = (an: boolean) => (e: React.PointerEvent): void => {
    e.preventDefault();
    steuerung.current.drift = an;
  };
  const bremse = (an: boolean) => (e: React.PointerEvent): void => {
    e.preventDefault();
    steuerung.current.bremse = an;
  };

  const ampel = stand.zeit < 0 && laeuft ? Math.ceil(-stand.zeit) : null;
  // Rundenwechsel: Ein Band fährt quer durchs Bild („Runde 2“, „Letzte Runde!“). Gemerkt wird die Rennuhr beim
  // Wechsel; ein neues Rennen beginnt wieder bei Runde 1 und setzt das zurück.
  const runde = rundeVon(ich.kart, strecke);
  const rundenWechsel = useRef({ runde: 1, zeit: -99 });
  if (runde !== rundenWechsel.current.runde) rundenWechsel.current = { runde, zeit: stand.zeit };
  const rundenBand = runde > 1 && ich.kart.ziel === null && stand.zeit - rundenWechsel.current.zeit < 2 ? runde : null;
  // Zeitfahren: Abstand zum Geist an der Linie (negativ = schneller).
  const geistLinie = rundenBand !== null ? r.geist?.runden[rundenBand - 2] : undefined;
  // Die eigene Linienzeit genau aus der Aufnahme; die Anzeige selbst kommt nur alle 120 ms.
  const meineLinie = rundenBand !== null ? (r.aufnahme?.runden[rundenBand - 2] ?? rundenWechsel.current.zeit) : 0;
  const zwischenzeit = geistLinie !== undefined ? meineLinie - geistLinie : null;
  const geradeLos = laeuft && stand.zeit >= 0 && stand.zeit < 0.8;
  const steuern = zeigen && laeuft && !imZiel;

  return (
    // Solange gefahren wird, gehört der Controller dem Kart (A = Item), nicht der Knopf-Navigation.
    <div className={stil.seite} data-pad-spiel={(laeuft && !imZiel) || undefined}>
      <div className={stil.buehne}>
        <KartBuehne key={lauf} rennen={rennen} steuerung={steuerung} onStand={setStand} laeuft={laeuft && (!hochkant || auto || online)} vorspann={flugAn} onGeladen={geladen} />
      </div>

      {flugAn && <Ladebild kennung={r.strecke.plan.kennung} name={r.strecke.plan.name} ober={vorspann?.ober} fertig={bildDa === lauf} />}
      {flugAn && vorspann && bildDa === lauf && (
        <div className={stil.vorspann} aria-live="polite">
          {vorspann.bild && <img src={vorspann.bild} alt="" />}
          <div>
            {vorspann.ober && <small>{vorspann.ober}</small>}
            <strong>{r.strecke.plan.name}</strong>
          </div>
        </div>
      )}

      {zeigen && (
        <>
          {/* Schneegestöber (09.12.2026): Der Bildrand vereist, die Mitte bleibt frei — man sieht noch, wohin es geht. */}
          <div className={stil.frost} style={{ opacity: Math.min(1, ich.frost / 0.8) }} aria-hidden="true" />
          {/* Wasserstrecke (09.12.2026): beim Tauchen ein blaugrüner Schimmer mit wanderndem Lichtnetz von oben. */}
          {ich.kart.tauchen && <div className={stil.unterwasser} aria-hidden="true" />}
          <div className={stil.kopf}>
            {/* Platz als Plakette: Gold, Silber, Bronze, sonst Eisblau; bei jedem Wechsel springt die Zahl auf. */}
            <div className={stil.platz} data-platz={Math.min(platz, 4)} style={r.fahrer.length < 2 ? { visibility: 'hidden' } : undefined}>
              <strong key={platz}>{platz}</strong>
              <span>/{r.fahrer.length}</span>
            </div>
            <div className={stil.mitte}>
              <span className={stil.runde}>
                <small>Runde</small>
                <b>{runde}</b>/{strecke.plan.runden}
              </span>
              <span className={stil.zeit}>{zeitText(stand.zeit)}</span>
            </div>
            <div className={stil.fach} data-voll={ich.item || ich.kreisel > 0 ? '' : undefined} data-dreht={ich.itemDreh > 0 ? '' : undefined}>
              {ich.item && ich.itemDreh > 0 && (
                // Roulette: Die Bilder laufen durch, bis das Item steht.
                <span className={stil.fachZeichen}>
                  <ItemBild item={ITEMS[Math.floor(stand.zeit * 14) % ITEMS.length]!} gross={44} />
                </span>
              )}
              {ich.item && ich.itemDreh <= 0 && (
                <span className={stil.fachZeichen} aria-label={ITEM_NAME[ich.item]}>
                  <ItemBild item={ich.item} gross={44} />
                </span>
              )}
              {!ich.item && ich.kreisel > 0 && (
                <span className={stil.fachZeichen} aria-label="Schneebälle">
                  <ItemBild item="schneeball" gross={44} />
                </span>
              )}
              {(ich.vorrat > 1 || ich.kreisel > 1) && ich.itemDreh <= 0 && <span className={stil.fachZahl}>×{ich.item ? ich.vorrat : ich.kreisel}</span>}
            </div>
          </div>
          <MiniKarte strecke={strecke} rennen={r} />
          {stand.driftStufe >= 0 && (
            // Drei Lämpchen statt Farbwörtern: blau, orange, lila — wie die Funken am Kart.
            <div className={stil.drift} data-stufe={stand.driftStufe}>
              <span>Drift</span>
              <i />
              <i />
              <i />
            </div>
          )}
          {rundenBand !== null && (
            <div key={rundenBand} className={stil.rundenband} data-letzte={rundenBand === strecke.plan.runden ? '' : undefined}>
              <b>{rundenBand === strecke.plan.runden ? 'Letzte Runde!' : `Runde ${rundenBand}`}</b>
              {zwischenzeit !== null && <small data-besser={zwischenzeit < 0 ? '' : undefined}>{`${zwischenzeit < 0 ? '−' : '+'}${Math.abs(zwischenzeit).toFixed(2)}`}</small>}
            </div>
          )}
          {stand.ansage && (
            <div key={stand.ansage} className={stil.ansage} data-art={ANSAGE_SCHLECHT.has(stand.ansage) ? 'schlecht' : undefined}>
              <span>{stand.ansage}</span>
            </div>
          )}
          {steuern && ich.falschUhr > 1 && (
            <div className={stil.falsch} role="status">
              {/* Wendepfeil: zurück in Fahrtrichtung. */}
              <svg viewBox="0 0 32 32" aria-hidden="true">
                <circle cx="16" cy="16" r="15" fill="#d8261c" stroke="#7a2b00" strokeWidth="2" />
                <path d="M11 24 V13 a5 5 0 0 1 10 0 V17" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
                <path d="M16.5 15.5 L21 21 L25.5 15.5 Z" fill="#fff" />
              </svg>
              Falsche Richtung!
            </div>
          )}
          {steuern && ich.windschatten > 0.1 && ich.kart.boost <= 0 && (
            // Windschatten lädt: Der Balken füllt sich, solange man hinten dranbleibt (Robin, 08.12.2026).
            <div className={stil.wind} role="status" style={{ '--wind': Math.min(1, ich.windschatten / WIND_VOLL) } as React.CSSProperties}>
              <span>Windschatten</span>
              <i />
            </div>
          )}
          {/* Startampel: fünf Lampen, je Sekunde eine mehr rot, bei Los alle grün. */}
          {(ampel !== null || geradeLos) && (
            <div className={stil.ampel} data-los={geradeLos ? '' : undefined}>
              <div className={stil.lampen}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <i key={n} data-an={ampel !== null && n <= 6 - ampel ? '' : undefined} />
                ))}
              </div>
              <b key={ampel ?? 'los'}>{ampel ?? 'LOS!'}</b>
            </div>
          )}

          {steuern && fingerKnoepfe && (
            <div className={stil.steuerung}>
              <div className={stil.links}>
                <button type="button" className={stil.bremsKnopf} aria-label="Bremsen" onPointerDown={bremse(true)} onPointerUp={bremse(false)} onPointerLeave={bremse(false)} onPointerCancel={bremse(false)}>
                  <Bremspedal gross={32} />
                </button>
                {lenkart === 'tasten' ? (
                  <div className={stil.pfeile}>
                    <button type="button" aria-label="Links" onPointerDown={halte('links', true)} onPointerUp={halte('links', false)} onPointerLeave={halte('links', false)} onPointerCancel={halte('links', false)}>
                      ◀
                    </button>
                    <button type="button" aria-label="Rechts" onPointerDown={halte('rechts', true)} onPointerUp={halte('rechts', false)} onPointerLeave={halte('rechts', false)} onPointerCancel={halte('rechts', false)}>
                      ▶
                    </button>
                  </div>
                ) : lenkart === 'joystick' ? (
                  <Lenkknauf
                    onWert={(w) => {
                      knauf.current = w;
                      lenkenAus();
                    }}
                  />
                ) : (
                  <div className={stil.neigenHinweis}>📱 Handy kippen zum Lenken</div>
                )}
              </div>
              <div className={stil.rechts}>
                <button
                  type="button"
                  className={stil.itemKnopf}
                  disabled={(!ich.item || ich.itemDreh > 0) && ich.kreisel <= 0}
                  // Tippen zündet nach vorn. Am Handy gibt es keinen freien Daumen für einen eigenen
                  // Rückblick-Knopf, darum: auf dem Knopf nach unten wischen = zurückblicken, und beim
                  // Loslassen fliegt das Item nach hinten (Robin, 07.12.).
                  onPointerDown={(e) => {
                    e.preventDefault();
                    wisch.current = e.clientY;
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    if (wisch.current === null) return;
                    steuerung.current.zurueck = e.clientY - wisch.current > 24;
                  }}
                  onPointerUp={() => {
                    if (wisch.current === null) return;
                    wisch.current = null;
                    steuerung.current.zuenden = true;
                    // Die Blickrichtung bleibt einen Takt stehen, damit `zuenden` sie noch sieht.
                    if (steuerung.current.zurueck) window.setTimeout(() => (steuerung.current.zurueck = false), 120);
                  }}
                  onPointerCancel={() => {
                    wisch.current = null;
                    steuerung.current.zurueck = false;
                  }}
                >
                  {ich.item && ich.itemDreh <= 0 ? <ItemBild item={ich.item} gross={36} /> : ich.kreisel > 0 ? <ItemBild item="schneeball" gross={36} /> : '·'}
                </button>
                <button type="button" className={stil.driftKnopf} onPointerDown={drift(true)} onPointerUp={drift(false)} onPointerLeave={drift(false)} onPointerCancel={drift(false)}>
                  DRIFT
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {children}

      {hochkant && !auto && (
        <div className={stil.drehen}>
          <span className={stil.drehenZeichen}>📱</span>
          <b>Handy quer drehen</b>
          <span>Das Kartrennen fährt man im Querformat.</span>
        </div>
      )}
    </div>
  );
}
