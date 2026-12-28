/**
 * Schaukasten von BroLegends.
 *
 * Zeichnet die ECHTEN Tafeln — Draft (`Auswahl`), Händler (`Magie.tsx`) und Übersicht (`Uebersicht.tsx`) — mit einem
 * erfundenen Pinguin, ohne 3D-Spiel, ohne Server und ohne Anmeldung. Entstanden für Toms Wunsch, „die Designs"
 * zu sehen, ohne erst eine Runde zu spielen (14.12.2026); auch gut, um die bestellten Bilder zu prüfen.
 *
 * Aufruf in der Entwicklung: `npm run dev:client`, dann
 * http://localhost:5173/brolegends-schaukasten.html?fall=haendler&breit=1
 *
 *   fall    draft (Vorgabe) · ult · haendler · ring · tab · spiel · lauf · blick · karte · aussen · turm
 *           tab: die Übersicht auf Tab, mit freiem Ult-Platz (Draft unten) und Zahlen für den Vergleich
 *           start: das Startbild (Menü) · laden: das Ladebild · ende / niederlage: das Endbild mit allen Zahlen
 *           ring: Händler mit vier Meisterstücken in der Tasche, der Ring der Macht gewählt (neunte Runde)
 *           spiel: das Spielbild mit der Leiste 1 bis 4 und dem Engel-Fenster (mit 3D-Bühne)
 *           lauf: zwei Dunkel-Bots kämpfen in der Mitte, mit vollen Meisterstücken — zum Ansehen der Effekte
 *           blick: das Spielbild an der Stelle x, z (Vorgabe: am äußeren Turm der engen Lane), die Welt läuft
 *           karte: die ganze Karte von oben, ohne Nebel (neue Karte, 14.12.2026)
 *           aussen: ein Außendschungel von oben, der Streifen zwischen Lane und Rand (19.12.2026); `rand=-1` zeigt
 *             den bei x < 0, sonst den bei x > 0. Von innen: `fall=blick&x=31&z=-22`
 *           turm: ein Eisturm aus der Nähe; `kaputt=1` zeigt ihn gefallen
 *           wirkt: die Wirkzeit (18.12.2026) — Tom holt zu `was=<Fähigkeit>` aus, angehalten bei `stand=<0–1>`
 *             (Vorgabe 0,6); `stand=lauf` lässt den Wurf in Echtzeit ablaufen und setzt ihn immer wieder neu an.
 *             `seite=1` zeigt dasselbe von der anderen Seite: als Gegner, mit der roten Ansage. `d=<m>` ist der
 *             Abstand zum Gegner, `sturz=<0–1>` zeigt beim Meteor den Fall nach dem Ausholen.
 *   breit   1 = Rechner-Ansicht (Maus und Tastatur), sonst Handy
 *   voll    1 = `spiel` im Ernstfall: alle Zustände und Stärkungen, freie Punkte, Wachposten, Gegner mit voller Tasche
 *   engel   0 = `spiel` ohne Engelruf · tot 1 = `spiel`, während man auf die Rückkehr wartet
 *   busch   1 = `spiel` im Busch, vom Gegner ungesehen: die eigene Marke „Versteckt"
 *   bunt    1 = `spiel` mit fünf verschiedenen Elementen: der eigene Elementzähler in voller Breite
 *   vier    1 = `spiel` zwei gegen zwei (zwei Zeilen in der Gegnerkarte)
 *   handy   1 = tut so, als hätte das Gerät keine feine Maus. Ob Handy oder Rechner entscheidet das Gerät
 *           (rechner.ts), nicht die Breite — am Rechner sähe man das Handy im Querformat sonst nie
 *   sprache de oder en (Vorgabe: was das Gerät spricht)
 *   x, z    Ort für `blick` (fx, fz: Ort des Gegners, etwa unter dem Turm), `vor=<s>` lässt die Welt vorher so lange
 *           laufen, `tempo` ist der Zeitraffer (Vorgabe 4); `turm=<0–7>` wählt den Turm für `turm`
 *   einfach 1 = `karte` und `turm` mit dem alten, nur gemalten Boden (wie auf schwachen Geräten)
 *
 * Ein Tipp kauft und wählt nichts.
 */

import { StrictMode, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { NeutralToneMapping } from 'three';

import '../../styles.css';
import { setzeSprachwahl, t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { istSprache } from '../../i18n/sprachen';
import { Auswahl } from '../../minispiele/brolegends/Auswahl';
import { Haendler } from '../../minispiele/brolegends/Magie';
import { Uebersicht } from '../../minispiele/brolegends/Uebersicht';
import { Endbild, Ladebild } from '../../minispiele/brolegends/Bildschirme';
import { BroLegends } from '../../screens/BroLegends';
import { Allein } from '../../minispiele/brolegends/Allein';
import { type Reiter, Regelwerk } from '../../minispiele/brolegends/Regelwerk';
import { Spielbild, type Steuerung } from '../../minispiele/brolegends/Spielbild';
import stil from '../../minispiele/brolegends/brolegends.module.css';
import { gegenstandNr } from '../../minispiele/brolegends/kern/laden';
import { rechneSicht } from '../../minispiele/brolegends/kern/blick';
import { AUTOANGRIFFE, autoNr, autoPer } from '../../minispiele/brolegends/kern/autoangriff';
import { istBegleiterTyp } from '../../minispiele/brolegends/kern/begleiter';
import { type Element, VORRAT } from '../../minispiele/brolegends/kern/elemente';
import { PLATZ_ULT, faehigkeitPer } from '../../minispiele/brolegends/kern/faehigkeiten';
import { BUESCHE, laneX } from '../../minispiele/brolegends/kern/karte';
import { botSchritt, neuerBot } from '../../minispiele/brolegends/kern/bot';
import { type Welt, type Zielangabe, erzeugeWelt, schritt, spuleWirkzeit, startOrt, wirke } from '../../minispiele/brolegends/kern/welt';
import { Bauten, Monsterschar } from '../../minispiele/brolegends/buehne/Einheiten';
import { Grund } from '../../minispiele/brolegends/buehne/Grund';
import { Himmel, Licht } from '../../minispiele/brolegends/buehne/Himmel';
import { Kulisse } from '../../minispiele/brolegends/buehne/Kulisse';
import { Vasallen } from '../../minispiele/brolegends/buehne/Vasallen';

const suche = new URLSearchParams(location.search);
const fall = suche.get('fall') ?? 'draft';
const sprache = suche.get('sprache');
if (istSprache(sprache)) setzeSprachwahl(sprache);
const breit = suche.get('breit') === '1';
const voll = suche.get('voll') === '1';
if (suche.get('handy') === '1') {
  const echt = window.matchMedia.bind(window);
  // „not all" trifft nie zu: Die Frage nach der feinen Maus bekommt so auf jedem Gerät ein Nein.
  window.matchMedia = (frage) => echt(frage.includes('pointer: fine') ? 'not all' : frage);
}
const nichts = (): void => undefined;
/** `fall=wirkt`: von welchem Sitz aus geschaut wird (0 = der Werfer, 1 = sein Gegner). */
const seite = suche.get('seite') === '1' ? 1 : 0;

/** `fall=auto` und `fall=null`: welcher Auto-Angriff zu sehen ist (`was=eis` … `dunkel`). */
const wasAuto = autoPer(autoNr((suche.get('was') ?? 'eis') as Element)) ?? 'eis';
// `fall=startwahl` zeigt die Wahl vor dem Kampf: Dort hat noch niemand einen Auto-Angriff, und die Welt steht.
const w = erzeugeWelt(Number(suche.get('saat') ?? 11), [
  { name: 'Tom', figur: 'basis', bot: false, ...(fall === 'startwahl' ? {} : { auto: fall === 'auto' || fall === 'null' ? wasAuto : ('eis' as Element) }) },
  { name: 'Bot', figur: 'basis', bot: true, ...(fall === 'startwahl' ? {} : { auto: 'feuer' as Element }) },
  ...(suche.get('vier') === '1'
    ? [
        { name: 'Robin', figur: 'basis', bot: true, auto: 'erde' as Element },
        { name: 'Frostbart', figur: 'basis', bot: true, auto: 'dunkel' as Element },
      ]
    : []),
]);
const h = w.helden[0]!;
const start = startOrt(h.sitz);
h.x = start.x;
h.z = start.z;
h.stufe = fall === 'startwahl' || fall === 'null' || fall === 'auto' ? 0 : 9;
// `fall=startwahl&frist=1`: wie online, mit laufender Frist.
if (fall === 'startwahl' && suche.get('frist') === '1') w.startUhr = 14;
h.muenzen = 2350;
const tasche = (ids: string[]): number[] => [...ids.map(gegenstandNr), -1, -1, -1, -1, -1, -1].slice(0, h.tasche.length);

if (fall === 'draft' || fall === 'ult') {
  h.kit = ['schneeball', 'frostschock', '', ''];
  h.rang = [2, 1, 0, 0];
  h.punkte = 1;
} else if (fall === 'auto' || fall === 'null') {
  // Stufe 0 auf der Lane: nur der Auto-Angriff, der Gegner steht in Reichweite und hält still.
  const b = w.helden[1]!;
  for (const t of w.tuerme) t.tot = true;
  h.x = 0;
  h.z = -6;
  b.x = AUTOANGRIFFE[wasAuto].nah ? 1.6 : 3.4;
  b.z = AUTOANGRIFFE[wasAuto].nah ? -4.6 : -2.2;
  b.hp = b.maxHp = 9000;
  b.angriffUhr = 9999;
  h.eingabe.zielId = fall === 'auto' ? b.id : 0;
  h.muenzen = 0;
} else if (fall === 'begleiter') {
  // Begleiter im Kampf: `was=wurzelbrut` (Vorgabe), `moewen` oder `schneemann` — der Gegner steht in der Nähe.
  const b = w.helden[1]!;
  for (const t of w.tuerme) t.tot = true;
  const was = suche.get('was') ?? 'wurzelbrut';
  h.x = 0;
  h.z = -6;
  b.x = 2.4;
  b.z = -2.2;
  b.hp = b.maxHp = 9000;
  b.angriffUhr = 9999;
  h.angriffUhr = 9999;
  h.muenzen = 0;
  const kit = [...h.kit];
  kit[was === 'schneemann' ? 2 : 1] = was;
  h.kit = kit;
  h.rang[was === 'schneemann' ? 2 : 1] = 1;
} else if (fall === 'haendler') {
  h.kit = ['schneeball', 'frostschock', 'eisloch', 'meteor'];
  h.rang = [3, 2, 1, 1];
  h.tasche = tasche(['zauberbuch', 'eisenstiefel']);
} else if (fall === 'lauf') {
  // Beide in der Mitte, Stufe 9, alle vier Dunkel-Fähigkeiten und vier Meisterstücke mit Auslöser.
  for (const x of w.helden) {
    x.kit = ['seelenstrahl', 'fluch', 'schattenschritt', 'seelenernte'];
    x.rang = [3, 2, 2, 1];
    x.stufe = 9;
    x.tasche = tasche(['ring', 'riesenmorgenstern', 'frostzepter', 'wildherz']);
    x.x = 0;
    x.z = x.team === 0 ? 4 : -4;
  }
} else if (fall === 'blick') {
  // Am äußeren Turm der Lane, die in der eigenen Hälfte eng am Dschungel läuft — der Gegner weit weg.
  h.kit = ['seelenstrahl', 'fluch', 'schattenschritt', 'seelenernte'];
  h.rang = [3, 2, 2, 1];
  h.x = Number(suche.get('x') ?? 12);
  h.z = Number(suche.get('z') ?? -17);
  const b = w.helden[1]!;
  b.x = Number(suche.get('fx') ?? 0);
  b.z = Number(suche.get('fz') ?? 54);
  // `vor=<s>`: so viele Sekunden vorlaufen lassen, damit Wellen am Turm stehen und er schießt.
  for (let i = 0; i < Number(suche.get('vor') ?? 0) * 30; i += 1) schritt(w, 1 / 30);
} else if (fall === 'wirkt') {
  // Wirkzeit: beide auf der Lane, frei von Felsen und Büschen; Tom hat die gewünschte Fähigkeit, der Gegner steht
  // so, dass sie ihn träfe.
  const f = faehigkeitPer(suche.get('was') ?? 'zap') ?? faehigkeitPer('zap')!;
  const platz = wirktPlatz(f.id);
  const rest = ['schneeball', 'frostschock', 'eisloch', 'lawine'].map((id, i) => (i === platz || id === f.id ? '' : id));
  rest[platz] = f.id;
  h.kit = rest;
  h.rang = rest.map((id) => (id ? 1 : 0));
  const b = w.helden[1]!;
  b.stufe = 9;
  b.kit = ['feuerball', 'feuerfeld', 'flammensprung', 'meteor'];
  b.rang = [3, 2, 2, 1];
  const weit = Number(suche.get('d') ?? (f.zielart === 'sofort' ? Math.max(2.5, f.radius * 0.55) : Math.min(7.5, f.reichweite * 0.8)));
  h.z = Number(suche.get('z') ?? -26);
  h.x = laneX(1, h.z);
  b.z = h.z + weit;
  b.x = laneX(1, b.z);
  h.angriffUhr = 999;
  b.angriffUhr = 999;
  rechneSicht(w);
} else if (fall === 'turm' || fall === 'karte' || fall === 'aussen') {
  const nr = Number(suche.get('turm') ?? 2);
  if (suche.get('kaputt') === '1') w.tuerme[nr]!.tot = true;
} else if (fall === 'ring' || fall === 'spiel') {
  // Dunkel 4, dazu vier Meisterstücke: Der Ring passt nicht mehr (Händler), die Leiste ist voll (Spiel).
  h.kit = ['seelenstrahl', 'fluch', 'schattenschritt', 'seelenernte'];
  h.rang = [3, 2, 2, 1];
  h.tasche = tasche(fall === 'ring' ? ['engel', 'wildherz', 'frostzepter', 'felsenpanzer', 'zauberbuch'] : ['engel', 'ring', 'riesenmorgenstern', 'glutfoliant']);
  if (fall === 'spiel') {
    if (suche.get('bunt') === '1') h.kit = ['zap', 'feuerfeld', 'steinhaut', 'seelenernte'];
    if (suche.get('busch') === '1') {
      h.x = BUESCHE[0]!.x;
      h.z = BUESCHE[0]!.z;
      rechneSicht(w);
    }
    h.aktivAbkling[2] = 47;
    h.hp = 1;
    h.engelUhr = suche.get('engel') === '0' ? 0 : 2.1;
    if (suche.get('tot') === '1') {
      h.tot = true;
      h.engelUhr = 0;
      h.wiederUhr = 12;
    }
    if (voll) {
      h.punkte = 2;
      h.posten = 2;
      h.drache = 2;
      h.yetiUhr = 48;
      h.kaiserUhr = 31;
      h.langsam = h.schwach = h.wund = h.brennt = h.geladen = h.kaltUhr = 3.4;
      for (const b of w.helden) {
        if (b.team === h.team) continue;
        b.stufe = 9;
        b.kit = ['feuerball', 'feuerfeld', 'flammensprung', 'meteor'];
        b.rang = [3, 2, 2, 1];
        b.tasche = tasche(['ring', 'frostzepter', 'wildherz', 'felsenpanzer', 'zauberbuch', 'eisenstiefel']);
        b.langsam = b.wund = b.brennt = 3.4;
      }
    }
  }
} else {
  // Übersicht: drei Eis-Fähigkeiten, die Ult noch frei (Draft unten), gegen einen Dunkel-Bot mit vollem Inventar.
  h.kit = ['schneeball', 'frostschock', 'eisloch', ''];
  h.rang = [3, 3, 2, 0];
  h.punkte = 2;
  h.kills = 3;
  h.tode = 1;
  h.vasallen = 64;
  h.lager = 3;
  h.drachen = 1;
  h.verdient = 3920;
  h.tasche = tasche(['frostzepter', 'eisenstiefel', 'zauberbuch', 'kettenhemd']);
  const b = w.helden[1]!;
  b.stufe = 8;
  b.kit = ['seelenstrahl', 'fluch', 'schattenschritt', 'seelenernte'];
  b.rang = [3, 2, 2, 1];
  b.kills = 1;
  b.tode = 3;
  b.vasallen = 51;
  b.lager = 2;
  b.verdient = 3100;
  b.hp = b.maxHp * 0.6;
  b.tasche = [...['ring', 'engel', 'sturmstiefel', 'lebenskristall', 'sanduhr'].map(gegenstandNr), -1];
  // Zwei Türme des Gegners liegen schon.
  w.tuerme.filter((t) => t.team === 1).slice(0, 2).forEach((t) => (t.tot = true));
  w.zeit = 754;
  // `fall=tabfrei`: die Übersicht ohne offenen Draft — volles Kit mit zwei Elementen, ein Schild, ein Zustand.
  if (fall === 'tabfrei') {
    h.kit = ['schneeball', 'frostschock', 'flammensprung', 'meteor'];
    h.rang = [3, 2, 1, 1];
    h.schild = 120;
    h.langsam = 1.6;
    h.drache = 1;
    h.posten = 2;
  }
}

/** Auf welchem Platz eine Fähigkeit im Schaukasten liegt: Ults auf R, alles andere auf Q. */
function wirktPlatz(id: string): number {
  return Object.values(VORRAT).some((plaetze) => plaetze[PLATZ_ULT]!.includes(id)) ? PLATZ_ULT : 0;
}

/**
 * `fall=wirkt`: Tom setzt den Wurf an. Angehalten bleibt die Wirkzeit bei `stand` stehen (die Welt rechnet nicht,
 * nur die Bühne spielt weiter) und wird alle paar Augenblicke neu angesetzt, damit der Zauberkreis nicht erlischt;
 * mit `stand=lauf` läuft alles in Echtzeit und beginnt nach einer Pause von vorn.
 */
function wirktTakt(): (dt: number) => void {
  const f = faehigkeitPer(h.kit[wirktPlatz(suche.get('was') ?? 'zap')])!;
  const platz = h.kit.indexOf(f.id);
  const b = w.helden[1]!;
  const lauf = suche.get('stand') === 'lauf';
  const stand = lauf ? 0 : Math.max(0, Math.min(0.999, Number(suche.get('stand') ?? 0.6)));
  const sturz = suche.get('sturz');
  let uhr = 0;
  const setzeAn = (): void => {
    h.wirkPlatz = -1;
    h.abkling = h.abkling.map(() => 0);
    h.betaeubt = 0;
    for (const x of [h, b]) {
      x.hp = x.maxHp;
      x.angriffUhr = 999;
    }
    b.betaeubt = 0;
    b.stumm = 0;
    b.wurzel = 0;
    b.gefroren = 0;
    rechneSicht(w);
    const ziel: Zielangabe = f.zielart === 'sofort' ? { x: h.x, z: h.z, id: -1 } : { x: b.x, z: b.z, id: b.id };
    wirke(w, h, platz, ziel);
  };
  return (dt) => {
    if (lauf) {
      schritt(w, dt);
      if (h.wirkPlatz < 0) {
        uhr -= dt;
        if (uhr <= 0) {
          setzeAn();
          uhr = 2.2;
        }
      }
      return;
    }
    if (sturz !== null && f.id === 'meteor') {
      // Der Meteor fällt: Ausholen überspringen, den Brocken auf halbem Weg festhalten.
      let feld = w.felder.find((x) => x.art === 'brocken');
      if (!feld) {
        setzeAn();
        spuleWirkzeit(w, h);
        feld = w.felder.find((x) => x.art === 'brocken');
      }
      if (feld) feld.uhr = feld.dauer * (1 - Math.max(0, Math.min(0.98, Number(sturz))));
      return;
    }
    uhr -= dt;
    if (h.wirkPlatz < 0 || uhr <= 0) {
      setzeAn();
      uhr = f.wirkzeit + 0.05;
    }
    h.wirkUhr = f.wirkzeit * (1 - stand);
  };
}

/** Das echte Spielbild, angehalten: Die Steuerung tut nichts, die Welt steht (bei `blick` läuft sie, ohne Bots). */
function Spiel(): React.JSX.Element {
  const welt = useRef<Welt>(w);
  const bots = useMemo(() => (fall === 'lauf' ? w.helden.map(() => neuerBot(w, 'dunkel')) : []), []);
  const wirkt = useMemo(() => (fall === 'wirkt' ? wirktTakt() : nichts), []);
  const steuer = useMemo<Steuerung>(
    () => ({
      takt:
        fall === 'lauf'
          ? (dt: number) => {
              bots.forEach((b, i) => botSchritt(w, w.helden[i]!, b, dt));
              schritt(w, dt);
            }
          : fall === 'begleiter'
            ? (dt: number) => {
                // Sind keine Begleiter mehr da, wird neu gewirkt — so ist immer etwas zu sehen.
                const platz = h.kit[2] === 'schneemann' ? 2 : 1;
                const b = w.helden[1]!;
                if (!w.vasallen.some((v) => istBegleiterTyp(v.typ)) && h.wirkPlatz < 0) {
                  h.abkling[platz] = 0;
                  wirke(w, h, platz, h.kit[platz] === 'schneemann' ? { x: h.x - 1.5, z: h.z + 1.5, id: -1 } : { x: b.x, z: b.z, id: -1 });
                }
                schritt(w, dt);
              }
          : fall === 'auto' || fall === 'null'
            ? (dt: number) => {
                // `auto`: Der Pinguin greift ohne Pause an, damit immer ein Geschoss in der Luft ist.
                if (fall === 'auto') h.eingabe.zielId = w.helden[1]!.id;
                schritt(w, dt);
              }
            : fall === 'blick'
              ? (dt: number) => schritt(w, dt * Number(suche.get('tempo') ?? 4))
              : fall === 'wirkt'
                ? wirkt
                : nichts,
      wirke: nichts, lerne: nichts, waehle: nichts, kaufe: nichts, verkaufe: nichts, kaufePosten: nichts, stellePosten: nichts, nutze: nichts, waehleAuto: nichts }),
    [wirkt],
  );
  return <Spielbild welt={welt} ich={fall === 'wirkt' ? seite : 0} laeuft steuer={steuer} />;
}

/** `fall=aussen`: so viele Meter der Karte (längs der Lanes) zeigt das Bild, und um dieses x liegt seine Mitte. */
const AUSSEN_LANG = 88;
const AUSSEN_MITTE = 29;

/** Die Kamera für `karte`, `aussen` und `turm`: fest, ohne Pinguin. */
function FesteKamera(): null {
  const kamera = useThree((s) => s.camera);
  const groesse = useThree((s) => s.size);
  useFrame((s, dt) => {
    if (fall === 'karte') {
      // Senkrecht von oben, die lange Achse der Karte längs der langen Seite des Bildes; Team 0 unten bzw. rechts.
      const hochkant = groesse.height >= groesse.width;
      kamera.position.set(0, hochkant ? 330 : 300, 0);
      kamera.up.set(hochkant ? 0 : -1, 0, hochkant ? 1 : 0);
      kamera.lookAt(0, 0, 0);
    } else if (fall === 'aussen') {
      // Wie `karte`, aber nur eine Seite: so hoch, dass der Streifen von Basis zu Basis längs ins Bild passt.
      const hochkant = groesse.height >= groesse.width;
      const x = (suche.get('rand') === '-1' ? -1 : 1) * AUSSEN_MITTE;
      const hoehe = AUSSEN_LANG / Math.max(1, groesse.width / groesse.height) / (2 * Math.tan((12 * Math.PI) / 180));
      kamera.position.set(x, hoehe, 0);
      kamera.up.set(hochkant ? 0 : -1, 0, hochkant ? 1 : 0);
      kamera.lookAt(x, 0, 0);
    } else {
      const t = w.tuerme[Number(suche.get('turm') ?? 2)]!;
      // Alle anderthalb Sekunden ein Schuss: Kern und Krone pulsieren wie im Spiel.
      t.schlag = Math.max(0, t.schlag - dt);
      if (!t.tot && s.clock.elapsedTime % 1.5 < dt) t.schlag = 0.25;
      const vor = t.team === 0 ? 1 : -1;
      kamera.position.set(t.x - 7 * vor, 7.5, t.z - 12 * vor);
      kamera.up.set(0, 1, 0);
      kamera.lookAt(t.x, 3.8, t.z);
    }
  });
  return null;
}

/** Karte von oben oder ein Turm aus der Nähe: Boden, Kulisse und Bauten wie im Spiel, nur ohne Nebel und Spielbild. */
function Kartenblick(): React.JSX.Element {
  const welt = useRef<Welt>(w);
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: fall === 'turm' ? 50 : 24, near: 0.5, far: 900, position: [0, 30, -60] }}
      gl={{ antialias: true, toneMapping: NeutralToneMapping }}
      style={{ position: 'fixed', inset: 0 }}
    >
      <Himmel nebel={fall === 'turm'} />
      <Licht />
      <FesteKamera />
      <Grund einfach={suche.get('einfach') === '1'} />
      <Kulisse />
      <Bauten welt={welt} />
      <Monsterschar welt={welt} />
      <Vasallen welt={welt} />
    </Canvas>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {fall === 'spiel' || fall === 'lauf' || fall === 'blick' || fall === 'wirkt' || fall === 'startwahl' || fall === 'auto' || fall === 'null' || fall === 'begleiter' ? <Spiel /> : null}
    {fall === 'karte' || fall === 'aussen' || fall === 'turm' ? <Kartenblick /> : null}
    {fall === 'start' ? <BroLegends onBack={nichts} /> : null}
    {fall === 'allein' ? <Allein onZurueck={nichts} /> : null}
    {fall === 'regelwerk' ? <Regelwerk onZu={nichts} start={(suche.get('reiter') ?? 'start') as Reiter} element={(suche.get('was') ?? 'eis') as Element} /> : null}
    <div hidden={fall === 'spiel' || fall === 'lauf' || fall === 'blick' || fall === 'wirkt' || fall === 'startwahl' || fall === 'auto' || fall === 'null' || fall === 'begleiter' || fall === 'karte' || fall === 'aussen' || fall === 'turm' || fall === 'start' || fall === 'allein' || fall === 'regelwerk'} className={stil.spiel} data-rechner={breit ? '' : undefined} style={{ background: 'radial-gradient(circle at 50% 35%, #3b7fae, #16324f 70%, #0b1a2b)' }}>
      {(fall === 'draft' || fall === 'ult') && <Auswahl held={h} saat={w.saat} platz={fall === 'ult' ? 3 : 2} breit={breit} onWaehle={nichts} onSpaeter={nichts} />}
      {(fall === 'haendler' || fall === 'ring') && <Haendler held={h} offen breit={breit} onKaufe={nichts} onVerkaufe={nichts} onPosten={nichts} onZu={nichts} />}
      {fall === 'laden' && <Ladebild geladen={false} zeile={tf('brolegends.gegen', { name: 'Bot' })} />}
      {(fall === 'ende' || fall === 'niederlage') && <Endbild welt={w} ich={0} sieg={fall === 'ende'} grund={fall === 'ende' ? t('brolegends.grund.nexus') : tf('brolegends.grund.kills', { n: 7 })} kills={fall === 'ende' ? [3, 1] : [4, 7]} onNochmal={nichts} onZurueck={nichts} />}
      {(fall === 'tab' || fall === 'tabfrei') && <Uebersicht welt={w} ich={h} breit={breit} gehalten={breit} draftPlatz={fall === 'tab' ? 3 : -1} lernbar={(p) => p < 3 && h.rang[p]! < 5} onWaehle={nichts} onLerne={nichts} onZu={nichts} />}
    </div>
  </StrictMode>,
);
