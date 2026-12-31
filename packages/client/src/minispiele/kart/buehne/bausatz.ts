/**
 * Baut ein Kart aus den Baukasten-Teilen zusammen (Robin, 09.12.2026):
 * Karosserie, vier Räder und Gleiter je Fahrer, aus `/kart/teile/<id>.glb`.
 *
 * Die Teile kommen genormt aus Blender (`entwuerfe/kartrennen/tripo/skripte/teil.py`):
 * Karosserie +X vorn, 2,5 lang, Boden auf y = 0, mit Achsstummeln, aber ohne
 * Räder; Räder mit Radius 1, Achse quer (z), Felge nach +z; Gleiter mit
 * Spannweite 1. Wo die Räder hingehören, misst das Skript an den Stummeln
 * (`ACHSE`) — diese Zahlen stehen unten in `KAROSSEN`. Alles andere misst
 * dieser Baustein selbst, sobald ein Teil geladen ist: Radbreite aus der
 * Hülle, Sitzhöhe per Strahl von oben. Robins Sorge war „alle Szenarien
 * durchbauen mit den Skins“ — wer die Maße von Hand für jede Kombination
 * pflegt, vergisst eine; gemessen passt auch das nächste Teil.
 *
 * Das Holzkart (`/kart/kart.glb`) bleibt, wie es ist: Es bringt Räder und ein
 * drehbares Lenkrad mit. Wählt jemand dazu andere Reifen, werden seine Räder
 * ausgeblendet und die neuen an dieselben Naben gesetzt.
 */

import { useEffect, useState } from 'react';
import { Box3, DoubleSide, Group, type Material, type Mesh, MeshStandardMaterial, type Object3D, Quaternion, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import type { Teilwahl } from '../baukasten';
import { QUALITAET } from './qualitaet';

export const KART_DATEI = '/kart/kart.glb';
const TEILE_ORDNER = '/kart/teile';

/** Teile ohne eigene Datei: das Holzkart steckt in kart.glb, Messing-Räder auch; beide Schirme malt `Gleitschirm`. */
const OHNE_DATEI = new Set(['holz', 'standard', 'schirm', 'regenbogen']);

/** Datei eines Teils; PCs in „ultra“ laden die HD-Fassung (wie bei den Streckenmodellen, `hd.ts`). */
export function teilDatei(id: string): string | null {
  if (OHNE_DATEI.has(id)) return null;
  return `${TEILE_ORDNER}/${id}${QUALITAET.hd ? '_hd' : ''}.glb`;
}

/** Alle Dateien, die eine Wahl braucht (kart.glb immer: Die Messingräder stammen daraus). */
export function wahlDateien(w: Teilwahl): string[] {
  return [KART_DATEI, ...[w.kart, w.reifen, w.gleiter].map(teilDatei).filter((d): d is string => d !== null)];
}

// --- Laden -------------------------------------------------------------------------------------------------------

/** Je Datei genau ein Ladevorgang, auch wenn acht Karts dasselbe Teil fahren. */
const geladen = new Map<string, Object3D>();
const unterwegs = new Map<string, Promise<Object3D | null>>();

export function ladeTeil(datei: string): Promise<Object3D | null> {
  const fertig = geladen.get(datei);
  if (fertig) return Promise.resolve(fertig);
  let p = unterwegs.get(datei);
  if (!p) {
    p = new Promise((gut) => {
      new GLTFLoader().load(
        datei,
        (g) => {
          g.scene.updateMatrixWorld(true);
          geladen.set(datei, g.scene);
          gut(g.scene);
        },
        undefined,
        // Fehlt eine Datei, fährt das Kart mit dem Standardteil weiter — ein Rennen bricht daran nicht ab.
        () => gut(null),
      );
    });
    unterwegs.set(datei, p);
  }
  return p;
}

/** Was bisher geladen ist, nach Datei. */
export type Teilvorlagen = ReadonlyMap<string, Object3D>;

/**
 * Lädt alle Teile, die die Wahlen brauchen, und meldet jeden Zuwachs. Die
 * Liste wird über ihren Schlüssel verglichen, nicht über das Array: Sonst
 * lädt jede neue Sicht vom Server alles noch einmal an (siehe CLAUDE.md,
 * „React-Effekte an einen Schlüssel hängen“).
 */
export function useTeilvorlagen(wahlen: readonly Teilwahl[]): Teilvorlagen {
  const schluessel = [...new Set(wahlen.flatMap(wahlDateien))].sort().join('|');
  const [stand, setStand] = useState<Teilvorlagen>(() => new Map(geladen));
  useEffect(() => {
    let weg = false;
    for (const datei of schluessel.split('|')) {
      if (!datei || geladen.has(datei)) continue;
      void ladeTeil(datei).then(() => {
        if (!weg) setStand(new Map(geladen));
      });
    }
    setStand(new Map(geladen));
    return () => {
      weg = true;
    };
  }, [schluessel]);
  return stand;
}

// --- Maße --------------------------------------------------------------------------------------------------------

export interface Karosse {
  /** Achsstummel vorn und hinten: x längs, Höhe über dem Karosserieboden, halbe Breite (aus `teil.py`, ACHSE). */
  vorn: readonly [number, number, number];
  hinten: readonly [number, number, number];
  /** Wo der Fahrer sitzt (x längs); die Höhe misst `sitzHoehe` am Polster. */
  sitzX: number;
  /** Auspufföffnung im Karosserieraum (vor dem Anheben), Flammen kommen dort heraus. */
  auspuff: readonly [number, number, number];
}

/**
 * Die Karosserien aus Tripo. Achsen aus der Ausgabe von `teil.py` (Blender:
 * x vorn, y quer, z oben); Sitz und Auspuff aus den Ansichten in
 * `entwuerfe/kartrennen/tripo/bau/ans/` und an der Prüfseite nachgestellt.
 * Der Auspuff sitzt in three links (z < 0), weil Blender +y → three −z.
 */
export const KAROSSEN: Record<string, Karosse> = {
  eisbrecher: { vorn: [0.44, 0.191, 0.794], hinten: [-0.754, 0.244, 0.824], sitzX: -0.22, auspuff: [-1.02, 1.36, -0.55] },
  federflitzer: { vorn: [0.686, 0.125, 0.767], hinten: [-0.864, 0.181, 0.806], sitzX: -0.24, auspuff: [-1.02, 0.67, -0.41] },
  goldfisch: { vorn: [0.353, 0.406, 0.782], hinten: [-0.788, 0.324, 0.716], sitzX: -0.3, auspuff: [-0.76, 1.03, 0.47] },
  schlitten: { vorn: [0.592, 0.169, 0.704], hinten: [-0.786, 0.193, 0.721], sitzX: -0.4, auspuff: [-1.12, 1.2, -0.45] },
};

/**
 * Mittlerer Radradius unter einer Tripo-Karosserie. Das Holzkart hat 0,42 vorn
 * und 0,474 hinten; mit demselben Mittel stehen alle Karts gleich hoch im Bild,
 * und kein Kart sieht nach Vorteil aus, obwohl es nur anders aussieht.
 */
const RAD_MITTEL = 0.45;

/** Hinterrad zu Vorderrad wie beim Holzkart (0,474 : 0,42) — ein Kart hat hinten die größeren Räder. */
const RAD_VERHAELTNIS = 1.1;
/** Höchstens so weit neigt sich eine Karosserie (Bogenmaß, ~3°): mehr sähe nach Panne aus. */
const NEIGUNG_MAX = 0.05;

interface Lage {
  neigung: number;
  heben: number;
  radR: { v: number; h: number };
  achsX: { vorn: number; hinten: number };
  /** Ein Punkt (x, y) der Karosserie nach Neigen und Heben. */
  punkt: (x: number, y: number) => [number, number];
}

/** Neigung und Höhe einer Karosserie, damit Räder im Verhältnis RAD_VERHAELTNIS und Mittel RAD_MITTEL aufsetzen. */
export function karosseLage(k: Karosse): Lage {
  const [xv, zv] = k.vorn;
  const [xh, zh] = k.hinten;
  const rv = (2 * RAD_MITTEL) / (1 + RAD_VERHAELTNIS);
  const rh = rv * RAD_VERHAELTNIS;
  // Kleine Winkel: Um θ gedreht steigt ein Punkt bei x um x·θ. Gesucht ist θ, bei dem beide Stummel auf ihrer Radhöhe liegen.
  const ideal = (rv - rh - (zv - zh)) / (xv - xh);
  const neigung = Math.max(-NEIGUNG_MAX, Math.min(NEIGUNG_MAX, ideal));
  const s = Math.sin(neigung);
  const c = Math.cos(neigung);
  const hoch = (x: number, y: number): number => x * s + y * c;
  const heben = RAD_MITTEL - (hoch(xv, zv) + hoch(xh, zh)) / 2;
  const punkt = (x: number, y: number): [number, number] => [x * c - y * s, hoch(x, y) + heben];
  return {
    neigung,
    heben,
    radR: { v: hoch(xv, zv) + heben, h: hoch(xh, zh) + heben },
    achsX: { vorn: punkt(xv, zv)[0], hinten: punkt(xh, zh)[0] },
    punkt,
  };
}

/** Holzkart: Radien aus Blender (`kart-info.json`), vorn kleiner als hinten, wie beim Blatt. */
export const HOLZ_RAD = { v: 0.42, h: 0.474 } as const;
/** Holzkart: Auspufföffnung. */
export const HOLZ_AUSPUFF: readonly [number, number, number] = [-1.06, 1.36, 0.6];
/** Holzkart: Ort der Figur (Fahrergruppe x −0,3, y 0,32 plus Sitz in der Gruppe −0,02, 0,4). */
export const HOLZ_SITZ: readonly [number, number, number] = [-0.32, 0.72, 0];

/** Achse des Lenkrads (Normale der Kranzebene) im Holzkart-Raum. */
export const LENK_ACHSE = new Vector3(0.8, -0.6, 0).normalize();

const strahl = new Raycaster();
const oben = new Vector3();
const unten = new Vector3(0, -1, 0);

/** Höchste Fläche über (x, 0) — am Sitz ist das das Polster. */
function sitzHoehe(o: Object3D, x: number): number | null {
  oben.set(x, 10, 0);
  strahl.set(oben, unten);
  const treffer = strahl.intersectObject(o, true);
  return treffer.length > 0 ? treffer[0]!.point.y : null;
}

/** Abstand vom Polster zum Ursprung der Figur, einmal am Holzkart gemessen. */
let sitzVersatz: number | null = null;
function versatz(holz: Object3D): number {
  if (sitzVersatz === null) {
    const h = sitzHoehe(holz, HOLZ_SITZ[0]);
    sitzVersatz = h === null ? 0.25 : HOLZ_SITZ[1] - h;
  }
  return sitzVersatz;
}

/** Breite eines Rads (z) im Verhältnis zum Radius — bei den Tripo-Rädern ist der Radius 1. */
const radBreiten = new WeakMap<Object3D, number>();
function radBreite(rad: Object3D): number {
  let b = radBreiten.get(rad);
  if (b === undefined) {
    const huelle = new Box3().setFromObject(rad);
    const r = Math.max(huelle.max.x - huelle.min.x, huelle.max.y - huelle.min.y) / 2;
    b = (huelle.max.z - huelle.min.z) / (r || 1);
    radBreiten.set(rad, b);
  }
  return b;
}

// --- Zusammenbau -------------------------------------------------------------------------------------------------

export interface Kartteile {
  wurzel: Object3D;
  /** Drehpunkte in den Naben: rotation.z rollt, rotation.y lenkt (Reihenfolge YZX). */
  raeder: { vorn: Object3D[]; hinten: Object3D[] };
  lenkrad: Object3D | null;
  lenkBasis: Quaternion;
  /** Radradien vorn/hinten — daraus rollen die Räder richtig schnell. */
  radR: { v: number; h: number };
  /** Hinterachse: x und äußere Radkante (für Glühringe und Funken). */
  hinten: { x: number; aussen: number };
  /** Ort der Figur und der Auspufföffnung im Kartraum. */
  sitz: readonly [number, number, number];
  auspuff: readonly [number, number, number];
}

/**
 * Ein Stoff je Kart und Ursprungsstoff (geteilte Texturen): Das Aufblitzen beim
 * Schub (`leuchte`) färbt den Stoff — teilten sich zwei Karts einen, blitzten beide.
 */
function eigeneStoffe(wurzel: Object3D): void {
  const kopien = new Map<Material, Material>();
  wurzel.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    let k = kopien.get(m.material);
    if (!k) {
      k = m.material.clone();
      // Leuchtstärke fürs Aufblitzen: Mit 1 wurde das ganze Kart mit dem Bloom weiß.
      if (k instanceof MeshStandardMaterial) k.emissiveIntensity = 0.5;
      kopien.set(m.material, k);
    }
    m.material = k;
  });
}

/** Setzt ein Rad mit Radius `r` in einen Drehpunkt bei `ort`; links gespiegelt, damit die Felge nach außen zeigt. */
function radAn(vorlage: Object3D, ort: Vector3, r: number, links: boolean, schonGenormt: number): Object3D {
  const dreh = new Group();
  dreh.position.copy(ort);
  dreh.rotation.order = 'YZX';
  // Spiegeln in einer eigenen Gruppe: Die Vorlage darf eine eigene Drehung mitbringen (kart.glb), die bleibt.
  const spiegel = new Group();
  const s = r / schonGenormt;
  spiegel.scale.set(s, s, links ? -s : s);
  const rad = vorlage.clone(true);
  rad.position.set(0, 0, 0);
  spiegel.add(rad);
  dreh.add(spiegel);
  return dreh;
}

/**
 * Baut das Kart einer Wahl. `holz` ist kart.glb (Pflicht: Messingräder und
 * Sitzmaß kommen daraus); fehlt ein anderes Teil noch, steht dort das
 * Standardteil, bis es geladen ist.
 */
export function baueKart(wahl: Teilwahl, holz: Object3D, vorlagen: Teilvorlagen): Kartteile {
  const datei = (id: string): Object3D | null => {
    const d = teilDatei(id);
    return d ? (vorlagen.get(d) ?? null) : null;
  };
  const karosse = KAROSSEN[wahl.kart];
  const koerper = karosse ? datei(wahl.kart) : null;
  const reifen = datei(wahl.reifen);
  const wurzel = new Group();
  const raeder: { vorn: Object3D[]; hinten: Object3D[] } = { vorn: [], hinten: [] };

  // Messingräder aus kart.glb: Ursprung in der Nabe, Radius HOLZ_RAD, Felge zeigt bei rad_*l und rad_*r je nach außen.
  const messing = (n: string): Object3D | null => holz.getObjectByName(n) ?? null;

  let ergebnis: Omit<Kartteile, 'wurzel' | 'raeder'>;
  if (!koerper || !karosse) {
    // Holzkart (oder das gewählte Kart lädt noch).
    const kart = holz.clone(true);
    wurzel.add(kart);
    const lenkrad = kart.getObjectByName('lenkrad') ?? null;
    const alt = { vorn: ['rad_vl', 'rad_vr'], hinten: ['rad_hl', 'rad_hr'] } as const;
    let aussen = 0.88;
    for (const achse of ['vorn', 'hinten'] as const) {
      for (const n of alt[achse]) {
        const r = kart.getObjectByName(n);
        if (!r) continue;
        if (!reifen) {
          r.rotation.order = 'YZX';
          raeder[achse].push(r);
          continue;
        }
        // Neue Reifen an dieselbe Nabe, innen bündig: Ein breiterer Reifen wächst nach außen, nicht in die Karosserie.
        r.visible = false;
        const links = r.position.z < 0;
        const radius = achse === 'vorn' ? HOLZ_RAD.v : HOLZ_RAD.h;
        const altBreit = radBreite(r) * radius;
        const neuBreit = radBreite(reifen) * radius;
        const ort = r.position.clone();
        ort.z += (links ? -1 : 1) * (neuBreit - altBreit) / 2;
        if (achse === 'hinten') aussen = Math.abs(ort.z) + neuBreit / 2;
        const neu = radAn(reifen, ort, radius, links, 1);
        kart.add(neu);
        raeder[achse].push(neu);
      }
    }
    ergebnis = {
      lenkrad,
      lenkBasis: lenkrad ? lenkrad.quaternion.clone() : new Quaternion(),
      radR: { ...HOLZ_RAD },
      hinten: { x: -0.668, aussen },
      sitz: HOLZ_SITZ,
      auspuff: HOLZ_AUSPUFF,
    };
  } else {
    // Tripo-Karosserie: so heben und leicht neigen, dass die Räder auf dem Boden stehen. Ohne Neigung bekäme der
    // Goldfisch (Stummel vorn 8 cm höher als hinten) ein Monsterrad vorn; ganz ohne Grenze tauchte er 6° mit der
    // Nase ab. Also höchstens NEIGUNG_MAX neigen und den Rest über die Radgröße ausgleichen.
    const lage = karosseLage(karosse);
    const k = koerper.clone(true);
    k.rotation.z = lage.neigung;
    k.position.y = lage.heben;
    wurzel.add(k);
    const radR = lage.radR;
    const offeneSeite: Object3D[] = [];
    let aussen = 0.9;
    for (const achse of ['vorn', 'hinten'] as const) {
      const [, , breit] = achse === 'vorn' ? karosse.vorn : karosse.hinten;
      const x = lage.achsX[achse];
      const r = achse === 'vorn' ? radR.v : radR.h;
      for (const links of [true, false]) {
        let vorlage: Object3D | null = reifen;
        let genormt = 1;
        if (!vorlage) {
          // Messingräder: die hinteren aus kart.glb, auf den gewünschten Radius gebracht.
          vorlage = messing(links ? 'rad_hl' : 'rad_hr');
          genormt = HOLZ_RAD.h;
        }
        if (!vorlage) continue;
        const radBreit = radBreite(vorlage) * r;
        // Der Stummel steckt ein Stück im Rad: Nabe etwas außerhalb seines Endes. Die Messingräder sind innen offen
        // (am Holzkart verdeckt sie die Karosserie) — sie rücken deshalb näher heran.
        const quer = breit + radBreit * (reifen ? 0.35 : 0.15);
        if (achse === 'hinten') aussen = quer + radBreit / 2;
        const ort = new Vector3(x, r, links ? -quer : quer);
        // Messingräder sind schon je Seite gebaut, nicht spiegeln.
        const rad = radAn(vorlage, ort, r, links && reifen !== null, genormt);
        if (!reifen) offeneSeite.push(rad);
        wurzel.add(rad);
        raeder[achse].push(rad);
      }
    }
    eigeneStoffe(wurzel);
    // Innen offene Messingräder beidseitig zeichnen: Sonst sieht man schräg von hinten durch den Reifen hindurch.
    for (const r of offeneSeite)
      r.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh && !Array.isArray(m.material)) m.material.side = DoubleSide;
      });
    const polster = sitzHoehe(koerper, karosse.sitzX);
    const sitz = lage.punkt(karosse.sitzX, polster ?? 0.4);
    ergebnis = {
      lenkrad: null,
      lenkBasis: new Quaternion(),
      radR,
      hinten: { x: lage.achsX.hinten, aussen },
      sitz: [sitz[0], sitz[1] + versatz(holz), 0],
      auspuff: [...lage.punkt(karosse.auspuff[0], karosse.auspuff[1]), karosse.auspuff[2]],
    };
  }
  if (!karosse || !koerper) eigeneStoffe(wurzel);
  return { wurzel, raeder, ...ergebnis };
}

/** Schlüssel einer Wahl samt Ladestand — ändert er sich, baut man neu. */
export function bauSchluessel(wahl: Teilwahl, vorlagen: Teilvorlagen): string {
  return wahlDateien(wahl)
    .map((d) => (vorlagen.has(d) ? d : '-'))
    .join(',');
}
