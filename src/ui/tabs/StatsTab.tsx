import { useTranslation } from 'react-i18next';
import { ACHIEVEMENTS, EMPTY_PROGRESS } from '@core/progress';
import { useUi } from '../store';

export function StatsTab() {
  const { t } = useTranslation();
  const p = useUi((s) => s.app?.progress) ?? EMPTY_PROGRESS;
  const s = p.stats;
  const rows: [string, string | number][] = [
    ['minutes', t('progress.hours', { h: Math.floor(s.minutes / 60), m: s.minutes % 60 })],
    ['points', p.points],
    ['achievements', `${Object.keys(p.unlocked).length} / ${ACHIEVEMENTS.length}`],
    ['feeds', s.feeds],
    ['plays', s.plays],
    ['pets', s.pets],
    ['focusRounds', s.focusRounds],
    ['water', s.water],
    ['adopted', s.adopted],
    ['species', s.species.length],
  ];
  return (
    <div className="stats-grid">
      {rows.map(([k, v]) => (
        <div key={k} className="stat">
          <span className="stat-value">{v}</span>
          <span className="muted small">{t(`progress.stats.${k}`)}</span>
        </div>
      ))}
    </div>
  );
}
