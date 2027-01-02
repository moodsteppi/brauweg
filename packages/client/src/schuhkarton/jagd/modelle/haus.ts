/**
 * Das Haus des Alien: vier Zimmer im Ring, im Wohnzimmer der Schuhkarton mit den Menschen, rechts neben der Küche die Garage und hinter ihr die Terrarien, ringsum der Garten und hinter dessen Zaun Straße, Wald und Berge (`umgebung.ts`).
 *
 * Kosten: Je Zimmer drei Zeichenaufrufe, für den Garten drei und drei für alles hinter dem Zaun, alle mit denselben Werkstoffen, dazu einer für alle Dellen im Boden.
 * Ein Zimmer, das niemand sehen kann, wird gar nicht erst gezeichnet, und von den übrigen nur, was im Blickfeld liegt.
 */
import { Box3, Group, Matrix4, Vector3, type Bone, type Camera, type Object3D, type WebGLRenderer } from 'three';

import { DURCHGAENGE, MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { ortImPlan, richtungImPlan } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import type { DurchgangSicht, EimerStand, Fliegerstand, KastenSicht, Krater, MenschId, MenschSicht, Pannenart, PflanzeSicht, PostSicht, Punkt, Punkt3, Wannenstand } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { Bastler, klemme, Stoffsatz, wuerfel, type Fertig } from '../../modelle/stil-haus';
import { Ausgaenge } from './ausgaenge';
import { Badleben } from './badleben';
import type { Netzgast } from './lasernetz';
import type { Blattgast } from './lianenleben';
import { baueBad } from './badezimmer';
import { Fensterplatz } from './fensterplatz';
import { Farbeimermodell } from './farbeimer';
import { Fliegerecke } from './fliegerecke';
import { filmschneise } from './flucht/schneise';
import { SCHNITT, type Abteil, type Haus, type Ort } from './formen';
import { baueAquarium, type Aquariummodell } from './aquarium';
import type { Filterlaut } from './aquarium/filter';
import { baueBiosphaere } from './biosphaere';
import { baueGarage, Garagenleben } from './garage';
import { DACHOEFFNUNG, Garagendach } from './garagendach';
import { GARAGENSTAND } from './garagenlage';
import { Garagenwege } from './garagenwege';
import { Autoschranke } from './autobahn';
import { baueGarten } from './garten';
import { baueGras } from './gras';
import { Gartentueren } from './gartentueren';
import { baueKarton } from './karton';
import { Klapperzeug, wenigerBewegung, type Geklirr } from './klappern';
import { Krachzeug, type Anschlag } from './krachzeug';
import { baueMoebel, Kaesten } from './moebelbau';
import { auskunft, Blickwechsel, Sichtgruppe, TUERBIT } from './raumblick';
import { hochplatten } from './riesenmoebel';
import { Post } from './post';
import { baueRisse } from './risse';
import { baueSpacarium, Spacariumleben } from './spacarium/spacarium';
import { baueTerrarienraum, Terrarienleben } from './terrarien/raum';
import { Planetenfenster } from './planet/fenster';
import { bauePlanetentisch } from './planet/tisch';
import { Wurmloch, WURMLOCHNR, type Wurmlochlaut } from './planet/wurmloch';
import { baueTerrarienhuelle } from './terrarienhuelle';
import { baueDellen, type Dellenmodell } from './dellen';
import { rohrloecher } from './rohrloecher';
import { gestelltNach } from './schilder';
import { wannenloch } from './stadt/wannenloch';
import { Schiffsflug } from './schiffsflug';
import { Haustierglaeser } from './haustierglas';
import { Sabotagen, type Sabotagelage } from './sabotage/maschinen';
import type { Spiegelglas } from './spiegel';
import { baueTischglas } from './tischglas';
import { zimmerspuren } from './wandspuren';
import { Umgebung } from './umgebung';
import { baueHeizraum } from './heizraum';
import { baueVerbindung } from './verbindung';
import { baueWildgarten, type Wildgartenmodell } from './wildgarten';
import { baueZimmer, LOCHSTAUCHUNG } from './zimmer';
import { Ziegeldach } from './ziegeldach';
import { Wildfluchten, type Dammbild, type Laut } from './wildgarten/fluchtorte';

export { SCHNITT } from './formen';
export type Ansicht = 'alien' | 'mensch';
export interface Hausmodell extends Modell {
  /** Aus wessen Augen man zuschaut. Der erste Aufruf stellt sofort, jeder weitere senkt oder hebt die Wände sichtbar. */
  ansicht: (rolle: Ansicht) => void;
  /** Je Bild: wie weit die Wände für das Alien trotzdem oben sind, 0 bis 1. Fliegt es zu etwas Kaputtem (anflug.ts), wachsen sie mit; an ihnen hängt manches davon. */
  heben: (anteil: number) => void;
  /** Je Bild oder bei Änderung; jeder Durchgang und jedes Kästchen bewegt sich von selbst dorthin. */
  /** `frei` siehe Ausgaenge.setze. */
  durchgaenge: (d: readonly DurchgangSicht[], frei?: (d: DurchgangSicht) => boolean) => void;
  kaesten: (k: readonly KastenSicht[]) => void;
  /** Das große Aquarium (aquarium/index.ts). Wer darin schwimmt, sagt die Szene ihm selbst; die Filterklappe stellt `durchgaenge`. */
  aquarium: Pick<Aquariummodell, 'stelle' | 'steil' | 'stromschlag' | 'hindurch' | 'druckwelle'>;
  /** Je Bild: welche der drei Gartentüren das Alien gerade offen hat. */
  gartentueren: (auf: readonly boolean[]) => void;
  /** Je Bild: Steht der Flitzer mit jemandem darin vor der Schranke an der Straße? Dann geht sie langsam hoch. */
  schranke: (autoDavor: boolean, gleich?: boolean) => void;
  /** Je Bild: Wer hier läuft, um den biegt sich das hohe Gras. */
  gras: (fuesse: readonly (Punkt3 & { tempo: number })[], dt: number) => void;
  /** Der Wildgarten hinter dem Bad (wildgarten/index.ts): den Damm stellt, wer den Stand aus den Regeln kennt. */
  wildwelt: Pick<Wildgartenmodell, 'harzloch' | 'schnattert'>;
  /** Je Bild: ob eine Hand durch die Tür zur Garage will oder drüben ist. */
  garagentor: (auf: boolean) => void;
  /** Dasselbe für die Tür zum Bad. */
  badtuer: (auf: boolean) => void;
  /** Und für die zum Heizraum. */
  heiztuer: (auf: boolean) => void;
  /** Wie voll die Badewanne ist und wer darin auf den Booten steht. */
  wanne: (stand: Wannenstand, zeit: number, leute: readonly MenschSicht[]) => void;
  /** Wird Tropfstadt unter der Wanne gezeichnet? Sonst liegt dort ein Deckel (stadt/wannenloch.ts). */
  stadt: (da: boolean) => void;
  /** Wer in den Blättern der Liane steht. Nach den Figuren zu rufen: Die Blätter hängen an ihren Füßen. */
  liane: (gaeste: readonly Blattgast[]) => void;
  /** Wer wo im Lasernetz steckt, und wo die Kreatur und der Flitzer sind: Ihnen weicht es aus. `ich`: man selbst. */
  lasernetz: (gaeste: readonly Netzgast[], grosse: readonly Punkt[], ich: MenschId | null) => void;
  /** Das Glas über dem Waschbecken. Das Bild darin zeichnet die Szene (spiegel.ts); darin ist vom Haus nur das Bad zu sehen. */
  spiegel: { glas: Spiegelglas; zimmer: Object3D };
  /** Je Bild: wie weit das Dach der Garage offen ist, 0 bis 1, und ob sich der Knopf dafür rührt. */
  dach: (offen: number, frei: boolean) => void;
  /** Je Bild: `Sicht.flieger`. `kreuz`: wohin man mit der Hakenkanone gerade selbst zielt, an der Decke gemessen vom Ring, mit `gummi` am verstopften Loch. */
  flieger: (stand: Fliegerstand, zeit: number, kreuz: (Punkt & { gummi?: boolean }) | null) => void;
  /** Je Bild: `Sicht.eimer`, der große Farbeimer in der Garage. */
  eimer: (stand: EimerStand, zeit: number) => void;
  /** Ereignis `haken`: Die Kanone hat geschossen. Liefert, wo der Haken losfliegt, in den Maßen des Bilds. */
  hakenschuss: () => Matrix4;
  /** Ereignis `seilkrach`: Das Seil peitscht. */
  seilruck: () => void;
  /** Dasselbe zum Nachsehen: So viel Himmel schaut gerade in die Garage. */
  dachOffen: () => number;
  /** Je Bild: wie weit die Inkursion am kleinen Planeten ist (`u`, 0 bis 1, planet/verlauf.ts) und wie sein Hebel steht (0 bis 1). `zeit` nur fürs Flackern. */
  inkursion: (u: number, hebel: number, zeit: number) => void;
  /** Fürs Vorwärmen: übersetzt, was nicht in der Szene hängt und `compile` deshalb nicht findet. */
  uebersetze: (maler: WebGLRenderer, kamera: Camera) => void;
  /** Je Bild: die Pflanze auf der Fensterbank. */
  pflanze: (p: PflanzeSicht, zeit: number) => void;
  /** Je Bild: ob gerade Briefe fallen, ob ihr Stapel schon daliegt und ob auf dem Platz daneben ein Werkzeug aus der Post liegt. */
  post: (p: PostSicht, liegt: boolean, fund: boolean, zeit: number) => void;
  /** `Sicht.krater`, je Bild. */
  krater: (liste: readonly Krater[], zeit: number) => void;
  /** Je Bild: `Sicht.dellen` in den Wänden, und wer gerade darin hängt (dellen.ts). */
  dellen: Dellenmodell['stelle'];
  /** Ereignis `krach`: Genau dieser Krachmacher spielt seine Szene. `fuss`: Dort trat jemand darauf. */
  krach: (stelle: number, fuss?: Punkt) => void;
  /** Je Bild, vor `aktualisieren`: Hier stehen Füße. Die Klaviermatten drücken genau die Tasten darunter; geliefert werden die, die eben hinuntergingen. */
  betritt: (fuesse: readonly Punkt3[]) => Anschlag[];
  /** Bei `ort` erzittert der Boden: Was in `weit` Metern lose steht, hängt oder liegt, klappert. `kraft`: 1 wie die Faust. Liefert, was dabei klirrt. */
  beben: (ort: Punkt, weit: number, kraft: number) => Geklirr | null;
  /** Ereignis `durchgang`: Was dort aufgeklappt ist oder hängt, schwingt hinter dem her, der hindurch ist. */
  durch: (nr: number) => void;
  /** Je Bild: welche Sabotagen bereit sind, wie weit jede schon abgelaufen ist, und was gerade kaputt ist. */
  sabotagen: (alle: readonly Sabotagelage[], kaputt: ReadonlySet<Pannenart>, dt: number) => void;
  /** Je Bild: wer raus ist. Für den steht ein Einmachglas auf dem Couchtisch. `sofort`: Der Deckel ist schon drauf. */
  glaeser: (raus: readonly MenschId[], sofort: boolean) => void;
  /** Wie weit die Kamera im Freien ist, 0 bis 1: So blau ist der Himmel. */
  himmel: () => number;
  /** Wo das Auto der Nachbarn im Film einer Flucht fährt; `null`: wie immer. Gilt mit dem nächsten `aktualisieren`. */
  nachbar: (ort: Punkt | null) => void;
  /** Je Bild, vor den Figuren: wie weit der Damm im Wildgarten ist (`null`: so weit wie sein Ausgang). Liefert, wie seine Kurbel in diesem Bild steht, in Umdrehungen; `null`: Es steckt keine. */
  kurbel: (damm: Dammbild | null, dt: number) => number | null;
  /** Je Bild: wer im Wildgarten herumläuft; das Eichhörnchen schaut ihm nach. Liefert, was sich dort und am Filter im Aquarium und am Wurmloch seit dem letzten Mal hören ließ. */
  wildfluchten: (fuesse: readonly Punkt3[]) => (Laut | Filterlaut | Wurmlochlaut)[];
  /** Neue Runde: Der nächste Stand steht sofort da, nichts fällt oder klappt erst noch auf. */
  neu: () => void;
}

/** Schwächeres ist nur ein Schritt des Alien: Davon klirrt der Topf, aber keine Glocke. Sonst sähe es aus, als wäre jemand hineingetreten. */
const SCHRITTBEBEN = 0.35;
/** Sekunden, bis die Wände unten oder oben sind. */
const SENKZEIT = 0.6;
/** Das Loch im Dach der Garage: Steht es offen, sieht man auch dadurch hinaus. */
const DACHLOCH = new Box3(new Vector3(DACHOEFFNUNG.x0, MAUER.hoehe - 0.5, DACHOEFFNUNG.z0), new Vector3(DACHOEFFNUNG.x1, MAUER.hoehe + 0.5, DACHOEFFNUNG.z1)).applyMatrix4(GARAGENSTAND);
/** Der Weg durch den Filter im großen Aquarium. */
const FILTERNR = DURCHGAENGE.find((d) => d.art === 'filter')?.nr ?? -1;
const ORTE: readonly Ort[] = ['schlafzimmer', 'flur', 'wohnzimmer', 'kueche', 'garage', 'garten', 'badezimmer', 'heizraum', 'terrarien', 'wildgarten'];

export function baueHaus({ guete }: Bauart): Hausmodell {
  const sanft = wenigerBewegung();
  const fein = guete === 'hoch', ecken = fein ? 16 : 9, z = wuerfel(11), gruppe = new Group(), satz = new Stoffsatz(guete);
  gruppe.name = 'haus';
  const h = Object.fromEntries(ORTE.map((o) => { const k = new Bastler(), je = (was: string): Bone => k.gelenk(`${was}-${o}`); return [o, { k, boden: je('boden'), fest: je('fest'), krone: je('krone'), wand: je('wand'), oben: je('oben'), loch: je('loch') }]; })) as Record<Ort, Abteil> satisfies Haus;
  gestelltNach(h.garage.k, GARAGENSTAND);
  baueZimmer(h, z, ecken);
  baueGarten(h.garten, z, fein);
  // Mit eigenem Würfel: Sonst läge im übrigen Haus jede Diele ein wenig anders.
  baueGarage(h, wuerfel(61), ecken);
  baueBad(h, wuerfel(83), ecken);
  baueVerbindung(h, wuerfel(97));
  baueHeizraum(h, ecken);
  baueTerrarienhuelle(h);
  baueTerrarienraum(h, wuerfel(131), fein);
  bauePlanetentisch(h);
  baueSpacarium(h, fein);
  const planet = new Planetenfenster(sanft, undefined, fein), wurmloch = new Wurmloch(sanft, fein);
  zimmerspuren(h);
  hochplatten(h);
  baueKarton(h.wohnzimmer, wuerfel(31));
  rohrloecher(h);
  const stadtdeckel = wannenloch(h);
  baueBiosphaere(h.terrarien, wuerfel(83), fein);
  const pressen = baueMoebel(h, ecken), kaesten = new Kaesten(h, sanft), wege = new Ausgaenge(h, z, sanft), tueren = new Gartentueren(h, sanft), garage = new Garagenwege(h, sanft), dach = new Garagendach(h, satz, guete, sanft), ziegel = new Ziegeldach(satz, guete, sanft), leben = new Garagenleben(h, sanft, fein), bad = new Badleben(h, ecken, sanft), terrarien = new Terrarienleben(h, fein, sanft), spacarium = new Spacariumleben(fein, sanft), krach = new Krachzeug(h, wuerfel(23), fein, sanft), sabotagen = new Sabotagen(h), ecke = new Fliegerecke(h, sanft), eimer = new Farbeimermodell(h, fein), schiff = new Schiffsflug(h, sanft), glaeser = new Haustierglaeser(h), risse = baueRisse(fein), fenster = new Fensterplatz(h, sanft), post = new Post(h, sanft), klappern = new Klapperzeug(h, sanft), schranke = new Autoschranke(h);
  const ortsfest = [...ORTE.flatMap((o) => { const { boden, fest, krone, wand, oben, loch } = h[o]; return [boden, fest, krone, wand, oben, loch]; }), ...pressen.map((p) => p.bone)], bereiche = [...kaesten.bereiche(), ...tueren.bereiche(), ...garage.bereiche(), ...leben.bereiche(), ...bad.bereiche(), ...terrarien.bereiche(), ...dach.bereiche(), ...wege.bereiche(), ...krach.bereiche(), ...sabotagen.bereiche(), ...ecke.bereiche(), ...eimer.bereiche(), ...schiff.bereiche(), ...glaeser.bereiche(), ...fenster.bereiche(), ...post.bereiche(), ...klappern.bereiche(), ...schranke.bereiche()];
  garage.schiff = schiff;
  let draussen = true, stadtda = false;
  const fertig = ORTE.map((o): Fertig => {
    const wechsel = new Blickwechsel();
    let da = true;
    const teil = new Sichtgruppe((kamera) => {
      Object.assign(auskunft(kamera), { tief: tief > 0, loch: ecke.loch, tueren: (garage.torZu ? 0 : TUERBIT.garage) + bad.offen });
      if (!wechsel.neu(kamera)) return da;
      // Unter den Dielen gibt es vom Haus nichts zu sehen. Die anderen Zimmer blendet freiblick.ts aus; die Garage liegt so tief, dass ihr unterer Rand noch da stünde.
      da = o === 'garten' || (wechsel.raum(o) && !(o === 'garage' && auskunft(kamera).kriecht));
      if (o === 'garten' && wechsel.garten() !== draussen) { draussen = !draussen; sortiere(); }
      if (da) f.siehe(o === 'garage' ? wechsel.imPlan() : wechsel);
      else if (o !== 'garten' && !auskunft(kamera).kriecht) { const tuer = wechsel.nurTuer(o); if (tuer) { da = true; f.siehe(tuer); } }
      return da;
    });
    teil.name = o;
    // Gebaut ist die Garage in ihrem Plan, mit dem Boden bei 0. Hier kommt sie als Ganzes an ihren Platz (garagenlage.ts).
    if (o === 'garage') teil.applyMatrix4(GARAGENSTAND);
    gruppe.add(teil);
    const { k } = h[o], f = k.fertig(teil.inhalt, guete, fein ? 0.6 : 0.9, satz, ortsfest.filter((b) => k.gelenke.includes(b)), bereiche.filter(([b]) => k.gelenke.includes(b)));
    // Das Wasser im Bad kommt und geht mit dem Zimmer.
    if (o === 'badezimmer') teil.inhalt.add(...bad.netze);
    if (o === 'heizraum') teil.inhalt.add(...bad.heiznetze);
    if (o === 'terrarien') teil.inhalt.add(...terrarien.netze, ...spacarium.netze, ...planet.teile, wurmloch.netz);
    return f;
  });
  // Was hinter dem Zaun liegt, sieht nur, wer auch den Garten sieht.
  const welt = new Bastler(), umgebung = new Umgebung(welt, fein, sanft, filmschneise()), weltblick = new Blickwechsel();
  let weltda = true, warAuf = false;
  const weltteil = new Sichtgruppe((kamera) => {
    umgebung.schaue(kamera);
    const auf = dach.offen > 0;
    if (!weltblick.neu(kamera) && auf === warAuf) return weltda;
    warAuf = auf;
    weltda = weltblick.garten() || (auf && weltblick.blick.intersectsBox(DACHLOCH));
    if (weltda) weltnetz.siehe(weltblick);
    return weltda;
  });
  weltteil.name = 'umgebung';
  gruppe.add(weltteil);
  const weltnetz = welt.fertig(weltteil.inhalt, guete, fein ? 0.6 : 0.9, satz, [], umgebung.bereiche());
  // Die Sonne reicht mit ihren Schatten nur bis zum Zaun; dahinter kosteten sie, ohne dass man einen sähe.
  weltteil.traverse((o) => { o.castShadow = false; });
  const wildgarten = baueWildgarten(guete, satz, sanft);
  gruppe.add(wildgarten.gruppe);
  const aquarium = baueAquarium(guete, satz, sanft);
  gruppe.add(aquarium.gruppe);
  const gras = baueGras(guete, sanft);
  const dellen = baueDellen(fein);
  // Es wächst nur draußen: Wer von dort nichts sieht, braucht auch keinen Halm.
  weltteil.inhalt.add(gras.netz);
  gruppe.add(risse.netz, dellen.gruppe);
  const platten = baueTischglas();
  gruppe.add(platten.netz);
  // Die drei Wege aus dem Wildgarten bauen und bewegen sich selbst.
  const wild = new Wildfluchten(guete, satz, sanft);
  // Sie räumt sich mit den Orten zusammen weg.
  fertig.push(wild.netz);
  gruppe.add(sabotagen.gruppe, glaeser.netz, dach.gruppe, ziegel.gruppe, eimer.gruppe, wild.gruppe);

  const innen = pressen.filter((p) => p.schattenlos).map((p) => p.bone);
  let rolle: Ansicht | null = null, tief = 0, ziel = 0, gehoben = 0, sortiert = false;
  function stelleWaende(): void {
    const t = 1 - tief * tief * (3 - 2 * tief);
    for (const o of ORTE) {
      const { wand, oben, loch } = h[o];
      wand.matrix.makeScale(1, t, 1).setPosition(0, SCHNITT * (1 - t), 0);
      // Tischplatten, Lampen und Bilder klappen mit den Wänden auf wie in einem Bilderbuch.
      oben.matrix.makeScale(1, klemme((0.9 - tief) / 0.6), 1);
      loch.matrix.makeScale(1, 1 + (LOCHSTAUCHUNG - 1) * (1 - t), 1);
    }
    platten.stelle(1 - t);
    for (const p of pressen) p.bone.matrix.makeScale(1, 1 + (p.anteil - 1) * (1 - t), 1);
    klappern.folge();
    sortiert = false;
  }
  /** Was niemand sehen kann, kommt aus der Dreiecksliste. Der Boden wirft keinen Schatten, und die hohen Wände auch nicht: Darunter läge das ganze Haus im Dunkeln. */
  function sortiere(): void {
    sortiert = true;
    const weg = [...wege.verborgen(tief), ...tueren.verborgen(tief), ...garage.verborgen(tief), ...leben.verborgen(tief), ...bad.verborgen(tief), ...terrarien.verborgen(tief), ...dach.verborgen(), ...kaesten.verborgen(), ...krach.verborgen(), ...sabotagen.verborgen(tief), ...ecke.verborgen(tief), ...eimer.verborgen(tief), ...schiff.verborgen(tief), ...glaeser.verborgen(), ...fenster.verborgen(), ...post.verborgen(tief)], je = new Set(weg);
    if (stadtda) je.add(stadtdeckel);
    ORTE.forEach((o, i) => {
      const { boden, fest, krone, wand, oben, k } = h[o];
      if (tief >= 1) { je.add(wand); je.add(oben); }
      if (tief <= 0) je.add(krone);
      if (o === 'garten' && !draussen) { je.add(boden); je.add(wand); je.add(fest); }
      // Was lose an einem Träger hängt, macht es wie er.
      for (const b of [...klappern.von(je)]) je.add(b);
      const schattenlos = [boden, krone, wand, oben, ...innen];
      fertig[i]!.verstecke(k.gelenke.filter((b) => je.has(b)), [...schattenlos, ...klappern.von(new Set(schattenlos))]);
    });
  }
  const sortiereWelt = (): void => weltnetz.verstecke(umgebung.verborgen(tief), welt.gelenke);
  stelleWaende();
  sortiereWelt();

  return {
    gruppe,
    spiegel: { glas: bad.spiegel, zimmer: gruppe.getObjectByName('badezimmer')! },
    ansicht(neu) {
      if (neu === rolle) return;
      ziel = neu === 'alien' ? 1 : 0;
      if (rolle === null) { tief = ziel; stelleWaende(); }
      rolle = neu;
    },
    heben(anteil) {
      if (anteil === gehoben) return;
      gehoben = anteil;
      tief = Math.max(0, ziel - gehoben);
      stelleWaende();
    },
    durchgaenge(alle, frei) { wege.setze(alle, frei); garage.setze(alle); ecke.setze(alle); wild.setze(alle, frei); const f = alle.find((d) => d.nr === FILTERNR); if (f) aquarium.filter(f, frei?.(f) ?? true); const w = alle.find((d) => d.nr === WURMLOCHNR); if (w) wurmloch.setze(w, frei?.(w) ?? true); },
    kurbel(damm, dt) { wild.setzeDamm(damm); return wild.drehe(dt); },
    wildfluchten(fuesse) { wild.schaue(fuesse); wurmloch.schaue(fuesse); return [...wild.hole(), ...aquarium.hole(), ...wurmloch.hole()]; },
    kaesten(alle) { kaesten.setze(alle); },
    krater(liste, jetzt) { risse.stelle(liste, jetzt); },
    dellen: dellen.stelle,
    gartentueren(auf) { tueren.setze(auf); },
    schranke(autoDavor, gleich) { schranke.setze(autoDavor, gleich); },
    gras(fuesse, dt) { gras.stelle(fuesse, dt); spacarium.gaeste(fuesse); wildgarten.fuesse(fuesse, dt); },
    wildwelt: wildgarten,
    aquarium,
    garagentor(auf) { garage.setzeTor(auf); },
    badtuer(auf) { bad.setzeTuer(auf); },
    heiztuer(auf) { bad.setzeHeiztuer(auf); },
    wanne(stand, zeit, leute) { bad.setzeWanne(stand, zeit, leute); },
    stadt(da) { if (da !== stadtda) { stadtda = da; sortiert = false; } },
    liane(gaeste) { bad.setzeLiane(gaeste); },
    lasernetz(gaeste, grosse, ich) { bad.setzeLasernetz(gaeste, grosse, ich); },
    dach(offen, frei) { dach.setze(offen, frei); umgebung.dach = offen; },
    flieger(stand, zeit, kreuz) { ecke.setzeStand(stand, zeit, kreuz); schiff.setze(stand.start, zeit); },
    eimer(stand, zeit) { eimer.setze(stand, zeit); },
    hakenschuss() { const m = ecke.muendung.premultiply(GARAGENSTAND); ecke.schiesst(); return m; },
    seilruck() { ecke.ruckt(); },
    dachOffen: () => dach.offen,
    pflanze(p, zeit) { fenster.setze(p, zeit); },
    post(p, liegt, fund, zeit) { post.setze(p, liegt, fund, zeit); },
    krach(stelle, fuss) { krach.macht(stelle, fuss); },
    betritt(fuesse) { leben.schaue(fuesse); return krach.betritt(fuesse); },
    beben(ort, weit, kraft) { if (kraft > SCHRITTBEBEN) krach.bebe(ort, weit, kraft); return klappern.bebe(ort, weit, kraft); },
    durch(nr) { wege.schwinge(nr); garage.schwinge(nr); bad.schwinge(nr); if (DURCHGAENGE[nr]?.art === 'leiter') klappern.bebe(DURCHGAENGE[nr]!.a, 1, 1); },
    sabotagen(alle, kaputt, dt) { sabotagen.setze(alle, kaputt, dt); },
    glaeser(raus, sofort) { glaeser.setze(raus, sofort); },
    uebersetze(maler, kamera) { planet.uebersetze(maler, kamera); },
    inkursion(u, hebel, zeit) { planet.stelleInkursion(u, zeit); planet.stelleHebel(hebel); wurmloch.weiche(u); },
    himmel: () => umgebung.himmel,
    nachbar(ort) { umgebung.nachbar = ort; },
    neu() { wege.neu(); kaesten.neu(); tueren.neu(); garage.neu(); bad.neu(); terrarien.neu(); spacarium.neu(); wurmloch.neu(); dach.neu(); krach.neu(); klappern.neu(); sabotagen.neu(); ecke.neu(); eimer.neu(); schiff.neu(); glaeser.neu(); fenster.neu(); post.neu(); schranke.neu(); wild.neu(); aquarium.neu(); sortiert = false; },
    aktualisieren(dt) {
      satz.uniformen.uZeit.value += dt;
      const wegeNeu = wege.aktualisieren(dt), tuerenNeu = tueren.aktualisieren(dt, tief), garageNeu = garage.aktualisieren(dt, tief), lebenNeu = leben.aktualisieren(dt, klemme((0.9 - tief) / 0.6)), badNeu = bad.aktualisieren(dt, tief), terrarienNeu = (planet.aktualisieren(dt, tief), terrarien.aktualisieren(dt, tief)), dachNeu = dach.aktualisieren(dt, tief, rolle !== 'alien'), kaestenNeu = kaesten.aktualisieren(dt), krachNeu = krach.aktualisieren(dt), sabotagenNeu = sabotagen.aktualisieren(dt, klemme((0.9 - tief) / 0.6)), eckeNeu = ecke.aktualisieren(dt, tief), eimerNeu = eimer.aktualisieren(tief), schiffNeu = schiff.aktualisieren(dt, klemme((0.9 - tief) / 0.6)), glasNeu = glaeser.aktualisieren(dt), fensterNeu = fenster.aktualisieren(dt), postNeu = post.aktualisieren(dt, tief);
      klappern.aktualisieren(dt);
      spacarium.aktualisieren(dt);
      ziegel.aktualisieren(dt, tief, rolle !== 'alien');
      schranke.aktualisieren(dt);
      wild.aktualisieren(dt, tief); wurmloch.aktualisieren(dt);
      // Nur hier: Das Wasser folgt dem Schieber, wie er zu sehen ist.
      wildgarten.damm(wild.stroemt);
      if (umgebung.aktualisieren(dt, tief)) sortiereWelt();
      wildgarten.aktualisieren(dt, tief);
      aquarium.aktualisieren(dt, tief);
      if (gehoben === 0 && tief !== ziel) { tief = klemme(tief + (Math.sign(ziel - tief) * dt) / SENKZEIT); stelleWaende(); }
      if (wegeNeu || tuerenNeu || garageNeu || lebenNeu || badNeu || terrarienNeu || dachNeu || kaestenNeu || krachNeu || sabotagenNeu || eckeNeu || eimerNeu || schiffNeu || glasNeu || fensterNeu || postNeu || !sortiert) sortiere();
    },
    entsorgen() { for (const f of fertig) f.entsorgen(); weltnetz.entsorgen(); wildgarten.entsorgen(); aquarium.entsorgen(); wurmloch.entsorgen(); satz.entsorgen(); risse.entsorgen(); dellen.entsorgen(); gras.entsorgen(); platten.entsorgen(); bad.entsorgen(); terrarien.entsorgen(); spacarium.entsorgen(); planet.entsorgen(); dach.entsorgen(); ziegel.entsorgen(); eimer.entsorgen(); sabotagen.entsorgen(); glaeser.entsorgen(); },
  };
}
