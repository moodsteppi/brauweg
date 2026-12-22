// Gebackene Tiermodelle (werkzeug/tiere_modelle.mjs, Baku): eine Haut, gerechnete Verdeckung. Bis sie da sind – oder wenn das Laden
// scheitert –, zeigt das Spiel die Formen aus dem Code.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TEIL } from './koerper.ts';

/** Teiletafel je Netz: Teil, Seite/Phase, Stoff, Gelenk x y z, Armlänge */
type Tafel = [number, number, number, number, number, number, number][];

/** Netze nach Namen „art.nah“, „art.fern“, mit denselben Eckdaten wie aus koerper.ts */
export async function ladeModelle(): Promise<Map<string, THREE.BufferGeometry>> {
  const g = await new GLTFLoader().loadAsync('modelle/tiere.glb'), aus = new Map<string, THREE.BufferGeometry>();
  for (const [kn, zu] of g.parser.associations) {
    const o = kn as THREE.Object3D; if (!(o as THREE.Mesh).isMesh || zu.nodes === undefined) continue;
    const extras = (g.parser.json as { nodes: { name: string; extras: { mass: number; teile: Tafel } }[] }).nodes[zu.nodes], { mass, teile } = extras.extras, q = (o as THREE.Mesh).geometry, geo = new THREE.BufferGeometry(), n = q.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), teil = new Float32Array(n * 4), gel = new Float32Array(n * 4), p = q.attributes.position, N = q.attributes.normal, u = q.attributes.uv, t = q.attributes._teil;
    for (let i = 0; i < n; i++) {
      pos[i * 3] = p.getX(i) * mass; pos[i * 3 + 1] = p.getY(i) * mass; pos[i * 3 + 2] = p.getZ(i) * mass; nor[i * 3] = N.getX(i); nor[i * 3 + 1] = N.getY(i); nor[i * 3 + 2] = N.getZ(i); uv[i * 2] = u.getX(i); uv[i * 2 + 1] = u.getY(i);
      const [art, seite, stoff, gx, gy, gz, arm] = teile[t.getX(i)], schiller = t.getW(i) / 255;
      teil[i * 4] = art; teil[i * 4 + 1] = art === TEIL.FLUEGEL ? arm : t.getY(i) / 255; teil[i * 4 + 2] = seite; teil[i * 4 + 3] = schiller > 0 ? schiller : stoff; gel[i * 4] = gx; gel[i * 4 + 1] = gy; gel[i * 4 + 2] = gz; gel[i * 4 + 3] = t.getZ(i) / 255;
    }
    for (const [k, w, b] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['teil', teil, 4], ['gelenk', gel, 4]] as const) geo.setAttribute(k, new THREE.BufferAttribute(w, b));
    geo.setIndex(q.index); aus.set(extras.name, geo);
  }
  return aus;
}
