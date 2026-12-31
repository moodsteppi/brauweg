/** `verbindeJagdKlang` an echten Sichten aus dem Regelkern, dazu das Verleihen des Pults durch SchuhkartonKlang. */
import { imKarton, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { EreignisInhalt, EreignisSicht, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const klaenge = vi.hoisted(() => ({ gebaut: [] as { rolle: string; sicht: ReturnType<typeof vi.fn>; ereignis: ReturnType<typeof vi.fn>; schritt: ReturnType<typeof vi.fn>; klinge: ReturnType<typeof vi.fn>; lage: ReturnType<typeof vi.fn>; tanz: ReturnType<typeof vi.fn>; entsorgen: ReturnType<typeof vi.fn> }[] }));
vi.mock('../klang', () => ({
  klangJagd: (_p: unknown, wahl: { rolle: string }) => {
    const k = { rolle: wahl.rolle, sicht: vi.fn(), ereignis: vi.fn(), schritt: vi.fn(), klinge: vi.fn(), lage: vi.fn(), tanz: vi.fn(), entsorgen: vi.fn() };
    klaenge.gebaut.push(k);
    return k;
  },
}));
import { dauerklaenge, dringtDurch, FEIER, hoertNurSie, lageAus, ohrAus, ortZu, verbindeJagdKlang, vortaenzer } from './anschluss';
import type { Klangmelder } from '../klang';
import { laenge, zufallAus } from '../../klang/schicht';
import { KLAENGE } from './rezepte';

const runde = (): Runde => new Runde({ startwert: 3, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }, { rolle: 'mensch', name: 'N', bot: false }] });
const sicht = (rolle: Rolle = 'mensch', f: (s: Sicht) => void = () => {}): Sicht => {
  const r = runde();
  r.schritt();
  const s = structuredClone(r.sichtFuer(rolle === 'alien' ? 0 : 1, r.letztesEreignis));
  f(s);
  return s;
};
const mit = (e: EreignisInhalt): EreignisSicht => ({ ...e, um: 1 });

describe('Was die Sicht hergibt', () => {
  it('Gefahr folgt dem Abstand der Hand zur eigenen Figur, beim Alien zur nächsten', () => {
    const hand = (dx: number, rolle: Rolle = 'mensch') => lageAus(sicht('mensch', (s) => { const m = s.menschen.find((x) => x.id === s.ich.mensch)!; s.menschen = [m]; for (const x of s.stand) x.lage = 'haus'; if (rolle === 'alien') Object.assign(s.ich, { rolle, mensch: null }); s.alien.hand = { x: m.x + dx, y: 3, z: m.z }; })).naehe;
    expect([hand(0), hand(20), hand(0, 'alien'), hand(20, 'alien')]).toEqual([1, 0, 1, 0]);
    expect(hand(5)).toBeGreaterThan(hand(6));
    // Entkommen oder nichts zu sehen: keine Gefahr und keine kaputte Zahl.
    expect(lageAus(sicht('mensch', (s) => { s.menschen = []; })).naehe).toBe(0);
  });
  it('am Anfang sitzen alle im Schuhkarton, und das ist noch keine Jagd; gefangen ist, wen die Hand hineingesteckt hat', () => {
    const ueberMir = (s: Sicht): void => { const m = s.menschen.find((x) => x.id === s.ich.mensch)!; s.alien.hand = { x: m.x, y: 3, z: m.z }; };
    expect(lageAus(sicht('mensch', ueberMir))).toMatchObject({ naehe: 0, gefangen: 0 });
    expect(lageAus(sicht('mensch', (s) => { s.stand[0]!.faenge = 1; Object.assign(s.stand[1]!, { lage: 'frei', faenge: 1 }); })).gefangen).toBe(1);
  });
  it('wer in den Karton gesteckt wird, klingt von dort', () => {
    const ort = ortZu(mit({ art: 'imKarton', mensch: 0, faenge: 1, zugeklebt: true }), sicht())!;
    expect(imKarton({ x: ort.x, y: ort.y ?? 0, z: ort.z! })).toBe(true);
    expect(ortZu(mit({ art: 'endspurt' }), sicht())).toBeUndefined();
  });
  it('Menschen hören aus der Kamera, das Alien unter seiner Hand', () => {
    const kamera = { x: 24, y: 55, z: 50, blick: { x: 0, z: -1 } };
    const alien = sicht('alien', (s) => { s.alien.hand = { x: 40, y: 3, z: 6 }; }), mensch = sicht();
    expect(ohrAus(alien, kamera)).toEqual({ x: 40, y: 0, z: 6, blick: kamera.blick });
    expect(ohrAus(mensch, kamera)).toBe(kamera);
    const ich = mensch.menschen.find((m) => m.id === mensch.ich.mensch)!;
    expect(ohrAus(mensch)).toMatchObject({ x: ich.x, y: ich.y, z: ich.z });
  });
  it('macht aus Zuständen Dauerklänge', () => {
    const namen = (f: (s: Sicht) => void, vorher: Sicht | null = null) => dauerklaenge(sicht('mensch', f), vorher).map((r) => r.name);
    expect(namen(() => {})).toEqual([]);
    expect(namen((s) => { s.menschen[0]!.zustand = 'knackt'; })).toEqual(['nesteln']);
    expect(namen((s) => { s.menschen[0]!.zappeln = 0.4; }, sicht())).toEqual(['zappeln']);
    // Wer nur daliegt, ist still; wer sich hochdrückt, liegt schlagartig kürzer.
    const liegt = (rest: number, zeit: number) => (s: Sicht): void => { s.zeit = zeit; Object.assign(s.menschen[0]!, { zustand: 'geworfen', liegt: rest }); };
    expect(namen(liegt(4.9, 40.1), sicht('mensch', liegt(5, 40)))).toEqual([]);
    expect(namen(liegt(4.7, 40.1), sicht('mensch', liegt(5, 40)))).toEqual(['zappeln']);
  });
  it('der Flitzer schnurrt nur, solange einer damit fährt', () => {
    const rufe = (o: object) => dauerklaenge(sicht('mensch', (s) => { s.flitzer = { x: 20, y: 0, z: 20, winkel: 0, tempo: 5, lage: 'faehrt', fahrer: 1, ...o }; }), null);
    expect(rufe({})).toMatchObject([{ name: 'flitzer_faehrt', ort: { x: 20, z: 20 } }]);
    for (const o of [{ tempo: 0 }, { lage: 'rollt', fahrer: null }, { lage: 'hand' }, { lage: 'steht', fahrer: null }]) expect(rufe(o)).toEqual([]);
  });
  it('der Kessel pfeift vom Herd her weiter, solange er kaputt ist, und fällt seinem eigenen Anfang nicht ins Wort', () => {
    const rufe = (seit: number, spiel: 'kessel' | 'kabel' | 'fernseher' | 'motor' = 'kessel') => dauerklaenge(sicht('mensch', (s) => { s.zeit = 40; s.alien.pannen = [{ spiel, seit }]; }), null);
    expect(rufe(30)).toEqual([{ name: 'kessel_pfeift', ort: STATIONEN.kessel }]);
    expect(rufe(39.5)).toEqual([]);
    expect(rufe(30, 'kabel')).toEqual([]);
    // Ebenso redet der Fernseher, bis ihn jemand ausmacht.
    expect(rufe(30, 'fernseher').map((x) => x.name)).toEqual(['fernseher_laeuft']);
    expect(rufe(39.5, 'fernseher')).toEqual([]);
    expect(rufe(30, 'motor').map((x) => x.name)).toEqual(['motor_laeuft']);
    expect(rufe(39.5, 'motor')).toEqual([]);
  });
  it('tanzen mehrere, führt die eigene Figur, sonst der nächste, und der wechselt nicht bei jedem Schritt', () => {
    const ohr = { x: 0, y: 0, z: 0, blick: { x: 0, z: -1 } };
    const wer = (tanzen: Record<number, number>, ich: number | null, bisher: number | null = null) => vortaenzer(sicht('mensch', (s) => {
      s.ich.mensch = ich as never;
      s.menschen = Object.entries(tanzen).map(([id, x]) => ({ ...s.menschen[0]!, id: Number(id) as never, x, y: 0, z: 0, tanzt: 5 }));
    }), ohr, bisher as never)?.id;
    expect([wer({}, 0), wer({ 0: 20, 1: 2 }, 0), wer({ 1: 9, 2: 6 }, 0)]).toEqual([undefined, 0, 2]);
    // Fast gleich weit: Wer schon führt, bleibt.
    expect([wer({ 1: 7, 2: 6 }, 0, 1), wer({ 1: 9, 2: 6 }, 0, 1)]).toEqual([1, 2]);
    expect(vortaenzer(sicht(), ohr, null)).toBeNull();
  });
  it('ist die Kreatur los, hört das Alien nur sie und sich selbst; die Menschen hören alles', () => {
    const taub = (rolle: Rolle): Sicht => sicht(rolle, (s) => { s.nurKreatur = true; s.zeit = 40; s.alien.pannen = [{ spiel: 'fernseher', seit: 30 }]; }), alien = taub('alien'), mensch = taub('mensch');
    const ort = { x: 1, y: 0, z: 1 }, ich = { mensch: 0 as const };
    expect([hoertNurSie(alien), hoertNurSie(mensch), hoertNurSie(null)]).toEqual([true, false, false]);
    for (const e of [mit({ art: 'sprung', ...ich, ...ort }), mit({ art: 'laerm', richtung: 2, ...ort } as never), mit({ art: 'platsch', laut: true, hinein: true, ...ich, ...ort }), mit({ art: 'post', lieferung: 1, ...ort }), mit({ art: 'dach', auf: true, ...ich, ...ort })]) expect([dringtDurch(e, alien), dringtDurch(e, mensch), dringtDurch(e, sicht('alien'))], e.art).toEqual([false, true, true]);
    for (const e of [mit({ art: 'kreaturLaut', flitzt: true, ...ort }), mit({ art: 'kreaturLos', ...ort }), mit({ art: 'schlag', dinge: [], ...ort }), mit({ art: 'blaetter', ...ort }), mit({ art: 'dach', auf: true, mensch: null, ...ort }), mit({ art: 'endspurt' })]) expect(dringtDurch(e, alien), e.art).toBe(true);
    expect(dauerklaenge(alien, null)).toEqual([]); expect(dauerklaenge(mensch, null).map((r) => r.name)).toContain('fernseher_laeuft');
  });
});

describe('Anschluss', () => {
  let anPult: ((p: never) => () => void) | null;
  const geraet = { start: vi.fn(), entsorgen: vi.fn(), beiPult: vi.fn((f: (p: never) => () => void) => { anPult = f; return () => { anPult = null; }; }) };
  const ablauf: { sicht: Sicht | null } = { sicht: null };
  let melde: ((e: EreignisSicht) => void) | null = null;
  let tritt: ((ort: { x: number; y: number; z: number }, staerke: number) => void) | null = null;
  const netz = {
    ablauf, beiEreignis: (f: (e: EreignisSicht) => void) => { melde = f; return () => { melde = null; }; },
    beiAlienschritt: (f: NonNullable<typeof tritt>) => { tritt = f; return () => { tritt = null; }; },
  };
  beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); klaenge.gebaut.length = 0; ablauf.sicht = null; });
  afterEach(() => { vi.useRealTimers(); });

  it('wartet auf das Pult, reicht erst die Sicht und dann das Ereignis weiter und räumt auf', () => {
    const ohr = { x: 1, y: 2, z: 3, blick: { x: 1, z: 0 } };
    const weg = verbindeJagdKlang(netz, 'mensch', { geraet, ohr: () => ohr });
    expect(geraet.start).toHaveBeenCalledOnce();
    ablauf.sicht = sicht();
    vi.advanceTimersByTime(60);
    // Noch kein Ton erlaubt: Nichts wirft, nichts sammelt sich an.
    melde!(mit({ art: 'endspurt' }));
    expect(klaenge.gebaut).toHaveLength(0);
    const ab = anPult!({} as never), [k] = klaenge.gebaut;
    expect(k!.rolle).toBe('mensch');
    const e = mit({ art: 'ausgangOffen', durchgang: 3, x: 1, y: 0, z: 1 });
    melde!(e);
    expect(k!.sicht).toHaveBeenLastCalledWith({ zeit: ablauf.sicht.zeit, streiche: ablauf.sicht.streiche, alien: { pflicht: ablauf.sicht.alien.pflicht } });
    expect(k!.sicht.mock.invocationCallOrder[0]).toBeLessThan(k!.ereignis.mock.invocationCallOrder.at(-1)!);
    expect(k!.ereignis).toHaveBeenLastCalledWith(e, undefined);
    expect(k!.lage).toHaveBeenLastCalledWith(expect.objectContaining({ ohr }));
    tritt!({ x: 4, y: 0, z: 9 }, 0.6);
    expect(k!.schritt).toHaveBeenCalledExactlyOnceWith({ x: 4, y: 0, z: 9 }, 0.6);
    // Der Browser schließt den Kontext und gibt einen neuen: Es geht mit einem frischen Klang weiter.
    ab(); expect(k!.entsorgen).toHaveBeenCalledOnce();
    anPult!({} as never); expect(klaenge.gebaut).toHaveLength(2);
    weg();
    expect(melde).toBeNull(); expect(tritt).toBeNull(); expect(anPult).toBeNull();
    expect(geraet.entsorgen).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('lässt klingen, wenn es zu sehen ist: Der fremde Schlag wartet auf das Bild, der eigene Sprung und die Warnung nicht', () => {
    let bild: ((zeit: number) => void) | null = null, klinge: Klangmelder | null = null;
    const mitBild = {
      ...netz, beiBild: (f: NonNullable<typeof bild>) => { bild = f; return () => { bild = null; }; },
      beiKlang: (f: NonNullable<typeof klinge>) => { klinge = f; return () => { klinge = null; }; },
    };
    ablauf.sicht = sicht('mensch', (s) => { s.zeit = 1; });
    const weg = verbindeJagdKlang(mitBild, 'mensch', { geraet });
    anPult!({} as never);
    const k = klaenge.gebaut[0]!, gerufen = (): string[] => k.ereignis.mock.calls.map(([e]) => (e as EreignisSicht).art);
    const ort = { x: 1, y: 0, z: 1 }, ich = ablauf.sicht.ich.mensch!;
    melde!(mit({ art: 'schlag', dinge: [], ...ort }));
    melde!(mit({ art: 'schlagAnlauf', dauer: 0.5, ...ort }));
    melde!(mit({ art: 'sprung', mensch: ich, ...ort }));
    expect(gerufen()).toEqual(['schlagAnlauf', 'sprung']);
    bild!(0.98); expect(gerufen()).toHaveLength(2);
    bild!(1.01); expect(gerufen().at(-1)).toBe('schlag');
    bild!(1.02); expect(gerufen()).toHaveLength(3);
    // Kein Bild mehr, weil das Fenster verdeckt ist: Nach einer halben Sekunde klingt es trotzdem.
    melde!(mit({ art: 'dingHin', ding: 0, ...ort }));
    ablauf.sicht = { ...ablauf.sicht, zeit: 1.4 }; vi.advanceTimersByTime(60); expect(gerufen()).toHaveLength(3);
    ablauf.sicht = { ...ablauf.sicht, zeit: 1.6 }; vi.advanceTimersByTime(60); expect(gerufen().at(-1)).toBe('dingHin');
    klinge!('domino_kippt', ort, 0.7);
    expect(k.klinge).toHaveBeenCalledExactlyOnceWith('domino_kippt', ort, 0.7);
    // Zum Aufkommen gehört der Boden, auf dem jemand aufkommt, und je tiefer der Fall, desto mehr davon.
    const kueche = { x: STATIONEN.rohr.x, y: 0, z: STATIONEN.rohr.z };
    k.klinge.mockClear(); melde!(mit({ art: 'landung', mensch: ich, hoehe: 1, ...kueche }));
    expect(k.klinge).toHaveBeenCalledExactlyOnceWith('schritt_stein', expect.objectContaining(kueche), 0.95);
    weg();
    expect([bild, klinge]).toEqual([null, null]);
  });

  it('das Tanzlied läuft nach der Uhr des Bilds, vom Ort des Tanzenden, und endet mit dem Tanz', () => {
    let bild: ((zeit: number) => void) | null = null;
    const mitBild = { ...netz, beiBild: (f: NonNullable<typeof bild>) => { bild = f; return () => { bild = null; }; } };
    const mitTanz = (wer: 'ich' | 'andere' | null, da = true): Sicht => sicht('mensch', (s) => {
      s.zeit = 40;
      const ich = s.menschen.find((m) => m.id === s.ich.mensch)!, andere = { ...ich, id: (ich.id === 0 ? 1 : 0) as typeof ich.id, x: 12, y: 0, z: 8 };
      s.menschen = da ? [ich, andere] : [ich];
      if (wer) (wer === 'ich' ? ich : andere).tanzt = 30;
    });
    ablauf.sicht = mitTanz('ich');
    const weg = verbindeJagdKlang(mitBild, 'mensch', { geraet });
    anPult!({} as never);
    const { tanz } = klaenge.gebaut[0]!, zuletzt = (): unknown => { vi.advanceTimersByTime(60); return tanz.mock.lastCall![0]; };
    bild!(39.9);
    // Sich selbst hört er ringsum, und zwischen zwei Bildern läuft die Uhr weiter.
    const l = zuletzt() as { seit: number; ort?: object };
    expect(l.seit).toBeGreaterThan(9.93); expect(l.seit).toBeLessThan(9.97); expect(l.ort).toBeUndefined();
    ablauf.sicht = mitTanz('andere');
    expect(zuletzt()).toMatchObject({ ort: { x: 12, z: 8 } });
    // Hört er auf, kommt der Schluss, und zwar einmal; verschwindet er nur aus dem Blick, verklingt es.
    ablauf.sicht = mitTanz(null);
    const ruf = tanz.mock.calls.length;
    vi.advanceTimersByTime(200);
    expect(tanz.mock.calls.slice(ruf).map(([x]) => x as unknown)).toEqual(['aus', null, null, null]);
    ablauf.sicht = mitTanz('andere'); zuletzt();
    ablauf.sicht = mitTanz(null, false);
    expect(zuletzt()).toBeNull();
    weg();
  });
  it('das Alien hört ihn auch, von dort, wo er ist; ist seine Kreatur los, hört es nur sie', () => {
    const tanzt = (nur: boolean): Sicht => sicht('alien', (s) => { s.nurKreatur = nur; s.menschen = [{ ...sicht().menschen[0]!, x: 30, y: 0, z: 10, tanzt: 0 }]; });
    ablauf.sicht = tanzt(false);
    const weg = verbindeJagdKlang(netz, 'alien', { geraet });
    anPult!({} as never);
    const { tanz } = klaenge.gebaut[0]!;
    vi.advanceTimersByTime(60); expect(tanz).toHaveBeenLastCalledWith(expect.objectContaining({ ort: expect.objectContaining({ x: 30, z: 10 }) as unknown }));
    ablauf.sicht = tanzt(true);
    vi.advanceTimersByTime(60); expect(tanz).toHaveBeenLastCalledWith(null);
    weg();
  });
  it('auf dem Treppchen spielt es für den Churro, der entkommen ist, erst nach dem Schlussklang', () => {
    const feier: { sicht: Sicht | null; gefeiert: number | null } = { sicht: null, gefeiert: null };
    const ende = (skin: number, lage: 'frei' | 'karton'): Sicht => sicht('mensch', (s) => { s.uhr.phase = 'ende'; s.sitze.find((x) => x.mensch === s.stand[0]!.id)!.skin = skin as never; s.stand[0]!.lage = lage; });
    feier.sicht = ende(13, 'frei');
    const weg = verbindeJagdKlang({ ...netz, ablauf: feier }, 'mensch', { geraet });
    anPult!({} as never);
    for (const n of ['sieg_mensch', 'niederlage_mensch', 'sieg_alien', 'niederlage_alien', 'unentschieden'] as const) expect(laenge(KLAENGE[n].baue(zufallAus(1))), n).toBeLessThanOrEqual(FEIER.ab);
    const { tanz } = klaenge.gebaut[0]!, nach = (s: number): unknown => { vi.advanceTimersByTime(s * 1000); return tanz.mock.lastCall![0]; };
    // Solange noch der Fluchtfilm läuft, ist kein Treppchen da.
    expect(nach(5)).toBeNull();
    feier.gefeiert = performance.now() / 1000;
    expect(nach(FEIER.ab - 0.2)).toBeNull();
    expect(nach(0.4)).toMatchObject({ laut: FEIER.laut });
    for (const s of [ende(3, 'frei'), ende(13, 'karton')]) { feier.sicht = s; expect(nach(0.1)).toBeNull(); }
    weg();
  });

  it('nach dem Ende keine Musik mehr, und die nächste Runde beginnt mit einem neuen Klang', () => {
    const weg = verbindeJagdKlang(netz, 'alien', { geraet });
    anPult!({} as never);
    ablauf.sicht = sicht('alien', (s) => { s.takt = 900; s.uhr.phase = 'ende'; });
    vi.advanceTimersByTime(60);
    expect(klaenge.gebaut[0]!.lage).not.toHaveBeenCalled();
    ablauf.sicht = sicht('alien');
    vi.advanceTimersByTime(60);
    expect(klaenge.gebaut).toHaveLength(2);
    expect(klaenge.gebaut[0]!.entsorgen).toHaveBeenCalledOnce();
    expect(klaenge.gebaut[1]!.lage).toHaveBeenCalled();
    weg();
  });
});
