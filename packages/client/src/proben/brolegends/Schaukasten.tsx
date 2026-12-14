/**
 * Schaukasten von BroLegends.
 *
 * Zeichnet die ECHTEN Tafeln — Draft (`Auswahl`), Händler und Fähigkeitenkarte (`Magie.tsx`) — mit einem
 * erfundenen Pinguin, ohne 3D-Spiel, ohne Server und ohne Anmeldung. Entstanden für Toms Wunsch, „die Designs"
 * zu sehen, ohne erst eine Runde zu spielen (14.12.2026); auch gut, um die bestellten Bilder zu prüfen.
 *
 * Aufruf in der Entwicklung: `npm run dev:client`, dann
 * http://localhost:5173/brolegends-schaukasten.html?fall=haendler&breit=1
 *
 *   fall    draft (Vorgabe) · ult · haendler · ring · magie · spiel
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
import { Haendler, Magierkarte } from '../../minispiele/brolegends/Magie';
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
  // Drei Eis-Fähigkeiten und das Frostzepter: Eis 4 — die Ult ist Feuer.
  h.kit = ['schneeball', 'frostschock', 'eisloch', 'meteor'];
  h.rang = [3, 3, 2, 1];
  h.punkte = 1;
  h.tasche = tasche(['frostzepter', 'eisenstiefel', 'zauberbuch']);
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
    <div hidden={fall === 'spiel' || fall === 'lauf'} className={stil.spiel} data-rechner={breit ? '' : undefined} style={{ background: 'radial-gradient(circle at 50% 35%, #3b7fae, #16324f 70%, #0b1a2b)' }}>
      {(fall === 'draft' || fall === 'ult') && <Auswahl held={h} saat={w.saat} platz={fall === 'ult' ? 3 : 2} breit={breit} onWaehle={nichts} onSpaeter={nichts} />}
      {(fall === 'haendler' || fall === 'ring') && <Haendler held={h} offen breit={breit} onKaufe={nichts} onVerkaufe={nichts} onPosten={nichts} onZu={nichts} />}
      {fall === 'magie' && <Magierkarte held={h} breit={breit} onLerne={nichts} onWahl={nichts} onZu={nichts} />}
    </div>
  </StrictMode>,
);
