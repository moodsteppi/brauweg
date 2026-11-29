import { Bone, BoxGeometry, Group, Mesh, MeshStandardMaterial, Skeleton, SkinnedMesh, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { entsorgeModell, halteGeladen } from './stoffe';

/*
 * Freigeben geladener Modelle. Geprüft wird über die `dispose`-Ereignisse,
 * die three bei jedem Freigeben feuert — dafür braucht es keinen
 * Grafikkontext.
 *
 * Anlass (Codex-Review 29.11.2026): Beim Kurswechsel ging nur die
 * Basistextur (`map`) eines Materials weg, und der Golf-Pinguin lud sein
 * Modell je Loch neu, ohne das alte je freizugeben.
 */

function zaehler(): { zaehle: (ding: { addEventListener: (art: 'dispose', f: () => void) => void }) => () => number } {
  return {
    zaehle: (ding) => {
      let n = 0;
      ding.addEventListener('dispose', () => {
        n += 1;
      });
      return () => n;
    },
  };
}

describe('entsorgeModell', () => {
  it('gibt jede Textur eines Materials frei, nicht nur die Basistextur', () => {
    const { zaehle } = zaehler();
    const map = new Texture();
    const normalen = new Texture();
    const rauheit = new Texture();
    const leuchten = new Texture();
    const stoff = new MeshStandardMaterial({ map, normalMap: normalen, roughnessMap: rauheit, emissiveMap: leuchten });
    const geo = new BoxGeometry();
    const wurzel = new Group();
    wurzel.add(new Mesh(geo, stoff));
    const texturen = [map, normalen, rauheit, leuchten].map(zaehle);
    const stoffZahl = zaehle(stoff);
    const geoZahl = zaehle(geo);
    entsorgeModell(wurzel);
    for (const t of texturen) expect(t()).toBe(1);
    expect(stoffZahl()).toBe(1);
    expect(geoZahl()).toBe(1);
  });

  it('gibt Geteiltes genau einmal frei', () => {
    const { zaehle } = zaehler();
    const bild = new Texture();
    // Zwei Materialien teilen sich ein Bild, zwei Netze ein Material und eine Geometrie.
    const a = new MeshStandardMaterial({ map: bild });
    const b = new MeshStandardMaterial({ map: bild, aoMap: bild });
    const geo = new BoxGeometry();
    const wurzel = new Group();
    wurzel.add(new Mesh(geo, a), new Mesh(geo, a), new Mesh(geo, [a, b]));
    const bildZahl = zaehle(bild);
    const aZahl = zaehle(a);
    const bZahl = zaehle(b);
    const geoZahl = zaehle(geo);
    entsorgeModell(wurzel);
    expect(bildZahl()).toBe(1);
    expect(aZahl()).toBe(1);
    expect(bZahl()).toBe(1);
    expect(geoZahl()).toBe(1);
  });

  it('gibt das Skelett eines Netzes mit Knochen frei (die Knochentextur)', () => {
    const knochen = [new Bone(), new Bone()];
    knochen[0].add(knochen[1]);
    const netz = new SkinnedMesh(new BoxGeometry(), new MeshStandardMaterial());
    const skelett = new Skeleton(knochen);
    netz.add(knochen[0]);
    netz.bind(skelett);
    const frei = vi.spyOn(skelett, 'dispose');
    entsorgeModell(netz);
    expect(frei).toHaveBeenCalledTimes(1);
  });
});

describe('halteGeladen', () => {
  it('reicht das Geladene weiter und gibt es beim Abbau frei', async () => {
    const setze = vi.fn();
    const entsorge = vi.fn();
    const abbau = halteGeladen(Promise.resolve('modell'), setze, entsorge);
    await Promise.resolve();
    await Promise.resolve();
    expect(setze).toHaveBeenCalledWith('modell');
    expect(entsorge).not.toHaveBeenCalled();
    abbau();
    expect(entsorge).toHaveBeenCalledWith('modell');
    // Ein zweiter Abbau gibt nicht doppelt frei.
    abbau();
    expect(entsorge).toHaveBeenCalledTimes(1);
  });

  it('gibt frei, was erst NACH dem Abbau ankommt — und reicht es nicht mehr weiter', async () => {
    let fertig: (wert: string) => void = () => undefined;
    const laden = new Promise<string>((f) => {
      fertig = f;
    });
    const setze = vi.fn();
    const entsorge = vi.fn();
    const abbau = halteGeladen(laden, setze, entsorge);
    abbau();
    fertig('spaet');
    await laden;
    await Promise.resolve();
    expect(setze).not.toHaveBeenCalled();
    expect(entsorge).toHaveBeenCalledWith('spaet');
  });

  it('tut nichts, wenn das Laden scheitert (null)', async () => {
    const setze = vi.fn();
    const entsorge = vi.fn();
    const abbau = halteGeladen(Promise.resolve(null), setze, entsorge);
    await Promise.resolve();
    abbau();
    expect(setze).not.toHaveBeenCalled();
    expect(entsorge).not.toHaveBeenCalled();
  });
});
