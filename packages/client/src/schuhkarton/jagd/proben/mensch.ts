/**
 * Probeseite aller Menschenfiguren. Ohne Schalter zum Anfassen, mit `?bild=` als Standbild:
 *
 *   ?bild=alle              alle nebeneinander, von vorn, von der Seite, von hinten und von oben
 *   ?bild=<zustand>         vier Bilder des Ablaufs: schräg von vorn, von oben, von hinten
 *   ?bild=zustaende         jeder übrige Zustand ein Bild
 *   ?bild=jagd              jeder Zustand der Fangjagd ein Bild, von schräg hinten; `?sicht=oben` von oben
 *   ?bild=<jagdzustand>     vier Bilder des Ablaufs, schräg von hinten und von oben, mit echter Bewegung
 *   ?bild=sprint            Laufen mit 4,2 m/s, sechs Bilder eines Doppelschritts
 *   ?bild=tanzen            der ganze Tanz des Churros in 48 Bildern von vorn; `?ab=4&takt=0.1` zeigt ein Stück genauer
 *   ?bild=fern              alle aus 15 m Höhe, senkrecht und schräg
 *   ?bild=liegt&tippt=4     geschleudert statt umgeworfen, und so oft je Sekunde drückt er sich hoch (0 = gar nicht)
 *   ?nur=5                  nur diese Figuren (Nummern durch Komma), dafür groß
 *   ?guete=niedrig          wie am schwachen Handy
 *
 * Standbilder rechnen mit festen Zeitschritten, also zeigt derselbe Aufruf immer dasselbe Bild.
 */
import {
  ACESFilmicToneMapping, BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshToonMaterial,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, Vector3, WebGLRenderer, type Object3D,
} from 'three';

import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import { KLETTERN, SCHLAG, SCHLUPF, WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { baueMensch, type Menschfigur } from '../../modelle/mensch';
import { JAGDZUSTAENDE, KANTENABSTAND, ZIEHDAUER } from '../../modelle/mensch/jagdzustaende';
import { SABOTAGEHALTUNGEN } from '../../modelle/mensch/sabotagehaltungen';
import { ZUSTAENDE, type Zustandsname } from '../../modelle/mensch/zustaende';
import { hub, RANDHOCH, type Schlupfweise } from '../schlupf';

const frage = new URLSearchParams(location.search);
const guete = frage.get('guete') === 'niedrig' ? 'niedrig' : 'hoch';
const bild = frage.get('bild');
const BILD = 1 / 60;

const TEMPO: Partial<Record<Zustandsname, number>> = { laufen: 2.4, unangreifbar: 4.2, zieht_hoch: 2 };
const tippt = frage.has('tippt') ? Number(frage.get('tippt')) : null;
/** Beim Liegen ist das Tempo die Zeit, die noch bleibt. */
const tempoBei = (z: Zustandsname, t: number): number => (z === 'federt' ? Math.sin(Math.min(1, t / 0.4) * (Math.PI / 2)) : z === 'stoesst' ? Math.min(1, t / 0.1) : z === 'schnellt' ? 0.51 : z === 'klebt' ? Math.max(0, WURF.klebt + WURF.loest + WURF.danach - t) : z === 'liegt_bauch' ? Math.max(0, WURF.danach - t) : z === 'liegt' ? Math.max(0, tippt === null ? SCHLAG.liegen - t : Math.max(WURF.aufrappeln.schnellstens - t, WURF.liegen - t - WURF.aufrappeln.je * Math.floor(t * tippt))) : z === 'staunt' ? 2 - t : z === 'dreht_kurbel' || istSabotage(z) ? t : TEMPO[z] ?? 0);
/** Bei den Sabotagen ist es die Zeit seit dem Druck, an der Kurbel die Umdrehungen, beim Staunen die, bis es kracht. */
function istSabotage(z: string): boolean { return z in SABOTAGEHALTUNGEN; }
/** Wann die vier Bilder entstehen: Beginn und Abstand in Sekunden. */
const TAKT: Partial<Record<Zustandsname, readonly [number, number]>> = {
  stehen: [1, 1.7], laufen: [1, 0.09], gehoben: [1, 0.6], zappeln: [1, 0.08], jubeln: [0.9, 0.12], tanzen: [5, 0.12],
};

type Jagdname = keyof typeof JAGDZUSTAENDE;
const istJagd = (z: string): z is Jagdname => z in JAGDZUSTAENDE;
type Schlupfname = Extract<Jagdname, `${Schlupfweise}_${string}`>;
const istSchlupf = (z: string): z is Schlupfname => /_(hinein|heraus)$/.test(z);
const weiseIn = (z: Schlupfname): Schlupfweise => z.split('_')[0] as Schlupfweise;
/** Wann im Ablauf die vier Bilder entstehen, in Sekunden, und welches davon in die Übersicht kommt. */
const PHASEN: Record<Exclude<Jagdname, Schlupfname>, { zeiten: readonly [number, number, number, number]; zeigt: number }> = {
  springt: { zeiten: [0.05, 0.12, 0.22, 0.34], zeigt: 2 }, faellt: { zeiten: [0.1, 0.32, 0.45, 0.62], zeigt: 1 }, zieht_hoch: { zeiten: [0.05, 0.14, 0.23, 0.34], zeigt: 1 },
  quetscht: { zeiten: [0.3, 0.5, 0.7, 0.9], zeigt: 1 }, kriecht: { zeiten: [0.8, 0.95, 1.1, 1.25], zeigt: 1 }, knackt: { zeiten: [0.8, 1, 1.2, 1.4], zeigt: 1 }, dreht_kurbel: { zeiten: [1, 1.25, 1.5, 1.75], zeigt: 1 },
  klettert: { zeiten: [0.3, 0.5, 0.7, 0.9], zeigt: 1 }, faehrt: { zeiten: [0.3, 0.5, 0.7, 0.9], zeigt: 1 }, haengt_im_auto: { zeiten: [0.2, 0.4, 0.6, 0.8], zeigt: 1 },
  haelt_ohren: { zeiten: [0.3, 0.5, 0.7, 0.9], zeigt: 1 }, drueckt_sie: { zeiten: [0.2, 0.5, 0.8, 1.1], zeigt: 2 },
  schwimmt: { zeiten: [0.3, 0.5, 0.7, 0.9], zeigt: 1 },
  federt: { zeiten: [0.04, 0.14, 0.26, 0.4], zeigt: 3 }, stoesst: { zeiten: [0.03, 0.06, 0.08, 0.1], zeigt: 2 }, schnellt: { zeiten: [0.06, 0.2, 0.34, 0.48], zeigt: 1 },
  netz_lauert: { zeiten: [0.3, 0.6, 0.9, 1.2], zeigt: 1 }, netz_drueber: { zeiten: [0.1, 0.24, 0.36, 0.54], zeigt: 2 }, netz_baeuchlings: { zeiten: [0.1, 0.22, 0.34, 0.5], zeigt: 2 }, netz_vorbei: { zeiten: [0.14, 0.26, 0.36, 0.5], zeigt: 1 },
  netz_hecht: { zeiten: [0.14, 0.26, 0.38, 0.52], zeigt: 1 }, netz_limbo: { zeiten: [0.1, 0.24, 0.38, 0.54], zeigt: 2 }, netz_zuckt: { zeiten: [0.06, 0.14, 0.22, 0.4], zeigt: 1 }, netz_wirft: { zeiten: [0.1, 0.24, 0.38, 0.52], zeigt: 1 },
  rutscht: { zeiten: [0.1, 0.4, 0.6, 0.8], zeigt: 1 }, reisst: { zeiten: [0.15, 0.4, 0.7, 1.3], zeigt: 1 },
  unangreifbar: { zeiten: [0.8, 0.9, 1, 1.1], zeigt: 2 }, im_glas: { zeiten: [0.4, 2, 3.4, 7], zeigt: 2 },
  dreht_rad: { zeiten: [0.24, 0.46, 0.66, 1.2], zeigt: 1 }, kurbelt: { zeiten: [0.3, 0.42, 0.56, 1.24], zeigt: 1 }, schiebt: { zeiten: [0.15, 0.36, 0.6, 0.86], zeigt: 2 }, zieht_ab: { zeiten: [0.15, 0.4, 0.7, 0.98], zeigt: 2 }, drueckt: { zeiten: [0.05, 0.18, 0.5, 0.7], zeigt: 2 }, staunt: { zeiten: [0.3, 1.4, 1.95, 2.9], zeigt: 1 },
  auf_dem_tier: { zeiten: [0.3, 0.4, 0.5, 0.6], zeigt: 1 }, an_der_wand: { zeiten: [0.3, 0.45, 0.6, 3.4], zeigt: 1 }, segelt: { zeiten: [0.1, 0.3, 0.5, 0.8], zeigt: 2 }, holt_aus: { zeiten: [0.04, 0.1, 0.16, 0.24], zeigt: 2 },
  // Alle im Aquarium, mit Wasser und Luftblase darum: wasser.html.
  taucht: { zeiten: [0.3, 0.6, 0.9, 1.2], zeigt: 1 }, laeuft_am_grund: { zeiten: [0.3, 0.6, 0.9, 1.2], zeigt: 1 }, haengt_am_fisch: { zeiten: [0.3, 0.6, 0.9, 1.2], zeigt: 1 }, zappelt_nass: { zeiten: [0.3, 0.6, 0.9, 1.2], zeigt: 1 }, knackt_nass: { zeiten: [0.3, 0.6, 0.9, 1.2], zeigt: 1 }, elektrisiert: { zeiten: [0.1, 0.4, 0.7, 1], zeigt: 1 }, wirbelt: { zeiten: [0.1, 0.3, 0.5, 0.8], zeigt: 1 }, schuettelt: { zeiten: [0.1, 0.25, 0.4, 0.6], zeigt: 1 },
  traegt_hoch: { zeiten: [0.3, 0.45, 0.6, 0.75], zeigt: 1 },
  am_feuer: { zeiten: [0.4, 1.2, 2, 2.8], zeigt: 1 }, reitet: { zeiten: [0.3, 0.4, 0.5, 0.6], zeigt: 1 }, winkt: { zeiten: [0.3, 0.43, 0.56, 0.7], zeigt: 1 }, surft: { zeiten: [0.3, 0.6, 0.9, 1.2], zeigt: 1 }, haengt_dran: { zeiten: [0.3, 0.6, 0.9, 1.2], zeigt: 1 }, spaeht: { zeiten: [0.3, 0.6, 0.9, 1.2], zeigt: 1 }, haut_drauf: { zeiten: [0.3, 0.6, 0.9, 1.2], zeigt: 1 }, haelt_sich: { zeiten: [0.3, 0.6, 0.9, 1.2], zeigt: 1 },
  fliegt: { zeiten: [0.05, 0.15, 0.27, 0.4], zeigt: 1 }, klebt: { zeiten: [0.1, 1.5, 3.4, 3.9], zeigt: 1 }, liegt_bauch: { zeiten: [0.1, 0.8, 1.25, 1.5], zeigt: 1 }, liegt: { zeiten: tippt === null ? [0.06, 0.4, 0.98, 1.12] : [0.4, 1.3, 2.55, 3.75], zeigt: 1 },
};
const phasenVon = (z: Jagdname): { zeiten: readonly [number, number, number, number]; zeigt: number } => (istSchlupf(z) ? { zeiten: [0.05, 0.1, 0.15, 0.2], zeigt: 1 } : PHASEN[z]);
const SCHWERE = 22, FALLHOEHE = 1.6, KANTE = 0.7;

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: bild !== null });
renderer.setPixelRatio(Math.min(devicePixelRatio, guete === 'hoch' ? 2 : 1.5));
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = guete === 'hoch';
renderer.shadowMap.type = PCFShadowMap;
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);

const szene = new Scene();
szene.background = new Color('#efe6d2');
szene.add(new HemisphereLight('#ffffff', '#c9b48c', 1.6));
const sonne = new DirectionalLight('#fff3da', 2);
sonne.position.set(3.5, 7, 4.5);
sonne.castShadow = true;
sonne.shadow.mapSize.set(2048, 2048);
sonne.shadow.radius = 5;
sonne.shadow.bias = -0.0006;
sonne.shadow.normalBias = 0.03;
Object.assign(sonne.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 22 });
szene.add(sonne);
const stoff = (farbe: string): MeshToonMaterial => new MeshToonMaterial({ color: farbe });
const boden = new Mesh(new PlaneGeometry(40, 40), stoff('#e2d3b0'));
boden.rotation.x = -Math.PI / 2;
boden.receiveShadow = true;
szene.add(boden);

/** Schlichte Gegenstände, damit man sieht, woran die Figur drückt oder sich hochzieht. */
function kiste(b: number, h: number, t: number, farbe: string): Mesh {
  const m = new Mesh(new BoxGeometry(b, h, t).translate(0, h / 2, 0), stoff(farbe));
  m.castShadow = m.receiveShadow = true;
  return m;
}
/** Schlichter Ersatz; die echten Bauteile stehen in jagd/modelle und haben eine eigene Probeseite. */
function jagdrequisite(z: Jagdname, g: Group): Object3D | null {
  if (z === 'zieht_hoch') {
    const m = kiste(0.86, KANTE, 0.7, '#c9a06a');
    m.position.z = KANTENABSTAND + 0.35;
    g.add(m);
  } else if (z === 'klettert') {
    const m = kiste(1.1, 3, 0.5, '#5e8a4a');
    m.position.z = 0.3 + 0.25;
    g.add(m);
  } else if (z === 'knackt') {
    const m = kiste(0.9, 0.7, 0.5, '#6d3b52');
    m.position.z = 0.7;
    g.add(m);
  } else if (z === 'klettert_hinein') {
    const m = kiste(1.6, RANDHOCH, 0.12, '#c2604f');
    m.position.z = 0.36;
    g.add(m);
  } else return null;
  return g;
}
/** Bewegt die Figur so, wie es später das Spiel tut, und sagt, was sie dabei gerade ist. */
function fahre(z: Jagdname, t: number, g: Object3D): Zustandsname {
  g.position.set(0, 0, 0);
  if (z === 'springt') g.position.y = Math.max(0, 6.96 * t - (SCHWERE / 2) * t * t);
  else if (z === 'faellt') {
    g.position.y = Math.max(0, FALLHOEHE - (SCHWERE / 2) * t * t);
    if (g.position.y === 0) return 'stehen';
  } else if (z === 'schnellt') g.position.y = Math.max(0, 5.6 * t - (SCHWERE / 2) * t * t);
  else if (z === 'fliegt') g.position.y = Math.max(0, 5 * t - (SCHWERE / 2) * t * t);
  else if (z === 'klettert') g.position.y = KLETTERN.hinauf * t;
  else if (istSchlupf(z)) { const u = Math.min(1, t / SCHLUPF.dauer); g.position.set(0, hub(weiseIn(z), t), 0.7 * u * u * (3 - 2 * u)); }
  else if (z === 'zieht_hoch') {
    const u = Math.min(1, t / ZIEHDAUER), w = u * u * (3 - 2 * u);
    g.position.set(0, KANTE * w, (KANTENABSTAND + 0.12) * Math.max(0, w * 1.6 - 0.6));
  }
  return z;
}
/** Spielt den Ablauf von `von` bis `bis` in festen Schritten. */
function spiele(z: Jagdname, von: number, bis: number): void {
  for (let n = Math.round(von / BILD) + 1; n <= Math.round(bis / BILD); n++) for (const p of plaetze) {
    p.figur.zustand(fahre(z, n * BILD, p.figur.gruppe), tempoBei(z, n * BILD));
    p.figur.aktualisieren(BILD);
  }
}

const requisite = (z: Zustandsname): Object3D | null => (istJagd(z) ? jagdrequisite(z, new Group()) : null);

interface Platz { figur: Menschfigur; traeger: Group; beiwerk: Object3D | null }
const nur = frage.get('nur')?.split(',').map(Number);
const plaetze: Platz[] = SKINS.filter((s) => nur?.includes(s) ?? true).map((farbe) => {
  const figur = baueMensch({ farbe, guete }), traeger = new Group();
  traeger.add(figur.gruppe);
  szene.add(traeger);
  return { figur, traeger, beiwerk: null };
});

/** Setzt die Figuren in eine Reihe. */
function reihe(abstand: number, gier = 0): void {
  plaetze.forEach((p, i) => { p.traeger.position.set((i - (plaetze.length - 1) / 2) * abstand, 0, 0); p.traeger.rotation.set(0, gier, 0); });
}

function stelle(z: Zustandsname): void {
  reihe(ABSTAND[z] ?? 0.92);
  plaetze.forEach((p) => {
    p.beiwerk?.removeFromParent();
    p.beiwerk = requisite(z);
    if (p.beiwerk) p.traeger.add(p.beiwerk);
    p.figur.gruppe.position.set(0, 0, 0);
    p.figur.zustand(z, tempoBei(z, 0));
    p.figur.gruppe.position.y = z === 'gehoben' || z === 'zappeln' ? 0.55 : 0;
  });
}

const rechne = (dauer: number): void => {
  for (let n = Math.round(dauer / BILD); n > 0; n--) for (const p of plaetze) p.figur.aktualisieren(BILD);
};

interface Blick { von: readonly [number, number, number]; auf: readonly [number, number, number]; weit?: number }
const VORN: Blick = { von: [1.5, 2, 5.2], auf: [0, 0.6, 0], weit: 21 };
const OBEN: Blick = { von: [0, 5.2, 3.4], auf: [0, 0.45, 0], weit: 20 };
const HINTEN: Blick = { von: [-1.5, 2.2, -5.2], auf: [0, 0.6, 0], weit: 21 };
const ABSTAND: Partial<Record<Zustandsname, number>> = { zappeln: 1.1, knackt: 1.3 };
const kamera = new PerspectiveCamera(30, 1, 0.1, 80);

/** Zeichnet in ein Feld eines Rasters; `x`, `y` zählen von oben links. */
function zelle(x: number, y: number, spalten: number, zeilen: number, b: Blick, titel = '', breit = 3): void {
  // Der Ausschnitt ist für fünf nebeneinander gemacht.
  const breite = breit * ((plaetze.length + 1) / 5);
  const w = innerWidth / spalten, h = innerHeight / zeilen;
  renderer.setViewport(x * w, innerHeight - (y + 1) * h, w, h);
  renderer.setScissor(x * w, innerHeight - (y + 1) * h, w - 1, h - 1);
  renderer.setScissorTest(true);
  kamera.aspect = w / h;
  kamera.fov = b.weit ?? 30;
  // Schmale Felder zeigen denselben Ausschnitt in der Breite, statt die Äußeren abzuschneiden.
  const soll = breite;
  if (kamera.aspect < soll) kamera.fov = (Math.atan(Math.tan((kamera.fov * Math.PI) / 360) * (soll / kamera.aspect)) * 360) / Math.PI;
  kamera.position.set(...b.von);
  kamera.lookAt(...b.auf);
  kamera.updateProjectionMatrix();
  renderer.render(szene, kamera);
  if (!titel) return;
  const s = document.createElement('div');
  s.className = 'schild';
  s.textContent = titel;
  s.style.left = `${x * w + 6}px`;
  // Unten links, denn oben stehen die Mützen.
  s.style.bottom = `${innerHeight - (y + 1) * h + 5}px`;
  document.body.append(s);
}

const zustandsnamen = Object.keys(ZUSTAENDE) as Zustandsname[];
const jagdnamen = Object.keys(JAGDZUSTAENDE) as Jagdname[];

const JAGD_HINTEN: Blick = { von: [-2.1, 2.7, -6.2], auf: [0, 0.6, 0.05], weit: 20 };
const JAGD_OBEN: Blick = { von: [0, 5.6, -2.4], auf: [0, 0.4, 0.1], weit: 20 };
/** Stehend, ohne Rest vom vorigen Zustand. */
function ausgangslage(z: Jagdname): void {
  stelle('stehen');
  rechne(0.8);
  reihe(ABSTAND[z] ?? 1.05);
  for (const p of plaetze) {
    p.beiwerk = requisite(z);
    if (p.beiwerk) p.traeger.add(p.beiwerk);
  }
}
/** Die Kamera geht mit nach oben, sonst springt die Figur aus dem Bild. */
function zeigeJagd(z: Jagdname, x: number, y: number, spalten: number, zeilen: number, oben: boolean, titel: string): void {
  const b = oben ? JAGD_OBEN : JAGD_HINTEN, h = plaetze[0]!.figur.gruppe.position.y, hoch = ([a, c, d]: readonly [number, number, number]): [number, number, number] => [a, c + h, d];
  zelle(x, y, spalten, zeilen, { ...b, von: hoch(b.von), auf: hoch(b.auf) }, titel, 2.6 * ((ABSTAND[z] ?? 1.05) / 1.05));
}

function standbild(name: string): void {
  document.body.classList.add('bild');
  const oben = frage.get('sicht') === 'oben';
  if (name === 'alle') {
    reihe(0.95);
    rechne(0.8);
    const nah: Blick = { von: [0, 1.15, 5.2], auf: [0, 0.6, 0], weit: 16 };
    zelle(0, 0, 2, 2, nah, 'vorn');
    reihe(0.95, 0.7);
    rechne(0.6);
    zelle(1, 0, 2, 2, { ...nah, von: [0, 1.9, 5] }, 'schräg vorn');
    reihe(0.95, Math.PI);
    rechne(0.6);
    zelle(0, 1, 2, 2, { ...nah, von: [0, 1.7, 5] }, 'hinten (Kamera der Menschen)');
    reihe(0.95, 0);
    rechne(0.6);
    zelle(1, 1, 2, 2, { von: [0, 4.6, 3.1], auf: [0, 0.4, 0], weit: 17 }, 'oben (Kamera des Aliens)');
  } else if (name === 'zustaende') {
    zustandsnamen.filter((z) => !istJagd(z)).forEach((z, i) => {
      stelle(z);
      rechne(TAKT[z]![0]);
      zelle(i % 3, Math.floor(i / 3), 3, 2, oben ? OBEN : VORN, z);
    });
  } else if (name === 'jagd') {
    jagdnamen.forEach((z, i) => { const { zeiten, zeigt } = phasenVon(z); ausgangslage(z); spiele(z, 0, zeiten[zeigt]!); zeigeJagd(z, i % 4, Math.floor(i / 4), 4, Math.ceil(jagdnamen.length / 4), oben, z); });
  } else if (name === 'sprint') {
    stelle('laufen');
    reihe(1.05, Math.PI / 2);
    for (const p of plaetze) p.figur.zustand('laufen', 4.2);
    rechne(1);
    for (let i = 0; i < 6; i++) {
      if (i) rechne(0.05);
      zelle(i % 3, Math.floor(i / 3) * 2, 3, 4, { von: [0, 1.1, 5.2], auf: [0, 0.55, 0], weit: 20 }, `4,2 m/s · ${i * 50} ms`, 2.5);
      zelle(i % 3, Math.floor(i / 3) * 2 + 1, 3, 4, { von: [0, 5.2, 3.2], auf: [0, 0.4, 0], weit: 20 }, '', 2.5);
    }
  } else if (name === 'tanzen') {
    const ab = Number(frage.get('ab') ?? 0.1), takt = Number(frage.get('takt') ?? 0.24);
    stelle('stehen');
    rechne(0.5);
    stelle('tanzen');
    rechne(ab);
    for (let i = 0; i < 48; i++) {
      if (i) rechne(takt);
      zelle(i % 12, Math.floor(i / 12), 12, 4, { von: [0, 0.75, 6], auf: [0, 0.55, 0], weit: 12.5 }, (ab + i * takt).toFixed(2), 0.1);
    }
  } else if (name === 'fern') {
    // Jeder tut etwas anderes, wie im Spiel; so sieht man, ob Farbe und Umriss reichen.
    const wer: readonly (readonly [Zustandsname, number, number, number])[] = [['laufen', -2.2, 0.4, 2.2], ['kriecht', 0.2, 1.2, -0.9], ['zappeln', 2.3, -0.6, 0.6], ['laufen', -1.2, -1.9, 0.5], ['stehen', 1, 2.7, -0.4], ['laufen', 2.6, 2.1, -2.4], ['laufen', -2.9, 2.5, 1.2], ['stehen', 0.9, -2.7, 0.3],
      ['laufen', -4.2, -0.9, 1.1], ['klettert', 4.2, 0.6, -1.4], ['jubeln', -3.4, -2.9, 0.2], ['kriecht', 3.4, -2.6, 2.6], ['laufen', -0.9, 1.6, -0.5]];
    plaetze.forEach((p, i) => {
      const [z, x, tiefe, gier] = wer[i]!;
      p.traeger.position.set(x, 0, tiefe);
      p.traeger.rotation.y = gier;
      p.figur.zustand(z, TEMPO[z] ?? 0);
      });
    rechne(1.1);
    zelle(0, 0, 2, 1, { von: [0, 15, 0.01], auf: [0, 0, 0], weit: 24 }, '15 m, senkrecht', 0.9);
    zelle(1, 0, 2, 1, { von: [0, 15, 9], auf: [0, 0, 0], weit: 21 }, '15 m, schräg', 0.9);
  } else if (istJagd(name)) {
    ausgangslage(name);
    let vor = 0;
    phasenVon(name).zeiten.forEach((t, i) => {
      spiele(name, vor, t);
      vor = t;
      zeigeJagd(name, i, 0, 4, 2, false, `${name} · ${t.toFixed(2).replace('.', ',')} s`);
      zeigeJagd(name, i, 1, 4, 2, true, '');
    });
  } else if (name in ZUSTAENDE) {
    const z = name as Zustandsname, [ab, takt] = TAKT[z]!;
    stelle(z);
    rechne(ab);
    for (let i = 0; i < 4; i++) {
      if (i) rechne(takt);
      const eng = 2.3 * Math.max(1.06, (ABSTAND[z] ?? 0) / 0.92);
      zelle(i, 0, 4, 3, VORN, `${z} · ${(ab + i * takt).toFixed(2).replace('.', ',')} s`, eng);
      zelle(i, 1, 4, 3, OBEN, '', eng);
      zelle(i, 2, 4, 3, HINTEN, '', eng);
    }
  }
}

/** Aufrufe und Dreiecke für ein Bild mit allen, ohne Boden und Beiwerk. */
function messe(): { aufrufe: number; dreiecke: number; msJeBild: number } {
  const versteckt = szene.children.filter((k) => k.visible && k instanceof Mesh);
  for (const v of versteckt) v.visible = false;
  renderer.info.reset();
  renderer.setScissorTest(false);
  kamera.position.set(0, 1.5, 6);
  kamera.lookAt(0, 0.5, 0);
  renderer.render(szene, kamera);
  const { calls, triangles } = renderer.info.render;
  for (const v of versteckt) v.visible = true;
  const n = 600, start = performance.now();
  for (let i = 0; i < n; i++) for (const p of plaetze) p.figur.aktualisieren(BILD);
  return { aufrufe: calls, dreiecke: triangles, msJeBild: (performance.now() - start) / n };
}

function zumAnfassen(): void {
  let jetzt: Zustandsname = 'stehen';
  let dreh = 0.3, neigung = 0.32, weite = 6, ablauf = 0;
  const leiste = document.querySelector<HTMLElement>('#leiste')!, stand = document.querySelector<HTMLElement>('#stand')!;
  const knopf = (text: string, tun: () => void): void => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.addEventListener('click', tun);
    leiste.append(b);
  };
  const markiere = (): void => { for (const b of leiste.children) b.setAttribute('aria-pressed', String(b.textContent === jetzt)); };
  for (const z of zustandsnamen) knopf(z, () => {
    jetzt = z;
    ablauf = 0;
    for (const p of plaetze) { p.figur.gruppe.position.set(0, 0, 0); p.figur.gruppe.rotation.y = 0; }
    stelle(z);
    markiere();
  });
  reihe(1.1);
  markiere();

  let zieht = false;
  const c = renderer.domElement;
  c.addEventListener('pointerdown', (e) => { zieht = true; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointerup', () => { zieht = false; });
  c.addEventListener('pointercancel', () => { zieht = false; });
  c.addEventListener('pointermove', (e) => {
    if (!zieht) return;
    dreh -= e.movementX * 0.008;
    neigung = Math.min(1.5, Math.max(0.02, neigung + e.movementY * 0.006));
  });
  c.addEventListener('wheel', (e) => { weite = Math.min(14, Math.max(2.5, weite * (1 + e.deltaY * 0.001))); }, { passive: true });

  let vorher = performance.now(), n = 0, seit = vorher;
  const auf = new Vector3(0, 0.5, 0);
  renderer.setAnimationLoop((jetztMs: number) => {
    const dt = Math.min(0.1, Math.max(0, (jetztMs - vorher) / 1000));
    vorher = jetztMs;
    for (const p of plaetze) {
      if (istJagd(jetzt)) {
        // Jeder Ablauf beginnt nach kurzer Pause von vorn; was keinen Anfang hat, läuft einfach weiter.
        const einmalig = istSchlupf(jetzt) || ['springt', 'faellt', 'zieht_hoch', 'fliegt', 'liegt'].includes(jetzt), t = einmalig ? ablauf % 1.8 : ablauf;
        const da = fahre(jetzt, t, p.figur.gruppe), unten = istSchlupf(jetzt) ? t > SCHLUPF.dauer : einmalig && t > 0.4 && (jetzt === 'zieht_hoch' ? t > 1.1 : jetzt === 'liegt' ? t > SCHLAG.liegen : p.figur.gruppe.position.y === 0);
        p.figur.zustand(unten ? 'stehen' : da, tempoBei(jetzt, t));
      }
      p.figur.aktualisieren(dt);
    }
    ablauf += dt;
    renderer.info.reset();
    kamera.aspect = innerWidth / innerHeight;
    kamera.fov = 30;
    kamera.position.set(Math.sin(dreh) * Math.cos(neigung), Math.sin(neigung), Math.cos(dreh) * Math.cos(neigung)).multiplyScalar(weite).add(auf);
    kamera.lookAt(auf);
    kamera.updateProjectionMatrix();
    renderer.render(szene, kamera);
    n++;
    if (jetztMs - seit > 500) {
      const { calls, triangles } = renderer.info.render;
      stand.textContent = `${guete} · ${Math.round((n * 1000) / (jetztMs - seit))} Bilder/s · ${calls} Aufrufe · ${triangles.toLocaleString('de')} Dreiecke`;
      n = 0;
      seit = jetztMs;
    }
  });
}

const passe = (): void => renderer.setSize(innerWidth, innerHeight);
passe();
Object.assign(window, { messe });
if (bild) {
  standbild(bild);
  document.body.dataset.fertig = 'ja';
} else {
  addEventListener('resize', passe);
  zumAnfassen();
}
