/**
 * Spuren: Jeder Tritt am Boden bleibt eine Weile stehen, in der Farbe dessen, der dort lief. Im Schnee und nach einer Lache ist er satt und bleibt viel
 * länger. Das Alien sieht die Spuren in seinem Licht und kann ihnen folgen; laufen viele durcheinander, wird das schwer.
 *
 * Wer in der Badewanne war, durch die Pfütze davor lief (wanne.ts) oder durch den Fluss im Wildgarten watete, hinterlässt ein paar nasse Abdrücke; sie trocknen schnell, und auf dem Teppich ist Schluss.
 *
 * Wer in der Garage durch die Farbe aus dem großen Eimer lief (eimer.ts), hinterlässt bunte, und die sieht das Alien von weitem am besten.
 *
 * Aktionen: keine. Schreibt: welt.spuren, Mensch.sohle, Mensch.nass, Mensch.farbe, Mensch.farbtritte. Meldet: bekleckst. Zahlen: SPUR, Flächen: SCHNEE, LACHEN.
 */
import { LACHEN, SCHNEE, aufFleck, imKarton } from './arena.js';
import { wirdGefuehrt } from './bewegung.js';
import type { Aktion, Kontext, Mensch, MenschId, Punkt, RegelteilFabrik, Spur, Teilsicht } from './typen.js';
import { FARBEIMER, SPUR } from './werte.js';
import { aufTeppich } from './badmoebel.js';
import { inFarbe } from './eimerplatz.js';
import { inPfuetze } from './wanne.js';
import { flussBei } from './wildgarten.js';

/** Wie lange ein Abdruck zu sehen ist. */
export const spurDauer = ({ satt, nass, bunt }: Pick<Spur, 'satt' | 'nass' | 'bunt'>): number => (bunt ? FARBEIMER.spur : nass ? SPUR.trocknet : satt ? SPUR.satt : SPUR.dauer);
/** Zentimeter reichen für einen Abdruck, und er geht so über die Leitung, wie er hier steht. */
const r2 = (v: number): number => Math.round(v * 100) / 100 || 0;

export const spuren: RegelteilFabrik = () => {
  let naechste = 0;
  const zuletzt = new Map<MenschId, Punkt & { links: boolean }>();

  function trete(k: Kontext, f: Mensch, links: boolean): void {
    const { welt } = k, lache = LACHEN.find((l) => aufFleck(l, f.x, f.z));
    if (lache) {
      if (f.sohle === 0) k.melde({ art: 'bekleckst', mensch: f.id, farbe: lache.farbe, x: f.x, y: f.y, z: f.z });
      f.sohle = SPUR.tritte;
      // In der Lache selbst sieht man keinen Tritt.
      return;
    }
    // Mit nassen Füßen tapst man noch ein paar Schritte weit; der Teppich macht sie trocken.
    if (inPfuetze(f, welt.wanne.ueber) || flussBei(f.x, f.z)) { f.nass = SPUR.nass; return; }
    if (aufTeppich(f)) f.nass = 0;
    // Und mit Farbe aus dem Eimer noch viel weiter. In der Farbe selbst sieht man keinen Tritt.
    const farbe = inFarbe(f, welt.eimer, welt.zeit);
    if (farbe !== null) { f.farbe = farbe; f.farbtritte = FARBEIMER.tritte; return; }
    const seite = links ? SPUR.breite : -SPUR.breite;
    welt.spuren[naechste] = {
      x: r2(f.x + Math.cos(f.winkel) * seite), z: r2(f.z - Math.sin(f.winkel) * seite), winkel: r2(f.winkel), links, wer: f.id,
      satt: f.sohle > 0 || SCHNEE.some((s) => aufFleck(s, f.x, f.z)), um: r2(welt.zeit), ...(f.farbtritte > 0 ? { bunt: f.farbe } : f.nass > 0 && { nass: true }),
    };
    if (f.farbtritte > 0) f.farbtritte--;
    if (f.nass > 0) f.nass--;
    naechste = (naechste + 1) % SPUR.plaetze;
    if (f.sohle > 0) f.sohle--;
  }

  return {
    name: 'spuren',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k;
      welt.spuren.forEach((s, i) => { if (s && welt.zeit - s.um >= spurDauer(s)) welt.spuren[i] = null; });
      for (const f of welt.menschen) {
        if (f.schwimmt) f.nass = SPUR.nass;
        // Aus dem Aquarium kommt man triefend: Die Spur führt doppelt so weit.
        if (f.taucht) f.nass = 2 * SPUR.nass;
        if (f.ort !== 'haus' || f.taucht || imKarton(f) || f.gang || f.fahrt || wirdGefuehrt(f) || !f.amBoden || Math.abs(f.y) > 0.05) { zuletzt.delete(f.id); continue; }
        const z = zuletzt.get(f.id);
        if (z && Math.hypot(f.x - z.x, f.z - z.z) < SPUR.schritt) continue;
        const links = !(z?.links ?? false);
        zuletzt.set(f.id, { x: f.x, z: f.z, links });
        // Der erste Halt an einer Stelle ist noch kein Tritt.
        if (z) trete(k, f, links);
      }
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
