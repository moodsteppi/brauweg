import { zeichnung, gezeichnet } from '../../illustrationen';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  api, ApiError, SLOTS,
  type Angebote, type Fund, type Kauftruhe, type MarktAngebot, type MarktArtikel, type Me, type Paket, type PaketAngebot,
  type RegalStueck, type RegalWare, type Shop, type Slot, type Tagesmarkt, type Truhen, type Waehrung,
} from '../../api';
import { aktiveSprache, t, zahl } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { imKalender } from '../../umfang';
import { mitEdelsteinen } from '../../laufzeit';
import { spiele } from '../../klang';
import { truhenBild } from '../../truhenbild';
import { portraitVon } from '../../startseite/lobby';
import { figurVonSkin, kachelBild } from '../../spind/skin';
import { StueckBild } from '../../spind/StueckBild';
import { FundBlatt } from '../Aufgaben';
import { HbBlatt } from '../HbBlatt';
import { MarktBild, marktArt, marktName } from '../MarktBild';
import { bannerFuer } from '../StartNeu';
import '../tagesmarkt.css';
import './shop-neu.css';

/**
 * Der Shop mit vier Reitern (Konzept mit Robin, 02.12.2026):
 *
 *  - **Angebote:** Pakete (Edelsteine; Paket der Woche gegen Münzen), Gratis-
 *    Münzen und Tagestruhe, die drei verdeckten Sonderangebote, der
 *    Edelstein-Deal des Tages.
 *  - **Pinguin / Tisch:** oben die heutige Auswahl gegen Münzen (Tagesmarkt),
 *    darunter das ganze Regal gegen Edelsteine — „Edelsteine kaufen alles,
 *    Münzen nicht alles“.
 *  - **Schatz:** Edelsteine (gegen Geld noch „bald“), Münzpakete, Truhen,
 *    BroJetons.
 *
 * In der App gibt es keine Edelsteine (`mitEdelsteinen()`): Dort bleiben die
 * Münz-Teile — Tagesmarkt, Paket der Woche, BroJetons. Preise kommen immer vom
 * Server; hier wird nur angezeigt und nachgefragt.
 */
export type ShopReiter = 'angebote' | 'pinguin' | 'tisch' | 'schatz';
export interface ShopZiel { spiel: string; artikel?: string; reiter?: ShopReiter }

const REITER: ShopReiter[] = ['angebote', 'pinguin', 'tisch', 'schatz'];
/** Spielnamen sind Eigennamen; nur „Alle“ wird übersetzt. */
const SPIELNAMEN: Record<string, string> = { doppelkopf: 'Doppelkopf', skat: 'Skat', brochess: 'BroChess' };
const tischSpiele = (): string[] => Object.keys(SPIELNAMEN).filter((id) => imKalender(id));

type PinguinFach = 'skin' | Slot | 'emote';
const PINGUIN_FAECHER: PinguinFach[] = ['skin', ...SLOTS, 'emote'];
type TischArt = 'blatt' | 'ruecken' | 'szene';
const TISCH_ARTEN: TischArt[] = ['blatt', 'ruecken', 'szene'];

/** Aus einer Katalogkennung das, was MarktBild und marktName brauchen. */
function artikelVon(id: string, nameKey?: string): Pick<MarktArtikel, 'id' | 'art' | 'wert' | 'slot' | 'nameKey'> {
  const [vorne, ...rest] = id.split('-');
  const wert = rest.join('-');
  if (vorne === 'blatt' || vorne === 'szene' || vorne === 'ruecken') return { id, art: vorne, wert, nameKey: nameKey ?? `${vorne}.${wert}` };
  const slot = (SLOTS as readonly string[]).includes(vorne ?? '') ? (vorne as Slot) : undefined;
  return { id, art: 'pinguin', wert: id, slot, nameKey: nameKey ?? `kosmetik.${id}` };
}

/** Bild eines Katalogstücks, egal welcher Sorte. */
function Stueckbild({ id, groesse = 3.4 }: { id: string; groesse?: number }): React.JSX.Element {
  if (id.startsWith('skin-')) return <img className="shn-portrait" src={portraitVon(figurVonSkin(id))} alt="" draggable={false} />;
  if (id.startsWith('lobbyemote-')) return <img className="shn-emote" src={`/start/gruppe/emotes/${id.slice('lobbyemote-'.length)}.webp`} alt="" draggable={false} />;
  const artikel = artikelVon(id);
  if (artikel.art === 'pinguin' && artikel.slot) return <StueckBild itemId={id} slot={artikel.slot} groesse={groesse} />;
  return <MarktBild artikel={artikel} />;
}

function Stein(): React.JSX.Element { return <img className="shn-sym" src="/hub/symbol-edelstein.webp" alt="" draggable={false} />; }
function Muenze(): React.JSX.Element { return <img className="shn-sym" src="/hub/symbol-muenze.webp" alt="" draggable={false} />; }
const euro = (cents: number): string => `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')} €`;
/** Letzter Tag eines Angebots: `endetAm` ist die Mitternacht danach. */
const letzterTag = (iso: string): string => new Intl.DateTimeFormat(aktiveSprache() === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' }).format(new Date(Date.parse(iso) - 1));

/** Was nachgefragt wird, bevor abgebucht wird — ein Tipp kostet nie etwas. */
type Kauf =
  | { art: 'stueck'; id: string; name: string; gems: number; normal?: number }
  | { art: 'paket'; paket: Paket }
  | { art: 'truhe'; truhe: Kauftruhe }
  | { art: 'angebot'; angebot: PaketAngebot }
  | { art: 'markt'; angebot: MarktAngebot };

export function ShopNeu({ me, ziel, onGuthaben, onSammlung }: {
  me: Me; ziel: ShopZiel; onGuthaben: () => void; onSammlung: (spiel: string) => void;
}): React.JSX.Element {
  const steine = mitEdelsteinen();
  const [reiter, setReiter] = useState<ShopReiter>(ziel.reiter ?? 'angebote');
  const [markt, setMarkt] = useState<Tagesmarkt | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [truhen, setTruhen] = useState<Truhen | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [ladeFehler, setLadeFehler] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [fund, setFund] = useState<Pick<Fund, 'grad' | 'coins'> | null>(null);
  const [kauf, setKauf] = useState<Kauf | null>(null);
  const [spiel, setSpiel] = useState('alle');
  const [fach, setFach] = useState<PinguinFach>('skin');
  const [tischArt, setTischArt] = useState<TischArt>('blatt');
  const [jetzt, setJetzt] = useState(Date.now());
  const offset = useRef(0), sperre = useRef(false), erneuert = useRef(false), wunsch = useRef('');

  const uebernehmen = useCallback((m: Tagesmarkt) => {
    offset.current = Date.parse(m.serverZeit) - Date.now(); setMarkt(m); erneuert.current = false;
  }, []);
  const laden = useCallback(async () => {
    // Jede Quelle für sich: Fällt eine aus, bleibt der Rest des Shops stehen.
    const [m, s, k] = await Promise.allSettled([api.tagesmarkt(), api.shop(), api.chests()]);
    if (m.status === 'fulfilled') uebernehmen(m.value);
    if (s.status === 'fulfilled') setShop(s.value);
    if (k.status === 'fulfilled') setTruhen(k.value);
    setLadeFehler(m.status === 'rejected' && s.status === 'rejected');
  }, [uebernehmen]);
  useEffect(() => { void laden(); }, [laden, me.coins, me.gems]);
  useEffect(() => {
    const takt = window.setInterval(() => setJetzt(Date.now()), 1000);
    const sichtbar = (): void => { if (document.visibilityState === 'visible') void laden(); };
    document.addEventListener('visibilitychange', sichtbar);
    return () => { clearInterval(takt); document.removeEventListener('visibilitychange', sichtbar); };
  }, [laden]);
  const rest = markt ? Math.max(0, Date.parse(markt.wechseltAm) - jetzt - offset.current) : 0;
  useEffect(() => {
    if (markt && rest <= 0 && !erneuert.current) { erneuert.current = true; void laden(); }
  }, [markt, rest, laden]);
  const uhr = `${String(Math.floor(rest / 3600000)).padStart(2, '0')}:${String(Math.floor(rest / 60000) % 60).padStart(2, '0')}`;

  // Von außen gewünscht (Spind „Im Tagesmarkt ansehen“, Edelstein-Knopf im Kopf): passenden Reiter öffnen.
  useEffect(() => {
    if (ziel.reiter) setReiter(ziel.reiter);
    else if (!ziel.artikel) setReiter(ziel.spiel === 'allgemein' ? 'pinguin' : ['doppelkopf', 'skat', 'brochess'].includes(ziel.spiel) ? 'tisch' : 'angebote');
    if (['doppelkopf', 'skat', 'brochess'].includes(ziel.spiel)) setSpiel(ziel.spiel);
  }, [ziel]);
  useEffect(() => {
    if (!ziel.artikel || (!markt && !shop)) return;
    const kennung = `${markt?.tag ?? ''}:${ziel.artikel}`;
    if (wunsch.current === kennung) return;
    wunsch.current = kennung;
    const a = markt?.angebote.find((x) => x.artikel?.id === ziel.artikel);
    const ziehen = (id: string): void => { window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView?.({ block: 'center', behavior: 'auto' })); };
    if (a) {
      setReiter(a.stufe ? 'angebote' : a.spiel === 'allgemein' ? 'pinguin' : 'tisch');
      if (!a.stufe && a.spiel !== 'allgemein') setSpiel('alle');
      ziehen(`markt-${a.id}`);
      return;
    }
    const artikel = artikelVon(ziel.artikel);
    if (artikel.art === 'pinguin') {
      setReiter('pinguin');
      setFach(ziel.artikel.startsWith('skin-') ? 'skin' : ziel.artikel.startsWith('lobbyemote-') ? 'emote' : (artikel.slot ?? 'skin'));
    } else { setReiter('tisch'); setTischArt(artikel.art as TischArt); }
    ziehen(`shn-${ziel.artikel}`);
  }, [ziel, markt, shop]);

  const ausfuehren = async (id: string, aktion: () => Promise<unknown>): Promise<void> => {
    if (sperre.current) return;
    sperre.current = true; setBusy(id); setFehler(null);
    try { await aktion(); onGuthaben(); await laden(); }
    catch (e) {
      setFehler(e instanceof ApiError ? t(e.messageKey) : t('markt.fehler.allgemein'));
      if (e instanceof ApiError && ['marktNeuerTag', 'itemAlreadyOwned', 'marktGratisSchonGeholt', 'angebotAbgelaufen', 'angebotSchonGekauft'].includes(e.code)) await laden();
    } finally { sperre.current = false; setBusy(null); }
  };
  const bestaetigt = (k: Kauf): void => {
    setKauf(null);
    if (k.art === 'stueck') void ausfuehren(k.id, async () => { await api.buyItem(k.id, 'gems'); spiele('kauf'); });
    else if (k.art === 'paket') void ausfuehren(k.paket.id, async () => { await api.buyPack(k.paket.id); spiele('kauf'); });
    else if (k.art === 'truhe') void ausfuehren(k.truhe.id, async () => setFund(await api.buyChest(k.truhe.id)));
    else if (k.art === 'angebot') void ausfuehren(k.angebot.id, async () => { await api.buyAngebot(k.angebot.id); spiele('kauf'); });
    else if (markt && k.angebot.artikel) { const id = k.angebot.artikel.id, tag = markt.tag; void ausfuehren(k.angebot.id, async () => { await api.buyItem(id, 'coins', tag); spiele('kauf'); }); }
  };

  // --- Bausteine -------------------------------------------------------------
  const nameVon = useMemo(() => {
    const namen = new Map<string, string>();
    for (const r of shop?.regale ?? []) for (const s of r.stuecke) namen.set(s.id, t(s.nameKey));
    for (const w of shop?.tischware ?? []) namen.set(w.id, w.art === 'lobbyemote' ? t(w.nameKey) : marktName({ art: w.art, wert: w.wert, nameKey: w.nameKey }));
    return (id: string): string => namen.get(id) ?? marktName(artikelVon(id));
  }, [shop]);

  const marktKarte = (a: MarktAngebot): React.JSX.Element => <article id={`markt-${a.id}`} key={a.id} className={`markt-angebot${a.stufe ? ` stufe-${a.stufe}${a.aufgedeckt ? ' ist-aufgedeckt' : ''}` : ''}${a.besessen ? ' ist-eigen' : ''}`}>
    {a.stufe && <span className="markt-seltenheit">{t(`markt.stufe.${a.stufe}`)} <b>−{a.rabatt}%</b></span>}
    {a.leer ? <div className="markt-leer"><span aria-hidden="true">✓</span><strong>{t('markt.leer.titel')}</strong><small>{t('markt.leer.text')}</small></div>
      : !a.aufgedeckt ? <button className="markt-verdeckt" disabled={!!busy} onClick={() => { if (markt) void ausfuehren(a.id, async () => { uebernehmen(await api.marktAufdecken(a.id, markt.tag)); spiele('blatt-auf'); }); }} aria-label={t(`markt.aufdecken.aria.${a.stufe ?? ''}`)}>
        <img src="/hub/zierwerk/angebot.webp" alt="" draggable={false} />
        <strong>{busy === a.id ? t('markt.aufdecken.laeuft') : t('markt.aufdecken')}</strong><small>{t('markt.nurFuerDich')}</small>
      </button> : a.artikel && <>
        <MarktBild artikel={a.artikel} /><small className="markt-art">{marktArt(a.artikel)}</small><strong className="markt-artikelname">{marktName(a.artikel)}</strong>
        <span className="markt-preis">{a.rabatt > 0 && <del>{a.normalpreis !== null && zahl(a.normalpreis)}</del>}<img src="/hub/muenze.png" alt={t('markt.preis.alt')} />{a.preis !== null && zahl(a.preis)}</span>
        {a.besessen ? <button className="markt-knopf ist-eigen" onClick={() => onSammlung(a.spiel === 'alle' ? a.artikel?.art === 'pinguin' ? 'allgemein' : a.artikel?.wert === 'schach-pinguin' ? 'brochess' : 'doppelkopf' : a.spiel)}>{t('markt.zurSammlung')}</button>
          : <button className="markt-knopf" disabled={!!busy || me.coins < (a.preis ?? 0)} onClick={() => setKauf({ art: 'markt', angebot: a })}>{busy === a.id ? t('markt.kauftGerade') : me.coins < (a.preis ?? 0) ? t('markt.muenzenFehlen') : t('markt.kaufen')}</button>}
      </>}
  </article>;

  const kopfzeile = (titel: string, zusatz?: string): React.JSX.Element => <h2 className="shn-zw">{titel}{zusatz && <small>{zusatz}</small>}</h2>;
  const angebote: Angebote | undefined = shop?.angebote;
  const deal = steine ? angebote?.deal : undefined;

  /** Eine Seltenheitskachel aus dem Regal, mit Edelsteinpreis. */
  const kachel = (id: string, seltenheit: string, besessen: boolean, gems: number, extra?: { normal?: number; heute?: number | null }): React.JSX.Element => {
    const name = nameVon(id);
    return <button key={id} id={`shn-${id}`} type="button" className="shn-kachel" style={{ backgroundImage: `url(${kachelBild(seltenheit)})` }}
      disabled={besessen || !!busy} onClick={() => setKauf({ art: 'stueck', id, name, gems, normal: extra?.normal })}
      aria-label={besessen ? `${name}, ${t('shopneu.gekauft')}` : tf('shopneu.kachel.aria', { name, n: gems })}>
      {extra?.heute != null && !besessen && <span className="shn-heute">{tf('shopneu.heuteMuenzen', { n: zahl(extra.heute) })}</span>}
      {extra?.normal !== undefined && !besessen && <span className="shn-rabatt">−{Math.round((1 - gems / extra.normal) * 100)} %</span>}
      <span className="shn-kachel-bild"><Stueckbild id={id} groesse={3.6} /></span>
      <strong>{name}</strong>
      <span className="shn-kachel-preis">{besessen ? <>✓ {t('shopneu.gekauft')}</> : <><Stein />{zahl(gems)}</>}</span>
    </button>;
  };

  /** Das Angebot eines Pakets: Inhalt, Wert durchgestrichen, Preis. */
  const paketKarte = (p: PaketAngebot): React.JSX.Element => {
    const rabatt = p.preis !== null && p.wert > 0 ? Math.round((1 - p.preis / p.wert) * 100) : 0;
    const fertig = p.gekauft || p.preis === null;
    const fehlt = p.preis !== null && (p.waehrung === 'gems' ? me.gems : me.coins) < p.preis;
    return <article key={p.id} className={`shn-paket is-${p.art}${fertig ? ' ist-fertig' : ''}`}>
      {rabatt > 0 && !fertig && <span className="shn-marke">−{rabatt} %</span>}
      <h3>{t(p.nameKey)}</h3>
      <p className="shn-paket-unter">{p.art === 'woche' ? t('shopneu.paket.woche') : p.endetAm ? tf('shopneu.paket.bis', { datum: letzterTag(p.endetAm) }) : t('shopneu.paket.einmal')}</p>
      <div className="shn-inhalt">
        {p.stuecke.map((s) => <div key={s.id} className={s.besessen ? 'ist-eigen' : undefined}><Stueckbild id={s.id} groesse={2.6} /><i>{s.besessen ? '✓' : nameVon(s.id)}</i></div>)}
        {p.muenzen > 0 && <div><img src="/hub/symbol-muenze.webp" alt="" /><i>{zahl(p.muenzen)}</i></div>}
      </div>
      <div className="shn-preiszeile">
        {!fertig && p.wert > (p.preis ?? 0) ? <del>{tf(p.waehrung === 'gems' ? 'shopneu.wert.gems' : 'shopneu.wert.coins', { n: zahl(p.wert) })}</del> : <span />}
        {fertig ? <span className="shn-knopf is-aus">{p.gekauft ? `✓ ${t('shopneu.gekauft')}` : t('shopneu.paket.allesDa')}</span>
          : <button type="button" className={`shn-knopf${p.waehrung === 'gems' ? ' is-blau' : ''}`} disabled={!!busy || fehlt} onClick={() => setKauf({ art: 'angebot', angebot: p })}>
            {p.waehrung === 'gems' ? <Stein /> : <Muenze />}{busy === p.id ? '…' : zahl(p.preis ?? 0)}
          </button>}
      </div>
      {p.stuecke.some((s) => s.besessen) && !fertig && <small className="shn-paket-hinweis">{t('shopneu.paket.anteilig')}</small>}
    </article>;
  };

  // --- Reiter ------------------------------------------------------------------
  const reiterAngebote = (): React.JSX.Element => <>
    {steine && angebote && !angebote.startgeschenk.geholt && <section className="shn-geschenk">
      <img src="/hub/symbol-edelstein.webp" alt="" />
      <div><strong>{tf('shopneu.start.titel', { n: angebote.startgeschenk.betrag })}</strong><small>{t('shopneu.start.text')}</small></div>
      <button type="button" className="shn-knopf is-blau" disabled={!!busy} onClick={() => void ausfuehren('start', () => api.startgeschenk())}>{t('shopneu.abholen')}</button>
    </section>}
    {(angebote?.pakete ?? []).filter((p) => steine || p.waehrung === 'coins').map(paketKarte)}
    {markt && <div className="shn-zwei">
      <div className="shn-kiste"><img src="/hub/muenze.png" alt="" /><strong>{tf('markt.geschenk.muenzen', { n: markt.gratisMuenzen.betrag })}</strong>
        <button type="button" className="shn-knopf" disabled={!!busy || markt.gratisMuenzen.geholt} onClick={() => void ausfuehren('gratis', () => api.marktGratis(markt.tag))}>{markt.gratisMuenzen.geholt ? t('markt.geschenk.abgeholt') : t('markt.geschenk.abholen')}</button></div>
      <div className="shn-kiste"><img src={truhenBild('holz')} alt="" /><strong>{t('markt.truhe.titel')}</strong>
        <button type="button" className="shn-knopf" disabled={!!busy || !truhen?.tag.offen || truhen.tag.geholt} onClick={() => { if (truhen) void ausfuehren('truhe', async () => setFund(await api.openChest(truhen.tag.id))); }}>{truhen?.tag.geholt ? t('markt.truhe.geoeffnet') : t('markt.truhe.oeffnen')}</button></div>
    </div>}
    {markt && <section>
      {kopfzeile(t('shopneu.sonder.titel'), tf('shopneu.sonder.zusatz', { zeit: uhr }))}
      <div className="markt-sonder">{markt.angebote.filter((a) => a.stufe).map(marktKarte)}</div>
    </section>}
    {deal && <section>
      {kopfzeile(t('shopneu.deal.titel'), t('shopneu.deal.zusatz'))}
      <div className="shn-deal">
        {kachel(deal.itemId, deal.seltenheit, deal.besessen, deal.preis, { normal: deal.normalpreis })}
        <div className="shn-deal-text">
          <strong>{nameVon(deal.itemId)}</strong>
          <span><del>{zahl(deal.normalpreis)}</del> <Stein />{zahl(deal.preis)}</span>
          <small>{t('shopneu.deal.text')}</small>
          {!deal.besessen && <button type="button" className="shn-knopf is-blau" disabled={!!busy || me.gems < deal.preis} onClick={() => setKauf({ art: 'stueck', id: deal.itemId, name: nameVon(deal.itemId), gems: deal.preis, normal: deal.normalpreis })}><Stein />{zahl(deal.preis)}</button>}
        </div>
      </div>
    </section>}
  </>;

  const reiterPinguin = (): React.JSX.Element => {
    const heute = markt?.angebote.filter((a) => !a.stufe && a.spiel === 'allgemein') ?? [];
    const regal: { id: string; seltenheit: string; besessen: boolean; gems: number }[] = fach === 'emote'
      ? (shop?.tischware ?? []).filter((w) => w.art === 'lobbyemote' && w.preis.gems > 0).map((w) => ({ id: w.id, seltenheit: w.seltenheit, besessen: w.besessen, gems: w.preis.gems }))
      : (shop?.regale.find((r) => r.slot === fach)?.stuecke ?? []).filter((s: RegalStueck) => !s.geschenk && s.preis.gems > 0).map((s) => ({ id: s.id, seltenheit: s.seltenheit, besessen: s.besessen, gems: s.preis.gems }));
    const heutePreis = (id: string): number | null => markt?.angebote.find((a) => a.aufgedeckt && a.artikel?.id === id && !a.besessen)?.preis ?? null;
    regal.sort((a, b) => Number(a.besessen) - Number(b.besessen) || a.gems - b.gems);
    return <>
      <section>
        {kopfzeile(t('shopneu.heute.titel'), tf('shopneu.heute.zusatz', { zeit: uhr }))}
        {heute.length ? <div className="markt-regulaer">{heute.map(marktKarte)}</div> : <p className="shn-hinweis">{t('shopneu.heute.leer')}</p>}
      </section>
      {steine && <section>
        {kopfzeile(t('shopneu.regal.pinguin'), t('shopneu.regal.zusatz'))}
        <div className="shn-chips" role="tablist" aria-label={t('shopneu.faecher')}>
          {PINGUIN_FAECHER.map((f) => <button key={f} type="button" role="tab" aria-selected={fach === f} className={fach === f ? 'is-an' : undefined} onClick={() => setFach(f)}>{t(`shopneu.fach.${f}`)}</button>)}
        </div>
        <div className="shn-raster">{regal.map((s) => {
          const d = deal && deal.itemId === s.id ? deal : null;
          return kachel(s.id, s.seltenheit, s.besessen, d ? d.preis : s.gems, { normal: d ? d.normalpreis : undefined, heute: heutePreis(s.id) });
        })}</div>
        <p className="shn-hinweis">{t('shopneu.regal.hinweis')}</p>
      </section>}
    </>;
  };

  const reiterTisch = (): React.JSX.Element => {
    const spieleListe = tischSpiele();
    const heute = (markt?.angebote ?? []).filter((a) => !a.stufe && a.spiel !== 'allgemein' && (spiel === 'alle' || a.spiel === spiel));
    const regal = (shop?.tischware ?? []).filter((w: RegalWare) => w.art === tischArt && w.preis.gems > 0 && !w.nurErspielt)
      .sort((a, b) => Number(a.besessen) - Number(b.besessen) || a.preis.gems - b.preis.gems);
    return <>
      <section>
        {kopfzeile(t('shopneu.heute.titel'), tf('shopneu.heute.zusatz', { zeit: uhr }))}
        <div className="shn-chips" role="tablist" aria-label={t('markt.kategorien')}>
          {['alle', ...spieleListe].map((id) => <button key={id} type="button" role="tab" aria-selected={spiel === id} className={spiel === id ? 'is-an' : undefined} onClick={() => setSpiel(id)}>
            {id !== 'alle' && <img src={zeichnung(id) ?? bannerFuer(id)} alt="" draggable={false} />}{SPIELNAMEN[id] ?? t('markt.filter.alle')}
          </button>)}
        </div>
        {heute.length ? <div className="markt-regulaer">{heute.map(marktKarte)}</div> : <p className="shn-hinweis">{t('shopneu.heute.leer')}</p>}
      </section>
      {steine && <section>
        {kopfzeile(t('shopneu.regal.tisch'), t('shopneu.regal.zusatz'))}
        <div className="shn-chips" role="tablist" aria-label={t('shopneu.faecher')}>
          {TISCH_ARTEN.map((a) => <button key={a} type="button" role="tab" aria-selected={tischArt === a} className={tischArt === a ? 'is-an' : undefined} onClick={() => setTischArt(a)}>{t(`shopneu.tischart.${a}`)}</button>)}
        </div>
        <div className="shn-waren">{regal.map((w) => {
          const name = nameVon(w.id);
          return <button key={w.id} id={`shn-${w.id}`} type="button" className={`shn-ware${w.besessen ? ' ist-eigen' : ''}`} disabled={w.besessen || !!busy}
            onClick={() => setKauf({ art: 'stueck', id: w.id, name, gems: w.preis.gems })} aria-label={w.besessen ? `${name}, ${t('shopneu.gekauft')}` : tf('shopneu.kachel.aria', { name, n: w.preis.gems })}>
            <MarktBild artikel={{ id: w.id, art: w.art, wert: w.wert }} />
            <strong>{name}</strong>
            <span>{w.besessen ? <>✓ {t('shopneu.gekauft')}</> : <><Stein />{zahl(w.preis.gems)}</>}</span>
          </button>;
        })}</div>
        <p className="shn-hinweis">{t('shopneu.tisch.hinweis')}</p>
      </section>}
    </>;
  };

  const zeile = (key: string, bild: string, titel: string, unter: string, knopf: React.JSX.Element): React.JSX.Element =>
    <div key={key} className="shn-zeile"><img src={bild} alt="" draggable={false} /><span><strong>{titel}</strong><small>{unter}</small></span>{knopf}</div>;
  const reiterSchatz = (): React.JSX.Element => <>
    {steine && <section>
      {kopfzeile(t('laden.edelsteine.titel'), t('shopneu.schatz.edelsteine'))}
      {(shop?.edelsteinpakete ?? []).map((p) => zeile(p.id, '/hub/symbol-edelstein.webp', `${zahl(p.gibt?.betrag ?? 0)} ${t('waehrung.gems')}`,
        p.bonus ? tf('shopneu.schatz.bonus', { n: p.bonus }) : t(p.nameKey),
        <span className="shn-knopf is-aus is-bald">{p.cents !== null && <b>{euro(p.cents)}</b>}<small>{t('laden.kommtBald')}</small></span>))}
    </section>}
    {steine && <section>
      {kopfzeile(t('laden.muenzen.titel'), t('shopneu.schatz.gegenSteine'))}
      {(shop?.muenzpakete ?? []).map((p) => zeile(p.id, '/hub/symbol-muenze.webp', `${zahl(p.gibt?.betrag ?? 0)} ${t('waehrung.coins')}`,
        p.bonus ? tf('shopneu.schatz.bonus', { n: p.bonus }) : t(p.nameKey),
        <button type="button" className="shn-knopf is-blau" disabled={!!busy || !p.kaufbar || me.gems < (p.gems ?? 0)} onClick={() => setKauf({ art: 'paket', paket: p })}><Stein />{busy === p.id ? '…' : zahl(p.gems ?? 0)}</button>))}
    </section>}
    {steine && <section>
      {kopfzeile(t('laden.truhen.titel'), t('shopneu.schatz.spanne'))}
      <div className="shn-truhen">{(shop?.truhen ?? []).map((tr) => <div key={tr.id} className="shn-kiste">
        <img src={truhenBild(tr.grad)} alt="" /><strong>{tf('laden.truhe.spanne', { von: tr.von, bis: tr.bis })}</strong>
        <button type="button" className="shn-knopf is-blau" disabled={!!busy || me.gems < tr.gems} onClick={() => setKauf({ art: 'truhe', truhe: tr })} aria-label={`${t(tr.nameKey)}: ${tf('laden.kauf.edelsteineZahlen', { n: tr.gems })}`}><Stein />{zahl(tr.gems)}</button>
      </div>)}</div>
    </section>}
    <section>
      {kopfzeile(t('waehrung.broJetons'), t('shopneu.schatz.gegenMuenzen'))}
      {(shop?.jetonpakete ?? []).map((p) => zeile(p.id, '/hub/symbol-brojeton.webp', `${zahl(p.gibt?.betrag ?? 0)} ${t('waehrung.broJetons')}`, t('shopneu.schatz.jetons'),
        <button type="button" className="shn-knopf" disabled={!!busy || !p.kaufbar || me.coins < (p.coins ?? 0)} onClick={() => setKauf({ art: 'paket', paket: p })}><Muenze />{busy === p.id ? '…' : zahl(p.coins ?? 0)}</button>))}
    </section>
  </>;

  // --- Rückfrage -------------------------------------------------------------
  const frage = ((): { titel: string; bild: React.JSX.Element | null; text: string; waehrung: Waehrung; betrag: number } | null => {
    if (!kauf) return null;
    if (kauf.art === 'stueck') return { titel: tf('markt.kaufen.titel', { artikel: kauf.name }), bild: <Stueckbild id={kauf.id} groesse={5} />, text: kauf.normal ? tf('shopneu.frage.deal', { n: zahl(kauf.normal) }) : t('shopneu.frage.stueck'), waehrung: 'gems', betrag: kauf.gems };
    if (kauf.art === 'markt') return { titel: tf('markt.kaufen.titel', { artikel: kauf.angebot.artikel ? marktName(kauf.angebot.artikel) : '' }), bild: kauf.angebot.artikel ? <MarktBild artikel={kauf.angebot.artikel} /> : null, text: t('shopneu.frage.markt'), waehrung: 'coins', betrag: kauf.angebot.preis ?? 0 };
    if (kauf.art === 'angebot') return { titel: tf('markt.kaufen.titel', { artikel: t(kauf.angebot.nameKey) }), bild: null, text: t('shopneu.frage.paket'), waehrung: kauf.angebot.waehrung, betrag: kauf.angebot.preis ?? 0 };
    if (kauf.art === 'truhe') return { titel: t(kauf.truhe.nameKey), bild: <img src={truhenBild(kauf.truhe.grad)} alt="" />, text: tf('laden.kauf.truhe', { von: kauf.truhe.von, bis: kauf.truhe.bis }), waehrung: 'gems', betrag: kauf.truhe.gems };
    const gibt = kauf.paket.gibt;
    return { titel: t(kauf.paket.nameKey), bild: null, text: gibt ? `${zahl(gibt.betrag)} ${t(`waehrung.${gibt.waehrung}`)}` : '', waehrung: kauf.paket.coins !== null ? 'coins' : 'gems', betrag: kauf.paket.coins ?? kauf.paket.gems ?? 0 };
  })();

  return <div className="hb-spiele tages-shop shn" data-gezeichnet={gezeichnet || undefined}>
    <header className="shn-kopf">
      <h1 className="shn-titel">{t('markt.titel')}</h1>
      <span className="shn-gut">
        <span aria-label={tf('rahmen.muenzen', { n: me.coins })}><Muenze />{zahl(me.coins)}</span>
        {steine && <span aria-label={tf('rahmen.edelsteine', { n: me.gems })}><Stein />{zahl(me.gems)}</span>}
      </span>
    </header>
    <nav className="shn-reiter" role="tablist" aria-label={t('shopneu.reiter')}>
      {REITER.map((r) => <button key={r} type="button" role="tab" aria-selected={reiter === r} className={reiter === r ? 'is-an' : undefined} onClick={() => setReiter(r)}>{t(`shopneu.reiter.${r}`)}</button>)}
    </nav>
    <div className="hb-spiele-rolle shn-rolle">
      {fehler && <p className="markt-fehler" role="alert">{fehler}<button onClick={() => setFehler(null)}>{t('shopneu.ok')}</button></p>}
      {ladeFehler && <p className="markt-fehler" role="alert">{t('markt.fehler.laden')}<button onClick={() => void laden()}>{t('markt.erneut')}</button></p>}
      {!markt && !shop && !ladeFehler && <p role="status" className="markt-laden">{t('markt.vorbereitet')}</p>}
      {reiter === 'angebote' && reiterAngebote()}
      {reiter === 'pinguin' && reiterPinguin()}
      {reiter === 'tisch' && reiterTisch()}
      {reiter === 'schatz' && reiterSchatz()}
    </div>
    {kauf && frage && <HbBlatt titel={frage.titel} label={t('laden.kauf.label')} onClose={() => setKauf(null)} klasse="is-klein">
      <div className="hb-mitte shn-frage">
        {frage.bild && <span className="shn-frage-bild">{frage.bild}</span>}
        {kauf.art === 'angebot' && <div className="shn-inhalt">{kauf.angebot.stuecke.filter((s) => !s.besessen).map((s) => <div key={s.id}><Stueckbild id={s.id} groesse={2.6} /><i>{nameVon(s.id)}</i></div>)}{kauf.angebot.muenzen > 0 && <div><img src="/hub/symbol-muenze.webp" alt="" /><i>{zahl(kauf.angebot.muenzen)}</i></div>}</div>}
        <p className="hb-text">{frage.text}</p>
      </div>
      <div className="hb-knopfreihe">
        <button type="button" className="hb-kn is-zweit is-haupt" onClick={() => setKauf(null)}>{t('laden.spaeter')}</button>
        <button type="button" className="hb-kn is-gold is-haupt" disabled={!!busy || (frage.waehrung === 'gems' ? me.gems : me.coins) < frage.betrag}
          aria-label={tf(frage.waehrung === 'gems' ? 'laden.kauf.edelsteineZahlen' : 'laden.kauf.muenzenZahlen', { n: frage.betrag })}
          onClick={() => bestaetigt(kauf)}>
          <img className="hb-kn-bild" src={frage.waehrung === 'gems' ? '/hub/symbol-edelstein.webp' : '/hub/symbol-muenze.webp'} alt="" />{zahl(frage.betrag)}
        </button>
      </div>
      {(frage.waehrung === 'gems' ? me.gems : me.coins) < frage.betrag && <p className="hb-klein hb-mitte-text">{t(frage.waehrung === 'gems' ? 'laden.fehltEdelsteine' : 'laden.fehltMuenzen')}</p>}
    </HbBlatt>}
    {fund && <FundBlatt fund={fund} onClose={() => setFund(null)} />}
  </div>;
}
