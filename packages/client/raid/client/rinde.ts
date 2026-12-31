// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/rinde.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Rinde für Baumstämme: senkrechte Risse mit Tiefe, Moos am Fuß und auf der Nordseite, bei Birken schwarze Querstriche. Rein gerechnet
// (keine Textur), blendet mit der Entfernung aus. Vorher waren die Stämme glatte rotbraune Rohre.
import * as THREE from 'three';

/** Stamm mit Wurzelanlauf statt eines geraden Rohrs, das im Boden steckt */
export function stammForm(seiten: number, nah: boolean): THREE.BufferGeometry {
  if (!nah) return new THREE.CylinderGeometry(0.17, 0.27, 5.2, seiten).translate(0, 2.6, 0);
  const g = new THREE.CylinderGeometry(0.17, 0.27, 5.2, seiten + 3, 6, true).translate(0, 2.6, 0), p = g.attributes.position, reihen = [0, 0.16, 0.42, 0.95, 2.2, 3.7, 5.2];
  const w = seiten + 4;
  for (let i = 0; i < p.count; i++) {
    const r = 6 - Math.floor(i / w), y = reihen[r], a = Math.atan2(p.getZ(i), p.getX(i)), f = Math.max(0, 1 - y / 0.95);
    const dick = (0.27 - 0.1 * (y / 5.2)) * (1 + f * f * (0.55 + 0.4 * Math.max(0, Math.sin(a * 4 + 0.7))));
    p.setXYZ(i, Math.cos(a) * dick, y, Math.sin(a) * dick);
  }
  g.computeVertexNormals();
  // Naht: erste und letzte Spalte liegen aufeinander, sonst sieht man dort eine Kante
  const n = g.attributes.normal, v = new THREE.Vector3(), u = new THREE.Vector3();
  for (let r = 0; r < 7; r++) { const i = r * w, j = i + w - 1; v.fromBufferAttribute(n, i).add(u.fromBufferAttribute(n, j)).normalize(); n.setXYZ(i, v.x, v.y, v.z); n.setXYZ(j, v.x, v.y, v.z); }
  return g;
}

export function rindeEinlegen(material: THREE.MeshStandardMaterial) {
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vRinde;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vRinde = vec4(position, 0.0);
      #ifdef USE_INSTANCING
        vRinde.w = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.73); // jeder Baum anders
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vRinde; float rHoehe, rNah;
      float rZ(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      // Umfang in Feldern: läuft rund um den Stamm ohne Naht
      float rR(vec2 p, float um) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = mod(i.x, um), b = mod(i.x + 1.0, um);
        return mix(mix(rZ(vec2(a, i.y)), rZ(vec2(b, i.y)), f.x), mix(rZ(vec2(a, i.y + 1.0)), rZ(vec2(b, i.y + 1.0)), f.x), f.y); }
      float rinde(vec3 q, float s) {
        float w = atan(q.z, q.x) / 6.28318 + 0.5, y = q.y + s * 40.0;
        float quer = rR(vec2(w * 9.0, y * 1.7), 9.0) - 0.5; // Risse schlängeln sich
        float a = abs(rR(vec2(w * 22.0 + quer * 2.2, y * 1.5), 22.0) - 0.5) * 2.0, b = abs(rR(vec2(w * 46.0 + quer * 3.0, y * 5.0), 46.0) - 0.5) * 2.0;
        return smoothstep(0.02, 0.62, a) * 0.72 + b * 0.28;
      }`).replace('#include <color_fragment>', `#include <color_fragment>
      rNah = 1.0 - smoothstep(14.0, 55.0, length(vViewPosition)); rHoehe = 0.6;
      if (rNah > 0.0) {
        float birke = smoothstep(0.42, 0.6, diffuseColor.g); rHoehe = rinde(vRinde.xyz, vRinde.w); float w = atan(vRinde.z, vRinde.x);
        float moos = smoothstep(0.35, 0.75, rR(vec2(w / 6.28318 * 7.0 + 3.5, vRinde.y * 1.3 + vRinde.w * 9.0), 7.0) + 0.42 * smoothstep(1.3, 0.0, vRinde.y) + 0.14 * max(0.0, -sin(w)) - 0.3);
        vec3 b = diffuseColor.rgb * mix(0.36, 1.28, rHoehe); b = mix(b, vec3(0.085, 0.115, 0.032) * (0.5 + 0.8 * rHoehe), moos * 0.5 * step(vRinde.y, 5.1));
        float strich = smoothstep(0.66, 0.74, rR(vec2(w / 6.28318 * 5.0, vRinde.y * 11.0 + vRinde.w * 30.0), 5.0)); vec3 bi = mix(diffuseColor.rgb, vec3(0.03), max(strich * 0.85, smoothstep(0.7, 0.1, vRinde.y) * (1.0 - rHoehe)));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(b, bi, birke), rNah); rHoehe = mix(rHoehe, 0.6 - strich * 0.2, birke);
      }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (rNah > 0.0) { // Risse als Höhe: Normale aus den Bildschirm-Ableitungen kippen
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        vec2 dh = vec2(dFdx(rHoehe), dFdy(rHoehe)) * 0.022 * rNah; normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
      }`);
  };
}
