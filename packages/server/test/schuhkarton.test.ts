import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { WebSocket } from 'ws';
import { PFAD, PROTOKOLL, sichtErgaenzen, type AnClient, type AnServer, type Plaetze } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SchuhkartonGateway } from '../src/realtime/schuhkarton.js';
import { umfangAusUmgebung, imUmfang } from '../src/umfang.js';

const v = PROTOKOLL;

/** Ein echter Server mit echten Leitungen; jede Leitung setzt ihre Sicht zusammen wie das Gerät. */
async function aufbau(t: TestContext, wiederkommen = 45_000) {
  const server = createServer();
  const gateway = new SchuhkartonGateway(server, ['http://probe.local'], { wiederkommen });
  await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r); });
  const { port } = server.address() as AddressInfo;
  t.after(async () => {
    await gateway.close();
    await new Promise<void>((r) => { server.close(() => r()); });
  });
  const adresse = `ws://127.0.0.1:${port}${PFAD}`;
  const verbinden = async () => {
    const ws = new WebSocket(adresse, { origin: 'http://probe.local' });
    const post: AnClient[] = [];
    const stand: { sicht: Sicht | null; zu: number | null } = { sicht: null, zu: null };
    ws.on('message', (roh) => {
      const n = JSON.parse(String(roh)) as AnClient;
      if (n.t === 'sicht') stand.sicht = sichtErgaenzen(stand.sicht, n); else post.push(n);
    });
    ws.on('close', (code) => { stand.zu = code; });
    await new Promise<void>((r, f) => { ws.once('open', () => r()); ws.once('error', f); });
    // Großzügig, denn der erste Bot eines Laufs rechnet das ganze Wegenetz am Stück: Auf einem vollen Rechner dauert das länger als alles andere hier.
    const bis = async <T>(was: string, pruefe: () => T | null | undefined | false, frist = 30_000): Promise<T> => {
      const ende = Date.now() + frist;
      while (Date.now() < ende) {
        const e = pruefe();
        if (e) return e;
        await new Promise((r) => { setTimeout(r, 5); });
      }
      throw new Error(`Nicht gekommen: ${was}`);
    };
    const warte = <A extends AnClient['t']>(art: A, passt: (n: Extract<AnClient, { t: A }>) => boolean = () => true) =>
      bis(art, () => {
        const i = post.findIndex((n) => n.t === art && passt(n as Extract<AnClient, { t: A }>));
        return i < 0 ? null : post.splice(i, 1)[0] as Extract<AnClient, { t: A }>;
      });
    return { ws, stand, bis, warte, senden: (n: AnServer | Record<string, unknown>) => ws.send(JSON.stringify(n)) };
  };
  // Nur um Wartezeiten abzukürzen und nachzusehen, was der Server weiß; gespielt wird über die Leitung.
  const innen = gateway as unknown as { raeume: Map<string, { runde: Runde | null }> };
  return { adresse, verbinden, innen };
}
type Leitung = Awaited<ReturnType<Awaited<ReturnType<typeof aufbau>>['verbinden']>>;

/** Mitten im Schlafzimmer, fast drei Meter ringsum steht nichts. So viel Platz ist nirgends sonst im Haus. */
const FREI = { x: 18, y: 0, z: 10 };
/** Als wäre das Alien schon zurück: Die Hand hängt über freiem Boden, und der Mensch steht offen darunter. */
function alienIstDa({ welt }: Runde): void {
  Object.assign(welt.alien, { pflicht: null, hand: { ...FREI, y: 2 }, handZiel: { x: FREI.x, z: FREI.z } });
  Object.assign(welt.menschen[0]!, FREI);
}

/** Anna (Alien, Gastgeberin) und Ben (Mensch) in einer laufenden Runde. */
async function zuZweit(verbinden: () => Promise<Leitung>, plaetze: Plaetze = 2) {
  const anna = await verbinden();
  anna.senden({ t: 'neu', v, name: 'Anna', plaetze });
  const za = await anna.warte('zugang');
  const ben = await verbinden();
  ben.senden({ t: 'beitreten', v, name: 'Ben', code: za.code.toLowerCase() });
  const zb = await ben.warte('zugang');
  await anna.warte('lobby', (n) => n.lobby.leute.length === 2);
  anna.senden({ t: 'aliens', wer: [za.ich] });
  anna.senden({ t: 'start' });
  const sa = await anna.bis('Sicht Anna', () => anna.stand.sicht);
  const sb = await ben.bis('Sicht Ben', () => ben.stand.sicht);
  return { anna, ben, za, zb, sa, sb };
}

test('Zwei Geräte spielen im selben Raum Alien und Mensch, jedes mit seiner Sicht', async (t) => {
  const { verbinden, innen } = await aufbau(t);
  const { anna, ben, za, sa, sb } = await zuZweit(verbinden);
  assert.deepEqual([sa.ich.rolle, sb.ich.rolle], ['alien', 'mensch']);
  assert.ok(sa.alien.eigen && !sb.alien.eigen);
  const { x, z } = sb.menschen[0]!, weit = () => { const f = ben.stand.sicht!.menschen[0]!; return Math.hypot(f.x - x, f.z - z); };
  for (let folge = 1; folge <= 10; folge++) ben.senden({ t: 'tun', a: { art: 'laufen', x: 0, z: 1, springen: false, folge } });
  await ben.bis('Schritt bestätigt', () => ben.stand.sicht!.ich.ack === 10);
  assert.ok(weit() > 0.3, `${weit()}`);
  // Beim Anpfiff ist das Alien weg und sieht niemanden. Die Rückkehr wird hier vorgezogen.
  assert.deepEqual([sa.alien.pflicht?.stufe, sa.menschen.length], ['geht', 0]);
  alienIstDa(innen.raeume.get(za.code)!.runde!);
  let folge = 10;
  const laeuft = setInterval(() => ben.senden({ t: 'tun', a: { art: 'laufen', x: 0, z: 1, springen: false, folge: ++folge } }), 50);
  t.after(() => clearInterval(laeuft));
  const bensFigur = await anna.bis('Anna sieht Ben', () => anna.stand.sicht!.menschen[0]);
  assert.ok(!bensFigur.geheim && ben.stand.sicht!.menschen[0]!.geheim, 'ob er gerade verdeckt ist, erfahren nur die Menschen');

  // Die Leitung bestimmt den Sitz: Ben kann die Hand des Alien nicht führen.
  const hand = anna.stand.sicht!.alien.hand.x;
  ben.senden({ t: 'tun', a: { art: 'greifen', x: hand + 4, z: FREI.z } });
  await new Promise((r) => { setTimeout(r, 150); });
  assert.equal(anna.stand.sicht!.alien.hand.x, hand);
  anna.senden({ t: 'tun', a: { art: 'greifen', x: hand + 4, z: FREI.z } });
  await ben.bis('Ben sieht die Hand ausholen', () => ben.stand.sicht!.alien.hand.x > hand && ben.stand.sicht!.alien.anlauf !== null);
});

test('Die Uhr läuft in Echtzeit', async (t) => {
  const { verbinden } = await aufbau(t);
  const { ben } = await zuZweit(verbinden);
  const von = ben.stand.sicht!.zeit, los = performance.now();
  await new Promise((r) => { setTimeout(r, 1500); });
  const gelaufen = ben.stand.sicht!.zeit - von, echt = (performance.now() - los) / 1000;
  assert.ok(Math.abs(gelaufen - echt) < 0.3, `${gelaufen.toFixed(2)} s Spielzeit in ${echt.toFixed(2)} s`);
});

test('Wiederkommen: Die Figur steht, derselbe Sitz geht weiter, die Schritte zählen wieder ab 1', async (t) => {
  const { verbinden } = await aufbau(t);
  const { anna, ben, zb, sb } = await zuZweit(verbinden);
  ben.senden({ t: 'tun', a: { art: 'laufen', x: 0, z: 1, springen: false, folge: 7 } });
  await ben.bis('Schritt', () => ben.stand.sicht!.ich.ack === 7);
  ben.ws.terminate();
  await anna.warte('lobby', (n) => n.lobby.leute.some((p) => p.name === 'Ben' && !p.da));
  assert.equal(anna.stand.sicht!.sitze[1]!.bot, false, 'vor Ablauf der Frist spielt kein Bot');

  const neu = await verbinden();
  neu.senden({ t: 'weiter', v, code: zb.code, schluessel: zb.schluessel });
  assert.equal((await neu.warte('zugang')).ich, zb.ich);
  const s = await neu.bis('Sicht', () => neu.stand.sicht);
  assert.equal(s.ich.sitz, sb.ich.sitz);
  assert.equal(s.ich.ack, 0);
  assert.ok(s.takt > sb.takt, 'dieselbe Runde, nicht eine neue');
  neu.senden({ t: 'tun', a: { art: 'laufen', x: 0, z: 1, springen: false, folge: 1 } });
  await neu.bis('Schritt nach dem Wiederkommen', () => neu.stand.sicht!.ich.ack === 1);
});

test('Nach Ablauf der Frist übernimmt ein Bot und gibt den Platz bei der Rückkehr wieder her', async (t) => {
  const { verbinden } = await aufbau(t, 200);
  const { anna, ben, zb } = await zuZweit(verbinden);
  ben.ws.terminate();
  await anna.bis('Bot', () => anna.stand.sicht!.sitze[1]!.bot);
  const neu = await verbinden();
  neu.senden({ t: 'weiter', v, code: zb.code, schluessel: zb.schluessel });
  await anna.bis('Ben wieder da', () => !anna.stand.sicht!.sitze[1]!.bot);
});

test('Zweites Gerät mit demselben Schlüssel ersetzt das erste, das dann nichts mehr steuert', async (t) => {
  const { verbinden } = await aufbau(t);
  const { ben, zb } = await zuZweit(verbinden);
  const neu = await verbinden();
  neu.senden({ t: 'weiter', v, code: zb.code, schluessel: zb.schluessel });
  await neu.bis('Sicht', () => neu.stand.sicht);
  await ben.bis('geschlossen', () => ben.stand.zu === 4002);
  assert.equal(neu.stand.zu, null);
});

test('Falscher Schlüssel, falscher Code, volle Räume und fremde Version kommen nicht hinein', async (t) => {
  const { verbinden } = await aufbau(t);
  const { za, zb } = await zuZweit(verbinden);
  const absage = async (n: Record<string, unknown>): Promise<string> => {
    const l = await verbinden();
    l.senden(n);
    const f = await l.warte('fehler');
    assert.equal(f.fatal, true);
    await l.bis('geschlossen', () => l.stand.zu !== null);
    return f.grund;
  };
  assert.equal(await absage({ t: 'weiter', v, code: za.code, schluessel: '0'.repeat(48) }), 'platzWeg');
  assert.equal(await absage({ t: 'weiter', v, code: za.code, schluessel: zb.ich }), 'platzWeg', 'die offene Kennung ist kein Schlüssel');
  assert.equal(await absage({ t: 'beitreten', v, name: 'X', code: 'ZZZZZZ' }), 'raumFehlt');
  assert.equal(await absage({ t: 'beitreten', v, name: 'X', code: za.code }), 'laeuftSchon');
  assert.equal(await absage({ t: 'neu', v: v + 1, name: 'X', plaetze: 2 }), 'version');
  assert.equal(await absage({ t: 'start' }), 'version');
});

test('Lobby: nur der Gastgeber stellt ein, Bots füllen auf, voll ist voll', async (t) => {
  const { verbinden } = await aufbau(t);
  const anna = await verbinden();
  anna.senden({ t: 'neu', v, name: '  <b>Anna\u202e</b>  ', plaetze: 2 });
  const z = await anna.warte('zugang');
  assert.match(z.code, /^[2-9A-HJKMNP-Z]{6}$/);
  assert.equal((await anna.warte('lobby')).lobby.leute[0]!.name, 'bAnna/b');
  const ben = await verbinden();
  ben.senden({ t: 'beitreten', v, name: 'Ben', code: z.code });
  await ben.warte('zugang');
  for (const n of [{ t: 'start' }, { t: 'plaetze', plaetze: 4 }, { t: 'aliens', wer: ['bot'] }]) {
    ben.senden(n);
    assert.deepEqual(await ben.warte('fehler'), { t: 'fehler', grund: 'nurGastgeber', fatal: false });
  }
  for (const plaetze of [1, 9, 4.5, '4', null]) {
    anna.senden({ t: 'plaetze', plaetze: plaetze as Plaetze });
    assert.equal((await anna.warte('fehler')).grund, 'ungueltig');
  }
  const cem = await verbinden();
  cem.senden({ t: 'beitreten', v, name: 'Cem', code: z.code });
  assert.equal((await cem.warte('fehler')).grund, 'voll');
  anna.senden({ t: 'aliens', wer: ['bot'] });
  assert.equal((await anna.warte('fehler')).grund, 'voll', 'ein Bot braucht einen freien Platz');
  anna.senden({ t: 'plaetze', plaetze: 4 });
  anna.senden({ t: 'aliens', wer: ['bot'] });
  anna.senden({ t: 'start' });
  const s = await ben.bis('Sicht', () => ben.stand.sicht);
  assert.deepEqual(s.sitze.map((x) => [x.rolle, x.bot]), [['mensch', false], ['mensch', false], ['alien', true], ['mensch', true]]);
});

test('Zu sechst: zwei Aliens gegen vier, jeder mit seiner eigenen Farbe; wer keine Zahl nennt, bekommt vier Plätze', async (t) => {
  const { verbinden } = await aufbau(t);
  const anna = await verbinden();
  anna.senden({ t: 'neu', v, name: 'Anna' });
  const z = await anna.warte('zugang');
  assert.equal((await anna.warte('lobby')).lobby.plaetze, 4);
  anna.senden({ t: 'plaetze', plaetze: 6 });
  const alle = [anna];
  for (const name of ['Ben', 'Cem', 'Dora', 'Emil', 'Fred']) {
    const l = await verbinden();
    l.senden({ t: 'beitreten', v, name, code: z.code });
    await l.warte('zugang');
    alle.push(l);
  }
  const gina = await verbinden();
  gina.senden({ t: 'beitreten', v, name: 'Gina', code: z.code });
  assert.equal((await gina.warte('fehler')).grund, 'voll');
  anna.senden({ t: 'plaetze', plaetze: 5 });
  assert.equal((await anna.warte('fehler')).grund, 'zuVieleLeute');
  // Eines ist ausgesucht, das andere lost der Raum aus.
  anna.senden({ t: 'aliens', wer: [z.ich] });
  anna.senden({ t: 'start' });
  const sichten = await Promise.all(alle.map((l) => l.bis('Sicht', () => l.stand.sicht))), rollen = sichten.map((s) => s.ich.rolle);
  assert.equal(rollen[0], 'alien');
  assert.deepEqual([rollen.filter((x) => x === 'alien').length, rollen.filter((x) => x === 'mensch').length], [2, 4]);
  // Jedes Alien führt seine eigene Hand, und das andere steht daneben in der Sicht.
  for (const s of sichten) assert.deepEqual([s.weitere.length, s.alien.eigen !== undefined, s.weitere.some((a) => a.eigen !== undefined)], [1, s.ich.rolle === 'alien', false]);
  assert.deepEqual(sichten.filter((s) => s.ich.rolle === 'alien').map((s) => s.alien.nr).sort(), [0, 1]);
  assert.ok(sichten.every((s) => s.sitze.length === 6 && s.sitze.every((x) => !x.bot)));
});

test('Figuren: Jeder sucht sich eine aus, keine gibt es zweimal, und Bots nehmen den Rest', async (t) => {
  const { verbinden } = await aufbau(t);
  const anna = await verbinden();
  const figuren = async (l: Leitung, passt: (skins: number[]) => boolean) => {
    const { lobby } = await l.warte('lobby', (n) => passt(n.lobby.leute.map((p) => p.skin)));
    return [...lobby.leute.map((p) => p.skin), ...lobby.bots];
  };
  // Der gemerkte Wunsch kommt schon mit dem Eintritt; was für Bots übrig bleibt, steht dabei.
  anna.senden({ t: 'neu', v, name: 'Anna', plaetze: 4, skin: 5 });
  const za = await anna.warte('zugang');
  assert.deepEqual(await figuren(anna, (s) => s.length === 1), [5, 0, 1, 2]);
  // Vergeben oder Unsinn: Dann ist es die nächste freie, und niemand steht vor der Tür.
  const ben = await verbinden();
  ben.senden({ t: 'beitreten', v, name: 'Ben', code: za.code, skin: 5 });
  await ben.warte('zugang');
  assert.deepEqual(await figuren(ben, (s) => s.length === 2), [5, 0, 1, 2]);
  const cem = await verbinden();
  cem.senden({ t: 'beitreten', v, name: 'Cem', code: za.code, skin: 'pinguin' } as Record<string, unknown>);
  const zc = await cem.warte('zugang');
  assert.deepEqual(await figuren(cem, (s) => s.length === 3), [5, 0, 1, 2]);

  // Aussuchen darf jeder, nicht nur wer den Raum aufgemacht hat.
  ben.senden({ t: 'skin', skin: 5 });
  assert.deepEqual(await ben.warte('fehler'), { t: 'fehler', grund: 'skinVergeben', fatal: false });
  for (const skin of [-1, SKINS.length, 1.5, '2', null, undefined]) {
    ben.senden({ t: 'skin', skin } as Record<string, unknown>);
    assert.equal((await ben.warte('fehler')).grund, 'ungueltig');
  }
  // Auch die letzte der Reihe geht. Die Bots nehmen deshalb keine andere: Sie zählen von unten.
  ben.senden({ t: 'skin', skin: SKINS.at(-1)! });
  assert.deepEqual(await figuren(anna, (s) => s[1] === SKINS.length - 1), [5, SKINS.length - 1, 1, 0]);
  ben.senden({ t: 'skin', skin: 2 });
  assert.deepEqual(await figuren(anna, (s) => s[1] === 2), [5, 2, 1, 0]);
  // Was Ben nicht mehr trägt, ist wieder frei; auch das Alien darf wählen.
  anna.senden({ t: 'aliens', wer: [za.ich] });
  anna.senden({ t: 'skin', skin: 0 });
  assert.deepEqual(await figuren(cem, (s) => s[0] === 0), [0, 2, 1, 3]);

  // Wer wiederkommt, sieht aus wie vorher, was er sich auch wünscht.
  cem.ws.terminate();
  await anna.warte('lobby', (n) => n.lobby.leute.some((p) => !p.da));
  const zurueck = await verbinden();
  zurueck.senden({ t: 'weiter', v, code: za.code, schluessel: zc.schluessel, skin: 4 } as Record<string, unknown>);
  assert.deepEqual(await figuren(zurueck, (s) => s.length === 3), [0, 2, 1, 3]);

  anna.senden({ t: 'start' });
  const sichten = await Promise.all([anna, ben, zurueck].map((l) => l.bis('Sicht', () => l.stand.sicht)));
  for (const s of sichten) assert.deepEqual(s.sitze.map((x) => [x.mensch, x.skin]), [[null, null], [0, 2], [1, 1], [2, 3]]);
  // In der Runde steht fest, wer wie aussieht: Es geschieht nichts, und niemand bekommt eine Absage.
  ben.senden({ t: 'skin', skin: 4 });
  ben.senden({ t: 'skin', skin: SKINS.length } as Record<string, unknown>);
  assert.equal((await ben.warte('fehler')).grund, 'ungueltig', 'die erste Absage gilt erst der zweiten Nachricht');
  assert.equal(ben.stand.sicht!.sitze[1]!.skin, 2);
});

/** Ob sich eine Figur mindestens so weit bewegt. Gefragt wird der Server: Das Alien sieht sie nur, wenn sie offen im Licht seiner Hand steht. */
const laeuftLos = (l: Leitung, runde: Runde, sitz: number, weit = 0.5) => {
  const f = runde.welt.menschen.find((m) => m.id === runde.sitze[sitz]!.mensch)!, { x, z } = f;
  return l.bis(`Bot auf Sitz ${sitz} läuft`, () => Math.hypot(f.x - x, f.z - z) > weit, 20_000);
};
/** Solange die Hand über ihnen hängt, bleiben Bots klugerweise im Versteck. */
const handWeitWeg = (alien: Leitung) => alien.senden({ t: 'tun', a: { art: 'hand', x: 58, z: 21 } });

for (const rolle of ['alien', 'mensch'] as const) {
  test(`Sofort spielen: Eine einzelne Person als ${rolle} hat gleich eine volle Runde, und die Bots spielen`, async (t) => {
    const { verbinden, innen } = await aufbau(t);
    const anna = await verbinden();
    // Dieselben Nachrichten, die der Knopf im Client schickt.
    anna.senden({ t: 'neu', v, name: 'Anna', plaetze: 4 });
    const { ich, code } = await anna.warte('zugang');
    anna.senden({ t: 'aliens', wer: [rolle === 'alien' ? ich : 'bot'] });
    anna.senden({ t: 'start' });
    const s = await anna.bis('Sicht', () => anna.stand.sicht);
    assert.equal(s.ich.rolle, rolle);
    assert.deepEqual(s.sitze.map((x) => x.rolle).sort(), ['alien', 'mensch', 'mensch', 'mensch']);
    assert.deepEqual(s.sitze.filter((x) => !x.bot).map((x) => x.nr), [s.ich.sitz], 'alle anderen Sitze sind Bots');
    const { hand } = s.alien, runde = innen.raeume.get(code)!.runde!;
    if (rolle === 'alien') handWeitWeg(anna);
    await Promise.all([
      ...s.sitze.filter((x) => x.bot && x.rolle === 'mensch').map((x) => laeuftLos(anna, runde, x.nr)),
      rolle === 'mensch' && anna.bis('Alien-Bot bewegt die Hand', () => { const h = anna.stand.sicht!.alien.hand; return Math.hypot(h.x - hand.x, h.z - hand.z) > 0.5; }, 20_000),
    ]);
  });
}

test('Verlassen: Der Bot spielt die Figur sofort weiter', async (t) => {
  const { verbinden, innen } = await aufbau(t);
  const { anna, ben, za, sb } = await zuZweit(verbinden);
  await new Promise((r) => { setTimeout(r, 300); });
  assert.equal(ben.stand.sicht!.menschen[0]!.tempo, 0, 'ohne Eingabe steht sie');
  ben.senden({ t: 'verlassen' });
  await anna.bis('Bot', () => anna.stand.sicht!.sitze[sb.ich.sitz]!.bot);
  handWeitWeg(anna);
  await laeuftLos(anna, innen.raeume.get(za.code)!.runde!, sb.ich.sitz);
});

test('Verlassen: Der Bot übernimmt sofort, der Gastgeber wechselt, der letzte schließt den Raum', async (t) => {
  const { verbinden } = await aufbau(t);
  const { anna, ben, za } = await zuZweit(verbinden);
  anna.senden({ t: 'verlassen' });
  await ben.bis('Bot', () => ben.stand.sicht!.sitze[0]!.bot);
  const { lobby } = await ben.warte('lobby', (n) => n.lobby.leute.length === 1);
  assert.equal(lobby.gastgeber, lobby.ich);
  ben.senden({ t: 'verlassen' });
  await ben.bis('zu', () => ben.stand.zu === 1000);
  const neu = await verbinden();
  neu.senden({ t: 'beitreten', v, name: 'X', code: za.code });
  assert.equal((await neu.warte('fehler')).grund, 'raumFehlt');
});

test('Unsinn schadet nicht, zu viel davon trennt', async (t) => {
  const { verbinden } = await aufbau(t);
  const { anna, ben } = await zuZweit(verbinden);
  ben.ws.send('kein json');
  assert.equal((await ben.warte('fehler')).fatal, false);
  ben.ws.send('{"t":"tun","a":{"art":"laufen","x":"viel","z":null}}');
  ben.senden({ t: 'ping', z: 5 });
  assert.equal((await ben.warte('pong')).z, 5);
  for (let i = 0; i < 200; i++) ben.senden({ t: 'ping', z: i });
  await ben.bis('getrennt', () => ben.stand.zu === 1008);
  anna.ws.send('x'.repeat(5000));
  await anna.bis('zu groß', () => anna.stand.zu === 1009);
});

test('Ist das Alien weg, geht über seine Leitung nichts aus dem Haus; der Mensch sieht es weiter', async (t) => {
  const { verbinden, innen } = await aufbau(t);
  const { anna, ben, za } = await zuZweit(verbinden);
  const runde = innen.raeume.get(za.code)!.runde!, { welt } = runde;
  const post: string[] = [];
  anna.ws.on('message', (roh) => { if (anna.stand.sicht!.alien.pflicht) post.push(String(roh)); });
  // Etwas zu verraten muss da sein: Ben läuft kleine Kreise, offen im Licht der Hand. Verdeckt gäbe es beim Weggehen nichts zu leeren.
  // Beide stehen gleich beim Kessel, denn repariert wird nur dort.
  alienIstDa(runde);
  Object.assign(welt.alien, { hand: { ...STATIONEN.kessel, y: 2 }, handZiel: { ...STATIONEN.kessel } });
  Object.assign(welt.menschen[0]!, { x: 59, z: 34 });
  let folge = 0;
  const laeuft = setInterval(() => { ben.senden({ t: 'tun', a: { art: 'laufen', x: Math.sin(folge / 3), z: Math.cos(folge / 3), springen: false, folge: ++folge } }); }, 50);
  t.after(() => clearInterval(laeuft));
  const weg = () => anna.stand.sicht!.alien.pflicht?.stufe;
  // Beim Anpfiff war es auch schon weg; gezählt wird erst ab hier. Vorgezogen wird nur die Panne, der Ablauf danach läuft in Echtzeit.
  welt.pannen = [{ spiel: 'kessel', seit: welt.zeit }];
  await anna.bis('wieder da, etwas ist kaputt', () => !weg() && anna.stand.sicht!.alien.pannen.length === 1 && anna.stand.sicht!.menschen.length === 1);
  post.length = 0;
  anna.senden({ t: 'tun', a: { art: 'reparieren', spiel: 'kessel' } });
  await anna.bis('weg', () => weg() === 'weg', 10_000);
  // Als hätte Anna das Minispiel gleich geschafft; sonst dauerte es bis zur Höchstzeit.
  welt.alien.pflicht!.fertigUm = welt.zeit;
  await anna.bis('wieder da', () => !weg(), 12_000);
  assert.ok(post.length > 100, `${post.length} Nachrichten`);
  // Die erste räumt auf: niemand mehr da, die eigene Hand ist beim Kessel, sonst kein Ort.
  assert.match(post[0]!, /"menschen":\{"#":0\}/);
  assert.doesNotMatch(post[0]!.replace(/"hand":\{[^}]*\}/, ''), /"(?:x|z|zustand)":/);
  // Die letzte ist schon die Rückkehr. Dazwischen wird kein Feld des Hauses auch nur genannt.
  assert.deepEqual(post.slice(1, -1).filter((n) => /"(?:menschen|durchgaenge|kaesten|spuren|zusatz|hand)":/.test(n)), []);
  assert.equal(ben.stand.sicht!.menschen.length, 1);
});

test('Eine Gruppe landet ohne Code im selben Raum; wer sie führt, ist Gastgeber, und der Raum wächst mit', async (t) => {
  const { verbinden, innen } = await aufbau(t);
  const gruppe = '0b7f3a52-6a55-4c0e-9d0a-2f1f6f0c1d11.7';
  const komm = async (name: string, chef = false, wohin = gruppe) => {
    const l = await verbinden();
    l.senden({ t: 'gruppe', v, name, gruppe: wohin, chef });
    return { l, zugang: await l.warte('zugang') };
  };
  // Der Chef lädt langsamer als Ben: Das Startrecht hängt trotzdem nicht daran, wer zuerst da ist.
  const ben = await komm('Ben');
  const anna = await komm('Anna', true);
  assert.equal(anna.zugang.code, ben.zugang.code);
  const { lobby } = await ben.l.warte('lobby', (n) => n.lobby.leute.length === 2);
  assert.deepEqual([lobby.gastgeber, lobby.plaetze], [anna.zugang.ich, 4]);
  await komm('Cara');
  await komm('Dora');
  assert.equal((await ben.l.warte('lobby', (n) => n.lobby.leute.length === 4)).lobby.plaetze, 4);
  await komm('Emil');
  await komm('Fred');
  assert.equal((await ben.l.warte('lobby', (n) => n.lobby.leute.length === 6)).lobby.plaetze, 6);
  await komm('Gina');
  await komm('Hugo');
  assert.equal((await ben.l.warte('lobby', (n) => n.lobby.leute.length === 8)).lobby.plaetze, 8);
  const ina = await verbinden();
  ina.senden({ t: 'gruppe', v, name: 'Ina', gruppe, chef: false });
  assert.equal((await ina.warte('fehler')).grund, 'voll');
  // Der nächste Start der Gruppe ist ein neuer Raum: Im alten sitzt vielleicht noch jemand im Ergebnis.
  assert.notEqual((await komm('Anna', true, gruppe.replace('.7', '.8'))).zugang.code, anna.zugang.code);
  assert.equal(innen.raeume.size, 2);
  for (const falsch of ['', 'x', gruppe + '1234567890', 7, null]) {
    const l = await verbinden();
    l.senden({ t: 'gruppe', v, name: 'X', gruppe: falsch as string, chef: true });
    assert.equal((await l.warte('fehler')).grund, 'ungueltig');
  }
});

test('Fremde Herkunft wird abgewiesen, und je Adresse gibt es höchstens 20 Leitungen', async (t) => {
  const { adresse, verbinden } = await aufbau(t);
  const status = (origin?: string): Promise<number> => new Promise((r) => {
    const ws = new WebSocket(adresse, origin ? { origin } : {});
    ws.on('unexpected-response', (_a, antwort) => { r(antwort.statusCode ?? 0); ws.terminate(); });
    ws.on('error', () => {});
    ws.on('open', () => r(101));
  });
  assert.equal(await status('http://boese.example'), 403);
  assert.equal(await status(), 403);
  for (let i = 0; i < 20; i++) await verbinden();
  assert.equal(await status('http://probe.local'), 429);
});

test('Umfang: auf staging an, mit der Liste der Produktion aus, und die Kennung ist bekannt', () => {
  assert.equal(imUmfang(umfangAusUmgebung(undefined, []).umfang, 'schuhkarton'), true);
  assert.equal(imUmfang(umfangAusUmgebung('skat', ['skat']).umfang, 'schuhkarton'), false);
  assert.deepEqual(umfangAusUmgebung('schuhkarton', []).unbekannt, []);
});
