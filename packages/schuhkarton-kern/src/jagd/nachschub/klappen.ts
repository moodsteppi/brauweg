/**
 * Vier Klappen in den Wänden, aus denen Päckchen fallen.
 *
 * Zur Zeit nachschub.klappeUm klappert eine, nach der Ankündigung liegt ein Päckchen darin, wer davor steht und Tun hält, macht
 * es auf. Nie zweimal hintereinander dieselbe Klappe, sonst wartete man einfach davor. Sind alle voll, kommt das neue Päckchen
 * an die Stelle des ältesten: Sonst versiegte der Nachschub, sobald viermal niemand hinlief.
 *
 * Aktionen: { art: 'tun', an: true } vor einer vollen Klappe: tutAn = { art: 'klappe', nr }. schritt() zählt weiter, solange
 *   tutAn darauf zeigt und jemand davor steht; wer weggeht oder loslässt, fängt von vorn an.
 * Schreibt: nachschub.klappen, nachschub.klappeUm, Mensch.tutAn. Den Inhalt legt es vor die Klappe.
 * Meldet: nachschubAngekuendigt (weg 'klappe'); nachschubDa über nachschubKam(), sobald das Päckchen darin liegt. Orte: KLAPPEN
 *   in arena.ts. Zahlen: KLAPPE.
 * Geheim: Klappe.teile. sicht.ts gibt es niemandem, auch nicht über den Umweg eines Zusatzes.
 */
import { KLAPPEN, richtungVon } from '../arena.js';
import { wirdGefuehrt } from '../bewegung.js';
import type { Aktion, Klappe, Kontext, Mensch, Punkt3, RegelteilFabrik, Teilsicht } from '../typen.js';
import { menschAnSitz, nachschubKam } from '../welt.js';
import { KLAPPE, MENSCH, TEIL } from '../werte.js';
import { imTempo, wirfAb, ziehe } from './lager.js';

/** Spiel für die Rundung beim Vergleichen von Zeiten. */
const EPS = 1e-6;

const ortVon = (nr: number): Punkt3 => { const { x, y, z } = KLAPPEN[nr]!; return { x, y, z }; };
const weit = (f: Mensch, nr: number): number => Math.hypot(f.x - KLAPPEN[nr]!.x, f.z - KLAPPEN[nr]!.z);
const stehtDavor = (f: Mensch, nr: number): boolean => f.ort === 'arena' && !wirdGefuehrt(f) && f.benommen <= 0 && f.klettertAn === null
  && weit(f, nr) <= KLAPPE.reichweite && Math.abs(f.y - KLAPPEN[nr]!.y) <= TEIL.reichweiteHoehe;
const arbeitetAn = (f: Mensch, nr: number): boolean => f.tutAn?.art === 'klappe' && f.tutAn.nr === nr;

/** Nebeneinander vor die Klappe, so weit weg von der Wand, dass man noch davor steht und beides in Reichweite hat. */
function schuetteAus(k: Kontext, klappe: Klappe): void {
  const ort = ortVon(klappe.nr), vor = richtungVon(KLAPPEN[klappe.nr]!.viertel), weg = KLAPPE.reichweite - MENSCH.radius;
  klappe.teile.forEach((art, i) => {
    const quer = (i - (klappe.teile.length - 1) / 2) * TEIL.reichweite;
    wirfAb(k.welt, art, { x: ort.x + vor.x * weg + vor.z * quer, y: ort.y + TEIL.reichweiteHoehe, z: ort.z + vor.z * weg + vor.x * quer });
  });
}

export const klappen: RegelteilFabrik = () => {
  /** Die zuletzt angekündigte. */
  let letzte: number | null = null;

  function stelle(k: Kontext, klappe: Klappe, zustand: Klappe['zustand'], teile: Klappe['teile'] = []): void {
    Object.assign(klappe, { zustand, teile, seit: k.welt.zeit, fortschritt: 0 });
    for (const f of k.welt.menschen) if (arbeitetAn(f, klappe.nr)) f.tutAn = null;
  }

  function oeffnen(k: Kontext, klappe: Klappe, dt: number): void {
    for (const f of k.welt.menschen) if (arbeitetAn(f, klappe.nr) && !stehtDavor(f, klappe.nr)) f.tutAn = null;
    if (!k.welt.menschen.some((f) => arbeitetAn(f, klappe.nr))) { klappe.fortschritt = 0; return; }
    klappe.fortschritt = Math.min(1, klappe.fortschritt + dt / KLAPPE.oeffnen);
    if (klappe.fortschritt < 1 - EPS) return;
    const inhalt = { ...klappe };
    // Erst leeren, dann werfen: Solange das Päckchen voll ist, zählt sein Inhalt doppelt gegen die Höchstzahl.
    stelle(k, klappe, 'zu');
    schuetteAus(k, inhalt);
  }

  function fuelle(k: Kontext, klappe: Klappe): void {
    const teile = ziehe(k, 'klappe', KLAPPE.teile);
    // Arena voll: Sie klappert weiter, bis wieder Platz ist, statt leer aufzugehen.
    if (teile.length === 0) return;
    stelle(k, klappe, 'voll', teile);
    nachschubKam(k, 'klappe', teile, ortVon(klappe.nr));
  }

  function kuendigeAn(k: Kontext): void {
    const { nachschub, zeit, menschen } = k.welt, andere = nachschub.klappen.filter((x) => x.nr !== letzte);
    const zu = andere.filter((x) => x.zustand === 'zu');
    // Niemandem das Päckchen unter den Händen wegnehmen.
    const vergessen = andere.filter((x) => x.zustand === 'voll' && !menschen.some((f) => arbeitetAn(f, x.nr))).sort((a, b) => a.seit - b.seit);
    const klappe = zu.length ? zu[Math.floor(k.zufall() * zu.length)]! : vergessen[0];
    if (!klappe) return;
    stelle(k, klappe, 'angekuendigt');
    letzte = klappe.nr;
    nachschub.klappeUm = zeit + imTempo(k.welt, KLAPPE.alle);
    k.melde({ art: 'nachschubAngekuendigt', weg: 'klappe', ...ortVon(klappe.nr) });
  }

  return {
    name: 'klappen',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, { nachschub } = welt;
      for (const klappe of nachschub.klappen) {
        if (klappe.zustand === 'voll') oeffnen(k, klappe, dt);
        else if (klappe.zustand === 'angekuendigt' && welt.zeit >= klappe.seit + KLAPPE.ankuendigung - EPS) fuelle(k, klappe);
      }
      // Beginnt der Endspurt mitten im Warten, gilt gleich die kürzere Zeit.
      nachschub.klappeUm = Math.min(nachschub.klappeUm, welt.zeit + imTempo(welt, KLAPPE.alle));
      if (welt.zeit >= nachschub.klappeUm - EPS && !nachschub.klappen.some((x) => x.zustand === 'angekuendigt')) kuendigeAn(k);
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const f = menschAnSitz(k.welt, sitz);
      if (aktion.art !== 'tun' || !aktion.an || !f) return false;
      const klappe = k.welt.nachschub.klappen.find((x) => x.zustand === 'voll' && stehtDavor(f, x.nr));
      if (!klappe) return false;
      f.tutAn = { art: 'klappe', nr: klappe.nr };
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
