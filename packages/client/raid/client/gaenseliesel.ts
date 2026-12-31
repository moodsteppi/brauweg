// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/gaenseliesel.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Figuren als Tripo-Modelle statt Kegeln und Klötzen aus dem Backen (seit 10.12.2026):
// Gänseliesel auf dem Brunnen am Markt (Brunnen, Schale, Säule, Laube bleiben gebacken, wahrzeichen.ts gaenseliesel)
// und der Sandsteinlöwe am Fuß der Rathaustreppe (Sockel gebacken, wahrzeichen.ts rathausTreppe).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

interface Figur {
  datei: string;
  /** Mitte (x Ost, y Nord) und Standhöhe über dem Gelände */
  x: number; y: number; sockel: number;
  /** Höhe der Figur in m (Modell wird darauf skaliert); oder statt dessen `breit` (größere Grundrissseite) */
  hoch?: number; breit?: number;
  /** Oberkante über dem Gelände statt Standhöhe `sockel` (für Teile, die oben anschließen müssen) */
  oben?: number;
  /** Drehung um die Hochachse; gespiegelt = Modell in x gespiegelt */
  drehung: number; gespiegelt?: boolean;
  /** Farbton, mit der Tripo-Textur multipliziert (z. B. Patina) */
  ton?: [number, number, number];
  /** zusätzliche Stauchung in der Höhe (1 = Seitenverhältnis des Modells) */
  stauch?: number;
  /** Höhen sind absolut (Weltkoordinate wie LoD2), nicht über dem Gelände */
  absolut?: boolean;
  /** Faktor auf die Modell-x-Achse nach dem Einpassen (z. B. Relief zu tief) */
  quetschX?: number;
  /** nur auf PC (Handy = einfache Grafik) */
  nurPc?: boolean;
  /** Türloch (m, nach dem Einpassen): Dreiecke mittig quer zur Bildseite (|z| < breit/2) unterhalb `hoch` über der Unterkante
   *  entfernen – für Portale, hinter denen eine begehbare Tür liegt (Türblatt des Modells stand sonst geschlossen davor) */
  tuerLoch?: { breit: number; hoch: number };
  /** Laubenform nach Foto (Stufen siehe Laterne), dazu Ranken und vergoldete Knospen (kronenschmuck) */
  laterne?: Laterne;
  /** Gänseliesel: Standplatte ab, Gans größer, Korb kleiner (figurFormen); `hoch` gilt dann ab den Füßen, Mitte = Mitte der Füße */
  liesel?: boolean;
}

/** Stützstellen [Höhenanteil im Modell, neuer Wert], dazwischen gerade: neuer Höhenanteil und Faktor auf den Radius */
export interface Laterne { hoehe: readonly (readonly [number, number])[]; weite: readonly (readonly [number, number])[] }

/** 23.12. aus markt_gaenseliesel.jpg gemessen (Kamera 7,7 m vor dem Brunnen): Ring 2,9 m, Fuß der Spitze 4,3 m über der Schale */
export const LATERNE: Laterne = {
  hoehe: [[0, 0], [0.6, 0.49], [0.875, 0.74], [0.93, 0.93], [1, 1]],
  weite: [[0, 1], [0.6, 1], [0.66, 0.86], [0.75, 0.82], [0.875, 0.9], [1, 0.9]],
};
/** Breite (Modell-Grundriss) und Höhe der Laube in m, Breite der Schale zum Vergleich */
export const LAUBE = { breit: 2.63, hoch: 5.9 }, SCHALE_BREIT = 2.6;

export const FIGUREN: Figur[] = [
  // „Der Tanz“ (Bernd Altenstein, 1982) am Nabel, Kreuzung Weender-/Prinzen-/Theaterstraße: Paar nimmt sich die Masken ab, Kind drängt
  // dazwischen. Ort und Höhe aus dem Foto weender.jpg zurückgerechnet; Kollision in wahrzeichen.ts (handelshof)
  { datei: 'nabel', x: -135.4, y: 677.3, sockel: -0.03, hoch: 2.95, drehung: 1.85, ton: [1.9, 1.75, 1.5] },
  // Brunnenmitte wie BRUNNEN_GAENSELIESEL, Säulenkopf 3,3 m. 23.12.: Blick nach Südsüdost wie im Foto markt_gaenseliesel.jpg (vom
  // Markt aus Gans links, Korb rechts; vorher gespiegelt nach Westen, der Korb stand vor der Figur und verdeckte die Gans)
  { datei: 'gaenseliesel', x: -135.79, y: 480.69, sockel: 3.3, hoch: 1.45, drehung: -1.2, liesel: true, ton: [0.72, 0.86, 0.8] }, // Foto: dunkle, grünliche Patina
  // Schmiedeeiserne Laube über der Figur: von der Schale (2,25 m) bis zur Spitze (8,15 m), ersetzt die gebackene
  // (wahrzeichen.ts LAUBE_MODELL)
  // Brunnenschale mit Masken und Rollwerk: 2,6 m breit, Oberkante 2,25 m (dort sitzt die Laube), ersetzt die gebackene
  // (wahrzeichen.ts SCHALE_MODELL)
  { datei: 'lieselschale', x: -135.79, y: 480.69, sockel: 0, oben: 2.25, breit: SCHALE_BREIT, stauch: 0.8, drehung: 0.02, ton: [3.2, 3.1, 2.9] }, // Tripo-Stein sehr dunkel, Foto hellgrau
  // Tripo v2 (11.12.): Ranken, Goldkrone. 11.12. abends: im Foto markt_gaenseliesel.jpg ist die Krone kaum breiter als die Schale
  // (Stützen ~0,85 × Schalenbreite), unsere war ~1,6-mal so breit → Breite fest
  { datei: 'liesellaube', x: -135.79, y: 480.69, sockel: 2.25, ...LAUBE, drehung: 0.33, laterne: LATERNE }, // 23.12.: Krone eingezogen, 5,9 m statt 6,48 m hoch; gedreht wie im Foto (Figur frei zwischen zwei Stützen)
  // Löwe auf dem Sockel vor der Treppenwange (Sockeloberkante 1,1 m), sitzend, Blick nach Süden zum Markt
  // (Foto rathaus_gaenseliesel.jpg); Modell blickt in +x, -90° dreht den Blick nach Süden (+z)
  { datei: 'rathausloewe', x: -150.45, y: 474.45, sockel: 10.76, absolut: true, hoch: 1.5, drehung: -Math.PI / 2 },
  { datei: 'rathausloewe', x: -149.75, y: 511.25, sockel: 10.76, absolut: true, hoch: 1.5, drehung: -Math.PI / 2 },
  // Giebelrelief der Aula (Foto aula.jpg): Maße aus LoD2 DENILD5500003BZ4 (Giebelfuß A = 50,53/614,88, Front nach (0,40/-0,92),
  // Breite 16,93 m, First 19,29 m über Boden 11,47, Giebelfuß 15,5 m laut Foto); die Fußleiste des Modells (0,7 m) ist abgeschnitten;
  // Tripo-Modell liegt längs z mit der Bildseite nach x, daher Drehung -1,157 (x → Giebelnormale) und Tiefe auf 0,7 m gequetscht
  { datei: 'aularelief', x: 58.35, y: 618.04, sockel: 11.47 + 15.5 - 0.84, absolut: true, breit: 14.8, hoch: 4.2, quetschX: 0.2, drehung: -1.157, tuerLoch: { breit: 30, hoch: 0.86 }, ton: [2.0, 2.1, 2.4] },
  // Junkernschänke (Foto junkernschaenke.jpg): Steinportal auf der kurzen Südseite an der Barfüßerstraße (13.12. umgezogen: die
  // Portalseite im Foto trägt das Straßenschild „Barfüßerstr.“ und ist die kurze; vorher am fernen Ende der Langseite an der Jüdenstraße),
  // 22.12. in den Westflügel gerückt (LoD2 DENILD5500003Aca (-34,97/581,62)–(-38,29/580,34), 1,4 m neben der Fuge; im Foto steht es dort),
  // Mitte 0,24 m vor der Wand (Rückseite sonst 7 cm in der Gaststube), Türblatt ausgeschnitten (dahinter die begehbare Tür); Tripo-Modell längs z mit der Bildseite nach x → Drehung atan2(-0,93; 0,36) = -1,204, Tiefe gequetscht
  { datei: 'junkernportal', x: -36.19, y: 580.89, sockel: -0.05, hoch: 3.4, quetschX: 0.4, drehung: -1.204, tuerLoch: { breit: 1.34, hoch: 2.17 } },
  // geschnitzte, bunt gefasste Figuren in den Nischen des Eckerkers (1. OG), Lage aus dem Feldraster des Fachwerk-Shaders
  // (Felder mit fi mod 4 = 0/3 im Schmuckbereich, Erkerplatte 0,4 m vor der Wand); Füße über Nischensockel = Boden 10,4 + 4,79
  // 12.12.: Foto (runde16/jk_fig_foto.jpg) – Figuren stehen klein auf den bunten Pilastern neben den Tafeln, nicht mitten in den Feldern:
  // je ein halbes Feld (0,59 m) von der Feldmitte nach außen, 0,72 m statt ~1 m hoch, 0,3 m höher auf dem Pilaster
  ...([[-25.21, 586.76, 1.847], [-25.97, 589.46, 1.847], [-26.73, 592.15, 1.847], [-27.19, 584.17, 0.367], [-25.13, 584.92, 0.367], [-28.73, 583.58, 0.367], [-29.89, 583.13, 0.367]] as const).map(
    // ein Tripo-Modell für alle: Größe, Farbfassung und Spiegelung je Nische verschieden, damit sie nicht wie Klone wirken;
    // im Foto kleiner als die Nische (vorher 1,3 m)
    ([x, y, drehung], i): Figur => ({ datei: 'junkernfigur', x, y, sockel: 15.47, absolut: true, hoch: [0.76, 0.7, 0.74, 0.68, 0.72, 0.75, 0.7][i], drehung: drehung + [0, 0.25, -0.2, 0.15, -0.3, 0.2, -0.1][i],
      ton: ([[1.7, 1.6, 1.5], [1.35, 1.75, 1.6], [1.9, 1.45, 1.3], [1.5, 1.5, 1.85], [1.85, 1.75, 1.2], [1.4, 1.7, 1.35], [1.8, 1.45, 1.5]] as const)[i] as [number, number, number], gespiegelt: i % 2 === 1, nurPc: true })),
  // Foto junkernschaenke.jpg (Erdgeschoss-Ausschnitt `junk_eg_foto.png`): am Eckständer unter dem Erker eine geschnitzte, bunt gefasste
  // Figur über Kopfhöhe; Ecke aus den Nischenreihen beider Seiten geschnitten und um die Erkertiefe 0,4 m zurück, Blick über Eck
  { datei: 'junkernfigur', x: -25.13, y: 585.26, sockel: 1.95, hoch: 1.05, drehung: 1.107, ton: [1.8, 1.55, 1.35], nurPc: true },
  // Bahnhofsplatz (Frontfoto bahnhof_front.jpg): vier Dattelpalmen in Holzkübeln 8 m vor dem Eingangsvorbau, je zwei innen
  // (±9 m) und außen (±25 m); Kollision der Kübel in wahrzeichen.ts bahnhof (BAHNHOF_PALMEN). Je Palme andere Drehung/Größe.
  ...([[-714.52, 874.83], [-706.52, 888.69], [-697.52, 904.27], [-689.52, 918.13]] as const).map(([x, y], i): Figur =>
    ({ datei: 'palme2', x, y, sockel: 0, hoch: [7.2, 7.8, 7.5, 7.0][i], drehung: [0.3, 1.9, 3.4, 5.0][i], gespiegelt: i % 2 === 1, ton: [1.35, 1.45, 1.25] })), // Foto: Krone reicht bis ans Flügelgesims (~8 m)
];

const stufen = (tab: readonly (readonly [number, number])[], t: number): number => {
  let i = 1; while (i < tab.length - 1 && t > tab[i][0]) i++;
  const [a, va] = tab[i - 1], [b, vb] = tab[i];
  return va + (vb - va) * Math.min(1, Math.max(0, (t - a) / (b - a)));
};
const weich = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Punkte aller Netze im Modellraum verschieben (Geometrie muss dem Exemplar gehören) */
function punkteSchieben(wurzel: THREE.Object3D, schieben: (v: THREE.Vector3) => void): void {
  wurzel.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  wurzel.traverse((o) => {
    const me = o as THREE.Mesh; if (!me.isMesh) return;
    const geo = me.geometry, pos = geo.attributes.position, M = me.matrixWorld, Mi = M.clone().invert();
    const neu = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); schieben(v); v.applyMatrix4(Mi).toArray(neu, i * 3); }
    geo.setAttribute('position', new THREE.BufferAttribute(neu, 3));
    geo.computeBoundingBox(); geo.computeBoundingSphere(); // Normalen bleiben (neu berechnet war das Eisen tiefschwarz: Tripo-Netz mit gemischter Windung)
  });
}

/**
 * Gänseliesel-Laube: Tripo liefert dreimal eine runde Pavillonkuppel. Im Foto markt_gaenseliesel.jpg steigen die Stützen auf, die Krone
 * zieht sich über dem Ring gleich ein und läuft in eine lange Spitze aus. Verformung im Modellraum nach den Stützstellen in `l`.
 */
export function laterneFormen(wurzel: THREE.Object3D, box: THREE.Box3, l: Laterne): void {
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, y0 = box.min.y, H = box.max.y - box.min.y;
  punkteSchieben(wurzel, (v) => {
    const t = (v.y - y0) / H, f = stufen(l.weite, t);
    v.set(cx + (v.x - cx) * f, y0 + stufen(l.hoehe, t) * H, cz + (v.z - cz) * f);
  });
}

/** Figur im Modellraum (Höhe 1, Blick nach +x, Gans bei +z, Korb bei -z): Oberkante der Standplatte, Mitte der Füße */
export const PLATTE = 0.066, FUSSMITTE = { x: -0.03, z: 0 };
/** Größe von Gans und Korb gegenüber dem Modell. Foto: Gans fast halb so hoch wie das Mädchen, Korb nur wenig breiter als ihr Arm */
export const GANS = 1.5, KORB = 0.7;

/** 23.12.: Gans um die haltende Hand vergrößert und tiefer (Foto: hängt neben dem Rock), Korb zur Hüfte hin verkleinert, Standplatte weg */
export function figurFormen(wurzel: THREE.Object3D): void {
  // zuerst schneiden: Dreiecke ganz unterhalb der Plattenoberkante; was von der Platte übrig ist, steckt mit den Sohlen im Säulenkopf
  wurzel.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  wurzel.traverse((o) => {
    const me = o as THREE.Mesh; if (!me.isMesh || !me.geometry.index) return;
    const pos = me.geometry.attributes.position, idx = me.geometry.index.array, bleibt: number[] = [];
    const unten = (i: number) => v.fromBufferAttribute(pos, i).applyMatrix4(me.matrixWorld).y < PLATTE;
    for (let k = 0; k + 2 < idx.length; k += 3) if (!(unten(idx[k]) && unten(idx[k + 1]) && unten(idx[k + 2]))) bleibt.push(idx[k], idx[k + 1], idx[k + 2]);
    me.geometry.setIndex(bleibt);
  });
  punkteSchieben(wurzel, (p) => {
    const gans = weich(0.13, 0.19, p.z) * weich(0.5, 0.53, p.y);
    if (gans > 0) { const f = 1 + (GANS - 1) * gans; p.set(0.05 + (p.x - 0.05) * f, 0.66 + (p.y - 0.66) * f - 0.1 * gans, 0.17 + (p.z - 0.17) * f); return; }
    const seite = Math.max(weich(0.09, 0.14, -p.z), weich(0.11, 0.15, p.x) * weich(0, 0.06, -p.z));
    const korb = seite * weich(0.4, 0.44, p.y) * (1 - weich(0.66, 0.74, p.y));
    if (korb > 0) { const f = 1 + (KORB - 1) * korb; p.set(0.06 + (p.x - 0.06) * f, 0.62 + (p.y - 0.62) * f, -0.12 + (p.z + 0.12) * f); }
  });
}
/** Maßkasten der Figur ab den Füßen, mittig über den Füßen */
const fuesse = (box: THREE.Box3) => new THREE.Box3(new THREE.Vector3(FUSSMITTE.x - 0.1, PLATTE, FUSSMITTE.z - 0.1), new THREE.Vector3(FUSSMITTE.x + 0.1, box.max.y, FUSSMITTE.z + 0.1));

/** Radius der sechs Kuppelrippen im Modell (Höhenanteil, Radius), gemessen an liesellaube.glb; Rippe 0 zeigt nach +z */
const RIPPE = [[0, 0.204], [0.6, 0.204], [0.66, 0.218], [0.7, 0.182], [0.75, 0.15], [0.8, 0.07], [0.875, 0.012], [1, 0.012]] as const;
const MODELL_BREIT = 0.4721;
export const EISEN = [0.028, 0.034, 0.034] as const, GOLD = [0.78, 0.43, 0.07] as const;

/**
 * Schmuck der Laubenkrone in Metern (Ursprung Mitte Schalenkante): geschmiedete Ranken unter und über dem Ring, sechs freie Triebe,
 * Knospen mit Gold auf den Rippen, Goldring und Blattkränze an der Spitze. Ein Netz, Farbe je Punkt; am Handy gröber.
 */
export function kronenschmuck(l: Laterne, breit: number, hoch: number, handy = false): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], sk = breit / MODELL_BREIT;
  const ecken = handy ? 3 : 4, fein = handy ? 0.5 : 1;
  type P = [number, number, number];
  // Rippenlinie nach der Verformung: Höhe in m → Radius in m
  const linie = Array.from({ length: 41 }, (_, i): [number, number] => { const t = i / 40; return [stufen(l.hoehe, t) * hoch, stufen(RIPPE, t) * stufen(l.weite, t) * sk]; });
  const radius = (h: number) => stufen(linie, h);
  /** Punkt auf der Kronenhaut: Winkel w ab Rippe 0, Höhe h, `vor` = Abstand nach außen */
  const haut = (w: number, h: number, vor = 0): P => { const r = radius(h) + vor; return [Math.sin(w) * r, h, Math.cos(w) * r]; };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3();
  const rohr = (punkte: P[], dick: number, ende: number, farbe: readonly number[] = EISEN) => {
    const start = pos.length / 3, n = punkte.length;
    for (let i = 0; i < n; i++) {
      T.fromArray(punkte[Math.min(n - 1, i + 1)]).sub(N.fromArray(punkte[Math.max(0, i - 1)])).normalize();
      // Querachse vom vorigen Ring mitführen, sonst verdreht sich das Rohr, wo die Ranke durch die Senkrechte läuft
      if (!i) { if (Math.abs(T.x) + Math.abs(T.y) > 0.3) A.set(-T.y, T.x, 0); else A.set(0, -T.z, T.y); }
      A.addScaledVector(T, -A.dot(T)).normalize(); B.crossVectors(T, A);
      const d = dick + (ende - dick) * i / (n - 1);
      for (let e = 0; e < ecken; e++) {
        const w = e / ecken * 2 * Math.PI; N.copy(A).multiplyScalar(Math.cos(w)).addScaledVector(B, Math.sin(w));
        pos.push(punkte[i][0] + N.x * d, punkte[i][1] + N.y * d, punkte[i][2] + N.z * d); nor.push(N.x, N.y, N.z); col.push(...farbe);
        if (i) { const q = start + (i - 1) * ecken, f = (e + 1) % ecken; idx.push(q + e, q + f, q + ecken + e, q + f, q + ecken + f, q + ecken + e); }
      }
    }
  };
  /** Spindel (Knospe, Kugel, Ring): Drehkörper um die Hochachse, Umriss [Radius, Höhe] von unten nach oben */
  const koerper = (m: P, umriss: [number, number][], farbe: readonly number[], n = handy ? 5 : 8) => {
    const start = pos.length / 3;
    umriss.forEach(([r, h], i) => {
      const u = umriss[Math.max(0, i - 1)], o = umriss[Math.min(umriss.length - 1, i + 1)], dr = o[0] - u[0], dh = o[1] - u[1], L = Math.hypot(dr, dh) || 1;
      for (let e = 0; e < n; e++) {
        const w = e / n * 2 * Math.PI, s = Math.sin(w), c = Math.cos(w);
        pos.push(m[0] + s * r, m[1] + h, m[2] + c * r); nor.push(s * dh / L, -dr / L, c * dh / L); col.push(...farbe);
        if (i) { const q = start + (i - 1) * n, f = (e + 1) % n; idx.push(q + e, q + f, q + n + e, q + f, q + n + f, q + n + e); }
      }
    });
  };
  // schlanke Knospe: Eisenkelch, daraus die vergoldete Spitze; darunter zwei abstehende Kelchblätter
  const knospe = (m: P, g: number) => {
    koerper(m, [[0.01, -1.1 * g], [0.5 * g, -0.6 * g], [0.62 * g, 0], [0.5 * g, 0.35 * g]], EISEN);
    koerper(m, [[0.46 * g, 0.3 * g], [0.52 * g, 0.7 * g], [0.3 * g, 1.25 * g], [0.006, 1.7 * g]], GOLD);
    if (!handy) for (const v of [-1, 1]) rohr([[m[0], m[1] - 0.8 * g, m[2]], [m[0] + v * 0.75 * g, m[1] - 0.4 * g, m[2] + v * 0.4 * g], [m[0] + v * 1.15 * g, m[1] + 0.3 * g, m[2] + v * 0.6 * g]], 0.22 * g, 0.06 * g);
  };
  const ring = stufen(l.hoehe, 0.62) * hoch, spitze = stufen(l.hoehe, 0.875) * hoch, krone = spitze - ring, SECHSTEL = Math.PI / 3;
  /** Volute auf der Kronenhaut: vom äußeren Ende (Richtung `ab`) nach innen gerollt, Goldgoldig in der Mitte */
  const volute = (w: number, h: number, g: number, seite: number, ab: number, goldig: boolean) => {
    const n = Math.round(22 * fein), r = Math.max(0.25, radius(h));
    rohr(Array.from({ length: n + 1 }, (_, i) => { const u = i / n, a = ab + u * 3.4 * Math.PI, q = g * (1 - 0.82 * u); return haut(w + seite * Math.cos(a) * q / r, h + Math.sin(a) * q, 0.01); }), 0.017, 0.009);
    if (goldig) koerper(haut(w, h, 0.02), [[0.008, -0.04], [0.032, -0.022], [0.032, 0.022], [0.008, 0.04]], GOLD, handy ? 4 : 7);
  };
  for (let k = 0; k < 6; k++) {
    const w = k * SECHSTEL, m = w + SECHSTEL / 2;
    for (const s of [-1, 1]) {
      volute(m + s * 0.24, ring - 0.2, 0.16, s, -0.6, true); // hängende Ranken unter dem Ring
      volute(m + s * 0.2, ring + krone * 0.3, 0.19, s, 0.4, k % 2 === 0);
      volute(m + s * 0.17, ring + krone * 0.6, 0.13, s, 0.4, k % 2 === 1);
      if (!handy) volute(w + s * 0.17, ring + krone * 0.45, 0.12, s, -1.2, false);
      // Blattranke vom Stützenkopf in den Bogen
      rohr([haut(w, ring - 0.95, 0.02), haut(w + s * 0.06, ring - 0.7, 0.02), haut(w + s * 0.12, ring - 0.45, 0.02), haut(w + s * 0.25, ring - 0.2, 0.02), haut(w + s * 0.36, ring - 0.06, 0.02)], 0.02, 0.012);
    }
    // Knospen auf der Rippe, nach oben kleiner
    for (const [j, u] of [0.14, 0.4, 0.66, 0.88].entries()) {
      const h = ring + krone * u, aus = 0.13 - 0.02 * j, dw = (j % 2 ? 0.1 : -0.1) * (k % 2 ? 1 : -1);
      const fuss = haut(w, h), kopf: P = haut(w + dw, h + 0.16, 0); const r = radius(h) + aus; kopf[0] = Math.sin(w + dw) * r; kopf[2] = Math.cos(w + dw) * r;
      rohr([fuss, [(fuss[0] + kopf[0]) / 2 * 1.03, h + 0.05, (fuss[2] + kopf[2]) / 2 * 1.03], kopf], 0.018, 0.012);
      knospe([kopf[0], kopf[1] + 0.04, kopf[2]], 0.062 - 0.006 * j);
    }
    // freier Trieb über jeder Stütze (Foto: ragt schräg über die Krone hinaus), Längen verschieden
    const lang = [1.05, 0.8, 1.2, 0.9, 1.1, 0.75][k], r0 = radius(ring), dw = k % 2 ? 0.05 : -0.05;
    const trieb = (u: number, seit = 0): P => { const r = r0 + 0.02 + 0.17 * Math.pow(u, 1.3), a = w + dw * u + seit; return [Math.sin(a) * r, ring + 0.05 + lang * u, Math.cos(a) * r]; };
    rohr([0, 0.25, 0.5, 0.75, 1].map((u) => trieb(u)), 0.03, 0.015);
    knospe([trieb(1)[0], trieb(1)[1] + 0.06, trieb(1)[2]], 0.07);
    for (const [u, s] of [[0.45, 0.11], [0.68, -0.1]]) {
      const a = trieb(u), e = trieb(u + 0.2, s); rohr([a, [(a[0] + e[0]) / 2, a[1] + 0.05, (a[2] + e[2]) / 2], e], 0.015, 0.01);
      knospe([e[0], e[1] + 0.03, e[2]], 0.045);
    }
  }
  // Spitze: vergoldeter Wulst wie im Foto, darüber zwei Blattkränze, dazwischen eine kleine Goldkugel
  const kugel = (h: number, r: number, flach: number) => koerper([0, h, 0], [[0.03, -r * flach], [r * 0.8, -r * flach * 0.6], [r, 0], [r * 0.8, r * flach * 0.6], [0.03, r * flach]], GOLD, handy ? 6 : 10);
  const oben = hoch * 0.93 - spitze;
  kugel(spitze + oben * 0.22, 0.12, 0.6); kugel(spitze + oben * 0.62, 0.07, 1);
  for (const [u, g] of [[0.3, 0.24], [0.68, 0.17]]) for (let b = 0; b < 5; b++) {
    const w = b / 5 * 2 * Math.PI + u, h = spitze + oben * u, p = (r: number, y: number): P => [Math.sin(w) * r, h + y, Math.cos(w) * r];
    rohr([p(0.02, 0), p(g * 0.55, g * 0.4), p(g * 0.75, g * 1.0), p(g * 0.6, g * 1.45)], 0.022, 0.012);
    knospe(p(g * 0.6, g * 1.55), 0.032);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

/** Türloch ins Modell schneiden (13.12., Junkernschänke): Box in Modellkoordinaten, sk/sy = spätere Skalierung (z bzw. y) */
function tuerLochSchneiden(m: THREE.Object3D, box: THREE.Box3, loch: { breit: number; hoch: number }, sk: number, sy: number): void {
  const cz = (box.min.z + box.max.z) / 2, hz = loch.breit / 2 / sk, yo = box.min.y + loch.hoch / sy;
  m.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  m.traverse((o) => {
    const me = o as THREE.Mesh; if (!me.isMesh) return;
    const geo = me.geometry as THREE.BufferGeometry, pos = geo.getAttribute('position');
    const M = me.matrixWorld;
    const drin = (i: number) => { v.fromBufferAttribute(pos, i).applyMatrix4(M); return Math.abs(v.z - cz) < hz && v.y < yo; };
    const idx = geo.index ? Array.from(geo.index.array) : [...Array(pos.count).keys()];
    const neu: number[] = [];
    for (let k = 0; k + 2 < idx.length; k += 3) if (!(drin(idx[k]) && drin(idx[k + 1]) && drin(idx[k + 2]))) neu.push(idx[k], idx[k + 1], idx[k + 2]);
    geo.setIndex(neu);
  });
}

/** jede Datei nur einmal laden (21.12.: Laternen, Schalen … lagen je Exemplar samt Texturen im Speicher, ~45 MB) */
const geladen = new Map<string, Promise<THREE.Object3D>>();
function modell(datei: string, handy: boolean): Promise<THREE.Object3D> {
  let v = geladen.get(datei);
  if (!v) {
    const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), voll = () => lader.loadAsync(`modelle/${datei}.glb`);
    v = (handy ? lader.loadAsync(`modelle/${datei}_handy.glb`).catch(voll) : voll()).then((g) => g.scene);
    geladen.set(datei, v);
  }
  return v.then((s) => s.clone());
}

function setzen(szene: THREE.Scene, hoehe: (x: number, y: number) => number, f: Figur, handy = false): void {
  // Tripo-Export ist meshopt-gepackt (EXT_meshopt_compression); Handy nimmt die vereinfachte Fassung (werkzeug/figuren_handy.mjs,
  // ~30 % der Dreiecke, 13.12.), fehlt sie, das volle Modell
  modell(f.datei, handy).then((m) => {
    // was an Netz oder Farbe geändert wird, vorher trennen – die Datei teilen sich alle Exemplare
    if (f.laterne || f.liesel || f.tuerLoch || f.ton) m.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      if (f.laterne || f.liesel || f.tuerLoch) me.geometry = me.geometry.clone();
      if (f.ton) me.material = Array.isArray(me.material) ? me.material.map((x) => x.clone()) : me.material.clone();
    });
    let box = new THREE.Box3().setFromObject(m);
    if (f.liesel) { figurFormen(m); box = fuesse(box); }
    const sk = f.breit ? f.breit / Math.max(box.max.x - box.min.x, box.max.z - box.min.z) : (f.hoch ?? 1) / (box.max.y - box.min.y);
    // Breite und Höhe beide gegeben: Höhe getrennt einpassen (Giebelrelief)
    const sy = f.breit && f.hoch ? f.hoch / (box.max.y - box.min.y) : sk * (f.stauch ?? 1);
    if (f.laterne) laterneFormen(m, box, f.laterne);
    if (f.tuerLoch) tuerLochSchneiden(m, box, f.tuerLoch, sk, f.breit && f.hoch ? f.hoch / (box.max.y - box.min.y) : sk * (f.stauch ?? 1));
    m.scale.set((f.gespiegelt ? -sk : sk) * (f.quetschX ?? 1), sy, sk);
    const halter = new THREE.Group();
    halter.add(m);
    halter.rotation.y = f.drehung;
    halter.updateMatrixWorld(true);
    const mitte = box.getCenter(new THREE.Vector3()).multiply(m.scale), fuss = box.min.y * sy;
    // Gans und Korb ragen ungleich weit heraus: Mitte und Unterkante der Figur kommen von den Füßen, nicht von der Hülle
    box = f.liesel ? box.applyMatrix4(m.matrixWorld) : new THREE.Box3().setFromObject(halter);
    const g0 = f.absolut ? 0 : hoehe(f.x, f.y);
    const y0 = f.oben !== undefined ? g0 + f.oben - box.max.y : g0 + f.sockel - box.min.y;
    halter.position.set(f.x - (box.min.x + box.max.x) / 2, y0, -f.y - (box.min.z + box.max.z) / 2);
    if (f.laterne && f.breit && f.hoch) {
      // eigenes Netz neben dem Modell, weil das Modell ungleich skaliert ist: Schmuck in Metern, Ursprung = Mitte der Schalenkante
      const schmuck = new THREE.Mesh(kronenschmuck(f.laterne, f.breit, f.hoch, handy), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 }));
      schmuck.position.set(mitte.x, fuss, mitte.z);
      schmuck.castShadow = schmuck.receiveShadow = true;
      halter.add(schmuck);
    }
    m.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      me.castShadow = true; me.receiveShadow = true;
      if (f.ton) for (const mat of [me.material].flat() as THREE.MeshStandardMaterial[]) mat.color?.multiply(new THREE.Color(...f.ton));
    });
    szene.add(halter);
  }).catch(() => { /* ohne Modell bleibt nur der leere Sockel */ });
}

export function gaenseliesel(szene: THREE.Scene, hoehe: (x: number, y: number) => number, handy = false): void {
  for (const f of FIGUREN) if (!(handy && f.nurPc)) setzen(szene, hoehe, f, handy);
}
