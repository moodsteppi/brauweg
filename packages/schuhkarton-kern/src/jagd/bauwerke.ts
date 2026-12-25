/**
 * Was fertige Bauwerke können, und wie sie wieder verschwinden.
 *
 * 1. beitragVon(): was ein Bauwerk der Arena an Flächen und Kletterstellen gibt. Eine reine Funktion, denn die Vorhersage
 *   im Gerät ruft sie mit der Sicht auf. Alles, woran man stößt, klettert, hochgeschleudert wird oder worunter man sicher
 *   ist, entsteht allein hier; Bewegung, Griff und Sicht fragen nur noch die Flächen.
 *
 * 2. Der Regelteil: Korb heben (hub), Feder nach `bauwerkBenutzt` pausieren (pauseBis), Lampe auslösen
 *   (alien.geblendetBis). Läuft VOR der Bewegung, damit der Korb die Figuren im selben Takt mitnimmt. `bauwerkBenutzt` für
 *   die Feder meldet schon runde.ts.
 *
 * 3. reisseAb(): So verschwindet ein Bauwerk, wenn das Alien es zerstört. Hand und Klopfen rufen es auf; wann es so weit ist
 *   und wie sehr es bis dahin wackelt, entscheiden sie. Was verbraucht ist (Lampe, Korb am Ziel), geht ohne Rest und Meldung.
 *
 * Aktionen: keine. Schreibt: bauwerke (hub, pauseBis, entfernen), alien.geblendetBis. Meldet: bauwerkBenutzt (Korb,
 *   Lampe), geblendet, bauwerkAbgerissen, teilAbgelegt. Zahlen: WIRKUNG, BAUEN.zurueck; Maße: BAUMASS.
 */
import { BAUMASS, PAPPE, grundriss, liegtUeber, richtungVon } from './arena.js';
import type { Aktion, BauOrt, Baustelle, Bauwerk, BauwerkLage, Beitrag, Flaeche, Kontext, Mensch, RegelteilFabrik, TeilArt, Teilsicht, Teilzahl, Welt } from './typen.js';
import { legeTeil, loesen } from './welt.js';
import { BAUEN, BAUWERK, MENSCH, WIRKUNG } from './werte.js';

const NICHTS: Beitrag = { flaechen: [], kletterstellen: [] };
/** So weit darf eine Figur neben der Höhe des Korbs stehen und gilt noch als darin; genauso misst die Bewegung das Mitfahren. */
const STEHT_AUF = 0.02;

/** Kennung der Kletterstelle oder Fläche eines Bauwerks. In jedem Takt dieselbe, sonst verlöre die Figur die Sprossen. */
export const kennungVon = (id: number): string => `bauwerk-${id}`;

/** Was dieses Bauwerk der Arena hinzufügt. `zeit` in Sekunden seit Rundenbeginn. */
export function beitragVon(bauwerk: BauwerkLage, zeit: number): Beitrag {
  const { id, art, ort } = bauwerk, mass = BAUMASS[art], kennung = kennungVon(id), oben = ort.y + ort.hoehe;
  const flaeche = (y: number, dicke: number, rest: Partial<Flaeche> = {}): Flaeche => ({ id: kennung, ...grundriss(art, ort), y, dicke, deckt: false, bauwerk: id, ...rest });
  switch (art) {
    case 'leiter':
    case 'hakenseil':
      return {
        flaechen: [],
        kletterstellen: [{ id: kennung, art: art === 'leiter' ? 'leiter' : 'seil', x: ort.x, z: ort.z, viertel: ort.viertel, breite: mass.quer, y0: ort.y, y1: oben, platz: WIRKUNG[art].platz, bauwerk: id }],
      };
    case 'rampe': {
      const vor = richtungVon(ort.viertel), steigt = vor.x + vor.z > 0, lippe = MENSCH.radius;
      return {
        kletterstellen: [],
        flaechen: [
          flaeche(steigt ? ort.y : oben, 0, { schraege: { achse: vor.x ? 'x' : 'z', y1: steigt ? oben : ort.y } }),
          // Vor dem schmalen Sims endet die Rampe eine Handbreit früher; ohne die Lippe fiele durch den Spalt, wer langsam geht.
          flaeche(oben, PAPPE, { id: `${kennung}-lippe`, x: ort.x + (vor.x * lippe) / 2, z: ort.z + (vor.z * lippe) / 2, b: vor.x ? lippe : mass.quer, t: vor.x ? mass.quer : lippe }),
        ],
      };
    }
    case 'sprungfeder':
      return { kletterstellen: [], flaechen: [flaeche(ort.y + mass.h, mass.h, zeit >= bauwerk.pauseBis ? { feder: WIRKUNG.sprungfeder.hoehe } : {})] };
    case 'ballonkorb':
      // Am Boden ohne Dicke: Auf E1 ragte er sonst nach unten aus der Pappe.
      return { kletterstellen: [], flaechen: [flaeche(ort.y + bauwerk.hub, Math.min(PAPPE, bauwerk.hub))] };
    case 'pappdach':
      return { kletterstellen: [], flaechen: [flaeche(ort.y + mass.h, PAPPE, { deckt: true })] };
    case 'blinklampe':
      // Kein Körper: Mit ihren 0,9 m wäre sie eine Stufe, von der aus man jede nächste Ebene greifen kann, auch den Rand.
      return NICHTS;
  }
}

// ---------------------------------------------------------------- Zurück in die Arena

/** Alle Teile einzeln, in fester Reihenfolge. */
export const teilliste = (teile: Teilzahl): TeilArt[] => (Object.entries(teile) as [TeilArt, number][]).flatMap(([art, n]) => Array.from({ length: n }, () => art));

/** Was einer Baustelle noch fehlt, einzeln aufgezählt. */
export function fehlendeTeile(b: Pick<Baustelle, 'art' | 'drin'>): TeilArt[] {
  const drin = teilliste(b.drin);
  return teilliste(BAUWERK[b.art].teile).filter((teil) => {
    const i = drin.indexOf(teil);
    if (i >= 0) drin.splice(i, 1);
    return i < 0;
  });
}

/** Lässt Teile dort fallen, wo ein Bauwerk oder eine Baustelle steht; ab da führt sie das Lager. */
export function wirfHin(k: Kontext, arten: readonly TeilArt[], art: Bauwerk['art'], ort: BauOrt, hub = 0): void {
  const { x, z } = grundriss(art, ort), y = ort.y + hub;
  for (const teil of arten) {
    legeTeil(k.welt, teil, { x, y, z });
    k.melde({ art: 'teilAbgelegt', teil, x, y, z });
  }
}

/** Nimmt ein Bauwerk weg, ohne etwas zurückzugeben. Wer daran klettert, fällt sofort; wer darauf steht, im nächsten Schritt der Bewegung. */
function entferne(welt: Welt, b: Bauwerk): void {
  welt.bauwerke = welt.bauwerke.filter((a) => a !== b);
  for (const f of welt.menschen) if (f.klettertAn === kennungVon(b.id)) loesen(f);
}

/** Die Hälfte der Teile, aufgerundet. Gleichmäßig aus der Liste gegriffen: So bleibt von jeder Art etwas, und das wertvollste ist immer dabei. */
export function bleibtUebrig(art: Bauwerk['art']): TeilArt[] {
  const alle = teilliste(BAUWERK[art].teile);
  return Array.from({ length: Math.ceil(alle.length * BAUEN.zurueck) }, (_, i) => alle[Math.floor(i / BAUEN.zurueck)]!);
}

/** Das Alien hat es abgerissen, mit der Hand oder (ein Dach) mit einem Schlag. Die einzige Stelle, an der das geschieht. */
export function reisseAb(k: Kontext, b: Bauwerk): void {
  const r = grundriss(b.art, b.ort), y = b.ort.y + b.hub, zurueck = bleibtUebrig(b.art);
  entferne(k.welt, b);
  k.melde({ art: 'bauwerkAbgerissen', id: b.id, bauwerk: b.art, x: r.x, y, z: r.z });
  zurueck.forEach((art, i) => {
    // Nebeneinander statt aufeinander, sonst sähe man nur eins.
    const quer = (i + 1) / (zurueck.length + 1) - 0.5, laengs = r.b >= r.t;
    const ort = { x: r.x + (laengs ? quer * r.b : 0), y, z: r.z + (laengs ? 0 : quer * r.t) };
    legeTeil(k.welt, art, ort);
    k.melde({ art: 'teilAbgelegt', teil: art, ...ort });
  });
}

// ---------------------------------------------------------------- Der Regelteil

/** Wer steht im Korb? Gefragt vor dem Heben, die Füße sind also noch auf seiner alten Höhe. */
const imKorb = (welt: Welt, korb: Bauwerk): Mensch[] => {
  const boden = beitragVon(korb, welt.zeit).flaechen[0]!;
  return welt.menschen.filter((f) => f.ort === 'arena' && f.imGlas === null && f.amBoden && Math.abs(f.y - boden.y) <= STEHT_AUF && liegtUeber(boden, f.x, f.z));
};

export const bauwerke: RegelteilFabrik = () => {
  let gehoert = 0;

  /** Der Korb wartet auf den Ersten, steigt dann auch leer weiter und fliegt oben davon, sobald alle ausgestiegen sind. */
  const hebe = (k: Kontext, korb: Bauwerk, dt: number): void => {
    const { tempo, platz } = WIRKUNG.ballonkorb, drin = imKorb(k.welt, korb);
    if (korb.hub >= korb.ort.hoehe) { if (drin.length === 0) entferne(k.welt, korb); return; }
    // Zu schwer: Er hängt still, bis jemand aussteigt.
    if (drin.length > platz || (korb.hub === 0 && drin.length === 0)) return;
    if (korb.hub === 0) for (const f of drin) k.melde({ art: 'bauwerkBenutzt', id: korb.id, mensch: f.id, x: korb.ort.x, y: korb.ort.y, z: korb.ort.z });
    korb.hub = Math.min(korb.ort.hoehe, korb.hub + tempo * dt);
  };

  const blitze = (k: Kontext, lampe: Bauwerk): void => {
    const { alien, zeit, menschen } = k.welt, { hand } = alien, { naehe, dauer } = WIRKUNG.blinklampe;
    // Wer schon geblendet ist, verbraucht keine zweite Lampe. In der Höhe gemessen, sonst ginge sie durch eine Ebene hindurch los.
    if (zeit < alien.geblendetBis || Math.hypot(hand.x - lampe.ort.x, hand.y - lampe.ort.y - BAUMASS.blinklampe.h, hand.z - lampe.ort.z) >= naehe) return;
    alien.geblendetBis = zeit + dauer;
    // Ausgelöst hat sie niemand, das Ereignis verlangt aber einen Menschen. Immer derselbe, damit es dem Alien nichts verrät.
    k.melde({ art: 'bauwerkBenutzt', id: lampe.id, mensch: menschen[0]!.id, x: lampe.ort.x, y: lampe.ort.y, z: lampe.ort.z });
    k.melde({ art: 'geblendet', x: hand.x, y: hand.y, z: hand.z });
    entferne(k.welt, lampe);
  };

  return {
    name: 'bauwerke',
    start(k: Kontext): void { gehoert = k.letztesEreignis; },
    schritt(k: Kontext, dt: number): void {
      for (const e of k.ereignisseSeit(gehoert)) {
        const feder = e.art === 'bauwerkBenutzt' ? k.welt.bauwerke.find((b) => b.id === e.id) : undefined;
        if (feder?.art === 'sprungfeder') feder.pauseBis = e.um + WIRKUNG.sprungfeder.pause;
      }
      for (const b of [...k.welt.bauwerke]) {
        if (b.art === 'ballonkorb') hebe(k, b, dt);
        else if (b.art === 'blinklampe') blitze(k, b);
      }
      gehoert = k.letztesEreignis;
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
