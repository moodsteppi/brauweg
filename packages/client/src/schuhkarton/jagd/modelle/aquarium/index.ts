/**
 * Das große Aquarium im Terrarienraum, vom Boden bis zur Decke: Man geht hinein und schwimmt darin herum. Wo Wände, Öffnungen, Höhle und Filter sind, steht im Kern (aquarium.ts); hier wird
 * es gebaut und bewegt.
 *
 * Ein eigenes Modell neben dem Haus wie der Wildgarten, gezeichnet nur, wenn man in den Terrarienraum hineinsieht.
 *   stoff.ts   wie Dinge unter Wasser aussehen        luft.ts   Glas, Wasserhäute, Spiegel, Strahlen, Blasen
 *   riff.ts, becken.ts, korallen.ts, schmuck.ts, filter.ts     Gebasteltes        wald.ts   was sich wiegt, und die Röhrenaale
 *   deckel.ts  was oben liegt und steht: Gitter, Luke, Lampen        silber.ts   der Werkstoff dafür
 *   aussen.ts  das Licht, das nach draußen fällt
 *   fische.ts  die vier zum Reiten        schwarm.ts   die kleinen        quallen.ts, kleintiere.ts
 */
import { Box3, Group, Vector3, type Bone } from 'three';

import { BECKEN, STEGBRETT, WASSERHAUT } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { fischort, neueFische, type Fischlage } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import { OBEN } from '@brauweg/schuhkarton-kern/jagd/tauchen';
import type { DurchgangSicht, FischStand, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Bastler, lage, wuerfel, type Fertig, type Guete, type Stoffsatz } from '../../../modelle/stil-haus';
import { SCHNITT } from '../formen';
import { Blickwechsel, Sichtgruppe } from '../raumblick';
import { spare } from '../terrarien/bauteile';
import { baueFerne, baueRahmen } from './becken';
import { baueDeckel } from './deckel';
import { baueAussenlicht, LICHTWEIT } from './aussen';
import { Reitfische } from './fische';
import { Filter, type Filterlaut, type Filterstand } from './filter';
import { Kleintiere } from './kleintiere';
import { baueKorallen } from './korallen';
import { baueAquariumluft } from './luft';
import { baueGrund } from './riff';
import { baueSchmuck, TRUHE, truhendeckel } from './schmuck';
import { imWasser, kieshoehe, WASSER } from './mass';
import { baueQuallen } from './quallen';
import { baueSchwarm } from './schwarm';
import { wassersatz, wasseruniformen } from './stoff';
import { baueWald, GAESTE } from './wald';

/** Was sich je Bild am Becken ändert. Alles in den Maßen des Bilds. */
export interface Beckenstand {
  /** Spielzeit in Sekunden: Danach richten sich Fische und Quallen, auf allen Geräten gleich. */
  zeit: number;
  fische: readonly FischStand[];
  /** Wo der Fisch gerade ist, den jemand reitet; `null`: unbekannt, dann zieht er seine Runde. */
  geritten: (f: FischStand) => Fischlage | null;
  /** Alle, die man sieht, mit den Füßen. */
  /** Die Nummer des Fischs, auf dem man selbst reitet. */
  meiner?: number | null;
  leute: readonly Punkt3[];
  /** Die Hand des Alien, wenn sie im Becken sein kann. */
  hand: Punkt3 | null;
}
export interface Aquariummodell {
  gruppe: Group;
  stelle(b: Beckenstand): void;
  /** Wie steil dieser große Fisch gerade liegt (Bogenmaß, positiv hinauf). */
  steil(nr: number): number;
  /** Ereignis `stromschlag`: Diese Qualle hat zugeschlagen. */
  stromschlag(nr: number): void;
  /** Ereignis `wasserhaut`: Hier ist jemand hindurch. */
  hindurch(ort: Punkt3): void;
  /** Ereignis `druckwelle`: Die Faust traf die Scheibe. Alles stiebt davon weg. */
  druckwelle(ort: Punkt3): void;
  neu(): void;
  /** Wie es um die Klappe im Filter steht. */
  filter(d: DurchgangSicht, frei: boolean): void;
  /** Was am Filter eben zu hören war. */
  hole(): Filterlaut[];
  /** `tief`: wie weit die Wände für das Alien unten sind. */
  aktualisieren(dt: number, tief: number): void;
  entsorgen(): void;
}

/** Alles, was dazugehört, auch das Brett davor: Wer im Raum in die andere Richtung schaut, zeichnet davon nichts. */
const KASTEN = new Box3(new Vector3(BECKEN.x0 - 0.2, -0.2, STEGBRETT.z0), new Vector3(BECKEN.x1, MAUER.hoehe, BECKEN.z1)), LICHTKASTEN = KASTEN.clone().expandByPoint(new Vector3(BECKEN.x0 - LICHTWEIT, 0, BECKEN.z0 - LICHTWEIT));

export function baueAquarium(guete: Guete, haus: Stoffsatz, sanft: boolean): Aquariummodell {
  const fein = guete === 'hoch', gruppe = new Group(), k = new Bastler(), z = wuerfel(4711), u = wasseruniformen(), satz = wassersatz(guete, u);
  gruppe.name = 'aquarium';
  spare(!fein);
  const je = (was: string): Bone => k.gelenk(`aquarium-${was}`), fest = je('fest'), wand = je('wand'), ferne = je('ferne'), deckel = je('deckel');
  baueRahmen(k, fest, wand, fein);
  baueFerne(k, fest, ferne, fein);
  k.an(deckel, () => baueDeckel(k, wuerfel(88), fein));
  k.an(fest, () => { baueGrund(k, z, fein); baueKorallen(k, z, fein); baueSchmuck(k, z, fein); });
  const filter = new Filter(k, fest, je('rad'), je('klappe'), fein), truhe = je('truhe');
  const fische = new Reitfische(k, fein), klein = new Kleintiere(k, fein), quallen = baueQuallen(u, fein);
  k.an(truhe, () => k.stueck(() => truhendeckel(k, fein)));
  const luft = baueAquariumluft(u, fein), wald = baueWald(u, satz.uniformen, z, fein), schwarm = baueSchwarm(u, satz.uniformen, z, fein), draussen = baueAussenlicht(u), wechsel = new Blickwechsel();
  let da = true, hell = true, tiefer = 0;
  // Zweierlei: das Becken selbst, und davor sein Licht auf dem Boden, das weiter reicht. Wer nur das Licht sieht, zahlt nicht für das Becken.
  const teil = new Sichtgruppe((kamera) => {
    if (!wechsel.neu(kamera)) return da;
    const raum = wechsel.raum('terrarien');
    da = raum && wechsel.blick.intersectsBox(KASTEN); hell = raum && wechsel.blick.intersectsBox(LICHTKASTEN);
    if (da) netz.siehe(wechsel);
    return da;
  }), schein = new Sichtgruppe(() => hell);
  teil.name = 'becken'; schein.name = 'beckenlicht'; schein.inhalt.add(draussen.netz);
  gruppe.add(teil, schein);
  const netz: Fertig = k.fertig(teil.inhalt, guete, fein ? 0.6 : 0.9, satz, [fest, wand, ferne, deckel]);
  teil.inhalt.add(wald.netz, schwarm.netz, quallen.netz, luft.netz);
  let stand: Beckenstand = { zeit: 0, fische: neueFische(), geritten: () => null, leute: [], hand: null }, letzteZeit = 0, schreck: (Punkt3 & { bis: number }) | null = null;
  const warHand = new Vector3(NaN);
  /** Wann zuletzt jemand durch den Spiegel fiel (Uhr vom Wasser). */
  let gefallen = -9;
  const platsche = (ort: Punkt3): void => {
    if (Math.abs(u.uUhr.value - gefallen) > 0.8) { luft.platsch(ort); for (const d of [0.5, 1.1]) luft.schub({ x: ort.x, y: WASSER.y1 - d, z: ort.z }); }
    gefallen = u.uUhr.value;
  };
  const verstecke = (): void => netz.verstecke([...(tiefer >= 1 ? [wand, ferne, deckel] : []), ...filter.weg], [wand, ferne, deckel]);
  const stelle = (): void => {
    const auf = 1 - tiefer * tiefer * (3 - 2 * tiefer);
    for (const b of [wand, ferne, deckel]) b.matrix.makeScale(1, Math.max(0.001, auf), 1).setPosition(0, SCHNITT * (1 - auf), 0);
    verstecke();
    u.uTief.value = 1 - auf;
  };
  /** Die Truhe geht alle paar Sekunden einen Spalt auf, lässt einen Schwall Blasen heraus und klappt wieder zu. */
  let warAuf = false;
  const oeffne = (t: number): void => {
    const p = (t % 9) / 9, auf = p < 0.08 ? p / 0.08 : p < 0.2 ? 1 : p < 0.25 ? 1 - (p - 0.2) / 0.05 : 0, w = -0.95 * auf * auf * (3 - 2 * auf) - 0.06;
    truhe.matrix.copy(lage(TRUHE.x, kieshoehe(TRUHE.x, TRUHE.z) + 0.445, TRUHE.z, TRUHE.dreh)).multiply(lage(0, 0, -0.31, 0, w)); truhe.matrixWorldNeedsUpdate = true;
    if (auf > 0.5 && !warAuf) luft.schub({ x: TRUHE.x, y: kieshoehe(TRUHE.x, TRUHE.z) + 0.6, z: TRUHE.z + 0.1 });
    warAuf = auf > 0.5;
  };
  /** Alles Lebendige, nur solange jemand hineinsieht. */
  const lebe = (dt: number): void => {
    const { zeit, leute, hand } = stand, nass = leute.filter(imWasser), grosse: Punkt3[] = nass.map((p) => ({ ...p, y: p.y + 0.6 }));
    u.uRittAn.value = 0;
    for (const f of stand.fische) { const l = (f.reiter !== null ? stand.geritten(f) : null) ?? fischort(f, zeit); fische.stelle(f.nr, l, dt); grosse.push(l); if (f.nr === stand.meiner) { u.uRittAn.value = 1; u.uRitt.value.set(l.x, l.y, l.z, l.winkel); } }
    // Auch die Hand schiebt Wasser vor sich her, und wo sie fährt, perlt es.
    if (hand && imWasser(hand)) { grosse.push(hand, { ...hand, y: hand.y + 0.8 }); if (!(warHand.distanceTo(hand as Vector3) < 0.9)) { luft.schub(hand); warHand.set(hand.x, hand.y, hand.z); } }
    if (schreck && schreck.bis > u.uUhr.value) grosse.push(schreck);
    wald.gaeste([...nass, ...grosse.slice(nass.length)].slice(0, GAESTE)); schwarm.schritt(Math.min(dt, 0.1), zeit, grosse); quallen.stelle(zeit); klein.stelle(u.uUhr.value);
    // Es spritzt, sobald die Füße den Spiegel treffen. Das Ereignis käme erst, wenn er ganz unter Wasser ist, und dann ist die Kamera schon unten. Schwimmend kommt niemand so hoch.
    for (const p of nass) if (p.y < WASSER.y1 + 0.05 && p.y > OBEN + 0.05) platsche(p);
    // Wer vor einer Wasserhaut steht, drückt sie ein.
    for (const [nr, h] of [WASSERHAUT.unten, WASSERHAUT.oben].entries()) {
      const mitte = BECKEN.z0 + BECKEN.glas / 2, naechster = leute.filter((p) => p.x > h.x0 - 0.2 && p.x < h.x1 + 0.2 && Math.abs(p.y - h.y0) < 1.2 && Math.abs(p.z - mitte) < 0.75).sort((a, b) => Math.abs(a.z - mitte) - Math.abs(b.z - mitte))[0];
      if (naechster) { const d = naechster.z - mitte; luft.beule(nr as 0 | 1, naechster.x, naechster.y + 0.6, -Math.sign(d) * 0.34 * (1 - Math.abs(d) / 0.75)); } else luft.beule(nr as 0 | 1, 0, 0, 0);
    }
  };
  stelle(); lebe(0); filter.aktualisieren(0); oeffne(0);
  return {
    gruppe,
    stelle(b) { stand = b; },
    steil: (nr) => fische.steil(nr),
    stromschlag(nr) { quallen.blitze(nr); },
    hindurch(ort) {
      // Oben gibt es keine Haut: Dort springt man durch die Luke ins Wasser. Meist hat es da schon gespritzt.
      if (ort.y > 5) { platsche(ort); return; }
      luft.ring(ort.x, ort.y + 0.6, 1); luft.schub({ x: ort.x, y: ort.y + 0.6, z: BECKEN.z0 + 0.5 });
    },
    druckwelle(ort) { schreck = { ...ort, bis: u.uUhr.value + 0.6 }; luft.schub(ort); },
    neu() { luft.neu(); filter.neu(); fische.neu(); schreck = null; gefallen = -9; },
    filter(d, frei) { filter.setze(d, frei); },
    hole: () => filter.hole(),
    aktualisieren(dt, tief) {
      u.uUhr.value = (u.uUhr.value + dt * (sanft ? 0.4 : 1)) % 3600;
      satz.uniformen.uTag.value = haus.uniformen.uTag.value; satz.uniformen.uZeit.value = haus.uniformen.uZeit.value;
      // Steht die Spielzeit (Probeseite, Ende der Runde), schwimmen sie trotzdem weiter.
      if (stand.zeit === letzteZeit) stand = { ...stand, zeit: stand.zeit + dt }; letzteZeit = stand.zeit;
      if (hell) draussen.fische(stand.fische.map((f) => fischort(f, stand.zeit)));
      if (da) { lebe(dt); filter.aktualisieren(dt); verstecke(); oeffne(u.uUhr.value); }
      if (tief !== tiefer) { tiefer = tief; stelle(); }
    },
    entsorgen() { netz.entsorgen(); luft.entsorgen(); wald.entsorgen(); schwarm.entsorgen(); quallen.entsorgen(); draussen.entsorgen(); satz.entsorgen(); },
  };
}
