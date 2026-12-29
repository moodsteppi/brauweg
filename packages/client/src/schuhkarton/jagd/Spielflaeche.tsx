/**
 * Eine laufende Fangjagd: Bild, Eingabe und Klang (starteJagd), darüber die Anzeige und das kleine Spiel, das gerade dran ist: beim
 * Alien die Aufgabe im Haus, beim Menschen das Schloss oder die Glaswand, hinter der er sitzt.
 *
 * Mit jedem Bild bewegt sich nur die Szene. React hört hier auf die Güte und auf das, was zu diesem kleinen Spiel gehört.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import { STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Aktion, AlienSicht, EreignisSicht, PflichtSicht, Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../i18n';
import { ersteGuete, merkeNiedrig } from '../guete';
import type { Guete } from '../modelle/schnittstellen';
import { starteJagd } from './anschluss';
import { laufAb } from './eingabe/mensch';
import { glasstelle, type Glasstelle } from './glasspiel/glasbuch';
import { Glaskarte } from './glasspiel/Glaskarte';
import { knackstelle, type Knackstelle } from './knackspiel/knackbuch';
import { Knackspiel } from './knackspiel/Knackspiel';
import { Minispiel } from './minispiele/Minispiel';
import { Anzeige } from './oberflaeche/Anzeige';
import { STILLE, type Gehoert } from './oberflaeche/hinweis';
import { horchlage } from './oberflaeche/horchwarnung';
import type { Spielquelle } from './oberflaeche/lage';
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
  const gehoert = useRef<Gehoert>(STILLE);
  const [quelle] = useState<Spielquelle>(() => ({
    sicht: () => ablauf.sicht,
    blick: () => ({ gier: szene.current?.kameraMensch.gier ?? 0, uebersicht: szene.current?.kameraAlien.uebersicht ?? false }),
    gehoert: () => gehoert.current,
    imBild: (ort) => szene.current?.imBild(ort) ?? null,
    zug: () => ablauf.vorhersage.zug,
  }));

  useEffect(() => {
    try {
      const jagd = starteJagd({
        flaeche: flaeche.current!, rolle, guete: aktuell.current, ablauf,
        beiEreignis: (e: EreignisSicht) => {
          const um = ablauf.sicht?.zeit ?? 0;
          if (e.art === 'echo') gehoert.current = { ...gehoert.current, echos: [...gehoert.current.echos.slice(-5), { mensch: e.mensch, x: e.x, z: e.z, um }] };
          if (e.art === 'scheppern') gehoert.current = { ...gehoert.current, gescheppert: um };
          if (e.art === 'ausbruch') gehoert.current = { ...gehoert.current, ausbruch: um };
          if (e.art === 'laerm') gehoert.current = { ...gehoert.current, laerm: [...gehoert.current.laerm, { um, richtung: e.richtung }] };
          if (e.art === 'krach' && e.mensch === ablauf.sicht?.ich.mensch) gehoert.current = { ...gehoert.current, krach: [...gehoert.current.krach, um] };
        },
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

  // ------------------------------------------------------------ Das kleine Spiel

  const [stelle, setStelle] = useState<Knackstelle | null>(null), [glas, setGlas] = useState<Glasstelle | null>(null), [horcht, setHorcht] = useState(false);
  const zeit = useCallback(() => ablauf.serverzeit(), [ablauf]);
  useEffect(() => {
    if (rolle !== 'mensch') return;
    ablauf.beiSicht = (s) => {
      setStelle(knackstelle(s));
      setGlas(glasstelle(s));
      setHorcht(horchlage(s, s.menschen.find((f) => f.id === s.ich.mensch) ?? null, [])?.art === 'finger');
    };
    return () => { ablauf.beiSicht = null; setStelle(null); setGlas(null); };
  }, [ablauf, rolle]);
  /** Wer vom Schloss weg will, zieht einfach: Der Finger gehört ab da der Spielfläche, als hätte er dort aufgesetzt. */
  const laufeWeg = useCallback((e: PointerEvent, ab: { x: number; y: number }): void => {
    if (flaeche.current) laufAb(flaeche.current, e, ab);
  }, []);
  const knackt = stelle !== null || glas !== null, rahmen = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!knackt) return;
    // Quer liegt die Karte rechts vor der Figur; hochkant und am großen Bildschirm liegt sie darunter.
    const miss = (): void => {
      const k = rahmen.current?.querySelector('.skk')?.getBoundingClientRect(), r = rahmen.current?.getBoundingClientRect(), kamera = szene.current?.kameraMensch;
      if (k && r && kamera) kamera.platz = k.left - r.left > r.width * 0.3 ? (k.left - r.left) / r.width : 1;
    };
    miss();
    window.addEventListener('resize', miss);
    return () => { window.removeEventListener('resize', miss); if (szene.current) szene.current.kameraMensch.platz = 1; };
  }, [knackt]);

  const [aufgabe, setAufgabe] = useState<{ pflicht: PflichtSicht; pannen: AlienSicht['pannen']; zeit: number } | null>(null);
  useEffect(() => {
    if (rolle !== 'alien') return;
    // Das Minispiel erkennt eine neue Antwort am neuen Objekt, und unveränderte Teile der Sicht behalten sonst ihres.
    ablauf.beiSicht = (s) => {
      const p = s.alien.pflicht;
      setAufgabe(p && { pflicht: { ...p, eigen: p.eigen && { ...p.eigen } }, pannen: s.alien.pannen, zeit: s.zeit });
    };
    return () => { ablauf.beiSicht = null; setAufgabe(null); };
  }, [ablauf, rolle]);

  useEffect(() => {
    const vorher = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = vorher; };
  }, []);

  return (
    <div ref={rahmen} className="sk-spiel" data-rolle={rolle} data-guete={guete}>
      <div className="sk-flaeche" ref={flaeche} />
      {ohneBild && <p className="sk-meldung" role="alert">{t('schuhkarton.spiel.ohneWebgl')}</p>}
      <Anzeige quelle={quelle} verbunden={verbunden} knackt={knackt} tu={tu} springen={(an) => ablauf.springen(an)} onZiehen={() => ablauf.ziehe()}
        onGreifen={() => szene.current?.greifeNaechsten()} onSchlag={() => ablauf.schlage()} onHorchen={() => ablauf.horche()} onReparieren={(spiel) => ablauf.repariere(spiel)}
        onUebersicht={(an) => { if (szene.current) szene.current.kameraAlien.uebersicht = an; }} onVerlassen={onVerlassen} />
      {stelle && <Knackspiel stelle={stelle} zeit={zeit} schicke={(zug) => ablauf.knackzug(zug)} onWeg={laufeWeg} onAbbrechen={() => ablauf.lasse()} horcht={horcht} />}
      {glas && <Glaskarte stelle={glas} zeit={zeit} schicke={(nr, um) => ablauf.glasschlag(nr, um)} />}
      {/* Vor dem Anpfiff steht das Alien nirgends davor: Dann geht die Karte in der Mitte auf. */}
      {aufgabe && <Minispiel {...aufgabe} von={aufgabe.pannen.some((p) => p.spiel === aufgabe.pflicht.spiel) ? szene.current?.imBild({ ...STATIONEN[aufgabe.pflicht.spiel], y: 3 }) ?? null : null} tu={tu} />}
    </div>
  );
}
