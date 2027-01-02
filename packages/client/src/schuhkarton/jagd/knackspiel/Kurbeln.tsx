/**
 * Den Damm aufkurbeln, so schnell es geht. Gedreht wird an der Kurbel in der Welt: Um sie liegt ein Ring, darin kreist der Finger, und sie folgt ihm. Der Ring ist zugleich die einzige
 * Anzeige: voll und grün heißt schnell genug, rot und zitternd heißt, gleich quietscht es. Hat ein Alien es gehört, erscheint daran ein Ohr. Wer lieber tippt, hat die ganze Karte als Knopf.
 */
import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import { kurbeltempo } from '@brauweg/schuhkarton-kern/jagd/knack/kurbeln';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { FARBE } from '../../farben';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { useBilder } from '../minispiele/Buehne';
import { EIGENE_HAND, kurbelmitte } from '../modelle/wildgarten/kurbelblick';
import { Horchbild } from '../oberflaeche/Bilder';
import { GRUEN, RAND, ROT, Svg, type Aufgabe, type Bildprops, type Hand, type Spielteil, type Tisch } from './teil';

const Z = KNACK.kurbeln, r3 = (v: number): number => Math.round(v * 1000) / 1000;
/** So lange (s) bleiben das Ohr und der Satz stehen. */
const MERKT = 1.8;
/** Erst nach so viel von einer Umdrehung zurück gilt es als andersherum gedreht: Hin- und Herwackeln zählt nicht, aber beide Richtungen sind recht. */
const WENDET = 0.25;
/** So voll ist der Ring beim Höchsttempo, und in seinem Maß (Halbmesser 100) liegt er hier. */
const RING = { r: 82, dick: 20 } as const, UMFANG = 2 * Math.PI * RING.r;
/** Der Ring ist so viel größer als der Kreis, auf dem der Griff läuft: Die Hände daran bleiben darin zu sehen. Mindestens ist er so groß (px): Darunter kreist kein Daumen. */
const UM_DEN_GRIFF = 1.9, MINDESTENS = 84;

interface Kurbelhand extends Hand { /** Der Finger liegt in dieser Richtung (Umdrehungen ab oben, im Uhrzeigersinn) und wandert dann weiter. */ fasse(w: number): void; fuehre(w: number): void }
/** Nur was weiter ist als je zuvor, zählt. */
export class Drehsinn {
  private sinn = 0;
  private zurueck = 0;
  /** `d`: so weit drehte der Finger eben, mit Vorzeichen. Zurück kommt, wie viel davon kurbelt. */
  weiter(d: number): number {
    if (this.sinn === 0) this.sinn = Math.sign(d);
    this.zurueck -= d * this.sinn;
    if (this.zurueck > WENDET) { this.sinn = -this.sinn; this.zurueck = 0; return 0; }
    if (this.zurueck >= 0) return 0;
    const vor = -this.zurueck;
    this.zurueck = 0;
    return vor;
  }
}
const kuerzest = (w: number): number => w - Math.round(w);

function kurbelhand(tisch: Tisch<Aufgabe<'kurbeln'>>): Kurbelhand {
  let wo = 0, sinn = new Drehsinn();
  const drehe = (um: number): void => { if (um > 0 && tisch.frei()) tisch.sammle({ spiel: 'kurbeln', stand: r3(tisch.bild().aufgabe.stand + um), um: tisch.zeit() }); };
  const tippe = (): void => { EIGENE_HAND.kurbel += Z.tipp; drehe(Z.tipp); };
  return {
    runter: tippe,
    taste: (was) => { if (was === 'druck') tippe(); },
    // Der Griff springt auf dem kürzesten Weg unter den Finger; das zählt noch nicht.
    fasse(w) { wo = w; sinn = new Drehsinn(); EIGENE_HAND.kurbel += kuerzest(w - EIGENE_HAND.kurbel); },
    fuehre(w) { const d = kuerzest(w - wo); wo = w; EIGENE_HAND.kurbel += d; drehe(sinn.weiter(d)); },
  };
}

/** Der Ring um die Kurbel, über dem Spiel und unter der Karte. Nur er nimmt den Finger an: Daneben läuft man wie immer weg. */
function Ring({ tisch, hand }: Bildprops<Aufgabe<'kurbeln'>, Kurbelhand>): ReactNode {
  const flaeche = useRef<HTMLDivElement>(null), bogen = useRef<SVGCircleElement>(null), rahmen = useRef<HTMLDivElement>(null), ohr = useRef<HTMLSpanElement>(null), [mass, setMass] = useState({ b: 390, h: 844 }), finger = useRef<number | null>(null), gespuert = useRef<number | null>(null);
  useLayoutEffect(() => {
    const miss = (): void => { const { clientWidth: b, clientHeight: h } = flaeche.current!; if (b > 0 && h > 0) setMass({ b, h }); };
    miss();
    window.addEventListener('resize', miss);
    return () => window.removeEventListener('resize', miss);
  }, []);
  useBilder(() => {
    const { aufgabe: a } = tisch.bild(), zeit = tisch.zeit(), tempo = kurbeltempo(a, zeit), laeuft = a.ab !== null, anlauf = a.ab !== null && zeit < a.ab + Z.anlauf, genug = tempo >= Z.warnt;
    EIGENE_HAND.gedreht = a.geschafft; EIGENE_HAND.quietschUm = a.quietschUm;
    bogen.current!.setAttribute('stroke-dasharray', `${(UMFANG * Math.min(1, tempo / Z.hoechstens)).toFixed(1)} ${UMFANG.toFixed(1)}`);
    // Im Anlauf ist noch niemand zu langsam: Da wächst er nur.
    bogen.current!.setAttribute('stroke', genug ? GRUEN : anlauf ? FARBE.senf : ROT);
    const r = rahmen.current!.dataset;
    r.lage = a.stand === 0 ? 'wartet' : genug ? 'schnell' : laeuft && !anlauf ? 'knapp' : 'ruht';
    ohr.current!.hidden = a.gehoertUm === null || zeit - a.gehoertUm > MERKT;
    if (a.quietschUm !== null && a.quietschUm !== gespuert.current && zeit - a.quietschUm < MERKT) fuehle('warnung');
    gespuert.current = a.quietschUm;
  });
  const m = kurbelmitte(mass.b / mass.h), gross = Math.max(MINDESTENS, m.r * mass.h * UM_DEN_GRIFF);
  const wohin = (e: PointerEvent): number => { const k = rahmen.current!.getBoundingClientRect(); return Math.atan2(e.clientX - k.left - k.width / 2, k.top + k.height / 2 - e.clientY) / (2 * Math.PI); };
  const lass = (e: PointerEvent): void => { if (finger.current === e.pointerId) finger.current = null; };
  return (
    <div ref={flaeche} className="skk-welt">
      <div ref={rahmen} className="skk-ring" data-lage="wartet" style={{ left: m.x * mass.b - gross, top: m.y * mass.h - gross, width: 2 * gross, height: 2 * gross }}
        onPointerDown={(e) => { if (e.button > 0 || finger.current !== null) return; finger.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ } hand.fasse(wohin(e)); }}
        onPointerMove={(e) => { if (finger.current === e.pointerId) hand.fuehre(wohin(e)); }} onPointerUp={lass} onPointerCancel={lass} onLostPointerCapture={lass} onContextMenu={(e) => e.preventDefault()}>
        <svg viewBox="-100 -100 200 200" aria-hidden="true">
          <circle r={RING.r} fill="none" stroke={FARBE.tinte} strokeWidth={RING.dick + 8} />
          <circle r={RING.r} fill="none" stroke={FARBE.creme} strokeWidth={RING.dick} />
          <circle ref={bogen} r={RING.r} fill="none" strokeLinecap="butt" strokeWidth={RING.dick - 2} transform="rotate(-90)" />
          <g className="skk-ringhand"><path d={`M${-RING.r * 0.5} ${-RING.r * 0.87}A${RING.r} ${RING.r} 0 0 1 ${RING.r * 0.87} ${-RING.r * 0.5}`} fill="none" stroke={FARBE.terrakotta} strokeWidth="9" strokeLinecap="round" /><path d="M56 -52L82 -28L86 -62Z" fill={FARBE.terrakotta} {...RAND} strokeWidth="3" /></g>
        </svg>
        <span ref={ohr} className="skk-ohr" hidden><Horchbild /></span>
      </div>
    </div>
  );
}

export const kurbeln: Spielteil<Aufgabe<'kurbeln'>, Kurbelhand> = {
  zieht: false,
  taste: 'leer',
  satz: ({ quietschUm }, zeit) => (quietschUm !== null && zeit - quietschUm < MERKT ? 'fehler.kurbeln' : null),
  hand: kurbelhand,
  Welt: Ring,
  Bild: () => (
    <Svg>
      <g className="skk-tippknopf">
        <rect x="4" y="6" width="352" height="128" rx="30" fill={FARBE.senf} {...RAND} />
        <g className="skk-tipphand" transform="translate(40 30) scale(1.7)"><path d="M15 27V13a3 3 0 0 1 6 0v9-13a3 3 0 0 1 6 0v13-11a3 3 0 0 1 6 0v12-7a3 3 0 0 1 6 0v13c0 8-5 13-12 13-6 0-9-3-12-8l-6-9c-2-4 3-6 5-3Z" fill={FARBE.creme} {...RAND} strokeWidth="2.6" /></g>
        <text x="150" y="86" fill={FARBE.tinte} style={{ fontSize: 44 }}>{t('schuhkarton.jagd.tat.kurbeln')}</text>
      </g>
    </Svg>
  ),
};
