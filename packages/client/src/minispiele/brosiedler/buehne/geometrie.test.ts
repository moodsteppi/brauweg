// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { alsFloat } from './geometrie';

describe('alsFloat', () => {
  it('wandelt quantisierte Lage in float, damit applyMatrix4 nichts über 1 abschneidet', () => {
    const geo = new THREE.BufferGeometry();
    // KHR_mesh_quantization: Int16 normiert, der Maßstab steckt in der Knotenmatrix.
    geo.setAttribute('position', new THREE.BufferAttribute(new Int16Array([32767, 0, -32767, 16384, 32767, 0]), 3, true));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array([65535, 0, 32768, 65535]), 2, true));
    alsFloat(geo);
    const p = geo.getAttribute('position');
    expect(p.array).toBeInstanceOf(Float32Array);
    expect(p.normalized).toBe(false);
    geo.applyMatrix4(new THREE.Matrix4().makeScale(3, 3, 3));
    expect(p.getX(0)).toBeCloseTo(3, 3);
    expect(p.getZ(0)).toBeCloseTo(-3, 3);
    expect(p.getY(1)).toBeCloseTo(3, 3);
    const uv = geo.getAttribute('uv');
    expect(uv.getX(0)).toBeCloseTo(1, 4);
    expect(uv.getX(1)).toBeCloseTo(0.5, 3);
  });

  it('lässt float-Attribute unverändert', () => {
    const geo = new THREE.BufferGeometry();
    const a = new THREE.BufferAttribute(new Float32Array([1, 2, 3]), 3);
    geo.setAttribute('position', a);
    alsFloat(geo);
    expect(geo.getAttribute('position')).toBe(a);
  });
});
