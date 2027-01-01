/**
 * Die Tischplatten in der Sicht des Alien: durchscheinend, mit einem kräftigen Rand. Es muss sehen, wer darunter läuft, und ebenso, worauf jemand
 * steht, der oben ist: Ohne sie schwebte er in der Luft. Vier Striche führen vom Rand zu den abgeschnittenen Beinen.
 *
 * Alle zusammen sind EIN Zeichenaufruf. Für die Menschen gibt es sie nicht, die sehen die echten Platten (`hochplatten`).
 */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three';

import { HOCHPLATTEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BETT } from '@brauweg/schuhkarton-kern/jagd/bett';

import { SCHNITT } from './formen';
import { PLATTENFARBE } from './riesenmoebel';

/** Deckung der Fläche, des Rands und der Striche nach unten. */
const FLAECHE = 0.26, KANTE = 0.85, STRICH = 0.4;
/** So breit sind Rand und Strich (m). */
const BREIT = 0.18;

export interface Tischglas { netz: Mesh; /** 0 weg bis 1 ganz da. */ stelle: (anteil: number) => void; entsorgen: () => void }

export function baueTischglas(): Tischglas {
  const ort: number[] = [], farbe: number[] = [], index: number[] = [], c = new Color();
  const viereck = (punkte: readonly (readonly [number, number, number])[], a: number): void => {
    const n = ort.length / 3;
    for (const p of punkte) { ort.push(...p); farbe.push(c.r, c.g, c.b, a); }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (const p of HOCHPLATTEN) {
    c.set(PLATTENFARBE[p.art]);
    const [x0, x1, z0, z1] = [p.x - p.b / 2, p.x + p.b / 2, p.z - p.t / 2, p.z + p.t / 2], y = p.y, u = p.y - p.dicke;
    // Tuch und Lehne hängen: Von ihnen sieht man die Seite, die nach vorn zeigt.
    if (p.dicke > 1) { viereck([[x0, u, z1], [x1, u, z1], [x1, y, z1], [x0, y, z1]], FLAECHE * 1.4); viereck([[x0, y - BREIT, z1], [x1, y - BREIT, z1], [x1, y, z1], [x0, y, z1]], KANTE); continue; }
    viereck([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], FLAECHE);
    for (const [a, b, d, e] of [[x0, x1, z0, z0 + BREIT], [x0, x1, z1 - BREIT, z1], [x0, x0 + BREIT, z0 + BREIT, z1 - BREIT], [x1 - BREIT, x1, z0 + BREIT, z1 - BREIT]] as const) viereck([[a, y, e], [b, y, e], [b, y, d], [a, y, d]], KANTE);
    // Die Dicke der Platte, vorn.
    viereck([[x0, u, z1], [x1, u, z1], [x1, y, z1], [x0, y, z1]], STRICH);
    // Eine Spur weiter innen als der Rand: Das Brett zur Rutsche beginnt genau an der Vorderkante des Schranks.
    for (const x of [x0, x1]) for (const z of [z0 + 0.02, z1 - 0.02]) viereck([[x - BREIT / 2, SCHNITT, z], [x + BREIT / 2, SCHNITT, z], [x + BREIT / 2, u, z], [x - BREIT / 2, u, z]], STRICH);
  }
  // Auch das Riesenbett: Darauf liegt jemand, darunter läuft jemand. Die Fläche ist blass und bis auf den Umriss vom Kissen leer: Jeder Strich darauf sähe aus wie eine Wand darunter.
  const { x0: links, x1: rechts, z0: hinten, z1: vorn, oben } = BETT;
  const rahmen = (x0: number, x1: number, z0: number, z1: number, breit: number, a: number): void => { for (const [p, q, d, e] of [[x0, x1, z0, z0 + breit], [x0, x1, z1 - breit, z1], [x0, x0 + breit, z0 + breit, z1 - breit], [x1 - breit, x1, z0 + breit, z1 - breit]] as const) viereck([[p, oben, e], [q, oben, e], [q, oben, d], [p, oben, d]], a); };
  c.set(PLATTENFARBE.bett);
  viereck([[links, oben, vorn], [rechts, oben, vorn], [rechts, oben, hinten], [links, oben, hinten]], FLAECHE * 0.4);
  rahmen(links, rechts, hinten, vorn, BREIT, KANTE);
  viereck([[links, BETT.unten, vorn], [rechts, BETT.unten, vorn], [rechts, oben, vorn], [links, oben, vorn]], STRICH);
  rahmen(links + 0.3, links + 2.7, hinten + 1.3, vorn - 1.3, 0.08, STRICH * 0.6);
  const form = new BufferGeometry();
  form.setAttribute('position', new Float32BufferAttribute(ort, 3));
  form.setAttribute('color', new Float32BufferAttribute(farbe, 4));
  form.setIndex(index);
  const stoff = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true }), netz = new Mesh(form, stoff);
  netz.name = 'tischglas';
  netz.visible = false;
  return {
    netz,
    stelle(anteil) { netz.visible = anteil > 0.02; stoff.opacity = anteil; },
    entsorgen() { form.dispose(); stoff.dispose(); },
  };
}
