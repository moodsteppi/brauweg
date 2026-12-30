/** Eine Fliege nervt: fünfmal treffen. Sie schwirrt vor der Lampe, nach jedem Treffer schneller. */
import { memo, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import type { SpielSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import { Band, Buehne, Druckring, Hand, Pappe, STRICH, Wand, Zeigertasten, entlang, jetzt, setze, useBilder, type Feld, type Ort, type Spielteil } from './Buehne';

/** Das Flugfeld der Regeln (0 bis 1) auf der Bühne. Der Umkreis ist dort eine Ellipse, quer rund 115 × 70, hochkant 80 × 100. */
const FLUG_QUER: Feld = { x: 120, y: 58, b: 480, h: 294 }, FLUG_HOCH: Feld = { x: 195, y: -20, b: 330, h: 420 };
const flugfeld = (hoch: boolean): Feld => (hoch ? FLUG_HOCH : FLUG_QUER);
const ausFeld = (f: Feld, o: Ort): Ort => ({ x: f.x + o.x * f.b, y: f.y + o.y * f.h });
const klemme = (v: number): number => Math.min(1, Math.max(0, v));
const insFeld = (f: Feld, o: Ort): Ort => ({ x: klemme((o.x - f.x) / f.b), y: klemme((o.y - f.y) / f.h) });
const RUHT_QUER: Ort = { x: 640, y: 306 }, RUHT_HOCH: Ort = { x: 520, y: 440 };
/** So lange liegt die Hand nach einem Schlag auf. */
const SCHLAG = 0.3;

const Zimmer = memo(function Zimmer(): ReactNode {
  return (
    <>
      <Wand farbe="#4f5f78" linie="#435168" />
      <circle cx="360" cy="196" r="230" fill={FARBE.senf} opacity="0.2" /><circle cx="360" cy="196" r="168" fill="#f3cf78" opacity="0.32" /><circle cx="360" cy="196" r="104" fill="#fbe6a8" opacity="0.5" />
      {/* Ein Bild und ein Regal, damit es ein Zimmer ist. */}
      <g transform="rotate(-4 60 150)"><Pappe d="M10 100H112V196H10Z" farbe={FARBE.creme} /><path d="M22 184L48 146L66 168L82 152L102 184Z" fill={FARBE.blattgruen} {...STRICH} /><circle cx="86" cy="124" r="9" fill={FARBE.senf} {...STRICH} /><Band x={61} y={99} dreh={3} /></g>
      <Pappe d="M616 176H820V190H616Z" farbe="#c99a5f" /><Pappe d="M640 126H658V176H640Z" farbe={FARBE.terrakotta} schatten={2} /><Pappe d="M660 116H682V176H660Z" farbe={FARBE.blaugrau} schatten={2} /><Pappe d="M686 132L702 128L712 174L696 176Z" farbe={FARBE.senf} schatten={2} />
    </>
  );
});

const Fluegeltier = (): ReactNode => (
  <>
    <g className="skm-fluegel"><ellipse cx="-19" cy="-12" rx="20" ry="11" transform="rotate(24 -19 -12)" fill={FARBE.creme} opacity="0.9" {...STRICH} strokeWidth="2.4" /><ellipse cx="19" cy="-12" rx="20" ry="11" transform="rotate(-24 19 -12)" fill={FARBE.creme} opacity="0.9" {...STRICH} strokeWidth="2.4" /></g>
    <ellipse cy="6" rx="14" ry="18" fill="#59536b" {...STRICH} /><path d="M-12 4Q0 10 12 4M-11 13Q0 19 11 13" fill="none" stroke={FARBE.creme} strokeWidth="2.6" />
    <circle cy="-14" r="11" fill="#59536b" {...STRICH} /><circle cx="-6" cy="-17" r="6" fill={FARBE.terrakotta} {...STRICH} strokeWidth="2.4" /><circle cx="6" cy="-17" r="6" fill={FARBE.terrakotta} {...STRICH} strokeWidth="2.4" />
    <circle cx="-5" cy="-18" r="2" fill={FARBE.creme} /><circle cx="7" cy="-18" r="2" fill={FARBE.creme} />
  </>
);

export function Fliege({ aufgabe, punkte, gesperrt, fertig, hoch, vormachen, melde }: Spielteil<Extract<SpielSicht, { art: 'fliege' }>>): ReactNode {
  const RUHT = hoch ? RUHT_HOCH : RUHT_QUER, flugraum = flugfeld(hoch);
  const tier = useRef<SVGGElement>(null), hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null);
  const flug = useRef<{ runde: number; von: Ort; bis: Ort; um: number; dauer: number } | null>(null), ort = useRef<Ort>({ x: 0.5, y: 0.5 });
  const schlag = useRef<{ wo: Ort; um: number } | null>(null), handOrt = useRef<Ort>(RUHT);
  const [getroffen, setzeGetroffen] = useState<{ nr: number; wo: Ort } | null>(null);
  /** Ein Treffer ist unterwegs: Sie taumelt schon, die nächste kommt erst mit der Sicht. */
  const fliegt = aufgabe !== null && !fertig && punkte === aufgabe.runde;

  // Zwischen zwei Sichten gleiten; springt die Runde, ist es eine neue Fliege an einem anderen Ort.
  useLayoutEffect(() => {
    if (!aufgabe) { flug.current = null; return; }
    const neu = { x: aufgabe.x, y: aufgabe.y }, alt = flug.current, t = jetzt();
    flug.current = alt && alt.runde === aufgabe.runde && t - alt.um < 0.4
      ? { runde: alt.runde, von: ort.current, bis: neu, um: t, dauer: Math.min(0.1, Math.max(0.05, t - alt.um)) }
      : { runde: aufgabe.runde, von: neu, bis: neu, um: t, dauer: 0.05 };
  }, [aufgabe]);

  useBilder((t) => {
    const f = flug.current;
    if (f) {
      const k = Math.min(1, (t - f.um) / f.dauer);
      ort.current = { x: f.von.x + (f.bis.x - f.von.x) * k, y: f.von.y + (f.bis.y - f.von.y) * k };
    }
    const da = ausFeld(flugraum, ort.current);
    setze(tier.current, { x: da.x + Math.sin(t * 31) * 1.6, y: da.y + Math.cos(t * 37) * 1.6 }, ` rotate(${(Math.sin(t * 5) * 14).toFixed(1)})`);
    const s = schlag.current, h = handOrt.current;
    let ziel = RUHT, druck = 0;
    if (s && t - s.um < SCHLAG) { ziel = s.wo; druck = 1; } else if (vormachen) {
      // Ausholen, dorthin, wo sie gerade ist, zuschlagen, zurück.
      const v = t % 1.9, dort = aufgabe ? da : { x: 360, y: 200 };
      ziel = entlang([[0, RUHT], [0.5, RUHT], [1, dort], [1.35, dort], [1.8, RUHT]], v);
      druck = v > 1 && v < 1.35 ? 1 : 0;
    }
    const zieht = druck && s && t - s.um < SCHLAG ? 1 : 0.24;
    handOrt.current = { x: h.x + (ziel.x - h.x) * zieht, y: h.y + (ziel.y - h.y) * zieht };
    setze(hand.current, handOrt.current, ` scale(${druck ? 0.92 : 1.06})`);
    setze(ring.current, handOrt.current);
    if (ring.current) ring.current.style.opacity = vormachen && druck ? '1' : '0';
  });

  const schlaegt = (wo: Ort): void => {
    schlag.current = { wo, um: jetzt() };
    if (!aufgabe || !fliegt || gesperrt) return;
    const da = insFeld(flugraum, wo), hier = ort.current;
    const trifft = Math.hypot(da.x - hier.x, da.y - hier.y) <= aufgabe.umkreis;
    const regung = melde({ spiel: 'fliege', ...da }, trifft ? 'gut' : 'falsch', wo);
    if (regung === 'gut') setzeGetroffen({ nr: punkte, wo: ausFeld(flugraum, hier) });
  };

  return (
    <Buehne finger={{ runter: schlaegt }} zeiger={{ ab: { x: 360, y: 200 } }}>
      <Zimmer />
      <g className="skm-lampe" data-stoss={gesperrt || undefined}>
        <path d="M360 -700V92" stroke={FARBE.tinte} strokeWidth="6" />
        <circle cx="360" cy="178" r="25" fill="#fff3c4" {...STRICH} />
        <path d="M322 96H398L444 172Q360 192 276 172Z" fill={FARBE.terrakotta} {...STRICH} strokeWidth="4" />
        <path d="M330 104L298 166M390 104L422 166M360 100V178" stroke="#e39a86" strokeWidth="5" strokeLinecap="round" />
        <path d="M344 82H376V98H344Z" fill={FARBE.senf} {...STRICH} />
      </g>
      {fliegt && <g ref={tier}><g key={aufgabe.runde} className="skm-taucht-auf"><Fluegeltier /></g></g>}
      {getroffen && (
        <g key={getroffen.nr} transform={`translate(${getroffen.wo.x} ${getroffen.wo.y})`}>
          <path className="skm-patsch" d="M0 -46L11 -19L40 -30L24 -4L48 14L18 17L14 46L-4 22L-30 40L-23 11L-50 2L-23 -12L-34 -38L-9 -22Z" fill={FARBE.senf} {...STRICH} />
          <g className="skm-taumelt"><Fluegeltier /></g>
        </g>
      )}
      {!hoch && <Zeigertasten x={34} y={326} />}
      <Druckring ref={ring} />
      <Hand ref={hand} griff="flach" dreh={-26} className={gesperrt ? 'skm-aua' : undefined} />
    </Buehne>
  );
}
