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
 *   fall    draft (Vorgabe) · ult · haendler · magie
 *   breit   1 = Rechner-Ansicht (Maus und Tastatur), sonst Handy
 *
 * Ein Tipp kauft und wählt nichts.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../../styles.css';
import { Auswahl } from '../../minispiele/brolegends/Auswahl';
import { Haendler, Magierkarte } from '../../minispiele/brolegends/Magie';
import stil from '../../minispiele/brolegends/brolegends.module.css';
import { gegenstandNr } from '../../minispiele/brolegends/kern/laden';
import { erzeugeWelt, startOrt } from '../../minispiele/brolegends/kern/welt';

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
} else {
  // Drei Eis-Fähigkeiten und das Frostzepter: Eis 4 — die Ult ist Feuer.
  h.kit = ['schneeball', 'frostschock', 'eisloch', 'meteor'];
  h.rang = [3, 3, 2, 1];
  h.punkte = 1;
  h.tasche = tasche(['frostzepter', 'eisenstiefel', 'zauberbuch']);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div className={stil.spiel} data-rechner={breit ? '' : undefined} style={{ background: 'radial-gradient(circle at 50% 35%, #3b7fae, #16324f 70%, #0b1a2b)' }}>
      {(fall === 'draft' || fall === 'ult') && <Auswahl held={h} saat={w.saat} platz={fall === 'ult' ? 3 : 2} breit={breit} onWaehle={nichts} onSpaeter={nichts} />}
      {fall === 'haendler' && <Haendler held={h} offen breit={breit} onKaufe={nichts} onVerkaufe={nichts} onPosten={nichts} onZu={nichts} />}
      {fall === 'magie' && <Magierkarte held={h} breit={breit} onLerne={nichts} onWahl={nichts} onZu={nichts} />}
    </div>
  </StrictMode>,
);
