import { useTranslation } from 'react-i18next';
import { ACHIEVEMENTS, EMPTY_PROGRESS } from '@core/progress';
import { useUi } from '../store';
import { DailyPanel } from '../components/DailyPanel';

export function AchievementsTab() {
  const { t, i18n } = useTranslation();
  const p = useUi((s) => s.app?.progress) ?? EMPTY_PROGRESS;
  return (
    <>
      <DailyPanel />
      <div className="ach-grid">
        {ACHIEVEMENTS.map((a) => {
          const at = p.unlocked[a.id];
          const v = Math.min(a.target, a.value(p.stats));
          return (
            <div key={a.id} className={`ach ${at ? 'done' : ''}`}>
              <span className="ach-icon" aria-hidden="true">
                {a.icon}
              </span>
              <div className="ach-body">
                <strong>{t(`achievements.${a.id}.name`)}</strong>
                <span className="muted small">{t(`achievements.${a.id}.desc`)}</span>
                {at ? (
                  <span className="small ok">
                    ✓ {t('progress.unlocked')} · {new Date(at).toLocaleDateString(i18n.language)}
                  </span>
                ) : (
                  <span className="need-track" title={`${v} / ${a.target}`}>
                    <span className="need-fill mid" style={{ width: `${(v / a.target) * 100}%` }} />
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
