/**
 * Sprachprobe von Lernclub, Lernpfad, Lektion, Tipps und Pro-Subway.
 *
 * Zeichnet die ECHTEN Bildschirme ohne Server; was sie nachladen, kommt aus
 * den Attrappen unten. Lektionstexte liefert im Betrieb der Server, und zwar
 * bisher nur auf Deutsch — die Probe zeigt sie deshalb als „[Server] …",
 * damit niemand sie für einen vergessenen Oberflächentext hält.
 *
 *   seite    lernclub · lernpfad · lektion · feier · tipps · runner
 *   sprache  de · en — ohne Angabe gilt, was eingestellt ist
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../../styles.css';
import '../../screens/hub-neu.css';
import { api } from '../../api';
import { DECKS } from '../../decks';
import { setzeSprachwahl } from '../../i18n';
import { istSprache } from '../../i18n/sprachen';
import { MeisterFeier } from '../../lernen/Feier';
import { LektionSpieler } from '../../lernen/LektionSpieler';
import { Lernclub } from '../../lernen/Lernclub';
import { Lernpfad } from '../../lernen/Lernpfad';
import { LernTipp } from '../../lernen/LernTipp';
import type { LernpfadAnsicht } from '../../lernen/sicht';
import { Runner } from '../../screens/Runner';

const suche = new URLSearchParams(location.search);
const sprache = suche.get('sprache');
if (istSprache(sprache)) {
  // Die Wahl gilt nur für diese Seite: Den gespeicherten Wert zurücklegen,
  // sonst stünde die App im selben Browser danach dauerhaft auf Englisch
  // (siehe proben/sprache-tische/Probe.tsx).
  const SPEICHER = 'brauweg.sprache';
  try {
    const vorher = localStorage.getItem(SPEICHER);
    setzeSprachwahl(sprache);
    if (vorher === null) localStorage.removeItem(SPEICHER);
    else localStorage.setItem(SPEICHER, vorher);
  } catch {
    // Gesperrter Speicher: Dann gibt es auch nichts zu verstellen.
    setzeSprachwahl(sprache);
  }
}

const PFAD: LernpfadAnsicht = {
  lektionen: [1, 2, 3, 4].map((n) => ({
    id: `l${n}`,
    titel: `[Server] ${n}`,
    kurz: '[Server] …',
    uebung: n === 4,
    erledigt: n < 3,
  })),
  serie: { serie: 3, beste: 3, heuteGespielt: false, brauchtSchutz: false, schutzFrei: true },
  ziel: 7,
  belohnt: false,
  outfit: [],
};
api.lernpfad = async () => PFAD;
api.lektion = async () => ({
  id: 'l1',
  titel: '[Server] 1',
  kurz: '…',
  schritte: [
    {
      art: 'waehlen',
      titel: '[Server] …',
      text: '[Server] …',
      hand: [
        { id: 1, suit: 'S', rank: 'K' },
        { id: 2, suit: 'H', rank: 'Q' },
        { id: 3, suit: 'S', rank: '9' },
      ],
      stich: [
        { sitz: 1, karte: { id: 11, suit: 'S', rank: 'A' } },
        { sitz: 2, karte: { id: 12, suit: 'S', rank: '10' } },
      ],
      richtig: [1, 3],
      alle: true,
      hinweis: '[Server] …',
      merke: '[Server] …',
    },
  ],
});

const nichts = (): void => {};

const TIPP = { phase: 'playing', amZug: true, vorbehaltGefragt: false, erlaubt: 12, handGroesse: 12, stichLeer: false, partei: null };

function Seite({ seite }: { seite: string | null }): React.JSX.Element {
  const deck = DECKS[0]!;
  switch (seite) {
    case 'lernclub':
      return <Lernclub waehlen={nichts} schliessen={nichts} tage={3} />;
    case 'lernpfad':
      return <Lernpfad deck={deck} onSpielwechsel={nichts} onClose={nichts} onUebung={nichts} onGeaendert={nichts} />;
    case 'lektion':
      return (
        <LektionSpieler lektionId="l1" deck={deck} onClose={nichts} onGeschafft={nichts} onUebung={async () => {}} onAnziehen={nichts} />
      );
    case 'feier':
      return <MeisterFeier outfit={[]} onClose={nichts} onAngezogen={nichts} />;
    case 'tipps':
      return (
        <div style={{ display: 'grid', gap: 12, padding: 16 }}>
          {/* Am Tisch haftet EIN Tipp unten; hier sollen alle zugleich lesbar sein. */}
          <style>{'.ln-tipp { position: static !important; }'}</style>
          <LernTipp {...TIPP} phase="vorbehalt" vorbehaltGefragt />
          <LernTipp {...TIPP} stichLeer partei="re" />
          <LernTipp {...TIPP} erlaubt={3} />
          <LernTipp {...TIPP} />
          <LernTipp {...TIPP} amZug={false} partei="kontra" />
        </div>
      );
    case 'runner':
      return <Runner />;
    default:
      return <p style={{ padding: 20 }}>?seite=lernclub · lernpfad · lektion · feier · tipps · runner</p>;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div data-probe-seite className="hb" style={{ width: '100%', minHeight: '100vh' }}>
      <Seite seite={suche.get('seite')} />
    </div>
  </StrictMode>,
);
