/** Der Müll quillt über: Glas oder Papier? Acht Stücke nach links oder rechts in die richtige Tonne schnippen. Nach dem vierten tauschen die Tonnen die Plätze. */
import { memo, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import type { Abfall, MuellAufgabe, Seite, Sorte } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { Buehne, Druckring, Hand, Pappe, STRICH, Taste, Wand, entlang, pfeil, setze, useBilder, useTasten, type Offenteil, type Ort } from './Buehne';

/** Mitte der Tonnen auf dem Boden, ihre Größe, die Stelle des Stücks und des nächsten. */
interface Hofmass { links: number; rechts: number; boden: number; s: number; stueck: Ort; gross: number; ruht: Ort }
const QUER: Hofmass = { links: 130, rechts: 590, boden: 338, s: 1, stueck: { x: 360, y: 196 }, gross: 1.12, ruht: { x: 470, y: 400 } };
const HOCH: Hofmass = { links: 254, rechts: 466, boden: 398, s: 0.94, stueck: { x: 360, y: 22 }, gross: 1.12, ruht: { x: 470, y: 470 } };
/** Ab so viel Weg zur Seite fliegt es, ohne auf das Abheben zu warten; beim Abheben reicht weniger. */
const WEIT = 46, ZUCKT = 14;
const PAPIER = '#fbf4df', GLAS = '#9fd0c8';

const Stueck = memo(function Stueck({ was: { sorte, form } }: { was: Abfall }): ReactNode {
  const glanz = { fill: 'none', stroke: '#ffffff', strokeWidth: 7, strokeLinecap: 'round' } as const, dick = { ...STRICH, strokeWidth: 4 };
  if (sorte === 'glas') {
    if (form === 0) return <><path d="M-13 -62H13V-30Q30 -18 30 2V50Q30 60 20 60H-20Q-30 60 -30 50V2Q-30 -18 -13 -30Z" fill={GLAS} {...dick} /><path d="M-17 -68H17V-54H-17Z" fill={FARBE.senf} {...dick} /><path d="M-30 12H30V40H-30Z" fill={FARBE.creme} {...dick} /><path d="M-12 26H12" {...dick} /><path d="M-19 -6Q-18 -14 -12 -18" {...glanz} /></>;
    if (form === 1) return <><path d="M-38 -36H38Q46 -30 46 -18V46Q46 58 34 58H-34Q-46 58 -46 46V-18Q-46 -30 -38 -36Z" fill={GLAS} {...dick} /><path d="M-40 -56H40V-36H-40Z" fill={FARBE.terrakotta} {...dick} /><path d="M-22 -56V-36M0 -56V-36M22 -56V-36" {...dick} strokeWidth="2.6" /><path d="M-32 38V-14" {...glanz} /><path d="M-12 14Q0 26 18 8" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.7" /></>;
    return <><path d="M-34 -56H34Q36 -2 6 8V42H26V56H-26V42H-6V8Q-36 -2 -34 -56Z" fill={GLAS} {...dick} /><path d="M-22 -44Q-22 -22 -12 -10" {...glanz} /><path d="M14 -56L4 -38L16 -28L8 -14" fill="none" {...dick} strokeWidth="3" /></>;
  }
  if (form === 0) return <><path d="M-50 -46H40V48H-50Z" fill={PAPIER} {...dick} transform="rotate(-6)" /><g transform="rotate(-6)"><path d="M-40 -34H30V-18H-40Z" fill={FARBE.tinte} /><path d="M-40 -6H-8M-40 6H-8M-40 18H-8M-40 30H30M4 -6H30V18H4Z" {...dick} strokeWidth="3.4" fill="none" /></g></>;
  if (form === 1) return <><path d="M-46 6L-34 -34L-8 -50L20 -42L46 -20L48 14L28 44L-6 52L-36 38Z" fill={PAPIER} {...dick} /><path d="M-34 -34L-14 -12L-46 6M-14 -12L20 -42M-14 -12L8 14L48 14M8 14L-6 52M8 14L24 -8L46 -20M-14 20L-36 38" fill="none" {...dick} strokeWidth="2.8" /></>;
  return <><path d="M-54 -36H54V40H-54Z" fill={PAPIER} {...dick} /><path d="M-54 -36L0 12L54 -36M-54 40L-16 0M54 40L16 0" fill="none" {...dick} strokeWidth="3.4" /><circle cy="8" r="11" fill={FARBE.terrakotta} {...dick} strokeWidth="3" /></>;
});

/** Glas ist eine runde Kuppel mit Löchern, Papier ein eckiger Kasten mit Schlitz: Sie unterscheiden sich schon im Umriss. Boden bei y = 0. */
const Tonne = memo(function Tonne({ sorte }: { sorte: Sorte }): ReactNode {
  const dick = { ...STRICH, strokeWidth: 4 };
  return (
    <>
      <ellipse cx="6" cy="2" rx="104" ry="13" fill={FARBE.tinte} opacity="0.25" />
      {sorte === 'glas'
        ? <><path d="M-92 -96C-92 -196 -50 -226 0 -226C50 -226 92 -196 92 -96L82 0H-82Z" fill={FARBE.blaugrau} {...dick} /><path d="M-94 -104H94V-84H-94Z" fill="#48798a" {...dick} /><circle cy="-178" r="27" fill={FARBE.tinte} /><circle cy="-175" r="21" fill="#1d1a24" /></>
        : <><path d="M-90 -190H90L82 0H-82Z" fill={FARBE.senf} {...dick} /><path d="M-100 -214H100V-180H-100Z" fill="#b98525" {...dick} /><path d="M-60 -204H60V-192H-60Z" fill="#1d1a24" {...dick} strokeWidth="3" /></>}
      <circle cy="-58" r="47" fill={FARBE.creme} {...dick} />
      {sorte === 'glas'
        ? <path d="M-7 -94H7V-77Q17 -70 17 -60V-34Q17 -28 11 -28H-11Q-17 -28 -17 -34V-60Q-17 -70 -7 -77ZM-17 -54H17M-17 -40H17" fill={GLAS} {...dick} strokeWidth="3.6" />
        : <path d="M-22 -92H10L24 -78V-26H-22ZM10 -92V-78H24M-12 -66H14M-12 -54H14M-12 -42H14" fill="#ffffff" {...dick} strokeWidth="3.6" />}
    </>
  );
});

const Hof = memo(function Hof({ hoch }: { hoch: boolean }): ReactNode {
  const oben = hoch ? 330 : 296;
  return (
    <>
      <Wand farbe="#d8a288" linie="#d8a288" />
      {Array.from({ length: 26 }, (_, r) => <path key={r} d={`M-900 ${oben - 40 - r * 40}H1620${Array.from({ length: 28 }, (_, i) => `M${-900 + i * 92 + (r % 2) * 46} ${oben - 40 - r * 40}v40`).join('')}`} fill="none" stroke="#c48b70" strokeWidth="3" />)}
      <Pappe d={`M-900 ${oben}H1620V1060H-900Z`} farbe="#a39a9c" />
      <path d={`M-900 ${oben + 20}H1620`} stroke="#8a8185" strokeWidth="3" strokeDasharray="60 12" />
    </>
  );
});

interface Wurf { nr: number; was: Abfall; von: Ort; nach: Ort }

export function Muell({ gesperrt, fertig, hoch, vormachen, stand, ziehe }: Offenteil<MuellAufgabe>): ReactNode {
  const mass = hoch ? HOCH : QUER, { links, rechts, boden, s: gr, stueck, gross, ruht } = mass;
  const glas = useRef<SVGGElement>(null), papier = useRef<SVGGElement>(null), teil = useRef<SVGGElement>(null), hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null);
  const zug = useRef<{ von: Ort; weg: Ort } | null>(null), handOrt = useRef<Ort>(ruht), gezogen = useRef<Ort>({ x: 0, y: 0 });
  const [wuerfe, setzeWuerfe] = useState<readonly Wurf[]>([]);
  /** Welche Tonne den letzten Fehlwurf abgelehnt hat. */
  const [falsch, setzeFalsch] = useState<Sorte | null>(null);
  const s0 = stand(), a = s0?.aufgabe ?? null, was = a?.stuecke[a.getan], danach = a?.stuecke[a.getan + 1];
  const wandern = s0 !== null && s0.zeit < s0.aufgabe.tauschtBis;

  useBilder((t) => {
    const s = stand();
    const linksGlas = s?.aufgabe.glasLinks ?? true, k = s ? 1 - Math.min(1, Math.max(0, (s.aufgabe.tauschtBis - s.zeit) / SPIEL.muell.tausch)) : 1, weich = k * k * (3 - 2 * k), bogen = Math.sin(Math.PI * k);
    // Beim Tausch hüpft die eine hinten herum, die andere vorn vorbei.
    const von = linksGlas ? rechts : links, nach = linksGlas ? links : rechts;
    setze(glas.current, { x: von + (nach - von) * weich, y: boden - 56 * bogen }, ` scale(${(gr * (1 - 0.12 * bogen)).toFixed(3)})`);
    setze(papier.current, { x: nach + (von - nach) * weich, y: boden + 14 * bogen }, ` scale(${(gr * (1 + 0.08 * bogen)).toFixed(3)})`);
    const z = zug.current, g = gezogen.current, soll = z ? z.weg : { x: 0, y: 0 }, zieht = z ? 1 : 0.3;
    gezogen.current = { x: g.x + (soll.x - g.x) * zieht, y: g.y + (soll.y - g.y) * zieht };
    let versatz = gezogen.current, druck = false, ziel: Ort = vormachen ? ruht : { x: ruht.x + 60, y: ruht.y + 280 };
    if (vormachen && s) {
      // Einmal zur richtigen Seite wischen und zurück; geschossen wird dabei nicht.
      const v = t % 1.9, richtig = (s.aufgabe.stuecke[s.aufgabe.getan]?.sorte === 'glas') === linksGlas ? -1 : 1, wisch = { x: stueck.x + richtig * 92, y: stueck.y + 16 };
      ziel = entlang([[0, ruht], [0.5, stueck], [0.7, stueck], [1.05, wisch], [1.25, wisch], [1.8, ruht]], v);
      druck = v > 0.5 && v < 1.2;
      if (druck && v > 0.7) versatz = { x: (ziel.x - stueck.x) * 0.9, y: 0 };
    }
    setze(teil.current, { x: stueck.x + versatz.x, y: stueck.y + versatz.y * 0.5 }, ` rotate(${(versatz.x * 0.16).toFixed(1)}) scale(${gross})`);
    const h = handOrt.current;
    handOrt.current = { x: h.x + (ziel.x - h.x) * 0.3, y: h.y + (ziel.y - h.y) * 0.3 };
    setze(hand.current, handOrt.current); setze(ring.current, handOrt.current);
    if (ring.current) ring.current.style.opacity = druck ? '1' : '0';
  });

  const wirf = (seite: Seite): void => {
    const s = stand(), jetziges = s?.aufgabe.stuecke[s.aufgabe.getan];
    if (!s || !jetziges) return;
    const nach = { x: seite === 'links' ? links : rechts, y: boden - 184 * gr }, von = { x: stueck.x + gezogen.current.x, y: stueck.y };
    zug.current = null;
    const urteil = ziehe({ spiel: 'muell', seite, um: s.zeit }, nach, 0.2);
    if (urteil === 'falsch') setzeFalsch((seite === 'links') === s.aufgabe.glasLinks ? 'glas' : 'papier');
    if (urteil !== 'gut') return;
    gezogen.current = { x: 0, y: 0 };
    setzeWuerfe((w) => [...w.slice(-2), { nr: s.aufgabe.getan, was: jetziges, von, nach }]);
  };
  useTasten((code) => { const p = pfeil(code); if (!p?.x) return false; wirf(p.x < 0 ? 'links' : 'rechts'); return true; });

  return (
    <Buehne finger={{
      runter: (o) => { zug.current = { von: o, weg: { x: 0, y: 0 } }; },
      zieht: (o) => {
        const z = zug.current;
        if (!z) return;
        z.weg = { x: o.x - z.von.x, y: o.y - z.von.y };
        if (!gesperrt && !wandern && Math.abs(z.weg.x) >= WEIT) wirf(z.weg.x < 0 ? 'links' : 'rechts');
      },
      hoch: () => { const z = zug.current; zug.current = null; if (z && Math.abs(z.weg.x) >= ZUCKT) wirf(z.weg.x < 0 ? 'links' : 'rechts'); },
    }}>
      <Hof hoch={hoch} />
      <g ref={glas}><g className={gesperrt && falsch === 'glas' ? 'skm-zuckt' : undefined}><Tonne sorte="glas" /></g></g>
      <g ref={papier}><g className={gesperrt && falsch === 'papier' ? 'skm-zuckt' : undefined}><Tonne sorte="papier" /></g></g>
      {/* Wohin man schnippen kann. */}
      {!fertig && <g opacity={wandern ? 0.25 : 1}>{[-1, 1].map((r) => <path key={r} transform={`translate(${stueck.x + r * 112} ${stueck.y}) scale(${r} 1)`} className="skm-wink" d="M-14 -9H6V-22L30 0L6 22V9H-14Z" fill={FARBE.creme} {...STRICH} />)}</g>}
      {danach && !wandern && <g key={`d${a!.getan}`} transform={`translate(${stueck.x} ${stueck.y + (hoch ? -96 : 118)}) scale(0.4)`} opacity="0.8"><Stueck was={danach} /></g>}
      {was && !fertig && !wandern && (
        <g ref={teil}><g key={a!.getan} className="skm-rutscht-nach" style={{ '--skm-her': hoch ? '-90px' : '100px' } as CSSProperties}><g className={gesperrt ? 'skm-nein' : undefined}><path d="M-52 62Q0 78 52 62" fill="none" stroke={FARBE.tinte} strokeWidth="8" strokeLinecap="round" opacity="0.18" /><Stueck was={was} /></g></g></g>
      )}
      {wuerfe.map((w) => <g key={w.nr} className="skm-wurf" style={{ '--vx': `${w.von.x.toFixed(0)}px`, '--vy': `${w.von.y}px`, '--nx': `${w.nach.x}px`, '--ny': `${w.nach.y}px` } as CSSProperties}><Stueck was={w.was} /></g>)}
      {!hoch && <g><Taste x={links} y={boden + 8} an={180} /><Taste x={rechts} y={boden + 8} an={0} /></g>}
      <Druckring ref={ring} />
      <Hand ref={hand} griff="zeigt" dreh={-24} s={0.84} />
    </Buehne>
  );
}
