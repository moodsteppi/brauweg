/**
 * Eine laufende Fangjagd: Bild, Eingabe und Klang (starteJagd), darüber die Anzeige und das kleine Spiel, das gerade dran ist: beim
 * Alien die Aufgabe im Haus, beim Menschen das Schloss oder das Terrarium.
 *
 * Mit jedem Bild bewegt sich nur die Szene. React hört hier auf die Güte und auf das, was zu diesem kleinen Spiel gehört.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import { FLIEGERWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Aktion, AlienSicht, EreignisSicht, PflichtSicht, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../i18n';
import { ersteGuete, merkeNiedrig } from '../guete';
import type { Guete } from '../modelle/schnittstellen';
import { starteJagd } from './anschluss';
import { insBild } from './ebene';
import { useGeraete } from './eingabe/geraete';
import { laufAb } from './eingabe/mensch';
import { knackstelle, type Knackstelle } from './knackspiel/knackbuch';
import { Knackspiel } from './knackspiel/Knackspiel';
import { Minispiel } from './minispiele/Minispiel';
import { Terrariumspiel } from './terrarium/Terrariumspiel';
import type { Werkfeld } from './werkfeld/werkfeld';
import { Anzeige, type AnzeigeProps, type UebungAnzeige } from './oberflaeche/Anzeige';
import { STILLE, type Gehoert } from './oberflaeche/hinweis';
import { horchlage } from './oberflaeche/horchwarnung';
import type { Spielquelle } from './oberflaeche/lage';
import type { Spielablauf } from './spielablauf';
import type { Szene } from './szene';
import type { Zuschauerkamera } from './zuschauerkamera';

export interface SpielflaecheProps {
  rolle: Rolle;
  verbunden: boolean;
  ablauf: Spielablauf;
  tu: (a: Aktion) => void;
  onVerlassen: () => void;
  /** Nur in der Übung: der Satz zur Aufgabe und wohin sie schickt. */
  uebung?: UebungAnzeige;
  /** Für Proben und Messungen. */
  onSzene?: (s: Szene | null) => void;
}

function schaue(k: Zuschauerkamera | undefined, was: Parameters<AnzeigeProps['onZuschauen']>[0], s: Sicht | null): void {
  if (!k) return;
  if (was === 'haus') { if (k.art === 'haus') k.fliege(); else k.ganzesHaus(); }
  else if (was === 'naechster') k.folgeNaechstem(s?.menschen.map((m) => m.id) ?? [], 1 + (s?.weitere.length ?? 0));
  else k.folge(was.folge);
}

/**
 * Ein neuer Druck während des Films der eigenen Sabotage beendet ihn, gleich womit gedrückt wird und auch, wenn der Stick noch gehalten ist. Was der Knopf
 * sonst täte, geschieht dann nicht: Man sieht im Film ja nicht, wovor man steht. Nur springen darf man blind.
 */
function brichFilmAb(ablauf: Spielablauf): boolean {
  if (!ablauf.filmt) return false;
  ablauf.beiAufbruch?.();
  return true;
}

export function Spielflaeche({ rolle, verbunden, ablauf, tu, onVerlassen, uebung, onSzene }: SpielflaecheProps): ReactNode {
  useGeraete();
  const flaeche = useRef<HTMLDivElement>(null), szene = useRef<Szene | null>(null);
  const [guete, setGuete] = useState<Guete>(ersteGuete), [ohneBild, setOhneBild] = useState(false);
  /** Dort im Bild ist das Kaputte, sobald die Kamera des Alien davorsteht. Vorher wird noch nicht repariert. */
  const [davor, setDavor] = useState<{ x: number; y: number } | null>(null);
  /** Die Güte wechselt innerhalb der laufenden Jagd. Hinge der Aufbau an ihr, risse er dabei die ganze Szene ab. */
  const aktuell = useRef(guete);
  /** Woran gerade im Haus selbst gespielt wird, als Modell: was das Alien repariert oder was der Mensch am Terrarium tut. Es überlebt den Wechsel der Szene. */
  const werk = useRef<Werkfeld | null>(null), [haenge] = useState(() => (w: Werkfeld | null): void => { werk.current = w; szene.current?.werkfeld(w); });
  const gehoert = useRef<Gehoert>(STILLE);
  const uebt = useRef(uebung);
  uebt.current = uebung;
  const [quelle] = useState<Spielquelle>(() => ({
    sicht: () => ablauf.sicht,
    blick: () => ({ gier: szene.current?.kameraMensch.blickgier ?? 0, uebersicht: szene.current?.kameraAlien.uebersicht ?? false, hinein: ablauf.wirftHinein, ...(szene.current && { zuschauer: { art: szene.current.zuschauer.art, ziel: szene.current.zuschauer.ziel, filmt: szene.current.filmt } }) }),
    gehoert: () => gehoert.current,
    // Schilder und Pfeile kennen nur die Orte aus dem Kern.
    imBild: (ort) => szene.current?.imBild(insBild(ort)) ?? null,
    leute: () => szene.current?.leute() ?? [],
    zug: () => ablauf.zug,
    gerappelt: () => ablauf.gerappelt,
    ziel: () => uebt.current?.ziel ?? null,
  }));

  useEffect(() => {
    try {
      const jagd = starteJagd({
        flaeche: flaeche.current!, rolle, guete: aktuell.current, ablauf,
        beiEreignis: (e: EreignisSicht) => {
          const um = ablauf.sicht?.zeit ?? 0;
          // Kracht das Seil, steht fest, wer da hängt und wo: genau das, was sonst die Schallwelle verrät.
          if (e.art === 'echo' || e.art === 'seilkrach') gehoert.current = { ...gehoert.current, echos: [...gehoert.current.echos.slice(-5), { mensch: e.mensch, x: e.x, z: e.z, um }] };
          if (e.art === 'kreaturLaut' && rolle === 'alien') gehoert.current = { ...gehoert.current, tier: { x: e.x, z: e.z, um } };
          if (e.art === 'scheppern') gehoert.current = { ...gehoert.current, gescheppert: um };
          // Wer im Papierflugzeug hinausfliegt, rennt nicht durch den Garten: Dafür hat das Alien einen eigenen Satz.
          if (e.art === 'abflug' || (e.art === 'ausbruch' && e.durchgang === FLIEGERWEG.nr)) gehoert.current = { ...gehoert.current, abflug: um };
          if (e.art === 'laerm') gehoert.current = { ...gehoert.current, laerm: [...gehoert.current.laerm, { um, richtung: e.richtung }] };
          if ((e.art === 'krach' || e.art === 'raschelt' || e.art === 'terrariumLaerm') && e.mensch === ablauf.sicht?.ich.mensch) gehoert.current = { ...gehoert.current, krach: [...gehoert.current.krach, um] };
        },
        beiAnkunft: setDavor,
        zuLangsam: merkeNiedrig,
        beiWechsel: (s) => { szene.current = s; s.werkfeld(werk.current); onSzene?.(s); aktuell.current = 'niedrig'; setGuete('niedrig'); },
      });
      szene.current = jagd.szene;
      onSzene?.(jagd.szene);
      return () => { szene.current = null; onSzene?.(null); setDavor(null); jagd.entsorgen(); };
    } catch (fehler) {
      // Ohne WebGL gibt es kein Bild; ein leerer Bildschirm ohne Erklärung wäre schlimmer.
      console.error('Schuhkarton: Szene', fehler);
      setOhneBild(true);
      return;
    }
  }, [ablauf, onSzene, rolle]);

  // ------------------------------------------------------------ Das kleine Spiel

  const [stelle, setStelle] = useState<Knackstelle | null>(null), [horcht, setHorcht] = useState(false);
  const zeit = useCallback(() => ablauf.serverzeit(), [ablauf]);
  useEffect(() => {
    if (rolle !== 'mensch') return;
    ablauf.beiSicht = (s) => {
      setStelle(knackstelle(s));
      setHorcht(horchlage(s, s.menschen.find((f) => f.id === s.ich.mensch) ?? null, [])?.art === 'finger');
    };
    return () => { ablauf.beiSicht = null; setStelle(null); };
  }, [ablauf, rolle]);
  /** Wer vom Schloss weg will, zieht einfach: Der Finger gehört ab da der Spielfläche, als hätte er dort aufgesetzt. */
  const laufeWeg = useCallback((e: PointerEvent, ab: { x: number; y: number }): void => {
    if (flaeche.current) laufAb(flaeche.current, e, ab);
  }, []);
  const knackt = stelle !== null, rahmen = useRef<HTMLDivElement>(null);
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

  const [aufgabe, setAufgabe] = useState<{ alien: number; pflicht: PflichtSicht; pannen: AlienSicht['pannen']; zeit: number } | null>(null);
  useEffect(() => {
    if (rolle !== 'alien') return;
    // Das Minispiel erkennt eine neue Antwort am neuen Objekt, und unveränderte Teile der Sicht behalten sonst ihres.
    ablauf.beiSicht = (s) => {
      const p = s.alien.pflicht;
      setAufgabe(p && { alien: s.alien.nr, pflicht: { ...p, eigen: p.eigen && { ...p.eigen } }, pannen: s.alien.pannen, zeit: s.zeit });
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
      <Anzeige quelle={quelle} verbunden={verbunden} knackt={knackt} tu={(a) => { if (!brichFilmAb(ablauf)) tu(a); }} springen={(an) => { if (an) brichFilmAb(ablauf); ablauf.springen(an); }} onZiehen={() => ablauf.ziehe()}
        onGreifen={() => ablauf.greifeHier()} onSchlag={() => ablauf.schlage()} onHorchen={() => ablauf.horche()} onReparieren={(spiel) => ablauf.repariere(spiel)}
        onUebersicht={(an) => { if (szene.current) szene.current.kameraAlien.uebersicht = an; }}
        onZuschauen={(was) => schaue(szene.current?.zuschauer, was, ablauf.sicht)} onFilmweg={() => szene.current?.ueberspringeFilm()} onVerlassen={onVerlassen} uebung={uebung} />
      {stelle && (stelle.knack.ziel.art === 'terrarium'
        ? <Terrariumspiel stelle={stelle} zeit={zeit} schicke={(zug) => ablauf.knackzug(zug)} onAbbrechen={() => ablauf.lasse()} horcht={horcht} guete={guete} haenge={haenge} />
        : <Knackspiel stelle={stelle} zeit={zeit} schicke={(zug) => ablauf.knackzug(zug)} onWeg={laufeWeg} onAbbrechen={() => ablauf.lasse()} horcht={horcht} />)}
      {/* Ohne Bild fliegt auch nichts: Dann ist die Leiste gleich da. */}
      {aufgabe && <Minispiel {...aufgabe} fliegt={davor === null && !ohneBild} guete={guete} haenge={haenge} tu={tu} />}
    </div>
  );
}
