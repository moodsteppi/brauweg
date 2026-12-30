/**
 * Eine Schnur läuft kreuz und quer durch sechs Knöpfe. Man zieht die Knöpfe auseinander, bis sich nichts mehr kreuzt. Rot ist, was noch im Weg
 * ist. Der Finger nimmt den nächsten Knopf und behält den Abstand zu ihm: Er verdeckt ihn nicht, und beim Anfassen springt nichts.
 */
import { useRef } from 'react';

import { gewirr, knopfOrt } from '@brauweg/schuhkarton-kern/jagd/knack/knoten';
import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { useBilder } from '../minispiele/Buehne';
import { pfeilhand } from './pfeilhand';
import { aufKarte, RAND, ROT, SAND, Svg, Wahlring, Ziffer, type Aufgabe, type Hand, type Spielteil } from './teil';

const { knoepfe: ANZAHL } = KNACK.knoten;
/** Weiter weg meint niemand mehr einen Knopf. */
const GREIFT = 64;
/** Tempo der Pfeiltasten, in Einheiten der Karte je Sekunde. */
const TEMPO = 230;
/** Kleinere Bewegungen lohnen keinen Zug. */
const RUCK = 0.6;
const GARN = [FARBE.terrakotta, FARBE.blaugrau, FARBE.senf, FARBE.pflaume, FARBE.flieder, FARBE.schnabel] as const;

interface Knopfhand extends Hand { /** Diesen Knopf hat er gerade, mit dem Finger oder mit den Tasten. */ hat(): number | null; /** Diesen ziehen die Pfeile; null, solange niemand Tasten benutzt. */ wahl(): number | null; benutzt(): boolean }
export const knoten: Spielteil<Aufgabe<'knoten'>, Knopfhand> = {
  zieht: true,
  taste: 'pfeile',
  hand(tisch) {
    let griff: { nr: number; versatz: Stelle } | null = null, wahl = 0, mitTasten = false, benutzt = false, zog = false;
    /** Was ein halb gezogener Stick noch nicht weit genug schob, zählt im nächsten Bild mit. */
    let rest: Stelle = [0, 0];
    const pfeile = pfeilhand(tisch);
    const lege = (nr: number, ort: Stelle): void => {
      const [x, y] = knopfOrt(aufKarte(ort)), [ax, ay] = tisch.bild().aufgabe.knoepfe[nr]!;
      if (!tisch.frei() || Math.hypot(x - ax, y - ay) < RUCK) return;
      benutzt = true;
      tisch.sammle({ spiel: 'knoten', nr, ort: [x, y], um: tisch.zeit() });
    };
    return {
      hat: () => griff?.nr ?? (mitTasten ? wahl : null),
      wahl: () => (mitTasten ? wahl : null),
      benutzt: () => benutzt,
      runter(ort) {
        const { knoepfe } = tisch.bild().aufgabe, weit = knoepfe.map(([x, y]) => Math.hypot(x - ort[0], y - ort[1])), nr = weit.indexOf(Math.min(...weit)), [x, y] = knoepfe[nr]!;
        mitTasten = false;
        griff = weit[nr]! > GREIFT ? null : { nr, versatz: [x - ort[0], y - ort[1]] };
      },
      zieht(ort) { if (griff) lege(griff.nr, [ort[0] + griff.versatz[0], ort[1] + griff.versatz[1]]); },
      hoch() { griff = null; tisch.leere(); },
      taste(was) {
        const gezeigt = mitTasten;
        mitTasten = true;
        rest = [0, 0];
        // Wer noch keinen gewählt sah, sieht mit dem ersten Druck nur, wo es losgeht.
        if (was === 'druck' && !gezeigt) return;
        if (was === 'druck') wahl = (wahl + 1) % ANZAHL; else if (typeof was === 'number' && was >= 1 && was <= ANZAHL) wahl = was - 1;
      },
      bild(dt) {
        const { x, y } = pfeile();
        if ((!x && !y) || griff) { if (zog) tisch.leere(); zog = false; rest = [0, 0]; return; }
        mitTasten = zog = true;
        rest = [rest[0] + x * TEMPO * dt, rest[1] + y * TEMPO * dt];
        if (Math.hypot(...rest) < RUCK) return;
        const [ax, ay] = tisch.bild().aufgabe.knoepfe[wahl]!;
        lege(wahl, [ax + rest[0], ay + rest[1]]);
        rest = [0, 0];
      },
    };
  },
  Bild({ aufgabe, tisch, hand }) {
    const faeden = useRef<SVGGElement>(null), knoepfe = useRef<SVGGElement>(null), kreuze = useRef<SVGPathElement>(null), war = useRef(Infinity), stand = useRef('');
    useBilder(() => {
      const { aufgabe: a, fertig } = tisch.bild(), k = a.knoepfe, hat = hand.hat(), wahl = hand.wahl();
      [...knoepfe.current!.children].forEach((e, i) => { e.toggleAttribute('data-hat', hat === i); e.toggleAttribute('data-wahl', wahl === i); e.toggleAttribute('data-ruht', !hand.benutzt()); });
      const jetzt = `${k.join()} ${fertig}`;
      if (jetzt === stand.current) return;
      stand.current = jetzt;
      const g = gewirr(k), offen = g.faeden.size;
      [...faeden.current!.children].forEach((e, i) => {
        const [x, y] = k[i]!, [bx, by] = k[(i + 1) % ANZAHL]!;
        for (const p of e.children) p.setAttribute('d', `M${x} ${y}L${bx} ${by}`);
        e.toggleAttribute('data-stoert', g.faeden.has(i));
        e.toggleAttribute('data-gut', offen === 0);
      });
      k.forEach(([x, y], i) => { const e = knoepfe.current!.children[i]!; e.setAttribute('transform', `translate(${x} ${y})`); e.toggleAttribute('data-drauf', g.drauf.has(i)); });
      kreuze.current!.setAttribute('d', g.kreuze.map(([x, y]) => `M${(x - 5).toFixed(1)} ${(y - 5).toFixed(1)}l10 10m0 -10l-10 10`).join(''));
      if (offen < war.current && war.current < Infinity) fuehle('druck');
      war.current = offen;
    });
    return (
      <Svg>
        <rect x="3" y="3" width={KNACKFELD.b - 6} height={KNACKFELD.h - 6} rx="14" fill={SAND} {...RAND} />
        <rect x="10" y="10" width={KNACKFELD.b - 20} height={KNACKFELD.h - 20} rx="9" fill="none" stroke={FARBE.tinte} strokeWidth="2" strokeDasharray="7 6" opacity="0.3" />
        <g ref={faeden}>
          {aufgabe.knoepfe.map((_, i) => (
            <g key={i} className="skk-faden">
              <path stroke={FARBE.tinte} strokeWidth="11" strokeLinecap="round" /><path className="skk-garn" strokeWidth="6" strokeLinecap="round" /><path stroke={FARBE.creme} strokeWidth="2.5" strokeDasharray="2.5 6" opacity="0.65" />
            </g>
          ))}
        </g>
        <path ref={kreuze} fill="none" stroke={FARBE.creme} strokeWidth="4" strokeLinecap="round" />
        <g ref={knoepfe}>
          {aufgabe.knoepfe.map((_, i) => (
            <g key={i} className="skk-knopf">
              <circle className="skk-puls" r="17" fill="none" stroke={FARBE.creme} strokeWidth="6" />
              <g>
                <circle cy="3" r="16" fill={FARBE.tinte} opacity="0.3" />
                <circle r="16" fill={GARN[i]} {...RAND} /><circle r="10.5" fill="none" stroke={FARBE.tinte} strokeWidth="2" opacity="0.35" />
                {[[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.2" fill={FARBE.tinte} />)}
              </g>
              <circle className="skk-falsch" r="20" fill="none" stroke={ROT} strokeWidth="4" strokeDasharray="7 4" />
              <Wahlring r={26} />
              <Ziffer x={14} y={-14} n={i + 1} />
            </g>
          ))}
        </g>
      </Svg>
    );
  },
};
