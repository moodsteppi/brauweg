/**
 * Was alle brauchen, die während der Inkursion echte Körper oder Punkte in den Kasten stellen (Raketen, Trümmer): Orte stehen in denselben Maßen wie das Bild in den Scheiben (Rahmen des Betrachters,
 * verlauf.ts) und liegen hier, um den Faktor Abstand/gedachter Abstand verkleinert, um die Kastenmitte. So passt beides aufeinander, und was weit fliegt, kommt aus dem Kasten heraus.
 */
import { HALBMESSER } from './shader';

/** So weit weg steht das gedachte Auge während der Inkursion, aus dem echten Abstand `echt`. */
export const FERNE = 'max(20.7, 6.1 * echt)';

/** Für Eckenprogramme. Braucht die Werte `uMitte` und `uHalb` der Scheiben, dazu `uErde` (beide Mittelpunkte) und `uGross` (`groesse(u)`). */
export const RAHMEN = /* glsl */ `
  uniform vec3 uMitte; uniform vec2 uHalb; uniform vec3 uErde[2]; uniform float uGross;

  /** In die Welt: dieselbe Lage zum Auge wie im Bild der Scheiben. \`mass\`: so lang ist dort ein Meter des Bildes. */
  vec3 inDieWelt(vec3 p, out float mass) {
    vec3 weg = cameraPosition - uMitte;
    float echt = length(weg);
    vec3 hinten = weg / echt, oben = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 rechts = normalize(cross(oben, hinten)), hoch = cross(hinten, rechts);
    mass = echt / ${FERNE};
    return uMitte + (rechts * p.x + hoch * p.y + hinten * p.z) * mass;
  }

  /** Was im Kasten liegt, bekommt die Tiefe der Scheibe davor, sonst verdeckte das Glas es. Figuren und Möbel vor dem Kasten verdecken es weiter. */
  vec4 vorDasGlas(vec3 welt) {
    vec4 ort = projectionMatrix * viewMatrix * vec4(welt, 1.0);
    vec3 halb = vec3(uHalb.x, uHalb.y, uHalb.x);
    if (any(greaterThan(abs(welt - uMitte), halb))) return ort;
    vec3 d = welt - cameraPosition;
    vec3 t1 = (uMitte - halb - cameraPosition) / d, t2 = (uMitte + halb - cameraPosition) / d;
    vec3 k = min(t1, t2);
    float t = max(max(k.x, k.y), k.z);
    if (t <= 0.0 || t >= 1.0) return ort;
    vec4 vorn = projectionMatrix * viewMatrix * vec4(cameraPosition + d * t * 0.997, 1.0);
    // Ein Hauch der eigenen Tiefe bleibt, damit sich die Körper untereinander richtig verdecken.
    ort.z = (vorn.z / vorn.w - 0.00003 * (1.0 - t)) * ort.w;
    return ort;
  }

  /** 1, wenn eine der beiden Erden zwischen dem Auge und \`p\` steht, am Rand weich. Die Erden selbst sind nur gemalt und haben keine Tiefe. */
  float verdeckt(vec3 p) {
    float echt = length(cameraPosition - uMitte), r = ${HALBMESSER.toFixed(1)} * uGross, v = 0.0;
    vec3 auge = vec3(0.0, 0.0, ${FERNE}), d = p - auge;
    float weit = length(d); d /= weit;
    for (int i = 0; i < 2; i++) {
      vec3 m = uErde[i] - auge;
      float b = dot(m, d), q = sqrt(max(dot(m, m) - b * b, 0.0));
      if (b > 0.0 && q < r && weit > b - sqrt(r * r - q * q) + 0.05) v = max(v, smoothstep(r, r * 0.985, q));
    }
    return v;
  }`;
