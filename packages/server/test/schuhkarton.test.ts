import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { WebSocket } from 'ws';
import { HANDSTART } from '@brauweg/schuhkarton-kern/jagd/arena';
import { PFAD, PROTOKOLL, sichtErgaenzen, type AnClient, type AnServer } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import type { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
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
    const bis = async <T>(was: string, pruefe: () => T | null | undefined | false, frist = 5000): Promise<T> => {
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

/** Als wäre das Alien schon zurück: Die Hand hängt mitten im Haus, und der Mensch steht offen darunter. */
function alienIstDa({ welt }: Runde): void {
  const { x, z } = HANDSTART;
  Object.assign(welt.alien, { pflicht: null, hand: { ...HANDSTART }, handZiel: { x, z } });
  Object.assign(welt.menschen[0]!, { x, y: 0, z });
}

/** Anna (Alien, Gastgeberin) und Ben (Mensch) in einer laufenden Runde. */
async function zuZweit(verbinden: () => Promise<Leitung>, plaetze: 2 | 3 | 4 = 2) {
  const anna = await verbinden();
  anna.senden({ t: 'neu', v, name: 'Anna', plaetze });
  const za = await anna.warte('zugang');
  const ben = await verbinden();
  ben.senden({ t: 'beitreten', v, name: 'Ben', code: za.code.toLowerCase() });
  const zb = await ben.warte('zugang');
  await anna.warte('lobby', (n) => n.lobby.leute.length === 2);
  anna.senden({ t: 'alien', wer: za.ich });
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
  assert.deepEqual([sa.alien.pflicht?.stufe, sa.menschen.length], ['weg', 0]);
  alienIstDa(innen.raeume.get(za.code)!.runde!);
  let folge = 10;
  const laeuft = setInterval(() => ben.senden({ t: 'tun', a: { art: 'laufen', x: 0, z: 1, springen: false, folge: ++folge } }), 50);
  t.after(() => clearInterval(laeuft));
  const bensFigur = await anna.bis('Anna sieht Ben', () => anna.stand.sicht!.menschen[0]);
  assert.ok(!bensFigur.geheim && ben.stand.sicht!.menschen[0]!.geheim, 'ob er gerade verdeckt ist, erfahren nur die Menschen');

  // Die Leitung bestimmt den Sitz: Ben kann die Hand des Alien nicht führen.
  const hand = anna.stand.sicht!.alien.hand.x;
  ben.senden({ t: 'tun', a: { art: 'hand', x: hand + 5, z: 1, greift: true } });
  await new Promise((r) => { setTimeout(r, 150); });
  assert.equal(anna.stand.sicht!.alien.hand.x, hand);
  anna.senden({ t: 'tun', a: { art: 'hand', x: hand + 5, z: 1, greift: true } });
  await ben.bis('Ben sieht die Hand', () => ben.stand.sicht!.alien.hand.x > hand && ben.stand.sicht!.alien.greift);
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
  for (const n of [{ t: 'start' }, { t: 'plaetze', plaetze: 4 }, { t: 'alien', wer: 'bot' }]) {
    ben.senden(n);
    assert.deepEqual(await ben.warte('fehler'), { t: 'fehler', grund: 'nurGastgeber', fatal: false });
  }
  const cem = await verbinden();
  cem.senden({ t: 'beitreten', v, name: 'Cem', code: z.code });
  assert.equal((await cem.warte('fehler')).grund, 'voll');
  anna.senden({ t: 'alien', wer: 'bot' });
  assert.equal((await anna.warte('fehler')).grund, 'voll', 'ein Bot braucht einen freien Platz');
  anna.senden({ t: 'plaetze', plaetze: 4 });
  anna.senden({ t: 'alien', wer: 'bot' });
  anna.senden({ t: 'start' });
  const s = await ben.bis('Sicht', () => ben.stand.sicht);
  assert.deepEqual(s.sitze.map((x) => [x.rolle, x.bot]), [['mensch', false], ['mensch', false], ['alien', true], ['mensch', true]]);
});

/** Ob sich eine Figur mindestens so weit bewegt. Gefragt wird der Server: Das Alien sieht sie nur, wenn sie offen im Raum seiner Hand steht. */
const laeuftLos = (l: Leitung, runde: Runde, sitz: number, weit = 0.5) => {
  const f = runde.welt.menschen.find((m) => m.id === runde.sitze[sitz]!.mensch)!, { x, z } = f;
  return l.bis(`Bot auf Sitz ${sitz} läuft`, () => Math.hypot(f.x - x, f.z - z) > weit, 20_000);
};
/** Solange die Hand über dem Startraum hängt, bleiben Bots klugerweise unter dem Tisch. */
const handInDieKueche = (alien: Leitung) => alien.senden({ t: 'tun', a: { art: 'hand', x: 25, z: 4, greift: false } });

for (const rolle of ['alien', 'mensch'] as const) {
  test(`Sofort spielen: Eine einzelne Person als ${rolle} hat gleich eine volle Runde, und die Bots spielen`, async (t) => {
    const { verbinden, innen } = await aufbau(t);
    const anna = await verbinden();
    // Dieselben Nachrichten, die der Knopf im Client schickt.
    anna.senden({ t: 'neu', v, name: 'Anna', plaetze: 3 });
    const { ich, code } = await anna.warte('zugang');
    anna.senden({ t: 'alien', wer: rolle === 'alien' ? ich : 'bot' });
    anna.senden({ t: 'start' });
    const s = await anna.bis('Sicht', () => anna.stand.sicht);
    assert.equal(s.ich.rolle, rolle);
    assert.deepEqual(s.sitze.map((x) => x.rolle).sort(), ['alien', 'mensch', 'mensch']);
    assert.deepEqual(s.sitze.filter((x) => !x.bot).map((x) => x.nr), [s.ich.sitz], 'alle anderen Sitze sind Bots');
    const { hand } = s.alien, runde = innen.raeume.get(code)!.runde!;
    if (rolle === 'alien') handInDieKueche(anna);
    // Beim Alien-Bot hängt sie dort bis zum ersten Ruf, das wären gut 20 s Warten. In der Küche hält den Bot nichts.
    else for (const x of s.sitze) if (x.bot && x.rolle === 'mensch') Object.assign(runde.welt.menschen.find((m) => m.id === runde.sitze[x.nr]!.mensch)!, { x: 25, z: 4 });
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
  handInDieKueche(anna);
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
  anna.ws.on('message', (roh) => { if (anna.stand.sicht!.alien.pflicht && anna.stand.sicht!.alien.pflicht.stufe !== 'ruf') post.push(String(roh)); });
  // Etwas zu verraten muss da sein: Ben läuft kleine Kreise, offen unter der Hand. Verdeckt gäbe es beim Weggehen nichts zu leeren.
  alienIstDa(runde);
  let folge = 0;
  const laeuft = setInterval(() => { ben.senden({ t: 'tun', a: { art: 'laufen', x: Math.sin(folge / 3), z: Math.cos(folge / 3), springen: false, folge: ++folge } }); }, 50);
  t.after(() => clearInterval(laeuft));
  // Der erste Ruf kommt erst nach dem Vorsprung und einer Weile. Vorgezogen wird nur er, der Ablauf danach läuft in Echtzeit.
  welt.alien.pflicht = { stufe: 'ruf', spiel: 'kessel', seit: welt.zeit - 3, aufgabe: null, nr: 0, zugUm: welt.zeit, gesperrtBis: 0, fertigUm: null, stand: [] };
  const weg = () => anna.stand.sicht!.alien.pflicht?.stufe;
  // Beim Anpfiff war es auch schon weg; gezählt wird erst ab hier.
  await anna.bis('gerufen', () => weg() === 'ruf' && anna.stand.sicht!.menschen.length === 1);
  post.length = 0;
  await anna.bis('weg', () => weg() === 'weg', 10_000);
  // Als hätte Anna das Minispiel gleich geschafft; sonst dauerte es bis zur Höchstzeit.
  welt.alien.pflicht!.fertigUm = welt.zeit;
  await anna.bis('wieder da', () => !weg(), 12_000);
  assert.ok(post.length > 100, `${post.length} Nachrichten`);
  // Die erste räumt auf: niemand mehr da, die Hand liegt auf dem Tisch, aber kein Ort.
  assert.match(post[0]!, /"menschen":\{"#":0\}/);
  assert.doesNotMatch(post[0]!, /"(?:x|z|zustand)":/);
  // Die letzte ist schon die Rückkehr. Dazwischen wird kein Feld des Hauses auch nur genannt.
  assert.deepEqual(post.slice(1, -1).filter((n) => /"(?:menschen|durchgaenge|zusatz|hand|glaeser)":/.test(n)), []);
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
  assert.deepEqual([lobby.gastgeber, lobby.plaetze], [anna.zugang.ich, 3]);
  await komm('Cara');
  await komm('Dora');
  assert.equal((await ben.l.warte('lobby', (n) => n.lobby.leute.length === 4)).lobby.plaetze, 4);
  const emil = await verbinden();
  emil.senden({ t: 'gruppe', v, name: 'Emil', gruppe, chef: false });
  assert.equal((await emil.warte('fehler')).grund, 'voll');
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
