// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/kachelformat.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Binärformat für gebackene Stadtteile („GRK1“): kleiner JSON-Kopf, danach ausgerichtete Zahlenfelder.
// Wird vom Backwerkzeug (Node) geschrieben und von Client und Server gelesen.

export type Feldtyp = 'f32' | 'u8' | 'u16' | 'u32' | 'i16';
type Feld = Float32Array | Uint8Array | Uint16Array | Uint32Array | Int16Array;
const BAUER: Record<Feldtyp, { new (b: ArrayBuffer, o: number, n: number): Feld; BYTES_PER_ELEMENT: number }> = {
  f32: Float32Array, u8: Uint8Array, u16: Uint16Array, u32: Uint32Array, i16: Int16Array,
};
const MAGIE = 0x314b5247; // "GRK1"

/** gzip-gepackt? (Broweg liefert ohne Kompression aus, deshalb liegen die .grk dort vorgepackt) */
export const istGzip = (b: ArrayBuffer) => b.byteLength > 2 && new Uint8Array(b, 0, 2)[0] === 0x1f && new Uint8Array(b, 0, 2)[1] === 0x8b;
/** .grk aus einer Antwort lesen, vorgepackte Dateien im Browser entpacken (DecompressionStream) */
export async function grkPuffer(r: Response): Promise<ArrayBuffer> {
  const b = await r.arrayBuffer();
  if (!istGzip(b)) return b;
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export interface Paket {
  meta: Record<string, unknown>;
  felder: Record<string, Feld>;
}

function typVon(f: Feld): Feldtyp {
  if (f instanceof Float32Array) return 'f32';
  if (f instanceof Uint8Array) return 'u8';
  if (f instanceof Uint16Array) return 'u16';
  if (f instanceof Uint32Array) return 'u32';
  return 'i16';
}

export function packen(p: Paket): Uint8Array {
  const kopfFelder: Record<string, { typ: Feldtyp; anzahl: number; offset: number }> = {};
  let offset = 0;
  for (const [name, f] of Object.entries(p.felder)) {
    kopfFelder[name] = { typ: typVon(f), anzahl: f.length, offset };
    offset += Math.ceil(f.byteLength / 4) * 4;
  }
  const kopf = new TextEncoder().encode(JSON.stringify({ meta: p.meta, felder: kopfFelder }));
  const kopfLaenge = Math.ceil(kopf.length / 4) * 4;
  const aus = new Uint8Array(8 + kopfLaenge + offset);
  const dv = new DataView(aus.buffer);
  dv.setUint32(0, MAGIE, true);
  dv.setUint32(4, kopfLaenge, true);
  aus.set(kopf, 8);
  aus.fill(0x20, 8 + kopf.length, 8 + kopfLaenge);
  const basis = 8 + kopfLaenge;
  for (const [name, f] of Object.entries(p.felder)) {
    aus.set(new Uint8Array(f.buffer, f.byteOffset, f.byteLength), basis + kopfFelder[name].offset);
  }
  return aus;
}

export function auspacken(puffer: ArrayBuffer): Paket {
  const dv = new DataView(puffer);
  if (dv.getUint32(0, true) !== MAGIE) throw new Error('kein GRK1-Paket');
  const kopfLaenge = dv.getUint32(4, true);
  const kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(puffer, 8, kopfLaenge)));
  const basis = 8 + kopfLaenge;
  const felder: Record<string, Feld> = {};
  for (const [name, f] of Object.entries(kopf.felder as Record<string, { typ: Feldtyp; anzahl: number; offset: number }>)) {
    felder[name] = new BAUER[f.typ](puffer, basis + f.offset, f.anzahl);
  }
  return { meta: kopf.meta, felder };
}
