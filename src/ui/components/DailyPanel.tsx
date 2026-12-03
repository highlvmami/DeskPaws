import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dayKey, giftReady, todayDaily } from '@core/daily';
import { EMPTY_PROGRESS } from '@core/progress';
import { bridge } from '../bridge';
import { useUi } from '../store';

/** Today's three quests and the daily gift (top of the Achievements tab). */
export function DailyPanel() {
  const { t } = useTranslation();
  const p = useUi((s) => s.app?.progress) ?? EMPTY_PROGRESS;
  const [got, setGot] = useState<{ points: number; streak: number } | null>(null);
  const today = dayKey(new Date());
  const daily = todayDaily(p.daily, today);
  const ready = giftReady(p.gift, today);
  const open = (): void => {
    void bridge.invoke('gift:open').then((r) => r && setGot(r));
  };
  return (
    <div className="daily">
      <div className="daily-quests">
        <strong>{t('progress.daily')}</strong>
        {daily.quests.map((q) => {
          const v = Math.min(q.target, daily.counts[q.kind] ?? 0);
          return (
            <div key={q.kind} className={`quest ${q.done ? 'done' : ''}`}>
              <span className="quest-name">
                {q.done ? '✓ ' : ''}
                {t(`quests.${q.kind}`, { n: q.target })}
              </span>
              <span className="muted small">
                {v}/{q.target} · {t('progress.reward', { n: q.reward })}
              </span>
            </div>
          );
        })}
        <span className="muted small">
          {daily.bonus ? t('progress.bonus') : t('progress.dailyHint')}
        </span>
      </div>
      <div className="daily-gift">
        <strong>🎁 {t('progress.gift')}</strong>
        {ready ? (
          <button className="btn btn-primary" onClick={open}>
            {t('progress.giftOpen')}
          </button>
        ) : (
          <span className="small ok">
            {got ? t('progress.giftGot', got) : t('progress.giftDone')}
          </span>
        )}
        {p.gift.streak > 0 && (
          <span className="muted small">🔥 {t('progress.streak', { n: p.gift.streak })}</span>
        )}
      </div>
    </div>
  );
}
