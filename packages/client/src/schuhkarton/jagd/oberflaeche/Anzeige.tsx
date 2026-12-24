/**
 * Alles, was während der Fangjagd über dem Bild liegt. Immer da sind nur Uhr, Leben, Übersicht, Tasche und die Knöpfe; Baurad,
 * Zeichen, Automat und Menü kommen auf Verlangen, und immer nur eins davon. Die Runde läuft hinter allem weiter.
 *
 * Laufen, Umsehen und die Hand des Alien gehören der Eingabe. Sie hängt an der Fläche darunter: Alles hier lässt Finger
 * durch, was kein Knopf ist.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Aktion, BauwerkArt, MenschId, TeilArt, Zeichen } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WEG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { fuehle, vibrationAn } from '../../oberflaeche/spiel/fuehlbar';
import { AlienTeil } from './AlienTeil';
import { Automat } from './Automat';
import { Baurad } from './Baurad';
import { RufBild } from './Bilder';
import type { Hinweis } from './hinweis';
import './jagd.css';
import { Leben, Menue, Uebersicht, Uhr } from './Kopf';
import { useLage, type Spielquelle } from './lage';
import { Habe, Knoepfe, ZEICHEN, Zeichenfeld } from './MenschTeil';
import { Schilder } from './Schilder';
import { verbindeTasten, type Tasten } from './tasten';
import { hinweisSatz } from './texte';
import type { Geist } from './tun';

export interface AnzeigeProps {
  quelle: Spielquelle;
  verbunden: boolean;
  /** Das ausgewählte Bauwerk vor der Figur; die Szene rastet es ein und sagt, ob es passt. */
  geist: Geist | null;
  tu: (a: Aktion) => void;
  springen: (an: boolean) => void;
  /** Bauwerk gewählt oder (null) wieder weggelegt. */
  onWaehle: (bauwerk: BauwerkArt | null) => void;
  /** Das Geistbild wird zur Baustelle. Den Ort kennt nur die Szene, deshalb schickt sie die Aktion. */
  onSetzen: () => void;
  onVerlassen: () => void;
}
type Feld = 'baurad' | 'zeichen' | 'menue';

const ZEICHENFELD_MS = 5000;

/** So lange darf die Hand noch zu Ende bringen, was sie tut. Läuft vom ersten Blick an von selbst weiter, sonst ruckte es mit jeder Sicht. */
function Rufuhr({ quelle }: { quelle: Spielquelle }): ReactNode {
  const [alter] = useState(() => { const s = quelle.sicht(), seit = s?.alien.pflicht?.eigen?.seit; return s && seit !== undefined ? Math.max(0, s.zeit - seit) : 0; });
  return <i className="skj-rufuhr" aria-hidden="true" style={{ animationDuration: `${WEG.dauer.ruf}s`, animationDelay: `${-alter}s` }} />;
}

function Hinweiszeile({ hinweis, quelle }: { hinweis: Hinweis; quelle: Spielquelle }): ReactNode {
  return (
    <p key={hinweis.text} className="skj-hinweis" data-ton={hinweis.ton} role={hinweis.ton === 'ruhig' ? 'status' : 'alert'}>
      {hinweis.spiel && <RufBild spiel={hinweis.spiel} />}<span>{hinweisSatz(hinweis)}</span>{hinweis.spiel && <Rufuhr quelle={quelle} />}
    </p>
  );
}

export function Anzeige({ quelle, verbunden, geist, tu, springen, onWaehle, onSetzen, onVerlassen }: AnzeigeProps): ReactNode {
  const lage = useLage(quelle, geist);
  const [feld, setFeld] = useState<Feld | null>(null), [vibration, setVibration] = useState(vibrationAn);
  /** Läuft ein `tun an`? Nur dann gehört beim Loslassen ein `aus` dazu. */
  const gehalten = useRef(false);
  const mensch = lage?.mensch ?? null, alien = lage?.alien ?? null, ende = lage?.phase === 'ende', frei = !ende && mensch?.frei === true;
  const dabei = mensch !== null && mensch.drin && !ende;

  const um = (f: Feld): void => { fuehle('druck'); setFeld((x) => (x === f ? null : f)); };
  const lassLos = (): void => { if (gehalten.current) { gehalten.current = false; tu({ art: 'tun', an: false }); } };
  const tun = (an: boolean): void => {
    if (!an) { lassLos(); return; }
    if (!mensch || !dabei) return;
    switch (mensch.tat.art) {
      case 'zappeln': case 'helfen': fuehle('druck'); tu({ art: 'zappeln' }); return;
      case 'hinstellen': fuehle('halten'); onSetzen(); return;
      case 'passtNicht': case 'benommen': fuehle('gesperrt'); return;
      case 'warten': return;
      // Auch „nichts“ geht an den Server: Vielleicht liegt dort seit einem Augenblick etwas, das dieses Gerät noch nicht sieht.
      default: fuehle('druck'); lassLos(); gehalten.current = true; tu({ art: 'tun', an: true });
    }
  };
  const huepfen = (an: boolean): void => {
    if (an && (mensch?.tat.art === 'zappeln' || mensch?.tat.art === 'helfen')) { tun(true); return; }
    if (an) { if (!frei) return; fuehle('druck'); }
    springen(an);
  };
  const bauen = (): void => {
    if (!frei) return;
    if (geist) { fuehle('druck'); onWaehle(null); } else um('baurad');
  };
  const waehle = (art: BauwerkArt): void => {
    if (mensch?.bauenVoll) { fuehle('gesperrt'); return; }
    fuehle('halten'); setFeld(null); onWaehle(art);
  };
  const zeige = (z: Zeichen): void => { fuehle('druck'); setFeld(null); tu({ art: 'zeichen', zeichen: z }); };
  const kaufe = (teil: TeilArt): void => { fuehle('halten'); tu({ art: 'kaufen', teil }); };
  const schlag = (art: 'klopfen' | 'schuetteln'): void => {
    if (!alien || ende || alien.weg) return;
    if (alien[art].rest > 0 || (art === 'schuetteln' && alien.gerufen)) { fuehle('gesperrt'); return; }
    fuehle('halten'); tu({ art });
  };
  const automat = feld === null && !geist && !ende ? mensch?.automat ?? null : null;

  const tasten = useRef<Tasten | null>(null);
  tasten.current = {
    tun, springen: huepfen, bauen,
    zeichen: () => { if (dabei && mensch?.tat.art !== 'zappeln') um('zeichen'); },
    zurueck: () => { if (feld) setFeld(null); else if (geist) onWaehle(null); else setFeld('menue'); },
    ziffer: (n) => {
      if (alien) { const art = (['klopfen', 'schuetteln'] as const)[n - 1]; if (art) schlag(art); return art !== undefined; }
      if (feld === 'baurad') { const plan = mensch?.plaene.find((p) => p.ziffer === n); if (plan) waehle(plan.art); return plan !== undefined; }
      if (feld === 'zeichen') { const z = ZEICHEN[n - 1]; if (z) zeige(z); return z !== undefined; }
      const teil = automat?.angebot[n - 1];
      if (teil && automat && !automat.arbeitet && automat.fehlt === 0) kaufe(teil);
      return teil !== undefined;
    },
  };
  useEffect(() => verbindeTasten(() => tasten.current!), []);

  // Wer gepackt wird oder entkommt, hat kein Baurad mehr vor sich, und eine Auswahl von eben gilt nicht mehr.
  const waehltAb = useRef(onWaehle);
  waehltAb.current = onWaehle;
  // Vor der ersten Sicht ist niemand unfrei, nur noch nichts bekannt: Eine Auswahl darf dann stehen bleiben.
  const unfrei = lage !== null && !frei;
  useEffect(() => { if (unfrei) { setFeld((f) => (f === 'baurad' ? null : f)); waehltAb.current(null); } }, [unfrei]);
  useEffect(() => { if (!dabei) setFeld((f) => (f === 'zeichen' ? null : f)); }, [dabei]);
  useEffect(() => { if (feld !== 'zeichen') return; const u = setTimeout(() => setFeld(null), ZEICHENFELD_MS); return () => clearTimeout(u); }, [feld]);

  // Was gerade dringend wird, spürt man auch, wenn man woanders hinsieht.
  const hinweis = lage?.hinweis ?? null, dringend = hinweis && hinweis.ton !== 'ruhig' ? hinweis.text : null;
  useEffect(() => { if (dringend) fuehle('warnung'); }, [dringend]);

  const s = quelle.sicht(), namen = useMemo(() => new Map(s?.sitze.map((x) => [x.mensch, x.name])), [s?.sitze.map((x) => x.name).join('\n')]);
  const name = useCallback((id: MenschId): string => namen.get(id) ?? '', [namen]);

  if (!lage) return null;
  return (
    <div className="skj-anzeige" data-rolle={lage.rolle} data-feld={feld ?? (automat ? 'automat' : undefined)} data-weg={alien?.weg || undefined}>
      {mensch && <Schilder schilder={ende ? [] : mensch.schilder} quelle={quelle} />}
      <div className="skj-ebene">
        <div className="skj-links">
          <Uhr lage={lage} offen={feld === 'menue'} onMenue={() => um('menue')} />
          {mensch && <Leben n={mensch.leben} />}
        </div>
        <Uebersicht lage={lage} name={name} />
        {!verbunden ? <p className="skj-hinweis" data-ton="ruhig" role="status"><span>{t('schuhkarton.spiel.verbindungWeg')}</span></p> : hinweis && <Hinweiszeile hinweis={hinweis} quelle={quelle} />}

        {dabei && <Habe tasche={mensch.tasche} haende={mensch.haende} knoepfe={mensch.knoepfe} />}
        {dabei && feld !== 'baurad' && (
          <Knoepfe mensch={mensch} geist={geist} zeichenOffen={feld === 'zeichen'} onTun={tun} onSpringen={huepfen} onBauen={bauen} onZeichenUm={() => um('zeichen')} onZeichen={zeige} />
        )}
        {dabei && feld === 'zeichen' && <Zeichenfeld onWahl={zeige} />}
        {frei && feld === 'baurad' && mensch && <Baurad plaene={mensch.plaene} voll={mensch.bauenVoll} onWahl={waehle} onZu={() => um('baurad')} />}
        {automat && <Automat automat={automat} onKauf={kaufe} />}
        {alien && !alien.weg && !ende && <AlienTeil alien={alien} onKlopfen={() => schlag('klopfen')} onSchuetteln={() => schlag('schuetteln')} />}
        {feld === 'menue' && <Menue vibration={vibration} onVibration={setVibration} onZu={() => setFeld(null)} onVerlassen={onVerlassen} />}
      </div>
      {/* Hochkant lägen die Knöpfe auf der Tasche. Sichtbar nur dort, siehe schuhkarton.css. */}
      <p className="sk-quer">{t('schuhkarton.spiel.quer')}</p>
    </div>
  );
}
