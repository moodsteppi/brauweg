/**
 * Probe des Pinguin-Kartrennens: `/probe/kart` (Robin, 06.12.2026: „wenn du
 * das kochst wär genial").
 *
 * Allein ohne Netz: Burghof-Ring gegen drei Bots. Bühne, Anzeige und
 * Steuerung kommen aus `Rennbild.tsx` (dasselbe wie online); hier stehen nur
 * die Wahlphase (Baukasten, seit 09.12.2026 statt Startblatt und Kameraflug)
 * und das Ergebnis.
 */

import { useEffect, useRef, useState } from 'react';

import { api } from '../../api';
import { figurVonSkin } from '../../spind/skin';
import { klangWecken } from './klang';
import { wahlLaden } from './baukasten';
import { botWahlMerken, gemerkteBotWahl } from './botwahl';
import { botStaerkeSetzen, figurenVerteilen, neuesRennen, plaetze, type Rennen, teileSetzen } from './rennen';
import { Ergebnisliste, type Lenkart, lenkartLaden, querFesthalten, Rennbild, zeilenAusRennen } from './Rennbild';
import { Wahlphase } from './Wahlphase';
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
  /** Für welchen Lauf die Bühne steht; vorher bleibt „Bereit!“ ein Ladebalken. */
  const [geladenLauf, setGeladenLauf] = useState(-1);
  const [botWahl, setBotWahl] = useState(gemerkteBotWahl);
  const rennen = useRef<Rennen>(neuesRennen(strecke, 'Du', '#3d9a4a', AUTO, skin, wahlLaden(), gemerkteBotWahl()));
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

  // „Bereit!“ in der Wahlphase: Die Bühne steht schon, nur die Teile kommen noch ins wartende Kart — ein neues
  // Rennen hieße eine neue Bühne, und die lüde alles noch einmal.
  const starten = (teile: Parameters<typeof teileSetzen>[2]): void => {
    querFesthalten();
    // Der Ton braucht diese Geste: Ohne sie bleibt der AudioContext auf iOS stumm.
    klangWecken();
    rennen.current.fahrer[rennen.current.ich]!.name = name;
    teileSetzen(rennen.current, rennen.current.ich, teile);
    setPhase('rennen');
  };
  // „Nochmal“: neues Rennen, neue Bühne, und wieder die Wahlphase davor — dort lädt sie.
  const nochmal = (): void => {
    rennen.current = neuesRennen(strecke, name, '#3d9a4a', AUTO, skin, wahlLaden(), gemerkteBotWahl());
    setLauf((n) => n + 1);
    setPhase('start');
  };

  const r = rennen.current;
  const platz = plaetze(r)[r.ich] ?? r.fahrer.length;

  return (
    <Rennbild rennen={rennen} lauf={lauf} laeuft={phase === 'rennen'} zeigen={phase !== 'start'} lenkart={lenkart} auto={AUTO} onZiel={() => setPhase((p) => (p === 'rennen' ? 'ziel' : p))} onGeladen={() => setGeladenLauf(lauf)}>
      {phase === 'start' && (
        <Wahlphase
          strecke={strecke.plan.name}
          ober={`${onZurueck ? 'Allein' : 'Probe'} · ${strecke.plan.runden} Runden · 3 Gegner`}
          kennung={strecke.plan.kennung}
          skin={skin}
          farbe="#3d9a4a"
          geladen={geladenLauf === lauf}
          lenkart={lenkart}
          onLenkart={setLenkart}
          onBereit={starten}
          bots={botWahl}
          onBots={(b) => {
            // Bot-Stärke (Robin, 09.12.2026): in Bot-Runden wählbar, Vorgabe je ein leichter, mittlerer, schwerer.
            botWahlMerken(b);
            setBotWahl(b);
            botStaerkeSetzen(rennen.current, b);
          }}
          {...(onZurueck ? { onZurueck } : {})}
        />
      )}

      {phase === 'ziel' && (
        <div className={stil.blatt}>
          <p className={stil.oben}>Ziel!</p>
          <h1>{platz === 1 ? 'Gewonnen!' : `Platz ${platz}`}</h1>
          <Ergebnisliste zeilen={zeilenAusRennen(r)} />
          <button type="button" className={stil.los} onClick={nochmal}>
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
