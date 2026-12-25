/**
 * Probeseite für Teile, Bauwerke und Gläser der Fangjagd.
 *
 * Ohne `?bild=` steht ein Bauwerk zum Drehen und Umschalten da. Mit `?bild=<name>` ein Standbild, die Zeit in
 * festen Schritten vorgespult, damit jede Aufnahme wiederholbar ist. Namen: siehe BILDER.
 * `?blick=alien` nimmt die Kamera des Aliens, 15 m breit: So klein ist alles im Spiel.
 * Acht Lagen nebeneinander sind breiter als diese 15 m; `&schub=<m>` rückt die Kamera zur Seite (-3.9 und 3.9 zeigen alle).
 */
import {
  ACESFilmicToneMapping, BoxGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshToonMaterial, PCFShadowMap,
  PerspectiveCamera, Scene, Vector3, WebGLRenderer, type Object3D,
} from 'three';

import { EBENE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { BauwerkArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BAUWERKE, TEILE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { baueMensch, type Menschfigur } from '../../modelle/mensch';
import type { Guete, Modell } from '../../modelle/schnittstellen';
import { baueBauwerk, BAUWERKLAGEN, type Bauangaben, type Bauwerklage, type Bauwerkmodell } from '../modelle/bauwerke';
import { baueGlas, GLASINNEN, GLASLAGEN, GLASPLAETZE, type Glaslage, type Glasmodell } from '../modelle/glas';
import { baueTeil, baueTeile, teilsymbol, type Teillage } from '../modelle/teile';

const frage = new URLSearchParams(location.search);
const guete: Guete = frage.get('guete') === 'niedrig' ? 'niedrig' : 'hoch';
const bildname = frage.get('bild'), alien = frage.get('blick') === 'alien', schub = Number(frage.get('schub') ?? 0) || 0;
const stand = document.getElementById('stand')!;

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: bildname !== null });
renderer.setPixelRatio(Math.min(devicePixelRatio, guete === 'hoch' ? 2 : 1.5));
renderer.setSize(innerWidth, innerHeight);
// Schatten, Tonwerte und Licht wie in der Spielszene bei Tag; sonst stimmten die Farben hier und dort nicht überein.
renderer.shadowMap.enabled = guete === 'hoch';
renderer.shadowMap.type = PCFShadowMap;
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);

const szene = new Scene();
szene.background = new Color('#e6dcc6');
const sonne = new DirectionalLight('#fff3da', 2.1);
sonne.castShadow = true;
sonne.shadow.mapSize.setScalar(2048);
sonne.shadow.normalBias = 0.03;
sonne.shadow.radius = 4;
szene.add(new HemisphereLight('#ffffff', '#c9b48c', 1.5), sonne, sonne.target);
function sonneAuf(mitte: Vector3, halb: number): void {
  sonne.target.position.copy(mitte);
  sonne.position.copy(mitte).add(new Vector3(-0.35, 1, 0.55).multiplyScalar(20));
  Object.assign(sonne.shadow.camera, { left: -halb, right: halb, top: halb, bottom: -halb, near: 1, far: 45 });
  sonne.shadow.camera.updateProjectionMatrix();
}

const PAPPE = '#cfa873';
function block(b: number, h: number, t: number, ton: string, x: number, y: number, z: number): Mesh {
  const m = new Mesh(new BoxGeometry(b, h, t), new MeshToonMaterial({ color: ton }));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  szene.add(m);
  return m;
}
const boden = (): Mesh => block(120, 0.2, 120, PAPPE, 0, -0.1, 0);
/** Ein Stück Ebene, an dem Leiter, Seil und Rampe lehnen: hinten zu, oben begehbar. */
const ebene = (b: number, x: number, z: number, h = EBENE.e1): void => { block(b, h, 1, '#b98f5c', x, h / 2, z - 0.5); block(b, 0.06, 1.02, '#e0c08d', x, h - 0.03, z - 0.5); };

const laeuft: { aktualisieren: (dt: number) => void }[] = [], gezaehlt: Modell[] = [];
function dazu<T extends Modell>(m: T, x: number, y: number, z: number): T {
  m.gruppe.position.set(x, y, z);
  szene.add(m.gruppe);
  laeuft.push(m);
  gezaehlt.push(m);
  return m;
}
function mensch(farbe: 0 | 1 | 2, x: number, z: number, y = 0, was: Parameters<Menschfigur['zustand']>[0] = 'steht', dreh = 0): Menschfigur {
  const m = baueMensch({ farbe, guete });
  m.gruppe.position.set(x, y, z);
  m.gruppe.rotation.y = dreh;
  m.zustand(was, 0);
  szene.add(m.gruppe);
  laeuft.push(m);
  return m;
}
const spule = (sekunden: number): void => { for (let k = 0; k < Math.round(sekunden * 60); k++) for (const m of laeuft) m.aktualisieren(1 / 60); };

// ------------------------------------------------------------------ Kameras

const kamera = new PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 200);
/** Rückt so weit ab und schiebt so lange, bis der Kasten das Bild füllt, auf jedem Seitenverhältnis. */
function rahme(min: Vector3, max: Vector3, richtung: Vector3, oeffnung = 18): void {
  const ziel = min.clone().add(max).multiplyScalar(0.5), p = new Vector3(), rechts = new Vector3(), hoch = new Vector3(), n = richtung.clone().normalize();
  kamera.fov = oeffnung;
  kamera.updateProjectionMatrix();
  const halb = Math.tan((oeffnung * Math.PI) / 360);
  let weit = 30;
  for (let k = 0; k < 60; k++) {
    kamera.position.copy(ziel).addScaledVector(n, weit);
    kamera.lookAt(ziel);
    kamera.updateMatrixWorld();
    let [l, r, u, o] = [9, -9, 9, -9];
    for (let e = 0; e < 8; e++) {
      p.set(e & 1 ? max.x : min.x, e & 2 ? max.y : min.y, e & 4 ? max.z : min.z).project(kamera);
      [l, r, u, o] = [Math.min(l, p.x), Math.max(r, p.x), Math.min(u, p.y), Math.max(o, p.y)];
    }
    kamera.matrixWorld.extractBasis(rechts, hoch, p);
    ziel.addScaledVector(rechts, ((l + r) / 2) * weit * halb * kamera.aspect * 0.6).addScaledVector(hoch, ((u + o) / 2) * weit * halb * 0.6);
    weit *= 1 + ((Math.max(r - l, o - u) / 2) * 1.04 - 1) * 0.6;
  }
}
/** Öffnung und Neigung wie `kamera.ts`, so weit weg, dass 15 m in die Breite passen. */
function alienkamera(x: number, y: number, z: number): void {
  kamera.fov = 36;
  kamera.updateProjectionMatrix();
  const weit = 15 / (2 * Math.tan((36 * Math.PI) / 360) * kamera.aspect);
  kamera.position.set(x, y + Math.sin(0.98) * weit, z + Math.cos(0.98) * weit);
  kamera.lookAt(x, y, z);
  kamera.updateMatrixWorld();
}

function schild(text: string, links: number, oben: number): void {
  const d = document.createElement('div');
  d.className = 'schild';
  d.textContent = text;
  d.style.left = `${links}px`;
  d.style.top = `${oben}px`;
  document.body.append(d);
}
function schildAn(text: string, x: number, y: number, z: number): void {
  const p = new Vector3(x, y, z).project(kamera);
  schild(text, ((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight);
}

/** Aufrufe und Dreiecke der Modelle allein; Boden, Ebenen, Figuren und Schattenkarte zählen nicht mit. */
function zaehle(modelle: readonly { gruppe: Object3D }[]): { aufrufe: number; dreiecke: number } {
  let aufrufe = 0, dreiecke = 0;
  for (const m of modelle) m.gruppe.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return;
    aufrufe++;
    dreiecke += (o.geometry.getIndex()!.count / 3) * ('count' in o ? Number(o.count) : 1);
  });
  return { aufrufe, dreiecke };
}
const zahl = (n: number): string => n.toLocaleString('de-DE');
function zeichne(text: string): void {
  renderer.info.reset();
  renderer.render(szene, kamera);
  const { aufrufe, dreiecke } = zaehle(gezaehlt), { calls, triangles } = renderer.info.render;
  stand.textContent = `${text} · Güte ${guete} · nur Modelle ${aufrufe} Aufrufe, ${zahl(dreiecke)} Dreiecke · ganzes Bild ${calls} und ${zahl(triangles)}`;
}

// ------------------------------------------------------------------ Standbilder

const SCHRAEG = new Vector3(0, 0.85, 1);
interface Zelle { art: BauwerkArt; lage: Bauwerklage; angaben?: Bauangaben; titel: string; nach?: number; benutzt?: number }

/** Raster aus Bauwerken: je Zeile eine Art. Wer eine Kante braucht, bekommt eine Ebene dahinter. */
function raster(zeilen: readonly (readonly Zelle[])[], titel: string): void {
  boden();
  const dx = zeilen.some((z) => z[0]!.art === 'pappdach' || z[0]!.art === 'rampe') || alien ? 2.75 : 2.3, spalten = zeilen[0]!.length;
  const tiefe = (z: readonly Zelle[]): number => ({ rampe: 5.2, leiter: 5.6, hakenseil: 5.2, ballonkorb: 5.2, pappdach: 5 } as Partial<Record<BauwerkArt, number>>)[z[0]!.art] ?? 3.3;
  let z = 0;
  const orte: [text: string, x: number, z: number][] = [], modelle: [Bauwerkmodell, Zelle][] = [];
  for (const reihe of zeilen) {
    const kante = ['leiter', 'hakenseil', 'rampe'].includes(reihe[0]!.art);
    z += tiefe(reihe) / 2;
    const zk = kante ? z - tiefe(reihe) / 2 + 1 : z;
    if (kante) ebene(spalten * dx, 0, zk);
    reihe.forEach((c, k) => {
      const x = (k - (spalten - 1) / 2) * dx, m = dazu(baueBauwerk(c.art, { guete, hoehe: EBENE.e1 }), x, 0, zk);
      modelle.push([m, c]);
      orte.push([c.titel, x, zk + (kante ? m.masse.t + 0.15 : Math.max(0.6, m.masse.t / 2 + 0.1))]);
    });
    z += tiefe(reihe) / 2;
  }
  // Erst bauen, dann umschalten: So laufen die Übergänge wie im Spiel.
  for (const [m, c] of modelle) { if (c.lage === 'zerbricht' || c.benutzt !== undefined) m.zustand('fertig'); else m.zustand(c.lage, c.angaben); }
  spule(1);
  for (const [m, c] of modelle) { m.zustand(c.lage, c.angaben); if (c.benutzt !== undefined) m.benutzen(); }
  for (const [m, c] of modelle) for (let s = 0; s < Math.round((c.nach ?? c.benutzt ?? 0) * 60); s++) m.aktualisieren(1 / 60);
  sonneAuf(new Vector3(0, 0, z / 2), Math.max((spalten * dx) / 2, z / 2) + 2);
  if (alien) alienkamera(schub, 0.4, z / 2); else rahme(new Vector3((-spalten * dx) / 2, 0, 0.2), new Vector3((spalten * dx) / 2, 2.9, z), SCHRAEG);
  for (const [t, x, zz] of orte) schildAn(t, x, 0, zz);
  zeichne(titel);
}
/** Eins fehlt jeweils noch, damit Geist und festes Stück nebeneinander stehen. */
const TEILWEISE: Record<BauwerkArt, Bauangaben['eingelegt']> = {
  leiter: { brett: 1 }, hakenseil: { haken: 1, schnur: 1 }, rampe: { brett: 2, klammer: 1 }, sprungfeder: { klebeband: 1 },
  ballonkorb: { schnur: 1, ballon: 1 }, blinklampe: { batterie: 1 }, pappdach: { brett: 1 },
};
const lagenreihe = (art: BauwerkArt): Zelle[] => [
  { art, lage: 'geist_passt', titel: `${art}: passt` }, { art, lage: 'geist_passt_nicht', titel: 'passt nicht' },
  { art, lage: 'baustelle', titel: 'Baustelle leer' }, { art, lage: 'baustelle', angaben: { eingelegt: TEILWEISE[art]! }, titel: 'Baustelle teils' },
  { art, lage: 'im_bau', angaben: { fortschritt: 0.5 }, titel: 'im Bau 50 %' }, { art, lage: 'fertig', titel: 'fertig' },
  { art, lage: 'wackelt', angaben: { fortschritt: 0.7 }, titel: 'wackelt', nach: 0.2 }, { art, lage: 'zerbricht', titel: 'zerbricht', nach: 0.42 },
];
const baureihe = (art: BauwerkArt): Zelle[] => [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => ({ art, lage: 'im_bau', angaben: { fortschritt: f }, titel: `${art} ${Math.round(f * 100)} %` }));
const zerfallreihe = (art: BauwerkArt): Zelle[] => [0.05, 0.2, 0.4, 0.7, 1, 1.3].map((t) => ({ art, lage: 'zerbricht', nach: t, titel: `${art} ${zahl(t)} s` }));
const zeitreihe = (art: BauwerkArt, zeiten: readonly number[]): Zelle[] => zeiten.map((t) => ({ art, lage: 'fertig', benutzt: t, titel: `${art} ${zahl(t)} s` }));

function teiletafel(): void {
  boden();
  const m = dazu(baueTeile({ guete }), 0, 0, 0), spalten = 9, d = 1.5;
  const orte = TEILE.map((art, k): Teillage => ({ id: k + 1, art, x: ((k % spalten) - (spalten - 1) / 2) * d, y: 0, z: Math.floor(k / spalten) * d }));
  // Dahinter dieselben kurz vor dem Verschwinden, einmal in der hellen und einmal in der dunklen Hälfte des Takts.
  const reihen = Math.ceil(TEILE.length / spalten);
  const blink = orte.map((t): Teillage => ({ ...t, id: t.id + 100, z: t.z + reihen * d, rest: 3 }));
  m.zustand([...orte, ...blink]);
  const tief = reihen * 2 * d;
  mensch(1, (-spalten / 2 - 0.1) * d, 0.2);
  spule(0.75);
  sonneAuf(new Vector3(0, 0, tief / 2), 9);
  if (alien) alienkamera(0, 0, tief / 2 - d / 2); else rahme(new Vector3((-spalten / 2 - 0.4) * d, 0, -d / 2), new Vector3((spalten / 2) * d, 0.8, tief - d / 2), new Vector3(0, 0.8, 1));
  for (const t of [...orte, ...blink]) schildAn(t.id > 100 ? 'blinkt' : t.art, t.x, 0, t.z + 0.58);
  zeichne('Teile');
}

/** Ein Ausschnitt der Arena mit allem, was gleichzeitig vorkommen darf: 24 lose Teile, 8 Knöpfe, 6 Bauwerke, 2 Gläser. */
function arena(): void {
  boden();
  ebene(16, 0, -3.4);
  const m = dazu(baueTeile({ guete }), 0, 0, 0);
  const lose = Array.from({ length: 32 }, (_, k): Teillage => {
    const art = k < 24 ? TEILE[k % 8]! : 'knopf', a = k * 2.39996, r = 1 + 0.62 * Math.sqrt(k) * 1.75;
    return { id: k + 1, art, x: Math.cos(a) * r * 1.02, y: 0, z: 0.8 + Math.sin(a) * r * 0.42, ...(k % 11 === 0 ? { rest: 6 } : {}) };
  });
  m.zustand(lose);
  const setz = (art: BauwerkArt, x: number, z: number, lage: Bauwerklage, angaben?: Bauangaben): void => dazu(baueBauwerk(art, { guete }), x, 0, z).zustand(lage, angaben);
  setz('leiter', -6, -3.4, 'fertig');
  setz('rampe', -3, -3.4, 'fertig');
  setz('hakenseil', 0.4, -3.4, 'fertig');
  setz('ballonkorb', 3.4, -1.9, 'fertig');
  setz('pappdach', 6, -1.6, 'fertig');
  setz('sprungfeder', -6.3, 0.9, 'baustelle', { eingelegt: { klebeband: 1 } });
  const g1 = dazu(baueGlas({ guete }), -4, 0, 4), g2 = dazu(baueGlas({ guete }), 4, 0, 4);
  g1.zustand('besetzt');
  g2.zustand('leer');
  mensch(0, -4, 3.8, GLASINNEN.boden, 'steht');
  mensch(1, 1, 2.6);
  mensch(2, -3, 0.4);
  spule(0.8);
  sonneAuf(new Vector3(0, 0, 1), 10);
  if (alien || innerWidth < 1000) alienkamera(0, 0, 0.9); else rahme(new Vector3(-8, 0, -3), new Vector3(8, 1, 5), new Vector3(0, 0.75, 1));
  zeichne('volle Arena');
}

function glaeser(): void {
  boden();
  const reihe: [Glaslage, string, { fortschritt?: number; nach?: number; vorher?: Glaslage }, number][] = [
    ['leer', 'leer', {}, 0], ['besetzt', 'besetzt', {}, 1], ['besetzt', 'zu dritt', {}, 3], ['aufschrauben', 'auf 50 %', { fortschritt: 0.5 }, 1],
    ['aufschrauben', 'auf 100 %', { fortschritt: 1 }, 1], ['springt_auf', 'springt auf', { vorher: 'besetzt', nach: 0.2 }, 1], ['springt_auf', 'offen', { vorher: 'besetzt', nach: 1.2 }, 0],
  ];
  const d = 2.05, halb = (reihe.length * d) / 2, glas: [Glasmodell, (typeof reihe)[number]][] = [];
  reihe.forEach((r, k) => {
    const x = (k + 0.5) * d - halb, g = dazu(baueGlas({ guete }), x, 0, 0);
    g.zustand(r[2].vorher ?? r[0], r[2]);
    glas.push([g, r]);
    GLASPLAETZE[r[3]]!.forEach(([px, pz], j) => mensch(((k + j) % 3) as 0 | 1 | 2, x + px, pz, GLASINNEN.boden, k % 2 ? 'steht' : 'zappelt'));
  });
  spule(1);
  for (const [g, r] of glas) { g.zustand(r[0], r[2]); for (let s = 0; s < (r[2].nach ?? 0.5) * 60; s++) g.aktualisieren(1 / 60); }
  sonneAuf(new Vector3(), halb + 2);
  if (alien) alienkamera(0, 0.8, 0); else rahme(new Vector3(-halb, 0, -1), new Vector3(halb, 2.7, 1), new Vector3(0.05, 0.35, 1));
  reihe.forEach((r, k) => schildAn(r[1], (k + 0.5) * d - halb, 0, 1.05));
  zeichne('Marmeladenglas');
}

function symbole(): void {
  const tafel = document.createElement('div');
  tafel.id = 'symbole';
  for (const [px, grund] of [[24, '#fbf7ec'], [24, '#2d2a32'], [32, '#fbf7ec'], [48, '#fbf7ec'], [Math.min(96, innerWidth / 11), '#fbf7ec']] as const) {
    const zeile = document.createElement('div');
    zeile.style.background = grund;
    for (const art of TEILE) {
      const b = document.createElement('div');
      b.innerHTML = teilsymbol(art);
      b.style.cssText = `width:${px}px;height:${px}px`;
      const s = b.firstElementChild as SVGElement;
      s.setAttribute('width', String(px));
      s.setAttribute('height', String(px));
      zeile.append(b);
    }
    tafel.append(zeile);
  }
  document.body.append(tafel);
}

/** Aufrufe und Dreiecke je Art in beiden Güten, als Tabelle; die Zahlen stehen auch in `window.messung`. */
function messen(): void {
  const zeilen: string[] = ['Art | hoch: Aufrufe, Dreiecke | niedrig: Aufrufe, Dreiecke'];
  const messe = (name: string, baue: (g: Guete) => Modell): void => {
    const je = (['hoch', 'niedrig'] as const).map((g) => { const m = baue(g), z = zaehle([m]); m.entsorgen(); return `${z.aufrufe}, ${zahl(z.dreiecke)}`; });
    zeilen.push(`${name} | ${je.join(' | ')}`);
  };
  for (const art of TEILE) messe(`Teil ${art}`, (g) => baueTeil(art, { guete: g }));
  for (const art of BAUWERKE) messe(`Bauwerk ${art}`, (g) => { const m = baueBauwerk(art, { guete: g }); m.zustand('fertig'); return m; });
  for (const art of BAUWERKE) messe(`Baustelle ${art}, eins fehlt`, (g) => { const m = baueBauwerk(art, { guete: g }); m.zustand('baustelle', { eingelegt: TEILWEISE[art]! }); return m; });
  messe('hakenseil 5 m', (g) => baueBauwerk('hakenseil', { guete: g, hoehe: 5 }));
  messe('Glas', (g) => baueGlas({ guete: g }));
  const text = zeilen.join('\n');
  Object.assign(window, { messung: text });
  stand.style.whiteSpace = 'pre';
  stand.textContent = text;
}

const KANTE = ['leiter', 'hakenseil', 'rampe'] as const, FREI = ['ballonkorb', 'pappdach', 'sprungfeder', 'blinklampe'] as const;
const BILDER: Record<string, () => void> = {
  teile: teiletafel,
  symbole,
  arena,
  glas: glaeser,
  messen,
  verlauf: () => raster(KANTE.map(baureihe), 'im Bau'),
  verlauf2: () => raster(FREI.map(baureihe), 'im Bau'),
  zerfall: () => raster(KANTE.map(zerfallreihe), 'zerbricht'),
  zerfall2: () => raster(FREI.map(zerfallreihe), 'zerbricht'),
  wirkung: () => raster([zeitreihe('ballonkorb', [0.05, 0.2, 0.5, 1, 1.6, 2.4]), zeitreihe('pappdach', [0.05, 0.1, 0.18, 0.3, 0.5, 2]), zeitreihe('sprungfeder', [0.03, 0.07, 0.12, 0.2, 0.8, 1.6]), zeitreihe('blinklampe', [0.02, 0.08, 0.25, 0.5, 0.9, 2])], 'benutzt'),
};
for (const art of BAUWERKE) BILDER[art] = () => raster([lagenreihe(art)], art);
BILDER.kante = () => raster(KANTE.map(lagenreihe), 'an der Kante');
BILDER.frei = () => raster(FREI.map(lagenreihe), 'freistehend');

// ------------------------------------------------------------------ zum Anfassen

function einzeln(): void {
  boden();
  const wahl = [...BAUWERKE, 'glas'] as const;
  type Wahl = (typeof wahl)[number];
  let art: Wahl = wahl.find((a) => a === frage.get('art')) ?? 'leiter', lage = 'fertig', zeit = 0, steigt = -1, kreis = 0.5, neigung = 0.45, weit = 11;
  const kante = [block(6, EBENE.e1, 1, '#b98f5c', 0, EBENE.e1 / 2, -0.5)];
  mensch(1, 1.9, 0.9);
  let bau: Bauwerkmodell | null = null, glas: Glasmodell | null = null;
  const neu = (): void => {
    const alt = bau ?? glas;
    if (alt) { szene.remove(alt.gruppe); alt.entsorgen(); laeuft.splice(laeuft.indexOf(alt), 1); }
    bau = glas = null;
    if (art === 'glas') { glas = dazu(baueGlas({ guete }), 0, 0, 0); lage = 'leer'; } else { bau = dazu(baueBauwerk(art, { guete }), 0, 0, 0); lage = 'fertig'; }
    for (const k of kante) k.visible = art === 'leiter' || art === 'rampe' || art === 'hakenseil';
    knoepfe('zustaende', art === 'glas' ? GLASLAGEN : [...BAUWERKLAGEN, 'benutzen'], () => lage, (n) => { zeit = 0; steigt = n === 'benutzen' ? 0 : -1; if (n === 'benutzen') { lage = 'fertig'; bau?.zustand('fertig'); bau?.benutzen(); } else lage = n; });
  };
  function knoepfe(id: string, namen: readonly string[], ist: () => string, nimm: (name: string) => void): void {
    const leiste = document.getElementById(id)!;
    const male = (): void => { for (const k of leiste.children) k.setAttribute('aria-pressed', String(k.textContent === ist())); };
    leiste.replaceChildren(...namen.map((name) => {
      const k = document.createElement('button');
      k.textContent = name;
      k.onclick = () => { nimm(name); male(); };
      return k;
    }));
    male();
  }
  knoepfe('arten', wahl, () => art, (name) => { art = name as Wahl; neu(); });
  neu();
  sonneAuf(new Vector3(), 6);
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!e.buttons) return;
    kreis -= e.movementX * 0.008;
    neigung = Math.min(1.5, Math.max(0.05, neigung + e.movementY * 0.006));
  });
  renderer.domElement.addEventListener('wheel', (e) => { weit = Math.min(30, Math.max(3, weit * (1 + e.deltaY * 0.001))); }, { passive: true });
  let vorher = performance.now();
  renderer.setAnimationLoop((jetzt) => {
    const dt = Math.min(0.05, (jetzt - vorher) / 1000);
    vorher = jetzt;
    zeit += dt;
    const fortschritt = Math.min(1, zeit / 4);
    if (bau) {
      const fehlt = Math.floor(zeit / 0.9), eingelegt: Bauangaben['eingelegt'] = {};
      bau.teile.slice(0, fehlt).forEach((a) => { eingelegt[a] = (eingelegt[a] ?? 0) + 1; });
      bau.zustand(lage as Bauwerklage, { eingelegt, fortschritt });
      // Der Korb steigt in der Szene, nicht im Modell; hier zum Ansehen genauso schnell wie im Spiel.
      if (steigt >= 0) steigt += dt;
      bau.gruppe.position.y = art === 'ballonkorb' ? Math.min(2 * EBENE.e1, Math.max(0, steigt) * 1.4) : 0;
    }
    glas?.zustand(lage as Glaslage, { fortschritt });
    for (const m of laeuft) m.aktualisieren(dt);
    kamera.fov = 36;
    kamera.updateProjectionMatrix();
    kamera.position.set(Math.sin(kreis) * Math.cos(neigung) * weit, 1.4 + Math.sin(neigung) * weit, Math.cos(kreis) * Math.cos(neigung) * weit);
    kamera.lookAt(0, 1.4, 0);
    zeichne(art);
  });
}

if (bildname) {
  document.body.classList.add('bild');
  (BILDER[bildname] ?? teiletafel)();
  document.title = 'fertig';
} else einzeln();
