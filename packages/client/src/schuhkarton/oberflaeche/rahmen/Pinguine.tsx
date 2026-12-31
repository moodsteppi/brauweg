/**
 * Die gezeichneten Pinguine. Leib, Flossen, Füße, Gesicht und Mienen sind bei allen dieselben; was einer anhat, steht als Tracht in der Tabelle,
 * in denselben Farben wie im Spiel (modelle/mensch/figuren.ts). Ein weiterer Pinguin ist ein Eintrag mehr.
 *
 * Maße wie in Figuren.tsx: Füße bei (0, 0), der Kopf ist eine Ellipse um (0, -99) mit 28 und 25 Halbmesser.
 */
import type { ReactNode } from 'react';

import type { SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, SKINFARBE } from '../../farben';
import { HAENDE, STRICH, type Haltung, type Miene } from './zeichnung';

export type PinguinId = Extract<SkinId, 5 | 8 | 9 | 10 | 11 | 12>;

interface Tracht {
  leib: string;
  flosse: string;
  fuss: string;
  /** Die Haube um das helle Gesicht; ohne sie ist der ganze Kopf hell. Mit `keil` läuft sie über der Stirn bis zum Schnabel spitz zu. */
  haube?: string;
  keil?: true;
  bauch?: string;
  wange?: string;
  /** Sein linkes Auge liegt auf dunklem Fell und braucht einen hellen Rand. */
  augenrand?: true;
  /** Hinter allem, zum Beispiel ein Umhang. */
  hinten?: ReactNode;
  /** Auf dem Leib, innerhalb seines Umrisses. */
  kleid?: ReactNode;
  /** Auf der Flosse, die hier von (0, 0) nach rechts liegt und `l` lang ist. */
  aufFlosse?: (l: number) => ReactNode;
  /** Vor dem Leib und den Flossen, aber hinter dem Kopf. */
  schultern?: ReactNode;
  hinterKopf?: ReactNode;
  /** Auf dem Kopf, unter Augen und Schnabel. */
  aufKopf?: ReactNode;
  /** Statt eines Schnabels. */
  schnauze?: (miene: Miene) => ReactNode;
  /** Vor dem Gesicht und um den Hals. */
  vorn?: ReactNode;
  /** Maßstab und Fußpunkt im kleinen Gesichtsbild, wenn oben etwas weit hinausragt. */
  gesicht?: readonly [mass: number, y: number];
  /** So viel weiter hält er erhobene Flossen auseinander, damit sie am Helm vorbeikommen. */
  armweite?: number;
}

const DUENN = { ...STRICH, strokeWidth: 2.6 } as const;
const FRACK = '#4e5a78', NACHT = '#30376b', GRAU = '#9aa2b0', ROT = '#d8232f', DUNKEL = '#3c4157', LEDER = '#94502a', NAHT = '#6b3517', FLECK = '#4f4954', RITTER = '#2f3142', SILBER = '#cfdaed', PANZER = '#9caecb', BLAU = '#2a55d8', GOLD = '#f5bb35';
const HERZ = 'M0 -109C-5 -119 -21 -117 -22 -100C-22 -86 -11 -77 0 -77C11 -77 22 -86 22 -100C21 -117 5 -119 0 -109Z';
const KEIL = 'M0 -97C-3 -118 -22 -117 -22 -99C-22 -86 -11 -77 0 -77C11 -77 22 -86 22 -99C22 -117 3 -118 0 -97Z';
const BAUCH = 'M-11 -76C-20 -62 -24 -46 -20 -28C-15 -11 15 -11 20 -28C24 -46 20 -62 11 -76Z';
const LEIB = 'M-17 -76C-29 -64 -33 -46 -29 -27C-24 -5 24 -5 29 -27C33 -46 29 -64 17 -76Z';

const BAND = 'M-25.6 -105Q-21 -112.5 -13 -117M25.6 -105Q21 -112.5 13 -117';
/** Hochgeschobene Brille mit ihrem Band. */
const Brille = ({ rahmen, glas, band, kariert }: { rahmen: string; glas: string; band: string; kariert?: string }): ReactNode => (
  <>
    <path d={BAND} fill="none" stroke={FARBE.tinte} strokeWidth="8" /><path d={BAND} fill="none" stroke={band} strokeWidth="4" />
    {kariert && <path d={BAND} fill="none" stroke={kariert} strokeWidth="4" strokeDasharray="3 3" />}
    <path d="M-4 -119H4" fill="none" {...STRICH} strokeWidth="5" />
    {[-11, 11].map((x) => <g key={x}><ellipse cx={x} cy="-118" rx="9.5" ry="8.5" fill={rahmen} {...STRICH} /><ellipse cx={x} cy="-118" rx="5.4" ry="4.8" fill={glas} /><path d={`M${x - 2.6} -119.4l1.8 -1.6`} stroke={FARBE.creme} strokeWidth="1.8" strokeLinecap="round" /></g>)}
  </>
);

const TRACHTEN: Record<PinguinId, Tracht> = {
  // Im Frack, mit Fliege und Ohrenschützern
  5: {
    leib: FRACK, flosse: FRACK, fuss: FARBE.schnabel, haube: FRACK, bauch: FARBE.creme, wange: SKINFARBE[5],
    kleid: <path d="M0 -54V-37" fill="none" stroke={FRACK} strokeWidth="5" strokeDasharray="0.1 14" strokeLinecap="round" />,
    hinterKopf: <path d="M-5 -122C-10 -130 -5 -138 1 -142C0 -136 4 -134 9 -136C7 -131 7 -126 6 -122Z" fill={FRACK} {...STRICH} />,
    aufKopf: (
      <>
        <path d="M-29 -103C-30 -134 30 -134 29 -103" fill="none" stroke={FARBE.tinte} strokeWidth="11" />
        <path d="M-29 -103C-30 -134 30 -134 29 -103" fill="none" stroke={SKINFARBE[5]} strokeWidth="5" />
        <ellipse cx="-29" cy="-98" rx="7" ry="11" fill={SKINFARBE[5]} {...STRICH} />
        <ellipse cx="29" cy="-98" rx="7" ry="11" fill={SKINFARBE[5]} {...STRICH} />
      </>
    ),
    vorn: <path d="M0 -70L-13 -77V-63ZM0 -70L13 -77V-63Z" fill={SKINFARBE[5]} {...DUENN} />,
  },
  // Astronaut: Glashelm, Halsring mit Lampe, Schalttafel
  8: {
    gesicht: [0.6, 84], armweite: 9, leib: '#f7f6f1', flosse: '#f7f6f1', fuss: GRAU, haube: NACHT,
    aufFlosse: (l) => <path d={`M${l * 0.3} -7.5V7M${l * 0.42} -8V7.5`} stroke="#ff7a1f" strokeWidth="3.6" />,
    kleid: (
      <>
        <path d="M-17 -76C-29 -64 -33 -46 -29 -27C-27 -18 -21 -13 -13 -11C-20 -28 -20 -56 -11 -76ZM17 -76C29 -64 33 -46 29 -27C27 -18 21 -13 13 -11C20 -28 20 -56 11 -76Z" fill={GRAU} />
        <rect x="-13" y="-55" width="26" height="22" rx="3" fill="#c3c8d1" />
        <circle cx="-7.5" cy="-48.5" r="3" fill="#e23b3b" /><circle cx="0" cy="-48.5" r="3" fill="#ffc928" /><circle cx="7.5" cy="-48.5" r="3" fill="#3a7ee0" />
        <path d="M-7 -41.5H7M-7 -37H7" stroke="#5b6070" strokeWidth="2.6" strokeLinecap="round" />
      </>
    ),
    hinterKopf: <><path d="M27 -80L36 -106" {...STRICH} strokeWidth="4" /><circle cx="37" cy="-109" r="5" fill="#ff7a1f" {...STRICH} /></>,
    vorn: (
      <>
        <circle cx="0" cy="-101" r="35" fill="#bfe6f2" fillOpacity="0.12" stroke="#4d8aa6" strokeWidth="2.6" />
        <path d="M-27 -108Q-24 -121 -13 -127" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" /><path d="M-28 -99V-98.9" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M-32 -83Q0 -73 32 -83Q36 -76 32 -68Q0 -57 -32 -68Q-36 -76 -32 -83Z" fill="#f7f6f1" {...STRICH} />
        <path d="M-31.5 -80Q0 -70 31.5 -80M-30.5 -69.5Q0 -59.5 30.5 -69.5" fill="none" stroke="#ff7a1f" strokeWidth="3.4" />
        <path d="M-37 -83H-28V-71H-37Z" fill={GRAU} {...DUENN} /><path d="M-34.5 -79.5V-74.5" stroke="#ffe08a" strokeWidth="3.4" strokeLinecap="round" />
      </>
    ),
  },
  // Rennfahrer: rot mit weißen Streifen, Stern auf der Brust, Brille auf der Stirn, karierte Flossenspitzen
  9: {
    leib: ROT, flosse: ROT, fuss: '#3a3641', haube: ROT,
    aufFlosse: (l) => (
      <>
        <path d={`M${l * 0.2} -7V6.4M${l * 0.36} -8V7.4`} stroke={FARBE.creme} strokeWidth="2.4" />
        <path d={`M${l * 0.62} -8.4C${l * 0.8} -8 ${l * 0.94} -4 ${l} 0C${l * 0.94} 4 ${l * 0.8} 8 ${l * 0.62} 8.2Z`} fill={FARBE.creme} />
        <path d={`M${l * 0.62} -8.2h${l * 0.12}v5.4h${l * 0.12}v5.6h${-l * 0.12}v5h${-l * 0.12}v-5h${l * 0.12}v-5.6h${-l * 0.12}ZM${l * 0.86} -5.4l4 2.6h${-l * 0.1}Z`} fill={FARBE.tinte} />
      </>
    ),
    kleid: (
      <>
        <path d="M-14.5 -77C-25 -62 -28 -42 -23 -17M14.5 -77C25 -62 28 -42 23 -17" fill="none" stroke={FARBE.creme} strokeWidth="3.4" />
        <path d="M0 -40C13 -40 19 -34 18 -25C15 -9 -15 -9 -18 -25C-19 -34 -13 -40 0 -40Z" fill={FARBE.creme} />
        <circle cx="0" cy="-54" r="9.5" fill={FARBE.creme} />
        <path d="M0 -61.5L2.2 -56.8L7.2 -56.2L3.5 -52.8L4.5 -47.8L0 -50.3L-4.5 -47.8L-3.5 -52.8L-7.2 -56.2L-2.2 -56.8Z" fill="#f7b51c" />
      </>
    ),
    aufKopf: (
      <>
        <path d="M-4 -122.5H4V-112Q1.5 -111 0 -108Q-1.5 -111 -4 -112Z" fill={FARBE.creme} />
        <Brille rahmen="#b3121f" glas="#58b7ee" band={FARBE.creme} kariert={FARBE.tinte} />
      </>
    ),
  },
  // Pilot: Lederkappe mit Ohrenklappen, Fliegerbrille, weißer Schal
  10: {
    leib: DUNKEL, flosse: DUNKEL, fuss: FARBE.schnabel, haube: DUNKEL, keil: true, bauch: FARBE.creme,
    aufKopf: (
      <>
        <path d="M-30 -103C-32 -124 -17 -134 0 -134C17 -134 32 -124 30 -103C21 -112 -21 -112 -30 -103Z" fill={LEDER} {...STRICH} />
        <path d="M0 -132.5V-127" stroke={NAHT} strokeWidth="2.6" />
        <Brille rahmen="#d0a24a" glas="#a5bccf" band={NAHT} />
        {[-1, 1].map((s) => <g key={s} transform={`scale(${s} 1)`}><path d="M26 -108C36 -105 39 -92 35 -82C32 -77 26 -79 25.5 -86Z" fill={LEDER} {...STRICH} /><circle cx="31" cy="-85" r="2" fill={GOLD} /></g>)}
      </>
    ),
    schultern: <path d="M1 -65L-10 -48L0 -44L6 -62ZM5 -63L9 -45L19 -48L10 -65Z" fill="#fffdf6" {...DUENN} />,
    vorn: (
      <>
        <path d="M-20 -79Q0 -69 20 -79Q23 -72 19 -68Q0 -58 -19 -68Q-23 -72 -20 -79Z" fill="#fffdf6" {...STRICH} />
        <circle cx="4" cy="-66" r="5.5" fill="#fffdf6" {...DUENN} />
      </>
    ),
  },
  // Kuh: Flecken, Hörner, Ohren, Schnauze und Glocke
  11: {
    leib: '#fdfaf3', flosse: '#fdfaf3', fuss: '#8a808b', bauch: '#fbdde0', wange: '#f7a6bc', augenrand: true,
    aufFlosse: (l) => <path d={`M${l * 0.42} -8.2C${l * 0.34} 0 ${l * 0.5} 6 ${l * 0.66} 3C${l * 0.86} 0 ${l * 0.8} -7 ${l * 0.76} -7.4Z`} fill={FLECK} />,
    kleid: <path d="M-24 -66C-16 -66 -18 -52 -26 -50C-31 -50 -31 -58 -24 -66ZM30 -38C20 -40 17 -28 21 -20C24 -14 30 -24 30 -38ZM-27 -22C-22 -26 -16 -20 -17 -13Q-24 -15 -27 -22Z" fill={FLECK} />,
    hinterKopf: (
      <>
        {[-1, 1].map((s) => (
          <g key={s} transform={`scale(${s} 1)`}>
            <path d="M9 -119C14 -126 17 -130 15.5 -140C24 -137 28 -126 22 -113Z" fill="#f0bf52" {...STRICH} />
            <path d="M24 -109C32 -119 43 -117 44 -109C44 -99 33 -94 25 -99Z" fill="#fdfaf3" {...STRICH} />
            <path d="M28 -106C33 -111 38 -111 39 -107C39 -102 33 -100 28 -102Z" fill="#f3a3b3" />
          </g>
        ))}
      </>
    ),
    aufKopf: <path d="M13 -113C23 -117 26.5 -108 26.8 -99C26 -88 17 -86 10 -91C3 -97 3 -109 13 -113ZM-24 -111C-21 -120 -10 -123.6 -3 -123.6C-3 -115 -14 -106 -24 -111Z" fill={FLECK} />,
    schnauze: (miene) => (
      <>
        {miene !== 'ruhig' && <path d={miene === 'froh' ? 'M-7 -83Q0 -72 7 -83Z' : 'M-7 -83Q0 -67 7 -83Z'} fill="#a8566b" {...DUENN} />}
        <ellipse cx="0" cy="-88" rx="12" ry="7.5" fill="#f3a3b3" {...DUENN} />
        <path d="M-4.5 -88.6V-87.6M4.5 -88.6V-87.6" stroke="#a8566b" strokeWidth="3.6" strokeLinecap="round" />
      </>
    ),
    schultern: <><path d="M0 -55V-54.9" {...STRICH} strokeWidth="6" /><path d="M-6 -61C-6 -72 6 -72 6 -61L9 -56H-9Z" fill={GOLD} {...DUENN} /></>,
    vorn: <><path d="M-18 -76Q0 -66 18 -76" fill="none" stroke={FARBE.tinte} strokeWidth="9" strokeLinecap="round" /><path d="M-18 -76Q0 -66 18 -76" fill="none" stroke="#b5452f" strokeWidth="4" strokeLinecap="round" /></>,
  },
  // Ritter: Rüstung mit Wappen, Helm mit offenem Visier, Federbusch und Umhang, alles Blau
  12: {
    gesicht: [0.53, 81], leib: RITTER, flosse: RITTER, fuss: FARBE.schnabel, haube: RITTER, keil: true,
    hinten: <path d="M-19 -76C-34 -60 -42 -38 -43 -14Q-33 -19 -24 -12Q-12 -18 0 -12Q12 -18 24 -12Q33 -19 43 -14C42 -38 34 -60 19 -76Z" fill={BLAU} {...STRICH} />,
    aufFlosse: (l) => <><path d={`M${l * 0.52} -8.4V7.8`} stroke={SILBER} strokeWidth={l * 0.24} /><path d={`M${l * 0.68} -8.2V7.6`} stroke={GOLD} strokeWidth="2.6" /></>,
    kleid: (
      <>
        <path d="M-17 -77C-27 -66 -32 -50 -31 -40Q0 -30 31 -40C32 -50 27 -66 17 -77Z" fill={PANZER} />
        <path d="M-33 -42L-34 -28L-20 -23.5L-17 -36.5ZM33 -42L34 -28L20 -23.5L17 -36.5ZM-15 -36.5L-17 -22.5Q0 -18 17 -22.5L15 -36.5Q0 -33 -15 -36.5Z" fill={SILBER} {...DUENN} />
        <path d="M-10.5 -67Q0 -70 10.5 -67V-56Q9 -47 0 -42Q-9 -47 -10.5 -56Z" fill={BLAU} stroke={GOLD} strokeWidth="3" strokeLinejoin="round" />
        <path d="M0 -64C4 -59.5 7 -58 5.6 -54.4C4.2 -52 1.8 -52.6 1 -53.8L2.8 -48.6H-2.8L-1 -53.8C-1.8 -52.6 -4.2 -52 -5.6 -54.4C-7 -58 -4 -59.5 0 -64Z" fill={GOLD} />
      </>
    ),
    schultern: <>{[-1, 1].map((s) => <g key={s}><circle cx={s * 24} cy="-69" r="9" fill={SILBER} {...STRICH} /><circle cx={s * 18} cy="-68" r="3.4" fill={GOLD} {...DUENN} strokeWidth="2" /></g>)}</>,
    hinterKopf: <path d="M-5 -126C-8 -146 2 -156 15 -155C30 -154 40 -143 41 -126C35 -135 27 -138 19 -135C10 -132 6 -130 5 -124Z" fill={BLAU} {...STRICH} />,
    aufKopf: (
      <>
        <path d="M-32 -100C-32 -122 -17 -131 0 -131C17 -131 32 -122 32 -100C32 -88 27 -80 20 -76L16 -81C22 -85 25.5 -92 25.5 -99C25.5 -112 14 -117 0 -117C-14 -117 -25.5 -112 -25.5 -99C-25.5 -92 -22 -85 -16 -81L-20 -76C-27 -80 -32 -88 -32 -100Z" fill={SILBER} {...STRICH} />
        <circle cx="-31" cy="-98" r="5" fill={SILBER} {...DUENN} /><circle cx="31" cy="-98" r="5" fill={SILBER} {...DUENN} />
        <path d="M-29 -107L-32 -122Q-16 -131 0 -132Q16 -131 32 -122L29 -107Q14 -114 0 -108Q-14 -114 -29 -107Z" fill={SILBER} {...STRICH} />
        <path d="M-23 -121.5L-21.5 -115.5M-15 -124.5L-14 -117.5M-6.5 -126L-6 -117.5M23 -121.5L21.5 -115.5M15 -124.5L14 -117.5M6.5 -126L6 -117.5" stroke={FARBE.tinte} strokeWidth="3.4" strokeLinecap="round" />
      </>
    ),
  },
};

export const istPinguin = (id: SkinId): id is PinguinId => id in TRACHTEN;

/** Flosse statt Arm und Hand. */
const Flosse = ({ von, bis, tracht }: { von: [number, number]; bis: [number, number]; tracht: Tracht }): ReactNode => {
  const dx = bis[0] - von[0], dy = bis[1] - von[1], l = Math.hypot(dx, dy) + 5, grad = (Math.atan2(dy, dx) * 180) / Math.PI, d = `M0 -5C${l * 0.4} -10 ${l * 0.85} -8 ${l} 0C${l * 0.85} 8 ${l * 0.4} 9 0 5Z`;
  // Die rechte liegt gespiegelt, damit ihr Muster auf derselben Seite sitzt wie links.
  return <g transform={`translate(${von[0]} ${von[1]}) rotate(${grad})${dx < 0 ? ' scale(1 -1)' : ''}`}><path d={d} fill={tracht.flosse} {...STRICH} />{tracht.aufFlosse && <>{tracht.aufFlosse(l)}<path d={d} fill="none" {...STRICH} /></>}</g>;
};
const watschelfuss = (x: number): string => `M${x - 7} -8Q${x} -13 ${x + 7} -8L${x + 13} -1Q${x + 9} 3 ${x + 5} 0Q${x} 4 ${x - 5} 0Q${x - 9} 3 ${x - 13} -1Z`;

/** Nur der Kopf, samt allem, was darauf und darum sitzt. */
function Pinguinkopf({ id, miene = 'froh' }: { id: PinguinId; miene?: Miene }): ReactNode {
  const t = TRACHTEN[id], wange = t.wange ?? '#f291b2';
  return (
    <>
      {t.hinterKopf}
      <ellipse cx="0" cy="-99" rx="28" ry="25" fill={t.haube ?? t.leib} {...STRICH} />
      {t.haube && <path d={t.keil ? KEIL : HERZ} fill={FARBE.creme} />}
      {t.aufKopf}
      {!t.haube && <ellipse cx="0" cy="-99" rx="28" ry="25" fill="none" {...STRICH} />}
      <ellipse cx="-10" cy="-99" rx="3" ry={miene === 'erschrocken' ? 4.6 : 3.8} fill={FARBE.tinte} />
      <ellipse cx="10" cy="-99" rx="3" ry={miene === 'erschrocken' ? 4.6 : 3.8} fill={FARBE.tinte} {...(t.augenrand && { stroke: FARBE.creme, strokeWidth: 2.2, paintOrder: 'stroke' })} />
      <ellipse cx="-15" cy="-90" rx="4" ry="2.6" fill={wange} />
      <ellipse cx="15" cy="-90" rx="4" ry="2.6" fill={wange} />
      {t.schnauze ? t.schnauze(miene) : (
        <>
          {miene !== 'ruhig' && <path d={miene === 'froh' ? 'M-6 -90Q0 -78 6 -90Z' : 'M-6 -90Q0 -72 6 -90Z'} fill="#c2571a" {...DUENN} />}
          <path d="M-9 -90Q0 -100 9 -90Q0 -84 -9 -90Z" fill={FARBE.schnabel} {...DUENN} />
        </>
      )}
      {t.vorn}
    </>
  );
}

/** Der Kopf im Feld von 48 × 48, für die kleinen Bilder. Die geben ihren Strich an alles weiter, was keinen eigenen hat; hier soll er nicht hin. */
export function Pinguingesicht({ id }: { id: PinguinId }): ReactNode {
  const [mass, y] = TRACHTEN[id].gesicht ?? [0.62, 87];
  return <g transform={`translate(24 ${y}) scale(${mass})`} stroke="none"><Pinguinkopf id={id} /></g>;
}

/** Maße, Hände und Mienen wie bei den anderen Figuren. */
export function Pinguin({ id, haltung, miene }: { id: PinguinId; haltung: Haltung; miene: Miene }): ReactNode {
  const t = TRACHTEN[id], [lx, ly, rx, ry] = HAENDE[haltung], weit = haltung === 'steht' ? 9 : haltung === 'zieht' ? 0 : t.armweite ?? 0;
  const flossen = <><Flosse tracht={t} von={[-19, -66]} bis={[lx - weit, ly]} /><Flosse tracht={t} von={[19, -66]} bis={[rx + weit, ry]} /></>;
  return (
    <>
      {t.hinten}
      <path d={watschelfuss(-13)} fill={t.fuss} {...STRICH} />
      <path d={watschelfuss(13)} fill={t.fuss} {...STRICH} />
      {haltung === 'steht' && flossen}
      <path d={LEIB} fill={t.leib} {...STRICH} />
      {t.bauch && <path d={BAUCH} fill={t.bauch} />}
      {t.kleid}
      {t.kleid && <path d={LEIB} fill="none" {...STRICH} />}
      {haltung !== 'steht' && flossen}
      {t.schultern}
      <Pinguinkopf id={id} miene={miene} />
    </>
  );
}
