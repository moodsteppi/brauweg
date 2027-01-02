import type { GameSummary } from '../api';
import { inAppSichtbar } from '../app-sichtbar';
import { inApp } from '../laufzeit';
import { imKalender, imUmfang } from '../umfang';
import { hatText, t } from '../i18n';
import { MODI, RAID_TEAMS, type Modus } from './lobby';

import { zeichnung } from '../illustrationen';

const HEIMTISCHE = new Set([
  'doppelkopf', 'wizard', 'cambio', 'feldherr', 'skat', 'mememory', 'easypoker',
  'filler', 'eiland', 'tafelrunde', 'golf', 'partykiste', 'brochess', 'brobluff', 'kegeln', 'kart', 'brolegends', 'dreckbro', 'wuerfelglanz', 'bauernskat', 'maumau', 'schwimmen', 'tabro',
]);

const ARENA_NAMEN: Readonly<Record<string, string>> = { 'ice-clash': 'Bro Ice Clash', 'tanks-online': 'BroTanks Online' };

/** Wie ein Spiel heißt, auch wenn es hier nicht im Katalog steht; null, wenn diese Fassung es nicht kennt. */
export function spielName(kennung: string): string | null {
  if (kennung === 'schuhkarton') return t('schuhkarton.titel');
  // In der App fehlt der Raid im Katalog, vorgeschlagen werden kann er dort trotzdem.
  if (kennung === 'raid') return 'Göttingen Raid';
  return ARENA_NAMEN[kennung] ?? (hatText(`game.${kennung}`) ? t(`game.${kennung}`) : null);
}

export function heimspiele(spiele: GameSummary[] | null, mitBock: boolean): Modus[] {
  const tische: Modus[] = spiele === null ? MODI.filter(m => HEIMTISCHE.has(m.spiel) && inAppSichtbar(m.spiel) && imKalender(m.spiel) && (m.spiel !== 'partykiste' || imUmfang('partykiste')) && (m.spiel !== 'tabro' || imUmfang('tabro')) && (m.spiel !== 'kegeln' || imUmfang('kegeln')) && (m.spiel !== 'kart' || imUmfang('kart')) && (m.spiel !== 'brolegends' || imUmfang('brolegends'))) :
    spiele.filter(g => HEIMTISCHE.has(g.id) && g.availability === 'playable' && g.seatCounts.length && inAppSichtbar(g.id) && imKalender(g.id)).map(g => {
      const bekannt = MODI.find(m => m.spiel === g.id);
      const kategorie = ['easypoker','brobluff'].includes(g.id) ? 'karten' : g.id === 'feldherr' ? 'echtzeit' : 'denken';
      return { ...bekannt, spiel: g.id, name: bekannt?.name ?? t(g.nameKey), kategorie: bekannt?.kategorie ?? kategorie,
        min: Math.min(...g.seatCounts), max: Math.max(...g.seatCounts) };
    });
  const extras: Modus[] = [];
  function extra(spiel: string, name: string, bild: string, ziel: string, kategorie: Modus['kategorie'] = 'solo') {
    extras.push({spiel, name, bild, ziel, kategorie, min: 1, max: kategorie === 'arena' ? 4 : 1});
  }
  // Schwimmen ist seit dem 05.12.2026 ein Tisch wie die anderen Kartenspiele (game-schwimmen), nicht mehr nur ein Spiel auf einem Gerät.
  if (imUmfang('browort')) {
    extras.push({spiel:'browort', name:'Browort', bild:'/hub/browort-icon.webp', kategorie:'denken', ziel:'solo', min:1, max:1,
      arten:[{id:'klassisch', name:t('sg.art.browortKlassisch')}, {id:'quadorle',name:'Quadorle'}]});
  }
  if (imUmfang('clanwort')) extra('clanwort', t('sg.clanwort'), '/hub/browort-icon.webp', 'solo', 'denken');
  if (imUmfang('kartenmanufaktur')) extra('kartenmanufaktur','Kartenmanufaktur','/manufaktur/werkstatt-hero.webp','solo');
  if (imUmfang('brosiedler')) extra('brosiedler',t('brosiedler.titel'),'/brosiedler/titel.webp','solo');
  if (mitBock && imUmfang('mehrkampf')) extra('mehrkampf',t('modus.mehrkampf'),'/hub/banner-mehrkampf.webp','solo','party');
  // Göttingen Raid: eigene Seite /raid/ mit 24 Plätzen (Server rechnet, Bots füllen auf). Nur Browser und PC-Client —
  // die App-Bündel lassen die ~78 MB Weltdaten weg; ohne UMFANG (staging) da, in der Produktion erst mit `raid`.
  if (imUmfang('raid') && !inApp) extras.push({spiel:'raid', name:'Göttingen Raid', bild:'/raid/titel.webp', ziel:'/raid/', kategorie:'echtzeit', min:1, max:24,
    // Teamgröße wie eine Spielart (Robin, 20.12.2026): gewählt im Modus-Blatt, die Lobby zeigt „Göttingen Raid · Duo“.
    arten: RAID_TEAMS});
  // Schuhkarton: ein Alien gegen bis zu vier oder zwei gegen bis zu sechs Menschen, eigene Seite mit eigenem Warteraum; Bots füllen auf.
  if (imUmfang('schuhkarton')) extras.push({spiel:'schuhkarton', name:t('schuhkarton.titel'), bild:'/schuhkarton/titel.svg', ziel:'/schuhkarton', kategorie:'echtzeit', min:1, max:8});
  if (imKalender('ice-clash')) {
    extra('ice-clash',ARENA_NAMEN['ice-clash']!,'/ice-clash/titel.webp','/ice-clash?schnell=1','arena');
    extra('tanks-online',ARENA_NAMEN['tanks-online']!,'/broremote/ausbau/tanks.webp','/tanks-online?schnell=1','arena');
  }
  return [...tische,...extras].map(m => ({
    ...m, bild: zeichnung(m.spiel) ?? m.bild,
  }));
}
