import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, type Language } from '@core/i18n';
import { useUi, type Theme } from '../store';

export function SettingsTab() {
  const { t } = useTranslation();
  const { theme, setTheme, language, setLanguage } = useUi();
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
      <p className="muted small">{t('settings.notYet')}</p>
    </div>
  );
}
