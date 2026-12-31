/**
 * Gießen: Der Topf steht aufgeschnitten da, damit man das Wasser darin sieht. Wer irgendwo auf der Karte hält, kippt die Kanne; loslassen
 * richtet sie wieder auf. Die Pflanze trinkt in kleinen und großen Schlucken, also muss man nachfüllen, aber nie bis zum Rand. Solange das
 * Wasser im Grünen steht, füllt sich der Ring, und die Pflanze richtet sich auf.
 */
import { useRef, type ReactNode } from 'react';

import { GIESSEN } from '@brauweg/schuhkarton-kern/jagd/fensterplatz';
import { imStreifen } from '@brauweg/schuhkarton-kern/jagd/knack/giessen';

import { FARBE } from '../../farben';
import { jetzt, useBilder } from '../minispiele/Buehne';
import { DUNKELGRUEN, EISEN, GRUEN, RAND, Svg, type Aufgabe, type Hand, type Spielteil } from './teil';

const WASSER = '#6db6d6', ERDE = '#7a5238', NASS = '#4f3a30', TON = FARBE.terrakotta;
/** Der Topf: oben breiter als unten. `leer` und `voll`: wie hoch das Wasser bei 0 und bei 1 steht. */
const TOPF = { x: 148, oben: 50, unten: 132, breit: 80, schmal: 62, leer: 128, voll: 55 } as const;
const TUELLE = { x: 206, y: 30 } as const;
/** So groß ist die Kanne, und so weit (Grad) kippt sie von und bis: Auch gekippt bleibt sie unter dem Satz darüber. */
const KANNE = { gross: 0.82, ruht: 10, giesst: -20 } as const;
const hoch = (pegel: number): number => TOPF.leer - (TOPF.leer - TOPF.voll) * pegel;
/** So breit (halb) ist der Topf auf dieser Höhe innen. */
const halb = (y: number): number => TOPF.schmal + ((TOPF.unten - y) / (TOPF.unten - TOPF.oben)) * (TOPF.breit - TOPF.schmal) - 5;
const VON = hoch(GIESSEN.streifen.von), BIS = hoch(GIESSEN.streifen.bis);
/** So lange (s) sieht man es überlaufen. */
const UEBER = 0.5;

const BLATT = 'M0 0C6 -9 17 -11 25 -5C19 3 8 6 0 0Z';
/** Fünf Blätter, links und rechts am Stiel: Seite, Höhe daran, Größe und wie weit sie schlaff hängen. */
const BLAETTER = [[1, -6, 1.3, 58], [-1, -9, 1.35, 62], [1, -20, 1.1, 74], [-1, -25, 1.05, 80], [1, -35, 0.85, 88]] as const;
/** So hoch ist der Stiel, wenn sie aufrecht steht, und so weit neigt er sich welk. */
const STIEL = { h: 42, neigt: 20, sinkt: 20 } as const;

export const giessen: Spielteil<Aufgabe<'giessen'>> = {
  zieht: true,
  taste: 'leer',
  hand(tisch): Hand {
    let finger = false;
    // In jedem Bild verglichen: Lehnt der Server es ab, geht es so gleich noch einmal hinaus.
    const gleiche = (): void => {
      const giesst = finger || tisch.druck();
      if (tisch.frei() && tisch.bild().aufgabe.giesst !== giesst) tisch.tu({ spiel: 'giessen', giesst, um: tisch.zeit() });
    };
    return { runter() { finger = true; gleiche(); }, hoch() { finger = false; gleiche(); }, bild: gleiche };
  },
  Bild({ tisch }): ReactNode {
    const wasser = useRef<SVGPathElement>(null), kante = useRef<SVGPathElement>(null), strahl = useRef<SVGGElement>(null), kanne = useRef<SVGGElement>(null), ring = useRef<SVGCircleElement>(null),
      band = useRef<SVGGElement>(null), ueber = useRef<SVGPathElement>(null), pflanze = useRef<SVGGElement>(null), kissen = useRef<SVGGElement>(null);
    const lauf = useRef({ um: jetzt(), kippt: 0, auf: 0, ueber: null as number | null });
    useBilder((um) => {
      const l = lauf.current, { aufgabe: a, gesperrt, fertig } = tisch.bild(), dt = Math.min(0.1, um - l.um), gut = fertig ? 1 : Math.min(1, a.gehalten / GIESSEN.halten);
      l.um = um;
      if (!gesperrt) l.ueber = null; else l.ueber ??= um;
      const seit = l.ueber === null ? null : um - l.ueber, rinnt = seit !== null && seit < UEBER;
      // Erst steht es bis zum Rand, dann versickert es bis dahin, wo es weitergeht.
      const pegel = seit === null ? a.pegel : a.pegel + (1 - a.pegel) * Math.max(0, 1 - seit / (2 * UEBER));
      const y = hoch(pegel), w = halb(y), u = halb(TOPF.leer), welle = Math.sin(um * 7) * (1 + 2 * a.strahl);
      const oben = `M${(TOPF.x - w).toFixed(1)} ${y.toFixed(1)}q${(w / 2).toFixed(1)} ${welle.toFixed(1)} ${w.toFixed(1)} 0t${w.toFixed(1)} 0`;
      wasser.current!.setAttribute('d', `${oben}L${TOPF.x + u} ${TOPF.leer}H${TOPF.x - u}Z`);
      kante.current!.setAttribute('d', oben);
      ueber.current!.style.opacity = rinnt ? '1' : '0';
      l.kippt += ((a.giesst ? 1 : 0) - l.kippt) * Math.min(1, dt * 14);
      kanne.current!.setAttribute('transform', `translate(${TUELLE.x} ${TUELLE.y}) rotate(${(KANNE.ruht + (KANNE.giesst - KANNE.ruht) * l.kippt).toFixed(1)}) scale(${KANNE.gross})`);
      const s = strahl.current!, dick = a.strahl;
      s.style.opacity = dick > 0.05 ? '1' : '0';
      for (const p of s.children) p.setAttribute('d', `M${TUELLE.x - 2} ${TUELLE.y + 2}Q${TUELLE.x - 13} ${TUELLE.y + 6} ${TUELLE.x - 16} ${Math.max(y, TUELLE.y + 12).toFixed(1)}`);
      s.children[0]!.setAttribute('stroke-width', (4 + 8 * dick).toFixed(1));
      s.children[1]!.setAttribute('stroke-width', (1 + 5 * dick).toFixed(1));
      band.current!.toggleAttribute('data-gut', !gesperrt && imStreifen(a));
      ring.current!.setAttribute('stroke-dasharray', `${(gut * 100).toFixed(1)} 200`);
      ring.current!.parentElement!.toggleAttribute('data-zaehlt', !gesperrt && imStreifen(a));
      l.auf += (gut - l.auf) * Math.min(1, dt * 6);
      const [stiel, ...blaetter] = pflanze.current!.children, neigt = 1 - l.auf;
      stiel!.setAttribute('d', `M0 0C0 ${-STIEL.h * 0.4} ${(STIEL.neigt * 0.2 * neigt).toFixed(1)} ${(-STIEL.h * (0.7 + 0.1 * neigt)).toFixed(1)} ${(STIEL.neigt * neigt).toFixed(1)} ${(STIEL.sinkt * neigt - STIEL.h).toFixed(1)}`);
      blaetter.forEach((b, i) => { const [seite, h, gross, haengt] = BLAETTER[i]!, t = -h / STIEL.h; b.setAttribute('transform', `translate(${(STIEL.neigt * neigt * t * t).toFixed(1)} ${(h + STIEL.sinkt * 0.8 * neigt * t * t).toFixed(1)}) scale(${seite * gross} ${gross}) rotate(${(haengt * neigt + 2 * Math.sin(um * 2 + i)).toFixed(1)})`); });
      kissen.current!.toggleAttribute('data-an', a.giesst);
    });
    const { x, oben, unten, breit, schmal } = TOPF, wand = `M${x - breit} ${oben}L${x - schmal} ${unten}H${x + schmal}L${x + breit} ${oben}`;
    const [bv, bb] = [halb(VON), halb(BIS)];
    return (
      <Svg>
        <path d={`${wand}Z`} fill={ERDE} />
        <path ref={wasser} fill={NASS} /><path ref={kante} fill="none" stroke={WASSER} strokeWidth="6" />
        {/* Hier soll es stehen. */}
        <g ref={band} className="skk-pegel">
          <path d={`M${x - bb} ${BIS}H${x + bb}L${x + bv} ${VON}H${x - bv}Z`} fill={GRUEN} />
          <path d={`M${x - bb} ${BIS}H${x + bb}M${x - bv} ${VON}H${x + bv}`} stroke={FARBE.creme} strokeWidth="3" strokeDasharray="7 6" fill="none" />
        </g>
        <path d={wand} fill="none" stroke={FARBE.tinte} strokeWidth="15" strokeLinejoin="round" /><path d={wand} fill="none" stroke={TON} strokeWidth="8" strokeLinejoin="round" />
        <path ref={ueber} d={`M${x - breit - 3} ${oben - 4}q-9 5 -7 40q2 12 -8 46M${x + breit + 3} ${oben - 4}q9 5 7 34q-2 14 8 52M${x - breit} ${oben - 5}H${x + breit}`} fill="none" stroke={WASSER} strokeWidth="7" strokeLinecap="round" style={{ opacity: 0 }} />
        {/* Links im Topf, damit rechts zu sehen bleibt, wo das Wasser steht. Welk hängt sie über die Erde. */}
        <g ref={pflanze} transform={`translate(${x - 34} ${oben + 4})`}>
          <path fill="none" stroke={DUNKELGRUEN} strokeWidth="5" strokeLinecap="round" />
          {BLAETTER.map(([, h]) => <path key={h} d={BLATT} fill={FARBE.blattgruen} {...RAND} strokeWidth="3" />)}
        </g>
        <g ref={strahl} fill="none" strokeLinecap="round" style={{ opacity: 0 }}><path stroke={FARBE.tinte} /><path stroke={WASSER} /></g>
        {/* Ihr Drehpunkt ist die Tülle: So trifft der Strahl immer dieselbe Stelle. */}
        <g ref={kanne}>
          <path d="M0 0L34 22" stroke={FARBE.tinte} strokeWidth="13" strokeLinecap="round" /><path d="M0 0L34 22" stroke={EISEN} strokeWidth="6" strokeLinecap="round" />
          <path d="M83 6C104 0 106 34 82 34" fill="none" stroke={FARBE.tinte} strokeWidth="11" /><path d="M83 6C104 0 106 34 82 34" fill="none" stroke={EISEN} strokeWidth="4.5" />
          <path d="M34 -6H84L88 42H30Z" fill={EISEN} {...RAND} /><path d="M33 8H85" stroke={FARBE.tinte} strokeWidth="2.5" /><path d="M29 -6H89" {...RAND} strokeWidth="7" />
          <path d="M59 16c7 9 8 12 8 15a8 8 0 0 1-16 0c0-3 1-6 8-15Z" fill={WASSER} stroke={FARBE.tinte} strokeWidth="2.5" />
        </g>
        <g ref={kissen} className="skk-kissen" transform="translate(300 112)">
          <rect x="-46" y="-14" width="92" height="40" rx="14" fill={FARBE.tinte} />
          <g>
            <rect x="-46" y="-20" width="92" height="40" rx="14" fill={FARBE.creme} {...RAND} />
            <path d="M-13 9V0a13 13 0 0 1 26 0V9M-6.5 12V0a6.5 6.5 0 0 1 13 0V12M0 0V13" fill="none" stroke={FARBE.tinte} strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>
        <g transform="translate(30 70)">
          <g className="skk-uhr">
            <circle r="21" fill={FARBE.creme} {...RAND} strokeWidth="14" /><circle r="21" fill="none" stroke={FARBE.creme} strokeWidth="7" />
            <circle ref={ring} r="21" fill="none" stroke={GRUEN} strokeWidth="7" pathLength="100" strokeLinecap="butt" transform="rotate(-90)" />
            <path d="M0 13V-1M0 2C-3 -8 -10 -10 -14 -9C-13 -1 -8 3 0 2ZM0 -2C2 -11 8 -13 13 -12C12 -4 7 -1 0 -2Z" fill={GRUEN} stroke={FARBE.tinte} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
          </g>
        </g>
      </Svg>
    );
  },
};
