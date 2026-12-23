/** Klammer um eine laufende Runde: Szene, Eingabe und Anzeige. React zeichnet hier nur bei Änderungen am Kopf. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { grundflaeche } from '@brauweg/schuhkarton-kern/haus';
import type { Aktion, Punkt, Sicht } from '@brauweg/schuhkarton-kern/typen';

import { alienEingabe } from '../eingabe/alien';
import { menschEingabe, type MenschEingabe } from '../eingabe/mensch';
import { stickZuWelt } from '../kamera';
import type { Kopf, Lage } from '../netz';
import type { Spielablauf } from '../spielablauf';
import { Szene, type Guete } from '../szene';
import { wort } from '../text';
import { eigeneFigur, festgehalten } from '../vorhersage';
import { Anzeige, type Knoepfe } from './Anzeige';

/** Höhe der Hand über dem Boden: offen darüber schwebend, zupackend, mit etwas darin. */
const HANDHOEHE = { offen: 1.9, greift: 0.9, haelt: 2.4 } as const;
const GUETE_ABLAGE = 'schuhkarton-guete';

function ersteGuete(): Guete {
  const gewuenscht = new URLSearchParams(location.search).get('guete');
  if (gewuenscht === 'hoch' || gewuenscht === 'niedrig') return gewuenscht;
  try { if (sessionStorage.getItem(GUETE_ABLAGE) === 'niedrig') return 'niedrig'; } catch { /* Ohne Ablage wird eben neu gemessen. */ }
  return globalThis.matchMedia?.('(pointer: coarse)').matches ? 'niedrig' : 'hoch';
}

/** Das Möbel, über dem die Hand steht. */
export function moebelUnter(s: Sicht, p: Punkt): number | null {
  let bestes: number | null = null, weg = 1.2;
  for (const m of s.moebel) {
    const f = grundflaeche(m);
    const d = Math.hypot(Math.max(0, Math.abs(p.x - f.x) - f.b / 2), Math.max(0, Math.abs(p.z - f.z) - f.t / 2));
    if (d < weg) { weg = d; bestes = m.id; }
  }
  return bestes;
}

export interface SpielflaecheProps {
  kopf: Kopf;
  lage: Lage;
  ablauf: Spielablauf;
  tu: (a: Aktion) => void;
  onVerlassen: () => void;
  /** Für die Messung in proben/. */
  onSzene?: (s: Szene) => void;
}

export function Spielflaeche({ kopf, lage, ablauf, tu, onVerlassen, onSzene }: SpielflaecheProps): ReactNode {
  const flaeche = useRef<HTMLDivElement>(null), halter = useRef<HTMLDivElement>(null), schleier = useRef<HTMLDivElement>(null);
  const [guete, setGuete] = useState<Guete>(ersteGuete);
  const [ohneBild, setOhneBild] = useState(false);
  const mensch = useRef<MenschEingabe | null>(null);
  const { rolle } = kopf;

  const knoepfe = useMemo<Knoepfe>(() => ({
    druecken: () => mensch.current?.druecken(),
    loslassen: () => mensch.current?.loslassen(),
    zeichen: () => mensch.current?.zeichen(),
    geschenk: () => tu({ art: 'regal', auf: !(ablauf.sicht?.alien.eigen?.regal.offen ?? false) }),
    pruefen: () => {
      const s = ablauf.sicht, hand = ablauf.hand.hand;
      const moebel = s && hand && moebelUnter(s, hand);
      if (moebel !== null) tu({ art: 'pruefen', moebel });
    },
  }), [ablauf, tu]);

  useEffect(() => {
    let szene: Szene;
    try {
      szene = new Szene({
        halter: halter.current!, guete,
        bild: (jetzt) => ablauf.bild(jetzt),
        zuLangsam: () => {
          if (guete === 'niedrig') return;
          try { sessionStorage.setItem(GUETE_ABLAGE, 'niedrig'); } catch { /* siehe ersteGuete */ }
          setGuete('niedrig');
        },
        ...(rolle === 'alien' ? {
          scharf: (s) => {
            const stil = schleier.current?.style;
            if (!stil) return;
            stil.setProperty('--sk-x', `${((s?.x ?? 0.5) * 100).toFixed(2)}%`);
            stil.setProperty('--sk-y', `${((s?.y ?? 0.5) * 100).toFixed(2)}%`);
            stil.setProperty('--sk-rx', `${Math.max(0.1, (s?.rx ?? 0) * 100).toFixed(2)}%`);
            stil.setProperty('--sk-ry', `${Math.max(0.1, (s?.ry ?? 0) * 100).toFixed(2)}%`);
          },
        } : {}),
      });
    } catch (fehler) {
      // Ohne WebGL gibt es kein Bild; ein leerer Bildschirm ohne Erklärung wäre schlimmer.
      console.error('Schuhkarton: Szene', fehler);
      setOhneBild(true);
      return;
    }
    onSzene?.(szene);
    let eingabe: { entsorgen(): void };
    if (rolle === 'mensch') {
      const e = menschEingabe(flaeche.current!, tu, () => !!ablauf.sicht && festgehalten(eigeneFigur(ablauf.sicht)));
      mensch.current = e;
      ablauf.richtung = () => { const r = e.richtung(); return stickZuWelt(r.rechts, r.vor, szene.gier); };
      eingabe = e;
    } else {
      eingabe = alienEingabe(flaeche.current!, {
        boden: (x, y) => szene.bodenpunkt(x, y, 0.8),
        fuehre: (p, greift) => {
          const haelt = ablauf.sicht?.alien.haelt != null;
          ablauf.hand.fuehre({ ...p, y: haelt ? HANDHOEHE.haelt : greift ? HANDHOEHE.greift : HANDHOEHE.offen }, greift);
        },
        loslassen: () => ablauf.hand.loslassen(),
        drehen: (um) => ablauf.drehen(um),
        geschenk: knoepfe.geschenk,
        pruefen: knoepfe.pruefen,
      });
    }
    return () => {
      ablauf.richtung = () => ({ x: 0, z: 0 });
      eingabe.entsorgen();
      mensch.current = null;
      szene.entsorgen();
    };
  }, [ablauf, guete, knoepfe, onSzene, rolle, tu]);

  useEffect(() => {
    const vorher = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = vorher; };
  }, []);

  return (
    <div className="sk-spiel" data-rolle={rolle} data-guete={guete}>
      <div className="sk-flaeche" ref={flaeche}>
        <div className="sk-szene" ref={halter} />
        {rolle === 'alien' && <div className="sk-schleier" ref={schleier} data-blind={kopf.blind || undefined} />}
      </div>
      {ohneBild && <p className="sk-meldung" role="alert">{wort('Dieses Gerät kann die Szene nicht zeichnen (WebGL fehlt).', 'This device cannot draw the scene (WebGL is missing).')}</p>}
      <Anzeige kopf={kopf} lage={lage} knoepfe={knoepfe} onVerlassen={onVerlassen} />
      <p className="sk-quer">{wort('Dreh dein Handy quer.', 'Turn your phone sideways.')}</p>
    </div>
  );
}
