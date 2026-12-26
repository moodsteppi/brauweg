// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/sparen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
import { Object3D, Sphere, type Bone, type BufferGeometry, type Frustum, type Matrix4, type Skeleton, type SkinnedMesh, type Vector3 } from 'three';
/** 23.12. (`objektzahl.cjs`: 3.077 Objekte je Bild, davon rund 1.000 unsichtbar): three rechnet auch verborgene Teilbäume jedes Bild durch.
 *  Diese hier ruhen, solange sie unsichtbar sind; beim Einblenden erneuert three sie im selben Bild (matrixAutoUpdate erzwingt es nach unten). */
export function ruhtUnsichtbar<T extends Object3D>(o: T): T {
  const alt = o.updateMatrixWorld;
  o.updateMatrixWorld = function (erzwingen?: boolean) { if (this.visible || erzwingen) alt.call(this, erzwingen); };
  return o;
}

const istKnochen = (o: Object3D) => (o as Bone).isBone === true;

/** 25.12. (`profil.cjs`: 60 Zombies = 4.700 Knochen, der Rest der Szene 834 Objekte): three läuft beim Zeichnen und im Schattenpass jeden Knochen ab,
 *  obwohl er nichts zeichnet. Deshalb sind die Wurzelknochen für den Zeichner unsichtbar (Lage und Haut rechnen unabhängig davon weiter);
 *  was an Knochen hängt (Axt, Mütze, Augen), zeigt ihm das „Schaufenster“: ein Zusatzobjekt, das diese Teile nur auflistet. Ihr Elternteil bleibt der Knochen.
 *  Kommt später etwas an einen Knochen oder geht weg, wird die Liste neu gesammelt. */
export function knochenVerbergen(obj: Object3D): Object3D {
  const fenster = new Object3D(), nichts = () => {};
  fenster.name = 'schaufenster';
  // Lage, Durchläufe und Strahlen gehen weiter über den echten Baum, sonst kämen die Teile doppelt vor
  fenster.matrixAutoUpdate = false; fenster.updateMatrixWorld = nichts; fenster.updateWorldMatrix = nichts;
  fenster.traverse = nichts; fenster.traverseVisible = nichts; fenster.raycast = (() => false) as unknown as Object3D['raycast'];
  const wurzeln: Object3D[] = [], teile = fenster.children;
  const sammeln = (k: Object3D) => { for (const c of k.children) if (istKnochen(c)) sammeln(c); else teile.push(c); };
  const neu = () => { teile.length = 0; for (const w of wurzeln) sammeln(w); };
  obj.traverse((o) => {
    if (!istKnochen(o)) return;
    if (!o.parent || !istKnochen(o.parent)) { wurzeln.push(o); o.visible = false; }
    o.addEventListener('childadded', neu); o.addEventListener('childremoved', neu);
  });
  neu(); obj.add(fenster);
  return fenster;
}

/** Knochennummern, an denen in dieser Haut wirklich Punkte hängen */
const hautKnochen = new WeakMap<BufferGeometry, Set<number>>();
function mitHaut(g: BufferGeometry): Set<number> {
  let s = hautKnochen.get(g); if (s) return s;
  s = new Set(); const i = g.attributes.skinIndex, w = g.attributes.skinWeight;
  if (i && w) for (let v = 0; v < i.count; v++) for (let k = 0; k < 4; k++) if (w.getComponent(v, k) > 0) s.add(i.getComponent(v, k));
  hautKnochen.set(g, s); return s;
}

/** 25.12.: 27 von 78 Knochen der Zombies bewegen keinen einzigen Hautpunkt (Twist-, Share-, Augenknochen). Endstücke ohne Haut und ohne Anhang
 *  brauchen keine Lage; in die Knochentextur schreibt nur noch, wer Haut bewegt. Hängt später etwas an einem Endstück, rechnet es wieder mit.
 *  Vor `knochenVerbergen` oder danach, beides geht. `ruht`: dann bleibt die Textur, wie sie ist. */
export function knochenSparen(obj: Object3D, ruht: () => boolean = () => false): { knochen: number; gerechnet: number; haut: number } {
  const haeute = new Map<Skeleton, Set<number>>(), braucht = new Set<Object3D>();
  obj.traverse((o) => {
    const m = o as SkinnedMesh; if (!m.isSkinnedMesh) return;
    let s = haeute.get(m.skeleton); if (!s) haeute.set(m.skeleton, s = new Set());
    for (const k of mitHaut(m.geometry)) s.add(k);
  });
  let haut = 0;
  for (const [sk, s] of haeute) {
    const nr = Uint16Array.from([...s].filter((k) => k < sk.bones.length).sort((a, b) => a - b)); haut += nr.length;
    for (const k of nr) braucht.add(sk.bones[k]!);
    sk.update = function () {
      if (ruht()) return;
      const { bones, boneInverses, boneMatrices } = this; if (!boneMatrices) return;
      for (let n = 0; n < nr.length; n++) mal(bones[nr[n]!]!.matrixWorld.elements, boneInverses[nr[n]!]!.elements, boneMatrices as Float32Array, nr[n]! * 16);
      if (this.boneTexture) this.boneTexture.needsUpdate = true;
    };
  }
  let knochen = 0, gerechnet = 0;
  const gehen = (o: Object3D): boolean => {
    let ja = !istKnochen(o) || braucht.has(o);
    for (const c of o.children) if (gehen(c)) ja = true;
    if (!istKnochen(o)) return ja;
    knochen++; if (ja) { gerechnet++; return true; }
    o.updateMatrixWorld = () => {};
    // wieder mitrechnen, sobald etwas daran hängt – auch die Knochen darüber
    o.addEventListener('childadded', () => { for (let k: Object3D | null = o; k && istKnochen(k); k = k.parent) if (Object.hasOwn(k, 'updateMatrixWorld')) { delete (k as { updateMatrixWorld?: unknown }).updateMatrixWorld; k.matrixWorldNeedsUpdate = true; } });
    return false;
  };
  gehen(obj);
  return { knochen, gerechnet, haut };
}

/** a × b nach `ziel` ab `ab` – beide Matrizen sind reine Lagen (letzte Zeile 0 0 0 1), das spart ein Viertel der Rechnung */
function mal(a: ArrayLike<number>, b: ArrayLike<number>, ziel: Float32Array, ab: number) {
  const a0 = a[0]!, a1 = a[1]!, a2 = a[2]!, a4 = a[4]!, a5 = a[5]!, a6 = a[6]!, a8 = a[8]!, a9 = a[9]!, a10 = a[10]!;
  for (let s = 0; s < 16; s += 4) {
    const x = b[s]!, y = b[s + 1]!, z = b[s + 2]!, e = s === 12;
    ziel[ab + s] = a0 * x + a4 * y + a8 * z + (e ? a[12]! : 0);
    ziel[ab + s + 1] = a1 * x + a5 * y + a9 * z + (e ? a[13]! : 0);
    ziel[ab + s + 2] = a2 * x + a6 * y + a10 * z + (e ? a[14]! : 0);
    ziel[ab + s + 3] = e ? 1 : 0;
  }
}

/** 25.12.: Kleidung und Panzer, die der Haut anliegen (1–5 cm, ein Punkt der Schattenkarte ist 4,4 cm): kein eigener Schatten, die Haut darunter
 *  wirft ihn schon. Außer Sicht fallen sie mit derselben Hüllkugel weg wie die Haut (vorher wurden sie auch hinter der Kamera gezeichnet). */
export function wieHaut(w: SkinnedMesh, haut: SkinnedMesh) {
  w.castShadow = false;
  if (!haut.boundingSphere || !haut.frustumCulled) { w.frustumCulled = false; return; }
  haut.updateMatrix(); w.boundingSphere = haut.boundingSphere.clone().applyMatrix4(haut.matrix); w.frustumCulled = true;
}

/** Blickfeld, ringsum rund ein Viertel weiter: der Schattenpass am Handy läuft nur jedes 2.–3. Bild, beim Umsehen soll nichts fehlen */
export function weitesFeld(feld: Frustum, projektion: Matrix4, blick: Matrix4, m: Matrix4): Frustum {
  m.copy(projektion); m.elements[0]! *= 0.75; m.elements[5]! *= 0.75; return feld.setFromProjectionMatrix(m.multiply(blick));
}

const kugel = new Sphere();
/** 25.12.: braucht diese Figur einen Schatten? Nur, wenn sie selbst oder ihr Schatten ins Blickfeld ragt und sie nicht weiter als `weit` weg ist.
 *  Der Schatten läuft von den Füßen aus vom Licht weg, bei tiefer Sonne bis 40 m (`licht` zeigt zur Sonne, Länge 1). */
export function schattenNoetig(p: Vector3, hoehe: number, licht: Vector3, feld: Frustum, abstand: number, weit = Infinity): boolean {
  if (abstand > weit) return false; if (abstand < 6) return true;
  const r = hoehe * 0.9, quer = Math.hypot(licht.x, licht.z), lang = Math.min(40, hoehe * quer / Math.max(0.02, licht.y)), n = Math.ceil(lang / r);
  kugel.radius = r;
  for (let i = 0; i <= n; i++) {
    const k = n ? (i / n) * lang / (quer || 1) : 0; kugel.center.set(p.x - licht.x * k, p.y + hoehe * 0.5 * (1 - i / (n || 1)), p.z - licht.z * k);
    if (feld.intersectsSphere(kugel)) return true;
  }
  return false;
}
