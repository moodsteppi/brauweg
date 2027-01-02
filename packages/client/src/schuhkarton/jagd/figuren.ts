/** Stellt die Menschen hin: Ort, Haltung, Schatten. Regeln kennt diese Datei keine. */
import { Group, Quaternion, Vector3, type Matrix4 } from 'three';

import { WASSERSPIEGEL } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { flaecheUnter } from '@brauweg/schuhkarton-kern/jagd/arena';
import { KNALLUM, LOSUM } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { imWasser } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import { ROHREBENE } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { verteileSkins } from '@brauweg/schuhkarton-kern/jagd/skins';
import { STADTEBENE, STADTFEST } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { imSchaum } from '@brauweg/schuhkarton-kern/jagd/wanne';
import type { Blattsprung, Flaeche, MenschId, MenschSicht, MenschZustand, Punkt, Punkt3, Ritt, Schlupf, Sicht, Sitz, SkinId, Wandhalt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KANTE, RITT, SCHLAG, TAUCHEN, WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { taktanteil } from './alienfuehrung';
import { blatthaltung } from './blattbild';
import { bildhoehe, ebeneVon, type Ebene } from './ebene';
import { netzhaltung, Netzuhr, type Netzlage } from './netzbild';
import type { MenschZustandsname } from '../modelle/mensch';
import type { Tritt } from '../modelle/mensch/tritte';
import type { Menschfigur } from './modelle/auswahl';
import { amLagerfeuer, type Fluchtbild } from './modelle/flucht/ablauf';
import { GLAESER, GLAS, glaslage, GLASPLATZ, GLASZEITEN } from './modelle/glaslage';
import { Farbhauben } from './modelle/farbhaube';
import { FLOSSENGRIFF } from '../modelle/mensch/wasserhaltungen';
import { FISCHBAU, FISCHGRIFF } from './modelle/aquarium/fische';
import { Luftblasen } from './modelle/luftblase';
import { haubenweite, Schaumhauben } from './modelle/schaumhaube';
import type { Fuesse } from './laub';
import { traegerVon } from './oberflaeche/aliens';
import { legeSich, neueSchwebelage, schwebe, type Schwebelage } from './flieger/schweben';
import { hub, schlupfhaltung, weiseVon } from './schlupf';
import { KURBELPLATZ } from './modelle/wildgarten/kurbelmass';
import { AUTO, DOMINO, FERNSEHER, HEIZREGLER, LASER, MOTOR, PLANET, WASSERHAHN, zeiten } from './modelle/sabotage/ablauf';
import { ortVon, type Ablaufbild } from './spielablauf';

/** So hoch über den Füßen muss das Wasser stehen, damit jemand darin ist. Ganz oben treibt man mit dem Scheitel am Spiegel, das ist tiefer. */
const GESICHT = 0.9;

/**
 * `rest`: Sekunden, bis ein Umgeworfener wieder steht. `schlupf`: in welches Versteck er gerade schlüpft oder aus welchem heraus. `sabotage`: welche er angefangen hat und
 * wie lange das her ist.
 */
export interface Haltungslage {
  zustand: MenschZustand; tempo: number; amBoden: boolean; hoch?: number; rest?: number; schlupf?: Pick<Schlupf, 'ding' | 'raus'> | null; sabotage?: { nr: number; t: number } | null;
  /** In der Hand: So viel des Takts, in dem er strampelt, ist schon um, 0 bis 1. */
  takt?: number;
  /** So lange (s) tanzt er schon, solange er dabei stehen bleibt. */
  tanzt?: number;
  /** Er sitzt im Flitzer, auch wenn der gerade nicht fährt, sondern in der Hand hängt oder fliegt. */
  imAuto?: boolean;
  /** In den Blättern der Liane: in welchem, und wie hoch seine Füße gerade im Bild sind. */
  blatt?: (Pick<Blattsprung, 'nr' | 'lage' | 'dauer'> & { fuesse: number }) | null;
  /** Im Lasernetz: wo, und wie lange schon. */
  netz?: Netzlage | null;
  /** Er klebt an einer Wand, kippt gerade herunter oder liegt danach davor (wandkleben.ts im Kern). */
  klebt?: boolean;
  /** Er reitet, und das tut sie mit ihm gerade. `anWand`: Sie hängt dabei an einer Wand. */
  ritt?: { lage: Ritt['lage']; anWand: boolean } | null;
  /** Er ist im großen Aquarium. */
  imWasser?: boolean;
  /** So lange (s) ist er schon wieder heraus. */
  trocken?: number;
  /** Er hat die Kurbel am Damm in den Händen: So steht sie gerade, in Umdrehungen. */
  kurbel?: number | null;
}
/** Wer im Flitzer sitzt, und wo dessen Sitz im Bild gerade ist. */
export interface Autositz { mensch: MenschId; ort: Matrix4 }
/** Wer auf der Kreatur sitzt oder gerade aufspringt, und wo ihr Rücken im Bild ist. */
export interface Tiersitz extends Autositz { lage: Ritt['lage']; rest: number }
const HANDGRIFF: Readonly<Record<number, MenschZustandsname>> = { [AUTO]: 'kurbelt', [DOMINO]: 'schiebt', [LASER]: 'zieht_ab', [FERNSEHER]: 'drueckt', [MOTOR]: 'reisst', [WASSERHAHN]: 'kurbelt', [HEIZREGLER]: 'dreht_rad', [PLANET]: 'zieht_ab' };

/** Der Farbeimer ist keine Sabotage und hat keine Nummer im Kern; er lässt sich anfassen wie der kleinste Dominostein. */
export const EIMERGRIFF = -1;

/** So lange (s) schüttelt sich, wer herauskommt. */
const SCHUETTELT = 0.7;
/** Im großen Aquarium: Dort läuft, zappelt und knackt man anders. `null`: wie an der Luft. */
function unterWasser({ zustand, tempo, takt }: Haltungslage): { name: MenschZustandsname; tempo: number } | null {
  switch (zustand) {
    case 'taucht': return { name: 'taucht', tempo };
    case 'haengt_am_fisch': return { name: 'haengt_am_fisch', tempo };
    case 'elektrisiert': return { name: 'elektrisiert', tempo: 0 };
    case 'steht': case 'laeuft': return { name: 'laeuft_am_grund', tempo };
    case 'springt': case 'faellt': return { name: 'taucht', tempo };
    case 'zappelt': return { name: 'zappelt_nass', tempo: takt ?? 0 };
    case 'knackt': return { name: 'knackt_nass', tempo };
    case 'geworfen': return { name: 'wirbelt', tempo };
    default: return null;
  }
}

/** Welche Haltung das Modell zeigt und wie schnell. */
export function haltungAus(l: Haltungslage): { name: MenschZustandsname; tempo: number } {
  if (l.imAuto) return l.zustand === 'faehrt' ? { name: 'faehrt', tempo: l.tempo } : { name: 'haengt_im_auto', tempo: l.takt ?? 0 };
  if (l.imWasser) { const nass = unterWasser(l); if (nass) return nass; }
  // Wer eben herauskam und stehen bleibt, schüttelt sich.
  if (l.zustand === 'steht' && (l.trocken ?? Infinity) < SCHUETTELT) return { name: 'schuettelt', tempo: 0 };
  if (l.ritt) return { name: l.ritt.anWand ? 'an_der_wand' : l.ritt.lage === 'segelt' ? 'segelt' : 'auf_dem_tier', tempo: l.tempo };
  if (l.zustand === 'zappelt') return { name: 'zappelt', tempo: l.takt ?? 0 };
  if (l.zustand === 'zieht_hoch') return { name: 'zieht_hoch', tempo: (l.hoch ?? 0) / KANTE.dauer };
  if (l.zustand === 'geworfen' && l.klebt) return { name: (l.rest ?? 0) > WURF.danach ? 'klebt' : 'liegt_bauch', tempo: l.rest ?? 0 };
  if (l.zustand === 'geworfen') return l.amBoden ? { name: 'liegt', tempo: l.rest ?? SCHLAG.liegen } : { name: 'fliegt', tempo: l.tempo };
  if (l.zustand === 'sabotiert' && l.sabotage?.nr === EIMERGRIFF) return l.sabotage.t < LOSUM ? { name: 'schiebt', tempo: Math.min(0.8, l.sabotage.t) } : { name: 'staunt', tempo: KNALLUM - l.sabotage.t };
  if (l.zustand === 'sabotiert') return { name: HANDGRIFF[l.sabotage?.nr ?? DOMINO]!, tempo: l.sabotage?.t ?? 0 };
  // Losgelassen schaut er zu, was daraus wird, solange er dabei stehen bleibt.
  if (l.zustand === 'steht' && l.sabotage && l.sabotage.t < zeiten(l.sabotage.nr).ende) return { name: 'staunt', tempo: zeiten(l.sabotage.nr).trifft - l.sabotage.t };
  if (l.zustand === 'steht' && l.tanzt !== undefined) return { name: 'tanzen', tempo: l.tanzt };
  // An der Hakenkanone drückt er ab wie am Laser, am Seil klettert er, und im Papierflugzeug sitzt er wie im Auto. `fliegt` heißt beim Modell, wen das Alien geschleudert hat.
  if (l.zustand === 'zielt') return { name: 'zieht_ab', tempo: 0.5 };
  if (l.zustand === 'hangelt') return { name: 'klettert', tempo: l.tempo };
  if (l.zustand === 'fliegt') return { name: 'faehrt', tempo: l.tempo };
  if (l.blatt && (l.zustand === 'federt' || l.zustand === 'schnellt')) return blatthaltung(l.blatt, l.blatt.fuesse);
  if (l.zustand === 'duckt' || l.zustand === 'huscht' || l.zustand === 'zuckt') return l.netz ? netzhaltung(l.netz) : { name: 'steht', tempo: 0 };
  if (l.zustand === 'schluepft') return { name: l.schlupf ? schlupfhaltung(l.schlupf.ding, l.schlupf.raus) : 'laeuft', tempo: l.tempo };
  if (l.zustand === 'knackt' && typeof l.kurbel === 'number') return { name: 'dreht_kurbel', tempo: l.kurbel };
  return { name: l.zustand, tempo: l.tempo };
}

interface Figur {
  modell: Menschfigur; da: boolean; gehalten: boolean;
  /** Seit wann umgeworfen; `null` = steht auf eigenen Beinen. */
  geworfen: number | null;
  /** Um so viel ist das Bild gegen den Blick der Regeln gedreht: Wer weggeworfen wird, fliegt rücklings vom Einschlag weg. */
  dreh: number;
  /** Unterwegs in ein Versteck oder heraus, und wie lange schon. */
  schlupf: { ding: number; raus: boolean; seit: number } | null;
  /** So lange ist er schon im Einmachglas; `null` = noch im Spiel. */
  imGlas: number | null;
  skin: number;
  /** Prallt gerade von einer Wand ab: wohin, wie hart, seit wann. */
  prall: { hin: Punkt; wucht: number; seit: number } | null;
  /** Zählt mit, solange er im Lasernetz steckt. */
  netzuhr: Netzuhr;
  /** So lange (s) ist er schon aus dem Schaum heraus; Infinity: kein Schaum auf dem Kopf. */
  schaum: number;
  /** So lange (s) ist er schon aus dem Aquarium heraus; Infinity: Er war nicht darin. */
  trocken: number;
  /** Sekunden seit dem letzten Wölkchen hinter ihr, solange sie rutscht. */
  staubt: number;
  imAuto: boolean;
  /** Gerade auf den Sitz gehüpft oder von ihm herunter: von wo, wie lange das dauert und seit wann. In den Regeln ist sie sofort dort. */
  satz: { von: Vector3; dauer: number; seit: number } | null;
  /** Springt gerade auf den Rücken der Kreatur: von wo und seit wann. */
  aufsprung: { von: Vector3; seit: number } | null;
  /** Sitzt im Papierflugzeug und liegt mit ihm in der Kurve. */
  schwebt: Schwebelage | null;
  /** Klebt an der Wand oder liegt danach davor: Von dort flog er im Bild herein, und so lange ist das her. */
  klebt: { von: Vector3; seit: number } | null;
  /** An welchem Fisch sie hängt oder zuletzt hing, und wie weit ihre Hand im Bild schon an dessen Flosse ist, 0 bis 1. */
  fisch: { nr: number; u: number } | null;
  /** So weit ist sie im Bild schon an der Kurbel, 0 bis 1. In den Regeln steht sie, wo sie gerade war, als sie ansetzte. */
  kurbelt: number;
}
/** So viele Sekunden rutscht er beim Einschlag im Bild an die Stelle, an der er hängen bleibt. */
const HINEIN = 0.07;
/** Höchstens so weit (m) ist ein Satz ins Auto oder heraus, so lange (s) dauert er, und so hoch geht er. Fällt einer aus der Hand in den Schuhkarton, dauert es ein wenig länger. */
const SATZ = { ab: 0.2, weit: 5, nah: 1.8, dauer: 0.28, faellt: 0.42, hoch: 0.42 } as const;
/** So schnell dreht sich die Figur in die Flugrichtung und nach dem Aufstehen wieder zurück. */
const DREHRATE = 13;
/** So weit (m) und so lange (s) federt sie im Bild von einer Wand zurück. In den Regeln fällt sie daran herunter, und dort kommt sie auch wieder an. */
const ABPRALL = { weit: 0.75, dauer: 0.42 } as const;
/** Rutscht sie schneller als so viele Meter je Sekunde, staubt es, alle so viele Sekunden ein Wölkchen. */
const STAUBT = { ab: 1.1, takt: 0.045 } as const;
/** Der Satz auf ihren Rücken geht so hoch (m). */
const AUFSPRUNG = 0.75;
/** Näher (m) steht jeder, der am Damm kurbelt, und so lange (s) braucht er im Bild bis vor die Kurbel und wieder zurück. */
const KURBELN = { nah: 1.8, tritt: 0.28 } as const;
/** So lange (s) gleitet sie im Bild an die Flosse und wieder davon weg. */
const GREIFT = 0.25;
/** Was bei einem Neuanfang vergessen ist. */
const VERGESSEN = { aufsprung: null, gehalten: false, geworfen: null, dreh: 0, schlupf: null, prall: null, staubt: 0, imAuto: false, satz: null, schaum: Infinity, trocken: Infinity, schwebt: null, klebt: null, fisch: null, kurbelt: 0 } as const;
const HIER: Punkt = { x: 0, z: 0 }, OBEN = new Vector3(0, 1, 0);
/** So hoch (m) ist die Hüfte: Darum dreht sich, wer im Film durch die Luft wirbelt. */
const HUEFTE = 0.55;
/** Wer gerade seine Flucht sieht und wie er darin steht; `sitz`: Dann sitzt er im Flitzer. */
export interface Fluchtfigur { mensch: MenschId; bild: Fluchtbild['figur']; sitz: Matrix4 | null }

export class Figuren {
  readonly gruppe = new Group();
  /** Runde Flecken unter den Füßen: x, y, z, Größe. */
  readonly flecken: [number, number, number, number][] = [];
  /** Wo in diesem Bild ein Wölkchen aufsteigt, weil dort jemand über den Boden rutscht, und wie schnell. */
  readonly rutscher: { ort: Punkt3; tempo: number }[] = [];
  /** Wo in diesem Bild Füße sind, im Maß des Kerns: alle, die man sieht, und man selbst. */
  readonly fuesse: Fuesse[] = [];
  private readonly liste = new Map<MenschId, Figur>();
  private readonly hauben = new Schaumhauben();
  /** Wen der Farbeimer traf. */
  private readonly farbhauben = new Farbhauben();
  /** Um den Kopf von jedem, der im Aquarium ist. */
  private readonly luftblasen = new Luftblasen();

  /** So steht die Kurbel am Damm in diesem Bild, in Umdrehungen; die Szene sagt es vor `stelle`. */
  kurbel: number | null = null;
  /** Wie steil ein großer Fisch im Bild gerade liegt; die Szene sagt es. */
  fischsteil: (nr: number) => number = () => 0;

  /** Wo der steht, der sich gerade bewegt; `null`: Von ihm hört man nichts. */
  private geht: Punkt3 | null = null;

  /**
   * `modelle`: je Skin eines. `beiSchlupf`: Eben beginnt jemand, in dieses Versteck zu schlüpfen oder heraus. Das Versteck soll sich im selben Bild rühren.
   * `beiTritt`: Ein Fuß setzt auf, eine Hand greift zu; nur von denen, die auf diesem Gerät zu sehen sind.
   */
  constructor(private readonly modelle: ReadonlyMap<number, Menschfigur>, private readonly beiSchlupf?: (ding: number, raus: boolean, ort: Punkt) => void, beiTritt?: (t: Tritt, ort: Punkt3, bildhoehe: number) => void) {
    for (const { gruppe, horche } of modelle.values()) {
      gruppe.visible = false;
      this.gruppe.add(gruppe);
      horche((t) => { if (this.geht) beiTritt?.(t, this.geht, gruppe.position.y); });
    }
    this.gruppe.add(this.hauben.gruppe, this.farbhauben.gruppe, this.luftblasen.gruppe);
    for (const id of GLAESER) this.liste.set(id, { modell: modelle.get(id)!, da: false, ...VERGESSEN, netzuhr: new Netzuhr(), imGlas: null, skin: id });
  }

  /**
   * Gibt jedem das Modell seines Skins. In der Runde steht der fest; erst mit der nächsten tauschen sie, und dann fängt jedes von vorn an.
   * Nummern ohne Sitz nehmen, was übrig bleibt: Teilten sie sich ein Modell mit jemandem, versteckten sie ihn.
   */
  private besetze(sitze: readonly Sitz[]): void {
    const skins = verteileSkins([...this.liste.keys()].map((id) => sitze.find((s) => s.mensch === id)?.skin ?? null));
    for (const [id, f] of this.liste) {
      const modell = this.modelle.get(skins[id]!)!;
      if (modell === f.modell) continue;
      f.modell.gruppe.visible = false;
      f.modell.umrande(false);
      modell.gruppe.scale.setScalar(1);
      modell.gruppe.rotation.set(0, 0, 0);
      Object.assign(f, { modell, da: false, ...VERGESSEN, imGlas: null, skin: skins[id]! });
    }
  }

  /** So viele Sekunden ist er schon im Einmachglas, und die Nummer seiner Figur, nach der er klopft; `null` = noch im Spiel. */
  imGlas(id: MenschId): { seit: number; nummer: number } | null { const f = this.liste.get(id); return !f || f.imGlas === null ? null : { seit: f.imGlas, nummer: f.skin }; }
  umrande(id: MenschId, an: boolean): void { this.liste.get(id)?.modell.umrande(an); }
  /** Jemand schlägt auf, `wucht` 0 bis 1; mit `wand` an etwas, das dorthin schaut. */
  pralle(id: MenschId, wucht: number, wand?: Punkt): void {
    const f = this.liste.get(id);
    if (!f || f.gehalten) return;
    f.modell.pralle(wucht, wand !== undefined);
    if (wand) f.prall = { hin: wand, wucht, seit: 0 };
  }
  /** Wer von hoch oben zuschaut, bekommt größere Sterne um einen Benommenen. */
  sterngroesse(mal: number): void { for (const m of this.modelle.values()) m.sterngroesse(mal); }
  gruppeVon(id: number): Group | null { const f = this.liste.get(id as MenschId); return f?.da ? f.modell.gruppe : null; }

  /**
   * `haelt`: Das Alien hat sie in der Hand, dann bestimmt dessen Hand den Ort. `sitz`: Diesen bestimmt der Flitzer, und `tier` den, der auf der Kreatur reitet. `ebene`: Wer selbst im Tunnel oder im Rohr ist, sieht nur, wer auch dort ist.
   * `film`: Von diesem läuft gerade die Flucht (modelle/flucht/ablauf.ts).
   */
  stelle(b: Ablaufbild, dt: number, haelt: (id: number) => boolean, eigeneZeigen: boolean, fest: readonly Flaeche[], ebene: Ebene = 'oben', sitz: Autositz | null = null, film: Fluchtfigur | null = null, tier: Tiersitz | null = null): void {
    this.flecken.length = this.rutscher.length = this.fuesse.length = 0;
    this.hauben.beginne(); this.farbhauben.beginne(); this.luftblasen.beginne(dt);
    this.besetze(b.neu.sitze);
    const zeit = b.von.zeit + (b.bis.zeit - b.von.zeit) * b.t, sabotage = new Map(b.bis.streiche.flatMap((s) => (s.mensch === null || zeit < s.seit ? [] : [[s.mensch, { nr: s.nr, t: zeit - s.seit }] as const])));
    const ich = b.neu.ich.mensch, taktVon = (s: Sicht, id: MenschId): number | undefined => { const t = traegerVon(s, id)?.traegt; return t ? taktanteil(t, b.um) : undefined; };
    const kurbler = this.kurbler(b);
    for (const [id, f] of this.liste) {
      const eigen = id === ich ? b.eigen : null, m = (eigen ? b.neu : b.bis).menschen.find((e) => e.id === id), o = eigen ?? ortVon(b.von, b.bis, b.t, id);
      const { gruppe } = f.modell, inHand = haelt(id);
      f.da = m !== undefined && o !== null;
      if (!f.da && !inHand && film?.mensch !== id && b.bis.stand.some((s) => s.id === id && s.lage === 'frei')) {
        // Die Entkommenen sitzen draußen auf der Lichtung beisammen. Wer hinausfliegt, findet sie dort.
        f.imGlas = null;
        gruppe.visible = ebene === 'oben';
        this.setze(f, { ...amLagerfeuer(id), haltung: 'am_feuer', tempo: 0 }, null, dt);
        continue;
      }
      if (film?.mensch === id && !inHand) {
        f.imGlas = null;
        gruppe.visible = film.bild !== null;
        if (film.bild) this.setze(f, film.bild, film.sitz, dt);
        continue;
      }
      if (!f.da && !inHand) {
        // Wer raus ist, landet im Einmachglas: Er fällt hinein, und danach klopft er an die Scheibe.
        const drin = b.bis.stand.some((s) => s.id === id && s.lage === 'raus');
        f.imGlas = !drin ? null : f.imGlas === null ? (b.frisch ? 9 : 0) : f.imGlas + dt;
        gruppe.visible = ebene === 'oben' && drin;
        if (f.imGlas === null || !gruppe.visible) continue;
        const { x, y, z } = GLASPLATZ[id];
        gruppe.position.set(x, y + glaslage(f.imGlas).figur, z + GLAS.vorn);
        gruppe.rotation.set(0, 0, 0);
        gruppe.scale.setScalar(1);
        Object.assign(f, VERGESSEN);
        f.modell.zustand(f.imGlas < GLASZEITEN.faellt ? 'faellt' : 'im_glas');
        f.modell.unangreifbar(false);
        f.modell.aktualisieren(dt);
        continue;
      }
      f.imGlas = null;
      gruppe.visible = id === ich ? eigeneZeigen || inHand : o === null ? ebene === 'oben' : ebene === 'oben' ? ebeneVon(o.y) !== 'rohr' : ebeneVon(o.y) === ebene;
      if (!m || !o) { f.modell.aktualisieren(dt); continue; }

      if (f.gehalten && !inHand) { gruppe.scale.setScalar(1); gruppe.rotation.set(0, 0, 0); }
      f.gehalten = inHand;
      if (inHand) f.schwebt = null;
      const reitet = !inHand && tier?.mensch === id ? tier : null, steigt = reitet?.lage === 'steigt';
      const platz = !inHand && sitz?.mensch === id ? sitz.ort : reitet && !steigt ? reitet.ort : null, imAuto = platz !== null;
      if (!steigt) { if (f.aufsprung && imAuto) f.imAuto = true; f.aufsprung = null; }
      if (f.imAuto !== imAuto) {
        const weg = platz ? this.p.setFromMatrixPosition(platz) : this.p.set(o.x, bildhoehe(o), o.z), weit = weg.distanceTo(gruppe.position);
        // Wer hinausgeschleudert wird, fliegt schon von selbst.
        f.satz = !b.frisch && !inHand && m.zustand !== 'geworfen' && weit > SATZ.ab && weit < SATZ.weit ? { von: gruppe.position.clone(), dauer: weit < SATZ.nah ? SATZ.dauer : SATZ.faellt, seit: 0 } : null;
        f.imAuto = imAuto;
        if (!imAuto) gruppe.rotation.set(0, 0, 0);
      }
      const l = eigen && !eigen.gefuehrt ? eigen.figur : m;
      // Das Knacken und die Sabotage kennt nur der Server; die Vorhersage steht dabei bloß still.
      const zustand = l !== m && l.zustand === 'steht' && (m.zustand === 'knackt' || m.zustand === 'sabotiert') ? m.zustand : l.zustand;
      const kurbelt = kurbler === id && zustand === 'knackt' && !inHand && !imAuto && !reitet;
      if (inHand || imAuto) f.kurbelt = 0;
      const hoch = inHand || imAuto ? 0 : this.schluepfe(f, l.schlupf, o, dt);
      if (imAuto) {
        f.dreh = 0; f.geworfen = null; f.schlupf = f.prall = null;
        platz.decompose(gruppe.position, gruppe.quaternion, this.p);
      } else if (reitet) this.springeAuf(f, reitet, dt);
      else if (!inHand) {
        const klebt = this.klebe(f, l.klebt ?? null, o.winkel, dt);
        if (!klebt) this.drehe(f, l.zustand === 'geworfen', o.x - gruppe.position.x, o.z - gruppe.position.z, o.winkel, dt);
        const weg = this.federe(f, dt);
        gruppe.position.set(o.x + weg.x, bildhoehe(o) + hoch, o.z + weg.z);
        this.haenge(f, l.zustand === 'haengt_am_fisch' ? l.taucht?.fisch ?? null : null, o.winkel + f.dreh, b.frisch ? Infinity : dt);
        if (klebt && klebt.seit < HINEIN) gruppe.position.lerp(klebt.von, 1 - klebt.seit / HINEIN);
        if (l.zustand === 'fliegt') schwebe((f.schwebt ??= neueSchwebelage(o.x, gruppe.position.y, o.z, o.winkel)), o.x, gruppe.position.y, o.z, o.winkel, dt);
        else if (f.schwebt) { f.schwebt = null; gruppe.rotation.set(0, 0, 0); }
        if (f.schwebt) legeSich(gruppe, f.schwebt); else gruppe.rotation.y = o.winkel + f.dreh;
        this.trittHeran(f, kurbelt, b.frisch ? Infinity : dt);
        this.staube(f, l.zustand === 'geworfen' && l.amBoden && gruppe.visible ? l.tempo : 0, dt);
      }
      const springt = reitet && steigt ? (f.aufsprung!.seit < RITT.steigt * RITT.duckt ? 'holt_aus' : 'springt') : this.springe(f, dt);

      const netz = f.netzuhr.bild(!inHand && !imAuto && !reitet ? l.netz ?? null : null, dt);
      // In der Hand sagt das Bild, wo sie ist: Die Hand zieht sie auch aus dem Wasser heraus.
      // Erst wenn das Gesicht eintaucht: Wer durch die Luke springt, ist vorher noch in der Luft und hat keine Blase um den Kopf.
      const wo = inHand ? gruppe.position : o, nass = imWasser(wo) && wo.y < WASSERSPIEGEL - GESICHT;
      f.trocken = nass ? 0 : f.trocken + dt;
      const { name, tempo } = haltungAus({ imWasser: nass, trocken: f.trocken, zustand, netz, kurbel: kurbelt ? this.kurbel : null, blatt: l.blatt ? { ...l.blatt, fuesse: o.y } : null, tempo: l.tempo, amBoden: l.amBoden, hoch: hochVon(l), rest: l.liegt ?? SCHLAG.liegen - (f.geworfen ?? 0), klebt: !!l.klebt, schlupf: l.schlupf, sabotage: m.zustand === 'sabotiert' && b.bis.eimer.lage !== 'steht' && !b.bis.streiche.some((s) => s.mensch === id && s.stufe !== 'vorbei') ? { nr: EIMERGRIFF, t: zeit - b.bis.eimer.seit! } : sabotage.get(id) ?? null, takt: m.zustand === 'zappelt' ? taktVon(eigen ? b.neu : b.bis, id) : undefined, tanzt: m.tanzt === undefined ? undefined : Math.max(1e-3, zeit - m.tanzt), imAuto: imAuto && !reitet, ritt: reitet && { lage: reitet.lage, anWand: l.ritt ? l.ritt.nx !== 0 || l.ritt.nz !== 0 : false } });
      if (springt) f.modell.zustand(springt); else f.modell.zustand(name, tempo);
      f.modell.unangreifbar(m.blinkt);
      // Sich selbst hört man auch, wenn die Kamera die eigene Figur gerade nicht zeigt.
      this.geht = (gruppe.visible || id === ich) && !inHand && !imAuto && !reitet ? { x: o.x, y: o.y, z: o.z } : null;
      f.modell.aktualisieren(dt);
      this.geht = null;
      f.schaum = l.zustand === 'schwimmt' && imSchaum(o) ? 0 : f.schaum + dt;
      if (gruppe.visible) this.hauben.setze(gruppe.matrixWorld, f.modell.kopf.ort, f.modell.kopf.breit, f.modell.kopf.hoch, haubenweite(f.schaum));
      if (gruppe.visible) this.farbhauben.setze(gruppe.matrixWorld, f.modell.kopf.ort, f.modell.kopf.breit, f.modell.kopf.hoch, m.bunt ?? null);
      if (gruppe.visible) this.luftblasen.setze({ id, skin: f.skin as SkinId, figur: gruppe.matrixWorld, kopf: f.modell.kopf.ort, drin: nass });

      if (gruppe.visible && !inHand && !imAuto && !reitet && l.gang === null && l.zustand !== 'schwimmt') {
        const p = gruppe.position, wo = ebeneVon(o.y), y = l.amBoden || wo === 'tunnel' ? p.y - hoch : bildhoehe({ x: p.x, y: wo === 'rohr' ? ROHREBENE : wo === 'stadt' ? flaecheUnter(p.x, p.z, o.y + 0.1, STADTFEST)?.y ?? STADTEBENE : flaecheUnter(p.x, p.z, o.y + 0.1, fest)?.y ?? 0, z: p.z });
        // Je höher der Sprung, desto kleiner der Fleck: Daran sieht man, wie weit es hinabgeht.
        this.flecken.push([p.x, y, p.z, 0.8 * Math.max(0.45, 1 - (p.y - y) * 0.16)]);
      }
      if ((gruppe.visible || id === ich) && !inHand && !imAuto && !reitet && l.gang === null && !f.schwebt) this.fuesse.push({ mensch: id, winkel: o.winkel, x: o.x, y: o.y, z: o.z, tempo: l.tempo, blatt: l.blatt ?? null, netz });
    }
    this.hauben.fertig(); this.farbhauben.fertig(); this.luftblasen.fertig();
  }
  entsorgen(): void { this.hauben.entsorgen(); this.farbhauben.entsorgen(); this.luftblasen.entsorgen(); }

  /** Stellt sie genau so hin, ohne dass die Regeln etwas davon wissen. Neigen und Rollen gehen um die Hüfte. */
  private setze(f: Figur, { x, y, z, gier, neigt = 0, rollt = 0, haltung, tempo, gross = 1, lang = 1 }: NonNullable<Fluchtbild['figur']>, sitz: Matrix4 | null, dt: number): void {
    const { gruppe } = f.modell;
    Object.assign(f, VERGESSEN);
    // Wen das Wurmloch zieht, der wird länger und dabei dünner.
    gruppe.scale.set(gross / Math.sqrt(lang), gross * lang, gross / Math.sqrt(lang));
    if (sitz) sitz.decompose(gruppe.position, gruppe.quaternion, this.p);
    else {
      gruppe.rotation.set(neigt, gier, rollt, 'YXZ');
      gruppe.position.set(0, HUEFTE * gross * lang, 0).applyQuaternion(gruppe.quaternion).negate();
      gruppe.position.add(this.p.set(x, y + HUEFTE, z));
      // `order` zu setzen ließe die Winkel stehen und kippte jede geneigte Figur zur falschen Seite; `reorder` behält die Lage.
      gruppe.rotation.reorder('XYZ');
    }
    f.modell.zustand(haltung, tempo);
    f.modell.unangreifbar(false);
    f.modell.aktualisieren(dt);
  }

  private readonly p = new Vector3();
  /**
   * Wer die Kurbel am Damm in den Händen hat. Ansetzen können dort mehrere, aber sie hat nur einen Griff. Man selbst geht vor: Auf dem eigenen Gerät dreht sie sich nach dem eigenen Finger.
   */
  private kurbler({ neu, bis, eigen }: Ablaufbild): MenschId | null {
    if (this.kurbel === null) return null;
    const daran = (s: Sicht): MenschId[] => (s.damm.lage !== 'kurbelt' ? [] : s.menschen.filter((m) => m.zustand === 'knackt' && Math.hypot(m.x - KURBELPLATZ.x, m.z - KURBELPLATZ.z) < KURBELN.nah).map((m) => m.id));
    return (eigen && daran(neu).find((id) => id === neu.ich.mensch)) ?? daran(bis).find((id) => !eigen || id !== neu.ich.mensch) ?? null;
  }
  /** Stellt sie im Bild genau vor die Kurbel, mit dem Gesicht zu ihr, damit ihre Hände den Griff erreichen, und danach wieder dorthin, wo sie nach den Regeln steht. */
  private trittHeran(f: Figur, an: boolean, dt: number): void {
    f.kurbelt = Math.max(0, Math.min(1, f.kurbelt + (an ? dt : -dt) / KURBELN.tritt));
    if (f.kurbelt === 0) return;
    const { position: p, rotation: r } = f.modell.gruppe, u = f.kurbelt * f.kurbelt * (3 - 2 * f.kurbelt);
    p.x += (KURBELPLATZ.x - p.x) * u; p.z += (KURBELPLATZ.z - p.z) * u;
    r.y -= Math.atan2(Math.sin(r.y), Math.cos(r.y)) * u;
  }
  /** Rückt sie im Bild so an den Fisch, dass ihre Hand an seiner Flosse ist. In den Regeln sind beide an derselben Stelle, und jeder Fisch hat seine Flosse woanders. */
  private haenge(f: Figur, nr: number | null, winkel: number, dt: number): void {
    if (nr !== null) f.fisch = { nr, u: f.fisch?.nr === nr ? f.fisch.u : 0 };
    if (!f.fisch) return;
    f.fisch.u = Math.max(0, Math.min(1, f.fisch.u + (nr === null ? -dt : dt) / GREIFT));
    if (f.fisch.u === 0 && nr === null) { f.fisch = null; return; }
    const [x, y, z] = FISCHGRIFF[f.fisch.nr]!, u = f.fisch.u * f.fisch.u * (3 - 2 * f.fisch.u);
    // Geht es steil hinauf, kippt die Flosse mit dem Fisch um dessen Mitte.
    const steil = this.fischsteil(f.fisch.nr), c = Math.cos(steil), s = Math.sin(steil), gross = FISCHBAU[f.fisch.nr]!.gross ?? 1;
    f.modell.gruppe.position.addScaledVector(this.p.set(x * gross - FLOSSENGRIFF.x, TAUCHEN.mitte + (y * c + z * s) * gross - FLOSSENGRIFF.y, (z * c - y * s) * gross - FLOSSENGRIFF.z).applyAxisAngle(OBEN, winkel), u);
  }
  /** Erst holt er aus, während sie sich duckt, dann geht es im Bogen auf ihren Rücken. In den Regeln läuft dasselbe geradeaus. */
  private springeAuf(f: Figur, { ort, rest }: Tiersitz, dt: number): void {
    const { gruppe } = f.modell, a = (f.aufsprung ??= { von: gruppe.position.clone(), seit: Math.max(0, RITT.steigt - rest) }), ziel = this.p.setFromMatrixPosition(ort);
    a.seit += dt;
    const u = Math.max(0, Math.min(1, (a.seit / RITT.steigt - RITT.duckt) / (1 - RITT.duckt))), gier = Math.atan2(ziel.x - a.von.x, ziel.z - a.von.z);
    Object.assign(f, { dreh: 0, geworfen: null, schlupf: null, prall: null, satz: null });
    gruppe.position.lerpVectors(a.von, ziel, u);
    gruppe.position.y += AUFSPRUNG * 4 * u * (1 - u);
    // Im Flug dreht er sich in ihre Richtung: Er landet mit dem Gesicht nach vorn.
    this.dreht.setFromAxisAngle(OBEN, gier);
    gruppe.quaternion.setFromRotationMatrix(ort).slerp(this.dreht, 1 - u * u * (3 - 2 * u));
  }
  private readonly dreht = new Quaternion();
  /** Legt über den Ort, an dem sie nach den Regeln schon ist, den Bogen dorthin. Gibt die Haltung dafür zurück; kurz vor dem Ziel gilt wieder die eigene. */
  private springe(f: Figur, dt: number): MenschZustandsname | null {
    const s = f.satz, p = f.modell.gruppe.position;
    if (!s) return null;
    s.seit += dt;
    const u = s.seit / s.dauer;
    if (u >= 1) { f.satz = null; return null; }
    p.lerpVectors(s.von, this.p.copy(p), u);
    p.y += SATZ.hoch * 4 * u * (1 - u);
    return u > 0.6 ? null : s.dauer === SATZ.faellt ? 'faellt' : 'springt';
  }

  /** Wie weit sie gerade neben dem steht, was die Regeln sagen, weil sie von einer Wand abprallt. */
  private federe(f: Figur, dt: number): Punkt {
    const p = f.prall;
    if (!p) return HIER;
    p.seit += dt;
    if (p.seit >= ABPRALL.dauer) { f.prall = null; return HIER; }
    const weit = ABPRALL.weit * p.wucht * Math.sin(Math.PI * Math.sqrt(p.seit / ABPRALL.dauer));
    return { x: p.hin.x * weit, z: p.hin.z * weit };
  }
  /** An der Wand schaut er in den Raum: Er flog rücklings hinein, also dreht sich dabei nichts, auch wenn der Kern den Blick umstellt. */
  private klebe(f: Figur, halt: Wandhalt | null, winkel: number, dt: number): Figur['klebt'] {
    if (!halt) return f.klebt = null;
    const { position, rotation } = f.modell.gruppe;
    if (f.klebt) f.klebt.seit += dt; else { f.klebt = { von: position.clone(), seit: dt }; f.dreh = Math.atan2(Math.sin(rotation.y - winkel), Math.cos(rotation.y - winkel)); }
    f.dreh *= Math.exp(-DREHRATE * 2 * dt);
    f.prall = null;
    f.geworfen = (f.geworfen ?? 0) + dt;
    return f.klebt;
  }
  private staube(f: Figur, tempo: number, dt: number): void {
    if (tempo < STAUBT.ab) { f.staubt = 0; return; }
    f.staubt += dt;
    if (f.staubt < STAUBT.takt) return;
    f.staubt = 0;
    const { x, y, z } = f.modell.gruppe.position;
    this.rutscher.push({ ort: { x, y, z }, tempo });
  }

  /** Merkt sich, seit wann, und liefert, wie hoch über dem Boden sie dabei ist. */
  private schluepfe(f: Figur, s: Pick<Schlupf, 'ding' | 'raus'> | null, ort: Punkt, dt: number): number {
    if (!s) { f.schlupf = null; return 0; }
    if (f.schlupf?.ding === s.ding && f.schlupf.raus === s.raus) f.schlupf.seit += dt;
    else { f.schlupf = { ding: s.ding, raus: s.raus, seit: 0 }; this.beiSchlupf?.(s.ding, s.raus, ort); }
    return hub(weiseVon(s.ding), f.schlupf.seit);
  }

  /** `dx`, `dz`: Weg seit dem letzten Bild. */
  private drehe(f: Figur, geworfen: boolean, dx: number, dz: number, winkel: number, dt: number): void {
    f.geworfen = geworfen ? (f.geworfen ?? 0) + dt : null;
    let ziel = 0;
    if (geworfen) {
      ziel = f.dreh;
      const weit = Math.hypot(dx, dz);
      // Mehr als einen Meter in einem Bild fliegt niemand: Dann wurde die Figur umgesetzt.
      if (weit > 0.02 && weit < 1) { const w = Math.atan2(-dx, -dz) - winkel; ziel = f.dreh + Math.atan2(Math.sin(w - f.dreh), Math.cos(w - f.dreh)); }
    }
    f.dreh += (ziel - f.dreh) * (1 - Math.exp(-DREHRATE * dt));
    if (!geworfen) f.dreh = Math.atan2(Math.sin(f.dreh), Math.cos(f.dreh));
  }
}

const hochVon = (l: MenschSicht | { hochzug: { von: { y: number }; nach: { y: number } } | null }): number =>
  'hochzug' in l && l.hochzug ? l.hochzug.nach.y - l.hochzug.von.y : 0;
