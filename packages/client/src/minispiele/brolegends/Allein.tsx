/**
 * BroLegends allein gegen den Bot — ohne Server, ohne Tisch. Derselbe Kern
 * wie online, nur dass dieses Gerät alles rechnet. Auch als Probe unter
 * `/probe/brolegends` erreichbar (`?zu=4` für 2 gegen 2 mit drei Bots).
 * Seit dem 14.12.2026 ohne Champions: Alle spielen den Pinguin und wählen ihre
 * Fähigkeiten im Spiel (Draft, Auswahl.tsx).
 */

import { useMemo, useRef, useState } from 'react';

import { Elementvorschau } from './Auswahl';
import { Endbild, Ladebild } from './Bildschirme';
import { type Botkopf, botSchritt, neuerBot } from './kern/bot';
import { type Welt, erzeugeWelt, kaufe, kaufePosten, lerne, nutze, stellePosten, schritt, teamKills, verkaufe, waehle, waehleAuto, wirke } from './kern/welt';
import { klang, klangWecken } from './klang';
import { Spielbild, type Steuerung } from './Spielbild';
import { Zeichen } from './Zeichen';
import { useRechner } from './rechner';
import stil from './brolegends.module.css';

const BOTNAMEN = ['Kalle', 'Fiete', 'Ida', 'Piet', 'Smilla', 'Ole'];
const BOTFIGUREN = ['rennfahrer', 'astronaut', 'lebkuchen', 'kuh', 'weihnacht'];

export function Regeln(): React.JSX.Element {
  const rechner = useRechner();
  return (
    <ul className={stil.regeln}>
      <li>
        <span>
          <Zeichen name="pokal" farbe="#ffe27a" />
        </span>
        <span>Zuerst 7 Kills oder den gegnerischen Nexus zerstören.</span>
      </li>
      <li>
        <span>
          <Zeichen name="stick" farbe="#ffe27a" />
        </span>
        <span>
          {rechner
            ? 'Mit WASD laufen — oder mit Rechtsklick einen Ort anklicken, dann läuft dein Pinguin von selbst hin. Linksklick auf Vasallen oder Gegner visiert sie an: Er setzt nach und bleibt dran. WASD bricht beides ab.'
            : 'Links laufen. Bleibst du stehen, greift dein Pinguin von selbst an, was in Reichweite ist. Den roten Knopf halten: Er läuft dem nächsten Gegner nach und greift an.'}
        </span>
      </li>
      <li>
        <span>
          <Zeichen name="funken" farbe="#ffe27a" />
        </span>
        <span>{rechner ? 'Q, E, F und R machen eine Fähigkeit bereit, der Linksklick wirft sie dorthin, wo die Maus steht. Esc oder Rechtsklick bricht ab. B öffnet den Händler, 5 stellt einen Wachposten, 1 bis 4 lösen Meisterstücke aus. Tab gehalten zeigt die Übersicht mit beiden Seiten; ist eine Fähigkeit frei, wählst du sie dort mit 1, 2, 3, Shift mit Q, E, F oder R baut aus.' : 'Fähigkeit antippen, dann Gegner, Ort oder Richtung wählen — oder den Knopf ziehen und loslassen.'}</span>
      </li>
      <li>
        <span>
          <Zeichen name="sanduhr" farbe="#ffe27a" />
        </span>
        <span>Fähigkeiten brauchen einen Moment: Erst holt dein Pinguin aus und steht dabei, dann wirkt es. Am Boden siehst du vorher, wo es trifft — deine Ansagen in der Farbe der Fähigkeit, die der Gegner in Rot. Läufst du aus der Fläche, trifft es dich nicht; betäubst du den Werfer, bricht sein Wurf ab. Schilde und Sprünge wirken sofort.</span>
      </li>
      <li>
        <span>
          <Zeichen name="hoch" farbe="#ffe27a" />
        </span>
        <span>Vasallen und Monster geben Erfahrung und Münzen. Jede Stufe bringt einen Punkt; oben links ruft es, wenn einer frei ist. Für einen freien Platz gibt es drei Fähigkeiten aus verschiedenen Elementen zur Wahl — in der Übersicht, wann du willst. Gleiche Elemente verstärken sich — ab 2 ein Bonus, mit 3 und 4 die starken. Meisterstücke mit Element zählen wie eine Fähigkeit mit.</span>
      </li>
      <li>
        <span>
          <Zeichen name="muenze" farbe="#ffe27a" />
        </span>
        <span>Am eigenen Stützpunkt (goldene Linie) kaufst du beim Händler Grundteile und baust sie zu Meisterstücken zusammen — etwa den Riesenmorgenstern oder den Engel des Lebens. Oben siehst du immer, was der Gegner hat.</span>
      </li>
      <li>
        <span>
          <Zeichen name="drache" farbe="#ffe27a" />
        </span>
        <span>Yeti, Robbe und der Eisdrache im Dschungel machen dich stärker.</span>
      </li>
    </ul>
  );
}

export function Allein({ name = 'Du', figur = 'basis', zuViert, onZurueck }: { name?: string; figur?: string; zuViert?: boolean; onZurueck: () => void }): React.JSX.Element {
  const [runde, setRunde] = useState(0);
  // Die Probe kennt kein Menü: `?zu=4` schaltet dort auf 2 gegen 2.
  const vier = zuViert ?? new URLSearchParams(location.search).get('zu') === '4';
  return <Runde key={runde} name={name} figur={figur} zuViert={vier} onZurueck={onZurueck} onNochmal={() => setRunde((r) => r + 1)} />;
}

function Runde({ name, figur, zuViert, onZurueck, onNochmal }: { name: string; figur: string; zuViert: boolean; onZurueck: () => void; onNochmal: () => void }): React.JSX.Element {
  const [laeuft, setLaeuft] = useState(false);
  const [geladen, setGeladen] = useState(false);
  const [gehen, setGehen] = useState(false);
  const [ende, setEnde] = useState(false);
  const welt = useRef<Welt>(null as unknown as Welt);
  const bots = useRef<Botkopf[]>([]);
  if (!welt.current) {
    const saat = (Math.random() * 0xffffffff) >>> 0;
    const figuren = BOTFIGUREN.filter((f) => f !== figur);
    const botAngabe = (i: number): { name: string; figur: string; bot: boolean } => ({ name: BOTNAMEN[(saat + i) % BOTNAMEN.length]!, figur: figuren[(saat + i) % figuren.length]!, bot: true });
    // Sitz 0 ist der Mensch; im 2 gegen 2 ist Sitz 2 sein Partner, die Sitze 1 und 3 sind die Gegner.
    welt.current = erzeugeWelt(saat, [{ name, figur, bot: false }, botAngabe(0), ...(zuViert ? [botAngabe(1), botAngabe(2)] : [])]);
    bots.current = welt.current.helden.slice(1).map(() => neuerBot(welt.current));
    // Nur in der Entwicklung: die Welt zum Nachsehen im Browser.
    if (import.meta.env.DEV) {
      const fenster = window as unknown as { broLegends?: () => Welt; broLegendsWirke?: (sitz: number, platz: number, x: number, z: number, id?: number) => boolean; broLegendsKit?: (sitz: number, kit: string[]) => void };
      fenster.broLegends = () => welt.current;
      // Zum Ansehen der Zauber: jedem Sitz ein Kit geben (alle Ränge 1) und von Hand wirken lassen.
      fenster.broLegendsKit = (sitz, kit) => {
        const h = welt.current.helden[sitz]!;
        h.kit = kit;
        h.rang = kit.map((id) => (id ? Math.max(1, h.rang[kit.indexOf(id)] ?? 1) : 0));
      };
      fenster.broLegendsWirke = (sitz, platz, x, z, id = -1) => wirke(welt.current, welt.current.helden[sitz]!, platz, { x, z, id });
    }
  }
  const steuer = useMemo<Steuerung>(
    () => ({
      takt: (dt) => {
        const w = welt.current;
        if (w.ausgang) return;
        bots.current.forEach((b, i) => botSchritt(w, w.helden[i + 1]!, b, dt));
        // Startwahl: Allein wartet niemand — die Frist läuft nicht, bis der Mensch seinen Auto-Angriff hat.
        if (w.startUhr > 0 && w.helden[0]!.auto === null) return;
        schritt(w, dt);
        // `schritt` kann das Duell beenden; der Compiler hält `ausgang` nach der Prüfung oben noch für null.
        const aus = w.ausgang as Welt['ausgang'];
        if (aus) {
          setEnde(true);
          if (aus.sieger === 0) klang.sieg();
          else klang.niederlage();
        }
      },
      wirke: (platz, ziel) => void wirke(welt.current, welt.current.helden[0]!, platz, ziel),
      lerne: (platz) => void lerne(welt.current, welt.current.helden[0]!, platz),
      waehle: (platz, id) => void waehle(welt.current, welt.current.helden[0]!, platz, id),
      kaufe: (nr) => void kaufe(welt.current, welt.current.helden[0]!, nr),
      verkaufe: (platz) => void verkaufe(welt.current, welt.current.helden[0]!, platz),
      kaufePosten: () => void kaufePosten(welt.current, welt.current.helden[0]!),
      stellePosten: (x, z) => void stellePosten(welt.current, welt.current.helden[0]!, x, z),
      nutze: (nr) => void nutze(welt.current, welt.current.helden[0]!, nr),
      waehleAuto: (element) => void waehleAuto(welt.current, welt.current.helden[0]!, element),
    }),
    [],
  );
  const w = welt.current;
  return (
    <Spielbild welt={welt} ich={0} laeuft={laeuft} steuer={steuer} onGeladen={() => setGeladen(true)}>
      {!laeuft && (
        <div className={stil.blatt} data-im-spiel="">
          <p className={stil.oben}>{zuViert ? `Du und ${w.helden[2]!.name} gegen ${w.helden[1]!.name} und ${w.helden[3]!.name}` : `Allein gegen ${w.helden[1]!.name}`}</p>
          <h1>BroLegends</h1>
          {/* Keine Champions mehr: Jeder spielt den Pinguin, die Fähigkeiten kommen im Spiel aus dem Draft. */}
          <p className={stil.unter}>Wähle im Spiel vier Fähigkeiten aus sechs Elementen. Gleiche Elemente verstärken sich.</p>
          <Elementvorschau />
          <details className={stil.mehr}>
            <summary>So wird gespielt</summary>
            <Regeln />
          </details>
          <button
            type="button"
            className={stil.los}
            disabled={!geladen}
            onClick={() => {
              klangWecken();
              setLaeuft(true);
            }}
          >
            {geladen ? 'Los geht’s!' : 'Lädt …'}
          </button>
          <button type="button" className={stil.zurueck} onClick={onZurueck}>
            Zurück
          </button>
        </div>
      )}
      {laeuft && !ende && (
        <button type="button" className={stil.raus} onClick={() => (gehen ? onZurueck() : (setGehen(true), setTimeout(() => setGehen(false), 3000)))}>
          {gehen ? 'Wirklich verlassen?' : '✕'}
        </button>
      )}
      {ende && w.ausgang && (
        <Endbild welt={w} ich={0} sieg={w.ausgang.sieger === 0} grund={w.ausgang.grund === 'nexus' ? 'Nexus zerstört' : `${w.killZiel} Kills erreicht`} kills={[teamKills(w, 0), teamKills(w, 1)]} onNochmal={onNochmal} onZurueck={onZurueck} />
      )}
      {/* Das Ladebild liegt über allem, bis die Bühne zeichnet, und blendet dann aus. */}
      <Ladebild geladen={geladen} zeile={zuViert ? '2 gegen 2' : `Gegen ${w.helden[1]!.name}`} />
    </Spielbild>
  );
}
