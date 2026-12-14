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
 *   fall    draft (Vorgabe) · ult · haendler · ring · tab · spiel · lauf
 *           tab: die Übersicht auf Tab, mit freiem Ult-Platz (Draft unten) und Zahlen für den Vergleich
 *           start: das Startbild (Menü) · laden: das Ladebild · ende / niederlage: das Endbild mit allen Zahlen
 *           ring: Händler mit vier Meisterstücken in der Tasche, der Ring der Macht gewählt (neunte Runde)
 *           spiel: das Spielbild mit der Leiste 1 bis 4 und dem Engel-Fenster (mit 3D-Bühne)
 *           lauf: zwei Dunkel-Bots kämpfen in der Mitte, mit vollen Meisterstücken — zum Ansehen der Effekte
 *   breit   1 = Rechner-Ansicht (Maus und Tastatur), sonst Handy
 *
 * Ein Tipp kauft und wählt nichts.
 */

import { StrictMode, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';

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

/** Das echte Spielbild, angehalten: Die Steuerung tut nichts, die Welt steht. */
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
          : nichts,
      wirke: nichts, lerne: nichts, waehle: nichts, kaufe: nichts, verkaufe: nichts, kaufePosten: nichts, stellePosten: nichts, nutze: nichts }),
    [],
  );
  return <Spielbild welt={welt} ich={0} laeuft steuer={steuer} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {fall === 'spiel' || fall === 'lauf' ? <Spiel /> : null}
    {fall === 'start' ? <BroLegends onBack={nichts} /> : null}
    <div hidden={fall === 'spiel' || fall === 'lauf' || fall === 'start'} className={stil.spiel} data-rechner={breit ? '' : undefined} style={{ background: 'radial-gradient(circle at 50% 35%, #3b7fae, #16324f 70%, #0b1a2b)' }}>
      {(fall === 'draft' || fall === 'ult') && <Auswahl held={h} saat={w.saat} platz={fall === 'ult' ? 3 : 2} breit={breit} onWaehle={nichts} onSpaeter={nichts} />}
      {(fall === 'haendler' || fall === 'ring') && <Haendler held={h} offen breit={breit} onKaufe={nichts} onVerkaufe={nichts} onPosten={nichts} onZu={nichts} />}
      {fall === 'laden' && <Ladebild geladen={false} zeile="Gegen Bot" />}
      {(fall === 'ende' || fall === 'niederlage') && <Endbild welt={w} ich={0} sieg={fall === 'ende'} grund={fall === 'ende' ? 'Nexus zerstört' : '7 Kills erreicht'} kills={fall === 'ende' ? [3, 1] : [4, 7]} onNochmal={nichts} onZurueck={nichts} />}
      {fall === 'tab' && <Uebersicht welt={w} ich={h} breit={breit} gehalten={breit} draftPlatz={3} lernbar={(p) => p < 3 && h.rang[p]! < 5} onWaehle={nichts} onLerne={nichts} onZu={nichts} />}
    </div>
  </StrictMode>,
);
