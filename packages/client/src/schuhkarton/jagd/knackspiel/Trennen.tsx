/**
 * Sterne und Kugeln mit einer geraden Linie trennen, an drei Drehreglern: links und rechts, unten und oben, schieben. Das Feld über jedem Regler
 * zeigt, was er allein bewirkt; zusammen ergeben die drei die Farben im großen Feld. Die Regler stehen neben dem Feld, damit der Daumen die Linie
 * nicht verdeckt.
 */
import { useRef } from 'react';

import { liegtRichtig } from '@brauweg/schuhkarton-kern/jagd/knack/trennen';
import type { Gewichte, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import { zahl } from '../../../i18n';
import { FARBE } from '../../farben';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { useBilder } from '../minispiele/Buehne';
import { drehe, fasse, REGLER, type Drehgriff } from './drehgriff';
import { pfeilhand } from './pfeilhand';
import { DUNKELGRUEN, GRUEN, HAKEN, RAND, ROT, SAND, Svg, Wahlring, Ziffer, type Aufgabe, type Hand, type Spielteil } from './teil';

/** Das Koordinatenfeld: Mitte und Einheiten der Karte je 1. */
const FELD = { x: 70, y: 70, m: 65 } as const;
/** Die Spalten sind auch auf dem schmalsten Handy (320 px) breiter als ein Daumen: 56 px. */
const REIHE = { x: 177, y: 69, weit: 73.2 } as const, REGLERORTE = [0, 1, 2].map((i): Stelle => [REIHE.x + i * REIHE.weit, REIHE.y]);
/** So weit dreht ein Druck auf eine Taste und eine Raste am Mausrad: genau eine Stelle in der Formel darunter. Auch in solchen Schritten geht jede Aufgabe auf. */
export const SCHRITT = 0.1;
/** Wer länger drückt, dreht nach `ab` Sekunden von allein weiter, erst fein und dann schneller. */
const TEMPO = { ab: 0.3, von: 0.5, bis: 1.7, nach: 0.5 } as const;
const { halten } = KNACK.trennen;
/** Wo an den Achsen steht, wie weit sie reichen. */
const ACHSE = [[FELD.x + FELD.m - 6, FELD.y + 8, 1], [FELD.x - FELD.m + 9, FELD.y + 8, -1], [FELD.x + 7, FELD.y - FELD.m + 8, 1], [FELD.x + 10, FELD.y + FELD.m - 9, -1]] as const;

const grenze = (v: number): number => Math.min(1, Math.max(-1, v)), rund = (v: number): number => Math.round(v * 1000) / 1000 || 0;
const punkt = ([x, y]: Stelle): string => `${(FELD.x + x * FELD.m).toFixed(1)} ${(FELD.y - y * FELD.m).toFixed(1)}`;

/** Der Teil des Felds, der den Sternen gehört, als Ecken reihum; die Linie selbst sind die beiden Stellen, an denen er abgeschnitten ist. */
export function sternseite([gx, gy, schub]: Gewichte): { ecken: Stelle[]; linie: Stelle[] } {
  const rand: Stelle[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]], wert = ([x, y]: Stelle): number => gx * x + gy * y + schub, ecken: Stelle[] = [], linie: Stelle[] = [];
  rand.forEach((a, i) => {
    const b = rand[(i + 1) % 4]!, wa = wert(a), wb = wert(b);
    if (wa >= 0) ecken.push(a);
    if (wa >= 0 === wb >= 0) return;
    const k = wa / (wa - wb), hier: Stelle = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    ecken.push(hier); linie.push(hier);
  });
  return { ecken, linie };
}

interface Reglerhand extends Hand { /** Welchen Regler die Pfeile drehen; null, solange niemand Tasten benutzt. */ wahl(): number | null; /** Hat ihn schon jemand angefasst? */ benutzt(): boolean; haelt(): number | null }
export const trennen: Spielteil<Aufgabe<'trennen'>, Reglerhand> = {
  zieht: true,
  taste: 'pfeile',
  hand(tisch) {
    let griff: (Drehgriff & { nr: number; wert: number }) | null = null, wahl = 0, mitTasten = false, benutzt = false, zog = false;
    /** Seit wann Pfeil oder Stick liegt, und wo der Regler dabei ungerundet steht: Ein halb gezogener Stick dreht je Bild weniger als ein Tausendstel. */
    let liegt = 0, genau: number | null = null;
    const pfeile = pfeilhand(tisch), jetzt = (nr: number): number => tisch.bild().aufgabe.gewichte[nr]!;
    const stelle = (nr: number, wert: number): void => {
      const { gewichte } = tisch.bild().aufgabe, neu = gewichte.map((v, i) => (i === nr ? rund(grenze(wert)) : v)) as Gewichte;
      if (neu[nr] === gewichte[nr] || !tisch.frei()) return;
      benutzt = true;
      tisch.sammle({ spiel: 'trennen', gewichte: neu, um: tisch.zeit() });
    };
    const bei = ([x]: Stelle): number | null => { const nr = Math.floor((x - REIHE.x) / REIHE.weit + 0.5); return nr < 0 ? null : Math.min(2, nr); };
    return {
      wahl: () => (mitTasten ? wahl : null),
      benutzt: () => benutzt,
      haelt: () => griff?.nr ?? null,
      runter(ort) {
        const nr = bei(ort);
        mitTasten = false;
        griff = nr === null ? null : { ...fasse(REGLERORTE[nr]!, ort), nr, wert: jetzt(nr) };
      },
      zieht(ort) {
        if (!griff) return;
        // Am Anschlag dreht er nicht weiter: Wer umkehrt, kommt sofort zurück.
        griff.wert = grenze(griff.wert + drehe(griff, ort));
        stelle(griff.nr, griff.wert);
      },
      hoch() { griff = null; tisch.leere(); },
      rad(ort, rasten) { const nr = bei(ort); if (nr !== null) stelle(nr, jetzt(nr) + rasten * SCHRITT); },
      taste(was) {
        if (typeof was === 'number' && (was < 1 || was > 6)) return;
        const gezeigt = mitTasten;
        mitTasten = true;
        genau = null;
        // Hoch und runter sucht den Regler aus, der Druck den nächsten; quer dreht ihn einen Schritt weiter. Die Ziffern tun beides auf einmal.
        // Wer noch keinen sah, sieht mit dem ersten Druck nur, wo es losgeht.
        if (was === 'hoch' || was === 'runter' || was === 'druck') { if (gezeigt) wahl = (wahl + (was === 'hoch' ? 2 : 1)) % 3; return; }
        if (typeof was === 'number') wahl = Math.floor((was - 1) / 2);
        stelle(wahl, jetzt(wahl) + (was === 'links' || (typeof was === 'number' && was % 2 === 1) ? -SCHRITT : SCHRITT));
      },
      bild(dt) {
        const { x, y } = pfeile();
        // Wer mit dem Stick hoch oder runter aussucht, trifft nie ganz gerade.
        if (griff || !x || Math.abs(x) < Math.abs(y)) { if (zog) tisch.leere(); zog = false; liegt = 0; genau = null; return; }
        mitTasten = zog = true;
        liegt += dt;
        if (liegt < TEMPO.ab) return;
        genau = grenze((genau ?? jetzt(wahl)) + x * dt * (TEMPO.von + (TEMPO.bis - TEMPO.von) * Math.min(1, (liegt - TEMPO.ab) / TEMPO.nach)));
        stelle(wahl, genau);
      },
    };
  },
  Bild({ aufgabe: { punkte }, tisch, hand }) {
    const flaeche = useRef<SVGPolygonElement>(null), linie = useRef<SVGGElement>(null), ring = useRef<SVGRectElement>(null), sorten = useRef<SVGGElement>(null), regler = useRef<SVGGElement>(null), war = useRef(-1), stand = useRef('');
    useBilder(() => {
      const { aufgabe: a, fertig } = tisch.bild(), { gewichte: g } = a, haelt = hand.haelt(), wahl = hand.wahl();
      ring.current!.setAttribute('stroke-dasharray', `${fertig ? 100 : a.drinSeit === null ? 0 : Math.min(100, ((tisch.zeit() - a.drinSeit) / halten) * 100).toFixed(0)} 200`);
      [...regler.current!.children].forEach((e, i) => { e.toggleAttribute('data-haelt', haelt === i); e.toggleAttribute('data-wahl', wahl === i); e.toggleAttribute('data-ruht', !hand.benutzt()); });
      const jetzt = `${g.join()} ${fertig}`;
      if (jetzt === stand.current) return;
      stand.current = jetzt;
      const { ecken, linie: l } = sternseite(g);
      flaeche.current!.setAttribute('points', ecken.map(punkt).join(' '));
      for (const e of linie.current!.children) e.setAttribute('d', l.length === 2 ? `M${punkt(l[0]!)}L${punkt(l[1]!)}` : '');
      linie.current!.toggleAttribute('data-gut', a.drinSeit !== null || fertig);
      const richtig = punkte.map((p) => liegtRichtig(g, p)), n = richtig.filter(Boolean).length;
      [...sorten.current!.children].forEach((e, i) => e.toggleAttribute('data-gut', richtig[i]));
      if (war.current >= 0 && n > war.current) fuehle('druck');
      war.current = n;
      [...regler.current!.children].forEach((e, i) => {
        const v = g[i]!, [minus, plus] = e.querySelectorAll('.skk-wirkt > rect');
        e.querySelector('.skk-knauf')!.setAttribute('transform', `rotate(${(v * 135).toFixed(1)})`);
        e.querySelector('.skk-bogen')!.setAttribute('d', bogen(v));
        // Die Seite, auf die dieser Regler die Sterne schickt; je weiter gedreht, desto kräftiger.
        for (const [feld, stern] of [[minus!, v < 0], [plus!, v >= 0]] as const) { feld.setAttribute('fill', stern ? FARBE.senf : FARBE.flieder); feld.setAttribute('opacity', Math.abs(v).toFixed(2)); }
        const zehntel = Math.round(v * 10) / 10;
        e.querySelector('text')!.textContent = `${zehntel < 0 ? '−' : i > 0 ? '+' : ''} ${zahl(Math.abs(zehntel), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}${['x', 'y', ''][i]}`.trim();
      });
    });
    return (
      <Svg>
        <defs><clipPath id="skk-feld"><rect x={FELD.x - FELD.m} y={FELD.y - FELD.m} width={2 * FELD.m} height={2 * FELD.m} rx="7" /></clipPath></defs>
        <g clipPath="url(#skk-feld)">
          <rect x={FELD.x - FELD.m} y={FELD.y - FELD.m} width={2 * FELD.m} height={2 * FELD.m} fill={FARBE.creme} />
          <rect x={FELD.x - FELD.m} y={FELD.y - FELD.m} width={2 * FELD.m} height={2 * FELD.m} fill={FARBE.flieder} opacity="0.4" />
          <polygon ref={flaeche} fill="#f3dca0" />
          <path d={Array.from({ length: 7 }, (_, i) => (i === 3 ? '' : `M${punkt([(i - 3) / 4, -1])}L${punkt([(i - 3) / 4, 1])}M${punkt([-1, (i - 3) / 4])}L${punkt([1, (i - 3) / 4])}`)).join('')} stroke={FARBE.tinte} strokeWidth="1" opacity="0.13" />
          <path d={`M${punkt([-1, 0])}L${punkt([1, 0])}M${punkt([0, -1])}L${punkt([0, 1])}`} stroke={FARBE.tinte} strokeWidth="2" opacity="0.5" />
          {/* Eine Zahl halb unter einem Punkt läse man falsch, dann lieber keine. */}
          <g className="skk-achse" fill={FARBE.tinte} textAnchor="middle">
            {ACHSE.filter(([x, y]) => punkte.every((p) => Math.hypot(FELD.x + p.x * FELD.m - x, FELD.y - p.y * FELD.m - y) > 19)).map(([x, y, n]) => <text key={`${x}`} x={x} y={y + 4}>{n < 0 ? '−1' : '1'}</text>)}
          </g>
          <g ref={linie} className="skk-linie"><path stroke={FARBE.tinte} strokeWidth="9" /><path stroke={FARBE.creme} strokeWidth="4" /></g>
        </g>
        <rect x={FELD.x - FELD.m} y={FELD.y - FELD.m} width={2 * FELD.m} height={2 * FELD.m} rx="7" fill="none" {...RAND} />
        <rect ref={ring} x={FELD.x - FELD.m} y={FELD.y - FELD.m} width={2 * FELD.m} height={2 * FELD.m} rx="7" fill="none" stroke={GRUEN} strokeWidth="6" pathLength="100" strokeLinecap="butt" />
        <g ref={sorten}>
          {punkte.map((p, i) => (
            <g key={i} className="skk-sorte" transform={`translate(${punkt([p.x, p.y])})`}>
              <circle className="skk-falsch" r="13" fill="none" stroke={ROT} strokeWidth="3" strokeDasharray="5 3.2" />
              <g className="skk-ding">
                {p.stern ? <path d={STERN} fill={FARBE.senf} {...RAND} strokeWidth="2.5" /> : <><circle r="7.5" fill={FARBE.flieder} {...RAND} strokeWidth="2.5" /><path d="M-3.5 -2a4 4 0 0 1 3.5 -2.4" fill="none" stroke={FARBE.creme} strokeWidth="2" strokeLinecap="round" /></>}
              </g>
              <g className="skk-hak" transform="translate(8 7)"><circle r="5.5" fill={GRUEN} stroke={DUNKELGRUEN} strokeWidth="1.5" /><path d={HAKEN} transform="scale(.36)" fill="none" stroke={FARBE.creme} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /></g>
            </g>
          ))}
        </g>
        <g ref={regler}>
          {REGLERORTE.map(([x, y], i) => (
            <g key={i} className="skk-regler" transform={`translate(${x} ${y})`}>
              <g className="skk-wirkt" transform="translate(0 -52)">
                {/* Erst die Hälfte für weniger als 0, dann die für mehr; der dritte wirkt überall gleich. */}
                <rect x="-16" y={i === 1 ? 0 : -12} width={i === 0 ? 16 : 32} height={i === 1 ? 12 : 24} /><rect x={i === 0 ? 0 : -16} y="-12" width={i === 0 ? 16 : 32} height={i === 1 ? 12 : 24} />
                <rect x="-16" y="-12" width="32" height="24" rx="5" fill="none" {...RAND} strokeWidth="2.5" />
                <path d={PFEILE[i]} fill="none" {...RAND} strokeWidth="3" />
              </g>
              <circle className="skk-puls" r={REGLER.r} fill="none" stroke={FARBE.terrakotta} strokeWidth="6" />
              <Wahlring r={REGLER.r + 3} />
              <circle r={REGLER.r} fill={SAND} {...RAND} />
              <path className="skk-bogen" fill="none" stroke={GRUEN} strokeWidth="5" />
              <path d={[-135, 0, 135].map((w) => { const s = Math.sin((w * Math.PI) / 180), c = -Math.cos((w * Math.PI) / 180); return `M${s * 23.5} ${c * 23.5}L${s * 29} ${c * 29}`; }).join('')} {...RAND} strokeWidth="2.5" />
              <g className="skk-knauf"><circle r="20" fill={FARBE.terrakotta} {...RAND} /><path d="M0 -17V-6" {...RAND} stroke={FARBE.creme} strokeWidth="5" /></g>
              <text y="52" textAnchor="middle" fill={FARBE.tinte} />
              <Ziffer x={-25} y={30} n={2 * i + 1} /><Ziffer x={25} y={30} n={2 * i + 2} />
            </g>
          ))}
        </g>
      </Svg>
    );
  },
};
const STERN = `M${Array.from({ length: 10 }, (_, i) => { const w = ((i * 36 - 90) * Math.PI) / 180, r = i % 2 ? 4.6 : 10.5; return `${(Math.cos(w) * r).toFixed(1)} ${(Math.sin(w) * r).toFixed(1)}`; }).join('L')}Z`;
/** Was der Regler tut, als Pfeile: links und rechts, unten und oben, schräg verschieben. */
const PFEILE = ['M-10 0H10M-6 -4L-10 0L-6 4M6 -4L10 0L6 4', 'M0 -8V8M-4 -4L0 -8L4 -4M-4 4L0 8L4 4', 'M-7 6L7 -6M1.5 -6.5H7V-1M-1.5 6.5H-7V1'];
/** Von der Mitte oben bis dorthin, wo der Knauf steht. */
function bogen(v: number): string {
  const w = v * REGLER.weg / 2, r = 25.5;
  return Math.abs(v) < 0.01 ? '' : `M0 ${-r}A${r} ${r} 0 0 ${v > 0 ? 1 : 0} ${(Math.sin(w) * r).toFixed(1)} ${(-Math.cos(w) * r).toFixed(1)}`;
}
