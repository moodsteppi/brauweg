import { type Aktion, type ManufakturStand, AUFTRAGSABZEICHEN, auftragsangebote, auftragFertig, auftragsSiegel } from '@brauweg/manufaktur-kern';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { HbBlatt } from '../screens/HbBlatt';
import { siegelBild } from './bilder';
import { kurz } from './zahlen';

export function AuftraegeBlatt({ stand, onAktion, onSchule, onChronik, onClose }: {
  onSchule: () => void; onChronik: () => void;
  stand: ManufakturStand; onAktion: (aktion: Aktion) => void; onClose: () => void;
}): React.JSX.Element {
  const buch = stand.auftraege;
  const aktiv = buch.aktiv;
  const fertig = auftragFertig(stand);
  const angebote = auftragsangebote(stand);
  const siegel = auftragsSiegel(buch.erledigt + 1);
  return <HbBlatt titel={t('manufaktur.brett')} onClose={onClose}>
    <div className="mf-auftraege">
      <img className="mf-auftrag-hero" src="/manufaktur/auftragsbrett.webp" alt={t('manufaktur.brett.bild')} />
      <p className="hb-text">{t('manufaktur.brett.text')}</p>
      {aktiv ? <section className="mf-auftrag-karte is-aktiv" aria-label={t('manufaktur.brett.laufend')}>
        <small>{t(fertig ? 'manufaktur.brett.vollstaendig' : 'manufaktur.brett.inArbeit')}</small>
        <h3>{t(`manufaktur.kunde.${aktiv.art}`)}</h3>
        <p>{tf('manufaktur.brett.verkauft', { a: kurz(aktiv.geliefert), b: kurz(aktiv.ziel) })}</p>
        <progress value={aktiv.geliefert} max={aktiv.ziel} aria-label={t('manufaktur.brett.fortschritt')} />
        <p>{t('manufaktur.brett.praemie')}: <strong>{tf('manufaktur.taler', { n: kurz(aktiv.belohnung) })}</strong>{siegel > 0 && <> {tn('manufaktur.brett.siegelDazu', siegel)}</>}</p>
        <button type="button" className="hb-kn is-gold is-breit" disabled={!fertig} onClick={() => onAktion({ typ: 'auftrag-abholen' })}>
          {t(fertig ? 'manufaktur.brett.abholen' : 'manufaktur.brett.automatisch')}
        </button>
        <p className="mf-auftrag-leise">{t('manufaktur.brett.keineFrist')}</p>
      </section> : <div className="mf-auftrag-angebote">
        {angebote.map((a) => <section className="mf-auftrag-karte" key={a.art} aria-label={t(`manufaktur.kunde.${a.art}`)}>
          <small>{t(`manufaktur.kunde.${a.art}.umfang`)}</small><h3>{t(`manufaktur.kunde.${a.art}`)}</h3><p>{t(`manufaktur.kunde.${a.art}.text`)}</p>
          <dl><div><dt>{t('manufaktur.brett.liefern')}</dt><dd>{tf('manufaktur.taler', { n: kurz(a.ziel) })}</dd></div><div><dt>{t('manufaktur.brett.praemie')}</dt><dd>+{tf('manufaktur.taler', { n: kurz(a.belohnung) })}</dd></div></dl>
          <button type="button" className="hb-kn is-gold is-breit" disabled={!a.frei} onClick={() => onAktion({ typ: 'auftrag-annehmen', art: a.art })} aria-label={tf('manufaktur.brett.annehmen.name', { kunde: t(`manufaktur.kunde.${a.art}`) })}>
            {a.frei ? t('manufaktur.brett.annehmen') : t(`manufaktur.kunde.${a.art}.ab`)}
          </button>
        </section>)}
      </div>}
      <div className="mf-werkstatt-links">
        <button type="button" className="hb-kn is-gold" onClick={onSchule}>{t('manufaktur.schule')}</button>
        <button type="button" className="hb-kn" onClick={onChronik}>{t('manufaktur.chronik')}</button>
      </div>
      <p className="mf-auftrag-leise">{t('manufaktur.brett.lehrbrief')}</p>
      <section className="mf-auftrag-sammlung" aria-label={t('manufaktur.brett.auszeichnungen')}>
        <h3>{t('manufaktur.brett.ruf')}</h3><p>{tn('manufaktur.brett.erledigt', buch.erledigt)}</p>
        <div className="mf-auftrag-abzeichen">{AUFTRAGSABZEICHEN.map((a) => <div key={a.ab} className={buch.erledigt >= a.ab ? 'is-erreicht' : ''}>
          <span aria-hidden="true">{buch.erledigt >= a.ab ? '★' : '☆'}</span>
          <strong>{t(`manufaktur.abzeichen.${a.ab}`)}</strong><small>{tn('manufaktur.brett.auftraege', a.ab)}{a.siegel > 0 && <> · <img src={siegelBild()} alt="" /> {tn('manufaktur.buch.siegel', a.siegel)}</>}</small>
        </div>)}</div>
        <p className="mf-auftrag-leise">{t('manufaktur.brett.einmalig')}</p>
      </section>
    </div>
  </HbBlatt>;
}
