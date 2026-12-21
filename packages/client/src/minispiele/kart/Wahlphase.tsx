/**
 * Die Wahlphase vor dem Rennen (Robin, 09.12.2026): Sie ersetzt Startblatt,
 * „Bereit“-Knopf und Start-Kameraflug. Man sieht sein Kart als 3D-Vorschau,
 * stellt Karosserie, Reifen und Gleiter um, und der große Knopf unten ist das
 * „Bereit“. Währenddessen lädt die Strecke verdeckt dahinter; der Knopf füllt
 * sich wie ein Ladebalken und wird erst klickbar, wenn die Bühne steht — wer
 * vorher bereit wäre, startete ein Rennen, das er noch nicht sieht.
 *
 * Der Kameraflug fällt weg: Er lief bisher, während man nichts tun konnte,
 * und zeigte die Strecke, die man ohnehin gleich fährt. Jetzt hat die
 * Wartezeit einen Zweck, und nach der Wahl steht man sofort in der
 * Startaufstellung, die Ampel zählt 5-4-3-2-1.
 *
 * Gestaltung: kein Kasten auf Kasten, sondern Bänder und Plaketten wie in
 * einem Rennspiel — schräg, in Gold und Nachtblau, mit Einflug-Animationen.
 * Alles passt hoch und quer auf einen Handybildschirm, ohne zu scrollen.
 */

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NeutralToneMapping, Vector3 } from 'three';

import { api } from '../../api';
import { useTouchGeraet } from '../../eingabe/geraet';
import { usePadFamilie } from '../../eingabe/pads';
import { balken, shopKennung, STANDARD_WAHL, type Teil, type Teilgruppe, TEILGRUPPEN, type Teilwahl, teileDer, teilMit, wahlLaden, wahlMerken, wahlWerte } from './baukasten';
import { abrufstand } from './Buehne';
import { BOT_WAHLEN } from './botwahl';
import { KartStand, useFigur } from './buehne/Karts';
import { useTeilvorlagen } from './buehne/bausatz';
import { steuerZeilen } from './PcSteuerung';
import { type Lenkart, lenkartWaehlen } from './Rennbild';
import type { BotWahl } from './rennen';
import stil from './wahlphase.module.css';

/** Gekaufte Kart-Teile dieses Kontos (Shop-Kennungen). Ohne Anmeldung oder Netz: keine. */
export function useKartBesitz(): ReadonlySet<string> | null {
  const [besitz, setBesitz] = useState<ReadonlySet<string> | null>(null);
  useEffect(() => {
    let weg = false;
    api
      .shop()
      .then((s) => {
        if (!weg) setBesitz(new Set(s.tischware.filter((w) => w.art === 'kartteil' && w.besessen).map((w) => w.id)));
      })
      .catch(() => {
        if (!weg) setBesitz(new Set());
      });
    return () => {
      weg = true;
    };
  }, []);
  return besitz;
}

const GRUPPEN_NAME: Record<Teilgruppe, string> = { kart: 'Kart', reifen: 'Reifen', gleiter: 'Gleiter' };
const WERTE: readonly { k: 'tempo' | 'beschleunigung' | 'gewicht' | 'kurven'; name: string }[] = [
  { k: 'tempo', name: 'Tempo' },
  { k: 'beschleunigung', name: 'Anzug' },
  { k: 'gewicht', name: 'Gewicht' },
  { k: 'kurven', name: 'Kurven' },
];

export interface WahlFahrer {
  name: string;
  farbe: string;
  bereit: boolean;
  ich: boolean;
}

/** Die Kamera der Vorschau rückt zurück, sobald der Gleiter zu sehen ist. */
function Kamerafahrt({ weit }: { weit: boolean }): null {
  const { camera, size } = useThree();
  const ziel = useMemo(() => new Vector3(), []);
  useFrame((_, dt) => {
    // Hochkant ist die Leinwand schmal: Dann fährt die Kamera weiter zurück, sonst ragt der Drehteller über den Rand.
    const zurueck = Math.max(1, Math.pow(1.25 / Math.max(0.3, size.width / size.height), 0.8));
    ziel.set(weit ? 6.2 : 5.3, weit ? 4.4 : 2.9, weit ? 8.6 : 7.2).multiplyScalar(zurueck);
    camera.position.lerp(ziel, Math.min(1, dt * 4));
    camera.lookAt(0, weit ? 1.6 : 0.85, 0);
  });
  return null;
}

/** Drehteller mit dem eigenen Kart. Eigene kleine Leinwand: Die Bühne dahinter lädt derweil die Strecke. */
function Vorschau({ wahl, skin, farbe, gleiter }: { wahl: Teilwahl; skin: string; farbe: string; gleiter: boolean }): React.JSX.Element {
  const figur = useFigur();
  const vorlagen = useTeilvorlagen([wahl]);
  return (
    <Canvas
      className={stil.leinwand}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true, toneMapping: NeutralToneMapping, powerPreference: 'low-power' }}
      camera={{ fov: 30, position: [5.3, 2.9, 7.2], near: 0.1, far: 60 }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        // R3F misst die Leinwand erst beim nächsten resize am Fenster — sonst bleibt sie in einem frisch
        // eingeblendeten Blatt leer (CLAUDE.md, `anstossen()` in Avatarwerkstatt.tsx).
        requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
      }}
    >
      <hemisphereLight args={['#fff6e6', '#3a4a66', 1.25]} />
      <directionalLight position={[5, 9, 6]} intensity={2.3} />
      <directionalLight position={[-6, 3, -4]} intensity={0.8} color="#9cc4ff" />
      <Kamerafahrt weit={gleiter} />
      {/* Drehteller: eine flache Scheibe mit goldenem Rand, darauf dreht sich das Kart. */}
      <mesh position={[0, -0.04, 0]}>
        <cylinderGeometry args={[2.1, 2.2, 0.08, 48]} />
        <meshStandardMaterial color="#1c2944" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.005, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[1.95, 2.1, 48]} />
        <meshStandardMaterial color="#ffd45e" roughness={0.35} metalness={0.6} />
      </mesh>
      <KartStand wahl={wahl} skin={skin} farbe={farbe} figur={figur} vorlagen={vorlagen} gleiterAuf={gleiter} drehen={0.55} richtung={-0.7} />
    </Canvas>
  );
}

/** Wie weit die Strecke geladen ist (0–1), aus den wirklich begonnenen und beendeten Abrufen. */
function useLadeanteil(fertig: boolean): number {
  const [anteil, setAnteil] = useState(fertig ? 1 : 0);
  const istFertig = useRef(fertig);
  istFertig.current = fertig;
  useEffect(() => {
    const null0 = abrufstand();
    let anzeige = 0;
    const t = setInterval(() => {
      const { begonnen, beendet } = abrufstand();
      const offen = begonnen - null0.begonnen;
      // Nie voraus, und das Ende erst, wenn die Bühne fertig meldet (wie das alte Ladebild).
      const ziel = istFertig.current ? 1 : offen > 0 ? Math.min(0.95, (beendet - null0.beendet) / offen) : 0.05;
      anzeige += (Math.max(anzeige, ziel) - anzeige) * 0.35;
      setAnteil(anzeige);
    }, 120);
    return () => clearInterval(t);
  }, []);
  return fertig ? 1 : anteil;
}

/** Eine Zeile des Baukastens: Gruppe, Pfeile, Name des Teils — der Name fliegt beim Wechsel neu ein. */
function Teilzeile({ gruppe, teil, gesperrt, onSchritt, onFokus }: { gruppe: Teilgruppe; teil: Teil; gesperrt: boolean; onSchritt: (d: number) => void; onFokus: () => void }): React.JSX.Element {
  return (
    <div className={stil.zeile} data-gruppe={gruppe}>
      <span className={stil.gruppe}>{GRUPPEN_NAME[gruppe]}</span>
      <button type="button" className={stil.pfeil} aria-label={`${GRUPPEN_NAME[gruppe]}: vorheriges Teil`} onClick={() => { onFokus(); onSchritt(-1); }}>
        ‹
      </button>
      <span key={teil.id} className={stil.teil} onClick={onFokus}>
        <img src={`/kart/teile/bild/${teil.id}.webp`} alt="" draggable={false} />
        <span>
          <b>{teil.name}</b>
          <small>{gesperrt ? 'Im Shop · fährst du mit Standard' : teil.stil}</small>
        </span>
        {gesperrt && <i className={stil.schloss} aria-label="nicht gekauft">🔒</i>}
      </span>
      <button type="button" className={stil.pfeil} aria-label={`${GRUPPEN_NAME[gruppe]}: nächstes Teil`} onClick={() => { onFokus(); onSchritt(1); }}>
        ›
      </button>
    </div>
  );
}

const LENKARTEN: readonly { art: Lenkart; text: string }[] = [
  { art: 'joystick', text: 'Joystick' },
  { art: 'tasten', text: 'Pfeile' },
  { art: 'neigen', text: 'Neigen' },
];

/** Steuerung in drei Zeilen statt fünf Absätzen: Die ausführliche Anleitung kennt man nach dem ersten Rennen. */
function Steuerkurz({ lenkart, onLenkart }: { lenkart: Lenkart; onLenkart: (a: Lenkart) => void }): React.JSX.Element {
  const touch = useTouchGeraet();
  const familie = usePadFamilie();
  if (familie || !touch) {
    const zeilen = steuerZeilen(familie);
    return (
      <div className={stil.steuer}>
        <div className={stil.chips}>
          {zeilen.slice(0, 5).map((z) => (
            <span key={z.aktion}>
              <b>{z.tasten}</b> {z.aktion}
            </span>
          ))}
        </div>
        <p className={stil.tipp}>Drift halten und lenken, loslassen = Schub. Eiswürfel geben Items.</p>
      </div>
    );
  }
  return (
    <div className={stil.steuer}>
      <div className={stil.lenkwahl} role="radiogroup" aria-label="Lenkung">
        {LENKARTEN.map((l) => (
          <button key={l.art} type="button" role="radio" aria-checked={lenkart === l.art} data-an={lenkart === l.art ? '' : undefined} onClick={() => void lenkartWaehlen(l.art).then(onLenkart)}>
            {l.text}
          </button>
        ))}
      </div>
      <p className={stil.tipp}>
        <b>Drift</b> halten und lenken, loslassen = Schub · antippen = Hüpfer · <b>Bremse</b> fährt rückwärts · Item mit Bremse = nach hinten
      </p>
    </div>
  );
}

export function Wahlphase({
  strecke,
  ober,
  kennung,
  skin,
  farbe,
  geladen,
  bereit = false,
  fahrer,
  wartetext,
  lenkart,
  onLenkart,
  frist = null,
  onBereit,
  onZurueck,
  zurueckText = 'Zurück',
  bots,
  onBots,
}: {
  /** Streckenname fürs Titelband. */
  strecke: string;
  /** Kleine Zeile darüber (Allein · 3 Runden, Cup · Rennen 2 von 4 …). */
  ober: string;
  /** Streckenkennung für das gemalte Hintergrundbild (`/kart/laden/<kennung>.webp`). */
  kennung: string;
  skin: string;
  farbe: string;
  /** Steht die Bühne? Vorher füllt sich der Knopf nur. */
  geladen: boolean;
  /** Schon bereit gemeldet (online): Der Knopf wird zur Warteanzeige. */
  bereit?: boolean;
  /** Online: wer mitfährt und wer schon bereit ist. */
  fahrer?: readonly WahlFahrer[];
  wartetext?: string;
  lenkart: Lenkart;
  onLenkart: (a: Lenkart) => void;
  /**
   * Online: Sekunden bis zum Start ohne Säumige (Startfrist des Servers). Steht im Knopf; kurz vor Ablauf
   * meldet sich das Gerät mit der aktuellen Wahl selbst bereit — sonst führe man mit Standardteilen los.
   */
  frist?: number | null;
  onBereit: (wahl: Teilwahl) => void;
  onZurueck?: () => void;
  zurueckText?: string;
  /** Bot-Runden (allein, Probe): die Stärke der Bots (Robin, 09.12.2026). Online gibt es keine Wahl. */
  bots?: BotWahl;
  onBots?: (b: BotWahl) => void;
}): React.JSX.Element {
  const besitz = useKartBesitz();
  const [wahl, setWahl] = useState<Teilwahl>(() => wahlLaden());
  const [fokus, setFokus] = useState<Teilgruppe>('kart');
  const anteil = useLadeanteil(geladen);
  const gesperrt = (t: Teil): boolean => !!t.shop && !(besitz?.has(shopKennung(t)) ?? false);
  const schritt = (g: Teilgruppe, d: number): void => {
    const liste = teileDer(g);
    const i = liste.findIndex((t) => t.id === wahl[g]);
    const neu = { ...wahl, [g]: liste[(i + d + liste.length) % liste.length]!.id };
    setWahl(neu);
    wahlMerken(neu);
  };
  // Was wirklich fährt: Nicht gekaufte Shop-Teile werden zum Standard der Gruppe. Die Vorschau zeigt trotzdem
  // das gewählte — man darf ansehen, was es im Shop gibt.
  const fahrbar: Teilwahl = useMemo(() => {
    const eins = (g: Teilgruppe): string => (gesperrt(teilMit(g, wahl[g])!) ? STANDARD_WAHL[g] : wahl[g]);
    return { kart: eins('kart'), reifen: eins('reifen'), gleiter: eins('gleiter') };
  }, [wahl, besitz]);
  const werte = wahlWerte(fahrbar);
  const hintergrund = `/kart/laden/${kennung}.webp`;
  const knopfText = bereit ? (wartetext ?? 'Gleich geht’s los …') : geladen ? (frist !== null ? `Bereit! · ${frist}` : 'Bereit!') : 'Strecke lädt …';
  const melden = (): void => {
    wahlMerken(wahl);
    onBereit(fahrbar);
  };
  const meldenRef = useRef(melden);
  meldenRef.current = melden;
  // Kurz vor Ablauf selbst bereit (am Zahlwert, nicht am Objekt — CLAUDE.md, Effekte an Schlüssel hängen).
  // Zwei Sekunden Luft, weil die Uhr des Geräts von der des Servers abweichen kann.
  const knapp = frist !== null && frist <= 2;
  useEffect(() => {
    if (knapp && geladen && !bereit) meldenRef.current();
  }, [knapp, geladen, bereit]);

  return (
    <div className={stil.wahlphase} role="dialog" aria-label="Kart wählen">
      <img className={stil.grund} src={hintergrund} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />
      <div className={stil.schleier} />

      <header className={stil.band}>
        <small>{ober}</small>
        <strong>{strecke}</strong>
      </header>

      <div className={stil.buehne}>
        <Vorschau wahl={wahl} skin={skin} farbe={farbe} gleiter={fokus === 'gleiter'} />
        <dl className={stil.werte}>
          {WERTE.map((w) => (
            <div key={w.k}>
              <dt>{w.name}</dt>
              <dd>
                {Array.from({ length: 7 }, (_, i) => (
                  <i key={i} data-an={i < balken(werte[w.k]) ? '' : undefined} />
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className={stil.seite}>
        <div className={stil.baukasten} data-aus={bereit ? '' : undefined}>
          {TEILGRUPPEN.map((g) => (
            <Teilzeile key={g} gruppe={g} teil={teilMit(g, wahl[g])!} gesperrt={gesperrt(teilMit(g, wahl[g])!)} onSchritt={(d) => schritt(g, d)} onFokus={() => setFokus(g)} />
          ))}
        </div>

        {fahrer && fahrer.length > 0 && (
          <ul className={stil.fahrer} aria-label="Fahrer">
            {fahrer.map((f, i) => (
              <li key={i} data-bereit={f.bereit ? '' : undefined} data-ich={f.ich ? '' : undefined}>
                <i style={{ background: f.farbe }} />
                {f.name}
              </li>
            ))}
          </ul>
        )}

        {bots && onBots && (
          <div className={stil.botzeile} role="radiogroup" aria-label="Stärke der Bots">
            <span className={stil.gruppe}>Bots</span>
            {BOT_WAHLEN.map((b) => (
              <button key={b.wert} type="button" role="radio" aria-checked={bots === b.wert} data-an={bots === b.wert ? '' : undefined} onClick={() => onBots(b.wert)}>
                {b.name}
              </button>
            ))}
          </div>
        )}

        {!bereit && <Steuerkurz lenkart={lenkart} onLenkart={onLenkart} />}

        <div className={stil.knoepfe}>
          {onZurueck && (
            <button type="button" className={stil.zurueck} onClick={onZurueck}>
              {zurueckText}
            </button>
          )}
          <button
            type="button"
            className={stil.bereit}
            data-fertig={geladen && !bereit ? '' : undefined}
            disabled={!geladen || bereit}
            onClick={melden}
          >
            {/* Der Knopf ist zugleich der Ladebalken: Er füllt sich, bis die Strecke steht. */}
            <span className={stil.fuellung} style={{ transform: `scaleX(${anteil.toFixed(3)})` }} />
            <span className={stil.knopftext}>{knopfText}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
