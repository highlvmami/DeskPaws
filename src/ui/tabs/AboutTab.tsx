import { useTranslation } from 'react-i18next';
import { useUi } from '../store';
import { PixelIcon } from '../components/PixelIcon';

export function AboutTab() {
  const { t } = useTranslation();
  const app = useUi((s) => s.app);
  return (
    <div className="about">
      <PixelIcon size={6} />
      <h2>{t('app.name')}</h2>
      <p>{t('about.version', { version: app?.version ?? '…' })}</p>
      <p className="muted">{t('about.privacy')}</p>
    </div>
  );
}
