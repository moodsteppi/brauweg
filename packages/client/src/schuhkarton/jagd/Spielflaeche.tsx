/**
 * Eine laufende Fangjagd: Bild, Eingabe und Klang (starteJagd), darüber die Anzeige und für das Alien das Minispiel.
 *
 * Mit jedem Bild bewegt sich nur die Szene. React hört hier auf die Güte und, solange das Alien weg ist, auf dessen Aufgabe.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import type { Aktion, EreignisSicht, PflichtSicht, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../i18n';
import { ersteGuete, merkeNiedrig } from '../guete';
import type { Guete } from '../modelle/schnittstellen';
import { starteJagd } from './anschluss';
import { Minispiel } from './minispiele/Minispiel';
import { Anzeige } from './oberflaeche/Anzeige';
import type { Laut, Spielquelle } from './oberflaeche/lage';
import type { Spielablauf } from './spielablauf';
import type { Szene } from './szene';

export interface SpielflaecheProps {
  rolle: Rolle;
  verbunden: boolean;
  ablauf: Spielablauf;
  tu: (a: Aktion) => void;
  onVerlassen: () => void;
  /** Für Proben und Messungen. */
  onSzene?: (s: Szene | null) => void;
}

export function Spielflaeche({ rolle, verbunden, ablauf, tu, onVerlassen, onSzene }: SpielflaecheProps): ReactNode {
  const flaeche = useRef<HTMLDivElement>(null), szene = useRef<Szene | null>(null);
  const [guete, setGuete] = useState<Guete>(ersteGuete), [ohneBild, setOhneBild] = useState(false);
  /** Die Güte wechselt innerhalb der laufenden Jagd. Hinge der Aufbau an ihr, risse er dabei die ganze Szene ab. */
  const aktuell = useRef(guete);
  const laute = useRef<Laut[]>([]);
  const [quelle] = useState<Spielquelle>(() => ({
    sicht: () => ablauf.sicht,
    blick: () => ({ gier: szene.current?.kameraMensch.gier ?? 0, uebersicht: szene.current?.kameraAlien.uebersicht ?? false }),
    laute: () => laute.current,
    imBild: (ort) => szene.current?.imBild(ort) ?? true,
  }));

  useEffect(() => {
    try {
      const jagd = starteJagd({
        flaeche: flaeche.current!, rolle, guete: aktuell.current, ablauf,
        beiEreignis: (e: EreignisSicht) => { if (e.art === 'geraeusch') laute.current = [...laute.current.slice(-5), { x: e.x, z: e.z, um: performance.now() }]; },
        zuLangsam: merkeNiedrig,
        beiWechsel: (s) => { szene.current = s; onSzene?.(s); aktuell.current = 'niedrig'; setGuete('niedrig'); },
      });
      szene.current = jagd.szene;
      onSzene?.(jagd.szene);
      return () => { szene.current = null; onSzene?.(null); jagd.entsorgen(); };
    } catch (fehler) {
      // Ohne WebGL gibt es kein Bild; ein leerer Bildschirm ohne Erklärung wäre schlimmer.
      console.error('Schuhkarton: Szene', fehler);
      setOhneBild(true);
      return;
    }
  }, [ablauf, onSzene, rolle]);

  // ------------------------------------------------------------ Das Alien muss weg

  const [aufgabe, setAufgabe] = useState<{ pflicht: PflichtSicht; zeit: number } | null>(null);
  useEffect(() => {
    if (rolle !== 'alien') return;
    // Das Minispiel erkennt eine neue Antwort am neuen Objekt, und unveränderte Teile der Sicht behalten sonst ihres.
    ablauf.beiSicht = (s) => {
      const p = s.alien.pflicht;
      setAufgabe(p && { pflicht: { ...p, eigen: p.eigen && { ...p.eigen } }, zeit: s.zeit });
    };
    return () => { ablauf.beiSicht = null; setAufgabe(null); };
  }, [ablauf, rolle]);

  useEffect(() => {
    const vorher = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = vorher; };
  }, []);

  return (
    <div className="sk-spiel" data-rolle={rolle} data-guete={guete}>
      <div className="sk-flaeche" ref={flaeche} />
      {ohneBild && <p className="sk-meldung" role="alert">{t('schuhkarton.spiel.ohneWebgl')}</p>}
      <Anzeige quelle={quelle} verbunden={verbunden} tu={tu} springen={(an) => ablauf.springen(an)}
        onUebersicht={(an) => { if (szene.current) szene.current.kameraAlien.uebersicht = an; }} onVerlassen={onVerlassen} />
      {aufgabe && <Minispiel pflicht={aufgabe.pflicht} zeit={aufgabe.zeit} tu={tu} />}
    </div>
  );
}
