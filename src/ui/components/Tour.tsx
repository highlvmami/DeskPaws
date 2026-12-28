import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES } from '@core/i18n';
import { bridge } from '../bridge';
import { useUi } from '../store';

const STEPS = ['welcome', 'touch', 'care', 'world', 'you'] as const;
const ICON: Record<(typeof STEPS)[number], string> = {
  welcome: '🐾',
  touch: '👆',
  care: '🍗',
  world: '🪟',
  you: '⚙️',
};

/** Five short cards after the very first start (and from Settings). */
export function Tour() {
  const { t } = useTranslation();
  const app = useUi((s) => s.app);
  const setApp = useUi((s) => s.setApp);
  const [i, setI] = useState(0);
  if (!app || app.prefs.tourDone) return null;
  const step = STEPS[i]!;
  const last = i === STEPS.length - 1;
  const set = (patch: Partial<typeof app.prefs>): void =>
    void bridge.invoke('settings:set', patch).then(setApp);
  const finish = (): void => {
    setI(0);
    set({ tourDone: true });
  };
  return (
    <div className="tour-back" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div className="tour">
        <div className="tour-icon" aria-hidden="true">
          {ICON[step]}
        </div>
        <h2 id="tour-title">{t(`tour.${step}.title`)}</h2>
        <p>{t(`tour.${step}.text`)}</p>
        {step === 'welcome' && (
          <div className="segmented">
            {SUPPORTED_LANGUAGES.map((l) => (
              <button
                key={l}
                className={app.prefs.language === l ? 'active' : ''}
                onClick={() => set({ language: l })}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        )}
        {last && (
          <div className="tour-options">
            {(['startWithWindows', 'sounds', 'hideFullscreen'] as const).map((k) => (
              <label key={k} className="field">
                <span>{t(`settings.${k}`)}</span>
                <input
                  type="checkbox"
                  checked={app.prefs[k]}
                  onChange={(e) => set({ [k]: e.target.checked })}
                />
              </label>
            ))}
          </div>
        )}
        <div className="tour-foot">
          <button className="link-btn small" onClick={finish}>
            {last ? '' : t('tour.skip')}
          </button>
          <span className="muted small">
            {i + 1} / {STEPS.length}
          </span>
          <span>
            {i > 0 && (
              <button className="btn" onClick={() => setI(i - 1)}>
                {t('tour.back')}
              </button>
            )}{' '}
            <button
              className="btn btn-primary"
              autoFocus
              onClick={() => (last ? finish() : setI(i + 1))}
            >
              {last ? t('tour.done') : t('tour.next')}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
