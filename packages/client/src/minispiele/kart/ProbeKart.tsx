/**
 * Probe des Pinguin-Kartrennens: `/probe/kart` (Robin, 06.12.2026: „wenn du
 * das kochst wär genial").
 *
 * Erster Schnitt ohne Netz: Burghof-Ring, drei Bots, Driften, Turbofelder,
 * Schanze, Item-Würfel mit der Fischrakete. Gelenkt wird wahlweise durch
 * Neigen (Gyro) oder mit zwei Tasten; am Rechner mit den Pfeiltasten,
 * Leertaste = Drift, E = Item.
 *
 * Neigen braucht auf iOS eine Erlaubnis, und die darf nur aus einem Tippen
 * heraus gefragt werden — darum fragt erst der Knopf „Neigen".
 *
 * **Nur quer** (Robin, 06.12.2026): Man sieht mehr Strecke, links wird
 * gelenkt, rechts gedriftet. Hochkant hält das Rennen an und bittet ums
 * Drehen.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '../../api';
import { figurVonSkin } from '../../spind/skin';
import { portraitVon } from '../../startseite/lobby';
import { type Anzeigestand, KartBuehne, type Steuerung } from './Buehne';
import { type Item, ITEM_NAME, ITEMS } from './items';
import { klangWecken } from './klang';
import { MiniKarte } from './MiniKarte';
import { fertig, figurenVerteilen, neuesRennen, plaetze, type Rennen } from './rennen';
import { rundeVon } from './physik';
import { baueStrecke } from './strecke';
import { BURGHOF_RING } from './strecken';
import stil from './kart.module.css';

type Lenkart = 'neigen' | 'tasten';
type Phase = 'start' | 'rennen' | 'ziel';

const SCHLUESSEL = 'brauweg.kart.lenken';
/** `?auto`: Das eigene Kart fährt wie ein Bot und das Rennen startet sofort — zum Ansehen und Prüfen ohne Hände. */
const AUTO = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('auto');
const strecke = baueStrecke(BURGHOF_RING);
/** `?skin=tom` zum Ansehen eines Skins ohne Anmeldung; sonst der getragene Skin aus `me`. */
const SKIN_PROBE = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('skin') : null;

function zeitText(s: number): string {
  const t = Math.max(0, s);
  const m = Math.floor(t / 60);
  const rest = t - m * 60;
  return `${m}:${rest.toFixed(2).padStart(5, '0')}`;
}

/** Steht das Gerät hochkant? (Dann hält das Rennen an.) */
function useHochkant(): boolean {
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
function querFesthalten(): void {
  const o = screen.orientation as ScreenOrientation & { lock?: (art: string) => Promise<void> };
  o?.lock?.('landscape').catch(() => undefined);
}

/**
 * Zeichen fürs Item-Fach. Bis die Item-Bilder bestellt sind, ein Zeichen
 * statt eines leeren Bilds (CLAUDE.md: kein `<img>` auf eine Datei, die es
 * noch nicht gibt).
 */
const ITEM_ZEICHEN: Record<Item, string> = {
  fisch: '🐟',
  fisch3: '🐟',
  schneeball: '⚪',
  schneeball3: '⚪',
  oel: '🛢️',
  eisring: '💠',
  qualle: '🪼',
  wolke: '🌧️',
  sturm: '🌀',
};

interface Orientierungsfrage {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function ProbeKart(): React.JSX.Element {
  const [phase, setPhase] = useState<Phase>(AUTO ? 'rennen' : 'start');
  const [lenkart, setLenkart] = useState<Lenkart>(() => (localStorage.getItem(SCHLUESSEL) === 'neigen' ? 'neigen' : 'tasten'));
  const [stand, setStand] = useState<Anzeigestand>({ zeit: -3, tempo: 0, boost: false, driftStufe: -1, ansage: '' });
  const [lauf, setLauf] = useState(0);
  const hochkant = useHochkant();
  const [skin, setSkin] = useState(() => figurVonSkin(SKIN_PROBE ? `skin-${SKIN_PROBE}` : null));
  const [name, setName] = useState('Du');
  const rennen = useRef<Rennen>(neuesRennen(strecke, 'Du', '#3d9a4a', AUTO, skin));
  // Der eigene Skin fährt. Ohne Anmeldung (Probe) bleibt es beim Start-Pinguin.
  useEffect(() => {
    if (SKIN_PROBE) return;
    let weg = false;
    api
      .me()
      .then((me) => {
        if (weg) return;
        setSkin(figurVonSkin(me.avatar.skin));
        if (me.displayName) setName(me.displayName);
      })
      .catch(() => undefined);
    return () => {
      weg = true;
    };
  }, []);
  // Kommt der Skin erst nach dem Aufbau (Netz), trägt ihn das wartende Rennen sofort.
  useEffect(() => {
    if (rennen.current.zeit < 0) figurenVerteilen(rennen.current, skin);
  }, [skin]);
  // Nur in der Entwicklung: das Rennen zum Nachsehen im Browser (Lage, Höhe, Rettungen).
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { kartRennen?: () => Rennen }).kartRennen = () => rennen.current;
  }, []);
  const steuerung = useRef<Steuerung>({ lenken: 0, drift: false, bremse: false, zuenden: false });
  const tasten = useRef({ links: false, rechts: false });
  const neigung = useRef(0);

  const lenkenAus = useCallback(() => {
    const t = tasten.current;
    const taste = (t.rechts ? 1 : 0) - (t.links ? 1 : 0);
    steuerung.current.lenken = taste !== 0 ? taste : lenkart === 'neigen' ? neigung.current : 0;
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

  // Tastatur am Rechner.
  useEffect(() => {
    const runter = (e: KeyboardEvent, an: boolean): void => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') tasten.current.links = an;
      else if (k === 'arrowright' || k === 'd') tasten.current.rechts = an;
      else if (k === ' ' || k === 'shift') steuerung.current.drift = an;
      else if (k === 'arrowdown' || k === 's') steuerung.current.bremse = an;
      else if ((k === 'e' || k === 'enter') && an) steuerung.current.zuenden = true;
      else return;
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

  const waehle = async (art: Lenkart): Promise<void> => {
    if (art === 'neigen') {
      const frage = (window.DeviceOrientationEvent as unknown as Orientierungsfrage | undefined)?.requestPermission;
      if (frage) {
        try {
          if ((await frage()) !== 'granted') art = 'tasten';
        } catch {
          art = 'tasten';
        }
      }
    }
    localStorage.setItem(SCHLUESSEL, art);
    setLenkart(art);
  };

  const starten = (): void => {
    querFesthalten();
    // Der Ton braucht diese Geste: Ohne sie bleibt der AudioContext auf iOS stumm.
    klangWecken();
    rennen.current = neuesRennen(strecke, name, '#3d9a4a', AUTO, skin);
    steuerung.current = { lenken: 0, drift: false, bremse: false, zuenden: false };
    setLauf((n) => n + 1);
    setPhase('rennen');
  };

  const r = rennen.current;
  const ich = r.fahrer[r.ich]!;
  const platz = plaetze(r)[r.ich] ?? r.fahrer.length;
  useEffect(() => {
    if (phase === 'rennen' && fertig(r)) setPhase('ziel');
  }, [phase, stand, r]);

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

  const ampel = stand.zeit < 0 && phase === 'rennen' ? Math.ceil(-stand.zeit) : null;
  const geradeLos = phase === 'rennen' && stand.zeit >= 0 && stand.zeit < 0.8;

  return (
    <div className={stil.seite}>
      <div className={stil.buehne}>
        <KartBuehne key={lauf} rennen={rennen} steuerung={steuerung} onStand={setStand} laeuft={phase === 'rennen' && (!hochkant || AUTO)} />
      </div>

      {phase !== 'start' && (
        <>
          <div className={stil.kopf}>
            <div className={stil.platz}>
              <strong>{platz}</strong>
              <span>/{r.fahrer.length}</span>
            </div>
            <div className={stil.mitte}>
              <span className={stil.runde}>
                Runde {rundeVon(ich.kart, strecke)}/{strecke.plan.runden}
              </span>
              <span className={stil.zeit}>{zeitText(stand.zeit)}</span>
            </div>
            <div className={stil.fach} data-voll={ich.item || ich.kreisel > 0 ? '' : undefined} data-dreht={ich.itemDreh > 0 ? '' : undefined}>
              {ich.item && ich.itemDreh > 0 && (
                // Roulette: Die Zeichen laufen durch, bis das Item steht.
                <span className={stil.fachZeichen}>{ITEM_ZEICHEN[ITEMS[Math.floor(stand.zeit * 14) % ITEMS.length]!]}</span>
              )}
              {ich.item && ich.itemDreh <= 0 && (
                <span className={stil.fachZeichen} aria-label={ITEM_NAME[ich.item]}>
                  {ITEM_ZEICHEN[ich.item]}
                </span>
              )}
              {!ich.item && ich.kreisel > 0 && <span className={stil.fachZeichen} aria-label="Schneebälle">⚪</span>}
              {(ich.vorrat > 1 || ich.kreisel > 1) && ich.itemDreh <= 0 && <span className={stil.fachZahl}>×{ich.item ? ich.vorrat : ich.kreisel}</span>}
            </div>
          </div>
          <MiniKarte strecke={strecke} rennen={r} />
          {stand.driftStufe >= 0 && (
            <div className={stil.drift} data-stufe={stand.driftStufe}>
              {['Drift', 'Blau', 'Orange', 'Lila!'][stand.driftStufe]}
            </div>
          )}
          {stand.ansage && <div className={stil.ansage}>{stand.ansage}</div>}
          {ampel !== null && <div className={stil.ampel}>{ampel}</div>}
          {geradeLos && <div className={stil.ampel} data-los="">LOS!</div>}

          {phase === 'rennen' && (
            <div className={stil.steuerung}>
              <div className={stil.links}>
              <button type="button" className={stil.bremsKnopf} aria-label="Bremsen" onPointerDown={bremse(true)} onPointerUp={bremse(false)} onPointerLeave={bremse(false)} onPointerCancel={bremse(false)}>
                ⏪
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
              ) : (
                <div className={stil.neigenHinweis}>📱 Handy kippen zum Lenken</div>
              )}
              </div>
              <div className={stil.rechts}>
                <button
                  type="button"
                  className={stil.itemKnopf}
                  disabled={(!ich.item || ich.itemDreh > 0) && ich.kreisel <= 0}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    steuerung.current.zuenden = true;
                  }}
                >
                  {ich.item && ich.itemDreh <= 0 ? ITEM_ZEICHEN[ich.item] : ich.kreisel > 0 ? '⚪' : '·'}
                </button>
                <button type="button" className={stil.driftKnopf} onPointerDown={drift(true)} onPointerUp={drift(false)} onPointerLeave={drift(false)} onPointerCancel={drift(false)}>
                  DRIFT
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {phase === 'start' && (
        <div className={stil.blatt} data-unten="">
          <p className={stil.oben}>Probe · Pinguin-Kartrennen</p>
          <h1>Burghof-Ring</h1>
          <p className={stil.klein}>3 Runden gegen Kalle, Fiete und Ida. Gas gibt das Kart selbst.</p>
          <p className={stil.frage}>Wie willst du lenken?</p>
          <div className={stil.wahl}>
            <button type="button" data-an={lenkart === 'neigen' ? '' : undefined} onClick={() => void waehle('neigen')}>
              📱 Neigen
            </button>
            <button type="button" data-an={lenkart === 'tasten' ? '' : undefined} onClick={() => void waehle('tasten')}>
              ◀ ▶ Tasten
            </button>
          </div>
          <ul className={stil.tipps}>
            <li>
              <b>Drift</b> halten und in die Kurve lenken: Funken werden blau, orange, lila. Gegenlenken macht den Drift weit,
              loslassen = Schub.
            </li>
            <li>
              <b>Raketenstart:</b> Drift drücken, kurz bevor die Ampel auf LOS springt. <b>Trick:</b> Drift antippen in der
              Luft.
            </li>
            <li>
              <b>⏪</b> bremst und fährt rückwärts — raus aus jeder Ecke.
            </li>
            <li>
              <b>Eiswürfel</b> geben ein Item — wer hinten liegt, bekommt Stärkeres. Der Item-Knopf zündet;{' '}
              <b>Bremse dabei halten</b> wirft nach hinten.
            </li>
            <li>Orange Pfeile auf der Straße geben Turbo.</li>
          </ul>
          <button type="button" className={stil.los} onClick={starten}>
            Los geht's
          </button>
        </div>
      )}

      {hochkant && !AUTO && (
        <div className={stil.drehen}>
          <span className={stil.drehenZeichen}>📱</span>
          <b>Handy quer drehen</b>
          <span>Das Kartrennen fährt man im Querformat.</span>
        </div>
      )}

      {phase === 'ziel' && (
        <div className={stil.blatt}>
          <p className={stil.oben}>Ziel!</p>
          <h1>{platz === 1 ? 'Gewonnen!' : `Platz ${platz}`}</h1>
          <ol className={stil.ergebnis}>
            {r.fahrer
              .map((f, i) => ({ f, platz: plaetze(r)[i]! }))
              .sort((a, b) => a.platz - b.platz)
              .map(({ f, platz: p }) => (
                <li key={f.name} data-ich={f === ich ? '' : undefined}>
                  <span>{p}.</span>
                  {/* Das Porträt des Skins, der Rand in Kartfarbe — so erkennt man sich wieder. */}
                  <img className={stil.gesicht} src={portraitVon(figurVonSkin(`skin-${f.figur}`))} style={{ borderColor: f.farbe }} alt="" draggable={false} />
                  <b>{f.name}</b>
                  <em>{f.kart.ziel !== null ? zeitText(f.kart.ziel) : '…'}</em>
                </li>
              ))}
          </ol>
          <button type="button" className={stil.los} onClick={starten}>
            Nochmal
          </button>
        </div>
      )}
    </div>
  );
}

export default ProbeKart;
