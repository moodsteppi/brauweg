import { LINKS, OBEN, RECHTS, UNTEN, type GelaendeArt, streuung } from './gelaendeart';

/**
 * Das Gelaende eines Feldes, gezeichnet (E6 der Ueberarbeitung vom
 * 06.12.2026).
 *
 * Bis dahin war der Berg ein grauer Kasten mit einem Kegel darauf und das
 * Wasser eine blaue Flaeche mit einem Strich. Jetzt nach dem Vorbild flacher
 * Kachelkarten (Brettspiel-Plaettchen, Polytopia, Dorfromantik): wenige
 * Flaechen, EINE Lichtrichtung (von links oben), keine Verlaeufe, kein
 * Gluehen, keine Umrisslinien. Genau das sind die Merkmale, an denen man
 * zusammengeklickte Spielgrafik erkennt — Verlauf auf allem, Schein um alles,
 * jedes Feld derselbe Stempel. Deshalb hier: feste Toene, Streuung je Platz
 * (`streuung`), und das Wasser weiss, wo Land ist (`ufer`).
 *
 * SVG im Feld statt Bilddatei: Es skaliert mit der Karte, kostet keinen
 * Abruf, und es gibt nichts, was als weisser Kasten fehlen koennte.
 *
 * Die Bergtoene muessen zu BERG in scripts/eiland-banner-zeichnen.py passen.
 */
export function Gelaende({
  art,
  platz,
  ufer = 0,
  fluss = 0,
  bruecke = false,
}: {
  art: GelaendeArt;
  /** Fuer die Streuung — gleiche Platznummer, gleiche Zeichnung. */
  platz: number;
  /** Wasser: Seiten mit Land daneben (Bits aus gelaendeart.ts). */
  ufer?: number;
  /** Fluss: Seiten, zu denen das Band weiterlaeuft (Bits aus gelaendeart.ts). */
  fluss?: number;
  /** Auf dem Flussfeld steht eine Bruecke. */
  bruecke?: boolean;
}): React.JSX.Element | null {
  if (art === 'gras') return null;
  return (
    <svg className="ei-gelaende" viewBox="0 0 24 24" preserveAspectRatio="none" aria-hidden="true">
      {art === 'berg' && <Berg form={streuung(platz, 3)} />}
      {art === 'wasser' && <Wasser ufer={ufer} welle={streuung(platz, 4)} />}
      {art === 'fluss' && <Fluss richtungen={fluss} bruecke={bruecke} />}
    </svg>
  );
}

/** Licht von links oben: linke Flanke hell, rechte dunkel, Schnee obenauf. */
const FELS_HELL = '#a39684';
const FELS_DUNKEL = '#786c5f';
const FELS_HINTEN_HELL = '#958a7b';
const FELS_HINTEN_DUNKEL = '#6c6256';
const SCHNEE = '#f5f2ea';

function Gipfel({
  x,
  spitze,
  breite,
  hell,
  dunkel,
}: {
  x: number;
  spitze: number;
  breite: number;
  hell: string;
  dunkel: string;
}): React.JSX.Element {
  const fuss = 21.6;
  // Die Schneekappe reicht ein Viertel der Hoehe herab, mit gezackter Unterkante.
  const kappe = (fuss - spitze) * 0.27;
  const k = (kappe / (fuss - spitze)) * breite;
  return (
    <>
      <path d={`M${x - breite} ${fuss}L${x} ${spitze}V${fuss}Z`} fill={hell} />
      <path d={`M${x} ${spitze}L${x + breite} ${fuss}H${x}Z`} fill={dunkel} />
      <path
        d={`M${x} ${spitze}L${x - k} ${spitze + kappe}L${x - k * 0.45} ${spitze + kappe * 0.8}L${x} ${spitze + kappe * 1.15}L${x + k * 0.5} ${spitze + kappe * 0.78}L${x + k} ${spitze + kappe}Z`}
        fill={SCHNEE}
      />
    </>
  );
}

/**
 * Drei Formen, damit ein Gebirgszug nicht aus Stempeln besteht: ein Gipfel,
 * ein Doppelgipfel, ein Gipfel mit Vorhuegel.
 */
function Berg({ form }: { form: number }): React.JSX.Element {
  return (
    <>
      {/* Schlagschatten am Fuss, damit der Berg auf der Wiese steht statt schwebt. */}
      <ellipse cx="12.3" cy="21.7" rx="11" ry="1.7" fill="#000" fillOpacity=".13" />
      {form === 1 ? (
        <>
          <Gipfel x={16.4} spitze={6.6} breite={7.4} hell={FELS_HINTEN_HELL} dunkel={FELS_HINTEN_DUNKEL} />
          <Gipfel x={9.2} spitze={2.6} breite={8.6} hell={FELS_HELL} dunkel={FELS_DUNKEL} />
        </>
      ) : form === 2 ? (
        <>
          <Gipfel x={13.4} spitze={2.4} breite={9.6} hell={FELS_HELL} dunkel={FELS_DUNKEL} />
          {/* Vorhuegel ohne Schnee: ein grauer Buckel im Vordergrund. */}
          <path d="M1.2 21.6Q5.4 13.2 10 21.6Z" fill={FELS_HINTEN_DUNKEL} />
        </>
      ) : (
        <Gipfel x={12} spitze={2.2} breite={10.4} hell={FELS_HELL} dunkel={FELS_DUNKEL} />
      )}
    </>
  );
}

const FLACHWASSER = '#8ec5df';
const SAND = '#e7d9a7';
const WELLE = '#ffffff';

/**
 * Wasser: Flachwasser und ein Sandsaum, wo Land angrenzt, dazu zwei kurze
 * Wellen an einer je Platz anderen Stelle. Die Grundfarbe kommt aus dem
 * Stylesheet (`.ei-feld[data-art='wasser']`).
 */
function Wasser({ ufer, welle }: { ufer: number; welle: number }): React.JSX.Element {
  const seiten: [number, (d: number) => { x: number; y: number; w: number; h: number }][] = [
    [OBEN, (d) => ({ x: 0, y: 0, w: 24, h: d })],
    [RECHTS, (d) => ({ x: 24 - d, y: 0, w: d, h: 24 })],
    [UNTEN, (d) => ({ x: 0, y: 24 - d, w: 24, h: d })],
    [LINKS, (d) => ({ x: 0, y: 0, w: d, h: 24 })],
  ];
  const lagen = [
    [4.5, 8, 12, 16.5],
    [11, 6.5, 5, 15],
    [6, 14, 12.5, 7],
    [12.5, 15.5, 4, 9],
  ][welle]!;
  return (
    <>
      {seiten.map(([bit, rechteck]) =>
        ufer & bit ? <rect key={`f${bit}`} {...flaeche(rechteck(4.2))} fill={FLACHWASSER} /> : null,
      )}
      {seiten.map(([bit, rechteck]) =>
        ufer & bit ? <rect key={`s${bit}`} {...flaeche(rechteck(1.5))} fill={SAND} /> : null,
      )}
      <path
        d={`M${lagen[0]} ${lagen[1]}q1.6-1.3 3.2 0t3.2 0M${lagen[2]} ${lagen[3]}q1.4-1.1 2.8 0t2.8 0`}
        fill="none"
        stroke={WELLE}
        strokeOpacity=".5"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </>
  );
}

function flaeche(r: { x: number; y: number; w: number; h: number }): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  return { x: r.x, y: r.y, width: r.w, height: r.h };
}

const FLUSS_WASSER = '#6aa7cf';
const FLUSS_UFER = 'rgba(40, 60, 20, 0.22)';
const HOLZ = '#a7784a';
const HOLZ_DUNKEL = '#6d4a2b';

const STEIN = '#8c8273';

/**
 * Wie die Bruecke liegt, als Drehung der waagrechten Grundform in Grad.
 *
 * Sie fuehrt immer QUER ueber den Lauf, von Ufer zu Ufer:
 * - gerader Lauf oben–unten: waagrecht (0), links–rechts: senkrecht (90);
 * - am Knick diagonal ueber die Biegung, von der Innen- zur Aussenecke.
 *   Bis zum 06.12.2026 lag sie dort waagrecht und endete mit einem Ende
 *   mitten im abgehenden Arm — eine Bruecke, die ins Wasser fuehrt. Ueber
 *   das gerade Stueck eines Arms gelegt passte sie nicht aufs Feld: Der Arm
 *   ist nur halb so lang wie die Bruecke.
 * - Quelle (ein Arm) wie der gerade Lauf in dessen Richtung.
 * - Gabelung (drei, vier Arme): quer zum durchgehenden Lauf. Sauber geht
 *   es dort nicht; die Karte legt den Fluss als einen Lauf ohne Abzweig.
 */
export function brueckenlage(richtungen: number): 0 | 90 | 45 | -45 {
  const senkrecht = (richtungen & (OBEN | UNTEN)) !== 0;
  const waagrecht = (richtungen & (LINKS | RECHTS)) !== 0;
  if (senkrecht && waagrecht && anzahlBits(richtungen) === 2) {
    // Biegung oben–rechts oder unten–links: von links unten nach rechts oben.
    return richtungen === (OBEN | RECHTS) || richtungen === (UNTEN | LINKS) ? -45 : 45;
  }
  // Durchgehend links–rechts (gerade oder mit Abzweig nach einer Seite).
  const durchWaagrecht = (richtungen & (LINKS | RECHTS)) === (LINKS | RECHTS);
  const durchSenkrecht = (richtungen & (OBEN | UNTEN)) === (OBEN | UNTEN);
  if (waagrecht && (!senkrecht || (durchWaagrecht && !durchSenkrecht))) return 90;
  return 0;
}

function anzahlBits(n: number): number {
  let k = 0;
  for (let m = n; m > 0; m >>= 1) k += m & 1;
  return k;
}

/**
 * Ein Fluss: ein Band von der Mitte zu jeder Seite, zu der er weiterlaeuft.
 * Weil jedes Nachbarfeld sein Band bis an dieselbe Kante zieht, schliessen
 * die Stuecke ueber die Fuge hinweg zu einem Lauf. Ohne Richtung (eine
 * einzelne Flussstelle) bleibt ein kleiner Weiher.
 */
function Fluss({ richtungen, bruecke }: { richtungen: number; bruecke: boolean }): React.JSX.Element {
  const arme = (breite: number): React.JSX.Element[] => {
    const h = breite / 2;
    const stuecke: React.JSX.Element[] = [];
    if (richtungen & OBEN) stuecke.push(<rect key="o" x={12 - h} y={-1} width={breite} height={13} />);
    if (richtungen & RECHTS) stuecke.push(<rect key="r" x={12} y={12 - h} width={13} height={breite} />);
    if (richtungen & UNTEN) stuecke.push(<rect key="u" x={12 - h} y={12} width={breite} height={13} />);
    if (richtungen & LINKS) stuecke.push(<rect key="l" x={-1} y={12 - h} width={13} height={breite} />);
    return stuecke;
  };
  const weiher = richtungen === 0;
  const lage = brueckenlage(richtungen);
  return (
    <>
      <g fill={FLUSS_UFER}>
        {arme(8.4)}
        <circle cx="12" cy="12" r={weiher ? 6.4 : 4.2} />
      </g>
      <g fill={FLUSS_WASSER}>
        {arme(6)}
        <circle cx="12" cy="12" r={weiher ? 5.2 : 3} />
      </g>
      {bruecke && (
        <g transform={lage === 0 ? undefined : `rotate(${lage} 12 12)`}>
          {/* Widerlager: ein Steinsockel an jedem Ufer, damit die Bruecke
              sichtbar AUFLIEGT statt ueber dem Gras zu schweben. */}
          <rect x="2.9" y="8.2" width="2.6" height="7.6" rx="0.6" fill={STEIN} />
          <rect x="18.5" y="8.2" width="2.6" height="7.6" rx="0.6" fill={STEIN} />
          <rect x="4.2" y="8.6" width="15.6" height="6.8" rx="0.8" fill={HOLZ} />
          {/* Bohlen: drei Fugen quer zur Fahrbahn. */}
          <path d="M8 8.6v6.8M12 8.6v6.8M16 8.6v6.8" stroke={HOLZ_DUNKEL} strokeOpacity=".55" strokeWidth=".7" />
          {/* Gelaender oben und unten. */}
          <rect x="3.6" y="7.6" width="16.8" height="1.4" rx="0.7" fill={HOLZ_DUNKEL} />
          <rect x="3.6" y="15" width="16.8" height="1.4" rx="0.7" fill={HOLZ_DUNKEL} />
        </g>
      )}
    </>
  );
}
