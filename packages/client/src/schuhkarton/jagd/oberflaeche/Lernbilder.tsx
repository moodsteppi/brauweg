/** Die Bildfolgen der Anleitung: drei je Rolle, je vier Bilder. Titel und Satz stehen darunter, im Bild nur EASY und HARD, wie im Spiel. */
import type { CSSProperties, ReactNode } from 'react';

import { FARBE, SKINFARBE } from '../../farben';
import { AlienArm, AlienG, MenschG } from '../../oberflaeche/rahmen/Figuren';
import { AUSGANGFARBEN } from '../modelle/formen';
import { WerkzeugG } from './Bilder';
import { Echo, Fangkreis, Fluchtschild, Kaestchen, Karton, Knopfturm, Risse, Schachtelstapel, Schuh, TINTE, Wuerfel } from './Kulisse';
import { Bildfolge, Bogen, Puppe, Spur, Zacken, Zettel } from './Papier';

const BLAU = AUSGANGFARBEN[0], ALARM = '#e2402f';

/* ------------------------------------------------ Mensch: raus aus dem Schuhkarton */
const Sprossen = (): ReactNode => (
  <Puppe>{([[FARBE.tinte, 11], [FARBE.senf, 5]] as const).map(([farbe, dick]) => <path key={farbe} d="M258 214L262 66M290 214L286 66M259 194H289M260 172H289M260 150H288M261 128H288M261 106H287M262 84H287" fill="none" stroke={farbe} strokeWidth={dick} strokeLinecap="round" />)}</Puppe>
);
const ImKarton = ({ children, zettel = true }: { children: ReactNode; zettel?: boolean }): ReactNode => (
  <>
    <rect width="320" height="240" fill="#8a76a6" /><Bogen d="M-10 -10H190L150 90H-10Z" farbe="#9c89b6" hoch={0} /><Bogen d="M34 18L92 14L90 90H32Z" farbe="#f7dc93" />
    <Bogen d="M-10 82L64 78L150 82L238 77L332 81V260H-10Z" farbe="#e2bb84" /><path d="M0 91Q8 85 16 91T32 91T48 91T64 91T80 91T96 91T112 91T128 91T144 91T160 91T176 91T192 91T208 91T224 91T240 91T256 91T272 91T288 91T304 91T320 91" fill="none" stroke="#b98b54" strokeWidth="3" />
    <path d="M66 150V120Q70 112 82 114L108 116Q114 132 132 136L158 142Q174 146 174 158V164H66Z" transform="translate(34 -12) rotate(-4 120 140)" fill="#d5aa70" />
    <Bogen d="M-10 206L120 210L330 204V260H-10Z" farbe="#cf9f63" />
    <Sprossen /><Puppe><Wuerfel x={52} y={218} b={48} h={42} /></Puppe><Puppe><Knopfturm x={110} y={216} b={50} h={74} n={3} /></Puppe><Puppe><Schachtelstapel x={170} y={216} b={58} h={106} /></Puppe>
    {zettel && <><Zettel x={104} y={46} wort="HARD" farbe="#c23a1e" dreh={-5} /><Zettel x={268} y={42} wort="EASY" farbe="#2f7d2b" dreh={4} /></>}
    {children}
  </>
);
const Raus: readonly [ReactNode, ReactNode, ReactNode, ReactNode] = [
  <ImKarton key="1"><Puppe lebt><MenschG id={0} x={52} y={177} s={0.44} /></Puppe><Puppe><MenschG id={2} x={274} y={212} s={0.44} haltung="jubelt" miene="ruhig" /></Puppe></ImKarton>,
  <ImKarton key="2"><Spur d="M58 118Q78 92 106 132" /><Puppe lebt><g transform="rotate(10 84 130)"><MenschG id={0} x={82} y={136} s={0.44} haltung="jubelt" /></g></Puppe><Puppe><MenschG id={2} x={274} y={184} s={0.44} haltung="jubelt" miene="ruhig" /></Puppe></ImKarton>,
  <ImKarton key="3"><Puppe lebt><MenschG id={0} x={170} y={111} s={0.44} haltung="zieht" /></Puppe><Puppe><MenschG id={2} x={274} y={150} s={0.44} haltung="jubelt" miene="ruhig" /></Puppe></ImKarton>,
  <ImKarton key="4" zettel={false}><Zacken x={212} y={50} r={44} farbe="#f7dc93" /><Puppe lebt><MenschG id={0} x={212} y={84} s={0.46} haltung="jubelt" /></Puppe><Puppe><MenschG id={2} x={274} y={104} s={0.44} haltung="jubelt" /></Puppe></ImKarton>,
];

/* ------------------------------------------------ Mensch: Schlüssel und Werkzeug */
const Schluessel = ({ x, y, s = 1, da = true }: { x: number; y: number; s?: number; da?: boolean }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill="none">
    <path d="M0 6v32m0-3h11m-11-9h8" stroke={da ? FARBE.tinte : '#1d4650'} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" /><circle cy="-4" r="11" stroke={da ? FARBE.tinte : '#1d4650'} strokeWidth="14" />
    {da && <><path d="M0 6v32m0-3h11m-11-9h8" stroke={FARBE.senf} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" /><circle cy="-4" r="11" stroke={FARBE.senf} strokeWidth="7.5" /></>}
  </g>
);
/** Ein Werkzeug im Ring seiner Farbe, so wie es im Spiel daliegt; ohne `da` nur der leere Platz dafür. */
const Fund = ({ x, y, nr, s = 1, da = true }: { x: number; y: number; nr: 0 | 1 | 2; s?: number; da?: boolean }): ReactNode => (
  <g><circle cx={x} cy={y} r={25 * s} fill={da ? FARBE.creme : '#1d4650'} stroke={AUSGANGFARBEN[nr]} strokeWidth={6 * s} />{da && <WerkzeugG art={(['brechstange', 'saege', 'poempel'] as const)[nr]} x={x} y={y} s={0.74 * s} />}</g>
);
const AmTisch = ({ children, da = 2, dazu = 0 }: { children: ReactNode; /** So viele Schlüssel haben sie. */ da?: number; /** Und so viele Werkzeuge. */ dazu?: number }): ReactNode => (
  <>
    <rect width="320" height="240" fill="#2f6470" /><Bogen d="M150 240V120Q152 92 190 92H330V240Z" farbe="#28565f" hoch={0} />
    <Bogen d="M-10 206L160 202L330 207V260H-10Z" farbe="#1f4852" /><Bogen d="M132 128L162 128L160 220L136 220Z" farbe="#c98f55" /><Bogen d="M276 126L304 126L302 216L279 216Z" farbe="#a97442" />
    <Bogen d="M112 116L318 112V134L114 137Z" farbe="#dba66a" />
    {[0, 1, 2].map((i) => (i < da ? <Puppe key={i}><Schluessel x={38 + i * 27} y={34} s={0.55} /></Puppe> : <Schluessel key={i} x={38 + i * 27} y={34} s={0.55} da={false} />))}
    {([0, 1, 2] as const).map((nr) => (nr < dazu ? <Puppe key={nr}><Fund x={196 + nr * 42} y={42} nr={nr} s={0.66} /></Puppe> : <Fund key={nr} x={196 + nr * 42} y={42} nr={nr} s={0.66} da={false} />))}
    {children}
  </>
);
/** Das Alien rechts horcht: Die Welle läuft nach links durchs Zimmer, vorn schon über den Menschen hinweg. */
const Horchwelle = (): ReactNode => (
  <g className="skj-horchwelle" fill="none" strokeLinecap="round">{[236, 200, 164, 128, 92].map((r, i) => { const d = `M${272 - r * 0.7} ${150 - r * 0.72}A${r} ${r} 0 0 0 ${272 - r * 0.7} ${150 + r * 0.72}`; return <g key={r} style={{ '--welle': 4 - i } as CSSProperties}><path d={d} stroke="#173840" strokeWidth={17 - i * 1.5} /><path d={d} stroke={FARBE.senf} strokeWidth={10 - i} /></g>; })}</g>
);
/** Dasselbe Schild, das im Spiel vor der Welle warnt: stehen bleiben. */
const Halt = ({ x, y }: { x: number; y: number }): ReactNode => <Puppe lebt><circle cx={x} cy={y} r="25" fill="#e2402f" {...TINTE} strokeWidth="4.5" /><path transform={`translate(${x - 21} ${y - 21}) scale(0.84)`} d="M12 27V14a3 3 0 0 1 6 0v8-13a3 3 0 0 1 6 0v12-14a3 3 0 0 1 6 0v15-10a3 3 0 0 1 6 0v18c0 9-5 14-13 14-6 0-9-3-12-8l-6-9c-2-4 3-6 5-3Z" fill={FARBE.creme} {...TINTE} strokeWidth="3.4" strokeLinejoin="round" /></Puppe>;
const Sammeln: readonly [ReactNode, ReactNode, ReactNode, ReactNode] = [
  <AmTisch key="1"><Puppe><Fund x={62} y={196} nr={0} /></Puppe><Puppe lebt><Kaestchen x={246} y={118} s={0.6} /></Puppe><Puppe><MenschG id={1} x={194} y={120} s={0.42} haltung="zieht" miene="ruhig" /></Puppe></AmTisch>,
  <AmTisch key="2" da={3}><Puppe><Fund x={62} y={196} nr={0} /></Puppe><Zacken x={246} y={92} r={36} farbe="#f7dc93" n={12} /><Puppe><Kaestchen x={246} y={118} s={0.52} auf leer /></Puppe><Puppe lebt><Schluessel x={246} y={74} s={0.7} /></Puppe><Puppe><MenschG id={1} x={194} y={120} s={0.42} haltung="jubelt" /></Puppe></AmTisch>,
  <AmTisch key="3" da={3}><Horchwelle /><Puppe><Fund x={36} y={200} nr={0} s={0.85} /></Puppe><Puppe lebt><AlienG x={272} y={150} s={0.72} laune="suchend" blick={[-10, 4]} /></Puppe><Puppe><MenschG id={1} x={112} y={222} s={0.54} haltung="steht" miene="erschrocken" /></Puppe><Halt x={112} y={106} /></AmTisch>,
  <AmTisch key="4" da={3} dazu={1}><Zacken x={72} y={112} r={50} farbe="#f7dc93" n={12} /><Puppe><Kaestchen x={246} y={118} s={0.52} auf leer /></Puppe><Puppe lebt><MenschG id={1} x={72} y={222} s={0.5} haltung="jubelt" /><Fund x={72} y={112} nr={0} s={1.05} /></Puppe></AmTisch>,
];

/* ------------------------------------------------ Mensch: das Alien ablenken und durch den Garten fliehen */
/** Dasselbe Zeichen wie auf der Karte: Hier lässt sich etwas sabotieren. */
const Blitz = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}><circle r="20" fill={FARBE.tinte} stroke={FARBE.creme} strokeWidth="3" /><path d="M6 -16L-10.5 3.5H-1.5L-6 16L10.5 -4H1.5Z" fill="#ffd34d" stroke="#ffd34d" strokeWidth="2" strokeLinejoin="round" /></g>
);
/** Die Dominobahn vor dem Geschirr: Wer den ersten Stein umstößt, dem Alien fallen die Teller vom Bord. `um`: So viele Steine liegen schon schräg. */
const AmDomino = ({ children, um = 0 }: { children: ReactNode; um?: number }): ReactNode => (
  <>
    <rect width="320" height="240" fill="#c5b3da" /><Bogen d="M-10 200L160 196L330 201V250H-10Z" farbe="#a78dc2" />
    <Puppe><path d="M96 74H222V86H96ZM112 86V104M206 86V104" fill="#c98f55" {...TINTE} strokeWidth="4" /></Puppe>
    {[0, 1, 2, 3, 4].map((i) => <Puppe key={i}><g transform={`translate(${100 + i * 23} 218) rotate(${i < um ? 34 - i * 3 : 0})`}><rect x="-6" y={-46} width="12" height="46" rx="3" fill={FARBE.creme} {...TINTE} strokeWidth="3.5" /><path d="M-6 -23H6" {...TINTE} strokeWidth="3" /><circle cy="-34" r="2.6" fill={FARBE.tinte} /><circle cy="-12" r="2.6" fill={FARBE.tinte} /></g></Puppe>)}
    {children}
  </>
);
/** Ein Teller, hochkant auf (x, y); mit `dreh` fällt er gerade. */
const Teller = ({ x, y, dreh = 0 }: { x: number; y: number; dreh?: number }): ReactNode => (
  <Puppe><g transform={`translate(${x} ${y}) rotate(${dreh}) translate(0 -19)`}><circle r="18" fill={FARBE.creme} {...TINTE} strokeWidth="4" /><circle r="10" fill="none" stroke={BLAU} strokeWidth="3.5" /></g></Puppe>
);
const Scherben = ({ x, y }: { x: number; y: number }): ReactNode => (
  <Puppe><g fill={FARBE.creme} {...TINTE} strokeWidth="3"><path d={`M${x - 26} ${y}l10 -15 9 14ZM${x - 4} ${y + 3}l6 -20 13 17ZM${x + 18} ${y}l13 -11 3 13Z`} /></g></Puppe>
);
const AmAusgang = ({ children }: { children: ReactNode }): ReactNode => (
  <>
    <rect width="320" height="240" fill="#74456a" /><Bogen d="M-10 -10H70V250H-10Z" farbe="#6a3d61" hoch={0} />
    <path d="M176 200H276L230 250H60Z" fill="#f7dc93" opacity="0.75" />
    <Bogen d="M158 74L290 72L292 214H156Z" farbe={BLAU} /><path d="M172 86H277V214H172Z" fill="#f9e7b0" />
    <path d="M172 150Q200 132 226 148T277 146V214H172Z" fill="#8fc07c" />
    <Bogen d="M277 86L304 70V236L277 214Z" farbe="#c98f55" />
    <path d="M-10 214H330V250H-10Z" fill={FARBE.tinte} opacity="0.18" /><Puppe><Fluchtschild x={224} y={44} s={0.9} farbe={BLAU} /></Puppe>
    {children}
  </>
);
const ImGarten = ({ children }: { children: ReactNode }): ReactNode => (
  <>
    <rect width="320" height="240" fill="#f9e2ab" /><circle cx="214" cy="60" r="26" fill="#f3b562" /><Bogen d="M-10 134Q60 100 130 124T330 108V250H-10Z" farbe="#a9cf8f" /><Bogen d="M-10 176Q90 152 180 172T330 160V250H-10Z" farbe="#7fb573" />
    <Bogen d="M-10 -10H52L50 250H-10Z" farbe="#74456a" /><Bogen d="M-10 118H36V206H-10Z" farbe={BLAU} hoch={0} /><path d="M-10 128H27V206H-10Z" fill="#4a2a45" />
    <Bogen d="M-10 210L150 206L330 211V250H-10Z" farbe="#5c9a62" />
    {children}
  </>
);
const Tor = (): ReactNode => (
  <Puppe><g {...TINTE} strokeWidth="4"><path d="M232 214V120h13V214ZM291 214V120h13V214Z" fill={FARBE.blattgruen} /><path d="M226 122Q268 78 310 122L303 128Q268 94 233 128Z" fill={FARBE.blattgruen} /></g></Puppe>
);
const Hecke = (): ReactNode => <Bogen d="M112 216V150Q112 134 128 136Q136 122 152 130Q168 120 178 134Q196 134 194 152V216Z" farbe="#3f7d55" />;
/** Der Arm waagrecht von links; die Fingerspitzen liegen bei (x, y). */
const ArmQuer = ({ x, y, s = 0.8, dreh = -90 }: { x: number; y: number; s?: number; dreh?: number }): ReactNode => <g transform={`translate(${x} ${y}) rotate(${dreh})`}><AlienArm x={0} y={0} s={s} laenge={360} /></g>;
const Fliehen: readonly [ReactNode, ReactNode, ReactNode, ReactNode] = [
  <AmDomino key="1"><Teller x={126} y={74} /><Teller x={162} y={74} /><Teller x={198} y={74} /><Puppe><AlienG x={264} y={150} s={0.52} laune="froh" blick={[10, 2]} /></Puppe><Puppe><Blitz x={48} y={132} /></Puppe><Puppe lebt><MenschG id={3} x={56} y={224} s={0.56} haltung="zieht" miene="ruhig" /></Puppe></AmDomino>,
  <AmDomino key="2" um={5}><Teller x={122} y={74} dreh={14} /><Puppe lebt><Teller x={176} y={124} dreh={38} /></Puppe><Zacken x={250} y={204} r={40} farbe="#ffd34d" /><Puppe lebt><AlienG x={264} y={118} s={0.52} laune="suchend" blick={[-4, 12]} /></Puppe><Scherben x={250} y={220} /><Spur d="M14 214H44" /><Puppe lebt><g transform="translate(112 0) scale(-1 1) rotate(9 56 220)"><MenschG id={3} x={56} y={222} s={0.56} haltung="jubelt" /></g></Puppe></AmDomino>,
  <AmAusgang key="3"><Puppe lebt><g transform="rotate(8 206 220)"><MenschG id={3} x={212} y={224} s={0.6} haltung="zieht" /></g></Puppe></AmAusgang>,
  <ImGarten key="4"><Hecke /><Tor /><Zacken x={268} y={168} r={50} farbe="#f7dc93" /><Puppe><ArmQuer x={196} y={112} s={0.72} dreh={-80} /></Puppe><path d="M204 96l12 -9M209 114h15M205 132l12 9" stroke={FARBE.tinte} strokeWidth="5" strokeLinecap="round" /><Puppe lebt><MenschG id={3} x={268} y={218} s={0.56} haltung="jubelt" /></Puppe></ImGarten>,
];

/* ------------------------------------------------ Alien: fangen und einpacken */
const ImZimmer = ({ children }: { children: ReactNode }): ReactNode => (
  <>
    <rect width="320" height="240" fill="#c5b3da" /><Bogen d="M204 -10H262V96H204Z" farbe="#d6c8e6" hoch={0} />
    <Bogen d="M-10 158L150 154L330 159V250H-10Z" farbe="#a78dc2" /><Bogen d="M10 206Q14 176 92 174T182 204Q176 232 94 233T10 206Z" farbe="#9276b1" hoch={3} />
    {children}
  </>
);
const Fangen: readonly [ReactNode, ReactNode, ReactNode, ReactNode] = [
  <ImZimmer key="1"><Puppe><Karton x={242} y={220} b={122} h={62} tief={28} /></Puppe><Fangkreis x={92} y={210} r={66} /><Puppe><MenschG id={0} x={92} y={212} s={0.58} haltung="jubelt" miene="erschrocken" /></Puppe><Puppe lebt><AlienArm x={92} y={92} s={0.95} laenge={200} /></Puppe></ImZimmer>,
  <ImZimmer key="2"><Puppe><Karton x={242} y={220} b={122} h={62} tief={28} /></Puppe><Spur d="M120 72Q186 20 236 118" /><Puppe lebt><g transform="rotate(9 104 90)"><MenschG id={0} x={104} y={178} s={0.58} haltung="steht" miene="erschrocken" /></g><AlienArm x={100} y={116} s={0.95} laenge={200} /></Puppe></ImZimmer>,
  <ImZimmer key="3"><Puppe><Karton x={242} y={220} b={122} h={62} tief={28} /></Puppe><Puppe lebt><g transform="rotate(-8 242 60)"><MenschG id={0} x={242} y={146} s={0.58} haltung="steht" miene="erschrocken" /></g><AlienArm x={242} y={84} s={0.95} laenge={200} /></Puppe></ImZimmer>,
  <ImZimmer key="4"><Zacken x={242} y={138} r={64} farbe="#f7dc93" /><Puppe><Karton x={242} y={220} b={122} h={62} tief={28}><MenschG id={0} x={0} y={-30} s={0.58} miene="erschrocken" /></Karton></Puppe><Puppe lebt><AlienG x={90} y={148} s={0.76} laune="froh" blick={[9, 2]} /></Puppe></ImZimmer>,
];

/* ------------------------------------------------ Alien: horchen, zuschlagen, werfen */
const ImDunkeln = ({ children }: { children: ReactNode }): ReactNode => (
  <>
    <rect width="320" height="240" fill="#2d2b56" /><Bogen d="M120 170V84H214V60H330V170Z" farbe="#37346a" hoch={0} /><Bogen d="M-10 172L140 168L330 173V250H-10Z" farbe="#43407c" />
    {children}
  </>
);
/** Bögen aus Papier, die von links nach rechts laufen; `r` ist der vorderste. */
const Welle = ({ r, n }: { r: number; n: number }): ReactNode => (
  <g fill="none" strokeLinecap="round">{Array.from({ length: n }, (_, i) => { const q = r - i * 25, quer = q * 0.62, d = `M${62 + quer} ${146 - q * 0.78}A${q} ${q} 0 0 1 ${62 + quer} ${146 + q * 0.78}`; return <g key={i} opacity={1 - i * 0.2}><path d={d} stroke="#1d1b3c" strokeWidth={16 - i * 2} /><path d={d} stroke={FARBE.senf} strokeWidth={9 - i * 1.5} /></g>; })}</g>
);
/** Der Weg, den der Arm beim Ausholen nimmt. */
const Schwung = ({ d }: { d: string }): ReactNode => <path d={d} fill="none" stroke={FARBE.creme} strokeOpacity="0.75" strokeWidth="6" strokeLinecap="round" />;
const Horchen: readonly [ReactNode, ReactNode, ReactNode, ReactNode] = [
  <ImDunkeln key="1"><Welle r={186} n={4} /><Echo x={232} y={214} farbe={SKINFARBE[1]} /><g className="skj-umriss"><Schuh x={236} y={216} b={132} h={84} drin /></g><Puppe lebt><MenschG id={1} x={216} y={212} s={0.56} haltung="zieht" miene="erschrocken" /></Puppe><Puppe><AlienG x={62} y={146} s={0.72} laune="suchend" blick={[10, 2]} /></Puppe></ImDunkeln>,
  <ImDunkeln key="2"><Zacken x={164} y={168} r={96} farbe={FARBE.senf} n={13} /><Risse x={164} y={218} s={0.95} /><Puppe><Schuh x={168} y={220} b={168} h={30} /></Puppe><Puppe><g transform="rotate(32 264 100)"><MenschG id={1} x={266} y={146} s={0.56} haltung="jubelt" miene="erschrocken" /></g></Puppe><Puppe lebt><AlienArm x={158} y={204} s={1.1} laenge={200} faust /></Puppe></ImDunkeln>,
  <ImDunkeln key="3"><Schwung d="M250 74Q214 26 150 30M238 108Q212 66 164 62" /><Puppe lebt><g transform="rotate(30 200 -70)"><g transform="rotate(12 200 120)"><MenschG id={1} x={200} y={208} s={0.6} haltung="steht" miene="erschrocken" /></g><AlienArm x={200} y={128} s={0.95} laenge={260} /></g></Puppe></ImDunkeln>,
  <ImDunkeln key="4"><Zacken x={232} y={150} r={66} farbe={FARBE.senf} n={12} /><Spur d="M104 92Q148 58 196 112" /><Puppe><g transform="rotate(20 40 -70)"><AlienArm x={96} y={84} s={0.95} laenge={260} /></g></Puppe><Puppe lebt><g transform="rotate(118 232 150)"><MenschG id={1} x={232} y={186} s={0.6} haltung="jubelt" miene="erschrocken" /></g></Puppe></ImDunkeln>,
];

/* ------------------------------------------------ Alien: keinen entkommen lassen */
const Nachts = ({ children, alarm = false }: { children: ReactNode; alarm?: boolean }): ReactNode => (
  <>
    <rect width="320" height="240" fill={alarm ? '#6d2438' : '#24425e'} /><circle cx="176" cy="42" r="15" fill="#f6e6b6" />
    <Bogen d="M-10 128Q120 92 210 120T330 104V250H-10Z" farbe={alarm ? '#7f2f3f' : '#2d5f66'} hoch={0} /><Bogen d="M-10 204L150 200L330 206V250H-10Z" farbe={alarm ? '#9a4146' : '#3f8268'} />
    <Tor /><Puppe><Fluchtschild x={268} y={82} s={0.62} /></Puppe>
    <Bogen d="M-10 -10H112L110 250H-10Z" farbe={alarm ? '#4d2140' : '#4a4170'} /><Bogen d="M28 104H92V178H28Z" farbe="#f7cf6e" /><path d="M60 104V178" stroke="#4a4170" strokeWidth="5" /><Bogen d="M28 24H92V74H28Z" farbe={alarm ? '#c2524a' : '#6a5f97'} hoch={0} />
    {children}
  </>
);
const Warnung = ({ x, y }: { x: number; y: number }): ReactNode => (
  <Puppe lebt><path d={`M${x} ${y - 40}L${x + 46} ${y + 36}H${x - 46}Z`} fill="#ffd34d" stroke={FARBE.tinte} strokeWidth="6" strokeLinejoin="round" /><path d={`M${x} ${y - 12}V${y + 10}M${x} ${y + 23}v.1`} stroke={FARBE.tinte} strokeWidth="10" strokeLinecap="round" /></Puppe>
);
const Halten: readonly [ReactNode, ReactNode, ReactNode, ReactNode] = [
  <Nachts key="1"><Bogen d="M60 104H92V178H60Z" farbe="#4a7d74" hoch={0} /><Spur d="M140 176Q190 150 250 194" /><Puppe lebt><g transform="rotate(14 92 176)"><MenschG id={2} x={96} y={184} s={0.52} haltung="zieht" /></g></Puppe></Nachts>,
  <Nachts key="2" alarm><path d="M12 12H308V228H12Z" fill="none" stroke={ALARM} strokeWidth="26" /><Zacken x={166} y={84} r={66} farbe={ALARM} n={12} /><Warnung x={166} y={82} /><Puppe><g transform="rotate(8 170 214)"><MenschG id={2} x={160} y={216} s={0.52} haltung="zieht" miene="erschrocken" /></g></Puppe></Nachts>,
  <Nachts key="3"><g className="skj-lebt" fill="none" stroke="#d7f2ff" strokeWidth="5">{[34, 52, 70].map((r, i) => <ellipse key={r} cx="110" cy="142" rx={r * 0.3} ry={r} opacity={1 - i * 0.28} />)}</g><g className="skj-geist"><ArmQuer x={194} y={142} s={0.95} dreh={-92} /></g><Puppe lebt><g transform="rotate(8 220 214)"><MenschG id={2} x={216} y={216} s={0.52} haltung="zieht" miene="erschrocken" /></g></Puppe></Nachts>,
  <Nachts key="4"><Zacken x={208} y={148} r={66} farbe="#f7dc93" /><Puppe lebt><MenschG id={2} x={208} y={208} s={0.62} haltung="jubelt" miene="erschrocken" /><ArmQuer x={236} y={186} s={0.72} dreh={-92} /></Puppe></Nachts>,
];

export const LERNBILDER: Record<'mensch' | 'alien', readonly ReactNode[]> = {
  mensch: [Raus, Sammeln, Fliehen].map((b, i) => <Bildfolge key={i} nr={i} bilder={b} />),
  alien: [Fangen, Horchen, Halten].map((b, i) => <Bildfolge key={i} nr={i} bilder={b} />),
};
