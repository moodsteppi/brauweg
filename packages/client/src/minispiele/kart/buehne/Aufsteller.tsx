/**
 * Aufsteller: gemalte, freigestellte Kulissenteile (Felsnadeln, Tannengruppen,
 * Felsköpfe) als Billboards, die sich um die Hochachse zur Kamera drehen.
 *
 * Sie füllen die Mitte zwischen der 3D-Nähe an der Strecke und dem
 * Kulissenring (Kulisse.tsx): Hänge, die man nur von Weitem sieht, brauchen
 * kein Modell mit tausenden Dreiecken, ein gemaltes Bild reicht — und es
 * sieht gemalt besser aus (Robin, 07.12.). Nah an der Fahrbahn verraten sie
 * sich als flach, deshalb stehen sie erst ab ~35 Einheiten.
 *
 * Gedreht wird im Vertex-Shader (die Instanzmatrix trägt nur Ort und Größe),
 * nicht je Bild in JavaScript: Es sind hunderte, und in der geteilten Sicht
 * schaut jede Kamera aus einer anderen Richtung.
 */

import { useEffect, useMemo, useState } from 'react';
import { InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type Texture, TextureLoader } from 'three';

/** Ein Teil im Atlas: Bildausschnitt (0–1, v von unten) und Seitenverhältnis Breite/Höhe. */
export interface Atlasteil {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  seiten: number;
}

export interface Aufstellung {
  x: number;
  z: number;
  /** Fußhöhe (etwas unter dem Gelände, damit kein Spalt bleibt). */
  y: number;
  teil: number;
  /** Höhe in der Welt; die Breite folgt aus dem Seitenverhältnis des Teils. */
  hoehe: number;
  /** Spiegeln (negative Breite): So sieht derselbe Fels zweimal anders aus. */
  spiegel: boolean;
}

function billboardStoff(t: Texture): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ map: t, alphaTest: 0.5, fog: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `
      // Mitte und Größe aus der Instanzmatrix, gedreht wird nur um die Hochachse zur Kamera.
      vec4 fussW = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float breite = instanceMatrix[0][0];
      float hoehe = instanceMatrix[1][1];
      vec3 rechts = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      rechts = normalize(vec3(rechts.x, 0.0, rechts.z) + vec3(1e-5, 0.0, 0.0));
      vec3 welt = fussW.xyz + rechts * transformed.x * breite + vec3(0.0, transformed.y * hoehe, 0.0);
      vec4 mvPosition = viewMatrix * vec4(welt, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      `,
    );
  };
  return m;
}

export function Aufsteller({ bild, atlas, orte }: { bild: string; atlas: readonly Atlasteil[]; orte: readonly Aufstellung[] }): React.JSX.Element | null {
  const [textur, setTextur] = useState<Texture | null>(null);
  useEffect(() => {
    // TextureLoader im Effekt statt useTexture: In der Leinwand darf nichts anhalten (CLAUDE.md).
    let weg = false;
    let geladen: Texture | null = null;
    new TextureLoader().load(bild, (t) => {
      t.colorSpace = SRGBColorSpace;
      geladen = t;
      if (weg) t.dispose();
      else setTextur(t);
    });
    return () => {
      weg = true;
      geladen?.dispose();
    };
  }, [bild]);
  const stoff = useMemo(() => (textur ? billboardStoff(textur) : null), [textur]);
  useEffect(() => () => stoff?.dispose(), [stoff]);
  const netze = useMemo(() => {
    if (!stoff) return [];
    return atlas.map((teil, nr) => {
      const liste = orte.filter((o) => o.teil === nr);
      const geo = new PlaneGeometry(1, 1);
      geo.translate(0, 0.5, 0);
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) ? teil.u1 : teil.u0, uv.getY(i) ? teil.v1 : teil.v0);
      const netz = new InstancedMesh(geo, stoff, Math.max(1, liste.length));
      netz.count = liste.length;
      const m = new Matrix4();
      liste.forEach((o, i) => {
        const b = o.hoehe * teil.seiten * (o.spiegel ? -1 : 1);
        m.set(b, 0, 0, o.x, 0, o.hoehe, 0, o.y, 0, 0, 1, o.z, 0, 0, 0, 1);
        netz.setMatrixAt(i, m);
      });
      netz.instanceMatrix.needsUpdate = true;
      // Die Hülle der Instanzen kennt three nicht (der Shader verschiebt die Ecken): nie wegschneiden.
      netz.frustumCulled = false;
      return netz;
    });
  }, [stoff, atlas, orte]);
  useEffect(() => () => netze.forEach((n) => n.geometry.dispose()), [netze]);
  if (!netze.length) return null;
  return (
    <group>
      {netze.map((n, i) => (
        <primitive key={i} object={n} />
      ))}
    </group>
  );
}
