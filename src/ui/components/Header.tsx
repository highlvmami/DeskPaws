import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { clock } from '@core/system';
import { bridge } from '../bridge';
import { useUi } from '../store';
import { PixelIcon } from './PixelIcon';

export function Header() {
  const { t } = useTranslation();
  const app = useUi((s) => s.app);
  const paused = app?.paused ?? false;
  const focus = app?.focus;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!focus?.endsAt) return;
    const id = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [focus?.endsAt]);
  const focusLabel =
    focus?.endsAt && focus.phase !== 'off'
      ? t(focus.phase === 'focus' ? 'header.focusOn' : 'header.breakOn', {
          time: clock(focus.endsAt),
        })
      : t('header.focus');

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
        <button
          className={`btn ${focus && focus.phase !== 'off' ? 'btn-primary' : ''}`}
          onClick={() => void bridge.invoke('focus:toggle').then(useUi.getState().setApp)}
          aria-pressed={focus?.phase === 'focus'}
          title={t('settings.focusHint')}
        >
          ◎ {focusLabel}
        </button>
      </div>
    </header>
  );
}
