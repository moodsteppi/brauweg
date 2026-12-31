/**
 * Ein Kästchen, in das man hineinsieht. Man dreht das ganze Ding eine Viertelumdrehung, und der Schlüssel fällt, bis ihn eine Wand aufhält: antippen links
 * oder rechts, darüberwischen, Pfeile oder Stick. Gewertet wird jede Drehung sofort; das Bild holt sie der Reihe nach auf, damit man jede sieht.
 */
import { useRef } from 'react';

import type { Kipplage } from '@brauweg/schuhkarton-kern/jagd/knack/aufgaben';
import { FAELLT, falle, unten } from '@brauweg/schuhkarton-kern/jagd/knack/kippkasten';
import type { Seite, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { jetzt, klemme, useBilder, weich } from '../minispiele/Buehne';
import { Rundkissen, Schluesselbild, schwinge } from './mehrteile';
import { GRUEN, RAND, Svg, type Aufgabe, type Hand, type Spielteil } from './teil';

const { seite: N } = KNACK.kippkasten, F = 28, HALB = (N * F) / 2, RAHMEN = 9;
const X = KNACKFELD.b / 2, Y = KNACKFELD.h / 2, KISSEN = { weg: 128, r: 34 } as const;
/** So weit (Einheiten der Karte) wischt man für eine Drehung. */
const WISCH = 24;
/** Sekunden: so lange dreht es sich, ab da fällt er schon, und so schnell (Fächer je Sekunde zum Quadrat). */
const DREHT = 0.17, FALLAB = 0.1, SCHWERE = 150;

/** Die Mitte eines Fachs, von der Mitte des Kästchens aus. */
const mitte = (fach: number): Stelle => [((fach % N) + 0.5) * F - HALB, (Math.floor(fach / N) + 0.5) * F - HALB];
const SCHLEIM = 'M-11 6C-15 1-13-8-7-10C-4-14 4-13 7-9C13-9 15-1 11 4C13 10 5 13 1 10C-4 14-11 12-11 6Z';

interface Kipphand extends Hand { /** Wohin zuletzt gedreht wurde, und wann. */ eben(): { seite: Seite; um: number } | null }
interface Akt { von: Kipplage; nach: Kipplage; /** So viele Fächer fällt er; null: Er ist einfach wieder am Anfang. */ weit: number | null }

export const kippkasten: Spielteil<Aufgabe<'kippkasten'>, Kipphand> = {
  zieht: true,
  taste: 'pfeile',
  hand(tisch) {
    let griff: Stelle | null = null, eben: { seite: Seite; um: number } | null = null;
    const drehe = (seite: Seite): void => {
      if (!tisch.frei() || tisch.bild().aufgabe.rausUm !== null) return;
      eben = { seite, um: jetzt() };
      tisch.tu({ spiel: 'kippkasten', dreh: seite, um: tisch.zeit() });
    };
    return {
      eben: () => eben,
      runter(ort) {
        // Neben dem Kästchen ist es ein Knopf und gilt sofort; auf dem Kästchen kann noch ein Wischen daraus werden.
        if (Math.abs(ort[0] - X) > HALB + RAHMEN + 4) drehe(ort[0] < X ? 'links' : 'rechts'); else griff = ort;
      },
      zieht(ort) {
        if (!griff) return;
        const [gx, gy] = [griff[0] - X, griff[1] - Y], [dx, dy] = [ort[0] - griff[0], ort[1] - griff[1]];
        if (Math.hypot(dx, dy) < WISCH) return;
        // Wie an einem Rad: Wer unten nach rechts wischt, dreht linksherum. Durch die Mitte dreht kein Rad; dort zählt nur links oder rechts.
        const zug = gx * dy - gy * dx, rum = Math.abs(zug) < 0.45 * HALB * Math.hypot(dx, dy) ? dx || dy : zug;
        griff = null;
        drehe(rum > 0 ? 'rechts' : 'links');
      },
      hoch() { if (griff) drehe(griff[0] < X ? 'links' : 'rechts'); griff = null; },
      taste: (was) => { if (was === 'links' || was === 'rechts') drehe(was); },
    };
  },
  Bild({ aufgabe: a, tisch, hand }) {
    const kasten = useRef<SVGGElement>(null), schluessel = useRef<SVGGElement>(null), schleim = useRef<SVGGElement>(null), kissen = useRef<SVGGElement>(null);
    const lauf = useRef({ um: jetzt(), soll: { fach: a.fach, dreh: a.dreh } as Kipplage, akt: null as Akt | null, t: 0, schlange: [] as Akt[], /** Wann er zuletzt aufschlug. */ schlug: -9 });
    useBilder((um) => {
      const l = lauf.current, { aufgabe, gesperrt } = tisch.bild(), dt = Math.min(0.1, um - l.um), soll = gesperrt && aufgabe.klebt ? aufgabe.klebt : aufgabe;
      l.um = um;
      if (soll.fach !== l.soll.fach || soll.dreh !== l.soll.dreh) {
        const nach = { fach: soll.fach, dreh: soll.dreh }, fall = Math.abs(nach.dreh - l.soll.dreh) === 1 ? falle(aufgabe, { fach: l.soll.fach, dreh: nach.dreh }) : null;
        l.schlange.push({ von: l.soll, nach, weit: fall && fall.weg.at(-1) === nach.fach ? fall.weg.length - 1 + (fall.ende === 'raus' ? 3.4 : 0) : null });
        l.soll = nach;
      }
      // Warten schon weitere Drehungen, geht jede schneller.
      l.t += dt * (1 + l.schlange.length);
      const faellt = (akt: Akt, t: number): number => Math.min(akt.weit ?? 0, 0.5 * SCHWERE * Math.max(0, t - FALLAB) ** 2);
      const fertig = (akt: Akt): boolean => l.t >= DREHT && faellt(akt, l.t) >= (akt.weit ?? 0);
      if (l.schlange.length > 0 && (!l.akt || fertig(l.akt))) { l.akt = l.schlange.shift()!; l.t = 0; l.schlug = Infinity; }
      const akt = l.akt ?? { von: l.soll, nach: l.soll, weit: 0 }, gedreht = l.akt ? weich(l.t / DREHT) : 1, dreh = akt.von.dreh + (akt.nach.dreh - akt.von.dreh) * gedreht;
      // Schräg ist es breiter als hoch die Karte: Es wird beim Drehen ein wenig kleiner.
      kasten.current!.setAttribute('transform', `translate(${X} ${Y}) rotate(${(dreh * 90 + (l.akt ? 5 * schwinge(l.t - DREHT, 26, 11) * (akt.nach.dreh - akt.von.dreh) : 0)).toFixed(2)}) scale(${(1 - 0.17 * Math.sin(Math.PI * gedreht)).toFixed(3)})`);

      const s = l.akt ? faellt(akt, l.t) : 0;
      if (l.schlug === Infinity && l.akt && fertig(akt)) l.schlug = um;
      const [ux, uy] = FAELLT[unten(akt.nach.dreh)]!, [vx, vy] = FAELLT[unten(akt.von.dreh)]!, seit = um - l.schlug, liegt = l.akt ? klemme((l.t - FALLAB / 2) / 0.1) : 1;
      const federt = akt.weit ? 0.3 * Math.min(1, akt.weit) * Math.abs(schwinge(seit, 17, 8)) : 0, springt = akt.weit === null, [x, y] = mitte(springt ? akt.nach.fach : akt.von.fach), tief = F / 2 - 8.5;
      const kx = x + ux * (s - federt) * F + (vx + (ux - vx) * liegt) * tief, ky = y + uy * (s - federt) * F + (vy + (uy - vy) * liegt) * tief;
      const winkel = -90 * (akt.von.dreh + (akt.nach.dreh - akt.von.dreh) * liegt) + 26 * schwinge(seit, 19, 7);
      schluessel.current!.setAttribute('transform', `translate(${kx.toFixed(1)} ${ky.toFixed(1)}) rotate(${winkel.toFixed(1)}) scale(${(springt ? weich(l.t / 0.2) : 1).toFixed(2)})`);
      [...schleim.current!.children].forEach((g, i) => {
        const getroffen = gesperrt && aufgabe.klebt?.fach === aufgabe.schleim[i], w = getroffen ? 0.36 * schwinge(seit, 24, 5) : 0.05 * Math.sin(um * 2.4 + i * 2);
        g.toggleAttribute('data-klebt', getroffen);
        g.firstElementChild!.setAttribute('transform', `scale(${(1 + w + (getroffen ? 0.3 : 0)).toFixed(3)} ${(1 - w + (getroffen ? 0.3 : 0)).toFixed(3)})`);
      });
      const e = hand.eben();
      (['links', 'rechts'] as const).forEach((seite, i) => kissen.current!.children[i]!.toggleAttribute('data-an', e?.seite === seite && um - e.um < 0.13));
    });
    const [lx, ly] = mitte(a.loch.fach), [nx, ny] = FAELLT[a.loch.nach]!, wand = `${a.quer.map((f) => `M${(f % N) * F - HALB} ${(Math.floor(f / N) + 1) * F - HALB}h${F}`).join('')}${a.hoch.map((f) => `M${((f % N) + 1) * F - HALB} ${Math.floor(f / N) * F - HALB}v${F}`).join('')}`;
    const R = HALB + RAHMEN;
    return (
      <Svg>
        <g ref={kissen}>
          {([-1, 1] as const).map((s) => (
            <Rundkissen key={s} x={X + s * KISSEN.weg} y={Y - 2} r={KISSEN.r}>
              <g transform={`scale(${s} 1)`} fill="none" strokeLinecap="round" strokeLinejoin="round">
                {([[FARBE.tinte, 12], [FARBE.terrakotta, 5.5]] as const).map(([farbe, dick]) => <path key={dick} d="M-14 9A17 17 0 1 1 15 7M4 6L15.5 9.5L19.5 -2" stroke={farbe} strokeWidth={dick} />)}
              </g>
            </Rundkissen>
          ))}
        </g>
        <g ref={kasten}>
          <rect x={-R} y={-R + 5} width={2 * R} height={2 * R} rx="13" fill={FARBE.tinte} opacity="0.18" />
          <rect x={-R} y={-R} width={2 * R} height={2 * R} rx="13" fill={FARBE.blaugrau} {...RAND} />
          <rect x={-HALB} y={-HALB} width={2 * HALB} height={2 * HALB} fill="#5b4a3f" />
          <path d={Array.from({ length: N - 1 }, (_, i) => `M${-HALB} ${(i + 1) * F - HALB}h${2 * HALB}M${(i + 1) * F - HALB} ${-HALB}v${2 * HALB}`).join('')} stroke={FARBE.creme} strokeWidth="1.5" strokeDasharray="2 5" opacity="0.22" />
          {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => <circle key={`${x}${y}`} cx={x! * (R - 5)} cy={y! * (R - 5)} r="1.8" fill={FARBE.tinte} />)}
          {/* Durch das Loch fällt Licht herein: Dort will er hin. */}
          <g transform={`translate(${lx + nx * (F / 2)} ${ly + ny * (F / 2)}) rotate(${-90 * a.loch.nach})`}>
            <path d={`M-11 ${RAHMEN + 2}L-13 -${F}Q0 -${F + 9} 13 -${F}L11 ${RAHMEN + 2}Z`} fill="#ffe9a3" opacity="0.32" />
            <rect x="-13" y="-1" width="26" height={RAHMEN + 4} fill="#ffe9a3" />
            <path d={`M-13 -1V${RAHMEN + 2}M13 -1V${RAHMEN + 2}`} {...RAND} />
            <path className="skk-hinaus" d="M-6.5 0L0 6L6.5 0" fill="none" stroke={GRUEN} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <path d={wand} fill="none" stroke={FARBE.tinte} strokeWidth="10" strokeLinecap="round" /><path d={wand} fill="none" stroke={FARBE.terrakotta} strokeWidth="4.5" strokeLinecap="round" />
          <g ref={schluessel}><Schluesselbild s={0.58} rand={13} /></g>
          <g ref={schleim}>
            {a.schleim.map((f) => {
              const [x, y] = mitte(f);
              return (
                <g key={f} transform={`translate(${x} ${y})`}>
                  <g>
                    <path className="skk-schleim" d={SCHLEIM} fill="#86cf4b" stroke={FARBE.tinte} strokeWidth="3" strokeLinejoin="round" />
                    <path d="M-7-4C-6-7-3-8-1-8" fill="none" stroke={FARBE.creme} strokeWidth="2.5" strokeLinecap="round" /><circle cx="5" cy="3" r="2.2" fill="#5d9e2c" /><circle cx="-3" cy="5" r="1.5" fill="#5d9e2c" />
                  </g>
                </g>
              );
            })}
          </g>
        </g>
      </Svg>
    );
  },
};
