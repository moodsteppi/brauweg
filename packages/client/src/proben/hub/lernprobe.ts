import { api } from '../../api';
import type { Lektion, LernpfadAnsicht } from '../../lernen/sicht';
import type { LernSpiel } from '../../lernen/spiele';

type Kurse = Record<LernSpiel, Lektion[]>;
let geladen: Promise<Kurse> | undefined;
function inhalte() {
  geladen ??= fetch('/entwuerfe/lernprobe/kurse.json').then(r => {
    if (!r.ok) throw new Error('Lokale Kursdaten fehlen');
    return r.json() as Promise<Kurse>;
  }).catch((err: unknown) => { geladen = undefined; throw err; });
  return geladen;
}

export function probeLerntage() { return Number(erledigt.size > 0); }

const erledigt = new Set<string>(JSON.parse(sessionStorage.getItem('lernprobe-fortschritt') || '[]'));
async function ansicht(spiel: LernSpiel): Promise<LernpfadAnsicht> {
  const kurse = await inhalte();
  const gelernt = erledigt.size > 0;
  return {
    lektionen: kurse[spiel].map(({id, titel, kurz, uebung}) => ({ id, titel, kurz, uebung: !!uebung, erledigt: erledigt.has(spiel + ':' + id) })),
    serie: {serie: Number(gelernt), beste: Number(gelernt), heuteGespielt: gelernt, brauchtSchutz: false, schutzFrei: true},
    ziel: 7, belohnt: false, outfit: [],
  };
}
export function aktiviereLernprobe() {
  api.lernpfad = async (spiel = 'doppelkopf') => ansicht(spiel);
  api.lektion = async (id, spiel = 'doppelkopf') => {
    const lektion = (await inhalte())[spiel].find(l => l.id === id);
    if (!lektion) throw new Error('Unbekannte Lektion');
    return lektion;
  };
  api.lektionFertig = async (id, spiel = 'doppelkopf') => {
    const neuerTag = erledigt.size === 0;
    erledigt.add(spiel + ':' + id);
    sessionStorage.setItem('lernprobe-fortschritt', JSON.stringify([...erledigt]));
    return {serie: 1, neuerTag, geschuetzt: false, belohnung: false, pfad: await ansicht(spiel)};
  };
  api.lernUebung = async () => { window.alert('Die lokale Vorschau zeigt die Lektionen. Für den Bot-Tisch brauchst du den Spielserver.'); return {tableId: ''}; };
}
