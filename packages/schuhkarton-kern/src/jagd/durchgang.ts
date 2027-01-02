/**
 * Durchgänge: welche diese Runde vernagelt sind, aufbrechen und hindurch.
 *
 * Durch einen offenen Durchgang läuft man einfach hindurch, auch durch das Kippfenster und in die Löcher im Boden: Das rechnet bewegung.ts (einstieg.ts), damit das Gerät es im selben Takt zeigt,
 *   und führt einen dann den ganzen Weg (Lauffigur.gang).
 * Aktionen: { art: 'tun' } vor einem Durchgang. Unter einem offenen Loch geht es damit hinauf; weiterzulaufen genügt dort auch, aber unten läuft man meistens nur vorbei.
 *   Ist er verriegelt, fehlt ihm zweierlei, und was zuerst kommt, ist gleich. Ist sein Werkzeug da (erkunden.ts), setzt der Druck es an, und das war es damit (`drin`).
 *   Sind alle Schlüssel da (kasten.ts), macht sich die Figur an den Schlössern zu schaffen: tutAn = { art: 'ausgang', nr }, zustand 'knackt', bis sie losläuft oder er
 *   offen ist. Das Spiel dazu führt knacken.ts. Wer beim Aufgehen dabei ist, geht gleich hindurch, sonst bräuchte es genau im
 *   gefährlichsten Augenblick noch einen Druck. Der Weg aus dem Schuhkarton steht offen (karton.ts), und wer dort oben hineinläuft, ist
 *   ebenfalls unterwegs; darauf achtet schritt().
 *   Legt das Alien etwas Schweres auf ein Loch im Boden (dinge.ts), ist es zu. Von unten stemmt man es weg: ein Knackspiel, dann fliegt das Ding beiseite. Das kracht so, dass
 *   jedes Alien die Stelle erfährt, nicht nur die Richtung. Hinauf geht es danach nicht von selbst: Manchmal will man gerade nicht dort sein, wo es gekracht hat.
 * Am Damm im Wildgarten kommt die Kurbel vor dem letzten Schloss: Das ist hier keines, sondern das Aufkurbeln (wartetAufWerkzeug in tun.ts, knack/kurbeln.ts). Am Wurmloch ist es ebenso der Sternring (knack/marken.ts).
 * Schreibt: durchgaenge (zustand, knackt, drin, farbe), Mensch.gang/tutAn/zustand/unangreifbarBis. Meldet: durchgang, angesetzt, ausgangOffen, aufgestemmt. Den Ausbruch meldet runde.ts, wenn
 *   die Bewegung am anderen Ende ankommt, und das Entkommen, wenn jemand durch ein Gartentor läuft.
 * Ausgelost wird in start(): DURCHGANG.offenHaus Ausgänge lassen sich öffnen, davon einer oder zwei im Wildgarten (DURCHGANG.zweiWilde), jeder bekommt eine Farbe, der Rest ist vernagelt. Die Grabung, der Käfig mit der Hakenkanone (flieger.ts) und das Wurmloch nehmen daran nicht teil, sie gehen immer und haben ihre eigene Farbe. Bodenbretter sind immer offen.
 *   Vor dem Loch zur Garage hängen jede Runde Bretter; sie gehen von beiden Seiten ab, ohne Schlüssel und Werkzeug (DURCHGANG.bretter).
 */
import { DURCHGAENGE, WILDWEGE, FLIEGERWEG, GELOSTE, GRABUNG, WURMLOCH, deckelAuf, gangDauer, imKarton } from './arena.js';
import { beginneGang, wirdGefuehrt } from './bewegung.js';
import { fliege } from './dinge.js';
import { gehtHindurch, kannAnsetzen, kannKnacken, laeuftHinein, vorDurchgang, wartetAufWerkzeug } from './tun.js';
import type { Aktion, Ausgangfarbe, Kontext, Mensch, RegelteilFabrik, Teilsicht } from './typen.js';
import { LOECHER } from './tunnel.js';
import { menschAnSitz } from './welt.js';
import { DURCHGANG, MENSCH } from './werte.js';
import { sperre } from './wurmloch.js';

/** Welche wegfallen, damit `offen` übrig bleiben. */
export function auslosen(nummern: readonly number[], offen: number, zufall: () => number): number[] {
  const rest = [...nummern];
  const zu: number[] = [];
  while (rest.length > offen) zu.push(...rest.splice(Math.floor(zufall() * rest.length), 1));
  return zu;
}

/** Wer aus dem Schuhkarton kommt, ist unterwegs und noch kurz danach nicht zu greifen: Sonst brauchte die Hand nur davor zu warten. */
export const unterwegsHinaus = (f: Mensch, nr: number, zeit: number): void => { f.unangreifbarBis = zeit + gangDauer(DURCHGAENGE[nr]!) + MENSCH.unangreifbar; };

export const durchgang: RegelteilFabrik = () => {
  function gehe(k: Kontext, f: Mensch, nr: number, rueck: boolean): void {
    f.tutAn = null;
    f.knack = null;
    k.melde({ art: 'durchgang', mensch: f.id, durchgang: nr, rueck, x: f.x, y: f.y, z: f.z });
    beginneGang(f, nr, rueck);
    if (DURCHGAENGE[nr]!.karton) unterwegsHinaus(f, nr, k.welt.zeit);
  }

  /** Liegt etwas darauf, ist ein Loch zu, und zwar jedes Mal wieder ganz; nimmt es jemand weg, ist es offen. */
  function deckel({ welt }: Kontext): void {
    for (const nr of LOECHER.keys()) {
      const s = welt.durchgaenge[nr]!, zu = deckelAuf(nr, welt.dinge) !== null;
      if (zu && s.zustand === 'offen') Object.assign(s, { zustand: 'verriegelt', riegel: DURCHGANG.deckel, auf: 0, fortschritt: 0, drin: true });
      else if (!zu && s.zustand === 'verriegelt') Object.assign(s, { zustand: 'offen', fortschritt: 1 });
    }
  }
  function stemmeWeg(k: Kontext, nr: number, wer: readonly Mensch[]): void {
    const { a } = DURCHGAENGE[nr]!, d = deckelAuf(nr, k.welt.dinge);
    if (d) fliege(k, d.nr);
    for (const f of wer) { f.tutAn = null; f.knack = null; f.zustand = 'steht'; }
    k.melde({ art: 'aufgestemmt', mensch: wer[0]?.id ?? 0, durchgang: nr, ...a });
  }

  return {
    name: 'durchgang',
    start(k: Kontext): void {
      const ausgaenge = GELOSTE.map((d) => d.nr);
      const wilde = WILDWEGE.map((d) => d.nr), offen = Math.min(DURCHGANG.offenHaus, k.zufall() < DURCHGANG.zweiWilde ? 2 : 1);
      const zu = [...auslosen(wilde, offen, k.zufall), ...auslosen(ausgaenge.filter((nr) => !wilde.includes(nr)), DURCHGANG.offenHaus - offen, k.zufall)];
      for (const nr of zu) k.welt.durchgaenge[nr]!.zustand = 'zu';
      ausgaenge.map((nr) => k.welt.durchgaenge[nr]!).filter((s) => s.zustand !== 'zu').forEach((s, i) => { s.farbe = i as Ausgangfarbe; });
      k.welt.durchgaenge[GRABUNG.nr]!.farbe = DURCHGANG.offenHaus as Ausgangfarbe;
      k.welt.durchgaenge[FLIEGERWEG.nr]!.farbe = (DURCHGANG.offenHaus + 1) as Ausgangfarbe;
      k.welt.durchgaenge[WURMLOCH.nr]!.farbe = (DURCHGANG.offenHaus + 2) as Ausgangfarbe;
    },
    schritt(k: Kontext, _dt: number): void {
      const { menschen, durchgaenge } = k.welt;
      deckel(k);
      sperre(k.welt);
      for (const s of durchgaenge) {
        const daran = menschen.filter((f) => f.tutAn?.art === 'ausgang' && f.tutAn.nr === s.nr);
        // Losgelaufen oder gepackt: Den Zustand hat dann schon jemand anders gesetzt.
        const knackt = s.zustand === 'verriegelt' ? daran.filter((f) => f.zustand === 'knackt') : [];
        for (const f of daran) if (!knackt.includes(f)) f.tutAn = null;
        s.knackt = knackt.map((f) => f.id);
        // Er drehte schon das vorletzte Schloss auf, aber die Kurbel fehlt noch.
        if (wartetAufWerkzeug(s) || s.gesperrt) { for (const f of knackt) f.tutAn = null; s.knackt = []; }
        if (s.zustand !== 'verriegelt' || s.auf < s.riegel || s.gesperrt) continue;
        // Die Schlösser sind auf, aber ohne Werkzeug rührt sich nichts: Hier ist erst einmal nichts mehr zu tun.
        if (!s.drin) { for (const f of knackt) f.tutAn = null; s.knackt = []; continue; }
        s.zustand = 'offen';
        s.fortschritt = 1;
        s.knackt = [];
        const d = DURCHGAENGE[s.nr]!;
        if (d.art === 'brett') { stemmeWeg(k, s.nr, knackt); continue; }
        if (d.hinaus) k.melde({ art: 'ausgangOffen', durchgang: s.nr, ...d.a });
        // Durch den Käfig geht niemand hindurch: Er steht jetzt vor der Hakenkanone (flieger.ts).
        if (d === FLIEGERWEG) { for (const f of knackt) { f.tutAn = f.knack = null; f.zustand = 'steht'; } continue; }
        for (const f of knackt) gehe(k, f, s.nr, !d.hinaus && vorDurchgang(f)?.rueck === true);
      }
      // Fertig, abgelöst oder unterbrochen. Wer an Kästchen, Pflanze oder Terrarium sitzt, um den kümmern die sich selbst.
      for (const f of menschen) if (f.zustand === 'knackt' && !f.tutAn) f.zustand = 'steht';
      for (const f of menschen) {
        const nr = f.ort === 'haus' && !f.gang && !wirdGefuehrt(f) && imKarton(f) ? laeuftHinein(f, durchgaenge) : null;
        if (nr !== null) gehe(k, f, nr, false);
      }
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const f = menschAnSitz(k.welt, sitz);
      if (aktion.art !== 'tun' || !f) return false;
      const vor = vorDurchgang(f), stand = vor && k.welt.durchgaenge[vor.nr]!;
      if (!vor || !stand) return false;
      if (gehtHindurch(vor, stand.zustand)) { gehe(k, f, vor.nr, vor.rueck); return true; }
      const setztAn = kannAnsetzen(stand, k.welt);
      if (!setztAn && !kannKnacken(stand, k.welt)) return false;
      if (setztAn) {
        stand.drin = true;
        k.melde({ art: 'angesetzt', mensch: f.id, durchgang: vor.nr, ...DURCHGAENGE[vor.nr]!.a });
        // Fehlen noch Schlösser, hat er die Hände wieder frei. Sonst springt es gleich auf, und er ist als Erster hindurch.
        if (stand.auf < stand.riegel) return true;
      }
      f.tutAn = { art: 'ausgang', nr: vor.nr };
      f.zustand = 'knackt';
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
