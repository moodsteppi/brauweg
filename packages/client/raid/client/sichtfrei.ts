// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/sichtfrei.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 23.12.: Freie Sicht – Mitspieler, die dicht vor der Kamera oder zwischen Kamera und eigener Figur stehen, werden gerastert ausgeblendet
// (am Boden liegend füllte der Kopf des Helfers ein Viertel des Bildes). Gegner und Zombies nie, das brächte ihnen Nachteile.
import type { Material } from 'three';

/** Spielkoordinaten: x Ost, y Nord, z Höhe */
export interface Punkt { x: number; y: number; z: number }

/** Figur als stehende Säule: Halbmesser und Höhe (GROESSE 1,6 m, der Kopf ist das Breiteste); liegend flach und lang */
const HALB = 0.42, HOCH = 1.6, LIEGT_HALB = 0.6, LIEGT_HOCH = 0.5;
/** näher als das an der Kamera stört sie immer */
const NAH = 1.15;
/** wer schon weg ist, kommt erst mit diesem Abstand wieder – sonst flackert es an der Grenze */
const ZUGABE = 0.22;
/** Sekunden zum Aus- und Einblenden */
const WEG_SEK = 0.16, DA_SEK = 0.3;

/** kleinster Abstand der Strecke a→b (nur der Anteil 0…bis) zur senkrechten Säule über f. Die Höhe zählt nur, soweit der Strahl darüber oder darunter liegt. */
function abstandSaeule(a: Punkt, b: Punkt, f: Punkt, hoch: number, bis: number): number {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const ab = (t: number) => {
    const z = a.z + dz * t, h = Math.max(0, f.z - z, z - f.z - hoch);
    return Math.hypot(a.x + dx * t - f.x, a.y + dy * t - f.y, h);
  };
  // der Abstand zu einer Säule ist entlang einer Geraden konvex: Dreiteilung findet das Kleinste
  let u = 0, o = bis;
  for (let i = 0; i < 18; i++) { const m = u + (o - u) / 3, n = o - (o - u) / 3; if (ab(m) < ab(n)) o = n; else u = m; }
  return ab((u + o) / 2);
}

/** Steht ein Mitspieler im Weg? kamera = Auge, vorn = Blickrichtung (Länge 1), ich = Mitte der eigenen Figur, fuss = Füße des anderen,
 *  liegt = er liegt selbst, weg = ist gerade ausgeblendet */
export function stoertSicht(kamera: Punkt, vorn: Punkt, ich: Punkt, fuss: Punkt, liegt: boolean, weg: boolean): boolean {
  const plus = weg ? ZUGABE : 0, halb = (liegt ? LIEGT_HALB : HALB) + plus, hoch = liegt ? LIEGT_HOCH : HOCH;
  if (abstandSaeule(kamera, kamera, fuss, hoch, 0) < NAH + plus) return true;
  // Blick auf die eigene Figur: das letzte Stück zählt nicht, sonst verschwände jeder, der direkt neben mir steht
  const weit = Math.hypot(ich.x - kamera.x, ich.y - kamera.y, ich.z - kamera.z);
  if (weit < 0.3) return false;
  if (abstandSaeule(kamera, ich, fuss, hoch, Math.max(0, 1 - 0.45 / weit)) < halb) return true;
  // Blick durchs Fadenkreuz, nur bis auf Höhe der eigenen Figur: wer weiter vorn steht, bleibt normal sichtbar
  const tief = (ich.x - kamera.x) * vorn.x + (ich.y - kamera.y) * vorn.y + (ich.z - kamera.z) * vorn.z;
  if (tief < 0.3) return false;
  const kreuz = { x: kamera.x + vorn.x * tief, y: kamera.y + vorn.y * tief, z: kamera.z + vorn.z * tief };
  return abstandSaeule(kamera, kreuz, fuss, hoch, 1) < halb;
}

/** Anteil 0 (da) … 1 (weg) weiterführen; endet genau auf 0 und 1 */
export function blendeWeiter(anteil: number, weg: boolean, dt: number): number {
  return weg ? Math.min(1, anteil + dt / WEG_SEK) : Math.max(0, anteil - dt / DA_SEK);
}

/** Anteil einer Figur: 0 = da … 1 = weg. an = darf ausgeblendet werden (nur Mitspieler, vor dem ersten Zeichnen setzen) */
export interface SichtWeg { value: number; an: boolean }

/** Material verwirft im Raster 4×4 Punkte nach dem Anteil `u` (keine Transparenz, keine Sortierung, kein weiterer Zeichenaufruf).
 *  Der Schattenpass hat sein eigenes Material und bleibt ganz. Ohne `u.an` bleibt der Shader unverändert: `discard` nimmt manchen
 *  Grafikkarten die frühe Tiefenprüfung, das sollen eigene Figur und Gegner nicht bezahlen. */
export function rasterbar<T extends Material>(m: T, u: SichtWeg): T {
  const vorher = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    vorher.call(m, sh, r);
    if (!u.an) return;
    sh.uniforms.uSichtWeg = u;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', () => '#include <common>\nuniform float uSichtWeg;')
      .replace('#include <clipping_planes_fragment>', () => `#include <clipping_planes_fragment>
      if (uSichtWeg > 0.0) { ivec2 sp = ivec2(gl_FragCoord.xy) & 3, sq = sp >> 1; sp &= 1; // geordnetes Raster (Bayer), Stufen 1/32 … 31/32
        if ((float(4 * ((sp.x ^ sp.y) * 2 + sp.y) + (sq.x ^ sq.y) * 2 + sq.y) + 0.5) / 16.0 < uSichtWeg) discard; }`);
  };
  m.customProgramCacheKey = () => key() + (u.an ? '|sichtfrei' : '');
  m.userData.rasterbar = true;
  return m;
}
