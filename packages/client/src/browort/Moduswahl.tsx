import { t } from '../i18n';

export function Moduswahl({ quadorle, wechseln, gesperrt }: {
  quadorle: boolean; wechseln: () => void; gesperrt: boolean;
}) {
  return <div className="bw-modus" role="group" aria-label={t('browort.ui.modus')}>
    <button type="button" aria-pressed={!quadorle} disabled={gesperrt} onClick={quadorle ? wechseln : undefined}>
      {t('browort.ui.klassisch')}
    </button>
    <button type="button" aria-pressed={quadorle} disabled={gesperrt} onClick={quadorle ? undefined : wechseln}>Quadorle</button>
  </div>;
}
