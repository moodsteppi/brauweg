/**
 * Texturpolster für gebackene Modelle (TripoSG → Blender): Die Farbinseln im
 * Atlas liegen dicht an dicht, dazwischen ist Hintergrund. Beim Verkleinern
 * (Mipmaps) mischt die Grafikkarte diesen Hintergrund in die Ränder der
 * Inseln — aus der Ferne sieht ein Strohdach dann aus, als brenne es.
 *
 * Abhilfe beim Laden: Die UV-Dreiecke werden in eine Maske gezeichnet, und
 * jede Farbinsel wird nach außen in den Hintergrund „ausgeblutet“ (Dilatation).
 * Danach dürfen Mipmaps mischen, so viel sie wollen. Einmal je Modell,
 * 512² etwa 20–40 ms.
 */

import * as THREE from 'three';

/** Liefert eine neue, gepolsterte Textur oder null, wenn es nichts zu tun gibt. */
export function polstereTextur(karte: THREE.Texture, geo: THREE.BufferGeometry, schritte = 16): THREE.Texture | null {
  const bild = karte.image as CanvasImageSource & { width: number; height: number };
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!bild || !uv || !bild.width || !bild.height || typeof document === 'undefined') return null;
  const B = bild.width;
  const H = bild.height;
  const leinwand = document.createElement('canvas');
  leinwand.width = B;
  leinwand.height = H;
  const ctx = leinwand.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(bild, 0, 0);
  const farbe = ctx.getImageData(0, 0, B, H);

  // Maske: alle UV-Dreiecke, mit 1 px Rand.
  const masken = document.createElement('canvas');
  masken.width = B;
  masken.height = H;
  const mctx = masken.getContext('2d', { willReadFrequently: true });
  if (!mctx) return null;
  mctx.fillStyle = '#fff';
  mctx.strokeStyle = '#fff';
  mctx.lineWidth = 1;
  const index = geo.index;
  const n = index ? index.count : uv.count;
  // glTF: UV-Ursprung oben links (flipY = false) → Pixel = uv × Größe.
  const flip = karte.flipY;
  const px = (i: number): [number, number] => [uv.getX(i) * B, (flip ? 1 - uv.getY(i) : uv.getY(i)) * H];
  mctx.beginPath();
  for (let t = 0; t + 2 < n; t += 3) {
    const a = px(index ? index.getX(t) : t);
    const b = px(index ? index.getX(t + 1) : t + 1);
    const c = px(index ? index.getX(t + 2) : t + 2);
    mctx.moveTo(a[0], a[1]);
    mctx.lineTo(b[0], b[1]);
    mctx.lineTo(c[0], c[1]);
    mctx.closePath();
  }
  mctx.fill();
  mctx.stroke();
  const maskeDaten = mctx.getImageData(0, 0, B, H).data;
  const belegt = new Uint8Array(B * H);
  let anzahl = 0;
  for (let i = 0; i < B * H; i++) {
    if (maskeDaten[i * 4] > 127) {
      belegt[i] = 1;
      anzahl++;
    }
  }
  if (anzahl === 0 || anzahl === B * H) return null;

  // Ausbluten: Jeder freie Pixel neben einer Insel nimmt den Mittelwert seiner belegten Nachbarn.
  const d = farbe.data;
  let rand: number[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < B; x++) {
      const i = y * B + x;
      if (belegt[i]) continue;
      if ((x > 0 && belegt[i - 1]) || (x < B - 1 && belegt[i + 1]) || (y > 0 && belegt[i - B]) || (y < H - 1 && belegt[i + B])) rand.push(i);
    }
  }
  for (let s = 0; s < schritte && rand.length; s++) {
    const neu: number[] = [];
    for (const i of rand) {
      const x = i % B;
      const y = (i - x) / B;
      let r = 0;
      let g = 0;
      let bl = 0;
      let k = 0;
      for (const j of [x > 0 ? i - 1 : -1, x < B - 1 ? i + 1 : -1, y > 0 ? i - B : -1, y < H - 1 ? i + B : -1]) {
        if (j < 0 || belegt[j] !== 1) continue;
        r += d[j * 4];
        g += d[j * 4 + 1];
        bl += d[j * 4 + 2];
        k++;
      }
      if (!k) continue;
      d[i * 4] = r / k;
      d[i * 4 + 1] = g / k;
      d[i * 4 + 2] = bl / k;
      d[i * 4 + 3] = 255;
      belegt[i] = 2;
    }
    // Erst nach dem Durchgang gelten die neuen Pixel als belegt (sonst läuft eine Farbe in eine Richtung davon).
    for (const i of rand) {
      if (belegt[i] !== 2) continue;
      belegt[i] = 1;
      const x = i % B;
      const y = (i - x) / B;
      for (const j of [x > 0 ? i - 1 : -1, x < B - 1 ? i + 1 : -1, y > 0 ? i - B : -1, y < H - 1 ? i + B : -1]) if (j >= 0 && !belegt[j]) neu.push(j);
    }
    rand = [...new Set(neu)];
  }
  ctx.putImageData(farbe, 0, 0);
  const t = new THREE.CanvasTexture(leinwand);
  t.flipY = karte.flipY;
  t.colorSpace = karte.colorSpace;
  t.wrapS = karte.wrapS;
  t.wrapT = karte.wrapT;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.channel = karte.channel;
  t.needsUpdate = true;
  return t;
}
