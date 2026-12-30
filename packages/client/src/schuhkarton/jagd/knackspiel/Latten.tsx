/** Vier Bretter vor der Klappe. Antippen nimmt eines weg, aber nur, wenn nichts mehr darauf liegt. */
import { useRef, useState } from 'react';

import { bedeckt, latteBei, ueberdeckt } from '@brauweg/schuhkarton-kern/jagd/knack/latten';
import type { Latte, LattenAufgabe, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { useBilder } from '../minispiele/Buehne';
import { Auswahl, RAND, SAND, Schlossbild, Svg, Wahlrahmen, Ziffer, type Aufgabe, type Hand, type Spielteil } from './teil';

const { breite: H } = KNACK.latten;
/** Nachbarn im Stapel unterscheiden sich deutlich; was oben liegt, sagt die Farbe nicht. */
const HOLZ = ['#c98f4e', '#e8c48c', '#b5793d', '#dcae6e'] as const;

const entlang = (l: Latte, weit: number): Stelle => [l.x + Math.cos(l.winkel) * weit, l.y + Math.sin(l.winkel) * weit];
/**
 * Wo auf jedem Brett seine Ziffer steht: dort, wo es am weitesten frei liegt. Gezählt wird von links nach rechts und nicht im Stapel,
 * sonst läse man die Lösung ab. Sie bleibt, wo sie ist, auch wenn der Stapel kleiner wird.
 */
export function ziffern(bretter: readonly Latte[]): { ort: Stelle; n: number }[] {
  const ganz: LattenAufgabe = { art: 'latten', bretter: [...bretter], weg: bretter.map(() => false) };
  const frei = ([x, y]: Stelle, nr: number): boolean => x > 14 && x < KNACKFELD.b - 14 && y > 13 && y < KNACKFELD.h - 13 && [[0, 0], [-9, -9], [9, -9], [-9, 9], [9, 9]].every(([u, v]) => latteBei(ganz, [x + u!, y + v!]) === nr);
  const orte = bretter.map((l, nr): Stelle => {
    // Ein Stück vom Ende weg, wo der Nagel sitzt; reicht der Platz nirgends, dann eben in die Mitte des Freien.
    const stellen = Array.from({ length: 41 }, (_, i) => ((i - 20) / 20) * (l.lang / 2 - 12)).sort((a, b) => Math.abs(Math.abs(a) - l.lang * 0.3) - Math.abs(Math.abs(b) - l.lang * 0.3)).map((w) => entlang(l, w));
    return stellen.find((o) => frei(o, nr)) ?? stellen.find((o) => latteBei(ganz, o) === nr) ?? [l.x, l.y];
  });
  const reihe = orte.map((_, i) => i).sort((a, b) => orte[a]![0] - orte[b]![0] || orte[a]![1] - orte[b]![1]);
  return orte.map((ort, i) => ({ ort, n: reihe.indexOf(i) + 1 }));
}

interface Lattenhand extends Hand { /** Dieses Brett ging eben nicht. */ falsch(): number | null; /** Dieses meinen Pfeile oder Stick. */ gewaehlt(): number | null }
export const latten: Spielteil<Aufgabe<'latten'>, Lattenhand> = {
  zieht: false,
  taste: 'wahl',
  hand(tisch) {
    let falsch: number | null = null;
    const wahl = new Auswahl(), orte = (): (Stelle | null)[] => { const a = tisch.bild().aufgabe; return ziffern(a.bretter).map((z, i) => (a.weg[i] ? null : z.ort)); };
    const nimm = (nr: number | null | undefined): void => {
      const a = tisch.bild().aufgabe;
      if (nr === null || nr === undefined || a.weg[nr] !== false) return;
      if (tisch.frei()) falsch = bedeckt(a, nr) ? nr : null;
      tisch.tu({ spiel: 'latten', nr, um: tisch.zeit() });
    };
    return {
      falsch: () => falsch,
      gewaehlt: () => wahl.nr,
      runter: (ort) => { wahl.nr = null; nimm(latteBei(tisch.bild().aufgabe, ort)); },
      taste: (was) => {
        if (typeof was === 'number') { nimm(ziffern(tisch.bild().aufgabe.bretter).findIndex((z) => z.n === was)); return; }
        if (was !== 'druck') { wahl.schiebe(was, orte()); return; }
        // Ohne Wahl zeigt der erste Druck nur, wo sie beginnt.
        if (wahl.nr === null) { wahl.erste(orte()); return; }
        nimm(wahl.nr);
        // Ist es weg, meint sie das nächste.
        if (tisch.bild().aufgabe.weg[wahl.nr]) wahl.erste(orte());
      },
    };
  },
  Bild({ aufgabe: a, gesperrt, hand }) {
    const rahmen = useRef<(SVGGElement | null)[]>([]);
    useBilder(() => rahmen.current.forEach((r, i) => r?.setAttribute('visibility', hand.gewaehlt() === i ? 'visible' : 'hidden')));
    const [namen] = useState(() => ziffern(a.bretter)), falsch = gesperrt ? hand.falsch() : null;
    /** Liegt auf dem, das eben nicht ging: Das muss zuerst weg. */
    const stoert = (nr: number): boolean => falsch !== null && nr > falsch && !a.weg[nr] && ueberdeckt(a.bretter[nr]!, a.bretter[falsch]!) > 0;
    const lage = (l: Latte, dx = 0, dy = 0): string => `translate(${l.x + dx} ${l.y + dy}) rotate(${(l.winkel * 180) / Math.PI})`;
    return (
      <Svg>
        <rect x="70" y="4" width="220" height="132" rx="12" fill={SAND} {...RAND} />
        <Schlossbild x={180} y={62} s={1.35} auf={a.weg.every(Boolean)} />
        {a.bretter.map((l, nr) => (
          <g key={nr} className="skk-latte" data-nr={nr} data-weg={a.weg[nr] || undefined} data-falsch={falsch === nr || undefined} data-stoert={stoert(nr) || undefined}>
            {/* Der Schatten fällt auf alles darunter: Daran sieht man, was oben liegt. */}
            <rect transform={lage(l, 4, 7)} x={-l.lang / 2} y={-H / 2} width={l.lang} height={H} rx="5" fill={FARBE.tinte} opacity="0.32" />
            <g transform={lage(l)}>
              <rect className="skk-brett" x={-l.lang / 2} y={-H / 2} width={l.lang} height={H} rx="5" fill={HOLZ[nr % HOLZ.length]} {...RAND} />
              <path d={`M${-l.lang / 2 + 22} -8H${l.lang * 0.1}M${-l.lang * 0.05} 7H${l.lang / 2 - 24}M${l.lang * 0.2} -6H${l.lang / 2 - 26}`} stroke={FARBE.tinte} strokeWidth="2" strokeLinecap="round" opacity="0.4" />
              {[-1, 1].map((s) => <circle key={s} cx={s * (l.lang / 2 - 10)} r="3.6" fill={FARBE.tinte} />)}
              <Wahlrahmen halter={(g) => { rahmen.current[nr] = g; }} x={-l.lang / 2 + 1} y={-H / 2 + 1} breit={l.lang - 2} hoch={H - 2} rund={4} />
            </g>
            <Ziffer x={namen[nr]!.ort[0]} y={namen[nr]!.ort[1]} n={namen[nr]!.n} />
          </g>
        ))}
      </Svg>
    );
  },
};
