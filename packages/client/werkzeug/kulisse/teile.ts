import { BackSide, DoubleSide, FrontSide, MeshBasicMaterial, type Material, type Mesh, type Object3D, type Scene } from 'three';
/** Was man nicht sieht, wirft trotzdem Schatten: So passt jedes Teil genau in die Lücke, die es in der leeren Bühne lässt. */
const geist = new Map([FrontSide, BackSide, DoubleSide].map((side) => [side, new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side })]));
const echt = new WeakMap<Object3D, Material | Material[]>();

export function zeigeNur(s: Scene, sichtbar: (o: Object3D) => boolean): void {
  s.traverse((o) => {
    const m = o as Mesh; if (!m.isMesh) return;
    if (!echt.has(m)) echt.set(m, m.material);
    const e = echt.get(m)!; m.material = sichtbar(m) ? e : geist.get((Array.isArray(e) ? e[0]! : e).side)!;
  });
}
