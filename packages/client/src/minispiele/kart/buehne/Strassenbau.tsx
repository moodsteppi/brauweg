/**
 * Die gebaute Strecke (Strecke 2.0): Fahrbahn je Belag, Randsteine,
 * Grasstreifen, Stützmauern unter erhöhten Stücken, Tunnel mit Decke und
 * Fackeln, Wehrgang mit Zinnen, Brücken mit Geländer und Pfeilern, die
 * Scheune über der Abkürzung, Wasser, Startbogen, Turbofelder, Schanzen und
 * Aufwind.
 *
 * Alles wird einmal gebaut (useMemo) und ist danach still — bis auf die
 * Pfeile der Turbofelder, das Wasser und den Aufwind.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  type InstancedMesh,
  Matrix4,
  PlaneGeometry,
  type Points,
  Quaternion,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  type Texture,
  Vector3,
} from 'three';

import { Stoff, useGemalt, useKacheln, weltUV } from '../../golf/neu/stoffe';
import { schanzenMass, WAND } from '../physik';
import { type Abtastung, type Strecke, belagVon, hatFahrbahn, ortAufWeg, randVon } from '../strecke';
import { maulVon } from './maul';
import { KURS } from './gemeinsam';
import { einfaerben, Gelaendeboden, gelaendeVon, grasStoff as grasStoffVon } from './Gelaende';
import { band, hoeheBei, type Linie, reihe, satteldach, wand } from './geometrie';
import { eigeneWelt, istWolke, umfeldVon } from './wolke';

const MIT_GRAS = (q: Abtastung) => randVon(q.art).gras;
/** Wie weit der Grasstreifen (bzw. Pflaster am Platz) neben der Fahrbahn reicht. */
const STREIFEN = WAND + 1.4;
const TUNNEL_HOCH = 5.2;
/** Torgang der Wolkenburg: so hoch wie die Thronhalle dahinter (12), knapp darunter. */
const TOR_HOCH = 11;
/** Ton auf der Mauerkachel im Burghof: der warme Sandstein des Torhauses statt grauer Ziegel. */
const SANDSTEIN = '#f2bd8c';
/** Wolkenburg: der helle Stein der Thronhalle (Wolkenwelt) — der graue Tunnel stand wie ein Fremdkörper im Schloss. */
const WOLKENSTEIN = '#f6d3bd';

function useEntsorgen(geos: readonly BufferGeometry[]): void {
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);
}

/** Viele gleiche Kästen als eine Schar (Zinnen, Pfeiler, Pfosten, Fackeln). */
function Kastenschar({ orte, farbe, map, leuchten }: { orte: readonly { x: number; y: number; z: number; sx: number; sy: number; sz: number; dreh: number }[]; farbe: string; map?: Texture | null; leuchten?: string }): React.JSX.Element | null {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new BoxGeometry(1, 1, 1), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new Matrix4();
    const q = new Quaternion();
    const achse = new Vector3(0, 1, 0);
    orte.forEach((o, i) => {
      q.setFromAxisAngle(achse, o.dreh);
      mat.compose(new Vector3(o.x, o.y, o.z), q, new Vector3(o.sx, o.sy, o.sz));
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [orte]);
  if (orte.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[geo, undefined, orte.length]} castShadow receiveShadow>
      <meshStandardMaterial key={map ? 'bild' : 'farbe'} color={farbe} map={map ?? undefined} roughness={0.85} emissive={leuchten ?? '#000000'} emissiveIntensity={leuchten ? 1.4 : 0} />
    </instancedMesh>
  );
}

/**
 * Wolkeninsel: Wo endet die Turmmauer der Wendel nach unten? Normal auf dem Burghof (Rasen 5,4). Läuft die Wendel
 * aber über eine andere Fahrbahn, endet die Mauer auf deren Dach bzw. über der Kopfhöhe. Die obere Wendel
 * zieht quer über das Ende der Thronhalle, und ihre Mauer stand bis zum Boden als runde Ziegelwand mitten in
 * der Halle auf dem Läufer (Robin, 07.12.2026).
 */
function mauerFuss(strecke: Strecke, q: Abtastung, quer: number): number {
  const x = q.x - q.tz * quer;
  const z = q.z + q.tx * quer;
  const p = strecke.proben;
  let fuss = 5.3;
  for (let i = 0; i < p.length; i += 2) {
    const r = p[i]!;
    if (r.y > q.y - 3) continue;
    // Thronhalle: Dach bei 12,6 über dem Boden, so breit wie die Außenwände (halb + 3). Tunnel: Kasten. Sonst Kopfhöhe.
    const rand = r.art === 'burg' ? r.halb + 3.2 : r.art === 'tunnel' ? r.halb + 1.1 : r.halb + 0.6;
    if ((r.x - x) ** 2 + (r.z - z) ** 2 > rand * rand) continue;
    const hoehe = r.art === 'burg' ? 12.7 : r.art === 'tunnel' ? TUNNEL_HOCH + 0.4 : 4.5;
    fuss = Math.max(fuss, Math.min(q.y - 0.5, r.y + hoehe));
  }
  return fuss;
}

/** Liegt unter (x, z) auf Höhe < y eine andere Fahrbahn? Dann kein Pfeiler dorthin. */
function strasseDarunter(strecke: Strecke, x: number, z: number, y: number): boolean {
  const p = strecke.proben;
  for (let i = 0; i < p.length; i += 3) {
    const q = p[i]!;
    if (q.y > y - 3) continue;
    if ((q.x - x) ** 2 + (q.z - z) ** 2 < (q.halb + 2.5) ** 2) return true;
  }
  return false;
}

export function Strassenbau({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['platz', 'umland', 'bande', 'mauer', 'sand', 'dach', 'wasser']);
  // Wolkeninsel: Unter der Fahrbahn liegt kein Boden bei 0, sondern der Inselkörper (Wolkenwelt).
  // Wände enden deshalb knapp unter der Fahrbahn statt bei −0,5 — sonst hingen sie aus der Insel heraus.
  const wolke = istWolke(strecke);
  // Piratenbucht ebenso: Der Inselboden folgt der Fahrbahn, Wände enden knapp darunter.
  const eigen = eigeneWelt(strecke);
  const tief = useMemo(() => (eigen ? (q: Abtastung) => q.y - 3 : () => -0.5), [eigen]);
  const umfeld = useMemo(() => umfeldVon(strecke), [strecke]);
  // Der Heckengang im Garten kommt aus der Wolkenwelt (Heckenbögen), nicht aus Stein. In der Bucht tragen
  // Hafentor und Höhlengang (Buchtwelt) die Tunnel: Die Steinkästen sahen dort aus wie „eine Hochwand und
  // eine Querwand drüber“ (Robin, 07.12.2026).
  // Im Bergwerk ebenso seit dem 07.12.2026: Stollenstücke und Stolleneingänge (Bergwelt).
  // Auf Sofies Hof baut die Hofwelt Heuboden, Remise und Stall selbst (Wände, Balken, Dach): Die Holzkästen der
  // Burghof-Scheune sind 5,2 hoch — durch den Stall fiele man aus der Heuluke mitten durch ihr Dach.
  const hof = strecke.plan.welt === 'hof';
  // Am Weihnachtsmarkt sind die Tunnel Lebkuchenhaus und Stadttor (Marktwelt), keine Steinkästen.
  // In Göttingen ist der Tunnel der Abkürzung das Palmenhaus des Botanischen Gartens (Goettingenwelt).
  const goettingen = strecke.plan.welt === 'goettingen';
  const berg = strecke.plan.welt === 'berg';
  const gletscher = strecke.plan.welt === 'gletscher';
  // Am Eisberg baut die Gletscherwelt die Kristallhöhle um den Tunnel.
  const bucht = strecke.plan.welt === 'bucht' || strecke.plan.welt === 'berg' || hof || strecke.plan.welt === 'markt' || strecke.plan.welt === 'gletscher' || goettingen;
  // Wolkeninsel: Im Garten tragen Heckenbögen den Gang, in der Ruine Torbögen (Wolkenwelt) — kein Steinkasten.
  const steinTunnel = useMemo(() => (q: Abtastung) => !(wolke && (umfeld(q) === 'garten' || umfeld(q) === 'ruine')) && !bucht, [wolke, umfeld, bucht]);
  // Der Torgang der Wolkenburg so hoch wie das Torhaus: Mit 5,2 lag seine Decke als Platte quer im großen Tor, und
  // man fuhr unter einer „Trennung in der großen Tür“ durch (Robin, 08.12.2026).
  const hochVon = useMemo(() => (q: Abtastung) => (wolke && q.art === 'tunnel' && umfeld(q) === 'bruecke' ? TOR_HOCH : TUNNEL_HOCH), [wolke, umfeld]);
  // Burghof: Torhaus und Halle sind von außen warmer Sandstein mit Holzbalken. Innen standen graue Ziegel unter
  // einer dunklen Decke — „das innere Tor passt überhaupt nicht zu dem, was man außen sieht“ (Robin, 07.12.2026).
  // Innen deshalb derselbe Sandstein, eine Bohlendecke und Balkenjoche wie am Torhaus.
  const burg = !wolke && !bucht;
  // Auf der Zunge und im Rachen des Totenkopfs ist das Modell selbst der Boden (maul.ts).
  const maul = useMemo(() => maulVon(strecke), [strecke]);
  const ohneBelag = useMemo(
    () => (q: Abtastung) => maul !== null && q.s >= maul.von && q.s <= maul.bis && Math.hypot(q.x - maul.x, q.z - maul.z) < maul.mass * 1.5,
    [maul],
  );
  const haupt: Linie = useMemo(() => ({ proben: strecke.proben, ring: true, laenge: strecke.laenge }), [strecke]);
  const neben: Linie[] = useMemo(() => strecke.nebenwege.map((nw) => ({ proben: nw.proben, ring: false, laenge: nw.laenge })), [strecke]);
  const alle = useMemo(() => [haupt, ...neben], [haupt, neben]);

  /* --- Fahrbahn je Belag --- */
  const belaege = useMemo(() => {
    // In Tunnel und Scheune reicht der Boden bis unter die Wände (sie stehen bei halb + 0,5):
    // Sonst blieb dazwischen ein Spalt, durch den unten die Wiese grün durchschien (Robin, 06.12.).
    const rand = (q: Abtastung) => (q.art === 'tunnel' || q.art === 'scheune' ? 0.95 : 0);
    // Die Kante (Heuluke auf Sofies Hof) ist ein Sprung: Die Karts fliegen dort, die Bahn fällt unter ihnen um 6.
    // Als Band gezeichnet war das eine graue Rutsche mitten im Stall und ein Kiesstreifen quer auf dem Stallboden
    // (Robin, 08.12.2026: „von ganz vielen Winkeln komisch“). Ohne Band sieht man durch die offene Luke hinunter.
    // Bergwerk: Im Stollen lag dasselbe Steinpflaster wie im Dorf (Rundgang 09.12.2026: „Mine eintönig“). Dort
    // ist der Boden gestampfte Erde, und ein Grubengleis läuft mit (`teile.gleise`). Nur das Bild; die Physik
    // kennt den Belag ohnehin nicht.
    // Eisberg: In der Kristallhöhle lag rotes Pflaster (Rundgang 09.12.2026) — den Boden aus blankem Eis legt dort
    // die Gletscherwelt, `eis` zeichnet der Strassenbau nicht.
    const bild = (q: Abtastung): string => (q.art === 'tunnel' ? (berg ? 'erde' : gletscher ? 'eis' : belagVon(q.art)) : belagVon(q.art));
    const mach = (b: string) =>
      alle.map((l) =>
        band(l, { von: (q) => -(q.halb + rand(q)), bis: (q) => q.halb + rand(q), heben: 0.03, nimm: (q) => hatFahrbahn(q.art) && q.art !== 'kante' && bild(q) === b && !ohneBelag(q), uvQuer: 4, uvLaengs: 4 }),
      );
    return { pflaster: mach('pflaster'), stein: mach('stein'), holz: mach('holz'), erde: mach('erde'), kies: mach('kies'), sand: mach('sand') };
  }, [alle, ohneBelag, berg, gletscher]);
  /* --- Regenbogen: eigenes Band, damit die Farbstreifen genau von Kante zu Kante laufen --- */
  const regenbogen = useMemo(() => {
    const nimm = (q: Abtastung) => q.art === 'regenbogen';
    return {
      bahn: band(haupt, { von: (q) => -q.halb, bis: (q) => q.halb, heben: 0.03, nimm, uvQuer: 13, uvLaengs: 40 }),
      // Leuchtende Säume: Ohne Geländer muss man die Kante trotzdem sehen.
      saum: [-1, 1].map((s) => band(haupt, { von: (q) => s * q.halb, bis: (q) => s * (q.halb + 0.45), heben: 0.05, nimm, uvQuer: 1, uvLaengs: 4 })),
      kante: [-1, 1].map((s) => wand(haupt, { quer: (q) => s * (q.halb + 0.45), unten: (q) => q.y - 0.7, oben: (q) => q.y + 0.05, nimm, uvLaengs: 4, uvHoch: 1 })),
    };
  }, [haupt]);
  useEntsorgen(useMemo(() => [regenbogen.bahn, ...regenbogen.saum, ...regenbogen.kante], [regenbogen]));
  const farben = useGemalt(64, 4, (g) => {
    const streifen = ['#ff5d6c', '#ff9f4a', '#ffe15a', '#6fdc7c', '#58b6ff', '#7c7cff', '#c47cff'];
    streifen.forEach((f, i) => {
      g.fillStyle = f;
      g.fillRect(Math.round((i * 64) / 7), 0, Math.ceil(64 / 7) + 1, 4);
    });
  });
  useEffect(() => {
    farben.wrapS = RepeatWrapping;
    // Das Band läuft quer von −0,5 bis +0,5 (uvQuer = Breite): um eine halbe Kachel schieben.
    farben.offset.x = 0.5;
    farben.needsUpdate = true;
  }, [farben]);
  useEntsorgen(useMemo(() => Object.values(belaege).flat(), [belaege]));

  /* --- Randsteine, Grasstreifen, Stützmauern (Feld, Platz, Weg) --- */
  const rand = useMemo(() => {
    const seiten = [-1, 1] as const;
    // In einer eigenen Welt bringt der Boden den Seitenstreifen selbst mit (Sand am Strand, Erde im Dschungel).
    const nimmGras = (q: Abtastung) => MIT_GRAS(q) && q.art !== 'platz' && !eigen;
    return {
      steine: seiten.map((s) =>
        // Auf dem Eis (Weihnachtsmarkt) kein rot-weißer Randstein: Die Eisfläche der Marktwelt reicht über die Fahrbahn hinaus.
        // Auf der Schneepiste (Eisberg) ebenso: Dort säumt sie ein Schneewall der Gletscherwelt.
        band(haupt, { von: (q) => s * q.halb, bis: (q) => s * (q.halb + 0.9), heben: 0.05, nimm: (q) => MIT_GRAS(q) && q.art !== 'eis' && q.art !== 'schnee' && !ohneBelag(q), uvQuer: 1, uvLaengs: 2 }),
      ),
      gras: seiten.map((s) =>
        einfaerben(
          band(haupt, { von: (q) => s * (q.halb + 0.9), bis: (q) => s * (q.halb + STREIFEN), heben: 0.01, nimm: nimmGras, uvQuer: 7, uvLaengs: 7 }),
          gelaendeVon(strecke),
        ),
      ),
      platz: seiten.map((s) =>
        band(haupt, { von: (q) => s * (q.halb + 0.9), bis: (q) => s * (q.halb + STREIFEN), heben: 0.02, nimm: (q) => q.art === 'platz', uvQuer: 4, uvLaengs: 4 }),
      ),
      stuetz: seiten.map((s) =>
        wand(haupt, {
          quer: (q) => s * (q.halb + STREIFEN),
          unten: () => -0.5,
          oben: (q) => hoeheBei(q, s * (q.halb + STREIFEN)) + 0.02,
          nimm: (q) => MIT_GRAS(q) && q.y > 0.25 && !eigen,
          uvLaengs: 4,
          uvHoch: 4,
        }),
      ),
    };
  }, [haupt, strecke, eigen, ohneBelag]);
  useEntsorgen(useMemo(() => [...rand.steine, ...rand.gras, ...rand.platz, ...rand.stuetz], [rand]));

  /* --- Gasse: Gehsteig bis zur Häuserwand --- */
  const gasse = useMemo(
    () =>
      [-1, 1].map((s) =>
        band(haupt, { von: (q) => s * q.halb, bis: (q) => s * (q.halb + 1.6), heben: 0.06, nimm: (q) => q.art === 'gasse', uvQuer: 2, uvLaengs: 2 }),
      ),
    [haupt],
  );
  useEntsorgen(gasse);

  /* --- Tunnel und Scheune: Wände innen und außen, Decke --- */
  const tunnel = useMemo(() => {
    const mach = (art: 'tunnel' | 'scheune') => {
      const geos: BufferGeometry[] = [];
      for (const l of alle) {
        for (const s of [-1, 1]) {
          const quer = (q: Abtastung) => s * (q.halb + 0.5);
          const nimm = (q: Abtastung) => q.art === art && steinTunnel(q);
          // Innen bis 1,5 unter die Fahrbahn: Mit q.y − 0,1 blieb am Burghof-Tunnel vor der Brücke unten ein Spalt,
          // durch den man Wiese und Kisten 6 tiefer sah (Robin, 08.12.2026: „der Riss“).
          geos.push(
            wand(l, { quer, unten: (q) => q.y - 1.5, oben: (q) => q.y + hochVon(q), nimm, uvLaengs: 4, uvHoch: 4, nachInnen: true }),
            wand(l, { quer: (q) => s * (q.halb + 0.9), unten: tief, oben: (q) => q.y + hochVon(q) + 0.3, nimm, uvLaengs: 4, uvHoch: 4 }),
          );
        }
      }
      return geos;
    };
    const decke = [TUNNEL_HOCH, TOR_HOCH].flatMap((h) =>
      alle.map((l) => band(l, { von: (q) => -(q.halb + 1), bis: (q) => q.halb + 1, heben: h, nimm: (q) => q.art === 'tunnel' && steinTunnel(q) && hochVon(q) === h, uvQuer: 4, uvLaengs: 4 })),
    );
    // Burghof: Von außen waren Torgang und Rittersaal flache Kästen — mit der hohen Mauer dahinter sah das aus wie
    // „aufgestellte Wände“ (Robin, 07.12.2026). Ein Ziegel-Satteldach macht daraus Gebäude.
    const dach = burg
      ? alle.map((l) =>
          satteldach(l, { nimm: (q) => q.art === 'tunnel' && steinTunnel(q), breite: (q) => q.halb + 1.6, unten: (q) => q.y + TUNNEL_HOCH + 0.25, neigung: 0.55, uv: 4 }),
        )
      : [];
    return { stein: mach('tunnel'), holz: mach('scheune'), decke, dach };
  }, [alle, steinTunnel, hochVon, tief, burg]);
  useEntsorgen(useMemo(() => [...tunnel.stein, ...tunnel.holz, ...tunnel.decke, ...tunnel.dach], [tunnel]));

  /* --- Mauerkrone: Mauer bis zum Boden; Brücke: Seitenbalken --- */
  const mauer = useMemo(
    () =>
      [-1, 1].flatMap((s) => [
        // Auf der Wolkeninsel reicht die Turmmauer bis auf den Burghof (Insel bei 5,9), nicht bis 0 — über der
        // Thronhalle nur bis auf deren Dach (mauerFuss).
        wand(haupt, { quer: (q) => s * (q.halb + 0.35), unten: wolke ? (q) => mauerFuss(strecke, q, s * (q.halb + 0.35)) : () => -0.5, oben: (q) => q.y + 0.05, nimm: (q) => q.art === 'mauer', uvLaengs: 5, uvHoch: 5 }),
        wand(haupt, { quer: (q) => s * (q.halb + 0.3), unten: (q) => q.y - 0.9, oben: (q) => q.y + 0.05, nimm: (q) => q.art === 'bruecke', uvLaengs: 3, uvHoch: 3 }),
        // Handlauf des Geländers, von beiden Seiten sichtbar.
        wand(haupt, { quer: (q) => s * (q.halb + 0.3), unten: (q) => q.y + 0.85, oben: (q) => q.y + 1.05, nimm: (q) => q.art === 'bruecke', uvLaengs: 3, uvHoch: 3 }),
      ]),
    [haupt, wolke, strecke],
  );
  useEntsorgen(mauer);
  const bruckenBoden = useMemo(
    () => [band(haupt, { von: (q) => q.halb + 0.3, bis: (q) => -(q.halb + 0.3), heben: -0.9, nimm: (q) => q.art === 'bruecke', uvQuer: 3, uvLaengs: 3 })],
    [haupt],
  );
  // Wolkeninsel: Die obere Turm-Wendel überspannt die untere Auffahrt. Von unten war ihre Fahrbahn unsichtbar
  // (das Band zeigt nur nach oben) und die Mauer nur außen gezeichnet — man sah Zinnen im Himmel schweben und
  // einen „Riss in der Wand“ (Robin, 07.12.2026, zweimal gemeldet). Eine Unterseite schließt die Rampe.
  const mauerUnten = useMemo(
    () => (wolke ? [band(haupt, { von: (q) => q.halb + 0.35, bis: (q) => -(q.halb + 0.35), heben: -0.35, nimm: (q) => q.art === 'mauer', uvQuer: 5, uvLaengs: 5 })] : []),
    [haupt, wolke],
  );
  useEntsorgen(mauerUnten);
  useEntsorgen(bruckenBoden);

  /* --- Kleinteile: Zinnen, Pfeiler, Pfosten, Fackeln, Scheunendach --- */
  const teile = useMemo(() => {
    const zinnen: { x: number; y: number; z: number; sx: number; sy: number; sz: number; dreh: number }[] = [];
    const pfeiler: typeof zinnen = [];
    const pfosten: typeof zinnen = [];
    const fackeln: typeof zinnen = [];
    const joche: typeof zinnen = [];
    const schwellen: typeof zinnen = [];
    const gleise: typeof zinnen = [];
    const ort = (q: Abtastung, quer: number) => ({ x: q.x - q.tz * quer, z: q.z + q.tx * quer });
    for (const q of reihe(haupt, 1.7, (q) => q.art === 'mauer')) {
      for (const s of [-1, 1]) {
        const o = ort(q, s * (q.halb + 0.35));
        zinnen.push({ ...o, y: q.y + 0.55, sx: 0.95, sy: 1.1, sz: 0.55, dreh: -Math.atan2(q.tz, q.tx) });
      }
    }
    // Wolkenburg: Der Torgang hinter dem Torhaus ist ein Wehrgang mit Zinnen — ein Satteldach ragte vor die
    // Torfassade, ein flacher Kasten wirkte wie ein Fremdkörper (Robin, 07.12.2026).
    if (wolke) {
      for (const q of reihe(haupt, 1.7, (q) => q.art === 'tunnel' && steinTunnel(q) && umfeld(q) !== 'ruine')) {
        for (const s of [-1, 1]) {
          const o = ort(q, s * (q.halb + 0.9));
          zinnen.push({ ...o, y: q.y + hochVon(q) + 0.75, sx: 0.95, sy: 1.1, sz: 0.55, dreh: -Math.atan2(q.tz, q.tx) });
        }
      }
    }
    for (const q of reihe(haupt, 2.4, (q) => q.art === 'bruecke')) {
      for (const s of [-1, 1]) {
        const o = ort(q, s * (q.halb + 0.3));
        pfosten.push({ ...o, y: q.y + 0.5, sx: 0.22, sy: 1.1, sz: 0.22, dreh: -Math.atan2(q.tz, q.tx) });
      }
    }
    // Über den Wolken schweben die Brücken: Pfeiler bis ins Wolkenmeer sähen aus wie Stelzen.
    for (const q of reihe(haupt, 9, (q) => q.art === 'bruecke' && !wolke, 3)) {
      for (const s of [-0.55, 0.55]) {
        const o = ort(q, s * q.halb);
        const fuss = strecke.wasser - 0.5;
        const kopf = q.y - 0.9;
        if (kopf - fuss < 0.8 || strasseDarunter(strecke, o.x, o.z, q.y)) continue;
        pfeiler.push({ ...o, y: (fuss + kopf) / 2, sx: 1.3, sy: kopf - fuss, sz: 1.3, dreh: -Math.atan2(q.tz, q.tx) });
      }
    }
    for (const l of alle) {
      for (const q of reihe(l, 9, (q) => q.art === 'tunnel' && steinTunnel(q), 2)) {
        for (const s of [-1, 1]) {
          const o = ort(q, s * (q.halb + 0.42));
          fackeln.push({ ...o, y: q.y + 2.6, sx: 0.18, sy: 0.5, sz: 0.18, dreh: 0 });
        }
      }
    }
    // Stirnwand an beiden Enden der Mauerkrone: Ohne sie endete die hohe Mauer als zwei dünne Wandscheiben mit
    // Luft dazwischen — „dort fehlt eine Kante“ (Robin, 07.12.2026). Dazu zwei Ecktürmchen, die über die Krone ragen.
    const p = strecke.proben;
    for (let i = 0; i < p.length; i += 1) {
      const a = p[(i - 1 + p.length) % p.length]!;
      const q = p[i]!;
      const rein = q.art === 'mauer' && a.art !== 'mauer';
      const raus = a.art === 'mauer' && q.art !== 'mauer';
      if (!rein && !raus) continue;
      const e = rein ? q : a;
      const dreh = -Math.atan2(e.tz, e.tx);
      const fuss = wolke ? mauerFuss(strecke, e, 0) : -0.5;
      const hoch = e.y - 0.3 - fuss;
      if (hoch < 1) continue;
      pfeiler.push({ x: e.x, y: fuss + hoch / 2, z: e.z, sx: 0.8, sy: hoch, sz: 2 * (e.halb + 0.35), dreh });
      for (const s of [-1, 1]) {
        const o = ort(e, s * (e.halb + 0.35));
        const turm = e.y + 2.2 - fuss;
        pfeiler.push({ ...o, y: fuss + turm / 2, sx: 2.2, sy: turm, sz: 2.2, dreh });
      }
    }
    // Balkenjoche im Burgtunnel: Querbalken unter der Decke, Ständer an beiden Wänden — alle 4,5 m.
    if (burg) {
      for (const l of alle) {
        for (const q of reihe(l, 4.5, (q) => q.art === 'tunnel' && steinTunnel(q), 2)) {
          const dreh = -Math.atan2(q.tz, q.tx);
          joche.push({ x: q.x, y: q.y + TUNNEL_HOCH - 0.28, z: q.z, sx: 0.5, sy: 0.5, sz: 2 * q.halb + 1.4, dreh });
          for (const s of [-1, 1]) {
            const o = ort(q, s * (q.halb + 0.3));
            joche.push({ ...o, y: q.y + TUNNEL_HOCH / 2 - 0.05, sx: 0.5, sy: TUNNEL_HOCH, sz: 0.4, dreh });
          }
        }
      }
    }
    // Grubengleis im Stollen: auf der rechten Fahrbahnhälfte, Schwellen alle 0,8 m, zwei Schienen darauf. Flach
    // genug (0,2), dass niemand daran hängen bleibt — es ist Bild, keine Bande.
    if (berg) {
      for (const q of reihe(haupt, 0.8, (q) => q.art === 'tunnel')) {
        const dreh = -Math.atan2(q.tz, q.tx);
        const mitte = q.halb * 0.42;
        const o = ort(q, mitte);
        schwellen.push({ ...o, y: hoeheBei(q, mitte) + 0.07, sx: 0.26, sy: 0.1, sz: 1.7, dreh });
        for (const s of [-1, 1]) {
          const r = ort(q, mitte + s * 0.55);
          gleise.push({ ...r, y: hoeheBei(q, mitte + s * 0.55) + 0.17, sx: 0.84, sy: 0.12, sz: 0.09, dreh });
        }
      }
    }
    return { zinnen, pfeiler, pfosten, fackeln, joche, schwellen, gleise };
  }, [haupt, alle, strecke, wolke, steinTunnel, hochVon, burg, umfeld, berg]);

  /* --- Scheunendach: ein Satteldach über dem Scheunenstück der Abkürzung --- */
  const scheunen = useMemo(() => {
    const out: { x: number; y: number; z: number; laenge: number; breit: number; dreh: number }[] = [];
    // Die Remise unter dem Heuboden (Sofies Hof) ist Teil der Bergscheune in der Hofwelt.
    if (hof) return out;
    for (const l of neben) {
      const stueck = l.proben.filter((q) => q.art === 'scheune');
      if (stueck.length < 2) continue;
      const a = stueck[0]!;
      const b = stueck[stueck.length - 1]!;
      out.push({ x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) + TUNNEL_HOCH + 0.3, z: (a.z + b.z) / 2, laenge: Math.hypot(b.x - a.x, b.z - a.z) + 2, breit: a.halb * 2 + 2.4, dreh: -Math.atan2(b.z - a.z, b.x - a.x) });
    }
    return out;
  }, [neben, hof]);

  /* --- Torbögen: Mauer über jeder Tunneleinfahrt, damit man von weitem ein Tor sieht --- */
  const boegen = useMemo(() => {
    const out: { x: number; y: number; z: number; breit: number; dreh: number }[] = [];
    // Auf der Wolkeninsel tragen Torhaus, Ruinenbogen und Heckenbogen (Wolkenwelt) die Einfahrten.
    if (wolke) return out;
    const p = strecke.proben;
    for (let i = 0; i < p.length; i += 1) {
      const a = p[(i - 1 + p.length) % p.length]!;
      const q = p[i]!;
      const rein = q.art === 'tunnel' && a.art !== 'tunnel';
      const raus = a.art === 'tunnel' && q.art !== 'tunnel';
      if (!rein && !raus) continue;
      const o = rein ? q : a;
      // Piratenbucht: Totenkopfmaul, Höhlengang und Hafentor sind eigene Modelle (Buchtwelt).
      // Bergwerk: Die Mundlöcher haben Felsfront und Türstock aus Holz (Bergwelt), ein Burgtor passt dort nicht.
      if (eigen && !wolke) continue;
      out.push({ x: o.x, y: o.y, z: o.z, breit: o.halb * 2 + 3.2, dreh: -Math.atan2(o.tz, o.tx) });
    }
    return out;
  }, [strecke, wolke, eigen]);

  /* --- Randsteine rot-weiß --- */
  const randBild = useGemalt(8, 64, (g) => {
    g.fillStyle = '#f4efe4';
    g.fillRect(0, 0, 8, 64);
    g.fillStyle = '#d23a2e';
    g.fillRect(0, 0, 8, 32);
  });
  useEffect(() => {
    randBild.wrapS = RepeatWrapping;
    randBild.wrapT = RepeatWrapping;
    randBild.needsUpdate = true;
  }, [randBild]);
  // Derselbe Stoff wie das Gelände, mit dessen Eckfarben: Streifen und Boden gehen nahtlos ineinander.
  const grasStoff = useMemo(() => grasStoffVon(kacheln.umland.bild, true), [kacheln.umland.bild]);
  useEffect(() => () => grasStoff.dispose(), [grasStoff]);

  return (
    <group>
      {belaege.pflaster.map((g, i) => (
        <mesh key={`p${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.platz} rau={0.95} />
        </mesh>
      ))}
      {belaege.stein.map((g, i) => (
        <mesh key={`s${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.mauer} rau={0.95} ton="#d9d2c4" />
        </mesh>
      ))}
      {belaege.holz.map((g, i) => (
        <mesh key={`h${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.bande} rau={0.85} />
        </mesh>
      ))}
      {belaege.erde.map((g, i) => (
        <mesh key={`e${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.sand} rau={1} ton="#c79a6a" />
        </mesh>
      ))}
      {belaege.sand.map((g, i) => (
        <mesh key={`sa${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.sand} rau={1} ton="#fff0d0" />
        </mesh>
      ))}
      {belaege.kies.map((g, i) => (
        <mesh key={`k${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.sand} rau={1} ton="#f1e6cc" />
        </mesh>
      ))}
      <mesh geometry={regenbogen.bahn} receiveShadow>
        {/* Beidseitig: Von unten (Kanonenflug, Burgbrücke) soll der Bogen nicht verschwinden. */}
        <meshStandardMaterial map={farben} emissive="#ffffff" emissiveMap={farben} emissiveIntensity={0.45} roughness={0.35} side={DoubleSide} />
      </mesh>
      {[...regenbogen.saum, ...regenbogen.kante].map((g, i) => (
        <mesh key={`rs${i}`} geometry={g}>
          <meshStandardMaterial color="#fffaf0" emissive="#fff4d6" emissiveIntensity={0.9} roughness={0.4} side={DoubleSide} />
        </mesh>
      ))}
      {rand.steine.map((g, i) => (
        <mesh key={`r${i}`} geometry={g}>
          <meshStandardMaterial map={randBild} roughness={0.8} />
        </mesh>
      ))}
      {rand.gras.map((g, i) => (
        <mesh key={`g${i}`} geometry={g} material={grasStoff} receiveShadow />
      ))}
      {rand.platz.map((g, i) => (
        <mesh key={`pl${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.platz} rau={0.95} ton="#e9e2d6" />
        </mesh>
      ))}
      {gasse.map((g, i) => (
        <mesh key={`ga${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.mauer} rau={0.95} ton="#bfb6a6" />
        </mesh>
      ))}
      {/* Beidseitig überall: Die Mauerwand ist eine einzelne Fläche, und je nach Seite zeigt sie zur Fahrbahn hin.
          In der Bergwerk-Kaverne sah man so durch die innere Wand hindurch, die Zinnen schwebten, und es wirkte,
          als könne man unter der Rampe durchfahren (Robin, 07.12.2026). */}
      {[...rand.stuetz, ...mauer.filter((_, i) => i % 3 === 0), ...mauerUnten].map((g, i) => (
        <mesh key={`m${i}`} geometry={g} receiveShadow castShadow>
          <Stoff kachel={kacheln.mauer} rau={0.95} ton={burg ? SANDSTEIN : undefined} beidseitig />
        </mesh>
      ))}
      {[...mauer.filter((_, i) => i % 3 !== 0), ...bruckenBoden].map((g, i) => (
        <mesh key={`b${i}`} geometry={g}>
          <Stoff kachel={kacheln.bande} rau={0.85} beidseitig />
        </mesh>
      ))}
      {tunnel.stein.map((g, i) => (
        <mesh key={`t${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.mauer} rau={0.95} ton={burg ? SANDSTEIN : wolke ? WOLKENSTEIN : '#cfc3ad'} />
        </mesh>
      ))}
      {tunnel.decke.map((g, i) => (
        <mesh key={`d${i}`} geometry={g}>
          {burg ? <Stoff kachel={kacheln.bande} rau={0.85} ton="#a5714a" beidseitig /> : <Stoff kachel={kacheln.mauer} rau={0.95} ton={wolke ? '#c9b9a0' : '#9d917c'} beidseitig />}
        </mesh>
      ))}
      {tunnel.dach.map((g, i) => (
        <mesh key={`td${i}`} geometry={g} castShadow>
          <Stoff kachel={kacheln.dach} rau={0.8} beidseitig />
        </mesh>
      ))}
      {tunnel.holz.map((g, i) => (
        <mesh key={`sh${i}`} geometry={g}>
          <Stoff kachel={kacheln.bande} rau={0.85} ton="#d49a64" />
        </mesh>
      ))}
      {scheunen.map((sc, i) => (
        <group key={`sd${i}`} position={[sc.x, sc.y, sc.z]} rotation-y={sc.dreh}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0, 1.1, (s * sc.breit) / 4]} rotation-x={s * 0.72}>
              <boxGeometry args={[sc.laenge, 0.25, sc.breit * 0.72]} />
              <Stoff kachel={kacheln.dach} rau={0.8} />
            </mesh>
          ))}
          <Scheunenhaus laenge={sc.laenge} breit={sc.breit} holz={kacheln.bande} />
        </group>
      ))}
      {boegen.map((b, i) => (
        <group key={`tb${i}`} position={[b.x, b.y, b.z]} rotation-y={b.dreh}>
          <mesh position={[0, TUNNEL_HOCH + 1.6, 0]}>
            <boxGeometry args={[1.4, 3.2, b.breit]} />
            <Stoff kachel={kacheln.mauer} rau={0.95} ton="#e3d6bd" />
          </mesh>
          {Array.from({ length: Math.floor(b.breit / 1.7) }, (_, k) => (
            <mesh key={k} position={[0, TUNNEL_HOCH + 3.65, -b.breit / 2 + 0.6 + k * 1.7]}>
              <boxGeometry args={[1.5, 0.9, 0.9]} />
              <Stoff kachel={kacheln.mauer} rau={0.95} ton="#e3d6bd" />
            </mesh>
          ))}
        </group>
      ))}
      <Kastenschar orte={teile.zinnen} farbe={burg ? SANDSTEIN : wolke ? WOLKENSTEIN : '#d7c9a8'} map={kacheln.mauer.bild} />
      <Kastenschar orte={teile.pfeiler} farbe={burg ? SANDSTEIN : '#bdb09a'} map={kacheln.mauer.bild} />
      <Kastenschar orte={teile.pfosten} farbe="#8a5a2b" />
      <Kastenschar orte={teile.fackeln} farbe="#ffb347" leuchten="#ff8a1c" />
      <Kastenschar orte={teile.joche} farbe="#8a5a34" map={kacheln.bande.bild} />
      <Kastenschar orte={teile.schwellen} farbe="#6e4b2c" map={kacheln.bande.bild} />
      <Kastenschar orte={teile.gleise} farbe="#9a9ca3" />
      <Startlinie strecke={strecke} />
      <Turbofelder strecke={strecke} />
      <Schanzen strecke={strecke} />
      <Aufwind strecke={strecke} />
      {/* Der Hof hat Ententeich und Bach wie der Burghof seine Seen, Göttingen Kiessee und Freibad — nur auf eigenem Boden. */}
      {(!eigen || hof || goettingen) && <Wasser strecke={strecke} bild={kacheln.wasser.bild} />}
      {!eigen && <Gelaendeboden strecke={strecke} />}
    </group>
  );
}

/**
 * Was aus zwei Bretterwänden unter einem Dach eine Scheune macht: Giebelwände mit Ladeluke über den Toren,
 * Torrahmen, Fachwerkständer mit Riegel und ein Firstbalken. Vorher sah man durch die offenen Giebel in den
 * Dachstuhl — „nur zwei Wände, kein richtiges Haus“ (Robin, 07.12.2026). Koordinaten wie die Dachgruppe:
 * Ursprung auf Höhe der Wandkrone, lokal X entlang der Fahrbahn.
 */
function Scheunenhaus({ laenge, breit, holz }: { laenge: number; breit: number; holz: Parameters<typeof Stoff>[0]['kachel'] }): React.JSX.Element {
  const H = TUNNEL_HOCH + 0.3;
  const wandQuer = breit / 2 - 0.3;
  const ende = laenge / 2 - 1;
  const giebel = useMemo(() => {
    const f = new Shape();
    f.moveTo(-wandQuer - 0.2, 0);
    f.lineTo(wandQuer + 0.2, 0);
    f.lineTo(0, 3.75);
    f.closePath();
    return new ShapeGeometry(f);
  }, [wandQuer]);
  useEffect(() => () => giebel.dispose(), [giebel]);
  const BALKEN = '#5b3a22';
  const staender: number[] = [];
  for (let x = -ende; x <= ende + 0.01; x += Math.max(3, (2 * ende) / Math.max(1, Math.round((2 * ende) / 5)))) staender.push(x);
  return (
    <group>
      {[-1, 1].map((e) => (
        <group key={`g${e}`} position={[e * ende, 0, 0]}>
          {/* Giebelwand über dem Tor, beidseitig, damit man auch von innen keinen Dachstuhl sieht. */}
          <mesh geometry={giebel} rotation-y={Math.PI / 2} position={[0, -0.3, 0]}>
            <Stoff kachel={holz} rau={0.85} ton="#d49a64" beidseitig />
          </mesh>
          {/* Ladeluke im Giebel */}
          <mesh position={[e * 0.08, 1.1, 0]}>
            <boxGeometry args={[0.12, 1.5, 1.3]} />
            <meshStandardMaterial color="#3b2416" roughness={0.9} />
          </mesh>
          {/* Torrahmen: zwei Pfosten und ein Sturz */}
          {[-1, 1].map((q) => (
            <mesh key={q} position={[0, -H / 2, q * (wandQuer + 0.15)]} castShadow>
              <boxGeometry args={[0.55, H, 0.55]} />
              <meshStandardMaterial color={BALKEN} roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[0, -0.45, 0]} castShadow>
            <boxGeometry args={[0.55, 0.6, 2 * wandQuer + 0.8]} />
            <meshStandardMaterial color={BALKEN} roughness={0.9} />
          </mesh>
        </group>
      ))}
      {/* Fachwerk an den Längswänden: Ständer und ein Riegel auf halber Höhe */}
      {[-1, 1].map((q) => (
        <group key={`w${q}`} position={[0, 0, q * (wandQuer + 0.12)]}>
          {staender.map((x) => (
            <mesh key={x} position={[x, -H / 2, 0]}>
              <boxGeometry args={[0.4, H, 0.25]} />
              <meshStandardMaterial color={BALKEN} roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[0, -H / 2, 0]}>
            <boxGeometry args={[2 * ende, 0.35, 0.22]} />
            <meshStandardMaterial color={BALKEN} roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.15, 0]}>
            <boxGeometry args={[2 * ende + 0.4, 0.4, 0.3]} />
            <meshStandardMaterial color={BALKEN} roughness={0.9} />
          </mesh>
        </group>
      ))}
      {/* Firstbalken */}
      <mesh position={[0, 3.45, 0]}>
        <boxGeometry args={[laenge + 0.3, 0.4, 0.4]} />
        <meshStandardMaterial color={BALKEN} roughness={0.9} />
      </mesh>
    </group>
  );
}

/** Seen und Flüsse: Vielecke knapp über der Wiese, die Kachel zieht langsam. */
function Wasser({ strecke, bild }: { strecke: Strecke; bild: Texture | null }): React.JSX.Element | null {
  const geos = useMemo(
    () =>
      strecke.seen.map((see) => {
        const form = new Shape();
        see.forEach((p, i) => (i === 0 ? form.moveTo(p.x, -p.z) : form.lineTo(p.x, -p.z)));
        // Die Form liegt in x/y; gedreht liegt sie in x/z (y der Form wird −z).
        const g = new ShapeGeometry(form).rotateX(-Math.PI / 2);
        return weltUV(g, 1 / 9);
      }),
    [strecke],
  );
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);
  const eigen = useMemo(() => {
    if (!bild) return null;
    const t = bild.clone();
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    t.needsUpdate = true;
    return t;
  }, [bild]);
  useEffect(() => () => eigen?.dispose(), [eigen]);
  useFrame((_, dt) => {
    if (eigen) eigen.offset.x += dt * 0.025;
  });
  if (geos.length === 0) return null;
  return (
    <group position={[0, strecke.wasser, 0]}>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow>
          {/* Rauer als glatt: Die tiefe Sonne spiegelte sich sonst als riesiger Bloom-Fleck (Grafik-Plan G1). */}
          <meshStandardMaterial key={eigen ? 'bild' : 'farbe'} map={eigen ?? undefined} color={eigen ? '#c2dcf0' : '#3f8fd0'} roughness={0.5} metalness={0.05} />
        </mesh>
      ))}
    </group>
  );
}

/** Schachbrett auf der Fahrbahn und ein Holzbogen mit Zielbanner darüber. */
function Startlinie({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const o = ortAufWeg(strecke, 0);
  const halb = strecke.proben[0]!.halb;
  const dreh = -Math.atan2(o.tz, o.tx);
  const karo = useGemalt(256, 32, (g) => {
    for (let x = 0; x < 16; x += 1) {
      for (let y = 0; y < 2; y += 1) {
        g.fillStyle = (x + y) % 2 === 0 ? '#1d1d1d' : '#f6f2e8';
        g.fillRect(x * 16, y * 16, 16, 16);
      }
    }
  });
  const breite = halb * 2 + 2;
  const hoch = 6.2;
  return (
    <group position={[o.x, o.y, o.z]} rotation-y={dreh}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 0]}>
        <planeGeometry args={[1.6, breite]} />
        <meshStandardMaterial map={karo} roughness={0.9} />
      </mesh>
      {[-1, 1].map((seite) => (
        <mesh key={seite} position={[0, hoch / 2, (seite * (breite + 1)) / 2]} castShadow>
          <boxGeometry args={[0.7, hoch, 0.7]} />
          <meshStandardMaterial color="#8a5a2b" roughness={0.85} />
        </mesh>
      ))}
      <mesh position={[0, hoch - 0.6, 0]}>
        <boxGeometry args={[0.3, 1.4, breite + 1.6]} />
        <meshStandardMaterial map={karo} roughness={0.8} />
      </mesh>
      {[-1, 1].map((seite) => (
        <mesh key={`w${seite}`} position={[0, hoch + 0.5, (seite * (breite + 1)) / 2]}>
          <coneGeometry args={[0.55, 1.1, 4]} />
          <meshStandardMaterial color="#d9a12a" roughness={0.5} metalness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

function Turbofelder({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const pfeile = useGemalt(128, 128, (g) => {
    g.fillStyle = '#ff9d1c';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#ffe35a';
    g.lineWidth = 14;
    g.lineJoin = 'round';
    for (const y of [28, 68, 108]) {
      g.beginPath();
      g.moveTo(22, y);
      g.lineTo(64, y - 26);
      g.lineTo(106, y);
      g.stroke();
    }
  });
  const bild = useRef<Texture>(pfeile);
  bild.current = pfeile;
  useEffect(() => {
    pfeile.wrapT = RepeatWrapping;
    pfeile.needsUpdate = true;
  }, [pfeile]);
  useFrame((_, dt) => {
    bild.current.offset.y -= dt * 1.6;
  });
  return (
    <group>
      {strecke.turbos.map((t, i) => {
        const o = ortAufWeg(strecke, t.s, t.quer);
        // Die Pfeile zeigen in Fahrtrichtung: Die Fläche liegt längs (Bild-oben = vorwärts).
        return (
          <mesh key={i} position={[o.x, o.y + 0.08, o.z]} rotation={[-Math.PI / 2, 0, Math.atan2(-o.tx, -o.tz)]}>
            <planeGeometry args={[4.2, 5]} />
            <meshStandardMaterial map={pfeile} emissive="#ff8a00" emissiveMap={pfeile} emissiveIntensity={0.9} roughness={0.6} />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * Schanzen: eine Holzrampe, die genau am Absprungpunkt endet. Die große
 * Gleitrampe (Kraft über 1,2) ist golden und trägt einen Ring mit Wimpeln —
 * man soll von weitem sehen: Hier geht es in die Luft.
 */
/** Keil mit Fuß auf y = 0, mittig um den Ursprung: steigt entlang +x von 0 auf `hoch`. */
const KEILE = new Map<string, ExtrudeGeometry>();
function keil(lang: number, hoch: number, breit: number): ExtrudeGeometry {
  const schluessel = `${lang}/${hoch}/${breit}`;
  let g = KEILE.get(schluessel);
  if (!g) {
    const f = new Shape();
    f.moveTo(-lang / 2, 0);
    f.lineTo(lang / 2, 0);
    f.lineTo(lang / 2, hoch);
    f.closePath();
    g = new ExtrudeGeometry(f, { depth: breit, bevelEnabled: false });
    g.translate(0, 0, -breit / 2);
    KEILE.set(schluessel, g);
  }
  return g;
}

/** Seitenfläche des Keils als Dreieck in der x-y-Ebene. */
const FLANKEN = new Map<string, ShapeGeometry>();
function flanke(lang: number, hoch: number): ShapeGeometry {
  const schluessel = `${lang}/${hoch}`;
  let g = FLANKEN.get(schluessel);
  if (!g) {
    const f = new Shape();
    f.moveTo(-lang / 2, 0);
    f.lineTo(lang / 2, 0);
    f.lineTo(lang / 2, hoch);
    f.closePath();
    g = new ShapeGeometry(f);
    FLANKEN.set(schluessel, g);
  }
  return g;
}

function Schanzen({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['bande']);
  // Auf Sofies Hof sind die Schanzen Cavaletti der Reitbahn: ein Sandwall mit gestreifter Stange an der
  // Absprungkante statt des Holzkeils mit Leuchtbalken (Robin, 09.12.2026: „die eigene Schanze habe ich noch nicht gesehen“).
  const hof = strecke.plan.welt === 'hof';
  return (
    <group>
      {strecke.schanzen.map((s, i) => {
        const gross = s.kraft > 1.2;
        // Dieselben Maße wie die Physik (`rampeUnter`): Das Kart fährt die Rampe sichtbar hoch.
        const { lang, breit, hoch } = schanzenMass(s.kraft);
        const o = ortAufWeg(strecke, s.s - lang / 2, s.quer);
        const halb = strecke.proben[0] ? ortAufWeg(strecke, s.s, 0) : o;

        return (
          <group key={i} position={[o.x, o.y, o.z]} rotation-y={-Math.atan2(o.tz, o.tx)}>
            {/* Ein massiver Keil: Oberkante von 0 am Anfang bis `hoch` am Absprung. Eine schräge Platte sah
                von hinten wie ein schwebendes Brett aus (Robin, 07.12.2026). */}
            <mesh geometry={keil(lang, hoch, breit)} castShadow receiveShadow>
              {gross ? (
                <meshStandardMaterial color="#e9b949" roughness={0.45} metalness={0.3} emissive="#7a5a10" emissiveIntensity={0.35} />
              ) : hof ? (
                <meshStandardMaterial color="#d8b47a" roughness={0.95} />
              ) : (
                <Stoff kachel={kacheln.bande} rau={0.8} />
              )}
            </mesh>
            {/* Dunkle Seitenflanken: Erst der Kontrast zur Oberseite zeigt die Steigung, von hinten wie von der Seite. */}
            {[-1, 1].map((seite) => (
              <mesh key={seite} geometry={flanke(lang, hoch)} position-z={seite * (breit / 2 + 0.02)} rotation-y={seite < 0 ? Math.PI : 0} scale-x={seite < 0 ? -1 : 1}>
                <meshStandardMaterial color={gross ? '#9a6a12' : hof ? '#9c7a45' : '#5a3a22'} roughness={0.8} side={DoubleSide} />
              </mesh>
            ))}
            {hof ? (
              <Cavaletti lang={lang} hoch={hoch} breit={breit} />
            ) : (
              <mesh position={[lang / 2 - 0.1, hoch - 0.06, 0]}>
                <boxGeometry args={[0.25, 0.12, breit + 0.2]} />
                <meshStandardMaterial color="#ffd75a" emissive="#ff9d1c" emissiveIntensity={0.6} />
              </mesh>
            )}
            {gross && (
              <mesh position={[lang / 2, 4.2, 0]} rotation-y={Math.PI / 2}>
                <torusGeometry args={[4.6, 0.28, 10, 40, Math.PI]} />
                <meshStandardMaterial color="#ffd75a" emissive="#ff9d1c" emissiveIntensity={0.5} metalness={0.4} roughness={0.4} />
              </mesh>
            )}
            {halb && null}
          </group>
        );
      })}
    </group>
  );
}

/**
 * Cavaletti an der Absprungkante: rot-weiß gestreifte Stange auf zwei Holzkreuzen, die seitlich über den Sandwall
 * hinausstehen, davor je ein Strohballen als Flügel. Die Stange liegt AUF der Kante (nicht darüber), damit das Kart
 * sichtbar über sie hinweg abhebt und nie durch sie hindurchfährt.
 */
function Cavaletti({ lang, hoch, breit }: { lang: number; hoch: number; breit: number }): React.JSX.Element {
  const STUECKE = 9;
  const stueck = (breit + 1.2) / STUECKE;
  const x = lang / 2 - 0.12;
  return (
    <group>
      {Array.from({ length: STUECKE }, (_, i) => (
        <mesh key={i} position={[x, hoch + 0.11, -(breit + 1.2) / 2 + stueck * (i + 0.5)]} rotation-x={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.12, 0.12, stueck, 10]} />
          <meshStandardMaterial color={i % 2 ? '#f4efe6' : '#c8322b'} roughness={0.5} />
        </mesh>
      ))}
      {[-1, 1].map((seite) => (
        <group key={seite} position={[x, 0, seite * (breit / 2 + 0.75)]}>
          {[-1, 1].map((kipp) => (
            <mesh key={kipp} position-y={(hoch + 0.25) / 2} rotation-z={kipp * 0.55} castShadow>
              <boxGeometry args={[0.16, hoch + 0.75, 0.16]} />
              <meshStandardMaterial color="#8a5a32" roughness={0.85} />
            </mesh>
          ))}
          {/* Zwei Rundballen als Flügel; ein Kasten sah nach Platzhalter aus. */}
          {[0, 1].map((n) => (
            <mesh key={n} position={[-0.6 - n * 1.3, 0.55, seite * 0.4]} rotation-x={Math.PI / 2} castShadow receiveShadow>
              <cylinderGeometry args={[0.55, 0.55, 1.1, 14]} />
              <meshStandardMaterial color={n ? '#d8b452' : '#e2c25e'} roughness={0.95} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Aufwind über dem See: eine Säule aus aufsteigenden, durchsichtigen Ringen. */
/**
 * Aufwind: Windbänder, die sich um die Säule schrauben, und aufsteigende Funken. Bis zum 07.12.2026 stiegen hier
 * nur flache Ringe auf — „wirkt veraltet“ (Robin). Die Bänder sind Ausschnitte eines offenen Zylinders mit einem
 * an beiden Enden verlaufenden Strich; sie wachsen beim Aufsteigen auf und schrumpfen oben wieder, so braucht es
 * keine Durchsichtigkeit je Instanz.
 */
function Aufwind({ strecke }: { strecke: Strecke }): React.JSX.Element | null {
  const baender = useRef<(InstancedMesh | null)[]>([]);
  const funken = useRef<(Points | null)[]>([]);
  const strich = useGemalt(128, 32, (g) => {
    const laengs = g.createLinearGradient(0, 0, 128, 0);
    laengs.addColorStop(0, 'rgba(255,255,255,0)');
    laengs.addColorStop(0.35, 'rgba(235,250,255,0.9)');
    laengs.addColorStop(0.8, 'rgba(255,255,255,0.75)');
    laengs.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = laengs;
    g.fillRect(0, 12, 128, 8);
    g.globalCompositeOperation = 'destination-in';
    const quer = g.createLinearGradient(0, 12, 0, 20);
    quer.addColorStop(0, 'rgba(0,0,0,0)');
    quer.addColorStop(0.5, 'rgba(0,0,0,1)');
    quer.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = quer;
    g.fillRect(0, 12, 128, 8);
  });
  const punkt = useGemalt(32, 32, (g) => {
    const v = g.createRadialGradient(16, 16, 0, 16, 16, 15);
    v.addColorStop(0, 'rgba(255,255,255,1)');
    v.addColorStop(0.4, 'rgba(220,245,255,0.6)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 32, 32);
  });
  const grund = useGemalt(64, 64, (g) => {
    const v = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    v.addColorStop(0, 'rgba(190,240,255,0.55)');
    v.addColorStop(0.6, 'rgba(170,230,255,0.25)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 64);
  });
  const N = 16;
  const M = 70;
  const HOCH = 26;
  const zeit = useRef(0);
  const mat = useMemo(() => new Matrix4(), []);
  const dreh = useMemo(() => new Quaternion(), []);
  const achse = useMemo(() => new Vector3(0, 1, 0), []);
  const ort = useMemo(() => new Vector3(), []);
  const mass = useMemo(() => new Vector3(), []);
  const bandGeo = useMemo(() => new CylinderGeometry(1, 1, 1, 18, 1, true, 0, 1.5), []);
  const grundGeo = useMemo(() => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);
  const funkenGeos = useMemo(
    () =>
      strecke.aufwinde.map(() => {
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(new Float32Array(M * 3), 3));
        return g;
      }),
    [strecke],
  );
  useEffect(() => () => [bandGeo, grundGeo, ...funkenGeos].forEach((g) => g.dispose()), [bandGeo, grundGeo, funkenGeos]);
  const fuss = strecke.wasser + 2;
  useFrame((_, dt) => {
    zeit.current += dt;
    const z = zeit.current;
    strecke.aufwinde.forEach((a, i) => {
      const m = baender.current[i];
      if (m) {
        for (let k = 0; k < N; k += 1) {
          const t = (z * 0.42 + k / N) % 1;
          const auf = Math.sin(Math.PI * t);
          const r = a.radius * (0.5 + 0.45 * ((k * 0.618) % 1)) * (0.85 + 0.3 * t);
          dreh.setFromAxisAngle(achse, k * 2.4 + z * 2.6 + t * 4);
          ort.set(a.x, fuss + t * HOCH, a.z);
          mass.set(r, 2.2 * auf + 0.01, r);
          mat.compose(ort, dreh, mass);
          m.setMatrixAt(k, mat);
        }
        m.instanceMatrix.needsUpdate = true;
      }
      const f = funken.current[i];
      if (f) {
        const pos = f.geometry.getAttribute('position') as BufferAttribute;
        for (let k = 0; k < M; k += 1) {
          const t = (z * 0.33 + k / M) % 1;
          const w = k * 2.39 + z * 1.7 + t * 5;
          const r = a.radius * 0.85 * (0.2 + ((k * 0.618) % 1) * 0.8);
          pos.setXYZ(k, a.x + Math.cos(w) * r, fuss + t * (HOCH + 4), a.z + Math.sin(w) * r);
        }
        pos.needsUpdate = true;
      }
    });
  });
  if (strecke.aufwinde.length === 0) return null;
  return (
    <group>
      {strecke.aufwinde.map((a, i) => (
        <group key={i}>
          <instancedMesh
            ref={(m) => {
              baender.current[i] = m;
            }}
            args={[bandGeo, undefined, N]}
            frustumCulled={false}
          >
            <meshBasicMaterial map={strich} transparent depthWrite={false} blending={AdditiveBlending} side={DoubleSide} opacity={0.7} color="#dff6ff" />
          </instancedMesh>
          <points
            ref={(p) => {
              funken.current[i] = p as unknown as Points | null;
            }}
            geometry={funkenGeos[i]}
            frustumCulled={false}
          >
            <pointsMaterial map={punkt} size={0.7} sizeAttenuation transparent depthWrite={false} blending={AdditiveBlending} color="#f2fcff" />
          </points>
          <mesh geometry={grundGeo} position={[a.x, fuss + 0.05, a.z]} scale={[a.radius * 2.4, 1, a.radius * 2.4]}>
            <meshBasicMaterial map={grund} transparent depthWrite={false} blending={AdditiveBlending} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
