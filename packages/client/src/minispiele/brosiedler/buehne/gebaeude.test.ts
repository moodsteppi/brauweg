import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { budgetGrenze, modellKamine } from './gebaeude';

describe('budgetGrenze (Detailstufen)', () => {
  it('lässt alle durch, solange das Budget reicht', () => {
    expect(budgetGrenze(new Float32Array([5, 3, 9]), 3, 3)).toBe(Infinity);
    expect(budgetGrenze(new Float32Array([5, 3, 9]), 2, 5)).toBe(Infinity);
  });

  it('nimmt die nächsten zuerst', () => {
    const masse = new Float32Array([40, 12, 33, 7, 21, 0]);
    // Nur die ersten fünf Werte zählen; die drei kleinsten sind 7, 12, 21.
    expect(budgetGrenze(masse, 5, 3)).toBe(21);
  });

  it('ohne Budget gilt niemand als nah', () => {
    expect(budgetGrenze(new Float32Array([1, 2]), 2, 0)).toBe(-Infinity);
  });
});

describe('modellKamine', () => {
  it('setzt den Rauch auf den höchsten Modellpunkt nahe dem Ersatzschornstein', () => {
    const geo = new THREE.BufferGeometry();
    // Dachfirst bei y 0,8 mitten, Schornsteinspitze bei (0,2 | 1,1 | 0), ferner Turm bei (0,9 | 2 | 0,9).
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.8, 0, 0.2, 1.1, 0, 0.9, 2, 0.9, -0.4, 0.3, 0.3], 3));
    const k = modellKamine({ kamine: [new THREE.Vector3(0.16, 0.5, -0.05)] }, [geo], 1);
    expect(k).toHaveLength(1);
    expect(k[0].x).toBeCloseTo(0.2);
    expect(k[0].y).toBeCloseTo(1.12);
  });

  it('lässt einen Schornstein weg, wenn das Modell dort nichts hat', () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0.9, 1, 0.9], 3));
    expect(modellKamine({ kamine: [new THREE.Vector3(-0.4, 0.5, -0.4)] }, [geo], 1)).toHaveLength(0);
  });
});
