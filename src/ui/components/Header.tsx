import { useTranslation } from 'react-i18next';
import { bridge } from '../bridge';
import { useUi } from '../store';
import { PixelIcon } from './PixelIcon';

export function Header() {
  const { t } = useTranslation();
  const app = useUi((s) => s.app);
  const paused = app?.paused ?? false;

  return (
    <header className="header">
      <div className="brand">
        <PixelIcon size={4} />
        <div>
          <h1>{t('app.name')}</h1>
          <p className="muted small">{t('app.tagline')}</p>
        </div>
      </div>
      <div className="header-actions">
        {app?.update && (
          <button className="btn btn-primary" onClick={() => void bridge.invoke('update:install')}>
            ⬆ {t('header.update', { version: app.update })}
          </button>
        )}
        <span className={`badge ${paused ? 'badge-warn' : 'badge-ok'}`} role="status">
          ● {paused ? t('header.paused') : t('header.online')}
        </span>
        <button
          className="btn"
          onClick={() => void bridge.invoke('app:set-paused', { paused: !paused })}
          aria-pressed={paused}
        >
          {paused ? `▶ ${t('header.resumeAll')}` : `❚❚ ${t('header.pauseAll')}`}
        </button>
        <button className="btn" disabled title={t('placeholder.stage', { stage: 8 })}>
          ◎ {t('header.focus')}
        </button>
      </div>
    </header>
  );
}
