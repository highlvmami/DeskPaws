import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, type Language } from '@core/i18n';
import { PET_SIZES, type PetSize } from '@core/pack';
import { bridge } from '../bridge';
import { useUi, type Theme } from '../store';

export function SettingsTab() {
  const { t } = useTranslation();
  const { theme, setTheme, language, setLanguage, app, setApp } = useUi();
  const size = app?.petSize ?? 'classic';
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
      <p className="muted small">{t('settings.notYet')}</p>
    </div>
  );
}
