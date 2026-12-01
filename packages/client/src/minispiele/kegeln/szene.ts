/**
 * Die Kegelhalle als reines three-Modul: gebaut einmal beim Öffnen, ohne
 * React. Die Bühne (Buehne.tsx) bewegt danach nur noch Kugel, Kegel, Werfer,
 * Kamera und Publikum.
 *
 * Maße wie in der Physik (game-kegeln/bahn.ts): Meter, Foullinie bei z = 0,
 * die Kegel bei z ≈ −18,3. Unsere Bahn liegt bei x = 0, links und rechts je
 * zwei Nachbarbahnen mit eigenen Kegeln, dahinter Tribünen mit Publikum.
 *
 * Grafik: Der Pinguin-Kegel ist ein Drehkörper mit genau dem Umriss der
 * Physik und der Rundum-Textur aus dem codex-Konzept (art/kegeln). Holz,
 * Neon und Licht sind gerechnet (Leinwand-Texturen), damit die Halle fast
 * nichts zu laden hat; geladen werden nur kegel.webp, wand.webp und die
 * beiden Golf-Modelle (Werfer und Zuschauer).
 */
import {
  AdditiveBlending, BoxGeometry, FrontSide, MeshLambertMaterial, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry,
  CylinderGeometry, DoubleSide, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping, SphereGeometry, SRGBColorSpace,
  type Texture, TextureLoader, Vector2,
} from 'three';
import { BAHN_HALB, BETT_ENDE, KEGEL, KEGEL_HOEHE, KEGEL_UMRISS, KUGEL_R, RINNE_BREITE, RINNE_TIEFE } from '@brauweg/game-kegeln/bahn';

export const BAHN_ABSTAND = 1.95;
export const NACHBARN = [-2, -1, 1, 2] as const;
const ANLAUF_ENDE = 4.6;
const HALLE_HINTEN = 9.5;
const DECKE = 4.4;
export const BLENDE_Z = -17.92;
export const BLENDE_UNTEN = 0.78;
export const KEHRER_Z = -18.0;

// ---------------------------------------------------------------------------
// Texturen aus der Leinwand
// ---------------------------------------------------------------------------

function leinwand(b: number, h: number, mal: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const el = document.createElement('canvas');
  el.width = b; el.height = h;
  const c = el.getContext('2d')!;
  mal(c);
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Ahornbahn: 39 Bretter längs, Pfeile bei 4,6 m, Punkte bei 2,1 m, Foullinie. Oben in der Textur ist hinten (Kegel). */
function bahnHolz(): CanvasTexture {
  const B = 256, H = 2048, laenge = ANLAUF_ENDE - BETT_ENDE;
  const zu = (z: number) => ((ANLAUF_ENDE - z) / laenge) * H;
  return leinwand(B, H, (c) => {
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 39; i++) {
      const x = (i / 39) * B, w = B / 39 + 0.5;
      const hell = 0.86 + r() * 0.12;
      c.fillStyle = `rgb(${Math.round(222 * hell)},${Math.round(168 * hell)},${Math.round(104 * hell)})`;
      c.fillRect(x, 0, w, H);
      // Maserung
      c.globalAlpha = 0.12;
      for (let k = 0; k < 26; k++) {
        c.fillStyle = r() > 0.5 ? '#7a4a22' : '#fff1d0';
        c.fillRect(x + r() * w, r() * H, 0.6, 30 + r() * 220);
      }
      c.globalAlpha = 1;
      c.fillStyle = 'rgba(60,30,10,0.35)';
      c.fillRect(x, 0, 0.7, H);
    }
    // Kegelbett heller (Ahorn), Anlauf etwas dunkler
    c.fillStyle = 'rgba(255,240,210,0.16)';
    c.fillRect(0, 0, B, zu(-BAHN_HALB * 0 - 17.6));
    c.fillStyle = 'rgba(40,20,10,0.16)';
    c.fillRect(0, zu(0), B, H - zu(0));
    // Foullinie
    c.fillStyle = '#1b1020';
    c.fillRect(0, zu(0) - 3, B, 6);
    // Punkte bei 2,1 m und Pfeile bei ~4,6 m (jedes fünfte Brett)
    const brett = (n: number) => ((n + 0.5) / 39) * B;
    c.fillStyle = '#2a1535';
    for (const n of [3, 5, 8, 11, 14, 19, 24, 27, 30, 33, 35]) { c.beginPath(); c.arc(brett(n), zu(-2.1), 2.2, 0, Math.PI * 2); c.fill(); }
    for (const n of [4, 9, 14, 19, 24, 29, 34]) {
      const spitze = zu(-4.4 - Math.abs(n - 19) * 0.09);
      c.beginPath(); c.moveTo(brett(n), spitze); c.lineTo(brett(n) - 3.2, spitze + 26); c.lineTo(brett(n) + 3.2, spitze + 26); c.closePath(); c.fill();
    }
    // Kegelpunkte
    c.fillStyle = 'rgba(40,20,30,0.55)';
    for (const k of KEGEL) { c.beginPath(); c.ellipse(B / 2 + (k.x / (BAHN_HALB * 2)) * B, zu(k.z), 3, 1.5, 0, 0, Math.PI * 2); c.fill(); }
  });
}

function neonStreifen(farbe: string): CanvasTexture {
  return leinwand(4, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, farbe); g.addColorStop(1, '#ffffff');
    c.fillStyle = g; c.fillRect(0, 0, 4, 64);
  });
}

/** Weicher Schatten unter Kugel und Kegeln (statt Schattenkarten: am Handy billiger). */
export function schattenTextur(): CanvasTexture {
  return leinwand(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
}

/** Marmorierte Kugel in der Farbe des Spielers. */
export function kugelTextur(farbe: string): CanvasTexture {
  const basis = new Color(farbe);
  return leinwand(256, 128, (c) => {
    c.fillStyle = `#${basis.getHexString()}`; c.fillRect(0, 0, 256, 128);
    let s = 11;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 60; k++) {
      const hell = basis.clone().offsetHSL(0, 0, (r() - 0.4) * 0.35);
      c.strokeStyle = `#${hell.getHexString()}`; c.globalAlpha = 0.35; c.lineWidth = 2 + r() * 8;
      c.beginPath(); c.moveTo(r() * 256, r() * 128);
      c.bezierCurveTo(r() * 256, r() * 128, r() * 256, r() * 128, r() * 256, r() * 128); c.stroke();
    }
    c.globalAlpha = 1;
    // Drei Grifflöcher
    c.fillStyle = '#0b0710';
    for (const [x, y, rr] of [[60, 52, 7], [76, 44, 6], [76, 62, 6]] as const) { c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.fill(); }
  });
}

// ---------------------------------------------------------------------------
// Kegel
// ---------------------------------------------------------------------------

/** Drehkörper mit dem Umriss der Physik; v läuft mit der Höhe (nicht mit dem Punktindex wie bei LatheGeometry). */
export function kegelGeometrie(segmente = 20, verfeinern = true): LatheGeometry {
  // Umriss etwas verfeinern (Catmull-Rom über die Messpunkte).
  const p = KEGEL_UMRISS.map(([y, r]) => new Vector2(r, y));
  const fein: Vector2[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!;
    for (let k = 0; k < (verfeinern ? 2 : 1); k++) {
      const t = k / (verfeinern ? 2 : 1), t2 = t * t, t3 = t2 * t;
      const f = (u: number, v: number, w: number, x: number) => 0.5 * (2 * v + (-u + w) * t + (2 * u - 5 * v + 4 * w - x) * t2 + (-u + 3 * v - 3 * w + x) * t3);
      fein.push(new Vector2(Math.max(0, f(a.x, b.x, c.x, d.x)), f(a.y, b.y, c.y, d.y)));
    }
  }
  fein.push(p[p.length - 1]!);
  fein.unshift(new Vector2(0, 0));
  // phiStart −π: u = 0,5 zeigt nach +z (zur Werferin), dort liegt in der Textur das Gesicht.
  const g = new LatheGeometry(fein, segmente, -Math.PI, Math.PI * 2);
  const pos = g.getAttribute('position') as BufferAttribute;
  const uv = g.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setY(i, Math.min(1, Math.max(0, pos.getY(i) / KEGEL_HOEHE)));
  uv.needsUpdate = true;
  return g;
}

export interface Kegelsatz {
  gruppe: Group;
  kegel: Mesh[];
  schatten: Mesh[];
}

export function baueKegel(textur: Texture | null): { geo: LatheGeometry; stoff: MeshStandardMaterial } {
  const geo = kegelGeometrie();
  const stoff = new MeshStandardMaterial({ map: textur, color: textur ? 0xffffff : 0xf4efe6, roughness: 0.38, metalness: 0 });
  return { geo, stoff };
}

// ---------------------------------------------------------------------------
// Halle
// ---------------------------------------------------------------------------

export interface Halle {
  gruppe: Group;
  /** Nachbarkegel als ein Instanzennetz: wackeln gelegentlich, fallen nie. */
  nachbarKegel: InstancedMesh;
  /** Lichterpunkte unter der Decke (funkeln beim Strike). */
  lichter: InstancedMesh;
  /** Anzeigetafel über dem Anlauf: Leinwand, die die Bühne neu bemalt. */
  tafel: { leinwand: HTMLCanvasElement; textur: CanvasTexture };
  /** Kehrbalken des Kegelaufstellers. */
  kehrer: Mesh;
  /** Aufsteller (Deckel, der beim Abräumen herunterkommt). */
  aufsteller: Mesh;
  neon: MeshBasicMaterial[];
  entsorgen: () => void;
}

export function baueHalle(kegelGeo: LatheGeometry, kegelStoff: MeshStandardMaterial, wand: Texture | null): Halle {
  const g = new Group();
  const weg: { dispose(): void }[] = [];
  const merk = <T extends { dispose(): void }>(x: T): T => { weg.push(x); return x; };

  const holz = merk(bahnHolz());
  const laenge = ANLAUF_ENDE - BETT_ENDE;
  const bahnGeo = merk(new PlaneGeometry(BAHN_HALB * 2, laenge));
  bahnGeo.rotateX(-Math.PI / 2);
  bahnGeo.translate(0, 0, (ANLAUF_ENDE + BETT_ENDE) / 2);
  const bahnStoff = merk(new MeshStandardMaterial({ map: holz, roughness: 0.22, metalness: 0.05 }));
  const nachbarStoff = merk(new MeshLambertMaterial({ map: holz, color: 0xb9a89a }));
  const rinneGeo = merk(new CylinderGeometry(RINNE_BREITE / 2, RINNE_BREITE / 2, laenge + 1.6, 12, 1, true, -Math.PI / 2, Math.PI));
  rinneGeo.rotateX(Math.PI / 2);
  rinneGeo.translate(0, 0, (ANLAUF_ENDE + BETT_ENDE - 1.6) / 2);
  const rinneStoff = merk(new MeshStandardMaterial({ color: 0x2b2838, roughness: 0.35, metalness: 0.55, side: DoubleSide }));
  const kappeGeo = merk(new BoxGeometry(0.34, 0.06, laenge - 2.4));
  kappeGeo.translate(0, 0.0, (ANLAUF_ENDE - 2.4 + BETT_ENDE + 2.4) / 2 - 1.2);
  const kappeStoff = merk(new MeshLambertMaterial({ color: 0x3a2d4d }));
  const neonT = merk(neonStreifen('#38f2e0'));
  const neonA = merk(new MeshBasicMaterial({ color: 0x41f3e6, map: neonT, toneMapped: false }));
  const neonB = merk(new MeshBasicMaterial({ color: 0xff4fb3, map: neonT, toneMapped: false }));
  const neonGeo = merk(new BoxGeometry(0.03, 0.012, laenge - 3));
  neonGeo.translate(0, 0.036, (ANLAUF_ENDE + BETT_ENDE) / 2 - 0.3);

  for (const n of [0, ...NACHBARN]) {
    const x = n * BAHN_ABSTAND;
    const bahn = new Mesh(bahnGeo, n === 0 ? bahnStoff : nachbarStoff);
    bahn.position.x = x;
    g.add(bahn);
    for (const s of [-1, 1]) {
      const rinne = new Mesh(rinneGeo, rinneStoff);
      rinne.position.set(x + s * (BAHN_HALB + RINNE_BREITE / 2), RINNE_TIEFE * 0.2 - 0.005, 0);
      rinne.scale.y = RINNE_TIEFE / (RINNE_BREITE / 2) * 1.2;
      g.add(rinne);
    }
    // Kappe zwischen zwei Bahnen mit Neon in beiden Farben
    if (n < 2) {
      const k = new Mesh(kappeGeo, kappeStoff);
      k.position.set(x + BAHN_ABSTAND / 2, 0, 0);
      g.add(k);
      const a = new Mesh(neonGeo, neonA); a.position.set(x + BAHN_ABSTAND / 2 - 0.12, 0, 0); g.add(a);
      const b = new Mesh(neonGeo, neonB); b.position.set(x + BAHN_ABSTAND / 2 + 0.12, 0, 0); g.add(b);
    }
  }
  const linkeKappe = new Mesh(kappeGeo, kappeStoff); linkeKappe.position.x = -2.5 * BAHN_ABSTAND; g.add(linkeKappe);

  // Anlauf-Boden quer über alle Bahnen und der Bereich dahinter
  const boden = new Mesh(merk(new PlaneGeometry(16, HALLE_HINTEN - ANLAUF_ENDE + 0.01)), merk(new MeshLambertMaterial({ color: 0x2c1a38 })));
  boden.rotation.x = -Math.PI / 2; boden.position.set(0, -0.002, (HALLE_HINTEN + ANLAUF_ENDE) / 2); g.add(boden);
  const teppich = new Mesh(merk(new PlaneGeometry(16, 40)), merk(new MeshLambertMaterial({ color: 0x1a1028 })));
  teppich.rotation.x = -Math.PI / 2; teppich.position.set(0, -0.09, -8); g.add(teppich);

  // Grube und schwarzer Vorhang hinter dem Kegelbett
  const vorhang = new Mesh(merk(new PlaneGeometry(BAHN_ABSTAND * 5.4, 2.2)), merk(new MeshLambertMaterial({ color: 0x07040c })));
  vorhang.position.set(0, 0.6, BETT_ENDE - 1.55); g.add(vorhang);
  const grube = new Mesh(merk(new PlaneGeometry(BAHN_ABSTAND * 5.4, 1.6)), merk(new MeshLambertMaterial({ color: 0x0b0610 })));
  grube.rotation.x = -Math.PI / 2; grube.position.set(0, -0.3, BETT_ENDE - 0.8); g.add(grube);
  // Seitenwände am Kegelbett
  const seite = merk(new BoxGeometry(0.05, 0.7, 2.9));
  const seitenStoff = merk(new MeshLambertMaterial({ color: 0x1e1530 }));
  for (const n of [0, ...NACHBARN]) for (const s of [-1, 1]) {
    const w = new Mesh(seite, seitenStoff);
    w.position.set(n * BAHN_ABSTAND + s * (BAHN_HALB + RINNE_BREITE + 0.03), 0.25, BETT_ENDE - 0.2); g.add(w);
  }

  // Blende über den Kegeln mit dem codex-Wandbild, darunter ein Lichtband
  const blendeB = BAHN_ABSTAND * 5.4, blendeH = blendeB / 3 * 0.62;
  const blendeGeo = merk(new PlaneGeometry(blendeB, blendeH));
  // Nur das mittlere Band des Wandbilds (oben und unten darf beschnitten werden, ASSETS-Bestellung).
  const buv = blendeGeo.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < buv.count; i++) buv.setY(i, 0.19 + buv.getY(i) * 0.62);
  const blende = new Mesh(blendeGeo, merk(new MeshBasicMaterial({ map: wand, color: wand ? 0xdddddd : 0x3a2a6a, toneMapped: false })));
  // Die Blende hängt wie in echten Hallen VOR dem Kegelbett und verdeckt den Aufsteller.
  blende.position.set(0, BLENDE_UNTEN + blendeH / 2, BLENDE_Z); g.add(blende);
  const blendeRueck = new Mesh(merk(new BoxGeometry(blendeB, blendeH + 0.02, 0.3)), merk(new MeshLambertMaterial({ color: 0x0a0610 })));
  blendeRueck.position.set(0, BLENDE_UNTEN + blendeH / 2, BLENDE_Z - 0.16); g.add(blendeRueck);
  const band = new Mesh(merk(new BoxGeometry(BAHN_ABSTAND * 5.4, 0.08, 0.12)), merk(new MeshBasicMaterial({ color: 0xfff3d6, toneMapped: false })));
  band.position.set(0, BLENDE_UNTEN - 0.03, BLENDE_Z + 0.02); g.add(band);

  // Aufsteller und Kehrbalken unserer Bahn (bewegt die Bühne)
  const aufsteller = new Mesh(merk(new BoxGeometry(BAHN_HALB * 2 + 0.3, 0.16, 1.15)), merk(new MeshStandardMaterial({ color: 0x4a3b63, roughness: 0.4, metalness: 0.5 })));
  aufsteller.position.set(0, 1.4, -18.75); g.add(aufsteller);
  // Decke über dem Kegelbett, damit von unten kein Loch zu sehen ist
  const bettDecke = new Mesh(merk(new PlaneGeometry(BAHN_ABSTAND * 5.4, 2.4)), merk(new MeshLambertMaterial({ color: 0x0a0610 })));
  bettDecke.rotation.x = Math.PI / 2; bettDecke.position.set(0, BLENDE_UNTEN + blendeH, BLENDE_Z - 1.2); g.add(bettDecke);
  const kehrer = new Mesh(merk(new BoxGeometry(BAHN_HALB * 2 + 0.25, 0.22, 0.05)), merk(new MeshStandardMaterial({ color: 0xffc63f, roughness: 0.4, metalness: 0.3, emissive: 0x3a2400 })));
  kehrer.position.set(0, 1.4, KEHRER_Z); g.add(kehrer);

  // Nachbarkegel
  // Die Nachbarkegel sieht man nur von weitem: gröberer Drehkörper (ein Viertel der Dreiecke).
  const nachbarGeo = merk(kegelGeometrie(10, false));
  void kegelGeo;
  const nachbarKegel = new InstancedMesh(nachbarGeo, kegelStoff, NACHBARN.length * 10);
  const m = new Matrix4();
  let i = 0;
  for (const n of NACHBARN) for (const k of KEGEL) { m.makeTranslation(k.x + n * BAHN_ABSTAND, 0, k.z); nachbarKegel.setMatrixAt(i++, m); }
  g.add(nachbarKegel);

  // Wände, Decke, Lichterpunkte, Lichtkegel
  const wandStoff = merk(new MeshLambertMaterial({ color: 0x251838 }));
  for (const s of [-1, 1]) {
    const w = new Mesh(merk(new PlaneGeometry(32, DECKE + 0.5)), wandStoff);
    w.rotation.y = -s * Math.PI / 2; w.position.set(s * 7.6, DECKE / 2 - 0.1, -6); g.add(w);
    const leiste = new Mesh(merk(new BoxGeometry(0.04, 0.05, 30)), s < 0 ? neonB : neonA);
    leiste.position.set(s * 7.55, 2.6, -6); g.add(leiste);
  }
  const hinten = new Mesh(merk(new PlaneGeometry(16, DECKE + 0.5)), wandStoff);
  hinten.rotation.y = Math.PI; hinten.position.set(0, DECKE / 2, HALLE_HINTEN + 0.4); g.add(hinten);
  const decke = new Mesh(merk(new PlaneGeometry(16, 34)), merk(new MeshLambertMaterial({ color: 0x120b1d })));
  decke.rotation.x = Math.PI / 2; decke.position.set(0, DECKE, -6); g.add(decke);
  const lichtGeo = merk(new SphereGeometry(0.05, 8, 6));
  const lichtStoff = merk(new MeshBasicMaterial({ color: 0xffe3a6, toneMapped: false }));
  const lichter = new InstancedMesh(lichtGeo, lichtStoff, 7 * 12);
  i = 0;
  for (let a = 0; a < 7; a++) for (let b = 0; b < 12; b++) { m.makeTranslation((a - 3) * 2.1, DECKE - 0.05, 7 - b * 2.3); lichter.setMatrixAt(i++, m); }
  g.add(lichter);
  // Weiche Lichtkegel aus der Decke (Dunst im Kinolicht)
  const kegelLichtGeo = merk(new ConeGeometry(1.1, DECKE - 0.2, 20, 1, true));
  kegelLichtGeo.translate(0, -(DECKE - 0.2) / 2, 0);
  // Drei statt sieben Lichtkegel und nur die Vorderseite: Sie liegen groß und durchsichtig über dem
  // halben Bild, und genau diese Überdeckung kostet am Handy die meiste Zeit (fps-Feinschliff).
  const kegelLichtStoff = merk(new MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.06, depthWrite: false, blending: AdditiveBlending, side: FrontSide, toneMapped: false }));
  for (const [x, z] of [[0, -18.3], [0, -9], [-BAHN_ABSTAND * 2, -12]] as const) {
    const lk = new Mesh(kegelLichtGeo, kegelLichtStoff); lk.position.set(x, DECKE, z); g.add(lk);
  }

  // Anzeigetafel über dem Anlauf
  const tafelLeinwand = document.createElement('canvas');
  tafelLeinwand.width = 1024; tafelLeinwand.height = 256;
  const tafelTextur = merk(new CanvasTexture(tafelLeinwand));
  tafelTextur.colorSpace = SRGBColorSpace;
  const tafel = new Mesh(merk(new PlaneGeometry(3.2, 0.8)), merk(new MeshBasicMaterial({ map: tafelTextur, toneMapped: false })));
  tafel.position.set(0, 2.85, -3.4); tafel.rotation.x = 0.12; g.add(tafel);
  const tafelRahmen = new Mesh(merk(new BoxGeometry(3.32, 0.92, 0.08)), merk(new MeshStandardMaterial({ color: 0x15101f, roughness: 0.4, metalness: 0.6 })));
  tafelRahmen.position.set(0, 2.85, -3.45); tafelRahmen.rotation.x = 0.12; g.add(tafelRahmen);
  for (const s of [-1, 1]) {
    const seil = new Mesh(merk(new CylinderGeometry(0.008, 0.008, 1.2)), seitenStoff);
    seil.position.set(s * 1.4, 3.85, -3.5); g.add(seil);
  }

  // Tribünenstufen links und rechts
  const stufeGeo = merk(new BoxGeometry(1.0, 0.36, 16));
  const stufeStoff = merk(new MeshLambertMaterial({ color: 0x3b2552 }));
  for (const s of [-1, 1]) for (let r = 0; r < 3; r++) {
    const st = new Mesh(stufeGeo, stufeStoff);
    st.position.set(s * (5.55 + r * 0.8), 0.18 + r * 0.36 - 0.36 + 0.36 * r * 0, -6); st.scale.y = 1 + r; st.position.y = (0.36 * (1 + r)) / 2;
    g.add(st);
  }
  // Bank hinter dem Anlauf
  const bank = new Mesh(merk(new BoxGeometry(6, 0.4, 0.8)), stufeStoff);
  bank.position.set(0, 0.2, 7.2); g.add(bank);

  // Kugelrückgabe zwischen Bahn 0 und rechtem Nachbarn (eine Kuppel mit Kugeln)
  const rueck = new Mesh(merk(new SphereGeometry(0.42, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2)), kappeStoff);
  rueck.position.set(BAHN_ABSTAND / 2, 0, 2.6); g.add(rueck);

  return {
    gruppe: g, nachbarKegel, lichter, tafel: { leinwand: tafelLeinwand, textur: tafelTextur }, kehrer, aufsteller, neon: [neonA, neonB],
    entsorgen: () => { for (const x of weg) x.dispose(); nachbarKegel.dispose(); lichter.dispose(); },
  };
}

/** Schattenscheibe für Kugel und Kegel. */
export function schattenScheibe(textur: Texture, r: number): Mesh {
  const s = new Mesh(new CircleGeometry(r, 20), new MeshBasicMaterial({ map: textur, transparent: true, depthWrite: false }));
  s.rotation.x = -Math.PI / 2;
  s.renderOrder = 1;
  return s;
}

export function kugelNetz(textur: Texture): Mesh {
  return new Mesh(new SphereGeometry(KUGEL_R, 28, 20), new MeshStandardMaterial({ map: textur, roughness: 0.12, metalness: 0.15 }));
}

/**
 * Vorschau der Kugelbahn als leuchtendes Band (zwei Punkte je Stützstelle).
 * Erst gab es Punkte; auf dem Handy waren sie zwei Pixel groß und
 * unsichtbar. Das Band wird hinten breiter, damit es in der Ferne lesbar bleibt.
 */
export const VORSCHAU_PUNKTE = 90;
export function vorschauBand(): Mesh {
  const geo = new BufferGeometry();
  const pos = new Float32Array(VORSCHAU_PUNKTE * 2 * 3);
  const farbe = new Float32Array(VORSCHAU_PUNKTE * 2 * 3);
  const index: number[] = [];
  for (let i = 0; i < VORSCHAU_PUNKTE - 1; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('color', new BufferAttribute(farbe, 3));
  geo.setIndex(index);
  geo.setDrawRange(0, 0);
  const band = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: AdditiveBlending, toneMapped: false, side: DoubleSide, fog: false }));
  band.frustumCulled = false;
  band.renderOrder = 2;
  return band;
}

/** Schreibt die Bahn ins Band; gestrichelt durch dunkle Lücken im Farbverlauf. */
export function bandSetzen(band: Mesh, bahn: readonly { x: number; z: number; rinne: boolean }[], zeit: number): void {
  const geo = band.geometry as BufferGeometry;
  const pos = geo.getAttribute('position') as BufferAttribute;
  const farbe = geo.getAttribute('color') as BufferAttribute;
  const n = Math.min(VORSCHAU_PUNKTE, bahn.length);
  let weg = 0;
  for (let i = 0; i < n; i++) {
    const p = bahn[Math.min(bahn.length - 1, Math.round((i / (n - 1)) * (bahn.length - 1)))]!;
    const q = bahn[Math.min(bahn.length - 1, Math.round(((i + 1) / (n - 1)) * (bahn.length - 1)))] ?? p;
    let dx = q.x - p.x, dz = q.z - p.z;
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (i > 0) weg += Math.hypot(p.x - (bahn[Math.round(((i - 1) / (n - 1)) * (bahn.length - 1))]!.x), p.z - (bahn[Math.round(((i - 1) / (n - 1)) * (bahn.length - 1))]!.z));
    const breite = 0.02 + (-p.z / 18.3) * 0.04;
    pos.setXYZ(i * 2, p.x - dz * breite, 0.006, p.z + dx * breite);
    pos.setXYZ(i * 2 + 1, p.x + dz * breite, 0.006, p.z - dx * breite);
    // Lauflicht: helle Abschnitte wandern zur Bahn hin
    const welle = 0.55 + 0.45 * Math.sin(weg * 4.2 - zeit * 7);
    const r = p.rinne ? 1 : 1, g = p.rinne ? 0.35 : 0.85, b2 = p.rinne ? 0.35 : 0.35;
    // Zum Ende hin auslaufen statt hart abbrechen.
    const auslauf = Math.min(1, (n - 1 - i) / (n * 0.35));
    const h = Math.max(0.15, welle) * auslauf;
    farbe.setXYZ(i * 2, r * h, g * h, b2 * h); farbe.setXYZ(i * 2 + 1, r * h, g * h, b2 * h);
  }
  pos.needsUpdate = true; farbe.needsUpdate = true;
  geo.setDrawRange(0, Math.max(0, n - 1) * 6);
}

export function laden(url: string): Promise<Texture | null> {
  return new Promise((fertig) => {
    new TextureLoader().load(url, (t) => { t.colorSpace = SRGBColorSpace; t.anisotropy = 4; fertig(t); }, undefined, () => fertig(null));
  });
}

export { Object3D, RepeatWrapping };
