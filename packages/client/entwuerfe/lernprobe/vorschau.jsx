import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles.css';
import '../../src/screens/hub-neu.css';
import '../../src/screens/hub-holzrahmen.css';
import '../../src/screens/hub-zierwerk.css';
import '../../src/screens/hub-details.css';
import { Lernclub } from '../../src/lernen/Lernclub';
import { Lernpfad } from '../../src/lernen/Lernpfad';
import { DECKS } from '../../src/decks';
import { aktiviereLernprobe, probeLerntage } from '../../src/proben/hub/lernprobe';
import { starteKlang, musikAn } from '../../src/klang';
starteKlang();
musikAn(true);
aktiviereLernprobe();
function Vorschau() {
  const [spiel, waehle] = useState(null);
  if (!spiel) return <main className="hb"><Lernclub waehlen={waehle} tage={probeLerntage()} schliessen={() => location.assign('/?dev=hub')}/></main>;
  return <main className="hb"><Lernpfad key={spiel} spiel={spiel} deck={DECKS[0]} onSpielwechsel={waehle} onClose={() => waehle(null)} onUebung={() => {}} onGeaendert={() => {}} /></main>;
}
createRoot(document.getElementById('root')).render(<Vorschau />);
