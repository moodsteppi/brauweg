/**
 * Ein krummer Klecks Wackelpudding, ein einziger Schnitt quer hindurch: Die Hälften rutschen auf die Waage, und sie sagt, ob sie gleich schwer sind. Der Finger zieht
 * den Strich, geschnitten wird beim Loslassen auf der ganzen Geraden. Mit Pfeilen oder Stick schiebt und dreht man die Schnittlinie, der Druck schneidet.
 */
import { useRef } from 'react';

import { flaeche, gleichSchwer, halbiere, type Haelften } from '@brauweg/schuhkarton-kern/jagd/knack/halbieren';
import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, KNACKEN, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { jetzt, klemme, useBilder, weich } from '../minispiele/Buehne';
import { schwinge, weicheLinie } from './mehrteile';
import { pfeilhand } from './pfeilhand';
import { aufKarte, DUNKELGRUEN, EISEN, RAND, ROT, Svg, type Aufgabe, type Hand, type Spielteil } from './teil';

const { mitte: [MX, MY], strich: KURZ } = KNACK.halbieren, X = KNACKFELD.b / 2;
/** Der Balken der Waage, seine Schalen und wie schräg er höchstens steht (Grad). */
const WAAGE = { y: 119, schale: 112, breit: 62, schief: 7.5 } as const;
/** Auf der Schale liegt eine Hälfte etwas kleiner: Darüber muss noch ihre Zahl passen. */
const KLEINER = 0.74;
/** Sekunden: So lange rutschen die Hälften auf die Schalen, und so lange danach wieder zurück. */
const RUTSCHT = 0.2, ZURUECK = 0.18;
/** So viele Sekunden ohne einen Strich, dann fährt ein Finger vor. */
const HILFT = 1.4;
/** Weiter hinauf und hinunter reicht das Messer nicht, und hier liegt der Klecks auf dem Teller. */
const OBEN = 3, UNTEN = 112, TELLER = 97;
/** Tempo der Schnittlinie mit Pfeilen oder Stick, in Einheiten der Karte und Grad je Sekunde. */
const TEMPO = { quer: 95, dreht: 110 } as const;
const SORTEN = [{ farbe: FARBE.rosa, dunkel: '#c75c82' }, { farbe: '#66d3bf', dunkel: '#1f8d7b' }] as const;

type Strich = [Stelle, Stelle];
interface Messerhand extends Hand { /** Der Strich, den der Finger zieht oder die Pfeile schieben. */ strich(): Strich | null; /** Die Pfeile halten die Linie; sie steht dann immer da. */ mitTasten(): boolean; benutzt(): boolean }
/** Der Strich nach beiden Seiten so weit verlängert, dass er über den Klecks hinausreicht, aber nicht über den Rand: Darüber steht der Satz. */
function gerade([[ax, ay], [bx, by]]: Strich, weit = 74): Strich {
  const l = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / l, uy = (by - ay) / l, m = (MX - ax) * ux + (MY - ay) * uy, x = ax + ux * m, y = ay + uy * m;
  const bis = (s: 1 | -1): Stelle => { const v = uy * s, w = Math.max(0, Math.min(weit, Math.abs(v) < 0.01 ? weit : ((v < 0 ? OBEN : UNTEN) - y) / v)); return [x + ux * s * w, y + v * w]; };
  return [bis(-1), bis(1)];
}

export const halbieren: Spielteil<Aufgabe<'halbieren'>, Messerhand> = {
  zieht: true,
  taste: 'wahl',
  hand(tisch) {
    let strich: Strich | null = null, benutzt = false, linie: { quer: number; grad: number } | null = null;
    const pfeile = pfeilhand(tisch);
    const ausLinie = ({ quer, grad }: { quer: number; grad: number }): Strich => { const w = (grad * Math.PI) / 180, c = 45 * Math.sin(w), s = 45 * Math.cos(w); return [aufKarte([MX + quer - c, MY - s]), aufKarte([MX + quer + c, MY + s])]; };
    const schneide = (s: Strich): void => {
      if (Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) < KURZ || !tisch.frei()) return;
      benutzt = true;
      tisch.tu({ spiel: 'halbieren', strich: s, um: tisch.zeit() });
    };
    return {
      strich: () => strich ?? (linie && ausLinie(linie)),
      mitTasten: () => linie !== null && strich === null,
      benutzt: () => benutzt,
      runter(ort) { const p = aufKarte(ort); linie = null; strich = [p, p]; },
      zieht(ort) { if (strich) strich = [strich[0], aufKarte(ort)]; },
      hoch() { const s = strich; strich = null; if (s) schneide(s); },
      // Der erste Druck zeigt nur, wo das Messer steht.
      taste(was) { if (linie && was === 'druck') schneide(ausLinie(linie)); else linie ??= { quer: 0, grad: 0 }; },
      bild(dt) {
        const { x, y } = pfeile();
        if (!linie || strich || (!x && !y)) return;
        linie = { quer: Math.min(80, Math.max(-80, linie.quer + x * TEMPO.quer * dt)), grad: linie.grad + y * TEMPO.dreht * dt };
      },
    };
  },
  Bild({ tisch, hand }) {
    const ganz = useRef<SVGGElement>(null), haelften = useRef<SVGGElement>(null), messer = useRef<SVGGElement>(null), balken = useRef<SVGGElement>(null), zahlen = useRef<SVGGElement>(null), blitz = useRef<SVGPathElement>(null), tipp = useRef<SVGGElement>(null);
    const lauf = useRef({ um: jetzt(), nr: -1, kam: jetzt(), winkel: 0, schnitt: null as { um: number; ecken: Stelle[]; h: Haelften; gut: boolean; seit: number } | null });
    useBilder((um) => {
      const l = lauf.current, { aufgabe: a, gesperrt } = tisch.bild(), dt = Math.min(0.1, um - l.um), zeit = tisch.zeit(), s = a.schnitt, zeigt = s !== null && (s.gut ? zeit < a.ruhtBis || a.geteilt >= a.kleckse.length : gesperrt);
      l.um = um;
      if (!s || !zeigt) l.schnitt = null;
      else if (l.schnitt?.um !== s.um) { const ecken = a.kleckse[s.gut ? a.geteilt - 1 : a.geteilt]!, h = halbiere(ecken, s.strich); if (h) l.schnitt = { um: s.um, ecken, h, gut: s.gut, seit: um }; }
      const teil = l.schnitt, seit = teil ? um - teil.seit : 0, nr = Math.min(a.kleckse.length - 1, zeigt && s!.gut ? a.geteilt - 1 : a.geteilt), sorte = SORTEN[nr]!;
      if (nr !== l.nr) { l.nr = nr; l.kam = um; }

      // Der ganze Klecks: Der zweite quillt aus dem Teller, wackelt nach und steht nie ganz still. Schief geteilt, wabbelt er wieder zusammen.
      ganz.current!.setAttribute('visibility', teil ? 'hidden' : 'visible');
      if (!teil) {
        const da = um - l.kam, wuchs = nr > 0 ? weich(da / 0.16) : 1, w = 0.9 * Math.sin(um * 5) + 7 * schwinge(da - (nr > 0 ? 0.14 : 0), 21, 5), ecken = a.kleckse[nr]!;
        const d = weicheLinie(ecken.map(([x, y]): Stelle => { const hoch = klemme((MY + 43 - y) / 86); return [x + w * hoch * hoch + 1.1 * Math.sin(um * 4 + y / 9), TELLER - (TELLER - y) * wuchs + Math.abs(w) * 0.25 * hoch]; }));
        for (const e of ganz.current!.children) e.setAttribute('d', d);
        ganz.current!.setAttribute('fill', sorte.farbe);
        ganz.current!.setAttribute('stroke', sorte.dunkel);
      }

      // Zwei Hälften: Sie rutschen auseinander auf die Schalen, die Waage senkt sich zur schwereren.
      haelften.current!.setAttribute('visibility', teil ? 'visible' : 'hidden');
      const schief = teil ? Math.max(-1, Math.min(1, (50 - teil.h.prozent) / 22)) * WAAGE.schief : 0, zurueck = teil && !teil.gut ? klemme((seit - (KNACKEN.sperre - ZURUECK)) / ZURUECK) : 0, liegt = teil ? weich(seit / RUTSCHT) * (1 - weich(zurueck)) : 0;
      l.winkel += (schief * (seit > RUTSCHT * 0.7 && zurueck === 0 ? 1 : 0) - l.winkel) * Math.min(1, dt * 13);
      const w = l.winkel + (teil && seit > RUTSCHT ? 1.6 * schwinge(seit - RUTSCHT, 20, 6) : 0);
      balken.current!.setAttribute('transform', `rotate(${w.toFixed(2)} ${X} ${WAAGE.y})`);
      if (teil) {
        ([teil.h.links, teil.h.rechts] as const).forEach((ecken, i) => {
          const e = haelften.current!.children[i]!, seite = i ? 1 : -1, { mitte } = flaeche(ecken), unten = Math.max(...ecken.map(([, y]) => y)), k = 1 - (1 - KLEINER) * liegt;
          const zx = X + seite * WAAGE.schale, zy = WAAGE.y - 7 + seite * WAAGE.schale * Math.sin((w * Math.PI) / 180), sprung = 16 * Math.sin(Math.PI * klemme(seit / RUTSCHT)), wabbel = 0.12 * schwinge(seit - RUTSCHT, 26, 6);
          const x = mitte[0] + seite * 5 * (1 - liegt) + (zx - mitte[0]) * liegt, y = unten + (zy - unten) * liegt - sprung;
          e.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(k * (1 + wabbel)).toFixed(3)} ${(k * (1 - wabbel)).toFixed(3)}) translate(${(-mitte[0]).toFixed(1)} ${(-unten).toFixed(1)})`);
          const d = weicheLinie(ecken, (o) => !teil.ecken.includes(o));
          for (const p of e.firstElementChild!.children) p.setAttribute('d', d);
          e.firstElementChild!.setAttribute('fill', sorte.farbe);
          e.firstElementChild!.setAttribute('stroke', sorte.dunkel);
          e.lastElementChild!.setAttribute('transform', `translate(${mitte[0].toFixed(1)} ${mitte[1].toFixed(1)})`);
          e.lastElementChild!.toggleAttribute('data-gut', teil.gut);
          const zahl = zahlen.current!.children[i]!, prozent = i ? 100 - teil.h.prozent : teil.h.prozent;
          zahl.setAttribute('transform', `translate(${zx} ${(zy - (unten - Math.min(...ecken.map(([, y0]) => y0))) * KLEINER - 9).toFixed(1)})`);
          for (const t of zahl.children) t.textContent = `${prozent} %`;
          zahl.lastElementChild!.setAttribute('fill', gleichSchwer(prozent) ? DUNKELGRUEN : ROT);
        });
      }
      zahlen.current!.setAttribute('visibility', teil && seit > RUTSCHT * 0.8 && zurueck === 0 ? 'visible' : 'hidden');

      const strich = teil ? null : hand.strich(), lang = strich ? Math.hypot(strich[1][0] - strich[0][0], strich[1][1] - strich[0][1]) : 0;
      messer.current!.setAttribute('visibility', strich && lang > 4 ? 'visible' : 'hidden');
      messer.current!.toggleAttribute('data-kurz', lang < KURZ);
      if (strich && lang > 4) {
        const [[ax, ay], [bx, by]] = gerade(strich), d = `M${ax.toFixed(1)} ${ay.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`, [griffA, griffB] = [messer.current!.children[2]!, messer.current!.children[3]!];
        messer.current!.children[0]!.setAttribute('d', d);
        messer.current!.children[1]!.setAttribute('d', d);
        griffA.setAttribute('transform', `translate(${ax.toFixed(1)} ${ay.toFixed(1)}) rotate(${((Math.atan2(by - ay, bx - ax) * 180) / Math.PI).toFixed(1)})`);
        griffB.setAttribute('transform', `translate(${bx.toFixed(1)} ${by.toFixed(1)}) rotate(${((Math.atan2(by - ay, bx - ax) * 180) / Math.PI).toFixed(1)})`);
      }
      // Wo eben geschnitten wurde, blitzt es.
      blitz.current!.setAttribute('visibility', teil && seit < 0.12 ? 'visible' : 'hidden');
      if (teil && seit < 0.12 && s) { const [[ax, ay], [bx, by]] = gerade(s.strich, 84); blitz.current!.setAttribute('d', `M${ax.toFixed(1)} ${ay.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`); blitz.current!.setAttribute('stroke-width', `${(12 * (1 - seit / 0.12)).toFixed(1)}`); }
      // Wer schon weiß, wie es geht, soll die Mitte selbst finden. Nur wer eine Weile nichts tut, bekommt sie gezeigt.
      const hilft = !teil && !strich && !hand.benutzt() && a.geteilt === 0 && um - l.kam > HILFT;
      if (hilft) { const [x, y] = flaeche(a.kleckse[0]!).mitte; tipp.current!.setAttribute('transform', `translate(${(x - X).toFixed(1)} ${(y - MY).toFixed(1)})`); }
      tipp.current!.toggleAttribute('data-hilft', hilft);
    });
    return (
      <Svg>
        <path d={`M${X - 34} 137Q${X} 122 ${X + 34} 137Z`} fill={FARBE.pflaume} {...RAND} />
        <path d={`M${X} ${WAAGE.y}V130`} {...RAND} strokeWidth="13" /><path d={`M${X} ${WAAGE.y}V130`} stroke={FARBE.pflaume} strokeWidth="5" />
        <g ref={balken}>
          <path d={`M${X - WAAGE.schale} ${WAAGE.y}H${X + WAAGE.schale}`} {...RAND} strokeWidth="11" /><path d={`M${X - WAAGE.schale} ${WAAGE.y}H${X + WAAGE.schale}`} stroke={FARBE.senf} strokeWidth="4.5" />
          {[-1, 1].map((s) => <path key={s} d={`M${X + s * WAAGE.schale - WAAGE.breit} ${WAAGE.y - 9}h${2 * WAAGE.breit}q-6 15 -26 15h${-2 * WAAGE.breit + 52}q-20 0 -26-15Z`} fill={EISEN} {...RAND} />)}
          <circle cx={X} cy={WAAGE.y} r="7" fill={FARBE.senf} {...RAND} />
        </g>
        {/* Der Teller, auf dem er liegt, bis er geteilt ist. */}
        <path d={`M${X - 60} 99h120q-8 13 -34 13h-52q-26 0 -34-13Z`} fill={FARBE.creme} {...RAND} />
        <g ref={ganz} className="skk-pudding"><path stroke={FARBE.tinte} strokeWidth="9" /><path strokeWidth="3.5" /><path className="skk-glanz" fill="none" /></g>
        <g ref={haelften} className="skk-pudding" visibility="hidden">
          {[0, 1].map((i) => (
            <g key={i}>
              <g><path stroke={FARBE.tinte} strokeWidth="9" /><path strokeWidth="3.5" /><path className="skk-glanz" fill="none" /></g>
              <g className="skk-gesicht">
                <circle cx="-7" cy="-3" r="4.6" fill={FARBE.creme} /><circle cx="7" cy="-3" r="4.6" fill={FARBE.creme} /><circle cx="-6.5" cy="-2" r="2.2" fill={FARBE.tinte} /><circle cx="6.5" cy="-2" r="2.2" fill={FARBE.tinte} />
                <path className="skk-froh" d="M-6 5.5q6 6 12 0" /><path className="skk-schreck" d="M-5 9q5 -6 10 0" />
              </g>
            </g>
          ))}
        </g>
        {/* So wird geschnitten: Ein Finger fährt hindurch, hinter ihm bleibt die Naht. */}
        <g ref={tipp} className="skk-hilfe"><g className="skk-schnitttipp" transform={`rotate(14 ${X} ${MY})`}>
          <path d={`M${X} 10V104`} pathLength="100" stroke={FARBE.creme} strokeWidth="8" strokeLinecap="round" /><path d={`M${X} 10V104`} pathLength="100" stroke={FARBE.tinte} strokeWidth="3" strokeLinecap="round" />
          <circle cx={X} cy="10" r="10" fill={FARBE.creme} {...RAND} strokeWidth="3.5" />
        </g></g>
        <g ref={messer} className="skk-messer" visibility="hidden">
          <path stroke={FARBE.tinte} strokeWidth="6" strokeLinecap="round" /><path stroke={FARBE.creme} strokeWidth="2.5" strokeLinecap="round" />
          {[0, 1].map((i) => <g key={i}><rect x="-5" y="-10" width="10" height="20" rx="5" fill={FARBE.terrakotta} {...RAND} strokeWidth="3.5" /></g>)}
        </g>
        <path ref={blitz} stroke="#fff" strokeLinecap="round" visibility="hidden" />
        <g ref={zahlen} className="skk-prozent" textAnchor="middle" visibility="hidden">{[0, 1].map((i) => <g key={i}><text stroke={FARBE.creme} /><text /></g>)}</g>
      </Svg>
    );
  },
};
