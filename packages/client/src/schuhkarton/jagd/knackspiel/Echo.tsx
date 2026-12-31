/**
 * Mit sich selbst zusammenarbeiten: Wer auf die Platte tritt, für den läuft die Zeit zurück, und das eigene Echo geht den Weg von eben noch einmal. Der Finger
 * tippt ein Feld an oder zieht die Figur, und sie geht Feld für Feld dorthin; Pfeile und Stick gehen einen Schritt, gehalten auch weiter.
 */
import { useRef, type ReactNode } from 'react';

import type { EchoAufgabe, Schritt } from '@brauweg/schuhkarton-kern/jagd/knack/aufgaben';
import { echoOrt, nachbar, SCHRITTE, tuerOffen } from '@brauweg/schuhkarton-kern/jagd/knack/echo';
import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { jetzt, klemme, useBilder, weich } from '../minispiele/Buehne';
import { Schluesselbild, schwinge } from './mehrteile';
import { pfeilhand } from './pfeilhand';
import { RAND, Svg, type Aufgabe, type Hand, type Spielteil, type Taste } from './teil';

const { spalten: B, zeilen: H, spult } = KNACK.echo, F = 45, OBEN = (KNACKFELD.h - H * F) / 2;
/** Sekunden: ein Schritt der Figur, und so schnell folgt der nächste, wenn der Finger ein weiter entferntes Feld meint oder die Taste liegen bleibt. */
const GEHT = 0.12, WEITER = 0.13, GEHALTEN = 0.2;
const HIN = Object.keys(SCHRITTE) as Schritt[];

/** Das Begehbare steht mitten auf der Karte: so viel weiter rechts fängt die erste Spalte an. */
function links({ boden }: Pick<EchoAufgabe, 'boden'>): number {
  const da = Array.from({ length: B }, (_, x) => x).filter((x) => Array.from({ length: H }, (_, y) => boden[y * B + x]).some(Boolean));
  return (KNACKFELD.b - (da[0]! + da.at(-1)! + 1) * F) / 2;
}
const mitte = (a: Pick<EchoAufgabe, 'boden'>, n: number): Stelle => [links(a) + ((n % B) + 0.5) * F, OBEN + (Math.floor(n / B) + 0.5) * F];
/** Der erste Schritt auf dem kürzesten Weg dorthin, als wäre die Tür offen; null: schon da oder nicht zu erreichen. */
function schrittNach(a: EchoAufgabe, ziel: number): Schritt | null {
  const war = new Set([a.ort]), lauf: { ort: number; erster: Schritt | null }[] = [{ ort: a.ort, erster: null }];
  for (const { ort, erster } of lauf) {
    if (ort === ziel) return erster;
    for (const hin of HIN) { const n = nachbar(a, ort, hin); if (n !== null && !war.has(n)) { war.add(n); lauf.push({ ort: n, erster: erster ?? hin }); } }
  }
  return null;
}

interface Echohand extends Hand { /** Wann und wohin er zuletzt gegen die Tür lief. */ stoss(): { hin: Schritt; um: number } | null }
export const echo: Spielteil<Aufgabe<'echo'>, Echohand> = {
  zieht: true,
  taste: 'pfeile',
  satz: (a) => (a.echo === null ? null : 'echo.tuer'),
  hand(tisch) {
    let ziel: number | null = null, ging = -9, seitTipp = 0, stoss: { hin: Schritt; um: number } | null = null, spulte = false;
    const pfeile = pfeilhand(tisch);
    const geh = (hin: Schritt): void => {
      const a = tisch.bild().aufgabe;
      if (!tisch.frei() || tisch.zeit() < a.spultBis || nachbar(a, a.ort, hin) === null) return;
      ging = jetzt();
      seitTipp++;
      if (tisch.tu({ spiel: 'echo', hin, um: tisch.zeit() }) === 'fehler') { stoss = { hin, um: ging }; ziel = null; }
    };
    const meint = ([x, y]: Stelle): void => {
      const a = tisch.bild().aufgabe, weit = a.boden.map((da, n) => { const [mx, my] = mitte(a, n); return da ? Math.hypot(x - mx, y - my) : Infinity; }), nah = Math.min(...weit);
      if (nah < F * 1.4) ziel = weit.indexOf(nah);
    };
    const laufe = (): void => {
      const a = tisch.bild().aufgabe, hin = ziel === null ? null : schrittNach(a, ziel);
      if (!hin) return;
      // Von selbst läuft er niemandem in die Tür: Er bleibt davor stehen. Erst ein neuer Tipp stößt an.
      if (seitTipp > 0 && nachbar(a, a.ort, hin) === a.tuer && !tuerOffen(a)) return;
      geh(hin);
    };
    return {
      stoss: () => stoss,
      runter(ort) { seitTipp = 0; meint(ort); if (jetzt() - ging >= GEHT * 0.6) laufe(); },
      zieht: meint,
      // Losgelassen geht er noch bis dorthin, wo hingetippt wurde.
      hoch() { /* Das Ziel bleibt. */ },
      taste(was: Taste) { if (typeof was === 'string' && was !== 'druck') { ziel = null; geh(was); } },
      bild() {
        const spultJetzt = tisch.zeit() < tisch.bild().aufgabe.spultBis;
        // Danach steht er wieder am Anfang; das alte Ziel war die Platte.
        if (spultJetzt || spulte) ziel = null;
        spulte = spultJetzt;
        const { x, y } = pfeile(), seit = jetzt() - ging;
        if (ziel !== null && seit >= WEITER) laufe();
        else if ((x || y) && ziel === null && seit >= GEHALTEN) {
          const a = tisch.bild().aufgabe, hin: Schritt = Math.abs(x) > Math.abs(y) ? (x < 0 ? 'links' : 'rechts') : y < 0 ? 'hoch' : 'runter';
          if (nachbar(a, a.ort, hin) !== a.tuer || tuerOffen(a)) geh(hin);
        }
      },
    };
  },
  Bild({ aufgabe: a, tisch, hand }) {
    const ich = useRef<SVGGElement>(null), geist = useRef<SVGGElement>(null), tuer = useRef<SVGGElement>(null), platte = useRef<SVGGElement>(null), band = useRef<SVGGElement>(null), kabel = useRef<SVGPathElement>(null), schluessel = useRef<SVGGElement>(null);
    const gang = (ort: number): { von: Stelle; nach: number; um: number } => ({ von: mitte(a, ort), nach: ort, um: -9 });
    const lauf = useRef({ ich: gang(a.ort), geist: gang(a.anfang), auf: 0, um: jetzt(), stand: '' });
    useBilder((um) => {
      const l = lauf.current, { aufgabe, gesperrt } = tisch.bild(), dt = Math.min(0.1, um - l.um), rest = aufgabe.spultBis - tisch.zeit(), spultJetzt = aufgabe.echo !== null && rest > 0, stoss = hand.stoss();
      l.um = um;
      const wo = (g: typeof l.ich): Stelle => { const k = klemme((um - g.um) / GEHT), [x, y] = mitte(aufgabe, g.nach); return [g.von[0] + (x - g.von[0]) * k, g.von[1] + (y - g.von[1]) * k]; };
      const stelle = (el: SVGGElement, g: typeof l.ich, ort: number, versatz: Stelle): void => {
        if (ort !== g.nach) Object.assign(g, { von: wo(g), nach: ort, um });
        const [x, y] = wo(g), k = klemme((um - g.um) / GEHT), hopst = Math.sin(Math.PI * k);
        el.setAttribute('transform', `translate(${(x + versatz[0]).toFixed(1)} ${(y + versatz[1] - 7 * hopst).toFixed(1)}) rotate(${(9 * hopst * (g.nach % 2 ? 1 : -1)).toFixed(1)}) scale(${(1 - 0.04 * Math.sin(um * 3.2)).toFixed(3)} ${(1 + 0.04 * Math.sin(um * 3.2)).toFixed(3)})`);
      };
      if (spultJetzt) {
        // Rückwärts den ganzen Weg entlang; das Echo löst sich dabei von einem.
        const k = weich(1 - rest / spult), i = (1 - k) * (aufgabe.weg.length - 1), [ax, ay] = mitte(aufgabe, aufgabe.weg[Math.floor(i)]!), [bx, by] = mitte(aufgabe, aufgabe.weg[Math.ceil(i)]!), r = i % 1;
        ich.current!.setAttribute('transform', `translate(${(ax + (bx - ax) * r + 1.5 * Math.sin(um * 90)).toFixed(1)} ${(ay + (by - ay) * r).toFixed(1)})`);
        l.ich = { von: mitte(aufgabe, aufgabe.ort), nach: aufgabe.ort, um: -9 };
        l.geist = { ...l.ich };
      } else {
        const p = stoss && gesperrt ? SCHRITTE[stoss.hin] : null, weg = p ? 12 * Math.sin(Math.PI * klemme((um - stoss!.um) / 0.22)) : 0, e = echoOrt(aufgabe), beide = e === aufgabe.ort;
        stelle(ich.current!, l.ich, aufgabe.ort, [(p?.[0] ?? 0) * weg + (beide ? 5 : 0), (p?.[1] ?? 0) * weg]);
        if (e !== null) stelle(geist.current!, l.geist, e, [beide ? -7 : 0, beide ? -3 : 0]);
      }
      geist.current!.setAttribute('visibility', aufgabe.echo !== null && !spultJetzt ? 'visible' : 'hidden');
      band.current!.setAttribute('visibility', spultJetzt ? 'visible' : 'hidden');
      if (spultJetzt) band.current!.firstElementChild!.setAttribute('transform', `translate(0 ${((um * 260) % 28).toFixed(1)})`);

      const offen = tuerOffen(aufgabe);
      l.auf += ((offen ? 1 : 0) - l.auf) * Math.min(1, dt * 18);
      const ruettelt = stoss ? 2.5 * schwinge(um - stoss.um, 60, 8) : 0;
      [...tuer.current!.children].forEach((e, i) => e.setAttribute('transform', `translate(${ruettelt.toFixed(1)} ${((i ? 1 : -1) * l.auf * F * 0.4).toFixed(1)})`));
      const gedrueckt = aufgabe.ort === aufgabe.platte || spultJetzt || offen;
      platte.current!.toggleAttribute('data-an', gedrueckt);
      platte.current!.toggleAttribute('data-ruht', aufgabe.echo === null && !gedrueckt);
      kabel.current!.toggleAttribute('data-an', offen);
      tuer.current!.toggleAttribute('data-zu', gesperrt);
      schluessel.current!.setAttribute('transform', `translate(0 ${(2 * Math.sin(um * 3)).toFixed(1)}) rotate(${(aufgabe.da ? 0 : 6 * Math.sin(um * 2.1)).toFixed(1)}) scale(${aufgabe.da ? 1.25 : 1})`);
      const stand = `${offen}`;
      if (stand !== l.stand) { if (l.stand && offen) fuehle('druck'); l.stand = stand; }
    });
    const [px, py] = mitte(a, a.platte), [tx, ty] = mitte(a, a.tuer), [sx, sy] = mitte(a, a.schluessel), [ax, ay] = mitte(a, a.anfang), quer = Math.floor(a.schluessel / B) === Math.floor(a.tuer / B);
    return (
      <Svg>
        <rect x="3" y="3" width={KNACKFELD.b - 6} height={KNACKFELD.h - 6} rx="14" fill="#4d4a63" {...RAND} />
        {/* Hinter dem Boden sitzt das Uhrwerk des Alien. */}
        <clipPath id="skk-band"><rect x="4" y="4" width={KNACKFELD.b - 8} height={KNACKFELD.h - 8} rx="13" /></clipPath>
        <g fill="none" stroke={FARBE.tinte} opacity="0.45" clipPath="url(#skk-band)">
          {[[26, 34, 24], [334, 106, 26], [318, 24, 14], [40, 118, 15]].map(([x, y, r]) => <g key={x} transform={`translate(${x} ${y})`}><g className="skk-uhrwerk" data-links={x! > 180 || undefined}><circle r={r} strokeWidth="8" strokeDasharray={`${(r! * Math.PI) / 8} ${(r! * Math.PI) / 8}`} /><circle r={r! * 0.72} strokeWidth="6" /></g></g>)}
        </g>
        {a.boden.map((da, n) => {
          if (!da) return null;
          const [x, y] = mitte(a, n);
          return <rect key={n} x={x - F / 2 - 1.5} y={y - F / 2 - 1.5} width={F + 3} height={F + 3} rx="7" fill={FARBE.tinte} />;
        })}
        {a.boden.map((da, n) => {
          if (!da) return null;
          const [x, y] = mitte(a, n);
          return <rect key={n} x={x - F / 2 + 1.5} y={y - F / 2 + 1.5} width={F - 3} height={F - 3} rx="5" fill={(n + Math.floor(n / B)) % 2 ? '#e4d6b4' : FARBE.papier} />;
        })}
        <path ref={kabel} className="skk-kabel" d={`M${px} ${py}L${px} ${ty}L${tx} ${ty}`} fill="none" stroke={FARBE.tuerkis} strokeWidth="4" strokeDasharray="3 7" strokeLinecap="round" />
        <g transform={`translate(${ax} ${ay})`} fill="none" stroke={FARBE.tinte} opacity="0.28" strokeWidth="2.5" strokeDasharray="4 4"><circle r="15" /></g>
        <g transform={`translate(${px} ${py})`}>
          <g ref={platte} className="skk-platte">
            <circle className="skk-puls" r="18" fill="none" stroke={FARBE.tuerkis} strokeWidth="6" />
            <circle cy="3" r="17" fill={FARBE.tinte} />
            <g><circle r="17" fill={FARBE.tuerkis} {...RAND} strokeWidth="3.5" /><circle r="10.5" fill="none" stroke={FARBE.creme} strokeWidth="2.5" /><path d="M0-6V0L4 3" fill="none" stroke={FARBE.creme} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></g>
          </g>
        </g>
        <g transform={`translate(${sx} ${sy})`}><g ref={schluessel}><g transform="rotate(-40)"><Schluesselbild s={0.62} rand={13} /></g></g></g>
        <g transform={`translate(${tx} ${ty}) rotate(${quer ? 0 : 90})`}>
          <clipPath id="skk-tuerloch"><rect x={-F / 2 + 1} y={-F / 2 + 1} width={F - 2} height={F - 2} rx="5" /></clipPath>
          <g clipPath="url(#skk-tuerloch)">
            <g ref={tuer} className="skk-zeittuer">
              {[-1, 1].map((s) => (
                <g key={s}>
                  <rect x="-13" y={s < 0 ? -F / 2 - 4 : 0} width="26" height={F / 2 + 4} rx="4" fill={FARBE.flieder} {...RAND} strokeWidth="3.5" />
                  <path d={`M-6 ${s * 11}h12M-6 ${s * 16.5}h12`} stroke={FARBE.tinte} strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
                </g>
              ))}
            </g>
          </g>
        </g>
        <g ref={geist} className="skk-geist" visibility="hidden"><Papierfigur farbe="#7ee3d3" rand="#12796b" /></g>
        <g ref={ich}><Papierfigur farbe={FARBE.terrakotta} rand={FARBE.tinte} /></g>
        <g ref={band} visibility="hidden">
          <g><path d={Array.from({ length: 7 }, (_, i) => `M0 ${i * 28 - 28}h${KNACKFELD.b}`).join('')} stroke={FARBE.creme} strokeWidth="5" opacity="0.5" clipPath="url(#skk-band)" /></g>
          <rect x="3" y="3" width={KNACKFELD.b - 6} height={KNACKFELD.h - 6} rx="14" fill={FARBE.tuerkis} opacity="0.3" />
          <path d={`M${KNACKFELD.b / 2 - 4} 46v48l-34-24ZM${KNACKFELD.b / 2 + 34} 46v48l-34-24Z`} fill={FARBE.creme} {...RAND} strokeWidth="6" paintOrder="stroke" />
        </g>
      </Svg>
    );
  },
};

/** Ein ausgeschnittenes Männchen; es steht mit den Füßen etwas unter der Mitte. */
const Papierfigur = ({ farbe, rand }: { farbe: string; rand: string }): ReactNode => (
  <g transform="translate(0 14)">
    <ellipse cy="1" rx="10" ry="3" fill={FARBE.tinte} opacity="0.25" />
    <path d="M0-38a9 9 0 0 1 6 15.7l8 4.3-3 6.5-5.5-2 2 13.5h-5.5l-2-8-2 8h-5.5l2-13.5-5.5 2-3-6.5 8-4.3A9 9 0 0 1 0-38Z" fill={farbe} stroke={rand} strokeWidth="3.5" strokeLinejoin="round" />
    <circle cy="-29" r="5.5" fill={FARBE.creme} /><circle cx="-2" cy="-29.5" r="1.1" fill={rand} /><circle cx="2" cy="-29.5" r="1.1" fill={rand} /><path d="M-1.8-26.8q1.8 1.4 3.6 0" fill="none" stroke={rand} strokeWidth="1.1" strokeLinecap="round" />
  </g>
);
