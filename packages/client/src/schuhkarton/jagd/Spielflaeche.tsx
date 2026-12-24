/**
 * Eine laufende Fangjagd: Bild, Eingabe und Klang (starteJagd), darüber die Anzeige und für das Alien das Minispiel.
 *
 * Mit jedem Bild bewegt sich nur die Szene. React hört hier auf die Güte, das ausgewählte Bauwerk und, solange das Alien
 * weg ist, auf dessen Aufgabe.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { sucheBauplatz } from '@brauweg/schuhkarton-kern/jagd/bauen';
import type { Aktion, BauOrt, BauwerkArt, PflichtSicht, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../i18n';
import { ersteGuete, merkeNiedrig } from '../guete';
import type { Guete } from '../modelle/schnittstellen';
import { starteJagd } from './anschluss';
import { Minispiel } from './minispiele/Minispiel';
import { Anzeige } from './oberflaeche/Anzeige';
import type { Spielquelle } from './oberflaeche/lage';
import type { Geist } from './oberflaeche/tun';
import type { Spielablauf } from './spielablauf';
import type { Szene } from './szene';

/** So oft rastet das Geistbild neu ein (ms). Öfter sieht niemand, und das Suchen kostet Rechenzeit. */
const EINRASTEN_MS = 50;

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
  const [quelle] = useState<Spielquelle>(() => ({
    sicht: () => ablauf.sicht,
    gier: () => szene.current?.kameraMensch.blickgier ?? 0,
    aufSchirm: (ort) => szene.current?.aufSchirm(ort) ?? null,
  }));

  useEffect(() => {
    try {
      const jagd = starteJagd({
        flaeche: flaeche.current!, rolle, guete: aktuell.current, ablauf,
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

  // ------------------------------------------------------------ Bauen

  const [art, setArt] = useState<BauwerkArt | null>(null), [passt, setPasst] = useState(false);
  /** Wo das Geistbild gerade steht. Genau diesen Ort bekommt der Server; er sucht nicht selbst noch einmal. */
  const platz = useRef<BauOrt | null>(null);
  useEffect(() => {
    if (!art) return;
    const raste = (): void => {
      const s = ablauf.sicht, ich = s?.menschen.find((m) => m.id === s.ich.mensch);
      if (!s || !ich) return;
      const { ort, grund } = sucheBauplatz(ablauf.vorhersage.stand ?? ich, art, s);
      platz.current = grund === null ? ort : null;
      setPasst(platz.current !== null);
      szene.current?.geist(ort && { art, ort, passt: grund === null });
    };
    raste();
    const uhr = setInterval(raste, EINRASTEN_MS);
    return () => { clearInterval(uhr); platz.current = null; szene.current?.geist(null); };
  }, [ablauf, art]);
  const setzen = useCallback(() => {
    if (!art || !platz.current) return;
    ablauf.bauen(art, platz.current);
    setArt(null);
  }, [ablauf, art]);
  const geist: Geist | null = art && { bauwerk: art, passt };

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
      <Anzeige quelle={quelle} verbunden={verbunden} geist={geist} tu={tu} springen={(an) => ablauf.springen(an)}
        onWaehle={setArt} onSetzen={setzen} onVerlassen={onVerlassen} />
      {aufgabe && <Minispiel pflicht={aufgabe.pflicht} zeit={aufgabe.zeit} tu={tu} />}
    </div>
  );
}
