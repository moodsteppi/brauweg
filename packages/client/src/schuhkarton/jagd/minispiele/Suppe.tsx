/** Die Suppe kocht über: sechs Runden rühren. Wer hetzt, dem spritzt sie. Der Schaum über dem Rand wird mit jeder Runde kleiner. */
import { memo, useLayoutEffect, useRef, type ReactNode } from 'react';

import { hastJetzt } from '@brauweg/schuhkarton-kern/jagd/spiele/suppe';
import { spielZug } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { SpielSicht, SuppeAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { useGeraet } from '../eingabe/geraet';
import { Band, Buehne, Druckring, Hand, Pappe, Pfeiltasten, STRICH, Taste, Wand, gehalten, pfeil, setze, useBilder, useTasten, type Ort, type Spielteil } from './Buehne';

const TOPF: Ort = { x: 360, y: 206 }, RAND = 138, INNEN = 116;
/** Näher an der Mitte ist die Richtung des Fingers nur Zittern. */
const MITTE = 14;
/** Abstand zwischen zwei Zügen in Sekunden: rund 18 je Sekunde, die Regel erwartet 10 bis 20. */
const SENDEN = 0.055;
const KREIS = 2 * Math.PI;
/**
 * Pfeile rechts und links rühren: Wer hält, wird immer schneller und muss rechtzeitig loslassen, wie mit dem Finger auch. Runden je Sekunde, und je
 * Sekunde so viel mehr oder weniger. Der Stick rührt selbst, sobald er weit genug draußen ist.
 */
const TASTE = { ab: 0.55, mehr: 0.55, weniger: 1.6, hoechstens: 2.4 } as const, STICK_AB = 0.6;
/** Umfang des Hastrings, damit er sich als Strich füllen lässt. */
const RING = KREIS * (RAND - 6);

const Herd = memo(function Herd({ hoch }: { hoch: boolean }): ReactNode {
  return (
    <>
      <Wand farbe="#d9bd8b" linie="#c4a26a" />
      <Pappe d={hoch ? 'M168 -20H552V470H168Z' : 'M96 40H624V392H96Z'} farbe="#5a6473" />
      <path d={hoch ? 'M182 -6H538V456H182Z' : 'M112 56H608V376H112Z'} fill="none" stroke="#76808f" strokeWidth="3" strokeDasharray="14 9" />
      <Band x={hoch ? 174 : 100} y={hoch ? 0 : 62} dreh={-44} /><Band x={hoch ? 546 : 620} y={hoch ? 0 : 62} dreh={44} />
      <g className="skm-flamme">
        {Array.from({ length: 18 }, (_, i) => <path key={i} transform={`translate(${TOPF.x} ${TOPF.y}) rotate(${i * 20})`} d={`M-11 ${-RAND + 4}Q-9 ${-RAND - 16} 0 ${-RAND - 22}Q9 ${-RAND - 16} 11 ${-RAND + 4}Z`} fill={FARBE.terrakotta} stroke={FARBE.senf} strokeWidth="3" />)}
      </g>
      {/* Drehknöpfe und ein Topflappen. */}
      <g transform={hoch ? 'translate(94 70)' : undefined}>{[132, 190].map((x) => <g key={x}><circle cx={x} cy="344" r="19" fill={FARBE.creme} {...STRICH} /><path d={`M${x} 344L${x + 8} 332`} {...STRICH} /></g>)}</g>
      <g transform={hoch ? 'translate(-78 88) rotate(9 556 320)' : 'rotate(9 556 320)'}><Pappe d="M520 288H594V358H520Z" farbe={FARBE.terrakotta} /><path d="M530 298H584V348H530Z" fill="none" stroke={FARBE.creme} strokeWidth="3" strokeDasharray="7 6" /></g>
      {/* Topf von oben mit zwei Griffen. */}
      <Pappe d={`M${TOPF.x - RAND - 40} 184H${TOPF.x + RAND + 40}V228H${TOPF.x - RAND - 40}Z`} farbe={FARBE.blaugrau} />
      <circle cx={TOPF.x + 4} cy={TOPF.y + 8} r={RAND} fill={FARBE.tinte} opacity="0.3" />
      <circle cx={TOPF.x} cy={TOPF.y} r={RAND} fill={FARBE.blaugrau} {...STRICH} strokeWidth="4" />
      <circle cx={TOPF.x} cy={TOPF.y} r={INNEN + 4} fill="#3f6d7b" {...STRICH} />
    </>
  );
});

/** Was in der Suppe schwimmt: Möhren, Erbsen, ein Lorbeerblatt. Liegt weiter außen träger mit. */
const Einlage = memo(function Einlage(): ReactNode {
  return (
    <>
      <path d="M-62 -14A64 64 0 0 1 20 -60M66 22A70 70 0 0 1 -22 66" fill="none" stroke="#f0bd74" strokeWidth="8" strokeLinecap="round" />
      {[[40, -52], [-74, 26], [18, 78], [-30, -78]].map(([x, y]) => <g key={x}><circle cx={x} cy={y} r="13" fill="#e0692f" {...STRICH} strokeWidth="2.6" /><circle cx={x} cy={y} r="5" fill="#f3a15f" /></g>)}
      {[[74, 10], [-46, 58], [-12, -52], [60, 56], [-84, -26], [-20, 30], [34, 22]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="7.5" fill={FARBE.blattgruen} {...STRICH} strokeWidth="2.4" />)}
      <path d="M-66 -52Q-48 -70 -30 -50Q-50 -36 -66 -52ZM-64 -52H-36" fill="#7da05f" {...STRICH} strokeWidth="2.4" />
    </>
  );
});

/** Sechs Schaumberge über dem Rand, einer je Runde. */
const SCHAUM = Array.from({ length: SPIEL.suppe.runden }, (_, i) => { const w = (i / SPIEL.suppe.runden) * KREIS - 0.9; return { x: TOPF.x + Math.cos(w) * 118, y: TOPF.y + Math.sin(w) * 112, dreh: (w * 180) / Math.PI + 90 }; });

export function Suppe({ aufgabe, punkte, unterwegs, gesperrt, fertig, hoch, vormachen, melde }: Spielteil<Extract<SpielSicht, { art: 'suppe' }>>): ReactNode {
  const loeffel = useRef<SVGGElement>(null), hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null), einlage = useRef<SVGGElement>(null), hastring = useRef<SVGCircleElement>(null), blasen = useRef<SVGGElement>(null);
  /** Dieselbe Rechnung wie auf dem Server, mit der Uhr des Geräts: So merkt man die Hast, bevor die Antwort da ist. */
  const eigene = useRef<SuppeAufgabe>({ art: 'suppe', gedreht: 0, hast: 0, hastUm: 0, winkel: null });
  const finger = useRef<{ winkel: number; weite: number } | null>(null), gesendet = useRef(0), lage = useRef({ winkel: -0.6, weite: 66, schwung: 0, dreht: 0, um: 0 });

  useLayoutEffect(() => { if (gesperrt) { eigene.current.hast = 0; eigene.current.winkel = null; } }, [gesperrt]);
  // Läuft die eigene Rechnung weg (ein Zug ging verloren), gilt die des Servers. Bis 0,6 Runden ist es nur der Weg durch die Leitung.
  useLayoutEffect(() => {
    const e = eigene.current;
    if (aufgabe && unterwegs.length === 0 && Math.abs(Math.abs(e.gedreht) - aufgabe.runden) > 0.6) e.gedreht = (Math.sign(e.gedreht) || 1) * aufgabe.runden;
  }, [aufgabe, unterwegs]);

  /** Mit den Pfeilen: Tempo und Winkel. */
  const dreht = useRef(0), ohneFinger = useRef(false);
  const unten = useTasten((code) => (pfeil(code)?.x ?? 0) !== 0);
  useBilder((t) => {
    const l = lage.current, dt = Math.min(0.05, t - l.um), s = unten.stick, weit = Math.hypot(s.x, s.y), richtung = weit > 0 ? 0 : gehalten(unten).x;
    l.um = t;
    if (richtung && Math.sign(dreht.current) !== -richtung) dreht.current = richtung * Math.min(TASTE.hoechstens, Math.max(TASTE.ab, Math.abs(dreht.current)) + TASTE.mehr * dt);
    else dreht.current = Math.sign(dreht.current) * Math.max(0, Math.abs(dreht.current) - TASTE.weniger * dt);
    if (weit > STICK_AB) { finger.current = { winkel: Math.atan2(s.y, s.x), weite: 74 }; ohneFinger.current = true; } else if (dreht.current) { const w = l.winkel + dreht.current * KREIS * dt; finger.current = { winkel: Math.atan2(Math.sin(w), Math.cos(w)), weite: 70 }; ohneFinger.current = true; } else if (ohneFinger.current) { finger.current = null; ohneFinger.current = false; }
    const f = finger.current;
    let { winkel, weite } = l;
    if (f) { winkel = f.winkel; weite = f.weite; } else if (vormachen) { winkel = ((t * 0.8 * KREIS) % KREIS) - Math.PI; weite = 70; }
    const weg = ((winkel - l.winkel) / KREIS) - Math.round((winkel - l.winkel) / KREIS);
    // Die Suppe dreht sich träge mit und läuft nach.
    l.schwung += ((dt > 0 ? weg / dt : 0) * 0.55 - l.schwung) * (1 - Math.exp(-dt * 5));
    l.dreht += l.schwung * dt * 360;
    l.winkel = winkel; l.weite += (weite - l.weite) * (1 - Math.exp(-dt * 20));

    if (f && aufgabe && !gesperrt && !fertig && t - gesendet.current >= SENDEN) {
      gesendet.current = t;
      const zug = { spiel: 'suppe', winkel: f.winkel } as const;
      const urteil = spielZug(eigene.current, zug, t);
      // Die letzte Runde gilt erst, wenn der Server sie meldet: Läge das Gerät eine Spur vor ihm, nähme die Bühne den Finger zu
      // früh weg, und die fehlenden Grad kämen nie an. Bis dahin geht jeder Zug hinaus, auch wenn die eigene Rechnung fertig ist.
      const runde = Math.floor(Math.abs(eigene.current.gedreht) + 1e-6), letzte = urteil === 'gut' && runde >= aufgabe.anzahl;
      melde(zug, urteil === 'nichts' || letzte ? 'weiter' : urteil, wo(l.winkel, 70), runde);
    }
    const hast = gesperrt ? 1 : Math.max(aufgabe && !f ? aufgabe.hast : 0, hastJetzt(eigene.current, t) / SPIEL.suppe.vorsprung);
    hastring.current?.setAttribute('stroke-dashoffset', (RING * (1 - Math.min(1, hast))).toFixed(1));
    blasen.current?.setAttribute('transform', `translate(${TOPF.x} ${TOPF.y}) scale(${(0.9 + hast * 0.28).toFixed(2)})`);
    const o = wo(l.winkel, l.weite);
    einlage.current?.setAttribute('transform', `translate(${TOPF.x} ${TOPF.y}) rotate(${l.dreht.toFixed(1)})`);
    setze(loeffel.current, o); setze(hand.current, { x: o.x + 38, y: o.y + 34 }); setze(ring.current, { x: o.x + 38, y: o.y + 34 });
    if (ring.current) ring.current.style.opacity = vormachen ? '1' : '0';
  });

  const ruehrt = (o: Ort): void => {
    const x = o.x - TOPF.x, y = o.y - TOPF.y, weit = Math.hypot(x, y);
    if (weit < MITTE) return;
    finger.current = { winkel: Math.atan2(y, x), weite: Math.min(82, Math.max(38, weit)) };
  };

  return (
    <Buehne finger={{ runter: ruehrt, zieht: ruehrt, hoch: () => { finger.current = null; } }}>
      <Herd hoch={hoch} />
      <circle cx={TOPF.x} cy={TOPF.y} r={INNEN} fill="#dd9540" />
      <g ref={einlage}><Einlage /></g>
      <g ref={blasen}><g className="skm-blasen" data-ruhig={fertig || undefined}>{[[-60, -40, 13], [52, -30, 16], [-18, 46, 18], [44, 62, 11], [-72, 40, 10], [6, -72, 14]].map(([x, y, r], i) => <g key={x} style={{ animationDelay: `${i * -0.27}s` }}><circle cx={x} cy={y} r={r} fill="#f5cf90" {...STRICH} strokeWidth="2.4" /><path d={`M${x! - r! * 0.5} ${y! - r! * 0.2}Q${x! - r! * 0.4} ${y! - r! * 0.6} ${x} ${y! - r! * 0.6}`} fill="none" stroke={FARBE.creme} strokeWidth="3" strokeLinecap="round" /></g>)}</g></g>
      {/* Der Rand läuft rot voll, je hastiger man rührt. */}
      <circle cx={TOPF.x} cy={TOPF.y} r={RAND - 6} fill="none" stroke="#3f6d7b" strokeWidth="10" />
      <circle ref={hastring} cx={TOPF.x} cy={TOPF.y} r={RAND - 6} fill="none" stroke="#e8532f" strokeWidth="10" strokeDasharray={RING} strokeDashoffset={RING} transform={`rotate(-90 ${TOPF.x} ${TOPF.y})`} />
      {SCHAUM.map((s, i) => (
        <g key={i} transform={`translate(${s.x} ${s.y}) rotate(${s.dreh})`}>
          <g className="skm-schaum" data-weg={fertig || i < punkte || undefined}>
            <path d="M-46 14C-58 -2 -44 -20 -28 -16C-22 -36 4 -38 12 -22C28 -34 50 -18 42 0C54 8 44 22 30 19C18 28 -4 26 -10 19C-24 28 -42 26 -46 14Z" fill={FARBE.creme} {...STRICH} />
            <path d="M-28 -2Q-22 -12 -12 -6M8 -8Q18 -14 24 -4M-10 10Q0 4 8 10" fill="none" stroke="#dcc394" strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>
      ))}
      {gesperrt && <g className="skm-spritzt">{[20, 75, 130, 200, 260, 320].map((w) => <path key={w} transform={`translate(${TOPF.x} ${TOPF.y}) rotate(${w}) translate(0 -158)`} d="M0 -18Q13 4 0 12Q-13 4 0 -18Z" fill="#dd9540" {...STRICH} />)}</g>}
      <g ref={loeffel}><path d="M6 6L46 42" stroke={FARBE.tinte} strokeWidth="17" strokeLinecap="round" /><path d="M6 6L46 42" stroke="#c99a5f" strokeWidth="10" strokeLinecap="round" /><ellipse rx="22" ry="17" transform="rotate(42)" fill="#c99a5f" {...STRICH} strokeWidth="4" /><ellipse rx="13" ry="9" transform="rotate(42)" fill="#a97b43" /></g>
      {!hoch && <Ruehrtasten />}
      <Druckring ref={ring} />
      <Hand ref={hand} griff="greift" dreh={-34} s={0.86} />
    </Buehne>
  );
}
const Ruehrtasten = (): ReactNode => (useGeraet() === 'pad' ? <Pfeiltasten x={-34} y={326} /> : <><Taste x={34} y={326} an={180} /><Taste x={68} y={326} an={0} /></>);
const wo = (winkel: number, weite: number): Ort => ({ x: TOPF.x + Math.cos(winkel) * weite, y: TOPF.y + Math.sin(winkel) * weite });
