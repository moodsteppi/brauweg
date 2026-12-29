/** Die beiden Bühnen der Übung als Zeichnung. Hundert Einheiten sind ein Meter; wer tiefer im Bild steht, steht etwas höher. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

import { t } from '../../../i18n';
import { FARBE, MENSCHFARBE } from '../../farben';
import { AlienArm, MenschG, type Haltung } from '../../oberflaeche/rahmen/Figuren';
import { alienEingabe, alienStick, type Zeiger as Fingerstelle } from '../eingabe/alien';
import type { Fingerzeig, Nachlauf } from '../eingabe/nachlauf';
import { useSteuerung } from '../eingabe/steuerung';
import { AUSGANGFARBEN } from '../modelle/formen';
import { WerkzeugG } from './Bilder';
import { Echo, Ente, Fangkreis, Fluchtschild, Fortschritt, Garten, HAUSFARBE, Kaestchen, Karton, Kartonraum, Klappe, Knopfturm, Lichtschalter, Pappwand, Risse, Schachtelstapel, Schall, Schuh, Seil, Sterne, TINTE, Tisch, Truemmer, Wand, Wuerfel, Zeiger } from './Kulisse';
import { ALIENBREITE, ENTE, FUNDPLATZ, HAUSWAND, HOCKERPLATZ, KARTONKISTE, KARTONPLATZ, KARTONTREPPE, KASTENPLATZ, KREISPLATZ, LICHTSCHALTER, MAUSWAND, RIEGEL, SCHUHPLATZ, SEIL, TISCHPLATZ, UEBUNGSFARBE, type AlienUebung, type Figur, type MenschUebung, type Punkt } from './uebungslauf';

/** Wie groß die Bühne gerade ist, in Bildpunkten; null, solange sie noch nirgends steht. */
function useMass(flaeche: RefObject<Element | null>): { b: number; h: number } | null {
  const [mass, setMass] = useState<{ b: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const miss = (): void => { const r = flaeche.current?.getBoundingClientRect(); if (r?.width && r.height) setMass({ b: r.width, h: r.height }); };
    miss();
    window.addEventListener('resize', miss);
    return () => window.removeEventListener('resize', miss);
  }, [flaeche]);
  return mass;
}

// ---------------------------------------------------------------- Mensch

/** Wie stark die Tiefe das Bild anhebt, je Meter. */
const TIEFE = 32, VORN = 3.9;
const px = (x: number): number => x * 100;
const py = (y: number, z: number): number => -y * 100 - (VORN - z) * TIEFE;
/** So viel ist mindestens zu sehen, hoch und breit. Quer bestimmt die Höhe den Ausschnitt, hochkant die Breite. */
const HOCH = 600, BREIT = 560;

export interface Kamera { x: number; y: number }
type Mass = { b: number; h: number };
const ausschnitt = (m: Mass): Mass => { const h = Math.max(HOCH, (BREIT * m.h) / m.b); return { b: (h * m.b) / m.h, h }; };
/** Worauf ein Finger auf der Bühne zeigt, wie `Szene.zeigtAuf` im Spiel: auf den Boden in Höhe der Füße, und nie hinter die Wand. */
export function zeigtAuf(el: Element, k: Kamera, z: Fingerstelle, f: { x: number; y: number; z: number }): Fingerzeig {
  const r = el.getBoundingClientRect(), m = r.width && r.height ? { b: r.width, h: r.height } : { b: 2, h: 1 }, jePunkt = ausschnitt(m).b / m.b;
  const x = k.x + (z.x - r.left) * jePunkt, y = k.y + (z.y - r.top) * jePunkt;
  return { boden: { x: x / 100, z: Math.min(VORN, Math.max(0, VORN + (y + f.y * 100) / TIEFE)) }, weit: Math.hypot(x - px(f.x), y - py(f.y, f.z)) / 100 };
}

function haltung(u: MenschUebung): Haltung {
  if (!u.gang && !u.figur.amBoden && !u.klettert) return 'jubelt';
  return u.gang || u.klettert || u.knacktGerade ? 'zieht' : 'steht';
}
/** Wohin der Pfeil zeigt. */
function ziel(u: MenschUebung): { x: number; y: number } | null {
  if (u.gang || u.knacktGerade) return null;
  const f = u.figur;
  switch (u.aufgabe) {
    // Immer über dem Nächsten, auf das man springen muss, zuletzt über dem Seil.
    case 'hinaus': { const naechste = KARTONTREPPE.find((k) => k.x - k.b / 2 > f.x || k.h > f.y + 0.3); return naechste ? { x: px(naechste.x), y: py(naechste.h + 0.12, 2) } : { x: px(SEIL.x), y: py(SEIL.h + 1.3, 2) }; }
    case 'verstecken': return u.imSchuh ? null : { x: px(SCHUHPLATZ.x), y: py(SCHUHPLATZ.h + 0.15, SCHUHPLATZ.z) };
    case 'klettern': return u.klettert ? null : { x: px(TISCHPLATZ.x - TISCHPLATZ.b / 2), y: py(TISCHPLATZ.h + 0.12, 2) };
    case 'kasten': return { x: px(KASTENPLATZ.x), y: py(TISCHPLATZ.h + 0.85, KASTENPLATZ.z) };
    case 'geheimweg': return { x: px(MAUSWAND - 0.1), y: py(1.65, 2) };
    case 'werkzeug': return { x: px(FUNDPLATZ.x), y: py(0.95, FUNDPLATZ.z) };
    case 'klappe': return { x: px(HAUSWAND - 0.5), y: py(1.6, 2) };
    default: return null;
  }
}

const Streifen = ({ von, bis, farbe }: { von: number; bis: number; farbe: string }): ReactNode => Array.from({ length: Math.ceil((bis - von) / 80) }, (_, i) => <rect key={i} x={von + i * 80} y={-2400} width="26" height={2400} fill={farbe} />);

export function MenschBuehne({ u, kamera, ziel: hin }: { u: MenschUebung; kamera: RefObject<Kamera | null> & { current: Kamera | null }; ziel: Nachlauf['ziel'] }): ReactNode {
  const flaeche = useRef<SVGSVGElement>(null), mass = useMass(flaeche) ?? { b: 2, h: 1 };
  const bild = ausschnitt(mass);
  const f = u.figur, fx = px(f.x), fy = py(f.y, f.z);
  // Weich hinterher. Links von der Mitte, weil es immer nach rechts geht.
  const nx = fx - bild.b * 0.4, ny = fy - bild.h * 0.62, k = kamera.current;
  kamera.current = k ? { x: k.x + (nx - k.x) * 0.07, y: k.y + (ny - k.y) * 0.07 } : { x: nx, y: ny };
  const { x: kx, y: ky } = kamera.current;

  const wippt = f.amBoden && f.tempo > 0.5 ? Math.abs(Math.sin(u.zeit * (f.tempo > 2.4 ? 13 : 7))) * (f.tempo > 2.4 ? 9 : 4) : 0;
  const z = ziel(u), hinten = py(0, 0), aussen = px(HAUSWAND), maus = px(MAUSWAND), mitte = py(0, 2), tisch = px(TISCHPLATZ.x);
  const { klappe } = u.schloesser, figurHinten = f.z < KASTENPLATZ.z;
  const kasten = <Kaestchen x={px(KASTENPLATZ.x)} y={py(TISCHPLATZ.h, KASTENPLATZ.z) + 8} auf={u.schloesser.kasten.auf >= RIEGEL.kasten.length} />;
  // Vor dem Schuh, solange man sich verstecken soll, und danach vor dem Mauseloch: Dort hindurch kann sie nicht.
  const hand = u.n < 4 ? KREISPLATZ.x : MAUSWAND - 1.1;
  return (
    <svg ref={flaeche} className="sk-figur" viewBox={`${kx} ${ky} ${bild.b} ${bild.h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect x={-2000} y={-2400} width={2000 + aussen} height={2400} fill={HAUSFARBE.tapete} /><Streifen von={-400} bis={maus} farbe={HAUSFARBE.streifen} />
      <rect x={maus} y={-2400} width={aussen - maus} height={2400} fill={HAUSFARBE.tapete2} /><Streifen von={maus} bis={aussen} farbe={HAUSFARBE.streifen2} />
      <Garten x={aussen} y={0} b={1600} h={2400} />
      <rect x={-2000} y={hinten} width={2000 + aussen} height={-hinten} fill={HAUSFARBE.dielen} {...TINTE} />
      <rect x={-2000} y={0} width={2000 + aussen} height={900} fill={HAUSFARBE.kante} {...TINTE} />

      <Kartonraum x={px(KARTONPLATZ.x0)} y={0} b={px(KARTONPLATZ.x1 - KARTONPLATZ.x0)} h={px(KARTONPLATZ.h)} hinten={-hinten} />
      {KARTONTREPPE.map((k, i) => { const Sache = [Wuerfel, Knopfturm, Schachtelstapel][i]!; return <Sache key={k.x} x={px(k.x)} y={mitte + 26} b={px(k.b)} h={px(k.h) + 26} />; })}
      <Pappwand x={px(KARTONPLATZ.x1)} y={0} h={px(KARTONPLATZ.h) - mitte} />
      <Seil x={px(KARTONPLATZ.x1)} y={py(KARTONPLATZ.h, 2)} innen={px(KARTONPLATZ.h - SEIL.h) - 16} aussen={px(KARTONPLATZ.h) + 10} />
      <Ente x={px(ENTE.x)} y={py(0, 2)} platt={u.platt > 0} />
      <Tisch x={tisch} y={mitte + 26} b={px(TISCHPLATZ.b)} h={px(TISCHPLATZ.h) + 18} bein={px(TISCHPLATZ.bein)} />
      {u.handWeg < 0.5 && <Fangkreis x={px(hand)} y={mitte} r={px(KREISPLATZ.r)} className="skj-pulst" />}
      <Wand x={maus} y={mitte + 20} h={2400} loch={150} />
      <Wand x={aussen} y={mitte + 20} h={2400} /><Fluchtschild x={aussen - 74} y={py(2.4, 2)} farbe={AUSGANGFARBEN[0]} />
      {['stillhalten', 'werkzeug'].includes(u.aufgabe) && <><ellipse cx={px(FUNDPLATZ.x)} cy={py(0, FUNDPLATZ.z)} rx="46" ry="13" fill={AUSGANGFARBEN[UEBUNGSFARBE]} fillOpacity="0.85" /><WerkzeugG x={px(FUNDPLATZ.x)} y={py(0.42, FUNDPLATZ.z)} s={1.3} art="schraubenzieher" /></>}
      {hin && !u.gang && <ellipse cx={px(hin.x)} cy={py(f.amBoden ? f.y : 0, hin.z)} rx="34" ry="11" fill="none" stroke={hin.leise ? FARBE.blattgruen : FARBE.creme} strokeWidth="8" />}
      {!figurHinten && kasten}

      <g transform={`translate(${fx} ${fy - wippt})`}>
        <ellipse cx="0" cy={wippt} rx="30" ry="9" fill={FARBE.tinte} opacity={f.amBoden ? 0.25 : 0} />
        <g transform={u.gang?.art === 'klappe' ? 'scale(1 0.72)' : undefined}><MenschG id={0} s={0.95} haltung={haltung(u)} spiegel={Math.sin(f.winkel) < -0.2} miene={u.handWeg < 0.5 ? 'erschrocken' : 'froh'} /></g>
      </g>
      {figurHinten && kasten}
      <Schuh x={px(SCHUHPLATZ.x)} y={mitte + 22} b={px(SCHUHPLATZ.b)} h={px(SCHUHPLATZ.h)} drin={u.imSchuh} />
      <Klappe x={aussen} y={mitte + 20} auf={u.gang?.art === 'klappe' || f.x > HAUSWAND ? 1 : (klappe.auf + klappe.fortschritt) / RIEGEL.klappe.length} />
      {u.handWeg < 1 && <AlienArm x={px(hand)} y={py(1.4, 1) - u.handWeg * 900} s={1.15} laenge={2000} className="skj-lauert" />}
      {u.welle !== null && <Schall x={px(u.welle)} y={mitte + 30} h={230} />}
      {z && !u.ausgang && <Zeiger x={z.x} y={z.y} className="skj-huepft" />}
    </svg>
  );
}

// ---------------------------------------------------------------- Alien

const ALIEN_B = ALIENBREITE * 100, ALIEN_H = 560, BODEN = 470;
const ay = (y: number): number => BODEN - y * 100;
/** Quer rückt die Bühne nach links, damit sie nicht unter den Knöpfen liegt (Bildpunkte). */
const KNOEPFE = 215;
/** Maßstab und linker, oberer Rand der Bühne auf einer Fläche dieser Größe. */
function lageAuf({ b, h }: { b: number; h: number }): { s: number; x: number; y: number } {
  const s = Math.min(b / ALIEN_B, h / ALIEN_H), frei = b - ALIEN_B * s;
  return { s, x: Math.min(frei / 2, Math.max(0, frei - KNOEPFE)), y: (h - ALIEN_H * s) / 2 };
}
/** Wer im Licht um die Hand steht, ist zu sehen, wenn die Lampe ausfällt. */
const LICHT = 165;

function Mensch({ f }: { f: Figur }): ReactNode {
  const x = f.x * 100, y = ay(f.y), rennt = f.lage === 'kommt' || (f.lage === 'flieht' && f.teil > 0.2);
  if (f.lage === 'weg' || f.lage === 'versteckt') return null;
  // Im Flug überschlägt er sich einmal, und danach liegt er auf dem Rücken.
  if (f.lage === 'fliegt' || f.lage === 'liegt') {
    const dreh = f.lage === 'liegt' ? -84 : f.teil * -444;
    return <>
      <g transform={`translate(${x} ${y - 60 + (f.lage === 'liegt' ? 46 : 0)}) rotate(${dreh}) translate(0 62)`}><MenschG id={f.id} s={0.95} haltung="jubelt" miene="erschrocken" /></g>
      {f.lage === 'liegt' && <Sterne x={x - 52} y={y - 74} className="skj-pulst" />}
    </>;
  }
  return <MenschG id={f.id} x={x} y={y - (rennt ? Math.abs(Math.sin(f.teil * 22)) * 14 : 0)} s={0.95} spiegel={f.sinn < 0}
    haltung={rennt ? 'zieht' : f.lage === 'laeuft' || f.lage === 'karton' ? 'steht' : 'jubelt'} miene={f.lage === 'karton' ? 'ruhig' : 'erschrocken'} />;
}
/** Wohin der Pfeil zeigt: immer nur auf das eine, das gerade dran ist. */
function zeigerZu(u: AlienUebung): Punkt | null {
  if (u.anlauf > 0 || u.ausgang) return null;
  const jemand = u.figuren.find((f) => f.lage === 'laeuft' || f.lage === 'liegt');
  switch (u.satz) {
    case 'horchen': return null;
    case 'greifen': return jemand ? { x: jemand.x, y: 1.4 } : null;
    case 'karton': return { x: KARTONKISTE.x, y: KARTONKISTE.h + 0.5 };
    case 'heben': return { x: u.hocker.x, y: HOCKERPLATZ.h + 0.26 };
    case 'abstellen': return { x: HOCKERPLATZ.von, y: 0.06 };
    case 'schlagen': return u.ueberDemHocker || u.faust ? null : { x: u.hocker.x, y: HOCKERPLATZ.h + 0.26 };
    case 'benommen': return jemand ? { x: jemand.x, y: 0.95 } : null;
    case 'panne': return u.davor ? null : { x: LICHTSCHALTER.x, y: LICHTSCHALTER.y + 0.5 };
  }
}

export function AlienBuehne({ u }: { u: AlienUebung }): ReactNode {
  const flaeche = useRef<HTMLDivElement>(null), mass = useMass(flaeche) ?? { b: ALIEN_B, h: ALIEN_H }, art = useSteuerung('alien');
  // Dieselbe Eingabe wie im Spiel, nur rechnet hier die flache Bühne den Bildpunkt um: Was hier klappt, klappt auch dort.
  useEffect(() => {
    const el = flaeche.current!;
    const ort = (z: Fingerstelle): Punkt => {
      const r = el.getBoundingClientRect(), { s, x, y } = lageAuf(r.width && r.height ? { b: r.width, h: r.height } : { b: ALIEN_B, h: ALIEN_H });
      return { x: (z.x - r.left - x) / s / 100, y: (BODEN - (z.y - r.top - y) / s) / 100 };
    };
    const eingabe = (art === 'stick' ? alienStick : alienEingabe)(el, {
      zeiger: (z) => { if (z) u.fuehre(ort(z)); },
      greife: (z) => u.greife(ort(z)),
      schlage: () => u.schlage(),
      aufMensch: (z) => u.aufMensch(ort(z)),
      // Hier ist ohnehin alles zu sehen.
      uebersicht: () => {},
    });
    u.stick = () => { const { rechts, vor } = eingabe.richtung(); return { x: rechts, y: vor }; };
    return () => eingabe.entsorgen();
  }, [u, art]);

  const { s, x: links, y: oben } = lageAuf(mass), wackelt = u.bebt > 0 ? Math.sin(u.bebt * 70) * 8 : 0;
  const { hocker } = u, hx = u.hand.x * 100, hy = ay(u.hand.y + 0.9 * u.schlaegt), zeiger = zeigerZu(u);
  const drin = u.figuren.filter((f) => f.lage === 'karton');
  return (
    <div ref={flaeche} className="skj-buehne" data-steuerung={art} role="img" aria-label={t('schuhkarton.jagd.uebung.buehne')}>
      <svg className="sk-figur" viewBox={`${-links / s} ${-oben / s} ${mass.b / s} ${mass.h / s}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <g transform={`translate(${wackelt} ${Math.abs(wackelt) / 2})`}>
          <rect x={-2000} y={-2400} width={6000} height={3000} fill={HAUSFARBE.tapete} />
          {Array.from({ length: 60 }, (_, i) => <rect key={i} x={-1800 + i * 80} y={-2400} width="26" height={3000} fill={HAUSFARBE.streifen} />)}
          <rect x={-2000} y={BODEN - 44} width={6000} height={90} fill={HAUSFARBE.dielen} {...TINTE} /><rect x={-2000} y={BODEN + 46} width={6000} height={1600} fill={HAUSFARBE.kante} {...TINTE} />
          <Lichtschalter x={LICHTSCHALTER.x * 100} y={ay(LICHTSCHALTER.y)} an={!u.dunkel} />
          {/* Der Kreis der Hand: Mit freier Hand zeigt er immer, wen sie packen würde. */}
          {!u.voll && !u.ausgang && <Fangkreis x={hx} y={BODEN} r={KREISPLATZ.r * 100} className={u.anlauf > 0 ? 'skj-pulst' : undefined} />}
          {hocker.lage === 'kaputt'
            ? <><Risse x={hocker.x * 100} y={BODEN} /><Truemmer x={hocker.x * 100} y={BODEN - 6} /></>
            : (
              <Tisch x={hocker.x * 100} y={ay(hocker.y)} b={HOCKERPLATZ.b * 100} h={HOCKERPLATZ.h * 100} schatten={hocker.lage !== 'gehoben'}>
                {u.figuren.some((f) => f.lage === 'versteckt') && <g className="skj-zwinkert" fill={FARBE.creme}><circle cx="-14" cy="-60" r="11" /><circle cx="18" cy="-60" r="11" /><g fill={FARBE.tinte}><circle cx="-12" cy="-59" r="5" /><circle cx="20" cy="-59" r="5" /></g></g>}
              </Tisch>
            )}
          {u.echo && <Echo x={u.echo.x * 100} y={BODEN} farbe={MENSCHFARBE[u.echo.id]} className="skj-pulst" />}
          {u.figuren.map((f) => f.lage !== 'karton' && !(u.verborgen && f.id === 0) && <Mensch key={f.id} f={f} />)}
          <Karton x={KARTONKISTE.x * 100} y={BODEN + 8} b={KARTONKISTE.b * 100} h={KARTONKISTE.h * 100}>{drin.map((f, i) => <MenschG key={f.id} id={f.id} x={(i - (drin.length - 1) / 2) * 76} y={-20} s={0.9} miene="ruhig" />)}</Karton>
          {u.dunkel && <path className="skj-dunkelt" fillRule="evenodd" fill="#1d1a24" fillOpacity="0.8" d={`M-2000 -2400H4000V1800H-2000ZM${hx - LICHT} ${hy - 20}a${LICHT} ${LICHT} 0 1 0 ${2 * LICHT} 0a${LICHT} ${LICHT} 0 1 0 ${-2 * LICHT} 0Z`} />}
          {u.schall !== null && [1, -1].map((sinn) => <Schall key={sinn} x={(u.schallAb + sinn * u.schall!) * 100} y={BODEN + 6} links={sinn < 0} />)}
          {u.dunkel && <circle className="skj-pulst" cx={LICHTSCHALTER.x * 100} cy={ay(LICHTSCHALTER.y)} r="52" fill="none" stroke={FARBE.terrakotta} strokeWidth="8" />}
          {zeiger && <Zeiger x={zeiger.x * 100} y={ay(zeiger.y)} className="skj-huepft" />}
        </g>
        <AlienArm x={hx} y={hy} s={1.15} laenge={2400} faust={u.faust} />
        {u.anlauf > 0 && <Fortschritt x={hx} y={hy} r={62} stand={u.anlauf} />}
      </svg>
    </div>
  );
}
