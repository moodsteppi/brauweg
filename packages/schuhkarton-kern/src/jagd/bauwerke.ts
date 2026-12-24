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
 * 3. wackeln(), zerstoeren() und dachFaengtAb(). Im Spiel nutzt davon nur dieser Regelteil etwas, nämlich zerstoeren() für
 *   Verbrauchtes. Hand und Klopfen reißen mit reisseAb() aus alien-hand.ts ab: Dort steht auch, welche Teile zurückkommen.
 *   Wer daran klettert, fällt dann im nächsten Schritt der Bewegung, weil es die Kletterstelle nicht mehr gibt.
 *
 * Aktionen: keine. Schreibt: bauwerke (hub, pauseBis, wackelt, entfernen), alien.geblendetBis. Meldet: bauwerkBenutzt (Korb,
 *   Lampe), geblendet, bauwerkWackelt, bauwerkAbgerissen, teilAbgelegt. Zahlen: WIRKUNG, BAUEN.zurueck; Maße: BAUMASS.
 */
import { BAUMASS, PAPPE, grundriss, klemme, liegtUeber, obersteFlaeche, richtungVon } from './arena.js';
import type { Aktion, BauOrt, Bauwerk, BauwerkLage, Beitrag, Flaeche, Kontext, Mensch, RegelteilFabrik, TeilArt, Teilsicht, Teilzahl, Welt } from './typen.js';
import { beweglicheFlaechen, legeTeil, loesen } from './welt.js';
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

/** Lässt Teile dort fallen, wo ein Bauwerk oder eine Baustelle steht; ab da führt sie das Lager. */
export function wirfHin(k: Kontext, arten: readonly TeilArt[], art: Bauwerk['art'], ort: BauOrt, hub = 0): void {
  const { x, z } = grundriss(art, ort), y = ort.y + hub;
  for (const teil of arten) {
    legeTeil(k.welt, teil, { x, y, z });
    k.melde({ art: 'teilAbgelegt', teil, x, y, z });
  }
}

const bauwerkVon = (welt: Welt, id: number): Bauwerk | undefined => welt.bauwerke.find((b) => b.id === id);

/** Nimmt ein Bauwerk weg. Wer daran klettert, fällt sofort; wer darauf steht, im nächsten Schritt der Bewegung. */
function entferne(welt: Welt, b: Bauwerk): void {
  welt.bauwerke = welt.bauwerke.filter((a) => a !== b);
  for (const f of welt.menschen) if (f.klettertAn === kennungVon(b.id)) loesen(f);
}

// ---------------------------------------------------------------- Für die Hand

/** Die Hand zerrt daran, `anteil` von 0 (losgelassen) bis 1. Zerstört nichts, das entscheidet, wer ruft. false = gibt es nicht. */
export function wackeln(k: Kontext, id: number, anteil: number): boolean {
  const b = bauwerkVon(k.welt, id);
  if (!b) return false;
  // Einmal je Zerren, nicht in jedem Takt.
  if (b.wackelt === 0 && anteil > 0) k.melde({ art: 'bauwerkWackelt', id, x: b.ort.x, y: b.ort.y + b.hub, z: b.ort.z });
  b.wackelt = klemme(anteil, 0, 1);
  return true;
}

/** `verbraucht`: Es hat seinen Dienst getan, gibt nichts zurück und gilt nicht als abgerissen. */
export type Zerstoerungsgrund = 'abgerissen' | 'abgefangen' | 'verbraucht';

/** Das Bauwerk ist weg. Die Hälfte seiner Teile, aufgerundet und ausgelost, fällt in die Arena. false = gibt es nicht. */
export function zerstoeren(k: Kontext, id: number, grund: Zerstoerungsgrund): boolean {
  const b = bauwerkVon(k.welt, id);
  if (!b) return false;
  entferne(k.welt, b);
  if (grund === 'verbraucht') return true;
  k.melde({ art: 'bauwerkAbgerissen', id, bauwerk: b.art, x: b.ort.x, y: b.ort.y + b.hub, z: b.ort.z });
  const uebrig = teilliste(BAUWERK[b.art].teile), zurueck: TeilArt[] = [];
  for (let n = Math.ceil(uebrig.length * BAUEN.zurueck); n > 0; n--) zurueck.push(...uebrig.splice(Math.floor(k.zufall() * uebrig.length), 1));
  wirfHin(k, zurueck, b.art, b.ort, b.hub);
  return true;
}

/** Griff oder Klopfen auf diese Stelle: Liegt zuoberst ein Pappdach, hält es ihn ab und ist danach kaputt. */
export function dachFaengtAb(k: Kontext, x: number, z: number): boolean {
  const nr = obersteFlaeche(x, z, beweglicheFlaechen(k.welt))?.bauwerk;
  return nr !== undefined && bauwerkVon(k.welt, nr)?.art === 'pappdach' && zerstoeren(k, nr, 'abgefangen');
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
    if (korb.hub >= korb.ort.hoehe) { if (drin.length === 0) zerstoeren(k, korb.id, 'verbraucht'); return; }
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
    zerstoeren(k, lampe.id, 'verbraucht');
  };

  return {
    name: 'bauwerke',
    start(k: Kontext): void { gehoert = k.letztesEreignis; },
    schritt(k: Kontext, dt: number): void {
      for (const e of k.ereignisseSeit(gehoert)) {
        const feder = e.art === 'bauwerkBenutzt' ? bauwerkVon(k.welt, e.id) : undefined;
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
