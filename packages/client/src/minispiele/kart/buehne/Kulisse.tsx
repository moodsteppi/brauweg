/**
 * Kulissenring: gemalte, freigestellte Bildstreifen auf einem Zylinder
 * zwischen Strecke und Panorama.
 *
 * Robin (07.12.): Die gemalten Hintergründe sehen gut aus, und es ist viel
 * leichter, sie zu malen als alles Ferne als 3D-Bauten aufzustellen. Deshalb
 * gibt es drei Schichten: nah an der Strecke echtes 3D, in der Mitte dieser
 * Ring, ganz hinten das Panorama (Himmel.tsx). Weil Ring und Panorama
 * verschieden weit weg sind, verschieben sie sich beim Fahren gegeneinander —
 * das gibt Tiefe, die ein einzelnes Bild nicht hat.
 *
 * Der Ring schreibt Tiefe (anders als das Panorama): Gelände davor verdeckt
 * seinen Fuß, und er selbst verdeckt den Rand des Geländes dahinter. So sieht
 * man nie, wo die Bühne aufhört.
 */

import { useEffect, useMemo, useState } from 'react';
import { BackSide, MeshBasicMaterial, MirroredRepeatWrapping, SRGBColorSpace, type Texture, TextureLoader } from 'three';

export function Kulissenring({
  mitte,
  radius,
  streifen,
  hoehe,
  fuss,
  versatz = 0,
}: {
  mitte: [number, number];
  /** Abstand zur Streckenmitte — außerhalb der Strecke, innerhalb des Panoramas. */
  radius: number;
  /** Bildadressen (WebP mit Alpha); jeder Streifen bekommt einen gleich großen Bogen. */
  streifen: readonly string[];
  /** Höhe des Rings in der Welt; daraus folgt, wie oft ein Bild auf seinem Bogen steht. */
  hoehe: number;
  /** Unterkante (Weltkoordinate y) — tief genug, dass das Gelände sie verdeckt. */
  fuss: number;
  /** Drehung des ganzen Rings, damit die Nahtstellen nicht hinter markanten Stellen der Strecke liegen. */
  versatz?: number;
}): React.JSX.Element {
  const [bilder, setBilder] = useState<Texture[]>([]);
  const schluessel = streifen.join('|');
  useEffect(() => {
    // TextureLoader im Effekt statt useTexture: In der Leinwand darf nichts anhalten (CLAUDE.md).
    let weg = false;
    const geladen: Texture[] = [];
    void Promise.all(
      schluessel.split('|').map(
        (url) =>
          new Promise<Texture | null>((fertig) => {
            new TextureLoader().load(url, fertig, undefined, () => fertig(null));
          }),
      ),
    ).then((liste) => {
      for (const t of liste) {
        if (!t) continue;
        t.colorSpace = SRGBColorSpace;
        // Gespiegelt wiederholt: Jede Kopie stößt an ihr Spiegelbild, es gibt keine Naht.
        t.wrapS = MirroredRepeatWrapping;
        geladen.push(t);
      }
      if (weg) geladen.forEach((t) => t.dispose());
      else setBilder(geladen);
    });
    return () => {
      weg = true;
      geladen.forEach((t) => t.dispose());
    };
  }, [schluessel]);
  const teil = (2 * Math.PI) / Math.max(1, bilder.length);
  const stoffe = useMemo(
    () =>
      bilder.map((t) => {
        const bild = t.image as { width: number; height: number };
        const seiten = bild.width / bild.height;
        // So oft wie nötig, damit das Bild in der Höhe `hoehe` sein Seitenverhältnis behält; gerade Zahl, damit
        // beide Enden eines Bogens ungespiegelt sind.
        t.repeat.x = Math.max(2, 2 * Math.round((radius * teil) / (hoehe * seiten) / 2));
        t.needsUpdate = true;
        // Unbeleuchtet (das Licht ist schon gemalt), aber mit Nebel: Der Ring bekommt denselben Dunst wie das
        // Gelände davor, sonst stünde er wie ein Plakat in der Landschaft. Harte Alphakante statt Überblendung:
        // Er schreibt Tiefe, halbdurchsichtige Ränder gäben Säume.
        return new MeshBasicMaterial({ map: t, side: BackSide, alphaTest: 0.5, fog: true });
      }),
    [bilder, radius, teil, hoehe],
  );
  useEffect(() => () => stoffe.forEach((m) => m.dispose()), [stoffe]);
  return (
    <group position={[mitte[0], fuss + hoehe / 2, mitte[1]]} rotation-y={versatz}>
      {stoffe.map((m, nr) => (
        <mesh key={nr} material={m}>
          <cylinderGeometry args={[radius, radius, hoehe, 96, 1, true, nr * teil, teil]} />
        </mesh>
      ))}
    </group>
  );
}
