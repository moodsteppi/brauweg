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
import { DoubleSide, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type Texture, TextureLoader } from 'three';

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
  /**
   * Feste Blickrichtung (Winkel um die Hochachse, 0 = Bild zeigt nach +z). Ohne sie dreht sich der Aufsteller zur
   * Kamera. Auf dem Burghof fährt man die Wendel im Kreis hinauf, und die Bilder drehten sich sichtbar mit —
   * „wirkt verbacken“ (Robin, 07.12.2026). Fest zur nächsten Fahrbahn hin sieht man sie fast immer von vorn.
   */
  dreh?: number;
}

/**
 * Fußhöhe eines Aufstellers am Hang: die tiefste Geländehöhe unter seiner ganzen Breite, nicht nur unter der
 * Mitte. Das Bild dreht sich zur Kamera, und von der Seite gesehen hing die hangabwärts liegende Hälfte in der
 * Luft — in der Bucht ein halber Ruinenbogen gleich am Start (Robin, 07.12.2026).
 */
export function fussAmHang(hoehe: (x: number, z: number) => number, x: number, z: number, halbeBreite: number): number {
  const mitte = hoehe(x, z);
  let tief = mitte;
  for (const anteil of [0.5, 1]) {
    for (let k = 0; k < 8; k += 1) {
      const w = (k / 8) * Math.PI * 2;
      tief = Math.min(tief, hoehe(x + Math.cos(w) * halbeBreite * anteil, z + Math.sin(w) * halbeBreite * anteil));
    }
  }
  // Höchstens 0,3 der halben Breite unter die Mitte: Am steilen Burghof-Hang sank das Bild sonst so tief, dass
  // man es von unten nur noch halb sah („nach dem Fix im Boden versunken“, Robin, 08.12.2026). Ein Rest Luft an
  // der Talseite fällt weniger auf als ein Haus ohne Erdgeschoss.
  return Math.max(tief, mitte - halbeBreite * 0.3);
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

export function Aufsteller({ bild, atlas, orte, ton }: { bild: string; atlas: readonly Atlasteil[]; orte: readonly Aufstellung[]; ton?: string }): React.JSX.Element | null {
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
  const fest = orte.length > 0 && orte.every((o) => o.dreh !== undefined);
  const stoff = useMemo(() => {
    if (!textur) return null;
    const m = fest ? new MeshBasicMaterial({ map: textur, alphaTest: 0.5, fog: true, side: DoubleSide }) : billboardStoff(textur);
    if (ton) m.color.set(ton);
    return m;
  }, [textur, fest, ton]);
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
        if (o.dreh !== undefined) {
          // Fest gedreht: lokale X-Achse (Bildbreite) um die Hochachse, Bild schaut nach (sin, cos).
          const c = Math.cos(o.dreh);
          const sn = Math.sin(o.dreh);
          m.set(b * c, 0, sn, o.x, 0, o.hoehe, 0, o.y, -b * sn, 0, c, o.z, 0, 0, 0, 1);
        } else m.set(b, 0, 0, o.x, 0, o.hoehe, 0, o.y, 0, 0, 1, o.z, 0, 0, 0, 1);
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
