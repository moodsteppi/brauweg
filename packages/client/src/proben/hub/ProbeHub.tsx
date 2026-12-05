import { aktiviereLernprobe, probeLerntage } from './lernprobe';
import { useState } from 'react';
import { ApiError, api, SLOTS, WAPPEN, type ActiveTable, type Angebote, type Getragen, type Shop, type Kauftruhe, type Me, type Schnellspielstand, type Slot, type Suchstand, type WarView, type WegGrad, type WegStufe } from '../../api';
import { GameSelect, type Tab } from '../../screens/GameSelect';
import { EinstiegKontext, type EinstiegUmfeld } from '../../screens/EinstiegEcke';
import { ProbeEinstieg } from './ProbeEinstieg';
import { useSprache } from '../../i18n/useSprache';
import { probeKonto } from '../../screens/probe-konto';
import MARKT_PROBE from './markt-probe.json';
import type { Tagesmarkt, MarktAngebot } from '../../api';

/**
 * Probe: das neue Hub mit dem Beispielkonto aus dem Entwurf (Fassung 4).
 *
 * Nur im Dev-Server (`/?dev=hub`). Der Zweck ist der Vergleich mit dem
 * Bauplan: dieselben Zahlen wie im Entwurf, damit man Seite und Bild
 * nebeneinanderlegen kann und nur noch die Gestaltung vergleicht. Spiele,
 * Online-Zahl und Rangliste kommen weiter vom (lokalen) Server.
 */
/*
 * Ohne Anmeldung liefert der Server keine Aufgaben und Truhen. Die Probe setzt
 * deshalb Beispieldaten ein — die Aufgaben und Truhen, die es laut Code wirklich
 * gibt (FAKTENBLATT.md), mit dem Stand des Beispielkontos (Stufe 12).
 */
const AUFGABE = (id: string, ziel: number, fortschritt: number, betrag: number, abgeholt = false) => ({
  id,
  nameKey: `quest.${id}`,
  hinweisKey: `quest.${id}.hint`,
  ziel,
  fortschritt,
  fertig: fortschritt >= ziel,
  abgeholt,
  belohnung: { waehrung: 'coins' as const, betrag },
});
aktiviereLernprobe();

api.quests = async () => ({
  tag: '2026-09-26',
  offeneBelohnung: 10,
  aufgaben: [
    AUFGABE('partie-spielen', 1, 1, 5),
    AUFGABE('drei-partien', 3, 2, 15),
    AUFGABE('partie-gewinnen', 1, 0, 10),
    AUFGABE('doppelkopf-am-tag', 1, 1, 5),
    AUFGABE('zauberer-am-tag', 1, 0, 5),
    AUFGABE('karten-legen', 60, 42, 10),
    AUFGABE('pro-subway-laufen', 1, 1, 5, true),
    AUFGABE('pro-subway-muenzen', 15, 6, 10),
  ],
});
const TRUHE = (id: string, art: 'tag' | 'stufe', grad: 'holz' | 'bronze' | 'silber' | 'gold' | 'diamant', von: number, bis: number, abStufe: number | null, zustand: 'offen' | 'geholt' | 'zu') => ({
  id,
  art,
  grad,
  von,
  bis,
  offen: zustand !== 'zu',
  geholt: zustand === 'geholt',
  coins: zustand === 'geholt' ? Math.round((von + bis) / 2) : null,
  abStufe,
  fehltStufen: zustand === 'zu' && abStufe !== null ? abStufe - 12 : null,
});
api.chests = async () => ({
  tag: TRUHE('tag', 'tag', 'holz', 1, 3, null, 'offen'),
  stufen: [
    TRUHE('s12', 'stufe', 'silber', 10, 20, 12, 'geholt'),
    TRUHE('s16', 'stufe', 'silber', 10, 20, 16, 'zu'),
    TRUHE('s20', 'stufe', 'gold', 25, 45, 20, 'zu'),
  ],
});

/*
 * Trophäenweg für die Probe: Stand 773 (die Summe der Beispielstatistik
 * unten), Stufen und Belohnungen wie im Katalog des Servers
 * (server/src/trophaeenweg-katalog.ts). Bis 500 ist alles geholt; 600, 700
 * und Schneefeld (750) warten, damit „Holen" an Checkpoint und Station zu
 * sehen ist. Holen verändert nur diese Liste — ohne Anmeldung gibt es am
 * Server nichts zu holen.
 */
const WEG_SPANNE = { bronze: [4, 8], silber: [10, 20], gold: [25, 45], diamant: [60, 100] } as const;
const WEG_STUFE = (
  schwelle: number,
  art: WegStufe['art'],
  grad: WegGrad | null,
  gegenstand: string | null,
  geholt: boolean,
): WegStufe => ({
  schwelle,
  art,
  truhe: grad ? { grad, von: WEG_SPANNE[grad][0], bis: WEG_SPANNE[grad][1] } : null,
  muenzen: grad ? null : 25,
  gegenstand,
  erreicht: schwelle <= 773,
  geholt,
  coins: geholt ? (grad ? WEG_SPANNE[grad][0] + 2 : 25) : null,
});
const probeWeg: WegStufe[] = [
  WEG_STUFE(100, 'station', 'bronze', 'hut-strohhut', true),
  WEG_STUFE(200, 'checkpoint', null, null, true),
  WEG_STUFE(250, 'station', 'silber', 'ruecken-sommerwiese', true),
  WEG_STUFE(300, 'checkpoint', null, null, true),
  WEG_STUFE(400, 'checkpoint', null, null, true),
  WEG_STUFE(500, 'station', 'gold', 'szene-kaminzimmer', true),
  WEG_STUFE(600, 'checkpoint', null, null, false),
  WEG_STUFE(700, 'checkpoint', null, null, false),
  WEG_STUFE(750, 'station', 'gold', 'blatt-winterhof', false),
  WEG_STUFE(800, 'checkpoint', null, null, false),
  WEG_STUFE(900, 'checkpoint', null, null, false),
  WEG_STUFE(1000, 'station', 'diamant', 'aura-sterne', false),
  { ...WEG_STUFE(1250, 'weiter', 'diamant', null, false), muenzen: 100 },
];
api.weg = async () => ({
  trophaeen: 773,
  stufen: probeWeg.map((s) => ({ ...s })),
  bereit: probeWeg.filter((s) => s.erreicht && !s.geholt).length,
});
api.wegHolen = async (schwelle) => {
  const stufe = probeWeg.find((s) => s.schwelle === schwelle)!;
  const coins = (stufe.truhe ? Math.round((stufe.truhe.von + stufe.truhe.bis) / 2) : 0) + (stufe.muenzen ?? 0);
  Object.assign(stufe, { geholt: true, coins });
  return { schwelle, grad: stufe.truhe?.grad ?? null, coins, gegenstand: stufe.gegenstand, gegenstandNeu: true, stand: 2480 + coins };
};

/*
 * Shop-Daten für die Probe: Preise und Namen wie im Code (FAKTENBLATT.md,
 * Abschnitt 6 und 10), Besitz wie beim Beispielkonto.
 */
const BLATT_PREIS: Record<string, number> = {
  text: 0, minimal2: 0, minimal4: 0, klassisch: 0, zauberwald: 0,
  eiche: 600, winterhof: 600, sommerwiese: 600, kupferstich: 800, schiefer: 800,
  nachthimmel: 1000, rubin: 1200, smaragd: 1200, koeniglich: 1600, pinguin: 2000,
};
const EIGENE_BLAETTER = new Set(['text', 'minimal2', 'minimal4', 'klassisch', 'zauberwald', 'nachthimmel']);
const SZENEN_PREIS: [string, number][] = [
  ['stube', 0], ['filz-blau', 0], ['filz-rot', 0], ['filz-grau', 0], ['holz-hell', 0], ['winter', 0], ['sommer', 0],
  ['nacht', 0], ['zauberturm', 0], ['sternenwiese', 0], ['wirtshaus', 250], ['kaminzimmer', 250], ['bibliothek', 350],
  ['berghuette', 350], ['gartenlaube', 350], ['herbst', 450], ['marmor', 600], ['samt-blau', 600], ['kapitaen', 600], ['basar', 900],
];
const TEILE: [Slot, string, number, boolean][] = [
  ['hut', 'hut-wollmuetze', 0, true], ['hut', 'hut-strohhut', 120, false], ['hut', 'hut-zylinder', 250, true], ['hut', 'hut-bergsteiger', 400, false], ['hut', 'hut-krone', 0, false], ['hut', 'hut-partyhut', 0, false], ['hut', 'hut-fliegerkappe', 220, true], ['hut', 'hut-goldhelm', 0, false],
  ['brille', 'brille-keine', 0, true], ['brille', 'brille-sonnenbrille', 140, true], ['brille', 'brille-lesebrille', 140, false], ['brille', 'brille-taucherbrille', 220, false], ['brille', 'brille-skibrille', 320, false], ['brille', 'brille-monokel', 0, false], ['brille', 'brille-fliegerbrille', 180, true],
  ['oberteil', 'oberteil-pulli', 0, true], ['oberteil', 'oberteil-trikot', 120, false], ['oberteil', 'oberteil-weste', 200, false], ['oberteil', 'oberteil-regenjacke', 320, false], ['oberteil', 'oberteil-frack', 0, false], ['oberteil', 'oberteil-fliegerschal', 260, true],
  ['schuhe', 'schuhe-flossen', 0, true], ['schuhe', 'schuhe-gummistiefel', 100, false], ['schuhe', 'schuhe-turnschuhe', 180, false], ['schuhe', 'schuhe-schlittschuhe', 260, false], ['schuhe', 'schuhe-goldstiefel', 0, false],
  ['hand', 'hand-kakao', 0, true], ['hand', 'hand-kartenfaecher', 150, true], ['hand', 'hand-wanderstab', 220, false], ['hand', 'hand-laterne', 300, false], ['hand', 'hand-zauberstab', 0, false], ['hand', 'hand-kartenkiste', 675, true],
  ['aura', 'aura-glitzer', 0, true], ['aura', 'aura-blaetter', 200, false], ['aura', 'aura-schneeflocken', 280, false], ['aura', 'aura-funken', 380, false], ['aura', 'aura-sterne', 0, false], ['aura', 'aura-konfetti', 0, false], ['aura', 'aura-kondensstreifen', 380, true],
];
const preis = (coins: number) => ({ coins, gems: Math.ceil(coins / 15) });
const SKIN_TEILE: [string, number, 'gewoehnlich' | 'selten' | 'episch' | 'legendaer'][] = [
  ['skin-basis', 0, 'gewoehnlich'], ['skin-lea', 250, 'selten'], ['skin-mia', 300, 'selten'], ['skin-robin', 300, 'selten'],
  ['skin-eisvogel', 450, 'episch'], ['skin-tom', 450, 'episch'], ['skin-jonas', 600, 'legendaer'],
];
/**
 * Spind-Probe: Kaufen und Anziehen ohne Konto. Gekauft und getragen wird hier
 * im Speicher; `neuLaden` holt den Stand ins Konto. Robin ist schon gekauft
 * (wie im Entwurf), `&edelsteine=900` gibt mehr Edelsteine zum Ausprobieren.
 */
/**
 * Set-Teile wie im Serverkatalog (kosmetik.ts, Sets 05.12.2026): Platz,
 * Kennung, Edelsteine, Set. Die Bro-Teile gehören allen.
 */
const SET_STUECKE: [string, string, number, string | null][] = [
  ['hut', 'hut-bg-kappe', 0, null], ['brille', 'brille-bg-rund', 0, null], ['oberteil', 'oberteil-bg-muenze', 0, null],
  ['hut', 'hut-eisvogel-zylinder', 320, 'skin-eisvogel'], ['hals', 'hals-eisvogel-fliege', 220, 'skin-eisvogel'],
  ['hut', 'hut-robin-schiebermuetze', 200, 'skin-robin'], ['oberteil', 'oberteil-robin-pullunder', 200, 'skin-robin'],
  ['hut', 'hut-mia-bluete', 160, 'skin-mia'], ['hals', 'hals-mia-schal', 220, 'skin-mia'],
  ['hut', 'hut-tom-fliegerhaube', 320, 'skin-tom'], ['hals', 'hals-tom-schal', 220, 'skin-tom'],
  ['hut', 'hut-lea-bommelmuetze', 250, 'skin-lea'], ['hut', 'hut-jonas-dreispitz', 600, 'skin-jonas'],
];
const BRO_SET = ['hut-bg-kappe', 'oberteil-bg-muenze', 'brille-bg-rund'];
const setTeilBesessen = (id: string): boolean => {
  const eintrag = SET_STUECKE.find(([, k]) => k === id);
  return !!eintrag && (eintrag[2] === 0 || spindProbe.besitz.has(id) || (!!eintrag[3] && spindProbe.besitz.has(eintrag[3])));
};
/** Was man am Pinguin sieht — dieselbe Regel wie `sichtbareTeile` am Server. */
const probeTeile = (a: Getragen): string[] => {
  const plaetze = ['oberteil', 'hals', 'brille', 'hut'] as const;
  const teile = plaetze.map((p) => (a as Record<string, string | undefined>)[p]).filter((id): id is string => !!id && SET_STUECKE.some(([, k]) => k === id));
  const hatZeilen = plaetze.some((p) => (a as Record<string, string | undefined>)[p]);
  if (a.skin && a.skin !== 'skin-basis') return SET_STUECKE.filter(([, , , set]) => set === a.skin).map(([, k]) => k);
  if (!a.skin && !hatZeilen) return [...BRO_SET];
  return teile;
};
const spindProbe = {
  // Robin ist gekauft und noch als alter Skin getragen — die Probe zeigt so,
  // wie ein Bestandskonto in die Sets kommt (`&edelsteine=900` zum Kaufen).
  besitz: new Set<string>(['skin-robin']),
  avatar: { skin: 'skin-robin' } as Getragen,
  gems: Number(new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search).get('edelsteine') ?? 35),
};
api.wear = async (slot, itemId) => {
  const neu: Getragen = { ...spindProbe.avatar };
  if (itemId === null) delete neu[slot];
  else neu[slot] = itemId;
  spindProbe.avatar = neu;
  return { ok: true as const, avatar: neu };
};
api.buyItem = async (id, waehrung) => {
  // Kaufbare Lobby-Emotes wie im Serverkatalog (tischware.ts): Schneeball, 120 Edelsteine.
  const setTeil = SET_STUECKE.find(([, k]) => k === id);
  const skin = SKIN_TEILE.find(([k]) => k === id) ?? (setTeil ? [id, setTeil[2], 'selten'] as const : undefined) ?? (id === 'lobbyemote-schneeball' ? [id, 120, 'selten'] as const : undefined);
  if (!skin) return { itemId: id, bezahlt: 0, waehrung, stand: spindProbe.gems };
  if (spindProbe.gems < skin[1]) throw new ApiError('gemsInsufficient', 'fehler.gemsInsufficient', 409);
  spindProbe.gems -= skin[1];
  spindProbe.besitz.add(id);
  return { itemId: id, bezahlt: skin[1], waehrung, stand: spindProbe.gems };
};
/**
 * Sonderangebote wie `server/src/angebote.ts` im Advent: Winterpaket und
 * Startpaket gegen Edelsteine, Paket der Woche gegen Münzen, Deal des Tages.
 * Gekauft wird im Speicher wie im Spind.
 */
const angeboteProbe = { gekauft: new Set<string>(), start: false };
const probeAngebote = (): Angebote => {
  const hat = (id: string) => ({ id, besessen: spindProbe.besitz.has(id) });
  return {
    pakete: [
      { id: 'paket-winter', art: 'saison', nameKey: 'angebot.paket-winter', waehrung: 'gems', stuecke: ['aura-schneeflocken', 'schuhe-schlittschuhe', 'lobbyemote-schneeball'].map(hat), muenzen: 500, wert: 192, preis: 129, gekauft: angeboteProbe.gekauft.has('paket-winter'), endetAm: '2027-01-06T23:00:00.000Z' },
      { id: 'paket-start', art: 'start', nameKey: 'angebot.paket-start', waehrung: 'gems', stuecke: [hat('skin-lea')], muenzen: 1500, wert: 350, preis: 199, gekauft: angeboteProbe.gekauft.has('paket-start'), endetAm: null },
      { id: 'woche-kaminabend', art: 'woche', nameKey: 'angebot.woche-kaminabend', waehrung: 'coins', stuecke: ['blatt-eiche', 'szene-kaminzimmer', 'ruecken-schiefer'].map(hat), muenzen: 0, wert: 1065, preis: 799, gekauft: angeboteProbe.gekauft.has('woche-kaminabend'), endetAm: '2026-12-13T23:00:00.000Z' },
    ],
    deal: { itemId: 'skin-tom', slot: 'skin', seltenheit: 'episch', normalpreis: 450, preis: 338, rabatt: 25, besessen: spindProbe.besitz.has('skin-tom'), endetAm: '2026-12-10T23:00:00.000Z' },
    startgeschenk: { betrag: 50, geholt: angeboteProbe.start },
  };
};
api.buyAngebot = async (angebotId) => {
  const paket = probeAngebote().pakete.find((p) => p.id === angebotId);
  if (!paket || paket.preis === null) throw new ApiError('angebotUnbekannt', 'error.angebotUnbekannt', 404);
  if (paket.waehrung === 'gems') {
    if (spindProbe.gems < paket.preis) throw new ApiError('gemsInsufficient', 'fehler.gemsInsufficient', 409);
    spindProbe.gems -= paket.preis;
  }
  angeboteProbe.gekauft.add(angebotId);
  for (const s of paket.stuecke) spindProbe.besitz.add(s.id);
  return { angebotId, waehrung: paket.waehrung, bezahlt: paket.preis, stuecke: paket.stuecke.map((s) => s.id), muenzen: paket.muenzen, stand: { coins: 2480, gems: spindProbe.gems, broJetons: 0 } };
};
api.startgeschenk = async () => {
  angeboteProbe.start = true;
  spindProbe.gems += 50;
  return { gems: 50, stand: { coins: 2480, gems: spindProbe.gems, broJetons: 0 } };
};
function setRegal(slot: string) {
  return SET_STUECKE.filter(([s]) => s === slot).map(([s, id, gems, set]) => ({
    id, slot: s as Slot, nameKey: `kosmetik.${id}`, seltenheit: (gems === 0 ? 'gewoehnlich' : 'selten') as 'gewoehnlich' | 'selten',
    preis: { coins: gems * 15, gems }, besessen: setTeilBesessen(id), geschenk: false, ...(set ? { set } : {}),
  }));
}
api.shop = async () => ({
  muenzpakete: [{"id":"muenzen-klein","nameKey":"shop.muenzen-klein","gibt":{"waehrung":"coins","betrag":500},"cents":null,"gems":35,"coins":null,"bonus":null,"kaufbar":true},{"id":"muenzen-mittel","nameKey":"shop.muenzen-mittel","gibt":{"waehrung":"coins","betrag":1500},"cents":null,"gems":100,"coins":null,"bonus":5,"kaufbar":true},{"id":"muenzen-gross","nameKey":"shop.muenzen-gross","gibt":{"waehrung":"coins","betrag":4000},"cents":null,"gems":250,"coins":null,"bonus":12,"kaufbar":true}],
  jetonpakete: [{"id":"brojetons-klein","nameKey":"shop.brojetons-klein","gibt":{"waehrung":"broJetons","betrag":500},"cents":null,"gems":null,"coins":40,"bonus":null,"kaufbar":true},{"id":"brojetons-mittel","nameKey":"shop.brojetons-mittel","gibt":{"waehrung":"broJetons","betrag":1500},"cents":null,"gems":null,"coins":100,"bonus":20,"kaufbar":true},{"id":"brojetons-gross","nameKey":"shop.brojetons-gross","gibt":{"waehrung":"broJetons","betrag":5000},"cents":null,"gems":null,"coins":280,"bonus":43,"kaufbar":true}],
  edelsteinpakete: [{"id":"edelsteine-klein","nameKey":"shop.edelsteine-klein","gibt":{"waehrung":"gems","betrag":50},"cents":299,"gems":null,"coins":null,"bonus":null,"kaufbar":false},{"id":"edelsteine-mittel","nameKey":"shop.edelsteine-mittel","gibt":{"waehrung":"gems","betrag":150},"cents":799,"gems":null,"coins":null,"bonus":12,"kaufbar":false},{"id":"edelsteine-gross","nameKey":"shop.edelsteine-gross","gibt":{"waehrung":"gems","betrag":400},"cents":1899,"gems":null,"coins":null,"bonus":26,"kaufbar":false}],
  paesse: [{"id":"vip-pass","nameKey":"shop.vip-pass","gibt":null,"cents":499,"gems":null,"coins":null,"bonus":null,"kaufbar":false},{"id":"season-pass","nameKey":"shop.season-pass","gibt":null,"cents":null,"gems":150,"coins":null,"bonus":null,"kaufbar":false}],
  truhen: [{"id":"truhe-silber","grad":"silber","nameKey":"truhe.silber","gems":25,"von":250,"bis":500},{"id":"truhe-gold","grad":"gold","nameKey":"truhe.gold","gems":60,"von":650,"bis":1150},{"id":"truhe-diamant","grad":"diamant","nameKey":"truhe.diamant","gems":150,"von":1700,"bis":2800}] as Kauftruhe[],
  kurs: 15,
  angebote: probeAngebote(),
  regale: (SLOTS.map((slot) => ({
    slot,
    stuecke: [
      ...TEILE.filter(([s]) => s === slot).map(([s, id, coins, besessen]) => ({
        id, slot: s, nameKey: `kosmetik.${id}`, seltenheit: 'gewoehnlich' as const, preis: preis(coins), besessen, geschenk: false,
      })),
      ...setRegal(slot),
    ],
  })) as Shop['regale']).concat([{ slot: 'hals', stuecke: setRegal('hals') } as unknown as Shop['regale'][number], {
    // Skins wie im Serverkatalog (kosmetik.ts); Besitz aus der Spind-Probe unten.
    slot: 'skin',
    stuecke: SKIN_TEILE.map(([id, gems, seltenheit]) => ({
      id, slot: 'skin' as const, nameKey: `kosmetik.${id}`, seltenheit, preis: { coins: gems * 15, gems }, besessen: gems === 0 || spindProbe.besitz.has(id), geschenk: false,
    })),
  }]),
  tischware: [
    { id: 'lobbyemote-schneeball', art: 'lobbyemote' as const, wert: 'schneeball', nameKey: 'lobbyemote.schneeball', seltenheit: 'selten', preis: { coins: 1800, gems: 120 }, besessen: spindProbe.besitz.has('lobbyemote-schneeball') },
    ...Object.entries({standard:0,eiche:200,winterhof:200,sommerwiese:200,kupferstich:300,schiefer:300,nachthimmel:400,rubin:500,smaragd:500,koeniglich:700,pinguin:900}).map(([wert,coins])=>({
      id:`ruecken-${wert}`,art:'ruecken' as const,wert,nameKey:`ruecken.${wert}`,seltenheit:'gewoehnlich',preis:preis(coins),besessen:wert==='standard'||wert==='nachthimmel',
    })),
    ...Object.entries(BLATT_PREIS).map(([wert, coins]) => ({
      id: `blatt-${wert}`, art: 'blatt' as const, wert, nameKey: `deck.${wert}`, seltenheit: 'gewoehnlich', preis: preis(coins), besessen: coins === 0 || EIGENE_BLAETTER.has(wert),
    })),
    ...SZENEN_PREIS.map(([wert, coins]) => ({
      id: `szene-${wert}`, art: 'szene' as const, wert, nameKey: `szene.${wert}`, seltenheit: 'gewoehnlich', preis: preis(coins), besessen: coins === 0 || wert === 'wirtshaus',
    })),
    ...([['weihnachten', 600], ['jga', 800]] as const).map(([wert, coins]) => ({
      id: `party-paket-${wert}`, art: 'inhaltspaket' as const, wert, nameKey: `paket.${wert}`, seltenheit: 'selten', preis: preis(coins), besessen: false,
      inhalt: { spiel: 'partykiste', feld: 'paket' },
    })),
    // Die ersten sechs Wappen hat jeder, die übrigen gibt es im Shop.
    ...WAPPEN.map((wert, i) => ({
      id: `wappen-${wert}`, art: 'wappen' as const, wert, nameKey: `wappen.${wert}`, seltenheit: 'gewoehnlich', preis: preis(i < 6 ? 0 : 300), besessen: i < 6 || wert === 'wappen-12',
    })),
  ],
});

/* Clan für die Probe: Name, Wahlspruch und Kriegsstand wie im Entwurf, Regeln wie im Code. */
const MITGLIED = (accountId: string, displayName: string, role: 'admin' | 'vize' | 'elder' | 'member', trophies: number) => ({
  accountId, displayName, role, trophies, since: '2026-08-01', hasAvatar: false,
});
api.club = async () => ({
  id: 'probe-clan',
  name: 'Die Stichhaltigen',
  crest: 'wappen-12',
  motto: 'Wer bedient, gewinnt.',
  joinMode: 'on_request' as const,
  minTrophies: 200,
  members: 18,
  maxMembers: 50,
  trophies: 8420,
  myRole: 'admin' as const,
  memberList: [
    MITGLIED('a1', 'Eisvogel', 'admin', 1840),
    MITGLIED('a2', 'Kiebitz', 'vize', 1612),
    MITGLIED('a3', 'Zaunkönig', 'elder', 1377),
    MITGLIED('a4', 'Rotkehlchen', 'member', 1102),
  ],
  requests: [MITGLIED('r1', 'Stieglitz', 'member', 310), MITGLIED('r2', 'Dohle', 'member', 245)],
  defaultRuleSetId: null,
});
// Der lokale Gestaltungs-Chat bleibt vollständig in dieser Probe, ohne echte Nachrichten.
const probeNachrichten: import('../../api').ChatMessage[] = [{
  id: 'probe-nachricht', kind: 'text', accountId: 'a2', displayName: 'Kiebitz',
  hasAvatar: false, body: 'Willkommen in unserer Clanhalle!', deleted: false,
  createdAt: new Date().toISOString(),
}];
api.clubMessages = async (_id, seit) => ({ messages: probeNachrichten.filter(n => !seit || n.createdAt > seit) });
api.postClubMessage = async (_id, body) => {
  const nachricht: import('../../api').ChatMessage = { id: `probe-${probeNachrichten.length}`, kind: 'text',
    accountId: 'a1', displayName: 'Eisvogel', hasAvatar: false, body, deleted: false, createdAt: new Date().toISOString() };
  probeNachrichten.push(nachricht);
  return nachricht;
};
api.deleteClubMessage = async (_id, id) => {
  const nachricht = probeNachrichten.find(n => n.id === id);
  if (nachricht) { nachricht.deleted = true; nachricht.body = null; }
  return { ok: true };
};
/*
 * Kriegsstand je nach `&krieg=`: laeuft (Standard), suche, angefragt, keiner,
 * anfrage (ein anderer Clan fordert heraus) — die vier Zustände aus
 * ClanKrieg.tsx plus die offene Herausforderung.
 */
const PROBE = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
// Eigenstaendige Vorschau fuer Bilder und Abstimmzustaende, ohne echtes Konto.
if (PROBE.has('abstimmung')) {
  const gewaehlt = new Set<string>(['schafkopf']);
  const geplant = ['schafkopf', 'romme', 'maumau', 'backgammon', 'bauernskat', 'phase10'];
  api.games = async () => [
    // DreckBro steht seit dem 04.11.2026 unter den spielbaren statt unter den geplanten.
    ...['doppelkopf', 'skat', 'dreckbro'].map(id => ({ id, nameKey: `game.${id}`, availability: 'playable' as const, seatCounts: [4], votes: 0, abstimmbar: false })),
    ...geplant.map((id, i) => ({ id, nameKey: `game.${id}`, availability: 'preview' as const, seatCounts: [2, 3, 4],
      votes: 32 - i * 3 + (gewaehlt.has(id) ? 1 : 0), meineStimme: gewaehlt.has(id), abstimmbar: true })),
    // Den Mehrkampf kuendigt der Server auf beiden Plattformen an (abstimmModiFuer).
    { id: 'mehrkampf', nameKey: 'modus.mehrkampf', availability: 'preview' as const, seatCounts: [2, 8],
      votes: 12 + (gewaehlt.has('mehrkampf') ? 1 : 0), meineStimme: gewaehlt.has('mehrkampf'), abstimmbar: true },
  ];
  api.vote = async id => { gewaehlt.add(id); return { ok: true }; };
}

if (PROBE.has('farbduell')) {
  api.games = async () => [{ id: 'filler', nameKey: 'game.filler', availability: 'playable', seatCounts: [2], votes: 0, abstimmbar: false }];
}

// Kontofreie Produktvorschau. Die Auswahl wurde aus dem echten Serverkatalog erzeugt.
if (PROBE.has('markt')) {
  api.games = async () => ['doppelkopf', 'skat', 'brochess'].map(id => ({ id, nameKey: `game.${id}`, availability: 'playable' as const, seatCounts: id === 'doppelkopf' ? [4] : id === 'skat' ? [3] : [2], votes: 0 }));
  api.ranking = async () => [];
  const aufgedeckt = new Set<string>(), gekauft = new Set<string>();
  let gratis = false, holz = false;
  const shopVorher = api.shop;
  api.shop = async () => {
    const shop = await shopVorher();
    const schach = { id: 'blatt-schach-pinguin', art: 'blatt' as const, wert: 'schach-pinguin', nameKey: 'blatt.schach-pinguin', seltenheit: 'episch', preis: { coins: 1600, gems: 107 }, besessen: gekauft.has('blatt-schach-pinguin') };
    return { ...shop, tischware: [...shop.tischware.filter(w => w.id !== schach.id).map(w => ({ ...w, besessen: gekauft.has(w.id) || w.besessen })), schach] };
  };
  const tage = () => {
    const tag = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    let a = Date.now(), b = a + 27 * 3600000;
    while (b - a > 1000) { const m = Math.floor((a + b) / 2); if (new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(m)) === tag) a = m; else b = m; }
    return { tag, wechseltAm: new Date(b).toISOString() };
  };
  api.tagesmarkt = async (): Promise<Tagesmarkt> => ({ ...tage(), serverZeit: new Date().toISOString(), gratisMuenzen: { betrag: 25, geholt: gratis },
    angebote: (MARKT_PROBE as MarktAngebot[]).map(a => {
      const offen = a.aufgedeckt || aufgedeckt.has(a.id);
      return { ...a, aufgedeckt: offen, artikel: offen ? a.artikel : null, preis: offen ? a.preis : null, normalpreis: offen ? a.normalpreis : null, besessen: !!a.artikel && gekauft.has(a.artikel.id) };
    }) });
  api.marktAufdecken = async id => { aufgedeckt.add(id); return api.tagesmarkt(); };
  api.marktGratis = async () => { gratis = true; return { coins: 25, stand: 2505 }; };
  // Edelsteine gehen an den Spind-Kauf oben (Besitz und Stand im Speicher), Münzen an den Markt.
  const kaufMitSteinen = api.buyItem;
  api.buyItem = async (id, waehrung, tag) => { if (waehrung === 'gems') return kaufMitSteinen(id, waehrung, tag); gekauft.add(id); return { itemId: id, bezahlt: MARKT_PROBE.find(a => a.artikel?.id === id)?.preis ?? 0, waehrung, stand: 1000 }; };
  const truhenVorher = api.chests;
  api.chests = async () => { const truhen = await truhenVorher(); return { ...truhen, tag: { ...truhen.tag, geholt: holz } }; };
  api.openChest = async () => { holz = true; return { chestId: 'tag', grad: 'holz', coins: 3, stand: 2483 }; };
}

const WIR = { clubId: 'probe-clan', name: 'Die Stichhaltigen', crest: 'wappen-12', score: 31 };
const ASSE = { clubId: 'gegner', name: 'Die Asse', crest: 'wappen-7', score: 24 };
const KRIEG = (status: 'laeuft' | 'suche' | 'angefragt' | 'beendet', mehr: Partial<WarView> = {}) => ({
  id: `krieg-${status}`,
  status,
  wir: WIR,
  gegner: status === 'suche' ? null : ASSE,
  wirHabenGefordert: true,
  endsAt: status === 'laeuft' ? new Date(Date.now() + 31 * 3600000).toISOString() : null,
  ergebnis: null,
  beitraege: [],
  ...mehr,
});
api.clubWar = async () => {
  const art = PROBE.get('krieg') ?? 'laeuft';
  const letzter = KRIEG('beendet', { ergebnis: 'wir', wir: { ...WIR, score: 44 }, gegner: { ...ASSE, name: 'Kartenhaie', score: 29 } });
  return {
    aktuell:
      art === 'laeuft'
        ? KRIEG('laeuft', {
            beitraege: [
              { accountId: 'a1', displayName: 'Eisvogel', points: 12, games: 5 },
              { accountId: 'a2', displayName: 'Kiebitz', points: 10, games: 4 },
              { accountId: 'a3', displayName: 'Zaunkönig', points: 9, games: 6 },
            ],
          })
        : art === 'suche' || art === 'angefragt'
          ? KRIEG(art)
          : null,
    offeneAnfragen: art === 'anfrage' ? [KRIEG('angefragt', { id: 'anfrage-1', wirHabenGefordert: false })] : [],
    letzter: art === 'laeuft' ? null : letzter,
    darfFuehren: true,
  };
};

/* Clansuche für `&ohneclan`: vier Clans, bei einem liegt schon eine Anfrage. */
const CLAN = (id: string, name: string, crest: string, joinMode: 'open' | 'on_request', minTrophies: number, members: number, trophies: number) => ({
  id, name, crest, motto: null, joinMode, minTrophies, members, maxMembers: 50, trophies,
});
api.clubs = async (suche?: string) => {
  const alle = [
    CLAN('c1', 'Die Asse', 'wappen-7', 'open', 0, 23, 9120),
    CLAN('c2', 'Kartenhaie', 'wappen-3', 'on_request', 400, 41, 15230),
    CLAN('c3', 'Stammtisch Nord', 'wappen-15', 'on_request', 0, 8, 2210),
    CLAN('c4', 'Trumpf & Treue', 'wappen-5', 'open', 150, 17, 5480),
  ];
  return {
    clubs: suche ? alle.filter((c) => c.name.toLowerCase().includes(suche.toLowerCase())) : alle,
    pending: ['c2'],
  };
};

/* Gesamt-Rangliste für das Blatt aus „Heute" (ohne Anmeldung liefert der Server keine). */
api.overallRanking = async () =>
  (
    [
      ['x1', 'Kiebitz', 2130],
      ['x2', 'Zaunkönig', 1980],
      ['x3', 'Rotkehlchen', 1544],
      ['a1', 'Eisvogel', 773],
    ] as const
  ).map(([accountId, displayName, trophies], i) => ({
    rank: i === 3 ? 64 : i + 1,
    accountId,
    displayName,
    trophies,
    parties: 1,
    wins: 1,
    highestCheckpoint: 0,
  }));

/* Freunde und Stufen fürs Profil — ohne Anmeldung liefert der Server beides nicht. */
const SPIELER = (id: string, displayName: string) => ({ id, displayName });
api.friends = async () => ({
  friends: [SPIELER('f1', 'Kiebitz'), SPIELER('f2', 'Zaunkönig'), SPIELER('f3', 'Rotkehlchen')],
  incoming: [SPIELER('f4', 'Stieglitz')],
  outgoing: [SPIELER('f5', 'Dohle')],
});
api.levels = async () => ({
  stufe: 12,
  xp: 1720,
  imLevel: 180,
  fuerLevel: 260,
  leiter: Array.from({ length: 20 }, (_, i) => {
    const stufe = i + 1;
    const ab = Math.round(20 * i * i + 40 * i);
    return { stufe, ab, kosten: Math.round(40 * i + 60), erreicht: stufe <= 12, aktuell: stufe === 12 };
  }),
});

/*
 * `&tipp=Text|Text…`: tippt nacheinander auf Knöpfe, deren Name den Text
 * enthält — damit ein Bildschirmfoto auch Blätter und Unterseiten zeigt, an
 * die man sonst nur mit dem Finger kommt (Edge headless kann nicht tippen).
 */
function tippeNacheinander(ziele: string[]): void {
  let schritt = 0;
  const weiter = (): void => {
    const ziel = ziele[schritt];
    if (ziel === undefined) return;
    const knopf = [...document.querySelectorAll<HTMLElement>('button, [role="tab"]')].find((b) =>
      `${b.getAttribute('aria-label') ?? ''} ${b.textContent ?? ''}`.includes(ziel),
    );
    if (knopf) {
      knopf.click();
      schritt++;
    }
    window.setTimeout(weiter, 700);
  };
  window.setTimeout(weiter, 1200);
}
if (typeof window !== 'undefined' && PROBE.get('tipp')) {
  tippeNacheinander(PROBE.get('tipp')!.split('|'));
}

/* Sprachwahl ohne Server: Speichern gelingt immer, sonst stuende der Fehlersatz im Bild. */
api.setSprache = async () => ({ ok: true });

/*
 * Startseiten-Umbau (28.11.2026): Weiterspielen, Quick-Play, Zahnrad,
 * Favoriten und „Zuletzt gespielt" ohne Server.
 *
 *   &tisch=laeuft|wartet|pausiert|keiner   der Tisch, nach dem die Pop-ups fragen
 *   &schnell=suche|tisch|arena|keins|fehler  was Quick-Play antwortet
 *   &neu                                     Konto ohne Favoriten und Verlauf
 *   &bock                                    Bock-Kachel verdrahtet (sonst „Bald")
 *   &einstieg=doppelkopf|golf|…              gleich im Spieleinstieg (ProbeEinstieg.tsx)
 *
 * Der Stand liegt hier statt im Konto der Probe, weil `api.me` ihn frisch
 * liefern muss — so prüft die Probe auch das Auffrischen vor dem Pop-up.
 */
const TISCH_ART = PROBE.get('tisch') ?? 'laeuft';
const probeStand: {
  tisch: ActiveTable | null;
  favoriten: string[];
  schnellspiel: string[] | null;
  zuletzt: { spiel: string; am: string }[];
} = {
  tisch:
    TISCH_ART === 'keiner'
      ? null
      : {
          tableId: 'probe-tisch',
          gameId: 'doppelkopf',
          status: TISCH_ART === 'wartet' ? 'waiting' : 'running',
          paused: TISCH_ART === 'pausiert',
          visibility: 'public',
          maxRounds: 8,
          seats: 4,
        },
  favoriten: PROBE.has('neu') ? [] : ['doppelkopf', 'tanks-online'],
  schnellspiel: null,
  zuletzt: PROBE.has('neu')
    ? []
    : ['skat', 'browort', 'doppelkopf', 'ice-clash', 'filler', 'kartenmanufaktur'].map((spiel, i) => ({
        spiel,
        am: new Date(Date.now() - i * 3600000).toISOString(),
      })),
};
function probeVorlieben(): Pick<Me, 'activeTable' | 'vorlieben' | 'zuletzt'> {
  return {
    activeTable: probeStand.tisch,
    vorlieben: { favoriten: [...probeStand.favoriten], schnellspiel: probeStand.schnellspiel },
    zuletzt: probeStand.zuletzt,
  };
}
api.leaveTable = async () => {
  probeStand.tisch = null;
  return { ok: true };
};
api.favoritSetzen = async (spiel, an) => {
  probeStand.favoriten = an ? [...probeStand.favoriten.filter((id) => id !== spiel), spiel] : probeStand.favoriten.filter((id) => id !== spiel);
  return { favoriten: [...probeStand.favoriten] };
};
api.schnellspielKandidaten = async () => ({
  kandidaten: [
    { id: 'doppelkopf', art: 'tisch' as const, wartende: 3 },
    { id: 'skat', art: 'tisch' as const, wartende: 0 },
    { id: 'filler', art: 'tisch' as const, wartende: 1 },
    { id: 'brochess', art: 'tisch' as const, wartende: 0 },
    { id: 'dreckbro', art: 'tisch' as const, wartende: 0 },
    { id: 'tanks-online', art: 'arena' as const, wartende: 2 },
    { id: 'ice-clash', art: 'arena' as const, wartende: 0 },
  ],
});
api.schnellspielAuswahl = async (spiele) => {
  probeStand.schnellspiel = spiele;
  return { schnellspiel: spiele };
};
/* Eine Suche, in die nach drei und sieben Sekunden jemand einläuft; nach 30 s steht der Tisch. */
let sucheSeit = 0;
const sucheJetzt = (): Suchstand => {
  const vergangen = Date.now() - sucheSeit;
  const wartende = [
    { id: 'a1', name: 'Eisvogel', bildUrl: null },
    ...(vergangen > 3000 ? [{ id: 'x1', name: 'Kiebitz', bildUrl: null }] : []),
    ...(vergangen > 7000 ? [{ id: 'x2', name: 'Zaunkönig', bildUrl: null }] : []),
  ];
  return {
    sucht: vergangen < 30000,
    suchende: wartende.length,
    restMs: Math.max(0, 30000 - vergangen),
    tischId: vergangen >= 30000 ? 'probe-tisch-schnell' : null,
    wartende,
  };
};
api.schnellspielStarten = async (): Promise<Schnellspielstand> => {
  const art = PROBE.get('schnell') ?? 'suche';
  if (art === 'tisch') return { art: 'tisch', gameId: 'skat', tableId: 'probe-tisch-skat' };
  if (art === 'arena') return { art: 'arena', arena: 'tanks-online' };
  if (art === 'keins') throw new ApiError('kein_spiel', 'fehler.kein_spiel', 409);
  if (art === 'fehler') throw new Error('Probe: Quick-Play scheitert');
  sucheSeit = Date.now();
  return { art: 'suche', gameId: 'doppelkopf', stand: sucheJetzt() };
};
api.sucheStand = async () => sucheJetzt();
api.sucheAbbrechen = async () => ({ ok: true });
let probeKontoJetzt: Me | null = null;
api.me = async () => ({ ...probeKontoJetzt!, ...probeVorlieben() });
/* Ohne lokalen Server stünde der Spiele-Reiter leer da — dann eine Auswahl wie in der App. */
const gamesEcht = api.games;
api.games = async () => {
  try {
    return await gamesEcht();
  } catch {
    return ['doppelkopf', 'skat', 'filler', 'brochess', 'dreckbro', 'brobluff', 'wizard', 'tafelrunde'].map((id) => ({
      id,
      nameKey: `game.${id}`,
      availability: 'playable' as const,
      seatCounts: id === 'doppelkopf' ? [4, 5] : id === 'skat' ? [3] : id === 'brochess' ? [2] : [2, 4],
      votes: 0,
    }));
  }
};
const rankingEcht = api.ranking;
api.ranking = async (spiel) => rankingEcht(spiel).catch(() => []);

export function ProbeHub(): React.JSX.Element {
  // Wie die Wurzel App: Umschalten zeichnet das ganze Hub neu.
  useSprache();
  const [me, setMe] = useState(() => probeKonto({
    lernen: {serie: probeLerntage(), heuteGespielt: probeLerntage() > 0, belohnt: false, ziel: 7},
    displayName: 'Eisvogel',
    coins: 2480,
    gems: spindProbe.gems,
    avatar: spindProbe.avatar,
    teile: probeTeile(spindProbe.avatar),
    level: { stufe: 12, xp: 1720, imLevel: 180, fuerLevel: 260 },
    bereit: { truhen: 1, aufgaben: 2, weg: 3 },
    stats: [
      { gameId: 'doppelkopf', trophies: 412, parties: 146, wins: 71 },
      { gameId: 'skat', trophies: 188, parties: 64, wins: 29 },
      { gameId: 'partykiste', trophies: 96, parties: 18, wins: 7 },
      { gameId: 'wizard', trophies: 54, parties: 22, wins: 6 },
      { gameId: 'golf', trophies: 23, parties: 9, wins: 2 },
    ],
    // `&ohneclan`: die Clansuche statt der Halle.
    clubs: PROBE.has('ohneclan') ? [] : [{ id: 'probe-clan', name: 'Die Stichhaltigen' }],
    themes: { doppelkopf: { cardDeck: 'klassisch', tableScene: 'stube', cardBack: '' } },
    ...probeVorlieben(),
  }));
  // `/api/me` der Probe: das Konto mit dem Stand von oben (Tisch, Favoriten).
  probeKontoJetzt = me;
  /* Wie reload() in App.tsx: Nach Verlassen, Favorit oder Zahnrad kommt der neue Stand. */
  const neuLaden = (): void => setMe((alt) => ({ ...alt, lernen: {serie: probeLerntage(), heuteGespielt: probeLerntage() > 0, belohnt: false, ziel: 7}, ...probeVorlieben(), avatar: spindProbe.avatar, teile: probeTeile(spindProbe.avatar), gems: spindProbe.gems }));
  const nichts = (): void => undefined;
  const suche = new URLSearchParams(window.location.search);
  const anfangsTab = (suche.get('tab') as Tab | null) ?? undefined;
  const anfangsSpiel = suche.get('spiel') ?? undefined;
  const anfangsWeg = suche.has('weg');
  const anfangsHeute = suche.has('heute');
  /*
   * Der Spieleinstieg hinter einem Tipp auf ein Spiel (`&einstieg=golf` öffnet
   * ihn gleich). Zurück geht es wie in App.tsx in den Reiter „Spiele".
   */
  const [einstieg, setEinstieg] = useState<string | null>(() => suche.get('einstieg'));
  const [ausEinstieg, setAusEinstieg] = useState(false);
  const umfeld: EinstiegUmfeld = {
    me,
    onKontoNeu: neuLaden,
    onSammlung: () => setEinstieg(null),
  };
  // Im Browser gibt es keine Safe Area. Mit ?iphone stellt die Probe die eines
  // iPhone 14 (47 pt oben, 34 pt unten) nach, damit sie zum Bauplan passt.
  if (new URLSearchParams(window.location.search).has('iphone')) {
    document.documentElement.style.setProperty('--hb-probe-oben', '47px');
    document.documentElement.style.setProperty('--hb-probe-unten', '34px');
    // Genau 390 pt breit und links, damit ein Bildschirmfoto 1:1 neben den
    // Bauplan passt — auch wenn das Fenster breiter ist.
    if (!document.getElementById('probe-iphone')) {
      const stil = document.createElement('style');
      stil.id = 'probe-iphone';
      // min(): Bei 375 pt (iPhone SE/mini) stünde die Probe sonst 15 pt über
      // den Rand, und alles am rechten Rand (Seitensymbole) wäre abgeschnitten.
      stil.textContent = '.hb{right:auto;width:min(390px,100vw);max-width:390px;margin:0}';
      document.head.appendChild(stil);
    }
  }
  // Rahmen ueber die volle Breite: Das Hub ist fest positioniert und auf dem
  // Desktop schmal — ohne ihn findet die Sichtprobe bei 1400 px kein Objekt
  // mit voller Breite (wie bei ProbeBroChess).
  if (einstieg) {
    return (
      <div data-probe-seite style={{ width: '100%', minHeight: '100vh' }}>
        <EinstiegKontext.Provider value={umfeld}>
          <ProbeEinstieg
            gameId={einstieg}
            onBack={() => {
              setAusEinstieg(true);
              setEinstieg(null);
            }}
          />
        </EinstiegKontext.Provider>
      </div>
    );
  }
  return (
    <div data-probe-seite style={{ width: '100%', minHeight: '100vh' }}>
    <GameSelect
      me={me}
      onPick={setEinstieg}
      onSolo={nichts}
      onResume={nichts}
      onThemeChange={(spiel, teil) => setMe(alt => ({ ...alt, themes: { ...alt.themes, [spiel]: { ...(alt.themes[spiel] ?? { cardDeck: 'text', tableScene: 'stube', cardBack: 'standard' }), ...teil } } }))}
      onAvatarChange={neuLaden}
      onBock={PROBE.has('bock') ? nichts : undefined}
      onShowProfile={nichts}
      onSignOut={nichts}
      onDeleted={nichts}
      anfangsTab={ausEinstieg ? 'spiele' : anfangsTab}
      anfangsSpiel={anfangsSpiel}
      anfangsWeg={anfangsWeg}
      anfangsHeute={anfangsHeute}
    />
    </div>
  );
}
