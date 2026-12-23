/**
 * Klammer um eine laufende Runde: Szene, Eingabe und die neue Anzeige. Dieselben Angaben wie die erste Fassung
 * unter oberflaeche/Spielflaeche.tsx, damit der Wechsel eine Importzeile ist.
 *
 * Was sich in jedem Bild bewegt (Welle an der Figur, Lupe, Lichtfleck), läuft an React vorbei direkt ins DOM.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { HAUS, zimmerMitte } from '@brauweg/schuhkarton-kern/haus';
import type { Aktion, Punkt, Zimmer } from '@brauweg/schuhkarton-kern/typen';

import { t } from '../../../i18n';
import { alienEingabe } from '../../eingabe/alien';
import { HALTEN_MS, menschEingabe, type MenschEingabe } from '../../eingabe/mensch';
import { alienKamera, menschKamera, stickZuWelt } from '../../kamera';
import type { Kopf, Lage } from '../../netz';
import type { Bild, Spielablauf } from '../../spielablauf';
import { Szene, type Guete } from '../../szene';
import { eigeneFigur, festgehalten } from '../../vorhersage';
import { Anzeige, type Tasten } from './Anzeige';
import { useAnzeigelage } from './anzeigelage';
import { fuehle } from './fuehlbar';
import { Lupe } from './lupe';
import type { Druckstand } from './MenschTeil';
import { aufBild, Kamerafolge, menschUnter } from './ziel';

import './spiel.css';

/** Höhe der Hand über dem Boden: offen darüber schwebend, zupackend, mit etwas darin. */
const HANDHOEHE = { offen: 1.9, greift: 0.9, haelt: 2.4 } as const;
const GUETE_ABLAGE = 'schuhkarton-guete';

function ersteGuete(): Guete {
  const gewuenscht = new URLSearchParams(location.search).get('guete');
  if (gewuenscht === 'hoch' || gewuenscht === 'niedrig') return gewuenscht;
  try { if (sessionStorage.getItem(GUETE_ABLAGE) === 'niedrig') return 'niedrig'; } catch { /* Ohne Ablage wird eben neu gemessen. */ }
  return globalThis.matchMedia?.('(pointer: coarse)').matches ? 'niedrig' : 'hoch';
}
const prozent = (x: number): string => `${(x * 100).toFixed(2)}%`;
const imHaus = (p: Punkt, zimmer: Zimmer): boolean => p.x > 0 && p.x < zimmer * HAUS.zimmerBreite && p.z > 0 && p.z < HAUS.tiefe;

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
  const welle = useRef<HTMLDivElement>(null), puls = useRef<HTMLElement>(null), geraeusche = useRef<HTMLDivElement>(null);
  const [guete, setGuete] = useState<Guete>(ersteGuete);
  const [ohneBild, setOhneBild] = useState(false);
  const [druck, setDruck] = useState<Druckstand>('los');
  const mensch = useRef<MenschEingabe | null>(null);
  const tasten = useMemo<Tasten>(() => ({ zeichen: () => undefined, ziffer: () => false, geschenk: () => undefined, pruefen: () => undefined }), []);
  const anzeige = useAnzeigelage(ablauf);
  const { rolle } = kopf;

  /** Die Antwort auf den eigenen Finger an der eigenen Figur, ohne auf den Server zu warten. */
  const zeigePuls = useCallback(() => {
    const ruhig = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    puls.current?.animate?.(
      ruhig ? [{ opacity: 0.9 }, { opacity: 0 }] : [{ opacity: 0.95, transform: 'scale(0.55)' }, { opacity: 0, transform: 'scale(1.35)' }],
      { duration: 420, easing: 'ease-out' });
  }, []);

  useEffect(() => {
    let szene: Szene;
    const folge = new Kamerafolge(), feld = flaeche.current!;
    const lupe = rolle === 'alien' ? new Lupe(feld) : null;
    let leinwand: HTMLCanvasElement | null = null, zuletzt = 0;

    /** Setzt die Welle an die Figur und die Geräusche an ihre Zimmer. */
    const stelle = (b: Bild, jetzt: number): void => {
      const dt = Math.min(0.1, zuletzt === 0 ? 0 : jetzt - zuletzt), seiten = (halter.current?.clientWidth || 1) / (halter.current?.clientHeight || 1), s = b.bis;
      zuletzt = jetzt;
      const ich = eigeneFigur(s), w = welle.current;
      if (w && ich) {
        const ort = { x: b.eigen?.x ?? ich.x, y: ich.y, z: b.eigen?.z ?? ich.z };
        const p = ich.ort === 'frei' ? null : aufBild(folge.folge(menschKamera({ ...ort, ort: ich.ort }, s.zimmer, szene.gier), dt), { ...ort, y: ort.y + (ich.ort === 'haus' ? HAUS.boden : 0) }, seiten);
        w.hidden = !p;
        if (p) { w.style.left = prozent(p.x); w.style.top = prozent(p.y); w.style.height = prozent(p.jeMeter); }
      }
      if (geraeusche.current && b.alien && s.blind) {
        const k = alienKamera(s.zimmer, b.alien.drehung, seiten);
        for (const el of geraeusche.current.children as HTMLCollectionOf<HTMLElement>) {
          const z = Number(el.dataset.zimmer) as Zimmer, p = z <= s.zimmer ? aufBild(k, { ...zimmerMitte(z), y: HAUS.boden }, seiten) : null;
          el.hidden = !p;
          if (p) { el.style.left = prozent(p.x); el.style.top = prozent(p.y); el.style.height = prozent(p.jeMeter * 3); }
        }
      }
    };

    try {
      szene = new Szene({
        halter: halter.current!, guete,
        bild: (jetzt) => {
          const b = ablauf.bild(jetzt);
          if (b) {
            stelle(b, jetzt);
            // Läuft gleich nach diesem Rückruf, also nach dem Zeichnen und noch vor dem Leeren des Puffers.
            if (lupe) {
              const hand = ablauf.hand.hand;
              lupe.unter(hand && !b.bis.alien.haelt ? menschUnter(b.bis.menschen, hand) : null);
              queueMicrotask(() => lupe.zeichne(leinwand));
            }
          }
          return b;
        },
        zuLangsam: () => {
          if (guete === 'niedrig') return;
          try { sessionStorage.setItem(GUETE_ABLAGE, 'niedrig'); } catch { /* siehe ersteGuete */ }
          setGuete('niedrig');
        },
        ...(rolle === 'alien' ? {
          scharf: (s) => {
            const stil = schleier.current?.style;
            if (!stil) return;
            // Ohne Lichtfleck liegt seine Mitte draußen, sonst bliebe in der Bildmitte ein heller Punkt stehen.
            stil.setProperty('--sk-x', prozent(s?.x ?? -1));
            stil.setProperty('--sk-y', prozent(s?.y ?? 0.5));
            stil.setProperty('--sk-rx', prozent(Math.max(0.001, s?.rx ?? 0)));
            stil.setProperty('--sk-ry', prozent(Math.max(0.001, s?.ry ?? 0)));
          },
        } : {}),
      });
      leinwand = halter.current!.querySelector('canvas');
    } catch (fehler) {
      // Ohne WebGL gibt es kein Bild; ein leerer Bildschirm ohne Erklärung wäre schlimmer.
      console.error('Schuhkarton: Szene', fehler);
      lupe?.entsorgen();
      setOhneBild(true);
      return;
    }
    onSzene?.(szene);

    let eingabe: { entsorgen(): void };
    if (rolle === 'mensch') {
      let halteUhr: ReturnType<typeof setTimeout> | undefined;
      const e = menschEingabe(feld, tu, () => !!ablauf.sicht && festgehalten(eigeneFigur(ablauf.sicht)), {
        zeichen: () => tasten.zeichen(),
        druck: (an) => {
          clearTimeout(halteUhr);
          setDruck(an ? 'druck' : 'los');
          if (!an) return;
          fuehle('druck');
          zeigePuls();
          halteUhr = setTimeout(() => { setDruck('haelt'); fuehle('halten'); }, HALTEN_MS);
        },
      });
      const ziffer = (ev: KeyboardEvent): void => {
        const n = /^(?:Digit|Numpad)([1-9])$/.exec(ev.code);
        if (n && !ev.repeat && !ev.ctrlKey && !ev.metaKey && !ev.altKey) tasten.ziffer(Number(n[1]));
      };
      window.addEventListener('keydown', ziffer);
      mensch.current = e;
      ablauf.richtung = () => { const r = e.richtung(); return stickZuWelt(r.rechts, r.vor, szene.gier); };
      eingabe = { entsorgen: () => { clearTimeout(halteUhr); window.removeEventListener('keydown', ziffer); e.entsorgen(); } };
    } else {
      let becher: Punkt | null = null, griff = false, gefuehlt = false;
      eingabe = alienEingabe(feld, {
        boden: (x, y) => szene.bodenpunkt(x, y, 0.8),
        fuehre: (p, greift) => {
          const s = ablauf.sicht, haelt = s?.alien.haelt != null;
          ablauf.hand.fuehre({ ...p, y: haelt ? HANDHOEHE.haelt : greift ? HANDHOEHE.greift : HANDHOEHE.offen }, greift);
          if (greift === griff) return;
          griff = greift;
          // Draußen auf dem Tisch fängt dieselbe Bewegung mit dem Becher, sobald dort jemand rennt.
          if (greift && s && !imHaus(p, s.zimmer) && (s.uhr.phase === 'tischflucht' || s.menschen.some((m) => m.ort === 'tisch'))) {
            becher = { x: p.x, z: p.z };
            tu({ art: 'becher', ...becher, unten: true });
          }
        },
        loslassen: () => {
          griff = false;
          ablauf.hand.loslassen();
          if (becher) { tu({ art: 'becher', ...becher, unten: false }); becher = null; }
        },
        drehen: (um) => ablauf.drehen(um),
        geschenk: () => tasten.geschenk(),
        pruefen: () => tasten.pruefen(),
        ziffer: (n) => tasten.ziffer(n),
        finger: (f) => {
          if (f?.greift && !gefuehlt) fuehle('halten');
          gefuehlt = f?.greift ?? false;
          lupe?.zeige(f && !ablauf.sicht?.blind ? f : null);
        },
      });
    }
    return () => {
      ablauf.richtung = () => ({ x: 0, z: 0 });
      eingabe.entsorgen();
      mensch.current = null;
      setDruck('los');
      lupe?.entsorgen();
      szene.entsorgen();
    };
  }, [ablauf, guete, onSzene, rolle, tasten, tu, zeigePuls]);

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
      {rolle === 'mensch' && (
        <div className="sks-welle" ref={welle} data-stufe={kopf.phase === 'ende' ? 0 : anzeige?.laerm ?? 0} aria-hidden="true" hidden>
          <i /><i /><i /><b ref={puls} />
        </div>
      )}
      {ohneBild && <p className="sk-meldung" role="alert">{t('schuhkarton.spiel.ohneWebgl')}</p>}
      <Anzeige kopf={kopf} verbindung={lage} lage={anzeige} druck={druck} tasten={tasten} tu={tu} geraeusche={geraeusche}
        onRunter={() => mensch.current?.druecken()} onHoch={() => mensch.current?.loslassen()} onVerlassen={onVerlassen} />
      <p className="sk-quer">{t('schuhkarton.spiel.quer')}</p>
    </div>
  );
}
