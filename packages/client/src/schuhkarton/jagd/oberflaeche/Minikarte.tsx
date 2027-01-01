/**
 * Die Karte der Menschen: das ganze Haus von oben, immer mit Norden oben, damit man es sich merken kann. Darauf die eigene Figur, die
 * anderen, was noch zu holen ist, und der Weg dorthin. Dazu immer die Tunnel, jedes Netz in seiner Farbe, und die Löcher, durch die man
 * hineinkommt, gestrichelt die Rohre in den Wänden mit ihren Öffnungen, wo man etwas sabotieren kann und das Terrarium; läuft die Kreatur frei herum, steht sie selbst da. Im Garten rückt die Karte weg, bis die Tore darauf sind.
 *
 * Vom Alien steht hier nichts, auch nicht, wenn man es gerade sieht: Wo es ist, muss man hören und sehen.
 */
import { memo, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';

import { AUSGAENGE, DURCHGAENGE, drinnen, HOCHPLATTEN, imKarton, imSchrank, INNEN, KAESTEN, KARTON, KARTONWAENDE, MAUER, MAUERN, MOEBEL, RAUMSCHIFF, SCHRANK, STREICHE, TERRARIUM } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BECKEN, RIFFHOEHLE, RIFFSIMS, STEGBRETT, WASSERHAUT, WRACK } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { BAD, BADTUER, HEIZRAUM, HEIZTUER, WANNE } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { KESSEL } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { BETT, BETTSTUECKE } from '@brauweg/schuhkarton-kern/jagd/bett';
import { FELS, GLASHAUS, KLAPPE, SCHLUPFLOCH, STAMM, TUEMPEL } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { ANLAUF, AUTOTOR, FAHRBREIT, FAHRLINIE, KIESELREIHEN, PFUETZE, SCHANZE } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { AUSSENWAND, BAECHE, GARAGE, GARAGENTOR, GARAGENTREPPE, GARTENTORE, GRUND, HINDERNISSE, tormitte, TUNNELLUKE, UMRISS, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { GRUEN } from '@brauweg/schuhkarton-kern/jagd/gruen';
import { alleSchluessel, freigeschaltet, streicheAus } from '@brauweg/schuhkarton-kern/jagd/tun';
import { imRohr, ROHRE, ROHRLOECHER, STOPFEN } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { imStadt, STADTEINGANG } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { ebeneX } from '@brauweg/schuhkarton-kern/jagd/lasernetz';
import { BECKENTISCH, FUTTERTISCH, MOMOTISCH, PLANETARIUM, SPACARIUM, TERRARIENRAUM, TERRARIENTUER, WELTBECKEN, type Welt } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { LOECHER, TUNNEL, untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { NETZ } from '@brauweg/schuhkarton-kern/jagd/werte';
import { imWildgarten } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import type { Ausgangfarbe, MenschId, Punkt, Rechteck, Sicht, SkinId, WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import { t } from '../../../i18n';
import { beimDruck } from '../../oberflaeche/druck';
import { FARBE, SKINFARBE, TIERFARBE } from '../../farben';
import { skinVon } from '../../skin';
import { AUSGANGFARBEN, NETZFARBEN, ROHRFARBE, ROHRGASSE } from '../modelle/formen';
import { KreaturG, WerkzeugG } from './Bilder';
import { angetippt, dingtitel, kartendinge, kastenplatz, TIPPNAH, type Eintrag, type Zeichen } from './kartendinge';
import { fliegerzeichen } from './flieger';
import { Eimermarke, Fliegermarke, Garagenplan, Gummimarke, type Fliegerstelle } from './fliegerkarte';
import type { Flaeche } from './kartenzoom';
import type { Spielquelle, Ziel } from './lage';
import { reitetGerade, rittwege, type Rittweg } from './ritt';
import { stadtkarte, Stadtplan, type Stadtkarte } from './Stadtplan';
import { Wildplan } from './Wildplan';
import { Zeichen as Tastenzeichen } from './Zeichen';

export interface Kartenlage {
  /** `grad` im Uhrzeigersinn, 0 = nach oben. Fehlt, wer unter dem Boden steckt oder in der Hand hängt, nur ohne Weg. */
  ich: Punkt & { skin: SkinId; grad: number };
  andere: (Punkt & { id: MenschId; skin: SkinId; karton: boolean })[];
  /** Nummern der Kästchen, die noch zu sind. */
  kaesten: number[];
  /** Nur, was freigeschaltet ist (tun.ts). `bereit`: Auch die Schlüssel sind da. */
  ausgaenge: { nr: number; farbe: Ausgangfarbe | null; stand: 'zu' | 'bereit' | 'offen' }[];
  /** Der Weg durch die Luft, sobald man vom Käfig weiß. */
  flieger: Fliegerstelle | null;
  /** Steckt Kaugummi im Loch vom Rolltor? */
  gummi: boolean;
  /** Was man entdeckt hat und noch keiner geholt. */
  werkzeuge: (Punkt & { art: WerkzeugArt; farbe: Ausgangfarbe })[];
  /** Wo man in dieser Runde noch einen Streich spielen kann, und ob es jetzt gleich geht. */
  streiche: { nr: number; bereit: boolean }[];
  /** Der Flitzer, solange er für jeden dasteht. In der Hand fehlt er: Er verriete, wo sie ist. */
  flitzer: (Punkt & { grad: number }) | null;
  /** Die Kreatur: in ihrem Terrarium, oder wo sie gerade läuft. Fehlt, sobald man sie in dieser Runde nicht mehr befreien kann. */
  kreatur: (Punkt & { stand: 'bereit' | 'wartet' | 'frei' | 'traegt' }) | null;
  /** Nur wer auf ihr reitet: wo sie mit ihm hinauskommt. */
  ritt: Rittweg[];
  /** Alle Schlüssel sind da: Ab jetzt zählen die Ausgänge. */
  alle: boolean;
  /** Man steckt unter dem Boden, in einem Rohr, oder man ist schon im Garten. */
  unten: boolean;
  rohr: boolean;
  draussen: boolean;
  /** Man ist im Wildgarten: Dann rückt die kleine Karte dorthin. */
  wild: boolean;
  /** Man ist in Tropfstadt: Dann zeigt die kleine Karte die Stadt. */
  stadt: Stadtkarte | null;
}
const zehntel = (n: number): number => Math.round(n * 10) / 10;

/** Was sich auf der Karte bewegt; null, sobald man draußen ist. */
export function kartenlage(sicht: Sicht, gier: number): Kartenlage | null {
  const f = sicht.menschen.find((m) => m.id === sicht.ich.mensch);
  if (!f) return null;
  const alle = alleSchluessel(sicht.schluessel), fl = sicht.flitzer, reitet = reitetGerade(f), luft = reitet ? null : fliegerzeichen(sicht, f), tier = sicht.kreatur, daheim = tier?.lage !== 'frei';
  return {
    ich: { skin: skinVon(sicht.sitze, f.id), x: zehntel(f.x), z: zehntel(f.z), grad: Math.round((180 - (gier * 180) / Math.PI) / 5) * 5 },
    andere: sicht.menschen.filter((m) => m.id !== f.id).map((m) => ({ id: m.id, skin: skinVon(sicht.sitze, m.id), x: zehntel(m.x), z: zehntel(m.z), karton: imKarton(m) })),
    kaesten: KAESTEN.filter((k) => sicht.kaesten[k.nr]?.zustand === 'zu').map((k) => k.nr),
    ritt: reitet ? rittwege(sicht) : [],
    // Auf ihr zählen nur ihre Ausgänge; die anderen stünden daneben und sähen genauso offen aus.
    ausgaenge: reitet ? [] : AUSGAENGE.flatMap(({ nr }) => {
      const d = sicht.durchgaenge[nr];
      return d && freigeschaltet(d, sicht.werkzeuge) ? [{ nr, farbe: d.farbe, stand: d.zustand === 'offen' ? 'offen' as const : alle || d.auf >= d.riegel ? 'bereit' as const : 'zu' as const }] : [];
    }),
    flieger: luft && { x: zehntel(luft.ort.x), z: zehntel(luft.ort.z), stand: luft.offen ? 'offen' : luft.zu ? 'zu' : 'bereit' },
    gummi: sicht.flieger.gummi !== null,
    werkzeuge: sicht.werkzeuge.filter((w) => !w.da).map(({ art, farbe, x, z }) => ({ art, farbe, x: zehntel(x), z: zehntel(z) })),
    streiche: streicheAus(sicht).flatMap(({ nr, bereit, vorbei }) => (vorbei ? [] : [{ nr, bereit }])),
    flitzer: fl && fl.fahrer === null && fl.lage !== 'hand' ? { x: zehntel(fl.x), z: zehntel(fl.z), grad: Math.round((180 - (fl.winkel * 180) / Math.PI) / 5) * 5 } : null,
    kreatur: !daheim ? { x: zehntel(tier!.x), z: zehntel(tier!.z), stand: tier!.reiter === null ? 'frei' : 'traegt' } : sicht.terrarium.vorbei ? null : { x: TERRARIUM.x, z: TERRARIUM.z, stand: sicht.terrarium.bereit ? 'bereit' : 'wartet' },
    alle,
    unten: untenDrin(f.y) && !imRohr(f.y) && !imStadt(f.y),
    rohr: imRohr(f.y),
    draussen: !untenDrin(f.y) && f.gang === null && !drinnen(f),
    wild: !untenDrin(f.y) && f.gang === null && imWildgarten(f),
    stadt: stadtkarte(sicht, f),
  };
}

/** Zimmerböden wie im Haus, nur blasser: Wohnzimmer, Küche, Schlafzimmer, Flur. */
const BODEN = [['#ecd3ad', 0, 1], ['#f0ece0', 1, 1], ['#b9d3d6', 0, 0], ['#e2dccb', 1, 0]] as const;
const Kasten = ({ r }: { r: Rechteck }): ReactNode => <rect x={r.x - r.b / 2} y={r.z - r.t / 2} width={r.b} height={r.t} />;
/** Nur was groß genug ist, um sich daran zurechtzufinden. */
const GROSSES = [...MOEBEL.filter((m) => m.b * m.t > 11 && m.art !== 'terrarium' && m.art !== 'becken' && m.art !== 'aquarium'), ...HOCHPLATTEN.filter((p) => p.dicke < 1)].filter((m) => m.z < TERRARIENRAUM.z0 || m.x > TERRARIENRAUM.x1 + 1 || m.x < TERRARIENRAUM.x0);

/** Der Kleiderschrank ist innen ein Labyrinth: Seine Wände sind auf der Karte so dick, dass man die Gänge auch auf der kleinen erkennt. */
const SCHRANKPLAN = MOEBEL.filter((m) => imSchrank(m)).map((m) => ({ ...m, b: Math.max(m.b, 0.45), t: Math.max(m.t, 0.45) }));

/** Unter dem Riesenbett liegt noch eines. Was über einem Eingang hängt, steht nicht darauf, sonst sähe er zu aus; worauf man klettert, ist heller. */
const BETTPLAN = BETTSTUECKE.filter((s) => s.dicke === s.y && s.y > 0.5).map((s) => ({ ...s, b: Math.max(s.b, 0.45), t: Math.max(s.t, 0.45), hell: s.art === 'buecherstapel' }));

/** Das große Terrarium von oben: Glas ringsum, unten das Schlupfloch, das immer offen ist, rechts die Klappe. Innen der Fels, der Bonsai und der Tümpel. */
const Terrariumplan = (): ReactNode => {
  const { x0, x1, z0, z1 } = GLASHAUS;
  return (
    <g data-terrarium>
      <rect x={x0} y={z0} width={x1 - x0} height={z1 - z0} fill="#cfe3b4" />
      <rect x={FELS.x0} y={FELS.z0} width={FELS.x1 - FELS.x0} height={FELS.z1 - FELS.z0} rx="1" fill="#8d8596" />
      <ellipse cx={TUEMPEL.x} cy={TUEMPEL.z} rx={TUEMPEL.rx} ry={TUEMPEL.rz} fill="#6fb7c4" />
      <path d={`M${STAMM.map((s) => `${s.x} ${s.z}`).join('L')}`} fill="none" stroke="#5a4038" strokeWidth="1" strokeLinejoin="round" strokeLinecap="round" />
      <path d={`M${SCHLUPFLOCH.x0} ${z1}H${x0}V${z0}H${x1}V${KLAPPE.z0}M${x1} ${KLAPPE.z1}V${z1}H${SCHLUPFLOCH.x1}`} fill="none" stroke={FARBE.tinte} strokeWidth="1.5" />
      <path d={`M${SCHLUPFLOCH.x0} ${z1}H${x0}V${z0}H${x1}V${KLAPPE.z0}M${x1} ${KLAPPE.z1}V${z1}H${SCHLUPFLOCH.x1}`} fill="none" stroke="#9fe0dc" strokeWidth="0.7" />
      <path d={`M${x1} ${KLAPPE.z0}V${KLAPPE.z1}`} stroke="#d9a83f" strokeWidth="0.8" />
    </g>
  );
};

/** Dem Bad fehlt vorn rechts eine Ecke: Dort stehen der Heizraum und der Spinnentunnel. */
const BADFORM = `M${BAD.x0} ${BAD.z0}H${VERBINDUNG.x0}V${VERBINDUNG.z1 + AUSSENWAND}H${BAD.x1}V${BAD.z1}H${BAD.x0}Z`;
/** Zwischen Bad und Terrarienraum: der Heizraum mit dem Kessel, und hinter dem Tunnel die Gasse mit den Rohren, in die niemand kommt (modelle/heizraum.ts). */
const Heizplan = (): ReactNode => {
  const h = HEIZRAUM, g = ROHRGASSE;
  return (
    <g data-heizraum>
      <rect x={g.x0} y={g.z0} width={g.x1 - g.x0} height={g.z1 - g.z0} fill="#8f88a0" />
      <path d={`M${g.x0 + 0.6} ${g.z0 + 0.9}h1.6v0.9h-1.6v0.9h1.6v0.9h-1.6`} fill="none" stroke="#f0a06a" strokeWidth="0.4" strokeLinejoin="round" />
      <circle cx={(g.x0 + g.x1) / 2} cy={g.z1 - 1.1} r="0.8" fill="#4a9aa3" stroke={FARBE.tinte} strokeWidth="0.3" />
      <rect x={h.x0} y={h.z0} width={h.x1 - h.x0} height={h.z1 - h.z0} fill="#f3c795" stroke={FARBE.tinte} strokeWidth="1" />
      <rect x={KESSEL.x0} y={KESSEL.z0} width={KESSEL.x1 - KESSEL.x0} height={KESSEL.z1 - KESSEL.z0} rx="0.8" fill="#c77b4e" stroke={FARBE.tinte} strokeWidth="0.3" />
      <circle cx={(KESSEL.x0 + KESSEL.x1) / 2} cy={KESSEL.z1 - 0.9} r="0.45" fill="#ffd27a" />
    </g>
  );
};
/** Was in den drei Becken wächst, von oben nur als Farbe: Sand, Kristalle, Pilze. */
const WELTFARBE: Record<Welt, string> = { duenen: '#ecc98a', kristalle: '#b8a4e6', pilzwald: '#e0a0a8' };
const HOLZ = '#b98a5e', WASSERBLAU = '#5fb4d6', HAUT = '#d8fbff';
const Platte = ({ r, farbe = HOLZ }: { r: { x0: number; x1: number; z0: number; z1: number }; farbe?: string }): ReactNode => <rect x={r.x0} y={r.z0} width={r.x1 - r.x0} height={r.z1 - r.z0} fill={farbe} />;
/** Das große Aquarium von oben: Glas ringsum mit den zwei Wasserhäuten darin, das Riff mit dem Mund der Höhle, darauf der Sims, das Wrack und der Filter in der hinteren Wand. */
const Aquariumplan = (): ReactNode => {
  const b = BECKEN, h = RIFFHOEHLE, s = RIFFSIMS, glas = b.z0;
  return (
    <g data-aquarium stroke={FARBE.tinte} strokeWidth="0.35" strokeLinejoin="round">
      <rect x={b.x0} y={b.z0} width={b.x1 - b.x0} height={b.z1 - b.z0} fill={WASSERBLAU} strokeWidth="0.9" />
      <path d="M58.6 63.6q2.4 -1.5 5 -0.6v0.8h-5ZM52.8 63.7q1.4 -1.2 2.6 0Z" fill="#f0d79a" stroke="none" />
      <path d={`M${h.x0} ${h.z0 + 0.4}Q${h.x0 + 1} ${h.z0 - 0.4} ${h.x0 + 2.6} ${h.z0}T${h.x1} ${h.z0 + 0.5}V${h.z1}H${h.x0}Z`} fill="#c98f8a" />
      <rect x={s.x0 + 0.3} y={s.z0 - 0.2} width={s.x1 - s.x0 - 0.5} height={s.z1 - s.z0} rx="0.8" fill="#e6b7a6" />
      <path d={`M${h.x1 + 0.1} ${h.mund.z0}Q${h.x1 - 1.5} ${(h.mund.z0 + h.mund.z1) / 2} ${h.x1 + 0.1} ${h.mund.z1}Z`} fill="#3b3557" />
      <circle cx={WRACK.x} cy={WRACK.z} r={WRACK.r} fill="#b9c6d4" /><circle cx={WRACK.x} cy={WRACK.z} r={WRACK.r * 0.45} fill="#7fd0c8" />
      <path d={`M${WASSERHAUT.unten.x0} ${glas}H${WASSERHAUT.unten.x1}M${WASSERHAUT.oben.x0} ${glas}H${WASSERHAUT.oben.x1}`} stroke={HAUT} strokeWidth="1" data-wasserhaut />
    </g>
  );
};
/** Ein Stück Weltall und der kleine Planet: beide dunkel, sonst sähe man sie zwischen den Tischen nicht. */
const Glaskaesten = (): ReactNode => {
  const s = SPACARIUM, p = PLANETARIUM;
  return (
    <g stroke={FARBE.tinte} strokeWidth="0.35">
      <Platte r={FUTTERTISCH} />
      <rect x={s.x0} y={s.z0} width={s.x1 - s.x0} height={s.z1 - s.z0} fill="#231a45" data-spacarium />
      <path d={`M${s.x0 + 1} ${s.z0 + 0.7}l1.6 0.7l1.7 -0.9l1.4 1`} fill="none" stroke="#c77bff" strokeWidth="0.4" strokeLinejoin="round" strokeLinecap="round" />
      <rect x={p.x - p.tisch} y={p.z - p.tisch} width={2 * p.tisch} height={2 * p.tisch} rx="0.5" fill={HOLZ} /><rect x={p.x - p.glas} y={p.z - p.glas} width={2 * p.glas} height={2 * p.glas} fill="#231a45" data-planet />
      <circle cx={p.x} cy={p.z} r={p.planet} fill="#4f9fd0" /><path d={`M${p.x - 0.7} ${p.z - 0.3}q0.5 -0.5 0.9 0t0.7 0.1M${p.x - 0.2} ${p.z + 0.6}q0.4 -0.3 0.7 -0.1`} fill="none" stroke="#7fc45e" strokeWidth="0.45" strokeLinecap="round" />
    </g>
  );
};
/** Hinter der Küche, durch eine breite Tür, die immer offen steht: die Tische mit Momos Glashaus und den kleinen Welten, das große Aquarium, das Spacarium und der Planet. */
const Terrarienplan = (): ReactNode => {
  const r = TERRARIENRAUM, t = TERRARIENTUER;
  return (
    <g data-terrarienraum stroke={FARBE.tinte} strokeWidth="0.35">
      <rect x={r.x0} y={r.z0} width={r.x1 - r.x0} height={r.z1 - r.z0} fill="#d6e4cf" strokeWidth="1.4" />
      <Platte r={MOMOTISCH} /><Platte r={STEGBRETT} /><Platte r={BECKENTISCH} />
      {WELTBECKEN.map((b) => <rect key={b.welt} x={b.x0} y={b.z0} width={b.x1 - b.x0} height={b.z1 - b.z0} fill={WELTFARBE[b.welt]} />)}
      <Glaskaesten />
      <Aquariumplan />
      <rect x={t.von} y={t.bei - 0.9} width={t.bis - t.von} height={r.z0 - t.bei + 1.8} fill="#d6e4cf" stroke="none" />
      <path d={`M${t.von} ${t.bei - 0.7}V${r.z0 + 0.7}M${t.bis} ${t.bei - 0.7}V${r.z0 + 0.7}`} strokeWidth="0.9" />
    </g>
  );
};
/** Die Treppe des Alien hinter seiner Tür, damit man auch auf der Karte sieht, wo es herunterkommt. */
const STUFEN = Array.from({ length: GARAGENTREPPE.stufen + 1 }, (_, i) => `M${GARAGE.x0 + GARAGENTREPPE.podest + i * GARAGENTREPPE.tritt} ${GARAGENTOR.von}V${GARAGENTOR.bis}`).join('');
const LASERSTRICHE = Array.from({ length: NETZ.ebenen }, (_, nr) => `M${ebeneX(nr)} ${VERBINDUNG.z0 - 0.05}V${VERBINDUNG.z1 + 0.05}`).join('');
/** Der Spinnentunnel: schmal, rund und lila wie die Kreatur, der er gehört. Er liegt über den Rändern ringsum, dort ist er offen, und mit ihm die Luke in den Heizraum. */
const Spinnentunnel = (): ReactNode => {
  const { x0, x1, z0, z1 } = VERBINDUNG, weg = `M${x0 - 0.4} ${(z0 + z1) / 2}H${x1 + 0.4}M${(TUNNELLUKE.von + TUNNELLUKE.bis) / 2} ${(z0 + z1) / 2}V${HEIZRAUM.z1 - 0.4}`;
  return (
    <g data-tunnel="spinne" fill="none">
      <path d={weg} stroke={FARBE.tinte} strokeWidth={z1 - z0 + 0.5} />
      <path d={weg} stroke="#a78fce" strokeWidth={z1 - z0 - 0.5} />
      <path d={weg} stroke={FARBE.creme} strokeWidth="0.35" strokeDasharray="0.7 0.6" />
      {/* Quer darüber das Lasernetz, ein Strich je Ebene. */}
      <path d={LASERSTRICHE} stroke="#8a2be8" strokeWidth="0.42" data-lasernetz />
      <path d={LASERSTRICHE} stroke="#ff8df0" strokeWidth="0.18" />
    </g>
  );
};

/** Ändert sich nie. */
const Grundriss = memo(function Grundriss(): ReactNode {
  return (
    <g>
      {BODEN.map(([farbe, x, z]) => <rect key={farbe} x={x ? MAUER.x : INNEN.x0} y={z ? MAUER.z : INNEN.z0} width={INNEN.x1 / 2} height={INNEN.z1 / 2} fill={farbe} />)}
      <rect x={GARAGE.x0} y={GARAGE.z0} width={GARAGE.x1 - GARAGE.x0} height={GARAGE.z1 - GARAGE.z0} fill="#c9c2d6" stroke={FARBE.tinte} strokeWidth="1.4" data-garage />
      <path d={STUFEN} stroke={FARBE.tinte} strokeOpacity="0.35" strokeWidth="0.35" />
      <path d={BADFORM} fill="#bfe0dc" stroke={FARBE.tinte} strokeWidth="1.4" data-bad />
      <Heizplan />
      <Spinnentunnel />
      <rect x={WANNE.x0} y={WANNE.z0} width={WANNE.x1 - WANNE.x0} height={WANNE.z1 - WANNE.z0} rx="1.4" fill="#7cc3d6" stroke={FARBE.creme} strokeWidth="0.9" />
      <circle cx={RAUMSCHIFF.x} cy={RAUMSCHIFF.z} r={RAUMSCHIFF.radius} fill="#a9a1c0" stroke={FARBE.tinte} strokeWidth="0.7" />
      <g fill={FARBE.tinte} fillOpacity="0.16">{GROSSES.map((m, i) => <Kasten key={i} r={m} />)}</g>
      <rect x={SCHRANK.x0} y={SCHRANK.z0} width={SCHRANK.x1 - SCHRANK.x0} height={SCHRANK.z1 - SCHRANK.z0} fill="#f6dfb6" />
      <g fill="#8a4b33" data-schrank>{SCHRANKPLAN.map((m) => <Kasten key={m.id} r={m} />)}</g>
      <rect x={BETT.x0} y={BETT.z0} width={BETT.x1 - BETT.x0} height={BETT.z1 - BETT.z0} fill="#f6dfb6" />
      <g fill="#8a4b33" data-bett>{BETTPLAN.map((s, i) => <g key={i} fillOpacity={s.hell ? 0.45 : 1}><Kasten r={s} /></g>)}</g>
      <g fill={FARBE.tinte}>
        {MAUERN.map((m) => <Kasten key={m.id} r={m} />)}
        {KARTONWAENDE.map((w) => <Kasten key={w.id} r={{ ...w, b: Math.max(w.b, 0.7), t: Math.max(w.t, 0.7) }} />)}
      </g>
      <rect x={INNEN.x0} y={INNEN.z0} width={INNEN.x1} height={INNEN.z1} fill="none" stroke={FARBE.tinte} strokeWidth="1.4" />
      {/* Nach dem Rand vom Haus: Ihre offene Tür schneidet eine Lücke hinein. */}
      <Terrarienplan />
      <Terrariumplan />
      {/* Seine Türen in die Garage und ins Bad: Hier langt nur das Alien hindurch. */}
      <path d={`M${(INNEN.x1 + GARAGE.x0) / 2} ${GARAGENTOR.von}V${GARAGENTOR.bis}M${BADTUER.von} ${(INNEN.z1 + BAD.z0) / 2}H${BADTUER.bis}M${HEIZTUER.von} ${(INNEN.z1 + BAD.z0) / 2}H${HEIZTUER.bis}`} stroke="#6f9c8c" strokeWidth="1.2" />
    </g>
  );
});

/** Rund ums Haus: Rasen, Zaun, Bäche, Hecken, was sonst im Weg steht, und wo man gedeckt ist: hohes Gras, Büsche und die Gänge durch die dicken Hecken. */
/** Die Mitte der Autostrecke, bis eben hinter die Schranke. */
const FAHRWEG = `M${FAHRLINIE.map((p) => `${p.x} ${p.z}`).join('L')}`;
const Gartenplan = memo(function Gartenplan(): ReactNode {
  return (
    <g>
      <rect x={GRUND.x0 - 20} y={GRUND.z0 - 20} width={GRUND.x1 - GRUND.x0 + 40} height={GRUND.z1 - GRUND.z0 + 80} fill="#cfe0b8" />
      <path d={`M${GRUND.x0} ${GRUND.z1}V${GRUND.z0}H${GRUND.x1}V${GRUND.z1}Z`} fill="#a9c987" stroke={FARBE.tinte} strokeWidth="1.2" />
      <g fill="#8cc4d6">{BAECHE.map((r, i) => <Kasten key={i} r={r} />)}</g>
      <g fill="#7fa65c" data-gras>{GRUEN.filter((g) => g.art === 'gras' && !g.wild).map((g) => <Kasten key={g.nr} r={g} />)}</g>
      <g data-autostrecke>
        <path d={FAHRWEG} fill="none" stroke="#dcbc88" strokeWidth={2 * FAHRBREIT + 0.5} strokeLinecap="round" strokeLinejoin="round" />
        <g fill="#7fb9cf"><Kasten r={PFUETZE} /></g>
        <g fill="#c98f5a"><Kasten r={ANLAUF} /></g>
        <rect x={SCHANZE.x0} y={SCHANZE.z - SCHANZE.breit / 2} width={SCHANZE.x1 - SCHANZE.x0} height={SCHANZE.breit} fill="#f0c678" stroke={FARBE.tinte} strokeWidth="0.35" />
        <g fill="#d4583f">{KIESELREIHEN.map((r, i) => <Kasten key={i} r={{ ...r, b: Math.max(r.b, 0.55), t: Math.max(r.t, 0.55) }} />)}</g>
      </g>
      <g fill="#4a7a46" stroke={FARBE.tinte} strokeWidth="0.5">{HINDERNISSE.filter((h) => h.art === 'dickhecke').map((h) => <Kasten key={h.id} r={h} />)}</g>
      <g fill="#a9c987" data-heckengang>{GRUEN.filter((g) => g.art === 'heckengang').map((g) => <Kasten key={g.nr} r={g} />)}</g>
      <g fill="#5e8f50" stroke={FARBE.tinte} strokeWidth="0.5" data-gartenbusch>{GRUEN.filter((g) => g.art === 'busch' && !g.wild).map((g) => <circle key={g.nr} cx={g.x} cy={g.z} r={g.b / 2} />)}</g>
      <g fill="#5e7f45">{HINDERNISSE.filter((h) => h.art === 'hecke').map((h) => <Kasten key={h.id} r={{ ...h, b: Math.max(h.b, 1.2), t: Math.max(h.t, 1.2) }} />)}</g>
      <g fill="#2f6b3a" stroke={FARBE.tinte} strokeWidth="0.5">{HINDERNISSE.filter((h) => h.griffig && h.art !== 'holzstoss').map((h) => <Kasten key={h.id} r={{ ...h, b: Math.max(h.b, 1.6), t: Math.max(h.t, 1.6) }} />)}</g>
      <g fill={FARBE.tinte}>{HINDERNISSE.filter((h) => h.art === 'zaun').map((h) => <Kasten key={h.id} r={{ ...h, b: Math.max(h.b, 0.9), t: Math.max(h.t, 0.9) }} />)}</g>
      <g fill="#4f8a45" stroke={FARBE.tinte} strokeWidth="0.6" data-baum>{HINDERNISSE.filter((h) => h.art === 'baum').map((h) => <circle key={h.id} cx={h.x} cy={h.z} r={1.9} />)}</g>
      <g fill="#c08a4c">{HINDERNISSE.filter((h) => h.art === 'kasten' || h.art === 'holzstoss').map((h) => <Kasten key={h.id} r={{ ...h, b: Math.max(h.b, 1.4), t: Math.max(h.t, 1.4) }} />)}</g>
      <rect x={UMRISS.x0} y={UMRISS.z0} width={UMRISS.x1 - UMRISS.x0} height={UMRISS.z1 - UMRISS.z0} fill={FARBE.tinte} />
      {[GARAGE, BAD, { x0: BAD.x1, x1: TERRARIENRAUM.x0, z0: BAD.z0, z1: BAD.z1 }, TERRARIENRAUM].map((r) => <rect key={r.x0} x={r.x0 - 0.6} y={r.z0 - 0.6} width={r.x1 - r.x0 + 1.2} height={r.z1 - r.z0 + 1.2} fill={FARBE.tinte} />)}
    </g>
  );
});
/** Die Tunnel und ihre Löcher. Wer drinsteckt (`unten`) oder die Karte groß macht, sieht sie kräftig; sonst schmaler, damit die Zimmer lesbar bleiben. */
const Tunnelplan = memo(function Tunnelplan({ kraeftig, s, mass = 1 }: { kraeftig: boolean; s: number; mass?: number }): ReactNode {
  return (
    <g strokeLinecap="round" data-tunnel>
      {(kraeftig ? [2.3 * mass, 1.2 * mass] : [1.9 * s, 1.1 * s]).map((dick, lage) => <g key={lage}>{TUNNEL.map(({ netz, a, b }, i) => <path key={i} d={`M${a.x} ${a.z}L${b.x} ${b.z}`} stroke={lage ? NETZFARBEN[netz] : FARBE.tinte} strokeWidth={dick} />)}</g>)}
      {LOECHER.map((l, i) => <circle key={i} cx={l.x} cy={l.z} r={kraeftig ? 1.5 * mass : 1.35 * s} fill={FARBE.tinte} stroke={NETZFARBEN[l.netz]} strokeWidth={kraeftig ? mass : 0.8 * s} />)}
    </g>
  );
});
/** So weit sind Striche und Lücken der Rohre; auf der kleinen Karte gröber, sonst verschwimmen sie. */
const STRICHELUNG = { kraeftig: [2, 1.5], sonst: [2.4, 2] } as const;
/** Die Rohre in den Wänden: gestrichelt wie auf einem Bauplan, denn sie liegen in den Mauern, und an jeder Öffnung ein Ring. Kräftig wie die Tunnel. */
const Rohrplan = memo(function Rohrplan({ kraeftig, s, mass = 1 }: { kraeftig: boolean; s: number; mass?: number }): ReactNode {
  const wege = ROHRE.map(({ a, b }) => `M${a.x} ${a.z}L${b.x} ${b.z}`).join('');
  return (
    <g data-rohr>
      <path d={wege} fill="none" stroke={FARBE.creme} strokeWidth={kraeftig ? 1.7 * mass : 1.5 * s} strokeLinecap="round" />
      <path d={wege} fill="none" stroke={ROHRFARBE} strokeWidth={kraeftig ? 1.1 * mass : 1 * s} strokeDasharray={(kraeftig ? STRICHELUNG.kraeftig.map((n) => n * mass) : STRICHELUNG.sonst).join(' ')} />
      {ROHRLOECHER.map((l, i) => <circle key={i} cx={l.x + l.nx * 0.5} cy={l.z + l.nz * 0.5} r={kraeftig ? 1.25 * mass : 1.2 * s} fill={FARBE.creme} stroke={ROHRFARBE} strokeWidth={kraeftig ? 0.9 * mass : 0.8 * s} />)}
      {/* Verstopft: ein Pfropf quer über der Leitung, mit einem Kreuz darin. */}
      {STOPFEN.map((p) => <g key={p.womit} data-stopfen={p.womit} transform={`translate(${p.x} ${p.z}) scale(${kraeftig ? 1 : s})`}><circle r="1.5" fill={FARBE.tinte} stroke={FARBE.creme} strokeWidth="0.5" /><path d="M-0.6 -0.6L0.6 0.6M0.6 -0.6L-0.6 0.6" stroke={FARBE.creme} strokeWidth="0.5" strokeLinecap="round" /></g>)}
    </g>
  );
});
/** Hier fehlt eine Fliese: der Tropfen, das Wappen von Tropfstadt. */
const Stadtzeichen = ({ s }: { s: number }): ReactNode => (
  <g transform={`translate(${STADTEINGANG.x} ${STADTEINGANG.z}) scale(${s})`} data-stadt><circle r="2" fill="#3f3a5c" stroke={FARBE.creme} strokeWidth="0.7" /><path d="M0 -1.4C0.9 -0.3 1 0.1 1 0.5A1 1 0 0 1 -1 0.5C-1 0.1 -0.9 -0.3 0 -1.4Z" fill="#9be7ff" /></g>
);
const Schluessel = ({ x, z, s }: Punkt & { s: number }): ReactNode => (
  <g transform={`translate(${x} ${z}) scale(${s})`} fill="none" strokeLinecap="round"><path d="M0 0.4V3.6M0 3h1.7" stroke={FARBE.tinte} strokeWidth="2.6" /><circle cy="-1.1" r="1.7" stroke={FARBE.tinte} strokeWidth="2.9" /><path d="M0 0.4V3.6M0 3h1.7" stroke={FARBE.senf} strokeWidth="1.2" /><circle cy="-1.1" r="1.7" stroke={FARBE.senf} strokeWidth="1.5" /></g>
);
/** Hier kann man das Alien sabotieren: ein Blitz, gelb und größer, wenn es jetzt geht, sonst grau. Weg ist er erst, wenn in dieser Runde nichts mehr geht. */
const Streich = ({ x, z, s, bereit }: Punkt & { s: number; bereit: boolean }): ReactNode => (
  <g transform={`translate(${x} ${z}) scale(${bereit ? s * 1.2 : s})`} data-streich={bereit ? 'bereit' : 'wartet'}>
    <circle r="3.5" fill={FARBE.creme} /><circle r="3" fill={bereit ? FARBE.tinte : '#77717c'} />
    <path d="M0.9 -2.4L-1.6 0.5H-0.2L-0.9 2.4L1.6 -0.6H0.2Z" fill={bereit ? '#ffd34d' : FARBE.creme} stroke={bereit ? '#ffd34d' : FARBE.creme} strokeWidth="0.35" strokeLinejoin="round" />
  </g>
);
/** Der Knopf für das Dach der Garage: zwei Klappen mit Warnstreifen, die nach oben aufgehen. */
const Dach = ({ x, z, s }: Punkt & { s: number }): ReactNode => (
  <g transform={`translate(${x} ${z}) scale(${s})`} data-dach strokeLinejoin="round" strokeLinecap="round">
    <circle r="3.5" fill={FARBE.creme} /><circle r="3" fill="#756a9c" stroke={FARBE.tinte} strokeWidth="0.5" />
    <path d="M-1.9 1.5L-1.5 -1.7M1.9 1.5L1.5 -1.7" stroke="#ffd34d" strokeWidth="1.1" /><path d="M0 1.6V-1.3M-0.9 -0.5L0 -1.5L0.9 -0.5" fill="none" stroke={FARBE.creme} strokeWidth="0.75" />
  </g>
);
/** Der Flitzer von oben, gelb wie in echt, die Nase voraus. */
const Auto = ({ x, z, grad, s }: Punkt & { grad: number; s: number }): ReactNode => (
  <g transform={`translate(${x} ${z}) rotate(${grad}) scale(${s})`} data-flitzer strokeLinejoin="round">
    <path d="M-2.3 -2H2.3M-2.3 2H2.3" stroke={FARBE.tinte} strokeWidth="1.7" /><path d="M-1.6 -2.4Q0 -4 1.6 -2.4V3H-1.6Z" fill="#f7bd3c" stroke={FARBE.creme} strokeWidth="2" paintOrder="stroke" />
    <path d="M-1.6 -2.4Q0 -4 1.6 -2.4V3H-1.6Z" fill="none" stroke={FARBE.tinte} strokeWidth="0.8" /><path d="M-0.8 -0.5H0.8V1.7H-0.8Z" fill={FARBE.tinte} />
  </g>
);
/** Das Gesicht der Kreatur: auf hellem Grund, wenn man sie jetzt befreien kann, grau, solange nicht, und ohne Grund, wenn sie draußen läuft. Trägt sie jemanden, ist sie größer: Dessen Zeichen liegt mitten auf ihr, und ringsum sollen noch Ohren und Beine zu sehen sein. */
const Tier = ({ x, z, s, stand }: NonNullable<Kartenlage['kreatur']> & { s: number }): ReactNode => (
  <g transform={`translate(${x} ${z}) scale(${s})`} data-kreatur={stand}>
    {(stand === 'bereit' || stand === 'wartet') && <circle r="3.7" fill={stand === 'bereit' ? TIERFARBE : '#b9b3bd'} stroke={FARBE.tinte} strokeWidth="0.8" />}
    <g transform={`translate(0 0.3) scale(${stand === 'frei' ? 0.23 : stand === 'traegt' ? 0.33 : 0.17})`} stroke={stand === 'frei' || stand === 'traegt' ? FARBE.creme : FARBE.tinte} strokeWidth="4" paintOrder="stroke"><KreaturG /></g>
  </g>
);
/** Was es im Haus sonst zu sehen gibt: je ein Glas mit dem darin, was man dort findet. */
const ORTSBILD: Record<string, ReactNode> = {
  aquarium: <><circle r="3" fill="#2f93b0" stroke={FARBE.tinte} strokeWidth="0.5" /><path d="M0.9 0L2.3 -1.1V1.1Z" fill="#ffd34d" /><ellipse cx="-0.4" rx="1.7" ry="1.15" fill="#ffd34d" /><path d="M-1.3 -0.25V-0.24" stroke={FARBE.tinte} strokeWidth="0.6" /><path d="M-1.4 -1.9V-1.89M-0.5 -2.2V-2.19" stroke={FARBE.creme} strokeWidth="0.6" /></>,
  spacarium: <><circle r="3" fill="#231a45" stroke={FARBE.tinte} strokeWidth="0.5" /><path d="M-0.5 0.3L-2 -0.9M-0.5 0.3L-1.6 1.7M-0.5 0.3L0.1 -1.7M-0.5 0.3L1.7 0.9M1.7 0.9L2.3 -0.1M1.7 0.9L1.5 1.9" fill="none" stroke="#c77bff" strokeWidth="0.55" /><circle cx="-0.5" cy="0.3" r="0.85" fill="#f0c8ff" /><path d="M1.4 -1.5V-1.49M-1.6 0.3V0.31" stroke={FARBE.creme} strokeWidth="0.45" /></>,
  planet: <><circle r="3" fill="#231a45" stroke={FARBE.tinte} strokeWidth="0.5" /><circle r="1.9" fill="#4f9fd0" /><path d="M-1.3 -0.6q0.8 -0.9 1.5 -0.1t1.1 0.2M-0.5 1.2q0.6 -0.6 1.3 -0.1" fill="none" stroke="#7fc45e" strokeWidth="0.8" /></>,
};
const Ort = ({ art, s }: { art: string; s: number }): ReactNode => <g transform={`scale(${s})`} data-ort={art} strokeLinecap="round" strokeLinejoin="round"><circle r="3.5" fill={FARBE.creme} />{ORTSBILD[art]}</g>;
const TUERFARBE = { offen: '#6fae4e', bereit: '#6fae4e', zu: '#b58449', frage: FARBE.senf } as const;
/** In der Farbe des Ausgangs, die Gartentore grün. Wo nichts mehr fehlt, leuchtet es hell auf. `frage` steht nur auf der Karte im Eingang: Welche in einer Runde gehen, weiß dort niemand. */
const Tuer = ({ x, z, s, stand, farbe = null }: Punkt & { s: number; farbe?: Ausgangfarbe | null; stand: Kartenlage['ausgaenge'][number]['stand'] | 'frage' }): ReactNode => (
  <g transform={`translate(${x} ${z}) scale(${s})`} data-ausgang={stand}>
    {(stand === 'offen' || stand === 'bereit') && <rect x="-3.7" y="-3.7" width="7.4" height="7.4" rx="1.9" fill={FARBE.creme} stroke={FARBE.tinte} strokeWidth="0.6" />}
    <rect x="-2.6" y="-2.6" width="5.2" height="5.2" rx="1.1" fill={farbe === null ? TUERFARBE[stand] : AUSGANGFARBEN[farbe]} stroke={FARBE.tinte} strokeWidth="0.9" />
    {stand === 'frage' ? <path d="M-1 -0.7A1 0.95 0 1 1 0.5 0.1Q0 0.4 0 0.8M0 1.55V1.56" fill="none" stroke={FARBE.tinte} strokeWidth="0.85" strokeLinecap="round" />
      : <path d={stand === 'offen' ? 'M-1.2 0H1.1M0.2 -1L1.2 0L0.2 1' : 'M-1 -0.1H1V1.2H-1ZM-0.6 -0.2V-0.7a0.6 0.6 0 0 1 1.2 0V-0.2'} fill={stand === 'offen' ? 'none' : FARBE.creme} stroke={FARBE.creme} strokeWidth={stand === 'offen' ? 0.8 : 0.35} />}
  </g>
);
/** Die Schranke am Ende der Autostrecke: gelb wie ihr Schild, und darauf ein Auto von der Seite. */
const Autotor = ({ x, z, s }: Punkt & { s: number }): ReactNode => (
  <g transform={`translate(${x} ${z}) scale(${s})`} data-autotor strokeLinejoin="round">
    <rect x="-3.7" y="-3.7" width="7.4" height="7.4" rx="1.9" fill={FARBE.creme} stroke={FARBE.tinte} strokeWidth="0.6" /><rect x="-2.8" y="-2.8" width="5.6" height="5.6" rx="1.1" fill="#f7bd3c" stroke={FARBE.tinte} strokeWidth="0.9" />
    <path d="M-2 0.8V-0.3L-1 -0.5L-0.5 -1.5H0.8L1.2 -0.5L2 -0.2V0.8Z" fill={FARBE.tinte} /><path d="M-1.1 1V1.01M1.1 1V1.01" stroke={FARBE.tinte} strokeWidth="1.3" strokeLinecap="round" />
  </g>
);
/** Rund und in der Farbe seines Ausgangs, der eckig ist; auf der kleinen Karte ist das Bild darin nur ein Punkt. */
const Fund = ({ x, z, s, art, farbe }: Punkt & { s: number; art: WerkzeugArt; farbe: Ausgangfarbe }): ReactNode => (
  <g transform={`translate(${x} ${z}) scale(${s})`} data-werkzeug={art}><circle r="3.3" fill={AUSGANGFARBEN[farbe]} stroke={FARBE.tinte} strokeWidth="0.8" /><circle r="2.1" fill={FARBE.creme} stroke="none" /><WerkzeugG x={0} y={0} s={0.082} art={art} /></g>
);

/** Die Zeichen einzeln, für die Legende. */
export const ZEICHEN: Record<Eintrag, ReactNode> = {
  orte: <path d="M-3.6 -2.4H3.6V2.8H-3.6ZM-3.6 -0.8H3.6" fill="#cf9f63" stroke={FARBE.tinte} strokeWidth="0.9" strokeLinejoin="round" />,
  schluessel: <Schluessel x={0} z={-0.6} s={1} />,
  ausgaenge: <Tuer x={0} z={0} s={1.2} stand="frage" />,
  sabotage: <Streich x={0} z={0} s={1} bereit />,
  wege: <><path d="M-4.8 0H4.8" stroke={ROHRFARBE} strokeWidth="1.6" strokeDasharray="1.6 0.9" /><circle r="2.7" fill={FARBE.tinte} stroke={NETZFARBEN[0]} strokeWidth="1.5" /></>,
};
/** Wie die Zimmer heißen und wo dafür Platz ist, ohne dass ein Zeichen darauf liegt. */
const ZIMMER = [['schlaf', 19, 19], ['flur', 53, 9], ['wohn', 13, 26.6], ['kueche', 53, 43.6], ['garage', 77.4, 41.6], ['bad', 12.6, 52.4], ['terrarien', 46.4, 55.6], ['wildgarten', 23.4, 72]] as const;
/** Das Zeichen zu einem Ding auf dem Plan. Die Löcher und Öffnungen selbst zeichnet schon der Plan der Wege. */
const Dingbild = memo(function Dingbild({ sorte, art, s, gross }: { sorte: Zeichen; art?: string | undefined; s: number; gross: boolean }): ReactNode {
  switch (sorte) {
    case 'karton': return <g transform={`scale(${gross ? 1.8 : 1.2})`}>{ZEICHEN.orte}</g>;
    case 'ausgang': return art === 'flieger' ? <Fliegermarke s={s * 0.95} x={0} z={0} stand="zu" /> : <Tuer s={s} x={0} z={0} stand="frage" />;
    case 'kasten': return <Schluessel s={s * 0.9} x={0} z={0} />;
    case 'streich': return art === 'eimer' ? <Eimermarke s={s * 0.9} x={0} z={0} /> : <Streich s={s} x={0} z={0} bereit />;
    case 'dach': return <Dach s={s * 0.9} x={0} z={0} />;
    case 'terrarium': return <Tier s={s * 1.15} x={0} z={0} stand="bereit" />;
    case 'ort': return <Ort s={s * 0.9} art={art!} />;
    case 'tor': return art === 'auto' ? <Autotor s={s} x={0} z={0} /> : <Tuer s={s} x={0} z={0} stand="offen" />;
    case 'tunnel': return <circle r="1.5" fill={FARBE.tinte} stroke={FARBE.creme} strokeWidth="0.5" />;
    case 'rohr': return <circle r="1.25" fill={FARBE.creme} stroke={ROHRFARBE} strokeWidth="0.9" />;
  }
});
/** So weit (Bildpunkte) darf der Finger mindestens danebenliegen, wie klein die Karte auch ist. */
const FINGER = 22;
/**
 * Das ganze Haus vor dem Spiel, ohne eine Runde: alles, was immer am selben Ort ist, und wie die Zimmer heißen. Alles zugleich deckt sich gegenseitig zu.
 * Deshalb fehlen darin die Wege in Boden und Wänden, und mit `nur` steht nur da, was zu diesem Eintrag der Legende gehört, dafür größer. Jedes Zeichen lässt sich antippen.
 *
 * `ausschnitt` und `mass`, die Größe der Zeichen, kommen aus kartenzoom.ts. `echt`: Darunter liegt die echte Welt (../kartenwelt.ts), also fehlt alles, was nur gemalt wäre.
 */
export function Hausplan({ nur, gewaehlt, onWahl, ausschnitt, mass, echt }: { nur: Eintrag | null; gewaehlt: string | null; onWahl: (id: string | null) => void; ausschnitt: Flaeche; mass: number; echt: boolean }): ReactNode {
  const s = nur === null ? 0.95 : 1.25;
  const svg = useRef<SVGSVGElement>(null), dinge = kartendinge(nur), zuTipp = (e: MouseEvent): void => {
    // Mit Tasten, Controller oder Vorleser kommt der Druck ohne Ort: Dann gilt das Zeichen selbst.
    const m = e.detail > 0 ? svg.current?.getScreenCTM?.() : null;
    if (m) { onWahl(angetippt(dinge, { x: (e.clientX - m.e) / m.a, z: (e.clientY - m.f) / m.d }, gewaehlt, Math.max(mass, FINGER / (m.a * TIPPNAH)))); return; }
    const id = (e.target as Element).closest('[data-ding]')?.getAttribute('data-ding') ?? null;
    onWahl(id === gewaehlt ? null : id);
  };
  return (
    <svg ref={svg} viewBox={`${ausschnitt.x} ${ausschnitt.z} ${ausschnitt.b} ${ausschnitt.t}`} role="group" aria-label={t('schuhkarton.karte')} style={{ stroke: 'none' }} data-wahl={gewaehlt === null ? undefined : ''} onClick={zuTipp}>
      {!echt && <><Gartenplan /><Wildplan /><Grundriss />{nur === null && <Garagenplan s={s} />}</>}
      {nur === 'wege' && <><Tunnelplan kraeftig s={s} mass={mass} /><Rohrplan kraeftig s={s} mass={mass} /></>}
      {dinge.map((d) => (
        <g key={d.id} transform={`translate(${d.x} ${d.z}) scale(${mass})`} data-ding={d.id} data-zeichen={d.sorte} data-gewaehlt={d.id === gewaehlt || undefined} role="button" tabIndex={0} aria-pressed={d.id === gewaehlt} aria-label={dingtitel(d)}
          onKeyDown={(e) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); onWahl(d.id === gewaehlt ? null : d.id); }}>
          <circle r={d.id === gewaehlt ? 5.4 : TIPPNAH / 2} fill={d.id === gewaehlt ? '#ffd34d' : 'transparent'} stroke={d.id === gewaehlt ? FARBE.tinte : 'none'} strokeWidth="0.9" />
          <Dingbild sorte={d.sorte} art={d.art} s={s} gross={nur !== null} />
        </g>
      ))}
      {/* Über den Zeichen, damit man sie immer lesen kann, aber für den Finger nicht da. */}
      <g pointerEvents="none" fill={FARBE.tinte} stroke={FARBE.creme} strokeWidth="1.1" strokeLinejoin="round" paintOrder="stroke" fontSize="3.8" fontWeight="900" textAnchor="middle">
        {ZIMMER.map(([name, x, z]) => <text key={name} transform={`translate(${x} ${z}) scale(${mass})`}>{t(`schuhkarton.karte.zimmer.${name}`)}</text>)}
      </g>
    </svg>
  );
}

/** Das Haus mit dem Wildgarten, alles bis zu den Toren, oder nur der Wildgarten mit dem Bad. Alle gleich geformt, sonst spränge die Karte in der Höhe. */
const KARTE_HAUS = '-18.2 -5.6 107.8 98', KARTE_WEIT = '-25.4 -20 121 110', KARTE_WILD = '-20.2 36.4 58.8 53.45';

export function Kartenbild({ lage, weg, gross }: { lage: Kartenlage; weg: readonly Punkt[]; gross: boolean }): ReactNode {
  // Auf der großen Karte müssen die Zeichen nicht mehr so viel größer sein als das, was sie zeigen.
  if (lage.stadt && !gross) return <Stadtplan stadt={lage.stadt} ich={lage.ich} andere={lage.andere} />;
  const { ich, draussen } = lage, weit = gross || draussen, nah = !gross && lage.wild, s = gross ? 0.9 : nah ? 0.72 : draussen ? 1.45 : 1.18;
  return (
    <svg viewBox={weit ? KARTE_WEIT : nah ? KARTE_WILD : KARTE_HAUS} aria-hidden="true" style={{ stroke: 'none' }}>
      {(weit || nah) && <Gartenplan />}
      <Wildplan />
      <Grundriss />
      <Tunnelplan kraeftig={gross || lage.unten} s={s} />
      <Rohrplan kraeftig={gross || lage.rohr} s={s} />
      <Stadtzeichen s={s} />
      {weg.length > 0 && <path d={`M${[ich, ...weg].map((p) => `${p.x} ${p.z}`).join('L')}`} fill="none" stroke={FARBE.pflaume} strokeWidth={gross ? 0.9 : 1.3} strokeDasharray={gross ? '1.6 1.3' : '2.2 1.8'} strokeLinejoin="round" />}
      {lage.ausgaenge.map(({ nr, stand, farbe }) => <Tuer key={nr} s={s} x={DURCHGAENGE[nr]!.a.x} z={DURCHGAENGE[nr]!.a.z} stand={stand} farbe={farbe} />)}
      {lage.ritt.map(({ nr, ort, farbe }) => <Tuer key={`ritt${nr}`} s={s} x={ort.x} z={ort.z} stand="offen" farbe={farbe} />)}
      <Garagenplan s={s} />
      {!draussen && lage.streiche.map(({ nr, bereit }) => <Streich key={nr} s={s} x={STREICHE[nr]!.x} z={STREICHE[nr]!.z} bereit={bereit} />)}
      {!draussen && lage.kreatur && <Tier s={s * (lage.kreatur.stand === 'bereit' ? 1.1 : 1)} {...lage.kreatur} />}
      {!lage.alle && lage.kaesten.map((nr) => <Schluessel key={nr} s={s} {...kastenplatz(KAESTEN[nr]!)} />)}
      {draussen && GARTENTORE.map((t) => { const { x, z } = tormitte(t); return <Tuer key={`tor${t.nr}`} s={s} x={x} z={z} stand="offen" />; })}
      {draussen && <Autotor s={s * 0.9} {...tormitte(AUTOTOR)} />}
      {lage.flitzer && <Auto s={s * 1.1} {...lage.flitzer} />}
      {!draussen && lage.werkzeuge.map((w) => <Fund key={w.art} s={s} {...w} />)}
      {lage.gummi && <Gummimarke s={s} />}
      {lage.flieger && <Fliegermarke s={s} {...lage.flieger} />}
      {lage.andere.map((a) => (
        <g key={a.id} transform={`translate(${a.x} ${a.z}) scale(${s})`} data-karton={a.karton || undefined}>
          <circle r="1.9" fill={SKINFARBE[a.skin]} stroke={FARBE.tinte} strokeWidth="0.9" />
        </g>
      ))}
      <path data-ich transform={`translate(${ich.x} ${ich.z}) rotate(${ich.grad}) scale(${s})`} d="M0 -4.4L3.4 3.2L0 1.5L-3.4 3.2Z" fill={SKINFARBE[ich.skin]} stroke={FARBE.creme} strokeWidth="2.6" strokeLinejoin="round" paintOrder="stroke" />
      <path transform={`translate(${ich.x} ${ich.z}) rotate(${ich.grad}) scale(${s})`} d="M0 -4.4L3.4 3.2L0 1.5L-3.4 3.2Z" fill="none" stroke={FARBE.tinte} strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

/** Zehnmal in der Sekunde: Auf dieser Größe ist ein Schritt kaum einen Punkt weit. */
const TAKT_MS = 100;

export function Minikarte({ quelle, ziel, gross, onGross }: { quelle: Spielquelle; ziel: Ziel | null; gross: boolean; onGross: () => void }): ReactNode {
  const [bild, setBild] = useState<Kartenlage | null>(null);
  useEffect(() => {
    let zuletzt = '';
    const lies = (): void => {
      const s = quelle.sicht(), lage = s && kartenlage(s, quelle.blick().gier);
      if (!s || !lage) return;
      const text = JSON.stringify(lage);
      if (text !== zuletzt) { zuletzt = text; setBild(lage); }
    };
    lies();
    const uhr = setInterval(lies, TAKT_MS);
    return () => clearInterval(uhr);
  }, [quelle]);
  if (!bild) return null;
  return (
    <button type="button" className="skj-karte" data-gross={gross || undefined} aria-expanded={gross} aria-label={t('schuhkarton.jagd.karte')} {...beimDruck(onGross)}>
      <Kartenbild lage={bild} weg={ziel?.weg ?? []} gross={gross} /><Tastenzeichen griff="karte" />
      {/* Die ganze Karte ist der Knopf. Das Kreuz sagt nur, dass man sie so wieder los wird. */}
      {gross && <span className="skj-kartenkreuz" data-kreuz><Symbol art="zu" /></span>}
    </button>
  );
}
