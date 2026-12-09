/**
 * Probe des Pinguin-Kartrennens: `/probe/kart` (Robin, 06.12.2026: „wenn du
 * das kochst wär genial").
 *
 * Allein ohne Netz: Burghof-Ring gegen drei Bots. Bühne, Anzeige und
 * Steuerung kommen aus `Rennbild.tsx` (dasselbe wie online); hier stehen nur
 * das Startblatt und das Ergebnis.
 */

import { useEffect, useRef, useState } from 'react';

import { api } from '../../api';
import { figurVonSkin } from '../../spind/skin';
import { klangWecken } from './klang';
import { BOT_WAHLEN, botWahlMerken, gemerkteBotWahl } from './botwahl';
import { figurenVerteilen, neuesRennen, plaetze, type Rennen } from './rennen';
import { Ergebnisliste, type Lenkart, lenkartLaden, Lenkwahl, querFesthalten, Rennbild, Tipps, zeilenAusRennen } from './Rennbild';
import { baueStrecke } from './strecke';
import { BURGHOF_RING, STRECKEN } from './strecken';
import stil from './kart.module.css';

type Phase = 'start' | 'rennen' | 'ziel';

/** `?auto`: Das eigene Kart fährt wie ein Bot und das Rennen startet sofort — zum Ansehen und Prüfen ohne Hände. */
const AUTO = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('auto');
// `?strecke=wolkeninsel` wählt eine andere Strecke aus `STRECKEN` (Probe der Wolkeninsel, 06.12.2026).
const STRECKE_PROBE = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('strecke') : null;
const strecke = baueStrecke((STRECKE_PROBE && STRECKEN[STRECKE_PROBE]) || BURGHOF_RING);
/** `?skin=tom` zum Ansehen eines Skins ohne Anmeldung; sonst der getragene Skin aus `me`. */
const SKIN_PROBE = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('skin') : null;

export function ProbeKart({ onZurueck }: { onZurueck?: () => void } = {}): React.JSX.Element {
  const [phase, setPhase] = useState<Phase>(AUTO ? 'rennen' : 'start');
  const [lenkart, setLenkart] = useState<Lenkart>(lenkartLaden);
  const [lauf, setLauf] = useState(0);
  const [skin, setSkin] = useState(() => figurVonSkin(SKIN_PROBE ? `skin-${SKIN_PROBE}` : null));
  const [name, setName] = useState('Du');
  const [geflogen, setGeflogen] = useState(AUTO);
  const [botWahl, setBotWahl] = useState(gemerkteBotWahl);
  const rennen = useRef<Rennen>(neuesRennen(strecke, 'Du', '#3d9a4a', AUTO, skin, undefined, gemerkteBotWahl()));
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

  const starten = (): void => {
    querFesthalten();
    // Der Ton braucht diese Geste: Ohne sie bleibt der AudioContext auf iOS stumm.
    klangWecken();
    rennen.current = neuesRennen(strecke, name, '#3d9a4a', AUTO, skin, undefined, gemerkteBotWahl());
    setLauf((n) => n + 1);
    setPhase('rennen');
  };

  const r = rennen.current;
  const platz = plaetze(r)[r.ich] ?? r.fahrer.length;

  return (
    <Rennbild rennen={rennen} lauf={lauf} laeuft={phase === 'rennen'} zeigen={phase !== 'start'} lenkart={lenkart} auto={AUTO} onZiel={() => setPhase((p) => (p === 'rennen' ? 'ziel' : p))} vorspann={{ ober: onZurueck ? 'Allein' : 'Probe' }} onVorspannEnde={() => setGeflogen(true)}>
      {phase === 'start' && geflogen && (
        <div className={stil.blatt} data-unten="">
          <p className={stil.oben}>{onZurueck ? 'Allein · Pinguin-Kartrennen' : 'Probe · Pinguin-Kartrennen'}</p>
          <h1>{strecke.plan.name}</h1>
          <p className={stil.klein}>3 Runden gegen Kalle, Fiete und Ida. Gas gibt das Kart selbst.</p>
          <Lenkwahl lenkart={lenkart} onWahl={setLenkart} />
          {/* Bot-Stärke (Robin, 09.12.2026): in Bot-Runden wählbar, Vorgabe je ein leichter, mittlerer, schwerer. */}
          <p className={stil.frage}>Bots</p>
          <div className={stil.wahl} style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            {BOT_WAHLEN.map((b) => (
              <button
                key={b.wert}
                type="button"
                style={{ minHeight: 38 }}
                data-an={botWahl === b.wert ? '' : undefined}
                onClick={() => {
                  botWahlMerken(b.wert);
                  setBotWahl(b.wert);
                }}
              >
                {b.name}
              </button>
            ))}
          </div>
          <Tipps />
          <button type="button" className={stil.los} onClick={starten}>
            Los geht's
          </button>
          {onZurueck && (
            <button type="button" className={stil.zurueck} onClick={onZurueck}>
              Zurück
            </button>
          )}
        </div>
      )}

      {phase === 'ziel' && (
        <div className={stil.blatt}>
          <p className={stil.oben}>Ziel!</p>
          <h1>{platz === 1 ? 'Gewonnen!' : `Platz ${platz}`}</h1>
          <Ergebnisliste zeilen={zeilenAusRennen(r)} />
          <button type="button" className={stil.los} onClick={starten}>
            Nochmal
          </button>
          {onZurueck && (
            <button type="button" className={stil.zurueck} onClick={onZurueck}>
              Zurück
            </button>
          )}
        </div>
      )}
    </Rennbild>
  );
}

export default ProbeKart;
