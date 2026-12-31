import { type Aktion, type ManufakturStand, ausbildungsVorschau, freieLehrbriefe, platzVon, werkstattChronik } from '@brauweg/manufaktur-kern';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { HbBlatt } from '../screens/HbBlatt';
import { alleZiele } from './Blaetter';
import { abzeichenBild, manufakturBild } from './bilder';
import { faehigkeitText, rangName, stationKennung, stationName } from './namen';

export function Meisterschule({ stand, jetzt, onAktion, onClose }: { stand: ManufakturStand; jetzt: number; onAktion: (a: Aktion) => void; onClose: () => void }): React.JSX.Element {
  const ziele = alleZiele(stand).filter(z => platzVon(stand, z).pool.length > 0);
  const briefe = freieLehrbriefe(stand);
  return <HbBlatt titel={t('manufaktur.schule')} onClose={onClose}>
    <div className="mf-schule">
      <img className="mf-auftrag-hero" src="/manufaktur/meisterschule.webp" alt={t('manufaktur.schule.bild')} />
      <div className="mf-schule-konto"><strong>{tn('manufaktur.schule.briefe', briefe)}</strong><span>{t('manufaktur.schule.woher')}</span></div>
      <p className="hb-text">{t('manufaktur.schule.text')}</p>
      {ziele.length === 0 && <p className="hb-text">{t('manufaktur.schule.leer')}</p>}
      {ziele.map(z => <section className="mf-schule-station" key={stationKennung(z)} aria-label={stationName(z)}>
        <h3>{stationName(z)}</h3>
        {platzVon(stand, z).pool.map(m => {
          const v = ausbildungsVorschau(stand, z, m.id, jetzt)!;
          return <article key={m.id} className="mf-schule-karte">
            <div className="mf-schule-rang"><img src={abzeichenBild(m.rang)} alt="" /><strong>{rangName(m.rang)}{v.danach && <> → {rangName(v.danach)}</>}</strong></div>
            <p>{faehigkeitText(stand, z.art, m.rang, m.art)}</p>
            {v.danach ? <>
              <p className="mf-schule-danach">{tf('manufaktur.schule.danach', { text: faehigkeitText(stand, z.art, v.danach, m.art) })}</p>
              <p className="mf-auftrag-leise">{tf('manufaktur.schule.pause', { n: Math.round(v.pauseNachher / 60_000) })}</p>
              <button type="button" className="hb-kn is-gold is-breit" disabled={!v.leistbar} onClick={() => onAktion({ typ: 'ausbilden', ziel: z, id: m.id })} aria-label={tn('manufaktur.schule.ausbilden.name', v.lehrbriefe, { station: stationName(z), id: m.id })}>
                {v.wirkt ? t('manufaktur.schule.wirkt') : briefe < v.lehrbriefe ? tn('manufaktur.schule.sammeln', v.lehrbriefe - briefe) : tn('manufaktur.schule.ausbilden', v.lehrbriefe)}
              </button>
            </> : <strong className="mf-schule-danach">{t('manufaktur.schule.hoechster')}</strong>}
          </article>;
        })}
      </section>)}
    </div>
  </HbBlatt>;
}

export function ChronikBlatt({ stand, onClose }: { stand: ManufakturStand; onClose: () => void }): React.JSX.Element {
  const eintraege = werkstattChronik(stand);
  const fertig = eintraege.filter(e => e.erreicht).length;
  return <HbBlatt titel={t('manufaktur.chronik')} onClose={onClose}>
    <div className="mf-schule">
      <img className="mf-auftrag-hero" src={manufakturBild(stand.manufaktur)} alt={t('manufaktur.chronik.bild')} />
      <h3>{tf('manufaktur.chronik.anzahl', { a: fertig, b: eintraege.length })}</h3>
      <p className="hb-text">{t('manufaktur.chronik.text')}</p>
      <div className="mf-chronik-liste">{eintraege.map(e => <article key={e.kennung} className={`mf-chronik-eintrag${e.erreicht ? ' is-erreicht' : ''}`}>
        <span aria-hidden="true">{e.erreicht ? '★' : '☆'}</span><div><h3>{t(`manufaktur.erinnerung.${e.kennung}`)}</h3><p>{t(`manufaktur.erinnerung.${e.kennung}.text`)}</p><small>{e.erreicht ? t('manufaktur.chronik.erreicht') : `${e.ist} / ${e.soll}`}</small>
          <progress value={e.ist} max={e.soll} aria-label={tf('manufaktur.chronik.fortschritt', { titel: t(`manufaktur.erinnerung.${e.kennung}`) })} />
        </div>
      </article>)}</div>
    </div>
  </HbBlatt>;
}
