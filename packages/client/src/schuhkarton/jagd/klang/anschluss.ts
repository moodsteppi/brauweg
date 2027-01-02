/**
 * Hängt den Klang an eine Runde Fangjagd. Mehr braucht die Szene nicht:
 *
 *     const weg = verbindeJagdKlang(netz, rolle, { ohr: () => ({ x, y, z, blick }) }); // Kamera, jedes Mal frisch
 *     weg();                                                                            // beim Verlassen
 *
 * Das Pult leiht `SchuhkartonKlang.beiPult`: Regler, Wecken nach der ersten Berührung, Hintergrund und Plattformmusik
 * stehen damit an einer Stelle, und das Pult kommt und geht, ohne dass dieser Anschluss davon etwas merkt.
 *
 * Alles Hörbare steht in der Sicht dieses Geräts; mehr als sein Bildschirm darf auch der Lautsprecher nicht verraten.
 */
import { festmacher, KARTON, KREATURPLATZ, MASCHINEN, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { imWasser } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import { richtungsWinkel } from '@brauweg/schuhkarton-kern/jagd/krach';
import { aliensIn } from '@brauweg/schuhkarton-kern/jagd/tun';
import { ebeneX, NETZMITTE } from '@brauweg/schuhkarton-kern/jagd/lasernetz';
import type { EreignisSicht, MenschId, MenschSicht, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WURF } from '@brauweg/schuhkarton-kern/jagd/werte';
import { SchuhkartonKlang, type Pult } from '../../klang';
import { pflichtFuer } from '../oberflaeche/aliens';
import { CHURRO } from '../oberflaeche/lage';
import { klangJagd, type JagdKlang, type JagdLage, type Klangmelder } from '../klang';
import { bodenAus, landestaerke } from './bildklang';
import { Bildtakt, wartetAufsBild } from './bildtakt';
import { leiheInkursion, type Inkursionsmelder } from './inkursionsklang';
import type { Klangname } from './rezepte';
import type { Ohr, Ort } from './richtung';
import { leiheSpur } from './spur';
import { leiheLied, type Tanzlage } from './tanzklang';
import { untergrundBei } from './untergrund';

/** So oft wird nachgesehen (ms). Der Server schickt höchstens 20 Sichten je Sekunde. */
const TAKT_MS = 50;
/** Abstand der Hand in der Ebene (m): Ab `nah` ist die Gefahr voll da, ab `fern` keine mehr. */
const HAND = { nah: 1.5, fern: 8 } as const;

/** So weit weg (m) klingt für das Alien jeder Lärm. */
const LAERM_WEIT = 9;

/** Mitten im Schuhkarton: Dort landet, wen die Hand hineinsteckt. */
const KARTONORT: Ort = { x: (KARTON.x0 + KARTON.x1) / 2, y: 0, z: (KARTON.z0 + KARTON.z1) / 2 };
/** So lange klingt `panne_kessel` allein (s). */
const KESSELBEGINN = 1.4;
/** Und so lange der Vorspann im Fernseher (s). Danach redet er von der Bank her weiter, bis ihn jemand ausmacht. Genauso der Motor in der Garage. */
const FILMBEGINN = 1.2, MOTORBEGINN = 1.6, FERNSEHER: Ort = { x: MASCHINEN.fernseher.x, y: MASCHINEN.fernseher.y + 2, z: MASCHINEN.fernseher.vorn };

/** Langsamer (m/s) schnurrt der Flitzer nicht. */
const ROLLT = 0.6;

/** So hoch (m) über den Füßen kommt das Lied her: Er pfeift es selbst. */
const KOPFHOCH = 0.8;
/** Tanzen mehrere, führt einer. Ein anderer übernimmt erst, wenn er so viel näher ist: Sonst spränge das Lied zwischen zweien hin und her. */
const FUEHRT = 1.3;

const eigene = (s: Sicht): MenschSicht | undefined => s.menschen.find((m) => m.id === s.ich.mensch);

/** Für Menschen zählt die eigene Figur, für das Alien die nächste, die es sieht. Im Schuhkarton greift die Hand niemanden, dort ist es ruhig. */
export function lageAus(s: Sicht): JagdLage {
  const ich = eigene(s), drin = new Set(s.stand.filter((m) => m.lage === 'karton').map((m) => m.id));
  // Vor zwei Aliens zittert ein Mensch wie vor dem näheren; ein Alien hört seine eigene Jagd.
  const haende = s.ich.rolle === 'alien' ? [s.alien] : aliensIn(s);
  const gejagt = (s.ich.rolle === 'alien' ? s.menschen : ich ? [ich] : []).filter((m) => !drin.has(m.id));
  const weit = Math.min(...gejagt.flatMap((m) => haende.map(({ hand }) => Math.hypot(m.x - hand.x, m.z - hand.z))));
  return {
    naehe: Math.min(1, Math.max(0, (HAND.fern - weit) / (HAND.fern - HAND.nah))),
    // Am Anfang sitzen alle darin, ohne dass etwas passiert ist: Gefangen ist erst, wen die Hand hineingesteckt hat.
    gefangen: s.stand.filter((m) => m.lage === 'karton' && m.faenge > 0).length,
    endspurt: s.uhr.phase === 'endspurt' || s.uhr.phase === 'verlaengerung',
  };
}

/** Ist man selbst im großen Aquarium? Das Alien nie: Nur seine Hand ist darin. */
export const unterWasser = (s: Sicht): boolean => { const ich = eigene(s); return ich !== undefined && imWasser(ich); };

/** Der Ort zu Vorfällen, die selbst keinen nennen. */
export function ortZu(e: EreignisSicht, s: Sicht | null): Ort | undefined {
  if (!s) return undefined;
  // Von einem Lärm weiß das Alien nur, in welcher Himmelsrichtung er war: Von dort soll er kommen, gleich wie weit es wirklich ist.
  if (e.art === 'laerm') { const w = richtungsWinkel(e.richtung), { hand } = s.alien; return { x: hand.x + Math.sin(w) * LAERM_WEIT, y: 0, z: hand.z + Math.cos(w) * LAERM_WEIT }; }
  return e.art === 'imKarton' ? KARTONORT : e.art === 'kreaturDaheim' ? KREATURPLATZ : undefined;
}

/** Läuft seine Kreatur frei herum, hört das Alien nur noch sie: Kein Schritt, kein Schloss und keine Maschine dringt zu ihm durch. */
export const hoertNurSie = (s: Sicht | null): boolean => s !== null && s.ich.rolle === 'alien' && s.nurKreatur;
/** Diese Vorfälle machen Menschen, oder das Haus macht sie. Alles andere tut es selbst, oder es ist eine Meldung. */
const VON_MENSCHEN: ReadonlySet<EreignisSicht['art']> = new Set<EreignisSicht['art']>([
  'sprung', 'schlupf', 'durchgang', 'angesetzt', 'ausgangOffen', 'werkzeug', 'knackZug', 'riegel', 'schluessel', 'bekleckst', 'einsteigen', 'aussteigen', 'rumms', 'terrariumLaerm', 'laerm', 'scheppern', 'krach', 'streich',
  'aufgestemmt', 'platsch', 'wasserhaut', 'fisch', 'stromschlag', 'gegossen', 'post', 'blatt', 'eimerKippt', 'eimerKnallt', 'eimerWinde',
]);
export const dringtDurch = (e: EreignisSicht, s: Sicht | null): boolean => !hoertNurSie(s) || !(VON_MENSCHEN.has(e.art) || (e.art === 'landung' && e.wucht === undefined) || (e.art === 'dach' && e.mensch !== null));
/** Aus dem Bild hört es dann nur noch, was es selbst in der Hand hat: das Einmachglas und dessen Deckel. */
const SEINS = /^(glas_rein|deckel_)/;

/** Zu wessen Tanz das Lied gerade gehört: zum eigenen, sonst zum nächsten. Wer führt, führt, solange kein anderer deutlich näher ist. */
export function vortaenzer(s: Sicht, ohr: Ohr | undefined, bisher: MenschId | null): MenschSicht | null {
  let wer: MenschSicht | null = null, weit = Infinity;
  for (const m of s.menschen) {
    if (m.tanzt === undefined) continue;
    if (m.id === s.ich.mensch) return m;
    const d = (ohr ? Math.hypot(m.x - ohr.x, m.y - ohr.y, m.z - ohr.z) : 0) / (m.id === bisher ? FUEHRT : 1);
    if (d < weit) { weit = d; wer = m; }
  }
  return wer;
}

/** Ab diesem Tempo (m/s) hört man ihre Füßchen. */
const TRIPPELT = 0.8;
/** Mitten im Lasernetz, und so weit (m) davon summt es noch. */
const NETZORT = { x: ebeneX(2), y: 0.9, z: NETZMITTE }, SUMMT_BIS = 7;
/** Was gerade andauert. Jedes Bild gerufen, reihen sich die Klänge von selbst aneinander. */
export function dauerklaenge(s: Sicht, vorher: Sicht | null): { name: Klangname; ort: Ort }[] {
  const rufe: { name: Klangname; ort: Ort }[] = [];
  // Mit jemandem auf dem Rücken trippelt sie ohne Pause, und ihre Flügel hört man auch: Leise ist sie nie, auch für das Alien nicht.
  const reiter = s.menschen.find((m) => m.ritt), lage = reiter?.ritt?.lage;
  if (reiter && lage === 'segelt') rufe.push({ name: 'kreatur_fluegel', ort: reiter });
  else if (reiter && reiter.tempo > TRIPPELT) rufe.push({ name: lage === 'wand' || lage === 'kante' ? 'kreatur_klettert' : 'kreatur_trippelt', ort: reiter });
  if (hoertNurSie(s)) return rufe;
  // Den Anfang macht das Ereignis, und der pfeift eine Weile allein.
  const kessel = s.alien.pannen.find((p) => p.spiel === 'kessel');
  if (kessel && s.zeit - kessel.seit > KESSELBEGINN) rufe.push({ name: 'kessel_pfeift', ort: STATIONEN.kessel });
  const film = s.alien.pannen.find((p) => p.spiel === 'fernseher');
  if (film && s.zeit - film.seit > FILMBEGINN) rufe.push({ name: 'fernseher_laeuft', ort: FERNSEHER });
  const motor = s.alien.pannen.find((p) => p.spiel === 'motor');
  if (motor && s.zeit - motor.seit > MOTORBEGINN) rufe.push({ name: 'motor_laeuft', ort: { x: MASCHINEN.motor.x, y: MASCHINEN.motor.oben, z: MASCHINEN.motor.z } });
  // Das Netz summt, solange man selbst in der Nähe ist. Wer es nur von oben sieht, hört davon nichts.
  const nah = s.menschen.find((m) => m.id === s.ich.mensch);
  if (nah && Math.abs(nah.y) < 1 && Math.hypot(nah.x - NETZORT.x, nah.z - NETZORT.z) < SUMMT_BIS) rufe.push({ name: 'netz_summt', ort: NETZORT });
  // Die eigene Luftblase. Die der anderen hört man nicht.
  if (nah && unterWasser(s)) rufe.push({ name: 'wasser_blubbert', ort: nah });
  const auto = s.flitzer;
  if (auto?.lage === 'faehrt' && auto.tempo > ROLLT) rufe.push({ name: 'flitzer_faehrt', ort: auto });
  for (const m of s.menschen) if (m.zustand === 'fliegt') rufe.push({ name: 'flug_wind', ort: m });
  for (const m of s.menschen) {
    if (m.zustand === 'knackt') rufe.push({ name: 'nesteln', ort: m });
    const eben = vorher?.menschen.find((v) => v.id === m.id);
    if (m.zappeln > (eben?.zappeln ?? m.zappeln)) rufe.push({ name: 'zappeln', ort: m });
    // Er drückt sich hoch: Dann liegt er kürzer, als die Zeit allein es machte.
    if (vorher && eben && m.liegt && (eben.liegt ?? 0) - m.liegt > s.zeit - vorher.zeit + WURF.aufrappeln.je / 2) rufe.push({ name: 'zappeln', ort: m });
  }
  return rufe;
}

/**
 * Menschen hören aus der Kamera, das Alien aus dem Boden unter seiner Hand: Von dort misst der Kern, was es hört. Seine Kamera steht
 * hochkant über 60 m weit weg, und von da läge jedes Geräusch in derselben Richtung; dabei ist die Richtung die Spur.
 */
export function ohrAus(s: Sicht, kamera?: Ohr): Ohr | undefined {
  const blick = kamera?.blick ?? { x: 0, z: -1 };
  if (s.ich.rolle === 'alien') return { x: s.alien.hand.x, y: 0, z: s.alien.hand.z, blick };
  const ich = eigene(s);
  return kamera ?? (ich && { x: ich.x, y: ich.y, z: ich.z, blick });
}

export interface Jagdquelle {
  beiEreignis(f: (e: EreignisSicht) => void): () => void;
  /** Meldet jeden Fuß, den das Alien im Bild aufsetzt. Fehlt, wo es kein Bild gibt. */
  beiAlienschritt?(f: (ort: Ort, staerke: number) => void): () => void;
  /** Alles andere, was am Bild hängt: Schritte und Griffe der Menschen, die Sabotagefilme. */
  beiKlang?(f: Klangmelder): () => void;
  /** Meldet je Bild, wie weit die Inkursion am kleinen Planeten ist. */
  beiInkursion?(f: Inkursionsmelder): () => void;
  /** Meldet je Bild, welche Uhrzeit des Servers gerade zu sehen ist. Fehlt sie, klingt jeder Vorfall sofort. */
  beiBild?(f: (zeit: number) => void): () => void;
  readonly ablauf: { readonly sicht: Sicht | null };
}
export interface Anschlusswahl {
  /** Die Kamera. Ohne sie hört man aus der eigenen Figur mit Blick zur Rückwand. */
  ohr?: () => Ohr | undefined;
  /** Nur für Probe und Test. */
  geraet?: Pick<SchuhkartonKlang, 'start' | 'beiPult' | 'entsorgen'>;
}

/** Läuft, solange die Spielfläche steht. Der Rückgabewert räumt alles auf. */
export function verbindeJagdKlang(netz: Jagdquelle, rolle: Rolle, wahl: Anschlusswahl = {}): () => void {
  const geraet = wahl.geraet ?? new SchuhkartonKlang({ sicht: rolle });
  let pult: Pult | null = null, klang: JagdKlang | null = null, vorher: Sicht | null = null;
  const spur = leiheSpur(), lied = leiheLied(), welten = leiheInkursion(), fest = festmacher();
  /** Welche Zeit des Servers zuletzt zu sehen war und wann (s). */
  let bild: { zeit: number; um: number } | null = null, fuehrt: MenschId | null = null;
  const gib = (e: EreignisSicht, ort?: Ort): void => {
    if (!dringtDurch(e, netz.ablauf.sicht)) return;
    klang?.ereignis(e, ort);
    const s = netz.ablauf.sicht;
    // Wer geflogen kommt, landet nicht auf den Füßen.
    if (e.art === 'landung' && e.wucht === undefined && s) klang?.klinge(`schritt_${untergrundBei(e, bodenAus(s, fest(s)))}`, e, landestaerke(e.hoehe));
    // Jeder Treffer hintereinander klingt einen Schritt höher, ein ganz genauer mit der Quinte dazu.
    if ((e.art === 'blatt' && e.was === 'schnellt') || (e.art === 'netz' && e.was === 'huscht')) for (const halbton of e.genau ? [0, 7] : [0]) klang?.klinge('knack_gut', e, 0.9, 2 ** ((2 * Math.min(e.folge - 1, 6) + halbton) / 12));
  };
  const takt = new Bildtakt<{ e: EreignisSicht; ort?: Ort }>(({ e, ort }) => gib(e, ort));
  const neu = (): void => { klang?.entsorgen(); klang = pult && klangJagd(pult, { rolle, spur: spur.da, lied: lied.da, baender: welten.da }); };
  const abPult = geraet.beiPult((p) => {
    pult = p;
    neu();
    return () => { klang?.entsorgen(); klang = null; pult = null; };
  });
  /** Das Lied läuft nach derselben Uhr wie die Figur im Bild, sonst tanzte er daneben. Nach der Runde, auf dem Treppchen, bleibt es still. */
  const tanz = (s: Sicht, ohr: Ohr | undefined): Tanzlage | 'aus' | null => {
    if (s.uhr.phase === 'ende') { fuehrt = null; return null; }
    const jetzt = performance.now() / 1000;
    const wer = hoertNurSie(s) ? null : vortaenzer(s, ohr, fuehrt), vorher = fuehrt;
    fuehrt = wer?.id ?? null;
    // Aus dem Blick ist nicht zu Ende getanzt: Dann verklingt es bloß, und der Schlusston wäre eine falsche Nachricht.
    if (!wer) return !hoertNurSie(s) && s.menschen.some((m) => m.id === vorher) ? 'aus' : null;
    const seit = (bild ? bild.zeit + jetzt - bild.um : s.zeit) - wer.tanzt!;
    return { seit, ort: wer.id === s.ich.mensch ? undefined : { x: wer.x, y: wer.y + KOPFHOCH, z: wer.z } };
  };
  const sieh = (): void => {
    const s = netz.ablauf.sicht;
    if (!s) return;
    // Die Uhr springt zurück: eine neue Runde. Ihre Musik darf wieder spielen.
    if (vorher && s.takt < vorher.takt) { neu(); vorher = bild = fuehrt = null; takt.leeren(); }
    klang?.sicht({ zeit: s.zeit, streiche: s.streiche, alien: { pflicht: pflichtFuer(s) } });
    takt.spaetestens(s.zeit);
    // Schon am Anfang der Runde rechnen, nicht erst beim ersten Schritt.
    if (klang && s.sitze.some((z) => z.skin === CHURRO)) lied.da();
    const ohr = ohrAus(s, wahl.ohr?.());
    if (s.uhr.phase !== 'ende') {
      klang?.lage({ ...lageAus(s), ohr, unterWasser: unterWasser(s) });
      for (const r of dauerklaenge(s, vorher)) klang?.ereignis(r.name, r.ort);
    }
    klang?.tanz(tanz(s, ohr));
    vorher = s;
  };
  geraet.start();
  sieh();
  const abNetz = netz.beiEreignis((e) => {
    // Erst die Sicht, mit der das Ereignis kam: Sie sagt, ob das Alien noch im Zimmer ist.
    sieh();
    const s = netz.ablauf.sicht, ort = ortZu(e, s);
    if (netz.beiBild && s && wartetAufsBild(e, { rolle, ich: s.ich.mensch })) takt.nimm(e.um, { e, ort });
    else gib(e, ort);
  });
  const abBild = netz.beiBild?.((zeit) => { bild = { zeit, um: performance.now() / 1000 }; takt.bild(zeit); });
  const abKlang = netz.beiKlang?.((...k) => { if (!hoertNurSie(netz.ablauf.sicht) || SEINS.test(k[0])) klang?.klinge(...k); });
  const abWelten = netz.beiInkursion?.((...i) => klang?.inkursion(...i));
  const abSchritt = netz.beiAlienschritt?.((ort, staerke) => klang?.schritt(ort, staerke));
  const uhr = setInterval(sieh, TAKT_MS);
  return () => { clearInterval(uhr); abNetz(); abSchritt?.(); abBild?.(); abKlang?.(); abWelten?.(); abPult(); geraet.entsorgen(); spur.zurueck(); lied.zurueck(); welten.zurueck(); };
}
