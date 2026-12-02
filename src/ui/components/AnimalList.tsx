import { useTranslation } from 'react-i18next';
import { useUi } from '../store';
import { AnimalCard } from './AnimalCard';

/** Total limit becomes a setting in Stage 7. */
const LIMIT = 6;

export function AnimalList() {
  const { t } = useTranslation();
  const displays = useUi((s) => s.displays);
  const all = displays.flatMap((d) => d.entities.map((e) => ({ ...e, displayId: d.displayId })));

  return (
    <aside className="panel left" aria-label={t('animals.title')}>
      <div className="panel-head">
        <h2>{t('animals.title')}</h2>
        <span className="muted small">
          {t('animals.count', { count: all.length, limit: LIMIT })}
        </span>
      </div>
      <button
        className="btn btn-primary wide"
        disabled
        title={t('placeholder.stage', { stage: 5 })}
      >
        {t('animals.add')}
      </button>
      <div className="cards">
        {all.length === 0 && <p className="muted">{t('animals.empty')}</p>}
        {all.map((e) => (
          <AnimalCard key={e.id} entity={e} displayId={e.displayId} />
        ))}
      </div>
    </aside>
  );
}
