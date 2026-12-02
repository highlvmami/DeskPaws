import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, type Language } from '@core/i18n';
import { useState } from 'react';
import { PET_SIZES, type PetSize } from '@core/pack';
import { bridge } from '../bridge';
import { useUi, type Theme } from '../store';

export function SettingsTab() {
  const { t } = useTranslation();
  const { theme, setTheme, language, setLanguage, app, setApp } = useUi();
  const size = app?.petSize ?? 'classic';
  const [checked, setChecked] = useState<string | null>(null);
  const checkNow = (): void => {
    void bridge.invoke('update:check').then(({ ok, version }) => {
      setChecked(
        !ok
          ? t('settings.checkFailed')
          : version
            ? t('header.update', { version })
            : t('settings.upToDate'),
      );
      void bridge.invoke('app:get-state').then(setApp);
    });
  };
  const setSize = (next: PetSize): void => {
    void bridge.invoke('app:set-pet-size', { size: next }).then(setApp);
  };
  return (
    <div className="settings">
      <h3>{t('settings.general')}</h3>
      <label className="field">
        <span>{t('settings.language')}</span>
        <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
          {SUPPORTED_LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {l.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{t('settings.theme')}</span>
        <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
          <option value="dark">{t('settings.themeDark')}</option>
          <option value="light">{t('settings.themeLight')}</option>
        </select>
      </label>
      <h3>{t('settings.animals')}</h3>
      <div className="field">
        <span>{t('settings.size')}</span>
        <div className="segmented" role="radiogroup" aria-label={t('settings.size')}>
          {PET_SIZES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={size === s}
              className={size === s ? 'active' : ''}
              onClick={() => setSize(s)}
            >
              {t(s === 'classic' ? 'settings.sizeClassic' : 'settings.sizeMini')}
            </button>
          ))}
        </div>
      </div>
      <h3>{t('settings.updates')}</h3>
      <label className="field">
        <span>{t('settings.checkUpdates')}</span>
        <input
          type="checkbox"
          checked={app?.autoUpdate ?? true}
          onChange={(e) =>
            void bridge.invoke('app:set-auto-update', { enabled: e.target.checked }).then(setApp)
          }
        />
      </label>
      <div className="field">
        <span className="muted small">
          v{app?.version} {checked ? `· ${checked}` : ''}
        </span>
        {app?.update ? (
          <button className="btn btn-primary" onClick={() => void bridge.invoke('update:install')}>
            ⬆ {t('header.update', { version: app.update })}
          </button>
        ) : (
          <button className="btn" onClick={checkNow}>
            {t('settings.checkNow')}
          </button>
        )}
      </div>
      <p className="muted small">{t('settings.notYet')}</p>
    </div>
  );
}
