import { gezeichnet } from '../../illustrationen';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  api, ApiError, SLOTS,
  type Angebote, type Fund, type MarktAngebot, type MarktArtikel, type Me, type Paket, type PaketAngebot,
  type Shop, type Slot, type Tagesmarkt, type Truhen, type Waehrung,
  type KistenArt, type KistenFund, type KistenUebersicht,
} from '../../api';
import { KistenOeffnung } from '../../kisten/KistenOeffnung';
import { ChancenBlatt } from '../../kisten/ChancenBlatt';
import { kistenBild, kistenName, kistenNeu, neueAnfrage } from '../../kisten/kisten';
import { aktiveSprache, t, zahl } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { mitEdelsteinen } from '../../laufzeit';
import { gibtEsHier } from '../../umfang';
import { spiele } from '../../klang';
import { truhenBild } from '../../truhenbild';
import { portraitVon } from '../../startseite/lobby';
import { figurVonSkin } from '../../spind/skin';
import { StueckBild } from '../../spind/StueckBild';
import { FundBlatt } from '../Aufgaben';
import { HbBlatt } from '../HbBlatt';
import { MarktBild, marktArt, marktName } from '../MarktBild';
import { Fehler, Laedt, Leer } from '../Zustand';
import { TEILGRUPPEN, teilMit } from '../../minispiele/kart/baukasten';
import '../tagesmarkt.css';
import './shop-neu.css';

export type ShopReiter = 'angebote' | 'pinguin' | 'tisch' | 'schatz';
export interface ShopZiel { spiel: string; artikel?: string; reiter?: ShopReiter }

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
/** Letzter Tag eines Angebots: `endetAm` ist die Mitternacht danach. */
const letzterTag = (iso: string): string => new Intl.DateTimeFormat(aktiveSprache() === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' }).format(new Date(Date.parse(iso) - 1));

/** Was nachgefragt wird, bevor abgebucht wird — ein Tipp kostet nie etwas. */
type Kauf =
  | { art: 'stueck'; id: string; name: string; gems: number; normal?: number }
  | { art: 'paket'; paket: Paket }
  | { art: 'angebot'; angebot: PaketAngebot }
  | { art: 'markt'; angebot: MarktAngebot }
  /** Kart-Teil: in Münzen oder Edelsteinen, wie der Knopf es sagt (beides geht über den normalen Kaufweg). */
  | { art: 'teil'; id: string; wert: string; name: string; waehrung: Waehrung; betrag: number }
  /** `anfrage` wird beim Öffnen der Rückfrage gewürfelt: Ein zweiter Tipp nach Funkloch bucht nicht doppelt. */
  | { art: 'kiste'; kiste: KistenArt; preis: number; anfrage: string };

export function ShopNeu({ me, ziel, onGuthaben, onSammlung }: {
  me: Me; ziel: ShopZiel; onGuthaben: () => void; onSammlung: (spiel: string) => void;
}): React.JSX.Element {
  const steine = mitEdelsteinen();
  const [markt, setMarkt] = useState<Tagesmarkt | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [truhen, setTruhen] = useState<Truhen | null>(null);
  // Kisten-Rework: Kauf-Kisten, Chancen und die Tageskiste statt der Tagestruhe.
  const [neu] = useState(kistenNeu);
  const [kisten, setKisten] = useState<KistenUebersicht | null>(null);
  const [kistenFund, setKistenFund] = useState<KistenFund | null>(null);
  const [chancen, setChancen] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [ladeFehler, setLadeFehler] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [fund, setFund] = useState<Pick<Fund, 'grad' | 'coins'> | null>(null);
  const [kauf, setKauf] = useState<Kauf | null>(null);
  const [jetzt, setJetzt] = useState(Date.now());
  const offset = useRef(0), sperre = useRef(false), erneuert = useRef(false), wunsch = useRef('');

  const uebernehmen = useCallback((m: Tagesmarkt) => {
    offset.current = Date.parse(m.serverZeit) - Date.now(); setMarkt(m); erneuert.current = false;
  }, []);
  const laden = useCallback(async () => {
    // Jede Quelle für sich: Fällt eine aus, bleibt der Rest des Shops stehen.
    const [m, s, k] = await Promise.allSettled([api.tagesmarkt(), api.shop(), neu ? api.kisten() : api.chests()]);
    if (m.status === 'fulfilled') uebernehmen(m.value);
    if (s.status === 'fulfilled') setShop(s.value);
    if (k.status === 'fulfilled') {
      if (neu) setKisten(k.value as KistenUebersicht);
      else setTruhen(k.value as Truhen);
    }
    setLadeFehler(m.status === 'rejected' && s.status === 'rejected');
  }, [uebernehmen, neu]);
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

  const regulaer = useMemo(() => markt?.angebote.filter(a => !a.stufe && a.artikel && !a.leer).slice(0, 6) ?? [], [markt]);
  useEffect(() => {
    if (!ziel.artikel || !markt || !shop) return;
    const kennung = markt.tag + ':' + ziel.artikel;
    if (wunsch.current === kennung) return;
    const angebot = [...regulaer, ...markt.angebote.filter(a => a.stufe)].find(a => a.artikel?.id === ziel.artikel);
    const element = document.getElementById(angebot ? `markt-${angebot.id}` : `shn-${ziel.artikel}`)
      ?? document.getElementById('shn-tagesauswahl');
    element?.scrollIntoView?.({ block: 'center' });
    wunsch.current = kennung;
  }, [ziel.artikel, markt, shop, regulaer]);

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
    else if (k.art === 'teil') void ausfuehren(k.id, async () => { await api.buyItem(k.id, k.waehrung); spiele('kauf'); });
    else if (k.art === 'paket') void ausfuehren(k.paket.id, async () => { await api.buyPack(k.paket.id); spiele('kauf'); });
    else if (k.art === 'angebot') void ausfuehren(k.angebot.id, async () => { await api.buyAngebot(k.angebot.id); spiele('kauf'); });
    else if (k.art === 'kiste') void ausfuehren(`kiste-${k.kiste}`, async () => { setKistenFund(await api.kisteKaufen(k.kiste, k.anfrage)); spiele('kauf'); });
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
        <strong>{busy === a.id ? t('markt.aufdecken.laeuft') : t('markt.aufdecken')}</strong>
      </button> : a.artikel && <>
        <MarktBild artikel={a.artikel} /><small className="markt-art">{marktArt(a.artikel)}</small><strong className="markt-artikelname">{marktName(a.artikel)}</strong>
        <span className="markt-preis">{a.rabatt > 0 && <del>{a.normalpreis !== null && zahl(a.normalpreis)}</del>}<img src="/hub/symbol-muenze.webp" alt={t('markt.preis.alt')} />{a.preis !== null && zahl(a.preis)}</span>
        {a.besessen ? <button className="markt-knopf ist-eigen" onClick={() => onSammlung(a.spiel === 'alle' ? a.artikel?.art === 'pinguin' ? 'allgemein' : a.artikel?.wert === 'schach-pinguin' ? 'brochess' : 'doppelkopf' : a.spiel)}>{t('markt.zurSammlung')}</button>
          : <button className="markt-knopf" disabled={!!busy || me.coins < (a.preis ?? 0)} onClick={() => setKauf({ art: 'markt', angebot: a })}>{busy === a.id ? t('markt.kauftGerade') : me.coins < (a.preis ?? 0) ? t('markt.muenzenFehlen') : t('markt.kaufen')}</button>}
      </>}
  </article>;

  const kopfzeile = (titel: string, zusatz?: string): React.JSX.Element => <h2 className="shn-zw">{titel}{zusatz && <small>{zusatz}</small>}</h2>;
  const angebote: Angebote | undefined = shop?.angebote;
  const deal = steine ? angebote?.deal : undefined;

  /**
   * Das Bild des Deals — nur das Bild. Name und Preis stehen direkt daneben:
   * Bis zum 23.12.2026 trug die Kachel beides noch einmal, und derselbe Preis
   * stand dreimal in einem Kasten (Kachel, Text, Knopf).
   */
  const dealBild = (d: NonNullable<typeof deal>): React.JSX.Element => {
    const name = nameVon(d.itemId);
    return <button id={`shn-${d.itemId}`} type="button" className="shn-kachel" title={t(`seltenheit.${d.seltenheit}`)}
      disabled={d.besessen || !!busy} onClick={() => setKauf({ art: 'stueck', id: d.itemId, name, gems: d.preis, normal: d.normalpreis })}
      aria-label={d.besessen ? `${name}, ${t('shopneu.gekauft')}` : tf('shopneu.kachel.aria', { name, n: d.preis })}>
      {!d.besessen && <span className="shn-rabatt">−{Math.round((1 - d.preis / d.normalpreis) * 100)} %</span>}
      <span className="shn-kachel-bild"><Stueckbild id={d.itemId} groesse={5} /></span>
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

  const pakete = (angebote?.pakete ?? []).filter((p) => steine || p.waehrung === 'coins');
  const angeboteSeite = <>
    {markt && <section>
      {kopfzeile(t('markt.geschenk.titel'))}
      <div className="shn-zwei">
      <div className="shn-kiste"><img src="/hub/symbol-muenze.webp" alt="" /><strong>{tf('markt.geschenk.muenzen', { n: markt.gratisMuenzen.betrag })}</strong>
        <button type="button" className="shn-knopf" disabled={!!busy || markt.gratisMuenzen.geholt} onClick={() => void ausfuehren('gratis', () => api.marktGratis(markt.tag))}>{markt.gratisMuenzen.geholt ? t('markt.geschenk.abgeholt') : t('markt.geschenk.abholen')}</button></div>
      {neu ? <div className="shn-kiste"><img src={kistenBild('tag')} alt="" /><strong>{t('kisten.tag.titel')}</strong>
        {kisten && !kisten.tag.geholt && kisten.tag.erfuellt < kisten.tag.noetig
          ? <small className="shn-kiste-stand">{tf('kisten.tag.fortschritt', { erfuellt: kisten.tag.erfuellt, noetig: kisten.tag.noetig })}</small>
          : <button type="button" className="shn-knopf" disabled={!!busy || !kisten || kisten.tag.geholt} onClick={() => void ausfuehren('truhe', async () => setKistenFund(await api.tagesKisteOeffnen()))}>{kisten?.tag.geholt ? t('markt.truhe.geoeffnet') : t('markt.truhe.oeffnen')}</button>}</div>
      : <div className="shn-kiste"><img src={truhenBild('holz')} alt="" /><strong>{t('markt.truhe.titel')}</strong>
        <button type="button" className="shn-knopf" disabled={!!busy || !truhen?.tag.offen || truhen.tag.geholt} onClick={() => { if (truhen) void ausfuehren('truhe', async () => setFund(await api.openChest(truhen.tag.id))); }}>{truhen?.tag.geholt ? t('markt.truhe.geoeffnet') : t('markt.truhe.oeffnen')}</button></div>}
      </div>
    </section>}
    {steine && angebote && !angebote.startgeschenk.geholt && <section className="shn-geschenk">
      <img src="/hub/symbol-edelstein.webp" alt="" />
      <div><strong>{tf('shopneu.start.titel', { n: angebote.startgeschenk.betrag })}</strong><small>{t('shopneu.start.text')}</small></div>
      <button type="button" className="shn-knopf is-blau" disabled={!!busy} onClick={() => void ausfuehren('start', () => api.startgeschenk())}>{t('shopneu.abholen')}</button>
    </section>}
    {markt && <section>
      {kopfzeile(t('shopneu.sonder.titel'), tf('shopneu.sonder.zusatz', { zeit: uhr }))}
      <div className="markt-sonder">{markt.angebote.filter((a) => a.stufe).map(marktKarte)}</div>
    </section>}
    {deal && <section>
      {kopfzeile(t('shopneu.deal.titel'), t('shopneu.deal.zusatz'))}
      <div className="shn-deal">
        {dealBild(deal)}
        <div className="shn-deal-text">
          <strong>{nameVon(deal.itemId)}</strong>
          {/* Der Preis steht nur auf dem Knopf; hier bleibt, was er sonst kostet. */}
          {!deal.besessen && <span className="shn-deal-statt"><Stein /><del>{zahl(deal.normalpreis)}</del></span>}
          <small>{t('shopneu.deal.text')}</small>
          {deal.besessen ? <span className="shn-knopf is-aus">✓ {t('shopneu.gekauft')}</span> : <button type="button" className="shn-knopf is-blau" disabled={!!busy || me.gems < deal.preis} onClick={() => setKauf({ art: 'stueck', id: deal.itemId, name: nameVon(deal.itemId), gems: deal.preis, normal: deal.normalpreis })}><Stein />{zahl(deal.preis)}</button>}
        </div>
      </div>
    </section>}
    {neu && steine && kisten && kisten.kauf.length > 0 && <section aria-label={t('kisten.shop.titel')}>
      {kopfzeile(t('kisten.shop.titel'), t('kisten.shop.zusatz'))}
      <div className="shn-kaufkisten">
        {kisten.kauf.map((k) => <button key={k.art} type="button" className="shn-kaufkiste" data-art={k.art}
          disabled={!!busy} onClick={() => setKauf({ art: 'kiste', kiste: k.art, preis: k.preis, anfrage: neueAnfrage() })}
          aria-label={tf('kisten.shop.kaufen', { kiste: kistenName(k.art), n: k.preis })}>
          <img src={kistenBild(k.art)} alt="" draggable={false} />
          <strong>{kistenName(k.art)}</strong>
          <span className="shn-kachel-preis"><Stein />{zahl(k.preis)}</span>
        </button>)}
      </div>
      <button type="button" className="shn-chancen" onClick={() => setChancen(true)}>{t('kisten.shop.chancen')} ›</button>
    </section>}
    {pakete.length > 0 && <section>
      {kopfzeile(t('shopneu.pakete'))}
      {pakete.map(paketKarte)}
    </section>}
    {markt && <section id="shn-tagesauswahl" aria-label={t('shopneu.heute.titel')}>
      {kopfzeile(t('shopneu.heute.titel'), t('shopneu.normalpreis'))}
      {regulaer.length ? <div className="markt-regulaer">{regulaer.map(marktKarte)}</div>
        : <Leer text={t('shopneu.heute.leer')} />}
    </section>}
  </>;

  const zeile = (key: string, bild: string, titel: string, unter: string, knopf: React.JSX.Element): React.JSX.Element =>
    <div key={key} className="shn-zeile"><img src={bild} alt="" draggable={false} /><span><strong>{titel}</strong><small>{unter}</small></span>{knopf}</div>;
  // Kart-Baukasten (09.12.2026): die Shop-Teile, in Münzen überall, in Edelsteinen dort, wo es Edelsteine gibt.
  // Die Standardteile stehen nicht im Katalog — sie gehören allen und sind in der Wahl vor dem Rennen.
  const kartteile = (shop?.tischware ?? []).filter((w) => w.art === 'kartteil');
  const kartSeite = kartteile.length > 0 && <section className="shn-kartteile" aria-label={t('shopneu.kart.titel')}>
      {kopfzeile(t('shopneu.kart.titel'), t('shopneu.kart.zusatz'))}
      {kartteile.map((w) => {
        const teil = TEILGRUPPEN.map((g) => teilMit(g, w.wert)).find((x) => x !== undefined);
        const name = t(w.nameKey);
        const unter = teil ? `${t(`shopneu.kart.gruppe.${teil.gruppe}`)} · ${teil.stil}` : '';
        return zeile(w.id, `/kart/teile/bild/${w.wert}.webp`, name, unter, w.besessen
          ? <span className="shn-knopf is-aus">✓ {t('shopneu.gekauft')}</span>
          : <span className="shn-knopfpaar">
            <button type="button" className="shn-knopf" disabled={!!busy || me.coins < w.preis.coins} onClick={() => setKauf({ art: 'teil', id: w.id, wert: w.wert, name, waehrung: 'coins', betrag: w.preis.coins })}><Muenze />{zahl(w.preis.coins)}</button>
            {steine && <button type="button" className="shn-knopf is-blau" disabled={!!busy || me.gems < w.preis.gems} onClick={() => setKauf({ art: 'teil', id: w.id, wert: w.wert, name, waehrung: 'gems', betrag: w.preis.gems })}><Stein />{zahl(w.preis.gems)}</button>}
          </span>);
      })}
    </section>;
  // BroJetons taugen nur für den Pokertisch: Wo es Poker nicht gibt (in der App),
  // wäre das ein Kauf für nichts. Der Server lässt sie dort auch weg, aber die
  // App läuft bei Apples Prüfung noch gegen einen älteren.
  const broJetons = gibtEsHier('easypoker') && shop && shop.jetonpakete.length > 0 && <section>
      {kopfzeile(t('waehrung.broJetons'), t('shopneu.schatz.gegenMuenzen'))}
      {(shop?.jetonpakete ?? []).map((p) => zeile(p.id, '/hub/symbol-brojeton.webp', `${zahl(p.gibt?.betrag ?? 0)} ${t('waehrung.broJetons')}`, t('shopneu.schatz.jetons'),
        <button type="button" className="shn-knopf" disabled={!!busy || !p.kaufbar || me.coins < (p.coins ?? 0)} onClick={() => setKauf({ art: 'paket', paket: p })}><Muenze />{busy === p.id ? '…' : zahl(p.coins ?? 0)}</button>))}
    </section>;

  // --- Rückfrage -------------------------------------------------------------
  const frage = ((): { titel: string; bild: React.JSX.Element | null; text: string; waehrung: Waehrung; betrag: number } | null => {
    if (!kauf) return null;
    if (kauf.art === 'stueck') return { titel: tf('markt.kaufen.titel', { artikel: kauf.name }), bild: <Stueckbild id={kauf.id} groesse={5} />, text: kauf.normal ? tf('shopneu.frage.deal', { n: zahl(kauf.normal) }) : t('shopneu.frage.stueck'), waehrung: 'gems', betrag: kauf.gems };
    if (kauf.art === 'markt') return { titel: tf('markt.kaufen.titel', { artikel: kauf.angebot.artikel ? marktName(kauf.angebot.artikel) : '' }), bild: kauf.angebot.artikel ? <MarktBild artikel={kauf.angebot.artikel} /> : null, text: t('shopneu.frage.markt'), waehrung: 'coins', betrag: kauf.angebot.preis ?? 0 };
    if (kauf.art === 'angebot') return { titel: tf('markt.kaufen.titel', { artikel: t(kauf.angebot.nameKey) }), bild: null, text: t('shopneu.frage.paket'), waehrung: kauf.angebot.waehrung, betrag: kauf.angebot.preis ?? 0 };
    if (kauf.art === 'teil') return { titel: tf('markt.kaufen.titel', { artikel: kauf.name }), bild: <img className="shn-kaufkiste-bild" src={`/kart/teile/bild/${kauf.wert}.webp`} alt="" />, text: t('shopneu.frage.kartteil'), waehrung: kauf.waehrung, betrag: kauf.betrag };
    if (kauf.art === 'kiste') return { titel: tf('markt.kaufen.titel', { artikel: kistenName(kauf.kiste) }), bild: <img className="shn-kaufkiste-bild" src={kistenBild(kauf.kiste)} alt="" />, text: t('kisten.shop.frage'), waehrung: 'gems', betrag: kauf.preis };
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
    <div className="hb-spiele-rolle shn-rolle">
      {fehler && <Fehler meldung text={fehler} knopf={t('shopneu.ok')} onKnopf={() => setFehler(null)} />}
      {/* Erst zurücksetzen, dann laden: Sonst passiert beim Tippen sichtbar nichts, bis die Antwort da ist. */}
      {ladeFehler && <Fehler text={t('markt.fehler.laden')} knopf={t('markt.erneut')} onKnopf={() => { setLadeFehler(false); void laden(); }} />}
      {!markt && !shop && !ladeFehler && <Laedt text={t('markt.vorbereitet')} />}
      {angeboteSeite}
      {kartSeite}
      {broJetons}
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
    {kistenFund && <KistenOeffnung fund={kistenFund} sammlung={kisten?.sammlung} onFertig={() => { setKistenFund(null); void laden(); }} />}
    {chancen && kisten && <ChancenBlatt chancen={kisten.chancen} onClose={() => setChancen(false)} />}
  </div>;
}
