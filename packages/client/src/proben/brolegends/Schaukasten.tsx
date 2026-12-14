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
 *   fall    draft (Vorgabe) · ult · haendler · ring · tab · spiel · lauf · blick · karte · turm
 *           tab: die Übersicht auf Tab, mit freiem Ult-Platz (Draft unten) und Zahlen für den Vergleich
 *           start: das Startbild (Menü) · laden: das Ladebild · ende / niederlage: das Endbild mit allen Zahlen
 *           ring: Händler mit vier Meisterstücken in der Tasche, der Ring der Macht gewählt (neunte Runde)
 *           spiel: das Spielbild mit der Leiste 1 bis 4 und dem Engel-Fenster (mit 3D-Bühne)
 *           lauf: zwei Dunkel-Bots kämpfen in der Mitte, mit vollen Meisterstücken — zum Ansehen der Effekte
 *           blick: das Spielbild an der Stelle x, z (Vorgabe: am äußeren Turm der engen Lane), die Welt läuft
 *           karte: die ganze Karte von oben, ohne Nebel (neue Karte, 14.12.2026)
 *           turm: ein Eisturm aus der Nähe; `kaputt=1` zeigt ihn gefallen
 *   breit   1 = Rechner-Ansicht (Maus und Tastatur), sonst Handy
 *   x, z    Ort für `blick` (fx, fz: Ort des Gegners, etwa unter dem Turm), `vor=<s>` lässt die Welt vorher so lange
 *           laufen, `tempo` ist der Zeitraffer (Vorgabe 4); `turm=<0–7>` wählt den Turm für `turm`
 *
 * Ein Tipp kauft und wählt nichts.
 */

import { StrictMode, useEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, NeutralToneMapping, SRGBColorSpace } from 'three';

import '../../styles.css';
import { Auswahl } from '../../minispiele/brolegends/Auswahl';
import { Haendler } from '../../minispiele/brolegends/Magie';
import { Uebersicht } from '../../minispiele/brolegends/Uebersicht';
import { Endbild, Ladebild } from '../../minispiele/brolegends/Bildschirme';
import { BroLegends } from '../../screens/BroLegends';
import { Spielbild, type Steuerung } from '../../minispiele/brolegends/Spielbild';
import stil from '../../minispiele/brolegends/brolegends.module.css';
import { gegenstandNr } from '../../minispiele/brolegends/kern/laden';
import { botSchritt, neuerBot } from '../../minispiele/brolegends/kern/bot';
import { type Welt, erzeugeWelt, schritt, startOrt } from '../../minispiele/brolegends/kern/welt';
import { BILD_X, BILD_Z, maleKarte } from '../../minispiele/brolegends/kern/kartenbild';
import { Bauten, Monsterschar } from '../../minispiele/brolegends/buehne/Einheiten';
import { Kulisse } from '../../minispiele/brolegends/buehne/Kulisse';
import { Vasallen } from '../../minispiele/brolegends/buehne/Vasallen';

const suche = new URLSearchParams(location.search);
const fall = suche.get('fall') ?? 'draft';
const breit = suche.get('breit') === '1';
const nichts = (): void => undefined;

const w = erzeugeWelt(Number(suche.get('saat') ?? 11), [
  { name: 'Tom', figur: 'basis', bot: false },
  { name: 'Bot', figur: 'basis', bot: true },
]);
const h = w.helden[0]!;
const start = startOrt(h.sitz);
h.x = start.x;
h.z = start.z;
h.stufe = 9;
h.muenzen = 2350;
const tasche = (ids: string[]): number[] => [...ids.map(gegenstandNr), -1, -1, -1, -1, -1, -1].slice(0, h.tasche.length);

if (fall === 'draft' || fall === 'ult') {
  h.kit = ['schneeball', 'frostschock', '', ''];
  h.rang = [2, 1, 0, 0];
  h.punkte = 1;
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
} else if (fall === 'turm' || fall === 'karte') {
  const nr = Number(suche.get('turm') ?? 2);
  if (suche.get('kaputt') === '1') w.tuerme[nr]!.tot = true;
} else if (fall === 'ring' || fall === 'spiel') {
  // Dunkel 4, dazu vier Meisterstücke: Der Ring passt nicht mehr (Händler), die Leiste ist voll (Spiel).
  h.kit = ['seelenstrahl', 'fluch', 'schattenschritt', 'seelenernte'];
  h.rang = [3, 2, 2, 1];
  h.tasche = tasche(fall === 'ring' ? ['engel', 'wildherz', 'frostzepter', 'felsenpanzer', 'zauberbuch'] : ['engel', 'ring', 'riesenmorgenstern', 'glutfoliant']);
  if (fall === 'spiel') {
    h.aktivAbkling[2] = 47;
    h.hp = 1;
    h.engelUhr = 2.1;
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
}

/** Das echte Spielbild, angehalten: Die Steuerung tut nichts, die Welt steht (bei `blick` läuft sie, ohne Bots). */
function Spiel(): React.JSX.Element {
  const welt = useRef<Welt>(w);
  const bots = useMemo(() => (fall === 'lauf' ? w.helden.map(() => neuerBot(w, 'dunkel')) : []), []);
  const steuer = useMemo<Steuerung>(
    () => ({
      takt:
        fall === 'lauf'
          ? (dt: number) => {
              bots.forEach((b, i) => botSchritt(w, w.helden[i]!, b, dt));
              schritt(w, dt);
            }
          : fall === 'blick'
            ? (dt: number) => schritt(w, dt * Number(suche.get('tempo') ?? 4))
            : nichts,
      wirke: nichts, lerne: nichts, waehle: nichts, kaufe: nichts, verkaufe: nichts, kaufePosten: nichts, stellePosten: nichts, nutze: nichts }),
    [],
  );
  return <Spielbild welt={welt} ich={0} laeuft steuer={steuer} />;
}

/** Die Kamera für `karte` und `turm`: fest, ohne Pinguin. */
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
  const boden = useMemo(() => {
    const c = document.createElement('canvas');
    maleKarte(c, 1024, 2048);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
  useEffect(() => () => boden.dispose(), [boden]);
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: fall === 'karte' ? 24 : 50, near: 0.5, far: 900, position: [0, 30, -60] }}
      gl={{ antialias: true, toneMapping: NeutralToneMapping }}
      style={{ position: 'fixed', inset: 0 }}
    >
      <color attach="background" args={['#1d5f8f']} />
      {fall === 'turm' ? <fog attach="fog" args={['#1d5f8f', 70, 190]} /> : null}
      <hemisphereLight args={['#ffffff', '#9db8d0', 1.5]} />
      <directionalLight position={[20, 40, -10]} intensity={1.6} color="#fff4e0" />
      <FesteKamera />
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[BILD_X * 2, BILD_Z * 2]} />
        <meshLambertMaterial map={boden} />
      </mesh>
      <Kulisse />
      <Bauten welt={welt} />
      <Monsterschar welt={welt} />
      <Vasallen welt={welt} />
    </Canvas>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {fall === 'spiel' || fall === 'lauf' || fall === 'blick' ? <Spiel /> : null}
    {fall === 'karte' || fall === 'turm' ? <Kartenblick /> : null}
    {fall === 'start' ? <BroLegends onBack={nichts} /> : null}
    <div hidden={fall === 'spiel' || fall === 'lauf' || fall === 'blick' || fall === 'karte' || fall === 'turm' || fall === 'start'} className={stil.spiel} data-rechner={breit ? '' : undefined} style={{ background: 'radial-gradient(circle at 50% 35%, #3b7fae, #16324f 70%, #0b1a2b)' }}>
      {(fall === 'draft' || fall === 'ult') && <Auswahl held={h} saat={w.saat} platz={fall === 'ult' ? 3 : 2} breit={breit} onWaehle={nichts} onSpaeter={nichts} />}
      {(fall === 'haendler' || fall === 'ring') && <Haendler held={h} offen breit={breit} onKaufe={nichts} onVerkaufe={nichts} onPosten={nichts} onZu={nichts} />}
      {fall === 'laden' && <Ladebild geladen={false} zeile="Gegen Bot" />}
      {(fall === 'ende' || fall === 'niederlage') && <Endbild welt={w} ich={0} sieg={fall === 'ende'} grund={fall === 'ende' ? 'Nexus zerstört' : '7 Kills erreicht'} kills={fall === 'ende' ? [3, 1] : [4, 7]} onNochmal={nichts} onZurueck={nichts} />}
      {fall === 'tab' && <Uebersicht welt={w} ich={h} breit={breit} gehalten={breit} draftPlatz={3} lernbar={(p) => p < 3 && h.rang[p]! < 5} onWaehle={nichts} onLerne={nichts} onZu={nichts} />}
    </div>
  </StrictMode>,
);
